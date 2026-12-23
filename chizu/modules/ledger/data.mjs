// 記帳的資料與動作：畫面、工具、小工具、匯入都走這裡，記出來的帳才會一樣。
//   expense：amount 是自己真的花的（分帳時是自己那份，全額在 split.total）；type 是 out、in、transfer、settle（結清，不算花費）
//   account 帳戶、bill 固定收支、budget 預算（只有一個，月份往後沿用）、receipt 收據
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { dateOf, nowISO, today } from '../../core/time.mjs';
import { rateBook, rateOf } from '../calc/rates.mjs';
import { catIcon, catList, catName } from './cats.mjs';
import { money, round } from './money.mjs';
import { sayExpense } from './say.mjs';
import { budgetAt, byHabit, flowSum, isIn, isOut, learnFrom } from './sums.mjs';

// ---------- 帳戶 ----------
export const TYPES = [
  { v: 'cash', label: '現金', icon: 'wallet' },
  { v: 'card', label: '信用卡', icon: 'credit-card' },
  { v: 'bank', label: '銀行', icon: 'landmark' },
  { v: 'epay', label: '電子支付', icon: 'smartphone' },
  { v: 'transit', label: '悠遊卡', icon: 'nfc' },
  { v: 'other', label: '其他', icon: 'coins' }
];
export const typeOf = (v) => TYPES.find((t) => t.v === v) || TYPES[5];
export const accounts = (closed = false) =>
  [...store.all('account', { archived: closed })].sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.createdAt.localeCompare(b.createdAt));
export const accountOf = (id) => {
  const o = id ? store.get(id) : null;
  return o?.kind === 'account' ? o : null;
};
export const accountName = (id) => accountOf(id)?.title || TYPES.find((t) => t.v === id)?.label || '';
export const accountIcon = (a) => a?.icon || typeOf(a?.type).icon;
/** 給挑選用：已經有的帳戶，加上還沒建立的常見種類（第一次選到才真的建立） */
export function accountChoices() {
  const list = accounts(),
    have = new Set(list.map((a) => a.type));
  return [
    ...list.map((a) => ({ id: a.id, title: a.title, icon: accountIcon(a), type: a.type })),
    ...TYPES.slice(0, 5)
      .filter((t) => !have.has(t.v))
      .map((t) => ({ id: t.v, title: t.label, icon: t.icon, type: t.v }))
  ];
}
/** 帳戶 id、種類代號或名字 → 帳戶 id。沒有就建一個 */
export function ensureAccount(v) {
  if (!v) return null;
  if (store.peek(v)?.kind === 'account') return v;
  const t = TYPES.find((x) => x.v === v),
    name = t ? t.label : String(v).trim().slice(0, 30),
    hit = accounts(true).find((a) => (t ? a.type === t.v && !a.archived : a.title === name));
  if (hit) return hit.id;
  const type =
    t?.v ||
    (/卡/.test(name) && !/悠遊|一卡通|icash/i.test(name)
      ? 'card'
      : /銀行|郵局|帳戶/.test(name)
        ? 'bank'
        : /pay|支付|街口/i.test(name)
          ? 'epay'
          : /悠遊|一卡通|icash/i.test(name)
            ? 'transit'
            : /現金|錢包/.test(name)
              ? 'cash'
              : 'other');
  return store.create('account', { title: name, type, currency: base(), order: accounts(true).length }, { label: `新增帳戶「${name}」` }).id;
}
/** 使用者填的是「現在有多少」；存成起點，之後補記舊帳餘額也會跟著動 */
export function setBalance(id, now) {
  const a = store.peek(id);
  return store.update(id, { opening: now === null ? null : round(now - flowSum(a, entries(), rates())) }, { label: '更新餘額' });
}

// ---------- 帳 ----------
let memo = { src: null, list: [] };
/** 全部的帳，新的在前面 */
export function entries() {
  const src = store.all('expense', { archived: false });
  if (memo.src !== src)
    memo = { src, list: src.filter((e) => e.date).sort((a, b) => dateOf(b.date).localeCompare(dateOf(a.date)) || (b.createdAt || '').localeCompare(a.createdAt || '')) };
  return memo.list;
}
/** 最近動手記的幾筆（不是日期最近的），記錯了馬上找得到 */
export function latest(n = 5) {
  const out = [],
    at = (e) => e.createdAt || '';
  for (const e of entries())
    if (out.length < n || at(e) > at(out.at(-1))) {
      out.push(e);
      out.sort((a, b) => at(b).localeCompare(at(a)));
      out.length = Math.min(out.length, n);
    }
  return out;
}
export const base = () => settings.get('ledger.base', 'TWD');
export const rates = () => {
  const b = base(),
    book = rateBook();
  return { base: b, of: (c) => rateOf(c, b, book) };
};
export const signed = (e) => (isIn(e) || (e.type === 'settle' && e.dir === 'in') ? '+' : '') + money(e.amount, e.currency);
let known = { src: null, fn: () => null };
export function learner() {
  const src = entries();
  if (known.src !== src) known = { src, fn: learnFrom(src.slice(0, 3000)) };
  return known.fn;
}
export const myCats = () => settings.get('ledger.cats', null);
/** 這個收支種類的分類，常用的在前面；匯入進來的新分類也在裡面 */
export function cats(type = 'out') {
  const mine = myCats(),
    list = catList(type, mine),
    off = new Set((mine?.[type === 'in' ? 'in' : 'out'] || []).filter((c) => c.off).map((c) => c.name)),
    have = new Set(list.map((c) => c.name)),
    more = new Map();
  for (const e of entries())
    if (type === 'in' ? isIn(e) : isOut(e)) {
      const n = catName(e.category, type);
      if (!have.has(n) && !off.has(n)) more.set(n, { name: n, icon: 'tag' });
    }
  return byHabit([...list, ...more.values()], entries(), type, today());
}
export const iconOf = (e) => (e.type === 'transfer' ? 'arrow-left-right' : e.type === 'settle' ? 'handshake' : catIcon(catName(e.category, e.type), e.type, myCats()));
export const nameOf = (e) => e.title || e.shop || (e.type === 'transfer' ? '轉帳' : e.type === 'settle' ? `和${e.person || '朋友'}結清` : catName(e.category, e.type));
export const sayNow = () => ({ now: nowISO(), accounts: accounts(), learn: learner(), cats: myCats(), base: base() });
export const say = (text) => sayExpense(text, sayNow());

// 外幣記下當時的匯率：以後匯率變了，舊帳的台幣金額不會跟著跳
function stamp(d) {
  const r = rates();
  if (!d.currency || d.currency === r.base) return { ...d, rate: null, rateAt: null };
  if (d.rate) return { ...d, rateAt: d.rateAt || today() };
  const v = r.of(d.currency);
  return v ? { ...d, rate: v, rateAt: rateBook().at } : d;
}
const KEYS = [
  'title',
  'type',
  'amount',
  'currency',
  'category',
  'account',
  'toAccount',
  'toAmount',
  'fee',
  'date',
  'time',
  'shop',
  'note',
  'tags',
  'projectId',
  'split',
  'person',
  'personId',
  'dir',
  'rate',
  'rateAt',
  'receipt',
  'billId',
  'subId',
  'dueOn',
  'importKey',
  'items',
  'links'
];
function shape(d) {
  if (!(Number(d.amount) >= 0) || (Number(d.amount) === 0 && !d.split)) throw new Error('金額要大於 0');
  if (Number(d.amount) > 1e12) throw new Error('金額太大了，看看是不是多打了幾個 0');
  const o = {};
  for (const k of KEYS) if (d[k] !== undefined) o[k] = d[k];
  o.amount = round(d.amount);
  o.type ||= 'out';
  o.currency ||= base();
  o.date ||= today();
  o.title = String(o.title || '')
    .trim()
    .slice(0, 200);
  if (d.account !== undefined) o.account = ensureAccount(d.account);
  if (o.type === 'transfer') {
    o.toAccount = ensureAccount(d.toAccount);
    o.category = null;
    o.split = null;
    if (o.account && o.account === o.toAccount) throw new Error('轉出和轉入是同一個帳戶，換一個');
  } else if (d.toAccount !== undefined) o.toAccount = null;
  if (o.type === 'in' || o.type === 'settle') o.split = null;
  if (/^(?:out|in)$/.test(o.type)) o.category = catName(o.category, o.type);
  return stamp(o);
}
export const record = (d, { label, source, files } = {}) =>
  store.tx(label || `記下「${d.title || d.shop || d.category || money(d.amount, d.currency)}」`, () => {
    const e = store.create('expense', shape(d), { source });
    if (files?.length) keepPhoto(e, files);
    return store.peek(e.id);
  });
export const recordAll = (list, { label, source } = {}) =>
  store.tx(label || `記下 ${list.length} 筆`, () => list.map((d) => store.create('expense', shape(d), { source })));
export const change = (id, d, label = '改了一筆帳') =>
  store.tx(label, () => {
    const old = store.peek(id);
    return store.update(id, shape({ ...old, ...d }), { label });
  });
/** 原圖收進收據箱，兩邊互相找得到。files：[{ id, name, mime, size }] */
export function keepPhoto(e, files) {
  const r = store.create(
    'receipt',
    {
      title: e.shop || e.title || '收據',
      shop: e.shop || '',
      date: dateOf(e.date),
      total: e.split?.total ?? e.amount,
      currency: e.currency,
      category: e.category,
      account: e.account,
      files,
      state: 'done',
      expenseId: e.id
    },
    { label: '附上收據' }
  );
  store.update(e.id, { receipt: r.id });
  return r;
}
/** 記住這次用的帳戶，下一筆就不用再選 */
export const remember = (d) =>
  settings.set('ledger.last', (o) => ({
    ...o,
    ...(d.type === 'transfer' ? { from: d.account, to: d.toAccount } : d.type === 'in' ? { in: d.account } : { out: d.account })
  }));
export const lastUsed = () => {
  const o = settings.peek('ledger.last', {}) || {},
    ok = (v) => (v && (store.peek(v)?.deletedAt || store.peek(v)?.archived) ? null : v || null);
  return { out: ok(o.out), in: ok(o.in), from: ok(o.from), to: ok(o.to) };
};

// ---------- 預算與固定收支 ----------
const BUDGET = 'budget-main';
export const budgets = () => store.get(BUDGET)?.months || {};
export const budgetOf = (key) => budgetAt(budgets(), key);
export function setBudget(key, { total = 0, cats: c = {} }) {
  const v = {
      total: round(Math.max(0, total)),
      cats: Object.fromEntries(
        Object.entries(c)
          .filter(([, n]) => n > 0)
          .map(([k, n]) => [k, round(n)])
      )
    },
    old = store.peek(BUDGET),
    label = '設定預算';
  if (!old) return store.create('budget', { id: BUDGET, title: '預算', months: { [key]: v } }, { label });
  // 改過就是自己的預算，不再是範例：清掉範例時要留著
  const own = (months) => store.update(BUDGET, { months: { ...months, [key]: v }, ...(old.sample && { sample: false }) }, { label });
  if (!old.deletedAt) return own(old.months);
  return store.tx(label, () => {
    store.restore([BUDGET]);
    return own({});
  });
}
export const bills = () => store.all('bill', { archived: false }).filter((b) => b.next);
export function saveBill(d, id) {
  if (!d.title?.trim()) throw new Error('幫它取個名字，例如「房租」');
  if (d.amount != null && !(d.amount > 0)) throw new Error('金額要大於 0；每次不一樣就留空');
  const old = id && store.peek(id),
    next = d.next || today();
  const x = {
    ...d,
    title: d.title.trim(),
    next,
    start: old && old.next === next && old.cycle === d.cycle ? old.start : next,
    wait: old && old.cycle === d.cycle ? old.wait || [] : []
  };
  return store.tx(id ? '改固定收支' : '新增固定收支', () => {
    x.account = ensureAccount(x.account);
    x.toAccount = x.type === 'transfer' ? ensureAccount(x.toAccount) : null;
    return id ? store.update(id, x) : store.create('bill', { currency: base(), ...x });
  });
}
