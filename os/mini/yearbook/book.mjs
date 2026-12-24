// 一本回憶冊的資料：頁的順序、裝訂了沒、誰還沒看過、要拿去畫的樣子。
//   book { title 書名, data: { from, to, cover:{ c 布 l 版 f 字體 s 副標 p 照片 b 書腰 }, look 照片色調, 'p:編號' 一個跨頁, 'say:人' 寫給對方的那一頁, ask:{ by, at }, need:[誰要同意] } }，標記 agree
//   內容一改，伺服器就把別人的 agree 清掉，所以裝訂起來的一定是大家看過的樣子。
import { marks } from '../store.mjs';
import { time } from '../../social/kit.mjs';
import { paintSpread, templateOf, textOf, blankPage, bareSide } from './spread.mjs';
import { paintCover, paintBackCover, paintTitle, paintEnds, clothOf } from './cover.mjs';
import { spanText } from './compile.mjs';

export const pagesOf = (x) => Object.entries(x?.data || {}).filter(([k, v]) => k.startsWith('p:') && v?.t).map(([k, v]) => ({ ...v, id: k.slice(2) })).sort((a, b) => (a.z || 0) - (b.z || 0) || (a.id < b.id ? -1 : 1));
export const frozen = (app) => app.room.direct && app.room.info?.peer?.friend === false;
const people = (app) => app.room.people.map((p) => p.id);
export const agreed = (app, x) => marks(x, 'agree').map((m) => m.p).filter((p) => people(app).includes(p));
export const needs = (app, x) => (x.data.need || []).filter((p) => people(app).includes(p));
export const waitingFor = (app, x) => (x.data.ask ? needs(app, x).filter((p) => !agreed(app, x).includes(p)) : []);
/** 裝訂好了：送出之後，該看的人都同意了，而且至少兩個人 */
export const isBound = (app, x) => { if (!x?.data.ask) return false; const a = agreed(app, x); return a.length >= Math.min(2, people(app).length) && needs(app, x).every((p) => a.includes(p)); };
export const boundAt = (x) => Math.max(0, ...marks(x, 'agree').map((m) => m.at));
export const who = (app, p) => (p === app.me ? '我' : app.room.nameOf(p)), names = (app, ps) => ps.slice(0, 3).map((p) => app.room.nameOf(p)).join('、') + (ps.length > 3 ? '等 ' + ps.length + ' 個人' : '');
export function stateLine(app, x) { if (isBound(app, x)) return time.date(boundAt(x)) + '裝訂'; if (!x.data.ask) return '還在編'; const w = waitingFor(app, x); return w.includes(app.me) ? '等你看過，就可以裝訂' : w.length ? '等' + names(app, w) + '看過' : '再一個人看過，就可以裝訂'; }

/** 書的樣子：封面、扉頁、版權頁要的字都在這裡 */
export function lookOf(app, x) {
  const d = x.data, ps = [...app.room.people].sort((a, b) => (a.id < b.id ? -1 : 1));   // 兩個人看到的順序要一樣
  return { title: x.title || '回憶冊', cover: d.cover || {}, span: spanText(d.from, d.to), year: (d.to || '').slice(0, 4), names: ps.slice(0, 6).map((p) => p.nickname || app.room.nameOf(p.id)).join('、') + (ps.length > 6 ? '等 ' + ps.length + ' 人' : ''), cloth: clothOf(x), face: d.cover?.f || 'song', look: d.look || '', copies: ps.length, bound: isBound(app, x) ? time.dayKey(boundAt(x)) : '' };
}
/** 目次：有章名就列章名，沒有就列有標題的頁 */
export function tocOf(pages) { const at = (i) => 2 + i * 2, ch = pages.map((p, i) => [p, i]).filter(([p]) => p.t === 'chapter' && p.h); return (ch.length ? ch : pages.map((p, i) => [p, i]).filter(([p]) => p.h && ['trip', 'one', 'letter', 'grid'].includes(p.t))).slice(0, 14).map(([p, i]) => ({ name: p.h, no: at(i) })); }
/** 占多少位子：伺服器一本最多 60000 個位元組 */
export const weight = (d) => { const s = JSON.stringify(d || {}); return new TextEncoder().encode(s).length + (s.match(/[:,]/g) || []).length; };
export const FULL = 57500;

/** 翻頁用的一本書：0 封面、1 蝴蝶頁和扉頁、中間是內容、再來一面蝴蝶頁、最後封底 */
export class Bound {
  constructor(app, get, { edit = false } = {}) { Object.assign(this, { app, get, edit }); this.memo = null; }
  get x() { return this.get(); }
  #read() { const x = this.x; if (this.memo?.x === x && this.memo.edit === this.edit) return this.memo; const all = pagesOf(x), say = (id) => x.data['say:' + id], pages = this.edit ? all : all.filter((p) => !blankPage(p, { say, toc: tocOf(all) })), st = lookOf(this.app, x); return (this.memo = { x, edit: this.edit, pages, st, toc: tocOf(pages), coat: JSON.stringify([st.title, st.cover, st.span, st.names, st.year]) }); }
  get pages() { return this.#read().pages; } get st() { return this.#read().st; }
  count() { return this.pages.length + 4; }
  face(i) { return i <= 0 ? 'front' : i >= this.count() - 1 ? 'back' : 'open'; }
  /** 第 i 個跨頁是哪一頁內容（封面、蝴蝶頁沒有） */
  page(i) { return this.pages[i - 2] || null; }
  /** 一次看一頁時可以跳過的那一面 */
  bare(i, side) { const p = this.page(i); return p ? bareSide(p, this.edit) === side : i === this.count() - 2 && side === 1; }
  at(id) { const i = this.pages.findIndex((p) => p.id === id); return i < 0 ? -1 : i + 2; }
  no(i) { return 2 + (i - 2) * 2; }
  opts(p, i) { const x = this.x, app = this.app; return { no: this.no(i), edit: this.edit, toc: p.t === 'index' ? this.#read().toc : null, say: (id) => x.data['say:' + id], who: (id) => { const q = app.room.person(id); return { name: q.nickname || app.room.nameOf(id), me: id === app.me }; } }; }
  sig(i) { const m = this.#read(), p = this.page(i); if (!p) return 'c' + m.coat; const { id, z, ...rest } = p; void id; void z; return JSON.stringify([rest, m.st.cloth, m.st.face, m.st.look, this.no(i), this.edit]) + (p.t === 'index' ? JSON.stringify(m.toc) : '') + (p.t === 'faces' ? JSON.stringify((p.who || []).map((q) => [m.x.data['say:' + q], this.opts(p, i).who(q).name])) : '') + (p.t === 'end' ? JSON.stringify(m.st) : ''); }
  async paint(i, px) {
    const st = this.st, n = this.count(), p = this.page(i); if (i === 0) return paintCover(st, { px: px / 2 }); if (i === n - 1) return paintBackCover(st, { px: px / 2 }); if (i === 1) return paintTitle(st, { px }); if (i === n - 2) return paintEnds(st, { px }); if (!p) return null;
    return paintSpread(p.t === 'end' ? { ...p, d: st.bound } : p, st, { px, ...this.opts(p, i) });
  }
  text(i) { const st = this.st, p = this.page(i); return i === 0 ? st.title + '，' + st.span : i === 1 ? st.title + '，' + st.names : p ? textOf(p, st, this.opts(p, i)) : ''; }
  chapter(i) { for (let k = i; k >= 2; k--) { const p = this.page(k); if (p?.t === 'chapter') return p.h || ''; } return ''; }
  label(i, side, both) { const n = this.count(), a = this.no(i); return i === 0 ? '封面' : i === n - 1 ? '封底' : i === 1 ? '扉頁' : i === n - 2 ? '蝴蝶頁' : both ? '第 ' + a + '、' + (a + 1) + ' 頁' : '第 ' + (a + side) + ' 頁'; }
  name(i) { const p = this.page(i); return p ? p.h || templateOf(p.t).name : this.label(i, 0, true); }
}
