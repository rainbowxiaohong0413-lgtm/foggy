import { useEffect, useMemo, useRef } from 'react';
import { subscribeTick } from './ticker';

/**
 * 气泡的有机光雾本体（SVG）。
 *
 * 形状：在单位圆上叠加 2~5 阶正弦起伏，生成带柔和鼓包、豆形、微凹等自然有机轮廓，
 *       各阶相位随时间缓慢漂移，自然呼吸变形。
 * 材质：彻底不使用 clipPath（硬裁切会在 iPhone 高分屏上切出实线边）与细描边；
 *       全部由多层大半径柔焦光雾叠加而成：同形外散雾晕 + 中心通透的本体 +
 *       略微内缩的宽柔珠光内壁与底部色影 + 弥散高光，边缘 100% 自然羽化进背景雾里。
 */

interface Props {
  /** 用来生成形状的种子（同一朵云每次形状一致） */
  seed: string;
  /** 光色 RGB，如 "188, 208, 224" */
  core: string;
  /** 晕染偏向的位置（0–1） */
  gx: number;
  gy: number;
}

interface Harmonic {
  k: number;
  amp: number;
  phase: number;
  speed: number;
}

function hash01(s: string, salt: number): number {
  let h = 2166136261 ^ (salt * 7919);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

function harmonics(seed: string): Harmonic[] {
  const spec: [number, number, number][] = [
    [2, 0.05, 0.08],
    [3, 0.06, 0.08],
    [4, 0.025, 0.045],
    [5, 0.01, 0.025],
  ];
  return spec.map(([k, min, range], i) => ({
    k,
    amp: min + hash01(seed, i * 3 + 1) * range,
    phase: hash01(seed, i * 3 + 2) * Math.PI * 2,
    speed: (0.04 + hash01(seed, i * 3 + 3) * 0.1) * (i % 2 ? -1 : 1),
  }));
}

const N = 56;

function blobPath(hs: Harmonic[], t: number): string {
  const total = 1 + hs.reduce((s, h) => s + h.amp, 0);
  const pts: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    let r = 1;
    for (const h of hs) r += h.amp * Math.cos(h.k * a + h.phase + h.speed * t);
    r /= total;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  const mid = (p: [number, number], q: [number, number]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const f = (n: number) => n.toFixed(4);
  const m0 = mid(pts[N - 1], pts[0]);
  let d = `M${f(m0[0])} ${f(m0[1])}`;
  for (let i = 0; i < N; i++) {
    const p = pts[i];
    const m = mid(p, pts[(i + 1) % N]);
    d += `Q${f(p[0])} ${f(p[1])} ${f(m[0])} ${f(m[1])}`;
  }
  return `${d}Z`;
}

export function BubbleGlass({ seed, core, gx, gy }: Props) {
  const hs = useMemo(() => harmonics(seed), [seed]);
  const paths = useRef<(SVGPathElement | null)[]>([]);
  const uid = useMemo(
    () => `bg${seed.replace(/[^a-zA-Z0-9]/g, '').slice(-12)}${Math.floor(hash01(seed, 99) * 1e6)}`,
    [seed],
  );

  useEffect(
    () =>
      subscribeTick((t) => {
        const d = blobPath(hs, t);
        for (const p of paths.current) p?.setAttribute('d', d);
      }),
    [hs],
  );

  const setRef = (i: number) => (el: SVGPathElement | null) => {
    paths.current[i] = el;
  };
  const d0 = blobPath(hs, 0);
  const cx = (gx - 0.5) * 0.9;
  const cy = (gy - 0.5) * 0.9;

  return (
    <svg className="cb-svg" viewBox="-1.42 -1.42 2.84 2.84" preserveAspectRatio="none" aria-hidden>
      <defs>
        {/* 菲涅尔本体：中心通透轻盈，低饱和光色向弧壁柔和汇聚 */}
        <radialGradient id={`${uid}t`} gradientUnits="userSpaceOnUse" cx={cx} cy={cy} r="1.15">
          <stop offset="0" stopColor={`rgb(${core})`} stopOpacity="0.12" />
          <stop offset="0.58" stopColor={`rgb(${core})`} stopOpacity="0.28" />
          <stop offset="0.92" stopColor={`rgb(${core})`} stopOpacity="0.38" />
          <stop offset="1" stopColor={`rgb(${core})`} stopOpacity="0.18" />
        </radialGradient>
        <filter id={`${uid}m`} x="-45%" y="-45%" width="190%" height="190%">
          <feGaussianBlur stdDeviation="0.065" />
        </filter>
        <filter id={`${uid}r`} x="-45%" y="-45%" width="190%" height="190%">
          <feGaussianBlur stdDeviation="0.075" />
        </filter>
        <filter id={`${uid}g`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="0.13" />
        </filter>
      </defs>

      {/* 1. 同形外散薄雾：大半径柔焦，边缘完全化进背景 */}
      <path
        ref={setRef(0)}
        d={d0}
        fill={`rgb(${core})`}
        fillOpacity="0.22"
        transform="scale(1.06)"
        filter={`url(#${uid}g)`}
      />

      {/* 2. 通透本体：不裁切，边缘自然羽化 */}
      <path ref={setRef(1)} d={d0} fill={`url(#${uid}t)`} filter={`url(#${uid}m)`} />

      {/* 3. 内缩柔和色影：营造底部立体厚度，不用 clipPath 裁切 */}
      <path
        ref={setRef(2)}
        d={d0}
        fill="none"
        stroke={`rgb(${core})`}
        strokeOpacity="0.32"
        strokeWidth="12"
        vectorEffect="non-scaling-stroke"
        transform="translate(0, 0.04) scale(0.92)"
        filter={`url(#${uid}g)`}
      />

      {/* 4. 内缩宽柔珠光内壁：替代一切外描边与裁切，柔焦亮边、绝无实线 */}
      <path
        ref={setRef(3)}
        d={d0}
        fill="none"
        stroke="#fff"
        strokeOpacity="0.68"
        strokeWidth="9"
        vectorEffect="non-scaling-stroke"
        transform="scale(0.94)"
        filter={`url(#${uid}r)`}
      />

      {/* 5. 柔和弥散高光 */}
      <ellipse
        cx="-0.26"
        cy="-0.38"
        rx="0.34"
        ry="0.13"
        fill="#fff"
        fillOpacity="0.46"
        transform="rotate(-14 -0.26 -0.38)"
        filter={`url(#${uid}r)`}
      />
    </svg>
  );
}
