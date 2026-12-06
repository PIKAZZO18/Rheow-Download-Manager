import React, { useMemo, useState, useRef } from 'react';
import {
  Globe,
  Search,
  Square,
  Download,
  Check,
  AlertCircle,
  Loader2,
  ClipboardPaste,
  ExternalLink,
  ListPlus,
  Link2,
} from 'lucide-react';
import type { GrabbedSiteItem, SiteGrabberProgress } from '../types/download';
import { formatBytes } from '../utils/format';
import { FileTypeBadge } from './ui/FileTypeBadge';
import { StatusBadge } from './ui/StatusBadge';

interface SiteGrabberViewProps {
  items: GrabbedSiteItem[];
  selectedIds: Set<string>;
  progress: SiteGrabberProgress;
  onStartScan: (url: string, maxDepth: number, filter: string) => Promise<void>;
  onStopScan: () => Promise<void>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: (visibleIds: string[]) => void;
  onDownloadItem: (item: GrabbedSiteItem) => Promise<void>;
  onDownloadSelected?: () => Promise<void>;
  onQueueSelected?: () => Promise<void>;
  urlInputRef?: React.RefObject<HTMLInputElement | null>;
}

const FILTER_CHIPS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All Assets' },
  { id: 'Compressed', label: 'Archives .zip/.7z' },
  { id: 'Programs', label: 'Installers .exe/.msi' },
  { id: 'Video', label: 'Media .mp4' },
  { id: 'Documents', label: 'Docs .pdf' },
];

function extractPath(url: string): string {
  try {
    const u = new URL(url);
    return u.pathname;
  } catch {
    return url;
  }
}

/**
 * `SiteGrabberView` matching FigCraft `04A`/`04B`/`04C` (`Fix_R04_SiteGrabber.png`):
 * - Unified top card: URL bar with inline paste + `Depth: N levels v` + `Scan Site`/`Re-scan`,
 *   paired with `Filter types:` pill row directly underneath.
 * - Results bar (`Scan Complete · N files found · M selected`) + `[Add Selected to Queue]` + `[Download Selected]`.
 * - Flat dark asset table with FileTypeBadge, Category, Type, Size, Match badge, and inline actions.
 */
export const SiteGrabberView: React.FC<SiteGrabberViewProps> = ({
  items,
  selectedIds,
  progress,
  onStartScan,
  onStopScan,
  onToggleSelect,
  onToggleSelectAll,
  onDownloadItem,
  onDownloadSelected,
  onQueueSelected,
  urlInputRef,
}) => {
  const localInputRef = useRef<HTMLInputElement>(null);
  const inputRef = urlInputRef ?? localInputRef;
  const [targetUrl, setTargetUrl] = useState('');
  const [maxDepth, setMaxDepth] = useState<number>(2);
  const [activeFilters, setActiveFilters] = useState<string[]>(['all']);
  const [inputError, setInputError] = useState<string | null>(null);

  const toggleFilter = (id: string) => {
    if (id === 'all') {
      setActiveFilters(['all']);
      return;
    }
    setActiveFilters((prev) => {
      const withoutAll = prev.filter((f) => f !== 'all');
      const next = withoutAll.includes(id)
        ? withoutAll.filter((f) => f !== id)
        : [...withoutAll, id];
      return next.length === 0 ? ['all'] : next;
    });
  };

  const visibleItems = useMemo(() => {
    if (activeFilters.includes('all')) return items;
    return items.filter((item) => activeFilters.includes(item.category));
  }, [items, activeFilters]);

  const selectedVisible = useMemo(
    () => visibleItems.filter((item) => selectedIds.has(item.id)),
    [visibleItems, selectedIds]
  );

  const selectedTotalBytes = useMemo(
    () => selectedVisible.reduce((acc, item) => acc + (item.size || 0), 0),
    [selectedVisible]
  );

  const allVisibleSelected =
    visibleItems.length > 0 && visibleItems.every((item) => selectedIds.has(item.id));

  const handleScan = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = targetUrl.trim();
    if (!cleaned) {
      setInputError('Enter a valid website URL to scan.');
      return;
    }
    const normalized = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
    try {
      new URL(normalized);
    } catch {
      setInputError('Enter a valid http:// or https:// URL.');
      return;
    }
    setInputError(null);
    await onStartScan(normalized, maxDepth, 'all');
  };

  const handlePaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip && clip.trim()) {
        setTargetUrl(clip.trim());
        setInputError(null);
      }
    } catch {
      inputRef.current?.focus();
    }
  };

  const handleDownloadSelected = async () => {
    if (onDownloadSelected) {
      await onDownloadSelected();
      return;
    }
    for (const item of selectedVisible) {
      await onDownloadItem(item);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-4 overflow-hidden select-none">
      {/* Top URL & Filter Card (`04A`/`04C`) */}
      <form onSubmit={handleScan} className="rheow-card p-3.5 flex flex-col gap-3 shrink-0">
        <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
          <div className="flex-1 min-w-[240px] h-9 rounded-[8px] bg-[#141416] border border-[#34343D] focus-within:border-[#3B82F6] px-3 flex items-center gap-2 transition-colors">
            <Globe size={14} className="text-[#8B8B94] shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={targetUrl}
              onChange={(e) => {
                setTargetUrl(e.target.value);
                if (inputError) setInputError(null);
              }}
              placeholder="https://releases.ubuntu.com/24.04/"
              className="flex-1 bg-transparent font-mono text-[12.5px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none min-w-0"
            />
            <button
              type="button"
              onClick={handlePaste}
              title="Paste from clipboard"
              aria-label="Paste URL from clipboard"
              className="text-[#8B8B94] hover:text-[#F4F4F5] p-1 rounded transition-colors shrink-0"
            >
              <ClipboardPaste size={13} />
            </button>
          </div>

          <select
            aria-label="Scan depth"
            value={maxDepth}
            onChange={(e) => setMaxDepth(Number(e.target.value))}
            disabled={progress.running}
            className="h-9 px-3 rounded-[8px] bg-[#141416] border border-[#34343D] hover:border-[#52525B] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#3B82F6] shrink-0"
          >
            <option value={1} className="bg-[#1F1F24]">Depth: 1 level</option>
            <option value={2} className="bg-[#1F1F24]">Depth: 2 levels</option>
            <option value={3} className="bg-[#1F1F24]">Depth: 3 levels</option>
          </select>

          {progress.running ? (
            <button
              type="button"
              onClick={() => void onStopScan()}
              className="rheow-btn-danger-soft h-9 px-4 text-[12px] font-medium flex items-center gap-1.5 shrink-0"
            >
              <Square size={12} />
              <span>Stop Scan</span>
            </button>
          ) : (
            <button
              type="submit"
              className={`${
                items.length > 0 ? 'rheow-btn-secondary' : 'rheow-btn-primary'
              } h-9 px-4 text-[12px] font-medium flex items-center gap-1.5 shrink-0`}
            >
              <Search size={13} />
              <span>{items.length > 0 ? 'Re-scan' : 'Scan Site'}</span>
            </button>
          )}
        </div>

        {inputError && (
          <div className="flex items-center gap-1.5 text-[12px] text-[#F87171]">
            <AlertCircle size={13} />
            <span>{inputError}</span>
          </div>
        )}

        {/* Filter Types Pill Row */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11.5px] text-[#8B8B94] mr-0.5">Filter types:</span>
          {FILTER_CHIPS.map((chip) => {
            const active = activeFilters.includes(chip.id);
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => toggleFilter(chip.id)}
                className={`h-6 px-2.5 rounded-full border text-[11.5px] font-medium transition-colors ${
                  active
                    ? 'bg-[#172554]/70 border-[#3B82F6] text-[#93C5FD]'
                    : 'bg-[#141416] border-[#242429] text-[#A1A1AA] hover:border-[#34343D] hover:text-[#F4F4F5]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </form>

      {/* Status / Results Action Bar (`04B`/`04C`) */}
      {(progress.running || items.length > 0 || progress.error) && (
        <div className="rheow-card px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {progress.running ? (
              <span className="inline-flex items-center gap-1.5 h-6 px-2 rounded-[6px] bg-[#00185F] border border-[#3B82F6] text-[#60A5FA] text-[11.5px] font-medium">
                <Loader2 size={11} className="animate-spin" />
                <span>Scanning...</span>
              </span>
            ) : progress.error ? (
              <StatusBadge status="error" label="Scan Error" />
            ) : (
              <StatusBadge status="completed" label="Scan Complete" />
            )}

            <span className="font-mono text-[12px] text-[#A1A1AA] truncate">
              {progress.error ? (
                <span className="text-[#F87171]">{progress.error}</span>
              ) : progress.running ? (
                `${progress.pagesScanned} pages · ${items.length} files found`
              ) : (
                `${visibleItems.length} files found · ${selectedVisible.length} selected${
                  selectedTotalBytes > 0 ? ` (${formatBytes(selectedTotalBytes)})` : ''
                }`
              )}
            </span>
          </div>

          {items.length > 0 && (
            <div className="flex items-center gap-2 shrink-0">
              {onQueueSelected && (
                <button
                  type="button"
                  disabled={selectedVisible.length === 0}
                  onClick={() => void onQueueSelected()}
                  className="rheow-btn-ghost h-8 px-3 text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-40"
                >
                  <ListPlus size={13} />
                  <span>Add Selected to Queue ({selectedVisible.length})</span>
                </button>
              )}
              <button
                type="button"
                disabled={selectedVisible.length === 0}
                onClick={() => void handleDownloadSelected()}
                className="rheow-btn-primary h-8 px-3.5 text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-40"
              >
                <Download size={13} />
                <span>Download Selected ({selectedVisible.length})</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Results Table or Empty Prompt (`04A`/`04C`) */}
      {visibleItems.length === 0 ? (
        <div className="flex-1 min-h-[240px] rounded-[12px] bg-[#18181B]/60 border border-[#242429] flex flex-col items-center justify-center text-center px-6 py-12">
          <div className="w-10 h-10 rounded-[10px] bg-[#1F1F24] border border-[#34343D] flex items-center justify-center text-[#60A5FA] mb-3.5">
            {progress.running ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <Globe size={18} strokeWidth={1.7} />
            )}
          </div>
          <p className="text-[14px] font-semibold text-[#F4F4F5]">
            {progress.running
              ? 'Crawling webpage for downloadable files...'
              : items.length > 0
              ? 'No files match the selected filters'
              : 'Crawl a directory or webpage for files'}
          </p>
          <p className="text-[12.5px] text-[#8B8B94] mt-1 max-w-[380px]">
            {progress.running
              ? progress.currentUrl || 'Inspecting same-host links and file headers...'
              : items.length > 0
              ? 'Select "All Assets" above to view every discovered link.'
              : 'Enter a webpage URL above and press Scan Site to list downloadable assets'}
          </p>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="h-[42px] px-3 border-b border-[#1E1E22] grid grid-cols-[minmax(220px,2.4fr)_90px_115px_86px_94px_68px] items-center gap-2 text-[12px] font-medium text-[#8B8B94] shrink-0">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onToggleSelectAll(visibleItems.map((i) => i.id))}
                aria-label="Select all scanned assets"
                className={`w-4 h-4 rounded-[4px] border flex items-center justify-center ${
                  allVisibleSelected
                    ? 'bg-[#2563EB] border-[#3B82F6] text-white'
                    : 'border-[#52525B] hover:border-[#71717A]'
                }`}
              >
                {allVisibleSelected && <Check size={11} strokeWidth={2.6} />}
              </button>
              <span>Asset & URL</span>
            </div>
            <span>Category</span>
            <span>Type</span>
            <span>Size</span>
            <span>Match</span>
            <span className="text-right pr-1">Actions</span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
            {visibleItems.map((item) => {
              const checked = selectedIds.has(item.id);
              return (
                <div
                  key={item.id}
                  onClick={() => onToggleSelect(item.id)}
                  className={`h-[56px] px-3 border-b border-[#1E1E22] grid grid-cols-[minmax(220px,2.4fr)_90px_115px_86px_94px_68px] items-center gap-2 cursor-pointer transition-colors ${
                    checked ? 'bg-[#1F1F24]/75' : 'hover:bg-[#18181B]/75'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleSelect(item.id);
                      }}
                      className={`w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 ${
                        checked
                          ? 'bg-[#2563EB] border-[#3B82F6] text-white'
                          : 'border-[#52525B] hover:border-[#71717A]'
                      }`}
                    >
                      {checked && <Check size={11} strokeWidth={2.6} />}
                    </button>
                    <FileTypeBadge category={item.category} size="row" />
                    <div className="flex flex-col min-w-0 leading-tight gap-0.5">
                      <span className="text-[13px] font-medium text-[#F4F4F5] truncate">
                        {item.filename}
                      </span>
                      <span className="flex items-center gap-1 font-mono text-[11px] text-[#8B8B94] truncate">
                        <Link2 size={10} className="shrink-0 opacity-75" />
                        <span className="truncate">{extractPath(item.url)}</span>
                      </span>
                    </div>
                  </div>

                  <span className="text-[12.5px] text-[#A1A1AA] truncate">{item.category}</span>

                  <span className="font-mono text-[11.5px] text-[#8B8B94] truncate">
                    {item.mimeType || 'file'}
                  </span>

                  <span className="font-mono text-[12px] text-[#F4F4F5] truncate">
                    {item.size ? formatBytes(item.size) : '—'}
                  </span>

                  <div>
                    <StatusBadge
                      status={checked ? 'downloading' : 'queued'}
                      label={checked ? 'Selected' : 'Available'}
                    />
                  </div>

                  <div
                    className="flex items-center justify-end gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => void onDownloadItem(item)}
                      title="Download now"
                      className="w-[26px] h-[26px] rounded-[6px] flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272D]"
                    >
                      <Download size={13} />
                    </button>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      title="Open URL"
                      className="w-[26px] h-[26px] rounded-[6px] flex items-center justify-center text-[#8B8B94] hover:text-[#F4F4F5] hover:bg-[#27272D]"
                    >
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
