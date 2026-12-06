import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { springSnappy, POPOVER_VARIANTS } from '../utils/motion';

interface TimePickerProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  id?: string;
  label?: string;
  presets?: string[];
  align?: 'left' | 'right';
  onOpenChange?: (open: boolean) => void;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i.toString().padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, i) => (i * 5).toString().padStart(2, '0'));

/**
 * Compact Mintify Bites TimePicker matching FigCraft `03D` (`46699`):
 * - Trigger displays clean 18px JetBrains Mono (`02:00` / `06:00`).
 * - Notifies parent via `onOpenChange` so the enclosing time subcard highlights (`bg-[#1F1F24] border-[#3B82F6]`).
 */
export const TimePicker: React.FC<TimePickerProps> = ({
  value,
  onChange,
  disabled = false,
  className = '',
  id,
  label = 'Select Time',
  presets = ['00:00', '02:00', '04:00'],
  onOpenChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const [rawH = '02', rawM = '00'] = (value || '02:00').split(':');
  const currentHour = rawH.padStart(2, '0');
  const currentMin = rawM.padStart(2, '0');

  const updateOpen = (next: boolean) => {
    setIsOpen(next);
    onOpenChange?.(next);
  };

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        updateOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') updateOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
        aria-label={label}
        className={`w-full text-left font-mono text-[18px] font-medium tracking-tight leading-snug transition-colors ${
          disabled
            ? 'text-[#52525B]'
            : isOpen
            ? 'text-white'
            : 'text-[#F4F4F5] hover:text-white'
        }`}
      >
        {currentHour}:{currentMin}
      </button>

      <AnimatePresence>
        {isOpen && !disabled && (
          <motion.div
            variants={POPOVER_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={springSnappy}
            style={{ transformOrigin: 'top center' }}
            className="rheow-anchor-popover rheow-popover-glass absolute -left-[12px] -right-[12px] top-[calc(100%+16px)] min-w-[200px] rounded-[12px] p-3 z-50"
          >
            {/* Header */}
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[12px] font-semibold text-[#F4F4F5]">{label}</span>
              <button
                type="button"
                onClick={() => updateOpen(false)}
                aria-label="Close time picker"
                className="w-5 h-5 rounded-[5px] flex items-center justify-center text-[#8B8B94] hover:text-[#F4F4F5] hover:bg-[#27272D]"
              >
                <X size={12} />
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
                    className={`h-7 rounded-[6px] border font-mono text-[11.5px] transition-colors ${
                      active
                        ? 'bg-[#172554] border-[#3B82F6] text-white font-medium'
                        : 'bg-[#18181B] border-[#34343D] text-[#A1A1AA] hover:text-[#F4F4F5] hover:border-[#52525B]'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>

            {/* Hour / Min Columns */}
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col">
                <span className="text-[11px] font-medium text-[#8B8B94] mb-1.5 px-1">Hour</span>
                <div className="h-[116px] overflow-y-auto custom-scrollbar flex flex-col gap-0.5 pr-1">
                  {HOURS.map((h) => {
                    const active = h === currentHour;
                    return (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setHour(h)}
                        className={`h-7 shrink-0 rounded-[6px] border font-mono text-[12px] transition-colors ${
                          active
                            ? 'bg-[#172554] border-[#3B82F6] text-white font-semibold'
                            : 'border-transparent text-[#A1A1AA] hover:bg-[#27272D] hover:text-[#F4F4F5]'
                        }`}
                      >
                        {h}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col">
                <span className="text-[11px] font-medium text-[#8B8B94] mb-1.5 px-1">Min</span>
                <div className="h-[116px] overflow-y-auto custom-scrollbar flex flex-col gap-0.5 pr-1">
                  {MINUTES.map((m) => {
                    const active = m === currentMin;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setMin(m);
                          updateOpen(false);
                        }}
                        className={`h-7 shrink-0 rounded-[6px] border font-mono text-[12px] transition-colors ${
                          active
                            ? 'bg-[#172554] border-[#3B82F6] text-white font-semibold'
                            : 'border-transparent text-[#A1A1AA] hover:bg-[#27272D] hover:text-[#F4F4F5]'
                        }`}
                      >
                        {m}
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
