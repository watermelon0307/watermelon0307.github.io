// 跟誰、在哪裡。輸入是折好的文字與一段範圍，回傳的位置都是整句的位置，名字由呼叫端從原文取。
import { Y, R, G, at, matchFrom } from './fold.mjs';
import { startsAction, EVENT_WORD, PEOPLE, PLACES, CONJ_WORD } from './lexicon.mjs';
import { HIDE } from './when.mjs';

const BREAK = /[\s,。;、!?:()\n\ue000\ue001]/, HAN = /[\u4e00-\u9fff]/;

// ---- 人 ----
const { ROLE, GROUP_HEAD, TITLE, SURNAME, NICK_STOP } = PEOPLE;
const OWNER = '(?:我們?|他們?|她們?|你們?)?(?:的)?', NICK_TAIL = `(?![${NICK_STOP}])[\\u4e00-\\u9fff]`;
const NAMES = [
  Y`${OWNER}(?:${GROUP_HEAD})*(?:的)?(?:${ROLE})(?:們)?(?!節|裝|會(?!面|合|談)|證|費|帽)`, Y`${SURNAME}(?:[\u4e00-\u9fff]{1,2})?${TITLE}`, Y`[小阿老大]${NICK_TAIL}(?:${TITLE})?`, Y`${SURNAME}[\u4e00-\u9fff]{1,2}`
];
const LATIN_NAME = /[a-z][a-z.'-]*[a-z](?:\s[a-z][a-z.'-]*[a-z])?/y, NOT_LATIN_NAME = /^(?:the|a|an|my|our|for|at|on|in|to|about|zoom|teams|meet|line|google|webex|team|everyone|all|it|you|me)\b/;
const COMPANION = G`叫上|揪上?|約上|找上|拉上|邀上|算上|跟|和|與|同|約|找|陪|帶|邀請?|見|with\s`, NEEDS_EDGE = R`^(?:揪|和|與|同|見)$`, IS_BELT = R`[皮地錄音繃領膠腰全熱連附順一溫寬聲絲緞彩磁]$`, STRICT = R`^(?:約|找|陪|帶|邀請?|見|同)$`, AND = Y`\s*(?:、|,|和|跟|與|及|以及|還有|and\s|&)\s*`;
const TOGETHER = R`^一[起塊同道]`, AFTER_NAME = Y`\s*(?:$|[\s,。;、!?()\ue000\ue001]|在|去|到|一起|一塊|約|的|還有|和|跟|與|及|討論|開|吃|喝|聊|見|碰|談|and\b|at\b|on\b)`, NOT_NAME = R`^(?:小(?:時|組|吃|說|心|型|學|費|孩子|朋友家)|大(?:概|約|學|樓|餐|會|致|部分|掃除)|老(?:家|街|歌|店|是|地方)|阿(?:里山|勃勒))`;

function latinName(s, i, text) {
  const m = at(LATIN_NAME, s, i);
  if (!m || NOT_LATIN_NAME.test(m[0])) return 0;
  const [first, second] = m[0].split(/\s/);
  // 兩個字都是大寫開頭才當作全名（Amy Chen），否則只取第一個字
  return second && /^[A-Z]/.test(text[i]) && /^[A-Z]/.test(text[i + first.length + 1]) ? m[0].length : first.length;
}
const goesOn = (s, i) => !!at(AFTER_NAME, s, i) || startsAction(s, i) || EVENT_WORD.exec(s.slice(i, i + 8))?.index === 0;
// 常見的名字用字：「表弟志豪去打球」的志豪是名字，「老師線上講解」的線上不是
const GIVEN = R`^[志豪雅婷怡君建宏淑芬俊傑佳瑋冠宇承恩妍宥詠晴涵柏翰彥廷穎欣瑜詩思妤宗哲維德凱威珊慧玲惠麗秀英偉銘峰嘉仁信義哲昱翔宸睿軒庭萱蓁芸琪瑄蓉鈺雯珮琳靜宜筑筠芳萍娟娥昇勳賢祥裕榮茂霖琦琪皓丞奕辰諺紹崇毅翊倫齊澤琮瑋彤薇甄妮婕倩菁]{2}`;
// 後面接的英文大寫字不一定是名字：Demo 產品、Review 進度
const NOT_PERSON = /^(?:demo|review|call|meet|sync|brainstorm|kick|onsite|lunch|dinner|brunch|coffee|zoom|pitch|follow|check|confirm|discuss|update|project|budget|party|movie|email|mail|line|slack|debug|deploy|release|design|data|report|chat|talk)/;
/** 「同事小王」「設計師 Ivy」「表弟志豪」：稱呼後面的名字一起算。回名字的長度。 */
function calledAt(s, i, text, end) {
  const gap = s[i] === ' ' ? 1 : 0, j = i + gap;
  if (/^[A-Z][a-z]/.test(text.slice(j, j + 2))) { const n = NOT_PERSON.test(s.slice(j, j + 12)) ? 0 : latinName(s, j, text); return n && j + n <= end ? gap + n : 0; }
  if (gap) return 0;
  if (GIVEN.test(s.slice(i, i + 2)) && i + 2 <= end && goesOn(s, i + 2)) return 2;
  const n = nameAt(s, i, text, end, true);
  return n && !at(NAMES[0], s, i) ? n : 0;
}
function nameAt(s, i, text, end, strict) {
  if (/[a-z]/.test(s[i] ?? '')) return latinName(s, i, text);
  for (const [k, re] of NAMES.entries()) {
    const hit = at(re, s, i), len = hit && hit[0].length + (k ? 0 : calledAt(s, i + hit[0].length, text, end));
    if (!hit || i + len > end) continue;
    // 「帶媽媽看醫生」的媽媽是人；「帶寶寶手冊」的寶寶不是
    if (strict && !goesOn(s, i + len)) return 0;
    if (k && NOT_NAME.test(s.slice(i, i + 5))) return 0;
    // 只憑姓氏猜的名字（林志明），後面要接得下去才算
    if (k === 3) { const size = [3, 2].find((n) => len >= n && !(n === 3 && TOGETHER.test(s.slice(i + 2, i + 4))) && (at(AFTER_NAME, s, i + n) || startsAction(s, i + n))); if (size) return size; continue; }
    return len;
  }
  if (strict) return 0;
  // 不認識的名字：兩三個字、後面馬上是動作（跟佳蓉吃飯），或接著另一個認得出來的人（跟雅婷和阿傑）
  // 「跟銀行對保」的銀行是單位，不是人
  const fits = (n) => (startsAction(s, i + n) || beforeName(s, i + n, text, end)) && !known(s, i, i + n);
  return [2, 3].find((n) => i + n < end && [...s.slice(i, i + n)].every((c) => HAN.test(c) && !NICK_STOP.includes(c)) && !startsAction(s, i) && fits(n)) ?? 0;
}
function beforeName(s, i, text, end) { const m = at(AND, s, i), next = m && i + m[0].length; return !!next && next < end && nameAt(s, next, text, end, true) > 0; }
let lastText = '', lastArea = '';
/** 「和平、跟鞋、參與」裡的字不是連接詞，先遮起來。同一句會問很多次，記住上一次的結果。 */
export function hideConj(s) {
  if (s !== lastText) { lastArea = s.replace(CONJ_WORD, (m) => HIDE.repeat(m.length)); lastText = s; }
  return lastArea;
}
/** 找出一起的人。回 [{ from, to }]。 */
export function findPeople(s, from, to, text) {
  const area = hideConj(s), out = [];
  for (const m of area.slice(from, to).matchAll(COMPANION)) {
    const start = from + m.index, word = m[0].trim();
    if (out.some((p) => start < p.to) || (start > from && (NEEDS_EDGE.test(word) ? !BREAK.test(area[start - 1]) : word === '带' && IS_BELT.test(area[start - 1])))) continue;
    let i = start + m[0].length + /^\s*/.exec(area.slice(start + m[0].length))[0].length;
    for (let len; (len = nameAt(area, i, text, to, STRICT.test(word))); ) {
      out.push({ from: i, to: i + len, lead: start });
      const next = at(AND, area, i + len);
      if (!next) break;
      i += len + next[0].length;
    }
  }
  return out;
}

// ---- 地點 ----
const { TAIL, EXTRA, CITY, SPOT } = PLACES;
const PRE = '[^\\s,。;、!?:()\\ue000\\ue001]', KNOWN = [Y`${PRE}{0,10}${TAIL}(?:${EXTRA})*(?:\s?[a-z](?![a-z]))?`, Y`${PRE}{0,6}(?:${SPOT.replace('|家裡|家|', '|')})(?:${EXTRA})*`, Y`(?:我們?|他|她|你|[小阿老]${NICK_TAIL}|${ROLE})?家裡?(?![人具電事])`, Y`(?:${CITY})(?:市|縣)?`];
const NO = '(?:\\d+|[一二三四五六七八九十百]+)', ADDRESS = G`(?:${CITY})?(?:[市縣]?${PRE}{1,3}[區鄉鎮市])?[\u4e00-\u9fff]{1,5}(?:路|街|大道)(?:[一二三四五六七八九十\d]段)?(?:${NO}巷)?(?:${NO}弄)?${NO}號(?:之${NO})?(?:${NO}樓)?`;
const LABEL = G`(?:集合)?(?:地點|位置|場地|地址|會場)\s?(?:選?在|是|為|:)?\s?([^,。;\n\ue001]{1,30})`, ROOM_AT = G`(?:會議室|教室|包廂|考場|診間|場地)\s?(?:就)?(?:在|是|:)\s?([^,。;\n\ue001]{1,24})`, SIGN = G`@\s?([^\s,。;\n\ue001]{1,24})`;
const TOOL = '(teams|zoom|google\\s?meet|webex|skype|discord|line|facetime|slack)', VIA = G`(?:用|透過|以|在|@|via\s|on\s|over\s|using\s)\s?${TOOL}(?:上|視訊|線上)?(?![a-z])\s*`, TOOL_NAME = { teams: 'Teams', zoom: 'Zoom', webex: 'Webex', skype: 'Skype', discord: 'Discord', line: 'LINE', facetime: 'FaceTime', slack: 'Slack' };
const ONLINE = R`線上(?!購物|訂|買|課程平台|遊戲|報名|申請|繳|刷)|\bonline\b`;
const IN = G`(?:約|選|就)?在(?!忙|意|職|乎|此|於|做|想|進行|線|學(?![校餐生])|讀(?!書館|冊)|寫|準備|找|等|即|所|內(?![湖門埔壢惟灣])|外(?![雙澳埔送國])|前(?![鎮金])|後(?![壁龍里山火站]))`, STANDING = /[正现实存自不好]$/, GO = G`(?:前往|抵達|飛往|去|到|回|赴|飛)`, HELD = Y`\s*(?:舉行|舉辦|進行|開始)`, AT_EN = /(?:^|[\s\ue001])at\s+([a-z][a-z0-9'&. -]{1,28}?)(?=$|[,。;\n\ue001]|\s(?:with|for|about|to)\b)/g;
const TRIP = G`(?:出差|旅行|旅遊|自由行)\s?((?:${CITY})(?:市|縣)?)`;
// 「羽球（大安運動中心 3F）」「週會（線上）」
const IN_PAREN = G`\(\s*(?:在|於)?\s*([^()\n]{2,30}?)\s*\)`, ONLINE_ONLY = R`^(?:線上|視訊|遠端|online)$`;
const CUT = Y`跟|和|與|到|去|等|找|幫|一起`, MEET = Y`(?:見面?|碰面|會合|集合|碰頭)(?=$|[\s,。;!\ue001])`, NOT_PLACE_END = R`(?:上|中|時|下|期間|之前|之後|以前|以後|前|後|內|的)$`;

// 「國北教大」「演講廳」裡的字像動作，其實是名字的一部分
const IN_NAME = Y`教大|教育大學|教學|演講廳|演藝|表演廳|展演|展覽|會議廳`;
// 「在（國北教大演講廳）舉行」：後面說了在這裡辦、在這裡集合，中間整段就是地點
const FAR = Y`([^\s,。;、!?:()\ue000\ue001]{2,24}?)\s*(?=舉行|舉辦|召開|集合|會合|報到|碰面|碰頭|見面)`, NOT_SPOT = R`跟|和|與|一起|然後|[完好了過後前時]$`;
// 「在」後面到動作或停頓為止
function region(s, i, end) {
  let j = i;
  while (j < end && j - i < 16 && !BREAK.test(s[j])) { if (j > i && !at(IN_NAME, s, j) && (at(CUT, s, j) || startsAction(s, j))) break; j++; }
  return j;
}
// 「跟銀行對保、和飯店確認訂位」：對方是誰，不是去哪裡
const isWith = (s, i) => /[跟和与同向]/.test(hideConj(s)[i]);
const known = (s, i, end) => { if (isWith(s, i)) return 0; const area = s.slice(0, end); let best = 0; for (const re of KNOWN) { const m = at(re, area, i); if (m) best = Math.max(best, m[0].length); } return best; };

// 「會議室 B」「教室 A3」：編號和地名之間常常有空格
const ROOM_NO = Y`\s[a-z]\d{0,3}(?![a-z\d])`, HAS_ROOMS = R`[室廳館棟區]$`;
// 「公司 3F 會議室 A」：地方後面空一格再接哪一間
const NEXT_ROOM = Y`\s(?:第[一二三四五六七八九十\d]+)?(?:會議室|會議廳|教室|演講廳|包廂|診間|辦公室|大廳|禮堂)(?:\s?[a-z]\d{0,3}(?![a-z\d])|\s?\d{1,4}(?!\s?[:點分月/]))?`;
const withRoom = (s, i, to, end) => { const n = at(NEXT_ROOM, s, to); if (n && to + n[0].length <= end) return to + n[0].length; const m = HAS_ROOMS.test(s.slice(i, to)) && at(ROOM_NO, s, to); return m && to + m[0].length <= end ? to + m[0].length : to; };
// 「在小樹屋和小安見面」
const WITH_ACT = Y`(?:跟|和|與)[^\s,。;、]{1,8}?(?:見面|碰面|吃|喝|聊|談|討論|開會|看|聚餐|約|玩|打|練)`;
function placeAfterIn(s, i, end, edge) {
  const far = at(FAR, s.slice(0, end), i); if (far && !NOT_SPOT.test(far[1]) && !NOT_PLACE_END.test(far[1])) return i + far[1].length;
  const stop = region(s, i, end), len = known(s, i, stop);
  if (len) return withRoom(s, i, i + len, end);
  const text = s.slice(i, stop);
  if (text.length < 2 || NOT_PLACE_END.test(text)) return 0;
  // 不認識的地名：後面接著動作（在小樹屋開會），或前面有停頓、自己成一段（晚上七點 在錢櫃）
  return (stop < end && (startsAction(s, stop) || (edge && at(WITH_ACT, s, stop)))) || (edge && (stop >= end || BREAK.test(s[stop]))) ? stop : 0;
}
const trimmed = (s, from, to) => { while (from < to && /\s/.test(s[from])) from++; while (to > from && /\s/.test(s[to - 1])) to--; return { from, to }; };

/**
 * 找地點。回 null 或 { at:[from,to] | null, name?, cut:[[from,to]…], meet? }：
 * at＝地點在原文的位置，name＝固定名稱（Zoom、線上），cut＝標題要拿掉的部分。
 */
export function findPlace(s, from, to, { bare = true } = {}) {
  const area = s.slice(0, to), all = (re) => matchFrom(re, area, from);
  for (const m of all(LABEL)) { const p = trimmed(s, m.index + m[0].length - m[1].length, m.index + m[0].length); return { at: [p.from, p.to], cut: [[m.index, m.index + m[0].length]] }; }
  for (const m of all(ROOM_AT)) { const p = trimmed(s, m.index + m[0].length - m[1].length, m.index + m[0].length); return { at: [p.from, p.to], cut: [[m.index, m.index + m[0].length]] }; }
  for (const m of all(VIA)) return { at: null, name: TOOL_NAME[m[1]] ?? 'Google Meet', cut: [[m.index, m.index + m[0].length]], mark: [m.index, m.index + m[0].trimEnd().length] };
  for (const m of all(SIGN)) return { at: [m.index + m[0].length - m[1].length, m.index + m[0].length], cut: [[m.index, m.index + m[0].length]] };
  for (const m of all(IN_PAREN)) {
    const i = m.index + m[0].lastIndexOf(m[1]), cut = [[m.index, m.index + m[0].length]];
    if (ONLINE_ONLY.test(m[1])) return { at: null, name: '線上', cut, mark: [i, i + m[1].length] };
    if (known(s, i, i + m[1].length) === m[1].length) return { at: [i, i + m[1].length], cut };
  }
  for (const m of all(IN)) {
    const i = m.index + m[0].length, edge = m[0].length > 1 || m.index === from || BREAK.test(s[m.index - 1]), end = STANDING.test(s[m.index - 1] ?? '') ? 0 : placeAfterIn(s, i, to, edge);
    if (!end || s[end] === '的') continue;
    const held = at(HELD, area, end);
    return { at: [i, end], cut: [[m.index, end + (held ? held[0].length : 0)]], meet: !!at(MEET, area, end) };
  }
  for (const m of all(AT_EN)) { const i = m.index + m[0].length - m[1].length; return { at: [i, i + m[1].length], cut: [[i - 3, i + m[1].length]] }; }
  for (const m of all(TRIP)) { const i = m.index + m[0].length - m[1].length; return { at: [i, i + m[1].length], cut: [] }; }
  for (const m of all(GO)) { const i = m.index + m[0].length, len = known(s, i, region(s, i, to)); if (len) return { at: [i, i + len], cut: [] }; }
  if (!bare) return null;
  for (const m of all(ADDRESS)) return { at: [m.index, m.index + m[0].length], cut: [] };
  return bareAt(s, from, to) ?? (ONLINE.test(s.slice(from, to)) ? { at: null, name: '線上', cut: [] } : null);
}
const TOOL_ONLY = R`^${TOOL}$`, ADDRESS_ONLY = R`^${ADDRESS.source}$`, LAST_ONLY = R`^(?:公司|學校|家|家裡|教室|辦公室|宿舍)$`;
const LOOSE_PLACE = R`^(?:[\u4e00-\u9fff][\u4e00-\u9fffa-z\d]{0,10}(?:館|樓|棟|廳|店|中心|園區|大學|高中|國中|國小|醫院|公園|車站|站|路口|門市|教室|會議室|包廂)(?:[a-z]?\d{0,4}(?:樓|室|號|教室|f)?)?|[系所院校]辦(?:公室)?|[\u4e00-\u9fff]{0,4}(?:教務處|學務處|總務處|輔導室|辦公室|研究室|實驗室))$`;
// 「跟小美喝咖啡」最後兩個字像咖啡店，其實是要做的事
const IN_WORDS = R`[喝吃買看跟陪約把給還送寄拿]|一起`; // 「要把書還給圖書館」整段不是地名
/** 這一段從頭到尾就是一個地點。 */
export function isPlaceOnly(s, from, to) {
  const p = trimmed(s, from, to), text = s.slice(p.from, p.to);
  return !!text && !startsAction(s, p.from) && !IN_WORDS.test(text) && (ADDRESS_ONLY.test(text) || known(s, p.from, p.to) === p.to - p.from || (LOOSE_PLACE.test(text) && !EVENT_WORD.test(text)));
}
/** 「聚餐 1/9 晚上六點 福華飯店」：有一段從頭到尾就是地點，而別段已經說了要做什麼。parts 是 [{ from, to }]。 */
export function wholePlace(s, parts, { timed = false } = {}) {
  const say = (p) => s.slice(p.from, p.to), pieces = parts.flatMap((p) => [...s.slice(p.from, p.to).matchAll(/google meet|[^\s\ue001]+/g)].map((m) => ({ from: p.from + m.index, to: withRoom(s, p.from + m.index, p.from + m.index + m[0].length, p.to) }))).filter((p, k, all) => !k || p.from >= all[k - 1].to);
  if (pieces.length < 2) return null;
  const tool = pieces.findIndex((p) => TOOL_ONLY.test(say(p)));
  // 「買 Zoom 帳號」的 Zoom 是要買的東西
  if (tool >= 0 && !startsAction(say(pieces[0])) && (tool === pieces.length - 1 || (timed && !tool) || pieces.some((p) => EVENT_WORD.test(say(p))))) { const { from, to } = pieces[tool], name = say(pieces[tool]); return { at: null, name: TOOL_NAME[name] ?? 'Google Meet', cut: [[from, to]], mark: [from, to] }; }
  // 「說明會 工程館 201」：不認得的地名，別段明明是活動時才當地點
  const eventful = (p) => pieces.some((x) => x !== p && EVENT_WORD.test(say(x))), isPlace = (p) => s[p.from] !== '的' && !startsAction(s, p.from) && !IN_WORDS.test(say(p)) && (ADDRESS_ONLY.test(say(p)) || known(s, p.from, p.to) === p.to - p.from || (LOOSE_PLACE.test(say(p)) && !EVENT_WORD.test(say(p)) && eventful(p))), k = pieces.findIndex((p, n) => isPlace(p) && (n === pieces.length - 1 || !LAST_ONLY.test(say(p))));
  return k < 0 || pieces.every(isPlace) ? null : { at: [pieces[k].from, pieces[k].to], cut: [[pieces[k].from, pieces[k].to]] };
}
// 開頭像動作、其實是地方：健身房練腿
const ACT_PLACE = Y`(?:健身房|健身中心|運動中心|運動公園|游泳池|游泳館|補習班|洗車場|洗衣店|停車場|加油站|讀書館|會議室|練團室|練習室|賣場|轉運站)`;
// 沒有「在」、直接用地點開頭：「台北車站集合」「3樓會議室 產品討論」
const SPECIFIC = Y`${PRE}{0,10}${TAIL}(?:${EXTRA})*`, GENERIC = R`^(?:公司|學校|部門|全|大|小學|中學|國小|國中|高中|大學|門市|中心|總部|社區|附近|隔壁|對面)$`;
function bareAt(s, from, end0) {
  const { from: head, to } = trimmed(s, from, end0);
  let i = head;
  if (/[的有是]/.test(s[i])) i++;
  if (isWith(s, i) || (startsAction(s, i) && !at(ACT_PLACE, s, i))) return null;
  const stop = region(s, i, to), m = at(SPECIFIC, s.slice(0, stop), i), end = m && withRoom(s, i, i + m[0].length, to);
  if (!m || GENERIC.test(m[0])) return null;
  const alone = end >= to || /\s/.test(s[end]) || at(MEET, s, end);
  return { at: [i, end], cut: alone && end < to ? [[i, end]] : [] };
}
