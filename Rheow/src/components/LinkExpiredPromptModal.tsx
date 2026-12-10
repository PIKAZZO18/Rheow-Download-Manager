import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, AlertTriangle, ChevronDown, RefreshCw, RotateCw } from 'lucide-react';
import type { DownloadItem } from '../types/download';
import { formatBytes, truncateFileName } from '../utils/format';
import { resolveMotionTransition, springSnappy } from '../utils/motion';
import { Button } from './ui/Button';
import { ModalDialog, ModalFooter, ModalHeader } from './ui/ModalDialog';

export interface LinkExpiredPromptModalProps {
  isOpen: boolean;
  item: DownloadItem | null;
  errorMessage?: string;
  onRefreshClick: (item: DownloadItem) => void;
  onRetry: (id: string) => void;
  onDismiss: () => void;
}

interface ParsedExpiredError {
  summary: string;
  details: string[];
  isLong: boolean;
}

function parseExpiredError(raw: string): ParsedExpiredError {
  const trimmed = raw.trim();
  const segmentMatches = trimmed.match(/\bSegment\s+\d+\b/gi) ?? [];
  const isLong = segmentMatches.length > 1 || trimmed.length > 220;

  if (!isLong) {
    return { summary: trimmed, details: [], isLong: false };
  }

  // Split grouped segment errors into readable lines (keep "; refusing to..." attached to its segment)
  const lines = trimmed
    .split(/;\s*(?=Segment\s+\d+\b)/i)
    .map((line) => line.trim())
    .filter(Boolean);

  const count = Math.max(segmentMatches.length, lines.length);
  const httpMatch = trimmed.match(/\bHTTP\s+(401|403|404|410|429|5\d{2})\b/i);

  let summary: string;
  if (/HTTP\s+200\s+without\s+a\s+matching\s+range/i.test(trimmed)) {
    summary = `Server returned HTTP 200 without a valid byte range across ${count} segments — the download link likely expired or redirected.`;
  } else if (httpMatch) {
    summary = `Server rejected the request (HTTP ${httpMatch[1]}) across ${count} segments. Refresh the download link to continue.`;
  } else {
    summary = `Transfer interrupted across ${count} segments. Refresh the download link or retry.`;
  }

  return {
    summary,
    details: lines.length > 1 ? lines : [trimmed],
    isLong: true,
  };
}

/**
 * `LinkExpiredPromptModal` matching FigCraft `06G` (`33369`).
 */
export const LinkExpiredPromptModal: React.FC<LinkExpiredPromptModalProps> = ({
  isOpen,
  item,
  errorMessage,
  onRefreshClick,
  onRetry,
  onDismiss,
}) => {
  const [detailsOpen, setDetailsOpen] = useState(false);

  if (!isOpen || !item) return null;

  const pct = Math.min(100, Math.max(0, Math.round(item.progressPercentage || 0)));
  const resolvedError =
    errorMessage ||
    `Temporary link expired (HTTP 403). Refresh the download link to resume your ${pct}% progress.`;
  const parsed = parseExpiredError(resolvedError);

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onDismiss}
      titleId="link-expired-title"
      maxWidthClass="w-[460px]"
    >
      <ModalHeader
        title="Link Expired or Rejected"
        titleId="link-expired-title"
        icon={<AlertTriangle size={14} strokeWidth={1.8} />}
        iconTone="amber"
        onClose={onDismiss}
        className="min-h-[57px] py-[14px]"
      />

      <div className="p-5 flex flex-col gap-[14px] min-h-0 flex-1 overflow-y-auto custom-scrollbar">
        {/* Saved Progress Card (`FileCard`) */}
        <div className="rounded-lg bg-bg-card border border-border-default p-[14px] flex flex-col gap-2 shrink-0">
          <div
            className="text-[13px] font-medium leading-[1.4] text-text-primary truncate"
            title={item.fileName}
          >
            {truncateFileName(item.fileName, 46)}
          </div>
          <div className="flex items-center justify-between font-mono text-[12px] font-normal leading-[1.2]">
            <span className="text-text-secondary">
              {formatBytes(item.downloadedSize)} /{' '}
              {item.totalSize > 0 ? formatBytes(item.totalSize) : 'Unknown'}
            </span>
            <span className="text-ink-warning-bright">{pct}% saved</span>
          </div>
          <div className="w-full h-1 rounded-full bg-track overflow-hidden">
            <div
              className="h-full rounded-full bg-status-warning"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Error Strip (`err`) — bounded & scrollable for verbose multi-segment logs */}
        <div className="rounded-md bg-surface-danger-subtle border border-border-danger-soft p-2.5 flex flex-col gap-2 font-mono text-[12px] font-normal leading-[1.35] text-ink-danger-light">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle
              size={14}
              strokeWidth={1.8}
              className="text-ink-danger-bright shrink-0 mt-[1px]"
              aria-hidden="true"
            />
            <span className="min-w-0 break-words">{parsed.summary}</span>
          </div>

          {parsed.isLong && (
            <div className="pl-[22px] flex flex-col gap-1.5 min-w-0">
              <button
                type="button"
                aria-expanded={detailsOpen}
                onClick={() => setDetailsOpen((prev) => !prev)}
                className="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-ink-danger-bright hover:underline w-fit"
              >
                <ChevronDown
                  size={12}
                  strokeWidth={2}
                  aria-hidden="true"
                  className={`transition-transform duration-150 ${detailsOpen ? 'rotate-180' : ''}`}
                />
                <span>
                  {detailsOpen
                    ? 'Hide technical details'
                    : `Show technical details (${parsed.details.length})`}
                </span>
              </button>

              <AnimatePresence initial={false}>
                {detailsOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={resolveMotionTransition(springSnappy)}
                    className="overflow-hidden"
                  >
                    <div className="max-h-[140px] overflow-y-auto custom-scrollbar rounded bg-bg-canvas/70 border border-border-danger-soft/60 p-2 text-[11px] leading-[1.45] text-ink-danger-light/90 select-text space-y-1">
                      {parsed.details.map((line, idx) => (
                        <div key={idx} className="break-words">
                          {line}
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>

      <ModalFooter className="min-h-[57px] gap-3">
        <Button variant="ghost" size="md" className="px-3" onClick={onDismiss}>
          Close
        </Button>
        <Button
          variant="secondary"
          size="md"
          leftIcon={<RotateCw size={13} strokeWidth={1.8} aria-hidden="true" />}
          onClick={() => {
            onRetry(item.id);
            onDismiss();
          }}
        >
          Retry Download
        </Button>
        <Button
          variant="primary"
          size="md"
          leftIcon={<RefreshCw size={13} strokeWidth={1.8} aria-hidden="true" />}
          onClick={() => onRefreshClick(item)}
        >
          Refresh Link&hellip;
        </Button>
      </ModalFooter>
    </ModalDialog>
  );
};
