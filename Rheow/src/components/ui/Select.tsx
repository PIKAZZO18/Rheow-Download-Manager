import { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, Check } from 'lucide-react';
import { springSnappy, POPOVER_VARIANTS } from '../../utils/motion';

export interface SelectOption<T extends string | number = string> {
  value: T;
  label: string;
}

interface SelectProps<T extends string | number = string> {
  value: T;
  options: Array<SelectOption<T>>;
  onChange: (value: T) => void;
  disabled?: boolean;
  ariaLabel?: string;
  id?: string;
  className?: string;
  align?: 'left' | 'right';
}

/**
 * Custom Mintify Bites Select matching FigCraft (`26997`, `29361`, `40213`, `31742`):
 * - `bg-[#141416] border-[#71717A] rounded-[8px]` trigger with centered label & `12px #8B8B94` chevron
 * - `.rheow-popover-glass` dropdown with `h-[30px]` rows (eliminates Windows native `<select>` quirks)
 */
export function Select<T extends string | number = string>({
  value,
  options,
  onChange,
  disabled = false,
  ariaLabel,
  id,
  className = 'h-[30px]',
  align = 'left',
}: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const current = options.find((o) => o.value === value) ?? options[0];

  return (
    <div ref={rootRef} className="relative inline-flex shrink-0">
      <button
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => !disabled && setOpen((v) => !v)}
        className={`pl-3 pr-2.5 rounded-[8px] bg-[#141416] border ${
          open ? 'border-[#3B82F6]' : 'border-[#71717A] hover:border-[#A1A1AA]'
        } text-[12px] font-normal text-[#F4F4F5] flex items-center justify-between gap-2.5 transition-colors whitespace-nowrap disabled:opacity-45 ${className}`}
      >
        <span className="truncate">{current?.label ?? String(value)}</span>
        <ChevronDown
          size={12}
          strokeWidth={1.8}
          className={`text-[#8B8B94] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && !disabled && (
          <motion.div
            role="listbox"
            variants={POPOVER_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={springSnappy}
            style={{ transformOrigin: align === 'right' ? 'top right' : 'top left' }}
            className={`rheow-popover-glass absolute top-[calc(100%+6px)] ${
              align === 'right' ? 'right-0' : 'left-0'
            } min-w-full w-max max-h-[220px] overflow-y-auto custom-scrollbar rounded-[10px] p-[5px] flex flex-col gap-[2px] z-50`}
          >
            {options.map((opt) => {
              const selected = opt.value === value;
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full h-[30px] px-2.5 rounded-[6px] text-[12px] flex items-center justify-between gap-4 transition-colors text-left whitespace-nowrap ${
                    selected
                      ? 'bg-[#27272D] text-[#F4F4F5] font-medium'
                      : 'text-[#F4F4F5] font-normal hover:bg-[#27272D]/70'
                  }`}
                >
                  <span>{opt.label}</span>
                  {selected && <Check size={12} className="text-[#60A5FA] shrink-0" />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
