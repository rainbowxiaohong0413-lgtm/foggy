import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { newId, type Cloud, type CloudMotif, type NoteItem } from '../db';
import { hueOf } from '../palette';
import { MotifMist } from '../components/MotifMist';
import { TimeStream2A } from './TimeStream2A';

interface Props {
  cloud: Cloud;
  ready: boolean;
  onUpdate(patch: Partial<Cloud>): void;
  onAskMissing(branch: 'goal' | 'resource' | 'time', prompt: string): void;
}

const MOTIFS: CloudMotif[] = ['cap', 'book', 'wave', 'lighthouse', 'cloud'];

/**
 * 2A 幕 · 星轨光丝 + 独立线性时间流：
 * - 上中：意象化核心光雾云（轻点切换意象）
 * - 中部左右对称双翼：左「目标规范」（雾蓝）、右「资源限制」（暖砂）
 * - 宽阔留白带（绝不与下方时间流连线）
 * - 下部：独立横向哑光线性时间流
 */
export function Constellation2A({ cloud, onUpdate, onAskMissing }: Props) {
  const hue = hueOf(cloud.hue);
  const goals = cloud.goals ?? [];
  const resources = cloud.resources ?? [];
  const motif: CloudMotif = cloud.motif ?? 'cloud';

  // 节点查看 / 编辑 / 长按融化状态
  const [inspect, setInspect] = useState<{ branch: 'goal' | 'resource'; item: NoteItem } | null>(null);
  const [editingText, setEditingText] = useState(false);
  const [draft, setDraft] = useState('');
  const [meltId, setMeltId] = useState<string | null>(null);
  const pressTimer = useRef<number | undefined>(undefined);
  const longFired = useRef(false);

  const cycleMotif = () => {
    const idx = MOTIFS.indexOf(motif);
    onUpdate({ motif: MOTIFS[(idx + 1) % MOTIFS.length] });
  };

  const addQuickItem = (branch: 'goal' | 'resource') => {
    onAskMissing(
      branch,
      branch === 'goal' ? '这一步做到什么程度，才算心里踏实呢？' : '手头有哪些现成资料，每天大概能留出多少时间呢？',
    );
  };

  const startLong = (id: string) => {
    longFired.current = false;
    window.clearTimeout(pressTimer.current);
    pressTimer.current = window.setTimeout(() => {
      longFired.current = true;
      setMeltId(id);
    }, 480);
  };

  const cancelLong = () => {
    window.clearTimeout(pressTimer.current);
  };

  const meltNode = (branch: 'goal' | 'resource', id: string) => {
    setMeltId(null);
    if (branch === 'goal') onUpdate({ goals: goals.filter((g) => g.id !== id) });
    else onUpdate({ resources: resources.filter((r) => r.id !== id) });
  };

  const saveInspect = () => {
    if (!inspect) return;
    const text = draft.trim();
    if (!text) {
      meltNode(inspect.branch, inspect.item.id);
    } else if (inspect.branch === 'goal') {
      const exists = goals.some((g) => g.id === inspect.item.id);
      onUpdate({
        goals: exists
          ? goals.map((g) => (g.id === inspect.item.id ? { ...g, text } : g))
          : [...goals, { id: inspect.item.id, text }],
      });
    } else {
      const exists = resources.some((r) => r.id === inspect.item.id);
      onUpdate({
        resources: exists
          ? resources.map((r) => (r.id === inspect.item.id ? { ...r, text } : r))
          : [...resources, { id: inspect.item.id, text }],
      });
    }
    setInspect(null);
    setEditingText(false);
  };

  const addEmptyAndEdit = (branch: 'goal' | 'resource') => {
    const item: NoteItem = { id: newId(), text: '' };
    setInspect({ branch, item });
    setDraft('');
    setEditingText(true);
  };

  return (
    <div className="c2a" onClick={() => meltId && setMeltId(null)}>
      {/* 居中对称星轨（绝对定位 SVG 细光丝，仅连接核心云与左右主节点，不连下方时间流） */}
      <div className="c2a-stage">
        <svg className="c2a-threads" viewBox="0 0 360 260" preserveAspectRatio="none" aria-hidden>
          <path d="M 136 134 Q 100 152 92 178" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="1.25" />
          <path d="M 224 134 Q 260 156 268 186" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="1.25" />
        </svg>

        {/* 上中：意象化核心光雾云 */}
        <motion.button
          type="button"
          className="c2a-core"
          style={{ '--core': hue.core, '--text': hue.text } as React.CSSProperties}
          animate={{ y: [0, -4, 0] }}
          transition={{ duration: 7.5, repeat: Infinity, ease: 'easeInOut' }}
          onClick={cycleMotif}
          title="轻点切换意象轮廓"
        >
          <MotifMist motif={motif} seed={cloud.id} core={hue.core} />
          <span className="c2a-core-title">{cloud.title}</span>
        </motion.button>

        {/* 中部左右对称双翼 */}
        <div className="c2a-wings">
          {/* 左翼：目标规范（雾蓝） */}
          <div className="c2a-wing left">
            <button type="button" className="c2a-parent blue" onClick={() => addQuickItem('goal')}>
              目标规范
            </button>
            <div className="c2a-children">
              {goals.map((g) => (
                <div key={g.id} className="c2a-wisp-wrap">
                  <button
                    type="button"
                    className="c2a-wisp blue"
                    onPointerDown={() => startLong(g.id)}
                    onPointerUp={() => {
                      cancelLong();
                      if (!longFired.current) {
                        setInspect({ branch: 'goal', item: g });
                        setDraft(g.text);
                        setEditingText(false);
                      }
                    }}
                    onPointerLeave={cancelLong}
                  >
                    {g.text}
                  </button>
                  {meltId === g.id && (
                    <button
                      type="button"
                      className="c2a-melt"
                      onClick={(e) => {
                        e.stopPropagation();
                        meltNode('goal', g.id);
                      }}
                    >
                      融化
                    </button>
                  )}
                </div>
              ))}
              {goals.length === 0 && (
                <button
                  type="button"
                  className="c2a-wisp missing"
                  onClick={() => addQuickItem('goal')}
                >
                  ? 明确目标
                </button>
              )}
            </div>
          </div>

          {/* 右翼：资源限制（暖砂） */}
          <div className="c2a-wing right">
            <button type="button" className="c2a-parent warm" onClick={() => addQuickItem('resource')}>
              资源限制
            </button>
            <div className="c2a-children">
              {resources.map((r) => (
                <div key={r.id} className="c2a-wisp-wrap">
                  <button
                    type="button"
                    className="c2a-wisp warm"
                    onPointerDown={() => startLong(r.id)}
                    onPointerUp={() => {
                      cancelLong();
                      if (!longFired.current) {
                        setInspect({ branch: 'resource', item: r });
                        setDraft(r.text);
                        setEditingText(false);
                      }
                    }}
                    onPointerLeave={cancelLong}
                  >
                    {r.text}
                  </button>
                  {meltId === r.id && (
                    <button
                      type="button"
                      className="c2a-melt"
                      onClick={(e) => {
                        e.stopPropagation();
                        meltNode('resource', r.id);
                      }}
                    >
                      融化
                    </button>
                  )}
                </div>
              ))}
              {resources.length === 0 && (
                <button
                  type="button"
                  className="c2a-wisp missing"
                  onClick={() => addQuickItem('resource')}
                >
                  ? 每日可用时长
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 宽阔雾气留白带之后，独立悬浮的线性时间流 */}
      <TimeStream2A
        cloud={cloud}
        onUpdate={onUpdate}
        onAskTime={() => onAskMissing('time', '大概打算从哪天开始、什么时候收尾？')}
      />

      {/* 单击普通节点拉近查看，双击内容编辑 */}
      {inspect && (
        <div className="pop-scrim" onClick={() => setInspect(null)}>
          <div className="pop-card" onClick={(e) => e.stopPropagation()}>
            <p className="pop-title">{inspect.branch === 'goal' ? '目标规范' : '资源限制'}</p>
            {editingText ? (
              <input
                className="pop-edit"
                autoFocus
                maxLength={24}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && saveInspect()}
              />
            ) : (
              <p className="pop-body" onDoubleClick={() => setEditingText(true)} onClick={() => setEditingText(true)}>
                {inspect.item.text}
              </p>
            )}
            <div className="pop-actions">
              <button type="button" onClick={() => { meltNode(inspect.branch, inspect.item.id); setInspect(null); }}>
                融化
              </button>
              <button type="button" onClick={() => addEmptyAndEdit(inspect.branch)}>
                再加一条
              </button>
              {editingText ? (
                <button type="button" className="pop-primary" onClick={saveInspect}>
                  保存
                </button>
              ) : (
                <button type="button" className="pop-primary" onClick={() => setEditingText(true)}>
                  编辑
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
