// 桌寵的腦袋：現在該擺什麼姿勢、接下來做什麼、放手後落在哪裡。全部是純函式，不碰畫面。
const allow = (when, k) => when[k] !== false;
// 前面的比較要緊。沒有特別的事就回 state:null，讓牠照個性自己過日子
export function pickState({ moment, alert, thinking, flow, focus, music, when = {} } = {}) {
  if (moment && (!moment.from || allow(when, moment.from))) return { state: moment.state, why: 'moment' };
  if (alert && allow(when, 'remind')) return { state: 'remind', why: 'remind' };
  if (thinking && allow(when, 'think')) return { state: 'think', why: 'think' };
  if (flow && allow(when, 'flow')) return { state: flow === 'wait' ? 'wait' : 'run', why: 'flow' };
  if (focus && allow(when, 'focus')) return { state: 'work', why: 'focus' };
  if (music && allow(when, 'music')) return { state: 'music', why: 'music' };
  return { state: null, why: null };
}
export const late = (hour, nature) => hour >= (nature === 'sleepy' ? 22 : 23) || hour < 6;

// 閒著的時候下一件事：{ state, ms, walk?, act? }
export function nextIdle({ nature = 'walk', hour = 12, canWalk = true, acts = [], rnd = Math.random } = {}) {
  if (late(hour, nature)) return { state: 'rest', ms: 60000 };
  if (acts.length && rnd() < 0.16) return { act: acts[Math.floor(rnd() * acts.length)], state: 'idle', ms: 6000 };
  const r = rnd(), sec = (a, b) => Math.round((a + rnd() * (b - a)) * 1000);
  if (nature === 'sleepy') return r < 0.62 ? { state: 'rest', ms: sec(40, 90) } : r < 0.82 ? { state: 'idle', ms: sec(10, 20) } : r < 0.92 ? { state: 'cheese', ms: sec(8, 12) } : { walk: canWalk, state: 'idle', ms: sec(6, 10) };
  if (nature === 'quiet') return r < 0.5 ? { state: 'idle', ms: sec(30, 60) } : r < 0.85 ? { state: 'read', ms: sec(30, 70) } : { state: 'rest', ms: sec(25, 50) };
  return r < 0.55 ? { walk: canWalk, state: 'idle', ms: sec(6, 14) } : r < 0.8 ? { state: 'idle', ms: sec(9, 18) } : r < 0.9 ? { state: 'cheese', ms: sec(8, 12) } : { state: 'read', ms: sec(12, 24) };
}

// ---------- 站在哪裡 ----------
// room：{ left, right, bottom, blocks:[{left,right,top,bottom}] }；blocks＝浮在底部的輸入列、加號按鈕，地面要繞開，夠寬的可以站在上面
export function surfaces({ left, right, bottom, blocks = [] }, size) {
  const near = blocks.filter((b) => b.bottom > bottom - size && b.right > left && b.left < right).sort((a, b) => a.left - b.left), out = [];
  const add = (from, to, y, kind) => { if (to - from >= size) out.push({ from, to, y, kind }); }; let x = left;
  for (const b of near) { add(x, b.left - 6, bottom, 'ground'); x = Math.max(x, b.right + 6); }
  add(x, right, bottom, 'ground'); near.forEach((b) => add(b.left + 10, b.right - 10, b.top + 2, 'shelf'));
  return out.length ? out : [{ from: left, to: Math.max(right, left + size), y: bottom, kind: 'ground' }];
}
const gap = (s, x) => (x < s.from ? s.from - x : x > s.to ? x - s.to : 0);
// 正下方最高的那一個平面；腳下沒有就找最近的
export const under = (list, x, foot) => list.filter((s) => !gap(s, x) && s.y >= foot - 14).sort((a, b) => a.y - b.y)[0] || [...list].sort((a, b) => gap(a, x) - gap(b, x) || b.y - a.y)[0];
export const hold = (s, x, size) => Math.max(s.from, Math.min(s.to - size, x));
// 離想去的地方最近、又不會擋到按鈕的位置。cost(x)＝站在那裡會蓋到幾個可以按的東西
export function bestSpot(s, size, want, cost, step = 28) {
  const w = hold(s, want, size), to = s.to - size, spots = [w];
  for (let d = step; d <= to - s.from && spots.length < 40; d += step) { if (w + d <= to) spots.push(w + d); if (w - d >= s.from) spots.push(w - d); }
  let best = null; for (const x of spots) { const n = cost(x); if (!best || n < best.n) best = { x, n }; if (!n) break; } return best;
}
export const fallMs = (h) => Math.round(Math.min(640, Math.max(140, Math.sqrt(Math.abs(h)) * 24)));
// 放手的位置靠近左右邊，就縮進邊邊
export const sideAt = (x, size, { left, right, W }) => { const c = x + size / 2; return c > right - size * 0.28 && right > W - 2 ? 'r' : c < left + size * 0.28 && left < 2 ? 'l' : null; };

// ---------- 大小與個性 ----------
export const SIZES = { __proto__: null, s: 84, m: 112, l: 148 };
export const SIZE_LIST = [{ v: 's', label: '小' }, { v: 'm', label: '中' }, { v: 'l', label: '大' }];
export const NATURES = [{ v: 'walk', label: '愛散步', icon: 'footprints' }, { v: 'sleepy', label: '愛睡', icon: 'moon-star' }, { v: 'quiet', label: '安靜', icon: 'sofa' }];

// 只有真的從「還沒好」變成「完成」才算；復原、從別的分頁同步來的都不算
export const finished = (e) => (e.type !== 'change' || e.source === 'undo' ? null : e.changes.find((c) => c.after?.kind === 'task' && c.after.status === 'done' && c.before && c.before.status !== 'done' && !c.after.sample)?.after || null);
