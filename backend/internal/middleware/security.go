package middleware

import (
	"github.com/gin-gonic/gin"
)

// SecurityHeaders adds headers that protect against XSS, clickjacking,
// MIME sniffing, and other browser-based attacks.
func SecurityHeaders() gin.HandlerFunc {
	return func(c *gin.Context) {
		// Prevent MIME type sniffing — stops browsers from interpreting
		// JSON responses as HTML (which would enable XSS)
		c.Header("X-Content-Type-Options", "nosniff")

		// Prevent clickjacking — disallow embedding in iframes
		c.Header("X-Frame-Options", "DENY")

		// Enable browser XSS filter as fallback
		c.Header("X-XSS-Protection", "1; mode=block")

		// Force HTTPS in production (browser remembers for 1 year)
		c.Header("Strict-Transport-Security", "max-age=31536000; includeSubDomains")

		// Restrict what the page can load (API serves JSON only, no scripts needed)
		c.Header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")

		// Don't leak referrer info to external sites
		c.Header("Referrer-Policy", "no-referrer")

		// Disable browser features we don't need
		c.Header("Permissions-Policy", "camera=(), microphone=(), geolocation=()")

		// Explicitly set content type for all responses to prevent sniffing
		c.Header("Content-Type", "application/json; charset=utf-8")

		c.Next()
	}
}
