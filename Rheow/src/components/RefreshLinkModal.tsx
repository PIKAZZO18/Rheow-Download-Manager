import React, { useState, useEffect, useCallback } from 'react';
import {
  RefreshCw,
  ExternalLink,
  Radio,
  AlertTriangle,
  Loader2,
  X,
  Play,
  RotateCw,
  Copy,
  Check,
  Layers,
  CheckCircle2,
  Globe,
  XCircle,
  ClipboardPaste,
} from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import type { DownloadItem } from '../types/download';
import { formatBytes, truncateFileName } from '../utils/format';
import { ModalDialog } from './ui/ModalDialog';
import { FileTypeBadge } from './ui/FileTypeBadge';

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
  etag?: string;
  last_modified?: string;
}

/**
 * `RefreshLinkModal` matching FigCraft `06F`, `06P`, `06U`, and `06V` (`Comments_06_RefreshLink.png`):
 * - Two visual groups (`FileOverview` + unified `LinkCaptureCard` with hairline divider)
 * - Zero header status badges
 * - Inline Source Page capture status omitted on `probeError`
 * - Never displays `"File size matches"`; single colored resume support line only.
 */
export const RefreshLinkModal: React.FC<RefreshLinkModalProps> = ({
  isOpen,
  item,
  onClose,
  onSuccess,
  incomingBrowserAdd,
  onClearIncomingBrowserAdd,
}) => {
  const [freshUrl, setFreshUrl] = useState('');
  const [capturedFromBrowser, setCapturedFromBrowser] = useState(false);
  const [capturedCookie, setCapturedCookie] = useState<string | undefined>();
  const [capturedReferer, setCapturedReferer] = useState<string | undefined>();
  const [isProbing, setIsProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<ProbeResult | null>(null);
  const [probeError, setProbeError] = useState<string | null>(null);
  const [isApplying, setIsApplying] = useState(false);
  const [copiedSource, setCopiedSource] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFreshUrl('');
    setCapturedFromBrowser(false);
    setCapturedCookie(undefined);
    setCapturedReferer(undefined);
    setProbeResult(null);
    setProbeError(null);
    setIsProbing(false);
    setIsApplying(false);
  }, [isOpen, item?.id]);

  const verifyUrl = useCallback(
    async (targetUrl: string, cookie?: string, referer?: string) => {
      const trimmed = targetUrl.trim();
      if (!trimmed) return;
      setIsProbing(true);
      setProbeError(null);
      setProbeResult(null);
      try {
        const res = await invoke<ProbeResult>('probe_url', {
          url: trimmed,
          cookie: cookie ?? null,
          referer: referer ?? null,
          timeoutSeconds: 20,
        });
        setProbeResult(res);
      } catch (err) {
        setProbeError(
          typeof err === 'string'
            ? err
            : 'Server rejected the link. Open source page or paste another URL.'
        );
      } finally {
        setIsProbing(false);
      }
    },
    []
  );

  // Auto-capture link intercepted from browser while modal is open
  useEffect(() => {
    if (!isOpen || !incomingBrowserAdd?.url) return;
    setFreshUrl(incomingBrowserAdd.url);
    setCapturedFromBrowser(true);
    setCapturedCookie(incomingBrowserAdd.cookie);
    setCapturedReferer(incomingBrowserAdd.referer);
    void verifyUrl(
      incomingBrowserAdd.url,
      incomingBrowserAdd.cookie,
      incomingBrowserAdd.referer
    );
    onClearIncomingBrowserAdd?.();
  }, [isOpen, incomingBrowserAdd, onClearIncomingBrowserAdd, verifyUrl]);

  if (!isOpen || !item) return null;

  const pct = Math.min(100, Math.max(0, Math.round(item.progressPercentage || 0)));
  const sourcePageUrl = item.referer || item.url;
  const hasSizeMismatch =
    probeResult !== null &&
    item.totalSize > 0 &&
    probeResult.total_size > 0 &&
    probeResult.total_size !== item.totalSize;

  const handleOpenSourcePage = () => {
    invoke('open_url_in_browser', { url: sourcePageUrl }).catch(() => {});
  };

  const handleCopySource = async () => {
    try {
      await navigator.clipboard.writeText(sourcePageUrl);
      setCopiedSource(true);
      window.setTimeout(() => setCopiedSource(false), 1600);
    } catch {
      // Ignore
    }
  };

  const handlePasteClipboard = async () => {
    try {
      let text = '';
      try {
        text = await invoke<string>('read_clipboard_text');
      } catch {
        text = await navigator.clipboard.readText();
      }
      if (text && text.trim()) {
        setFreshUrl(text.trim());
        setCapturedFromBrowser(false);
        void verifyUrl(text.trim());
      }
    } catch {
      // Ignore
    }
  };

  const handleApply = async (restartFromBeginning = false) => {
    const trimmed = freshUrl.trim();
    if (!trimmed) return;
    setIsApplying(true);
    try {
      const updated = await invoke<DownloadItem>('refresh_download_link', {
        id: item.id,
        newUrl: trimmed,
        newCookie: capturedCookie ?? null,
        newReferer: capturedReferer ?? null,
        restartFromBeginning,
      });
      onSuccess(updated);
      onClose();
    } catch (err) {
      setProbeError(String(err));
    } finally {
      setIsApplying(false);
    }
  };

  const headerIconTone = probeError
    ? 'bg-[#3F1518] border-[#242429] text-[#F87171]'
    : hasSizeMismatch
    ? 'bg-[#451A03] border-[#242429] text-[#FBBF24]'
    : 'bg-[#172554] border-[#242429] text-[#60A5FA]';

  const resumeDisabled = !freshUrl.trim() || isApplying || isProbing;

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} titleId="refresh-link-title" maxWidthClass="w-[520px]">
      {/* Header (`51471`) — ZERO status badges */}
      <div className="min-h-[53px] px-[18px] py-3 bg-[#18181B] border-b border-[#1E1E22] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className={`w-7 h-7 rounded-[7px] border flex items-center justify-center ${headerIconTone}`}>
            <RefreshCw size={14} strokeWidth={1.8} />
          </span>
          <h1 id="refresh-link-title" className="text-[14px] font-semibold text-[#F4F4F5]">
            Refresh Download Link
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

      <div className="px-[18px] py-[14px] flex flex-col gap-3">
        {/* Group 1: FileOverview (`51471`) */}
        <div className="rounded-[12px] bg-[#18181B] border border-[#242429] p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <FileTypeBadge category={item.category} size="row" />
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-[#F4F4F5] truncate leading-snug">
                  {truncateFileName(item.fileName, 38)}
                </div>
                <div className="font-mono text-[11px] text-[#8B8B94]">
                  {formatBytes(item.downloadedSize)} /{' '}
                  {item.totalSize > 0 ? formatBytes(item.totalSize) : 'Unknown'}
                </div>
              </div>
            </div>
            <span className="font-mono text-[12px] text-[#60A5FA] shrink-0">
              {pct}% preserved
            </span>
          </div>
          <div className="w-full h-1 rounded-full bg-[#686873] overflow-hidden">
            <div className="h-full rounded-full bg-[#3B82F6]" style={{ width: `${pct}%` }} />
          </div>
        </div>

        {/* Group 2: Unified LinkCaptureCard (`51471`) */}
        <div className="rounded-[12px] bg-[#18181B] border border-[#242429] divide-y divide-[#1E1E22] overflow-hidden">
          {/* Source Page (`BrowserCapture`) */}
          <div className="px-[14px] py-3 flex flex-col gap-2">
            <span className="text-[12px] font-medium text-[#A1A1AA]">Source Page</span>
            <div className="flex items-center gap-3">
              <div className="flex-1 min-w-0 h-[30px] rounded-[8px] bg-[#141416] border border-[#71717A] px-3 flex items-center gap-2">
                <Globe size={12} className="text-[#8B8B94] shrink-0" />
                <span className="font-mono text-[11.5px] text-[#A1A1AA] truncate">
                  {sourcePageUrl}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopySource()}
                className="rheow-btn-ghost h-[30px] pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 shrink-0"
              >
                {copiedSource ? <Check size={12} className="text-[#10B981]" /> : <Copy size={12} />}
                <span>Copy</span>
              </button>
              <button
                type="button"
                onClick={handleOpenSourcePage}
                className={`${
                  !probeResult || probeError ? 'rheow-btn-primary' : 'rheow-btn-ghost'
                } h-[30px] pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 shrink-0`}
              >
                <ExternalLink size={12} />
                <span>Open Page</span>
              </button>
            </div>

            {/* Inline status line — omitted on probeError */}
            {!probeError && (
              <div className="flex items-center gap-2 text-[12px]">
                {capturedFromBrowser ? (
                  <>
                    <CheckCircle2 size={14} className="text-[#10B981] shrink-0" />
                    <span className="text-[#34D399]">
                      New download link captured from browser
                    </span>
                  </>
                ) : (
                  <>
                    <Radio size={14} className="text-[#60A5FA] shrink-0" />
                    <span className="text-[#93C5FD]">
                      Listening for new download link from browser…
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Fresh Download URL (`ManualUrl`) */}
          <div className="px-[14px] py-3 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <label htmlFor="refresh-fresh-url" className="text-[12px] font-medium text-[#A1A1AA]">
                Fresh Download URL
              </label>
              <button
                type="button"
                onClick={() => void handlePasteClipboard()}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#60A5FA] hover:text-[#93C5FD]"
              >
                <ClipboardPaste size={12} />
                <span>Paste Clipboard</span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              <input
                id="refresh-fresh-url"
                type="text"
                value={freshUrl}
                onChange={(e) => {
                  setFreshUrl(e.target.value);
                  setProbeError(null);
                }}
                placeholder="https://…"
                className={`flex-1 min-w-0 h-8 rounded-[8px] bg-[#141416] border px-3 font-mono text-[12px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none ${
                  probeError
                    ? 'border-[#EF4444]'
                    : hasSizeMismatch
                    ? 'border-[#D97706]'
                    : 'border-[#71717A] focus:border-[#3B82F6]'
                }`}
              />
              <button
                type="button"
                disabled={!freshUrl.trim() || isProbing}
                onClick={() => void verifyUrl(freshUrl, capturedCookie, capturedReferer)}
                className="rheow-btn-ghost h-8 pl-[11px] pr-[13px] text-[12px] font-medium flex items-center gap-1.5 shrink-0 disabled:border-[#3F3F46] disabled:text-[#8E8E98]"
              >
                {isProbing ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : probeError ? (
                  <RotateCw size={13} />
                ) : probeResult ? (
                  <RotateCw size={13} />
                ) : (
                  <Check size={13} />
                )}
                <span>
                  {isProbing
                    ? 'Checking…'
                    : probeError
                    ? 'Retry Check'
                    : probeResult
                    ? 'Re-check'
                    : 'Verify'}
                </span>
              </button>
            </div>

            {/* Size Mismatch Warning (`06P`) */}
            {hasSizeMismatch && probeResult && (
              <div className="rounded-[10px] bg-[#451A03] border border-[#B45309] px-3 py-2 flex flex-col gap-0.5 text-[12px]">
                <div className="flex items-center gap-1.5 font-semibold text-[#FBBF24]">
                  <AlertTriangle size={13} className="shrink-0" />
                  <span>
                    File Size Differs ({formatBytes(item.totalSize)} vs{' '}
                    {formatBytes(probeResult.total_size)})
                  </span>
                </div>
                <span className="text-[#FDE68A]">
                  Resuming may corrupt partial bytes if the target is a newer release.
                </span>
              </div>
            )}

            {/* Probe Error Inline Line (`06V`) */}
            {probeError && (
              <div className="flex items-center gap-1.5 text-[12px] text-[#F87171]">
                <XCircle size={13} className="shrink-0" />
                <span className="truncate">{probeError}</span>
              </div>
            )}

            {/* Single Resume Capability Line (`06P` / `06U` / `06V`) */}
            {(probeResult || probeError) && (
              <div
                className={`flex items-center gap-1.5 text-[12px] font-medium ${
                  probeResult?.supports_range ? 'text-[#34D399]' : 'text-[#F87171]'
                }`}
              >
                <Layers size={13} className="shrink-0" />
                <span>
                  {probeResult?.supports_range
                    ? 'Multi-Segment Resume Support'
                    : 'Multi-Segment Resume Not Supported'}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer (`51471`) */}
      <div className="px-[18px] py-[10px] bg-[#18181B] border-t border-[#1E1E22] flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          className="rheow-btn-ghost h-8 px-3 text-[12px] font-medium"
        >
          Cancel
        </button>

        {hasSizeMismatch ? (
          <>
            <button
              type="button"
              disabled={isApplying}
              onClick={() => void handleApply(true)}
              className="rheow-btn-secondary h-8 px-3 text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-45"
            >
              <RotateCw size={12} />
              <span>Download from Beginning</span>
            </button>
            <button
              type="button"
              disabled={isApplying}
              onClick={() => void handleApply(false)}
              className="rheow-btn-primary h-8 px-3.5 text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-45"
            >
              <Play size={12} />
              <span>Force Resume Anyway</span>
            </button>
          </>
        ) : probeError ? (
          <button
            type="button"
            disabled={!freshUrl.trim() || isApplying}
            onClick={() => void handleApply(false)}
            className="rheow-btn-secondary h-8 px-3.5 text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-45"
          >
            <Play size={12} />
            <span>Force Apply Anyway</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={resumeDisabled}
            onClick={() => void handleApply(false)}
            className={`h-8 pl-[11px] pr-[13px] rounded-[8px] text-[12px] font-medium flex items-center gap-1.5 ${
              resumeDisabled
                ? 'bg-[#1E293B] border border-[#334155] text-[#94A3B8] cursor-not-allowed'
                : 'rheow-btn-primary'
            }`}
          >
            <Play size={13} />
            <span>Resume Download</span>
          </button>
        )}
      </div>
    </ModalDialog>
  );
};
