// 從一句話裡讀出「什麼時候」。只在裝置上比對文字，不連網路、不問 AI；沒有 DOM，Node 也能跑。
//
//   when('星期六下午三點到五點一起開會', 說話的時間)
//     → { at, end, allDay, until, day, clock, part, guess, alt, repeat, title:'開會', place:'', text:'星期六下午三點到五點' } 或 null
//   plan(同樣的參數)   只有「像是兩個人在約事情」才回傳（聊天裡的提示用這個）
//
//   at／end 毫秒（這台裝置的時區）；allDay＝只說了哪一天；until＝連續好幾天的最後一天（零點）
//   guess＝沒說上午下午、是猜的，alt 是另一個可能；repeat＝'week'|'month'|'year'
//
// 規則的底子是聊天提醒用的那一套（index.app.js 的 R7）；這裡多收簡體、斜線日期、ISO、週末、節日、結束時間、時長，
// 並且把「昨天、上週、剛才、週一那天」這種過去的事擋掉。舊的 iPhone 不認得正規表示式的「後顧」，所以這裡不用。

const DAY = 864e5, HOUR = 36e5, MIN = 6e4;

// ---------- 字 ----------
// 一個字換一個字：位置不變，才能從原文把時間挖掉、剩下的當標題
const SAME = { 后: '後', 点: '點', 时: '時', 钟: '鐘', 鍾: '鐘', 号: '號', 礼: '禮', 两: '兩', 周: '週', 个: '個', 头: '頭', 见: '見', 会: '會', 这: '這', 约: '約', 饭: '飯', 电: '電', 开: '開', 为: '為', 么: '麼', 吗: '嗎', 几: '幾', 过: '過', 经: '經', 刚: '剛', 对: '對', 说: '說', 听: '聽', 间: '間', 节: '節', 圣: '聖', 诞: '誕', 里: '裡', 裏: '裡', 儿: '兒', 来: '來', 从: '從', 还: '還', 剧: '劇', 戏: '戲', 场: '場', 机: '機', 车: '車', 铁: '鐵', 课: '課', 发: '發', 烟: '煙', 视: '視', 讯: '訊', 频: '頻', 语: '語', 线: '線', 连: '連', 乐: '樂', 园: '園', 烧: '燒', 锅: '鍋', 门: '門', 楼: '樓', 问: '問', 试: '試', 赛: '賽', 动: '動', 联: '聯', 图: '圖', 馆: '館', 营: '營', 阳: '陽', 岁: '歲', 贺: '賀', 单: '單', 双: '雙', 劳: '勞', 万: '萬', 当: '當', 黄: '黃', 应: '應', 该: '該', 结: '結', 边: '邊', 记: '記', 觉: '覺', 医: '醫', 气: '氣', 热: '熱', 谁: '誰', 们: '們', 换: '換', 给: '給', '：': ':', '／': '/', '．': '.', '～': '~', '〜': '~', '－': '-', '–': '-', '—': '-', '﹣': '-', '（': '(', '）': ')', '，': ',', '！': '!', '？': '?', '　': ' ' };
const FOLD = new RegExp('[' + Object.keys(SAME).join('') + '０-９]', 'g');
export const fold = (s) => String(s || '').replace(FOLD, (c) => SAME[c] || String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).toLowerCase();

const DIGIT = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const N = '(?:\\d{1,2}|[零〇一二兩三四五六七八九十]{1,3})';
/** 十二、二十五、3 → 數字。「七八」這種約略的取前一個；不是數字回 NaN */
export function num(s) {
  if (/^\d+$/.test(s)) return +s;
  if (!s) return NaN;
  const i = s.indexOf('十');
  if (i >= 0) { const a = i ? DIGIT[s.slice(0, i)] : 1, b = s.length > i + 1 ? DIGIT[s.slice(i + 1)] : 0; return a == null || b == null ? NaN : a * 10 + b; }
  return DIGIT[s[0]] == null || (s.length > 1 && s[0] === '零') ? NaN : DIGIT[s[0]];
}
const amount = (s) => (s === '半' ? .5 : /^\d+\.\d+$/.test(s) ? +s : num(s));

const midnight = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d; };
const shift = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const real = (y, m, d) => { const x = new Date(y, m - 1, d); return m >= 1 && m <= 12 && x.getMonth() === m - 1 && x.getDate() === d ? x : null; };
/** 沒說哪一年：剛過去不到三個月的當成在講過去，其他就是明年 */
function soon(now, m, d) { const a = midnight(now), x = real(a.getFullYear(), m, d); if (!x) return { past: true }; if (x >= a) return { at: x }; return a - x < 90 * DAY ? { past: true } : { at: real(a.getFullYear() + 1, m, d), next: true }; }

// ---------- 節日 ----------
const FEAST = [['白色情人節', 3, 14], ['情人節', 2, 14], ['元旦', 1, 1], ['愚人節', 4, 1], ['勞動節', 5, 1], ['萬聖節', 10, 31], ['雙十一', 11, 11], ['雙十二', 12, 12], ['平安夜', 12, 24], ['聖誕節', 12, 25], ['聖誕', 12, 25], ['跨年夜', 12, 31], ['跨年', 12, 31]];
// 農曆的日子直接查表：瀏覽器自己的農曆在 2027、2030 年的正月初一會差一天
const YEARS = '260217 260619 260819 260925 261018 270206 270609 270808 270915 271008 280126 280528 280826 281003 281026 290213 290616 290816 290922 291016 300203 300605 300805 300912 301005 310123 310624 310824 311001 311024 320211 320612 320812 320919 321012 330131 330601 330801 330908 331001 340219 340620 340820 340927 341020 350208 350610 350810 350916 351009 360128 360530 360828 361004 361027'.split(' ').map((x) => new Date(2000 + +x.slice(0, 2), x.slice(2, 4) - 1, +x.slice(4)));
const MOON = [['除夕', 0, -1], ['年三十', 0, -1], ['大年夜', 0, -1], ['大年初一', 0, 0], ['初一', 0, 0], ['初二', 0, 1], ['初三', 0, 2], ['初四', 0, 3], ['初五', 0, 4], ['元宵', 0, 14], ['端午', 1, 0], ['七夕', 2, 0], ['中秋', 3, 0], ['重陽', 4, 0]];
const lunar = (now, k, plus) => { const a = midnight(now); for (let i = k; i < YEARS.length; i += 5) { const x = shift(YEARS[i], plus); if (x >= a) return x; } return null; };

// ---------- 日子 ----------
const WEEK = { 日: 0, 天: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 0 };
const EN = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const TAIL = '(?:[ ]*\\([ ]*(?:週|星期|禮拜)?(?:[一二三四五六日天]|mon|tue|wed|thu|fri|sat|sun)[a-z]*[ ]*\\))?';   // 12/26(六)
/** 這一週（從星期一算）的星期幾，再加幾週 */
const inWeek = (now, w, plus) => { const a = midnight(now); return shift(a, -((a.getDay() + 6) % 7) + plus * 7 + (w + 6) % 7); };
function weekday(now, how, w) {
  const a = midnight(now);
  if (/上/.test(how)) return { past: true };
  if (/下下/.test(how)) return { at: inWeek(now, w, 2) };
  if (/下|next/.test(how)) return { at: inWeek(now, w, 1) };
  if (/這|本|this/.test(how)) { const x = inWeek(now, w, 0); return x < a ? { past: true } : { at: x }; }
  return { at: shift(a, (w - a.getDay() + 7) % 7), week: true };
}
const DAYS = [
  // 過去：命中就是在講已經發生的事
  [new RegExp('大前天|前天|前日|前晚|昨天|昨日|昨晚|昨夜|昨兒|剛才|剛剛(?!好)|方才|上次|上回|上個?月(?:[ ]*' + N + '[ ]*[號日])?|去年|那天|當時|以前|之前|yesterday|last (?:night|week|month|year|time)|\\bago\\b'), () => ({ past: true })],
  [new RegExp('(20\\d{2})[ ]*[-/.年][ ]*(\\d{1,2})[ ]*[-/.月][ ]*(\\d{1,2})(?!\\d)[ ]*[日號]?' + TAIL + '(?:t(?=\\d))?'), (m) => { const x = real(+m[1], +m[2], +m[3]); return x ? { at: x } : { past: true }; }],
  [/大後天/, (m, now) => ({ at: shift(midnight(now), 3) })],
  [/後天|後日|後晚/, (m, now) => ({ at: shift(midnight(now), 2) })],
  [/明天|明日|明早|明晚|明晨|明兒|翌日|tomorrow|\btmrw?\b/, (m, now) => ({ at: shift(midnight(now), 1) })],
  [/今天|今日|今晚|今早|今夜|今晨|今兒|等下|待會兒?|等會兒?|\btoday\b|\btonight\b/, (m, now) => ({ at: midnight(now), today: true })],
  [new RegExp('(下下|下|這|本|上)[ ]*個?[ ]*月[ ]*的?[ ]*(' + N + ')[ ]*[號日]' + TAIL), (m, now) => { const a = new Date(now), k = { 下下: 2, 下: 1, 這: 0, 本: 0, 上: -1 }[m[1]], b = new Date(a.getFullYear(), a.getMonth() + k, 1), x = real(b.getFullYear(), b.getMonth() + 1, num(m[2])); return k < 0 || (x && x < midnight(now)) ? { past: true } : x && { at: x }; }],
  [new RegExp('(' + N + ')[ ]*月[ ]*(' + N + ')(?![個份次])[ ]*[日號]?' + TAIL), (m, now) => soon(now, num(m[1]), num(m[2]))],
  [new RegExp('(^|[^\\d/.:]|(?:^|\\D):)(1[0-2]|0?[1-9])/(3[01]|[12]\\d|0?[1-9])(?![\\d/%:])[ ]*[日號]?' + TAIL), (m, now) => soon(now, +m[2], +m[3]), 1],
  [new RegExp('(^|[^\\d/.:-]|(?:^|\\D):)(1[0-2]|0?[1-9])\\.(3[01]|[12]\\d|0[1-9])(?=[ ]*(?:[號日(]|週|星期|禮拜|早|上午|中午|下午|傍晚|晚|凌晨|' + N + '[ ]*點|\\d{1,2}:\\d{2}))[ ]*[日號]?' + TAIL), (m, now) => soon(now, +m[2], +m[3]), 1],
  [/(下下|下|這|本|上上|上)?[ ]*個?[ ]*(?:週|星期|禮拜)[ ]*末/, (m, now) => { const a = midnight(now), w = a.getDay(); if (/上/.test(m[1] || '')) return { past: true }; if (/下/.test(m[1] || '')) return { at: inWeek(now, 6, m[1].length), loose: true }; return { at: w === 0 ? a : shift(a, 6 - w), loose: true }; }],
  // 「週六日」「這個六日」：兩天一起；「十六日」「一月六日」是日期，不算
  [/(^|[^\d零〇一二兩三四五六七八九十月年第])(下下|下|這|本|上上|上)?[ ]*個?[ ]*(?:週|星期|禮拜)?[ ]*六[ ]*[、和跟]?[ ]*(?:週|星期|禮拜)?[ ]*日(?!出(?![門發海去遊國來])|[落期子本光前後])/, (m, now) => ({ ...weekday(now, m[2] || '', 6), pair: true }), 1],
  [/(再來週|來週|下週|今週|這週|本週|先週|上週)?[ ]*の?[ ]*([日月火水木金土])曜日?/, (m, now) => weekday(now, { 再: '下下', 來: '下', 下: '下', 今: '這', 這: '這', 本: '這', 先: '上', 上: '上' }[m[1]?.[0]] || '', '日月火水木金土'.indexOf(m[2]))],
  [/(下下|下|這|本|上上|上)?[ ]*(?:一)?個?[ ]*(?:週|星期|禮拜)[ ]*([一二三四五六日天]|[1-7](?![\d:點號.]))(?![次回遍趟個種]|天(?!氣)|[點]鐘?前)/, (m, now) => weekday(now, m[1] || '', WEEK[m[2]])],
  [/\b(next |this )?(sun|mon|tue|wed|thu|fri|sat)(?:day|sday|nesday|rsday|urday|s|r|rs)?\b/, (m, now) => weekday(now, m[1] || '', EN.indexOf(m[2]))],
  [new RegExp('\\b(' + MON.join('|') + ')[a-z]*\\.? (\\d{1,2})(?:st|nd|rd|th)?\\b'), (m, now) => soon(now, MON.indexOf(m[1]) + 1, +m[2])],
  [new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)? (' + MON.join('|') + ')[a-z]*\\b'), (m, now) => soon(now, MON.indexOf(m[2]) + 1, +m[1])],
  [new RegExp('(^|[^\\d零〇一二兩三四五六七八九十第/.:]|(?:^|\\D):)(' + N + ')[ ]*(號(?![線樓店館車碼機球桌門房位廳隊生院坑角攤櫃艙倉窗閘梯櫥]|出入?口|月[台臺]|公路|教室|會議室|航廈|登機|展[區館]|包廂|宿舍|寢室|選手|角色|病)|日(?![遊子報記常用本期前後內之出落光])(?!元))' + TAIL), (m, now) => { const n = num(m[2]), a = midnight(now); if (m[2] === '一' && m[3] === '日') return null; let x = real(a.getFullYear(), a.getMonth() + 1, n); if (x && x >= a) return { at: x }; const b = new Date(a.getFullYear(), a.getMonth() + 1, 1); x = real(b.getFullYear(), b.getMonth() + 1, n); return x && { at: x, rolled: true }; }, 1],
  [new RegExp('(' + N + ')[ ]*個?[ ]*(天|日|週|星期|禮拜|月)[ ]*(?:以|之)?後'), (m, now) => { const n = num(m[1]), a = midnight(now); if (!(n > 0)) return null; if (m[2] === '月') { const b = new Date(a.getFullYear(), a.getMonth() + n, 1), last = new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate(); return { at: new Date(b.getFullYear(), b.getMonth(), Math.min(a.getDate(), last)) }; } return { at: shift(a, m[2] === '天' || m[2] === '日' ? n : n * 7) }; }],
  ...FEAST.map(([w, m, d]) => [new RegExp(w), (x, now) => soon(now, m, d)]),
  ...MOON.map(([w, k, plus]) => [new RegExp(w), (x, now) => { const at = lunar(now, k, plus); return at && { at }; }])
];
/** 這句話裡所有講到日子的地方，照出現的先後。重疊的留先登記的（說得比較完整的） */
function daysIn(s, now) {
  const out = [];
  for (const [re, read, skip = 0] of DAYS) {
    const g = new RegExp(re.source, 'g'); let m;
    while ((m = g.exec(s))) {
      if (!m[0]) { g.lastIndex++; continue; }
      const from = m.index + (skip ? m[skip].length : 0), to = m.index + m[0].length;
      if (out.some((x) => from < x.to && x.from < to)) continue;
      const v = read(m, now); if (v) out.push({ ...v, from, to, word: s.slice(from, to) });
    }
  }
  out.sort((a, b) => a.from - b.from);
  out.forEach((x, i) => { if (out[i - 1]?.past && x.from - out[i - 1].to < 2) x.past = true; });   // 去年聖誕節
  return out.filter((x, i) => { const y = out[i - 1]; if (x.word !== '那天' || !y || x.from - y.to > 1) return true; if (y.next || y.rolled) y.past = true; if (y.past) return true; y.to = x.to; return false; });   // 星期六那天：還沒到的那一天；8/20 那天、20 號那天（都過了）：在講過去
}

// ---------- 一天裡的哪一段、幾點 ----------
const PARTS = [['dawn', /凌晨|清早?晨(?=[零〇一二兩三四][點:])/g], ['late', /大?半夜|深夜|午夜|midnight/g], ['morning', /清晨|早上|早晨|上午|午前|の朝|一大?早|大清早|[明今]早|[明今]晨|早(?=[ ]*(?:\d|[六七八九十])[ ]*(?:\d[ ]*)?(?:點|:))|\bmorning\b/g], ['noon', /中午|正午|\bnoon\b/g], ['afternoon', /下午(?!茶)|午後|\bafternoon\b/g], ['evening', /傍晚|黃昏|\bevening\b/g], ['night', /晚上|晚間|の夜|今晚|明晚|後晚|今夜|夜晚|夜裡|入夜|晚(?=[ ]*(?:\d|[六七八九十])[ ]*(?:\d[ ]*)?(?:點|:))|晚(?![點一餐飯會宴班安起到])|\btonight\b|\bnight\b/g]];
function partsIn(s) {
  const out = [];
  for (const [k, re] of PARTS) for (const m of s.matchAll(re)) {
    const from = m.index, to = from + m[0].length; if (out.some((x) => from < x.to && x.from < to)) continue;
    if (m[0] === '晚' && !/[一二三四五六日天號)]/.test(s[from - 1] || '') && !/^[ ]*(?:\d|[六七八九十])/.test(s.slice(to))) continue;   // 「六晚」算，「太晚」不算
    out.push({ part: k, from, to });
  }
  return out.sort((a, b) => a.from - b.from);
}
// 只說了吃哪一餐
const MEALS = [[/早餐|早飯/, 'morning', 8, 0], [/午餐|午飯|中餐|\blunch\b/, 'noon', 12, 0], [/下午茶/, 'afternoon', 15, 0], [/晚餐|晚飯|\bdinner\b/, 'evening', 18, 30], [/宵夜/, 'late', 22, 0]];
/** 只說了哪一段、沒說幾點：先放這個時間，確認的時候可以改 */
export const USUAL = { dawn: [5, 0], morning: [9, 0], noon: [12, 0], afternoon: [15, 0], evening: [18, 0], night: [19, 0], late: [23, 0] };

const NOT_CLOCK = /^[ ]*(?:建議|意見|原因|理由|水|鐘方向|看法|心得|說明|注意|要求|重點|點|以上的|公里|公斤|倍|%|元|塊|萬|億|度|折)/;
const CLOCKS = [
  [/(\d{1,2}):(\d{2})(?::\d{2})?(?![\d:])[ ]*(a\.?m\.?|p\.?m\.?)?/g, (m) => ({ h: +m[1], m: +m[2], ap: m[3]?.[0] })],
  [/(\d{1,2})[ ]?(a\.?m\.?|p\.?m\.?)(?![a-z])/g, (m) => ({ h: +m[1], m: 0, ap: m[2][0] })],
  [new RegExp('(' + N + ')[ ]*(點|時(?![候間代常刻段差光]))[ ]*(?:鐘|整)?[ ]*(?:(半)|(一刻)|(三刻)|(' + N + ')[ ]*(分(?!鐘|享|別|開))?)?', 'g'), (m, s) => {
    const h = num(m[1]), before = s.slice(Math.max(0, m.index - 2), m.index), last = before.slice(-1); if (Number.isNaN(h) || h > 24) return null;
    // 「早一點、有一點、開心一點、一點也不」不是一點鐘：前面要是日子、時段、標點或「約、到、在」才算
    if (/^[一1]$/.test(m[1]) && (m[2] === '時' || !(before === '' || /[\u0002\s,。.!?、;:~\-(「天日號一二三四五六末上午晨間夜裡約到在從等是週]/.test(last) || /[今明後]晚/.test(before)) || /^(?:點|也|都|不|兒|沒|就)/.test(s.slice(m.index + m[0].length)))) return null;
    if (/[有這那第差幾]/.test(last) || /以下|如下|分[成為]/.test(before) || NOT_CLOCK.test(s.slice(m.index + m[0].length))) return null;
    let mi = m[3] ? 30 : m[4] ? 15 : m[5] ? 45 : 0, cut = 0;
    if (m[6]) { const x = num(m[6]); if (x < 60 && (m[7] || m[6].length > 1 || /^[零〇]/.test(m[6]))) mi = x; else cut = m[6].length; }   // 三點五十＝3:50；三點五不是時間的一部分
    return { h, m: mi, cut, loose: m[1].length === 2 && !/[\d十]/.test(m[1]) };
  }]
];
function clocksIn(s) {
  const out = [];
  for (const [re, read] of CLOCKS) for (const m of s.matchAll(re)) {
    const v = read(m, s); if (!v || v.h > 24 || v.m > 59) continue;
    const from = m.index, to = m.index + m[0].replace(/\s+$/, '').length - (v.cut || 0);
    if (!out.some((x) => from < x.to && x.from < to)) out.push({ ...v, from, to });
  }
  return out.sort((a, b) => a.from - b.from);
}
const EARLY = /早餐|早飯|早起|起床|晨跑|跑步|爬山|登山|日出|上班|上課|上學|班機|高鐵|火車|出發|開會|會議|面試|考試|看診|掛號|醫院|健檢/, LATER = /晚餐|吃飯|晚飯|宵夜|電影|看劇|喝酒|酒吧|小酌|唱歌|ktv|演唱會|直播|開播|上線|開黑|遊戲|打王|副本|連線|語音|視訊|視頻|煙火|夜市|約會|火鍋|燒烤|聚餐|派對|下班|老地方/;
const NIGHT = /宵夜|喝酒|酒吧|小酌|直播|開播|上線|開黑|遊戲|打王|副本|連線|語音|視訊|視頻|煙火|夜市/;
/** 說的時間 → 從那天零點算起第幾小時（可以超過 24：今晚十二點＝24、晚上一點＝25） */
function hourOf(c, part, s) {
  const h = c.h;
  if (c.ap) return { h: c.ap === 'p' ? (h < 12 ? h + 12 : h) : h === 12 ? 0 : h };
  if (h >= 13 || h === 0 || c.sure) return { h };
  switch (part) {
    case 'dawn': return { h: h === 12 ? 0 : h };
    case 'morning': return { h };
    case 'noon': return { h: h <= 3 ? h + 12 : h };
    case 'afternoon': case 'evening': return { h: h === 12 ? 12 : h + 12 };
    case 'night': case 'late': return { h: h === 12 ? 24 : h < 5 ? h + 24 : h + 12 };
  }
  if (h === 12) return { h };
  const early = EARLY.test(s) && !LATER.test(s), pm = h <= 5 ? !(early && h >= 4 && /日出|班機|爬山|登山/.test(s)) : h <= 7 ? !early : h <= 9 ? LATER.test(s) : NIGHT.test(s);
  return { h: pm ? h + 12 : h, alt: pm ? h : h + 12 };
}

const LINK = '[ ]*(?:到|至|~|-|直到|開到|to|until)[ ]*', LINKED = new RegExp('^' + LINK + '$');
const LAST = new RegExp('(' + N + '|半|\\d+\\.\\d+)[ ]*個?[ ]*(半)?[ ]*(小時|鐘頭|分鐘|hours?|hrs?|mins?|minutes?)(?![ ]*(?:以|之)?[後前內])', 'g');
const IN = new RegExp('(' + N + '|半)[ ]*個?[ ]*(半)?[ ]*(分鐘|分|小時|鐘頭)[ ]*(?:以|之)?後');
const blank = (s, list, c = '\u0002') => list.reduce((t, x) => t.slice(0, x.from) + c.repeat(x.to - x.from) + t.slice(x.to), s);

export function when(text, now = Date.now(), { usual = USUAL } = {}) {
  const raw = String(text || ''); if (!raw || raw.length > 2000) return null;
  // 網址、程式碼裡的數字不算
  const s = fold(raw).replace(/https?:\/\/\S+|`[^`]*`|www\.\S+/g, (x) => '\u0001'.repeat(x.length)), used = [];
  const take = (x) => { if (x) used.push([x.from, x.to]); return x; };
  const base = +new Date(now), a0 = midnight(base), put = (day, h, m) => { const x = new Date(day); x.setHours(h, m, 0, 0); return x.getTime(); };
  const finish = (r) => { const spans = used.sort((a, b) => a[0] - b[0]), lo = spans[0][0], hi = Math.max(...spans.map((x) => x[1])); return { ...r, text: raw.slice(lo, hi).trim(), from: lo, to: hi, ...leftover(raw.replace(/https?:\/\/\S+|www\.\S+/g, (x) => ' '.repeat(x.length)), spans) }; };

  // 半小時後、一個半鐘頭以後
  const off = IN.exec(s), wait = off && amount(off[1]) + (off[2] ? .5 : 0);
  if (wait > 0) {
    const at = new Date(base + wait * (off[3][0] === '分' ? MIN : HOUR)); at.setSeconds(0, 0); used.push([off.index, off.index + off[0].length]);
    return finish({ at: at.getTime(), end: null, allDay: false, until: null, day: false, clock: true, part: null, guess: false, alt: null, repeat: null, rolled: false, loose: false });
  }

  // 「27～29 號」：前面那個沒寫「號」
  const days = daysIn(s, base);
  days.forEach((d, i) => { if (d.past || !/[號日]/.test(d.word)) return; const m = new RegExp('(^|[^\\d:/.零〇一二兩三四五六七八九十]|(?:^|\\D):)(' + N + ')' + LINK + '$').exec(s.slice(0, d.from)); if (!m || days.some((x) => x.to > m.index + m[1].length && x !== d && x.from < d.from)) return; const t = new Date(d.at), x = real(t.getFullYear(), t.getMonth() + 1, num(m[2])); if (x && x < d.at) days.splice(i, 0, { at: x, from: m.index + m[1].length, to: m.index + m[1].length + m[2].length, word: m[2] + '號' }); });
  const parts = partsIn(s), clocks = clocksIn(blank(s, days));   // 日子先遮起來：「週五五點」的五不會被看成五十五
  let c = clocks[0] || null, c2 = null;
  // 三點到五點：第二個時間接在第一個後面，中間只有「到」和時段、日子
  if (clocks[1]) { const hole = [...parts, ...days].filter((x) => x.from >= c.to && x.to <= clocks[1].from); if (LINKED.test(blank(s, hole, ' ').slice(c.to, clocks[1].from))) c2 = clocks[1]; }
  // 「3 到 5 點」：前一個沒寫「點」
  if (c && !c2) { const m = new RegExp('(^|[^\\d:零〇一二兩三四五六七八九十月/.\\-]|(?:^|\\D):)(' + N + ')' + LINK + '$').exec(blank(s, days).slice(0, c.from)); const h = m && num(m[2]); if (h > 0 && h <= 24) { c2 = c; c = { h, m: 0, from: m.index + m[1].length, to: m.index + m[1].length + m[2].length }; } }

  if (c2?.ap && !c.ap && c.h <= 12) { const z = hourOf(c2, null, s).h, h = [c.h % 12 + 12, c.h % 12].find((x) => x < z); if (h != null) c = { ...c, h: h || 0, ap: null, sure: true }; }   // 3-5pm、9-11am

  // 離時間最近、在它前面的那個日子；沒有就用後面的。沒說幾點就看有沒有「星期六下午」這種
  let d = null, p = null;
  if (c) d = days.filter((x) => x.to <= c.from).pop() || days.find((x) => x.from >= c.to) || null;
  else { const q = parts.find((x) => days.some((y) => !y.past && y.to <= x.from + 1 && x.from - y.to < 3)); d = q ? days.filter((y) => y.to <= q.from + 1).pop() : days.find((x) => !x.past) || days[0] || null; }
  if (d?.past) return null;
  if (c) p = parts.filter((x) => x.to <= c.from + 1 && c.from - x.to < 8).pop() || (c2 ? null : parts.find((x) => x.from >= c.to && x.from - c.to < 2)) || null;
  else p = d ? parts.find((x) => x.from >= d.from && x.from - d.to < 5) || null : parts[0] || null;
  if (!c && p?.part === 'dawn') p = null;
  if (c && !p && d && /夜|跨年|除夕|年三十/.test(d.word)) p = { part: 'night', from: d.from, to: d.to };   // 跨年夜十一點半
  const meal = !c && !p && MEALS.find(([re]) => re.test(s)), hint = p ? p.part : meal ? meal[1] : null, time = p ? usual[p.part] : meal ? [meal[2], meal[3]] : null;
  if (!c && !d && !p) return null;

  let start = d ? new Date(d.at) : a0, rolled = !!d?.rolled, guess = false, alt = null, at, end = null, until = null, allDay = false;
  if (c) {
    const v = hourOf(c, hint, s); at = put(start, v.h, c.m); guess = v.alt != null; alt = guess ? put(start, v.alt, c.m) : null;
    if (!d) {
      if (guess) { const list = [c.h, c.h + 12, c.h + 24, c.h + 36].map((h) => put(a0, h, c.m)).filter((t) => t > base); if (at <= base) at = list.find((t) => new Date(t).getHours() >= 6) || list[0]; alt = list.find((t) => t !== at && t > at - 12 * HOUR - 1 && t < at + 12 * HOUR + 1) ?? null; rolled = at >= +shift(a0, 1); }
      else if (at <= base) { at = put(shift(a0, 1), v.h, c.m); rolled = true; }
    } else if (at <= base) {
      if (alt > base) { at = alt; alt = null; guess = false; }
      else if (d.week) { start = shift(start, 7); at = put(start, v.h, c.m); if (guess) alt = put(start, v.alt, c.m); }
      else return null;
    }
    if (alt != null && alt <= base) { alt = null; guess = false; }
  } else if (time) {
    at = put(start, time[0], time[1]);
    if (at <= base) {
      if (d?.week) at = put(shift(start, 7), time[0], time[1]);
      else if (hint !== 'morning' && base < at + 3 * HOUR && (!d || d.today)) { const x = new Date(base + HOUR); x.setMinutes(0, 0, 0); at = x.getTime() + HOUR; }   // 晚上九點說「今晚有空嗎」：給一個還沒過的時間
      else return null;
    }
  } else { at = +midnight(start); allDay = true; if (at < +a0) return null; }

  // 到幾點、到哪一天、多久
  if (c2) {
    const p2 = parts.filter((x) => x.from >= c.to && x.to <= c2.from + 1).pop(), d2 = days.find((x) => x.from >= c.to && x.to <= c2.from && !x.past);
    const open = !p2 && !c2.ap && c2.h <= 12, day = d2 ? d2.at : midnight(at), h = open ? c2.h : hourOf(c2, p2?.part, s).h;
    const t = (d2 && open ? [hourOf(c2, null, s).h] : open ? [h, h + 12, h + 24] : [h, h + 24]).map((x) => put(day, x, c2.m)).find((x) => x > at);
    if (t && (d2 || t - at <= 20 * HOUR)) { end = t; used.push([c.to, c2.from]); take(c2); take(p2); take(d2); }
  } else if (allDay) {
    const n = days[days.indexOf(d) + 1], tail = new RegExp('^' + LINK + '(' + N + ')[ ]*(?:號|日)?(?![\\d:點])').exec(s.slice(d.to)); let x = null, to = 0;
    if (n && !n.past && LINKED.test(s.slice(d.to, n.from))) { x = +n.at; to = n.to; while (x <= at) x = +shift(x, 7); }
    else if (tail && /[號日/.]|\d$/.test(d.word)) { const q = new Date(at), y = real(q.getFullYear(), q.getMonth() + 1, num(tail[1])); if (y > at) { x = +y; to = d.to + tail[0].length; } }
    if (x && x - at <= 60 * DAY) { until = x; used.push([d.to, to]); } else if (d?.pair) until = +shift(at, 1);
  }
  if (!end && !until && !allDay) for (const m of s.matchAll(LAST)) { const n = amount(m[1]) + (m[2] ? .5 : 0), len = n * (/^(?:分|min)/.test(m[3]) ? MIN : HOUR); if (len >= 5 * MIN && len <= 24 * HOUR) { end = at + len; used.push([m.index, m.index + m[0].length]); break; } }

  // 每週六、每個月 5 號、每年
  let repeat = null; const e = d && /(?:每個?|every )[ ]*$/.exec(s.slice(0, d.from)), every = /每(週|星期|禮拜|個月|月|年)/.exec(s);
  if (e) { repeat = /月|\//.test(d.word) ? 'year' : /[號日]$/.test(d.word) && !/週|星期|禮拜/.test(d.word) ? 'month' : 'week'; used.push([e.index, d.from]); }
  else if (every) { repeat = /月/.test(every[1]) ? 'month' : /年/.test(every[1]) ? 'year' : 'week'; used.push([every.index, every.index + every[0].length]); }
  take(d); take(c); take(p);
  // 「星期六還是星期天」「三點或四點」：兩個都是候選
  const OR = /^[^,。.!?]{0,8}(?:還是|或者?|\bor\b)[ ]*$/, day2 = d && days[days.indexOf(d) + 1], c3 = c && !c2 && clocks[clocks.indexOf(c) + 1]; let either = null;
  if (c3 && OR.test(s.slice(c.to, c3.from))) { const t = [c3.h, c3.h + 12, c3.h + 24].map((h) => put(midnight(at), h, c3.m)).find((x) => x > at); if (t) { either = [at, t]; used.push([c.to, c3.to]); } }
  else if (!until && day2 && !day2.past && OR.test(s.slice(d.to, day2.from))) { const x = new Date(day2.at), y = new Date(at); if (!allDay) x.setHours(y.getHours(), y.getMinutes(), 0, 0); if (+x !== at) { either = [at, +x]; used.push([d.to, day2.to]); } }
  else if (d && (c || time)) { const prev = days[days.indexOf(d) - 1]; if (prev && !prev.past && OR.test(s.slice(prev.to, d.from))) { const x = new Date(prev.at), y = new Date(at); x.setHours(y.getHours(), y.getMinutes(), 0, 0); if (+x > base) { either = [+x, at]; used.push([prev.from, d.from]); } } }
  return finish({ at, end, allDay, until, day: !!d, clock: !!c, part: hint, guess, alt, repeat, rolled, loose: !!d?.loose, ...(either && { either }) });
}

// ---------- 剩下的字 ----------
const LEAD = /^(?:\S{1,4}(?:說|说)(?=\s)|(?:集合|活動|活动)?(?:時間|时间|日期)(?=\s*(?:[:：]|$))|[のにでは](?!$)|[\s.!！?？~～:：;；…\-—()（）]+|那麼|那么|那就|那我們|那我们|那|就|我們|我们|咱們|咱们|大家|你們|你们|要不要|要不|不如|可不可以|可以|能不能|記得|记得|一起|大概|大約|大约|差不多|約(?!會|会)|约(?!会|會)|去(?!年)|的|在|於|于|跟你|和你|是|好啊|好呀|好的|好|嗯|欸|诶|喂|左右|前後|前后|吧|見面|见面|ok\b|at\b|on\b|see you\b|let'?s\b|shall we\b|for\b|@\S+)+/i;
const END = /(?:[\s.!！?？~～…\-—()（）]+|[好行](?:嗎|吗|嘛|麼|么)|吧|嗎|吗|呢|喔|哦|噢|唷|喲|哟|啊|呀|啦|囉|咯|好不好|可不可以|可以|如何|怎麼樣|怎么样|有空|不見不散|不见不散|見面|见面|見|见|集合|碰面|的話|的话|左右|我們|我们|哈+|xd+|ok|meet)+$/i;
const VERB = /^(?:看|吃|喝|打|玩|逛|露|爬|唱|買|买|拿|接|找|做|跑|游|騎|骑|拍|剪|洗|修|旅|走|坐|搭|吹|泡|聽|听|野|烤|划|滑|釣|钓|潛|潜|跳|上|開|开|練|练|辦|办|領|领|搬|睡|休|出)/;
// 去拔牙、去繳費：要做的事，不是地點
const DOING = /^(?:拔|掛號|挂号|繳|缴|換|换|補|补|報名|报名|抽血|寄|取|送|參加|参加|參觀|参观|試|试|慶祝|庆祝|慶生|庆生|考|染|燙|烫|剃|簽|签|面試|面试|面交|健身|運動|运动|約會|约会|聚|慢跑|散步|郊遊|郊游|產檢|产检|健檢|健检|回診|回诊|幫|帮|探病|探望|拜拜|拜訪|拜访|還書|还书|借書|借书|載|载|遛|溜|聯誼|联谊|照相|衝浪|冲浪|浮潛|浮潜|捐|投票|應徵|应征|演唱會|演唱会|音樂會|音乐会|派對|派对|掃墓|扫墓|驗|验|按摩|復健|复健)/;
const SPOT = /(?:家|店|館|馆|站|口|園|园|樓|楼|樓下|楼下|廳|厅|學校|学校|公司|機場|机场|夜市|咖啡廳|咖啡厅|百貨|百货)$/;
/** 把時間挖掉之後，剩下的當標題；「老地方」「在車站見」「去台中」當地點 */
function leftover(raw, spans) {
  const cut = /[。！？!?\n；;]/, lo = spans[0][0], hi = Math.max(...spans.map((x) => x[1])); let from = lo, to = hi, line = '', i, gone = false;
  // 一條一條寫的：「活動：讀書會」「地點：大安站」。拿走的字留成空白，位置才不會跑掉
  const tag = (re) => { const m = re.exec(raw), end = m && m.index + m[0].length; if (!m || spans.some(([a, b]) => a < end && b > m.index)) return ''; raw = raw.slice(0, m.index) + ' '.repeat(m[0].length) + raw.slice(end); return m[1].trim(); };
  let place = tag(/(?:^|\n)[^\S\n]*(?:集合|見面|见面|活動|活动)?(?:地點|地点|地址|場地|场地)\s*[:：][^\S\n]*(?!哪|再|待|未|還|还)([^\n]{2,40})/)   // 自己一行：整行都是地點
    || tag(/(?:集合|見面|见面|活動|活动)?(?:地點|地点|地址|場地|场地)\s*(?:[:：]|是在|[是在])\s*(?!哪|那裡|再|待|未|還|还|你|都)([^\s,，、。；;]{2,30})/);
  const named = tag(/(?:活動|活动|主題|主题|事項|事项|內容|内容|標題|标题|名稱|名称)\s*[:：]\s*([^\n,，。；;]{2,24})/);
  while (from > 0 && !cut.test(raw[from - 1])) from--; while (to < raw.length && !cut.test(raw[to])) to++;
  i = from; for (const [a, b] of spans) { if (a > i) line += raw.slice(i, a); if (b > i) { line += ' '; i = b; } } line += raw.slice(i, to);
  const tidy = (t) => { let x = t.replace(/\s+/g, ' ').trim(), y; do { y = x; x = x.replace(LEAD, '').replace(END, ''); } while (x !== y); return x; };
  const parts = line.split(/[,，、]/).map((x) => x.trim()).filter((x) => x && !/^(?:記得|记得|別忘|别忘|不要忘)/.test(x)).map((x) => {
    let m;
    if (!place && /老地方/.test(x)) { place = '老地方'; x = x.replace('老地方', ' '); }
    else if (!place && (m = /(?:在|到)([^\s:：在到去]{2,14}?)(?:見|见|集合|碰面|等|會合|会合|$)/.exec(x)) && !/[是的了嗎吗]/.test(m[1]) && !VERB.test(m[1])) { const q = /^(.{0,10}?[館馆站店廳厅園园樓楼校司口院場场家室咖啡]|.{2,}?)([看吃喝打玩唱讀读開开練练拍買买逛排考辦办].+)$/.exec(m[1]); place = q ? q[1] : m[1]; x = x.replace(m[0], ' ' + (q ? q[2] : '')); }
    else if (!place && (m = /去([^\s:：在到去]{2,10}?)(?:$|吧|嗎|吗|玩|逛|好不好)/.exec(x)) && !VERB.test(m[1]) && !DOING.test(m[1]) && !/[是的了]/.test(m[1])) { place = m[1]; gone = true; x = x.replace(m[0], ' '); }
    else if (!place && (m = /^\s*(?:我們|我们|就|那|約|约)*([^\s:：再不]{2,8})(?:見|见|集合|碰面)[\s～~!！]*$/.exec(x)) && !VERB.test(m[1])) { place = m[1]; x = ' '; }
    return tidy(x);
  });
  let title = named || parts.find((x) => [...x].length >= 2 && [...x].length <= 24) || '';
  if (!title && /(?:時間|时间|日期)\s*[:：]\s*$/.test(raw.slice(from, lo))) title = tidy(raw.slice(0, from).split(cut).filter((x) => x.trim()).pop() || '');   // 「開會通知⏎時間：週六…」
  if (!title && to < raw.length) title = tidy(raw.slice(to + 1).split(cut)[0] || '');
  if (title && !place && SPOT.test(title) && !/(?:搬|回|到|大|專|专|作|玩|國|国|買|买|賣|卖|商|管)家$/.test(title) && [...title].length <= 10 && !VERB.test(title)) { place = title.replace(/^(?:來|来)/, ''); title = ''; }
  if (!title && gone) title = '去' + place;
  return { title: [...title].length > 24 || [...title].length < 2 ? '' : title, place, rest: [...tidy(line)].slice(0, 60).join('') };   // rest＝太長、抓不出標題時，至少把打過的字留著
}

// ---------- 像不像在約事情 ----------
const TOGETHER = /一起|約(?!莫|略|定俗)|見(?!過|到|識|解)|集合|碰面|會合|老地方|開會|會議|聚|吃飯|吃(?:早|午|晚)?[餐飯]|火鍋|燒烤|早餐|午餐|晚餐|宵夜|咖啡|下午茶|電影|唱歌|ktv|打球|球賽|比賽|看展|展覽|演唱會|音樂會|派對|生日會|慶生|露營|旅行|出遊|爬山|登山|野餐|逛|出發|出門|上線|開黑|打王|副本|連線|直播|開播|語音|視訊|視頻|通話|面試|考試|報告|截止|交稿|有空|方便|來我家|去你家|來找|找你|找我|接你|接我|等我|等你|來接|去接|老師|搬家|練習|彩排|排練|讀書會|活動|報名|開團|聯誼|烤肉|逛街|看房|約會|陪我|陪你|集訓|訂位|預約|倒數|\bmeet|\bdinner\b|\blunch\b|\bmovie\b|\bparty\b|\bcall\b/;
const ALONE = /我(?:還|還要|要|得|先|就)?(?:要)?(?:上班|加班|上課|睡|起床|下班|補班|值班|回診|看醫生|看診)|好累|想睡|睡不著|失眠|才睡|起不來|天氣|下雨|颱風|氣溫|好冷|好熱|補眠|夢到|聽說|新聞|我.{0,8}跟(?!你|妳|您|大家)/;
const ASKING = /幾點|哪天|哪一天|哪時|幾號|什麼時候|甚麼時候|啥時候|何時|多久|為什麼|幹嘛|怎麼(?!樣)|是不是|誰(?:要)?|what time|when (?:is|are|do|will)/;
const OVER = /已經|過了|結束了|完了|取消|沒空|改天|算了|[很在好太]忙|忙(?:死|著|到)|沒辦法|(?:^|[^去])不去|(?:^|[^行])不行|(?:^|[^能])不能(?!遲|忘|晚|缺)|(?:^|[^要])不要(?!忘|遲)|了[嗎吧]?[。.!~ ]*$/, SETTLED = /那就|就(?:這|約|定|選|訂)|[定約說訂]好|說定|決定/;
/** 像是在約：回傳 when() 的結果；只是提到時間（好累、天氣、昨天、問幾點）回 null */
export function plan(text, now = Date.now()) {
  const raw = String(text || ''); if (raw.length > 240) return null;
  const r = when(raw, now); if (!r) return null;
  const s = fold(raw), joint = TOGETHER.test(s);
  if (ASKING.test(s) || (OVER.test(s) && !SETTLED.test(s)) || /每天|天天/.test(s)) return null;
  if (!r.day && /下一?[次回]/.test(s)) return null;   // 「下次七點集合」：不知道是哪一天，不要當成今天
  let n = (r.day ? (r.clock ? 2 : r.part ? 1 : 0) : r.clock ? (r.part ? 1.5 : 1) : .5) + (joint ? 1 : 0) - (ALONE.test(s) ? 1.5 : 0) + (r.end || r.until ? .5 : 0);
  if (r.rolled && !joint) n -= 1;
  if (r.allDay && joint) n += r.loose ? .5 : 1;   // 12/27 一起吃飯、週末去爬山
  if (n < (joint ? 1.5 : 2)) return null;
  const from = +new Date(now); if (r.allDay ? r.at < +midnight(from) + (r.until ? 0 : DAY / 2) : r.at < from + 10 * MIN) return null;   // 只說「今天」、沒說幾點：不用提示
  return r.at > from + 400 * DAY ? null : r;
}
/** 接著前面的話：「週六去看海？」「好啊，九點車站集合」——這一句只說了幾點，日子就用前面那句的。
 * earlier＝前面幾則 [{ text, at }]，最近的排最前面；兩小時以前的不看 */
export function planAfter(text, now, earlier = []) {
  const r = plan(text, now); if (!r || r.day || !r.clock) return r;
  for (const x of earlier) {
    if (now - x.at > 2 * HOUR) break;
    const d = when(x.text, x.at); if (!d?.day) continue;
    const day = new Date(d.at), q = plan(`${day.getFullYear()}年${day.getMonth() + 1}月${day.getDate()}日 ${text}`, now); if (!q) return r;
    // 前面在說吃飯、看電影：八點是晚上八點
    return q.guess && q.alt > q.at && LATER.test(fold(x.text)) && !EARLY.test(fold(text)) ? { ...q, at: q.alt, alt: q.at, end: q.end && q.end + q.alt - q.at } : q;
  }
  return r;
}
