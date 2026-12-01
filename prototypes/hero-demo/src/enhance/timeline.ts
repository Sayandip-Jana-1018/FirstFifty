// The one master timeline. Time is in beat units (0..6) and equals scrollY / u, where u is one viewport
// height on desktop and 5/6 of one on mobile. Labels s1-s6 sit at the contract's scroll ranges.
// DOM copy and the 2D stage are tweened directly; the 3D scene reads the plain object S every frame.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { CustomEase } from 'gsap/CustomEase';
import Lenis from 'lenis';
import { S, motion, isMobileLayout } from './state';

gsap.registerPlugin(ScrollTrigger, SplitText, CustomEase);
// Motion tokens (docs/design/MOTION-3D.md).
CustomEase.create('standard', '0.2,0,0,1');
CustomEase.create('emphasized', '0.05,0.7,0.1,1');
CustomEase.create('exit', '0.3,0,1,1');

import { LABELS, END } from './labels';
export { LABELS, END };

export type Story = { tl: gsap.core.Timeline; lenis: Lenis | null; trigger: ScrollTrigger; scrollToTime: (t: number) => void; onUpdate: (fn: () => void) => () => void };

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => Array.from(root.querySelectorAll(s)) as T[];

export function buildStory(): Story {
  const mobile = isMobileLayout();
  const smooth = !mobile && !motion.reduced && matchMedia('(pointer: fine)').matches;
  const updates = new Set<() => void>();

  ScrollTrigger.config({ ignoreMobileResize: true });

  let lenis: Lenis | null = null;
  if (smooth) {
    lenis = new Lenis({ autoRaf: false, lerp: 0.11, smoothWheel: true, wheelMultiplier: 0.9 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis!.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } });
  LABELS.forEach((t, i) => tl.addLabel(`s${i + 1}`, t));

  // ---------- Camera dolly and 3D beats (one continuous path, no cuts) ----------
  tl.to(S, { camZ: 8.3, push: 6, duration: 0.85 }, 0)
    .to(S, { flow: 0, duration: 0.25, ease: 'standard' }, 0.72)
    .fromTo(S, { beamOn: 0 }, { beamOn: 1, duration: 0.08 }, 0.8)
    .fromTo(S, { beam: -0.2 }, { beam: 1.25, duration: 0.82 }, 0.84)
    .to(S, { beamOn: 0, duration: 0.12 }, 1.58)
    .to(S, { camZ: 7.7, camX: 0.15, duration: 0.95, ease: 'standard' }, 0.85)
    .to(S, { fall: 1, duration: 0.5 }, 1.5)
    .to(S, { gather: 1, duration: 0.78 }, 1.8)
    .to(S, { camZ: 5.7, camX: 0, duration: 1.0, ease: 'standard' }, 1.8)
    .to(S, { card: 1, duration: 0.32, ease: 'standard' }, 2.36)
    .to(S, { flash: 1, duration: 0.07 }, 2.5)
    .to(S, { flash: 0, duration: 0.22, ease: 'standard' }, 2.57)
    .to(S, { flip: 1, duration: 0.5, ease: 'emphasized' }, 2.86)
    .to(S, { orb: 1, duration: 0.5, ease: 'standard' }, 2.96)
    .to(S, { camZ: 4.55, duration: 0.8, ease: 'standard' }, 2.8)
    .to(S, { recede: 1, duration: 0.42, ease: 'standard' }, 3.58)
    .to(S, { camZ: 5.7, duration: 1.0, ease: 'standard' }, 3.6)
    .to(S, { recede: 0, platform: 1, duration: 0.5, ease: 'standard' }, 4.5)
    .fromTo(S, { env: 0 }, { env: 1, duration: 0.62, ease: 'emphasized' }, 4.68)
    .to(S, { flap: 1, duration: 0.26, ease: 'standard' }, 5.28)
    .to(S, { letter: 1, duration: 0.36, ease: 'emphasized' }, 5.44)
    .to(S, { burst: 1, duration: 0.6 }, 5.3)
    .to(S, { camZ: 4.85, camY: -0.12, duration: 1.0, ease: 'standard' }, 4.6);
  for (let k = 1; k < 6; k++) tl.to(S, { word: k, duration: 0.32, ease: 'standard' }, LABELS[k] - 0.2);
  tl.set({}, {}, END);

  // ---------- Copy: word reveals in, a quiet fade out at the end of each beat ----------
  const beats = $$('.beat');
  beats.forEach((beat, i) => {
    const copy = beat.querySelector('.copy') as HTMLElement;
    const start = LABELS[i];
    const end = i < 5 ? LABELS[i + 1] : END;
    if (i > 0) {
      // s1's h1 is never split or hidden before input: it is the LCP element.
      const h = copy.querySelector('.display') as HTMLElement;
      const split = SplitText.create(h, { type: 'words', aria: 'auto', wordsClass: 'w' });
      gsap.set(split.words, { yPercent: 55, opacity: 0 }); // staggered fromTo only pre-renders its first target
      tl.fromTo(split.words, { yPercent: 55, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.2, stagger: 0.014, ease: 'standard' }, start - 0.16);
      const extra = $$(':scope > :not(.display)', copy);
      if (extra.length) gsap.set(extra, { opacity: 0, y: 16 });
      if (extra.length) tl.fromTo(extra, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.18, stagger: 0.04, ease: 'standard' }, start - 0.04);
    }
    if (i < 5) {
      const fade = [copy, ...$$('.visual', beat)];
      tl.to(fade, { opacity: 0, y: -18, duration: 0.14, ease: 'exit' }, end - 0.2);
      tl.set(fade, { pointerEvents: 'none' }, end - 0.06);
    }
  });

  // ---------- s4: counter, 2D card flip and CSS orb (the 2D versions are hidden on the high tier by CSS) ----------
  const count = $('#s4 .count');
  const c = { v: 0 };
  tl.fromTo(c, { v: 0 }, { v: 96, duration: 0.5, ease: 'standard', onUpdate: () => { count.textContent = String(Math.round(c.v)); } }, 2.96);
  tl.fromTo('#s4 .visual-card', { opacity: 0 }, { opacity: 1, duration: 0.08 }, 2.74);
  tl.fromTo('#s4 .card-inner', { rotateY: -180 }, { rotateY: 0, duration: 0.5, ease: 'emphasized' }, 2.86);
  tl.fromTo('#s4 .orb-2d', { scale: 0.2, rotate: -120 }, { scale: 1, rotate: 0, duration: 0.5, ease: 'emphasized' }, 2.96);

  // ---------- s5: glass sheet, line-by-line morph with fact tags, ATS meter ----------
  tl.fromTo('#s5 .sheet', { xPercent: mobile ? 0 : 14, yPercent: mobile ? 10 : 0, opacity: 0, rotateY: mobile ? 0 : -16, transformPerspective: 1200 },
    { xPercent: 0, yPercent: 0, opacity: 1, rotateY: 0, duration: 0.36, ease: 'emphasized' }, 3.42);
  $$('#s5 .rline').forEach((li, k) => {
    const before = li.querySelector('.r-before') as HTMLElement;
    const after = li.querySelector('.r-after') as HTMLElement;
    const tag = li.querySelector('.r-tag') as HTMLElement;
    before.style.visibility = 'visible';
    const sb = SplitText.create(before, { type: 'words', aria: 'none' });
    const sa = SplitText.create(after, { type: 'words', aria: 'none' });
    const at = 3.86 + k * 0.17;
    gsap.set(sa.words, { opacity: 0, y: 9 });
    gsap.set(tag, { opacity: 0, x: -10 });
    tl.fromTo(sb.words, { opacity: 1, y: 0 }, { opacity: 0, y: -7, duration: 0.1, stagger: 0.006, ease: 'exit' }, at)
      .fromTo(sa.words, { opacity: 0, y: 9 }, { opacity: 1, y: 0, duration: 0.12, stagger: 0.007, ease: 'standard' }, at + 0.05)
      .fromTo(tag, { opacity: 0, x: -10 }, { opacity: 1, x: 0, duration: 0.1, ease: 'standard' }, at + 0.15)
      .fromTo(li, { borderLeftColor: 'rgba(255,255,255,0.1)' }, { borderLeftColor: 'rgba(59,232,196,0.85)', duration: 0.08 }, at + 0.02);
  });
  const atsNum = $('#s5 .ats-num');
  const atsFill = $<SVGCircleElement>('#s5 .ats-fill');
  const a = { v: 54 };
  tl.fromTo(a, { v: 54 }, { v: 86, duration: 0.6, ease: 'standard', onUpdate: () => { atsNum.textContent = String(Math.round(a.v)); atsFill.style.strokeDashoffset = String(100 - a.v); } }, 3.86);

  // ---------- s6: 2D envelope (mid tier) ----------
  gsap.set('#s6 .visual-envelope', { opacity: 0 });
  tl.fromTo('#s6 .visual-envelope', { opacity: 0 }, { opacity: 1, duration: 0.06 }, 4.66);
  tl.fromTo('#s6 .envelope-2d', { y: () => -window.innerHeight * 0.7, rotate: -14 }, { y: 0, rotate: 0, duration: 0.62, ease: 'emphasized' }, 4.68)
    .fromTo('#s6 .env-flap', { rotateX: 0 }, { rotateX: 178, transformOrigin: '50% 0%', transformPerspective: 700, duration: 0.26, ease: 'standard' }, 5.28)
    .fromTo('#s6 .env-letter', { yPercent: 30 }, { yPercent: -18, duration: 0.36, ease: 'emphasized' }, 5.44);

  const trigger = ScrollTrigger.create({
    trigger: '#story',
    start: 'top top',
    end: 'bottom bottom',
    scrub: smooth ? true : 0.35,
    animation: tl,
    invalidateOnRefresh: true,
  });
  tl.eventCallback('onUpdate', () => {
    S.t = tl.time();
    updates.forEach((f) => f());
  });

  const scrollToTime = (t: number) => {
    const y = trigger.start + (trigger.end - trigger.start) * (t / END);
    if (lenis) lenis.scrollTo(y, { duration: 1.6 });
    else window.scrollTo({ top: y, behavior: motion.reduced ? 'auto' : 'smooth' });
  };

  // In-page links: smooth with Lenis, and keep focus where the reader lands.
  document.addEventListener('click', (e) => {
    const link = (e.target as Element).closest?.('a[href^="#"]') as HTMLAnchorElement | null;
    if (!link) return;
    const id = link.getAttribute('href')!.slice(1);
    if (id === 'waitlist') {
      e.preventDefault();
      scrollToTime(5.8);
      setTimeout(() => ($('#email') as HTMLInputElement).focus({ preventScroll: true }), lenis ? 1700 : 900);
    } else if (id === 'top') {
      e.preventDefault();
      scrollToTime(0);
    } else if (id === 'story' && lenis) {
      e.preventDefault();
      ($('#story') as HTMLElement).focus({ preventScroll: true });
    }
  });

  return { tl, lenis, trigger, scrollToTime, onUpdate: (fn) => { updates.add(fn); return () => { updates.delete(fn); }; } };
}
