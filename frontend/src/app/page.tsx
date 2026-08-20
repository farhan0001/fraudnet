'use client';

import { useEffect, useState } from 'react';
import {
  getDashboardStats,
  getFraudByType,
  getFraudByLocation,
  getFraudTimeline,
  getAlerts,
  type DashboardStats,
  type FraudByType,
  type FraudByLocation,
  type TimeSeriesPoint,
  type Alert,
} from '@/lib/api';
import { StatCard, Card, Badge } from '@/components/ui/Card';
import { LoadingPage, ErrorState } from '@/components/ui/LoadingState';
import { formatCurrency, formatNumber, getSeverityColor, timeAgo } from '@/lib/utils';
import {
  DollarSign,
  AlertTriangle,
  ArrowRightLeft,
  TrendingUp,
  Users,
  Network,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [fraudByType, setFraudByType] = useState<FraudByType[]>([]);
  const [fraudByLocation, setFraudByLocation] = useState<FraudByLocation[]>([]);
  const [timeline, setTimeline] = useState<TimeSeriesPoint[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [statsData, typeData, locationData, timelineData, alertData] = await Promise.all([
        getDashboardStats(),
        getFraudByType(),
        getFraudByLocation(),
        getFraudTimeline(),
        getAlerts({ status: 'open', limit: 5 }),
      ]);
      setStats(statsData);
      setFraudByType(typeData || []);
      setFraudByLocation(locationData || []);
      setTimeline(timelineData || []);
      setAlerts(alertData?.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  if (loading) return (
    <div className="flex flex-col items-center justify-center" style={{ minHeight: 'calc(100vh - 120px)' }}>
      <div className="w-8 h-8 border-2 border-gray-600 border-t-indigo-400 rounded-full animate-spin" />
      <p className="text-sm text-gray-400 mt-3">Loading dashboard...</p>
    </div>
  );
  if (error) return <ErrorState message={error} onRetry={fetchData} />;
  if (!stats) return null;

  const COLORS = ['#ef4444', '#f59e0b', '#6366f1', '#10b981', '#8b5cf6'];

  const pieData = [
    { name: 'Fraudulent', value: stats.flaggedTransactions },
    { name: 'Legitimate', value: stats.totalTransactions - stats.flaggedTransactions },
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Fraud Intelligence Dashboard</h1>
          <p className="text-sm text-gray-400 mt-1">Real-time monitoring & network analysis</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-green-400 pulse-dot" />
          <span className="text-xs text-gray-400">Live Monitoring</span>
        </div>
      </div>

      {/* KPI Cards — all metrics in one place */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          title="Total Fraud Amount"
          value={formatCurrency(stats.totalFraudAmount)}
          icon={DollarSign}
          trend="+12% from last month"
          trendUp={true}
        />
        <StatCard
          title="Flagged Transactions"
          value={formatNumber(stats.flaggedTransactions)}
          icon={AlertTriangle}
          trend={`of ${formatNumber(stats.totalTransactions)} total`}
        />
        <StatCard
          title="Active Alerts"
          value={stats.activeAlerts}
          icon={TrendingUp}
          trend={`${stats.fraudRingsDetected} rings detected`}
        />
        <StatCard
          title="Fraud Rate"
          value={`${stats.fraudRate.toFixed(1)}%`}
          icon={Network}
          trend={`${stats.flaggedAccounts} of ${stats.totalAccounts} accounts flagged`}
          trendUp={stats.fraudRate > 3}
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Fraud by Type */}
        <Card>
          <h3 className="text-sm font-medium text-gray-300 mb-4">Fraud by Transaction Type</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={fraudByType} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#2a2d3a" />
              <XAxis type="number" tick={{ fill: '#6b7280', fontSize: 12 }} />
              <YAxis dataKey="type" type="category" tick={{ fill: '#6b7280', fontSize: 12 }} width={80} />
              <Tooltip
                cursor={{ fill: 'rgba(99, 102, 241, 0.1)' }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const data = payload[0].payload;
                  return (
                    <div className="bg-[#1a1d27] border border-[#2a2d3a] rounded-lg px-4 py-3 shadow-xl min-w-[180px]">
                      <p className="text-sm font-medium text-white capitalize mb-2">{data.type}</p>
                      <div className="space-y-1">
                        <div className="flex justify-between gap-4">
                          <span className="text-xs text-gray-400">Flagged Count</span>
                          <span className="text-xs font-medium text-white">{data.count}</span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-xs text-gray-400">Total Amount</span>
                          <span className="text-xs font-medium text-red-400">{formatCurrency(data.amount)}</span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-xs text-gray-400">Avg per Txn</span>
                          <span className="text-xs font-medium text-yellow-400">{data.count > 0 ? formatCurrency(data.amount / data.count) : '$0'}</span>
                        </div>
                      </div>
                    </div>
                  );
                }}
              />
              <Bar dataKey="count" fill="#6366f1" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        {/* Fraud Timeline */}
        <Card>
          <h3 className="text-sm font-medium text-gray-300 mb-4">Fraud Events Over Time</h3>
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={timeline}>
              <CartesianGrid strokeDasharray="3 3" stroke="#2a2d3a" />
              <XAxis dataKey="date" tick={{ fill: '#6b7280', fontSize: 11 }} />
              <YAxis tick={{ fill: '#6b7280', fontSize: 12 }} />
              <Tooltip
                cursor={{ stroke: 'rgba(99, 102, 241, 0.3)' }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const data = payload[0].payload;
                  return (
                    <div className="bg-[#1a1d27] border border-[#2a2d3a] rounded-lg px-4 py-3 shadow-xl min-w-[160px]">
                      <p className="text-xs text-gray-400 mb-1">{data.date}</p>
                      <div className="flex items-baseline gap-2">
                        <span className="text-lg font-bold text-white">{data.count}</span>
                        <span className="text-xs text-gray-400">fraud events</span>
                      </div>
                    </div>
                  );
                }}
              />
              <Line type="monotone" dataKey="count" stroke="#6366f1" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Pie Chart */}
        <Card>
          <h3 className="text-sm font-medium text-gray-300 mb-4">Transaction Distribution</h3>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie
                data={pieData}
                cx="50%"
                cy="50%"
                innerRadius={50}
                outerRadius={80}
                dataKey="value"
              >
                <Cell fill="#ef4444" />
                <Cell fill="#6366f1" />
              </Pie>
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const data = payload[0];
                  const percentage = stats.totalTransactions > 0
                    ? ((data.value as number) / stats.totalTransactions * 100).toFixed(1)
                    : '0';
                  return (
                    <div className="bg-[#1a1d27] border border-[#2a2d3a] rounded-lg px-4 py-3 shadow-xl min-w-[160px]">
                      <p className="text-sm font-medium text-white mb-1">{data.name}</p>
                      <div className="space-y-1">
                        <div className="flex justify-between gap-4">
                          <span className="text-xs text-gray-400">Count</span>
                          <span className="text-xs font-medium text-white">{formatNumber(data.value as number)}</span>
                        </div>
                        <div className="flex justify-between gap-4">
                          <span className="text-xs text-gray-400">Percentage</span>
                          <span className="text-xs font-medium text-indigo-400">{percentage}%</span>
                        </div>
                      </div>
                    </div>
                  );
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="flex justify-center gap-4 mt-2">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-red-500" />
              <span className="text-xs text-gray-400">Fraudulent ({stats.flaggedTransactions})</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-indigo-500" />
              <span className="text-xs text-gray-400">Legitimate</span>
            </div>
          </div>
        </Card>

        {/* Fraud by Location */}
        <Card>
          <h3 className="text-sm font-medium text-gray-300 mb-4">Top Fraud Locations</h3>
          <div className="space-y-3">
            {fraudByLocation.slice(0, 5).map((loc, i) => (
              <div key={loc.city} className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-xs text-gray-500 w-5">{i + 1}.</span>
                  <span className="text-sm text-gray-300">{loc.city}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-white">{loc.count}</span>
                  <span className="text-xs text-gray-500">{formatCurrency(loc.amount)}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Recent Alerts */}
        <Card>
          <h3 className="text-sm font-medium text-gray-300 mb-4">Recent Alerts</h3>
          <div className="space-y-3">
            {alerts.slice(0, 5).map((alert) => (
              <div key={alert.id} className="flex items-start gap-3 p-2 rounded-lg hover:bg-white/5">
                <div className="mt-0.5">
                  <AlertTriangle className="w-4 h-4 text-yellow-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-gray-300 truncate">{alert.message}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <Badge className={getSeverityColor(alert.severity)}>
                      {alert.severity}
                    </Badge>
                    <span className="text-xs text-gray-500">{timeAgo(alert.timestamp)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

    </div>
  );
}
