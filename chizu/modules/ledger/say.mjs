// 一句話拆成好幾筆：「午餐 120、捷運 25、昨天全聯 860」。純函式：現在幾點、帳戶、以前的習慣都從 ctx 來。
//   sayExpense(text, ctx) → { items:[{ title, amount, currency, type, category, date, shop, account, toAccount, split, person, dir, tags, sure, at:[起,迄] }], score }
//   ctx = { now, tz, accounts:[{ id, title, type }], learn:(文字, 收支) => 分類｜null, cats, base }
//   account／toAccount 是帳戶的 id，或還沒有帳戶時的種類代號（cash card bank epay transit）
import { chineseNumber, parseWhen } from '../../nl/index.mjs';
import { addDays, addMonths, dateOf, today } from '../../core/time.mjs';
const todayOf = (now) => (now ? dateOf(now) : today());
import { guessCategory, shopIn } from './cats.mjs';
import { round, work } from './money.mjs';

const CUR = [
  ['USD', 'us\\$|usd|美金|美元|美刀'],
  ['JPY', 'jpy|日幣|日圓|日元|円|¥|￥'],
  ['HKD', 'hk\\$|hkd|港幣|港元'],
  ['CNY', 'rmb|cny|人民幣'],
  ['EUR', '€|eur|歐元'],
  ['GBP', '£|gbp|英鎊'],
  ['KRW', '₩|krw|韓元|韓幣|韓圓'],
  ['SGD', 'sgd|新幣|新加坡幣'],
  ['THB', '฿|thb|泰銖|泰幣'],
  ['VND', 'vnd|越南盾'],
  ['MYR', 'myr|馬幣|令吉'],
  ['AUD', 'aud|澳幣'],
  ['CAD', 'cad|加幣'],
  ['PHP', 'php|披索'],
  ['IDR', 'idr|印尼盾'],
  ['CHF', 'chf|瑞郎'],
  ['NZD', 'nzd|紐幣'],
  ['TWD', 'nt\\$|ntd|twd|新台幣|台幣|\\$|塊錢|塊|元|圓']
];
const ANY = CUR.map((c) => c[1]).join('|'),
  LOCAL = /^(?:\$|塊錢|塊|元|圓)$/; // 沒說是哪一國的錢：就是使用者自己的主要幣別
const codeOf = (w) => (!w || LOCAL.test(w) ? null : CUR.find(([, re]) => new RegExp(`^(?:${re})$`, 'i').test(w))?.[0] || null);
const N = '\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?',
  ZH = '[一二兩两三四五六七八九十百千萬万零〇]{2,}';
// 數字後面接這些字是在講數量、時間、型號，不是價錢
const UNIT =
  /^(\s*)(?:(個|杯(?!子)|份|瓶|盒|包(?!包)|顆|片|條|支|枝|本(?!子)|張|件|雙|台|臺|組|袋|罐(?!罐)|串|碗|盤|隻|人|位|日|號|樓|點(?!心)|次|期|種|頁|字|集)|小時|分鐘|秒|天|月|年|週|周|星期|公里|公斤|公克|公升|公分|公尺|kg|km|ml|cc|cm|gb|mb|吋|坪|折|%|％|歲|分(?!期)|顆?星(?!期|巴克)|度|級|題|章|話|回|課|場|步|倍)/i;
const counts = (n, rest) => {
  const m = UNIT.exec(rest);
  return !!m && !(m[1] && m[2] && n >= 100);
}; // 「380 罐頭」是價錢，「2 罐」才是數量
// 店名、型號、促銷裡的數字：先遮起來，免得「7-11」被當成日期、「買 3 送 1」被當成價錢
const NAMES =
    /7-?11|7-?eleven|85\s?度\s?c|50\s?嵐|五十嵐|一?零四人力|買\s*\d+\s*送\s*\d+|第\s*\d+|(?:iphone|ipad|galaxy|pixel|ps|xbox|switch|windows|macbook|airpods|rtx|gtx|redmi|gopro)\s*\d{1,4}|[a-z]{1,3}\d{1,3}(?![\d.,]*\s*(?:元|塊))|3c|2nd|1st|(?:20\d\d[/-])?(?:1[0-2]|0?[1-9])[/-](?:3[01]|[12]\d|0?[1-9])(?![\d/.])(?=\s|[^\d\s+\-*x×÷])|\d{1,2}:\d{2}/gi,
  DAY = /(?:20\d\d[/-])?(?:1[0-2]|0?[1-9])[/-](?:3[01]|[12]\d|0?[1-9])|\d{1,2}:\d{2}/;
const HOLE = '\u0001',
  fold = (s) =>
    String(s ?? '')
      .replace(/[０-９．＋－＄％]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
      .replace(/[\u3000\t]/g, ' ')
      .replace(/＊|✕/g, '×');
const hide = (s, re) => s.replace(re, (m) => HOLE.repeat(m.length));

const AMOUNT = new RegExp(
    `([+-])?\\s*(${ANY})?\\s*((?:${N})(?:\\s*[+\\-*x×÷/]\\s*(?:${N}))*)\\s*(?:(萬|万|千|百)(?:(\\d)(千|百)?(?![\\d.,]))?|(k)(?![a-z]))?\\s*(${ANY})?`,
    'gi'
  ),
  ZH_AMOUNT = new RegExp(`(${ANY})?\\s*(${ZH})\\s*(${ANY})?`, 'gi');
const UNITS = { 萬: 1e4, 万: 1e4, 千: 1e3, 百: 100 };
/** 「1.2萬」「3萬5」「2千5百」「3k」 */
const scaled = (n, big, digit, small, k) => (k ? n * 1000 : n * (UNITS[big] || 1) + (digit ? digit * (UNITS[small] || UNITS[big] / 10) : 0));
/** 一段文字裡的價錢：{ from, to, value, currency, mark（有寫幣別）, sign } */
export function prices(src) {
  const s = hide(fold(src), NAMES),
    out = [];
  for (const m of s.matchAll(AMOUNT)) {
    const [all, sign, pre, n, big, digit, small, k, post] = m,
      end = m.index + all.trimEnd().length,
      plain = work(n.replace(/,/g, ''));
    if (plain === null || plain <= 0) continue;
    if (!pre && !post && (counts(plain, s.slice(end)) || /^\s*\/\s*\d/.test(s.slice(end)) || /^\d{8,}$/.test(n) || /[a-z]$/i.test(s.slice(0, m.index + all.length - all.trimStart().length)))) continue;
    if (/(?:[+\-*×÷/]|[\d\s]x)$/i.test(s.slice(0, m.index).trimEnd()) && !sign) continue;
    out.push({
      from: m.index + (all.length - all.trimStart().length),
      to: end,
      value: round(scaled(plain, big, digit, small, k)),
      currency: codeOf(pre) || codeOf(post),
      mark: !!(pre || post || big || k),
      sign: sign && !/\d\s*$/.test(s.slice(0, m.index)) ? sign : ''
    });
  }
  for (const m of s.matchAll(ZH_AMOUNT)) {
    const end = m.index + m[0].trimEnd().length;
    if (!/[十百千萬万]/.test(m[2]) || /^[百千萬万]/.test(m[2])) continue;
    if (!m[1] && !m[3] && !/^\s*(?:$|[,，、；;。!！\n ])/.test(s.slice(end))) continue; // 「五十嵐」「百香果」不是價錢：後面要是斷句或「元」
    const value = chineseNumber(m[2]);
    if (value > 0 && !out.some((a) => a.from < end && a.to > m.index))
      out.push({
        from: m.index + (m[0].length - m[0].trimStart().length),
        to: end,
        value,
        currency: codeOf(m[1]) || codeOf(m[3]),
        mark: !!(m[1] || m[3]),
        sign: ''
      });
  }
  return out.sort((a, b) => a.from - b.from);
}

const FUTURE = /明天|明日|後天|大後天|下週|下周|下禮拜|下星期|下個?月|明年/,
  SAID_DAY = /今|昨|前天|明|後天|週|周|星期|禮拜|月|日|號|天前|天後|\d\s*[/-]\s*\d/;
/** 還沒到的日子往回找一次；「12/25 大餐」離現在不到一個月，多半是先記起來的，不往回找 */
function lastOne(d, t, said) {
  if (/週|周|星期|禮拜/.test(said)) while (d > t) d = addDays(d, -7);
  else if (/月|\d\s*[/-]\s*\d/.test(said)) {
    if (!/\d{4}/.test(said) && d > addDays(t, 31)) while (d > t) d = addMonths(d, -12);
  } else while (d > t) d = addMonths(d, -1);
  return d;
}
/** 日期（含位置）。帳多半是過去的事：「12/20」今年還沒到就是去年的，「星期一」是剛過去的那個 */
export function whenIn(src, { now, tz } = {}) {
  const s = fold(src).replace(NAMES, (m) => (DAY.test(m) && !/^7-11$/.test(m) ? m : HOLE.repeat(m.length))),
    t = todayOf(now),
    w = parseWhen(s, { now, tz, prefs: {} });
  let d = w?.date || w?.range?.start || w?.range?.from || null;
  if (!w?.span) {
    const m = /上個?月/.exec(s);
    return m ? { date: addMonths(t, -1), from: m.index, to: m.index + m[0].length } : null;
  }
  const said = s.slice(w.span[0], w.span[1]);
  if (!d) {
    if (!/上個?月/.test(said)) return null;
    d = addMonths(t, -1);
  }
  d = dateOf(d);
  let word = said;
  if (!SAID_DAY.test(said)) d = t; // 「早上 8 點買早餐」說的是今天，不是下一個早上 8 點
  else if (d > t && !FUTURE.test(said)) d = lastOne(d, t, said);
  // 「星期一早餐」的「早」屬於早餐
  if (/[早午晚中]$/.test(word) && /^[餐飯茶]/.test(s.slice(w.span[1]))) word = word.slice(0, -1);
  return word.trim() ? { date: d, from: w.span[0], to: w.span[0] + word.length } : null;
}

const KIND = [
  ['transit', /悠遊卡|一卡通|icash|愛金卡/i],
  ['epay', /line\s?pay|街口|全支付|全盈\+?|台灣\s?pay|悠遊付|pi\s?錢包|橘子支付|電子支付|apple\s?pay|google\s?pay/i],
  ['card', /刷卡|信用卡|刷信用卡/],
  ['bank', /銀行|郵局|金融卡|轉帳|匯款/],
  ['cash', /付現|現金/]
];
/** 這句話講到哪個帳戶。先比對使用者自己取的名字，再看種類 */
export function accountIn(text, accounts = []) {
  const t = String(text || ''),
    own = accounts.filter((a) => a.title && t.toLowerCase().includes(a.title.toLowerCase())).sort((a, b) => b.title.length - a.title.length)[0];
  if (own) return { id: own.id, type: own.type, word: own.title };
  for (const [type, re] of KIND) {
    const m = re.exec(t);
    if (m) return { id: accounts.find((a) => a.type === type)?.id || type, type, word: m[0] };
  }
  return null;
}
// ---------- 分帳 ----------
const NUM = { 兩: 2, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 },
  WHO = '([^\\s、，,。；;0-9元塊]{1,8}?)',
  ONE = '[^\\s、，,。；;0-9元塊]{1,8}?',
  PEOPLE = `${ONE}(?:\\s*[、,，]\\s*${ONE})*`,
  SHARE = '平分|均分|分攤|各半|各付一半|一人一半|對半分|AA制?';
const EACH = /(\d{1,2}|[兩两二三四五六七八九十])\s*個?人\s*(?:平分|均分|分攤|分|一起)|(?:分給?|除以)\s*(\d{1,2}|[兩两二三四五六七八九十])\s*個?人/,
  WITH = new RegExp(`(?:跟|和|與)\\s*(${PEOPLE})\\s*(?:一起)?(?:${SHARE}|分)`, 'i'),
  TOGETHER = new RegExp(`((?:跟|和|與)\\s*(${PEOPLE})\\s*(?:一起)?)(?=去|吃|喝|看|搭|坐|買|住|玩|唱|逛|訂)[\\s\\S]*?(?:${SHARE})`, 'i'), // 「跟小安吃飯 900 平分」
  EVEN = new RegExp(SHARE, 'i'),
  PAID = new RegExp(`${WHO}(?:先付|先墊|代墊|幫我付|付的)`),
  MINE = /是?我(?:自己)?先?(?:付|墊|代墊|出)(?:的|了|錢)*/;

/** 誰先付的。「晚餐阿哲先付」前面認得出來在買什麼的那一段，不是人名 */
function payerIn(s) {
  const m = PAID.exec(s);
  if (!m) return null;
  let name = m[1].replace(/^[是由]/, '');
  for (let i = 2; i < name.length; i++)
    if (guessCategory(name.slice(0, i))) {
      name = name.slice(i).replace(/^[是由]/, '');
      break;
    }
  return /^(?:我|自己|先|他|她)$/.test(name) ? null : { name, word: name + m[0].slice(m[1].length), whole: /幫我付|代墊/.test(m[0]) };
}
/** 分帳的說法 → { n 幾個人, names, by 誰先付的, words 已經讀掉的字 } */
function splitIn(s) {
  const each = EACH.exec(s),
    withWho = WITH.exec(s),
    together = withWho ? null : TOGETHER.exec(s),
    even = EVEN.exec(s),
    payer = payerIn(s),
    names = (withWho?.[1] || together?.[2] || '')
      .split(/和|跟|與|[、,，]/)
      .map((x) => x.trim())
      .filter(Boolean);
  const n = each ? +(NUM[each[1] || each[2]] || each[1] || each[2]) : names.length ? names.length + 1 : even ? 2 : payer ? (payer.whole ? 1 : 2) : 0;
  if (n > 30 || n < (payer ? 1 : 2)) return null;
  const words = [each?.[0], withWho?.[0], together?.[1], even?.[0], payer?.word, MINE.exec(s)?.[0]].filter(Boolean);
  return { n, names: payer && !names.length ? [payer.name] : names, by: payer?.name || null, words };
}
/** 平均分：除不盡的零頭算自己的，別人的份是整數比較好收 */
export function evenly(total, n, currency = 'TWD') {
  const whole = /TWD|JPY|KRW|VND|IDR/.test(currency),
    each = whole ? Math.floor(total / n) : Math.floor((total / n) * 100) / 100;
  return { each, mine: round(total - each * (n - 1)) };
}
function share(it, { n, names, by }) {
  const total = it.split?.total ?? it.amount;
  if (n === 1) return { amount: total, split: { total, by: { name: by }, parts: [] } }; // 整筆都是別人幫我付的
  const { each, mine } = evenly(total, n, it.currency),
    who = Array.from({ length: n - 1 }, (_, i) => names[i] || `朋友${n > 2 ? i + 1 : ''}`);
  return by
    ? { amount: each || mine, split: { total, by: { name: by }, parts: who.filter((x) => x !== by).map((name) => ({ name, amount: each })) } }
    : { amount: mine, split: { total, by: null, parts: who.map((name) => ({ name, amount: each })) } };
}

// ---------- 名稱：把日期、價錢、連接詞拿掉之後剩下的 ----------
// 每個字後面不接什麼，都是踩過的：我家牛排、記憶卡、請客、再生紙、和牛、加油站
const LEAD =
    /^(?:[\s,，、；;:：。.\-–—]|(?:還有|以及|然後|另外|加上|幫我|記帳|記一筆|記下|花了|付了|支出|收入|的|我(?!家|們|的)|請(?!客|\S{0,6}[吃喝看])|記(?!憶|者|號|事)|[再又](?=\s|買|去|吃|喝|搭|坐|加))(?=[\s\S]{2})|花(?=\s))+/,
  JOIN = /^(?:[和跟與](?!牛|風|服|室)|加(?!油|班|值|購|入))(?=[\s\S]{2})/,
  TAIL = /(?:[\s,，、；;:：。.\-–—!！~]|花了|共|總共|一共|付了|的錢|都?是|都|要)+$/,
  TAG = /#(?!\d+(?:\s|$))([^\s#、，,。；;]{1,20})/g;
function clean(s, words = [], joined = false) {
  let t = s.replaceAll(HOLE, ' ');
  for (const w of words) t = t.replace(w, ' ');
  t = t
    .replace(/[(（]\s*[)）]/g, ' ')
    .replace(/\s都是?(?=\s|$)|\s的(?=\s|$)/g, ' ')
    .replace(/\s+([)）（])|([(（])\s+/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
  if (joined) t = t.replace(JOIN, '');
  for (let last = ''; last !== t; ) {
    last = t;
    t = t.replace(LEAD, '').replace(TAIL, '');
  }
  return t.slice(0, 80);
}
/** 「買早餐」「在全聯買了早餐」記成「早餐」、「喝了一杯咖啡」記成「咖啡」、「看了醫生」記成「看醫生」；猜分類要用還沒縮短的 */
const shorten = (t) =>
  t
    .replace(/^(?:我)?(?:剛剛?|剛才|已經|順便)+(?=\S{2})/, '')
    .replace(/^(?:在|去|到)\S{1,8}?(?=買了?\S)/, '')
    .replace(/^買(?!單|賣|菜|了)(?=\S{2})|^[買喝吃繳付點叫]了(?=\S{2})/, '')
    .replace(/^([^\s為除算罷])了(?=\S)/, '$1')
    .replace(/^一(?!個人)[杯個份包瓶碗盤顆張件條支雙盒袋罐台臺本](?=\S{2})/, '')
    .replace(/(\S)[吃喝買用刷]了$|(餐|飯|宵夜|下午茶)[吃喝]$/, '$1$2');

// 斷句：頓號、句號、換行、不在數字裡的逗號；沒有標點時，每遇到一個價錢就是一筆。回傳 [起, 迄, 價錢, 是不是接著前一筆說的]
function pieces(src) {
  const s = fold(src),
    out = [];
  let from = 0;
  const cut = (to) => {
    if (s.slice(from, to).trim()) out.push([from, to]);
  };
  const people = [...s.matchAll(new RegExp(WITH.source, 'gi'))].map((m) => [m.index, m.index + m[0].length]); // 「跟小安、阿哲平分」裡的頓號是人名，不斷句
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (people.some(([x, y]) => i > x && i < y)) continue;
    const comma = c === ',' && /\d/.test(s[i - 1] || '') && /^\d{3}(?!\d)/.test(s.slice(i + 1));
    if (/[、；;。\n，,]/.test(c) && !comma) {
      cut(i);
      from = i + 1;
    }
  }
  cut(s.length);
  for (let i = 0; i < out.length - 1; i++) if (/^\s*[跟和與][^\d]*$/.test(s.slice(...out[i]))) out.splice(i, 2, [out[i][0], out[i + 1][1]]); // 「跟小安、阿哲吃火鍋 900」是一件事
  return out.flatMap(([a, b]) => {
    const part = s.slice(a, b),
      list = prices(part);
    if (list.length < 2) return [[a, b, list[0] || null, false]];
    const first = !part.slice(0, list[0].from).replace(/[\s:：]/g, '') && !!part.slice(list.at(-1).to).trim(); // 「120 午餐 25 捷運」價錢寫在前面
    return list.map((p, i) => {
      const x = first ? (i ? p.from : 0) : i ? list[i - 1].to : 0,
        y = first ? (list[i + 1]?.from ?? part.length) : i === list.length - 1 ? part.length : p.to;
      return [a + x, a + y, { ...p, from: p.from - x, to: p.to - x }, i > 0];
    });
  });
}

// ---------- 是哪一種：借還、轉帳、收支 ----------
const IN_WORDS =
    /薪水|薪資|月薪|發薪|入帳|進帳|收入|獎金|年終|退款|退費|退稅|股利|股息|配息|(?:^|[^繳付])利息|稿費|賺了?|收到|領到|拿到|收紅包|領紅包|賣掉|賣出|賣了|中獎|獎學金|零用錢|壓歲錢|外快|給了?我(?:$|\s|錢)/,
  OUT_WORDS = /包紅包|給紅包|發紅包|送|繳|付了|帳單/;
const OWES = [
  [`^${WHO}\\s*(?:還我|還給我|還錢)`, 'in', (w) => `${w}還我`],
  [`^${WHO}\\s*還?欠我錢?\\s*$`, 'out', (w) => `${w}欠我`],
  [`^我?還?欠\\s*${WHO}\\s*錢?\\s*$`, 'in', (w) => `欠${w}`],
  [`(?:^|我)(?:還給|還)\\s*(?!款|書|車|我)${WHO}\\s*錢?\\s*$`, 'out', (w) => `還${w}`],
  [`(?:^|我)(?:借給|借)\\s*(?!款|書|車|我)${WHO}\\s*錢?\\s*$`, 'out', (w) => `借給${w}`],
  [`[跟向]\\s*${WHO}\\s*借`, 'in', (w) => `跟${w}借`]
].map(([re, dir, title]) => ({ re: new RegExp(re), dir, title }));
/** 借還：dir 'in' 錢到我這邊、'out' 錢到對方那邊。「阿哲欠我」等於我先借給他 */
function settleOf(s) {
  for (const o of OWES) {
    const m = o.re.exec(s);
    if (m) return { person: m[1], dir: o.dir, title: o.title(m[1]) };
  }
  return null;
}
function transferOf(s, accounts) {
  const hit = accountIn(s, accounts),
    of = (type) => accounts.find((a) => a.type === type)?.id || type;
  if (/提款|領錢|領現金|提領/.test(s)) return { account: hit && hit.type === 'bank' ? hit.id : of('bank'), toAccount: of('cash') };
  if (/加值|儲值/.test(s) && hit && /transit|epay/.test(hit.type)) {
    const rest = s.replace(hit.word, ''),
      from = accountIn(rest, accounts);
    return { account: from?.id || of('cash'), toAccount: hit.id };
  }
  if (/存款|存錢|存進|存入|存到/.test(s)) return { account: of('cash'), toAccount: hit && hit.type !== 'cash' ? hit.id : of('bank') };
  if (/卡費|信用卡帳單|繳卡/.test(s)) {
    const card = accounts.find((a) => a.type === 'card' && s.includes(a.title));
    return { account: of('bank'), toAccount: card?.id || of('card') };
  }
  const m = /^(.*?)(?:轉帳?到|轉帳?給|轉入|轉進|轉去|→|->)(.*)$/.exec(s);
  if (m) {
    const a = accountIn(m[1], accounts),
      b = accountIn(m[2], accounts);
    if (b && a?.id !== b.id) return { account: a?.id || of('bank'), toAccount: b.id };
  }
  return null;
}
const plainText = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  withoutPay = (s, word) => clean(s.replace(new RegExp(`(?:用|刷|以)?\\s*${plainText(word)}\\s*(?:付款|付的|付|刷)?`, 'i'), ' '));
/** 一般的收支：用哪個帳戶、收入還是支出、哪一類 */
function spend(say, sign, ctx) {
  const pay = accountIn(say, ctx.accounts),
    long = (pay && withoutPay(say, pay.word)) || say,
    title = shorten(long),
    learnt = (type) => ctx.learn?.(title, type) || null;
  const income = sign === '+' || (IN_WORDS.test(say) && !OUT_WORDS.test(say)) || (guessCategory(long, 'in', ctx.cats) && learnt('in') && !learnt('out')),
    type = income ? 'in' : 'out',
    shop = shopIn(say),
    cat = learnt(type) || guessCategory(long, type, ctx.cats) || (title !== long && guessCategory(title, type, ctx.cats)) || (shop && guessCategory(shop, type, ctx.cats));
  return { type, title, shop, account: pay?.id || null, category: cat || (income ? '其他收入' : '其他'), sure: !!cat };
}

const holed = (s, h) => s.slice(0, h.from) + HOLE.repeat(h.to - h.from) + s.slice(h.to);
/** 價錢與日期拿掉之後的字。「花 250 看電影」的花是花錢，「鮮花 250」不是 */
function rest(s, price, when) {
  let t = s;
  for (const h of [when, price].filter(Boolean).sort((x, y) => y.from - x.from)) {
    const before = t.slice(0, h.from);
    t = (h === price ? before.replace(/([^\s買送種鮮插])花\s*$/, '$1') : before) + ' ' + t.slice(h.to);
  }
  return t;
}
function readPiece(s, price, when, joined, ctx) {
  const tags = [...s.matchAll(TAG)].map((m) => m[1]),
    body = tags.length ? s.replace(TAG, (m) => HOLE.repeat(m.length)) : s,
    split = splitIn(body),
    say = clean(rest(body, price, when), split?.words, joined),
    it = {
      title: say,
      amount: price.value,
      currency: price.currency || ctx.base,
      type: 'out',
      category: null,
      shop: '',
      account: null,
      toAccount: null,
      split: null,
      sure: true,
      mark: price.mark,
      ...(tags.length && { tags })
    };
  const settle = settleOf(say),
    move = !settle && transferOf(say, ctx.accounts);
  Object.assign(it, settle ? { type: 'settle', ...settle } : move ? { type: 'transfer', ...move } : spend(say, price.sign, ctx));
  if (split && it.type === 'out') Object.assign(it, share(it, split));
  return it;
}

export function sayExpense(text, ctx = {}) {
  const src = fold(text),
    items = [],
    c = { ...ctx, accounts: ctx.accounts || [], base: ctx.base || 'TWD' };
  let day = null; // 說過一次日期，後面沒說的都跟著它
  for (const [a, b, price, joined] of pieces(text)) {
    const s = src.slice(a, b),
      when = whenIn(price ? holed(s, price) : s, ctx);
    if (!price) {
      // 沒有價錢的一段是在補充前面：「跟小安平分」「都是昨天」「刷卡」
      const last = items.at(-1),
        split = splitIn(s),
        pay = accountIn(s, c.accounts);
      if (split && last) Object.assign(last, share(last, split));
      if (pay && last && !last.account) last.account = pay.id;
    }
    // 「午餐 120 晚餐 200 昨天」「…，都是昨天」：日期放在最後，前面沒說的都算
    const after = when && !day && (/都(?:是)?\s*$/.test(s.slice(0, when.from)) || (b === src.length && when.from >= (price?.to ?? 0) && !s.slice(when.to).trim()));
    if (after) items.forEach((x) => (x.date = when.date));
    if (when) day = when.date;
    if (price) items.push({ ...readPiece(s, price, when, joined, c), date: day || todayOf(ctx.now), at: [a, b] });
  }
  for (const it of items) it.title ||= it.shop || (it.type === 'transfer' ? '轉帳' : it.category) || '';
  return { items, score: sureness(src, items) };
}

// 有多像在記帳（給「這句話要做什麼」的判斷用）：講到花錢、有寫元、分類認得出來的才有把握
function sureness(s, items) {
  if (!items.length || /[?？]|多少|幾塊|嗎$/.test(s)) return 0;
  if (/提醒|明天|後天|下週|下周|開會|鬧鐘|公里|公斤/.test(s) && !/記帳|記一筆|花了/.test(s)) return 0;
  if (/記帳|記一筆|花了|花費|支出|入帳/.test(s)) return 0.95;
  const known = items.filter((i) => i.sure || i.type !== 'out').length / items.length,
    mark = items.some((i) => i.mark),
    named = items.every((i) => i.title),
    tidyUp = s.length < 24 * items.length;
  if (!named || !tidyUp) return mark && known ? 0.6 : 0.3;
  if (items.some((i) => i.amount < 5 && !i.mark) || (!mark && /^\s*公車\s*\d{3}\s*$/.test(s))) return 0.3; // 「公車 307」是路線，不是 307 元
  return known === 1 ? (mark || items.length > 1 ? 0.95 : 0.93) : known > 0 ? 0.8 : mark ? 0.7 : 0.45;
}
