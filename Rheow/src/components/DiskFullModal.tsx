import React, { useState } from 'react';
import { HardDrive, AlertCircle, RefreshCw, X } from 'lucide-react';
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
  const stillNeeds = item.requiredBytes > freeSpace ? item.requiredBytes - freeSpace : 0;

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
        const deficit = item.requiredBytes - free;
        setStatusMessage(`Still need ${formatBytes(deficit)} more space on destination drive.`);
      }
    } catch {
      setStatusMessage('Unable to verify disk space. Ensure the drive is accessible.');
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} titleId="disk-full-title" maxWidthClass="max-w-[440px]">
      <div className="flex items-center justify-between px-5 py-4 border-b border-[#27272A]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center text-[#FBBF24] shrink-0">
            <HardDrive className="w-4 h-4" />
          </div>
          <h1 id="disk-full-title" className="text-sm font-semibold text-[#F4F4F5]">
            Insufficient Disk Space
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close disk full dialog"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-5 flex flex-col gap-3.5">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-[#F4F4F5] truncate" title={item.filename}>
            {truncateFileName(item.filename, 44)}
          </span>
          <span className="text-[11px] font-mono text-[#71717A] truncate" title={item.destinationPath}>
            {item.destinationPath}
          </span>
        </div>

        <div className="bg-[#18181B] border border-[#27272A] rounded-xl p-3.5 flex flex-col gap-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[#A1A1AA]">Required Space</span>
            <span className="font-mono tabular-nums font-medium text-[#F4F4F5]">
              {item.requiredBytes > 0 ? formatBytes(item.requiredBytes) : 'Unknown'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#A1A1AA]">Available Space</span>
            <span className="font-mono tabular-nums font-medium text-[#FBBF24]">
              {formatBytes(freeSpace)}
            </span>
          </div>
          {stillNeeds > 0 && (
            <div className="pt-2 border-t border-[#27272A] flex items-center justify-between">
              <span className="text-[#A1A1AA]">Deficit</span>
              <span className="font-mono tabular-nums font-semibold text-[#F87171]">
                -{formatBytes(stillNeeds)}
              </span>
            </div>
          )}
        </div>

        {statusMessage && (
          <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-xs text-[#F87171]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}
      </div>

      <div className="px-5 py-3.5 border-t border-[#27272A] bg-[#18181B]/60 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="h-8 px-3.5 rounded-lg bg-[#1F1F24] hover:bg-[#27272D] border border-[#27272A] text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
        >
          Close
        </button>
        <button
          type="button"
          onClick={() => void handleCheckAndResume()}
          disabled={isChecking}
          className="h-8 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
          <span>Check Space &amp; Resume</span>
        </button>
      </div>
    </ModalDialog>
  );
};
