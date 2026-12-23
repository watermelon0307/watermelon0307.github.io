// 每一種整理步驟：怎麼做、怎麼用一句話說、要填哪些欄位。步驟是一段 JSON，畫面、規則和模型都產生同一種東西，只在本機執行。
//   run(f, step, ctx) → { f, note?, warn? }；用到的欄位不見了就丟 Lost，那一步會跳過，不影響後面。
import { colOf, take, withCols, putCol, freeName, castAll, detect, numFormat, textOf, toNum, toDay, show, memo, TYPES } from './frame.mjs';
import { duplicates, fences, quantile, tidy, sameKey } from './profile.mjs';
import { compile, evaluate } from '../../../calc/formula.mjs';
import { fromPlain, toPlain, halfWidth, isError } from '../../../calc/values.mjs';

export class Lost extends Error {}
const need = (f, name) => { const c = colOf(f, name); if (!c) throw new Lost(name ? `找不到「${name}」這一欄` : '還沒選欄位'); return c; };
const some = (f, names) => (names?.length ? names.filter((n) => colOf(f, n)) : f.cols.map((c) => c.name));
const count = (v, fn) => { let n = 0; for (const x of v) if (fn(x)) n++; return n; };
const q = (s) => `「${s}」`, list = (a, max = 3) => (a.length > max ? `${a.slice(0, max).map(q).join('')}等 ${a.length} 欄` : a.map(q).join('')), where = (a) => (a?.length ? list(a) : '全部的欄');
const keep = (f, fn) => { const idx = []; for (let i = 0; i < f.n; i++) if (fn(i)) idx.push(i); return idx.length === f.n ? f : take(f, idx); };
const gone = (a, b) => (a.n === b.n ? '沒有要刪的列' : `刪掉 ${(a.n - b.n).toLocaleString()} 列`);

// ---------- 篩選 ----------
export const TESTS = {
  is: '是', not: '不是', has: '包含', nothas: '不包含', '>': '大於', '>=': '大於或等於', '<': '小於', '<=': '小於或等於', between: '介於', empty: '是空白', filled: '有填'
};
/** 日期可以只給年或月：'2026-12' 會抓到整個十二月 */
export function tester(c, { is: op = 'is', value, to } = {}) {
  if (op === 'empty') return (x) => x === null; if (op === 'filled') return (x) => x !== null;
  const num = c.type === 'number', day = c.type === 'date', fix = (v) => (num ? toNum(String(v ?? '')) : day ? (/^\d{4}(-\d{2})?$/.test(String(v)) ? String(v) : toDay(String(v ?? '')) || String(v ?? '')) : c.type === 'bool' ? /^(true|是|有|yes|1)$/i.test(String(v)) : halfWidth(String(v ?? '')).toLowerCase());
  const a = Array.isArray(value) ? value.map(fix) : fix(value), b = fix(to), low = c.type === 'text' ? (x) => halfWidth(x).toLowerCase() : (x) => x, same = (x, y) => (day ? x.startsWith(y) : low(x) === y), any = (x) => (Array.isArray(a) ? a.some((y) => same(x, y)) : same(x, a)), cut = (x, y) => (day ? x.slice(0, String(y).length) : x);
  const run = { is: any, not: (x) => !any(x), has: (x) => String(low(textOf(x))).includes(String(a)), nothas: (x) => !String(low(textOf(x))).includes(String(a)), '>': (x) => cut(x, a) > a, '>=': (x) => cut(x, a) >= a, '<': (x) => cut(x, a) < a, '<=': (x) => cut(x, a) <= a, between: (x) => cut(x, a) >= a && cut(x, b) <= b }[op];
  return run ? (x) => (x === null ? op === 'not' || op === 'nothas' : run(x)) : () => true;
}
const sayTest = (w) => `${q(w.col)}${TESTS[w.is] || '是'}${['empty', 'filled'].includes(w.is) ? '' : w.is === 'between' ? ` ${w.value} 到 ${w.to}` : ` ${Array.isArray(w.value) ? w.value.join('、') : w.value}`}`;

// ---------- 分組 ----------
export const FNS = { sum: '總和', avg: '平均', count: '筆數', distinct: '有幾種', max: '最大', min: '最小', median: '中位數' };
export const PARTS = { day: '每天', week: '每週', month: '每月', quarter: '每季', year: '每年', weekday: '星期幾', hour: '幾點' };
const WEEK = '一二三四五六日';
export function partOf(s, by) {
  if (s === null) return null; if (by === 'month') return s.slice(0, 7); if (by === 'year') return s.slice(0, 4); if (by === 'day' || !by) return s.slice(0, 10); if (by === 'quarter') return `${s.slice(0, 4)}-Q${Math.ceil(+s.slice(5, 7) / 3)}`; if (by === 'hour') return s.length > 10 ? s.slice(11, 13) + ' 點' : null;
  const d = new Date(s.slice(0, 10) + 'T00:00:00Z'), w = (d.getUTCDay() + 6) % 7; if (by === 'weekday') return `${w + 1} 週${WEEK[w]}`; d.setUTCDate(d.getUTCDate() - w); return d.toISOString().slice(0, 10);
}
export function fold(fn, v) {
  if (fn === 'count') return v.length; const a = v.filter((x) => x !== null); if (fn === 'distinct') return new Set(a).size; const n = a.map((x) => (typeof x === 'number' ? x : typeof x === 'boolean' ? +x : null)).filter((x) => x !== null);
  if (fn === 'max' || fn === 'min') { if (!a.length) return null; let m = a[0]; for (const x of a) if (fn === 'max' ? x > m : x < m) m = x; return m; } if (!n.length) return null;
  const sum = n.reduce((x, y) => x + y, 0); return fn === 'sum' ? tidy(sum) : fn === 'avg' ? tidy(sum / n.length) : tidy(quantile(Float64Array.from(n).sort(), 0.5));
}
const valueName = (w) => w.name || (w.fn === 'count' ? '筆數' : `${w.col}（${FNS[w.fn]}）`);
function group(f, { by = [], values = [] }) {
  const keys = by.map((b) => { const c = need(f, b.col), part = c.type === 'date' ? b.by || 'month' : null; return { c, name: part && part !== 'day' ? `${b.col}（${PARTS[part].replace('每', '')}）` : b.col, v: part ? c.v.map(memo((s) => partOf(s, part))) : c.v, type: part === 'day' ? 'date' : part ? 'text' : c.type }; }), vals = (values.length ? values : [{ fn: 'count' }]).map((w) => ({ ...w, c: w.fn === 'count' && !w.col ? null : need(f, w.col) }));
  const groups = new Map(); for (let i = 0; i < f.n; i++) { let k = ''; for (const x of keys) k += '\u0001' + x.v[i]; const g = groups.get(k); if (g) g.push(i); else groups.set(k, [i]); }
  const rows = [...groups.values()], cols = keys.map((k) => ({ name: k.name, type: k.type, v: rows.map((r) => k.v[r[0]]), ...(k.c.fmt ? { fmt: k.c.fmt } : {}) })), out = { n: rows.length, cols };
  for (const w of vals) out.cols.push({ name: freeName(out, valueName(w)), type: ['max', 'min'].includes(w.fn) ? w.c.type : 'number', ...(w.c?.fmt && !['count', 'distinct'].includes(w.fn) ? { fmt: w.c.fmt } : {}), v: rows.map((r) => (w.c ? fold(w.fn, r.map((i) => w.c.v[i])) : r.length)) });
  return keys.length ? order(out, keys.map((k, i) => ({ col: cols[i].name }))) : out;
}
function order(f, by) {
  const cs = by.map((b) => ({ v: need(f, b.col).v, s: b.desc ? -1 : 1, text: colOf(f, b.col).type === 'text' })), zh = new Intl.Collator('zh-Hant-TW', { numeric: true }).compare, idx = Array.from({ length: f.n }, (_, i) => i);
  idx.sort((a, b) => { for (const c of cs) { const x = c.v[a], y = c.v[b]; if (x === y) continue; if (x === null) return 1; if (y === null) return -1; const d = c.text ? zh(x, y) : x < y ? -1 : 1; if (d) return d * c.s; } return a - b; }); return take(f, idx);
}

// ---------- 合併兩份 ----------
export const keyText = (v) => (v === null ? '' : typeof v === 'string' ? sameKey(v) : String(v));
function join(f, s, ctx) {
  const other = ctx.parts?.get(s.part); if (!other) throw new Lost('找不到第二份資料');
  if (s.how === 'stack') { const cols = [...f.cols.map((c) => c.name), ...other.cols.filter((c) => !colOf(f, c.name)).map((c) => c.name)]; return { f: { n: f.n + other.n, cols: cols.map((name) => { const a = colOf(f, name), b = colOf(other, name), type = a && b && a.type !== b.type ? 'text' : (a || b).type, cast = (c, n) => (!c ? new Array(n).fill(null) : c.type === type ? c.v : c.v.map(textOf)); return { ...(a || b), name, type, v: [...cast(a, f.n), ...cast(b, other.n)] }; }) }, note: `接上 ${other.n.toLocaleString()} 列` }; }
  const left = need(f, s.left), right = need(other, s.right), at = new Map(), pairs = []; right.v.forEach((v, i) => { const k = keyText(v); if (!k) return; if (at.has(k)) at.get(k).push(i); else at.set(k, [i]); });
  let miss = 0; for (let i = 0; i < f.n; i++) { const hit = at.get(keyText(left.v[i])); if (hit) for (const j of hit) pairs.push([i, j]); else { miss++; if (s.how !== 'inner') pairs.push([i, -1]); } if (pairs.length > 1e6) throw new Error('對出來超過一百萬列。對照用的欄位重複太多，換一欄試試。'); }
  const out = { n: pairs.length, cols: f.cols.map((c) => ({ ...c, v: pairs.map((p) => c.v[p[0]]) })) }; for (const c of other.cols) if (c !== right) out.cols.push({ ...c, name: freeName(out, c.name), v: pairs.map((p) => (p[1] < 0 ? null : c.v[p[1]])) });
  return { f: out, note: `對上 ${(f.n - miss).toLocaleString()} 列${miss ? `，${miss.toLocaleString()} 列對不到` : ''}`, warn: f.n - miss === 0 ? '一列都沒有對上，看看選的欄位對不對' : out.n > f.n ? `有重複的對照，變成 ${out.n.toLocaleString()} 列` : '' };
}

// ---------- 步驟 ----------
const HOWS = { value: '填這個', zero: '填 0', mean: '平均', median: '中位數', mode: '最常見的', prev: '上一列的', next: '下一列的' };
const DATE_LOOKS = { date: '只留日期', month: '年月', year: '年', quarter: '季', weekday: '星期幾', slash: '2026/12/24', zh: '2026年12月24日', roc: '民國115年12月24日' };
const ymd = (s) => [+s.slice(0, 4), +s.slice(5, 7), +s.slice(8, 10)];
const dateLook = { date: (s) => s.slice(0, 10), slash: (s) => ymd(s).join('/'), zh: (s) => { const [y, m, d] = ymd(s); return `${y}年${m}月${d}日`; }, roc: (s) => { const [y, m, d] = ymd(s); return `民國${y - 1911}年${m}月${d}日`; } };
const clean = (s) => halfWidth(s).trim().replace(/[ \u3000\t]+/g, ' ');

export const STEPS = {
  trim: { title: '去掉多的空白', icon: 'eraser', group: '內容', say: (s) => `${where(s.cols)}去掉前後空白`, form: [{ key: 'cols', type: 'cols', label: '哪幾欄', all: true, only: 'text' }],
    run: (f, s) => { const names = some(f, s.cols); let n = 0; const cols = f.cols.map((c) => { if (c.type !== 'text' || !names.includes(c.name)) return c; const v = c.v.map((x) => { if (x === null) return x; const y = clean(x); if (y !== x) n++; return y || null; }); return { ...c, v }; }); return { f: withCols(f, cols), note: `改了 ${n.toLocaleString()} 格` }; } },
  blank: { title: '把代號當成空白', icon: 'square-dashed', group: '內容', say: (s) => `${(s.words || []).slice(0, 3).map(q).join('')}當成空白`, form: [{ key: 'words', type: 'words', label: '哪些字算是沒填' }],
    run: (f, s) => { const w = new Set((s.words || []).map((x) => x.trim().toLowerCase())); let n = 0; return { f: withCols(f, f.cols.map((c) => (c.type !== 'text' ? c : { ...c, v: c.v.map((x) => (x !== null && w.has(x.trim().toLowerCase()) ? (n++, null) : x)) }))), note: `清掉 ${n.toLocaleString()} 格` }; } },
  unify: { title: '統一寫法', icon: 'spell-check-2', group: '內容', say: (s) => { const e = Object.entries(s.map || {}); return `${q(s.col)}${e.length === 1 ? `的${q(e[0][0])}改成${q(e[0][1])}` : `統一 ${e.length} 種寫法`}`; }, form: [{ key: 'col', type: 'col', label: '哪一欄', only: 'text' }, { key: 'map', type: 'map', label: '寫法' }],
    run: (f, s) => { const c = need(f, s.col), m = new Map(Object.entries(s.map || {})); let n = 0; return { f: putCol(f, { ...c, v: c.v.map((x) => { const k = m.has(x) ? x : typeof x === 'string' && m.has(x.trim()) ? x.trim() : null; return k === null ? x : (n++, m.get(k) || null); }) }), note: `改了 ${n.toLocaleString()} 格` }; } },
  replace: { title: '取代文字', icon: 'replace', group: '內容', say: (s) => `${where(s.cols)}的${q(s.find || '')}換成${s.to ? q(s.to) : '空的'}`, form: [{ key: 'cols', type: 'cols', label: '哪幾欄', all: true, only: 'text' }, { key: 'find', type: 'text', label: '找', must: true }, { key: 'to', type: 'text', label: '換成', placeholder: '留空就是刪掉' }],
    run: (f, s) => { const names = some(f, s.cols); let n = 0; if (!s.find) return { f }; return { f: withCols(f, f.cols.map((c) => (c.type !== 'text' || !names.includes(c.name) ? c : { ...c, v: c.v.map((x) => (x?.includes(s.find) ? (n++, x.split(s.find).join(s.to || '') || null) : x)) }))), note: `改了 ${n.toLocaleString()} 格` }; } },
  type: { title: '改種類', icon: 'arrow-left-right', group: '欄位', say: (s) => `${q(s.col)}改成${TYPES[s.to] || ''}`, form: [{ key: 'col', type: 'col', label: '哪一欄' }, { key: 'to', type: 'pick', label: '改成', options: Object.entries(TYPES) }, { key: 'order', type: 'pick', label: '03/04/2026 是', options: [['dmy', '4 月 3 日'], ['mdy', '3 月 4 日']], when: (s) => s.to === 'date', optional: true }, { key: 'year', type: 'number', label: '沒寫年份的當作哪一年', when: (s) => s.to === 'date', optional: true }],
    run: (f, s) => { const c = need(f, s.col), v = castAll(c.type === 'text' ? c.v : c.v.map(textOf), s.to, s), lost = new Set(); let n = 0; v.forEach((x, i) => { if (x === null && c.v[i] !== null) { n++; if (lost.size < 3) lost.add(textOf(c.v[i])); } }); const fmt = s.to === 'number' ? numFormat(c.v) : undefined; return { f: putCol(f, { name: c.name, type: s.to, v, ...(fmt ? { fmt } : {}) }), note: n ? '' : '全部都看得懂', warn: n ? `${n.toLocaleString()} 格看不懂，變成空白：${[...lost].map(q).join('')}` : '' }; } },
  date: { title: '日期格式', icon: 'calendar', group: '欄位', say: (s) => `${q(s.col)}${s.name ? `取出${q(s.name)}` : ''}寫成「${DATE_LOOKS[s.as] || ''}」`, form: [{ key: 'col', type: 'col', label: '哪一欄', only: 'date' }, { key: 'as', type: 'pick', label: '寫成', options: Object.entries(DATE_LOOKS) }, { key: 'name', type: 'text', label: '放到新的一欄', placeholder: '留空就直接改原本的', optional: true }],
    run: (f, s) => { const c = need(f, s.col); if (c.type !== 'date') return { f, warn: `「${s.col}」還不是日期，先改種類` }; const fn = memo(dateLook[s.as] || ((x) => partOf(x, s.as))), out = { name: s.name ? freeName(f, s.name) : c.name, type: s.as === 'date' ? 'date' : 'text', v: c.v.map(fn) }; return { f: putCol(f, out, c.name), note: '' }; } },
  split: { title: '拆成幾欄', icon: 'columns-2', group: '欄位', say: (s) => `${q(s.col)}用「${s.by === ' ' ? '空格' : s.by}」拆開`, form: [{ key: 'col', type: 'col', label: '哪一欄', only: 'text' }, { key: 'by', type: 'text', label: '用什麼隔開', placeholder: '例如 / 或空格', must: true, raw: true }, { key: 'names', type: 'words', label: '新的欄名', placeholder: '一行一個，可以留空', optional: true }, { key: 'keep', type: 'toggle', label: '留著原本那一欄' }],
    run: (f, s) => { const c = need(f, s.col); if (!s.by) return { f, warn: '還沒說要用什麼隔開' }; const names = (s.names || []).filter(Boolean), rows = c.v.map((x) => (x === null ? [] : textOf(x).split(s.by).map((t) => t.trim()))); let k = names.length || Math.min(12, rows.reduce((m, r) => Math.max(m, r.length), 1)); let out = f; if (k < 2 && !names.length) return { f, warn: '沒有一格有這個符號' }; let after = c.name; for (let i = 0; i < k; i++) { const v = rows.map((r) => (i === k - 1 ? r.slice(i).join(s.by) : r[i]) || null), name = freeName(out, names[i] || `${c.name} ${i + 1}`); out = putCol(out, auto(name, v), after); after = name; } return { f: s.keep ? out : withCols(out, out.cols.filter((x) => x.name !== c.name)), note: `變成 ${k} 欄` }; } },
  merge: { title: '合併幾欄', icon: 'merge', group: '欄位', say: (s) => `${list(s.cols || [])}合成${q(s.name || '')}`, form: [{ key: 'cols', type: 'cols', label: '哪幾欄' }, { key: 'with', type: 'text', label: '中間放', placeholder: '例如空格或 -', optional: true, raw: true }, { key: 'name', type: 'text', label: '新的欄名', must: true }, { key: 'keep', type: 'toggle', label: '留著原本的欄' }],
    run: (f, s) => { const cs = (s.cols || []).map((n) => need(f, n)); if (cs.length < 2) return { f, warn: '至少選兩欄' }; const v = Array.from({ length: f.n }, (_, i) => cs.map((c) => (c.v[i] === null ? '' : show(c.v[i], c))).filter(Boolean).join(s.with || '') || null), left = s.keep ? f : withCols(f, f.cols.filter((c) => !cs.slice(1).includes(c))), name = !s.keep && s.name === cs[0].name ? s.name : freeName(s.keep ? f : withCols(f, f.cols.filter((c) => !cs.includes(c))), s.name || '合併'); return { f: withCols(left, s.keep ? putCol(left, { name, type: 'text', v }, cs.at(-1).name).cols : left.cols.map((c) => (c === cs[0] ? { name, type: 'text', v } : c))), note: '' }; } },
  compute: { title: '用算式加一欄', icon: 'square-function', group: '欄位', say: (s) => `新的一欄${q(s.name || '')}＝${s.formula || ''}`, form: [{ key: 'name', type: 'text', label: '欄名', must: true }, { key: 'formula', type: 'formula', label: '算式', placeholder: '{單價} * {數量}', must: true }],
    run: (f, s, ctx) => { let p; try { p = compile(String(s.formula || '').replace(/^=/, ''), { mode: 'field' }); } catch (e) { return { f, warn: e.message || '算式看不懂' }; } const miss = [...(p.deps?.fields || [])].filter((n) => !colOf(f, n)); if (miss.length) throw new Lost(`找不到「${miss[0]}」這一欄`); const names = Object.fromEntries(f.cols.map((c) => [c.name, c])); let i = 0, bad = 0, why = ''; const read = (n) => { const c = names[n], x = c?.v[i] ?? null; return x !== null && c.type === 'date' ? fromPlain(x) : x; }, v = new Array(f.n); for (; i < f.n; i++) { try { const got = evaluate(p, { field: read, now: ctx.now }); if (isError(got)) throw got; const r = toPlain(got); v[i] = r === '' || r === undefined || (typeof r === 'number' && !Number.isFinite(r)) ? null : typeof r === 'object' && r !== null ? String(r) : r; } catch (e) { v[i] = null; bad++; why ||= e.message || String(e); } } const money = [...(p.deps?.fields || [])].map((n) => names[n].fmt).find((x) => x?.startsWith('money')); return { f: putCol(f, { ...auto(colOf(f, s.name) ? s.name : s.name || '新的一欄', v), ...(money && v.every((x) => x === null || typeof x === 'number') ? { fmt: money } : {}) }), note: `算出 ${v.reduce((a, x) => a + (x !== null), 0).toLocaleString()} 格`, warn: bad ? `${bad.toLocaleString()} 列算不出來：${why}` : '' }; } },
  rename: { title: '改欄名', icon: 'pencil', group: '欄位', say: (s) => `${q(s.col)}改叫${q(s.to || '')}`, form: [{ key: 'col', type: 'col', label: '哪一欄' }, { key: 'to', type: 'text', label: '新名字', must: true }],
    run: (f, s) => { const c = need(f, s.col); if (!s.to || s.to === s.col) return { f }; if (colOf(f, s.to)) return { f, warn: `已經有一欄叫「${s.to}」` }; return { f: withCols(f, f.cols.map((x) => (x === c ? { ...x, name: s.to } : x))) }; } },
  drop: { title: '刪掉欄', icon: 'trash-2', group: '欄位', say: (s) => `刪掉${list(s.cols || [])}`, form: [{ key: 'cols', type: 'cols', label: '哪幾欄' }], run: (f, s) => { const cs = (s.cols || []).map((n) => need(f, n)); return cs.length >= f.cols.length ? { f, warn: '至少要留一欄' } : { f: withCols(f, f.cols.filter((c) => !cs.includes(c))) }; } },
  dedupe: { title: '刪掉重複', icon: 'copy-minus', group: '列', say: (s) => (s.cols?.length ? `${list(s.cols)}一樣的，只留${s.keep === 'last' ? '最後' : '第'}一列` : '完全一樣的列只留一列'), form: [{ key: 'cols', type: 'cols', label: '哪幾欄一樣就算重複', all: true }, { key: 'keep', type: 'pick', label: '留下', options: [['first', '第一列'], ['last', '最後一列']] }],
    run: (f, s) => { for (const n of s.cols || []) need(f, n); const back = s.keep === 'last', g = back ? take(f, Array.from({ length: f.n }, (_, i) => f.n - 1 - i)) : f, bad = new Set(duplicates(g, s.cols).map((i) => (back ? f.n - 1 - i : i))), out = keep(f, (i) => !bad.has(i)); return { f: out, note: gone(f, out) }; } },
  fill: { title: '補空白', icon: 'paint-bucket', group: '列', say: (s) => `${q(s.col)}的空白${s.how === 'value' ? `填${q(s.value ?? '')}` : `用${(HOWS[s.how] || '').replace('填 ', '')}補`}`, form: [{ key: 'col', type: 'col', label: '哪一欄' }, { key: 'how', type: 'pick', label: '用什麼補', options: Object.entries(HOWS) }, { key: 'value', type: 'text', label: '填什麼', when: (s) => s.how === 'value', must: true }],
    run: (f, s) => { const c = need(f, s.col), have = c.v.filter((x) => x !== null), num = c.type === 'number', sorted = num ? Float64Array.from(have).sort() : null; let x = null; if (s.how === 'zero') x = num ? 0 : '0'; else if (s.how === 'value') { x = castAll([String(s.value ?? '')], c.type, s)[0]; if (x === null || x === '') return { f, warn: `「${s.value ?? ''}」不是${TYPES[c.type]}，填不進這一欄` }; } else if (s.how === 'mean' || s.how === 'median') { if (!num) return { f, warn: `「${s.col}」不是數字，沒有平均` }; x = fold(s.how === 'mean' ? 'avg' : 'median', have); if (have.every(Number.isInteger)) x = Math.round(x); else x = tidy(Math.round(x * 100) / 100); } else if (s.how === 'mode') { const m = new Map(); for (const y of have) m.set(y, (m.get(y) || 0) + 1); x = [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; }
      const v = c.v.slice(); let n = 0; if (s.how === 'prev') { for (let i = 1; i < v.length; i++) if (v[i] === null && v[i - 1] !== null) { v[i] = v[i - 1]; n++; } } else if (s.how === 'next') { for (let i = v.length - 2; i >= 0; i--) if (v[i] === null && v[i + 1] !== null) { v[i] = v[i + 1]; n++; } } else if (x !== null) for (let i = 0; i < v.length; i++) if (v[i] === null) { v[i] = x; n++; } return { f: putCol(f, { ...c, v }), note: `補了 ${n.toLocaleString()} 格${x !== null && s.how !== 'value' && s.how !== 'zero' ? `，填 ${show(x, c)}` : ''}` }; } },
  dropna: { title: '刪掉有空白的列', icon: 'list-x', group: '列', say: (s) => `${s.cols?.length ? list(s.cols) : ''}${s.cols?.length ? '空白的列刪掉' : '有空白的列刪掉'}`, form: [{ key: 'cols', type: 'cols', label: '哪幾欄空白就刪', all: true }], run: (f, s) => { const cs = some(f, s.cols).map((n) => colOf(f, n)), out = keep(f, (i) => cs.every((c) => c.v[i] !== null)); return { f: out, note: gone(f, out) }; } },
  filter: { title: '只留符合的列', icon: 'filter', group: '列', say: (s) => `只留${(s.where || []).map(sayTest).join(s.any ? '，或' : '，而且')}`, form: [{ key: 'where', type: 'where', label: '條件' }, { key: 'any', type: 'toggle', label: '符合其中一個就好', when: (s) => (s.where || []).length > 1 }],
    run: (f, s) => { const t = (s.where || []).map((w) => { const c = need(f, w.col); return [c.v, tester(c, w)]; }); if (!t.length) return { f }; const out = keep(f, s.any ? (i) => t.some(([v, ok]) => ok(v[i])) : (i) => t.every(([v, ok]) => ok(v[i]))); return { f: out, note: `留下 ${out.n.toLocaleString()} 列`, warn: out.n ? '' : '沒有一列符合' }; } },
  outlier: { title: '處理離群值', icon: 'chart-scatter', group: '列', say: (s) => `${q(s.col)}的離群值${{ drop: '整列刪掉', clip: '拉回範圍內', blank: '變成空白' }[s.how] || ''}`, form: [{ key: 'col', type: 'col', label: '哪一欄', only: 'number' }, { key: 'how', type: 'pick', label: '怎麼處理', options: [['drop', '整列刪掉'], ['clip', '拉回範圍內'], ['blank', '變成空白']] }],
    run: (f, s) => { const c = need(f, s.col), r = c.type === 'number' && fences(Float64Array.from(c.v.filter((x) => x !== null)).sort()); if (!r) return { f, note: '沒有離群的數字' }; const bad = (x) => x !== null && (x < r.low || x > r.high), n = count(c.v, bad), range = `${show(r.low, c)} 到 ${show(r.high, c)} 以外`; return { f: s.how === 'drop' ? keep(f, (i) => !bad(c.v[i])) : putCol(f, { ...c, v: c.v.map((x) => (bad(x) ? (s.how === 'clip' ? (x < r.low ? r.low : r.high) : null) : x)) }), note: `${n.toLocaleString()} 個（${range}）` }; } },
  sort: { title: '排序', icon: 'arrow-up-down', group: '列', say: (s) => `照${(s.by || []).map((b) => `${q(b.col)}${b.desc ? '由大到小' : '由小到大'}`).join('、')}排`, form: [{ key: 'by', type: 'by', label: '照哪一欄' }], run: (f, s) => ({ f: s.by?.length ? order(f, s.by) : f }) },
  limit: { title: '只留前幾列', icon: 'list-end', group: '列', say: (s) => `只留前 ${s.n} 列`, form: [{ key: 'n', type: 'number', label: '幾列', must: true }], run: (f, s) => ({ f: s.n > 0 && f.n > s.n ? take(f, Array.from({ length: Math.floor(s.n) }, (_, i) => i)) : f }) },
  group: { title: '分組統計', icon: 'sigma', group: '統計', say: (s) => `${s.by?.length ? `照${s.by.map((b) => q(b.col) + (b.by ? PARTS[b.by] || '' : '')).join('、')}分組，` : ''}算${(s.values?.length ? s.values : [{ fn: 'count' }]).map((w) => (w.fn === 'count' ? '筆數' : `${q(w.col)}的${FNS[w.fn]}`)).join('、')}`, form: [{ key: 'by', type: 'groups', label: '照什麼分' }, { key: 'values', type: 'values', label: '算什麼' }], run: (f, s) => { const out = group(f, s); return { f: out, note: `${out.n.toLocaleString()} 組` }; } },
  join: { title: '合併另一份', icon: 'combine', group: '統計', say: (s, ctx) => `${s.how === 'stack' ? '接上' : '對照'}${q(ctx?.partName?.(s.part) || '另一份')}${s.how === 'stack' ? '' : `，用${q(s.left || '')}`}`, form: [{ key: 'part', type: 'part', label: '哪一份' }, { key: 'how', type: 'pick', label: '怎麼合', options: [['left', '補上資料'], ['inner', '只留對得上的'], ['stack', '接在下面']] }, { key: 'left', type: 'col', label: '這份的', when: (s) => s.how !== 'stack' }, { key: 'right', type: 'othercol', label: '對到另一份的', when: (s) => s.how !== 'stack' }], run: join }
};
function auto(name, v) { const have = v.filter((x) => x !== null), type = have.length && have.every((x) => typeof x === 'number') ? 'number' : have.length && have.every((x) => typeof x === 'boolean') ? 'bool' : null; if (type) return { name, type, v }; const text = v.map(textOf), t = detect(text), fmt = t === 'number' ? numFormat(text) : undefined; return { name, type: t, v: castAll(text, t), ...(fmt ? { fmt } : {}) }; }

export const sayStep = (s, ctx) => { try { return STEPS[s.op]?.say(s, ctx) || s.op; } catch { return STEPS[s.op]?.title || s.op; } };
/** 一步一步做下去。壞掉的那一步跳過並說明原因，後面照做。cache：{ get(key), set(key, value) }，前面沒變就不用重算 */
export function runSteps(f, steps, ctx = {}, cache = null) {
  const report = []; let now = f, key = '';
  for (const s of steps) {
    if (s.off) { report.push({ id: s.id, off: true, n: now.n }); continue; } key += JSON.stringify({ ...s, id: 0 }); let r = cache?.get(key);
    if (!r) { try { const x = STEPS[s.op] ? STEPS[s.op].run(now, s, ctx) : { f: now, warn: '看不懂這一步' }; r = { f: x.f, note: x.note || '', warn: x.warn || '' }; } catch (e) { r = { f: now, note: '', warn: e.message || '這一步沒有做成功', bad: true }; if (!(e instanceof Lost)) console.warn(e); } cache?.set(key, r); }
    report.push({ id: s.id, note: r.note, warn: r.warn, bad: !!r.bad, n: r.f.n, cols: r.f.cols.length }); now = r.f;
  }
  return { f: now, report };
}

/** 檢查外面（模型、工具）給的步驟：不認得的操作、沒有的欄位、種類不對的值都擋下來，留下能做的 */
export function checkSteps(list, cols) {
  const names = new Set(cols.map((c) => c.name)), bad = [], ok = [], real = (n) => names.has(n) || (bad.push(`沒有「${n}」這一欄`), false), low = new Map(cols.map((c) => [c.name.toLowerCase(), c.name])), fix = (n) => (names.has(n) ? n : low.get(String(n ?? '').trim().toLowerCase()) ?? n);
  for (const raw of Array.isArray(list) ? list : []) {
    const def = STEPS[raw?.op]; if (!def || raw.op === 'join') { bad.push(`不會做「${raw?.op}」`); continue; } const s = { op: raw.op }; let fine = true;
    for (const k of def.form) { let v = raw[k.key]; if (v === undefined || v === null) continue; if (k.type === 'col') { v = fix(v); fine &&= real(v); } else if (k.type === 'cols') { v = [].concat(v).map(fix).filter(real); } else if (k.type === 'where') { v = [].concat(v).map((w) => ({ col: fix(w.col), is: TESTS[w.is] ? w.is : { '=': 'is', '==': 'is', '!=': 'not', contains: 'has' }[w.is] || 'is', value: w.value, ...(w.to !== undefined ? { to: w.to } : {}) })).filter((w) => real(w.col)); fine &&= v.length > 0; } else if (k.type === 'by') { v = [].concat(v).map((b) => (typeof b === 'string' ? { col: b } : { col: b.col, desc: !!b.desc })).map((b) => ({ ...b, col: fix(b.col) })); } else if (k.type === 'groups') { v = [].concat(v).map((b) => (typeof b === 'string' ? { col: fix(b) } : { col: fix(b.col), ...(PARTS[b.by] ? { by: b.by } : {}) })).filter((b) => real(b.col)); } else if (k.type === 'values') { v = [].concat(v).map((w) => ({ fn: FNS[w.fn] ? w.fn : { mean: 'avg', average: 'avg' }[w.fn] || 'sum', ...(w.col ? { col: fix(w.col) } : {}), ...(w.name ? { name: String(w.name) } : {}) })).filter((w) => (w.fn === 'count' && !w.col) || real(w.col)); } else if (k.type === 'number') v = Number(v); s[k.key] = v; }
    if (!fine) continue; ok.push(s);
    if (s.op === 'rename') { names.delete(s.col); names.add(s.to); } else if (s.name) names.add(s.name); if (s.op === 'group') { names.clear(); for (const b of s.by || []) { names.add(b.col); for (const p of Object.values(PARTS)) names.add(`${b.col}（${p.replace('每', '')}）`); } for (const w of s.values?.length ? s.values : [{ fn: 'count' }]) names.add(valueName(w)); }
  }
  return { steps: ok, bad: [...new Set(bad)] };
}
