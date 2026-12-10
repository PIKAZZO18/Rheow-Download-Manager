import React, { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { MODAL_VARIANTS, resolveMotionTransition, springModal } from '../../utils/motion';

export interface ModalDialogProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
  closeOnBackdropClick?: boolean;
  ariaLabel?: string;
  titleId?: string;
}

export type ModalIconTone = 'blue' | 'amber' | 'red' | 'green' | 'neutral';

export interface ModalHeaderProps {
  title: string;
  titleId?: string;
  icon: React.ReactNode;
  iconTone?: ModalIconTone;
  onClose: () => void;
  closeDisabled?: boolean;
  className?: string;
}

export interface ModalFooterProps {
  children: React.ReactNode;
  align?: 'end' | 'between';
  className?: string;
}

const HEADER_ICON_TONES: Record<ModalIconTone, string> = {
  blue: 'bg-surface-info-subtle border-border-default text-accent-text',
  amber: 'bg-surface-warning-subtle border-border-default text-ink-warning-bright',
  red: 'bg-surface-danger-subtle border-border-default text-ink-danger-bright',
  green: 'bg-surface-success-subtle border-border-success-subtle text-ink-success-bright',
  neutral: 'bg-bg-popover border-border-default text-text-secondary',
};

/**
 * Uniform FigCraft Modal Header (`#18181B`, `1px #1E1E22` divider, `28x28 r=7px` icon tile,
 * `14px SemiBold` title, `26x26` close X button). Zero decorative badges or extra subtitles.
 */
export const ModalHeader: React.FC<ModalHeaderProps> = ({
  title,
  titleId,
  icon,
  iconTone = 'blue',
  onClose,
  closeDisabled = false,
  className = '',
}) => (
  <div
    className={`min-h-[53px] px-[18px] py-3 bg-bg-card border-b border-border-divider flex items-center justify-between gap-3 shrink-0 ${className}`}
  >
    <div className="flex items-center gap-2.5 min-w-0">
      <span
        aria-hidden="true"
        className={`w-7 h-7 rounded-chip border flex items-center justify-center shrink-0 ${HEADER_ICON_TONES[iconTone]}`}
      >
        {icon}
      </span>
      <h1
        id={titleId}
        className="text-[14px] font-semibold tracking-[-0.005em] text-text-primary truncate"
      >
        {title}
      </h1>
    </div>
    <button
      type="button"
      onClick={onClose}
      disabled={closeDisabled}
      aria-label="Close"
      className="w-[26px] h-[26px] rounded-sm flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-bg-hover transition-colors shrink-0 disabled:opacity-40"
    >
      <X size={13} strokeWidth={1.8} aria-hidden="true" />
    </button>
  </div>
);

/**
 * Uniform FigCraft Modal Footer (`#18181B`, `1px #1E1E22` top hairline).
 */
export const ModalFooter: React.FC<ModalFooterProps> = ({
  children,
  align = 'end',
  className = '',
}) => (
  <div
    className={`px-[18px] py-3 bg-bg-card border-t border-border-divider flex items-center gap-2 shrink-0 ${
      align === 'between' ? 'justify-between' : 'justify-end'
    } ${className}`}
  >
    {children}
  </div>
);

/**
 * Native <dialog> modal matching Mintify Bites Design System (`bg-[#1F1F24]/96`,
 * `blur(28px)`, `1px solid #52525B`, `r=16px`, specular top rim, `#000000/62%` scrim)
 * and Apple fluid motion with drag-safe backdrop dismissal & reduced-motion settle.
 */
export const ModalDialog: React.FC<ModalDialogProps> = ({
  isOpen,
  onClose,
  children,
  maxWidthClass = 'w-[460px]',
  closeOnBackdropClick = true,
  ariaLabel,
  titleId,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pointerDownOnBackdrop = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
      // Focus dialog container (not the Close X button) so initial open has no unwanted focus ring
      dialog.focus({ preventScroll: true });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      aria-label={ariaLabel}
      aria-labelledby={titleId}
      className="rheow-modal focus:outline-none"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        pointerDownOnBackdrop.current = e.target === dialogRef.current;
      }}
      onClick={(e) => {
        if (closeOnBackdropClick && e.target === dialogRef.current && pointerDownOnBackdrop.current) {
          onClose();
        }
        pointerDownOnBackdrop.current = false;
      }}
    >
      <motion.div
        variants={MODAL_VARIANTS}
        initial="initial"
        animate="animate"
        transition={resolveMotionTransition(springModal)}
        className={`rheow-modal-glass overflow-hidden flex flex-col max-h-[calc(100vh-32px)] text-text-primary ${maxWidthClass} max-w-[calc(100vw-32px)]`}
      >
        {children}
      </motion.div>
    </dialog>
  );
};
