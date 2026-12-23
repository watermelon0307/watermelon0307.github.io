// 從筆記出題：填空、選擇、是非、簡答。題目只用原文裡有的事實，不自己編；湊不出好題目就少出或不出。
//
//   clozeFrom(text, { max })            → 每個適合的句子挖一個空
//   quizFrom(text, { count, types })    → 混合題型，依原文順序
//     → [{ type:'cloze'|'choice'|'truefalse'|'short', q, options?, answer, span, explain }]
//     answer：是非題是 true／false，其他是文字（選擇題就是 options 裡正確的那一個）
//     explain：原文那一句，答錯時拿來看；span 是它在原文的 [起, 迄]
// 同一篇文章、同樣的參數，每次出的題目都一樣（選項順序由內容決定，不用亂數）。
import { fold } from './hans.mjs';
import { tokens, sentenceSpans } from './seg.mjs';
import { parseLines, plain } from './lines.mjs';
import { wordClass, wordsOfClass, isNoun, isStop } from './lexicon.mjs';
import { keywords, looksLikeTitle } from './keywords.mjs';
import { isSynonym } from './synonyms.mjs';
import { matchTopics, cueText } from './topics.mjs';
import { findPeople } from './people.mjs';
import { extractTasks } from './tasks.mjs';
import { toNumber } from './when.mjs';
import { extractFacts } from './facts.mjs';

export const BLANK = '____';
const TYPES = ['cloze', 'choice', 'truefalse', 'short'];
const width = (s) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x2e80 ? 0.5 : 1), 0);

export function clozeFrom(text, { max = 30 } = {}) {
  const book = study(text);
  return book ? book.points.map((p) => cloze(p)).filter(Boolean).slice(0, max) : [];
}

export function quizFrom(text, { count = 5, types = TYPES } = {}) {
  const want = TYPES.filter((t) => (types || TYPES).includes(t)), book = count > 0 && want.length ? study(text) : null;
  if (!book) return [];
  const make = { cloze: (p) => cloze(p), choice: (p) => choice(p, book), truefalse: (p, i) => trueFalse(p, book, i), short: (p) => short(p) };
  const out = [], used = new Set() /* 出過題的句子 */, answers = new Set(), pools = new Map(want.map((t) => [t, [...book.points].sort((a, b) => b.worth[t] - a.worth[t] || a.at - b.at)]));
  // 題型輪流出。同一句只出一題：第二題會把第一題的答案印出來；句子不夠就少出幾題
  for (let idle = 0, turn = 0; out.length < count && idle < want.length; turn++) {
    const type = want[turn % want.length], pool = pools.get(type);
    let made = null;
    while (pool.length && !made) {
      const i = pool.findIndex((p) => p.worth[type] > 0 && !used.has(p.at));
      if (i < 0) break;
      const p = pool.splice(i, 1)[0], q = make[type](p, out.length), key = q && type + String(q.answer) + (type === 'truefalse' ? p.at : '');
      if (q && !answers.has(key)) { made = q; used.add(p.at); answers.add(key); }
    }
    if (made) { out.push(made); idle = 0; } else idle++;
  }
  return out.sort((a, b) => a.span[0] - b.span[0]);
}

// ---------- 哪些句子可以出題 ----------
const PERSONAL = /我|咱|觉得|好像|大概|应该会|心情|希望(?!工程)|(?:今|昨|明|前|后)天(?!宣布)|昨晚|今晚|刚刚|他说|她说|\b(?:i|we|my|our|you|your)\b/;
const DANGLING = /^(?:他|她|这|那|其|此|对了|后来|.{0,4}(?:它们?|他们|她们))|^(?:他|她)/; // 單獨拿出來看不知道在說誰
const isTable = (f) => f.kind === 'table' || f.kind === 'vocab';
const POINTLESS = /^[（(]|^(?:例如|比如|像是|如图|见|参考|出处|来源|作者|记得|请|注意[:：]|重点[:：]?$)|[？?]$|^(?:时间|日期|地点|出席|材料|份量|人数|预算)[:：]/;
const MIN_TEXT = 40, MIN_POINTS = 2;
// 「深蹲 60kg 5x5」是紀錄不是敘述：開頭的分句只有名稱和數字就不考
const isStatement = (s) => { const first = s.split(/[，,；;：:]/)[0]; return width(s) >= 12 && (!/\d/.test(first) || tokens(first).some((t) => t.cls === 'v') || /[是有为在会将从比占達达]/.test(fold(first)) || /\b(?:is|are|was|were|has|have|will)\b/i.test(s)); };
const hasPredicate = (s) => tokens(s).some((t) => t.cls === 'v' || t.cls === '1' || /^(?:是|有|为|在|会|被|把|由|指|叫|称|要|可以|能|让|使|is|are|was|were|has|have)$/.test(fold(t.text)) || (t.type === 'latin' && /(?:ed|es|s)$/.test(t.text)));

// 把文章整理成「考點」：{ at 句子序號, text, span, target 要考的詞, kind:'fact'|'number'|'word', fact?, worth:{各題型適合的程度} }；內容不夠就回 null。
function study(text) {
  const src = String(text ?? '');
  if (width(src.replace(/\s/g, '')) < MIN_TEXT) return null;
  const lines = parseLines(src), first = lines.findIndex((l) => l.kind !== 'blank' && l.kind !== 'meta');
  if (/公告|通知|须知|报名|邀请|会议|周报|清单/.test(fold(lines[first]?.content || '').slice(0, 24))) return null; // 事務性的文件不是教材
  const titled = looksLikeTitle(lines[first], lines, first), facts = extractFacts(src), keys = keywords(src, { top: 16 }), points = [];
  const sentences = sentenceSpans(src, lines).filter((s) => ['text', 'bullet', 'number', 'quote'].includes(s.kind) && !(titled && s.line === first)).map((s, at) => ({ at, text: plain(s.text), span: [s.from, s.to] }));
  const private_ = sentences.filter((s) => PERSONAL.test(fold(s.text)) || /^(?:他|她)/.test(s.text)).length, solid = facts.filter((f) => f.kind !== 'alias').length;
  if (private_ > sentences.length * 0.3 && solid < 3) return null; // 日記、夢、心情不是拿來考的
  const counts = new Map(), chores = extractTasks(src).map((t) => t.span);
  for (const t of tokens(src)) { const k = fold(t.text); counts.set(k, (counts.get(k) || 0) + 1); }
  const topics = matchTopics((c) => counts.get(c) || 0).slice(0, 2).filter((t) => t.score > 0.4), bookish = solid >= 2 || topics.some((t) => t.category === 'study' && t.score > 0.5);
  const usable = sentences.filter((s) => { const f = fold(s.text), w = width(s.text); return w >= 9 && w <= 90 && !PERSONAL.test(f) && !POINTLESS.test(f) && !DANGLING.test(f) && (bookish ? hasPredicate(s.text) : isStatement(s.text)) && !chores.some(([a, b]) => a < s.span[1] && b > s.span[0]); });
  // 不是教材的文章（會議、新聞、食譜）只考數字、定義、原因；挖一般名詞的空沒有意義
  for (const s of usable) points.push(...pointsOf(s, facts.filter((f) => f.span[0] === s.span[0] && !isTable(f)), bookish ? keys : [], fold(src)));
  facts.filter(isTable).forEach((fact, i) => points.push({ at: 10000 + i, text: `${fact.term}：${fact.definition}`, span: fact.span, target: fact.term, kind: fact.kind, fact, worth: { cloze: 0, choice: 0.9, truefalse: 0.6, short: 0.8 } }));
  if (new Set(points.map((p) => p.at)).size < (bookish ? MIN_POINTS : MIN_POINTS + 1)) return null;
  const people = new Set([...findPeople(src, lines).keys()].map(fold));
  return { src, points, facts, seed: hash(src), nouns: [...facts.filter((f) => !isTable(f)).map((f) => f.term), ...keys.map((k) => k.word).filter((w) => !people.has(fold(w)) && isNounish(w) && !new RegExp(`[更很最太较越]${fold(w)}`).test(fold(src)))], cues: topics.flatMap((t) => [...t.cues]) };
}

const NUMBER = /(?:^|[^\d/:x×.-])(\d[\d,]*(?:\.\d+)?)(?![\d/:x×-]|\.\d)/u; // 日期 1/8、比分 5x5、時刻 14:00 拆開來考沒有意義
function pointsOf(s, facts, keys, whole) {
  const out = [], base = { at: s.at, text: s.text, span: s.span }, f = fold(s.text);
  for (const fact of facts) {
    if (fact.kind === 'alias' || !f.includes(fold(fact.term))) continue;
    // 冒號式的「成本推動型：…」原句就有答案，挖掉名詞剛好是一題
    out.push({ ...base, target: fact.term, kind: 'fact', fact, worth: { cloze: 0.9, choice: 1, truefalse: 0.8, short: 1 } });
  }
  for (const fact of facts) if (fact.kind === 'alias' && /^[A-Za-z]/.test(fact.definition) && !out.length) out.push({ ...base, target: fact.term, kind: 'alias', fact, worth: { cloze: 0.6, choice: 0.4, truefalse: 0, short: 0.5 } });
  const n = NUMBER.exec(s.text);
  if (n && !isListNumber(s.text, n)) out.push({ ...base, target: numberSpan(s.text, n), kind: 'number', worth: { cloze: 0.7, choice: 0.7, truefalse: 0.75, short: 0 } });
  const why = reason(s.text);
  if (why) out.push({ ...base, target: '', kind: 'why', why, worth: { cloze: 0, choice: 0, truefalse: 0, short: 0.95 } });
  const word = keys.find((k) => f.includes(fold(k.word)) && k.word.length > 1 && okTarget(s.text, k.word) && !facts.some((x) => fold(x.term) === fold(k.word)));
  if (word) out.push({ ...base, target: word.word, kind: 'word', worth: { cloze: 0.35 + 0.3 * word.score, choice: 0.3 + 0.3 * word.score, truefalse: 0.35, short: 0 } });
  const swap = antonym(s.text, whole);
  if (swap) out.push({ ...base, target: swap[0], other: swap[1], kind: 'pair', worth: { cloze: 0, choice: 0, truefalse: 0.9, short: 0 } });
  return out;
}
const isListNumber = (text, m) => m.index === 0 && /^\d{1,2}[.、）)]/.test(text);
const numberSpan = (text, m) => { const from = text.indexOf(m[1], m.index); return text.slice(from, from + m[1].length); };
// 動詞、形容詞挖掉後答案太開放；只挖名詞和專有名詞
function okTarget(text, word) {
  const cls = wordClass(word), i = fold(text).indexOf(fold(word));
  return i >= 0 && isNounish(word) && !['abs', 'person', 'spot', 'n1'].includes(cls);
}
// 「變紅」「換洗」「小於」「一頓飯」不是名詞
function isNounish(word) {
  const cls = wordClass(word), f = fold(word);
  if (isStop(word) || /^[一二两三四五六七八九十\d第每]/.test(f)) return false;
  if (cls) return isNoun(cls);
  const list = tokens(word), last = list[list.length - 1];
  if (list.length > 1) return isNoun(last.cls);
  return !(f.length === 2 && wordClass(word[0]) === '1');
}

// ---------- 填空、簡答 ----------
const hide = (text, word) => { const f = fold(text), w = fold(word); let out = '', at = 0, i; while ((i = f.indexOf(w, at)) >= 0) { out += text.slice(at, i) + BLANK; at = i + w.length; } return out + text.slice(at); };
const enough = (q) => width(q.replace(/____/g, '').replace(/[\p{P}\s]/gu, '')) >= 6;
const show = (p) => ({ span: p.span, explain: p.text });

function cloze(p) {
  if (!p.worth.cloze) return null;
  let q = hide(p.text, p.target);
  // 「粒線體（mitochondria）是…」：括號裡就是答案的英文，一起遮掉
  q = q.replace(new RegExp(`${BLANK}\\s*[（(][^（）()]{1,40}[)）]`), BLANK);
  return q !== p.text && enough(q) ? { type: 'cloze', q, answer: p.target, ...show(p) } : null;
}

const HOW_NAMED = { theory: (t) => `「${t}」主張什麼？`, called: (t) => `「${t}」是什麼？` };
function short(p) {
  if (p.kind === 'why') return { type: 'short', q: p.why.q, answer: p.why.a, ...show(p) };
  if (p.kind === 'alias') return { type: 'short', q: `「${p.fact.term}」的${/^[A-Z0-9]{2,6}$/.test(p.fact.definition) ? '英文縮寫' : '英文'}是什麼？`, answer: p.fact.definition, ...show(p) };
  if (!p.fact || width(p.fact.definition) < 2) return null;
  const ask = HOW_NAMED[p.fact.kind] || (p.kind === 'vocab' ? (t) => `「${t}」是什麼意思？` : p.kind === 'table' ? (t) => `「${t}」是什麼？` : (t) => `什麼是「${t}」？`);
  return { type: 'short', q: ask(p.fact.term), answer: p.fact.definition, ...show(p) };
}
// 「…，因為…」「之所以…是因為…」「原因是…」→ 為什麼題
function reason(text) {
  const s = text.replace(/[。．.！!]+$/, ''), f = fold(s);
  const m = /^(.{5,40}?)[，,]?\s*(?:主要)?(?:是因为|因为|原因是|是由于|由于)\s*(.{5,})$/.exec(f);
  if (!m || /^(?:这|那|但|所以|而|他|她|它|其)/.test(f) || /[，,].*[，,].*[，,]/.test(m[1])) return null;
  const a = s.slice(f.length - m[2].length), head = s.slice(0, m[1].length).replace(/^.*?之所以/, '');
  return { q: `為什麼${head}？`, a };
}

// ---------- 選擇 ----------
function choice(p, book) {
  const rnd = random(book.seed + p.at * 31 + p.text.length);
  if (isTable(p)) return fromTable(p, book, rnd);
  if (p.kind === 'fact') {
    const rivals = book.facts.filter((x) => x.kind !== 'alias' && !isTable(x) && x !== p.fact);
    const clue = hide(p.fact.definition, p.fact.term);
    if (width(clue) >= 6 && width(clue) <= 60) {
      const options = pick(distractors(p.fact.term, p.text, book, rivals.map((x) => x.term)), 3, rnd);
      if (options.length === 3) return pack(p, `「${clue}」說的是哪一個？`, p.fact.term, options, rnd);
    }
    return null;
  }
  const c = cloze({ ...p, worth: { cloze: 1 } });
  if (!c) return null;
  const options = p.kind === 'number' ? similarNumbers(p.target, p.text, rnd) : p.kind === 'word' ? pick(distractors(p.target, p.text, book, []), 3, rnd) : [];
  return options.length === 3 ? pack(p, c.q, p.target, options, rnd) : null;
}
// 表格的選項直接用同一欄的其他列；單字表兩個方向都能問
const bareMeaning = (s) => s.replace(/（[^（）]*）$/, ''); // 讀音會洩漏答案
function fromTable(p, book, rnd) {
  const rows = book.facts.filter((x) => x.kind === p.kind && x !== p.fact), back = p.kind === 'vocab' && rnd() < 0.5, of = back ? (x) => x.term : (x) => bareMeaning(x.definition);
  const wrong = pick([...new Set(rows.map(of))].filter((w) => fold(w) !== fold(of(p.fact)) && !isSynonym(w, of(p.fact))).sort((a, b) => Math.abs(width(a) - width(of(p.fact))) - Math.abs(width(b) - width(of(p.fact)))), 3, rnd);
  return wrong.length < 3 ? null : pack(p, back ? `哪一個的意思是「${bareMeaning(p.fact.definition)}」？` : p.kind === 'vocab' ? `「${p.fact.term}」是什麼意思？` : `「${p.fact.term}」是哪一個？`, of(p.fact), wrong, rnd);
}
function pack(p, q, answer, wrong, rnd) {
  const options = [...wrong];
  options.splice(Math.floor(rnd() * (wrong.length + 1)), 0, answer);
  return { type: 'choice', q, options, answer, ...show(p) };
}
const pick = (list, n, rnd) => { const pool = list.slice(0, n + 2), out = []; while (pool.length && out.length < n) out.push(pool.splice(Math.floor(rnd() * Math.min(pool.length, n + 1)), 1)[0]); return out; };

// 干擾項：先找同一篇裡同類的詞，再找同主題的詞；湊到兩個以上才拿詞庫裡同類的詞補最後一個，不然選項會很突兀。已經在題目裡、意思相近、互相包含的都不行，不然會有兩個正確答案。
// 「農村人口」詞庫沒有，就看最後一個詞（人口）是哪一類
const headClass = (w) => wordClass(w) || (/\p{Script=Han}{3,}/u.test(w) ? tokens(w).slice(1).at(-1)?.cls || null : null);
function distractors(answer, sentence, book, first) {
  const f = fold(sentence), a = fold(answer), kind = shape(answer), cls = headClass(answer), out = [], seen = new Set([a]);
  const ok = (w) => { const k = fold(w); return k.length > 1 && !seen.has(k) && !f.includes(k) && !k.includes(a) && !a.includes(k) && !isSynonym(k, a) && ![...seen].some((s) => s !== a && (isSynonym(s, k) || s.includes(k) || k.includes(s))) && shape(w) === kind && !isStop(w); };
  const take = (w) => { if (ok(w)) { seen.add(fold(w)); out.push(w); } };
  first.forEach(take);
  // 字數接近、最後一個字相同的優先：英國 → 法國、美國
  const near = (list) => list.map((w) => [Math.abs(width(w) - width(answer)) + (w.at(-1) === answer.at(-1) ? 0 : 1.5), w]).sort((x, y) => x[0] - y[0]).map((x) => x[1]), kin = (w) => { const c = headClass(w); return c === cls || !!GROUP.get(c) && GROUP.get(c) === GROUP.get(cls); };
  book.nouns.filter((w) => headClass(w) === cls).forEach(take);
  book.nouns.filter((w) => kin(w) || book.facts.some((x) => x.term === w && !isTable(x))).forEach(take);
  if (out.length < 4) near(book.cues.filter((w) => kin(w) || (GROUP.get(cls) ?? 1) === 1 && (GROUP.get(wordClass(w)) ?? 1) === 1).map(cueText).filter(isNounish)).forEach(take);
  if (cls && isNoun(cls)) for (const w of near(wordsOfClass(cls)).slice(0, 12)) if (out.length === 2) take(w);
  return out;
}
// 詞庫的分類很細，出題時相近的幾類可以混用；沒看過的詞當成學科名詞（第 1 組）
const GROUP = new Map(['science subject tech society mind money work school', 'goods home cloth food drink', 'nature animal plant', 'place transport trip', 'body ill', 'art sport'].flatMap((g, i) => g.split(' ').map((c) => [c, i + 1])));
const shape = (w) => (/^[A-Z0-9][A-Z0-9-]{1,7}$/.test(w) ? 'acronym' : /^[\p{Script=Latin}\d\s'-]+$/u.test(w) ? 'latin' : /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(w) ? 'kana' : 'han');

// 數字的干擾項要「看起來也有可能」：年份差幾十年、百分比差一二成、其他差半倍上下，寫法（逗號、小數位）跟原本一樣。
const percent100 = (s) => /^[%％]/.test(s);
function similarNumbers(raw, sentence, rnd) {
  const value = Number(raw.replace(/,/g, '')), decimals = (raw.split('.')[1] || '').length, after = sentence.slice(sentence.indexOf(raw) + raw.length).trimStart(), out = new Set();
  if (!Number.isFinite(value) || value === 0) return [];
  const before = fold(sentence.slice(0, sentence.indexOf(raw))), top = /^月/.test(after) ? 12 : /^[日號号]/.test(after) || /(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*$/.test(before) ? 31 : /^[點点時时]/.test(after) ? 24 : percent100(after) ? 99 : Infinity;
  const write = (n) => { const s = n.toFixed(decimals); return raw.includes(',') ? s.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : s; };
  const year = /^(?:年|年代)/.test(after) && value >= 1000 && value < 2200 && Number.isInteger(value), percent = percent100(after);
  const round = (n) => { const step = value >= 1000 ? 10 ** (String(Math.round(value)).replace(/0+$/, '').length > 2 ? Math.floor(Math.log10(value)) - 1 : Math.floor(Math.log10(value))) : value % 10 === 0 && value >= 20 ? 10 : value % 5 === 0 && value >= 15 ? 5 : 10 ** -decimals; return Math.round(n / step) * step; };
  const list = year ? (value % 10 ? [-12, 9, 21, -30, 15] : [-20, 10, 20, -10, 30]).map((d) => value + d)
    : value <= 12 && !decimals ? [value + 1, value - 1, value + 2, value * 2, value + 3]
      : percent ? [value - 20, value + 15, value - 10, value + 30, value / 2].map(round).filter((n) => n < 100) : [value * 0.5, value * 1.5, value * 2, value * 0.75, value * 1.25].map(round);
  if (top < Infinity) list.push(value - 3, value + 4, value - 5, value + 6);
  for (const n of list) if (n > 0 && n <= top && n !== value && !sentence.includes(write(n))) out.add(write(n));
  return pick([...out], 3, rnd);
}

// ---------- 是非 ----------
// 後面標 * 的要兩個詞都在文章裡才換，不然「需求變更」會變成「供給變更」
const PAIRS = '增加|減少 上升|下降 提高|降低 上漲|下跌 大於|小於 高於|低於 多於|少於 變大|變小 加快|減慢 吸收|釋放 酸性|鹼性* 正比|反比 內部|外部* 內膜|外膜 可以|不可以 放熱|吸熱 氧化|還原* 增強|減弱 擴大|縮小 促進|抑制 早於|晚於 之前|之後 最大|最小 最高|最低 最多|最少 升高|降低 有機|無機* 主動|被動* 直接|間接* 進口|出口* 收入|支出* 供給|需求* 南方|北方* 東部|西部* 左側|右側*'.split(' ').map((p) => [...p.replace('*', '').split('|'), p.endsWith('*')]);
function antonym(text, whole) {
  const f = fold(text);
  for (const [a, b, both] of PAIRS) for (const [x, y] of [[a, b], [b, a]]) {
    if (both && !whole.includes(fold(y))) continue;
    const i = f.indexOf(fold(x));
    if (i < 0 || f.includes(fold(y)) || f.indexOf(fold(x), i + 1) >= 0 || x === '可以' && /不\s*$/.test(f.slice(0, i))) continue;
    return [text.slice(i, i + x.length), y];
  }
  return null;
}
function trueFalse(p, book, nth) {
  const rnd = random(book.seed + p.at * 17 + 5), truth = rnd() < 0.5 && nth % 2 === 0;
  if (isTable(p)) {
    const other = pick(book.facts.filter((x) => x.kind === p.kind && x !== p.fact && !isSynonym(x.definition, p.fact.definition)).map((x) => bareMeaning(x.definition)), 1, rnd)[0], said = truth || !other ? bareMeaning(p.fact.definition) : other;
    return { type: 'truefalse', q: p.kind === 'vocab' ? `「${p.fact.term}」的意思是「${said}」。` : `${p.fact.term}：${said}`, answer: said === bareMeaning(p.fact.definition), ...show(p) };
  }
  if (truth) return { type: 'truefalse', q: p.text, answer: true, ...show(p) };
  let wrong = null;
  if (p.kind === 'pair') wrong = p.other;
  else if (p.kind === 'number') wrong = similarNumbers(p.target, p.text, rnd)[0];
  else if (p.kind === 'fact') { const same = book.facts.filter((x) => x.kind !== 'alias' && x !== p.fact && (x.kind === 'theory') === (p.fact.kind === 'theory')).map((x) => x.term); wrong = distractors(p.target, p.text, book, same).find((w) => same.includes(w)); } // 「光合作用認為…」不通
  if (!wrong) return p.kind === 'number' || p.kind === 'fact' ? { type: 'truefalse', q: p.text, answer: true, ...show(p) } : null;
  const i = fold(p.text).indexOf(fold(p.target)), q = p.text.slice(0, i) + wrong + p.text.slice(i + p.target.length).replace(/^\s*[（(][A-Za-z][^（）()]*[)）]/, '');
  return fold(q) === fold(p.text) ? null : { type: 'truefalse', q, answer: false, ...show(p) };
}

// ---------- 固定的「亂數」 ----------
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
function random(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
