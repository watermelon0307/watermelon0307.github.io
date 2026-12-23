// 看懂一份資料：每一欄的種類、缺多少、怎麼分布、有沒有怪的值；再列出可以順手整理的地方。
import { halfWidth } from '../../../calc/values.mjs';
import { detect, isBlankWord, toNum, toDay, memo, TYPES } from './frame.mjs';
import { isCode } from '../../../calc/records.mjs';

export const quantile = (sorted, q) => { if (!sorted.length) return null; const p = (sorted.length - 1) * q, i = Math.floor(p); return sorted[i] + ((sorted[i + 1] ?? sorted[i]) - sorted[i]) * (p - i); };
export const tidy = (n) => (Number.isFinite(n) ? Number(n.toPrecision(12)) : n);
/** 離群：離中間那一半非常遠的值（四分位距的 3 倍；1.5 倍在花費這種資料會抓到一堆正常的）。中間那一半都一樣時不判斷 */
export function fences(sorted) { const q1 = quantile(sorted, 0.25), q3 = quantile(sorted, 0.75), d = q3 - q1; return sorted.length >= 8 && d > 0 ? { low: tidy(q1 - 3 * d), high: tidy(q3 + 3 * d) } : null; }

const NICE = [1, 2, 2.5, 5, 10];
function bins(sorted, want = 18) {
  const lo = sorted[0], hi = sorted.at(-1); if (lo === hi) return [{ from: lo, to: hi, n: sorted.length }]; const whole = sorted.every(Number.isInteger), raw = (hi - lo) / Math.min(want, Math.max(4, Math.ceil(Math.sqrt(sorted.length)) + 1)), pow = 10 ** Math.floor(Math.log10(raw)); let w = NICE.find((k) => k * pow >= raw) * pow; if (whole && w < 1) w = 1;
  const start = Math.floor(lo / w) * w, out = Array.from({ length: Math.floor((hi - start) / w) + 1 }, (_, i) => ({ from: tidy(start + i * w), to: tidy(start + (i + 1) * w), n: 0 })); for (const x of sorted) out[Math.min(out.length - 1, Math.floor((x - start) / w + 1e-9))].n++; return out;
}
function numberFacts(v) {
  const a = Float64Array.from(v.filter((x) => x !== null)).sort(); if (!a.length) return {}; let sum = 0, zero = 0, neg = 0; for (const x of a) { sum += x; if (x === 0) zero++; else if (x < 0) neg++; } const mean = sum / a.length; let sq = 0; for (const x of a) sq += (x - mean) ** 2;
  const f = fences(a), out = f && { ...f, n: 0, ex: [] }; if (out) { for (const x of a) if (x < f.low || x > f.high) { out.n++; if (out.ex.length < 3) out.ex.push(x); } if (a.at(-1) > f.high) out.ex = [...new Set([...a.slice(-3)].reverse().filter((x) => x > f.high))]; }
  return { min: a[0], max: a.at(-1), sum: tidy(sum), mean: tidy(mean), median: tidy(quantile(a, 0.5)), q1: tidy(quantile(a, 0.25)), q3: tidy(quantile(a, 0.75)), sd: tidy(Math.sqrt(sq / a.length)), zero, neg, out: out?.n ? out : null, hist: bins(Array.from(out?.n ? a.filter((x) => x >= f.low && x <= f.high) : a)) };       // 離群的不放進分布圖，不然其他的全擠成一條
}
/** 日期照長短挑刻度：兩個月內看每天，四年內看每月，再長看每年 */
function dateFacts(v) {
  let min = null, max = null; for (const x of v) if (x !== null) { if (min === null || x < min) min = x; if (max === null || x > max) max = x; } if (min === null) return {}; const days = (Date.parse(max.slice(0, 10)) - Date.parse(min.slice(0, 10))) / 864e5, by = days <= 62 ? 'day' : days <= 1500 ? 'month' : 'year', cut = { day: 10, month: 7, year: 4 }[by], count = new Map(); for (const x of v) if (x !== null) { const k = x.slice(0, cut); count.set(k, (count.get(k) || 0) + 1); }
  const hist = [], at = new Date(min.slice(0, 10) + 'T00:00:00Z'), end = max.slice(0, cut); if (by !== 'day') at.setUTCDate(1); if (by === 'year') at.setUTCMonth(0); for (let i = 0; i < 80; i++) { const k = at.toISOString().slice(0, cut); hist.push({ from: k, to: k, n: count.get(k) || 0 }); if (k >= end) break; if (by === 'day') at.setUTCDate(at.getUTCDate() + 1); else if (by === 'month') at.setUTCMonth(at.getUTCMonth() + 1); else at.setUTCFullYear(at.getUTCFullYear() + 1); } return { min, max, by, days, hist };
}
/** 把寫法不同、意思一樣的字併成同一個鍵：大小寫、全半形、空格、標點、臺／台 */
export const sameKey = (s) => halfWidth(s).toLowerCase().replace(/臺/g, '台').replace(/[\s\-_.,·、，。'"“”()（）［\][/]/g, '');
export function variants(count) { const g = new Map(); for (const [s, n] of count) { const k = sameKey(s); if (!k) continue; if (!g.has(k)) g.set(k, []); g.get(k).push([s, n]); } return [...g.values()].filter((l) => l.length > 1).map((l) => l.sort((a, b) => b[1] - a[1])); }

/** 大部分讀得懂、只有幾格不是：{ type, bad:[例子], badN } */
function mostly(v) {
  const day = memo(toDay), year = memo((s) => toDay(s, { year: 2026 })); let n = 0, num = 0, dt = 0, md = 0, code = false; const badNum = new Map(), badDay = new Map(), add = (m, s) => m.set(s, (m.get(s) || 0) + 1);
  for (const s of v) { if (s === null || isBlankWord(s)) continue; n++; if (isCode(s)) code = true; if (toNum(s) !== null) num++; else add(badNum, s); if (day(s) !== null) dt++; else if (year(s) !== null) md++; else add(badDay, s); if (n === 400 && num < 200 && dt + md < 200) return null; }
  if (n < 3) return null; const give = (type, bad, more) => ({ type, badN: [...bad.values()].reduce((a, b) => a + b, 0), bad: [...bad.keys()].slice(0, 3), ...more });
  if (num >= n * 0.8 && !code) return give('number', badNum); if (dt + md >= n * 0.8) return give('date', badDay, md > dt ? { noYear: true } : {});
  return null;
}
/** 每格都用同一個符號切成一樣多段，可以拆欄 */
function splits(v) { for (const by of ['/', '｜', '|', ';', '；', '-', '，', ',', ' ']) { let k = 0, n = 0, ok = true; for (const s of v) { if (s === null) continue; const p = s.split(by).length; if (p < 2 || p > 4 || (k && p !== k) || s.length > 60) { ok = false; break; } k = p; if (++n > 3000) break; } if (ok && n > 3) return { by, k }; } return null; }

export function columnFacts(c, n) {
  const count = new Map(); let miss = 0, spaces = 0, wide = false; for (const x of c.v) { if (x === null) { miss++; continue; } if (count.size < 60000 || count.has(x)) count.set(x, (count.get(x) || 0) + 1); if (c.type === 'text' && (x !== x.trim() || /[ \u3000]{2}/.test(x))) spaces++; }
  const have = n - miss, top = [...count].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([v, k]) => ({ v, n: k })), base = { name: c.name, type: c.type, fmt: c.fmt, miss, have, distinct: count.size, top, unique: have > 1 && count.size === have };
  if (c.type === 'number') return { ...base, ...numberFacts(c.v) }; if (c.type === 'date') return { ...base, ...dateFacts(c.v) }; if (c.type === 'bool') return base;
  const blanks = [...count.keys()].filter(isBlankWord), neat = new Map(); for (const [s, k] of count) { const t = s.trim(); if (t) neat.set(t, (neat.get(t) || 0) + k); } const group = count.size <= Math.max(20, have * 0.5) && count.size <= 3000, same = group ? variants(neat) : [];                                                                      // 只差前後空白的算「多的空白」，不算兩種寫法
  wide = group;
  return { ...base, spaces, blanks, category: count.size > 1 && count.size <= 300 && count.size <= have * (have < 40 ? 0.7 : 0.4), same: same.map((l) => l.slice(0, 6)), mostly: mostly(c.v), split: base.unique || !wide ? splits(c.v) : null };
}
/** 完全一樣的列有幾組多出來的 */
export function duplicates(f, names) { const cols = names?.length ? f.cols.filter((c) => names.includes(c.name)) : f.cols, seen = new Set(), extra = []; for (let i = 0; i < f.n; i++) { let k = ''; for (const c of cols) k += '\u0001' + (c.v[i] === null ? '' : c.v[i]); if (seen.has(k)) extra.push(i); else seen.add(k); } return extra; }

export function profile(f) { const cols = f.cols.map((c) => columnFacts(c, f.n)), dup = f.n > 1 ? duplicates(f).length : 0; return { n: f.n, dup, cols, miss: cols.reduce((a, c) => a + c.miss, 0), tips: tips(f, cols, dup) }; }
/** 可以整理的地方。safe 的可以一次全部套用；其餘要人看過再決定。 */
function tips(f, cols, dup) {
  const { n } = f, out = [], q = (l) => l.map((x) => `「${x}」`).join(''), add = (t) => out.push({ id: `${t.step.op}:${t.col || ''}`, ...t });
  if (dup) add({ text: `有 ${dup} 列和別列完全一樣`, fix: '刪掉重複的', safe: true, step: { op: 'dedupe', cols: [], keep: 'first' } });
  const space = cols.filter((c) => c.spaces), blanks = [...new Set(cols.flatMap((c) => c.blanks || []))];
  if (space.length) add({ text: `${space.length > 1 ? `${space.length} 欄` : `「${space[0].name}」`}有 ${space.reduce((a, c) => a + c.spaces, 0)} 格前後多了空白`, fix: '去掉空白', safe: true, step: { op: 'trim', cols: [] } });
  if (blanks.length) add({ text: `${q(blanks.slice(0, 3))}看起來是沒有填的意思`, fix: '當成空白', safe: true, step: { op: 'blank', words: blanks } });
  for (const c of cols) {
    if (!c.have) { add({ col: c.name, text: `「${c.name}」整欄都是空的`, fix: '刪掉這欄', safe: true, step: { op: 'drop', cols: [c.name] } }); continue; }
    if (c.mostly) add({ col: c.name, text: `「${c.name}」是${TYPES[c.mostly.type]}${c.mostly.noYear ? '，但沒有寫年份' : c.mostly.badN ? `，只有 ${c.mostly.badN} 格看不懂：${q(c.mostly.bad)}` : ''}`, fix: `改成${TYPES[c.mostly.type]}`, safe: !c.mostly.badN && !c.mostly.noYear, step: { op: 'type', col: c.name, to: c.mostly.type, ...(c.mostly.noYear ? { year: new Date().getFullYear() } : {}) }, ask: !!c.mostly.noYear });
    if (c.same?.length) add({ col: c.name, text: `「${c.name}」同一個東西有好幾種寫法：${q(c.same[0].map((x) => x[0]).slice(0, 3))}${c.same.length > 1 ? `等 ${c.same.length} 組` : ''}`, fix: '統一寫法', safe: true, step: { op: 'unify', col: c.name, map: Object.fromEntries(c.same.flatMap((l) => l.slice(1).map((x) => [x[0], l[0][0].trim()]))) } });
    if (c.split && !c.mostly) add({ col: c.name, text: `「${c.name}」每格都用「${c.split.by === ' ' ? '空格' : c.split.by}」分成 ${c.split.k} 段`, fix: '拆成幾欄', ask: true, step: { op: 'split', col: c.name, by: c.split.by, parts: c.split.k } });
    if (c.miss && c.miss < n * 0.6 && (c.type !== 'text' || c.category)) add({ col: c.name, text: `「${c.name}」有 ${c.miss} 格空白`, fix: '補上', ask: true, step: { op: 'fill', col: c.name, how: c.type === 'number' ? 'median' : c.category || c.type === 'bool' ? 'mode' : 'value' } });
    if (c.out) add({ col: c.name, text: `「${c.name}」有 ${c.out.n} 個特別${c.out.ex[0] > c.out.high ? '大' : '小'}的數字`, fix: '看一下', ask: true, look: true, step: { op: 'outlier', col: c.name, how: 'drop' } });
  }
  return out;
}
export { detect };
