import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { hero, motion, now } from './state';
import type { Tier } from './state';
import type { Story } from './timeline';

const HighStage = lazy(() => import('./high/HighStage'));

export function App({ initialTier, story, debug }: { initialTier: Tier; story: Story | null; debug: boolean }) {
  const [tier, setTier] = useState<Tier>(initialTier);
  const [highFading, setHighFading] = useState(false);
  const [highMounted, setHighMounted] = useState(initialTier === 'high');

  const fallbackToMid = (reason: string) => {
    if (tier !== 'high') return;
    hero.switches.push({ t: now(), kind: 'tier', from: 'high', to: 'mid', reason });
    hero.tier = 'mid';
    document.documentElement.dataset.tier = 'mid';
    setTier('mid');
    setHighFading(true);
    setTimeout(() => setHighMounted(false), 900);
  };

  return (
    <>
      {highMounted && story && (
        <Suspense fallback={null}>
          <HighStage story={story} fading={highFading} onFallback={fallbackToMid} />
        </Suspense>
      )}
      {tier === 'mid' && story && <MidStage story={story} />}
      {tier !== 'low' && !motion.reduced && !motion.saveData && <PauseControl />}
      {debug && <DebugOverlay />}
    </>
  );
}

function MidStage({ story }: { story: Story }) {
  useEffect(() => {
    let dispose: (() => void) | undefined;
    let dead = false;
    import('./mid/stage2d').then((m) => {
      if (!dead) dispose = m.startMid(story);
    });
    return () => {
      dead = true;
      dispose?.();
    };
  }, [story]);
  return null;
}

const useMotion = () => useSyncExternalStore(motion.subscribe, () => motion.paused);

function PauseControl() {
  const paused = useMotion();
  return (
    <button
      type="button"
      className="pause-btn"
      aria-pressed={paused}
      aria-label={paused ? 'Play motion' : 'Pause motion'}
      title={paused ? 'Play motion' : 'Pause motion'}
      onClick={() => motion.set({ paused: !paused })}
    >
      {paused ? (
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4.5" width="4" height="15" rx="1.2" fill="currentColor" /><rect x="14" y="4.5" width="4" height="15" rx="1.2" fill="currentColor" /></svg>
      )}
    </button>
  );
}

function DebugOverlay() {
  const [text, setText] = useState('');
  useEffect(() => {
    const id = setInterval(() => {
      setText(
        [
          `fps     ${hero.fps.toFixed(0)}`,
          `tier    ${hero.tier}  (${hero.reason})`,
          `step    ${hero.step}`,
          `dpr     ${hero.dpr.toFixed(2)}`,
          `calls   ${hero.calls}  tris ${hero.triangles}`,
          `gpu     ${hero.renderer.slice(0, 64)}`,
          `assets  ${hero.assets.manifest ? 'manifest' : 'no manifest'}; placeholders: ${hero.assets.placeholders.join(', ') || 'none'}`,
          `paused  ${motion.paused}  loops ${motion.loopsOn}`,
          `switch  ${hero.switches.map((s) => `${s.from}->${s.to}`).join(' ')}`,
        ].join('\n'),
      );
    }, 250);
    return () => clearInterval(id);
  }, []);
  return <div className="debug" aria-hidden="true">{text}</div>;
}
