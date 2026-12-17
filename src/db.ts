import Dexie, { type EntityTable } from 'dexie';

/** 云朵明晰程度：初记（低空）/ 明晰（中空）/ 落地（高空） */
export type CloudStage = 'seed' | 'clear' | 'grounded';

/** 意象化光雾轮廓：普通云 / 学士帽 / 书页 / 浪花 / 灯塔 */
export type CloudMotif = 'cloud' | 'cap' | 'book' | 'wave' | 'lighthouse';

export interface NoteItem {
  id: string;
  text: string;
}

export interface Milestone {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  label: string;
}

export interface Cloud {
  id: string;
  title: string;
  stage: CloudStage;
  /** 光色索引，对应 palette.ts 中的 HUES */
  hue: number;
  motif?: CloudMotif;
  goals?: NoteItem[];
  resources?: NoteItem[];
  /** 时间边界起点 YYYY-MM-DD */
  startDate?: string | null;
  /** 时间边界终点 YYYY-MM-DD */
  endDate?: string | null;
  milestones?: Milestone[];
  createdAt: number;
  /** 存档时间；未存档为 null */
  archivedAt: number | null;
}

export interface Task {
  id: string;
  cloudId: string;
  title: string;
  /** null 表示仍在 2B 上半区雾中漂浮待安家；YYYY-MM-DD 表示已落入时间河 */
  startDate: string | null;
  /** YYYY-MM-DD（含当日） */
  endDate: string | null;
  done: boolean;
  order: number;
  createdAt: number;
}

export const db = new Dexie('foggy') as Dexie & {
  clouds: EntityTable<Cloud, 'id'>;
  tasks: EntityTable<Task, 'id'>;
};

db.version(1).stores({
  clouds: 'id, stage, createdAt',
});

db.version(2).stores({
  clouds: 'id, stage, createdAt',
  tasks: 'id, cloudId, startDate, endDate, done',
});

export const MAX_CLOUDS = 9;

/** 生成 id。局域网 http 预览时 crypto.randomUUID 不可用，需要兜底 */
export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto && window.isSecureContext) {
    return crypto.randomUUID();
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

let persistAsked = false;
/** 申请持久存储，避免浏览器在空间紧张时清理数据 */
export async function requestPersistence(): Promise<void> {
  if (persistAsked) return;
  persistAsked = true;
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch {
    /* 不支持时静默忽略 */
  }
}

/** 根据项目标题/内容自动推断最贴合的意象轮廓 */
export function inferMotif(text: string): CloudMotif {
  if (/毕设|毕业|论文|答辩|学位|开题/.test(text)) return 'cap';
  if (/书|写作|阅读|文章|作品集|整理|笔记|周记/.test(text)) return 'book';
  if (/游泳|运动|跑步|健身|爬山|海|水/.test(text)) return 'wave';
  if (/考|选调|事业编|公考|面试|图推|行测|申论|复习|冲刺/.test(text)) return 'lighthouse';
  return 'cloud';
}

/** 判据：三要素齐全（目标规范 + 时间边界 + 资源限制）才算饱和，出现 Next 光引 */
export function isCloudReady(c: Cloud): boolean {
  const hasGoal = (c.goals?.length ?? 0) > 0;
  const hasTime = Boolean(c.startDate && c.endDate);
  const hasResource = (c.resources?.length ?? 0) > 0;
  return hasGoal && hasTime && hasResource;
}
