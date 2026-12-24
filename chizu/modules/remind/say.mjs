// 聽懂跟鬧鐘、提醒有關的話。這裡只看句子，不讀資料；要對到哪一個鬧鐘由 tools.mjs 去找。
import { parseWhen } from '../../nl/index.mjs';
import { WEEKEND, WORKDAYS, EVERYDAY, tidyDays } from './logic.mjs';

const W = '(?:週|周|星期|禮拜)', D = '[一二三四五六日天]', CLOCK = '(?!\\s*[點点時十:：半月])';
const ALARM = /鬧鐘|鬧鈴/, WAKE = /(?:叫|喊|挖)我(?:起床|起來|起身|醒來?)|(?:叫醒|搖醒|喚醒|挖醒)我/, OFF = /關掉|關閉|停用|取消|停掉|(?:不要|不用|別|不必)(?:再)?(?:響|叫我|開)/, ON = /打開|開啟|啟用|恢復|重新開/, DROP = /刪掉|刪除|移除|拿掉|砍掉/;
const ASK = /[?？]|嗎$|幾點|哪些|哪個|有沒有|什麼時候|多少|幾個|怎麼|為什麼|如何/, TALK = /^(?:寫|記|記錄|記下|畫|翻譯|整理|搜尋|找|查)|昨|前天|剛剛|剛才|了一個|很吵|好吵|故事|文章|日記|筆記/;
const POLITE = /^(?:請|麻煩|拜託)?(?:你|芝芝)?(?:幫我|替我|給我)?/;

/** 「平日」「每週一三五」「週一到週五」→ [1–7]；「這個週末」是那一次，不算重複 */
export function daysIn(s) {
  if (/每天|每日|天天|每一天|每個早上|每晚/.test(s)) return EVERYDAY; if (/平日|平常日|工作日|上班日|上學日|週間/.test(s)) return WORKDAYS;
  if (new RegExp(`每個?${W}末|假日|^(?!.*(?:這|下)個?${W}末).*${W}末`).test(s)) return WEEKEND;
  const n = (c) => '一二三四五六日天'.indexOf(c) % 7 === 0 && c === '天' ? 7 : '一二三四五六日'.indexOf(c) + 1 || 7, span = new RegExp(`(${W})(${D})(?:到|至|~|～|-)${W}?(${D})${CLOCK}`).exec(s);
  if (span) { const a = n(span[2]), b = n(span[3]), out = []; for (let d = a; out.length < 7; d = (d % 7) + 1) { out.push(d); if (d === b) break; } return tidyDays(out); }
  const list = new RegExp(`(每個?)?${W}(${D}${CLOCK}(?:[、,，和跟及]?${W}?${D}${CLOCK})*)`).exec(s); if (!list) return [];
  const got = tidyDays([...list[2]].filter((c) => /[一二三四五六日天]/.test(c)).map(n)); return list[1] || got.length > 1 ? got : [];
}
/** 話裡的時間 → { time, date?, days, fuzzy }；沒說早晚的，四點到十一點當早上 */
export function whenIn(s, ctx) {
  const days = daysIn(s), w = parseWhen(s, ctx); let time = w?.time || null;
  if (time && !/早|上午|凌晨|清晨|中午|午|傍晚|晚|半夜|夜|睡前|小時後|分鐘後|後|am|pm|\d\d:\d\d/i.test(s)) { const [h, m] = time.split(':').map(Number), am = h % 12; if (am >= 4) time = `${String(am).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }
  // 只說幾點就排下一次；說了哪一天、幾分鐘後的才記日子
  const dated = /今|明|後天|大後|下週|下周|下星期|下禮拜|這週|這周|月|號|\d+[/.-]\d+|後|週|周|星期|禮拜/.test(s); return { time, days, date: !days.length && dated && w?.date ? w.date : null, suggest: w?.fuzzy?.suggest || null };
}
const TIMES = [['早上 6:00', '06:00'], ['早上 6:30', '06:30'], ['早上 7:00', '07:00'], ['早上 7:30', '07:30'], ['早上 8:00', '08:00']].map(([label, value]) => ({ label, value }));
// 名稱：把時間、設定、鬧鐘這些字拿掉，剩下的就是它叫什麼
function titleIn(s, ctx) {
  const named = /(?:叫做|名稱(?:是|叫)?|標題(?:是)?|名字(?:是|叫)?|提醒我|叫我)\s*[「『]?([^，,。「」『』]{1,20}?)[」』]?$/.exec(s.replace(WAKE, '')); if (named && !ALARM.test(named[1])) return named[1].trim();
  if (WAKE.test(s)) return '起床';
  const w = parseWhen(s, ctx), cut = w?.span ? s.slice(0, w.span[0]) + s.slice(w.span[1]) : s;
  return cut.replace(POLITE, '').replace(new RegExp(`每個?${W}${D}?末?|每天|每日|平日|假日|工作日|上班日|${W}末|${W}${D}(?:[、,，和跟到至]?${W}?${D})*|早上|上午|中午|下午|晚上|明天|今天`, 'g'), '').replace(/^(?:把)?(?:再)?(?:設定?|新增|加|開|訂|定|建立|弄|來|調)(?:好|上)?(?:一?個|一下)?/, '').replace(/[的個]*(?:起床)?(?:鬧鐘|鬧鈴).*$/, (m) => (/起床/.test(m) ? '起床' : '')).replace(/^[的，,\s]+|[的，,\s]+$/g, '').slice(0, 20);
}
export function matchSet(text, ctx) {
  const s = text.trim().replace(/[。！!～~]+$/, ''); if (s.length > 60 || ASK.test(s) || TALK.test(s) || OFF.test(s) || DROP.test(s) || /改|延後|提早|提前|調到|調成/.test(s)) return null;
  const wake = WAKE.test(s), make = ALARM.test(s) && (/設|新增|加|開|訂|定|建立|弄|來個|來一個|幫我|要/.test(s) || /鬧鐘$|鬧鈴$|^鬧鐘/.test(s)); if (!wake && !make) return null;
  const { time, date, days, suggest } = whenIn(s, ctx), title = titleIn(s, ctx), args = { ...(time && { time }), ...(date && { date }), ...(days.length && { days }), ...(title && { title }) };
  if (!time && !wake && !/設|新增|加|開一|訂|定|建立|弄|來個|來一個/.test(s)) return null;                         // 只說「鬧鐘」：打開那一頁就好
  return { args, score: 0.975, ...(!time && { ask: [{ field: 'time', text: '幾點響？', type: 'time', options: suggest?.length && !wake ? suggest : TIMES }] }) };
}
// 說的是哪一個鬧鐘：幾點、叫什麼
const ref = (s, ctx) => { const w = whenIn(s, ctx), name = s.replace(POLITE, '').replace(/^把/, '').replace(new RegExp(`(?:${OFF.source}|${ON.source}|${DROP.source}|了|掉)`, 'g'), '').replace(/(?:的)?(?:鬧鐘|鬧鈴).*$/, '').replace(/早上|上午|下午|晚上|明天|今天|明早|所有的?|全部的?|那個|我的|[\d:：]+|[一二兩三四五六七八九十]+點(?:半|[一二三四五六七八九十]+分?)?|點|半|的|每天|平日|週末/g, '').trim(); return { ...(w.time ? { which: w.time } : name && name.length <= 12 ? { which: name } : {}), ...(/所有|全部|每一個/.test(s) && { which: 'all' }) }; };
export function matchToggle(text, ctx) {
  const s = text.trim().replace(/[。！!]+$/, ''); if (s.length > 40 || ASK.test(s) || TALK.test(s) || DROP.test(s)) return null; const wake = WAKE.test(s), off = OFF.test(s) || (wake && /不要|不用|別|不必/.test(s)), on = !off && ON.test(s); if ((!ALARM.test(s) && !(wake && off)) || (!off && !on)) return null;
  const once = off && /明天|明早|今天|這次|下一?次|後天/.test(s); return { args: { on, ...ref(s.replace(WAKE, ''), ctx), ...(once && { once: true }) }, score: 0.98 };
}
export function matchDrop(text, ctx) { const s = text.trim().replace(/[。！!]+$/, ''); return s.length <= 40 && ALARM.test(s) && DROP.test(s) && !ASK.test(s) ? { args: ref(s, ctx), score: 0.98 } : null; }
export function matchChange(text, ctx) {
  const s = text.trim().replace(/[。！!]+$/, ''), m = /^(?:幫我)?(?:把)?(.*?(?:鬧鐘|鬧鈴))(?:的時間)?(?:改|調|換)(?:到|成|為|在)?(.+)$/.exec(s); if (!m || ASK.test(s)) return null;
  const to = whenIn(m[2], ctx), name = !to.time && !to.days.length ? /^叫?(.{1,20})$/.exec(m[2])?.[1] : ''; if (!to.time && !to.days.length && !name) return null;
  return { args: { ...ref(m[1], ctx), ...(to.time && { time: to.time }), ...(to.date && { date: to.date }), ...(to.days.length && { days: to.days }), ...(name && { title: name }) }, score: 0.98 };
}
export function matchAlarms(text) { return /^(?:我(?:有|設了|開了)?|目前(?:有)?|現在(?:有)?|明天(?:有)?|今天(?:有)?|列出|看(?:一下)?|顯示)?(?:設了|有)?(?:哪些|什麼|幾個|多少個?|幾點的?|所有的?|全部的?|的)鬧鐘|鬧鐘(?:有哪些|有幾個|設了?幾點|幾點響?|設在幾點|是幾點)|(?:下一個|最近的?)鬧鐘|明天(?:早上)?幾點(?:會)?叫我/.test(text.trim()) && !/關|刪|設一?個|新增|改|取消|吵|聲|響了|忘/.test(text) ? { args: {}, score: 0.96 } : null; }

// ---------- 接下來的提醒 ----------
export function matchReminders(text) {
  const s = text.trim().replace(/[。？?！!]+$/, ''); if (/提醒我|幫我提醒/.test(s) && !/會提醒我|要提醒我(?:什麼|哪些)|提醒我(?:什麼|哪些)/.test(s)) return null;
  const day = /今天|今晚|等一下|待會|等等/.test(s) ? 'today' : /明天/.test(s) ? 'tomorrow' : '', hit = /(?:有|還有|設了?|排了?)(?:哪些|什麼|幾個|多少個?)(?:的)?(?:.{0,6})提醒|(?:哪些|什麼)提醒|提醒(?:有哪些|清單|列表|有什麼)|(?:會|要)提醒我(?:什麼|哪些)|^(?:看|列出|顯示|打開)?(?:一下)?(?:我(?:的)?|接下來的?|今天的?|明天的?|所有的?|全部的?|下一個)提醒$/.test(s); return hit ? { args: day ? { day } : {}, score: 0.93 } : null;
}
const WHAT = '(?:下一個|接下來的?|等一下的?|待會的?|這次的?)?', SOME = '([^，,。]{0,16}?)';
export function matchSkip(text) {
  const s = text.trim().replace(/[。！!]+$/, ''), m = new RegExp(`^(?:跳過|略過)${WHAT}${SOME}(?:的)?提醒$`).exec(s) || new RegExp(`^(?:把)?${WHAT}${SOME}(?:的)?提醒(?:這次|這一次)?(?:先)?(?:不要|不用|跳過|略過|別)(?:響|了|提醒)*$`).exec(s); if (!m || !/跳過|略過|下一個|這次|這一次|等一下|待會/.test(s)) return null;
  return { args: m[1] ? { what: m[1].replace(/的$/, '') } : {}, score: 0.95 };
}
export function matchDelay(text, ctx) {
  const s = text.trim().replace(/[。！!]+$/, ''), m = new RegExp(`^(?:幫我)?(?:把)?${WHAT}${SOME}(?:的)?提醒(?:延後?|晚|往後|延遲|改到?|改成)(.+)$`).exec(s); if (!m || ASK.test(s)) return null;
  const w = parseWhen(m[2], ctx), what = m[1] ? { what: m[1].replace(/的$/, '') } : {}; if (w?.durationMin) return { args: { ...what, minutes: w.durationMin }, score: 0.95 };
  return w?.time ? { args: { ...what, to: `${w.date} ${w.time}` }, score: 0.95 } : null;
}

// ---------- 先安靜、恢復 ----------
const REST = /^(?:我)?(?:今天|這幾天|這兩天|現在|最近|待會|等一下)?(?:想|要|需要|只想)?(?:好好)?(?:休息|放假|休假|放空|靜一靜|專心|睡覺|補眠|出國|旅行|旅遊|開會|上課|考試|很累|好累|累了)(?:一下|一天)?(?:了|中)?[，,、\s]+/;
const TIME_BITS = new RegExp(`(?:直?到|至)[^，,。]{1,12}?(?:之前|以前|為止)|(?:直?到|至)?(?:今天|今晚|今日|明天|後天|整天|一整天|晚上|早上|上午|中午|下午|傍晚|這幾天|這個?${W}末?|本${W}|下?個?${W}${D}?末?|整個?${W}|假日)|(?:直?到|至)[^，,。]{1,12}?(?:之前|以前|為止|前|再)|(?:直?到|至)[^，,。都]{1,10}都|(?:這|接下來|接著|未來|之後)(?:的)?\\s*(?:\\d+|[一二兩三四五六七])\\s*(?:天|日)|(?:接下來|這)?(?:的)?\\s*(?:\\d+(?:\\.\\d+)?|[半一二兩三四五六七八九十]+)\\s*個?半?(?:小時|鐘頭|分鐘)半?(?:之內|以內|內)?|\\d{1,2}[/:：]\\d{1,2}|[\\d一二兩三四五六七八九十]+點半?`, 'g');
const HUSH = /^(?:請|麻煩|拜託)?(?:你|芝芝)?(?:幫我)?(?:先|暫時|都|全部|一律|就)*(?:(?:不要|別|不用|停止|暫停|關掉|關閉|停掉|先停)(?:再|一直)?(?:提醒|通知|吵|打擾|煩|叫)(?:我)?|(?:把)?(?:所有的?|全部的?)?(?:提醒|通知)(?:先)?(?:都|全部)?(?:暫停|關掉|停掉|停|關|少一點|少一些|減少)(?:一下)?|(?:提醒|通知|吵)(?:我)?(?:少一點|少一些|別那麼多|不要那麼多|不要太多)|少(?:提醒|通知|吵)(?:我)?(?:一點|一些)?|只(?:留|要|收)(?:下)?(?:重要|急|要緊)的(?:提醒|通知)?|安靜(?:一下|一點|到|模式)?|(?:開|打開|開啟|進入)?(?:勿擾|靜音|免打擾)(?:模式)?|讓我靜一靜|不要吵)(?:一下|一會兒?|一陣子)?(?:了|吧|喔|哦|好嗎|好了|嗎|啦)*$/;
const WAKE_UP = /^(?:請|麻煩)?(?:你|芝芝)?(?:幫我)?(?:可以)?(?:(?:恢復|重新(?:開始|打開)|繼續|開始|打開|取消暫停|解除暫停|不用再?暫停|照常)(?:我的|所有的?)?(?:提醒|通知)(?:我)?|(?:提醒|通知)(?:我)?(?:恢復|照常|打開|重新開始)|(?:結束|關掉|解除|取消)(?:勿擾|安靜|靜音|免打擾)(?:模式)?|可以(?:再|繼續)?(?:提醒|吵)我)(?:了|吧|啦)*$/;
/** 「今天想休息，暫停提醒」「這兩天先不要提醒我」「安靜到下午三點」。後面接著一件事的（不要提醒我喝水）不是這個 */
export function matchPause(text) {
  const s = text.trim().replace(/[。！!～~]+$/, ''); if (s.length > 40) return null; const why = REST.exec(s)?.[0] || '', core = s.slice(why.length).replace(/[\s，,、]+/g, ''), times = (x) => (x.match(TIME_BITS) || []).join('');
  if (WAKE_UP.test(core)) return { args: { off: true }, score: 0.96 };
  // 「提醒少一點」的一點不是時間，所以整句先比一次，比不中再把時間拿掉
  const whole = HUSH.test(core), time = times(why) + (whole ? '' : times(core)); if (!whole && !HUSH.test(core.replace(TIME_BITS, ''))) return null; if (/^安靜$/.test(core)) return null;
  const till = /(?:直?到|至)[^，,。]{1,14}/.exec(whole ? why : s)?.[0]; return { args: { ...(time && { until: /都/.test(time) ? time : till || time }) }, score: 0.96 };
}
export function matchExport(text) { return /(?:匯出|加進|加到|存到|放進|同步到)(?:手機|行事曆|手機的?行事曆).{0,6}(?:鬧鐘|提醒)|(?:鬧鐘|提醒).{0,4}(?:匯出|加進|加到|存到|放進|同步到)(?:成|到)?(?:手機|行事曆|\.?ics)/i.test(text) ? { args: { ...(/提醒/.test(text) && { reminders: true }) }, score: 0.95 } : null; }
