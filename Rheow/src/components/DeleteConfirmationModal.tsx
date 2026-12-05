import React, { useState, useEffect } from 'react';
import { Trash2, X, FolderArchive, Archive, Terminal, Film, FileText, Music } from 'lucide-react';
import type { DownloadItem, DownloadCategory } from '../types/download';
import { formatBytes, truncateFileName } from '../utils/format';
import { ModalDialog } from './ui/ModalDialog';

interface DeleteConfirmationModalProps {
  isOpen: boolean;
  item?: DownloadItem | null;
  items?: DownloadItem[];
  defaultDeleteFile?: boolean;
  onClose: () => void;
  onConfirm: (deleteFile: boolean, dontShowAgain: boolean) => void;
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
  const targetCount = targetItems.length;
  const singleItem = !isBulk ? targetItems[0] : null;
  const totalBytes = targetItems.reduce(
    (acc, d) => acc + (d.totalSize || d.downloadedSize || 0),
    0
  );

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} titleId="delete-dialog-title" maxWidthClass="max-w-[440px]">
      <div className="flex items-center justify-between px-5 py-4 border-b border-[#27272A]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/30 flex items-center justify-center text-[#F87171] shrink-0">
            <Trash2 className="w-4 h-4 stroke-[2.2]" />
          </div>
          <h1 id="delete-dialog-title" className="text-sm font-semibold text-[#F4F4F5]">
            {isBulk ? `Delete ${targetCount} Downloads` : 'Delete Download'}
          </h1>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close delete dialog"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24] cursor-pointer"
        >
          <X className="w-4 h-4 stroke-[2]" />
        </button>
      </div>

      <div className="p-5 space-y-3.5">
        <div className="p-3 rounded-xl bg-[#18181B] border border-[#27272A] flex items-center justify-between gap-3">
          {singleItem ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-[#1F1F24] border border-[#27272A] flex items-center justify-center shrink-0">
                {getCategoryIcon(singleItem.category)}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F4F4F5] truncate" title={singleItem.fileName}>
                  {truncateFileName(singleItem.fileName, 36)}
                </p>
                <p className="text-[11px] font-mono tabular-nums text-[#71717A]">
                  {formatBytes(totalBytes)}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between w-full text-xs">
              <span className="font-semibold text-[#F4F4F5]">{targetCount} items selected</span>
              <span className="font-mono tabular-nums text-[#A1A1AA]">{formatBytes(totalBytes)}</span>
            </div>
          )}
        </div>

        <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#18181B] border border-[#27272A] hover:border-[#3F3F46] cursor-pointer transition-colors">
          <input
            type="checkbox"
            checked={deleteFile}
            onChange={(e) => setDeleteFile(e.target.checked)}
            className="w-4 h-4 rounded accent-[#EF4444] cursor-pointer"
          />
          <span className="text-xs font-medium text-[#F4F4F5]">
            {isBulk ? 'Also delete files from disk' : 'Also delete file from disk'}
          </span>
        </label>

        <label className="flex items-center gap-2.5 px-1 cursor-pointer">
          <input
            type="checkbox"
            checked={dontShowAgain}
            onChange={(e) => setDontShowAgain(e.target.checked)}
            className="w-3.5 h-3.5 rounded accent-[#2563EB] cursor-pointer"
          />
          <span className="text-xs text-[#A1A1AA]">Don&apos;t ask again</span>
        </label>
      </div>

      <div className="px-5 py-3.5 border-t border-[#27272A] bg-[#18181B]/60 flex items-center justify-end gap-2">
        <button
          type="button"
          autoFocus
          onClick={onClose}
          className="h-8 px-3.5 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#3F3F46] text-xs font-semibold text-[#F4F4F5] cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => onConfirm(deleteFile, dontShowAgain)}
          className="h-8 px-4 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] text-white text-xs font-semibold active:scale-95 transition-all cursor-pointer"
        >
          Delete
        </button>
      </div>
    </ModalDialog>
  );
};
