// 寫字的地方：一塊一塊的。正在打字的那一塊是真的輸入框（選字、游標都用系統的），其他的畫成排好版的樣子。
// 別人存了新的內容時，只換有變的那幾塊；我正在打的那一塊和游標不動。復原只退回自己改的，不動別人的。
import { h, icon, btn, avatar, finder, empty, field, input, paint } from '../../social/kit.mjs';
import { blobURL, putBlob, pick, shrink, save } from '../../social/media.mjs';
import { read, write, one, numbers, words, plain, key, inline, okURL, LISTS, TEXTS, DEEP } from './md.mjs';
import { merge, adopt, carry, diff } from './merge.mjs';
import { block, settled } from './look.mjs';
import { book } from './tree.mjs';
import { BEAT } from './session.mjs';
import { marksAt, type, rename } from './page.mjs';
import { titleOf, tint } from './index.mjs';

let serial = 0; const tag = (b) => ({ ...b, k: 'k' + ++serial }), blankLine = () => tag({ t: 'p', s: '' });
const EMPTY = { p: '寫點什麼，或按 / 加東西', h: '小標', li: '清單', ol: '清單', todo: '要做的事', q: '引用', code: '程式碼' };
const SHORT = [[/^[#＃] $/, { t: 'h', n: 1 }], [/^[#＃]{2} $/, { t: 'h', n: 2 }], [/^[#＃]{3} $/, { t: 'h', n: 3 }], [/^[-*+•・－] $/, { t: 'li' }], [/^\d{1,3}[.)、．] $/, { t: 'ol' }], [/^(?:[-*] )?(?:\[ ?\]|【 ?】|□) $/, { t: 'todo' }], [/^[>＞] $/, { t: 'q' }], [/^```$/, { t: 'code', lang: '' }], [/^(?:---|－－－|———)$/, { t: 'hr' }]];
/** 插入選單：打 / 或按 ＋ */
const ADD = [['h1', '大標', 'heading', { t: 'h', n: 1 }], ['h2', '小標', 'type', { t: 'h', n: 2 }], ['li', '清單', 'list', { t: 'li' }], ['ol', '編號', 'list-ordered', { t: 'ol' }], ['todo', '打勾', 'square-check', { t: 'todo' }], ['q', '引用', 'quote', { t: 'q' }], ['img', '圖片', 'image', 'img'], ['table', '表格', 'table', 'table'], ['wiki', '連到一頁', 'link', 'wiki'], ['hr', '分隔線', 'minus', { t: 'hr' }], ['code', '程式碼', 'code', { t: 'code', lang: '' }], ['p', '一般文字', 'align-left', { t: 'p' }]];
const hold = (e) => e.preventDefault();   // 按工具列的時候不搶走輸入框的焦點，鍵盤才不會收起來又跳出來

/** 量游標在輸入框裡的第幾點、是不是在第一行或最後一行 */
let ruler = null;
function caret(ta, pos = ta.selectionStart) {
  const cs = getComputedStyle(ta); ruler ||= document.createElement('div'); ta.parentNode.append(ruler); ruler.className = 'notes-ruler';
  for (const p of ['font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'padding', 'text-indent', 'word-break', 'overflow-wrap', 'line-break', 'text-align', 'tab-size']) ruler.style.setProperty(p, cs.getPropertyValue(p)); ruler.style.width = ta.offsetWidth + 'px';
  const at = document.createElement('i'); at.textContent = '\u200b'; ruler.replaceChildren(ta.value.slice(0, pos), at, ta.value.slice(pos) || '\u200b'); const y = at.offsetTop, line = parseFloat(cs.lineHeight) || 24, all = ruler.offsetHeight; ruler.remove();
  return { y, line, first: y < line * .6, last: y > all - line * 1.6 };
}
/** 點到畫好的字 → 對回原文第幾個字（記號不算） */
function spot(el, raw, x, y) {
  let node = null, off = 0; const p = document.caretPositionFromPoint?.(x, y); if (p) { node = p.offsetNode; off = p.offset; } else { const r = document.caretRangeFromPoint?.(x, y); if (r) { node = r.startContainer; off = r.startOffset; } }
  if (!node || !el.contains(node)) return raw.length; let n = 0; const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let t = w.nextNode(); t; t = w.nextNode()) { if (t.parentElement.closest('small,sup,i')) { if (t === node) break; continue; } if (t === node) { n += off; break; } n += t.data.length; if (node.nodeType === 1 && t === node.childNodes[off]) break; }
  let i = 0, k = 0; const text = plain(raw); for (; i < raw.length && k < n; i++) if (raw[i] === text[k]) k++; return i;
}

export class Editor {
  constructor(o) {
    Object.assign(this, o); this.s = this.app.store; this.list = read(this.ses.text).map(tag); this.text = write(this.list); this.from = this.ses.title; this.hot = null; this.was = null; this.sel = new Set(); this.cache = new Map(); this.past = []; this.next = []; this.tray = null; this.last = null;
    this.box = h('div.notes-text'); this.pens = h('div.notes-pens');
    this.name = h('textarea.notes-title', { value: this.ses.title, rows: 1, maxlength: 120, placeholder: '標題', 'aria-label': '標題', enterkeyhint: 'next', oninput: () => { this.fit(this.name); this.push(); }, onfocus: () => { this.sel.clear(); this.leaveBlock(); this.typing(true); }, onblur: () => setTimeout(() => this.away(), 0), oncompositionstart: () => this.ses.pause(true), oncompositionend: () => setTimeout(() => { this.ses.pause(false); this.push(); }, 0),
      onkeydown: (e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter') { e.preventDefault(); const b = this.list[0]; if (!b || !(b.t === 'p' && !b.s)) this.list.unshift(blankLine()); this.focus(this.list[0].k, 0); } else if (e.key === 'ArrowDown' && caret(this.name).last && this.list.length) { e.preventDefault(); this.enter(0, 0); } } });
    this.tail = h('button.notes-tail', { 'aria-label': '在最後面接著寫', onmousedown: hold, onclick: () => { const b = this.list.at(-1); if (b && b.t === 'p' && !b.s) this.focus(b.k, 0); else { this.list.push(blankLine()); this.focus(this.list.at(-1).k, 0); } } });
    const x = this.s.get(this.id), r = book(this.s).at(this.id);
    this.leaf = h('article.notes-leaf.write', { class: type().face }, h('i.notes-ear', { 'aria-hidden': 'true' }), h('header.notes-top', x?.data.icon ? icon(x.data.icon, 22) : null, this.name), this.box, this.tail, this.pens);
    this.el = h('div.notes-spread.edit', { key: 'edit', keep: true, class: r ? tint(r.root.x, r.root.i) : '', style: { '--fs': Math.max(16, type().size) + 'px' }, onpaste: (e) => this.paste(e) }, this.leaf);
  }
  // ---------- 畫 ----------
  at(k) { return this.list.findIndex((b) => b.k === k); }
  get ta() { return this.hot ? this.box.querySelector('[data-k="' + this.hot + '"] textarea') : null; }
  draw() {
    const nums = numbers(this.list), c = { still: true, tick: (i, on) => { this.list[i].on = on; this.commit('tick'); this.draw(); }, settle: (i, w) => { const b = this.list[i], got = read(settled(b, w)).map(tag); this.list.splice(i, 1, ...got); this.commit('cut'); this.draw(); }, find: (t) => { const r = book(this.s).find(t); return r && { no: r.no }; } };
    const rows = this.list.map((b, i) => {
      const hot = b.k === this.hot || b.k === this.was, on = this.sel.has(b.k), sig = [i, hot, on, b.t, b.d, b.n, b.on, nums[i], hot ? '' : one(b), b.wait].join('\u0001'), had = this.cache.get(b.k); if (!hot && had?.sig === sig && had.el.parentNode === this.box) return had.el;
      const el = h('div.notes-b', { key: b.k, class: ['b-' + b.t + (b.t === 'h' ? b.n : ''), hot && 'hot', on && 'sel'], data: { k: b.k, at: i }, onclick: (e) => this.tap(e, b.k) }, h('button.notes-hole', { tabindex: hot ? '0' : '-1', 'aria-label': '選起這一段', 'aria-pressed': on, onmousedown: hold, onclick: (e) => { e.stopPropagation(); this.choose(b.k); } }, icon(on ? 'check' : 'grip', 16)), hot && (TEXTS.has(b.t) || b.t === 'img') ? this.field(b, nums[i], c, i) : b.wait ? h('p.notes-wait', { role: 'status' }, icon('image', 18), '正在放照片…') : b.t === 'p' && !b.s ? h('p.notes-p.void', i === 0 && this.list.length === 1 ? EMPTY.p : '\u200b') : block(b, i, { ...c, key: () => 'v' }, nums[i])); el.__sig = sig; return el;
    });
    const sigs = rows.map((r) => r.__sig); paint(this.box, rows); [...this.box.children].forEach((el, i) => { const b = this.list[i]; if (sigs[i] !== undefined) this.cache.set(b.k, { sig: sigs[i], el }); }); const live = new Set(this.list.map((b) => b.k)); for (const k of this.cache.keys()) if (!live.has(k)) this.cache.delete(k);
    const ta = this.ta, b = this.list[this.at(this.hot)]; if (ta) { if (ta.value !== b.s && !this.ime) { const at = ta.selectionStart; ta.value = b.s; ta.setSelectionRange(at, at); } this.fit(ta); } this.fit(this.name); this.mates();   // 輸入框是沿用的，裡面可能還是剛打的記號
  }
  field(b, no, c, i) {
    const ta = h('textarea.notes-ta', { key: 'ta', value: b.s, rows: 1, class: b.t + (b.n && b.t === 'h' ? b.n : ''), placeholder: b.t === 'img' ? '圖片說明' : EMPTY[b.t], 'aria-label': EMPTY[b.t] || '圖片說明', spellcheck: 'false', autocapitalize: b.t === 'code' ? 'off' : 'sentences', autocomplete: 'off', 'data-no-hans': '',
      oninput: (e) => this.typed(e), onkeydown: (e) => this.press(e), onblur: () => setTimeout(() => this.away(), 0), oncompositionstart: () => { this.ime = true; this.ses.pause(true); }, oncompositionend: () => { this.ime = false; setTimeout(() => { const t = this.ta; if (t && !this.ime) this.typed({ currentTarget: t }); this.ses.pause(false); }, 0); } });
    if (b.t === 'img') return h('figure.notes-img', { key: 'v' }, block({ ...b, s: '' }, i, { ...c, key: () => 'pic' }), ta);
    const lead = b.t === 'li' ? h('i.notes-dot') : b.t === 'ol' ? h('i.notes-no', no + '.') : b.t === 'todo' ? h('button.notes-box', { role: 'checkbox', 'aria-checked': !!b.on, 'aria-label': '做好了', onmousedown: hold, onclick: (e) => { e.stopPropagation(); this.list[this.at(b.k)].on = !b.on; this.commit('tick'); this.draw(); } }, h('span.so-check.sq', icon('check'))) : null;
    return h('div', { key: 'v', class: LISTS.has(b.t) ? ['notes-li', 'd' + b.d, b.t === 'todo' && 'todo', b.on && 'on'] : 'notes-in ' + b.t }, lead, ta);
  }
  fit(ta) { if (!ta.isConnected) return; ta.style.height = '0'; ta.style.height = ta.scrollHeight + 'px'; }
  typing(on) { this.v.el.classList.toggle('notes-typing', on); }
  mates() { const x = this.s.items.get(this.id); if (x && this.box.isConnected) paint(this.pens, marksAt(this.app, x, this.list, this.box)); }

  // ---------- 開始、離開 ----------
  open(i, first) { this.first = first; }
  placed() { this.draw(); if (this.first) { this.name.focus({ preventScroll: true }); this.name.select(); } const tall = window.innerHeight; this.resize = () => { this.v.el.classList.toggle('notes-kb', window.innerHeight < tall - 120); requestAnimationFrame(() => this.reveal()); }; window.addEventListener('resize', this.resize); }
  /** 收起來：回傳現在在看第幾塊 */
  leave() {
    const i = this.hot ? this.at(this.hot) : null; this.ime = false; this.ses.pause(false); const t = this.ta; if (t) { const b = this.list[this.at(this.hot)]; b.s = t.value; } this.commit('type'); window.removeEventListener('resize', this.resize); clearTimeout(this.bt); this.hot = null; this.typing(false);
    if (this.told) this.s.mark(this.id, 'at', null).catch(() => {}); if (this.from !== this.ses.title && this.from) rename(this.app, this.id, this.from, this.ses.title); const kept = this.list.filter((b) => one(b).trim()); return i == null ? null : Math.max(0, kept.indexOf(this.list[i]));
  }
  away() { const a = document.activeElement; if (this.el.contains(a) && /^(TEXTAREA|INPUT)$/.test(a.tagName)) return; if (!this.el.isConnected) return; if (this.hot && a?.closest?.('.notes-tools')) return; this.leaveBlock(); this.typing(false); this.foot(); }
  leaveBlock() { if (!this.hot) return; const t = this.ta; this.last = { k: this.hot, a: t?.selectionStart ?? 0, b: t?.selectionEnd ?? 0 }; this.hot = null; this.tray = null; this.draw(); }
  /** 開始在某一塊打字。先把新的輸入框放好、給焦點，再收掉舊的，鍵盤才不會閃 */
  focus(k, a = 0, b = a) {
    const x = this.list[this.at(k)]; if (!x) return; this.sel.clear(); if (this.hot !== k) { this.was = this.hot; this.hot = k; this.tray = null; } this.draw(); const ta = this.ta; if (!ta) { this.was = null; return; }
    ta.focus({ preventScroll: true }); try { ta.setSelectionRange(a, b); } catch { /* 還沒接上 */ } if (this.was) { this.was = null; this.draw(); } this.typing(true); this.foot(); this.reveal(); this.tell();
  }
  /** 進到第 i 塊：文字就打字，圖和線就選起來 */
  enter(i, pos) { const b = this.list[i]; if (!b) return; if (TEXTS.has(b.t)) this.focus(b.k, pos < 0 ? b.s.length : Math.min(pos, b.s.length)); else this.choose(b.k, true); }
  tap(e, k) {
    const i = this.at(k), b = this.list[i]; if (!b || b.wait || e.target.closest('button,textarea')) return; if (this.sel.size) { this.choose(k); return; }
    if (b.t === 'table') { this.sheet(k); return; } if (b.t === 'fork') return; if (b.t === 'img') { this.focus(k, b.s.length); return; } if (!TEXTS.has(b.t)) { this.choose(k); return; }
    const el = e.currentTarget.querySelector('p,h2,h3,h4,code') || e.currentTarget; this.focus(k, b.t === 'code' ? Math.min(b.s.length, spot(el, b.s.replace(/[\\*_~|=`[\]]/g, '.'), e.clientX, e.clientY)) : spot(el, b.s, e.clientX, e.clientY));
  }
  /** 游標那一行要看得到：不被鍵盤和工具列擋住 */
  reveal() {
    const ta = document.activeElement === this.name ? this.name : this.ta, body = this.v.body; if (!ta) return; const r = body.getBoundingClientRect(), k = r.height / body.offsetHeight || 1, c = caret(ta), y = (ta.getBoundingClientRect().top - r.top) / k + c.y, low = body.clientHeight - c.line - 24;
    if (y > low) body.scrollTop += y - low; else if (y < 24) body.scrollTop += y - 24;
  }

  // ---------- 改了 ----------
  push() { this.ses.change(this.text, this.name.value); this.bar(); }
  commit(kind) {
    const next = write(this.list); if (next === this.text) return; const now = Date.now(), l = this.past.at(-1);
    if (kind === 'type' && l && l.kind === 'type' && l.k === this.hot && now - l.at < 1200) { l.b = next; l.at = now; } else { this.past.push({ a: this.text, b: next, kind, k: this.hot, at: now }); if (this.past.length > 80) this.past.shift(); }
    this.next = []; this.text = next; this.push(); this.tools?.();
  }
  back(redo) {
    const e = (redo ? this.next : this.past).pop(); if (!e) return; const [from, to] = redo ? [e.a, e.b] : [e.b, e.a], m = merge(from, this.text, to); if (m.clash) { this.app.toast('這裡別人剛改過，沒辦法直接復原'); return; }
    (redo ? this.past : this.next).push(e); const before = new Set(this.list), old = this.text; this.swap(m.text); const i = this.list.findIndex((b) => !before.has(b)); this.push();
    if (i >= 0 && this.typed_()) { const b = this.list[i]; if (TEXTS.has(b.t)) { const o = [...before].find((x) => x.k === b.k), d = o ? diff([...o.s || ''], [...b.s]).at(-1) : null; this.focus(b.k, d ? d[3] : b.s.length); } } this.foot(); return old;
  }
  typed_() { return this.v.el.classList.contains('notes-typing'); }
  /** 換成另一篇全文，沒變的塊照舊 */
  swap(text) { this.list = adopt(this.list, read(text), tag, this.hot); this.text = write(this.list); if (this.hot && this.at(this.hot) < 0) this.hot = null; this.draw(); }
  /** 別人存了新的：合進來，游標留在原來的字後面 */
  remote({ by, clash }) {
    const t = this.ta, old = t ? { s: t.value, a: t.selectionStart, b: t.selectionEnd, k: this.hot, i: this.at(this.hot), on: document.activeElement === t } : null, top = this.v.body.scrollTop, y0 = t?.getBoundingClientRect().top;
    if (this.name.value !== this.ses.title) { const on = document.activeElement === this.name, p = carry(this.name.value, this.ses.title, this.name.selectionStart); this.name.value = this.ses.title; if (on) this.name.setSelectionRange(p, p); }
    this.swap(this.ses.text); const n = this.ta;
    if (old?.on && n && this.hot === old.k) { n.setSelectionRange(carry(old.s, n.value, old.a), carry(old.s, n.value, old.b)); const k = this.v.body.getBoundingClientRect().height / this.v.body.offsetHeight || 1; this.v.body.scrollTop = top + (n.getBoundingClientRect().top - y0) / k; }   // 上面多了幾行，正在打的那一行也不跳
    else if (old?.on) { const f = Math.min(this.list.length, (this.list.findIndex((b) => b.t === 'fork') + 1) || old.i + 1); this.list.splice(f, 0, blankLine()); this.focus(this.list[f].k, 0); }
    if (clash) this.app.toast('你和' + this.app.room.nameOf(by) + '改到同一句，兩個版本都留著'); this.foot();
  }
  typed(e) {
    const ta = e.currentTarget, b = this.list[this.at(this.hot)]; if (!b || !ta.isConnected) return; b.s = ta.value; this.fit(ta); if (this.ime) return;
    if (b.t === 'h' && /\n/.test(b.s)) b.s = ta.value = b.s.replace(/\n/g, ' ');
    if (b.t === 'p' || b.t === 'li') { const hit = SHORT.find(([re]) => re.test(b.s)); if (hit && !(b.t === 'li' && hit[1].t !== 'todo')) { this.turn(hit[1], ''); return; } if (b.t === 'p') { const m = /^([#＃]{1,3}|[-*+•・]|\d{1,3}[.)、]|[>＞]) (?=\S)/.exec(b.s); if (m && ta.selectionStart === m[0].length) { const g = SHORT.find(([re]) => re.test(m[0])); if (g) { this.turn(g[1], b.s.slice(m[0].length), 0); return; } } } }
    if (/\n\n/.test(b.s) && b.t !== 'code' && b.t !== 'q') { this.spill(b, ta.selectionStart); return; }
    this.sense(b, ta); this.commit('type'); this.tell(); if (e.type === 'input') this.reveal();
  }
  /** 一塊裡出現空行：拆成好幾塊 */
  spill(b, pos) { const i = this.at(b.k), left = read(b.s.slice(0, pos)).length || 1, parts = read(b.s).map(tag); if (!parts.length) parts.push(blankLine()); if (LISTS.has(b.t)) parts[0] = { ...parts[0], t: b.t, d: b.d, on: b.on }; if (/\n\s*$/.test(b.s)) parts.push(blankLine()); this.list.splice(i, 1, ...parts); this.commit('split'); const j = i + Math.min(left, parts.length) - 1, t = this.list[/\n$/.test(b.s.slice(0, pos)) ? Math.min(j + 1, i + parts.length - 1) : j]; this.focus(t.k, /\n$/.test(b.s.slice(0, pos)) ? 0 : t.s?.length || 0); }
  /** 打到 / 或 [[ 的時候，下面給可以挑的 */
  sense(b, ta) {
    const before = b.s.slice(0, ta.selectionStart), slash = b.t === 'p' && /^[/／](\S{0,6})$/.exec(before), wiki = b.t !== 'code' && /\[\[([^\]\n[]{0,40})$/.exec(before); const now = slash ? 'add:' + slash[1] : wiki ? 'wiki:' + wiki[1] : this.tray === 'add' ? 'add' : null; if (now !== this.tray) { this.tray = now; this.foot(); }
  }
  /** 換成另一種（清單、標題、引用…），字留著 */
  turn(to, s, pos) {
    const i = this.at(this.hot ?? this.last?.k); if (i < 0) return; const b = this.list[i], text = s ?? b.s ?? '', same = b.t === to.t && (to.t !== 'h' || to.n === b.n), k = b.k, ta = this.ta, at = pos ?? (s === '' ? 0 : ta?.selectionStart ?? text.length); this.tray = null;
    if (to.t === 'hr') { this.list[i] = { t: 'hr', k }; if (text.trim()) this.list.splice(i, 0, tag({ t: 'p', s: text })); const j = this.at(k); if (!this.list[j + 1] || !TEXTS.has(this.list[j + 1].t)) this.list.splice(j + 1, 0, blankLine()); this.commit('turn'); this.enter(j + 1, 0); return; }
    const next = same ? { t: 'p' } : to, up = this.list[i - 1]; this.list[i] = { k, s: next.t === 'h' ? text.replace(/\n+/g, ' ') : text, ...next, ...(LISTS.has(next.t) ? { d: LISTS.has(b.t) ? b.d : up && LISTS.has(up.t) && up.t === next.t ? up.d : 0 } : {}), ...(next.t === 'todo' ? { on: false } : {}) };
    this.commit('turn'); this.focus(k, Math.min(at, text.length));
  }
  shift(n) { const i = this.at(this.hot), b = this.list[i], up = this.list[i - 1]; if (!b || !LISTS.has(b.t)) return; const d = Math.max(0, Math.min(DEEP, b.d + n, up && LISTS.has(up.t) ? up.d + 1 : 0)); if (d === b.d) return; const by = d - b.d; for (let j = i + 1; j < this.list.length && LISTS.has(this.list[j].t) && this.list[j].d > b.d; j++) this.list[j] = { ...this.list[j], d: Math.max(0, Math.min(DEEP, this.list[j].d + by)) }; b.d = d; this.commit('turn'); const t = this.ta; this.focus(b.k, t.selectionStart); }
  /** 粗體、斜體這些：包住選起來的字；已經包著就拆掉 */
  wrap(m) {
    const ta = this.ta, b = this.list[this.at(this.hot)]; if (!ta || !b || b.t === 'code') return; const n = m.length, v = ta.value; let a = ta.selectionStart, z = ta.selectionEnd;
    while (a < z && /\s/.test(v[a])) a++; while (z > a && /\s/.test(v[z - 1])) z--;
    if (v.slice(a - n, a) === m && v.slice(z, z + n) === m) { ta.setRangeText('', z, z + n, 'end'); ta.setRangeText('', a - n, a, 'end'); a -= n; z -= n; } else { ta.setRangeText(m, z, z, 'end'); ta.setRangeText(m, a, a, 'end'); a += n; z += n; }
    ta.setSelectionRange(a, z); this.commit_(ta); }
  commit_(ta) { const b = this.list[this.at(this.hot)]; b.s = ta.value; this.fit(ta); this.commit('mark'); this.sense(b, ta); }
  put(s, back = 0) { const ta = this.ta; if (!ta) return; ta.setRangeText(s, ta.selectionStart, ta.selectionEnd, 'end'); if (back) ta.setSelectionRange(ta.selectionStart - back, ta.selectionStart - back); this.commit_(ta); }

  // ---------- 鍵盤 ----------
  press(e) {
    if (e.isComposing || e.keyCode === 229 || this.ime) return; const ta = e.currentTarget, i = this.at(this.hot), b = this.list[i], a = ta.selectionStart, z = ta.selectionEnd, cmd = e.metaKey || e.ctrlKey; if (!b) return; const stop = () => e.preventDefault();
    if (cmd && !e.altKey) { const k = e.key.toLowerCase(), m = { b: '**', i: '*', e: '`', u: '==' }[k]; if (k === 'z') { stop(); this.back(e.shiftKey); } else if (k === 'y') { stop(); this.back(true); } else if (k === 's') { stop(); this.ses.send(); } else if (m) { stop(); this.wrap(m); } return; }
    if (e.key === 'Escape') { if (this.tray) { stop(); e.stopPropagation(); this.tray = null; this.foot(); } return; }
    if (e.key === 'Enter') {
      if (this.tray?.includes(':')) { const first = this.offers()[0]; if (first) { stop(); first.run(); return; } } if (b.t === 'code') { if (a === z && a === b.s.length && /\n\n$/.test(b.s)) { stop(); b.s = b.s.replace(/\n+$/, ''); this.after(i); } return; }
      if (b.t === 'q' && !e.shiftKey) { if (a === z && a === b.s.length && /(^|\n)$/.test(b.s)) { stop(); b.s = b.s.replace(/\n$/, ''); if (b.s) this.after(i); else this.turn({ t: 'p' }, ''); } return; }
      if (e.shiftKey && b.t !== 'h' && b.t !== 'img') return; stop(); this.split(i, a, z); return;
    }
    if (e.key === 'Backspace' && !a && !z) { stop(); this.join(i); return; }
    if (e.key === 'Delete' && a === z && a === ta.value.length && b.t !== 'code') { const n = this.list[i + 1]; if (n && TEXTS.has(n.t) && n.t !== 'code') { stop(); this.join(i + 1, true); } return; }
    if (e.key === 'Tab') { if (LISTS.has(b.t)) { stop(); this.shift(e.shiftKey ? -1 : 1); } else if (b.t === 'code' && !e.shiftKey) { stop(); this.put('  '); } return; }
    if (e.key === 'ArrowUp' && a === z && caret(ta).first) { stop(); if (i) this.enter(i - 1, -1); else { this.name.focus(); this.name.setSelectionRange(99999, 99999); } } else if (e.key === 'ArrowDown' && a === z && caret(ta).last && this.list[i + 1]) { stop(); this.enter(i + 1, 0); }
    else if (e.key === 'ArrowLeft' && !a && !z && i) { stop(); this.enter(i - 1, -1); } else if (e.key === 'ArrowRight' && a === z && a === ta.value.length && this.list[i + 1]) { stop(); this.enter(i + 1, 0); }
  }
  after(i) { const n = blankLine(); this.list.splice(i + 1, 0, n); this.commit('split'); this.focus(n.k, 0); }
  split(i, a, z) {
    const b = this.list[i]; if (b.t === 'img') { this.after(i); return; } const left = b.s.slice(0, a), right = b.s.slice(z);
    if (LISTS.has(b.t) && !b.s.trim()) { if (b.d) this.shift(-1); else this.turn({ t: 'p' }, ''); return; }   // 空的一項再按一次：結束清單
    const n = tag(LISTS.has(b.t) ? { t: b.t, d: b.d, s: right, ...(b.t === 'todo' ? { on: false } : {}) } : { t: b.t === 'h' && !left ? 'h' : 'p', ...(b.t === 'h' && !left ? { n: b.n } : {}), s: right });
    if (b.t === 'h' && !left) { this.list.splice(i, 0, tag({ t: 'p', s: '' })); this.commit('split'); this.focus(b.k, 0); return; } b.s = left; this.list.splice(i + 1, 0, n); this.commit('split'); this.focus(n.k, 0);
  }
  /** 在最前面按刪除：先變回一般文字，再接到上一段後面 */
  join(i, plainly) {
    const b = this.list[i], up = this.list[i - 1]; if (!plainly && b.t !== 'p') { if (LISTS.has(b.t) && b.d) { this.shift(-1); return; } if (b.t === 'img') { this.choose(b.k, true); return; } this.turn({ t: 'p' }, b.s, 0); return; } if (!up) return;
    if (!TEXTS.has(up.t) || up.t === 'code') { if (!b.s) { this.list.splice(i, 1); this.commit('cut'); } this.enter(i - 1, -1); return; }
    const at = up.s.length; this.list.splice(i, 1); up.s += up.t === 'h' ? b.s.replace(/\n+/g, ' ') : b.s; this.commit('cut'); this.focus(up.k, at);
  }
  async paste(e) {
    const d = e.clipboardData, fs = [...(d?.files || [])].filter((f) => f.type.startsWith('image/')); if (fs.length) { e.preventDefault(); this.photos(fs); return; }
    const ta = this.ta, b = this.list[this.at(this.hot)]; if (!ta || !b || e.target !== ta || b.t === 'code') return; const t = (d?.getData('text/plain') || '').replace(/\r\n?/g, '\n'); if (!t) return;
    if (okURL(t.trim()) && ta.selectionEnd > ta.selectionStart) { e.preventDefault(); this.put('[' + ta.value.slice(ta.selectionStart, ta.selectionEnd) + '](' + t.trim() + ')'); return; }
    const parts = read(t); if (parts.length < 2 && (!parts[0] || parts[0].t === 'p')) return; e.preventDefault(); const i = this.at(b.k), left = b.s.slice(0, ta.selectionStart), right = b.s.slice(ta.selectionEnd), list = parts.map(tag); if (list[0].t === 'p') { b.s = left + list.shift().s; } else b.s = left;
    const last = list.at(-1); if (right) { if (last && TEXTS.has(last.t) && last.t !== 'code') last.s += right; else list.push(tag({ t: 'p', s: right })); } this.list.splice(i + 1, 0, ...list); if (!b.s && b.t === 'p') this.list.splice(i, 1); this.commit('paste'); const f = list.at(-1) || b; this.enter(this.at(f.k), TEXTS.has(f.t) ? f.s.length - right.length : 0); if (!TEXTS.has(f.t)) this.after(this.at(f.k));
  }

  // ---------- 選起來整塊處理 ----------
  choose(k, only) {
    const i = this.at(k); if (i < 0) return; if (this.hot) { this.ta?.blur(); this.leaveBlock(); this.typing(false); } if (only) this.sel.clear();
    if (this.sel.has(k)) this.sel.delete(k); else { const on = [...this.sel].map((x) => this.at(x)); if (on.length) { const lo = Math.min(...on, i), hi = Math.max(...on, i); this.sel = new Set(this.list.slice(lo, hi + 1).map((b) => b.k)); } else this.sel.add(k); } this.draw(); this.foot();
  }
  picked() { return this.list.filter((b) => this.sel.has(b.k)); }
  slide(n) { const on = this.picked(), i = this.at(on[0].k), j = i + on.length, to = n < 0 ? i - 1 : j; if (to < 0 || to >= this.list.length) return; const [x] = this.list.splice(to, 1); this.list.splice(n < 0 ? j - 1 : i, 0, x); this.commit('move'); this.draw(); this.foot(); this.box.querySelector('.sel')?.scrollIntoView({ block: 'nearest' }); }
  twin() { const on = this.picked(), j = this.at(on.at(-1).k) + 1, list = on.map((b) => tag({ ...b })); this.list.splice(j, 0, ...list); this.sel = new Set(list.map((b) => b.k)); this.commit('paste'); this.draw(); this.foot(); }
  cut() { const n = this.sel.size, e = this.list; this.list = this.list.filter((b) => !this.sel.has(b.k)); this.sel.clear(); if (!this.list.length) this.list.push(blankLine()); this.commit('cut'); this.draw(); this.foot(); this.app.toast(n > 1 ? '刪掉了 ' + n + ' 段' : '刪掉了', { action: { label: '復原', run: () => this.v.alive && this.back(false) } }); return e; }
  turnAll(to) { this.list = this.list.map((b) => (this.sel.has(b.k) && TEXTS.has(b.t) && b.t !== 'code' ? { k: b.k, s: to.t === 'h' ? b.s.replace(/\n+/g, ' ') : b.s, ...to, ...(LISTS.has(to.t) ? { d: b.d || 0 } : {}), ...(to.t === 'todo' ? { on: false } : {}) } : b)); this.commit('turn'); this.draw(); }

  // ---------- 圖片、表格 ----------
  async photos(files) {
    const fs = files || (await pick({ multi: true })).slice(0, 9); if (!fs.length) return; let i = this.at(this.hot ?? this.last?.k ?? this.list.at(-1)?.k); const spots = fs.map(() => tag({ t: 'p', s: '', wait: true })), here = this.list[i];
    this.list.splice(i + 1, 0, ...spots); if (here && here.t === 'p' && !here.s) this.list.splice(i, 1); this.hot = null; this.tray = null; this.draw(); this.foot(); let bad = null;
    for (const [n, f] of fs.entries()) { try { const p = await shrink(f, { side: 1600 }), id = await putBlob(this.app.room.id, p.data, f.name || '照片.jpg'), j = this.at(spots[n].k), b = { t: 'img', id, s: '', w: p.w, h: p.h, k: spots[n].k }; if (j < 0) this.list.push(b); else this.list[j] = b; } catch (x) { bad = x; const j = this.at(spots[n].k); if (j >= 0) this.list.splice(j, 1); } if (this.box.isConnected) this.draw(); this.commit('img'); }
    if (bad) this.app.stage.fail(bad); i = this.at(spots.at(-1).k); if (i >= 0 && !this.list[i + 1]) { this.list.push(blankLine()); if (this.box.isConnected) this.draw(); }
  }
  async swapPhoto(k) { const [f] = await pick({}); if (!f) return; const p = await shrink(f, { side: 1600 }), id = await putBlob(this.app.room.id, p.data, f.name), i = this.at(k); if (i < 0) return; this.list[i] = { ...this.list[i], id, w: p.w, h: p.h }; this.commit('img'); this.draw(); }
  table() { const i = this.at(this.hot ?? this.last?.k ?? this.list.at(-1)?.k), here = this.list[i], b = tag({ t: 'table', rows: [['', '', ''], ['', '', '']], al: ['', '', ''] }); if (here && here.t === 'p' && !here.s) this.list.splice(i, 1, b); else this.list.splice(i + 1, 0, b); this.hot = null; this.tray = null; this.draw(); this.foot(); this.sheet(b.k, true); }
  /** 表格：一格一格填。從試算表複製過來的可以直接貼 */
  async sheet(k, fresh) {
    const b0 = this.list[this.at(k)]; let rows = b0.rows.map((r) => [...r]), al = [...b0.al], at = [0, 0], bar = () => {}; const wide = () => rows[0].length;
    const grid = () => h('div.notes-grid', { style: { '--n': wide() } }, rows.map((r, y) => r.map((c, x) => h('input', { key: y + '-' + x, value: c, class: [!y && 'th', at[0] === y && at[1] === x && 'on'], 'aria-label': (y ? '第 ' + y + ' 列' : '欄名') + '，第 ' + (x + 1) + ' 欄', enterkeyhint: 'next', autocomplete: 'off', onfocus: () => { at = [y, x]; bar(); }, oninput: (e) => { rows[y][x] = e.currentTarget.value; }, onpaste: (e) => { const t = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n').replace(/\n$/, ''); if (!/[\t\n]/.test(t)) return; e.preventDefault(); t.split('\n').slice(0, 200).forEach((l, dy) => l.split('\t').forEach((c2, dx) => { while (rows.length <= y + dy) rows.push(Array(wide()).fill('')); while (wide() <= x + dx && wide() < 20) { rows.forEach((q) => q.push('')); al.push(''); } if (x + dx < wide()) rows[y + dy][x + dx] = c2.trim(); })); l.redraw(); },
      onkeydown: (e) => { if (e.isComposing || e.keyCode === 229 || (e.key !== 'Enter' && e.key !== 'Tab')) return; e.preventDefault(); let ny = y, nx = x + (e.shiftKey ? -1 : 1); if (nx >= wide()) { nx = 0; ny++; } if (nx < 0) { nx = wide() - 1; ny--; } if (ny < 0) return; if (ny >= rows.length) { rows.push(Array(wide()).fill('')); l.redraw.now(); } l.body.querySelectorAll('.notes-grid input')[ny * wide() + nx]?.focus(); } }))));
    const l = this.app.stage.sheet({ title: '表格', full: true, focus: fresh ? '.notes-grid input' : false, body: () => h('div.notes-gridbox', grid()), foot: () => [] });
    const again = (y = at[0], x = at[1]) => { at = [Math.max(0, Math.min(rows.length - 1, y)), Math.max(0, Math.min(wide() - 1, x))]; l.redraw.now(); bar(); l.body.querySelectorAll('.notes-grid input')[at[0] * wide() + at[1]]?.focus({ preventScroll: true }); }, act = (label, run, o = {}) => h('button.notes-act', { key: label, onmousedown: hold, disabled: o.off, onclick: run, class: o.bad && 'bad' }, icon(o.icon), h('span', label));
    bar = () => l.foot(h('div.notes-gridbar', { key: 'gb' }, h('div.notes-acts', act('加一列', () => { rows.splice(at[0] + 1, 0, Array(wide()).fill('')); again(at[0] + 1); }, { icon: 'plus' }), act('加一欄', () => { rows.forEach((r) => r.splice(at[1] + 1, 0, '')); al.splice(at[1] + 1, 0, ''); again(at[0], at[1] + 1); }, { icon: 'plus', off: wide() >= 20 }), act(al[at[1]] === 'r' ? '靠左' : '靠右', () => { al[at[1]] = al[at[1]] === 'r' ? '' : 'r'; bar(); }, { icon: al[at[1]] === 'r' ? 'arrow-left' : 'arrow-right' }), act('刪這列', () => { rows.splice(at[0], 1); again(); }, { icon: 'trash', bad: true, off: rows.length < 2 }), act('刪這欄', () => { rows.forEach((r) => r.splice(at[1], 1)); al.splice(at[1], 1); again(); }, { icon: 'trash', bad: true, off: wide() < 2 })), btn('好了', () => l.close('ok'), { kind: 'main' })));
    bar(); await l.done; const i = this.at(k); if (i < 0) return; while (rows.length > 1 && rows.at(-1).every((c) => !c.trim())) rows.pop(); if (rows.every((r) => r.every((c) => !c.trim()))) { this.list.splice(i, 1); if (!this.list.length) this.list.push(blankLine()); this.commit('cut'); this.draw(); return; }
    const m = merge(one(b0), one({ t: 'table', rows, al }), one(this.list[i])), got = read(m.text).map((b, n) => (n ? tag(b) : { ...b, k })); this.list.splice(i, 1, ...got); if (!this.list[i + got.length]) this.list.push(blankLine()); this.commit('table'); this.draw();   // 填表的時候別人也改了同一張表：照格子合
  }

  // ---------- 底下的工具列 ----------
  /** 現在可以挑的：插入哪一種、連到哪一頁 */
  offers() {
    const [kind, q = ''] = (this.tray || '').split(/:(.*)/s); if (kind === 'wiki') { const k = key(q), rows = book(this.s).rows.filter((r) => r.x.id !== this.id && r.x.title && (!k || key(r.x.title).includes(k))).slice(0, 12), done = (t) => () => { const ta = this.ta, a = ta.value.lastIndexOf('[[', ta.selectionStart); ta.setRangeText('[[' + t + ']]', a, ta.selectionStart, 'end'); this.tray = null; this.commit_(ta); this.foot(); }; const out = rows.map((r) => ({ id: r.x.id, label: titleOf(r.x), no: r.no, run: done(r.x.title.replace(/[\[\]|#]/g, '')) })); if (q.trim() && !rows.some((r) => key(r.x.title) === k)) out.push({ id: 'new', label: '新的一頁「' + q.trim() + '」', icon: 'plus', run: done(q.trim()) }); return out; }
    return ADD.filter(([id, label]) => !q || label.includes(q) || id.startsWith(q.toLowerCase())).map(([id, label, glyph, to]) => ({ id, label, icon: glyph, run: () => { const ta = this.ta, b = this.list[this.at(this.hot)]; if (ta && b && /^[/／]\S*$/.test(b.s)) { b.s = ta.value = ''; } this.tray = null; if (to === 'img') this.photos(); else if (to === 'table') this.table(); else if (to === 'wiki') { this.put('[['); this.foot(); } else this.turn(to, b?.s || ''); } }));
  }
  tools() { return this.foot(); }
  bar_() {
    const b = this.hot && this.list[this.at(this.hot)], t = (glyph, label, run, o = {}) => h('button.notes-t', { key: label, 'aria-label': label, title: label, 'aria-pressed': o.on, disabled: !!o.off, onmousedown: hold, onclick: run }, icon(glyph, 21));
    if (this.sel.size) { const on = this.picked(), i = this.at(on[0].k), pic_ = on.length === 1 && on[0].t === 'img' ? on[0] : null, act = (glyph, label, run, o = {}) => h('button.notes-act', { key: label, class: o.bad && 'bad', disabled: !!o.off, onclick: run }, icon(glyph), h('span', label));
      return h('div.notes-bar.pick', { key: 'pick' }, h('div.mid', act('x', '不選了', () => { this.sel.clear(); this.draw(); this.foot(); }), act('arrow-up', '往上', () => this.slide(-1), { off: !i }), act('arrow-down', '往下', () => this.slide(1), { off: i + on.length >= this.list.length }), pic_ ? act('image', '換一張', this.app.run(() => this.swapPhoto(pic_.k))) : act('repeat', '換成', (e) => this.app.stage.menu(e.currentTarget, ADD.filter((x) => x[3].t && x[3].t !== 'hr' && x[3].t !== 'code').map(([, label, glyph, to]) => ({ icon: glyph, label, run: () => this.turnAll(to) })))), pic_ ? act('download', '存起來', this.app.run(async () => save(await (await fetch(await blobURL(pic_.id))).blob(), (pic_.s || '照片') + '.jpg', 'image/jpeg'))) : act('copy', '再一份', () => this.twin()), act('trash', '刪掉', () => this.cut(), { bad: true }))); }
    if (!b) return h('div.notes-bar', { key: 'idle' }, h('div.mid', t('undo', '復原', () => this.back(false), { off: !this.past.length }), t('redo', '重做', () => this.back(true), { off: !this.next.length })), h('button.so-btn.sm.soft', { key: 'go', onmousedown: hold, onclick: () => this.tail.click() }, icon('plus'), h('span', '接著寫')));
    const list = LISTS.has(b.t), rich = b.t !== 'code';
    return h('div.notes-bar', { key: 'type' }, t('plus', '加東西', () => { this.tray = this.tray === 'add' ? null : 'add'; this.foot(); }, { on: this.tray?.startsWith('add') || false }), h('div.mid', { key: 'mid' }, t('heading', '標題', () => { const n = b.t === 'h' ? b.n : 0; this.turn(n >= 3 ? { t: 'p' } : { t: 'h', n: n ? n + 1 : 2 }); }, { on: b.t === 'h' }), rich && t('bold', '粗體', () => this.wrap('**')), rich && t('highlighter', '畫重點', () => this.wrap('==')), t('square-check', '打勾清單', () => this.turn({ t: 'todo' }), { on: b.t === 'todo' }), t('list', '清單', () => this.turn({ t: 'li' }), { on: b.t === 'li' }), t('list-ordered', '編號清單', () => this.turn({ t: 'ol' }), { on: b.t === 'ol' }), list && t('indent', '進一層', () => this.shift(1)), list && t('outdent', '退一層', () => this.shift(-1), { off: !b.d }), t('image', '圖片', () => this.photos()), rich && t('link', '連到一頁', () => { this.put('[['); }), t('quote', '引用', () => this.turn({ t: 'q' }), { on: b.t === 'q' }), rich && t('italic', '斜體', () => this.wrap('*')), rich && t('strikethrough', '刪除線', () => this.wrap('~~')), rich && t('eye-off', '遮起來', () => this.wrap('||')), t('undo', '復原', () => this.back(false), { off: !this.past.length }), t('redo', '重做', () => this.back(true), { off: !this.next.length })), t('chevron-down', '收起鍵盤', () => { this.ta?.blur(); this.leaveBlock(); this.typing(false); this.foot(); }));
  }
  panel() {
    if (!this.tray || this.sel.size) return null; const all = this.offers(); if (!all.length) return null; const wiki = this.tray.startsWith('wiki');
    return h('div.notes-tray', { key: 'tray', class: wiki && 'wiki', role: 'listbox', 'aria-label': wiki ? '連到哪一頁' : '加什麼' }, all.map((x) => h('button', { key: x.id, role: 'option', onmousedown: hold, onclick: x.run }, x.icon ? icon(x.icon, 20) : null, h('span.so-clip', x.label), x.no ? h('i', String(x.no)) : null)));
  }
  feet() { return [this.panel(), this.bar_()]; }

  // ---------- 告訴大家我在寫哪裡 ----------
  tell(now) {
    clearTimeout(this.bt); const i = this.hot ? this.at(this.hot) : -1; if (i < 0 || !this.v.alive || document.hidden) { if (this.v.alive) this.bt = setTimeout(() => this.tell(), BEAT); return; }
    const kept = this.list.slice(0, i).filter((b) => one(b).trim()).length, at = { i: kept, s: [...words(this.list[i])].slice(0, 12).join('') }, old = this.told, moved = !old || old.i !== at.i, late = Date.now() - (this.toldAt || 0);
    if (now || !old || (moved && late > 2500) || late > BEAT) { this.told = at; this.toldAt = Date.now(); this.s.mark(this.id, 'at', at).catch(() => {}); } this.bt = setTimeout(() => this.tell(), moved && late <= 2500 ? 2600 - late : BEAT);
  }
}
export { finder, empty, field, input, avatar, inline };
