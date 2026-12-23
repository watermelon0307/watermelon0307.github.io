// 一份簡報能做的事：新增、存檔、搬動投影片、分節、換版型。畫面和工具都呼叫這裡，結果才會一樣。
import { store } from '../../core/store.mjs';
import { newSlide, copySlide, metaOf, norm, slim, adapt, LAYOUTS } from './model.mjs';
import { toFree, toPlain } from './scene.mjs';

export const KIND = 'slides';
export const deckOf = (id) => { const o = store.get(id); return o && o.kind === KIND && !o.deletedAt ? o : null; };
export const allDecks = () => store.all(KIND);
export function createDeck({ title = '', slides, ratio = '16:9', look = { theme: 'cream' }, ...more } = {}, opts = {}) {
  const list = slides?.length ? slides : [newSlide('cover', { title })]; return store.create(KIND, { title: title || '', slides: list, ratio, look, ...metaOf(list), ...more }, { label: '新增簡報', ...opts });
}
export function saveSlides(id, slides, opts = {}) { const o = store.peek(id); if (!o || slides === o.slides) return o; return store.update(id, { slides, ...metaOf(slides) }, { label: '改投影片', ...opts }); }
/** 改其中一張。fn(slide) → 新的 slide */
export function editSlide(id, sid, fn, opts) { const o = store.peek(id); if (!o) return null; const slides = o.slides.map((s) => (s.id === sid ? fn(s) : s)); return saveSlides(id, slides.some((s, i) => s !== o.slides[i]) ? slides : o.slides, opts); }

export function insertSlides(id, list, at, opts) { const o = store.peek(id), k = Math.max(0, Math.min(at ?? o.slides.length, o.slides.length)); saveSlides(id, [...o.slides.slice(0, k), ...list, ...o.slides.slice(k)], { label: list.length > 1 ? `新增 ${list.length} 張投影片` : '新增投影片', ...opts }); return k; }
export function duplicate(id, sid) { const o = store.peek(id), i = o.slides.findIndex((s) => s.id === sid); if (i < 0) return i; const c = copySlide(o.slides[i]); delete c.sec; insertSlides(id, [c], i + 1, { label: '複製投影片' }); return i + 1; }
/** 刪掉的那張如果是一節的開頭，把節名交給下一張 */
export function removeSlides(id, ids) {
  const o = store.peek(id), gone = new Set(ids), out = []; let carry = '';
  o.slides.forEach((s) => { if (gone.has(s.id)) { if (s.sec) carry = s.sec; return; } if (s.sec) carry = ''; out.push(carry ? { ...s, sec: carry } : s); carry = ''; });
  if (!out.length) out.push(newSlide('cover', { title: o.title })); return saveSlides(id, out, { label: ids.length > 1 ? `刪除 ${ids.length} 張投影片` : '刪除投影片' });
}
/** 把一張搬到第 to 個位置（to 是拿掉它之後的位置）。節名跟著節走，不跟著那張跑 */
export function moveSlide(slides, sid, to) {
  const from = slides.findIndex((s) => s.id === sid); if (from < 0) return slides;
  const names = []; let cur = ''; slides.forEach((s, i) => { if (s.sec) cur = s.sec + '\u0000' + i; names[i] = cur; });
  const rows = slides.map((s, i) => ({ s, sec: names[i] })), [mv] = rows.splice(from, 1); mv.sec = rows[Math.max(0, to - 1)]?.sec ?? ''; if (to <= 0) mv.sec = rows[0]?.sec && from !== 0 ? '' : mv.sec; rows.splice(Math.max(0, to), 0, mv);
  let last = ''; return rows.map(({ s, sec }) => { const start = sec && sec !== last; last = sec; const name = start ? sec.split('\u0000')[0] : ''; if ((s.sec || '') === name) return s; const n = { ...s }; if (name) n.sec = name; else delete n.sec; return n; });
}
export const setSection = (id, sid, name) => editSlide(id, sid, (s) => { const n = { ...s }; if (name) n.sec = name; else delete n.sec; return n; }, { label: name ? '分節' : '取消分節' });

/** 換版型：自由排列要知道每樣東西的位置，其他的照內容搬 */
export function withLayout(deck, i, lay) { const s = deck.slides[i]; if (lay === s.lay) return s; if (lay === 'free') return toFree(deck, i); return adapt(s, lay, { freeToPlain: toPlain }); }
export function setLayout(id, sid, lay) { const o = store.peek(id), i = o.slides.findIndex((s) => s.id === sid); if (i < 0) return; editSlide(id, sid, () => withLayout(o, i, lay), { label: `換成${LAYOUTS.find((l) => l.id === lay)?.name || '別的版型'}` }); }

/** 換成別的比例時，自由排列的東西一起等比例縮放並置中 */
export function setRatio(id, ratio, sizeOf) {
  const o = store.peek(id), a = sizeOf(o.ratio), b = sizeOf(ratio), k = Math.min(b.w / a.w, b.h / a.h), dx = (b.w - a.w * k) / 2, dy = (b.h - a.h * k) / 2, r = (n) => Math.round(n * 10) / 10;
  const slides = o.slides.map((s) => (s.els?.length ? { ...s, els: s.els.map((e) => ({ ...e, ...(e.k === 'line' ? { x1: r(e.x1 * k + dx), y1: r(e.y1 * k + dy), x2: r(e.x2 * k + dx), y2: r(e.y2 * k + dy) } : { x: r(e.x * k + dx), y: r(e.y * k + dy), w: r(e.w * k), h: r(e.h * k) }), ...(e.size ? { size: r(e.size * k) } : {}) })) } : s));
  store.update(id, { ratio, slides }, { label: '換比例' });
}
export const setLook = (id, patch, opts) => { const o = store.peek(id), look = { ...o.look, ...patch }; for (const k of Object.keys(look)) if (look[k] === '' || look[k] == null) delete look[k]; store.update(id, { look }, { label: '換主題', ...opts }); };
export { norm, slim };
