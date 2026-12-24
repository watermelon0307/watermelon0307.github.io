// 工具列：搜尋、篩選、排序、分組、欄位、視圖設定。每個面板都是改 view 的一小塊，改了馬上看得到。
import { html, useState, useRef, useEffect } from '../core/lib.mjs';
import { Icon, IconBtn, Btn, Input, Search, Seg, Toggle, Select, DateField, cx, popover, menu, useSort, moveIn, isPhone } from '../core/ui.mjs';
import { fieldIcon, kindOf, isDate, optionOf, dateText, hasOptions } from './fields.mjs';
import { opsOf, opInfo, newRule, ruleReady, countRules, UNITS, groupItems } from './filter.mjs';
import { viewInfo } from './registry.mjs';
import { TITLE, live } from './source.mjs';
import { Tag, Linked, editValue } from './cell.mjs';
import { editField, addField, canFields } from './form.mjs';

const fieldOpts = (l) => l.map((f) => ({ v: f.id, label: f.name, icon: fieldIcon(f) }));
export const pickField = (anchor, fields, title) => new Promise((ok) => menu(anchor, fields.map((f) => ({ label: f.name, icon: fieldIcon(f), run: () => ok(f) })), { title }).then(() => setTimeout(() => ok(null), 50)));

// ── 篩選 ──
export function ruleText(source, r) {
  if (r.rules) return `${countRules(r)} 個條件`; const f = source.field(r.field); if (!f) return ''; const o = opInfo(f, r.op); if (!o.args) return `${f.name} ${o.name}`; if (!ruleReady(f, r)) return `${f.name} ${o.name}…`;
  const v = o.input === 'options' ? [].concat(r.value).map((x) => (f.options ? optionOf(f, x)?.name || x : '#' + x)).join('、') : o.input === 'objects' ? [].concat(r.value).map(source.label).join('、') : o.input === 'date' ? [].concat(r.value).map((x) => dateText(x)).join(' – ') : o.input === 'days' ? '' : [].concat(r.value).join(' – '); return o.input === 'days' ? `${f.name} ${o.name.replace('幾天', r.value + ' 天')}` : `${f.name} ${o.name} ${v}`;
}
function RuleValue({ f, r, source, put }) {
  const o = opInfo(f, r.op), v = r.value; if (!o.args) return null;
  if (o.input === 'options') { const list = f.options || [...new Set(source.items.flatMap((x) => source.get(x, f.id) || []))].map((x) => ({ id: x, name: '#' + x })), has = (id) => [].concat(v || []).includes(id); return html`<button type="button" class="vw-rv" onClick=${(e) => popover(e.currentTarget, () => html`<${Choices} list=${list} v=${[].concat(v || [])} onChange=${put} dot=${f.type === 'status'} />`, { width: 240 })}>${[].concat(v || []).length ? list.filter((x) => has(x.id)).map((x) => html`<${Tag} key=${x.id} o=${x} dot=${f.type === 'status'} />`) : html`<span class="vw-dim">選幾個</span>`}</button>`; }
  if (o.input === 'objects') { const ids = [].concat(v || []); return html`<button type="button" class="vw-rv" onClick=${(e) => editValue(e.currentTarget, { f: { ...f, relation: { ...f.relation, many: true }, many: true }, v: ids, source, onChange: (x) => put([].concat(x || [])) })}>${ids.length ? ids.map((id) => html`<${Linked} key=${id} id=${id} />`) : html`<span class="vw-dim">選幾個</span>`}</button>`; }
  if (o.input === 'date') { if (o.args === 2) return html`<div class="vw-two">${[0, 1].map((i) => html`<${DateField} key=${i} size="s" clear=${false} value=${v?.[i]} onChange=${(d) => { const n = Array.isArray(v) ? [...v] : ['', '']; n[i] = d; put(n); }} placeholder=${i ? '到' : '從'} />`)}</div>`; return html`<${DateField} size="s" clear=${false} value=${Array.isArray(v) ? v[0] : v} onChange=${put} />`; }
  if (o.input === 'days') return html`<${Input} inputmode="numeric" value=${v ?? ''} onInput=${(x) => put(x.replace(/\D/g, ''))} aria-label="幾天" end=${html`<small>天</small>`} />`; if (o.args === 2) return html`<div class="vw-two">${[0, 1].map((i) => html`<${Input} key=${i} inputmode="decimal" value=${v?.[i] ?? ''} aria-label=${i ? '到' : '從'} placeholder=${i ? '到' : '從'} onInput=${(x) => { const n = Array.isArray(v) ? [...v] : ['', '']; n[i] = x; put(n); }} />`)}</div>`;
  return html`<${Input} inputmode=${kindOf(f) === 'number' ? 'decimal' : undefined} value=${Array.isArray(v) ? '' : v ?? ''} onInput=${put} placeholder="打幾個字" aria-label="條件的值" />`;
}
function Choices({ list, v: v0, onChange, dot }) { const [v, set] = useState(v0); return html`<div class="vw-ed"><div class="vw-ops">${list.map((o) => html`<div key=${o.id} class="vw-op"><button type="button" role="checkbox" aria-checked=${v.includes(o.id)} onClick=${() => { const n = v.includes(o.id) ? v.filter((x) => x !== o.id) : [...v, o.id]; set(n); onChange(n); }}><${Tag} o=${o} dot=${dot} />${v.includes(o.id) && html`<${Icon} n="check" />`}</button></div>`)}${!list.length && html`<p class="vw-none">還沒有選項</p>`}</div></div>`; }
function Rules({ g, put, source, deep }) {
  const set = (i, r) => put({ ...g, rules: r ? g.rules.map((x, k) => (k === i ? r : x)) : g.rules.filter((_, k) => k !== i) });
  return html`<div class=${cx('vw-rules', deep && 'is-deep')}>${g.rules.map((r, i) => { const f = !r.rules && source.field(r.field), lead = i === 0 ? '當' : g.op === 'or' ? '或' : '而且'; return html`<div key=${i} class=${cx('vw-rule', r.rules && 'is-group')}>${i === 1 ? html`<button type="button" class="vw-rule-l is-btn" title="換成「而且」或「或」" onClick=${() => put({ ...g, op: g.op === 'or' ? 'and' : 'or' })}>${lead}<${Icon} n="chevrons-up-down" /></button>` : html`<span class="vw-rule-l">${lead}</span>`}
    ${r.rules ? html`<${Rules} g=${r} source=${source} deep put=${(n) => set(i, n.rules.length ? n : null)} />` : f ? html`<div class="vw-rule-b"><${Select} size="s" label="欄位" value=${f.id} options=${fieldOpts(source.fields)} onChange=${(id) => set(i, newRule(source.field(id)))} /><${Select} size="s" label="條件" value=${opInfo(f, r.op).op} options=${opsOf(f).map((o) => ({ v: o.op, label: o.name }))} onChange=${(op) => { const a = opInfo(f, r.op), b = opInfo(f, op); set(i, { ...r, op, value: a.input === b.input && a.args === b.args ? r.value : b.input === 'options' || b.input === 'objects' ? [] : b.input === 'days' ? '7' : '' }); }} /><${RuleValue} f=${f} r=${r} source=${source} put=${(value) => set(i, { ...r, value })} /></div>` : html`<span class="vw-dim">這個欄位刪掉了</span>`}
    <${IconBtn} n="x" size="s" label="拿掉這個條件" onClick=${() => set(i, null)} /></div>`; })}
    <div class="vw-row"><${Btn} size="s" kind="plain" icon="plus" onClick=${async (e) => { const f = await pickField(e.currentTarget, source.fields, '用哪個欄位篩選'); if (f) put({ ...g, rules: [...g.rules, newRule(f)] }); }}>加條件</${Btn}>${!deep && g.rules.length > 0 && html`<${Btn} size="s" kind="plain" icon="group" onClick=${() => put({ ...g, rules: [...g.rules, { op: g.op === 'or' ? 'and' : 'or', rules: [newRule(source.fields[0])] }] })}>加一組</${Btn}>`}<span class="sp" />${!deep && g.rules.length > 0 && html`<${Btn} size="s" kind="plain" onClick=${() => put({ op: 'and', rules: [] })}>全部清掉</${Btn}>`}</div></div>`;
}
// 面板裡改的東西先放自己這裡，畫面才不會等存檔；存檔由呼叫端決定
const useDraft = (view, onView) => { const [v, set] = useState(view); return [v, (p) => { set((x) => ({ ...x, ...p })); onView(p); }]; };
export function FilterBox({ source: s0, view, onView }) { const source = live(s0), [v, put] = useDraft(view, onView), g = v.filter?.rules ? v.filter : { op: 'and', rules: [] }; return html`<div class="vw-box"><h3>篩選</h3>${!g.rules.length && html`<p class="vw-none">只看符合條件的。條件可以加好幾個。</p>`}<${Rules} g=${g} source=${source} put=${(filter) => put({ filter })} /></div>`; }

// ── 排序 ──
export function SortBox({ source: s0, view, onView }) {
  const source = live(s0), [v, put] = useDraft(view, onView), s = v.sort || [], r = useRef(); useSort(r, { handle: '.vw-grip', onSort: ({ id, index }) => put({ sort: moveIn(s, id, index, 'field') }) }); const words = (f) => (kindOf(f) === 'number' ? ['小到大', '大到小'] : isDate(f) ? ['舊到新', '新到舊'] : hasOptions(f) ? ['照順序', '倒過來'] : f.type === 'check' ? ['有勾的先', '沒勾的先'] : ['A 到 Z', 'Z 到 A']);
  return html`<div class="vw-box"><h3>排序</h3>${!s.length && html`<p class="vw-none">沒有排序時，照你拖的順序。</p>`}<div ref=${r} data-list="s">${s.map((x) => { const f = source.field(x.field); return f && html`<div key=${x.field} data-id=${x.field} class="vw-rule"><span class="vw-grip"><${Icon} n="grip-vertical" /></span><span class="vw-rule-n"><${Icon} n=${fieldIcon(f)} />${f.name}</span><${Seg} size="s" label="順序" value=${x.dir || 'asc'} options=${['asc', 'desc'].map((d, i) => ({ v: d, label: words(f)[i] }))} onChange=${(dir) => put({ sort: s.map((y) => (y.field === x.field ? { ...y, dir } : y)) })} /><${IconBtn} n="x" size="s" label="不照這個排" onClick=${() => put({ sort: s.filter((y) => y.field !== x.field) })} /></div>`; })}</div>
    <div class="vw-row"><${Btn} size="s" kind="plain" icon="plus" onClick=${async (e) => { const f = await pickField(e.currentTarget, source.fields.filter((x) => !s.some((y) => y.field === x.id)), '照什麼排'); if (f) put({ sort: [...s, { field: f.id, dir: isDate(f) && !f.future ? 'desc' : 'asc' }] }); }}>${s.length ? '一樣的時候再照…' : '選一個欄位'}</${Btn}></div></div>`;
}

// ── 分組 ──
export const groupables = (source) => source.fields.filter((f) => !['longtext', 'json', 'image', 'file', 'color', 'url', 'email', 'phone', 'location', 'time'].includes(f.type) && f.id !== TITLE);
export function GroupBox({ source: s0, view, onView }) {
  const source = live(s0), [v, put] = useDraft(view, onView), f = source.field(v.group), o = v.opts || {}, opt = (p) => put({ opts: { ...o, ...p } }), r = useRef(), gs = f ? groupItems(source, source.items, f.id, { ...o, hideEmpty: false }) || [] : [], must = viewInfo(view.type).needs?.includes('group');
  useSort(r, { handle: '.vw-grip', onSort: ({ id, index }) => opt({ groupOrder: moveIn(gs.filter((g) => g.id !== '').map((g) => String(g.id)), id, index) }) });
  return html`<div class="vw-box"><h3>分組</h3><${Select} label="照什麼分組" value=${v.group || null} options=${[...(must ? [] : [{ v: null, label: '不分組' }]), ...fieldOpts(groupables(source))]} onChange=${(g) => put({ group: g, opts: { ...o, groupUnit: undefined, groupOrder: undefined, closed: undefined } })} />
    ${f && isDate(f) && html`<${Seg} block size="s" label="多久一組" value=${o.groupUnit || (f.future || f.id === 'due' ? 'rel' : 'month')} options=${UNITS.map(([v2, label]) => ({ v: v2, label }))} onChange=${(groupUnit) => opt({ groupUnit })} />`}${f && html`<div class="vw-fe-sw"><label><span>沒有資料的組先不顯示</span><${Toggle} on=${o.hideEmpty ?? (isDate(f) && (o.groupUnit || (f.future ? 'rel' : '')) === 'rel')} label="沒有資料的組先不顯示" onChange=${(hideEmpty) => opt({ hideEmpty })} /></label></div>`}
    ${f && !isDate(f) && kindOf(f) !== 'number' && gs.length > 1 && html`<div class="vw-glist" ref=${r} data-list="g">${gs.filter((g) => g.id !== '').slice(0, 40).map((g) => html`<div key=${g.id} data-id=${g.id} class="vw-rule"><span class="vw-grip"><${Icon} n="grip-vertical" /></span><span class="vw-rule-n"><${Tag} o=${g} dot=${f.type === 'status'} /></span><small>${g.items.length}</small></div>`)}</div>`}</div>`;
}

// ── 要看哪些欄位 ──
export function FieldsBox({ source: s0, view, onView }) {
  const source = live(s0), [v, put] = useDraft(view, onView), show = (v.show || []).filter((id) => source.field(id)), rest = source.fields.filter((f) => f.id !== TITLE && !show.includes(f.id)), r = useRef(), can = canFields(source); useSort(r, { handle: '.vw-grip', onSort: ({ id, index }) => put({ show: moveIn(show, id, index) }) });
  const line = (f, on) => html`<div key=${f.id} data-id=${on ? f.id : undefined} class=${cx('vw-rule', !on && 'is-off')}><span class="vw-grip">${on && html`<${Icon} n="grip-vertical" />`}</span><button type="button" class="vw-rule-n" disabled=${!can} onClick=${(e) => can && editField(e.currentTarget, source, f)}><${Icon} n=${fieldIcon(f)} />${f.name}</button><${IconBtn} n=${on ? 'eye' : 'eye-off'} size="s" label=${on ? `不看「${f.name}」` : `看「${f.name}」`} onClick=${() => put({ show: on ? show.filter((x) => x !== f.id) : [...show, f.id] })} /></div>`;
  return html`<div class="vw-box"><h3>要看哪些欄位</h3><div ref=${r} data-list="f">${show.map((id) => line(source.field(id), true))}</div>${rest.length > 0 && html`<h4><span>先收起來的</span><button type="button" class="vw-lnk" onClick=${() => put({ show: [...show, ...rest.map((f) => f.id)] })}>全部顯示</button></h4><div>${rest.map((f) => line(f, false))}</div>`}${can && html`<div class="vw-row"><${Btn} size="s" kind="plain" icon="plus" onClick=${async (e) => { const f = await addField(e.currentTarget, source); if (f) put({ show: [...show, f.id] }); }}>加一個欄位</${Btn}></div>`}</div>`;
}

// ── 這個視圖自己的設定 ──
export const canUse = (source, o) => source.fields.filter((f) => (o.types ? o.types.includes(f.type) : true) && (o.kinds ? o.kinds.includes(kindOf(f)) : true) && f.id !== TITLE);
export function LayoutBox({ source: s0, view, onView, extra }) {
  const source = live(s0), [v, put] = useDraft(view, onView), info = viewInfo(v.type), val = (o) => (o.top ? v[o.id] : v.opts?.[o.id]) ?? o.def, set = (o, x) => put(o.top ? { [o.id]: x } : { opts: { ...v.opts, [o.id]: x } });
  return html`<div class="vw-box"><h3>${info.name}的設定</h3>${info.options.map((o) => html`<div key=${o.id} class="vw-opt"><span>${o.name}</span>${o.type === 'toggle' ? html`<${Toggle} on=${val(o)} label=${o.name} onChange=${(x) => set(o, x)} />` : o.type === 'seg' ? html`<${Seg} size="s" label=${o.name} value=${val(o)} options=${o.options} onChange=${(x) => set(o, x)} />` : html`<${Select} size="s" label=${o.name} value=${val(o) || null} placeholder=${o.none || '選一個'} options=${[...(o.none ? [{ v: null, label: o.none }] : []), ...fieldOpts(canUse(source, o))]} onChange=${(x) => set(o, x)} />`}</div>`)}${extra}</div>`;
}

// ── 條件標籤列：現在篩了什麼、怎麼排 ──
export function Chips({ source, view, onView }) {
  const rules = (view.filter?.rules || []).filter((r) => r.rules || source.field(r.field)), sort = (view.sort || []).filter((s) => source.field(s.field)); if (!rules.length && !sort.length) return null; const drop = (i) => onView({ filter: { ...view.filter, rules: view.filter.rules.filter((r) => r !== rules[i]) } });
  return html`<div class="vw-chips">${rules.map((r, i) => html`<span key=${i} class="vw-chip"><button type="button" onClick=${(e) => popover(e.currentTarget, () => html`<${FilterBox} source=${source} view=${view} onView=${onView} />`, { width: 440 })}><${Icon} n="list-filter" /><span>${ruleText(source, r)}</span></button><button type="button" aria-label="拿掉這個條件" onClick=${() => drop(i)}><${Icon} n="x" /></button></span>`)}
    ${sort.map((s) => html`<span key=${'s' + s.field} class="vw-chip"><button type="button" title="換方向" onClick=${() => onView({ sort: view.sort.map((x) => (x.field === s.field ? { ...x, dir: x.dir === 'desc' ? 'asc' : 'desc' } : x)) })}><${Icon} n=${s.dir === 'desc' ? 'arrow-down' : 'arrow-up'} /><span>${source.field(s.field).name}</span></button><button type="button" aria-label="不照這個排" onClick=${() => onView({ sort: view.sort.filter((x) => x.field !== s.field) })}><${Icon} n="x" /></button></span>`)}</div>`;
}

/** 右邊那一排按鈕。放不下的收進 ⋯ */
export function Toolbar({ source, view, onView, query, setQuery, onAdd, size, more = [], compact }) {
  const info = viewInfo(view.type), use = new Set(info.use), [find, setFind] = useState(false), nf = countRules(view.filter), ns = (view.sort || []).length, box = (C, width) => (e) => popover(e.currentTarget || e, () => html`<${C} source=${source} view=${view} onView=${onView} />`, { width, cls: 'vw-pop' }), r = useRef();
  const tools = [{ id: 'filter', n: 'list-filter', label: '篩選', badge: nf, on: nf > 0, box: [FilterBox, 440] }, use.has('sort') && { id: 'sort', n: 'arrow-up-down', label: '排序', on: ns > 0, box: [SortBox, 380] }, use.has('group') && { id: 'group', n: 'rows-3', label: '分組', on: !!view.group && !info.needs?.includes('group'), box: [GroupBox, 320] }, use.has('show') && { id: 'show', n: 'eye', label: '欄位', box: [FieldsBox, 320] }, info.options.length > 0 && { id: 'layout', n: 'settings-2', label: `${info.name}的設定`, box: [LayoutBox, 340] }].filter(Boolean);
  useEffect(() => { if (find) r.current?.focus(); }, [find]); const small = size === 'narrow', open = find || !!query, back = useRef();
  return html`<div class=${cx('vw-tools', open && 'is-find')} ref=${back}>${open ? html`<div class="vw-find"><${Search} value=${query} inputRef=${r} onInput=${setQuery} placeholder=${`在「${source.name}」裡找`} onBlur=${() => { if (!query) setFind(false); }} onKeyDown=${(e) => { if (e.key === 'Escape') { setQuery(''); setFind(false); } }} /></div>` : html`<${IconBtn} n="search" label="搜尋" onClick=${() => setFind(true)} />`}
    ${!small && !compact && tools.map((t) => html`<${IconBtn} key=${t.id} n=${t.n} label=${t.label} badge=${t.badge} on=${t.on || undefined} onClick=${box(...t.box)} />`)}
    ${(small || compact || more.length > 0) && html`<${IconBtn} n="ellipsis" label="更多" badge=${(small || compact) && nf ? nf : undefined} onClick=${(e) => { const at = e.currentTarget; menu(at, [...(small || compact ? tools.map((t) => ({ label: t.label, icon: t.n, hint: t.id === 'filter' && nf ? `${nf} 個條件` : undefined, run: () => setTimeout(() => box(...t.box)(at), isPhone.peek() ? 260 : 0) })) : []), (small || compact) && more.length ? '-' : null, ...more]); }} />`}
    ${onAdd && html`<${Btn} kind=${small ? 'soft' : 'primary'} size=${compact ? 's' : 'm'} icon="plus" class="vw-add" aria-label="新增一筆" onClick=${() => onAdd()}>${small || compact ? null : '新增'}</${Btn}>`}</div>`;
}
