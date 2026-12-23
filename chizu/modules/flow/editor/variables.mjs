// 變數管理：流程變數、共用變數、每一步的輸出，一個面板看完。點一下就複製成可以貼進任何欄位的變數。
import { html, useState } from '../../../core/lib.mjs';
import { Btn, IconBtn, Icon, Input, Select, Toggle, DateField, TagField, Search, Empty, copyText, toast, confirm, cx } from '../../../core/ui.mjs';
import { TRIGGER, variablesFor, nodeType, groupOf, refsOf } from '../../../flow/index.mjs';
import { peekText, typeName } from './vars.mjs';
import { has } from '../../../core/find.mjs';

const TYPES = [{ v: 'text', label: '文字' }, { v: 'number', label: '數字' }, { v: 'toggle', label: '是或否' }, { v: 'date', label: '日期' }, { v: 'list', label: '清單' }, { v: 'json', label: '資料' }], BLANK = { text: '', number: 0, toggle: false, date: null, list: [], json: {} };
const usesOf = (flow, path) => flow.nodes.filter((n) => refsOf([n.params, n.onError?.fallback?.params]).some((r) => r === path || r.startsWith(path + '.') || r.startsWith(path + '['))).length;
/** 改名時，用到它的地方一起改 */
export function renameVar(flow, from, to) {
  const swap = (v) => (typeof v === 'string' ? v.replace(/\{\{[^}]*\}\}/g, (m) => m.replace(new RegExp(`(^|[^\\w.])vars\\.${from}(?![\\w])`, 'g'), `$1vars.${to}`)) : Array.isArray(v) ? v.map(swap) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x)])) : v);
  return { ...flow, variables: flow.variables.map((v) => (v.name === from ? { ...v, name: to } : v)), nodes: flow.nodes.map((n) => ({ ...n, params: swap(n.params), onError: swap(n.onError) })) };
}
function Value({ v, onChange }) {
  if (v.type === 'toggle') return html`<${Toggle} on=${!!v.value} label="值" onChange=${onChange} />`; if (v.type === 'date') return html`<${DateField} value=${v.value || null} onChange=${onChange} label="值" />`;
  if (v.type === 'list') return html`<${TagField} value=${Array.isArray(v.value) ? v.value.map(String) : []} placeholder="加一筆，按 Enter" onChange=${onChange} />`;
  if (v.type === 'json') return html`<${Input} class="is-mono" value=${typeof v.value === 'string' ? v.value : JSON.stringify(v.value ?? {})} aria-label="值" onChange=${(t) => { try { onChange(JSON.parse(t)); } catch { toast('JSON 格式不對，先不存', { tone: 'warn' }); } }} />`;
  return html`<${Input} type=${v.type === 'number' ? 'number' : 'text'} value=${v.value ?? ''} placeholder="一開始的值" aria-label="值" onInput=${(t) => onChange(v.type === 'number' ? (t === '' ? null : +t) : t)} />`;
}
function Mine({ s, flow }) {
  const set = (i, p, label = '修改變數') => s.edit(label, (f) => ({ ...f, variables: f.variables.map((v, j) => (j === i ? { ...v, ...p } : v)) }), { merge: `var.${i}.${Object.keys(p)[0]}` });
  const add = () => { let n = flow.variables.length + 1; while (flow.variables.some((v) => v.name === 'value' + n)) n++; s.edit('加變數', (f) => ({ ...f, variables: [...f.variables, { name: 'value' + n, type: 'text', value: '', note: '' }] })); };
  const rename = (v, to) => { const name = to.trim(); if (name === v.name) return; if (!/^[A-Za-z_]\w*$/.test(name)) { toast('代號要用英文開頭，只能有英文、數字和底線', { tone: 'warn' }); return; } if (flow.variables.some((x) => x.name === name)) { toast(`「${name}」已經有了`, { tone: 'warn' }); return; } s.edit('變數改名', (f) => renameVar(f, v.name, name)); };
  const drop = async (v, used) => { if (used && !(await confirm({ title: `刪除「${v.note || v.name}」？`, text: `有 ${used} 步用到它，刪掉後那幾步要重新設定。`, ok: '刪除', danger: true }))) return; s.edit('刪除變數', (f) => ({ ...f, variables: f.variables.filter((x) => x.name !== v.name) })); };
  return html`<section class="fe-vs"><h4><${Icon} n="variable" />這條流程的變數</h4>${flow.variables.map((v, i) => { const used = usesOf(flow, 'vars.' + v.name); return html`<div key=${i} class="fe-vm"><div class="fe-vm-1"><${Input} value=${v.note || ''} placeholder="名稱，例如 收件人" aria-label="變數名稱" onInput=${(note) => set(i, { note })} /><${IconBtn} n="trash-2" size="s" label="刪除這個變數" onClick=${() => drop(v, used)} /></div><div class="fe-vm-2"><${Select} value=${v.type || 'text'} options=${TYPES} label="種類" onChange=${(type) => set(i, { type, value: BLANK[type] }, '改變數種類')} /><${Value} v=${v} onChange=${(value) => set(i, { value })} /></div><div class="fe-vm-3"><button type="button" title="複製變數" onClick=${() => copyText(`{{vars.${v.name}}}`).then(() => toast('已複製，貼進任何欄位就能用'))}><${Icon} n="copy" /></button><${Input} class="is-mono" value=${v.name} aria-label="代號" spellcheck="false" autocapitalize="off" onChange=${(t) => rename(v, t)} /><small>${used ? `${used} 步用到` : '還沒用到'}</small></div></div>`; })}
    ${!flow.variables.length && html`<p class="fe-hint">把常改的值放在這裡，例如收件人、關鍵字。改一次，用到它的步驟都會跟著變。</p>`}<${Btn} size="s" icon="plus" onClick=${add}>加變數</${Btn}></section>`;
}
export function Variables({ s }) {
  const flow = s.flow.value, [q, setQ] = useState(''), [open, setOpen] = useState(null); s.states.value; s.tests.value;
  const groups = [{ id: TRIGGER, name: '觸發器', tone: 'cheese', icon: 'zap', list: variablesFor(flow, TRIGGER).filter((v) => v.node === TRIGGER) }, ...flow.nodes.map((n) => { const d = nodeType(n.type), outs = typeof d?.outputs === 'function' ? d.outputs(n.params) : d?.outputs || []; return { id: n.id, name: n.name, tone: groupOf(n.type).tone, icon: d?.icon || 'puzzle', list: outs.map((o) => ({ ...o, path: `${n.id}.${o.id}`, value: s.resultOf(n.id)?.output?.[o.id] })) }; }), { id: 'global', name: '共用', tone: 'gray', icon: 'globe', list: variablesFor(flow, TRIGGER).filter((v) => v.node === 'global') }];
  const w = q.trim().toLowerCase(), hits = groups.map((g) => ({ ...g, list: w ? g.list.filter((v) => has([v.name, v.path, g.name], w)) : g.list })).filter((g) => g.list.length);
  return html`<div class="fe-pn-b is-vars"><${Mine} s=${s} flow=${flow} /><section class="fe-vs"><h4><${Icon} n="list-tree" />每一步給的資料</h4><${Search} placeholder="找變數" value=${q} onInput=${setQ} />
    ${hits.map((g) => { const on = !!w || open === g.id; return html`<div key=${g.id} class=${cx('fe-vg t-' + g.tone, on && 'is-open')}><button type="button" class="fe-vg-h" aria-expanded=${on} onClick=${() => setOpen(on ? null : g.id)}><span class="fe-ic is-s"><${Icon} n=${g.icon} /></span><b>${g.name}</b><small>${g.list.length}</small><${Icon} n=${on ? 'chevron-down' : 'chevron-right'} /></button>${on && g.list.map((v) => { const used = usesOf(flow, v.path), val = v.value !== undefined ? v.value : v.sample; return html`<button type="button" key=${v.path} class="fe-vr-b" title="複製變數" onClick=${() => copyText(`{{${v.path}}}`).then(() => toast('已複製，貼進任何欄位就能用'))}><span><b>${v.name}</b>${typeName(v.type) && html`<em>${typeName(v.type)}</em>`}${used > 0 && html`<i>${used} 步用到</i>`}</span><small class=${v.value === undefined ? 'is-demo' : ''}>${peekText(val) || v.path}</small></button>`; })}</div>`; })}
    ${!hits.length && html`<${Empty} small icon="search" title=${`找不到「${q}」`} />`}</section></div>`;
}
