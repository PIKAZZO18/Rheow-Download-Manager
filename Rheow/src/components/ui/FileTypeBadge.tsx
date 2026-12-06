import React from 'react';
import { Archive, FileText, Film, Folder, Music, Terminal } from 'lucide-react';

export type BadgeCategory =
  | 'Programs'
  | 'Compressed'
  | 'Video'
  | 'Documents'
  | 'Music'
  | 'General'
  | string;

interface FileTypeBadgeProps {
  category?: BadgeCategory;
  size?: 'row' | 'hero';
}

/**
 * Shared category squircle matching `Rheow / File Type Badge` on FigCraft Page 11:
 * - Row: 22x22px, rounded-[6px], 12px icon
 * - Hero: 38x38px, rounded-[8px], 18px icon
 */
export const FileTypeBadge: React.FC<FileTypeBadgeProps> = ({
  category = 'General',
  size = 'row',
}) => {
  const normalized = (category || 'General').toLowerCase();

  let bgClass = 'bg-[#27272A]';
  let IconComponent = Folder;

  if (normalized.includes('program') || normalized.includes('app') || normalized.includes('install')) {
    bgClass = 'bg-[#2563EB]';
    IconComponent = Terminal;
  } else if (normalized.includes('compress') || normalized.includes('archive') || normalized.includes('zip')) {
    bgClass = 'bg-[#5B21B6]';
    IconComponent = Archive;
  } else if (normalized.includes('video')) {
    bgClass = 'bg-[#D97706]';
    IconComponent = Film;
  } else if (normalized.includes('doc')) {
    bgClass = 'bg-[#059669]';
    IconComponent = FileText;
  } else if (normalized.includes('music') || normalized.includes('audio')) {
    bgClass = 'bg-[#0891B2]';
    IconComponent = Music;
  }

  const boxClass = size === 'hero' ? 'w-[38px] h-[38px] rounded-[8px]' : 'w-[22px] h-[22px] rounded-[6px]';
  const iconSize = size === 'hero' ? 18 : 12;

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] ${boxClass} ${bgClass}`}
    >
      <IconComponent size={iconSize} strokeWidth={2} />
    </span>
  );
};
