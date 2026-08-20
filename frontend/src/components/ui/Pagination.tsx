'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Dropdown } from './Dropdown';

const PAGE_SIZE_OPTIONS = [
  { value: '10', label: '10' },
  { value: '25', label: '25' },
  { value: '50', label: '50' },
  { value: '100', label: '100' },
];

interface PaginationProps {
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

function getPageNumbers(currentPage: number, totalPages: number, siblingCount: number): (number | 'ellipsis')[] {
  // If total pages fit within the visible range, show all
  const totalSlots = siblingCount * 2 + 5; // siblings + current + 2 boundaries + 2 ellipsis slots
  if (totalPages <= totalSlots) {
    return Array.from({ length: totalPages }, (_, i) => i);
  }

  const pages: (number | 'ellipsis')[] = [];

  // Left boundary (always show first 'boundaryCount' pages)
  const boundaryCount = Math.min(2, Math.ceil(siblingCount / 2) + 1);
  for (let i = 0; i < boundaryCount; i++) {
    pages.push(i);
  }

  // Left ellipsis
  const leftSiblingStart = Math.max(boundaryCount, currentPage - siblingCount);
  if (leftSiblingStart > boundaryCount) {
    pages.push('ellipsis');
  }

  // Middle pages (around current)
  const rightSiblingEnd = Math.min(totalPages - boundaryCount - 1, currentPage + siblingCount);
  for (let i = leftSiblingStart; i <= rightSiblingEnd; i++) {
    if (!pages.includes(i)) {
      pages.push(i);
    }
  }

  // Right ellipsis
  const rightBoundaryStart = totalPages - boundaryCount;
  if (rightSiblingEnd < rightBoundaryStart - 1) {
    pages.push('ellipsis');
  }

  // Right boundary (always show last 'boundaryCount' pages)
  for (let i = rightBoundaryStart; i < totalPages; i++) {
    if (!pages.includes(i)) {
      pages.push(i);
    }
  }

  return pages;
}

export function Pagination({ total, page, pageSize, onPageChange, onPageSizeChange }: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : page * pageSize + 1;
  const end = Math.min((page + 1) * pageSize, total);

  // Responsive sibling count based on screen width
  const [siblingCount, setSiblingCount] = useState(3);

  useEffect(() => {
    const updateSiblings = () => {
      const width = window.innerWidth;
      if (width < 768) {
        setSiblingCount(1);
      } else if (width < 1024) {
        setSiblingCount(2);
      } else if (width < 1280) {
        setSiblingCount(3);
      } else {
        setSiblingCount(4);
      }
    };
    updateSiblings();
    window.addEventListener('resize', updateSiblings);
    return () => window.removeEventListener('resize', updateSiblings);
  }, []);

  const pageNumbers = getPageNumbers(page, totalPages, siblingCount);

  return (
    <div className="flex items-center justify-between px-6 py-4 border-t border-[#2a2d3a]">
      {/* Left — rows per page */}
      <div className="flex items-center gap-3">
        <span className="text-xs text-gray-400 hidden sm:inline">Rows per page:</span>
        <Dropdown
          options={PAGE_SIZE_OPTIONS}
          value={String(pageSize)}
          onChange={(val) => onPageSizeChange(Number(val))}
        />
      </div>

      {/* Center — showing info */}
      <span className="text-xs text-gray-400 hidden md:inline">
        {start}–{end} of {total}
      </span>

      {/* Right — page navigation */}
      <div className="flex items-center gap-0.5">
        <button
          onClick={() => onPageChange(page - 1)}
          disabled={page === 0}
          className="w-8 h-8 flex items-center justify-center rounded-full text-gray-400 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {pageNumbers.map((p, idx) =>
          p === 'ellipsis' ? (
            <span key={`ellipsis-${idx}`} className="w-8 h-8 flex items-center justify-center text-xs text-gray-500 select-none">
              …
            </span>
          ) : (
            <button
              key={p}
              onClick={() => onPageChange(p)}
              className={`w-8 h-8 flex items-center justify-center rounded-full text-xs font-medium cursor-pointer transition-all duration-200 ${
                p === page
                  ? 'bg-indigo-600 text-white'
                  : 'text-gray-400 hover:text-white hover:bg-white/10'
              }`}
            >
              {p + 1}
            </button>
          )
        )}

        <button
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages - 1}
          className="w-8 h-8 flex items-center justify-center rounded-full text-gray-400 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
