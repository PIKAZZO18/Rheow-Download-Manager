import React from 'react';
import { Play, Pause, ListOrdered } from 'lucide-react';
import type { QueueRecord } from '../types/settings';
import { StatusBadge } from './ui/StatusBadge';
import { Select } from './ui/Select';

interface QueueControlBarProps {
  queue: QueueRecord;
  waitingCount: number;
  activeCount: number;
  onStartQueue: (queueId: string) => void;
  onPauseQueue: (queueId: string) => void;
  onUpdateQueue: (
    queueId: string,
    patch: { maxConcurrent?: number; downloadOrder?: 'fifo' | 'smallest' }
  ) => void;
  onAddDownloadClick?: () => void;
}

/**
 * `QueueControlBar` matching FigCraft `02A`/`02B`/`02C` (`R02_MultiQueue_Switcher.png`):
 * 56px elevated card (`#18181B`, `#34343D` border, `r=12px`), live status badge + mono stats left,
 * `Concurrency [N files v]` + `[Start Queue / Pause Queue]` right.
 */
export const QueueControlBar: React.FC<QueueControlBarProps> = ({
  queue,
  waitingCount,
  activeCount,
  onStartQueue,
  onPauseQueue,
  onUpdateQueue,
}) => {
  return (
    <div className="rheow-card-elevated min-h-[56px] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0 select-none">
      {/* Left: Status Badge & Waiting/Active Counters */}
      <div className="flex items-center gap-3.5 min-w-0">
        <StatusBadge
          status={queue.isRunning ? 'active' : 'idle'}
          label={queue.isRunning ? 'Queue Running' : 'Queue Idle'}
          showDot
        />
        <div className="flex items-center gap-2 font-mono text-[12px] text-[#A1A1AA] truncate">
          <ListOrdered size={13} className="text-[#8B8B94] shrink-0" />
          <span>{waitingCount} waiting</span>
          <span className="text-[#52525B]">·</span>
          <span className={activeCount > 0 ? 'text-[#F4F4F5]' : 'text-[#8B8B94]'}>
            {activeCount} active
          </span>
        </div>
      </div>

      {/* Right: Concurrency Select + Start/Pause Queue Button */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#8B8B94]">
          <span>Concurrency</span>
          <Select
            ariaLabel="Queue concurrency"
            value={queue.maxConcurrent}
            onChange={(n) => onUpdateQueue(queue.id, { maxConcurrent: n })}
            options={[1, 2, 3, 4, 5, 6, 8, 10].map((n) => ({
              value: n,
              label: `${n} ${n === 1 ? 'file' : 'files'}`,
            }))}
            className="h-[30px] min-w-[96px]"
            align="right"
          />
        </div>

        {queue.isRunning ? (
          <button
            type="button"
            onClick={() => onPauseQueue(queue.id)}
            className="rheow-btn-secondary h-[30px] px-3 text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <Pause size={12} strokeWidth={2} />
            <span>Pause Queue</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onStartQueue(queue.id)}
            disabled={waitingCount === 0 && activeCount === 0}
            className="rheow-btn-primary h-[30px] px-3 text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap disabled:opacity-45"
          >
            <Play size={12} strokeWidth={2} />
            <span>Start Queue</span>
          </button>
        )}
      </div>
    </div>
  );
};
