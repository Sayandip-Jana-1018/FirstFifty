/**
 * Hero v2 chapters 6-10, the product half (STORY-CONTRACT.md, Registration).
 *
 * How to mount them (cinematic build):
 * - Render each `Static` in the page, inside its chapter section (server-rendered, final states,
 *   readable without JavaScript).
 * - Mount each `Enhanced` once, anywhere after its Static, with `ChapterProps`. It renders nothing:
 *   it finds its Static by `data-ffp-chapter`, then scrubs a paused GSAP timeline from
 *   `clock.chapter(id)`. While a chapter's progress is inside (0, 1), c6-c9 hold on a fixed stage
 *   (z-index 2 inside the page) and fade at both ends; c10 stays in flow, one screen lower.
 * - Ambient loops (the orb's light, the freshness pulse) pause when `html[data-motion="paused"]`.
 */
import type { FC } from "react";
import type { ChapterId, ChapterProps } from "../story/contract";
import { C6Static } from "./c6/Static";
import { C7Static } from "./c7/Static";
import { C8Static } from "./c8/Static";
import { C9Static } from "./c9/Static";
import { C10Static } from "./c10/Static";
import { C6Enhanced, C7Enhanced, C8Enhanced, C9Enhanced, C10Enhanced } from "./enhanced";

export type ProductChapterId = Extract<ChapterId, "c6" | "c7" | "c8" | "c9" | "c10">;

export const productChapters: Record<ProductChapterId, { Static: FC; Enhanced: FC<ChapterProps> }> =
  {
    c6: { Static: C6Static, Enhanced: C6Enhanced },
    c7: { Static: C7Static, Enhanced: C7Enhanced },
    c8: { Static: C8Static, Enhanced: C8Enhanced },
    c9: { Static: C9Static, Enhanced: C9Enhanced },
    c10: { Static: C10Static, Enhanced: C10Enhanced },
  };

export { PHONE_FRAME } from "./phone-frame";
