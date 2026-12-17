import { useId } from 'react';
import type { CloudMotif } from '../db';
import { BubbleGlass } from './BubbleGlass';

interface Props {
  motif: CloudMotif;
  seed: string;
  core: string;
  /** mini 用于 2B 顶部紧凑标题 */
  mini?: boolean;
}

/**
 * 意象化核心光雾轮廓（纯柔焦高斯模糊 SVG 光雾，绝不做成硬边线条图标）。
 * - cap：学士帽（毕设/论文）
 * - book：微展书页（写作/阅读/作品集）
 * - wave：柔和浪花（游泳/运动）
 * - lighthouse：温柔灯塔（备考/选调）
 * - cloud：有机云泡
 */
export function MotifMist({ motif, seed, core, mini }: Props) {
  const uid = useId().replace(/:/g, '');
  if (motif === 'cloud') {
    return <BubbleGlass seed={seed} core={core} gx={0.4} gy={0.62} />;
  }

  const blurSoft = mini ? 3.2 : 4.2;
  const blurRim = mini ? 2.2 : 2.8;

  return (
    <svg className="motif-svg" viewBox="0 0 260 180" aria-hidden>
      <defs>
        <radialGradient id={`${uid}g`} cx="48%" cy="46%" r="55%">
          <stop offset="0" stopColor="#fff" stopOpacity="0.68" />
          <stop offset="0.55" stopColor={`rgb(${core})`} stopOpacity="0.46" />
          <stop offset="1" stopColor={`rgb(${core})`} stopOpacity="0.06" />
        </radialGradient>
        <filter id={`${uid}b`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation={blurSoft} />
        </filter>
        <filter id={`${uid}r`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation={blurRim} />
        </filter>
      </defs>

      {motif === 'cap' && (
        <g>
          {/* 外散同色柔雾 */}
          <ellipse cx="130" cy="96" rx="88" ry="56" fill={`rgb(${core})`} fillOpacity="0.24" filter={`url(#${uid}b)`} />
          {/* 帽筒（柔焦云团） */}
          <path
            d="M78 88 C78 134, 96 152, 130 152 C164 152, 182 134, 182 88 Z"
            fill={`url(#${uid}g)`}
            filter={`url(#${uid}b)`}
          />
          {/* 帽顶菱形（柔圆角、微起拱） */}
          <path
            d="M130 28 C140 28, 206 58, 214 68 C220 75, 146 112, 130 112 C114 112, 40 75, 46 68 C54 58, 120 28, 130 28 Z"
            fill={`url(#${uid}g)`}
            filter={`url(#${uid}b)`}
          />
          {/* 珠光柔焦边缘（无实线） */}
          <path
            d="M130 33 C144 35, 198 61, 206 69 C198 79, 144 106, 130 107 C116 106, 62 79, 54 69 C62 61, 116 35, 130 33 Z"
            fill="none"
            stroke="#fff"
            strokeOpacity="0.58"
            strokeWidth="5"
            filter={`url(#${uid}r)`}
          />
          {/* 轻垂流苏（柔雾丝） */}
          <path
            d="M188 78 Q197 96 196 120"
            fill="none"
            stroke="#fff"
            strokeOpacity="0.62"
            strokeWidth="3.2"
            strokeLinecap="round"
            filter={`url(#${uid}r)`}
          />
          <ellipse cx="196" cy="128" rx="7" ry="12" fill="#fff" fillOpacity="0.56" filter={`url(#${uid}r)`} />
        </g>
      )}

      {motif === 'book' && (
        <g>
          <ellipse cx="130" cy="94" rx="90" ry="54" fill={`rgb(${core})`} fillOpacity="0.22" filter={`url(#${uid}b)`} />
          <path
            d="M44 60 C72 44, 114 48, 130 66 C146 48, 188 44, 216 60 C218 96, 214 128, 204 138 C178 126, 144 130, 130 144 C116 130, 82 126, 56 138 C46 128, 42 96, 44 60 Z"
            fill={`url(#${uid}g)`}
            filter={`url(#${uid}b)`}
          />
          <path
            d="M52 64 C78 50, 114 54, 130 70 C146 54, 182 50, 208 64"
            fill="none"
            stroke="#fff"
            strokeOpacity="0.6"
            strokeWidth="5"
            strokeLinecap="round"
            filter={`url(#${uid}r)`}
          />
        </g>
      )}

      {motif === 'wave' && (
        <g>
          <ellipse cx="130" cy="96" rx="88" ry="52" fill={`rgb(${core})`} fillOpacity="0.22" filter={`url(#${uid}b)`} />
          <path
            d="M42 114 C56 64, 112 36, 152 54 C172 62, 168 82, 150 84 C174 80, 206 90, 218 118 C196 144, 72 146, 42 114 Z"
            fill={`url(#${uid}g)`}
            filter={`url(#${uid}b)`}
          />
          <path
            d="M56 106 C74 66, 120 48, 152 60"
            fill="none"
            stroke="#fff"
            strokeOpacity="0.6"
            strokeWidth="5.5"
            strokeLinecap="round"
            filter={`url(#${uid}r)`}
          />
        </g>
      )}

      {motif === 'lighthouse' && (
        <g>
          <ellipse cx="130" cy="96" rx="82" ry="58" fill={`rgb(${core})`} fillOpacity="0.22" filter={`url(#${uid}b)`} />
          <path
            d="M110 46 C118 32, 142 32, 150 46 L168 144 C150 154, 110 154, 92 144 Z"
            fill={`url(#${uid}g)`}
            filter={`url(#${uid}b)`}
          />
          {/* 塔顶微散雾晕 */}
          <ellipse cx="130" cy="50" rx="44" ry="18" fill="#fff" fillOpacity="0.45" filter={`url(#${uid}b)`} />
        </g>
      )}
    </svg>
  );
}
