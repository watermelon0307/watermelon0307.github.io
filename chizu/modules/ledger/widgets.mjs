// 今日頁的小工具：今天花了、本月預算、即將扣款。外框由今日頁負責。
import { html } from '../../core/lib.mjs';
import { addDays, today } from '../../core/time.mjs';
import { Btn, List, Progress, Row, loadCSS, toast } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { Box } from '../today/widgets.mjs';
import { base, budgetOf, entries, myCats, rates } from './data.mjs';
import { catIcon } from './cats.mjs';
import { dueIn } from './due.mjs';
import { money, num } from './money.mjs';
import { ahead, pay, pending } from './plan.mjs';
import { budgetState, monthKey, sumUp } from './sums.mjs';
import { Bars } from './month.mjs';
import { askAmount } from './ask.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const unit = () => (base() === 'TWD' ? '元' : base());
export function Today({ size }) {
  const pane = usePane(),
    t = today(),
    all = entries(),
    s = sumUp(
      all.filter((e) => String(e.date).startsWith(t)),
      rates()
    ),
    week =
      size !== 's' &&
      Array.from({ length: 7 }, (_, i) => {
        const date = addDays(t, i - 6);
        return {
          date,
          value: Math.round(
            sumUp(
              all.filter((e) => String(e.date).startsWith(date)),
              rates()
            ).out
          )
        };
      });
  return html`<${Box} title="今天花了" to=${'#/ledger/month/' + monthKey(t) + '?day=' + t}><div class="lg lg-w"><p class="lg-total"><b>${num(s.out)}</b><span>${unit()}</span></p>${week && week.some((d) => d.value) && html`<${Bars} data=${week} height=${104} labels="all" />`}<div><${Btn} size="s" icon="plus" onClick=${() => pane.go('#/ledger')}>記一筆</${Btn}></div></div></${Box}>`;
}
export function Budget() {
  const t = today(),
    k = monthKey(t),
    sum = sumUp(
      entries().filter((e) => monthKey(e.date) === k),
      rates()
    ),
    b = budgetState(budgetOf(k), sum, k, t),
    pane = usePane();
  return html`<${Box} title="本月預算" to="#/ledger/month"><div class="lg lg-w">${b?.total ? html`<p class="lg-total"><b>${num(Math.abs(b.total.left))}</b><span>${unit()}</span></p><${Progress} value=${b.total.used} max=${b.total.limit} label="預算用了多少" /><p class="lg-hint">${b.total.left >= 0 ? `還可以花，剩 ${b.days} 天${b.perDay ? `，一天 ${num(b.perDay)}` : ''}` : `比預算多，剩 ${b.days} 天`}</p>` : html`<p class="lg-hint">這個月花了 ${money(sum.out, base())}，還沒設預算。</p><div><${Btn} size="s" icon="target" onClick=${() => pane.go('#/ledger/budget')}>設定預算</${Btn}></div>`}</div></${Box}>`;
}
export function Due({ size }) {
  const t = today(),
    pane = usePane(),
    wait = pending(),
    next = ahead(30),
    list = [...wait, ...next].slice(0, { s: 3, m: 5, l: 9 }[size] || 4),
    open = (d) => pane.go(d.what === 'sub' ? '#/subs/' + d.id : d.what === 'card' ? '#/ledger/accounts/' + d.id : '#/ledger/bills'),
    ok = async (d) => {
      try {
        const amount = d.amount || (await askAmount(`${d.title}這次多少錢`, d.currency));
        if (amount) {
          pay(d, { amount });
          toast(`記下了 ${d.title}`, { undo: true, icon: 'check' });
        }
      } catch (e) {
        toast(e.message, { tone: 'bad' });
      }
    };
  return html`<${Box} title="即將扣款" to="#/ledger/bills" note=${wait.length ? `${wait.length} 筆等你確認` : undefined}><div class="lg lg-w">${list.length ? html`<${List}>${list.map((d) => html`<${Row} key=${d.key} class="lg-row" icon=${d.icon || (d.what === 'bill' ? catIcon(d.category, d.type, myCats()) : 'repeat')} title=${d.title} sub=${dueIn(d.date, t)} meta=${html`<span class="lg-n">${d.amount ? (d.currency === base() ? num(d.amount) : money(d.amount, d.currency)) : ''}</span>`} onClick=${() => open(d)} end=${wait.includes(d) ? html`<${Btn} size="s" onClick=${() => ok(d)}>記下</${Btn}>` : undefined} />`)}</${List}>` : html`<p class="lg-hint">接下來 30 天沒有要付的。</p>`}</div></${Box}>`;
}
