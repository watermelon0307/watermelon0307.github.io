// 斷詞、斷句、字數統計、語言判斷。
// 有 Intl.Segmenter 就把它當參考意見，再用自己的詞庫修正（它常把「全聯」「待辦」「番茄鐘」切碎）；
// 沒有（例如 Firefox 124 以前）就只靠詞庫加「不認得的字併成一個詞」，兩條路走同一套計分。
import { fold, isTradOnly, isHansOnly } from './hans.mjs';
import { classOfFolded, isSurname, maxWordLength } from './lexicon.mjs';
import { parseLines } from './lines.mjs';

const HAN = '\\p{Script=Han}〆', KANA = '\\p{Script=Hiragana}\\p{Script=Katakana}ー';
// 屬性名稱寫全名：縮寫（ExtPict、EMod）舊一點的 Safari 不認得，整個檔案會載入失敗。
const PICT = '\\p{Extended_Pictographic}(?:\\uFE0F|\\p{Emoji_Modifier})?';
const EMOJI = `(?:\\p{Regional_Indicator}{2}|[0-9#*]\\uFE0F?\\u20E3|${PICT}(?:\\u200D${PICT})*)`;
const URL_TAIL = '[^\\s<>"\'`，。、！？；：（）「」『』【】《》〈〉|\\p{Script=Han}]';
const DOMAIN = '[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.(?:com|org|net|tw|io|app|dev|edu|gov|jp|cn|hk|co|me|ai)(?![a-z0-9.])';

// 依序比對；都在折疊後的文字上跑，所以只要寫小寫半形。
const SOURCES = [
  ['email', '[a-z0-9._%+-]+@[a-z0-9-]+(?:\\.[a-z0-9-]+)+'],
  ['url', `(?:https?:\\/\\/|www\\.)${URL_TAIL}+|${DOMAIN}(?:\\/${URL_TAIL}*)?`],
  ['emoji', EMOJI],
  ['latin', '(?:[234]d|[248]k|[345]g)(?![a-z0-9])'],
  ['num', '\\d+(?:[.,:\\/x×~-]\\d+)*%?'],
  ['latin', "[a-zß-ɏ][a-z0-9ß-ɏ]*(?:['’_&+-][a-z0-9ß-ɏ]+|\\.(?=[a-z0-9]{1,3}(?![a-z0-9]))[a-z0-9]+)*(?:\\+\\+|#)?"],
  ['cjk', `[${HAN}${KANA}]+(?:[·・.][${HAN}${KANA}]+)*`], // 全形「．」折疊後是半形句點
  ['latin', '(?:(?![\\p{Script=Han}])[\\p{L}\\p{M}])+'],
  ['space', '\\s+'],
  ['punct', '[^]']
];
const TOKEN = new RegExp(SOURCES.map(([, src]) => `(${src})`).join('|'), 'gu');
const KANA_RE = new RegExp(`[${KANA}]`, 'u');

let segmenter = null;
// 測試用：關掉內建斷詞，確認備援也夠好。
export function useBuiltinSegmenter(on = true) {
  segmenter = null;
  if (on && typeof Intl !== 'undefined' && Intl.Segmenter) {
    try { segmenter = new Intl.Segmenter('zh', { granularity: 'word' }); } catch { segmenter = null; }
  }
  return !!segmenter;
}
useBuiltinSegmenter(true);

// ---------- 漢字斷詞 ----------
// 計分：總分最低的切法勝出。數字越小越傾向保留成一個詞；guess 是內建斷詞說是詞、但詞庫沒有的。
const COST = { stopChar: 0.75, word: 1, single: 1.15, unknown: 1.6, unknownMore: 0.8, guess: 1.85, name: 1.7, shortName: 2.2, number: 1 };
const NUMERAL = '〇零一二三四五六七八九十百千万亿两半几';
const LONG_MEASURE = '年代|世纪|分钟|小时|公里|公尺|公分|公斤|公克|毫升|公升|毫克|个月|星期|礼拜|周年|点半|点钟|人份|块钱|万元|平方';
const MEASURE = '夜刻笔个只条张本件次种位名天日周月年岁号点分秒时元块度层楼段章节页句字倍成届期场回遍趟顿份组队对双群排座间家栋辆台艘架颗粒片包盒瓶罐杯碗盘锅匙瓣根枝束朵棵头匹口把支篇首幅部集季里米克斤吨升寸尺两';
const NUMBER_SRC = `第?[${NUMERAL}]+(?:分之[${NUMERAL}]+)?(?:${LONG_MEASURE}|[${MEASURE}]半?)?`;
const NUMBER_WORD = new RegExp(NUMBER_SRC, 'y'), NUMBER_ONLY = new RegExp(`^${NUMBER_SRC}$`);
// 外國人名地名常用的譯音字，連在一起多半是一個詞（曼徹斯特、愛比克泰德）。
const TRANSLIT = new Set('阿埃艾爱安奥巴拜班贝比彼波布查达大黛丹道德登狄蒂丁顿多恩尔凡菲费芬佛弗福盖戈格哈海汉赫亨霍基吉加杰金卡凯坎康考柯科克肯库奎拉莱兰朗劳勒雷里理利莉列林琳灵龙隆卢鲁伦罗洛略马玛迈麦曼梅门蒙米密摩莫姆穆娜纳奈南内尼宁纽诺欧帕潘培佩皮普奇齐乔切琴丘热瑞萨塞桑瑟森莎沙圣史斯丝苏索塔泰坦汤特提图托瓦威韦维温沃乌伍西希夏休逊雅亚扬耶叶伊易英尤约泽詹珍芝朱兹佐彻');
const NAME_PREFIX = new Set('小阿老');
const NAME_TITLE = /^(?:先生|小姐|女士|老师|医师|医生|教授|经理|主任|师傅|同学|律师|老板|组长|店长|学长|学姐|哥|姐|总|董)/;
const NOT_IN_NAME = new Set('的了是在有和与及或也都就才又再还很太最更不没把被给对从到以为而且但吗呢吧啊我你他她它这那要会能可想说看去来上下里外中前后做用到好多少个些点');

// 一段連續漢字（已折疊）→ 各詞的結束位置。動態規劃找總分最低的切法。
function bestSplit(f, hints) {
  const n = f.length, cost = new Float64Array(n + 1).fill(Infinity), from = new Int32Array(n + 1);
  cost[0] = 0;
  const relax = (i, len, c) => {
    const end = i + len, total = cost[i] + c - (hints?.ends.has(end) ? 0.03 : 0); // 和內建斷詞的切點一致時稍微優惠，用來打破平手
    if (total < cost[end]) { cost[end] = total; from[end] = i; }
  };
  for (let i = 0; i < n; i++) {
    if (cost[i] === Infinity) continue;
    const cls = classOfFolded(f[i]);
    relax(i, 1, cls === 's' ? COST.stopChar : cls ? COST.single : COST.unknown);
    const max = Math.min(n - i, maxWordLength(f.charCodeAt(i)));
    for (let len = 2; len <= max; len++) if (classOfFolded(f.substr(i, len))) relax(i, len, COST.word - len * 0.01);
    NUMBER_WORD.lastIndex = i;
    const num = NUMBER_WORD.exec(f);
    if (num && num[0].length > 1) relax(i, num[0].length, COST.number);
    if (isDoubled(f, i)) relax(i, 4, COST.word);
    const hint = hints?.at.get(i);
    if (hint > 1) relax(i, hint, COST.guess + (hidesKnownWord(f, i, hint) ? 2 : 0));
    relaxNames(f, i, relax);
    if (!cls) relaxUnknownRun(f, i, relax);
  }
  const cuts = [];
  for (let i = n; i > 0; i = from[i]) cuts.push(i);
  return cuts.reverse();
}

// 內建斷詞偶爾會把「停滯性通膨指」切成一塊；中間夾著詞庫認得的詞，就不採信。
function hidesKnownWord(f, i, len) {
  for (let a = i + 1; a < i + len - 2; a++) for (let b = a + 2; b < i + len; b++) if (classOfFolded(f.slice(a, b))) return true;
  return false;
}

// 詞庫沒有的字連在一起，當成一個沒看過的詞。
function relaxUnknownRun(f, i, relax) {
  for (let len = 2; len <= 6 && i + len <= f.length && !classOfFolded(f[i + len - 1]); len++) relax(i, len, COST.unknown + COST.unknownMore * (len - 1));
}

function relaxNames(f, i, relax) {
  let len = 0;
  while (i + len < f.length && len < 10 && TRANSLIT.has(f[i + len])) len++;
  if (len > 2) for (let k = 3; k <= len; k++) relax(i, k, COST.name);
  else if (len === 2) relax(i, 2, COST.shortName);
  if (!f[i + 1] || NOT_IN_NAME.has(f[i + 1])) return;
  if (NAME_PREFIX.has(f[i])) relax(i, 2, COST.name);
  if (!isSurname(f[i]) || NAME_TITLE.test(f.slice(i + 1, i + 4))) return; // 「林醫師」只取姓，不要吃到稱謂
  for (const k of [2, 3]) if (i + k <= f.length && !NOT_IN_NAME.has(f[i + k - 1]) && NAME_TITLE.test(f.slice(i + k, i + k + 2))) relax(i, k, COST.name);
}

function hintsOf(run) {
  if (!segmenter) return null;
  const at = new Map(), ends = new Set();
  // 「花了」「寫的」是動詞加虛詞，不採信它是一個詞
  for (const s of segmenter.segment(run)) { if (!/.[了的著着過过們们]$/.test(s.segment)) at.set(s.index, s.segment.length); ends.add(s.index + s.segment.length); }
  return { at, ends };
}

// 日文：有假名的段落交給內建斷詞；沒有內建斷詞時依字種切（片假名、漢字、平假名各成一段），漢字段再查詞庫。
// 內建斷詞把「食べました」切成「食・べ・ま・した」：漢字後面、又不是助詞的平假名都併回前一個詞
const PARTICLE = /^(?:は|が|を|に|で|と|も|の|へ|や|か|ね|よ|な|から|まで|より|など|だけ|しか|ながら|ので|のに|けど|です|だ|でも|には|では|とは|とか)$/;
function joinOkurigana(parts) {
  const cuts = [];
  let end = 0, open = false;
  parts.forEach((p, i) => {
    const kana = /^\p{Script=Hiragana}+$/u.test(p), glue = kana && open && (!PARTICLE.test(p) || /^っ/.test(parts[i + 1] || '')); // 「楽しかった」被切成 楽・しか・った
    end += p.length;
    if (glue) cuts[cuts.length - 1] = end; else cuts.push(end);
    open = glue || (kana ? /っ$/.test(p) : /\p{Script=Han}\p{Script=Hiragana}*$/u.test(p)); // 助詞之後重新開始
  });
  return cuts;
}
const kanaType = (ch) => (/\p{Script=Katakana}/u.test(ch) ? 'k' : /\p{Script=Hiragana}/u.test(ch) ? 'h' : 'x');
function splitKana(run) {
  if (segmenter) return joinOkurigana([...segmenter.segment(run)].map((s) => s.segment));
  const cuts = [];
  for (let i = 0; i < run.length;) {
    const type = kanaType(run[i]);
    let end = i + 1;
    while (end < run.length && (run[end] === 'ー' || kanaType(run[end]) === type)) end++;
    if (type === 'x' && end - i > 1) for (const c of bestSplit(fold(run.slice(i, end)), null)) cuts.push(i + c);
    else cuts.push(end);
    i = end;
  }
  return cuts;
}

// 「讀馬可·奧理略在…」：間隔號兩邊只取譯音字，旁邊的「讀」「在」還給句子。→ 名字在 run 裡的 [起, 迄]，不像名字回 null
function dottedName(run) {
  const first = run.search(DOT), last = run.length - 1 - [...run].reverse().join('').search(DOT);
  // 從間隔號往外數，中間容許夾一個不是譯音的字（馬「可」）
  const reach = (from, step) => {
    let good = 0;
    for (let n = 1, miss = 0; n <= 6; n++) { const c = run[from + step * n]; if (!c) break; if (TRANSLIT.has(c)) good = n; else if (++miss > 1) break; }
    return good;
  };
  const left = reach(first, -1), right = reach(last, 1);
  if (left < 2 || right < 2 || !run.slice(first + 1, last).split(DOT).every((p) => [...p].every((c) => TRANSLIT.has(c)))) return null;
  return [first - left, last + 1 + right];
}
const DOT = /[·・.]/;
// 「安安靜靜」「開開心心」：本身就是一個詞
const isDoubled = (f, i) => f[i] === f[i + 1] && f[i + 2] === f[i + 3] && f[i + 2] !== undefined && f[i] !== f[i + 2] && !NUMERAL.includes(f[i]);

function pushCjk(src, f, from, to, out, cutsByRun) {
  const run = f.slice(from, to), parts = run.split(DOT);
  if (parts.length > 1 && !KANA_RE.test(run)) {
    const name = dottedName(run);
    if (name) {
      if (name[0] > 0) pushCjk(src, f, from, from + name[0], out, cutsByRun);
      out.push({ text: src.slice(from + name[0], from + name[1]), from: from + name[0], to: from + name[1], type: 'word', cls: null });
      if (from + name[1] < to) pushCjk(src, f, from + name[1], to, out, cutsByRun);
      return;
    }
    let at = from;
    for (const p of parts) {
      if (p) pushCjk(src, f, at, at + p.length, out, cutsByRun);
      at += p.length;
      if (at < to) out.push({ text: src[at], from: at, to: ++at, type: 'punct', cls: null });
    }
    return;
  }
  // 大批筆記常有相同段落。只重用這次比對的斷詞位置；文字、起訖位置仍取自每份原文。
  const original = src.slice(from, to);
  let cuts = cutsByRun?.get(original);
  if (!cuts) {
    cuts = KANA_RE.test(run) ? splitKana(original) : bestSplit(run, hintsOf(original));
    if (cutsByRun && original.length <= 120 && cutsByRun.size < 2048) cutsByRun.set(original, cuts);
  }
  let last = 0;
  for (const end of cuts) {
    const key = run.slice(last, end), cls = classOfFolded(key) || (key.length === 4 && isDoubled(key, 0) ? 'a' : null);
    const isNum = cls !== 't' && NUMBER_ONLY.test(key) && (key.length > 1 || !cls);
    out.push({ text: original.slice(last, end), from: from + last, to: from + end, type: isNum ? 'num' : /^[·・.]$/.test(key) ? 'punct' : 'word', cls });
    last = end;
  }
}

// ---------- 對外：斷詞 ----------
const isTagStart = (f, i) => i === 0 || /[\s，。、；：,;:(（「[]/.test(f[i - 1]);
const tagEnd = (f, i) => i + (/^[\p{L}\p{N}_/-]+/u.exec(f.slice(i, i + 60))?.[0].length || 0);

// → [{ text, from, to, type, cls }]；type：word｜num｜latin｜url｜email｜emoji｜tag｜punct（要空白時還有 space），cls 是詞庫類別（查不到為 null）
export function tokens(text, { spaces = false, cutsByRun } = {}) {
  const src = String(text ?? ''), f = fold(src), out = [];
  TOKEN.lastIndex = 0;
  for (let m; (m = TOKEN.exec(f));) {
    const type = SOURCES[m.findIndex((g, k) => k > 0 && g !== undefined) - 1][0], from = m.index;
    let to = from + m[0].length;
    if (type === 'space' && !spaces) continue;
    if (type === 'cjk') { pushCjk(src, f, from, to, out, cutsByRun); continue; }
    if (type === 'url') { to = from + m[0].replace(/[.,;:!?)\]}]+$/, '').length; TOKEN.lastIndex = to; } // 句尾的標點不算網址
    if (type === 'punct' && f[from] === '#' && isTagStart(f, from)) {
      const end = tagEnd(f, from + 1);
      if (end > from + 1 && !/^\d+$/.test(f.slice(from + 1, end))) {
        out.push({ text: src.slice(from + 1, end), from: from + 1, to: end, type: 'tag', cls: null });
        TOKEN.lastIndex = end;
        continue;
      }
    }
    out.push({ text: src.slice(from, to), from, to, type, cls: type === 'latin' ? classOfFolded(m[0]) || null : null });
  }
  return out;
}

// 只要詞，不要標點與空白（表情符號、網址各算一個詞）。
export const words = (text) => tokens(text).filter((t) => t.type !== 'punct').map((t) => t.text);

// ---------- 斷句 ----------
const ABBR = /(?:^|[\s(])(?:mr|mrs|ms|dr|prof|sr|jr|st|vs|etc|e\.g|i\.e|no|vol|fig|inc|ltd|co|approx|dept|a\.m|p\.m|[a-z])\.$/i;
const CLOSERS = '」』”’）)】》〉"\'';
const EMOJI_TAIL = new RegExp(`^(?:\\s?${EMOJI})+`, 'u');

function periodEnds(s, i) {
  const rest = s.slice(i + 1);
  if (rest && !/^[\s」』”’）)】》〉"']/.test(rest)) return false;
  if (ABBR.test(s.slice(Math.max(0, i - 8), i + 1))) return !rest.trim();
  // 後面接小寫多半是縮寫；但隨手筆記常全用小寫，前一個字夠長就還是當成句尾
  return !/^\s+[a-z]/.test(rest) || /[a-z]{3}$/i.test(s.slice(0, i));
}

function isSentenceEnd(s, i) {
  const c = s[i];
  if ('。！？!?'.includes(c)) return true;
  if (c === '.') return periodEnds(s, i);
  return (c === '…' || c === '⋯') && s[i + 1] !== c && (i + 1 === s.length || /\s/.test(s[i + 1]));
}

// 一行裡各句的結束位置：收尾的引號、括號、重複的標點與表情符號都算在前一句。
function sentenceEnds(s) {
  const ends = [];
  for (let i = 0; i < s.length; i++) {
    if (!isSentenceEnd(s, i)) continue;
    let end = i + 1;
    while (end < s.length && (CLOSERS.includes(s[end]) || '。！？!?~～'.includes(s[end]))) end++;
    const tail = EMOJI_TAIL.exec(s.slice(end, end + 24));
    if (tail) end += tail[0].length;
    ends.push(end);
    i = end - 1;
  }
  if (!ends.length || ends[ends.length - 1] < s.length) ends.push(s.length);
  return ends;
}

// 英文郵件常在固定寬度硬換行，下一行是小寫開頭就是同一句。
const continues = (a, b) => a && b && a.kind === 'text' && b.kind === 'text' && a.raw.length >= 50 && /[a-z,;]$/.test(a.raw) && /^[a-z(]/.test(b.content);
const NOT_SENTENCE = new Set(['blank', 'code', 'table', 'tablerule', 'rule', 'meta']);

// → [{ text, from, to, line, kind }]；line 是 parseLines 的行號，text 已去頭尾空白。程式碼、表格、分隔線不算句子。
export function sentenceSpans(text, lines = parseLines(text)) {
  const src = String(text ?? ''), out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (NOT_SENTENCE.has(l.kind)) continue;
    let last = i;
    while (continues(lines[last], lines[last + 1])) last++;
    const body = src.slice(l.start, lines[last].to);
    let p = 0;
    for (const e of sentenceEnds(body)) {
      const piece = body.slice(p, e), lead = piece.length - piece.trimStart().length, t = piece.trim();
      if (/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(t)) out.push({ text: t.replace(/\s*\n\s*/g, ' '), from: l.start + p + lead, to: l.start + p + lead + t.length, line: i, kind: l.kind });
      p = e;
    }
    i = last;
  }
  return out;
}
export const sentences = (text) => sentenceSpans(text).map((s) => s.text);

// ---------- 統計與語言 ----------
const COUNTABLE = new RegExp(`(${EMOJI})|([${HAN}${KANA}])|((?:(?![${HAN}${KANA}])[\\p{L}\\p{N}\\p{M}])(?:(?![${HAN}${KANA}])[\\p{L}\\p{N}\\p{M}'’._@/:%-])*)`, 'gu');
const EMOJI_ALL = new RegExp(EMOJI, 'gu');

// words 和 Word 的「字數」一樣：中日文一個字算一個，英文、數字一串算一個。
export function stats(text) {
  const src = String(text ?? '');
  let cjk = 0, others = 0;
  for (const m of src.matchAll(COUNTABLE)) if (m[2]) cjk++; else others++;
  const minutes = cjk / 450 + others / 220;
  return {
    chars: [...src.replace(EMOJI_ALL, 'x').replace(/\s/g, '')].length,
    words: cjk + others,
    sentences: sentenceSpans(src).length,
    paragraphs: src.split('\n').filter((l) => l.trim()).length,
    readMinutes: minutes > 0 ? Math.max(1, Math.round(minutes)) : 0
  };
}

const count = (s, re) => (s.match(re) || []).length;

// 'zh-Hant'｜'zh-Hans'｜'ja'｜'ko'｜'en'｜'other'。中文筆記夾日文例句時，看哪種句子佔的字多。
export function language(text) {
  const src = String(text ?? '').replace(/https?:\/\/\S+/g, ' ');
  let zh = 0, ja = 0, ko = 0, latin = 0, trad = 0, hans = 0;
  for (const part of src.split(/[\n。！？!?（）()：:|]+/)) {
    const han = count(part, /\p{Script=Han}/gu), kana = count(part, /[\p{Script=Hiragana}\p{Script=Katakana}]/gu);
    if (kana && kana / (han + kana) >= 0.2) ja += han + kana; else zh += han + kana;
    ko += count(part, /\p{Script=Hangul}/gu);
    latin += count(part, /[A-Za-zÀ-ɏ]+/g) * 2;
  }
  for (const ch of src) { if (isTradOnly(ch)) trad++; else if (isHansOnly(ch)) hans++; }
  const top = Math.max(zh, ja, ko, latin);
  if (!top) return 'other';
  if (top === ko) return 'ko';
  if (top === ja) return 'ja';
  if (top === zh) return hans > trad ? 'zh-Hans' : 'zh-Hant';
  return 'en';
}
