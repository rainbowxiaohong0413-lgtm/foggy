import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { useVisualViewport } from '../hooks/useVisualViewport';

export interface CondenseInputHandle {
  /** 在指尖位置聚雾并弹出键盘。必须在点击事件里同步调用，iOS 才会弹键盘 */
  open(at: { x: number; y: number }): void;
  close(): void;
  isActive(): boolean;
}

interface Props {
  onSubmit(text: string, at: { x: number; y: number }): void;
  onClose(): void;
}

const KEYBOARD_MARGIN = 90;

/**
 * 点雾成云的输入：常驻在页面里（透明），点击时移动到指尖并聚焦。
 * 回车或点别处即确认；内容为空则雾散去。
 */
export const CondenseInput = forwardRef<CondenseInputHandle, Props>(function CondenseInput(
  { onSubmit, onClose },
  ref,
) {
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  const [at, setAt] = useState<{ x: number; y: number }>({ x: window.innerWidth / 2, y: window.innerHeight * 0.75 });
  const [value, setValue] = useState('');
  const valueRef = useRef('');
  const vv = useVisualViewport();
  const atRef = useRef(at);

  useImperativeHandle(ref, () => ({
    open(p) {
      atRef.current = p;
      // 先同步摆好位置，再聚焦，避免 iOS 把视口滚到旧位置
      if (wrapRef.current) {
        wrapRef.current.style.left = `${clampX(p.x)}px`;
        wrapRef.current.style.top = `${p.y}px`;
      }
      setAt(p);
      inputRef.current?.focus({ preventScroll: true });
    },
    close() {
      inputRef.current?.blur();
    },
    isActive() {
      return document.activeElement === inputRef.current;
    },
  }));

  /** 提交内容并清空；可重复调用，不会重复创建 */
  const commit = () => {
    const text = valueRef.current.trim();
    valueRef.current = '';
    setValue('');
    if (text) onSubmit(text, atRef.current);
  };

  const finish = () => {
    commit();
    setActive(false);
    onClose();
  };

  // 键盘弹出时，把输入框推到键盘上方
  const top = Math.min(at.y, vv.offsetTop + vv.height - KEYBOARD_MARGIN);

  return (
    <div
      ref={wrapRef}
      className={`condense${active ? ' on' : ''}`}
      style={{ left: clampX(at.x), top }}
    >
      <div className="condense-glow" />
      {/* 用 form 接住回车 / iOS 键盘的「完成」，比监听按键更可靠 */}
      <form
        className="condense-form"
        onSubmit={(e) => {
          e.preventDefault();
          commit();
          inputRef.current?.blur();
        }}
      >
      <input
        ref={inputRef}
        value={value}
        maxLength={24}
        enterKeyHint="done"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        aria-label="你在想什么"
        onChange={(e) => {
          valueRef.current = e.target.value;
          setValue(e.target.value);
        }}
        onFocus={() => setActive(true)}
        onBlur={finish}
      />
      </form>
    </div>
  );
});

function clampX(x: number): number {
  const w = window.innerWidth;
  const half = Math.min(w * 0.35, 150);
  return Math.min(w - half, Math.max(half, x));
}
