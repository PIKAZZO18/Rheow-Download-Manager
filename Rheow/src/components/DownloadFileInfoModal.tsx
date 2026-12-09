import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Check,
  Clock,
  Copy,
  Download,
  Folder,
  FolderOpen,
  Globe,
  HardDrive,
  Lock,
} from 'lucide-react';
import { nativeBridge } from '../lib/native-bridge';
import type { BrowserAddDownloadPayload, DownloadCategory } from '../types/download';
import {
  resolveCategoryPathPreview,
  type QueueRecord,
} from '../types/settings';
import { formatBytes } from '../utils/format';
import { Button } from './ui/Button';
import { Checkbox } from './ui/Checkbox';
import { FileTypeBadge } from './ui/FileTypeBadge';
import { ModalDialog, ModalFooter, ModalHeader } from './ui/ModalDialog';
import { Select } from './ui/Select';
import { StatusBadge } from './ui/StatusBadge';

export interface DownloadFileInfoDiskWarning {
  requiredBytes: number;
  freeBytes: number;
  driveLabel: string;
}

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
  initialData?: BrowserAddDownloadPayload | null;
  initialCategoryLabel?: string;
  initialProbing?: boolean;
  initialSupportsRange?: boolean;
  initialSizeUnknown?: boolean;
  initialOpenFolderOnFinish?: boolean;
  initialDiskWarning?: DownloadFileInfoDiskWarning | null;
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
  return match ?? 'Other';
}

function guessCategoryFromFilename(name: string): DownloadCategory {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'tgz'].includes(ext)) return 'Compressed';
  if (['exe', 'msi', 'dmg', 'pkg', 'deb', 'rpm', 'apk', 'iso'].includes(ext)) return 'Programs';
  if (['mp4', 'mkv', 'avi', 'mov', 'webm', 'flv', 'wmv'].includes(ext)) return 'Video';
  if (['pdf', 'docx', 'doc', 'xlsx', 'xls', 'pptx', 'txt', 'epub'].includes(ext)) {
    return 'Documents';
  }
  if (['mp3', 'flac', 'wav', 'aac', 'ogg', 'm4a'].includes(ext)) return 'Music';
  return 'Other';
}

function deriveFilenameFromUrl(url: string): string {
  try {
    const u = new URL(url);
    const seg = u.pathname.split('/').filter(Boolean).pop();
    if (seg) return decodeURIComponent(seg);
  } catch {
    // Ignore invalid URL
  }
  return 'download.bin';
}

function formatBadgeBytes(bytes: number): string {
  if (bytes <= 0) return 'Size Unknown';
  const formatted = formatBytes(bytes);
  return formatted.replace(/\.00\s+(MB|GB|TB)$/, ' $1');
}

type DownloadFileInfoBodyProps = Omit<DownloadFileInfoModalProps, 'isOpen'>;

const DownloadFileInfoBody: React.FC<DownloadFileInfoBodyProps> = ({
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
  initialCategoryLabel,
  initialProbing,
  initialSupportsRange,
  initialSizeUnknown,
  initialOpenFolderOnFinish,
  initialDiskWarning = null,
  onStartDownload,
}) => {
  const url = initialData?.url ?? '';
  const resolvedInitName = initialData?.filename || deriveFilenameFromUrl(url);
  const guessedCat = guessCategoryFromFilename(resolvedInitName);

  const isDeterministicPreset =
    initialProbing !== undefined ||
    initialSupportsRange !== undefined ||
    initialSizeUnknown !== undefined ||
    initialDiskWarning !== null;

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

  const [filename, setFilename] = useState(resolvedInitName);
  const [category, setCategory] = useState<DownloadCategory>(guessedCat);
  const [savePath, setSavePath] = useState(
    () => initialData?.destinationPath || buildDestPath(guessedCat, resolvedInitName, null)
  );
  const [customDir, setCustomDir] = useState<string | null>(null);
  const [totalSize, setTotalSize] = useState<number>(
    initialSizeUnknown ? -1 : (initialData?.totalSize ?? 0)
  );
  const [supportsRange, setSupportsRange] = useState<boolean>(initialSupportsRange ?? true);
  const [etag, setEtag] = useState<string | undefined>();
  const [lastModified, setLastModified] = useState<string | undefined>();
  const [isProbing, setIsProbing] = useState<boolean>(
    isDeterministicPreset ? (initialProbing ?? false) : Boolean(url)
  );
  const [openFolderOnFinish, setOpenFolderOnFinish] = useState<boolean>(
    initialOpenFolderOnFinish ?? openFolderOnFinishDefault
  );
  const [selectedQueueId, setSelectedQueueId] = useState(defaultQueueId);
  const [freeDiskBytes, setFreeDiskBytes] = useState<number | null>(
    initialDiskWarning ? initialDiskWarning.freeBytes : null
  );
  const [diskWarningOverride, setDiskWarningOverride] =
    useState<DownloadFileInfoDiskWarning | null>(initialDiskWarning);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const probeIdRef = useRef(0);

  useEffect(() => {
    if (!url || isDeterministicPreset) return;
    const myId = ++probeIdRef.current;

    const runProbe = async () => {
      try {
        const res = await nativeBridge.probeDownload({
          url,
          cookie: initialData?.cookie ?? null,
          referer: initialData?.referer ?? null,
          timeoutSeconds: connectionTimeoutSeconds,
        });
        if (probeIdRef.current !== myId) return;
        const nextName = initialData?.filename || res.filename || resolvedInitName;
        const nextCat = normalizeCategory(res.category);
        setFilename(nextName);
        setCategory(nextCat);
        setTotalSize(res.total_size || 0);
        setSupportsRange(res.supports_range !== false);
        setEtag(res.etag ?? undefined);
        setLastModified(res.last_modified ?? undefined);
        if (!initialData?.destinationPath) {
          try {
            const defaultDest = await nativeBridge.getDefaultDestination({
              category: nextCat,
              filename: nextName,
              basePath: defaultDownloadPath || null,
              categorySubfolders: categorySubfolders ?? null,
            });
            if (probeIdRef.current === myId) {
              setSavePath(defaultDest);
            }
          } catch {
            if (probeIdRef.current === myId) {
              setSavePath(buildDestPath(nextCat, nextName, null));
            }
          }
        }
      } catch {
        // Preserve initial values on probe error
      } finally {
        if (probeIdRef.current === myId) setIsProbing(false);
      }
    };

    void runProbe();
  }, [
    url,
    isDeterministicPreset,
    resolvedInitName,
    initialData?.filename,
    initialData?.destinationPath,
    initialData?.cookie,
    initialData?.referer,
    connectionTimeoutSeconds,
    defaultDownloadPath,
    categorySubfolders,
    buildDestPath,
  ]);

  useEffect(() => {
    if (!savePath || diskWarningOverride) return;
    let active = true;
    const dirOnly = savePath.replace(/[\\/][^\\/]+$/, '') || savePath;
    nativeBridge
      .getFreeDiskSpace(dirOnly)
      .then((free) => {
        if (active) setFreeDiskBytes(free);
      })
      .catch(() => {
        if (active) setFreeDiskBytes(null);
      });
    return () => {
      active = false;
    };
  }, [savePath, diskWarningOverride]);

  const effectiveRequiredBytes = diskWarningOverride?.requiredBytes ?? totalSize;
  const effectiveFreeBytes = diskWarningOverride?.freeBytes ?? (savePath ? freeDiskBytes : null);
  const isInsufficientDisk =
    effectiveFreeBytes !== null &&
    effectiveRequiredBytes > 0 &&
    effectiveFreeBytes < effectiveRequiredBytes;
  const isSingleStream = !supportsRange;
  const isSizeUnknown = Boolean(initialSizeUnknown) || totalSize <= 0;
  const driveMatch = savePath.match(/^([A-Za-z]:)/);
  const driveLabel =
    diskWarningOverride?.driveLabel ?? (driveMatch ? `OS (${driveMatch[1]})` : 'target drive');

  const handleBrowseFolder = async () => {
    try {
      const selected = await nativeBridge.pickDestinationFolder();
      if (typeof selected === 'string' && selected.trim()) {
        setDiskWarningOverride(null);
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
      try {
        await nativeBridge.copyTextToClipboard(url);
      } catch {
        await navigator.clipboard.writeText(url);
      }
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1600);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleStart = (downloadLater: boolean) => {
    if (isInsufficientDisk) return;
    onStartDownload({
      url,
      filename: filename.trim() || deriveFilenameFromUrl(url),
      category,
      destinationPath: savePath,
      totalSize: totalSize > 0 ? totalSize : 0,
      segmentCount: supportsRange ? defaultSegmentCount : 1,
      openFolderOnFinish,
      cookie: initialData?.cookie ?? undefined,
      referer: initialData?.referer ?? undefined,
      etag,
      lastModified,
      downloadLater,
      supportsRange,
      queueId: selectedQueueId,
    });
    onClose();
  };

  const categoryOptions = CATEGORY_LIST.map((cat) => ({
    value: cat,
    label: cat === category && initialCategoryLabel ? initialCategoryLabel : cat,
  }));

  return (
    <>
      <ModalHeader
        title="Download File Info"
        titleId="file-info-title"
        icon={<Download size={14} strokeWidth={1.8} />}
        iconTone={isSingleStream ? 'amber' : 'blue'}
        onClose={onClose}
        className="py-[14px]"
      />

      <div className="p-5 flex flex-col gap-[14px]">
        <div className="rounded-lg bg-bg-card border border-border-default p-[14px] flex items-center gap-[14px]">
          <FileTypeBadge category={category} size="hero" />
          <div className="flex flex-col gap-1.5 min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="h-6 px-2 rounded-sm bg-bg-muted border border-badge-neutral-border text-[11px] font-medium text-text-secondary inline-flex items-center leading-none">
                {category}
              </span>
              <span className="h-6 px-2 rounded-sm bg-bg-muted border border-badge-neutral-border text-[11px] font-medium text-text-secondary inline-flex items-center leading-none tabular-nums">
                {isSizeUnknown ? 'Size Unknown' : formatBadgeBytes(totalSize)}
              </span>
              <StatusBadge
                status={isSingleStream ? 'paused' : 'completed'}
                label={isSingleStream ? 'Single Stream Only' : 'Direct Resume Supported'}
                showDot={false}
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
              className="w-full bg-transparent text-[14px] font-semibold leading-[19px] text-text-primary focus:outline-none truncate select-text"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium leading-[16px] text-text-secondary">
              Source URL
            </span>
            {isProbing && (
              <span className="text-[12px] font-medium leading-[16px] text-accent-text">
                Inspecting server headers…
              </span>
            )}
          </div>
          <div className="h-[34px] rounded-md bg-bg-canvas border border-border-input px-3 flex items-center gap-2">
            {isProbing || !url.toLowerCase().startsWith('https://') ? (
              <Globe
                size={13}
                strokeWidth={1.8}
                className="text-text-muted shrink-0"
                aria-hidden="true"
              />
            ) : (
              <Lock
                size={13}
                strokeWidth={1.8}
                className="text-text-muted shrink-0"
                aria-hidden="true"
              />
            )}
            <span className="flex-1 font-mono text-[12px] text-text-primary truncate select-text">
              {url}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyUrl()}
              title="Copy URL"
              aria-label="Copy URL"
              className="text-text-muted hover:text-text-primary rounded-xs transition-colors shrink-0 inline-flex items-center justify-center"
            >
              {copiedUrl ? (
                <Check size={13} strokeWidth={2} className="text-status-success" aria-hidden="true" />
              ) : (
                <Copy size={13} strokeWidth={1.8} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[170px_1fr] gap-3">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="file-info-cat"
              className="text-[12px] font-medium leading-[16px] text-text-secondary"
            >
              Category
            </label>
            <Select
              id="file-info-cat"
              ariaLabel="Category"
              value={category}
              onChange={(val) => handleCategoryChange(val)}
              options={categoryOptions}
              className="h-[34px] w-full"
            />
          </div>

          <div className="flex flex-col gap-1.5 min-w-0">
            <label
              htmlFor="file-info-path"
              className="text-[12px] font-medium leading-[16px] text-text-secondary"
            >
              Save To
            </label>
            <div
              className={`h-[34px] rounded-md bg-bg-canvas border px-3 flex items-center gap-2 transition-colors ${
                isInsufficientDisk
                  ? 'border-status-danger'
                  : 'border-border-input focus-within:border-accent-primary'
              }`}
            >
              <input
                id="file-info-path"
                type="text"
                value={savePath}
                onChange={(e) => {
                  setDiskWarningOverride(null);
                  setSavePath(e.target.value);
                }}
                className="flex-1 bg-transparent font-mono text-[12px] text-text-primary focus:outline-none min-w-0 select-text"
              />
              <button
                type="button"
                onClick={() => void handleBrowseFolder()}
                title="Browse folder"
                aria-label="Browse folder"
                className="text-text-muted hover:text-text-primary rounded-xs transition-colors shrink-0 inline-flex items-center justify-center"
              >
                <Folder size={13} strokeWidth={1.8} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {isQueueMode && queues.length > 1 && (
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="file-info-queue"
              className="text-[12px] font-medium text-text-secondary"
            >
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

        {isInsufficientDisk && effectiveFreeBytes !== null && (
          <div
            role="alert"
            className="rounded-[10px] bg-surface-danger-subtle border border-border-danger-subtle px-3 py-2.5 flex items-center justify-between gap-2.5"
          >
            <div className="flex items-center gap-2 text-[12px] font-normal text-ink-danger-light min-w-0">
              <HardDrive
                size={14}
                strokeWidth={1.8}
                className="text-ink-danger-bright shrink-0"
                aria-hidden="true"
              />
              <span className="truncate tabular-nums">
                Requires {formatBytes(effectiveRequiredBytes)} · Only{' '}
                {formatBytes(effectiveFreeBytes)} free on {driveLabel}
              </span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleBrowseFolder()}
              leftIcon={<FolderOpen size={13} strokeWidth={1.8} aria-hidden="true" />}
              className="h-7 rounded-md pl-[11px] pr-[13px] text-[12px]"
            >
              Change Folder
            </Button>
          </div>
        )}
      </div>

      <ModalFooter align="between">
        <Checkbox
          id="file-info-open-folder"
          checked={openFolderOnFinish}
          onChange={setOpenFolderOnFinish}
          label="Open folder on finish"
          className="p-1"
        />

        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="md"
            disabled={isInsufficientDisk}
            onClick={() => handleStart(true)}
            leftIcon={<Clock size={13} strokeWidth={1.8} aria-hidden="true" />}
            style={
              isInsufficientDisk
                ? {
                    background: 'var(--tok-btn-disabled-bg)',
                    borderColor: 'var(--tok-border-zinc)',
                    color: 'var(--tok-btn-disabled-text)',
                    opacity: 1,
                  }
                : undefined
            }
          >
            Download Later
          </Button>
          <Button
            variant="primary"
            size="md"
            disabled={isInsufficientDisk}
            onClick={() => handleStart(isQueueMode)}
            leftIcon={<Download size={13} strokeWidth={1.8} aria-hidden="true" />}
            style={
              isInsufficientDisk
                ? {
                    background: 'var(--tok-btn-primary-disabled-bg)',
                    borderColor: 'var(--tok-btn-primary-disabled-border)',
                    color: 'var(--tok-btn-primary-disabled-text)',
                    boxShadow: 'none',
                    opacity: 1,
                  }
                : undefined
            }
          >
            {isQueueMode ? 'Add to Queue' : 'Start Download'}
          </Button>
        </div>
      </ModalFooter>
    </>
  );
};

/**
 * `DownloadFileInfoModal` matching FigCraft `06B` (`31416`), `06M` (`36354`), and `06R` (`42005`).
 */
export const DownloadFileInfoModal: React.FC<DownloadFileInfoModalProps> = ({
  isOpen,
  ...props
}) => {
  if (!isOpen) return null;

  const resetKey = [
    props.initialData?.url ?? '',
    props.initialData?.filename ?? '',
    props.initialData?.destinationPath ?? '',
    String(props.initialProbing ?? ''),
    String(props.initialSupportsRange ?? ''),
    String(props.initialSizeUnknown ?? ''),
    String(props.initialOpenFolderOnFinish ?? ''),
    String(props.initialDiskWarning?.freeBytes ?? ''),
  ].join('|');

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={props.onClose}
      titleId="file-info-title"
      maxWidthClass="w-[580px]"
    >
      <DownloadFileInfoBody key={resetKey} {...props} />
    </ModalDialog>
  );
};
