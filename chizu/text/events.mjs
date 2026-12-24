// 從文章裡找「約好的時間」。nl/ 是替一句指令設計的，整句文章直接丟過去，補充說明也會變成行程；
// 所以先切成子句，把「哪一天、幾點、什麼事、在哪裡」挑出來拼成一句乾淨的話，再交給它解析。
//   extractEvents(text, ctx) → Promise<Draft[]>（每筆多一個 span：原文裡講這件事的位置；nl/ 不在就是空陣列）
//   ctx.every：使用者就是要把這份東西排進日曆（海報、公告、行事曆）。一行一件的都要列出來，只寫日期的、截止日也算
//   onlyMood(text, now) → 這一小段是不是從頭到尾只在說心情、身體、天氣（有日子也不是日程；extractEvents 自己已經不列這種句子）
import { fold } from './hans.mjs';
import { sentenceSpans } from './seg.mjs';
import { parseLines, plain } from './lines.mjs';
import { epoch, findDates, localDate, readClock } from './when.mjs';
import { looksLikeTitle } from './keywords.mjs';
import { suggestTitle } from './title.mjs';
import { needsCare } from './care.mjs';

let loading = null; // 只試一次；沒有 nl/ 的環境不要每次都重新要一遍檔案
const loadParser = () => (loading ||= import('../nl/index.mjs').then((m) => m.parseSchedule || null, () => null));

// 以下都在「折疊後」（簡體、半形、小寫）的文字上比對
const EVENT_WORD = /(?:[跟和陪约带].{1,10}?)(?:吃|喝|看|逛|聊|唱|打|去|碰)|(?:吃|喝)(?:火锅|热炒|烤肉|早午餐|晚餐|午餐|下午茶|咖啡|喜酒|宵夜|大餐)|唱歌|逛街|爬山|露营|野餐|烤肉|剪头发|理发|按摩|洗牙|拔牙|打疫苗|产检|路考|开庭|签约|点交|验屋|看房|试镜|彩排|毕业|开学|家长会|校庆|运动会|园游会|停水|停电|施工|会议|开会|例会|站会|周会|聚餐|聚会|聚聚|吃饭|餐会|看诊|回诊|门诊|健检|看牙|复诊|面试|面谈|考试|小考|段考|期中|期末考|默写|要考|派对|婚礼|喜宴|尾牙|春酒|演唱会|音乐会|展览|看展|电影|上课(?!时)|[\u4e00-\u9fff]课(?![本业题文表])|课程|(?:^|[^参备补报高统会联思])考(?![虑量察核古究验上完卷题生场取证过得好砸不了前后])|体验|练习|练团|团练|礼拜|弥撒|值日|值班|轮班|讲座|讲课|演讲|工作坊|读书会|航班|班机|飞机|起飞|降落|火车|高铁|搭车|入住|退房|出发|抵达|集合|见面|碰面|拜访|出差|(?:^|[^大条合续预节违契])约(?![定束莫\s\d])|活动|典礼|仪式|比赛|报到|到府|过来|送达|交车|搬家|直播|发表|表演|演出|meeting|\bcall\b|appointment|interview|dinner|lunch|brunch|party|flight|exam|class|concert|workshop|check-?in|会議|打ち合わせ|予約|面接/;
const DEADLINE = /^\s*[）)]?\s*(?:(?:之|以)?前|以内|之内|内|截止|到期|为止|までに)/, UNTIL = /(?:到|至|直到|before|by|until|till)\s*$/;
const NEWS = /宣布|表示|指出|记者|报道|报导/;
const PAST = /昨天|昨晚|前天|上周|上个月|去年|当时|后来|已经|小时候/;
const UNSURE = /^(?:如果|要是|假如|假设|万一|若|除非|不然|否则|if |unless )|(?:如果|要是|假如|万一)/;
const CANCELLED = /没(?:有)?(?:找|约|邀请?|叫|通知)我|我(?:就|也)?(?:不去|不参加|不克|没要去)|不用|不必|不需要|取消|停课|停班|没有(?:要)?(?:开会|上课)|不开(?:会|了)|不去了?|cancel/;
const ASKING = /要不要|好不好|可以吗|有空吗|方便吗|行吗|吗$|吧\?*$|\?$/;
const EVERY = /每(?:个|隔)?\s*(?:天|日|周|星期|礼拜|月|年)/, WEEKLY = /每(?:个|隔)?\s*(?:周|星期|礼拜)\s*[一二三四五六日天]/;
const MOVED = /(?:改|延|挪|移|提前|顺延|延后)(?:到|至|成|为|在)\s*$/;
const COUNTED = /(?:有|这|那|以下|下列|上述|前|后|几|第|列出|提出)\s*$/; // 「有三點建議」不是三點鐘
const FIELD = /^(?:(?:活动|会议|聚会|上课|考试|集合|演出|表演|展览|展出|讲座|课程|比赛|典礼|看诊|就诊|门诊|预约|面试|入住|出发|报到|开始|用餐|宴客|施工|停水|停电)?(?:日期|时间|日期时间)|date|time|when)\s*[:：]\s*/;
const PLACE = /^(?:(?:活动|会议|聚会|集合|上课|演出)?(?:地[点址]|场地|教室)|place|location|where|venue)\s*[:：]\s*/;
const NAME = /^(?:(?:活动|会议|聚会|课程|讲座)?(?:名称|主题|标题)|event|title|topic)\s*[:：]\s*/;
const PLACE_CLAUSE = /^\s*(?:(?:(?:集合|活动|会议|聚会)?地点|场地|教室)(?:就|选|订)?(?:在|是在?|为|:|：)|(?:就|选|一样|同样|都|还是|仍然?|也)*(?:在|是在|为|:|：))\s*(?=.{2,20}$)/;
// 「16:00，教堂」：最後一段只有一個場所，也是地點
const BARE_PLACE = /^\s*(?!.*[去到回带再先后和跟找问请得不没会要])\S{0,10}(?:教堂|餐厅|咖啡[厅馆店]|会议室|教室|礼堂|饭店|酒店|会馆|中心|图书馆|体育馆|公园|门口|出口|车站|捷运站|机场|诊所|医院|学校|办公室|老地方|我家|[\u4e00-\u9fff]店|门市|体育场|剧场|剧院|球场|广场|百货|健身房|工作室|教会|校区|园区|道馆|书局|影城|车站|月台|航厦|线上|zoom|google meet|teams)\s*$/;
const ENTRY = /^(?:准时|再|才|就)*(?:入场|进场|开场|开始|开演|开席|开桌|上菜|集合|报到|到场|见|碰面)?$/; // 「下週四尾牙，六點半入場」是同一件事
const WEAK_TITLE = /^(?:那就?|好|约|要|会|再|先|就|准时|第.{1,2}次|下次|这次|本次)*(?:过来|到|到达|抵达|见|见面|碰面|集合|出发|开始|举行|举办|进行|来|去|会议|开会|聚会|活动|到府|上课|考试|call|meeting)?$|^(?:开放|线上)?(?:报名|缴费|缴件|收件|投稿|征件|售票|预售)(?:开始|截止|日期|时间|期限)*$|^(?:截止|放榜|开课|开展|结业|公布结果|录取公告|退费)(?:日期?|时间|期限)?$/;
// 「今天的心情很好」「明天會下雨」「12/28 很冷」「我今天壓力很大」：有日子，但整段只是在說心情、身體、天氣，不是約好的事。
// 日期拿掉以後從頭到尾都是這種話才算；後面還有事的（下雨帶傘、颱風假、冷氣保養、感冒看醫生）照樣是日程
const SOFT = '(?:我|的|是|会|要|应该|可能|大概|好像|真的|真|一直|总是|老是|都|就|还是|还|也|又|觉得|感觉|过得|心里|有点|有些|蛮|满|好|很|超级?|太|非常|特别|越来越|快要?|不太|不|没那么|得|变|转)*';
const STATE = '累|疲倦|疲惫|困|想(?:回家|睡觉?|休息|放假|放空|耍废|躺平|哭|静一静)|烦躁?|难过|伤心|低落|沮丧|焦虑|紧张|害怕|担心|生气|孤单|寂寞|无聊|空虚|开心|高兴|快乐|兴奋|幸福|感动|幸运|倒霉|充实|忙|闲|饿|渴|舒服|失眠|没睡好|睡不[好着]|没力气|没精神|提不起劲|头痛|头晕|肚子痛|牙痛|感冒|发烧|崩溃|撑不住|受不了|什么(?:事情?)?都不想[做干动]?';
const SKY = '冷|热|闷热?|凉|暖和?|下(?:大|小)?雨|下雪|放晴|出太阳|打雷|刮风|起雾|台风|阴天|晴天|雨天|降温|回暖|(?:气温|温度|体感)\\S{0,6}度';
const ABOUT = `(?:心情|压力|精神|状态|身体|肚子|喉咙|头|胃|天气|气温|天空)${SOFT}(?:大|差|糟|好|棒|错|低落|普通|复杂|冷|热|闷|凉|晴|阴|蓝|灰|美|漂亮|痛|晕|舒服)`;
// 表上沒有的形容詞（很棒、非常順利、不太妙、有點怪）：前面要有「很、非常、不太、越來越、有點」，後面最多三個字，而且不是名詞收尾。
// 「明天有點名」是有＋點名、「12/30 有點事」「有些人要來」是真的有事，「12/28 很讚市集」「1/5 非常時期」是名稱：這些都不算，「有些」整個不收
const NAME_END = '[事名人课会集展赛期节日班考试约场店馆站路街市堂营团社队祭季档]', MOOD_END = '(?:的|了|喔|啊|哦|耶|啦|呀|死了|爆了|到不行)*[\\s。.!！~～]*$';
const MOODY = new RegExp(`^${SOFT}(?:${ABOUT}|${STATE}|${SKY}|(?:很|非常|不太|越来越|有点(?![事名人课会约考]))(?!\\S{0,2}${NAME_END}${MOOD_END})\\S{1,3}?)${MOOD_END}`);
const moody = (f, w) => !w.clock && !EVENT_WORD.test(f) && MOODY.test(restOf(f, w).map(([a, b]) => f.slice(a, b)).join('').trim());
/** 這一小段字是不是從頭到尾只在說心情、身體、天氣（塗鴉、日記上的「今天下雨」）。有日子也不是日程，呼叫的人不要再用別的方法把它讀成日程 */
export function onlyMood(text, now) {
  const parts = String(text ?? '').split(/[，,；;。！!？?\n]/).map((x) => fold(x).trim()).filter((x) => /[\p{L}\p{N}]/u.test(x));
  return parts.length > 0 && parts.every((f) => moody(f, whenOf(f, now)));
}

export async function extractEvents(text, ctx = {}) {
  const parse = ctx.parseSchedule || await loadParser();
  if (!parse || !ctx.now) return [];
  const { parseSchedule, every, ...rest } = ctx, src = String(text ?? ''), out = [];
  for (const c of candidates(src, ctx.now, !!every)) {
    if (needsCare(c.text)) continue;
    let items;
    try { items = (await parse(c.text, rest))?.items || []; } catch { continue; } // 一句話解析不了，不影響其他句
    const d = pickOne(items.map(asEvent));
    if (d) out.push(finish(d, c, src, !!every));
  }
  return out.filter((d, i) => (d.date || d.recurrence) && !out.slice(0, i).some((e) => sameEvent(e, d)));
}
// 「1/1 退房」單看會被當成待辦；這裡已經確定是約好的時間，欄位換成日程的寫法
const asEvent = (d) => (!d.kind || d.kind === 'event' ? d : { ...d, kind: 'event', date: d.date || d.due || null, start: d.start || d.dueTime || null, due: null, dueTime: null });
const sameEvent = (e, d) => e.date === d.date && e.start === d.start && (fold(e.title) === fold(d.title) || !d.title || !e.title);
// 一個子句只講一件事；萬一被拆成兩件，留有時刻的那件，另一件的名稱併進來
function pickOne(items) {
  if (items.length < 2) return items[0];
  const main = items.find((d) => d.start) || items[0];
  return { ...main, title: [...new Set(items.filter((d) => d === main || !d.start).map((d) => d.title).filter(Boolean))].join(' ') };
}

function finish(d, c, src, every) {
  const title = c.name || tidyTitle(d.title || '', c.topic), spans = (d.spans || []).flatMap((s) => toSource(s, c.at, src));
  const out = { ...d, title, spans, span: c.span };
  if (!out.location && c.spot) { out.location = src.slice(...c.spot).trim(); spans.push({ field: 'location', from: c.spot[0], to: c.spot[1], text: out.location }); }
  if (out.location) out.location = out.location.replace(/[。.，,\s]+$/, '');
  if (c.until && out.start) Object.assign(out, { end: c.until, durationMin: c.endDate > c.date ? null : minutes(c.until) - minutes(out.start) });
  if (!d.date && c.date && !d.recurrence) out.date = c.date; // 解析器沒認出來的日期寫法，用這邊認到的補上
  if (c.endDate && !(d.endDate > d.date)) Object.assign(out, { date: c.date, endDate: c.endDate, recurrence: null });
  if (c.due) Object.assign(out, { date: c.date, endDate: c.date, start: null, end: null, durationMin: null, allDay: true, reminders: [] }); // 截止日：標在那一天，不替它排一段時間
  if (every && !/[\p{L}\p{N}]/u.test(out.title)) Object.assign(out, { title: unnamed(out), unnamed: true });
  return out;
}
// 一個名稱都讀不出來：用時間當名稱，讓人對得上是哪一件
function unnamed({ date, start }) {
  const h = start && +start.slice(0, 2), clock = start ? ` ${h < 12 ? '上午' : h === 12 ? '中午' : h < 18 ? '下午' : '晚上'} ${h % 12 || 12}:${start.slice(3)}` : '';
  return date ? `沒有名稱（${+date.slice(5, 7)}/${+date.slice(8, 10)}${clock}）` : '沒有名稱';
}
const minutes = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const LABELLED = /^(?:課程|课程|活動|活动|行程|日程|預約|预约|提醒|行事曆|日历|場次|场次)\s*[:：]\s*(?=\S)/;
const HEARSAY = /^[^\s，,]{1,4}(?:[說说](?!明)|通知|提醒)(?:要|會|会)?/, PROMISED = /(?:約好|约好|約了|约了|說好|说好|約定|约定|(?:您|你)?已(?:經|经)?(?:成功)?(?:預約|预约))(?:要|了)?/;
// 「大家好～尾牙…」「另外 1 月 5 日…」「提醒您：…」是開場白，不是名稱的一部分
const OPENING = /^(?:(?:大家|各位(?:同學|同学|同仁|家長|家长|夥伴|伙伴|朋友)?(?:們|们)?|哈囉|哈啰|嗨|您|你)好?[～~！!，,。：:\s]+|(?:溫馨|温馨)?提醒(?:您|你|大家)?[：:，,\s]+|(?:另外|此外|還有|还有|以及|同時|同时|接著|接着|再來|再来|並且|并且|另|並|并)[，,：:\s]*(?=\S{2}))+/, HELD = /^(?:進行|进行|舉行|举行|舉辦|举办|召開|召开)(?=\S{2})/;
// 「08:50 起飛，12:20 抵達濟州」是同一趟：抵達的時間就是結束時間
const DEPART = /起飞|出发|发车|开船|航班|班机|搭|离开/, ARRIVE = /^\s*(?:会|就|再|约|预计)?(?:抵达|到达|飞抵|降落|抵|到)(?!期|府|场|底)\S{0,12}(?:\s\S{1,12})?\s*$/, OVER = /^\s*(?:会|就|再|约|预计|大概)?(?:结束|散会|散场|解散|下课|返校|返回|回程|回到)\S{0,6}\s*$/;
const LEFTOVER = /[\s，,：:]*(?:(?:預計|预计|固定|都|就|訂|订|安排|(?:定|排|約|约)(?=在|於|于|到)|(?:改|延|移|挪|提前|順延|顺延|延後|延后)(?:到|至|成|在)?|是|為|为|在|於|于)+|(?:(?:is|are|was|will be)\s+)?(?:scheduled|set|planned|booked|moved|confirmed)?\s*(?:for|to|at|on|is|are))?[\s，,：:。.]*$/i; // 時間拿走後剩下的「…訂在」「… is scheduled for」
const closeUp = (s) => s.replace(/\s+/g, ' ').replace(/([\p{Script=Han}）)]) (?=[\p{Script=Han}（(])/gu, '$1');
function tidyTitle(title, topic) {
  const bare = title.replace(OPENING, '').replace(/^(?:記得|记得|別忘了?|别忘了?|不要忘了?|務必|务必)(?:要)?(?=\S{2})/, '').replace(/^(?:下|這|这|本)(?:一)?次的?(?=\S{2})/, '').replace(/^本(?:校|班|系|所|院|會|会|公司|部門|部门|社|館|馆|店|里|大樓|大楼)(?:將|将)?\s*(?=\S{3})/, '').replace(HELD, '').replace(LABELLED, '').replace(PROMISED, '').replace(/^[約约](?=.{2})(?!會|会|談|谈|診|诊)/, '').replace(/^的/, '').replace(HEARSAY, '').replace(LEFTOVER, ''), t = closeUp(bare.trim() || title.trim()), weak = WEAK_TITLE.test(fold(t).replace(/\s/g, ''));
  if (!weak) return t;
  const word = t.replace(/(\S{2})(?:日期|時間|时间)$/, '$1'); return !topic || /^(?:那|就|好|約|约|要|會|会|再|先)+$/.test(word) || fold(topic).includes(fold(word)) || (/(?:会|课|考|课程|讲座|活动)$/.test(fold(topic)) && /^(?:开会|会议|上课|考试|聚会|活动|进行|开始)$/.test(fold(word))) ? topic || t : `${topic} ${word}`.slice(0, 40);
}
// 解析器給的位置是「拼出來的那句話」裡的位置，換回原文；補上去的字（at 是 -1）沒有原文可指
function toSource(s, at, src) {
  const runs = [];
  for (let i = s.from; i < s.to; i++) {
    if (!(at[i] >= 0)) continue;
    const last = runs[runs.length - 1];
    if (last && last[1] === at[i]) last[1]++; else runs.push([at[i], at[i] + 1]);
  }
  return runs.map(([from, to]) => ({ ...s, from, to, text: src.slice(from, to) }));
}

// 把原文的幾段（[from, to]）和補上的字（字串）接成一句話，並記住每個字來自哪裡
function compose(src, parts) {
  let text = '';
  const at = [];
  for (const p of parts) {
    const piece = typeof p === 'string' ? p : src.slice(p[0], p[1]);
    for (let i = 0; i < piece.length; i++) at.push(typeof p === 'string' ? -1 : p[0] + i);
    text += piece;
  }
  return { text, at };
}

// ---------- 找候選 ----------
function candidates(src, now, every) {
  const lines = parseLines(src), today = localDate(now), first = lines.findIndex((l) => l.kind !== 'blank' && l.kind !== 'meta');
  if (first < 0) return [];
  const scene = { src, now, today, topic: topicOf(src, lines, first) }, heads = sessions(scene, lines, first), out = heads.map((h) => h.event).filter(Boolean), done = new Set(heads.flatMap((h) => [...h.used])), chat = speakers(lines);
  out.push(...fromTables(scene, lines));
  let asked = null, carry = every ? onlyDay(lines, heads, now) : null; // 「12/28（一）」自己一行，下面的「08:50 起飛」都算那一天
  const daily = new Map(lines.map((l, i) => [i, dayLine(l, now)]).filter(([, d]) => d));
  let seen = -1;
  for (const s of sentenceSpans(src, lines)) {
    for (let i = seen + 1; i <= s.line; i++) { if (daily.has(i)) carry = daily.get(i); else if (lines[i].kind === 'heading') carry = null; }
    seen = s.line;
    const l = lines[s.line];
    if (['code', 'meta', 'table', 'quote', 'todo'].includes(l.kind) || done.has(s.line)) continue;
    const f = fold(s.text);
    if (PAST.test(f) || NEWS.test(f)) continue;
    const plan = every && proposal(src, s, now, chat); if (plan) { asked = { ...plan, line: s.line }; continue; }
    const agreed = asked && s.line - asked.line <= 6 && !carry ? asked : null, near = agreed ? { ...scene, topic: agreed.what, spot: spotBelow(lines, s.line, now), chat } : { ...scene, chat, topic: s.line === first ? '' : titleAbove(lines, s.line) || scene.topic, spot: spotBelow(lines, s.line, now), every: every && isDated(l, now), due: every };
    out.push(...fromSentence(near, s, daily.has(s.line) ? null : carry || agreed?.day || null).map((c) => ({ spot: near.spot, ...c })));
  }
  // 流程表已經一項一項列出來了，「日期：3/20」那一行就不用再變成一整天的日程
  const list = heads.length === 1 && heads[0].event && !heads[0].timed && out.filter((c) => c !== heads[0].event && c.clock && c.date === heads[0].event.date).length > 1 ? out.filter((c) => c !== heads[0].event) : out;
  return list.map((c) => ({ topic: scene.topic, ...c }));
}
// 一份公告有好幾場，各自寫了日期、時間、地點：一場一組
function sessions(scene, lines, first) {
  const dated = lines.map((l, i) => (FIELD.test(fold(l.content || '')) && findDates(fold(l.content), scene.now).length ? i : -1)).filter((i) => i >= 0);
  if (dated.length < 2) return [fromFields(scene, lines, first)].filter(Boolean);
  return dated.map((i, k) => { const blank = lines.findIndex((l, j) => j > i && l.kind === 'blank'); return fromFields({ ...scene, topic: titleAbove(lines, i) || scene.topic }, lines, i, Math.min(12, (dated[k + 1] ?? lines.length) - i, blank < 0 ? 12 : blank - i)); }).filter(Boolean);
}
// 流程表的日期寫在最後一行（「日期：3/20」），上面每一項都是那一天
function onlyDay(lines, heads, now) {
  if (heads.length !== 1 || !heads[0].event || heads[0].timed) return null;
  const days = new Set(lines.flatMap((l) => findDates(fold(l.content || ''), now).map((h) => h.date))); return days.size === 1 ? heads[0].event.date : null;
}
// 聊天紀錄：同一個名字冒號出現兩次以上，冒號前面是說話的人
function speakers(lines) {
  const seen = {}; for (const l of lines) { const f = fold(l.content || ''), m = /^([^\s:：\d]{1,8})\s*[:：]\s*(?=\S)/.exec(f); if (m && !FIELD.test(f) && !PLACE.test(f) && !NAME.test(f) && !OTHER_FIELD.test(f)) seen[m[1]] = (seen[m[1]] || 0) + 1; }
  const names = Object.keys(seen); return names.length > 1 && (names.includes('我') || names.some((n) => seen[n] > 1)) ? new Set(names) : null;
}
const saidBy = (chat, f) => { const m = chat && /^\s*([^\s:：]{1,8})\s*[:：]\s*/.exec(f); return m && chat.has(m[1]) ? m[0].length : SPEAKER.exec(f)?.[0].length || 0; };
// 「這週六要不要一起吃火鍋？」「好啊」「那約晚上六點半」：問的時候說了哪天、什麼事，答應時才說幾點
function proposal(src, s, now, chat) {
  const text = src.slice(s.from, s.to), f = fold(text); if (!ASKING.test(f.trim())) return null; const w = whenOf(f, now); if (!w.date || w.clock) return null;
  const skip = saidBy(chat, f), what = restOf(f, w).map(([a, b]) => text.slice(Math.max(a, skip), Math.max(b, skip))).join('').replace(/(?:我們|我们|大家|你們|你们|妳們|有沒有空|有没有空|有空|方便|要不要|好不好|可以|一起|來|来|想|去)+/g, (m) => (/去$/.test(m) ? '去' : '')).replace(/[\s，,？?嗎吗呢吧啊]+$/g, '').replace(/^[\s，,]+/, '');
  return what.length >= 2 ? { day: w.date, what: what.slice(0, 20) } : null;
}
// 自己就是一件事的那一行（「記得交報告」「買牛奶」「明天要早起」）不是標題，不拿來當下面那件的名稱
const CHORE = /^(?:[-*•・]\s*)?(?:记得|别忘|不要忘|要记|提醒(?!事项|您|你)|务必|(?:我)?(?:要|得|该)(?=\S)|(?:买|缴|交|拿|带|领|寄|洗|修|换|订(?!位|房|票)|预约(?!通知|确认|成功)|回(?:复|覆|信|电)|打(?:电话|给)|整理|准备|完成|写)(?!.*(?:日期|时间|通知|公告|说明|会$|课$))\S{1,14}$|(?:今|明|后)天|(?:下|这|本)?(?:周|星期|礼拜)[一二三四五六日天](?!会|报))/;
const topicOf = (src, lines, first) => CHORE.test(fold(lines[first]?.content || '').trim()) ? '' : (looksLikeTitle(lines[first], lines, first) ? plain(lines[first].content) : suggestTitle(src)).replace(/^[【\[][^】\]]{0,10}(?:確認|确认|通知|公告|提醒|成功)[】\]]\s*(?=\S{2})/, '').replace(/^[【\[]|[】\]]/g, '').replace(/\s*\d{1,2}[/月]\d{1,2}日?\s*$/, '').replace(/[+\d][\d\s-]{7,}\d/g, '').replace(/^(\S.+?)(?:說明|说明|時間表|时间表|簡章|简章|須知|须知)$/, '$1').replace(/(?:通知|公告|邀請函?|邀请函?|資訊|资讯|紀錄|记录|事項|事项)$/, '').trim().slice(0, 30);

// 海報常見：名稱自己一行，下面才是日期、時間、地點。往上找離這個日期最近的那個名稱
const OTHER_FIELD = /^(?:费用|票价|主讲人?|讲师|讲者|老师|医师|科别|对象|名额|主办|协办|承办|联络人?|电话|备注|注意事项|携带|座位|网址|报名|内容|流程|票号|订单编号)[^:：]{0,4}[:：]/;
const NUMERIC = /\d\s*[/月点時时:：]\s*\d|\d\s*点/, GREET = /(?:您好|你好|大家好|早安|午安|晚安|同学好|家长好|如下|说明)\s*[:：，,!！]?$/;
function titleAbove(lines, i) {
  for (let k = i - 1, seen = 0; k >= 0 && seen < 3; k--) {
    const l = lines[k], f = fold(l.content || '').trim();
    if (l.kind === 'blank') { if (seen) return ''; continue; } // 隔了空行，再上面是另一件事
    if (!['text', 'heading', 'bullet'].includes(l.kind)) return '';
    if (FIELD.test(f) || PLACE.test(f) || OTHER_FIELD.test(f) || BARE_PLACE.test(f) || NUMERIC.test(f)) { seen++; continue; }
    return f.length >= 2 && f.length <= 40 && !/[。；;]$/.test(f) && !GREET.test(f) ? topicOf(l.content, [l], 0) : '';
  }
  return '';
}
// 日期下面那一兩行是地點：「地點：…」，或整行就是一個場所
function spotBelow(lines, i, now) {
  for (let k = i + 1; k < lines.length && k <= i + 2; k++) {
    const l = lines[k], f = fold(l.content || ''), m = PLACE.exec(f);
    if (l.kind !== 'text' && l.kind !== 'bullet') return null;
    if (m) return [l.start + m[0].length, l.start + l.content.length];
    if (NUMERIC.test(f) || findDates(f, now).length) return null;
    if (BARE_PLACE.test(f) || EN_PLACE.test(f) || CITY_PLACE.test(f)) return [l.start, l.start + l.content.length];
  }
  return null;
}
const CITY_PLACE = /^(?!.*[去到回带再先后和跟找问请得不没会要，,。！!])(?=.*(?:台[北中南东]|新北|基隆|桃园|新竹|苗栗|彰化|南投|云林|嘉义|高雄|屏东|宜兰|花莲|东京|大阪|京都|首尔|香港)).{3,14}$/;
const EN_PLACE = /^[a-z][\w' .-]{2,40}\b(?:park|cent(?:er|re)|hall|museum|theat(?:er|re)|library|building|hotel|studio|school|university|gallery|stadium|arena|room \S+)$/;
// 一行一件的清單：日期在最前面或最後面，其他就是那件事（「1/11 寒假開始」「報名截止：1/15」）
function isDated(l, now) {
  const f = fold(l.content || '').trim().replace(/^第\s*[\d一二三四五六七八九十]+\s*(?:周|次|堂|讲|场|回|天)\s*[:：.、]?\s*/, ''), hits = ['text', 'bullet', 'number'].includes(l.kind) && f.length <= 60 ? findDates(f, now).filter((h) => !h.fuzzy) : [];
  return hits.length > 0 && f.length <= 30 && !/[，,。；;]/.test(f) || hits.some((h) => h.from <= 1 || /^[\s)）.。]*(?:[(（].{1,4}[)）])?\s*$/.test(f.slice(h.to)));
}

// 整行就是一個日期（可以有星期、Day 1）→ 那一天
function dayLine(l, now) {
  if (!['heading', 'text', 'bullet', 'number'].includes(l.kind)) return null;
  const f = fold(l.content).trim(), hits = f.length <= 24 ? findDates(f, now) : [];
  if (hits.length !== 1 || hits[0].fuzzy || hits[0].time) return null;
  const rest = f.slice(0, hits[0].from) + f.slice(hits[0].to);
  return /^(?:day|第)?\s*\d{0,2}\s*天?[\s:：,.\-–—()（）]*(?:(?:周|星期|礼拜)?[一二三四五六日天])?[\s:：)）(（-]*$/.test(rest) || l.kind === 'heading' ? hits[0].date : null;
}

// 括號裡的逗號不算斷句；「12/28 入住、1/1 退房」的頓號兩邊都有時間才斷
function clausesOf(src, s, now) {
  const text = src.slice(s.from, s.to), out = [];
  if (!/\p{Script=Han}/u.test(text)) return [[s.from, s.to]]; // 英文的逗號常在日期中間（Friday, Dec 25）
  let depth = 0, from = 0;
  const cut = (i) => { if (text.slice(from, i).trim()) out.push([s.from + from, s.from + i]); from = i + 1; };
  for (let i = 0; i < text.length; i++) {
    if (/[（(「『【\[]/.test(text[i])) depth++;
    else if (/[）)」』】\]]/.test(text[i])) depth = Math.max(0, depth - 1);
    else if (!depth && /[，,；;。！!？?\n]/.test(text[i])) cut(i);
    else if (!depth && text[i] === '、' && [text.slice(from, i), text.slice(i + 1).split(/[，,；;。、]/)[0]].every((x) => whenOf(fold(x), now).date || whenOf(fold(x), now).clock) && EVENT_WORD.test(fold(text.slice(from, i)))) cut(i);
  }
  cut(text.length);
  return out;
}

// 一個子句裡的日期與時刻 → { date, endDate, fuzzy, day:[from,to], clock:{ from, to, time } }，位置是子句內的
function whenOf(f, now) {
  const hits = findDates(f, now).filter((h) => !DEADLINE.test(f.slice(h.to)) && (MOVED.test(f.slice(0, h.from)) || !UNTIL.test(f.slice(0, h.from)))), sure = hits.filter((h) => !h.fuzzy);
  const moved = sure.find((h) => MOVED.test(f.slice(0, h.from))), hit = moved || sure[0];
  const all = findDates(f, now).filter((h) => !h.fuzzy), next = hit && all.find((h) => h.from > hit.from), joined = next && /^\s*(?:到|至|~|–|—|-|、|和|跟|及|与)\s*$/.test(f.slice(hit.to, next.from)) && !DEADLINE.test(f.slice(next.to));
  const out = { date: hit?.date || null, endDate: joined && next.date > hit.date ? next.date : null, drop: moved ? sure.filter((h) => h.from < moved.from).map((h) => [h.from, h.to]) : [], day: null, clock: null, moved: !!moved };
  if (hit) out.day = [hit.from, hit.time ? dayEnd(f, hit, now) : joined ? next.to : hit.to];
  if (hit) out.day[1] += /^\s*[(（](?:周|星期|礼拜)?[一二三四五六日天][)）]/.exec(f.slice(out.day[1]))?.[0].length || 0; // 「1/22（五）」的星期跟著日期走
  out.clock = findClock(f, out.day ? out.day[1] : 0) || (out.day && findClock(f.slice(0, out.day[0]), 0)) || null;
  return out;
}
// findDates 會把緊接著的時刻一起算進去，這裡要分開
function dayEnd(f, hit, now) {
  for (let i = hit.from + 1; i < hit.to; i++) {
    if (/^\s*[日号]/.test(f.slice(i, hit.to))) continue; // 「11 日 09:10」的日是日期的，不是星期日
    const c = readClock(f.slice(i, hit.to)); if (c && i + c.length === hit.to && findDates(f.slice(hit.from, i), now)[0]?.date === hit.date) return i;
  }
  return hit.to;
}
const RANGE = /^\s*(?:到|至|~|–|—|-|to)\s*/;
function findClock(f, start) {
  for (let i = start; i < f.length; i++) {
    if (!/[\d一二两三四五六七八九十凌清早上中下傍晚半a]/.test(f[i]) || /[\d.:/]/.test(f[i - 1] || '')) continue;
    const c = readClock(f.slice(i));
    if (!c || (/^\s*[一二两三四五六七八九十]/.test(f.slice(i)) && COUNTED.test(f.slice(0, i)))) continue;
    if (DEADLINE.test(f.slice(i + c.length))) return null;
    let to = i + c.length;
    const gap = RANGE.exec(f.slice(to)), end = gap && readClock(f.slice(to + gap[0].length), /晚/.test(f.slice(i, to)));
    if (end) to += gap[0].length + end.length;
    return { from: i + /^\s*/.exec(f.slice(i))[0].length, to, time: c.time };
  }
  return null;
}

// 「期末報告請於（1/5）」「（在 E301）進行口頭報告」：時間、地點拿走後多出來的字
const LEAD_IN = /(?:敬?请|将|预计|预定|拟|暂)*(?:订|定|排)?于\s*$|敬?请在?\s*$/, HELD_AFTER = /^\s*(?:进行|举行|举办|召开)(?=\s*\S{2})/;
// 教室常常只有編號：在 E301、最後面空一格的 E301。航班、車次長得一樣，不算
const ROOM = /(^|[\s,，(（]|在|于|@)\s*([a-z]-?\d{3,4}[a-z]?|[a-z]{2}-?\d{3}[a-z]?)(?![a-z\d])/, RIDE = /航班|班机|飞机|起飞|车次|高铁|火车/;
// 「於活動中心舉辦家長座談會」
const VENUE = /[于在]\s*([^\s,，。;；于在]{2,20}?)\s*(?:举办|举行|召开|进行)/;
function roomIn(f, rest) {
  if (RIDE.test(f)) return null;
  for (const [k, [a, b]] of rest.entries()) { const m = VENUE.exec(f.slice(a, b)); if (!m || !hasContent(f.slice(a + m.index + m[0].length, b))) continue; const from = a + m.index, at = from + m[0].indexOf(m[1]), to = from + m[0].length; return { code: [at, at + m[1].length], rest: [...rest.slice(0, k), ...[[a, from], [to, b]].filter(([x, y]) => f.slice(x, y).trim()), ...rest.slice(k + 1)] }; }
  for (const [k, [a, b]] of rest.entries()) { const m = ROOM.exec(f.slice(a, b)); if (!m) continue; const from = a + m.index + (/[在于]/.test(m[1]) ? 0 : m[1].length), to = a + m.index + m[0].length; return { code: [to - m[2].length, to], rest: [...rest.slice(0, k), ...[[a, from], [to, b]].filter(([x, y]) => f.slice(x, y).trim()), ...rest.slice(k + 1)] }; }
  return null;
}
const neaten = (f, rest, w) => rest.map(([a, b]) => { const before = w.day && b <= w.day[0] && LEAD_IN.exec(f.slice(a, b)), after = HELD_AFTER.exec(f.slice(a, b)); return [a + (after ? after[0].length : 0), before ? a + before.index : b]; }).filter(([a, b]) => f.slice(a, b).trim());
// 「1 月 8 日下午 5 點前繳交書面報告」：是截止日，標在那一天
function dueIn(src, from, f, now) {
  const h = findDates(f, now).find((x) => !x.fuzzy && DEADLINE.test(f.slice(x.to))); if (!h) return null;
  const word = DEADLINE.exec(f.slice(h.to))[0], end = h.to + word.length, tail = src.slice(from + end, from + f.length), closing = /截止|到期/.test(word) && !/\p{L}/u.test(tail);
  const name = tidyTitle(`${src.slice(from, from + h.from).replace(/(?:[自從从由]?即日起|[於于在至到])+\s*$/, '').replace(/(^|[^申邀聘報报])敬?[請请]\s*$/, '$1')}${closing ? src.slice(from + h.to, from + end).trim() : ''}${tail}`.replace(/^[\s，,：:]+/, ''), '');
  return name.length >= 2 ? { ...compose(src, [[from + h.from, from + h.to]]), name: name.slice(0, 40), date: h.date, due: true } : null;
}
// 車票、機票：「07:46 台北 → 10:20 左營」
const TICKET = /(\d{1,2}:\d{2})\s*([\u4e00-\u9fff]{2,8})\s*(?:→|->|➜|⇒|-|—|~|到|至)\s*(\d{1,2}:\d{2})\s*([\u4e00-\u9fff]{2,8})/, BY = /高铁|台铁|火车|客运|机票|航班|船票/;
function ticketIn(src, from, f, now, all) {
  const m = TICKET.exec(f), day = m && findDates(f, now).find((h) => !h.fuzzy); if (!day) return null;
  const at = from + m.index, by = BY.exec(fold(all)), say = (w) => { const i = m[0].indexOf(w); return src.slice(at + i, at + i + w.length); };
  return { ...compose(src, [`${day.date} ${m[1].padStart(5, '0')}`]), name: `${by ? all.slice(by.index, by.index + 2) + ' ' : ''}${say(m[2])} → ${say(m[4])}`, date: day.date, until: m[3].padStart(5, '0') };
}

// 「媽：1/2 中午…」是誰說的，不是名稱
const SPEAKER = /^\s*(?:妈妈?|爸爸?|姐姐?|哥哥?|弟弟?|妹妹?|奶奶|爷爷|外婆|外公|阿[嬷公姨]|老师|老板|[^\s:：]{1,3}(?:老师|同学|经理|主任|助教))\s*[:：]\s*(?=.{4})/;
function fromSentence({ src, now, today, topic, every, due, chat }, s, carry) {
  const list = clausesOf(src, s, now), out = [], who = list.length ? saidBy(chat, fold(src.slice(...list[0]))) : 0; if (who) list[0][0] += who;
  let day = carry; // 同一句後面只寫時刻的，沿用前面說過的日期
  if (ASKING.test(fold(s.text).trim())) return out;
  const ride = ticketIn(src, s.from, fold(src.slice(s.from, s.to)), now, src); if (ride && ride.date >= today) return [{ ...ride, span: [s.from, s.to] }];
  for (let i = 0; i < list.length; i++) {
    const [from, to] = list[i], f = fold(src.slice(from, to)), w = whenOf(f, now);
    if (w.date) day = w.date;
    if (EVERY.test(f)) { if (WEEKLY.test(f) && w.clock && (EVENT_WORD.test(f) || FIELD.test(f))) out.push({ ...compose(src, [[from + (FIELD.exec(f)?.[0].length || 0), to]]), span: [from, to], topic }); continue; }
    const last = due && !w.date && !w.clock && dueIn(src, from, f, now); if (last && last.date >= today) { out.push({ ...last, span: [from, to], topic }); continue; }
    if (!(w.date || day) || (w.date || day) < today || UNSURE.test(f) || (CANCELLED.test(f) && !(every && /停课|停班/.test(f)))) continue;
    if (!w.clock && !(w.date && (every || EVENT_WORD.test(f)))) continue;
    if (moody(f, w)) continue;
    if (w.clock && (w.date || day) === today && w.clock.time < timeOf(now)) continue; // 今天已經過了的時間是在記錄，不是在約
    const plain = restOf(f, w), room = roomIn(f, plain); let rest = neaten(f, room?.rest || plain, w), j = i + 1;
    if (String(rest) !== String(plain)) w.moved = true; // 有拿掉東西，就不能照抄原文那一段
    // 「下週二下午三點，在三樓會議室開會」：這一段只有時間，事情寫在下一段
    const pieces = [];
    while (!hasContent(rest.map(([a, b]) => f.slice(a, b)).join('')) && !pieces.length && j < list.length && !whenOf(fold(src.slice(...list[j])), now).date) { pieces.push(list[j]); j++; }
    const next = placeAt(src, list, j, now, !!chat && !w.date), place = room && !next.length ? [' 地點：', [from + room.code[0], from + room.code[1]]] : next, inside = next.length ? list[j][1] : 0, prev = out[out.length - 1], bare = rest.map(([a, b]) => f.slice(a, b)).join('').trim();
    const here = w.clock && !w.date && prev?.open && prev.end === i - 1 && BARE_PLACE.test(bare); // 「下週三晚上吃熱炒，七點老地方」
    if (w.clock && !w.date && prev?.open && prev.end === i - 1 && (ENTRY.test(bare) || here)) {
      const where = here ? [' 地點：', ...rest.map(([a, b]) => [from + a, from + b])] : place, part = PART.test(f.slice(w.clock.from)) ? null : prev.open.part;
      Object.assign(prev, compose(src, [...prev.open.day, ' ', ...(part ? [part] : []), [from + w.clock.from, from + w.clock.to], ...prev.open.rest, ...where]), { span: [prev.span[0], !here && inside ? inside : to], open: null });
      continue;
    }
    if (w.clock && !w.date && prev?.clock && prev.end === i - 1 && !prev.until && w.clock.time > prev.clock && (OVER.test(bare) || (DEPART.test(fold(src.slice(...prev.span))) && ARRIVE.test(bare)))) { prev.until = w.clock.time; prev.span = [prev.span[0], to]; prev.end = i; continue; }
    const head = w.date ? [[from + w.day[0], from + w.day[1]]] : [`${day} `], open = w.clock ? null : openOf(from, f, head, rest, pieces);
    out.push({ ...compose(src, [...(w.date ? arrange(from, w, rest, f) : [`${day} `, ...arrange(from, w, rest, f)]), ...pieces.flatMap((p) => [' ', p]), ...place]), span: [from, inside ? inside : pieces.length ? pieces[pieces.length - 1][1] : to], date: w.date || day, endDate: w.endDate, topic, open, clock: w.clock?.time || null, end: j - 1 });
    if (pieces.length) i = j - 1;
  }
  return out;
}
// 還沒說幾點的事先記著，下一段的時刻接得上；「晚上」要跟著時刻走，不然七點會變成早上
const PART = /^\s*(?:凌晨|清晨|早上|上午|中午|下午|傍晚|晚上|晚间|夜里|半夜|今晚|明晚|am|pm)/;
function openOf(from, f, head, rest, pieces) {
  const segs = rest.map((x) => [...x]), m = segs.length ? PART.exec(f.slice(...segs[0])) : null, part = m ? [from + segs[0][0], from + segs[0][0] + m[0].length] : null;
  if (m) segs[0][0] += m[0].length;
  return { day: head, part, rest: [...segs.flatMap(([a, b]) => [' ', [from + a, from + b]]), ...pieces.flatMap((p) => [' ', p])] };
}
// chat：聊天裡約好時間以後緊接著的短短一段（「六點半，西門町老四川」）就是地點
const SHORT_PLACE = /^\s*(?!.*[去到回带再先后和跟找问请得不没会要我你他好])[\u4e00-\u9fff][\u4e00-\u9fffa-z\d]{1,11}\s*$/;
function placeAt(src, list, j, now, chat) {
  if (j >= list.length) return [];
  const g = fold(src.slice(...list[j])), m = PLACE_CLAUSE.exec(g) || ((j === list.length - 1 && BARE_PLACE.test(g)) || (chat && SHORT_PLACE.test(g) && !EVENT_WORD.test(g)) ? [''] : null), w = m && whenOf(g, now);
  return m && !w.date && !w.clock && !UNSURE.test(g.slice(m[0].length)) ? [' 地點：', [list[j][0] + m[0].length, list[j][1]]] : [];
}
const timeOf = (now) => String(now).slice(11, 16);
const hasContent = (t) => /[\p{L}\p{N}]/u.test(t.replace(/^[\s的在約约是於于,，:：()（）]+|[\s()（）]+$/g, '').replace(/^(?:星期|周|礼拜)?[一二三四五六日]$/, ''));

// 日期、時刻以外的部分（子句內的位置）；括號被挖空就整個拿掉
function restOf(f, w) {
  const cuts = [w.day, w.clock && [w.clock.from, w.clock.to], ...w.drop].filter(Boolean).sort((a, b) => a[0] - b[0]), out = [];
  let at = 0;
  for (const [a, b] of cuts) { if (a > at) out.push([at, a]); at = Math.max(at, b); }
  if (at < f.length) out.push([at, f.length]);
  return out;
}
// 日期和時刻本來就排在一起時照原文；分散在各處（12/28 桃園 08:50 起飛）就把日期、時刻提到前面
function arrange(from, w, rest, f) {
  const abs = ([a, b]) => [from + a, from + b], clock = w.clock && [w.clock.from, w.clock.to];
  const near = !w.moved && !(w.day && /[:：]\s*$/.test(f.slice(0, w.day[0]))) && (!w.day || !clock || (clock[0] >= w.day[1] && clock[0] - w.day[1] <= 1)), end = rest.length ? Math.max(rest[rest.length - 1][1], w.day?.[1] || 0, clock?.[1] || 0) : Math.max(w.day?.[1] || 0, clock?.[1] || 0);
  if (near) return [abs([0, end])];
  return [...(w.day ? [abs(w.day)] : []), ...(clock ? [' ', abs(clock)] : []), ...rest.flatMap((r) => [' ', abs(r)])];
}

const LEAVE = /^(?:退房|回程|离开|结束|返回)(?:日期|时间|日期时间)?\s*[:：]\s*/; // 「入住日期／退房日期」是同一件事的頭和尾
// 「日期：…／時間：…／地點：…」分行寫的邀請、會議紀錄：合成一件，名稱用「活動名稱：」或文章標題。
function fromFields({ src, now, today, topic }, lines, first, rows = 12) {
  const used = new Set(), when = [], span = [Infinity, 0];
  let place = null, name = null, leave = null;
  lines.slice(first, first + rows).forEach((l, i) => {
    const f = fold(l.content), read = (re) => { const m = re.exec(f); return m && [l.start + m[0].length, l.start + l.content.length]; }, a = read(FIELD), b = read(PLACE), c = read(NAME), d = read(LEAVE);
    if (d && when.length) { const w = whenOf(fold(src.slice(...d)), now); if (w.date) { leave = w; span[1] = Math.max(span[1], l.to); used.add(first + i); } return; }
    if (!a && !b && !c) return;
    if (a) { when.push(a); span[0] = Math.min(span[0], l.start); span[1] = Math.max(span[1], l.to); used.add(first + i); }
    else if (b) { place ||= b; used.add(first + i); }
    else name ||= c;
  });
  const joined = when.map((x) => src.slice(...x)).join(' '), hit = when.length && findDates(joined, now)[0];
  if (!hit || hit.date < today) return used.size && hit ? { used, event: null } : null;
  const title = name ? name : topic, parts = [...when.flatMap((x) => [x, ' ']), title, ...(place ? [' 地點：', place] : [])];
  return { used, timed: !!whenOf(fold(joined), now).clock, event: { ...compose(src, parts), topic, span, date: hit.date, endDate: leave?.date > hit.date ? leave.date : null, ...(leave?.clock && { until: leave.clock.time }) } };
}

// 行程表、課表：表頭有時間和活動兩欄；有「負責人、期限」的是分工表，那是待辦
const COL = { when: /日期|时间|date|time/, what: /活动|行程|内容|事项|项目|课程|主题|节目|event|session|topic/, where: /地点|教室|场地|place|room|venue/ };
function fromTables({ src, now, today }, lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].kind !== 'table' || lines[i - 1]?.kind === 'table' || lines[i - 1]?.kind === 'tablerule') continue;
    const head = lines[i].cells.map(fold), find = (re) => head.map((h, k) => (re.test(h) ? k : -1)).filter((k) => k >= 0), when = find(COL.when), what = find(COL.what)[0], where = find(COL.where)[0];
    if (!when.length || what === undefined || head.some((h) => /负责|期限|截止|owner|due|状态/.test(h))) continue;
    let day = null;
    for (let j = i + 1; j < lines.length && ['table', 'tablerule'].includes(lines[j].kind); j++) {
      const l = lines[j], cells = l.cells;
      if (!cells) continue;
      const time = when.map((k) => cells[k]).filter(Boolean).join(' '), w = whenOf(fold(time), now);
      if (w.date) day = w.date;
      if (!day || day < today || !w.clock || !cells[what]) continue;
      out.push({ ...compose(src, [`${day} ${time.slice(w.clock.from, w.clock.to)} ${plain(cells[what])}${cells[where] ? ` 地點：${plain(cells[where])}` : ''}`]), span: [l.from, l.to], date: day, endDate: null });
    }
  }
  return out;
}
