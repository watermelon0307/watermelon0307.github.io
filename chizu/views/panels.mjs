// 篩選、排序、顯示三個面板。live 是一個 signal，裝著最新的 { source, view, patch }：面板開著的時候改了東西，內容會跟著變。
import { html, useRef } from '../core/lib.mjs';
import { cx, Icon, IconBtn, Btn, Input, Seg, Select, Stepper, Field, DateField, TimeField, Toggle, useSort, moveIn } from '../core/ui.mjs';
import { iconFor, typeInfo } from './fields.mjs';
import { opsFor, opInfo, familyOf } from './filter.mjs';
import { sortWords, editField } from './fieldedit.mjs';
import { Value, editValue } from './cell.mjs';
import { shownFields } from './source.mjs';
import { NEEDS, viewInfo } from './registry.mjs';

const fieldOpts = (list) => list.map((f) => ({ v: f.id, label: f.name, icon: iconFor(f) }));
const firstRule = (source) => { const f = source.stateField || source.fields.find((x) => !x.main && ['option', 'date', 'check'].includes(typeInfo(x.type).family) && !x.hidden) || source.fields[0]; return { field: f.id, op: opsFor(f, source)[0].id }; };

// ---------- 篩選 ----------
export function FilterPanel({ live, close }) {
  const { source, view, patch } = live.value, filter = view.filter?.rules ? view.filter : { op: 'and', rules: [] }, set = (f) => patch({ filter: f });
  return html`<div class="vw-panel"><header><h3>篩選</h3>${filter.rules.length > 0 && html`<${Btn} kind="plain" size="s" onClick=${() => set({ op: 'and', rules: [] })}>全部清除</${Btn}>`}</header><${Rules} source=${source} node=${filter} onChange=${set} depth=${0} />${!filter.rules.length && html`<p class="vw-hint">只看符合條件的，例如「狀態是進行中」「期限在接下來 7 天」。</p>`}<footer class="vw-foot is-phone"><${Btn} block onClick=${() => close()}>完成</${Btn}></footer></div>`;
}
function Rules({ source, node, onChange, depth }) {
  const put = (i, r) => onChange({ ...node, rules: node.rules.map((x, k) => (k === i ? r : x)) }), drop = (i) => onChange({ ...node, rules: node.rules.filter((_, k) => k !== i) });
  return html`<div class=${cx('vw-rules', depth && 'is-in')}>${node.rules.length > 1 && html`<${Seg} size="s" value=${node.op || 'and'} onChange=${(op) => onChange({ ...node, op })} options=${[{ v: 'and', label: '全部都要符合' }, { v: 'or', label: '符合一項就好' }]} label="條件之間" />`}
    ${node.rules.map((r, i) => (r.rules ? html`<div class="vw-group" key=${i}><${Rules} source=${source} node=${r} depth=${depth + 1} onChange=${(x) => put(i, x)} /><${IconBtn} n="x" size="s" label="拿掉這一組" onClick=${() => drop(i)} /></div>` : html`<${Rule} key=${i} source=${source} rule=${r} onChange=${(x) => put(i, x)} onDrop=${() => drop(i)} />`))}
    <div class="vw-add"><${Btn} kind="plain" size="s" icon="plus" onClick=${() => onChange({ ...node, rules: [...node.rules, firstRule(source)] })}>加條件</${Btn}>${depth < 2 && node.rules.length > 0 && html`<${Btn} kind="plain" size="s" icon="group" onClick=${() => onChange({ ...node, rules: [...node.rules, { op: node.op === 'or' ? 'and' : 'or', rules: [firstRule(source)] }] })}>加一組條件</${Btn}>`}</div></div>`;
}
function Rule({ source, rule, onChange, onDrop }) {
  const f = source.fields.find((x) => x.id === rule.field) || source.fields[0], ops = opsFor(f, source), op = opInfo(f, rule.op, source) && ops.some((o) => o.id === rule.op) ? rule.op : ops[0].id, info = ops.find((o) => o.id === op), keep = (next) => { const n = ops.find((o) => o.id === next); return n.input === info.input ? rule.value : n.input === 'days' ? 7 : undefined; };
  return html`<div class="vw-rule"><div><${Select} size="s" label="欄位" value=${f.id} options=${fieldOpts(source.fields)} onChange=${(id) => { const g = source.fields.find((x) => x.id === id); onChange({ field: id, op: opsFor(g, source)[0].id, value: opsFor(g, source)[0].input === 'days' ? 7 : undefined }); }} /><${Select} size="s" label="怎麼比" value=${op} options=${ops.map((o) => ({ v: o.id, label: o.name }))} onChange=${(x) => onChange({ ...rule, op: x, value: keep(x) })} /></div>${info.input && html`<div class="vw-rule-v"><${RuleValue} f=${f} source=${source} input=${info.input} value=${rule.value} onChange=${(value) => onChange({ ...rule, op, value })} /></div>`}<${IconBtn} n="x" size="s" label="拿掉這個條件" onClick=${onDrop} /></div>`;
}
function RuleValue({ f, source, input, value: v, onChange }) {
  const pair = Array.isArray(v) ? v : [null, null], num = (x) => (x === '' || x === '-' ? null : +x);
  if (input === 'text') return html`<${Input} value=${v || ''} onInput=${onChange} placeholder="要找的字" aria-label="要找的字" />`; if (input === 'number') return html`<${Input} value=${v ?? ''} onInput=${(x) => onChange(num(x))} inputmode="decimal" placeholder="數字" aria-label="數字" />`;
  if (input === 'numbers') return html`<${Input} value=${pair[0] ?? ''} onInput=${(x) => onChange([num(x), pair[1]])} inputmode="decimal" aria-label="從" placeholder="從" /><${Input} value=${pair[1] ?? ''} onInput=${(x) => onChange([pair[0], num(x)])} inputmode="decimal" aria-label="到" placeholder="到" />`;
  if (input === 'days') return html`<${Stepper} value=${+v || 7} min=${1} max=${365} unit=" 天" onChange=${onChange} label="幾天" />`; if (input === 'date') return html`<${DateField} size="s" value=${typeof v === 'string' ? v : null} onChange=${onChange} />`; if (input === 'time') return html`<${TimeField} size="s" value=${v} onChange=${onChange} />`;
  if (input === 'dates') return html`<${DateField} size="s" value=${pair[0]} placeholder="從" onChange=${(x) => onChange([x, pair[1]])} /><${DateField} size="s" value=${pair[1]} placeholder="到" onChange=${(x) => onChange([pair[0], x])} />`;
  const as = input === 'options' ? { ...f, type: 'multi' } : { ...f, many: true, relation: { ...f.relation, many: true } }, val = v === undefined || v === null || v === '' ? [] : [].concat(v), fixed = { ...source, editable: () => false };
  return html`<button type="button" class=${cx('cz-sel sz-s', !val.length && 'is-empty')} onClick=${async (e) => { const r = await editValue(e.currentTarget, { field: as, value: val, source: fixed, live: onChange }); if (r !== undefined) onChange(r); }}>${val.length ? html`<${Value} field=${as} value=${val} source=${source} />` : html`<span>選擇</span>`}<${Icon} n="caret-down" class="cz-sel-c" /></button>`;
}

// ---------- 排序 ----------
export function SortPanel({ live, close }) {
  const { source, view, patch } = live.value, sort = view.sort || [], ref = useRef(), set = (s) => patch({ sort: s }), left = source.fields.filter((f) => !sort.some((s) => s.field === f.id) && !['json', 'file', 'image'].includes(f.type));
  useSort(ref, { handle: '.vw-grip', onSort: ({ id, index }) => set(moveIn(sort.map((s) => ({ ...s, id: s.field })), id, index).map(({ id: _, ...s }) => s)) });
  return html`<div class="vw-panel"><header><h3>排序</h3>${sort.length > 0 && html`<${Btn} kind="plain" size="s" onClick=${() => set([])}>清除</${Btn}>`}</header><div class="vw-sorts" data-list="sort" ref=${ref}>${sort.map((s, i) => { const f = source.fields.find((x) => x.id === s.field); if (!f) return null; const [a, d] = sortWords(source, f); return html`<div class="vw-rule" key=${s.field} data-id=${s.field}>${sort.length > 1 && html`<span class="vw-grip" aria-hidden="true"><${Icon} n="grip-vertical" /></span>`}<div><${Select} size="s" label="欄位" value=${s.field} options=${fieldOpts([f, ...left])} onChange=${(field) => set(sort.map((x, k) => (k === i ? { ...x, field } : x)))} /><${Select} size="s" label="方向" value=${s.dir || 'asc'} options=${[{ v: 'asc', label: a }, { v: 'desc', label: d }]} onChange=${(dir) => set(sort.map((x, k) => (k === i ? { ...x, dir } : x)))} /></div><${IconBtn} n="x" size="s" label="拿掉" onClick=${() => set(sort.filter((_, k) => k !== i))} /></div>`; })}</div>
    ${!sort.length && html`<p class="vw-hint">現在照自己排的順序，可以直接拖曳。</p>`}<div class="vw-add"><${Btn} kind="plain" size="s" icon="plus" disabled=${!left.length} onClick=${() => set([...sort, { field: (left.find((f) => f.type === 'date') || left[0]).id, dir: 'asc' }])}>${sort.length ? '再加一個' : '加排序'}</${Btn}></div><footer class="vw-foot is-phone"><${Btn} block onClick=${() => close()}>完成</${Btn}></footer></div>`;
}

// ---------- 顯示：版面、分組、欄位 ----------
const GROUPABLE = ['option', 'options', 'tags', 'refs', 'check', 'date', 'range', 'number'];
const pick = (source, types) => source.fields.filter((f) => types.includes(f.type));
const SIZES = { table: [['s', '緊'], ['m', '適中'], ['l', '高']], list: [['s', '緊'], ['m', '適中']], board: [['s', '窄'], ['m', '適中'], ['l', '寬']], gallery: [['s', '小'], ['m', '中'], ['l', '大']], masonry: [['s', '小'], ['m', '中'], ['l', '大']] };
const RATIOS = [['4/3', '橫的'], ['1/1', '方的'], ['3/4', '直的'], ['16/9', '寬的']];
export function ShowPanel({ live, close }) {
  const { source, view, patch } = live.value, type = view.type, info = viewInfo(type), opt = (p) => patch({ opts: { ...view.opts, ...p } }), one = (label, value, list, on, none) => html`<${Field} label=${label} row><${Select} size="s" label=${label} value=${value ?? ''} options=${[...(none ? [{ v: '', label: none }] : []), ...list]} onChange=${(v) => on(v || null)} /></${Field}>`, group = source.fields.find((f) => f.id === view.group), groupable = source.fields.filter((f) => GROUPABLE.includes(familyOf(f, source)) && !f.main && f.type !== 'autonumber');
  const pics = [...fieldOpts(pick(source, NEEDS.image.types)), ...(source.kind === 'record' ? [{ v: 'cover', label: '封面圖' }] : [])], timed = ['calendar', 'timeline', 'gantt'].includes(type), dates = fieldOpts(pick(source, ['date', 'daterange', 'created']));
  return html`<div class="vw-panel"><header><h3>顯示</h3></header>
    <div class="vw-set">${SIZES[type] && html`<${Field} label=${type === 'table' ? '列高' : type === 'board' ? '欄寬' : type === 'list' ? '疏密' : '卡片大小'} row><${Seg} size="s" value=${view.opts?.size || 'm'} onChange=${(size) => opt({ size })} options=${SIZES[type].map(([v, label]) => ({ v, label }))} /></${Field}>`}
    ${type === 'gallery' && html`<${Field} label="比例" row><${Seg} size="s" value=${view.opts?.ratio || '4/3'} onChange=${(ratio) => opt({ ratio })} options=${RATIOS.map(([v, label]) => ({ v, label }))} /></${Field}>`}${type === 'gallery' && html`<${Field} label="圖片完整顯示" row><${Toggle} on=${view.opts?.fit === 'contain'} label="圖片完整顯示" onChange=${(v) => opt({ fit: v ? 'contain' : 'cover' })} /></${Field}>`}
    ${['board', 'gallery', 'masonry'].includes(type) && pics.length > 0 && one('圖片', view.cover, pics, (cover) => patch({ cover }), '不放圖')}${timed && one('日期', view.date, dates, (date) => patch({ date }))}${timed && source.field(view.date)?.type === 'date' && one('結束', view.end, dates.filter((d) => d.v !== view.date), (end) => patch({ end }), '沒有')}${type === 'map' && one('地點', view.place, fieldOpts(pick(source, ['location'])), (place) => patch({ place }))}
    ${['table', 'list', 'board', 'gallery', 'masonry', 'gantt', 'timeline'].includes(type) && one(type === 'board' ? '分欄' : '分組', view.group, fieldOpts(groupable), (g) => patch({ group: g, opts: { ...view.opts, folded: [], groupOrder: undefined } }), type === 'board' ? null : '不分組')}
    ${group && ['date', 'range'].includes(familyOf(group, source)) && one('怎麼分', view.opts?.by || 'near', [{ v: 'near', label: '今天、明天、這週…' }, { v: 'day', label: '每天' }, { v: 'week', label: '每週' }, { v: 'month', label: '每月' }, { v: 'year', label: '每年' }], (by) => opt({ by: by || 'near' }))}
    ${type === 'board' && one('橫向分組', view.opts?.lane, fieldOpts(groupable.filter((f) => f.id !== view.group)), (lane) => opt({ lane }), '不分')}${info.panel && html`<${info.panel} source=${source} view=${view} patch=${patch} opt=${opt} />`}</div>
    ${!(info.noFields) && html`<${FieldList} source=${source} view=${view} patch=${patch} />`}<footer class="vw-foot is-phone"><${Btn} block onClick=${() => close()}>完成</${Btn}></footer></div>`;
}
/** 要顯示哪些欄位、順序 */
function FieldList({ source, view, patch }) {
  const ref = useRef(), on = shownFields(source, view), off = source.fields.filter((f) => !f.main && !on.some((x) => x.id === f.id)), ids = on.map((f) => f.id), set = (show) => patch({ show });
  useSort(ref, { handle: '.vw-grip', onSort: ({ id, index }) => { const l = ids.filter((x) => x !== id); l.splice(index, 0, id); set(l); } });
  const row = (f, shown) => html`<div class=${cx('vw-fs', !shown && 'is-off')} key=${f.id} data-id=${shown ? f.id : undefined}><span class="vw-grip" aria-hidden="true">${shown && html`<${Icon} n="grip-vertical" />`}</span><button type="button" onClick=${() => source.editable?.(f) && editField(source, f.id, { view, patch })} disabled=${!source.editable?.(f)}><${Icon} n=${iconFor(f)} /><span>${f.name}</span></button><${IconBtn} n=${shown ? 'eye' : 'eye-closed'} size="s" on=${false} label=${shown ? `隱藏「${f.name}」` : `顯示「${f.name}」`} onClick=${() => set(shown ? ids.filter((x) => x !== f.id) : [...ids, f.id])} /></div>`;
  return html`<h4 class="vw-sub">欄位</h4><div class="vw-fss"><div data-list="fields" ref=${ref}>${on.map((f) => row(f, true))}</div>${off.map((f) => row(f, false))}</div>${source.addField && html`<div class="vw-add"><${Btn} kind="plain" size="s" icon="plus" onClick=${() => editField(source, null, { view: { ...view, show: ids }, patch })}>加欄位</${Btn}></div>`}`;
}
