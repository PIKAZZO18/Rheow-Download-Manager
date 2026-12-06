import type { Transition } from 'motion/react';

/**
 * Apple Designing Fluid Interfaces (WWDC 2018) spring tokens for Motion.
 * Critically damped (`bounce: 0`) everywhere by default; subtle bounce only
 * on physical switch snaps.
 */
export const springDefault: Transition = {
  type: 'spring',
  bounce: 0,
  duration: 0.34,
};

export const springSnappy: Transition = {
  type: 'spring',
  bounce: 0,
  duration: 0.24,
};

export const springModal: Transition = {
  type: 'spring',
  bounce: 0,
  duration: 0.28,
};

export const springSidebar: Transition = {
  type: 'spring',
  bounce: 0,
  duration: 0.32,
};

export const springSwitch: Transition = {
  type: 'spring',
  bounce: 0.15,
  duration: 0.28,
};

export const easeQuick: Transition = {
  duration: 0.16,
  ease: [0.22, 1, 0.36, 1],
};

// Semantic aliases for clean imports across views and modals
export const APPLE_SPRING = springDefault;
export const APPLE_SNAPPY = springSnappy;
export const APPLE_MODAL = springModal;
export const APPLE_GENTLE = springDefault;
export const POPOVER_VARIANTS = {
  initial: { opacity: 0, scale: 0.96, y: -4 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.96, y: -4 },
};

