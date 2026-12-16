import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, MAX_CLOUDS, newId, requestPersistence } from '../db';
import { hueOf, pickHue } from '../palette';
import { layoutClouds, type Pos } from './layout';
import { CloudBubble } from './CloudBubble';
import { CondenseInput, type CondenseInputHandle } from './CondenseInput';
import { RainDrops } from './RainDrops';
import { BottomHandle } from '../components/BottomHandle';
import './sky.css';

interface Props {
  onEnterCloud(id: string): void;
  onOpenOverview(): void;
}

/** 点击输入框以外的地方关闭后，短时间内不再触发新的点击，避免“关了又开” */
const CLOSE_GUARD_MS = 380;
const DIVE_MS = 850;

export function SkyLayer({ onEnterCloud, onOpenOverview }: Props) {
  const clouds = useLiveQuery(
    () => db.clouds.orderBy('createdAt').filter((c) => c.archivedAt === null).toArray(),
    [],
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<CondenseInputHandle>(null);
  const lastClose = useRef(0);
  const timers = useRef<number[]>([]);

  const [inputOn, setInputOn] = useState(false);
  const [spawn, setSpawn] = useState<{ id: string; from: Pos } | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [raining, setRaining] = useState<Set<string>>(new Set());
  const [diving, setDiving] = useState<{ id: string; pos: Pos } | null>(null);
  const [puffs, setPuffs] = useState<{ key: number; x: number; y: number }[]>([]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  const list = clouds ?? [];
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    // 观察实际尺寸（比 window resize 事件可靠：Safari 工具栏伸缩、旋转都能捕捉到）
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        setVp((v) => (v.w === width && v.h === height ? v : { w: width, h: height }));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { positions, scale, lowestEdge } = useMemo(() => layoutClouds(list, vp.w, vp.h), [list, vp]);
  // 提示语在 82% 高度；云朵压到它时让它淡出
  const hintBlocked = lowestEdge > 0.79;
  const activeCount = list.filter((c) => !raining.has(c.id)).length;

  const size = () => {
    const r = rootRef.current?.getBoundingClientRect();
    return { w: r?.width || window.innerWidth, h: r?.height || window.innerHeight };
  };

  const recentlyClosed = () => Date.now() - lastClose.current < CLOSE_GUARD_MS;

  /** 点击下方空白雾面 → 聚雾成输入 */
  const handleFogClick = (e: React.MouseEvent) => {
    if (diving) return;
    if (menuFor) {
      setMenuFor(null);
      return;
    }
    if (inputRef.current?.isActive()) {
      inputRef.current.close();
      return;
    }
    if (recentlyClosed()) return;
    if (activeCount >= MAX_CLOUDS) {
      // 天空已满：雾气轻轻散开，不弹任何文字
      const key = Date.now();
      setPuffs((p) => [...p, { key, x: e.clientX, y: e.clientY }]);
      later(() => setPuffs((p) => p.filter((q) => q.key !== key)), 1400);
      return;
    }
    inputRef.current?.open({ x: e.clientX, y: e.clientY });
    void requestPersistence();
  };

  const handleSubmit = async (text: string, at: { x: number; y: number }) => {
    if (activeCount >= MAX_CLOUDS) return;
    const { w, h } = size();
    const id = newId();
    setSpawn({ id, from: { x: at.x / w, y: at.y / h } });
    later(() => setSpawn((s) => (s?.id === id ? null : s)), 2600);
    await db.clouds.add({
      id,
      title: text,
      stage: 'seed',
      hue: pickHue(list.map((c) => c.hue)),
      createdAt: Date.now(),
      archivedAt: null,
    });
  };

  const handleTap = (id: string) => {
    if (diving) return;
    if (menuFor) {
      setMenuFor(null);
      return;
    }
    if (inputRef.current?.isActive()) {
      inputRef.current.close();
      return;
    }
    if (recentlyClosed()) return;
    const pos = positions.get(id);
    if (!pos) return;
    setDiving({ id, pos });
    later(() => onEnterCloud(id), DIVE_MS);
  };

  const handleAction = (id: string, action: 'archive' | 'delete') => {
    setMenuFor(null);
    setRaining((s) => new Set(s).add(id));
    later(async () => {
      if (action === 'archive') await db.clouds.update(id, { archivedAt: Date.now() });
      else await db.clouds.delete(id);
      setRaining((s) => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
    }, 1600);
  };

  const divingCloud = diving ? list.find((c) => c.id === diving.id) : undefined;

  return (
    <motion.div
      ref={rootRef}
      className="layer sky"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.4, delay: 0.2 } }}
      transition={{ duration: 1.2, ease: 'easeOut' }}
    >
      <motion.div
        className="sky-stage"
        animate={diving ? { scale: 1.35, opacity: 0.35 } : { scale: 1, opacity: 1 }}
        transition={{ duration: DIVE_MS / 1000, ease: [0.6, 0, 0.3, 1] }}
        style={
          {
            transformOrigin: diving ? `${diving.pos.x * 100}% ${diving.pos.y * 100}%` : '50% 50%',
            '--s': scale,
          } as React.CSSProperties
        }
      >
        <div className="fog-zone" onClick={handleFogClick} />

        {list.map((c) => {
          const pos = positions.get(c.id);
          if (!pos) return null;
          return (
            <CloudBubble
              key={c.id}
              cloud={c}
              pos={pos}
              spawnFrom={spawn?.id === c.id ? spawn.from : undefined}
              raining={raining.has(c.id)}
              menuOpen={menuFor === c.id}
              onTap={() => handleTap(c.id)}
              onLongPress={() => {
                inputRef.current?.close();
                setMenuFor(c.id);
              }}
              onAction={(a) => handleAction(c.id, a)}
            />
          );
        })}

        {list
          .filter((c) => raining.has(c.id))
          .map((c) => {
            const pos = positions.get(c.id);
            return pos ? <RainDrops key={`rain-${c.id}`} pos={pos} hue={hueOf(c.hue)} /> : null;
          })}

        {puffs.map((p) => (
          <motion.div
            key={p.key}
            className="puff"
            style={{ left: p.x, top: p.y }}
            initial={{ scale: 0.3, opacity: 0.7 }}
            animate={{ scale: 1.8, opacity: 0 }}
            transition={{ duration: 1.3, ease: 'easeOut' }}
          />
        ))}

        <motion.p
          className="sky-hint"
          animate={{ opacity: inputOn || diving || hintBlocked || activeCount >= MAX_CLOUDS ? 0 : 1 }}
          transition={{ duration: 0.6 }}
        >
          <motion.span
            animate={{ y: [0, -3, 0] }}
            transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
          >
            你在想什么?
          </motion.span>
        </motion.p>
      </motion.div>

      <CondenseInput
        ref={inputRef}
        onSubmit={handleSubmit}
        onClose={() => {
          lastClose.current = Date.now();
          setInputOn(false);
        }}
      />
      {/* CondenseInput 内部 focus 时同步更新提示的显隐 */}
      <FocusWatcher onFocusChange={setInputOn} />

      {!diving && <BottomHandle onOpen={onOpenOverview} />}

      {diving && divingCloud && (
        <motion.div
          className="dive-veil"
          style={{
            left: `${diving.pos.x * 100}%`,
            top: `${diving.pos.y * 100}%`,
            background: `radial-gradient(closest-side, rgba(255,255,255,0.97), rgba(${hueOf(divingCloud.hue).core}, 0.95) 55%, rgba(${hueOf(divingCloud.hue).core}, 0) 100%)`,
          }}
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 9, opacity: 1 }}
          transition={{ duration: DIVE_MS / 1000, ease: [0.6, 0, 0.3, 1] }}
        />
      )}
    </motion.div>
  );
}

/** 监听页面内输入框的聚焦状态（用来淡出「你在想什么?」） */
function FocusWatcher({ onFocusChange }: { onFocusChange(on: boolean): void }) {
  useEffect(() => {
    const on = (e: FocusEvent) => {
      if ((e.target as HTMLElement)?.closest?.('.condense')) onFocusChange(true);
    };
    document.addEventListener('focusin', on);
    return () => document.removeEventListener('focusin', on);
  }, [onFocusChange]);
  return null;
}
