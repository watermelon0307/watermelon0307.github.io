// 手帳的資料：一頁（journal）、一本（jbook）、自己存的模板（jtemplate）。畫面、芝芝的工具、小工具都從這裡讀寫。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, weekday, isDate } from '../../core/time.mjs';
import { layoutOf, layoutsOf, blankPage, LAYOUTS } from './layouts.mjs';
import { elId } from './layouts/kit.mjs';
import { STYLES, styleOf } from './styles.mjs';
import { calMonth } from './model.mjs';
import { addMood } from '../mood/data.mjs';
import { isShut } from './shut.mjs';

// ---------- 本子 ----------
export const books = () => store.all('jbook').slice().sort((a, b) => (a.order || 0) - (b.order || 0) || a.createdAt.localeCompare(b.createdAt));
export function mainBook() { const list = books(), id = settings.get('journal.book'); return list.find((b) => b.id === id) || list.find((b) => !b.report) || null; }
export function newBook({ title, style = 'cream', cover, ...more } = {}, opts) {
  const s = styleOf(style); return store.create('jbook', { title: title || today().slice(0, 4), style: s.id, cover: { ...s.cover, ...cover }, order: books().length, ...more }, { label: '新增一本手帳', ...opts });
}
/** 還沒有本子就先開一本。第一次寫字的時候才會用到，光是打開不會多出東西 */
export const needBook = () => mainBook() || newBook();

// ---------- 頁 ----------
const byDate = (a, b) => (a.date || '').localeCompare(b.date || '') || (a.order || 0) - (b.order || 0) || a.createdAt.localeCompare(b.createdAt);
const shutIds = () => new Set(store.all('jbook').filter(isShut).map((b) => b.id));
/** 看得到的頁（鎖著的本子不算），照日期排 */
export function allPages() { const shut = shutIds(); return store.all('journal', { archived: false }).filter((p) => p.date && !p.report && !shut.has(p.bookId)).sort(byDate); }
export const pagesIn = (bookId) => store.all('journal').filter((p) => p.bookId === bookId).sort(byDate);
export const pagesOn = (date) => allPages().filter((p) => p.date === date);
export const onThisDay = (date) => allPages().filter((p) => p.date.slice(5) === date.slice(5) && p.date.slice(0, 4) !== date.slice(0, 4)).reverse();
/** 一天一張縮圖用：那天的第一頁 */
export function dayMap(pages) { const m = new Map(); for (const p of pages) if (!m.has(p.date)) m.set(p.date, p); return m; }

// 今天還沒寫的時候，畫面上是一張「還沒存」的紙；動了筆才真的多一頁
const drafts = new Map();
function dayLayout(book) {
  const own = settings.get('journal.layout'); if (own && (layoutOf(own) || store.peek(own))) return own;
  const last = book && pagesIn(book.id).filter((p) => layoutOf(p.layout)?.use === 'day').at(-1);
  return last?.layout || layoutsOf(book?.style || 'cream', 'day')[0].id;
}
export function draftOf(date, layout) {
  const book = mainBook(), id = layout || dayLayout(book), key = date + '|' + id; let d = drafts.get(key);
  if (!d) { const t = !layoutOf(id) && store.peek(id); drafts.set(key, d = { kind: 'journal', draft: true, date, bookId: book?.id || null, mood: null, weather: null, place: '', tags: [], ...(t ? fromTemplate(t) : blankPage(id)) }); }
  return d;
}
/** 存一頁的改動。還沒存過的紙，這時候才變成真的一頁。回傳存好的那一頁 */
export function savePage(page, patch, opts = {}) {
  if (page.id) return store.update(page.id, patch, { label: '寫手帳', ...opts });
  return store.tx(opts.label || '寫手帳', () => {
    const { draft, ...rest } = page, book = store.peek(page.bookId) || needBook(), made = store.create('journal', { ...rest, ...patch, bookId: book.id, ...(book.lock && { secret: true }) });
    drafts.clear(); return made;
  }, opts);
}
export function addPage(date, layout, more = {}, opts) {
  const { draft, ...page } = draftOf(date, layout); drafts.clear();
  return savePage({ ...page, ...more }, { order: pagesOn(date).length }, { label: '新增一頁', ...opts });
}
export const setEl = (page, id, patch) => page.elements.map((e) => (e.id === id ? { ...e, ...patch } : e));

/** 心情放進同一個心情盒，兩邊看到的才會一樣。再點一次同一個表情就是收回 */
export function setMood(page, value) {
  return store.tx('記心情', () => {
    const v = page.mood === value ? null : value, old = page.moodId && store.peek(page.moodId), live = old && !old.deletedAt; let moodId = page.moodId || null;
    if (live && v) store.update(old.id, { value: v }); else if (live) { store.remove(old.id); moodId = null; }
    else if (v && page.date <= today()) moodId = addMood(v, { date: page.date }).id;
    return savePage(page, { mood: v, moodId });
  });
}
export const setSky = (page, sky) => savePage(page, { weather: { ...page.weather, sky: page.weather?.sky === sky ? null : sky } }, { label: '記天氣' });

// ---------- 頁面上的字 ----------
const PRINTED = (e) => e.d || (e.auto && !e.text);
export function wordsOf(page) {
  const out = [], put = (e, s) => { const t = String(s || '').trim(); if (t) out.push([Math.round(e.y / 12), e.x, t]); };
  for (const e of page?.elements || []) {
    if (e.t === 'text' && !PRINTED(e)) put(e, e.text); else if (e.t === 'photo') put(e, e.cap);
    else if (e.t === 'cal') for (const [d, s] of Object.entries(e.notes || {})) put(e, s && `${+calMonth(e, page).slice(5)}/${d} ${s}`);
    else if (e.t === 'table') Object.values(e.cells || {}).forEach((s) => put(e, s));
  }
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
}
export const pageText = (page) => wordsOf(page).join('\n');
export const photosOf = (page) => (page?.elements || []).filter((e) => e.t === 'photo' && e.blob);
export const isBlank = (page) => !wordsOf(page).length && !photosOf(page).length && !page.mood && !(page.elements || []).some((e) => !e.d && !e.role) && !(page.elements || []).some((e) => e.t === 'track' && e.v);
export const titleOfPage = (page) => page.title || (page.elements || []).find((e) => e.role === 'title' && e.text)?.text || '';

// 不在畫面上（芝芝、匯入）寫字時，用字寬估要幾行；在畫面上打字時會用真的高度
const wide = (c) => /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/.test(c);
export function roughLines(text, w, size) { let n = 0; for (const line of String(text).split('\n')) { let x = 0; n++; for (const c of line) { const a = size * (wide(c) ? 1 : 0.55); if (x + a > w + 0.5) { n++; x = 0; } x += a; } } return n; }
const inner = (e) => ({ w: (e.vert ? e.h - 2 * (e.py || 0) : e.w - 2 * (e.px || 0)) - (e.mark ? 23 : 0), h: e.vert ? e.w - 2 * (e.px || 0) : e.h - 2 * (e.py || 0) });
/** 字多了：能長高的先長高，不能再長就讓字小一點。need＝需要多高 */
export function settle(e, need = roughLines(e.text, inner(e).w, e.size) * e.lh) {
  if (e.vert) return need > inner(e).h ? { ...e, fit: 1 } : e;
  const pad = 2 * (e.py || 0), base = e.h0 || e.h, all = need + pad;
  if (!e.role && !e.d) return { ...e, h: Math.max(e.lh + pad, all) };                 // 自己加的文字框：剛好包住字
  const max = e.grow ? Math.max(base, e.grow - e.y) : base; if (all <= base) return e.h === base ? e : { ...e, h: base };
  return { ...e, ...(e.grow && { h0: base, h: Math.min(max, all) }), ...(all > max && { fit: 1 }) };
}
/** 字最多縮到這麼小，再小就不好讀了 */
export const TIGHT = 0.79;
/** 這一格最多能長到多高（不含內距） */
export const roomOf = (e) => (e.grow ? Math.max(e.h0 || e.h, e.grow - e.y) : e.h0 || e.h) - 2 * (e.py || 0);
const roughFits = (e) => roughLines(e.text, inner(e).w, e.size * TIGHT) * e.lh * TIGHT <= (e.vert ? inner(e).h : roomOf(e)) + 2;
/** 縮小了還是放不下 */
export const isFull = (e) => !!e.text && !roughFits(e);
/** 切成放得下的和剩下的，盡量切在一句話後面 */
export function cutText(text, fits) {
  if (fits(text)) return [text, '']; let lo = 0, hi = text.length; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (fits(text.slice(0, m))) lo = m; else hi = m - 1; }
  const part = text.slice(0, lo), nice = Math.max(...['\n', '。', '！', '？', '!', '?'].map((c) => part.lastIndexOf(c))), at = nice > lo - 60 && nice > 0 ? nice + 1 : Math.max(1, lo); return [text.slice(0, at).replace(/\n+$/, ''), text.slice(at).replace(/^\n+/, '')];
}
/** 一格寫滿了：後面的字接到新的一頁，還是放不下就再接。回傳最後那一頁，沒有滿就回傳 null */
export function spill(page, id, fits = roughFits) {
  const e = page.elements.find((x) => x.id === id); if (!e?.text) return null; const [head, tail] = cutText(e.text, (text) => fits({ ...e, text })); if (!tail) return null; const kept = head.split('\n').length, late = (e.done || []).filter((i) => i >= kept).map((i) => i - kept);
  return store.tx('接到下一頁', () => {
    savePage(page, { elements: setEl(page, id, settle({ ...e, text: head, ...(e.done && { done: e.done.filter((i) => i < kept) }) })) }); let rest = tail, last = null;
    for (let n = 0; rest && n < 60; n++) { const next = addPage(page.date, page.layout || undefined, { bookId: page.bookId, paper: page.paper }), box = next.elements.find((x) => x.t === 'text' && x.role === e.role) || mainText(next), [now, more] = box ? cutText(rest, (text) => fits({ ...box, text })) : [rest, '']; const done = savePage(next, { elements: box ? setEl(next, box.id, settle({ ...box, text: now, ...(!n && late.length && { done: late }) })) : appendText(next, now) }); last = done; rest = more; }
    return last;
  });
}
const MAIN = ['body', 'list', 'note', 'n1', 't1'];
/** 沒指定寫在哪裡時，寫在這一格 */
export function mainText(page) {
  const list = (page.elements || []).filter((e) => e.t === 'text' && e.role), day = page.date && list.find((e) => e.role === 'day' + weekday(page.date));
  return day || MAIN.map((r) => list.find((e) => e.role === r)).find(Boolean) || list.filter((e) => !e.mark).sort((a, b) => b.w * b.h - a.w * a.h)[0] || null;
}
/** 把一段字接在後面。回傳新的 elements；這一頁沒有寫字的地方就加一個文字框 */
export function appendText(page, text, role) {
  const e = (role && page.elements.find((x) => x.t === 'text' && x.role === role)) || mainText(page), s = styleOf(page.style);
  if (!e) return [...page.elements, settle({ id: elId(), t: 'text', x: 40, y: 380, w: 320, h: 40, text, font: s.pen, size: 15, lh: 26, color: s.ink })];
  return page.elements.map((x) => (x.id === e.id ? settle({ ...x, text: [x.text, text].filter(Boolean).join('\n') }) : x));
}

// ---------- 換版型：字和照片跟著搬 ----------
const RATE = ['stars', 'hearts', 'leaves', 'cups', 'rounds'], clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => (Array.isArray(v) ? v.length : v && Object.keys(v).length)));
const pic = ({ blob, poster, iw, ih, cap, look, fit, was }) => ({ blob, poster, iw, ih, ...(was && { was }), ...(cap && { cap }), ...(look && { look }), ...(fit && { fit }) });
function contentOf(page) {
  const k = page.keep || {}, texts = { ...k.texts }, photos = [], cals = [...(k.cals || [])], cells = [...(k.cells || [])], tracks = [...(k.tracks || [])], done = {};
  for (const e of page.elements || []) {
    if (!e.role) continue;
    if (e.t === 'text' && e.text) { texts[e.role] = e.text; if (e.done?.length) done[e.role] = e.done; } else if (e.t === 'photo' && e.blob) photos.push(pic(e));
    else if (e.t === 'cal' && Object.keys(e.notes || {}).length) cals.unshift(e.notes); else if (e.t === 'table' && Object.values(e.cells || {}).some(Boolean)) cells.unshift({ look: e.look, n: e.cols?.length || 0, cells: e.cells });
    else if (e.t === 'track' && e.v) tracks.push({ k: e.k, v: e.v });
  }
  return { texts, done, photos: [...photos, ...(k.photos || [])], cals, cells, tracks };
}
const take = (list, fn) => { const i = list.findIndex(fn); return i < 0 ? null : list.splice(i, 1)[0]; };
// 隨手貼上去的照片也搬進空的照片位置；記得原本貼在哪裡，換到沒有位置的版型時就放回去
const SPOT = ['x', 'y', 'w', 'h', 'r', 'frame'], spot = (e) => Object.fromEntries(SPOT.filter((k) => e[k] !== undefined).map((k) => [k, e[k]])), putBack = (p) => { const { was, ...x } = p; return { id: elId(), t: 'photo', ...x, ...was }; };
function pour(elements, page, loose = []) {
  const c = contentOf(page), left = { ...c.texts }, back = c.photos.filter((p) => p.was); c.photos = [...c.photos.filter((p) => !p.was), ...back, ...loose.map((e) => ({ ...pic(e), was: spot(e) }))];
  let out = elements.map((e) => {
    if (!e.role) return e;
    if (e.t === 'text' && left[e.role] !== undefined) { const text = left[e.role]; delete left[e.role]; return settle({ ...e, text, ...(c.done[e.role] && e.mark && { done: c.done[e.role] }) }); }
    if (e.t === 'photo') { const p = c.photos.shift(); return p ? { ...e, ...p } : e; }
    if (e.t === 'cal') { const notes = c.cals.shift(); return notes ? { ...e, notes } : e; }
    if (e.t === 'table') { const t = take(c.cells, (x) => x.look === e.look && x.n === (e.cols?.length || 0)); return t ? { ...e, cells: t.cells } : e; }
    if (e.t === 'track') { const t = take(c.tracks, (x) => x.k === e.k || (RATE.includes(x.k) && RATE.includes(e.k))); return t ? { ...e, v: t.v } : e; }
    return e;
  });
  // 新版型沒有那一格的字，接到主要那一格；連那一格都沒有就先收著
  const rest = Object.entries(left).filter(([r]) => r !== 'title').map((x) => x[1]), home = mainText({ elements: out, date: page.date });
  const lead = left.title !== undefined && home ? [left.title] : [];
  if (home && (lead.length || rest.length)) { out = out.map((e) => (e.id === home.id ? settle({ ...e, text: [...lead, e.text, ...rest].filter(Boolean).join('\n') }) : e)); for (const k of Object.keys(left)) delete left[k]; }
  return { elements: [...out, ...c.photos.filter((p) => p.was).map(putBack)], keep: clean({ texts: left, photos: c.photos.filter((p) => !p.was), cals: c.cals, cells: c.cells, tracks: c.tracks }) };
}
/** 換成別的版型（或自己的模板），回傳要存的欄位。自己貼上去的東西會留著 */
export function relayout(page, id) {
  const t = layoutOf(id) ? null : store.peek(id), next = t ? fromTemplate(t) : blankPage(id), own = (page.elements || []).filter((e) => !e.role && !e.d && !e.tpl), free = (e) => e.t === 'photo' && e.blob && !e.lock, slots = next.elements.some((e) => e.role && e.t === 'photo'), { elements, keep } = pour(next.elements, page, slots ? own.filter(free) : []), mine = slots ? own.filter((e) => !free(e)) : own;
  return { style: next.style, layout: next.layout, paper: next.paper, elements: [...elements, ...mine], keep: Object.keys(keep).length ? keep : null };
}
export const spareOf = (page) => ({ photos: page.keep?.photos || [], texts: Object.values(page.keep?.texts || {}) });

// ---------- 自己的模板 ----------
export const templates = () => store.all('jtemplate').slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
const fromTemplate = (t) => ({ style: t.style, layout: t.id, paper: t.paper, elements: t.elements.map((e) => ({ ...e, id: elId() })) });
/** 把一頁存成模板：字與照片變成空位；words＝連寫的字一起留 */
export function saveTemplate(page, title, { words = false } = {}) {
  let n = 0; const elements = page.elements.map((e) => {
    if (e.t === 'text' && !PRINTED(e)) { const { done, h0, ...x } = e; return words ? { ...x, ...(e.role ? {} : { role: 'x' + ++n }) } : { ...x, text: '', ...(h0 && { h: h0 }), ...(e.role ? {} : { role: 'x' + ++n, hint: (e.text || '寫字').split('\n')[0].slice(0, 12) }) }; }
    if (e.t === 'photo') { const { blob, poster, iw, ih, cap, fit, ...x } = e; return { ...x, role: 'photo' }; }
    if (e.t === 'cal') return { ...e, notes: {} }; if (e.t === 'table') return { ...e, cells: {} }; if (e.t === 'track') { const { v, ...x } = e; return x; }
    return e.role || e.d ? e : { ...e, tpl: 1 };                                       // 模板自帶的裝飾：換別的版型時跟著換掉
  });
  return store.create('jtemplate', { title: title || '我的版型', style: page.style, paper: page.paper, use: layoutOf(page.layout)?.use || 'note', elements }, { label: '存成模板' });
}

// ---------- 找 ----------
/** 有哪些標籤，常用的在前面 */
export function tagsUsed(pages = allPages()) { const m = new Map(); for (const p of pages) for (const t of p.tags || []) m.set(t, (m.get(t) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).map((x) => x[0]); }
export const validDate = (d) => (isDate(d) ? d : null);
export { LAYOUTS, STYLES, layoutOf, elId };
