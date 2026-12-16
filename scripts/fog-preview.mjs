// 离线预览雾气着色器：与 FogCanvas.tsx 中的 GLSL 逻辑一一对应，输出 PNG 方便调参。
// 用法：node scripts/fog-preview.mjs [时间秒数] [输出路径] [宽度]
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const T = Number(process.argv[2] ?? 120);
const OUT = process.argv[3] ?? '/tmp/fog-preview.png';
const W = Number(process.argv[4] ?? 260);
const H = Math.round((W * 844) / 390);

const fract = (x) => x - Math.floor(x);
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function hash2(x, y) {
  const a = x * 127.1 + y * 311.7;
  const b = x * 269.5 + y * 183.3;
  return [-1 + 2 * fract(Math.sin(a) * 43758.5453), -1 + 2 * fract(Math.sin(b) * 43758.5453)];
}
function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const g = (cx, cy, dx, dy) => {
    const h = hash2(ix + cx, iy + cy);
    return h[0] * dx + h[1] * dy;
  };
  return mix(mix(g(0, 0, fx, fy), g(1, 0, fx - 1, fy), ux), mix(g(0, 1, fx, fy - 1), g(1, 1, fx - 1, fy - 1), ux), uy);
}
function fbm(x, y, oct = 4) {
  let v = 0, a = 0.5;
  for (let i = 0; i < oct; i++) {
    v += a * noise(x, y);
    const nx = 1.6 * x - 1.2 * y, ny = 1.2 * x + 1.6 * y;
    x = nx; y = ny; a *= 0.5;
  }
  return v;
}

/**
 * 一层烟雾：两次域扭曲的分形噪声，形成丝丝缕缕、会翻卷的烟状纹理（不是成团的云）。
 * stretch 把纹理横向拉长，像贴着地平线飘散的薄雾。
 */
function smoke(px, py, scale, stretch, t, speed, seed) {
  const x = px * scale, y = py * scale * stretch;
  const q0 = fbm(x + t * speed, y + seed);
  const q1 = fbm(x + 5.2 - t * speed * 0.6, y + 1.3 + seed);
  const r0 = fbm(x + 1.6 * q0 + 1.7 + t * speed * 0.8, y + 1.6 * q1 + 9.2);
  const r1 = fbm(x + 1.6 * q0 + 8.3, y + 1.6 * q1 + 2.8 - t * speed * 0.5);
  return fbm(x + 1.4 * r0 + t * speed * 1.2, y + 1.4 * r1, 5);
}

function shade(uvx, uvy, aspect, t) {
  const y = 1 - uvy; // 0 顶部，1 底部
  const px = uvx * aspect, py = uvy;

  // 天空：上雾蓝 → 中暖杏 → 下雾蓝紫（稍深一些，白色烟雾才看得见）
  const top = [0.79, 0.86, 0.918], mid = [0.93, 0.875, 0.835], low = [0.875, 0.883, 0.918], bot = [0.9, 0.91, 0.938];
  let col = mix3(top, mid, smoothstep(0.06, 0.5, y));
  col = mix3(col, low, smoothstep(0.5, 0.78, y));
  col = mix3(col, bot, smoothstep(0.78, 1.0, y));

  // 冷暖色斑
  const warm = fbm(px * 1.3 + t * 0.012, py * 1.3 - t * 0.008);
  const wk = smoothstep(-0.1, 0.4, warm) * smoothstep(0.2, 0.6, y);
  col = [col[0] + 0.03 * wk, col[1] + 0.01 * wk, col[2] - 0.02 * wk];

  // 地平线光带：远处的一层亮雾，带来纵深
  const hz = Math.exp(-Math.pow((y - 0.64) / 0.13, 2));
  col = mix3(col, [1.0, 0.99, 0.975], hz * 0.32);

  // 烟雾值大致分布在 -0.19 ~ 0.15：取上半部分作为雾丝，留出空隙才看得见形状
  // 远层烟雾：细、淡、慢，集中在地平线附近
  const far = smoke(px, py, 2.2, 2.8, t, 0.02, 0.0);
  const farA = smoothstep(-0.04, 0.14, far) * 0.5 * Math.exp(-Math.pow((y - 0.58) / 0.2, 2));
  col = mix3(col, [1.0, 0.995, 0.99], farA);

  // 中层烟雾：铺满中下部，一片片薄纱
  const midS = smoke(px, py, 1.3, 2.2, t, 0.035, 4.0);
  const midA = smoothstep(-0.03, 0.15, midS) * 0.68 * smoothstep(0.25, 0.72, y);
  col = mix3(col, [1.0, 1.0, 1.0], midA);

  // 近层烟雾：最大、最快，从底部漫上来
  const near = smoke(px, py, 0.8, 1.7, t, 0.05, 11.0);
  const nearA = smoothstep(-0.02, 0.16, near) * 0.78 * smoothstep(0.5, 1.0, y);
  col = mix3(col, [1.0, 1.0, 1.0], nearA);

  // 高空极淡的游丝
  const hi = smoke(px, py, 1.6, 3.4, t, 0.03, 20.0);
  col = mix3(col, [1, 1, 1], smoothstep(-0.02, 0.14, hi) * 0.25 * (1 - smoothstep(0.15, 0.45, y)));

  return col;
}

// PNG 输出
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
const raw = Buffer.alloc((W * 3 + 1) * H);
let o = 0;
for (let row = 0; row < H; row++) {
  raw[o++] = 0;
  const uvy = 1 - (row + 0.5) / H;
  for (let x = 0; x < W; x++) {
    const c = shade((x + 0.5) / W, uvy, W / H, T);
    raw[o++] = Math.round(clamp(c[0], 0, 1) * 255);
    raw[o++] = Math.round(clamp(c[1], 0, 1) * 255);
    raw[o++] = Math.round(clamp(c[2], 0, 1) * 255);
  }
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
writeFileSync(OUT, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log(OUT);
