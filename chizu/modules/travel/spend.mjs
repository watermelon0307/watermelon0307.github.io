// 花費：就是記帳裡連到這一趟的那幾筆，這裡加的記帳也看得到。預算和實際放在一起看。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtDate, today } from '../../core/time.mjs';
import { Btn, Empty, Input, cx, prompt, toast, loadCSS } from '../../core/ui.mjs';
import { hasRates, rateNote, rateOf } from '../calc/rates.mjs';
import { entries, rates, record, say } from '../ledger/data.mjs';
import { CODES, money, nameOf } from '../ledger/money.mjs';
import { costOf } from '../ledger/sums.mjs';
import { openForm } from '../home/life/form.mjs';
import { attempt, groupBy, sum } from '../home/life/kit.mjs';
import { currencyOf, trips } from './data.mjs';
import { daysOfTrip } from './facts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const mine = (t) => (e) => e.links?.some((l) => l.to === t.id), isOut = (e) => !e.type || e.type === 'out';
export const spentIn = (t) => entries().filter((e) => isOut(e) && mine(t)(e));
/** 旅行期間記的、還沒放進這一趟的 */
const near = (t) => (t.start ? entries().filter((e) => isOut(e) && !mine(t)(e) && !e.links?.some((l) => trips.peek(l.to)) && !e.billId && !e.subId && String(e.date).slice(0, 10) >= t.start && String(e.date).slice(0, 10) <= t.end) : []);
export const spend = (t, d, opts) => record({ category: '旅行', ...d, links: [{ to: t.id, rel: '旅行' }], tags: [...new Set([...(d.tags || []), t.title.slice(0, 20)])] }, { label: `記下「${d.title}」`, ...opts });
export function totals(t) { const list = spentIn(t), r = rates(), cost = (e) => costOf(e, r), known = list.filter((e) => cost(e) !== null); return { list, total: sum(known, cost), unknown: list.length - known.length, cats: [...groupBy(known, (e) => e.category || '其他')].map(([name, l]) => ({ name, total: sum(l, cost) })).sort((a, b) => b.total - a.total) }; }
/** 「拉麵 1200」沒寫幣別的，在國外就當成當地的錢 */
const asLocal = (t, text, on) => { const cur = currencyOf(t); return on && cur !== 'TWD' && !/元|塊|[$¥€£₩฿]|[A-Z]{3}|日幣|日圓|韓|美|歐|泰|港|台幣/i.test(text) ? `${text} ${cur}` : text; };

const TONE = ['sea', 'caramel', 'matcha', 'strawberry', 'taro', 'cheese'];
export function Spend({ t }) {
  const pane = usePane(), { list, total, unknown, cats } = totals(t), cur = currencyOf(t), [local, setLocal] = useState(cur !== 'TWD'), [v, set] = useState(''), days = daysOfTrip(t), extra = near(t), budget = Number(t.budget) || 0, over = budget && total > budget, rate = cur !== 'TWD' && hasRates() ? rateOf(cur, 'TWD') : null;
  const add = () => { const r = say(asLocal(t, v, local)), items = r.items.filter((x) => x.amount > 0); if (!items.length) { toast('要有金額，像「拉麵 1200」', { tone: 'warn' }); return; } attempt(() => items.map((x) => spend(t, { ...x, date: x.date || inTrip(t) })), `記了 ${items.map((x) => `${x.title || x.category} ${money(x.amount, x.currency || 'TWD')}`).join('、')}`); set(''); };
  const setBudget = async () => { const x = await prompt({ title: '這趟預算多少台幣？', value: budget ? String(budget) : '', placeholder: '35000', ok: '好' }); if (x === null) return; trips.save(t.id, { budget: Number(String(x).replace(/[^\d.]/g, '')) || null }, { label: '改預算' }); };
  const adopt = () => attempt(() => store.tx(`${extra.length} 筆算進「${t.title}」`, () => extra.forEach((e) => store.update(e.id, { links: [...(e.links || []), { to: t.id, rel: '旅行' }] }))), `${extra.length} 筆算進來了`), byDay = [...groupBy(list, (e) => String(e.date).slice(0, 10))].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  return html`<div class="tv-money"><div><small>花了</small><b>${money(Math.round(total))}</b></div><button type="button" onClick=${setBudget}><small>${!budget ? '還沒有預算' : over ? '超過預算' : '還可以花'}</small><b class=${cx(over && 'is-over')}>${budget ? money(Math.round(Math.abs(budget - total))) : '設一個'}</b></button></div>
    ${total > 0 && html`<div class="tv-bar" role="img" aria-label=${cats.map((c) => `${c.name} ${money(Math.round(c.total))}`).join('、')}>${cats.map((c, i) => html`<i key=${c.name} style=${{ width: (c.total / Math.max(total, budget || 0)) * 100 + '%', background: `var(--${TONE[i % TONE.length]})` }}></i>`)}</div><ul class="tv-cats">${cats.slice(0, 6).map((c, i) => html`<li key=${c.name}><i style=${{ background: `var(--${TONE[i % TONE.length]})` }}></i>${c.name}<b>${money(Math.round(c.total))}</b></li>`)}</ul>`}
    ${unknown > 0 && html`<p class="lf-note">${unknown} 筆外幣還沒有匯率，沒算進來。到「計算機」更新一次匯率就會加上。</p>`}${rate && html`<p class="lf-note">1 ${nameOf(cur)} 大約 ${rate < 1 ? rate.toFixed(3) : rate.toFixed(2)} 元。${rateNote()}</p>`}
    <div class="tv-quick"><${Input} value=${v} icon="plus" placeholder=${local ? '拉麵 1200' : '計程車 350'} aria-label="記一筆花費" onInput=${set} onEnter=${add} end=${v.trim() ? html`<${Btn} size="s" onClick=${add}>記下</${Btn}>` : cur !== 'TWD' && html`<button type="button" class="tv-cur" onClick=${() => setLocal(!local)}>${local ? nameOf(cur) : '台幣'}</button>`} /></div>
    ${extra.length > 0 && html`<p class="tv-near"><span>這幾天在記帳另外有 ${extra.length} 筆</span><${Btn} size="s" onClick=${adopt}>算進這一趟</${Btn}></p>`}
    ${!list.length ? html`<${Empty} small icon="wallet" title="還沒有花費" text="上面打「拉麵 1200」就記好了，記帳那邊也會有。" />` : byDay.map(([d, l]) => html`<section class="tv-spent" key=${d}><h2>${days.includes(d) ? `第 ${days.indexOf(d) + 1} 天` : d < (t.start || '9') ? '出發前' : '回來後'}<small>${fmtDate(d)}</small></h2><ul>${l.map((e) => html`<li key=${e.id}><button type="button" onClick=${() => pane.go('#/ledger/' + e.id)}><span><b>${e.title || e.category}</b><small>${e.category}</small></span><em>${money(e.amount, e.currency)}</em></button></li>`)}</ul></section>`)}`;
}
const inTrip = (t) => { const d = today(); return t.start && (d < t.start || d > t.end) && d > t.end ? t.end : d; };
export const openSpend = (t, value = {}) => { const cur = currencyOf(t); return openForm({
  title: '記一筆花費', size: 's', ok: '記下', value: { currency: cur, category: '餐飲', date: inTrip(t), ...value, title: value.title || '' }, fields: [{ id: 'title', label: '花在哪', required: '寫一下花在哪', auto: !value.title }, { id: 'amount', label: '多少', type: 'number', half: true, min: 0, required: '填上金額', auto: !!value.title }, { id: 'currency', label: '哪國的錢', type: 'pick', half: true, options: [...new Set([cur, 'TWD', ...CODES])].map((c) => ({ v: c, label: nameOf(c) })) }, { id: 'category', type: 'opts', cols: 4, options: ['餐飲', '交通', '購物', '娛樂', '旅行', '日用', '醫療', '其他'].map((x) => ({ v: x, label: x === '旅行' ? '住宿' : x })) }, { id: 'date', label: '哪天', type: 'date', required: true }],
  save: (d) => { if (!(Number(d.amount) > 0)) throw Object.assign(new Error('金額要大於 0'), { field: 'amount' }); return spend(t, { ...d, amount: Number(d.amount) }); }
}).then((e) => { if (e?.id) toast(`${e.title} ${money(e.amount, e.currency)}`, { undo: true }); return e; }); };
