// 沒有連上 AI 時，從一句話看出使用者要記帳、查帳還是設預算。
import { chineseNumber } from '../../nl/index.mjs';
import { addDays, addMonths, endOfMonth, startOfMonth, startOfWeek, today } from '../../core/time.mjs';
import { cats, say } from './data.mjs';
import { subs } from '../subs/data.mjs';

const trim = (t) =>
  String(t || '')
    .trim()
    .replace(/[。！!]+$/, '');
const RANGE = [
  [/今天|今日/, (t) => [t, t]],
  [/昨天|昨日/, (t) => [addDays(t, -1), addDays(t, -1)]],
  [/上週|上周|上個?禮拜|上個?星期/, (t) => [addDays(startOfWeek(t), -7), addDays(startOfWeek(t), -1)]],
  [/這週|這周|本週|這個?禮拜|這個?星期/, (t) => [startOfWeek(t), t]],
  [
    /上個?月/,
    (t) => {
      const m = addMonths(startOfMonth(t), -1);
      return [m, endOfMonth(m)];
    }
  ],
  [/今年/, (t) => [t.slice(0, 4) + '-01-01', t]],
  [/去年/, (t) => [`${+t.slice(0, 4) - 1}-01-01`, `${+t.slice(0, 4) - 1}-12-31`]],
  [/這個?月|本月|月/, (t) => [startOfMonth(t), t]]
];
const rangeIn = (s) => {
    const f = RANGE.find(([re]) => re.test(s))?.[1],
      [from, to] = (f || RANGE.at(-1)[1])(today());
    return { from, to, sure: !!f };
  },
  catIn = (s) => cats('out').find((c) => s.includes(c.name))?.name;
const amountIn = (s) => {
  const m = /(\d[\d,]*(?:\.\d+)?)\s*(萬|千)?/.exec(s);
  if (m) return +m[1].replaceAll(',', '') * ({ 萬: 1e4, 千: 1e3 }[m[2]] || 1);
  const z = /[一二兩三四五六七八九十百千萬]{2,}/.exec(s);
  return z ? chineseNumber(z[0]) : null;
};

export function log(text) {
  const t = trim(text),
    r = say(t.replace(/^(?:請|幫我|麻煩)*(?:記帳|記一筆|記下|記一下)[：:，,\s]*/, '')),
    score = /^(?:請|幫我|麻煩)*(?:記帳|記一筆)/.test(t) && r.items.length ? 0.96 : r.score;
  if (!r.items.length || score < 0.45 || /訂閱|預算/.test(t)) return null;
  const keep = ['title', 'amount', 'currency', 'type', 'category', 'date', 'shop', 'account', 'toAccount', 'person', 'dir'];
  return {
    args: {
      items: r.items.map((i) => ({
        ...Object.fromEntries(keep.filter((k) => i[k]).map((k) => [k, i[k]])),
        ...(i.split && { split_total: i.split.total, split_with: i.split.parts.map((p) => p.name), ...(i.split.by && { paid_by: i.split.by.name }) })
      }))
    },
    score
  };
}
export function report(text) {
  const s = trim(text);
  if (!/花了?多少|支出多少|花費|開銷|花最多|收支|賺了?多少|收入多少|記帳(?:統計|報告|總結)/.test(s) || /預算設|訂閱/.test(s)) return null;
  const { from, to } = rangeIn(s),
    category = catIn(s);
  return { args: { from, to, ...(category && { category }) }, score: 0.93 };
}
export function list(text) {
  const s = trim(text);
  if (!/(?:買了|花在|花了).{0,4}(?:什麼|哪)|(?:支出|收支|記帳|消費)(?:明細|紀錄|記錄)|(?:查|找|看).{0,10}(?:的帳|帳目)/.test(s)) return null;
  const { from, to, sure } = rangeIn(s),
    category = catIn(s);
  return { args: { ...(sure && { from, to }), ...(category && { category }) }, score: 0.9 };
}
export function budget(text) {
  const s = trim(text);
  if (!/預算/.test(s)) return null;
  const amount = amountIn(s),
    category = catIn(s);
  if (amount && !/多少|剩|還有/.test(s)) return { args: { amount, ...(category && { category }) }, score: 0.94 };
  return null;
}
export function left(text) {
  const s = trim(text);
  return /預算.*(?:剩|還有|多少|夠)|(?:剩|還有)多少預算/.test(s) && !/設|改成/.test(s) ? { args: { from: startOfMonth(today()), to: today() }, score: 0.94 } : null;
}
export function due(text) {
  const s = trim(text);
  return /(?:接下來|這個?月|下個?月|最近|快|這週|下週).{0,8}(?:扣款|扣錢|要繳|要付|該繳|繳什麼|帳單)|有(?:什麼|哪些)(?:要繳|要付|帳單|扣款)|(?:什麼|哪些).{0,4}(?:快|要)扣款/.test(
    s
  )
    ? { args: { days: /這週|下週/.test(s) ? 14 : 30 }, score: 0.92 }
    : null;
}
const CYCLE = [
  [/每週|每周|週繳/, 'week'],
  [/每季|三個月/, 'quarter'],
  [/半年/, 'half'],
  [/每年|年繳|一年|年費/, 'year'],
  [/每個?月|月繳|一個月|月費/, 'month']
];
export function subscribe(text) {
  const s = trim(text),
    m = /^(?:請|幫我|我)*(?:新增|加入?|記下|記一個)?(?:一個)?訂閱(?:了)?[：:，,\s]*(.+)$/.exec(s) || /^(.+?)(?:的)?訂閱[，,\s]*((?:每|一個?月|月|年).*\d.*)$/.exec(s);
  if (!m || /什麼|哪些|多少|取消|清單/.test(s)) return null;
  const rest = [m[1], m[2]].filter(Boolean).join(' '),
    amount = amountIn(rest),
    cycle = CYCLE.find(([re]) => re.test(rest))?.[1];
  const title = rest
    .replace(/(\d[\d,.]*)\s*(?:元|塊|美金|usd|nt\$)?/i, ' ')
    .replace(/每週|每個?月|每季|每半年|每年|月繳|年繳|一個月|一年|月費|年費|nt\$|\$|元/gi, ' ')
    .replace(/[，,\s]+/g, ' ')
    .trim();
  return title && amount
    ? { args: { title, amount, ...(cycle && { cycle }) }, score: 0.94 }
    : title && title.length < 30
      ? { args: { title }, score: 0.7, ask: [{ field: 'amount', text: `「${title}」一次扣多少錢？` }] }
      : null;
}
export function quit(text) {
  const s = trim(text),
    m = /^(?:我)?想(?:要)?(?:取消|退掉|停掉)(?:訂閱)?\s*(.+?)(?:的?訂閱|了)?$/.exec(s) || /^(?:我)?(.+?)(?:不(?:想)?(?:再)?(?:訂|續訂)了?|想取消(?:訂閱)?)$/.exec(s);
  if (!m) return null;
  const hit = subs().find((x) => !x.off && (x.title.toLowerCase().includes(m[1].toLowerCase()) || m[1].toLowerCase().includes(x.title.toLowerCase())));
  return hit ? { args: { title: hit.title, wants_out: true }, score: 0.94 } : null;
}
export function listSubs(text) {
  return /(?:有|訂了|訂閱了)(?:哪些|什麼).{0,4}(?:訂閱|會員)?$|訂閱(?:清單|有哪些|花多少|一個月多少|總共多少)|(?:哪些|什麼)訂閱/.test(trim(text)) && /訂/.test(text)
    ? { args: {}, score: 0.92 }
    : null;
}
