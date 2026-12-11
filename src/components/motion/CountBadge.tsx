"use client";

import React from "react";
import { AnimatePresence, motion } from "motion/react";
import { POP } from "./tokens";

/**
 * The little orange counter on the wishlist and bag icons.
 *
 * Adding a piece from a product card happens away from the header, so without
 * movement the number changes somewhere in the visitor's peripheral vision and
 * is missed. Re-keying on the value makes each new figure spring in, which is
 * the whole acknowledgement that the piece landed in the bag.
 */
export function CountBadge({ count, className }: { count: number; className: string }) {
  return (
    <AnimatePresence initial={false}>
      {count > 0 && (
        <motion.span
          key={count}
          className={className}
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.4, opacity: 0 }}
          transition={POP}
        >
          {count}
        </motion.span>
      )}
    </AnimatePresence>
  );
}
