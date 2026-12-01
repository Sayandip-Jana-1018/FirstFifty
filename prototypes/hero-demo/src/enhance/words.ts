// Huge display words layered behind the hero object. Drawn into canvases (never LCP candidates).
// The high tier puts them into the WebGL scene (so the glass refracts them); mid uses a DOM layer of 2D canvases.
import { S } from './state';
import { LABELS } from './labels';

export const WORDS = ['NOISE', 'SIGNAL', 'SOURCE', 'MATCH', 'FACTS', 'FIFTY'] as const;

export async function fontsReady() {
  try {
    await Promise.race([
      Promise.all([document.fonts.load('800 200px "Bricolage Grotesque"'), document.fonts.load('italic 400 40px "Instrument Serif"'), document.fonts.load('600 40px "Inter"')]),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  } catch {
    /* fall back to the metric-matched fallback faces */
  }
}

/** Draws one word filling a w x h box: a soft vertical gradient fill and a faint hairline. */
export function drawWord(ctx: CanvasRenderingContext2D, word: string, x: number, y: number, w: number, h: number) {
  let size = h * 0.92;
  ctx.font = `800 ${size}px "Bricolage Grotesque", "Display Fallback", system-ui, sans-serif`;
  ctx.letterSpacing = `${-0.045 * size}px`;
  const mw = ctx.measureText(word).width;
  if (mw > w * 0.98) {
    size *= (w * 0.98) / mw;
    ctx.font = `800 ${size}px "Bricolage Grotesque", "Display Fallback", system-ui, sans-serif`;
    ctx.letterSpacing = `${-0.045 * size}px`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const base = y + h * 0.5 + size * 0.36;
  const g = ctx.createLinearGradient(0, base - size * 0.75, 0, base + size * 0.05);
  g.addColorStop(0, 'rgba(242,245,250,1)');
  g.addColorStop(1, 'rgba(242,245,250,0.18)');
  ctx.fillStyle = g;
  ctx.fillText(word, x + w / 2, base);
}

/** Mid tier: one small canvas per word in #words, crossfaded and drifted by the timeline value S.word. */
export function mountDomWords(): { update: () => void; dispose: () => void } {
  const host = document.getElementById('words')!;
  const dpr = Math.min(devicePixelRatio || 1, 1.5);
  const els = WORDS.map((word) => {
    const c = document.createElement('canvas');
    const cssW = Math.min(window.innerWidth * 0.96, 1500);
    const cssH = cssW * 0.3;
    c.width = Math.round(cssW * dpr);
    c.height = Math.round(cssH * dpr);
    c.style.width = `${cssW}px`;
    c.style.height = `${cssH}px`;
    c.style.marginLeft = `${-cssW / 2}px`;
    c.style.marginTop = `${-cssH / 2}px`;
    // Large glyph rasterisation is slow: draw one word per idle slot.
    const draw = () => { const ctx = c.getContext('2d')!; ctx.scale(dpr, dpr); drawWord(ctx, word, 0, 0, cssW, cssH); };
    if ('requestIdleCallback' in window) requestIdleCallback(draw, { timeout: 2000 }); else setTimeout(draw, 50);
    host.appendChild(c);
    return c;
  });
  let last = '';
  const update = () => {
    const key = `${S.word.toFixed(3)}|${S.t.toFixed(3)}`;
    if (key === last) return;
    last = key;
    els.forEach((el, k) => {
      const a = Math.max(0, 1 - Math.abs(S.word - k) * 1.6);
      const drift = (S.t - LABELS[k] - 0.4) * -3; // vw
      el.style.opacity = String(a * 0.12);
      el.style.transform = `translate3d(${drift}vw, 0, 0) scale(${1 + (1 - a) * 0.06})`;
    });
  };
  update();
  return { update, dispose: () => els.forEach((e) => e.remove()) };
}
