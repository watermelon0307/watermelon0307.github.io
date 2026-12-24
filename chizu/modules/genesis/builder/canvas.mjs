// 中間的畫布：真的在跑的畫面，點哪裡選哪裡，拖到哪裡就放到哪裡。選取框畫在畫面上面一層，不會影響排版。
import { html, useEffect, useLayoutEffect, useMemo, useRef, useState } from '../../../core/lib.mjs';
import { Icon, IconBtn, Seg, cx, menu, useSize, useLatest, dragPress, dragScroll } from '../../../core/ui.mjs';
import { AppRunner, compOf, findNode } from '../../../genesis/index.mjs';
import { labelOf, fakeOrOwn } from './state.mjs';

export const DEVICES = { phone: [390, 720, '手機', 'smartphone'], tablet: [820, 1000, '平板', 'tablet'], desktop: [1200, 760, '桌面', 'monitor'] };
export const SIZE_OF = { phone: 'narrow', tablet: 'mid', desktop: 'wide' };
export const DevicePick = ({ ed, small }) => html`<${Seg} size="s" value=${ed.device.value} label="用什麼尺寸看" options=${Object.entries(DEVICES).map(([v, [, , label, icon]]) => ({ v, icon, ...(small ? { title: label } : { label }) }))} onChange=${(v) => { ed.device.value = v; }} />`;
const rel = (r, b) => ({ x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height }), FRACS = [['1/4', 1 / 4], ['1/3', 1 / 3], ['1/2', 1 / 2], ['2/3', 2 / 3], ['3/4', 3 / 4], ['full', 1]];

const HINT = { phone: '從下面的「加元件」放一個進來', wide: '從左邊拖一個元件進來', mid: '按上面的「元件」，挑一個放進來' };
export function Canvas({ ed, phone, wide, bottom = 0 }) {
  const app = ed.app, spec = ed.spec, screen = ed.screen.value, dev = phone ? 'phone' : ed.device.value, view = useRef(), fit = useRef(), frame = useRef(), dim = useSize(view), [h, setH] = useState(0), [W0, H] = DEVICES[dev], W = phone ? dim?.w || 390 : W0, s = phone ? 1 : Math.min(1, Math.max(0.3, ((dim?.w || W + 48) - 48) / W)), dialog = spec.dialogs.some((d) => d.id === screen), min = phone ? Math.max(320, (dim?.h || 600) - bottom) : H, tall = phone ? min : Math.max(420, Math.min(H, ((dim?.h || H) - 48) / s));
  useLayoutEffect(() => { const el = frame.current, ro = new ResizeObserver(() => setH(el.offsetHeight)); ro.observe(el); return () => ro.disconnect(); }, []);
  useEffect(() => { ed.dropAt = (x, y, ids = []) => dropAt(ed, view.current, frame.current, x, y, ids); return () => { ed.dropAt = null; }; }, [ed]);
  useEffect(() => dragPress(frame.current, { delay: 320, skip: '.gn-ni,.gn-tabs button,.is-live *',
    begin: (_, t) => { const g = t.el.closest('[data-gid]'); if (!g) return false; const id = g.dataset.gid, l = ed.sel.peek(), ids = l.includes(id) ? l : l.find((x) => g.closest(`[data-gid="${x}"]`)) ? [l.find((x) => g.closest(`[data-gid="${x}"]`))] : [id]; ed.fromCanvas = ids[0]; ed.select(ids); startDrag(ed, { ids, label: ids.length > 1 ? `${ids.length} 個元件` : labelOf(findNode(ed.peek(), ids[0])?.node) }, t.x, t.y); return true; },
    move: (e) => moveDrag(ed, e.clientX, e.clientY), end: (_, _s, stop) => endDrag(ed, stop) }), [ed]);
  // 選到看不見的東西（從圖層、錯誤清單點過來）就捲過去
  const sel = ed.sel.value; useEffect(() => { if (!sel[0] || ed.fromCanvas === sel[0]) return; const el = frame.current.querySelector(`[data-gid="${sel[0]}"]`), v = view.current; if (!el) return; const a = el.getBoundingClientRect(), b = v.getBoundingClientRect(); if (a.top < b.top + 40 || a.bottom > b.bottom - 40 - bottom) v.scrollBy({ top: a.top - b.top - Math.max(48, (b.height - bottom - a.height) / 2), behavior: 'smooth' }); }, [sel[0], screen]);
  // 試一下：同一個框換成真的在跑的，資料是試用的；從現在編輯的這一頁開始
  const trying = ed.trying.value, live = useRef(null), rows = useMemo(() => (trying ? fakeOrOwn(ed.peek()) : null), [trying]);
  useEffect(() => { if (!trying || !live.current) return; ed.trial.value = live.current; ed.showTrial(ed.screen.peek()); }, [trying]);
  const click = (e) => {
    const t = e.target; if (t.closest('.gn-ni, .gn-tabs button')) return; if (!t.closest('[data-tab]')) { e.preventDefault(); e.stopPropagation(); } const id = t.closest('[data-gid]')?.dataset.gid, now = ed.sel.peek(); ed.fromCanvas = id;
    if (!id) return ed.select([]); if (e.shiftKey || e.metaKey || e.ctrlKey) return ed.select(now.includes(id) ? now.filter((x) => x !== id) : [...now, id]); ed.select([id]);
  }, twice = (e) => { const id = e.target.closest('[data-gid]')?.dataset.gid; if (id) ed.focus.value = { id, at: Date.now() }; };
  return html`<div class=${cx('gb-view', phone && 'is-phone')} ref=${view} style=${{ '--gb-bottom': bottom + 'px' }} onClick=${(e) => { if (e.target === e.currentTarget) ed.select([]); }}><div class="gb-fit" ref=${fit} style=${{ width: W * s + 'px', height: (trying ? tall : h || min) * s + 'px' }}>
    <div class=${cx('gb-dev', 'd-' + dev, trying ? 'is-live' : dialog && 'is-dialog', phone && 'is-full')} ref=${frame} style=${{ width: W + 'px', height: trying ? tall + 'px' : undefined, '--dev-h': (trying ? tall : min) + 'px', transform: s === 1 ? undefined : `scale(${s})` }} onClickCapture=${trying ? undefined : click} onDblClick=${trying ? undefined : twice} onPointerOver=${(e) => { if (e.pointerType === 'mouse' && !trying) ed.hover.value = e.target.closest('[data-gid]')?.dataset.gid || null; }} onPointerLeave=${() => { ed.hover.value = null; }}>
      ${trying ? html`<${AppRunner} key="try" app=${app} memory rows=${rows} size=${SIZE_OF[dev]} mode=${ed.night.value} apiRef=${live} />` : html`<${AppRunner} key="edit" app=${app} design screen=${screen} size=${SIZE_OF[dev]} mode=${ed.night.value} apiRef=${ed.rt} hint=${HINT[phone ? 'phone' : wide ? 'wide' : 'mid']} onNavigate=${(id) => id && ed.open(id)} />`}
    </div>${!trying && html`<${Overlay} ed=${ed} frame=${frame} fit=${fit} phone=${phone} spec=${spec} />`}</div></div>`;
}

// ---------- 選取框 ----------
function Overlay({ ed, frame, fit, phone, spec }) {
  const sel = ed.sel.value, hover = ed.hover.value, drag = ed.drag.value, [boxes, set] = useState([]), [guide, setGuide] = useState(null);
  const measure = useLatest(() => { if (!frame.current || !fit.current) return; const base = fit.current.getBoundingClientRect(), out = [], put = (id, kind) => frame.current.querySelectorAll(`[data-gid="${id}"]`).forEach((el, i) => { const r = el.getBoundingClientRect(); if (r.width) out.push({ id, kind, first: i === 0, ...rel(r, base) }); }); if (hover && !sel.includes(hover)) put(hover, 'hover'); sel.forEach((id) => put(id, 'sel')); set((old) => (JSON.stringify(old) === JSON.stringify(out) ? old : out)); });
  useLayoutEffect(() => { measure.current(); });
  useEffect(() => { let raf = 0; const again = () => { raf ||= requestAnimationFrame(() => { raf = 0; measure.current(); }); }, f = frame.current, mo = new MutationObserver(again), ro = new ResizeObserver(again); mo.observe(f, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'src', 'hidden'] }); ro.observe(f); ro.observe(fit.current); f.addEventListener('load', again, true); f.addEventListener('scroll', again, true); f.addEventListener('transitionend', again, true); return () => { cancelAnimationFrame(raf); mo.disconnect(); ro.disconnect(); f.removeEventListener('load', again, true); f.removeEventListener('scroll', again, true); f.removeEventListener('transitionend', again, true); }; }, []);
  const one = sel.length === 1 && !drag ? boxes.find((b) => b.kind === 'sel' && b.first) : null, hit = one && findNode(spec, one.id), base = drag?.at && fit.current?.getBoundingClientRect(), at = drag?.at;
  return html`<div class="gb-over" aria-hidden=${phone ? 'true' : undefined}>${!drag && boxes.map((b, i) => html`<i key=${i} class=${cx('gb-box', 'k-' + b.kind, !b.first && 'is-same')} style=${pos(b)} />`)}
    ${one && hit && !phone && html`<${Bar} ed=${ed} hit=${hit} b=${one} wide=${fit.current?.offsetWidth || 390} /><${Grip} ed=${ed} hit=${hit} b=${one} frame=${frame} fit=${fit} onGuide=${setGuide} />`}
    ${guide && html`<div class="gb-guides">${guide.lines.map(([k, x]) => html`<i key=${k} class=${k === guide.on ? 'is-on' : ''} style=${{ left: x + 'px', top: guide.y + 'px', height: guide.h + 'px' }} />`)}<b style=${{ left: guide.at + 'px', top: guide.y + 'px' }}>${guide.on === 'full' ? '整排' : guide.on}</b></div>`}
    ${at?.host && html`<i class="gb-host" style=${pos(rel(at.host, base))} />`}${at?.box && html`<i class="gb-into" style=${pos(rel(at.box, base))} />`}${at?.line && html`<i class=${cx('gb-line', at.line.width ? 'is-h' : 'is-v')} style=${pos(rel(at.line, base))} />`}</div>`;
}
const pos = (b) => ({ transform: `translate(${b.x}px, ${b.y}px)`, width: b.w + 'px', height: b.h + 'px' });
/** 選到的元件旁邊那一排小工具；手機放在下面那條，不蓋住畫面 */
export function NodeTools({ ed, hit, size = 's' }) {
  const more = (e) => menu(e.currentTarget, [{ label: '包進容器', icon: 'square-dashed', run: () => ed.wrap('stack') }, { label: '包進卡片', icon: 'square', run: () => ed.wrap('card') }, { label: '左右並排', icon: 'columns-2', run: () => ed.wrap('row') }, hit.node.children?.length && { label: '拆開容器', icon: 'ungroup', run: () => ed.unwrap() }, '-', { label: '複製', icon: 'copy', run: () => ed.copy() }, { label: '剪下', icon: 'scissors', run: () => ed.copy(true) }, ed.clip && { label: '貼在後面', icon: 'clipboard', run: () => ed.paste() }].filter(Boolean), { title: labelOf(hit.node) });
  return html`${hit.parent && html`<${IconBtn} n="corner-left-up" size=${size} label=${`選外層：${labelOf(hit.parent)}`} onClick=${() => ed.select([hit.parent.id])} />`}<${IconBtn} n="arrow-up" size=${size} label="往前移" disabled=${hit.index === 0} onClick=${() => ed.nudge(-1)} /><${IconBtn} n="arrow-down" size=${size} label="往後移" disabled=${hit.index === (hit.parent || hit.screen).children.length - 1} onClick=${() => ed.nudge(1)} /><${IconBtn} n="copy-plus" size=${size} label="再放一個" onClick=${() => ed.duplicate()} /><${IconBtn} n="trash-2" size=${size} label="刪除" onClick=${() => ed.remove()} /><${IconBtn} n="ellipsis" size=${size} label="更多" onClick=${more} />`;
}
const Bar = ({ ed, hit, b, wide }) => html`<div class="gb-bar" style=${{ transform: `translate(max(0px, min(${b.x}px, calc(${wide}px - 100%))), ${b.y - 42}px)` }} data-nodrag><span><${Icon} n=${compOf(hit.node.type)?.icon || 'square'} />${labelOf(hit.node)}</span><${NodeTools} ed=${ed} hit=${hit} /></div>`;
/** 右邊的把手：拉寬窄，會吸到四分之一、三分之一、一半… */
function Grip({ ed, hit, b, frame, fit, onGuide }) {
  const start = (e) => {
    e.preventDefault(); e.stopPropagation(); const el = frame.current.querySelector(`[data-gid="${hit.node.id}"]`), host = el.parentElement, cs = getComputedStyle(host), k = host.getBoundingClientRect(), base = fit.current.getBoundingClientRect(), scale = k.width / host.offsetWidth || 1, left = k.left + parseFloat(cs.paddingLeft) * scale, wide = k.width - (parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight)) * scale; let on = null;
    const mv = (ev) => { const f = (ev.clientX - el.getBoundingClientRect().left) / wide, near = FRACS.reduce((a, x) => (Math.abs(x[1] - f) < Math.abs(a[1] - f) ? x : a)); on = near[0]; onGuide({ lines: FRACS.map(([n, v]) => [n, left - base.left + (el.getBoundingClientRect().left - left) + wide * v]).filter(([, x]) => x <= left - base.left + wide + 2), on, at: left - base.left + (el.getBoundingClientRect().left - left) + wide * near[1], y: b.y - 12, h: b.h + 24 }); };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); onGuide(null); if (on) setStyle(ed, hit.node.id, { w: on }, '改寬度'); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  };
  return html`<button type="button" class="gb-grip" tabindex="-1" aria-label="拉寬窄" style=${{ transform: `translate(${b.x + b.w - 6}px, ${b.y + b.h / 2 - 16}px)` }} onPointerDown=${start} data-nodrag />`;
}
/** 樣式寫在哪一層：全部、平板起、桌面 */
export function setStyle(ed, id, patch, label = '改外觀', key) { const layer = ed.layer?.value || ''; return ed.patch(id, (n) => { const put = (s) => { const o = Object.fromEntries(Object.entries({ ...s, ...patch }).filter(([, v]) => v !== undefined && v !== '' && v !== false)); return Object.keys(o).length ? o : undefined; }; if (!layer) return tidy({ ...n, style: put(n.style) }); const at = { ...n.at, [layer]: tidy({ ...n.at?.[layer], style: put(n.at?.[layer]?.style) }) }; if (!Object.keys(at[layer]).length) delete at[layer]; return tidy({ ...n, at: Object.keys(at).length ? at : undefined }); }, label, key); }
export const tidy = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

// ---------- 拖曳 ----------
let ghost = null;
export function startDrag(ed, payload, x, y) { ghost = document.createElement('div'); ghost.className = 'gb-ghost'; ghost.textContent = payload.label; document.body.append(ghost); ed.drag.value = { ...payload, at: null }; moveDrag(ed, x, y); }
export function moveDrag(ed, x, y) { if (!ghost) return; ghost.style.transform = `translate(${x + 14}px, ${y + 10}px)`; dragScroll(x, y); const d = ed.drag.peek(); ed.drag.value = { ...d, at: ed.dropAt?.(x, y, d.ids) || null }; }
export function endDrag(ed, stop) { ghost?.remove(); ghost = null; const d = ed.drag.peek(); ed.drag.value = null; if (stop || !d?.at) return false; const at = { into: d.at.into, index: d.at.index }; if (d.ids) ed.move(d.ids, at); else ed.add(d.type, at); return true; }
/** 這個位置會放到哪個容器的第幾個 */
function dropAt(ed, view, frame, x, y, ids) {
  const v = view?.getBoundingClientRect(); if (!v || x < v.left || x > v.right || y < v.top || y > v.bottom) return null; const spec = ed.peek(), root = frame.querySelector(`[data-gscreen="${ed.screen.peek()}"]`); if (!root) return null;
  const moving = (el) => ids.some((id) => el.closest(`[data-gid="${id}"]`)), hit = document.elementsFromPoint(x, y).find((el) => root.contains(el) && !moving(el)) || root, empty = hit.closest('[data-drop]'); if (empty && root.contains(empty)) return { into: empty.dataset.drop, index: 0, box: empty.getBoundingClientRect() };
  let host = hit.closest('[data-gid]'); if (host && !root.contains(host)) host = null; let ref = null; if (host) { const r = host.getBoundingClientRect(), col = host.dataset.dir === 'column', edge = Math.min(10, (col ? r.height : r.width) / 4), near = col ? y - r.top < edge || r.bottom - y < edge : x - r.left < edge || r.right - x < edge; if (!compOf(findNode(spec, host.dataset.gid)?.node.type)?.kids || near) ref = host; }
  if (!ref) { const box = host || root, kids = [...box.querySelectorAll('[data-gid]')].filter((k) => k.parentElement.closest('[data-gid],[data-gscreen]') === box && !moving(k)); if (!kids.length) return { into: host?.dataset.gid || ed.screen.peek(), index: 0, box: box.getBoundingClientRect() }; const far = (k) => { const r = k.getBoundingClientRect(); return Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); }; ref = kids.reduce((a, k) => (far(k) < far(a) ? k : a)); }
  const r = ref.getBoundingClientRect(), n = findNode(spec, ref.dataset.gid); if (!n) return null; const col = ref.dataset.dir === 'column', after = col ? y > r.top + r.height / 2 : x > r.left + r.width / 2, up = ref.parentElement.closest('[data-gid],[data-gscreen]');
  return { into: n.parent?.id || n.screen.id, index: n.index + (after ? 1 : 0), host: up?.getBoundingClientRect(), line: col ? { left: r.left, top: (after ? r.bottom + 5 : r.top - 7), width: r.width, height: 0 } : { left: after ? r.right + 5 : r.left - 7, top: r.top, width: 0, height: r.height } };
}
