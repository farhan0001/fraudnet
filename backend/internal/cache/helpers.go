package cache

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
)

// AppCache is the global application cache instance.
var AppCache *Cache

// Init initializes the global cache with a default TTL.
func Init(defaultTTL time.Duration) {
	AppCache = New(defaultTTL)
}

// CacheKey builds a cache key from the request path and query string.
func CacheKey(c *gin.Context) string {
	return c.Request.URL.Path + "?" + c.Request.URL.RawQuery
}

// ServeFromCache attempts to serve a cached response. Returns true if served.
func ServeFromCache(c *gin.Context, key string) bool {
	if val, found := AppCache.Get(key); found {
		c.Header("X-Cache", "HIT")
		c.JSON(http.StatusOK, val)
		return true
	}
	return false
}

// Store saves a response to cache with a given TTL.
func Store(key string, data interface{}, ttl time.Duration) {
	AppCache.SetWithTTL(key, data, ttl)
}
