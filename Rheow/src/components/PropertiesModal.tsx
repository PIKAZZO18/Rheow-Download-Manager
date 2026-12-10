import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  Gauge,
  Info,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { DownloadItem } from '../types/download';
import { openBrowserUrl } from '../lib/native-bridge';
import { formatBytes, formatSpeed } from '../utils/format';
import { computeConnectionLanes } from '../utils/segments';
import { Button } from './ui/Button';
import { FileTypeBadge } from './ui/FileTypeBadge';
import { ModalDialog, ModalFooter, ModalHeader } from './ui/ModalDialog';
import { StatusBadge } from './ui/StatusBadge';

export interface PropertiesModalProps {
  isOpen: boolean;
  item: DownloadItem | null;
  queueName?: string;
  maxConnections?: number;
  speedLimiterMode?: 'global' | 'per_download';
  globalSpeedLimitKb?: number | null;
  enableSpeedLimiterOnStartup?: boolean;
  isGlobalCapLive?: boolean;
  initialCookieRevealed?: boolean;
  initialScrollToBottom?: boolean;
  onClose: () => void;
  onCopyText: (value: string, successToast: string) => Promise<void> | void;
  onOpenFolder: (path: string) => void;
  onOpenFile: (path: string) => void;
  onPauseToggle: (id: string) => void;
  onRetry: (id: string) => void;
  onRefreshLink: (item: DownloadItem) => void;
  onLimitSpeed: (item: DownloadItem) => void;
  onCheckResumeSupport: (id: string) => Promise<boolean>;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatBytePair(done: number, total: number, preferCompact = false): string {
  if (total <= 0) return `${formatBytes(done)} / Unknown`;
  if (!preferCompact) return `${formatBytes(done)} / ${formatBytes(total)}`;

  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let totalScaled = total;
  while (totalScaled >= 1024 && idx < units.length - 1) {
    totalScaled /= 1024;
    idx += 1;
  }
  const doneScaled = done / 1024 ** idx;
  const fmt = (v: number) =>
    idx === 0 ? String(Math.round(v)) : v >= 100 ? String(Math.round(v)) : v.toFixed(1);
  if (done <= 0) {
    return `0 B / ${fmt(totalScaled)} ${units[idx]}`;
  }
  return `${fmt(doneScaled)} / ${fmt(totalScaled)} ${units[idx]}`;
}

function formatCapLabel(kb: number | null): string {
  if (!kb || kb <= 0) return 'Unlimited';
  if (kb >= 1024) return `Cap ${(kb / 1024).toFixed(1)} MB/s`;
  return `Cap ${kb} KB/s`;
}

function formatTimestamp(raw?: string): string {
  if (!raw || !raw.trim()) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  const day = String(d.getDate()).padStart(2, '0');
  const mon = MONTHS[d.getMonth()] ?? '';
  const yr = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${day} ${mon} ${yr}, ${hh}:${mm}:${ss}`;
}

function formatHttpDate(raw?: string): string {
  if (!raw || !raw.trim()) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  const day = String(d.getUTCDate()).padStart(2, '0');
  const mon = MONTHS[d.getUTCMonth()] ?? '';
  const yr = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${day} ${mon} ${yr} ${hh}:${mm}`;
}

function formatRefererHost(referer?: string): string {
  if (!referer || !referer.trim()) return '—';
  try {
    const parsed = new URL(referer);
    const path = parsed.pathname === '/' ? '' : parsed.pathname;
    return `${parsed.hostname}${path}`;
  } catch {
    return referer;
  }
}

function maskCookieValue(cookie: string): string {
  const dots = '•'.repeat(Math.min(28, Math.max(12, cookie.length)));
  return `${dots} (${cookie.length} chars)`;
}

type CopyKey = 'url' | 'path' | 'cookie' | null;

/**
 * Unified read-only inspector + quick-action modal matching FigCraft `06W`–`06Z`
 * (`Mintify Bites Design System`): Overview, Source/Save Path, HTTP/Auth Metadata,
 * masked Cookie Header, and live Connection Lanes (`#1..#N`).
 */
export const PropertiesModal: React.FC<PropertiesModalProps> = (props) => {
  const { isOpen, item, onClose, initialCookieRevealed = false } = props;
  const titleId = useId();

  if (!isOpen || !item) return null;

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="w-[560px] h-[min(676px,calc(100vh-32px))]"
      titleId={titleId}
    >
      <PropertiesModalContent
        key={`${item.id}:${initialCookieRevealed ? '1' : '0'}`}
        {...props}
        item={item}
        titleId={titleId}
      />
    </ModalDialog>
  );
};

interface PropertiesModalContentProps extends PropertiesModalProps {
  item: DownloadItem;
  titleId: string;
}

const PropertiesModalContent: React.FC<PropertiesModalContentProps> = ({
  isOpen,
  item,
  titleId,
  queueName = 'Main Queue',
  maxConnections = 8,
  speedLimiterMode = 'per_download',
  globalSpeedLimitKb,
  enableSpeedLimiterOnStartup = false,
  isGlobalCapLive = false,
  initialCookieRevealed = false,
  initialScrollToBottom = false,
  onClose,
  onCopyText,
  onOpenFolder,
  onOpenFile,
  onPauseToggle,
  onRetry,
  onRefreshLink,
  onLimitSpeed,
  onCheckResumeSupport,
}) => {
  const bodyRef = useRef<HTMLDivElement>(null);
  const [cookieRevealed, setCookieRevealed] = useState(initialCookieRevealed);
  const [copiedKey, setCopiedKey] = useState<CopyKey>(null);
  const [isCheckingResume, setIsCheckingResume] = useState(false);

  useEffect(() => {
    if (!isOpen || !initialScrollToBottom) return;
    const frame = window.requestAnimationFrame(() => {
      if (bodyRef.current) {
        bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen, initialScrollToBottom]);

  const lanes = useMemo(() => computeConnectionLanes(item, maxConnections), [item, maxConnections]);

  const isDownloading = item.status === 'downloading';
  const isCompleted = item.status === 'completed';
  const isPaused = item.status === 'paused';
  const isQueued = item.status === 'queued';
  const isError = item.status === 'error' || item.status === 'cancelled';
  const progressPct = Math.round(item.progressPercentage);
  const laneCount = lanes.length;

  const activeCapKb =
    item.speedLimitKb && item.speedLimitKb > 0
      ? item.speedLimitKb
      : speedLimiterMode === 'global' &&
          globalSpeedLimitKb &&
          globalSpeedLimitKb > 0 &&
          (enableSpeedLimiterOnStartup || isGlobalCapLive)
        ? globalSpeedLimitKb
        : null;

  const iconTone = isError ? 'red' : isCompleted ? 'green' : 'blue';
  const headerIcon = isError ? (
    <AlertTriangle size={14} strokeWidth={1.8} />
  ) : isCompleted ? (
    <CheckCircle2 size={14} strokeWidth={1.8} />
  ) : (
    <Info size={14} strokeWidth={1.8} />
  );

  const rightSummaryText = isCompleted
    ? 'Finished · 100%'
    : isError
      ? `Stopped · ${progressPct}% saved`
      : isPaused
        ? `Paused · ${progressPct}% saved`
        : isQueued
          ? `Queued · ${progressPct}%`
          : `${formatSpeed(item.speedBytesPerSecond || 0)} · ETA ${item.eta || '--:--'} · ${progressPct}%`;

  const rightSummaryColor = isCompleted
    ? 'text-ink-success-bright'
    : isError
      ? 'text-ink-danger-bright'
      : isPaused
        ? 'text-ink-warning-bright'
        : isQueued
          ? 'text-text-secondary'
          : 'text-accent-text';

  const resumeSupportLabel =
    item.supportsRange === false
      ? 'Not Supported'
      : isError
        ? 'Range Interrupted'
        : 'Multi-Segment Supported';
  const resumeSupportColor =
    item.supportsRange === false
      ? 'text-ink-danger-bright'
      : isError
        ? 'text-ink-warning-bright'
        : 'text-ink-success-bright';

  const laneGapClass =
    laneCount <= 8 ? 'gap-[5px]' : laneCount <= 16 ? 'gap-[3px]' : 'gap-[2px]';

  const openPageTarget = [item.referer, item.url].find(
    (candidate) => typeof candidate === 'string' && /^https?:\/\//i.test(candidate.trim())
  );

  const handleCopy = async (key: Exclude<CopyKey, null>, value: string, toast: string) => {
    await onCopyText(value, toast);
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((curr) => (curr === key ? null : curr));
    }, 1500);
  };

  const chipBtnCls =
    'h-[26px] px-[9px] rounded-sm border border-border-hover bg-bg-canvas text-[11px] font-medium text-text-secondary hover:text-text-primary hover:border-border-control inline-flex items-center gap-[5px] transition-colors shrink-0 disabled:opacity-45';

  // Dynamic metadata grid matching FigCraft 06W–06Z (renders always-relevant + populated fields without empty bloat)
  const kvEntries: Array<{ label: string; value: string; colorClass?: string; mono?: boolean; title?: string }> = [
    {
      label: 'Connections',
      value: laneCount === 1 ? '1 Single Stream' : `${laneCount} Parallel Streams`,
      colorClass: 'text-text-primary',
    },
    {
      label: 'Resume Support',
      value: resumeSupportLabel,
      colorClass: resumeSupportColor,
    },
  ];
  if (isCompleted) {
    kvEntries.push(
      { label: 'Created', value: formatTimestamp(item.createdAt), colorClass: 'text-text-secondary', mono: true },
      { label: 'Completed', value: formatTimestamp(item.completedAt), colorClass: 'text-ink-success-bright', mono: true },
      { label: 'ETag', value: item.eTag || '—', colorClass: 'text-text-secondary', mono: true, title: item.eTag || undefined },
      { label: 'Last-Modified', value: formatHttpDate(item.lastModified), colorClass: 'text-text-secondary', mono: true },
    );
    if (item.referer) {
      kvEntries.push({ label: 'Referer', value: formatRefererHost(item.referer), colorClass: 'text-text-secondary', mono: true, title: item.referer });
    }
    if (item.authUsername) {
      kvEntries.push({ label: 'Auth User', value: item.authUsername, colorClass: 'text-text-primary', mono: true });
    }
  } else {
    kvEntries.push({ label: 'ETag', value: item.eTag || '—', colorClass: 'text-text-secondary', mono: true, title: item.eTag || undefined });
    if (item.lastModified) {
      kvEntries.push({ label: 'Last-Modified', value: formatHttpDate(item.lastModified), colorClass: 'text-text-secondary', mono: true });
    }
    if (item.authUsername) {
      kvEntries.push({ label: 'Auth User', value: item.authUsername, colorClass: 'text-text-primary', mono: true });
    }
    if (!isError) {
      kvEntries.push(
        { label: 'Created', value: formatTimestamp(item.createdAt), colorClass: 'text-text-secondary', mono: true },
        { label: 'Referer', value: formatRefererHost(item.referer), colorClass: 'text-text-secondary', mono: true, title: item.referer || undefined },
      );
    }
  }
  const kvRows: Array<typeof kvEntries> = [];
  for (let i = 0; i < kvEntries.length; i += 2) {
    kvRows.push(kvEntries.slice(i, i + 2));
  }

  return (
    <>
      <ModalHeader
        title="Properties & Segments"
        titleId={titleId}
        icon={headerIcon}
        iconTone={iconTone}
        onClose={onClose}
      />

      <div
        ref={bodyRef}
        className="rheow-thin-scroll flex-1 min-h-0 overflow-y-auto pl-[18px] pr-[14px] py-[14px] flex flex-col gap-3"
      >
        {/* Section A: File Overview & 8px Responsive Segment Strip */}
        <div className="rheow-card p-[14px] flex flex-col gap-[10px] shrink-0">
          <div className="flex items-center justify-between gap-3 min-w-0">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <FileTypeBadge category={item.category} size="hero" />
              <div className="min-w-0 flex-1">
                <p
                  className="text-[13px] font-semibold text-text-primary truncate leading-[16px]"
                  title={item.fileName}
                >
                  {item.fileName}
                </p>
                <p className="text-[12px] text-text-secondary truncate leading-[15px] mt-0.5">
                  {item.category} · {queueName} · {formatCapLabel(activeCapKb)}
                </p>
              </div>
            </div>
            <StatusBadge
              status={item.status}
              label={item.status === 'error' ? 'Error' : undefined}
              className="shrink-0"
            />
          </div>

          <div className="flex items-center justify-between gap-3 text-[12px] font-mono leading-[15px]">
            <span className="text-text-secondary tabular-nums">
              {formatBytePair(item.downloadedSize, item.totalSize)}
            </span>
            <span className={`font-medium tabular-nums shrink-0 ${rightSummaryColor}`}>
              {rightSummaryText}
            </span>
          </div>

          <div
            role="progressbar"
            aria-label={`Segment progress for ${item.fileName}`}
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className={`flex items-center ${laneGapClass} w-full h-2`}
          >
            {lanes.map((lane) => {
              const barColor = isError
                ? lane.percent >= 100
                  ? 'bg-status-success'
                  : 'bg-status-danger'
                : isPaused
                  ? 'bg-status-warning'
                  : isCompleted || lane.percent >= 100
                    ? 'bg-status-success'
                    : 'bg-accent-primary';
              return (
                <div
                  key={lane.index}
                  title={`Lane #${lane.index + 1}: ${lane.percent}%`}
                  className="flex-1 min-w-[3px] h-2 rounded-full bg-track overflow-hidden"
                >
                  {lane.percent > 0 && (
                    <div
                      className={`h-full rounded-full transition-[width] duration-150 ease-out motion-reduce:transition-none ${barColor}`}
                      style={{ width: `${lane.percent}%` }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Optional Error Summary */}
        {isError && (
          <div className="rounded-md bg-surface-danger-subtle border border-border-danger-soft px-3 py-[10px] flex items-start gap-2 shrink-0">
            <AlertTriangle
              size={14}
              strokeWidth={1.8}
              className="text-ink-danger-bright shrink-0 mt-[1px]"
              aria-hidden="true"
            />
            <p className="font-mono text-[12px] text-ink-danger-bright leading-[15px] break-words max-h-[112px] overflow-y-auto flex-1 min-w-0">
              {item.errorMessage || 'Download interrupted — refresh URL or retry to resume.'}
            </p>
          </div>
        )}

        {/* Section B: Source URL & Save Path */}
        <div className="rheow-card overflow-hidden shrink-0">
          <div className="px-[14px] py-2.5 border-b border-border-divider flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-text-muted">Source URL</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy('url', item.url, 'Download link copied to clipboard')
                  }
                  className={chipBtnCls}
                >
                  {copiedKey === 'url' ? (
                    <Check size={11} className="text-status-success" aria-hidden="true" />
                  ) : (
                    <Copy size={11} aria-hidden="true" />
                  )}
                  <span>{copiedKey === 'url' ? 'Copied' : 'Copy URL'}</span>
                </button>
                <button
                  type="button"
                  disabled={!openPageTarget}
                  onClick={() => {
                    if (openPageTarget) {
                      void openBrowserUrl(openPageTarget);
                    }
                  }}
                  className={chipBtnCls}
                >
                  <ExternalLink size={11} aria-hidden="true" />
                  <span>Open Page</span>
                </button>
              </div>
            </div>
            <div
              title={item.url}
              className="h-[30px] px-2.5 rounded-sm bg-bg-canvas border border-border-default flex items-center min-w-0"
            >
              <span className="font-mono text-[12px] text-text-primary truncate">{item.url}</span>
            </div>
          </div>

          <div className="px-[14px] py-2.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-text-muted">Save Path</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy('path', item.destinationPath, 'Save path copied to clipboard')
                  }
                  className={chipBtnCls}
                >
                  {copiedKey === 'path' ? (
                    <Check size={11} className="text-status-success" aria-hidden="true" />
                  ) : (
                    <Copy size={11} aria-hidden="true" />
                  )}
                  <span>{copiedKey === 'path' ? 'Copied' : 'Copy Path'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenFolder(item.destinationPath)}
                  className={chipBtnCls}
                >
                  <FolderOpen size={11} aria-hidden="true" />
                  <span>Open Folder</span>
                </button>
              </div>
            </div>
            <div
              title={item.destinationPath}
              className="h-[30px] px-2.5 rounded-sm bg-bg-canvas border border-border-default flex items-center min-w-0"
            >
              <span className="font-mono text-[12px] text-text-primary truncate">
                {item.destinationPath}
              </span>
            </div>
          </div>
        </div>

        {/* Section C: Transfer, HTTP & Masked Cookie Metadata */}
        <div className="rheow-card overflow-hidden shrink-0">
          {kvRows.map((pair, rIdx) => (
            <div key={rIdx} className="grid grid-cols-2 border-b border-border-divider">
              {pair.map((cell) => (
                <div key={cell.label} className="px-3 py-2 min-w-0">
                  <p className="text-[11px] font-medium text-text-muted leading-[13px]">{cell.label}</p>
                  <p
                    title={cell.title}
                    className={`text-[12px] leading-[15px] mt-[2px] truncate ${
                      cell.mono ? 'font-mono ' : ''
                    }${cell.colorClass || 'text-text-primary'}`}
                  >
                    {cell.value}
                  </p>
                </div>
              ))}
            </div>
          ))}

          <div className="px-3 py-[9px] flex items-center justify-between gap-2.5 min-w-0">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium text-text-muted leading-[13px]">Cookie Header</p>
              {item.cookie ? (
                <p
                  title={cookieRevealed ? item.cookie : undefined}
                  className={`font-mono text-[12px] leading-[15px] mt-[2px] truncate ${
                    cookieRevealed ? 'text-text-primary' : 'text-text-secondary'
                  }`}
                >
                  {cookieRevealed ? item.cookie : maskCookieValue(item.cookie)}
                </p>
              ) : (
                <p className="text-[12px] leading-[15px] text-text-muted mt-[2px]">None</p>
              )}
            </div>

            {item.cookie && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setCookieRevealed((v) => !v)}
                  className={`h-[26px] px-[9px] rounded-sm border text-[11px] font-medium inline-flex items-center gap-[5px] transition-colors shrink-0 ${
                    cookieRevealed
                      ? 'bg-surface-info-subtle border-accent-primary text-text-info-light'
                      : 'bg-bg-canvas border-border-hover text-text-secondary hover:text-text-primary hover:border-border-control'
                  }`}
                >
                  {cookieRevealed ? (
                    <EyeOff size={11} aria-hidden="true" />
                  ) : (
                    <Eye size={11} aria-hidden="true" />
                  )}
                  <span>{cookieRevealed ? 'Hide' : 'Show'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      'cookie',
                      item.cookie ?? '',
                      'Cookie header copied to clipboard'
                    )
                  }
                  className={chipBtnCls}
                >
                  {copiedKey === 'cookie' ? (
                    <Check size={11} className="text-status-success" aria-hidden="true" />
                  ) : (
                    <Copy size={11} aria-hidden="true" />
                  )}
                  <span>{copiedKey === 'cookie' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Section D: Connection Lanes (Option A: clean lanes #1..#N, no raw chunk table) */}
        <div className="rheow-card px-[14px] py-3 flex flex-col gap-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[12px] font-semibold text-text-primary">Connection Lanes</h2>
            <span className="text-[11px] text-text-muted tabular-nums">
              {laneCount === 1 ? '1 Single Stream' : `${laneCount} Parallel Streams`}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {lanes.map((lane) => {
              const textColor =
                isError && lane.percent < 100
                  ? 'text-ink-danger-bright'
                  : isCompleted || lane.percent >= 100
                    ? 'text-ink-success-bright'
                    : lane.percent > 0
                      ? isPaused
                        ? 'text-ink-warning-bright'
                        : 'text-accent-text'
                      : 'text-text-muted';
              const barColor =
                isError && lane.percent < 100
                  ? 'bg-status-danger'
                  : isPaused
                    ? 'bg-status-warning'
                    : isCompleted || lane.percent >= 100
                      ? 'bg-status-success'
                      : 'bg-accent-primary';

              return (
                <div
                  key={lane.index}
                  className="bg-bg-canvas border border-border-default rounded-md px-2.5 py-[7px] flex flex-col gap-[5px] min-w-0"
                >
                  <div className="flex items-center justify-between gap-1.5 font-mono text-[11px] min-w-0">
                    <span className="font-medium text-text-primary shrink-0">
                      Lane #{lane.index + 1}
                    </span>
                    <span className={`truncate tabular-nums ${textColor}`}>
                      {formatBytePair(lane.downloadedBytes, lane.totalBytes, true)} · {lane.percent}%
                    </span>
                  </div>
                  <div className="w-full h-[5px] rounded-full bg-track overflow-hidden">
                    {lane.percent > 0 && (
                      <div
                        className={`h-full rounded-full transition-[width] duration-150 ease-out motion-reduce:transition-none ${barColor}`}
                        style={{ width: `${lane.percent}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Contextual Footer (exact 53px height matching FigCraft) */}
      <ModalFooter align="between" className="h-[53px] py-[10px]">
        <div className="flex items-center gap-2">
          {isCompleted ? (
            <Button
              variant="ghost"
              leftIcon={<FolderOpen size={13} strokeWidth={1.8} aria-hidden="true" />}
              onClick={() => onOpenFolder(item.destinationPath)}
            >
              Open Folder
            </Button>
          ) : (
            <>
              <Button
                variant="ghost"
                disabled={isCheckingResume}
                leftIcon={
                  isCheckingResume ? (
                    <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <ShieldCheck size={13} strokeWidth={1.8} aria-hidden="true" />
                  )
                }
                onClick={async () => {
                  setIsCheckingResume(true);
                  try {
                    await onCheckResumeSupport(item.id);
                  } finally {
                    setIsCheckingResume(false);
                  }
                }}
              >
                {isCheckingResume ? 'Checking…' : 'Check Resume'}
              </Button>
              {!isError && (
                <Button
                  variant="ghost"
                  leftIcon={<Gauge size={13} strokeWidth={1.8} aria-hidden="true" />}
                  onClick={() => onLimitSpeed(item)}
                >
                  Limit Speed…
                </Button>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>

          {isCompleted ? (
            <Button
              variant="primary"
              leftIcon={<FileText size={13} strokeWidth={1.8} aria-hidden="true" />}
              onClick={() => {
                onOpenFile(item.destinationPath);
                onClose();
              }}
            >
              Open File
            </Button>
          ) : isError ? (
            <>
              <Button
                variant="secondary"
                leftIcon={<RefreshCw size={13} strokeWidth={1.8} aria-hidden="true" />}
                onClick={() => {
                  onRetry(item.id);
                  onClose();
                }}
              >
                Retry
              </Button>
              <Button
                variant="primary"
                leftIcon={<RefreshCw size={13} strokeWidth={1.8} aria-hidden="true" />}
                onClick={() => {
                  onClose();
                  onRefreshLink(item);
                }}
              >
                Refresh Link…
              </Button>
            </>
          ) : (
            <Button
              variant="primary"
              leftIcon={
                isDownloading ? (
                  <Pause size={13} strokeWidth={1.8} aria-hidden="true" />
                ) : (
                  <Play size={13} strokeWidth={1.8} aria-hidden="true" />
                )
              }
              onClick={() => onPauseToggle(item.id)}
            >
              {isDownloading ? 'Pause Download' : 'Resume Download'}
            </Button>
          )}
        </div>
      </ModalFooter>
    </>
  );
};
