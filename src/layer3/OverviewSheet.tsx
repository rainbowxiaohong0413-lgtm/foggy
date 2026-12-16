import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { exportBackup, importBackup } from '../backup';
import './sheet.css';

interface Props {
  open: boolean;
  onClose(): void;
}

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

/** 本周（周一开始）的 7 天，以及「12月 · 第3周」这样的标签 */
function useThisWeek() {
  return useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const mondayOffset = (today.getDay() + 6) % 7;
    const monday = new Date(today);
    monday.setDate(today.getDate() - mondayOffset);
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return d;
    });
    const first = new Date(today.getFullYear(), today.getMonth(), 1);
    const firstOffset = (first.getDay() + 6) % 7;
    const week = Math.ceil((today.getDate() + firstOffset) / 7);
    return { days, today, label: `${today.getMonth() + 1}月 · 第${week}周` };
  }, []);
}

/**
 * 第三层占位：晴空总览。
 * 已按定稿样式搭好外壳（抽屉、周次、周/月切换、本周日期），
 * 任务细线与进度看板将在第二层完成后接入。
 */
export function OverviewSheet({ open, onClose }: Props) {
  const { days, today, label } = useThisWeek();
  const fileRef = useRef<HTMLInputElement>(null);
  // 仅在用户主动备份 / 恢复后短暂显示结果，不主动提醒
  const [note, setNote] = useState('');
  const flash = (text: string) => {
    setNote(text);
    window.setTimeout(() => setNote(''), 2600);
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
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 500) onClose();
            }}
          >
            <div className="sheet-handle" />
            <header className="sheet-head">
              <span>{label}</span>
              <div className="sheet-toggle">
                <span className="on">周</span>
                <i />
                <span>月</span>
              </div>
            </header>

            <div className="sheet-week">
              {days.map((d, i) => (
                <div key={i} className="sheet-day">
                  <span className="wd">{WEEKDAYS[i]}</span>
                  <span className="dn">{d.getDate()}</span>
                  {d.getTime() === today.getTime() && <i className="today-dot" />}
                </div>
              ))}
            </div>

            <p className="sheet-empty">还没有安家的小任务</p>

            <footer className="sheet-foot" onPointerDownCapture={(e) => e.stopPropagation()}>
              {note ? (
                <span className="sheet-note">{note}</span>
              ) : (
                <>
                  <button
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
                  <button onClick={() => fileRef.current?.click()}>恢复</button>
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
                    const n = await importBackup(f);
                    flash(`已恢复 ${n} 朵云`);
                  } catch {
                    flash('这个文件读不了');
                  }
                }}
              />
            </footer>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
