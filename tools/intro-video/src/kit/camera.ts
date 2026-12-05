import { E, clamp01, mix } from "./time";

/** 鏡頭停靠點：每個場景在一張大畫布上有自己的位置，鏡頭在它們之間滑行。 */
export type Stop = {
  id: string;
  /** 鏡頭「抵達」這個場景的時間（秒，對在小節線上） */
  at: number;
  x: number;
  y: number;
  s?: number;
  r?: number;
  /** 停留期間的緩慢漂移（像手持運鏡的呼吸感） */
  drift?: { x?: number; y?: number; s?: number; r?: number };
  /** 進這個場景的轉場：提前多久出發、落地後多久收尾、途中拉遠多少 */
  pre?: number;
  post?: number;
  dip?: number;
  ease?: (x: number) => number;
};

export type Pose = { x: number; y: number; s: number; r: number };

const hold = (st: Stop, next: Stop | undefined, t: number, end: number): Pose => {
  const b = next ? next.at : end;
  const d = st.drift ?? {};
  // 漂移進度允許在轉場期間外插一點點，鏡頭才不會在出發前「停住」
  const q = (t - st.at) / Math.max(0.001, b - st.at);
  const k = Math.max(-0.2, Math.min(1.2, q)) - 0.5;
  return {
    x: st.x + (d.x ?? 0) * k,
    y: st.y + (d.y ?? 0) * k,
    s: (st.s ?? 1) * (1 + (d.s ?? 0) * k),
    r: (st.r ?? 0) + (d.r ?? 0) * k,
  };
};

export const poseAt = (stops: Stop[], t: number, end: number): Pose => {
  let i = 0;
  for (let k = 0; k < stops.length; k++) {
    const pre = stops[k].pre ?? 0.7;
    if (t >= stops[k].at - pre) i = k;
  }
  const cur = stops[i];
  const pre = cur.pre ?? 0.7;
  const post = cur.post ?? 0.35;
  const a = cur.at - pre;
  const b = cur.at + post;
  const here = hold(cur, stops[i + 1], t, end);
  if (i === 0 || t >= b) return here;
  const prev = hold(stops[i - 1], cur, t, end);
  const p = (cur.ease ?? E.swift)(clamp01((t - a) / (b - a)));
  const dip = (cur.dip ?? 0.12) * Math.sin(Math.PI * p);
  // 縮放用對數插值，推拉才會等速感
  const ls = mix(Math.log(prev.s), Math.log(here.s), p);
  return {
    x: mix(prev.x, here.x, p),
    y: mix(prev.y, here.y, p),
    s: Math.exp(ls) * (1 - dip),
    r: mix(prev.r, here.r, p),
  };
};

/** 鏡頭速度（px/秒，畫面座標），用來決定動態模糊。 */
export const camSpeed = (stops: Stop[], t: number, end: number) => {
  const dt = 1 / 120;
  const a = poseAt(stops, t - dt, end);
  const b = poseAt(stops, t + dt, end);
  const s = (a.s + b.s) / 2;
  return {
    vx: ((b.x - a.x) / (2 * dt)) * s,
    vy: ((b.y - a.y) / (2 * dt)) * s,
    vs: (Math.log(b.s) - Math.log(a.s)) / (2 * dt),
  };
};
