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

// GetNetworkGraph returns the full fraud network for visualization
// This is a MULTI-HOP traversal (3+ hops) — a key graph DB advantage
func GetNetworkGraph(c *gin.Context) {
	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	riskFilter := c.DefaultQuery("minRisk", "0")
	limit := c.DefaultQuery("limit", "200")

	// Multi-hop query: Account -> Transaction -> Account -> Device/IP sharing
	// This finds fraud rings by traversing money flow + shared infrastructure
	result, err := session.Run(ctx,
		`MATCH path = (a1:Account)-[:PERFORMED]->(t:Transaction)-[:TO]->(a2:Account)
		 WHERE a1.riskScore >= toFloat($minRisk)
		 WITH a1, a2, t, path
		 OPTIONAL MATCH (a1)-[:USES_DEVICE]->(d:Device)<-[:USES_DEVICE]-(a2)
		 OPTIONAL MATCH (a1)-[:LOGGED_FROM]->(ip:IPAddress)<-[:LOGGED_FROM]-(a2)
		 RETURN a1, a2, t, d, ip
		 LIMIT toInteger($limit)`,
		map[string]interface{}{"minRisk": riskFilter, "limit": limit})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database query failed: " + err.Error()})
		return
	}

	nodeMap := make(map[string]models.GraphNode)
	edges := make([]models.GraphEdge, 0)

	for result.Next(ctx) {
		record := result.Record()

		// Process Account nodes
		if a1Val, ok := record.Get("a1"); ok && a1Val != nil {
			n := a1Val.(neo4j.Node)
			id := n.Props["id"].(string)
			if _, exists := nodeMap[id]; !exists {
				risk := 0.0
				if r, ok := n.Props["riskScore"].(float64); ok {
					risk = r
				}
				nodeMap[id] = models.GraphNode{
					ID:    id,
					Label: "Account",
					Props: n.Props,
					Risk:  risk,
				}
			}
		}

		if a2Val, ok := record.Get("a2"); ok && a2Val != nil {
			n := a2Val.(neo4j.Node)
			id := n.Props["id"].(string)
			if _, exists := nodeMap[id]; !exists {
				risk := 0.0
				if r, ok := n.Props["riskScore"].(float64); ok {
					risk = r
				}
				nodeMap[id] = models.GraphNode{
					ID:    id,
					Label: "Account",
					Props: n.Props,
					Risk:  risk,
				}
			}
		}

		// Process Transaction
		if tVal, ok := record.Get("t"); ok && tVal != nil {
			n := tVal.(neo4j.Node)
			id := n.Props["id"].(string)
			if _, exists := nodeMap[id]; !exists {
				nodeMap[id] = models.GraphNode{
					ID:    id,
					Label: "Transaction",
					Props: n.Props,
				}
			}
			// Add edges
			a1Node := record.Values[0].(neo4j.Node)
			a2Node := record.Values[1].(neo4j.Node)
			edges = append(edges,
				models.GraphEdge{Source: a1Node.Props["id"].(string), Target: id, Type: "PERFORMED"},
				models.GraphEdge{Source: id, Target: a2Node.Props["id"].(string), Type: "TO"},
			)
		}

		// Process Device (shared device = strong fraud signal)
		if dVal, ok := record.Get("d"); ok && dVal != nil {
			n := dVal.(neo4j.Node)
			id := n.Props["id"].(string)
			if _, exists := nodeMap[id]; !exists {
				nodeMap[id] = models.GraphNode{
					ID:    id,
					Label: "Device",
					Props: n.Props,
				}
			}
			a1Node := record.Values[0].(neo4j.Node)
			a2Node := record.Values[1].(neo4j.Node)
			edges = append(edges,
				models.GraphEdge{Source: a1Node.Props["id"].(string), Target: id, Type: "USES_DEVICE"},
				models.GraphEdge{Source: a2Node.Props["id"].(string), Target: id, Type: "USES_DEVICE"},
			)
		}

		// Process IP
		if ipVal, ok := record.Get("ip"); ok && ipVal != nil {
			n := ipVal.(neo4j.Node)
			id := n.Props["id"].(string)
			if _, exists := nodeMap[id]; !exists {
				nodeMap[id] = models.GraphNode{
					ID:    id,
					Label: "IPAddress",
					Props: n.Props,
				}
			}
			a1Node := record.Values[0].(neo4j.Node)
			a2Node := record.Values[1].(neo4j.Node)
			edges = append(edges,
				models.GraphEdge{Source: a1Node.Props["id"].(string), Target: id, Type: "LOGGED_FROM"},
				models.GraphEdge{Source: a2Node.Props["id"].(string), Target: id, Type: "LOGGED_FROM"},
			)
		}
	}

	// Convert map to slice
	nodes := make([]models.GraphNode, 0, len(nodeMap))
	for _, n := range nodeMap {
		nodes = append(nodes, n)
	}

	// Deduplicate edges
	edgeSet := make(map[string]bool)
	uniqueEdges := make([]models.GraphEdge, 0)
	for _, e := range edges {
		key := e.Source + "-" + e.Type + "-" + e.Target
		if !edgeSet[key] {
			edgeSet[key] = true
			uniqueEdges = append(uniqueEdges, e)
		}
	}

	c.JSON(http.StatusOK, models.NetworkGraph{Nodes: nodes, Edges: uniqueEdges})
}

// GetAccountNetwork returns the network around a specific account (ego graph)
// Multi-hop: Account -> Transactions -> Other Accounts -> Their devices/IPs
func GetAccountNetwork(c *gin.Context) {
	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	accountID := c.Param("id")

	// 3-hop traversal from a single account
	result, err := session.Run(ctx,
		`MATCH (center:Account {id: $accountId})
		 OPTIONAL MATCH (center)-[:PERFORMED]->(t:Transaction)-[:TO]->(neighbor:Account)
		 OPTIONAL MATCH (center)-[:USES_DEVICE]->(d:Device)
		 OPTIONAL MATCH (center)-[:LOGGED_FROM]->(ip:IPAddress)
		 OPTIONAL MATCH (neighbor)-[:USES_DEVICE]->(nd:Device)<-[:USES_DEVICE]-(center)
		 RETURN center, t, neighbor, d, ip, nd
		 LIMIT 100`,
		map[string]interface{}{"accountId": accountID})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database query failed"})
		return
	}

	nodeMap := make(map[string]models.GraphNode)
	edges := make([]models.GraphEdge, 0)

	for result.Next(ctx) {
		record := result.Record()

		if cVal, ok := record.Get("center"); ok && cVal != nil {
			n := cVal.(neo4j.Node)
			id := n.Props["id"].(string)
			risk := 0.0
			if r, ok := n.Props["riskScore"].(float64); ok {
				risk = r
			}
			nodeMap[id] = models.GraphNode{ID: id, Label: "Account", Props: n.Props, Risk: risk}
		}

		if tVal, ok := record.Get("t"); ok && tVal != nil {
			n := tVal.(neo4j.Node)
			id := n.Props["id"].(string)
			nodeMap[id] = models.GraphNode{ID: id, Label: "Transaction", Props: n.Props}
			edges = append(edges, models.GraphEdge{Source: accountID, Target: id, Type: "PERFORMED"})

			if nVal, ok := record.Get("neighbor"); ok && nVal != nil {
				nn := nVal.(neo4j.Node)
				nid := nn.Props["id"].(string)
				risk := 0.0
				if r, ok := nn.Props["riskScore"].(float64); ok {
					risk = r
				}
				nodeMap[nid] = models.GraphNode{ID: nid, Label: "Account", Props: nn.Props, Risk: risk}
				edges = append(edges, models.GraphEdge{Source: id, Target: nid, Type: "TO"})
			}
		}

		if dVal, ok := record.Get("d"); ok && dVal != nil {
			n := dVal.(neo4j.Node)
			id := n.Props["id"].(string)
			nodeMap[id] = models.GraphNode{ID: id, Label: "Device", Props: n.Props}
			edges = append(edges, models.GraphEdge{Source: accountID, Target: id, Type: "USES_DEVICE"})
		}

		if ipVal, ok := record.Get("ip"); ok && ipVal != nil {
			n := ipVal.(neo4j.Node)
			id := n.Props["id"].(string)
			nodeMap[id] = models.GraphNode{ID: id, Label: "IPAddress", Props: n.Props}
			edges = append(edges, models.GraphEdge{Source: accountID, Target: id, Type: "LOGGED_FROM"})
		}
	}

	nodes := make([]models.GraphNode, 0, len(nodeMap))
	for _, n := range nodeMap {
		nodes = append(nodes, n)
	}

	edgeSet := make(map[string]bool)
	uniqueEdges := make([]models.GraphEdge, 0)
	for _, e := range edges {
		key := e.Source + "-" + e.Type + "-" + e.Target
		if !edgeSet[key] {
			edgeSet[key] = true
			uniqueEdges = append(uniqueEdges, e)
		}
	}

	c.JSON(http.StatusOK, models.NetworkGraph{Nodes: nodes, Edges: uniqueEdges})
}

// DetectFraudRings uses graph pattern matching to find circular money flows
// This is THE query that's awkward in relational DBs — cycle detection
func DetectFraudRings(c *gin.Context) {
	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	minHopsStr := c.DefaultQuery("minHops", "3")
	maxHopsStr := c.DefaultQuery("maxHops", "6")

	// Validate and sanitize: only allow integers 1-10
	minHops, err := strconv.Atoi(minHopsStr)
	if err != nil || minHops < 1 || minHops > 10 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "minHops must be an integer between 1 and 10"})
		return
	}
	maxHops, err := strconv.Atoi(maxHopsStr)
	if err != nil || maxHops < minHops || maxHops > 10 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "maxHops must be an integer between minHops and 10"})
		return
	}

	// Safe to concatenate since we validated as integers above
	// Note: Cypher variable-length relationships don't support parameterized bounds
	result, err := session.Run(ctx,
		`MATCH path = (a:Account)-[:PERFORMED]->(:Transaction)-[:TO*`+strconv.Itoa(minHops)+`..`+strconv.Itoa(maxHops)+`]->(a)
		 WHERE a.riskScore > 0.5
		 WITH a, path, length(path) as pathLength
		 RETURN a.id as ringLeader, a.name as name, a.riskScore as risk, pathLength
		 ORDER BY pathLength DESC
		 LIMIT 20`,
		nil)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database query failed: " + err.Error()})
		return
	}

	type RingResult struct {
		RingLeader string  `json:"ringLeader"`
		Name       string  `json:"name"`
		Risk       float64 `json:"risk"`
		PathLength int     `json:"pathLength"`
	}

	rings := make([]RingResult, 0)
	for result.Next(ctx) {
		record := result.Record()
		leader, _ := record.Get("ringLeader")
		name, _ := record.Get("name")
		risk, _ := record.Get("risk")
		pathLen, _ := record.Get("pathLength")
		rings = append(rings, RingResult{
			RingLeader: leader.(string),
			Name:       name.(string),
			Risk:       risk.(float64),
			PathLength: int(pathLen.(int64)),
		})
	}

	c.JSON(http.StatusOK, rings)
}

// GetSharedInfrastructure finds accounts sharing devices or IPs (strong fraud indicator)
func GetSharedInfrastructure(c *gin.Context) {
	ctx := context.Background()
	session := db.GetSession(ctx)
	defer session.Close(ctx)

	// Find accounts that share devices or IP addresses — classic mule detection
	result, err := session.Run(ctx,
		`MATCH (a1:Account)-[:USES_DEVICE]->(d:Device)<-[:USES_DEVICE]-(a2:Account)
		 WHERE a1.id < a2.id
		 RETURN a1.id as account1, a1.name as name1, a1.riskScore as risk1,
		        a2.id as account2, a2.name as name2, a2.riskScore as risk2,
		        d.id as deviceId, d.fingerprint as fingerprint, 'device' as sharedType
		 UNION
		 MATCH (a1:Account)-[:LOGGED_FROM]->(ip:IPAddress)<-[:LOGGED_FROM]-(a2:Account)
		 WHERE a1.id < a2.id AND (ip.isVpn = true OR ip.isTor = true)
		 RETURN a1.id as account1, a1.name as name1, a1.riskScore as risk1,
		        a2.id as account2, a2.name as name2, a2.riskScore as risk2,
		        ip.id as deviceId, ip.address as fingerprint, 'suspicious_ip' as sharedType
		 ORDER BY risk1 DESC
		 LIMIT 50`,
		nil)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database query failed"})
		return
	}

	type SharedLink struct {
		Account1    string  `json:"account1"`
		Name1       string  `json:"name1"`
		Risk1       float64 `json:"risk1"`
		Account2    string  `json:"account2"`
		Name2       string  `json:"name2"`
		Risk2       float64 `json:"risk2"`
		SharedID    string  `json:"sharedId"`
		Fingerprint string  `json:"fingerprint"`
		SharedType  string  `json:"sharedType"`
	}

	links := make([]SharedLink, 0)
	for result.Next(ctx) {
		record := result.Record()
		a1, _ := record.Get("account1")
		n1, _ := record.Get("name1")
		r1, _ := record.Get("risk1")
		a2, _ := record.Get("account2")
		n2, _ := record.Get("name2")
		r2, _ := record.Get("risk2")
		did, _ := record.Get("deviceId")
		fp, _ := record.Get("fingerprint")
		st, _ := record.Get("sharedType")

		links = append(links, SharedLink{
			Account1:    a1.(string),
			Name1:       n1.(string),
			Risk1:       r1.(float64),
			Account2:    a2.(string),
			Name2:       n2.(string),
			Risk2:       r2.(float64),
			SharedID:    did.(string),
			Fingerprint: fp.(string),
			SharedType:  st.(string),
		})
	}

	c.JSON(http.StatusOK, links)
}
