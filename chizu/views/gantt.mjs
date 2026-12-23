// 甘特圖：左邊是一條一條的事，右邊是它從哪天到哪天。拖長條改期、拉兩端改長短、從右端的圓點拉線表示誰要先做完。
// 手機沒有左欄的位置，名字改寫在長條上面。捲動時只畫看得到的列；列裡的圖示直接寫 path，不用 <Icon>。
import { html, useState, useRef, useMemo } from '../core/lib.mjs';
import { cx, Btn, Empty, Field, Toggle, toast } from '../core/ui.mjs';
import { addDays, diffDays, fmtShort, fmtRelDay } from '../core/time.mjs';
import { GroupName, viewState, toggleIn } from './parts.mjs';
import { tickOf } from './list.mjs';
import { editValue } from './cell.mjs';
import { dateFields, spanOf, shiftSpan, stretchSpan, moveWrites, spanWrites, placeWrites, valuesOn } from './more-dates.mjs';
import { parentField, buildTree, rolled } from './more-tree.mjs';
import { waitField, waitLinks, wouldLoop, criticalPath, pushAfter } from './more-plan.mjs';
import { useAxis, axisX, TimeBar, AxisHead, AxisGrid } from './more-time.mjs';
import { ends } from './timeline.mjs';
import { NONE, nameOf, colorField, toneOf, ColorPick, Pick, asOptions, setPanel, write, tapItem, itemMenu, dateMenu, dateKeys, isLate, useGrab, Edges } from './more-parts.mjs';

setPanel('gantt', ({ source, view, opt }) => { const checks = source.fields.filter((f) => f.type === 'check'), wait = waitField(source, view); return html`<${ColorPick} source=${source} view=${view} opt=${opt} />${checks.length > 0 && html`<${Pick} label="里程碑" value=${markField(source, view)?.id} none="不標" options=${asOptions(checks)} onChange=${(v) => opt({ mark: v || 'none' })} />`}${wait && html`<${Field} label="標出關鍵路徑" row><${Toggle} on=${!!view.opts?.critical} label="標出關鍵路徑" onChange=${(v) => opt({ critical: v })} /></${Field}>`}`; }, { noFields: true });

const CARET = 'M9 6l6 6-6 6', TICK = 'M5 12.5l4.5 4.5L19 7.5';
const Path = ({ d, class: c }) => html`<svg class=${c} viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${d} /></svg>`;
function markField(source, view) { const id = view.opts?.mark; if (id === 'none') return null; return (id && source.field(id)) || source.fields.find((f) => f.type === 'check' && (f.id === 'milestone' || /里程碑|milestone/i.test(f.name))) || null; }

/** 由上到下的每一列：分組標題、每一筆（子項縮排）、最後一列新增 */
function rowList(source, items, groups, up, folded, rowH, headH, add) {
  const out = []; let y = 0; const put = (r, h) => { out.push({ ...r, y, h }); y += h; };
  const list = (its, g) => { const { roots } = buildTree(source, its, up); (function go(nodes) { for (const n of nodes) { put({ key: (g ? g.id + '|' : '') + n.id, node: n, item: n.item }, rowH); if (!folded.includes('i:' + n.id)) go(n.kids); } })(roots); };
  if (groups.length) for (const g of groups) { if (!g.items.length) continue; put({ key: 'g|' + g.id, group: g }, headH); if (!folded.includes('g:' + g.id)) list(g.items, g); } else list(items);
  if (add) put({ key: 'add', add: true }, rowH); return { rows: out, height: y };
}
/** 自己沒有日期的母項，用子項的頭尾畫一條細線 */
function spansOf(source, view, items, fields, up) {
  const own = new Map(), sum = new Map(); for (const o of items) { const s = spanOf(source, view, o, fields); if (s) own.set(o.id, s); } if (!up) return { own, sum };
  const { roots } = buildTree(source, items, up);
  (function go(n) { let s = own.get(n.id) || null; for (const k of n.kids) { const c = go(k); if (c && !own.has(n.id)) s = s ? { start: c.start < s.start ? c.start : s.start, end: c.end > s.end ? c.end : s.end } : { start: c.start, end: c.end }; } if (s && !own.has(n.id)) sum.set(n.id, s); return s; }).call(null, { id: '', kids: roots });
  return { own, sum };
}
/** 做了幾成 0–1：有進度欄位看欄位，有子項看子項，其他只分做完和沒做完 */
function progress(source, node, field) {
  if (source.done(node.item)) return 1; const v = field && source.get(node.item, field.id); if (typeof v === 'number') return Math.max(0, Math.min(1, v / 100));
  return node.kids.length ? rolled(node, source.done) : 0;
}

export default function GanttView(p) {
  const { source, view, items, groups, patch, create, open, selection, readonly, narrow, size, auto, today } = p;
  const opts = view.opts || {}, zoom = opts.zoom || 'week', folded = opts.folded || NONE, lead = narrow ? 0 : size === 'wide' ? 264 : 208, rowH = narrow ? 58 : 42, headH = 40, root = useRef(), inner = useRef(), [aim, setAim] = useState(null);
  const fields = useMemo(() => dateFields(source, view), [source, view.date, view.end]), up = useMemo(() => parentField(source, view), [source.fields]), wait = useMemo(() => waitField(source, view), [source.fields]), mark = markField(source, view), paint = colorField(source, view), tick = useMemo(() => tickOf(source), [source]), pct = source.fields.find((f) => ['progress', 'percent'].includes(f.type) && !f.hidden);
  const { own, sum } = useMemo(() => spansOf(source, view, items, fields, up), [items, source, fields, up]), links = useMemo(() => waitLinks(source, items, wait), [items, source, wait]), crit = useMemo(() => (opts.critical ? criticalPath(own, links) : { ids: new Set(), lines: new Set() }), [own, links, opts.critical]);
  const [min, max] = useMemo(() => ends(source, view, items, fields), [items, source, fields]), t = useAxis({ min, max, today, zoom, lead });
  const canAdd = !readonly && !!source.create, { rows, height } = useMemo(() => rowList(source, items, groups, up, folded, rowH, headH, canAdd), [source, items, groups, up, folded, rowH, canAdd]), at = useMemo(() => new Map(rows.filter((r) => r.item).map((r) => [r.item.id, r])), [rows]);
  const live = (id) => (aim?.id === id && aim.start ? aim : own.get(id));

  useGrab(root, {
    disabled: readonly || !fields.canMove,
    pick(el, { x }) {
      const link = el.closest('[data-link]'), bar = el.closest('[data-grab]'), track = !bar && el.closest('[data-track]'), id = (bar || track)?.dataset[bar ? 'grab' : 'track'], item = id && source.item(id); if (!item) return null; const from = axisX(inner.current, x, lead);
      if (link) return { item, link: true }; if (track) return own.has(id) || sum.has(id) ? null : { item, draw: t.axis.dayAt(from) };
      return own.has(id) ? { item, span: own.get(id), edge: el.closest('[data-edge]')?.dataset.edge, from, ids: selection.has(id) ? [...selection] : [id] } : null;
    },
    move(g, x, y) { const next = g.link ? { to: barUnder(x, y), x: axisX(inner.current, x, lead), y: y - inner.current.getBoundingClientRect().top } : land(g, x); setAim((o) => (o && o.id === g.item.id && o.start === next.start && o.end === next.end && o.x === next.x && o.y === next.y ? o : { ...next, id: g.item.id, link: g.link })); },
    cancel: () => setAim(null),
    drop(g, x, y) { setAim(null); if (g.link) { const to = barUnder(x, y); if (to && to !== g.item.id) connect(g.item.id, to); } else finish(g, land(g, x)); }
  });
  function land(g, clientX) {
    const x = axisX(inner.current, clientX, lead); if (g.draw) { const d = t.axis.dayAt(x); return d < g.draw ? { start: d, end: g.draw } : { start: g.draw, end: d }; }
    const n = Math.round((x - g.from) / t.axis.px); return g.edge ? stretchSpan(g.span, g.edge, addDays(g.span[g.edge], n)) : shiftSpan(g.span, n);
  }
  function finish(g, next) {
    if (g.draw) { write(source, placeWrites(source, view, g.item, next.start, next.end), `${nameOf(source, g.item)}・${fmtShort(next.start)}`); return; }
    if (next.start === g.span.start && next.end === g.span.end) return; const days = diffDays(g.span.start, next.start);
    const list = g.edge ? spanWrites(source, view, g.item, next) : g.ids.flatMap((id) => { const o = source.item(id); return o && own.has(id) ? moveWrites(source, view, o, days) : []; });
    const hits = pushAfter(new Map(own).set(g.item.id, next), links, g.item.id); for (const id of g.ids || NONE) hits.delete(id);
    if (write(source, list, g.edge ? `${fmtShort(next.start)} 到 ${fmtShort(next.end)}` : `改到 ${fmtRelDay(next.start)}`, { tell: !hits.size }) && hits.size) offerPush(hits);
  }
  /** 後面在等它的會被撞到：問要不要一起往後 */
  const offerPush = (hits) => toast(`後面有 ${hits.size} 件會撞到`, { tone: 'warn', action: { label: '一起往後移', run: () => { const s = source.again?.() || source; write(s, [...hits].flatMap(([id, days]) => { const o = s.item(id); return o ? moveWrites(s, view, o, days) : []; }), `${hits.size} 件一起往後移`); } } });
  function connect(from, to) {
    if (!wait) return; if (wouldLoop(links, from, to)) { toast('這樣會變成互相等，誰都沒辦法開始。', { tone: 'warn' }); return; }
    const o = source.item(to), was = [].concat(source.get(o, wait.id) || NONE); if (was.includes(from)) return; write(source, [{ id: to, field: wait.id, value: [...was, from] }], `「${nameOf(source, o)}」要等「${nameOf(source, source.item(from))}」`);
  }
  const waitMenu = (e, item) => { const el = e.currentTarget; return wait && !readonly && { label: '要先等誰做完', icon: 'waypoints', run: async () => { const v = await editValue(el, { field: wait, value: source.get(item, wait.id), source, item }); if (v === undefined) return; const list = [].concat(v || NONE), bad = list.find((id) => wouldLoop(links.filter((l) => l.to !== item.id), id, item.id)); if (bad) { toast('這樣會變成互相等，誰都沒辦法開始。', { tone: 'warn' }); return; } write(source, [{ id: item.id, field: wait.id, value: list }], '改了先後順序'); } }; };
  const menuOf = (e, item) => itemMenu(e, p, item, [...dateMenu(e, p, item), waitMenu(e, item)]);
  const fold = (key) => patch({ opts: { ...opts, folded: toggleIn(folded, key) } }, viewState), add = canAdd ? () => { const made = create({}); if (made) open(made); } : null;

  const seen = rows.filter((r) => r.y + r.h > t.y0 && r.y < t.y1), draw = { p, t, lead, own, sum, live, crit, tick, paint, mark, pct, fields, aim, folded, fold, menuOf, narrow, up, canLink: !!wait && !readonly };
  if (!items.length) return p.empty;
  return html`<div class=${cx('mv-gt', auto && 'is-auto', narrow && 'is-narrow')} ref=${root}><${TimeBar} t=${t} zoom=${zoom} today=${today} view=${view} patch=${patch} note=${opts.critical && crit.ids.size > 0 && !narrow && html`<span class="mv-crit"><i />這 ${crit.ids.size} 件晚一天，全部就晚一天</span>`} />
    <div class="mv-sc" ref=${t.box} onScroll=${t.onScroll} tabindex="-1"><div class="mv-sc-in" ref=${inner} style=${{ width: lead + t.axis.width + 'px' }}><${AxisHead} t=${t} zoom=${zoom} today=${today} lead=${lead}>${lead > 0 && html`<div class="mv-gt-c" style=${{ width: lead + 'px' }}>${source.field('title')?.name || '名稱'}</div>`}</${AxisHead}>
      <div class="mv-gt-b" style=${{ height: height + 'px' }}><${AxisGrid} t=${t} zoom=${zoom} today=${today} lead=${lead} /><${Arrows} links=${links} at=${at} ctx=${draw} height=${height} rowH=${rowH} />
        ${seen.map((r) => (r.group ? html`<div key=${r.key} class="mv-gt-g" style=${{ top: r.y + 'px', height: r.h + 'px' }}><button type="button" aria-expanded=${!folded.includes('g:' + r.group.id)} onClick=${() => fold('g:' + r.group.id)}><${Path} d=${CARET} class=${cx('mv-ca', !folded.includes('g:' + r.group.id) && 'is-open')} /><${GroupName} group=${r.group} /><small>${r.group.items.length}</small></button></div>` : r.add ? html`<div key="add" class="mv-gt-a" style=${{ top: r.y + 'px', height: r.h + 'px' }}><button type="button" onClick=${add}><${Path} d="M12 5v14M5 12h14" />新增</button></div>` : html`<${Row} key=${r.key} r=${r} ctx=${draw} />`))}</div></div></div></div>`;
}
const barUnder = (x, y) => { const el = document.elementsFromPoint(x, y).find((n) => n.dataset?.grab || n.dataset?.track); return el?.dataset.grab || el?.dataset.track || null; };

function Row({ r, ctx }) {
  const { p, t, lead, sum, live, crit, tick, paint, mark, pct, fields, aim, folded, fold, menuOf, narrow, canLink } = ctx, { node, item } = r, { source } = p, title = nameOf(source, item), done = source.done(item), span = live(item.id), auto = !span && sum.get(item.id), on = p.selection.has(item.id), shut = folded.includes('i:' + node.id);
  const name = html`<div class="mv-gt-n" style=${{ width: lead ? lead + 'px' : undefined, paddingLeft: (narrow ? 0 : 8) + Math.min(node.depth, 6) * (narrow ? 12 : 18) + 'px' }}>${ctx.up && html`<button type="button" class=${cx('mv-ca-b', !node.kids.length && 'is-leaf')} tabindex=${node.kids.length ? 0 : -1} aria-label=${shut ? '展開' : '收起來'} aria-expanded=${node.kids.length ? !shut : undefined} onClick=${() => node.kids.length && fold('i:' + node.id)}>${node.kids.length > 0 && html`<${Path} d=${CARET} class=${cx('mv-ca', !shut && 'is-open')} />`}</button>`}${tick && !narrow && html`<button type="button" role="checkbox" aria-checked=${done} aria-label=${done ? '取消完成' : '完成'} class=${cx('mv-tk', done && 'is-on')} disabled=${p.readonly} onClick=${() => tick.set(item, !done)}>${done && html`<${Path} d=${TICK} />`}</button>`}<button type="button" class="mv-gt-t" onClick=${tapItem(p, item)} onContextMenu=${(e) => menuOf(e, item)} onKeyDown=${dateKeys(p, item, { up: 0 })}>${title}</button></div>`;
  return html`<div class=${cx('mv-gt-r', on && 'is-on', done && 'is-done', aim?.to === item.id && 'is-aim')} style=${{ top: r.y + 'px', height: r.h + 'px' }}>${name}<div class="mv-gt-k" data-track=${item.id} style=${{ left: lead + 'px', width: t.axis.width + 'px' }}>${span ? html`<${GanttBar} item=${item} node=${node} span=${span} title=${title} done=${done} ctx=${ctx} on=${on} />` : auto && html`<i class="mv-gs" style=${{ left: t.axis.x(auto.start) + 'px', width: (diffDays(auto.start, auto.end) + 1) * t.axis.px + 'px' }} />`}</div></div>`;
}
function GanttBar({ item, node, span, title, done, ctx, on }) {
  const { p, t, crit, paint, mark, pct, fields, aim, menuOf, canLink } = ctx, tone = toneOf(p.source, paint, item), lift = aim?.id === item.id && !aim.link, star = mark && p.source.get(item, mark.id) === true, x = t.axis.x(star ? span.end : span.start), w = (diffDays(span.start, span.end) + 1) * t.axis.px, when = span.start === span.end ? fmtRelDay(span.start) : `${fmtShort(span.start)} – ${fmtShort(span.end)}`, part = progress(p.source, node, pct), late = isLate(p.source, fields, item, span, p.today);
  const label = `${title}，${when}${star ? '，里程碑' : ''}${part > 0 && part < 1 ? `，做了 ${Math.round(part * 100)}%` : ''}`;
  return html`<button type="button" data-grab=${item.id} class=${cx('mv-gb', tone.class, star && 'is-star', done && 'is-done', late && 'is-late', crit.ids.has(item.id) && 'is-crit', on && 'is-on', lift && 'is-lift', node.kids.length > 0 && 'is-up')} style=${{ ...tone.style, left: (star ? x + t.axis.px / 2 - 9 : x) + 'px', width: star ? '18px' : Math.max(6, w - 2) + 'px', '--p': part * 100 + '%' }} title=${`${title}・${when}`} aria-label=${label} onClick=${tapItem(p, item)} onContextMenu=${(e) => menuOf(e, item)} onKeyDown=${dateKeys(p, item, { up: 0 })}>${lift && html`<em class="mv-tip">${when}</em>`}${!star && fields.canStretch && !p.readonly && html`<${Edges} />`}${canLink && html`<i class="mv-gl" data-link data-nodrag aria-hidden="true" />`}</button>`;
}

/** 誰等誰的線。前面還沒做完後面就開始的，線會變紅 */
function Arrows({ links, at, ctx, height, rowH }) {
  const { t, live, lead, crit, aim, narrow } = ctx, mid = (r) => r.y + (narrow ? 40 : rowH / 2), lines = [];
  for (const l of links) {
    const a = at.get(l.from), b = at.get(l.to), sa = live(l.from), sb = live(l.to); if (!a || !b || !sa || !sb || (a.y > t.y1 && b.y > t.y1) || (a.y + a.h < t.y0 && b.y + b.h < t.y0)) continue;
    const x1 = t.axis.x(sa.end) + t.axis.px - 2, x2 = t.axis.x(sb.start); if (Math.max(x1, x2) < t.x0 || Math.min(x1, x2) > t.x1) continue;
    lines.push({ key: l.from + '>' + l.to, d: elbow(x1, mid(a), x2, mid(b), rowH), bad: sb.start <= sa.end, hot: crit.lines.has(l.from + '>' + l.to) });
  }
  const pull = aim?.link && at.get(aim.id), sp = pull && live(aim.id) && ctx.own.get(aim.id);
  return html`<svg class="mv-ar" style=${{ left: lead + 'px' }} width=${t.axis.width} height=${height} aria-hidden="true">${lines.map((l) => html`<g key=${l.key} class=${cx(l.bad && 'is-bad', l.hot && 'is-hot')}><path d=${l.d.line} /><path class="mv-ar-h" d=${l.d.head} /></g>`)}${sp && html`<g class="is-pull"><path d=${`M${t.axis.x(sp.end) + t.axis.px} ${mid(pull)}L${aim.x} ${aim.y - 52}`} /></g>`}</svg>`;
}
function elbow(x1, y1, x2, y2, rowH) {
  const gap = 8, tip = x2 - 1, down = y2 > y1 ? 1 : -1, bend = y2 - down * rowH / 2;
  const line = x2 - x1 >= gap * 2 ? `M${x1} ${y1}H${x2 - gap}V${y2}H${tip}` : `M${x1} ${y1}h${gap}V${bend}H${x2 - gap}V${y2}H${tip}`;
  return { line, head: `M${tip - 5} ${y2 - 4}L${tip} ${y2}L${tip - 5} ${y2 + 4}` };
}
