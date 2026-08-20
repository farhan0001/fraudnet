'use client';

import { useEffect, useState } from 'react';
import { getAlerts, type Alert } from '@/lib/api';
import { Card, Badge } from '@/components/ui/Card';
import { LoadingSpinner, ErrorState, EmptyState } from '@/components/ui/LoadingState';
import { getSeverityColor, getStatusColor, timeAgo } from '@/lib/utils';
import { AlertTriangle, Bell, ShieldAlert, Wifi, Fingerprint, Zap } from 'lucide-react';
import { Pagination } from '@/components/ui/Pagination';

const alertTypeIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  velocity: Zap,
  pattern: ShieldAlert,
  ring_detected: AlertTriangle,
  device_sharing: Fingerprint,
  geo_anomaly: Wifi,
};

const TABS = [
  { key: '', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'investigating', label: 'Investigating' },
  { key: 'resolved', label: 'Resolved' },
];

export default function AlertsPage() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);

  const fetchData = async (status: string) => {
    try {
      setLoading(true);
      setError(null);
      const result = await getAlerts({
        status: status || undefined,
        limit: pageSize,
        skip: page * pageSize,
      });
      setAlerts(result?.data || []);
      setTotal(result?.total || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load alerts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(statusFilter);
  }, [statusFilter, page, pageSize]);

  const handleTabChange = (key: string) => {
    setStatusFilter(key);
    setPage(0);
  };

  const handlePageSizeChange = (size: number) => {
    setPageSize(size);
    setPage(0);
  };

  const criticalCount = alerts.filter((a) => a.severity === 'critical').length;
  const highCount = alerts.filter((a) => a.severity === 'high').length;
  const openCount = alerts.filter((a) => a.status === 'open').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Alerts</h1>
          <p className="text-sm text-gray-400 mt-1">Fraud detection alerts and investigations</p>
        </div>
      </div>

      {/* Tabs — always visible */}
      <div className="flex items-center gap-2 border-b border-[#2a2d3a] pb-3">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => handleTabChange(tab.key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              statusFilter === tab.key
                ? 'bg-indigo-600 text-white'
                : 'bg-[#1a1d27] border border-[#2a2d3a] text-gray-400 hover:text-white hover:border-gray-600'
            }`}
          >
            {tab.label}
          </button>
        ))}
        {!loading && (
          <span className="ml-auto text-xs text-gray-500">{total} total</span>
        )}
      </div>

      {/* Content area */}
      {loading ? (
        <div className="flex flex-col items-center justify-center" style={{ minHeight: 'calc(100vh - 300px)' }}>
          <LoadingSpinner size="lg" />
          <p className="text-sm text-gray-400 mt-3">Loading alerts...</p>
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => fetchData(statusFilter)} />
      ) : (
        <>
          {/* Alert Summary KPIs */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="!p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-red-500/10">
                  <AlertTriangle className="w-5 h-5 text-red-400" />
                </div>
                <div>
                  <p className="text-xs text-gray-400">Critical</p>
                  <p className="text-xl font-bold text-white">{criticalCount}</p>
                </div>
              </div>
            </Card>
            <Card className="!p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-orange-500/10">
                  <ShieldAlert className="w-5 h-5 text-orange-400" />
                </div>
                <div>
                  <p className="text-xs text-gray-400">High Severity</p>
                  <p className="text-xl font-bold text-white">{highCount}</p>
                </div>
              </div>
            </Card>
            <Card className="!p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-yellow-500/10">
                  <Bell className="w-5 h-5 text-yellow-400" />
                </div>
                <div>
                  <p className="text-xs text-gray-400">Open</p>
                  <p className="text-xl font-bold text-white">{openCount}</p>
                </div>
              </div>
            </Card>
          </div>

          {/* Alerts List */}
          {alerts.length === 0 ? (
            <EmptyState
              title="No alerts"
              description="No alerts match the current filter"
              icon={Bell}
            />
          ) : (
            <>
              <div className="space-y-3">
                {alerts.map((alert) => {
                  const Icon = alertTypeIcons[alert.type] || AlertTriangle;
                  return (
                    <Card key={alert.id} hover className="!p-4">
                      <div className="flex items-start gap-4">
                        <div className="p-2 rounded-lg bg-white/5">
                          <Icon className="w-5 h-5 text-gray-300" />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-start justify-between">
                            <div>
                              <p className="text-sm font-medium text-white">{alert.message}</p>
                              <div className="flex items-center gap-2 mt-2">
                                <Badge className={getSeverityColor(alert.severity)}>
                                  {alert.severity}
                                </Badge>
                                <Badge className={getStatusColor(alert.status)}>
                                  {alert.status}
                                </Badge>
                                <span className="text-xs text-gray-500">Entity: {alert.entityId}</span>
                              </div>
                            </div>
                            <span className="text-xs text-gray-500 whitespace-nowrap">{timeAgo(alert.timestamp)}</span>
                          </div>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>

              {/* Pagination */}
              <Card className="!p-0">
                <Pagination
                  total={total}
                  page={page}
                  pageSize={pageSize}
                  onPageChange={setPage}
                  onPageSizeChange={handlePageSizeChange}
                />
              </Card>
            </>
          )}
        </>
      )}
    </div>
  );
}
