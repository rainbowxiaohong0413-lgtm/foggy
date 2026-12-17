import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { clarifyCloud, refineTasksFromChat, suggestTasks } from '../ai';
import { db, inferMotif, isCloudReady, newId, type Cloud, type Task } from '../db';
import { hueOf } from '../palette';
import { WhisperInput } from '../components/WhisperInput';
import { Constellation2A } from './Constellation2A';
import { TaskHome2B } from './TaskHome2B';
import './room.css';

interface Props {
  cloudId: string;
  onBack(): void;
  onOpenOverview(): void;
}

/**
 * 第二层 · 钻进云朵「厘清（2A）→ 拆解与安家（2B）」。
 * 两幕之间平滑过渡，不硬切屏；线性时间流是贯穿两幕的桥梁。
 */
export function CloudRoom({ cloudId, onBack, onOpenOverview }: Props) {
  const cloud = useLiveQuery(() => db.clouds.get(cloudId), [cloudId]);
  const tasks = useLiveQuery(() => db.tasks.where('cloudId').equals(cloudId).sortBy('order'), [cloudId]);
  const allTasks = useLiveQuery(() => db.tasks.toArray(), []);

  const [phase, setPhase] = useState<'2A' | '2B'>('2A');
  const [phaseInit, setPhaseInit] = useState(false);
  const [whisper, setWhisper] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [focusBranch, setFocusBranch] = useState<'goal' | 'resource' | 'time' | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  // 已落地（grounded）的云朵进入时默认展示 2B；也可随时回 2A
  useEffect(() => {
    if (!cloud || phaseInit) return;
    setPhaseInit(true);
    if (cloud.stage === 'grounded') {
      setPhase('2B');
    } else if (!cloud.motif) {
      const inferred = inferMotif(cloud.title);
      if (inferred !== 'cloud') void db.clouds.update(cloud.id, { motif: inferred });
    }
  }, [cloud, phaseInit]);

  const hue = hueOf(cloud?.hue ?? 0);
  const ready = cloud ? isCloudReady(cloud) : false;
  const otherTasks = (allTasks ?? []).filter((t) => t.cloudId !== cloudId);

  const patchCloud = async (patch: Partial<Cloud>) => {
    if (!cloud) return;
    const next: Cloud = { ...cloud, ...patch };
    // 三要素齐备后自动升为明晰态（若尚未落地）
    if (next.stage === 'seed' && isCloudReady(next)) {
      patch = { ...patch, stage: 'clear' };
    }
    await db.clouds.update(cloud.id, patch);
  };

  /** 进入 2B：若尚无任何小任务，由 AI 拆出一批漂浮小任务待用户亲手安家 */
  const enter2B = async () => {
    if (!cloud) return;
    setWhisper('');
    setPhase('2B');
    if (!tasks || tasks.length === 0) {
      setBusy(true);
      try {
        const titles = await suggestTasks(cloud);
        const now = Date.now();
        await db.tasks.bulkAdd(
          titles.map((title, i) => ({
            id: newId(),
            cloudId: cloud.id,
            title,
            startDate: null,
            endDate: null,
            done: false,
            order: i,
            createdAt: now + i,
          })),
        );
      } finally {
        setBusy(false);
      }
    }
  };

  const handleChat = async (text: string) => {
    if (!cloud) return;
    setBusy(true);
    try {
      if (phase === '2A') {
        const res = await clarifyCloud(cloud, text, focusBranch);
        setFocusBranch(undefined);
        await patchCloud({
          goals: res.goals,
          resources: res.resources,
          startDate: res.startDate,
          endDate: res.endDate,
          milestones: res.milestones,
          motif: res.motif,
        });
        setWhisper(res.reply);
      } else {
        const res = await refineTasksFromChat(cloud, tasks ?? [], text);
        if (res.removeIds?.length) {
          await db.tasks.bulkDelete(res.removeIds);
        }
        if (res.add?.length) {
          const baseOrder = (tasks?.length ?? 0) + 1;
          const now = Date.now();
          await db.tasks.bulkAdd(
            res.add.map((title, i) => ({
              id: newId(),
              cloudId: cloud.id,
              title,
              startDate: null,
              endDate: null,
              done: false,
              order: baseOrder + i,
              createdAt: now + i,
            })),
          );
        }
        // 仅在用户主动发问/对话后短暂浮现 1 句回应
        setWhisper(res.reply);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAttach = async (file: File) => {
    const summary = file.type.startsWith('text/')
      ? `已有资料「${file.name.replace(/\.[^.]+$/, '')}」`
      : `已有「${file.name.replace(/\.[^.]+$/, '').slice(0, 10)}」`;
    await handleChat(summary);
  };

  const handlePlaceTask = async (taskId: string, startDate: string, endDate: string) => {
    await db.tasks.update(taskId, { startDate, endDate });
    if (cloud && cloud.stage !== 'grounded') {
      await db.clouds.update(cloud.id, { stage: 'grounded' });
    }
  };

  const handleUpdateTask = async (taskId: string, patch: Partial<Task>) => {
    await db.tasks.update(taskId, patch);
  };

  const handleDeleteTask = async (taskId: string) => {
    await db.tasks.delete(taskId);
  };

  return (
    <motion.div
      className={`layer room${ready || phase === '2B' ? ' saturated' : ''}`}
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.55 } }}
    >
      {/* 顶栏：极简左返回 + 饱和态右 Next 光引（2A 仅三要素全齐才出现） */}
      <button
        type="button"
        className="room-back"
        onClick={() => (phase === '2B' ? setPhase('2A') : onBack())}
        aria-label={phase === '2B' ? '回到要素图' : '返回天空'}
      >
        <svg width="12" height="20" viewBox="0 0 12 20" fill="none">
          <path d="M10 2L2 10l8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {phase === '2A' && ready && (
        <motion.button
          type="button"
          className="room-next"
          initial={{ opacity: 0, x: 6 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
          onClick={enter2B}
        >
          Next
          <svg width="8" height="14" viewBox="0 0 8 14" fill="none">
            <path d="M1.5 1.5L6.5 7l-5 5.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </motion.button>
      )}

      {phase === '2B' && (
        <button type="button" className="room-next" onClick={onBack}>
          完成
        </button>
      )}

      {cloud && (
        <AnimatePresence mode="wait">
          {phase === '2A' ? (
            <motion.div
              key="2A"
              className="room-body"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, y: -14 }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
            >
              <Constellation2A
                cloud={cloud}
                ready={ready}
                onUpdate={patchCloud}
                onAskMissing={(branch, prompt) => {
                  setFocusBranch(branch);
                  setWhisper(prompt);
                  setShakeKey((k) => k + 1);
                }}
              />
            </motion.div>
          ) : (
            <motion.div
              key="2B"
              className="room-body"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
            >
              <TaskHome2B
                cloud={cloud}
                tasks={tasks ?? []}
                otherTasks={otherTasks}
                onBackTo2A={() => {
                  setWhisper('');
                  setPhase('2A');
                }}
                onPlaceTask={handlePlaceTask}
                onUpdateTask={handleUpdateTask}
                onDeleteTask={handleDeleteTask}
                onOpenOverview={onOpenOverview}
              />
            </motion.div>
          )}
        </AnimatePresence>
      )}

      <WhisperInput
        placeholder="说说想法，或丢进资料…"
        whisper={whisper}
        shakeKey={shakeKey}
        busy={busy}
        onSubmit={handleChat}
        onAttach={handleAttach}
      />

      {/* 从钻入的光雾中慢慢显影 */}
      <motion.div
        className="room-veil"
        style={{
          background: `radial-gradient(circle at 50% 45%, rgba(255,255,255,0.96), rgba(${hue.core}, 0.9) 70%)`,
        }}
        initial={{ opacity: 1 }}
        animate={{ opacity: 0 }}
        transition={{ duration: 1.0, ease: 'easeOut', delay: 0.08 }}
      />
    </motion.div>
  );
}
