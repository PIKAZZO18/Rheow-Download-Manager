import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Download,
  X,
  Copy,
  Check,
  FolderOpen,
  Clock,
  Loader2,
  HardDrive,
  Lock,
} from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { open as openDialog } from '@tauri-apps/plugin-dialog';
import type { DownloadCategory } from '../types/download';
import {
  resolveCategoryPathPreview,
  type QueueRecord,
} from '../types/settings';
import { formatBytes } from '../utils/format';
import { ModalDialog } from './ui/ModalDialog';
import { FileTypeBadge } from './ui/FileTypeBadge';
import { StatusBadge } from './ui/StatusBadge';
import { Select } from './ui/Select';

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

const CATEGORY_LIST: DownloadCategory[] = [
  'Programs',
  'Compressed',
  'Video',
  'Documents',
  'Music',
  'Other',
];

function normalizeCategory(raw?: string): DownloadCategory {
  if (!raw) return 'Other';
  const match = CATEGORY_LIST.find((c) => c.toLowerCase() === raw.toLowerCase());
  return match || 'Other';
}

function deriveFilenameFromUrl(url: string): string {
  try {
    const u = new URL(url);
    const seg = u.pathname.split('/').filter(Boolean).pop();
    if (seg) return decodeURIComponent(seg);
  } catch {
    // Ignore
  }
  return 'download.bin';
}

/**
 * `DownloadFileInfoModal` matching FigCraft `06B`, `06M` (Single-Stream), and `06R` (Pre-flight Disk Warning).
 */
export const DownloadFileInfoModal: React.FC<DownloadFileInfoModalProps> = ({
  isOpen,
  onClose,
  isQueueMode = false,
  defaultSegmentCount = 8,
  defaultDownloadPath = '',
  categorySubfolders,
  connectionTimeoutSeconds = 30,
  openFolderOnFinishDefault = false,
  queues = [],
  defaultQueueId = 'main',
  initialData,
  onStartDownload,
}) => {
  const url = initialData?.url || '';
  const [filename, setFilename] = useState(initialData?.filename || deriveFilenameFromUrl(url));
  const [category, setCategory] = useState<DownloadCategory>('Programs');
  const [savePath, setSavePath] = useState(initialData?.destinationPath || '');
  const [customDir, setCustomDir] = useState<string | null>(null);
  const [totalSize, setTotalSize] = useState<number>(initialData?.totalSize || 0);
  const [supportsRange, setSupportsRange] = useState<boolean>(true);
  const [etag, setEtag] = useState<string | undefined>();
  const [lastModified, setLastModified] = useState<string | undefined>();
  const [isProbing, setIsProbing] = useState(false);
  const [openFolderOnFinish, setOpenFolderOnFinish] = useState(openFolderOnFinishDefault);
  const [selectedQueueId, setSelectedQueueId] = useState(defaultQueueId);
  const [freeDiskBytes, setFreeDiskBytes] = useState<number | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const probeIdRef = useRef(0);

  const buildDestPath = useCallback(
    (cat: DownloadCategory, name: string, dirOverride: string | null): string => {
      if (dirOverride) {
        const cleanDir = dirOverride.replace(/[\\/]+$/, '');
        return `${cleanDir}\\${name}`;
      }
      return resolveCategoryPathPreview(
        defaultDownloadPath || 'C:\\Users\\USER\\Downloads\\Rheow',
        cat,
        name,
        categorySubfolders
      );
    },
    [defaultDownloadPath, categorySubfolders]
  );

  // Run HTTP probe on open
  useEffect(() => {
    if (!isOpen || !url) return;
    const myId = ++probeIdRef.current;
    const initName = initialData?.filename || deriveFilenameFromUrl(url);
    setFilename(initName);
    setTotalSize(initialData?.totalSize || 0);
    setSupportsRange(true);
    setCustomDir(null);
    setOpenFolderOnFinish(openFolderOnFinishDefault);
    setSelectedQueueId(defaultQueueId);
    setSavePath(
      initialData?.destinationPath || buildDestPath('Other', initName, null)
    );

    const runProbe = async () => {
      setIsProbing(true);
      try {
        const res = await invoke<ProbeResponse>('probe_url', {
          url,
          cookie: initialData?.cookie ?? null,
          referer: initialData?.referer ?? null,
          timeoutSeconds: connectionTimeoutSeconds,
        });
        if (probeIdRef.current !== myId) return;
        const resolvedName = initialData?.filename || res.filename || initName;
        const resolvedCat = normalizeCategory(res.category);
        setFilename(resolvedName);
        setCategory(resolvedCat);
        setTotalSize(res.total_size || 0);
        setSupportsRange(res.supports_range !== false);
        setEtag(res.etag);
        setLastModified(res.last_modified);
        setSavePath(
          initialData?.destinationPath || buildDestPath(resolvedCat, resolvedName, null)
        );
      } catch {
        // Keep initial values on probe failure
      } finally {
        if (probeIdRef.current === myId) setIsProbing(false);
      }
    };

    void runProbe();
  }, [
    isOpen,
    url,
    initialData?.filename,
    initialData?.totalSize,
    initialData?.destinationPath,
    initialData?.cookie,
    initialData?.referer,
    connectionTimeoutSeconds,
    openFolderOnFinishDefault,
    defaultQueueId,
    buildDestPath,
  ]);

  // Pre-flight disk space check (`06R`)
  useEffect(() => {
    if (!isOpen || !savePath) {
      setFreeDiskBytes(null);
      return;
    }
    let active = true;
    const dirOnly = savePath.replace(/[\\/][^\\/]+$/, '') || savePath;
    invoke<number>('get_free_disk_space', { path: dirOnly })
      .then((free) => {
        if (active) setFreeDiskBytes(free);
      })
      .catch(() => {
        if (active) setFreeDiskBytes(null);
      });
    return () => {
      active = false;
    };
  }, [isOpen, savePath]);

  if (!isOpen) return null;

  const isInsufficientDisk =
    freeDiskBytes !== null && totalSize > 0 && freeDiskBytes < totalSize;
  const isSingleStream = !supportsRange;
  const driveMatch = savePath.match(/^([A-Za-z]:)/);
  const driveLabel = driveMatch ? `OS (${driveMatch[1]})` : 'target drive';

  const handleBrowseFolder = async () => {
    try {
      const dirOnly = savePath.replace(/[\\/][^\\/]+$/, '');
      const selected = await openDialog({
        directory: true,
        multiple: false,
        defaultPath: dirOnly || defaultDownloadPath || undefined,
      });
      if (typeof selected === 'string' && selected.trim()) {
        setCustomDir(selected);
        setSavePath(buildDestPath(category, filename, selected));
      }
    } catch {
      // Ignore outside Tauri
    }
  };

  const handleCategoryChange = (nextCat: DownloadCategory) => {
    setCategory(nextCat);
    setSavePath(buildDestPath(nextCat, filename, customDir));
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1600);
    } catch {
      // Ignore
    }
  };

  const handleStart = (downloadLater: boolean) => {
    if (isInsufficientDisk) return;
    onStartDownload({
      url,
      filename: filename.trim() || deriveFilenameFromUrl(url),
      category,
      destinationPath: savePath,
      totalSize,
      segmentCount: supportsRange ? defaultSegmentCount : 1,
      openFolderOnFinish,
      cookie: initialData?.cookie,
      referer: initialData?.referer,
      etag,
      lastModified,
      downloadLater,
      supportsRange,
      queueId: selectedQueueId,
    });
    onClose();
  };

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} titleId="file-info-title" maxWidthClass="w-[580px]">
      {/* Header (`31742` / `42279`) */}
      <div className="min-h-[57px] px-[18px] py-[14px] bg-[#18181B] border-b border-[#1E1E22] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span
            className={`w-7 h-7 rounded-[7px] border border-[#242429] flex items-center justify-center ${
              isSingleStream
                ? 'bg-[#451A03] text-[#FBBF24]'
                : 'bg-[#172554] text-[#60A5FA]'
            }`}
          >
            <Download size={14} strokeWidth={1.8} />
          </span>
          <h1 id="file-info-title" className="text-[14px] font-semibold text-[#F4F4F5]">
            Download File Info
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="w-[26px] h-[26px] rounded-[6px] flex items-center justify-center text-[#8B8B94] hover:text-[#F4F4F5] hover:bg-[#27272D]"
        >
          <X size={13} />
        </button>
      </div>

      {/* Body */}
      <div className="p-5 flex flex-col gap-4">
        {/* Top File Summary Card (`31742` identity) */}
        <div className="rounded-[12px] bg-[#18181B] border border-[#242429] p-[14px] flex items-center gap-3.5">
          <FileTypeBadge category={category} size="hero" />
          <div className="flex flex-col gap-1.5 min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="h-6 px-2 rounded-[6px] bg-[#232329] border border-[#6C6C75] text-[11px] font-medium text-[#A1A1AA] inline-flex items-center">
                {category}
              </span>
              <span className="h-6 px-2 rounded-[6px] bg-[#232329] border border-[#6C6C75] font-mono text-[11px] text-[#A1A1AA] inline-flex items-center">
                {totalSize > 0 ? formatBytes(totalSize) : 'Size Unknown'}
              </span>
              <StatusBadge
                status={isSingleStream ? 'paused' : 'completed'}
                label={isSingleStream ? 'Single Stream Only' : 'Direct Resume Supported'}
                showDot
              />
            </div>
            <input
              type="text"
              aria-label="Filename"
              value={filename}
              onChange={(e) => {
                setFilename(e.target.value);
                setSavePath(buildDestPath(category, e.target.value, customDir));
              }}
              className="w-full bg-transparent text-[13.5px] font-semibold text-[#F4F4F5] focus:outline-none truncate"
            />
          </div>
        </div>

        {/* Source URL */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-[#A1A1AA]">Source URL</span>
            {isProbing && (
              <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#60A5FA]">
                <Loader2 size={11} className="animate-spin" />
                <span>Inspecting server headers…</span>
              </span>
            )}
          </div>
          <div className="h-[34px] rounded-[8px] bg-[#141416] border border-[#71717A] px-3 flex items-center gap-2">
            <Lock size={12} className="text-[#8B8B94] shrink-0" />
            <span className="flex-1 font-mono text-[12px] text-[#A1A1AA] truncate">{url}</span>
            <button
              type="button"
              onClick={() => void handleCopyUrl()}
              title="Copy URL"
              aria-label="Copy URL"
              className="text-[#8B8B94] hover:text-[#F4F4F5] p-1 rounded shrink-0"
            >
              {copiedUrl ? <Check size={12} className="text-[#10B981]" /> : <Copy size={12} />}
            </button>
          </div>
        </div>

        {/* Category + Save To Row */}
        <div className="grid grid-cols-1 sm:grid-cols-[164px_1fr] gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="file-info-cat" className="text-[12px] font-medium text-[#A1A1AA]">
              Category
            </label>
            <Select
              id="file-info-cat"
              ariaLabel="Category"
              value={category}
              onChange={(val) => handleCategoryChange(val)}
              options={CATEGORY_LIST.map((cat) => ({ value: cat, label: cat }))}
              className="h-[34px] w-full"
            />
          </div>

          <div className="flex flex-col gap-1.5 min-w-0">
            <label htmlFor="file-info-path" className="text-[12px] font-medium text-[#A1A1AA]">
              Save To
            </label>
            <div
              className={`h-[34px] rounded-[8px] bg-[#141416] border px-3 flex items-center gap-2 transition-colors ${
                isInsufficientDisk
                  ? 'border-[#EF4444]'
                  : 'border-[#71717A] focus-within:border-[#3B82F6]'
              }`}
            >
              <input
                id="file-info-path"
                type="text"
                value={savePath}
                onChange={(e) => setSavePath(e.target.value)}
                className="flex-1 bg-transparent font-mono text-[12px] text-[#F4F4F5] focus:outline-none min-w-0"
              />
              <button
                type="button"
                onClick={() => void handleBrowseFolder()}
                title="Browse folder"
                aria-label="Browse folder"
                className="text-[#8B8B94] hover:text-[#F4F4F5] p-1 rounded shrink-0"
              >
                <FolderOpen size={13} />
              </button>
            </div>
          </div>
        </div>

        {/* Optional Target Queue Selector when multiple queues exist */}
        {queues.length > 1 && (
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="file-info-queue" className="text-[12px] font-medium text-[#A1A1AA]">
              Target Queue
            </label>
            <Select
              id="file-info-queue"
              ariaLabel="Target Queue"
              value={selectedQueueId}
              onChange={(val) => setSelectedQueueId(val)}
              options={queues.map((q) => ({ value: q.id, label: q.name }))}
              className="h-8 min-w-[140px]"
              align="right"
            />
          </div>
        )}

        {/* `06R` Pre-flight Disk Warning Banner (`42279` DiskWarning) */}
        {isInsufficientDisk && freeDiskBytes !== null && (
          <div className="rounded-[10px] bg-[#3F1518] border border-[#EF4444] px-3 py-2.5 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-[12px] text-[#FCA5A5] min-w-0">
              <HardDrive size={14} className="text-[#F87171] shrink-0" />
              <span className="truncate">
                Requires {formatBytes(totalSize)} · Only {formatBytes(freeDiskBytes)} free on{' '}
                {driveLabel}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleBrowseFolder()}
              className="h-[28px] px-2.5 rounded-[8px] bg-[#18181B] border border-[#52525B] hover:border-[#71717A] text-[#F4F4F5] text-[11.5px] font-medium flex items-center gap-1.5 shrink-0 transition-colors"
            >
              <FolderOpen size={12} />
              <span>Change Folder</span>
            </button>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-[18px] py-3 bg-[#18181B] border-t border-[#1E1E22] flex items-center justify-between gap-3 flex-wrap">
        <label className="flex items-center gap-2 text-[12px] text-[#A1A1AA] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={openFolderOnFinish}
            onChange={(e) => setOpenFolderOnFinish(e.target.checked)}
            className="w-4 h-4 rounded accent-[#2563EB]"
          />
          <span>Open folder on finish</span>
        </label>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={isInsufficientDisk}
            onClick={() => handleStart(true)}
            className="rheow-btn-ghost h-8 px-3 text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-45"
          >
            <Clock size={12} />
            <span>Download Later</span>
          </button>
          <button
            type="button"
            disabled={isInsufficientDisk}
            onClick={() => handleStart(isQueueMode)}
            className={`h-8 px-4 rounded-[8px] text-[12px] font-medium flex items-center gap-1.5 ${
              isInsufficientDisk
                ? 'bg-[#1E293B] border border-[#334155] text-[#94A3B8] cursor-not-allowed'
                : 'rheow-btn-primary'
            }`}
          >
            <Download size={12} />
            <span>
              {isQueueMode
                ? 'Add to Queue'
                : isSingleStream
                ? 'Start Single-Stream'
                : 'Start Download'}
            </span>
          </button>
        </div>
      </div>
    </ModalDialog>
  );
};
