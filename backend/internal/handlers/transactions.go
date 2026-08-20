package handlers

import (
	"context"
	"net/http"
	"strconv"

	"github.com/fraud-detector/backend/internal/db"
	"github.com/fraud-detector/backend/internal/models"
	"github.com/gin-gonic/gin"
	"github.com/neo4j/neo4j-go-driver/v5/neo4j"
)

func GetTransactions(c *gin.Context) {
	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	status := c.DefaultQuery("status", "")
	txType := c.DefaultQuery("type", "")
	sortBy := c.DefaultQuery("sort", "timestamp")
	order := c.DefaultQuery("order", "desc")
	limit := c.DefaultQuery("limit", "25")
	skip := c.DefaultQuery("skip", "0")

	matchClause := `MATCH (from:Account)-[:PERFORMED]->(t:Transaction)-[:TO]->(to:Account) `
	params := map[string]interface{}{
		"limitVal": limit,
		"skipVal":  skip,
	}
	conditions := []string{}

	if status != "" {
		conditions = append(conditions, "t.status = $status")
		params["status"] = status
	}
	if txType != "" {
		conditions = append(conditions, "t.type = $type")
		params["type"] = txType
	}

	whereClause := ""
	if len(conditions) > 0 {
		whereClause = "WHERE "
		for i, cond := range conditions {
			if i > 0 {
				whereClause += " AND "
			}
			whereClause += cond
		}
		whereClause += " "
	}

	// Count query
	countQuery := matchClause + whereClause + `RETURN count(t) as total`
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

	// Data query with sorting
	orderDir := "DESC"
	if order == "asc" {
		orderDir = "ASC"
	}
	sortField := "t.timestamp"
	switch sortBy {
	case "id":
		sortField = "t.id"
	case "amount":
		sortField = "t.amount"
	case "type":
		sortField = "t.type"
	case "status":
		sortField = "t.status"
	case "fromName":
		sortField = "from.name"
	case "toName":
		sortField = "to.name"
	}

	query := matchClause + whereClause + `RETURN t, from.id as fromId, from.name as fromName, to.id as toId, to.name as toName
	          ORDER BY ` + sortField + ` ` + orderDir + ` SKIP toInteger($skipVal) LIMIT toInteger($limitVal)`

	result, err := session.Run(ctx, query, params)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database query failed"})
		return
	}

	type TransactionWithParties struct {
		models.Transaction
		FromName string `json:"fromName"`
		ToName   string `json:"toName"`
	}

	transactions := make([]TransactionWithParties, 0)
	for result.Next(ctx) {
		record := result.Record()
		tVal, _ := record.Get("t")
		n := tVal.(neo4j.Node)
		props := n.Props

		tx := TransactionWithParties{}
		tx.ID = props["id"].(string)
		tx.Status = props["status"].(string)
		if v, ok := props["amount"].(float64); ok {
			tx.Amount = v
		}
		if v, ok := props["currency"].(string); ok {
			tx.Currency = v
		}
		if v, ok := props["type"].(string); ok {
			tx.Type = v
		}
		if v, ok := props["timestamp"].(string); ok {
			tx.Timestamp = v
		}

		if v, ok := record.Get("fromId"); ok {
			tx.FromID = v.(string)
		}
		if v, ok := record.Get("toId"); ok {
			tx.ToID = v.(string)
		}
		if v, ok := record.Get("fromName"); ok {
			tx.FromName = v.(string)
		}
		if v, ok := record.Get("toName"); ok {
			tx.ToName = v.(string)
		}

		transactions = append(transactions, tx)
	}

	c.JSON(http.StatusOK, gin.H{
		"data":  transactions,
		"total": total,
	})
}

// SearchTransactions searches transactions by ID, from/to account name with pagination.
func SearchTransactions(c *gin.Context) {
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
		countCypher = `MATCH (from:Account)-[:PERFORMED]->(t:Transaction)-[:TO]->(to:Account)
		              WHERE toLower(t.id) CONTAINS toLower($query) 
		                 OR toLower(from.name) CONTAINS toLower($query)
		                 OR toLower(to.name) CONTAINS toLower($query)
		              RETURN count(t) as total`
		cypher = `MATCH (from:Account)-[:PERFORMED]->(t:Transaction)-[:TO]->(to:Account)
		          WHERE toLower(t.id) CONTAINS toLower($query) 
		             OR toLower(from.name) CONTAINS toLower($query)
		             OR toLower(to.name) CONTAINS toLower($query)
		          RETURN t, from.id as fromId, from.name as fromName, to.id as toId, to.name as toName
		          ORDER BY t.timestamp DESC SKIP toInteger($skipVal) LIMIT toInteger($limitVal)`
		params["query"] = query
	} else {
		countCypher = `MATCH (t:Transaction) RETURN count(t) as total`
		cypher = `MATCH (from:Account)-[:PERFORMED]->(t:Transaction)-[:TO]->(to:Account)
		          RETURN t, from.id as fromId, from.name as fromName, to.id as toId, to.name as toName
		          ORDER BY t.timestamp DESC SKIP toInteger($skipVal) LIMIT toInteger($limitVal)`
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

	type TransactionWithParties struct {
		models.Transaction
		FromName string `json:"fromName"`
		ToName   string `json:"toName"`
	}

	transactions := make([]TransactionWithParties, 0)
	for result.Next(ctx) {
		record := result.Record()
		tVal, _ := record.Get("t")
		n := tVal.(neo4j.Node)
		props := n.Props

		tx := TransactionWithParties{}
		tx.ID = props["id"].(string)
		tx.Status = props["status"].(string)
		if v, ok := props["amount"].(float64); ok {
			tx.Amount = v
		}
		if v, ok := props["currency"].(string); ok {
			tx.Currency = v
		}
		if v, ok := props["type"].(string); ok {
			tx.Type = v
		}
		if v, ok := props["timestamp"].(string); ok {
			tx.Timestamp = v
		}
		if v, ok := record.Get("fromId"); ok {
			tx.FromID = v.(string)
		}
		if v, ok := record.Get("toId"); ok {
			tx.ToID = v.(string)
		}
		if v, ok := record.Get("fromName"); ok {
			tx.FromName = v.(string)
		}
		if v, ok := record.Get("toName"); ok {
			tx.ToName = v.(string)
		}
		transactions = append(transactions, tx)
	}

	c.JSON(http.StatusOK, gin.H{
		"data":  transactions,
		"total": total,
	})
}

// GetMoneyTrail traces money flow through multiple accounts (multi-hop)
// This demonstrates variable-length path traversal — extremely expensive in SQL
func GetMoneyTrail(c *gin.Context) {
	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	accountID := c.Param("id")
	depthStr := c.DefaultQuery("depth", "4")

	// Validate depth: only allow integers 1-8
	depth, err := strconv.Atoi(depthStr)
	if err != nil || depth < 1 || depth > 8 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "depth must be an integer between 1 and 8"})
		return
	}

	// Safe to concatenate since we validated as integer above
	// Note: Cypher variable-length relationships don't support parameterized bounds
	result, err := session.Run(ctx,
		`MATCH trail = (start:Account {id: $accountId})-[:PERFORMED]->(:Transaction)-[:TO]->(:Account)-[:PERFORMED*1..`+strconv.Itoa(depth)+`]->(:Transaction)
		 WITH trail, length(trail) as len
		 ORDER BY len DESC
		 LIMIT 10
		 UNWIND nodes(trail) as n
		 WITH DISTINCT n
		 RETURN n, labels(n) as nodeLabels`,
		map[string]interface{}{"accountId": accountID})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database query failed: " + err.Error()})
		return
	}

	nodes := make([]models.GraphNode, 0)
	for result.Next(ctx) {
		record := result.Record()
		nVal, _ := record.Get("n")
		labels, _ := record.Get("nodeLabels")
		n := nVal.(neo4j.Node)

		label := "Unknown"
		if lbls, ok := labels.([]interface{}); ok && len(lbls) > 0 {
			label = lbls[0].(string)
		}

		nodes = append(nodes, models.GraphNode{
			ID:    n.Props["id"].(string),
			Label: label,
			Props: n.Props,
		})
	}

	c.JSON(http.StatusOK, nodes)
}
