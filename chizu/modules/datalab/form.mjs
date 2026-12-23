// 加一步、改一步的表單。每一種步驟要填什麼寫在 engine/steps.mjs，這裡照著畫；下面先試算給人看，再決定要不要加。
import { html, useState, useEffect, useMemo, useRef } from '../../core/lib.mjs';
import { sheet, Btn, IconBtn, Field, Input, Area, Select, Seg, Toggle, Icon, Search, toast, menu, cx, Spinner } from '../../core/ui.mjs';
import { STEPS, TESTS, FNS, PARTS } from './engine/steps.mjs';
import { TYPES, show } from './engine/frame.mjs';
import { variants } from './engine/profile.mjs';
import { addPart } from './start.mjs';
import { TYPE_ICON, seen } from './parts.mjs';

export const GROUPS = ['內容', '欄位', '列', '統計'];
/** 「加一步」的選單 */
export const stepMenu = (lab, el) => menu(el, GROUPS.map((g) => ({ label: g, icon: { 內容: 'type', 欄位: 'columns-2', 列: 'rows-3', 統計: 'sigma' }[g], sub: Object.entries(STEPS).filter(([, d]) => d.group === g).map(([op, d]) => ({ label: d.title, icon: d.icon, run: () => openStep(lab, { op }) })) })));

const colOptions = (cols, only) => cols.filter((c) => !only || c.type === only).map((c) => ({ v: c.name, label: c.name, icon: TYPE_ICON[c.type] }));
const at = (list, i, patch) => list.map((x, k) => (k === i ? { ...x, ...patch } : x)), less = (list, i) => list.filter((_, k) => k !== i);
const Pills = ({ cols, value, onChange, all }) => html`<div class="dl-pills">${all && html`<button type="button" class="dl-pill" aria-pressed=${!value.length} onClick=${() => onChange([])}>全部</button>`}${cols.map((c) => html`<button type="button" key=${c.name} class="dl-pill" aria-pressed=${value.includes(c.name)} onClick=${() => onChange(value.includes(c.name) ? value.filter((x) => x !== c.name) : [...value, c.name])}>${c.name}</button>`)}</div>`;
const Rows = ({ children, onAdd, add }) => html`<div class="dl-rows">${children}${onAdd && html`<${Btn} kind="plain" size="s" icon="plus" onClick=${onAdd}>${add}</${Btn}>`}</div>`;
const Out = ({ onClick, label = '拿掉這一項' }) => html`<${IconBtn} n="x" size="s" label=${label} onClick=${onClick} />`;

/** 一條篩選：欄、怎麼比、比什麼；分類直接挑，不用打字 */
function Where({ w, cols, lab, before, set, drop }) {
  const c = cols.find((x) => x.name === w.col) || cols[0], [vals, setVals] = useState([]), ops = Object.entries(TESTS).filter(([k]) => (c?.type === 'number' || c?.type === 'date' ? !['has', 'nothas'].includes(k) : c?.type === 'bool' ? ['is', 'empty', 'filled'].includes(k) : !['>', '>=', '<', '<=', 'between'].includes(k)));
  useEffect(() => { if (c?.type !== 'text') return void setVals([]); let on = true; lab.call('values', { steps: before, col: c.name, limit: 41 }).then((v) => on && setVals(v), () => {}); return () => { on = false; }; }, [c?.name]);
  const few = vals.length > 0 && vals.length <= 40 && ['is', 'not'].includes(w.is), picked = [].concat(w.value ?? []).filter((x) => x !== ''), type = c?.type === 'date' ? 'date' : 'text', field = (k, label) => html`<${Input} value=${w[k] ?? ''} type=${type} inputmode=${c?.type === 'number' ? 'decimal' : undefined} onInput=${(v) => set({ [k]: v })} aria-label=${label} placeholder=${c?.type === 'number' ? '數字' : ''} />`;
  return html`<div class="dl-where"><div class="dl-line"><${Select} value=${w.col} options=${colOptions(cols)} label="哪一欄" onChange=${(v) => set({ col: v, is: 'is', value: '' })} /><${Select} value=${w.is} options=${ops.map(([v, label]) => ({ v, label }))} label="怎麼比" onChange=${(v) => set({ is: v })} />${drop && html`<${Out} onClick=${drop} />`}</div>
    ${!['empty', 'filled'].includes(w.is) && (few ? html`<div class="dl-pills">${vals.map((x) => html`<button type="button" key=${x.text} class="dl-pill" aria-pressed=${picked.includes(x.v)} onClick=${() => set({ value: picked.includes(x.v) ? picked.filter((y) => y !== x.v) : [...picked, x.v] })}><span>${seen(x.text)}</span><small>${x.n}</small></button>`)}</div>` : c?.type === 'bool' ? html`<${Seg} value=${w.value === false ? 'n' : 'y'} options=${[{ v: 'y', label: '是' }, { v: 'n', label: '否' }]} onChange=${(v) => set({ value: v === 'y' })} label="是或否" />` : html`<div class="dl-line">${field('value', '比什麼')}${w.is === 'between' && html`<span>到</span>${field('to', '到多少')}`}</div>`)}</div>`;
}
/** 統一寫法：每一種寫法一列，改右邊的字；看起來一樣的先幫忙併好 */
function MapEdit({ col, value = {}, set, lab, before }) {
  const [vals, setVals] = useState(null), [q, setQ] = useState('');
  useEffect(() => { let on = true; setVals(null); lab.call('values', { steps: before, col, limit: 400 }).then((v) => { if (!on) return; setVals(v); if (!Object.keys(value).length) { const m = Object.fromEntries(variants(new Map(v.map((x) => [x.v, x.n]))).flatMap((l) => l.slice(1).map((x) => [x[0], String(l[0][0]).trim()]))); if (Object.keys(m).length) set(m); } }, () => on && setVals([])); return () => { on = false; }; }, [col]);
  if (!vals) return html`<${Spinner} />`; const list = vals.filter((x) => !q || x.text.toLowerCase().includes(q.toLowerCase()) || value[x.v]?.includes(q)).sort((a, b) => !!value[b.v] - !!value[a.v]).slice(0, 120), put = (v, t) => { const m = { ...value }; if (!t || t === v) delete m[v]; else m[v] = t; set(m); };
  return html`<div class="dl-map">${vals.length > 12 && html`<${Search} value=${q} onInput=${setQ} placeholder="找一種寫法" />`}<ul>${list.map((x) => html`<li key=${x.v} class=${cx(value[x.v] && 'is-on')}><span title=${x.text}>${seen(x.text)}<small>${x.n}</small></span><${Icon} n="arrow-right" size=${14} /><${Input} size="s" value=${value[x.v] || ''} placeholder=${x.text} onInput=${(t) => put(x.v, t)} aria-label=${`「${x.text}」改成`} /></li>`)}</ul>${vals.length === 400 && html`<p class="dl-hint">只列出最常見的 400 種。</p>`}</div>`;
}
function Formula({ value = '', set, cols, placeholder }) {
  const r = useRef(), put = (name) => { const el = r.current?.querySelector('input'), i = el?.selectionStart ?? value.length, t = `{${name}}`; set(value.slice(0, i) + t + value.slice(i)); requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(i + t.length, i + t.length); }); };
  return html`<div ref=${r} class="dl-formula"><${Input} value=${value} onInput=${set} placeholder=${placeholder} aria-label="算式" /><div class="dl-pills">${cols.map((c) => html`<button type="button" key=${c.name} class="dl-pill" onClick=${() => put(c.name)}>${c.name}</button>`)}</div></div>`;
}

/** 新的一步先填好最可能的答案 */
function firstOf(op, cols, lab) {
  const d = { op }, num = cols.find((c) => c.type === 'number'), text = cols.find((c) => c.type === 'text'), day = cols.find((c) => c.type === 'date');
  for (const f of STEPS[op].form) if (f.type === 'col') d[f.key] = (f.only ? cols.find((c) => c.type === f.only) : op === 'fill' ? num || cols[0] : cols[0])?.name; else if (f.type === 'cols' || f.type === 'words') d[f.key] = []; else if (f.type === 'pick' && !f.optional) d[f.key] = f.options[0][0];
  if (op === 'filter') d.where = [{ col: (text || cols[0]).name, is: 'is', value: '' }]; if (op === 'sort') d.by = [{ col: (num || cols[0]).name, desc: true }]; if (op === 'group') { d.by = [text ? { col: text.name } : day ? { col: day.name, by: 'month' } : { col: cols[0].name }]; d.values = [num ? { fn: 'sum', col: num.name } : { fn: 'count' }]; } if (op === 'limit') d.n = 100; if (op === 'dedupe') d.keep = 'first'; if (op === 'date') d.as = 'month'; if (op === 'type') d.to = cols[0].type === 'text' ? 'number' : 'text';
  if (op === 'join') { d.part = lab.o.parts?.[0]?.id; Object.assign(d, matchKeys(lab, d.part, cols)); } return d;
}
/** 兩份裡同名的欄就拿來對；沒有同名就各選第一欄 */
function matchKeys(lab, part, cols) { const other = lab.meta.peek()[part]?.cols || [], same = cols.find((c) => other.some((x) => x.name === c.name)); return { left: same?.name || cols[0]?.name, right: same?.name || other[0]?.name }; }

function Control({ f, d, set, cols, lab, before }) {
  const v = d[f.key], put = (x) => set({ [f.key]: x }), label = f.label;
  if (f.type === 'col') return html`<${Select} value=${v} options=${colOptions(cols, f.only)} onChange=${put} label=${label} placeholder=${f.only ? `沒有${TYPES[f.only]}的欄` : '選一欄'} />`;
  if (f.type === 'cols') return html`<${Pills} cols=${cols.filter((c) => !f.only || c.type === f.only)} value=${v || []} onChange=${put} all=${f.all} />`;
  if (f.type === 'pick') return f.options.length <= 3 ? html`<${Seg} block value=${v} options=${f.options.map(([a, b]) => ({ v: a, label: b }))} onChange=${put} label=${label} />` : html`<${Select} value=${v} options=${f.options.map(([a, b]) => ({ v: a, label: b }))} onChange=${put} label=${label} placeholder=${f.optional ? '自動' : ''} />`;
  if (f.type === 'number') return html`<${Input} type="number" inputmode="numeric" value=${v ?? ''} onInput=${(x) => put(x === '' ? undefined : +x)} aria-label=${label} />`;
  if (f.type === 'words') return html`<${Area} rows=${3} value=${(v || []).join('\n')} onInput=${(x) => put(x.split('\n'))} placeholder=${f.placeholder || '一行一個'} aria-label=${label} />`;
  if (f.type === 'formula') return html`<${Formula} value=${v} set=${put} cols=${cols} placeholder=${f.placeholder} />`;
  if (f.type === 'map') return html`<${MapEdit} key=${d.col} col=${d.col} value=${v} set=${put} lab=${lab} before=${before} />`;
  if (f.type === 'where') return html`<${Rows} add="再加一個條件" onAdd=${() => put([...(v || []), { col: cols[0].name, is: 'is', value: '' }])}>${(v || []).map((w, i) => html`<${Where} key=${i} w=${w} cols=${cols} lab=${lab} before=${before} set=${(p) => put(at(v, i, p))} drop=${v.length > 1 && (() => put(less(v, i)))} />`)}</${Rows}>`;
  if (f.type === 'by') return html`<${Rows} add="一樣時再照" onAdd=${(v || []).length < 3 && (() => put([...(v || []), { col: cols.find((c) => !v.some((b) => b.col === c.name))?.name || cols[0].name }]))}>${(v || []).map((b, i) => html`<div class="dl-line" key=${i}><${Select} value=${b.col} options=${colOptions(cols)} onChange=${(x) => put(at(v, i, { col: x }))} label="哪一欄" /><${Seg} value=${b.desc ? 'd' : 'a'} options=${[{ v: 'd', label: '大到小' }, { v: 'a', label: '小到大' }]} onChange=${(x) => put(at(v, i, { desc: x === 'd' }))} label="順序" />${v.length > 1 && html`<${Out} onClick=${() => put(less(v, i))} />`}</div>`)}</${Rows}>`;
  if (f.type === 'groups') return html`<${Rows} add="再分一層" onAdd=${(v || []).length < 3 && (() => { const c = cols.find((x) => !(v || []).some((b) => b.col === x.name)) || cols[0]; put([...(v || []), { col: c.name, ...(c.type === 'date' ? { by: 'month' } : {}) }]); })}>${(v || []).map((b, i) => { const c = cols.find((x) => x.name === b.col); return html`<div class="dl-line" key=${i}><${Select} value=${b.col} options=${colOptions(cols)} onChange=${(x) => put(at(v, i, { col: x, by: cols.find((y) => y.name === x)?.type === 'date' ? 'month' : undefined }))} label="照哪一欄" />${c?.type === 'date' && html`<${Select} value=${b.by || 'month'} options=${Object.entries(PARTS).map(([k, t]) => ({ v: k, label: t }))} onChange=${(x) => put(at(v, i, { by: x }))} label="多久一格" />`}<${Out} onClick=${() => put(less(v, i))} /></div>`; })}</${Rows}>`;
  if (f.type === 'values') return html`<${Rows} add="再算一個" onAdd=${() => put([...(v || []), { fn: 'count' }])}>${(v || []).map((w, i) => html`<div class="dl-line" key=${i}><${Select} value=${w.fn} options=${Object.entries(FNS).map(([k, t]) => ({ v: k, label: t }))} onChange=${(x) => put(at(v, i, { fn: x, col: x === 'count' ? undefined : w.col || (cols.find((c) => c.type === 'number') || cols[0]).name }))} label="算什麼" />${w.fn !== 'count' && html`<${Select} value=${w.col} options=${colOptions(['sum', 'avg', 'median'].includes(w.fn) ? cols.filter((c) => c.type === 'number') : cols)} onChange=${(x) => put(at(v, i, { col: x }))} label="哪一欄" />`}${v.length > 1 && html`<${Out} onClick=${() => put(less(v, i))} />`}</div>`)}</${Rows}>`;
  if (f.type === 'part') { const parts = lab.o.parts || []; return html`<div class="dl-line">${parts.length > 0 && html`<${Select} value=${v} options=${parts.map((p) => ({ v: p.id, label: p.name, icon: 'file-spreadsheet' }))} onChange=${(x) => set({ part: x, ...matchKeys(lab, x, cols) })} label=${label} />`}<${Btn} icon="file-up" onClick=${async () => { const p = await addPart(lab); if (p) set({ part: p.id, ...matchKeys(lab, p.id, cols) }); }}>${parts.length ? '別的檔案' : '選檔案'}</${Btn}></div>`; }
  if (f.type === 'othercol') { const other = lab.meta.value[d.part]?.cols || []; return html`<${Select} value=${v} options=${colOptions(other)} onChange=${put} label=${label} placeholder="先選檔案" />`; }
  return html`<${Input} value=${v ?? ''} onInput=${put} placeholder=${f.placeholder} aria-label=${label} />`;
}

/** 試算的結果：說會怎樣，再給幾格前後對照 */
function Peek({ got }) {
  if (!got) return html`<p class="dl-peek is-wait">試算中</p>`; const { before, n, rows, warn, note, bad, table } = got;
  return html`<div class=${cx('dl-peek', (warn || bad) && 'is-warn')} aria-live="polite"><p>${warn ? html`<${Icon} n="triangle-alert" size=${16} />${warn}` : note || (n !== before ? `${before.toLocaleString()} 列變成 ${n.toLocaleString()} 列` : rows.length || table ? '會變成這樣' : '這一步不會改到任何東西')}</p>
    ${rows.length > 0 && !table && html`<ul>${rows.map((r) => html`<li key=${r.row + r.col}><small>第 ${r.row} 列</small>${r.fresh ? html`<span>${r.col}</span>` : html`<s>${seen(r.from) || '空白'}</s>`}<${Icon} n="arrow-right" size=${13} /><b>${seen(r.to) || '空白'}</b></li>`)}</ul>`}
    ${table && html`<${MiniTable} table=${table} />`}</div>`;
}
export function MiniTable({ table, max = 5, more }) { return html`<div class="dl-mini"><table><thead><tr>${table.cols.map((c) => html`<th key=${c.name} class=${cx(c.type === 'number' && 'is-num')}>${c.name}</th>`)}</tr></thead><tbody>${table.rows.slice(0, max).map((r, i) => html`<tr key=${i}>${r.map((v, k) => html`<td key=${k} class=${cx(table.cols[k].type === 'number' && 'is-num')}>${seen(show(v, table.cols[k]))}</td>`)}</tr>`)}</tbody></table>${more && table.n > max && html`<p class="dl-hint">共 ${table.n.toLocaleString()} 列</p>`}</div>`; }

function StepForm({ lab, step, index, close }) {
  const edit = index >= 0, before = useMemo(() => (lab.o.steps || []).slice(0, edit ? index : undefined).filter((s) => !s.off), []), [cols, setCols] = useState(edit ? null : lab.out.peek()?.cols), [d, setD] = useState(edit ? { ...step } : null), [got, setGot] = useState(null), def = STEPS[step.op], turn = useRef(0);
  useEffect(() => { if (edit) lab.call('heads', { steps: before }).then(setCols, () => setCols([])); }, []); useEffect(() => { if (cols && !d) setD({ ...firstOf(step.op, cols, lab), ...step }); }, [cols]);
  const set = (p) => setD((x) => ({ ...x, ...p })), shown = def.form.filter((f) => !f.when || f.when(d || {})), lack = d && shown.find((f) => (f.must && (d[f.key] === undefined || (f.raw ? d[f.key] === '' : !String(d[f.key]).trim()))) || (f.type === 'col' && !d[f.key]) || (f.type === 'part' && !d.part) || (f.type === 'cols' && !f.all && !d[f.key]?.length) || (f.type === 'words' && !f.optional && !d[f.key]?.some((x) => x.trim())) || (f.type === 'where' && d.where.some((w) => !['empty', 'filled'].includes(w.is) && (w.value === '' || w.value === undefined || w.value?.length === 0))) || (f.type === 'map' && !Object.keys(d.map || {}).length)), key = JSON.stringify(d);
  useEffect(() => { if (!d || lack) return void setGot(false); const t = ++turn.current; const wait = setTimeout(() => lab.call('peek', { steps: before, draft: d }).then((r) => t === turn.current && setGot(r), (e) => t === turn.current && setGot({ before: 0, n: 0, rows: [], warn: e.message })), 180); return () => clearTimeout(wait); }, [key, !!lack]);
  if (!cols || !d) return html`<div class="dl-busy"><${Spinner} /></div>`;
  const tidy = () => { const o = { ...d }; for (const f of def.form) { if (f.when && !f.when(d)) delete o[f.key]; if (f.type === 'words') o[f.key] = (o[f.key] || []).map((x) => x.trim()).filter(Boolean); } return o; }, save = () => { if (lack) return; if (edit) lab.edit(step.id, tidy()); else { lab.add(tidy()); if (!lab.shown) toast(`加好了：${def.title}`, { undo: true }); } close(true); };
  return html`<form class="dl-form" onSubmit=${(e) => { e.preventDefault(); save(); }}>${shown.map((f) => (f.type === 'toggle' ? html`<div class="dl-tog" key=${f.key}><span>${f.label}</span><${Toggle} on=${!!d[f.key]} onChange=${(v) => set({ [f.key]: v })} label=${f.label} /></div>` : html`<${Field} key=${f.key} label=${f.label}><${Control} ...${{ f, d, set, cols, lab, before }} /></${Field}>`))}
    ${got !== false && html`<${Peek} got=${got} />`}<${Btn} kind="primary" block type="submit" disabled=${!!lack}>${edit ? '改好了' : '加上這一步'}</${Btn}></form>`;
}
/** 打開表單。step 帶著 id 就是改那一步 */
export function openStep(lab, step) { const index = step.id ? (lab.o.steps || []).findIndex((s) => s.id === step.id) : -1, def = STEPS[step.op]; return sheet(({ close }) => html`<${StepForm} lab=${lab} step=${step} index=${index} close=${close} />`, { title: def.title, icon: def.icon, size: 'm', center: true }).done; }
