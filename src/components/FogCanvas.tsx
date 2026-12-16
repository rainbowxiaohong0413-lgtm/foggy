import { useEffect, useRef } from 'react';

/**
 * 实时渲染的流动雾气（WebGL）。
 * - 天空：上雾蓝 → 中暖杏 → 下雾蓝紫的低饱和渐变，叠加缓慢漂移的暖色斑
 * - 地平线光带：远处一层亮雾，带来纵深
 * - 四层烟雾（远 / 中 / 近 / 高空）：两次域扭曲的分形噪声，丝丝缕缕、会翻卷；
 *   远层细、淡、慢，近层大、浓、快，形成视差和「缥缈深远」的层次
 * 以 0.6 倍分辨率渲染再放大（雾本来就是柔焦的），限制在 30 帧，页面隐藏时暂停，省电。
 * 调参请先用 scripts/fog-preview.mjs 离线预览，两边逻辑一一对应。
 */

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
// iPhone 的 GPU 上 mediump 是 16 位，噪声会出现色块，必须用 highp
precision highp float;
uniform vec2 uRes;
uniform float uTime;

vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(dot(hash2(i), f), dot(hash2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
    mix(dot(hash2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)), dot(hash2(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x),
    u.y);
}

float fbm4(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}

float fbm5(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}

// 一层烟雾：两次域扭曲，形成丝丝缕缕、会翻卷的烟状纹理。stretch 把纹理横向拉长
float smoke(vec2 p, float scale, float stretch, float t, float speed, float seed) {
  float x = p.x * scale;
  float y = p.y * scale * stretch;
  float q0 = fbm4(vec2(x + t * speed, y + seed));
  float q1 = fbm4(vec2(x + 5.2 - t * speed * 0.6, y + 1.3 + seed));
  float r0 = fbm4(vec2(x + 1.6 * q0 + 1.7 + t * speed * 0.8, y + 1.6 * q1 + 9.2));
  float r1 = fbm4(vec2(x + 1.6 * q0 + 8.3, y + 1.6 * q1 + 2.8 - t * speed * 0.5));
  return fbm5(vec2(x + 1.4 * r0 + t * speed * 1.2, y + 1.4 * r1));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;      // y 自下而上
  float y = 1.0 - uv.y;                   // 0 = 顶部，1 = 底部
  float aspect = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * aspect, uv.y);
  float t = uTime;

  // 天空：上雾蓝 → 中暖杏 → 下雾蓝紫（稍深一些，白色烟雾才看得见）
  vec3 top = vec3(0.790, 0.860, 0.918);
  vec3 mid = vec3(0.930, 0.875, 0.835);
  vec3 low = vec3(0.875, 0.883, 0.918);
  vec3 bot = vec3(0.900, 0.910, 0.938);
  vec3 col = mix(top, mid, smoothstep(0.06, 0.5, y));
  col = mix(col, low, smoothstep(0.5, 0.78, y));
  col = mix(col, bot, smoothstep(0.78, 1.0, y));

  // 暖色斑
  float warm = fbm4(vec2(p.x * 1.3 + t * 0.012, p.y * 1.3 - t * 0.008));
  col += vec3(0.03, 0.01, -0.02) * smoothstep(-0.1, 0.4, warm) * smoothstep(0.2, 0.6, y);

  // 地平线光带
  float hz = exp(-pow((y - 0.64) / 0.13, 2.0));
  col = mix(col, vec3(1.0, 0.99, 0.975), hz * 0.32);

  // 烟雾值大致分布在 -0.19 ~ 0.15：取上半部分作为雾丝，留出空隙才看得见形状
  // 远层：细、淡、慢，集中在地平线附近
  float far = smoke(p, 2.2, 2.8, t, 0.02, 0.0);
  col = mix(col, vec3(1.0, 0.995, 0.99), smoothstep(-0.04, 0.14, far) * 0.5 * exp(-pow((y - 0.58) / 0.2, 2.0)));

  // 中层：铺满中下部，一片片薄纱
  float midS = smoke(p, 1.3, 2.2, t, 0.035, 4.0);
  col = mix(col, vec3(1.0), smoothstep(-0.03, 0.15, midS) * 0.68 * smoothstep(0.25, 0.72, y));

  // 近层：最大、最快，从底部漫上来
  float nearS = smoke(p, 0.8, 1.7, t, 0.05, 11.0);
  col = mix(col, vec3(1.0), smoothstep(-0.02, 0.16, nearS) * 0.78 * smoothstep(0.5, 1.0, y));

  // 高空极淡的游丝
  float hi = smoke(p, 1.6, 3.4, t, 0.03, 20.0);
  col = mix(col, vec3(1.0), smoothstep(-0.02, 0.14, hi) * 0.25 * (1.0 - smoothstep(0.15, 0.45, y)));

  gl_FragColor = vec4(col, 1.0);
}
`;

const SCALE = 0.6;
const FRAME_MS = 1000 / 30;

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    if (import.meta.env.DEV) console.error('[fog] shader compile failed', gl.getShaderInfoLog(s));
    gl.deleteShader(s);
    return null;
  }
  return s;
}

export function FogCanvas({ onFail }: { onFail(): void }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext('webgl', {
      antialias: false,
      alpha: false,
      depth: false,
      powerPreference: 'low-power',
    });
    if (!canvas || !gl) {
      if (import.meta.env.DEV) console.error('[fog] WebGL unavailable');
      onFail();
      return;
    }

    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram();
    if (!vs || !fs || !prog) {
      onFail();
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      if (import.meta.env.DEV) console.error('[fog] link failed', gl.getProgramInfoLog(prog));
      onFail();
      return;
    }
    gl.useProgram(prog);

    // 一个覆盖全屏的大三角形
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, 'uRes');
    const uTime = gl.getUniformLocation(prog, 'uTime');

    const resize = () => {
      const w = Math.max(1, Math.round(canvas.clientWidth * SCALE));
      const h = Math.max(1, Math.round(canvas.clientHeight * SCALE));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.uniform2f(uRes, w, h);
    };

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // 起始时间带一点随机，每次打开雾的样子略有不同
    const t0 = performance.now() - Math.random() * 600_000;
    let raf = 0;
    let last = 0;

    const draw = (now: number) => {
      resize();
      gl.uniform1f(uTime, (now - t0) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < FRAME_MS) return;
      last = now;
      draw(now);
    };

    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !reduced) raf = requestAnimationFrame(loop);
    };

    if (reduced) draw(performance.now());
    else raf = requestAnimationFrame(loop);
    document.addEventListener('visibilitychange', onVisibility);

    // 尺寸变化（如 Safari 地址栏收起）会清空画布：立即重绘一帧，避免闪黑
    const ro = new ResizeObserver(() => draw(performance.now()));
    ro.observe(canvas);

    const onLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(raf);
      if (import.meta.env.DEV) console.error('[fog] WebGL context lost');
      onFail();
    };
    canvas.addEventListener('webglcontextlost', onLost);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onLost);
    };
  }, [onFail]);

  return <canvas ref={ref} className="fog-canvas" />;
}
