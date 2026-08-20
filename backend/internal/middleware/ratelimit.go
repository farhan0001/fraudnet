package middleware

import (
	"net/http"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

type rateLimiter struct {
	mu      sync.Mutex
	clients map[string]*clientInfo
	rate    int           // max requests
	window  time.Duration // per window
}

type clientInfo struct {
	count       int
	windowStart time.Time
}

var limiter = &rateLimiter{
	clients: make(map[string]*clientInfo),
	rate:    100,             // 100 requests
	window:  1 * time.Minute, // per minute
}

// RateLimit prevents abuse by limiting requests per IP.
func RateLimit() gin.HandlerFunc {
	// Cleanup old entries periodically
	go func() {
		for {
			time.Sleep(5 * time.Minute)
			limiter.mu.Lock()
			now := time.Now()
			for ip, info := range limiter.clients {
				if now.Sub(info.windowStart) > limiter.window {
					delete(limiter.clients, ip)
				}
			}
			limiter.mu.Unlock()
		}
	}()

	return func(c *gin.Context) {
		ip := c.ClientIP()

		limiter.mu.Lock()
		now := time.Now()

		info, exists := limiter.clients[ip]
		if !exists || now.Sub(info.windowStart) > limiter.window {
			limiter.clients[ip] = &clientInfo{count: 1, windowStart: now}
			limiter.mu.Unlock()
			c.Next()
			return
		}

		info.count++
		if info.count > limiter.rate {
			limiter.mu.Unlock()
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
				"error":   "Rate limit exceeded",
				"message": "Too many requests. Please try again later.",
				"code":    "RATE_LIMITED",
			})
			return
		}
		limiter.mu.Unlock()

		c.Next()
	}
}
