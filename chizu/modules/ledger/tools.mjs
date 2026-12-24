// 芝芝用的記帳工具。每一個都回一句白話，說記了什麼、記到哪裡。
import { store } from '../../core/store.mjs';
import { dateOf, diffDays, endOfMonth, fmtRelDay, fmtShort, isDate, today } from '../../core/time.mjs';
import { has } from '../../core/find.mjs';
import {
  accountName,
  accountOf,
  accounts,
  base,
  bills,
  budgetOf,
  change,
  ensureAccount,
  entries,
  nameOf,
  rates,
  record,
  recordAll,
  remember,
  say,
  saveBill,
  setBalance,
  setBudget
} from './data.mjs';
import { catName } from './cats.mjs';
import { cycleOf } from './cycles.mjs';
import { dueIn } from './due.mjs';
import { CODES, money, num } from './money.mjs';
import { ahead, pay, pending, skip, toPay } from './plan.mjs';
import { evenly } from './say.mjs';
import { balanceOf, balances, budgetState, monthKey, sumUp, versus } from './sums.mjs';

const day = (v, what = '日期') => {
  if (!v) return null;
  if (!isDate(v)) throw new Error(`${what}要寫成 2026-12-23 這樣`);
  return v;
};
const line = (e) =>
  `${e.type === 'in' ? '收入 ' : e.type === 'transfer' ? '轉帳 ' : ''}${nameOf(e)} ${money(e.amount, e.currency)}${dateOf(e.date) === today() ? '' : `（${fmtRelDay(e.date)}）`}`;
const row = (e) => ({
  id: e.id,
  date: dateOf(e.date),
  type: e.type || 'out',
  title: nameOf(e),
  amount: e.amount,
  currency: e.currency || 'TWD',
  category: catName(e.category, e.type),
  shop: e.shop || '',
  account: accountName(e.account),
  note: String(e.note || '').slice(0, 200)
});

function fromTool(i) {
  const cur = i.currency ? String(i.currency).toUpperCase() : base();
  if (!CODES.includes(cur)) throw new Error(`不認得幣別「${i.currency}」，用 TWD、USD、JPY 這種三個字母的代號`);
  const guess = !i.category && i.title ? say(`${i.title} ${i.amount}`).items[0] : null,
    d = {
      title: String(i.title || i.shop || '').trim(),
      type: i.type || guess?.type || 'out',
      amount: +i.amount,
      currency: cur,
      category: i.category || (guess?.sure ? guess.category : null),
      date: day(i.date) || today(),
      shop: i.shop || guess?.shop || '',
      account: i.account || null,
      toAccount: i.toAccount || i.to_account || null,
      note: i.note || '',
      ...(i.tags?.length && { tags: i.tags }),
      ...(i.person && { person: i.person, dir: i.dir || 'out' })
    };
  if (i.type === 'transfer') {
    d.account ||= 'bank';
    d.toAccount ||= 'cash';
  }
  const total = +i.split_total || (i.split_with?.length ? d.amount : 0);
  if (total && d.type === 'out') {
    const names = i.split_with || [],
      n = names.length + 1,
      { each } = evenly(total, Math.max(2, n), cur);
    d.split = i.paid_by
      ? { total, by: { name: i.paid_by }, parts: names.filter((x) => x !== i.paid_by).map((name) => ({ name, amount: each })) }
      : { total, by: null, parts: names.map((name) => ({ name, amount: each })) };
    if (!i.split_total) d.amount = i.paid_by ? each : evenly(total, n, cur).mine;
  }
  return d;
}
export function logExpense({ text, items }, ctx = {}) {
  const list = items?.length ? items.map(fromTool) : say(text || '').items;
  if (!list.length) throw new Error('看不出金額。像「午餐 120、捷運 25」這樣寫就可以');
  const bad = list.find((i) => !(i.amount > 0));
  if (bad) throw new Error(`「${bad.title || '這一筆'}」的金額要大於 0`);
  const source = ctx.source && ctx.source !== 'user' ? 'ai' : undefined,
    done = list.length === 1 ? [record(list[0], { source })] : recordAll(list, { source });
  if (done.length === 1 && done[0].account) remember(done[0]);
  return {
    message:
      done.length === 1
        ? `記下了：${line(done[0])}${done[0].type === 'out' && done[0].category ? `・${done[0].category}` : ''}`
        : `記下 ${done.length} 筆：${done.map(line).join('、')}`,
    ids: done.map((e) => e.id),
    open: done.length === 1 ? '#/ledger/' + done[0].id : '#/ledger/month/' + monthKey(done[0].date),
    data: done.map(row)
  };
}
function pick({ from, to, category, text, type, account }) {
  const a = account && accounts(true).find((x) => x.title.includes(account));
  return entries().filter((e) => {
    const d = dateOf(e.date);
    return (
      (!from || d >= from) &&
      (!to || d <= to) &&
      (!category || catName(e.category, e.type) === catName(category)) &&
      (!type || (e.type || 'out') === type) &&
      (!a || e.account === a.id || e.toAccount === a.id) &&
      (!text || has([nameOf(e), e.shop, e.note, e.category, ...(e.tags || [])], text))
    );
  });
}
export function listExpenses(a) {
  day(a.from);
  day(a.to);
  const l = pick(a),
    n = Math.min(100, a.limit || 30),
    s = sumUp(l, rates());
  return {
    message: l.length
      ? `找到 ${l.length} 筆${s.out ? `，支出 ${money(s.out, base())}` : ''}：${l.slice(0, 6).map(line).join('、')}${l.length > 6 ? ' …' : ''}`
      : '沒有符合的帳',
    data: { count: l.length, items: l.slice(0, n).map(row) },
    ids: l.slice(0, n).map((e) => e.id),
    open: a.text || a.category ? '#/ledger/search?q=' + encodeURIComponent(a.text || a.category) : '#/ledger/month/' + monthKey(a.to || today())
  };
}
/** 「今天」「這個月」「11 月」「12/1 到 12/15」 */
function spanName(a, z) {
  if (a === z) return fmtRelDay(a);
  const now = monthKey(today()),
    key = monthKey(a);
  if (key === monthKey(z) && a.endsWith('-01') && (z === endOfMonth(a) || z === today()))
    return key === now ? '這個月' : `${key.slice(0, 4) === now.slice(0, 4) ? '' : `${key.slice(0, 4)} 年 `}${+key.slice(5)} 月`;
  return `${fmtShort(a)} 到 ${fmtShort(z)}`;
}
export function expenseReport({ month, from, to, category }) {
  if (month && !/^\d{4}-\d{2}$/.test(month)) throw new Error('月份要寫成 2026-12 這樣');
  const key = month || monthKey(to || today()),
    a = day(from) || key + '-01',
    z = day(to) || (month && month !== monthKey(today()) ? month + '-31' : today()),
    r = rates(),
    s = sumUp(pick({ from: a, to: z, category }), r),
    whole = monthKey(a) === monthKey(z) && a.endsWith('-01'),
    v = whole && !category ? versus(entries(), monthKey(z), z > today() ? today() : z, r) : null,
    b = whole && !category ? budgetState(budgetOf(monthKey(z)), s, monthKey(z), today()) : null;
  const when = spanName(a, z > today() ? today() : z),
    bits = [
      `${when}${category ? `${/\d$/.test(when) ? ' ' : ''}的${category}` : /\d$/.test(when) ? ' ' : ''}花了 ${money(s.out, r.base)}`,
      s.in && !category && `收入 ${money(s.in, r.base)}`,
      v && v.diff !== 0 && `比上個月同一段${v.diff > 0 ? '多' : '少'} ${money(Math.abs(v.diff), r.base)}`,
      !category &&
        s.cats.length &&
        `最多的是${s.cats
          .slice(0, 3)
          .map((c) => `${c.name} ${num(c.value)}`)
          .join('、')}`,
      b?.total && (b.total.left >= 0 ? `預算還有 ${money(b.total.left, r.base)}` : `比預算多 ${money(-b.total.left, r.base)}`),
      s.foreign.length && `另外有 ${s.foreign.map((f) => money(f.amount, f.currency)).join('、')} 沒有匯率，還沒算進去`
    ].filter(Boolean);
  return {
    message: s.count ? bits.join('，') : `${when}${category ? `的${category}` : ''}還沒有記帳`,
    data: { from: a, to: z, out: s.out, in: s.in, count: s.count, categories: s.cats, compare: v, budget: b, foreign: s.foreign, currency: r.base },
    open: '#/ledger/month/' + monthKey(z) + (category ? '?cat=' + encodeURIComponent(category) : '')
  };
}
const budgetNext = ({ month, amount, category }) => {
  const key = month || monthKey(today());
  if (!/^\d{4}-\d{2}$/.test(key)) throw new Error('月份要寫成 2026-12 這樣');
  if (!(amount >= 0)) throw new Error('預算要是數字；不要預算就填 0');
  const old = budgetOf(key) || { total: 0, cats: {} };
  return { key, old, now: category ? { total: old.total, cats: { ...old.cats, [catName(category)]: amount } } : { ...old, total: amount } };
};
export function setBudgetTool(a) {
  const { key, now } = budgetNext(a);
  setBudget(key, now);
  return { message: `${+key.slice(5)} 月起的${a.category || '每月'}預算是 ${money(a.amount, base())}`, open: '#/ledger/month/' + key };
}
export function upcomingBills({ days = 30 }) {
  const wait = pending(),
    next = ahead(Math.min(366, Math.max(1, days))),
    show = (d) => `${d.title}${d.amount ? ` ${money(d.amount, d.currency)}` : ''}（${dueIn(d.date, today())}）`,
    out = (d) => ({ kind: d.what, id: d.id, title: d.title, date: d.date, amount: d.amount ?? null, currency: d.currency, type: d.type });
  return {
    message: [
      wait.length && `等你確認：${wait.map(show).join('、')}`,
      next.length ? `接下來 ${days} 天：${next.slice(0, 12).map(show).join('、')}${next.length > 12 ? ` 等 ${next.length} 筆` : ''}` : `接下來 ${days} 天沒有要付的`
    ]
      .filter(Boolean)
      .join('。'),
    data: { waiting: wait.map(out), upcoming: next.map(out) },
    open: '#/ledger/bills'
  };
}

// 指哪一筆：給 id 最準；沒有 id 就用名稱、金額、日期找，最近的優先
export function find({ id, title, amount, date }) {
  const l = id
    ? entries().filter((e) => e.id === id)
    : entries().filter(
        (e) =>
          (!title || has([nameOf(e), e.shop, e.note], title)) &&
          (amount == null || e.amount === amount || e.split?.total === amount) &&
          (!date || dateOf(e.date) === date)
      );
  if (!l.length || (!id && !title && amount == null && !date)) throw new Error('找不到這一筆帳，說一下名稱、金額或哪一天');
  return l[0];
}
const NEW = {
    new_title: 'title',
    new_amount: 'amount',
    new_category: 'category',
    new_date: 'date',
    new_shop: 'shop',
    new_account: 'account',
    new_note: 'note',
    new_type: 'type'
  },
  NAME = { title: '名稱', amount: '金額', category: '分類', date: '日期', shop: '店家', account: '帳戶', note: '備註', type: '收支' };
const patchOf = (a) => {
    const p = {};
    for (const [k, f] of Object.entries(NEW)) if (a[k] !== undefined) p[f] = a[k];
    if (!Object.keys(p).length) throw new Error('要改成什麼？說一下新的金額、分類或日期');
    day(p.date);
    return p;
  },
  shown = (f, v) => (f === 'account' ? accountName(v) || v || '沒有' : f === 'amount' ? num(v) : v || '沒有');
/** 執行前給使用者看的「從什麼變成什麼」：確認卡讀 from／to，別的地方照 DEV.md 讀 before／after */
export const diff = (title, from, to) => ({ title, from, to, before: from, after: to });
export const before = {
  update: (a) => {
    const e = find(a),
      p = patchOf(a);
    return Object.entries(p).map(([f, v]) => diff(`${nameOf(e)}・${NAME[f]}`, shown(f, e[f]), shown(f, v)));
  },
  remove: (a) => {
    const e = find(a);
    return `${fmtShort(e.date)} ${line(e)}`;
  },
  budget: (a) => {
    const { old } = budgetNext(a),
      was = a.category ? old.cats?.[catName(a.category)] : old.total;
    return [diff(a.category ? `${a.category}預算` : '每月預算', was ? num(was) : '沒有設', num(a.amount))];
  },
  balance: (a) => {
    const x = accounts().find((v) => v.title.includes(a.account)),
      now = x && balanceOf(x, entries(), rates());
    return [diff(x?.title || a.account, now == null ? '還沒填' : num(now), num(a.amount))];
  }
};
export function updateExpense(a) {
  const e = find(a),
    p = patchOf(a);
  if (p.account) p.account = ensureAccount(p.account);
  if (p.amount !== undefined && e.split) throw new Error('這一筆有分帳，打開它改比較清楚');
  const o = change(e.id, p);
  return { message: `改好了：${line(o)}`, ids: [o.id], open: '#/ledger/' + o.id };
}
export function deleteExpense(a) {
  const e = find(a);
  store.remove([e.id], { label: `刪掉「${nameOf(e)}」` });
  return { message: `刪掉了：${line(e)}`, open: '#/ledger/month/' + monthKey(e.date) };
}
/** 這張帳單以前有沒有記過：固定收支看名稱；只有一次的，期限差很多就是另外一張 */
const sameBill = (a) =>
  bills().find((b) => b.title === a.title?.trim() && (a.type === undefined || (b.type || 'out') === a.type) && (b.cycle !== 'once' || !a.next || Math.abs(diffDays(b.next, a.next)) < 20));
export function addBill(a) {
  if (a.items?.length) {
    const { items, ...rest } = a,
      l = store.tx(`記下 ${items.length} 張帳單`, () => items.map((i) => addBill({ ...rest, ...i })));
    return { message: l.map((r) => r.message.split('。')[0]).join('；') + '。到期前會提醒你', ids: l.flatMap((r) => r.ids), open: '#/ledger/bills' };
  }
  if (!a.title?.trim()) throw new Error('是什麼的帳單？說一下名稱，例如「電費」');
  // 同一個名稱已經有了就是改那一筆，不然房租漲一次就多一筆。固定收支這次的帳單來了：週期不變，只改這次的金額和日子
  const old = sameBill(a),
    cycle = a.cycle === 'once' && old ? old.cycle : a.cycle || old?.cycle || 'month',
    type = a.type || old?.type || 'out',
    b = saveBill(
      {
        title: a.title,
        type,
        amount: a.amount ?? old?.amount ?? null,
        category: type === 'transfer' ? null : a.category || old?.category || say(`${a.title} 100`).items[0]?.category || null,
        cycle,
        next: day(a.next) || old?.next || today(),
        account: a.account || old?.account || null,
        toAccount: old?.toAccount || (type === 'transfer' ? 'card' : null),
        remind: a.remind_days ?? old?.remind ?? 1
      },
      old?.id
    ),
    cost = b.amount ? ` ${money(b.amount, b.currency)}` : '';
  return {
    message:
      b.cycle === 'once'
        ? `「${b.title}」${cost}，${fmtRelDay(b.next)}${b.next < today() ? '就到期了，還沒付的話記得去繳' : '前要付。到期前會提醒你'}。付了說「${b.title}繳了」就會記帳`
        : `${old ? '改好了：' : ''}「${b.title}」${cycleOf(b.cycle).label}${cost}，下一次 ${fmtRelDay(b.next)}。到了會問你，不會自己記`,
    ids: [b.id],
    open: '#/ledger/bills'
  };
}
export function confirmBill({ title, amount, skip: pass }) {
  const d = toPay().find((x) => x.title.includes(title));
  if (!d) throw new Error(`沒有等著確認的「${title}」`);
  if (pass) {
    skip(d);
    return { message: `這次的「${d.title}」跳過了`, open: '#/ledger/bills' };
  }
  const e = pay(d, { amount: amount ?? d.amount, ...(d.date > today() && { date: today() }) });
  return { message: `記下了：${line(e)}`, ids: [e.id], open: '#/ledger/' + e.id };
}
export function whoOwes({ person }) {
  const l = balances(entries()).filter((b) => b.open.length && (!person || b.name.includes(person))),
    say1 = (b) => b.open.map((o) => (o.amount > 0 ? `${b.name}要給你 ${money(o.amount, o.currency)}` : `你要給${b.name} ${money(-o.amount, o.currency)}`)).join('、');
  return {
    message: l.length ? l.map(say1).join('；') : person ? `和${person}之間已經清了` : '沒有還沒結清的分帳',
    data: l.map((b) => ({ name: b.name, open: b.open })),
    open: '#/ledger/split'
  };
}
export function settleUp({ person, amount, date }) {
  const b = balances(entries()).find((x) => x.name.includes(person) && x.open.length);
  if (!b) throw new Error(`和「${person}」之間沒有還沒結清的錢`);
  const o = b.open[0],
    v = amount || Math.abs(o.amount),
    e = record({
      type: 'settle',
      dir: o.amount > 0 ? 'in' : 'out',
      person: b.name,
      personId: b.personId,
      title: o.amount > 0 ? `${b.name}還我` : `還${b.name}`,
      amount: v,
      currency: o.currency,
      date: day(date) || today()
    });
  return { message: `${e.title} ${money(v, o.currency)}，記下了`, ids: [e.id], open: '#/ledger/split' };
}
export function listAccounts() {
  const l = accounts().map((a) => ({ title: a.title, type: a.type, currency: a.currency, balance: balanceOf(a, entries(), rates()) }));
  return {
    message: l.length ? l.map((a) => `${a.title} ${a.balance === null ? '還沒填餘額' : money(a.balance, a.currency)}`).join('、') : '還沒有帳戶',
    data: l,
    open: '#/ledger/accounts'
  };
}
export function updateBalance({ account, amount }) {
  const id = ensureAccount(accounts().find((a) => a.title.includes(account))?.id || account);
  setBalance(id, amount);
  return { message: `${accountOf(id).title}現在是 ${money(amount, accountOf(id).currency)}`, ids: [id], open: '#/ledger/accounts/' + id };
}
