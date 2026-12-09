import React from 'react';
import type { DownloadStatus } from '../../types/download';

export type StatusBadgeTone =
  | 'downloading'
  | 'completed'
  | 'paused'
  | 'queued'
  | 'error'
  | 'cancelled'
  | 'active'
  | 'idle'
  | 'warning'
  | 'running'
  | 'connected'
  | 'offline'
  | 'ready'
  | 'checking'
  | 'available'
  | 'selected';

export interface StatusBadgeProps {
  status?: DownloadStatus | StatusBadgeTone;
  label?: string;
  showDot?: boolean;
  className?: string;
}

/**
 * Soft tinted-border status badge matching Mintify Bites / FigCraft Page 10 & 11:
 * h-[24px], px-2, rounded-[6px], 11px Medium, 1px semantic border, optional 6px dot.
 * Exact Primitive 900 tinted fills & semantic strokes from Page 11 node audit.
 */
export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status = 'queued',
  label,
  showDot = false,
  className = '',
}) => {
  let styles = 'bg-badge-neutral-bg border-badge-neutral-border text-text-secondary';
  let dotColor = 'bg-text-muted';
  let text = label;

  switch (status) {
    case 'downloading':
    case 'checking':
    case 'available':
    case 'selected':
      styles = 'bg-badge-blue-bg border-accent-primary text-accent-text';
      dotColor = 'bg-accent-primary';
      text =
        text ??
        (status === 'checking'
          ? 'Checking'
          : status === 'available'
          ? 'Available'
          : status === 'selected'
          ? 'Selected'
          : 'Downloading');
      break;
    case 'completed':
    case 'active':
    case 'running':
    case 'connected':
    case 'ready':
      styles = 'bg-badge-green-bg border-status-success text-ink-success-bright';
      dotColor = 'bg-status-success';
      text =
        text ??
        (status === 'completed'
          ? 'Completed'
          : status === 'running'
          ? 'Queue Running'
          : status === 'connected'
          ? 'Connected'
          : status === 'ready'
          ? 'Ready'
          : 'Active');
      break;
    case 'paused':
    case 'warning':
      styles = 'bg-[var(--primitive-warning-900)] border-status-warning text-ink-warning-orange';
      dotColor = 'bg-status-warning';
      text = text ?? (status === 'warning' ? 'Warning' : 'Paused');
      break;
    case 'error':
    case 'cancelled':
    case 'offline':
      styles = 'bg-[var(--primitive-error-900)] border-status-danger text-ink-danger-bright';
      dotColor = 'bg-status-danger';
      text =
        text ??
        (status === 'cancelled' ? 'Cancelled' : status === 'offline' ? 'Offline' : 'Failed');
      break;
    case 'queued':
    case 'idle':
    default:
      styles = 'bg-badge-neutral-bg border-badge-neutral-border text-text-secondary';
      dotColor = 'bg-text-muted';
      text = text ?? (status === 'idle' ? 'Queue Idle' : 'Queued');
      break;
  }

  return (
    <span
      className={`inline-flex items-center justify-center gap-1.5 h-6 px-2 rounded-sm border text-[11px] font-medium leading-none whitespace-nowrap select-none ${styles} ${className}`}
    >
      {showDot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} aria-hidden="true" />}
      <span>{text}</span>
    </span>
  );
};
