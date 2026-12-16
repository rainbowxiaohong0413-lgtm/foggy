/**
 * 所有气泡共用的低频动画时钟：一个 requestAnimationFrame 循环，约 24 帧，
 * 页面隐藏时自动停止。比每个气泡各开一个循环省电。
 */
type Tick = (t: number) => void;

const subs = new Set<Tick>();
const FRAME_MS = 1000 / 24;
let raf = 0;
let last = 0;
const reduced =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function loop(now: number) {
  raf = requestAnimationFrame(loop);
  if (now - last < FRAME_MS) return;
  last = now;
  const t = now / 1000;
  subs.forEach((f) => f(t));
}

function start() {
  if (!raf && !reduced && !document.hidden) raf = requestAnimationFrame(loop);
}

function stop() {
  cancelAnimationFrame(raf);
  raf = 0;
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else if (subs.size) start();
  });
}

export function subscribeTick(f: Tick): () => void {
  subs.add(f);
  f(performance.now() / 1000);
  start();
  return () => {
    subs.delete(f);
    if (!subs.size) stop();
  };
}
