import { useMemo } from 'react';
import { motion } from 'motion/react';
import type { Hue } from '../palette';
import type { Pos } from './layout';

/** 云朵化成雨滴落下：极细、低透明度的柔和雨丝，落在其他云朵后面 */
export function RainDrops({ pos, hue }: { pos: Pos; hue: Hue }) {
  const drops = useMemo(
    () =>
      Array.from({ length: 16 }, () => ({
        dx: (Math.random() - 0.5) * 100,
        dy: 10 + Math.random() * 24,
        delay: 0.2 + Math.random() * 0.7,
        len: 8 + Math.random() * 8,
        dist: 110 + Math.random() * 120,
      })),
    [],
  );

  return (
    <div className="rain" style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%` }} aria-hidden>
      {drops.map((d, i) => (
        <motion.span
          key={i}
          className="drop"
          style={{
            left: d.dx,
            top: d.dy,
            height: d.len,
            background: `linear-gradient(rgba(${hue.text}, 0), rgba(${hue.text}, 0.22))`,
          }}
          initial={{ y: 0, opacity: 0 }}
          animate={{ y: d.dist, opacity: [0, 1, 0] }}
          transition={{ duration: 1.4, delay: d.delay, ease: 'easeIn' }}
        />
      ))}
    </div>
  );
}
