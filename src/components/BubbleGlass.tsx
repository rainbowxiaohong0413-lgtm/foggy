import { useEffect, useMemo, useRef } from 'react';
import { subscribeTick } from './ticker';

/**
 * 气泡的有机光雾本体（SVG）。
 *
 * 形状：在单位圆上叠加 2~5 阶正弦起伏，生成带柔和鼓包、豆形、微凹等自然有机轮廓
 *       （摆脱一模一样的鸡蛋/鹅卵石形），各阶相位随时间缓慢漂移，自然呼吸变形。
 * 材质：遵循真实通透气泡的菲涅尔光学——中心更通透、颜色柔和聚在弧壁与底部、
 *       内壁一圈宽而柔化的珠光厚度 + 同形外散光雾 + 柔和左上高光，
 *       既有立体通透感，又保持低饱和克制色系，边缘完全虚化无实线。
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
  // 2 阶决定长宽倾斜，3 阶决定豆形/微凹，4~5 阶带来自然云朵小鼓包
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

/** 生成闭合平滑路径：相邻采样点中点作端点、采样点作二次贝塞尔控制点 */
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
    <svg className="cb-svg" viewBox="-1.32 -1.32 2.64 2.64" preserveAspectRatio="none" aria-hidden>
      <defs>
        {/* 菲涅尔本体：中心通透轻盈，低饱和光色向弧壁柔和汇聚（不再像平涂灰块） */}
        <radialGradient id={`${uid}t`} gradientUnits="userSpaceOnUse" cx={cx} cy={cy} r="1.15">
          <stop offset="0" stopColor={`rgb(${core})`} stopOpacity="0.14" />
          <stop offset="0.58" stopColor={`rgb(${core})`} stopOpacity="0.28" />
          <stop offset="0.92" stopColor={`rgb(${core})`} stopOpacity="0.4" />
          <stop offset="1" stopColor={`rgb(${core})`} stopOpacity="0.24" />
        </radialGradient>
        {/* 珠光菲涅尔：靠近边缘渐亮，带来立体玻璃/光雾泡厚度 */}
        <radialGradient id={`${uid}f`} gradientUnits="userSpaceOnUse" cx="-0.1" cy="-0.15" r="1.05">
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.8" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.34" />
        </radialGradient>
        <clipPath id={`${uid}c`}>
          <path ref={setRef(0)} d={d0} />
        </clipPath>
        <filter id={`${uid}s`} x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation="0.05" />
        </filter>
        <filter id={`${uid}g`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="0.105" />
        </filter>
      </defs>

      {/* 同形外散光雾：柔和白雾 + 低饱和本色雾晕，自然融进背景烟雾 */}
      <path
        ref={setRef(5)}
        d={d0}
        fill={`rgb(${core})`}
        fillOpacity="0.22"
        transform="scale(1.08)"
        filter={`url(#${uid}g)`}
      />
      <path
        ref={setRef(6)}
        d={d0}
        fill="#fff"
        fillOpacity="0.26"
        transform="scale(1.03)"
        filter={`url(#${uid}g)`}
      />

      {/* 通透本体与菲涅尔层，整体柔化无硬边 */}
      <g filter={`url(#${uid}s)`}>
        <path ref={setRef(1)} d={d0} fill={`url(#${uid}t)`} />
        <path ref={setRef(2)} d={d0} fill={`url(#${uid}f)`} />
      </g>

      {/* 内部立体厚度：下侧柔和色影 + 整圈宽柔珠光内壁 + 左上弥散高光 */}
      <g clipPath={`url(#${uid}c)`}>
        <path
          ref={setRef(7)}
          d={d0}
          fill="none"
          stroke={`rgb(${core})`}
          strokeOpacity="0.42"
          strokeWidth="15"
          vectorEffect="non-scaling-stroke"
          transform="translate(0, 0.06)"
          filter={`url(#${uid}g)`}
        />
        <path
          ref={setRef(3)}
          d={d0}
          fill="none"
          stroke="#fff"
          strokeOpacity="0.58"
          strokeWidth="11"
          vectorEffect="non-scaling-stroke"
          filter={`url(#${uid}g)`}
        />
        <ellipse
          cx="-0.28"
          cy="-0.42"
          rx="0.34"
          ry="0.13"
          fill="#fff"
          fillOpacity="0.42"
          transform="rotate(-14 -0.28 -0.42)"
          filter={`url(#${uid}g)`}
        />
      </g>

      {/* 连续虚化的柔和轮廓微光，完全无实线 */}
      <path
        ref={setRef(4)}
        d={d0}
        fill="none"
        stroke="#fff"
        strokeOpacity="0.42"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
        filter={`url(#${uid}s)`}
      />
    </svg>
  );
}
