import React, { useState, useRef, useEffect, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Clock, ChevronDown, Check } from 'lucide-react';
import { APPLE_SNAPPY, POPOVER_VARIANTS } from '../utils/motion';

interface TimePickerProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  id?: string;
  align?: 'left' | 'right';
}

const PRESET_TIMES = [
  { label: '00:00', hint: 'Midnight' },
  { label: '02:00', hint: 'Night' },
  { label: '04:00', hint: 'Dawn' },
  { label: '06:00', hint: 'Morning' },
  { label: '12:00', hint: 'Noon' },
  { label: '18:00', hint: 'Evening' },
  { label: '23:00', hint: 'Late' },
];

const HOURS = Array.from({ length: 24 }, (_, i) => i.toString().padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => i.toString().padStart(2, '0'));

export const TimePicker: React.FC<TimePickerProps> = ({
  value,
  onChange,
  disabled = false,
  className = '',
  id,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const hourInputRef = useRef<HTMLInputElement>(null);
  const minuteInputRef = useRef<HTMLInputElement>(null);
  const hourListRef = useRef<HTMLDivElement>(null);
  const minuteListRef = useRef<HTMLDivElement>(null);
  const activeAnimations = useRef<{ hour?: number; minute?: number }>({});

  const [rawH = '00', rawM = '00'] = (value || '00:00').split(':');
  const hNum = Math.min(23, Math.max(0, parseInt(rawH, 10) || 0));
  const mNum = Math.min(59, Math.max(0, parseInt(rawM, 10) || 0));
  const currentHour = hNum.toString().padStart(2, '0');
  const currentMinute = mNum.toString().padStart(2, '0');

  const [hourInput, setHourInput] = useState(currentHour);
  const [minuteInput, setMinuteInput] = useState(currentMinute);

  useEffect(() => {
    setHourInput(currentHour);
    setMinuteInput(currentMinute);
  }, [currentHour, currentMinute]);

  useEffect(() => {
    return () => {
      if (activeAnimations.current.hour) cancelAnimationFrame(activeAnimations.current.hour);
      if (activeAnimations.current.minute) cancelAnimationFrame(activeAnimations.current.minute);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const getTargetScroll = (container: HTMLElement, targetIndex: number): number => {
    const itemHeight = 28;
    const containerHeight = container.clientHeight || 144;
    const itemTop = targetIndex * itemHeight;
    const target = itemTop - containerHeight / 2 + itemHeight / 2;
    const maxScroll = Math.max(0, container.scrollHeight - containerHeight);
    return Math.max(0, Math.min(maxScroll, target));
  };

  const smoothScroll = useCallback(
    (container: HTMLElement, startY: number, targetY: number, duration = 320) => {
      const animKey = container === hourListRef.current ? 'hour' : 'minute';
      if (activeAnimations.current[animKey]) {
        cancelAnimationFrame(activeAnimations.current[animKey]!);
      }
      container.scrollTop = startY;
      if (Math.abs(targetY - startY) < 1) {
        container.scrollTop = targetY;
        return;
      }

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (prefersReduced) {
        container.scrollTop = targetY;
        return;
      }

      const startTime = performance.now();
      const easeOut = (t: number) => 1 - Math.pow(1 - t, 3.5);
      const step = (now: number) => {
        const progress = Math.min((now - startTime) / duration, 1);
        container.scrollTop = startY + (targetY - startY) * easeOut(progress);
        if (progress < 1) {
          activeAnimations.current[animKey] = requestAnimationFrame(step);
        } else {
          container.scrollTop = targetY;
          delete activeAnimations.current[animKey];
        }
      };
      activeAnimations.current[animKey] = requestAnimationFrame(step);
    },
    []
  );

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      if (hourListRef.current) {
        const targetY = getTargetScroll(hourListRef.current, hNum);
        smoothScroll(hourListRef.current, Math.max(0, targetY - 100), targetY, 360);
      }
      if (minuteListRef.current) {
        const targetY = getTargetScroll(minuteListRef.current, mNum);
        smoothScroll(minuteListRef.current, Math.max(0, targetY - 100), targetY, 380);
      }
    }, 30);
    return () => clearTimeout(timer);
  }, [isOpen, hNum, mNum, smoothScroll]);

  const updateTime = (newH: string, newM: string) => {
    onChange(`${newH.padStart(2, '0')}:${newM.padStart(2, '0')}`);
  };

  const handleSelectHour = (h: string) => {
    updateTime(h, currentMinute);
    if (hourListRef.current) {
      const targetY = getTargetScroll(hourListRef.current, parseInt(h, 10) || 0);
      smoothScroll(hourListRef.current, hourListRef.current.scrollTop, targetY, 240);
    }
  };

  const handleSelectMinute = (m: string) => {
    updateTime(currentHour, m);
    if (minuteListRef.current) {
      const targetY = getTargetScroll(minuteListRef.current, parseInt(m, 10) || 0);
      smoothScroll(minuteListRef.current, minuteListRef.current.scrollTop, targetY, 240);
    }
  };

  const handleHourChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 2);
    setHourInput(val);
    if (val.length === 1 && parseInt(val, 10) >= 3) {
      const f = `0${val}`;
      setHourInput(f);
      updateTime(f, currentMinute);
      minuteInputRef.current?.focus();
      minuteInputRef.current?.select();
    } else if (val.length === 2) {
      const num = Math.min(23, Math.max(0, parseInt(val, 10) || 0));
      const f = num.toString().padStart(2, '0');
      setHourInput(f);
      updateTime(f, currentMinute);
      minuteInputRef.current?.focus();
      minuteInputRef.current?.select();
    }
  };

  const handleMinuteChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 2);
    setMinuteInput(val);
    if (val.length === 1 && parseInt(val, 10) >= 6) {
      const f = `0${val}`;
      setMinuteInput(f);
      updateTime(currentHour, f);
    } else if (val.length === 2) {
      const num = Math.min(59, Math.max(0, parseInt(val, 10) || 0));
      const f = num.toString().padStart(2, '0');
      setMinuteInput(f);
      updateTime(currentHour, f);
    }
  };

  return (
    <div ref={containerRef} className={`relative w-full ${className}`} id={id}>
      {/* Trigger matching parent card width */}
      <div
        onClick={(e) => {
          if (disabled) return;
          if (e.target === hourInputRef.current || e.target === minuteInputRef.current) return;
          setIsOpen((prev) => !prev);
        }}
        className={`w-full h-9 bg-[#141416] border rounded-lg px-2.5 flex items-center justify-between text-sm transition-all cursor-pointer ${
          disabled
            ? 'border-[#27272A] opacity-45 cursor-not-allowed'
            : isOpen
            ? 'border-[#2563EB] ring-2 ring-[#2563EB]/25'
            : 'border-[#3F3F46] hover:border-[#52525B]'
        }`}
      >
        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          <Clock className={`w-3.5 h-3.5 shrink-0 ${isOpen ? 'text-[#60A5FA]' : 'text-[#71717A]'}`} />
          <div className="flex items-center font-mono font-semibold text-xs sm:text-sm text-[#F4F4F5] tabular-nums">
            <input
              ref={hourInputRef}
              type="text"
              inputMode="numeric"
              value={hourInput}
              disabled={disabled}
              onChange={handleHourChange}
              onBlur={() => {
                const num = Math.min(23, Math.max(0, parseInt(hourInput, 10) || 0));
                const f = num.toString().padStart(2, '0');
                setHourInput(f);
                updateTime(f, currentMinute);
              }}
              onClick={(e) => {
                e.stopPropagation();
                hourInputRef.current?.select();
              }}
              aria-label="Hour"
              className="w-7 text-center bg-transparent outline-none focus:bg-[#1F1F24] rounded disabled:cursor-not-allowed select-text"
            />
            <span className="text-[#71717A] font-bold select-none px-0.5">:</span>
            <input
              ref={minuteInputRef}
              type="text"
              inputMode="numeric"
              value={minuteInput}
              disabled={disabled}
              onChange={handleMinuteChange}
              onBlur={() => {
                const num = Math.min(59, Math.max(0, parseInt(minuteInput, 10) || 0));
                const f = num.toString().padStart(2, '0');
                setMinuteInput(f);
                updateTime(currentHour, f);
              }}
              onClick={(e) => {
                e.stopPropagation();
                minuteInputRef.current?.select();
              }}
              aria-label="Minute"
              className="w-7 text-center bg-transparent outline-none focus:bg-[#1F1F24] rounded disabled:cursor-not-allowed select-text"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={(e) => {
            e.stopPropagation();
            if (!disabled) setIsOpen((prev) => !prev);
          }}
          aria-expanded={isOpen}
          aria-label="Pick time"
          className={`p-1 rounded text-[#A1A1AA] hover:text-[#F4F4F5] transition-transform cursor-pointer ${
            isOpen ? 'rotate-180 text-[#60A5FA]' : ''
          }`}
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Exact trigger-width Popover (Comment #8) */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            variants={POPOVER_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={APPLE_SNAPPY}
            className="absolute top-[calc(100%+6px)] left-0 right-0 w-full z-50 bg-[#18181B] border border-[#3F3F46] rounded-xl shadow-[0_18px_40px_rgba(0,0,0,0.65)] p-2.5 text-[#F4F4F5]"
          >
            <div className="flex flex-wrap gap-1 mb-2">
              {PRESET_TIMES.map((preset) => {
                const isSelected = `${currentHour}:${currentMinute}` === preset.label;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      onChange(preset.label);
                      setIsOpen(false);
                    }}
                    title={preset.hint}
                    className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded-md font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#2563EB] text-white font-semibold'
                        : 'bg-[#1F1F24] hover:bg-[#27272D] text-[#A1A1AA] hover:text-[#F4F4F5]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="h-[1px] bg-[#27272A] my-2" />

            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="text-[10px] font-semibold text-[#71717A] uppercase text-center py-1 bg-[#141416] rounded-md mb-1 border border-[#27272A]">
                  Hour
                </div>
                <div ref={hourListRef} className="h-32 overflow-y-auto space-y-0.5 rheow-scrollbar">
                  {HOURS.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => handleSelectHour(h)}
                      className={`w-full py-1 text-center text-xs font-mono tabular-nums rounded-md transition-colors cursor-pointer ${
                        h === currentHour
                          ? 'bg-[#2563EB] text-white font-semibold'
                          : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24]'
                      }`}
                    >
                      {h}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-semibold text-[#71717A] uppercase text-center py-1 bg-[#141416] rounded-md mb-1 border border-[#27272A]">
                  Minute
                </div>
                <div ref={minuteListRef} className="h-32 overflow-y-auto space-y-0.5 rheow-scrollbar">
                  {MINUTES.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleSelectMinute(m)}
                      className={`w-full py-1 text-center text-xs font-mono tabular-nums rounded-md transition-colors cursor-pointer ${
                        m === currentMinute
                          ? 'bg-[#2563EB] text-white font-semibold'
                          : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="h-[1px] bg-[#27272A] my-2" />

            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono tabular-nums text-[#A1A1AA]">
                {currentHour}:{currentMinute}
              </span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-2.5 py-1 text-[11px] font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-md cursor-pointer flex items-center gap-1"
              >
                <Check className="w-3 h-3" />
                <span>Done</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default TimePicker;
