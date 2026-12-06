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
  Tag,
  FileText,
  HardDrive,
  CircleDot,
} from 'lucide-react';
import type { GrabbedSiteItem, SiteGrabberProgress } from '../types/download';
import { formatBytes } from '../utils/format';
import { FileTypeBadge } from './ui/FileTypeBadge';
import { StatusBadge } from './ui/StatusBadge';
import { Select } from './ui/Select';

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
 * `SiteGrabberView` matching FigCraft `04A`/`04B`/`04C` (`29361`):
 * - `GrabberQueryCard`: `p-[14px]`, `h-[34px]` URL bar / Depth select / Scan button, `Filter types:` pills.
 * - `SelectionBar`: `bg-[#1F1F24] border-[#34343D] rounded-[12px] min-h-[52px] px-[14px]`.
 * - Table header (`h-[45px]`) with `13px #8B8B94` column icons (`Tag`, `FileText`, `HardDrive`, `CircleDot`) and `h-[57px]` rows.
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
      {/* Top URL & Filter Card (`29361` GrabberQueryCard) */}
      <form onSubmit={handleScan} className="rheow-card p-[14px] flex flex-col gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
          <div className="flex-1 min-w-[240px] h-[34px] rounded-[8px] bg-[#141416] border border-[#71717A] focus-within:border-[#3B82F6] px-3 flex items-center gap-2 transition-colors">
            <Globe size={13} className="text-[#60A5FA] shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={targetUrl}
              onChange={(e) => {
                setTargetUrl(e.target.value);
                if (inputError) setInputError(null);
              }}
              placeholder="https://releases.ubuntu.com/24.04/"
              className="flex-1 bg-transparent font-mono text-[12px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none min-w-0"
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

          <Select
            ariaLabel="Scan depth"
            value={maxDepth}
            disabled={progress.running}
            onChange={(val) => setMaxDepth(val)}
            options={[
              { value: 1, label: 'Depth: 1 level' },
              { value: 2, label: 'Depth: 2 levels' },
              { value: 3, label: 'Depth: 3 levels' },
            ]}
            className="h-[34px] min-w-[138px]"
            align="right"
          />

          {progress.running ? (
            <button
              type="button"
              onClick={() => void onStopScan()}
              className="rheow-btn-danger-soft h-[34px] pl-[13px] pr-[15px] text-[12px] font-medium flex items-center gap-1.5 shrink-0"
            >
              <Square size={12} />
              <span>Stop Scan</span>
            </button>
          ) : (
            <button
              type="submit"
              className={`${
                items.length > 0 ? 'rheow-btn-secondary' : 'rheow-btn-primary'
              } h-[34px] pl-[13px] pr-[15px] text-[12px] font-medium flex items-center gap-1.5 shrink-0`}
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
          <span className="text-[11px] font-medium text-[#8B8B94]">Filter types:</span>
          {FILTER_CHIPS.map((chip) => {
            const active = activeFilters.includes(chip.id);
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => toggleFilter(chip.id)}
                className={`h-6 px-2.5 rounded-full border text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-[#172554] border-[#3B82F6] text-[#93C5FD]'
                    : 'bg-[#141416] border-[#242429] text-[#8B8B94] hover:border-[#34343D] hover:text-[#F4F4F5]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </form>

      {/* SelectionBar (`29361`: bg=#1F1F24 bd=#34343D r=12 h=52 px=14) */}
      {(progress.running || items.length > 0 || progress.error) && (
        <div className="rounded-[12px] bg-[#1F1F24] border border-[#34343D] min-h-[52px] px-[14px] py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
          <div className="flex items-center gap-2.5 min-w-0">
            {progress.running ? (
              <span className="inline-flex items-center gap-1.5 h-6 px-2 rounded-[6px] bg-[#00185F] border border-[#3B82F6] text-[#60A5FA] text-[11px] font-medium">
                <Loader2 size={11} className="animate-spin" />
                <span>Scanning…</span>
              </span>
            ) : progress.error ? (
              <StatusBadge status="error" label="Scan Error" showDot />
            ) : (
              <StatusBadge status="completed" label="Scan Complete" showDot />
            )}

            <span className="font-mono text-[12px] text-[#F4F4F5] truncate">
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
            <div className="flex items-center gap-3 shrink-0">
              {onQueueSelected && (
                <button
                  type="button"
                  disabled={selectedVisible.length === 0}
                  onClick={() => void onQueueSelected()}
                  className="rheow-btn-secondary h-[30px] pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-40"
                >
                  <ListPlus size={13} />
                  <span>Add Selected to Queue ({selectedVisible.length})</span>
                </button>
              )}
              <button
                type="button"
                disabled={selectedVisible.length === 0}
                onClick={() => void handleDownloadSelected()}
                className="rheow-btn-primary h-[30px] pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-40"
              >
                <Download size={13} />
                <span>Download Selected ({selectedVisible.length})</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Results Table or Empty Prompt (`04A`/`04C` node 29361) */}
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
              ? 'Crawling webpage for downloadable files…'
              : items.length > 0
              ? 'No files match the selected filters'
              : 'Crawl a directory or webpage for files'}
          </p>
          <p className="text-[12.5px] text-[#8B8B94] mt-1 max-w-[380px]">
            {progress.running
              ? progress.currentUrl || 'Inspecting same-host links and file headers…'
              : items.length > 0
              ? 'Select "All Assets" above to view every discovered link.'
              : 'Enter a webpage URL above and press Scan Site to list downloadable assets'}
          </p>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="h-[45px] px-3 bg-[#141416] border-b border-[#1E1E22] grid grid-cols-[minmax(220px,2.4fr)_104px_128px_92px_106px_74px] items-center gap-2 text-[12px] font-medium text-[#8B8B94] shrink-0">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onToggleSelectAll(visibleItems.map((i) => i.id))}
                aria-label="Select all scanned assets"
                className={`w-4 h-4 rounded-[4px] border flex items-center justify-center ${
                  allVisibleSelected
                    ? 'bg-[#2563EB] border-[#3B82F6] text-white'
                    : 'bg-[#18181B] border-[#71717A] hover:border-[#A1A1AA]'
                }`}
              >
                {allVisibleSelected && <Check size={11} strokeWidth={2.6} />}
              </button>
              <span>Asset &amp; URL</span>
            </div>
            <span className="flex items-center gap-1.5 truncate">
              <Tag size={13} strokeWidth={1.7} className="shrink-0" />
              <span>Category</span>
            </span>
            <span className="flex items-center gap-1.5 truncate">
              <FileText size={13} strokeWidth={1.7} className="shrink-0" />
              <span>Type</span>
            </span>
            <span className="flex items-center gap-1.5 truncate">
              <HardDrive size={13} strokeWidth={1.7} className="shrink-0" />
              <span>Size</span>
            </span>
            <span className="flex items-center gap-1.5 truncate">
              <CircleDot size={13} strokeWidth={1.7} className="shrink-0" />
              <span>Match</span>
            </span>
            <span className="text-right pr-1">Actions</span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
            {visibleItems.map((item) => {
              const checked = selectedIds.has(item.id);
              return (
                <div
                  key={item.id}
                  onClick={() => onToggleSelect(item.id)}
                  className={`h-[57px] px-3 border-b border-[#1E1E22] grid grid-cols-[minmax(220px,2.4fr)_104px_128px_92px_106px_74px] items-center gap-2 cursor-pointer transition-colors ${
                    checked ? 'bg-[#1F1F24]' : 'hover:bg-[#18181B]/75'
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
                          : 'bg-[#18181B] border-[#71717A] hover:border-[#A1A1AA]'
                      }`}
                    >
                      {checked && <Check size={11} strokeWidth={2.6} />}
                    </button>
                    <FileTypeBadge category={item.category} size="row" />
                    <div className="flex flex-col min-w-0 leading-tight gap-0.5">
                      <span className="text-[13px] font-medium text-[#F4F4F5] truncate">
                        {item.filename}
                      </span>
                      <span className="flex items-center gap-1 text-[12px] text-[#8B8B94] truncate">
                        <Link2 size={11} className="shrink-0" />
                        <span className="truncate">{extractPath(item.url)}</span>
                      </span>
                    </div>
                  </div>

                  <span className="text-[13px] text-[#A1A1AA] truncate">{item.category}</span>

                  <span className="font-mono text-[12px] text-[#8B8B94] truncate">
                    {item.mimeType || 'file'}
                  </span>

                  <span className="font-mono text-[12px] text-[#A1A1AA] truncate">
                    {item.size ? formatBytes(item.size) : '—'}
                  </span>

                  <div>
                    <StatusBadge
                      status={checked ? 'downloading' : 'queued'}
                      label={checked ? 'Selected' : 'Available'}
                      showDot
                    />
                  </div>

                  <div
                    className="flex items-center justify-end gap-2"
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
                      <ExternalLink size={13} />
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
