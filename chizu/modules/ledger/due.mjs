// 要付的錢：固定收支、訂閱、信用卡帳單。純函式。
// 固定收支與訂閱都記著 next（下一次）、start（從哪天算起）、wait（已經過了、還沒確認的那幾次）。
import { addDays, addMonths, dateOf, diffDays, endOfMonth } from '../../core/time.mjs';
import { anchor, datesIn, nextFrom, stepOn } from './cycles.mjs';
import { flowOf } from './sums.mjs';
import { round } from './money.mjs';

const KEEP = 6; // 半年沒打開也只問最近六次，不要一打開就一長串
/** 等你確認的日期：過了還沒按的，加上今天的 */
export function waiting(x, today) {
  if (!x.next || x.off) return x.wait || [];
  const late = x.next <= today ? datesIn(anchor(x.start, x.cycle, x.next), x.cycle, x.next, today) : [];
  return [...new Set([...(x.wait || []), ...(x.until ? late.filter((d) => d <= x.until) : late)])].sort().slice(-KEEP);
}
/** 過期的 next 往後推到今天以後，過掉的留在 wait。沒有要改的回 null */
export function rolled(x, today) {
  if (!x.next || x.off || x.next >= today || x.cycle === 'once') return null; // 只有一次的沒有下一次可以推，過了就一直等你確認
  return { next: nextFrom(anchor(x.start, x.cycle, x.next), x.cycle, today), start: anchor(x.start, x.cycle, x.next), wait: waiting(x, addDays(today, -1)) };
}
/** 某一次處理好了（記下或跳過）之後的欄位 */
export function handled(x, date, today) {
  if (x.cycle === 'once') return { archived: true, wait: [] };
  const start = anchor(x.start, x.cycle, x.next);
  if (x.next > date) return { wait: (x.wait || []).filter((d) => d !== date) };
  return {
    start,
    next: stepOn(start, x.cycle, date),
    wait: [...new Set([...(x.wait || []), ...datesIn(start, x.cycle, x.next, date < today ? date : today)])].filter((d) => d !== date).sort()
  };
}
/** from～to 之間會發生的日子（不含還沒確認的舊帳） */
export function comingDates(x, from, to) {
  if (!x.next || x.off) return [];
  const start = anchor(x.start, x.cycle, x.next);
  return datesIn(start, x.cycle, x.next > from ? x.next : from, x.until && x.until < to ? x.until : to);
}

// ---------- 信用卡 ----------
const onDay = (month, day) => {
    const last = +endOfMonth(month + '-01').slice(8);
    return `${month}-${String(Math.min(day, last)).padStart(2, '0')}`;
  },
  back = (m, k) => addMonths(m + '-01', k).slice(0, 7);
/** 今天看到的帳單週期：{ close 最近一次結帳日, from 那一期的第一天, due 繳款期限, nextClose } */
export function billingOf(card, today) {
  const c = +card.closeDay;
  if (!c) return null;
  const m = today.slice(0, 7),
    here = onDay(m, c),
    close = here < today ? here : onDay(back(m, -1), c),
    at = close.slice(0, 7),
    prev = onDay(back(at, -1), c);
  let due = null;
  if (+card.dueDay) {
    due = onDay(at, +card.dueDay);
    if (due <= close) due = onDay(back(at, 1), +card.dueDay);
  }
  return { close, from: addDays(prev, 1), due, nextClose: onDay(back(at, 1), c) };
}
/** 這期帳單多少、繳了多少、還差多少，以及還沒出帳的 */
export function statement(card, list, today) {
  const b = billingOf(card, today);
  if (!b) return null;
  let bill = 0,
    paid = 0,
    fresh = 0;
  for (const e of list) {
    const v = flowOf(e, card.id),
      d = dateOf(e.date);
    if (!v) continue;
    const pay = e.type === 'transfer' && e.toAccount === card.id;
    if (pay) {
      if (d > b.close) paid += v;
    } else if (d >= b.from && d <= b.close) bill -= v;
    else if (d > b.close) fresh -= v;
  }
  return { ...b, bill: round(bill), paid: round(paid), left: round(Math.max(0, bill - paid)), fresh: round(fresh) };
}

/** 全部要付的合成一份，照日期排。sources：{ bills, subs, cards:[{ ...帳戶, st:statement() }] } */
export function upcoming({ bills = [], subs = [], cards = [] }, from, to) {
  const out = [];
  for (const [what, l] of [
    ['bill', bills],
    ['sub', subs]
  ])
    for (const x of l)
      for (const date of comingDates(x, from, to))
        out.push({
          what,
          id: x.id,
          key: `${what}:${x.id}:${date}`,
          title: x.title,
          date,
          amount: x.amount,
          currency: x.currency || 'TWD',
          type: x.type || 'out',
          category: x.category,
          icon: x.icon,
          item: x
        });
  for (const c of cards)
    if (c.st?.due && c.st.left > 0 && c.st.due >= from && c.st.due <= to)
      out.push({
        what: 'card',
        id: c.id,
        key: `card:${c.id}:${c.st.due}`,
        title: `${c.title} 卡費`,
        date: c.st.due,
        amount: c.st.left,
        currency: c.currency || 'TWD',
        type: 'out',
        icon: 'credit-card',
        item: c
      });
  return out.sort((a, b) => a.date.localeCompare(b.date) || (b.amount || 0) - (a.amount || 0));
}
export function toConfirm({ bills = [], subs = [] }, today) {
  const out = [];
  for (const [what, l] of [
    ['bill', bills],
    ['sub', subs]
  ])
    for (const x of l)
      for (const date of waiting(x, today))
        out.push({
          what,
          id: x.id,
          key: `${what}:${x.id}:${date}`,
          title: x.title,
          date,
          amount: x.amount,
          currency: x.currency || 'TWD',
          type: x.type || 'out',
          category: x.category,
          icon: x.icon,
          item: x
        });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
export const dueIn = (date, today) => {
  const d = diffDays(today, date);
  return d === 0 ? '今天' : d === 1 ? '明天' : d === 2 ? '後天' : d > 0 ? `${d} 天後` : `過了 ${-d} 天`;
};
