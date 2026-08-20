# FraudNet — Financial Fraud Network Intelligence Platform

A graph-powered fraud detection and investigation platform that models financial transactions, account relationships, shared devices, and IP addresses as a connected network — detecting fraud rings, money laundering chains, and suspicious behavioral patterns that are invisible in relational databases.

**Live Demo:** [your-deployed-url.vercel.app](https://your-deployed-url.vercel.app)  
**Screen Recording:** [link-to-recording]

---

## Why a Graph Database?

Financial fraud is fundamentally a **network problem**. Fraudsters form rings, share devices, route money through chains of accounts, and exploit shared infrastructure. These patterns are invisible in row-based tables but trivially expressed in graph queries.

| Problem | Relational (SQL) | Graph (Cypher) |
|---------|-----------------|----------------|
| Circular money flows (mule rings) | Recursive CTEs with depth limits, extremely slow at 4+ hops | `MATCH path = (a)-[:TO*3..6]->(a)` — native cycle detection |
| Shared device across accounts | Multi-table JOINs with bridge table | `(a1)-[:USES_DEVICE]->(d)<-[:USES_DEVICE]-(a2)` — one hop |
| Shortest path between suspects | Not expressible without application-level BFS | `shortestPath((a1)-[*..20]->(a2))` — built-in |
| Variable-depth money trail | Impossible without recursion limits | `[:PERFORMED*1..N]` — variable-length paths |
| Risk propagation through network | Application code with multiple queries | Single query with `avg()` along paths |
| Community detection (clusters) | Complex self-joins and window functions | Pattern matching with aggregation |

**A graph database earns its place because:**
1. Fraud rings are **cycles** — graph DBs detect them natively
2. Shared infrastructure is a **single hop** — not a multi-table JOIN
3. Investigation is **unbounded-depth exploration** — no recursion limits
4. Risk propagation is an **edge-following computation** — O(neighbors) not O(table scan)
5. Community detection uses **connection density** — natural in graphs, awkward in tables

---

## Data Model

```
┌──────────────┐   PERFORMED   ┌─────────────────┐     TO      ┌──────────────┐
│   Account    │──────────────>│   Transaction   │────────────>│   Account    │
│              │               │                 │             │              │
│ id           │               │ id              │             │              │
│ name         │               │ amount          │             │              │
│ email        │               │ type            │             │              │
│ riskScore    │               │ status          │             │              │
│ status       │               │ timestamp       │             │              │
│ city         │               │ currency        │             │              │
│ accountType  │               └─────────────────┘             └──────────────┘
└──────┬───────┘
       │
       ├─── USES_DEVICE ────> ┌──────────────┐
       │                      │    Device    │
       │                      │ id           │
       │                      │ fingerprint  │
       │                      │ type, os     │
       │                      └──────────────┘
       │
       ├─── LOGGED_FROM ────> ┌──────────────┐
       │                      │  IPAddress   │
       │                      │ address      │
       │                      │ isVpn, isTor │
       │                      └──────────────┘
       │
       ├─── TRANSACTED_AT ──> ┌──────────────┐
       │                      │   Merchant   │
       │                      │ name         │
       │                      │ riskTier     │
       │                      └──────────────┘
       │
       └─── MEMBER_OF ──────> ┌──────────────┐
                              │  FraudRing   │
                              │ name         │
                              │ riskLevel    │
                              │ description  │
                              └──────────────┘

                              ┌──────────────┐
                              │    Alert     │
                              │ type         │
                              │ severity     │
                              │ message      │
                              └──────────────┘
```

**Nodes:** Account (1500), Transaction (6000+), Device (200), IPAddress (150), Merchant (50), FraudRing (5), Alert (250)  
**Relationships:** PERFORMED, TO, USES_DEVICE, LOGGED_FROM, TRANSACTED_AT, MEMBER_OF  
**Total:** ~8,150+ nodes, ~9,000+ relationships

---

## Key Cypher Queries

### 1. Fraud Ring Detection — Cycle Detection (Multi-Hop)
```cypher
MATCH path = (a:Account)-[:PERFORMED]->(:Transaction)-[:TO*3..6]->(a)
WHERE a.riskScore > 0.5
RETURN a.id as ringLeader, length(path) as pathLength
ORDER BY pathLength DESC
```
*Why graph:* Cycle detection is a native graph operation. In SQL, this requires recursive CTEs with explicit depth limits and performance degrades exponentially beyond 3 hops.

### 2. Risk Propagation — Network-Aware Scoring
```cypher
MATCH (a:Account)
OPTIONAL MATCH (a)-[:PERFORMED]->(:Transaction)-[:TO]->(neighbor:Account)
WITH a, a.riskScore as ownRisk, coalesce(avg(neighbor.riskScore), 0) as neighborAvgRisk
OPTIONAL MATCH (a)-[:USES_DEVICE]->(d:Device)<-[:USES_DEVICE]-(sharer:Account)
WHERE sharer.id <> a.id
WITH a, ownRisk, neighborAvgRisk, coalesce(avg(sharer.riskScore), 0) as sharedInfraRisk
RETURN a.id, (0.4 * ownRisk + 0.35 * neighborAvgRisk + 0.25 * sharedInfraRisk) as propagatedRisk
```
*Why graph:* Aggregating risk along multi-hop paths is a traversal. SQL would require self-joins per hop level.

### 3. Shared Infrastructure Discovery
```cypher
MATCH (a1:Account)-[:USES_DEVICE]->(d:Device)<-[:USES_DEVICE]-(a2:Account)
WHERE a1.id < a2.id
RETURN a1.name, a2.name, d.fingerprint
```
*Why graph:* One-hop pattern match vs. multi-table JOIN with bridge table in SQL.

### 4. Shortest Path Between Suspects
```cypher
MATCH path = shortestPath(
  (a1:Account {id: $from})-[*..20]->(a2:Account {id: $to})
)
RETURN nodes(path), relationships(path), length(path)
```
*Why graph:* Built-in BFS. SQL cannot express this without application-level code and multiple queries.

### 5. Temporal Velocity Detection
```cypher
MATCH (a:Account)-[:PERFORMED]->(t:Transaction)
WITH a, substring(t.timestamp, 0, 10) as txDate, count(t) as txCount, sum(t.amount) as total
WHERE txCount >= 3
RETURN a.id, txDate, txCount, total
ORDER BY txCount DESC
```
*Why graph:* Traversing from account to its transactions and aggregating by time window is natural along edges.

### 6. Community Detection
```cypher
MATCH (a:Account)-[:PERFORMED]->(:Transaction)-[:TO]->(b:Account)
WHERE a.id < b.id
WITH a, b, count(*) as txCount
WHERE txCount >= 2
OPTIONAL MATCH (a)-[:USES_DEVICE]->(d:Device)<-[:USES_DEVICE]-(b)
WITH a, b, txCount, count(d) as sharedDevices, (txCount + count(d) * 3) as connectionStrength
ORDER BY connectionStrength DESC
RETURN a.id, b.id, connectionStrength
```
*Why graph:* Finding densely connected clusters requires traversal + aggregation that's O(edges) in a graph vs O(n²) self-joins in SQL.

---

## Tech Stack

| Layer | Technology | Why |
|-------|-----------|-----|
| Database | CognoDB Cloud (Bolt 5.x, openCypher) | Managed graph DB, free tier, Neo4j-compatible |
| Backend | Go 1.23 + Gin + Neo4j Go Driver v5 | High performance, strong typing, official driver |
| Frontend | Next.js 16 + TypeScript + Tailwind CSS | Modern React, type safety, utility-first CSS |
| Charts | Recharts | Composable chart components |
| Graph Viz | react-force-graph-2d (D3-force) | Interactive force-directed network visualization |
| Caching | In-memory with TTL (Redis-swappable interface) | Zero infrastructure, production-ready pattern |

---

## Features

### Dashboard
- KPI cards with trend indicators
- Fraud-by-type horizontal bar chart with custom tooltips
- Fraud events timeline (line chart)
- Transaction distribution (donut chart)
- Top fraud locations
- Recent alerts feed

### Network Graph
- Interactive force-directed visualization (zoom, pan, drag)
- Risk-based node coloring and sizing
- Min risk slider filter
- Node details panel on click
- Shared infrastructure list
- Resizable sidebar
- Responsive graph dimensions

### Graph Analytics
- **Risk Propagation** — Network-aware scoring (40% own + 35% neighbor + 25% shared infra)
- **Velocity Detection** — Accounts with 3+ same-day transactions
- **Community Detection** — Tightly connected clusters with connection strength scores
- **Path Finder** — Interactive shortest-path between any two accounts with vertical stepper visualization
- **Fraud Rings** — Detailed ring cards with member counts and fraud volume

### Accounts & Transactions
- Server-side search with 300ms debounce
- Backend pagination (10/25/50/100 rows per page)
- Backend sorting (clickable column headers, asc/desc)
- Status filters via custom dropdown components
- Infinite-scroll account selector (Path Finder)
- Account detail: risk donut, ego graph, transaction history, linked devices

### Alerts
- Tabs: All / Open / Investigating / Resolved
- Severity KPI cards (Critical, High, Open counts)
- Paginated alert list with icons by type

### Help & FAQ
- 85 searchable questions across 8 categories
- Search term highlighting (yellow)
- Category filter chips
- Accordion expansion
- Paginated (10 per page)

---

## Project Structure

```
financial_fraud_detector/
├── backend/
│   ├── cmd/main.go                    # Entry point, routes, middleware stack
│   ├── Dockerfile                     # Multi-stage production build
│   └── internal/
│       ├── config/config.go           # Environment-based configuration
│       ├── db/neo4j.go                # Driver connection, health check (10s cache)
│       ├── cache/                     # In-memory TTL cache + helpers
│       ├── logger/logger.go           # Structured logging (slog, JSON/text)
│       ├── handlers/
│       │   ├── dashboard.go           # Stats, fraud-by-type, timeline (cached 30s)
│       │   ├── accounts.go            # CRUD, search, ego graph, risk path
│       │   ├── transactions.go        # Listing, search, money trail
│       │   ├── network.go             # Graph visualization, fraud rings, shared infra
│       │   └── analytics.go           # Risk propagation, velocity, communities, path finder (cached 60s)
│       ├── models/models.go           # Type definitions
│       ├── middleware/
│       │   ├── middleware.go          # Logger, recovery, error handler, DB health check
│       │   ├── validation.go          # Input validation (whitelists + bounds)
│       │   ├── ratelimit.go           # IP-based rate limiting (100 req/min)
│       │   └── security.go            # Security headers (XSS, CSRF, clickjacking)
│       └── seed/seed.go               # Data generation (1500 accounts, 6000+ txns)
├── frontend/
│   └── src/
│       ├── app/
│       │   ├── page.tsx               # Dashboard
│       │   ├── network/               # Interactive network graph
│       │   ├── analytics/             # Graph algorithms + path finder
│       │   ├── accounts/              # Account list + detail with ego graph
│       │   ├── transactions/          # Transaction monitor
│       │   ├── alerts/                # Alert management
│       │   └── help/                  # FAQ (85 questions, searchable)
│       ├── components/
│       │   ├── ui/                    # Card, Badge, Dropdown, InfiniteDropdown, Pagination, SortableHeader, ErrorBoundary, LoadingState
│       │   └── layout/               # Sidebar (resizable), Providers
│       └── lib/
│           ├── api.ts                 # Type-safe API client with error handling
│           └── utils.ts               # Formatting, colors, helpers
└── README.md
```

---

## Setup & Run

### Prerequisites
- Go 1.21+
- Node.js 18+
- A CognoDB Cloud account (free tier, no credit card)

### 1. Create CognoDB Instance

1. Sign up at [console.cognodb.com/signup](https://console.cognodb.com/signup)
2. Create a free (c0) instance, pick a region
3. **Save the password immediately** — it's shown once
4. Note the connection URI: `bolt+s://<id>.databases.cognodb.cloud`

### 2. Backend Setup

```bash
cd backend

# Create environment file
cp .env.example .env
# Edit .env:
#   NEO4J_URI=bolt+s://your-instance.databases.cognodb.cloud
#   NEO4J_USER=cognodb
#   NEO4J_PASSWORD=your-password
#   PORT=8080
#   ENV=development

# Install dependencies
go mod tidy

# Seed the database
go run cmd/main.go seed

# Start the API server
go run cmd/main.go
```

Server runs on `http://localhost:8080`. Verify: `curl http://localhost:8080/api/health`

### 3. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Set API URL
echo "NEXT_PUBLIC_API_URL=http://localhost:8080/api" > .env.local

# Start dev server
npm run dev
```

Open `http://localhost:3000`

---

## API Endpoints (24 total)

### Dashboard & Health
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check |
| GET | `/api/cache/stats` | Cache performance metrics |
| GET | `/api/dashboard/stats` | Aggregate KPIs (cached 30s) |
| GET | `/api/dashboard/fraud-by-type` | Fraud by transaction type |
| GET | `/api/dashboard/fraud-by-location` | Fraud by originating city |
| GET | `/api/dashboard/fraud-timeline` | Time series of fraud events |

### Accounts
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/accounts?status=&sort=&order=&limit=&skip=` | Paginated + sorted list |
| GET | `/api/accounts/search?q=&limit=&skip=` | Server-side search (name/ID) |
| GET | `/api/accounts/:id` | Account detail + transactions + devices |
| GET | `/api/accounts/:id/network` | Ego graph (3 hops) |
| GET | `/api/accounts/:id/money-trail?depth=` | Variable-length money flow |
| GET | `/api/accounts/risk-path?from=&to=` | Shortest path between accounts |

### Transactions
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/transactions?status=&type=&sort=&order=&limit=&skip=` | Paginated + sorted list |
| GET | `/api/transactions/search?q=&limit=&skip=` | Server-side search (ID/name) |

### Alerts
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/alerts?status=&limit=&skip=` | Paginated alerts by status |

### Network & Analytics
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/network/graph?minRisk=&limit=` | Full fraud network for visualization |
| GET | `/api/network/fraud-rings` | Detect circular money flows |
| GET | `/api/network/shared-infrastructure` | Find shared devices/IPs |
| GET | `/api/analytics/risk-propagation` | Network-aware risk scoring (cached 60s) |
| GET | `/api/analytics/temporal-velocity` | High-frequency transaction detection (cached 60s) |
| GET | `/api/analytics/community-detection` | Tightly connected clusters (cached 60s) |
| GET | `/api/analytics/find-path?from=&to=` | Shortest path with full details |
| GET | `/api/analytics/fraud-rings` | Detailed fraud ring listing |
| GET | `/api/analytics/fraud-rings/:id` | Ring members + internal transactions |

---

## Security

| Layer | Protection |
|-------|-----------|
| Cypher Injection | All queries parameterized via Neo4j driver ($param). Params sent separately over Bolt. |
| Input Validation | Whitelist middleware for status/type/sort/order + integer bounds for limit/skip/depth |
| Rate Limiting | 100 requests/minute per IP (in-memory, thread-safe) |
| DoS Prevention | Pagination capped at 200 rows, path depth capped at 15, graph hops capped at 10 |
| XSS | Security headers (CSP `default-src 'none'`, nosniff, X-XSS-Protection), React auto-escaping |
| CSRF | GET-only API, no cookies, restricted CORS origins in production |
| Clickjacking | `X-Frame-Options: DENY` |
| HTTPS | `Strict-Transport-Security: max-age=31536000` |
| Secrets | Environment variables only, `.env` in `.gitignore` |
| Error Leaking | Generic messages to client, detailed structured logs server-side |
| Panic Recovery | Middleware catches crashes, returns structured 500 JSON, logs stack trace |
| URL Encoding | Frontend uses `encodeURIComponent()` on all user-provided URL params |

---

## Architecture Decisions

1. **Go backend** — Concurrent query execution, strong typing for graph entities, official Neo4j driver, compiles to single binary for deployment
2. **Parameterized queries only** — Zero string concatenation of user input into Cypher. The only concatenations use `strconv.Itoa()` on validated integers for Cypher's variable-length relationship syntax (which doesn't support parameterization)
3. **Handler-level caching** — Dashboard (30s TTL), analytics (60s TTL). Interface designed so swapping to Redis requires changing one file, zero handler modifications
4. **Structured logging (slog)** — JSON in production, text in development. Every request logged with method, path, status, latency, client IP
5. **Validation-first middleware** — Rejects bad input at the middleware layer before reaching any handler or database
6. **Paginated responses** — `{ data: [...], total: N }` for all list endpoints, enabling proper pagination UI
7. **Server-side sorting** — `ORDER BY` in Cypher with whitelisted fields, no client-side sort of large datasets
8. **Server-side search** — `CONTAINS` in Cypher with debounced frontend, no client-side filtering of paginated data
9. **Frontend ErrorBoundary** — Catches unhandled React crashes with retry button
10. **Resizable sidebar** — Draggable edge with collapsed icon-only mode (64px - 700px range)

---

## Deployment

### Frontend (Vercel)
```bash
npx vercel login
cd frontend
npx vercel --prod
```
Set environment variable: `NEXT_PUBLIC_API_URL=https://your-backend.railway.app/api`

### Backend (Railway / Render / Fly.io)
```bash
# Using Dockerfile
docker build -t fraudnet-api .
docker run -p 8080:8080 \
  -e NEO4J_URI=bolt+s://... \
  -e NEO4J_USER=cognodb \
  -e NEO4J_PASSWORD=... \
  -e ENV=production \
  -e ALLOWED_ORIGINS=https://your-frontend.vercel.app \
  fraudnet-api
```

Or deploy directly:
```bash
# Railway
railway up

# Render (add render.yaml or use dashboard)
# Fly.io
fly launch
```

---

## Screenshots

### Dashboard
![Dashboard](./screenshots/dashboard.png)
> KPI cards, fraud-by-type chart, timeline, transaction distribution, top locations, recent alerts

### Network Graph
![Network Graph](./screenshots/network-graph.png)
> Interactive force-directed graph with risk-based coloring, shared infrastructure panel, risk slider

### Graph Analytics — Risk Propagation
![Risk Propagation](./screenshots/risk-propagation.png)
> Sortable table showing propagated risk breakdown (own + neighbor + infra)

### Graph Analytics — Velocity Detection
![Velocity Detection](./screenshots/velocity-detection.png)
> Accounts with high-frequency same-day transactions, sorted by transaction count

### Graph Analytics — Community Detection
![Community Detection](./screenshots/community-detection.png)
> Tightly connected account pairs with connection strength scores and shared device indicators

### Graph Analytics — Path Finder
![Path Finder](./screenshots/path-finder.png)
> Vertical stepper showing shortest path between two accounts with relationship labels and risk scores

### Accounts
![Accounts](./screenshots/accounts.png)
> Sortable table with server-side search, pagination, status filters, and risk score bars

### Transactions
![Transactions](./screenshots/transactions.png)
> Sortable transaction list with server-side search, pagination, amount highlighting, and status badges

### Alerts
![Alerts](./screenshots/alerts.png)
> Tabbed alert view with severity KPIs, pagination, and categorized alert cards

### Help & FAQ
![Help & FAQ](./screenshots/help-faq.png)
> Searchable FAQ with category filters, search term highlighting, and accordion expansion

---

## License

Md Farhan Quamar
