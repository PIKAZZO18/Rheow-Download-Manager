import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Inbox,
  ArrowDownCircle,
  CheckCircle2,
  PauseCircle,
  Clock,
  ListOrdered,
  CalendarClock,
  Globe,
  Settings,
  HardDrive,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { RheowLogo } from './brand/RheowLogo';
import { APPLE_SPRING } from '../utils/motion';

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
}) => {
  const [partitions, setPartitions] = useState<PartitionInfo[]>([]);

  useEffect(() => {
    const fetchPartitions = async () => {
      try {
        const detected = await invoke<PartitionInfo[]>('get_partitions');
        if (detected && detected.length > 0) {
          setPartitions(detected);
        }
      } catch (err) {
        console.error('Failed to fetch system partitions:', err);
      }
    };

    fetchPartitions();
    const interval = setInterval(fetchPartitions, 15000);
    return () => clearInterval(interval);
  }, []);

  const statusItems: Array<{
    id: StatusViewFilter;
    label: string;
    icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
    iconColor: string;
    count: number;
  }> = [
    {
      id: 'all',
      label: 'All Downloads',
      icon: Inbox,
      iconColor: '#F4F4F5',
      count: statusCounts.all,
    },
    {
      id: 'downloading',
      label: 'Downloading',
      icon: ArrowDownCircle,
      iconColor: '#60A5FA',
      count: statusCounts.downloading,
    },
    {
      id: 'completed',
      label: 'Completed',
      icon: CheckCircle2,
      iconColor: '#34D399',
      count: statusCounts.completed,
    },
    {
      id: 'paused',
      label: 'Paused',
      icon: PauseCircle,
      iconColor: '#FBBF24',
      count: statusCounts.paused,
    },
    {
      id: 'queued',
      label: 'Queued',
      icon: Clock,
      iconColor: '#A78BFA',
      count: statusCounts.queued,
    },
  ];

  const toolItems: Array<{
    id: ActiveView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    dot?: boolean;
  }> = [
    {
      id: 'queues',
      label: 'Queues',
      icon: ListOrdered,
      badge: queueCount,
    },
    {
      id: 'scheduler',
      label: 'Scheduler',
      icon: CalendarClock,
      dot: schedulerEnabled,
    },
    {
      id: 'grabber',
      label: 'Site Grabber',
      icon: Globe,
    },
  ];

  return (
    <motion.aside
      animate={{ width: collapsed ? 64 : 240 }}
      transition={APPLE_SPRING}
      className="shrink-0 border-r border-[#27272A] bg-[#141416] flex flex-col justify-between py-3 px-2.5 select-none h-full overflow-hidden"
    >
      {/* Top section: Brand + Status Views + Tools */}
      <div className="flex flex-col gap-4 overflow-y-auto no-scrollbar min-h-0">
        {/* Brand Row */}
        <div
          className={`flex items-center ${
            collapsed ? 'justify-center' : 'justify-between px-1.5'
          } h-8 shrink-0`}
        >
          {!collapsed && (
            <div className="group flex items-center gap-2.5 min-w-0">
              <RheowLogo variant="tile-dark" className="w-6 h-6 shrink-0" title="Rheow" />
              <span className="text-[15px] font-semibold tracking-tight text-[#F4F4F5] truncate">
                Rheow
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24] active:scale-95 transition-colors cursor-pointer shrink-0"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4 stroke-[2]" />
            ) : (
              <PanelLeftClose className="w-4 h-4 stroke-[2]" />
            )}
          </button>
        </div>

        {/* Downloads Status Views */}
        <div className="flex flex-col gap-1">
          {!collapsed && (
            <div className="px-2 pb-1 text-[11px] font-semibold text-[#71717A] tracking-[0.06em] uppercase">
              Downloads
            </div>
          )}

          {statusItems.map((item) => {
            const Icon = item.icon;
            const isSelected = activeView === 'downloads' && statusFilter === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectDownloadsStatus(item.id)}
                title={collapsed ? `${item.label} (${item.count})` : undefined}
                className={`relative w-full h-[34px] ${
                  collapsed ? 'justify-center px-0' : 'justify-between px-2.5'
                } rounded-lg flex items-center text-[13px] transition-colors cursor-pointer active:scale-[0.98] ${
                  isSelected
                    ? 'text-[#F4F4F5] font-semibold'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24]/60 font-medium'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="sidebar-nav-pill"
                    transition={APPLE_SPRING}
                    className="absolute inset-0 rounded-lg bg-[#1F1F24] border border-[#27272A]"
                  />
                )}

                <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                  <Icon
                    className="w-4 h-4 shrink-0 stroke-[2]"
                    style={{ color: isSelected ? item.iconColor : undefined }}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </div>

                {!collapsed && (
                  <span
                    className={`relative z-10 px-1.5 py-0.5 text-[11px] font-mono tabular-nums rounded-full shrink-0 ${
                      isSelected
                        ? 'bg-[#27272D] text-[#F4F4F5]'
                        : 'bg-[#1A1A1F] text-[#71717A]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Divider */}
        <div className="h-[1px] w-full bg-[#27272A]" />

        {/* Tools */}
        <div className="flex flex-col gap-1">
          {!collapsed && (
            <div className="px-2 pb-1 text-[11px] font-semibold text-[#71717A] tracking-[0.06em] uppercase">
              Tools
            </div>
          )}

          {toolItems.map((tool) => {
            const Icon = tool.icon;
            const isSelected = activeView === tool.id;

            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => onSelectView(tool.id)}
                title={collapsed ? tool.label : undefined}
                className={`relative w-full h-[34px] ${
                  collapsed ? 'justify-center px-0' : 'justify-between px-2.5'
                } rounded-lg flex items-center text-[13px] transition-colors cursor-pointer active:scale-[0.98] ${
                  isSelected
                    ? 'text-[#F4F4F5] font-semibold'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24]/60 font-medium'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="sidebar-nav-pill"
                    transition={APPLE_SPRING}
                    className="absolute inset-0 rounded-lg bg-[#1F1F24] border border-[#27272A]"
                  />
                )}

                <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 stroke-[2] ${
                      isSelected ? 'text-[#60A5FA]' : ''
                    }`}
                  />
                  {!collapsed && <span className="truncate">{tool.label}</span>}
                </div>

                {!collapsed && tool.badge !== undefined && (
                  <span
                    className={`relative z-10 px-1.5 py-0.5 text-[11px] font-mono tabular-nums rounded-full shrink-0 ${
                      isSelected
                        ? 'bg-[#27272D] text-[#F4F4F5]'
                        : 'bg-[#1A1A1F] text-[#71717A]'
                    }`}
                  >
                    {tool.badge}
                  </span>
                )}

                {!collapsed && tool.dot && (
                  <span
                    className="relative z-10 w-2 h-2 rounded-full bg-[#10B981] shrink-0"
                    title="Scheduler enabled"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom section: Storage drives + Settings */}
      <div className="flex flex-col gap-2.5 pt-2 shrink-0">
        {!collapsed && partitions.length > 0 && (
          <div className="flex flex-col gap-2 max-h-[28vh] overflow-y-auto rheow-scrollbar">
            <div className="px-2 text-[11px] font-semibold text-[#71717A] tracking-[0.06em] uppercase">
              Storage
            </div>
            {partitions.map((part) => (
              <div
                key={part.letter}
                className="p-2.5 bg-[#18181B] border border-[#27272A] rounded-xl flex flex-col gap-1.5 shrink-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <HardDrive className="w-3.5 h-3.5 text-[#A1A1AA] stroke-[2] shrink-0" />
                    <span
                      className="text-xs font-semibold text-[#F4F4F5] truncate"
                      title={part.name}
                    >
                      {part.name}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[#A1A1AA] shrink-0">
                    {part.free_display}
                  </span>
                </div>

                <div className="w-full h-1.5 bg-[#686873] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#2563EB] rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(0, part.usage_percentage))}%` }}
                  />
                </div>

                <div className="text-[10px] text-[#71717A] font-mono tabular-nums">
                  {part.used_display}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="h-[1px] w-full bg-[#27272A]" />

        <button
          type="button"
          onClick={() => onSelectView('settings')}
          title={collapsed ? 'Settings' : undefined}
          className={`relative w-full h-[36px] ${
            collapsed ? 'justify-center px-0' : 'justify-start px-2.5'
          } rounded-lg flex items-center gap-2.5 text-[13px] transition-colors cursor-pointer active:scale-[0.98] ${
            activeView === 'settings'
              ? 'text-[#F4F4F5] font-semibold'
              : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24]/60 font-medium'
          }`}
        >
          {activeView === 'settings' && (
            <motion.span
              layoutId="sidebar-nav-pill"
              transition={APPLE_SPRING}
              className="absolute inset-0 rounded-lg bg-[#1F1F24] border border-[#27272A]"
            />
          )}
          <Settings
            className={`relative z-10 w-4 h-4 shrink-0 stroke-[2] ${
              activeView === 'settings' ? 'text-[#60A5FA]' : ''
            }`}
          />
          {!collapsed && <span className="relative z-10 truncate">Settings</span>}
        </button>
      </div>
    </motion.aside>
  );
};
