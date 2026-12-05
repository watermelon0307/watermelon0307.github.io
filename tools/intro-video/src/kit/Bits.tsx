import React from "react";
import { C, F } from "../theme";
import { E, clamp01, mix, prog, pulse, rnd } from "./time";

/** 霧面玻璃塊：漸層填色 + 一圈虹彩細邊。 */
export const Glass: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  r?: number;
  rot?: number;
  opacity?: number;
  scale?: number;
  tint?: string;
  strong?: number;
  children?: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ x, y, w, h, r = 28, rot = 0, opacity = 1, scale = 1, tint = C.blue, strong = 1, children, style }) => {
  if (opacity <= 0.001) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: x - w / 2,
        top: y - h / 2,
        width: w,
        height: h,
        borderRadius: r,
        transform: `rotate(${rot}deg) scale(${scale})`,
        opacity,
        background: `linear-gradient(140deg, ${tint}${hex2(0.1 * strong)} 0%, ${tint}${hex2(0.02 * strong)} 46%, ${tint}${hex2(0.07 * strong)} 100%), linear-gradient(150deg, rgba(255,255,255,0.84), rgba(246,249,253,0.6))`,
        backdropFilter: "blur(26px) saturate(1.35)",
        boxShadow: `inset 0 0 0 1.2px rgba(255,255,255,0.95), inset 0 1.5px 0 0 rgba(255,255,255,1), inset 0 -1px 0 ${tint}${hex2(0.16)}, 0 24px 60px rgba(70,100,150,0.16)`,
        overflow: "hidden",
        ...style,
      }}
    >
      {children}
    </div>
  );
};

const hex2 = (a: number) =>
  Math.round(clamp01(a) * 255)
    .toString(16)
    .padStart(2, "0");

/** 語音波形：一排會起伏的細條。level 控制整體音量，head 是播放進度（0..1）。 */
export const Wave: React.FC<{
  t: number;
  w: number;
  h: number;
  n?: number;
  level?: number;
  head?: number;
  color?: string;
  dim?: string;
  seed?: number;
  live?: boolean;
}> = ({ t, w, h, n = 36, level = 1, head = 1, color = C.blue, dim = "rgba(106,119,139,0.22)", seed = 1, live = true }) => {
  const gap = w / n;
  return (
    <div style={{ position: "relative", width: w, height: h }}>
      {Array.from({ length: n }, (_, i) => {
        const base = 0.22 + 0.78 * Math.pow(rnd(i, seed), 1.4);
        const env = Math.sin((i / (n - 1)) * Math.PI) * 0.5 + 0.5;
        const mv = live
          ? 0.6 + 0.4 * Math.sin(t * (5 + rnd(i, seed + 3) * 6) + rnd(i, seed + 5) * 6.28)
          : 1;
        const hh = Math.max(4, h * base * env * mv * level);
        const on = i / n <= head;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: i * gap + gap * 0.22,
              top: (h - hh) / 2,
              width: gap * 0.56,
              height: hh,
              borderRadius: gap,
              background: on ? color : dim,
            }}
          />
        );
      })}
    </div>
  );
};

/** 頻譜柱：跟著拍點跳動。 */
export const EQ: React.FC<{
  t: number;
  w: number;
  h: number;
  n?: number;
  color?: string;
  color2?: string;
  level?: number;
  mirror?: boolean;
}> = ({ t, w, h, n = 48, color = C.blue, color2 = C.violet, level = 1, mirror = false }) => {
  const gap = w / n;
  const beatP = pulse(t, 5.5);
  return (
    <div style={{ position: "relative", width: w, height: h }}>
      {Array.from({ length: n }, (_, i) => {
        const f = i / (n - 1);
        const lowBias = Math.pow(1 - f, 1.3);
        const wob =
          0.5 +
          0.5 * Math.sin(t * (3.2 + rnd(i, 11) * 5.5) + rnd(i, 12) * 6.28) *
            Math.sin(t * (1.1 + rnd(i, 13) * 2) + rnd(i, 14) * 6.28);
        const v = clamp01(0.12 + wob * 0.5 + beatP * (0.25 + lowBias * 0.5)) * level;
        const hh = Math.max(6, h * v);
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: i * gap + gap * 0.2,
              top: mirror ? (h - hh) / 2 : h - hh,
              width: gap * 0.6,
              height: hh,
              borderRadius: gap,
              background: `linear-gradient(180deg, ${color2}, ${color})`,
              opacity: 0.35 + 0.65 * v,
            }}
          />
        );
      })}
    </div>
  );
};

/** 黑膠唱片。 */
export const Vinyl: React.FC<{
  x: number;
  y: number;
  r: number;
  angle: number;
  opacity?: number;
  label?: React.ReactNode;
  tint?: string;
}> = ({ x, y, r, angle, opacity = 1, label, tint = C.violet }) => {
  if (opacity <= 0.001) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: x - r,
        top: y - r,
        width: r * 2,
        height: r * 2,
        borderRadius: "50%",
        opacity,
        transform: `rotate(${angle}deg)`,
        background: [
          `conic-gradient(from 0deg, rgba(255,255,255,0.0) 0deg, rgba(255,255,255,0.13) 28deg, rgba(255,255,255,0) 62deg, rgba(255,255,255,0) 180deg, rgba(255,255,255,0.1) 208deg, rgba(255,255,255,0) 244deg, rgba(255,255,255,0) 360deg)`,
          `repeating-radial-gradient(circle at 50% 50%, #0b0e15 0px, #0b0e15 2.2px, #161b27 3px, #0b0e15 4.4px)`,
        ].join(","),
        boxShadow: `0 0 0 2px rgba(255,255,255,0.5), 0 30px 80px rgba(40,60,100,0.3), 0 0 120px ${tint}33`,
      }}
    >
      <div
        style={{
          position: "absolute",
          left: "31%",
          top: "31%",
          width: "38%",
          height: "38%",
          borderRadius: "50%",
          overflow: "hidden",
          background: `radial-gradient(circle at 35% 30%, ${tint}, #2a2350 75%)`,
          boxShadow: "0 0 0 3px rgba(8,10,16,0.9), 0 0 0 4.5px rgba(255,255,255,0.14)",
        }}
      >
        {label}
      </div>
      <div
        style={{
          position: "absolute",
          left: "48.4%",
          top: "48.4%",
          width: "3.2%",
          height: "3.2%",
          borderRadius: "50%",
          background: "#05070c",
          boxShadow: "0 0 0 2px rgba(255,255,255,0.25)",
        }}
      />
    </div>
  );
};

/** 點按回饋：一圈擴散的光。at 是點下去的時間。 */
export const Tap: React.FC<{ t: number; at: number; x: number; y: number; r?: number; color?: string }> = ({
  t,
  at,
  x,
  y,
  r = 46,
  color = "#4A78D0",
}) => {
  const p = prog(t, at, at + 0.55, E.out);
  const pre = prog(t, at - 0.28, at, E.out);
  if (t < at - 0.28 || p >= 1) return null;
  const rr = t < at ? r * 0.42 * (1.25 - 0.25 * pre) : r * (0.42 + 0.58 * p);
  const o = t < at ? pre * 0.5 : (1 - p) * 0.6;
  return (
    <div
      style={{
        position: "absolute",
        left: x - rr,
        top: y - rr,
        width: rr * 2,
        height: rr * 2,
        borderRadius: "50%",
        background: `radial-gradient(closest-side, ${color}55, ${color}22 60%, ${color}00)`,
        boxShadow: `inset 0 0 0 2px ${color}`,
        opacity: o,
      }}
    />
  );
};

/** 大字聊天氣泡（畫面旁邊放大呈現用）。 */
export const Bubble: React.FC<{
  t: number;
  a: number;
  b?: number;
  x: number;
  y: number;
  text: string;
  me?: boolean;
  size?: number;
  maxW?: number;
  typing?: number;
  children?: React.ReactNode;
  tint?: string;
}> = ({ t, a, b, x, y, text, me = false, size = 44, maxW = 760, typing = 0, children, tint = C.blue }) => {
  const p = prog(t, a, a + 0.55, E.back);
  const q = b === undefined ? 0 : prog(t, b, b + 0.4, E.inOut);
  const o = clamp01(p * 1.8) * (1 - q);
  if (o <= 0.001) return null;
  const isTyping = typing > 0 && t < a + typing;
  const chars = Array.from(text);
  const shown = isTyping ? 0 : Math.floor(clamp01((t - a - typing) / Math.max(0.2, chars.length * 0.028)) * chars.length + 0.999);
  return (
    <div
      style={{
        position: "absolute",
        left: me ? undefined : x,
        right: me ? 1920 - x : undefined,
        top: y,
        maxWidth: maxW,
        transformOrigin: me ? "100% 100%" : "0% 100%",
        transform: `translateY(${(1 - p) * 30 - q * 24}px) scale(${0.86 + 0.14 * p})`,
        opacity: o,
        padding: `${size * 0.5}px ${size * 0.72}px`,
        borderRadius: size * 0.78,
        borderBottomLeftRadius: me ? size * 0.78 : size * 0.2,
        borderBottomRightRadius: me ? size * 0.2 : size * 0.78,
        fontFamily: F.sans,
        fontWeight: 400,
        fontSize: size,
        lineHeight: 1.5,
        letterSpacing: "0.04em",
        color: me ? "#FFFFFF" : C.ink,
        background: me
          ? `linear-gradient(135deg, #7FA6EA, ${tint})`
          : "linear-gradient(150deg, rgba(255,255,255,0.9), rgba(244,248,253,0.7))",
        backdropFilter: me ? undefined : "blur(20px) saturate(1.3)",
        boxShadow: me
          ? `inset 0 1px 0 rgba(255,255,255,0.4), 0 18px 44px rgba(74,120,208,0.28)`
          : `inset 0 0 0 1.2px rgba(255,255,255,0.95), 0 18px 44px rgba(70,100,150,0.14)`,
      }}
    >
      {isTyping ? (
        <span style={{ display: "inline-flex", gap: size * 0.22, padding: `${size * 0.28}px ${size * 0.1}px` }}>
          {[0, 1, 2].map((i) => {
            const ph = (t * 3.2 - i * 0.22) % 1;
            const up = Math.max(0, Math.sin(ph * Math.PI * 2));
            return (
              <span
                key={i}
                style={{
                  width: size * 0.26,
                  height: size * 0.26,
                  borderRadius: 99,
                  background: C.mute,
                  opacity: 0.45 + up * 0.55,
                  transform: `translateY(${-up * size * 0.16}px)`,
                }}
              />
            );
          })}
        </span>
      ) : (
        <>
          <span>{chars.slice(0, shown).join("")}</span>
          <span style={{ opacity: 0 }}>{chars.slice(shown).join("")}</span>
          {children}
        </>
      )}
    </div>
  );
};

/** 標註：一條細線從標籤拉到畫面上的某一點。 */
export const Callout: React.FC<{
  t: number;
  a: number;
  b?: number;
  /** 標籤位置 */
  x: number;
  y: number;
  /** 指向的點 */
  tx: number;
  ty: number;
  text: string;
  color?: string;
  size?: number;
}> = ({ t, a, b, x, y, tx, ty, text, color = C.blue, size = 34 }) => {
  const p = prog(t, a, a + 0.55, E.out);
  const lp = prog(t, a + 0.1, a + 0.7, E.inOut);
  const q = b === undefined ? 0 : prog(t, b, b + 0.35, E.inOut);
  const o = clamp01(p * 1.6) * (1 - q);
  if (o <= 0.001) return null;
  const minX = Math.min(x, tx) - 20;
  const minY = Math.min(y, ty) - 20;
  const w = Math.abs(x - tx) + 40;
  const h = Math.abs(y - ty) + 40;
  const ex = x + (tx - x) * lp;
  const ey = y + (ty - y) * lp;
  return (
    <>
      <svg width={w} height={h} style={{ position: "absolute", left: minX, top: minY, opacity: o * 0.8 }}>
        <line x1={x - minX} y1={y - minY} x2={ex - minX} y2={ey - minY} stroke={color} strokeWidth={1.6} />
        <circle cx={ex - minX} cy={ey - minY} r={5 + 3 * (1 - lp)} fill={color} />
        <circle cx={ex - minX} cy={ey - minY} r={13} fill="none" stroke={color} strokeOpacity={0.45 * lp} strokeWidth={1.2} />
      </svg>
      <div
        style={{
          position: "absolute",
          left: x,
          top: y,
          transform: `translate(-50%,-50%) scale(${0.9 + 0.1 * p})`,
          opacity: o,
          padding: `${size * 0.34}px ${size * 0.8}px`,
          borderRadius: 999,
          fontFamily: F.sans,
          fontWeight: 500,
          fontSize: size,
          letterSpacing: "0.1em",
          color: C.ink,
          whiteSpace: "nowrap",
          background: "linear-gradient(135deg, rgba(255,255,255,0.9), rgba(240,245,252,0.7))",
          backdropFilter: "blur(18px) saturate(1.3)",
          boxShadow: `inset 0 0 0 1.2px rgba(255,255,255,0.95), inset 0 0 0 2.4px ${color}33, 0 12px 34px rgba(70,100,150,0.16)`,
        }}
      >
        {text}
      </div>
    </>
  );
};

/** 手指滑動的示意：一顆半透明的圓點從 (x0,y0) 滑到 (x1,y1)，後面拖一條淡淡的尾巴。座標是手機畫面上的 px。 */
export const Swipe: React.FC<{
  t: number;
  at: number;
  dur?: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  r?: number;
  color?: string;
}> = ({ t, at, dur = 0.24, x0, y0, x1, y1, r = 22, color = "#4A78D0" }) => {
  if (t < at - 0.14 || t > at + dur + 0.3) return null;
  const u = clamp01((t - at) / dur);
  const e = 1 - Math.pow(1 - u, 2.2);
  const x = mix(x0, x1, e);
  const y = mix(y0, y1, e);
  const o = prog(t, at - 0.14, at, E.out) * (1 - prog(t, at + dur, at + dur + 0.3, E.out));
  const ang = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
  const tail = Math.hypot(x - x0, y - y0) * 0.55 * (1 - u * 0.5);
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: x - tail,
          top: y - r * 0.7,
          width: tail,
          height: r * 1.4,
          borderRadius: r,
          transformOrigin: `${tail}px ${r * 0.7}px`,
          transform: `rotate(${ang}deg)`,
          background: `linear-gradient(90deg, ${color}00, ${color}40)`,
          opacity: o,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: x - r,
          top: y - r,
          width: r * 2,
          height: r * 2,
          borderRadius: "50%",
          background: `radial-gradient(closest-side, ${color}cc, ${color}66 62%, ${color}00)`,
          boxShadow: `0 0 0 1.5px ${color}88`,
          opacity: o,
        }}
      />
    </>
  );
};
