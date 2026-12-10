import { useState, useRef, useEffect, useLayoutEffect, useId, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, Check } from 'lucide-react';
import { POPOVER_VARIANTS, resolveMotionTransition, springSnappy } from '../../utils/motion';

export interface SelectOption<T extends string | number = string> {
  value: T;
  label: string;
}

export interface SelectProps<T extends string | number = string> {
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
 * Custom Mintify Bites Select matching FigCraft (`02A`, `04A`, `05A`, `06B`):
 * - `bg-bg-canvas border-border-input rounded-md` trigger with centered label & `12px` chevron
 * - `.rheow-popover-glass` dropdown with `h-[30px]` rows (eliminates Windows native `<select>`)
 * - Full keyboard navigation (ArrowUp/Down/Home/End/Enter/Space/Escape) & ARIA combobox semantics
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
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [menuPos, setMenuPos] = useState<{
    left: number;
    top: number;
    minWidth: number;
    placement: 'bottom' | 'top';
  }>({
    left: 0,
    top: 0,
    minWidth: 0,
    placement: 'bottom',
  });
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const selectedIndex = options.findIndex((o) => o.value === value);
  const current = options[selectedIndex] ?? options[0];

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const estimatedHeight = Math.min(220, options.length * 32 + 12);
    const measuredRect = listboxRef.current?.getBoundingClientRect();
    const menuHeight = measuredRect && measuredRect.height > 0 ? measuredRect.height : estimatedHeight;
    const menuWidth = measuredRect && measuredRect.width > 0 ? measuredRect.width : rect.width;

    const fitsBelow = rect.bottom + 6 + menuHeight <= window.innerHeight - 8;
    const fitsAbove = rect.top - 6 - menuHeight >= 8;
    const placement: 'bottom' | 'top' = !fitsBelow && fitsAbove ? 'top' : 'bottom';

    const top =
      placement === 'top'
        ? Math.max(8, rect.top - 6 - menuHeight)
        : Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - menuHeight - 8));

    const rawLeft = align === 'right' ? rect.right - menuWidth : rect.left;
    const left = Math.max(8, Math.min(rawLeft, window.innerWidth - menuWidth - 8));

    setMenuPos({
      left,
      top,
      minWidth: rect.width,
      placement,
    });
  }, [align, options.length]);

  const openMenu = () => {
    setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0);
    if (typeof document !== 'undefined') {
      const dialogHost = triggerRef.current?.closest('dialog') as HTMLElement | null;
      setPortalTarget(dialogHost ?? document.body);
    }
    setOpen(true);
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const rafId = window.requestAnimationFrame(() => updatePosition());
    return () => window.cancelAnimationFrame(rafId);
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        (!listboxRef.current || !listboxRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onViewportChange = () => updatePosition();
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open, updatePosition]);

  const commitIndex = (idx: number) => {
    const opt = options[idx];
    if (!opt) return;
    onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || options.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        openMenu();
      } else {
        setHighlightedIndex((prev) => (prev + 1) % options.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        openMenu();
      } else {
        setHighlightedIndex((prev) => (prev - 1 + options.length) % options.length);
      }
    } else if (e.key === 'Home' && open) {
      e.preventDefault();
      setHighlightedIndex(0);
    } else if (e.key === 'End' && open) {
      e.preventDefault();
      setHighlightedIndex(options.length - 1);
    } else if ((e.key === 'Enter' || e.key === ' ') && open) {
      e.preventDefault();
      if (highlightedIndex >= 0) commitIndex(highlightedIndex);
    }
  };

  const activeOptionId =
    open && highlightedIndex >= 0 ? `${listboxId}-opt-${highlightedIndex}` : undefined;

  return (
    <div ref={rootRef} className="relative inline-flex shrink-0">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={activeOptionId}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          if (open) setOpen(false);
          else openMenu();
        }}
        onKeyDown={handleTriggerKeyDown}
        className={`pl-3 pr-2.5 rounded-md bg-bg-canvas border ${
          open ? 'border-accent-primary' : 'border-border-input hover:border-text-secondary'
        } text-[12px] font-normal text-text-primary flex items-center justify-between gap-2.5 transition-colors whitespace-nowrap select-none disabled:opacity-45 ${className}`}
      >
        <span className="truncate">{current?.label ?? String(value)}</span>
        <ChevronDown
          size={12}
          strokeWidth={1.8}
          aria-hidden="true"
          className={`text-text-muted shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && !disabled && (
              <motion.div
                ref={listboxRef}
                id={listboxId}
                role="listbox"
                aria-label={ariaLabel}
                variants={POPOVER_VARIANTS}
                initial="initial"
                animate="animate"
                exit="exit"
                transition={resolveMotionTransition(springSnappy)}
                style={{
                  position: 'fixed',
                  left: menuPos.left,
                  top: menuPos.top,
                  minWidth: menuPos.minWidth,
                  transformOrigin: `${menuPos.placement === 'top' ? 'bottom' : 'top'} ${
                    align === 'right' ? 'right' : 'left'
                  }`,
                }}
                className="rheow-popover-glass w-max max-w-[calc(100vw-16px)] max-h-[220px] overflow-y-auto custom-scrollbar rounded-popover p-[5px] flex flex-col gap-[2px] z-[60]"
              >
                {options.map((opt, idx) => {
                  const selected = opt.value === value;
                  const highlighted = idx === highlightedIndex;
                  return (
                    <button
                      key={String(opt.value)}
                      id={`${listboxId}-opt-${idx}`}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => commitIndex(idx)}
                      className={`w-full h-[30px] px-2.5 rounded-sm text-[12px] flex items-center justify-between gap-4 transition-colors text-left whitespace-nowrap select-none ${
                        selected || highlighted
                          ? 'bg-bg-hover text-text-primary font-medium'
                          : 'text-text-primary font-normal hover:bg-bg-hover/70'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {selected && (
                        <Check size={12} strokeWidth={2.2} className="text-accent-text shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          portalTarget ?? document.body
        )}
    </div>
  );
}
