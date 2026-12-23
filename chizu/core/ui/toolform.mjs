// 挑一個工具、把它的參數變成表單。按鈕區塊、自動化、造物都用這一份，所以每個工具只要把 params 寫清楚就有表單。
import { html, useState, useMemo } from '../lib.mjs';
import { toolList, modules, PERMS, GROUPS } from '../registry.mjs';
import { popover } from './overlay.mjs';
import { Icon } from './base.mjs';
import { Field, Input, Area, Toggle, Select, Seg, Search } from './form.mjs';
import { DateField, TimeField, TagField } from './pickers.mjs';

const LABEL = { title: '標題', name: '名稱', text: '文字', date: '日期', time: '時間', start: '開始', end: '結束', due: '期限', tags: '標籤', note: '備註', markdown: '內容', query: '要找什麼', count: '數量', limit: '最多幾筆', color: '顏色', url: '網址', minutes: '分鐘', amount: '金額' };
export const labelOf = (key, s = {}) => s.title || LABEL[key] || (s.description && s.description.length <= 10 ? s.description : key);
const typeName = (s) => [].concat(s.type || 'string').find((t) => t !== 'null');

// 一個欄位。extra 可以在欄位右邊放東西（自動化用來插入變數）
export function SchemaField({ name, s, value, onChange, required, extra }) {
  const t = typeName(s), label = labelOf(name, s), hint = s.description && s.description !== label ? s.description : undefined, clear = (v) => onChange(v === '' ? undefined : v);
  if (t === 'boolean') return html`<${Field} label=${label} hint=${hint} row end=${extra}><${Toggle} on=${!!value} onChange=${onChange} label=${label} /></${Field}>`;
  let body;
  if (s.enum) { const o = s.enum.map((v, i) => ({ v, label: s.enumNames?.[i] || String(v) })); body = o.length <= 4 && o.every((x) => x.label.length < 6) ? html`<${Seg} value=${value ?? s.default} options=${o} onChange=${onChange} label=${label} />` : html`<${Select} value=${value ?? s.default ?? ''} options=${o} onChange=${onChange} label=${label} placeholder="選一個" />`; }
  else if (s.format === 'date') body = html`<${DateField} value=${value} onChange=${onChange} label=${label} />`;
  else if (s.format === 'time') body = html`<${TimeField} value=${value} onChange=${onChange} label=${label} />`;
  else if (t === 'number' || t === 'integer') body = html`<${Input} type="number" value=${value ?? ''} onInput=${(v) => onChange(v === '' ? undefined : +v)} label=${label} inputmode=${t === 'integer' ? 'numeric' : 'decimal'} />`;
  else if (t === 'array') body = typeName(s.items || {}) === 'string' ? html`<${TagField} value=${value || []} onChange=${(v) => onChange(v.length ? v : undefined)} placeholder="加一項" />` : html`<${JsonBox} value=${value} onChange=${onChange} label=${label} />`;
  else if (t === 'object') body = html`<${JsonBox} value=${value} onChange=${onChange} label=${label} />`;
  else if (s.multiline || s.maxLength > 120 || /^(text|markdown|content|body|prompt|note|desc|description)$/.test(name)) body = html`<${Area} value=${value ?? ''} onInput=${clear} label=${label} rows="3" />`;
  else body = html`<${Input} value=${value ?? ''} onInput=${clear} label=${label} />`;
  return html`<${Field} label=${label + (required ? '（必填）' : '')} hint=${hint} end=${extra}>${body}</${Field}>`;
}
function JsonBox({ value, onChange, label }) {
  const [t, set] = useState(value === undefined ? '' : JSON.stringify(value, null, 2)), [bad, setBad] = useState(false);
  return html`<${Area} value=${t} label=${label} rows="3" class=${bad ? 'is-bad' : ''} placeholder=${'JSON，例如 {"名稱":"內容"}'} onInput=${(v) => { set(v); if (!v.trim()) { setBad(false); onChange(undefined); return; } try { onChange(JSON.parse(v)); setBad(false); } catch { setBad(true); } }} />`;
}
export function SchemaForm({ schema, value = {}, onChange, extra }) {
  const p = Object.entries(schema?.properties || {}), req = new Set(schema?.required || []);
  const set = (k, v) => { const n = { ...value }; if (v === undefined) delete n[k]; else n[k] = v; onChange(n); };
  return p.length ? html`<div class="cz-form">${p.map(([k, s]) => html`<${SchemaField} key=${k} name=${k} s=${s} value=${value[k]} required=${req.has(k)} onChange=${(v) => set(k, v)} extra=${extra?.(k, s)} />`)}</div>` : null;
}

// 挑工具：依模組分組，可以搜尋。filter(tool) 篩掉不適合的
export function ToolPicker({ onPick, filter, value }) {
  const [q, set] = useState(''), all = toolList().filter((t) => !t.hidden && (!filter || filter(t))), s = q.trim().toLowerCase();
  const groups = useMemo(() => {
    const m = new Map(); for (const t of all) { if (s && !`${t.title} ${t.desc} ${t.name} ${t.keywords || ''}`.toLowerCase().includes(s)) continue; const k = t.module || ''; if (!m.has(k)) m.set(k, []); m.get(k).push(t); }
    const rank = (id) => { const x = modules.get(id); return (GROUPS.findIndex((g) => g[0] === x?.group) + 1) * 100 + (x?.order || 50); }; return [...m].sort((a, b) => rank(a[0]) - rank(b[0]));
  }, [s, all.length]);
  return html`<div class="cz-toolp"><${Search} value=${q} onInput=${set} placeholder="找動作" autofocus />
    <div>${groups.map(([id, list]) => html`<section key=${id}><h6>${modules.get(id)?.name || '共用'}</h6>${list.map((t) => html`<button type="button" key=${t.name} class=${t.name === value ? 'is-on' : ''} onClick=${() => onPick(t)}><${Icon} n=${t.icon || modules.get(id)?.icon || 'zap'} /><span><b>${t.title}</b><small>${t.desc}</small></span>${t.perm !== 'read' && t.perm !== 'create' && html`<em>${PERMS[t.perm]}</em>`}</button>`)}</section>`)}${!groups.length && html`<p class="cz-none">沒有符合的動作</p>`}</div></div>`;
}
export const pickTool = (anchor, { filter, value } = {}) => popover(anchor, ({ close }) => html`<${ToolPicker} filter=${filter} value=${value} onPick=${(t) => close(t)} />`, { width: 340 }).done;
