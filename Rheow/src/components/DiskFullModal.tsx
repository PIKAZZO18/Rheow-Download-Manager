import React, { useState } from 'react';
import { HardDrive, RefreshCw } from 'lucide-react';
import { nativeBridge } from '../lib/native-bridge';
import type { DiskFullPayload } from '../types/download';
import { formatBytes, truncateFileName } from '../utils/format';
import { Button } from './ui/Button';
import { ModalDialog, ModalFooter, ModalHeader } from './ui/ModalDialog';

export type DiskFullItem = DiskFullPayload;

export interface DiskFullModalProps {
  isOpen: boolean;
  item: DiskFullItem | null;
  driveLabel?: string;
  onClose: () => void;
  onResume: (id: string) => Promise<void>;
}

interface DiskFullModalBodyProps {
  item: DiskFullItem;
  driveLabel?: string;
  onClose: () => void;
  onResume: (id: string) => Promise<void>;
}

const DiskFullModalBody: React.FC<DiskFullModalBodyProps> = ({
  item,
  driveLabel,
  onClose,
  onResume,
}) => {
  const [isChecking, setIsChecking] = useState(false);
  const [currentFree, setCurrentFree] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const freeSpace = currentFree ?? item.freeBytes;
  const deficit = Math.max(0, item.requiredBytes - freeSpace);
  const driveMatch = item.destinationPath.match(/^([A-Za-z]:)/);
  const resolvedDriveLabel =
    driveLabel ?? (driveMatch ? `Drive ${driveMatch[1].toUpperCase()}` : 'Target Drive');

  const handleCheckAndResume = async () => {
    setIsChecking(true);
    setStatusMessage(null);
    try {
      const free = await nativeBridge.getFreeDiskSpace(item.destinationPath);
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
    <>
      <ModalHeader
        title="Insufficient Disk Space"
        titleId="disk-full-title"
        icon={<HardDrive size={14} strokeWidth={1.8} />}
        iconTone="amber"
        onClose={onClose}
        className="py-[14px]"
      />

      <div className="p-5 flex flex-col gap-[14px]">
        <div className="flex flex-col gap-[3px] min-w-0">
          <div className="text-[13px] font-medium leading-[18px] text-text-primary truncate">
            {truncateFileName(item.filename, 46)}
          </div>
          <div className="font-mono text-[12px] leading-[14px] text-text-muted truncate select-text">
            {item.destinationPath}
          </div>
        </div>

        <div className="rounded-lg bg-bg-card border border-border-default p-[14px] flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3 leading-[19px]">
            <span className="text-[13px] font-normal text-text-secondary">Required Space</span>
            <span className="font-mono text-[12px] text-text-primary tabular-nums">
              {formatBytes(item.requiredBytes)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 leading-[19px]">
            <span className="text-[13px] font-normal text-text-secondary">
              Available on {resolvedDriveLabel}
            </span>
            <span className="font-mono text-[12px] text-status-warning tabular-nums">
              {formatBytes(freeSpace)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 leading-[19px]">
            <span className="text-[13px] font-normal text-text-secondary">Space Deficit</span>
            <span className="font-mono text-[12px] text-ink-danger-bright tabular-nums">
              {deficit > 0 ? `-${formatBytes(deficit)}` : '0 B'}
            </span>
          </div>
        </div>

        {deficit > 0 && (
          <div className="rounded-[10px] bg-surface-warning-subtle border border-border-warning-subtle px-3 py-2.5 flex items-center text-[12px] font-normal leading-[17px] text-ink-warning-light tabular-nums">
            Free at least {formatBytes(deficit)} on {resolvedDriveLabel} before resuming.
          </div>
        )}

        {statusMessage && (
          <p role="status" className="text-[12px] text-ink-warning-bright">
            {statusMessage}
          </p>
        )}
      </div>

      <ModalFooter align="end" className="gap-3">
        <Button variant="ghost" size="md" onClick={onClose} className="px-3">
          Close
        </Button>
        <Button
          variant="primary"
          size="md"
          disabled={isChecking}
          onClick={() => void handleCheckAndResume()}
          leftIcon={
            <RefreshCw
              size={13}
              strokeWidth={1.8}
              className={isChecking ? 'animate-spin' : ''}
              aria-hidden="true"
            />
          }
        >
          Check Space &amp; Resume
        </Button>
      </ModalFooter>
    </>
  );
};

/**
 * `DiskFullModal` matching FigCraft `06H` (`33729`).
 */
export const DiskFullModal: React.FC<DiskFullModalProps> = ({
  isOpen,
  item,
  driveLabel,
  onClose,
  onResume,
}) => {
  if (!isOpen || !item) return null;

  const resetKey = `${item.id}|${String(item.freeBytes)}|${String(item.requiredBytes)}|${driveLabel ?? ''}`;

  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      titleId="disk-full-title"
      maxWidthClass="w-[460px]"
    >
      <DiskFullModalBody
        key={resetKey}
        item={item}
        driveLabel={driveLabel}
        onClose={onClose}
        onResume={onResume}
      />
    </ModalDialog>
  );
};
