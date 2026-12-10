import React from 'react';
import { ListOrdered, Pause, Play, Plus } from 'lucide-react';
import type { QueueDownloadOrder, QueueRecord } from '../types/settings';
import { Button } from './ui/Button';
import { Select } from './ui/Select';
import { StatusBadge } from './ui/StatusBadge';

export interface QueueControlBarProps {
  queue: QueueRecord;
  waitingCount: number;
  activeCount: number;
  itemCount?: number;
  onStartQueue: (queueId: string) => void;
  onPauseQueue: (queueId: string) => void;
  onUpdateQueue: (
    queueId: string,
    patch: { maxConcurrent?: number; downloadOrder?: QueueDownloadOrder }
  ) => void;
  onAddDownloadClick?: () => void;
}

const CONCURRENCY_OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10].map((n) => ({
  value: n,
  label: `${n} ${n === 1 ? 'file' : 'files'}`,
}));

/**
 * `QueueControlBar` matching FigCraft `02A` / `02B` / `02C`:
 * - 56px elevated card (`rheow-card-elevated`, `r=12px`), `StatusBadge` (no dot) + mono stats left
 * - `Concurrency` `Select` + `Pause Queue` / `Start Queue` `Button` right
 */
export const QueueControlBar: React.FC<QueueControlBarProps> = ({
  queue,
  waitingCount,
  activeCount,
  itemCount,
  onStartQueue,
  onPauseQueue,
  onUpdateQueue,
  onAddDownloadClick,
}) => {
  const isEmpty = waitingCount === 0 && activeCount === 0;
  const hasAnyItems = (itemCount ?? waitingCount + activeCount) > 0;

  return (
    <div className="rheow-card-elevated min-h-[56px] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0 select-none">
      {/* Left: Status Badge & Waiting/Active Counters */}
      <div className="flex items-center gap-3.5 min-w-0">
        <StatusBadge
          status={queue.isRunning ? 'running' : 'idle'}
          label={queue.isRunning ? 'Queue Running' : 'Queue Idle'}
        />
        <div className="flex items-center gap-2 font-mono text-[12px] text-text-secondary truncate">
          <ListOrdered size={13} strokeWidth={1.75} className="text-text-muted shrink-0" aria-hidden="true" />
          <span>{waitingCount} waiting</span>
          <span className="text-border-control" aria-hidden="true">·</span>
          <span className={activeCount > 0 ? 'text-text-primary' : 'text-text-muted'}>
            {activeCount} active
          </span>
        </div>
      </div>

      {/* Right: Concurrency Select + Start/Pause Queue Button */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="flex items-center gap-2 text-[12px] font-medium text-text-muted">
          <span>Concurrency</span>
          <Select
            ariaLabel="Queue concurrency"
            value={queue.maxConcurrent}
            onChange={(n) => onUpdateQueue(queue.id, { maxConcurrent: n })}
            options={CONCURRENCY_OPTIONS}
            className="h-[30px] min-w-[92px]"
            align="right"
          />
        </div>

        {onAddDownloadClick && hasAnyItems && (
          <Button
            variant="ghost"
            size="md"
            onClick={onAddDownloadClick}
            leftIcon={<Plus size={12} strokeWidth={2} aria-hidden="true" />}
            className="h-[30px] px-2.5"
          >
            Add
          </Button>
        )}

        {queue.isRunning ? (
          <Button
            variant="secondary"
            size="md"
            onClick={() => onPauseQueue(queue.id)}
            leftIcon={<Pause size={12} strokeWidth={2} aria-hidden="true" />}
            className="h-[30px] px-3"
          >
            Pause Queue
          </Button>
        ) : (
          <Button
            variant={isEmpty ? 'ghost' : 'primary'}
            size="md"
            disabled={isEmpty}
            onClick={() => onStartQueue(queue.id)}
            leftIcon={<Play size={12} strokeWidth={2} aria-hidden="true" />}
            className="h-[30px] px-3"
          >
            Start Queue
          </Button>
        )}
      </div>
    </div>
  );
};
