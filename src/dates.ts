/** 日期工具：统一使用本地 YYYY-MM-DD，避免时区偏移 */

export function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function todayISO(): string {
  return toISO(new Date());
}

export function addDays(iso: string, delta: number): string {
  const d = fromISO(iso);
  d.setDate(d.getDate() + delta);
  return toISO(d);
}

export function diffDays(a: string, b: string): number {
  const da = fromISO(a);
  const db = fromISO(b);
  return Math.round((db.getTime() - da.getTime()) / 86_400_000);
}

/** 格式化为 12.14 */
export function shortMD(iso: string): string {
  const d = fromISO(iso);
  return `${d.getMonth() + 1}.${d.getDate()}`;
}

/** 列表头日期：首日显示 月.日，其余显示 日 */
export function riverDayLabel(iso: string, isFirst: boolean): string {
  const d = fromISO(iso);
  if (isFirst || d.getDate() === 1) return `${d.getMonth() + 1}.${d.getDate()}`;
  return String(d.getDate());
}

/** 生成连续日期数组（含首尾） */
export function rangeDays(start: string, end: string): string[] {
  const n = Math.max(1, diffDays(start, end) + 1);
  return Array.from({ length: Math.min(n, 90) }, (_, i) => addDays(start, i));
}

/** 返回某日期所在周的周一到周日（7 天） */
export function weekOf(anchorISO: string): string[] {
  const d = fromISO(anchorISO);
  const offset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  const monday = toISO(d);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** 计算「12月 · 第3周」 */
export function weekLabel(mondayISO: string): string {
  const mid = fromISO(addDays(mondayISO, 3));
  const first = new Date(mid.getFullYear(), mid.getMonth(), 1);
  const firstOffset = (first.getDay() + 6) % 7;
  const week = Math.ceil((mid.getDate() + firstOffset) / 7);
  return `${mid.getMonth() + 1}月 · 第${week}周`;
}

/** 生成某年某月的月历格子（周一开头，空位为 null） */
export function monthCells(year: number, monthIndex: number): (string | null)[] {
  const first = new Date(year, monthIndex, 1);
  const pad = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: (string | null)[] = Array(pad).fill(null);
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(toISO(new Date(year, monthIndex, day)));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];
