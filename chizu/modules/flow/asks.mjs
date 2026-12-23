// 等你確認：看內容、改一改、同意或拒絕。執行面板、浮窗、快捷面板共用同一個。
import { html, useState } from '../../core/lib.mjs';
import { Btn, Area, Input, Toggle, Select, Field, DateField, Md, toast } from '../../core/ui.mjs';
import { approve } from '../../flow/index.mjs';

/** 正在等你回答的步驟 → [{ key, ask, node }] */
export const asksOf = (run) => Object.entries(run?.nodes || {}).filter(([, s]) => s.status === 'approval').map(([key, s]) => ({ key, ask: s.ask || {}, node: run.flow?.nodes.find((n) => n.id === key.slice(key.lastIndexOf('.') + 1)) }));

const textOf = (v) => (v == null ? '' : typeof v === 'string' ? v : Array.isArray(v) ? v.map((x) => `- ${x?.title || x?.name || (typeof x === 'object' ? JSON.stringify(x) : x)}`).join('\n') : v.title || v.text || '```\n' + JSON.stringify(v, null, 2) + '\n```');
function One({ f, v, set }) {
  if (f.type === 'toggle') return html`<${Field} label=${f.label} row><${Toggle} on=${!!v} label=${f.label} onChange=${set} /></${Field}>`;
  if (f.type === 'select') return html`<${Field} label=${f.label} hint=${f.hint}><${Select} label=${f.label} value=${v} onChange=${set} options=${(typeof f.options === 'function' ? f.options({}) : f.options || []).map((o) => (typeof o === 'object' ? o : { v: o, label: o }))} /></${Field}>`;
  if (f.type === 'date') return html`<${Field} label=${f.label} hint=${f.hint}><${DateField} label=${f.label} value=${v} onChange=${set} /></${Field}>`;
  if (f.type === 'longtext') return html`<${Field} label=${f.label} hint=${f.hint}><${Area} value=${v || ''} onInput=${set} placeholder=${f.placeholder} aria-label=${f.label} /></${Field}>`;
  return html`<${Field} label=${f.label} hint=${f.hint}><${Input} type=${f.type === 'number' ? 'number' : 'text'} value=${v ?? ''} placeholder=${f.placeholder} aria-label=${f.label} onInput=${(x) => set(f.type === 'number' && x !== '' ? +x : x)} /></${Field}>`;
}
/** compact：放在浮窗裡的矮版 */
export function Approve({ run, item, compact, onDone }) {
  const { key, ask, node } = item, p = node?.params || {}, form = Array.isArray(ask.fields) ? ask.fields : null, first = textOf(ask.value ?? ask.show), canEdit = !form && (ask.allowEdit ?? p.allowEdit ?? false) && typeof (ask.value ?? ask.show) === 'string';
  const [edit, setEdit] = useState(false), [text, setText] = useState(first), [note, setNote] = useState(''), [say, setSay] = useState(false), [vals, setVals] = useState(() => Object.fromEntries((form || []).map((f) => [f.id, f.default ?? (f.type === 'toggle' ? false : '')])));
  const need = (form || []).filter((f) => f.required && (vals[f.id] === '' || vals[f.id] == null)), late = +(ask.timeoutMinutes ?? p.timeoutMinutes) || 0;
  const answer = (ok) => { const done = approve(run.id, key, { ok, value: form ? vals : canEdit && text !== first ? text : ask.value ?? ask.show, note: note.trim() || undefined }); if (done === false) toast('這一步已經不在等了，可能在別的分頁回答過。', { tone: 'warn' }); onDone?.(ok); };
  return html`<div class=${compact ? 'fs-ok is-compact' : 'fs-ok'} role="group" aria-label=${ask.title || '等你確認'}><b>${ask.title || '看過之後再繼續'}</b>
    ${form ? html`<div class="fs-okf">${form.map((f) => html`<${One} key=${f.id} f=${f} v=${vals[f.id]} set=${(v) => setVals((o) => ({ ...o, [f.id]: v }))} />`)}</div>` : edit ? html`<${Area} rows=${6} max=${420} value=${text} onInput=${setText} auto aria-label="修改內容" />` : text && html`<div class="fs-okt cz-scroll" tabindex="0"><${Md} text=${text} /></div>`}
    ${say && html`<${Input} value=${note} onInput=${setNote} auto placeholder="想留一句話（會記在紀錄裡）" aria-label="備註" />`}
    <footer><${Btn} kind="primary" size=${compact ? 's' : 'm'} icon="check" disabled=${need.length > 0} title=${need.length ? `還沒填：${need.map((f) => f.label).join('、')}` : undefined} onClick=${() => answer(true)}>${form ? '送出' : '同意，繼續'}</${Btn}><${Btn} size=${compact ? 's' : 'm'} onClick=${() => answer(false)}>${form ? '不填了' : '不同意'}</${Btn}>
      ${canEdit && html`<${Btn} size=${compact ? 's' : 'm'} kind="plain" icon=${edit ? 'eye' : 'pencil'} onClick=${() => setEdit(!edit)}>${edit ? '看結果' : '修改'}</${Btn}>`}${!compact && !say && html`<${Btn} kind="plain" onClick=${() => setSay(true)}>加備註</${Btn}>`}</footer>
    ${late > 0 && !compact && html`<small>${late >= 60 ? `${+(late / 60).toFixed(1)} 小時` : `${late} 分鐘`}內沒有回答，會${(ask.onTimeout ?? p.onTimeout) === 'skip' ? '略過這一步' : '停下來'}。</small>`}</div>`;
}
