'use client';

import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DropdownOption {
  value: string;
  label: string;
}

interface DropdownProps {
  options: DropdownOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  direction?: 'up' | 'down' | 'auto';
  searchable?: boolean;
}

export function Dropdown({ options, value, onChange, placeholder = 'Select...', className, direction = 'auto', searchable = false }: DropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [openDirection, setOpenDirection] = useState<'up' | 'down'>('down');
  const [searchQuery, setSearchQuery] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedLabel = options.find((o) => o.value === value)?.label || placeholder;

  const filteredOptions = searchable && searchQuery
    ? options.filter(o => o.label.toLowerCase().includes(searchQuery.toLowerCase()))
    : options;

  // Determine direction based on available space
  useEffect(() => {
    if (!isOpen || direction !== 'auto') {
      if (direction !== 'auto') setOpenDirection(direction);
      return;
    }
    if (dropdownRef.current) {
      const rect = dropdownRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setOpenDirection(spaceBelow < 250 ? 'up' : 'down');
    }
  }, [isOpen, direction]);

  // Focus search on open
  useEffect(() => {
    if (isOpen && searchable && searchInputRef.current) {
      searchInputRef.current.focus();
    }
    if (!isOpen) {
      setSearchQuery('');
    }
  }, [isOpen, searchable]);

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
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div ref={dropdownRef} className={cn('relative inline-block', className)}>
      {/* Trigger */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between gap-2 bg-[#0f1117] border border-[#2a2d3a] rounded-lg text-sm text-white px-3 py-2 w-full min-w-[120px] cursor-pointer hover:border-gray-600 focus:outline-none focus:border-indigo-500 transition-colors"
      >
        <span className={cn('truncate', value ? 'text-white' : 'text-gray-400')}>{selectedLabel}</span>
        <ChevronDown className={cn('w-4 h-4 text-gray-400 transition-transform shrink-0', isOpen && 'rotate-180')} />
      </button>

      {/* Dropdown menu — fixed position to avoid pushing content */}
      {isOpen && (
        <div
          className={cn(
            'absolute left-0 w-full bg-[#1a1d27] border border-[#2a2d3a] rounded-lg shadow-xl shadow-black/40 z-[100] overflow-hidden',
            openDirection === 'down' ? 'top-full mt-2' : 'bottom-full mb-2'
          )}
          style={{ position: 'absolute' }}
        >
          {/* Search input for searchable dropdowns */}
          {searchable && (
            <div className="p-2 border-b border-[#2a2d3a]">
              <div className="relative">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-500" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search..."
                  className="w-full pl-7 pr-2 py-1.5 bg-[#0f1117] border border-[#2a2d3a] rounded text-xs text-white placeholder:text-gray-500 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          )}
          {/* Options with scroll */}
          <div className="max-h-[200px] overflow-y-auto">
            {filteredOptions.length === 0 ? (
              <p className="px-3 py-2 text-xs text-gray-500">No results</p>
            ) : (
              filteredOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    onChange(option.value);
                    setIsOpen(false);
                  }}
                  className={cn(
                    'w-full text-left px-3 py-2 text-sm transition-colors cursor-pointer',
                    option.value === value
                      ? 'bg-indigo-600/20 text-indigo-300'
                      : 'text-gray-300 hover:bg-white/5 hover:text-white'
                  )}
                >
                  {option.label}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
