import React from 'react';
import type { DownloadStatus } from '../../types/download';

export type StatusBadgeTone = 'downloading' | 'completed' | 'paused' | 'queued' | 'error' | 'cancelled' | 'active' | 'idle' | 'warning';

interface StatusBadgeProps {
  status?: DownloadStatus | StatusBadgeTone;
  label?: string;
  className?: string;
}

/**
 * Soft tinted-border status badge matching Mintify Bites / FigCraft Page 11:
 * h-[24px], px-2, rounded-[6px], 11.5px Medium, 1px semantic border.
 */
export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status = 'queued',
  label,
  className = '',
}) => {
  let styles = 'bg-[#1F1F24] border-[#52525B] text-[#A1A1AA]';
  let text = label;

  switch (status) {
    case 'downloading':
      styles = 'bg-[#00185F] border-[#3B82F6] text-[#60A5FA]';
      text = text ?? 'Downloading';
      break;
    case 'completed':
    case 'active':
      styles = 'bg-[#002719] border-[#10B981] text-[#34D399]';
      text = text ?? (status === 'completed' ? 'Completed' : 'Active');
      break;
    case 'paused':
    case 'warning':
      styles = 'bg-[#2E1A00] border-[#D97706] text-[#FBBF24]';
      text = text ?? 'Paused';
      break;
    case 'error':
    case 'cancelled':
      styles = 'bg-[#2C0B0E] border-[#DC2626] text-[#F87171]';
      text = text ?? (status === 'cancelled' ? 'Cancelled' : 'Failed');
      break;
    case 'queued':
    case 'idle':
    default:
      styles = 'bg-[#1F1F24] border-[#52525B] text-[#A1A1AA]';
      text = text ?? (status === 'idle' ? 'Queue Idle' : 'Queued');
      break;
  }

  return (
    <span
      className={`inline-flex items-center justify-center h-[24px] px-2 rounded-[6px] border text-[11.5px] font-medium leading-none whitespace-nowrap select-none ${styles} ${className}`}
    >
      {text}
    </span>
  );
};
