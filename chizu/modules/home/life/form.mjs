// 一張表單：欄位名稱在上、框在下，常用的先列，其他收在「更多欄位」。七個模組的新增與修改都用它，長得才會一樣清楚。
//   const saved = await openForm({ title, icon, value, fields:[{ id, label, type, … }], save:(草稿)=>…, remove:()=>…, ok:'儲存' })
//   type：text area number money date time opts seg pick multi dots step toggle photo photos files tags node
//   共通：half 兩個排一列、more 收在更多、required 必填（字串＝沒填時說的話）、when(d) 要不要出現、hint 一行說明、end 名稱旁邊的東西
import { html, useState } from '../../../core/lib.mjs';
import { Area, Btn, Chip, ColorDots, DateField, Field, Icon, Input, Options, Seg, Select, Stepper, TagField, TimeField, Toggle, cx, sheet } from '../../../core/ui.mjs';
import { FilesField, PhotoField, PhotosField } from './photo.mjs';
import { Foot } from './kit.mjs';

const empty = (v) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);
const toNumber = (f, v) => { if (empty(v)) return null; const n = Number(String(v).replace(/[,，\s]/g, '')); if (!Number.isFinite(n)) throw Object.assign(new Error('這裡要填數字'), { field: f.id }); return n; };

export function MultiChips({ value = [], options, onChange, label }) {
  return html`<div class="cz-chips" role="group" aria-label=${label}>${options.map((o) => { const v = o.v ?? o, on = value.includes(v); return html`<${Chip} key=${v} icon=${o.icon} on=${on} onClick=${() => onChange(on ? value.filter((x) => x !== v) : [...value, v])}>${o.label ?? o}</${Chip}>`; })}</div>`;
}
function Control({ f, d, set }) {
  const v = d[f.id], put = (x) => set(f.change ? { [f.id]: x, ...f.change(x, d) } : { [f.id]: x }), opts = typeof f.options === 'function' ? f.options(d) : f.options, list = typeof f.list === 'function' ? f.list(d) : f.list;
  switch (f.type) {
    case 'area': return html`<${Area} rows=${f.rows || 2} value=${v || ''} placeholder=${f.placeholder} aria-label=${f.label} onInput=${put} />`;
    case 'number': case 'money': return html`<${Input} inputmode="decimal" value=${v ?? ''} placeholder=${f.placeholder} aria-label=${f.label} onInput=${put} end=${html`<span class="lf-unit">${f.type === 'money' ? '元' : f.unit}</span>`} />`;
    case 'date': return html`<${DateField} value=${v || null} label=${f.label} placeholder=${f.placeholder || '選日期'} clear=${!f.required} quick=${f.quick !== false} onChange=${put} />`;
    case 'time': return html`<${TimeField} value=${v || null} label=${f.label} onChange=${put} />`;
    case 'opts': return html`<${Options} value=${v} options=${opts} cols=${f.cols || 3} label=${f.label} onChange=${put} />`;
    case 'seg': return html`<${Seg} block value=${v} options=${opts} label=${f.label} onChange=${put} />`;
    case 'pick': return html`<${Select} value=${v ?? null} options=${opts} label=${f.label} placeholder=${f.placeholder} onChange=${put} />`;
    case 'multi': return html`<${MultiChips} value=${v} options=${opts} label=${f.label} onChange=${put} />`;
    case 'dots': return html`<${ColorDots} value=${v} label=${f.label} colors=${f.colors} onChange=${put} />`;
    case 'step': return html`<${Stepper} value=${v ?? f.min ?? 0} min=${f.min ?? 0} max=${f.max} step=${f.step || 1} unit=${f.unit} label=${f.label} onChange=${put} />`;
    case 'toggle': return html`<${Toggle} on=${!!v} label=${f.label} onChange=${put} />`;
    case 'photo': return html`<${PhotoField} value=${v} label=${f.label || '照片'} ratio=${f.ratio} onFile=${f.onFile} onChange=${put} />`;
    case 'photos': return html`<${PhotosField} value=${v} onChange=${put} />`;
    case 'files': return html`<${FilesField} value=${v} label=${f.placeholder} onChange=${put} />`;
    case 'tags': return html`<${TagField} value=${v || []} onChange=${put} />`;
    case 'node': return f.render({ d, set, value: v, put });
    default: return html`<${Input} value=${v || ''} auto=${f.auto} placeholder=${f.placeholder} aria-label=${f.label} inputmode=${f.inputmode} list=${list && 'lf-' + f.id} onInput=${put} />${list && html`<datalist id=${'lf-' + f.id}>${list.map((x) => html`<option key=${x} value=${x} />`)}</datalist>`}`;
  }
}
/** 整理成要存的樣子：數字轉數字、文字去頭尾空白、必填的檢查 */
export function tidy(fields, d) {
  const out = { ...d };
  for (const f of fields) {
    if (f.when && !f.when(d)) continue;
    if (f.type === 'number' || f.type === 'money') out[f.id] = toNumber(f, d[f.id]);
    else if (typeof d[f.id] === 'string') out[f.id] = d[f.id].trim();
    if (f.required && empty(out[f.id])) throw Object.assign(new Error(typeof f.required === 'string' ? f.required : `還沒填「${f.label}」`), { field: f.id });
  }
  return out;
}
export function Form({ value, fields, save, close, ok = '儲存', remove, note, removeLabel = '刪除' }) {
  const [d, setD] = useState(value || {}), [err, setErr] = useState(null), [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(fields.some((f) => f.more && f.type !== 'toggle' && !empty(value?.[f.id]) && value?.[f.id] !== f.def));
  const set = (p) => { setErr(null); setD((o) => ({ ...o, ...p })); }, shown = fields.filter((f) => (!f.when || f.when(d)) && (!f.more || open));
  const submit = async () => {
    setBusy(true);
    try { const r = await save(tidy(fields, d)); close(r ?? true); } catch (e) { if (!e.field) console.warn(e); const f = fields.find((x) => x.id === e.field); if (f?.more) setOpen(true); setErr({ id: e.field, text: e.message }); setBusy(false); }
  };
  return html`<form class="lf-form" onSubmit=${(e) => { e.preventDefault(); if (!busy) submit(); }}>
    ${shown.map((f) => (f.type === 'node' && !f.label ? html`<div key=${f.id} class="lf-full">${Control({ f, d, set })}</div>` : html`<div key=${f.id} class=${cx(f.half ? 'lf-half' : 'lf-full', f.type === 'photo' && 'lf-pic')}><${Field} label=${f.type === 'photo' ? null : f.label} row=${f.type === 'toggle' || f.type === 'step'} hint=${typeof f.hint === 'function' ? f.hint(d) : f.hint} error=${err?.id === f.id ? err.text : null} end=${f.end}><${Control} f=${f} d=${d} set=${set} /></${Field}></div>`))}
    ${fields.some((f) => f.more && (!f.when || f.when(d))) && html`<button type="button" class="lf-more" aria-expanded=${open} onClick=${() => setOpen(!open)}><${Icon} n=${open ? 'chevron-up' : 'chevron-down'} />${open ? '收起' : '更多欄位'}</button>`}
    ${note && html`<p class="lf-note">${note}</p>`}${err && !fields.some((f) => f.id === err.id) && html`<p class="cz-err" role="alert">${err.text}</p>`}
    <${Foot} ok=${ok} busy=${busy} onOk=${submit} left=${remove && html`<${Btn} kind="plain" size="l" class="lf-del" icon="trash-2" aria-label=${removeLabel} onClick=${() => { close(null); remove(); }} />`} />
  </form>`;
}
/** 打開一張表單。回傳存好的東西；按掉回 undefined */
export const openForm = ({ title, sub, icon, size = 'm', ...form }) => sheet(({ close }) => html`<${Form} ...${form} close=${close} />`, { title, sub, icon, size }).done;
