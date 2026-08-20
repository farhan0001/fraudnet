'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import {
  getNetworkGraph,
  getSharedInfrastructure,
  type NetworkGraph,
  type SharedLink,
} from '@/lib/api';
import { Card, Badge } from '@/components/ui/Card';
import { LoadingSpinner, ErrorState } from '@/components/ui/LoadingState';
import { Network, Filter } from 'lucide-react';
import dynamic from 'next/dynamic';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), { ssr: false }) as any;

interface GraphNodeData {
  id: string;
  label: string;
  risk: number;
  properties: Record<string, unknown>;
}

interface GraphData {
  nodes: GraphNodeData[];
  links: { source: string; target: string; type: string }[];
}

export default function NetworkPage() {
  const [graphData, setGraphData] = useState<GraphData | null>(null);
  const [sharedLinks, setSharedLinks] = useState<SharedLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [minRisk, setMinRisk] = useState('0');
  const [selectedNode, setSelectedNode] = useState<GraphNodeData | null>(null);
  const graphContainerRef = useRef<HTMLDivElement>(null);
  const [graphDimensions, setGraphDimensions] = useState({ width: 800, height: 600 });

  // Measure container size
  useEffect(() => {
    const updateSize = () => {
      if (graphContainerRef.current) {
        const { width, height } = graphContainerRef.current.getBoundingClientRect();
        setGraphDimensions({ width: Math.floor(width), height: Math.floor(height) });
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [loading]);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [networkData, infraData] = await Promise.all([
        getNetworkGraph(minRisk, '150'),
        getSharedInfrastructure(),
      ]);

      const nodes = (networkData?.nodes || []).map((n) => ({
        id: n.id,
        label: n.label,
        risk: n.risk || 0,
        properties: n.properties,
      }));

      const nodeIds = new Set(nodes.map((n) => n.id));
      const links = (networkData?.edges || [])
        .filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target))
        .map((e) => ({
          source: e.source,
          target: e.target,
          type: e.type,
        }));

      setGraphData({ nodes, links });
      setSharedLinks(infraData || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load network');
    } finally {
      setLoading(false);
    }
  }, [minRisk]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const getNodeColor = (node: any) => {
    switch (node.label) {
      case 'Account':
        if (node.risk >= 0.8) return '#ef4444';
        if (node.risk >= 0.6) return '#f59e0b';
        if (node.risk >= 0.4) return '#eab308';
        return '#10b981';
      case 'Transaction':
        return '#6366f1';
      case 'Device':
        return '#8b5cf6';
      case 'IPAddress':
        return '#06b6d4';
      default:
        return '#6b7280';
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const getNodeSize = (node: any) => {
    switch (node.label) {
      case 'Account':
        return 6 + (node.risk || 0) * 8;
      case 'Transaction':
        return 4;
      case 'Device':
        return 5;
      case 'IPAddress':
        return 5;
      default:
        return 4;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header — always visible */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Fraud Network Graph</h1>
          <p className="text-sm text-gray-400 mt-1">
            Interactive visualization of account relationships and fraud patterns
          </p>
        </div>
        <div className="flex items-center gap-2">
          {loading ? (
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 border-2 border-gray-600 border-t-indigo-400 rounded-full animate-spin" />
              <span className="text-xs text-gray-400">Updating...</span>
            </div>
          ) : (
            <span className="text-xs text-gray-500">
              {graphData?.nodes.length || 0} nodes · {graphData?.links.length || 0} edges
            </span>
          )}
        </div>
      </div>

      {/* Controls — always visible */}
      <Card className="!p-4">
        <div className="flex items-center gap-6 flex-wrap">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-gray-400 shrink-0" />
            <span className="text-sm text-gray-400 whitespace-nowrap">Min Risk Score:</span>
            <input
              type="range"
              min="0"
              max="0.9"
              step="0.1"
              value={minRisk}
              onChange={(e) => setMinRisk(e.target.value)}
              className="w-32 accent-indigo-500 cursor-pointer"
            />
            <span className="text-sm text-white font-mono">{parseFloat(minRisk).toFixed(1)}</span>
          </div>
          <div className="flex items-center gap-3 ml-auto">
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-red-500" />
              <span className="text-xs text-gray-400">High Risk</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-green-500" />
              <span className="text-xs text-gray-400">Low Risk</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-indigo-500" />
              <span className="text-xs text-gray-400">Transaction</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-purple-500" />
              <span className="text-xs text-gray-400">Device</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-full bg-cyan-500" />
              <span className="text-xs text-gray-400">IP</span>
            </div>
          </div>
        </div>
      </Card>

      {/* Content area — loading only here */}
      {loading ? (
        <div className="flex flex-col items-center justify-center" style={{ minHeight: 'calc(100vh - 340px)' }}>
          <LoadingSpinner size="lg" />
          <p className="text-sm text-gray-400 mt-3">Loading network graph...</p>
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={fetchData} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Graph Canvas */}
          <Card className="lg:col-span-2 !p-0 overflow-hidden relative cursor-grab active:cursor-grabbing" style={{ height: 'calc(100vh - 220px)' }}>
            <div ref={graphContainerRef} className="w-full h-full">
              {graphData && (
                <ForceGraph2D
                  graphData={graphData}
                  nodeColor={getNodeColor}
                  nodeVal={getNodeSize}
                  nodeLabel={(node: GraphNodeData) => {
                    const name = (node.properties?.name as string) || node.id;
                    return `${node.label}: ${name} ${node.risk ? `(Risk: ${(node.risk * 100).toFixed(0)}%)` : ''}`;
                  }}
                  linkColor={() => '#2a2d3a'}
                  linkWidth={1}
                  linkDirectionalArrowLength={3}
                  linkDirectionalArrowRelPos={1}
                  linkLabel={(link: { type: string }) => link.type}
                  onNodeClick={(node: GraphNodeData) => setSelectedNode(node)}
                  backgroundColor="#0f1117"
                  width={graphDimensions.width}
                  height={graphDimensions.height}
                />
              )}
            </div>
          </Card>

          {/* Side Panel */}
          <div className="flex flex-col gap-4" style={{ height: 'calc(100vh - 220px)' }}>
            {/* Selected Node Details — takes 50% */}
            {selectedNode ? (
              <Card className="flex-1 min-h-0 overflow-y-auto">
                <h3 className="text-sm font-medium text-gray-300 mb-3">Node Details</h3>
                <div className="space-y-3">
                  <div>
                    <span className="text-xs text-gray-500">ID</span>
                    <p className="text-sm text-white font-mono">{selectedNode.id}</p>
                  </div>
                  <div>
                    <span className="text-xs text-gray-500">Type</span>
                    <Badge className="ml-2 bg-indigo-500/20 text-indigo-400 border-indigo-500/30">
                      {selectedNode.label}
                    </Badge>
                  </div>
                  {selectedNode.risk > 0 && (
                    <div>
                      <span className="text-xs text-gray-500">Risk Score</span>
                      <div className="flex items-center gap-2 mt-1">
                        <div className="flex-1 h-2 bg-gray-800 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full risk-gradient"
                            style={{ width: `${selectedNode.risk * 100}%` }}
                          />
                        </div>
                        <span className="text-sm font-mono text-white">
                          {(selectedNode.risk * 100).toFixed(0)}%
                        </span>
                      </div>
                    </div>
                  )}
                  {selectedNode.properties?.name != null && (
                    <div>
                      <span className="text-xs text-gray-500">Name</span>
                      <p className="text-sm text-white">{String(selectedNode.properties.name)}</p>
                    </div>
                  )}
                  {selectedNode.properties?.city != null && (
                    <div>
                      <span className="text-xs text-gray-500">Location</span>
                      <p className="text-sm text-white">{String(selectedNode.properties.city)}</p>
                    </div>
                  )}
                  {selectedNode.properties?.status != null && (
                    <div>
                      <span className="text-xs text-gray-500">Status</span>
                      <p className="text-sm text-white capitalize">{String(selectedNode.properties.status)}</p>
                    </div>
                  )}
                </div>
              </Card>
            ) : (
              <Card className="flex-1 min-h-0 flex items-center justify-center">
                <div className="text-center">
                  <Network className="w-8 h-8 text-gray-600 mx-auto mb-2" />
                  <p className="text-sm text-gray-400">Click a node to see details</p>
                </div>
              </Card>
            )}

            {/* Shared Infrastructure — takes 50% */}
            <Card className="flex-1 min-h-0 flex flex-col">
              <h3 className="text-sm font-medium text-gray-300 mb-3 shrink-0">
                Shared Infrastructure
                <span className="text-xs text-gray-500 ml-2">({sharedLinks.length})</span>
              </h3>
              <div className="space-y-2 overflow-y-auto flex-1 min-h-0">
                {sharedLinks.slice(0, 10).map((link, i) => (
                  <div key={i} className="p-2 rounded-lg bg-white/5 border border-[#2a2d3a]">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-gray-300">{link.name1}</span>
                      <Badge className={
                        link.sharedType === 'device'
                          ? 'bg-purple-500/20 text-purple-400 border-purple-500/30'
                          : 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30'
                      }>
                        {link.sharedType}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1 my-1">
                      <div className="flex-1 h-px bg-gray-700" />
                      <span className="text-xs text-gray-500">shared with</span>
                      <div className="flex-1 h-px bg-gray-700" />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-gray-300">{link.name2}</span>
                      <span className="text-xs text-gray-500 font-mono">{link.fingerprint?.slice(0, 12)}...</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
