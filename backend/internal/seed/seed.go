package seed

import (
	"context"
	"fmt"
	"math/rand"
	"time"

	"github.com/fraud-detector/backend/internal/db"
	"github.com/fraud-detector/backend/internal/logger"
	"github.com/neo4j/neo4j-go-driver/v5/neo4j"
)

var cities = []string{"New York", "Los Angeles", "Chicago", "Miami", "Houston", "San Francisco", "Boston", "Seattle", "Denver", "Atlanta", "Dallas", "Phoenix", "Philadelphia", "Detroit", "Portland", "Las Vegas", "Orlando", "Nashville", "Austin", "San Diego"}
var firstNames = []string{"James", "Maria", "Robert", "Linda", "Michael", "Sarah", "David", "Emily", "John", "Jessica", "William", "Ashley", "Richard", "Amanda", "Joseph", "Stephanie", "Thomas", "Nicole", "Christopher", "Elizabeth", "Daniel", "Megan", "Matthew", "Rachel", "Anthony", "Lauren", "Mark", "Samantha", "Steven", "Katherine", "Andrew", "Olivia", "Kevin", "Hannah", "Brian", "Victoria", "Carlos", "Sofia", "Omar", "Priya", "Ivan", "Mei", "Hassan", "Yuki", "Dmitri", "Fatima", "Raj", "Aisha", "Leo", "Zara"}
var lastNames = []string{"Smith", "Johnson", "Williams", "Brown", "Jones", "Garcia", "Miller", "Davis", "Rodriguez", "Martinez", "Hernandez", "Lopez", "Wilson", "Anderson", "Thomas", "Taylor", "Moore", "Jackson", "Martin", "Lee", "Thompson", "White", "Harris", "Clark", "Lewis", "Robinson", "Walker", "Young", "Allen", "King", "Wright", "Scott", "Green", "Baker", "Adams", "Nelson", "Hill", "Ramirez", "Campbell", "Mitchell"}
var merchantCategories = []string{"Electronics", "Gambling", "Crypto Exchange", "Wire Service", "Jewelry", "Travel", "Restaurant", "Gas Station", "Online Retail", "Luxury Goods", "Cash Advance", "Foreign Exchange", "Pawn Shop", "Money Order", "Gift Cards"}
var merchantNames = []string{"TechVault Electronics", "Lucky Star Casino", "CryptoSwap Exchange", "FastWire International", "Diamond Palace", "JetSet Travel", "Golden Dragon Restaurant", "QuickFuel Station", "MegaShop Online", "Prestige Luxury Boutique", "ByteStream Digital", "Royal Flush Gaming", "ChainLink Exchange", "MoneyGlobe Transfer", "Silver Crown Jewelers", "QuickCash ATM", "ForexMaster", "GoldPawn Exchange", "SpeedMoney Orders", "GiftKing Wholesale", "DarkNet Bazaar", "HighRoller Lounge", "BitVault Crypto", "SwiftRemit Global", "LuxWatch Dealer"}
var deviceTypes = []string{"mobile", "desktop", "tablet"}
var osTypes = []string{"Android", "iOS", "Windows", "macOS", "Linux"}
var browsers = []string{"Chrome", "Safari", "Firefox", "Edge", "Brave", "Tor Browser"}
var txTypes = []string{"transfer", "withdrawal", "deposit", "payment"}

// batchSize is the number of rows sent per UNWIND query. Each batch is one
// round trip and one transaction, instead of one round trip per row.
const batchSize = 1000

const createTransactionQuery = `UNWIND $rows AS row
	MATCH (from:Account {id: row.fromId}), (to:Account {id: row.toId})
	CREATE (t:Transaction {id: row.id, amount: row.amount, currency: row.currency, type: row.type, status: row.status, timestamp: row.timestamp})
	CREATE (from)-[:PERFORMED]->(t)
	CREATE (t)-[:TO]->(to)`

func Run() error {
	ctx := context.Background()
	session := db.GetWriteSession(ctx)
	defer session.Close(ctx)
	start := time.Now()

	logger.Info("🔄 Clearing existing data...")
	if err := writeBatches(ctx, session, "clear data", "MATCH (n) DETACH DELETE n", nil); err != nil {
		return err
	}

	logger.Info("📦 Creating indexes...")
	indexes := []string{
		"CREATE INDEX IF NOT EXISTS FOR (a:Account) ON (a.id)",
		"CREATE INDEX IF NOT EXISTS FOR (t:Transaction) ON (t.id)",
		"CREATE INDEX IF NOT EXISTS FOR (d:Device) ON (d.id)",
		"CREATE INDEX IF NOT EXISTS FOR (ip:IPAddress) ON (ip.id)",
		"CREATE INDEX IF NOT EXISTS FOR (m:Merchant) ON (m.id)",
		"CREATE INDEX IF NOT EXISTS FOR (al:Alert) ON (al.id)",
		"CREATE INDEX IF NOT EXISTS FOR (fr:FraudRing) ON (fr.id)",
		"CREATE INDEX IF NOT EXISTS FOR (a:Account) ON (a.riskScore)",
		"CREATE INDEX IF NOT EXISTS FOR (t:Transaction) ON (t.status)",
	}
	for _, idx := range indexes {
		if err := writeBatches(ctx, session, "create index", idx, nil); err != nil {
			logger.Warn("index creation failed", "error", err)
		}
	}

	rng := rand.New(rand.NewSource(time.Now().UnixNano()))

	// ========= ACCOUNTS (1500) =========
	numAccounts := 1500
	logger.Info("👤 Creating accounts...", "count", numAccounts)
	accounts := make([]map[string]interface{}, numAccounts)
	for i := 0; i < numAccounts; i++ {
		risk := rng.Float64() * 0.35
		status := "active"

		if i < 150 { // 150 high-risk
			risk = 0.65 + rng.Float64()*0.35
			status = "flagged"
		} else if i < 300 { // 150 medium-risk
			risk = 0.4 + rng.Float64()*0.25
			if rng.Float64() > 0.5 {
				status = "flagged"
			}
		}

		accountType := "personal"
		if rng.Float64() > 0.75 {
			accountType = "business"
		}

		accounts[i] = map[string]interface{}{
			"id":          fmt.Sprintf("ACC-%04d", i+1),
			"name":        firstNames[rng.Intn(len(firstNames))] + " " + lastNames[rng.Intn(len(lastNames))],
			"email":       fmt.Sprintf("user%d@example.com", i+1),
			"phone":       fmt.Sprintf("+1-%03d-%03d-%04d", rng.Intn(900)+100, rng.Intn(900)+100, rng.Intn(9000)+1000),
			"riskScore":   risk,
			"status":      status,
			"createdAt":   randomDate(rng, 2022, 2024),
			"accountType": accountType,
			"city":        cities[rng.Intn(len(cities))],
		}
	}
	if err := writeBatches(ctx, session, "create accounts",
		`UNWIND $rows AS row
		 CREATE (a:Account {
			id: row.id, name: row.name, email: row.email, phone: row.phone,
			riskScore: row.riskScore, status: row.status, createdAt: row.createdAt,
			accountType: row.accountType, city: row.city
		 })`, accounts); err != nil {
		return err
	}

	// ========= DEVICES (200) =========
	numDevices := 200
	logger.Info("📱 Creating devices...", "count", numDevices)
	devices := make([]map[string]interface{}, numDevices)
	for i := 0; i < numDevices; i++ {
		devices[i] = map[string]interface{}{
			"id":          fmt.Sprintf("DEV-%04d", i+1),
			"fingerprint": fmt.Sprintf("fp_%s_%d", randomHex(rng, 12), i),
			"type":        deviceTypes[rng.Intn(len(deviceTypes))],
			"os":          osTypes[rng.Intn(len(osTypes))],
			"browser":     browsers[rng.Intn(len(browsers))],
		}
	}
	if err := writeBatches(ctx, session, "create devices",
		`UNWIND $rows AS row
		 CREATE (d:Device {id: row.id, fingerprint: row.fingerprint, type: row.type, os: row.os, browser: row.browser})`,
		devices); err != nil {
		return err
	}

	// ========= IP ADDRESSES (150) =========
	numIPs := 150
	logger.Info("🌐 Creating IP addresses...", "count", numIPs)
	ips := make([]map[string]interface{}, numIPs)
	for i := 0; i < numIPs; i++ {
		isVPN := i < 50
		isTor := i >= 50 && i < 90
		ips[i] = map[string]interface{}{
			"id":      fmt.Sprintf("IP-%04d", i+1),
			"address": fmt.Sprintf("%d.%d.%d.%d", rng.Intn(223)+1, rng.Intn(256), rng.Intn(256), rng.Intn(254)+1),
			"city":    cities[rng.Intn(len(cities))],
			"country": "US",
			"isVpn":   isVPN,
			"isTor":   isTor,
		}
	}
	if err := writeBatches(ctx, session, "create IP addresses",
		`UNWIND $rows AS row
		 CREATE (ip:IPAddress {id: row.id, address: row.address, city: row.city, country: row.country, isVpn: row.isVpn, isTor: row.isTor})`,
		ips); err != nil {
		return err
	}

	// ========= MERCHANTS (50) =========
	numMerchants := 50
	logger.Info("🏪 Creating merchants...", "count", numMerchants)
	merchants := make([]map[string]interface{}, numMerchants)
	for i := 0; i < numMerchants; i++ {
		riskTier := "low"
		if i < 15 {
			riskTier = "high"
		} else if i < 30 {
			riskTier = "medium"
		}
		merchants[i] = map[string]interface{}{
			"id":       fmt.Sprintf("MER-%04d", i+1),
			"name":     merchantNames[i%len(merchantNames)],
			"category": merchantCategories[rng.Intn(len(merchantCategories))],
			"riskTier": riskTier,
			"city":     cities[rng.Intn(len(cities))],
			"country":  "US",
		}
	}
	if err := writeBatches(ctx, session, "create merchants",
		`UNWIND $rows AS row
		 CREATE (m:Merchant {id: row.id, name: row.name, category: row.category, riskTier: row.riskTier, city: row.city, country: row.country})`,
		merchants); err != nil {
		return err
	}

	// ========= TRANSACTIONS (6000) =========
	numTransactions := 6000
	logger.Info("💸 Creating transactions...", "count", numTransactions)
	transactions := make([]map[string]interface{}, 0, numTransactions)
	for i := 0; i < numTransactions; i++ {
		fromIdx := rng.Intn(numAccounts)
		toIdx := rng.Intn(numAccounts)
		for toIdx == fromIdx {
			toIdx = rng.Intn(numAccounts)
		}

		amount := rng.Float64()*500 + 10
		status := "completed"
		txType := txTypes[rng.Intn(len(txTypes))]

		// High-risk accounts more likely to have flagged transactions
		if fromIdx < 150 || toIdx < 150 {
			if rng.Float64() > 0.35 {
				status = "flagged"
				amount = rng.Float64()*15000 + 500
			}
		} else if fromIdx < 300 || toIdx < 300 {
			if rng.Float64() > 0.7 {
				status = "flagged"
				amount = rng.Float64()*5000 + 200
			}
		} else if rng.Float64() > 0.95 {
			status = "flagged"
			amount = rng.Float64()*3000 + 100
		}

		if status == "flagged" && rng.Float64() > 0.75 {
			status = "blocked"
		}

		transactions = append(transactions, map[string]interface{}{
			"id":        fmt.Sprintf("TX-%05d", i+1),
			"amount":    amount,
			"currency":  "USD",
			"type":      txType,
			"status":    status,
			"timestamp": randomDateTime(rng, 2024),
			"fromId":    accounts[fromIdx]["id"],
			"toId":      accounts[toIdx]["id"],
		})
	}
	if err := writeBatches(ctx, session, "create transactions", createTransactionQuery, transactions); err != nil {
		return err
	}

	// ========= INTER-RING BRIDGE TRANSACTIONS =========
	// Ensure all fraud ring clusters are reachable from each other
	logger.Info("🌉 Creating bridge transactions between rings...")
	var extraTx []map[string]interface{}
	bridges := [][2]int{{5, 35}, {10, 65}, {25, 95}, {40, 125}, {70, 145}, {15, 300}, {50, 400}, {80, 500}, {100, 600}, {130, 700}}
	for i, bridge := range bridges {
		extraTx = append(extraTx, map[string]interface{}{
			"id":        fmt.Sprintf("TX-BR-%03d", i+1),
			"amount":    rng.Float64()*5000 + 1000,
			"currency":  "USD",
			"type":      "transfer",
			"status":    "flagged",
			"timestamp": randomDateTime(rng, 2024),
			"fromId":    accounts[bridge[0]]["id"],
			"toId":      accounts[bridge[1]%numAccounts]["id"],
		})
	}

	// ========= BACKBONE CONNECTIONS =========
	// Create a chain that connects every 10th account to ensure graph connectivity
	logger.Info("🔗 Creating backbone connectivity chain...")
	for i := 0; i < numAccounts-10; i += 10 {
		extraTx = append(extraTx, map[string]interface{}{
			"id":        fmt.Sprintf("TX-CHAIN-%04d", i),
			"amount":    rng.Float64()*1000 + 50,
			"currency":  "USD",
			"type":      "transfer",
			"status":    "completed",
			"timestamp": randomDateTime(rng, 2024),
			"fromId":    accounts[i]["id"],
			"toId":      accounts[i+10]["id"],
		})
	}
	// Also connect some random accounts across the graph for shorter paths
	for i := 0; i < 50; i++ {
		fromIdx := rng.Intn(numAccounts)
		toIdx := rng.Intn(numAccounts)
		for toIdx == fromIdx {
			toIdx = rng.Intn(numAccounts)
		}
		extraTx = append(extraTx, map[string]interface{}{
			"id":        fmt.Sprintf("TX-XLINK-%03d", i),
			"amount":    rng.Float64()*2000 + 100,
			"currency":  "USD",
			"type":      "transfer",
			"status":    "completed",
			"timestamp": randomDateTime(rng, 2024),
			"fromId":    accounts[fromIdx]["id"],
			"toId":      accounts[toIdx]["id"],
		})
	}

	// ========= VELOCITY PATTERN TRANSACTIONS =========
	// Create deliberate velocity anomalies — multiple transactions on the same day
	logger.Info("⚡ Creating velocity pattern transactions...")
	velocityAccounts := []int{0, 3, 7, 12, 18, 25, 33, 40, 48, 55, 62, 70, 85, 100, 120}
	for vi, accIdx := range velocityAccounts {
		// Each account gets 4-7 transactions on the same day
		numTx := 4 + rng.Intn(4)
		day := fmt.Sprintf("2024-%02d-%02d", rng.Intn(12)+1, rng.Intn(28)+1)
		for j := 0; j < numTx; j++ {
			toIdx := rng.Intn(numAccounts)
			for toIdx == accIdx {
				toIdx = rng.Intn(numAccounts)
			}
			hour := 8 + j*2 // Spread across the day: 8am, 10am, 12pm, etc.
			extraTx = append(extraTx, map[string]interface{}{
				"id":        fmt.Sprintf("TX-VEL-%03d-%02d", vi, j),
				"amount":    rng.Float64()*8000 + 500,
				"currency":  "USD",
				"type":      "transfer",
				"status":    "flagged",
				"timestamp": fmt.Sprintf("%sT%02d:%02d:00Z", day, hour, rng.Intn(60)),
				"fromId":    accounts[accIdx]["id"],
				"toId":      accounts[toIdx]["id"],
			})
		}
	}
	if err := writeBatches(ctx, session, "create bridge/backbone/velocity transactions", createTransactionQuery, extraTx); err != nil {
		return err
	}

	// ========= DEVICE RELATIONSHIPS =========
	logger.Info("🔗 Creating device relationships...")
	var deviceLinks []map[string]interface{}
	linkDevice := func(accIdx, devIdx int) {
		deviceLinks = append(deviceLinks, map[string]interface{}{"accId": accounts[accIdx]["id"], "devId": devices[devIdx]["id"]})
	}
	// Fraud ring 1: accounts 0-29 share 8 devices
	for i := 0; i < 30; i++ {
		linkDevice(i, rng.Intn(8))
	}
	// Fraud ring 2: accounts 30-59 share 8 devices
	for i := 30; i < 60; i++ {
		linkDevice(i, 8+rng.Intn(8))
	}
	// Fraud ring 3: accounts 60-89 share 6 devices
	for i := 60; i < 90; i++ {
		linkDevice(i, 16+rng.Intn(6))
	}
	// Normal accounts use unique-ish devices
	for i := 150; i < numAccounts; i++ {
		linkDevice(i, 22+rng.Intn(numDevices-22))
	}
	if err := writeBatches(ctx, session, "create device relationships",
		`UNWIND $rows AS row
		 MATCH (a:Account {id: row.accId}), (d:Device {id: row.devId})
		 MERGE (a)-[:USES_DEVICE]->(d)`, deviceLinks); err != nil {
		return err
	}

	// ========= IP RELATIONSHIPS =========
	logger.Info("🌍 Creating IP relationships...")
	var ipLinks []map[string]interface{}
	for i := 0; i < 150; i++ {
		ipIdx := rng.Intn(90) // Suspicious accounts use VPN/Tor IPs (0-89)
		ipLinks = append(ipLinks, map[string]interface{}{"accId": accounts[i]["id"], "ipId": ips[ipIdx]["id"]})
	}
	for i := 150; i < numAccounts; i++ {
		ipIdx := 90 + rng.Intn(numIPs-90)
		ipLinks = append(ipLinks, map[string]interface{}{"accId": accounts[i]["id"], "ipId": ips[ipIdx]["id"]})
	}
	if err := writeBatches(ctx, session, "create IP relationships",
		`UNWIND $rows AS row
		 MATCH (a:Account {id: row.accId}), (ip:IPAddress {id: row.ipId})
		 MERGE (a)-[:LOGGED_FROM]->(ip)`, ipLinks); err != nil {
		return err
	}

	// ========= MERCHANT RELATIONSHIPS =========
	logger.Info("🏪 Creating merchant relationships...")
	var merchantLinks []map[string]interface{}
	for i := 0; i < 500; i++ {
		accIdx := rng.Intn(numAccounts)
		merIdx := rng.Intn(numMerchants)
		if accIdx < 150 {
			merIdx = rng.Intn(15) // High-risk accounts use high-risk merchants
		}
		merchantLinks = append(merchantLinks, map[string]interface{}{"accId": accounts[accIdx]["id"], "merId": merchants[merIdx]["id"]})
	}
	if err := writeBatches(ctx, session, "create merchant relationships",
		`UNWIND $rows AS row
		 MATCH (a:Account {id: row.accId}), (m:Merchant {id: row.merId})
		 MERGE (a)-[:TRANSACTED_AT]->(m)`, merchantLinks); err != nil {
		return err
	}

	// ========= FRAUD RINGS (5) =========
	logger.Info("🕸️ Creating fraud rings...")
	rings := []map[string]interface{}{
		{"id": "RING-001", "name": "Velocity Ring Alpha", "riskLevel": "critical", "description": "High-frequency transfer ring with shared mobile devices and VPN usage. Members execute rapid-fire transactions to launder funds through multiple accounts within minutes."},
		{"id": "RING-002", "name": "Crypto Laundering Network", "riskLevel": "critical", "description": "Organized network converting stolen funds to cryptocurrency through multiple exchange accounts. Uses synthetic identities and shared device fingerprints."},
		{"id": "RING-003", "name": "Synthetic Identity Cluster", "riskLevel": "high", "description": "Group using fabricated identities with common address patterns and shared devices. Builds credit history before executing large cash-out operations."},
		{"id": "RING-004", "name": "Mule Account Chain", "riskLevel": "high", "description": "Linear chain of money mule accounts passing funds through 4-6 hops to obscure the origin. Each hop adds a small time delay to avoid velocity triggers."},
		{"id": "RING-005", "name": "Cross-Border Wire Ring", "riskLevel": "medium", "description": "International wire transfer ring using shell companies and foreign exchange services. Exploits time zone differences for rapid cross-border movements."},
	}
	if err := writeBatches(ctx, session, "create fraud rings",
		`UNWIND $rows AS row
		 CREATE (fr:FraudRing {id: row.id, name: row.name, riskLevel: row.riskLevel, description: row.description})`,
		rings); err != nil {
		return err
	}

	// Link accounts to fraud rings: accounts 0-29 → RING-001, 30-59 → RING-002, ... 120-149 → RING-005
	var ringMembers []map[string]interface{}
	for i := 0; i < 150; i++ {
		ringMembers = append(ringMembers, map[string]interface{}{"accId": accounts[i]["id"], "ringId": rings[i/30]["id"]})
	}
	if err := writeBatches(ctx, session, "link fraud ring members",
		`UNWIND $rows AS row
		 MATCH (a:Account {id: row.accId}), (fr:FraudRing {id: row.ringId})
		 CREATE (a)-[:MEMBER_OF]->(fr)`, ringMembers); err != nil {
		return err
	}

	// ========= ALERTS (250) =========
	numAlerts := 250
	logger.Info("🚨 Creating alerts...", "count", numAlerts)
	alertTypes := []string{"velocity", "pattern", "ring_detected", "device_sharing", "geo_anomaly"}
	severities := []string{"low", "medium", "high", "critical"}
	alertMessages := []string{
		"Unusually high transaction velocity detected",
		"Circular money flow pattern identified",
		"New fraud ring formation suspected",
		"Multiple accounts sharing same device fingerprint",
		"Login from geographically impossible location",
		"Large transfer to high-risk merchant",
		"Account created with synthetic identity markers",
		"Rapid succession of small transactions (structuring)",
		"Cross-border wire exceeding reporting threshold",
		"Account dormant for 6 months suddenly active with large transfers",
		"Same IP used by 5+ accounts within 24 hours",
		"Transaction amount just below reporting threshold (smurfing)",
		"New device used immediately after password reset",
		"Multiple failed login attempts followed by successful auth from new location",
		"Funds received and immediately forwarded (pass-through pattern)",
	}

	alerts := make([]map[string]interface{}, 0, numAlerts)
	for i := 0; i < numAlerts; i++ {
		alertStatus := "open"
		if i > 120 {
			alertStatus = "investigating"
		}
		if i > 190 {
			alertStatus = "resolved"
		}
		severity := severities[rng.Intn(len(severities))]
		if i < 60 {
			severity = "critical"
		} else if i < 120 {
			severity = "high"
		}

		alerts = append(alerts, map[string]interface{}{
			"id":        fmt.Sprintf("ALERT-%04d", i+1),
			"type":      alertTypes[rng.Intn(len(alertTypes))],
			"severity":  severity,
			"message":   alertMessages[rng.Intn(len(alertMessages))],
			"timestamp": randomDateTime(rng, 2024),
			"entityId":  accounts[rng.Intn(150)]["id"],
			"status":    alertStatus,
		})
	}
	// Alerts must stay last: db.NeedsSeed treats "no Alert nodes" as "not seeded".
	if err := writeBatches(ctx, session, "create alerts",
		`UNWIND $rows AS row
		 CREATE (al:Alert {id: row.id, type: row.type, severity: row.severity, message: row.message, timestamp: row.timestamp, entityId: row.entityId, status: row.status})`,
		alerts); err != nil {
		return err
	}

	logger.Info("✅ Seed data loaded successfully!", "duration", time.Since(start).Round(time.Millisecond).String())
	logger.Info("   📊 1500 Accounts (150 high-risk, 150 medium-risk)")
	logger.Info("   💸 6000 Transactions")
	logger.Info("   📱 200 Devices (22 shared among fraud rings)")
	logger.Info("   🌐 150 IP Addresses (50 VPN, 40 Tor)")
	logger.Info("   🏪 50 Merchants (15 high-risk)")
	logger.Info("   🕸️  5 Fraud Rings (150 members total)")
	logger.Info("   🚨 250 Alerts")

	return nil
}

// writeBatches runs query once per chunk of up to batchSize rows, passing the
// chunk as $rows, each chunk in its own managed write transaction (retried by
// the driver on transient errors). With rows == nil the query runs once with
// no parameters. Results are consumed so server-side errors are not lost.
func writeBatches(ctx context.Context, session neo4j.SessionWithContext, step, query string, rows []map[string]interface{}) error {
	run := func(params map[string]interface{}) error {
		_, err := session.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (interface{}, error) {
			result, err := tx.Run(ctx, query, params)
			if err != nil {
				return nil, err
			}
			return result.Consume(ctx)
		})
		return err
	}

	if rows == nil {
		if err := run(nil); err != nil {
			return fmt.Errorf("failed to %s: %w", step, err)
		}
		return nil
	}

	for begin := 0; begin < len(rows); begin += batchSize {
		end := min(begin+batchSize, len(rows))
		chunk := make([]interface{}, 0, end-begin)
		for _, row := range rows[begin:end] {
			chunk = append(chunk, row)
		}
		if err := run(map[string]interface{}{"rows": chunk}); err != nil {
			return fmt.Errorf("failed to %s (rows %d-%d): %w", step, begin, end-1, err)
		}
	}
	return nil
}

func randomDate(rng *rand.Rand, yearStart, yearEnd int) string {
	year := yearStart + rng.Intn(yearEnd-yearStart+1)
	month := rng.Intn(12) + 1
	day := rng.Intn(28) + 1
	return fmt.Sprintf("%d-%02d-%02dT00:00:00Z", year, month, day)
}

func randomDateTime(rng *rand.Rand, year int) string {
	month := rng.Intn(12) + 1
	day := rng.Intn(28) + 1
	hour := rng.Intn(24)
	minute := rng.Intn(60)
	return fmt.Sprintf("%d-%02d-%02dT%02d:%02d:00Z", year, month, day, hour, minute)
}

func randomHex(rng *rand.Rand, length int) string {
	const hexChars = "0123456789abcdef"
	b := make([]byte, length)
	for i := range b {
		b[i] = hexChars[rng.Intn(len(hexChars))]
	}
	return string(b)
}
