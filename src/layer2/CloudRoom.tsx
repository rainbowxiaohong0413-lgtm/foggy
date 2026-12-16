import { motion } from 'motion/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { hueOf } from '../palette';
import '../layer1/sky.css';
import './room.css';

interface Props {
  cloudId: string;
  onBack(): void;
}

/**
 * 第二层占位：钻进云朵后的空间。
 * 要素成型（2A）与给小任务安家（2B）将在下一阶段实现。
 */
export function CloudRoom({ cloudId, onBack }: Props) {
  const cloud = useLiveQuery(() => db.clouds.get(cloudId), [cloudId]);
  const hue = hueOf(cloud?.hue ?? 0);

  return (
    <motion.div
      className="layer room"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.6 } }}
    >
      <button className="room-back" onClick={onBack} aria-label="返回天空">
        <svg width="12" height="20" viewBox="0 0 12 20" fill="none">
          <path d="M10 2L2 10l8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {cloud && (
        <div className="room-core" style={{ '--core': hue.core, '--text': hue.text } as React.CSSProperties}>
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.2, delay: 0.4, ease: 'easeOut' }}
        >
          <motion.div
            className="cloud-body room-bubble"
            style={{ '--gx': '34%', '--gy': '70%', '--rim': '210deg' } as React.CSSProperties}
            animate={{ y: [0, -5, 0] }}
            transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
          >
            <span className="cb-bloom" aria-hidden />
            <span className="cb-glass" aria-hidden />
            <span className="cb-rim" aria-hidden />
            <span className="cb-spec" aria-hidden />
            <span className="cloud-text room-title">{cloud.title}</span>
          </motion.div>
        </motion.div>
        </div>
      )}

      <motion.p
        className="room-note"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.2, delay: 1 }}
      >
        云朵内部，下一阶段开放
      </motion.p>

      {/* 从钻入的光雾中慢慢显影 */}
      <motion.div
        className="room-veil"
        style={{
          background: `radial-gradient(circle at 50% 45%, rgba(255,255,255,0.97), rgba(${hue.core}, 0.95) 70%)`,
        }}
        initial={{ opacity: 1 }}
        animate={{ opacity: 0 }}
        transition={{ duration: 1.3, ease: 'easeOut', delay: 0.1 }}
      />
    </motion.div>
  );
}
