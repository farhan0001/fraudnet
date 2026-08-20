package models

type Account struct {
	ID          string  `json:"id"`
	Name        string  `json:"name"`
	Email       string  `json:"email"`
	Phone       string  `json:"phone"`
	RiskScore   float64 `json:"riskScore"`
	Status      string  `json:"status"` // active, frozen, flagged
	CreatedAt   string  `json:"createdAt"`
	AccountType string  `json:"accountType"` // personal, business
	City        string  `json:"city"`
}

type Transaction struct {
	ID        string  `json:"id"`
	Amount    float64 `json:"amount"`
	Currency  string  `json:"currency"`
	Type      string  `json:"type"`   // transfer, withdrawal, deposit, payment
	Status    string  `json:"status"` // completed, flagged, blocked
	Timestamp string  `json:"timestamp"`
	FromID    string  `json:"fromId"`
	ToID      string  `json:"toId"`
}

type Device struct {
	ID          string `json:"id"`
	Fingerprint string `json:"fingerprint"`
	Type        string `json:"type"` // mobile, desktop, tablet
	OS          string `json:"os"`
	Browser     string `json:"browser"`
}

type IPAddress struct {
	ID      string `json:"id"`
	Address string `json:"address"`
	City    string `json:"city"`
	Country string `json:"country"`
	IsVPN   bool   `json:"isVpn"`
	IsTor   bool   `json:"isTor"`
}

type Merchant struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Category string `json:"category"`
	RiskTier string `json:"riskTier"` // low, medium, high
	City     string `json:"city"`
	Country  string `json:"country"`
}

type FraudRing struct {
	ID          string    `json:"id"`
	Name        string    `json:"name"`
	RiskLevel   string    `json:"riskLevel"`
	MemberCount int       `json:"memberCount"`
	TotalAmount float64   `json:"totalAmount"`
	Members     []Account `json:"members,omitempty"`
}

type Alert struct {
	ID        string `json:"id"`
	Type      string `json:"type"`     // velocity, pattern, ring, device_sharing
	Severity  string `json:"severity"` // low, medium, high, critical
	Message   string `json:"message"`
	Timestamp string `json:"timestamp"`
	EntityID  string `json:"entityId"`
	Status    string `json:"status"` // open, investigating, resolved
}

type GraphNode struct {
	ID    string                 `json:"id"`
	Label string                 `json:"label"`
	Props map[string]interface{} `json:"properties"`
	Risk  float64                `json:"risk,omitempty"`
}

type GraphEdge struct {
	Source string                 `json:"source"`
	Target string                 `json:"target"`
	Type   string                 `json:"type"`
	Props  map[string]interface{} `json:"properties,omitempty"`
}

type NetworkGraph struct {
	Nodes []GraphNode `json:"nodes"`
	Edges []GraphEdge `json:"edges"`
}

type DashboardStats struct {
	TotalAccounts       int     `json:"totalAccounts"`
	FlaggedAccounts     int     `json:"flaggedAccounts"`
	TotalTransactions   int     `json:"totalTransactions"`
	FlaggedTransactions int     `json:"flaggedTransactions"`
	TotalFraudAmount    float64 `json:"totalFraudAmount"`
	FraudRate           float64 `json:"fraudRate"`
	ActiveAlerts        int     `json:"activeAlerts"`
	FraudRingsDetected  int     `json:"fraudRingsDetected"`
}

type FraudByType struct {
	Type   string  `json:"type"`
	Count  int     `json:"count"`
	Amount float64 `json:"amount"`
}

type FraudByLocation struct {
	City   string  `json:"city"`
	Count  int     `json:"count"`
	Amount float64 `json:"amount"`
}

type TimeSeriesPoint struct {
	Date  string `json:"date"`
	Count int    `json:"count"`
}
