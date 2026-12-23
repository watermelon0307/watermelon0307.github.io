// 收件箱的資料：分成四疊、猜它該去哪裡、送過去、晚點再看、合成一篇。畫面和工具都從這裡拿。
import { computed, signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { toolList, tools, isOn, runTool, titleOf } from '../../core/registry.mjs';
import { nowISO, toISO, today, addDays, atISO, weekday, startOfWeek, fmtRelDay, dateOf, timeOf } from '../../core/time.mjs';
import { plan } from '../../ai/rules.mjs';

// ── 四疊 ──
const ms = (s) => Date.parse(s) || 0, stack = (state, by) => computed(() => store.where('inbox', (o) => o.state === state, { archived: false }).slice().sort(by));
export const fresh = stack('new', (a, b) => ms(b.createdAt) - ms(a.createdAt)), later = stack('later', (a, b) => ms(a.remindAt) - ms(b.remindAt)), kept = stack('kept', (a, b) => ms(b.createdAt) - ms(a.createdAt)), done = stack('done', (a, b) => ms(b.sortedAt) - ms(a.sortedAt));
export const FROM = { share: '分享進來的', open: '打開的檔案', chat: '和芝芝聊到的', mail: '郵件', clip: '剪藏', flow: '自動化放進來的', voice: '用說的' };

const URL_ONLY = /^\s*(https?:\/\/\S+)\s*$/i, URLS = /https?:\/\/[^\s<>「」『』（）()]+/gi;
export const wordsOf = (o) => [o.title, o.content].filter((x, i, a) => x && a.indexOf(x) === i).join('\n').trim();
export const linkOf = (o) => o.url || URL_ONLY.exec(wordsOf(o))?.[1] || wordsOf(o).match(URLS)?.[0] || null;
export const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
export const isPic = (f) => /^image\//.test(f.mime || ''), isSound = (f) => /^audio\//.test(f.mime || '');
export const pathOf = (u) => String(u).replace(/^https?:\/\/(www\.)?[^/]+/, '').replace(/\/$/, '');
export const headOf = (o) => { const t = wordsOf(o), u = linkOf(o); return u && t === u ? hostOf(u) + pathOf(u) : t ? titleOf(o) : o.files?.[0]?.name || (o.files?.length ? '檔案' : '沒有文字'); };
function typeOf({ text, url, files }) { if (files?.length) return files.every(isPic) ? 'image' : files.every(isSound) ? 'voice' : 'file'; return url || URL_ONLY.test(text || '') ? 'link' : 'text'; }

// ── 放進來 ──
export function drop({ text = '', url = null, title = '', files = [], from = null, tags = [], remindAt = null } = {}) {
  const t = String(text || '').trim(), u = url || URL_ONLY.exec(t)?.[1] || null; if (!t && !u && !files.length && !title) return null;
  return store.create('inbox', { title: title || '', content: t || (u && !files.length ? u : ''), url: u, files, type: typeOf({ text: t, url: u, files }), from, tags, ...(remindAt ? { state: 'later', remindAt } : {}) }, { label: '放進收件箱' });
}
// 一口氣寫很多行：每一行一則
export const linesOf = (t) => String(t || '').split('\n').map((x) => x.replace(/^\s*(?:[-*•・]|\d+[.、)）]|\[[ x]?\])\s*/, '').trim()).filter(Boolean);

// ── 猜它該去哪裡 ──
// 以寫下來的那一刻當作現在：昨天寫的「明天交報告」說的是今天
export const TO = { task: ['待辦', 'check-circle', 'cheese'], event: ['日程', 'calendar-plus', 'sea'], note: ['筆記', 'note', 'taro'] }, TOOL = { task: 'create_task', event: 'create_event', note: 'create_note' };
const BACK = { create_task: 'task', create_event: 'event', create_note: 'note' }, seen = new Map(), sig = signal(0); let line = Promise.resolve();
export const others = (o) => toolList().filter((t) => t.take && t.perm === 'create' && (!t.module || isOn(t.module))).map((t) => { let a = null; try { a = t.take(o); } catch { /* 那個模組看不懂就不列 */ } return a && { to: 'tool', tool: t.name, name: t.takeAs || t.title.replace(/^新增/, ''), icon: t.icon, args: a, fit: a.fit || 0 }; }).filter(Boolean).sort((a, b) => b.fit - a.fit);
export async function think(o) {
  const text = wordsOf(o), lines = text.split('\n').filter((x) => x.trim()), alt = others(o).find((x) => x.fit >= 0.8); if (alt) return { ...alt, sure: true };
  if (!text || URL_ONLY.test(text) || lines.length > 3 || text.length > 160) return { to: 'note', args: {}, sure: !!o.files?.length };
  const p = (await plan(text, { now: toISO(new Date(o.createdAt)) }))[0]; if (!p || p.score < 0.75 || p.tool.perm !== 'create') return { to: 'note', args: {}, sure: false };
  const args = { ...p.args }, T = today(); let past = null;
  if (args.due && args.due < T && !args.repeat) { past = args.due; args.due = T; delete args.dueTime; delete args.reminders; }
  if (args.date && args.date < T && !args.recurrence) { past = args.date; delete args.date; }
  const q = p.ask?.find((x) => x.field === 'date' && x.options?.length);
  return { to: BACK[p.tool.name] || 'tool', tool: p.tool.name, name: p.tool.title.replace(/^新增/, ''), icon: p.tool.icon, args, past, ask: q?.text, sure: p.score >= 0.78 && !p.ask?.length && !past };
}
// 畫面用：還沒算好先回 undefined，算好會自己更新
export function guess(o) {
  sig.value; const key = [o.title, o.content, o.url, o.files?.length, o.createdAt, today()].join('|'), hit = seen.get(o.id); if (hit?.key === key) return hit.value; const mine = { key }; seen.set(o.id, mine);
  line = line.then(async () => { try { mine.value = await think(store.peek(o.id) || o); } catch { mine.value = { to: 'note', args: {}, sure: false }; } sig.value++; }); return undefined;
}
export const teach = (id, value) => { const h = seen.get(id); if (h) { h.value = value; sig.value++; } };
export const faceOf = (g) => TO[g.to] || [g.name, g.icon || 'arrow-right', 'caramel'];
export const whenOf = (g) => { const a = g.args || {}; return g.to === 'task' ? [a.due && fmtRelDay(a.due), a.dueTime].filter(Boolean).join(' ') : g.to === 'event' ? [a.date ? fmtRelDay(a.date) : '還沒說哪天', a.allDay ? '整天' : a.start].filter(Boolean).join(' ') : ''; };

// ── 送過去 ──
export function baseArgs(o, to) {
  const text = wordsOf(o), [first = '', ...rest] = text.split('\n').map((x) => x.trimEnd()), short = first.trim().length <= 60, more = rest.join('\n').trim();
  if (to === 'note') return { title: o.title || (more && short ? first.trim().replace(/^#+\s*/, '') : ''), markdown: o.title ? (o.content === o.title ? '' : o.content || o.url || '') : more && short ? more : text || o.url || '', files: o.files || [], tags: o.tags || [] };
  const name = first.trim().slice(0, 80) || (o.files?.[0]?.name || '').replace(/\.\w+$/, '') || (o.url ? hostOf(o.url) : ''), body = [first.trim().length > 80 ? text : more, o.url && !text.includes(o.url) ? o.url : ''].filter(Boolean).join('\n');
  return { title: name, ...(body && { [to === 'event' ? 'description' : 'note']: body }), ...(o.tags?.length && { tags: o.tags }) };
}
const mark = (id, ids) => store.update(id, { state: 'done', doneTo: ids, sortedAt: nowISO(), remindAt: null }, { keepTime: true });
async function put(o, { to, tool = TOOL[to], args = {} }) {
  if (!tools.has(tool)) throw new Error('這個功能還沒打開'); const base = TOOL[to] ? baseArgs(o, to) : {}, a = { ...base, ...args }; if (base.note && args.note && !args.note.includes(base.note)) a.note = args.note + '\n' + base.note; if (to === 'event' && !a.date) throw new Error('先選哪一天');
  const r = await runTool(tool, a, { source: 'user' }), ids = r.ids || [];
  if (o.files?.length && ids[0] && to === 'event') store.update(ids[0], { attachments: [...(store.peek(ids[0]).attachments || []), ...o.files] });
  if (o.files?.length && ids[0] && to === 'task') { const n = await runTool('create_note', { title: `${titleOf(store.peek(ids[0]))}的附件`, files: o.files }, { source: 'user' }); store.link(ids[0], n.ids[0], '附件'); }
  mark(o.id, ids); return r;
}
/** 送一則：建立、記下去了哪裡，算同一步，復原會一起回來 */
export async function send(o, dest) { const g = await store.gather(`整理「${headOf(o).slice(0, 16)}」`, () => put(o, dest)); return { ...g.out, undoId: g.undoId }; }
/** 送好幾則。list：[{ o, dest }]，有一則不行就跳過，其他照做 */
export async function sendAll(list) { const bad = [], ids = [], g = await store.gather(`整理 ${list.length} 則`, async () => { for (const { o, dest } of list) { try { if (dest.to === 'keep') keep([o.id]); else if (dest.to === 'trash') store.remove(o.id); else { const r = await put(o, dest); ids.push(...(r.ids || [])); } } catch (e) { bad.push({ o, why: e.message }); } } }); return { ids, bad, undoId: g.undoId, n: list.length - bad.length }; }
export const keep = (ids) => store.updateMany([].concat(ids), { state: 'kept', remindAt: null }, { label: '留著' });
export const back = (ids) => store.updateMany([].concat(ids), { state: 'new', remindAt: null, doneTo: null, sortedAt: null }, { label: '放回收件箱' });
export const toss = (ids) => { const l = [].concat(ids); return store.remove(l, { label: l.length > 1 ? `丟掉 ${l.length} 則` : '丟掉' }); };
export const snooze = (ids, at) => store.updateMany([].concat(ids), { state: 'later', remindAt: at }, { label: '晚點再看' });
export function laterItems() {
  const T = today(), w = weekday(T), tm = timeOf(nowISO()), at = (d, h) => atISO(d, h);
  return [tm < '19:30' && { label: '今天晚上', icon: 'moon', at: at(T, '20:00') }, { label: '明天早上', icon: 'sunrise', at: at(addDays(T, 1), '09:00') }, w < 6 && { label: '這個週末', icon: 'sofa', at: at(addDays(startOfWeek(T), 5), '10:00') }, { label: '下週一', icon: 'calendar-range', at: at(addDays(startOfWeek(T), 7), '09:00') }].filter(Boolean).map((x) => ({ ...x, hint: `${fmtRelDay(dateOf(x.at)).replace(/^(今天|明天)$/, '')} ${timeOf(x.at)}`.trim() }));
}
// 時間到的回到「還沒整理」。不算使用者的動作，不排進復原
export function wake() { const now = Date.now(), ids = later.peek().filter((o) => ms(o.remindAt) <= now).map((o) => o.id); if (ids.length) store.updateMany(ids, { state: 'new' }, { label: '時間到了', undo: false }); return ids.length; }
/** 好幾則合成一篇筆記 */
export async function merge(ids, title) {
  const list = ids.map((i) => store.peek(i)).filter(Boolean).sort((a, b) => ms(a.createdAt) - ms(b.createdAt)), short = list.every((o) => { const t = wordsOf(o); return !t.includes('\n') && t.length <= 80; });
  const g = await store.gather(`合成一篇「${title}」`, async () => { const r = await runTool('create_note', { title, markdown: list.map((o) => (short ? '- ' : '') + (wordsOf(o) || o.url || '')).filter((x) => x.trim() && x !== '- ').join(short ? '\n' : '\n\n'), files: list.flatMap((o) => o.files || []), tags: [...new Set(list.flatMap((o) => o.tags || []))] }, { source: 'user' }); list.forEach((o) => mark(o.id, r.ids)); return r; }); return { ...g.out, undoId: g.undoId };
}
/** 一則拆成好幾則 */
export function split(id) { const o = store.peek(id), l = linesOf(wordsOf(o)); if (l.length < 2) return 0; store.tx(`拆成 ${l.length} 則`, () => { l.forEach((t) => drop({ text: t, from: o.from, tags: o.tags })); store.remove(id); }); return l.length; }
