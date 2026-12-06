import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Download,
  ArrowDown,
  Check,
  Pause,
  Clock,
  Layers,
  Timer,
  Globe,
  Settings,
  HardDrive,
  FolderOpen,
  PanelLeft,
} from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { RheowLogo } from './brand/RheowLogo';
import { springSidebar } from '../utils/motion';

export interface PartitionInfo {
  letter: string;
  name: string;
  total_bytes: number;
  free_bytes: number;
  used_bytes: number;
  free_display: string;
  used_display: string;
  usage_percentage: number;
}

export type ActiveView = 'downloads' | 'queues' | 'scheduler' | 'grabber' | 'settings';
export type StatusViewFilter = 'all' | 'downloading' | 'completed' | 'paused' | 'queued';

interface SidebarProps {
  activeView: ActiveView;
  statusFilter: StatusViewFilter;
  onSelectDownloadsStatus: (status: StatusViewFilter) => void;
  onSelectView: (view: ActiveView) => void;
  statusCounts: {
    all: number;
    downloading: number;
    completed: number;
    paused: number;
    queued: number;
  };
  queueCount: number;
  schedulerEnabled: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenDownloadsFolder?: () => void;
}

function formatTotalGb(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 GB';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1000) return `${(gb / 1024).toFixed(1)} TB`;
  return `${Math.round(gb)} GB`;
}

function formatUsedCompact(bytes: number): string {
  if (!bytes || bytes <= 0) return '0';
  const gb = bytes / (1024 * 1024 * 1024);
  return `${Math.round(gb)}`;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  statusFilter,
  onSelectDownloadsStatus,
  onSelectView,
  statusCounts,
  queueCount,
  schedulerEnabled,
  collapsed,
  onToggleCollapse,
  onOpenDownloadsFolder,
}) => {
  const [partitions, setPartitions] = useState<PartitionInfo[]>([]);

  useEffect(() => {
    let active = true;
    const fetchPartitions = async () => {
      try {
        const drives = await invoke<PartitionInfo[]>('get_system_partitions');
        if (active && Array.isArray(drives)) {
          setPartitions(drives.slice(0, 2));
        }
      } catch {
        // Standalone browser preview without Tauri IPC
      }
    };
    void fetchPartitions();
    const interval = window.setInterval(fetchPartitions, 25000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  const viewItems: Array<{
    id: StatusViewFilter;
    label: string;
    icon: React.FC<{ size?: number; strokeWidth?: number; className?: string }>;
    count: number;
    accentIcon?: boolean;
  }> = [
    { id: 'all', label: 'All Downloads', icon: Download, count: statusCounts.all },
    {
      id: 'downloading',
      label: 'Downloading',
      icon: ArrowDown,
      count: statusCounts.downloading,
      accentIcon: statusCounts.downloading > 0,
    },
    { id: 'completed', label: 'Completed', icon: Check, count: statusCounts.completed },
    { id: 'paused', label: 'Paused', icon: Pause, count: statusCounts.paused },
    { id: 'queued', label: 'Queued', icon: Clock, count: statusCounts.queued },
  ];

  const toolItems: Array<{
    id: Exclude<ActiveView, 'downloads' | 'settings'>;
    label: string;
    icon: React.FC<{ size?: number; strokeWidth?: number; className?: string }>;
    count?: number;
    dot?: boolean;
  }> = [
    { id: 'queues', label: 'Queues', icon: Layers, count: queueCount },
    { id: 'scheduler', label: 'Scheduler', icon: Timer, dot: schedulerEnabled },
    { id: 'grabber', label: 'Site Grabber', icon: Globe },
  ];

  const handleOpenDrive = (letter: string) => {
    invoke('open_folder', { path: `${letter}\\` }).catch(() => {});
  };

  const navItemClass = (isActive: boolean) =>
    `w-full h-8 rounded-[8px] px-[10px] flex items-center justify-between border text-[13px] transition-colors duration-100 select-none ${
      isActive
        ? 'bg-[#1F1F24] border-[#34343D] text-[#F4F4F5] font-medium'
        : 'bg-transparent border-transparent text-[#A1A1AA] hover:bg-[#18181B] hover:text-[#F4F4F5] font-normal'
    }`;

  if (collapsed) {
    return (
      <motion.aside
        initial={false}
        animate={{ width: 64 }}
        transition={springSidebar}
        className="h-full shrink-0 bg-[#111113] border-r border-[#242429] flex flex-col items-center justify-between py-[14px] px-2 select-none z-20"
      >
        <div className="flex flex-col items-center gap-4 w-full">
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand Sidebar"
            aria-label="Expand Sidebar"
            className="w-8 h-8 rounded-[8px] flex items-center justify-center hover:bg-[#1F1F24] transition-colors"
          >
            <span className="w-[22px] h-[22px] rounded-[6px] bg-[#1F1F24] border border-[#34343D] overflow-hidden flex items-center justify-center">
              <RheowLogo variant="tile-dark" className="w-[22px] h-[22px]" />
            </span>
          </button>

          <div className="flex flex-col items-center gap-1.5 w-full">
            <button
              type="button"
              onClick={() => onSelectDownloadsStatus('all')}
              title="Downloads"
              aria-label="Downloads"
              className={`w-9 h-9 rounded-[8px] border flex items-center justify-center transition-colors ${
                activeView === 'downloads'
                  ? 'bg-[#1F1F24] border-[#34343D] text-[#F4F4F5]'
                  : 'border-transparent text-[#A1A1AA] hover:bg-[#18181B] hover:text-[#F4F4F5]'
              }`}
            >
              <Download size={15} strokeWidth={1.75} />
            </button>

            {toolItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectView(item.id)}
                  title={item.label}
                  aria-label={item.label}
                  className={`relative w-9 h-9 rounded-[8px] border flex items-center justify-center transition-colors ${
                    isActive
                      ? 'bg-[#1F1F24] border-[#34343D] text-[#F4F4F5]'
                      : 'border-transparent text-[#A1A1AA] hover:bg-[#18181B] hover:text-[#F4F4F5]'
                  }`}
                >
                  <Icon size={15} strokeWidth={1.75} />
                  {item.dot && (
                    <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSelectView('settings')}
          title="Settings"
          aria-label="Settings"
          className={`w-9 h-9 rounded-[8px] border flex items-center justify-center transition-colors ${
            activeView === 'settings'
              ? 'bg-[#1F1F24] border-[#34343D] text-[#F4F4F5]'
              : 'border-transparent text-[#A1A1AA] hover:bg-[#18181B] hover:text-[#F4F4F5]'
          }`}
        >
          <Settings size={15} strokeWidth={1.75} />
        </button>
      </motion.aside>
    );
  }

  return (
    <motion.aside
      initial={false}
      animate={{ width: 220 }}
      transition={springSidebar}
      className="h-full shrink-0 bg-[#111113] border-r border-[#242429] flex flex-col justify-between py-[14px] px-3 select-none overflow-hidden z-20"
    >
      {/* Top Group: Brand + Views + Tools */}
      <div className="flex flex-col gap-4 min-h-0 overflow-y-auto custom-scrollbar">
        {/* Brand Row */}
        <div className="h-8 px-1.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-[22px] h-[22px] rounded-[6px] bg-[#1F1F24] border border-[#34343D] overflow-hidden flex items-center justify-center shrink-0">
              <RheowLogo variant="tile-dark" className="w-[22px] h-[22px]" />
            </span>
            <span className="text-[13px] font-semibold tracking-[-0.01em] text-[#F4F4F5] truncate">
              Rheow
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Collapse Sidebar"
            aria-label="Collapse Sidebar"
            className="w-[26px] h-[26px] rounded-[6px] flex items-center justify-center text-[#8B8B94] hover:text-[#F4F4F5] hover:bg-[#1F1F24] transition-colors shrink-0"
          >
            <PanelLeft size={13} strokeWidth={1.6} />
          </button>
        </div>

        {/* VIEWS */}
        <div className="flex flex-col gap-[3px]">
          <div className="px-[10px] pt-0.5 pb-1 text-[11px] font-medium uppercase tracking-[0.06em] text-[#8B8B94]">
            VIEWS
          </div>
          {viewItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === 'downloads' && statusFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectDownloadsStatus(item.id)}
                className={navItemClass(isActive)}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    size={14}
                    strokeWidth={1.75}
                    className={
                      item.accentIcon
                        ? 'text-[#3B82F6] shrink-0'
                        : isActive
                        ? 'text-[#F4F4F5] shrink-0'
                        : 'text-[#8B8B94] shrink-0'
                    }
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span
                  className={`font-mono text-[12px] leading-none shrink-0 ${
                    isActive ? 'text-[#F4F4F5]' : 'text-[#8B8B94]'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* TOOLS */}
        <div className="flex flex-col gap-[3px]">
          <div className="px-[10px] pt-0.5 pb-1 text-[11px] font-medium uppercase tracking-[0.06em] text-[#8B8B94]">
            TOOLS
          </div>
          {toolItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={navItemClass(isActive)}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    size={14}
                    strokeWidth={1.75}
                    className={isActive ? 'text-[#F4F4F5] shrink-0' : 'text-[#8B8B94] shrink-0'}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.count !== undefined ? (
                  <span
                    className={`font-mono text-[12px] leading-none shrink-0 ${
                      isActive ? 'text-[#F4F4F5]' : 'text-[#8B8B94]'
                    }`}
                  >
                    {item.count}
                  </span>
                ) : item.dot ? (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] shrink-0" />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Group: Divider + Storage + Divider + Settings */}
      <div className="flex flex-col gap-2.5 shrink-0 pt-2">
        <div className="h-px w-full bg-[#1E1E22]" />

        {partitions.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="h-[26px] pl-[10px] pr-1 flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#8B8B94]">
                STORAGE
              </span>
              <button
                type="button"
                onClick={() =>
                  onOpenDownloadsFolder
                    ? onOpenDownloadsFolder()
                    : partitions[0] && handleOpenDrive(partitions[0].letter)
                }
                title="Open Downloads Folder"
                aria-label="Open Downloads Folder"
                className="w-[26px] h-[26px] rounded-[6px] flex items-center justify-center text-[#8B8B94] hover:text-[#F4F4F5] hover:bg-[#1F1F24] transition-colors"
              >
                <FolderOpen size={13} strokeWidth={1.6} />
              </button>
            </div>

            {partitions.map((drive) => {
              const pct = Math.min(100, Math.max(0, Math.round(drive.usage_percentage)));
              const isWarning = pct >= 85;
              const label = drive.name
                ? `${drive.name} (${drive.letter})`
                : `Local Disk (${drive.letter})`;

              return (
                <button
                  key={drive.letter}
                  type="button"
                  onClick={() => handleOpenDrive(drive.letter)}
                  title={`Open ${label}`}
                  className="rheow-card w-full px-[9px] py-[10px] flex flex-col gap-[7px] text-left hover:border-[#34343D] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span className="flex items-center gap-[7px] min-w-0">
                      <span
                        className={`w-[22px] h-[22px] rounded-[6px] border flex items-center justify-center shrink-0 ${
                          isWarning
                            ? 'bg-[#2E1A00] border-[#D97706]/60 text-[#F59E0B]'
                            : 'bg-[#00185F] border-[#3B82F6]/60 text-[#3B82F6]'
                        }`}
                      >
                        <HardDrive size={12} strokeWidth={1.8} />
                      </span>
                      <span className="text-[12px] font-medium text-[#F4F4F5] truncate">
                        {label}
                      </span>
                    </span>
                    <span
                      className={`font-mono text-[12px] leading-none shrink-0 ${
                        isWarning ? 'text-[#F59E0B]' : 'text-[#3B82F6]'
                      }`}
                    >
                      {pct}%
                    </span>
                  </div>

                  <div className="w-full h-1 rounded-full bg-[#686873] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isWarning ? 'bg-[#F59E0B]' : 'bg-[#3B82F6]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-1 w-full font-mono text-[11px] leading-none">
                    <span className={isWarning ? 'text-[#F59E0B]' : 'text-[#A1A1AA]'}>
                      {drive.free_display} free
                    </span>
                    <span className="text-[#8B8B94] truncate">
                      {formatUsedCompact(drive.used_bytes)} / {formatTotalGb(drive.total_bytes)}
                    </span>
                  </div>
                </button>
              );
            })}

            <div className="h-px w-full bg-[#1E1E22] mt-0.5" />
          </div>
        )}

        <button
          type="button"
          onClick={() => onSelectView('settings')}
          className={navItemClass(activeView === 'settings')}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Settings
              size={14}
              strokeWidth={1.75}
              className={
                activeView === 'settings' ? 'text-[#F4F4F5] shrink-0' : 'text-[#8B8B94] shrink-0'
              }
            />
            <span className="truncate">Settings</span>
          </span>
        </button>
      </div>
    </motion.aside>
  );
};
