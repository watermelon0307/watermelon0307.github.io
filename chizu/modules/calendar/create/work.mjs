// 「幫我排寫企劃書六小時、整理資料兩小時，週五前」→ 要排哪些事、各要多久、最晚哪天、排在哪幾天。純函式，現在幾點看 ctx.now。
import { parseSchedule, parseQuery, parseWhen } from '../../../nl/index.mjs';
import { QTY, num } from '../../../nl/number.mjs';

const HOUR = '(?:小時|鐘頭)', LONG = `(?:${QTY})\\s*個?半?\\s*(?:${HOUR}半?(?:又?\\s*(?:${QTY})\\s*分鐘?)?|分鐘|分(?!之|享|析|類|配)|刻鐘)`;
const PART = new RegExp(`(${QTY})\\s*個?(半)?\\s*(小時|鐘頭|分鐘|分|刻鐘)(半)?`, 'g'), UNIT = { 分鐘: 1, 分: 1, 刻鐘: 15 };
/** 「兩個半小時」「一小時半」「1 小時 20 分」→ 幾分鐘；沒有說多久回 null */
export function lengthIn(text) { let sum = 0; for (const m of String(text).matchAll(PART)) sum += (num(m[1]) + (m[2] || m[4] ? 0.5 : 0)) * (UNIT[m[3]] || 60); return Math.round(sum) || null; }

/** 「下週」「12/28 到 1/2」「接下來三天」→ { from, to }；沒有說哪幾天回 null */
export function spanIn(words, c) {
  const w = parseWhen(words, c); if (w?.range?.from) return { from: w.range.from, to: w.range.to || w.range.from }; if (w?.date) return { from: w.date, to: w.endDate || w.recurrence?.until || w.date };
  const r = /接下來|未來|這\s*[\d一兩二三四五六七八九十]+\s*天/.test(words) && parseQuery(`${words}的行程`, c)?.range; return r?.from && r.to ? r : null;
}

// ---- 整句的：叫人做事的話、排在哪幾天 ----
const NOT_ARRANGE = '(?!練(?!習)|版|隊|球|除|名|列|骨|毒|水)', PLACE = '(?:行程|日程|行事曆|日曆|空檔|空閒(?:的)?(?:時間|時段)?|時間塊|時間|排程)';
const HEAD = new RegExp(`^(?:請|麻煩|拜託|可以|能不能|能否|你|幫忙|(?:幫|替)我們?|我|想要?|需要|要|把|將|\\s)*(?:(?:安排|規劃|分配|排${NOT_ARRANGE})(?:一下|出|好)?)?(?:${PLACE}(?=[，,、：:\\s]|$))?`);
const INTO = new RegExp(`(?:安排|分配|排|拆|塞|放)(?:進去?|到|入|在)(?:我的?)?(?=${PLACE}|這|本|下|接|未|今|明|後|週|周|[，,。]|$)(?:${PLACE})?(?:裡面?|中)?`, 'g');
const ONLY_ASK = new RegExp(`^(?:請|麻煩|再|就|可以)*(?:(?:幫|替)我們?|幫忙)?(?:安排|規劃|分配|排${NOT_ARRANGE})?(?:一下|好|個|出)?(?:${PLACE}|看看)?(?:嗎|吧|謝謝)?$`);
const DAYS = /(?:這|本|下下?)個?(?:週|周|星期|禮拜)(?![一二三四五六日天末])|(?:這個?|本|下個?)?(?:週|周)末|(?:這|本|下)個月(?!底|初|中)|(?:接下來|未來|這)\s*(?:[\d一兩二三四五六七八九十]+\s*(?:天|個?(?:週|周|星期|禮拜)))|[今明後]天/;
const DUE_AFTER = /^\s*(?:之|以)?前|^(?:要|就要|得)?(?:交|截止|到期)/;
function pullSpan(text, c) {
  const m = DAYS.exec(text); if (!m || DUE_AFTER.test(text.slice(m.index + m[0].length))) return { rest: text, span: null };
  const span = spanIn(m[0], c); if (!span) return { rest: text, span: null };
  return { span, rest: text.slice(0, m.index) + text.slice(m.index + m[0].length).replace(new RegExp(`^(?:的(?:${PLACE}|安排))?(?:裡|內|之內|以內)?的?`), '') };
}

// ---- 一段一件事 ----
const TIMES = new RegExp(`(${QTY})\\s*([次回趟堂節輪場遍])(?!元|數)`), PIECES = new RegExp(`(${QTY})\\s*([章課篇份段本單頁])`), CAP = new RegExp(`(?:一次|每次)?(?:最多|至多|不超過|不要超過)(?:做|排)?\\s*(${LONG})`), EACH = new RegExp(`(?:每|一|各)\\s*([次回趟堂節輪場遍章課篇份段本頁])?\\s*(${LONG})`), SUM = new RegExp(`(?:一共|總共|共|加起來|全部)(?:是|要)?\\s*(${LONG})`), ANY = new RegExp(LONG);
const HEADING = /(?:的?(?:計畫|時間|行程|日程|安排|進度|排程|表|功課))$/, TOPIC = /^(?:複習|溫書|[讀念唸]書|工作|作業)$/, DUE = /截止|到期|要交|要好|要完成|要弄完|期限/;
// 「大概要」「需要花」只是在說多久，不是名稱
const ABOUT = /(?:大概|大約|差不多|可能|預計|估計|應該|總共|一共|還|至少|最多|約)*(?:需要|要|得|會)*(?:花費?|用掉?|抓|留)?$/, LEAD = /^(?:和|跟|還有|以及|再|然後|要|想|把|將|去)+(?=.{2})/;
const take = (box, re) => { const m = re.exec(box.s); if (m) box.s = `${box.s.slice(0, m.index)} ${box.s.slice(m.index + m[0].length)}`; return m; };
function readPiece(seg, c) {
  const box = { s: seg }, cap = take(box, CAP), all = take(box, SUM), times = TIMES.exec(box.s) && take(box, TIMES), pieces = !times && PIECES.exec(box.s), each = take(box, EACH), one = !each && take(box, ANY);
  const when = parseWhen(box.s, c), d = parseSchedule(box.s, c).items[0], due = when?.date && (when.deadline || d?.due || DUE.test(box.s)) ? when.date : null, title = (d?.title || '').replace(LEAD, '').replace(/[的，,、\s]+$/, '').replace(ABOUT, '').trim();
  return { title, due, times: times ? num(times[1]) : 1, parts: pieces ? { n: num(pieces[1]), unit: pieces[2] } : null, len: lengthIn(each?.[2] || one?.[0] || ''), each: each?.[1] || null, sum: all && lengthIn(all[1]), cap: cap && lengthIn(cap[1]) };
}
/** 多久、幾次可以分開說（「運動三次，每次一小時」）：後面補的那一段併回前一件 */
function join(x, p) { if (p.times > 1) x.times = p.times; if (p.len) Object.assign(x, { len: p.len, each: p.each }); if (p.sum) x.sum = p.sum; if (p.cap) x.cap = p.cap; return x; }
// 「三次每次兩小時」是三個時段；「讀三章、每章兩小時」是一件六小時的事
function spread(x) {
  const some = x.parts && x.each === x.parts.unit ? x.parts.n : 1, minutes = x.sum ? Math.round(x.sum / x.times) : x.len ? x.len * some : null, cap = x.cap || (some > 1 ? x.len : null);
  return Array.from({ length: Math.min(14, x.times) }, () => ({ title: x.title, minutes, ...(x.due && { deadline: x.due }), ...(cap && { maxBlock: cap }) }));
}
// 「國文四小時英文三小時」中間沒有標點：每說完一個多久就是一件
const cutAfterLength = (seg) => { const l = []; let from = 0; for (const m of seg.matchAll(new RegExp(LONG, 'g'))) { const end = m.index + m[0].length; if (/^\s*[^\s前內，,]{2}/.test(seg.slice(end)) && ANY.test(seg.slice(end))) { l.push(seg.slice(from, end)); from = end; } } return [...l, seg.slice(from)]; };

/** 一句話 → { items: [{ title, minutes, deadline?, maxBlock? }], from, to }。minutes 是 null 表示沒說要多久 */
export function readWork(text, c) {
  const { rest, span } = pullSpan(String(text).trim().replace(/[。.!！~～]+$/, '').replace(HEAD, ''), c), body = rest.replace(HEAD, '').replace(INTO, ' '), list = []; let lead = null;
  for (const seg of body.split(/[、，,；;。\n：:]+/).flatMap(cutAfterLength).map((s) => s.trim())) {
    if (!seg || ONLY_ASK.test(seg)) continue; const p = readPiece(seg, c), last = list.at(-1);
    if (p.title) { list.push(p); if (p.due && list.length === 1 && parseWhen(seg, c)?.span?.[0] === 0) lead = p.due; continue; }
    if (last) join(last, p); if (p.due) { if (last) list.forEach((x) => { x.due ||= p.due; }); else lead = p.due; }      // 「A、B，週五前」是兩件都要；一開頭就說的，後面每一件都算
  }
  const timed = (x) => x.len || x.sum || x.times > 1, some = list.some(timed), real = list.map((x) => (some || timed(x) ? x : { ...x, title: x.title.replace(HEADING, '') })).filter((x) => x.title.length > 1 && (timed(x) || !some || !(HEADING.test(x.title) || TOPIC.test(x.title))));
  return { items: real.flatMap((x) => spread({ ...x, due: x.due || lead })), from: span?.from || null, to: span?.to || null };
}
