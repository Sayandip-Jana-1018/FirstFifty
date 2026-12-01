"use client";

import { gsap } from "gsap";
import type { ChapterProps } from "../../story/contract";
import { counter, useChapter, type BuildContext, type Built } from "../runtime";

/**
 * c6 motion. 0-0.12: the cinematic dive (nothing of ours shows). 0.12-0.17: our phone fades in
 * over the cinematic one at PHONE_FRAME. Then the feed builds: cards slide in, the freshness pulse,
 * the orb spins up to 96, the skills to add pop in; the side notes follow on desktop.
 */
function build({ mode, q, one }: BuildContext): Built {
  if (mode === "fade") return {};
  const full = mode === "full";
  const tl = gsap.timeline({ paused: true, defaults: { ease: "power3.out" } });
  tl.set({}, {}, 1); // a duration of exactly 1: positions below are chapter progress

  const phone = one("[data-ffp-phone]");
  const cards = q("[data-ffp-card]");
  const featured = cards[0];
  const orb = featured.querySelector<HTMLElement>(".ffp-orb");
  const orbCount = counter(orb?.querySelector("[data-ffp-count]"));
  const fresh = featured.querySelector<HTMLElement>(".ffp-fresh");
  const chips = q(".ffp-skills__list li");

  tl.fromTo(
    q(".ffp-c6__head [data-ffp-in]"),
    { opacity: 0, y: 28 },
    { opacity: 1, y: 0, duration: 0.12, stagger: 0.025 },
    0.05,
  );
  tl.fromTo(phone, { opacity: 0 }, { opacity: 1, duration: 0.05, ease: "none" }, 0.12);
  tl.fromTo(
    q("[data-ffp-app-in]"),
    { opacity: 0, y: full ? 18 : 0 },
    { opacity: 1, y: 0, duration: 0.06, stagger: 0.015 },
    0.16,
  );
  tl.fromTo(
    cards,
    { opacity: 0, y: full ? 90 : 40, scale: full ? 0.94 : 1 },
    { opacity: 1, y: 0, scale: 1, duration: 0.14, stagger: 0.05 },
    0.19,
  );
  if (fresh) {
    tl.fromTo(
      fresh,
      { scale: 0.7, opacity: 0 },
      { scale: 1, opacity: 1, duration: 0.05, ease: "back.out(2)" },
      0.31,
    );
  }

  // The orb: the ring fills, the number counts and (full tier) the sheen spins up and settles.
  const counters = [orbCount];
  if (orb) {
    tl.fromTo(orb, { scale: 0.6 }, { scale: 1, duration: 0.08, ease: "back.out(1.8)" }, 0.37);
    tl.fromTo(
      orb,
      { "--ffp-orb-value": 0 },
      {
        "--ffp-orb-value": 96,
        duration: 0.22,
        ease: "power2.out",
        onUpdate: () => orbCount.set(Number(gsap.getProperty(orb, "--ffp-orb-value"))),
      },
      0.38,
    );
    if (full) {
      tl.fromTo(
        orb,
        { "--ffp-orb-spin": "0deg" },
        { "--ffp-orb-spin": "720deg", duration: 0.26, ease: "power3.out" },
        0.37,
      );
    }
  }
  q("[data-ffp-card] .ffp-orb[data-size='sm']").forEach((small, i) => {
    const target = Number(small.getAttribute("aria-valuenow") ?? 0);
    const c = counter(small.querySelector("[data-ffp-count]"));
    counters.push(c);
    tl.fromTo(
      small,
      { "--ffp-orb-value": 0 },
      {
        "--ffp-orb-value": target,
        duration: 0.14,
        onUpdate: () => c.set(Number(gsap.getProperty(small, "--ffp-orb-value"))),
      },
      0.3 + i * 0.05,
    );
  });

  tl.fromTo(
    q(".ffp-skills__title"),
    { opacity: 0, x: -12 },
    { opacity: 1, x: 0, duration: 0.05 },
    0.56,
  );
  tl.fromTo(
    chips,
    { opacity: 0, scale: full ? 0.5 : 1, y: full ? 8 : 0 },
    {
      opacity: 1,
      scale: 1,
      y: 0,
      duration: 0.07,
      stagger: full ? 0.035 : 0,
      ease: full ? "back.out(2.2)" : "power2.out",
    },
    0.6,
  );
  q(".ffp-c6__notes li").forEach((note, i) => {
    tl.fromTo(
      note,
      { opacity: 0, x: full ? 36 : 0 },
      { opacity: 1, x: 0, duration: 0.08 },
      [0.32, 0.46, 0.62][i] ?? 0.62,
    );
  });
  tl.fromTo(q("[data-ffp-example]"), { opacity: 0 }, { opacity: 1, duration: 0.06 }, 0.24);

  // Restart the three-beat freshness pulse each time the badge arrives (it plays once in CSS).
  let past = false;
  return {
    tl,
    update: (p) => {
      const now = p >= 0.33;
      if (now && !past && fresh) fresh.dataset.pulse = fresh.dataset.pulse === "b" ? "a" : "b";
      past = now;
    },
    cleanup: () => {
      counters.forEach((c) => c.restore());
      if (fresh) delete fresh.dataset.pulse;
    },
  };
}

export default function C6Enhanced(props: ChapterProps) {
  useChapter("c6", props, build);
  return null;
}
