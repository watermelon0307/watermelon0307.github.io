// 芝芝（和指令列、自動化）用的工具。做的事和畫面上按的一樣，都可以復原。
import { store } from '../../core/store.mjs';
import { titleOf, routeOf, canShareWithAI } from '../../core/registry.mjs';
import { snapshot } from '../../core/versions.mjs';
import { DECK, openOne, whichOne } from '../../canvas/which.mjs';
import { KIND, createDeck, insertSlides, saveSlides, withLayout } from './deck.mjs';
import { newSlide, layoutOf, LAYOUTS, item, norm, slim, splitPair, splitNumber, splitWhen } from './model.mjs';
import { LOOKS } from './looks.mjs';
import { textToDraft, noteToDraft, draftToSlides, deckToMd } from './outline.mjs';
import { crowded } from './scene.mjs';

const say = (t) => { throw new Error(t); }, okTheme = (t) => (LOOKS.some((x) => x.id === t) ? t : LOOKS.find((x) => x.name === t)?.id || 'cream');
/** 沒說哪一份就是現在打開的，再來是正在說的那一份，再不然是最近用的。設成不給芝芝看的不能讀 */
async function pick(id, ctx) {
  const o = await whichOne(DECK, id || (!openOne(DECK) && (ctx?.ids || []).find((x) => store.peek(x)?.kind === KIND))); if (ctx?.source === 'ai' && !canShareWithAI(o)) say('這份簡報設成不給芝芝看'); return o;
}
const at = (o, n) => { const i = Math.round(+n) - 1; if (!(i >= 0 && i < o.slides.length)) say(`這份簡報有 ${o.slides.length} 張，沒有第 ${n} 張`); return i; };
const strs = (v) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split('\n') : []).map((x) => String(x?.text ?? x).replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean);
/** 「時間：事情」「87%：說明」這種寫法，拆進對應的格子 */
const rich = (lay, t) => { if (lay === 'timeline') { const w = splitWhen(t); return w ? item(w.t, { w: w.w }) : item(t); } if (lay === 'big') { const n = splitNumber(t); return n ? item(n.n ?? n.t, { d: n.d }) : item(t); } const p = splitPair(t); return p ? item(p.t ?? p[0], { d: p.d ?? p[1] }) : item(t); };
function fill(s, a) {
  const lay = LAYOUTS.some((l) => l.id === a.layout) ? a.layout : LAYOUTS.find((l) => a.layout && l.name === a.layout)?.id || s.lay, next = { ...s, lay }, L = layoutOf(lay);
  if (a.title !== undefined) next.title = String(a.title).slice(0, 300); if (a.heads) next.heads = strs(a.heads).slice(0, 2); if (a.notes !== undefined) next.notes = String(a.notes).slice(0, 8000);
  if (a.left || a.right) next.items = [...strs(a.left).map((t) => item(t, { c: 0 })), ...strs(a.right).map((t) => item(t, { c: 1 }))]; else if (a.points) { const p = strs(a.points).slice(0, 40); next.items = L.rich ? p.map((t) => rich(lay, t)) : lay === 'two' || lay === 'compare' ? p.map((t, i) => item(t, { c: i < Math.ceil(p.length / 2) ? 0 : 1 })) : p.map((t) => item(t)); }
  if (Array.isArray(a.table)) next.table = { rows: a.table.slice(0, 60).map((r) => (Array.isArray(r) ? r : [r]).slice(0, 12).map((v) => String(v ?? ''))), head: true }; if (a.chart) next.chart = { ...(s.chart || {}), type: a.chart }; return slim(next);
}
const crowdedList = (o) => { const now = store.peek(o.id); return now.slides.map((_, i) => (crowded(now, i)?.level === 'over' ? i + 1 : 0)).filter(Boolean); }, warnOf = (o) => { const bad = crowdedList(o); return bad.length ? `第 ${bad.join('、')} 張字太多，建議精簡或拆開。` : ''; };
const back = (id, before) => () => { const o = store.peek(id); if (o) saveSlides(id, before, { undo: false, label: '復原' }); };

// 沒說是哪一種時的內頁：字都是「這裡該放什麼」，直接改就能用
const PAGES = [['為什麼要談這件事', ['發生了什麼、影響到誰', '現在怎麼處理']], ['重點一', ['用一句話說完', '一個例子或數字']], ['重點二', ['用一句話說完', '一個例子或數字']], ['接下來', ['需要決定的事', '誰負責、什麼時候']]];
/** 沒有大綱時先排好的幾頁：封面、大綱，再接這一種簡報通常有的頁。kind 是範本的代號，outline 是一般的 */
export async function starter(name, kind) {
  const { templateOf } = await import('./templates.mjs'), made = templateOf(kind)?.make({ title: name }), [cover, ...rest] = made?.slides || [newSlide('cover', { title: name }), ...PAGES.map(([title, items]) => newSlide('bullets', { title, items }))];
  const parts = rest.filter((s) => s.lay === 'section'), list = (parts.length ? parts : rest.filter((s) => s.title && s.lay !== 'thanks')).map((s) => s.title); return { ratio: made?.ratio, theme: made?.look?.theme, slides: [cover, newSlide('bullets', { title: '大綱', items: list.slice(0, 7) }), ...rest] };
}
const starts = (start) => start && start !== 'blank';
export const create_slides_preview = async ({ title, outline = '', start }) => (String(outline).trim() ? outline.slice(0, 500) : starts(start) ? (await starter(title, start)).slides.map((s, i) => `${i + 1}. ${s.title || layoutOf(s.lay).name}`).join('\n') : '只有封面');
export async function create_slides({ title = '', outline = '', theme, ratio, start }) {
  const name = String(title).trim() || '未命名的簡報', ready = !String(outline).trim() && starts(start) && (await starter(name, start)), look = { theme: okTheme(theme || ready?.theme) }; ratio ||= ready?.ratio || '16:9';
  const slides = ready ? ready.slides : String(outline).trim() ? draftToSlides({ ...textToDraft(outline, name), title: name }, { ratio, look }) : [newSlide('cover', { title: name })];
  const o = createDeck({ title: name, slides, ratio, look }); return { message: `做好了「${titleOf(o)}」，${slides.length} 張。${warnOf(o)}`, data: { id: o.id, 張數: slides.length }, ids: [o.id], open: routeOf(o) };
}
export async function slides_from_note({ note, theme, title }, ctx) {
  const n = store.peek(note) || store.all('note').find((x) => titleOf(x) === note); if (!n || n.kind !== 'note' || n.deletedAt) say('找不到這則筆記'); if (ctx?.source === 'ai' && !canShareWithAI(n)) say('這則筆記設成不給芝芝看');
  const d = noteToDraft(n), name = String(title || '').trim() || titleOf(n), look = { theme: okTheme(theme) }, slides = draftToSlides({ ...d, title: name }, { look }); if (slides.length < 2) say('這則筆記裡沒有可以排的內容'); const o = createDeck({ title: name, slides, look }); store.link(o.id, n.id, { rel: 'from' });
  return { message: `「${titleOf(n)}」排成 ${slides.length} 張。${warnOf(o)}`, data: { id: o.id, 張數: slides.length }, ids: [o.id], open: routeOf(o) };
}
export async function add_slide({ deck, at: n, ...a }, ctx) {
  const o = await pick(deck, ctx), before = o.slides, lay = a.layout || (a.table ? (a.chart ? 'chart' : 'table') : a.left || a.right ? 'two' : 'bullets'), s = fill(newSlide('bullets'), { ...a, layout: lay }), k = insertSlides(o.id, [s], n ? Math.max(0, Math.round(n) - 1) : undefined, { undo: false });
  return { message: `加在第 ${k + 1} 張。${warnOf(o)}`, data: { 第幾張: k + 1 }, ids: [o.id], open: `${routeOf(o)}?at=${k + 1}`, undo: back(o.id, before) };
}
export async function update_slide({ deck, at: n, ...a }, ctx) {
  const o = await pick(deck, ctx), i = at(o, n), before = o.slides; await snapshot(o.id, '芝芝修改前', { force: true });
  const lay = LAYOUTS.find((l) => l.id === a.layout || l.name === a.layout)?.id, base = lay && lay !== o.slides[i].lay ? withLayout(o, i, lay) : o.slides[i], next = fill(base, { ...a, layout: lay || base.lay }); saveSlides(o.id, before.map((s, k) => (k === i ? { ...next, id: s.id } : s)), { undo: false, label: '改投影片' });
  return { message: `第 ${i + 1} 張改好了。${warnOf(o)}`, ids: [o.id], open: `${routeOf(o)}?at=${i + 1}`, undo: back(o.id, before) };
}
export async function read_slides({ deck, at: n }, ctx) {
  const o = await pick(deck, ctx), from = n ? at(o, n) : 0, list = (n ? [o.slides[from]] : o.slides.slice(0, 80)).map((s0, k) => { const s = norm(s0); return { 第幾張: from + k + 1, 版型: layoutOf(s.lay).name, 內容: deckToMd({ title: '', slides: [s0] }).trim().slice(0, 3000), 字太多: !!crowded(o, from + k) || undefined }; });
  return { message: `「${titleOf(o)}」共 ${o.slides.length} 張`, data: { id: o.id, 名稱: titleOf(o), 投影片: list }, ids: [o.id] };
}
export async function export_slides({ deck, format }, ctx) { const o = await pick(deck, ctx), { exportDeck } = await import('./export.mjs'); const r = await exportDeck(o.id, { format }); return { message: r?.message || `「${titleOf(o)}」匯出好了`, ids: [o.id] }; }
