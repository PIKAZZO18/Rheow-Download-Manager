import React, { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { springModal } from '../../utils/motion';

interface ModalDialogProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
  closeOnBackdropClick?: boolean;
  ariaLabel?: string;
  titleId?: string;
}

/**
 * Native <dialog> modal matching Mintify Bites Design System (`bg-[#1F1F24]/96`,
 * `blur(28px)`, `1px solid #52525B`, `r=16px`, specular top rim) and Apple fluid
 * motion with drag-safe backdrop dismissal.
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
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-label={ariaLabel}
      aria-labelledby={titleId}
      className="rheow-modal"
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
        initial={{ opacity: 0, scale: 0.96, y: 6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={springModal}
        className={`rheow-dialog-glass overflow-hidden text-[#F4F4F5] ${maxWidthClass} max-w-[calc(100vw-32px)]`}
      >
        {children}
      </motion.div>
    </dialog>
  );
};
