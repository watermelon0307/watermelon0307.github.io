// 農場的規則。全部是純函式：同一份資料、同一個時間，每支手機算出來都一樣，
// 所以沒有人開著的時候田也會長，不需要伺服器排程，也不會為了「過了一小時」去寫資料。
//
//   field   農場（kind farm）的 data：{ tz 時差（分）, seed, used 倉庫用掉多少, took 動物各拿過幾份, made 每道菜做過幾次 }
//   plot    一格田的 data：
//     c 種了什麼 · p 什麼時候種 · b 誰種的
//     t、g    結算到什麼時候、那時候長了多少（毫秒，種子的時間除以生長速度）
//     w 澆的水撐到什麼時候 · f 施過肥 · k 已經收過幾次（會再長的作物）
//     y 這格田收過的東西 { 作物: 數量 } · u 施過幾次肥
import { hashOf, at2 } from './px.mjs';
import { CROPS, DISHES, COMING, IDS } from './crops.mjs';

export const HOUR = 36e5, DAY = 864e5;
export const WET = 24 * HOUR;                 // 澆一次水撐一天
const DRY_RATE = .5, FED = 1.25;              // 乾的時候慢一半，不會死；施肥快四分之一

// ---------- 日子 ----------
/** 農場的當地日期（從 1970 年起第幾天）和幾點。時差記在農場上，兩個人在不同國家看到的天氣也一樣 */
export const dayOf = (t, tz = 0) => Math.floor((t + tz * 6e4) / DAY);
export const hourOf = (t, tz = 0) => (((t + tz * 6e4) % DAY) + DAY) % DAY / HOUR;
export const startOf = (day, tz = 0) => day * DAY - tz * 6e4;
export const monthOf = (day) => new Date(day * DAY).getUTCMonth();
export const seasonOf = (day) => [3, 3, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3][monthOf(day)];
export const SEASONS = ['春天', '夏天', '秋天', '冬天'];
export const age = (farm, now) => Math.max(1, dayOf(now, farm.data.tz) - dayOf(farm.made, farm.data.tz) + 1);

/** 這一天的天氣，只跟農場的種子和日期有關。wet：下雨（雪）的時段 [從幾點, 到幾點] */
export function weather(seed, day) {
  const s = seasonOf(day), r = at2(day, 7, seed), a = Math.floor(at2(day, 8, seed) * 14) + 3, long = 3 + Math.floor(at2(day, 9, seed) * 6);
  // 冷空氣、梅雨、颱風季：一段一段的，不是每天各自擲骰子
  const spell = at2(Math.floor(day / 5), 3, seed), k = r * .7 + spell * .3, rain = [.38, .36, .3, .34][s];
  const sky = k < rain ? (s === 3 && at2(day, 11, seed) < .6 ? 'snow' : 'rain') : k < rain + .2 ? 'cloud' : k > .82 ? 'wind' : s === 2 && k > .74 || s === 0 && k > .77 ? 'fog' : 'sun';
  return { sky, wet: sky === 'rain' || sky === 'snow' ? [a, Math.min(24, a + long)] : null, season: s };
}
export const SKY = { sun: '晴', cloud: '多雲', rain: '有雨', snow: '有雪', wind: '風大', fog: '早上有霧' };
/** 現在的天空：下雨只在那幾個小時，霧到早上九點 */
export function skyAt(field, now) { const d = dayOf(now, field.tz), h = hourOf(now, field.tz), w = weather(field.seed, d); if (w.wet) return h >= w.wet[0] && h < w.wet[1] ? w.sky : 'cloud'; return w.sky === 'fog' && h > 9 ? 'cloud' : w.sky; }

/** 從 a 到 b 之間土是濕的時段：澆的水，加上每天的雨和融掉的雪 */
function wetSpans(field, a, b, until) {
  const out = []; if (until > a) out.push([Math.max(a, until - WET), Math.min(b, until)]);
  for (let d = dayOf(a, field.tz) - 1; d <= dayOf(b, field.tz); d++) { const w = weather(field.seed, d); if (!w.wet) continue; const s = startOf(d, field.tz) + w.wet[0] * HOUR, e = startOf(d, field.tz) + w.wet[1] * HOUR + WET * .6; if (e > a && s < b) out.push([Math.max(a, s), Math.min(b, e)]); }
  out.sort((x, y) => x[0] - y[0]); const m = []; for (const x of out) { if (x[1] <= x[0]) continue; const l = m.at(-1); if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else m.push([...x]); }
  return m;
}
/** 到 now 為止，這格田的土濕不濕、水撐到什麼時候 */
export function moist(field, plot, now) { const w = wetSpans(field, now, now + 3 * DAY, plot.w || 0).find((x) => x[0] <= now); return w ? w[1] : 0; }

const need = (id, k) => { const c = CROPS[id]; return (k && c.again ? c.again : c.hours) * HOUR; };
/** 長了多少毫秒。乾的時候慢一半；施過肥再快一點 */
export function grown(field, p, now) {
  if (!p?.c || !CROPS[p.c]) return 0; const from = p.t || p.p, to = Math.max(from, now); let wet = 0; for (const [a, b] of wetSpans(field, from, to, p.w || 0)) wet += b - a;
  return Math.min(need(p.c, p.k), (p.g || 0) + (wet + (to - from - wet) * DRY_RATE) * (p.f ? FED : 1));
}
/** 這格田現在的樣子：{ crop, stage 0–4, part 0–1, ripe, wet, fed, left 大概還要多久（照現在的樣子） } */
export function look(field, p, now) {
  const wetTo = moist(field, p || {}, now), wet = wetTo > now; if (!p?.c || !CROPS[p.c]) return { crop: null, stage: 0, part: 0, ripe: false, wet, wetTo, fed: false, left: 0 };
  const all = need(p.c, p.k), g = grown(field, p, now), part = g / all, ripe = part >= 1;
  // 會再長的作物收過之後不會回到小苗：從「長好、還沒結果」開始
  const stage = ripe ? 4 : p.k && CROPS[p.c].again ? 3 : part < .2 ? 1 : part < .58 ? 2 : 3;
  return { crop: p.c, stage, part, ripe, wet, wetTo, fed: !!p.f, left: ripe ? 0 : timeTo(field, p, now, all) };
}
/** 還要多久會熟：照現在的水往前算（不假設誰會來澆水） */
function timeTo(field, p, now, all) { let lo = now, hi = now + all * 2.2; if (grown(field, p, hi) < all) return hi - now; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; grown(field, p, m) >= all ? (hi = m) : (lo = m); } return hi - now; }

/** 收成幾份：照品種，運氣好多一份；施過肥一定多一份 */
export const yieldOf = (plotId, p) => { const c = CROPS[p.c]; return c.n + (p.f ? 1 : 0) + (at2(hashOf(plotId), (p.p / 6e4) | 0, (p.k || 0) + 5) > .62 ? 1 : 0); };

// ---------- 動作：回傳要存的 data（沒有的鍵給 null），做不了就回傳 { no: 原因 } ----------
const settle = (field, p, now) => ({ g: Math.round(grown(field, p, now)), t: Math.round(now) });
export const DO = {
  plant(field, p, now, { crop, me }) {
    if (p?.c) return { no: 'taken' }; if (!CROPS[crop]) return { no: 'none' }; if (!CROPS[crop].seasons.includes(seasonOf(dayOf(now, field.tz)))) return { no: 'season' };
    return { c: crop, p: Math.round(now), t: Math.round(now), g: null, b: me, f: null, k: null };
  },
  water(field, p, now) {
    if (moist(field, p || {}, now) > now + WET * .55) return { no: 'wet' };
    return { ...(p?.c ? settle(field, p, now) : {}), w: Math.round(now + WET) };
  },
  feed(field, p, now) { if (!p?.c) return { no: 'empty' }; if (p.f) return { no: 'fed' }; if (look(field, p, now).ripe) return { no: 'ripe' }; return { ...settle(field, p, now), f: 1, u: (p.u || 0) + 1 }; },
  harvest(field, p, now, { id }) {
    if (!p?.c) return { no: 'empty' }; if (!look(field, p, now).ripe) return { no: 'young' };
    const n = yieldOf(id, p), y = { ...(p.y || {}) }; y[p.c] = (y[p.c] || 0) + n; const c = CROPS[p.c], again = c.again && (p.k || 0) < 4 && c.seasons.includes(seasonOf(dayOf(now, field.tz)));
    return { ...(again ? { t: Math.round(now), g: null, k: (p.k || 0) + 1, f: null } : { c: null, p: null, t: null, g: null, b: null, f: null, k: null }), y, got: [p.c, n] };
  },
  clear(field, p) { return p?.c ? { c: null, p: null, t: null, g: null, b: null, f: null, k: null } : { no: 'empty' }; }
};

// ---------- 倉庫 ----------
/** 動物給的東西：從牠們來的那天算起，一共生了多少 */
export function given(farm, now) {
  const d = age(farm, now), out = {}, add = (k, from, per) => { if (d >= from) out[k] = Math.floor((d - from + (hourOf(now, farm.data.tz) >= 7 ? 1 : 0)) * per); };
  add('egg', 7, 2); add('honey', 35, 1 / 3); add('milk', 45, 1); return out;
}
/** 倉庫裡有什麼：每格田收過的總和，加上撿回來的，減掉用掉的 */
export function store(farm, plots) {
  const out = {}; for (const p of plots) for (const [k, n] of Object.entries(p.data.y || {})) out[k] = (out[k] || 0) + n;
  for (const [k, n] of Object.entries(farm.data.took || {})) out[k] = (out[k] || 0) + n; for (const [k, n] of Object.entries(farm.data.used || {})) out[k] = (out[k] || 0) - n;
  for (const k in out) if (!(out[k] > 0)) delete out[k]; return out;
}
/** 堆肥：一開始有三份，每收成兩次多一份 */
export function compost(farm, plots) { let reaped = 0, used = 0; for (const p of plots) { for (const n of Object.values(p.data.y || {})) reaped += n; used += p.data.u || 0; } return Math.max(0, 3 + Math.floor(reaped / 5) - used); }
export const canCook = (id, stock) => Object.entries(DISHES[id].need).every(([k, n]) => (stock[k] || 0) >= n);
export const lack = (id, stock) => Object.entries(DISHES[id].need).filter(([k, n]) => (stock[k] || 0) < n).map(([k, n]) => [k, n - (stock[k] || 0)]);

// ---------- 田地 ----------
/** 第幾天有幾格：從 4×3 長到 6×6。回傳格子的編號（一排六格，中間先開） */
export function openPlots(days) {
  const has = (k) => days >= COMING.find((x) => x.key === k).day, rows = 3 + ['row4', 'row5', 'row6'].filter(has).length, cols = has('col6') ? [0, 1, 2, 3, 4, 5] : has('col5') ? [1, 2, 3, 4, 5] : [1, 2, 3, 4];
  const out = []; for (let r = 0; r < rows; r++) for (const c of cols) out.push(r * 6 + c); return out;
}
export const has = (key, days) => days >= COMING.find((x) => x.key === key).day;
export const inSeason = (day) => IDS.filter((id) => CROPS[id].seasons.includes(seasonOf(day)));

// ---------- 編號 ----------
/** 從文字算出固定的編號：一個聊天室只會有一座農場、一格田只有一筆，兩個人同時按也不會變成兩份 */
export function idOf(text) { let s = ''; for (let i = 0; i < 4; i++) s += hashOf(i + ':' + text + ':' + i).toString(16).padStart(8, '0'); return s.slice(0, 8) + '-' + s.slice(8, 12) + '-4' + s.slice(13, 16) + '-a' + s.slice(17, 20) + '-' + s.slice(20, 32); }
