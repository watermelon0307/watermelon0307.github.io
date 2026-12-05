import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { C, H, W } from "../theme";
import type { Pose } from "./camera";
import { clamp01, mix, rnd } from "./time";

type RGB = [number, number, number];
/** a/b/c：三團光暈的顏色；base：底色；light：1＝清透的淺色世界，0＝夜色（只有開場用） */
export type Mood = { a: RGB; b: RGB; c: RGB; glow: number; base: RGB; light: number };

const hex = (h: string): RGB => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];
export const mood = (a: string, b: string, c: string, glow = 1, base = "#F3F7FC", light = 1): Mood => ({
  a: hex(a),
  b: hex(b),
  c: hex(c),
  glow,
  base: hex(base),
  light,
});

const mixRGB = (x: RGB, y: RGB, p: number): RGB => [
  mix(x[0], y[0], p),
  mix(x[1], y[1], p),
  mix(x[2], y[2], p),
];
export const mixMood = (x: Mood, y: Mood, p: number): Mood => ({
  a: mixRGB(x.a, y.a, p),
  b: mixRGB(x.b, y.b, p),
  c: mixRGB(x.c, y.c, p),
  glow: mix(x.glow, y.glow, p),
  base: mixRGB(x.base, y.base, p),
  light: mix(x.light, y.light, p),
});
const rgba = (c: RGB, a: number) =>
  `rgba(${c[0].toFixed(0)},${c[1].toFixed(0)},${c[2].toFixed(0)},${a.toFixed(3)})`;

/** 柔邊光暈：多段漸層，避免看得到邊界。 */
const orb = (rx: number, ry: number, x: number, y: number, c: RGB, a: number) =>
  `radial-gradient(${rx}px ${ry}px at ${x.toFixed(1)}px ${y.toFixed(1)}px, ${rgba(c, a)} 0%, ${rgba(c, a * 0.78)} 14%, ${rgba(c, a * 0.5)} 30%, ${rgba(c, a * 0.26)} 48%, ${rgba(c, a * 0.1)} 66%, ${rgba(c, a * 0.03)} 84%, ${rgba(c, 0)} 100%)`;

const STARS = Array.from({ length: 150 }, (_, i) => ({
  x: rnd(i, 1) * W * 1.6,
  y: rnd(i, 2) * H * 1.6,
  r: 0.6 + rnd(i, 3) * 1.6,
  d: 0.05 + rnd(i, 4) * 0.22, // 視差深度
  ph: rnd(i, 5) * 6.28,
  sp: 0.4 + rnd(i, 6) * 1.2,
}));
/** 淺色世界裡的光點：比星星少、大一點、帶柔光 */
const MOTES = Array.from({ length: 54 }, (_, i) => ({
  x: rnd(i, 31) * W * 1.6,
  y: rnd(i, 32) * H * 1.6,
  r: 1.2 + rnd(i, 33) * 2.8,
  d: 0.04 + rnd(i, 34) * 0.2,
  ph: rnd(i, 35) * 6.28,
  sp: 0.3 + rnd(i, 36) * 0.8,
}));
/** 漂浮的霧面玻璃片（清透感的來源）：會把後面的光暈折射、柔化 */
const PANES = [
  { x: 0.16, y: 0.22, w: 420, h: 300, r: 60, rot: -14, d: 0.1, sp: 0.07 },
  { x: 0.86, y: 0.18, w: 300, h: 380, r: 70, rot: 12, d: 0.16, sp: 0.05 },
  { x: 0.74, y: 0.84, w: 520, h: 260, r: 80, rot: -6, d: 0.07, sp: 0.06 },
  { x: 0.08, y: 0.82, w: 260, h: 260, r: 130, rot: 0, d: 0.2, sp: 0.08 },
];

/** 夜色層固定的光暈色（不跟著幕切換，避免淺色過渡時被拉成灰） */
const NA: RGB = [127, 162, 230];
const NB: RGB = [63, 95, 168];
const NC: RGB = [174, 200, 245];

const wrap = (v: number, m: number) => ((v % m) + m) % m;

/**
 * 整支影片共用的背景世界。會跟著鏡頭做視差，所以場景之間切換時背景是連續的。
 * 淺色（清透）與夜色兩層依 m.light 交疊：開場是夜色，進入第一幕時像天亮一樣轉成淺色。
 */
export const World: React.FC<{ t: number; cam: Pose; m: Mood; beatGlow?: number }> = ({
  t,
  cam,
  m,
  beatGlow = 0,
}) => {
  const px = (d: number) => -cam.x * d;
  const py = (d: number) => -cam.y * d;
  const g = m.glow * (1 + beatGlow * 0.12);
  const o1x = W * 0.28 + Math.sin(t * 0.11) * 260 + px(0.06);
  const o1y = H * 0.3 + Math.cos(t * 0.09) * 160 + py(0.06);
  const o2x = W * 0.78 + Math.cos(t * 0.08 + 1.3) * 300 + px(0.09);
  const o2y = H * 0.72 + Math.sin(t * 0.1 + 0.6) * 200 + py(0.09);
  const o3x = W * 0.55 + Math.sin(t * 0.07 + 2.1) * 380 + px(0.04);
  const o3y = H * 0.1 + Math.cos(t * 0.06 + 4) * 140 + py(0.04);
  const wx = (v: number) => wrap(v, W * 1.6) - W * 0.3;
  const wy = (v: number) => wrap(v, H * 1.6) - H * 0.3;
  const L = clamp01(m.light);
  // 夜色層用平方淡出：過渡中段以亮為主，不會疊成一片灰
  const dark = (1 - L) * (1 - L);
  const bloom = Math.sin(Math.PI * L) * (L < 0.999 && L > 0.001 ? 1 : 0);
  return (
    <AbsoluteFill style={{ backgroundColor: L > 0.001 ? C.deep : C.night, overflow: "hidden" }}>
      {/* ---------- 清透的淺色世界 ---------- */}
      {L > 0.001 ? (
        <AbsoluteFill>
          <AbsoluteFill
            style={{
              background: `linear-gradient(172deg, #FBFCFE 0%, ${rgba(m.base, 1)} 46%, #E4EBF5 100%)`,
            }}
          />
          {/* 粉彩光暈 */}
          <AbsoluteFill
            style={{
              background: [
                orb(820, 640, wx(o1x + W * 0.3), wy(o1y + H * 0.3), m.a, 0.62 * g),
                orb(940, 720, wx(o2x + W * 0.3), wy(o2y + H * 0.3), m.b, 0.55 * g),
                orb(1150, 540, wx(o3x + W * 0.3), wy(o3y + H * 0.3), m.c, 0.5 * g),
              ].join(","),
            }}
          />
          {/* 斜射的柔光（像陽光穿過玻璃） */}
          <AbsoluteFill
            style={{
              background: [0, 1, 2]
                .map((i) => {
                  const c = 18 + i * 27 + Math.sin(t * (0.05 + i * 0.02) + i * 1.7) * 9 + px(0.012) / 19.2;
                  const w = 4 + i * 2.5;
                  return `linear-gradient(112deg, rgba(255,255,255,0) ${c - w}%, rgba(255,255,255,${0.42 - i * 0.08}) ${c}%, rgba(255,255,255,0) ${c + w}%)`;
                })
                .join(","),
              mixBlendMode: "soft-light",
            }}
          />
          {/* 細線軌道 */}
          <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
            {[0, 1, 2].map((i) => {
              const cx = W / 2 + px(0.16) * (1 + i * 0.3) + (i - 1) * 420;
              const cy = H * 0.5 + py(0.16) * (1 + i * 0.3);
              const ex = wrap(cx + W, W * 2) - W / 2;
              const ey = wrap(cy + H, H * 2) - H / 2;
              return (
                <ellipse
                  key={i}
                  cx={ex}
                  cy={ey}
                  rx={620 + i * 260}
                  ry={210 + i * 90}
                  fill="none"
                  stroke="rgba(74,120,208,1)"
                  strokeOpacity={0.09 - i * 0.02}
                  strokeWidth={1.2}
                  transform={`rotate(${-18 + i * 14 + t * (0.6 - i * 0.25)} ${ex} ${ey})`}
                />
              );
            })}
          </svg>
          {/* 霧面玻璃片 */}
          {PANES.map((p, i) => {
            const x = wrap(p.x * W + px(p.d) + Math.sin(t * p.sp + i) * 40 + W * 0.3, W * 1.6) - W * 0.3;
            const y = wrap(p.y * H + py(p.d) + Math.cos(t * p.sp * 1.3 + i) * 30 + H * 0.3, H * 1.6) - H * 0.3;
            return (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: x - p.w / 2,
                  top: y - p.h / 2,
                  width: p.w,
                  height: p.h,
                  borderRadius: p.r,
                  transform: `rotate(${p.rot + Math.sin(t * 0.1 + i) * 3}deg)`,
                  background: "linear-gradient(150deg, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0.16) 55%, rgba(255,255,255,0.32) 100%)",
                  backdropFilter: "blur(22px) saturate(1.25)",
                  boxShadow: "inset 0 0 0 1.2px rgba(255,255,255,0.75), inset 0 1.5px 0 rgba(255,255,255,0.95), 0 30px 70px rgba(80,110,160,0.10)",
                  opacity: 0.85,
                }}
              />
            );
          })}
          {/* 光點 */}
          <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
            <defs>
              <radialGradient id="mote">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
                <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </radialGradient>
            </defs>
            {MOTES.map((s, i) => {
              const x = wrap(s.x + px(s.d), W * 1.6) - W * 0.3;
              const y = wrap(s.y + py(s.d) - t * 6 * s.d * 4, H * 1.6) - H * 0.3;
              const tw = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph));
              return <circle key={i} cx={x} cy={y} r={s.r * 2.4} fill="url(#mote)" opacity={tw * 0.9} />;
            })}
          </svg>
          {/* 四邊淡淡收一點，讓中間更亮 */}
          <AbsoluteFill
            style={{
              background:
                "radial-gradient(125% 115% at 50% 46%, rgba(170,188,215,0) 52%, rgba(170,188,215,0.14) 78%, rgba(150,170,205,0.3) 100%)",
            }}
          />
        </AbsoluteFill>
      ) : null}

      {/* ---------- 夜色（開場） ---------- */}
      {dark > 0.001 ? (
        <AbsoluteFill style={{ opacity: dark }}>
          <AbsoluteFill style={{ background: `radial-gradient(120% 90% at 50% 0%, #0B1222 0%, ${C.night} 78%)` }} />
          <AbsoluteFill
            style={{
              background: [orb(760, 620, wx(o1x + W * 0.3), wy(o1y + H * 0.3), NA, 0.2), orb(900, 700, wx(o2x + W * 0.3), wy(o2y + H * 0.3), NB, 0.15), orb(1100, 520, wx(o3x + W * 0.3), wy(o3y + H * 0.3), NC, 0.12)].join(","),
            }}
          />
          <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
            {STARS.map((s, i) => {
              const x = wrap(s.x + px(s.d), W * 1.6) - W * 0.3;
              const y = wrap(s.y + py(s.d), H * 1.6) - H * 0.3;
              const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph));
              return <circle key={i} cx={x} cy={y} r={s.r} fill="#E8EDF6" opacity={tw * (0.25 + s.d * 1.6)} />;
            })}
          </svg>
          <AbsoluteFill
            style={{
              background:
                "radial-gradient(120% 110% at 50% 50%, rgba(2,4,9,0) 40%, rgba(2,4,9,0.12) 58%, rgba(2,4,9,0.34) 76%, rgba(2,4,9,0.62) 92%, rgba(2,4,9,0.74) 100%)",
            }}
          />
        </AbsoluteFill>
      ) : null}

      {/* 天亮時的一層柔白光 */}
      {bloom > 0.001 ? (
        <AbsoluteFill
          style={{
            background: "radial-gradient(90% 80% at 50% 40%, rgba(255,255,255,0.95) 0%, rgba(240,246,255,0.7) 50%, rgba(226,236,250,0.4) 100%)",
            opacity: bloom * 0.55,
          }}
        />
      ) : null}
      {/* 細顆粒：消除漸層的色階斷層（先用 Img 確保圖檔載入完成） */}
      <Img src={staticFile("tex/grain.png")} style={{ display: "none" }} />
      <AbsoluteFill
        style={{
          backgroundImage: `url(${staticFile("tex/grain.png")})`,
          backgroundSize: "512px 512px",
          backgroundPosition: `${Math.floor(rnd(Math.floor(t * 30), 21) * 512)}px ${Math.floor(rnd(Math.floor(t * 30), 22) * 512)}px`,
          mixBlendMode: "overlay",
          opacity: mix(0.11, 0.05, L),
        }}
      />
    </AbsoluteFill>
  );
};
