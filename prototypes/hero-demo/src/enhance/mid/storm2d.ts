// Canvas-2D version of s1-s3: the placeholder for the Blender frame sequence (mid tier) and for posters (low tier).
export type StormParams = { t: number; flowTime: number; push: number; beam: number; beamOn: number; fall: number; gather: number; card: number; flash: number; time: number };
export type Rect = { x: number; y: number; w: number; h: number };

type C = { x: number; y: number; z: number; fake: boolean; delay: number; seed: number; tri: { dx: number; dy: number; r: number }[] };

const SIGNAL = '59,232,196';
const DANGER = '255,59,78';

export function createStorm2D(n: number) {
  let s = 1234567;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const cards: C[] = Array.from({ length: n }, () => ({
    x: r() * 2 - 1, y: r() * 2 - 1, z: r(), fake: r() < 0.4, delay: r() * 0.4, seed: r(),
    tri: Array.from({ length: 5 }, () => ({ dx: r() * 2 - 1, dy: -r() * 0.6, r: (r() - 0.5) * 6 })),
  }));
  const order: { c: C; z: number }[] = cards.map((c) => ({ c, z: 0 }));
  // Pre-rendered card sprites (real, fake, verified): one drawImage per card per frame instead of paths and gradients.
  const sprite = (kind: 'real' | 'fake' | 'ok') => {
    const w = 192, h = 120, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d')!;
    x.beginPath();
    x.roundRect(2, 2, w - 4, h - 4, 14);
    const grd = x.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, kind === 'fake' ? 'rgba(70,30,48,0.96)' : 'rgba(40,48,82,0.96)');
    grd.addColorStop(1, 'rgba(12,15,28,0.96)');
    x.fillStyle = grd;
    x.fill();
    x.lineWidth = 3;
    x.strokeStyle = kind === 'fake' ? `rgba(${DANGER},0.75)` : kind === 'ok' ? `rgba(${SIGNAL},0.85)` : 'rgba(255,255,255,0.22)';
    x.stroke();
    x.fillStyle = 'rgba(255,255,255,0.5)';
    x.fillRect(w * 0.18, h * 0.28, w * 0.4, h * 0.08);
    x.fillStyle = 'rgba(255,255,255,0.22)';
    x.fillRect(w * 0.18, h * 0.48, w * 0.26, h * 0.06);
    return c;
  };
  const SPR = { real: sprite('real'), fake: sprite('fake'), ok: sprite('ok') };

  function draw(ctx: CanvasRenderingContext2D, W: number, H: number, p: StormParams, target: Rect) {
    ctx.clearRect(0, 0, W, H);
    const cx = W * (W > H ? 0.62 : 0.5), cy = H * (W > H ? 0.5 : 0.36);
    const base = Math.min(W, H) * (W > H ? 0.2 : 0.3);
    order.forEach((o) => { o.z = 1 - (((o.c.z + p.flowTime * 0.05 + p.push * 0.05) % 1) + 1) % 1; });
    order.sort((a, b) => b.z - a.z);
    const ge = (g: number) => (g < 0.5 ? 4 * g * g * g : 1 - Math.pow(-2 * g + 2, 3) / 2);
    for (const { c, z } of order) {
      const d = 0.55 + z * 5;
      let w = (base * 1.6) / d, h = base / d;
      let x = cx + (c.x * W * 0.62) / d * 1.4, y = cy + (c.y * H * 0.62) / d * 1.4;
      let alpha = Math.min(1, Math.max(0, 1.15 - z)) * Math.min(1, Math.max(0, (d - 0.7) / 0.6));
      const phase = x / W;
      const db = p.beam - phase;
      if (c.fake) {
        const post = Math.min(1, Math.max(0, (db - 0.1) / 0.6 + p.fall));
        if (post > 0) {
          if (post >= 1 || alpha <= 0.01) continue;
          ctx.save();
          ctx.globalAlpha = alpha * (1 - post);
          ctx.fillStyle = `rgba(${DANGER},0.25)`;
          ctx.strokeStyle = 'rgba(255,255,255,0.7)';
          for (const t of c.tri) {
            const tx = x + t.dx * w * (0.4 + post), ty = y + t.dy * h + post * post * H * 0.6;
            ctx.save();
            ctx.translate(tx, ty);
            ctx.rotate(t.r * post);
            ctx.beginPath();
            ctx.moveTo(-w * 0.18, -h * 0.2); ctx.lineTo(w * 0.2, -h * 0.05); ctx.lineTo(-w * 0.02, h * 0.25); ctx.closePath();
            ctx.fill(); ctx.stroke();
            ctx.restore();
          }
          ctx.restore();
          continue;
        }
      } else if (p.gather > 0) {
        const g = ge(Math.min(1, Math.max(0, (p.gather - c.delay) / 0.55)));
        x += (target.x + target.w / 2 - x) * g;
        y += (target.y + target.h / 2 - y) * g;
        w += (target.w - w) * g;
        h += (target.h - h) * g;
        alpha = alpha + (1 - alpha) * g;
        alpha *= 1 - Math.min(1, Math.max(0, (p.card - 0.4) / 0.4));
      }
      if (alpha <= 0.01) continue;
      const flick = c.fake && Math.sin(p.time * 23 + c.seed * 50) > 0.55;
      const scan = Math.exp(-Math.pow(db * 15, 2)) * p.beamOn;
      const verified = !c.fake && (scan > 0.05 || (db > 0 && p.beamOn + p.gather > 0));
      ctx.save();
      ctx.globalAlpha = alpha * (flick ? 1 : c.fake ? 0.85 : 1);
      ctx.translate(x + (flick ? (c.seed - 0.5) * w * 0.12 : 0), y);
      ctx.drawImage(c.fake ? SPR.fake : verified ? SPR.ok : SPR.real, -w / 2, -h / 2, w, h);
      if (c.fake && db > 0 && db < 0.12) {
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = Math.max(1, h * 0.015);
        for (let k = 0; k < 6; k++) { const a = k * 1.05 + c.seed; ctx.beginPath(); ctx.moveTo(w * 0.24, -h * 0.12); ctx.lineTo(w * 0.24 + Math.cos(a) * w * db * 4, -h * 0.12 + Math.sin(a) * h * db * 4); ctx.stroke(); }
      }
      ctx.restore();
    }
    // the fused card
    if (p.card > 0.01) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, p.card * 1.3) * (1 - Math.min(1, Math.max(0, (p.t - 2.76) / 0.12)));
      ctx.beginPath();
      ctx.roundRect(target.x, target.y, target.w, target.h, target.h * 0.11);
      const g = ctx.createLinearGradient(target.x, target.y, target.x + target.w, target.y + target.h);
      g.addColorStop(0, 'rgba(60,72,110,0.92)');
      g.addColorStop(1, 'rgba(14,18,32,0.94)');
      ctx.fillStyle = g;
      ctx.shadowColor = `rgba(${SIGNAL},0.35)`;
      ctx.shadowBlur = 40;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.stroke();
      ctx.restore();
    }
    // beam
    if (p.beamOn > 0.01) {
      const bx = p.beam * W;
      const g = ctx.createLinearGradient(bx - W * 0.08, 0, bx + W * 0.02, 0);
      g.addColorStop(0, 'rgba(59,232,196,0)');
      g.addColorStop(0.8, `rgba(59,232,196,${0.18 * p.beamOn})`);
      g.addColorStop(1, 'rgba(59,232,196,0)');
      ctx.fillStyle = g;
      ctx.fillRect(bx - W * 0.08, 0, W * 0.1, H);
      ctx.fillStyle = `rgba(255,255,255,${0.85 * p.beamOn})`;
      ctx.fillRect(bx - 1, 0, 2, H);
    }
    if (p.flash > 0.01) {
      const fx = target.x + target.w / 2, fy = target.y + target.h / 2;
      const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, target.w * 1.2);
      g.addColorStop(0, `rgba(230,255,248,${0.8 * p.flash})`);
      g.addColorStop(1, 'rgba(230,255,248,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
  }
  return { draw };
}
