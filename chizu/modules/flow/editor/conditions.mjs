// 條件產生器：選變數、選比較方式、填值，下面用一句白話唸給你聽。可以巢狀一層（「其中一組」）。
import { html } from '../../../core/lib.mjs';
import { Btn, IconBtn, Icon, Seg, Select, Input, cx } from '../../../core/ui.mjs';
import { OPS, describeConditions } from '../../../flow/index.mjs';
import { VarButton, VarInput, varsFor } from './vars.mjs';
import { fieldName } from './words.mjs';

const EMPTY = { left: '', op: 'eq', right: '' }, unary = (op) => !!OPS.find((o) => o.id === op)?.unary;
const pathOf = (left) => /^\s*\{\{\s*([^|}]+?)\s*(\|[^}]*)?\}\}\s*$/.exec(left || '');
// 左邊是什麼種類，決定先給哪些比較方式
const FIT = { number: ['eq', 'ne', 'gt', 'gte', 'lt', 'lte'], list: ['gt', 'gte', 'lt', 'lte', 'eq', 'has', 'lacks', 'empty', 'filled'], toggle: ['eq'], date: ['before', 'after', 'eq', 'empty', 'filled'], datetime: ['before', 'after', 'eq', 'empty', 'filled'], text: ['has', 'lacks', 'eq', 'ne', 'empty', 'filled', 'matches', 'gt', 'gte', 'lt', 'lte', 'before', 'after'] };
const opsFor = (type) => [...new Set([...(FIT[type] || FIT.text), ...OPS.map((o) => o.id)])].map((id) => { const o = OPS.find((x) => x.id === id); return { v: id, label: o.name }; });

function Rule({ s, id, rule, vars, onChange, onDrop }) {
  const m = pathOf(rule.left), v = m && vars.find((x) => x.path === m[1]), type = m?.[2]?.includes('count') ? 'number' : v?.type || 'text';
  const left = (x) => { const p = pathOf(x), t = p?.[2]?.includes('count') ? 'number' : vars.find((y) => y.path === p?.[1])?.type; const fit = FIT[t]; onChange({ ...rule, left: x, op: fit && (!rule.left || !fit.includes(rule.op)) ? fit[0] : rule.op, right: t === 'toggle' ? 'true' : t !== 'toggle' && type === 'toggle' ? '' : rule.right }); };
  return html`<div class="fe-rule"><div class="fe-rule-1"><${VarButton} s=${s} id=${id} value=${rule.left} onChange=${left} label="比較什麼" /><${IconBtn} n="x" size="s" label="拿掉這個條件" onClick=${onDrop} /></div>
    <div class="fe-rule-2"><${Select} value=${rule.op} options=${opsFor(type)} onChange=${(op) => onChange({ ...rule, op })} label="比較方式" />
      ${!unary(rule.op) && (type === 'toggle' ? html`<${Seg} value=${String(rule.right) === 'false' ? 'false' : 'true'} options=${[{ v: 'true', label: '是' }, { v: 'false', label: '否' }]} onChange=${(right) => onChange({ ...rule, right })} label="是或否" />` : (type === 'number' || type === 'list') && !String(rule.right ?? '').includes('{{') && !['has', 'lacks'].includes(rule.op) ? html`<${Input} type="number" inputmode="decimal" value=${rule.right} placeholder="數字" aria-label="比較的數字" onInput=${(right) => onChange({ ...rule, right })} />` : html`<${VarInput} s=${s} id=${id} value=${rule.right} onChange=${(right) => onChange({ ...rule, right })} label="比較的值" placeholder=${rule.op === 'matches' ? '規則，例如 ^報告' : '填值'} />`)}</div></div>`;
}
function Group({ s, id, value, vars, onChange, onDrop, nested }) {
  const rules = value.rules || [], set = (i, r) => onChange({ ...value, rules: rules.map((x, j) => (j === i ? r : x)) }), drop = (i) => onChange({ ...value, rules: rules.filter((_, j) => j !== i) });
  return html`<div class=${cx('fe-cond', nested && 'is-in')}>${(rules.length > 1 || nested) && html`<div class="fe-cond-h"><${Seg} size="s" value=${value.op || 'and'} options=${[{ v: 'and', label: '全部成立' }, { v: 'or', label: '一個就好' }]} onChange=${(op) => onChange({ ...value, op })} label="條件怎麼合" />${nested && html`<${IconBtn} n="x" size="s" label="拿掉這一組" onClick=${onDrop} />`}</div>`}
    ${rules.map((r, i) => (r.rules ? html`<${Group} key=${i} nested s=${s} id=${id} value=${r} vars=${vars} onChange=${(x) => set(i, x)} onDrop=${() => drop(i)} />` : html`<${Rule} key=${i} s=${s} id=${id} rule=${r} vars=${vars} onChange=${(x) => set(i, x)} onDrop=${() => drop(i)} />`))}
    <div class="fe-cond-f"><${Btn} size="s" icon="plus" onClick=${() => onChange({ op: value.op || 'and', rules: [...rules, { ...EMPTY }] })}>加條件</${Btn}>${!nested && rules.length > 0 && html`<${Btn} size="s" kind="plain" onClick=${() => onChange({ op: value.op || 'and', rules: [...rules, { op: 'or', rules: [{ ...EMPTY }] }] })}>加一組</${Btn}>`}</div></div>`;
}
// 只寫欄位名的（篩選清單）換成中文，念起來才像一句話
const named = (r) => (r.rules ? { ...r, rules: r.rules.map(named) } : /^\w+$/.test(r.left || '') && fieldName(r.left) !== r.left ? { ...r, left: fieldName(r.left) } : r);
export function Conditions({ s, id, value, onChange }) {
  const v = Array.isArray(value) ? { op: 'and', rules: value } : value?.rules ? value : { op: 'and', rules: [] }, vars = varsFor(s, id), done = (v.rules || []).filter((r) => r.rules?.length || r.left);
  return html`<div class="fe-conds"><${Group} s=${s} id=${id} value=${v} vars=${vars} onChange=${onChange} />${done.length > 0 && html`<p class="fe-say"><${Icon} n="split" />${describeConditions({ ...v, rules: done.map(named) }, s.flow.value)}</p>`}</div>`;
}
