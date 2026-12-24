// 收納盒讀字與計算的純函式：一串東西怎麼拆、放在哪裡怎麼認、保固多久、現在大概值多少。Node 也能跑。
import { addMonths, dateOf, diffDays, endOfMonth, isDate } from '../../core/time.mjs';
import { chineseNumber, parseWhen } from '../../nl/index.mjs';
import { N, num } from '../../nl/number.mjs';

const UNIT = '個|顆|捲|支|枝|條|包|盒|件|本|片|張|把|瓶|組|雙|台|臺|卷|對|袋|罐|箱|串|副|套|只|隻|份';
const DIGIT = { 一: 1, 兩: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const numberOf = (s) => (s ? +s || DIGIT[s] || 1 : 1);
const TAIL = new RegExp(`^(.*?)\\s*(?:[x×*]\\s*)?(\\d+|[一二兩三四五六七八九十])\\s*(${UNIT})?$`, 'i'), HEAD = new RegExp(`^(\\d+|[一二兩三四五六七八九十])\\s*(${UNIT})\\s*(.+)$`), COUNT = new RegExp(`^(\\d+|[一二兩三四五六七八九十])\\s*(${UNIT})?$`), ONLY = new RegExp(`^(?:${UNIT})$`);

/** 「電池 3 顆、捲尺」→ [{ name, qty, unit }]。有頓號、逗號、換行就照它們分；都沒有才用空白分 */
export function readThings(text) {
  const src = String(text || '').trim(), hard = /[、，,;；\n]/.test(src), out = [];
  const parts = hard ? src.split(/[、，,;；\n]+/) : joinLatin(src.split(/\s+/));
  for (const part of parts.map((s) => s.trim()).filter(Boolean)) {
    const count = COUNT.exec(part);
    if (!hard && out.length && out.at(-1).qty > 1 && !out.at(-1).unit && ONLY.test(part)) { out.at(-1).unit = part; continue; }          // 「3 顆」中間有空白
    if (count && !hard && out.length) { Object.assign(out.at(-1), { qty: numberOf(count[1]), unit: count[2] || '' }); continue; }
    const front = HEAD.exec(part), back = TAIL.exec(part);
    if (front) out.push({ name: front[3], qty: numberOf(front[1]), unit: front[2] });
    else if (back && back[1].trim() && (/\d/.test(back[2]) ? back[3] || /\s\d+$|[x×*]\s*\d+$/.test(part) : back[3])) out.push({ name: back[1].trim(), qty: numberOf(back[2]), unit: back[3] || '' });
    else out.push({ name: part, qty: 1, unit: '' });
  }
  return out;
}
/** 只用空白分的時候，「USB C 線」「iPhone 15 盒子」這種英文開頭的合在一起 */
function joinLatin(words) {
  const out = [], latin = (w) => /^[\x21-\x7e]*[a-z][\x21-\x7e]*$/i.test(w);
  words.forEach((w, i) => {
    const last = out.at(-1), after = last && latin(last.split(' ')[0]), model = /^\d+$/.test(w) && !ONLY.test(words[i + 1] || '');
    if (after && (model || (!/\d$/.test(w) && (latin(w) || w.length < 3) && !COUNT.test(w)))) out[out.length - 1] = `${last} ${w}`; else out.push(w);
  });
  return out;
}

// [房間的說法, 圖示]
const ROOMS = [['客廳|起居室', 'sofa'], ['主臥室?|次臥室?|臥室|臥房|房間|小孩房|客房|我房間', 'bed-double'], ['浴室|廁所|洗手間|衛浴', 'bath'], ['廚房', 'cooking-pot'], ['餐廳|飯廳', 'utensils'], ['書房|工作室|工作間', 'lamp-desk'], ['後陽台|前陽台|陽台|露台|頂樓|院子', 'sun'], ['玄關|門口', 'footprints'], ['車庫|車上|後車廂|機車', 'car'], ['儲藏室|倉庫|儲物間|地下室', 'warehouse'], ['辦公室|公司|學校', 'briefcase'], ['老家|爸媽家', 'house']].map(([re, icon]) => ({ re: new RegExp(`^(?:${re})`), icon }));
export const roomIcon = (name) => ROOMS.find((r) => r.re.test(name || ''))?.icon || 'door-open';
export const isRoom = (name) => ROOMS.some((r) => r.re.exec(name || '')?.[0] === name);
export const ROOM_NAMES = ['客廳', '臥室', '廚房', '書房', '浴室', '陽台', '玄關', '儲藏室'];

/** 「陽台的工具箱」「臥室 > 衣櫃上層」→ ['陽台', '工具箱'] */
export function pathOf(text) {
  const s = String(text || '').trim().replace(/(?:裡面|裡|裏|內|那邊|這邊)$/, '');
  if (!s) return [];
  if (/[>›＞/／→]/.test(s)) return s.split(/\s*[>›＞/／→]\s*/).filter(Boolean);
  const room = ROOMS.map((r) => r.re.exec(s)?.[0]).find(Boolean), rest = room && s.slice(room.length).replace(/^(?:裡面|裡|的|\s)+/, '');
  return room && rest ? [room, ...rest.split(/的|\s+/).filter(Boolean)] : s.split(/的|\s+/).filter(Boolean);
}
const strip = (s) => s.replace(/^[：:，,\s]+|[。．！!？?\s]+$/g, '').replace(/^(?:我的|我把|把|那個|這個)/, '').trim();
/** 「把電鑽放到陽台的工具箱」→ { what, where }；看不出來回 null */
export function readPut(text) {
  const m = /^(?:我)?(?:把|將)?(.+?)(?:都)?(?:放|收|擺|移|搬)(?:到|在|進|去|入|回)+(?:了)?(.+?)(?:了|裡面|裡|吧)*$/.exec(strip(String(text || '')));
  return m && strip(m[1]) && strip(m[2]) ? { what: strip(m[1]), where: strip(m[2]) } : null;
}

// ---------- 保固：多久，還是到哪一天 ----------
const LONG = '(\\d+(?:\\.\\d+)?|[一二兩三四五六七八九十]+|半)\\s*(年|個月)(半)?', LONGEST = 30 * 12;
/** 「保固 2 年」「一年半的保固」「保固 24 個月」→ 幾個月；沒寫回 null。「保固 2028 年」的 2028 是年份，長得不合理的也不猜 */
export function monthsIn(text) {
  const s = String(text || ''), m = new RegExp(`保固(?:期限?|期間)?[^\\d一二兩三四五六七八九十半]{0,6}${LONG}(?![\\s的]*\\d*\\s*[月日])`).exec(s) || new RegExp(`${LONG}[^，。,\\n]{0,4}保固`).exec(s); if (!m) return null;
  const n = m[1] === '半' ? 0.5 : chineseNumber(m[1]), months = Math.round((n + (m[3] ? 0.5 : 0)) * (m[2] === '年' ? 12 : 1)); return months > 0 && months <= LONGEST ? months : null;
}
const cutSpan = (s, w) => (w ? `${s.slice(0, w.span[0])} ${s.slice(w.span[1])}` : s);
/** 一段話裡的日子。只說到月份的：last 給那個月最後一天，不然給第一天；一整年、好幾年的不猜 */
function oneDay(s, now, last) {
  const w = parseWhen(s, { now, prefs: {} }), r = w?.range; if (w?.date) return { date: w.date, w }; if (r && diffDays(r.from, r.to) < 32) return { date: last ? r.to : r.from, w };
  // 「2028 年 3 月」「去年十月」：只說到月份，又不是今年明年的
  const m = new RegExp(`(20\\d{2}|前年|去年|今年|後年)\\s*年?的?\\s*(${N})\\s*月(?!\\s*\\d|份?的?\\d)`).exec(s), month = m && num(m[2]); if (!(month >= 1 && month <= 12)) return null;
  const year = +m[1] || +now.slice(0, 4) + { 前年: -2, 去年: -1, 今年: 0, 後年: 2 }[m[1]], first = `${year}-${String(month).padStart(2, '0')}-01`; return { date: last ? endOfMonth(first) : first, w: { span: [m.index, m.index + m[0].length] } };
}
/** 一句話說的保固 → { name, until?, months?, bought?, price?, ask? }；不是在說保固、或是在問問題，回 null */
export function sayWarranty(text, now) {
  const s = String(text || '').trim().replace(/[。．！!\s]+$/, ''), day = dateOf(now);
  if (!/保固|過保/.test(s) || /[嗎呢？?]|什麼時候|何時|多久|幾[天年個]|哪[天些]|剩|過了沒|怎麼|如何|清單|快(?:要)?(?:到|過)/.test(s)) return null;
  // 哪天買的：帳是過去的事，「3/1 買的」今年還沒到就是去年
  const got = /^(.*?)(?:買的?|購入|購買|入手|開始(?:保固|算))/.exec(s), from = got && oneDay(got[1], now), bought = from ? (from.date > day ? addMonths(from.date, -12) : from.date) : /剛買|新買|今天買/.test(s) ? day : null;
  const rest = got && from ? s.slice(got[0].length) : s, to = /(?:保固|過保).*?(?:到|至)(?!期)\s*(.+)$/.exec(rest), due = /^(.*?)(?:保固)?(?:就|才|會|要)*(?:到期|過保|過期|結束)/.exec(rest);
  const end = (to && oneDay(to[1], now, true)) || (due && oneDay(due[1].replace(/保固(?:到|至)?/, ' '), now, true)), months = end ? null : monthsIn(rest), price = /(\d[\d,]*)\s*(?:元|塊)/.exec(s)?.[1], name = warrantyName(s, now); if (!name) return null;
  const out = { name, ...(end ? { until: end.date } : months && { months }), ...(bought && { bought }), ...(price && { price: +price.replace(/,/g, '') }) };
  // 「保固 2028 年」只說了年份、「保固 99 年」不合理：問一聲，不要自己猜
  return end || months ? out : /\d|年|月|到/.test(rest.replace(/^.*?(?:保固|過保)/, '')) ? { ...out, ask: true } : null;
}
const LEAD = /^(?:請|麻煩|幫我|幫忙|我|記錄?一下|記錄?|紀錄|記下|新增|登記|加上?|剛剛?|今天|新|買了?的?|購入的?|入手的?|家裡的?|那|這|一?[台臺支個件組部把隻張](?=\S)|的|\s|[：:，,])+/;
/** 保固說的是哪一樣：拿掉日子、多久、買的、花了多少，剩下的才是名稱 */
function warrantyName(s, now) {
  const after = /^(?:有)?保固[^，,]{1,14}?的(.{1,20})$/.exec(s)?.[1]; if (after) return after.replace(LEAD, '').trim();
  for (const part of s.split(/[，,；;。]/)) {
    let x = part.replace(/(?:的)?(?:原廠|官方|全機|延長|加購|享有?|還?有|提供|附)*(?:\s*[\d一二兩三四五六七八九十半]+\s*(?:年半?|個月)的?)?(?:原廠|全機)?(?:保固|過保).*$/, ' ').replace(/(?:花了?|共)?\s*\d[\d,]*\s*(?:元|塊)/, ' ');
    for (let i = 0; i < 2; i++) x = cutSpan(x, oneDay(x, now)?.w || parseWhen(x, { now, prefs: {} }));
    x = x.replace(LEAD, '').replace(/(?:\s|買的?|購入|入手|的|有|是|在|會|就|，)+$/, '').trim(); if (x && x.length < 24 && !/^[\d\s./年月日號]+$/.test(x)) return x;
  }
  return '';
}
const datesIn = (s) => [...String(s || '').matchAll(/(20\d{2})\s*[./年-]\s*(\d{1,2})\s*[./月-]\s*(\d{1,2})/g)].map((m) => ({ at: m.index, date: `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` })).filter((x) => isDate(x.date));
/** 保固書、購買證明的文字 → { title, bought, until, price }，認不出保固就回 null */
export function readWarranty(text, day) {
  const s = String(text || ''); if (!/保固|保證書|warranty/i.test(s)) return null;
  const all = datesIn(s), end = all.find((d) => /(?:保固|期限|到期|有效)[^\n]{0,12}$/.test(s.slice(0, d.at)) && !/(?:購買|購入|銷售|訂購|開立)[^\n]{0,8}$/.test(s.slice(0, d.at))), buy = all.find((d) => d !== end), months = monthsIn(s), bought = buy?.date || (months ? day : null), until = end?.date || (months && bought ? addMonths(bought, months) : null);
  if (!until) return null;
  const name = /(?:品名|商品(?:名稱)?|產品(?:名稱)?|型號)\s*[:：]\s*([^\n]{2,40})/.exec(s)?.[1] || s.split('\n').map((l) => l.trim()).find((l) => l.length > 1 && l.length < 30 && !/保固|保證|日期|電話|統一編號|發票|\d{4}[./-]/.test(l)) || '', price = /(?:總計|金額|售價|合計|NT\$?|\$)\s*[:：]?\s*(?:NT\$?|\$)?\s*(\d{1,3}(?:,\d{3})+|\d{3,7})/.exec(s)?.[1];
  return { title: name.trim(), bought, until, price: price ? +price.replace(/,/g, '') : null };
}

// 估現在值多少：每年剩下幾成。只是粗估，使用者自己填的優先
export const CATS = [['3c', '3C', 0.72], ['appliance', '家電', 0.82], ['furniture', '家具', 0.86], ['tool', '工具', 0.88], ['wear', '衣物', 0.6], ['book', '書與收藏', 0.9], ['paper', '文件', 0], ['misc', '其他', 0.85]].map(([v, label, keep]) => ({ v, label, keep }));
const GUESS = [['3c', /手機|筆電|電腦|平板|耳機|相機|鏡頭|螢幕|滑鼠|鍵盤|充電|行動電源|喇叭|手錶|switch|ps5|ipad|iphone|macbook|airpods|印表機|硬碟/i], ['appliance', /冰箱|洗衣機|冷氣|除濕機|吸塵器|掃地機|電鍋|烤箱|微波爐|氣炸|咖啡機|吹風機|電風扇|風扇|空氣清淨|熱水器|電視|烘碗|果汁機|熨斗/], ['tool', /電鑽|螺絲|鎚|扳手|鉗|捲尺|膠帶|延長線|手電筒|梯子|工具/], ['furniture', /桌|椅|沙發|床|櫃|層架|書架/], ['paper', /護照|證書|合約|保單|權狀|存摺|戶口|文件|說明書|病歷/], ['wear', /衣|褲|鞋|包包|帽|圍巾|棉被|毯/], ['book', /書|漫畫|公仔|模型|唱片|卡牌/]];
export const catOf = (name) => GUESS.find(([, re]) => re.test(name || ''))?.[0] || 'misc';
/** → { amount, how:'own'|'guess' } 或 null（沒有價格可以估） */
export function worthOf(x, day) {
  if (x.value || x.value === 0) return { amount: x.value, how: 'own' };
  if (!x.price) return null;
  const keep = CATS.find((c) => c.v === (x.cat || catOf(x.title)))?.keep ?? 0.85, years = x.bought ? Math.max(0, diffDays(x.bought, day) / 365) : 0;
  return { amount: Math.round((x.price * Math.max(0.08, keep ** years)) / 10) * 10, how: 'guess' };
}
