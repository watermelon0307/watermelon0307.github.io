// 從文字裡找金額、日期、電話、網址、Email；再組合成「收據」和「名片」。拍照辨識出來的文字常有空格、全形字、缺行，都要能容忍。
//
//   amounts(text) → [{ value, currency:'TWD'|'JPY'|'USD'|…|null, text, span }]
//   phones(text)  → [{ number, ext?, kind:'mobile'|'phone'|'fax', text, span }]
//   urls(text)、emails(text) → [{ value, text, span }]
//   dates(text, now) → when.mjs 的 findDates
//   parseReceipt(text, { now }) → { store, date, time, total, currency, items:[{ name, qty, unit?, price }], balanced }
//     balanced：項目加起來等於總額嗎；null＝沒辦法比。false 時請提醒使用者核對
//   parseCard(text) → { name, englishName, company, title, phone, phones, fax, email, address, url }
// 找不到的欄位一律 null（items、phones 是空陣列），不猜。
import { fold } from './hans.mjs';
import { isSurname, wordClass } from './lexicon.mjs';
import { findDates, readClock, toNumber, makeDate } from './when.mjs';

export { findDates as dates } from './when.mjs';

// ---------- 金額 ----------
// 位數有上限：貼上一長串數字時才不會越長越慢
const NUM = '\\d{1,3}(?:,\\d{3}){1,5}(?:\\.\\d{1,2})?|\\d{1,15}(?:\\.\\d{1,2})?', CN_NUM = '[一二两三四五六七八九十百千万零〇半]{1,16}';
const CURRENCY = { nt$: 'TWD', ntd: 'TWD', twd: 'TWD', 新台币: 'TWD', 台币: 'TWD', us$: 'USD', usd: 'USD', 美元: 'USD', 美金: 'USD', hk$: 'HKD', hkd: 'HKD', 港币: 'HKD', 港元: 'HKD', jpy: 'JPY', 日元: 'JPY', 日圆: 'JPY', 日币: 'JPY', 円: 'JPY', eur: 'EUR', '€': 'EUR', 欧元: 'EUR', '£': 'GBP', gbp: 'GBP', 英镑: 'GBP', '₩': 'KRW', krw: 'KRW', 韩元: 'KRW', 韩币: 'KRW', rmb: 'CNY', cny: 'CNY', 人民币: 'CNY', 圆: 'TWD', 元: 'TWD', 块: 'TWD', 块钱: 'TWD' };
const BEFORE = 'nt\\$|us\\$|hk\\$|ntd|twd|usd|hkd|jpy|eur|gbp|krw|rmb|cny|新台币|台币|美金|日币|人民币|[$¥￥€£₩]', AFTER = '块钱|美元|美金|日圆|日元|日币|港币|港元|欧元|英镑|韩元|韩币|人民币|台币|元|块(?!钱)|円|圆|ntd|twd|usd|jpy|eur|krw|rmb';
const MONEY = new RegExp(`(?:(${BEFORE})\\s*(-?(?:${NUM}))\\s*([万千亿](?!分|万))?|(${NUM})\\s*([万千亿])?\\s*(\\d[千百]?(?![\\d年月日点:/.%]))?\\s*(${AFTER})(?![\\p{Script=Han}]?(?:旦|宵|素|件|老|首))|(${CN_NUM})\\s*(${AFTER})(?!旦|宵|素|件|老|首|头|肉|蛋|石|布))`, 'gu');
const LOOSE = new RegExp(`(?:花了?|付了?|共|总计|合计|价格|费用|房租|租金|薪水|预算|押金|单价|售价|涨|便宜|省了?|赚了?|收入|支出|存了?)(?:是|约|大约|了|到|剩|[:：])?\\s*(${NUM})(?![\\d%％/:.]|\\s*(?:%|年|月|日|天|个|人|次|件|分|小时|公|杯|瓶|本|张|岁|页|步|点|万|千|亿|元|块|美|日|台|欧|港|円|度|倍|组|下|位|名|km|kg|g|ml))`, 'gu');
const SCALE = { 千: 1e3, 万: 1e4, 亿: 1e8 };

// 「三百五十」350、「兩千五」2500、「一萬兩千」12000、「半」0.5
function chineseAmount(s) {
  const [high, low] = s.includes('万') ? s.split('万') : ['', s], tail = /([十百千])([一二两三四五六七八九])$/.exec(low);
  const part = (x) => { if (!x) return 0; const m = /^(.*[百千])([一二两三四五六七八九])$/.exec(x); return m ? toNumber(m[1]) + toNumber(m[2]) * (m[1].endsWith('千') ? 100 : 10) : toNumber(x); };
  const a = high ? part(high) : 0, b = /^[一二两三四五六七八九]$/.test(low) && high ? toNumber(low) * 1000 : part(low, tail);
  return a === null || b === null ? null : a * 1e4 + b;
}

export function amounts(text) {
  const src = String(text ?? ''), f = fold(src), sum = [], yen = /[ぁ-ん円]/.test(src), simplified = !yen && /人民币|支付宝|微信/.test(f);
  const code = (sign) => (yen && /^[元圆円]$/.test(sign) ? 'JPY' : sign === '$' ? 'TWD' : /[¥￥]/.test(sign) ? (simplified ? 'CNY' : yen || !/元|人民/.test(f) ? 'JPY' : 'CNY') : CURRENCY[sign] || null);
  for (const m of f.matchAll(MONEY)) {
    let value, currency;
    if (m[4] && /\d/.test(f[m.index - 1] || '')) continue; // 一長串編號的尾巴
    if (m[2]) { value = clean(m[2]) * (SCALE[m[3]] || 1); currency = code(m[1]); }
    else if (m[4]) { value = clean(m[4]) * (SCALE[m[5]] || 1) + (m[5] && m[6] ? parseInt(m[6], 10) * (m[6].endsWith('百') ? 100 : SCALE[m[5]] / 10) : 0); currency = simplified && /元|块/.test(m[7]) ? 'CNY' : code(m[7]); if (m[6] && !m[5]) continue; }
    else { value = chineseAmount(m[8]); currency = code(m[9]); if (!value) continue; }
    if ((m[7] || m[9]) === '块' && value < 10 && /^\s*[\p{Script=Han}]/u.test(f.slice(m.index + m[0].length)) && !/^\s*(?:买|多|左右|就|而|吧|啊)/.test(f.slice(m.index + m[0].length))) continue; // 「三塊餅乾」
    sum.push(at(src, m.index, m[0], { value, currency }));
  }
  for (const m of f.matchAll(LOOSE)) { const from = m.index + m[0].lastIndexOf(m[1]), value = clean(m[1]); if (value >= 10 && !sum.some((x) => x.span[0] <= from && x.span[1] > from)) sum.push(at(src, from, m[1], { value, currency: null })); }
  return sum.sort((a, b) => a.span[0] - b.span[0]);
}
const clean = (s) => Number(String(s).replace(/,/g, ''));
const at = (src, from, raw, more) => { const lead = raw.length - raw.trimStart().length; const a = from + lead, b = from + raw.trimEnd().length; return { ...more, text: src.slice(a, b), span: [a, b] }; };

// ---------- 電話、網址、Email ----------
const PHONE = /(?:\+|00)?\(?\d[\d \t\u3000().-]{5,18}\d(?:[ \t]*(?:#|分机|转|ext\.?|x)[ \t]*\d{1,6})?/g;
const PHONE_LABEL = /(?:电话|手机|行动(?:电话)?|专线|公司|联络|客服|订位|tel|phone|mobile|cell|m|t|o|office|tel\/fax)\s*[.:：]?\s*$/, FAX_LABEL = /(?:传真|fax|f)\s*[.:：]?\s*$/;
export function phones(text) {
  const src = String(text ?? ''), f = fold(src), out = [];
  for (const m of f.matchAll(PHONE)) {
    let raw = m[0].trimEnd();
    const ext = /\s*(?:#|分机|转|ext\.?|x)\s*(\d{1,6})$/.exec(raw), body = ext ? raw.slice(0, ext.index) : raw, digits = body.replace(/\D/g, ''), before = f.slice(Math.max(0, m.index - 12), m.index).split('\n').pop();
    const label = PHONE_LABEL.test(before), fax = FAX_LABEL.test(before);
    const local = digits.replace(/^(?:00)?886/, '0').replace(/^00/, '0'), mobile = /^09\d{8}$/.test(local);
    const known = mobile || /^0(?:2\d{8}|[3-8]\d{7,8}|800\d{6}|809\d{6})$/.test(local) || (/^\+/.test(body) && digits.length >= 9 && digits.length <= 15);
    if (!known && !((label || fax) && digits.length >= 7 && digits.length <= 12)) continue;
    if (/^\d{4}[-./]\d{1,2}[-./]\d{1,2}$/.test(body.trim()) || /[\n\r]/.test(body)) continue;
    out.push(at(src, m.index, raw, { number: body.trim().replace(/\s+/g, ' '), ...(ext ? { ext: ext[1] } : {}), kind: fax ? 'fax' : mobile ? 'mobile' : 'phone' }));
  }
  return out;
}
const SOCIAL = /^(?:ig|instagram|fb|facebook|line|x|twitter|threads|tiktok|yt|youtube|telegram|discord|微博)\s*@/i; // 「IG @hui.draws」是帳號
const EMAIL = /[a-z0-9][a-z0-9._%+-]*\s?@\s?[a-z0-9-]+(?:\s?\.\s?[a-z0-9-]+)+/gi;
export function emails(text) {
  const src = String(text ?? '');
  return [...toHalf(src).matchAll(EMAIL)].filter((m) => !(/\s@/.test(m[0]) && SOCIAL.test(m[0]))).map((m) => at(src, m.index, m[0], { value: m[0].replace(/\s/g, '').toLowerCase() }));
}
const URL = /(?:https?:\/\/|www\.)[^\s<>"'，。、！？；：（）「」【】\u4e00-\u9fff]+|\b(?:[a-z0-9-]+\.)+(?:com|org|net|tw|io|app|dev|edu|gov|jp|cn|hk|co|me|ai|cc|info|shop|studio|design)(?:\.[a-z]{2})?(?:\/[^\s<>"'，。、！？；：（）「」【】\u4e00-\u9fff]*)?(?![\w@])/gi;
export function urls(text) {
  const src = String(text ?? ''), half = toHalf(src), mails = emails(src).map((e) => e.span);
  return [...half.matchAll(URL)].filter((m) => !mails.some(([a, b]) => m.index < b && m.index + m[0].length > a)).map((m) => { const raw = m[0].replace(/[.,;:!?)\]]+$/, ''); return at(src, m.index, raw, { value: /^https?:/i.test(raw) ? raw : 'https://' + raw }); });
}
const toHalf = (s) => s.replace(/[\uff01-\uff5e]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

// ---------- 收據 ----------
const TOTAL = [/应付(?:金额|总额)?|实付|实收金额|付款金额|消费金额|交易金额|刷卡金额|grand total|amount due|balance due|お支払/, /总计|总额|总金额|合计|总价|车资|票价|^(?:一|总)?共(?:计)?[:\s]*(?=(?:nt)?\$?\s*\d)|(?:^|[^a-z])total(?! ?(?:items?|qty|savings?|discount|tax))|合計/];
const NOT_TOTAL = /小计|subtotal|sub total|税|tax|数量|件数|品项|点数|优惠|折扣|discount|savings|找零|找|change|お釣|お预/;
const SKIP = /^(?:机|序|柜|台|店)(?:号)?\s*[:：]?\s*\d|中奖|发票|统一编号|统编|卖方|买方|随机码|载具|会员|点数|桌号|桌次|人数|单号|序号|机号|店号|收银|店员|服务员|交易|电话|地址|tel|fax|http|www|谢谢|感谢|欢迎|退换|凭证|明细|品名|数量|单价|金额|receipt|invoice|order|table|server|cashier|thank|visa|master|card|卡号|信用卡|现金|找零|cash|change|小计|subtotal|总计|合计|总额|应付|实付|total|税|tax|vat|營業|营业|日期|时间|date|time|领収|レシート|お预|お釣|登録|担当/;
const STORE_WORD = /店|公司|商行|超市|超商|餐厅|餐馆|咖啡|书局|书店|药局|百货|量贩|市场|小吃|面馆|饭店|旅馆|酒店|影城|market|store|shop|cafe|coffee|restaurant|kitchen|bakery|mart|pharmacy|全联|7-eleven|全家|莱尔富|家乐福|costco|ikea|屈臣氏|康是美|宝雅|无印良品|星巴克|麦当劳|肯德基/;
const FEE = /服务费|运费|外送费|包装费|手续费|小费|清洁费|service|delivery|shipping|\btip\b/, TAX = /税|\btax\b|\bvat\b/, OFF = /折扣|折让|优惠|折抵|discount|coupon|折价|\d\s*折/;
const PRICE = new RegExp(`(-?)\\s*(?:nt\\$|us\\$|[$¥￥€£])?\\s*(-?(?:${NUM}))\\s*(?:元|円|圆|tx|tz|tn|t|n|\\*|%)?$`);

export function parseReceipt(text, { now } = {}) {
  const src = toHalf(String(text ?? '')), rows = src.split(/\r?\n/).map((l) => l.replace(/[ \t\u3000]+/g, ' ').trim()).filter(Boolean), folded = rows.map(fold);
  const found = { store: null, date: null, time: null, total: null, currency: null, items: [], balanced: null };
  if (!rows.length) return found;
  Object.assign(found, receiptDate(src, now));
  const at = totalRow(folded);
  found.total = at.value;
  found.currency = currencyOf(src);
  found.store = storeName(rows, folded);
  const extra = readItems(rows, folded, at.row, found);
  if (found.total === null) found.total = cashMinusChange(folded) ?? (found.items.length > 1 ? round2(sumOf(found.items) + extra) : null);
  if (found.items.length && found.total !== null) {
    // 台灣的稅含在價格裡，美國、日本常另外加；服務費也可能只是說明，所以幾種加法都試
    const tax = priceOf(folded.find((f) => TAX.test(f) && !TOTAL[1].test(f)) || '') || 0, sum = sumOf(found.items);
    found.balanced = [sum, sum + extra, sum + tax, sum + extra + tax].some((x) => Math.abs(x - found.total) < 0.011);
  }
  return found;
}
const sumOf = (items) => items.reduce((n, i) => n + i.price, 0), round2 = (n) => Math.round(n * 100) / 100;
function currencyOf(src) {
  const f = fold(src);
  if (/nt\$|ntd|统一编号|统编|电子发票|元/.test(f)) return 'TWD';
  if (/円|領収|レシート|[ぁ-ん]/.test(src) || (/合計/.test(src) && /[¥￥]/.test(src))) return 'JPY';       // 台灣的收據也寫「合計」，不能只看這兩個字
  if (/us\$|usd|sales tax/.test(f)) return 'USD';
  return /€/.test(src) ? 'EUR' : /£/.test(src) ? 'GBP' : /₩/.test(src) ? 'KRW' : /hk\$/.test(f) ? 'HKD' : /[\u4e00-\u9fff]/.test(src) ? 'TWD' : /\$/.test(src) ? 'USD' : null;
}
// 發票期別「113年11-12月」不是日期；日期常寫成 20241220、113/12/20、2024-12-20 18:32
function receiptDate(src, now) {
  const s = src.replace(/\d{2,4}\s*年\s*\d{1,2}\s*[-~－]\s*\d{1,2}\s*月(?:份)?/g, (m) => ' '.repeat(m.length)), hit = findDates(s, now || '2000-01-01').find((d) => /\d{4}|\d{2,3}[年./-]\s*\d{1,2}[月./-]\s*\d{1,2}/.test(fold(d.text)) || now);
  let date = hit?.date || null, after = hit ? s.slice(hit.to) : s;
  if (!date) { const m = /(?:^|\D)(20\d{2})(0[1-9]|1[0-2])([0-3]\d)(?:\D|$)/.exec(s); if (m) { date = makeDate(+m[1], +m[2], +m[3]); after = s.slice(m.index + 9); } }
  const clock = hit?.time || readClock(fold(after))?.time || (/(?:^|[^\d:])([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?(?![\d:])/.exec(s) || []).slice(1, 3).map((x) => x.padStart(2, '0')).join(':') || null;
  return { date, time: clock || null };
}
const priceOf = (f) => { const m = PRICE.exec(f); return m && !/%$/.test(f) ? (m[1] === '-' ? -1 : 1) * clean(m[2]) : null; };
function totalRow(folded) {
  for (const re of TOTAL) for (let i = folded.length - 1; i >= 0; i--) {
    const m = re.exec(folded[i]);
    if (!m || NOT_TOTAL.test(folded[i].replace(/含税|tax included|内税/g, ''))) continue;
    const rest = folded[i].slice(m.index), same = priceOf(rest), next = same === null && folded[i + 1] ? (/^[^\p{L}]*$/u.test(folded[i + 1].replace(/nt|元|円/g, '')) ? priceOf(folded[i + 1]) : null) : null;
    if ((same ?? next) !== null && (same ?? next) > 0) return { value: same ?? next, row: i };
  }
  return { value: null, row: folded.findIndex((f) => /小计|subtotal|现金|cash|信用卡|visa/.test(f)) };
}
function cashMinusChange(folded) {
  const value = (re) => { const f = folded.find((x) => re.test(x)); return f ? priceOf(f) : null; }, cash = value(/现金|cash|お预/), change = value(/找零|找|change|お釣/);
  return cash !== null && change !== null && cash >= change ? round2(cash - change) : null;
}
function storeName(rows, folded) {
  const labelled = folded.findIndex((f) => /^(?:店名|商家|商店|门市|特约商店|店家|store|merchant)\s*[:：]\s*\S/.test(f));
  if (labelled >= 0) return rows[labelled].replace(/^[^:：]+[:：]\s*/, '');
  const head = rows.slice(0, 6).map((text, i) => ({ text, f: folded[i], i })).filter(({ f }) => /\p{L}{2,}/u.test(f) && !/电子发票|证明联|收据$|^receipt$|^invoice$|统一编号|统编|电话|^tel|地址|桌|日期|时间|欢迎|随机码|\d{4}[-/年]|[a-z]{2}-?\d{8}/.test(f) && (!/^\d/.test(f) || STORE_WORD.test(f)) && priceOf(f) === null);
  const best = head.find(({ f }) => STORE_WORD.test(f)) || head[0];
  return best ? best.text.replace(/^[*=\-#\s]+|[*=\-#\s]+$/g, '').replace(/^(?:賣方|卖方)[:：]?\s*/, '') : null;
}

// 品項：「拿鐵(中) 1 45TX」「小籠包 x2 $480」「2 x 25 50」（品名在上一行）
function readItems(rows, folded, end, found) {
  let extra = 0, name = null;
  const stop = end >= 0 ? end : rows.length;
  for (let i = 0; i < stop; i++) {
    const f = folded[i], price = priceOf(f);
    if (price === null) { name = !SKIP.test(f) && /\p{L}/u.test(f) && i > 0 && rows[i] !== found.store ? rows[i] : null; continue; }
    if (/\d{1,2}:\d{2}|\d{4}[-/年]\d{1,2}|[a-z]{2}-?\d{8}|^\d{2,3}[/年]\d{1,2}[/月]/.test(f) || (SKIP.test(f) && !FEE.test(f) && !OFF.test(f))) { name = null; continue; }
    if (FEE.test(f)) { extra += price; name = null; continue; }
    const item = readItem(rows[i], f, price, name);
    name = null;
    if (!item) continue;
    if (OFF.test(f)) item.price = -Math.abs(item.price);
    found.items.push(item);
  }
  return extra;
}
function readItem(row, f, price, above) {
  let head = f.slice(0, PRICE.exec(f).index).trim(), qty = 1, unit;
  const pair = new RegExp(`(?:^|\\s|\\)|\\p{Script=Han})(?:[x×*@]\\s*)?(\\d{1,3})\\s*(?:[x×*@]|个|份|杯|瓶|件|盒|包|入|条|点)?\\s*(?:[x×*@]\\s*)?(?:[$¥]\\s*)?(${NUM})\\s*=?$`, 'u').exec(head), times = /\s*[x×*]\s*(\d{1,3})\s*(?:个|份|杯|瓶|件|盒|包)?$/.exec(head) || /(?:^|\s)(\d{1,3})\s*[x×*]?$/.exec(head) || /(?:^|\s)(\d{1,2})\s*(?:个|份|杯|瓶|件|盒|包|条)$/.exec(head);
  const swapped = pair && Math.abs(clean(pair[1]) * clean(pair[2]) - Math.abs(price)) < 0.011;
  if (swapped) { const a = clean(pair[1]), b = clean(pair[2]); [qty, unit] = [a, b]; head = head.slice(0, head.length - pair[0].length + (/^[\s)]|^\p{Script=Han}/u.test(pair[0]) ? 1 : 0)); }
  else if ((new RegExp(`(?:^|\\s)(${NUM})\\s*[x×*]\\s*(\\d{1,3})$`).exec(head)) && Math.abs(clean(RegExp.$1) * clean(RegExp.$2) - Math.abs(price)) < 0.011) { qty = clean(RegExp.$2); unit = clean(RegExp.$1); head = head.replace(/\S+\s*[x×*]\s*\d{1,3}$/, ''); }
  else if (times && +times[1] > 0 && +times[1] < 100) { qty = +times[1]; head = head.slice(0, times.index); if (qty > 1 && Number.isInteger(price * 100 / qty)) unit = round2(price / qty); }
  let name = row.slice(0, head.length).replace(/^[*\-#\s]+|^\d{1,3}[.、)]\s*|[\s$¥:：.\-_*]+$/g, '').trim();
  if (!/\p{L}/u.test(name)) name = above || '';
  return name ? { name, qty, ...(unit !== undefined && unit !== price ? { unit } : {}), price } : null;
}

// ---------- 名片 ----------
const JOB = /总经理|副总|经理|协理|襄理|总监|主任|组长|课长|处长|部长|科长|店长|馆长|园长|院长|校长|所长|董事长|董事|执行长|营运长|技术长|财务长|创办人|负责人|合伙人|工程师|设计师|建筑师|会计师|律师|医师|药师|护理师|教授|讲师|老师|研究员|分析师|顾问|专员|专案|秘书|助理|业务|代表|企划|编辑|记者|摄影师|导演|制作人|策展人|插画家|作家|译者|教练|理事长|秘书长|主编|manager|director|engineer|designer|developer|consultant|specialist|assistant|associate|analyst|architect|president|founder|partner|officer|editor|scientist|researcher|writer|teacher|nurse|physician|attorney|lawyer|accountant|coach|trainer|representative|strategist|recruiter|planner|buyer|intern|professor|lecturer|producer|photographer|marketing|sales|\b(?:ceo|cto|cfo|coo|cmo|pm|vp|gm)\b|\bhead of\b|\blead\b/;
const ORG = /公司|有限|股份|企业|集团|工作室|事务所|大学|学院|高中|国中|国小|医院|诊所|银行|基金会|协会|学会|出版社|杂志|报社|餐厅|咖啡|商行|工厂|中心$|研究所|研究院|政府|局$|处$|\b(?:inc|ltd|co|corp|corporation|company|llc|gmbh|studio|studios|university|college|hospital|group|bank|labs?|technologies|technology|solutions|design|press|foundation|institute)\b\.?/;
const ADDRESS = /(?:县|市).{0,8}(?:区|乡|镇|市)|(?:路|街|大道).{0,12}\d+\s*(?:之\d+)?号|\d+\s*(?:楼|f\b|樓)|\b(?:street|st\.|road|rd\.|avenue|ave\.|blvd|lane|ln\.|floor|fl\.|suite|dist\.|district|city|sec\.)/;
const LABEL = /^(?:姓名|name|公司|company|职称|title|电话|手机|行动|tel|phone|mobile|cell|m|t|p|o|e|a|w|f|传真|fax|信箱|邮箱|e-?mail|mail|地址|住址|add|address|网址|网站|web|website|url|line(?: id)?|统编|统一编号)\s*[.:：|]\s*/;

export function parseCard(text) {
  const src = toHalf(String(text ?? '').slice(0, 3000)), out = { name: null, englishName: null, company: null, title: null, phone: null, phones: [], fax: null, email: null, address: null, url: null };
  if (!src.trim()) return out;
  const numbers = phones(src), show = (p) => p.number + (p.ext ? ` 分機 ${p.ext}` : '');
  out.phones = numbers.filter((p) => p.kind !== 'fax').map(show);
  out.phone = show(numbers.find((p) => p.kind === 'mobile') || numbers.find((p) => p.kind === 'phone') || { number: '' }) || null;
  out.fax = numbers.filter((p) => p.kind === 'fax').map(show)[0] || null;
  out.email = emails(src)[0]?.value || null;
  out.url = urls(src)[0]?.value || null;
  // 已經認出來的東西先挖掉，剩下的才判斷是名字、公司、職稱還是地址
  const taken = [...numbers, ...emails(src), ...urls(src)].map((x) => x.span);
  const rest = [...src].length === src.length ? src.split('').map((c, i) => (c !== '\n' && taken.some(([a, b]) => i >= a && i < b) ? ' ' : c)).join('') : taken.reduce((s, [a, b]) => s.slice(0, a) + s.slice(a, b).replace(/[^\n]/g, ' ') + s.slice(b), src);
  const rows = rest.split(/\r?\n|[|｜]/).map((l) => l.replace(/[ \t\u3000]+/g, ' ').trim()).filter(Boolean).map((raw) => { const label = LABEL.exec(fold(raw)); return { raw: label ? raw.slice(label[0].length).trim() : raw, label: label ? label[0].replace(/[\s.:：|]+$/, '') : '' }; }).filter((r) => /[\p{L}]/u.test(r.raw));
  pickAddress(rows, out);
  pickCompany(rows, out);
  pickNameAndTitle(rows, out);
  return out;
}
const labelled = (rows, re) => { const i = rows.findIndex((r) => re.test(r.label)); return i < 0 ? null : rows.splice(i, 1)[0].raw; };
function pickAddress(rows, out) {
  const given = rows.findIndex((r) => /^(?:地址|住址|add|address|a)$/.test(r.label)), i = given >= 0 ? given : rows.findIndex((r) => ADDRESS.test(fold(r.raw)) && !JOB.test(fold(r.raw).replace(/\d/g, '')) || /^\d{3,6}\s*[\p{Script=Han}]{2,}[市縣县]/u.test(r.raw));
  if (i < 0) return;
  let s = rows.splice(i, 1)[0].raw;
  // 地址常拆成兩行：下一行是樓層、國名或郵遞區號就接起來
  while (rows[i] && !rows[i].label && (/^(?:\d+\s*(?:樓|楼|F\b)|.{0,12}(?:Taiwan|R\.O\.C|USA|Japan|\d{5})|\d+\s*(?:號|号))/i.test(rows[i].raw) || (/[,，]$/.test(s) && ADDRESS.test(fold(rows[i].raw))))) s += (/[A-Za-z,]$/.test(s) ? ' ' : '') + rows.splice(i, 1)[0].raw;
  out.address = s.replace(/[,，\s|]+$/, '');
}
function pickCompany(rows, out) {
  out.company = labelled(rows, /^(?:公司|company)$/);
  const good = rows.map((r, i) => ({ i, f: fold(r.raw), raw: r.raw })).filter((r) => ORG.test(r.f) && !(JOB.test(r.f) && !/公司|inc|ltd/.test(r.f)));
  const best = good.find((r) => /公司|股份|\binc\b|\bltd\b|大学|医院|银行/.test(r.f)) || good[0];
  if (out.company || !best) return;
  // 「好好設計工作室 產品經理 王小明」全擠在一行時，只取公司那一段
  const parts = best.raw.split(/\s+/), n = /\p{Script=Han}/u.test(best.raw) ? parts.findIndex((p) => ORG.test(fold(p))) : -1;
  out.company = n >= 0 && parts.length > 1 ? parts.slice(0, n + 1).join(' ') : best.raw;
  const left = best.raw.slice(best.raw.indexOf(out.company) + out.company.length).trim();
  if (left) rows[best.i].raw = left; else rows.splice(best.i, 1);
  // 中英文公司名並列時，另一個語言的那行也不是人名
  for (let i = rows.length - 1; i >= 0; i--) if (ORG.test(fold(rows[i].raw)) && !JOB.test(fold(rows[i].raw))) rows.splice(i, 1);
}
const HAN_NAME = /^[\p{Script=Han}]{2,4}$/u, squeeze = (s) => s.replace(/^(?:\p{Script=Han} ){1,3}\p{Script=Han}(?= |$)/u, (m) => m.replace(/ /g, '')); // 「林 怡 君」
const isHanName = (s) => HAN_NAME.test(s) && isSurname(fold(s)[0]) && !JOB.test(fold(s)) && !ORG.test(fold(s)) && [null, 'person'].includes(wordClass(s));
const HONORIFIC = /^(?:Dr|Mr|Mrs|Ms|Miss|Prof)\.?\s+(?=[A-Z])/, DEGREE = /,?\s+(?:Ph\.?D|M\.?D|MBA|CPA|Esq|Jr|Sr|M\.?S|M\.?A)\.?$/;
const isLatinName = (s) => /^[A-Z][A-Za-z'’.-]*(?:[ ,]+[A-Z][A-Za-z'’.-]*){1,3}$/.test(s) && !JOB.test(fold(s)) && !ORG.test(fold(s));
const latinName = (s) => s.replace(HONORIFIC, '').replace(DEGREE, '');
function pickNameAndTitle(rows, out) {
  const given = labelled(rows, /^(?:姓名|name)$/), job = labelled(rows, /^(?:职称|title)$/);
  if (given) { if (isLatinName(given)) out.englishName = given; out.name = squeeze(given); }
  if (job) out.title = job;
  const jobs = [];
  for (const r of rows) {
    const line = squeeze(r.raw), parts = line.split(/\s*[|｜／/]\s*|\s+[—–•·-]+\s+|\s+(?=[\p{Script=Han}])/u).flatMap((p) => { const m = /^([\p{Script=Han}]{2,4})\s+([A-Z][\s\S]*)$/u.exec(p.trim()); return m ? [m[1], m[2]] : [p.trim()]; }).filter(Boolean);
    for (const p of parts) {
      const f = fold(p), glued = /^([\p{Script=Han}]{2,4}?)(?:先生|小姐|女士)$/u.exec(p);
      if (!out.name && isHanName(glued ? glued[1] : p)) out.name = glued ? glued[1] : p;
      else if (!out.englishName && isLatinName(latinName(p))) out.englishName = latinName(p);
      else if (JOB.test(f) && !(out.name && f === fold(out.name))) jobs.push(p);
    }
  }
  // 「產品經理王小明」黏在一起
  if (!out.name) for (const r of rows) { const m = /^(.*(?:經理|总监|總監|工程師|工程师|設計師|设计师|主任|專員|专员|顧問|顾问|律師|律师|醫師|医师|長|长|人))\s*([\p{Script=Han}]{2,3})$/u.exec(r.raw); if (m && isHanName(m[2])) { out.name = m[2]; jobs.unshift(m[1]); break; } }
  out.title ||= [...new Set(jobs)].filter((j, i, all) => /\p{Script=Han}/u.test(j) || !all.some((x) => /\p{Script=Han}/u.test(x))).slice(0, 2).join('／') || null;
  out.name ||= out.englishName;
  if (out.name === out.englishName && out.name && !/\p{Script=Han}/u.test(out.name)) out.englishName = out.name;
}
