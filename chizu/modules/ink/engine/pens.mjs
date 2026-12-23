// 筆盒：每一種筆的手感（力道怎麼變成粗細）、顏色、下筆時的平滑與收筆。純資料與純函式，Node 也能跑。
// 單位：紙寬固定 1000（A4 的話 1 單位約 0.21 公釐），畫面放大縮小都不影響存檔的數字。
import { clamp } from '../../../canvas/geom.mjs';
import { simplify } from '../../../canvas/ink.mjs';

const soft = (v, k) => { const t = clamp(v / k, 0, 1); return t * t * (3 - 2 * t); };

// r(粗細, 力道, 傾斜) → 半徑；top 是最粗時的半徑比例；tail(離開紙的速度 px/ms) → 收尖多長（px）
export const BRUSHES = {
  pen: { name: '鋼筆', alpha: 1, sizes: [3, 4.5, 7], top: 0.82, r: (w, p) => w * (0.2 + 0.6 * p) * (0.2 + 0.8 * soft(p, 0.14)), tail: (v) => clamp((v - 0.25) * 26, 0, 34) },
  ball: { name: '原子筆', alpha: 1, sizes: [2.2, 3.2, 5], top: 0.56, r: (w, p) => w * (0.42 + 0.12 * p), tail: () => 0 },
  pencil: { name: '鉛筆', alpha: 0.92, sizes: [3, 5, 9], top: 4.2, grain: true, r: (w, p, k = 0) => w * (0.3 + 0.36 * p) * (0.45 + 0.55 * soft(p, 0.1)) * (1 + k * 4.6), tail: (v) => clamp((v - 0.3) * 12, 0, 14) },
  brush: { name: '毛筆', alpha: 1, sizes: [12, 20, 34], top: 0.8, r: (w, p, k = 0) => w * (0.02 + 0.74 * p ** 1.4) * (1 + k * 0.25), tail: (v) => clamp((v - 0.05) * 60, 8, 90) },
  highlighter: { name: '螢光筆', alpha: 0.42, sizes: [5, 7.5, 11], top: 0.5, flat: true, r: (w) => w / 2, tail: () => 0 }
};
export const brushOf = (b) => BRUSHES[b] || BRUSHES.pen;
// 螢光筆存的是四分之一寬：和筆記區塊原本的寫法一致，兩邊看起來才一樣粗
export const widthOf = (s) => (s.b === 'highlighter' ? s.s * 4 : s.s);
export const radiusOf = (b, width, p, k) => Math.max(0.12, brushOf(b).r(width, clamp(p, 0, 1), k));

// 顏色存名稱，日夜與主題會自己換；'#rrggbb' 是自己調的，照原樣
export const INKS = [['ink', '黑'], ['sea', '藍'], ['strawberry', '紅'], ['matcha', '綠'], ['taro', '紫'], ['caramel', '橘'], ['cocoa', '棕']];
export const LIGHTS = [['cheese', '黃'], ['strawberry', '粉紅'], ['matcha', '綠'], ['sea', '藍'], ['taro', '紫'], ['caramel', '橘'], ['cocoa', '棕']];
const NAMED = new Set(INKS.map((c) => c[0]));
export function colorVar(b, c) {
  if (/^#[0-9a-f]{6}$/i.test(c || '')) return c;
  if (b === 'highlighter') return `var(--${!c || c === 'ink' ? 'cheese' : LIGHTS.some((x) => x[0] === c) ? c : 'cheese'})`;
  return !NAMED.has(c) || c === 'ink' ? 'var(--ink)' : `var(--${c}-ink)`;
}
export const colorName = (c) => [...INKS, ...LIGHTS].find((x) => x[0] === c)?.[1] || c;

// 剛打開時筆盒裡的樣子；之後每一支都記住自己的顏色與粗細
export const DEFAULT_BOX = {
  tool: 'pen0',
  pens: [{ b: 'pen', c: 'ink', s: 4.5 }, { b: 'ball', c: 'sea', s: 3.2 }, { b: 'pencil', c: 'ink', s: 5 }],
  light: { b: 'highlighter', c: 'cheese', s: 7.5 },
  rubber: { mode: 'part', size: 14, only: false },
  text: { c: 'ink', s: 30 }
};

// ---------- 下筆 ----------
// 筆壓不是直線：Apple Pencil 平常寫字只有 0.15～0.4，照數字畫會太細
const FEEL = { light: 2.6, normal: 1.9, firm: 1.3 };
export const feelOf = (pressure, feel = 'normal') => 1 - (1 - clamp(pressure, 0, 1)) ** (FEEL[feel] || FEEL.normal);
const follow = (dt, tau) => (tau <= 0 ? 1 : 1 - Math.exp(-dt / tau));
const STEADY = { off: 0.35, normal: 1, strong: 7 };

/** 一筆的紀錄：進來是裝置回報的點，出去是平滑過、帶粗細的點。
 *  平滑用「多久」算而不是「幾點」算，60Hz 的滑鼠和 240Hz 的筆才會是同一種手感。 */
export class Trace {
  // force：有真的筆壓；scale：一單位是幾個畫面像素；steady：線條穩定的程度
  constructor({ brush = 'pen', width = 4, force = false, scale = 1, feel = 'normal', steady = 'normal' }) {
    Object.assign(this, { brush, width, force, scale, feel });
    this.tau = (force ? 4 : 11) * (STEADY[steady] ?? 1);
    this.pts = []; this.end = null; this.speed = 0; this.time = 0;
  }
  add(x, y, { pressure = 0.5, tilt = 0, time = 0 } = {}) {
    const from = this.end, dt = from ? clamp(time - this.time, 1, 60) : 8, goal = this.goal(from ? Math.hypot(x - from.x, y - from.y) : 0, dt, pressure);
    this.time = time; this.end = { x, y };
    if (!from) { this.p = this.force ? goal * 0.8 : 0.5; this.k = tilt; this.at = { x, y }; this.pts.push(this.mark()); return; }
    const a = follow(dt, this.tau), b = follow(dt, this.force ? 9 : 40);
    this.at = { x: this.at.x + (x - this.at.x) * a, y: this.at.y + (y - this.at.y) * a };
    this.p += (goal - this.p) * b; this.k += (tilt - this.k) * follow(dt, 24);
    const last = this.pts[this.pts.length - 1];
    if (Math.hypot(this.at.x - last.x, this.at.y - last.y) * this.scale < 0.3) { last.p = Math.max(last.p, this.p); return; }
    this.pts.push(this.mark());
  }
  mark() { const q = { x: this.at.x, y: this.at.y, p: clamp(this.p, 0, 1) }; if (this.k > 0.02) q.k = this.k; return q; }
  // 有筆壓就聽筆壓（快的時候墨水跟不上，稍微細一點）；滑鼠和手指沒有，用速度猜：慢就粗、快就細
  goal(distance, dt, pressure) {
    this.speed += ((distance * this.scale) / dt - this.speed) * follow(dt, 28);
    if (this.force) return feelOf(pressure, this.feel) * (1 - 0.14 * clamp(this.speed / 2.5, 0, 1));
    return clamp(0.74 - this.speed * 0.2, 0.32, 0.74);
  }
  /** 現在要畫的點：平滑後的，加上筆尖真正的位置（與預測），線才會黏著筆尖 */
  live(ahead = []) {
    const last = this.pts[this.pts.length - 1], out = this.pts.slice(), tip = this.end && Math.hypot(this.end.x - last.x, this.end.y - last.y) * this.scale > 0.3 ? [this.end] : [];
    for (const q of [...tip, ...ahead]) out.push({ x: q.x, y: q.y, p: clamp(this.p, 0, 1), k: last.k });
    return out;
  }
  /** 提筆：最後一點落在真正的位置，依離開紙的速度收尖，再去掉多餘的點 */
  finish() {
    const pts = this.live().map((q) => ({ ...q }));
    if (lengthOf(pts) < this.width * 0.6) for (const q of pts) q.p = Math.max(q.p, 0.5);   // 點一下：再輕也要是看得到的一點
    else if (pts.length > 2) { this.lift(pts); if (!this.force) this.touchDown(pts); }
    return simplify(pts, 0.16 / Math.max(0.6, this.scale), 0.04);
  }
  lift(pts) {
    const total = lengthOf(pts), L = Math.min(brushOf(this.brush).tail(this.speed) / this.scale, total * 0.45);
    if (L < 0.5) return;
    for (let i = pts.length - 1, run = 0; i >= 0 && run < L; i--) {
      pts[i].p *= Math.sin((clamp(run / L, 0, 1) * Math.PI) / 2) ** 0.8;
      if (i) run += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    }
  }
  // 沒有筆壓的裝置，起筆也給一點點由輕到重，不然每一筆的頭都像圓釘
  touchDown(pts) {
    if (brushOf(this.brush).flat || this.brush === 'ball') return;
    const L = Math.min(this.width * (this.brush === 'brush' ? 0.9 : 1.4), lengthOf(pts) * 0.3);
    for (let i = 0, run = 0; i < pts.length && run < L; i++) { if (i) run += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); pts[i].p *= 0.5 + 0.5 * Math.min(1, run / L); }
  }
}
export const lengthOf = (pts) => { let n = 0; for (let i = 1; i < pts.length; i++) n += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); return n; };
/** 筆的傾斜（裝置回報的 tiltX、tiltY，單位度）→ 0 直立、1 躺平。平常寫字大約 30～40 度，不算傾斜 */
export function tiltOf(e) {
  const x = e.tiltX || 0, y = e.tiltY || 0; if (!x && !y) return 0;
  const lean = Math.atan(Math.hypot(Math.tan((x * Math.PI) / 180), Math.tan((y * Math.PI) / 180))) * (180 / Math.PI);
  return clamp((lean - 46) / 24, 0, 1);
}
