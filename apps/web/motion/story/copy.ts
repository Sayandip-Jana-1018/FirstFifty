import { brand } from "@firstfifty/brand";
import type { ChapterId } from "./contract";

/**
 * Copy for the cinematic chapters c0-c5 (docs/design/HERO-V2-PLAN.md, storyline table).
 * `words` are revealed one by one as the chapter plays (`at` is chapter progress, 0..1); without
 * JavaScript they simply read as one line.
 */
export interface Beat {
  id: Extract<ChapterId, "c0" | "c1" | "c2" | "c3" | "c4" | "c5">;
  /** Where the copy sits: centre stage, or high so the crowd below stays in view. */
  pos: "centre" | "upper";
  heading: { text: string; at?: number }[];
  sub?: string;
}

export const BEATS: readonly Beat[] = [
  {
    id: "c0",
    pos: "centre",
    heading: [{ text: brand.tagline }],
    sub: brand.promise,
  },
  {
    id: "c1",
    pos: "upper",
    heading: [
      { text: "Apply.", at: 0.08 },
      { text: "Refresh.", at: 0.22 },
      { text: "Wait.", at: 0.36 },
      { text: "Repeat.", at: 0.5 },
    ],
  },
  {
    id: "c2",
    pos: "upper",
    // Each word lands with its stamp (scenes/cards: STAMPS).
    heading: [
      { text: "Expired.", at: 0.2 },
      { text: "Reposted.", at: 0.34 },
      { text: "Fake.", at: 0.48 },
      { text: "And no way to tell.", at: 0.62 },
    ],
  },
  {
    id: "c3",
    pos: "centre",
    heading: [{ text: brand.name }],
    sub: "Only real jobs. Only from the source.",
  },
  {
    id: "c4",
    pos: "upper",
    heading: [{ text: "Real jobs. Minutes old. Straight to your phone." }],
  },
  {
    id: "c5",
    pos: "upper",
    heading: [{ text: "We read companies' own hiring systems, every few minutes." }],
  },
];

/** Placeholder copy for the product chapters until `motion/chapters-product` lands. */
export const PRODUCT_PLACEHOLDER: Record<"c6" | "c7" | "c8" | "c9" | "c10", string> = {
  c6: "Ranked for you. Gaps named, kindly.",
  c7: "Your facts. Never invented.",
  c8: "Know first. Apply first. Track it all.",
  c9: brand.closingLine,
  c10: `${brand.name}: official sources only, no dark patterns, your data stays yours.`,
};
