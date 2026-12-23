// 從文章裡找「約好的時間」。nl/ 是替一句指令設計的，整句文章直接丟過去，補充說明也會變成行程；
// 所以先切成子句，把「哪一天、幾點、什麼事、在哪裡」挑出來拼成一句乾淨的話，再交給它解析。
//   extractEvents(text, ctx) → Promise<Draft[]>（每筆多一個 span：原文裡講這件事的位置；nl/ 不在就是空陣列）
import { fold } from './hans.mjs';
import { sentenceSpans } from './seg.mjs';
import { parseLines, plain } from './lines.mjs';
import { epoch, findDates, localDate, readClock } from './when.mjs';
import { looksLikeTitle } from './keywords.mjs';
import { suggestTitle } from './title.mjs';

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
const FIELD = /^(?:(?:活动|会议|聚会|上课|考试|集合|演出)?(?:日期|时间|日期时间)|date|time|when)\s*[:：]\s*/;
const PLACE = /^(?:(?:活动|会议|聚会|集合|上课|演出)?(?:地[点址]|场地|教室)|place|location|where|venue)\s*[:：]\s*/;
const NAME = /^(?:(?:活动|会议|聚会|课程|讲座)?(?:名称|主题|标题)|event|title|topic)\s*[:：]\s*/;
const PLACE_CLAUSE = /^\s*(?:(?:(?:集合|活动|会议|聚会)?地点|场地|教室)(?:就|选|订)?(?:在|是在?|为|:|：)|(?:就|选|一样|同样|都|还是|仍然?|也)*(?:在|是在|为|:|：))\s*(?=.{2,20}$)/;
// 「16:00，教堂」：最後一段只有一個場所，也是地點
const BARE_PLACE = /^\s*(?!.*[去到回带再先后和跟找问请得不没会要])\S{0,10}(?:教堂|餐厅|咖啡[厅馆店]|会议室|教室|礼堂|饭店|酒店|会馆|中心|图书馆|体育馆|公园|门口|出口|车站|捷运站|机场|诊所|医院|学校|办公室|老地方|我家|[\u4e00-\u9fff]店|门市|体育场|剧场|剧院|球场|广场|百货|健身房|工作室|教会|校区|园区|道馆|书局|影城|车站|月台|航厦|线上|zoom|google meet|teams)\s*$/;
const ENTRY = /^(?:准时|再|才|就)*(?:入场|进场|开场|开始|开演|开席|开桌|上菜|集合|报到|到场|见|碰面)?$/; // 「下週四尾牙，六點半入場」是同一件事
const WEAK_TITLE = /^(?:约|要|会|再|先|就|准时|第.{1,2}次|下次|这次|本次)*(?:过来|到|到达|抵达|见|见面|碰面|集合|出发|开始|举行|举办|进行|来|去|会议|开会|聚会|活动|到府|上课|考试|call|meeting)?$/;

export async function extractEvents(text, ctx = {}) {
  const parse = ctx.parseSchedule || await loadParser();
  if (!parse || !ctx.now) return [];
  const { parseSchedule, ...rest } = ctx, src = String(text ?? ''), out = [];
  for (const c of candidates(src, ctx.now)) {
    let items;
    try { items = (await parse(c.text, rest))?.items || []; } catch { continue; } // 一句話解析不了，不影響其他句
    const d = pickOne(items.map(asEvent));
    if (d) out.push(finish(d, c, src));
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

function finish(d, c, src) {
  const title = tidyTitle(d.title || '', c.topic), spans = (d.spans || []).flatMap((s) => toSource(s, c.at, src));
  const out = { ...d, title, spans, span: c.span };
  if (out.location) out.location = out.location.replace(/[。.，,\s]+$/, '');
  if (c.until && out.start) Object.assign(out, { end: c.until, durationMin: minutes(c.until) - minutes(out.start) });
  if (!d.date && c.date && !d.recurrence) out.date = c.date; // 解析器沒認出來的日期寫法，用這邊認到的補上
  if (c.endDate && !(d.endDate > d.date)) Object.assign(out, { date: c.date, endDate: c.endDate, recurrence: null });
  return out;
}
const minutes = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const LABELLED = /^(?:課程|课程|活動|活动|行程|日程|預約|预约|提醒|行事曆|日历|場次|场次)\s*[:：]\s*(?=\S)/;
const HEARSAY = /^[^\s，,]{1,4}(?:說|说|通知|提醒)(?:要|會|会)?/, PROMISED = /(?:約好|约好|約了|约了|說好|说好|約定|约定)(?:要|了)?/;
// 「08:50 起飛，12:20 抵達濟州」是同一趟：抵達的時間就是結束時間
const DEPART = /起飞|出发|发车|开船|航班|班机|搭|离开/, ARRIVE = /^\s*(?:会|就|再|约|预计)?(?:抵达|到达|飞抵|降落|抵|到)(?!期|府|场|底)\S{0,12}(?:\s\S{1,12})?\s*$/, OVER = /^\s*(?:会|就|再|约|预计|大概)?(?:结束|散会|散场|解散|下课|返校|返回|回程|回到)\S{0,6}\s*$/;
const LEFTOVER = /[\s，,：:]*(?:(?:預計|预计|固定|都|就|訂|订|安排|(?:定|排|約|约)(?=在|於|于|到)|(?:改|延|移|挪|提前|順延|顺延|延後|延后)(?:到|至|成|在)?|是|為|为|在|於|于)+|(?:(?:is|are|was|will be)\s+)?(?:scheduled|set|planned|booked|moved|confirmed)?\s*(?:for|to|at|on|is|are))?[\s，,：:。.]*$/i; // 時間拿走後剩下的「…訂在」「… is scheduled for」
const closeUp = (s) => s.replace(/\s+/g, ' ').replace(/([\p{Script=Han}）)]) (?=[\p{Script=Han}（(])/gu, '$1');
function tidyTitle(title, topic) {
  const bare = title.replace(LABELLED, '').replace(PROMISED, '').replace(/^[約约](?=.{2})(?!會|会|談|谈|診|诊)/, '').replace(/^的/, '').replace(HEARSAY, '').replace(LEFTOVER, ''), t = closeUp(bare.trim() || title.trim()), weak = WEAK_TITLE.test(fold(t).replace(/\s/g, ''));
  if (!weak) return t;
  return !topic || fold(topic).includes(fold(t)) ? topic || t : `${topic} ${t}`.slice(0, 40);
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
function candidates(src, now) {
  const lines = parseLines(src), today = localDate(now), first = lines.findIndex((l) => l.kind !== 'blank' && l.kind !== 'meta');
  if (first < 0) return [];
  const scene = { src, now, today, topic: topicOf(src, lines, first) }, head = fromFields(scene, lines, first), out = head?.event ? [head.event] : [];
  out.push(...fromTables(scene, lines));
  let carry = null; // 「12/28（一）」自己一行，下面的「08:50 起飛」都算那一天
  const daily = new Map(lines.map((l, i) => [i, dayLine(l, now)]).filter(([, d]) => d));
  let seen = -1;
  for (const s of sentenceSpans(src, lines)) {
    for (let i = seen + 1; i <= s.line; i++) { if (daily.has(i)) carry = daily.get(i); else if (lines[i].kind === 'heading') carry = null; }
    seen = s.line;
    const l = lines[s.line];
    if (['code', 'meta', 'table', 'quote', 'todo'].includes(l.kind) || head?.used.has(s.line)) continue;
    const f = fold(s.text);
    if (PAST.test(f) || NEWS.test(f)) continue;
    out.push(...fromSentence(s.line === first ? { ...scene, topic: '' } : scene, s, daily.has(s.line) ? null : carry));
  }
  return out.map((c) => ({ topic: scene.topic, ...c }));
}
const topicOf = (src, lines, first) => (looksLikeTitle(lines[first], lines, first) ? plain(lines[first].content) : suggestTitle(src)).replace(/^[【\[]|[】\]]/g, '').replace(/\s*\d{1,2}[/月]\d{1,2}日?\s*$/, '').replace(/[+\d][\d\s-]{7,}\d/g, '').replace(/(?:通知|公告|邀請函?|邀请函?|資訊|资讯|紀錄|记录|事項|事项)$/, '').trim().slice(0, 30);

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
  for (let i = hit.from + 1; i < hit.to; i++) { const c = readClock(f.slice(i, hit.to)); if (c && i + c.length === hit.to && findDates(f.slice(hit.from, i), now)[0]?.date === hit.date) return i; }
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

function fromSentence({ src, now, today, topic }, s, carry) {
  const list = clausesOf(src, s, now), out = [];
  let day = carry; // 同一句後面只寫時刻的，沿用前面說過的日期
  if (ASKING.test(fold(s.text).trim())) return out;
  for (let i = 0; i < list.length; i++) {
    const [from, to] = list[i], f = fold(src.slice(from, to)), w = whenOf(f, now);
    if (w.date) day = w.date;
    if (EVERY.test(f)) { if (WEEKLY.test(f) && w.clock && EVENT_WORD.test(f)) out.push({ ...compose(src, [[from, to]]), span: [from, to], topic }); continue; }
    if (!(w.date || day) || (w.date || day) < today || UNSURE.test(f) || CANCELLED.test(f)) continue;
    if (!w.clock && !(w.date && EVENT_WORD.test(f))) continue;
    if (w.clock && (w.date || day) === today && w.clock.time < timeOf(now)) continue; // 今天已經過了的時間是在記錄，不是在約
    let rest = restOf(f, w), j = i + 1;
    // 「下週二下午三點，在三樓會議室開會」：這一段只有時間，事情寫在下一段
    const pieces = [];
    while (!hasContent(rest.map(([a, b]) => f.slice(a, b)).join('')) && !pieces.length && j < list.length && !whenOf(fold(src.slice(...list[j])), now).date) { pieces.push(list[j]); j++; }
    const place = placeAt(src, list, j, now), prev = out[out.length - 1], bare = rest.map(([a, b]) => f.slice(a, b)).join('').trim();
    const here = w.clock && !w.date && prev?.open && prev.end === i - 1 && BARE_PLACE.test(bare); // 「下週三晚上吃熱炒，七點老地方」
    if (w.clock && !w.date && prev?.open && prev.end === i - 1 && (ENTRY.test(bare) || here)) {
      const where = here ? [' 地點：', ...rest.map(([a, b]) => [from + a, from + b])] : place, part = PART.test(f.slice(w.clock.from)) ? null : prev.open.part;
      Object.assign(prev, compose(src, [...prev.open.day, ' ', ...(part ? [part] : []), [from + w.clock.from, from + w.clock.to], ...prev.open.rest, ...where]), { span: [prev.span[0], !here && place.length ? list[j][1] : to], open: null });
      continue;
    }
    if (w.clock && !w.date && prev?.clock && prev.end === i - 1 && !prev.until && w.clock.time > prev.clock && (OVER.test(bare) || (DEPART.test(fold(src.slice(...prev.span))) && ARRIVE.test(bare)))) { prev.until = w.clock.time; prev.span = [prev.span[0], to]; prev.end = i; continue; }
    const head = w.date ? [[from + w.day[0], from + w.day[1]]] : [`${day} `], open = w.clock ? null : openOf(from, f, head, rest, pieces);
    out.push({ ...compose(src, [...(w.date ? arrange(from, w, rest, f) : [`${day} `, ...arrange(from, w, rest, f)]), ...pieces.flatMap((p) => [' ', p]), ...place]), span: [from, place.length ? list[j][1] : pieces.length ? pieces[pieces.length - 1][1] : to], date: w.date || day, endDate: w.endDate, topic, open, clock: w.clock?.time || null, end: j - 1 });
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
function placeAt(src, list, j, now) {
  if (j >= list.length) return [];
  const g = fold(src.slice(...list[j])), m = PLACE_CLAUSE.exec(g) || (j === list.length - 1 && BARE_PLACE.test(g) ? [''] : null), w = m && whenOf(g, now);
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

// 「日期：…／時間：…／地點：…」分行寫的邀請、會議紀錄：合成一件，名稱用「活動名稱：」或文章標題。
function fromFields({ src, now, today, topic }, lines, first) {
  const used = new Set(), when = [], span = [Infinity, 0];
  let place = null, name = null;
  lines.slice(first, first + 12).forEach((l, i) => {
    const f = fold(l.content), read = (re) => { const m = re.exec(f); return m && [l.start + m[0].length, l.start + l.content.length]; }, a = read(FIELD), b = read(PLACE), c = read(NAME);
    if (!a && !b && !c) return;
    if (a) { when.push(a); span[0] = Math.min(span[0], l.start); span[1] = Math.max(span[1], l.to); used.add(first + i); }
    else if (b) { place ||= b; used.add(first + i); }
    else name ||= c;
  });
  const joined = when.map((x) => src.slice(...x)).join(' '), hit = when.length && findDates(joined, now)[0];
  if (!hit || hit.date < today) return used.size && hit ? { used, event: null } : null;
  const title = name ? name : topic, parts = [...when.flatMap((x) => [x, ' ']), title, ...(place ? [' 地點：', place] : [])];
  return { used, event: { ...compose(src, parts), span, date: hit.date, endDate: null } };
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
