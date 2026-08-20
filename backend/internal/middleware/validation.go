package middleware

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
)

// ValidatePagination ensures limit and skip are sane integers within bounds.
// Prevents DoS via excessively large limit values.
func ValidatePagination() gin.HandlerFunc {
	return func(c *gin.Context) {
		if limitStr := c.Query("limit"); limitStr != "" {
			limit, err := strconv.Atoi(limitStr)
			if err != nil || limit < 1 || limit > 200 {
				c.AbortWithStatusJSON(http.StatusBadRequest, gin.H{
					"error":   "Invalid parameter",
					"message": "limit must be an integer between 1 and 200",
					"code":    "INVALID_LIMIT",
				})
				return
			}
		}

		if skipStr := c.Query("skip"); skipStr != "" {
			skip, err := strconv.Atoi(skipStr)
			if err != nil || skip < 0 {
				c.AbortWithStatusJSON(http.StatusBadRequest, gin.H{
					"error":   "Invalid parameter",
					"message": "skip must be a non-negative integer",
					"code":    "INVALID_SKIP",
				})
				return
			}
		}

		// Validate minRisk if present (used by network graph)
		if minRisk := c.Query("minRisk"); minRisk != "" {
			val, err := strconv.ParseFloat(minRisk, 64)
			if err != nil || val < 0 || val > 1 {
				c.AbortWithStatusJSON(http.StatusBadRequest, gin.H{
					"error":   "Invalid parameter",
					"message": "minRisk must be a number between 0 and 1",
					"code":    "INVALID_MIN_RISK",
				})
				return
			}
		}

		c.Next()
	}
}

// ValidateQueryParams sanitizes known query parameters against allowed values.
// Unknown params are ignored (not an error), but known params with invalid values are rejected.
func ValidateQueryParams() gin.HandlerFunc {
	allowedStatus := map[string]bool{
		"":              true,
		"active":        true,
		"flagged":       true,
		"frozen":        true,
		"completed":     true,
		"blocked":       true,
		"open":          true,
		"investigating": true,
		"resolved":      true,
	}

	allowedTypes := map[string]bool{
		"":           true,
		"transfer":   true,
		"withdrawal": true,
		"deposit":    true,
		"payment":    true,
	}

	allowedSort := map[string]bool{
		"":            true,
		"riskScore":   true,
		"name":        true,
		"city":        true,
		"status":      true,
		"createdAt":   true,
		"accountType": true,
		"timestamp":   true,
		"amount":      true,
		"type":        true,
		"fromName":    true,
		"toName":      true,
		"id":          true,
	}

	allowedOrder := map[string]bool{
		"":     true,
		"asc":  true,
		"desc": true,
	}

	return func(c *gin.Context) {
		if status := c.Query("status"); !allowedStatus[status] {
			c.AbortWithStatusJSON(http.StatusBadRequest, gin.H{
				"error":   "Invalid parameter",
				"message": "status must be one of: active, flagged, frozen, completed, blocked, open, investigating, resolved",
				"code":    "INVALID_STATUS",
			})
			return
		}

		if txType := c.Query("type"); txType != "" && !allowedTypes[txType] {
			c.AbortWithStatusJSON(http.StatusBadRequest, gin.H{
				"error":   "Invalid parameter",
				"message": "type must be one of: transfer, withdrawal, deposit, payment",
				"code":    "INVALID_TYPE",
			})
			return
		}

		if sort := c.Query("sort"); sort != "" && !allowedSort[sort] {
			c.AbortWithStatusJSON(http.StatusBadRequest, gin.H{
				"error":   "Invalid parameter",
				"message": "invalid sort field",
				"code":    "INVALID_SORT",
			})
			return
		}

		if order := c.Query("order"); order != "" && !allowedOrder[order] {
			c.AbortWithStatusJSON(http.StatusBadRequest, gin.H{
				"error":   "Invalid parameter",
				"message": "order must be asc or desc",
				"code":    "INVALID_ORDER",
			})
			return
		}

		c.Next()
	}
}
