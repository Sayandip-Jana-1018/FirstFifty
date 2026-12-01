"use client";

import { gsap } from "gsap";
import { SplitText } from "gsap/SplitText";
import type { ChapterProps } from "../../story/contract";
import { useChapter, type BuildContext, type Built } from "../runtime";

gsap.registerPlugin(SplitText);

/**
 * c9 motion. The envelope lands in the upper half (cinematic build); the glass sheet rises into
 * the lower half and the closing line arrives word by word. The form is usable throughout.
 */
function build({ mode, one, q }: BuildContext): Built {
  if (mode === "fade") return {};
  const full = mode === "full";
  const tl = gsap.timeline({ paused: true, defaults: { ease: "power3.out" } });
  tl.set({}, {}, 1);

  const sheet = one("[data-ffp-sheet]");
  tl.fromTo(
    sheet,
    { opacity: 0, y: full ? 80 : 30, scale: full ? 0.96 : 1 },
    { opacity: 1, y: 0, scale: 1, duration: 0.18 },
    0.2,
  );
  let split: SplitText | null = null;
  const title = one("[data-ffp-closing]");
  if (full) {
    split = SplitText.create(title, { type: "words", aria: "auto" });
    tl.fromTo(
      split.words,
      { opacity: 0, y: 18 },
      { opacity: 1, y: 0, duration: 0.08, stagger: 0.02 },
      0.28,
    );
  }
  tl.fromTo(
    q(".ffp-c9__lede, .ffp-waitlist"),
    { opacity: 0, y: 12 },
    { opacity: 1, y: 0, duration: 0.1, stagger: 0.03 },
    0.34,
  );
  return { tl, cleanup: () => split?.revert() };
}

export default function C9Enhanced(props: ChapterProps) {
  useChapter("c9", props, build);
  return null;
}
