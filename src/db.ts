import Dexie, { type EntityTable } from 'dexie';

/** 云朵明晰程度：初记（低空）/ 明晰（中空）/ 落地（高空） */
export type CloudStage = 'seed' | 'clear' | 'grounded';

export interface Cloud {
  id: string;
  title: string;
  stage: CloudStage;
  /** 光色索引，对应 palette.ts 中的 HUES */
  hue: number;
  createdAt: number;
  /** 存档时间；未存档为 null */
  archivedAt: number | null;
}

export const db = new Dexie('foggy') as Dexie & {
  clouds: EntityTable<Cloud, 'id'>;
};

db.version(1).stores({
  clouds: 'id, stage, createdAt',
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
