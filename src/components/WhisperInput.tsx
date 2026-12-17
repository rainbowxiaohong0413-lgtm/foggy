import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import './whisper.css';

interface Props {
  placeholder: string;
  /** 仅在回应用户输入或 2A 追问缺失项时传入；默认空，绝不主动打扰 */
  whisper?: string;
  /** 每次数值变化时触发一次轻柔水平抖动（如点击 2A 缺失节点） */
  shakeKey?: number;
  busy?: boolean;
  onSubmit(text: string): void;
  onAttach?(file: File): void;
}

/**
 * 底部多模态输入框（2A / 2B / 第三层统一使用）。
 * 磨砂半透明胶囊，支持自然语言输入、附件投喂、语音听写。
 */
export function WhisperInput({ placeholder, whisper, shakeKey = 0, busy, onSubmit, onAttach }: Props) {
  const [value, setValue] = useState('');
  const [listening, setListening] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const send = () => {
    const t = value.trim();
    if (!t || busy) return;
    setValue('');
    onSubmit(t);
  };

  /** 语音输入：桌面/支持的浏览器走 Web Speech API；iPhone Safari 聚焦输入框方便直接点键盘听写 */
  const handleMic = () => {
    const SR =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike })
        .SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;

    if (!SR) {
      inputRef.current?.focus();
      return;
    }
    try {
      const rec = new SR();
      rec.lang = 'zh-CN';
      rec.interimResults = false;
      setListening(true);
      rec.onresult = (e) => {
        const text = e.results?.[0]?.[0]?.transcript?.trim();
        if (text) setValue((v) => (v ? `${v} ${text}` : text));
        setListening(false);
        inputRef.current?.focus();
      };
      rec.onerror = () => {
        setListening(false);
        inputRef.current?.focus();
      };
      rec.onend = () => setListening(false);
      rec.start();
    } catch {
      setListening(false);
      inputRef.current?.focus();
    }
  };

  return (
    <div className="whisper-dock">
      {whisper && (
        <motion.p
          key={whisper}
          className="whisper-line"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
        >
          {whisper}
        </motion.p>
      )}

      <motion.form
        key={shakeKey}
        className="whisper-pill"
        animate={shakeKey ? { x: [0, -6, 6, -3, 3, 0] } : undefined}
        transition={{ duration: 0.36, ease: 'easeInOut' }}
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <button
          type="button"
          className="whisper-icon"
          aria-label="添加资料"
          onClick={() => (onAttach ? fileRef.current?.click() : inputRef.current?.focus())}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <path d="M9 3.5v11M3.5 9h11" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
          </svg>
        </button>

        <input
          ref={inputRef}
          className="whisper-field"
          value={value}
          placeholder={busy ? '正在理清思绪…' : placeholder}
          enterKeyHint="send"
          autoComplete="off"
          onChange={(e) => setValue(e.target.value)}
        />

        <button
          type="button"
          className={`whisper-icon${listening ? ' listening' : ''}`}
          aria-label="语音输入"
          onClick={handleMic}
        >
          <svg width="16" height="18" viewBox="0 0 16 18" fill="none">
            <rect x="5" y="1.5" width="6" height="9.5" rx="3" stroke="currentColor" strokeWidth="1.3" />
            <path
              d="M2.5 8.5a5.5 5.5 0 0011 0M8 14v2.8"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
          </svg>
        </button>

        {onAttach && (
          <input
            ref={fileRef}
            type="file"
            accept="image/*,.txt,.md,.pdf"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) onAttach(f);
            }}
          />
        )}
      </motion.form>
    </div>
  );
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results?: { 0?: { 0?: { transcript?: string } } } }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
}
