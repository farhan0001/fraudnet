package handlers

import (
	"context"
	"net/http"

	"github.com/fraud-detector/backend/internal/db"
	"github.com/fraud-detector/backend/internal/models"
	"github.com/gin-gonic/gin"
	"github.com/neo4j/neo4j-go-driver/v5/neo4j"
)

func GetAccounts(c *gin.Context) {
	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	status := c.DefaultQuery("status", "")
	sortBy := c.DefaultQuery("sort", "riskScore")
	order := c.DefaultQuery("order", "desc")
	limit := c.DefaultQuery("limit", "25")
	skip := c.DefaultQuery("skip", "0")

	query := `MATCH (a:Account) `
	countQuery := `MATCH (a:Account) `
	params := map[string]interface{}{
		"limitVal": limit,
		"skipVal":  skip,
	}

	if status != "" {
		query += `WHERE a.status = $status `
		countQuery += `WHERE a.status = $status `
		params["status"] = status
	}

	countQuery += `RETURN count(a) as total`

	// Build ORDER BY clause with validated sort field and direction
	orderDir := "DESC"
	if order == "asc" {
		orderDir = "ASC"
	}

	sortField := "a.riskScore"
	switch sortBy {
	case "name":
		sortField = "a.name"
	case "city":
		sortField = "a.city"
	case "status":
		sortField = "a.status"
	case "createdAt":
		sortField = "a.createdAt"
	case "accountType":
		sortField = "a.accountType"
	}

	query += `RETURN a ORDER BY ` + sortField + ` ` + orderDir + ` SKIP toInteger($skipVal) LIMIT toInteger($limitVal)`

	// Get total count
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

	result, err := session.Run(ctx, query, params)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database query failed"})
		return
	}

	accounts := make([]models.Account, 0)
	for result.Next(ctx) {
		record := result.Record()
		node, _ := record.Get("a")
		n := node.(neo4j.Node)
		props := n.Props

		acc := models.Account{
			ID:     props["id"].(string),
			Name:   props["name"].(string),
			Status: props["status"].(string),
		}
		if v, ok := props["email"].(string); ok {
			acc.Email = v
		}
		if v, ok := props["phone"].(string); ok {
			acc.Phone = v
		}
		if v, ok := props["riskScore"].(float64); ok {
			acc.RiskScore = v
		}
		if v, ok := props["createdAt"].(string); ok {
			acc.CreatedAt = v
		}
		if v, ok := props["accountType"].(string); ok {
			acc.AccountType = v
		}
		if v, ok := props["city"].(string); ok {
			acc.City = v
		}
		accounts = append(accounts, acc)
	}

	c.JSON(http.StatusOK, gin.H{
		"data":  accounts,
		"total": total,
	})
}

// SearchAccounts supports server-side search with pagination for infinite scroll dropdowns.
// Searches by name or ID using case-insensitive CONTAINS.
func SearchAccounts(c *gin.Context) {
	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	query := c.DefaultQuery("q", "")
	limit := c.DefaultQuery("limit", "50")
	skip := c.DefaultQuery("skip", "0")

	params := map[string]interface{}{
		"limitVal": limit,
		"skipVal":  skip,
	}

	var cypher, countCypher string
	if query != "" {
		countCypher = `MATCH (a:Account) 
		              WHERE toLower(a.name) CONTAINS toLower($query) OR toLower(a.id) CONTAINS toLower($query)
		              RETURN count(a) as total`
		cypher = `MATCH (a:Account) 
		          WHERE toLower(a.name) CONTAINS toLower($query) OR toLower(a.id) CONTAINS toLower($query)
		          RETURN a ORDER BY a.riskScore DESC SKIP toInteger($skipVal) LIMIT toInteger($limitVal)`
		params["query"] = query
	} else {
		countCypher = `MATCH (a:Account) RETURN count(a) as total`
		cypher = `MATCH (a:Account) 
		          RETURN a ORDER BY a.riskScore DESC SKIP toInteger($skipVal) LIMIT toInteger($limitVal)`
	}

	// Get total count
	total := 0
	countResult, err := session.Run(ctx, countCypher, params)
	if err == nil && countResult.Next(ctx) {
		record := countResult.Record()
		t, _ := record.Get("total")
		total = int(t.(int64))
	}

	result, err := session.Run(ctx, cypher, params)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database query failed"})
		return
	}

	accounts := make([]models.Account, 0)
	for result.Next(ctx) {
		record := result.Record()
		node, _ := record.Get("a")
		n := node.(neo4j.Node)
		props := n.Props

		acc := models.Account{
			ID:     props["id"].(string),
			Name:   props["name"].(string),
			Status: props["status"].(string),
		}
		if v, ok := props["riskScore"].(float64); ok {
			acc.RiskScore = v
		}
		if v, ok := props["city"].(string); ok {
			acc.City = v
		}
		if v, ok := props["accountType"].(string); ok {
			acc.AccountType = v
		}
		if v, ok := props["createdAt"].(string); ok {
			acc.CreatedAt = v
		}
		if v, ok := props["email"].(string); ok {
			acc.Email = v
		}
		accounts = append(accounts, acc)
	}

	c.JSON(http.StatusOK, gin.H{
		"data":  accounts,
		"total": total,
	})
}

func GetAccountByID(c *gin.Context) {
	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	accountID := c.Param("id")

	result, err := session.Run(ctx,
		`MATCH (a:Account {id: $id})
		 OPTIONAL MATCH (a)-[:PERFORMED]->(t:Transaction)
		 OPTIONAL MATCH (a)-[:USES_DEVICE]->(d:Device)
		 OPTIONAL MATCH (a)-[:LOGGED_FROM]->(ip:IPAddress)
		 RETURN a,
		        collect(DISTINCT t) as transactions,
		        collect(DISTINCT d) as devices,
		        collect(DISTINCT ip) as ips`,
		map[string]interface{}{"id": accountID})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database query failed"})
		return
	}

	if !result.Next(ctx) {
		c.JSON(http.StatusNotFound, gin.H{"error": "Account not found"})
		return
	}

	record := result.Record()
	aVal, _ := record.Get("a")
	n := aVal.(neo4j.Node)
	props := n.Props

	account := models.Account{
		ID:     props["id"].(string),
		Name:   props["name"].(string),
		Status: props["status"].(string),
	}
	if v, ok := props["email"].(string); ok {
		account.Email = v
	}
	if v, ok := props["phone"].(string); ok {
		account.Phone = v
	}
	if v, ok := props["riskScore"].(float64); ok {
		account.RiskScore = v
	}
	if v, ok := props["createdAt"].(string); ok {
		account.CreatedAt = v
	}
	if v, ok := props["accountType"].(string); ok {
		account.AccountType = v
	}
	if v, ok := props["city"].(string); ok {
		account.City = v
	}

	// Parse transactions
	var transactions []models.Transaction
	if txVal, ok := record.Get("transactions"); ok {
		txList := txVal.([]interface{})
		for _, tx := range txList {
			if txNode, ok := tx.(neo4j.Node); ok {
				tp := txNode.Props
				t := models.Transaction{
					ID:     tp["id"].(string),
					Status: tp["status"].(string),
				}
				if v, ok := tp["amount"].(float64); ok {
					t.Amount = v
				}
				if v, ok := tp["type"].(string); ok {
					t.Type = v
				}
				if v, ok := tp["timestamp"].(string); ok {
					t.Timestamp = v
				}
				transactions = append(transactions, t)
			}
		}
	}

	// Parse devices
	var devices []models.Device
	if dVal, ok := record.Get("devices"); ok {
		dList := dVal.([]interface{})
		for _, d := range dList {
			if dNode, ok := d.(neo4j.Node); ok {
				dp := dNode.Props
				dev := models.Device{
					ID: dp["id"].(string),
				}
				if v, ok := dp["fingerprint"].(string); ok {
					dev.Fingerprint = v
				}
				if v, ok := dp["type"].(string); ok {
					dev.Type = v
				}
				if v, ok := dp["os"].(string); ok {
					dev.OS = v
				}
				devices = append(devices, dev)
			}
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"account":      account,
		"transactions": transactions,
		"devices":      devices,
	})
}

// GetRiskPath finds shortest path between two suspicious accounts
// This is a graph-native operation that SQL cannot do efficiently
func GetRiskPath(c *gin.Context) {
	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	fromID := c.Query("from")
	toID := c.Query("to")

	if fromID == "" || toID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "from and to query params required"})
		return
	}

	result, err := session.Run(ctx,
		`MATCH path = shortestPath(
		   (a1:Account {id: $from})-[*..10]-(a2:Account {id: $to})
		 )
		 RETURN [n in nodes(path) | {id: n.id, labels: labels(n), props: properties(n)}] as nodes,
		        [r in relationships(path) | {type: type(r), props: properties(r)}] as rels,
		        length(path) as distance`,
		map[string]interface{}{"from": fromID, "to": toID})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database query failed"})
		return
	}

	if !result.Next(ctx) {
		c.JSON(http.StatusNotFound, gin.H{"error": "No path found between accounts"})
		return
	}

	record := result.Record()
	nodes, _ := record.Get("nodes")
	rels, _ := record.Get("rels")
	distance, _ := record.Get("distance")

	c.JSON(http.StatusOK, gin.H{
		"nodes":    nodes,
		"rels":     rels,
		"distance": distance,
	})
}
