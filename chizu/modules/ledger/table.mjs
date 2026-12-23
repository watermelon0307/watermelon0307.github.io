// 匯入別人的記帳檔：找出標題列、猜每一欄是什麼、一列一列讀成草稿。純函式。
// 認得 Moze、AndroMoney、天天記帳這類 App 與銀行明細常見的欄名；猜錯的由使用者改，改過的對應會記住（key 是整列欄名）。
import { isDate, today } from '../../core/time.mjs';
import { guessCategory } from './cats.mjs';
import { CODES, round } from './money.mjs';

export const FIELDS = [
  { id: 'date', name: '日期', need: true, re: /^(?:日期|交易日期?|消費日期?|記帳日期?|帳務日期|入帳日期?|時間|date|transaction date|day)$/i },
  { id: 'time', name: '時間', re: /^(?:時間|交易時間|time)$/i },
  { id: 'amount', name: '金額', re: /^(?:金額|交易金額|消費金額|台幣金額|新臺幣金額|新台幣金額|amount|價格|price)(?:\(.*\))?$/i },
  { id: 'out', name: '支出金額', re: /^(?:支出金額|支出|提出|提出金額?|提款|提款金額?|轉出金額|支出額|扣款金額?|withdrawals?|debit(?: amount)?)$/i },
  { id: 'in', name: '收入金額', re: /^(?:收入金額|收入|存入|存入金額?|存款|存款金額?|轉入金額|收入額|入帳金額|deposits?|credit(?: amount)?)$/i },
  { id: 'type', name: '收支類型', re: /^(?:記錄類型|紀錄類型|類型|收支|收支類型|交易類型|收\/支|type)$/i },
  { id: 'category', name: '分類', re: /^(?:分類|類別|主類別|主分類|一級分類|大類|category)$/i },
  { id: 'sub', name: '子分類', re: /^(?:子分類|子類別|二級分類|小類|sub-?category)$/i },
  { id: 'title', name: '名稱', re: /^(?:名稱|項目|品名|摘要|交易摘要|交易說明|消費明細|說明|內容|title|name|description|item)$/i },
  { id: 'shop', name: '店家', re: /^(?:商家|店家|商店|商戶|消費地點|特店名稱|對象|merchant|payee|store)$/i },
  { id: 'note', name: '備註', re: /^(?:備註|備注|描述|註記|附註|附言|note|memo|remark)$/i },
  { id: 'account', name: '帳戶', re: /^(?:帳戶|付款\(轉出\)|付款方式|轉出帳戶|賬戶|帳號|account|payment)$/i },
  { id: 'toAccount', name: '轉入帳戶', re: /^(?:收款\(轉入\)|轉入帳戶|轉入|對方帳戶|to account)$/i },
  { id: 'currency', name: '幣別', re: /^(?:幣別|幣種|幣值|貨幣|currency)$/i },
  { id: 'fee', name: '手續費', re: /^(?:手續費|fee)$/i },
  { id: 'project', name: '專案', re: /^(?:專案|project)$/i },
  { id: 'tags', name: '標籤', re: /^(?:標籤|tags?)$/i },
  { id: 'uid', name: '編號', re: /^(?:編號|uid|id|序號)$/i }
];
const cell = (v) =>
    String(v ?? '')
      .replace(/^\ufeff/, '')
      .trim(),
  tidy = (v) => cell(v).replace(/（/g, '(').replace(/）/g, ')').replace(/\s+/g, ' ');

/** 標題列在哪、每一欄是什麼。→ { head, names, map:{ 欄位:第幾欄 }, key, from }；整份都認不出來時 head 是 0 */
export function guessMap(rows) {
  let head = 0,
    best = 0;
  rows.slice(0, 25).forEach((r, i) => {
    const k = new Set(r.map(tidy).flatMap((c) => FIELDS.filter((f) => f.re.test(c)).map((f) => f.id))).size;
    if (k > best) {
      best = k;
      head = i;
    }
  });
  const names = (rows[head] || []).map(tidy),
    map = {};
  for (const f of FIELDS) {
    const i = names.findIndex((c, k) => f.re.test(c) && !Object.values(map).includes(k));
    if (i >= 0) map[f.id] = i;
  }
  if (map.time !== undefined && map.date === undefined) {
    map.date = map.time;
    delete map.time;
  }
  const body = rows.slice(head + 1, head + 40);
  if (map.date === undefined) {
    const i = names.findIndex((_, k) => {
      const l = body.map((r) => cell(r[k])).filter(Boolean);
      return l.length && l.filter((v) => readDate(v)).length > l.length * 0.8;
    });
    if (i >= 0) map.date = i;
  }
  if (map.amount === undefined && map.out === undefined && map.in === undefined) {
    const i = names.findIndex((_, k) => {
      const l = body.map((r) => cell(r[k])).filter(Boolean);
      return k !== map.date && !/餘額|結存|匯率|balance/i.test(names[k]) && l.length && l.filter((v) => readAmount(v) !== null).length > l.length * 0.8 && !l.every((v) => /^\d{8,}$/.test(v));
    });
    if (i >= 0) map.amount = i;
  }
  const has = (...l) => l.every((x) => names.includes(x)),
    from = has('記錄類型', '主類別') ? 'Moze' : has('付款(轉出)', '收款(轉入)') ? 'AndroMoney' : has('日期', '類型', '名稱', '編號') ? '芝芝' : '';
  return { head, names, map, key: names.join('|').slice(0, 300), from };
}

/** '2026/12/1'、'20261201'、'115/12/01'（民國）、'12/01/2026'、'2026-12-01 13:05' → 'YYYY-MM-DD'，讀不出來回 null。只有 '12/18' 的當成最近過去的那一天 */
export function readDate(v, now = today()) {
  const s = cell(v)
    .replace(/[年月.]/g, '-')
    .replace(/日/g, ' ')
    .replace(/\//g, '-');
  let m,
    d = null;
  const p = (n) => String(n).padStart(2, '0');
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/.exec(s)) || (m = /^(\d{4})(\d{2})(\d{2})(?!\d)/.exec(s))) d = [m[1], m[2], m[3]];
  else if ((m = /^(\d{2,3})-(\d{1,2})-(\d{1,2})(?!\d)/.exec(s)) || (m = /^(1\d{2})(\d{2})(\d{2})(?!\d)/.exec(s))) d = [+m[1] + 1911, m[2], m[3]];
  else if ((m = /^(\d{1,2})-(\d{1,2})-(\d{4})(?!\d)/.exec(s))) d = +m[1] > 12 ? [m[3], m[2], m[1]] : [m[3], m[1], m[2]];
  else if ((m = /^(\d{1,2})[/月](\d{1,2})日?$/.exec(cell(v)))) d = [now.slice(0, 4) - (`${p(m[1])}-${p(m[2])}` > now.slice(5) ? 1 : 0), m[1], m[2]];
  const out = d && `${d[0]}-${p(d[1])}-${p(d[2])}`;
  return out && isDate(out) ? out : null;
}
const readTime = (v) => {
  const s = cell(v),
    m = /(\d{1,2}):(\d{2})/.exec(s) || /^(\d{2})(\d{2})$/.exec(s);
  return m && +m[1] < 24 && +m[2] < 60 ? `${m[1].padStart(2, '0')}:${m[2]}` : '';
};
/** '1,200'、'-NT$50'、'(300)'、'1200 元' → 數字；空白或不是數字回 null */
export function readAmount(v) {
  const s = cell(v);
  if (!/\d/.test(s)) return null;
  const t = s.replace(/NT\$|TWD|US\$|\$|,|元|\s/gi, ''),
    m = /^([+-]?)\(?([+-]?)(\d+(?:\.\d+)?)\)?$/.exec(t);
  return m ? round((m[1] === '-' || m[2] === '-' || /^\(.*\)$/.test(t) ? -1 : 1) * +m[3]) : null;
}

// 別的 App 的分類名稱 → 這裡的。對不到的照原本的名字留著，不硬塞
const TWIN = [
  [/^(?:飲食|食|三餐|食品酒水|食品|吃喝|餐費)$/, '餐飲'],
  [/^(?:行|行車交通|交通運輸|汽車|機車|車)$/, '交通'],
  [/^(?:日常用品|生活用品|生活|日常|家庭)$/, '日用'],
  [/^(?:衣|衣服飾品|衣物|服裝)$/, '服飾'],
  [/^(?:住|居家生活|居家物業|家居|住房|房屋)$/, '居家'],
  [/^(?:育|學習進修|教育|書籍)$/, '學習'],
  [/^(?:樂|休閒娛樂|休閒|遊樂)$/, '娛樂'],
  [/^(?:醫療保健|醫藥|健康|保健)$/, '醫療'],
  [/^(?:通訊|通訊費|交流通訊|帳單|水電|水電費)$/, '水電網路'],
  [/^(?:人情往來|人情|社交|送禮)$/, '禮物'],
  [/^(?:金融保險|稅金|保險|稅務|金融)$/, '保險稅費'],
  [/^(?:其他雜項|雜項|其他支出|一般|未分類|none)$/i, '其他'],
  [/^(?:職業收入|薪資|工資)$/, '薪水'],
  [/^(?:利息|股票|理財)$/, '投資'],
  [/^(?:旅遊)$/, '旅行'],
  [/^(?:美容美髮|美髮)$/, '美容']
];
// 主分類只寫「收入」「其他」等於沒說，看子分類
const catOf = (main, sub, title, type) => {
  const vague = /^(?:收入|支出|其他|其它|一般|income|expense)$/i.test(cell(main)),
    m = vague && cell(sub) ? cell(sub) : cell(main);
  return (
    TWIN.find(([re]) => re.test(m))?.[1] ||
    (m && (guessCategory(m, type) && m.length <= 4 ? guessCategory(m, type) : m)) ||
    guessCategory([sub, title].join(' '), type) ||
    (type === 'in' ? '其他收入' : '其他')
  );
};
const typeOf = (w) =>
  /^轉出|^轉帳支出|transfer out/i.test(w)
    ? 'to'
    : /^轉入|^轉帳收入|transfer in/i.test(w)
      ? 'from'
      : /轉帳|transfer/i.test(w)
        ? 'transfer'
        : /收入|存入|income|退款|獎勵|利息|credit/i.test(w)
          ? 'in'
          : /支出|消費|提出|expense|手續費|debit|付款/i.test(w)
            ? 'out'
            : null;

// 信用卡帳單的正數是花掉的、負數是退款，和存摺剛好相反
const CARD = /^(?:消費(?:日期?|明細|金額)|卡號|卡片|刷卡)/;
/** 一列一列讀。opt.plus：金額欄的正數代表什麼（'out' 支出、'in' 收入；不給就看有沒有負數自己判斷） → { items, skipped:[{ line, why }] } */
export function readRows(rows, { head, map }, opt = {}) {
  const at = (r, f) => (map[f] === undefined || map[f] === null ? '' : cell(r[map[f]])),
    body = rows.slice(head + 1),
    items = [],
    skipped = [],
    nums = body.map((r) => readAmount(at(r, 'amount'))).filter((v) => v),
    signed = nums.some((v) => v < 0) && nums.some((v) => v > 0),
    card = (rows[head] || []).some((c) => CARD.test(tidy(c))),
    plus = opt.plus || (nums.every((v) => v < 0) || (signed && !card) ? 'in' : 'out');
  body.forEach((r, i) => {
    const line = head + i + 2;
    if (!r.some((c) => cell(c))) return;
    const date = readDate(at(r, 'date'), opt.now);
    if (!date) return skipped.push({ line, why: '讀不出日期' });
    let raw = readAmount(at(r, 'amount')),
      type = typeOf(at(r, 'type'));
    const o = readAmount(at(r, 'out')),
      n = readAmount(at(r, 'in'));
    if (!raw && (o || n)) {
      raw = Math.abs(o || n);
      type ||= o ? 'out' : 'in';
    }
    if (!raw) return skipped.push({ line, why: raw === 0 ? '金額是 0' : '讀不出金額' });
    const account = at(r, 'account'),
      toAccount = at(r, 'toAccount'),
      main = at(r, 'category');
    if (/^SYSTEM$/i.test(main) || /餘額調整|初始|期初/.test(at(r, 'type') + main)) return skipped.push({ line, why: '帳戶的起始餘額' });
    if (!type) type = account && toAccount ? 'transfer' : toAccount && map.account !== undefined && !account ? 'in' : raw < 0 === (plus === 'in') ? 'out' : 'in';
    if (type === 'transfer' && !toAccount && !account) type = raw < 0 ? 'to' : 'from';
    const kind = type,
      sub = at(r, 'sub'),
      shop = at(r, 'shop'),
      note = at(r, 'note'),
      named = at(r, 'title'),
      cur = at(r, 'currency').toUpperCase();
    items.push({
      line,
      date,
      time: readTime(at(r, 'time') || at(r, 'date').split(/[\sT]/)[1] || ''),
      type: kind,
      amount: Math.abs(raw),
      currency: CODES.includes(cur) ? cur : /台幣|NTD/i.test(cur) ? 'TWD' : cur && cur.length === 3 ? cur : opt.currency || 'TWD',
      category: /^(?:in|out)$/.test(kind) ? catOf(main, sub, named || note, kind) : null,
      title: (named || sub || shop || note || main || '沒有名稱').slice(0, 120),
      shop: shop.slice(0, 80),
      note: note === named ? '' : note.slice(0, 2000),
      account: kind === 'in' && !account ? toAccount : account,
      toAccount: kind === 'transfer' ? toAccount : '',
      fee: Math.abs(readAmount(at(r, 'fee')) || 0),
      project: at(r, 'project'),
      tags: at(r, 'tags')
        .split(/[\s,，;；#]+/)
        .filter(Boolean)
        .slice(0, 20),
      uid: at(r, 'uid')
    });
  });
  return { items: pairUp(items), skipped };
}
// 有的 App 把一次轉帳寫成兩列（轉出、轉入）：同一天同金額的配成一筆
function pairUp(list) {
  const used = new Set(),
    out = [];
  list.forEach((a, i) => {
    if (used.has(i)) return;
    if (a.type !== 'to' && a.type !== 'from') {
      out.push(a);
      return;
    }
    const want = a.type === 'to' ? 'from' : 'to',
      j = list.findIndex((b, k) => k !== i && !used.has(k) && b.type === want && b.date === a.date && b.time === a.time && b.amount === a.amount);
    if (j >= 0) used.add(j);
    const b = list[j],
      from = a.type === 'to' ? a : b,
      to = a.type === 'to' ? b : a;
    out.push({ ...a, type: 'transfer', category: null, account: from?.account || '', toAccount: to?.account || '', fee: (a.fee || 0) + (b?.fee || 0) });
  });
  return out;
}
/** 每一筆的辨識碼：同一份檔案再匯入一次時認得出來。一天兩筆一模一樣的靠「第幾次」分開 */
export function withKeys(items) {
  const seen = new Map();
  return items.map((x) => {
    const k = x.uid ? 'uid:' + x.uid : [x.date, x.time, x.type, x.amount, x.currency, x.title, x.account].join('|'),
      n = (seen.get(k) || 0) + 1;
    seen.set(k, n);
    return { ...x, importKey: (n > 1 ? `${k}#${n}` : k).slice(0, 300) };
  });
}
/** 標出已經匯入過的（again）與看起來自己記過的（maybe：同一天、同類型、同金額） */
export function compare(items, existing) {
  const keys = new Set(existing.map((e) => e.importKey).filter(Boolean)),
    ids = new Set(existing.map((e) => 'uid:' + e.id)),
    by = new Map();
  for (const e of existing)
    if (!e.importKey) {
      const k = `${String(e.date).slice(0, 10)}|${e.type || 'out'}|${e.split?.total ?? e.amount}`;
      by.set(k, (by.get(k) || 0) + 1);
    }
  return items.map((x) => {
    if (keys.has(x.importKey) || ids.has(x.importKey)) return { ...x, state: 'again' };
    const k = `${x.date}|${x.type}|${x.amount}`,
      n = by.get(k) || 0;
    if (n) {
      by.set(k, n - 1);
      return { ...x, state: 'maybe' };
    }
    return { ...x, state: 'new' };
  });
}
export const EXPORT_HEAD = ['日期', '類型', '金額', '幣別', '分類', '名稱', '店家', '帳戶', '轉入帳戶', '標籤', '專案', '備註', '編號'];
const TYPE_NAME = { out: '支出', in: '收入', transfer: '轉帳', settle: '結清' };
/** 匯出的每一列；nameOf(id) 是帳戶、專案的名字 */
export const exportRows = (list, nameOf) => [
  EXPORT_HEAD,
  ...[...list]
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .map((e) => [
      String(e.date || '').slice(0, 10),
      TYPE_NAME[e.type || 'out'],
      e.amount,
      e.currency || 'TWD',
      e.category || '',
      e.title || '',
      e.shop || '',
      nameOf(e.account),
      nameOf(e.toAccount),
      (e.tags || []).join(' '),
      nameOf(e.projectId),
      String(e.note || ''),
      e.id
    ])
];
