import React from 'react';
import { AlertTriangle, RefreshCw, RotateCcw, X, AlertCircle } from 'lucide-react';
import type { DownloadItem } from '../types/download';
import { formatBytes, truncateFileName } from '../utils/format';
import { ModalDialog } from './ui/ModalDialog';

export interface LinkExpiredPromptModalProps {
  isOpen: boolean;
  item: DownloadItem | null;
  errorMessage?: string;
  onRefreshClick: (item: DownloadItem) => void;
  onRetry: (id: string) => void;
  onDismiss: () => void;
}

/**
 * `LinkExpiredPromptModal` matching FigCraft `06G` (`R06B_Modals_Alert_Update.png`).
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

  return (
    <ModalDialog isOpen={isOpen} onClose={onDismiss} titleId="link-expired-title" maxWidthClass="w-[460px]">
      <div className="min-h-[57px] px-[18px] py-[14px] bg-[#18181B] border-b border-[#1E1E22] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-[7px] bg-[#451A03] border border-[#242429] flex items-center justify-center text-[#FBBF24]">
            <AlertTriangle size={14} strokeWidth={1.8} />
          </span>
          <h1 id="link-expired-title" className="text-[14px] font-semibold text-[#F4F4F5]">
            Link Expired or Rejected
          </h1>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close"
          className="w-[26px] h-[26px] rounded-[6px] flex items-center justify-center text-[#8B8B94] hover:text-[#F4F4F5] hover:bg-[#27272D]"
        >
          <X size={13} />
        </button>
      </div>

      <div className="p-5 flex flex-col gap-3">
        {/* Saved Progress Card (`33695` FileCard) */}
        <div className="rounded-[12px] bg-[#18181B] border border-[#242429] p-[14px] flex flex-col gap-2">
          <div className="text-[13px] font-medium text-[#F4F4F5] truncate" title={item.fileName}>
            {truncateFileName(item.fileName, 46)}
          </div>
          <div className="flex items-center justify-between font-mono text-[11.5px]">
            <span className="text-[#A1A1AA]">
              {formatBytes(item.downloadedSize)} /{' '}
              {item.totalSize > 0 ? formatBytes(item.totalSize) : 'Unknown'}
            </span>
            <span className="text-[#FBBF24]">{pct}% saved</span>
          </div>
          <div className="w-full h-1 rounded-full bg-[#686873] overflow-hidden">
            <div className="h-full rounded-full bg-[#F59E0B]" style={{ width: `${pct}%` }} />
          </div>
        </div>

        {/* Error Strip (`33695`) */}
        <div className="rounded-[10px] bg-[#3F1518] border border-[#7F1D1D] px-3 py-2.5 flex items-center gap-2 font-mono text-[11.5px] text-[#FCA5A5]">
          <AlertCircle size={13} className="text-[#F87171] shrink-0" />
          <span className="truncate">
            {errorMessage || 'HTTP 403 Forbidden · Temporary link token expired'}
          </span>
        </div>
      </div>

      <div className="px-[18px] py-3 bg-[#18181B] border-t border-[#1E1E22] flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onDismiss}
          className="rheow-btn-ghost h-8 px-3 text-[12px] font-medium"
        >
          Close
        </button>
        <button
          type="button"
          onClick={() => {
            onRetry(item.id);
            onDismiss();
          }}
          className="rheow-btn-secondary h-8 px-3 text-[12px] font-medium flex items-center gap-1.5"
        >
          <RotateCcw size={12} />
          <span>Retry</span>
        </button>
        <button
          type="button"
          onClick={() => onRefreshClick(item)}
          className="rheow-btn-primary h-8 px-3.5 text-[12px] font-medium flex items-center gap-1.5"
        >
          <RefreshCw size={12} />
          <span>Refresh Address…</span>
        </button>
      </div>
    </ModalDialog>
  );
};
