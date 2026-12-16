// 生成 PWA 图标：柔和天空渐变 + 一团弥散光雾云朵。纯 Node 实现，无需图像库。
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size, pixel) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  let o = 0;
  for (let y = 0; y < size; y++) {
    raw[o++] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b] = pixel((x + 0.5) / size, (y + 0.5) / size, x, y);
      raw[o++] = r;
      raw[o++] = g;
      raw[o++] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB，iOS 图标需不透明
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

// 天空：上雾蓝 → 中暖杏 → 下雾白（图标尺寸小，稍微加深一点对比）
const TOP = [190, 213, 233];
const MID = [233, 218, 204];
const LOW = [226, 232, 240];

// 云朵由几团柔光叠成
const PUFFS = [
  { x: 0.5, y: 0.44, r: 0.24, a: 1 },
  { x: 0.32, y: 0.55, r: 0.17, a: 1 },
  { x: 0.68, y: 0.53, r: 0.19, a: 1 },
  { x: 0.5, y: 0.6, r: 0.2, a: 1 },
];

/** 整数哈希噪声，避免条纹 */
function noise(x, y) {
  let h = (x * 374761393 + y * 668265263) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function pixel(u, v, px, py) {
  let c = v < 0.5 ? mix3(TOP, MID, smooth(0, 0.5, v)) : mix3(MID, LOW, smooth(0.5, 1, v));
  let cloud = 0;
  for (const p of PUFFS) {
    const d = Math.hypot(u - p.x, v - p.y) / p.r;
    cloud = Math.max(cloud, p.a * (1 - smooth(0.6, 1.15, d)));
  }
  // 云朵本体：顶部高光白，底部微微透出雾蓝
  const cloudColor = mix3([255, 255, 255], [214, 228, 242], smooth(0.36, 0.78, v));
  c = mix3(c, cloudColor, cloud * 0.95);
  // 极轻的胶片颗粒
  const grain = (noise(px, py) - 0.5) * 6;
  return c.map((ch) => Math.round(Math.min(255, Math.max(0, ch + grain))));
}

mkdirSync('public/icons', { recursive: true });
for (const [name, size] of [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['apple-touch-icon.png', 180],
]) {
  writeFileSync(`public/icons/${name}`, png(size, pixel));
  console.log(`public/icons/${name}`);
}
