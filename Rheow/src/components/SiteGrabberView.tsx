import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CircleDot,
  ClipboardPaste,
  Download,
  ExternalLink,
  FileText,
  Globe,
  HardDrive,
  Link2,
  ListPlus,
  Loader2,
  Radio,
  Search,
  Square,
  Tag,
} from 'lucide-react';
import { openBrowserUrl, readClipboardText } from '../lib/native-bridge';
import type { GrabbedSiteItem, SiteGrabberProgress } from '../types/download';
import { formatBytes } from '../utils/format';
import { Button } from './ui/Button';
import { Checkbox } from './ui/Checkbox';
import { FileTypeBadge } from './ui/FileTypeBadge';
import { Select } from './ui/Select';
import { StatusBadge } from './ui/StatusBadge';

export interface SiteGrabberViewProps {
  items: GrabbedSiteItem[];
  selectedIds: Set<string>;
  progress: SiteGrabberProgress;
  onStartScan: (url: string, maxDepth: number, filter: string) => Promise<void>;
  onStopScan: () => Promise<void>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: (visibleIds: string[]) => void;
  onDownloadItem: (item: GrabbedSiteItem) => Promise<void>;
  onDownloadSelected?: (items: GrabbedSiteItem[]) => Promise<void> | void;
  onQueueSelected?: (items: GrabbedSiteItem[]) => Promise<void> | void;
  urlInputRef?: React.RefObject<HTMLInputElement | null>;
  /** Incremented by parent ("New Grab") to clear the URL input and focus it. */
  resetSignal?: number;
  /** Optional mock-fixture initial values (`04A`/`04B`/`04C`). */
  initialUrl?: string;
  initialMaxDepth?: number;
  initialFilters?: string[];
  progressPercent?: number;
}

const FILTER_CHIPS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All Assets' },
  { id: 'Compressed', label: 'Archives .zip/.7z' },
  { id: 'Programs', label: 'Installers .exe/.msi' },
  { id: 'Video', label: 'Media .mp4' },
  { id: 'Documents', label: 'Docs .pdf' },
];

const DEPTH_OPTIONS = [
  { value: 1, label: 'Depth: 1 level' },
  { value: 2, label: 'Depth: 2 levels' },
  { value: 3, label: 'Depth: 3 levels' },
];

function extractPath(url: string): string {
  try {
    const u = new URL(url);
    return u.pathname;
  } catch {
    return url;
  }
}

function formatScanningTarget(url: string): string {
  const cleaned = url.replace(/^https?:\/\//i, '');
  return cleaned || 'target site';
}

function formatGrabberSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  const kb = 1024;
  const mb = kb * 1024;
  const gb = mb * 1024;
  if (bytes >= gb) return `${(bytes / gb).toFixed(2)} GB`;
  if (bytes >= mb) {
    const val = bytes / mb;
    if (val >= 100) return `${Math.round(val)} MB`;
    if (val >= 10) return `${val.toFixed(1)} MB`;
    return `${val.toFixed(2)} MB`;
  }
  if (bytes >= kb) return `${(bytes / kb).toFixed(1)} KB`;
  return formatBytes(bytes);
}

/**
 * `SiteGrabberView` matching FigCraft `04A` (Ready), `04B` (Scanning), and `04C` (Results):
 * - `GrabberQueryCard`: `p-[14px]`, `h-[34px]` URL bar / Depth select / Scan-or-Stop button, `Filter types:` pills.
 * - `CrawlProgress` (`04B`): Radio icon + target URL + mono blue stats + full-width progress bar.
 * - `SelectionBar` (`04C`): `Scan Complete` badge + mono totals + `Add Selected to Queue` & `Download Selected`.
 * - 6-column table with canonical `Checkbox`, `FileTypeBadge`, `StatusBadge` (no dot), and icon actions.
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
  resetSignal,
  initialUrl = '',
  initialMaxDepth = 2,
  initialFilters = ['all'],
  progressPercent,
}) => {
  const localInputRef = useRef<HTMLInputElement>(null);
  const inputRef = urlInputRef ?? localInputRef;
  const [targetUrl, setTargetUrl] = useState(initialUrl);
  const [maxDepth, setMaxDepth] = useState<number>(initialMaxDepth);
  const [activeFilters, setActiveFilters] = useState<string[]>(initialFilters);
  const [hasUserFiltered, setHasUserFiltered] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);
  const [prevResetSignal, setPrevResetSignal] = useState<number | undefined>(resetSignal);
  const prevFocusResetRef = useRef<number | undefined>(resetSignal);

  if (resetSignal !== prevResetSignal) {
    setPrevResetSignal(resetSignal);
    if (resetSignal !== undefined) {
      setTargetUrl('');
      setInputError(null);
      setActiveFilters(['all']);
      setHasUserFiltered(false);
    }
  }

  useEffect(() => {
    if (resetSignal === undefined || resetSignal === prevFocusResetRef.current) return;
    prevFocusResetRef.current = resetSignal;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [resetSignal, inputRef]);

  const toggleFilter = (id: string) => {
    setHasUserFiltered(true);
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
    if (!hasUserFiltered || activeFilters.includes('all')) return items;
    return items.filter((item) => activeFilters.includes(item.category));
  }, [items, activeFilters, hasUserFiltered]);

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
  const someVisibleSelected =
    !allVisibleSelected && visibleItems.some((item) => selectedIds.has(item.id));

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
    const nonAllFilters = activeFilters.filter((f) => f !== 'all');
    const scanFilter = nonAllFilters.length === 1 ? nonAllFilters[0] : 'all';
    await onStartScan(normalized, maxDepth, scanFilter);
  };

  const handlePaste = async () => {
    try {
      const clip = await readClipboardText().catch(() => navigator.clipboard.readText());
      if (clip && clip.trim()) {
        setTargetUrl(clip.trim());
        setInputError(null);
      }
    } catch {
      inputRef.current?.focus();
    }
  };

  const handleDownloadSelected = async () => {
    if (selectedVisible.length === 0) return;
    if (onDownloadSelected) {
      await onDownloadSelected(selectedVisible);
      return;
    }
    for (const item of selectedVisible) {
      await onDownloadItem(item);
    }
  };

  const computedScanPercent =
    progressPercent !== undefined
      ? Math.min(100, Math.max(0, Math.round(progressPercent)))
      : progress.done
        ? 100
        : Math.min(95, Math.max(8, Math.round((progress.pagesScanned / 100) * 100)));

  const totalDiscoveredCount = Math.max(progress.filesFound, visibleItems.length);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-4 overflow-hidden select-none">
      {/* Top URL & Filter Card (`GrabberQueryCard`: `932×98px`) */}
      <form onSubmit={handleScan} className="rheow-card min-h-[98px] p-[14px] flex flex-col gap-[10px] shrink-0">
        <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
          <div
            className={`flex-1 min-w-[240px] h-[34px] rounded-md bg-bg-canvas border px-3 flex items-center gap-2 transition-colors ${
              !progress.running && targetUrl.trim().length > 0
                ? 'border-accent-primary'
                : 'border-border-input focus-within:border-accent-primary'
            }`}
          >
            <Globe size={13} className="text-accent-text shrink-0" aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              aria-label="Target website URL"
              value={targetUrl}
              onChange={(e) => {
                setTargetUrl(e.target.value);
                if (inputError) setInputError(null);
              }}
              placeholder="https://releases.ubuntu.com/24.04/"
              className="flex-1 bg-transparent font-mono text-[12px] text-text-primary placeholder:text-border-input focus:outline-none min-w-0 select-text"
            />
            <button
              type="button"
              onClick={() => void handlePaste()}
              title="Paste from clipboard"
              aria-label="Paste URL from clipboard"
              className="text-text-muted hover:text-text-primary p-1 rounded transition-colors shrink-0"
            >
              <ClipboardPaste size={13} aria-hidden="true" />
            </button>
          </div>

          <Select
            ariaLabel="Scan depth"
            value={maxDepth}
            disabled={progress.running}
            onChange={(val) => setMaxDepth(val)}
            options={DEPTH_OPTIONS}
            className="h-[34px] min-w-[138px]"
            align="right"
          />

          {progress.running ? (
            <Button
              variant="danger"
              size="md"
              onClick={() => void onStopScan()}
              leftIcon={<Square size={12} aria-hidden="true" />}
              className="h-[34px] pl-[13px] pr-[15px]"
            >
              Stop Scan
            </Button>
          ) : (
            <Button
              type="submit"
              variant={items.length > 0 ? 'secondary' : 'primary'}
              size="md"
              leftIcon={<Search size={13} aria-hidden="true" />}
              className="h-[34px] pl-[13px] pr-[15px]"
            >
              {items.length > 0 ? 'Re-scan' : 'Scan Site'}
            </Button>
          )}
        </div>

        {inputError && (
          <div className="flex items-center gap-1.5 text-[12px] text-ink-danger-bright" role="alert">
            <AlertCircle size={13} aria-hidden="true" />
            <span>{inputError}</span>
          </div>
        )}

        {/* Filter Types Pill Row */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-medium text-text-muted">Filter types:</span>
          {FILTER_CHIPS.map((chip) => {
            const active = activeFilters.includes(chip.id);
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleFilter(chip.id)}
                className={`h-6 px-2.5 rounded-full border text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-surface-info-subtle border-accent-primary text-ink-info-light'
                    : 'bg-bg-canvas border-border-default text-text-muted hover:border-border-hover hover:text-text-primary'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </form>

      {/* Live Scanning Progress Card (`04B` `CrawlProgress`) */}
      {progress.running && (
        <div className="rheow-card-elevated px-4 py-3 flex flex-col gap-2.5 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Radio size={14} className="text-accent-text shrink-0" aria-hidden="true" />
              <span className="text-[13px] font-medium text-text-primary truncate">
                Scanning {formatScanningTarget(progress.currentUrl || targetUrl)}&hellip;
              </span>
            </div>
            <span className="font-mono text-[12px] text-accent-text shrink-0">
              {progress.pagesScanned} pages &middot; {totalDiscoveredCount} matching assets &middot;{' '}
              {computedScanPercent}%
            </span>
          </div>
          <div className="w-full h-1 rounded-full bg-track overflow-hidden">
            <div
              className="h-full rounded-full bg-accent-primary transition-all duration-200"
              style={{ width: `${computedScanPercent}%` }}
            />
          </div>
        </div>
      )}

      {/* Results Selection Bar (`04C` `SelectionBar`: `932×52px`) */}
      {!progress.running && (items.length > 0 || progress.error) && (
        <div className="rounded-lg bg-bg-popover border border-border-hover min-h-[52px] px-[14px] py-2 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-[var(--shadow-specular-elevated)]">
          <div className="flex items-center gap-2.5 min-w-0">
            {progress.error ? (
              <StatusBadge status="error" label="Scan Error" />
            ) : (
              <StatusBadge status="completed" label="Scan Complete" />
            )}

            <span className="font-mono text-[12px] text-text-primary truncate">
              {progress.error ? (
                <span className="text-ink-danger-bright">{progress.error}</span>
              ) : (
                `${totalDiscoveredCount} files found · ${selectedVisible.length} selected${
                  selectedTotalBytes > 0 ? ` (${formatGrabberSize(selectedTotalBytes)})` : ''
                }`
              )}
            </span>
          </div>

          {items.length > 0 && (
            <div className="flex items-center gap-2.5 shrink-0">
              {onQueueSelected && (
                <Button
                  variant="secondary"
                  size="md"
                  disabled={selectedVisible.length === 0}
                  onClick={() => void onQueueSelected(selectedVisible)}
                  leftIcon={<ListPlus size={13} aria-hidden="true" />}
                  className="h-[30px] pl-[11px] pr-[13px]"
                >
                  Add Selected to Queue ({selectedVisible.length})
                </Button>
              )}
              <Button
                variant="primary"
                size="md"
                disabled={selectedVisible.length === 0}
                onClick={() => void handleDownloadSelected()}
                leftIcon={<Download size={13} aria-hidden="true" />}
                className="h-[30px] pl-[11px] pr-[13px]"
              >
                Download Selected ({selectedVisible.length})
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Results Table or Empty Prompt (`04A` / `04B` / `04C`) */}
      {visibleItems.length === 0 ? (
        <div className="flex-1 min-h-[240px] rounded-lg bg-bg-card/60 border border-border-default flex flex-col items-center justify-center text-center px-6 py-12">
          <div className="w-10 h-10 rounded-popover bg-bg-secondary border border-border-hover flex items-center justify-center text-accent-text mb-3.5">
            {progress.running ? (
              <Loader2 size={18} className="animate-spin" aria-hidden="true" />
            ) : (
              <Globe size={18} strokeWidth={1.7} aria-hidden="true" />
            )}
          </div>
          <p className="text-[14px] font-semibold text-text-primary">
            {progress.running
              ? 'Crawling webpage for downloadable files…'
              : items.length > 0
                ? 'No files match the selected filters'
                : 'Crawl a directory or webpage for files'}
          </p>
          <p className="text-[12.5px] text-text-muted mt-1 max-w-[540px]">
            {progress.running
              ? progress.currentUrl || 'Inspecting same-host links and file headers…'
              : items.length > 0
                ? 'Select "All Assets" above to view every discovered link.'
                : 'Enter a webpage URL above and press Scan Site to list downloadable assets'}
          </p>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="h-[45px] px-3 bg-bg-canvas border-b border-border-divider grid grid-cols-[minmax(240px,1fr)_108px_136px_102px_118px_84px] items-center gap-0 text-[12px] font-medium text-text-muted shrink-0">
            <div className="flex items-center gap-2.5 min-w-0 pr-3">
              <Checkbox
                checked={allVisibleSelected}
                indeterminate={someVisibleSelected}
                onChange={() => onToggleSelectAll(visibleItems.map((i) => i.id))}
                ariaLabel="Select all scanned assets"
              />
              <span>Asset &amp; URL</span>
            </div>
            <span className="flex items-center gap-1.5 truncate pr-2">
              <Tag size={13} strokeWidth={1.7} className="shrink-0" aria-hidden="true" />
              <span>Category</span>
            </span>
            <span className="flex items-center gap-1.5 truncate pr-2">
              <FileText size={13} strokeWidth={1.7} className="shrink-0" aria-hidden="true" />
              <span>Type</span>
            </span>
            <span className="flex items-center justify-end gap-1.5 truncate pr-4">
              <HardDrive size={13} strokeWidth={1.7} className="shrink-0" aria-hidden="true" />
              <span>Size</span>
            </span>
            <span className="flex items-center gap-1.5 truncate pl-1">
              <CircleDot size={13} strokeWidth={1.7} className="shrink-0" aria-hidden="true" />
              <span>Match</span>
            </span>
            <span className="text-right pr-1">Actions</span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
            {visibleItems.map((item) => {
              const checked = selectedIds.has(item.id);
              const isMatchedDuringScan = progress.running && checked;
              return (
                <div
                  key={item.id}
                  onClick={() => onToggleSelect(item.id)}
                  className={`h-[57px] px-3 border-b border-border-divider grid grid-cols-[minmax(240px,1fr)_108px_136px_102px_118px_84px] items-center gap-0 cursor-pointer transition-colors ${
                    checked ? 'bg-bg-popover' : 'hover:bg-bg-card/75'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 pr-3">
                    <Checkbox
                      checked={checked}
                      onChange={() => onToggleSelect(item.id)}
                      ariaLabel={`Select ${item.filename}`}
                      stopPropagation
                    />
                    <FileTypeBadge category={item.category} size="row" />
                    <div className="flex flex-col min-w-0 leading-tight gap-0.5">
                      <span className="text-[13px] font-medium text-text-primary truncate">
                        {item.filename}
                      </span>
                      <span className="flex items-center gap-1 text-[12px] text-text-muted truncate">
                        <Link2 size={11} className="shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {item.sourcePage || extractPath(item.url)}
                        </span>
                      </span>
                    </div>
                  </div>

                  <span className="text-[13px] text-text-secondary truncate pr-2">{item.category}</span>

                  <span className="font-mono text-[12px] text-text-muted truncate pr-2">
                    {item.mimeType || 'file'}
                  </span>

                  <span className="font-mono text-[12px] text-text-secondary truncate text-right pr-4">
                    {formatGrabberSize(item.size)}
                  </span>

                  <div className="pl-1">
                    {isMatchedDuringScan ? (
                      <StatusBadge status="completed" label="Matched" />
                    ) : checked ? (
                      <StatusBadge status="selected" label="Selected" />
                    ) : (
                      <StatusBadge status="queued" label="Available" />
                    )}
                  </div>

                  <div
                    className="flex items-center justify-end gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      variant="icon"
                      size="sm"
                      onClick={() => void onDownloadItem(item)}
                      title="Download now"
                      aria-label={`Download ${item.filename}`}
                    >
                      <Download size={13} aria-hidden="true" />
                    </Button>
                    <Button
                      variant="icon"
                      size="sm"
                      onClick={() => void openBrowserUrl(item.url).catch(() => {})}
                      title="Open URL in browser"
                      aria-label={`Open ${item.filename} URL`}
                    >
                      <ExternalLink size={13} aria-hidden="true" />
                    </Button>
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
