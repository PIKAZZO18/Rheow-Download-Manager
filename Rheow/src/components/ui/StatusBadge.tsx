import React from 'react';
import type { DownloadStatus } from '../../types/download';

export type StatusBadgeTone = 'downloading' | 'completed' | 'paused' | 'queued' | 'error' | 'cancelled' | 'active' | 'idle' | 'warning';

interface StatusBadgeProps {
  status?: DownloadStatus | StatusBadgeTone;
  label?: string;
  showDot?: boolean;
  className?: string;
}

/**
 * Soft tinted-border status badge matching Mintify Bites / FigCraft Page 11:
 * h-[24px], px-2, rounded-[6px], 11px Medium, 1px semantic border, optional 6px status dot.
 */
export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status = 'queued',
  label,
  showDot = false,
  className = '',
}) => {
  let styles = 'bg-[#232329] border-[#6C6C75] text-[#A1A1AA]';
  let dotColor = 'bg-[#8B8B94]';
  let text = label;

  switch (status) {
    case 'downloading':
      styles = 'bg-[#00185F] border-[#3B82F6] text-[#60A5FA]';
      dotColor = 'bg-[#3B82F6]';
      text = text ?? 'Downloading';
      break;
    case 'completed':
    case 'active':
      styles = 'bg-[#002719] border-[#10B981] text-[#34D399]';
      dotColor = 'bg-[#10B981]';
      text = text ?? (status === 'completed' ? 'Completed' : 'Active');
      break;
    case 'paused':
    case 'warning':
      styles = 'bg-[#2E1A00] border-[#D97706] text-[#FBBF24]';
      dotColor = 'bg-[#F59E0B]';
      text = text ?? 'Paused';
      break;
    case 'error':
    case 'cancelled':
      styles = 'bg-[#2C0B0E] border-[#DC2626] text-[#F87171]';
      dotColor = 'bg-[#EF4444]';
      text = text ?? (status === 'cancelled' ? 'Cancelled' : 'Failed');
      break;
    case 'queued':
    case 'idle':
    default:
      styles = 'bg-[#232329] border-[#6C6C75] text-[#A1A1AA]';
      dotColor = 'bg-[#8B8B94]';
      text = text ?? (status === 'idle' ? 'Queue Idle' : 'Queued');
      break;
  }

  return (
    <span
      className={`inline-flex items-center justify-center gap-1.5 h-[24px] px-2 rounded-[6px] border text-[11px] font-medium leading-none whitespace-nowrap select-none ${styles} ${className}`}
    >
      {showDot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />}
      <span>{text}</span>
    </span>
  );
};
