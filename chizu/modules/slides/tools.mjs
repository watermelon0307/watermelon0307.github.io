// 芝芝（和指令列、自動化）用的工具。做的事和畫面上按的一樣，都可以復原。
import { store } from '../../core/store.mjs';
import { route } from '../../core/router.mjs';
import { titleOf, routeOf, canShareWithAI } from '../../core/registry.mjs';
import { snapshot } from '../../core/versions.mjs';
import { KIND, createDeck, insertSlides, saveSlides, withLayout } from './deck.mjs';
import { newSlide, layoutOf, LAYOUTS, item, norm, slim, splitPair, splitNumber, splitWhen } from './model.mjs';
import { LOOKS } from './looks.mjs';
import { textToDraft, noteToDraft, draftToSlides, deckToMd } from './outline.mjs';
import { crowded } from './scene.mjs';

const say = (t) => { throw new Error(t); }, okTheme = (t) => (LOOKS.some((x) => x.id === t) ? t : LOOKS.find((x) => x.name === t)?.id || 'cream');
/** 沒說哪一份就是現在打開的；名字也可以。設成不給芝芝看的不能讀 */
function pick(id, ctx) {
  const now = route.peek(), at = id || (now.id === 'slides' && now.path?.[0]), byId = at && store.peek(at), o = byId && byId.kind === KIND && !byId.deletedAt ? byId : id && store.all(KIND).find((x) => titleOf(x) === id);
  if (!o) say(id ? `找不到「${id}」這份簡報` : '要改哪一份簡報？先打開一份，或告訴我名字'); if (ctx?.source === 'ai' && !canShareWithAI(o)) say('這份簡報設成不給芝芝看'); return o;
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

export async function create_slides({ title = '', outline = '', theme, ratio = '16:9' }) {
  const look = { theme: okTheme(theme) }, name = String(title).trim() || '未命名的簡報', slides = String(outline).trim() ? draftToSlides({ ...textToDraft(outline, name), title: name }, { ratio, look }) : [newSlide('cover', { title: name })];
  const o = createDeck({ title: name, slides, ratio, look }); return { message: `做好了「${titleOf(o)}」，${slides.length} 張。${warnOf(o)}`, data: { id: o.id, 張數: slides.length }, ids: [o.id], open: routeOf(o) };
}
export async function slides_from_note({ note, theme, title }, ctx) {
  const n = store.peek(note) || store.all('note').find((x) => titleOf(x) === note); if (!n || n.kind !== 'note' || n.deletedAt) say('找不到這則筆記'); if (ctx?.source === 'ai' && !canShareWithAI(n)) say('這則筆記設成不給芝芝看');
  const d = noteToDraft(n), name = String(title || '').trim() || titleOf(n), look = { theme: okTheme(theme) }, slides = draftToSlides({ ...d, title: name }, { look }); if (slides.length < 2) say('這則筆記裡沒有可以排的內容'); const o = createDeck({ title: name, slides, look }); store.link(o.id, n.id, { rel: 'from' });
  return { message: `「${titleOf(n)}」排成 ${slides.length} 張。${warnOf(o)}`, data: { id: o.id, 張數: slides.length }, ids: [o.id], open: routeOf(o) };
}
export async function add_slide({ deck, at: n, ...a }, ctx) {
  const o = pick(deck, ctx), before = o.slides, lay = a.layout || (a.table ? (a.chart ? 'chart' : 'table') : a.left || a.right ? 'two' : 'bullets'), s = fill(newSlide('bullets'), { ...a, layout: lay }), k = insertSlides(o.id, [s], n ? Math.max(0, Math.round(n) - 1) : undefined, { undo: false });
  return { message: `加在第 ${k + 1} 張。${warnOf(o)}`, data: { 第幾張: k + 1 }, ids: [o.id], open: `${routeOf(o)}?at=${k + 1}`, undo: back(o.id, before) };
}
export async function update_slide({ deck, at: n, ...a }, ctx) {
  const o = pick(deck, ctx), i = at(o, n), before = o.slides; await snapshot(o.id, '芝芝修改前', { force: true });
  const lay = LAYOUTS.find((l) => l.id === a.layout || l.name === a.layout)?.id, base = lay && lay !== o.slides[i].lay ? withLayout(o, i, lay) : o.slides[i], next = fill(base, { ...a, layout: lay || base.lay }); saveSlides(o.id, before.map((s, k) => (k === i ? { ...next, id: s.id } : s)), { undo: false, label: '改投影片' });
  return { message: `第 ${i + 1} 張改好了。${warnOf(o)}`, ids: [o.id], open: `${routeOf(o)}?at=${i + 1}`, undo: back(o.id, before) };
}
export async function read_slides({ deck, at: n }, ctx) {
  const o = pick(deck, ctx), from = n ? at(o, n) : 0, list = (n ? [o.slides[from]] : o.slides.slice(0, 80)).map((s0, k) => { const s = norm(s0); return { 第幾張: from + k + 1, 版型: layoutOf(s.lay).name, 內容: deckToMd({ title: '', slides: [s0] }).trim().slice(0, 3000), 字太多: !!crowded(o, from + k) || undefined }; });
  return { message: `「${titleOf(o)}」共 ${o.slides.length} 張`, data: { id: o.id, 名稱: titleOf(o), 投影片: list }, ids: [o.id] };
}
export async function export_slides({ deck, format }, ctx) { const o = pick(deck, ctx), { exportDeck } = await import('./export.mjs'); const r = await exportDeck(o.id, { format }); return { message: r?.message || '匯出好了', ids: [o.id] }; }
