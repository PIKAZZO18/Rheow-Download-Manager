import React, { useState, useEffect } from 'react';
import { Trash2, X } from 'lucide-react';
import type { DownloadItem } from '../types/download';
import { formatBytes, truncateFileName } from '../utils/format';
import { ModalDialog } from './ui/ModalDialog';
import { FileTypeBadge } from './ui/FileTypeBadge';

interface DeleteConfirmationModalProps {
  isOpen: boolean;
  item?: DownloadItem | null;
  items?: DownloadItem[];
  defaultDeleteFile?: boolean;
  onClose: () => void;
  onConfirm: (deleteFile: boolean, dontShowAgain: boolean) => void;
}

/**
 * `DeleteConfirmationModal` matching FigCraft `06I` (`R06B_Modals_Alert_Update.png`):
 * Strict anti-clutter compliance (no redundant header subtitle, no warning tag, no helper copy).
 */
export const DeleteConfirmationModal: React.FC<DeleteConfirmationModalProps> = ({
  isOpen,
  item,
  items,
  defaultDeleteFile = false,
  onClose,
  onConfirm,
}) => {
  const [deleteFile, setDeleteFile] = useState(defaultDeleteFile);
  const [dontShowAgain, setDontShowAgain] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDeleteFile(defaultDeleteFile);
      setDontShowAgain(false);
    }
  }, [isOpen, defaultDeleteFile]);

  const targetItems = items && items.length > 0 ? items : item ? [item] : [];
  if (!isOpen || targetItems.length === 0) return null;

  const isBulk = targetItems.length > 1;
  const heading = isBulk ? `Delete ${targetItems.length} Downloads` : 'Delete Download';
  const prompt = isBulk
    ? 'Remove these downloads from Rheow?'
    : 'Remove this download from Rheow?';
  const preview = targetItems.slice(0, 4);
  const remaining = targetItems.length - preview.length;

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} titleId="delete-confirm-title" maxWidthClass="w-[450px]">
      <div className="min-h-[57px] px-[18px] py-[14px] bg-[#18181B] border-b border-[#1E1E22] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-[7px] bg-[#3F1518] border border-[#242429] flex items-center justify-center text-[#F87171]">
            <Trash2 size={14} strokeWidth={1.8} />
          </span>
          <h1 id="delete-confirm-title" className="text-[14px] font-semibold text-[#F4F4F5]">
            {heading}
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

      <div className="p-5 flex flex-col gap-3.5">
        <p className="text-[12.5px] text-[#A1A1AA]">{prompt}</p>

        {/* Preview List (`34413` SelectedPreview — no row dividers, gap-2) */}
        <div className="rounded-[12px] bg-[#18181B] border border-[#242429] p-3 flex flex-col gap-2">
          {preview.map((entry) => (
            <div
              key={entry.id}
              className="flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <FileTypeBadge category={entry.category} size="row" />
                <span className="text-[12.5px] font-medium text-[#F4F4F5] truncate">
                  {truncateFileName(entry.fileName, 36)}
                </span>
              </div>
              <span className="font-mono text-[11.5px] text-[#8B8B94] shrink-0">
                {entry.totalSize > 0 ? formatBytes(entry.totalSize) : '—'}
              </span>
            </div>
          ))}
          {remaining > 0 && (
            <div className="pt-1 text-[11.5px] text-[#8B8B94] font-mono">
              +{remaining} more item{remaining === 1 ? '' : 's'}
            </div>
          )}
        </div>

        {/* Options (`34413` DeleteOptions) */}
        <div className="rounded-[12px] bg-[#18181B] border border-[#242429] divide-y divide-[#1E1E22]">
          <label className="px-3.5 py-2.5 flex items-center gap-2.5 text-[12.5px] text-[#F4F4F5] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={deleteFile}
              onChange={(e) => setDeleteFile(e.target.checked)}
              className="w-4 h-4 rounded accent-[#2563EB]"
            />
            <span>{isBulk ? 'Also delete files from disk' : 'Also delete file from disk'}</span>
          </label>
          <label className="px-3.5 py-2.5 flex items-center gap-2.5 text-[12.5px] text-[#A1A1AA] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="w-4 h-4 rounded accent-[#2563EB]"
            />
            <span>Do not ask again</span>
          </label>
        </div>
      </div>

      <div className="px-[18px] py-3 bg-[#18181B] border-t border-[#1E1E22] flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          className="rheow-btn-ghost h-8 px-3.5 text-[12px] font-medium"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => onConfirm(deleteFile, dontShowAgain)}
          className="rheow-btn-danger-soft h-8 px-3.5 text-[12px] font-medium flex items-center gap-1.5"
        >
          <Trash2 size={12} />
          <span>{heading}</span>
        </button>
      </div>
    </ModalDialog>
  );
};
