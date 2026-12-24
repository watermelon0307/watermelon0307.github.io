// 節點共用的小工具：把值排成好讀的文字、找前一步的結果、可以撤銷的寫入、避免重複建立。
import { store } from '../../core/store.mjs';
import { db } from '../../core/db.mjs';
import { shortId } from '../../core/id.mjs';
import { today, addDays, dateOf, timeOf, hasTime, toDate, ymd, startOfWeek, startOfMonth, endOfMonth, addMonths, atISO, weekday, WEEK, nowISO } from '../../core/time.mjs';
import { parseDep } from '../model.mjs';
import { nodeType } from '../registry.mjs';
import { toText, itemText, lookup, ExprError } from '../expr.mjs';

// ---------- 錯誤 ----------
// code 給診斷頁分類，message 是白話原因，next 是下一步可以怎麼做
export function fail(message, code = 'input', more = {}) { return Object.assign(new Error(message), { code, ...more }); }
export const stopped = (signal) => { if (signal?.aborted) throw Object.assign(new Error('已停止'), { name: 'AbortError', code: 'abort' }); };

// ---------- 文字 ----------
export const clip = (s, n = 60) => { const t = [...String(s ?? '').trim()]; return t.length > n ? t.slice(0, n).join('') + '…' : t.join(''); };
/** 時間 → 毫秒，看不懂的是 0。時差與寫法不一定相同，比先後要用這個，不能直接比字 */
export const msOf = (iso) => Date.parse(iso) || 0;
export const oneLine = (s, n = 60) => clip(String(s ?? '').replace(/\s+/g, ' '), n);
export const bullets = (lines) => lines.filter(Boolean).map((l) => '- ' + l).join('\n');
export const joinParts = (parts, sep = '\n\n') => parts.filter((p) => p && String(p).trim()).join(sep);       // 條件不成立的 false、0 也要拿掉
export function sizeText(n) { if (!(n > 0)) return '0 B'; const u = ['B', 'KB', 'MB', 'GB', 'TB'], i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024))), v = n / 1024 ** i; return `${i && v < 10 ? v.toFixed(1).replace(/\.0$/, '') : Math.round(v)} ${u[i]}`; }
export const money = (n, cur = 'TWD') => `${cur === 'TWD' ? 'NT$' : cur + ' '}${Math.round(n * 100) / 100 === Math.round(n) ? Math.round(n).toLocaleString('en-US') : (Math.round(n * 100) / 100).toLocaleString('en-US')}`;
export { toText, itemText };
// 摘要行用：變數換成看得懂的短字，太長就收起來
export function show(v, empty = '') {
  if (v === undefined || v === null || v === '') return empty;
  if (typeof v !== 'string') return Array.isArray(v) ? clip(v.map((x) => (typeof x === 'object' ? itemText(x) : x)).join('、'), 24) : clip(toText(v), 24);
  const one = /^\s*\{\{\s*([^{}]+?)\s*\}\}\s*$/.exec(v); if (one) return '前面的結果';
  return clip(v.replace(/\{\{[^{}]*\}\}/g, '…').replace(/\s+/g, ' '), 24);
}
export const hasVar = (v) => typeof v === 'string' && v.includes('{{');
// Markdown → 給通知、語音用的純文字
export const plainText = (md) => String(md ?? '').replace(/```[a-z]*\n?([\s\S]*?)```/gi, '$1').replace(/^#{1,6}\s+/gm, '').replace(/^\s*[-*+]\s+\[( |x)\]\s+/gim, (_, x) => (x === ' ' ? '□ ' : '✓ ')).replace(/^(\s*)[-*+]\s+/gm, '$1・').replace(/^\s*>\s?/gm, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/(\*\*|__|~~|==)(.+?)\1/g, '$2').replace(/`([^`]+)`/g, '$1').replace(/^\s*(?:---|\*\*\*)\s*$/gm, '').replace(/\n{3,}/g, '\n\n').trim();

// ---------- 值 ----------
// 不管上一步給的是清單、整包輸出還是文字，都整理成清單
export function asList(v) {
  if (v === null || v === undefined || v === '') return [];
  if (Array.isArray(v)) return v;
  if (typeof v === 'string') { const s = v.trim(); if (/^[[{]/.test(s)) { try { return asList(JSON.parse(s)); } catch { /* 不是 JSON，照行切 */ } } return s.split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*・•]|\d+[.、)])\s*/, '').trim()).filter(Boolean); }
  if (typeof v === 'object') { const inner = Object.values(v).find(Array.isArray); return inner && !v.id && !v.title ? inner : [v]; }
  return [v];
}
// 'title'、'project.name'、'item.title'、'{{item.title}}' 都接受：回傳取值的函式
export function getter(path) {
  let p = String(path ?? '').trim(); const m = /^\{\{\s*([\s\S]*?)\s*\}\}$/.exec(p); if (m) p = m[1]; p = p.replace(/^item(?=[.[]|$)\.?/, ''); if (!p) return (x) => x;
  return (x) => { if (x === null || typeof x !== 'object') return undefined; if (Object.prototype.hasOwnProperty.call(x, p)) return x[p]; const v = lookup({ item: x }, /^[[]/.test(p) ? 'item' + p : ['item', ...p.split('.').map((s) => (/^\d+$/.test(s) ? +s : s))]); return v; };
}
export const num = (v) => { if (typeof v === 'number') return v; const n = Number(String(v ?? '').replace(/[^\d.eE+-]/g, '')); return String(v ?? '').trim() && Number.isFinite(n) ? n : null; };
export const clampNum = (v, def, min, max) => { const n = num(v); return Math.min(max, Math.max(min, n === null ? def : n)); };
export const uniq = (l) => [...new Set(l)];

// ---------- 時間 ----------
export const RANGES = [{ v: 'today', label: '今天' }, { v: 'tomorrow', label: '明天' }, { v: 'week', label: '這週' }, { v: 'next7', label: '接下來 7 天' }, { v: 'month', label: '這個月' }, { v: 'custom', label: '自己選日期' }];
export const rangeName = (p) => (p.range === 'custom' ? `${show(p.from, '？')} 到 ${show(p.to, '？')}` : RANGES.find((r) => r.v === (p.range || 'today'))?.label || '今天');
// 往前看的統計用
export const PAST = [{ v: 'today', label: '今天' }, { v: 'yesterday', label: '昨天' }, { v: 'week', label: '這週' }, { v: 'last7', label: '過去 7 天' }, { v: 'month', label: '這個月' }, { v: 'lastMonth', label: '上個月' }, { v: 'year', label: '今年' }];
export function daySpan(range = 'today', { from, to } = {}) {
  const t = today(), week = startOfWeek(t);
  switch (range) {
    case 'tomorrow': return [addDays(t, 1), addDays(t, 1)];
    case 'yesterday': return [addDays(t, -1), addDays(t, -1)];
    case 'week': return [week, addDays(week, 6)];
    case 'next7': return [t, addDays(t, 6)];
    case 'last7': return [addDays(t, -6), t];
    case 'month': return [startOfMonth(t), endOfMonth(t)];
    case 'lastMonth': { const m = addMonths(startOfMonth(t), -1); return [m, endOfMonth(m)]; }
    case 'year': return [t.slice(0, 5) + '01-01', t.slice(0, 5) + '12-31'];
    case 'custom': { const a = whenOf(from)?.date, b = whenOf(to)?.date || a; if (!a) throw fail('還沒選日期，請選開始和結束的日期。'); return a <= b ? [a, b] : [b, a]; }
    default: return [t, t];
  }
}
const DATE = /^\d{4}-\d{2}-\d{2}$/;
// 各種寫法 → { date, time }：日期、時間點、'08:30'、Date；看不懂回 null（要讀「明天下午三點」用 readWhen）
export function whenOf(v) {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date || typeof v === 'number') { const d = toDate(v); return d && !isNaN(d) ? { date: ymd(d), time: timeOf(d) } : null; }
  if (typeof v === 'object') return whenOf(v.startAt || v.due || v.date || v.at || v.start);
  const s = String(v).trim(); if (DATE.test(s)) return { date: s, time: null };
  if (/^\d{1,2}:\d{2}$/.test(s)) return { date: today(), time: s.padStart(5, '0') };
  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[T\s]\d{1,2}:\d{2}.*)?$/.test(s)) { const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s](.*))?$/.exec(s), day = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`; if (!m[4]) return toDate(day) ? { date: day, time: null } : null; const d = /[zZ]|[+-]\d{2}:?\d{2}$/.test(m[4]) ? toDate(s) : null; return d ? { date: dateOf(s), time: timeOf(s) } : { date: day, time: m[4].slice(0, 5) }; }
  return null;
}
// 再加上自然語言：「三天後」「明天下午三點」「月底」
export async function readWhen(v, label = '時間') {
  const w = whenOf(v); if (w) return w; const s = String(v ?? '').trim(); if (!s) return null;
  const rel = /^\+?\s*(\d+)\s*(分鐘|小時|天|週|個月)後?$/.exec(s); if (rel) { const n = +rel[1], u = rel[2]; if (u === '天' || u === '週') return { date: addDays(today(), n * (u === '週' ? 7 : 1)), time: null }; if (u === '個月') return { date: addMonths(today(), n), time: null }; const d = new Date(Date.now() + n * (u === '小時' ? 3600000 : 60000)); return { date: ymd(d), time: timeOf(d) }; }
  const [{ parseWhen }, { nlContext }] = await Promise.all([import('../../nl/index.mjs'), import('../../ai/rules.mjs')]), r = parseWhen(s, nlContext());
  if (!r?.date && !r?.time) throw fail(`「${clip(s, 20)}」看不出是什麼${label}，可以寫「明天下午三點」「三天後」或 2026-12-24。`);
  return { date: r.date || today(), time: r.time || null, end: r.end || null, minutes: r.durationMin || null };
}
export const dayTitle = (d) => { const t = today(), rel = d === t ? '今天' : d === addDays(t, 1) ? '明天' : d === addDays(t, -1) ? '昨天' : ''; const [y, m, day] = d.split('-').map(Number); return `${y === new Date().getFullYear() ? '' : y + ' 年 '}${m}月${day}日・星期${WEEK[weekday(d) % 7]}${rel ? `・${rel}` : ''}`; };
export { atISO, hasTime, dateOf, timeOf, today, addDays, nowISO };

// ---------- 前一步的結果 ----------
const outputOf = (ctx, id) => ctx.scope?.[id];
// 一個步驟的輸出裡最適合拿來讀的文字：節點自己說了算（forAI），再來是 text，最後把主要輸出排成文字
export function readable(type, out, { rich = false } = {}) {
  if (out === null || out === undefined) return ''; if (typeof out !== 'object' || Array.isArray(out)) return toText(out);
  const d = nodeType(type); if (rich && d?.forAI) { try { const t = d.forAI(out); if (t) return t; } catch { /* 排不出來就用一般的文字 */ } }
  if (typeof out.text === 'string' && out.text.trim()) return out.text;
  const outs = typeof d?.outputs === 'function' ? d.outputs({}) : d?.outputs || [], main = outs[0] ? out[outs[0].id] : undefined;
  return main === undefined ? '' : toText(main);
}
/** 沒有填輸入時，用接在前面的步驟的結果。中間隔著條件、確認這類沒有內容的步驟就再往前找。 */
export function upstreamText(ctx, { rich = false } = {}) {
  const flow = ctx.flow, seen = new Set(), parts = [];
  const visit = (n) => { for (const dep of n?.dependsOn || []) { const { id } = parseDep(dep); if (seen.has(id)) continue; seen.add(id); const src = flow.nodes.find((x) => x.id === id); if (!src || src.off) { if (src) visit(src); continue; } const t = readable(src.type, outputOf(ctx, id), { rich }).trim(); if (t) parts.push({ id, name: src.name || src.type, text: t }); else visit(src); } };
  visit(ctx.node); if (!parts.length && ctx.node?.parent && ctx.item !== undefined) parts.push({ id: 'item', name: '這一筆', text: toText(ctx.item) });
  return parts;
}
// 有填就用填的，沒填才往前找。每一段加上來源名稱，讀的人（和模型）才知道哪段是什麼
export function inputText(ctx, value, { rich = false } = {}) {
  const own = value === null || value === undefined ? '' : typeof value === 'string' ? value : richText(value, rich); if (own.trim()) return own;
  const parts = upstreamText(ctx, { rich }); return parts.length > 1 ? parts.map((p) => `【${p.name}】\n${p.text}`).join('\n\n') : parts[0]?.text || '';
}
// 清單裡有整段內容時（筆記、文章），連內容一起給模型看，不是只有標題
export function richText(v, rich = true) {
  if (!Array.isArray(v) || !rich || !v.some((x) => x && typeof x === 'object' && typeof x.text === 'string' && x.text.length > 80)) return toText(v);
  return v.map((x) => (x && typeof x === 'object' ? [`## ${x.title || x.name || '未命名'}`, x.text || ''].filter(Boolean).join('\n') : toText(x))).join('\n\n');
}

// 迴圈裡的「這一筆」不一定已經放進 scope，要再查一次變數時得自己補上
export const scopeOf = (ctx) => (ctx.item === undefined || ctx.item === null ? ctx.scope || {} : { ...ctx.scope, item: ctx.item, index: ctx.index });

/** 清單欄位沒填時，拿前一步的第一份清單來用 */
export function materialList(ctx, id) {
  const own = asList(ctx.params[id]); if (own.length) return own;
  for (const dep of ctx.node?.dependsOn || []) { const out = outputOf(ctx, parseDep(dep).id); if (Array.isArray(out)) return out; const hit = out && typeof out === 'object' && Object.values(out).find((v) => Array.isArray(v) && v.length); if (hit) return hit; }
  return [];
}

// ---------- 可以撤銷的寫入 ----------
// 復原紀錄只在記憶體裡，重新整理就沒了；流程可能隔天才要撤銷，所以把「改之前的樣子」另外留一份。
const LOG = 'flow.undo', KEEP = 400, DAYS = 45, ROOM = 6e6;
const pickKeys = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k] === undefined ? null : o[k]]));
const changedKeys = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !['version', 'updatedAt', 'syncStatus', 'flowRef'].includes(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k]));
let line = Promise.resolve();                                                       // 好幾步同時寫的時候排隊，不然會互相蓋掉
const remember = (entry) => (line = line.catch(() => {}).then(async () => {
  const old = ymd(new Date(Date.now() - DAYS * 86400000)), list = [...((await db.kvGet(LOG)) || []).filter((e) => e.at > old), entry].slice(-KEEP); let room = ROOM, from = list.length;
  while (from > 0 && (room -= list[from - 1].size) > 0) from--;
  await db.kvSet(LOG, list.slice(Math.min(from, list.length - 1)));
}));
/** 包成一步寫入。fn 裡只能是同步的 store 操作；回傳 { value, undoId }，undoId 交給 undoWrite 就能還原。 */
export async function write(label, fn) {
  let got = null; const off = store.on((e) => { if (e.type === 'change') got = e; }); let value;
  try { value = store.tx(label, fn, { source: 'flow' }); } finally { off(); }
  if (!got) return { value, undoId: null };
  const changes = got.changes.map(({ id, before, after }) => (!before ? { id, made: true } : { id, keys: changedKeys(before, after || {}), before: pickKeys(before, changedKeys(before, after || {})), after: pickKeys(after || {}, changedKeys(before, after || {})) }));
  const undoId = 'fu_' + shortId(10); await remember({ id: undoId, label, at: nowISO(), size: JSON.stringify(changes).length, changes }); return { value, undoId };
}
/** 還原一次寫入：新建的移到垃圾桶，改過的欄位改回去；之後又被你改過的欄位不碰。回傳還原了幾個。 */
export async function undoWrite(undoId) {
  await line.catch(() => {}); const e = undoId && ((await db.kvGet(LOG)) || []).find((x) => x.id === undoId); if (!e) return 0; let n = 0;
  store.tx('撤銷：' + e.label, () => {
    for (const c of [...e.changes].reverse()) {
      const now = store.peek(c.id); if (!now) continue;
      if (c.made) { if (!now.deletedAt) { store.remove(c.id); n++; } continue; }
      const patch = Object.fromEntries(c.keys.filter((k) => JSON.stringify(now[k] === undefined ? null : now[k]) === JSON.stringify(c.after[k])).map((k) => [k, c.before[k]])); if (Object.keys(patch).length) { store.update(c.id, patch); n++; }
    }
  }, { source: 'flow' });
  return n;
}
export const undoOf = async (out) => undoWrite(out?.undoId);

// ---------- 不要重複建立 ----------
const hash = (s) => { let a = 5381, b = 52711; for (const ch of String(s)) { const c = ch.codePointAt(0); a = ((a * 33) ^ c) >>> 0; b = ((b * 31) ^ c) >>> 0; } return a.toString(36) + b.toString(36); };
export const DEDUPE = [{ v: 'day', label: '同一天同樣的內容只留一份' }, { v: 'run', label: '只有補跑時不重複' }, { v: 'off', label: '每次都新增一份' }];
export const dedupeField = (def = 'day') => ({ id: 'dedupe', label: '重複執行時', type: 'select', default: def, options: DEDUPE, advanced: true, hint: '同一天再執行一次，會更新原本那一份，不會多出一樣的；你自己改過的不會被蓋掉。' });
const runId = (ctx) => (ctx.run?.peek?.() || ctx.run)?.id || '';
const rootRun = (ctx) => { const r = ctx.run?.peek?.() || ctx.run; return r?.resumeOf || r?.id || ''; };
/** 流程＋步驟＋日期＋內容。how：'day' | 'run' | 'off' */
export function dedupeKey(ctx, identity, how = 'day') {
  if (how === 'off' || !ctx.flow?.id) return null; const r = ctx.run?.peek?.() || ctx.run;
  return [ctx.flow.id, ctx.node?.id, how === 'run' ? rootRun(ctx) : r?.startedAt ? dateOf(r.startedAt) : today(), hash(typeof identity === 'string' ? identity : JSON.stringify(identity ?? null))].join('/');
}
const place = (ctx, i) => `${ctx.index ?? ''}:${i ?? ''}`;
/** 找出之前這一步建立過的同一個東西。同一次執行裡，迴圈的不同圈各自算一個。 */
export function madeBefore(ctx, kind, key, i) { if (!key) return null; const run = runId(ctx); return store.all(kind).find((o) => o.flowRef?.key === key && !(o.flowRef.run === run && o.flowRef.at !== place(ctx, i))) || null; }
export const stamp = (ctx, key, version, i) => ({ flowRef: { flow: ctx.flow?.id || null, node: ctx.node?.id || null, run: runId(ctx), key, at: place(ctx, i), v: version } });
/** 建立，或更新這一步之前建立的那一個（在 write 的 fn 裡呼叫）。回傳 { object, reused, kept } */
export function upsert(ctx, kind, data, { key, i } = {}) {
  const old = madeBefore(ctx, kind, key, i);
  if (!old) return { object: store.create(kind, { source: 'flow', ...data, ...stamp(ctx, key, 1, i) }) };
  if (old.flowRef.v !== old.version) return { object: old, reused: true, kept: true };                     // 你改過了，不蓋掉
  return { object: store.update(old.id, { ...data, ...stamp(ctx, key, old.version + 1, i) }), reused: true };
}
// 寄出、送出的東西收不回來，也沒有物件可以對照，所以另外記一份「今天送過什麼」
const SENT = 'flow.sent';
export async function sentBefore(key) { return key ? ((await db.kvGet(SENT)) || []).find((e) => e.key === key) || null : null; }
export const markSent = (key, info = {}) => (!key ? Promise.resolve() : (line = line.catch(() => {}).then(async () => { const old = addDays(today(), -7); await db.kvSet(SENT, [...((await db.kvGet(SENT)) || []).filter((e) => e.at.slice(0, 10) >= old && e.key !== key), { ...info, key, at: nowISO() }].slice(-500)); })));
export { ExprError };
