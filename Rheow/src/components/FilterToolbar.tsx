import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Search, X, ArrowUpDown, ChevronDown, Check } from 'lucide-react';
import { springSnappy, POPOVER_VARIANTS } from '../utils/motion';
import type { QueueRecord } from '../types/settings';

export type ToolbarSortField = 'createdAt' | 'name' | 'size' | 'speed' | 'timeLeft' | 'status';
export type ToolbarSortDirection = 'asc' | 'desc';

interface FilterToolbarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sortField: ToolbarSortField | null;
  sortDirection: ToolbarSortDirection;
  onSortChange: (field: ToolbarSortField | null, direction: ToolbarSortDirection) => void;
  selectionCount?: number;
  allSelected?: boolean;
  someSelected?: boolean;
  onToggleSelectAll?: () => void;
  onClearSelection?: () => void;
  bulkActions?: {
    pause: () => void;
    resume: () => void;
    delete: () => void;
    moveToQueue?: (queueId: string) => void;
    canPause: boolean;
    canResume: boolean;
    canDelete: boolean;
  };
  queues?: QueueRecord[];
}

const SORT_OPTIONS: Array<{ id: ToolbarSortField; label: string }> = [
  { id: 'speed', label: 'Speed' },
  { id: 'createdAt', label: 'Date Added' },
  { id: 'name', label: 'Name' },
  { id: 'size', label: 'Size' },
  { id: 'timeLeft', label: 'ETA' },
  { id: 'status', label: 'Status' },
];

/**
 * `Rheow / Toolbar` matching FigCraft Page 11 (`11_Sec3_Header_Hero_Table.png`):
 * - Streamlined 40px workspace bar: 290x32px Search Bar (`#18181B`, `#71717A` border)
 *   on the left, `Sort: <Label>` button (`#18181B`, `#52525B` border) on the right.
 * - Bulk multi-select actions live inside the DownloadTable header (`01A`).
 */
export const FilterToolbar: React.FC<FilterToolbarProps> = ({
  searchQuery,
  onSearchChange,
  sortField,
  sortDirection,
  onSortChange,
}) => {
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sortOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setSortOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [sortOpen]);

  const activeOption =
    SORT_OPTIONS.find((opt) => opt.id === sortField) || SORT_OPTIONS[1];

  return (
    <div className="h-10 py-1 flex items-center justify-between gap-3 shrink-0 select-none">
      {/* Search Bar (290x32px) */}
      <div className="relative w-[290px] max-w-full h-8 bg-[#18181B] border border-[#71717A] focus-within:border-[#3B82F6] rounded-[8px] px-2.5 flex items-center gap-2 transition-colors">
        <Search size={14} strokeWidth={1.7} className="text-[#8B8B94] shrink-0" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search files, domains..."
          className="w-full bg-transparent text-[13px] text-[#F4F4F5] placeholder:text-[#8B8B94] focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Clear search"
            className="text-[#8B8B94] hover:text-[#F4F4F5] p-0.5 rounded transition-colors shrink-0"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {/* Sort Dropdown Trigger */}
      <div className="relative shrink-0" ref={sortRef}>
        <button
          type="button"
          onClick={() => setSortOpen((v) => !v)}
          className="h-8 pl-[11px] pr-[11px] bg-[#18181B] hover:bg-[#1F1F24] border border-[#52525B] hover:border-[#71717A] rounded-[8px] flex items-center gap-1.5 text-[13px] font-medium text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors whitespace-nowrap"
        >
          <ArrowUpDown size={13} strokeWidth={1.7} className="text-[#A1A1AA]" />
          <span>Sort: {activeOption.label}</span>
          <ChevronDown
            size={12}
            strokeWidth={1.7}
            className={`text-[#8B8B94] transition-transform duration-150 ${sortOpen ? 'rotate-180' : ''}`}
          />
        </button>

        <AnimatePresence>
          {sortOpen && (
            <motion.div
              variants={POPOVER_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={springSnappy}
              style={{ transformOrigin: 'top right' }}
              className="absolute right-0 top-9 w-[176px] rounded-[10px] bg-[#1F1F24]/96 backdrop-blur-xl border border-[#52525B] p-1.5 shadow-2xl z-40"
            >
              {SORT_OPTIONS.map((opt) => {
                const isSelected = (sortField ?? 'createdAt') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      if (isSelected) {
                        onSortChange(opt.id, sortDirection === 'asc' ? 'desc' : 'asc');
                      } else {
                        onSortChange(opt.id, opt.id === 'name' ? 'asc' : 'desc');
                      }
                      setSortOpen(false);
                    }}
                    className={`w-full h-8 px-2.5 rounded-[6px] text-[12.5px] flex items-center justify-between transition-colors ${
                      isSelected
                        ? 'bg-[#27272D] text-[#F4F4F5] font-medium'
                        : 'text-[#A1A1AA] hover:bg-[#27272D]/70 hover:text-[#F4F4F5]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {isSelected && (
                      <span className="flex items-center gap-1 font-mono text-[10.5px] text-[#60A5FA]">
                        {sortDirection === 'asc' ? 'ASC' : 'DESC'}
                        <Check size={12} />
                      </span>
                    )}
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
