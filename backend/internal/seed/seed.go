package seed

import (
	"context"
	"fmt"
	"math/rand"
	"time"

	"github.com/fraud-detector/backend/internal/db"
	"github.com/fraud-detector/backend/internal/logger"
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

func Run() error {
	ctx := context.Background()
	session := db.GetWriteSession(ctx)
	defer session.Close(ctx)

	logger.Info("🔄 Clearing existing data...")
	_, err := session.Run(ctx, "MATCH (n) DETACH DELETE n", nil)
	if err != nil {
		return fmt.Errorf("failed to clear data: %w", err)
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
		_, err := session.Run(ctx, idx, nil)
		if err != nil {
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

		acc := map[string]interface{}{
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
		accounts[i] = acc

		_, err := session.Run(ctx,
			`CREATE (a:Account {
				id: $id, name: $name, email: $email, phone: $phone,
				riskScore: $riskScore, status: $status, createdAt: $createdAt,
				accountType: $accountType, city: $city
			})`, acc)
		if err != nil {
			return fmt.Errorf("failed to create account %d: %w", i, err)
		}
	}

	// ========= DEVICES (200) =========
	numDevices := 200
	logger.Info("📱 Creating devices...", "count", numDevices)
	devices := make([]map[string]interface{}, numDevices)
	for i := 0; i < numDevices; i++ {
		dev := map[string]interface{}{
			"id":          fmt.Sprintf("DEV-%04d", i+1),
			"fingerprint": fmt.Sprintf("fp_%s_%d", randomHex(rng, 12), i),
			"type":        deviceTypes[rng.Intn(len(deviceTypes))],
			"os":          osTypes[rng.Intn(len(osTypes))],
			"browser":     browsers[rng.Intn(len(browsers))],
		}
		devices[i] = dev

		_, err := session.Run(ctx,
			`CREATE (d:Device {id: $id, fingerprint: $fingerprint, type: $type, os: $os, browser: $browser})`, dev)
		if err != nil {
			return fmt.Errorf("failed to create device %d: %w", i, err)
		}
	}

	// ========= IP ADDRESSES (150) =========
	numIPs := 150
	logger.Info("🌐 Creating IP addresses...", "count", numIPs)
	ips := make([]map[string]interface{}, numIPs)
	for i := 0; i < numIPs; i++ {
		isVPN := i < 50
		isTor := i >= 50 && i < 90
		ip := map[string]interface{}{
			"id":      fmt.Sprintf("IP-%04d", i+1),
			"address": fmt.Sprintf("%d.%d.%d.%d", rng.Intn(223)+1, rng.Intn(256), rng.Intn(256), rng.Intn(254)+1),
			"city":    cities[rng.Intn(len(cities))],
			"country": "US",
			"isVpn":   isVPN,
			"isTor":   isTor,
		}
		ips[i] = ip

		_, err := session.Run(ctx,
			`CREATE (ip:IPAddress {id: $id, address: $address, city: $city, country: $country, isVpn: $isVpn, isTor: $isTor})`, ip)
		if err != nil {
			return fmt.Errorf("failed to create IP %d: %w", i, err)
		}
	}

	// ========= MERCHANTS (25) =========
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
		m := map[string]interface{}{
			"id":       fmt.Sprintf("MER-%04d", i+1),
			"name":     merchantNames[i%len(merchantNames)],
			"category": merchantCategories[rng.Intn(len(merchantCategories))],
			"riskTier": riskTier,
			"city":     cities[rng.Intn(len(cities))],
			"country":  "US",
		}
		merchants[i] = m

		_, err := session.Run(ctx,
			`CREATE (m:Merchant {id: $id, name: $name, category: $category, riskTier: $riskTier, city: $city, country: $country})`, m)
		if err != nil {
			return fmt.Errorf("failed to create merchant %d: %w", i, err)
		}
	}

	// ========= TRANSACTIONS (6000) =========
	numTransactions := 6000
	logger.Info("💸 Creating transactions...", "count", numTransactions)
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

		tx := map[string]interface{}{
			"id":        fmt.Sprintf("TX-%05d", i+1),
			"amount":    amount,
			"currency":  "USD",
			"type":      txType,
			"status":    status,
			"timestamp": randomDateTime(rng, 2024),
			"fromId":    accounts[fromIdx]["id"],
			"toId":      accounts[toIdx]["id"],
		}

		_, err := session.Run(ctx,
			`MATCH (from:Account {id: $fromId}), (to:Account {id: $toId})
			 CREATE (t:Transaction {id: $id, amount: $amount, currency: $currency, type: $type, status: $status, timestamp: $timestamp})
			 CREATE (from)-[:PERFORMED]->(t)
			 CREATE (t)-[:TO]->(to)`, tx)
		if err != nil {
			return fmt.Errorf("failed to create transaction %d: %w", i, err)
		}
	}

	// ========= INTER-RING BRIDGE TRANSACTIONS =========
	// Ensure all fraud ring clusters are reachable from each other
	logger.Info("🌉 Creating bridge transactions between rings...")
	bridges := [][2]int{{5, 35}, {10, 65}, {25, 95}, {40, 125}, {70, 145}, {15, 300}, {50, 400}, {80, 500}, {100, 600}, {130, 700}}
	for i, bridge := range bridges {
		tx := map[string]interface{}{
			"id":        fmt.Sprintf("TX-BR-%03d", i+1),
			"amount":    rng.Float64()*5000 + 1000,
			"currency":  "USD",
			"type":      "transfer",
			"status":    "flagged",
			"timestamp": randomDateTime(rng, 2024),
			"fromId":    accounts[bridge[0]]["id"],
			"toId":      accounts[bridge[1]%numAccounts]["id"],
		}
		_, _ = session.Run(ctx,
			`MATCH (from:Account {id: $fromId}), (to:Account {id: $toId})
			 CREATE (t:Transaction {id: $id, amount: $amount, currency: $currency, type: $type, status: $status, timestamp: $timestamp})
			 CREATE (from)-[:PERFORMED]->(t)
			 CREATE (t)-[:TO]->(to)`, tx)
	}

	// ========= BACKBONE CONNECTIONS =========
	// Create a chain that connects every 10th account to ensure graph connectivity
	logger.Info("🔗 Creating backbone connectivity chain...")
	for i := 0; i < numAccounts-10; i += 10 {
		tx := map[string]interface{}{
			"id":        fmt.Sprintf("TX-CHAIN-%04d", i),
			"amount":    rng.Float64()*1000 + 50,
			"currency":  "USD",
			"type":      "transfer",
			"status":    "completed",
			"timestamp": randomDateTime(rng, 2024),
			"fromId":    accounts[i]["id"],
			"toId":      accounts[i+10]["id"],
		}
		_, _ = session.Run(ctx,
			`MATCH (from:Account {id: $fromId}), (to:Account {id: $toId})
			 CREATE (t:Transaction {id: $id, amount: $amount, currency: $currency, type: $type, status: $status, timestamp: $timestamp})
			 CREATE (from)-[:PERFORMED]->(t)
			 CREATE (t)-[:TO]->(to)`, tx)
	}
	// Also connect some random accounts across the graph for shorter paths
	for i := 0; i < 50; i++ {
		fromIdx := rng.Intn(numAccounts)
		toIdx := rng.Intn(numAccounts)
		for toIdx == fromIdx {
			toIdx = rng.Intn(numAccounts)
		}
		tx := map[string]interface{}{
			"id":        fmt.Sprintf("TX-XLINK-%03d", i),
			"amount":    rng.Float64()*2000 + 100,
			"currency":  "USD",
			"type":      "transfer",
			"status":    "completed",
			"timestamp": randomDateTime(rng, 2024),
			"fromId":    accounts[fromIdx]["id"],
			"toId":      accounts[toIdx]["id"],
		}
		_, _ = session.Run(ctx,
			`MATCH (from:Account {id: $fromId}), (to:Account {id: $toId})
			 CREATE (t:Transaction {id: $id, amount: $amount, currency: $currency, type: $type, status: $status, timestamp: $timestamp})
			 CREATE (from)-[:PERFORMED]->(t)
			 CREATE (t)-[:TO]->(to)`, tx)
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
			tx := map[string]interface{}{
				"id":        fmt.Sprintf("TX-VEL-%03d-%02d", vi, j),
				"amount":    rng.Float64()*8000 + 500,
				"currency":  "USD",
				"type":      "transfer",
				"status":    "flagged",
				"timestamp": fmt.Sprintf("%sT%02d:%02d:00Z", day, hour, rng.Intn(60)),
				"fromId":    accounts[accIdx]["id"],
				"toId":      accounts[toIdx]["id"],
			}
			_, _ = session.Run(ctx,
				`MATCH (from:Account {id: $fromId}), (to:Account {id: $toId})
				 CREATE (t:Transaction {id: $id, amount: $amount, currency: $currency, type: $type, status: $status, timestamp: $timestamp})
				 CREATE (from)-[:PERFORMED]->(t)
				 CREATE (t)-[:TO]->(to)`, tx)
		}
	}

	// ========= DEVICE RELATIONSHIPS =========
	logger.Info("🔗 Creating device relationships...")
	// Fraud ring 1: accounts 0-29 share 8 devices
	for i := 0; i < 30; i++ {
		devIdx := rng.Intn(8)
		_, _ = session.Run(ctx,
			`MATCH (a:Account {id: $accId}), (d:Device {id: $devId}) MERGE (a)-[:USES_DEVICE]->(d)`,
			map[string]interface{}{"accId": accounts[i]["id"], "devId": devices[devIdx]["id"]})
	}
	// Fraud ring 2: accounts 30-59 share 8 devices
	for i := 30; i < 60; i++ {
		devIdx := 8 + rng.Intn(8)
		_, _ = session.Run(ctx,
			`MATCH (a:Account {id: $accId}), (d:Device {id: $devId}) MERGE (a)-[:USES_DEVICE]->(d)`,
			map[string]interface{}{"accId": accounts[i]["id"], "devId": devices[devIdx]["id"]})
	}
	// Fraud ring 3: accounts 60-89 share 6 devices
	for i := 60; i < 90; i++ {
		devIdx := 16 + rng.Intn(6)
		_, _ = session.Run(ctx,
			`MATCH (a:Account {id: $accId}), (d:Device {id: $devId}) MERGE (a)-[:USES_DEVICE]->(d)`,
			map[string]interface{}{"accId": accounts[i]["id"], "devId": devices[devIdx]["id"]})
	}
	// Normal accounts use unique-ish devices
	for i := 150; i < numAccounts; i++ {
		devIdx := 22 + rng.Intn(numDevices-22)
		_, _ = session.Run(ctx,
			`MATCH (a:Account {id: $accId}), (d:Device {id: $devId}) MERGE (a)-[:USES_DEVICE]->(d)`,
			map[string]interface{}{"accId": accounts[i]["id"], "devId": devices[devIdx]["id"]})
	}

	// ========= IP RELATIONSHIPS =========
	logger.Info("🌍 Creating IP relationships...")
	for i := 0; i < 150; i++ {
		ipIdx := rng.Intn(90) // Suspicious accounts use VPN/Tor IPs (0-89)
		_, _ = session.Run(ctx,
			`MATCH (a:Account {id: $accId}), (ip:IPAddress {id: $ipId}) MERGE (a)-[:LOGGED_FROM]->(ip)`,
			map[string]interface{}{"accId": accounts[i]["id"], "ipId": ips[ipIdx]["id"]})
	}
	for i := 150; i < numAccounts; i++ {
		ipIdx := 90 + rng.Intn(numIPs-90)
		_, _ = session.Run(ctx,
			`MATCH (a:Account {id: $accId}), (ip:IPAddress {id: $ipId}) MERGE (a)-[:LOGGED_FROM]->(ip)`,
			map[string]interface{}{"accId": accounts[i]["id"], "ipId": ips[ipIdx]["id"]})
	}

	// ========= MERCHANT RELATIONSHIPS =========
	logger.Info("🏪 Creating merchant relationships...")
	for i := 0; i < 500; i++ {
		accIdx := rng.Intn(numAccounts)
		merIdx := rng.Intn(numMerchants)
		if accIdx < 150 {
			merIdx = rng.Intn(15) // High-risk accounts use high-risk merchants
		}
		_, _ = session.Run(ctx,
			`MATCH (a:Account {id: $accId}), (m:Merchant {id: $merId}) MERGE (a)-[:TRANSACTED_AT]->(m)`,
			map[string]interface{}{"accId": accounts[accIdx]["id"], "merId": merchants[merIdx]["id"]})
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
	for _, ring := range rings {
		_, _ = session.Run(ctx, `CREATE (fr:FraudRing {id: $id, name: $name, riskLevel: $riskLevel, description: $description})`, ring)
	}

	// Link accounts to fraud rings
	for i := 0; i < 30; i++ {
		_, _ = session.Run(ctx, `MATCH (a:Account {id: $accId}), (fr:FraudRing {id: 'RING-001'}) CREATE (a)-[:MEMBER_OF]->(fr)`,
			map[string]interface{}{"accId": accounts[i]["id"]})
	}
	for i := 30; i < 60; i++ {
		_, _ = session.Run(ctx, `MATCH (a:Account {id: $accId}), (fr:FraudRing {id: 'RING-002'}) CREATE (a)-[:MEMBER_OF]->(fr)`,
			map[string]interface{}{"accId": accounts[i]["id"]})
	}
	for i := 60; i < 90; i++ {
		_, _ = session.Run(ctx, `MATCH (a:Account {id: $accId}), (fr:FraudRing {id: 'RING-003'}) CREATE (a)-[:MEMBER_OF]->(fr)`,
			map[string]interface{}{"accId": accounts[i]["id"]})
	}
	for i := 90; i < 120; i++ {
		_, _ = session.Run(ctx, `MATCH (a:Account {id: $accId}), (fr:FraudRing {id: 'RING-004'}) CREATE (a)-[:MEMBER_OF]->(fr)`,
			map[string]interface{}{"accId": accounts[i]["id"]})
	}
	for i := 120; i < 150; i++ {
		_, _ = session.Run(ctx, `MATCH (a:Account {id: $accId}), (fr:FraudRing {id: 'RING-005'}) CREATE (a)-[:MEMBER_OF]->(fr)`,
			map[string]interface{}{"accId": accounts[i]["id"]})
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

		alert := map[string]interface{}{
			"id":        fmt.Sprintf("ALERT-%04d", i+1),
			"type":      alertTypes[rng.Intn(len(alertTypes))],
			"severity":  severity,
			"message":   alertMessages[rng.Intn(len(alertMessages))],
			"timestamp": randomDateTime(rng, 2024),
			"entityId":  accounts[rng.Intn(150)]["id"],
			"status":    alertStatus,
		}

		_, _ = session.Run(ctx,
			`CREATE (al:Alert {id: $id, type: $type, severity: $severity, message: $message, timestamp: $timestamp, entityId: $entityId, status: $status})`,
			alert)
	}

	logger.Info("✅ Seed data loaded successfully!")
	logger.Info("   📊 1500 Accounts (150 high-risk, 150 medium-risk)")
	logger.Info("   💸 6000 Transactions")
	logger.Info("   📱 200 Devices (22 shared among fraud rings)")
	logger.Info("   🌐 150 IP Addresses (50 VPN, 40 Tor)")
	logger.Info("   🏪 50 Merchants (15 high-risk)")
	logger.Info("   🕸️  5 Fraud Rings (150 members total)")
	logger.Info("   🚨 250 Alerts")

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
