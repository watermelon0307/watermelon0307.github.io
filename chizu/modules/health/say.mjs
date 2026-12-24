// 沒有模型時也聽得懂的說法。很確定才回答，猜不準就回 null 讓別的工具接手。
// 「喝了一杯水」是紀錄；「提醒我喝水」「喝了多少」「明天七點起床」都不是。
import { chineseNumber, parseWhen } from '../../nl/index.mjs';
import { addDays, dateOf } from '../../core/time.mjs';

const N = '(?:\\d[\\d,]*(?:\\.\\d+)?|[零〇一二兩三四五六七八九十百千萬半]+)', num = (s) => (s == null || s === '' ? null : chineseNumber(String(s).replace(/,/g, '')));
const clean = (t) => String(t).trim().replace(/[。！!~～\s]+$/, '').replace(/^(?:芝芝|請|麻煩|幫我|幫忙|我要|我想|記錄一下|記一下|記錄|紀錄|記下)+[，,、：:\s]*/, '');
const ASKING = /[?？]|多少|幾點|幾次|幾杯|幾小時|多久|哪天|什麼|怎樣|怎麼樣|如何|[嗎呢]$/, LATER = /提醒|記得|要不要|每天|每晚|每小時|每隔|應該|打算|明天|後天|下週|下個月|等一下|待會/;
const past = (t) => !ASKING.test(t) && !LATER.test(t);
// 這裡只記自己的。「幫咪咪記體重」「媽媽血壓 140/90」說的是別人，記進來會把自己的紀錄弄亂。
// ctx.others：養的寵物和通訊錄裡的人（late.mjs 給的）；「跟媽媽散步 30 分鐘」還是自己的事
export const KIN = '老爸|老媽|爸媽|爸比|媽咪|把拔|馬麻|阿爸|阿母|爸爸?|媽媽?|父親|母親|爺爺|奶奶|阿公|阿嬤|阿媽|外公|外婆|岳父|岳母|公公|婆婆|老公|老婆|先生|太太|另一半|兒子|女兒|小孩|孩子|寶寶|寶貝|外孫女?|孫子|孫女|阿姨|姨媽|姨丈|舅舅|舅媽|叔叔|嬸嬸|伯伯|伯父|伯母|阿伯|姑姑|姑媽|姑丈|堂[哥弟姊姐妹]|表[哥弟姊姐妹]|嫂嫂|大嫂|姊夫|姐夫|妹夫|女婿|媳婦|弟弟?|妹妹?|哥哥?|姊姊?|姐姐?|男朋?友|女朋?友|室友|同事|同學|朋友|老闆|主管|老師|學生|鄰居|房東|客戶|病人|狗狗?|貓貓?|貓咪|毛孩|兔子|[他她牠]們?';
const WHEN_WORD = '(?:今天|昨天|前天|剛剛?|剛才|早上|中午|下午|晚上|昨晚|今早|睡前|飯後|飯前)*';
export function forOthers(text, ctx) {
  const t = String(text).trim(), names = (ctx?.others || []).filter((n) => n && t.includes(n)), who = [...names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), KIN].join('|');
  return /^(?:請|麻煩)?(?:幫|替)(?!我|忙|自己)/.test(t) || new RegExp(`^(?:請|麻煩|幫我|幫|替|給|記錄?一下|記錄|紀錄|記下?|量)*${WHEN_WORD}(?:我(?:家|們家)?的?)?(?:${who})(?!說|叫|要我|陪|帶)|(?:提醒|叫|通知)(?:${who})`).test(t);
}
const dayIn = (t, ctx) => { const d = dateOf(ctx.now), k = /前天/.test(t) ? -2 : /昨天|昨日/.test(t) ? -1 : 0; if (k) return addDays(d, k); const m = /(?:^|\D)(\d{1,2})[/月](\d{1,2})(?!\d)/.exec(t); if (!m || +m[1] > 12 || +m[2] > 31 || !+m[1] || !+m[2]) return d; const y = +d.slice(0, 4), s = (n) => String(n).padStart(2, '0'), v = `${y}-${s(m[1])}-${s(m[2])}`; return v > d ? `${y - 1}${v.slice(4)}` : v; };

// ---------- 喝水 ----------
const OTHER = /咖啡|茶|酒|奶|果汁|可樂|湯|飲料|豆漿|汽水|藥/;
// 這一條分數高到會直接記下去，所以整句只能是「（什麼時候）（我）喝了（多少）水」。
// 多出別的字就不是剛喝了一杯：「今天都沒喝水」「想喝水」「醫生說要多喝水」「喝水很重要」「喝了很多水」
const AMOUNT = `(${N})\\s*(cc|c\\.c\\.|ml|毫升|公升|升|l(?![a-z])|大?小?杯|瓶|壺|罐|口)`;
const W_DONE = /喝(?:了|完|掉|光|過)|補(?:了|過|充了|充過)|灌了|了$/;
const W_WORDS = /今天|今早|昨天|昨日|昨晚|前天|剛剛|剛才|剛|起床後?|早上|上午|中午|下午|傍晚|晚上|半夜|睡前|飯前|飯後|運動[完後]|到現在|目前|總共|一共|已經|又|也|大概|大約|差不多|左右|喝完|喝掉|喝光|喝過|喝|補充|補|灌|白開水|溫開水|開水|溫水|冰水|熱水|冷水|礦泉水|水分|水|我|的|了|過/g;
// clean() 會把開頭的「我要、我想」拿掉，「我想喝水了」就剩「喝水了」。想喝、要喝、該喝都還沒喝，所以拿原句看；
// 「我要記錄喝水 300cc」「我想記一下剛剛喝了兩杯水」的要、想是要芝芝記，照常接
const W_WANT = /^(?:我|人家)?(?:現在|突然|真的|又|也)?(?:好|很|超|有點|只|正)?(?:想要?|要|該|得|應該|需要|必須|打算|準備|可以)(?!記|紀錄|登記|補記|補登)/;
export function water(text, ctx) {
  const t = clean(text); if (t.length > 30 || !past(t) || OTHER.test(t) || forOthers(text, ctx)) return null;
  if (W_WANT.test(String(text).trim().replace(/^(?:芝芝|請|麻煩|幫我|幫忙)+[，,、：:\s]*/, ''))) return null;
  // 在說喝水這件事，不是剛喝了一杯
  if (/習慣|問卷|表單|報告|計畫|目標|紀錄|應用|app|提醒|時間|挑戰|知識|好處|文章|清單|圖$|圖表|(?:做|建立?|設計?|畫|寫|列|查|看|分析|統計|產生)(?:一|個|份|張|看|出)/i.test(t) && !/喝了|喝完/.test(t)) return null;
  const has = /水/.test(t), all = [...t.matchAll(new RegExp(AMOUNT, 'gi'))], a = all.find((m) => /cc|c\.c\.|ml|毫升|升|^l$/i.test(m[2])) || all[0], did = /喝|補|灌/.test(t) || /^水/.test(t);
  // 要嘛說了「喝了、喝完」，要嘛是「水 300cc」這種只有量的記法；「喝水」「喝一杯水」可能是等一下要做的事
  if (!did || (!has && !a) || !(W_DONE.test(t) || (a && /cc|c\.c\.|ml|毫升|升|^l$/i.test(a[2])) || (a && /^水/.test(t)))) return null; if (/水費|水果|水電|水族|墨水|香水/.test(t)) return null;
  const at = /[點:：]/.test(t) ? timeIn(t)[0] : null, left = t.replace(new RegExp(AMOUNT, 'gi'), ' ').replace(TIME, ' ').replace(/\d{1,2}[/月]\d{1,2}[日號]?/, ' ').replace(W_WORDS, '').replace(/[\s，,、。.]/g, ''); if (left) return null;
  const args = {}, d = dayIn(t, ctx), n = num(a?.[1]) ?? 1, u = (a?.[2] || '').toLowerCase(); if (d !== dateOf(ctx.now)) args.date = d;
  if (at) args.time = hhmm(at, 'day');
  if (/cc|c\.c\.|ml|毫升/.test(u)) args.ml = n; else if (/升|^l$/.test(u)) args.ml = n * 1000; else if (/口/.test(u)) args.ml = 50; else if (/瓶|壺|罐/.test(u)) return { args, score: 0.95, ask: [{ field: 'ml', text: `那一${u}大概多少？`, options: [500, 600, 1000].map((v) => ({ label: v + ' ml', value: v })) }] }; else args.cups = n;
  return { args, score: 0.95 };
}

// ---------- 睡眠 ----------
const PART = '凌晨|半夜|深夜|清晨|早上|今早|上午|中午|下午|傍晚|晚上|昨晚|昨天晚上';
const TIME = new RegExp(`(${PART})?\\s*(\\d{1,2}|[一二三四五六七八九十兩]{1,3})\\s*(?:[:：](\\d{2})|點\\s*(半|[一二三四五六七八九十\\d]{1,3}分?)?)`, 'g');
function timeIn(t) { return [...t.matchAll(TIME)].map((m) => ({ i: m.index, len: m[0].length, part: m[1] || '', h: num(m[2]), m: m[3] ? +m[3] : m[4] === '半' ? 30 : num((m[4] || '').replace('分', '')) || 0 })).filter((x) => x.h <= 24 && x.m < 60); }
function hhmm({ part, h, m }, role) {
  if (/下午|傍晚/.test(part) || (/中午/.test(part) && h < 6) || (/晚|深夜/.test(part) && h > 5)) h = h < 12 ? h + 12 : /晚|深夜/.test(part) ? 24 : h;
  else if (role === 'start' && !part && h > 5 && h <= 12) h += 12;                    // 「十一點睡」是晚上；「一點睡」是凌晨
  else if (/凌晨|半夜/.test(part) && h === 12) h = 0;
  return `${String(h % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
export function sleep(text, ctx) {
  const t = clean(text); if (t.length > 60 || !/睡|醒|失眠|起床/.test(t) || !past(t) || /睡前|睡衣|睡袋|想睡/.test(t) || (/最近|這陣子|這幾天|一直|老是|總是|常常|經常/.test(t) && !/\d|[一二兩三四五六七八九十]\s*(?:點|個|小時)/.test(t)) || forOthers(text, ctx)) return null;   // 「最近一直失眠」是在說心情，不是昨晚的紀錄
  const args = {}, nap = /午睡|小睡|補眠|瞇了|打盹/.test(t), date = dayIn(nap ? t : t.replace(/昨天晚上|昨晚|昨夜|昨天(?!.{0,2}(?:早上|上午|清晨).{0,8}(?:醒|起))/g, ''), ctx), long = new RegExp(`(${N})\\s*(?:個)?(半)?\\s*(分鐘|分|小時|鐘頭)(半)?`).exec(t), len = long ? Math.round((num(long[1]) + (long[2] || long[4] ? 0.5 : 0)) * (/分/.test(long[3]) ? 1 : 60)) : null;
  if (nap) return { args: { nap: len || 30, ...(date !== dateOf(ctx.now) && { date }) }, score: len ? 0.95 : 0.9, ask: len ? null : [{ field: 'nap', text: '大概睡了多久？', options: [20, 30, 60, 90].map((v) => ({ label: v + ' 分鐘', value: v })) }] };
  const bad = /睡(?:得)?(?:很|超|有點)?(?:不好|不太好|很差|差|不著|不安穩)|沒睡好|失眠|睡不好/.test(t), good = !bad && /睡(?:得)?(?:很|蠻|滿|超|還|挺)?(?:好|不錯|香|沉|熟|飽)/.test(t), so = /睡(?:得)?(?:普通|還行|一般|還可以)/.test(t); if (bad || good || so) args.quality = bad ? 'bad' : good ? 'good' : 'ok';
  const w = new RegExp(`(?:醒|起來)(?:來|了)?\\s*(${N})\\s*次`).exec(t); if (w) args.wakes = num(w[1]);
  const list = timeIn(t), role = (x) => { const after = t.slice(x.i + x.len, x.i + x.len + 4), before = t.slice(Math.max(0, x.i - 3), x.i); return /到\s*$|醒來?\s*$/.test(before) || /^[才就]?(?:起|醒)/.test(after) ? 'end' : /^[才就多]?(?:睡|躺|上床|入睡)/.test(after) ? 'start' : null; };
  for (const x of list) { const r = role(x) || (args.start == null && list.length > 1 ? 'start' : args.end == null && args.start != null ? 'end' : /睡/.test(t) && !/醒|起床/.test(t) ? 'start' : 'end'); if (args[r] == null) args[r] = hhmm(x, r); }
  if (len && !(args.start && args.end)) args.minutes = len;
  if (date !== dateOf(ctx.now)) args.date = date; if (!Object.keys(args).some((k) => k !== 'date')) return null; if (!list.length && !args.minutes && !args.quality) return null;
  const ask = [], T = (l) => l.map((v) => ({ label: v, value: v })), known = args.start ? 1 : 0; if (args.minutes ? !args.end && !known : !args.end) ask.push({ field: 'end', text: '幾點醒的？', options: T(['06:30', '07:00', '07:30', '08:00', '09:00']) }); if (!args.minutes && !known) ask.unshift({ field: 'start', text: '大概幾點睡著的？', options: T(['22:30', '23:00', '23:30', '00:00', '01:00']) });
  return { args, score: 0.95, ask: ask.length ? ask : null };
}

// ---------- 週期 ----------
const P = '(?:生理期|月經|經期|大姨媽|mc)';
export function cycle(text, ctx) {
  const t = clean(text); if (t.length > 40 || !new RegExp(P + '|經痛', 'i').test(t) || !past(t) || /還沒|沒來|沒有來|延遲|遲到/.test(t) || forOthers(text, ctx)) return null;
  const date = dayIn(t, ctx), day = date !== dateOf(ctx.now) ? { date } : {}, at = (re) => new RegExp(P + re, 'i').test(t), args = { ...day };
  if (/經痛/.test(t)) args.symptoms = ['cramp']; const f = /量(?:很|比較|有點|偏)?(多|少|中等|普通)/.exec(t); if (f) args.flow = { 多: 'heavy', 少: 'light' }[f[1]] || 'medium';
  if (at('.{0,6}(?:結束|走了|沒了|乾淨|完了)')) args.what = 'end'; else if (at('.{0,4}(?:來了|來$|開始|第一天)') || /第一天/.test(t)) args.what = 'start'; else if (args.symptoms || args.flow) args.what = 'day'; else return null;
  return { args, score: 0.95 };
}

// ---------- 量測 ----------
const SPORT = '跑步|慢跑|散步|快走|走路|健走|游泳|瑜伽|瑜珈|重訓|騎車|騎腳踏車|單車|跳繩|健身|運動|打球|籃球|羽球|桌球|網球|爬山|登山|有氧|伸展|皮拉提斯|跳舞';
// 數值前面只能是「什麼時候、我、量了」這類字。多出一個稱謂、名字或別的話（阿姨血壓、老闆體重、目標體重），就不是自己剛量到的，不能直接記進來
const M_HEAD = /今天|今早|昨天|昨日|昨晚|前天|剛剛|剛才|剛|現在|目前|早上|上午|中午|下午|傍晚|晚上|半夜|睡前|飯前|飯後|空腹|(?:運動|跑步|跑完步|慢跑|健身|重訓|游泳|洗澡|洗完澡|起床|睡醒|吃飯|吃完飯|早餐|午餐|晚餐|上完廁所|下班|回家)(?:完|之後|以後|後|之前|前)?|有點|有些|好像|結果|還在|還是|又|量到|量了|量|測到|測了|測|記錄|紀錄|登記|記|我自己|自己|我|的|是|有/g;
const own = (head) => !head.replace(TIME, ' ').replace(/\d{1,2}[/月]\d{1,2}[日號]?/, ' ').replace(M_HEAD, '').replace(/[\s，,、:：]/g, '');
// 「血壓／體重…」到數值中間、數值後面也一樣要看：「體重目標 50 公斤」「體重要減到 50」「血壓藥 120/80」「量體重 55 的秤壞了」都有數字，但不是剛量到的。
// 中間只能是「是、有、量到、大概」這類字（「降到、剩」要句子後面有「了」才算已經發生）；後面只能是單位、「心率 N」、偏高偏低、什麼時候量的
const M_MID = /量出來|量到|量了|量|測出來|測到|測了|測|大概|大約|差不多|將近|超過|剛好|每分鐘|現在|目前|今天|約|快|是|有|為|[\s:：=，,]/g, M_MOVED = /^(?:又|已經|終於|總算)?(?:降到|掉到|升到|來到|變成|回到|胖到|瘦到|剩下?|破)$/;
const M_TAIL = /(?:心率|心跳|脈搏)\D{0,4}\d{2,3}\s*(?:下|bpm)?|mmhg|公斤|kg|台斤|斤|磅|lb|bpm|度c?|°c?|℃|下|步|(?:有點|有些|太|很|偏|過|略|稍微|還算|算)?(?:高|低|正常|標準|重|輕|胖|瘦|快|慢|燒|還好|不錯)|左右|上下|出頭|而已|多|了|喔|耶|啊|啦|欸/gi;
const plain = (mid, tail) => { const m = mid.replace(M_MID, ''); return (!m || (M_MOVED.test(m) && /了/.test(tail))) && !tail.replace(TIME, ' ').replace(/\d{1,2}[/月]\d{1,2}[日號]?/, ' ').replace(M_TAIL, '').replace(M_HEAD, '').replace(/[\s，,、。.:：]/g, ''); };
export function measure(text, ctx) {
  const t = clean(text); if (t.length > 50 || !past(t) || forOthers(text, ctx)) return null; const date = dayIn(t, ctx), day = date !== dateOf(ctx.now) ? { date } : {}; let m;
  if ((m = /血壓|體重|體溫|耳溫|額溫|發燒|燒到|心率|心跳|脈搏|走了?\D{0,4}?[\d零一二兩三四五六七八九十百千萬,]+\s*步|步數/.exec(t)) && !own(t.slice(0, m.index))) return null;
  // 每一種的第一格是關鍵字到數值中間的字；對上了但中間或後面有別的話，就整句不接（不往下猜成別種）
  const ok = (m) => plain(m[1], t.slice(m.index + m[0].length));
  if ((m = /血壓(\D{0,5}?)(\d{2,3})\s*(?:[/／,，、~比到-]|\s)\s*(\d{2,3})/.exec(t))) { if (!ok(m)) return null; const p = /(?:心率|心跳|脈搏)\D{0,4}(\d{2,3})/.exec(t); return { args: { type: 'bp', value: +m[2], value2: +m[3], ...(p && { pulse: +p[1] }), ...day }, score: 0.96 }; }
  if ((m = /體重(\D{0,5}?)(\d{1,3}(?:\.\d+)?)\s*(公斤|kg|台斤|斤|磅|lb)?/i.exec(t))) return ok(m) ? { args: { type: 'weight', value: +(+m[2] * ({ 台斤: 0.6, 斤: 0.6, 磅: 0.45359, lb: 0.45359 }[(m[3] || '').toLowerCase()] || 1)).toFixed(1), ...day }, score: 0.96 } : null;
  if ((m = /(?:體溫|耳溫|額溫|發燒到?|燒到)(\D{0,5}?)(\d{2}(?:\.\d+)?)/.exec(t))) return ok(m) ? { args: { type: 'temp', value: +m[2], ...day }, score: 0.96 } : null;
  if ((m = /(?:心率|心跳|脈搏)(\D{0,5}?)(\d{2,3})/.exec(t))) return ok(m) ? { args: { type: 'pulse', value: +m[2], ...day }, score: 0.95 } : null;
  if ((m = new RegExp(`(?:走了?|步數)(\\D{0,4}?)(${N})\\s*步`).exec(t)) || (m = /步數(\D{0,4}?)(\d[\d,]*)/.exec(t))) return ok(m) ? { args: { type: 'steps', value: num(m[2]), ...day }, score: 0.95 } : null;
  // 運動也可能是「習慣」裡的一項，分數放低，讓習慣先接
  if ((m = new RegExp(`(${SPORT})\\D{0,4}?(${N})\\s*(?:個)?(半)?\\s*(分鐘|分|小時|鐘頭)`).exec(t))) return { args: { type: 'sport', value: Math.round((num(m[2]) + (m[3] ? 0.5 : 0)) * (/分/.test(m[4]) ? 1 : 60)), note: m[1] === '運動' ? '' : m[1], ...day }, score: 0.62 };
  return null;
}

// ---------- 吃藥、問紀錄、看診 ----------
export function dose(text, ctx) { const t = clean(text); if (t.length > 24 || !past(t) || /還沒|忘記|忘了/.test(t) || forOthers(text, ctx)) return null; const m = /^(?:我)?(?:剛剛?|已經)?(?:吃|服)(?:過|了|完)*(.{0,12}?)藥了?$/.exec(t) || /^(.{0,12}?)藥(?:已經)?(?:吃|服)(?:了|過了|完了)$/.exec(t); if (!m) return null; const name = m[1].replace(/^(?:早上|中午|晚上|睡前|今天|的|過|了)+|的$/g, '').trim(); return { args: name ? { name } : {}, score: 0.93 }; }
export function summary(text, ctx) {
  const t = clean(text); if (t.length > 40 || LATER.test(t) || forOthers(text, ctx) || (!ASKING.test(t) && !/摘要|整理|看看|回顧|狀況/.test(t))) return null;
  const what = /喝/.test(t) && /水|杯|ml|多少/.test(t) ? 'water' : /睡/.test(t) ? 'sleep' : new RegExp(P, 'i').test(t) ? 'cycle' : /回診|看診|吃.{0,4}藥/.test(t) ? 'visits' : /體重/.test(t) ? 'weight' : /血壓/.test(t) ? 'bp' : /體溫/.test(t) ? 'temp' : /心率|心跳/.test(t) ? 'pulse' : /步數|走了?多少步|幾步/.test(t) ? 'steps' : /健康(?:紀錄|狀況|摘要)?/.test(t) ? 'all' : null; if (!what) return null;
  return { args: { what, days: /今天|昨晚|昨天/.test(t) ? 1 : /這週|這禮拜|最近一週/.test(t) ? 7 : /這個月|一個月/.test(t) ? 30 : 14 }, score: 0.92 };
}
// 「記下看診結果」「看診結果：血壓正常，三個月後回診」「看完醫生了，醫生說多休息」。只說「醫生說…」不接：不知道是不是剛看完診
const V_DONE = /^(?:剛剛?|今天|早上|下午)?(?:看完(?:醫生|醫師|診|牙醫?)|回診完|看診完|看過(?:醫生|醫師)|去看了(?:醫生|醫師))了?[，,：:\s]*(?:醫生|醫師|牙醫)?(?:說|交代|叮嚀)[：:，,\s]*(.{2,60})$/;
// 「看診結果出來了」「回診結果還沒出來」「看診結果下週才知道」是在說結果有沒有出來，不是醫生交代的話
const V_NOT_SAID = /^(?:已經|終於|都)?(?:還沒有?|尚未|沒有)?(?:出來|出爐|好|知道|拿到|收到)了?$|^(?:還沒|尚未|還要等|要等|還在等)|才(?:會)?(?:知道|出來|出爐|有)$/;
export function visitDone(text, ctx) {
  const t = clean(text); if (t.length > 80 || ASKING.test(t) || /提醒|記得|要不要|打算/.test(t)) return null;
  const m = /^(?:這次|今天|剛剛)?(?:的)?(?:看診|回診|門診|就診)(?:的)?結果[：:，,\s]*(.*)$/.exec(t) || V_DONE.exec(t); if (!m) return null;
  const said = m[1].trim(); if (V_NOT_SAID.test(said)) return null;
  const args = said ? { said } : {}, back = /([^，,。；;、]*?)(?:要)?(?:再)?(?:回診|複診|回來複查|回來追蹤)/.exec(said), w = back && back[1] && ctx?.now ? parseWhen(back[1], ctx) : null;
  if (w?.date && w.date > dateOf(ctx.now)) { args.next_date = w.date; if (w.time) args.next_time = w.time; }
  return { args, score: 0.88 };
}
export function visit(text, ctx) {
  const t = clean(text); if (t.length > 80 || !/看診|回診|看醫生|看牙|門診|就診|就醫/.test(t) || !/準備|整理|看診單|要問/.test(t)) return null;
  const w = parseWhen(t, ctx) || {}, c = /([\u4e00-\u9fff]{1,6}?科)(?!技)/.exec(t.replace(/準備|整理|幫我|明天|後天|的/g, ' ')), args = {}; if (w.date) args.date = w.date; if (w.time) args.time = w.time; if (c) args.name = c[1].replace(/^(?:看|去|回診)/, ''); else if (/看牙/.test(t)) args.name = '牙科';
  const q = /要問(?:醫生)?[：:，,\s]*(.+)$/.exec(t); if (q) args.questions = q[1].split(/[、；;]|，/).map((s) => s.trim()).filter(Boolean); return { args, score: 0.93 };
}
