'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { getAccountById, getAccountNetwork, type AccountDetail, type NetworkGraph } from '@/lib/api';
import { Card, Badge } from '@/components/ui/Card';
import { LoadingPage, ErrorState } from '@/components/ui/LoadingState';
import { getRiskBgColor, getStatusColor, formatCurrency } from '@/lib/utils';
import { ArrowLeft, Shield, Smartphone, ArrowRightLeft } from 'lucide-react';
import Link from 'next/link';
import dynamic from 'next/dynamic';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), { ssr: false }) as any;

export default function AccountDetailPage() {
  const params = useParams();
  const accountId = params.id as string;
  const [detail, setDetail] = useState<AccountDetail | null>(null);
  const [network, setNetwork] = useState<NetworkGraph | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [detailData, networkData] = await Promise.all([
        getAccountById(accountId),
        getAccountNetwork(accountId),
      ]);
      setDetail(detailData);
      setNetwork(networkData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load account');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [accountId]);

  if (loading) return <LoadingPage />;
  if (error) return <ErrorState message={error} onRetry={fetchData} />;
  if (!detail) return null;

  const { account, transactions, devices } = detail;

  const graphData = network
    ? {
        nodes: (network.nodes || []).map((n) => ({
          id: n.id,
          label: n.label,
          risk: n.risk || 0,
          properties: n.properties,
          isCenter: n.id === accountId,
        })),
        links: (network.edges || [])
          .filter(
            (e) =>
              network.nodes?.some((n) => n.id === e.source) &&
              network.nodes?.some((n) => n.id === e.target)
          )
          .map((e) => ({ source: e.source, target: e.target, type: e.type })),
      }
    : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/accounts" className="p-2 rounded-lg hover:bg-white/5">
          <ArrowLeft className="w-5 h-5 text-gray-400" />
        </Link>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-white">{account.name}</h1>
          <p className="text-sm text-gray-400 font-mono">{account.id}</p>
        </div>
        <Badge className={getStatusColor(account.status)}>{account.status}</Badge>
      </div>

      {/* Account Info + Risk */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card>
          <h3 className="text-sm font-medium text-gray-300 mb-4 flex items-center gap-2">
            <Shield className="w-4 h-4" /> Risk Assessment
          </h3>
          <div className="text-center">
            <div className="relative w-24 h-24 mx-auto mb-3">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                <path
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  stroke="#2a2d3a"
                  strokeWidth="3"
                />
                <path
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  stroke={account.riskScore >= 0.7 ? '#ef4444' : account.riskScore >= 0.4 ? '#f59e0b' : '#10b981'}
                  strokeWidth="3"
                  strokeDasharray={`${account.riskScore * 100}, 100`}
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-xl font-bold text-white">{(account.riskScore * 100).toFixed(0)}%</span>
              </div>
            </div>
            <Badge className={getRiskBgColor(account.riskScore)}>
              {account.riskScore >= 0.8 ? 'Critical' : account.riskScore >= 0.6 ? 'High' : account.riskScore >= 0.4 ? 'Medium' : 'Low'} Risk
            </Badge>
          </div>
        </Card>

        <Card>
          <h3 className="text-sm font-medium text-gray-300 mb-4">Account Details</h3>
          <div className="space-y-3">
            <div className="flex justify-between">
              <span className="text-xs text-gray-500">Email</span>
              <span className="text-sm text-gray-300">{account.email}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-xs text-gray-500">Phone</span>
              <span className="text-sm text-gray-300">{account.phone}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-xs text-gray-500">Type</span>
              <span className="text-sm text-gray-300 capitalize">{account.accountType}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-xs text-gray-500">City</span>
              <span className="text-sm text-gray-300">{account.city}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-xs text-gray-500">Created</span>
              <span className="text-sm text-gray-300">{new Date(account.createdAt).toLocaleDateString()}</span>
            </div>
          </div>
        </Card>

        <Card>
          <h3 className="text-sm font-medium text-gray-300 mb-4 flex items-center gap-2">
            <Smartphone className="w-4 h-4" /> Devices ({devices?.length || 0})
          </h3>
          <div className="space-y-2">
            {devices?.map((device) => (
              <div key={device.id} className="p-2 rounded-lg bg-white/5 border border-[#2a2d3a]">
                <p className="text-xs text-gray-300">{device.type} · {device.os}</p>
                <p className="text-xs text-gray-500 font-mono mt-1">{device.fingerprint}</p>
              </div>
            )) || <p className="text-sm text-gray-500">No devices linked</p>}
          </div>
        </Card>
      </div>

      {/* Ego Graph */}
      {graphData && graphData.nodes.length > 0 && (
        <Card className="!p-0 overflow-hidden" style={{ height: 400 }}>
          <div className="p-4 border-b border-[#2a2d3a]">
            <h3 className="text-sm font-medium text-gray-300">Account Network (Ego Graph)</h3>
            <p className="text-xs text-gray-500">Connections up to 3 hops away</p>
          </div>
          <ForceGraph2D
            graphData={graphData}
            nodeColor={(node: { label: string; risk: number; isCenter: boolean }) => {
              if (node.isCenter) return '#6366f1';
              if (node.label === 'Account') return node.risk >= 0.6 ? '#ef4444' : '#10b981';
              if (node.label === 'Device') return '#8b5cf6';
              if (node.label === 'Transaction') return '#f59e0b';
              return '#6b7280';
            }}
            nodeVal={(node: { isCenter: boolean; label: string }) => (node.isCenter ? 12 : node.label === 'Account' ? 6 : 4)}
            linkColor={() => '#2a2d3a'}
            linkDirectionalArrowLength={3}
            backgroundColor="#0f1117"
            width={1100}
            height={350}
          />
        </Card>
      )}

      {/* Transactions */}
      <Card>
        <h3 className="text-sm font-medium text-gray-300 mb-4 flex items-center gap-2">
          <ArrowRightLeft className="w-4 h-4" /> Recent Transactions ({transactions?.length || 0})
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-[#2a2d3a]">
                <th className="text-left text-xs font-medium text-gray-500 px-4 py-2">ID</th>
                <th className="text-left text-xs font-medium text-gray-500 px-4 py-2">Type</th>
                <th className="text-left text-xs font-medium text-gray-500 px-4 py-2">Amount</th>
                <th className="text-left text-xs font-medium text-gray-500 px-4 py-2">Status</th>
                <th className="text-left text-xs font-medium text-gray-500 px-4 py-2">Time</th>
              </tr>
            </thead>
            <tbody>
              {transactions?.slice(0, 10).map((tx) => (
                <tr key={tx.id} className="border-b border-[#2a2d3a]/50">
                  <td className="px-4 py-2 text-xs font-mono text-gray-300">{tx.id}</td>
                  <td className="px-4 py-2 text-xs text-gray-300 capitalize">{tx.type}</td>
                  <td className="px-4 py-2 text-sm font-medium text-white">{formatCurrency(tx.amount)}</td>
                  <td className="px-4 py-2">
                    <Badge className={getStatusColor(tx.status)}>{tx.status}</Badge>
                  </td>
                  <td className="px-4 py-2 text-xs text-gray-400">{new Date(tx.timestamp).toLocaleString()}</td>
                </tr>
              )) || (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-gray-500">No transactions</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
