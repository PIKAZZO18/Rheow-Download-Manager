import React, { useState } from 'react';
import { AlertTriangle, HardDrive, RefreshCw, X } from 'lucide-react';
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
      <div className="min-h-[57px] px-[18px] py-[14px] bg-[#18181B] border-b border-[#1E1E22] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-[7px] bg-[#451A03] border border-[#242429] flex items-center justify-center text-[#FBBF24]">
            <HardDrive size={14} strokeWidth={1.8} />
          </span>
          <h1 id="disk-full-title" className="text-[14px] font-semibold text-[#F4F4F5]">
            Insufficient Disk Space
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
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-[#F4F4F5] truncate">
            {truncateFileName(item.filename, 46)}
          </div>
          <div className="font-mono text-[11.5px] text-[#8B8B94] truncate mt-0.5">
            {item.destinationPath}
          </div>
        </div>

        {/* 3-Row Space Breakdown (`34055` SpaceBreakdown) */}
        <div className="rounded-[12px] bg-[#18181B] border border-[#242429] p-[14px] flex flex-col gap-2 text-[12.5px]">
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

        {/* `34055` RecoveryHint amber callout */}
        {deficit > 0 && (
          <div className="rounded-[10px] bg-[#451A03] border border-[#B45309] px-3 py-2.5 flex items-center gap-2 text-[12px] text-[#FDE68A]">
            <AlertTriangle size={14} className="text-[#FBBF24] shrink-0" />
            <span>
              Free at least {formatBytes(deficit)} on {driveLabel} to resume safely.
            </span>
          </div>
        )}

        {statusMessage && (
          <p className="text-[12px] text-[#FBBF24]">{statusMessage}</p>
        )}
      </div>

      <div className="px-[18px] py-3 bg-[#18181B] border-t border-[#1E1E22] flex items-center justify-end gap-3">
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
          <span>Check Space &amp; Resume</span>
        </button>
      </div>
    </ModalDialog>
  );
};
