// 首頁的收支小工具。數字和收支管理是同一份。
import { html } from '../../core/lib.mjs';
import { today, addDays, diffDays } from '../../core/time.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { IconBtn, cx } from '../../core/ui.mjs';
import { Box, Go } from '../today/widgets.mjs';
import * as L from './data.mjs';
import { Entry, Bar, Due, CatIcon, iconFor, budgetSay } from './parts.mjs';
import { openEntry } from './form.mjs';
import { shut } from './lock.mjs';
import { Funds1 } from './funds.mjs';

const Add = () => html`<${IconBtn} n="plus" size="s" label="記一筆收支" onClick=${() => openEntry()} />`, spend = () => { const m = L.monthKey(), [from, to] = L.monthSpan(m), list = L.pick({ from, to }); return { m, list, t: L.total(list) }; };
// 首頁常常攤開在別人看得到的地方，金額可以先遮起來
const Eye = () => { const on = settings.get('ledger.veil', false); return html`<${IconBtn} n=${on ? 'eye-off' : 'eye'} size="s" label=${on ? '顯示金額' : '遮住金額'} onClick=${() => settings.set('ledger.veil', on ? undefined : true)} />`; };
const Shut = ({ title, to = '#/ledger' }) => html`<${Box} title=${title} to=${to} action=${html`<${Add} />`}><p class="td-quiet">收支上鎖了，點標題打開。</p></${Box}>`;
export function month({ size }) {
  if (shut()) return html`<${Shut} title="這個月花費" />`;
  const { m, list, t } = spend(), b = L.budgetOf('all', m), top = L.byCat(list).slice(0, size === 'l' ? 6 : 3), hide = L.veiled();
  return html`<${Box} title="這個月花費" to="#/ledger" action=${html`<${Eye} /><${Add} />`}><div class="le-w"><p class="le-w-n"><b>${L.fmt(t.out)}</b>${size !== 's' && t.in > 0 && html`<small>收入 ${L.fmt(t.in)}</small>`}</p>${b && html`<${Bar} b=${b} /><p class="le-w-s">${hide ? `用了 ${Math.round((b.used / b.amount) * 100)}%` : budgetSay(b)}</p>`}
    ${size !== 's' && top.length > 0 && html`<ul>${top.map((g) => html`<li key=${g.cat.name}><${CatIcon} c=${g.cat} size="s" /><${Go} to=${`#/ledger?cat=${encodeURIComponent(g.cat.id || g.cat.name)}`}>${g.cat.name}</${Go}><b>${L.fmt(g.amount)}</b></li>`)}</ul>`}${!list.length && html`<p class="td-quiet">這個月還沒有紀錄。</p>`}</div></${Box}>`;
}
export function recent({ size }) {
  if (shut()) return html`<${Shut} title="最近收支" />`;
  const list = L.pick({ to: today() }).slice(0, { s: 3, m: 5, l: 10 }[size]);
  return html`<${Box} title="最近收支" to="#/ledger" action=${html`<${Add} />`}>${list.length ? html`<div class="le-w-l">${list.map((e) => html`<${Entry} key=${e.id} e=${e} day=${e.date !== today()} />`)}</div>` : html`<p class="td-quiet">還沒有收支紀錄。</p>`}</${Box}>`;
}
const soon = (n = 30) => L.ahead(addDays(today(), 1), addDays(today(), n));
export function next({ size }) {
  if (shut()) return html`<${Shut} title="固定收支" to="#/ledger/fixed" />`;
  const l = soon().slice(0, { s: 3, m: 4, l: 8 }[size]), say = (d) => { const n = diffDays(today(), d); return n === 1 ? '明天' : `${n} 天後`; };
  return html`<${Box} title="固定收支" to="#/ledger/fixed"><div class="le-w-l"><${Due} />${l.map(({ sub: s, date }) => html`<${Go} key=${s.id + date} to="#/ledger/fixed" class="le-row"><${CatIcon} c=${iconFor(s)} /><span class="le-row-t"><b>${L.nameOf(s)}</b><small>${say(date)}</small></span><span class=${cx('le-a', 'is-' + s.type)}><b>${s.type === 'in' ? '+' : ''}${L.fmt(s.amount, s.currency)}</b></span></${Go}>`)}${!l.length && !L.dueSubs().length && html`<p class="td-quiet">接下來 30 天沒有固定收支。</p>`}</div></${Box}>`;
}
export function fund({ size }) {
  if (shut()) return html`<${Shut} title="存錢目標" to="#/ledger/budget" />`;
  const l = L.funds().filter((f) => !f.done).slice(0, { s: 1, m: 2, l: 4 }[size]); return html`<${Box} title="存錢目標" to="#/ledger/budget">${l.length ? html`<div class="le-w-l">${l.map((f) => html`<${Funds1} key=${f.id} f=${f} />`)}</div>` : html`<p class="td-quiet">還沒有存錢目標。</p>`}</${Box}>`;
}
const act = { label: '記一筆', run: () => openEntry() }, hid = (to = '#/ledger') => ({ text: '上鎖了', to });
month.line = () => { if (shut()) return hid(); const { list, t } = spend(); return { text: list.length ? `花了 ${L.fmt(t.out)}` : '還沒有紀錄', to: '#/ledger', blank: !list.length && !L.budgetOf('all'), act }; };
recent.line = () => { if (shut()) return hid(); const e = L.pick({ to: today() })[0]; return { text: e ? `${L.nameOf(e)} ${L.fmt(e.amount, e.currency)}` : '還沒有紀錄', to: '#/ledger', blank: !e, act }; };
next.line = () => { if (shut()) return hid('#/ledger/fixed'); const d = L.dueSubs().filter((s) => !s.auto).length, s = soon()[0]; return { text: d ? `${d} 筆到期待確認` : s ? `${L.nameOf(s.sub)}，${diffDays(today(), s.date)} 天後` : '30 天內沒有', to: '#/ledger/fixed', blank: !d && !s }; };
fund.line = () => { if (shut()) return hid('#/ledger/budget'); const f = L.funds().find((x) => !x.done), x = f && L.fundOf(f); return { text: f ? `${titleOf(f)}，${x.p >= 1 ? '存到了' : `${Math.floor(x.p * 100)}%`}` : '還沒有目標', to: '#/ledger/budget', blank: !f }; };
