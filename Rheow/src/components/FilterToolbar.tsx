import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Search,
  X,
  ArrowUpDown,
  Check,
  Pause,
  Play,
  Trash2,
  FolderInput,
  Minus,
} from 'lucide-react';
import { APPLE_SNAPPY, POPOVER_VARIANTS } from '../utils/motion';
import type { QueueRecord } from '../types/settings';

export type ToolbarSortField = 'createdAt' | 'name' | 'size' | 'speed' | 'timeLeft' | 'status';
export type ToolbarSortDirection = 'asc' | 'desc';

interface FilterToolbarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sortField: ToolbarSortField | null;
  sortDirection: ToolbarSortDirection;
  onSortChange: (field: ToolbarSortField | null, direction: ToolbarSortDirection) => void;
  selectionCount: number;
  allSelected: boolean;
  someSelected: boolean;
  onToggleSelectAll: () => void;
  onClearSelection: () => void;
  bulkActions: {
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
  { id: 'createdAt', label: 'Date Added' },
  { id: 'name', label: 'Name' },
  { id: 'size', label: 'Size' },
  { id: 'speed', label: 'Speed' },
  { id: 'timeLeft', label: 'Time Left' },
  { id: 'status', label: 'Status' },
];

export const FilterToolbar: React.FC<FilterToolbarProps> = ({
  searchQuery,
  onSearchChange,
  sortField,
  sortDirection,
  onSortChange,
  selectionCount,
  allSelected,
  someSelected,
  onToggleSelectAll,
  onClearSelection,
  bulkActions,
  queues = [],
}) => {
  const [sortOpen, setSortOpen] = useState(false);
  const [queueMenuOpen, setQueueMenuOpen] = useState(false);
  const sortRef = useRef<HTMLDivElement>(null);
  const queueMenuRef = useRef<HTMLDivElement>(null);
  const hasSelection = selectionCount > 0;

  useEffect(() => {
    if (!sortOpen && !queueMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setSortOpen(false);
      }
      if (queueMenuRef.current && !queueMenuRef.current.contains(e.target as Node)) {
        setQueueMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSortOpen(false);
        setQueueMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [sortOpen, queueMenuOpen]);

  const activeSortLabel =
    SORT_OPTIONS.find((o) => o.id === (sortField ?? 'createdAt'))?.label ?? 'Date Added';

  return (
    <div className="shrink-0 select-none">
      <AnimatePresence mode="wait" initial={false}>
        {hasSelection ? (
          <motion.div
            key="bulk-bar"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={APPLE_SNAPPY}
            className="h-10 px-3 rounded-xl bg-[#141416] border border-[#2563EB]/45 flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                role="checkbox"
                aria-checked={!allSelected && someSelected ? 'mixed' : allSelected}
                aria-label="Select all visible downloads"
                onClick={onToggleSelectAll}
                className="w-4 h-4 rounded-[4px] bg-[#2563EB] border border-[#2563EB] text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                {!allSelected && someSelected ? (
                  <Minus className="w-3 h-3 stroke-[3]" />
                ) : (
                  <Check className="w-3 h-3 stroke-[2.5]" />
                )}
              </button>
              <span className="px-2 py-0.5 rounded-full bg-[#2563EB]/15 border border-[#2563EB]/30 text-[#60A5FA] text-xs font-semibold tabular-nums">
                {selectionCount} selected
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={!bulkActions.canResume}
                onClick={bulkActions.resume}
                className="h-7 px-2.5 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#F4F4F5] flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer active:scale-95 transition-all"
              >
                <Play className="w-3 h-3 fill-current text-[#60A5FA]" />
                <span>Resume</span>
              </button>

              <button
                type="button"
                disabled={!bulkActions.canPause}
                onClick={bulkActions.pause}
                className="h-7 px-2.5 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#F4F4F5] flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer active:scale-95 transition-all"
              >
                <Pause className="w-3 h-3 stroke-[2.2]" />
                <span>Pause</span>
              </button>

              {queues.length > 1 && bulkActions.moveToQueue && (
                <div className="relative" ref={queueMenuRef}>
                  <button
                    type="button"
                    aria-expanded={queueMenuOpen}
                    onClick={() => setQueueMenuOpen((p) => !p)}
                    className="h-7 px-2.5 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#F4F4F5] flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                  >
                    <FolderInput className="w-3.5 h-3.5 stroke-[2]" />
                    <span>Move to Queue</span>
                  </button>

                  <AnimatePresence>
                    {queueMenuOpen && (
                      <motion.div
                        variants={POPOVER_VARIANTS}
                        initial="initial"
                        animate="animate"
                        exit="exit"
                        transition={APPLE_SNAPPY}
                        className="absolute right-0 top-full mt-1.5 w-44 p-1 rounded-xl bg-[#18181B] border border-[#3F3F46] shadow-2xl z-40"
                      >
                        {queues.map((q) => (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => {
                              bulkActions.moveToQueue?.(q.id);
                              setQueueMenuOpen(false);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium text-[#F4F4F5] hover:bg-[#27272D] flex items-center justify-between cursor-pointer"
                          >
                            <span className="truncate">{q.name}</span>
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              <button
                type="button"
                disabled={!bulkActions.canDelete}
                onClick={bulkActions.delete}
                className="h-7 px-2.5 rounded-lg bg-[#EF4444]/15 hover:bg-[#EF4444]/25 border border-[#EF4444]/30 text-xs font-medium text-[#F87171] flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer active:scale-95 transition-all"
              >
                <Trash2 className="w-3 h-3 stroke-[2.2]" />
                <span>Delete</span>
              </button>

              <button
                type="button"
                onClick={onClearSelection}
                title="Clear selection (Esc)"
                aria-label="Clear selection"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24] cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5 stroke-[2]" />
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="search-sort-bar"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={APPLE_SNAPPY}
            className="flex items-center justify-between gap-3 h-10"
          >
            {/* Search Input */}
            <div className="w-full sm:w-[260px] md:w-[320px] h-9 bg-[#141416] border border-[#3F3F46] hover:border-[#52525B] focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/25 rounded-lg px-3 flex items-center gap-2 transition-all">
              <Search className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search files, URLs, domains..."
                aria-label="Search downloads"
                className="w-full text-xs text-[#F4F4F5] placeholder-[#71717A] bg-transparent focus:outline-none select-text"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="text-[#71717A] hover:text-[#F4F4F5] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Sort Dropdown (button-revealing-button-group without ARIA menu) */}
            <div className="relative shrink-0" ref={sortRef}>
              <button
                type="button"
                aria-expanded={sortOpen}
                onClick={() => setSortOpen((prev) => !prev)}
                className="h-9 px-3 rounded-lg bg-[#141416] hover:bg-[#1F1F24] border border-[#27272A] hover:border-[#3F3F46] text-xs font-medium text-[#F4F4F5] flex items-center gap-2 cursor-pointer active:scale-95 transition-all"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-[#A1A1AA] stroke-[2]" />
                <span>Sort: {activeSortLabel}</span>
              </button>

              <AnimatePresence>
                {sortOpen && (
                  <motion.div
                    variants={POPOVER_VARIANTS}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    transition={APPLE_SNAPPY}
                    className="absolute right-0 top-full mt-1.5 w-48 p-1 rounded-xl bg-[#18181B] border border-[#3F3F46] shadow-[0_14px_34px_rgba(0,0,0,0.6)] z-40"
                  >
                    {SORT_OPTIONS.map((opt) => {
                      const active = (sortField ?? 'createdAt') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            if (opt.id === 'createdAt') {
                              onSortChange(null, 'desc');
                            } else if (sortField === opt.id) {
                              onSortChange(opt.id, sortDirection === 'asc' ? 'desc' : 'asc');
                            } else {
                              onSortChange(
                                opt.id,
                                opt.id === 'size' || opt.id === 'speed' ? 'desc' : 'asc'
                              );
                            }
                            setSortOpen(false);
                          }}
                          className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium flex items-center justify-between cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#1F1F24] text-[#F4F4F5]'
                              : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272D]/60'
                          }`}
                        >
                          <span>{opt.label}</span>
                          {active && (
                            <span className="text-[10px] font-mono text-[#60A5FA] uppercase">
                              {sortField ? sortDirection : 'desc'}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
