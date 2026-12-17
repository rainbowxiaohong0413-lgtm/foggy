import { db, type Cloud, type Task } from './db';

interface BackupFile {
  app: 'foggy';
  version: 1 | 2;
  exportedAt: number;
  clouds: Cloud[];
  tasks?: Task[];
}

function stamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

/** 导出全部数据（云朵 + 小任务）为 JSON 文件 */
export async function exportBackup(): Promise<void> {
  const data: BackupFile = {
    app: 'foggy',
    version: 2,
    exportedAt: Date.now(),
    clouds: await db.clouds.toArray(),
    tasks: await db.tasks.toArray(),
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

function isTask(x: unknown): x is Task {
  const t = x as Task;
  return !!t && typeof t.id === 'string' && typeof t.cloudId === 'string' && typeof t.title === 'string';
}

/** 从备份文件恢复（兼容 v1 与 v2，按 id 合并） */
export async function importBackup(file: File): Promise<{ clouds: number; tasks: number }> {
  const parsed = JSON.parse(await file.text()) as Partial<BackupFile>;
  if (parsed.app !== 'foggy' || !Array.isArray(parsed.clouds)) {
    throw new Error('不是 Foggy 的备份文件');
  }
  const clouds = parsed.clouds.filter(isCloud).map((c) => ({ ...c, archivedAt: c.archivedAt ?? null }));
  const tasks = Array.isArray(parsed.tasks) ? parsed.tasks.filter(isTask) : [];
  await db.transaction('rw', db.clouds, db.tasks, async () => {
    await db.clouds.bulkPut(clouds);
    if (tasks.length) await db.tasks.bulkPut(tasks);
  });
  return { clouds: clouds.length, tasks: tasks.length };
}
