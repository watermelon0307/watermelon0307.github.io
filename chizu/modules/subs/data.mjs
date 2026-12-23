// 訂閱的資料：放在共用的資料庫格式（collection.system 'subs' ＋ record.props），資料庫、自動化都讀得到。
// 欄位順序有意義：自動化靠名稱找「第一個」日期欄，所以「下次扣款」要排在「試用到期」前面。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today } from '../../core/time.mjs';
import { CODES, nameOf, round } from '../ledger/money.mjs';
import { CYCLES as ALL, perMonth, perYear } from '../ledger/cycles.mjs';
import { rateBook, rateOf } from '../calc/rates.mjs';
import { serviceOf } from './services.mjs';

export const CYCLES = ALL.filter((c) => ['week', 'month', 'quarter', 'half', 'year'].includes(c.v));
export const STATES = [
  { v: 'on', label: '使用中' },
  { v: 'trial', label: '試用中' },
  { v: 'off', label: '已停' }
];
const F = (id, name, type, more) => ({ id, name, type, ...more }),
  O = (id, name, color = 'gray') => ({ id, name, color });
export const FIELDS = [
  F('amount', '金額', 'number'),
  F('next', '下次扣款', 'date'),
  F('cycle', '週期', 'select', { options: CYCLES.map((c) => O(c.v, c.label)) }),
  F('cur', '幣別', 'select', { options: CODES.map((c) => O(c, c)) }),
  F('state', '狀態', 'select', { options: [O('on', '使用中', 'matcha'), O('trial', '試用中', 'cheese'), O('off', '已停')] }),
  F('trial', '試用到期', 'date'),
  F('quit', '想取消', 'check'),
  F('account', '付款方式', 'relation', { relation: { kind: 'account', many: false } }),
  F('remind', '提前幾天提醒', 'number'),
  F('category', '分類', 'text'),
  F('url', '取消的網址', 'url'),
  F('steps', '取消的步驟', 'longtext'),
  F('note', '備註', 'longtext')
];
export const book = () => store.all('collection').find((c) => c.system === 'subs' && !c.deletedAt);
export const ensureBook = () =>
  book() ||
  store.create(
    'collection',
    { title: '訂閱簿', system: 'subs', home: '#/subs', icon: 'repeat', color: 'caramel', fields: FIELDS, views: [{ id: 'all', type: 'table', name: '全部' }] },
    { undo: false }
  );
const read = (r) => {
  const p = r.props || {};
  return {
    id: r.id,
    raw: r,
    title: r.title,
    icon: r.icon || serviceOf(r.title)?.icon || 'repeat',
    amount: p.amount ?? null,
    currency: p.cur || 'TWD',
    cycle: p.cycle || 'month',
    next: p.next || null,
    start: r.start || p.next || null,
    wait: r.wait || [],
    trial: p.trial || null,
    state: p.state || 'on',
    off: p.state === 'off',
    quit: !!p.quit,
    account: p.account?.[0] || null,
    url: p.url || '',
    steps: p.steps || '',
    remind: p.remind ?? 3,
    category: p.category || '訂閱',
    note: typeof p.note === 'string' ? p.note : '',
    prices: r.prices || [],
    createdAt: r.createdAt
  };
};
export const subs = () => {
  const b = book();
  return b
    ? store
        .all('record', { archived: false })
        .filter((r) => r.collectionId === b.id)
        .map(read)
    : [];
};
export const subOf = (id) => {
  const r = id && store.get(id);
  return r && !r.deletedAt && r.collectionId === book()?.id ? read(r) : null;
};
/** 只動日期相關的（記下、跳過、往後推） */
export function patchSub(id, { next, start, wait }, opt) {
  const r = store.peek(id);
  return store.update(
    id,
    {
      ...(next !== undefined && { props: { ...r.props, next, ...(r.props.state === 'trial' && next > (r.props.trial || '') && { state: 'on' }) } }),
      ...(start !== undefined && { start }),
      ...(wait !== undefined && { wait })
    },
    opt
  );
}
const PROPS = ['amount', 'next', 'cycle', 'state', 'trial', 'quit', 'remind', 'category', 'url', 'steps', 'note'];
export function saveSub(d, id) {
  if (!d.title?.trim()) throw new Error('是哪一個訂閱？填一下名字');
  if (d.amount !== undefined && d.amount !== null && !(d.amount >= 0)) throw new Error('金額要是數字，免費就填 0');
  if (d.url && !/^https?:\/\//i.test(d.url)) throw new Error('網址要用 https:// 開頭');
  const old = id && store.peek(id),
    props = { ...old?.props };
  for (const k of PROPS) if (d[k] !== undefined) props[k] = d[k];
  if (d.currency) props.cur = d.currency;
  if (d.account !== undefined) props.account = d.account ? [d.account] : [];
  props.cur ||= settings.peek('ledger.base', 'TWD');
  props.cycle ||= 'month';
  props.state ||= props.trial && props.trial >= today() ? 'trial' : 'on';
  if (props.amount != null) props.amount = round(props.amount);
  props.next ||= props.trial || today();
  if (props.trial && props.state === 'trial' && props.next < props.trial) props.next = props.trial;
  const moved = !old || old.props?.next !== props.next || old.props?.cycle !== props.cycle,
    was = old?.props?.amount,
    prices = [...(old?.prices || [])];
  if (props.amount != null && props.amount !== was) {
    const day = today(),
      at = prices.at(-1);
    if (at?.from === day) prices[prices.length - 1] = { from: day, amount: props.amount, cur: props.cur };
    else prices.push({ from: day, amount: props.amount, cur: props.cur });
  }
  const o = { title: d.title.trim(), props, prices, ...(moved && { start: props.next }), ...(d.icon !== undefined && { icon: d.icon }) };
  return store.tx(id ? `改「${o.title}」` : `記下訂閱「${o.title}」`, () =>
    id ? store.update(id, o) : store.create('record', { collectionId: ensureBook().id, home: '#/subs', wait: [], ...o })
  );
}
export const setSub = (id, patch, label) => {
  const r = store.peek(id);
  return store.update(id, { props: { ...r.props, ...patch } }, { label });
};
/** 每月、每年平均。外幣沒有匯率的分開列，不混進合計 */
export function totals(list) {
  const to = settings.get('ledger.base', 'TWD'),
    rb = rateBook();
  let month = 0,
    year = 0;
  const foreign = [];
  for (const s of list) {
    if (s.off || s.amount == null) continue;
    const r = s.currency === to ? 1 : rateOf(s.currency, to, rb);
    if (!r) {
      foreign.push(s);
      continue;
    }
    month += perMonth(s.amount, s.cycle) * r;
    year += perYear(s.amount, s.cycle) * r;
  }
  return { month: Math.round(month), year: Math.round(year), foreign, base: to, baseName: nameOf(to) };
}
/** 漲了多少：最後一次改價和前一次比 */
export const rise = (s) => {
  const l = s.prices;
  if (l.length < 2) return null;
  const a = l.at(-2),
    b = l.at(-1);
  return a.amount > 0 && (a.cur || s.currency) === (b.cur || s.currency) && a.amount !== b.amount
    ? { from: a.amount, to: b.amount, at: b.from, diff: round(b.amount - a.amount), rate: (b.amount - a.amount) / a.amount }
    : null;
};
