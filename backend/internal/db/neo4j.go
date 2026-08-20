package db

import (
	"context"
	"fmt"
	"sync"
	"time"

	"github.com/fraud-detector/backend/internal/config"
	"github.com/fraud-detector/backend/internal/logger"
	"github.com/neo4j/neo4j-go-driver/v5/neo4j"
)

var Driver neo4j.DriverWithContext

func Connect(cfg *config.Config) error {
	var err error
	Driver, err = neo4j.NewDriverWithContext(cfg.Neo4jURI, neo4j.BasicAuth(cfg.Neo4jUser, cfg.Neo4jPassword, ""))
	if err != nil {
		return fmt.Errorf("failed to create neo4j driver: %w", err)
	}

	ctx := context.Background()
	if err = Driver.VerifyConnectivity(ctx); err != nil {
		return fmt.Errorf("failed to connect to neo4j: %w", err)
	}

	logger.Info("database connected",
		"uri", cfg.Neo4jURI,
		"user", cfg.Neo4jUser,
	)
	return nil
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
