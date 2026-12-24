// 認字用的詞：狀態、分類、日期、分數、數字。貼上的文字和匯入的檔案共用。
// 比對前先把整行「攤平」：全形變半形、小寫、繁體簡體日文漢字換成同一種寫法，而且每個字的位置不變，切出來的名字永遠是本人打的原文。
import { plain } from './key.mjs';
import { today } from './base.mjs';

const WIDE = { '\u3000': ' ', '\u00a0': ' ', '\u2002': ' ', '\u2003': ' ', '\t': ' ', '〜': '~', '∼': '~', '–': '-', '—': '-', '―': '-', '−': '-', '‐': '-', '‑': '-', '【': '[', '】': ']', '〔': '[', '〕': ']', '〖': '[', '〗': ']', '、': '、', '。': '。', '×': 'x', '⁄': '/' };
const seen = new Map();   // 同一行會被問好幾次（是標題列嗎、有幾部、是哪個狀態）：記住最近的
export const flat = (s) => { const had = seen.get(s); if (had !== undefined) return had; const r = level(s); if (seen.size > 600) seen.clear(); seen.set(s, r); return r; };
const level = (s) => { let out = ''; for (let i = 0; i < s.length; i++) { const c = s[i], n = c.charCodeAt(0), x = WIDE[c] ?? (n >= 0xff01 && n <= 0xff5e ? String.fromCharCode(n - 0xfee0) : c), l = x.toLowerCase(); out += l.length === 1 ? l : x; } return plain(out); };
/** 看不見的字（零寬、變化選擇符）會讓比對落空，一開始就拿掉 */
export const clean = (s) => String(s ?? '').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\uFE0E\uFE0F\u00AD]/g, '');
/** 規則用繁體（或日文）寫，一起攤平之後再比 */
const made = new Map();
export const rx = (src, flags = 'g') => { const k = flags + '/' + src; let r = made.get(k); if (!r) made.set(k, r = new RegExp(plain(src), flags)); r.lastIndex = 0; return r; };

/* ---------- 數字 ---------- */
export const N = '\\d{1,5}(?:\\.\\d{1,2})?', CN = '[一二三四五六七八九十百兩零〇]{1,5}', NN = `(?:${N}|${CN})`;
const DIGIT = Object.fromEntries([...plain('零一二三四五六七八九')].map((c, i) => [c, i])); DIGIT['〇'] = 0; DIGIT[plain('兩')] = 2;
/** 「12」「十二」「一百零三」→ 數字；認不得是 NaN */
export function toNum(s) {
  s = String(s ?? '').trim(); if (/^\d/.test(s)) return +s; if (!s) return NaN;
  let all = 0, cur = 0;
  for (const c of plain(s)) { if (c === '十') { all += (cur || 1) * 10; cur = 0; } else if (c === '百') { all += (cur || 1) * 100; cur = 0; } else if (c in DIGIT) cur = DIGIT[c]; else return NaN; }
  return all + cur;
}

/* ---------- 前後要有空隙的詞才算 ---------- */
export const X = '\uE000';   // 已經認走的字先換成它：後面的規則不會跨過去
const GAP = `[\\s${X}\\uE001!-/:-@\\[-\`{-~、。・·…「」『』《》“”‘’\\u2010-\\u2bff\\ud83c-\\udfff]`;
const edge = (src) => `(^|${GAP})(${src})(?=$|${GAP})`;

/* ---------- 狀態 ---------- */
// strong：貼著名字也算（「看完沙丘」「沙丘看完了」）；weak：前後都要有空隙，不然「放置少女」會被當成擱置
const V = '看|讀|玩|聽|追|閱', STRONG = [
  ['doing', `(?:還|尚)?(?:沒有?|未)(?:${V}|補)完|快(?:${V})完(?:了)?|(?:${V})(?:到|了)?一半`],
  ['want', `(?:還沒有?|尚未|沒有?|未)(?:${V})過?(?!完)|想(?:要)?(?:${V}|補|入坑)(?:完)?|要(?:看|讀|玩|追)的?|(?:待|等|預計|預定|準備|打算|之後|以後|改天|有空再?)(?:要|來)?(?:${V}|補)|(?:朋友|別人|大家)?推薦我?(?:${V})?的(?=$|\\s*[:=])|見たい|観たい|読みたい|聴きたい|遊びたい|やりたい|気になる`],
  ['doing', `(?:${V})到最新(?:集|話|進度)?(?:了)?|追平(?:了)?|跟上進度|まで(?:視聴|見た|観た|読んだ|読了)(?:済み?|した)?|보는 ?중|읽는 ?중|플레이 ?중`], ['want', `볼 ?예정|보고 ?싶(?:다|은|음)?`], ['drop', `중도 ?하차|하차`],
  ['done', `(?:${V}|補)完(?:最後一[集話章回]|最終[話回]|大結局|結局)(?:了)?|(?:全部?|都|已經?|一口氣)?(?:${V}|補|刷|啃|肝)完(?:結|了)?|(?:全部?都?|都)(?:已經?)?(?:${V}|補|刷)了|(?:${V}|追|補)過(?:了)?|已(?:${V}|補)(?:了)?|(?:${V})到(?:完結|結局|最後)(?:了)?|完結[撒灑]花|[撒灑]花|(?:다 ?)?봤(?:음|다|어)|완독|정주행 ?완료?|通關(?:了)?|破關(?:了)?|全破|全成就|白金|視聴済み?|(?:見|観|読み?)終わった|見た(?![目い])|観た(?!い)|読了|既読|クリア済み?|クリアした|視聴完了|見終えた|完走|完食`],
  ['doing', `(?:正在|目前在|現在在|最近在|還在|在)(?:${V}|補|啃)|(?:${V}|補)(?:番|劇|書)?中|視聴中|読書中|鑑賞中|プレイ中|(?:観|見|読ん)てる|見てます`],
  ['hold', `(?:${V})到一半(?:停|放)了?|先?暫停(?:看|追)?|暫時不(?:${V})|先放著|卡關(?:中)?`],
  ['drop', `棄(?:坑|番|劇|追|看|讀|了|玩)(?:了)?|不(?:${V})了|(?:${V})不下去(?:了)?|放棄(?:了)?|切った|断念|脱落`],
], WEAK = [
  ['want', '想看|待看清單|待辦|未開始|未着手|積読|積ん読|積みゲー|plan(?:ned|ning)?(?: to (?:watch|read|play|listen))?|(?:want|going) to (?:watch|read|play|listen)|to[- ](?:watch|read|play|listen)|ptw|ptr|tbr|wish ?list|watch ?list|backlog|not started|unwatched|unread|收藏'],
  ['doing', '進行中|追中|連載追|追連載|追更中?|追新番?|current(?:ly)?(?: (?:watching|reading|playing|listening))?|watching|reading|playing|listening|in progress|ongoing|rewatching|rereading|repeating'],
  ['done', '完成(?:了)?|已完成|完結|已完結|完|完了|全|結束|완|완결|완료|complete(?:d)?|finish(?:ed)?|watched|100%'],
  ['hold', '擱置|暫停|停看|放置|待補|之後補|保留|中斷|中断|一時停止|on[- ]?hold|paused?|hiatus|stalled'],
  ['drop', '棄|已棄|dropped|drop|abandoned|dnf|quit|gave up'],
], LONE = [['done', 'read|done|seen|played|beat(?:en)?|cleared|✓|v|ok'], ['want', 'planning|later|next|wish'], ['drop', 'x'], ['doing', '看|now']];   // 單獨一格才算：書名裡太常見
const FACE = [['done', '✅☑✔✓💯🏁🎉🆗👌🈴'], ['doing', '👀🏃🔛⏯🟢🔵📖'], ['want', '📌🔖⏳⌛🕒🕐💭❓🆕🛒☐◻▢🤍'], ['hold', '⏸💤🧊🟡🟠'], ['drop', '❌✖✗✘🗑💀🚫⛔🔴🥀👎']];
const faces = new Map(FACE.flatMap(([k, s]) => [...s].map((c) => [c, k])));
const strong = STRONG.map(([k, s]) => [k, rx(s)]), weak = WEAK.map(([k, s]) => [k, rx(edge(s))]), lone = LONE.map(([k, s]) => [k, rx(`^(?:${s})$`, '')]);
/** 這一行裡所有提到狀態的地方：[{ i, n, k, w }]，照出現的先後 */
export function stateHits(s) {
  const out = []; let m;
  for (const [k, re] of strong) { re.lastIndex = 0; while ((m = re.exec(s))) out.push({ i: m.index, n: m[0].length, k, w: 2 }); }
  for (const [k, re] of weak) { re.lastIndex = 0; while ((m = re.exec(s))) { out.push({ i: m.index + m[1].length, n: m[2].length, k, w: 1 }); re.lastIndex = m.index + m[1].length + m[2].length; } }
  for (let i = 0; i < s.length;) { const c = String.fromCodePoint(s.codePointAt(i)); if (faces.has(c)) out.push({ i, n: c.length, k: faces.get(c), w: 3 }); i += c.length; }
  // 同一個地方好幾種說法：長的贏（「還沒看完」不是「看完」）
  out.sort((a, b) => a.i - b.i || b.n - a.n); const keep = [];
  for (const h of out) { const p = keep.at(-1); if (p && h.i < p.i + p.n) { if (h.n > p.n && h.i === p.i) keep[keep.length - 1] = h; continue; } keep.push(h); }
  return keep;
}
/** 一格文字說的是哪個狀態：匯入檔案的「狀態」欄、標題列 */
export function stateOf(text) {
  const s = flat(clean(text)).trim(); if (!s) return '';
  const code = { 1: 'want', 2: 'done', 3: 'doing', 4: 'hold', 5: 'drop' }[s]; if (code) return code;   // Bangumi 的編號
  if (/^(?:plan|ptw|wish|to[-_ ]|want)/.test(s)) return 'want'; if (/^(?:repeat|current|watching|reading|playing|in[-_ ]progress)/.test(s)) return 'doing'; if (/^(?:on[-_ ]?hold|pause)/.test(s)) return 'hold'; if (/^drop|^did[-_ ]?not/.test(s)) return 'drop';
  if (/^(?:complete|finish|watched|read$|seen|done|played|owned)/.test(s)) return 'done';
  for (const [k, re] of lone) if (re.test(s)) return k;
  return stateHits(s)[0]?.k || '';
}

/* ---------- 分類 ---------- */
// [分類, 前後有空隙就算的詞, 順手加的標籤]
const KIND = [
  ['drama', '廣播劇|有聲劇|有聲書|音聲|ドラマcd|drama ?cd|audio ?dramas?|audio ?books?|podcasts?|播客'],
  ['film', '動畫電影|電影|影片|映畫|movies?|films?|cinema|short film|劇場版'],
  ['anime', 'tv動畫|動畫片?|動漫|新番|番劇|番組|番|國漫|卡通|アニメ|anime|ova|ona'],
  ['manga', '漫畫版?|韓漫|條漫|日漫|マンガ|コミックス?|manga|manhwa|manhua|webtoons?|comics?|graphic novels?|bl漫'],
  ['novel', '輕小說|小說版?|網文|網路小說|ラノベ|light ?novels?|web ?novels?|novels?|ebooks?|books?|書籍?|散文|詩集|文庫本?'],
  ['series', '日劇|韓劇|美劇|英劇|陸劇|台劇|臺劇|泰劇|港劇|中劇|歐美劇|電視劇|連續劇|網劇|影集|劇集|劇|ドラマ|tv ?(?:shows?|series)|tv|shows?|series|[kjct]-?dramas?|dramas?|mini ?series'],
  ['game', '遊戲|手遊|單機|端遊|桌遊|ゲーム|galgame|乙女遊戲|video ?games?|games?|steam|switch|ps[2345]|xbox|3ds|psp|gba|任天堂'],
  ['music', '音樂|專輯|單曲|歌單|歌|演唱會|アルバム|音楽|music|albums?|songs?'],
  ['other', '舞台劇|音樂劇|展覽|綜藝|實境秀|紀錄片|脫口秀|話劇|直播|偶像|團體|musicals?|variety|其他|other'],
], KINDFACE = [['film', '🎬🎥📽🎞🍿'], ['series', '📺'], ['game', '🎮🕹👾🎲'], ['novel', '📚📕📗📘📙'], ['drama', '🎧🎙📻'], ['music', '🎵🎶💿🎤🎼']];
const TAGGED = rx('^(?:日劇|韓劇|美劇|英劇|陸劇|台劇|臺劇|泰劇|港劇|輕小說|韓漫|條漫|網文|手遊|桌遊|乙女遊戲|galgame|steam|switch|ps[2345]|xbox|國漫|紀錄片|綜藝|舞台劇|音樂劇|ova)$', '');
const kindEdge = KIND.map(([k, s]) => [k, rx(edge(s))]), kindHead = KIND.map(([k, s]) => [k, rx(`(?:^|${GAP})(${s})(?=[《「『])`)]), kindFaces = new Map(KINDFACE.flatMap(([k, s]) => [...s].map((c) => [c, k])));
export function kindHits(s) {
  const out = []; let m;
  for (const [k, re] of kindHead) { re.lastIndex = 0; while ((m = re.exec(s))) out.push({ i: m.index + m[0].length - m[1].length, n: m[1].length, k, w: 2 }); }
  for (const [k, re] of kindEdge) { re.lastIndex = 0; while ((m = re.exec(s))) { out.push({ i: m.index + m[1].length, n: m[2].length, k, w: 1 }); re.lastIndex = m.index + m[1].length + m[2].length; } }
  for (let i = 0; i < s.length;) { const c = String.fromCodePoint(s.codePointAt(i)); if (kindFaces.has(c)) out.push({ i, n: c.length, k: kindFaces.get(c), w: 0 }); i += c.length; }
  out.sort((a, b) => a.i - b.i || b.n - a.n); const keep = []; for (const h of out) { const p = keep.at(-1); if (!p || h.i >= p.i + p.n) keep.push(h); } return keep;
}
export const kindTag = (flatWord) => TAGGED.test(flatWord);
/** 匯入檔案的「類型」欄 */
export function kindOf(text) {
  const s = flat(clean(text)).trim().replace(/_/g, ' '); if (!s) return '';
  if (/^(?:tv|tv short|ova|ona|special|movie|anime.*|tv special|pv|cm)$/.test(s) && /tv|ova|ona|special|anime/.test(s)) return /^tv$/.test(s) ? 'series' : 'anime';
  if (/manhwa|manhua|manga|one[- ]?shot|doujin/.test(s)) return 'manga'; if (/novel|book|書|书/.test(s)) return 'novel'; if (/movie|film/.test(s)) return 'film'; if (/show|series|season|episode|drama$/.test(s) && !/audio/.test(s)) return 'series'; if (/game/.test(s)) return 'game'; if (/music|album|song/.test(s)) return 'music';
  return kindHits(s)[0]?.k || '';
}
export const GENRES = rx('^(?:奇幻|科幻|戀愛|愛情|純愛|懸疑|推理|恐怖|喜劇|搞笑|熱血|日常|校園|青春|百合|耽美|bl|gl|gb|bg|冒險|動作|歷史|古裝|宮鬥|犯罪|驚悚|治癒|療癒|後宮|異世界|轉生|穿越|重生|機戰|機甲|運動|美食|武俠|仙俠|玄幻|修真|言情|文藝|戰爭|記錄|紀錄片|家庭|職場|醫療|法庭|偵探|黑色幽默|公路|音樂|歌舞|傳記|情色|r18|虐|甜|致鬱|無限流|末世|娛樂圈|電競|偶像|少女|少年|青年|乙女|rpg|arpg|fps|slg|mmo|roguelike|解謎|模擬|養成|視覺小說|開放世界|獨立遊戲)$', '');
export const word = (s) => flat(clean(s)).trim();

/* ---------- 日期 ---------- */
const MON = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec', two = (n) => String(n).padStart(2, '0'), NOW = () => new Date().getFullYear();
export function iso(y, m, d) { y = +y; if (y < 100) y += y > 70 ? 1900 : 2000; if (y < 1900 || y > NOW() + 3) return ''; if (!m) return String(y); if (+m < 1 || +m > 12) return ''; if (!d) return `${y}-${two(m)}`; const t = new Date(y, m - 1, +d); return t.getMonth() === m - 1 && +d > 0 ? `${y}-${two(m)}-${two(d)}` : ''; }
const DATES = [
  [rx('(\\d{4})\\s*[-/.年]\\s*(\\d{1,2})\\s*[-/.月]\\s*(\\d{1,2})(?:\\s*[日號]|(?!\\d))'), (m) => iso(m[1], m[2], m[3])],
  [rx('(\\d{4})\\s*年\\s*(\\d{1,2})\\s*月'), (m) => iso(m[1], m[2])],
  [rx('(\\d{4})[-/.](\\d{1,2})(?![\\d%])(?![-/.]\\d)'), (m) => (m[2].length === 2 || +m[2] <= 12 ? iso(m[1], m[2]) : '')],
  [rx(`(${MON})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})`), (m) => iso(m[3], MON.split('|').indexOf(m[1]) + 1, m[2])],
  [rx(`(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MON})[a-z]*\\.?,?\\s+(\\d{4})`), (m) => iso(m[3], MON.split('|').indexOf(m[2]) + 1, m[1])],
  [rx(`(${MON})[a-z]*\\.?,?\\s+(\\d{4})(?!\\d)`), (m) => iso(m[2], MON.split('|').indexOf(m[1]) + 1)],
  [rx('(?:^|[^\\d./-])((\\d{2})[/.](\\d{1,2})[/.](\\d{1,2}))(?![\\d./])'), (m) => (+m[2] >= 10 && +m[2] <= (NOW() % 100) + 1 ? iso(m[2], m[3], m[4]) : ''), 1],
];
/** 行裡所有寫得出年份的日期：[{ i, n, day }] */
export function dateHits(s) {
  const out = []; let m;
  for (const [re, fn, g = 0] of DATES) { re.lastIndex = 0; while ((m = re.exec(s))) { const day = fn(m), i = m.index + (g ? m[0].length - m[g].length : 0), n = (g ? m[g] : m[0]).length; if (day && !out.some((x) => i < x.i + x.n && x.i < i + n)) out.push({ i, n, day }); } }
  return out.sort((a, b) => a.i - b.i);
}
/** 匯入檔案的日期欄：2024-03-12T…、3/12/24、12 Mar 2024、20240312；us＝月在前 */
export function dayOf(text, us) {
  const s = flat(clean(text)).trim(); if (!s || /^0{4}/.test(s)) return ''; let m;
  if (/^\d{13}$/.test(s)) return today(new Date(+s)); if (/^\d{10}$/.test(s)) return today(new Date(+s * 1000));
  if ((m = /^(\d{4})(\d{2})(\d{2})$/.exec(s))) return iso(m[1], m[2], m[3]);
  if ((m = /^(\d{4})-(\d{2})-00/.exec(s))) return +m[2] ? iso(m[1], m[2]) : m[1];
  if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?!\d)/.exec(s))) { const [a, b] = [+m[1], +m[2]], mf = us === undefined ? a <= 12 : us; return mf && a <= 12 ? iso(m[3], a, b) : iso(m[3], b, a); }
  return dateHits(s)[0]?.day || (/^\d{4}$/.test(s) ? iso(s) : '');
}

/* ---------- 分數 ---------- */
/** 一格分數 → 半星（0–10）；scale 是這一欄的滿分。「★★★★☆」「8/10」「85」「9.5」 */
export function rateOf(text, scale = 10) {
  const s = flat(clean(text)).trim(); if (!s) return null;
  const st = (s.match(/[★⭐]/g) || []).length + (/½/.test(s) ? 0.5 : 0); if (st) return Math.round(Math.min(5, st) * 2);
  const m = /^(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+))?/.exec(s); if (!m || !+m[1]) return null;
  const full = +m[2] || scale; return Math.max(1, Math.min(10, Math.ceil((+m[1] / full) * 10 - 0.5)));
}
