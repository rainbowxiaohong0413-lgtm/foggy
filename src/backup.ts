import { db, type Cloud } from './db';

interface BackupFile {
  app: 'foggy';
  version: 1;
  exportedAt: number;
  clouds: Cloud[];
}

function stamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

/** 导出全部数据为 JSON 文件。iPhone 上优先用系统分享面板（可存到「文件」或发给自己） */
export async function exportBackup(): Promise<void> {
  const data: BackupFile = {
    app: 'foggy',
    version: 1,
    exportedAt: Date.now(),
    clouds: await db.clouds.toArray(),
  };
  const name = `foggy-备份-${stamp()}.json`;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return;
      // 分享失败时退回下载
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function isCloud(x: unknown): x is Cloud {
  const c = x as Cloud;
  return (
    !!c &&
    typeof c.id === 'string' &&
    typeof c.title === 'string' &&
    (c.stage === 'seed' || c.stage === 'clear' || c.stage === 'grounded') &&
    typeof c.hue === 'number' &&
    typeof c.createdAt === 'number'
  );
}

/**
 * 从备份文件恢复。按 id 合并：备份里有的覆盖同 id 的记录，现有的其他数据保留，不会被清空。
 * 返回恢复的条数。
 */
export async function importBackup(file: File): Promise<number> {
  const parsed = JSON.parse(await file.text()) as Partial<BackupFile>;
  if (parsed.app !== 'foggy' || !Array.isArray(parsed.clouds)) {
    throw new Error('不是 Foggy 的备份文件');
  }
  const clouds = parsed.clouds.filter(isCloud).map((c) => ({ ...c, archivedAt: c.archivedAt ?? null }));
  await db.clouds.bulkPut(clouds);
  return clouds.length;
}
