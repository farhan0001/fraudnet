package db

import (
	"context"
	"fmt"
	"net/url"
	"sync"
	"time"

	"github.com/fraud-detector/backend/internal/config"
	"github.com/fraud-detector/backend/internal/logger"
	"github.com/neo4j/neo4j-go-driver/v5/neo4j"
)

var Driver neo4j.DriverWithContext

const (
	connectAttempts     = 6
	connectInitialDelay = 2 * time.Second
	connectMaxDelay     = 30 * time.Second
	connectTimeout      = 15 * time.Second
)

// Connect creates the driver and verifies connectivity, retrying with
// exponential backoff so a database that is waking up (e.g. a paused
// free-tier instance) does not crash the app on startup.
func Connect(cfg *config.Config) error {
	var err error
	Driver, err = neo4j.NewDriverWithContext(cfg.Neo4jURI, neo4j.BasicAuth(cfg.Neo4jUser, cfg.Neo4jPassword, ""))
	if err != nil {
		return fmt.Errorf("failed to create neo4j driver: %w", err)
	}

	scheme, host := describeURI(cfg.Neo4jURI)
	delay := connectInitialDelay
	for attempt := 1; attempt <= connectAttempts; attempt++ {
		ctx, cancel := context.WithTimeout(context.Background(), connectTimeout)
		err = Driver.VerifyConnectivity(ctx)
		cancel()
		if err == nil {
			logger.Info("database connected",
				"scheme", scheme,
				"host", host,
				"user", cfg.Neo4jUser,
				"attempt", attempt,
			)
			return nil
		}

		logger.Warn("database connection attempt failed",
			"attempt", attempt,
			"maxAttempts", connectAttempts,
			"scheme", scheme,
			"host", host,
			"error", err,
		)
		if attempt < connectAttempts {
			time.Sleep(delay)
			delay = min(delay*2, connectMaxDelay)
		}
	}

	return fmt.Errorf("failed to connect to neo4j (%s://%s) after %d attempts: %w", scheme, host, connectAttempts, err)
}

// describeURI returns the scheme and host of the connection URI for logging,
// never the credentials.
func describeURI(raw string) (scheme, host string) {
	u, err := url.Parse(raw)
	if err != nil {
		return "unparseable", ""
	}
	return u.Scheme, u.Host
}

// NeedsSeed reports whether the database has no seed data. Alerts are the
// last thing seed.Run creates, so their absence also catches a seed that
// was interrupted partway (seed.Run wipes the database before reloading).
func NeedsSeed(ctx context.Context) (bool, error) {
	session := GetSession(ctx)
	defer session.Close(ctx)

	result, err := session.Run(ctx, "MATCH (al:Alert) RETURN count(al) > 0 AS seeded", nil)
	if err != nil {
		return false, fmt.Errorf("failed to check seed state: %w", err)
	}
	record, err := result.Single(ctx)
	if err != nil {
		return false, fmt.Errorf("failed to read seed state: %w", err)
	}
	seeded, _ := record.Get("seeded")
	isSeeded, _ := seeded.(bool)
	return !isSeeded, nil
}

func Close() {
	if Driver != nil {
		_ = Driver.Close(context.Background())
		logger.Info("database connection closed")
	}
}

// IsConnected checks if the database is reachable.
// Caches the result for 10 seconds to avoid hammering the DB on every request.
var (
	lastHealthCheck     time.Time
	lastHealthResult    bool
	healthCheckInterval = 10 * time.Second
	healthMu            sync.Mutex
)

func IsConnected() bool {
	healthMu.Lock()
	defer healthMu.Unlock()

	if time.Since(lastHealthCheck) < healthCheckInterval {
		return lastHealthResult
	}

	if Driver == nil {
		lastHealthResult = false
		lastHealthCheck = time.Now()
		return false
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	lastHealthResult = Driver.VerifyConnectivity(ctx) == nil
	lastHealthCheck = time.Now()
	return lastHealthResult
}

func GetSession(ctx context.Context) neo4j.SessionWithContext {
	return Driver.NewSession(ctx, neo4j.SessionConfig{AccessMode: neo4j.AccessModeRead})
}

func GetWriteSession(ctx context.Context) neo4j.SessionWithContext {
	return Driver.NewSession(ctx, neo4j.SessionConfig{AccessMode: neo4j.AccessModeWrite})
}
