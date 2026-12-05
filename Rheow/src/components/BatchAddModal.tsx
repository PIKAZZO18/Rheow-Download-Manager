import React, { useState, useEffect, useRef } from 'react';
import {
  ListPlus,
  ClipboardPaste,
  Upload,
  Trash2,
  X,
  Check,
  AlertTriangle,
  Loader2,
  FolderOpen,
  ArrowRight,
  ArrowLeft,
  Archive,
  Terminal,
  Film,
  FileText,
  Music,
  FolderArchive,
  Play,
  Clock,
} from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import type { DownloadCategory } from '../types/download';
import type { QueueRecord } from '../types/settings';
import { formatBytes, truncateFileName } from '../utils/format';
import { ModalDialog } from './ui/ModalDialog';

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

function getCategoryIcon(cat: DownloadCategory) {
  switch (cat) {
    case 'Compressed':
      return <Archive className="w-3.5 h-3.5 text-[#A78BFA] stroke-[2]" />;
    case 'Programs':
      return <Terminal className="w-3.5 h-3.5 text-[#60A5FA] stroke-[2]" />;
    case 'Video':
      return <Film className="w-3.5 h-3.5 text-[#FB923C] stroke-[2]" />;
    case 'Documents':
      return <FileText className="w-3.5 h-3.5 text-[#34D399] stroke-[2]" />;
    case 'Music':
      return <Music className="w-3.5 h-3.5 text-[#22D3EE] stroke-[2]" />;
    default:
      return <FolderArchive className="w-3.5 h-3.5 text-[#A1A1AA] stroke-[2]" />;
  }
}

export const BatchAddModal: React.FC<BatchAddModalProps> = ({
  isOpen,
  onClose,
  defaultDownloadPath,
  categorySubfolders = {},
  connectionTimeoutSeconds = 30,
  initialUrls,
  queues = [],
  defaultQueueId = 'main',
  onConfirmBatch,
}) => {
  const [step, setStep] = useState<'input' | 'review'>('input');
  const [rawText, setRawText] = useState('');
  const [items, setItems] = useState<BatchItem[]>([]);
  const [startImmediately, setStartImmediately] = useState(true);
  const [selectedQueueId, setSelectedQueueId] = useState(defaultQueueId);
  const [customBasePath, setCustomBasePath] = useState<string | undefined>(defaultDownloadPath);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [freeDiskBytes, setFreeDiskBytes] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const targetDir = customBasePath || defaultDownloadPath || '';
    if (!targetDir.trim() || step !== 'review') {
      setFreeDiskBytes(null);
      return;
    }
    let cancelled = false;
    invoke<number>('get_free_disk_space', { path: targetDir.trim() })
      .then((free) => {
        if (!cancelled) setFreeDiskBytes(free);
      })
      .catch(() => {
        if (!cancelled) setFreeDiskBytes(null);
      });
    return () => {
      cancelled = true;
    };
  }, [customBasePath, defaultDownloadPath, step]);

  useEffect(() => {
    if (isOpen) {
      setCustomBasePath(defaultDownloadPath);
      setSelectedQueueId(defaultQueueId || 'main');
      setStep('input');
      setRawText(initialUrls && initialUrls.length > 0 ? initialUrls.join('\n') : '');
      setItems([]);
      setIsSubmitting(false);
    }
  }, [isOpen, defaultDownloadPath, defaultQueueId, initialUrls]);

  if (!isOpen) return null;

  const detectedUrls = parseUrls(rawText);

  const handlePasteClipboard = async () => {
    try {
      const nativeText = await invoke<string>('read_clipboard_text');
      if (nativeText) {
        setRawText((prev) => (prev ? `${prev}\n${nativeText}` : nativeText));
        return;
      }
    } catch {}

    try {
      if (navigator.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        if (text) setRawText((prev) => (prev ? `${prev}\n${text}` : text));
      }
    } catch {}
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) setRawText((prev) => (prev ? `${prev}\n${content}` : content));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleProbeAndReview = async () => {
    if (detectedUrls.length === 0) return;

    const initialItems: BatchItem[] = detectedUrls.map((url, index) => {
      let initialName = `download_${index + 1}`;
      try {
        const parsed = new URL(url);
        const segments = parsed.pathname.split('/').filter(Boolean);
        if (segments.length > 0) {
          initialName = decodeURIComponent(segments[segments.length - 1]);
        }
      } catch {}

      return {
        id: `batch-${Date.now()}-${index}`,
        url,
        filename: initialName,
        category: guessCategory(initialName),
        totalSize: 0,
        supportsRange: true,
        destinationPath: '',
        status: 'probing',
        selected: true,
      };
    });

    setItems(initialItems);
    setStep('review');

    const probeItem = async (item: BatchItem) => {
      try {
        const probeRes = await invoke<{
          filename: string;
          total_size: number;
          supports_range: boolean;
          etag?: string;
          last_modified?: string;
        }>('probe_download', {
          url: item.url,
          timeoutSeconds: connectionTimeoutSeconds,
        });

        const cat = guessCategory(probeRes.filename || item.filename);
        let dest = '';
        try {
          dest = await invoke<string>('get_default_destination', {
            category: cat,
            filename: probeRes.filename || item.filename,
            basePath: customBasePath,
            categorySubfolders,
          });
        } catch {}

        setItems((prev) =>
          prev.map((i) =>
            i.id === item.id
              ? {
                  ...i,
                  filename: probeRes.filename || item.filename,
                  totalSize: probeRes.total_size || 0,
                  supportsRange: probeRes.supports_range,
                  category: cat,
                  destinationPath: dest,
                  status: 'ready',
                  etag: probeRes.etag,
                  lastModified: probeRes.last_modified,
                }
              : i
          )
        );
      } catch (err: any) {
        let dest = '';
        try {
          dest = await invoke<string>('get_default_destination', {
            category: item.category,
            filename: item.filename,
            basePath: customBasePath,
            categorySubfolders,
          });
        } catch {}

        setItems((prev) =>
          prev.map((i) =>
            i.id === item.id
              ? {
                  ...i,
                  destinationPath: dest,
                  status: 'ready',
                  errorMessage: typeof err === 'string' ? err : 'Header unavailable',
                }
              : i
          )
        );
      }
    };

    const queue = [...initialItems];
    const workers = Array.from({ length: 4 }, async () => {
      while (queue.length > 0) {
        const next = queue.shift();
        if (next) await probeItem(next);
      }
    });
    await Promise.allSettled(workers);
  };

  const handleChangeFolder = async () => {
    try {
      const selected = await invoke<string | null>('pick_destination_folder', {
        defaultPath: customBasePath,
      });
      if (selected) {
        setCustomBasePath(selected);
        setItems((prev) =>
          prev.map((item) => ({
            ...item,
            destinationPath: `${selected}\\${item.filename}`,
          }))
        );
      }
    } catch {}
  };

  const handleSubmit = async () => {
    const selectedItems = items.filter((i) => i.selected);
    if (selectedItems.length === 0) return;

    setIsSubmitting(true);
    try {
      await onConfirmBatch(selectedItems, startImmediately, selectedQueueId || 'main');
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedCount = items.filter((i) => i.selected).length;
  const totalBytesSelected = items
    .filter((i) => i.selected)
    .reduce((sum, i) => sum + Math.max(0, i.totalSize), 0);
  const insufficientSpace =
    freeDiskBytes !== null && totalBytesSelected > 0 && totalBytesSelected > freeDiskBytes;

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} titleId="batch-add-title" maxWidthClass="max-w-[700px]">
      <div className="px-5 py-4 border-b border-[#27272A] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#2563EB]/15 border border-[#2563EB]/30 flex items-center justify-center text-[#60A5FA] shrink-0">
            <ListPlus className="w-4 h-4 stroke-[2.2]" />
          </div>
          <div>
            <h1 id="batch-add-title" className="text-sm font-semibold text-[#F4F4F5]">
              {step === 'input' ? 'Batch URL Import' : 'Review Batch Downloads'}
            </h1>
            {step === 'review' && (
              <p className="text-[11px] font-mono tabular-nums text-[#71717A]">
                {selectedCount} of {items.length} selected • {formatBytes(totalBytesSelected)}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close batch import"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {step === 'input' ? (
        <div className="p-5 flex flex-col gap-3.5 max-h-[70vh] overflow-y-auto">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePasteClipboard}
                className="h-8 px-3 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#F4F4F5] flex items-center gap-1.5 cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-[#60A5FA]" />
                <span>Paste Clipboard</span>
              </button>

              <input
                type="file"
                ref={fileInputRef}
                accept=".txt,.m3u,.csv"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-8 px-3 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#F4F4F5] flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#A1A1AA]" />
                <span>Import .txt</span>
              </button>
            </div>

            {rawText && (
              <button
                type="button"
                onClick={() => setRawText('')}
                className="flex items-center gap-1 text-xs text-[#71717A] hover:text-[#F87171] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={8}
            placeholder="Paste one or more download URLs per line (https://...)"
            className="w-full p-3 rounded-xl bg-[#09090B] border border-[#3F3F46] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/25 focus:outline-none text-xs font-mono text-[#F4F4F5] placeholder-[#71717A] resize-none select-text"
          />

          <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
            <span className="font-mono tabular-nums">{detectedUrls.length} unique URLs detected</span>
          </div>
        </div>
      ) : (
        <div className="p-5 flex flex-col gap-3.5 max-h-[70vh] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-[#A1A1AA] min-w-0">
              <span className="truncate font-mono text-[#F4F4F5] max-w-[260px]">
                {customBasePath || 'Default Downloads'}
              </span>
              <button
                type="button"
                onClick={handleChangeFolder}
                className="h-7 px-2.5 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-[11px] font-medium text-[#F4F4F5] flex items-center gap-1 cursor-pointer shrink-0"
              >
                <FolderOpen className="w-3 h-3" />
                <span>Change</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              {queues.length > 0 && !startImmediately && (
                <select
                  value={selectedQueueId}
                  onChange={(e) => setSelectedQueueId(e.target.value)}
                  aria-label="Target queue"
                  className="h-7 px-2 rounded-lg bg-[#18181B] border border-[#3F3F46] text-xs font-medium text-[#F4F4F5] outline-none cursor-pointer"
                >
                  {queues.map((q) => (
                    <option key={q.id} value={q.id} className="bg-[#18181B]">
                      {q.name}
                    </option>
                  ))}
                </select>
              )}

              <div className="inline-flex p-0.5 rounded-lg bg-[#09090B] border border-[#27272A]">
                <button
                  type="button"
                  onClick={() => setStartImmediately(true)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                    startImmediately ? 'bg-[#2563EB] text-white' : 'text-[#A1A1AA]'
                  }`}
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Start Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStartImmediately(false)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                    !startImmediately ? 'bg-[#2563EB] text-white' : 'text-[#A1A1AA]'
                  }`}
                >
                  <Clock className="w-3 h-3" />
                  <span>Queue Later</span>
                </button>
              </div>
            </div>
          </div>

          {insufficientSpace && freeDiskBytes !== null && (
            <div className="p-2.5 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/35 flex items-center gap-2 text-xs text-[#F87171]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Insufficient disk space ({formatBytes(freeDiskBytes)} free,{' '}
                {formatBytes(totalBytesSelected)} needed)
              </span>
            </div>
          )}

          <div className="flex-1 min-h-0 border border-[#27272A] rounded-xl overflow-y-auto rheow-scrollbar bg-[#09090B]/50">
            <div className="divide-y divide-[#27272A]">
              {items.map((item) => (
                <div
                  key={item.id}
                  onClick={() =>
                    setItems((prev) =>
                      prev.map((i) => (i.id === item.id ? { ...i, selected: !i.selected } : i))
                    )
                  }
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[#1F1F24]/60 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={item.selected}
                      onClick={(e) => {
                        e.stopPropagation();
                        setItems((prev) =>
                          prev.map((i) => (i.id === item.id ? { ...i, selected: !i.selected } : i))
                        );
                      }}
                      className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 cursor-pointer ${
                        item.selected
                          ? 'bg-[#2563EB] border-[#2563EB] text-white'
                          : 'bg-[#18181B] border-[#3F3F46]'
                      }`}
                    >
                      {item.selected && <Check className="w-2.5 h-2.5 stroke-[2.8]" />}
                    </button>

                    <div className="w-6 h-6 rounded-md bg-[#1F1F24] border border-[#27272A] flex items-center justify-center shrink-0">
                      {getCategoryIcon(item.category)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#F4F4F5] truncate">
                        {truncateFileName(item.filename, 42)}
                      </p>
                      <p className="text-[10px] font-mono text-[#71717A] truncate">{item.url}</p>
                    </div>
                  </div>

                  <div className="shrink-0 text-[11px] font-mono tabular-nums text-[#A1A1AA] flex items-center gap-2">
                    {item.status === 'probing' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#60A5FA]" />
                    ) : (
                      <span>{item.totalSize > 0 ? formatBytes(item.totalSize) : 'Unknown'}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="px-5 py-3.5 border-t border-[#27272A] bg-[#18181B]/60 flex items-center justify-between">
        {step === 'input' ? (
          <>
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3.5 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={detectedUrls.length === 0}
              onClick={() => void handleProbeAndReview()}
              className="h-8 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-45 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <span>Review {detectedUrls.length} URLs</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setStep('input')}
              className="h-8 px-3 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#F4F4F5] flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setItems((prev) => {
                    const all = prev.every((i) => i.selected);
                    return prev.map((i) => ({ ...i, selected: !all }));
                  })
                }
                className="h-8 px-3 rounded-lg bg-[#1F1F24] border border-[#27272A] text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
              >
                {items.every((i) => i.selected) ? 'Deselect All' : 'Select All'}
              </button>
              <button
                type="button"
                disabled={selectedCount === 0 || isSubmitting}
                onClick={() => void handleSubmit()}
                className="h-8 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-45 text-white text-xs font-semibold cursor-pointer"
              >
                {isSubmitting ? 'Adding…' : `Import ${selectedCount} Downloads`}
              </button>
            </div>
          </>
        )}
      </div>
    </ModalDialog>
  );
};
