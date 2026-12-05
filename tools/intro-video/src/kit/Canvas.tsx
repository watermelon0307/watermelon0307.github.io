import React from "react";
import { H, W } from "../theme";
import type { Pose } from "./camera";

/** 大畫布：依鏡頭姿態平移／縮放，並在高速移動時加方向性動態模糊。 */
export const Canvas: React.FC<{
  cam: Pose;
  blurX?: number;
  blurY?: number;
  children: React.ReactNode;
}> = ({ cam, blurX = 0, blurY = 0, children }) => {
  const useBlur = blurX > 0.6 || blurY > 0.6;
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
      {useBlur ? (
        <svg width={0} height={0} style={{ position: "absolute" }}>
          <filter id="cam-mb" x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation={`${blurX.toFixed(2)} ${blurY.toFixed(2)}`} />
          </filter>
        </svg>
      ) : null}
      <div
        style={{
          position: "absolute",
          inset: 0,
          filter: useBlur ? "url(#cam-mb)" : undefined,
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 0,
            height: 0,
            transformOrigin: "0 0",
            transform: `translate(${W / 2}px, ${H / 2}px) scale(${cam.s}) rotate(${cam.r}deg) translate(${-cam.x}px, ${-cam.y}px)`,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
};

/** 場景舞台：以 (x,y) 為中心的一塊 1920×1080 區域。 */
export const Stage: React.FC<{
  x: number;
  y: number;
  show?: boolean;
  children: React.ReactNode;
}> = ({ x, y, show = true, children }) => {
  if (!show) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: x - W / 2,
        top: y - H / 2,
        width: W,
        height: H,
      }}
    >
      {children}
    </div>
  );
};
