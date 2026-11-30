// Mid tier: frame sequence (or the procedural 2D storm until frames exist) for s1-s3, DOM/CSS versions of s4-s6,
// canvas-2D particles for the s6 burst, and the DOM display-word layer.
import { S, hero, motion, isMobileLayout } from '../state';
import type { Story } from '../timeline';
import { loadManifest, imageUrl, supportsAvif, type SeqInfo } from '../manifest';
import { mountDomWords, fontsReady } from '../words';
import { createStorm2D, type Rect } from './storm2d';

class FramePlayer {
  frames: (ImageBitmap | null)[];
  worker: Worker;
  bytes = 0;
  constructor(public seq: SeqInfo, ext: string, onFrame: () => void) {
    this.frames = new Array(seq.frames).fill(null);
    this.worker = new Worker(new URL('./frames.worker.ts', import.meta.url), { type: 'module' });
    // Progressive: every 4th frame first, then every 2nd, then the rest. Six requests in flight.
    const order: number[] = [];
    for (const step of [4, 2, 1]) for (let i = 0; i < seq.frames; i += step) if (!order.includes(i)) order.push(i);
    let next = 0;
    const pump = () => {
      if (next >= order.length) return;
      const id = order[next++];
      this.worker.postMessage({ id, url: `${seq.path}${String(id + 1).padStart(seq.pad, '0')}.${ext}` });
    };
    this.worker.onmessage = (e: MessageEvent<{ id: number; bmp?: ImageBitmap; bytes?: number }>) => {
      if (e.data.bmp) { this.frames[e.data.id] = e.data.bmp; this.bytes += e.data.bytes || 0; onFrame(); }
      pump();
    };
    for (let i = 0; i < 6; i++) pump();
  }
  nearest(i: number): ImageBitmap | null {
    for (let d = 0; d < this.frames.length; d++) {
      const a = this.frames[i - d], b = this.frames[i + d];
      if (a) return a;
      if (b) return b;
    }
    return null;
  }
  dispose() { this.worker.terminate(); this.frames.forEach((f) => f?.close()); }
}

export function startMid(story: Story): () => void {
  const host = document.getElementById('stage')!;
  const mobile = isMobileLayout();
  const canvas = document.createElement('canvas');
  canvas.style.opacity = '0';
  canvas.style.transition = 'opacity 700ms cubic-bezier(0.2, 0, 0, 1)';
  host.appendChild(canvas);
  const ctx = canvas.getContext('2d')!;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  let W = 0, H = 0;
  const storm = createStorm2D(mobile ? 60 : 110);
  let player: FramePlayer | null = null;
  let words: ReturnType<typeof mountDomWords> | null = null;
  let target: Rect = { x: 0, y: 0, w: 100, h: 62 };
  let flowTime = 0;
  let dirty = true;
  let raf = 0;
  let last = performance.now();
  hero.assets.placeholders = ['frames'];

  const measure = () => {
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Where the DOM example card sits when s4 begins (its section top meets the viewport top).
    const cardEl = document.querySelector('#s4 .example-card') as HTMLElement;
    const sec = document.getElementById('s4')!;
    const cr = cardEl.getBoundingClientRect(), sr = sec.getBoundingClientRect();
    target = { x: cr.left, y: cr.top - sr.top, w: cr.width, h: cr.height };
    dirty = true;
  };
  measure();
  window.addEventListener('resize', measure);

  fontsReady().then(() => { words = mountDomWords(); dirty = true; });

  loadManifest().then(async (m) => {
    hero.assets.manifest = Boolean(m);
    const seq = mobile ? m?.sequence?.mobile : m?.sequence?.desktop;
    if (seq?.frames) {
      const ext = seq.formats.includes('avif') && (await supportsAvif()) ? 'avif' : 'webp';
      player = new FramePlayer(seq, ext, () => { dirty = true; });
      hero.assets.placeholders = hero.assets.placeholders.filter((p) => p !== 'frames');
    }
    const env = m?.stills?.envelope;
    if (env) {
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.src = await imageUrl(env.path, env.formats);
      img.className = 'env-still';
      img.style.cssText = 'position:absolute;inset:-10% -5%;width:110%;height:auto;';
      const holder = document.querySelector('#s6 .envelope-2d') as HTMLElement;
      holder.querySelectorAll('span').forEach((s) => ((s as HTMLElement).style.display = 'none'));
      holder.appendChild(img);
    } else hero.assets.placeholders.push('envelope still');
    const cf = m?.stills?.['card-front'];
    if (cf) {
      const front = document.querySelector('#s4 .card-front') as HTMLElement;
      front.style.background = `center / cover no-repeat url("${await imageUrl(cf.path, cf.formats)}")`;
      front.querySelectorAll('span').forEach((s) => ((s as HTMLElement).style.visibility = 'hidden'));
    } else hero.assets.placeholders.push('card still');
  });

  // s6 particles from the 2D envelope
  const parts = Array.from({ length: mobile ? 90 : 180 }, (_, i) => {
    const a = Math.random() * Math.PI * 2, sp = 0.3 + Math.random();
    return { vx: Math.cos(a) * sp, vy: -Math.abs(Math.sin(a)) * sp - 0.2, d: Math.random() * 0.25, s: 1 + Math.random() * 2.5, white: i % 2 === 0 };
  });

  const off = story.onUpdate(() => { dirty = true; });

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!motion.visible) return;
    const ambient = motion.loopsOn && S.t < 1.8;
    if (ambient) { flowTime += dt * S.flow; dirty = true; }
    if (!dirty) return;
    dirty = false;
    words?.update();
    const inSeq = S.t < 2.95;
    canvas.style.opacity = '1';
    ctx.clearRect(0, 0, W, H);
    if (inSeq) {
      if (player) {
        const idx = Math.round(Math.min(1, S.t / 2.8) * (player.seq.frames - 1));
        const bmp = player.nearest(idx);
        if (bmp) {
          const k = Math.max(W / bmp.width, H / bmp.height);
          ctx.globalAlpha = 1 - Math.min(1, Math.max(0, (S.t - 2.72) / 0.18));
          ctx.drawImage(bmp, (W - bmp.width * k) / 2, (H - bmp.height * k) / 2, bmp.width * k, bmp.height * k);
          ctx.globalAlpha = 1;
        }
      } else {
        storm.draw(ctx, W, H, { t: S.t, flowTime, push: S.push, beam: S.beam, beamOn: S.beamOn, fall: S.fall, gather: S.gather, card: S.card, flash: S.flash, time: flowTime * 3 }, target);
      }
    }
    if (S.burst > 0.001 && S.burst < 0.999) {
      const env = document.querySelector('#s6 .envelope-2d') as HTMLElement;
      const r = env.getBoundingClientRect();
      const ox = r.left + r.width / 2, oy = r.top + r.height * 0.3;
      for (const p of parts) {
        const t = Math.min(1, Math.max(0, (S.burst - p.d) / 0.75));
        if (t <= 0 || t >= 1) continue;
        const e = 1 - Math.pow(1 - t, 3);
        const x = ox + p.vx * e * r.width * 0.9, y = oy + p.vy * e * r.height * 1.4;
        ctx.globalAlpha = (1 - t) * 0.9;
        ctx.fillStyle = p.white ? '#ffffff' : '#3BE8C4';
        ctx.beginPath();
        ctx.arc(x, y, p.s * (1 - t * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  };
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    off();
    window.removeEventListener('resize', measure);
    player?.dispose();
    words?.dispose();
    canvas.remove();
  };
}
