import type { Transition, Variants } from 'motion/react';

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

export const instantTransition: Transition = {
  duration: 0,
};

/** Safe check for OS/Playwright `prefers-reduced-motion: reduce`. */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Returns `instantTransition` under reduced motion, otherwise the requested spring. */
export function resolveMotionTransition(transition: Transition): Transition {
  return prefersReducedMotion() ? instantTransition : transition;
}

// Semantic aliases for clean imports across views and modals
export const APPLE_SPRING = springDefault;
export const APPLE_SNAPPY = springSnappy;
export const APPLE_MODAL = springModal;
export const APPLE_GENTLE = springDefault;

export const POPOVER_VARIANTS: Variants = {
  initial: { opacity: 0, scale: 0.96, y: -4 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.96, y: -4 },
};

export const MODAL_VARIANTS: Variants = {
  initial: { opacity: 0, scale: 0.96, y: 6 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.97, y: 4 },
};
