import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { C, H, W } from "../theme";
import type { Pose } from "./camera";
import { mix, rnd } from "./time";

type RGB = [number, number, number];
export type Mood = { a: RGB; b: RGB; c: RGB; glow: number; base: RGB };

const hex = (h: string): RGB => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];
export const mood = (a: string, b: string, c: string, glow = 1, base = "#090E19"): Mood => ({
  a: hex(a),
  b: hex(b),
  c: hex(c),
  glow,
  base: hex(base),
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

const wrap = (v: number, m: number) => ((v % m) + m) % m;

/**
 * 整支影片共用的背景世界：深藍夜色、緩慢流動的光暈、星點與細線軌道。
 * 會跟著鏡頭做視差，所以場景之間切換時背景是連續的。
 */
export const World: React.FC<{ t: number; cam: Pose; m: Mood; beatGlow?: number }> = ({
  t,
  cam,
  m,
  beatGlow = 0,
}) => {
  const px = (d: number) => -cam.x * d;
  const py = (d: number) => -cam.y * d;
  const g = m.glow * (1 + beatGlow * 0.18);
  const o1x = W * 0.28 + Math.sin(t * 0.11) * 260 + px(0.06);
  const o1y = H * 0.3 + Math.cos(t * 0.09) * 160 + py(0.06);
  const o2x = W * 0.78 + Math.cos(t * 0.08 + 1.3) * 300 + px(0.09);
  const o2y = H * 0.72 + Math.sin(t * 0.1 + 0.6) * 200 + py(0.09);
  const o3x = W * 0.55 + Math.sin(t * 0.07 + 2.1) * 380 + px(0.04);
  const o3y = H * 0.1 + Math.cos(t * 0.06 + 4) * 140 + py(0.04);
  const wx = (v: number) => wrap(v, W * 1.6) - W * 0.3;
  const wy = (v: number) => wrap(v, H * 1.6) - H * 0.3;
  return (
    <AbsoluteFill style={{ backgroundColor: C.deep, overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(120% 90% at 50% 0%, ${rgba(m.base, 1)} 0%, ${C.deep} 78%)`,
        }}
      />
      <AbsoluteFill
        style={{
          background: [orb(760, 620, wx(o1x + W * 0.3), wy(o1y + H * 0.3), m.a, 0.36 * g), orb(900, 700, wx(o2x + W * 0.3), wy(o2y + H * 0.3), m.b, 0.28 * g), orb(1100, 520, wx(o3x + W * 0.3), wy(o3y + H * 0.3), m.c, 0.22 * g)].join(","),
        }}
      />
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        {[0, 1, 2].map((i) => {
          const cx = W / 2 + px(0.16) * (1 + i * 0.3) + (i - 1) * 420;
          const cy = H * 0.5 + py(0.16) * (1 + i * 0.3);
          return (
            <ellipse
              key={i}
              cx={wrap(cx + W, W * 2) - W / 2}
              cy={wrap(cy + H, H * 2) - H / 2}
              rx={620 + i * 260}
              ry={210 + i * 90}
              fill="none"
              stroke={rgba(m.a, 0.1 - i * 0.02)}
              strokeWidth={1}
              transform={`rotate(${-18 + i * 14 + t * (0.6 - i * 0.25)} ${wrap(cx + W, W * 2) - W / 2} ${wrap(cy + H, H * 2) - H / 2})`}
            />
          );
        })}
        {STARS.map((s, i) => {
          const x = wrap(s.x + px(s.d), W * 1.6) - W * 0.3;
          const y = wrap(s.y + py(s.d), H * 1.6) - H * 0.3;
          const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph));
          return (
            <circle
              key={i}
              cx={x}
              cy={y}
              r={s.r}
              fill={i % 7 === 0 ? C.gold : C.ink}
              opacity={tw * (0.25 + s.d * 1.6)}
            />
          );
        })}
      </svg>
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(120% 110% at 50% 50%, rgba(2,4,9,0) 40%, rgba(2,4,9,0.12) 58%, rgba(2,4,9,0.34) 76%, rgba(2,4,9,0.62) 92%, rgba(2,4,9,0.74) 100%)",
        }}
      />
      {/* 細顆粒：消除暗部漸層的色階斷層（先用 Img 確保圖檔載入完成） */}
      <Img src={staticFile("tex/grain.png")} style={{ display: "none" }} />
      <AbsoluteFill
        style={{
          backgroundImage: `url(${staticFile("tex/grain.png")})`,
          backgroundSize: "512px 512px",
          backgroundPosition: `${Math.floor(rnd(Math.floor(t * 30), 21) * 512)}px ${Math.floor(rnd(Math.floor(t * 30), 22) * 512)}px`,
          mixBlendMode: "overlay",
          opacity: 0.11,
        }}
      />
    </AbsoluteFill>
  );
};
