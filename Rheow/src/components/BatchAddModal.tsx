import React, { useState, useEffect, useRef } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ClipboardPaste,
  Clock,
  Download,
  FolderOpen,
  ListPlus,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import { nativeBridge } from '../lib/native-bridge';
import type { BatchDownloadItem, DownloadCategory } from '../types/download';
import { normalizeDownloadCategory } from '../types/download';
import {
  resolveCategoryPathPreview,
  sanitizeDownloadFilename,
  type QueueRecord,
} from '../types/settings';
import { formatBytes, truncateFileName } from '../utils/format';
import { Button } from './ui/Button';
import { Checkbox } from './ui/Checkbox';
import { FileTypeBadge } from './ui/FileTypeBadge';
import { ModalDialog, ModalFooter, ModalHeader } from './ui/ModalDialog';
import { Select } from './ui/Select';

export interface BatchItem {
  id: string;
  url: string;
  filename: string;
  category: DownloadCategory;
  totalSize: number;
  supportsRange: boolean;
  destinationPath: string;
  status: 'idle' | 'probing' | 'ready' | 'error';
  errorMessage?: string;
  selected: boolean;
  referer?: string | null;
  etag?: string;
  lastModified?: string;
}

export interface BatchAddModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultDownloadPath?: string;
  categorySubfolders?: Record<string, string>;
  defaultSegmentCount?: number;
  connectionTimeoutSeconds?: number;
  initialUrls?: string[];
  initialReferer?: string | null;
  initialStep?: 'input' | 'review';
  initialSaveFolder?: string;
  initialItems?: BatchDownloadItem[];
  queues?: QueueRecord[];
  defaultQueueId?: string;
  showQueueSelector?: boolean;
  onConfirmBatch: (
    items: BatchItem[],
    startImmediately: boolean,
    queueId: string
  ) => Promise<void>;
}

function parseUrls(text: string): string[] {
  const urlRegex = /(https?:\/\/[^\s<>"']+)/gi;
  const matches = text.match(urlRegex) ?? [];
  const cleaned = matches.map((u) => u.replace(/[.,;:)\]]+$/, ''));
  return Array.from(new Set(cleaned));
}

function guessCategory(filename: string): DownloadCategory {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'tgz'].includes(ext)) return 'Compressed';
  if (['exe', 'msi', 'dmg', 'pkg', 'deb', 'rpm', 'apk', 'iso'].includes(ext)) return 'Programs';
  if (['mp4', 'mkv', 'avi', 'mov', 'webm', 'flv', 'wmv'].includes(ext)) return 'Video';
  if (['pdf', 'docx', 'doc', 'xlsx', 'xls', 'pptx', 'txt', 'epub'].includes(ext)) {
    return 'Documents';
  }
  if (['mp3', 'flac', 'wav', 'aac', 'ogg', 'm4a'].includes(ext)) return 'Music';
  return 'Other';
}

function filenameFromUrl(url: string): string {
  try {
    const u = new URL(url);
    const seg = u.pathname.split('/').filter(Boolean).pop();
    if (seg) return sanitizeDownloadFilename(decodeURIComponent(seg));
  } catch {
    // Ignore invalid URL
  }
  return 'download.bin';
}

function formatBatchSize(bytes: number): string {
  return formatBytes(bytes).replace(/\.00\s+(MB|GB|TB)$/, '.0 $1');
}

function mapPresetBatchItems(presetItems: BatchDownloadItem[]): BatchItem[] {
  return presetItems.map((it) => ({
    id: it.id,
    url: it.url,
    filename: it.filename,
    category: it.category,
    totalSize: it.totalSize,
    supportsRange: it.supportsRange !== false,
    destinationPath: it.destinationPath,
    status: it.probing ? 'probing' : 'ready',
    selected: it.selected,
    etag: it.etag ?? undefined,
    lastModified: it.lastModified ?? undefined,
  }));
}

type BatchAddModalInnerProps = Omit<BatchAddModalProps, 'isOpen'>;

const BatchAddModalInner: React.FC<BatchAddModalInnerProps> = ({
  onClose,
  defaultDownloadPath = '',
  categorySubfolders,
  connectionTimeoutSeconds = 30,
  initialUrls,
  initialReferer = null,
  initialStep = 'input',
  initialSaveFolder,
  initialItems,
  queues = [],
  defaultQueueId = 'main',
  showQueueSelector = false,
  onConfirmBatch,
}) => {
  const [step, setStep] = useState<'input' | 'review'>(initialStep);
  const [rawText, setRawText] = useState(() =>
    initialUrls && initialUrls.length > 0 ? initialUrls.join('\n') : ''
  );
  const [items, setItems] = useState<BatchItem[]>(() =>
    initialStep === 'review' && initialItems && initialItems.length > 0
      ? mapPresetBatchItems(initialItems)
      : []
  );
  const [customBasePath, setCustomBasePath] = useState<string>(initialSaveFolder ?? '');
  const [selectedQueueId, setSelectedQueueId] = useState(defaultQueueId);
  const [freeDiskBytes, setFreeDiskBytes] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const customBasePathRef = useRef<string>(initialSaveFolder ?? '');
  const probeSessionRef = useRef<number>(0);

  useEffect(() => {
    customBasePathRef.current = customBasePath;
  }, [customBasePath]);

  useEffect(() => {
    if (step !== 'input') return;
    const timer = window.setTimeout(() => textareaRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [step]);

  const targetDir = customBasePath || defaultDownloadPath || 'C:\\Users\\USER\\Downloads\\Rheow';

  useEffect(() => {
    if (step !== 'review') return;
    let active = true;
    nativeBridge
      .getFreeDiskSpace(targetDir)
      .then((free) => {
        if (active) setFreeDiskBytes(free);
      })
      .catch(() => {
        if (active) setFreeDiskBytes(null);
      });
    return () => {
      active = false;
    };
  }, [step, targetDir]);

  const detectedUrls = parseUrls(rawText);

  const buildPath = (cat: DownloadCategory, name: string, baseOverride?: string) => {
    const safeName = sanitizeDownloadFilename(name);
    const base = baseOverride !== undefined ? baseOverride : customBasePathRef.current;
    if (base) {
      return `${base.replace(/[\\/]+$/, '')}\\${safeName}`;
    }
    return resolveCategoryPathPreview(
      defaultDownloadPath || 'C:\\Users\\USER\\Downloads\\Rheow',
      cat,
      safeName,
      categorySubfolders
    );
  };

  const handlePasteClipboard = async () => {
    try {
      let clip = '';
      try {
        clip = await nativeBridge.readClipboardText();
      } catch {
        clip = await navigator.clipboard.readText();
      }
      if (clip) {
        setRawText((prev) => (prev.trim() ? `${prev.trim()}\n${clip}` : clip));
      }
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleImportTxt = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (content) {
        setRawText((prev) => (prev.trim() ? `${prev.trim()}\n${content}` : content));
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleReviewAndProbe = async () => {
    if (detectedUrls.length === 0) return;
    const sessionId = ++probeSessionRef.current;
    const initialEntries: BatchItem[] = detectedUrls.map((url, idx) => {
      const name = filenameFromUrl(url);
      const cat = guessCategory(name);
      return {
        id: `batch-${idx}-${Date.now()}`,
        url,
        filename: name,
        category: cat,
        totalSize: 0,
        supportsRange: true,
        destinationPath: buildPath(cat, name),
        status: 'probing',
        selected: true,
        referer: initialReferer ?? null,
      };
    });
    setItems(initialEntries);
    setStep('review');

    await Promise.all(
      initialEntries.map(async (entry) => {
        try {
          const res = await nativeBridge.probeDownload({
            url: entry.url,
            cookie: null,
            referer: initialReferer ?? null,
            timeoutSeconds: connectionTimeoutSeconds,
          });
          if (probeSessionRef.current !== sessionId) return;
          const resolvedName = sanitizeDownloadFilename(res.filename || entry.filename);
          const cat = normalizeDownloadCategory(res.category || entry.category);
          setItems((prev) =>
            prev.map((it) =>
              it.id === entry.id
                ? {
                    ...it,
                    filename: resolvedName,
                    category: cat,
                    totalSize: res.total_size || 0,
                    supportsRange: res.supports_range !== false,
                    destinationPath: buildPath(cat, resolvedName),
                    referer: initialReferer ?? null,
                    etag: res.etag ?? undefined,
                    lastModified: res.last_modified ?? undefined,
                    status: 'ready',
                    errorMessage: undefined,
                  }
                : it
            )
          );
        } catch (err) {
          if (probeSessionRef.current !== sessionId) return;
          const message =
            err instanceof Error && err.message.trim()
              ? err.message
              : typeof err === 'string' && err.trim()
                ? err
                : 'Probe failed';
          setItems((prev) =>
            prev.map((it) =>
              it.id === entry.id
                ? { ...it, status: 'error', selected: false, errorMessage: message }
                : it
            )
          );
        }
      })
    );
  };

  const handleChangeFolder = async () => {
    try {
      const selected = await nativeBridge.pickDestinationFolder();
      if (typeof selected === 'string' && selected.trim()) {
        customBasePathRef.current = selected;
        setCustomBasePath(selected);
        setItems((prev) =>
          prev.map((it) => ({
            ...it,
            destinationPath: buildPath(it.category, it.filename, selected),
          }))
        );
      }
    } catch {
      // Ignore outside Tauri
    }
  };

  const toggleItemSelection = (id: string) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, selected: !it.selected } : it))
    );
  };

  const selectedItems = items.filter((it) => it.selected);
  const hasSelectedProbing = selectedItems.some((it) => it.status === 'probing');
  const selectedTotalBytes = selectedItems.reduce((sum, it) => sum + (it.totalSize || 0), 0);
  const isInsufficientDisk =
    freeDiskBytes !== null && selectedTotalBytes > 0 && freeDiskBytes < selectedTotalBytes;

  const handleConfirm = async (startImmediately: boolean) => {
    if (selectedItems.length === 0 || isInsufficientDisk || hasSelectedProbing) return;
    setSubmitting(true);
    try {
      await onConfirmBatch(selectedItems, startImmediately, selectedQueueId);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleBackToInput = () => {
    probeSessionRef.current += 1;
    setStep('input');
  };

  return (
    <ModalDialog
      isOpen
      onClose={onClose}
      titleId="batch-add-title"
      maxWidthClass={step === 'review' ? 'w-[700px]' : 'w-[640px]'}
    >
      <ModalHeader
        title={step === 'input' ? 'Add Batch Downloads' : 'Review Batch Downloads'}
        titleId="batch-add-title"
        icon={<ListPlus size={14} strokeWidth={1.8} />}
        iconTone="blue"
        onClose={onClose}
        className="py-[14px]"
      />

      {step === 'input' ? (
        <>
          <div className="p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void handlePasteClipboard()}
                  leftIcon={<ClipboardPaste size={13} strokeWidth={1.8} aria-hidden="true" />}
                  className="h-[30px] rounded-md pl-[11px] pr-[13px] text-[12px]"
                >
                  Paste Clipboard
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  leftIcon={<Upload size={13} strokeWidth={1.8} aria-hidden="true" />}
                  className="h-[30px] rounded-md pl-[11px] pr-[13px] text-[12px]"
                >
                  Import .txt
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.csv,text/plain"
                  className="hidden"
                  onChange={handleImportTxt}
                />
              </div>

              <button
                type="button"
                disabled={!rawText.trim()}
                onClick={() => setRawText('')}
                className="h-[30px] pl-[11px] pr-[13px] rounded-md text-[12px] font-medium text-text-secondary hover:text-text-primary hover:bg-bg-hover inline-flex items-center gap-1.5 transition-colors disabled:opacity-40"
              >
                <Trash2 size={13} strokeWidth={1.8} aria-hidden="true" />
                <span>Clear All</span>
              </button>
            </div>

            <textarea
              ref={textareaRef}
              aria-label="Download URLs"
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={
                'https://releases.ubuntu.com/24.04/ubuntu-24.04.1-desktop-amd64.iso\nhttps://dl.google.com/go/go1.23.2.windows-amd64.zip'
              }
              className="w-full h-[190px] rounded-[10px] bg-bg-canvas border border-accent-primary focus:border-accent-primary p-[14px] font-mono text-[12px] leading-[19px] text-text-primary placeholder:text-border-input focus:outline-none resize-none custom-scrollbar select-text"
            />
          </div>

          <ModalFooter align="between">
            <span className="h-6 px-2 rounded-sm bg-bg-muted border border-border-zinc text-[11px] font-medium text-text-zinc-200 inline-flex items-center leading-none tabular-nums">
              {detectedUrls.length} URL{detectedUrls.length === 1 ? '' : 's'} detected
            </span>

            <div className="flex items-center gap-3">
              <Button variant="ghost" size="md" onClick={onClose} className="px-3">
                Cancel
              </Button>
              <Button
                variant="primary"
                size="md"
                disabled={detectedUrls.length === 0}
                onClick={() => void handleReviewAndProbe()}
                leftIcon={<ArrowRight size={13} strokeWidth={2} aria-hidden="true" />}
              >
                Review &amp; Probe ({detectedUrls.length})
              </Button>
            </div>
          </ModalFooter>
        </>
      ) : (
        <>
          <div className="p-5 flex flex-col gap-3">
            <div className="h-[44px] rounded-[10px] bg-bg-card border border-border-default px-3 py-2 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <FolderOpen
                  size={13}
                  strokeWidth={1.8}
                  className="text-text-muted shrink-0"
                  aria-hidden="true"
                />
                <span className="font-mono text-[11px] text-text-primary truncate select-text">
                  {targetDir}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {showQueueSelector && queues.length > 1 && (
                  <Select
                    ariaLabel="Target Queue"
                    value={selectedQueueId}
                    onChange={(val) => setSelectedQueueId(val)}
                    options={queues.map((q) => ({ value: q.id, label: q.name }))}
                    className="h-[26px] min-w-[110px]"
                    align="right"
                  />
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleChangeFolder()}
                  className="h-[26px] px-3 rounded-md text-[12px]"
                >
                  Change Folder
                </Button>
              </div>
            </div>

            {isInsufficientDisk && freeDiskBytes !== null && (
              <div
                role="alert"
                className="rounded-[10px] bg-surface-danger-subtle border border-border-danger-subtle px-3 py-2.5 flex items-center gap-2 text-[12px] text-ink-danger-light"
              >
                <AlertCircle
                  size={13}
                  strokeWidth={1.8}
                  className="text-ink-danger-bright shrink-0"
                  aria-hidden="true"
                />
                <span className="tabular-nums">
                  Selected files require {formatBytes(selectedTotalBytes)}, only{' '}
                  {formatBytes(freeDiskBytes)} available.
                </span>
              </div>
            )}

            <div className="rounded-[10px] bg-bg-canvas border border-border-default divide-y divide-border-divider max-h-[250px] overflow-y-auto custom-scrollbar">
              {items.map((item) => (
                <div
                  key={item.id}
                  onClick={() => toggleItemSelection(item.id)}
                  className={`min-h-[43px] px-3 py-2 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                    item.selected ? 'bg-bg-popover' : 'bg-transparent hover:bg-bg-card'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className="w-6 h-6 inline-flex items-center justify-center shrink-0">
                      <Checkbox
                        checked={item.selected}
                        onChange={() => toggleItemSelection(item.id)}
                        ariaLabel={`Select ${item.filename}`}
                        stopPropagation
                      />
                    </span>
                    <FileTypeBadge category={item.category} size="row" />
                    <div className="flex flex-col min-w-0 flex-1">
                      <span
                        className={`text-[13px] font-normal truncate ${
                          item.status === 'error'
                            ? 'text-ink-danger-light'
                            : item.selected
                              ? 'text-text-primary'
                              : 'text-text-muted'
                        }`}
                      >
                        {truncateFileName(item.filename, 46)}
                      </span>
                      {item.status === 'error' && item.errorMessage && (
                        <span
                          className="text-[11px] text-ink-danger-bright truncate"
                          title={item.errorMessage}
                        >
                          {item.errorMessage}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-[14px] shrink-0">
                    <span className="h-6 px-2 rounded-sm bg-bg-muted border border-badge-neutral-border text-[11px] font-medium text-text-secondary inline-flex items-center leading-none">
                      {item.category}
                    </span>
                    <span className="font-mono text-[12px] text-text-secondary text-right tabular-nums whitespace-nowrap">
                      {item.status === 'probing' ? (
                        <Loader2
                          size={12}
                          className="animate-spin inline text-accent-text"
                          aria-hidden="true"
                        />
                      ) : item.status === 'error' ? (
                        <AlertCircle
                          size={13}
                          className="inline text-ink-danger-bright"
                          aria-label="Probe failed"
                        />
                      ) : item.totalSize > 0 ? (
                        formatBatchSize(item.totalSize)
                      ) : (
                        '—'
                      )}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <ModalFooter align="between">
            <div className="flex items-center gap-3 min-w-0">
              <Button
                variant="ghost"
                size="sm"
                disabled={submitting}
                onClick={handleBackToInput}
                leftIcon={<ArrowLeft size={12} strokeWidth={1.8} aria-hidden="true" />}
                className="h-7 px-2.5 shrink-0"
              >
                Back
              </Button>
              <span className="font-mono text-[11px] text-text-secondary tabular-nums truncate">
                {selectedItems.length} of {items.length} selected
                {selectedTotalBytes > 0 ? ` · ${formatBatchSize(selectedTotalBytes)}` : ''}
              </span>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <Button
                variant="ghost"
                size="md"
                disabled={
                  submitting ||
                  selectedItems.length === 0 ||
                  isInsufficientDisk ||
                  hasSelectedProbing
                }
                onClick={() => void handleConfirm(false)}
                leftIcon={<Clock size={13} strokeWidth={1.8} aria-hidden="true" />}
              >
                Queue Selected ({selectedItems.length})
              </Button>
              <Button
                variant="primary"
                size="md"
                loading={submitting}
                disabled={
                  selectedItems.length === 0 || isInsufficientDisk || hasSelectedProbing
                }
                onClick={() => void handleConfirm(true)}
                leftIcon={<Download size={13} strokeWidth={1.8} aria-hidden="true" />}
              >
                {hasSelectedProbing
                  ? 'Probing…'
                  : `Download Selected (${selectedItems.length})`}
              </Button>
            </div>
          </ModalFooter>
        </>
      )}
    </ModalDialog>
  );
};

/**
 * `BatchAddModal` matching FigCraft `06K` (`35725` Step 1) and `06C` (`31810` Step 2).
 * Zero unsolicited tip/callout boxes per AGENTS.md §6.
 */
export const BatchAddModal: React.FC<BatchAddModalProps> = ({ isOpen, ...props }) => {
  if (!isOpen) return null;

  const resetKey = [
    props.initialStep ?? 'input',
    props.initialSaveFolder ?? '',
    (props.initialUrls ?? []).join('\n'),
    String(props.initialItems?.length ?? 0),
    props.defaultQueueId ?? 'main',
  ].join('|');

  return <BatchAddModalInner key={resetKey} {...props} />;
};
