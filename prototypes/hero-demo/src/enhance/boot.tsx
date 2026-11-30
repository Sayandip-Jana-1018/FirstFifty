import { createRoot } from 'react-dom/client';
import { decideTier } from './tier';
import { hero, motion, isMobileLayout, query, now } from './state';
import type { Tier } from './state';
import { App } from './App';

function wireForm() {
  const form = document.getElementById('waitlist') as HTMLFormElement | null;
  const note = document.getElementById('waitlist-note');
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (note) note.textContent = 'Demo only: nothing was sent. The waitlist opens soon.';
  });
}

// Each boot phase runs in its own idle slot, so no single task blocks input for long.
const idle = () => new Promise<void>((r) => ('requestIdleCallback' in window ? requestIdleCallback(() => r(), { timeout: 600 }) : setTimeout(r, 16)));

export async function boot() {
  wireForm();
  const d = await decideTier();
  await idle();
  hero.tier = d.tier;
  hero.reason = d.reason;
  hero.renderer = d.renderer;
  hero.gpuTier = d.gpuTier;
  hero.switches.push({ t: now(), kind: 'tier', from: 'static', to: d.tier, reason: d.reason });
  const html = document.documentElement;
  html.dataset.tier = d.tier;
  if (!isMobileLayout()) html.classList.add('bg-drift');

  const io = new IntersectionObserver(([entry]) => motion.set({ storyInView: entry.isIntersecting }));
  io.observe(document.getElementById('story')!);

  let story: import('./timeline').Story | null = null;
  if (d.tier !== 'low') {
    const { buildStory } = await import('./timeline');
    await idle();
    story = buildStory();
    await idle();
    // Test hook for the probes: jump to a timeline time without smoothing.
    const st = story;
    (window as unknown as { __heroGo: (t: number) => void }).__heroGo = (t: number) => {
      const y = st.trigger.start + (st.trigger.end - st.trigger.start) * (t / 6);
      if (st.lenis) st.lenis.scrollTo(y, { immediate: true, force: true });
      else window.scrollTo(0, y);
    };
  } else {
    const { startLow } = await import('./low/low');
    startLow();
  }
  motion.set({});
  html.classList.add('booted');

  const host = document.createElement('div');
  host.id = 'enhance-root';
  document.body.appendChild(host);
  createRoot(host).render(<App initialTier={d.tier as Tier} story={story} debug={query.get('debug') === '1'} />);
}
