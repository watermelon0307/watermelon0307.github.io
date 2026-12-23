// 自由排列：選取、搬動（會吸到邊、中線和等距）、改大小、旋轉、群組、圖層、鎖定。拖的時候直接移畫面上的節點，放開才存檔。
import { html, useState, useRef, useLayoutEffect, useMemo, signal } from '../../core/lib.mjs';
import { Icon, IconBtn, menu, popover, Slider, Stepper, Seg, Field, ColorField, cx, toast } from '../../core/ui.mjs';
import { buildSnap, snapMove, snapResize } from '../../canvas/snap.mjs';
import { contextOf, textHeight, freeEl } from './scene.mjs';
import { norm, slim, elId, ratioOf, item, layoutOf } from './model.mjs';
import { colorOf, tokenOf } from './kit.mjs';
import { pickPictures, storePicture } from './pics.mjs';
import { pickFiles } from '../../core/ui.mjs';
import { editObjectTable } from './grid.mjs';
import { Switch } from './bits.mjs';

const clip = signal([]);                                                             // 複製的物件，可以貼到別張
const r1 = (n) => Math.round(n * 10) / 10, els = (ed) => norm(ed.slide).els, byId = (ed, id) => els(ed).find((e) => e.id === id);
/** 物件的外框。線用兩端算；轉過的用轉完的外框 */
export function boxOf(e) {
  if (e.k === 'line') return { x: Math.min(e.x1, e.x2), y: Math.min(e.y1, e.y2), w: Math.abs(e.x2 - e.x1), h: Math.abs(e.y2 - e.y1) }; if (!e.rot) return { x: e.x, y: e.y, w: e.w, h: e.h };
  const a = (e.rot * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), w = e.w * c + e.h * s, h = e.w * s + e.h * c; return { x: e.x + (e.w - w) / 2, y: e.y + (e.h - h) / 2, w, h };
}
const union = (list) => { const b = list.map(boxOf), x = Math.min(...b.map((o) => o.x)), y = Math.min(...b.map((o) => o.y)); return { x, y, w: Math.max(...b.map((o) => o.x + o.w)) - x, h: Math.max(...b.map((o) => o.y + o.h)) - y }; };
const moved = (e, dx, dy) => (e.k === 'line' ? { ...e, x1: r1(e.x1 + dx), y1: r1(e.y1 + dy), x2: r1(e.x2 + dx), y2: r1(e.y2 + dy) } : { ...e, x: r1(e.x + dx), y: r1(e.y + dy) });
const edit = (ed, ids, fn, label, merge) => ed.change((s) => slim({ ...s, els: s.els.map((e) => (ids.includes(e.id) ? fn(e) : e)) }), { label, merge: merge && `slides:${ed.slide.id}:${merge}:${ids.join()}` });
const withGroup = (ed, id) => { const e = byId(ed, id); return e?.grp ? els(ed).filter((x) => x.grp === e.grp).map((x) => x.id) : [id]; };

// ── 加東西 ──
const SHAPE_LIST = [['round', '圓角方塊', 'square'], ['rect', '方塊', 'rectangle'], ['ellipse', '圓', 'circle'], ['triangle', '三角形', 'triangle'], ['diamond', '菱形', 'diamond'], ['hexagon', '六角形', 'hexagon'], ['star', '星形', 'star'], ['cloud', '雲', 'cloud'], ['pill', '膠囊', 'toggle-left']];
function put(ed, make) { const R = ratioOf(ed.deck.ratio), n = els(ed).length % 6, e = { id: elId(), ...make({ cx: R.w / 2 + n * 18, cy: R.h / 2 + n * 18, u: Math.min(R.w, R.h) }) }; ed.change((s) => slim({ ...s, els: [...norm(s).els, e] }), { label: '加東西' }); ed.setSel?.([e.id]); return e; }
const block = (c, w, h) => ({ x: Math.round(c.cx - w / 2), y: Math.round(c.cy - h / 2), w: Math.round(w), h: Math.round(h) });
export function insertItems(ed) {
  return [
    { label: '文字', icon: 'text-t', run: () => { const e = put(ed, (c) => ({ k: 'text', ...block(c, c.u * 0.6, c.u * 0.07), size: Math.round(c.u * 0.045), t: '' })); if (!ed.phone) setTimeout(() => ed.setEdit({ path: `el:${e.id}:t` }), 40); } },
    { label: '圖片', icon: 'image', run: () => pickPictures(ed) }, { label: '形狀', icon: 'shapes', sub: SHAPE_LIST.map(([s, label, icon]) => ({ label, icon, run: () => put(ed, (c) => ({ k: 'shape', s, ...block(c, c.u * 0.34, c.u * (s === 'pill' ? 0.13 : 0.26)), fill: 'accent' })) })) },
    { label: '線', icon: 'line-segment', run: () => put(ed, (c) => ({ k: 'line', x1: c.cx - c.u * 0.2, y1: c.cy, x2: c.cx + c.u * 0.2, y2: c.cy, color: 'ink', lw: 3 })) }, { label: '箭頭', icon: 'arrow-right', run: () => put(ed, (c) => ({ k: 'line', x1: c.cx - c.u * 0.2, y1: c.cy, x2: c.cx + c.u * 0.2, y2: c.cy, color: 'ink', lw: 3, a2: 'arrow' })) },
    ed.slide.lay === 'free' && { label: '表格', icon: 'table', run: () => { const e = put(ed, (c) => ({ k: 'table', ...block(c, c.u * 0.9, c.u * 0.4), table: { rows: [['欄名', '欄名'], ['', ''], ['', '']], head: true } })); editObjectTable(ed, e); } },
    ed.slide.lay === 'free' && { label: '圖表', icon: 'chart-bar', run: () => { const e = put(ed, (c) => ({ k: 'chart', ...block(c, c.u * 0.9, c.u * 0.5), chart: { type: 'bar' }, table: { rows: [['', '數值'], ['', ''], ['', '']], head: true } })); editObjectTable(ed, e); } }
  ].filter(Boolean);
}

// ── 對選取的東西做的事 ──
const layer = (ed, ids, how) => ed.change((s) => { const all = [...s.els], mine = all.filter((e) => ids.includes(e.id)), rest = all.filter((e) => !ids.includes(e.id)); if (how === 'top') return slim({ ...s, els: [...rest, ...mine] }); if (how === 'end') return slim({ ...s, els: [...mine, ...rest] }); const at = all.findIndex((e) => ids.includes(e.id)), d = how === 'up' ? 1 : -1, k = Math.max(0, Math.min(rest.length, at + d)); return slim({ ...s, els: [...rest.slice(0, k), ...mine, ...rest.slice(k)] }); }, { label: '調整前後' });
const drop = (ed, ids) => { ed.change((s) => slim({ ...s, els: s.els.filter((e) => !ids.includes(e.id)) }), { label: '刪除物件' }); ed.setSel([]); toast('已刪除', { undo: true, icon: 'trash' }); };
const group = (ed, ids) => { const g = elId(); edit(ed, ids, (e) => ({ ...e, grp: g }), '群組'); }, ungroup = (ed, ids) => edit(ed, ids, ({ grp, ...e }) => e, '解散群組');
function pasteEls(ed, list, d = 24) { const map = {}, copies = list.map((e) => ({ ...moved(structuredClone(e), d, d), id: elId(), ...(e.grp ? { grp: map[e.grp] ||= elId() } : {}) })); ed.change((s) => slim({ ...norm(s), els: [...norm(s).els, ...copies] }), { label: '貼上' }); ed.setSel(copies.map((e) => e.id)); }
const lockAll = (ed, ids, on) => { edit(ed, ids, ({ lock, ...e }) => (on ? { ...e, lock: true } : e), on ? '鎖定' : '解除鎖定'); if (on) ed.setSel([]); };
/** 鍵盤：回傳 true 表示處理了 */
export function objectKeys(ed, e) {
  const cmd = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), ids = ed.sel, list = els(ed);
  if (cmd && k === 'v' && clip.peek().length) { pasteEls(ed, clip.peek()); return true; } if (cmd && k === 'a' && list.length && ed.slide.lay === 'free') { ed.setSel(list.filter((x) => !x.lock).map((x) => x.id)); return true; }
  if (!ids.length) return false; const mine = list.filter((x) => ids.includes(x.id)), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (d && !cmd) { const n = e.shiftKey ? 10 : 1; edit(ed, ids, (x) => moved(x, d[0] * n, d[1] * n), '搬動', 'nudge'); return true; }
  if (cmd && (k === 'c' || k === 'x')) { clip.value = mine; if (k === 'x') drop(ed, ids); return true; } if (cmd && k === 'd') { pasteEls(ed, mine); return true; } if (cmd && k === 'g') { if (e.shiftKey) ungroup(ed, ids); else if (ids.length > 1) group(ed, ids); return true; }
  if (cmd && (e.key === ']' || e.key === '[')) { layer(ed, ids, e.key === ']' ? 'up' : 'down'); return true; } if (e.key === 'Delete' || e.key === 'Backspace') { drop(ed, ids); return true; } if (e.key === 'Escape') { ed.setSel([]); return true; }
  if (e.key === 'Enter' && mine.length === 1 && ['text', 'shape'].includes(mine[0].k)) { ed.setEdit({ path: `el:${mine[0].id}:t` }); return true; } return false;
}

// ── 畫面上的框與手把 ──
const HANDLES = [['nw', -1, -1], ['n', 0, -1], ['ne', 1, -1], ['e', 1, 0], ['se', 1, 1], ['s', 0, 1], ['sw', -1, 1], ['w', -1, 0]];
function track(e, move, end) { const id = e.pointerId, mv = (ev) => { if (ev.pointerId === id) { ev.preventDefault(); move(ev); } }, up = (ev) => { if (ev.pointerId !== id) return; removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); end(ev); }; addEventListener('pointermove', mv, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up); }

export function FreeLayer({ ed, k, scene, paper, onDown }) {
  const [live, setLive] = useState(null), [guides, setGuides] = useState([]), [area, setArea] = useState(null), root = useRef(), all = els(ed), ids = ed.sel.filter((id) => all.some((e) => e.id === id)), mine = all.filter((e) => ids.includes(e.id)), one = mine.length === 1 ? mine[0] : null;
  const at = (e) => { const b = root.current.getBoundingClientRect(); return { x: (e.clientX - b.left) / k, y: (e.clientY - b.top) / k }; }, node = (id) => paper.current?.querySelector(`[data-p="el:${id}"]`), others = (skip) => buildSnap([{ x: 0, y: 0, w: scene.W, h: scene.H }, ...scene.els.filter((e) => e.path && !e.ghost && !skip.includes(e.path.slice(3)) && !e.lock).map(boxOf)]);
  const startMove = (e, list) => {
    const from = at(e), items = all.filter((x) => list.includes(x.id)), b0 = union(items), snap = others(list), nodes = list.map(node).filter(Boolean); let d = null; e.preventDefault();
    track(e, (ev) => { const p = at(ev); let dx = p.x - from.x, dy = p.y - from.y; if (!d && Math.hypot(dx, dy) * k < 4) return; if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; } const s = ev.altKey ? { dx: 0, dy: 0, guides: [] } : snapMove(snap, { ...b0, x: b0.x + dx, y: b0.y + dy }, { tol: 6 / k }); d = { dx: dx + s.dx, dy: dy + s.dy }; nodes.forEach((n) => { n.style.translate = `${d.dx}px ${d.dy}px`; }); setGuides(s.guides); setLive({ dx: d.dx, dy: d.dy }); },
      () => { nodes.forEach((n) => { n.style.translate = ''; }); setGuides([]); setLive(null); if (d && (d.dx || d.dy)) edit(ed, list, (x) => moved(x, d.dx, d.dy), '搬動'); });
  };
  const startSize = (e, hx, hy) => {
    e.preventDefault(); e.stopPropagation(); const el = one, from = at(e), a = ((el.rot || 0) * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a), snap = others([el.id]), keep = el.k === 'img' && hx && hy, n = node(el.id), text = el.k === 'text', ctx = contextOf(ed.deck, ed.i); let out = null;
    track(e, (ev) => {
      const p = at(ev), gx = p.x - from.x, gy = p.y - from.y; let w = Math.max(16, el.w + hx * (gx * cos + gy * sin)), h = Math.max(text ? 8 : 6, el.h + hy * (-gx * sin + gy * cos));
      if (keep || (ev.shiftKey && hx && hy)) { const s = Math.max(w / el.w, h / el.h); w = el.w * s; h = el.h * s; }
      const box = (W, H) => { const lx = (hx * (W - el.w)) / 2, ly = (hy * (H - el.h)) / 2; return { x: el.x + el.w / 2 + lx * cos - ly * sin - W / 2, y: el.y + el.h / 2 + lx * sin + ly * cos - H / 2, w: W, h: H }; };
      if (!el.rot && !ev.altKey && !keep) { const b = box(w, h), s = snapResize(snap, b, hx, hy, { tol: 6 / k }); if (s.dx !== null) w += hx * s.dx; if (s.dy !== null) h += hy * s.dy; setGuides(s.guides(box(w, h))); }
      if (text) h = hy ? Math.max(h, textHeight(ctx, el, w)) : textHeight(ctx, el, w); out = box(w, h); if (n) Object.assign(n.style, { left: out.x + 'px', top: out.y + 'px', width: out.w + 'px', height: out.h + 'px' }); setLive({ box: out });
    }, () => { setGuides([]); setLive(null); if (out) edit(ed, [el.id], (x) => ({ ...x, x: r1(out.x), y: r1(out.y), w: r1(out.w), h: r1(out.h) }), '改大小'); });
  };
  const startEnd = (e, w) => { e.preventDefault(); e.stopPropagation(); const el = one, snap = others([el.id]); let out = null; track(e, (ev) => { let p = at(ev); const o = w === 1 ? { x: el.x2, y: el.y2 } : { x: el.x1, y: el.y1 }; if (ev.shiftKey) { const a = Math.round(Math.atan2(p.y - o.y, p.x - o.x) / (Math.PI / 12)) * (Math.PI / 12), l = Math.hypot(p.x - o.x, p.y - o.y); p = { x: o.x + Math.cos(a) * l, y: o.y + Math.sin(a) * l }; } else if (!ev.altKey) { if (Math.abs(p.y - o.y) * k < 6) p.y = o.y; if (Math.abs(p.x - o.x) * k < 6) p.x = o.x; const s = snapMove(snap, { x: p.x, y: p.y, w: 0, h: 0 }, { tol: 6 / k, gaps: false }); p = { x: p.x + s.dx, y: p.y + s.dy }; } out = w === 1 ? { x1: r1(p.x), y1: r1(p.y) } : { x2: r1(p.x), y2: r1(p.y) }; setLive({ line: { ...el, ...out } }); }, () => { setLive(null); if (out) edit(ed, [el.id], (x) => ({ ...x, ...out }), '改線'); }); };
  const startTurn = (e) => { e.preventDefault(); e.stopPropagation(); const el = one, c = { x: el.x + el.w / 2, y: el.y + el.h / 2 }, n = node(el.id); let rot = el.rot || 0; track(e, (ev) => { const p = at(ev); rot = (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI + 90; const near = Math.round(rot / 15) * 15; if (ev.shiftKey || Math.abs(rot - near) < 3) rot = near; rot = Math.round(((((rot + 180) % 360) + 360) % 360) - 180); if (n) n.style.transform = `rotate(${rot}deg)`; setLive({ box: el, rot }); }, () => { setLive(null); edit(ed, [el.id], ({ rot: _, ...x }) => (rot ? { ...x, rot } : x), '旋轉'); }); };
  onDown.current = (e) => {
    if (e.button || e.target.closest('.sl-ed, .sl-obj')) return; const path = e.target.closest('[data-p]')?.dataset.p || '', id = path.startsWith('el:') && path.slice(3), el = id && byId(ed, id);
    if (el && !el.lock) {
      const grp = withGroup(ed, id), was = ids.includes(id); if (e.shiftKey) { ed.setSel(was ? ids.filter((x) => !grp.includes(x)) : [...ids, ...grp]); return; }
      const list = was ? ids : grp; if (!was) { ed.setSel(grp); ed.setEdit(null); } if (ed.edit?.path?.startsWith('el:' + id)) return;
      // 已經選到的字再點一下就是要改字
      if (was && list.length === 1 && ['text', 'shape'].includes(el.k) && !ed.phone) { const x = e.clientX, y = e.clientY; let still = true; const mv = (ev) => { if (Math.hypot(ev.clientX - x, ev.clientY - y) > 4) still = false; }; addEventListener('pointermove', mv); addEventListener('pointerup', () => { removeEventListener('pointermove', mv); if (still) ed.setEdit({ path: `el:${id}${el.items ? '' : ':t'}`, x, y }); }, { once: true }); }
      return startMove(e, list);
    }
    if (ids.length) ed.setSel([]);
    if (ed.slide.lay === 'free' && !(ed.phone && e.pointerType === 'touch')) { const from = at(e); let a = null; track(e, (ev) => { const p = at(ev); a = { x: Math.min(p.x, from.x), y: Math.min(p.y, from.y), w: Math.abs(p.x - from.x), h: Math.abs(p.y - from.y) }; setArea(a.w * k + a.h * k > 8 ? a : null); }, () => { setArea(null); if (a && a.w * k + a.h * k > 8) { const hit = all.filter((x) => { if (x.lock) return false; const b = boxOf(x); return b.x < a.x + a.w && b.x + b.w > a.x && b.y < a.y + a.h && b.y + b.h > a.y; }); ed.setSel([...new Set(hit.flatMap((x) => withGroup(ed, x.id)))]); } }); }
  };
  const box = live?.box || (mine.length ? (one && one.k !== 'line' ? one : union(mine)) : null), dx = live?.dx || 0, dy = live?.dy || 0, px = (b) => ({ left: (b.x + dx) * k + 'px', top: (b.y + dy) * k + 'px', width: b.w * k + 'px', height: b.h * k + 'px' }), line = one?.k === 'line' ? live?.line || one : null, editing = ed.edit?.path?.startsWith('el:');
  return html`<div class="sl-free" ref=${root}>${guides.map((g, i) => (g.kind === 'line' ? html`<i key=${i} class="sl-guide" style=${g.axis === 'x' ? { left: g.at * k + 'px', top: g.from * k + 'px', height: (g.to - g.from) * k + 'px', width: '1px' } : { top: g.at * k + 'px', left: g.from * k + 'px', width: (g.to - g.from) * k + 'px', height: '1px' }} />` : g.spans.map((s, j) => html`<i key=${i + '-' + j} class="sl-guide is-gap" style=${g.axis === 'x' ? { left: s.from * k + 'px', width: (s.to - s.from) * k + 'px', top: s.at * k + 'px', height: '1px' } : { top: s.from * k + 'px', height: (s.to - s.from) * k + 'px', left: s.at * k + 'px', width: '1px' }} />`)))}${area && html`<i class="sl-area" style=${px(area)} />`}
    ${line && html`<div class="sl-obj">${live?.line && html`<svg class="sl-line"><line x1=${line.x1 * k} y1=${line.y1 * k} x2=${line.x2 * k} y2=${line.y2 * k} /></svg>`}${[[1, line.x1, line.y1], [2, line.x2, line.y2]].map(([w, x, y]) => html`<button type="button" key=${w} class="sl-hd is-end" aria-label=${w === 1 ? '線的起點' : '線的終點'} style=${{ left: (x + dx) * k + 'px', top: (y + dy) * k + 'px' }} onPointerDown=${(e) => startEnd(e, w)} />`)}</div>`}
    ${box && !line && html`<div class=${cx('sl-sel', mine.length > 1 && 'is-many')} style=${{ ...px(box), transform: one && (live?.rot ?? one.rot) ? `rotate(${live?.rot ?? one.rot}deg)` : 'none' }}>${one && !editing && html`<span class="sl-obj">${HANDLES.filter(([, , hy]) => one.k !== 'text' || !hy || one.fill).map(([n, hx, hy]) => html`<button type="button" key=${n} class=${'sl-hd is-' + n} aria-label="改大小" onPointerDown=${(e) => startSize(e, hx, hy)} />`)}<button type="button" class="sl-hd is-turn" aria-label="旋轉" onPointerDown=${startTurn} /></span>`}</div>`}
    ${mine.length > 0 && !live && !editing && html`<${ObjectBar} ed=${ed} ids=${ids} mine=${mine} one=${one} k=${k} scene=${scene} />`}</div>`;
}

// ── 選到東西時的工具列 ──
const TOKENS = [['ink', '文字色'], ['sub', '淡一點'], ['accent', '主色'], ['white', '白'], ['soft', '淡主色'], ['panel', '底板'], ['s2', '第二色'], ['s3', '第三色'], ['s4', '第四色'], ['s5', '第五色'], ['s6', '第六色']];
export function Colors({ C, value, onPick, none }) { const cur = colorOf(C, value); return html`<div class="sl-colors">${none && html`<button type="button" class=${cx('sl-sw is-none', !cur && 'is-on')} aria-label="沒有顏色" onClick=${() => onPick('none')} />`}${TOKENS.filter(([t]) => t[0] !== 's' || !/\d/.test(t) || C.series[+t[1] - 1]).map(([t, name]) => html`<button type="button" key=${t} class=${cx('sl-sw', value === t && 'is-on')} style=${{ '--sw': colorOf(C, t) }} aria-label=${name} title=${name} onClick=${() => onPick(t)} />`)}<${ColorField} value=${/^#/.test(cur || '') ? cur : C.ink} onChange=${(v) => v && onPick(tokenOf(C, v))} /></div>`; }
function ObjectBar({ ed, ids, mine, one, k, scene }) {
  const ref = useRef(), b = union(mine), [pos, setPos] = useState(null), C = scene.C, set = (patch, label = '改樣子', merge) => edit(ed, ids, (e) => { const n = { ...e, ...patch }; for (const q of Object.keys(patch)) if (patch[q] === undefined) delete n[q]; if (n.k === 'text' && ('size' in patch || 'weight' in patch || 'font' in patch || 'items' in patch)) n.h = textHeight(contextOf(ed.deck, ed.i), n); return n; }, label, merge), kinds = new Set(mine.map((e) => e.k)), text = kinds.size === 1 && kinds.has('text'), shape = kinds.size === 1 && kinds.has('shape'), line = kinds.size === 1 && kinds.has('line'), first = mine[0], live = freeEl(contextOf(ed.deck, ed.i), first);
  // 放在選到的東西上面；上面放不下就放下面，左右不超出投影片
  useLayoutEffect(() => { const el = ref.current; if (!el || ed.phone) return; const w = el.offsetWidth, W = scene.W * k, x = Math.max(-20, Math.min(W - w + 20, (b.x + b.w / 2) * k - w / 2)), up = b.y * k - 60 - (one && one.k !== 'line' ? 22 : 0), y = up > -24 ? up : Math.min(scene.H * k + 6, (b.y + b.h) * k + 16); setPos({ x, y }); }, [b.x, b.y, b.w, b.h, k, mine.length, first.k]);
  const pop = (render, width = 260) => (e) => popover(e.currentTarget, render, { width, cls: 'sl-popover' }), sw = (name, field, none) => html`<button type="button" class="sl-bt" aria-label=${name} title=${name} onClick=${pop(({ close }) => html`<div class="sl-pop"><${Colors} C=${C} value=${first[field] ?? tokenOf(C, live[field])} none=${none} onPick=${(v) => { set({ [field]: v }, '改顏色', 'color'); if (v[0] !== '#') close(); }} /></div>`)}><i class=${cx('sl-dotc', !live[field] && 'is-none')} style=${{ '--sw': live[field] || 'transparent' }} /></button>`;
  const more = () => [
    { label: '複製', icon: 'copy', hint: '⌘D', run: () => pasteEls(ed, mine) }, { label: '移到最上層', icon: 'arrow-line-up', run: () => layer(ed, ids, 'top') }, { label: '移到最下層', icon: 'arrow-line-down', run: () => layer(ed, ids, 'end') },
    ids.length > 1 && !mine.every((e) => e.grp && e.grp === first.grp) && { label: '組成群組', icon: 'selection-all', run: () => group(ed, ids) }, mine.some((e) => e.grp) && { label: '解散群組', icon: 'selection-slash', run: () => ungroup(ed, ids) },
    { label: '第幾步出現', icon: 'number-circle-one', run: () => popover(ref.current, () => html`<${StepField} ed=${ed} ids=${ids} />`, { width: 260 }) }, { label: '鎖定', icon: 'lock', run: () => { lockAll(ed, ids, true); toast('已鎖定，不會被拖到', { undo: true }); } }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => drop(ed, ids) }
  ].filter(Boolean);
  const align = () => { const by = (how) => () => { const u = ids.length > 1 ? union(mine) : { x: 0, y: 0, w: scene.W, h: scene.H }; edit(ed, ids, (e) => { const q = boxOf(e), d = { l: [u.x - q.x, 0], c: [u.x + u.w / 2 - q.x - q.w / 2, 0], r: [u.x + u.w - q.x - q.w, 0], t: [0, u.y - q.y], m: [0, u.y + u.h / 2 - q.y - q.h / 2], b: [0, u.y + u.h - q.y - q.h] }[how]; return moved(e, ...d); }, '對齊'); }; return [{ label: '靠左', icon: 'align-left', run: by('l') }, { label: '左右置中', icon: 'align-center-horizontal', run: by('c') }, { label: '靠右', icon: 'align-right', run: by('r') }, '-', { label: '靠上', icon: 'align-top', run: by('t') }, { label: '上下置中', icon: 'align-center-vertical', run: by('m') }, { label: '靠下', icon: 'align-bottom', run: by('b') }]; };
  return html`<div class="sl-bar sl-obj" role="toolbar" aria-label="物件" ref=${ref} style=${pos && !ed.phone ? { left: pos.x + 'px', top: pos.y + 'px' } : {}}>
    ${text && html`${sw('文字顏色', 'color')}<button type="button" class="sl-bt" aria-label="字的大小" onClick=${pop(() => html`<${SizeField} ed=${ed} ids=${ids} />`)}>${Math.round(live.size)}</button><${IconBtn} n="text-b" size="s" label="粗體" on=${(first.weight || 400) >= 600} onClick=${() => set({ weight: (first.weight || 400) >= 600 ? 400 : 700 })} /><${IconBtn} n=${{ center: 'text-align-center', right: 'text-align-right' }[first.align] || 'text-align-left'} size="s" label="對齊方式" onClick=${() => set({ align: { left: 'center', center: 'right', right: 'left' }[first.align || 'left'] })} /><${IconBtn} n="list-bullets" size="s" label="條列" on=${!!first.items} onClick=${() => edit(ed, ids, (e) => { const n = { ...e }; if (e.items) { n.t = e.items.map((x) => x.t).join('\n'); delete n.items; } else { n.items = String(e.t || '').split('\n').map((t) => item(t)); delete n.t; } n.h = textHeight(contextOf(ed.deck, ed.i), n); return n; }, '條列')} />`}
    ${shape && html`${sw('填色', 'fill', true)}${sw('框線', 'line', true)}`}${line && html`${sw('顏色', 'color')}<button type="button" class="sl-bt" aria-label="線的樣子" onClick=${pop(() => html`<${LineField} ed=${ed} ids=${ids} />`)}><${Icon} n="line-segment" size=${18} /></button>`}
    ${one?.k === 'img' && html`<${IconBtn} n="image" size="s" label="換圖" onClick=${async () => { const [f] = await pickFiles({ accept: 'image/*' }); if (f) try { const g = await storePicture(f); set({ src: g.src, h: r1(one.w / g.ar) }, '換圖'); } catch (e) { toast(e.message, { tone: 'bad' }); } }} /><${IconBtn} n="frame-corners" size="s" label=${one.fit === 'contain' ? '填滿' : '完整顯示'} on=${one.fit === 'contain'} onClick=${() => set({ fit: one.fit === 'contain' ? undefined : 'contain' })} /><${IconBtn} n="square" size="s" label="圓角" on=${!!one.r} onClick=${() => set({ r: one.r ? undefined : 18 })} />`}
    ${(one?.k === 'table' || one?.k === 'chart') && html`<${IconBtn} n="pencil" size="s" label="改內容" onClick=${() => editObjectTable(ed, one)} />`}<${IconBtn} n="align-center-horizontal" size="s" label="對齊" onClick=${(e) => menu(e.currentTarget, align())} /><${IconBtn} n="trash" size="s" label="刪除" onClick=${() => drop(ed, ids)} /><${IconBtn} n="ellipsis" size="s" label="更多" onClick=${(e) => menu(e.currentTarget, more())} /></div>`;
}
// 彈出來的小設定：自己記現在的值，改了直接存
function useFirst(ed, ids) { return useState(() => byId(ed, ids[0]) || {}); }
const SizeField = ({ ed, ids }) => { const [e, set] = useFirst(ed, ids), c = useMemo(() => contextOf(ed.deck, ed.i), []), put1 = (size) => { set({ ...e, size }); edit(ed, ids, (x) => { const n = { ...x, size }; n.h = textHeight(c, n); return n; }, '改字級', 'size'); }; return html`<div class="sl-pop"><${Field} label="字的大小"><${Slider} value=${Math.round(e.size || 28)} min=${12} max=${200} onChange=${put1} format=${(v) => v} label="字的大小" /></${Field}><${Field} label="字體"><${Seg} block value=${e.font || 'body'} onChange=${(font) => { set({ ...e, font }); edit(ed, ids, (x) => ({ ...x, font }), '改字體'); }} options=${[{ v: 'body', label: '內文' }, { v: 'title', label: '標題' }]} /></${Field}></div>`; };
const LineField = ({ ed, ids }) => { const [e, set] = useFirst(ed, ids), put1 = (p) => { set({ ...e, ...p }); edit(ed, ids, (x) => ({ ...x, ...p }), '改線', 'line'); }; return html`<div class="sl-pop"><${Field} label="粗細"><${Slider} value=${e.lw || 3} min=${1} max=${16} onChange=${(lw) => put1({ lw })} format=${(v) => v} label="粗細" /></${Field}><${Switch} on=${!!e.dash} onChange=${(dash) => put1({ dash })} label="虛線" /><${Switch} on=${e.a1 === 'arrow'} onChange=${(v) => put1({ a1: v ? 'arrow' : '' })} label="起點有箭頭" /><${Switch} on=${e.a2 === 'arrow'} onChange=${(v) => put1({ a2: v ? 'arrow' : '' })} label="終點有箭頭" /></div>`; };
const StepField = ({ ed, ids }) => { const [e, set] = useFirst(ed, ids); return html`<div class="sl-pop"><${Field} label="第幾步出現" hint="0 是一開始就在。播放時按一下多出現一步。"><${Stepper} value=${e.b || 0} min=${0} max=${20} onChange=${(b) => { set({ ...e, b }); ed.change((s) => slim({ ...s, build: 'each', els: s.els.map((x) => (ids.includes(x.id) ? { ...x, b: b || undefined } : x)) }), { label: '出現順序', merge: 'slides:step:' + ids.join() }); }} /></${Field}></div>`; };
/** 被鎖住的東西列出來解鎖，不然點不到 */
export const unlockAll = (ed) => edit(ed, els(ed).filter((e) => e.lock).map((e) => e.id), ({ lock, ...e }) => e, '解除鎖定');
export { layoutOf };
