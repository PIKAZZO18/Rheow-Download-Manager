import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { DownloadItem } from '../types/download';
import { formatBytes, truncateFileName } from '../utils/format';
import { Button } from './ui/Button';
import { Checkbox } from './ui/Checkbox';
import { FileTypeBadge } from './ui/FileTypeBadge';
import { ModalDialog, ModalFooter, ModalHeader } from './ui/ModalDialog';

export interface DeleteConfirmationModalProps {
  isOpen: boolean;
  item?: DownloadItem | null;
  items?: DownloadItem[];
  defaultDeleteFile?: boolean;
  defaultConfirmBeforeDeleting?: boolean;
  onClose: () => void;
  onConfirm: (deleteFile: boolean, dontShowAgain: boolean) => void;
}

interface DeleteConfirmationBodyProps {
  targetItems: DownloadItem[];
  defaultDeleteFile: boolean;
  defaultConfirmBeforeDeleting: boolean;
  onClose: () => void;
  onConfirm: (deleteFile: boolean, dontShowAgain: boolean) => void;
}

function formatDeleteSize(bytes: number): string {
  return formatBytes(bytes).replace(/\.00\s+(MB|GB|TB)$/, '.0 $1');
}

const DeleteConfirmationBody: React.FC<DeleteConfirmationBodyProps> = ({
  targetItems,
  defaultDeleteFile,
  defaultConfirmBeforeDeleting,
  onClose,
  onConfirm,
}) => {
  const [deleteFile, setDeleteFile] = useState(defaultDeleteFile);
  const [confirmBeforeDeleting, setConfirmBeforeDeleting] = useState(defaultConfirmBeforeDeleting);

  const isBulk = targetItems.length > 1;
  const heading = isBulk ? `Delete ${targetItems.length} Downloads` : 'Delete Download';
  const prompt = isBulk
    ? `Delete ${targetItems.length} downloads from Rheow? Files deleted from disk cannot be recovered.`
    : 'Delete this download from Rheow? Files deleted from disk cannot be recovered.';
  const preview = targetItems.slice(0, 4);
  const remaining = targetItems.length - preview.length;

  return (
    <>
      <ModalHeader
        title={heading}
        titleId="delete-confirm-title"
        icon={<Trash2 size={14} strokeWidth={1.8} />}
        iconTone="red"
        onClose={onClose}
        className="py-[14px]"
      />

      <div className="p-5 flex flex-col gap-[14px]">
        <p className="text-[13px] font-normal leading-[19px] text-text-secondary">{prompt}</p>

        <div className="rounded-lg bg-bg-card border border-border-default p-3 flex flex-col gap-2">
          {preview.map((entry) => (
            <div key={entry.id} className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <FileTypeBadge category={entry.category} size="row" />
                <span className="text-[13px] font-normal leading-[19px] text-text-primary truncate">
                  {truncateFileName(entry.fileName, 36)}
                </span>
              </div>
              <span className="font-mono text-[12px] text-text-muted shrink-0 tabular-nums">
                {entry.totalSize > 0 ? formatDeleteSize(entry.totalSize) : '—'}
              </span>
            </div>
          ))}
          {remaining > 0 && (
            <div className="pt-1 font-mono text-[11px] text-text-muted tabular-nums">
              +{remaining} more item{remaining === 1 ? '' : 's'}
            </div>
          )}
        </div>

        <div className="rounded-lg bg-bg-card border border-border-default divide-y divide-border-divider overflow-hidden">
          <div className="px-[14px] py-[11px] flex items-center">
            <Checkbox
              id="delete-confirm-files"
              checked={deleteFile}
              onChange={setDeleteFile}
              label={isBulk ? 'Also delete files from disk' : 'Also delete file from disk'}
              className="p-1"
            />
          </div>
          <div className="px-[14px] py-[11px] flex items-center">
            <Checkbox
              id="delete-confirm-prompt"
              checked={confirmBeforeDeleting}
              onChange={setConfirmBeforeDeleting}
              label="Confirm before deleting"
              className="p-1"
            />
          </div>
        </div>
      </div>

      <ModalFooter align="end" className="gap-3">
        <Button variant="ghost" size="md" onClick={onClose} className="px-3">
          Cancel
        </Button>
        <Button
          variant="danger"
          size="md"
          onClick={() => onConfirm(deleteFile, !confirmBeforeDeleting)}
          leftIcon={<Trash2 size={13} strokeWidth={1.8} aria-hidden="true" />}
        >
          {heading}
        </Button>
      </ModalFooter>
    </>
  );
};

/* [IMPROVISED - DS COMPLIANT] Bulk Delete variant matching 06I tokens and AGENTS.md Zero-Clutter rules */
/**
 * `DeleteConfirmationModal` matching FigCraft `06I` (`34087`) plus DS-compliant single/bulk handling.
 * Strict Zero-Clutter compliance (AGENTS.md §6): no redundant header subtitle, no warning tag,
 * no deletion helper subtext, no preference-remembered reminder.
 */
export const DeleteConfirmationModal: React.FC<DeleteConfirmationModalProps> = ({
  isOpen,
  item,
  items,
  defaultDeleteFile = false,
  defaultConfirmBeforeDeleting = true,
  onClose,
  onConfirm,
}) => {
  const targetItems = items && items.length > 0 ? items : item ? [item] : [];
  if (!isOpen || targetItems.length === 0) return null;

  const resetKey = `${targetItems.map((entry) => entry.id).join(',')}|${String(defaultDeleteFile)}|${String(defaultConfirmBeforeDeleting)}`;

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      titleId="delete-confirm-title"
      maxWidthClass="w-[450px]"
    >
      <DeleteConfirmationBody
        key={resetKey}
        targetItems={targetItems}
        defaultDeleteFile={defaultDeleteFile}
        defaultConfirmBeforeDeleting={defaultConfirmBeforeDeleting}
        onClose={onClose}
        onConfirm={onConfirm}
      />
    </ModalDialog>
  );
};
