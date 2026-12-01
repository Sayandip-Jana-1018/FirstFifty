"use client";

import { gsap } from "gsap";
import { SplitText } from "gsap/SplitText";
import type { ChapterProps } from "../../story/contract";
import { counter, useChapter, type BuildContext, type Built } from "../runtime";

gsap.registerPlugin(SplitText);

/** A light thread from a fact chip to the line built from it (board coordinates). */
function threadPath(board: DOMRect, chip: DOMRect, line: DOMRect) {
  const sx = chip.right - board.left + 4;
  const sy = chip.top + chip.height / 2 - board.top;
  const ex = line.left - board.left - 4;
  const ey = line.top + 12 - board.top;
  const dx = Math.max(40, (ex - sx) * 0.5);
  return `M${sx.toFixed(1)} ${sy.toFixed(1)} C${(sx + dx).toFixed(1)} ${sy.toFixed(1)} ${(ex - dx).toFixed(1)} ${ey.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
}

/**
 * c7 motion. The board arrives, then for each fact in turn: its thread draws to the resume, the
 * generic line breaks up and the tailored line types in (SplitText chars; whole lines on mid),
 * and the ATS meter climbs from 54 to 86. Last, a made-up claim flies at the sheet, bounces off
 * and is marked "Not in your facts".
 */
function build({ root, mode, q, one }: BuildContext): Built {
  const board = one("[data-ffp-board]");
  const chips = q(".ffp-c7__chip");
  const lines = q("[data-ffp-line]");
  const threads = q<SVGPathElement>("[data-ffp-thread]");

  const layout = () => {
    const b = board.getBoundingClientRect();
    threads.forEach((path, i) => {
      const chip = chips[i]?.getBoundingClientRect();
      const line = lines[i]?.getBoundingClientRect();
      if (chip && line) path.setAttribute("d", threadPath(b, chip, line));
    });
  };
  const clearThreads = () => threads.forEach((p) => p.setAttribute("d", ""));

  // Low tier and reduced motion: final state, threads drawn, no movement.
  if (mode === "fade") return { layout, cleanup: clearThreads };

  const full = mode === "full";
  const tl = gsap.timeline({ paused: true, defaults: { ease: "power3.out" } });
  tl.set({}, {}, 1);

  tl.fromTo(
    q(".ffp-head [data-ffp-in]"),
    { opacity: 0, y: 26 },
    { opacity: 1, y: 0, duration: 0.1, stagger: 0.02 },
    0,
  );
  tl.fromTo(
    [one(".ffp-c7__label"), ...chips],
    { opacity: 0, x: full ? -28 : 0 },
    { opacity: 1, x: 0, duration: 0.08, stagger: 0.02 },
    0.04,
  );
  tl.fromTo(
    one(".ffp-c7__sheet"),
    { opacity: 0, y: 36 },
    { opacity: 1, y: 0, duration: 0.1 },
    0.06,
  );
  // The chips start as plain facts and light up once a line is built from them.
  chips.forEach((chip) => tl.set(chip, { attr: { "data-material": "frost" } }, 0));

  const splits: SplitText[] = [];
  const extras: HTMLElement[] = [];
  const meter = root.querySelector<HTMLElement>(".ffp-ats__dial");
  const meterCount = counter(meter?.querySelector("[data-ffp-count]"));
  const steps = [54, 65, 76, 86];
  if (meter) {
    tl.fromTo(
      meter,
      { "--ffp-ats-value": steps[0] },
      { "--ffp-ats-value": steps[0], duration: 0.01 },
      0,
    );
  }

  lines.forEach((line, i) => {
    const s = 0.18 + i * 0.17;
    const before = line.querySelector<HTMLElement>(".ffp-line__before");
    const text = line.querySelector<HTMLElement>(".ffp-line__text");
    const src = line.querySelector<HTMLElement>(".ffp-line__src");
    const thread = threads[i];
    if (thread) {
      tl.fromTo(
        thread,
        { strokeDashoffset: 1, opacity: 1 },
        { strokeDashoffset: 0, duration: 0.07, ease: "power2.inOut" },
        s,
      );
    }
    if (chips[i]) tl.set(chips[i], { attr: { "data-material": "tint" } }, s + 0.02);
    if (before && text) {
      if (full) {
        // The split chars are hidden from assistive tech; a visually hidden copy keeps the line readable.
        const copy = document.createElement("span");
        copy.className = "sr-only";
        copy.textContent = text.textContent;
        text.after(copy);
        extras.push(copy);
        const a = SplitText.create(before, { type: "words,chars", aria: "none" });
        const b = SplitText.create(text, { type: "words,chars", aria: "hidden" });
        splits.push(a, b);
        tl.fromTo(
          a.chars,
          { opacity: 1, y: 0 },
          { opacity: 0, y: -6, duration: 0.03, stagger: { amount: 0.025 }, ease: "power2.in" },
          s + 0.03,
        );
        tl.fromTo(
          b.chars,
          { opacity: 0, y: 8, color: "var(--ff-accent-strong)" },
          {
            opacity: 1,
            y: 0,
            color: "var(--ff-fg-primary)",
            duration: 0.05,
            stagger: { amount: 0.07 },
          },
          s + 0.08,
        );
      } else {
        tl.fromTo(before, { opacity: 1 }, { opacity: 0, duration: 0.05 }, s + 0.04);
        tl.fromTo(text, { opacity: 0 }, { opacity: 1, duration: 0.06 }, s + 0.07);
      }
    }
    if (src) {
      tl.fromTo(
        src,
        { opacity: 0, scale: 0.4 },
        { opacity: 1, scale: 1, duration: 0.04, ease: "back.out(2.4)" },
        s + 0.12,
      );
    }
    if (meter) {
      tl.fromTo(
        meter,
        { "--ffp-ats-value": steps[i] },
        {
          "--ffp-ats-value": steps[i + 1],
          duration: 0.07,
          ease: "power2.out",
          onUpdate: () => meterCount.set(Number(gsap.getProperty(meter, "--ffp-ats-value"))),
        },
        s + 0.09,
      );
    }
  });

  // The made-up claim: in from the right, a hit, a bounce back, then the verdict.
  const claimWrap = one("[data-ffp-claim]");
  const claim = claimWrap.querySelector<HTMLElement>(".ffp-fact");
  const note = claimWrap.querySelector<HTMLElement>(".ffp-fact__note");
  const sheet = one(".ffp-c7__sheet");
  if (claim) {
    tl.set(claim, { attr: { "data-state": "idle" } }, 0);
    if (note) tl.set(note, { opacity: 0 }, 0);
    const toSheet = () => {
      const c = claimWrap.getBoundingClientRect();
      const s = sheet.getBoundingClientRect();
      return Math.max(0, s.left - c.right + 24);
    };
    if (full) {
      tl.fromTo(
        claimWrap,
        { opacity: 0, x: 0, y: 24, rotate: -4 },
        { opacity: 1, y: 0, rotate: 0, duration: 0.05 },
        0.72,
      );
      tl.to(claimWrap, { x: toSheet, duration: 0.06, ease: "power2.in" }, 0.77);
      tl.to(claimWrap, { x: -18, rotate: -6, duration: 0.07, ease: "back.out(3)" }, 0.83);
      tl.to(claimWrap, { x: 0, rotate: 0, duration: 0.05, ease: "power2.out" }, 0.9);
      tl.fromTo(sheet, { x: 0 }, { x: 6, duration: 0.012, yoyo: true, repeat: 3 }, 0.83);
    } else {
      tl.fromTo(claimWrap, { opacity: 0 }, { opacity: 1, duration: 0.06 }, 0.72);
    }
    tl.set(claim, { attr: { "data-state": "rejected" } }, 0.83);
    if (note) {
      tl.fromTo(note, { opacity: 0, y: -4 }, { opacity: 1, y: 0, duration: 0.04 }, 0.84);
    }
  }

  return {
    tl,
    layout,
    cleanup: () => {
      meterCount.restore();
      splits.forEach((sp) => sp.revert());
      extras.forEach((el) => el.remove());
      clearThreads();
    },
  };
}

export default function C7Enhanced(props: ChapterProps) {
  useChapter("c7", props, build);
  return null;
}
