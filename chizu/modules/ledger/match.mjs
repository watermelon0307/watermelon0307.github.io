// 沒有連上 AI 時，從一句話看出使用者要記帳、查帳還是設預算。
import { chineseNumber } from '../../nl/index.mjs';
import { addDays, addMonths, dateOf, endOfMonth, startOfMonth, startOfWeek, today } from '../../core/time.mjs';
import { has } from '../../core/find.mjs';
import { bills, cats, entries, latest, nameOf, say } from './data.mjs';
import { ahead, pending } from './plan.mjs';
import { balances } from './sums.mjs';
import { subs } from '../subs/data.mjs';
import { serviceOf } from '../subs/services.mjs';

const trim = (t) =>
  String(t || '')
    .trim()
    .replace(/[。！!]+$/, '');
const RANGE = [
  [/今天|今日/, (t) => [t, t]],
  [/昨天|昨日/, (t) => [addDays(t, -1), addDays(t, -1)]],
  [/前天/, (t) => [addDays(t, -2), addDays(t, -2)]],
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
  [/這個?月|本月/, (t) => [startOfMonth(t), t]]
];
const count = (w) => (/\d/.test(w) ? +w : w === '兩' ? 2 : chineseNumber(w));
/** 「六月」「去年 11 月」：沒說哪一年就是最近過去的那一個 */
function monthIn(s, t) {
  const m = /(?:(去年|今年|\d{4}\s*年)的?\s*)?(\d{1,2}|十[一二]?|[一二三四五六七八九])\s*月份?(?!\s*\d)/.exec(s),
    n = m && count(m[2]);
  if (!(n >= 1 && n <= 12)) return null;
  const now = +t.slice(0, 4),
    first = (y) => `${y}-${String(n).padStart(2, '0')}-01`,
    y = m[1] === '去年' ? now - 1 : +/\d{4}/.exec(m[1] || '')?.[0] || (first(now) > t ? now - 1 : now);
  return [first(y), endOfMonth(first(y))];
}
/** 「最近 7 天」「過去兩個月」「這半年」 */
function spanIn(s, t) {
  const m = /(?:最近|過去|近|這)\s*(?:(\d{1,3}|[一二兩三四五六七八九十]+)\s*(天|日|週|周|個?禮拜|個?星期|個?月|年)|(半年))/.exec(s);
  if (!m) return null;
  const n = m[3] ? 6 : count(m[1]);
  return [m[3] || /月/.test(m[2]) ? addDays(addMonths(t, -n), 1) : /年/.test(m[2]) ? addDays(addMonths(t, -12 * n), 1) : addDays(t, 1 - n * (/天|日/.test(m[2]) ? 1 : 7)), t];
}
const rangeIn = (s) => {
    const t = today(),
      said = spanIn(s, t) || RANGE.find(([re]) => re.test(s) && !/年.*月/.test(s))?.[1](t) || monthIn(s, t),
      [from, to] = said || [startOfMonth(t), t];
    return { from, to, sure: !!said };
  },
  catIn = (s) => cats('out').find((c) => s.includes(c.name))?.name;
const amountIn = (s) => {
  const m = /(\d[\d,]*(?:\.\d+)?)\s*(萬|千)?/.exec(s);
  if (m) return +m[1].replaceAll(',', '') * ({ 萬: 1e4, 千: 1e3 }[m[2]] || 1);
  const z = /[一二兩三四五六七八九十百千萬]{2,}/.exec(s);
  return z ? chineseNumber(z[0]) : null;
};

const EVERY = /每(?:個|兩個|半)?(?:週|周|月|季|年)|月繳|年繳/;
// 「買了衛生紙」「繳了電話費」：花了錢但沒說多少，問一聲就能記
const PAID = /^(?:我)?(?:今天|昨天|前天|剛剛?|剛才|已經)*(?:[在去]\S{1,8}?)?(?:買|繳|付)(?:好|到|完)?了(?=\S{2})(?!.*(?:嗎|沒|再|就|之後|以後|然後|\?|？)).{2,24}$/;
function unpriced(t) {
  const s = t.replace(/^(\S{2,10}?)(?:已經)?(買|繳|付)(?:好|到|完)?了$/, '$2了$1'), // 「電話費繳了」也是同一句
    it = PAID.test(s) && !/\d/.test(s) && say(`${s} 100`).items[0];
  if (!it?.title) return null;
  const { title, category, date, shop } = it;
  return { args: { items: [{ title, date, type: 'out', ...(category && { category }), ...(shop && { shop }) }] }, score: 0.7, ask: [{ field: 'items.0.amount', type: 'number', text: `「${title}」花了多少？` }] };
}
export function log(text) {
  const t = trim(text),
    r = say(t.replace(/^(?:請|幫我|麻煩)*(?:記帳|記一筆|記下|記一下)[：:，,\s]*/, '')),
    score = /^(?:請|幫我|麻煩)*(?:記帳|記一筆)/.test(t) && r.items.length ? 0.96 : r.score;
  if (!r.items.length) return unpriced(t);
  if (score < 0.45 || /訂閱|預算|改成|改為|刪掉|刪除|記錯|[漲降](?:價|到|成)/.test(t) || EVERY.test(t)) return null;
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
  const { from, to } = rangeIn(/比/.test(s) ? '' : s), // 「跟上個月比」要看的是這個月，報告裡本來就有比較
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
  return /(?:接下來|這個?月|下個?月|最近|快|這週|下週).{0,8}(?:扣款|扣錢|要繳|要付|該繳|繳什麼|帳單)|(?:繳|付)(?:了|過)?(?:嗎|沒有?)$|有(?:什麼|哪些)(?:要繳|要付|帳單|扣款)|(?:什麼|哪些).{0,4}(?:快|要)扣款/.test(
    s
  )
    ? { args: { days: /這週|下週/.test(s) ? 14 : 30 }, score: 0.92 }
    : null;
}
/** 「房租繳了」「電話費付了 499」：真的有這一筆在等才接，不然就是在說別的事 */
export function paid(text) {
  const s = trim(text),
    price = /([\d,]+(?:\.\d+)?)\s*(?:元|塊)?(?!\s*[\d,.月日號期])/.exec(s),
    m = /^(?:我|已經|把)*(.{1,20}?)\s*(?:已經)?(?:[繳付扣匯領](?:掉|完|好|過|清|到)?了|(?:入帳|進帳)了?)$/.exec((price ? s.replace(price[0], ' ') : s).trim());
  if (!m) return null;
  const name = m[1].trim(),
    hit = [...pending(), ...ahead(60)].find((d) => d.title.includes(name) || name.includes(d.title));
  return hit ? { args: { title: hit.title, ...(price && { amount: amountIn(price[1]) }) }, score: 0.96 } : null;
}
/** 說的是哪一筆：「昨天的全聯」「剛剛那筆」。真的記過才算，不然是在講別的事 */
function recall(said) {
  const word = said.replace(/^(?:今天|昨天|前天|剛剛|剛才)?的?\s*|(?:的?那[一]?筆|的?帳|的?金額|的?價錢)+$/g, '').trim();
  if (!word) return /剛剛|剛才|那/.test(said) ? latest(1)[0] : null;
  const day = /昨天|前天|今天/.test(said) && rangeIn(said).from;
  return entries().find((e) => (!day || dateOf(e.date) === day) && has([nameOf(e), e.shop], word));
}
export function amend(text) {
  const m = /^(?:把|將)?(.{1,20}?)(?:改成|改為|應該是|其實是)\s*(.+)$/.exec(trim(text)),
    e = m && recall(m[1]);
  if (!e) return null;
  const amount = /^[\d,.]+\s*(?:元|塊)?$/.test(m[2]) && amountIn(m[2]),
    category = cats(e.type).find((c) => m[2].includes(c.name))?.name;
  return amount || category ? { args: { id: e.id, title: nameOf(e), ...(amount ? { new_amount: amount } : { new_category: category }) }, score: 0.95 } : null;
}
export function erase(text) {
  const s = trim(text),
    m = /^(?:刪掉|刪除|移除|拿掉)\s*(.{1,24})$/.exec(s) || /^(?:把|將)(.{1,24}?)(?:刪掉|刪除|移除|拿掉)$/.exec(s),
    e = m && recall(m[1]);
  return e ? { args: { id: e.id, title: nameOf(e) }, score: 0.9 } : null;
}
/** 「房租每個月 9500」「每個月 5 號繳房租 9500」：固定要付的，不是今天花掉的 */
export function recurring(text) {
  const s = trim(text),
    amount = amountIn(s.replace(/\d{1,2}\s*[號日]/, ' ')),
    price = /^(.+?)[漲降]價?(?:到|成)\s*[\d,.]+\s*(?:元|塊)?$/.exec(s),
    old = price && bills().find((b) => b.title.includes(price[1].trim()));
  if (old) return { args: { title: old.title, amount }, score: 0.95 };
  if (!amount || !EVERY.test(s) || /訂閱|預算|提醒|花|存/.test(s)) return null;
  const on = /(\d{1,2})\s*[號日]/.exec(s)?.[1],
    title = nameLeft(s.replace(/\d{1,2}\s*[號日]/, ' '));
  if (!title || title.length > 16 || serviceOf(title)) return null;
  return { args: { title, amount, cycle: /每兩個月/.test(s) ? 'month2' : cycleIn(s) || 'month', ...(on && { next: nextDay(+on) }) }, score: 0.94 };
}
/** 這個月或下個月的幾號，沒有那一天就是月底 */
function nextDay(n, t = today()) {
  const at = (m) => {
    const end = endOfMonth(m);
    return +end.slice(8) < n ? end : m.slice(0, 8) + String(n).padStart(2, '0');
  };
  const d = at(startOfMonth(t));
  return d >= t ? d : at(addMonths(startOfMonth(t), 1));
}
export function owes(text) {
  const s = trim(text);
  if (!/誰.{0,4}(?:欠|沒還|還沒還)|欠(?:誰|我多少|多少)|我欠.{1,8}多少|分帳.{0,6}(?:清|誰|剩|多少)/.test(s)) return null;
  const who = balances(entries()).find((b) => s.includes(b.name));
  return { args: who ? { person: who.name } : {}, score: 0.93 };
}
export function balance(text) {
  const s = trim(text);
  return /(?:還有|還剩|剩下?)多少(?:錢|元)|餘額(?:還?有|剩|是)?(?:多少)?$|(?:戶頭|帳戶|存款).{0,6}多少/.test(s) && !/預算|花|存到|存了/.test(s) ? { args: {}, score: 0.92 } : null;
}
const CYCLE = [
  [/每週|每周|週繳/, 'week'],
  [/每季|三個月/, 'quarter'],
  [/半年/, 'half'],
  [/每年|年繳|一年|年費/, 'year'],
  [/每個?月|月繳|一個月|月費/, 'month']
];
const cycleIn = (s) => CYCLE.find(([re]) => re.test(s))?.[1];
/** 金額與週期拿掉之後剩下的名字 */
const nameLeft = (s) =>
  s
    .replace(/(\d[\d,.]*)\s*(?:元|塊|美金|usd|nt\$)?/i, ' ')
    .replace(/每週|每兩個月|每個?月|每季|每半年|每年|月繳|年繳|一個月|一年|月費|年費|nt\$|\$|元/gi, ' ')
    .replace(/[，,\s]+/g, ' ')
    .replace(/^(?:\s|都?要|固定|我|繳|付)+(?=\S{2})|(?:\s|都?要|固定|繳|付|是)+$/g, '')
    .trim();
export function subscribe(text) {
  const s = trim(text),
    known = EVERY.test(s) && serviceOf(nameLeft(s)) && ['', s], // 「Netflix 每個月 390」沒說訂閱也知道
    m =
      /^(?:請|幫我|我)*(?:新增|加入?|記下|記一個)?(?:一個)?訂閱(?:了)?[：:，,\s]*(.+)$/.exec(s) || /^(.+?)(?:的)?訂閱[，,\s]*((?:每|一個?月|月|年).*\d.*)$/.exec(s) || known;
  if (!m || /什麼|哪些|多少|取消|清單|改成|漲/.test(s)) return null;
  const rest = [m[1], m[2]].filter(Boolean).join(' '),
    amount = amountIn(rest),
    cycle = cycleIn(rest),
    title = nameLeft(rest);
  return title && amount
    ? { args: { title, amount, ...(cycle && { cycle }) }, score: 0.94 }
    : title && title.length < 30
      ? { args: { title }, score: 0.7, ask: [{ field: 'amount', text: `「${title}」一次扣多少錢？` }] }
      : null;
}
export function quit(text) {
  const s = trim(text),
    m = /^(?:我)?想(?:要)?(?:取消|退掉|停掉)(?:訂閱)?\s*(.+?)(?:的?訂閱|了)?$/.exec(s) || /^(?:我)?(.+?)(?:不(?:想)?(?:再)?(?:訂|續訂)了?|想取消(?:訂閱)?)$/.exec(s);
  const hit = m && subOf(m[1]);
  return hit ? { args: { title: hit.title, wants_out: true }, score: 0.94 } : null;
}
function subOf(said) {
  const q = said.trim().toLowerCase();
  return q && subs().find((x) => !x.off && (x.title.toLowerCase().includes(q) || q.includes(x.title.toLowerCase())));
}
/** 一個訂閱變了：想取消、已經取消、價錢變了。說「那筆、昨天的」是在改舊帳，不是改訂閱 */
export function resub(text) {
  const s = trim(text),
    out = quit(text);
  if (out || /那[一]?筆|剛剛|昨天|前天|今天/.test(s)) return out;
  const gone = /^(.+?)(?:的?訂閱)?(?:已經)?(?:取消|停掉|退掉|退訂)了$/.exec(s),
    price = /^(?:把|將)?(.+?)(?:的?訂閱|的?月費|的?年費)?\s*(?:(?:漲價?|降價?|改|變)(?:到|成|為)\s*(?:每個?月|一個月|每年|一年)?|每個?月|一個月|每年|一年)\s*([\d,.]+)\s*(?:元|塊)?$/.exec(s),
    hit = subOf((gone || price)?.[1] || '');
  if (!hit || (price && !gone && amountIn(price[2]) === hit.amount)) return null;
  return { args: { title: hit.title, ...(gone ? { state: 'off' } : { amount: amountIn(price[2]) }) }, score: 0.96 };
}
export function listSubs(text) {
  return /(?:有|訂了|訂閱了)(?:哪些|什麼).{0,4}(?:訂閱|會員)?$|訂閱(?:清單|有哪些|花多少|一個月多少|總共多少)|(?:哪些|什麼)訂閱/.test(trim(text)) && /訂/.test(text)
    ? { args: {}, score: 0.92 }
    : null;
}
