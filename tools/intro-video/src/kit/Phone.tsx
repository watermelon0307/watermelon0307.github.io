import React from "react";
import { Img, staticFile } from "remotion";
import { C, F } from "../theme";
import { seq, seqFrame, still } from "./cap";

export const SW = 390; // 螢幕邏輯寬
export const SH = 844; // 螢幕邏輯高

export type PhoneProps = {
  x: number;
  y: number;
  /** 手機外框寬度（px） */
  w?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  z?: number;
  scale?: number;
  opacity?: number;
  /** 掃光位置 0..1（不給就不畫） */
  glare?: number;
  /** 螢幕亮度 0..1 */
  lit?: number;
  /** 環境光顏色 */
  tint?: string;
  shadow?: number;
  children?: React.ReactNode;
  /** 疊在螢幕上、跟著手機一起轉的額外圖層（不被螢幕裁切） */
  over?: React.ReactNode;
};

/** 手機外框尺寸換算 */
export const phoneDims = (w: number) => {
  const bezel = w * 0.028;
  const sw = w - bezel * 2;
  const k = sw / SW;
  const h = SH * k + bezel * 2;
  return { bezel, sw, k, h, radius: w * 0.155 };
};

/**
 * 立體手機：真的用 3D 變形轉動，側邊厚度用多層疊出來。
 * 螢幕內容一律以 390×844 的邏輯座標繪製。
 */
export const Phone: React.FC<PhoneProps> = ({
  x,
  y,
  w = 420,
  rx = 0,
  ry = 0,
  rz = 0,
  z = 0,
  scale = 1,
  opacity = 1,
  glare,
  lit = 1,
  tint = C.blue,
  shadow = 1,
  children,
  over,
}) => {
  const { bezel, k, h, radius } = phoneDims(w);
  if (opacity <= 0.001) return null;
  const depth = 7;
  const sx = -ry * 2.2;
  const sy = 60 + rx * 1.6;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 0,
        height: 0,
        perspective: 2600,
        opacity,
      }}
    >
      {/* 落地陰影與環境光暈 */}
      <div
        style={{
          position: "absolute",
          left: -w * 0.95 * scale + sx,
          top: -h * 0.62 * scale + sy,
          width: w * 1.9 * scale,
          height: h * 1.24 * scale,
          background: `radial-gradient(closest-side, rgba(60,84,128,${0.3 * shadow}) 0%, rgba(60,84,128,${0.14 * shadow}) 45%, rgba(60,84,128,0) 100%)`,
          transform: `translateZ(${z}px)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: -w * 1.1 * scale,
          top: -h * 0.7 * scale,
          width: w * 2.2 * scale,
          height: h * 1.4 * scale,
          background: `radial-gradient(closest-side, ${tint}26 0%, ${tint}00 100%)`,
          opacity: lit,
          transform: `translateZ(${z}px)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: -w / 2,
          top: -h / 2,
          width: w,
          height: h,
          transformStyle: "preserve-3d",
          transform: `translateZ(${z}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${scale})`,
        }}
      >
        {Array.from({ length: depth }, (_, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: radius,
              background: i === depth - 1 ? "#9AA6B8" : "#C9D2DF",
              transform: `translateZ(${-(i + 1) * 2.2}px)`,
            }}
          />
        ))}
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: radius,
            background:
              "linear-gradient(145deg, #FFFFFF 0%, #DCE3EE 20%, #B9C4D4 48%, #E8EDF4 72%, #AEB9CA 100%)",
            boxShadow:
              "inset 0 0 0 1.4px rgba(255,255,255,0.95), inset 0 0 0 3.5px rgba(150,162,182,0.55), 0 0 0 0.8px rgba(120,135,160,0.4)",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: bezel,
            top: bezel,
            right: bezel,
            bottom: bezel,
            borderRadius: radius - bezel,
            overflow: "hidden",
            background: "#03050a",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: SW,
              height: SH,
              transform: `scale(${k})`,
              transformOrigin: "0 0",
            }}
          >
            {children}
          </div>
          {lit < 0.999 ? (
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: "#03050a",
                opacity: 1 - lit,
              }}
            />
          ) : null}
          {glare !== undefined ? (
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: `linear-gradient(112deg, rgba(255,255,255,0) ${glare * 160 - 60}%, rgba(255,255,255,0.16) ${glare * 160 - 38}%, rgba(255,255,255,0) ${glare * 160 - 16}%)`,
              }}
            />
          ) : null}
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: radius - bezel,
              boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06)",
            }}
          />
        </div>
        {over ? (
          <div
            style={{
              position: "absolute",
              left: bezel,
              top: bezel,
              width: SW,
              height: SH,
              transform: `scale(${k})`,
              transformOrigin: "0 0",
              transformStyle: "preserve-3d",
            }}
          >
            {over}
          </div>
        ) : null}
      </div>
    </div>
  );
};

const Missing: React.FC<{ name: string }> = ({ name }) => (
  <div
    style={{
      width: SW,
      height: SH,
      background: `linear-gradient(160deg, ${C.bg2}, ${C.bg})`,
      color: C.mute,
      fontFamily: F.mono,
      fontSize: 16,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
    }}
  >
    {name}
  </div>
);

/** 螢幕內容：一張真實頁面截圖。scroll 是往上捲動的邏輯像素（長截圖用）。 */
export const Shot: React.FC<{ name: string; scroll?: number; full?: boolean }> = ({
  name,
  scroll = 0,
  full,
}) => {
  const s = still(name);
  if (!s) return <Missing name={name} />;
  const file = (full ?? scroll > 0) && s.full ? s.full : s.file;
  return (
    <Img
      src={staticFile(file)}
      style={{
        position: "absolute",
        left: 0,
        top: -scroll,
        width: SW,
        display: "block",
      }}
    />
  );
};

/** 螢幕內容：逐格擷取的真實動態（60fps 影格序列）。 */
export const Clip: React.FC<{
  name: string;
  at: number;
  loop?: boolean;
  width?: number;
  style?: React.CSSProperties;
}> = ({ name, at, loop, width = SW, style }) => {
  const info = seq(name);
  if (!info) return <Missing name={name} />;
  return (
    <Img
      src={seqFrame(info, at, loop)}
      style={{ position: "absolute", left: 0, top: 0, width, display: "block", ...style }}
    />
  );
};
