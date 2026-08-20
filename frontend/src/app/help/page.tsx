'use client';

import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Search, ChevronDown } from 'lucide-react';
import { Pagination } from '@/components/ui/Pagination';

interface FAQ {
  question: string;
  answer: string;
  category: string;
}

const faqs: FAQ[] = [
  // Fraud Rings
  {
    category: 'Fraud Rings',
    question: 'What does "Critical" risk level mean?',
    answer: 'Critical rings have confirmed fraudulent activity with high financial impact. Members are actively laundering funds or executing coordinated attacks. Immediate investigation and account freezing is required.',
  },
  {
    category: 'Fraud Rings',
    question: 'What does "High" risk level mean?',
    answer: 'High-risk rings show strong indicators of organized fraud — shared devices, circular money flows, or velocity anomalies — but may not have confirmed losses yet. Enhanced monitoring and proactive investigation recommended.',
  },
  {
    category: 'Fraud Rings',
    question: 'What does "Medium" risk level mean?',
    answer: 'Medium-risk rings have suspicious patterns that warrant investigation — unusual connection density, shared infrastructure, or behavioral anomalies. May be early-stage ring formation or false positives requiring analyst review.',
  },
  {
    category: 'Fraud Rings',
    question: 'How are fraud rings detected?',
    answer: 'Rings are identified using graph algorithms: cycle detection (circular money flows), community detection (tightly connected clusters), shared infrastructure analysis (device fingerprints and IP addresses used by multiple accounts), and temporal velocity patterns. These are fundamentally graph operations that are extremely difficult or impossible in relational databases.',
  },
  {
    category: 'Fraud Rings',
    question: 'What is a mule account chain?',
    answer: 'A mule account chain is a series of accounts used to pass stolen funds through multiple hops to obscure the origin. Each hop adds a small time delay and may convert between transaction types. The graph database detects these by finding variable-length paths between suspicious accounts.',
  },
  // Risk & Scoring
  {
    category: 'Risk & Scoring',
    question: 'How is the risk score calculated?',
    answer: 'Each account has a base risk score (0-1). The propagated risk adds context: 40% own risk + 35% average risk of transaction neighbors + 25% risk from shared device/IP connections. This means an account with no direct fraud can still be flagged if it\'s heavily connected to fraudsters.',
  },
  {
    category: 'Risk & Scoring',
    question: 'What is risk propagation?',
    answer: 'Risk propagation is a graph-native computation where suspicion spreads through network connections. If Account A transacts with 5 flagged accounts and shares a device with 2 more, its propagated risk will be significantly higher than its individual behavior suggests. This is similar to PageRank for fraud.',
  },
  {
    category: 'Risk & Scoring',
    question: 'What triggers a "flagged" status?',
    answer: 'An account is flagged when: its risk score exceeds a threshold, it appears in a detected fraud ring, it exhibits velocity anomalies (too many transactions in a short window), or it shares infrastructure (devices/IPs) with confirmed fraudulent accounts.',
  },
  // Graph Analytics
  {
    category: 'Graph Analytics',
    question: 'What is community detection?',
    answer: 'Community detection finds clusters of accounts that are more densely connected to each other than to the rest of the network. In fraud, these clusters often represent organized rings. Connection strength is measured by transaction count + shared devices × 3 (device sharing is a stronger fraud signal).',
  },
  {
    category: 'Graph Analytics',
    question: 'What is velocity detection?',
    answer: 'Velocity detection identifies accounts performing an unusually high number of transactions within a short time window. Specifically, accounts with 3+ transactions on the same day are flagged. This pattern (called "structuring" or "smurfing") is often used to stay below reporting thresholds.',
  },
  {
    category: 'Graph Analytics',
    question: 'How does the path finder work?',
    answer: 'The path finder uses the graph database\'s native shortestPath() algorithm (Breadth-First Search) to find the minimum number of hops between any two accounts. This traverses all relationship types (transactions, shared devices, shared IPs) up to 15 hops. This operation is O(V+E) in a graph but would require recursive CTEs with depth limits in SQL.',
  },
  {
    category: 'Graph Analytics',
    question: 'Why use a graph database for fraud detection?',
    answer: 'Fraud is fundamentally about hidden connections. Graph databases excel at: 1) Cycle detection (mule rings) via native path matching, 2) Variable-length traversals (money trails), 3) Shared infrastructure discovery (one hop vs multi-table JOINs), 4) Real-time shortest path between suspects, 5) Community detection without recursive queries. All of these are either impossible or extremely slow in relational databases.',
  },
  // Network Graph
  {
    category: 'Network Visualization',
    question: 'What do the node colors mean?',
    answer: 'Red = High risk (score > 80%), Orange = Medium risk (60-80%), Yellow = Moderate (40-60%), Green = Low risk (< 40%). Purple nodes are devices, cyan nodes are IP addresses, and indigo nodes are transactions.',
  },
  {
    category: 'Network Visualization',
    question: 'What do the node sizes represent?',
    answer: 'Node size is proportional to risk score for accounts. Higher risk accounts appear larger, making it easy to visually identify the most suspicious entities in the network.',
  },
  {
    category: 'Network Visualization',
    question: 'What does "shared infrastructure" mean?',
    answer: 'Shared infrastructure refers to devices (identified by browser fingerprint) or IP addresses used by multiple accounts. When two unrelated accounts use the same device, it\'s a strong indicator they\'re controlled by the same person — a classic fraud signal.',
  },
  // Alerts
  {
    category: 'Alerts',
    question: 'What are the alert types?',
    answer: 'Velocity: rapid transaction patterns. Pattern: circular money flows. Ring Detected: new fraud ring identified. Device Sharing: multiple accounts on same device. Geo Anomaly: login from impossible geographic location.',
  },
  {
    category: 'Alerts',
    question: 'What do alert severities mean?',
    answer: 'Critical: confirmed fraud requiring immediate action. High: strong indicators needing urgent investigation. Medium: suspicious patterns for analyst review. Low: anomalies that may be false positives.',
  },
  {
    category: 'Alerts',
    question: 'What is a geo anomaly alert?',
    answer: 'A geographic anomaly occurs when an account logs in from two locations that are physically impossible to travel between in the time elapsed. For example, a login from New York and then London 10 minutes later indicates compromised credentials or VPN usage.',
  },
  // Technical
  {
    category: 'Technical',
    question: 'What database is used?',
    answer: 'FraudNet uses CognoDB, a managed graph database that speaks openCypher over the Bolt protocol (5.0-5.4). It\'s compatible with official Neo4j drivers and provides native graph operations like shortestPath, variable-length pattern matching, and cycle detection.',
  },
  {
    category: 'Technical',
    question: 'How is data cached?',
    answer: 'Heavy graph computations (risk propagation, community detection) are cached in-memory with a 60-second TTL. Dashboard stats are cached for 30 seconds. The cache uses a thread-safe implementation with background eviction. The X-Cache response header indicates HIT or MISS.',
  },
  {
    category: 'Technical',
    question: 'How are queries secured against injection?',
    answer: 'All Cypher queries use parameterized values ($param) via the official Neo4j driver. Parameters are sent separately from the query over the Bolt protocol — the database engine never parses user input as query syntax. Additionally, all inputs are validated against whitelists before reaching the database.',
  },
  // Investigations
  {
    category: 'Investigations',
    question: 'How do I investigate a flagged account?',
    answer: 'Navigate to Accounts, click on the flagged account to view its detail page. You\'ll see the risk score breakdown, ego graph (3-hop network), transaction history, and linked devices. Use the Network Graph to visually explore its connections, and Path Finder to trace how it connects to other suspicious accounts.',
  },
  {
    category: 'Investigations',
    question: 'What should I do when a fraud ring is detected?',
    answer: 'Review the ring members in Graph Analytics → Fraud Rings. Check connection strength in Community Detection. Verify shared infrastructure (devices/IPs). If confirmed, freeze accounts starting from the ring leader (highest risk score) and work outward. Document the path evidence using Path Finder.',
  },
  {
    category: 'Investigations',
    question: 'How do I trace money flow between accounts?',
    answer: 'Use Graph Analytics → Path Finder to find the shortest connection between two accounts. The result shows every intermediate account, transaction, and relationship in the chain. For broader exploration, use the Network Graph with the risk slider to filter by minimum risk level.',
  },
  {
    category: 'Investigations',
    question: 'What is an ego graph?',
    answer: 'An ego graph shows all entities within N hops of a specific account — its immediate neighbors, their connections, shared devices, and IP addresses. FraudNet shows 3-hop ego graphs on account detail pages, which reveals the local network context around any account.',
  },
  // Data & Metrics
  {
    category: 'Data & Metrics',
    question: 'How often is data refreshed?',
    answer: 'The dashboard stats refresh every 30 seconds (cached). Analytics computations (risk propagation, community detection) refresh every 60 seconds. Transaction and account lists are fetched live on each page load. The X-Cache header in API responses indicates whether data came from cache (HIT) or was freshly computed (MISS).',
  },
  {
    category: 'Data & Metrics',
    question: 'What does the fraud rate represent?',
    answer: 'Fraud rate = (flagged transactions ÷ total transactions) × 100. This measures the percentage of all transactions that have been flagged as potentially fraudulent. A rate above 5% typically indicates a systemic issue requiring immediate attention.',
  },
  {
    category: 'Data & Metrics',
    question: 'How is connection strength calculated?',
    answer: 'Connection strength = transaction count + (shared devices × 3). Shared devices are weighted 3× because using the same physical device is a much stronger fraud indicator than simply transacting with someone. A connection strength above 5 is considered highly suspicious.',
  },
  {
    category: 'Data & Metrics',
    question: 'What is structuring (smurfing)?',
    answer: 'Structuring is deliberately breaking large transactions into multiple smaller ones to avoid reporting thresholds (typically $10,000 in the US). The velocity detection feature identifies this pattern by finding accounts with 3+ transactions on the same day, especially when amounts are just below thresholds.',
  },
  {
    category: 'Data & Metrics',
    question: 'What is a synthetic identity?',
    answer: 'A synthetic identity is fabricated using a combination of real and fake information — often a real SSN paired with a fake name and address. These are detected through graph patterns: multiple accounts with shared attributes (phone, address, device) that don\'t correspond to real individuals.',
  },
  // Platform
  {
    category: 'Platform',
    question: 'What happens when the database is unreachable?',
    answer: 'The backend performs health checks every 10 seconds. If CognoDB is unreachable, all API requests return a 503 status with a clear message. The frontend displays an error state with a retry button. Cached data continues to be served for up to 60 seconds during outages.',
  },
  {
    category: 'Platform',
    question: 'Is there rate limiting?',
    answer: 'Yes. The API limits each IP address to 100 requests per minute. Exceeding this returns a 429 (Too Many Requests) response. This prevents abuse and ensures the free-tier CognoDB instance isn\'t overwhelmed.',
  },
  {
    category: 'Platform',
    question: 'What security measures are in place?',
    answer: 'Multiple layers: parameterized queries (injection-proof), input validation with whitelists, rate limiting (100 req/min), security headers (CSP, HSTS, X-Frame-Options, nosniff), CORS restrictions, panic recovery, and no secrets in the codebase. All credentials are environment variables.',
  },
  {
    category: 'Platform',
    question: 'Can I export data from the platform?',
    answer: 'Currently, data can be accessed via the REST API endpoints. Each endpoint returns JSON that can be consumed by external tools. Future versions could add CSV/PDF export for compliance reporting.',
  },
  {
    category: 'Platform',
    question: 'What browsers are supported?',
    answer: 'FraudNet supports all modern browsers: Chrome 90+, Firefox 90+, Safari 15+, Edge 90+. The network graph visualization requires WebGL support. The UI is responsive but optimized for desktop screens (1280px+).',
  },
  // Additional Fraud Rings FAQs
  {
    category: 'Fraud Rings',
    question: 'What is a velocity ring?',
    answer: 'A velocity ring is a group of accounts executing high-frequency transactions in rapid succession to move money quickly through the network before detection systems can respond. They typically complete full cycles within minutes.',
  },
  {
    category: 'Fraud Rings',
    question: 'How many members does a typical fraud ring have?',
    answer: 'Rings vary from 3-4 members (small mule chains) to 30+ members (organized laundering networks). Larger rings are harder to detect individually but easier to find through graph analysis because they create denser connection clusters.',
  },
  {
    category: 'Fraud Rings',
    question: 'Can a single account belong to multiple fraud rings?',
    answer: 'Yes. A "bridge" account connecting two rings is particularly valuable to investigators as it may reveal the organizer behind both operations. The graph database detects these by finding accounts with MEMBER_OF relationships to multiple FraudRing nodes.',
  },
  {
    category: 'Fraud Rings',
    question: 'What is the difference between a mule and a ring leader?',
    answer: 'A mule is an account used to pass money through — often an unwitting participant or a compromised account. A ring leader is the orchestrating account with the highest connection count and typically the destination or origin of the largest amounts.',
  },
  {
    category: 'Fraud Rings',
    question: 'How quickly can a new ring be detected?',
    answer: 'Detection depends on the ring\'s activity level. High-velocity rings (10+ transactions/day) can be flagged within hours. Slower rings that stay below thresholds may take days to weeks. The community detection algorithm runs periodically to catch emerging clusters.',
  },
  // Additional Risk & Scoring FAQs
  {
    category: 'Risk & Scoring',
    question: 'Can risk scores decrease over time?',
    answer: 'In the current implementation, risk scores are static based on account behavior and network position. In a production system, scores would decay over time if no new suspicious activity occurs, with a half-life of 30-90 days depending on the initial severity.',
  },
  {
    category: 'Risk & Scoring',
    question: 'What is the minimum risk score to trigger an alert?',
    answer: 'Individual risk scores above 0.6 (60%) trigger alerts. However, propagated risk (which includes neighbor influence) can trigger alerts at 0.4 (40%) if the account has multiple high-risk connections, indicating it may be part of an emerging ring.',
  },
  {
    category: 'Risk & Scoring',
    question: 'How does shared device usage affect risk scores?',
    answer: 'Shared device usage contributes 25% to the propagated risk score. If Account A shares a device with Account B (risk 0.9), Account A inherits a portion of that risk. Multiple shared devices compound the effect exponentially.',
  },
  {
    category: 'Risk & Scoring',
    question: 'What is the difference between own risk and propagated risk?',
    answer: 'Own risk is based solely on the account\'s direct behavior (transaction patterns, velocity, amounts). Propagated risk additionally considers the account\'s network neighborhood — who it transacts with and what infrastructure it shares. An account with 0% own risk can still have 40% propagated risk if surrounded by fraudsters.',
  },
  {
    category: 'Risk & Scoring',
    question: 'Are business accounts scored differently than personal accounts?',
    answer: 'In the current model, both account types use the same scoring formula. However, business accounts naturally have higher transaction volumes, so velocity thresholds should be adjusted. A production system would use different baselines for each account type.',
  },
  // Additional Graph Analytics FAQs
  {
    category: 'Graph Analytics',
    question: 'What is cycle detection and why does it matter?',
    answer: 'Cycle detection finds circular paths in the graph (A → B → C → A). In fraud, this represents money laundering loops where funds are passed through intermediaries and return to the original sender to obscure the trail. Graph databases detect cycles natively; SQL requires recursive CTEs with depth limits.',
  },
  {
    category: 'Graph Analytics',
    question: 'How does community detection differ from fraud ring detection?',
    answer: 'Community detection finds ANY tightly connected cluster (legitimate or not). Fraud ring detection specifically looks for clusters with suspicious patterns (shared devices, high risk scores, circular flows). Community detection is a broader tool that feeds into fraud ring identification.',
  },
  {
    category: 'Graph Analytics',
    question: 'What is the maximum path length in the path finder?',
    answer: 'The path finder searches up to 15 hops. Beyond this, paths become computationally expensive and typically aren\'t meaningful for fraud investigation. Most fraud-relevant connections are within 3-6 hops.',
  },
  {
    category: 'Graph Analytics',
    question: 'Can I run custom Cypher queries?',
    answer: 'The current UI doesn\'t support custom queries directly. However, the backend accepts parameterized queries through its API endpoints. For ad-hoc investigation, you can connect to the CognoDB instance directly using any Neo4j-compatible tool (Neo4j Browser, Bloom, etc.).',
  },
  {
    category: 'Graph Analytics',
    question: 'What graph algorithms are used under the hood?',
    answer: 'FraudNet uses: shortestPath (BFS for path finding), variable-length pattern matching (for cycle/ring detection), aggregation along paths (for risk propagation), and connection density analysis (for community detection). All run natively in the graph engine without application-side processing.',
  },
  {
    category: 'Graph Analytics',
    question: 'Why is the path finder sometimes slow?',
    answer: 'shortestPath on large graphs explores many nodes via BFS. With 1500+ accounts and 6000+ relationships, some paths require exploring a significant portion of the graph. Results are cached for 60 seconds after the first computation.',
  },
  // Additional Network Visualization FAQs
  {
    category: 'Network Visualization',
    question: 'Can I zoom and pan the network graph?',
    answer: 'Yes. Use scroll wheel to zoom in/out, click and drag on empty space to pan, and click-drag on nodes to reposition them. The graph uses a force-directed layout that automatically arranges nodes to minimize edge crossings.',
  },
  {
    category: 'Network Visualization',
    question: 'What does the risk slider filter do?',
    answer: 'The min risk slider filters which accounts appear in the graph. Setting it to 0.5 shows only accounts with risk scores above 50% and their direct connections. This helps focus the visualization on the most suspicious portion of the network.',
  },
  {
    category: 'Network Visualization',
    question: 'Why do some nodes cluster together?',
    answer: 'The force-directed layout pulls connected nodes closer together. Tight clusters indicate groups of accounts with many mutual transactions or shared devices — exactly the pattern you want to investigate for fraud rings.',
  },
  {
    category: 'Network Visualization',
    question: 'What do the arrow directions mean?',
    answer: 'Arrows show the direction of relationships: PERFORMED (account → transaction), TO (transaction → receiving account), USES_DEVICE (account → device), LOGGED_FROM (account → IP). Following arrows from left to right traces the money flow.',
  },
  {
    category: 'Network Visualization',
    question: 'How many nodes can the graph display?',
    answer: 'The graph is limited to 150-200 nodes for performance. With 1500 accounts in the database, the risk slider lets you filter to a manageable subset. For full network analysis, use the analytics tab\'s tabular views which handle all data.',
  },
  // Additional Alerts FAQs
  {
    category: 'Alerts',
    question: 'How are alerts generated?',
    answer: 'Alerts are generated by pattern detection rules: velocity checks (transaction count per time window), device sharing analysis, geographic impossibility checks, amount threshold monitoring, and graph algorithm outputs (ring detection, community formation).',
  },
  {
    category: 'Alerts',
    question: 'What is the alert lifecycle?',
    answer: 'Alerts progress through three states: Open (newly detected, awaiting review), Investigating (assigned to an analyst), and Resolved (determination made — confirmed fraud or false positive). Each state change is timestamped for audit purposes.',
  },
  {
    category: 'Alerts',
    question: 'Can alerts be false positives?',
    answer: 'Yes. Not every alert indicates actual fraud. Legitimate reasons for unusual patterns include: business accounts with high volume, international travelers, shared family devices, or VPN users. The analyst must investigate context before confirming fraud.',
  },
  {
    category: 'Alerts',
    question: 'What is a velocity anomaly?',
    answer: 'A velocity anomaly occurs when an account\'s transaction frequency suddenly spikes above its historical baseline. For example, an account that normally makes 2 transactions per week suddenly makes 10 in one day. This often precedes account takeover cashouts.',
  },
  {
    category: 'Alerts',
    question: 'What is a device sharing alert?',
    answer: 'Generated when two or more accounts that shouldn\'t be related (different names, emails, locations) access the platform from the same device fingerprint. This is one of the strongest fraud indicators because legitimate users rarely share devices with strangers.',
  },
  // Additional Investigations FAQs
  {
    category: 'Investigations',
    question: 'How do I identify the source of funds in a laundering chain?',
    answer: 'Use Path Finder to trace backward from the suspected endpoint. In the Network Graph, follow the PERFORMED → TO chain in reverse. The account at the start of the longest inbound chain with the highest risk score is likely the source.',
  },
  {
    category: 'Investigations',
    question: 'What evidence should I collect before freezing an account?',
    answer: 'Document: 1) The account\'s risk score breakdown, 2) Shared device/IP evidence, 3) Transaction patterns (velocity, amounts, counterparties), 4) Fraud ring membership if applicable, 5) Path connections to confirmed fraudulent accounts. Screenshots of the network graph are valuable for case files.',
  },
  {
    category: 'Investigations',
    question: 'How do I distinguish between a compromised account and a willing participant?',
    answer: 'Key indicators: Compromised accounts show sudden behavior changes (new device, new location, different transaction patterns). Willing participants show consistent patterns from day one that align with the ring\'s activity. Check the account creation date relative to when suspicious activity began.',
  },
  {
    category: 'Investigations',
    question: 'What is a pass-through pattern?',
    answer: 'A pass-through occurs when an account receives funds and immediately forwards them (within minutes/hours) to another account, retaining little or no balance. This is classic money mule behavior — the account exists solely to add a hop and obscure the money trail.',
  },
  {
    category: 'Investigations',
    question: 'How do I prioritize which alerts to investigate first?',
    answer: 'Prioritize by: 1) Critical severity (confirmed patterns), 2) High-risk accounts with multiple alert types, 3) Accounts connected to known fraud rings, 4) Large dollar amounts, 5) Velocity anomalies (time-sensitive). The dashboard KPIs help identify the highest-impact areas.',
  },
  // Additional Data & Metrics FAQs
  {
    category: 'Data & Metrics',
    question: 'What is the total amount at risk?',
    answer: 'Total amount at risk = sum of all flagged transaction amounts. This represents the maximum potential loss if all flagged transactions are confirmed fraudulent. Actual losses are typically 60-80% of this figure after investigation resolves false positives.',
  },
  {
    category: 'Data & Metrics',
    question: 'How are transactions classified as flagged vs blocked?',
    answer: 'Flagged transactions were completed but identified as suspicious post-facto. Blocked transactions were caught by real-time rules before completion. The fraud rate includes both. Blocked transactions represent successful prevention; flagged ones represent detection gaps.',
  },
  {
    category: 'Data & Metrics',
    question: 'What is the average transaction amount for fraud vs legitimate?',
    answer: 'Fraudulent transactions typically have higher averages ($2,000-$15,000) compared to legitimate ones ($50-$500). However, structuring attacks deliberately use small amounts ($1,000-$9,000) to avoid reporting thresholds, making amount alone an unreliable indicator.',
  },
  {
    category: 'Data & Metrics',
    question: 'How is the fraud-by-location data calculated?',
    answer: 'Location is determined by the account\'s registered city (not the transaction location). The dashboard aggregates flagged transactions by the originating account\'s city to identify geographic hotspots. High-fraud cities may indicate localized ring operations.',
  },
  {
    category: 'Data & Metrics',
    question: 'What does the timeline chart show?',
    answer: 'The fraud events timeline shows the count of newly flagged transactions per day. Spikes indicate bursts of suspicious activity — often corresponding to a ring becoming active or a coordinated attack. Sustained elevation suggests systemic issues.',
  },
];

const categories = Array.from(new Set(faqs.map(f => f.category)));

function HighlightText({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <>{text}</>;
  
  const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
  const parts = text.split(regex);
  
  return (
    <>
      {parts.map((part, i) =>
        regex.test(part) ? (
          <mark key={i} className="bg-yellow-500/30 text-yellow-200 rounded px-0.5">{part}</mark>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}

export default function HelpPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [activeCategory, setActiveCategory] = useState('');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  const filteredFaqs = faqs.filter(faq => {
    const matchesSearch = !searchQuery ||
      faq.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
      faq.answer.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = !activeCategory || faq.category === activeCategory;
    return matchesSearch && matchesCategory;
  });

  const paginatedFaqs = filteredFaqs.slice(page * pageSize, (page + 1) * pageSize);

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setPage(0);
  };

  const handleCategoryChange = (cat: string) => {
    setActiveCategory(cat);
    setPage(0);
  };

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Help & FAQ</h1>
        <p className="text-sm text-gray-400 mt-1">Everything you need to know about FraudNet</p>
      </div>

      {/* Search */}
      <Card className="!p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
          <input
            type="text"
            placeholder="Search questions or answers..."
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-[#0f1117] border border-[#2a2d3a] rounded-lg text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </Card>

      {/* Category Filters */}
      <div className="flex items-center gap-2 flex-wrap justify-start">
        <button
          onClick={() => handleCategoryChange('')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors border ${
            activeCategory === ''
              ? 'bg-indigo-600 text-white border-indigo-500'
              : 'bg-[#1a1d27] border-[#2a2d3a] text-gray-400 hover:text-white hover:border-gray-600'
          }`}
        >
          All
        </button>
        {categories.map(cat => (
          <button
            key={cat}
            onClick={() => handleCategoryChange(cat)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors border ${
              activeCategory === cat
                ? 'bg-indigo-600 text-white border-indigo-500'
                : 'bg-[#1a1d27] border-[#2a2d3a] text-gray-400 hover:text-white hover:border-gray-600'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Results count */}
      <p className="text-xs text-gray-500">{filteredFaqs.length} results</p>

      {/* FAQ Accordion */}
      <div className="space-y-2">
        {paginatedFaqs.map((faq) => {
          const globalIndex = faqs.indexOf(faq);
          const isOpen = openIndex === globalIndex;
          return (
            <Card key={globalIndex} className="!p-0 overflow-hidden">
              <button
                onClick={() => setOpenIndex(isOpen ? null : globalIndex)}
                className="w-full flex items-center justify-between px-5 py-4 text-left cursor-pointer hover:bg-white/5 transition-colors"
              >
                <div className="flex items-center justify-between gap-3 flex-1">
                  <span className="text-sm text-white font-medium"><HighlightText text={faq.question} query={searchQuery} /></span>
                  {!activeCategory && (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 shrink-0">
                      {faq.category}
                    </span>
                  )}
                </div>
                <ChevronDown className={`w-4 h-4 text-gray-400 shrink-0 transition-transform ml-3 ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              {isOpen && (
                <div className="px-5 pb-4 pt-2 border-t border-[#2a2d3a] mt-1">
                  <p className="text-sm text-gray-400 leading-relaxed">
                    <HighlightText text={faq.answer} query={searchQuery} />
                  </p>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {filteredFaqs.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-sm text-gray-500">No FAQs match your search</p>
        </div>
      ) : (
        <Card className="!p-0">
          <Pagination
            total={filteredFaqs.length}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(size) => { setPageSize(size); setPage(0); }}
          />
        </Card>
      )}
    </div>
  );
}
