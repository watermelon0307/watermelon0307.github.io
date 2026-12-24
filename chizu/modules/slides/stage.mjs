// 中間那一張：點哪裡就在原地改哪裡。自由擺的東西交給 free.mjs 選取和拖拉。
import { html, useRef, useState, useLayoutEffect, useEffect, useMemo } from '../../core/lib.mjs';
import { cx, menu, toast, prompt, sheet, Btn, Seg, useFileDrop } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { BlockEditor, RichText } from '../../editor/index.mjs';
import { itemsToBlocks, blocksToItems, getPath, setPath, norm, slim } from './model.mjs';
import { sceneOf } from './scene.mjs';
import { stackOf } from './paint.mjs';
import { Page, urlNow } from './page.mjs';
import { FreeLayer } from './free.mjs';
import { addPictures, pickPictures, replacePicture } from './pics.mjs';
import { editTable } from './grid.mjs';

export function Stage({ ed }) {
  const pane = usePane(), box = useRef(), paper = useRef(), [size, setSize] = useState([0, 0]), scene = sceneOf(ed.deck, ed.i), pad = ed.phone ? 0 : 28, swipe = useRef(null), free = useRef(null);
  useLayoutEffect(() => { const el = box.current, on = () => setSize([el.clientWidth, el.clientHeight]); on(); const ro = new ResizeObserver(on); ro.observe(el); return () => ro.disconnect(); }, []);
  const k = Math.max(0.02, Math.min((size[0] - pad * 2) / scene.W, ed.phone ? 1e6 : (size[1] - pad * 2) / scene.H, ed.phone ? ((pane.height || innerHeight) * 0.4) / scene.H : 1e6));
  useFileDrop(box, ({ files }) => { if (files.length) addPictures(ed, files); });
  // 截圖直接貼上：變成一張圖
  useEffect(() => { const h = (e) => { if (e.defaultPrevented || e.target.closest?.('input,textarea,[contenteditable=true]') || !ed.root.current?.isConnected) return; const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/')); if (files.length) { e.preventDefault(); addPictures(ed, files); } }; addEventListener('paste', h); return () => removeEventListener('paste', h); });
  const tap = (e) => {
    if (e.target.closest('.sl-ed, .sl-obj')) return; const hit = e.target.closest('[data-p]'), path = hit?.dataset.p, cell = e.target.closest('[data-cell]');
    if (path?.startsWith('el:')) return;
    if (!path) { ed.setEdit(null); return; }
    if (path.startsWith('pic:')) { const p = norm(ed.slide).pics[+path.slice(4)]; return p?.src ? menu(e, picMenu(ed, p)) : pickPictures(ed); }
    if (path === 'chart' || (path === 'table' && !cell)) return ed.phone ? focusField(ed, 'table') : editTable(ed);
    if (ed.phone) return focusField(ed, path);
    ed.setEdit({ path: cell ? 'cell:' + cell.dataset.cell : path, x: e.clientX, y: e.clientY });
  };
  const down = (e) => { if (ed.phone && e.pointerType === 'touch') swipe.current = { x: e.clientX, y: e.clientY }; if (ed.edit && !e.target.closest('.sl-ed, .sl-obj') && !e.target.closest('[data-p]')) ed.setEdit(null); free.current?.(e); };
  const up = (e) => { const s = swipe.current; swipe.current = null; if (!s || ed.sel.length || ed.edit) return; const dx = e.clientX - s.x; if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(e.clientY - s.y) * 1.6) ed.go(ed.i + (dx < 0 ? 1 : -1)); };
  const path = ed.edit?.path, hide = path && !path.startsWith('cell') ? path.replace(/^(el:\w+):t$/, '$1') : undefined;
  return html`<div class=${cx('sl-stage', ed.slide.lay === 'free' && 'is-free')} ref=${box} onPointerDown=${down} onPointerUp=${up} onClick=${tap}>${size[0] > 0 && html`<div class="sl-fit" style=${{ width: scene.W * k + 'px', height: scene.H * k + 'px' }}><${Page} deck=${ed.deck} i=${ed.i} k=${k} edit hide=${hide} inner=${paper} /><${FreeLayer} ed=${ed} k=${k} scene=${scene} paper=${paper} onDown=${free} />${path && !ed.phone && html`<${InPlace} key=${ed.slide.id + path} ed=${ed} k=${k} scene=${scene} paper=${paper} />`}</div>`}</div>`;
}
/** 手機：點預覽上的字，跳到下面對應的那一格 */
function focusField(ed, path) { const key = path.startsWith('items') ? 'items' : path, el = ed.root.current?.querySelector(`[data-f="${CSS.escape(key)}"]`) || ed.root.current?.querySelector('[data-f]'); el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); el?.querySelector('input,textarea,[contenteditable=true]')?.focus({ preventScroll: true }); }

/** 原地打字：和投影片上同樣的位置、字體、大小 */
function InPlace({ ed, k, scene, paper }) {
  const { path, x, y } = ed.edit, ref = useRef(), s = norm(ed.slide), cell = path.startsWith('cell:') && paper.current?.querySelector(`[data-cell="${path.slice(5)}"]`), base = path.replace(/^(el:\w+):t$/, '$1'), el = cell ? cellBox(cell, scene, k, paper.current) : scene.els.find((e) => e.path === base), list = !!el?.list, own = base.startsWith('el:') ? s.els.find((e) => e.id === base.slice(3)) : null, start = useMemo(() => (list ? itemsToBlocks(itemsAt(s, base, own)) : null), []), [blocks, setBlocks] = useState(start);
  // 游標放在剛剛點的地方，不是每次都跑到最前面
  useEffect(() => { const t = setTimeout(() => { const box = ref.current, txt = box?.querySelector('[contenteditable=true]'); if (!txt) return; if (!box.contains(document.activeElement)) txt.focus(); if (x === undefined) return; const r = document.caretRangeFromPoint?.(x, y) || (() => { const p = document.caretPositionFromPoint?.(x, y); if (!p) return null; const q = document.createRange(); q.setStart(p.offsetNode, p.offset); return q; })(); if (r && box.contains(r.startContainer)) { const g = getSelection(); g.removeAllRanges(); g.addRange(r); } }, 30); return () => clearTimeout(t); }, []);
  useEffect(() => { if (!el) ed.setEdit(null); }, [!el]); if (!el) return null;
  const close = () => ed.setEdit(null), texts = scene.els.filter((e) => e.k === 'text' && e.path && !e.free).map((e) => e.path), next = (d) => { const p = texts[texts.indexOf(path) + d]; ed.setEdit(p ? { path: p } : null); }, step = (dr, dc) => { const [r, c] = path.slice(5).split(':').map(Number), rows = s.table.rows, w = rows[0].length; let nr = r + dr, nc = c + dc; if (nc >= w) { nc = 0; nr++; } if (nc < 0) { nc = w - 1; nr--; } if (nr < 0) return close(); if (nr >= rows.length) { if (!dc) return close(); ed.change((q) => slim({ ...q, table: { ...q.table, rows: [...q.table.rows, Array(w).fill('')] } }), { label: '加一列' }); } ed.setEdit({ path: `cell:${nr}:${nc}` }); };
  const saveList = (b) => { setBlocks(b); const items = blocksToItems(b); ed.change((q) => putItems(q, base, own, items), { label: '改重點', merge: `slides:${ed.slide.id}:${base}` }); };
  const keys = (e) => { if (e.isComposing) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } else if (e.key === 'Tab' && !list) { e.preventDefault(); e.stopPropagation(); if (cell) step(0, e.shiftKey ? -1 : 1); else next(e.shiftKey ? -1 : 1); } else e.stopPropagation(); };
  const gap = list ? el.paras.find((p, i) => i && !p.lv)?.gap ?? 0.62 : 0, face = stackOf(scene.F[el.font] || el.font), one = !own && !/^by$|:d$|^sub$/.test(path);
  return html`<div class=${cx('sl-ed', list && 'is-list', `m-${el.paras?.[0]?.mark || scene.T.bullet}`)} ref=${ref} onKeyDownCapture=${keys} style=${{ left: el.x * k + 'px', top: el.y * k + 'px', width: el.w * k + 'px', minHeight: el.h * k + 'px', fontFamily: face, fontSize: el.size * k + 'px', fontWeight: el.weight || 400, lineHeight: el.lh, '--lh': el.lh, '--gap': gap + 'em', '--mark': el.markColor || (el.color === scene.C.ink ? scene.C.mark : el.color), color: el.ghost && el.color === scene.C.sub ? scene.C.ink : el.color, textAlign: el.align, letterSpacing: el.track ? el.track + 'em' : 'normal', justifyContent: { middle: 'center', bottom: 'flex-end' }[el.valign] || 'flex-start', padding: el.pad ? el.pad * k + 'px' : 0, background: cell ? scene.bg : 'none', transform: el.rot ? `rotate(${el.rot}deg)` : 'none' }}>${list
    ? html`<${BlockEditor} blocks=${blocks} onChange=${saveList} toolbar="float" placeholder="寫重點" autoFocus tail=${0} label="重點" onLeave=${(d) => { next(d === 'up' ? -1 : 1); return true; }} />`
    : html`<${RichText} value=${getPath(ed.slide, path) || own?.t || ''} onChange=${(v) => ed.set(path, v)} autoFocus singleLine=${one} toolbar="float" label="文字" onEnter=${one ? () => { if (cell) step(1, 0); else next(1); return true; } : undefined} />`}</div>`;
}
const cellBox = (td, scene, k, paper) => { const a = td.getBoundingClientRect(), b = paper.getBoundingClientRect(), e = scene.els.find((x) => x.k === 'table'), z = b.width / scene.W; return { x: (a.left - b.left) / z, y: (a.top - b.top) / z, w: a.width / z, h: a.height / z, size: e.size, lh: 1.45, font: 'body', color: scene.C.ink, align: td.style.textAlign, valign: 'middle', pad: e.px * 0.7, weight: +td.style.fontWeight || 400 }; };
const itemsAt = (s, path, own) => (own ? own.items || [] : path === 'items' ? s.items : s.items.filter((x) => (x.c || 0) === +path.slice(6)));
/** 重點清單放回投影片；兩欄時只換自己那一欄 */
export function putItems(q, path, own, items) {
  if (own) return slim({ ...q, els: q.els.map((e) => (e.id === own.id ? { ...e, items } : e)) }); if (path === 'items') return slim({ ...q, items });
  const c = +path.slice(6), all = norm(q).items, mine = items.map((x) => ({ ...x, c })), rest = all.filter((x) => (x.c || 0) !== c); return slim({ ...q, items: c ? [...rest, ...mine] : [...mine, ...rest] });
}

// ── 圖 ──
const picMenu = (ed, p) => [
  { label: '換一張圖', icon: 'image', run: () => replacePicture(ed, p) }, { label: '調整裁切', icon: 'crop', run: () => cropPicture(ed, p) },
  { label: '圖說', icon: 'text-aa', run: async () => { const t = await prompt({ title: '圖說', value: p.cap || '', placeholder: '這張圖是什麼' }); if (t != null) ed.change((s) => setPath(s, 'cap:' + p.id, t.trim()), { label: '改圖說' }); } },
  ed.slide.lay === 'image' && { label: ed.slide.side === 'left' ? '圖放右邊' : '圖放左邊', icon: 'arrows-left-right', run: () => ed.change((s) => slim({ ...s, side: s.side === 'left' ? '' : 'left' }), { label: '換邊' }) }, '-',
  { label: '拿掉這張圖', icon: 'trash', danger: true, run: () => { ed.change((s) => slim({ ...s, pics: s.pics.filter((x) => x.id !== p.id) }), { label: '拿掉圖' }); toast('已拿掉', { undo: true }); } }
].filter(Boolean);
/** 圖比框大的時候，決定露出哪一塊 */
export const cropPicture = (ed, p) => sheet(({ close }) => html`<${Crop} p=${p} onDone=${(patch) => { ed.change((s) => slim({ ...s, pics: s.pics.map((x) => (x.id === p.id ? { ...x, ...patch } : x)) }), { label: '調整裁切' }); close(); }} />`, { title: '調整裁切', size: 's' });
function Crop({ p, onDone }) {
  const [v, set] = useState({ fit: p.fit || 'cover', fx: p.fx ?? 50, fy: p.fy ?? 50 });
  const move = (e) => { if (!(e.buttons & 1) && e.type !== 'pointerdown') return; const b = e.currentTarget.getBoundingClientRect(); set({ ...v, fx: Math.round(Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * 100), fy: Math.round(Math.max(0, Math.min(1, (e.clientY - b.top) / b.height)) * 100) }); };
  return html`<div class="sl-crop"><${Seg} block value=${v.fit} onChange=${(fit) => set({ ...v, fit })} options=${[{ v: 'cover', label: '填滿' }, { v: 'contain', label: '完整顯示' }]} />${v.fit === 'cover' && html`<p>點一下最重要的地方，裁切時會留著它。</p>`}<div class="sl-crop-i" onPointerDown=${(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove=${move}><img src=${urlNow(p.src)} alt="" draggable=${false} />${v.fit === 'cover' && html`<i style=${{ left: v.fx + '%', top: v.fy + '%' }} />`}</div><${Btn} kind="primary" block onClick=${() => onDone(v)}>完成</${Btn}></div>`;
}
