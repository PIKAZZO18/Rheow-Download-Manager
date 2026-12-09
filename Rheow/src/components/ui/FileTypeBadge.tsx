import React from 'react';
import { Archive, FileText, Film, Folder, Music, Terminal } from 'lucide-react';

export type BadgeCategory =
  | 'Programs'
  | 'Compressed'
  | 'Video'
  | 'Documents'
  | 'Music'
  | 'General'
  | 'Other'
  | string;

export type FileTypeBadgeSize = 'row' | 'hero' | 'modal';

export interface FileTypeBadgeProps {
  category?: BadgeCategory;
  size?: FileTypeBadgeSize;
  className?: string;
}

/**
 * Shared category squircle matching `Rheow / File Type Badge` on FigCraft Page 11:
 * - Row: 22x22px, rounded-[6px], 12px icon
 * - Modal: 28x28px, rounded-[7px], 14px icon
 * - Hero: 38x38px, rounded-[8px], 18px icon
 */
export const FileTypeBadge: React.FC<FileTypeBadgeProps> = ({
  category = 'General',
  size = 'row',
  className = '',
}) => {
  const normalized = (category || 'General').toLowerCase();

  let bgClass = 'bg-badge-generic';
  let IconComponent = Folder;

  if (normalized.includes('program') || normalized.includes('app') || normalized.includes('install')) {
    bgClass = 'bg-badge-programs';
    IconComponent = Terminal;
  } else if (normalized.includes('compress') || normalized.includes('archive') || normalized.includes('zip')) {
    bgClass = 'bg-badge-compressed';
    IconComponent = Archive;
  } else if (normalized.includes('video')) {
    bgClass = 'bg-badge-video';
    IconComponent = Film;
  } else if (normalized.includes('doc')) {
    bgClass = 'bg-badge-documents';
    IconComponent = FileText;
  } else if (normalized.includes('music') || normalized.includes('audio')) {
    bgClass = 'bg-badge-music';
    IconComponent = Music;
  }

  const boxClass =
    size === 'hero'
      ? 'w-[38px] h-[38px] rounded-md'
      : size === 'modal'
      ? 'w-7 h-7 rounded-chip'
      : 'w-[22px] h-[22px] rounded-sm';
  const iconSize = size === 'hero' ? 18 : size === 'modal' ? 14 : 12;

  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center shrink-0 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] ${boxClass} ${bgClass} ${className}`}
    >
      <IconComponent size={iconSize} strokeWidth={2} />
    </span>
  );
};
