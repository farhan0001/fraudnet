'use client';

import { useEffect, useState } from 'react';
import {
  getRiskPropagation,
  getTemporalVelocity,
  getCommunityDetection,
  findPath,
  getFraudRingsDetail,
  type RiskPropResult,
  type VelocityResult,
  type CommunityLink,
  type PathResult,
  type FraudRingDetail,
} from '@/lib/api';
import { Card, Badge } from '@/components/ui/Card';
import { LoadingSpinner, ErrorState } from '@/components/ui/LoadingState';
import { getRiskBgColor, formatCurrency } from '@/lib/utils';
import { InfiniteDropdown } from '@/components/ui/InfiniteDropdown';
import { Pagination } from '@/components/ui/Pagination';
import { SortableHeader } from '@/components/ui/SortableHeader';
import {
  Brain,
  Zap,
  Users,
  Route,
  Shield,
  ArrowRight,
} from 'lucide-react';

const TABS = [
  { key: 'risk', label: 'Risk Propagation', icon: Brain },
  { key: 'velocity', label: 'Velocity Detection', icon: Zap },
  { key: 'community', label: 'Community Detection', icon: Users },
  { key: 'pathfinder', label: 'Path Finder', icon: Route },
  { key: 'rings', label: 'Fraud Rings', icon: Shield },
];

export default function AnalyticsPage() {
  const [activeTab, setActiveTab] = useState('risk');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Data states
  const [riskData, setRiskData] = useState<RiskPropResult[]>([]);
  const [velocityData, setVelocityData] = useState<VelocityResult[]>([]);
  const [communityData, setCommunityData] = useState<CommunityLink[]>([]);
  const [pathData, setPathData] = useState<PathResult | null>(null);
  const [ringsData, setRingsData] = useState<FraudRingDetail[]>([]);

  // Path finder state
  const [fromAccount, setFromAccount] = useState('');
  const [toAccount, setToAccount] = useState('');
  const [pathLoading, setPathLoading] = useState(false);

  // Sorting state for analytics tables
  const [sortField, setSortField] = useState('propagatedRisk');
  const [sortOrder, setSortOrder] = useState('desc');

  const handleSort = (field: string, order: string) => {
    setSortField(field);
    setSortOrder(order);
  };

  // Generic client-side sort helper
  const sortData = <T,>(data: T[], field: string, order: string): T[] => {
    return [...data].sort((a, b) => {
      const aVal = (a as Record<string, unknown>)[field];
      const bVal = (b as Record<string, unknown>)[field];
      if (aVal == null || bVal == null) return 0;
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return order === 'asc' ? aVal - bVal : bVal - aVal;
      }
      const aStr = String(aVal).toLowerCase();
      const bStr = String(bVal).toLowerCase();
      return order === 'asc' ? aStr.localeCompare(bStr) : bStr.localeCompare(aStr);
    });
  };

  // Pagination state for table tabs
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  const fetchTabData = async (tab: string) => {
    try {
      setLoading(true);
      setError(null);
      switch (tab) {
        case 'risk':
          setRiskData(await getRiskPropagation() || []);
          break;
        case 'velocity':
          setVelocityData(await getTemporalVelocity() || []);
          break;
        case 'community':
          setCommunityData(await getCommunityDetection() || []);
          break;
        case 'rings':
          setRingsData(await getFraudRingsDetail() || []);
          break;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  };

  const handleFindPath = async () => {
    if (!fromAccount || !toAccount) return;
    try {
      setPathLoading(true);
      setError(null);
      const result = await findPath(fromAccount, toAccount);
      setPathData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No path found');
      setPathData(null);
    } finally {
      setPathLoading(false);
    }
  };

  useEffect(() => {
    setPage(0);
    // Reset sort defaults per tab
    if (activeTab === 'risk') { setSortField('propagatedRisk'); setSortOrder('desc'); }
    else if (activeTab === 'velocity') { setSortField('txCount'); setSortOrder('desc'); }
    else if (activeTab === 'community') { setSortField('connectionStrength'); setSortOrder('desc'); }
    fetchTabData(activeTab);
  }, [activeTab]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Graph Analytics</h1>
        <p className="text-sm text-gray-400 mt-1">
          Advanced graph algorithms — risk propagation, velocity detection, community clusters & path analysis
        </p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap cursor-pointer transition-colors border ${
              activeTab === tab.key
                ? 'bg-indigo-600 text-white border-indigo-500'
                : 'bg-[#1a1d27] border-[#2a2d3a] text-gray-400 hover:text-white hover:border-gray-600'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex flex-col items-center justify-center" style={{ minHeight: 'calc(100vh - 300px)' }}>
          <LoadingSpinner size="lg" />
          <p className="text-sm text-gray-400 mt-3">Running graph algorithm...</p>
        </div>
      ) : error && activeTab !== 'pathfinder' ? (
        <ErrorState message={error} onRetry={() => fetchTabData(activeTab)} />
      ) : (
        <>
          {/* Risk Propagation */}
          {activeTab === 'risk' && (
            <div className="space-y-4">
              <Card className="!p-4">
                <p className="text-xs text-gray-400">
                  <Brain className="w-4 h-4 inline mr-1" />
                  Propagated risk = 40% own risk + 35% neighbor avg risk + 25% shared device risk.
                  Accounts connected to fraudsters inherit suspicion.
                </p>
              </Card>
              <Card className="!p-0">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-[#2a2d3a]">
                        <SortableHeader label="Account" field="name" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                        <SortableHeader label="Own Risk" field="ownRisk" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                        <SortableHeader label="Neighbor Risk" field="neighborAvgRisk" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                        <SortableHeader label="Infra Risk" field="sharedInfraRisk" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                        <SortableHeader label="Propagated" field="propagatedRisk" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                        <SortableHeader label="Connections" field="neighborCount" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                      </tr>
                    </thead>
                    <tbody>
                      {sortData(riskData, sortField, sortOrder).slice(page * pageSize, (page + 1) * pageSize).map((r) => (
                        <tr key={r.id} className="border-b border-[#2a2d3a] hover:bg-white/5">
                          <td className="px-6 py-3">
                            <p className="text-sm text-white">{r.name}</p>
                            <p className="text-xs text-gray-500 font-mono">{r.id}</p>
                          </td>
                          <td className="px-6 py-3">
                            <span className="text-sm font-mono text-gray-300">{(r.ownRisk * 100).toFixed(0)}%</span>
                          </td>
                          <td className="px-6 py-3">
                            <span className="text-sm font-mono text-yellow-400">{(r.neighborAvgRisk * 100).toFixed(0)}%</span>
                          </td>
                          <td className="px-6 py-3">
                            <span className="text-sm font-mono text-purple-400">{(r.sharedInfraRisk * 100).toFixed(0)}%</span>
                          </td>
                          <td className="px-6 py-3">
                            <Badge className={getRiskBgColor(r.propagatedRisk)}>
                              {(r.propagatedRisk * 100).toFixed(0)}%
                            </Badge>
                          </td>
                          <td className="px-6 py-3">
                            <span className="text-xs text-gray-400">{r.neighborCount} neighbors · {r.sharedDeviceCount} shared</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  total={riskData.length}
                  page={page}
                  pageSize={pageSize}
                  onPageChange={setPage}
                  onPageSizeChange={(size) => { setPageSize(size); setPage(0); }}
                />
              </Card>
            </div>
          )}

          {/* Velocity Detection */}
          {activeTab === 'velocity' && (
            <div className="space-y-4">
              <Card className="!p-4">
                <p className="text-xs text-gray-400">
                  <Zap className="w-4 h-4 inline mr-1" />
                  Accounts with 3+ transactions on the same day — a classic structuring/smurfing indicator.
                  Trivial along graph paths, requires self-joins in SQL.
                </p>
              </Card>
              <Card className="!p-0">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-[#2a2d3a]">
                        <SortableHeader label="Account" field="name" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                        <SortableHeader label="Date" field="date" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                        <SortableHeader label="Tx Count" field="txCount" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                        <SortableHeader label="Total Amount" field="totalAmount" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                        <SortableHeader label="Risk" field="riskScore" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                        <th className="text-left text-xs font-medium text-gray-400 px-6 py-3">Window</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortData(velocityData, sortField, sortOrder).slice(page * pageSize, (page + 1) * pageSize).map((v, i) => (
                        <tr key={`${v.accountId}-${v.date}-${i}`} className="border-b border-[#2a2d3a] hover:bg-white/5">
                          <td className="px-6 py-3">
                            <p className="text-sm text-white">{v.name}</p>
                            <p className="text-xs text-gray-500 font-mono">{v.accountId}</p>
                          </td>
                          <td className="px-6 py-3 text-sm text-gray-300">{v.date}</td>
                          <td className="px-6 py-3">
                            <Badge className="bg-red-500/20 text-red-400 border-red-500/30">{v.txCount} txns</Badge>
                          </td>
                          <td className="px-6 py-3 text-sm font-medium text-white">{formatCurrency(v.totalAmount)}</td>
                          <td className="px-6 py-3">
                            <Badge className={getRiskBgColor(v.riskScore)}>
                              {(v.riskScore * 100).toFixed(0)}%
                            </Badge>
                          </td>
                          <td className="px-6 py-3 text-xs text-gray-400 font-mono">
                            {v.firstTx?.slice(11, 16)} → {v.lastTx?.slice(11, 16)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  total={velocityData.length}
                  page={page}
                  pageSize={pageSize}
                  onPageChange={setPage}
                  onPageSizeChange={(size) => { setPageSize(size); setPage(0); }}
                />
              </Card>
            </div>
          )}

          {/* Community Detection */}
          {activeTab === 'community' && (
            <div className="space-y-4">
              <Card className="!p-4">
                <p className="text-xs text-gray-400">
                  <Users className="w-4 h-4 inline mr-1" />
                  Tightly connected clusters — pairs with 2+ mutual transactions and/or shared devices.
                  Connection strength = tx count + (shared devices × 3).
                </p>
              </Card>
              <Card className="!p-0">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-[#2a2d3a]">
                        <SortableHeader label="Account 1" field="account1Name" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                        <SortableHeader label="Account 2" field="account2Name" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                        <SortableHeader label="Transactions" field="txCount" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                        <SortableHeader label="Shared Devices" field="sharedDevices" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                        <SortableHeader label="Strength" field="connectionStrength" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                      </tr>
                    </thead>
                    <tbody>
                      {sortData(communityData, sortField, sortOrder).slice(page * pageSize, (page + 1) * pageSize).map((link, i) => (
                        <tr key={i} className="border-b border-[#2a2d3a] hover:bg-white/5">
                          <td className="px-6 py-3">
                            <p className="text-sm text-white">{link.account1Name}</p>
                            <div className="flex items-center gap-1 mt-0.5">
                              <span className="text-xs text-gray-500 font-mono">{link.account1Id}</span>
                              <Badge className={getRiskBgColor(link.risk1)}>{(link.risk1 * 100).toFixed(0)}%</Badge>
                            </div>
                          </td>
                          <td className="px-6 py-3">
                            <p className="text-sm text-white">{link.account2Name}</p>
                            <div className="flex items-center gap-1 mt-0.5">
                              <span className="text-xs text-gray-500 font-mono">{link.account2Id}</span>
                              <Badge className={getRiskBgColor(link.risk2)}>{(link.risk2 * 100).toFixed(0)}%</Badge>
                            </div>
                          </td>
                          <td className="px-6 py-3 text-sm text-gray-300">{link.txCount}</td>
                          <td className="px-6 py-3">
                            {link.sharedDevices > 0 ? (
                              <Badge className="bg-purple-500/20 text-purple-400 border-purple-500/30">
                                {link.sharedDevices} devices
                              </Badge>
                            ) : (
                              <span className="text-xs text-gray-500">None</span>
                            )}
                          </td>
                          <td className="px-6 py-3">
                            <div className="flex items-center gap-2">
                              <div className="w-12 h-1.5 bg-gray-800 rounded-full overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-indigo-500"
                                  style={{ width: `${Math.min(link.connectionStrength * 10, 100)}%` }}
                                />
                              </div>
                              <span className="text-xs font-mono text-white">{link.connectionStrength}</span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  total={communityData.length}
                  page={page}
                  pageSize={pageSize}
                  onPageChange={setPage}
                  onPageSizeChange={(size) => { setPageSize(size); setPage(0); }}
                />
              </Card>
            </div>
          )}

          {/* Path Finder */}
          {activeTab === 'pathfinder' && (
            <div className="space-y-4">
              <Card className="!p-4">
                <p className="text-xs text-gray-400 mb-4">
                  <Route className="w-4 h-4 inline mr-1" />
                  Find the shortest connection path between any two accounts. Uses graph-native BFS — impossible in SQL without application code.
                </p>
                <div className="flex items-end gap-4 flex-wrap">
                  <div className="w-[280px]">
                    <label className="text-xs text-gray-500 mb-1 block">From Account</label>
                    <InfiniteDropdown
                      value={fromAccount}
                      onChange={setFromAccount}
                      placeholder="Search source account..."
                      className="w-full"
                    />
                  </div>
                  <ArrowRight className="w-5 h-5 text-gray-500 shrink-0 mb-2" />
                  <div className="w-[280px]">
                    <label className="text-xs text-gray-500 mb-1 block">To Account</label>
                    <InfiniteDropdown
                      value={toAccount}
                      onChange={setToAccount}
                      placeholder="Search target account..."
                      className="w-full"
                    />
                  </div>
                  <button
                    onClick={handleFindPath}
                    disabled={!fromAccount || !toAccount || fromAccount === toAccount || pathLoading}
                    className="px-6 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    {pathLoading ? 'Searching...' : 'Find Path'}
                  </button>
                </div>
              </Card>

              {error && activeTab === 'pathfinder' && (
                <Card className="!p-4 border-red-500/30">
                  <p className="text-sm text-red-400">{error}</p>
                </Card>
              )}

              {pathData && (
                <Card>
                  <div className="flex items-center gap-2 mb-4">
                    <h3 className="text-sm font-medium text-gray-300">Path Found</h3>
                    <Badge className="bg-green-500/20 text-green-400 border-green-500/30">
                      {pathData.distance} hops
                    </Badge>
                    <span className="text-xs text-gray-500 ml-2">{pathData.nodes.length} nodes in path</span>
                  </div>
                  {/* Vertical step path */}
                  <div className="space-y-3">
                    {pathData.nodes.map((node, i) => (
                      <div key={node.id}>
                        {/* Node */}
                        <div className="flex items-center gap-3">
                          {/* Step indicator */}
                          <div className="flex flex-col items-center">
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                              i === 0
                                ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                                : i === pathData.nodes.length - 1
                                ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                                : node.risk >= 0.6
                                ? 'bg-orange-500/20 text-orange-400 border border-orange-500/30'
                                : 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                            }`}>
                              {i + 1}
                            </div>
                          </div>
                          {/* Node card */}
                          <div
                            className={`flex-1 px-4 py-3 rounded-lg border relative ${
                              node.risk >= 0.6
                                ? 'bg-red-500/5 border-red-500/20'
                                : node.risk >= 0.3
                                ? 'bg-yellow-500/5 border-yellow-500/20'
                                : 'bg-[#0f1117] border-[#2a2d3a]'
                            }`}
                            title={
                              node.labels?.[0] === 'Account'
                                ? `Account: A user or entity in the financial system. Risk score indicates fraud likelihood.`
                                : node.labels?.[0] === 'Transaction'
                                ? `Transaction: A financial transfer between accounts. Amount and type shown below.`
                                : `${node.labels?.[0]}: Connected entity in the fraud network.`
                            }
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex-1">
                                <div className="flex items-center gap-2">
                                  <p className="text-sm font-medium text-white">{node.name}</p>
                                </div>
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="text-[10px] text-gray-500">{node.labels?.[0]}</span>
                                  <span className="text-[10px] text-gray-600">·</span>
                                  <span className="text-[10px] text-gray-500 font-mono">{node.id}</span>
                                  {node.status && node.status !== 'unknown' && (
                                    <>
                                      <span className="text-[10px] text-gray-600">·</span>
                                      <span className={`text-[10px] ${node.status === 'flagged' ? 'text-red-400' : node.status === 'active' ? 'text-green-400' : 'text-gray-400'}`}>
                                        {node.status}
                                      </span>
                                    </>
                                  )}
                                  {node.labels?.[0] === 'Transaction' && node.amount > 0 && (
                                    <>
                                      <span className="text-[10px] text-gray-600">·</span>
                                      <span className="text-[10px] text-green-400 font-medium">${node.amount.toLocaleString()}</span>
                                    </>
                                  )}
                                  {node.labels?.[0] === 'Transaction' && node.type && (
                                    <>
                                      <span className="text-[10px] text-gray-600">·</span>
                                      <span className="text-[10px] text-gray-400 capitalize">{node.type}</span>
                                    </>
                                  )}
                                  {node.labels?.[0] === 'Account' && node.city && (
                                    <>
                                      <span className="text-[10px] text-gray-600">·</span>
                                      <span className="text-[10px] text-gray-400">{node.city}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                {node.risk > 0 && (
                                  <div className="flex items-center gap-2" title={`Risk Score: ${(node.risk * 100).toFixed(0)}% — Higher means more likely involved in fraud`}>
                                    <div className="w-16 h-1.5 bg-gray-800 rounded-full overflow-hidden">
                                      <div className="h-full rounded-full risk-gradient" style={{ width: `${node.risk * 100}%` }} />
                                    </div>
                                    <span className="text-xs font-mono text-gray-300">{(node.risk * 100).toFixed(0)}%</span>
                                  </div>
                                )}
                              </div>
                            </div>
                            {(i === 0 || i === pathData.nodes.length - 1) && (
                              <div className="absolute inset-0 flex items-center justify-center pointer-events-none" style={{ left: '-44px' }}>
                                <Badge className={`pointer-events-auto ${i === 0
                                  ? 'bg-green-500/20 text-green-400 border-green-500/30'
                                  : 'bg-red-500/20 text-red-400 border-red-500/30'
                                }`}>
                                  {i === 0 ? 'Source' : 'Target'}
                                </Badge>
                              </div>
                            )}
                          </div>
                        </div>
                        {/* Connector line + relationship label */}
                        {i < pathData.nodes.length - 1 && pathData.edges[i] && (
                          <div className="flex justify-center my-3">
                            <div className="flex items-center gap-2">
                              <div className="h-px w-8 bg-indigo-500/30" />
                              <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20">
                                <svg className="w-3 h-3 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                                </svg>
                                <span className="text-[11px] text-indigo-300 font-medium tracking-wide">
                                  {pathData.edges[i].type}
                                </span>
                              </div>
                              <div className="h-px w-8 bg-indigo-500/30" />
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </div>
          )}

          {/* Fraud Rings */}
          {activeTab === 'rings' && (
            <div className="space-y-4">
              <Card className="!p-4">
                <p className="text-xs text-gray-400">
                  <Shield className="w-4 h-4 inline mr-1" />
                  Detected fraud rings with member counts and total fraud volume. See Help &amp; FAQ for risk level definitions.
                </p>
              </Card>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {ringsData.map((ring) => (
                  <Card key={ring.id} hover>
                    <div className="flex items-start justify-between mb-3">
                      <h4 className="text-sm font-medium text-white">{ring.name}</h4>
                      <Badge className={
                        ring.riskLevel === 'critical'
                          ? 'bg-red-500/20 text-red-400 border-red-500/30'
                          : ring.riskLevel === 'high'
                          ? 'bg-orange-500/20 text-orange-400 border-orange-500/30'
                          : 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30'
                      }>
                        {ring.riskLevel}
                      </Badge>
                    </div>
                    <p className="text-xs text-gray-400 mb-3 line-clamp-3">{ring.description}</p>
                    <div className="flex items-center justify-between pt-3 border-t border-[#2a2d3a]">
                      <div>
                        <p className="text-lg font-bold text-white">{ring.memberCount}</p>
                        <p className="text-xs text-gray-500">Members</p>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-bold text-red-400">{formatCurrency(ring.totalFraudAmount)}</p>
                        <p className="text-xs text-gray-500">Fraud Volume</p>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
