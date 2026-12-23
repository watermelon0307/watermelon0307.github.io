// 建議標籤：先看既有標籤裡有沒有合適的（同名、近義、互相包含、同一個主題），真的沒有才提新的，標籤才不會越長越亂。
//
//   suggestTags(text, { existing, top }) → [{ tag, score, isNew, why }]
//     existing：既有標籤，字串陣列或 [{ tag|name, count }]；「工作/專案」這種子標籤會用最後一層比對
//     score 0–1；why 是「為什麼建議這個」的一句話
import { fold } from './hans.mjs';
import { tokens } from './seg.mjs';
import { parseLines, plain } from './lines.mjs';
import { wordClass } from './lexicon.mjs';
import { keywords, termWeights, looksLikeTitle, DOC_TYPE } from './keywords.mjs';
import { synonymsOfFolded } from './synonyms.mjs';
import { matchTopics, topicOf } from './topics.mjs';
import { findPeople } from './people.mjs';
import { LABELS } from './facts.mjs';

const COMMON_CUE = new Set('今天 今日 早上 晚上 回家 出門 天氣 活動 覺得 想到 產品 功能'.split(' ').map(fold)); // 什麼文章都會寫到，單靠這些不能說是日記
const MIN_OLD = 0.42, MIN_NEW = 0.45;
export const ENOUGH = 20000; // 字；整本書貼進來時，看前面兩萬字就知道在講什麼，手機才不會卡住

export function suggestTags(text, { existing = [], top = 5 } = {}) {
  const src = String(text ?? '').slice(0, ENOUGH);
  if (!src.trim()) return [];
  const seen = evidenceOf(src), old = [];
  for (const tag of withParents(existing || [])) { const best = scoreName(tag, seen); old.push({ tag, score: best.score, isNew: false, why: best.why }); }
  const strong = old.filter((t) => t.score >= MIN_OLD), good = strong.filter((t) => !strong.some((o) => o.tag.startsWith(t.tag + '/'))).sort((a, b) => b.score - a.score); // 有更細的一層就不必再建議上一層
  // 既有標籤已經涵蓋的意思就不要再造一個新的，不管那個舊標籤這次有沒有入選
  const fresh = [];
  for (const t of newTags(src, seen)) if (t.score >= MIN_NEW && !old.some((o) => sameIdea(o.tag, t.tag)) && !fresh.some((o) => sameIdea(o.tag, t.tag))) fresh.push(t);
  const room = Math.max(good.length >= 3 ? 1 : 2, top - good.length);
  return [...good, ...fresh.slice(0, room)].sort((a, b) => b.score + (b.isNew ? 0 : 0.15) - a.score - (a.isNew ? 0 : 0.15)).slice(0, top).map((t) => ({ ...t, score: Math.round(Math.min(1, t.score) * 100) / 100 }));
}

// 有「旅行/日本」就代表也有「旅行」這一層：韓國的行程對不上日本，還可以放在旅行底下
function withParents(list) {
  const out = new Set();
  for (const item of list) {
    const tag = typeof item === 'string' ? item : item?.tag ?? item?.name;
    if (!tag) continue;
    const parts = tag.split('/').filter(Boolean);
    out.add(tag);
    for (let i = 1; i < parts.length; i++) out.add(parts.slice(0, i).join('/'));
  }
  return out;
}

// 「工作人員」不是在講工作、「運動鞋」不是在講運動；書名、片名裡的字也不拿來判斷主題（《海街日記》不是日記）
const BORROWED = /工作(?:人员|坊|台|天)|运动(?:鞋|服|会)|生活(?:费|用品)|设计师说|[《〈][^》〉\n]{1,40}[》〉]/g;
const blank = (text) => { let out = text; for (const m of fold(text).matchAll(BORROWED)) out = out.slice(0, m.index) + ' '.repeat(m[0].length) + out.slice(m.index + m[0].length); return out; };
const DIARY = new Set(['日记', '日志', '心情', '心情日记', '生活日记', '手帐', 'diary', 'journal']), DIARY_WHY = '像是用「我」寫的生活記事';
// 用「我」寫、有「早上、回家、突然」這些字的一段段文字，像日記；寫給「你」的是信，條列的是筆記
function diaryLike(src, f) {
  const count = (re) => (f.match(re) || []).length, lines = parseLines(src).filter((l) => l.kind !== 'blank'), prose = lines.filter((l) => l.kind === 'text').length;
  const me = count(/(?:^|[^自])我(?![们国])/g), time = new Set(f.match(/今天|昨天|早上|下午|晚上|凌晨|半夜|回家|睡前|后来|突然|忽然|终于|路上|第一次/g) || []).size;
  return prose >= lines.length * 0.7 && f.length > 40 && time > 1 && me > 1 && count(/你|您/g) < 3 ? Math.min(0.75, 0.3 + 0.08 * me + 0.07 * time) : 0;
}
// 判斷標籤要用到的線索，一次算好
export function evidenceOf(src) {
  const bareText = blank(src), weights = termWeights(src), counts = new Map(), f = fold(src), bare = fold(bareText), max = Math.max(1e-9, ...[...weights.values()].map((w) => w.score)), hashtags = [], starts = new Set(), ends = new Set();
  for (const t of tokens(bareText)) { const k = fold(t.text); starts.add(t.from); ends.add(t.to); counts.set(k, (counts.get(k) || 0) + 1); if (t.type === 'tag') hashtags.push(t.text); }
  // 詞庫沒收的線索斷詞會切開（練｜團、離職｜原因），回全文找；兩個字的要頭尾都落在詞的邊界，「和聲」才不會中到「和聲音」
  const countOf = (cue) => {
    let n = counts.get(cue) || 0;
    if (!n && cue.length > 1) for (let i = bare.indexOf(cue); i >= 0; i = bare.indexOf(cue, i + cue.length)) if (cue.length > 2 || (starts.has(i) && ends.has(i + cue.length))) n++;
    return n;
  };
  const lines = parseLines(src), i = lines.findIndex((l) => l.kind !== 'blank' && l.kind !== 'meta'), title = looksLikeTitle(lines[i], lines, i) || /^[\u4e00-\u9fff]{1,6}[:：]$/.test(lines[i]?.content.trim() ?? '') ? bare.slice(lines[i].start, lines[i].to) : ''; // 「媽：」這種開頭的稱呼，也說明了這篇在寫給誰
  const match = (searchOnly) => new Map(matchTopics(countOf, { searchOnly, inTitle: (cue) => title.includes(cue) }).filter((t) => !t.cues.every((c) => COMMON_CUE.has(c))).map((t) => [t.key, t]));
  // wide 多了地名這類（京都、關西 → 日本）：使用者本來就有這個標籤才用，不主動建議
  return { f, bare, weights, weightOf: (k) => (weights.get(k)?.score || 0) / max, topics: match(false), wide: match(true), hashtags, inTitle: (key) => title.includes(key), diary: diaryLike(src, f) };
}

export function scoreName(tag, seen) {
  const leaf = tag.split('/').filter(Boolean).pop() || tag, key = fold(leaf), found = [];
  const add = (score, why) => { if (score > 0) found.push({ score, why }); };
  if (seen.hashtags.some((h) => fold(h) === fold(tag) || fold(h) === key)) return { score: 1, why: '內文已經寫了這個標籤' };
  const info = seen.weights.get(key); // 只順口提到一次的不算這篇的主題
  if (key.length > 1 && (topicOf(key) ? seen.bare : seen.f).includes(key)) add((info?.spot >= 2 ? 0.6 : info?.freq > 1 ? 0.5 : 0.36) + 0.4 * seen.weightOf(key), info?.spot >= 2 ? `標題有「${leaf}」` : `內文提到「${leaf}」`);
  for (const s of synonymsOfFolded(key) || []) if (s.length > 1 && hasWord(seen, s)) add((seen.weights.get(s)?.freq > 1 || seen.weights.get(s)?.spot >= 2 ? 0.46 : 0.38) + 0.4 * seen.weightOf(s), `內文提到「${seen.weights.get(s)?.word || s}」，意思相近`);
  for (const [k, w] of seen.weights) {
    if (k.length < 2 || k === key || (k.includes(key) && !seen.bare.includes(k))) continue;
    if (key.length > 1 && k.includes(key)) add(0.48 + 0.4 * seen.weightOf(k), `和「${w.word}」有關`);
    else if (key.includes(k) && w.parts < 2) add(0.2 + 0.5 * seen.weightOf(k) * k.length / key.length, `和「${w.word}」有關`);
  }
  const hit = topicsFor(key).map((t) => seen.wide.get(t.key)).filter((t) => t && (seen.topics.has(t.key) || t.cues.length > 1)) /* 只提到「日文」不等於在講日本 */.sort((a, b) => b.score - a.score)[0];
  if (hit && hit.score > 0.38) add(0.08 + hit.score, `提到${hit.cues.slice(0, 3).map((c) => `「${seen.weights.get(c)?.word || c}」`).join('')}`);
  if (DIARY.has(key) && seen.diary) add(seen.diary, DIARY_WHY);
  if (!found.length) return { score: 0, why: '' };
  found.sort((a, b) => b.score - a.score);
  return { score: Math.min(1, found[0].score + (found.length > 1 ? 0.06 * Math.min(2, found.length - 1) : 0)) * (borrowed(key, seen) ? 0.6 : 1), why: found[0].why };
}
// 「牛頓運動定律」不是在講運動：除了名字本身沒有別的線索，而整篇明顯是另一個主題
function borrowed(key, seen) {
  const own = topicOf(key) && seen.wide.get(topicOf(key).key);
  return !!own && own.cues.every((c) => c === key) && [...seen.topics.values()].some((t) => t.key !== own.key && t.cues.length >= 3 && t.score > own.score);
}
const hasWord = (seen, s) => seen.weights.has(s) || (s.charCodeAt(0) >= 0x2e80 ? seen.f.includes(s) : new RegExp(`(?:^|[^a-z0-9])${s.replace(/[^a-z0-9 ]/g, '\\$&')}(?:[^a-z0-9]|$)`).test(seen.f));
const topicsFor = (key) => [key, ...(synonymsOfFolded(key) || [])].map(topicOf).filter(Boolean);

function newTags(src, seen) {
  const out = seen.hashtags.map((tag) => ({ tag, score: 1, isNew: true, why: '內文已經寫了這個標籤' })), people = new Set([...findPeople(src, parseLines(src)).keys()].map(fold));
  const topics = [...seen.topics.values()], shadowed = (t) => topics.some((s) => s.score > t.score && t.cues.every((c) => s.cues.includes(c))); // 「文法、單字」已經算在日文了，不要再說是英文
  if (seen.diary > 0.5 && !seen.topics.has('日记')) out.push({ tag: '日記', score: seen.diary, isNew: true, why: DIARY_WHY });
  for (const t of topics) if (t.score > 0.42 && !shadowed(t)) out.push({ tag: t.tag, score: 0.08 + t.score + (t.cues.length > 3 ? 0.1 : 0) + (seen.inTitle(t.key) ? 0.1 : 0), isNew: true, why: `提到${t.cues.slice(0, 3).map((c) => `「${seen.weights.get(c)?.word || c}」`).join('')}` });
  for (const { word, score } of keywords(src, { top: 8 })) {
    const k = fold(word), cls = wordClass(word), info = seen.weights.get(k);
    if (people.has(k) || DOC_TYPE.has(k) || LABELS.has(k) || ['v', 'a', 'abs', 'spot', 'person', 'body', 'n1'].includes(cls) || info?.cls === 'vp' || [...word].length > 12 || k.length < 2 || BAD_TAIL.test(k)) continue;
    // 只出現一次、也不在標題的詞，多半只是順口提到
    out.push({ tag: word, score: (info?.spot >= 2 ? 0.42 : info?.freq > 2 ? 0.34 : info?.freq > 1 ? 0.22 : 0) + 0.38 * score, isNew: true, why: info?.freq > 1 ? `出現 ${info.freq} 次` : '標題或開頭提到' });
  }
  return out.sort((a, b) => b.score - a.score);
}

const BAD_TAIL = /(?:内部|外部|之间|方面|期间|部分|情况|时候|过程|结果|以上|以下)$/; // 「公司內部」不是主題
// 「閱讀」和「讀書」、「日文」和「日文文法」不要同時出現
function sameIdea(a, b) {
  const x = fold(a.split('/').pop()), y = fold(b.split('/').pop());
  return x === y || !!synonymsOfFolded(x)?.has(y) || (Math.min(x.length, y.length) > 1 && (x.includes(y) || y.includes(x)));
}
