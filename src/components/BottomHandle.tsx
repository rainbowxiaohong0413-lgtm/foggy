import { motion } from 'motion/react';

/** 底部微光条：上滑或轻点，呼出第三层「晴空总览」 */
export function BottomHandle({ onOpen }: { onOpen(): void }) {
  return (
    <motion.div
      className="handle-zone"
      onTap={onOpen}
      onPanEnd={(_, info) => {
        if (info.offset.y < -36 || info.velocity.y < -300) onOpen();
      }}
      aria-label="打开总览"
      role="button"
    >
      <div className="handle-bar" />
    </motion.div>
  );
}
