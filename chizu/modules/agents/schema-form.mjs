// 把工具參數（JSON Schema）變成填得下去的表單。MCP 試用、技能與外掛的試跑都用這一份。
//   <SchemaForm schema value onChange errors/>　start(schema) → 預設值　verify(schema, value) → { value, errors:{ 欄位: 說明 } }
import { html, useState } from '../../core/lib.mjs';
import { check } from '../../core/schema.mjs';
import { Field, Input, Area, Select, Toggle, Seg, Chip, loadCSS } from '../../core/ui.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const typeOf = (s) => { const t = [].concat(s?.type || []).filter((x) => x !== 'null'); return s?.enum ? 'enum' : t[0] || (s?.properties ? 'object' : s?.items ? 'array' : 'string'); };
const nice = (id, s) => s?.title || id.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ');
const LONG = /text|body|content|message|prompt|description|html|markdown|內容|說明|訊息/i;
export function start(schema) {
  const out = {}; for (const [id, s] of Object.entries(schema?.properties || {})) if (s.default !== undefined) out[id] = structuredClone(s.default); return out;
}
/** 送出前檢查：缺什麼、哪裡格式不對，錯誤放回那一格 */
export function verify(schema, value) {
  const errors = {}, clean = Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && v !== ''));
  for (const id of schema?.required || []) if (clean[id] === undefined) errors[id] = '這一格要填';
  for (const [id, s] of Object.entries(schema?.properties || {})) { if (clean[id] === undefined) continue; let r; try { r = check(s, clean[id], nice(id, s)); } catch { r = { errors: ['格式不對'] }; } if (r.errors.length) errors[id] = r.errors[0]; else clean[id] = r.value; }
  return { value: clean, errors };
}
function Many({ value = [], onChange, item }) {
  const [t, set] = useState(''), add = () => { const v = t.trim(); if (v) onChange([...value, ['number', 'integer'].includes(typeOf(item)) ? +v : v]); set(''); };
  return html`<div class="ag-many">${value.length > 0 && html`<div class="cz-chips">${value.map((v, i) => html`<${Chip} key=${i} onRemove=${() => onChange(value.filter((_, j) => j !== i))}>${String(v)}</${Chip}>`)}</div>`}<${Input} value=${t} onInput=${set} onEnter=${add} onBlur=${add} placeholder="打一個，按 Enter 加入" /></div>`;
}
// 一整塊 JSON（巢狀的參數）：打錯時先留著文字，不清掉
function Json({ value, onChange, id }) {
  const [t, set] = useState(value === undefined ? '' : JSON.stringify(value, null, 2)), [bad, setBad] = useState(false);
  return html`<${Area} class="ag-mono" rows=${3} value=${t} aria-label=${id} aria-invalid=${bad} placeholder="{ }" onInput=${(v) => { set(v); if (!v.trim()) { setBad(false); return onChange(undefined); } try { onChange(JSON.parse(v)); setBad(false); } catch { setBad(true); onChange(v); } }} />`;
}
function One({ id, s, value, onChange }) {
  const t = typeOf(s);
  if (t === 'enum') return s.enum.length <= 4 && s.enum.join('').length < 28 ? html`<${Seg} label=${id} value=${value} options=${s.enum.map((v) => ({ v, label: String(v) }))} onChange=${onChange} />` : html`<${Select} label=${id} value=${value} options=${s.enum.map((v) => ({ v, label: String(v) }))} onChange=${onChange} />`;
  if (t === 'number' || t === 'integer') return html`<${Input} type="number" step=${t === 'integer' ? 1 : 'any'} min=${s.minimum} max=${s.maximum} value=${value ?? ''} onInput=${(v) => onChange(v === '' ? undefined : +v)} />`;
  if (t === 'array') return ['string', 'number', 'integer'].includes(typeOf(s.items)) ? html`<${Many} value=${value} item=${s.items} onChange=${onChange} />` : html`<${Json} id=${id} value=${value} onChange=${onChange} />`;
  if (t === 'object') return html`<${Json} id=${id} value=${value} onChange=${onChange} />`;
  if (s.format === 'date') return html`<${Input} type="date" value=${value || ''} onInput=${onChange} />`;
  return LONG.test(id) || (s.maxLength || 0) > 200 ? html`<${Area} rows=${2} max=${240} value=${value ?? ''} onInput=${onChange} />` : html`<${Input} value=${value ?? ''} onInput=${onChange} placeholder=${s.examples?.[0] !== undefined ? `例如 ${s.examples[0]}` : ''} />`;
}
export function SchemaForm({ schema, value = {}, onChange, errors = {} }) {
  const need = new Set(schema?.required || []), list = Object.entries(schema?.properties || {}).sort((a, b) => need.has(b[0]) - need.has(a[0])), put = (id, v) => onChange({ ...value, [id]: v });
  if (!list.length) return html`<p class="ag-quiet">這個工具不用填資料。</p>`;
  return html`<div class="ag-sf">${list.map(([id, s]) => (typeOf(s) === 'boolean' ? html`<${Field} key=${id} row label=${nice(id, s)} hint=${s.description} error=${errors[id]}><${Toggle} on=${!!value[id]} onChange=${(v) => put(id, v)} label=${nice(id, s)} /></${Field}>`
    : html`<${Field} key=${id} label=${html`${nice(id, s)}${need.has(id) ? '' : html`<em class="ag-opt">可不填</em>`}`} hint=${s.description} error=${errors[id]}><${One} id=${id} s=${s} value=${value[id]} onChange=${(v) => put(id, v)} /></${Field}>`))}</div>`;
}
