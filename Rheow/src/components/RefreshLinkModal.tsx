import React, { useState, useEffect, useCallback } from 'react';
import {
  RefreshCw,
  ExternalLink,
  Radio,
  ClipboardPaste,
  AlertTriangle,
  Loader2,
  X,
  Play,
  RotateCw,
  Copy,
  Check,
  Layers,
  FileText,
  Archive,
  Terminal,
  Film,
  Music,
  CheckCircle2,
} from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import type { DownloadItem, DownloadCategory } from '../types/download';
import { formatBytes, truncateFileName, truncateUrl } from '../utils/format';
import { ModalDialog } from './ui/ModalDialog';

export interface RefreshLinkModalProps {
  isOpen: boolean;
  item: DownloadItem | null;
  onClose: () => void;
  onSuccess: (updatedItem: DownloadItem) => void;
  incomingBrowserAdd?: {
    url: string;
    filename?: string;
    cookie?: string;
    referer?: string;
  } | null;
  onClearIncomingBrowserAdd?: () => void;
}

interface ProbeResult {
  url: string;
  filename: string;
  category: string;
  total_size: number;
  supports_range: boolean;
  etag?: string | null;
  last_modified?: string | null;
}

function getCategoryIcon(cat: DownloadCategory) {
  switch (cat) {
    case 'Compressed':
      return <Archive className="w-4 h-4 text-[#A78BFA] stroke-[2]" />;
    case 'Programs':
      return <Terminal className="w-4 h-4 text-[#60A5FA] stroke-[2]" />;
    case 'Video':
      return <Film className="w-4 h-4 text-[#FB923C] stroke-[2]" />;
    case 'Documents':
      return <FileText className="w-4 h-4 text-[#34D399] stroke-[2]" />;
    case 'Music':
      return <Music className="w-4 h-4 text-[#22D3EE] stroke-[2]" />;
    default:
      return <FileText className="w-4 h-4 text-[#A1A1AA] stroke-[2]" />;
  }
}

/**
 * Refresh Download Address Modal (06F, 06U, 06P, 06V).
 * Decluttered layout strictly following FigCraft Comments #1-#4 & #10-#13:
 * - Two visual groups: FileOverview card + unified LinkCaptureCard.
 * - Zero header status badges.
 * - Inline [icon + text] capture status omitted when probeError is displayed (06V).
 * - Never shows "File size matches"; shows mismatch warning only if probed size differs (06P).
 * - Single colored line for multi-segment resume support or non-support with nothing on right.
 */
export const RefreshLinkModal: React.FC<RefreshLinkModalProps> = ({
  isOpen,
  item,
  onClose,
  onSuccess,
  incomingBrowserAdd,
  onClearIncomingBrowserAdd,
}) => {
  const [newUrl, setNewUrl] = useState('');
  const [newCookie, setNewCookie] = useState('');
  const [newReferer, setNewReferer] = useState('');
  const [isProbing, setIsProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<ProbeResult | null>(null);
  const [probeError, setProbeError] = useState<string | null>(null);
  const [isApplying, setIsApplying] = useState(false);
  const [hasOpenedBrowser, setHasOpenedBrowser] = useState(false);
  const [copiedOriginal, setCopiedOriginal] = useState(false);

  const runProbe = useCallback(
    async (urlToProbe: string, cookieToUse?: string, refererToUse?: string) => {
      if (!urlToProbe.trim()) return;
      setIsProbing(true);
      setProbeError(null);
      setProbeResult(null);

      try {
        const res = await invoke<ProbeResult>('probe_download', {
          url: urlToProbe.trim(),
          cookie: cookieToUse || newCookie.trim() || null,
          referer: refererToUse || newReferer.trim() || null,
          timeoutSeconds: 15,
        });
        setProbeResult(res);
      } catch (err: any) {
        setProbeError(
          typeof err === 'string' ? err : err?.message || 'Failed to contact server'
        );
      } finally {
        setIsProbing(false);
      }
    },
    [newCookie, newReferer]
  );

  useEffect(() => {
    if (isOpen && item) {
      setNewUrl('');
      setNewCookie(item.cookie || '');
      setNewReferer(item.referer || '');
      setProbeResult(null);
      setProbeError(null);
      setIsProbing(false);
      setIsApplying(false);
      setHasOpenedBrowser(false);
      setCopiedOriginal(false);
    }
  }, [isOpen, item]);

  useEffect(() => {
    if (isOpen && incomingBrowserAdd && incomingBrowserAdd.url) {
      const capturedUrl = incomingBrowserAdd.url.trim();
      setNewUrl(capturedUrl);
      if (incomingBrowserAdd.cookie) setNewCookie(incomingBrowserAdd.cookie);
      if (incomingBrowserAdd.referer) setNewReferer(incomingBrowserAdd.referer);
      void runProbe(capturedUrl, incomingBrowserAdd.cookie, incomingBrowserAdd.referer);
      onClearIncomingBrowserAdd?.();
    }
  }, [isOpen, incomingBrowserAdd, onClearIncomingBrowserAdd, runProbe]);

  if (!isOpen || !item) return null;

  const progressPercent = Math.round(item.progressPercentage || 0);
  const sourceWebpage = item.referer || item.url;

  const handleOpenBrowser = async () => {
    try {
      setHasOpenedBrowser(true);
      await invoke('open_browser_url', { url: sourceWebpage });
    } catch {
      window.open(sourceWebpage, '_blank');
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      let text = '';
      try {
        text = await invoke<string>('read_clipboard_text');
      } catch {
        text = await navigator.clipboard.readText();
      }
      if (text && text.trim().startsWith('http')) {
        const clean = text.trim();
        setNewUrl(clean);
        void runProbe(clean);
      }
    } catch {}
  };

  const handleApplyAndUpdate = async (restartFromZero = false) => {
    if (!newUrl.trim() || isApplying) return;

    setIsApplying(true);
    try {
      await invoke('update_download_url', {
        id: item.id,
        url: newUrl.trim(),
        cookie: newCookie.trim() || null,
        referer: newReferer.trim() || null,
        etag: probeResult?.etag || null,
        lastModified: probeResult?.last_modified || null,
        autoResume: !restartFromZero,
      });

      if (restartFromZero) {
        await invoke('redownload', { id: item.id });
      }

      onSuccess({
        ...item,
        url: newUrl.trim(),
        cookie: newCookie.trim() || item.cookie,
        referer: newReferer.trim() || item.referer,
        status: 'downloading',
      });
      onClose();
    } catch (err: any) {
      setProbeError(typeof err === 'string' ? err : 'Failed to refresh download link');
      setIsApplying(false);
    }
  };

  const isSizeMismatch =
    probeResult !== null &&
    item.totalSize > 0 &&
    probeResult.total_size > 0 &&
    item.totalSize !== probeResult.total_size;

  const showDividerSection = Boolean(probeError || probeResult);

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={() => {
        if (!isApplying) onClose();
      }}
      titleId="refresh-link-title"
      maxWidthClass="max-w-[540px]"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-[#27272A]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#2563EB]/15 border border-[#2563EB]/30 flex items-center justify-center text-[#60A5FA] shrink-0">
            <RefreshCw className="w-4 h-4 stroke-[2.2]" />
          </div>
          <h1 id="refresh-link-title" className="text-sm font-semibold text-[#F4F4F5]">
            Refresh Download Address
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={isApplying}
          aria-label="Close refresh link dialog"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto rheow-scrollbar">
        {/* Card 1: FileOverview */}
        <div className="bg-[#18181B] border border-[#27272A] rounded-xl p-3.5 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#1F1F24] border border-[#27272A] flex items-center justify-center shrink-0">
              {getCategoryIcon(item.category)}
            </div>
            <div className="min-w-0 flex-1">
              <div
                className="text-[13px] font-semibold text-[#F4F4F5] truncate leading-tight"
                title={item.fileName}
              >
                {truncateFileName(item.fileName, 44)}
              </div>
              <div className="flex items-center gap-2 mt-1 text-[11px] font-mono tabular-nums text-[#A1A1AA]">
                <span>
                  {formatBytes(item.downloadedSize)} / {formatBytes(item.totalSize)}
                </span>
                <span className="text-[#3F3F46]">•</span>
                <span className="font-semibold text-[#60A5FA]">{progressPercent}% saved</span>
              </div>
            </div>
          </div>

          <div className="w-full h-1.5 bg-[#686873] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#2563EB] rounded-full transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Card 2: Unified LinkCaptureCard (no header badge) */}
        <div className="bg-[#18181B] border border-[#27272A] rounded-xl overflow-hidden">
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-medium text-[#F4F4F5] flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-[#60A5FA]" />
                <span>Automatic Capture from Browser</span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(sourceWebpage);
                    setCopiedOriginal(true);
                    setTimeout(() => setCopiedOriginal(false), 1500);
                  }}
                  className="h-7 px-2 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] flex items-center gap-1 cursor-pointer"
                >
                  {copiedOriginal ? (
                    <Check className="w-3 h-3 text-[#34D399]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedOriginal ? 'Copied' : 'Copy Page'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenBrowser()}
                  className="h-7 px-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Open in Browser</span>
                </button>
              </div>
            </div>

            <div className="text-[11px] font-mono text-[#71717A] truncate" title={sourceWebpage}>
              {truncateUrl(sourceWebpage, 56)}
            </div>

            {/* New Download URL Input */}
            <div className="flex items-center gap-2">
              <input
                type="url"
                value={newUrl}
                onChange={(e) => {
                  setNewUrl(e.target.value);
                  if (probeError) setProbeError(null);
                  if (probeResult) setProbeResult(null);
                }}
                placeholder="Paste refreshed download link…"
                className="flex-1 h-9 px-3 rounded-lg bg-[#09090B] border border-[#3F3F46] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/25 focus:outline-none text-xs font-mono text-[#F4F4F5] placeholder-[#71717A] select-text"
              />
              <button
                type="button"
                onClick={() => void handlePasteFromClipboard()}
                className="h-9 px-3 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#F4F4F5] flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-[#60A5FA]" />
                <span>Paste</span>
              </button>
              <button
                type="button"
                disabled={!newUrl.trim() || isProbing}
                onClick={() => void runProbe(newUrl.trim())}
                className="h-9 px-3 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] disabled:opacity-45 text-xs font-semibold text-[#F4F4F5] flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {isProbing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#60A5FA]" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>Verify</span>
              </button>
            </div>

            {/* Plain inline status below input — hidden on probeError (06V) */}
            {!probeError && (
              <div className="flex items-center gap-1.5 text-[11px] text-[#A1A1AA]">
                {isProbing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#60A5FA] shrink-0" />
                    <span>Verifying new download address…</span>
                  </>
                ) : probeResult ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
                    <span className="text-[#34D399]">Link verified and ready to resume</span>
                  </>
                ) : (
                  <>
                    <Radio
                      className={`w-3.5 h-3.5 shrink-0 ${
                        hasOpenedBrowser ? 'text-[#60A5FA] animate-pulse' : 'text-[#71717A]'
                      }`}
                    />
                    <span>
                      {hasOpenedBrowser
                        ? 'Listening for browser download capture…'
                        : 'Waiting for new download address from browser or clipboard'}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Unified Card Result Footer below hairline divider */}
          {showDividerSection && (
            <div className="px-4 py-3 border-t border-[#27272A] space-y-2 bg-[#141416]/60">
              {probeError && (
                <div className="flex items-center gap-2 text-xs text-[#F87171]">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{probeError}</span>
                </div>
              )}

              {probeResult && isSizeMismatch && (
                <div className="flex items-center gap-2 text-xs text-[#FBBF24]">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-mono tabular-nums">
                    File size differs ({formatBytes(probeResult.total_size)} vs{' '}
                    {formatBytes(item.totalSize)}) — restarting from beginning is safer
                  </span>
                </div>
              )}

              {probeResult && (
                <div
                  className={`flex items-center gap-2 text-xs font-medium ${
                    probeResult.supports_range ? 'text-[#34D399]' : 'text-[#F87171]'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {probeResult.supports_range
                      ? 'Multi-Segment Resume Support'
                      : 'Multi-Segment Resume Not Supported'}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="px-5 py-3.5 border-t border-[#27272A] bg-[#18181B]/60 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={isApplying}
          className="h-8 px-3.5 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
        >
          Cancel
        </button>

        <div className="flex items-center gap-2">
          {isSizeMismatch && (
            <button
              type="button"
              disabled={!newUrl.trim() || isApplying}
              onClick={() => void handleApplyAndUpdate(true)}
              className="h-8 px-3.5 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-45 text-[#09090B] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Restart from Beginning</span>
            </button>
          )}

          <button
            type="button"
            disabled={!newUrl.trim() || isApplying || isProbing}
            onClick={() => void handleApplyAndUpdate(false)}
            className="h-8 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-45 text-white text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
          >
            {isApplying ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>Resume Download</span>
          </button>
        </div>
      </div>
    </ModalDialog>
  );
};
