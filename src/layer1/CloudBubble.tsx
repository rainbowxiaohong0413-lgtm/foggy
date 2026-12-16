import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import type { Cloud } from '../db';
import { hueOf } from '../palette';
import type { Pos } from './layout';

interface Props {
  cloud: Cloud;
  pos: Pos;
  /** 新捏出的云：从指尖位置飘上来 */
  spawnFrom?: Pos;
  raining: boolean;
  menuOpen: boolean;
  onTap(): void;
  onLongPress(): void;
  onAction(action: 'archive' | 'delete'): void;
}

const LONG_PRESS_MS = 480;
const MOVE_TOLERANCE = 10;

function hash01(id: string, salt: number): number {
  let h = salt * 31 + 7;
  for (let i = 0; i < id.length; i++) h = (h * 33 + id.charCodeAt(i)) >>> 0;
  return (h % 1000) / 1000;
}

/**
 * 每朵云独一无二的轮廓：用不对称的圆角生成豆形、斜卵形、宽扁形等。
 * 上下、左右各自相加为 100%，保证轮廓始终圆润、不会出现尖角。
 */
function blobRadius(id: string, salt: number): string {
  // 左右方向变化大一些（豆形、斜卵形），上下方向收窄范围，避免出现平底的「蘑菇头」
  const pick = (s: number, min: number, range: number) => Math.round(min + hash01(id, salt * 10 + s) * range);
  const a = pick(1, 32, 36);
  const c = pick(2, 32, 36);
  const d = pick(3, 41, 18);
  const e = pick(4, 41, 18);
  return `${a}% ${100 - a}% ${c}% ${100 - c}% / ${d}% ${e}% ${100 - e}% ${100 - d}%`;
}

function shapeVars(id: string): React.CSSProperties {
  return {
    '--r0': blobRadius(id, 1),
    '--r1': blobRadius(id, 2),
    '--r2': blobRadius(id, 3),
    '--r3': blobRadius(id, 4),
    '--ar': (1.3 + hash01(id, 9) * 0.28).toFixed(2),
    '--morph': `${16 + hash01(id, 8) * 10}s`,
  } as React.CSSProperties;
}

/** 标题较长时略缩字号，尽量保持一行 */
function textClass(title: string): string {
  const len = [...title.replace(/\s/g, '')].length;
  if (len > 10) return ' xlong';
  if (len > 7) return ' long';
  return '';
}

export function CloudBubble({ cloud, pos, spawnFrom, raining, menuOpen, onTap, onLongPress, onAction }: Props) {
  const hue = hueOf(cloud.hue);
  const timer = useRef<number | undefined>(undefined);
  const start = useRef<{ x: number; y: number } | null>(null);
  const longFired = useRef(false);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const clear = () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
  };

  // 每朵云的呼吸节奏略有不同，避免整齐划一
  const breath = 6.5 + hash01(cloud.id, 3) * 3;
  const delay = hash01(cloud.id, 4) * 3;

  const target = { left: `${pos.x * 100}%`, top: `${pos.y * 100}%` };

  return (
    <motion.div
      className={`cloud-anchor stage-${cloud.stage}`}
      initial={
        spawnFrom
          ? { left: `${spawnFrom.x * 100}%`, top: `${spawnFrom.y * 100}%`, opacity: 0, scale: 0.45 }
          : false
      }
      animate={
        raining
          ? { ...target, opacity: 0, scale: 0.88, filter: 'blur(8px)' }
          : { ...target, opacity: 1, scale: 1, filter: 'blur(0px)' }
      }
      transition={
        raining
          ? { duration: 1.3, ease: 'easeOut' }
          : spawnFrom
            ? { duration: 2.2, ease: [0.3, 0.1, 0.2, 1] }
            : { duration: 1.6, ease: [0.45, 0.05, 0.25, 1] }
      }
      style={{ zIndex: menuOpen ? 4 : 2 }}
    >
      <div className="cloud-center">
        <motion.div
          className="cloud-breath"
          animate={{ y: [0, -6, 0], x: [0, 2.5, 0, -2.5, 0], scale: [1, 1.018, 1] }}
          transition={{
            y: { duration: breath, delay, repeat: Infinity, ease: 'easeInOut' },
            scale: { duration: breath, delay, repeat: Infinity, ease: 'easeInOut' },
            x: { duration: breath * 1.7, delay, repeat: Infinity, ease: 'easeInOut' },
          }}
        >
          <div
            className="cloud-body"
            style={
              {
                '--core': hue.core,
                '--text': hue.text,
                // 每朵云的光色聚在不同一侧，高光角度也略有不同
                '--gx': `${22 + hash01(cloud.id, 5) * 56}%`,
                '--gy': `${58 + hash01(cloud.id, 6) * 26}%`,
                '--rim': `${180 + hash01(cloud.id, 7) * 80}deg`,
                ...shapeVars(cloud.id),
                animationDelay: `-${delay * 3}s`,
              } as React.CSSProperties
            }
            onPointerDown={(e) => {
              if (raining) return;
              start.current = { x: e.clientX, y: e.clientY };
              longFired.current = false;
              clear();
              timer.current = window.setTimeout(() => {
                longFired.current = true;
                navigator.vibrate?.(8);
                onLongPress();
              }, LONG_PRESS_MS);
            }}
            onPointerMove={(e) => {
              const s = start.current;
              if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > MOVE_TOLERANCE) {
                clear();
                start.current = null;
              }
            }}
            onPointerUp={() => {
              clear();
              if (start.current && !longFired.current) onTap();
              start.current = null;
            }}
            onPointerCancel={() => {
              clear();
              start.current = null;
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <span className="cb-bloom" aria-hidden />
            <span className="cb-glass" aria-hidden />
            <span className="cb-rim" aria-hidden />
            <span className="cb-spec" aria-hidden />
            <span className={`cloud-text${textClass(cloud.title)}`}>{cloud.title}</span>
          </div>
        </motion.div>

        {menuOpen && !raining && (
          <div className="cloud-menu">
          <motion.div
            className="cloud-menu-inner"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          >
            <button
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onAction('archive');
              }}
            >
              存档
            </button>
            <span className="cloud-menu-sep" aria-hidden>
              ·
            </span>
            <button
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onAction('delete');
              }}
            >
              删除
            </button>
          </motion.div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
