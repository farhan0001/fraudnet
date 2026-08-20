package handlers

import (
	"context"
	"net/http"
	"time"

	"github.com/fraud-detector/backend/internal/cache"
	"github.com/fraud-detector/backend/internal/db"
	"github.com/fraud-detector/backend/internal/models"
	"github.com/gin-gonic/gin"
	"github.com/neo4j/neo4j-go-driver/v5/neo4j"
)

func GetDashboardStats(c *gin.Context) {
	// Check cache first (30 second TTL for dashboard stats)
	cacheKey := cache.CacheKey(c)
	if cache.ServeFromCache(c, cacheKey) {
		return
	}

	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	stats := models.DashboardStats{}

	// Total accounts and flagged
	result, err := session.Run(ctx,
		`MATCH (a:Account) 
		 RETURN count(a) as total, 
		        count(CASE WHEN a.status = 'flagged' THEN 1 END) as flagged`,
		nil)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database query failed"})
		return
	}
	if result.Next(ctx) {
		record := result.Record()
		total, _ := record.Get("total")
		flagged, _ := record.Get("flagged")
		stats.TotalAccounts = int(total.(int64))
		stats.FlaggedAccounts = int(flagged.(int64))
	}

	// Total transactions and flagged
	result, err = session.Run(ctx,
		`MATCH (t:Transaction)
		 RETURN count(t) as total,
		        count(CASE WHEN t.status = 'flagged' THEN 1 END) as flagged,
		        sum(CASE WHEN t.status = 'flagged' THEN t.amount ELSE 0 END) as fraudAmount`,
		nil)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database query failed"})
		return
	}
	if result.Next(ctx) {
		record := result.Record()
		total, _ := record.Get("total")
		flagged, _ := record.Get("flagged")
		fraudAmount, _ := record.Get("fraudAmount")
		stats.TotalTransactions = int(total.(int64))
		stats.FlaggedTransactions = int(flagged.(int64))
		if fa, ok := fraudAmount.(float64); ok {
			stats.TotalFraudAmount = fa
		}
	}

	if stats.TotalTransactions > 0 {
		stats.FraudRate = float64(stats.FlaggedTransactions) / float64(stats.TotalTransactions) * 100
	}

	// Active alerts
	result, err = session.Run(ctx,
		`MATCH (al:Alert) WHERE al.status IN ['open', 'investigating'] RETURN count(al) as active`,
		nil)
	if err == nil && result.Next(ctx) {
		record := result.Record()
		active, _ := record.Get("active")
		stats.ActiveAlerts = int(active.(int64))
	}

	// Fraud rings detected
	result, err = session.Run(ctx,
		`MATCH (fr:FraudRing) RETURN count(fr) as rings`,
		nil)
	if err == nil && result.Next(ctx) {
		record := result.Record()
		rings, _ := record.Get("rings")
		stats.FraudRingsDetected = int(rings.(int64))
	}

	c.Header("X-Cache", "MISS")
	cache.Store(cacheKey, stats, 30*time.Second)
	c.JSON(http.StatusOK, stats)
}

func GetFraudByType(c *gin.Context) {
	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	result, err := session.Run(ctx,
		`MATCH (t:Transaction) WHERE t.status = 'flagged'
		 RETURN t.type as type, count(t) as count, sum(t.amount) as amount
		 ORDER BY count DESC`,
		nil)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database query failed"})
		return
	}

	data := make([]models.FraudByType, 0)
	for result.Next(ctx) {
		record := result.Record()
		typ, _ := record.Get("type")
		count, _ := record.Get("count")
		amount, _ := record.Get("amount")
		data = append(data, models.FraudByType{
			Type:   typ.(string),
			Count:  int(count.(int64)),
			Amount: amount.(float64),
		})
	}

	c.JSON(http.StatusOK, data)
}

func GetFraudByLocation(c *gin.Context) {
	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	result, err := session.Run(ctx,
		`MATCH (a:Account)-[:PERFORMED]->(t:Transaction)
		 WHERE t.status = 'flagged'
		 RETURN a.city as city, count(t) as count, sum(t.amount) as amount
		 ORDER BY count DESC
		 LIMIT 10`,
		nil)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database query failed"})
		return
	}

	data := make([]models.FraudByLocation, 0)
	for result.Next(ctx) {
		record := result.Record()
		city, _ := record.Get("city")
		count, _ := record.Get("count")
		amount, _ := record.Get("amount")
		data = append(data, models.FraudByLocation{
			City:   city.(string),
			Count:  int(count.(int64)),
			Amount: amount.(float64),
		})
	}

	c.JSON(http.StatusOK, data)
}

func GetFraudTimeline(c *gin.Context) {
	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	result, err := session.Run(ctx,
		`MATCH (t:Transaction) WHERE t.status = 'flagged'
		 RETURN substring(t.timestamp, 0, 10) as date, count(t) as count
		 ORDER BY date`,
		nil)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database query failed"})
		return
	}

	data := make([]models.TimeSeriesPoint, 0)
	for result.Next(ctx) {
		record := result.Record()
		date, _ := record.Get("date")
		count, _ := record.Get("count")
		data = append(data, models.TimeSeriesPoint{
			Date:  date.(string),
			Count: int(count.(int64)),
		})
	}

	c.JSON(http.StatusOK, data)
}

func GetAlerts(c *gin.Context) {
	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	status := c.DefaultQuery("status", "")
	limit := c.DefaultQuery("limit", "25")
	skip := c.DefaultQuery("skip", "0")

	matchClause := `MATCH (al:Alert) `
	whereClause := ""
	params := map[string]interface{}{
		"limitVal": limit,
		"skipVal":  skip,
	}

	if status != "" {
		whereClause = `WHERE al.status = $status `
		params["status"] = status
	}

	// Count
	countQuery := matchClause + whereClause + `RETURN count(al) as total`
	countResult, err := session.Run(ctx, countQuery, params)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database query failed"})
		return
	}
	total := 0
	if countResult.Next(ctx) {
		record := countResult.Record()
		t, _ := record.Get("total")
		total = int(t.(int64))
	}

	// Data
	query := matchClause + whereClause + `RETURN al ORDER BY al.timestamp DESC SKIP toInteger($skipVal) LIMIT toInteger($limitVal)`
	result, err := session.Run(ctx, query, params)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database query failed"})
		return
	}

	alerts := make([]models.Alert, 0)
	for result.Next(ctx) {
		record := result.Record()
		node, _ := record.Get("al")
		n := node.(neo4j.Node)
		props := n.Props
		alerts = append(alerts, models.Alert{
			ID:        props["id"].(string),
			Type:      props["type"].(string),
			Severity:  props["severity"].(string),
			Message:   props["message"].(string),
			Timestamp: props["timestamp"].(string),
			EntityID:  props["entityId"].(string),
			Status:    props["status"].(string),
		})
	}

	c.JSON(http.StatusOK, gin.H{
		"data":  alerts,
		"total": total,
	})
}
