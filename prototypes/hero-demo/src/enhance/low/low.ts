// Low tier and reduced motion: posters and stills with opacity fades only. No scrubbing, parallax or loops.
import { hero, isMobileLayout } from '../state';
import { loadManifest, imageUrl } from '../manifest';
import { createStorm2D } from '../mid/storm2d';

const POSTER_STATE = [
  { t: 0.4, beam: -0.2, beamOn: 0, fall: 0, gather: 0, card: 0, flash: 0, push: 2 },
  { t: 1.3, beam: 0.55, beamOn: 1, fall: 0, gather: 0, card: 0, flash: 0, push: 6 },
  { t: 2.3, beam: 1.3, beamOn: 0, fall: 1, gather: 0.75, card: 0.6, flash: 0, push: 6 },
];

export function startLow() {
  const host = document.getElementById('stage')!;
  const mobile = isMobileLayout();
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const W = window.innerWidth, H = window.innerHeight;
  // Posters are drawn into canvases: canvases are never LCP candidates, so the headline stays the LCP element.
  const layers = POSTER_STATE.map(() => {
    const c = document.createElement('canvas');
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    c.style.opacity = '0';
    c.style.transition = 'opacity 600ms cubic-bezier(0.2, 0, 0, 1)';
    host.appendChild(c);
    return c;
  });
  const storm = createStorm2D(mobile ? 50 : 90);
  const card = document.querySelector('#s4 .example-card') as HTMLElement;
  const cr = card.getBoundingClientRect(), sr = document.getElementById('s4')!.getBoundingClientRect();
  const target = { x: cr.left, y: cr.top - sr.top, w: cr.width, h: cr.height };

  const drawProcedural = (k: number) => {
    const ctx = layers[k].getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    storm.draw(ctx, W, H, { ...POSTER_STATE[k], flowTime: 0, time: 0 }, target);
  };

  loadManifest().then(async (m) => {
    hero.assets.manifest = Boolean(m);
    const placeholders: string[] = [];
    for (let k = 0; k < 3; k++) {
      const p = m?.posters?.[`poster-${k + 1}`];
      const base = p ? (mobile ? p.mobile : p.desktop) : undefined;
      if (base) {
        try {
          const blob = await (await fetch(await imageUrl(base, p!.formats))).blob();
          const bmp = await createImageBitmap(blob);
          const ctx = layers[k].getContext('2d')!;
          const s = Math.max(layers[k].width / bmp.width, layers[k].height / bmp.height);
          ctx.drawImage(bmp, (layers[k].width - bmp.width * s) / 2, (layers[k].height - bmp.height * s) / 2, bmp.width * s, bmp.height * s);
          bmp.close();
          continue;
        } catch { /* fall through */ }
      }
      placeholders.push(`poster-${k + 1}`);
      drawProcedural(k);
    }
    const env = m?.stills?.envelope;
    if (env) {
      const holder = document.querySelector('#s6 .envelope-2d') as HTMLElement;
      const img = new Image();
      img.alt = '';
      img.src = await imageUrl(env.path, env.formats);
      img.style.cssText = 'position:absolute;inset:-10% -5%;width:110%;height:auto;';
      holder.querySelectorAll('span').forEach((s) => ((s as HTMLElement).style.display = 'none'));
      holder.appendChild(img);
    } else placeholders.push('envelope still');
    hero.assets.placeholders = placeholders;
    show(current);
  });

  let current = 0;
  const show = (k: number) => layers.forEach((c, i) => (c.style.opacity = i === k ? '1' : '0'));
  // Poster per beat; s4-s6 are DOM content, so the posters fade away there.
  const beats = Array.from(document.querySelectorAll<HTMLElement>('.beat'));
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const i = beats.indexOf(e.target as HTMLElement);
      current = i < 3 ? i : -1;
      show(current);
    }
  }, { rootMargin: '-45% 0px -45% 0px' });
  beats.forEach((b) => io.observe(b));

  // Neighbouring beats share the screen briefly (long sticky tracks), so only the current beat's copy is shown.
  // Opacity fades only; s1 is visible from the first paint (it is the LCP element).
  const blocks = beats.map((b) => [b.querySelector('.copy'), ...b.querySelectorAll('.visual')].filter(Boolean) as HTMLElement[]);
  blocks.forEach((els) => els.forEach((e) => { e.style.transition = 'opacity 450ms cubic-bezier(0.2, 0, 0, 1)'; }));
  const starts = [0, 0.8, 1.8, 2.8, 3.6, 4.6];
  let shown = -1;
  const onScroll = () => {
    const story = document.getElementById('story')!;
    const total = story.offsetHeight - window.innerHeight;
    const t = (window.scrollY / Math.max(1, total)) * 6;
    let k = 0;
    for (let i = 0; i < 6; i++) if (t >= starts[i] - 0.12) k = i;
    if (k === shown) return;
    shown = k;
    blocks.forEach((els, i) => els.forEach((e) => { e.style.opacity = i === k ? '1' : '0'; e.style.pointerEvents = i === k ? '' : 'none'; }));
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}
