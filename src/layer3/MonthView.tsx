import { useMemo } from 'react';
import { addDays, diffDays, fromISO, monthCells, todayISO, WEEKDAYS } from '../dates';
import type { Cloud, Task } from '../db';
import { hueOf } from '../palette';

interface Props {
  year: number;
  monthIndex: number;
  clouds: Cloud[];
  tasks: Task[];
  focusCloudId: string | null;
  onSelectDay(iso: string): void;
}

/**
 * 第三层 · 月视图。
 * 严格遵守视觉禁用清单：无网格线、无光环、无荧光丝、无橙色大光团、无星形图标；
 * 每天下方用 1–3 枚极小柔边哑光色点表示当天有任务的项目，3 项以上背景透出极淡暖雾。
 */
export function MonthView({ year, monthIndex, clouds, tasks, focusCloudId, onSelectDay }: Props) {
  const cells = useMemo(() => monthCells(year, monthIndex), [year, monthIndex]);
  const today = todayISO();
  const cloudMap = useMemo(() => new Map(clouds.map((c) => [c.id, c])), [clouds]);

  // 汇总每天涉及的项目 id（去重）
  const dayProjects = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const t of tasks) {
      if (!t.startDate || !t.endDate || t.done) continue;
      const span = Math.min(35, diffDays(t.startDate, t.endDate) + 1);
      for (let i = 0; i < span; i++) {
        const d = addDays(t.startDate, i);
        const arr = map.get(d) ?? [];
        if (!arr.includes(t.cloudId)) arr.push(t.cloudId);
        map.set(d, arr);
      }
    }
    return map;
  }, [tasks]);

  // 汇总每天的里程碑纯文字标签
  const dayMilestone = useMemo(() => {
    const map = new Map<string, { label: string; cloudId: string }>();
    for (const c of clouds) {
      for (const m of c.milestones ?? []) {
        if (!map.has(m.date)) {
          map.set(m.date, { label: m.label.slice(0, 5), cloudId: c.id });
        }
      }
    }
    return map;
  }, [clouds]);

  return (
    <div className="mv">
      <div className="mv-weekdays">
        {WEEKDAYS.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>

      <div className="mv-grid">
        {cells.map((iso, idx) => {
          if (!iso) return <div key={`e-${idx}`} className="mv-cell empty" />;
          const isPast = iso < today;
          const isToday = iso === today;
          const projs = dayProjects.get(iso) ?? [];
          const ms = dayMilestone.get(iso);
          const dense = projs.length >= 3;
          const dayNum = fromISO(iso).getDate();

          return (
            <button
              key={iso}
              type="button"
              className={`mv-cell${isPast ? ' past' : ''}${dense ? ' dense' : ''}`}
              onClick={() => onSelectDay(iso)}
            >
              <span className={`mv-num${isToday ? ' today' : ''}`}>{dayNum}</span>

              <span className="mv-specks">
                {projs.slice(0, 3).map((cid) => {
                  const hue = hueOf(cloudMap.get(cid)?.hue ?? 0);
                  const dimmed = focusCloudId !== null && focusCloudId !== cid;
                  return (
                    <i
                      key={cid}
                      className={`mv-speck${dimmed ? ' dimmed' : ''}`}
                      style={{ background: `rgba(${hue.text}, 0.42)` }}
                    />
                  );
                })}
              </span>

              {ms && (
                <span className={`mv-ms${focusCloudId && focusCloudId !== ms.cloudId ? ' dimmed' : ''}`}>
                  {ms.label}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
