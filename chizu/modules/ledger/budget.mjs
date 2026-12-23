// 預算：一個總額，加上想特別留意的分類。設一次，之後每個月都用同一份，改了才換。
import { html, useState } from '../../core/lib.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Card, Field, Icon, Input, Section, toast } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { base, budgetOf, cats, entries, rates, setBudget } from './data.mjs';
import { money, num, work } from './money.mjs';
import { monthKey, shiftMonth, sumUp } from './sums.mjs';

const read = (v) => (String(v || '').trim() ? work(v) || 0 : 0);
export function BudgetPage() {
  const pane = usePane(),
    k = monthKey(today()),
    old = budgetOf(k),
    last = sumUp(
      entries().filter((e) => monthKey(e.date) === shiftMonth(k, -1)),
      rates()
    ),
    was = new Map(last.cats.map((c) => [c.name, c.value]));
  const [total, setTotal] = useState(old?.total ? String(old.total) : ''),
    [each, setEach] = useState(() => Object.fromEntries(Object.entries(old?.cats || {}).map(([n, v]) => [n, String(v)]))),
    sum = Object.values(each).reduce((s, v) => s + read(v), 0),
    all = read(total),
    list = cats('out').filter((c) => c.name !== '其他' || each[c.name]);
  const save = () => {
    setBudget(k, { total: all, cats: Object.fromEntries(Object.entries(each).map(([n, v]) => [n, read(v)])) });
    toast('預算設好了', { undo: true, icon: 'check' });
    pane.go('#/ledger/month/' + k, { replace: true });
  };
  return html`<form class="lg-form" onSubmit=${(e) => { e.preventDefault(); save(); }}><${Field} label="每個月打算花多少" hint=${last.out ? `上個月花了 ${money(last.out, base())}` : '不想設總額可以留空'}><${Input} inputmode="decimal" value=${total} placeholder="0" end=${base() === 'TWD' ? '元' : base()} onInput=${setTotal} /></${Field}>
    <${Section} title="想留意的分類" note=${sum ? `合計 ${num(sum)}` : undefined}><${Card}><div class="lg-lims">${list.map((c) => html`<label key=${c.name}><${Icon} n=${c.icon} size=${20} /><span><b>${c.name}</b>${was.get(c.name) ? html`<small>上個月 ${num(was.get(c.name))}</small>` : ''}</span><${Input} inputmode="decimal" value=${each[c.name] || ''} placeholder="不限" aria-label=${`${c.name}的預算`} onInput=${(v) => setEach((o) => ({ ...o, [c.name]: v }))} /></label>`)}</div></${Card}>${all > 0 && sum > all && html`<p class="lg-hint">分類加起來比總額多 ${num(sum - all)}。</p>`}</${Section}>
    <${Btn} type="submit" kind="primary" size="l" block>${old ? '存好' : '開始用預算'}</${Btn}></form>`;
}
