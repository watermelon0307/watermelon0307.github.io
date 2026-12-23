// 時間軸：把每一筆放在它發生的位置，看先後和重疊。同一列放得下就不換列；可以照欄位分成幾段。
import { html, useState, useRef, useMemo } from '../core/lib.mjs';
import { cx, Btn, Empty } from '../core/ui.mjs';
import { addDays, diffDays, fmtShort, fmtRelDay } from '../core/time.mjs';
import { shownFields } from './source.mjs';
import { regroupValue } from './filter.mjs';
import { GroupName, viewState } from './parts.mjs';
import { dateFields, spanOf, shiftSpan, stretchSpan, moveWrites, spanWrites, placeWrites, valuesOn } from './more-dates.mjs';
import { pack, textWidth } from './more-scale.mjs';
import { useAxis, axisX, TimeBar, AxisHead, AxisGrid } from './more-time.mjs';
import { nameOf, colorField, toneOf, ColorPick, setPanel, write, tapItem, itemMenu, dateMenu, dateKeys, isLate, useGrab, Edges, Undated } from './more-parts.mjs';

setPanel('timeline', ColorPick, { noFields: true });
const LANE = 36, BAR = 28, EDGE = 4;

/** 每一筆在尺上佔多寬（名字放不下時會寫在右邊，也要算進去），再排成幾列 */
function layout(source, view, items, fields, axis) {
  const boxes = []; for (const item of items) {
    const span = spanOf(source, view, item, fields); if (!span) continue; const x = axis.x(span.start), w = (diffDays(span.start, span.end) + 1) * axis.px, text = Math.min(240, textWidth(nameOf(source, item)) + 8), dot = span.start === span.end && axis.px < 40, inside = !dot && w >= text + 16;
    boxes.push({ item, span, dot, inside, x, w: dot ? 12 : w, x0: x, x1: dot ? x + axis.px / 2 + 14 + text : inside ? x + w : x + w + 6 + text });
  }
  return pack(boxes);
}

export default function TimelineView(p) {
  const { source, view, items, groups, patch, create, open, selection, readonly, size, auto, today } = p;
  const opts = view.opts || {}, zoom = opts.zoom || 'week', inner = useRef(), root = useRef(), [aim, setAim] = useState(null);
  const fields = useMemo(() => dateFields(source, view), [source, view.date, view.end]), paint = colorField(source, view), loose = useMemo(() => items.filter((o) => !spanOf(source, view, o, fields) && !source.done(o)), [items, source, fields]);
  const [min, max] = useMemo(() => ends(source, view, items, fields), [items, source, fields]), t = useAxis({ min, max, today, zoom });
  const parts = useMemo(() => (groups.length ? groups.filter((g) => g.items.some((o) => spanOf(source, view, o, fields))) : [{ id: '*', items }]).map((g) => ({ ...g, ...layout(source, view, g.items, fields, t.axis) })), [groups, items, source, fields, t.axis]);
  const side = size === 'wide' && !auto && !readonly && opts.side !== false && loose.length > 0;

  useGrab(root, {
    disabled: readonly || !fields.canMove,
    pick(el, { x }) { const id = el.closest('[data-grab]')?.dataset.grab, item = id && source.item(id); if (!item || item.recurrence) return null; const edge = el.closest('[data-edge]')?.dataset.edge, span = spanOf(source, view, item, fields); return { item, span, edge, from: span ? axisX(inner.current, x) : null, home: el.closest('[data-part]')?.dataset.part, ids: selection.has(id) ? [...selection] : [id], label: span ? null : nameOf(source, item), icon: 'calendar-days' }; },
    move(g, x, y) { const next = land(g, x), part = partUnder(x, y); setAim((o) => (o && o.id === g.item.id && o.start === next?.start && o.end === next?.end && o.part === part ? o : next && { ...next, id: g.item.id, part })); },
    cancel: () => setAim(null),
    drop(g, x, y) { setAim(null); const next = land(g, x); if (next) finish(p, g, next, g.edge ? null : groups.find((k) => k.id === partUnder(x, y)), groups.find((k) => k.id === g.home)); }
  });
  /** 放在這裡的話是哪幾天；不在時間尺上就回 null */
  function land(g, clientX) {
    const r = t.box.current.getBoundingClientRect(); if (clientX < r.left - 60 || clientX > r.right + 8) return null; const x = axisX(inner.current, clientX);
    if (!g.span) { const d = t.axis.dayAt(x); return { start: d, end: d }; } const n = Math.round((x - g.from) / t.axis.px);
    return g.edge ? stretchSpan(g.span, g.edge, addDays(g.span[g.edge], n)) : shiftSpan(g.span, n);
  }
  const add = readonly || !source.create ? null : () => { const made = create(valuesOn(source, view, t.mid === today ? today : t.mid)); if (made) open(made); };
  const none = !parts.some((g) => g.list.length);
  return html`<div class=${cx('mv-tl', auto && 'is-auto', side && 'has-side')} ref=${root}><div class="mv-cal-l"><${TimeBar} t=${t} zoom=${zoom} today=${today} view=${view} patch=${patch} add=${add} />
      <div class="mv-sc" ref=${t.box} onScroll=${t.onScroll} tabindex="-1"><div class="mv-sc-in" ref=${inner} style=${{ width: t.axis.width + 'px' }}><${AxisHead} t=${t} zoom=${zoom} today=${today} /><${AxisGrid} t=${t} zoom=${zoom} today=${today} />
        ${parts.map((g) => html`<section key=${g.id} class=${cx('mv-tl-g', aim?.part === g.id && groups.length > 1 && aim && 'is-over')} data-part=${g.id}>${groups.length > 0 && html`<h4><${GroupName} group=${g} /><small>${g.items.length}</small></h4>`}<div class="mv-tl-l" style=${{ height: g.count * LANE + 'px' }}>${g.list.filter((b) => (b.x1 > t.x0 && b.x0 < t.x1) || aim?.id === b.item.id).map((b) => html`<${Bar} key=${b.item.id} b=${b} p=${p} t=${t} fields=${fields} paint=${paint} aim=${aim?.id === b.item.id ? aim : null} />`)}</div></section>`)}</div></div>
      ${none && html`<div class="mv-float"><${Empty} small icon="timeline" title=${items.length ? '還沒有排日期的' : '還沒有資料'} text=${items.length ? '從「還沒排日期」拖過來，或點它排一天。' : ''} action=${add && !items.length && html`<${Btn} icon="plus" onClick=${add}>新增一筆</${Btn}>`} /></div>`}
      ${!side && html`<${Undated} p=${p} items=${loose} fields=${shownFields(source, view)} />`}</div>
    ${side && html`<${Undated} p=${p} items=${loose} fields=${shownFields(source, view)} side onHide=${() => patch({ opts: { ...opts, side: false } }, viewState)} />`}</div>`;
}
export function ends(source, view, items, fields) { let min = null, max = null; for (const o of items) { const s = spanOf(source, view, o, fields); if (!s) continue; if (!min || s.start < min) min = s.start; if (!max || s.end > max) max = s.end; } return [min, max]; }
const partUnder = (x, y) => document.elementsFromPoint(x, y).find((el) => el.dataset?.part)?.dataset.part;

function Bar({ b, p, t, fields, paint, aim }) {
  const { item, dot, inside } = b, span = aim || b.span, tone = toneOf(p.source, paint, item), title = nameOf(p.source, item), x = t.axis.x(span.start), w = dot && !aim ? 12 : (diffDays(span.start, span.end) + 1) * t.axis.px, when = span.start === span.end ? fmtRelDay(span.start) : `${fmtShort(span.start)} – ${fmtShort(span.end)}`;
  return html`<button type="button" data-grab=${item.id} class=${cx('mv-tb', tone.class, dot && !aim ? 'is-dot' : inside || aim ? 'is-in' : 'is-out', p.source.done(item) && 'is-done', isLate(p.source, fields, item, b.span, p.today) && 'is-late', p.selection.has(item.id) && 'is-on', aim && 'is-lift')} style=${{ ...tone.style, left: x + (dot && !aim ? t.axis.px / 2 - 6 : 0) + 'px', width: w + 'px', top: b.lane * LANE + EDGE + 'px', height: BAR + 'px' }} title=${`${title}・${when}`} aria-label=${`${title}，${when}`} onClick=${tapItem(p, item)} onContextMenu=${(e) => itemMenu(e, p, item, dateMenu(e, p, item))} onKeyDown=${dateKeys(p, item, { up: 0 })}><span>${title}</span>${aim && html`<em class="mv-tip">${when}</em>`}${fields.canStretch && !p.readonly && !dot && html`<${Edges} />`}</button>`;
}

/** 放下：改日期；放到別的分組就連那個欄位一起改 */
function finish(p, g, next, to, from) {
  const { source, view } = p, gf = view.group && source.field(view.group), days = g.span ? diffDays(g.span.start, next.start) : 0, regroup = to && from && to.id !== from.id && !to.fixed && gf, list = [];
  if (g.edge) { if (next.start !== g.span.start || next.end !== g.span.end) write(source, spanWrites(source, view, g.item, next), `${fmtShort(next.start)} 到 ${fmtShort(next.end)}`); return; }
  for (const id of g.ids) { const item = source.item(id); if (!item) continue; list.push(...(spanOf(source, view, item) ? moveWrites(source, view, item, days) : placeWrites(source, view, item, next.start))); if (regroup) list.push({ id, field: gf.id, value: regroupValue(source, item, gf.id, from, to) }); }
  write(source, list, regroup ? `改到「${to.name}」・${fmtRelDay(next.start)}` : `改到 ${fmtRelDay(next.start)}`);
}
