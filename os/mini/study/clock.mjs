// 一起讀的鐘：不碰畫面、不碰網路，可以單獨測（tools/link-test/flow.sql.test.mjs 拿它跟資料庫的算法對）。
//
// 大家看到的是同一個鐘，所以只存「什麼時候開始」，現在第幾輪、剩多久全部算出來：沒有人要負責換到下一段，手機鎖著也不會慢。
//   s 這一場的編號、t0 開始的時刻、f 專注幾分、r 休息幾分、l 每四輪的長休息、n 幾輪、p 暫停在哪一刻、e 提早收工的時刻、by 誰開始的
// 座位（room 的標記 here）：s 坐在哪一場、o 坐下的時候這一場走到哪（毫秒）、g 這一輪要做什麼、k 目標是第幾輪寫的、ok 做完了、q 不要響鈴。
// 用「走到哪」而不是幾點：暫停、跳過休息的時候 t0 會移動，坐下的位置才不會跑掉。
import { dayKey, fromKey } from '../../social/time.mjs';

export const MIN = 6e4;
/** 專注、休息、長休息、幾輪 */
export const PRESETS = [{ id: 'classic', name: '標準', f: 25, r: 5, l: 15, n: 4 }, { id: 'deep', name: '久坐', f: 50, r: 10, l: 20, n: 3 }, { id: 'long', name: '衝刺', f: 90, r: 20, l: 30, n: 2 }, { id: 'short', name: '暖身', f: 15, r: 3, l: 10, n: 3 }];
const t0 = (d) => Date.parse(d?.t0 || '');
const rest = (d, x) => (x % 4 === 0 ? d.l : d.r);
export const okay = (d) => !!d?.s && Number.isFinite(t0(d)) && d.f > 0 && d.r > 0 && d.l > 0 && d.n > 0 && d.n < 9;

/** 每一段：{ k, kind:'work'|'rest', round, mins, a, z }。a、z 是離開始多久（毫秒） */
export function phases(d) {
  const out = []; let a = 0;
  for (let x = 1; x <= d.n; x++) {
    out.push({ k: out.length, kind: 'work', round: x, mins: d.f, a, z: (a += d.f * MIN) });
    if (x < d.n) out.push({ k: out.length, kind: 'rest', round: x, mins: rest(d, x), a, z: (a += rest(d, x) * MIN) });
  }
  return out;
}
export const length = (d) => { const p = phases(d); return p[p.length - 1].z; };
/** 走到哪了（毫秒）。暫停、收工就停在那一刻 */
export const gone = (d, now) => Math.min(d.p ? Date.parse(d.p) : now, d.e ? Date.parse(d.e) : Infinity) - t0(d);
/** 現在的樣子；沒有在讀就是 null。{ kind, round, n, mins, left, past, part（這一段過了幾成）, paused, k } */
export function read(d, now) {
  if (!okay(d) || d.e) return null;
  const g = Math.max(0, gone(d, now)), p = phases(d).find((x) => g < x.z); if (!p) return null;
  return { k: p.k, kind: p.kind, round: p.round, n: d.n, mins: p.mins, left: p.z - g, past: g - p.a, part: (g - p.a) / (p.z - p.a), paused: !!d.p };
}
/** 接下來每一次換段的時刻：跟資料庫的 warmth_link__study_bells 一樣 */
export function bells(d) {
  if (!okay(d) || d.p || d.e) return [];
  const all = phases(d); return all.map((x, i) => { const next = all[i + 1]; return { k: i + 1, at: t0(d) + x.z, what: x.kind === 'rest' ? 'work' : next ? 'rest' : 'end', round: x.kind === 'rest' ? x.round + 1 : x.round, mins: next ? next.mins : rest(d, x.round) }; });
}
/** 繼續：把停掉的時間補回去 */
export const resume = (d, now) => ({ t0: new Date(t0(d) + Math.max(0, now - Date.parse(d.p))).toISOString(), p: null });
/** 休息夠了，直接下一輪 */
export const skip = (d, now) => { const r = read(d, now); return r && r.kind === 'rest' ? { t0: new Date(t0(d) - r.left).toISOString() } : null; };
/** 收進舊的那幾場：還沒打開 App 的人回來時才算得出自己讀了多久 */
export const shelve = (d, now) => [...(d.old || []).filter((x) => x.s !== d.s), { s: d.s, t0: d.t0, f: d.f, r: d.r, l: d.l, n: d.n, ...(d.p && { p: d.p }), e: d.e || (d.p ? d.p : now - t0(d) < length(d) ? new Date(now).toISOString() : undefined) }].slice(-8);
export const session = (d, s) => (d?.s === s ? d : (d?.old || []).find((x) => x.s === s) || null);

/** 一個座位賺到的分鐘：[{ day:'2026-12-23', at 那天的第幾分鐘, len }]。讀完一輪才算；leave＝要走了（或這一場已經收工），沒讀完的也算 */
export function earned(d, seat, now, leave = false) {
  if (!okay(d) || !seat) return [];
  const g = gone(d, now), done = leave || !!d.e || g >= length(d), out = [];
  for (const p of phases(d)) {
    if (p.kind !== 'work' || p.z <= seat.o || p.a >= g || (p.z > g && !done)) continue;
    const a = Math.max(p.a, seat.o || 0), z = Math.min(p.z, g), len = Math.round((z - a) / MIN); if (len < 1) continue;
    const at = new Date(t0(d) + a); out.push({ day: dayKey(at), at: at.getHours() * 60 + at.getMinutes(), len });
  }
  return out;
}

// ---------- 讀書紀錄：一個人一個月一列，data.d05 = [[從第幾分鐘, 幾分鐘, 1＝自己改過]] ----------
export const slotOf = (day) => day.slice(0, 7);
export const fieldOf = (day) => 'd' + day.slice(8);
/** 併進同一天：同一個開始時刻只留一筆（兩台裝置、重開 App 都會再算一次）；自己改過的不動 */
export function merge(old, add) {
  const by = new Map((Array.isArray(old) ? old : []).filter((x) => Array.isArray(x) && x[1] > 0 || x?.[2]).map((x) => [x[0], x])); let moved = false;
  for (const x of add) { const had = by.get(x[0]); if (had?.[2] || had && had[1] >= x[1]) continue; by.set(x[0], x); moved = true; }
  return moved ? [...by.values()].sort((a, b) => a[0] - b[0]).slice(-40) : null;
}
export const sum = (list) => (Array.isArray(list) ? list.reduce((n, x) => n + (+x?.[1] || 0), 0) : 0);
/** 自己改一天的總數：開始的時刻都留著、標成改過的，之後同一輪再算一次也不會加回來 */
export const amend = (old, mins) => { const n = Math.max(0, Math.min(1440, Math.round(mins))), had = Array.isArray(old) && old.length ? old : [[720]]; return had.map((x, i) => [x[0], i ? 0 : n, 1]); };
/** 一列放得下 8000 位元組。放不下就先放掉最早幾天「做完的事」，再把最早的幾天各合成一筆；分鐘數一分都不會少 */
export function fit(data, patch, max = 7600) {
  const out = { ...patch }, all = () => Object.fromEntries(Object.entries({ ...data, ...out }).filter(([, v]) => v != null)), keys = (c) => Object.keys(all()).filter((k) => k[0] === c).sort();
  const over = () => { const t = JSON.stringify(all()); return new TextEncoder().encode(t).length + (t.match(/[,:]/g) || []).length > max; };   // 資料庫存的樣子每個逗號、冒號後面多一個空格
  for (const f of keys('g')) { if (!over()) return out; out[f] = null; }
  for (const f of keys('d')) { if (!over()) return out; const v = all()[f]; if (v.length > 1) out[f] = [[v[0][0], sum(v), 1]]; }
  return out;
}
/** 一個人這幾天各讀了幾分鐘。logs＝store.list('log') */
export function minutes(logs, pid, days) { const mine = new Map(logs.filter((x) => x.author === pid).map((x) => [x.slot, x.data])); return days.map((k) => sum(mine.get(slotOf(k))?.[fieldOf(k)])); }
/** 有讀書的日子（新的在前）：[{ day, mins, who:[pid] }] */
export function stamps(logs) {
  const out = new Map();
  for (const x of logs) for (const [f, v] of Object.entries(x.data)) if (/^d\d\d$/.test(f)) { const n = sum(v); if (n > 0) { const k = x.slot + '-' + f.slice(1), o = out.get(k) || { day: k, mins: 0, who: [] }; o.mins += n; if (!o.who.includes(x.author)) o.who.push(x.author); out.set(k, o); } }
  return [...out.values()].sort((a, b) => (a.day < b.day ? 1 : -1));
}
/** 這個禮拜（從星期一）的七天；back＝往前幾個禮拜 */
export function week(today, back = 0) { const d = new Date(fromKey(today)), first = d.getDate() - ((d.getDay() + 6) % 7) - back * 7; return Array.from({ length: 7 }, (_, i) => dayKey(new Date(d.getFullYear(), d.getMonth(), first + i))); }
export const hm = (mins) => { const n = Math.round(mins); return n < 60 ? n + ' 分鐘' : Math.floor(n / 60) + ' 小時' + (n % 60 ? ' ' + (n % 60) + ' 分' : ''); };
