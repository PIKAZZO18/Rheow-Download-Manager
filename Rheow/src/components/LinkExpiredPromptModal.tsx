import React from 'react';
import { AlertCircle, AlertTriangle, RefreshCw, RotateCw } from 'lucide-react';
import type { DownloadItem } from '../types/download';
import { formatBytes, truncateFileName } from '../utils/format';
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
  if (!isOpen || !item) return null;

  const pct = Math.min(100, Math.max(0, Math.round(item.progressPercentage || 0)));
  const resolvedError =
    errorMessage ||
    `Temporary link expired (HTTP 403). Refresh the download link to resume your ${pct}% progress.`;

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

      <div className="p-5 flex flex-col gap-[14px]">
        {/* Saved Progress Card (`FileCard`) */}
        <div className="rounded-lg bg-bg-card border border-border-default p-[14px] flex flex-col gap-2">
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

        {/* Error Strip (`err`) */}
        <div className="rounded-md bg-surface-danger-subtle border border-border-danger-soft p-2.5 flex items-center gap-2 font-mono text-[12px] font-normal leading-[1.2] text-ink-danger-light">
          <AlertCircle
            size={14}
            strokeWidth={1.8}
            className="text-ink-danger-bright shrink-0"
            aria-hidden="true"
          />
          <span>{resolvedError}</span>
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
