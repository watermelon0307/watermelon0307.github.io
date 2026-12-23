// 共享資料庫的一格：怎麼顯示、怎麼改。表格、卡片、整列的頁面都用同一套。
//   show(row, col, ctx, { big, bare, mini })  → 這一格裡面的節點（big 整列頁、bare 不寫單位、mini 縮圖）
//   new Dock(app, v, o)           → 底下的編輯條：點一格就換成那一格的輸入，不用開面板、看得到上下文
import { h, icon, iconBtn, btn, avatar, chips, pic } from '../social/kit.mjs';
import { blobURL, putBlob, pickPhotos } from '../social/media.mjs';
import { pickPeople } from './parts.mjs';
import * as M from './table-model.mjs';

const star = (n, big) => h('span.tb-stars', { class: big && 'big', role: 'img', 'aria-label': n + ' 顆星' }, [1, 2, 3, 4, 5].map((i) => icon('star', { class: i <= n ? 'fill' : 'dim' })));
export const thumb = (id, o = {}) => pic(() => blobURL(id), { key: 'p' + id, class: 'tb-thumb', ...o });
export function show(row, col, ctx, { big = false, bare = false, mini = false } = {}) {
  const v = col.t === 'calc' ? M.calc(row, col, ctx) : M.raw(row, col);
  if (col.t === 'check') return h('span.so-check.sq', { class: v && 'on' }, icon('check'));
  if (M.isEmpty(v)) return null;
  switch (col.t) {
    case 'num': case 'calc': return h('span.tb-num', M.num(v, bare && col.f !== '%' ? { ...col, f: '' } : col));
    case 'date': return h('span.so-clip', mini ? M.dateText(v).replace(/（.*/, '') : M.dateText(v));
    case 'pick': { const o = col.opts?.[v]; return o ? h('span.so-tag', { class: o.t }, h('span.so-clip', o.n)) : null; }
    case 'tags': return h('span.tb-tags', { class: big && 'wrap' }, (Array.isArray(v) ? v : []).map((x) => col.opts?.[x] && h('span.so-tag', { key: x, class: col.opts[x].t }, h('span.so-clip', col.opts[x].n))));
    case 'who': { const ids = [].concat(v); return big ? h('span.tb-who', ids.map((x) => h('span', { key: x }, avatar(ctx.person(x), 26), h('span.so-clip', { 'data-no-hans': '' }, ctx.people(x))))) : h('span.so-avs', { style: { '--d': '26px' } }, ids.slice(0, 3).map((x) => avatar(ctx.person(x), 26))); }
    case 'pic': return big ? null : h('span.tb-pics', v.slice(0, 2).map((id) => thumb(id)), v.length > 2 && h('small', '+' + (v.length - 2)));
    case 'stars': return star(v, big);
    case 'link': return h('span.tb-link', icon('link', 14), h('span.so-clip', M.linkText(v)));
    default: return h(big ? 'span.tb-long' : 'span.so-clip', { 'data-no-hans': col.t === 'text' ? '' : undefined }, M.text(row, col, ctx));
  }
}
/** 小算式也收：90*3、1200+80 */
function readMath(t) {
  const n = M.readNum(t); if (n != null) return n;
  const list = String(t).replace(/[×xX＊]/g, '*').replace(/[÷／]/g, '/').replace(/[−－]/g, '-').replace(/[,，\s]/g, '').match(/\d+(?:\.\d+)?|[-+*/()]|./g) || [];
  return M.evaluate(list.map((x) => (/^\d/.test(x) ? +x : x)), () => null);
}

// 一次改一格。文字、數字先放在草稿，離開這一格才存；選項、日期、人一點就存。
export class Dock {
  /** o: { sheet(), row(id), ctx(), order() 列的順序, onmove(rowId, colId), onrow(id), onclose(), live, full } */
  constructor(app, v, o) { Object.assign(this, { app, v, o, at: null }); }
  get col() { return this.at && this.o.ctx().map.get(this.at.col); }
  get row() { return this.at && this.o.row(this.at.row); }

  open(row, col) {
    if (this.at?.row === row && this.at.col === col) { this.box?.querySelector('input,textarea')?.focus({ preventScroll: true }); return; }
    this.commit(); this.at = { row, col }; this.begin(); this.o.live?.say({ c: row + ':' + col }); this.draw(); this.o.onmove?.(row, col);
    if (['text', 'num', 'link'].includes(this.col?.t)) { const i = this.box.querySelector('input,textarea'); i?.focus({ preventScroll: true }); i?.select?.(); } else if (document.activeElement?.matches?.('input,textarea')) document.activeElement.blur();
  }
  begin() { const r = this.row, c = this.col; if (!r || !c) return; const v = M.raw(r, c); this.from = JSON.stringify(v ?? null); this.draft = this.first = c.t === 'num' ? (v == null ? '' : String(v)) : ['text', 'link'].includes(c.t) ? v || '' : null; this.adding = ''; }
  /** 草稿存起來。回傳 false＝寫的東西不能用，先留在這一格 */
  commit() {
    const r = this.row, c = this.col; if (!r || !c || this.draft == null || this.draft === this.first) return true; let v = this.draft.trim();
    if (c.t === 'num' && v) { v = readMath(v); if (v == null) { this.app.toast('「' + this.draft.trim().slice(0, 12) + '」不是數字，這一格沒有改。'); this.draft = this.first; return false; } }
    if (c.t === 'link' && v) { v = M.okLink(v); if (!v) { this.app.toast('這不是網址，這一格沒有改。'); this.draft = this.first; return false; } }
    if (c.id === M.TITLE) v = v.replace(/\s+/g, ' ');
    this.first = this.draft; this.put(v); return true;
  }
  put(v) { const r = this.row, c = this.col; if (!r || !c) return; this.from = JSON.stringify(M.isEmpty(v) ? null : v); this.o.save(r, M.patchOf(c, v)); }
  close() { this.commit(); if (!this.at) return; this.at = null; this.o.live?.say(null); this.o.onclose?.(); }
  /** 換到旁邊那一欄；到底了就到下一列的第一欄 */
  move(d) {
    const { cols } = this.o.ctx(), list = cols.filter((c) => c.t !== 'calc' && !this.o.hidden?.(c.id)), i = list.findIndex((c) => c.id === this.at.col), j = i + d;
    if (list[j]) { this.open(this.at.row, list[j].id); return; }
    const rows = this.o.order?.() || [], k = rows.indexOf(this.at.row) + d; if (rows[k]) this.open(rows[k], (d > 0 ? list[0] : list[list.length - 1]).id); else this.close();
  }

  draw() {
    const r = this.row, c = this.col; if (!this.at) return null; if (!r || !c) { this.at = null; this.o.live?.say(null); this.o.onclose?.(); return null; }
    const now = JSON.stringify(M.raw(r, c) ?? null), theirs = now !== this.from && this.draft != null && r.editor !== this.app.me && this.draft !== this.first;
    if (now !== this.from && !theirs) { const keep = this.draft !== this.first; this.from = now; if (!keep) { const v = M.raw(r, c); this.draft = this.first = c.t === 'num' ? (v == null ? '' : String(v)) : ['text', 'link'].includes(c.t) ? v || '' : null; } }
    const top = h('div.tb-dock-h', iconBtn('chevron-left', '前一格', () => this.move(-1)), h('div.tb-dock-t', h('b.so-clip', c.n), !this.o.full && c.id !== M.TITLE && h('span.so-clip', { 'data-no-hans': '' }, r.title || '還沒取名字')), iconBtn('chevron-right', '後一格', () => this.move(1)), !this.o.full && btn('整列', () => { this.close(); this.o.onrow(r.id); }, { small: true, kind: 'soft', class: 'fit' }), iconBtn('check', '好了', () => this.close(), { class: 'ok' }));
    const box = h('div.tb-dock', { key: 'dock' }, top, theirs && h('p.tb-theirs', h('span.so-clip2', this.app.room.nameOf(r.editor) + '剛剛把這格改成「' + (M.text(r, c, this.o.ctx()) || '空的') + '」'), h('button', { onclick: () => { this.begin(); this.draw(); } }, '用新的')), h('div.tb-dock-b', { key: this.at.row + this.at.col }, this.editor(r, c)));
    this.v.el.classList.add('editing'); this.v.foot(box); this.box = this.v.f; return box;
  }
  editor(r, c) {
    const ctx = this.o.ctx(), v = M.raw(r, c), typed = (o) => ({ value: this.draft, 'aria-label': c.n, autocomplete: 'off', oninput: (e) => { this.draft = e.currentTarget.value; }, onblur: () => this.commit(), onkeydown: (e) => { if (e.isComposing) return; if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.move(1); } else if (e.key === 'Tab') { e.preventDefault(); this.move(e.shiftKey ? -1 : 1); } else if (e.key === 'Escape') { e.stopPropagation(); this.draft = this.first; this.close(); } }, ...o });
    const set = (x) => { this.put(x); this.draw(); };
    switch (c.t) {
      case 'text': { const fit = (el) => { el.style.height = 'auto'; el.style.height = Math.min(132, el.scrollHeight) + 'px'; }, o = typed({ rows: 1, maxlength: c.id === M.TITLE ? 120 : 2000, enterkeyhint: 'next', placeholder: c.id === M.TITLE ? '名字' : '寫在這裡', ref: (el) => requestAnimationFrame(() => el.isConnected && fit(el)) }), was = o.oninput; o.oninput = (e) => { was(e); fit(e.currentTarget); }; return h('textarea.tb-in', o); }
      case 'num': return h('div.tb-line', c.f && c.f !== '%' && h('span.tb-unit', c.f), h('input.tb-in.num', typed({ inputmode: 'decimal', enterkeyhint: 'next', placeholder: '0', maxlength: 40 })), c.f === '%' && h('span.tb-unit', '%'), btn('±', () => { this.draft = /^\s*[-−]/.test(this.draft) ? this.draft.replace(/^\s*[-−]/, '') : '-' + this.draft; const i = this.box.querySelector('input'); i.value = this.draft; i.focus(); }, { small: true, label: '變成負的或正的', class: 'fit' }));
      case 'link': return h('div.tb-line', h('input.tb-in', typed({ type: 'url', inputmode: 'url', enterkeyhint: 'next', placeholder: '貼上網址', maxlength: 1000, 'data-no-hans': '' })), M.okLink(v) && h('a.so-btn.sm.fit', { href: M.okLink(v), target: '_blank', rel: 'noopener noreferrer' }, icon('external-link'), '打開'));
      case 'date': { const at = M.dateOf(v), t = v?.length > 10 ? v.slice(11) : '', d0 = new Date(ctx.now), day = (n) => M.dayStr(new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + n)), sat = day((6 - d0.getDay() + 7) % 7), put = (d, tt = t) => set(d ? d + (tt ? 'T' + tt : '') : null), cur = at ? v.slice(0, 10) : '';
        return [h('div.tb-line', h('input.tb-in', { type: 'date', value: cur, 'aria-label': c.n, onchange: (e) => { if (e.currentTarget.value || cur) put(e.currentTarget.value); } }), (c.m || t) && h('input.tb-in.time', { type: 'time', value: t, 'aria-label': '幾點', onchange: (e) => { if (cur) put(cur, e.currentTarget.value); } })), chips([[day(0), '今天'], [day(1), '明天'], [sat, '這週六'], ['', '空的']], cur, (x) => put(x), { line: true, label: '常用日期' })]; }
      case 'pick': case 'tags': { const many = c.t === 'tags', on = many ? v || [] : v ? [v] : [], add = async () => { const n = this.adding.trim().slice(0, 24); if (!n) return; const old = M.options(c).find((o) => o.n === n), id = old?.id || M.sid(3); if (!old) this.o.option(c, id, { n, t: 't' + (M.options(c).length % 8), o: Math.max(-1, ...M.options(c).map((o) => o.o ?? 0)) + 1 }); this.adding = ''; const box = this.box?.querySelector('.tb-newopt input'); if (box) box.value = ''; set(many ? [...new Set([...on, id])] : id); };
        return h('div.tb-opts', M.options(c).map((o) => { const has = on.includes(o.id); return h('button.so-chip', { key: o.id, class: [o.t, 'toned'], role: many ? 'checkbox' : 'radio', 'aria-checked': has, onclick: () => set(many ? (has ? on.filter((x) => x !== o.id) : [...on, o.id]) : has ? null : o.id) }, has && icon('check'), h('span.so-clip', o.n)); }),
          M.options(c).length < 60 && h('span.tb-newopt', { key: 'new' }, icon('plus', 15), h('input', { value: this.adding, placeholder: '新的選項', 'aria-label': '新的選項', maxlength: 24, enterkeyhint: 'done', autocomplete: 'off', oninput: (e) => { this.adding = e.currentTarget.value; }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } }, onblur: () => add() }))); }
      case 'who': return pickPeople(this.app.room, [].concat(v || []), (ids) => set(ids));
      case 'stars': return h('div.tb-rate', [1, 2, 3, 4, 5].map((i) => h('button', { key: i, 'aria-label': i + ' 顆星', 'aria-pressed': v === i, class: i <= (v || 0) && 'on', onclick: () => set(v === i ? null : i) }, icon('star', i <= (v || 0) ? 'fill' : ''))));
      case 'check': return h('div.tb-line', btn(v ? '勾了' : '還沒勾', () => set(!v), { icon: 'check', kind: v ? 'soft' : 'ghost' }));
      case 'pic': return h('div.tb-picks', (v || []).map((id) => h('span', { key: id }, thumb(id, { onclick: () => this.app.stage.viewer((v || []).map((x) => ({ src: () => blobURL(x) })), v.indexOf(id)) }), h('button', { 'aria-label': '拿掉這張', onclick: () => set(v.filter((x) => x !== id)) }, icon('x', 15)))), (v || []).length < 12 && h('button.tb-addpic', { key: 'add', onclick: this.app.run(async () => { const at = this.at, got = await pickPhotos({ multi: true, max: 12 - (v || []).length, side: 1400, bytes: 480000 }); if (!got.length) return; const ids = []; for (const p of got) ids.push(await putBlob(this.app.room.id, p.data, p.name)); const row = this.o.row(at.row); if (!row) return; this.o.save(row, { data: { [c.id]: [...(row.data[c.id] || []), ...ids].slice(0, 12) } }); if (this.at === at) { this.from = JSON.stringify(M.raw(this.row, c) ?? null); this.draw(); } }) }, icon('image-plus'), '放圖片'));
      case 'calc': return h('div.tb-line', h('p.tb-formula', M.formula(c.e, ctx.map) || '還沒有算式'), btn('改算式', () => this.o.oncol(c.id), { small: true, class: 'fit' }));
    }
    return null;
  }
}
