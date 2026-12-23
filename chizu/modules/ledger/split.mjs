// 分帳：誰要給我、我要給誰。結清記成一筆「結清」，不會算進花費。
import { html } from '../../core/lib.mjs';
import { today } from '../../core/time.mjs';
import { Avatar, Btn, Card, Empty, IconBtn, List, Row, Section, copyText, menu, toast } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { entries, nameOf, record } from './data.mjs';
import { askAmount } from './ask.mjs';
import { money, num } from './money.mjs';
import { balances } from './sums.mjs';
import { Days } from './list.mjs';

const line = (o) => (o.amount > 0 ? `要給你 ${money(o.amount, o.currency)}` : `你要給他 ${money(-o.amount, o.currency)}`);
async function settle(b, o, ask) {
  const all = Math.abs(o.amount),
    v = ask ? await askAmount(o.amount > 0 ? `${b.name}這次還多少` : `這次還${b.name}多少`, o.currency, all) : all;
  if (!v) return;
  record({
    type: 'settle',
    dir: o.amount > 0 ? 'in' : 'out',
    person: b.name,
    personId: b.personId,
    title: o.amount > 0 ? `${b.name}還我` : `還${b.name}`,
    amount: v,
    currency: o.currency,
    date: today()
  });
  toast(v >= all ? `和${b.name}清了` : `記下了，還差 ${money(all - v, o.currency)}`, { undo: true, icon: 'handshake' });
}
/** 給對方看的明細 */
export function noteFor(b) {
  const l = b.list
    .filter((e) => e.type !== 'settle')
    .slice(0, 12)
    .map((e) => {
      const mine = e.split?.by ? -e.amount : e.split?.parts.find((p) => (p.personId || p.name) === b.key || p.name === b.name)?.amount || 0;
      return `${String(e.date).slice(5, 10).replace('-', '/')} ${nameOf(e)} ${num(Math.abs(mine))}${mine < 0 ? '（我欠你）' : ''}`;
    });
  return [
    `${b.name}，我們的帳：`,
    ...l,
    ...b.open.map((o) => (o.amount > 0 ? `一共 ${money(o.amount, o.currency)}，再麻煩你給我` : `一共我要給你 ${money(-o.amount, o.currency)}`))
  ].join('\n');
}
export function SplitPage({ id }) {
  const pane = usePane(),
    all = balances(entries()),
    open = all.filter((b) => b.open.length),
    done = all.filter((b) => !b.open.length),
    one = id && all.find((b) => b.key === id);
  if (one) return html`<div class="lg-part"><p class="lg-cap">${one.name}</p><p class="lg-total is-text">${one.open.length ? one.open.map(line).join('、') : '都清了'}</p>${one.open.length > 0 && html`<div class="lg-chips">${one.open.map((o) => html`<${Btn} key=${o.currency} size="s" icon="handshake" onClick=${() => settle(one, o)}>${o.amount > 0 ? '收到了' : '給了'}</${Btn}><${Btn} size="s" kind="plain" onClick=${() => settle(one, o, true)}>只還一部分</${Btn}>`)}<${Btn} size="s" kind="plain" icon="copy" onClick=${async () => { await copyText(noteFor(one)); toast('明細複製好了，貼給他就行', { icon: 'check' }); }}>複製明細</${Btn}></div>`}<${Days} list=${one.list} /></div>`;
  if (!all.length) return html`<${Empty} icon="users" title="還沒有分帳" text="記一筆的時候按「分帳」選人，誰欠誰多少就會列在這裡。" action=${html`<${Btn} onClick=${() => pane.go('#/ledger')}>記一筆</${Btn}>`} />`;
  const row = (b) => html`<${Row} key=${b.key} class="lg-row" lead=${html`<${Avatar} name=${b.name} size=${36} />`} title=${b.name} sub=${b.open.length ? b.open.map(line).join('、') : '都清了'} onClick=${() => pane.go('#/ledger/split/' + encodeURIComponent(b.key))} end=${b.open.length === 1 ? html`<${Btn} size="s" onClick=${() => settle(b, b.open[0])}>${b.open[0].amount > 0 ? '收到了' : '給了'}</${Btn}><${IconBtn} n="dots-three" size="s" label=${`${b.name}的其他選項`} onClick=${(e) => menu(e.currentTarget, [{ label: '只還一部分', icon: 'hand-coins', run: () => settle(b, b.open[0], true) }, { label: '複製明細給他', icon: 'copy', run: async () => { await copyText(noteFor(b)); toast('複製好了', { icon: 'check' }); } }])} />` : undefined} />`;
  return html`<div class="lg-splits">${open.length > 0 ? html`<${Section} title="還沒清的"><${Card}><${List}>${open.map(row)}</${List}></${Card}></${Section}>` : html`<p class="lg-hint">都清了，沒有誰欠誰。</p>`}${done.length > 0 && html`<${Section} title="清了的"><${Card}><${List}>${done.map(row)}</${List}></${Card}></${Section}>`}</div>`;
}
