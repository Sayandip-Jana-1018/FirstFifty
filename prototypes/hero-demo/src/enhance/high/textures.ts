// Procedural canvas textures: skeleton job cards (no words, no brands), the hero card faces,
// the offer letter and the display-word atlas. All drawn at runtime, nothing downloaded.
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, SRGBColorSpace, Texture } from 'three';
import { WORDS, drawWord } from '../words';

const SIGNAL = '#3BE8C4';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext('2d')! };
}
function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function tex(c: HTMLCanvasElement, srgb: boolean, aniso = 4): Texture {
  const t = new CanvasTexture(c);
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.anisotropy = aniso;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

function rand(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** One skeleton job card in a w x h box. */
function skeleton(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number, crisp = false) {
  const r = rand(seed * 7919 + 13);
  const hue = [228, 236, 214, 250][seed % 4];
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, `hsla(${hue}, 38%, ${crisp ? 22 : 20}%, 1)`);
  g.addColorStop(1, `hsla(${hue + 10}, 40%, ${crisp ? 9 : 8}%, 1)`);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  // diagonal light streak
  const s = ctx.createLinearGradient(x, y, x + w * 0.7, y + h);
  s.addColorStop(0, 'rgba(255,255,255,0.10)');
  s.addColorStop(0.35, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = s;
  ctx.fillRect(x, y, w, h);

  const pad = w * 0.075;
  const logo = h * 0.2;
  // abstract logo tile (shape only, never a mark)
  rr(ctx, x + pad, y + pad, logo, logo, logo * 0.28);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = Math.max(1.5, logo * 0.08);
  const cx = x + pad + logo / 2, cy = y + pad + logo / 2;
  const kind = seed % 4;
  ctx.beginPath();
  if (kind === 0) ctx.arc(cx, cy, logo * 0.22, 0, Math.PI * 2);
  else if (kind === 1) { ctx.moveTo(cx, cy - logo * 0.24); ctx.lineTo(cx + logo * 0.22, cy + logo * 0.18); ctx.lineTo(cx - logo * 0.22, cy + logo * 0.18); ctx.closePath(); }
  else if (kind === 2) ctx.roundRect(cx - logo * 0.2, cy - logo * 0.2, logo * 0.4, logo * 0.4, logo * 0.08);
  else { ctx.arc(cx, cy, logo * 0.23, 0, Math.PI * 2); ctx.moveTo(cx + logo * 0.1, cy); ctx.arc(cx, cy, logo * 0.1, 0, Math.PI * 2); }
  kind === 3 ? ctx.stroke() : ctx.fill();

  const tx = x + pad + logo + pad * 0.6;
  const bar = (bx: number, by: number, bw: number, bh: number, a: number) => { rr(ctx, bx, by, bw, bh, bh / 2); ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fill(); };
  bar(tx, y + pad + logo * 0.08, w * (0.36 + r() * 0.18), h * 0.075, 0.62);
  bar(tx, y + pad + logo * 0.62, w * (0.2 + r() * 0.12), h * 0.05, 0.3);
  // divider
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(x + pad, y + h * 0.5, w - pad * 2, Math.max(1, h * 0.008));
  // chips
  let px = x + pad;
  for (let i = 0; i < 3; i++) {
    const cw = w * (0.13 + r() * 0.08);
    rr(ctx, px, y + h * 0.6, cw, h * 0.11, h * 0.055);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = Math.max(1, h * 0.008);
    ctx.stroke();
    px += cw + w * 0.025;
  }
  bar(x + pad, y + h * 0.82, w * (0.18 + r() * 0.1), h * 0.055, 0.4);
  ctx.beginPath();
  ctx.arc(x + w - pad - h * 0.03, y + h * 0.845, h * 0.028, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fill();
}

/** 4x4 atlas of skeleton cards; each cell has the card's 1.6:1 aspect. Display-space colours (custom shader). */
export function makeAtlas(width: number): Texture {
  const cw = width / 4, ch = cw / 1.6;
  const { c, ctx } = canvas(width, ch * 4);
  for (let i = 0; i < 16; i++) skeleton(ctx, (i % 4) * cw, Math.floor(i / 4) * ch, cw, ch, i);
  const t = tex(c, false);
  t.flipY = false; // row 0 at v = 0 in the shader
  return t;
}

/** Inset content panel of the hero card front: skeleton plus the verified badge. Transparent margin shows the glass. */
export function makeCardFront(w: number): Texture {
  const h = Math.round(w / 1.6);
  const { c, ctx } = canvas(w, h);
  const m = w * 0.045;
  ctx.save();
  rr(ctx, m, m, w - 2 * m, h - 2 * m, w * 0.04);
  ctx.clip();
  skeleton(ctx, m, m, w - 2 * m, h - 2 * m, 5, true);
  ctx.restore();
  ctx.globalAlpha = 1;
  // verified badge
  const bx = w - m - w * 0.09, by = m + w * 0.075, br = w * 0.034;
  ctx.beginPath();
  ctx.arc(bx, by, br, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(59,232,196,0.16)';
  ctx.fill();
  ctx.lineWidth = w * 0.006;
  ctx.strokeStyle = SIGNAL;
  ctx.shadowColor = SIGNAL;
  ctx.shadowBlur = w * 0.02;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(bx - br * 0.42, by + br * 0.02);
  ctx.lineTo(bx - br * 0.1, by + br * 0.36);
  ctx.lineTo(bx + br * 0.46, by - br * 0.32);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.shadowBlur = 0;
  // hairline
  rr(ctx, m, m, w - 2 * m, h - 2 * m, w * 0.04);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = Math.max(1.5, w * 0.002);
  ctx.stroke();
  return tex(c, true, 8);
}

/** The example card back (the copy from the contract). */
export function makeCardBack(w: number): Texture {
  const h = Math.round(w / 1.6);
  const { c, ctx } = canvas(w, h);
  const m = w * 0.045;
  rr(ctx, m, m, w - 2 * m, h - 2 * m, w * 0.04);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, 'rgba(24,30,54,0.94)');
  g.addColorStop(1, 'rgba(8,10,20,0.96)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = Math.max(1.5, w * 0.002);
  ctx.stroke();
  const L = m + w * 0.06;
  const U = (v: number) => v * w;
  // "Example" tag
  ctx.font = `600 ${U(0.028)}px Inter, "Inter Fallback", sans-serif`;
  ctx.letterSpacing = `${U(0.002)}px`;
  const tag = 'EXAMPLE';
  const tw = ctx.measureText(tag).width + U(0.04);
  rr(ctx, L, m + U(0.055), tw, U(0.05), U(0.025));
  ctx.fillStyle = 'rgba(59,232,196,0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(59,232,196,0.6)';
  ctx.lineWidth = U(0.0018);
  ctx.stroke();
  ctx.fillStyle = '#9CF2DE';
  ctx.textBaseline = 'middle';
  ctx.fillText(tag, L + U(0.02), m + U(0.081));
  ctx.textBaseline = 'alphabetic';
  ctx.letterSpacing = '0px';
  // title
  ctx.fillStyle = '#F2F5FA';
  ctx.font = `700 ${U(0.062)}px "Bricolage Grotesque", "Display Fallback", sans-serif`;
  ctx.letterSpacing = `${-U(0.0015)}px`;
  ctx.fillText('Backend Engineer', L, h * 0.45);
  ctx.font = `500 ${U(0.042)}px "Bricolage Grotesque", "Display Fallback", sans-serif`;
  ctx.fillStyle = '#C9D0DE';
  ctx.fillText('· Java, Spring Boot', L, h * 0.45 + U(0.06));
  ctx.letterSpacing = '0px';
  // meta
  ctx.font = `500 ${U(0.035)}px Inter, "Inter Fallback", sans-serif`;
  ctx.fillStyle = '#AAB2C5';
  ctx.fillText('Bengaluru', L, h * 0.735);
  ctx.beginPath();
  ctx.arc(L + U(0.01), h * 0.835 - U(0.011), U(0.01), 0, Math.PI * 2);
  ctx.fillStyle = SIGNAL;
  ctx.shadowColor = SIGNAL;
  ctx.shadowBlur = U(0.012);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#F2F5FA';
  ctx.fillText('posted 4 min ago', L + U(0.034), h * 0.835);
  // match
  ctx.textAlign = 'right';
  ctx.font = `700 ${U(0.1)}px "Bricolage Grotesque", "Display Fallback", sans-serif`;
  ctx.fillStyle = SIGNAL;
  ctx.shadowColor = 'rgba(59,232,196,0.5)';
  ctx.shadowBlur = U(0.02);
  ctx.fillText('96%', w - L, h * 0.76);
  ctx.shadowBlur = 0;
  ctx.font = `600 ${U(0.034)}px Inter, "Inter Fallback", sans-serif`;
  ctx.fillStyle = '#C9F7EC';
  ctx.fillText('match', w - L, h * 0.76 + U(0.05));
  ctx.textAlign = 'left';
  return tex(c, true, 8);
}

export function makeLetter(w: number): Texture {
  const h = Math.round(w * (0.82 / 1.3));
  const { c, ctx } = canvas(w, h);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#FBFCFE');
  g.addColorStop(1, '#E7ECF4');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const p = w * 0.08;
  ctx.fillStyle = 'rgba(30,40,70,0.75)';
  ctx.beginPath();
  ctx.roundRect(p, p, w * 0.42, h * 0.07, h * 0.035);
  ctx.fill();
  ctx.fillStyle = 'rgba(30,40,70,0.18)';
  for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.roundRect(p, p + h * (0.2 + i * 0.1), w * (i === 5 ? 0.45 : 0.84 - (i % 2) * 0.1), h * 0.035, h * 0.018); ctx.fill(); }
  ctx.beginPath();
  ctx.arc(w - p - h * 0.08, p + h * 0.06, h * 0.07, 0, Math.PI * 2);
  ctx.strokeStyle = SIGNAL;
  ctx.lineWidth = h * 0.012;
  ctx.stroke();
  return tex(c, true, 4);
}

/** Six display words stacked in rows (row k holds WORDS[k]). White with a vertical alpha gradient. */
export function makeWordsAtlas(width: number): { texture: Texture; rowAspect: number } {
  const rowH = Math.round(width * 0.25);
  const { c, ctx } = canvas(width, rowH * WORDS.length);
  WORDS.forEach((wd, k) => drawWord(ctx, wd, 0, k * rowH, width, rowH));
  const t = tex(c, false, 4);
  t.flipY = false;
  return { texture: t, rowAspect: width / rowH };
}
