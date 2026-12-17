import { addDays, weekOf, todayISO } from './dates';
import { db, type Cloud, type CloudStage, type Task } from './db';

/**
 * 仅开发预览使用：在网址后加 ?demo=mixed / nine / three / full / empty，重置并写入示例数据。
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
  if (!key) return;

  if (key === 'full') {
    const mon = weekOf(todayISO())[0];
    const now = Date.now();
    const clouds: Cloud[] = [
      {
        id: 'full-thesis',
        title: '毕业设计初稿',
        stage: 'grounded',
        hue: 0,
        motif: 'cap',
        goals: [
          { id: 'g1', text: '初稿结构完整' },
          { id: 'g2', text: '对齐导师提纲' },
        ],
        resources: [{ id: 'r1', text: '已有开题报告' }, { id: 'r2', text: '每天可留 3 小时' }],
        startDate: mon,
        endDate: addDays(mon, 14),
        milestones: [
          { id: 'm1', date: addDays(mon, 6), label: '导师看提纲' },
          { id: 'm2', date: addDays(mon, 11), label: '查重' },
        ],
        createdAt: now,
        archivedAt: null,
      },
      {
        id: 'full-exam',
        title: '广东选调 · 图推',
        stage: 'grounded',
        hue: 1,
        motif: 'lighthouse',
        goals: [{ id: 'g3', text: '图推正确率 80%' }],
        resources: [{ id: 'r3', text: '历年真题集' }],
        startDate: mon,
        endDate: addDays(mon, 12),
        milestones: [],
        createdAt: now + 1,
        archivedAt: null,
      },
      {
        id: 'full-port',
        title: '整理作品集',
        stage: 'grounded',
        hue: 3,
        motif: 'book',
        goals: [{ id: 'g4', text: '精选 3 个项目' }],
        resources: [{ id: 'r4', text: '已有原稿素材' }],
        startDate: addDays(mon, 2),
        endDate: addDays(mon, 13),
        milestones: [],
        createdAt: now + 2,
        archivedAt: null,
      },
      {
        id: 'full-swim',
        title: '学游泳',
        stage: 'seed',
        hue: 2,
        motif: 'wave',
        goals: [{ id: 'g5', text: '能连续游 50 米' }],
        resources: [],
        startDate: mon,
        endDate: addDays(mon, 14),
        milestones: [],
        createdAt: now + 3,
        archivedAt: null,
      },
    ];

    const tasks: Task[] = [
      // 毕设：3 个已安家（含 1 个已完成）+ 3 个漂浮待安家
      { id: 't1', cloudId: 'full-thesis', title: '确定章节结构', startDate: mon, endDate: addDays(mon, 2), done: true, order: 0, createdAt: now },
      { id: 't2', cloudId: 'full-thesis', title: '补充调研数据', startDate: addDays(mon, 1), endDate: addDays(mon, 3), done: false, order: 1, createdAt: now + 1 },
      { id: 't3', cloudId: 'full-thesis', title: '绪论与第一章', startDate: addDays(mon, 4), endDate: addDays(mon, 6), done: false, order: 2, createdAt: now + 2 },
      { id: 't4', cloudId: 'full-thesis', title: '梳理文献综述', startDate: null, endDate: null, done: false, order: 3, createdAt: now + 3 },
      { id: 't5', cloudId: 'full-thesis', title: '画系统框架图', startDate: null, endDate: null, done: false, order: 4, createdAt: now + 4 },
      { id: 't6', cloudId: 'full-thesis', title: '写第三章初稿', startDate: null, endDate: null, done: false, order: 5, createdAt: now + 5 },
      // 选调：已安家 2 个 + 1 个已完成
      { id: 't7', cloudId: 'full-exam', title: '图推专项刷题', startDate: mon, endDate: addDays(mon, 2), done: true, order: 0, createdAt: now + 6 },
      { id: 't8', cloudId: 'full-exam', title: '数量关系复盘', startDate: addDays(mon, 3), endDate: addDays(mon, 5), done: false, order: 1, createdAt: now + 7 },
      // 作品集：18-19 叠在一起形成自然拥挤日
      { id: 't9', cloudId: 'full-port', title: '挑选核心项目', startDate: addDays(mon, 4), endDate: addDays(mon, 6), done: false, order: 0, createdAt: now + 8 },
    ];

    await db.transaction('rw', db.clouds, db.tasks, async () => {
      await db.clouds.clear();
      await db.tasks.clear();
      await db.clouds.bulkAdd(clouds);
      await db.tasks.bulkAdd(tasks);
    });
    history.replaceState(null, '', location.pathname);
    return;
  }

  if (!(key in SETS)) return;
  const now = Date.now();
  const clouds: Cloud[] = SETS[key].map(([title, stage, hue], i) => ({
    id: `demo-${key}-${i}`,
    title,
    stage,
    hue,
    createdAt: now + i,
    archivedAt: null,
  }));
  await db.transaction('rw', db.clouds, db.tasks, async () => {
    await db.clouds.clear();
    await db.tasks.clear();
    await db.clouds.bulkAdd(clouds);
  });
  history.replaceState(null, '', location.pathname);
}
