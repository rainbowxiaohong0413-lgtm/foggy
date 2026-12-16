import { useCallback, useState } from 'react';
import { FogCanvas } from './FogCanvas';
import './mist.css';

/**
 * 流动大雾背景。优先用 WebGL 实时渲染有体积的雾；
 * 设备不支持时退回纯 CSS 的柔光渐变版本。
 */
export function MistBackground() {
  const [glFailed, setGlFailed] = useState(false);
  const onFail = useCallback(() => setGlFailed(true), []);

  return (
    <div className="mist" aria-hidden>
      <div className="mist-base" />
      {glFailed ? (
        <>
          <div className="mist-blob b1" />
          <div className="mist-blob b2" />
          <div className="mist-blob b3" />
          <div className="mist-blob b4" />
          <div className="fog-bank">
            <div className="fog f1" />
            <div className="fog f2" />
            <div className="fog f3" />
            <div className="fog f4" />
          </div>
        </>
      ) : (
        <FogCanvas onFail={onFail} />
      )}
      <div className="grain" />
    </div>
  );
}
