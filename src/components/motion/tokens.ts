import type { Transition } from "motion/react";

/**
 * Motion tokens — one curve, four speeds.
 *
 * The brand guidelines ask for clean, unhurried presentation, so every
 * animation in the storefront shares the easing already used by the CSS layer
 * (`cubic-bezier(0.16, 1, 0.3, 1)`): a fast start that settles slowly, which
 * reads as expensive rather than bouncy. Components pick a speed from this list
 * instead of inventing their own, so the whole site moves as one piece.
 */
export const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

/** Content arriving on scroll or on mount. */
export const ENTER: Transition = { duration: 0.6, ease: EASE };

/** Menus, strips and anything the pointer is waiting on. */
export const QUICK: Transition = { duration: 0.22, ease: EASE };

/** Panels that travel a distance: drawers, dialogs. */
export const PANEL: Transition = { type: "spring", stiffness: 320, damping: 32, mass: 0.85 };

/** A small element acknowledging a tap: counters, hearts, badges. */
export const POP: Transition = { type: "spring", stiffness: 520, damping: 24, mass: 0.6 };

/** Distance a revealed block travels, in pixels. Kept small on purpose. */
export const RISE = 18;
