import React from "react";
import { C, F } from "../theme";
import { E, clamp01, prog } from "./time";

type CharsProps = {
  text: string;
  t: number;
  /** 進場開始 */
  a: number;
  /** 退場開始（不給就不退場） */
  b?: number;
  stagger?: number;
  dur?: number;
  rise?: number;
  style?: React.CSSProperties;
};

/** 逐字浮現：每個字由下往上、由模糊到清晰，前後字錯開一點點。 */
export const Chars: React.FC<CharsProps> = ({
  text,
  t,
  a,
  b,
  stagger = 0.035,
  dur = 0.75,
  rise = 0.55,
  style,
}) => {
  const chars = Array.from(text);
  return (
    <span style={{ display: "inline-block", whiteSpace: "pre", ...style }}>
      {chars.map((ch, i) => {
        const p = prog(t, a + i * stagger, a + i * stagger + dur, E.out);
        const q = b === undefined ? 0 : prog(t, b + i * 0.012, b + i * 0.012 + 0.4, E.inOut);
        const o = clamp01(p * 1.4) * (1 - q);
        if (o <= 0.001) {
          return (
            <span key={i} style={{ display: "inline-block", opacity: 0 }}>
              {ch}
            </span>
          );
        }
        const blur = (1 - p) * 10 + q * 8;
        return (
          <span
            key={i}
            style={{
              display: "inline-block",
              opacity: o,
              transform: `translateY(${((1 - p) * rise - q * 0.3).toFixed(4)}em)`,
              filter: blur > 0.15 ? `blur(${blur.toFixed(2)}px)` : undefined,
            }}
          >
            {ch}
          </span>
        );
      })}
    </span>
  );
};

type TitleProps = {
  t: number;
  a: number;
  b?: number;
  x: number;
  y: number;
  /** 小標（英文編號） */
  kicker?: string;
  lines: string[];
  sub?: string | string[];
  align?: "left" | "right" | "center";
  size?: number;
  color?: string;
  accent?: string;
  width?: number;
  /** 英文副標（Instrument Serif 斜體，跟中文標題混排） */
  en?: string;
};

/** 場景主標：英文小標 + 襯線大標 + 一行說明。 */
export const Title: React.FC<TitleProps> = ({
  t,
  a,
  b,
  x,
  y,
  kicker,
  lines,
  sub,
  align = "left",
  size = 104,
  color = C.ink,
  accent = C.blue,
  width = 900,
  en,
}) => {
  if (t < a - 0.05 || (b !== undefined && t > b + 0.8)) return null;
  const kp = prog(t, a, a + 0.7, E.out);
  const kq = b === undefined ? 0 : prog(t, b, b + 0.4, E.inOut);
  const subs = sub === undefined ? [] : Array.isArray(sub) ? sub : [sub];
  const ta = align;
  const left = align === "left" ? x : align === "right" ? x - width : x - width / 2;
  const lineDelay = 0.16;
  const subAt = a + 0.25 + lines.length * lineDelay + 0.25;
  return (
    <div
      style={{
        position: "absolute",
        left,
        top: y,
        width,
        textAlign: ta,
        color,
      }}
    >
      {kicker ? (
        <div
          style={{
            fontFamily: F.mono,
            fontWeight: 500,
            fontSize: 22,
            letterSpacing: "0.28em",
            color: accent,
            opacity: kp * (1 - kq) * 0.9,
            marginBottom: 26,
            display: "flex",
            alignItems: "center",
            gap: 20,
            justifyContent:
              align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center",
          }}
        >
          <span
            style={{
              display: "inline-block",
              width: 64 * kp,
              height: 1.5,
              background: accent,
              opacity: 0.8,
            }}
          />
          <span style={{ transform: `translateX(${(1 - kp) * -14}px)` }}>{kicker}</span>
        </div>
      ) : null}
      {lines.map((ln, i) => (
        <div
          key={i}
          style={{
            fontFamily: F.sans,
            fontWeight: 600,
            fontSize: size,
            lineHeight: 1.22,
            letterSpacing: "0.02em",
            textShadow: "0 2px 30px rgba(255,255,255,0.7)",
          }}
        >
          <Chars text={ln} t={t} a={a + 0.2 + i * lineDelay} b={b} />
        </div>
      ))}
      {en ? (
        <div
          style={{
            fontFamily: F.latin,
            fontStyle: "italic",
            fontWeight: 400,
            fontSize: size * 0.56,
            lineHeight: 1.1,
            letterSpacing: "0.005em",
            color: accent,
            marginTop: size * 0.1,
          }}
        >
          <Chars text={en} t={t} a={a + 0.42 + lines.length * lineDelay} b={b} stagger={0.018} rise={0.35} />
        </div>
      ) : null}
      {subs.map((s, i) => {
        const sp = prog(t, subAt + i * 0.12, subAt + i * 0.12 + 0.8, E.out);
        return (
          <div
            key={i}
            style={{
              fontFamily: F.sans,
              fontWeight: 400,
              fontSize: Math.max(36, size * 0.38),
              lineHeight: 1.55,
              letterSpacing: "0.06em",
              color: C.mute,
              marginTop: i === 0 ? 30 : 4,
              opacity: sp * (1 - kq),
              transform: `translateY(${(1 - sp) * 22}px)`,
            }}
          >
            {s}
          </div>
        );
      })}
    </div>
  );
};

/** 小標籤膠囊（功能名）。 */
export const Chip: React.FC<{
  t: number;
  a: number;
  b?: number;
  x: number;
  y: number;
  text: string;
  color?: string;
  size?: number;
  from?: "left" | "right" | "up" | "down";
}> = ({ t, a, b, x, y, text, color = C.blue, size = 34, from = "up" }) => {
  const p = prog(t, a, a + 0.6, E.back);
  const q = b === undefined ? 0 : prog(t, b, b + 0.35, E.inOut);
  const o = clamp01(p * 1.6) * (1 - q);
  if (o <= 0.001) return null;
  const d = (1 - p) * 34 + q * -18;
  const tx = from === "left" ? -d : from === "right" ? d : 0;
  const ty = from === "up" ? d : from === "down" ? -d : 0;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: `translate(-50%,-50%) translate(${tx}px,${ty}px) scale(${0.9 + 0.1 * p})`,
        opacity: o,
        padding: `${size * 0.34}px ${size * 0.8}px`,
        borderRadius: 999,
        fontFamily: F.sans,
        fontWeight: 500,
        fontSize: size,
        letterSpacing: "0.08em",
        color: C.ink,
        whiteSpace: "nowrap",
        background: "linear-gradient(135deg, rgba(255,255,255,0.86), rgba(240,245,252,0.62))",
        backdropFilter: "blur(18px) saturate(1.3)",
        boxShadow: `inset 0 0 0 1.2px rgba(255,255,255,0.95), inset 0 -1px 0 ${color}22, 0 12px 34px rgba(70,100,150,0.14)`,
      }}
    >
      <span
        style={{
          display: "inline-block",
          width: size * 0.3,
          height: size * 0.3,
          borderRadius: 99,
          background: color,
          marginRight: size * 0.42,
          verticalAlign: "middle",
          boxShadow: `0 0 ${size * 0.36}px ${color}99`,
          transform: "translateY(-0.08em)",
        }}
      />
      {text}
    </div>
  );
};
