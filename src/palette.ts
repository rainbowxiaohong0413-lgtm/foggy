/**
 * 云朵光色：统一取自天空与晨雾的低饱和、克制色系（避免五彩高明度带来的廉价感）。
 * core：光雾本体颜色（RGB，明度略压低，不发白刺眼）；text：同色系更深一阶，沉在泡泡内部。
 */
export interface Hue {
  name: string;
  core: string;
  text: string;
}

export const HUES: Hue[] = [
  { name: 'mist', core: '188, 208, 224', text: '76, 98, 118' },
  { name: 'linen', core: '220, 206, 190', text: '120, 100, 82' },
  { name: 'slate', core: '192, 210, 212', text: '74, 100, 104' },
  { name: 'dusk', core: '202, 200, 218', text: '94, 92, 118' },
  { name: 'sand', core: '216, 204, 198', text: '116, 96, 90' },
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
