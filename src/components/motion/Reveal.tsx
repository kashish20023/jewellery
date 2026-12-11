"use client";

import React from "react";
import { motion, type Variants } from "motion/react";
import { ENTER, RISE } from "./tokens";

/**
 * Scroll reveals.
 *
 * `Reveal` moves one block; `RevealGroup` + `RevealItem` cascade a row or grid
 * so a product grid lands card by card instead of all at once. Both fire once
 * and then stay put — a block that re-hides when it scrolls back into view
 * makes a long catalogue page feel restless.
 *
 * Every wrapper carries `data-reveal`, which the `<noscript>` rule in the root
 * layout uses to force the finished state. Without it a visitor whose
 * JavaScript never arrives would be left looking at an empty page, because the
 * hidden state is what the server renders.
 *
 * Reduced motion is handled globally by `MotionProvider` (`reducedMotion:
 * "user"`), which drops the opacity and transform legs for anyone who asked
 * their system for less movement.
 */

type RevealTag = "div" | "section" | "article" | "ul" | "li" | "dl";

const TAGS: Record<RevealTag, typeof motion.div> = {
  div: motion.div,
  section: motion.section as typeof motion.div,
  article: motion.article as typeof motion.div,
  ul: motion.ul as typeof motion.div,
  li: motion.li as typeof motion.div,
  dl: motion.dl as typeof motion.div,
};

export interface RevealProps {
  children: React.ReactNode;
  className?: string;
  /** Seconds to hold before starting. */
  delay?: number;
  /** Pixels travelled on the way in. */
  y?: number;
  /** Fraction of the block that must be in view before it starts. */
  amount?: number;
  as?: RevealTag;
}

export function Reveal({ children, className, delay = 0, y = RISE, amount = 0.2, as = "div" }: RevealProps) {
  const Tag = TAGS[as];
  return (
    <Tag
      data-reveal
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount }}
      transition={{ ...ENTER, delay }}
    >
      {children}
    </Tag>
  );
}

/** The cascade the children of a `RevealGroup` inherit. */
const ITEM: Variants = {
  hidden: { opacity: 0, y: RISE },
  shown: { opacity: 1, y: 0, transition: ENTER },
};

export interface RevealGroupProps {
  children: React.ReactNode;
  /** Usually the grid or flex classes: the group *is* the container. */
  className?: string;
  /** Seconds between one child and the next. */
  stagger?: number;
  delay?: number;
  amount?: number;
  as?: RevealTag;
}

export function RevealGroup({
  children,
  className,
  stagger = 0.07,
  delay = 0,
  amount = 0.12,
  as = "div",
}: RevealGroupProps) {
  const Tag = TAGS[as];
  return (
    <Tag
      data-reveal
      className={className}
      initial="hidden"
      whileInView="shown"
      viewport={{ once: true, amount }}
      // The container itself does not move; it only sets the children's timing.
      variants={{ hidden: {}, shown: { transition: { staggerChildren: stagger, delayChildren: delay } } }}
    >
      {children}
    </Tag>
  );
}

export interface RevealItemProps {
  children: React.ReactNode;
  className?: string;
  as?: RevealTag;
}

/** A direct child of `RevealGroup`. Stays a grid/flex item: it adds no box. */
export function RevealItem({ children, className, as = "div" }: RevealItemProps) {
  const Tag = TAGS[as];
  return (
    <Tag data-reveal className={className} variants={ITEM}>
      {children}
    </Tag>
  );
}
