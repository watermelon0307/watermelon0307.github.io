// 清單類：篩選列、批次動作、樹狀圖、等級榜、加權比較、成就徽章
import { html, useMemo, useRef, useState } from '../../../core/lib.mjs';
import { Icon, Btn, Check, Input, Slider, cx, loadCSS, menu, toast, useSort } from '../../../core/ui.mjs';
import { addDays, endOfMonth, startOfMonth, startOfWeek, today } from '../../../core/time.mjs';
import { Nodes, valueOf } from '../../node.mjs';
import { list } from '../../spec.mjs';
import { fieldOf, queryRows, rowView } from '../../scope.mjs';
import { Nothing, Pic, itemOf, num, splitList, srcOf, tap, words } from '../parts.mjs';
import { readTree } from './chance.mjs';

export const css = loadCSS(new URL('./lists.css', import.meta.url).href);
const warn = (e) => toast(e.message, { tone: 'warn' });

// ---------- 篩選列 ----------
const CAN = ['select', 'status', 'multi', 'tags', 'check', 'person', 'relation', 'date', 'daterange'];
const WHEN = [['late', '已經過了'], ['today', '今天'], ['week', '這週'], ['month', '這個月'], ['later', '之後']];
/** 日期選了哪一段 → 條件（頭尾都不含） */
const between = (field, when) => { const t = today(), [a, b] = { late: [null, t], today: [addDays(t, -1), addDays(t, 1)], week: [addDays(startOfWeek(t), -1), addDays(startOfWeek(t), 7)], month: [addDays(startOfMonth(t), -1), addDays(endOfMonth(t), 1)], later: [t, null] }[when]; return { op: 'and', rules: [a && { field, op: 'after', value: a }, b && { field, op: 'before', value: b }].filter(Boolean) }; };
/** 一個欄位可以選什麼 */
function choices(source, f) {
  if (f.options) return f.options.map((o) => ({ v: o.id, label: o.name, tone: o.color })); if (f.type === 'check') return [{ v: 'yes', label: '有打勾' }, { v: 'no', label: '沒打勾' }]; if (f.type === 'date' || f.type === 'daterange') return WHEN.map(([v, label]) => ({ v, label }));
  if (f.type === 'tags') return [...new Set(source.items.flatMap((it) => list(source.get(it, f.id))))].slice(0, 24).map((x) => ({ v: x, label: String(x) })); return [...new Set(source.items.flatMap((it) => list(source.get(it, f.id))))].slice(0, 24).map((id) => ({ v: id, label: source.nameOf?.(id) || '沒有名稱' }));
}
/** 每個欄位選了哪些 → 造物的篩選條件。同一欄之間是「或」，欄和欄之間是「而且」 */
export function rulesOf(source, picked) {
  return Object.entries(picked).filter(([, l]) => l.length).map(([id, l]) => { const f = fieldOf(source, id); if (!f) return null; const one = (x) => (f.type === 'date' || f.type === 'daterange' ? between(id, x) : f.type === 'check' ? { field: id, op: 'eq', value: x === 'yes' } : { field: id, op: 'eq', value: x }); return { op: 'or', rules: l.map(one) }; }).filter(Boolean);
}
const asRules = (f) => (!f || typeof f !== 'object' ? null : f.rules ? f : { op: 'and', rules: Object.entries(f).flatMap(([field, x]) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.entries(x).map(([op, value]) => ({ field, op, value })) : [{ field, value: x }])) });
/** 裡面用同一張表的清單、圖表，都疊上這裡選的條件 */
const narrowed = (nodes, table, rules, search, rt, ctx) => list(nodes).map((n) => { const kids = n.children ? narrowed(n.children, table, rules, search, rt, ctx) : n.children; if (n.data?.table !== table) return kids === n.children ? n : { ...n, children: kids }; const was = asRules(typeof n.data.filter === 'string' ? rt.soft(n.data.filter, ctx, null) : n.data.filter), all = [was, ...rules].filter(Boolean); return { ...n, children: kids, data: { ...n.data, ...(all.length ? { filter: { op: 'and', rules: all } } : null), ...(search ? { search } : null) } }; });
function FilterBar(v) {
  const { p, n, rt, ctx, kids, set, design } = v, source = p.table ? rt.table(p.table) : null, want = list(p.fields), fields = source ? (want.length ? want.map((id) => fieldOf(source, id)) : source.fields).filter((f) => f && CAN.includes(f.type)).slice(0, 8) : [], [picked, setPicked] = useState({}), [open, setOpen] = useState(null), [word, setWord] = useState(''), rules = useMemo(() => (source ? rulesOf(source, picked) : []), [source, picked]), many = rules.length || word.trim();
  if (!source) return html`<div class="gk-fb"><${Nothing} text=${p.table ? '這張表不見了' : '選一張資料表'} icon="list-filter" design=${design} hint="再把用同一張表的清單放進來" />${kids()}</div>`;
  const save = (next) => { setPicked(next); const r = rulesOf(source, next); set(r.length ? { op: 'and', rules: r } : null); }, flip = (id, x) => { const now = picked[id] || []; save({ ...picked, [id]: now.includes(x) ? now.filter((y) => y !== x) : [...now, x] }); }, f = fields.find((x) => x.id === open), hits = many ? queryRows(source, { filter: rules.length ? { op: 'and', rules } : undefined, search: word.trim() || undefined }).items.length : source.items.length;
  const inside = design || !many ? null : narrowed(n.children, p.table, rules, word.trim(), rt, ctx);
  return html`<div class="gk-fb"><div class="gk-fb-h" role="group" aria-label=${v.label || '篩選'}>${p.search !== false && html`<${Input} icon="search" clear value=${word} placeholder="打字找" aria-label="打字找" onInput=${(t) => !design && setWord(t)} />`}<div class="gk-fb-c">${fields.map((x) => { const c = picked[x.id]?.length || 0; return html`<button type="button" key=${x.id} aria-expanded=${open === x.id} class=${cx(c && 'is-on', open === x.id && 'is-open')} onClick=${() => !design && setOpen(open === x.id ? null : x.id)}>${x.name}${c > 0 && html`<b class="num">${c}</b>`}<${Icon} n="chevron-down" /></button>`; })}</div>${f && html`<div class="gk-fb-o" role="group" aria-label=${f.name}>${choices(source, f).map((o) => html`<button type="button" key=${o.v} aria-pressed=${!!picked[f.id]?.includes(o.v)} class=${cx(o.tone && 't-' + o.tone, picked[f.id]?.includes(o.v) && 'is-on')} onClick=${() => flip(f.id, o.v)}>${o.tone && html`<i aria-hidden="true" />`}${o.label}</button>`)}</div>`}${many ? html`<p role="status"><span>符合 ${hits} 筆</span><button type="button" class="gk-quiet" onClick=${() => { save({}); setWord(''); setOpen(null); }}>清掉條件</button></p>` : ''}</div>${inside ? html`<${Nodes} nodes=${inside} ctx=${ctx} />` : kids()}</div>`;
}

// ---------- 批次動作 ----------
function PickList(v) {
  const { p, rows, one, on, fire, set, design } = v, { source, entries } = rows, [chosen, setChosen] = useState([]), ids = entries.map((e) => e.item.id), now = chosen.filter((id) => ids.includes(id)), f = source && p.field ? fieldOf(source, p.field) : null, keep = (l) => { setChosen(l); set(l); }, flip = (id) => keep(now.includes(id) ? now.filter((x) => x !== id) : [...now, id]);
  if (!source) return html`<${Nothing} text=${rows.error || '選一張資料表'} icon="list-checks" design=${design} />`; if (!entries.length) return html`<${Nothing} text=${words(p.empty) || '還沒有資料'} icon="list-checks" />`;
  const change = (value, label) => { try { source.set(now, f.id, value); toast(`${now.length} 筆改成「${label}」`, { undo: !source.memory }); keep([]); } catch (e) { warn(e); } }, t = today();
  const ask = (e) => { if (design) return; const l = f.options ? f.options.map((o) => ({ label: o.name, run: () => change(o.id, o.name) })) : f.type === 'check' ? [['打勾', true], ['不打勾', false]].map(([label, x]) => ({ label, run: () => change(x, label) })) : [['今天', t], ['明天', addDays(t, 1)], ['下週一', addDays(startOfWeek(t), 7)], ['清掉日期', null]].map(([label, x]) => ({ label, run: () => change(x, label) })); menu(e.currentTarget, l, { title: `把 ${now.length} 筆的${f.name}改成` }); };
  const drop = () => { source.remove(now); toast(`刪了 ${now.length} 筆`, { undo: !source.memory }); keep([]); }, act = () => { fire('act', { value: now, count: now.length, items: entries.filter((e) => now.includes(e.item.id)).map((e) => rowView(source, e.item)) }); keep([]); };
  return html`<div class="gk-pk"><header><${Check} on=${now.length === ids.length} half=${now.length > 0 && now.length < ids.length} label="全部選起來" onChange=${() => !design && keep(now.length === ids.length ? [] : ids)} /><span>${now.length ? `選了 ${now.length} 筆` : `一共 ${ids.length} 筆`}</span></header><ul>${entries.map((e, i) => { const o = one(i), on2 = now.includes(e.item.id), title = words(o.p.title) || '沒有名稱', sub = words(o.p.sub); return html`<li key=${e.key} class=${on2 ? 'is-on' : ''}><${Check} on=${on2} label=${`選「${title}」`} onChange=${() => !design && flip(e.item.id)} /><div ...${tap(design ? null : on('click') && !now.length ? () => fire('click', itemOf(o), o.ctx) : () => flip(e.item.id), title)}><b>${title}</b>${sub && html`<small>${sub}</small>`}</div></li>`; })}</ul>
    ${(now.length > 0 || design) && html`<footer role="group" aria-label="對選到的做什麼">${f && html`<${Btn} size="s" icon="pencil" onClick=${ask}>改${f.name}</${Btn}>`}${words(p.action) && html`<${Btn} size="s" onClick=${() => !design && act()}>${words(p.action)}</${Btn}>`}<span class="sp" />${p.del !== false && html`<${Btn} size="s" kind="plain" icon="trash-2" onClick=${() => !design && drop()}>刪除</${Btn}>`}</footer>`}</div>`;
}

// ---------- 樹狀圖 ----------
function OrgChart(v) {
  const { p, n, rows, one, on, fire, design } = v, [shut, setShut] = useState([]), { source } = rows, up = source && ((p.parent && fieldOf(source, p.parent)) || source.fields.find((f) => f.type === 'relation' && (f.relation?.table === n.data.table || source.related?.(f)?.id === source.id)));
  const roots = useMemo(() => {
    if (!n.data) { let k = 0; const make = (l) => l.map((x) => ({ key: 'n' + k++, title: x.name, kids: make(x.kids) })); return make(readTree(p.text)); } if (!source) return [];
    const by = new Map(rows.entries.map((e, i) => { const o = one(i); return [e.item.id, { key: e.item.id, title: words(o.p.title) || '沒有名稱', sub: words(o.p.sub), src: srcOf(o.p.image), o, kids: [] }]; })), top = [], parentOf = (id) => list(up && source.get(source.item(id), up.id))[0];
    for (const [id, x] of by) { const to = parentOf(id), loop = (() => { const seen = new Set([id]); for (let q = to; q; q = by.has(q) ? parentOf(q) : null) { if (seen.has(q)) return true; seen.add(q); } return false; })(); (to && by.has(to) && !loop ? by.get(to).kids : top).push(x); } return top;
  }, [rows.entries, p.text, p.parent, p.title, p.sub]);
  if (!roots.length) return html`<${Nothing} text=${rows.error || '還沒有內容'} icon="network" design=${design} hint="選一張會連到自己的表，或在右邊寫大綱" />`;
  const count = (x) => x.kids.reduce((a, y) => a + 1 + count(y), 0), Branch = ({ x }) => { const closed = shut.includes(x.key), go = on('click') && !design ? () => fire('click', x.o ? itemOf(x.o) : { value: x.title }, x.o?.ctx) : null; return html`<li><div class=${cx('gk-org-c', x.kids.length > 0 && 'has-kids')}><div ...${tap(go, x.title)}>${x.src && html`<${Pic} src=${x.src} alt="" />`}<b>${x.title}</b>${x.sub && html`<small>${x.sub}</small>`}</div>${x.kids.length > 0 && html`<button type="button" aria-expanded=${!closed} aria-label=${closed ? `打開${x.title}下面的 ${count(x)} 個` : `收起${x.title}下面的`} onClick=${() => setShut(closed ? shut.filter((k) => k !== x.key) : [...shut, x.key])}>${closed ? count(x) : html`<${Icon} n="minus" />`}</button>`}</div>${x.kids.length > 0 && !closed && html`<ul>${x.kids.map((y) => html`<${Branch} key=${y.key} x=${y} />`)}</ul>`}</li>`; };
  return html`<div class=${cx('gk-org', p.dir === 'right' && 'is-right')} role="group" aria-label=${v.label || '樹狀圖'} tabindex="0"><ul>${roots.map((x) => html`<${Branch} key=${x.key} x=${x} />`)}</ul></div>`;
}

// ---------- 等級榜 ----------
function Tier(v) {
  const { p, rows, one, on, fire, design } = v, { source, entries } = rows, f = source && ((p.field && fieldOf(source, p.field)) || source.fields.find((x) => ['select', 'status'].includes(x.type))), box = useRef(), put = (id, to) => { try { source.set([id], f.id, to || null); fire('change', { id, value: f.options.find((o) => o.id === to)?.name || null }); } catch (e) { warn(e); } };
  useSort(box, { disabled: design || !f, onSort: ({ id, from, to }) => { if (from !== to) put(id, to === '-' ? null : to); } });
  if (!f) return html`<${Nothing} text=${rows.error || '選一張有「等級」選項的表'} icon="trophy" design=${design} hint="等級欄位的選項由上到下就是一排一排" />`;
  const tiles = entries.map((e, i) => ({ i, e, at: source.get(e.item, f.id) || '-' })), ask = (el, x, o) => { if (design) return; menu(el, [...f.options.map((q) => ({ label: q.name, checked: x.at === q.id, run: () => put(x.e.item.id, q.id) })), x.at !== '-' && { label: '先不排', icon: 'undo-2', run: () => put(x.e.item.id, null) }, on('click') && { label: '打開', icon: 'arrow-up-right', run: () => fire('click', itemOf(o), o.ctx) }], { title: words(o.p.title) }); };
  const Row = ({ id, name, tone }) => { const l = tiles.filter((x) => x.at === id); return html`<div class=${cx('gk-tier-r', !tone && 'is-none')}><b class=${tone ? 't-' + tone : ''}>${name}</b><div data-list=${id}>${l.map((x) => { const o = one(x.i), title = words(o.p.title) || '沒有名稱', src = srcOf(o.p.image); return html`<button type="button" key=${x.e.key} data-id=${x.e.item.id} class=${src ? 'has-pic' : ''} title=${title} onClick=${(e) => ask(e.currentTarget, x, o)}>${src ? html`<${Pic} src=${src} alt=${title} />` : html`<span>${title}</span>`}</button>`; })}</div></div>`; };
  return html`<div class="gk-tier" ref=${box} role="group" aria-label=${v.label || '等級榜'}>${f.options.map((o) => html`<${Row} key=${o.id} id=${o.id} name=${o.name} tone=${o.color || 'gray'} />`)}${(tiles.some((x) => x.at === '-') || design) && html`<${Row} id="-" name="還沒排" />`}</div>`;
}

// ---------- 加權比較 ----------
const SCALE = ['不看', '一點點', '普通', '在意', '很在意', '最重要'], NUMS = ['number', 'currency', 'percent', 'rating', 'progress', 'duration'];
/** 每一項換成 0～1 再照在意的程度加起來 → 0～100 */
export function weigh(items, marks) { const total = marks.reduce((a, m) => a + m.weight, 0); return items.map((it) => ({ ...it, score: total ? Math.round((marks.reduce((a, m) => { const all = items.map((x) => x.values[m.id]).filter((x) => x !== null), lo = Math.min(...all), hi = Math.max(...all), x = it.values[m.id]; return a + (x === null ? 0 : (hi === lo ? 1 : m.less ? (hi - x) / (hi - lo) : (x - lo) / (hi - lo)) * m.weight); }, 0) / total) * 100) : 0 })).sort((a, b) => b.score - a.score); }
function Decision(v) {
  const { p, rows, one, on, fire, design, value, set } = v, { source, entries } = rows, want = list(p.fields), fields = source ? (want.length ? want.map((id) => fieldOf(source, id)) : source.fields).filter((f) => f && NUMS.includes(f.type)).slice(0, 8) : [], saved = value && typeof value === 'object' ? value : {}, less = splitList(p.less), marks = fields.map((f) => ({ id: f.id, name: f.name, weight: 3, less: less.length ? less.includes(f.name) : f.type === 'currency', ...saved[f.id] }));
  if (!source || !fields.length) return html`<${Nothing} text=${rows.error || '選一張有數字欄位的表'} icon="scale" design=${design} hint="例如：價錢、距離、評分，每一欄是一個考慮" />`; if (entries.length < 2) return html`<${Nothing} text="至少要兩個才能比" icon="scale" />`;
  const l = weigh(entries.map((e, i) => ({ i, key: e.key, values: Object.fromEntries(fields.map((f) => { const x = source.get(e.item, f.id); return [f.id, x === null || x === undefined || x === '' ? null : Number(x)]; })) })), marks), put = (id, more) => set(Object.fromEntries(marks.map((m) => [m.id, { weight: m.weight, less: m.less, ...(m.id === id ? more : null) }])));
  return html`<div class="gk-dec" role="group" aria-label=${v.label || '加權比較'}><ol>${l.map((x, k) => { const o = one(x.i), title = words(o.p.title) || '沒有名稱'; return html`<li key=${x.key} class=${k ? '' : 'is-top'} ...${tap(on('click') && !design ? () => fire('click', itemOf(o), o.ctx) : null, title)}><header><b>${title}</b>${!k && html`<small>最合適</small>`}<span class="num">${x.score}</span></header><div class="bar"><i style=${{ width: x.score + '%' }} /></div></li>`; })}</ol><section><h4>有多在意</h4>${marks.map((m) => html`<div key=${m.id}><span>${m.name}<button type="button" aria-pressed=${m.less} onClick=${() => put(m.id, { less: !m.less })}><${Icon} n=${m.less ? 'arrow-down' : 'arrow-up'} />${m.less ? '越少越好' : '越多越好'}</button></span><${Slider} value=${m.weight} min=${0} max=${5} label=${`${m.name}有多在意`} format=${(n) => SCALE[n]} onChange=${(n) => put(m.id, { weight: n })} /></div>`)}</section></div>`;
}

// ---------- 成就徽章 ----------
function Badges(v) {
  const { p, n, rt, ctx, on, fire, design } = v, now = Number(valueOf(rt, n, ctx, p.value)) || 0, l = list(p.items).map((x) => ({ label: words(x.label), text: words(x.text), icon: x.icon || 'award', need: Math.max(0, Number(x.need) || 0) })).sort((a, b) => a.need - b.need), next = l.find((x) => now < x.need);
  if (!l.length) return html`<${Nothing} text="還沒有徽章" icon="award" design=${design} />`;
  return html`<div class=${cx('gk-bdg', p.tone && 't-' + p.tone + ' is-tone')}><ul>${l.map((x, i) => { const got = now >= x.need; return html`<li key=${i} class=${got ? 'is-got' : ''} ...${tap(on('click') && !design ? () => fire('click', { value: x.label, got }) : null, x.label)}><span aria-hidden="true"><${Icon} n=${got ? x.icon : 'lock'} size=${got ? 26 : 20} /></span><b>${x.label}</b><small>${got ? x.text || '拿到了' : html`<span class="num">${num(now)}／${num(x.need)}</span>`}</small></li>`; })}</ul>${next && html`<p role="status">再 ${num(next.need - now)}${words(p.unit)}就拿到「${next.label}」</p>`}</div>`;
}
export default { filterbar: FilterBar, picklist: PickList, orgchart: OrgChart, tier: Tier, decision: Decision, badges: Badges };
