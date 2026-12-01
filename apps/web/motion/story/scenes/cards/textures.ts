/**
 * Canvas-drawn textures for the glass job cards: a 4x4 atlas of skeleton cards (shapes only: no
 * words, no logos, no brands) and the 2x2 stamp atlas for the noise (c2). White ink on
 * transparent; the shader colours it. Drawn at runtime, nothing downloaded.
 */
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from "three";
import { rng } from "../../engine/math";

export const STAMPS = ["EXPIRED", "REPOSTED", "PAY TO APPLY", "NO REPLY"] as const;

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext("2d")! };
}

function texture(c: HTMLCanvasElement) {
  const t = new CanvasTexture(c);
  t.colorSpace = NoColorSpace;
  t.anisotropy = 4;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

function pill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
}

function skeleton(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
) {
  const r = rng(seed * 7919 + 13);
  const pad = w * 0.08;
  const logo = h * 0.22;
  ctx.save();
  // A faint inner panel, so the face reads as a card through the glass.
  ctx.beginPath();
  ctx.roundRect(x + w * 0.035, y + h * 0.055, w * 0.93, h * 0.89, h * 0.08);
  ctx.fillStyle = "rgba(255,255,255,0.05)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // An abstract logo tile (a shape, never a mark).
  const lx = x + pad;
  const ly = y + pad * 1.05;
  ctx.beginPath();
  ctx.roundRect(lx, ly, logo, logo, logo * 0.28);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.lineWidth = Math.max(2, logo * 0.09);
  const cx = lx + logo / 2;
  const cy = ly + logo / 2;
  ctx.beginPath();
  const kind = seed % 4;
  if (kind === 0) ctx.arc(cx, cy, logo * 0.22, 0, Math.PI * 2);
  else if (kind === 1) {
    ctx.moveTo(cx, cy - logo * 0.24);
    ctx.lineTo(cx + logo * 0.22, cy + logo * 0.18);
    ctx.lineTo(cx - logo * 0.22, cy + logo * 0.18);
    ctx.closePath();
  } else if (kind === 2) ctx.roundRect(cx - logo * 0.2, cy - logo * 0.2, logo * 0.4, logo * 0.4, 3);
  else ctx.arc(cx, cy, logo * 0.24, 0, Math.PI * 2);
  if (kind === 3) ctx.stroke();
  else ctx.fill();
  // Title and company lines.
  const tx = lx + logo + pad * 0.6;
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  pill(ctx, tx, ly + logo * 0.06, w * (0.36 + r() * 0.2), h * 0.08);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.42)";
  pill(ctx, tx, ly + logo * 0.62, w * (0.2 + r() * 0.14), h * 0.055);
  ctx.fill();
  // Divider.
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fillRect(x + pad, y + h * 0.5, w - pad * 2, 2);
  // Chips.
  let px = x + pad;
  for (let i = 0; i < 3; i++) {
    const cw = w * (0.13 + r() * 0.08);
    pill(ctx, px, y + h * 0.6, cw, h * 0.12);
    ctx.fillStyle = "rgba(255,255,255,0.1)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.4)";
    ctx.lineWidth = 2;
    ctx.stroke();
    px += cw + w * 0.025;
  }
  // Freshness line and dot.
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  pill(ctx, x + pad, y + h * 0.82, w * (0.2 + r() * 0.1), h * 0.06);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + w - pad - h * 0.04, y + h * 0.85, h * 0.035, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fill();
  ctx.restore();
}

let skeletonCache: CanvasTexture | null = null;
/** 4x4 skeleton cards, each cell 1.6:1 like the card. Row 0 is the canvas top (v near 1). */
export function skeletonAtlas(): CanvasTexture {
  if (skeletonCache) return skeletonCache;
  const cw = 256;
  const ch = 160;
  const { c, ctx } = canvas(cw * 4, ch * 4);
  for (let i = 0; i < 16; i++) skeleton(ctx, (i % 4) * cw, Math.floor(i / 4) * ch, cw, ch, i);
  skeletonCache = texture(c);
  return skeletonCache;
}

let stampPromise: Promise<CanvasTexture> | null = null;
/** 2x2 rubber stamps (STAMPS order), each cell 2:1, white ink with a worn edge. */
export function stampAtlas(): Promise<CanvasTexture> {
  if (stampPromise) return stampPromise;
  stampPromise = (async () => {
    await document.fonts?.ready;
    const family = getComputedStyle(document.body).fontFamily || "sans-serif";
    const cw = 512;
    const ch = 256;
    const { c, ctx } = canvas(cw * 2, ch * 2);
    const r = rng(42);
    STAMPS.forEach((word, i) => {
      const x = (i % 2) * cw;
      const y = Math.floor(i / 2) * ch;
      ctx.save();
      ctx.strokeStyle = "#fff";
      ctx.fillStyle = "#fff";
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.roundRect(x + 22, y + 34, cw - 44, ch - 68, 22);
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(x + 40, y + 52, cw - 80, ch - 104, 12);
      ctx.stroke();
      let size = 96;
      do {
        ctx.font = `800 ${size}px ${family}`;
        size -= 4;
      } while (ctx.measureText(word).width > cw - 120 && size > 30);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(word, x + cw / 2, y + ch / 2 + 4);
      // Worn rubber: knock out specks and a few dry streaks.
      ctx.globalCompositeOperation = "destination-out";
      for (let k = 0; k < 420; k++) {
        const sx = x + 20 + r() * (cw - 40);
        const sy = y + 30 + r() * (ch - 60);
        ctx.globalAlpha = 0.35 + r() * 0.65;
        ctx.beginPath();
        ctx.arc(sx, sy, 0.8 + r() * 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 0.5;
      for (let k = 0; k < 5; k++) {
        const sy = y + 50 + r() * (ch - 100);
        ctx.fillRect(x + r() * cw * 0.6, sy, cw * (0.2 + r() * 0.4), 2 + r() * 3);
      }
      ctx.restore();
    });
    return texture(c);
  })();
  return stampPromise;
}
