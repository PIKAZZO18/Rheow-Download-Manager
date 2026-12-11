import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Globe,
  Layers,
  Loader2,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { nativeBridge } from '../lib/native-bridge';
import type {
  BrowserAddDownloadPayload,
  DownloadItem,
  ProbeResult,
} from '../types/download';
import { extractDomainFromUrl } from '../types/download';
import { formatBytes, truncateFileName } from '../utils/format';
import { Button } from './ui/Button';
import { FileTypeBadge } from './ui/FileTypeBadge';
import { ModalDialog, ModalFooter, ModalHeader } from './ui/ModalDialog';

export interface RefreshLinkInitialState {
  state: 'listening' | 'verified' | 'size-mismatch' | 'probe-error';
  sourcePage?: string;
  freshUrl?: string;
  capturedFromBrowser?: string;
  probedSize?: number;
  supportsRange?: boolean;
  errorMessage?: string;
}

export interface RefreshLinkModalProps {
  isOpen: boolean;
  item: DownloadItem | null;
  onClose: () => void;
  onSuccess: (updatedItem: DownloadItem) => void;
  incomingBrowserAdd?: Partial<BrowserAddDownloadPayload> | null;
  onClearIncomingBrowserAdd?: () => void;
  connectionTimeoutSeconds?: number;
  /** Optional deterministic initial state for `?__mock=` / Playwright verification (`06F`, `06P`, `06U`, `06V`). */
  initialState?: RefreshLinkInitialState;
}

function formatCompactBytePair(downloaded: number, total: number): string {
  if (total <= 0) {
    return `${formatBytes(downloaded)} / Unknown`;
  }
  const dlStr = formatBytes(downloaded);
  const totStr = formatBytes(total);
  const [dlVal, dlUnit] = dlStr.split(' ');
  const [totVal, totUnit] = totStr.split(' ');
  if (dlUnit && dlUnit === totUnit) {
    return `${dlVal} / ${totVal} ${totUnit}`;
  }
  return `${dlStr} / ${totStr}`;
}

function buildInitialProbeResult(
  item: DownloadItem,
  initialState?: RefreshLinkInitialState
): ProbeResult | null {
  if (!initialState) return null;
  if (initialState.state !== 'verified' && initialState.state !== 'size-mismatch') {
    return null;
  }
  return {
    url: initialState.freshUrl ?? item.url,
    filename: item.fileName,
    category: item.category,
    total_size: initialState.probedSize ?? item.totalSize,
    supports_range: initialState.supportsRange !== false,
    etag: item.eTag ?? null,
    last_modified: item.lastModified ?? null,
  };
}

function buildInitialProbeError(initialState?: RefreshLinkInitialState): string | null {
  if (initialState?.state !== 'probe-error') return null;
  return (
    initialState.errorMessage ??
    'Server returned HTTP 403. Open source page or paste another URL.'
  );
}

interface RefreshLinkContentProps {
  item: DownloadItem;
  onClose: () => void;
  onSuccess: (updatedItem: DownloadItem) => void;
  incomingBrowserAdd?: Partial<BrowserAddDownloadPayload> | null;
  onClearIncomingBrowserAdd?: () => void;
  connectionTimeoutSeconds?: number;
  initialState?: RefreshLinkInitialState;
}

const RefreshLinkContent: React.FC<RefreshLinkContentProps> = ({
  item,
  onClose,
  onSuccess,
  incomingBrowserAdd,
  onClearIncomingBrowserAdd,
  connectionTimeoutSeconds = 30,
  initialState,
}) => {
  const [freshUrl, setFreshUrl] = useState(() => initialState?.freshUrl ?? '');
  const [capturedBrowser, setCapturedBrowser] = useState<string | null>(
    () => initialState?.capturedFromBrowser ?? null
  );
  const [capturedCookie, setCapturedCookie] = useState<string | undefined>(undefined);
  const [capturedReferer, setCapturedReferer] = useState<string | undefined>(undefined);
  const [isProbing, setIsProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<ProbeResult | null>(() =>
    buildInitialProbeResult(item, initialState)
  );
  const [probeError, setProbeError] = useState<string | null>(() =>
    buildInitialProbeError(initialState)
  );
  const [isApplying, setIsApplying] = useState(false);
  const [copiedSource, setCopiedSource] = useState(false);

  const verifyUrl = useCallback(
    async (targetUrl: string, cookie?: string | null, referer?: string | null) => {
      const trimmed = targetUrl.trim();
      if (!trimmed) return;
      setIsProbing(true);
      setProbeError(null);
      setProbeResult(null);
      try {
        const res = await nativeBridge.probeDownload({
          url: trimmed,
          cookie: cookie ?? null,
          referer: referer ?? null,
          timeoutSeconds: connectionTimeoutSeconds,
        });
        setProbeResult(res);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : typeof err === 'string' && err.trim()
              ? err
              : 'Server rejected the link. Open source page or paste another URL.';
        setProbeError(message);
      } finally {
        setIsProbing(false);
      }
    },
    [connectionTimeoutSeconds]
  );

  // Auto-capture link intercepted from browser extension while modal is open
  useEffect(() => {
    const incomingUrl = incomingBrowserAdd?.url;
    if (!incomingUrl) return;
    let cancelled = false;
    const nextCookie = incomingBrowserAdd.cookie ?? undefined;
    const nextReferer = incomingBrowserAdd.referer ?? undefined;

    const capture = async () => {
      await Promise.resolve();
      if (cancelled) return;
      setFreshUrl(incomingUrl);
      setCapturedBrowser('browser');
      setCapturedCookie(nextCookie);
      setCapturedReferer(nextReferer);
      onClearIncomingBrowserAdd?.();
      await verifyUrl(incomingUrl, nextCookie, nextReferer);
    };

    void capture();
    return () => {
      cancelled = true;
    };
  }, [incomingBrowserAdd, onClearIncomingBrowserAdd, verifyUrl]);

  const pct = Math.min(100, Math.max(0, Math.round(item.progressPercentage || 0)));
  const sourcePageUrl = initialState?.sourcePage || item.referer || item.url;
  const hasSizeMismatch =
    probeResult !== null &&
    item.totalSize > 0 &&
    probeResult.total_size > 0 &&
    probeResult.total_size !== item.totalSize;

  const handleOpenSourcePage = () => {
    if (!/^https?:\/\//i.test(sourcePageUrl.trim())) return;
    void nativeBridge.openBrowserUrl(sourcePageUrl).catch(() => {});
  };

  const handleCopySource = async () => {
    try {
      await nativeBridge.copyTextToClipboard(sourcePageUrl);
      setCopiedSource(true);
      window.setTimeout(() => setCopiedSource(false), 1600);
    } catch {
      try {
        await navigator.clipboard.writeText(sourcePageUrl);
        setCopiedSource(true);
        window.setTimeout(() => setCopiedSource(false), 1600);
      } catch {
        // Ignore clipboard errors
      }
    }
  };

  const handlePasteClipboard = async () => {
    try {
      let text = '';
      try {
        text = await nativeBridge.readClipboardText();
      } catch {
        text = await navigator.clipboard.readText();
      }
      if (text && text.trim()) {
        const trimmed = text.trim();
        setFreshUrl(trimmed);
        setCapturedBrowser(null);
        void verifyUrl(trimmed);
      }
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleApply = async (restartFromBeginning = false) => {
    const trimmed = freshUrl.trim();
    if (!trimmed) return;
    setIsApplying(true);
    try {
      let sameOrigin = false;
      try {
        sameOrigin = new URL(item.url).origin === new URL(trimmed).origin;
      } catch {
        sameOrigin = false;
      }

      const nextCookie = sameOrigin
        ? (capturedCookie ?? item.cookie ?? null)
        : (capturedCookie ?? null);
      const nextReferer = sameOrigin
        ? (capturedReferer ?? item.referer ?? null)
        : (capturedReferer ?? null);

      await nativeBridge.refreshDownloadLink({
        id: item.id,
        url: trimmed,
        cookie: nextCookie,
        referer: nextReferer,
        etag: probeResult?.etag ?? item.eTag ?? null,
        lastModified: probeResult?.last_modified ?? item.lastModified ?? null,
        restartFromBeginning,
      });

      const updatedItem: DownloadItem = {
        ...item,
        url: trimmed,
        domain: extractDomainFromUrl(trimmed),
        cookie: nextCookie ?? undefined,
        referer: nextReferer ?? undefined,
        authUsername: sameOrigin ? item.authUsername : undefined,
        eTag: probeResult?.etag ?? item.eTag,
        lastModified: probeResult?.last_modified ?? item.lastModified,
        totalSize:
          restartFromBeginning && probeResult && probeResult.total_size > 0
            ? probeResult.total_size
            : item.totalSize,
        downloadedSize: restartFromBeginning ? 0 : item.downloadedSize,
        progressPercentage: restartFromBeginning ? 0 : item.progressPercentage,
        supportsRange: probeResult ? probeResult.supports_range : item.supportsRange,
        status: 'downloading',
        errorMessage: undefined,
      };
      onSuccess(updatedItem);
      onClose();
    } catch (err) {
      setProbeError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsApplying(false);
    }
  };

  const headerIconTone = probeError ? 'red' : hasSizeMismatch ? 'amber' : 'blue';
  const resumeDisabled = !freshUrl.trim() || isApplying || isProbing;
  const isVerifiedMatch = probeResult !== null && !hasSizeMismatch && !probeError;

  const urlInputBorderClass = probeError
    ? 'border-border-danger-subtle focus:border-border-danger-subtle'
    : hasSizeMismatch
      ? 'border-border-warning-subtle focus:border-border-warning-subtle'
      : isVerifiedMatch
        ? 'border-accent-primary focus:border-accent-primary'
        : 'border-border-input focus:border-accent-primary';

  return (
    <>
      {/* Header (`53px`) — ZERO status badges */}
      <ModalHeader
        title="Refresh Download Link"
        titleId="refresh-link-title"
        icon={<RefreshCw size={14} strokeWidth={1.8} />}
        iconTone={headerIconTone}
        onClose={onClose}
      />

      <div className="px-[18px] py-[14px] flex flex-col gap-3 min-h-0 flex-1 overflow-y-auto custom-scrollbar">
        {/* Group 1: FileOverview */}
        <div className="rounded-lg bg-bg-card border border-border-default p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <FileTypeBadge category={item.category} size="row" />
              <div className="min-w-0 flex flex-col gap-[1px]">
                <div
                  className="text-[13px] font-medium leading-[1.4] text-text-primary truncate"
                  title={item.fileName}
                >
                  {truncateFileName(item.fileName, 38)}
                </div>
                <div className="font-mono text-[11px] font-normal leading-[1.2] text-text-muted">
                  {formatCompactBytePair(item.downloadedSize, item.totalSize)}
                </div>
              </div>
            </div>
            <span className="font-mono text-[12px] font-normal leading-[1.2] text-accent-text shrink-0">
              {pct}% preserved
            </span>
          </div>
          <div className="w-full h-1 rounded-full bg-track overflow-hidden">
            <div
              className="h-full rounded-full bg-accent-primary"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Group 2: Unified LinkCaptureCard */}
        <div className="rounded-lg bg-bg-card border border-border-default divide-y divide-border-divider overflow-hidden">
          {/* Source Page (`BrowserCapture`) */}
          <div className="px-[14px] py-3 flex flex-col gap-2">
            <span className="text-[12px] font-medium leading-[1.35] text-text-secondary">
              Source Page
            </span>
            <div className="flex items-center">
              <div className="flex-1 min-w-0 h-[30px] rounded-md bg-bg-canvas border border-border-input px-3 flex items-center gap-2 select-text">
                <Globe
                  size={13}
                  strokeWidth={1.8}
                  className="text-text-muted shrink-0"
                  aria-hidden="true"
                />
                <span className="font-mono text-[12px] font-normal leading-[1.2] text-text-primary truncate">
                  {sourcePageUrl}
                </span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-[30px] rounded-md pl-[11px] pr-[13px]"
                  leftIcon={
                    copiedSource ? (
                      <Check
                        size={12}
                        strokeWidth={2}
                        className="text-status-success"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy size={12} strokeWidth={1.8} aria-hidden="true" />
                    )
                  }
                  onClick={() => void handleCopySource()}
                >
                  Copy
                </Button>
                <Button
                  variant={!probeResult || probeError ? 'primary' : 'ghost'}
                  size="sm"
                  className="h-[30px] rounded-md pl-[11px] pr-[13px]"
                  leftIcon={<ExternalLink size={12} strokeWidth={1.8} aria-hidden="true" />}
                  onClick={handleOpenSourcePage}
                >
                  Open Page
                </Button>
              </div>
            </div>

            {/* Inline CaptureStatus — omitted on probeError (`06V`) */}
            {!probeError && (
              <div className="flex items-center gap-2 text-[12px] font-normal leading-[1.45]">
                {capturedBrowser ? (
                  <>
                    <CheckCircle2
                      size={14}
                      strokeWidth={1.8}
                      className="text-status-success shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-ink-success-bright">
                      New download link captured from {capturedBrowser}
                    </span>
                  </>
                ) : (
                  <>
                    <Radio
                      size={14}
                      strokeWidth={1.8}
                      className="text-accent-text shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-ink-info-light">
                      Listening for new download link from browser&hellip;
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Fresh Download URL (`ManualUrl`) */}
          <div className="px-[14px] py-3 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="refresh-fresh-url"
                className="text-[12px] font-medium leading-[1.35] text-text-secondary"
              >
                Fresh Download URL
              </label>
              <button
                type="button"
                onClick={() => void handlePasteClipboard()}
                className="inline-flex items-center gap-1 text-[11px] font-medium leading-[1.35] text-accent-text hover:text-ink-info-light transition-colors"
              >
                <ClipboardPaste size={12} strokeWidth={1.8} aria-hidden="true" />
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
                  setProbeResult(null);
                  setCapturedBrowser(null);
                  setCapturedCookie(undefined);
                  setCapturedReferer(undefined);
                }}
                placeholder="https://..."
                className={`flex-1 min-w-0 h-8 rounded-md bg-bg-canvas border px-3 font-mono text-[12px] font-normal leading-[1.2] text-text-primary placeholder:text-text-muted focus:outline-none select-text truncate transition-colors ${urlInputBorderClass}`}
              />
              <Button
                variant="ghost"
                size="md"
                disabled={!freshUrl.trim() || isProbing}
                onClick={() => void verifyUrl(freshUrl, capturedCookie, capturedReferer)}
                className="disabled:opacity-100 disabled:bg-btn-disabled-bg disabled:border-border-zinc disabled:text-btn-disabled-text"
                leftIcon={
                  isProbing ? (
                    <Loader2
                      size={13}
                      strokeWidth={2}
                      className="animate-spin"
                      aria-hidden="true"
                    />
                  ) : probeError || probeResult ? (
                    <RefreshCw size={13} strokeWidth={1.8} aria-hidden="true" />
                  ) : (
                    <Check size={13} strokeWidth={2} aria-hidden="true" />
                  )
                }
              >
                {isProbing
                  ? 'Checking\u2026'
                  : probeError
                    ? 'Retry Check'
                    : probeResult
                      ? 'Re-check'
                      : 'Verify'}
              </Button>
            </div>
          </div>
        </div>

        {/* Size Mismatch Warning (`06P`) — outside LinkCaptureCard */}
        {hasSizeMismatch && probeResult && (
          <div className="rounded-popover bg-surface-warning-subtle border border-border-warning-subtle px-3 py-2.5 flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-[12px] font-medium leading-[1.35] text-ink-warning-light">
              <AlertTriangle
                size={14}
                strokeWidth={1.8}
                className="text-ink-warning-bright shrink-0"
                aria-hidden="true"
              />
              <span>
                File Size Differs ({formatBytes(item.totalSize)} vs{' '}
                {formatBytes(probeResult.total_size)})
              </span>
            </div>
            <span className="text-[12px] font-normal leading-[1.45] text-ink-warning-light">
              Resuming may corrupt partial bytes if the target is a newer release.
            </span>
          </div>
        )}

        {/* Verified / Size-Mismatch Resume Support Line (`06P` / `06U`) */}
        {probeResult && !probeError && (
          <div
            className={`px-0.5 pt-0.5 flex items-center gap-2 text-[12px] font-medium leading-[1.35] ${
              probeResult.supports_range ? 'text-ink-success-bright' : 'text-ink-danger-bright'
            }`}
          >
            <Layers size={14} strokeWidth={1.8} className="shrink-0" aria-hidden="true" />
            <span>
              {probeResult.supports_range
                ? 'Multi-Segment Resume Support'
                : 'Multi-Segment Resume Not Supported'}
            </span>
          </div>
        )}

        {/* Probe Error Summary (`06V`) — outside LinkCaptureCard */}
        {probeError && (
          <div className="px-0.5 pt-1 flex flex-col gap-2">
            <div className="flex items-start gap-2 text-[12px] font-normal leading-[1.45] text-ink-danger-light min-w-0">
              <XCircle
                size={14}
                strokeWidth={1.8}
                className="text-ink-danger-bright shrink-0 mt-[2px]"
                aria-hidden="true"
              />
              <span className="min-w-0 break-words max-h-[84px] overflow-y-auto custom-scrollbar">
                {probeError}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[12px] font-medium leading-[1.35] text-ink-danger-bright">
              <Layers size={14} strokeWidth={1.8} className="shrink-0" aria-hidden="true" />
              <span>Multi-Segment Resume Not Supported</span>
            </div>
          </div>
        )}
      </div>

      {/* Footer (`53px`) */}
      <ModalFooter align={hasSizeMismatch ? 'between' : 'end'} className="py-[10px] gap-3">
        <Button variant="ghost" size="md" className="px-3" onClick={onClose}>
          Cancel
        </Button>

        {hasSizeMismatch ? (
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="md"
              disabled={isApplying}
              leftIcon={<RotateCcw size={13} strokeWidth={1.8} aria-hidden="true" />}
              onClick={() => void handleApply(true)}
            >
              Download from Beginning
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={isApplying}
              leftIcon={<Play size={13} strokeWidth={1.8} aria-hidden="true" />}
              onClick={() => void handleApply(false)}
            >
              Force Resume Anyway
            </Button>
          </div>
        ) : probeError ? (
          <Button
            variant="ghost"
            size="md"
            disabled={!freshUrl.trim() || isApplying}
            leftIcon={<Play size={13} strokeWidth={1.8} aria-hidden="true" />}
            onClick={() => void handleApply(false)}
          >
            Force Apply Anyway
          </Button>
        ) : (
          <Button
            variant={resumeDisabled ? 'outline' : 'primary'}
            size="md"
            disabled={resumeDisabled}
            className={
              resumeDisabled
                ? 'disabled:opacity-100 bg-btn-primary-disabled-bg border-btn-primary-disabled-border text-btn-primary-disabled-text'
                : undefined
            }
            leftIcon={<Play size={13} strokeWidth={1.8} aria-hidden="true" />}
            onClick={() => void handleApply(false)}
          >
            Resume Download
          </Button>
        )}
      </ModalFooter>
    </>
  );
};

/**
 * `RefreshLinkModal` matching FigCraft `06F` (`51197`), `06P` (`51541`),
 * `06U` (`51900`), and `06V` (`52248`):
 * - Two visual cards (`FileOverview` + unified `LinkCaptureCard` with hairline divider)
 * - `SizeDiffWarning`, `ProbeErrorSummary`, and `ResumeSupport` rendered directly below `LinkCaptureCard`
 * - Zero header status badges; inline Source Page capture status omitted on `probeError`
 * - Never displays `"File size matches"`; single colored resume capability line only
 * - All IPC routed through `nativeBridge` (`probeDownload`, `openBrowserUrl`, `refreshDownloadLink`, `readClipboardText`).
 */
export const RefreshLinkModal: React.FC<RefreshLinkModalProps> = ({
  isOpen,
  item,
  onClose,
  onSuccess,
  incomingBrowserAdd,
  onClearIncomingBrowserAdd,
  connectionTimeoutSeconds,
  initialState,
}) => {
  if (!isOpen || !item) return null;

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      titleId="refresh-link-title"
      maxWidthClass="w-[520px]"
    >
      <RefreshLinkContent
        key={`${item.id}:${initialState?.state ?? 'live'}:${initialState?.freshUrl ?? ''}`}
        item={item}
        onClose={onClose}
        onSuccess={onSuccess}
        incomingBrowserAdd={incomingBrowserAdd}
        onClearIncomingBrowserAdd={onClearIncomingBrowserAdd}
        connectionTimeoutSeconds={connectionTimeoutSeconds}
        initialState={initialState}
      />
    </ModalDialog>
  );
};
