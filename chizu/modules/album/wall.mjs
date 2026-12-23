// 照片牆：等高緊密排列，只畫看得到的那幾列；右邊拖一下可以跳到好幾年前。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { Icon, cx, usePress, useSize } from '../../core/ui.mjs';
import { settings } from '../../core/settings.mjs';
import { dayOf, monthName, ratioOf, whenLine } from './data.mjs';
import { layWall, visible } from './rows.mjs';
import { Thumb } from './thumb.mjs';

export const SIZES = [{ v: 's', label: '小' }, { v: 'm', label: '中' }, { v: 'l', label: '大' }];
export const wallSize = () => settings.get('album.wall', 'm');
const rowFor = (w, size) => (w < 600 ? { s: 82, m: 122, l: 220 } : w < 1000 ? { s: 104, m: 164, l: 260 } : { s: 112, m: 186, l: 300 })[size];
const dayLabel = (d) => `${+d.slice(8)} 日`, week = (d) => '日一二三四五六'[new Date(d + 'T12:00').getDay()];
const placesOf = (list) => { const m = new Map(); for (const o of list) if (o.spot?.name) m.set(o.spot.name, (m.get(o.spot.name) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 2).map((x) => x[0]).join('、'); };

function Cell({ o, style, on, picking, onTap, onHold }) {
  const press = usePress(() => onHold(o), (e) => onTap(o, e));
  return html`<button type="button" class=${cx('al-c', on && 'is-on')} data-photo=${o.id} style=${style} aria-label=${[whenLine(o), o.note || o.title].filter(Boolean).join('，')} aria-pressed=${picking ? on : undefined} ...${press}><${Thumb} o=${o} />${o.pinned && !picking && html`<i class="al-fav"><${Icon} n="heart" fill /></i>`}${picking && html`<i class=${cx('al-tick', on && 'is-on')}>${on && html`<${Icon} n="check" />`}</i>`}</button>`;
}
/** list 照片；sel 是 Set 或 null（沒在選）；onOpen(o)、onSel(Set) */
export function Wall({ list, sel, onOpen, onSel, heads = true, size = wallSize(), label = '照片' }) {
  const box = useRef(), { w } = useSize(box), row = rowFor(w, size), gap = w < 600 ? 3 : 5, last = useRef(null);
  const items = useMemo(() => list.map((o) => ({ r: ratioOf(o), day: dayOf(o) })), [list]), lay = useMemo(() => layWall(items, w, { row, gap, heads, labels: heads && size !== 's' }), [items, w, row, gap, heads, size]);
  const [range, setRange] = useState([0, 12]), [near, setNear] = useState(false), scroller = useRef(null), raf = useRef(0);
  const measure = () => { const el = box.current, sc = scroller.current; if (!el || !sc) return; const top = sc.scrollTop - el.offsetTop, [a, b] = visible(lay.rows, top - 500, top + sc.clientHeight + 700); setRange((r) => (r[0] === a && r[1] === b ? r : [a, b])); };
  useEffect(() => { const sc = (scroller.current = box.current?.closest('.cz-pb')); if (!sc) return; let hide = 0; const on = () => { cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(measure); setNear(true); clearTimeout(hide); hide = setTimeout(() => setNear(false), 1400); }; measure(); sc.addEventListener('scroll', on, { passive: true }); const ro = new ResizeObserver(measure); ro.observe(sc); return () => { sc.removeEventListener('scroll', on); ro.disconnect(); clearTimeout(hide); cancelAnimationFrame(raf.current); }; }, [lay]);
  const tap = (o, e) => {
    if (!sel) { onOpen(o); return; } const n = new Set(sel), i = list.indexOf(o);
    if (e?.shiftKey && last.current != null) { const [a, b] = [last.current, i].sort((x, y) => x - y); for (let k = a; k <= b; k++) n.add(list[k].id); } else if (n.has(o.id)) n.delete(o.id); else n.add(o.id); last.current = i; onSel(n);
  };
  const hold = (o) => { if (!onSel) return; last.current = list.indexOf(o); onSel(new Set([...(sel || []), o.id])); }, [a, b] = range, rows = lay.rows.slice(a, b), y0 = rows[0]?.y ?? 0, y1 = rows.length ? rows.at(-1).y + rows.at(-1).h : 0;
  const pickMonth = (h) => { const ids = list.slice(h.first, h.first + h.n).map((o) => o.id), all = ids.every((id) => sel.has(id)), n = new Set(sel); ids.forEach((id) => (all ? n.delete(id) : n.add(id))); onSel(n); };
  return html`<div class="al-wall" ref=${box} role="group" aria-label=${label} style=${{ height: `${Math.max(lay.height, 1)}px` }}>
    ${lay.heads.filter((h) => h.y > y0 - 900 && h.y < y1 + 200).map((h) => html`<header key=${'h' + h.month + h.first} class="al-m" style=${{ transform: `translateY(${h.y}px)` }}><h2>${monthName(h.month)}</h2><span>${h.n} 張${placesOf(list.slice(h.first, h.first + h.n)) && `・${placesOf(list.slice(h.first, h.first + h.n))}`}</span>${sel && html`<button type="button" onClick=${() => pickMonth(h)}>選這個月</button>`}</header>`)}
    ${rows.flatMap((r) => [...r.labels.map((l) => html`<span key=${'d' + l.day + r.y} class="al-d" style=${{ transform: `translate(${l.x}px,${r.y}px)`, width: `${l.w - 8}px` }}><b>${dayLabel(l.day)}</b>${l.w > 78 && ` 週${week(l.day)}`}</span>`), ...r.cells.map((c) => { const o = list[c.i]; return o && html`<${Cell} key=${o.id + c.i} o=${o} picking=${!!sel} on=${!!sel?.has(o.id)} onTap=${tap} onHold=${hold} style=${{ transform: `translate(${c.x}px,${r.y + r.top}px)`, width: `${c.w}px`, height: `${r.h}px` }} />`; })])}
  </div>${heads && html`<${Scrub} lay=${lay} show=${near} box=${box} scroller=${scroller} />`}`;
}
/** 右邊的把手：照片很多時才出現，拖的時候旁邊寫幾年幾月 */
function Scrub({ lay, show, box, scroller }) {
  const [drag, setDrag] = useState(false), [at, setAt] = useState(0), bar = useRef(), sc = scroller.current, long = sc && lay.height > sc.clientHeight * 4;
  useEffect(() => { if (sc && !drag) setAt(Math.max(0, Math.min(1, (sc.scrollTop - box.current.offsetTop) / Math.max(1, lay.height - sc.clientHeight)))); });
  if (!long) return null; const head = lay.heads.findLast ? lay.heads.findLast((h) => h.y <= at * lay.height + 80) : [...lay.heads].reverse().find((h) => h.y <= at * lay.height + 80);
  const move = (e) => { const r = bar.current.getBoundingClientRect(), t = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)); setAt(t); sc.scrollTop = box.current.offsetTop + t * (lay.height - sc.clientHeight); };
  return html`<div class=${cx('al-scrub', (show || drag) && 'is-on')} ref=${bar} aria-hidden="true"><i style=${{ top: `${at * 100}%` }} onPointerDown=${(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setDrag(true); }} onPointerMove=${(e) => drag && move(e)} onPointerUp=${() => setDrag(false)} onPointerCancel=${() => setDrag(false)}>${drag && html`<b>${head ? monthName(head.month) : ''}</b>`}</i></div>`;
}
