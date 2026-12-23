// 一句話拆成好幾筆：「午餐 120、捷運 25、昨天全聯 860」。純函式：現在幾點、帳戶、以前的習慣都從 ctx 來。
//   sayExpense(text, ctx) → { items:[{ title, amount, currency, type, category, date, shop, account, toAccount, split, person, dir, sure, at:[起,迄] }], score }
//   ctx = { now, tz, accounts:[{ id, title, type }], learn:(文字, 收支) => 分類｜null, cats, base }
//   account／toAccount 是帳戶的 id，或還沒有帳戶時的種類代號（cash card bank epay transit）
import { chineseNumber, parseWhen } from '../../nl/index.mjs';
import { addDays, addMonths, dateOf, today as todayOf } from '../../core/time.mjs';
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
  codeOf = (w) => CUR.find(([, re]) => new RegExp(`^(?:${re})$`, 'i').test(w))?.[0] || null;
const N = '\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?',
  ZH = '[一二兩两三四五六七八九十百千萬万零〇]{2,}';
// 數字後面接這些字是在講數量、時間、型號，不是價錢
const UNIT =
  /^(\s*)(?:(個|杯(?!子)|份|瓶|盒|包(?!包)|顆|片|條|支|枝|本(?!子)|張|件|雙|台|臺|組|袋|罐(?!罐)|串|碗|盤|隻|人|位|日|號|樓|點(?!心)|次|期|種|頁|字|集)|小時|分鐘|秒|天|月|年|週|周|星期|公里|公斤|公克|公升|公分|公尺|kg|km|ml|cc|cm|gb|mb|吋|坪|折|%|％|歲)/i;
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

const AMOUNT = new RegExp(`([+-])?\\s*(${ANY})?\\s*((?:${N})(?:\\s*[+\\-*x×÷/]\\s*(?:${N}))*)\\s*(萬|万|千|百|k(?![a-z]))?\\s*(${ANY})?`, 'gi'),
  ZH_AMOUNT = new RegExp(`(${ANY})?\\s*(${ZH})\\s*(${ANY})?`, 'gi');
/** 一段文字裡的價錢：{ from, to, value, currency, mark（有寫幣別）, sign } */
export function prices(src) {
  const s = hide(fold(src), NAMES),
    out = [];
  for (const m of s.matchAll(AMOUNT)) {
    const [all, sign, pre, n, k, post] = m,
      end = m.index + all.trimEnd().length,
      plain = work(n.replace(/,/g, ''));
    if (plain === null || plain <= 0) continue;
    if (!pre && !post && (counts(plain, s.slice(end)) || /^\d{8,}$/.test(n) || /[a-z]$/i.test(s.slice(0, m.index + all.length - all.trimStart().length)))) continue;
    if (/(?:[+\-*×÷/]|[\d\s]x)$/i.test(s.slice(0, m.index).trimEnd()) && !sign) continue;
    out.push({
      from: m.index + (all.length - all.trimStart().length),
      to: end,
      value: round(plain * ({ 萬: 1e4, 万: 1e4, 千: 1e3, 百: 100, k: 1e3, K: 1e3 }[k] || 1)),
      currency: codeOf(pre || '') || codeOf(post || ''),
      mark: !!(pre || post || k),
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
        currency: codeOf(m[1] || '') || codeOf(m[3] || ''),
        mark: !!(m[1] || m[3]),
        sign: ''
      });
  }
  return out.sort((a, b) => a.from - b.from);
}

const FUTURE = /明天|明日|後天|大後天|下週|下周|下禮拜|下星期|下個?月|明年/;
/** 日期（含位置）。帳多半是過去的事：「12/20」今年還沒到就是去年的，「星期一」是剛過去的那個 */
export function whenIn(src, { now, tz } = {}) {
  const s = fold(src).replace(NAMES, (m) => (DAY.test(m) && !/^7-11$/.test(m) ? m : HOLE.repeat(m.length))),
    t = todayOf(tz, now),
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
  if (d > t && !FUTURE.test(said)) {
    if (/週|周|星期|禮拜/.test(said)) while (d > t) d = addDays(d, -7);
    else if (/月|\d\s*[/-]\s*\d/.test(said)) {
      if (!/\d{4}/.test(said)) while (d > t) d = addMonths(d, -12);
    } else while (d > t) d = addMonths(d, -1);
  }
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
const IN_WORDS =
    /薪水|薪資|月薪|發薪|入帳|進帳|收入|獎金|年終|退款|退費|退稅|股利|股息|配息|(?:^|[^繳付])利息|稿費|賺了?|收到|領到|賣掉|賣出|賣了|中獎|獎學金|零用錢|壓歲錢|外快/,
  OUT_WORDS = /包紅包|給紅包|發紅包|送|繳|付了/;
const NUM = { 兩: 2, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 },
  WHO = '([^\\s、，,。；;0-9元塊]{1,8}?)';
const EACH = /(\d{1,2}|[兩两二三四五六七八九十])\s*個?人\s*(?:平分|均分|分攤|分|一起)|(?:分給?|除以)\s*(\d{1,2}|[兩两二三四五六七八九十])\s*個?人/,
  ONE = '[^\\s、，,。；;0-9元塊]{1,8}?',
  WITH = new RegExp(`(?:跟|和|與)\\s*(${ONE}(?:\\s*[、,，]\\s*${ONE})*)\\s*(?:一起)?(?:平分|均分|分攤|各半|各付一半|一人一半|分)`),
  HALF = /一人一半|各付一半|對半分/,
  PAID = new RegExp(`${WHO}(?:先付|先墊|代墊|幫我付|付的)`);
/** 分帳的說法 → { n, names, by } */
function splitIn(s) {
  const each = EACH.exec(s),
    withWho = WITH.exec(s),
    paid = PAID.exec(s),
    by = paid && !/^(?:我|自己|先)$/.test(paid[1]) ? paid[1].replace(/^(?:是|由|，|,)/, '') : null,
    names = withWho
      ? withWho[1]
          .split(/和|跟|與|[、,，]/)
          .map((x) => x.trim())
          .filter(Boolean)
      : [];
  const n = each ? +(NUM[each[1] || each[2]] || each[1] || each[2]) : names.length ? names.length + 1 : HALF.test(s) || by ? 2 : 0;
  if (n < 2 || n > 30) return null;
  const words = [each?.[0], withWho?.[0], by && paid[0], HALF.exec(s)?.[0]].filter(Boolean);
  return { n, names: by && !names.length ? [by] : names, by, words };
}
const LEAD = /^(?:[\s,，、；;:：。.\-–—]|(?:和|跟|還有|以及|然後|另外|再|又|加上|幫我|請|記帳|記一筆|記下|記|花了|買了|付了|支出|收入|我)(?=[\s\S]{2}))+/,
  TAIL = /(?:[\s,，、；;:：。.\-–—!！~]|花了|共|總共|一共|付了|的錢|都?是|都|要)+$/;
function clean(s, words) {
  let t = s.replaceAll(HOLE, ' ');
  for (const w of words) if (w) t = t.replace(w, ' ');
  t = t
    .replace(/[()（）]\s*[)）]/g, ' ')
    .replace(/\s都是?(?=\s|$)|\s的(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  for (let last = ''; last !== t; ) {
    last = t;
    t = t.replace(LEAD, '').replace(TAIL, '');
  }
  return t.slice(0, 80);
}

// 斷句：頓號、句號、換行、不在數字裡的逗號；沒有標點時，每遇到一個價錢就是一筆
function pieces(src) {
  const s = fold(src),
    out = [];
  let from = 0;
  const cut = (to) => {
    if (s.slice(from, to).trim()) out.push([from, to]);
  };
  const people = [...s.matchAll(new RegExp(WITH.source, 'g'))].map((m) => [m.index, m.index + m[0].length]); // 「跟小安、阿哲平分」裡的頓號是人名，不斷句
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (people.some(([x, y]) => i > x && i < y)) continue;
    const comma = (c === ',' || c === '，') && /\d/.test(s[i - 1] || '') && /^\d{3}(?!\d)/.test(s.slice(i + 1)) && c === ',';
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
    if (list.length < 2) return [[a, b, list[0] || null]];
    const first = !part.slice(0, list[0].from).replace(/[\s:：]/g, '') && !!part.slice(list.at(-1).to).trim(); // 「120 午餐 25 捷運」價錢寫在前面
    return list.map((p, i) => {
      const x = first ? (i ? p.from : 0) : i ? list[i - 1].to : 0,
        y = first ? (list[i + 1]?.from ?? part.length) : i === list.length - 1 ? part.length : p.to;
      return [a + x, a + y, { ...p, from: p.from - x, to: p.to - x }];
    });
  });
}
const settleOf = (s) => {
  let m;
  if ((m = new RegExp(`^${WHO}\\s*(?:還我|還給我|還錢)`).exec(s))) return { person: m[1], dir: 'in', title: `${m[1]}還我` };
  if ((m = new RegExp(`(?:^|我)(還給|還|借給|借)\\s*(?!款|書|車|我)${WHO}\\s*(?:錢)?\\s*$`).exec(s)))
    return { person: m[2], dir: 'out', title: `${m[1][0] === '借' ? '借給' : '還'}${m[2]}` };
  if ((m = new RegExp(`(?:跟|向)\\s*${WHO}\\s*借`).exec(s))) return { person: m[1], dir: 'in', title: `跟${m[1]}借` };
  return null;
};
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

export function sayExpense(text, ctx = {}) {
  const accounts = ctx.accounts || [],
    base = ctx.base || 'TWD',
    src = fold(text),
    today = todayOf(ctx.tz, ctx.now),
    items = [];
  let day = null;
  for (const [a, b, price] of pieces(text)) {
    const s = src.slice(a, b),
      when = whenIn(price ? s.slice(0, price.from) + HOLE.repeat(price.to - price.from) + s.slice(price.to) : s, ctx);
    if (when) day = when.date;
    if (when && /都(?:是)?\s*$/.test(s.slice(0, when.from)))
      items.forEach((x) => {
        x.date = when.date;
      });
    const split = splitIn(s),
      last = items.at(-1);
    if (!price) {
      // 沒有價錢的一段：是在補充前面那一筆
      if (split && last) Object.assign(last, share(last, split));
      const pay = last && accountIn(s, accounts);
      if (pay && !last.account) last.account = pay.id;
      continue;
    }
    const holes = [when, price].filter(Boolean).sort((x, y) => y.from - x.from);
    let left = s;
    for (const h of holes) left = (h === price ? left.slice(0, h.from).replace(/([^買送種鮮插])花\s*$/, '$1') : left.slice(0, h.from)) + ' ' + left.slice(h.to);
    const say = clean(left, split?.words || []),
      currency = price.currency || base,
      it = {
        title: say,
        amount: price.value,
        currency,
        type: 'out',
        category: null,
        date: day || today,
        shop: shopIn(say),
        account: null,
        toAccount: null,
        split: null,
        sure: true,
        mark: price.mark,
        at: [a, b]
      };
    const settle = settleOf(say),
      move = !settle && transferOf(say, accounts),
      pay = accountIn(say, accounts);
    if (settle) Object.assign(it, { type: 'settle', ...settle });
    else if (move) Object.assign(it, { type: 'transfer', ...move });
    else {
      if (pay) {
        it.account = pay.id;
        const rest = clean(say.replace(new RegExp(`(?:用|刷|以)?\\s*${pay.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*(?:付款|付的|付|刷)?`, 'i'), ' '), []);
        if (rest) it.title = rest;
      }
      const inCat = guessCategory(it.title, 'in', ctx.cats);
      if (price.sign === '+' || (IN_WORDS.test(say) && !OUT_WORDS.test(say))) it.type = 'in';
      else if (inCat && ctx.learn?.(it.title, 'in') && !ctx.learn?.(it.title, 'out')) it.type = 'in';
      const cat = ctx.learn?.(it.title, it.type) || guessCategory(it.title, it.type, ctx.cats) || (it.shop && guessCategory(it.shop, it.type, ctx.cats));
      it.category = cat || (it.type === 'in' ? '其他收入' : '其他');
      it.sure = !!cat;
    }
    if (split && it.type === 'out') Object.assign(it, share(it, split));
    items.push(it);
  }
  for (const it of items) if (!it.title) it.title = it.shop || (it.type === 'transfer' ? '轉帳' : it.category) || '';
  return { items, score: sureness(src, items) };
}
/** 平均分：除不盡的零頭算自己的，別人的份是整數比較好收 */
export function evenly(total, n, currency = 'TWD') {
  const whole = /TWD|JPY|KRW|VND|IDR/.test(currency),
    each = whole ? Math.floor(total / n) : Math.floor((total / n) * 100) / 100;
  return { each, mine: round(total - each * (n - 1)) };
}
function share(it, { n, names, by }) {
  const total = it.split?.total ?? it.amount,
    { each, mine } = evenly(total, n, it.currency),
    who = Array.from({ length: n - 1 }, (_, i) => names[i] || `朋友${n > 2 ? i + 1 : ''}`);
  return by
    ? { amount: each || mine, split: { total, by: { name: by }, parts: who.filter((x) => x !== by).map((name) => ({ name, amount: each })) } }
    : { amount: mine, split: { total, by: null, parts: who.map((name) => ({ name, amount: each })) } };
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
  if (items.some((i) => i.amount < 5 && !i.mark)) return 0.3;
  return known === 1 ? (mark || items.length > 1 ? 0.95 : 0.93) : known > 0 ? 0.8 : mark ? 0.7 : 0.45;
}
