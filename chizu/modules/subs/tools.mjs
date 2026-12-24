// 芝芝用的訂閱工具。
import { store } from '../../core/store.mjs';
import { foldText, same } from '../../core/find.mjs';
import { fmtRelDay, isDate } from '../../core/time.mjs';
import { ensureAccount } from '../ledger/data.mjs';
import { cycleOf } from '../ledger/cycles.mjs';
import { CODES, money } from '../ledger/money.mjs';
import { diff } from '../ledger/tools.mjs';
import { quitHelp, serviceOf } from './services.mjs';
import { STATES, saveSub, subs, totals } from './data.mjs';

const day = (v) => {
    if (v && !isDate(v)) throw new Error('日期要寫成 2026-12-23 這樣');
    return v || undefined;
  },
  stateName = (v) => STATES.find((s) => s.v === v)?.label;
export function add(a) {
  const old = subs().find((s) => !s.off && same(s.title, a.title));
  if (old) throw new Error(`訂閱簿裡已經有「${old.title}」了，要改金額或日期可以直接說`);
  const currency = a.currency?.toUpperCase();
  if (currency && !CODES.includes(currency)) throw new Error(`不認得幣別「${a.currency}」`);
  const o = saveSub({
      title: a.title,
      amount: a.amount ?? null,
      currency,
      cycle: a.cycle || 'month',
      next: day(a.next),
      trial: day(a.trial_until),
      state: a.trial_until ? 'trial' : 'on',
      account: a.account ? ensureAccount(a.account) : undefined,
      category: a.category || serviceOf(a.title)?.category,
      remind: a.remind_days,
      note: a.note
    }),
    p = o.props;
  return {
    message: `記下「${o.title}」：${cycleOf(p.cycle).label}${p.amount != null ? ` ${money(p.amount, p.cur)}` : ''}，下次扣款${fmtRelDay(p.next)}${a.next || a.trial_until ? '' : '（日期不對的話點進去改）'}`,
    ids: [o.id],
    open: '#/subs/' + o.id
  };
}
/** 只問一個：多少錢、哪天扣、怎麼取消。訂閱簿裡沒有的，也告訴他去哪裡取消 */
function one(title) {
  const q = foldText(String(title).trim()),
    s = subs().find((x) => foldText(x.title).includes(q) || q.includes(foldText(x.title))),
    help = quitHelp(title),
    how = s?.url || help.url ? `要取消的話到這裡：${s?.url || help.url}` : `要取消的話：${s?.steps || help.steps}`;
  if (!s) return { message: `訂閱簿裡沒有「${title}」。${how}`, open: '#/subs' };
  const when = s.off ? '已經停了' : s.state === 'trial' && s.trial ? `試用到 ${fmtRelDay(s.trial)}` : `下次扣款 ${fmtRelDay(s.next)}`;
  return { message: `「${s.title}」${cycleOf(s.cycle).label}${s.amount != null ? ` ${money(s.amount, s.currency)}` : ''}，${when}。${s.off ? '' : how}`, data: { title: s.title, amount: s.amount, currency: s.currency, cycle: s.cycle, next: s.next, trial: s.trial, cancel_url: s.url || help.url }, ids: [s.id], open: '#/subs/' + s.id };
}
export function list({ title } = {}) {
  if (title) return one(title);
  const l = subs().filter((s) => !s.off),
    t = totals(l);
  return {
    message: l.length
      ? `有 ${l.length} 個訂閱，平均一個月 ${money(t.month, t.base)}、一年 ${money(t.year, t.base)}：${l.map((s) => `${s.title}${s.amount != null ? ` ${money(s.amount, s.currency)}` : ''}${s.quit ? '（想取消）' : ''}`).join('、')}`
      : '訂閱簿還是空的',
    data: {
      month: t.month,
      year: t.year,
      items: l.map((s) => ({ id: s.id, title: s.title, amount: s.amount, currency: s.currency, cycle: s.cycle, next: s.next, trial: s.trial, wants_out: s.quit }))
    },
    open: '#/subs'
  };
}
export function find(title) {
  const q = foldText(String(title || '').trim()),
    l = subs()
      .filter((s) => foldText(s.title).includes(q) || q.includes(foldText(s.title)))
      .sort((a, b) => a.off - b.off);
  if (!q || !l.length) throw new Error(`訂閱簿裡沒有「${title}」`);
  return l[0];
}
const patchOf = (a) => {
  const p = {};
  if (a.amount !== undefined) p.amount = a.amount;
  if (a.cycle) p.cycle = a.cycle;
  if (a.next) p.next = day(a.next);
  if (a.trial_until) p.trial = day(a.trial_until);
  if (a.state) p.state = a.state;
  if (a.wants_out !== undefined) p.quit = a.wants_out;
  if (a.new_title) p.title = a.new_title;
  if (!Object.keys(p).length) throw new Error('要改什麼？可以改金額、週期、下次扣款，或標成想取消、已停');
  return p;
};
const NAME = { amount: '金額', cycle: '週期', next: '下次扣款', trial: '試用到期', state: '狀態', quit: '想取消', title: '名稱' },
  show = (k, v) => (k === 'cycle' ? cycleOf(v).label : k === 'state' ? stateName(v) : k === 'quit' ? (v ? '是' : '否') : (v ?? '沒有'));
export const preview = (a) => {
  const s = find(a.title);
  if (a.wants_out) return `把「${s.title}」標成想取消，扣款前會提醒你，並給你取消的網址。真的取消要自己去那個網站按。`;
  return Object.entries(patchOf(a)).map(([k, v]) => diff(`${s.title}・${NAME[k]}`, String(show(k, s[k])), String(show(k, v))));
};
export function update(a) {
  const s = find(a.title),
    p = patchOf(a),
    o = saveSub({ title: s.title, ...p }, s.id),
    help = quitHelp(s.title);
  return {
    message: p.quit
      ? `「${o.title}」標成想取消了。${s.url || help.url ? `取消的網址：${s.url || help.url}` : `怎麼取消：${s.steps || help.steps}`}`
      : p.state === 'off'
        ? `「${o.title}」停了，之後不再算進每月花費`
        : `「${o.title}」改好了：${Object.entries(p)
            .map(([k, v]) => `${NAME[k]}${s[k] != null && s[k] !== '' ? `從 ${show(k, s[k])}` : ''}改成 ${show(k, v)}`)
            .join('、')}`,
    data: p.quit ? { url: s.url || help.url, steps: s.steps || help.steps } : undefined,
    ids: [o.id],
    open: '#/subs/' + o.id
  };
}
export const beforeRemove = (a) => `訂閱簿裡的「${find(a.title).title}」（記過的帳會留著）`;
export function remove(a) {
  const s = find(a.title);
  store.remove([s.id], { label: `刪掉訂閱「${s.title}」` });
  return { message: `「${s.title}」從訂閱簿拿掉了`, open: '#/subs' };
}
