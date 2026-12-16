import type { Cloud, CloudStage } from '../db';

/** 位置用 0–1 的比例表示，(x, y) 为云朵中心 */
export interface Pos {
  x: number;
  y: number;
}

export interface SkyLayout {
  positions: Map<string, Pos>;
  /** 云朵整体缩放：云多、屏幕矮时略缩小，保证不重叠 */
  scale: number;
  /** 最低一朵云的下边缘（0–1），用来判断是否会压到提示语 */
  lowestEdge: number;
}

/** 越清晰飘得越高：落地（高空）→ 明晰（中空）→ 初记（低空） */
const ORDER: CloudStage[] = ['grounded', 'clear', 'seed'];
const ANCHOR: Record<CloudStage, number> = { grounded: 0.2, clear: 0.37, seed: 0.54 };
const TOP = 0.13;
/** 云朵宽高比在 1.3 ~ 1.58 之间（每朵不同），按最「高」的情况留空间 */
const ASPECT = 1.3;

/** 与 sky.css 中各明晰度的宽度保持一致 */
export function cloudWidthPx(stage: CloudStage, vw: number): number {
  if (stage === 'grounded') return Math.min(vw * 0.41, 176);
  if (stage === 'clear') return Math.min(vw * 0.39, 168);
  return Math.min(vw * 0.37, 160);
}

/** 稳定的伪随机（同一朵云每次位置一致） */
function hash(id: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

export function layoutClouds(clouds: Cloud[], vw: number, vh: number): SkyLayout {
  const wide = vw > 640;
  // 手机竖屏每行最多 2 朵，宽屏 3 朵
  const perRow = wide ? 3 : 2;

  const rows: { stage: CloudStage; items: Cloud[] }[] = [];
  for (const stage of ORDER) {
    const group = clouds.filter((c) => c.stage === stage);
    for (let i = 0; i < group.length; i += perRow) rows.push({ stage, items: group.slice(i, i + perRow) });
  }

  // 每行需要的高度（像素）：云朵高度 + 呼吸浮动与错落的余量
  const rowNeed = (stage: CloudStage, s: number) => (cloudWidthPx(stage, vw) / ASPECT) * s + 34;
  const bottom = rows.length > 3 ? 0.74 : 0.68;
  const available = (bottom - TOP) * vh;

  let scale = 1;
  if (rows.length > 1) {
    // 相邻行中心距 = 两行高度的平均值；总跨度不能超过可用高度
    const span = (s: number) =>
      rows.slice(1).reduce((sum, r, i) => sum + (rowNeed(r.stage, s) + rowNeed(rows[i].stage, s)) / 2, 0);
    while (scale > 0.62 && span(scale) > available) scale -= 0.02;
  }

  // 依次排布：尽量贴近各明晰度的理想高度，同时保证行距
  const ys: number[] = [];
  rows.forEach((r, i) => {
    const ideal = ANCHOR[r.stage];
    if (i === 0) {
      ys.push(Math.max(ideal, TOP));
    } else {
      const gap = (rowNeed(r.stage, scale) + rowNeed(rows[i - 1].stage, scale)) / 2 / vh;
      ys.push(Math.max(ideal, ys[i - 1] + gap));
    }
  });

  // 超出底线：整体上移（不高于顶线）
  if (ys.length) {
    const overflow = ys[ys.length - 1] - bottom;
    if (overflow > 0) {
      const shift = Math.min(overflow, ys[0] - TOP);
      for (let i = 0; i < ys.length; i++) ys[i] -= shift;
    }
  }

  const positions = new Map<string, Pos>();
  rows.forEach((r, ri) => {
    const n = r.items.length;
    // 奇偶行左右错开，避免排成整齐的格子
    const shift = ri % 2 === 0 ? -0.03 : 0.03;
    const slots = n === 1 ? [0.5] : n === 2 ? [0.28 + shift, 0.72 + shift] : [0.2, 0.5, 0.8];
    const jitterX = n === 1 ? 0.26 : n === 2 ? 0.05 : 0.03;
    r.items.forEach((c, i) => {
      const jx = (hash(c.id, 1) - 0.5) * jitterX;
      // 同一行左高右低（各行方向一致），相邻行同侧的云不会被挤到一起
      const stagger = n === 2 ? (i === 0 ? -8 : 8) / vh : 0;
      const jy = ((hash(c.id, 2) - 0.5) * 8) / vh + stagger;
      positions.set(c.id, {
        x: Math.min(0.75, Math.max(0.25, slots[i] + jx)),
        y: ys[ri] + jy,
      });
    });
  });

  const last = rows[rows.length - 1];
  const lowestEdge = last
    ? ys[ys.length - 1] + ((cloudWidthPx(last.stage, vw) / ASPECT) * scale) / 2 / vh + 12 / vh
    : 0;

  return { positions, scale, lowestEdge };
}
