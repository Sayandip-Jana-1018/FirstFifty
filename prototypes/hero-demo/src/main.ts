// Entry. Nothing here blocks the first paint: the story is static HTML and CSS.
// After `load` and an idle slot we decide the tier and import the enhancements.
const start = () => {
  import('./enhance/boot').then((m) => m.boot()).catch((err) => console.error('[hero] enhancement failed', err));
};
const whenIdle = (cb: () => void) => {
  if ('requestIdleCallback' in window) window.requestIdleCallback(cb, { timeout: 1500 });
  else setTimeout(cb, 120);
};
if (document.readyState === 'complete') whenIdle(start);
else window.addEventListener('load', () => whenIdle(start), { once: true });
