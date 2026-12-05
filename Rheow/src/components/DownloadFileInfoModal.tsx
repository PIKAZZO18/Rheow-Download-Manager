import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Download,
  X,
  Film,
  Archive,
  Terminal,
  FileText,
  Music,
  FolderArchive,
  Copy,
  Check,
  ChevronDown,
  Folder,
  FolderOpen,
  Clock,
  Loader2,
  Layers,
  AlertCircle,
  AlertTriangle,
} from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { open as openDialog } from '@tauri-apps/plugin-dialog';
import type { DownloadCategory } from '../types/download';
import {
  resolveCategoryPathPreview,
  CONNECTION_COUNT_OPTIONS,
  type QueueRecord,
} from '../types/settings';
import { formatBytes } from '../utils/format';
import { ModalDialog } from './ui/ModalDialog';
import { Switch } from './ui/Switch';

export interface DownloadFileInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  isQueueMode?: boolean;
  defaultSegmentCount?: number;
  defaultDownloadPath?: string;
  categorySubfolders?: Record<string, string>;
  connectionTimeoutSeconds?: number;
  openFolderOnFinishDefault?: boolean;
  queues?: QueueRecord[];
  defaultQueueId?: string;
  initialData?: {
    url?: string;
    filename?: string;
    cookie?: string;
    referer?: string;
    totalSize?: number;
    destinationPath?: string;
  } | null;
  onStartDownload: (params: {
    url: string;
    filename: string;
    category: DownloadCategory;
    destinationPath: string;
    totalSize: number;
    segmentCount: number;
    openFolderOnFinish: boolean;
    cookie?: string;
    referer?: string;
    etag?: string;
    lastModified?: string;
    speedLimitKb?: number;
    downloadLater?: boolean;
    supportsRange?: boolean;
    queueId?: string;
    description?: string;
  }) => void;
}

interface ProbeResponse {
  url: string;
  filename: string;
  category: string;
  total_size: number;
  supports_range: boolean;
  etag?: string;
  last_modified?: string;
}

const CATEGORY_OPTIONS: Array<{
  id: DownloadCategory;
  label: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  color: string;
}> = [
  { id: 'Video', label: 'Video', icon: Film, color: '#FB923C' },
  { id: 'Compressed', label: 'Compressed', icon: Archive, color: '#A78BFA' },
  { id: 'Programs', label: 'Programs', icon: Terminal, color: '#60A5FA' },
  { id: 'Documents', label: 'Documents', icon: FileText, color: '#34D399' },
  { id: 'Music', label: 'Music', icon: Music, color: '#22D3EE' },
  { id: 'Other', label: 'Other', icon: FolderArchive, color: '#A1A1AA' },
];

export const DownloadFileInfoModal: React.FC<DownloadFileInfoModalProps> = ({
  isOpen,
  onClose,
  isQueueMode = false,
  defaultSegmentCount = 8,
  defaultDownloadPath = '',
  categorySubfolders,
  connectionTimeoutSeconds = 30,
  openFolderOnFinishDefault = true,
  queues = [],
  defaultQueueId = 'main',
  initialData,
  onStartDownload,
}) => {
  const [url, setUrl] = useState('');
  const [filename, setFilename] = useState('');
  const [category, setCategory] = useState<DownloadCategory>('Other');
  const [destinationPath, setDestinationPath] = useState('');
  const [totalSize, setTotalSize] = useState<number>(0);
  const [supportsRange, setSupportsRange] = useState<boolean>(true);
  const [segmentCount, setSegmentCount] = useState<number>(defaultSegmentCount);
  const [selectedQueueId, setSelectedQueueId] = useState<string>(defaultQueueId);
  const [openFolderOnFinish, setOpenFolderOnFinish] = useState(true);
  const [isProbing, setIsProbing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [probeEtag, setProbeEtag] = useState<string | undefined>();
  const [probeLastModified, setProbeLastModified] = useState<string | undefined>();
  const [sessionCookie, setSessionCookie] = useState<string | undefined>();
  const [sessionReferer, setSessionReferer] = useState<string | undefined>();
  const [freeDiskBytes, setFreeDiskBytes] = useState<number | null>(null);

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!destinationPath.trim()) {
      setFreeDiskBytes(null);
      return;
    }
    let cancelled = false;
    invoke<number>('get_free_disk_space', { path: destinationPath.trim() })
      .then((free) => {
        if (!cancelled) setFreeDiskBytes(free);
      })
      .catch(() => {
        if (!cancelled) setFreeDiskBytes(null);
      });
    return () => {
      cancelled = true;
    };
  }, [destinationPath]);

  const isDiskFull = totalSize > 0 && freeDiskBytes !== null && freeDiskBytes < totalSize;

  useEffect(() => {
    if (!isDropdownOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isDropdownOpen]);

  const updateAutoDestination = useCallback(
    async (cat: DownloadCategory, fname: string) => {
      const cleanFname = fname.trim() || 'download.bin';
      try {
        const defaultDest = await invoke<string>('get_default_destination', {
          category: cat,
          filename: cleanFname,
          basePath: defaultDownloadPath || null,
          categorySubfolders: categorySubfolders ?? null,
        });
        if (defaultDest) {
          setDestinationPath(defaultDest);
          return;
        }
      } catch {}

      setDestinationPath(
        resolveCategoryPathPreview(defaultDownloadPath, cat, cleanFname, categorySubfolders)
      );
    },
    [defaultDownloadPath, categorySubfolders]
  );

  const runProbe = useCallback(
    async (targetUrl: string, cookie?: string, referer?: string) => {
      if (!targetUrl.trim().startsWith('http://') && !targetUrl.trim().startsWith('https://')) {
        return;
      }
      setIsProbing(true);
      setError(null);
      setSessionCookie(cookie);
      setSessionReferer(referer);

      try {
        const probeRes = await invoke<ProbeResponse>('probe_download', {
          url: targetUrl.trim(),
          cookie: cookie || null,
          referer: referer || null,
          timeoutSeconds: connectionTimeoutSeconds,
        });

        const detectedCat = (probeRes.category as DownloadCategory) || 'Other';
        setFilename(probeRes.filename);
        setCategory(detectedCat);
        setTotalSize(probeRes.total_size);
        setSupportsRange(probeRes.supports_range);
        setProbeEtag(probeRes.etag);
        setProbeLastModified(probeRes.last_modified);

        await updateAutoDestination(detectedCat, probeRes.filename);
      } catch (err: any) {
        setError(typeof err === 'string' ? err : 'Failed to probe download headers.');
      } finally {
        setIsProbing(false);
      }
    },
    [updateAutoDestination, connectionTimeoutSeconds]
  );

  useEffect(() => {
    if (!isOpen) return;
    setIsDropdownOpen(false);
    setSegmentCount(defaultSegmentCount);
    setSelectedQueueId(defaultQueueId || 'main');
    setOpenFolderOnFinish(openFolderOnFinishDefault);
    setError(null);

    if (initialData?.url) {
      setUrl(initialData.url);
      if (initialData.filename) setFilename(initialData.filename);
      if (initialData.totalSize) setTotalSize(initialData.totalSize);
      if (initialData.destinationPath) setDestinationPath(initialData.destinationPath);
      if (!initialData.url.startsWith('demo://')) {
        void runProbe(initialData.url, initialData.cookie, initialData.referer);
      }
    } else {
      setUrl('');
      setFilename('');
      setDestinationPath('');
      setTotalSize(0);
    }
  }, [isOpen, initialData, defaultSegmentCount, defaultQueueId, openFolderOnFinishDefault, runProbe]);

  const handleBrowseFolder = async () => {
    try {
      let selectedDir: string | null = null;
      try {
        const backendRes = await invoke<string | null>('pick_destination_folder');
        if (backendRes) selectedDir = backendRes;
      } catch {}

      if (!selectedDir) {
        const dialogRes = await openDialog({
          directory: true,
          multiple: false,
          title: 'Select Destination Folder',
        });
        if (typeof dialogRes === 'string') selectedDir = dialogRes;
      }

      if (selectedDir) {
        const fname = filename.trim() || 'download.bin';
        const cleanPath = selectedDir.replace(/[\\/]+$/, '');
        setDestinationPath(`${cleanPath}\\${fname}`);
      }
    } catch (err) {
      console.error('Folder selection failed:', err);
    }
  };

  const handleActionSubmit = (downloadLater: boolean) => {
    if (!url.trim()) return;
    onStartDownload({
      url: url.trim(),
      filename: filename.trim() || 'download.bin',
      category,
      destinationPath: destinationPath.trim(),
      totalSize,
      segmentCount: supportsRange ? segmentCount : 1,
      openFolderOnFinish,
      cookie: sessionCookie,
      referer: sessionReferer,
      etag: probeEtag,
      lastModified: probeLastModified,
      downloadLater,
      supportsRange,
      queueId: selectedQueueId || 'main',
    });
    onClose();
  };

  const currentCategoryMeta =
    CATEGORY_OPTIONS.find((c) => c.id === category) ?? CATEGORY_OPTIONS[5];
  const CatIcon = currentCategoryMeta.icon;

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      titleId="file-info-title"
      maxWidthClass="max-w-[540px]"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-[#27272A]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#2563EB]/15 border border-[#2563EB]/30 flex items-center justify-center text-[#60A5FA] shrink-0">
            <CatIcon className="w-4 h-4 stroke-[2]" style={{ color: currentCategoryMeta.color }} />
          </div>
          <div className="min-w-0">
            <h1 id="file-info-title" className="text-sm font-semibold text-[#F4F4F5] truncate">
              Download File Info
            </h1>
            <p className="text-[11px] font-mono tabular-nums text-[#71717A]">
              {isProbing
                ? 'Inspecting server headers…'
                : totalSize > 0
                ? `${formatBytes(totalSize)} • ${
                    supportsRange ? 'Multi-segment ready' : 'Single stream'
                  }`
                : 'Size unknown'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close download file info"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-5 space-y-3.5 max-h-[75vh] overflow-y-auto rheow-scrollbar">
        {/* URL Readout */}
        <div className="space-y-1">
          <label className="block text-[11px] font-medium text-[#A1A1AA]">Source URL</label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onBlur={() => {
                if (url.trim()) void runProbe(url.trim(), sessionCookie, sessionReferer);
              }}
              className="flex-1 h-8 px-2.5 rounded-lg bg-[#09090B] border border-[#3F3F46] focus:border-[#2563EB] focus:outline-none text-xs font-mono text-[#A1A1AA] select-text"
            />
            <button
              type="button"
              onClick={async () => {
                if (!url) return;
                await navigator.clipboard.writeText(url);
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              }}
              className="w-8 h-8 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer shrink-0"
              title="Copy URL"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* File Name + Category */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="sm:col-span-2 space-y-1">
            <label htmlFor="dl-info-filename" className="block text-[11px] font-medium text-[#A1A1AA]">
              File Name
            </label>
            <input
              id="dl-info-filename"
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#09090B] border border-[#3F3F46] focus:border-[#2563EB] focus:outline-none text-xs font-medium text-[#F4F4F5] select-text"
            />
          </div>

          <div className="space-y-1 relative" ref={dropdownRef}>
            <span className="block text-[11px] font-medium text-[#A1A1AA]">Category</span>
            <button
              type="button"
              aria-expanded={isDropdownOpen}
              onClick={() => setIsDropdownOpen((p) => !p)}
              className="w-full h-9 px-2.5 rounded-lg bg-[#09090B] border border-[#3F3F46] hover:border-[#52525B] flex items-center justify-between text-xs font-medium text-[#F4F4F5] cursor-pointer"
            >
              <span className="flex items-center gap-1.5 truncate">
                <CatIcon className="w-3.5 h-3.5 shrink-0" style={{ color: currentCategoryMeta.color }} />
                <span>{currentCategoryMeta.label}</span>
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
            </button>

            {isDropdownOpen && (
              <div className="absolute right-0 top-full mt-1 w-full bg-[#18181B] border border-[#3F3F46] rounded-xl shadow-2xl p-1 z-30">
                {CATEGORY_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setCategory(opt.id);
                        setIsDropdownOpen(false);
                        void updateAutoDestination(opt.id, filename);
                      }}
                      className={`w-full px-2 py-1.5 rounded-lg text-xs flex items-center gap-2 cursor-pointer ${
                        category === opt.id
                          ? 'bg-[#1F1F24] text-[#F4F4F5] font-semibold'
                          : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272D]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: opt.color }} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Save As Path */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label htmlFor="dl-info-dest" className="text-[11px] font-medium text-[#A1A1AA]">
              Save As
            </label>
            {freeDiskBytes !== null && (
              <span className="text-[11px] font-mono tabular-nums text-[#71717A]">
                {formatBytes(freeDiskBytes)} free
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1 h-9 px-2.5 rounded-lg bg-[#09090B] border border-[#3F3F46] focus-within:border-[#2563EB] flex items-center gap-2">
              <Folder className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
              <input
                id="dl-info-dest"
                type="text"
                value={destinationPath}
                onChange={(e) => setDestinationPath(e.target.value)}
                className="w-full text-xs font-mono text-[#F4F4F5] bg-transparent focus:outline-none select-text"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleBrowseFolder()}
              className="h-9 px-3 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#F4F4F5] flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Browse…</span>
            </button>
          </div>
        </div>

        {/* Pre-flight Disk Space Warning (06R) */}
        {isDiskFull && freeDiskBytes !== null && (
          <div className="p-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/35 flex items-start gap-2.5 text-xs text-[#F87171]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Insufficient disk space</p>
              <p className="text-[11px] font-mono tabular-nums mt-0.5 text-[#FCA5A5]">
                {formatBytes(freeDiskBytes)} available • {formatBytes(totalSize)} required
              </p>
            </div>
          </div>
        )}

        {/* Probe Error */}
        {error && (
          <div className="p-2.5 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-center gap-2 text-xs text-[#FBBF24]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Connections, Queue & Open Folder */}
        <div className="p-3.5 rounded-xl bg-[#18181B] border border-[#27272A] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#F4F4F5] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#60A5FA]" />
              <span>Connections</span>
            </span>

            <div className="flex items-center gap-1">
              {CONNECTION_COUNT_OPTIONS.map((num) => (
                <button
                  key={num}
                  type="button"
                  disabled={!supportsRange}
                  onClick={() => setSegmentCount(num)}
                  className={`w-7 h-7 rounded-md text-[11px] font-mono font-semibold border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                    (supportsRange ? segmentCount : 1) === num
                      ? 'bg-[#2563EB] border-[#2563EB] text-white'
                      : 'bg-[#141416] border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5]'
                  }`}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>

          {queues.length > 0 && (
            <div className="pt-2.5 border-t border-[#27272A] flex items-center justify-between">
              <span className="text-xs font-medium text-[#F4F4F5]">Target Queue</span>
              <select
                value={selectedQueueId}
                onChange={(e) => setSelectedQueueId(e.target.value)}
                aria-label="Target queue"
                className="h-7 px-2 rounded-lg bg-[#141416] border border-[#3F3F46] text-xs font-medium text-[#F4F4F5] outline-none cursor-pointer"
              >
                {queues.map((q) => (
                  <option key={q.id} value={q.id} className="bg-[#18181B]">
                    {q.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="pt-2.5 border-t border-[#27272A] flex items-center justify-between">
            <span className="text-xs font-medium text-[#F4F4F5]">
              Open folder on finish
            </span>
            <Switch
              checked={openFolderOnFinish}
              onChange={setOpenFolderOnFinish}
              ariaLabel="Open folder on finish"
            />
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="px-5 py-3.5 border-t border-[#27272A] bg-[#18181B]/60 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          className="h-8 px-3.5 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
        >
          Cancel
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleActionSubmit(true)}
            className={`h-8 px-3.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer ${
              isQueueMode
                ? 'bg-[#2563EB] hover:bg-[#1D4ED8] border-[#2563EB] text-white'
                : 'bg-[#1F1F24] hover:bg-[#27272D] border-[#27272A] text-[#F4F4F5]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Download Later</span>
          </button>

          {!isQueueMode && (
            <button
              type="button"
              disabled={isProbing}
              onClick={() => handleActionSubmit(false)}
              className="h-8 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
            >
              {isProbing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5 stroke-[2.2]" />
              )}
              <span>Start Download</span>
            </button>
          )}
        </div>
      </div>
    </ModalDialog>
  );
};
