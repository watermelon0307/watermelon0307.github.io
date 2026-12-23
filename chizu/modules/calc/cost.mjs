// 專案成本：左邊列人力和費用，右邊像收據一樣把每一段加起來，最後是該開的價錢。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, IconBtn, Input, Select, Empty, EditText, Section, List, toast, copyText } from '../../core/ui.mjs';
import { Num } from './parts.mjs';
import { UNITS, costTotals, money } from './money.mjs';
import { newQuote } from './quote-data.mjs';
import { CostRow } from './sums.mjs';

const rowId = () => 'r' + Math.random().toString(36).slice(2, 8);
const HABIT = 'calc.cost.habits';
export function newCost(seed = {}) {
  const { reserve = 10, profit = 20, tax = 5 } = settings.peek(HABIT, {});
  return store.create('costing', { title: '', currency: 'TWD', people: [{ id: rowId(), role: '', rate: '', qty: 1, unit: 'day' }], costs: [], reserve, profit, tax, ...seed }, { label: '新的估算' });
}
/** 只給客戶看報價，不露出利潤：人力與費用按比例把預備金、利潤攤進去 */
function toQuote(o) {
  const t = costTotals(o), k = t.labor + t.other ? t.before / (t.labor + t.other) : 1;
  const items = [...o.people.filter((p) => p.role || p.rate).map((p) => ({ name: p.role || '人力', qty: p.unit === 'fixed' ? 1 : Number(p.qty) || 1, unit: UNITS.find((u) => u.v === p.unit)?.label.replace('一次', '式') || '式', price: Math.round((Number(p.rate) || 0) * k) })), ...o.costs.filter((c) => c.name || c.amount).map((c) => ({ name: c.name || '其他費用', qty: 1, unit: '式', price: Math.round((Number(c.amount) || 0) * k) }))];
  return newQuote({ title: o.title, items, tax: { mode: o.tax ? 'add' : 'none', rate: o.tax || 0 } });
}

const Percent = ({ label, hint, value, onChange }) => html`<label class="calc-pct"><span>${label}<small>${hint}</small></span><${Num} label=${label} value=${value} onChange=${(v) => onChange(v === '' ? 0 : v)} end="%" /></label>`;
function Editor({ o }) {
  const pane = usePane(), t = costTotals(o), put = (patch, merge) => store.update(o.id, patch, { label: '改估算', merge: merge && 'cost-' + o.id }), wide = pane.size !== 'narrow';
  const edit = (key, id, patch) => put({ [key]: o[key].map((r) => (r.id === id ? { ...r, ...patch } : r)) }, true), drop = (key, id) => put({ [key]: o[key].filter((r) => r.id !== id) }), add = (key, row) => put({ [key]: [...o[key], { id: rowId(), ...row }] });
  const share = (patch) => { put(patch, true); settings.set(HABIT, (h) => ({ ...h, ...patch })); };
  const copy = async () => { const lines = [o.title || '專案成本', ...o.people.filter((p) => p.rate).map((p) => `${p.role || '人力'} ${money(p.rate)}${p.unit === 'fixed' ? '' : ` × ${p.qty} ${UNITS.find((u) => u.v === p.unit)?.label}`}`), ...o.costs.filter((c) => c.amount).map((c) => `${c.name || '費用'} ${money(c.amount)}`), `成本 ${money(t.cost)}`, `報價（含稅）${money(t.total)}`]; if (await copyText(lines.join('\n'))) toast('複製好了'); };
  const more = [{ label: '複製成文字', icon: 'copy', run: copy }, { label: '再開一張一樣的', icon: 'files', run: () => pane.go('#/calc/cost/' + newCost({ ...o, id: undefined, title: o.title && o.title + '（複本）', createdAt: undefined, updatedAt: undefined }).id) }, '-', { label: '刪掉', icon: 'trash-2', danger: true, run: () => { store.remove(o.id, { label: '刪掉估算' }); toast('刪掉了', { undo: true }); pane.go('#/calc/cost', { replace: true }); } }];
  const receipt = html`<aside class="calc-receipt"><dl><div><dt>人力</dt><dd>${money(t.labor)}</dd></div>${t.other > 0 && html`<div><dt>其他費用</dt><dd>${money(t.other)}</dd></div>`}${t.spare > 0 && html`<div><dt>預備金 ${o.reserve}%</dt><dd>${money(t.spare)}</dd></div>`}<div class="is-sub"><dt>成本</dt><dd>${money(t.cost)}</dd></div><div><dt>利潤 ${o.profit}%</dt><dd>${money(t.earn)}</dd></div>${t.tax > 0 && html`<div><dt>稅 ${o.tax}%</dt><dd>${money(t.tax)}</dd></div>`}<div class="is-total"><dt>要開多少</dt><dd>${money(t.total)}</dd></div></dl><${Btn} kind="primary" block icon="receipt-text" disabled=${!t.total} onClick=${() => { const q = toQuote(o); toast('變成報價單了', { icon: 'check-circle' }); pane.go('#/calc/quote/' + q.id); }}>變成報價單</${Btn}></aside>`;
  return html`<${Page} class="calc" back title=${html`<h1><${EditText} value=${o.title} placeholder="專案叫什麼" onSave=${(title) => put({ title })} /></h1>`} more=${more}><div class=${wide ? 'calc-cost is-wide' : 'calc-cost'}><div>
    <${Section} title="人力"><ul class="calc-rows">${o.people.map((p) => html`<li key=${p.id} class="is-person"><${Input} value=${p.role} onInput=${(role) => edit('people', p.id, { role })} placeholder="做什麼的人" aria-label="角色" /><${Num} label="費率" value=${p.rate} onChange=${(rate) => edit('people', p.id, { rate })} placeholder="單價" />${p.unit !== 'fixed' && html`<${Num} label="數量" value=${p.qty} onChange=${(qty) => edit('people', p.id, { qty })} />`}<${Select} label="單位" value=${p.unit} options=${UNITS} onChange=${(unit) => edit('people', p.id, { unit })} /><${IconBtn} n="x" size="s" label="拿掉這一列" onClick=${() => drop('people', p.id)} /></li>`)}</ul><${Btn} size="s" kind="plain" icon="plus" onClick=${() => add('people', { role: '', rate: '', qty: 1, unit: 'day' })}>加一個人</${Btn}></${Section}>
    <${Section} title="其他費用"><ul class="calc-rows">${o.costs.map((c) => html`<li key=${c.id} class="is-cost"><${Input} value=${c.name} onInput=${(name) => edit('costs', c.id, { name })} placeholder="授權、場地、交通…" aria-label="費用名稱" /><${Num} label="金額" value=${c.amount} onChange=${(amount) => edit('costs', c.id, { amount })} placeholder="金額" /><${IconBtn} n="x" size="s" label="拿掉這一列" onClick=${() => drop('costs', c.id)} /></li>`)}</ul><${Btn} size="s" kind="plain" icon="plus" onClick=${() => add('costs', { name: '', amount: '' })}>加一筆費用</${Btn}></${Section}>
    <${Section} title="再加上"><div class="calc-pcts"><${Percent} label="預備金" hint="怕漏估、來回修改" value=${o.reserve} onChange=${(reserve) => share({ reserve })} /><${Percent} label="利潤" hint="成本的幾 %" value=${o.profit} onChange=${(profit) => share({ profit })} /><${Percent} label="稅" hint="不用開發票就填 0" value=${o.tax} onChange=${(tax) => share({ tax })} /></div></${Section}></div>${receipt}</div></${Page}>`;
}
export default function Cost({ rest }) {
  const pane = usePane(), o = rest[0] ? store.get(rest[0]) : null, all = store.all('costing').slice().sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)), start = () => pane.go('#/calc/cost/' + newCost().id);
  if (o && !o.deletedAt) return html`<${Editor} key=${o.id} o=${o} />`;
  return html`<${Page} class="calc" back title="專案成本" actions=${all.length > 0 && html`<${Btn} kind="primary" size="s" icon="plus" onClick=${start}>新的估算</${Btn}>`}>${all.length ? html`<${List}>${all.map((x) => CostRow({ o: x, go: pane.go }))}</${List}>` : html`<${Empty} icon="hand-coins" title=${rest[0] ? '這份估算不在了' : '算一個案子要花多少'} text=${rest[0] ? '可能被刪掉了，可以到垃圾桶找找看。' : '人要幾天、要買什麼，加上預備金和利潤，就知道該開多少。'} action=${html`<${Btn} kind="primary" onClick=${start}>開始估</${Btn}>`} />`}</${Page}>`;
}
