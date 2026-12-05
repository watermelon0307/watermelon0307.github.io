import { createContext, useContext } from "react";
import { Easing } from "remotion";
import { BARS, BEATS } from "../beats.gen";

/** 全片絕對時間（秒）。所有場景都用這個時間軸排動作。 */
export const TimeCtx = createContext(0);
export const useT = () => useContext(TimeCtx);

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const mix = (a: number, b: number, p: number) => a + (b - a) * p;

export const E = {
  out: Easing.bezier(0.16, 1, 0.3, 1), // expo out：快進、長收
  out2: Easing.bezier(0.22, 0.9, 0.3, 1),
  soft: Easing.bezier(0.33, 1, 0.68, 1),
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
  swift: Easing.bezier(0.76, 0, 0.24, 1), // quart in-out
  glide: Easing.bezier(0.62, 0, 0.12, 1), // 轉場用：起步柔、落地很長，像滑進去
  in: Easing.bezier(0.7, 0, 0.84, 0),
  back: Easing.bezier(0.34, 1.36, 0.64, 1),
  lin: (x: number) => x,
};

/** t 在 [a,b] 之間的進度（0..1），帶緩動。 */
export const prog = (
  t: number,
  a: number,
  b: number,
  ease: (x: number) => number = E.out,
) => ease(clamp01((t - a) / (b - a)));

/** 進場後又退場：a→b 進，c→d 出。 */
export const inOut = (
  t: number,
  a: number,
  b: number,
  c: number,
  d: number,
  eIn: (x: number) => number = E.out,
  eOut: (x: number) => number = E.inOut,
) => prog(t, a, b, eIn) * (1 - prog(t, c, d, eOut));

/** 帶「蓄力→衝出→煞車→回彈」的位移曲線：回傳 0→1，中途略過頭。 */
export const settle = (t: number, a: number, dur = 0.9, over = 0.06) => {
  const p = clamp01((t - a) / dur);
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  const main = E.out(p);
  const wob = Math.sin(p * Math.PI * 2.2) * Math.exp(-p * 4.2) * over * 2.2;
  return main + wob;
};

export const bar = (n: number) => BARS[Math.min(n, BARS.length - 1)];
export const beat = (n: number) => BEATS[Math.min(n, BEATS.length - 1)];

/** 距離最近一拍過了多久（秒），用來做跟拍的脈動。 */
export const sinceBeat = (t: number) => {
  let lo = 0;
  let hi = BEATS.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (BEATS[m] <= t) lo = m;
    else hi = m - 1;
  }
  return { dt: t - BEATS[lo], i: lo };
};

/** 拍點脈動 0..1（拍上=1，之後指數衰減）。 */
export const pulse = (t: number, decay = 7) => {
  const { dt } = sinceBeat(t);
  return dt < 0 ? 0 : Math.exp(-dt * decay);
};

/** 可重現的雜湊亂數。 */
export const rnd = (i: number, salt = 0) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453123;
  return x - Math.floor(x);
};
