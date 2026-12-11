"use client";

import React from "react";
import { MotionConfig } from "motion/react";

/**
 * Wraps the storefront so every animation respects the visitor's own setting.
 *
 * `reducedMotion: "user"` makes Motion drop transform and opacity legs for
 * anyone whose system asks for less movement, which is the half the CSS
 * `prefers-reduced-motion` block in globals.css cannot reach.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
