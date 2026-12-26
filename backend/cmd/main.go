package main

import (
	"context"
	"os"
	"time"

	"github.com/fraud-detector/backend/internal/cache"
	"github.com/fraud-detector/backend/internal/config"
	"github.com/fraud-detector/backend/internal/db"
	"github.com/fraud-detector/backend/internal/handlers"
	"github.com/fraud-detector/backend/internal/logger"
	"github.com/fraud-detector/backend/internal/middleware"
	"github.com/fraud-detector/backend/internal/seed"
	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
)

func autoSeedIfEmpty() {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	needsSeed, err := db.NeedsSeed(ctx)
	if err != nil {
		logger.Error("auto-seed check failed", "error", err)
		return
	}
	if !needsSeed {
		logger.Info("database already has data, skipping auto-seed")
		return
	}

	logger.Info("database is empty, starting auto-seed")
	if err := seed.Run(); err != nil {
		logger.Error("auto-seed failed", "error", err)
		return
	}
	cache.AppCache.Flush()
	logger.Info("auto-seed complete")
}

func main() {
	cfg := config.Load()

	// Initialize structured logger
	logger.Init(cfg.Env)

	// Initialize cache (30 second default TTL)
	cache.Init(30 * time.Second)

	// Connect to CognoDB
	if err := db.Connect(cfg); err != nil {
		logger.Error("failed to connect to database", "error", err)
		os.Exit(1)
	}
	defer db.Close()

	// Check if we need to seed
	if len(os.Args) > 1 && os.Args[1] == "seed" {
		logger.Info("starting database seed")
		if err := seed.Run(); err != nil {
			logger.Error("seed failed", "error", err)
			os.Exit(1)
		}
		return
	}

	// Auto-seed an empty database (e.g. a fresh or wiped free-tier instance).
	// Runs in the background so the server binds its port immediately and
	// platform health checks don't time out while ~8k nodes are written.
	// Set AUTO_SEED=false to disable.
	if os.Getenv("AUTO_SEED") != "false" {
		go autoSeedIfEmpty()
	}

	// Setup Gin
	if cfg.Env == "production" {
		gin.SetMode(gin.ReleaseMode)
	}
	r := gin.New() // Use gin.New() instead of Default() to control middleware ourselves

	// CORS — restrict origins in production
	corsOrigins := []string{"http://localhost:3000", "http://localhost:3001"}
	if cfg.Env == "production" {
		// In production, set ALLOWED_ORIGINS env var to your deployed frontend URL
		if origins := os.Getenv("ALLOWED_ORIGINS"); origins != "" {
			corsOrigins = []string{origins}
		}
	} else {
		corsOrigins = append(corsOrigins, "*")
	}
	r.Use(cors.New(cors.Config{
		AllowOrigins:     corsOrigins,
		AllowMethods:     []string{"GET", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type"},
		AllowCredentials: false,
		MaxAge:           86400,
	}))

	// Middleware stack: Recovery → Security → RateLimit → Logger → ErrorHandler → DB Health
	r.Use(middleware.Recovery())
	r.Use(middleware.SecurityHeaders())
	r.Use(middleware.RateLimit())
	r.Use(middleware.Logger())
	r.Use(middleware.ErrorHandler())
	r.Use(middleware.DatabaseHealthCheck(db.IsConnected))

	// Health check (no DB check needed)
	r.GET("/api/health", func(c *gin.Context) {
		c.JSON(200, gin.H{"status": "ok", "service": "fraud-detector-api"})
	})

	// Cache stats endpoint
	r.GET("/api/cache/stats", func(c *gin.Context) {
		c.JSON(200, cache.AppCache.Stats())
	})

	// Dashboard routes
	api := r.Group("/api")
	api.Use(middleware.ValidatePagination())
	api.Use(middleware.ValidateQueryParams())
	{
		api.GET("/dashboard/stats", handlers.GetDashboardStats)
		api.GET("/dashboard/fraud-by-type", handlers.GetFraudByType)
		api.GET("/dashboard/fraud-by-location", handlers.GetFraudByLocation)
		api.GET("/dashboard/fraud-timeline", handlers.GetFraudTimeline)
		api.GET("/alerts", handlers.GetAlerts)

		// Account routes
		api.GET("/accounts", handlers.GetAccounts)
		api.GET("/accounts/search", handlers.SearchAccounts)
		api.GET("/accounts/:id", handlers.GetAccountByID)
		api.GET("/accounts/:id/network", handlers.GetAccountNetwork)
		api.GET("/accounts/:id/money-trail", handlers.GetMoneyTrail)
		api.GET("/accounts/risk-path", handlers.GetRiskPath)

		// Transaction routes
		api.GET("/transactions", handlers.GetTransactions)
		api.GET("/transactions/search", handlers.SearchTransactions)

		// Network/Graph routes
		api.GET("/network/graph", handlers.GetNetworkGraph)
		api.GET("/network/fraud-rings", handlers.DetectFraudRings)
		api.GET("/network/shared-infrastructure", handlers.GetSharedInfrastructure)

		// Analytics routes (graph-native computations)
		api.GET("/analytics/risk-propagation", handlers.RiskPropagation)
		api.GET("/analytics/temporal-velocity", handlers.TemporalVelocity)
		api.GET("/analytics/community-detection", handlers.CommunityDetection)
		api.GET("/analytics/find-path", handlers.FindPath)
		api.GET("/analytics/fraud-rings", handlers.GetFraudRings)
		api.GET("/analytics/fraud-rings/:id", handlers.GetFraudRingMembers)
	}

	logger.Info("server starting", "port", cfg.Port, "env", cfg.Env)
	if err := r.Run(":" + cfg.Port); err != nil {
		logger.Error("server failed", "error", err)
		os.Exit(1)
	}
}
