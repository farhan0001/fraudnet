'use client';

import { useEffect, useState, useRef } from 'react';
import { getTransactions, searchTransactions, type Transaction } from '@/lib/api';
import { Card, Badge } from '@/components/ui/Card';
import { LoadingSpinner, ErrorState, EmptyState } from '@/components/ui/LoadingState';
import { getStatusColor, formatCurrency } from '@/lib/utils';
import { ArrowRightLeft, Filter, Search, X } from 'lucide-react';
import { Dropdown } from '@/components/ui/Dropdown';
import { Pagination } from '@/components/ui/Pagination';
import { SortableHeader } from '@/components/ui/SortableHeader';

const STATUS_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: 'completed', label: 'Completed' },
  { value: 'flagged', label: 'Flagged' },
  { value: 'blocked', label: 'Blocked' },
];

const TYPE_OPTIONS = [
  { value: '', label: 'All Types' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'withdrawal', label: 'Withdrawal' },
  { value: 'deposit', label: 'Deposit' },
  { value: 'payment', label: 'Payment' },
];

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [sortField, setSortField] = useState('timestamp');
  const [sortOrder, setSortOrder] = useState('desc');

  const debounceTimer = useRef<NodeJS.Timeout | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const paginationRef = useRef<HTMLDivElement>(null);
  const shouldScrollToBottom = useRef(false);

  // Fetch paginated transactions
  const fetchData = async (showFullLoader = true) => {
    try {
      if (showFullLoader && transactions.length === 0) {
        setLoading(true);
      } else {
        setSearching(true);
      }
      setError(null);
      const result = await getTransactions({
        status: statusFilter || undefined,
        type: typeFilter || undefined,
        sort: sortField,
        order: sortOrder,
        limit: pageSize,
        skip: page * pageSize,
      });
      setTransactions(result?.data || []);
      setTotal(result?.total || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load transactions');
    } finally {
      setLoading(false);
      setSearching(false);
    }
  };

  // Server-side search
  const fetchSearchResults = async (query: string) => {
    try {
      setSearching(true);
      setError(null);
      const result = await searchTransactions(query, page * pageSize, pageSize);
      setTransactions(result?.data || []);
      setTotal(result?.total || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setSearching(false);
    }
  };

  // Paginated loading (when filters/pagination change)
  useEffect(() => {
    if (!searchQuery) {
      fetchData();
    } else {
      fetchSearchResults(searchQuery);
    }
  }, [statusFilter, typeFilter, page, pageSize, sortField, sortOrder]);

  // Debounced search
  useEffect(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);

    if (!searchQuery) {
      setSearching(false);
      fetchData(false);
      return;
    }

    setSearching(true);
    debounceTimer.current = setTimeout(() => {
      fetchSearchResults(searchQuery);
    }, 300);

    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [searchQuery]);

  const handleFilterChange = (setter: (val: string) => void) => (val: string) => {
    setter(val);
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
        window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
      }, 100);
    }
  }, [transactions, loading, searching]);

  const isSearchMode = searchQuery.length > 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Transactions</h1>
        <p className="text-sm text-gray-400 mt-1">Monitor financial transactions and flag suspicious activity</p>
      </div>

      {/* Filters — always visible */}
      <Card className="!p-4">
        <div className="flex items-center gap-4">
          <Filter className="w-4 h-4 text-gray-400 shrink-0" />
          <Dropdown
            options={STATUS_OPTIONS}
            value={statusFilter}
            onChange={handleFilterChange(setStatusFilter)}
            placeholder="All Status"
          />
          <Dropdown
            options={TYPE_OPTIONS}
            value={typeFilter}
            onChange={handleFilterChange(setTypeFilter)}
            placeholder="All Types"
          />
          <div className="relative flex-1 max-w-sm ml-auto">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Search by ID, sender, or receiver..."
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
          <p className="text-sm text-gray-400 mt-3">Loading transactions...</p>
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => fetchData(true)} />
      ) : transactions.length === 0 ? (
        <EmptyState
          title="No transactions found"
          description={isSearchMode ? `No results for "${searchQuery}"` : "Try adjusting your filters"}
          icon={ArrowRightLeft}
        />
      ) : (
        <Card className="!p-0 relative">
          {/* Searching overlay */}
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
                  <SortableHeader label="Transaction ID" field="id" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                  <SortableHeader label="From" field="fromName" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                  <SortableHeader label="To" field="toName" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                  <SortableHeader label="Type" field="type" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                  <SortableHeader label="Amount" field="amount" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                  <SortableHeader label="Status" field="status" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                  <SortableHeader label="Time" field="timestamp" currentSort={sortField} currentOrder={sortOrder} onSort={handleSort} />
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx.id} className="border-b border-[#2a2d3a] hover:bg-white/5 transition-colors">
                    <td className="px-6 py-4">
                      <span className="text-sm font-mono text-gray-300">{tx.id}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div>
                        <p className="text-sm text-white">{tx.fromName || 'Unknown'}</p>
                        <p className="text-xs text-gray-500 font-mono">{tx.fromId}</p>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div>
                        <p className="text-sm text-white">{tx.toName || 'Unknown'}</p>
                        <p className="text-xs text-gray-500 font-mono">{tx.toId}</p>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-gray-300 capitalize">{tx.type}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`text-sm font-medium ${tx.status === 'flagged' ? 'text-red-400' : 'text-white'}`}>
                        {formatCurrency(tx.amount)}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <Badge className={getStatusColor(tx.status)}>{tx.status}</Badge>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-xs text-gray-400">
                        {new Date(tx.timestamp).toLocaleString()}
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
