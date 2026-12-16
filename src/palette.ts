/**
 * 云朵光色：低饱和、半透明。
 * core：光雾本体颜色（RGB）；text：同色系更深一阶，用于沉在泡泡里的文字。
 */
export interface Hue {
  name: string;
  core: string;
  text: string;
}

export const HUES: Hue[] = [
  { name: 'mist', core: '210, 228, 243', text: '82, 106, 130' },
  { name: 'apricot', core: '249, 222, 194', text: '146, 108, 78' },
  { name: 'cyan', core: '208, 236, 234', text: '74, 118, 114' },
  { name: 'lavender', core: '225, 219, 246', text: '108, 100, 146' },
  { name: 'rose', core: '246, 220, 218', text: '142, 100, 98' },
];

export function hueOf(index: number): Hue {
  return HUES[((index % HUES.length) + HUES.length) % HUES.length];
}

/** 选一个当前天空里用得最少的光色，让天空颜色自然错落 */
export function pickHue(used: number[]): number {
  const counts = HUES.map((_, i) => used.filter((u) => u === i).length);
  const min = Math.min(...counts);
  const options = counts.flatMap((c, i) => (c === min ? [i] : []));
  return options[Math.floor(Math.random() * options.length)];
}
