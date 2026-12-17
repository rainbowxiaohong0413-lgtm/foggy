import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { answerOverviewQuestion, loadAIConfig, saveAIConfig, type AIProvider } from '../ai';
import { exportBackup, importBackup } from '../backup';
import { addDays, fromISO, todayISO, weekLabel, weekOf } from '../dates';
import { db, type Task } from '../db';
import { hueOf } from '../palette';
import { WhisperInput } from '../components/WhisperInput';
import { WeekView } from './WeekView';
import { MonthView } from './MonthView';
import './sheet.css';

interface Props {
  open: boolean;
  onClose(): void;
  onEnterCloud(cloudId: string): void;
}

/**
 * 第三层 · 晴空总览「宏观日历 + 项目进度看板」。
 * 周/月视图共用顶部无边框哑光细线进度看板；不主动弹 AI 提示语，只在用户发问时回答。
 */
export function OverviewSheet({ open, onClose, onEnterCloud }: Props) {
  const clouds = useLiveQuery(
    () => db.clouds.orderBy('createdAt').filter((c) => c.archivedAt === null).toArray(),
    [],
  );
  const tasks = useLiveQuery(() => db.tasks.toArray(), []);

  const [mode, setMode] = useState<'week' | 'month'>('week');
  const [anchor, setAnchor] = useState<string>(todayISO());
  const [focusId, setFocusId] = useState<string | null>(null);
  const [whisper, setWhisper] = useState('');
  const [busy, setBusy] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState('');
  const [aiOpen, setAiOpen] = useState(false);
  const [aiProvider, setAiProvider] = useState<AIProvider>(() => loadAIConfig().provider);
  const [aiKey, setAiKey] = useState<string>(() => loadAIConfig().apiKey);

  const flash = (text: string) => {
    setNote(text);
    window.setTimeout(() => setNote(''), 2600);
  };

  const cloudList = clouds ?? [];
  const taskList = tasks ?? [];

  // 顶部进度看板：展示已有任务的云朵（或已落地云朵）
  const boardProjects = useMemo(() => {
    return cloudList
      .map((c) => {
        const ct = taskList.filter((t) => t.cloudId === c.id);
        const done = ct.filter((t) => t.done).length;
        return { cloud: c, total: ct.length, done };
      })
      .filter((x) => x.total > 0 || x.cloud.stage === 'grounded');
  }, [cloudList, taskList]);

  const anchorDate = fromISO(anchor);
  const headerTitle =
    mode === 'week'
      ? weekLabel(weekOf(anchor)[0])
      : `${anchorDate.getFullYear()}年${anchorDate.getMonth() + 1}月`;

  const stepPeriod = (dir: -1 | 1) => {
    if (mode === 'week') {
      setAnchor(addDays(anchor, dir * 7));
    } else {
      const d = new Date(anchorDate.getFullYear(), anchorDate.getMonth() + dir, 1);
      setAnchor(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`);
    }
  };

  const handleToggleDone = async (t: Task) => {
    await db.tasks.update(t.id, { done: !t.done });
  };

  const handleMoveTask = async (taskId: string, startDate: string, endDate: string) => {
    await db.tasks.update(taskId, { startDate, endDate });
  };

  const handleUnplaceTask = async (taskId: string) => {
    await db.tasks.update(taskId, { startDate: null, endDate: null });
  };

  const handleAsk = async (q: string) => {
    setBusy(true);
    try {
      const reply = await answerOverviewQuestion(cloudList, taskList, q);
      setWhisper(reply);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="scrim"
            className="sheet-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            key="sheet"
            className="sheet"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 240 }}
          >
            {/* 顶部下拉关闭手柄 */}
            <motion.div
              className="sheet-grab"
              drag="y"
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.6 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 50 || info.velocity.y > 350) onClose();
              }}
              onClick={onClose}
            >
              <div className="sheet-handle" />
            </motion.div>

            {/* 顶部栏：左侧周/月标题 + 左右切换；右侧极简「周 | 月」 */}
            <header className="sheet-head">
              <div className="sheet-nav">
                <button type="button" className="sheet-step" aria-label="上一周期" onClick={() => stepPeriod(-1)}>
                  ‹
                </button>
                <span className="sheet-title">{headerTitle}</span>
                <button type="button" className="sheet-step" aria-label="下一周期" onClick={() => stepPeriod(1)}>
                  ›
                </button>
              </div>
              <div className="sheet-toggle">
                <button type="button" className={mode === 'week' ? 'on' : ''} onClick={() => setMode('week')}>
                  周
                </button>
                <i />
                <button type="button" className={mode === 'month' ? 'on' : ''} onClick={() => setMode('month')}>
                  月
                </button>
              </div>
            </header>

            {/* 顶部项目进度看板：无卡片、无色块、单色哑光细线，轻点联动聚焦 */}
            {boardProjects.length > 0 && (
              <div className="board-strip">
                {boardProjects.map(({ cloud, total, done }) => {
                  const hue = hueOf(cloud.hue);
                  const pct = total ? Math.round((done / total) * 100) : 0;
                  const active = focusId === cloud.id;
                  const dimmed = focusId !== null && !active;
                  return (
                    <button
                      key={cloud.id}
                      type="button"
                      className={`board-item${dimmed ? ' dimmed' : ''}`}
                      onClick={() => setFocusId(active ? null : cloud.id)}
                    >
                      <i className="board-speck" style={{ background: `rgba(${hue.text}, 0.42)` }} />
                      <div className="board-row">
                        <span className="board-name">{cloud.title}</span>
                        <span className="board-num">
                          {done}/{total}
                        </span>
                      </div>
                      <div className="board-bar">
                        <span
                          className="board-fill"
                          style={{ width: `${pct}%`, background: `rgba(${hue.text}, 0.45)` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* 主视图：周视图 / 月视图 */}
            <div className="sheet-main">
              {mode === 'week' ? (
                <WeekView
                  anchorISO={anchor}
                  clouds={cloudList}
                  tasks={taskList}
                  focusCloudId={focusId}
                  onToggleDone={handleToggleDone}
                  onMoveTask={handleMoveTask}
                  onUnplaceTask={handleUnplaceTask}
                  onEnterCloud={(cid) => {
                    onClose();
                    onEnterCloud(cid);
                  }}
                />
              ) : (
                <MonthView
                  year={anchorDate.getFullYear()}
                  monthIndex={anchorDate.getMonth()}
                  clouds={cloudList}
                  tasks={taskList}
                  focusCloudId={focusId}
                  onSelectDay={(iso) => {
                    setAnchor(iso);
                    setMode('week');
                  }}
                />
              )}
            </div>

            {/* 底部极简输入框（平时无提示语，用户发问时才轻盈回应） */}
            <div className="sheet-input-wrap">
              <WhisperInput
                placeholder="说说想法，或问问节奏…"
                whisper={whisper}
                busy={busy}
                onSubmit={handleAsk}
              />
            </div>

            {/* 最底部极淡工具行：备份 · 恢复 · AI */}
            <footer className="sheet-foot">
              {note ? (
                <span className="sheet-note">{note}</span>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await exportBackup();
                      } catch {
                        flash('备份没有完成');
                      }
                    }}
                  >
                    备份
                  </button>
                  <i aria-hidden>·</i>
                  <button type="button" onClick={() => fileRef.current?.click()}>
                    恢复
                  </button>
                  <i aria-hidden>·</i>
                  <button type="button" onClick={() => setAiOpen(true)}>
                    AI
                  </button>
                </>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  try {
                    const res = await importBackup(f);
                    flash(`已恢复 ${res.clouds} 朵云`);
                  } catch {
                    flash('这个文件读不了');
                  }
                }}
              />
            </footer>
          </motion.div>

          {/* 极简 AI Key 设置弹层（可选：留空即用内置本地引导） */}
          {aiOpen && (
            <div className="pop-scrim" onClick={() => setAiOpen(false)}>
              <div className="pop-card" onClick={(e) => e.stopPropagation()}>
                <p className="pop-title">AI 引导配置（仅存于本机）</p>
                <div className="ai-tabs">
                  <button
                    type="button"
                    className={aiProvider === 'deepseek' ? 'on' : ''}
                    onClick={() => setAiProvider('deepseek')}
                  >
                    DeepSeek
                  </button>
                  <button
                    type="button"
                    className={aiProvider === 'qwen' ? 'on' : ''}
                    onClick={() => setAiProvider('qwen')}
                  >
                    通义千问
                  </button>
                </div>
                <input
                  className="pop-edit"
                  type="password"
                  placeholder="填入 API Key（留空用本地模式）"
                  value={aiKey}
                  onChange={(e) => setAiKey(e.target.value)}
                />
                <div className="pop-actions">
                  <button type="button" onClick={() => setAiOpen(false)}>
                    取消
                  </button>
                  <button
                    type="button"
                    className="pop-primary"
                    onClick={() => {
                      saveAIConfig({ provider: aiProvider, apiKey: aiKey.trim() });
                      setAiOpen(false);
                      flash(aiKey.trim() ? '已保存 AI 配置' : '已切换本地模式');
                    }}
                  >
                    保存
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </AnimatePresence>
  );
}
