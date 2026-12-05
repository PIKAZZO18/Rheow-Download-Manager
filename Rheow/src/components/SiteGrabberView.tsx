import React, { useMemo, useState } from 'react';
import {
  Globe,
  Search,
  Square,
  Download,
  Check,
  AlertCircle,
  Loader2,
  FileArchive,
  Film,
  Terminal,
  FileText,
  Music,
  Folder,
} from 'lucide-react';
import type { DownloadCategory, GrabbedSiteItem, SiteGrabberProgress } from '../types/download';
import { formatBytes, truncateFileName } from '../utils/format';

interface SiteGrabberViewProps {
  items: GrabbedSiteItem[];
  selectedIds: Set<string>;
  progress: SiteGrabberProgress;
  onStartScan: (url: string, maxDepth: number, filter: string) => Promise<void>;
  onStopScan: () => Promise<void>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: (visibleIds: string[]) => void;
  onDownloadItem: (item: GrabbedSiteItem) => Promise<void>;
}

const FILTER_TABS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'Video', label: 'Video' },
  { id: 'Compressed', label: 'Compressed' },
  { id: 'Programs', label: 'Programs' },
  { id: 'Documents', label: 'Documents' },
  { id: 'Music', label: 'Music' },
  { id: 'Other', label: 'Other' },
];

export const SiteGrabberView: React.FC<SiteGrabberViewProps> = ({
  items,
  selectedIds,
  progress,
  onStartScan,
  onStopScan,
  onToggleSelect,
  onToggleSelectAll,
  onDownloadItem,
}) => {
  const [targetUrl, setTargetUrl] = useState('');
  const [maxDepth, setMaxDepth] = useState<number>(2);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          item.filename.toLowerCase().includes(q) || item.url.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, categoryFilter, searchQuery]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = targetUrl.trim();
    if (!raw.startsWith('http://') && !raw.startsWith('https://')) {
      setInputError('Enter a valid http:// or https:// website URL');
      return;
    }
    setInputError(null);
    await onStartScan(raw, maxDepth, categoryFilter);
  };

  const visibleIds = filteredItems.map((i) => i.id);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));

  return (
    <div className="flex-1 flex flex-col gap-3 min-h-0 overflow-hidden select-none">
      {/* Crawler Control Bar */}
      <form
        onSubmit={handleSubmit}
        className="bg-[#141416] border border-[#27272A] rounded-[14px] p-3.5 flex flex-col gap-2.5 shrink-0"
      >
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
          <div className="flex-1 min-w-[220px] h-9 bg-[#09090B] border border-[#3F3F46] hover:border-[#52525B] focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/25 rounded-lg px-3 flex items-center gap-2 transition-all">
            <Globe className="w-4 h-4 text-[#71717A] shrink-0" />
            <input
              type="url"
              value={targetUrl}
              onChange={(e) => {
                setTargetUrl(e.target.value);
                if (inputError) setInputError(null);
              }}
              placeholder="https://example.com/downloads/"
              aria-label="Website URL to scan"
              className="w-full text-xs text-[#F4F4F5] placeholder-[#71717A] bg-transparent focus:outline-none select-text"
            />
          </div>

          {/* Max Depth */}
          <div className="h-9 bg-[#1F1F24] border border-[#27272A] rounded-lg px-2.5 flex items-center gap-1.5 text-xs shrink-0">
            <span className="text-[#71717A]">Depth:</span>
            {[1, 2, 3].map((d) => (
              <button
                key={d}
                type="button"
                disabled={progress.running}
                onClick={() => setMaxDepth(d)}
                className={`w-6 h-6 rounded-md text-xs font-mono font-semibold cursor-pointer transition-colors ${
                  maxDepth === d
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272D]'
                }`}
              >
                {d}
              </button>
            ))}
          </div>

          {progress.running ? (
            <button
              type="button"
              onClick={() => void onStopScan()}
              className="h-9 px-4 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] text-white text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer shrink-0"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop Scan</span>
            </button>
          ) : (
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer shrink-0"
            >
              <Search className="w-3.5 h-3.5 stroke-[2.2]" />
              <span>Scan Site</span>
            </button>
          )}
        </div>

        {(inputError || progress.error) && (
          <div className="flex items-center gap-2 text-xs text-[#F87171]">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{inputError || progress.error}</span>
          </div>
        )}

        {(progress.running || progress.pagesScanned > 0) && (
          <div className="flex items-center justify-between gap-3 text-[11px] text-[#A1A1AA] pt-0.5">
            <div className="flex items-center gap-2 min-w-0">
              {progress.running && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#60A5FA] shrink-0" />
              )}
              <span className="font-mono tabular-nums shrink-0">
                {progress.pagesScanned} pages • {progress.filesFound} files
              </span>
              {progress.currentUrl && (
                <>
                  <span className="text-[#3F3F46]">•</span>
                  <span className="truncate font-mono text-[#71717A]">
                    {progress.currentUrl}
                  </span>
                </>
              )}
            </div>
          </div>
        )}
      </form>

      {/* Filter Pills & Search */}
      {items.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {FILTER_TABS.map((tab) => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`h-7 px-2.5 rounded-full text-xs font-medium border transition-colors cursor-pointer shrink-0 ${
                    active
                      ? 'bg-[#2563EB] border-[#2563EB] text-white font-semibold'
                      : 'bg-[#141416] border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="w-full sm:w-56 h-8 bg-[#141416] border border-[#3F3F46] focus-within:border-[#2563EB] rounded-lg px-2.5 flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter discovered files..."
              className="w-full text-xs text-[#F4F4F5] placeholder-[#71717A] bg-transparent focus:outline-none select-text"
            />
          </div>
        </div>
      )}

      {/* Results Table or Empty State */}
      {filteredItems.length === 0 ? (
        <div className="flex-1 min-h-[220px] flex flex-col items-center justify-center border border-[#27272A] rounded-[14px] bg-[#141416] p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#1F1F24] border border-[#27272A] flex items-center justify-center mb-3 text-[#60A5FA]">
            {progress.running ? (
              <Loader2 className="w-6 h-6 animate-spin" />
            ) : (
              <Globe className="w-6 h-6 stroke-[1.8]" />
            )}
          </div>
          <h3 className="text-sm font-semibold text-[#F4F4F5]">
            {progress.running
              ? 'Scanning website for downloadable files...'
              : items.length > 0
              ? 'No discovered files match this filter'
              : 'Enter a website URL above to discover downloadable files'}
          </h3>
        </div>
      ) : (
        <div className="flex-1 min-h-0 bg-[#141416] border border-[#27272A] rounded-[14px] overflow-hidden flex flex-col">
          <div className="w-full shrink-0 bg-[#18181B] border-b border-[#27272A]">
            <table className="w-full text-left border-collapse table-fixed">
              <colgroup>
                <col className="min-w-[200px]" />
                <col className="w-[116px]" />
                <col className="w-[96px]" />
                <col className="w-[100px]" />
              </colgroup>
              <thead>
                <tr className="h-9 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#71717A]">
                  <th className="pl-4 pr-3">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={allVisibleSelected}
                        aria-label="Select all discovered files"
                        onClick={() => onToggleSelectAll(visibleIds)}
                        className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 cursor-pointer ${
                          allVisibleSelected
                            ? 'bg-[#2563EB] border-[#2563EB] text-white'
                            : 'bg-[#18181B] border-[#3F3F46]'
                        }`}
                      >
                        {allVisibleSelected && <Check className="w-2.5 h-2.5 stroke-[2.8]" />}
                      </button>
                      <span>FILE</span>
                    </div>
                  </th>
                  <th className="px-3">CATEGORY</th>
                  <th className="px-3">SIZE</th>
                  <th className="pr-4 pl-2 text-right">ACTION</th>
                </tr>
              </thead>
            </table>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto rheow-scrollbar">
            <table className="w-full text-left border-collapse table-fixed">
              <colgroup>
                <col className="min-w-[200px]" />
                <col className="w-[116px]" />
                <col className="w-[96px]" />
                <col className="w-[100px]" />
              </colgroup>
              <tbody className="divide-y divide-[#27272A]/70 text-xs">
                {filteredItems.map((item) => {
                  const checked = selectedIds.has(item.id);
                  return (
                    <tr
                      key={item.id}
                      onClick={() => onToggleSelect(item.id)}
                      className={`h-12 cursor-pointer transition-colors ${
                        checked ? 'bg-[#1F1F24]' : 'bg-[#141416] hover:bg-[#19191D]'
                      }`}
                    >
                      <td className="pl-4 pr-3 py-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            aria-label={`Select ${item.filename}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleSelect(item.id);
                            }}
                            className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 cursor-pointer ${
                              checked
                                ? 'bg-[#2563EB] border-[#2563EB] text-white'
                                : 'bg-[#18181B] border-[#3F3F46]'
                            }`}
                          >
                            {checked && <Check className="w-2.5 h-2.5 stroke-[2.8]" />}
                          </button>

                          <div className="w-7 h-7 rounded-lg bg-[#1F1F24] border border-[#27272A] flex items-center justify-center shrink-0">
                            {getCategoryIcon(item.category)}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div
                              className="text-[13px] font-semibold text-[#F4F4F5] truncate"
                              title={item.filename}
                            >
                              {truncateFileName(item.filename, 38)}
                            </div>
                            <div
                              className="text-[10px] font-mono text-[#71717A] truncate"
                              title={item.url}
                            >
                              {item.url}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-2">
                        <span className="px-2 py-0.5 rounded-full bg-[#1F1F24] border border-[#27272A] text-[10px] font-medium text-[#A1A1AA]">
                          {item.category}
                        </span>
                      </td>

                      <td className="px-3 py-2 font-mono tabular-nums text-[11px] text-[#A1A1AA]">
                        {item.size > 0 ? formatBytes(item.size) : 'Unknown'}
                      </td>

                      <td
                        className="pr-4 pl-2 py-2 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => void onDownloadItem(item)}
                          className="h-7 px-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold inline-flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          <span>Get</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

function getCategoryIcon(cat: DownloadCategory) {
  switch (cat) {
    case 'Compressed':
      return <FileArchive className="w-3.5 h-3.5 text-[#A78BFA]" />;
    case 'Programs':
      return <Terminal className="w-3.5 h-3.5 text-[#60A5FA]" />;
    case 'Video':
      return <Film className="w-3.5 h-3.5 text-[#FB923C]" />;
    case 'Documents':
      return <FileText className="w-3.5 h-3.5 text-[#34D399]" />;
    case 'Music':
      return <Music className="w-3.5 h-3.5 text-[#22D3EE]" />;
    default:
      return <Folder className="w-3.5 h-3.5 text-[#A1A1AA]" />;
  }
}
