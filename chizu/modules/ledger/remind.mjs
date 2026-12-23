// 要付的錢的提醒：固定收支、訂閱、信用卡帳單、試用到期。按「記下」才記帳。
import { addDays, atISO, today } from '../../core/time.mjs';
import { subs } from '../subs/data.mjs';
import { dueIn } from './due.mjs';
import { money } from './money.mjs';
import { ahead, pay, pending, roll } from './plan.mjs';

const AT = '09:30',
  early = (d) => (d.what === 'card' ? 3 : (d.item.remind ?? (d.what === 'sub' ? 3 : 1)));
const body = (d) => [d.amount ? money(d.amount, d.currency) : '', d.what === 'sub' && d.item.quit ? '你說想取消，現在還來得及' : ''].filter(Boolean).join('・');
export function list() {
  roll();
  const t = today(),
    out = [];
  for (const d of [...pending(), ...ahead(45)]) {
    const where = d.what === 'sub' ? '#/subs/' + d.id : d.what === 'card' ? '#/ledger/accounts/' + d.id : '#/ledger/bills',
      income = d.type === 'in',
      n = Math.max(0, early(d)),
      first = addDays(d.date, -n);
    if (n > 0 && first >= t)
      out.push({
        key: `pay:${d.key}:early`,
        at: atISO(first, AT),
        title: `${d.title}${dueIn(d.date, first)}${income ? '會進來' : d.what === 'sub' ? '扣款' : '要付'}`,
        body: body(d),
        icon: d.icon || 'wallet',
        open: where
      });
    if (d.date >= t)
      out.push({
        key: `pay:${d.key}`,
        at: atISO(d.date, AT),
        title: `今天${income ? '應該收到' : d.what === 'sub' ? '扣款：' : '要付'}${d.title}`,
        body: body(d),
        icon: d.icon || 'wallet',
        open: where,
        ...(d.amount && d.what !== 'card' && { actions: [{ id: 'pay', label: '記下', run: () => pay(d) }] })
      });
  }
  for (const s of subs())
    if (s.trial && s.state === 'trial' && s.trial >= t)
      out.push({
        key: `trial:${s.id}:${s.trial}`,
        at: atISO(addDays(s.trial, -2) >= t ? addDays(s.trial, -2) : s.trial, AT),
        title: `${s.title} 的試用快結束了`,
        body: `${dueIn(s.trial, t)}開始收費，不想續就先取消`,
        icon: 'hourglass',
        open: '#/subs/' + s.id
      });
  return out;
}
