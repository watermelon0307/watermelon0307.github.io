// 尋找與取代（⌘F）。找到的地方用色塊墊在字下面，不動內文；表格、程式碼裡的也找得到，但要自己進去改。
import { html, signal, useEffect, useLayoutEffect, useRef, useState } from '../core/lib.mjs';
import { cx } from '../core/ui/hooks.mjs';
import { Btn, IconBtn } from '../core/ui/base.mjs';
import { toast } from '../core/ui/overlay.mjs';
import * as M from './model.mjs';
import { isTextType, blockText } from './registry.mjs';
import { plainOf, spliceRuns, textRun, marksAt } from './inline.mjs';
import { pointAt } from './dom.mjs';

const MAX = 2000;
export const makeFinder = () => signal(null);          // null：沒開；{ q, i, hits:[{ id, from, to }], same（分大小寫）}

export function search(doc, q, same) {
  if (!q) return [];
  const out = [], fix = (t) => (same ? t : t.toLowerCase()), want = fix(q);
  for (const b of doc) {
    if (out.length >= MAX) break;
    if (!isTextType(b.type)) { if (fix(blockText(b)).includes(want)) out.push({ id: b.id, whole: true }); continue; }
    const t = fix(plainOf(M.runsOf(b)));
    for (let i = t.indexOf(want); i >= 0 && out.length < MAX; i = t.indexOf(want, i + want.length)) out.push({ id: b.id, from: i, to: i + want.length });
  }
  return out;
}
export function openFind(s, q) {
  const now = s.finder.peek(), text = q ?? (s.text().split('\n')[0].slice(0, 80) || now?.q || ''), at = s.sel?.focus;
  const hits = search(s.doc, text, now?.same), here = at ? hits.findIndex((h) => M.indexOf(s.doc, h.id) > M.indexOf(s.doc, at.id) || (h.id === at.id && (h.whole || h.to >= at.off))) : 0;
  if (s.picked.peek()) s.showPicks(null);
  s.finder.value = { same: false, replacing: false, ...now, q: text, hits, i: Math.max(0, here), ask: (now?.ask || 0) + 1 };
}
export function closeFind(s) {
  const f = s.finder.peek(), h = f?.hits[f.i];
  s.finder.value = null;
  if (h && s.rows.has(h.id)) { if (h.whole) s.pick([h.id]); else s.select({ anchor: { id: h.id, off: h.from }, focus: { id: h.id, off: h.to } }); } else s.api.focus();
}
function again(s, patch = {}) {
  const f = { ...s.finder.peek(), ...patch }, hits = search(s.doc, f.q, f.same);
  s.finder.value = { ...f, hits, i: Math.max(0, Math.min(f.i, hits.length - 1)) };
}
function step(s, d) {
  const f = s.finder.peek(), n = f.hits.length;
  if (n) s.finder.value = { ...f, i: (f.i + d + n) % n };
}
function replaceOne(s, to) {
  const f = s.finder.peek(), h = f.hits[f.i];
  if (!h) return;
  if (h.whole) return void toast('這一處在表格或程式碼裡，請直接點進去改');
  if (s.block(h.id).locked) { step(s, 1); return void toast('這一塊鎖住了，先跳過', { icon: 'lock' }); }
  const runs = M.runsOf(s.block(h.id)), next = spliceRuns(runs, h.from, h.to, textRun(to, marksAt(runs, h.from + 1)));
  s.apply(s.doc.map((b) => (b.id === h.id ? M.withRuns(b, next) : b)), { label: '取代' });
  again(s);
}
function replaceAll(s, to) {
  const f = s.finder.peek(), by = new Map();
  for (const h of f.hits) if (!h.whole && !s.block(h.id).locked) by.set(h.id, [...(by.get(h.id) || []), h]);
  let n = 0;
  const next = s.doc.map((b) => { const hs = by.get(b.id); if (!hs) return b; let runs = M.runsOf(b); for (const h of hs.reverse()) { runs = spliceRuns(runs, h.from, h.to, textRun(to, marksAt(runs, h.from + 1))); n++; } return M.withRuns(b, runs); });
  if (!n) return void toast('沒有可以取代的地方');
  s.apply(next, { label: `取代 ${n} 處` });
  const rest = f.hits.length - n;
  toast(`已取代 ${n} 處${rest ? `，另外 ${rest} 處在表格、程式碼或鎖住的地方，沒有動` : ''}`, { action: { label: '復原', run: () => s.undo() } });
  again(s);
}

export function FindBar({ s }) {
  const f = s.finder.value, inp = useRef(), [to, setTo] = useState('');
  s.tick.value;
  useLayoutEffect(() => { if (f?.ask) { inp.current?.focus(); inp.current?.select(); } }, [f?.ask]);          // 要馬上拿到焦點，緊接著打的字才不會跑進內文
  useEffect(() => { if (f && f.doc !== s.doc) { const t = setTimeout(() => { if (s.finder.peek()) again(s, { doc: s.doc }); }, f.doc ? 120 : 0); return () => clearTimeout(t); } return undefined; });
  const h = f?.hits[f.i];
  useEffect(() => { if (h) { s.open(h.id); showHit(s, h); } }, [h?.id, h?.from, f?.i]);
  if (!f) return null;
  const key = (e) => {
    if (e.isComposing) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeFind(s); }
    if (e.key === 'Enter') { e.preventDefault(); step(s, e.shiftKey ? -1 : 1); }
  };
  return html`<div class="ed-find-w"><div class="ed-find" role="search" onKeyDown=${(e) => { if (e.key === 'Escape') key(e); }}><div>
    <label class="cz-in"><input ref=${inp} aria-label="尋找" placeholder="尋找" value=${f.q} onInput=${(e) => again(s, { q: e.currentTarget.value, i: 0 })} onKeyDown=${key} /></label>
    <span class="ed-find-n" aria-live="polite">${f.q ? (f.hits.length ? `${f.i + 1} / ${f.hits.length}${f.hits.length >= MAX ? '+' : ''}` : '沒有') : ''}</span>
    <${IconBtn} n="chevron-up" size="s" label="上一個" disabled=${!f.hits.length} onClick=${() => step(s, -1)} /><${IconBtn} n="chevron-down" size="s" label="下一個" disabled=${!f.hits.length} onClick=${() => step(s, 1)} />
    <${IconBtn} n="case-sensitive" size="s" label="分大小寫" on=${f.same} onClick=${() => again(s, { same: !f.same })} />
    ${!s.readOnly && html`<${IconBtn} n="replace" size="s" label="取代" on=${f.replacing} onClick=${() => { s.finder.value = { ...f, replacing: !f.replacing }; }} />`}
    <${IconBtn} n="x" size="s" label="關閉" onClick=${() => closeFind(s)} /></div>
    ${f.replacing && !s.readOnly && html`<div><label class="cz-in"><input aria-label="取代成" placeholder="取代成" value=${to} onInput=${(e) => setTo(e.currentTarget.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); replaceOne(s, to); } }} /></label>
      <${Btn} size="s" disabled=${!f.hits.length} onClick=${() => replaceOne(s, to)}>取代</${Btn}><${Btn} size="s" disabled=${!f.hits.length} onClick=${() => replaceAll(s, to)}>全部</${Btn}></div>`}</div></div>`;
}
function showHit(s, h) {
  const row = s.rows.get(h.id), box = s.scroller(), r = row?.getBoundingClientRect(), page = box === document.scrollingElement ? { top: 0, bottom: innerHeight } : box.getBoundingClientRect();
  if (r && (r.top < page.top + 70 || r.bottom > page.bottom - 40)) row.scrollIntoView({ block: 'center' });
}

// ── 墊在字下面的色塊：找到的字，還有開面板時原本選到的範圍 ──
function boxesOf(s, id, from, to) {
  const row = s.rows.get(id);
  if (!row || row.hidden) return [];
  if (!row._txt || from === undefined) { const r = row.getBoundingClientRect(); return [r]; }
  const r = document.createRange(), a = pointAt(row._txt, from), b = pointAt(row._txt, to);
  r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]);
  return [...r.getClientRects()].filter((x) => x.width > 0.5);
}
export const Shades = ({ s }) => (s.finder.value || s.shade.value ? html`<${ShadeLayer} s=${s} />` : null);
function ShadeLayer({ s }) {
  const f = s.finder.value, sel = s.shade.value, el = useRef(), [w, setW] = useState(0);
  s.tick.value;
  useEffect(() => { const o = new ResizeObserver(() => setW(s.root.clientWidth)); o.observe(s.root); return () => o.disconnect(); }, []);
  useLayoutEffect(() => {
    const wrap = s.root.parentElement.getBoundingClientRect(), frag = document.createDocumentFragment();
    const add = (list, cls) => { for (const r of list) { const d = document.createElement('i'); d.className = cls; d.style.cssText = `left:${r.left - wrap.left}px;top:${r.top - wrap.top}px;width:${r.width}px;height:${r.height}px`; frag.append(d); } };
    if (f) { const lo = Math.max(0, f.i - 200); f.hits.slice(lo, f.i + 200).forEach((h, k) => add(boxesOf(s, h.id, h.from, h.to), cx(h.whole && 'is-whole', lo + k === f.i && 'is-now'))); }
    if (sel && !M.isCaret(sel)) { const r = M.ordered(s.doc, sel); if (r) for (const b of s.doc.slice(r.i, r.j + 1)) add(boxesOf(s, b.id, b.id === r.from.id ? r.from.off : 0, b.id === r.to.id ? r.to.off : M.sizeOf(b)), 'is-sel'); }
    el.current.replaceChildren(frag);
  }, [f, sel, s.tick.value, w]);
  return html`<div class="ed-shades" ref=${el} aria-hidden="true" />`;
}
