// 打字時浮在最上面的東西：「/」「[[」「#」「@」選單、選字格式列、觸控時鍵盤上方的工具列、連結與算式的小視窗。
// 全站只有一份，看 surface.mjs 的 active／trigger 決定要不要出現；不搶焦點，打字不會中斷。
import { html, render, useState, useEffect, useLayoutEffect, useRef, useMemo } from '../core/lib.mjs';
import { cx, isTouch, copyText } from '../core/ui/hooks.mjs';
import { Icon } from '../core/ui/base.mjs';
import { popover, toast, menu } from '../core/ui/overlay.mjs';
import { allTags } from '../core/ui/pickers.mjs';
import { store } from '../core/store.mjs';
import { titleOf, iconOf, kindInfo } from '../core/registry.mjs';
import { go } from '../core/router.mjs';
import { today, addDays, fmtDate, fmtRelDay, startOfWeek } from '../core/time.mjs';
import { newBlock } from '../fmt/blocks.mjs';
import { texToMathML } from '../fmt/tex-out.mjs';
import { isSafeHref } from '../fmt/chars.mjs';
import { trigger, active, isFlat, caret } from './surface.mjs';
import { linkAround, plainOf, replace, slice } from './inline.mjs';
import { searchTypes, GROUPS, makeBlock } from './types.mjs';
import { suggestLinks, wiki, findByTitle, routeFor } from './links.mjs';
import { caretRect } from './dom.mjs';
import * as M from './model.mjs';
import { FloatBar, TouchBar } from './bar.mjs';

let host = null;
export function mountLayer() {
  if (host) return; host = document.createElement('div'); host.className = 'ed-layer'; host.dataset.edkeep = ''; document.body.append(host);
  render(html`<${Suggest} /><${FloatBar} /><${TouchBar} />`, host);
  // 面板、快捷鍵都在 document 上先攔鍵盤；打字中的選單要更早一步（window 的捕捉階段）
  window.addEventListener('keydown', early, true);
  document.addEventListener('click', onClick, true);
}
let pickKeys = null;
function early(e) {
  if (e.isComposing || e.keyCode === 229) return;
  const s = active.peek()?.surface; if (!s || !s.focused()) return;
  const eat = () => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
  if (trigger.peek() && pickKeys?.(e)) return eat();
  if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey && s.host.key?.(e, s.sel())) return eat();
  if (e.key === 'Escape' && s.host.pick && s.host.key?.(e, s.sel())) return eat();
}

// ── 選單 ──
const T = (icon, title, sub, run, more) => ({ icon, title, sub, run, ...more });
const dateRuns = (d) => [{ t: 'text', text: fmtDate(d, { weekday: true }), marks: new Map([['link', { href: '#/calendar?d=' + d }]]) }];
function dates(q) {
  const t = today(), w = addDays(startOfWeek(t), 7), list = [['今天', t], ['明天', addDays(t, 1)], ['後天', addDays(t, 2)], ['昨天', addDays(t, -1)], ...['一', '二', '三', '四', '五', '六', '日'].map((x, i) => ['下週' + x, addDays(w, i)])];
  return list.filter(([n]) => !q || n.includes(q)).slice(0, q ? 5 : 3).map(([n, d]) => T('calendar', n, fmtDate(d, { weekday: true }), (s, k) => s.fill(k, dateRuns(d))));
}
async function items(t) {
  const q = t.query.trim(), s = t.surface;
  if (t.kind === '/') {
    const list = s.host.features.slash ? searchTypes(q) : [], extra = [T('link-2', '連到筆記或任何東西', '[[', (x, k) => { x.fill(k, '[['); x.watch(k.id, x.content(k.id), k.from + 2); }, { group: '連結', words: 'link lianjie 連結' }), T('calendar', '日期', '@', (x, k) => { x.fill(k, '@'); x.watch(k.id, x.content(k.id), k.from + 1); }, { group: '連結', words: 'date riqi 時間 日期' })].filter((x) => !q || x.title.includes(q) || x.words.includes(q.toLowerCase()));
    const all = list.map((y) => T(y.icon, y.name, y.hint, (x, k) => putType(x, k, y), { group: y.group })); if (q) return [...all, ...extra].slice(0, 12);
    return GROUPS.flatMap((g) => [...all, ...extra].filter((x) => x.group === g).map((x, i) => (i ? x : { ...x, head: g })));
  }
  if (t.kind === '[[') {
    const own = s.host.top?.props.noteId, list = suggestLinks(q, { not: own }), exact = q && list.some((o) => titleOf(o).toLowerCase() === q.toLowerCase());
    return [...list.map((o) => T(iconOf(o), titleOf(o), kindInfo(o.kind).name, (x, k) => x.fill(k, [wiki(o)]))), q && !exact && T('plus', `建立「${q}」`, '新筆記', (x, k) => { const o = store.create('note', { title: q, blocks: [] }, { label: `建立「${q}」` }); x.fill(k, [wiki(o)]); toast(`已建立「${q}」`, { undo: true, icon: 'file-text' }); }), q && !exact && T('link-2', `先連著「${q}」`, '之後再寫', (x, k) => x.fill(k, [{ t: 'wiki', target: q, text: q, marks: new Map() }]))].filter(Boolean);
  }
  if (t.kind === '#') { const l = q.toLowerCase(), list = allTags().map((x) => x[0] ?? x).filter((x) => !l || x.toLowerCase().includes(l)).slice(0, 7), tag = (n) => (x, k) => x.fill(k, '#' + n + ' '); return [...list.map((n) => T('hash', n, '', tag(n))), q && !list.includes(q) && T('plus', `新標籤「${q}」`, '', tag(q))].filter(Boolean); }
  const people = suggestLinks(q, { kinds: ['person'], limit: 6 }), out = [...dates(q), ...people.map((o) => T(iconOf(o), titleOf(o), '人物', (x, k) => x.fill(k, [wiki(o)])))];
  if (q) {
    try { const { parseWhen } = await import('../nl/index.mjs'), w = parseWhen(q, { now: new Date().toISOString(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone }); if (w?.date && !out.some((x) => x.sub === fmtDate(w.date, { weekday: true }))) out.unshift(T('calendar', fmtRelDay(w.date), fmtDate(w.date, { weekday: true }), (x, k) => x.fill(k, dateRuns(w.date)))); } catch { /* 看不懂日期就算了 */ }
    if (!people.some((o) => titleOf(o) === q) && !/^\d+$/.test(q)) out.push(T('user-plus', `新增人物「${q}」`, '', (x, k) => { const o = store.create('person', { title: q }, { label: `新增「${q}」` }); x.fill(k, [wiki(o)]); }));
  }
  return out;
}
// 選了一種區塊：文字類直接換掉這一行；其他的放在這一行（空的）或下一行
export function putType(s, t, type) {
  const ed = s.host; if (t) { trigger.value = null; const c = ed.content(t.id), r = replace(c, t.from, t.to); s.root.focus({ preventScroll: true }); ed.typed(t.id, r.content); s.last = caret(t.id, t.from); ed.rev.value++; ed.want = { sel: s.last }; }
  const id = t?.id || s.last?.f.id, b = ed.get(id); if (!b) return;
  if (type.turn) { ed.turn(type.type, type.fields, [id]); return; }
  const n = makeBlock(type), put = M.isEmptyText(b) && b.type === 'paragraph'; let blocks;
  if (put) { const i = ed.at(id), next = ed.blocks[i + 1]; blocks = ed.blocks.slice(); n.indent = b.indent; blocks.splice(i, 1, n, ...(!next || !M.isText(next) || (next.indent || 0) < (b.indent || 0) ? [{ ...b, type: 'paragraph' }] : [])); } else blocks = M.insertAfter(ed.blocks, id, [n]).blocks;
  const i = blocks.findIndex((x) => x.id === n.id), nx = blocks[i + 1];
  ed.commit(blocks, n.type === 'divider' && nx && M.isText(nx) ? caret(nx.id, 0) : null, { label: `加上${type.name}` });
  if (n.type !== 'divider') ed.open(n.id);
  if (n.type !== 'divider') requestAnimationFrame(() => { ed.wrap?.querySelector(`[data-id="${n.id}"]`)?.scrollIntoView({ block: 'nearest' }); });
}

function Suggest() {
  const t = trigger.value, [list, set] = useState([]), [i, at] = useState(0), box = useRef(), key = t && t.kind + t.id + t.from + '|' + t.query, job = useRef({});
  useLayoutEffect(() => { if (!t) { set([]); return; } const j = (job.current = { key }); j.wait = items(t).then((l) => { if (j === job.current) { j.ok = true; set(l); at(0); } return l; }); }, [key]);
  const choose = (x) => { const k = trigger.peek(); if (k && x) x.run(k.surface, k); };
  pickKeys = (e) => {
    // 字打得比清單快：等這一輪的結果出來再選，不要選到上一輪的
    const j = job.current, now = trigger.peek(), nk = now.kind + now.id + now.from + '|' + now.query;
    if (!(j.key === nk && j.ok) && (e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey && !e.isComposing) { requestAnimationFrame(() => job.current.wait?.then((l) => { const k = trigger.peek(); if (!k) return; if (l[0]) l[0].run(k.surface, k); else { k.surface.dismiss(); k.surface.host.enter?.(k.surface.sel() || k.surface.last); } })); return true; }
    if (!list.length) { if (e.key === 'Escape') { t.surface.dismiss(); return true; } return false; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at((n) => (n + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length); return true; }
    if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') { choose(list[i]); return true; }
    if (e.key === 'Escape') { t.surface.dismiss(); return true; } return false;
  };
  useLayoutEffect(() => { box.current?.querySelector('.is-on')?.scrollIntoView({ block: 'nearest' }); }, [i]);
  if (!t || !list.length) return null;
  const v = window.visualViewport, H = v ? v.height + v.offsetTop : innerHeight, W = innerWidth, r = t.rect || { left: 20, bottom: 100, top: 80 }, w = Math.min(300, W - 24), below = H - r.bottom - 14 - (isTouch.value ? 52 : 0), up = below < 220 && r.top > below, h = Math.min(320, Math.max(120, up ? r.top - 60 : below));
  return html`<div class="ed-sg" ref=${box} role="listbox" aria-label="選單" style=${{ left: Math.max(12, Math.min(r.left - 8, W - w - 12)) + 'px', [up ? 'bottom' : 'top']: (up ? innerHeight - r.top + 6 : r.bottom + 6) + 'px', width: w + 'px', maxHeight: h + 'px' }} onMouseDown=${(e) => e.preventDefault()}>
    ${list.map((x, n) => html`${x.head && html`<h6 key=${'h' + x.head}>${x.head}</h6>`}<button type="button" key=${n} role="option" aria-selected=${n === i} class=${n === i ? 'is-on' : ''} onPointerMove=${(e) => { if (e.pointerType === 'mouse' && n !== i) at(n); }} onClick=${() => choose(x)}><${Icon} n=${x.icon} /><span>${x.title}</span>${x.sub && html`<small>${x.sub}</small>`}</button>`)}</div>`;
}

// ── 點到連結、小方塊 ──
function onClick(e) {
  const a = e.target.closest?.('.ed-root a[href], .ed-rt a[href], .ed-root [data-x], .ed-rt [data-x]'); if (!a || a.closest('.is-view')) return;
  const root = a.closest('[contenteditable=true]'), s = root?.__surface; if (!s || !s.owns(a)) return;
  e.preventDefault(); e.stopPropagation(); const mod = e.metaKey || e.ctrlKey;
  if (a.dataset.x) { const k = JSON.parse(a.dataset.x); openAtom(s, a, k, mod); return; }
  if (mod) { openHref(a.getAttribute('href')); return; }
  const sel = s.sel(); if (sel) editLink(s, sel, a);
}
const openHref = (u) => { if (u?.startsWith('#')) go(u); else if (isSafeHref(u)) window.open(u, '_blank', 'noopener,noreferrer'); };
function atomAt(s, node) { const b = node.closest('[data-tid]'); let o = 0; const w = document.createTreeWalker(b, 5); while (w.nextNode() && w.currentNode !== node) { const n = w.currentNode; if (n.nodeType === 3 && !n.parentElement.closest('[data-x]')) o += n.data.replace(/\u200B/g, '').length; else if (n.nodeType === 1 && (n.dataset.x || n.hasAttribute('data-n'))) o++; } return { id: b.dataset.tid, o }; }
function openAtom(s, node, k, mod) {
  const p = atomAt(s, node), put = (runs) => { s.root.focus({ preventScroll: true }); s.swap(p.id, p.o, p.o + 1, runs, { out: true }); };
  if (k.t === 'math') { popover(node, ({ close }) => html`<${MathForm} value=${k.text} onDone=${(v) => { close(); put(v.trim() ? [{ t: 'math', text: v.trim(), marks: new Map() }] : []); }} />`, { width: 340 }); return; }
  if (k.t === 'wiki' || k.t === 'embed') {
    const to = routeFor(k); if (s.host.top?.props?.onLink?.(k, to)) return; if (to && !isTouch.peek()) { if (mod) import('../core/router.mjs').then((m) => m.openSplit(to)); else go(to); return; }
    const name = k.target; menu(node, [to && { label: '打開', icon: 'arrow-up-right', run: () => go(to) }, !to && { label: `建立「${name}」`, icon: 'plus', run: () => { const o = store.create('note', { title: name, blocks: [] }, { label: `建立「${name}」` }); s.host.rev && (s.host.epoch++, s.host.rev.value++); go('#/notes/' + o.id); } }, { label: '變成一般文字', icon: 'type', run: () => put([{ t: 'text', text: k.alias || k.target, marks: new Map() }]) }, { label: '拿掉', icon: 'x', run: () => put([]) }], { title: name }); return;
  }
  if (k.t === 'blockref') { s.host.top?.api?.().scrollTo(k.target); return; }
  if (k.t === 'footnote') { toast(k.inline ? k.text : '註腳 ' + k.target); return; }
  if (k.t === 'image') import('../core/ui/overlay.mjs').then((m) => m.lightbox([{ url: k.src, caption: k.text }]));
}
function MathForm({ value, onDone }) { const [v, set] = useState(value), out = useMemo(() => ({ __html: texToMathML(v || '\\;', { display: true }) }), [v]); return html`<form class="ed-pf" onSubmit=${(e) => { e.preventDefault(); onDone(v); }}><div class="ed-pf-m" dangerouslySetInnerHTML=${out} /><textarea class="cz-area" rows="2" data-auto autofocus value=${v} onInput=${(e) => set(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); onDone(v); } }} aria-label="LaTeX" /><footer><button type="submit" class="cz-btn is-soft sz-s"><span>完成</span></button></footer></form>`; }

// 連結的小視窗：改網址、打開、複製、拿掉
export function editLink(s, sel, anchor) {
  const id = sel.f.id, own = isFlat(sel) || anchor ? linkAround(s.content(id), sel.f.o) : null, range = own ? { a: { id, o: own.from }, f: { id, o: own.to } } : sel; if (!own && isFlat(sel)) return;
  const back = () => { s.root.focus({ preventScroll: true }); };
  popover(anchor || caretRect(), ({ close }) => html`<${LinkForm} value=${own?.href || ''} text=${plainOf(slice(s.content(id), range.a.o, range.f.o))} onSet=${(u) => { close(); back(); s.setLink(range, u); }} onOpen=${own && (() => { close(); openHref(own.href); })} onCopy=${own && (async () => { if (await copyText(own.href)) toast('已複製網址'); close(); })} onOff=${own && (() => { close(); back(); s.setLink(range, null); })} />`, { width: 320 });
}
function LinkForm({ value, text, onSet, onOpen, onCopy, onOff }) {
  const [v, set] = useState(value), hits = useMemo(() => (v && !/^(https?:|mailto:|#\/|www\.)/i.test(v) ? suggestLinks(v, { limit: 4 }) : []), [v]);
  const norm = (u) => { const x = u.trim(); if (!x) return ''; if (/^(https?:|mailto:|tel:|#\/)/i.test(x)) return x; if (/^[\w.+-]+@[\w-]+\.[\w.]+$/.test(x)) return 'mailto:' + x; return 'https://' + x; };
  return html`<form class="ed-pf" onSubmit=${(e) => { e.preventDefault(); const u = norm(v); onSet(u && isSafeHref(u) ? u : null); }}>
    <span class="cz-in"><${Icon} n="link-2" /><input data-auto autofocus placeholder="貼上網址，或找一篇筆記" value=${v} onInput=${(e) => set(e.target.value)} aria-label="連結網址" /></span>
    ${hits.length > 0 && html`<div class="ed-pf-l">${hits.map((o) => html`<button type="button" key=${o.id} onClick=${() => onSet(kindInfo(o.kind).route ? kindInfo(o.kind).route(o) : '#/notes/' + o.id)}><${Icon} n=${iconOf(o)} /><span>${titleOf(o)}</span></button>`)}</div>`}
    <footer>${onOpen && html`<button type="button" class="cz-btn is-plain sz-s" onClick=${onOpen}><${Icon} n="arrow-up-right" /><span>打開</span></button><button type="button" class="cz-btn is-plain sz-s" onClick=${onCopy}><${Icon} n="copy" /><span>複製</span></button><button type="button" class="cz-btn is-plain sz-s" onClick=${onOff}><${Icon} n="unlink" /><span>拿掉</span></button>`}<button type="submit" class="cz-btn is-soft sz-s"><span>套用</span></button></footer></form>`;
}
// 貼上一個網址之後：問要不要換成卡片
export function afterLink(ed, got) {
  const s = ed.surface?.last; if (!s) return; const id = s.f.id, b = ed.get(id); if (!b || plainOf(b.content).trim() !== got.link) return;
  toast('已貼上連結', { icon: 'link-2', action: { label: '改成網頁卡片', run: () => { if (ed.get(id)) { const n = newBlock('embed', { id, url: got.link, indent: b.indent }); const list = ed.blocks.slice(), i = ed.at(id); list.splice(i, 1, n, ...(ed.blocks[i + 1] ? [] : [M.paragraph()])); ed.commit(list, null, { label: '換成網頁卡片' }); } } } });
}
export { findByTitle };
