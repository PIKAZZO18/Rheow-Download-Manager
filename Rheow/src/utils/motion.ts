import type { Transition } from 'motion/react';

export const APPLE_SPRING: Transition = {
  type: 'spring',
  bounce: 0,
  duration: 0.35,
};

export const APPLE_SNAPPY: Transition = {
  type: 'spring',
  bounce: 0,
  duration: 0.22,
};

export const APPLE_GENTLE: Transition = {
  type: 'spring',
  bounce: 0,
  duration: 0.4,
};

export const MODAL_PANEL_VARIANTS = {
  initial: { opacity: 0, scale: 0.96, y: 8 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.97, y: 6 },
};

export const POPOVER_VARIANTS = {
  initial: { opacity: 0, scale: 0.96, y: -4 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.96, y: -4 },
};
