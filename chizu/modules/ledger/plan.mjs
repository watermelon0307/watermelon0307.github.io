// 要付的錢：把固定收支、訂閱、信用卡帳單合在一起。只列出來等使用者按，不會自己記帳。
import { store } from '../../core/store.mjs';
import { addDays, today } from '../../core/time.mjs';
import { patchSub, subs } from '../subs/data.mjs';
import { accounts, bills, entries, record } from './data.mjs';
import { handled, rolled, statement, toConfirm, upcoming } from './due.mjs';

export const cards = (t = today()) =>
  accounts()
    .filter((a) => a.type === 'card' && a.closeDay)
    .map((a) => ({ ...a, st: statement(a, entries(), t) }));
export const sources = (t = today()) => ({ bills: bills(), subs: subs(), cards: cards(t) });
/** 等你確認的 */
export const pending = (t = today()) => toConfirm(sources(t), t);
/** 接下來幾天要付的（今天到期的固定收支在 pending） */
export const ahead = (days = 30, t = today()) => upcoming(sources(t), t, addDays(t, days)).filter((d) => d.what === 'card' || d.date > t);

const mark = (d) => {
  const x = d.what === 'sub' ? subs().find((s) => s.id === d.id) : store.peek(d.id);
  if (!x) return;
  const p = handled(x, d.date, today());
  return d.what === 'sub' ? patchSub(d.id, p) : store.update(d.id, p);
};
/** 付了：記成一筆帳，並把下一次往後推。別台裝置已經記過同一次就只推日期 */
export function pay(d, { amount = d.amount, date = d.date, account } = {}) {
  if (!(amount > 0)) throw new Error('這次多少錢？填了金額才記得下來');
  return store.tx(`記下「${d.title}」`, () => {
    const x = d.item;
    if (d.what === 'card')
      return record({ type: 'transfer', title: d.title, amount, currency: d.currency, date, account: account || x.payFrom || 'bank', toAccount: d.id });
    const key = d.what === 'sub' ? 'subId' : 'billId',
      twin = entries().find((e) => e[key] === d.id && e.dueOn === d.date);
    mark(d);
    return (
      twin ||
      record({
        type: d.type,
        title: d.title,
        amount,
        currency: d.currency,
        category: x.category,
        account: account ?? x.account,
        toAccount: x.toAccount,
        date,
        note: '',
        [key]: d.id,
        dueOn: d.date
      })
    );
  });
}
export const skip = (d) => store.tx(`這次跳過「${d.title}」`, () => mark(d));
/** 過期的往後推，過掉的留著等確認。不算使用者的動作，不進復原 */
export function roll(t = today()) {
  for (const x of bills()) {
    const p = rolled(x, t);
    if (p) store.update(x.id, p, { undo: false });
  }
  for (const x of subs()) {
    const p = rolled(x, t);
    if (p) patchSub(x.id, p, { undo: false });
  }
}
