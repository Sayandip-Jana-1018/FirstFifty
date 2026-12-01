"use client";

import { gsap } from "gsap";
import type { ChapterProps } from "../../story/contract";
import { useChapter, type BuildContext, type Built } from "../runtime";

/**
 * c8 motion. Alerts cascade onto and around the phone (push, chat, email), then the tracker card
 * glides from Applied to Interview to Offer while the columns make room and the counts follow.
 */
function build({ mode, q, one }: BuildContext): Built {
  if (mode === "fade") return {};
  const full = mode === "full";
  const tl = gsap.timeline({ paused: true, defaults: { ease: "power3.out" } });
  tl.set({}, {}, 1);

  tl.fromTo(
    q(".ffp-head [data-ffp-in]"),
    { opacity: 0, y: 26 },
    { opacity: 1, y: 0, duration: 0.1, stagger: 0.02 },
    0,
  );
  const phone = q(".ffp-c8__phone");
  if (phone.length) {
    tl.fromTo(phone, { opacity: 0, y: full ? 40 : 0 }, { opacity: 1, y: 0, duration: 0.1 }, 0.04);
  }
  const from: Record<string, gsap.TweenVars> = {
    push: { y: -36, scale: 0.92 },
    chat: { x: -48 },
    email: { x: 48 },
  };
  q("[data-ffp-bubble]").forEach((b, i) => {
    const kind = b.dataset.ffpBubble ?? "push";
    tl.fromTo(
      b,
      { opacity: 0, ...(full ? from[kind] : { y: 12 }) },
      {
        opacity: 1,
        x: 0,
        y: 0,
        scale: 1,
        duration: 0.09,
        ease: full ? "back.out(1.6)" : "power2.out",
      },
      0.12 + i * 0.09,
    );
  });
  tl.fromTo(
    one("[data-ffp-tracker]"),
    { opacity: 0, y: 30 },
    { opacity: 1, y: 0, duration: 0.1 },
    0.36,
  );
  tl.fromTo(q("[data-ffp-example]"), { opacity: 0 }, { opacity: 1, duration: 0.06 }, 0.4);

  // The glide: --ffp-k is the traveller's column (0 Applied, 1 Interview, 2 Offer).
  const card = one('[data-card-id="traveller"]');
  // The column shift rides on the list item (CSS translate); the lift rides on the card (GSAP transform).
  const item = card.parentElement ?? card;
  const slotA = one('[data-ffp-slot="applied"]');
  const slotI = one('[data-ffp-slot="interview"]');
  tl.fromTo(item, { "--ffp-k": 0 }, { "--ffp-k": 0, duration: 0.001 }, 0);
  tl.fromTo(card, { "--ffp-lit": 0 }, { "--ffp-lit": 0, duration: 0.001 }, 0);
  tl.fromTo(slotA, { "--ffp-slot": 1 }, { "--ffp-slot": 1, duration: 0.001 }, 0);
  tl.fromTo(slotI, { "--ffp-slot": 0 }, { "--ffp-slot": 0, duration: 0.001 }, 0);
  const move = (to: number, at: number) => {
    if (full) {
      tl.to(card, { y: -6, scale: 1.04, duration: 0.03, ease: "power2.out" }, at);
      tl.to(card, { y: 0, scale: 1, duration: 0.04, ease: "power2.in" }, at + 0.09);
    }
    tl.to(item, { "--ffp-k": to, duration: 0.12, ease: "power2.inOut" }, at);
  };
  move(1, 0.5);
  tl.to(slotA, { "--ffp-slot": 0, duration: 0.1, ease: "power2.inOut" }, 0.52);
  tl.to(slotI, { "--ffp-slot": 1, duration: 0.1, ease: "power2.inOut" }, 0.5);
  move(2, 0.7);
  tl.to(slotI, { "--ffp-slot": 0, duration: 0.1, ease: "power2.inOut" }, 0.72);
  tl.to(card, { "--ffp-lit": 1, duration: 0.06 }, 0.82);

  // The column counts follow the card.
  const counts = q("[data-ffp-n]");
  const finals = counts.map((c) => c.textContent);
  const [nA, nI, nO] = finals.map(Number);
  return {
    tl,
    update: (p) => {
      const k = p < 0.56 ? 0 : p < 0.76 ? 1 : 2;
      const now = [nA + (k === 0 ? 1 : 0), nI + (k === 1 ? 1 : 0), nO - (k === 2 ? 0 : 1)];
      counts.forEach((c, i) => {
        const t = String(now[i]);
        if (c.textContent !== t) c.textContent = t;
      });
    },
    cleanup: () => counts.forEach((c, i) => (c.textContent = finals[i])),
  };
}

export default function C8Enhanced(props: ChapterProps) {
  useChapter("c8", props, build);
  return null;
}
