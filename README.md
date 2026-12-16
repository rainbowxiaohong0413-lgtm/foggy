# Foggy · 手机网页 App

线上地址：https://rainbowxiaohong0413-lgtm.github.io/foggy/
推送到 `main` 分支后，GitHub Actions 会自动构建并发布（约 1 分钟）。

## 本地运行

Node.js 放在项目根目录的 `.tools/node` 里（不影响系统）。在 `app` 目录下：

```bash
export PATH="$(pwd)/../.tools/node/bin:$PATH"
npm run dev      # 开发预览，手机和电脑连同一个 Wi-Fi，用终端里显示的 Network 地址打开
npm run build    # 打包到 dist/
npm run icons    # 重新生成图标
```

## 目录

```
src/
  App.tsx                 页面切换：天空 ↔ 云朵内部，总览抽屉
  db.ts                   本地数据库（IndexedDB / Dexie）
  palette.ts              云朵光色
  styles/                 全局样式与视觉变量
  components/
    MistBackground.tsx    流动大雾背景
    BottomHandle.tsx      底部微光条
  layer1/                 第一层 · 聚雾成云
    SkyLayer.tsx          天空、点雾成云、长按化雨、钻入云层
    CloudBubble.tsx       单朵云
    CondenseInput.tsx     聚雾输入
    RainDrops.tsx         化雨动画
    layout.ts             云朵按明晰程度分层排布
  layer2/CloudRoom.tsx    第二层（占位）
  layer3/OverviewSheet.tsx 第三层（占位外壳）
```

## 视觉规则

全部遵守 `../DESIGN_SPEC.md` 的「视觉禁用清单」：无大色块、无描边圆环、无高饱和实色、无荧光、无生硬渐变。文字一律 `rgba(var(--ink), 透明度)`。
