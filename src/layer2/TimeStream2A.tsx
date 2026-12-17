import { useState } from 'react';
import { addDays, diffDays, shortMD, todayISO } from '../dates';
import { newId, type Cloud, type Milestone } from '../db';

interface Props {
  cloud: Cloud;
  onUpdate(patch: Partial<Cloud>): void;
  onAskTime(): void;
}

/**
 * 2A 底部独立线性时间流：
 * - 不与中心核心云连线，上方留出完整呼吸带
 * - 细线与圆点均为哑光、低饱和、半透明，两端自然淡出，无发光、无描边圆环
 * - 轻点起止日期可调边界；轻点时间流可添里程碑；轻点里程碑可编辑或融化
 */
export function TimeStream2A({ cloud, onUpdate, onAskTime }: Props) {
  const [editing, setEditing] = useState<'bounds' | 'addMs' | Milestone | null>(null);
  const [sVal, setSVal] = useState(cloud.startDate || todayISO());
  const [eVal, setEVal] = useState(cloud.endDate || addDays(todayISO(), 14));
  const [msDate, setMsDate] = useState(addDays(cloud.startDate || todayISO(), 5));
  const [msLabel, setMsLabel] = useState('');

  const hasBounds = Boolean(cloud.startDate && cloud.endDate);
  const milestones = [...(cloud.milestones ?? [])].sort((a, b) => a.date.localeCompare(b.date));

  const openBounds = () => {
    setSVal(cloud.startDate || todayISO());
    setEVal(cloud.endDate || addDays(todayISO(), 14));
    setEditing('bounds');
  };

  const openAddMs = () => {
    if (!hasBounds) {
      onAskTime();
      return;
    }
    const mid = addDays(cloud.startDate!, Math.max(1, Math.floor(diffDays(cloud.startDate!, cloud.endDate!) / 2)));
    setMsDate(mid);
    setMsLabel('');
    setEditing('addMs');
  };

  const openEditMs = (m: Milestone) => {
    setMsDate(m.date);
    setMsLabel(m.label);
    setEditing(m);
  };

  const saveBounds = () => {
    const start = sVal || todayISO();
    const end = eVal && eVal >= start ? eVal : addDays(start, 7);
    onUpdate({ startDate: start, endDate: end });
    setEditing(null);
  };

  const saveMs = () => {
    const label = msLabel.trim();
    if (!label || !msDate) {
      setEditing(null);
      return;
    }
    if (editing && typeof editing === 'object') {
      onUpdate({
        milestones: milestones.map((m) => (m.id === editing.id ? { ...m, date: msDate, label: label.slice(0, 10) } : m)),
      });
    } else {
      onUpdate({ milestones: [...milestones, { id: newId(), date: msDate, label: label.slice(0, 10) }] });
    }
    setEditing(null);
  };

  const removeMs = (id: string) => {
    onUpdate({ milestones: milestones.filter((m) => m.id !== id) });
    setEditing(null);
  };

  // 精确匹配 SVG 波浪路径（M 4 28 C 90 16, 160 16, 224 28 C 266 35, 294 27, 316 24），
  // 让每个哑光圆点严丝合缝落在细线上，文字干净垂在下方绝不穿线
  const span = hasBounds ? Math.max(1, diffDays(cloud.startDate!, cloud.endDate!)) : 14;
  const xFor = (iso: string) => {
    const t = Math.min(0.84, Math.max(0.16, diffDays(cloud.startDate!, iso) / span));
    return 10 + t * 80;
  };
  const yWave = (pct: number) => {
    const u = (pct - 10) / 80; // 0 ~ 1
    return 25 - Math.sin(u * Math.PI * 1.65) * 4.5;
  };

  // 由同一组采样点拼出平滑 SVG 波浪，确保圆点与细线 100% 重合
  const wavePath = (() => {
    const pts: string[] = [];
    for (let i = 0; i <= 24; i++) {
      const pct = 2 + (i / 24) * 96;
      const x = (pct / 100) * 320;
      const y = yWave(pct);
      pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return pts.join(' ');
  })();

  return (
    <div className="ts2a">
      {/* 哑光半透明细波浪线，两端自然淡出 */}
      <svg className="ts2a-svg" viewBox="0 0 320 56" preserveAspectRatio="none" onClick={openAddMs}>
        <defs>
          <linearGradient id="tsFade" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgb(92,114,136)" stopOpacity="0" />
            <stop offset="10%" stopColor="rgb(92,114,136)" stopOpacity="0.34" />
            <stop offset="90%" stopColor="rgb(92,114,136)" stopOpacity="0.34" />
            <stop offset="100%" stopColor="rgb(92,114,136)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d={wavePath}
          fill="none"
          stroke="url(#tsFade)"
          strokeWidth="1.4"
          strokeDasharray={hasBounds ? undefined : '4 5'}
        />
      </svg>

      {hasBounds ? (
        <>
          <button
            type="button"
            className="ts2a-pt"
            style={{ left: '10%', top: `${yWave(10)}px` }}
            onClick={openBounds}
          >
            <i className="ts2a-dot" />
            <span className="ts2a-lbl">{shortMD(cloud.startDate!)}</span>
          </button>

          {milestones.map((m) => {
            const x = xFor(m.date);
            return (
              <button
                key={m.id}
                type="button"
                className="ts2a-pt"
                style={{ left: `${x}%`, top: `${yWave(x)}px` }}
                onClick={() => openEditMs(m)}
              >
                <i className="ts2a-dot" />
                <span className="ts2a-lbl">
                  {shortMD(m.date)}
                  <br />
                  {m.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            className="ts2a-pt"
            style={{ left: '90%', top: `${yWave(90)}px` }}
            onClick={openBounds}
          >
            <i className="ts2a-dot" />
            <span className="ts2a-lbl">{shortMD(cloud.endDate!)}</span>
          </button>
        </>
      ) : (
        <button type="button" className="ts2a-missing" onClick={openBounds}>
          ? 设定起止时间
        </button>
      )}

      {editing && (
        <div className="pop-scrim" onClick={() => setEditing(null)}>
          <div className="pop-card" onClick={(e) => e.stopPropagation()}>
            {editing === 'bounds' ? (
              <>
                <p className="pop-title">时间边界</p>
                <label className="pop-row">
                  <span>开始</span>
                  <input type="date" value={sVal} onChange={(e) => setSVal(e.target.value)} />
                </label>
                <label className="pop-row">
                  <span>结束</span>
                  <input type="date" value={eVal} onChange={(e) => setEVal(e.target.value)} />
                </label>
                <div className="pop-actions">
                  <button type="button" onClick={() => setEditing(null)}>
                    取消
                  </button>
                  <button type="button" className="pop-primary" onClick={saveBounds}>
                    确定
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="pop-title">{editing === 'addMs' ? '添加里程碑' : '里程碑'}</p>
                <label className="pop-row">
                  <span>日期</span>
                  <input type="date" value={msDate} onChange={(e) => setMsDate(e.target.value)} />
                </label>
                <label className="pop-row">
                  <span>名称</span>
                  <input
                    type="text"
                    maxLength={10}
                    placeholder="如：导师看提纲"
                    value={msLabel}
                    onChange={(e) => setMsLabel(e.target.value)}
                  />
                </label>
                <div className="pop-actions">
                  {typeof editing === 'object' && (
                    <button type="button" onClick={() => removeMs(editing.id)}>
                      融化
                    </button>
                  )}
                  <button type="button" onClick={() => setEditing(null)}>
                    取消
                  </button>
                  <button type="button" className="pop-primary" onClick={saveMs}>
                    确定
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
