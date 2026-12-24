// 把貼上來的文字認成一部一部的作品。全部在這台裝置上做，不連網路。
// 做法：一行一行看。先分清楚是標題列（「想看：」「## 2024」）、表格、還是作品；作品那一行把評分、進度、日期、狀態、分類一個一個認走，剩下的才是名字。
// 認不走的字放進短評，不會丟掉；整行都不像作品的收在 rows.left，讓本人自己決定。
import { keysOf } from './key.mjs';
import { unitOf, today } from './base.mjs';
import { flat, clean, rx, X, N, CN, NN, toNum, stateHits, stateOf, kindHits, kindTag, dateHits, iso, GENRES, word } from './words.mjs';
import { grid, tableRows } from './fields.mjs';

const YEAR = () => new Date().getFullYear(), half = (x) => Math.max(1, Math.min(10, Math.ceil(x - 0.5)));   // 9.5 分是四顆半，不是滿分
const LETTER = /[a-z0-9\u00c0-\u024f\u0370-\u03ff\u0400-\u04ff\u3005-\u3007\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff\uff10-\uff19\uff21-\uff3a\uff41-\uff5a\uff66-\uff9f]/i, CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/, KANA = /[\u3040-\u309f\u30a1-\u30fa]/, HAN = /[\u3400-\u9fff]/;
// 只拿掉表情符號；△ ☆ ♪ 這些會出現在名字裡（ゆるキャン△）
const EMOJI = /[\ud83c-\ud83e][\udc00-\udfff]|[\u231a-\u23ff\u2600-\u2604\u2611-\u2615\u2620-\u2638\u2648-\u2653\u2692-\u26ff\u2700-\u2764\u2795-\u27bf\u2b1b\u2b1c\u2b50\u2b55]/g;
const TIDY = /^[\s\-–—:：,，.。、|｜/／~～·•*_>=＝+＋]+|[\s\-–—:：,，、|｜/／·•*_<=＝+＋]+$/g;
const tidy = (s) => { let t = s.replace(/\s+/g, ' ').replace(/^[\s▶►▷▸➤➔➜➡→⇒◆◇■□▪▫●◉◦※☞✦✧❖♦▍▎]+(?=\S)/, ''), p; do { p = t; t = t.replace(TIDY, '').replace(/^[)）\]】」』》”’]+|[(（[【「『《“‘]+$/g, '').replace(/[(（[【]\s*[)）\]】]/g, '').trim(); } while (t !== p); return t; };

/* ---------- 標題列 ---------- */
const FILL = rx('(?:見た|観た|読んだ|聴いた|的|我|們|清單|列表|書單|歌單|坑單|坑|已經?|正在|目前|現在|最近|近期|之後|以後|接下來|暫時|未來|今年|去年|前年|本月|這個?月|上個?月|每月|本週|這週|每週|本季|上半年|下半年|年度|年|部|本|個|套|合計|共|統計|紀錄|記錄|整理|系列|作品|追蹤|排行榜?|排名|心得|推薦|最愛|喜歡|心目中|十大|前十|精選|必看|分類|狀態|類別|類型|進度|[春夏秋冬]季?番?|看|讀|玩|聽|追|第?[一二三四1-4]季度?|q[1-4]|list|top\\s*\\d+|top|my|all|the|of|and|to|in|for|season|片單|影單|番單|劇單|遊戲庫|spring|summer|fall|autumn|winter|total|items?|titles?|favou?rites?|best|recommend(?:ed|ations?)?|リスト|一覧|作品|今期|今季|來年)');
const HOWMANY = rx('\\(\\s*(?:共|合計|總共|total)?\\s*\\d+\\s*(?:部|本|個|套|items?)?\\s*\\)'), LEFTNUM = rx('(?:^|\\s)\\d{1,4}(?:部|本|個|套)?(?=\\s|$)');
const YMONTH = rx('((?:19|20)\\d{2})\\s*[年./-]\\s*(\\d{1,2})\\s*月?(?!\\s*[./-]?\\s*\\d)'), MONTH = rx(`(?:^|\\s)(\\d{1,2}|${CN})\\s*月(?:份)?(?=\\s|$|看|讀|追|補|玩|聽)`), FAN = (t) => /番/.test(t), WEEKDAY = rx('(?:週|周|星期|禮拜)[一二三四五六日天](?=\\s|$)'), DID = rx('(?:看|讀|追|玩|聽|刷)了(?=\\s|$)'), THIS = rx('本月|這個?月', ''), AGAIN = rx(`(${CN}|\\d{1,2}|n)刷(?:過)?的?(?=\\s|$)|重(?:看|讀|溫|玩|刷)(?:過)?的?(?=\\s|$)`);
const WATCHED = Object.fromEntries([['觀影', '電影'], ['追劇', '影集'], ['刷劇', '影集'], ['閱讀', '書籍'], ['讀書', '書籍'], ['書單', '書籍'], ['影單', '電影']].map((x) => x.map((t) => flat(t)))), WATCH = new RegExp(Object.keys(WATCHED).join('|'), 'g');   // 「觀影紀錄」「追劇清單」說的是分類
/** 「一、小說」「(2) 看完」：編了號的標題列 */
const listed = (f) => { const m = /^\s*(?:\(?\s*(?:[一二三四五六七八九十]{1,3}|\d{1,2})\s*[)、.])\s*(\S.*)$/.exec(f), h = m && heading(m[1]); return h && (h.kind || h.state) ? h : null; };
/** 排行榜的級別：S A B、夯到拉。底下那幾部都是這個分數 */
const TIERS = [['s{1,3}[+-]?|夯|封神|t0', 10], ['a\\+', 9], ['a|頂級|t1', 8], ['a-|b\\+', 7], ['b|人上人|t2', 6], ['b-|c\\+', 5], ['c|npc|t3', 4], ['c-', 3], ['d[+-]?|拉完了?|t4', 2], ['[ef]', 1]].map(([x, n]) => [rx(`^(?:${x})$`, ''), n]);
const tier = (t) => { const f = flat(clean(t)).replace(rx('[\\s\\[\\]()「」:=~*#_]|檔|tier|rank'), '').replace(rx('^(.{1,3}?)級$', ''), (m, a) => (a === flat('頂') ? m : a)); return TIERS.find(([re]) => re.test(f))?.[1] || 0; };
/** 「五星：」「9 分：」後面那幾部都是這個分數 */
const graded = (t) => { const f = flat(clean(t)).replace(/[\s[\]()「」=~*#_]/g, ''); let m; if ((m = rx('^(\\d{1,2}(?:\\.\\d)?)分(?:神作|以上)?$', '').exec(f))) return +m[1] <= 10 ? half(+m[1]) : 0; if ((m = rx('^(\\d(?:\\.5)?|[一二三四五])顆?星(半)?級?$', '').exec(f))) { const v = toNum(m[1]) + (m[2] ? 0.5 : 0); return v > 0 && v <= 5 ? v * 2 : 0; } if ((m = /^(\d(?:\.5)?)stars?$/.exec(f))) return +m[1] <= 5 ? +m[1] * 2 : 0; m = /^[★⭐]{1,5}[☆✩]*$/.exec(f); return m ? (f.match(/[★⭐]/g).length) * 2 : 0; };
/** 整份的題目：「從夯到拉」「我的追番排行榜」——下面馬上接著分級或標題列的那一行 */
const TOPIC = rx('^(?:(?:片|劇|番|影|清)單|list|從\\S{1,3}到\\S{1,3}|.{0,16}(?:tier ?list|排行榜?|排名|分級)|.{0,8}(?:我|年|推薦|人生|必看|十大|top|追|看|讀|補|玩).{0,8}(?:清單|列表|書單|片單|劇單|番單|紀錄|記錄|整理|list))$', '');
/** 整行只有狀態、分類、年份這些字 → 它是下面那些作品的標題列 */
function heading(s) {
  const ctx = {}; let hit = 0; s = s.replace(YMONTH, (m, y, mo) => { if (+mo > 12 || !+mo || +y < 1990 || +y > YEAR() + 1) return m; ctx.year = +y; ctx.month = +mo; hit++; return ' '; });
  s = s.replace(/^\s*[★☆⭐]\s*([^★☆⭐]+?)\s*[★☆⭐]?\s*$/, '$1'); if (/\d\s*[/.:-]\s*[\d?]|[★⭐]/.test(s)) return null;   // 「★追番清單★」的星星是花邊
  let t = s.replace(HOWMANY, ' ').replace(WATCH, (m) => WATCHED[m]).replace(/[#*=_~>[\]()「」『』《》<>:|•●■□◆◇○◎◉▪▫◦▢◻▍▎▌★☆▶►▷▸→※✧❖♦✦…，,。.!?&/\-]/g, ' ');
  t = t.replace(WEEKDAY, () => { hit++; return ' '; }).replace(DID, (m, a) => { ctx.state = 'done'; hit++; return ' ' + (a || ''); }); if (THIS.test(t) && ctx.state) ctx.month = new Date().getMonth() + 1; if (!ctx.month && !FAN(t)) t = t.replace(MONTH, (m, a) => { const n = toNum(a); if (!(n > 0 && n < 13)) return m; ctx.month = n; hit++; return ' '; }); t = t.replace(AGAIN, (m, a) => { ctx.again = a && a !== 'n' ? Math.max(1, toNum(a) - 1) : 1; ctx.state = 'done'; hit++; return ' '; });
  const wipe = (i, n) => { t = t.slice(0, i) + ' '.repeat(n) + t.slice(i + n); };
  const st = stateHits(t), kd = kindHits(t); for (const h of st) if (!ctx.state) { ctx.state = h.k; hit++; } for (const h of kd) if (!ctx.kind) { ctx.kind = h.k; const w = t.slice(h.i, h.i + h.n); if (kindTag(w)) ctx.tag = w; hit++; }
  for (const h of st) wipe(h.i, h.n); for (const h of kd) wipe(h.i, h.n);
  t = t.replace(/(?:^|\s)((?:19|20)\d{2})(?=\s|年|$)/g, (m, y) => { if (+y >= 1990 && +y <= YEAR() + 1) { ctx.year = +y; hit++; return ' '; } return m; });
  // 黏在一起的（「看過的電影」「2024年動畫」）：把助詞拿掉再認一次
  if (t.trim()) { t = t.replace(FILL, ' '); for (const h of kindHits(t)) { if (!ctx.kind) { ctx.kind = h.k; hit++; } wipe(h.i, h.n); } for (const h of stateHits(t)) { if (!ctx.state) { ctx.state = h.k; hit++; } wipe(h.i, h.n); } t = t.replace(FILL, ' ').replace(EMOJI, ' ').replace(LEFTNUM, ' '); }
  if (!hit || t.trim()) return null; ctx.mute = !ctx.month && !ctx.again && st.length > 0 && st.every((h) => h.w === 3) && !kd.length && !ctx.year; return ctx;   // mute：只有一個表情符號，可能是上一部的
}

/* ---------- 一行裡的標記 ---------- */
const BULLET = /^\s*(?:[?？](?=\s)|[-*+•·‧・◦▪▫■□◆◇●○◎►▶▸➤➢→✦✧❖♦※◉⦿☞▍▎>└├│]|--|\|(?!.*\|))(?=\s|[^\d\s-])\s*/;
const ORDER = /^\s*(?:(?:no\.?|#|top)\s*\d{1,4}[\s.:、]\s*|第?\s*[\d一二三四五六七八九十]{1,3}\s*名\s*[:：]?\s*(?=\S)|\d{1,3}\u20e3\s*|(?:\ud83e[\udd47-\udd49])\s*|\d(?:st|nd|rd|th)\s*[:：]\s*|\d{1,4}\s*[.)、:〉>]\s*(?!\d)|0\d\s+(?=\S)|[([]\s*\d{1,3}\s*[)\]]\s*(?=\S)|[①-⑳⑴-⒇❶-❿➀-➓⓪-⓿]\s*|[一二三四五六七八九十]{1,3}\s*[、.)]\s*)/;
const LABEL = rx('(?:^|[\\s,;|])(?:推薦度|推薦指數|推薦|喜愛度|喜歡程度|好看程度|狀態|進度|觀看進度|目前|類型|類別|分類|備註|短評|評語|心得|感想|評論|簡評|我的評價|status|progress|type|category|notes?|review|comments?|memo|メモ|感想)\\s*[:=]\\s*');
const TITLED = rx('^\\s*(?:作品名稱?|作品|書名|片名|劇名|番名|遊戲名稱?|名稱|標題|曲名|專輯名|動畫名稱?|title|name|タイトル)\\s*[:=]\\s*(?=\\S)', '');
const VERSION = rx('^(?:第?[\\d一二三四五六七八九十]{1,3}\\s*[季期部章卷集篇]|最終季|最終章|完結篇|前篇|後篇|前編|後編|上集?|中集?|下集?|新版|舊版|重製版?|重置版|復刻版?|導演剪輯版|加長版|未刪減版?|劇場版|總集篇|番外篇?|外傳|本傳|前傳|續集|電影版|真人版|動畫版|tv版|新裝版|愛藏版|文庫版|完全版|港版|台版|日版|ova|oad|ona|sp|special|remake|remaster(?:ed)?|part\\s*\\d+|season\\s*\\d+|final season|vol\\.?\\s*\\d+|s\\d{1,2}|the movie|director.?s cut|(?:19|20)\\d{2}\\s*版)$', '');
const REGION = rx('^(?:港|台|臺|陸|日|韓|美|英|大陸|香港|台灣|臺灣|日本|韓國|美國|[港台陸日韓美]\\s*/\\s*[港台陸日韓美])$', '');
// 一看就是感想，不是名字
const REMARK = rx('很|超級?|好看|好哭|好笑|好聽|好玩|好美|好喜|不錯|還可以|還好|普通|難看|無聊|推薦|大推|不推|值得|必看|必讀|必玩|神作|神番|神劇|佳作|爛|太|真的|覺得|感覺|有點|有些|看到哭|哭|笑死|期待|喜歡|感動|驚豔|劇情|畫面|配樂|作畫|演技|結局|節奏|角色|每週|每天|每次|一口氣|下次|之後|記得|沒想到|可惜|太短|太長|太慢|看不懂|劇透|雷|推!|推推|最愛|愛了|面白|よかった|最高|泣|神回|好き|想重|想二|想再|還想|再看|重溫', '');
const REMARK_EN = /\b(?:good|great|love|loved|best|boring|meh|amazing|awesome|okay|really|very|too|cried|crying|so|must|worth|masterpiece|favou?rite|nice|bad|worst|slow|fun|funny|sad|beautiful|recommended|overrated|underrated)\b/i;
const remark = (s) => REMARK.test(flat(s)) || (!CJK.test(s) && REMARK_EN.test(s) && /\s/.test(s.trim())) || /[。！？!~～]$/.test(s.trim());
const TAIL = rx('\\s(?=(?:很|超|好看|好哭|好笑|好聽|好玩|不錯|還不錯|還可以|還好|普通|難看|無聊|推薦|大推|不推|必看|神作|爛|太|真的|覺得|感覺|有點|哭|笑死|雷|期待|感動|每週|每次|值得|想重|想二|還想|最愛|面白|最高|よかった|劇情|結局|畫面|作畫|配樂))', '');

const SPEAKER = rx('^\\s*(?:我|你|妳|他|她|me|you|him|her)\\s*:\\s*(?=\\S)', ''), LEADMONTH = rx(`^\\s*(\\d{1,2}|${CN})\\s*月(?:份)?\\s*:?\\s+(?=\\S)`, '');
const LEAD = /^\s*(\d{1,2})\s*[/.月-]\s*(\d{1,2})\s*[日號号]?\s+(?=\S)/, LEADWEEK = rx('^\\s*[(\\[]?(?:週|周|星期|禮拜)[一二三四五六日天][)\\]]?\\s*(?:更新?|播出?|晚上?)?\\s*[:：]?\\s+(?=\\S)', ''), TERM = /\d\s*期/, DRAMA = rx('廣播劇|有聲|音聲', '');
class Line {
  constructor(raw) { this.raw = raw; this.s = flat(raw); }
  cut(i, n) { this.s = this.s.slice(0, i) + X.repeat(n) + this.s.slice(i + n); }
  /** 每找到一處就問一次；回 false＝不是這個意思，留著 */
  take(re, fn, lead = 0) { let m, k = 0; const g = re.global ? re : new RegExp(re.source, re.flags + 'g'); g.lastIndex = 0; while ((m = g.exec(this.s))) { if (!m[0]) { g.lastIndex++; continue; } const skip = lead ? (m[lead] || '').length : 0; if (fn(m, m.index + skip) === false) { g.lastIndex = m.index + Math.max(1, skip); continue; } this.cut(m.index + skip, m[0].length - skip); k++; } return k; }
}

// 攤平之後再比的小判斷：規則寫繁體就好
const is = (src) => { const r = rx(src, ''); return (s) => r.test(s); };
const SEEN = is('看|讀|玩|補|追|聽'), KEPT = is('^(?:劇場版|ova|ona)$'), HUA = is('話'), JIE = is('節'), BOOK = is('出版社|\\d元'), MINUTES = is('分鐘'), EPS = rx('(\\d+)話', ''), GREET = is('^(?:你|我|他|她|嗨|喂|你好|再見|晚安|早安|不|啊|對不起|謝謝|hello|hi|goodbye|sorry)$'), JOIN = is('^(?:還有|以及|跟|和|與|及|等等?|and|&|了|at|on|in|to|by|from|until|第|(?:看|讀|追|補|玩|聽)到)$'), WISH = rx('(?:想|要|會|再|重|可以|值得|應該|打算|每年都?)\\s*$', '');
const PRAISE = is('^(?:很|超|太|真的?|覺得|感覺|有點|有些|不錯|還|好[看哭笑聽玩美喜]|推|大推|值得|必[看讀玩]|神[作番劇]|無聊|難看|普通|期待|喜歡|感動|驚豔|劇情|畫面|配樂|作畫|演技|結局|節奏|角色)');
const HINT = [['game', is('通關|破關|全破|白金|周目|クリア|steam')], ['novel', is('讀完|讀過|読了|在讀|想讀')], ['anime', is('番(?!外)')], ['series', is('追劇|棄劇')]];

/* ---------- 認一行 ---------- */
const UNIT = [['page', '頁|ページ|pages?|pp?(?![a-z])'], ['hour', '個?小時|時間|個?鐘頭|hours?|hrs?|h(?![a-z])'], ['vol', '卷|巻|冊|volumes?|vols?|本(?![a-z\\u3400-\\u9fff])'], ['sec', '章|節(?!目)'], ['ch', 'chapters?|chaps?|ch(?![a-z])'], ['ep', '集|話|回(?![合家到憶應頭])|episodes?|epi?s?(?![a-z])']].map(([k, s]) => [k, rx(`^(?:${s})$`, ''), s]);
const ANY = UNIT.map((u) => u[2]).join('|'), unitWord = (w) => { const t = (w || '').trim(); return t ? UNIT.find((u) => u[1].test(t))?.[0] : ''; };
const R = {
  link: /https?:\/\/[^\s<>"'，。、）)\]】]+/g, mdlink: /\[([^[\]]{1,120})\]\((https?:\/\/[^\s)]+)\)/g, em: /\*\*|__|~~|\x60/g,
  site: rx('(?:豆瓣|imdb|mal|myanimelist|bangumi|bgm|番組計畫|anilist|爛番茄|rotten tomatoes|metacritic|mtc|steam|filmarks|亞馬遜|goodreads)\\s*(?:評分|評價|分數|score|rating)?\\s*[:=]?\\s*\\d+(?:\\.\\d+)?\\s*(?:/\\s*10|%|分)?'),
  star: /[★⭐🌟✮✭⭑🌕](?:\s?[★⭐🌟✮✭⭑🌕])*(?:\s?[½🌖🌗🌓🌘])?(?:\s?[☆✩🌑])*/gu, starx: rx('[★⭐]\\s*[x*]?\\s*(\\d(?:\\.\\d)?)(?![\\d.]|\\s*[/集話])'), xstar: /(\d(?:\.\d)?)\s*[★⭐]/g, heart: /[❤♥🧡💛💚💙💜🖤🩷💖](?:\s?[❤♥🧡💛💚💙💜🖤🩷💖]){1,4}/gu,
  rated: rx('(?:我的|個人|自己)?(?:我給(?:了|它)?|個人給?|自評|評分|評價|分數|給分|打分數?|星等|rating|rated|score|評価|点数)\\s*[:=給]?\\s*(\\d{1,3}(?:\\.\\d+)?)\\s*(?:/\\s*(\\d{1,3}))?\\s*(分|點|星|顆星)?(?![\\d集話])'),
  points: rx('(^|[^\\d./])(?:打|給)?\\s*(\\d{1,3}(?:\\.\\d+)?)\\s*(?:/\\s*(\\d{1,3})\\s*)?分(?![鐘之部集鏡析手享類開別裂身離店公期數])'), full: rx(`(^|[\\s${X}(,、])(?:滿分(?:神作)?|満点)(?=$|[\\s${X}),.!])`), starword: rx(`(^|[\\s${X}(\\[,:、])((\\d(?:\\.\\d)?|[一二三四五]|四個?半|三個?半|兩個?半)\\s*(?:顆|個)?星(?:級|半)?)(?=$|[\\s${X})\\],.。!、~:])`), starsen: /(\d(?:\.\d)?)\s*(?:out of 5\s*)?stars?(?![a-z])/g,
  sxe: /(^|[^a-z0-9])s(\d{1,2})\s*[ex.]?\s*(?:ep?\.?\s*)(\d{1,4})(?:(?:\s*[-~]\s*(?:s\d{1,2}\s*)?ep?|[-~])(\d{1,4}))?(?:\s*\/\s*(\d{1,4}|\?+))?(?![\da-z])/g, sepi: /season\s*(\d{1,2})\s*,?\s*(?:episode|ep\.?|e)\s*(\d{1,4})(?:\s*\/\s*(\d{1,4}))?/g, clock: /(^|[\s\uE000])\d{1,2}:\d{2}(?::\d{2})?(?=$|[\s\uE000])/g,
  all: rx(`(?:全部?|總共|一共|共|總)\\s*(${NN})\\s*(${ANY})(?:\\s*(?:完結|已完結|完))?`), end: rx(`(${N})\\s*(${ANY})\\s*(?:全(?!部看)|已?完結|完(?![了成全整食走讀畢結]))`), eps: /\(\s*(\d{1,4})\s*(eps?|episodes|chapters|vols?|volumes|pages)\s*\)/g,
  span: rx(`(?:第|ep?\\.?|ch\\.?|vol\\.?)?\\s*(\\d{1,4})\\s*(?:-|~|到|至)\\s*(\\d{1,4})\\s*(${ANY})`), upto: rx(`(?:(?:看|讀|追|玩|聽|進度|目前)?\\s*到\\s*(?:第|ep\\.?|ch\\.?|vol\\.?|e)?|第|進度[:：]?\\s*(?:第)?|progress[:：]?\\s*|(?:^|[\\s${X}(\\[,:])(?:ep|episode|ch|chapter|chap|vol|volume|page|pg?|e|v|#)\\s*\\.?\\s*)\\s*(${NN})\\s*(?:(${ANY})\\s*)?(?:/\\s*(?:全|共)?\\s*(${N}|\\?+|-+|∞)\\s*)?(${ANY})?(?:まで(?!\\s*(?:視聴|見|観|読))|為止|的時候)?(?![\\d%.a-z])`),
  slash: rx(`(^|[^\\d./a-z-])(?:ep?\\.?|第)?(${N})\\s*(${ANY})?\\s*/\\s*(?:全|共)?\\s*(\\d{1,5}(?:\\.\\d)?|\\?+|-{1,2}(?!\\d)|∞)\\s*(${ANY})?(?!\\s*[/.]\\s*\\d|-\\d|\\d|[a-z])`), count: rx(`(^|[^\\d.a-z第])(\\d{1,5}(?:\\.\\d)?)\\s*\\+?\\s*(${ANY})(?:まで(?!\\s*(?:視聴|見|観|読))|為止|了)?`), pct: /(\d{1,3}(?:\.\d)?)\s*%/g,
  again: [rx(`(${CN}|\\d{1,2}|n)刷(?:中|了|完)?`), rx('第(n)(?:次|遍|輪)'), rx(`(?:(?:看|讀|玩|聽|刷)(?:到|了)?)?第\\s*(${NN})\\s*(?:次|遍|輪)(?:看|讀|玩|聽|刷|重看)?`), rx(`(?:看|讀|玩|聽|刷|重溫)(?:了|過)?\\s*(${NN})\\s*(?:次|遍|輪)(?!元)`), rx(`(${NN})\\s*(?:周目|週目)(?:中|完)?`)], re: rx(`重(?:看|讀|溫|玩|聽|刷)(?:了|過)?(?:\\s*(${NN})\\s*(?:次|遍|輪))?(?!版)|(?:re-?(?:watch|read|play)(?:ed|ing)?|見返し|再読)(?:\\s*[x*]\\s*(\\d{1,2}))?|(?:🔁|🔂|♻|🔄)(?:\\s*[x*]?\\s*(\\d{1,2}))?`), times: /(?:^|\s)[x*]\s*([2-9])(?=\s|$|\uE000)/g,
  by: rx(`(?:作者|原作|作家|原著|導演|監督|編劇|歌手|作曲|開發商?|製作|author|director|artist|directed by|written by)\\s*[:=]\\s*([^,，/|()#\\[\\]${X}]{1,40})`), byen: /(^|\s)by\s+([a-z\u00c0-\u024f](?:[\w\u00c0-\u024f.']|-(?=\w)|\s(?=[a-z\u00c0-\u024f])){2,40}|[\u3040-\u30ff\u3400-\u9fff·・]{2,14})(?=\s*(?:$|[-|,(\uE000]))/g,
  seasons: rx(`(^|[^第\\d一二三四五六七八九十])(?:(?:全|共)\\s*(?:${NN})\\s*季|(?:${NN})\\s*季\\s*(?:全|完)(?![\\u3400-\\u9fff]))`), srange: /(^|[^a-z0-9])s\s?(\d{1,2})\s*(?:-|~|到|至)\s*s?\s?(\d{1,2})(?![\da-z])/g, crange: rx(`第?\\s*(${NN})\\s*季?\\s*(?:-|~|到|至)\\s*第?\\s*(${NN})\\s*季`), aired: rx(`(?:已)?更(?:新)?(?:到|至)\\s*第?\\s*\\d{1,4}\\s*(?:${ANY})?|更新中`),
  tagline: rx(`(?:標籤|標簽|tags?|類型標籤|genres?)\\s*[:=]\\s*([^|${X}]+)$`), tag: /(^|[\s\uE000,、])#([^\s#,，、。()（）\uE000]{1,16})/g,
};
const HALF = { [word('四個半')]: 4.5, [word('四半')]: 4.5, [word('三個半')]: 3.5, [word('三半')]: 3.5, [word('兩個半')]: 2.5, [word('兩半')]: 2.5 };

function read(raw, ctx = {}) {
  const it = { title: '', alt: [], kind: '', state: '', tags: [], notes: [], raw: raw.trim(), why: [], got: 0 }, L = new Line(raw); let m;
  // 開頭的記號：項目符號、編號、核取方塊
  for (let k = 0; k < 4; k++) {
    if ((m = /^\s*\[\s*([xv✓✔]?)\s*\]\s*/.exec(L.s)) || (m = /^\s*([☐☑✓✔□☒])\s*/.exec(L.s))) { it.box = m[1] && !'☐□'.includes(m[1]) ? 'done' : 'want'; if (m[1] === '□') it.box = ''; }
    else if (!(m = BULLET.exec(L.s))) { if (it.no || (!(m = ORDER.exec(L.s)) && !(ctx.order && (m = /^\s*\d{1,4}\s+/.exec(L.s))))) break; it.no = true; }   // 編號只拿一次：「3 86 不存在的戰區」
    if (m[0].length >= L.s.length) break; L.cut(0, m[0].length); it.mark = true; const rest = L.s.slice(m[0].length); L.off = (L.off || 0) + m[0].length; L.s = rest; L.raw = L.raw.slice(m[0].length); if (L.off > 40) break;
  }
  const lop = (x) => { L.s = L.s.slice(x[0].length); L.raw = L.raw.slice(x[0].length); };
  if (!ctx.starry && (m = /^\s*[★☆⭐]\s*(?=[^\s★☆⭐\d½])/.exec(L.s))) { lop(m); it.mark = true; if (m[0].trim() !== '☆') it.fav = true; }   // 只有一顆、整份也沒人用星星打分：是花邊
  if ((m = TITLED.exec(L.s))) { lop(m); it.named = true; }
  if ((m = LEAD.exec(L.s)) && ctx.days || (m = /^\s*(0[1-9]|1[0-2])([0-3]\d)\s+(?=\S)/.exec(L.s)) && (ctx.days || m[1][0] === '0')) { it.first = [+m[1], +m[2]]; lop(m); }   // 日記的寫法：「1/15 年少日記」
  if (ctx.months && !it.first && (m = LEADMONTH.exec(L.s)) && toNum(m[1]) > 0 && toNum(m[1]) < 13) { it.first = [toNum(m[1])]; lop(m); }
  if ((m = SPEAKER.exec(L.s)) || (ctx.voices && (m = /^\s*([^:]{1,10}):\s*(?=\S)/.exec(L.s)) && ctx.voices.has(m[1].trim()))) lop(m);   // 貼上來的對話：「她：在看芙莉蓮」
  if ((m = LEADWEEK.exec(L.s))) lop(m);   // 「週五 葬送的芙莉蓮」
  if (TERM.test(L.s) && (ctx.kind === 'drama' || DRAMA.test(L.s) || /\d\s*[-~]\s*\d+\s*期|(?:^|\D)(?:[6-9]|\d{2,})\s*期\s*[全完]/.test(L.s))) L.s = L.s.replace(/(\d\s*)期/g, '$1集');   // 廣播劇一集叫一期；動畫的「二期」是第二季，不動
  for (let x; (x = (R.mdlink.lastIndex = 0, R.mdlink.exec(L.s)));) { it.link ||= L.raw.slice(x.index + x[1].length + 3, x.index + x[0].length - 1); L.cut(x.index, 1); L.cut(x.index + 1 + x[1].length, x[0].length - 1 - x[1].length); } L.take(R.link, (x) => { it.link ||= L.raw.slice(x.index, x.index + x[0].length); }); if (/~~.+~~/.test(L.s)) it.box ||= 'done'; L.take(R.em, () => true);
  // 書名號裡就是名字，先蓋起來：裡面的數字不是集數
  const names = []; L.take(/《([^《》]{1,80})》|〈([^〈〉]{1,80})〉|『([^『』]{1,80})』|<<([^<>]{1,80})>>/g, (x) => { names.push([x.index, L.raw.slice(x.index, x.index + x[0].length).replace(/^[《〈『<＜]+|[》〉』>＞]+$/g, '')]); });
  if (!names.length) { L.take(/^(\s*(?:[^\s「“"]{0,8}\s*)?)(?:「([^「」]{1,60})」|“([^“”]{1,60})”|"([^"]{1,60})")/, (x) => { const pre = x[1].trim(); if (pre && !heading(pre) && !stateHits(pre).length && !kindHits(pre + ' ').length) return false; names.push([x.index, L.raw.slice(x.index + x[1].length + 1, x.index + x[0].length - 1)]); }, 1); }
  it.quoted = names.length > 0; if (it.quoted) it.got += 2;

  /* 分數、進度、日期會互相搶同樣的數字：先看這行說的是「在看」還是「看完」 */
  const peek = () => stateHits(L.s).find((h) => h.w > 1)?.k || stateHits(L.s)[0]?.k || it.box || ''; let st = peek(); const lean = st || ctx.state || '', rate = (v, sure = true) => { if (it.rating) return; it.rating = half(v); it.got++; if (!sure) it.why.push('num'); };
  const unit = (w) => { const u = unitWord(w); if (u) it.unit ||= u === 'ep' && HUA(w) ? 'hua' : u; return u; }, prog = (p, t, w) => { if (it.progress === undefined && Number.isFinite(p)) { it.progress = p; it.got++; } if (t > 0 && Number.isFinite(t)) it.total ??= t; if (w) unit(w); };
  L.take(R.site, (x) => { it.notes.push(L.raw.slice(x.index, x.index + x[0].length)); });
  L.take(R.starx, (x) => { if (+x[1] > 5) return false; rate(+x[1] * 2); }); L.take(R.xstar, (x) => { if (+x[1] > 5) return false; rate(+x[1] * 2); });
  L.take(R.star, (x) => { const full = (x[0].match(/[★⭐✮✭⭑]|🌟|🌕/gu) || []).length, part = /½|🌗|🌓/.test(x[0]) ? 0.5 : /🌖/.test(x[0]) ? 1 : /🌘/.test(x[0]) ? 0.5 : 0, none = (x[0].match(/[☆✩]|🌑/gu) || []).length; if (full === 1 && !part && !none) { if (LETTER.test(L.s[x.index - 1] || '') && LETTER.test(L.s[x.index + x[0].length] || '')) return false; it.fav = true; return; } rate(full + part > 5 || full + none === 10 ? full : (full + part) * 2); });
  L.take(R.heart, (x) => { rate((x[0].match(/❤|♥|🧡|💛|💚|💙|💜|🖤|🩷|💖/gu) || []).length * 2, false); });
  L.take(R.rated, (x) => { const v = +x[1], full = +x[2] || (/星/.test(x[3] || '') ? 5 : v > 10 ? 100 : 10); if (v > full) return false; rate((v / full) * 10); }); L.take(R.full, () => rate(10), 1);
  L.take(R.points, (x) => { const v = +x[2], full = +x[3] || (v > 10 ? 100 : 10); if (v > full || (v > 10 && v < 30)) return false; rate((v / full) * 10); }, 1);
  L.take(R.starword, (x) => { const v = HALF[x[3].replace(/\s/g, '')] ?? toNum(x[3]) + (/半$/.test(x[2]) ? 0.5 : 0); if (!(v > 0 && v <= 5)) return false; rate(v * 2); }, 1); L.take(R.starsen, (x) => { if (+x[1] > 5) return false; rate(+x[1] * 2); });

  // 重看幾次
  let many = 0; const wish = (x) => WISH.test(L.s.slice(Math.max(0, x.index - 6), x.index));
  for (const re of R.again) L.take(re, (x) => { if (wish(x)) return false; if (x[1] === 'n') { many = 1; it.got++; return; } const v = toNum(x[1]); if (!(v >= 2 && v < 100)) return v === 1 ? undefined : false; it.again ??= v - 1; it.got++; }); if (many) it.again ??= 1;
  L.take(R.re, (x) => { if (wish(x)) return false; it.again ??= toNum(x[1] || x[2] || x[3]) || 1; it.got++; }); L.take(R.times, (x) => { it.again ??= +x[1] - 1; });
  L.take(/\.{3,}|[…⋯]+(?=\s*[\d★⭐])/g, () => true);   // 目錄式的點點：「沙丘……9/10」
  // 日期
  if (it.first) { const [mo, d] = it.first, y = ctx.year || (iso(YEAR(), mo, d || 1) > today() ? YEAR() - 1 : YEAR()), day = iso(y, mo, d); if (day) { if (lean === 'doing') it.started = day; else if (lean === 'want') it.added = day; else it.finished = day; it.got++; } }
  const days = dateHits(L.s); for (let i = 0; i < days.length; i++) {
    const d = days[i], e = days[i + 1], gap = e ? L.s.slice(d.i + d.n, e.i) : '', before = L.s.slice(Math.max(0, d.i - 8), d.i), after = L.s.slice(d.i + d.n, d.i + d.n + 8);
    if (e && /^\s*(?:日)?\s*(?:-|~|至|到|→|–)\s*$/.test(gap)) { it.started = d.day; if (lean !== 'doing') it.finished = e.day; it.got++; L.cut(d.i, e.i + e.n - d.i); i++; continue; }
    const out = rx('上映|播出|開播|發售|發行|出版|發布|首播|release|premiere|公開|配信|上線', '');
    if (out.test(before) || out.test(after)) { it.year ??= +d.day.slice(0, 4); continue; }
    if (rx('開始|入坑|開坑|start|since|自', '').test(before + after.slice(0, 5)) || /^\s*[-~]\s*$/.test(L.s.slice(d.i + d.n)) || lean === 'doing') it.started ||= d.day; else if (lean === 'want') { if (d.day.length < 5) it.year ??= +d.day; else it.added = d.day; } else it.finished ||= d.day;
    it.got++; L.cut(d.i, d.n); L.take(rx(`(?:開始看?|入坑日?|開坑|看完|started|finished|完成)\\s*[:於在]?\\s*(?=${X})`), () => { });
  }
  L.take(rx('(?:^|[^\\d])((\\d{4})\\s*年)(?![代度前後])'), (x, i) => { const y = +x[2]; if (y < 1900 || y > YEAR() + 3) return false; const near = L.s.slice(i + x[0].length, i + x[0].length + 6); if (/^\s*版/.test(near)) return false; if (lean === 'done' || SEEN(near)) it.finished ||= String(y); else it.year ??= y; it.got++; }, 0);
  L.take(/[([]\s*((?:18|19|20)\d{2})\s*[)\]]/g, (x) => { if (+x[1] > YEAR() + 3) return false; it.year ??= +x[1]; it.got++; });
  L.take(rx(`(^|[\\s${X}(\\[,~-])(\\d{1,2})\\s*月\\s*(\\d{1,2})\\s*[日號]`), (x) => { const day = iso(ctx.year || YEAR(), x[2], x[3]); if (!day) return false; if (lean === 'doing') it.started ||= day; else if (lean !== 'want') it.finished ||= day; it.got++; }, 1);
  if (lean === 'done') L.take(rx(`(^|[\\s${X}(\\[,])(\\d{1,2})\\s*月(?:份|底|初|中)?(?=\\s*(?:$|[\\s${X})\\],]|看|讀|補|追|玩))`), (x) => { const day = iso(ctx.year || YEAR(), x[2]); if (!day) return false; it.finished ||= day; }, 1);

  if (days.length || it.finished || it.started) L.take(R.clock, () => { }, 1);
  // 季數留在名字裡，集數拿走
  const season = (n) => { it.season = n; }, note = (x, i = x.index) => { it.notes.push(L.raw.slice(i, x.index + x[0].length).trim()); it.got++; };
  L.take(R.srange, (x) => { it.notes.push('第 ' + +x[2] + ' 到 ' + +x[3] + ' 季'); it.got++; }, 1); L.take(R.crange, (x) => { if (!(toNum(x[2]) > toNum(x[1]))) return false; note(x); }); L.take(R.seasons, note, 1); L.take(R.aired, (x) => note(x));
  L.take(R.sxe, (x) => { season(+x[2]); prog(+(x[4] || x[3]), +x[5] || 0, 'ep'); }, 1); L.take(R.sepi, (x) => { season(+x[1]); prog(+x[2], +x[3] || 0, 'ep'); });
  L.take(R.eps, (x) => { prog(undefined, +x[1], x[2]); }); L.take(R.all, (x) => { const v = toNum(x[1]); if (!(v > 0)) return false; prog(undefined, v, x[2]); it.got++; }); L.take(R.end, (x) => { prog(undefined, +x[1], x[2]); it.got++; });
  L.take(R.span, (x) => { if (+x[2] <= +x[1]) return false; prog(+x[2], 0, x[3]); });
  L.take(R.upto, (x) => {
    const v = toNum(x[1]), w = x[2] || x[4], head = x[0].slice(0, x[0].indexOf(x[1])).trim(), t = +x[3] || 0; if (!Number.isFinite(v) || /^[一二三四五六七八九十百两零〇]/.test(x[1]) && !w) return false;
    if (/^第$/.test(head) && !w && !x[3]) return false;   // 「第 5」後面沒有單位：不猜
    if (/^[ev#]$/.test(head) && !w && !x[3] && L.s.slice(0, x.index).trim() === '') return false;
    if (it.progress !== undefined && v !== it.progress) { note(x); return; } prog(v, t, w); if (!w) unit({ ep: 'ep', episode: 'ep', e: 'ep', ch: 'ch', chapter: 'ch', chap: 'ch', vol: 'vol', volume: 'vol', v: 'vol', page: 'page', pg: 'page', p: 'page' }[head.replace(/[^a-z]/g, '')] || '');
  });
  L.take(R.slash, (x, i) => {
    const a = +x[2], b = +x[4], w = x[3] || x[5]; if (it.progress !== undefined && it.rating) return false;
    if (Number.isNaN(b)) { if (a % 1) return false; prog(a, 0, w); return; }
    if (w) { if (a > b) return false; prog(a, b, w); return; }
    if (b === 10 || b === 5 || b === 100) { if (a > b) return false; if (it.rating || (lean === 'doing' && !(a % 1) && it.progress === undefined && b !== 100)) { if (it.progress !== undefined) return false; prog(a, b); if (!it.rating) it.why.push('num'); return; } rate((a / b) * 10, a % 1 > 0 || a / b > 0.55 || lean === 'done' || lean === 'drop'); return; }
    if (b <= 3 || a % 1) return false;                       // 亂馬 1/2
    if (a > b || (st === 'done' && a < b)) { if (st === 'done' && a <= 12 && b <= 31) { it.finished ||= iso(ctx.year || YEAR(), a, b); it.got++; return; } if (a > b) return false; }   // 看完 3/12＝三月十二日；22/7 是名字
    if (it.progress !== undefined) return false; prog(a, b);
  }, 1);
  L.take(R.count, (x) => { const v = +x[2], w = x[3], u = unitWord(w); if (!(v > 0) || (u === 'sec' && JIE(w))) return false; if (it.progress !== undefined) { if (it.total !== undefined || v < it.progress) return false; it.total = v; unit(w); return; } if (st === 'done' && ['ep', 'ch', 'vol'].includes(u)) { it.total ??= v; } prog(v, 0, w); }, 1);
  if (it.progress === undefined) L.take(new RegExp(`(^|[\\s${X}\\u3040-\\u30ff\\u3400-\\u9fff])\\(?1\\s*[-~]\\s*(\\d{1,3})\\)?(?=\\s*(?:$|${X}))`, 'g'), (x) => { if (+x[2] < 2) return false; prog(+x[2], 0); }, 1);   // 「冰與火之歌 1~5」
  L.take(rx(`(?:(?:看|讀|追|補|刷|玩|聽)到(?:了)?|目前|現在)\\s*(?=${X})`), () => { });
  L.take(R.pct, (x) => { if (+x[1] > 100) return false; if (+x[1] === 100) { it.pct = 100; return; } if (it.progress === undefined) { prog(+x[1], 100); it.unit = 'pct'; } });

  if (!it.rating && it.progress !== undefined) L.take(new RegExp(`${X}\\s*((?:10|\\d)(?:\\.\\d)?)\\s*$`, 'g'), (x) => { if (!(+x[1] >= 1 && +x[1] <= 10)) return false; rate(+x[1]); });   // 「芙莉蓮 28/28 9」
  L.take(new RegExp(`(^|[\\s${X}])([◎○△▲▽✕])(?=\\s*$)`, 'g'), (x) => { it.notes.push(x[2]); }, 1);   // 日文清單的評價記號；「ゆるキャン△」黏著名字，不動
  // 誰做的、標籤
  L.take(R.by, (x) => { it.creator ||= L.raw.slice(x.index + x[0].length - x[1].length, x.index + x[0].length).trim(); it.got++; }); L.take(R.byen, (x) => { it.creator ||= L.raw.slice(x.index + x[0].length - x[2].length, x.index + x[0].length).trim(); }, 1);
  L.take(R.tagline, (x) => { it.tags.push(...L.raw.slice(x.index + x[0].length - x[1].length, x.index + x[0].length).split(/[\s,，、/|]+/).filter(Boolean)); }); L.take(R.tag, (x) => { if (/^\d+$/.test(x[2])) return false; it.tags.push(L.raw.slice(x.index + x[1].length + 1, x.index + x[0].length)); }, 1);
  const labels = L.take(LABEL, () => true); if (it.rating) L.take(rx(`(?:我的)?(?:評分|評價|分數|推薦度?|rating|score)\\s*[:=]?\\s*(?=${X})`), () => { });

  // 狀態：先出現的算數，同一種說法的一起拿走
  const hits = stateHits(L.s), first = hits.find((h) => h.w > 1) || hits.find((h) => h.w === 1); for (const h of hits) if (h.k === first?.k || (first && h.w === 3)) L.cut(h.i, h.n);
  st = first?.k || it.box || ''; if (first) it.got++;
  // 分類：書名號前面的、括號裡的、單獨一格的
  for (const h of kindHits(L.s)) { if (it.kind && h.k !== it.kind && h.w < 2) continue; const w = L.s.slice(h.i, h.i + h.n), solo = h.w !== 1 || it.quoted || /[[(|,:]\s*$|^\s*$|\uE000\s*$/.test(L.s.slice(0, h.i)) || /^\s*(?:[)\]|,:]|$|\uE000)/.test(L.s.slice(h.i + h.n)) || (HAN.test(w) && h.n > 1); if (!solo) continue; if (h.w !== 0 && LETTER.test(L.s.replace(new RegExp(X, 'g'), '')) && L.s.replace(new RegExp(X, 'g'), ' ').trim() === w && !it.quoted) continue; if (KEPT(w)) { it.kind ||= /ov?a|ona/.test(w) ? 'anime' : 'film'; continue; } it.kind ||= h.k; if (kindTag(w)) it.tags.push(L.raw.slice(h.i, h.i + h.n)); L.cut(h.i, h.n); }

  /* 剩下的字：名字、別名、感想 */
  if (it.quoted) {
    it.title = names[0][1].trim(); parens(L, it, ctx, true); for (const [, n] of names.slice(1)) it.notes.push('《' + n + '》');
    const rest = pieces(L).map(tidy).filter((x) => x && LETTER.test(x)); const parted = rest.filter((r) => VERSION.test(word(r))).length === 1; for (const r of rest) { if (parted && VERSION.test(word(r))) { it.title += ' ' + r; continue; } if (LEADIN.test(flat(r))) continue; const by = /^([\u3400-\u9fff·・]{2,8})\s*(?:著|作)$/.exec(r) || /^[/／]\s*([\u3400-\u9fff·・]{2,10})$/.exec(r); if (by && !it.creator) it.creator = by[1]; else if (/^[(（]/.test(r) || (!CJK.test(r) && !REMARK_EN.test(r) && r.length > 2 && !it.alt.length)) it.alt.push(r.replace(/^[(（]|[)）]$/g, '')); else it.notes.push(r); }
  } else { it.lean = st || ctx.state || ''; name(L, it, ctx); }
  if (it.season > 1 && it.title && !rx('第.{1,3}季|season|s\\d', 'i').test(flat(it.title))) it.title += CJK.test(it.title) ? ` 第${'零一二三四五六七八九十'[it.season] || it.season}季` : ` S${it.season}`;
  it.state = st; it.marks = labels; return it;
}
/** 沒被認走的字，照原文切成一段一段 */
function pieces(L) { const out = []; let a = -1; for (let i = 0; i <= L.s.length; i++) { if (i < L.s.length && L.s[i] !== X) { if (a < 0) a = i; } else if (a >= 0) { out.push(L.raw.slice(a, i)); a = -1; } } return out; }

const SHORT = Object.fromEntries([['漫', 'manga'], ['動', 'anime'], ['番', 'anime'], ['書', 'novel'], ['小', 'novel'], ['文', 'novel'], ['影', 'film'], ['劇', 'series'], ['遊', 'game'], ['音', 'music'], ['廣', 'drama']].map(([t, k]) => [flat(t), k])), GRADE = [['s{1,3}', 10], ['a\\+', 9], ['a', 8], ['a-|b\\+', 7], ['b', 6], ['b-|c\\+', 5], ['c', 4], ['c-', 3], ['d[+-]?', 2], ['[ef]', 1]].map(([x, n]) => [new RegExp(`\\s(?:${x})$`), n]);
function parens(L, it, ctx, titled) {
  let span;
  // 括號裡用逗號、斜線隔開的一格：年份、題材、分類，都不是就放進 rest
  const sort = (x, rest) => { const g = word(x), k = kindHits(g)[0]; if (/^(?:19|20)\d{2}$/.test(g)) it.year ??= +g; else if (GENRES.test(g)) it.tags.push(x); else if (k?.n === g.length) { it.kind ||= k.k; if (kindTag(g)) it.tags.push(x); } else if (!REGION.test(g)) rest.push(x); };
  L.s = L.s.replace(/[([]\s*[\uE000\s,/|:-]*\s*[)\]]/g, (m) => X.repeat(m.length));
  // 括號：版本留在名字裡，別國的名字放別名，題材變標籤，其餘是感想
  L.take(/\(([^()]{1,80})\)|\[([^[\]]{1,80})\]/g, (m) => {
    const c = L.raw.slice(m.index + 1, m.index + m[0].length - 1).replace(/\uE000/g, '').trim(), f = word(c.replace(EMOJI, '')), before = titled || L.s.slice(0, m.index).replace(/\uE000/g, ' ').trim(); if (!f) return; if (m[0].includes(X)) { for (const x of pieces({ s: m[0].slice(1, -1), raw: L.raw.slice(m.index + 1, m.index + m[0].length - 1) }).flatMap((x) => x.split(/[,，、/／|]/)).map(tidy).filter((x) => LETTER.test(x))) sort(x, it.notes); return; }
    if (VERSION.test(f)) return false; if (GENRES.test(f)) { it.tags.push(c); return; }
    if (!before) { const after = L.s.slice(m.index + m[0].length).replace(/\uE000/g, ' ').trim(); if (!after) return false; if (SHORT[f]) { it.kind ||= SHORT[f]; return; } if (/^(?:10|\d)(?:\.\d)?$/.test(f) && !it.rating && (+f % 1 || +f > 5)) { it.rating = half(+f); it.got++; return; } if ([...c].length <= 6) { it.tags.push(c); return; } it.notes.push(c); return; }
    if ((span = /^((?:19|20)\d{2})\s*[-~]\s*(?:(?:19|20)?\d{2}|present|now|至今)?$/.exec(f))) { it.year ??= +span[1]; return; }   // 「(2002-2008)」
    if (ctx.nested && it.lean !== 'doing' && it.progress === undefined && /^\d{1,4}$/.test(f)) { it.progress = +f; it.why.push('num'); it.got++; return; }   // 每一行都寫「芙莉蓮(28)」
    if (it.lean === 'doing' && it.progress === undefined && /^\d{1,4}$/.test(f) && !/^(?:19|20)\d\d$/.test(f)) { it.progress = +f; it.got++; return; }   // 正在看：「藥屋（7）」是第幾集
    if (/^\d{1,2}(?:\.\d)?$/.test(f)) { if (it.rating || (+f < 6 && !(+f % 1))) return false; if (+f > 10) { if (it.total || !['anime', 'series', 'manga'].includes(it.kind || ctx.kind)) return false; it.total = +f; it.why.push('num'); return; } it.rating = half(+f); it.got++; return; }
    // 「（Dune, 2021）」「（日劇／2013／懸疑）」：一格一格認
    const cells = c.split(/\s*[,，、/／|]\s*/).filter(Boolean); if (cells.length > 1 && cells.some((x) => /^(?:19|20)\d{2}$/.test(x) || GENRES.test(word(x)))) { for (const x of cells) sort(x, it.alt); return; }
    if (remark(c) || /[，。,;；]/.test(c)) { it.notes.push(c); return; }
    if (!REGION.test(f)) it.alt.push(...c.split(/\s*[/／]\s+|\s+[/／]\s*/).map((x) => x.trim()).filter(Boolean));
  });
}
const LEADIN = rx('^\\s*(?:(?:just|i|i.?ve|i.?m|we|finally|still|also|recently|currently|now|on|of|to|am|been|so|and|我們?|你們?|妳|他們?|她們?|最近|剛剛?|剛才|今天|昨天|昨晚|終於|目前|現在|又|也|都|還|就|已經|一直|在|把|了|的)\\s*)+$', '');
const SAYS = rx('^\\s*(\\S{1,4}(?:說|推薦的?|大推))\\s+(?=\\S{2})', ''), MADE = rx('(?:漫畫|動畫|小說|廣播劇)$', '');
function name(L, it, ctx) {
  parens(L, it, ctx);
  const parts = pieces(L).flatMap((p) => p.split(/\s*[|｜;；。]\s*|\s*→\s*|\s+\/\/\s+/)).map((p) => p.replace(EMOJI, ' ')).map((p) => p.trim()).filter((p) => LETTER.test(p));
  while (parts.length > 1 && LEADIN.test(flat(parts[0]))) parts.shift(); if (!parts.length) return; let head = parts.shift().replace(/^(?:of|the end of)\s+(?=\S)/i, ''), m; if (ctx.grade && !it.rating && it.lean !== 'want' && (m = GRADE.map(([re, n]) => [re.exec(flat(head)), n]).find(([x]) => x))) { it.rating = m[1]; it.got++; head = head.slice(0, m[0].index); } const keep = (x) => { x = tidy(x); if (x && LETTER.test(x)) it.notes.push(x); };
  if (it.lean === 'want' && (m = SAYS.exec(flat(head)))) { it.notes.push(head.slice(0, m[1].length)); head = head.slice(m[0].length); }   // 「小雨說 花束般的戀愛」
  if (it.state !== undefined && it.got && (m = /^(\S.{0,24}?)了\s*[！!。，,～~]+\s*(.*)$/.exec(head)) && LETTER.test(m[1])) { keep(m[2]); head = m[1]; }   // 「看完沙丘2了！IMAX 超讚」
  // 名字後面接著感想：「沙丘，視覺超強」「沙丘 很好看」「沙丘 - 每週都哭」
  const comma = head.search(/[，,]/); if (comma > 0) { const a = head.slice(0, comma), b = head.slice(comma + 1); if (LETTER.test(a) && (remark(b) || [...b].length > 14 || it.got) && !(CJK.test(a) && [...tidy(a)].length < 3 && !remark(b) && [...b].length < 9)) { keep(b); head = a; } }
  if ((m = /\s+[-–—]+\s+|\s*——+\s*/.exec(head)) && m.index > 0) { const a = head.slice(0, m.index), b = head.slice(m.index + m[0].length); if (['novel', 'manga', 'music'].includes(it.kind || ctx.kind) && !remark(b) && [...b].length <= (CJK.test(b) ? 8 : 28) && !it.creator && LETTER.test(b)) { it.creator = tidy(b); head = a; } else if (remark(b) || (CJK.test(a) && CJK.test(b) && it.got)) { keep(b); head = a; } }
  if ((m = /[：:]/.exec(head)) && m.index > 1 && remark(head.slice(m.index + 1))) { keep(head.slice(m.index + 1)); head = head.slice(0, m.index); }
  if ((m = TAIL.exec(flat(head))) && m.index > 0 && LETTER.test(head.slice(0, m.index))) { keep(head.slice(m.index)); head = head.slice(0, m.index); }
  head = head.replace(/\s*(?:·{2,}|_{2,}|-{3,})+\s*$/, '');
  // 「進擊的巨人 / 進撃の巨人 / Attack on Titan」
  const names = head.split(/\s+\/\s+|\s*／\s*/).map(tidy).filter(Boolean); it.title = names[0] || ''; it.alt.unshift(...names.slice(1));
  if (it.state !== undefined) it.title = it.title.replace(/^(?:把|今天|昨天|昨晚|剛剛?|終於|最近|目前|已經|又|都|我)\s+(?=\S{2})/, '').replace(/^把(?=\S{2,}$)/, (x) => (it.got && /看完|讀完|追完|玩完/.test(it.raw) ? '' : x)).replace(/^的(?:有|是)?\s*(?=\S{2})/, (x) => (it.got ? '' : x));
  // 名字後面單獨一個「8.5」：是分數（整數不猜，可能是續集的編號）
  if (!it.rating && (m = /\s(\d\.\d)$/.exec(it.title))) { it.rating = half(+m[1]); it.got++; it.title = it.title.slice(0, m.index).trim(); }
  if ((m = /\s(\d{1,4})$/.exec(it.title)) && +m[1] > 0) {
    if (it.lean === 'doing' && it.progress === undefined && !['film', 'music'].includes(it.kind || ctx.kind)) { it.progress = +m[1]; if (+m[1] < 4) it.why.push('num'); it.got++; it.title = it.title.slice(0, m.index).trim(); }
    else if (ctx.tail && !it.rating && it.lean !== 'want' && +m[1] <= 10) { it.rating = +m[1]; it.got++; it.title = it.title.slice(0, m.index).trim(); }
  }
  if (it.got && [...it.title].length > 3 && (m = MADE.exec(flat(it.title)))) { it.kind = kindHits(m[0])[0]?.k || it.kind; it.title = it.title.slice(0, m.index).trim(); }   // 「海賊王漫畫看到 1100 話」
  if (it.fav && !it.rating) it.notes.push('★'); if (parts.length && !it.rating && it.lean !== 'want' && /^(?:10|\d)(?:\.\d)?$/.test(m = flat(parts.at(-1)).trim()) && +m >= 1 && (+m % 1 || it.lean === 'done')) { it.rating = half(+m); it.got++; parts.pop(); }   // 「誅仙｜看完｜8.5」
  if (it.progress === undefined && ['anime', 'manga', 'novel'].includes(it.kind || ctx.kind) && parts.length && /^\d{2,4}\+?$/.test(m = flat(parts.at(-1)).trim())) { it.progress = parseInt(m, 10); it.got++; parts.pop(); }
  if ((m = /\s(\d{3,4})$/.exec(it.title)) && it.progress === undefined && !/^(?:19|20)\d\d$/.test(m[1]) && ['anime', 'manga', 'novel'].includes(it.kind || ctx.kind)) { it.progress = +m[1]; it.got++; it.title = it.title.slice(0, m.index).trim(); }   // 「海賊王 更新中 1100+」
  for (const p of parts) if (VERSION.test(word(p))) it.title += ' ' + tidy(p); else keep(p);
}

/* ---------- 一行好幾部 ---------- */
const COUNTED = rx(`\\d\\s*(?:${ANY}|期|%|分)|s\\d+\\s*e|\\bep?\\s*\\d`, ''), COUNTS = rx(`(?:第|全|共|已|更新到|看到|s\\d+)?\\s*(?:ep?)?\\s*\\d+\\s*(?:${ANY}|期|%|分)?\\s*(?:完結|完|全)?`), named = (x) => [...tidy(flat(x).replace(/\([^()]*\)/g, ' ').replace(COUNTS, ' '))].filter((c) => LETTER.test(c)).length > 1;
const titleish = (s) => { const t = tidy(s).replace(/。$/, ''), n = [...t].length; return n >= 1 && n <= (CJK.test(t) ? 26 : 60) && LETTER.test(t) && !(remark(t) && !/\d|[★⭐]/.test(t)); };
const lax = (s) => titleish(s) || (CJK.test(s) && [...tidy(s)].length < 11 && !/[\s，。！？!?~～]/.test(tidy(s)) && !PRAISE(flat(tidy(s)))) || (!CJK.test(s) && !/[.!?]$/.test(s.trim()) && s.trim().split(/\s+/).length < 6 && !/^(?:it|so|very|really|must|too|but|not|i|this|that)\b/i.test(s.trim()));   // 前面說了「to watch:」，slow horses 就是片名；【恐怖】後面的「哭悲」也是
function split(body, led, alone) {
  const first = /^\s*(\d{1,2})\s*[.)、〉>:]/.exec(flat(body)); for (const re of [BULLET, ORDER]) { const m = re.exec(flat(body)); if (m && !(alone && re === ORDER && +/\d+/.exec(m[0])?.[0] > 1)) body = body.slice(m[0].length); }   // 「想補：86、奇諾之旅」的 86 是名字
  const firm = (p) => Object.assign(p, { firm: true }), f = flat(body), cutAt = (cuts) => cuts.map((c, i) => body.slice(c, cuts[i + 1] ?? body.length).trim()).filter(Boolean), quotes = [...f.matchAll(/《[^《》]+》/g)];
  if (quotes.length > 1) { const cuts = quotes.map((q) => q.index); return cuts.map((c, i) => body.slice(i ? c : 0, cuts[i + 1] ?? body.length).replace(/(?:[、,，/／和跟與及\s]|還有|以及)+$/, '')); }
  // 一行裡自己編了號：「1)沙丘 2)芭比 3)奧本海默」
  const marks = [...f.matchAll(/(?:^|\s)(\d{1,2})\s*[.)、〉>]\s*(?=[^\d\s])/g)]; if ((marks.length > 1 || (marks.length && first && +marks[0][1] === +first[1] + 1)) && marks.every((m, i) => !i || +m[1] === +marks[i - 1][1] + 1)) { const cuts = marks.map((m) => m.index); return firm([...(cuts[0] > 0 && LETTER.test(body.slice(0, cuts[0])) ? [body.slice(0, cuts[0])] : []), ...cuts.map((c, i) => body.slice(c, cuts[i + 1] ?? body.length).trim())]); }
  const rings = [...f.matchAll(/[①-⑳❶-❿➀-➓⓪-⓿]/g)].map((m) => m.index); if (rings.length && LETTER.test(body.slice(0, rings[0]) || (rings.length > 1 ? 'x' : ''))) { const p = cutAt(rings[0] ? [0, ...rings] : rings); if (p.every((x) => LETTER.test(x))) return firm(p); }
  // 「咒術 0 ✔️ 咒術S1 ✔️ 死滅迴游 ✖️」：記號在每一部的後面（或前面）
  const ticks = [...f.matchAll(/[✅☑✔✓☐◻❌✖✗✘⭕]+/g)]; if (ticks.length > 1) { const p = cutAt(f.slice(0, ticks[0].index).trim() ? [0, ...ticks.slice(0, -1).map((m) => m.index + m[0].length)] : ticks.map((m) => m.index)); if (p.length > 1 && p.every((x) => titleish(x.replace(/[✅☑✔✓☐◻❌✖✗✘⭕]/g, ' ')))) return firm(p); }
  const by = (re) => body.split(re).map((x) => x.trim()).filter(Boolean), outside = f.replace(/\([^()]*\)|\[[^\][]*\]|「[^「」]*」/g, (m) => ' '.repeat(m.length));
  // 「奧本海默 7/10 巴比 6/10 沙丘2 9/10」：每個分數前面都是一部
  const fracs = [...outside.matchAll(/(?:^|[^\d/.-])\d{1,4}(?:\.\d)?\/\d{1,4}(?=\s|$)/g)]; if (fracs.length > 1 && !LETTER.test(outside.slice(fracs.at(-1).index + fracs.at(-1)[0].length))) { const p = cutAt([0, ...fracs.slice(0, -1).map((m) => { const e = m.index + m[0].length; return e + /^[^a-z0-9\u3040-\u30ff\u3400-\u9fff(\[]*/.exec(f.slice(e))[0].length; })]); if (p.every((x) => titleish(x.replace(/\d{1,4}(?:\.\d)?\/\d{1,4}\s*$/, '')))) return firm(p); }
  // 「芙莉蓮(28話完)/我推的孩子(11話完)」：每一段都帶自己的進度，就不是同一部的別名
  if (/\//.test(outside)) { const p = by(/\s*[/／]\s*(?![^（(]*[)）])/), own = p.filter((x) => COUNTED.test(flat(x))); if (p.length > 1 && own.length > 1 && own.length >= p.length - 1 && p.every((x) => named(x) && titleish(x.replace(/[（(][^（）()]*[)）]/g, '')))) return p; }
  // 「魔戒 1、2、3 都看了」：同一個名字的三部
  const run = /^([^、,&+]*[^\d\s、,&+])\s*(\d{1,2})((?:\s*[、,&+]\s*\d{1,2})+)(?!\d)(.*)$/.exec(f); if (run) { const ns = [run[2], ...run[3].match(/\d+/g)].map(Number), at = run[1].length, base = body.slice(0, at), tail = body.slice(f.length - run[4].length); if (LETTER.test(base) && ns.every((n, i) => !i || n === ns[i - 1] + 1)) return firm(ns.map((n) => `${base} ${n}${tail && !/^\s/.test(tail) && !unitWord(tail) ? ' ' : ''}${tail}`)); }
  if (/、/.test(outside)) { const p = by(/、(?![^（(]*[)）])/); if (p.length > 1 && p.every(led ? lax : titleish) && (led || p.length > 2 || p.every((x) => [...x].length <= 16))) return p; }
  if (led && /;/.test(outside)) { const p = by(/[;；]/); if (p.length > 1 && p.every(titleish)) return p; }
  if (/,/.test(outside)) { const p = by(/[,，](?![^（(]*[)）])/), short = p.every((x) => [...x].length <= (CJK.test(x) ? 14 : 40)); if (p.length > 2 && p.every(led ? lax : titleish) && short) return p; if (led && p.length === 2 && p.every(titleish) && short && !GREET(flat(p[0]))) return p; }
  if (/\s\/\s/.test(outside)) { const p = by(/\s+\/\s+/), kinds = new Set(p.map(script)); if (p.length > 1 && p.every(titleish) && (led || (p.length > 2 && kinds.size === 1 && kinds.has('han')) || (p.length === 2 && kinds.size === 1 && kinds.has('han') && !akin(p)))) return p; }
  if (alone && /\|/.test(outside)) { const p = by(/\s*[|｜]\s*/), kinds = new Set(p.map(script)); if (p.length > 2 && kinds.size === 1 && p.every((x) => titleish(x) && [...x].length <= 16 && !/\d/.test(x) && !heading(flat(x)))) return p; }
  if (led && !/\d/.test(f)) { const p = by(/\s+/); if (p.length > 2 && p.every((x) => HAN.test(x) && [...x].length >= 2 && [...x].length <= 9)) return p; }
  return null;
}
const script = (s) => (/[\uac00-\ud7af]/.test(s) ? 'hangul' : KANA.test(s) ? 'kana' : HAN.test(s) ? 'han' : 'latin'), akin = ([a, b]) => { const x = word(tidy(a)), y = word(tidy(b)); return x.slice(0, 2) === y.slice(0, 2); };

/* ---------- 網頁整頁複製下來的說明列 ---------- */
const INFO = rx('分鐘|出版社|\\d+(?:\\.\\d+)?元|[(（](?:中國大陸|中國香港|中國台灣|台灣|香港|日本|美國|韓國|英國|法國|電影節)|\\d+話\\s*/', '');
function info(raw, last) {
  const f = flat(raw), seg = raw.split(/\s*\/\s*/); if (seg.length < 3 || !INFO.test(f) || !last) return false;
  const y = /(?:^|\D)((?:19|20)\d{2})(?!\d)/.exec(f); if (y) last.year ??= +y[1]; const ep = EPS.exec(f); if (ep) { last.total ??= +ep[1]; last.kind ||= 'anime'; last.unit ||= 'ep'; }
  if (BOOK(f)) { last.kind ||= 'novel'; if (!/\d/.test(seg[0])) last.creator ||= tidy(seg[0]).replace(/^\[[^\]]+\]\s*|^［[^］]+］\s*/, ''); } else if (MINUTES(f) && !ep) last.kind ||= 'film'; return true;
}

const OWN = rx('^\\s*(?:[-*+•·]\\s*)?(?:狀態|進度|觀看進度|類型|類別|分類|日期|看完日期|開始日期|完成日期|年份|status|progress|type|category|date)\\s*[:=]', '');   // 「狀態：看完」是上一部的欄位，不是標題列
const ONEWORD = /^(?:read|done|seen|played|beaten|cleared|planning|later|next|wish|now)$/i, SEASON = rx('^\\s*[#*=~\\[(-]*\\s*[春夏秋冬](?:季|番|天)?\\s*[#*=~\\])-]*\\s*:?\\s*$', ''), ASK = rx('(?:什麼|啥|哪[部些個]|好看嗎|是嗎|對嗎)[?？~]*$', ''), SEQ = rx('\\s*(?:第[\\d一二三四五六七八九十]{1,3}[季期部]|s\\d{1,2}|season\\s*\\d+|part\\s*\\d+)$', '');
const DOT = /^[^，,；;！!？?。]{2,10}。$/;   // 「天氣之子 / 你的名字。 / 鈴芽之旅」：句號是名字的一部分
const PROSE = /[，,。；;！？!?].*[，,。；;！？!?]|[。！？!?]$|[：:]$/;
/** 文字 → 一部一部：{ title, alt, kind, year, creator, state, progress, total, unit, unit_name, rating, started, finished, again, tags, link, say, raw, sure, why }。
 *  沒寫的欄位是空的（kind、state 是空字串），由畫面問本人；rows.left＝看起來不是作品的那幾行 */
export function parse(text, { kind = '', state = '' } = {}) {
  const rows = [], left = [], lines = clean(text).replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/\s+$/, '').slice(0, 600)).slice(0, 6000);
  const table = grid(lines); if (table) { const r = dedupe(tableRows(table, { kind, state })); if (r.length) { r.left = []; return r; } }
  // 有直線或定位點、但不成表格的：每一格當成一段
  lines.forEach((l, i) => { if (/\t/.test(l)) lines[i] = l.replace(/\t+/g, ' | '); if (/^\s*\|.*\|\s*$/.test(lines[i])) lines[i] = lines[i].trim().slice(1, -1); });
  // 「1 進擊的巨人」這種只有空格的編號：連續遞增才算，不會把「86 不存在的戰區」砍掉
  const nums = lines.map((l) => /^\s*(\d{1,4})\s+\S/.exec(l)?.[1]).filter(Boolean).map(Number), order = nums.length > 2 && nums.filter((n, i) => i && n === nums[i - 1] + 1).length >= (nums.length - 1) * 0.6;
  // 最後一行「想看：86」後面沒有東西了：86 是名字，不是部數
  const how = { order, ...habits(lines) }, tail = flat(lines.filter((l) => l.trim()).at(-1) || '').trim(); let ctx = { kind, state, ...how }, last = null, gap = true, base = 0;
  let stem = null;   // 上一部的名字。「黑鏡」底下一行一季的 S1、S2，前面要補回「黑鏡」
  const push = (it, c, extra = 0) => {
    if (it.title && stem && !it.quoted && VERSION.test(word(it.title))) { it.title = `${stem.title} ${it.title}`; if (stem.bare && rows.at(-1) === stem.row) rows.pop(); } else if (it.title) { const t = it.title.slice(0, SEQ.exec(flat(it.title))?.index ?? undefined); stem = LETTER.test(t) ? { title: t, bare: !it.got && !it.state && !it.quoted } : null; }
    const w = finish(it, c, extra); if (w) { rows.push(w); last = w; if (stem) stem.row ??= w; } return w;
  };
  for (const raw of lines) {
    if (!raw.trim()) { gap = true; continue; } const f = flat(raw), indent = /^\s*/.exec(raw)[0].length;
    if (!LETTER.test(raw) && !/[★⭐❤♥✅☑✔]|[\ud83c-\ud83e]/.test(raw)) { if (/^[\s\-=_*~·•.|:+]+$/.test(f)) { gap = true; last = null; } continue; }
    if (info(raw, last)) { last.raw += '\n' + raw.trim(); continue; }
    const level = how.tiers && tier(raw); if (level) { ctx = { ...ctx, rating: level }; last = stem = null; base = indent; continue; }
    if (!last && !rows.length && TOPIC.test(f.trim().replace(/\s*:$/, '')) && !heading(f)) { left.push(raw.trim()); continue; }
    if (how.seasons && SEASON.test(f)) { last = stem = null; continue; }   // 一季一季分開寫：「春」「夏」自己一行
    if (/[⬇👇↓▼🔽]\s*$/u.test(raw) && !heading(f) && !/\d|[★⭐]/.test(f)) { left.push(raw.trim()); ctx = { kind, state, ...how }; last = stem = null; continue; }   // 「電影院看的 ⬇️」
    const h = f.trim() === tail && /(?:^|[\s:])\d{1,4}$/.test(tail) ? null : heading(f) || listed(f); if (h && !(last && !gap && (h.mute || OWN.test(f)))) { ctx = { ...(h.state && !h.kind && ctx.top === 'kind' ? { kind: ctx.kind, tag: ctx.tag, year: ctx.year, top: 'kind' } : h.kind && !h.state && ctx.top === 'state' ? { state: ctx.state, year: ctx.year, top: 'state' } : h.year && !h.state && !h.kind ? { kind: ctx.kind, state: ctx.state, tag: ctx.tag } : { kind: h.kind ? '' : ctx.kind, state: h.state ? '' : ctx.state, year: h.kind || h.state ? 0 : ctx.year }), ...how, ...strip(h) }; if (h.month) ctx.day = monthOf(ctx.year, h.month); ctx.top ||= h.state ? 'state' : h.kind ? 'kind' : ''; if (!ctx.kind) ctx.kind = kind; if (!ctx.state) ctx.state = state; last = stem = null; base = indent; continue; }
    // 「想看：A、B、C」：冒號前面是狀態或分類，只管這一行
    let body = raw, own = ctx, led = false; const colon = /^([^:：｜|]{1,24})[:：｜|]\s*(\S.*)$/.exec(raw.replace(BULLET, '')); if (colon) { const h2 = heading(flat(colon[1])), lv = (how.tiers && tier(colon[1])) || graded(colon[1]); if (lv) { own = { ...ctx, rating: lv }; body = colon[2]; led = true; } else if (h2 && !TITLED.test(f)) { own = { ...ctx, ...strip(h2) }; if (h2.month) own.day = monthOf(own.year, h2.month); body = colon[2]; led = true; } else if (!h2 && ONEWORD.test(colon[1].trim())) { own = { ...ctx, state: stateOf(colon[1]) }; body = colon[2]; led = true; } else if (!h2 && /、/.test(colon[2])) { const st = stateHits(flat(colon[1])).find((x) => x.w > 1); if (st && split(colon[2], true)) { own = { ...ctx, state: st.k }; body = colon[2]; led = true; } } }
    // 「看完 沙丘 芭比 奧本海默」：狀態後面用空格隔開三部以上
    if (!led) { const lead = /^\s*([^\s\d]{2,5})\s+(\S.*)$/.exec(raw), h4 = lead && heading(flat(lead[1])), p = h4?.state ? lead[2].split(/\s+/) : []; if (p.length > 2 && p.every((x) => HAN.test(x) && [...x].length >= 2 && titleish(x) && !VERSION.test(word(x)) && !stateHits(flat(x)).length && !/\d/.test(x))) { for (const x of p) push(read(x, { ...ctx, ...strip(h4) }), { ...ctx, ...strip(h4) }, -0.1); gap = false; continue; } }
    if (!led) { const box = /^\s*[【[]([^\]】]{1,12})[\]】]\s*(\S.*)$/.exec(raw), h3 = box && heading(flat(box[1])); if (h3 && /[、,，/]/.test(box[2])) { own = { ...ctx, ...strip(h3) }; body = box[2]; led = true; } else if (box && /[、,，]/.test(box[2]) && GENRES.test(word(box[1]))) { own = { ...ctx, tag: box[1].trim() }; body = box[2]; led = true; } }
    const say = rx('^\\s*(?:[-*+•└├>]\\s*)*(?:心得|短評|評語|感想|備註|評論|簡評|note|notes|review|comment|メモ|感想)\\s*[:=]\\s*(\\S.*)$', '').exec(f) || /^\s*(?:📝|💬|🗒|✍|💭|🗨)\s*(\S.*)$/u.exec(f); if (say && last) { last.say = join(last.say, raw.slice(raw.length - say[1].length)); last.raw += '\n' + raw.trim(); continue; }
    const many = split(body, led, led || lines.length === 1);
    if (many) { const pre = many.length && /《/.test(many[0]) ? heading(flat(many[0].split('《')[0])) || (stateHits(flat(many[0].split('《')[0]))[0] ? { state: stateHits(flat(many[0].split('《')[0]))[0].k } : null) : null; if (pre) own = { ...own, ...strip(pre) }; for (const p of many) push(read(p, own), own, led || many.firm || /《/.test(p) ? 0 : -0.12); gap = false; continue; }
    if (ASK.test(f.trim()) && !/《/.test(raw)) { left.push(raw.trim()); last = null; continue; }   // 「你最近在看什麼」
    const it = read(body, own);
    if (!it.title) {   // 這一行只有評分、進度、狀態：是上一部的；空一行之後單獨一個日期，是下面那幾部的
      if ((gap || !last || how.dayheads) && it.finished && !it.rating && !it.state) { ctx = { ...ctx, day: it.finished }; last = null; continue; }
      if (it.rating && !it.finished && !it.state && (!rows.length || how.stars)) { how.stars = true; ctx = { ...ctx, rating: it.rating, stars: true }; last = null; continue; }   // 整份照星星分組：「★★★★★」底下好幾部
      if (last && !gap && it.got) { merge(last, it); last.raw += '\n' + raw.trim(); } else if (!it.got && last && !gap && it.notes.length) last.say = join(last.say, it.notes.join(' ')); else if (LETTER.test(raw)) left.push(raw.trim()); continue;
    }
    const bare = !it.got && !it.quoted && !it.named && !it.state, long = [...it.title].length;
    if (last && !gap && bare && !led && (indent > base + 1 || (remark(raw) && (PROSE.test(raw) || !it.mark) && long > 3 && !(DOT.test(raw.trim()) && !REMARK.test(f) && last.sure < 0.7)))) { last.say = join(last.say, raw.trim().replace(BULLET, '')); last.raw += '\n' + raw.trim(); continue; }
    if (bare && !led && ((PROSE.test(raw.trim()) && long > 12) || long > 60 || rx('^(?:以下|這是|歡迎|大家|感謝|持續更新|更新日期|更新於|備註|說明|ps|p\\.s)', '').test(f.trim()))) { left.push(raw.trim()); last = null; continue; }
    if (indent <= base || !last) base = indent; push(it, own); gap = false;
  }
  const out = settleBlock(dedupe(rows)); out.left = left; return out;
}
/** 「3 月看完」：沒寫年份就是最近的那個三月 */
const monthOf = (y, m) => { const now = new Date(); return iso(y || now.getFullYear() - (m > now.getMonth() + 1 ? 1 : 0), m); };
/** 先把整份看一遍，猜這個人的習慣：行首的「1/15」是不是日期、行尾的「8」是不是分數、有沒有用 S A B 分級 */
function habits(lines) {
  const f = lines.map((l) => flat(l).replace(EMOJI, ' ').trimEnd()).filter((l) => l.trim()), lead = f.map((l) => LEAD.exec(l.replace(/^\s*[-*+•·‧・◦]\s*/, ''))).filter(Boolean).map((m) => [+m[1], +m[2]]), real = lead.filter(([a, b]) => a > 0 && a < 13 && b > 0 && b < 32);
  const sorted = real.every(([a, b], i) => !i || a * 100 + b >= real[i - 1][0] * 100 + real[i - 1][1]), dated = f.some((l) => /(?:19|20)\d{2}/.test(l) && heading(l)), days = real.length > 1 && real.length === lead.length && new Set(real.map((x) => x[1])).size > 1 && (real.some(([a, b]) => a > b) || (sorted && (dated || real.some(([, b]) => ![10, 11, 12, 13, 24, 25, 26].includes(b)))));
  const ends = f.map((l) => /^(.*[^\d\s./:#-])\s+(\d{1,3})$/.exec(l)).filter(Boolean), few = ends.every((m) => +m[2] > 0 && +m[2] <= 10), names = new Set(ends.map((m) => m[1])).size, said = f.filter((l) => /\d\s*分|[★⭐]|\/\s*10(?!\d)/.test(l)).length, run = ends.length > 1 && +ends[0][2] < 3 && ends.every((m, i) => !i || +m[2] === +ends[i - 1][2] + 1);
  const grade = f.filter((l) => /\S\s+(?:s{1,3}|[a-f][+-]?)$/.test(l)).length > 1, tiers = f.filter((l) => tier(l) || tier(/^\s*([^:]{1,8}):\s*\S/.exec(l)?.[1] || '-')).length > 1;
  const heads = f.map((l) => /^\s*([^:]{1,10}):\s*\S/.exec(l)?.[1].trim()).filter((x) => x && !heading(x) && !LABEL.test(x + ':') && !graded(x)), voices = new Set(heads.filter((x, i) => heads.indexOf(x) !== i)), first = f[0] ? dateHits(f[0])[0] : null;
  return { days, months: f.filter((l) => LEADMONTH.test(l) && !heading(l)).length > 1, nested: f.length > 1 && f.every((l) => /\S\s*\(\s*\d{1,4}\s*\)\s*$/.test(l)), seasons: new Set(f.map((l) => SEASON.test(l) && l.trim()).filter(Boolean)).size > 1, voices: voices.size ? voices : null, dayheads: !!first && !LETTER.test(f[0].slice(0, first.i) + f[0].slice(first.i + first.n)), starry: f.some((l) => /[★⭐]\s*[★⭐☆½]|[★⭐]\s*[x*]?\s*\d|\d\s*[★⭐]/.test(l)), tail: few && !run && names > ends.length / 2 && (ends.length > 2 || (ends.length > 0 && said > 0)), grade, tiers };
}
const strip = (o) => Object.fromEntries(Object.entries(o).filter(([k, v]) => v && k !== 'mute' && k !== 'month')), join = (a, b) => [a, b.trim()].filter(Boolean).join(' ').slice(0, 300);
function merge(w, it) {
  const x = finish({ ...it, title: w.title, alt: [], raw: '' }, {}, 0); for (const k of ['kind', 'year', 'creator', 'state', 'rating', 'started', 'finished', 'again', 'link', 'progress', 'total', 'unit', 'unit_name']) if (x[k] && !w[k]) w[k] = x[k];
  w.tags = [...new Set([...(w.tags || []), ...(x.tags || [])])]; if (x.say) w.say = join(w.say, x.say); w.sure = Math.min(1, w.sure + 0.15); if (w.state === 'done' && w.total && !w.progress) w.progress = w.total;
}
const TONGUE = /^\s*(?:[繁简簡]中|日[語语文]?|英[語语文]?|[韓韩][語语文]?|中文|法[語语文]|德[語语文]|原名|原題|原题|原文|又名|[別别]名|又[稱称]|也叫|[台臺港][譯译]|[譯译]名|a\.?k\.?a\.?)\s*[:：]\s*/i;
/** 認到的零件組成一列；上下文（標題列）補沒寫的 */
function finish(it, ctx, extra) {
  const w = { title: [...it.title.replace(TONGUE, '').replace(/\s+/g, ' ').trim()].slice(0, 120).join('') }; if (!w.title || !LETTER.test(w.title)) return null;
  const alt = [...new Set(it.alt.map((x) => tidy(x.replace(TONGUE, ''))))].filter((a) => a && a !== w.title); if (alt.length) w.alt = alt.join(' / ').slice(0, 240);
  w.kind = it.kind || ctx.kind || ''; let u = it.unit; if (u === 'hua') u = w.kind === 'manga' || w.kind === 'novel' ? 'ch' : 'ep';
  if (!w.kind) { if (u === 'hour') w.kind = 'game'; else if (u === 'page') w.kind = 'novel'; else { const f = flat(it.raw); w.kind = HINT.find(([, ok]) => ok(f))?.[0] || ''; } }
  if (u === 'pct') { w.unit = 'custom'; w.unit_name = '%'; } else if (u) w.unit = u === 'ch' && w.kind === 'novel' ? 'sec' : u;
  let st = it.state; const p = it.progress, t = it.total;
  if (!st && ctx.state) st = ctx.state; if (it.pct === 100) st ||= 'done';
  if (!st) st = p > 0 && t && p >= t ? 'done' : p > 0 ? 'doing' : it.finished || it.rating || it.again ? 'done' : it.started ? 'doing' : ''; else if (st === 'want' && (p > 0 || it.rating) && !it.stateSaid) st = it.state || (p > 0 && !(t && p >= t) ? 'doing' : 'done');
  if (!it.state && ctx.state === 'doing' && t && p >= t) st = 'done';
  if (!it.rating && ctx.rating && st !== 'want') { it.rating = ctx.rating; st ||= 'done'; }
  w.state = st; if (it.year) w.year = it.year; if (it.creator) w.creator = tidy(it.creator).slice(0, 80);
  if (p > 0) w.progress = p; if (t > 0) w.total = t; if (st === 'done' && t && !(p > 0)) w.progress = t; if (it.rating) w.rating = it.rating;
  if (it.started) w.started = it.started; if (it.finished && st !== 'want') w.finished = it.finished; else if (st === 'done' && ctx.day) w.finished = ctx.day; else if (st === 'doing' && ctx.day) w.started ||= ctx.day; else if (st === 'done' && ctx.year && ctx.year <= YEAR()) w.finished = String(ctx.year);
  if (!st && (ctx.year || ctx.day) && !it.got) { w.state = 'done'; w.finished = ctx.day || String(ctx.year); w.guess = true; }
  if (it.again) w.again = it.again; else if (ctx.again && w.state === 'done') w.again = ctx.again; const tags = [...new Set([...(it.tags || []), ctx.tag].filter(Boolean).map((x) => String(x).trim().slice(0, 16)))]; if (tags.length) w.tags = tags.slice(0, 12); if (it.link) w.link = it.link.slice(0, 300);
  const say = it.notes.map((x) => x.trim()).filter((x) => x && x !== '★' && !JOIN(flat(x))).join('，'); if (say) w.say = say.slice(0, 300); w.raw = it.raw;
  const n = [...w.title].length, long = [...w.title].reduce((k, c) => k + (CJK.test(c) ? 1 : 0.45), 0) > 26; w.why = [...new Set(it.why)]; if (long || (/[，。；;]/.test(w.title) && !it.quoted) || (n < 2 && !it.quoted && !it.named)) w.why.push('name'); if (TALK.test(flat(w.title)) && !it.quoted && !it.named && !it.got && !it.mark && !it.state && !ctx.state && !ctx.kind) w.why.push('talk');
  w.sure = Math.max(0, Math.min(1, 0.6 + extra + (it.quoted || it.named ? 0.3 : 0) + (it.got ? 0.2 : 0) + (ctx.kind || ctx.state || ctx.rating || ctx.day ? 0.1 : 0) + (it.mark ? 0.05 : 0) - (w.why.includes('name') || w.why.includes('talk') ? 0.35 : 0) - (w.why.includes('num') ? 0.32 : 0))); return w;
}
/** 像在說話、不像名字的一行：留在表上，但標成不確定，也不會先勾 */
const TALK = /^(?:今天|明天|昨天|後天|前天|剛剛|剛才|等等|等下|等一下|待會|晚點|順便|對了|別忘|記得)|(?:欸|誒|齁|啦|囉|耶|喔|哦|餒|咧|哈哈+|呵呵+|w{3,}|xd+|qq+)[!?~。…]*$/i;
/** 同一份裡提到兩次的同一部：併成一列，後面寫的補前面沒寫的 */
function dedupe(rows) {
  const at = new Map(), out = []; for (const w of rows) { const k = keysOf(w)[0], old = at.get(k); if (old && (!w.kind || !old.kind || w.kind === old.kind)) { for (const f of Object.keys(w)) if (w[f] && (!old[f] || (f === 'state' && old.guess))) old[f] = w[f]; if ((w.progress || 0) > (old.progress || 0)) old.progress = w.progress; if (w.raw !== old.raw) old.raw += '\n' + w.raw; continue; } at.set(k, w); out.push(w); } return out;
}
/** 一整塊都是短短的名字：那就是清單，不用每一行都打問號 */
function settleBlock(rows) { const bare = rows.filter((w) => w.sure === 0.6 || (w.sure > 0.6 && w.sure < 0.7)); if (bare.length > 2) for (const w of bare) w.sure += 0.15; for (const w of rows) { w.sure = Math.round(w.sure * 100) / 100; delete w.guess; } return rows; }
/** 沒寫分類、狀態的補成同一種（加進坑單之前一定要有）；單位跟著分類 */
export const settle = (w, { kind = 'other', state = 'want' } = {}) => { const k = w.kind || kind, unit = w.unit || unitOf(k); return { ...w, kind: k, state: w.state || state, unit: k === 'manga' && unit === 'ep' ? 'ch' : unit }; };
