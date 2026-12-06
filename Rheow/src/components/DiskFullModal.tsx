import React, { useState } from 'react';
import { HardDrive, RefreshCw, X } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { formatBytes, truncateFileName } from '../utils/format';
import { ModalDialog } from './ui/ModalDialog';

export interface DiskFullItem {
  id: string;
  filename: string;
  destinationPath: string;
  freeBytes: number;
  requiredBytes: number;
}

interface DiskFullModalProps {
  isOpen: boolean;
  item: DiskFullItem | null;
  onClose: () => void;
  onResume: (id: string) => Promise<void>;
}

/**
 * `DiskFullModal` matching FigCraft `06H` (`R06B_Modals_Alert_Update.png`).
 */
export const DiskFullModal: React.FC<DiskFullModalProps> = ({
  isOpen,
  item,
  onClose,
  onResume,
}) => {
  const [isChecking, setIsChecking] = useState(false);
  const [currentFree, setCurrentFree] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  if (!isOpen || !item) return null;

  const freeSpace = currentFree ?? item.freeBytes;
  const deficit = Math.max(0, item.requiredBytes - freeSpace);
  const driveMatch = item.destinationPath.match(/^([A-Za-z]:)/);
  const driveLabel = driveMatch ? `OS (${driveMatch[1]})` : 'Target Drive';

  const handleCheckAndResume = async () => {
    setIsChecking(true);
    setStatusMessage(null);
    try {
      const free = await invoke<number>('get_free_disk_space', {
        path: item.destinationPath,
      });
      setCurrentFree(free);
      if (free >= item.requiredBytes) {
        await onResume(item.id);
        onClose();
      } else {
        setStatusMessage(`Still need ${formatBytes(item.requiredBytes - free)} more free space.`);
      }
    } catch (err) {
      setStatusMessage(String(err));
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} titleId="disk-full-title" maxWidthClass="w-[460px]">
      <div className="h-[52px] px-5 border-b border-[#242429] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-[6px] bg-[#2E1A00] border border-[#D97706]/65 flex items-center justify-center text-[#FBBF24]">
            <HardDrive size={13} strokeWidth={1.8} />
          </span>
          <h1 id="disk-full-title" className="text-[13.5px] font-semibold text-[#F4F4F5]">
            Insufficient Disk Space
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="w-7 h-7 rounded-[6px] flex items-center justify-center text-[#8B8B94] hover:text-[#F4F4F5] hover:bg-[#27272D]"
        >
          <X size={14} />
        </button>
      </div>

      <div className="p-5 flex flex-col gap-3.5">
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-[#F4F4F5] truncate">
            {truncateFileName(item.filename, 46)}
          </div>
          <div className="font-mono text-[11.5px] text-[#8B8B94] truncate mt-0.5">
            {item.destinationPath}
          </div>
        </div>

        {/* 3-Row Space Breakdown */}
        <div className="rounded-[10px] bg-[#141416] border border-[#242429] p-3.5 flex flex-col gap-2 text-[12.5px]">
          <div className="flex items-center justify-between">
            <span className="text-[#A1A1AA]">Required Space</span>
            <span className="font-mono text-[#F4F4F5]">{formatBytes(item.requiredBytes)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#A1A1AA]">Available on {driveLabel}</span>
            <span className="font-mono text-[#FBBF24]">{formatBytes(freeSpace)}</span>
          </div>
          <div className="h-px bg-[#1E1E22] my-0.5" />
          <div className="flex items-center justify-between">
            <span className="text-[#A1A1AA]">Space Deficit</span>
            <span className="font-mono text-[#F87171]">
              {deficit > 0 ? `-${formatBytes(deficit)}` : '0 B'}
            </span>
          </div>
        </div>

        {statusMessage && (
          <p className="text-[12px] text-[#FBBF24]">{statusMessage}</p>
        )}
      </div>

      <div className="px-5 py-3.5 border-t border-[#242429] flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rheow-btn-ghost h-8 px-3.5 text-[12px] font-medium"
        >
          Close
        </button>
        <button
          type="button"
          disabled={isChecking}
          onClick={() => void handleCheckAndResume()}
          className="rheow-btn-primary h-8 px-3.5 text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-50"
        >
          <RefreshCw size={12} className={isChecking ? 'animate-spin' : ''} />
          <span>Check Space & Resume</span>
        </button>
      </div>
    </ModalDialog>
  );
};
