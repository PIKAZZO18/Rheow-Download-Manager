import React, { useState } from 'react';
import { HardDrive, AlertCircle, RefreshCw, X } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { formatBytes, truncateFileName } from '../utils/format';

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
      setStatusMessage('Unable to verify disk space. Please ensure the drive is accessible.');
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs select-none">
      <div className="w-full max-w-[460px] bg-white rounded-xl shadow-xl border border-[#e5e5e5] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="h-12 px-5 bg-white border-b border-[#e5e5e5] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-[#fff7ed] border border-[#fed7aa] flex items-center justify-center text-[#ea580c]">
              <HardDrive className="w-3.5 h-3.5" />
            </div>
            <h2 className="text-[13px] font-semibold text-[#171717]">Insufficient Disk Space</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[#737373] hover:text-[#171717] hover:bg-[#f5f5f5] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[#171717] truncate" title={item.filename}>
              {truncateFileName(item.filename, 48)}
            </span>
            <span className="text-[11px] font-mono text-[#737373] truncate" title={item.destinationPath}>
              {item.destinationPath}
            </span>
          </div>

          <div className="bg-[#f5f5f5] border border-[#e5e5e5] rounded-lg p-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#525252]">Required Space</span>
              <span className="font-mono font-medium text-[#171717]">
                {item.requiredBytes > 0 ? formatBytes(item.requiredBytes) : 'Unknown'}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#525252]">Available Space</span>
              <span className="font-mono font-medium text-[#ea580c]">
                {formatBytes(freeSpace)}
              </span>
            </div>
            {stillNeeds > 0 && (
              <div className="pt-1.5 border-t border-[#e5e5e5] flex items-center justify-between text-xs">
                <span className="text-[#525252]">Deficit</span>
                <span className="font-mono font-medium text-[#b91c1c]">
                  -{formatBytes(stillNeeds)}
                </span>
              </div>
            )}
          </div>

          {statusMessage && (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-xs text-[#b91c1c]">
              <AlertCircle className="w-4 h-4 shrink-0 stroke-[2]" />
              <span>{statusMessage}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="h-14 px-5 bg-[#f5f5f5] border-t border-[#e5e5e5] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg bg-white border border-[#e5e5e5] text-[#525252] hover:text-[#171717] hover:bg-[#f5f5f5] text-xs font-medium transition-colors cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleCheckAndResume}
            disabled={isChecking}
            className="h-9 px-4 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
            <span>Check Space & Resume</span>
          </button>
        </div>
      </div>
    </div>
  );
};
