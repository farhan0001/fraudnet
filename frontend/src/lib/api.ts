const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api';

async function fetchAPI<T>(endpoint: string, options?: RequestInit): Promise<T> {
  let res: Response;
  
  try {
    res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });
  } catch (err) {
    throw new Error('Network error: Unable to reach the server. Please check your connection.');
  }

  if (!res.ok) {
    let message = `API Error: ${res.status} ${res.statusText}`;
    try {
      const body = await res.json();
      if (body.message) message = body.message;
      else if (body.error) message = body.error;
    } catch {
      // Response body isn't JSON — use status text
    }
    throw new Error(message);
  }

  try {
    return await res.json();
  } catch {
    throw new Error('Invalid response from server');
  }
}

// Dashboard
export const getDashboardStats = () => fetchAPI<DashboardStats>('/dashboard/stats');
export const getFraudByType = () => fetchAPI<FraudByType[]>('/dashboard/fraud-by-type');
export const getFraudByLocation = () => fetchAPI<FraudByLocation[]>('/dashboard/fraud-by-location');
export const getFraudTimeline = () => fetchAPI<TimeSeriesPoint[]>('/dashboard/fraud-timeline');

// Alerts
// Alerts
export const getAlerts = (params?: { status?: string; limit?: number; skip?: number }) => {
  const filtered = Object.fromEntries(
    Object.entries(params || {}).filter(([, v]) => v != null && v !== '')
  );
  const query = new URLSearchParams(filtered as Record<string, string>).toString();
  return fetchAPI<PaginatedResponse<Alert>>(`/alerts${query ? `?${query}` : ''}`);
};

// Accounts
export const getAccounts = (params?: { status?: string; sort?: string; order?: string; limit?: number; skip?: number }) => {
  const filtered = Object.fromEntries(
    Object.entries(params || {}).filter(([, v]) => v != null && v !== '')
  );
  const query = new URLSearchParams(filtered as Record<string, string>).toString();
  return fetchAPI<PaginatedResponse<Account>>(`/accounts${query ? `?${query}` : ''}`);
};
export const getAccountById = (id: string) => fetchAPI<AccountDetail>(`/accounts/${id}`);
export const searchAccounts = (q: string, skip: number = 0, limit: number = 50) =>
  fetchAPI<PaginatedResponse<Account>>(`/accounts/search?q=${encodeURIComponent(q)}&skip=${skip}&limit=${limit}`);
export const getAccountNetwork = (id: string) => fetchAPI<NetworkGraph>(`/accounts/${id}/network`);

// Transactions
export const getTransactions = (params?: { status?: string; type?: string; sort?: string; order?: string; limit?: number; skip?: number }) => {
  const filtered = Object.fromEntries(
    Object.entries(params || {}).filter(([, v]) => v != null && v !== '')
  );
  const query = new URLSearchParams(filtered as Record<string, string>).toString();
  return fetchAPI<PaginatedResponse<Transaction>>(`/transactions${query ? `?${query}` : ''}`);
};
export const searchTransactions = (q: string, skip: number = 0, limit: number = 50) =>
  fetchAPI<PaginatedResponse<Transaction>>(`/transactions/search?q=${encodeURIComponent(q)}&skip=${skip}&limit=${limit}`);

// Network
export const getNetworkGraph = (minRisk?: string, limit?: string) => {
  const params = new URLSearchParams();
  if (minRisk) params.set('minRisk', minRisk);
  if (limit) params.set('limit', limit);
  return fetchAPI<NetworkGraph>(`/network/graph?${params.toString()}`);
};
export const getFraudRings = () => fetchAPI<FraudRing[]>('/network/fraud-rings');
export const getSharedInfrastructure = () => fetchAPI<SharedLink[]>('/network/shared-infrastructure');
export const getRiskPath = (from: string, to: string) => 
  fetchAPI<RiskPath>(`/accounts/risk-path?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);

// Analytics
export const getRiskPropagation = () => fetchAPI<RiskPropResult[]>('/analytics/risk-propagation');
export const getTemporalVelocity = () => fetchAPI<VelocityResult[]>('/analytics/temporal-velocity');
export const getCommunityDetection = () => fetchAPI<CommunityLink[]>('/analytics/community-detection');
export const findPath = (from: string, to: string) => fetchAPI<PathResult>(`/analytics/find-path?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
export const getFraudRingsDetail = () => fetchAPI<FraudRingDetail[]>('/analytics/fraud-rings');
export const getFraudRingMembers = (id: string) => fetchAPI<FraudRingWithMembers>(`/analytics/fraud-rings/${id}`);

// Types
export interface DashboardStats {
  totalAccounts: number;
  flaggedAccounts: number;
  totalTransactions: number;
  flaggedTransactions: number;
  totalFraudAmount: number;
  fraudRate: number;
  activeAlerts: number;
  fraudRingsDetected: number;
}

export interface FraudByType {
  type: string;
  count: number;
  amount: number;
}

export interface FraudByLocation {
  city: string;
  count: number;
  amount: number;
}

export interface TimeSeriesPoint {
  date: string;
  count: number;
}

export interface Alert {
  id: string;
  type: string;
  severity: string;
  message: string;
  timestamp: string;
  entityId: string;
  status: string;
}

export interface Account {
  id: string;
  name: string;
  email: string;
  phone: string;
  riskScore: number;
  status: string;
  createdAt: string;
  accountType: string;
  city: string;
}

export interface AccountDetail {
  account: Account;
  transactions: Transaction[];
  devices: Device[];
}

export interface Transaction {
  id: string;
  amount: number;
  currency: string;
  type: string;
  status: string;
  timestamp: string;
  fromId: string;
  toId: string;
  fromName?: string;
  toName?: string;
}

export interface Device {
  id: string;
  fingerprint: string;
  type: string;
  os: string;
  browser: string;
}

export interface GraphNode {
  id: string;
  label: string;
  properties: Record<string, unknown>;
  risk?: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  type: string;
  properties?: Record<string, unknown>;
}

export interface NetworkGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface FraudRing {
  ringLeader: string;
  name: string;
  risk: number;
  pathLength: number;
}

export interface SharedLink {
  account1: string;
  name1: string;
  risk1: number;
  account2: string;
  name2: string;
  risk2: number;
  sharedId: string;
  fingerprint: string;
  sharedType: string;
}

export interface RiskPath {
  nodes: unknown[];
  rels: unknown[];
  distance: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
}

export interface RiskPropResult {
  id: string;
  name: string;
  status: string;
  ownRisk: number;
  neighborAvgRisk: number;
  sharedInfraRisk: number;
  propagatedRisk: number;
  neighborCount: number;
  sharedDeviceCount: number;
}

export interface VelocityResult {
  accountId: string;
  name: string;
  riskScore: number;
  date: string;
  txCount: number;
  totalAmount: number;
  firstTx: string;
  lastTx: string;
}

export interface CommunityLink {
  account1Id: string;
  account1Name: string;
  risk1: number;
  account2Id: string;
  account2Name: string;
  risk2: number;
  txCount: number;
  sharedDevices: number;
  connectionStrength: number;
}

export interface PathResult {
  nodes: { id: string; labels: string[]; name: string; risk: number; status: string; amount: number; type: string; city: string }[];
  edges: { type: string; source: string; target: string }[];
  distance: number;
}

export interface FraudRingDetail {
  id: string;
  name: string;
  riskLevel: string;
  description: string;
  memberCount: number;
  totalFraudAmount: number;
}

export interface FraudRingWithMembers {
  name: string;
  riskLevel: string;
  description: string;
  memberCount: number;
  members: { id: string; name: string; risk: number; city: string; internalTxCount: number; internalAmount: number }[];
}
