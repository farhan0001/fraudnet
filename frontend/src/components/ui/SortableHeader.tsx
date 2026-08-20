'use client';

import { ArrowUp, ArrowDown, ArrowUpDown } from 'lucide-react';

interface SortableHeaderProps {
  label: string;
  field: string;
  currentSort: string;
  currentOrder: string;
  onSort: (field: string, order: string) => void;
}

export function SortableHeader({ label, field, currentSort, currentOrder, onSort }: SortableHeaderProps) {
  const isActive = currentSort === field;

  const handleClick = () => {
    if (!isActive) {
      onSort(field, 'asc');
    } else if (currentOrder === 'asc') {
      onSort(field, 'desc');
    } else {
      onSort(field, 'asc');
    }
  };

  return (
    <th
      className="text-left text-xs font-medium text-gray-400 px-6 py-3 cursor-pointer hover:text-white select-none transition-colors"
      onClick={handleClick}
    >
      <div className="flex items-center gap-1">
        <span>{label}</span>
        {isActive ? (
          currentOrder === 'asc' ? (
            <ArrowUp className="w-3 h-3 text-indigo-400" />
          ) : (
            <ArrowDown className="w-3 h-3 text-indigo-400" />
          )
        ) : (
          <ArrowUpDown className="w-3 h-3 text-gray-600" />
        )}
      </div>
    </th>
  );
}
