// 沒有模型時也聽得懂的說法。一句話裡的作品、種類、幾分、看到哪裡、哪天看完各自挖出來，剩下的才是名稱。
// 沒說清楚的就問：不知道是電影還是書時不替人猜，放錯架子比多問一句更麻煩。
import { chineseNumber, parseWhen } from '../../nl/index.mjs';
import { addMonths, dateOf, nowISO } from '../../core/time.mjs';
import { like, sameTitle } from './data.mjs';
import { playlistIn } from './playlist.mjs';
import { seeLists } from './playlist-say.mjs';

const KIND = [
  ['anime', /動畫|動漫|番劇|新番|追番|番$/],
  ['movie', /電影|影集|片單|紀錄片|劇集|電視劇|[韓日美陸台港英泰]劇/],
  ['comic', /漫畫|條漫/],
  ['trpg', /跑團|TRPG|模組/i],
  ['game', /遊戲|桌遊/],
  ['music', /專輯|唱片|黑膠|單曲/],
  ['book', /書(?!桌|包|房|法|籤|店|會|展|局)|小說|繪本|散文|詩集/],
  ['web', /網頁|文章/]
];
// 沒說種類時，動詞和單位也看得出來：讀的是書、玩的是遊戲、第幾話是漫畫
const BY_VERB = [['book', /讀/], ['game', /玩|破關|通關/], ['music', /聽/]], BY_UNIT = { 集: 'anime', 話: 'comic', 回: 'comic', 卷: 'comic', 頁: 'book', 章: 'book' };
const NAME_OF = [['movie', '電影、影集'], ['anime', '動畫'], ['comic', '漫畫'], ['book', '書'], ['music', '專輯'], ['game', '遊戲']], SEEN = ['movie', 'anime', 'comic', 'book'], CHASED = ['anime', 'movie', 'comic'];
const kindIn = (t) => KIND.find(([, re]) => re.test(t))?.[0] || null, byVerb = (t) => BY_VERB.find(([, re]) => re.test(t))?.[0] || null;

const HAN = '[零一二兩三四五六七八九十百]', NUM = `(\\d+(?:\\.\\d+)?|${HAN}+(?:點${HAN})?)`, num = (s) => (s === undefined ? null : chineseNumber(s));
const UNIT = '(集|話|回|頁|卷|章)', V = '[看讀玩聽追翻]';
const ASKING = /[?？]|[嗎呢]$|多少|幾[分集話頁部本]|什麼|哪/, ELSEWHERE = /冰箱|購物|願望|待辦|提醒|倒數|展覽|借|預告|食譜|菜譜|歌單|播放清單|花了|\d+\s*(?:元|塊)|\$/;
const NOT_A_WORK = /照片|圖片|相片|截圖|影片|連結|網址|書籤|便利貼|郵件|對話|訊息|地點|餐廳|店家|檔案|^(?:這|那|它|他|她|我)|https?:/;

/** 《》裡的是名稱，其他的話另外看：片名裡的「完」「過」「書」才不會被當成動詞和種類 */
function split(text) {
  const s = String(text || '').trim().replace(/[。！!~～\s]+$/, ''), m = /[《「『]([^》」』]{1,60})[》」』]/.exec(s);
  return m ? { s, name: m[1].trim(), rest: `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`, tail: s.slice(m.index + m[0].length) } : { s, name: '', rest: s, tail: '' };
}
const cut = (s, part) => (part ? s.replace(part, ' ') : s);

/** 幾分 → { score（0–10）, part 那幾個字 }；沒說回 null。「3 分鐘」是時間；「3/5」也可能是日子，框了名稱、或說了給幾分才當成分數 */
function scoreIn(text, named) {
  const t = text.replace(/滿分\s*(?:是|為)?\s*(?:5|10|100|五|十|一百)\s*(?:分|顆星)/, (m) => ' '.repeat(m.length)), out = (score, m) => (score >= 0 && score <= 10 ? { score: Math.round(score * 10) / 10, part: m[0] } : null); let m;
  if ((m = /滿分/.exec(t))) return out(10, m);
  if ((m = /(?:^|[^\d/.])(\d+(?:\.\d+)?)\s*\/\s*(5|10|100)(?![\d/])(?!\s*[看讀玩聽追])/.exec(t)) && +m[1] <= +m[2] && (m[1].includes('.') || m[2] === '100' || named || /[給評打]/.test(t))) return { ...out((+m[1] / +m[2]) * 10, m), part: m[0].slice(m[0].search(/\d/)) };
  if ((m = new RegExp(`${NUM}\\s*(?:顆)?(半)?\\s*星(?!期|座|球|級(?:飯店|酒店))(?:星|級|等)?(半)?`).exec(t))) return out((num(m[1]) + (m[2] || m[3] ? 0.5 : 0)) * 2, m);
  if ((m = new RegExp(`${NUM}\\s*分(?!鐘|之|享|類|集|組|鏡|手|店)`).exec(t))) { const n = num(m[1]); return out(n > 10 ? n / 10 : n, m); }
  return null;
}
/** 現在是什麼狀態。沒說就回 null，讓架子自己決定；「還沒看完」是還在看 */
function stateIn(rest) {
  if (new RegExp(`[還沒未]有?${V}完`).test(rest) && /沒|未/.test(rest)) return 'doing';
  if (new RegExp(`棄(?:番|劇|坑|了)|不(?:想|打算)?(?:再|繼續)?${V}(?:下去)?了`).test(rest)) return 'drop';
  if (/先放著|先停著|暫停/.test(rest)) return 'pause';
  if (new RegExp(`${V}(?:完|過|了)|刷(?:完|了)|破關|通關|完結了|補完`).test(rest)) return /沒|未/.test(rest) ? null : 'done';
  if (new RegExp(`(?:正|最近|還)?在${V}|開始${V}|^\\s*(?:我|最近)?追(?!蹤|加|求)|${V}到(?!哪)|入坑`).test(rest)) return 'doing';
  if (new RegExp(`想(?:要)?(?:去)?${V}|待[看讀]`).test(rest)) return 'want';
  return null;
}
/** 看到第幾集：{ at } 是到那裡，{ step } 是多看了幾集。「共 28 集」是全部，不是看到那裡 */
function placeIn(rest) {
  const all = new RegExp(`(?:總共|一共|共|全)\\s*${NUM}\\s*${UNIT}`).exec(rest), t = cut(rest, all?.[0]), total = all && num(all[1]); let m;
  if ((m = new RegExp(`${V}了\\s*${NUM}\\s*${UNIT}|(?:\\+|＋|加)\\s*${NUM}\\s*${UNIT}?`).exec(t))) return { step: num(m[1] ?? m[3]), unit: m[2] || m[4] || '', total, part: m[0] };
  if ((m = new RegExp(`(?:第\\s*${NUM}|(?:到|成|至)\\s*(?:第)?\\s*${NUM})\\s*${UNIT}`).exec(t))) return { at: num(m[1] ?? m[2]), unit: m[3], total, part: m[0] };
  return total ? { total, unit: all[2], part: all[0] } : null;
}
/** 昨天看完、12/20 看完：看完的一定是過去的日子，今年還沒到的就是去年 */
function dayIn(rest, now) { const d = parseWhen(rest, { now, prefs: {} })?.date, today = dateOf(now); return !d || d === today ? null : d < today ? d : /20\d\d|明年/.test(rest) ? null : addMonths(d, -12); }

const LEAD = new RegExp(`^(?:請|幫忙|幫我|麻煩|我|要|把|將|剛剛?|已經|今天|昨天|前天|昨晚|最近|正?在|開始|想要?|去|給|替|收藏|收下|收|新增|加|${V}(?:完|過|了|到)?|了|一?[部本張款套齣]|這?[部本張款套]|的|\\s|[：:，,、])+`);
const TAIL = new RegExp(`(?:${V}?(?:完|過|到|了)+|的進度|的評分|的分數|的?${V}到|評分?|打分?|給|改成|改為|已經|是|的|第|好看|，|,|\\s)+$`), WORDS = /^(?:電影|動畫|動漫|漫畫|書|專輯|唱片|遊戲|桌遊|小說|繪本|影集|紀錄片|電視劇|[韓日美]劇|模組|網頁|文章)(?:\s|[：:，,])*(?=.{2,})/;
/** 沒有用《》框起來時，把動詞、種類、分數、日子都拿掉 */
function bare(rest, parts, now) {
  let t = parts.reduce(cut, rest); const day = parseWhen(t, { now, prefs: {} }); if (day?.date && day.span) t = `${t.slice(0, day.span[0])} ${t.slice(day.span[1])}`;
  t = t.split(/[，,；;]/).map((x) => x.trim()).find((x) => x.replace(LEAD, '').replace(TAIL, '').trim()) || '';
  for (let i = 0; i < 2; i++) t = t.replace(LEAD, '').replace(WORDS, '').replace(TAIL, '').trim();
  return t.replace(/^[《「『"]|[》」』"]$/g, '').trim();
}

/** 一句話 → { title, own 已經收過的那一件, kind, state, score, place, date }；不是在說一件作品就回 null */
function readWork(text, ctx) {
  const now = ctx?.now || nowISO(), { s, name, rest, tail } = split(text); if (!s || s.length > 70 || ASKING.test(rest) || ELSEWHERE.test(rest) || /^\s*的(?!分數|評分|進度)/.test(tail)) return null;
  const mark = scoreIn(rest, !!name), place = placeIn(cut(rest, mark?.part)), title = name || bare(rest, [mark?.part, place?.part], now); if (!title || title.length > 40 || (!name && NOT_A_WORK.test(title))) return null;
  const own = like(title), hit = own.length === 1 ? own[0] : null, state = stateIn(rest);
  return { s, rest, name, title: hit?.title || title, own: hit, many: own.length > 1, kind: hit?.part || kindIn(rest) || byVerb(rest) || BY_UNIT[place?.unit] || null, state: state || (mark ? 'done' : null), score: mark?.score, place, date: (state === 'done' || mark) && dayIn(rest, now) };
}
const askKind = (w) => ({ field: 'kind', type: 'pick', text: `《${w.title}》是哪一種？`, options: NAME_OF.filter(([k]) => (/追/.test(w.rest) ? CHASED : /看/.test(w.rest) ? SEEN : [k]).includes(k)).map(([value, label]) => ({ label, value })) });

/** 收一件：「收藏電影《沙丘》，8 分」「看完《沙丘》」「在追《葬送的芙莉蓮》」「把小王子加進書單」 */
export function addItem(text, ctx) {
  if (/^(?:請|幫我)?收藏(?:這|那)個?(?:網頁|網站|連結|網址)$/.test(String(text).trim())) return { args: { title: '網頁', kind: 'web' }, score: 0.85, ask: [{ field: 'url', type: 'text', text: '把網址貼上來？' }] };
  const into = /^(.{1,50}?)(?:加到|加進|加入|收進|收到|放進|存到)(?:我的)?(?:收藏館|收藏|書單|片單|想看清單)(?:裡)?$/.exec(String(text).trim().replace(/[。！!]+$/, '')), w = readWork(into ? into[1] : text, ctx); if (!w || w.many) return null;
  const said = !!into || /收藏(?!館|夾|清單|裡|家)|收一?[部本張款套]|追番/.test(w.rest), known = w.kind || (into && kindIn(text));
  // 沒有說要收藏、也沒框起來的（「看完牙醫了」），要看得出是一種作品才算；後面還有下一步的（「看完書要還圖書館」）是待辦
  if (!said && !w.name && /[要再就才還得]|之後|以後|然後|記得/.test(w.rest)) return null;
  if (!said && !(w.name ? w.state || w.score !== undefined : kindIn(w.rest) && (w.state === 'done' || w.score !== undefined))) return null;
  if (w.own && w.place && !said) return null;                                                        // 已經收過的，說到第幾集就是更新進度
  const args = { title: w.title, ...(known && { kind: known }), ...(w.state && { state: w.state }), ...(w.score !== undefined && { score: w.score }), ...(w.place?.at && { at: w.place.at }), ...(w.place?.total && { total: w.place.total }), ...(w.date && { date: w.date }) };
  return { args, score: w.name || into ? 0.92 : said ? 0.88 : 0.86, ...(!known && { ask: [askKind(w)] }) };
}
/** 看到第幾集：收過的才更新；還沒收過的交給 addItem，連進度一起收進來 */
export function progress(text, ctx) {
  const w = readWork(text, ctx); if (!w?.own || !w.place || (w.place.at === undefined && !w.place.step)) return null;
  const { at, step, unit } = w.place; if (step && /元|分鐘|塊|天|小時/.test(w.rest)) return null;
  return { args: { title: w.title, ...(at !== undefined ? { at } : { step }) }, score: unit ? 0.94 : 0.8 };
}
/** 「《沙丘》4.5/5」「給沙丘打 8 分」：收過的才是改分數 */
export function rate(text, ctx) {
  const w = readWork(text, ctx); if (!w?.own || w.score === undefined || w.place) return null;
  return { args: { title: w.title, score: w.score }, score: w.name || /星|評|打|給/.test(w.s) ? 0.93 : 0.8 };
}
export function list(text, ctx) {
  if (/歌單|播放清單/.test(text)) return seeLists(text); const t = text.trim(), y = +(ctx?.now || nowISO()).slice(0, 4); if (t.length > 40 || /新增|加|買|提醒|刪|照片|歌單|播放清單/.test(t)) return null; const kind = kindIn(t), year = /(20\d\d)\s*年/.exec(t)?.[1] || (/今年/.test(t) ? y : /去年/.test(t) ? y - 1 : null);
  if (/(?:這週|本週|今天|這禮拜).{0,8}(?:更新|播).{0,4}(?:動畫|番|什麼|哪些)|(?:動畫|番).{0,8}(?:這週|今天|本週).{0,4}更新/.test(t)) return { args: { kind: 'anime', week: true }, score: 0.93 };
  const one = /^(?:請問|我|《|「)*(.{1,30}?)[》」]?\s*(?:的進度|(?:我)?(?:[看追讀玩]|翻)到(?:第)?[幾哪].{0,4}|(?:我)?(?:給|打)?(?:了)?幾(?:分|顆星)|(?:的)?(?:評分|分數)(?:是|有)?(?:多少|幾分)?)[呢？?]*$/.exec(t), own = one && like(one[1]); if (own?.length === 1) return { args: { text: own[0].title }, score: 0.93 };
  if (/(?:在追|在看|在讀|在玩|追到哪)/.test(t) && /什麼|哪些|哪幾|有哪|嗎|？|\?|清單|列/.test(t)) return { args: { ...(kind && { kind }), state: 'doing' }, score: 0.88 };
  if (kind && /(?:看過|讀過|看完|讀完|玩過|聽過).{0,6}(?:哪些|什麼|幾)|(?:哪些|幾[部本張款]).{0,4}(?:看過|讀過|看完|讀完)/.test(t)) return { args: { kind, state: 'done', ...(year && { year: +year }) }, score: 0.9 };
  if (/(?:想看|想讀|想玩|待看|待讀).{0,6}(?:有哪些|有什麼|清單|哪些)|(?:書單|片單)(?:有哪些|有什麼|裡有什麼|$)/.test(t)) return { args: { ...(kind && { kind }), state: 'want' }, score: 0.88 };
  if (/^(?:我)?(?:最近|今年|去年|這個?月|上個?月|這週|最近幾天)?(?:都)?(?:看|讀|玩|聽)(?:了|過)(?:什麼|哪些|幾[部本集張款])/.test(t)) return { args: { ...(kind && { kind }), state: 'done', ...(year && { year: +year }) }, score: 0.88 };
  if (/收藏(?:館|的|了|過)?.{0,6}(?:有哪些|有什麼|哪些|幾[部本張款件])|(?:哪些|什麼).{0,4}收藏$/.test(t)) return { args: { ...(kind && { kind }) }, score: 0.88 };
  if (/(?:評分|分數)最高.{0,6}(?:是|有|哪|的)/.test(t) && kind) return { args: { kind, sort: 'score' }, score: 0.88 }; return null;
}
const tidy = (s) => String(s || '').replace(/^[\s，,：:《「『]+|[\s，,。！!》」』]+$/g, '').replace(/^(?:這|那)?一?[部本張款套](?=.{2,})/, '').replace(WORDS, '').trim();
/** 借出、歸還：收藏館裡有的才接，雨傘、行李箱這些是收納盒的事 */
export function lend(text) {
  const t = text.trim(), one = (s) => { const l = like(tidy(s)); return l.length === 1 ? l[0].title : null; }, out = /^(?:我|把)*(.{1,42}?)(?:這本|這片)?借給(?:了)?(.{1,12}?)(?:了)?$/.exec(t), lent = out && one(out[1]); if (lent) return { args: { title: lent, who: out[2].trim() }, score: 0.94 };
  const got = /^(?:.{1,12}?(?:把|還))?([《「].{1,40}?[》」]|.{1,40}?)(?:還(?:給)?我了|還來了|還回來了|已經還了|還了)$/.exec(t), back = got && one(got[1]); return back ? { args: { title: back, back: true }, score: 0.93 } : null;
}
/** 「把《小王子》從收藏館刪掉」「刪除下雨天歌單」：要真的收過，而且說得出是收藏 */
export function drop(text) {
  const t = String(text).trim().replace(/[。！!~～\s]+$/, ''), m = /^(?:請|幫我|把|將)*(?:刪除|刪掉|移除|丟掉)\s*(.+)$/.exec(t) || /^(?:請|幫我)*(?:把|將)(.+?)(?:刪除|刪掉|移除|丟掉)了?$/.exec(t); if (!m || ASKING.test(t)) return null;
  if (/(?:歌單|播放清單)$/.test(m[1])) { const x = playlistIn(m[1]); return x && { args: { title: x.title, kind: 'playlist' }, score: 0.94 }; }
  const name = tidy(m[1].replace(/從?(?:我的)?收藏(?:館)?(?:裡面?)?的?/g, '')), own = like(name); return own.length === 1 && sameTitle(own[0].title, name) && /《|收藏/.test(t) ? { args: { title: own[0].title }, score: 0.93 } : null;
}
