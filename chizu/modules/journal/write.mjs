// 在紙上寫字：點哪一格就在原位打開輸入框。寫的時候畫面跟著排，停一下或離開才存。
import { html, useState, useRef, useLayoutEffect, useEffect } from '../../core/lib.mjs';
import { IconBtn, Btn, cx, menu, prompt, pickDate, pickFiles, lightbox, toast, useTalk } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { modelOf, boxStyle, textStyle, FILTERS } from './page.mjs';
import { paperUnder } from './dusk.mjs';
import { frameGeo } from './tapes.mjs';
import { styleOf, faceList } from './styles.mjs';
import { settle, setEl, setMood, setSky, savePage, spill, roomOf, TIGHT } from './data.mjs';
import { tapTrack, calMonth } from './model.mjs';
import { keepPhotos, placePhotos } from './photos.mjs';

const MARK = 23;                                                                       // 清單記號佔的寬度，和 paper.css 的 .jn-li 一樣
const zoom = (size) => Math.max(1, 16.01 / size);                                      // iPhone 碰到小於 16px 的輸入框會放大整個畫面：字先用 16px，再整塊縮回去

/** 目前這一頁和怎麼存它。還沒存過的紙，第一次存的時候才變成真的一頁 */
export function usePage(page) {
  const now = useRef(page); now.current = page;
  const save = (patch, opts) => { const cur = (now.current.id && store.peek(now.current.id)) || now.current, p = typeof patch === 'function' ? patch(cur) : patch; if (p) now.current = savePage(cur, p, opts) || cur; return now.current; };
  return { page, save, peek: () => (now.current.id && store.peek(now.current.id)) || now.current };
}
/** 行數變了以後，打過勾的那幾行要跟著移 */
export function moveDone(done, was, now) {
  if (!done?.length) return done; const a = was.split('\n'), b = now.split('\n'); let p = 0, s = 0; while (p < a.length && p < b.length && a[p] === b[p]) p++; while (s < a.length - p && s < b.length - p && a.at(-1 - s) === b.at(-1 - s)) s++;
  return done.map((i) => (i < p ? i : i >= a.length - s ? i + b.length - a.length : a.length === b.length ? i : -1)).filter((i) => i >= 0);
}
const withText = (e, k, text, need) => (e.t === 'text' ? settle({ ...e, text, ...(e.done && { done: moveDone(e.done, e.text || '', text) }) }, need) : e.t === 'photo' ? { ...e, cap: text } : e.t === 'table' ? { ...e, cells: { ...e.cells, [k]: text } } : e);
/** 這一格的輸入框放哪裡、字長什麼樣子 */
function fieldOf(page, el, k) {
  if (el.t === 'text') return { box: [0, 0, el.w, el.h], t: el, text: el.text || '', list: !!el.mark, one: el.role === 'title' || (el.fit && el.h < el.lh * 1.9) };
  const st = styleOf(page.style);
  if (el.t === 'photo') { const g = frameGeo(el.frame, el.w, el.h).cap; return g && { box: g, t: { font: el.capFont || st.pen, size: Math.min(14, g[3] * 0.5), lh: g[3], color: el.capColor || '#5B4A40', align: 'center' }, text: el.cap || '', one: true }; }
  if (el.t !== 'table') return null; const c = modelOf(el, page).cells.find((x) => x.k === k), lh = c && Math.min(c.lh || 18, c.box[3]); return c && { box: c.box, t: { font: st.pen, size: c.size, lh, color: el.color || st.ink, align: c.align || 'left', py: Math.max(0, (c.box[3] - lh) / 2) }, text: c.text, one: true };
}
function offsetAt(e) {
  const d = document, p = d.caretPositionFromPoint?.(e.clientX, e.clientY), r = p ? { n: p.offsetNode, o: p.offset } : ((x) => x && { n: x.startContainer, o: x.startOffset })(d.caretRangeFromPoint?.(e.clientX, e.clientY)), tx = r?.n?.nodeType === 3 && r.n.parentElement.closest('.jn-tx'); if (!tx || tx.classList.contains('is-hint')) return null;
  const li = r.n.parentElement.closest('.jn-li'); if (!li) return r.o; let n = r.o; for (let x = li.previousElementSibling; x; x = x.previousElementSibling) n += x.querySelector('span').textContent.replace('\u200b', '').length + 1; return n;
}

let ruler = null;
/** 這段字真的排出來有多高（不含內距）。改字級、拉寬的時候要用 */
export function tall(el) {
  if (el.vert) return undefined; if (!ruler) { ruler = document.createElement('div'); ruler.setAttribute('aria-hidden', 'true'); ruler.className = 'jn-ruler'; document.body.append(ruler); }
  const s = textStyle(el, {}); Object.assign(ruler.style, { fontFamily: s.fontFamily, fontWeight: s.fontWeight, fontStyle: s.fontStyle, letterSpacing: s.letterSpacing || 'normal', fontSize: el.size + 'px', lineHeight: el.lh + 'px', width: el.w - 2 * (el.px || 0) - (el.mark ? MARK : 0) + 'px' }); ruler.textContent = (el.text || '\u200b') + (el.text?.endsWith('\n') ? '\u200b' : ''); return ruler.offsetHeight;
}
/** 真的排出來放不放得下（字縮到還好讀的大小） */
export const fitsHere = (e) => e.vert || tall({ ...e, size: e.size * TIGHT, lh: e.lh * TIGHT }) <= roomOf(e) + 1;
/** 讓一頁可以寫。回傳要給 PageView 的東西：<PageView page=${w.page} writing=${w.at} ...${w.on}>${w.field}</PageView> */
export function useWriter({ page, save, peek }, { onPhoto } = {}) {
  const [at, setAt] = useState(null), [, draw] = useState(0), ta = useRef(), live = useRef(null), timer = useRef(0);
  const el = at && page.elements.find((e) => e.id === at.id), l = live.current, shown = el && l ? { ...page, elements: page.elements.map((e) => (e.id === at.id ? withText(e, at.k, l.text, l.need) : e)) } : page, cur = el && shown.elements.find((e) => e.id === at.id), fd = cur && fieldOf(shown, cur, at.k);
  const flush = () => { clearTimeout(timer.current); const v = live.current; if (!v || v.text === v.saved) return; v.saved = v.text; save((p) => ({ elements: p.elements.map((e) => (e.id === v.id ? withText(e, v.k, v.text, v.need) : e)) }), { label: '寫手帳', merge: `jn|${v.id}|${v.k ?? ''}` }); };
  const end = () => { const v = live.current; if (!v) return; flush(); live.current = null; setAt(null); if (!v.text.trim()) save((p) => (p.elements.some((e) => e.id === v.id && e.t === 'text' && !e.role && !e.d && !e.bg) ? { elements: p.elements.filter((e) => e.id !== v.id) } : null));
    // 寫滿了就接到下一頁，字才不會跑到紙外面
    const p = peek(), e = v.k === undefined && p.elements.find((x) => x.id === v.id); if (!p.id || !e || e.t !== 'text' || !e.role || !e.text || fitsHere(e)) return; const next = spill(p, e.id, fitsHere); if (next) toast('寫滿了，後面的接到下一頁', { undo: true }); return next;
  };
  const stop = () => { const next = end(); ta.current?.blur(); return next; };                                   // 只收尾不放開焦點的話，手機鍵盤會一直開著
  const type = (text) => { const v = live.current; if (!v) return; v.text = text; draw((n) => n + 1); clearTimeout(timer.current); timer.current = setTimeout(flush, 700); };
  const start = (id, k, off) => {
    const p = peek(), e = p.elements.find((x) => x.id === id), f = e && fieldOf(p, e, k); if (!f) return;
    if (e.vert) return void prompt({ title: e.hint || '寫字', value: e.text || '', multiline: true }).then((v) => v !== null && save((q) => ({ elements: q.elements.map((x) => (x.id === id ? settle({ ...x, text: v }) : x)) })));
    end(); const n = ta.current; live.current = { id, k, text: f.text, saved: f.text, was: f.text, q: 1 }; n.value = f.text; n.focus({ preventScroll: true }); const o = Math.min(off ?? f.text.length, f.text.length); n.setSelectionRange(o, o); setAt({ id, k }); setTimeout(see, 80); setTimeout(see, 420);
  };
  // 換到別頁、關掉分頁之前，把還沒存的先存起來
  const last = useRef(); last.current = flush; useEffect(() => { const f = () => last.current(); addEventListener('pagehide', f); document.addEventListener('visibilitychange', f); return () => { removeEventListener('pagehide', f); document.removeEventListener('visibilitychange', f); f(); }; }, []);
  // 真的排出來有多高，就讓那一格長多高
  useLayoutEffect(() => {
    const v = live.current, n = ta.current; if (!at || !v || !n || !fd) return; const q = +n.closest('.jn-page')?.querySelector(`[data-el="${at.id}"] .jn-tx`)?.style.getPropertyValue('--k') || 1, z = zoom(fd.t.size * q); n.style.height = '0px';
    const all = n.scrollHeight / z, need = q < 1 ? 9999 : all - 2 * (fd.t.py || 0); n.style.height = Math.max(fd.box[3], all) * z + 'px'; if (q !== v.q || Math.abs((v.need ?? -1) - need) > 0.6) { v.q = q; v.need = need; draw((x) => x + 1); }
  });
  /** 鍵盤打開時，讓正在寫的那一行看得到 */
  function see() {
    const v = live.current, n = ta.current, box = n?.closest('.cz-pb'); if (!v || !box) return; const tx = n.closest('.jn-page').querySelector(`[data-el="${v.id}"] .jn-tx`); let i = n.selectionEnd, r = null;
    if (tx) { const spots = tx.classList.contains('is-list') ? [...tx.querySelectorAll('.jn-lis .jn-li>span')] : [tx]; for (const s of spots) { const t = s.firstChild?.nodeType === 3 ? s.firstChild : s.querySelector?.('span')?.firstChild; const len = t ? t.data.replace('\u200b', '').length : 0; if (i <= len && t) { const g = document.createRange(); g.setStart(t, Math.min(i, t.length)); g.collapse(true); r = g.getBoundingClientRect(); break; } i -= len + 1; } }
    if (!r?.height) r = n.getBoundingClientRect(); const vv = visualViewport, b = box.getBoundingClientRect(), low = Math.min(b.bottom, vv ? vv.offsetTop + vv.height : innerHeight) - 74, high = b.top + 10, bottom = Math.min(r.bottom, r.top + 40); if (bottom > low) box.scrollTop += bottom - low + 14; else if (r.top < high) box.scrollTop -= high - r.top + 14;
  }
  /** Enter、Tab：表格裡走到隔壁那一格，一列寫完接下一列；其他的走到下一個能寫的地方 */
  const hop = (d) => {
    const v = live.current, p = peek(), el = p.elements.find((e) => e.id === v?.id); if (el?.t === 'table') { const c = modelOf(el, p).cells, n = c[c.findIndex((x) => x.k === v.k) + d]; return n ? start(el.id, n.k) : ta.current.blur(); }
    const list = p.elements.filter((e) => e.t === 'text' && e.role && !e.d && !e.hide && !e.vert).sort((a, b) => Math.round((a.y - b.y) / 14) || a.x - b.x), i = list.findIndex((e) => e.id === v?.id), n = list[i + d]; if (n) start(n.id); else ta.current.blur();
  };
  const key = (e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); e.stopPropagation(); ta.current.blur(); } else if (e.key === 'Tab') { e.preventDefault(); hop(e.shiftKey ? -1 : 1); } else if (e.key === 'Enter' && fd?.one) { e.preventDefault(); hop(1); } };
  /** 改正在寫的那一格的字型、大小、顏色 */
  const look = (patch) => { flush(); save((p) => ({ elements: setEl(p, at.id, patch) }), { label: '改字的樣子', merge: 'jnlook' + at.id }); if (live.current) live.current.need = undefined; };

  /** 點了月曆、表格、小格子裡的一格 */
  const cell = async (x, key, anchor) => {
    const p = peek(), id = x.id; if (x.t === 'table') return start(id, String(key));
    if (x.t === 'track') { const c = modelOf(x, p).cells.find((v) => String(v.k) === String(key)); if (!c) return; const r = tapTrack(x, c.k); if (r.page?.mood) return void setMood(p, r.page.mood); if (r.page?.sky) return void setSky(p, r.page.sky); if (!r.ask) return void save({ elements: setEl(p, id, r) }, { label: '點一格', merge: 'jntap' + id }); const d = await pickDate(anchor, x.to, { quick: false }); if (d !== undefined) save((q) => ({ elements: setEl(q, id, { to: d }) }), { label: '改倒數的日子' }); return; }
    const m = calMonth(x, p), v = await prompt({ title: `${+m.slice(5)} 月 ${key} 日`, value: x.notes?.[key] || '', placeholder: '這一天的事', multiline: true }); if (v !== null) save((q) => ({ elements: q.elements.map((o) => (o.id === id ? { ...o, notes: { ...o.notes, [key]: v.trim() } } : o)) }), { label: '寫月曆' });
  };
  const click = (e) => {
    const box = e.target.closest('[data-el]'); if (!box || !e.currentTarget.contains(box)) return; const p = peek(), id = box.dataset.el, x = p.elements.find((v) => v.id === id), chk = e.target.closest('[data-check]'), one = e.target.closest('[data-k]'); if (!x) return;
    if (chk) { const i = +chk.dataset.check, d = x.done || []; return void save({ elements: setEl(p, id, { done: d.includes(i) ? d.filter((n) => n !== i) : [...d, i] }) }, { label: '打勾' }); }
    if (one) return cell(x, one.dataset.k, one); if (x.t === 'photo') return x.blob && e.target.closest('[data-cap]') ? start(id, 'cap') : onPhoto ? onPhoto(x, box) : tapPhoto(x, box, { save, start });
    if (x.t === 'text') start(id, undefined, offsetAt(e) ?? undefined);
  };
  const talk = useTalk({ value: l?.text || '', set: (t) => { if (ta.current) ta.current.value = t; type(t); } });
  const q = l?.q || 1, z = fd ? zoom(fd.t.size * q) : 1, t = fd?.t, css = fd ? { ...textStyle(t, paperUnder(page, l.id)), writingMode: undefined, '--s': undefined, '--l': undefined, left: fd.box[0] + 'px', top: fd.box[1] + 'px', width: fd.box[2] * z + 'px', fontSize: t.size * q * z + 'px', lineHeight: t.lh * q * z + 'px', letterSpacing: t.ls ? t.ls * z + 'px' : 'normal', padding: `${(t.py || 0) * z}px ${(t.px || 0) * z}px`, paddingLeft: ((t.px || 0) + (fd.list ? MARK : 0)) * z + 'px', transform: `scale(${1 / z})` } : {};
  const field = html`<div class=${cx('jn-pen', at && 'is-on')} style=${cur ? boxStyle(cur) : {}}><textarea ref=${ta} style=${css} rows="1" tabindex=${at ? 0 : -1} aria-hidden=${!at} aria-label=${cur?.hint || '寫字'} spellcheck="false" onInput=${(e) => { type(e.target.value); requestAnimationFrame(see); }} onKeyDown=${key} onBlur=${() => end()} onPaste=${(e) => { const f = [...(e.clipboardData?.files || [])].filter((x) => x.type.startsWith('image/')); if (f.length) { e.preventDefault(); addFiles(f, { save, peek }); } }}></textarea></div>`;
  const full = !!cur?.fit && !!cur.role && at.k === undefined && !fitsHere(cur);
  return { page: shown, at: at && { id: at.id, k: at.k }, el: cur, full, field, start, cell, end: stop, look, talk, on: { onClick: click, onKeyDown: (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.jn-el[role=button]')) { e.preventDefault(); click(e); } } } };
}

// ---------- 照片 ----------
/** 存好幾張照片，放進版型的空位或貼在空的地方 */
export async function addFiles(files, { save, peek }, opts) {
  if (!files.length) return []; const many = files.length > 2 && toast(`正在放 ${files.length} 張照片…`, { ms: 60000 }), { ok, bad } = await keepPhotos(files); if (many) many();
  if (ok.length) save((p) => ({ elements: placePhotos(p, ok, opts) }), { label: ok.length > 1 ? `放 ${ok.length} 張照片` : '放照片' });
  if (bad.length) toast(bad[0] + (bad.length > 1 ? `（另外 ${bad.length - 1} 張也沒放進去）` : ''), { tone: 'bad' });
  const page = peek(), far = ok.find((x) => x.taken && x.taken !== page.date); if (ok.length && far && ok.every((x) => x.taken === far.taken)) toast(`這${ok.length > 1 ? '些' : '張'}照片是 ${+far.taken.slice(5, 7)}/${+far.taken.slice(8)} 拍的`, { action: { label: '翻到那天', run: () => import('../../core/router.mjs').then((m) => m.go('#/journal/' + far.taken)) } });
  return ok;
}
export const choosePhotos = async (api, opts) => addFiles(await pickFiles({ accept: 'image/*', multiple: true }), api, opts);
export async function bigPhoto(el) { const b = await blobs.blob(el.blob); if (!b) return toast('這張照片不在這台裝置上，先同步一次。'); const url = URL.createObjectURL(b); lightbox([{ src: url, title: el.cap || '' }]).done.then(() => URL.revokeObjectURL(url)); }
function tapPhoto(el, box, { save, start }) {
  const api = { save, peek: () => save((p) => null) }; if (!el.blob) return choosePhotos(api, { slot: el.id });
  const put = (patch, label) => save((p) => ({ elements: setEl(p, el.id, patch) }), { label });
  menu(box, [{ icon: 'maximize', label: '看大圖', run: () => bigPhoto(el) }, frameGeo(el.frame, el.w, el.h).cap && { icon: 'pencil-line', label: '寫一句', run: () => start(el.id, 'cap') }, { icon: 'image-plus', label: '換一張', run: async () => { const [f] = await pickFiles({ accept: 'image/*' }), r = f && (await keepPhotos([f])); if (r?.bad[0]) toast(r.bad[0], { tone: 'bad' }); if (r?.ok[0]) { const { taken, ...x } = r.ok[0]; put({ ...x, fit: undefined }, '換照片'); } } },
    { icon: 'swatch-book', label: '濾鏡', sub: FILTERS.map(([v, l]) => ({ label: l, checked: (el.look || '') === v, run: () => put({ look: v || undefined }, '改濾鏡') })) }, { icon: 'trash', label: '拿掉照片', danger: true, run: () => { save((p) => ({ elements: el.role ? setEl(p, el.id, { blob: null, poster: null, cap: '' }) : p.elements.filter((e) => e.id !== el.id) }), { label: '拿掉照片' }); toast('拿掉了', { undo: true }); } }]);
}

// ---------- 寫字時底下那一排 ----------
const keep = { onPointerDown: (e) => e.preventDefault(), onMouseDown: (e) => e.preventDefault() };      // 按這些鈕時輸入框不能失去焦點，不然鍵盤會收起來
export function PenBar({ pen, page, onNext }) {
  const [open, set] = useState(null), el = pen.el; if (!el) return null; const st = styleOf(page.style), words = el.t === 'text', tab = (v, n, l) => html`<${IconBtn} n=${n} label=${l} on=${open === v} onClick=${() => set(open === v ? null : v)} />`;
  return html`<div class="jn-bar" ...${keep}>${open === 'font' && words && html`<div class="jn-bar-row">${faceList().filter((f) => !f.en).map((f) => html`<button type="button" key=${f.id} class=${cx('jn-face', el.font === f.id && 'is-on')} style=${{ fontFamily: f.stack, fontWeight: f.weight }} onClick=${() => pen.look({ font: f.id })}>${f.name}</button>`)}</div>`}
    ${open === 'ink' && words && html`<div class="jn-bar-row">${st.inks.map((c) => html`<button type="button" key=${c} class=${cx('jn-ink', el.color === c && 'is-on')} style=${{ '--c': c }} aria-label="換這個顏色" onClick=${() => pen.look({ color: c })}></button>`)}</div>`}
    <div class="jn-bar-main">${words && html`${tab('font', 'a-large-small', '字體')}${tab('ink', 'palette', '顏色')}<${IconBtn} n="a-arrow-down" label="字小一點" onClick=${() => pen.look({ size: Math.max(9, el.size - 1) })} /><${IconBtn} n="a-arrow-up" label="字大一點" onClick=${() => pen.look({ size: Math.min(el.role === 'title' ? 60 : el.lh * 0.8, el.size + 1) })} />`}${pen.talk.can && html`<${IconBtn} n=${pen.talk.on ? 'circle-stop' : 'mic'} label=${pen.talk.on ? '說完了' : '用說的'} on=${pen.talk.on} onClick=${pen.talk.toggle} />`}<span class="sp"></span><${Btn} kind="soft" size="s" onClick=${() => { const n = pen.end(); if (n) onNext?.(n); }}>${pen.full && onNext ? '接到下一頁' : '寫好了'}</${Btn}></div></div>`;
}
