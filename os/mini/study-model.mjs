// 一起學習的計算：計時器走到哪、單字什麼時候再出現、貼上的文字怎麼變成單字、怎麼從單字出題。只有計算，不碰畫面。
// 測試在 tools/social-test/mini-trips.test.mjs。
import { dayKey } from '../social/time.mjs';
const MIN = 60000;

// ---------- 計時器 ----------
// 大家看的是同一份 room.data：f 專注、r 休息、l 長休息（分鐘）、k 幾輪一次長休息、t0 開始的時間、hold 暫停時已經過了多久。
// 走到哪由「現在 − t0」算出來，換階段不用寫任何東西，切走再回來一定對。算法跟 0322 的 warmth_link__study_next 一樣，兩邊要一起改。
export const BEAT = { f: 25, r: 5, l: 15, k: 4 };
const num = (v, base, lo, hi) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, Math.round(+v))) : base);
export const beat = (d = {}) => ({ f: num(d.f, BEAT.f, 1, 180), r: num(d.r, BEAT.r, 1, 60), l: num(d.l, BEAT.l, 1, 90), k: num(d.k, BEAT.k, 1, 12) });
const lap = (b) => (b.k * b.f + (b.k - 1) * b.r + b.l) * MIN;
/** 已經過了多久（毫秒）；沒有在計時回 null */
export const gone = (d, now) => (d?.hold != null ? d.hold : d?.t0 ? Math.max(0, now - d.t0) : null);
/** 現在是哪一段：{ on, paused, phase:'focus|rest|long', round, rounds, left, total, past } */
export function turn(d, now) {
  const e = gone(d, now); if (e == null) return { on: false, paused: false, phase: 'focus', round: 1, rounds: beat(d).k, left: beat(d).f * MIN, total: beat(d).f * MIN, past: 0 };
  const b = beat(d); let x = e % lap(b);
  for (let i = 0; i < b.k; i++) for (const [phase, m] of [['focus', b.f], [i === b.k - 1 ? 'long' : 'rest', i === b.k - 1 ? b.l : b.r]]) { const total = m * MIN; if (x < total) return { on: true, paused: d.hold != null, phase, round: i + 1, rounds: b.k, left: total - x, total, past: x }; x -= total; }
  return null;
}
export const start = (d, now) => ({ t0: now, hold: null });
export const pause = (d, now) => ({ t0: null, hold: gone(d, now) || 0 });
export const resume = (d, now) => ({ t0: now - (d.hold || 0), hold: null });
export const stop = () => ({ t0: null, hold: null });
export const skip = (d, now) => { const e = gone(d, now) + turn(d, now).left; return d.hold != null ? { hold: e } : { t0: now - e }; };
/** 從開始到 e 毫秒，裡面有多少是專注、完成幾輪 */
function focused(b, e) {
  if (e <= 0) return [0, 0]; const laps = Math.floor(e / lap(b)); let x = e % lap(b), ms = laps * b.k * b.f * MIN, n = laps * b.k;
  for (let i = 0; i < b.k && x > 0; i++) { const f = Math.min(x, b.f * MIN); ms += f; if (x >= b.f * MIN) n++; x -= (b.f + (i === b.k - 1 ? b.l : b.r)) * MIN; }
  return [ms, n];
}
/** 從 a 到 b（時間）之間，專注了幾毫秒、完成幾輪。暫停中沒有在走，算 0 */
export function credit(d, a, b) { if (!d?.t0 || d.hold != null || b <= a) return { ms: 0, n: 0 }; const x = beat(d), [m1, n1] = focused(x, a - d.t0), [m2, n2] = focused(x, b - d.t0); return { ms: Math.max(0, m2 - m1), n: Math.max(0, n2 - n1) }; }
/** 計時器被按了什麼 → 要存的 data。on＝這一段從什麼時候開始走（繼續的時候 t0 會往前推，前面那段不能再算一次）；was＝上一段跑到哪，手機鎖著的人回來還算得到 */
export const turnTo = (d, fn, now) => ({ ...fn(d, now), on: now, ...(d?.t0 && d.hold == null ? { was: { ...beat(d), t0: d.t0, end: now } } : {}) });
/** 從 a 到 b 我專注了多少，照日期分開 → [['2026-12-23', 毫秒, 輪數]] */
export function earn(d, a, b) {
  const out = new Map(), add = (x, p, q) => { for (let t = p; t < q;) { const z = new Date(t), m = Math.min(q, new Date(z.getFullYear(), z.getMonth(), z.getDate() + 1).getTime()), c = credit(x, t, m), k = dayKey(t); if (c.ms || c.n) { const o = out.get(k) || [0, 0]; out.set(k, [o[0] + c.ms, o[1] + c.n]); } t = m; } };
  if (d?.was && d.was.end > a) { add(d.was, a, Math.min(b, d.was.end)); a = d.was.end; } add(d, Math.max(a, d?.on || 0), b); return [...out].map(([k, [ms, n]]) => [k, ms, n]);
}
/** 連續幾天：今天還沒學不算斷，從昨天往回數 */
export function streak(days, now = Date.now()) { const at = (i) => { const d = new Date(now); return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - i)); }; let i = days.has(at(0)) ? 0 : 1, n = 0; while (days.has(at(i))) { n++; i++; } return n; }
/** 接下來第 n 個轉折是什麼時候 */
export function ends(d, now, n = 1) { let t = now, at = null; for (let i = 0; i < n; i++) { const s = turn(d, t); if (!s.on || s.paused) return null; at = t + s.left; t = at; } return at; }

// ---------- 每天幾分鐘 ----------
// 一個人一個月一筆 log：slot '2026-12'，data：{ '23': [分鐘, 輪數], last: 算到什麼時候 }
export const monthOf = (t) => dayKey(t).slice(0, 7);
export const dayOf = (t) => dayKey(t).slice(8);
/** logs → 某個人從 a 到 b（含頭尾，日期字串）每天的分鐘：Map */
export function minutes(logs, who, a, b) {
  const out = new Map(); for (const x of logs) { if (x.author !== who || x.slot < a.slice(0, 7) || x.slot > b.slice(0, 7)) continue; for (const [k, v] of Object.entries(x.data)) if (/^\d\d$/.test(k) && Array.isArray(v)) { const key = x.slot + '-' + k; if (key >= a && key <= b) out.set(key, (out.get(key) || 0) + (v[0] || 0)); } }
  return out;
}
export const sum = (map) => [...map.values()].reduce((a, b) => a + b, 0);
/** 這一週（星期一開始）的七天 */
export function week(now = Date.now()) { const d = new Date(now), back = (d.getDay() + 6) % 7; return Array.from({ length: 7 }, (_, i) => dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - back + i))); }

// ---------- 間隔複習（簡化的 SM-2） ----------
// 自己的標記 know：{ e 容易度×100, i 間隔幾天, d 下次（秒）, n 連續記得幾次, l 忘過幾次, b 第一次學是哪天 }
export const GRADES = [['忘了', 'bad'], ['吃力', 'warn'], ['記得', ''], ['很熟', '']];
const AGAIN = 10 * MIN, MAX = 365;
const dayStart = (now, n) => { const d = new Date(now); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); };
/** 按了哪一個（0 忘了 1 吃力 2 記得 3 很熟）→ 新的 know */
export function review(know, grade, now = Date.now()) {
  const k = know || { e: 250, i: 0, n: 0, l: 0, b: Math.floor(dayStart(now, 0) / 864e5) }; let { e, i, n, l } = k;
  if (grade <= 0) return { ...k, e: Math.max(130, e - 20), i: 0, n: 0, l: l + 1, d: Math.round((now + AGAIN) / 1000) };
  if (grade === 1) { e = Math.max(130, e - 15); i = n === 0 ? 1 : Math.max(i + 1, Math.round(i * 1.2)); }
  else if (grade === 2) i = n === 0 ? 1 : n === 1 ? Math.max(3, i + 1) : Math.max(i + 1, Math.round((i * e) / 100));
  else { i = n === 0 ? 4 : n === 1 ? Math.max(8, i + 3) : Math.max(i + 2, Math.round((i * e * 1.3) / 100)); e = Math.min(320, e + 15); }
  i = Math.min(MAX, i);
  return { ...k, e, i, n: n + 1, l, d: Math.round(dayStart(now, i) / 1000) };   // 到那一天的零點就算到期：不會背到半夜才冒出來
}
/** 按鈕下面的小字：多久之後再出現 */
export const gapOf = (know, grade, now = Date.now()) => { const r = review(know, grade, now); return r.i === 0 ? '10 分鐘' : r.i < 30 ? r.i + ' 天' : r.i < 365 ? Math.round(r.i / 30) + ' 個月' : '1 年'; };
/** 0 沒學過、1 在學、2 熟了、3 記住了 */
export const level = (know) => (!know ? 0 : know.i < 7 ? 1 : know.i < 21 ? 2 : 3);
export const due = (know, now = Date.now()) => !!know && know.d * 1000 <= now;
/** 今天要背的：到期的先（最久沒看的在前面），再加還沒學過的。fresh＝今天還能學幾個新的 */
export function queue(words, knowOf, now = Date.now(), fresh = 10) {
  const old = [], neu = []; for (const w of words) { const k = knowOf(w); if (!k) neu.push(w); else if (due(k, now)) old.push([k.d, w]); }
  return { due: old.sort((a, b) => a[0] - b[0]).map((x) => x[1]), fresh: neu.slice(0, Math.max(0, fresh)), rest: Math.max(0, neu.length - Math.max(0, fresh)) };
}
/** 今天已經學了幾個新的 */
export const bornToday = (words, knowOf, now = Date.now()) => { const day = Math.floor(dayStart(now, 0) / 864e5); return words.filter((w) => knowOf(w)?.b === day).length; };
/** 一組裡每個程度各幾個：[沒學過, 在學, 熟了, 記住了] */
export const spread = (words, knowOf) => { const n = [0, 0, 0, 0]; for (const w of words) n[level(knowOf(w))]++; return n; };

// ---------- 貼上、CSV ----------
/** 一行一行的 CSV／TSV（支援引號、引號裡換行） */
export function rows(text, sep) {
  const out = []; let row = [], cell = '', quoted = false; const src = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) { if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; continue; }
    if (c === '"' && !cell.trim()) { quoted = true; cell = ''; } else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); out.push(row); row = []; cell = ''; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); out.push(row); }
  return out.map((r) => r.map((x) => x.trim())).filter((r) => r.some(Boolean));
}
const SEPS = ['\t', ',', '，', ';', '|'], KANA = /^[\u3040-\u30ffー・\s]+$/, HEAD = /^(front|back|term|definition|word|meaning|reading|example|question|answer|正面|背面|單字|单字|生字|詞|词|意思|解釋|解释|中文|讀音|读音|發音|发音|假名|拼音|例句|例子)$/i;
/** 猜分隔的符號：每一行都切得出一樣多欄的那一個；沒有就看「單字 - 意思」「單字：意思」 */
function guess(text) {
  const lines = String(text || '').split(/\r\n?|\n/).filter((x) => x.trim()).slice(0, 60); let best = null;
  for (const s of SEPS) { const n = lines.map((l) => (rows(l, s)[0] || []).length), many = n.filter((x) => x > 1).length; if (many / (lines.length || 1) >= .6 && (!best || many > best[1])) best = [s, many]; }
  return best?.[0] || null;
}
/** 貼上的文字 → { rows: [[欄…]], cols: ['front','read','back','eg'…], sep, skipped }。猜錯可以自己改 cols 再 toCards */
export function parse(text) {
  let sep = guess(text), list = sep ? rows(text, sep) : String(text || '').split(/\r\n?|\n/).map((l) => l.trim()).filter(Boolean).map((l) => { const m = /^(.+?)\s*(?:\s[-–—=]\s|[：:=])\s*(.+)$/.exec(l); return m ? [m[1].trim(), m[2].trim()] : [l]; });
  const n = Math.min(6, list.reduce((a, r) => Math.max(a, r.length), 0)); let cols = null; const head = list[0] || [];
  if (n > 1 && head.filter((x) => HEAD.test(x)).length >= Math.min(2, head.length)) {
    const as = (x) => (/(front|term|word|question|正面|單字|单字|生字|詞|词)/i.test(x) ? 'front' : /(back|definition|meaning|answer|背面|意思|解釋|解释|中文)/i.test(x) ? 'back' : /(reading|讀音|读音|發音|发音|假名|拼音)/i.test(x) ? 'read' : /(example|例)/i.test(x) ? 'eg' : ''); cols = Array.from({ length: n }, (_, i) => as(head[i] || '')); if (cols.includes('front') && cols.includes('back')) list = list.slice(1); else cols = null;
  }
  if (!cols) {
    const read = n > 2 && [1, 2].find((c) => { const v = list.map((r) => r[c]).filter(Boolean); return v.length && v.filter((x) => KANA.test(x) || /^[/[].*[\]/]$/.test(x)).length / v.length > .6; });
    cols = Array.from({ length: n }, (_, i) => (i === 0 ? 'front' : i === read ? 'read' : '')); const rest = cols.map((c, i) => (c ? -1 : i)).filter((i) => i > 0); if (rest.length) cols[rest[0]] = 'back'; if (rest.length > 1) cols[rest[1]] = 'eg';
  }
  return { rows: list, cols, sep };
}
/** 照欄位的安排變成單字；沒有正面或背面的跳過，正面一樣的只留一個。have：已經有的正面（Set） */
export function toCards({ rows: list, cols }, have = new Set()) {
  const out = [], seen = new Set(have); let skipped = 0, twice = 0; const at = (r, k) => (r[cols.indexOf(k)] || '').trim();
  for (const r of list) { const front = at(r, 'front').slice(0, 120), back = at(r, 'back').slice(0, 900); if (!front || !back) { skipped++; continue; } if (seen.has(front)) { twice++; continue; } seen.add(front); out.push({ front, back, read: at(r, 'read').slice(0, 120), eg: at(r, 'eg').slice(0, 300) }); }
  return { cards: out, skipped, twice };
}
const cell = (x) => (/[",\n]/.test(x) ? '"' + String(x).replace(/"/g, '""') + '"' : String(x || ''));
export const toCSV = (cards) => '\uFEFF' + ['正面,讀音,背面,例句', ...cards.map((c) => [c.front, c.read, c.back, c.eg].map(cell).join(','))].join('\r\n');

// ---------- 從單字出題 ----------
export const shuffle = (list, rand = Math.random) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** cards：[{ front, back, read }] → 選擇題（四選一，錯的選項從同一組裡挑）。mode：'back' 看正面選意思、'front' 看意思選正面、'fill' 看意思寫正面 */
export function ask(cards, n = 10, mode = 'back', rand = Math.random) {
  const usable = cards.filter((c) => c.front && c.back), out = [];
  for (const c of shuffle(usable, rand).slice(0, n)) {
    const id = 'c' + (out.length + 1).toString(36) + Math.floor(rand() * 1e9).toString(36), w = [c.front, c.read, c.back].filter(Boolean).join('　').slice(0, 800);
    if (mode === 'fill') { out.push({ id, t: 'fill', q: c.back.slice(0, 500), a: [c.front, c.read].filter(Boolean).map((x) => x.slice(0, 80)), w }); continue; }
    const face = (x) => (mode === 'back' ? x.back : x.front).slice(0, 200), right = face(c), wrong = [...new Set(shuffle(usable, rand).map(face))].filter((x) => x !== right).slice(0, 3); if (!wrong.length) continue;
    const o = shuffle([right, ...wrong], rand); out.push({ id, t: 'pick', q: (mode === 'back' ? c.front : c.back).slice(0, 500), o, a: [o.indexOf(right)], w });
  }
  return out;
}
