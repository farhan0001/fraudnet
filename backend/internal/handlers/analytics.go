package handlers

import (
	"context"
	"net/http"
	"time"

	"github.com/fraud-detector/backend/internal/cache"
	"github.com/fraud-detector/backend/internal/db"
	"github.com/fraud-detector/backend/internal/logger"
	"github.com/gin-gonic/gin"
)

// RiskPropagation calculates how risk spreads through the network.
// An account connected to high-risk neighbors should itself be flagged.
// This is a graph-native computation (similar to PageRank) — impossible in SQL.
func RiskPropagation(c *gin.Context) {
	// Cache for 60 seconds — heavy graph computation
	cacheKey := cache.CacheKey(c)
	if cache.ServeFromCache(c, cacheKey) {
		return
	}

	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	// For each account, calculate "propagated risk" based on:
	// 1. Its own risk score
	// 2. Average risk of accounts it transacted with (1 hop)
	// 3. Whether it shares devices/IPs with flagged accounts (2 hops)
	// Formula: propagatedRisk = 0.4 * ownRisk + 0.35 * neighborAvgRisk + 0.25 * sharedInfraRisk
	result, err := session.Run(ctx,
		`MATCH (a:Account)
		 OPTIONAL MATCH (a)-[:PERFORMED]->(:Transaction)-[:TO]->(neighbor:Account)
		 WITH a, a.riskScore as ownRisk,
		      coalesce(avg(neighbor.riskScore), 0) as neighborAvgRisk,
		      count(neighbor) as neighborCount
		 OPTIONAL MATCH (a)-[:USES_DEVICE]->(d:Device)<-[:USES_DEVICE]-(sharer:Account)
		 WHERE sharer.id <> a.id
		 WITH a, ownRisk, neighborAvgRisk, neighborCount,
		      coalesce(avg(sharer.riskScore), 0) as sharedInfraRisk,
		      count(DISTINCT sharer) as sharedDeviceCount
		 WITH a, ownRisk, neighborAvgRisk, sharedInfraRisk, neighborCount, sharedDeviceCount,
		      (0.4 * ownRisk + 0.35 * neighborAvgRisk + 0.25 * sharedInfraRisk) as propagatedRisk
		 WHERE propagatedRisk > 0.2
		 RETURN a.id as id, a.name as name, a.status as status,
		        ownRisk, neighborAvgRisk, sharedInfraRisk, propagatedRisk,
		        neighborCount, sharedDeviceCount
		 ORDER BY propagatedRisk DESC
		 LIMIT 20`,
		nil)
	if err != nil {
		logger.Error("analytics query failed", "error", err.Error(), "path", c.Request.URL.Path)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error", "message": "Query execution failed. Please try again."})
		return
	}

	type RiskPropResult struct {
		ID                string  `json:"id"`
		Name              string  `json:"name"`
		Status            string  `json:"status"`
		OwnRisk           float64 `json:"ownRisk"`
		NeighborAvgRisk   float64 `json:"neighborAvgRisk"`
		SharedInfraRisk   float64 `json:"sharedInfraRisk"`
		PropagatedRisk    float64 `json:"propagatedRisk"`
		NeighborCount     int     `json:"neighborCount"`
		SharedDeviceCount int     `json:"sharedDeviceCount"`
	}

	results := make([]RiskPropResult, 0)
	for result.Next(ctx) {
		record := result.Record()
		id, _ := record.Get("id")
		name, _ := record.Get("name")
		status, _ := record.Get("status")
		ownRisk, _ := record.Get("ownRisk")
		neighborAvgRisk, _ := record.Get("neighborAvgRisk")
		sharedInfraRisk, _ := record.Get("sharedInfraRisk")
		propagatedRisk, _ := record.Get("propagatedRisk")
		neighborCount, _ := record.Get("neighborCount")
		sharedDeviceCount, _ := record.Get("sharedDeviceCount")

		results = append(results, RiskPropResult{
			ID:                id.(string),
			Name:              name.(string),
			Status:            status.(string),
			OwnRisk:           ownRisk.(float64),
			NeighborAvgRisk:   neighborAvgRisk.(float64),
			SharedInfraRisk:   sharedInfraRisk.(float64),
			PropagatedRisk:    propagatedRisk.(float64),
			NeighborCount:     int(neighborCount.(int64)),
			SharedDeviceCount: int(sharedDeviceCount.(int64)),
		})
	}

	c.Header("X-Cache", "MISS")
	cache.Store(cacheKey, results, 60*time.Second)
	c.JSON(http.StatusOK, results)
}

// TemporalVelocity finds accounts with suspiciously rapid transaction patterns.
// "Show me accounts that sent/received multiple transactions within a short window"
// This is trivial in a graph (compare timestamps along paths) but requires
// self-joins with window functions in SQL.
func TemporalVelocity(c *gin.Context) {
	cacheKey := cache.CacheKey(c)
	if cache.ServeFromCache(c, cacheKey) {
		return
	}

	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	// Find accounts with 3+ transactions within the same day (velocity anomaly)
	result, err := session.Run(ctx,
		`MATCH (a:Account)-[:PERFORMED]->(t:Transaction)
		 WITH a, t, substring(t.timestamp, 0, 10) as txDate
		 WITH a, txDate, count(t) as txCount, sum(t.amount) as totalAmount,
		      collect(t.timestamp) as timestamps
		 WHERE txCount >= 3
		 RETURN a.id as accountId, a.name as name, a.riskScore as riskScore,
		        txDate, txCount, totalAmount,
		        timestamps[0] as firstTx, timestamps[txCount-1] as lastTx
		 ORDER BY txCount DESC, totalAmount DESC
		 LIMIT 20`,
		nil)
	if err != nil {
		logger.Error("analytics query failed", "error", err.Error(), "path", c.Request.URL.Path)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error", "message": "Query execution failed. Please try again."})
		return
	}

	type VelocityResult struct {
		AccountID   string  `json:"accountId"`
		Name        string  `json:"name"`
		RiskScore   float64 `json:"riskScore"`
		Date        string  `json:"date"`
		TxCount     int     `json:"txCount"`
		TotalAmount float64 `json:"totalAmount"`
		FirstTx     string  `json:"firstTx"`
		LastTx      string  `json:"lastTx"`
	}

	results := make([]VelocityResult, 0)
	for result.Next(ctx) {
		record := result.Record()
		accountId, _ := record.Get("accountId")
		name, _ := record.Get("name")
		riskScore, _ := record.Get("riskScore")
		txDate, _ := record.Get("txDate")
		txCount, _ := record.Get("txCount")
		totalAmount, _ := record.Get("totalAmount")
		firstTx, _ := record.Get("firstTx")
		lastTx, _ := record.Get("lastTx")

		results = append(results, VelocityResult{
			AccountID:   accountId.(string),
			Name:        name.(string),
			RiskScore:   riskScore.(float64),
			Date:        txDate.(string),
			TxCount:     int(txCount.(int64)),
			TotalAmount: totalAmount.(float64),
			FirstTx:     firstTx.(string),
			LastTx:      lastTx.(string),
		})
	}

	c.JSON(http.StatusOK, results)
}

// CommunityDetection finds clusters of tightly connected accounts.
// Uses connected component logic — accounts that transact heavily within
// a group but rarely outside it are likely organized rings.
func CommunityDetection(c *gin.Context) {
	cacheKey := cache.CacheKey(c)
	if cache.ServeFromCache(c, cacheKey) {
		return
	}

	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	// Find clusters: groups of accounts connected by transactions + shared devices
	// Accounts with many mutual connections form a community
	result, err := session.Run(ctx,
		`MATCH (a:Account)-[:PERFORMED]->(:Transaction)-[:TO]->(b:Account)
		 WHERE a.id < b.id
		 WITH a, b, count(*) as txCount
		 WHERE txCount >= 2
		 OPTIONAL MATCH (a)-[:USES_DEVICE]->(d:Device)<-[:USES_DEVICE]-(b)
		 WITH a, b, txCount, count(d) as sharedDevices
		 WITH a, b, txCount, sharedDevices, (txCount + sharedDevices * 3) as connectionStrength
		 ORDER BY connectionStrength DESC
		 LIMIT 30
		 RETURN a.id as account1Id, a.name as account1Name, a.riskScore as risk1,
		        b.id as account2Id, b.name as account2Name, b.riskScore as risk2,
		        txCount, sharedDevices, connectionStrength`,
		nil)
	if err != nil {
		logger.Error("analytics query failed", "error", err.Error(), "path", c.Request.URL.Path)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error", "message": "Query execution failed. Please try again."})
		return
	}

	type CommunityLink struct {
		Account1ID         string  `json:"account1Id"`
		Account1Name       string  `json:"account1Name"`
		Risk1              float64 `json:"risk1"`
		Account2ID         string  `json:"account2Id"`
		Account2Name       string  `json:"account2Name"`
		Risk2              float64 `json:"risk2"`
		TxCount            int     `json:"txCount"`
		SharedDevices      int     `json:"sharedDevices"`
		ConnectionStrength int     `json:"connectionStrength"`
	}

	results := make([]CommunityLink, 0)
	for result.Next(ctx) {
		record := result.Record()
		a1id, _ := record.Get("account1Id")
		a1name, _ := record.Get("account1Name")
		r1, _ := record.Get("risk1")
		a2id, _ := record.Get("account2Id")
		a2name, _ := record.Get("account2Name")
		r2, _ := record.Get("risk2")
		txCount, _ := record.Get("txCount")
		sharedDevices, _ := record.Get("sharedDevices")
		connStrength, _ := record.Get("connectionStrength")

		results = append(results, CommunityLink{
			Account1ID:         a1id.(string),
			Account1Name:       a1name.(string),
			Risk1:              r1.(float64),
			Account2ID:         a2id.(string),
			Account2Name:       a2name.(string),
			Risk2:              r2.(float64),
			TxCount:            int(txCount.(int64)),
			SharedDevices:      int(sharedDevices.(int64)),
			ConnectionStrength: int(connStrength.(int64)),
		})
	}

	c.JSON(http.StatusOK, results)
}

// FindPath finds the shortest path between two accounts with full details.
// Returns the complete path with all intermediate nodes and relationships.
// This is graph DB's signature operation — BFS/DFS is a built-in primitive.
func FindPath(c *gin.Context) {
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
		   (a1:Account {id: $from})-[*..20]->(a2:Account {id: $to})
		 )
		 WITH path, length(path) as distance,
		      [n in nodes(path) | {
		        id: n.id,
		        labels: labels(n),
		        name: CASE WHEN n.name IS NOT NULL THEN n.name ELSE n.id END,
		        risk: CASE WHEN n.riskScore IS NOT NULL THEN n.riskScore ELSE 0 END,
		        status: CASE WHEN n.status IS NOT NULL THEN n.status ELSE 'unknown' END,
		        amount: CASE WHEN n.amount IS NOT NULL THEN n.amount ELSE 0 END,
		        type: CASE WHEN n.type IS NOT NULL THEN n.type ELSE '' END,
		        city: CASE WHEN n.city IS NOT NULL THEN n.city ELSE '' END
		      }] as pathNodes,
		      [r in relationships(path) | {
		        type: type(r),
		        source: startNode(r).id,
		        target: endNode(r).id
		      }] as pathRels
		 RETURN pathNodes, pathRels, distance`,
		map[string]interface{}{"from": fromID, "to": toID})
	if err != nil {
		logger.Error("analytics query failed", "error", err.Error(), "path", c.Request.URL.Path)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error", "message": "Query execution failed. Please try again."})
		return
	}

	if !result.Next(ctx) {
		c.JSON(http.StatusNotFound, gin.H{"error": "No path found between these accounts"})
		return
	}

	record := result.Record()
	pathNodes, _ := record.Get("pathNodes")
	pathRels, _ := record.Get("pathRels")
	distance, _ := record.Get("distance")

	c.JSON(http.StatusOK, gin.H{
		"nodes":    pathNodes,
		"edges":    pathRels,
		"distance": distance,
	})
}

// GetFraudRingMembers returns detailed information about a specific fraud ring
// including all members and their transaction patterns within the ring.
func GetFraudRingMembers(c *gin.Context) {
	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	ringID := c.Param("id")

	result, err := session.Run(ctx,
		`MATCH (a:Account)-[:MEMBER_OF]->(fr:FraudRing {id: $ringId})
		 OPTIONAL MATCH (a)-[:PERFORMED]->(t:Transaction)-[:TO]->(other:Account)-[:MEMBER_OF]->(fr)
		 WITH fr, a, count(t) as internalTxCount, sum(t.amount) as internalAmount
		 RETURN fr.name as ringName, fr.riskLevel as riskLevel, fr.description as description,
		        a.id as memberId, a.name as memberName, a.riskScore as memberRisk,
		        a.city as memberCity, internalTxCount, internalAmount
		 ORDER BY memberRisk DESC`,
		map[string]interface{}{"ringId": ringID})
	if err != nil {
		logger.Error("analytics query failed", "error", err.Error(), "path", c.Request.URL.Path)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error", "message": "Query execution failed. Please try again."})
		return
	}

	type Member struct {
		ID              string  `json:"id"`
		Name            string  `json:"name"`
		Risk            float64 `json:"risk"`
		City            string  `json:"city"`
		InternalTxCount int     `json:"internalTxCount"`
		InternalAmount  float64 `json:"internalAmount"`
	}

	var ringName, riskLevel, description string
	members := make([]Member, 0)

	for result.Next(ctx) {
		record := result.Record()
		if ringName == "" {
			rn, _ := record.Get("ringName")
			rl, _ := record.Get("riskLevel")
			desc, _ := record.Get("description")
			ringName = rn.(string)
			riskLevel = rl.(string)
			if d, ok := desc.(string); ok {
				description = d
			}
		}

		mid, _ := record.Get("memberId")
		mname, _ := record.Get("memberName")
		mrisk, _ := record.Get("memberRisk")
		mcity, _ := record.Get("memberCity")
		itxc, _ := record.Get("internalTxCount")
		iamt, _ := record.Get("internalAmount")

		city := ""
		if c, ok := mcity.(string); ok {
			city = c
		}
		amount := 0.0
		if a, ok := iamt.(float64); ok {
			amount = a
		}

		members = append(members, Member{
			ID:              mid.(string),
			Name:            mname.(string),
			Risk:            mrisk.(float64),
			City:            city,
			InternalTxCount: int(itxc.(int64)),
			InternalAmount:  amount,
		})
	}

	if ringName == "" {
		c.JSON(http.StatusNotFound, gin.H{"error": "Fraud ring not found"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"name":        ringName,
		"riskLevel":   riskLevel,
		"description": description,
		"members":     members,
		"memberCount": len(members),
	})
}

// GetFraudRings returns all detected fraud rings with member counts.
func GetFraudRings(c *gin.Context) {
	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	result, err := session.Run(ctx,
		`MATCH (fr:FraudRing)
		 OPTIONAL MATCH (a:Account)-[:MEMBER_OF]->(fr)
		 OPTIONAL MATCH (a)-[:PERFORMED]->(t:Transaction {status: 'flagged'})
		 WITH fr, count(DISTINCT a) as memberCount, sum(t.amount) as totalFraudAmount
		 RETURN fr.id as id, fr.name as name, fr.riskLevel as riskLevel,
		        fr.description as description, memberCount, totalFraudAmount
		 ORDER BY totalFraudAmount DESC`,
		nil)
	if err != nil {
		logger.Error("analytics query failed", "error", err.Error(), "path", c.Request.URL.Path)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error", "message": "Query execution failed. Please try again."})
		return
	}

	type FraudRingInfo struct {
		ID               string  `json:"id"`
		Name             string  `json:"name"`
		RiskLevel        string  `json:"riskLevel"`
		Description      string  `json:"description"`
		MemberCount      int     `json:"memberCount"`
		TotalFraudAmount float64 `json:"totalFraudAmount"`
	}

	results := make([]FraudRingInfo, 0)
	for result.Next(ctx) {
		record := result.Record()
		id, _ := record.Get("id")
		name, _ := record.Get("name")
		rl, _ := record.Get("riskLevel")
		desc, _ := record.Get("description")
		mc, _ := record.Get("memberCount")
		tfa, _ := record.Get("totalFraudAmount")

		description := ""
		if d, ok := desc.(string); ok {
			description = d
		}
		amount := 0.0
		if a, ok := tfa.(float64); ok {
			amount = a
		}

		results = append(results, FraudRingInfo{
			ID:               id.(string),
			Name:             name.(string),
			RiskLevel:        rl.(string),
			Description:      description,
			MemberCount:      int(mc.(int64)),
			TotalFraudAmount: amount,
		})
	}

	c.JSON(http.StatusOK, results)
}
