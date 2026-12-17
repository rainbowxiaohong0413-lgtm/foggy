import { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { addDays, diffDays, rangeDays, riverDayLabel, todayISO } from '../dates';
import type { Cloud, Task } from '../db';
import { hueOf } from '../palette';
import { BubbleGlass } from '../components/BubbleGlass';
import { MotifMist } from '../components/MotifMist';

interface Props {
  cloud: Cloud;
  tasks: Task[];
  /** 其他项目已排期任务，用于渲染底层极淡的「他云雾影」（不展示文字） */
  otherTasks: Task[];
  onBackTo2A(): void;
  onPlaceTask(taskId: string, startDate: string, endDate: string): void;
  onUpdateTask(taskId: string, patch: Partial<Task>): void;
  onDeleteTask(taskId: string): void;
  onOpenOverview(): void;
}

const COL_W = 46;

/** 把并行任务错层排布，避免文字重叠 */
function packLanes(tasks: Task[]): { task: Task; lane: number }[] {
  const sorted = [...tasks].sort((a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? ''));
  const laneEnds: string[] = [];
  return sorted.map((task) => {
    let lane = laneEnds.findIndex((end) => end < (task.startDate ?? ''));
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(task.endDate ?? task.startDate ?? '');
    } else {
      laneEnds[lane] = task.endDate ?? task.startDate ?? '';
    }
    return { task, lane };
  });
}

/**
 * 2B 幕 · 漂浮小任务 → 亲手拖进横向「光雾甘特时间河」安家。
 * 严格遵守视觉禁用清单：时间河内采用哑光淡出细线（无胶囊、无描边端点、无荧光、无涟漪），
 * 绝不出现 AI 主动提醒语。
 */
export function TaskHome2B({
  cloud,
  tasks,
  otherTasks,
  onBackTo2A,
  onPlaceTask,
  onUpdateTask,
  onDeleteTask,
  onOpenOverview,
}: Props) {
  const hue = hueOf(cloud.hue);
  const start = cloud.startDate || todayISO();
  const end = cloud.endDate && cloud.endDate >= start ? cloud.endDate : addDays(start, 14);
  const days = useMemo(() => rangeDays(start, end), [start, end]);

  const floating = useMemo(() => tasks.filter((t) => !t.startDate), [tasks]);
  const placed = useMemo(() => tasks.filter((t) => Boolean(t.startDate)), [tasks]);
  const laned = useMemo(() => packLanes(placed), [placed]);
  const laneCount = Math.max(2, laned.reduce((m, x) => Math.max(m, x.lane + 1), 0));

  // 计算「他云雾影」：其他项目在每一天的负荷数
  const otherBusy = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of otherTasks) {
      if (!t.startDate || !t.endDate || t.done) continue;
      const n = Math.min(30, diffDays(t.startDate, t.endDate) + 1);
      for (let i = 0; i < n; i++) {
        const d = addDays(t.startDate, i);
        map.set(d, (map.get(d) ?? 0) + 1);
      }
    }
    return map;
  }, [otherTasks]);

  const riverRef = useRef<HTMLDivElement>(null);
  const [pillPeek, setPillPeek] = useState<'goal' | 'resource' | null>(null);
  const [editTask, setEditTask] = useState<Task | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editStart, setEditStart] = useState(start);
  const [editEnd, setEditEnd] = useState(addDays(start, 1));

  // 拖拽漂浮小任务进时间河的状态
  const [drag, setDrag] = useState<{
    task: Task;
    startX: number;
    startY: number;
    x: number;
    y: number;
    moved: boolean;
    hoverIdx: number | null;
  } | null>(null);

  // 拖拽已安家任务细线（整体挪动或拉伸左右端）
  const [barDrag, setBarDrag] = useState<{
    task: Task;
    mode: 'move' | 'left' | 'right';
    startX: number;
    deltaCols: number;
  } | null>(null);

  const dayIndexAtClientX = (clientX: number, clientY: number): number | null => {
    const el = riverRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (clientY < rect.top - 24 || clientY > rect.bottom + 36) return null;
    const localX = clientX - rect.left + el.scrollLeft - 16;
    const idx = Math.floor(localX / COL_W);
    if (idx < 0 || idx >= days.length) return null;
    return idx;
  };

  const openEditor = (t: Task) => {
    setEditTask(t);
    setEditTitle(t.title);
    setEditStart(t.startDate || start);
    setEditEnd(t.endDate || addDays(t.startDate || start, 1));
  };

  const saveEditor = () => {
    if (!editTask) return;
    const title = editTitle.trim();
    if (!title) {
      onDeleteTask(editTask.id);
    } else {
      const s = editStart || null;
      const e = s ? (editEnd && editEnd >= s ? editEnd : s) : null;
      onUpdateTask(editTask.id, { title, startDate: editTask.startDate ? s : null, endDate: editTask.startDate ? e : null });
    }
    setEditTask(null);
  };

  // 为漂浮任务计算自然错落的初始槽位
  const floatSlot = (idx: number, total: number) => {
    const cols = total <= 2 ? total : 2;
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const xPct = cols === 1 ? 50 : col === 0 ? 29 + (row % 2) * 5 : 71 - (row % 2) * 4;
    const yPct = total <= 2 ? 46 : 26 + row * 44 + (col === 1 ? 10 : 0);
    return { xPct, yPct };
  };

  return (
    <div className="t2b">
      {/* 顶部收束区：小号柔雾意象 + 项目名 + 两枚极淡折叠胶囊 */}
      <div className="t2b-head">
        <div className="t2b-motif">
          <MotifMist motif={cloud.motif ?? 'cloud'} seed={cloud.id} core={hue.core} mini />
        </div>
        <h2 className="t2b-title">{cloud.title}</h2>
        <div className="t2b-pills">
          <button type="button" className="t2b-pill" onClick={() => setPillPeek(pillPeek === 'goal' ? null : 'goal')}>
            目标规范
          </button>
          <button type="button" className="t2b-pill" onClick={() => setPillPeek(pillPeek === 'resource' ? null : 'resource')}>
            资源限制
          </button>
        </div>

        {pillPeek && (
          <div className="t2b-peek" onClick={() => setPillPeek(null)}>
            <div className="t2b-peek-list">
              {(pillPeek === 'goal' ? cloud.goals : cloud.resources)?.map((x) => (
                <span key={x.id}>{x.text}</span>
              ))}
            </div>
            <button
              type="button"
              className="t2b-back2a"
              onClick={(e) => {
                e.stopPropagation();
                onBackTo2A();
              }}
            >
              回到要素图修改
            </button>
          </div>
        )}
      </div>

      {/* 上半区：漂浮小任务雾泡 */}
      <div className="t2b-float-zone">
        {floating.length === 0 ? (
          <div className="t2b-all-home">
            <span>小任务都安好家了</span>
            <button type="button" onClick={onOpenOverview}>
              去晴空总览看看
            </button>
          </div>
        ) : (
          floating.map((task, idx) => {
            const slot = floatSlot(idx, floating.length);
            const tHue = hueOf(cloud.hue + (idx % 3 === 1 ? 1 : 0));
            const isDragging = drag?.task.id === task.id;
            const dx = isDragging ? drag.x - drag.startX : 0;
            const dy = isDragging ? drag.y - drag.startY : 0;

            return (
              <motion.div
                key={task.id}
                className={`t2b-orb${isDragging ? ' lifting' : ''}`}
                style={
                  {
                    left: `${slot.xPct}%`,
                    top: `${slot.yPct}%`,
                    '--text': tHue.text,
                    zIndex: isDragging ? 20 : 2,
                  } as React.CSSProperties
                }
                animate={isDragging ? { x: dx, y: dy, scale: 1.05 } : { x: 0, y: [0, -5, 0], scale: 1 }}
                transition={
                  isDragging
                    ? { duration: 0 }
                    : { y: { duration: 6 + (idx % 3) * 1.4, repeat: Infinity, ease: 'easeInOut' } }
                }
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setDrag({
                    task,
                    startX: e.clientX,
                    startY: e.clientY,
                    x: e.clientX,
                    y: e.clientY,
                    moved: false,
                    hoverIdx: null,
                  });
                }}
                onPointerMove={(e) => {
                  if (!drag || drag.task.id !== task.id) return;
                  const moved = drag.moved || Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 8;
                  const hoverIdx = moved ? dayIndexAtClientX(e.clientX, e.clientY) : null;
                  setDrag({ ...drag, x: e.clientX, y: e.clientY, moved, hoverIdx });
                }}
                onPointerUp={() => {
                  if (!drag || drag.task.id !== task.id) return;
                  const cur = drag;
                  setDrag(null);
                  if (!cur.moved) {
                    openEditor(task);
                  } else if (cur.hoverIdx !== null) {
                    const s = days[cur.hoverIdx];
                    const eDay = days[Math.min(days.length - 1, cur.hoverIdx + 1)];
                    onPlaceTask(task.id, s, eDay);
                  }
                }}
                onPointerCancel={() => setDrag(null)}
              >
                <BubbleGlass seed={task.id} core={tHue.core} gx={0.35} gy={0.62} />
                <span className="t2b-orb-text">{task.title}</span>
              </motion.div>
            );
          })
        )}
      </div>

      {/* 拖拽时的极淡哑光虚线指向落点（无荧光光尾） */}
      {drag?.moved && drag.hoverIdx !== null && riverRef.current && (
        <DragGuide
          fromX={drag.x}
          fromY={drag.y + 22}
          toX={riverRef.current.getBoundingClientRect().left + 16 - riverRef.current.scrollLeft + (drag.hoverIdx + 0.5) * COL_W}
          toY={riverRef.current.getBoundingClientRect().top + 56}
        />
      )}

      {/* 下半区：横向光雾甘特时间河 */}
      <div className="t2b-river" ref={riverRef}>
        <div
          className="t2b-river-inner"
          style={{ width: `${days.length * COL_W + 32}px`, minHeight: `${Math.max(168, 86 + laneCount * 44)}px` }}
        >
          {/* 列背景与「他云雾影」 */}
          <div className="t2b-cols">
            {days.map((iso, i) => {
              const busy = otherBusy.get(iso) ?? 0;
              const isDrop = drag?.hoverIdx === i;
              return (
                <div
                  key={iso}
                  className={`t2b-col${busy > 0 ? ' busy' : ''}${isDrop ? ' drop-spot' : ''}`}
                  style={{ width: `${COL_W}px` }}
                >
                  <span className="t2b-day">{riverDayLabel(iso, i === 0)}</span>
                </div>
              );
            })}
          </div>

          {/* 里程碑：贴底极淡哑光竖线 + 轻小标题，绝不与上方任务细线相撞 */}
          {(cloud.milestones ?? []).map((m) => {
            const idx = diffDays(start, m.date);
            if (idx < 0 || idx >= days.length) return null;
            return (
              <div
                key={m.id}
                className="t2b-ms"
                style={{ left: `${16 + idx * COL_W + COL_W / 2}px` }}
              >
                <i className="t2b-ms-line" />
                <span className="t2b-ms-lbl">{m.label}</span>
              </div>
            );
          })}

          {/* 已安家的任务：哑光淡出细线 + 上方悬浮半透明小字 */}
          <div className="t2b-lanes">
            {laned.map(({ task, lane }) => {
              const isBd = barDrag?.task.id === task.id;
              const rawStart = diffDays(start, task.startDate!);
              const rawEnd = diffDays(start, task.endDate || task.startDate!);
              let sIdx = rawStart;
              let eIdx = rawEnd;
              if (isBd) {
                if (barDrag.mode === 'move') {
                  sIdx = Math.max(0, Math.min(days.length - 1, rawStart + barDrag.deltaCols));
                  const len = rawEnd - rawStart;
                  eIdx = Math.min(days.length - 1, sIdx + len);
                } else if (barDrag.mode === 'left') {
                  sIdx = Math.max(0, Math.min(rawEnd, rawStart + barDrag.deltaCols));
                } else {
                  eIdx = Math.max(rawStart, Math.min(days.length - 1, rawEnd + barDrag.deltaCols));
                }
              }
              const left = 16 + Math.max(0, sIdx) * COL_W + 4;
              const width = Math.max(1, eIdx - Math.max(0, sIdx) + 1) * COL_W - 8;

              const startBarDrag = (mode: 'move' | 'left' | 'right', e: React.PointerEvent) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                setBarDrag({ task, mode, startX: e.clientX, deltaCols: 0 });
              };

              const moveBarDrag = (e: React.PointerEvent) => {
                if (!barDrag || barDrag.task.id !== task.id) return;
                const deltaCols = Math.round((e.clientX - barDrag.startX) / COL_W);
                if (deltaCols !== barDrag.deltaCols) setBarDrag({ ...barDrag, deltaCols });
              };

              const endBarDrag = () => {
                if (!barDrag || barDrag.task.id !== task.id) return;
                const d = barDrag.deltaCols;
                const mode = barDrag.mode;
                setBarDrag(null);
                if (d === 0) {
                  openEditor(task);
                  return;
                }
                let ns = rawStart;
                let ne = rawEnd;
                if (mode === 'move') {
                  ns = Math.max(0, Math.min(days.length - 1, rawStart + d));
                  ne = Math.min(days.length - 1, ns + (rawEnd - rawStart));
                } else if (mode === 'left') {
                  ns = Math.max(0, Math.min(rawEnd, rawStart + d));
                } else {
                  ne = Math.max(rawStart, Math.min(days.length - 1, rawEnd + d));
                }
                onPlaceTask(task.id, days[ns], days[ne]);
              };

              return (
                <div
                  key={task.id}
                  className={`gantt-item${task.done ? ' done' : ''}${isBd ? ' active' : ''}`}
                  style={
                    {
                      left: `${left}px`,
                      top: `${lane * 42}px`,
                      width: `${width}px`,
                      '--line': hue.text,
                    } as React.CSSProperties
                  }
                  onPointerDown={(e) => startBarDrag('move', e)}
                  onPointerMove={moveBarDrag}
                  onPointerUp={endBarDrag}
                  onPointerCancel={() => setBarDrag(null)}
                >
                  <span className="gantt-label">
                    {task.done ? `✓ ${task.title}` : task.title}
                  </span>
                  <div className="gantt-line" />
                  {/* 仅在拖拽时显现的极淡左右柔边拉伸热区 */}
                  <span
                    className="gantt-edge left"
                    onPointerDown={(e) => startBarDrag('left', e)}
                    onPointerMove={moveBarDrag}
                    onPointerUp={endBarDrag}
                  />
                  <span
                    className="gantt-edge right"
                    onPointerDown={(e) => startBarDrag('right', e)}
                    onPointerMove={moveBarDrag}
                    onPointerUp={endBarDrag}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 小任务轻编辑弹层 */}
      {editTask && (
        <div className="pop-scrim" onClick={() => setEditTask(null)}>
          <div className="pop-card" onClick={(e) => e.stopPropagation()}>
            <p className="pop-title">小任务</p>
            <input
              className="pop-edit"
              maxLength={18}
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
            />
            {editTask.startDate ? (
              <>
                <label className="pop-row">
                  <span>开始</span>
                  <input type="date" value={editStart} onChange={(e) => setEditStart(e.target.value)} />
                </label>
                <label className="pop-row">
                  <span>结束</span>
                  <input type="date" value={editEnd} onChange={(e) => setEditEnd(e.target.value)} />
                </label>
              </>
            ) : (
              <div className="pop-quick">
                <button
                  type="button"
                  onClick={() => {
                    onPlaceTask(editTask.id, start, days[Math.min(days.length - 1, 1)]);
                    setEditTask(null);
                  }}
                >
                  放进时间河起点
                </button>
              </div>
            )}
            <div className="pop-actions">
              <button
                type="button"
                onClick={() => {
                  onDeleteTask(editTask.id);
                  setEditTask(null);
                }}
              >
                融化
              </button>
              {editTask.startDate && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateTask(editTask.id, { startDate: null, endDate: null });
                    setEditTask(null);
                  }}
                >
                  放回雾中
                </button>
              )}
              <button type="button" className="pop-primary" onClick={saveEditor}>
                确定
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** 拖拽小任务时的极淡哑光虚线 */
function DragGuide({ fromX, fromY, toX, toY }: { fromX: number; fromY: number; toX: number; toY: number }) {
  const mx = (fromX + toX) / 2;
  const my = (fromY + toY) / 2 + 12;
  return (
    <svg className="t2b-guide" aria-hidden>
      <path
        d={`M ${fromX} ${fromY} Q ${mx} ${my} ${toX} ${toY}`}
        fill="none"
        stroke="rgba(92, 114, 136, 0.3)"
        strokeWidth="1.2"
        strokeDasharray="4 5"
      />
    </svg>
  );
}
