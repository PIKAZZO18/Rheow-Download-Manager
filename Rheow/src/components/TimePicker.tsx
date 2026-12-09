import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { POPOVER_VARIANTS, resolveMotionTransition, springSnappy } from '../utils/motion';

export interface TimePickerProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  id?: string;
  label?: string;
  presets?: string[];
  align?: 'left' | 'right';
  /** Optional initial open state for deterministic `03D` TimePicker verification. */
  initialOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i.toString().padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, i) => (i * 5).toString().padStart(2, '0'));

const HOUR_WHEEL_ITEMS: Array<{ key: string; value: string; canonical: boolean }> = [
  { key: 'wrap-top-23', value: HOURS[HOURS.length - 1], canonical: false },
  ...HOURS.map((h) => ({ key: h, value: h, canonical: true })),
  { key: 'wrap-bot-00', value: HOURS[0], canonical: false },
];

const MINUTE_WHEEL_ITEMS: Array<{ key: string; value: string; canonical: boolean }> = [
  { key: 'wrap-top-55', value: MINUTES[MINUTES.length - 1], canonical: false },
  ...MINUTES.map((m) => ({ key: m, value: m, canonical: true })),
  { key: 'wrap-bot-00', value: MINUTES[0], canonical: false },
];

/**
 * Compact Mintify Bites TimePicker matching FigCraft `03D` (`46556`):
 * - Trigger displays 18px JetBrains Mono (`02:00` / `06:00`).
 * - Glass popover (`rheow-popover-glass r=12px p-3`) with 3 presets + Hour/Min scroll columns.
 * - Notifies parent via `onOpenChange` so the enclosing time subcard highlights (`border-accent-primary`).
 */
export const TimePicker: React.FC<TimePickerProps> = ({
  value,
  onChange,
  disabled = false,
  className = '',
  id,
  label = 'Select Time',
  presets = ['00:00', '02:00', '04:00'],
  initialOpen = false,
  onOpenChange,
}) => {
  const [isOpen, setIsOpen] = useState(initialOpen);
  const containerRef = useRef<HTMLDivElement>(null);
  const hourListRef = useRef<HTMLDivElement>(null);
  const minListRef = useRef<HTMLDivElement>(null);
  const activeHourRef = useRef<HTMLButtonElement>(null);
  const activeMinRef = useRef<HTMLButtonElement>(null);
  const onOpenChangeRef = useRef(onOpenChange);

  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  }, [onOpenChange]);

  const [rawH = '02', rawM = '00'] = (value || '02:00').split(':');
  const currentHour = rawH.padStart(2, '0');
  const currentMin = rawM.padStart(2, '0');

  const updateOpen = (next: boolean) => {
    setIsOpen(next);
    onOpenChangeRef.current?.(next);
  };

  useEffect(() => {
    if (!isOpen) return;

    const centerInList = (list: HTMLDivElement | null, activeEl: HTMLButtonElement | null) => {
      if (!list || !activeEl) return;
      list.scrollTop = Math.max(
        0,
        activeEl.offsetTop - (list.clientHeight - activeEl.offsetHeight) / 2
      );
    };
    centerInList(hourListRef.current, activeHourRef.current);
    centerInList(minListRef.current, activeMinRef.current);

    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        onOpenChangeRef.current?.(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
        onOpenChangeRef.current?.(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const setHour = (h: string) => onChange(`${h}:${currentMin}`);
  const setMin = (m: string) => onChange(`${currentHour}:${m}`);

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && updateOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={label}
        className={`w-full text-left font-mono text-[18px] font-medium tracking-tight leading-snug transition-colors ${
          disabled
            ? 'text-border-control'
            : isOpen
              ? 'text-white'
              : 'text-text-primary hover:text-white'
        }`}
      >
        {currentHour}:{currentMin}
      </button>

      <AnimatePresence>
        {isOpen && !disabled && (
          <motion.div
            role="dialog"
            aria-label={label}
            variants={POPOVER_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={resolveMotionTransition(springSnappy)}
            style={{ transformOrigin: 'top center' }}
            className="rheow-anchor-popover rheow-popover-glass absolute -left-3 -right-3 top-[calc(100%+16px)] min-w-[200px] rounded-lg p-3 z-50"
          >
            {/* Header */}
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[12px] font-semibold text-text-primary">{label}</span>
              <button
                type="button"
                onClick={() => updateOpen(false)}
                aria-label="Close time picker"
                className="w-5 h-5 rounded-[5px] flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors"
              >
                <X size={12} aria-hidden="true" />
              </button>
            </div>

            {/* 3 Quick Presets */}
            <div className="grid grid-cols-3 gap-1.5 mb-3">
              {presets.map((p) => {
                const active = `${currentHour}:${currentMin}` === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      onChange(p);
                      updateOpen(false);
                    }}
                    className={`h-7 rounded-sm border font-mono text-[11.5px] transition-colors ${
                      active
                        ? 'bg-surface-info-subtle border-accent-primary text-white font-medium'
                        : 'bg-bg-card border-border-hover text-text-secondary hover:text-text-primary hover:border-border-control'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>

            {/* Hour / Min Columns */}
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col rounded-md bg-bg-canvas/70 border border-border-default p-1.5">
                <span className="text-[11px] font-medium text-text-muted mb-1 px-1">Hour</span>
                <div
                  ref={hourListRef}
                  className="relative h-[88px] overflow-y-auto custom-scrollbar flex flex-col gap-0.5 pr-0.5"
                >
                  {HOUR_WHEEL_ITEMS.map((item) => {
                    const active = item.canonical && item.value === currentHour;
                    return (
                      <button
                        key={item.key}
                        ref={active ? activeHourRef : undefined}
                        type="button"
                        onClick={() => setHour(item.value)}
                        className={`h-7 shrink-0 rounded-sm border font-mono text-[12px] transition-colors ${
                          active
                            ? 'bg-surface-info-subtle border-accent-primary text-white font-semibold'
                            : 'border-transparent text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                        }`}
                      >
                        {item.value}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col rounded-md bg-bg-canvas/70 border border-border-default p-1.5">
                <span className="text-[11px] font-medium text-text-muted mb-1 px-1">Min</span>
                <div
                  ref={minListRef}
                  className="relative h-[88px] overflow-y-auto custom-scrollbar flex flex-col gap-0.5 pr-0.5"
                >
                  {MINUTE_WHEEL_ITEMS.map((item) => {
                    const active = item.canonical && item.value === currentMin;
                    return (
                      <button
                        key={item.key}
                        ref={active ? activeMinRef : undefined}
                        type="button"
                        onClick={() => {
                          setMin(item.value);
                          updateOpen(false);
                        }}
                        className={`h-7 shrink-0 rounded-sm border font-mono text-[12px] transition-colors ${
                          active
                            ? 'bg-surface-info-subtle border-accent-primary text-white font-semibold'
                            : 'border-transparent text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                        }`}
                      >
                        {item.value}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
