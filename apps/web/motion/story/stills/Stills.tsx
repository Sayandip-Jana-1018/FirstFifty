"use client";

import { useEffect, useRef } from "react";
import type { Tier } from "../contract";
import { S } from "../engine/beats";
import type { Clock } from "../engine/clock";
import { rng, seg } from "../engine/math";
import { hero, motion } from "../engine/state";

/**
 * Mid and low tiers: stills of the real-time scenes (captured from the high tier by
 * scripts/hero/posters.mjs) over the LiquidWorld's CSS poster, drawn into a 2D canvas (a canvas
 * is never an LCP candidate). Mid adds a slow push-in, a 2D card rain and the stamps' red flash;
 * low and reduced motion get crossfades only. Part 2 adds the Blender frame sequences for mid.
 */

type Poster = { id: string; at: (t: number) => number; push: (t: number) => number };

/** Poster weights over story time (crossfades at the chapter seams). */
export const POSTERS: Poster[] = [
  { id: "c0", at: (t) => 1 - seg(t, 0.55, 1.1), push: (t) => seg(t, 0, 1) },
  { id: "c1", at: (t) => seg(t, 0.55, 1.1) * (1 - seg(t, 2.2, 2.7)), push: (t) => seg(t, 1, 2.5) },
  { id: "c2", at: (t) => seg(t, 2.2, 2.7) * (1 - seg(t, 4.0, 4.4)), push: (t) => seg(t, 2.5, 4) },
];

const STAMP_AT = [0.2, 0.34, 0.48, 0.62];

function cardSprite(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 160;
  c.height = 100;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 160, 100);
  g.addColorStop(0, "rgba(190,200,255,0.32)");
  g.addColorStop(1, "rgba(120,130,230,0.14)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(1, 1, 158, 98, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(235,240,255,0.7)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath();
  ctx.roundRect(14, 14, 22, 22, 6);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(44, 16, 74, 8, 4);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.beginPath();
  ctx.roundRect(44, 29, 46, 6, 3);
  ctx.roundRect(14, 60, 30, 11, 5.5);
  ctx.roundRect(50, 60, 34, 11, 5.5);
  ctx.roundRect(14, 80, 40, 6, 3);
  ctx.fill();
  return c;
}

export default function Stills({
  clock,
  tier,
  mobile,
}: {
  clock: Clock;
  tier: Tier;
  mobile: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const lively = tier === "mid" && !motion.reduced;
    const size = mobile ? "mobile" : "desktop";
    const images = new Map<string, ImageBitmap | null>();
    const sprite = cardSprite();
    const r = rng(9);
    const drops = Array.from({ length: mobile ? 14 : 26 }, () => ({
      x: r(),
      y: r(),
      v: 0.05 + r() * 0.06,
      s: 0.5 + r() * 0.7,
      a: r() * 6.28,
      w: (r() - 0.5) * 0.8,
    }));
    let W = 0;
    let H = 0;
    let dpr = 1;
    let frame = 0;
    let last = performance.now();
    let prevStamp = S.stamp;
    let flashAt = -1e9;
    let dead = false;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    };

    const load = (id: string) => {
      if (images.has(id)) return;
      images.set(id, null);
      fetch(`/hero/posters/${id}-${size}.webp`)
        .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(String(res.status)))))
        .then((blob) => createImageBitmap(blob))
        .then((bmp) => {
          if (dead) return bmp.close();
          images.set(id, bmp);
          draw();
        })
        .catch(() => {
          /* no poster yet: the liquid and the copy carry the chapter */
        });
    };

    const draw = () => {
      frame = 0;
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = clock.time();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      for (const p of POSTERS) {
        const w = p.at(t);
        if (w > 0 || p.at(t + 1) > 0) load(p.id);
        const img = images.get(p.id);
        if (!img || w <= 0.001) continue;
        const scale = Math.max(W / img.width, H / img.height) * (lively ? 1 + 0.07 * p.push(t) : 1);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.globalAlpha = w;
        ctx.drawImage(
          img,
          (W - dw) / 2,
          (H - dh) / 2 - (lively ? p.push(t) * H * 0.02 : 0),
          dw,
          dh,
        );
      }
      ctx.globalAlpha = 1;

      if (lively && S.rain > 0.01) {
        const run = motion.loopsOn ? dt * S.timeScale : 0;
        const red = S.red;
        for (const d of drops) {
          d.y += d.v * run;
          d.a += d.w * run;
          if (d.y > 1.15) {
            d.y = -0.15;
            d.x = Math.random();
          }
          const cw = (mobile ? 70 : 110) * d.s;
          ctx.save();
          ctx.globalAlpha = S.rain * 0.75;
          ctx.translate(d.x * W, d.y * H);
          ctx.rotate(Math.sin(d.a) * 0.6);
          ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(d.a)));
          ctx.drawImage(sprite, -cw / 2, -cw * 0.31, cw, cw * 0.625);
          if (red > 0.05) {
            ctx.globalCompositeOperation = "source-atop";
            ctx.fillStyle = `rgba(255,60,80,${red * 0.45})`;
            ctx.fillRect(-cw / 2, -cw * 0.31, cw, cw * 0.625);
            ctx.globalCompositeOperation = "source-over";
          }
          ctx.restore();
        }
      }

      // The stamps: a red flash as each one lands.
      for (const at of STAMP_AT) if (prevStamp < at && S.stamp >= at) flashAt = now;
      prevStamp = S.stamp;
      const flash = lively ? Math.exp(-(now - flashAt) / 160) : 0;
      if (flash > 0.01) {
        const g = ctx.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, Math.max(W, H) * 0.7);
        g.addColorStop(0, `rgba(255,59,78,${0.4 * flash})`);
        g.addColorStop(1, "rgba(255,59,78,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
      if ((lively && S.rain > 0.01 && motion.loopsOn) || flash > 0.01) request();
    };
    const request = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };

    resize();
    canvas.dataset.on = "";
    canvas.parentElement?.setAttribute("data-on", "");
    hero.slots = ["stills"];
    const offClock = clock.subscribe(request);
    const offMotion = motion.subscribe(request);
    const onResize = () => {
      resize();
      request();
    };
    window.addEventListener("resize", onResize);
    request();
    return () => {
      dead = true;
      offClock();
      offMotion();
      window.removeEventListener("resize", onResize);
      if (frame) cancelAnimationFrame(frame);
      images.forEach((b) => b?.close());
    };
  }, [clock, tier, mobile]);

  return (
    <div className="ffs-stage">
      <canvas ref={ref} aria-hidden="true" />
    </div>
  );
}
