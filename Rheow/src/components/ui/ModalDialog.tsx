import React, { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { APPLE_SPRING, MODAL_PANEL_VARIANTS } from '../../utils/motion';

interface ModalDialogProps {
  isOpen: boolean;
  onClose: () => void;
  titleId: string;
  closeOnBackdrop?: boolean;
  closeOnEsc?: boolean;
  maxWidthClass?: string;
  panelClassName?: string;
  children: React.ReactNode;
}

/**
 * Accessible native `<dialog>` modal shell using top-layer `showModal()`,
 * keyboard `Esc` handling via `cancel`, and drag-safe outside-pointer dismissal.
 */
export const ModalDialog: React.FC<ModalDialogProps> = ({
  isOpen,
  onClose,
  titleId,
  closeOnBackdrop = true,
  closeOnEsc = true,
  maxWidthClass = 'max-w-[480px]',
  panelClassName = '',
  children,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Ignore if already open in edge cases
        }
      }
    } else if (dialog.open) {
      dialog.returnValue = '';
      dialog.close();
    }

    return () => {
      if (dialog.open) {
        dialog.returnValue = '';
        dialog.close();
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const isOutsidePanel = (e: React.PointerEvent<HTMLDialogElement>): boolean => {
    const panel = panelRef.current;
    if (!panel) return false;
    const r = panel.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="rheow-dialog w-full select-none"
      onCancel={(e) => {
        e.preventDefault();
        if (closeOnEsc) {
          onClose();
        }
      }}
      onPointerDown={(e) => {
        pressedOutsideRef.current = closeOnBackdrop && isOutsidePanel(e);
      }}
      onPointerUp={(e) => {
        if (closeOnBackdrop && pressedOutsideRef.current && isOutsidePanel(e)) {
          onClose();
        }
        pressedOutsideRef.current = false;
      }}
    >
      <motion.div
        ref={panelRef}
        variants={MODAL_PANEL_VARIANTS}
        initial="initial"
        animate="animate"
        transition={APPLE_SPRING}
        className={`relative mx-auto w-full ${maxWidthClass} bg-[#141416] border border-[#27272A] text-[#F4F4F5] rounded-[18px] shadow-[0_24px_60px_-15px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden ${panelClassName}`}
      >
        {children}
      </motion.div>
    </dialog>
  );
};
