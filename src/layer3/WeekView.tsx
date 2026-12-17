import { useMemo, useRef, useState } from 'react';
import { addDays, diffDays, fromISO, todayISO, WEEKDAYS, weekOf } from '../dates';
import type { Cloud, Task } from '../db';
import { hueOf } from '../palette';

interface Props {
  anchorISO: string;
  clouds: Cloud[];
  tasks: Task[];
  focusCloudId: string | null;
  onToggleDone(task: Task): void;
  onMoveTask(taskId: string, startDate: string, endDate: string): void;
  onUnplaceTask(taskId: string): void;
  onEnterCloud(cloudId: string): void;
}

/** 错层排布当前周内可见的所有项目任务 */
function packWeek(items: { task: Task; sCol: number; eCol: number }[]) {
  const sorted = [...items].sort((a, b) => a.sCol - b.sCol || a.task.createdAt - b.task.createdAt);
  const ends: number[] = [];
  return sorted.map((it) => {
    let lane = ends.findIndex((e) => e < it.sCol);
    if (lane === -1) {
      lane = ends.length;
      ends.push(it.eCol);
    } else {
      ends[lane] = it.eCol;
    }
    return { ...it, lane };
  });
}

/**
 * 第三层 · 周视图（默认）。
 * 严格遵守视觉禁用清单：哑光淡出细线、无描边端点、无荧光、无大色块、无主动提示语。
 */
export function WeekView({
  anchorISO,
  clouds,
  tasks,
  focusCloudId,
  onToggleDone,
  onMoveTask,
  onUnplaceTask,
  onEnterCloud,
}: Props) {
  const days = useMemo(() => weekOf(anchorISO), [anchorISO]);
  const weekStart = days[0];
  const weekEnd = days[6];
  const today = todayISO();

  const cloudMap = useMemo(() => new Map(clouds.map((c) => [c.id, c])), [clouds]);
  const gridRef = useRef<HTMLDivElement>(null);

  const [barDrag, setBarDrag] = useState<{
    task: Task;
    mode: 'move' | 'left' | 'right';
    startX: number;
    deltaCols: number;
  } | null>(null);
  const [menuTask, setMenuTask] = useState<Task | null>(null);
  const longTimer = useRef<number | undefined>(undefined);
  const longFired = useRef(false);

  // 筛选落入本周的已安家任务
  const visible = useMemo(() => {
    const out: { task: Task; sCol: number; eCol: number }[] = [];
    for (const t of tasks) {
      if (!t.startDate || !t.endDate) continue;
      if (t.endDate < weekStart || t.startDate > weekEnd) continue;
      const sCol = Math.max(0, diffDays(weekStart, t.startDate));
      const eCol = Math.min(6, diffDays(weekStart, t.endDate));
      out.push({ task: t, sCol, eCol });
    }
    return packWeek(out);
  }, [tasks, weekStart, weekEnd]);

  // 统计本周每天未完成任务数，≥3 项的列透出极淡暖雾
  const colCounts = useMemo(() => {
    const arr = [0, 0, 0, 0, 0, 0, 0];
    for (const v of visible) {
      if (v.task.done) continue;
      for (let c = v.sCol; c <= v.eCol; c++) arr[c]++;
    }
    return arr;
  }, [visible]);

  // 筛选本周内的里程碑
  const milestones = useMemo(() => {
    const list: { id: string; col: number; label: string; cloudId: string }[] = [];
    for (const c of clouds) {
      for (const m of c.milestones ?? []) {
        if (m.date >= weekStart && m.date <= weekEnd) {
          list.push({ id: m.id, col: diffDays(weekStart, m.date), label: m.label, cloudId: c.id });
        }
      }
    }
    return list;
  }, [clouds, weekStart, weekEnd]);

  const laneCount = Math.max(4, visible.reduce((m, x) => Math.max(m, x.lane + 1), 0));

  const colWidth = () => (gridRef.current?.clientWidth || 340) / 7;

  return (
    <div className="wv">
      {/* 7 列日期头 */}
      <div className="wv-head">
        {days.map((iso, i) => (
          <div key={iso} className="wv-day">
            <span className="wd">{WEEKDAYS[i]}</span>
            <span className="dn">{fromISO(iso).getDate()}</span>
            {iso === today && <i className="today-dot" />}
          </div>
        ))}
      </div>

      {/* 甘特主区 */}
      <div className="wv-grid" ref={gridRef} style={{ minHeight: `${Math.max(210, laneCount * 46 + 44)}px` }}>
        {/* 极淡竖向列线 + 拥挤列极淡暖雾 */}
        <div className="wv-cols" aria-hidden>
          {days.map((iso, i) => (
            <div key={iso} className={`wv-col${colCounts[i] >= 3 ? ' warm' : ''}`} />
          ))}
        </div>

        {/* 任务哑光细线 */}
        <div className="wv-lanes">
          {visible.length === 0 ? (
            <p className="sheet-empty">这一周还很空旷</p>
          ) : (
            visible.map(({ task, sCol, eCol, lane }) => {
              const cloud = cloudMap.get(task.cloudId);
              const hue = hueOf(cloud?.hue ?? 0);
              const dimmed = focusCloudId !== null && focusCloudId !== task.cloudId;
              const isBd = barDrag?.task.id === task.id;

              let ds = sCol;
              let de = eCol;
              if (isBd) {
                if (barDrag.mode === 'move') {
                  const len = eCol - sCol;
                  ds = Math.max(0, Math.min(6, sCol + barDrag.deltaCols));
                  de = Math.min(6, ds + len);
                } else if (barDrag.mode === 'left') {
                  ds = Math.max(0, Math.min(eCol, sCol + barDrag.deltaCols));
                } else {
                  de = Math.max(sCol, Math.min(6, eCol + barDrag.deltaCols));
                }
              }

              const startDrag = (mode: 'move' | 'left' | 'right', e: React.PointerEvent) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                longFired.current = false;
                window.clearTimeout(longTimer.current);
                if (mode === 'move') {
                  longTimer.current = window.setTimeout(() => {
                    longFired.current = true;
                    setBarDrag(null);
                    setMenuTask(task);
                  }, 520);
                }
                setBarDrag({ task, mode, startX: e.clientX, deltaCols: 0 });
              };

              const moveDrag = (e: React.PointerEvent) => {
                if (!barDrag || barDrag.task.id !== task.id) return;
                if (Math.abs(e.clientX - barDrag.startX) > 6) window.clearTimeout(longTimer.current);
                const deltaCols = Math.round((e.clientX - barDrag.startX) / colWidth());
                if (deltaCols !== barDrag.deltaCols) setBarDrag({ ...barDrag, deltaCols });
              };

              const endDrag = () => {
                window.clearTimeout(longTimer.current);
                if (!barDrag || barDrag.task.id !== task.id) return;
                const { deltaCols, mode } = barDrag;
                setBarDrag(null);
                if (longFired.current) return;
                if (deltaCols === 0) {
                  onToggleDone(task);
                  return;
                }
                if (mode === 'move') {
                  onMoveTask(task.id, addDays(task.startDate!, deltaCols), addDays(task.endDate!, deltaCols));
                } else if (mode === 'left') {
                  const ns = addDays(task.startDate!, deltaCols);
                  onMoveTask(task.id, ns <= task.endDate! ? ns : task.endDate!, task.endDate!);
                } else {
                  const ne = addDays(task.endDate!, deltaCols);
                  onMoveTask(task.id, task.startDate!, ne >= task.startDate! ? ne : task.startDate!);
                }
              };

              return (
                <div
                  key={task.id}
                  className={`gantt-item${task.done ? ' done' : ''}${isBd ? ' active' : ''}${dimmed ? ' dimmed' : ''}`}
                  style={
                    {
                      left: `calc(${(ds / 7) * 100}% + 3px)`,
                      width: `calc(${((de - ds + 1) / 7) * 100}% - 6px)`,
                      top: `${lane * 46}px`,
                      '--line': hue.text,
                    } as React.CSSProperties
                  }
                  onPointerDown={(e) => startDrag('move', e)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={() => {
                    window.clearTimeout(longTimer.current);
                    setBarDrag(null);
                  }}
                >
                  <span className="gantt-label">{task.done ? `✓ ${task.title}` : task.title}</span>
                  <div className="gantt-line" />
                  <span
                    className="gantt-edge left"
                    onPointerDown={(e) => startDrag('left', e)}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                  />
                  <span
                    className="gantt-edge right"
                    onPointerDown={(e) => startDrag('right', e)}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                  />
                </div>
              );
            })
          )}
        </div>

        {/* 本周里程碑：极淡竖线 + 纯文字，左右边界自动避让防裁切 */}
        {milestones.map((m) => {
          const dimmed = focusCloudId !== null && focusCloudId !== m.cloudId;
          const alignClass = m.col === 6 ? ' edge-right' : m.col === 0 ? ' edge-left' : '';
          return (
            <div
              key={m.id}
              className={`wv-ms${alignClass}${dimmed ? ' dimmed' : ''}`}
              style={{ left: `${((m.col + 0.5) / 7) * 100}%` }}
            >
              <i className="wv-ms-line" />
              <span className="wv-ms-lbl">{m.label}</span>
            </div>
          );
        })}
      </div>

      {/* 长按任务弹层：放回云端 / 进云朵查看 */}
      {menuTask && (
        <div className="pop-scrim" onClick={() => setMenuTask(null)}>
          <div className="pop-card" onClick={(e) => e.stopPropagation()}>
            <p className="pop-title">{cloudMap.get(menuTask.cloudId)?.title ?? '小任务'}</p>
            <p className="pop-body">{menuTask.title}</p>
            <div className="pop-actions">
              <button
                type="button"
                onClick={() => {
                  onUnplaceTask(menuTask.id);
                  setMenuTask(null);
                }}
              >
                放回云端
              </button>
              <button
                type="button"
                onClick={() => {
                  const cid = menuTask.cloudId;
                  setMenuTask(null);
                  onEnterCloud(cid);
                }}
              >
                进云朵
              </button>
              <button
                type="button"
                className="pop-primary"
                onClick={() => {
                  onToggleDone(menuTask);
                  setMenuTask(null);
                }}
              >
                {menuTask.done ? '恢复未完' : '标记完成'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
