// 裝飾：一張紙放在中間，底下一排工具。點東西就選到它，拖就是移動；工具用到才打開。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { Page, Empty, Btn, IconBtn, Icon, cx, menu, toast, useSize, pickFiles } from '../../core/ui.mjs';
import { inField } from '../../core/ui/hooks.mjs';
import { store } from '../../core/store.mjs';
import { usePane, useBare, canBack } from '../../core/router.mjs';
import { PageView, ElThumb, W, H, typeName, modelOf } from './page.mjs';
import { usePage, useWriter, PenBar, addFiles, tall, bigPhoto } from './write.mjs';
import { settle, setEl, pagesOn, draftOf } from './data.mjs';
import { isDate } from '../../core/time.mjs';
import { elId } from './layouts/kit.mjs';
import { freeSpot, keepPhotos } from './photos.mjs';
import { autoText } from './model.mjs';
import { isLocked, under, inside, bounds, center, spin, moved, scaled, okScale, turned, stretched, snapAngle, snapMove, reorder, aligned, normR, landed } from './gear.mjs';
import { DrawLayer } from './penmode.mjs';
import { PhotoTray, TextTray, StickerTray, TapeTray, StampTray, PaperTray, PenTray, useKit } from './trays.mjs';
import { Props, askPlaceOf } from './props.mjs';
import { pickLayout } from './pick.mjs';
import { isShut } from './shut.mjs';

let clip = [];                                                                          // 拷貝的東西，可以貼到別頁
const TOOLS = [['photo', 'image-plus', '照片'], ['text', 'type', '文字'], ['sticker', 'sticker', '貼紙'], ['tape', 'tape', '膠帶'], ['pen', 'pen-tool', '筆'], ['stamp', 'stamp', '印章'], ['paper', 'file', '紙'], ['layout', 'layout-template', '版型']];
const TITLE = { ...Object.fromEntries(TOOLS.map((t) => [t[0], t[2]])), layers: '圖層', props: '樣子' };
const Roll = () => html`<svg class="cz-ic" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="10" r="7.500" /><circle cx="11" cy="10" r="2.800" /><path d="M11 17.500h10.500l-1.500-2.500 1.500-2.500h-3.400" /></svg>`;
const Tool = ({ n, label, on, danger, onClick, disabled }) => html`<button type="button" class=${cx('jn-tool', on && 'is-on', danger && 'is-bad')} aria-pressed=${on} disabled=${disabled} onClick=${onClick}>${n === 'tape' ? html`<${Roll} />` : html`<${Icon} n=${n} size=${22} />`}<span>${label}</span></button>`;
/** 選到的東西外面那一圈：右下角縮放、上面旋轉、右邊和下面拉寬拉高 */
const SIDES = { text: 'es', photo: 'es', tape: 'es', cal: 'es', table: 'es', track: 'es', shape: 'es' };
function Frame({ list, s, k, busy, quiet, grab }) {
  if (!list.length) return null; const one = list.length === 1 && list[0], b = one || bounds(list), lock = list.every(isLocked), side = one && !lock ? (one.k === 'hline' ? 'e' : one.k === 'vline' ? 's' : SIDES[one.t] || '') : '', low = b.y * s < 40, hd = (t, more) => html`<i key=${t} class=${'jn-hd is-' + t} style=${{ '--z': 1 / k }} onPointerDown=${(e) => grab(e, t)}>${more}</i>`;
  return html`<div class=${cx('jn-frame', lock && 'is-locked', low && 'is-low')} style=${{ left: b.x * s + 'px', top: b.y * s + 'px', width: b.w * s + 'px', height: b.h * s + 'px', transform: one?.r ? `rotate(${one.r}deg)` : undefined }}>${!lock && !busy && !quiet && html`${one?.k !== 'hline' && one?.k !== 'vline' && hd('se')}${hd('rot', html`<${Icon} n="rotate-cw" size=${13} />`)}${side.includes('e') && hd('e')}${side.includes('s') && hd('s')}`}</div>`;
}
function Layers({ page, sel, setSel, api }) {
  const [all, setAll] = useState(false), list = page.elements.slice().reverse(), mine = list.filter((e) => !e.d), printed = list.filter((e) => e.d), flip = (e, k, v, label) => api.save((p) => ({ elements: setEl(p, e.id, { [k]: v }) }), { label });
  const row = (e) => html`<div key=${e.id} class=${cx('jn-layer', sel.includes(e.id) && 'is-on')}><button type="button" onClick=${() => setSel([e.id])}><${ElThumb} el=${{ ...e, r: 0, hide: 0 }} page=${page} w=${44} h=${40} /><span>${typeName(e)}</span></button><${IconBtn} n=${e.hide ? 'eye-off' : 'eye'} label=${e.hide ? '顯示' : '藏起來'} on=${e.hide} onClick=${() => flip(e, 'hide', e.hide ? undefined : 1, e.hide ? '顯示' : '藏起來')} /><${IconBtn} n=${isLocked(e) ? 'lock-keyhole' : 'lock-open'} label=${isLocked(e) ? '解鎖' : '鎖住'} on=${isLocked(e)} onClick=${() => flip(e, 'lock', isLocked(e) ? 0 : 1, isLocked(e) ? '解鎖' : '鎖住')} /></div>`;
  return html`<div class="jn-tray"><div class="jn-layers">${mine.map(row)}${!mine.length && html`<p class="jn-say">還沒有放東西。</p>`}</div>${printed.length > 0 && html`<${Btn} size="s" kind="plain" iconEnd=${all ? 'caret-up' : 'caret-down'} onClick=${() => setAll(!all)}>印在紙上的 ${printed.length} 個</${Btn}>${all && html`<div class="jn-layers">${printed.map(row)}</div>`}`}</div>`;
}

/** id 可以是一頁，也可以是日期：那天還沒有頁的話，先給一張還沒存的紙，動了才存 */
export default function Edit({ id }) {
  const day = isDate(id), p = day ? pagesOn(id)[0] || draftOf(id) : store.get(id), shut = p && isShut(store.get(p.bookId));
  if (!p || p.deletedAt || shut) return html`<${Page} title="手帳" back><${Empty} icon=${shut ? 'lock-keyhole' : 'notebook'} title=${shut ? '這一本鎖著' : '這一頁不在了'} text=${shut ? '先到書架把它打開。' : '可能刪掉了，垃圾桶裡還找得到。'} /></${Page}>`;
  return html`<${Board} page=${p} />`;
}

function Board({ page }) {
  const pane = usePane(), narrow = pane.size === 'narrow', api = usePage(page), pen = useWriter(api), stage = useRef(), board = useRef(), size = useSize(stage);
  const [sel, setSel] = useState([]), [tool, setTool] = useState(null), [many, setMany] = useState(false), [over, setOver] = useState(null), [guide, setGuide] = useState(null), [view, setView] = useState({ k: 1, x: 0, y: 0 }), [tab, setTab] = useState('frame'), [kit, setKit] = useKit(page), mine = useRef(null), g = useRef(null), pts = useRef(new Map()), raf = useRef(0);
  useBare(); const w = Math.max(150, Math.floor(Math.min(size.w - (narrow ? 36 : 96), ((size.h - (narrow ? 36 : 84)) * W) / H, 760))), s = w / W;
  const els = over ? pen.page.elements.map((e) => (over[e.id] ? { ...e, ...over[e.id] } : e)) : pen.page.elements, picked = els.filter((e) => sel.includes(e.id)), one = picked.length === 1 ? picked[0] : null, lock = picked.length > 0 && picked.every(isLocked), busy = !!over;
  // 復原以後東西可能不在了
  useEffect(() => { if (sel.length && picked.length !== sel.length) setSel(picked.map((e) => e.id)); if (!picked.length && tool === 'props') setTool(null); });
  const open = (t) => { pen.end(); if (t === 'layout') { setTool(null); setSel([]); return void pickLayout(api); } if (t === 'pen') { mine.current = one?.t === 'ink' && !one.r ? one.id : null; setSel([]); } setTool(tool === t ? null : t); };
  const put = (map, label, merge) => api.save((p) => ({ elements: p.elements.map((e) => (map[e.id] ? { ...e, ...map[e.id] } : e)) }), { label, merge });
  /** 改一個東西的樣子。字的大小、寬度變了，自己加的文字框要重新包住字 */
  const change = (patch, label, merge) => one && api.save((p) => ({ elements: p.elements.map((e) => { if (e.id !== one.id) return e; const n = { ...e, ...patch }; return e.t === 'text' && ['font', 'size', 'lh', 'ls', 'mark', 'bg', 'w', 'vert', 'bold'].some((k) => k in patch) ? settle(n, tall(n)) : n; }) }), { label, merge: merge && `jn${merge}${one.id}` });
  const add = (o, { write } = {}) => { const at = freeSpot(api.peek(), o.w, o.h), el = { id: elId(), ...at, ...o, ...(o.id && { id: elId() }) }; api.save((p) => ({ elements: [...p.elements, el] }), { label: `加${typeName(el).slice(0, 6)}` }); setSel([el.id]); if (write) { setTool(null); setTimeout(() => pen.start(el.id), 60); } };
  const drop = () => { const ids = new Set(sel); setSel([]); api.save((p) => ({ elements: p.elements.filter((e) => !ids.has(e.id)) }), { label: '拿掉' }); };
  const twin = () => { const map = new Map(), list = []; for (const e of api.peek().elements) if (sel.includes(e.id)) { const n = { ...e, id: elId(), x: e.x + 14, y: e.y + 14, lock: undefined, d: undefined, role: undefined }; map.set(e.id, n.id); list.push(n); } api.save((p) => ({ elements: [...p.elements, ...list] }), { label: '複製' }); setSel(list.map((e) => e.id)); };
  const copy = () => { clip = api.peek().elements.filter((e) => sel.includes(e.id)); toast('拷貝了，到別頁也能貼上'); }, paste = () => { if (!clip.length) return; const list = clip.map((e) => ({ ...e, id: elId(), x: e.x + 12, y: e.y + 12, d: undefined, role: undefined, lock: undefined })); api.save((p) => ({ elements: [...p.elements, ...list] }), { label: '貼上' }); setSel(list.map((e) => e.id)); };
  const order = (to) => api.save((p) => ({ elements: reorder(p.elements, sel, to) }), { label: '換順序' }), setLock = (v) => put(Object.fromEntries(sel.map((i) => [i, { lock: v }])), v ? '鎖住' : '解鎖');
  // ---------- 復原：只退這一頁的，不會動到別的功能剛做的事 ----------
  const top = store.history()[0], canUndo = !!top?.ids.includes(page.id), undo = () => { pen.end(); if (canUndo) store.undo(); }, redo = () => store.canRedo() && store.redo();
  const write = (e, at) => { if (!e) return; if (e.t === 'text') { if (e.auto && !e.text) put({ [e.id]: { text: autoText(e.auto, page) } }, '改字'); return setTimeout(() => pen.start(e.id), 20); } if (e.t === 'photo') return e.blob ? bigPhoto(e) : swap(e); if (!['cal', 'table', 'track'].includes(e.t) || !at) return; const [cx, cy] = center(e), [x, y] = spin(at.x - cx, at.y - cy, -(e.r || 0)), c = modelOf(e, page).cells.find((v) => x + e.w / 2 >= v.x && x + e.w / 2 <= v.x + v.w && y + e.h / 2 >= v.y && y + e.h / 2 <= v.y + v.h); if (c) pen.cell(e, c.k, stage.current); };
  const swap = async (e) => { const [f] = await pickFiles({ accept: 'image/*' }); if (!f) return; const r = await keepPhotos([f]); if (r.bad[0]) return toast(r.bad[0], { tone: 'bad' }); const { taken, ...x } = r.ok[0]; put({ [e.id]: { ...x, fit: undefined } }, '換照片'); };

  // ---------- 手勢 ----------
  const at = (e) => { const r = board.current.getBoundingClientRect(), k = W / r.width; return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k }; };
  const show = (next, line) => { g.current.next = next; cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(() => { setOver(next); setGuide(line || null); }); };
  const live = (ids) => api.peek().elements.filter((e) => ids.includes(e.id));
  const down = (e) => {
    if (e.button > 0 || e.target.closest('.jn-pen.is-on,.jn-hd')) return; if (pen.at) { pen.end(); return; } pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); stage.current.setPointerCapture?.(e.pointerId);
    if (pts.current.size === 2) { const [a, b] = [...pts.current.values()], list = live(sel).filter((x) => !isLocked(x)); setOver(null); g.current = { type: list.length && tool !== 'pen' ? 'pinch' : 'zoom', a, b, list, o: list.length && center(list.length === 1 ? list[0] : bounds(list)), v: view }; return; } if (pts.current.size > 2) return;
    const p = at(e), page_ = api.peek(), ids = under(page_.elements, p.x, p.y, 4 / s), was = sel.length > 0 && live(sel).some((x) => inside(x, p.x, p.y, 6 / s)), to = was ? sel : ids[0] ? (many || e.shiftKey ? [...new Set([...sel, ids[0]])] : [ids[0]]) : [];
    if (!was && !((many || e.shiftKey) && !ids[0])) setSel(to); g.current = { type: 'move', p, sx: e.clientX, sy: e.clientY, ids, was, to, list: live(to).filter((x) => !isLocked(x)) };
  };
  const grab = (e, type) => { e.stopPropagation(); e.preventDefault(); stage.current.setPointerCapture?.(e.pointerId); const list = live(sel).filter((x) => !isLocked(x)); if (!list.length) return; const p = at(e), a = list[0], solo = list.length === 1, b = solo ? a : bounds(list), o = center(b), [hx, hy] = spin(b.w / 2, b.h / 2, solo ? a.r || 0 : 0); pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); g.current = { type, p, list, o, solo, fix: [o[0] - hx, o[1] - hy], len: 2 * Math.hypot(hx, hy), dir: [hx / Math.hypot(hx, hy), hy / Math.hypot(hx, hy)], turn: Math.atan2(p.y - o[1], p.x - o[0]) }; };
  const move = (e) => {
    const q = g.current; if (!q || !pts.current.has(e.pointerId)) return; pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); const p = at(e), map = (fn) => Object.fromEntries(q.list.map((x) => [x.id, fn(x)]));
    if (q.type === 'pinch' || q.type === 'zoom') {
      if (pts.current.size < 2) return; const [a, b] = [...pts.current.values()], d = Math.hypot(b.x - a.x, b.y - a.y) / Math.max(20, Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y)), mx = (a.x + b.x - q.a.x - q.b.x) / 2, my = (a.y + b.y - q.a.y - q.b.y) / 2;
      if (q.type === 'zoom') return setView({ k: Math.max(1, Math.min(4, q.v.k * d)), x: q.v.x + mx, y: q.v.y + my });
      const deg = ((Math.atan2(b.y - a.y, b.x - a.x) - Math.atan2(q.b.y - q.a.y, q.b.x - q.a.x)) * 180) / Math.PI, k = okScale(q.list, d), z = s * view.k; q.moved = true; q.label = '縮放'; return show(map((x) => { const n = { ...x, ...scaled(x, k, q.o) }, t = q.list.length === 1 ? snapAngle((x.r || 0) + deg) - (x.r || 0) : deg, m = { ...n, ...turned(n, t, q.o) }; return { ...m, ...moved(m, mx / z, my / z) }; }));
    }
    if (q.type === 'move') {
      if (!q.moved && Math.hypot(e.clientX - q.sx, e.clientY - q.sy) < 5) return; if (!q.list.length) return; q.moved = true; q.label = '移動'; let dx = p.x - q.p.x, dy = p.y - q.p.y;
      if (tool === 'props' && tab === 'crop' && q.list.length === 1 && q.list[0].t === 'photo') { const x = q.list[0], z = Math.max(1.02, x.fit?.z || 1), c = (v) => Math.max(-1, Math.min(1, v)); q.label = '裁切照片'; return show({ [x.id]: { fit: { z, x: c((x.fit?.x || 0) + (dx * 2) / (x.w * z)), y: c((x.fit?.y || 0) + (dy * 2) / (x.h * z)) } } }); }
      let line = null; if (!e.altKey) { const b = bounds(q.list), snap = snapMove({ ...b, x: b.x + dx, y: b.y + dy }, api.peek().elements.filter((x) => !q.to.includes(x.id) && !x.hide && x.w < 380 && x.t !== 'shape').map((x) => bounds([x])), 5 / (s * view.k)); dx += snap.dx; dy += snap.dy; line = snap; } return show(map((x) => moved(x, dx, dy)), line);
    }
    q.moved = true; if (q.type === 'se') { q.label = '縮放'; const k = okScale(q.list, ((p.x - q.fix[0]) * q.dir[0] + (p.y - q.fix[1]) * q.dir[1]) / q.len); return show(map((x) => scaled(x, k, q.fix))); }
    if (q.type === 'rot') { q.label = '旋轉'; const deg = ((Math.atan2(p.y - q.o[1], p.x - q.o[0]) - q.turn) * 180) / Math.PI; return show(map((x) => turned(x, q.solo ? snapAngle((x.r || 0) + deg) - (x.r || 0) : deg, q.o))); }
    const x = q.list[0], [dx, dy] = spin(p.x - q.p.x, p.y - q.p.y, -(x.r || 0)); q.label = '改大小'; show({ [x.id]: ((n) => (n.t === 'text' && q.type === 'e' && !n.role && !n.d && !n.vert ? { ...n, h: settle(n, tall(n)).h } : n))({ ...x, ...stretched(x, q.type === 'e' ? dx : 0, q.type === 's' ? dy : 0) }) });
  };
  const up = (e) => {
    pts.current.delete(e.pointerId); const q = g.current; if (!q) return; if (pts.current.size && (q.type === 'pinch' || q.type === 'zoom')) return; g.current = null; cancelAnimationFrame(raf.current); setOver(null); setGuide(null);
    if (q.moved && q.next && e.type !== 'pointercancel') return void put(['move', 'pinch', 'rot'].includes(q.type) && q.label !== '裁切照片' ? landed(q.list, q.next) : q.next, q.label); if (q.type !== 'move' || e.type === 'pointercancel') return;
    if (!q.to.length) { if (tool && tool !== 'pen') setTool(null); return; } if (!q.was || q.to.length > 1) return; const x = live(q.to)[0], under_ = q.ids[(q.ids.indexOf(x.id) + 1) % q.ids.length];                      // 已經選到的再點一次：字就開始寫，不然換選下面那一個
    if (['text', 'cal', 'table', 'track'].includes(x.t) && !isLocked(x)) write(x, q.p); else if (under_ && under_ !== x.id) setSel([under_]);
  };
  // ---------- 鍵盤 ----------
  const keys = useRef(); keys.current = (e) => {
    if (inField(e.target) || e.isComposing || document.querySelector('.cz-ovl, .cz-sheet')) return; const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), step = e.shiftKey ? 10 : 1, go = { arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] }[k]; let did = true;
    if (mod && k === 'z') (e.shiftKey ? redo : undo)(); else if (mod && k === 'y') redo(); else if (mod && k === 'd' && sel.length) twin(); else if (mod && k === 'c' && sel.length) copy(); else if (mod && k === 'a') setSel(page.elements.filter((x) => !isLocked(x) && !x.hide).map((x) => x.id)); else if (mod) did = false;
    else if ((k === 'delete' || k === 'backspace') && sel.length && !lock) drop(); else if (k === 'escape') { if (sel.length) setSel([]); else if (tool) setTool(null); else did = false; } else if (go && sel.length && !lock) put(landed(picked, Object.fromEntries(picked.map((x) => [x.id, moved(x, ...go)]))), '移動', 'jnkey'); else if (k === ']' && sel.length) order(e.shiftKey ? 'top' : 'up'); else if (k === '[' && sel.length) order(e.shiftKey ? 'bottom' : 'down'); else if (k === 'enter' && one) write(one); else did = false;
    if (did) { e.preventDefault(); e.stopPropagation(); }
  };
  useEffect(() => { const h = (e) => keys.current(e), v = (e) => { if (inField(e.target)) return; const f = [...(e.clipboardData?.files || [])].filter((x) => x.type.startsWith('image/')); if (f.length) addFiles(f, api); else if (clip.length) paste(); }; document.addEventListener('keydown', h, true); document.addEventListener('paste', v); return () => { document.removeEventListener('keydown', h, true); document.removeEventListener('paste', v); }; }, []);
  const leave = () => { pen.end(); const p = api.peek(); if (canBack()) pane.back(); else pane.go('#/journal/' + (p.id || p.date), { replace: true }); };
  const moreOf = (e) => menu(e.currentTarget, [{ icon: 'bring-to-front', label: '移到最上面', run: () => order('top') }, { icon: 'arrow-up', label: '往上一層', run: () => order('up') }, { icon: 'arrow-down', label: '往下一層', run: () => order('down') }, { icon: 'send-to-back', label: '移到最下面', run: () => order('bottom') }, { icon: 'align-center-vertical', label: '對齊', sub: [['left', '靠左'], ['center', '左右置中'], ['right', '靠右'], ['top', '靠上'], ['middle', '上下置中'], ['bottom', '靠下']].map(([v, l]) => ({ label: l, run: () => put(aligned(picked, v), '對齊') })) }, { icon: 'flip-horizontal-2', label: '左右翻面', run: () => put(Object.fromEntries(picked.map((x) => [x.id, { flip: x.flip ? undefined : 1 }])), '翻面') }, one && { icon: 'move', label: '位置與大小', run: () => askPlaceOf(() => (page.id ? store.get(page.id) : api.peek())?.elements.find((x) => x.id === one.id), (patch, label, merge) => put({ [one.id]: patch }, label, 'jnpos' + merge)) }, one?.r && { icon: 'rotate-ccw', label: '轉正', run: () => put({ [one.id]: { r: normR(0) } }, '轉正') }, { icon: 'copy', label: '拷貝到別頁', run: copy }, { icon: 'lock-keyhole', label: '鎖住', run: () => { setLock(1); setSel([]); } }, { icon: 'eye-off', label: '藏起來', run: () => put(Object.fromEntries(sel.map((i) => [i, { hide: 1 }])), '藏起來') }]);
  const more = (e) => menu(e.currentTarget, [{ icon: 'mouse-pointer-2', label: many ? '一次選一個' : '一次選好幾個', checked: many, run: () => setMany(!many) }, clip.length > 0 && { icon: 'clipboard-paste', label: '貼上', run: paste }, { icon: 'layout-template', label: '存成我的版型', run: async () => (await import('./share.mjs')).askTemplate(api.peek()) }, { icon: 'image-down', label: '存成圖片', run: async () => (await import('./share.mjs')).savePicture(api.peek()) }, view.k > 1 && { icon: 'maximize', label: '回到整張紙', run: () => setView({ k: 1, x: 0, y: 0 }) }]);
  const pad = () => import('./handpad.mjs').then((m) => m.askInk(api, setSel, () => setTool(null)));
  const hasProps = one && !lock && (one.t !== 'sticker' || true), bar = pen.at ? html`<${PenBar} pen=${pen} page=${pen.page} />` : picked.length ? html`<div class="jn-tools is-sel" role="toolbar" aria-label="選到的東西">${lock ? html`<${Tool} n="lock-open" label="解鎖" onClick=${() => setLock(0)} />` : html`${one && ['text', 'photo'].includes(one.t) && html`<${Tool} n=${one.t === 'text' ? 'pencil-line' : 'image-plus'} label=${one.t === 'text' ? '寫字' : one.blob ? '換照片' : '放照片'} onClick=${() => (one.t === 'text' ? write(one) : swap(one))} />`}${hasProps && html`<${Tool} n="sliders-horizontal" label="樣子" on=${tool === 'props'} onClick=${() => setTool(tool === 'props' ? null : 'props')} />`}${!one && html`<${Tool} n="image" label="拼貼" disabled=${picked.filter((x) => x.t === 'photo' && x.blob).length < 2} onClick=${() => setTool('photo')} />`}<${Tool} n="copy" label="複製" onClick=${twin} /><${Tool} n="trash" label="拿掉" onClick=${drop} />`}<${Tool} n="dots-three" label="更多" onClick=${moreOf} /><${Tool} n="check" label="好了" onClick=${() => { setSel([]); if (tool === 'props') setTool(null); }} /></div>`
    : html`<div class="jn-tools" role="toolbar" aria-label="放東西">${TOOLS.map(([v, n, l]) => html`<${Tool} key=${v} n=${n} label=${l} on=${tool === v} onClick=${() => open(v)} />`)}</div>`;
  const tray = { photo: () => html`<${PhotoTray} page=${page} api=${api} sel=${sel} />`, text: () => html`<${TextTray} page=${page} add=${add} />`, sticker: () => html`<${StickerTray} page=${page} add=${add} />`, tape: () => html`<${TapeTray} page=${page} add=${add} />`, stamp: () => html`<${StampTray} page=${page} add=${add} />`, paper: () => html`<${PaperTray} page=${page} api=${api} />`, pen: () => html`<${PenTray} page=${page} kit=${kit} setKit=${setKit} onPad=${pad} />`, layers: () => html`<${Layers} page=${page} sel=${sel} setSel=${setSel} api=${api} />`, props: () => one && html`<${Props} key=${one.id} el=${one} page=${page} put=${change} tab=${tab} setTab=${setTab} />` }[tool];
  return html`<div class=${cx('jn-ed', tool && 'has-tray', tool === 'pen' && 'is-pen', pen.at && 'is-writing')}>
    <header class="jn-ed-top"><${IconBtn} n="undo-2" label="復原" disabled=${!canUndo} onClick=${undo} /><${IconBtn} n="redo-2" label="重做" disabled=${!store.canRedo()} onClick=${redo} /><span class="sp"></span><${IconBtn} n="layers" label="圖層" on=${tool === 'layers'} onClick=${() => setTool(tool === 'layers' ? null : 'layers')} /><${IconBtn} n="dots-three" label="更多" onClick=${more} /><${Btn} kind="primary" onClick=${leave}>完成</${Btn}></header>
    <div class="jn-stage" ref=${stage} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}>${size.w > 0 && html`<div class="jn-board" ref=${board} style=${{ width: w + 'px', height: (w * H) / W + 'px', transform: view.k > 1 ? `translate(${view.x}px,${view.y}px) scale(${view.k})` : undefined }}><${PageView} page=${{ ...pen.page, elements: els }} w=${w} mode="edit" writing=${pen.at}>${pen.field}${tool === 'pen' && html`<${DrawLayer} api=${api} kit=${kit} mine=${mine} />`}</${PageView}>
      <div class="jn-over">${guide?.gx != null && html`<i class="jn-guide is-x" style=${{ left: guide.gx * s + 'px' }}></i>`}${guide?.gy != null && html`<i class="jn-guide is-y" style=${{ top: guide.gy * s + 'px' }}></i>`}<${Frame} list=${picked} s=${s} k=${view.k} busy=${busy} quiet=${!!pen.at} grab=${grab} /></div></div>`}</div>
    ${tray && !pen.at && html`<section class=${cx('jn-drawer', 'is-' + tool)} aria-label=${TITLE[tool]}><header><h2>${tool === 'props' && one ? typeName(one) : TITLE[tool]}</h2><${IconBtn} n="x" label="收起來" onClick=${() => setTool(null)} /></header><div class="jn-drawer-b">${tray()}</div></section>`}
    <footer class="jn-ed-bar">${bar}</footer></div>`;
}
