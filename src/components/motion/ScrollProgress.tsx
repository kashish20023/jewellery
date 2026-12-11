"use client";

import React from "react";
import { motion, useScroll, useSpring } from "motion/react";

/**
 * A hairline that fills as the page scrolls, sitting on the header's bottom
 * edge. On a catalogue of long product and collection pages it answers "how
 * much is left" without taking up any layout, and it is the one place burnt
 * orange appears above the fold.
 *
 * Decorative, so it is hidden from assistive technology.
 */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  // Spring the raw value so the bar glides instead of tracking every wheel tick.
  const scaleX = useSpring(scrollYProgress, { stiffness: 190, damping: 30, restDelta: 0.001 });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="absolute bottom-0 left-0 right-0 h-[2px] origin-left bg-orange-500"
    />
  );
}
