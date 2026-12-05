import React from "react";
import { C } from "../theme";

/**
 * 餘溫的月亮：珍珠質感的球體 + 兩道細軌道。
 * 軌道分成「球後」與「球前」兩半來畫，才會有繞著球轉的立體感。
 */
export const Moon: React.FC<{
  x: number;
  y: number;
  r: number;
  t: number;
  glow?: number;
  opacity?: number;
  rings?: number;
  warm?: number;
}> = ({ x, y, r, t, glow = 1, opacity = 1, rings = 1, warm = 0 }) => {
  if (opacity <= 0.001 || r <= 0.5) return null;
  const size = r * 6;
  const c = size / 2;
  const ringDefs = [
    { rx: r * 1.72, ry: r * 0.46, rot: -16 + Math.sin(t * 0.35) * 3, sp: 0.5, w: 1.3 },
    { rx: r * 2.15, ry: r * 0.3, rot: 22 + Math.cos(t * 0.28) * 4, sp: -0.36, w: 1 },
  ];
  const arc = (rx: number, ry: number, front: boolean) =>
    `M ${c - rx} ${c} A ${rx} ${ry} 0 0 ${front ? 0 : 1} ${c + rx} ${c}`;
  const dot = (rx: number, ry: number, a: number) => ({
    x: c + Math.cos(a) * rx,
    y: c + Math.sin(a) * ry,
    front: Math.sin(a) > 0,
  });
  const warmMix = (a: string, b: string) => (warm > 0.5 ? b : a);
  return (
    <div
      style={{
        position: "absolute",
        left: x - c,
        top: y - c,
        width: size,
        height: size,
        opacity,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(closest-side, rgba(174,200,245,${0.34 * glow}) 0%, rgba(174,200,245,${0.12 * glow}) 34%, rgba(174,200,245,0) 72%)`,
        }}
      />
      <svg width={size} height={size} style={{ position: "absolute", inset: 0 }}>
        {ringDefs.map((rg, i) => (
          <g key={i} transform={`rotate(${rg.rot} ${c} ${c})`} opacity={rings}>
            <path
              d={arc(rg.rx, rg.ry, false)}
              fill="none"
              stroke={C.blue}
              strokeOpacity={0.3}
              strokeWidth={rg.w}
            />
          </g>
        ))}
      </svg>
      <div
        style={{
          position: "absolute",
          left: c - r,
          top: c - r,
          width: r * 2,
          height: r * 2,
          borderRadius: "50%",
          background: [
            "radial-gradient(circle at 36% 30%, rgba(255,255,255,1) 0%, rgba(244,248,255,0.98) 14%, rgba(214,226,246,0.96) 38%, rgba(170,190,224,0.96) 64%, rgba(128,150,192,1) 86%, rgba(110,132,176,1) 100%)",
          ].join(","),
          boxShadow: `0 0 ${r * 0.5}px rgba(174,200,245,${0.35 * glow}), inset ${-r * 0.16}px ${-r * 0.2}px ${r * 0.5}px rgba(90,110,160,0.45), 0 ${r * 0.3}px ${r * 0.9}px rgba(70,100,160,0.22), inset ${r * 0.05}px ${r * 0.06}px ${r * 0.2}px ${warmMix("rgba(255,255,255,0.35)", "rgba(255,236,200,0.45)")}`,
        }}
      />
      <svg width={size} height={size} style={{ position: "absolute", inset: 0 }}>
        {ringDefs.map((rg, i) => {
          const d = dot(rg.rx, rg.ry, t * rg.sp + i * 2.1);
          return (
            <g key={i} transform={`rotate(${rg.rot} ${c} ${c})`} opacity={rings}>
              <path
                d={arc(rg.rx, rg.ry, true)}
                fill="none"
                stroke={C.blue}
                strokeOpacity={0.55}
                strokeWidth={rg.w}
              />
              {d.front ? (
                <circle cx={d.x} cy={d.y} r={r * 0.035 + 1.5} fill={i === 0 ? C.gold : C.ink} />
              ) : null}
            </g>
          );
        })}
      </svg>
    </div>
  );
};
