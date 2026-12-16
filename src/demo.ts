import { db, type Cloud, type CloudStage } from './db';

/**
 * 仅开发预览使用：在网址后加 ?demo=mixed 或 ?demo=nine，重置并写入示例云朵。
 * 正式打包时 main.tsx 不会引入本文件。
 */
const SETS: Record<string, [string, CloudStage, number][]> = {
  mixed: [
    ['毕业设计初稿', 'grounded', 0],
    ['广东选调 · 图推', 'clear', 1],
    ['整理作品集', 'clear', 4],
    ['学游泳', 'seed', 2],
    ['看一本闲书', 'seed', 3],
  ],
  nine: [
    ['毕业设计初稿', 'grounded', 0],
    ['广东选调 · 图推', 'clear', 1],
    ['整理作品集', 'clear', 4],
    ['学游泳', 'seed', 2],
    ['看一本闲书', 'seed', 3],
    ['准备面试', 'seed', 0],
    ['学做饭', 'seed', 1],
    ['整理房间', 'seed', 2],
    ['写周记', 'seed', 3],
  ],
  three: [
    ['测试', 'seed', 0],
    ['测试2', 'seed', 2],
    ['你冷', 'seed', 4],
  ],
  empty: [],
};

export async function seedDemoFromUrl(): Promise<void> {
  const key = new URLSearchParams(location.search).get('demo');
  if (!key || !(key in SETS)) return;
  const now = Date.now();
  const clouds: Cloud[] = SETS[key].map(([title, stage, hue], i) => ({
    id: `demo-${key}-${i}`,
    title,
    stage,
    hue,
    createdAt: now + i,
    archivedAt: null,
  }));
  await db.transaction('rw', db.clouds, async () => {
    await db.clouds.clear();
    await db.clouds.bulkAdd(clouds);
  });
  // 去掉参数，避免刷新时重复重置
  history.replaceState(null, '', location.pathname);
}
