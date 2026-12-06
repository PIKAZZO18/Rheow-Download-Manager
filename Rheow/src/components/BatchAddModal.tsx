import React, { useState, useEffect, useRef } from 'react';
import {
  ListPlus,
  ClipboardPaste,
  Upload,
  Trash2,
  X,
  Check,
  AlertCircle,
  Loader2,
  FolderOpen,
  ArrowRight,
  Clock,
  Download,
} from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { open as openDialog } from '@tauri-apps/plugin-dialog';
import type { DownloadCategory } from '../types/download';
import { resolveCategoryPathPreview, type QueueRecord } from '../types/settings';
import { formatBytes, truncateFileName } from '../utils/format';
import { ModalDialog } from './ui/ModalDialog';
import { FileTypeBadge } from './ui/FileTypeBadge';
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
  etag?: string;
  lastModified?: string;
}

interface BatchAddModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultDownloadPath?: string;
  categorySubfolders?: Record<string, string>;
  defaultSegmentCount?: number;
  connectionTimeoutSeconds?: number;
  initialUrls?: string[];
  queues?: QueueRecord[];
  defaultQueueId?: string;
  onConfirmBatch: (
    items: BatchItem[],
    startImmediately: boolean,
    queueId: string
  ) => Promise<void>;
}

function parseUrls(text: string): string[] {
  const urlRegex = /(https?:\/\/[^\s<>"']+)/gi;
  const matches = text.match(urlRegex) || [];
  const cleaned = matches.map((u) => u.replace(/[.,;:)\]]+$/, ''));
  return Array.from(new Set(cleaned));
}

function guessCategory(filename: string): DownloadCategory {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'iso', 'tgz'].includes(ext)) return 'Compressed';
  if (['exe', 'msi', 'dmg', 'pkg', 'deb', 'rpm', 'apk'].includes(ext)) return 'Programs';
  if (['mp4', 'mkv', 'avi', 'mov', 'webm', 'flv', 'wmv'].includes(ext)) return 'Video';
  if (['pdf', 'docx', 'doc', 'xlsx', 'xls', 'pptx', 'txt', 'epub'].includes(ext)) return 'Documents';
  if (['mp3', 'flac', 'wav', 'aac', 'ogg', 'm4a'].includes(ext)) return 'Music';
  return 'Other';
}

function filenameFromUrl(url: string): string {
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
 * `BatchAddModal` matching FigCraft `06K` (Step 1 Input) & `06C` (Step 2 Review)
 * (`M03_Modals_Extra1.png` & `R06A_Modals_Add_Setup.png`): zero tip/callout clutter.
 */
export const BatchAddModal: React.FC<BatchAddModalProps> = ({
  isOpen,
  onClose,
  defaultDownloadPath = '',
  categorySubfolders,
  connectionTimeoutSeconds = 30,
  initialUrls,
  queues = [],
  defaultQueueId = 'main',
  onConfirmBatch,
}) => {
  const [step, setStep] = useState<'input' | 'review'>('input');
  const [rawText, setRawText] = useState('');
  const [items, setItems] = useState<BatchItem[]>([]);
  const [customBasePath, setCustomBasePath] = useState<string>('');
  const [selectedQueueId, setSelectedQueueId] = useState(defaultQueueId);
  const [freeDiskBytes, setFreeDiskBytes] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStep('input');
    setCustomBasePath('');
    setSelectedQueueId(defaultQueueId);
    setSubmitting(false);
    if (initialUrls && initialUrls.length > 0) {
      setRawText(initialUrls.join('\n'));
    } else {
      setRawText('');
    }
  }, [isOpen, initialUrls, defaultQueueId]);

  const targetDir = customBasePath || defaultDownloadPath || 'C:\\Users\\USER\\Downloads\\Rheow';

  useEffect(() => {
    if (!isOpen || step !== 'review') return;
    let active = true;
    invoke<number>('get_free_disk_space', { path: targetDir })
      .then((free) => {
        if (active) setFreeDiskBytes(free);
      })
      .catch(() => {
        if (active) setFreeDiskBytes(null);
      });
    return () => {
      active = false;
    };
  }, [isOpen, step, targetDir]);

  if (!isOpen) return null;

  const detectedUrls = parseUrls(rawText);

  const buildPath = (cat: DownloadCategory, name: string, baseOverride?: string) => {
    const base = baseOverride || customBasePath;
    if (base) {
      return `${base.replace(/[\\/]+$/, '')}\\${name}`;
    }
    return resolveCategoryPathPreview(
      defaultDownloadPath || 'C:\\Users\\USER\\Downloads\\Rheow',
      cat,
      name,
      categorySubfolders
    );
  };

  const handlePasteClipboard = async () => {
    try {
      let clip = '';
      try {
        clip = await invoke<string>('read_clipboard_text');
      } catch {
        clip = await navigator.clipboard.readText();
      }
      if (clip) {
        setRawText((prev) => (prev.trim() ? `${prev.trim()}\n${clip}` : clip));
      }
    } catch {
      // Ignore
    }
  };

  const handleImportTxt = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (content) setRawText((prev) => (prev.trim() ? `${prev.trim()}\n${content}` : content));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleReviewAndProbe = async () => {
    if (detectedUrls.length === 0) return;
    const initialItems: BatchItem[] = detectedUrls.map((url, idx) => {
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
      };
    });
    setItems(initialItems);
    setStep('review');

    // Probe concurrently in small chunks
    await Promise.all(
      initialItems.map(async (entry) => {
        try {
          const res = await invoke<{
            filename: string;
            category: string;
            total_size: number;
            supports_range: boolean;
            etag?: string;
            last_modified?: string;
          }>('probe_url', {
            url: entry.url,
            cookie: null,
            referer: null,
            timeoutSeconds: connectionTimeoutSeconds,
          });
          const resolvedName = res.filename || entry.filename;
          const cat = (['Programs', 'Compressed', 'Video', 'Documents', 'Music', 'Other'].find(
            (c) => c.toLowerCase() === (res.category || '').toLowerCase()
          ) || entry.category) as DownloadCategory;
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
                    etag: res.etag,
                    lastModified: res.last_modified,
                    status: 'ready',
                  }
                : it
            )
          );
        } catch (err) {
          setItems((prev) =>
            prev.map((it) =>
              it.id === entry.id
                ? { ...it, status: 'error', errorMessage: String(err) }
                : it
            )
          );
        }
      })
    );
  };

  const handleChangeFolder = async () => {
    try {
      const selected = await openDialog({
        directory: true,
        multiple: false,
        defaultPath: targetDir || undefined,
      });
      if (typeof selected === 'string' && selected.trim()) {
        setCustomBasePath(selected);
        setItems((prev) =>
          prev.map((it) => ({
            ...it,
            destinationPath: buildPath(it.category, it.filename, selected),
          }))
        );
      }
    } catch {
      // Ignore
    }
  };

  const selectedItems = items.filter((it) => it.selected);
  const selectedTotalBytes = selectedItems.reduce((sum, it) => sum + (it.totalSize || 0), 0);
  const isInsufficientDisk =
    freeDiskBytes !== null && selectedTotalBytes > 0 && freeDiskBytes < selectedTotalBytes;

  const handleConfirm = async (startImmediately: boolean) => {
    if (selectedItems.length === 0 || isInsufficientDisk) return;
    setSubmitting(true);
    try {
      await onConfirmBatch(selectedItems, startImmediately, selectedQueueId);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      titleId="batch-add-title"
      maxWidthClass={step === 'review' ? 'w-[700px]' : 'w-[580px]'}
    >
      {/* Header (`32136`) */}
      <div className="min-h-[57px] px-[18px] py-[14px] bg-[#18181B] border-b border-[#1E1E22] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-[7px] bg-[#172554] border border-[#242429] flex items-center justify-center text-[#60A5FA]">
            <ListPlus size={14} strokeWidth={1.8} />
          </span>
          <h1 id="batch-add-title" className="text-[14px] font-semibold text-[#F4F4F5]">
            {step === 'input' ? 'Add Batch Downloads' : 'Review Batch Downloads'}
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

      {step === 'input' ? (
        /* Step 1 (`06K`) */
        <>
          <div className="p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handlePasteClipboard()}
                  className="rheow-btn-ghost h-7 px-2.5 text-[11.5px] font-medium flex items-center gap-1.5"
                >
                  <ClipboardPaste size={12} />
                  <span>Paste Clipboard</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rheow-btn-ghost h-7 px-2.5 text-[11.5px] font-medium flex items-center gap-1.5"
                >
                  <Upload size={12} />
                  <span>Import .txt</span>
                </button>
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
                className="text-[11.5px] text-[#8B8B94] hover:text-[#F4F4F5] flex items-center gap-1 disabled:opacity-40"
              >
                <Trash2 size={12} />
                <span>Clear All</span>
              </button>
            </div>

            <textarea
              rows={8}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="https://releases.ubuntu.com/24.04/ubuntu-24.04.1-desktop-amd64.iso&#10;https://dl.google.com/go/go1.23.2.windows-amd64.zip"
              className="w-full rounded-[10px] bg-[#141416] border border-[#71717A] focus:border-[#3B82F6] p-3.5 font-mono text-[12px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none resize-none leading-relaxed custom-scrollbar"
            />
          </div>

          <div className="px-[18px] py-3 bg-[#18181B] border-t border-[#1E1E22] flex items-center justify-between gap-3">
            <span className="h-6 px-2.5 rounded-[6px] bg-[#00185F] border border-[#3B82F6] font-mono text-[11px] font-medium text-[#60A5FA] inline-flex items-center">
              {detectedUrls.length} URL{detectedUrls.length === 1 ? '' : 's'} detected
            </span>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="rheow-btn-ghost h-8 px-3.5 text-[12px] font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={detectedUrls.length === 0}
                onClick={() => void handleReviewAndProbe()}
                className="rheow-btn-primary h-8 px-4 text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-40"
              >
                <ArrowRight size={13} />
                <span>Review &amp; Probe ({detectedUrls.length})</span>
              </button>
            </div>
          </div>
        </>
      ) : (
        /* Step 2 (`32136` 06C) */
        <>
          <div className="p-5 flex flex-col gap-3.5">
            {/* Unified Destination Card (`32136` dest) */}
            <div className="rounded-[10px] bg-[#18181B] border border-[#242429] px-3 py-2 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <FolderOpen size={13} className="text-[#8B8B94] shrink-0" />
                <span className="font-mono text-[11.5px] text-[#A1A1AA] truncate">{targetDir}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {queues.length > 1 && (
                  <Select
                    ariaLabel="Target Queue"
                    value={selectedQueueId}
                    onChange={(val) => setSelectedQueueId(val)}
                    options={queues.map((q) => ({ value: q.id, label: q.name }))}
                    className="h-[26px] min-w-[110px]"
                    align="right"
                  />
                )}
                <button
                  type="button"
                  onClick={() => void handleChangeFolder()}
                  className="rheow-btn-ghost h-[26px] px-2.5 text-[11.5px] font-medium shrink-0"
                >
                  Change Folder
                </button>
              </div>
            </div>

            {isInsufficientDisk && freeDiskBytes !== null && (
              <div className="rounded-[10px] bg-[#3F1518] border border-[#EF4444] px-3 py-2.5 flex items-center gap-2 text-[12px] text-[#FCA5A5]">
                <AlertCircle size={13} className="text-[#F87171] shrink-0" />
                <span>
                  Selected files require {formatBytes(selectedTotalBytes)}, only{' '}
                  {formatBytes(freeDiskBytes)} available.
                </span>
              </div>
            )}

            {/* Review Item List (`32136` BatchTable) */}
            <div className="rounded-[10px] bg-[#141416] border border-[#242429] divide-y divide-[#1E1E22] max-h-[250px] overflow-y-auto custom-scrollbar">
              {items.map((item) => (
                <div
                  key={item.id}
                  onClick={() =>
                    setItems((prev) =>
                      prev.map((it) =>
                        it.id === item.id ? { ...it, selected: !it.selected } : it
                      )
                    )
                  }
                  className={`h-[43px] px-3 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                    item.selected ? 'bg-[#1F1F24]' : 'bg-transparent hover:bg-[#18181B]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span
                      className={`w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 ${
                        item.selected
                          ? 'bg-[#2563EB] border-[#3B82F6] text-white'
                          : 'bg-[#18181B] border-[#71717A]'
                      }`}
                    >
                      {item.selected && <Check size={11} strokeWidth={2.6} />}
                    </span>
                    <FileTypeBadge category={item.category} size="row" />
                    <span
                      className={`text-[12.5px] font-medium truncate ${
                        item.selected ? 'text-[#F4F4F5]' : 'text-[#8B8B94]'
                      }`}
                    >
                      {truncateFileName(item.filename, 42)}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="h-6 px-2 rounded-[6px] bg-[#232329] border border-[#6C6C75] text-[11px] font-medium text-[#A1A1AA] inline-flex items-center">
                      {item.category}
                    </span>
                    <span className="font-mono text-[12px] text-[#A1A1AA] w-[72px] text-right">
                      {item.status === 'probing' ? (
                        <Loader2 size={12} className="animate-spin inline text-[#60A5FA]" />
                      ) : item.totalSize > 0 ? (
                        formatBytes(item.totalSize)
                      ) : (
                        '—'
                      )}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="px-[18px] py-3 bg-[#18181B] border-t border-[#1E1E22] flex items-center justify-between gap-3 flex-wrap">
            <span className="font-mono text-[12px] text-[#8B8B94]">
              {selectedItems.length} of {items.length} selected
              {selectedTotalBytes > 0 ? ` · ${formatBytes(selectedTotalBytes)}` : ''}
            </span>

            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={submitting || selectedItems.length === 0 || isInsufficientDisk}
                onClick={() => void handleConfirm(false)}
                className="rheow-btn-ghost h-8 px-3 text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-40"
              >
                <Clock size={12} />
                <span>Queue All</span>
              </button>
              <button
                type="button"
                disabled={submitting || selectedItems.length === 0 || isInsufficientDisk}
                onClick={() => void handleConfirm(true)}
                className="rheow-btn-primary h-8 px-3.5 text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-40"
              >
                <Download size={12} />
                <span>Download Selected ({selectedItems.length})</span>
              </button>
            </div>
          </div>
        </>
      )}
    </ModalDialog>
  );
};
