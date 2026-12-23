// 儀表板：這份資料的數字和圖，隨資料一起變。平常只看；按「調整」才出現搬、改、拿掉。
import { html, useState, useRef, useMemo } from '../core/lib.mjs';
import { cx, Icon, IconBtn, Btn, Input, Field, Select, Options, menu, popover, sheet, toast, useSort, moveIn, useMore } from '../core/ui.mjs';
import { settings } from '../core/settings.mjs';
import { shortId } from '../core/id.mjs';
import { fmtRelDay, dateOf } from '../core/time.mjs';
import { StatTile, BarChart, DonutChart, LineChart, Chart, autoChart } from '../charts/index.mjs';
import { tickOf } from './list.mjs';
import { viewState } from './parts.mjs';
import { AGGS, SIMPLE, LISTS, TYPES, defaultCards, statCard, chartCard, listCard, plainRows, numbers, groupables, dates, dueOf, fieldIcon } from './more-dash.mjs';
import { ItemRow, setPanel, paintOf, asOptions } from './more-parts.mjs';

setPanel('dashboard', null, { noFields: true });
const WIDE = [{ v: 1, label: '小' }, { v: 2, label: '一半' }, { v: 4, label: '整排' }];

export default function DashboardView(p) {
  const { source, view, items, patch, readonly, narrow, auto, empty } = p, cards = view.opts?.cards || defaultCards(source), [edit, setEdit] = useState(false), box = useRef(), now = useRef(); now.current = cards;
  const save = (list) => patch({ opts: { ...view.opts, cards: list } }, viewState), set = (id, part) => save(now.current.map((c) => (c.id === id ? { ...c, ...part } : c)));
  useSort(box, { handle: '[data-handle]', disabled: !edit || readonly, onSort: ({ id, index }) => save(moveIn(now.current, id, index)) });
  const remove = (c) => { const before = now.current; save(before.filter((x) => x.id !== c.id)); toast('拿掉一張', { action: { label: '放回去', run: () => save(before) } }); };
  const add = (card) => save([...now.current, { id: shortId(6), w: card.kind === 'stat' ? 1 : 2, ...card }]), shift = (c, d) => { const i = cards.findIndex((x) => x.id === c.id); save(moveIn(cards, c.id, i + d)); };
  const cardMenu = (e, c, i) => { const el = e.currentTarget; menu(e, [c.kind !== 'auto' && { label: '修改', icon: 'pencil-simple', run: () => popover(el, ({ close }) => html`<${CardForm} source=${source} card=${c} onSet=${(part) => set(c.id, part)} close=${close} />`, { width: 340, cls: 'vw-pop is-panel' }) }, { label: '寬度', icon: 'move-horizontal', sub: WIDE.map((w) => ({ label: w.label, checked: (c.w || 1) === w.v, run: () => set(c.id, { w: w.v }) })) }, i > 0 && { label: '往前移', icon: 'arrow-left', run: () => shift(c, -1) }, i < cards.length - 1 && { label: '往後移', icon: 'arrow-right', run: () => shift(c, 1) }, '-', { label: '拿掉', icon: 'x', danger: true, run: () => remove(c) }].filter(Boolean)); };
  if (!items.length && !view.opts?.cards) return empty;
  return html`<div class=${cx('mv-ds', auto && 'is-auto', edit && 'is-edit')}><header class="mv-bar"><span class="mv-ds-n">${items.length} 筆資料</span><span class="sp" />${!readonly && (edit ? html`<${Btn} size="s" icon="plus" onClick=${(e) => addMenu(e, source, items, add)}>加一張</${Btn}><${Btn} size="s" onClick=${() => setEdit(false)}>完成</${Btn}>` : html`<${Btn} kind="plain" size="s" icon="sliders" onClick=${() => setEdit(true)}>調整</${Btn}>`)}</header>
    <div class=${cx('mv-ds-g', narrow && 'is-narrow')} ref=${box} data-list="cards" data-axis="grid">${cards.map((c, i) => html`<section key=${c.id} data-id=${c.id} class=${cx('mv-ds-c', 'k-' + c.kind)} style=${{ '--w': Math.min(c.w || 1, narrow ? 2 : 4) }} onContextMenu=${readonly ? undefined : (e) => cardMenu(e, c, i)}>${edit && html`<div class="mv-ds-e"><button type="button" class="mv-ds-h" data-handle aria-label="拖曳換位置"><${Icon} n="dots-six" /></button><span class="sp" /><${IconBtn} n="dots-three" size="s" label="修改這一張" onClick=${(e) => cardMenu(e, c, i)} /></div>`}<${Body} p=${p} card=${c} /></section>`)}</div>
    ${!cards.length && html`<p class="vw-hint mv-ds-0">一張都沒有。按「加一張」放數字或圖。</p>`}</div>`;
}

function addMenu(e, source, items, add) {
  const nums = numbers(source), groups = groupables(source), days = dates(source), { rows, fields } = plainRows(source, items), tips = autoChart(rows, fields).filter((s) => !['stat', 'ring'].includes(s.chart)).slice(0, 6);
  menu(e, [{ label: '數字', icon: 'hash', sub: [...Object.entries(SIMPLE).filter(([k]) => k === 'count' || (source.stateField && (k !== 'late' || dueOf(source)))).map(([agg, label]) => ({ label, run: () => add({ kind: 'stat', agg }) })), ...nums.map((f) => ({ label: `${f.name}加總`, icon: fieldIcon(f), run: () => add({ kind: 'stat', agg: 'sum', field: f.id }) }))] },
    groups.length > 0 && { label: '各有多少', icon: 'chart-bar', sub: groups.map((f) => ({ label: `各${f.name}`, icon: fieldIcon(f), run: () => add({ kind: 'chart', x: f.id, type: 'hbar' }) })) }, days.length > 0 && { label: '隨時間變', icon: 'chart-line', sub: days.map((f) => ({ label: f.name, icon: fieldIcon(f), run: () => add({ kind: 'chart', x: f.id, type: 'line' }) })) },
    { label: '清單', icon: 'list', sub: Object.entries(LISTS).filter(([k]) => k === 'recent' || dueOf(source)).map(([pick, label]) => ({ label, run: () => add({ kind: 'list', pick }) })) }, tips.length > 0 && '-', ...tips.map((s) => ({ label: s.title || s.name, icon: s.icon, hint: s.name, run: () => add({ kind: 'auto', chart: s.chart }) }))].filter(Boolean), { title: '加一張', width: 260 });
}

// ---------- 一張卡片 ----------
function Body({ p, card }) {
  const { source, items, today } = p, first = settings.get('week.first', 1);
  if (card.kind === 'stat') { const s = statCard(source, items, card, today); return html`<div class=${cx('mv-ds-s', s.alert && 'is-alert')}><${StatTile} label=${s.label} value=${s.value} unit=${s.unit} format=${s.format} hint=${s.hint} onClick=${s.list?.length ? () => drill(p, s.label, s.list) : undefined} /></div>`; }
  if (card.kind === 'list') return html`<${ListCard} p=${p} card=${card} />`;
  if (card.kind === 'auto') return html`<${AutoCard} p=${p} card=${card} />`;
  return html`<${ChartCard} p=${p} card=${card} first=${first} />`;
}
function ChartCard({ p, card, first }) {
  const { source, items, today } = p, c = useMemo(() => chartCard(source, items, card, { today, weekStart: first }), [source, items, card, today, first]), pick = (d) => { const g = c.groups.find((x) => x.id === d.id || x.name === (d.name ?? d.label)) || c.groups[d.index]; if (g?.items.length) drill(p, g.name, g.items); };
  if (!c) return html`<p class="vw-hint">這張圖看的欄位已經刪掉了。從「調整」改成別的欄位。</p>`;
  const same = { title: c.title, unit: c.unit, format: c.format, height: 220, onPick: pick, empty: '還沒有資料' };
  if (c.series) return html`<${BarChart} ...${same} stacked data=${c.rows} x="name" series=${c.series.map((s) => ({ key: s.key, name: s.name, color: s.color ? paintOf(s.color) : undefined }))} />`;
  if (card.type === 'donut') return html`<${DonutChart} ...${same} sort="none" data=${c.groups.filter((g) => g.value).map((g) => ({ name: g.name, value: g.value, color: g.color ? paintOf(g.color) : undefined }))} />`;
  if (card.type === 'line' && c.by) return html`<${LineChart} ...${same} area zero data=${c.groups.map((g) => ({ date: g.date, 數量: g.value }))} x="date" y="數量" />`;
  return html`<${BarChart} ...${same} direction=${card.type === 'bar' ? 'vertical' : 'horizontal'} height=${card.type === 'bar' ? 220 : Math.max(120, Math.min(c.groups.length, 12) * 36 + 28)} limit=${c.by ? undefined : 12} data=${c.groups.map((g) => ({ name: g.name, 數量: g.value }))} x="name" y="數量" colorOf=${c.groups.some((g) => g.color) ? (d) => { const g = c.groups.find((x) => x.name === d.label); return g?.color ? paintOf(g.color) : undefined; } : undefined} />`;
}
function AutoCard({ p, card }) {
  const s = useMemo(() => { const { rows, fields } = plainRows(p.source, p.items); return autoChart(rows, fields).find((x) => x.chart === card.chart); }, [p.source, p.items, card.chart]);
  return s ? html`<${Chart} type=${s.chart} ...${s.props} title=${card.title || s.props.title} height=${240} />` : html`<p class="vw-hint">現在的資料畫不出這種圖。</p>`;
}
function ListCard({ p, card }) {
  const { source, today } = p, list = useMemo(() => listCard(source, p.items, card, today), [source, p.items, card, today]), tick = useMemo(() => tickOf(source), [source]), due = dueOf(source), title = card.title || LISTS[card.pick];
  return html`<header><h3>${title}</h3>${list.length > 6 && html`<${Btn} kind="plain" size="s" onClick=${() => drill(p, title, list)}>全部 ${list.length} 筆</${Btn}>`}</header><div class="mv-irs">${list.slice(0, 6).map((o) => { const d = due && card.pick !== 'recent' && source.get(o, due.id), day = d && dateOf(d.end || d.start || d); return html`<${ItemRow} key=${o.id} p=${p} item=${o} tick=${tick} end=${day && html`<span class=${cx('mv-ds-d', day < today && 'is-late')}>${fmtRelDay(day)}</span>`} />`; })}${!list.length && html`<p class="vw-hint">${card.pick === 'late' ? '沒有過期的。' : card.pick === 'soon' ? '兩週內沒有要到期的。' : '還沒有資料。'}</p>`}</div>`;
}

/** 點數字或圖的一段：列出是哪幾筆 */
const drill = (p, title, list) => sheet(({ close }) => html`<${Drill} p=${p} ids=${list.map((o) => o.id)} close=${close} />`, { title: `${title}・${list.length} 筆` });
function Drill({ p, ids, close }) {
  const source = p.source.again?.() || p.source, list = ids.map((id) => source.item(id)).filter(Boolean), [n, more] = useMore(list.length, 40), live = { ...p, source, open: (o) => { close(); p.open(o); } };
  return html`<div class="mv-irs">${list.slice(0, n).map((o) => html`<${ItemRow} key=${o.id} p=${live} item=${o} tick=${tickOf(source)} tone=${null} />`)}${n < list.length && html`<i ref=${more} />`}</div>`;
}

/** 改一張卡片 */
function CardForm({ source, card, onSet, close }) {
  const [c, setC] = useState(card), put = (part) => { setC((o) => ({ ...o, ...part })); onSet(part); }, nums = numbers(source), xs = [...groupables(source), ...dates(source)], isDate = dates(source).some((f) => f.id === c.x), pick = (label, value, options, onChange) => html`<${Field} label=${label} row><${Select} size="s" label=${label} value=${value ?? ''} options=${options} onChange=${onChange} /></${Field}>`;
  const kinds = c.split ? ['stacked'] : isDate ? ['bar', 'line'] : ['hbar', 'bar', 'donut'];
  return html`<div class="vw-panel"><header><h3>修改這一張</h3><${IconBtn} n="x" size="s" label="關閉" onClick=${close} /></header><div class="vw-set"><${Field} label="標題" row><${Input} value=${c.title || ''} placeholder="自動" onInput=${(title) => put({ title })} /></${Field}>
    ${c.kind === 'stat' && html`${pick('算什麼', c.field ? 'f:' + c.field : c.agg, [...Object.entries(SIMPLE).filter(([k]) => k === 'count' || source.stateField).map(([v, label]) => ({ v, label })), ...nums.map((f) => ({ v: 'f:' + f.id, label: f.name, icon: fieldIcon(f) }))], (v) => put(v.startsWith('f:') ? { field: v.slice(2), agg: AGGS[c.agg] ? c.agg : 'sum' } : { agg: v, field: null }))}${c.field && pick('怎麼算', c.agg, Object.entries(AGGS).map(([v, label]) => ({ v, label })), (agg) => put({ agg }))}`}
    ${c.kind === 'list' && pick('列哪些', c.pick, Object.entries(LISTS).map(([v, label]) => ({ v, label })), (v) => put({ pick: v }))}
    ${c.kind === 'chart' && html`${pick('照什麼分', c.x, asOptions(xs), (x) => { const d = dates(source).some((f) => f.id === x); put({ x, by: null, type: c.split ? 'stacked' : d ? 'bar' : 'hbar' }); })}${isDate && pick('多久一格', c.by || '', [{ v: '', label: '自動' }, { v: 'day', label: '每天' }, { v: 'week', label: '每週' }, { v: 'month', label: '每月' }], (by) => put({ by: by || null }))}${pick('看多少', c.y || '', [{ v: '', label: '有幾筆' }, ...asOptions(nums)], (y) => put({ y: y || null }))}${c.y && pick('怎麼算', c.agg || 'sum', Object.entries(AGGS).map(([v, label]) => ({ v, label })), (agg) => put({ agg }))}${pick('再分顏色', c.split || '', [{ v: '', label: '不分' }, ...asOptions(groupables(source).filter((f) => f.id !== c.x))], (split) => put({ split: split || null, type: split ? 'stacked' : isDate ? 'bar' : 'hbar' }))}
      ${kinds.length > 1 && html`<${Field} label="畫成"><${Options} value=${kinds.includes(c.type) ? c.type : kinds[0]} cols=${kinds.length} options=${kinds.map((k) => ({ v: k, label: TYPES[k][0], icon: TYPES[k][1] }))} onChange=${(type) => put({ type })} /></${Field}>`}`}</div></div>`;
}
