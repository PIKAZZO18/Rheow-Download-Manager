import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Search, X, ArrowUpDown, ChevronDown, Check } from 'lucide-react';
import { POPOVER_VARIANTS, resolveMotionTransition, springSnappy } from '../utils/motion';
import type { QueueRecord, SortDirection, SortField } from '../types/settings';

export type ToolbarSortField = SortField;
export type ToolbarSortDirection = SortDirection;

export interface FilterToolbarProps {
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
 * `Rheow / Toolbar` matching FigCraft Page 10 & 11 (`22654`, `01E`):
 * - Streamlined 40px workspace bar: 290x32px Search Bar (`bg-bg-card`, `border-border-input`,
 *   blue focus ring `border-accent-primary` when active/populated like `01E`) on the left,
 *   `Sort: <Label>` button (`bg-bg-card`, `border-border-control`) on the right.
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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSortOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [sortOpen]);

  const activeOption =
    SORT_OPTIONS.find((opt) => opt.id === sortField) || SORT_OPTIONS[0];
  const hasQuery = searchQuery.length > 0;

  return (
    <div className="h-10 py-1 flex items-center justify-between gap-3 shrink-0 select-none">
      {/* Search Bar (290x32px) */}
      <div
        className={`relative w-[290px] max-w-full h-8 bg-bg-card border rounded-md px-2.5 flex items-center gap-2 transition-colors ${
          hasQuery
            ? 'border-accent-primary'
            : 'border-border-input focus-within:border-accent-primary'
        }`}
      >
        <Search
          size={14}
          strokeWidth={1.7}
          aria-hidden="true"
          className={hasQuery ? 'text-accent-text shrink-0' : 'text-text-muted shrink-0'}
        />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search files, domains..."
          aria-label="Search files, domains"
          className="w-full bg-transparent text-[13px] text-text-primary placeholder:text-text-muted focus:outline-none select-text"
        />
        {hasQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Clear search"
            className="text-text-muted hover:text-text-primary p-0.5 rounded-xs transition-colors shrink-0"
          >
            <X size={13} aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Sort Dropdown Trigger */}
      <div className="relative shrink-0" ref={sortRef}>
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={sortOpen}
          onClick={() => setSortOpen((v) => !v)}
          className="h-8 pl-[11px] pr-[13px] bg-bg-card hover:bg-bg-popover border border-border-control hover:border-border-input rounded-md flex items-center gap-1.5 text-[13px] font-medium text-text-secondary hover:text-text-primary transition-colors whitespace-nowrap"
        >
          <ArrowUpDown size={13} strokeWidth={1.7} className="text-text-secondary" aria-hidden="true" />
          <span>Sort: {activeOption.label}</span>
          <ChevronDown
            size={12}
            strokeWidth={1.7}
            aria-hidden="true"
            className={`text-text-muted transition-transform duration-150 ${sortOpen ? 'rotate-180' : ''}`}
          />
        </button>

        <AnimatePresence>
          {sortOpen && (
            <motion.div
              role="menu"
              aria-label="Sort downloads"
              variants={POPOVER_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={resolveMotionTransition(springSnappy)}
              style={{ transformOrigin: 'top right' }}
              className="rheow-popover-glass absolute right-0 top-9 w-[176px] rounded-lg p-[6px] flex flex-col gap-[2px] z-40"
            >
              {SORT_OPTIONS.map((opt) => {
                const isSelected = (sortField ?? 'speed') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    onClick={() => {
                      if (isSelected) {
                        onSortChange(opt.id, sortDirection === 'asc' ? 'desc' : 'asc');
                      } else {
                        onSortChange(opt.id, opt.id === 'name' ? 'asc' : 'desc');
                      }
                      setSortOpen(false);
                    }}
                    className={`w-full h-[30px] px-2.5 rounded-sm text-[12px] flex items-center justify-between transition-colors ${
                      isSelected
                        ? 'bg-bg-hover text-text-primary font-medium'
                        : 'text-text-primary font-normal hover:bg-bg-hover/70'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {isSelected && (
                      <span className="flex items-center gap-1 font-mono text-[10.5px] text-accent-text">
                        {sortDirection === 'asc' ? 'ASC' : 'DESC'}
                        <Check size={12} aria-hidden="true" />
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
