import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, LayoutGroup, motion, useAnimate } from 'motion/react';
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
import { getPartitions, openFolder } from '../lib/native-bridge';
import { getMockScenario } from '../lib/mock-bridge';
import type { PartitionInfo } from '../types/download';
import type { ActiveView, StatusViewFilter } from '../types/settings';
import { RheowLogo } from './brand/RheowLogo';
import {
  prefersReducedMotion,
  resolveMotionTransition,
  springSidebar,
  springSnappy,
} from '../utils/motion';

type SidebarIconKind =
  | 'all'
  | 'downloading'
  | 'completed'
  | 'paused'
  | 'queued'
  | 'queues'
  | 'scheduler'
  | 'grabber'
  | 'settings'
  | 'collapse'
  | 'expand'
  | 'folder'
  | 'drive';

const ICON_IMPULSE_EASE = [0.22, 1, 0.36, 1] as const;

interface SidebarAnimatedIconProps {
  kind: SidebarIconKind;
  trigger: number;
  animateOnMount?: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * Interruptible Apple-style per-icon click micro-animation (`useAnimate`).
 * Starts from the live presentation transform on rapid re-clicks and skips all
 * transform motion under `prefers-reduced-motion: reduce`.
 */
const SidebarAnimatedIcon: React.FC<SidebarAnimatedIconProps> = ({
  kind,
  trigger,
  animateOnMount = false,
  className,
  children,
}) => {
  const [scope, animate] = useAnimate<HTMLSpanElement>();
  const prevTriggerRef = useRef(animateOnMount ? 0 : trigger);

  useEffect(() => {
    if (trigger <= prevTriggerRef.current) {
      prevTriggerRef.current = trigger;
      return;
    }
    prevTriggerRef.current = trigger;

    if (prefersReducedMotion() || !scope.current) return;

    const el = scope.current;
    let cancelled = false;

    const run = async () => {
      try {
        if (kind === 'settings') {
          // Apple rotation spring (damping ~0.8, response ~0.4): continuous additive gear turn
          await animate(
            el,
            { rotate: trigger * 90 },
            { type: 'spring', bounce: 0.2, duration: 0.44 }
          );
          return;
        }

        if (kind === 'all') {
          await animate(el, { y: 2.5, scale: 0.92 }, { duration: 0.1, ease: ICON_IMPULSE_EASE });
          if (cancelled) return;
          await animate(el, { y: 0, scale: 1 }, { type: 'spring', bounce: 0.35, duration: 0.42 });
          return;
        }

        if (kind === 'downloading') {
          await animate(el, { y: 3, scaleY: 1.08 }, { duration: 0.1, ease: ICON_IMPULSE_EASE });
          if (cancelled) return;
          await animate(el, { y: 0, scaleY: 1 }, { type: 'spring', bounce: 0.32, duration: 0.4 });
          return;
        }

        if (kind === 'completed') {
          await animate(el, { scale: 1.24, rotate: -8 }, { duration: 0.1, ease: ICON_IMPULSE_EASE });
          if (cancelled) return;
          await animate(
            el,
            { scale: 1, rotate: 0 },
            { type: 'spring', bounce: 0.36, duration: 0.44 }
          );
          return;
        }

        if (kind === 'paused') {
          await animate(
            el,
            { scaleX: 0.82, scaleY: 1.14 },
            { duration: 0.09, ease: ICON_IMPULSE_EASE }
          );
          if (cancelled) return;
          await animate(
            el,
            { scaleX: 1, scaleY: 1 },
            { type: 'spring', bounce: 0.28, duration: 0.38 }
          );
          return;
        }

        if (kind === 'queued') {
          await animate(
            el,
            { rotate: 28, scale: 1.12 },
            { duration: 0.11, ease: ICON_IMPULSE_EASE }
          );
          if (cancelled) return;
          await animate(
            el,
            { rotate: 0, scale: 1 },
            { type: 'spring', bounce: 0.28, duration: 0.42 }
          );
          return;
        }

        if (kind === 'queues') {
          await animate(el, { y: -2.5, scale: 1.14 }, { duration: 0.1, ease: ICON_IMPULSE_EASE });
          if (cancelled) return;
          await animate(el, { y: 0, scale: 1 }, { type: 'spring', bounce: 0.32, duration: 0.42 });
          return;
        }

        if (kind === 'scheduler') {
          await animate(
            el,
            { rotate: -15, y: -1.5, scale: 1.12 },
            { duration: 0.08, ease: ICON_IMPULSE_EASE }
          );
          if (cancelled) return;
          await animate(
            el,
            { rotate: 11, y: -0.5, scale: 1.06 },
            { duration: 0.09, ease: ICON_IMPULSE_EASE }
          );
          if (cancelled) return;
          await animate(
            el,
            { rotate: 0, y: 0, scale: 1 },
            { type: 'spring', bounce: 0.32, duration: 0.42 }
          );
          return;
        }

        if (kind === 'grabber') {
          await animate(
            el,
            { rotate: 32, scale: 1.12 },
            { duration: 0.12, ease: ICON_IMPULSE_EASE }
          );
          if (cancelled) return;
          await animate(
            el,
            { rotate: 0, scale: 1 },
            { type: 'spring', bounce: 0.24, duration: 0.45 }
          );
          return;
        }

        if (kind === 'collapse') {
          await animate(el, { x: -2.5, scale: 0.92 }, { duration: 0.09, ease: ICON_IMPULSE_EASE });
          if (cancelled) return;
          await animate(el, { x: 0, scale: 1 }, { type: 'spring', bounce: 0.25, duration: 0.36 });
          return;
        }

        if (kind === 'expand') {
          await animate(el, { x: 1.5, scale: 1.12 }, { duration: 0.1, ease: ICON_IMPULSE_EASE });
          if (cancelled) return;
          await animate(el, { x: 0, scale: 1 }, { type: 'spring', bounce: 0.28, duration: 0.38 });
          return;
        }

        if (kind === 'folder') {
          await animate(
            el,
            { y: -2, rotate: -10, scale: 1.14 },
            { duration: 0.1, ease: ICON_IMPULSE_EASE }
          );
          if (cancelled) return;
          await animate(
            el,
            { y: 0, rotate: 0, scale: 1 },
            { type: 'spring', bounce: 0.32, duration: 0.4 }
          );
          return;
        }

        // drive
        await animate(el, { y: -1, scale: 1.18 }, { duration: 0.1, ease: ICON_IMPULSE_EASE });
        if (cancelled) return;
        await animate(el, { y: 0, scale: 1 }, { type: 'spring', bounce: 0.3, duration: 0.38 });
      } catch {
        // Ignore cancelled animation promises on rapid unmount/re-trigger
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [animate, kind, scope, trigger]);

  return (
    <span
      ref={scope}
      className={className ?? 'inline-flex shrink-0 items-center justify-center relative z-10'}
    >
      {children}
    </span>
  );
};

export type { PartitionInfo, ActiveView, StatusViewFilter };

export interface SidebarProps {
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
  /** Optional external partitions list (from `useSettings`); falls back to `getPartitions()`. */
  partitions?: PartitionInfo[];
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

/**
 * `Rheow / App Sidebar` matching FigCraft Page 10 & 11 (`22654`, `01C`, `01G`):
 * - Expanded: `220px` (`px-3 py-[14px]`, `bg-bg-sidebar`, `border-r border-border-default`)
 * - Collapsed: `64px` (`px-[10px] py-[14px]`, `36x36` icon rail buttons)
 * - Fixes `ENG-01` (`get_partitions` via `native-bridge.ts`) and `ENG-02`
 *   (renders `drive.name` & `drive.free_display` directly without duplicate labels or 2-drive cap).
 */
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
  partitions: externalPartitions,
}) => {
  const [fetchedPartitions, setFetchedPartitions] = useState<PartitionInfo[]>([]);
  const [iconPulses, setIconPulses] = useState<Record<string, number>>({});

  const triggerIcon = (id: string) => {
    setIconPulses((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
  };

  useEffect(() => {
    if (externalPartitions !== undefined) return;
    let active = true;
    const fetchDrives = async () => {
      try {
        const drives = await getPartitions();
        if (active && Array.isArray(drives)) {
          setFetchedPartitions(drives);
        }
      } catch {
        // Standalone fallback handled inside native-bridge
      }
    };
    void fetchDrives();
    const interval = window.setInterval(() => {
      void fetchDrives();
    }, 25000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [externalPartitions]);

  const partitions = externalPartitions ?? fetchedPartitions;
  const showSchedulerDot = schedulerEnabled && getMockScenario() === null;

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
  }> = [
    { id: 'queues', label: 'Queues', icon: Layers, count: queueCount },
    { id: 'scheduler', label: 'Scheduler', icon: Timer },
    { id: 'grabber', label: 'Site Grabber', icon: Globe },
  ];

  const handleOpenDrive = (letter: string) => {
    void openFolder(`${letter}\\`).catch(() => {});
  };

  const reducedMotion = prefersReducedMotion();
  const pillTransition = resolveMotionTransition(springSnappy);
  const tapSpring = resolveMotionTransition(springSnappy);

  const navItemClass = (isActive: boolean) =>
    `relative w-full h-8 rounded-md px-[10px] flex items-center justify-between text-[13px] transition-colors duration-100 select-none ${
      isActive
        ? 'text-text-primary font-medium'
        : 'text-text-secondary hover:bg-bg-card hover:text-text-primary font-normal'
    }`;

  const collapsedBtnClass = (isActive: boolean) =>
    `relative w-9 h-9 rounded-md flex items-center justify-center transition-colors duration-100 ${
      isActive
        ? 'text-text-primary'
        : 'text-text-muted hover:text-text-primary hover:bg-bg-card'
    }`;

  if (collapsed) {
    return (
      <LayoutGroup id="sidebar-rail">
        <motion.aside
          aria-label="Primary navigation"
          initial={false}
          animate={{ width: 64 }}
          transition={resolveMotionTransition(springSidebar)}
          className="h-full shrink-0 bg-bg-sidebar border-r border-border-default flex flex-col items-center justify-between py-[14px] px-[10px] select-none z-20"
        >
          <div className="flex flex-col items-center gap-3 w-full">
            <motion.button
              type="button"
              whileTap={reducedMotion ? undefined : { scale: 0.94 }}
              transition={tapSpring}
              onClick={() => {
                triggerIcon('toggle');
                onToggleCollapse();
              }}
              title="Expand Sidebar"
              aria-label="Expand Sidebar"
              className="w-[22px] h-[22px] rounded-sm flex items-center justify-center hover:opacity-85 transition-opacity shrink-0"
            >
              <SidebarAnimatedIcon kind="expand" trigger={iconPulses.toggle ?? 0} animateOnMount>
                <RheowLogo variant="flow" size="sm" />
              </SidebarAnimatedIcon>
            </motion.button>

            <nav aria-label="Sections" className="flex flex-col items-center gap-3 w-full">
              <motion.button
                type="button"
                whileTap={reducedMotion ? undefined : { scale: 0.94 }}
                transition={tapSpring}
                onClick={() => {
                  triggerIcon('all');
                  onSelectDownloadsStatus('all');
                }}
                title="Downloads"
                aria-label="Downloads"
                aria-current={activeView === 'downloads' ? 'page' : undefined}
                className={collapsedBtnClass(activeView === 'downloads')}
              >
                {activeView === 'downloads' && (
                  <motion.span
                    layoutId="sidebar-collapsed-pill"
                    aria-hidden="true"
                    transition={pillTransition}
                    className="absolute inset-0 rounded-md bg-bg-popover border border-border-hover pointer-events-none"
                  />
                )}
                <SidebarAnimatedIcon kind="all" trigger={iconPulses.all ?? 0}>
                  <Download size={15} strokeWidth={1.75} aria-hidden="true" />
                </SidebarAnimatedIcon>
              </motion.button>

              <motion.button
                type="button"
                whileTap={reducedMotion ? undefined : { scale: 0.94 }}
                transition={tapSpring}
                onClick={() => {
                  triggerIcon('queues');
                  onSelectView('queues');
                }}
                title="Queues"
                aria-label="Queues"
                aria-current={activeView === 'queues' ? 'page' : undefined}
                className={collapsedBtnClass(activeView === 'queues')}
              >
                {activeView === 'queues' && (
                  <motion.span
                    layoutId="sidebar-collapsed-pill"
                    aria-hidden="true"
                    transition={pillTransition}
                    className="absolute inset-0 rounded-md bg-bg-popover border border-border-hover pointer-events-none"
                  />
                )}
                <SidebarAnimatedIcon kind="queues" trigger={iconPulses.queues ?? 0}>
                  <Layers size={15} strokeWidth={1.75} aria-hidden="true" />
                </SidebarAnimatedIcon>
              </motion.button>

              <motion.button
                type="button"
                whileTap={reducedMotion ? undefined : { scale: 0.94 }}
                transition={tapSpring}
                onClick={() => {
                  triggerIcon('scheduler');
                  onSelectView('scheduler');
                }}
                title={showSchedulerDot ? 'Scheduler (Active)' : 'Scheduler'}
                aria-label={showSchedulerDot ? 'Scheduler (Active)' : 'Scheduler'}
                aria-current={activeView === 'scheduler' ? 'page' : undefined}
                className={collapsedBtnClass(activeView === 'scheduler')}
              >
                {activeView === 'scheduler' && (
                  <motion.span
                    layoutId="sidebar-collapsed-pill"
                    aria-hidden="true"
                    transition={pillTransition}
                    className="absolute inset-0 rounded-md bg-bg-popover border border-border-hover pointer-events-none"
                  />
                )}
                <SidebarAnimatedIcon kind="scheduler" trigger={iconPulses.scheduler ?? 0}>
                  <Timer size={15} strokeWidth={1.75} aria-hidden="true" />
                </SidebarAnimatedIcon>
                {showSchedulerDot && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-status-success z-10"
                  />
                )}
              </motion.button>

              <motion.button
                type="button"
                whileTap={reducedMotion ? undefined : { scale: 0.94 }}
                transition={tapSpring}
                onClick={() => {
                  triggerIcon('grabber');
                  onSelectView('grabber');
                }}
                title="Site Grabber"
                aria-label="Site Grabber"
                aria-current={activeView === 'grabber' ? 'page' : undefined}
                className={collapsedBtnClass(activeView === 'grabber')}
              >
                {activeView === 'grabber' && (
                  <motion.span
                    layoutId="sidebar-collapsed-pill"
                    aria-hidden="true"
                    transition={pillTransition}
                    className="absolute inset-0 rounded-md bg-bg-popover border border-border-hover pointer-events-none"
                  />
                )}
                <SidebarAnimatedIcon kind="grabber" trigger={iconPulses.grabber ?? 0}>
                  <Globe size={15} strokeWidth={1.75} aria-hidden="true" />
                </SidebarAnimatedIcon>
              </motion.button>
            </nav>
          </div>

          <motion.button
            type="button"
            whileTap={reducedMotion ? undefined : { scale: 0.94 }}
            transition={tapSpring}
            onClick={() => {
              triggerIcon('settings');
              onSelectView('settings');
            }}
            title="Settings"
            aria-label="Settings"
            aria-current={activeView === 'settings' ? 'page' : undefined}
            className={collapsedBtnClass(activeView === 'settings')}
          >
            {activeView === 'settings' && (
              <motion.span
                layoutId="sidebar-collapsed-pill"
                aria-hidden="true"
                transition={pillTransition}
                className="absolute inset-0 rounded-md bg-bg-popover border border-border-hover pointer-events-none"
              />
            )}
            <SidebarAnimatedIcon kind="settings" trigger={iconPulses.settings ?? 0}>
              <Settings size={15} strokeWidth={1.75} aria-hidden="true" />
            </SidebarAnimatedIcon>
          </motion.button>
        </motion.aside>
      </LayoutGroup>
    );
  }

  return (
    <LayoutGroup id="sidebar-full">
      <motion.aside
        aria-label="Primary navigation"
        initial={false}
        animate={{ width: 220 }}
        transition={resolveMotionTransition(springSidebar)}
        className="h-full shrink-0 bg-bg-sidebar border-r border-border-default flex flex-col justify-between py-[14px] px-3 select-none z-20 overflow-hidden"
      >
      {/* Top Group: Brand + VIEWS + TOOLS */}
      <div className="flex flex-col gap-4 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar">
        {/* Brand Row */}
        <div className="h-8 flex items-center justify-between pl-1 pr-0.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <RheowLogo variant="flow" size="sm" />
            <span className="text-[13px] font-semibold tracking-[-0.01em] text-text-primary truncate">
              Rheow
            </span>
          </div>
          <motion.button
            type="button"
            whileTap={reducedMotion ? undefined : { scale: 0.92 }}
            transition={tapSpring}
            onClick={() => {
              triggerIcon('toggle');
              onToggleCollapse();
            }}
            title="Collapse Sidebar"
            aria-label="Collapse Sidebar"
            className="w-[26px] h-[26px] rounded-sm flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-bg-popover transition-colors shrink-0"
          >
            <SidebarAnimatedIcon kind="collapse" trigger={iconPulses.toggle ?? 0} animateOnMount>
              <PanelLeft size={13} strokeWidth={1.7} aria-hidden="true" />
            </SidebarAnimatedIcon>
          </motion.button>
        </div>

        {/* VIEWS */}
        <nav aria-label="Download views" className="flex flex-col gap-[3px]">
          <div className="px-[10px] pt-0.5 pb-1 text-[11px] leading-[14px] font-medium uppercase tracking-[0.06em] text-text-muted">
            VIEWS
          </div>
          {viewItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === 'downloads' && statusFilter === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={reducedMotion ? undefined : { scale: 0.975 }}
                transition={tapSpring}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  triggerIcon(item.id);
                  onSelectDownloadsStatus(item.id);
                }}
                className={navItemClass(isActive)}
              >
                {isActive && (
                  <motion.span
                    layoutId="sidebar-nav-pill"
                    aria-hidden="true"
                    initial={reducedMotion ? false : { opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={pillTransition}
                    className="absolute inset-0 rounded-md bg-bg-popover border border-border-hover pointer-events-none"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                  <SidebarAnimatedIcon kind={item.id} trigger={iconPulses[item.id] ?? 0}>
                    <Icon
                      size={14}
                      strokeWidth={1.75}
                      className={
                        item.accentIcon
                          ? 'text-accent-primary shrink-0'
                          : isActive
                            ? 'text-text-primary shrink-0'
                            : 'text-text-muted shrink-0'
                      }
                    />
                  </SidebarAnimatedIcon>
                  <span className="truncate">{item.label}</span>
                </span>
                <span
                  className={`relative z-10 font-mono text-[12px] leading-none shrink-0 transition-colors duration-100 ${
                    isActive ? 'text-text-primary' : 'text-text-muted'
                  }`}
                >
                  {item.count}
                </span>
              </motion.button>
            );
          })}
        </nav>

        {/* TOOLS */}
        <nav aria-label="Tools" className="flex flex-col gap-[3px]">
          <div className="px-[10px] pt-0.5 pb-1 text-[11px] leading-[14px] font-medium uppercase tracking-[0.06em] text-text-muted">
            TOOLS
          </div>
          {toolItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={reducedMotion ? undefined : { scale: 0.975 }}
                transition={tapSpring}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  triggerIcon(item.id);
                  onSelectView(item.id);
                }}
                className={navItemClass(isActive)}
              >
                {isActive && (
                  <motion.span
                    layoutId="sidebar-nav-pill"
                    aria-hidden="true"
                    initial={reducedMotion ? false : { opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={pillTransition}
                    className="absolute inset-0 rounded-md bg-bg-popover border border-border-hover pointer-events-none"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                  <SidebarAnimatedIcon kind={item.id} trigger={iconPulses[item.id] ?? 0}>
                    <Icon
                      size={14}
                      strokeWidth={1.75}
                      className={isActive ? 'text-text-primary shrink-0' : 'text-text-muted shrink-0'}
                    />
                  </SidebarAnimatedIcon>
                  <span className="truncate">{item.label}</span>
                </span>
                {item.count !== undefined ? (
                  <span
                    className={`relative z-10 font-mono text-[12px] leading-none shrink-0 transition-colors duration-100 ${
                      isActive ? 'text-text-primary' : 'text-text-muted'
                    }`}
                  >
                    {item.count}
                  </span>
                ) : item.id === 'scheduler' && showSchedulerDot ? (
                  <span
                    aria-label="Scheduler active"
                    title="Scheduler active"
                    className="relative z-10 w-2 h-2 rounded-full bg-status-success shrink-0"
                  />
                ) : null}
              </motion.button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Group: Storage + Settings */}
      <div className="flex flex-col gap-[14px] shrink-0">
        {partitions.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="h-[26px] pl-[10px] pr-1 flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-text-muted">
                STORAGE
              </span>
              <motion.button
                type="button"
                whileTap={reducedMotion ? undefined : { scale: 0.92 }}
                transition={tapSpring}
                onClick={() => {
                  triggerIcon('folder');
                  if (onOpenDownloadsFolder) {
                    onOpenDownloadsFolder();
                  } else if (partitions[0]) {
                    handleOpenDrive(partitions[0].letter);
                  }
                }}
                title="Open Downloads Folder"
                aria-label="Open Downloads Folder"
                className="w-[26px] h-[26px] rounded-sm flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-bg-popover transition-colors"
              >
                <SidebarAnimatedIcon kind="folder" trigger={iconPulses.folder ?? 0}>
                  <FolderOpen size={13} strokeWidth={1.6} aria-hidden="true" />
                </SidebarAnimatedIcon>
              </motion.button>
            </div>

            <div className="flex flex-col gap-2 max-h-[220px] overflow-y-auto custom-scrollbar">
              {partitions.map((drive) => {
                const pct = Math.min(100, Math.max(0, Math.round(drive.usage_percentage)));
                const isWarning = pct >= 85;
                // Rust `disk.rs` already returns `"OS (C:)"` and `"29 GB free"` — render verbatim (`ENG-02`)
                const label = drive.name?.trim() || `Local Disk (${drive.letter})`;
                const freeText = drive.free_display?.trim() || '0 GB free';
                const driveKey = `drive-${drive.letter}`;

                return (
                  <motion.button
                    key={drive.letter}
                    type="button"
                    whileTap={reducedMotion ? undefined : { scale: 0.985 }}
                    transition={tapSpring}
                    onClick={() => {
                      triggerIcon(driveKey);
                      handleOpenDrive(drive.letter);
                    }}
                    title={`Open ${label}`}
                    className="rheow-card w-full px-[9px] py-[10px] flex flex-col gap-[7px] text-left hover:border-border-hover transition-colors shrink-0"
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="flex items-center gap-[7px] min-w-0">
                        <span
                          aria-hidden="true"
                          className={`w-[22px] h-[22px] rounded-sm border flex items-center justify-center shrink-0 ${
                            isWarning
                              ? 'bg-surface-warning-badge border-status-warning/60 text-status-warning'
                              : 'bg-badge-blue-bg border-accent-primary/60 text-accent-primary'
                          }`}
                        >
                          <SidebarAnimatedIcon kind="drive" trigger={iconPulses[driveKey] ?? 0}>
                            <HardDrive size={12} strokeWidth={1.8} />
                          </SidebarAnimatedIcon>
                        </span>
                        <span className="text-[12px] font-medium text-text-primary truncate">
                          {label}
                        </span>
                      </span>
                      <span
                        className={`font-mono text-[12px] leading-none shrink-0 ${
                          isWarning ? 'text-status-warning' : 'text-accent-primary'
                        }`}
                      >
                        {pct}%
                      </span>
                    </div>

                    <div className="w-full h-1 rounded-full bg-track overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isWarning ? 'bg-status-warning' : 'bg-accent-primary'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-1 w-full h-[14px] font-mono text-[12px] leading-[14px]">
                      <span className={isWarning ? 'text-status-warning' : 'text-text-secondary'}>
                        {freeText}
                      </span>
                      <span className="text-text-muted truncate">
                        {formatUsedCompact(drive.used_bytes)} / {formatTotalGb(drive.total_bytes)}
                      </span>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>
        )}

        <motion.button
          type="button"
          whileTap={reducedMotion ? undefined : { scale: 0.975 }}
          transition={tapSpring}
          aria-current={activeView === 'settings' ? 'page' : undefined}
          onClick={() => {
            triggerIcon('settings');
            onSelectView('settings');
          }}
          className={navItemClass(activeView === 'settings')}
        >
          <AnimatePresence initial={false}>
            {activeView === 'settings' && (
              <motion.span
                key="sidebar-settings-pill"
                aria-hidden="true"
                initial={reducedMotion ? false : { opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                transition={pillTransition}
                className="absolute inset-0 rounded-md bg-bg-popover border border-border-hover pointer-events-none"
              />
            )}
          </AnimatePresence>
          <span className="relative z-10 flex items-center gap-2.5 min-w-0">
            <SidebarAnimatedIcon kind="settings" trigger={iconPulses.settings ?? 0}>
              <Settings
                size={14}
                strokeWidth={1.75}
                aria-hidden="true"
                className={
                  activeView === 'settings' ? 'text-text-primary shrink-0' : 'text-text-muted shrink-0'
                }
              />
            </SidebarAnimatedIcon>
            <span className="truncate">Settings</span>
          </span>
        </motion.button>
      </div>
    </motion.aside>
    </LayoutGroup>
  );
};
