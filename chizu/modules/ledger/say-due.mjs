// 從一句話讀出「還沒付的帳單」和「訂閱」：錢、日子、多久一次各自挖出來，剩下的才是名稱。純函式。
import { chineseNumber, parseWhen } from '../../nl/index.mjs';
import { addDays, addMonths, dateOf, diffDays } from '../../core/time.mjs';
import { stepOn } from './cycles.mjs';
import { prices } from './say.mjs';

const GAP = '\u0001',
  hide = (s, re) => s.replace(re, (m) => GAP.repeat(m.length)),
  cut = (s, from, to) => s.slice(0, from) + ' '.repeat(Math.max(0, to - from)) + s.slice(to);
// 名字裡的數字和加號不是錢：Microsoft 365、Disney+ 270、4K 方案；「1200 月底前」的月底是日子，不是 1200 個月
const NOT_MONEY = [/(?:microsoft|office|windows)\s*\d{2,4}/gi, /[a-z]\+/gi, /(?:^|\D)[48]k(?![a-z])/gi, /月[底初中]/g],
  moneyIn = (s) => prices(NOT_MONEY.reduce(hide, s));
/** 有寫幣別的優先，不然拿最後一個（名字裡的數字多半在前面） */
function takeMoney(s) {
  const l = moneyIn(s),
    p = l.find((x) => x.mark) || l.at(-1);
  return p ? { amount: p.value, currency: p.currency, at: p.from, rest: cut(s, p.from, p.to) } : { rest: s };
}
/** 只說「下個月」「每月」的，不算知道是哪一天 */
function takeDay(s, now) {
  const w = parseWhen(s, { now, prefs: {} });
  if (!w?.span) return { rest: s };
  const said = s.slice(...w.span),
    sure = w.date && said.replace(/每個?(?:月|年|週|周|禮拜|星期|季|半年)|\s/g, '');
  return { date: sure ? w.date : null, rest: cut(s, ...w.span) };
}
function days(s, now, times = 2) {
  let rest = s,
    date = null;
  for (let i = 0; i < times; i++) {
    const d = takeDay(rest, now);
    if (d.rest === rest) break;
    rest = d.rest;
    date ||= d.date;
  }
  return { rest, date };
}

// ---------- 還沒付的 ----------
const ASKING = /[?？]|嗎$|多少|什麼|哪[一天些個]|幾[號塊元]|誰|怎麼|是不是|有沒有|了沒/;
const BILL = /費|稅|租(?!借|車)|帳單|繳費單|繳款單|罰單|信用卡|貸款?|保險|健保|勞保|國民年金|訂金|定金|尾款|押金|瓦斯|水電/;
// 錢還沒出去的說法：要繳、該付、還沒交、欠繳、1/5 前繳、帳單來了、繳費期限。「小安要付我」是別人的事，另外看
const PAY = '(?:繳|付(?!費)|匯|交(?!通|代|流|往|換|易|友|給))',
  UNPAID = new RegExp(
    `(?:要|該|得|必須|記得|別忘了|準備|待|應)(?:去|先|再|來)?${PAY}(?!了)|(?:還沒|尚未|未|沒)有?${PAY}(?!過)|(?:欠|漏|忘了|忘記)${PAY}|帳單(?:已經|終於)?(?:來|到|寄來|出來|下來)了|(?:收到|接到|拿到).{0,10}(?:帳單|繳費單|繳款單|罰單)|前(?:要|得|去|先)*${PAY}(?!了)|(?:繳費|繳款|付款|繳納)(?:期限|截止)`
  );
const SOMEONE = /(?:付|匯|轉|還)(?:錢|款)?給?(?:我(?!的|們)|[他她你]|[小阿老][^費稅租]|爸|媽|朋友|同事|室友)/;
/** 這句話是不是「還沒付」：帳的 log 看到就不能記成今天花掉的 */
export const notYet = (s) => !/(?:繳|付|匯|交)(?:清|掉|完|好|過)?了/.test(s) && (UNPAID.test(s) || (/到期/.test(s) && BILL.test(s)));
const LEAD =
  /^(?:請|麻煩|幫我|幫忙|我們?|記得|別忘了|不要忘記|提醒我?|記錄?一下|記錄?|記下|新增|加一筆|收到|接到|拿到|這一?期的?|本期的?|[這上下]個?月的?|本月的?|這次的?|今天|有|一?[筆張]|和|跟|與|還有|以及|[的、\s：:])+/;
/** 名稱：拿掉繳、期限、到期這些字；「電話費帳單」就是電話費，「信用卡帳單」留著 */
function billName(s) {
  const x = s
    .replace(/(?:繳費|繳款|付款|繳納)?(?:最後)?(?:期限|截止日?期?)(?:是|為|到)?|最晚|最後一天/g, ' ')
    .replace(/(?:要|該|得|需要|必須|應該?|準備|待|記得|還沒|尚未|未|沒|欠|漏|忘了|忘記)*有?(?:去|先|再|來)?(?:繳|付|匯|交)(?:款|清|掉|完|出去)?(?=[\s，,。]|$)/g, ' ')
    .replace(/(?:要|該|得|需要|必須|應該?|準備|記得|還沒|尚未|未|沒|有|欠|漏|忘了|忘記|去|先|再)+(?:繳|付|匯|交)|(?:以前|之前|前|內)(?=[\s，,。]|$)|(?:就|快|要|已經|會)*到期了?|(?:已經|終於)?(?:來|到|寄來|出來|下來)了|(?:金額|總共|一共|共|是)(?=[\s，,。]|$)/g, ' ');
  const words = x
    .split(/[\s，,。；;：:]+/)
    .map((w) => w.replace(LEAD, '').replace(/^(?:繳費|繳款|付款|繳納)$|^(?:繳|付|匯|交)(?=\S{2})/, '').replace(/(費|稅|電|水|瓦斯|電話|網路|租)的?(?:帳單|繳費單|繳款單)$/, '$1').replace(/[的是要了]$/, ''))
    .filter(Boolean);
  const all = words.join(' ');
  return (all.length <= 16 ? all : words.find((w) => BILL.test(w)) || words[0] || '').trim();
}
/** 「電費 1,250 元，1/5 前要繳」→ { items:[{ title, amount }], next }；不是還沒付的帳單就回 null */
export function readBill(text, now) {
  const s = String(text).trim();
  if (!notYet(s) || ASKING.test(s) || SOMEONE.test(s) || /保固|試用|續訂|訂閱|預算|每(?:個|兩個|半)?(?:週|周|月|季|年)/.test(s)) return null;
  const l = moneyIn(s),
    items = [];
  let rest = s,
    from = 0;
  for (const p of l) rest = cut(rest, p.from, p.to);
  const day = days(rest, now),
    today = dateOf(now);
  // 「電費 1250 元和水費 320 元」：每個金額跟著它前面的名字
  for (const p of l.length > 1 ? l : []) {
    items.push({ title: billName(day.rest.slice(from, p.from)), amount: p.value });
    from = p.to;
  }
  if (!items.length || items.some((i) => !i.title)) items.splice(0, items.length, { title: billName(day.rest), amount: l.at(-1)?.value });
  const [{ title, amount }] = items;
  if (!amount && (!BILL.test(title || s) || !(day.date ? /要|該|到期|帳單|期限|[沒未欠]/ : /帳單|[沒未欠]/).test(s))) return null; // 沒說多少，又看不出是帳單：「記得繳電費」只是一件要做的事
  let next = day.date;
  // 「12/20 到期還沒繳」：已經過了，不是明年的 12/20
  if (next && diffDays(today, next) > 300 && !/20\d\d|明年/.test(s)) next = addMonths(next, -12);
  return { items, next };
}

// ---------- 訂閱 ----------
const COUNT = /^\s*(\d{1,3}|[一二兩三四五六七八九十]+|半)\s*(天|日|週|周|個?禮拜|個?星期|個月|年)/,
  CYCLE = [
    [/每個?(?:週|周|禮拜|星期)|週繳/g, 'week'],
    [/每季|每三個月|季繳/g, 'quarter'],
    [/每?半年/g, 'half'],
    [/每年|一年|年繳|年費|年約|年訂/g, 'year'],
    [/每個?月|一個月|月繳|月費|月訂/g, 'month']
  ];
/** 試用到哪天：「試用到 1/10」「免費試用一個月」「1/10 試用到期」 */
function takeTrial(s, now) {
  const m = /(?:免費)?試用期?(?:到(?!期)|至|還有|剩)?/.exec(s);
  if (!m) return { rest: s };
  const from = m.index,
    end = from + m[0].length,
    tail = s.slice(end).split(/[，,；;]/)[0],
    n = COUNT.exec(tail),
    today = dateOf(now);
  if (n) {
    const k = n[1] === '半' ? 0.5 : chineseNumber(n[1]) || +n[1],
      date = /天|日/.test(n[2]) ? addDays(today, k) : /月/.test(n[2]) ? (k < 1 ? addDays(today, 15) : addMonths(today, k)) : /年/.test(n[2]) ? addMonths(today, 12 * k) : addDays(today, 7 * k);
    return { trial: date, rest: cut(s, from, end + n[0].length) };
  }
  const after = parseWhen(tail, { now, prefs: {} }),
    before = after?.date ? null : parseWhen(s.slice(0, from), { now, prefs: {} });
  if (after?.date) return { trial: after.date, rest: cut(s, from, end + after.span[1]) };
  return before?.date ? { trial: before.date, rest: cut(cut(s, ...before.span), from, end) } : { rest: cut(s, from, end) };
}
/** 週期說了兩種時（每月 30 元，每年 3/1 續訂），離金額最近的那個才是金額的週期 */
function cycleNear(s, at) {
  const l = CYCLE.flatMap(([re, v]) => [...s.matchAll(re)].map((m) => ({ v, far: Math.abs(m.index - (at ?? 0)) })));
  return l.sort((a, b) => a.far - b.far)[0]?.v;
}
/** 「Netflix 390 每月 5 號扣款」→ { title, amount, currency, cycle, next, trial_until }，沒說的就沒有 */
export function readSub(text, now) {
  const src = String(text).trim(),
    trial = takeTrial(src, now),
    money = takeMoney(trial.rest),
    cycle = cycleNear(trial.rest, money.at),
    // 「用信用卡扣」「刷國泰卡」：哪個帳戶付的
    by = /(?:用|刷|走|從)\s*(\S{0,6}?(?:卡|銀行|帳戶|郵局|line ?pay|街口|現金))(?:付款?|扣款?|刷|繳)?/i.exec(money.rest),
    day = days(by ? cut(money.rest, by.index, by.index + by[0].length) : money.rest, now),
    today = dateOf(now),
    starts = /(?:從|自).{0,8}(?:開始|起)|開始/.test(day.rest) || /開始|起$/.test(src);
  // 「今天開始訂」：今天已經扣了，下次是一個週期之後
  const next = day.date && starts && day.date <= today ? stepOn(day.date, cycle || 'month', today) : day.date && day.date >= today ? day.date : null;
  const title = day.rest
    .replace(/(?:續訂|續約|自動)?(?:扣款|扣錢|扣)日?|續訂|續約|下一?次|之後|然後|每次|費用|月費|年費|從|開始|到期|結束/g, ' ')
    .replace(/每(?:個|兩個|三個|半)?(?:週|周|禮拜|星期|月|季|年)|[月年週季]繳|[月年]訂|一個月|一年|半年/g, ' ')
    .replace(/(?:請|麻煩|幫我|幫忙|我)*(?:剛剛?|昨天|今天)?(?:新增|加入|加|記下|記一個|記|買|辦|開)?(?:一個|了)?訂(?:閱|了)了?/g, ' ')
    .replace(/[，,。；;：:]+|\s+/g, ' ')
    .replace(/^(?:\s|都?要|的|我|是|用|花)+(?=\S{2})|(?:\s|都?要|的|是|會|在|起)+$/g, '')
    .trim();
  return { title, ...(money.amount && { amount: money.amount }), ...(money.currency && money.currency !== 'TWD' && { currency: money.currency }), ...(cycle && { cycle }), ...(next && { next }), ...(trial.trial && { trial_until: trial.trial }), ...(by && { account: by[1] }) };
}
export const isBill = (title) => BILL.test(title);
