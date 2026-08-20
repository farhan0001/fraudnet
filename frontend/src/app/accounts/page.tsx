'use client';

import { useEffect, useState, useRef } from 'react';
import { getAccounts, searchAccounts, type Account } from '@/lib/api';
import { Card, Badge } from '@/components/ui/Card';
import { LoadingSpinner, ErrorState, EmptyState } from '@/components/ui/LoadingState';
import { getStatusColor } from '@/lib/utils';
import { Users, Search, Filter, X } from 'lucide-react';
import { Dropdown } from '@/components/ui/Dropdown';
import { Pagination } from '@/components/ui/Pagination';
import { SortableHeader } from '@/components/ui/SortableHeader';
import Link from 'next/link';

const STATUS_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: 'active', label: 'Active' },
  { value: 'flagged', label: 'Flagged' },
  { value: 'frozen', label: 'Frozen' },
];

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [sortField, setSortField] = useState('riskScore');
  const [sortOrder, setSortOrder] = useState('desc');

  const debounceTimer = useRef<NodeJS.Timeout | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const paginationRef = useRef<HTMLDivElement>(null);
  const shouldScrollToBottom = useRef(false);

  // Fetch paginated accounts (no search)
  const fetchData = async (showFullLoader = true) => {
    try {
      if (showFullLoader && accounts.length === 0) {
        setLoading(true);
      } else {
        setSearching(true);
      }
      setError(null);
      const result = await getAccounts({
        status: statusFilter || undefined,
        sort: sortField,
        order: sortOrder,
        limit: pageSize,
        skip: page * pageSize,
      });
      setAccounts(result?.data || []);
      setTotal(result?.total || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load accounts');
    } finally {
      setLoading(false);
      setSearching(false);
    }
  };

  // Server-side search with debouncing
  const fetchSearchResults = async (query: string, skip: number = 0) => {
    try {
      setSearching(true);
      setError(null);
      const result = await searchAccounts(query, skip, pageSize);
      setAccounts(result?.data || []);
      setTotal(result?.total || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setSearching(false);
    }
  };

  // Effect for paginated loading (when filters/pagination change)
  useEffect(() => {
    if (!searchQuery) {
      fetchData();
    } else {
      fetchSearchResults(searchQuery, page * pageSize);
    }
  }, [statusFilter, page, pageSize, sortField, sortOrder]);

  // Debounced search effect
  useEffect(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);

    if (!searchQuery) {
      // When search is cleared, reset searching state and reload paginated data
      setSearching(false);
      setPage(0);
      fetchData(false);
      return;
    }

    setSearching(true);
    setPage(0);
    debounceTimer.current = setTimeout(() => {
      fetchSearchResults(searchQuery, 0);
    }, 300);

    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [searchQuery]);

  const handleFilterChange = (val: string) => {
    setStatusFilter(val);
    setPage(0);
  };

  const handlePageSizeChange = (size: number) => {
    setPageSize(size);
    setPage(0);
    shouldScrollToBottom.current = true;
  };

  const handleSort = (field: string, order: string) => {
    setSortField(field);
    setSortOrder(order);
    setPage(0);
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setPage(0);
    searchInputRef.current?.focus();
  };

  // Scroll to pagination after page size change
  useEffect(() => {
    if (shouldScrollToBottom.current && !loading && !searching) {
      shouldScrollToBottom.current = false;
      setTimeout(() => {
        paginationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        // Ensure we're fully at the bottom
        window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
      }, 100);
    }
  }, [accounts, loading, searching]);

  // When searching, show all results (no client-side pagination)
  // When not searching, accounts are already paginated from server
  const displayAccounts = accounts;
  const isSearchMode = searchQuery.length > 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Accounts</h1>
        <p className="text-sm text-gray-400 mt-1">Monitor and investigate flagged accounts</p>
      </div>

      {/* Filters — always visible */}
      <Card className="!p-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-gray-400 shrink-0" />
            <Dropdown
              options={STATUS_OPTIONS}
              value={statusFilter}
              onChange={handleFilterChange}
              placeholder="All Status"
            />
          </div>
          <div className="relative flex-1 max-w-sm ml-auto">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Search by name, ID, or city..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-10 py-2 bg-[#0f1117] border border-[#2a2d3a] rounded-lg text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-indigo-500"
            />
            {searchQuery && !searching ? (
              <button
                onClick={handleClearSearch}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 flex items-center justify-center rounded-full bg-gray-700 hover:bg-gray-600 text-gray-400 hover:text-white cursor-pointer transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            ) : searching ? (
              <div className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 border-2 border-gray-600 border-t-indigo-400 rounded-full animate-spin" />
            ) : null}
          </div>
        </div>
      </Card>

      {/* Content area */}
      {loading && !isSearchMode ? (
        <div className="flex flex-col items-center justify-center" style={{ minHeight: 'calc(100vh - 300px)' }}>
          <LoadingSpinner size="lg" />
          <p className="text-sm text-gray-400 mt-3">Loading accounts...</p>
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={fetchData} />
      ) : displayAccounts.length === 0 ? (
        <EmptyState
          title="No accounts found"
          description={isSearchMode ? `No results for "${searchQuery}"` : "Try adjusting your filters"}
          icon={Users}
        />
      ) : (
        <Card className="!p-0 relative">
          {/* Searching indicator — pulse overlay on table */}
          {searching && (
            <div className="absolute inset-0 bg-[#1a1d27]/60 flex items-center justify-center z-10 rounded-xl">
              <div className="flex flex-col items-center gap-2">
                <div className="w-6 h-6 border-2 border-gray-600 border-t-indigo-400 rounded-full animate-spin" />
                <span className="text-xs text-gray-400">Searching...</span>
              </div>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-[#2a2d3a]">
                  <SortableHeader label="Account" field="name" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                  <SortableHeader label="Type" field="accountType" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                  <SortableHeader label="Location" field="city" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                  <SortableHeader label="Risk Score" field="riskScore" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                  <SortableHeader label="Status" field="status" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                  <SortableHeader label="Created" field="createdAt" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                </tr>
              </thead>
              <tbody>
                {displayAccounts.map((account) => (
                  <tr
                    key={account.id}
                    className="border-b border-[#2a2d3a] hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    <td className="px-6 py-4">
                      <Link href={`/accounts/${account.id}`} className="block">
                        <p className="text-sm font-medium text-white">{account.name}</p>
                        <p className="text-xs text-gray-500 font-mono">{account.id}</p>
                      </Link>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-gray-300 capitalize">{account.accountType}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-gray-300">{account.city}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-1.5 bg-gray-800 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full risk-gradient"
                            style={{ width: `${account.riskScore * 100}%` }}
                          />
                        </div>
                        <span className="text-xs font-mono text-gray-300">
                          {(account.riskScore * 100).toFixed(0)}%
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <Badge className={getStatusColor(account.status)}>
                        {account.status}
                      </Badge>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-xs text-gray-400">
                        {new Date(account.createdAt).toLocaleDateString()}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Pagination */}
          <div ref={paginationRef}>
            <Pagination
              total={total}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={handlePageSizeChange}
            />
          </div>
        </Card>
      )}
    </div>
  );
}
