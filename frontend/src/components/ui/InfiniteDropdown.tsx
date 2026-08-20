'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { searchAccounts, type Account } from '@/lib/api';

interface InfiniteDropdownProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export function InfiniteDropdown({ value, onChange, placeholder = 'Select account...', className }: InfiniteDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [options, setOptions] = useState<Account[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [selectedLabel, setSelectedLabel] = useState('');

  const dropdownRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const debounceTimer = useRef<NodeJS.Timeout | null>(null);
  const skipRef = useRef(0);

  const PAGE_SIZE = 50;

  // Fetch accounts from server
  const fetchAccounts = useCallback(async (query: string, skip: number, append: boolean) => {
    if (skip === 0 && !append) {
      setFetching(true);
      if (options.length === 0) setLoading(true);
    } else {
      setLoadingMore(true);
    }

    try {
      const result = await searchAccounts(query, skip, PAGE_SIZE);
      const results = result?.data || [];
      if (append) {
        setOptions(prev => [...prev, ...results]);
      } else {
        setOptions(results);
      }
      setHasMore(results.length === PAGE_SIZE);
      skipRef.current = skip + results.length;
    } catch {
      // Silently fail, keep existing options
    } finally {
      setLoading(false);
      setLoadingMore(false);
      setFetching(false);
    }
  }, [options.length]);

  // Initial load when dropdown opens
  useEffect(() => {
    if (isOpen) {
      // Only fetch if we don't have data already
      if (options.length === 0) {
        skipRef.current = 0;
        setHasMore(true);
        fetchAccounts(searchQuery, 0, false);
      }
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Debounced search — only fires on actual query changes, not on open
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (!isOpen) return;
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      skipRef.current = 0;
      setHasMore(true);
      fetchAccounts(searchQuery, 0, false);
    }, 300);

    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [searchQuery]);

  // Reset first render flag when dropdown closes
  useEffect(() => {
    if (!isOpen) {
      isFirstRender.current = true;
    }
  }, [isOpen]);

  // Infinite scroll — load more when near bottom
  const handleScroll = useCallback(() => {
    if (!listRef.current || loadingMore || !hasMore) return;

    const { scrollTop, scrollHeight, clientHeight } = listRef.current;
    // Trigger when 10th last item is visible (roughly)
    if (scrollHeight - scrollTop - clientHeight < 150) {
      fetchAccounts(searchQuery, skipRef.current, true);
    }
  }, [loadingMore, hasMore, searchQuery, fetchAccounts]);

  // Update selected label when value changes
  useEffect(() => {
    if (value && options.length > 0) {
      const found = options.find(o => o.id === value);
      if (found) setSelectedLabel(`${found.name} (${found.id})`);
    } else if (!value) {
      setSelectedLabel('');
    }
  }, [value, options]);

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Close on Escape
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setIsOpen(false);
    }
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen]);

  // Skeleton loading items
  const SkeletonItem = () => (
    <div className="px-3 py-2.5 flex items-center gap-2 animate-pulse">
      <div className="w-24 h-3 bg-gray-700 rounded" />
      <div className="w-16 h-3 bg-gray-800 rounded" />
    </div>
  );

  return (
    <div ref={dropdownRef} className={cn('relative inline-block', className)}>
      {/* Trigger */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between gap-2 bg-[#0f1117] border border-[#2a2d3a] rounded-lg text-sm text-white px-3 py-2 w-full cursor-pointer hover:border-gray-600 focus:outline-none focus:border-indigo-500 transition-colors"
      >
        <span className={cn('truncate', value ? 'text-white' : 'text-gray-400')}>
          {selectedLabel || placeholder}
        </span>
        <ChevronDown className={cn('w-4 h-4 text-gray-400 transition-transform shrink-0', isOpen && 'rotate-180')} />
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute top-full left-0 mt-2 w-full bg-[#1a1d27] border border-[#2a2d3a] rounded-lg shadow-xl shadow-black/40 z-[100] overflow-hidden">
          {/* Search */}
          <div className="p-2 border-b border-[#2a2d3a]">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-500" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search accounts..."
                className="w-full pl-8 pr-8 py-1.5 bg-[#0f1117] border border-[#2a2d3a] rounded text-xs text-white placeholder:text-gray-500 focus:outline-none focus:border-indigo-500"
              />
              {searchQuery && !fetching ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    skipRef.current = 0;
                    setHasMore(true);
                    fetchAccounts('', 0, false);
                    searchInputRef.current?.focus();
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 flex items-center justify-center rounded-full bg-gray-700 hover:bg-gray-600 text-gray-400 hover:text-white cursor-pointer transition-colors"
                >
                  <span className="text-[10px] leading-none">✕</span>
                </button>
              ) : fetching ? (
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3 h-3 border border-gray-600 border-t-indigo-400 rounded-full animate-spin" />
              ) : null}            </div>
          </div>

          {/* Options list with infinite scroll */}
          <div
            ref={listRef}
            onScroll={handleScroll}
            className="max-h-[240px] overflow-y-auto"
          >
            {loading ? (
              // Skeleton loading state
              <>
                <SkeletonItem />
                <SkeletonItem />
                <SkeletonItem />
                <SkeletonItem />
                <SkeletonItem />
              </>
            ) : options.length === 0 ? (
              <p className="px-3 py-4 text-xs text-gray-500 text-center">No accounts found</p>
            ) : (
              <>
                {options.map((account) => (
                  <button
                    key={account.id}
                    type="button"
                    onClick={() => {
                      onChange(account.id);
                      setSelectedLabel(`${account.name} (${account.id})`);
                      setIsOpen(false);
                    }}
                    className={cn(
                      'w-full text-left px-3 py-2 text-sm transition-colors cursor-pointer flex items-center justify-between',
                      account.id === value
                        ? 'bg-indigo-600/20 text-indigo-300'
                        : 'text-gray-300 hover:bg-white/5 hover:text-white'
                    )}
                  >
                    <div>
                      <span className="text-sm">{account.name}</span>
                      <span className="text-xs text-gray-500 ml-2 font-mono">{account.id}</span>
                    </div>
                    {account.riskScore > 0.5 && (
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/20 text-red-400"
                        title={`Risk Score`}
                      >
                        {(account.riskScore * 100).toFixed(0)}%
                      </span>
                    )}
                  </button>
                ))}
                {/* Loading more indicator */}
                {loadingMore && (
                  <div className="px-3 py-2 flex items-center justify-center gap-2">
                    <div className="w-3 h-3 border border-gray-600 border-t-indigo-400 rounded-full animate-spin" />
                    <span className="text-xs text-gray-500">Loading more...</span>
                  </div>
                )}
                {!hasMore && options.length > 0 && (
                  <p className="px-3 py-2 text-[10px] text-gray-600 text-center">All accounts loaded</p>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
