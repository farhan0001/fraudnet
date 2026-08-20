package middleware

import (
	"net/http"
	"runtime/debug"
	"time"

	"github.com/fraud-detector/backend/internal/logger"
	"github.com/gin-gonic/gin"
)

// Logger logs each request with method, path, status, latency, and client IP.
func Logger() gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		path := c.Request.URL.Path
		method := c.Request.Method
		clientIP := c.ClientIP()

		c.Next()

		latency := time.Since(start)
		status := c.Writer.Status()

		attrs := []any{
			"method", method,
			"path", path,
			"status", status,
			"latency_ms", latency.Milliseconds(),
			"client_ip", clientIP,
		}

		switch {
		case status >= 500:
			logger.Error("request completed", attrs...)
		case status >= 400:
			logger.Warn("request completed", attrs...)
		default:
			logger.Info("request completed", attrs...)
		}
	}
}

// ErrorHandler logs any Gin errors attached during handler execution.
func ErrorHandler() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Next()

		if len(c.Errors) > 0 {
			for _, e := range c.Errors {
				logger.Error("handler error",
					"error", e.Error(),
					"path", c.Request.URL.Path,
					"method", c.Request.Method,
				)
			}
		}
	}
}

// Recovery catches panics, logs the stack trace, and returns a structured
// JSON error. This is the Go equivalent of a React ErrorBoundary.
func Recovery() gin.HandlerFunc {
	return func(c *gin.Context) {
		defer func() {
			if err := recover(); err != nil {
				stack := debug.Stack()
				logger.Error("panic recovered",
					"error", err,
					"path", c.Request.URL.Path,
					"method", c.Request.Method,
					"stack", string(stack),
				)

				c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{
					"error":   "Internal server error",
					"message": "An unexpected error occurred. Please try again.",
					"code":    "PANIC_RECOVERED",
				})
			}
		}()
		c.Next()
	}
}

// DatabaseHealthCheck returns 503 if the database is unreachable.
func DatabaseHealthCheck(isConnected func() bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		if !isConnected() {
			logger.Warn("database health check failed",
				"path", c.Request.URL.Path,
				"client_ip", c.ClientIP(),
			)
			c.AbortWithStatusJSON(http.StatusServiceUnavailable, gin.H{
				"error":   "Database unavailable",
				"message": "The database is currently unreachable. Please try again later.",
				"code":    "DB_UNAVAILABLE",
			})
			return
		}
		c.Next()
	}
}
