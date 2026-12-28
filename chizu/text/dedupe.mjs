// 找重複：同一份存了兩次、匯入兩遍、改了幾個字的副本，以及「同一件事寫了兩次、寫法不同」的筆記。
//
//   simhash(text)                    → 16 個十六進位字元（64 位元）；內容差一點，指紋就只差幾個位元
//   hamming(h1, h2)                  → 相差幾個位元（0–64）
//   duplicates(items, { threshold }) → [{ ids, score, type, why }]，分數高的在前
//     items：[{ id, title?, text, tags?, time? }]，text 也可以直接給字串陣列（id 就是索引）
//     type：'copy'＝幾乎一樣（可以放心合併）　'same'＝同一件事兩種寫法（建議合併，讓人看過再決定）
//     threshold：'copy' 至少要多像，預設 0.85；'same' 的門檻固定，因為兩種分數的意義不同
import { fold } from './hans.mjs';
import { tokens } from './seg.mjs';
import { isStop } from './lexicon.mjs';
import { parseLines, isListKind, plain } from './lines.mjs';
import { synonymsOfFolded } from './synonyms.mjs';
import { VAGUE } from './query.mjs';
import { findDates } from './when.mjs';

// ---------- 指紋 ----------
// 32 位元 FNV-1a 跑兩個種子湊成 64 位元，不用 BigInt（手機上慢很多）
function hash32(s, seed) {
  let h = seed;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

const compact = (text) => fold(text).replace(/[^\p{L}\p{N}\p{Extended_Pictographic}]+/gu, '');

export function simhash(text) {
  const s = compact(String(text ?? '')), votes = new Int32Array(64), n = 3;
  const add = (g) => { const hi = hash32(g, 0x811c9dc5), lo = hash32(g, 0x7ee3623b); for (let i = 0; i < 32; i++) { votes[i] += (hi >>> i) & 1 ? 1 : -1; votes[32 + i] += (lo >>> i) & 1 ? 1 : -1; } };
  if (!s) return '0'.repeat(16);
  for (let i = 0; i <= Math.max(0, s.length - n); i++) add(s.substr(i, n));
  const part = (at) => { let v = 0; for (let i = 0; i < 32; i++) if (votes[at + i] > 0) v |= 1 << i; return (v >>> 0).toString(16).padStart(8, '0'); };
  return part(0) + part(32);
}

const bits = (v) => { let n = 0; for (let x = v >>> 0; x; x &= x - 1) n++; return n; };
export const hamming = (a, b) => bits(parseInt(a.slice(0, 8), 16) ^ parseInt(b.slice(0, 8), 16)) + bits(parseInt(a.slice(8), 16) ^ parseInt(b.slice(8), 16));

// ---------- 幾乎一樣 ----------
const SHINGLE = 4, MIN_COPY = 8; // 太短的（「買牛奶」「待辦」）重複很正常，要一字不差才算

// 相同的四字片段共用一份資料，逐字比對時以原文為準，不只看雜湊值。
const BANDS = 16, ENOUGH_BANDS = 3;
// 每個位置取最小值作為代表，先篩選可能相似的文件再逐字比對。
function sketch(s, index, parts) {
  const min = new Uint32Array(BANDS).fill(0xffffffff);
  for (let p = 0; p <= s.length - SHINGLE; p++) {
    const g = s.slice(p, p + SHINGLE);
    let rec = index.get(g);
    if (!rec) {
      rec = { a: hash32(g, 0x811c9dc5), b: hash32(g, 0x7ee3623b) | 1, last: null };
      index.set(g, rec);
    }
    if (rec.last === parts) continue;
    rec.last = parts;
    parts.push(rec);
    for (let i = 0; i < BANDS; i++) {
      const h = (rec.a + Math.imul(i, rec.b)) >>> 0;
      if (h < min[i]) min[i] = h;
    }
  }
  return min;
}

// 兩份文件的相似度：長度差很多時看「短的有多少在長的裡面」，抓得到「後來又補了一段」的舊版本
function copyScore(a, b, threshold) {
  const small = Math.min(a.length, b.length), total = a.length + b.length;
  const need = Math.floor(threshold * total / 2);
  // 就算餘下的片段全都相同，也不會達到相似度或收錄比例時，可以提早結束。
  const limit = a.length - (small >= 30 ? Math.min(need, Math.floor(0.95 * small)) : need);
  let miss = 0;
  for (const part of a) if (part.last !== b && ++miss > limit) return 0;
  const both = a.length - miss, same = 2 * both / total;
  return both / small >= 0.95 && small >= 30 ? Math.max(same, 0.86 + 0.1 * same) : same;
}

// ---------- 同一件事 ----------
const NOT_TOPICAL = new Set(['w', 's', '1', 'v', 'a', 't']);
// 近義詞換成同一個代表（開會、會議、meeting → 同一個），兩種寫法才比得起來
function conceptOf(key, { concepts, terms }) {
  if (concepts.has(key)) return concepts.get(key);
  const same = synonymsOfFolded(key), root = same ? [key, ...same].sort()[0] : key;
  if (!terms.has(root)) terms.set(root, { count: 0, idf: 0, seen: null });
  const term = terms.get(root);
  concepts.set(key, term);
  return term;
}

// 匯入多個版本時，標題、段落或表格的列經常相同。斷詞不跨行，只在這次比對重用短行的結果。
function lineProfile(line, cache) {
  const { lines, cutsByRun } = cache;
  if (lines.has(line)) return lines.get(line);
  const words = [], facts = [];
  for (const t of tokens(line, { cutsByRun })) {
    if (t.type === 'num') {
      const key = fold(t.text);
      if (key.length > 2 && /^\d[\d,.]*$/.test(key)) facts.push(key.replace(/,/g, ''));
    } else if (t.text.length >= 2 && (t.type === 'word' || t.type === 'latin' || t.type === 'tag') && !isStop(t.text)) {
      const key = fold(t.text);
      if (!VAGUE.has(key)) words.push({ term: conceptOf(key, cache), weight: NOT_TOPICAL.has(t.cls) ? 0.35 : 1 });
    }
  }
  const result = { words, facts };
  if (line.length <= 240 && lines.size < 2048) lines.set(line, result);
  return result;
}

function profile(item, cache) {
  const out = new Map(), facts = new Set(), title = titleOf(item);
  for (const [text, w] of [[title, 2.5], [item.text, 1]]) for (const line of text.split('\n')) {
    if (!line) continue;
    const part = lineProfile(line, cache);
    for (const f of part.facts) facts.add(f);
    for (const { term, weight } of part.words) out.set(term, (out.get(term) || 0) + w * weight);
  }
  for (const term of out.keys()) term.count++;
  // 「明天下午三點」和「明天 15:00」要當成同一個時間；相對日期以那份筆記的時間為準
  for (const d of findDates(`${title}\n${item.text}`, item.time || '2000-01-01T00:00:00+08:00')) facts.add(d.time ? `${d.date}T${d.time}` : d.date);
  return { words: out, facts, title: compact(title) };
}
function titleOf(item) {
  if (item.title) return item.title;
  const line = parseLines(item.text).find((l) => l.kind !== 'blank' && l.kind !== 'meta');
  return line && !isListKind(line.kind) && line.content.length <= 40 ? plain(line.content) : '';
}

function cosine(a, b) {
  const first = a.vec.length < b.vec.length, small = first ? a.vec : b.vec, big = first ? b.words : a.words;
  let dot = 0, shared = 0;
  for (let i = 0; i < small.length; i += 2) {
    const o = big.get(small[i]);
    if (o) { dot += small[i + 1] * o; shared++; }
  }
  return { cos: dot / (a.norm * b.norm), shared };
}

// 日期、金額、時間對得上，是「同一件事」的有力證據；都有寫卻完全對不上就多半是不同次（11 月帳單、12 月帳單）。
function factScore(a, b) {
  if (!a.size || !b.size) return 0;
  let both = 0;
  for (const f of a) if (b.has(f)) { both++; if (f.includes('T')) return 0.25; } // 連幾點都一樣
  return both ? 0.12 * Math.min(1, both / Math.min(a.size, b.size) + 0.3) : -0.12;
}

const SAME_AT = 0.52;

// ---------- 對外 ----------
export function duplicates(items, { threshold = 0.85 } = {}) {
  const docs = [];
  let i = 0;
  for (const item of items || []) {
    const d = typeof item === 'string' ? { id: i, title: '', text: item } : { id: item.id ?? i, title: String(item.title ?? ''), text: String(item.text ?? ''), time: item.time };
    i++;
    // 有些匯入方式也把標題寫進第一行，比對時不要算兩次。
    const body = compact(d.text), title = compact(d.title);
    d.key = !title || body.startsWith(title) ? body : title + body;
    // 合併時才完整的字元（UTF-16 代理對）仍沿用原來的過濾方式。
    if (d.key || (d.title && d.text && compact(d.title + d.text))) docs.push(d);
  }
  if (docs.length < 2) return [];
  // 重複匯進同一篇筆記時，不必再對每份副本進行斷詞和語意比對。
  if (docs.every((d) => d.key === docs[0].key)) return [{ ids: docs.map((d) => d.id), score: 1, type: 'copy', why: WHY.copy }];
  return groupPairs(docs, copyPairs(docs, threshold).concat(samePairs(docs)));
}

function alike(a, b) {
  let n = 0;
  for (let i = 0; i < BANDS; i++) if (a[i] === b[i] && ++n >= ENOUGH_BANDS) return true;
  return false;
}

function copyPairs(docs, threshold) {
  const out = [], sets = [], sketches = [], buckets = new Map(), exact = new Map(), index = new Map();
  docs.forEach((d, i) => {
    const s = d.key;
    if (exact.has(s)) { out.push([exact.get(s), i, 1, 'copy']); return; }
    exact.set(s, i);
    if (s.length < MIN_COPY) return;
    sets[i] = [];
    sketches[i] = sketch(s, index, sets[i]);
    sketches[i].forEach((h, band) => { const k = band * 4294967296 + h; if (buckets.has(k)) buckets.get(k).push(i); else buckets.set(k, [i]); });
  });
  const seen = new Set();
  let marked;
  index.clear();
  for (const list of buckets.values()) for (let x = 1; x < list.length; x++) for (let y = Math.max(0, x - 40); y < x; y++) {
    const i = list[y], j = list[x], k = i * docs.length + j;
    if (seen.has(k)) continue;
    seen.add(k);
    if (!alike(sketches[i], sketches[j])) continue;
    // 同一個 j 會和前面多篇比較，只標一次它有哪些片段。
    if (marked !== sets[j]) {
      marked = sets[j];
      for (const part of marked) part.last = marked;
    }
    const score = copyScore(sets[i], marked, threshold);
    // 同一個範本填了不同數字（每月帳單、每天的習慣紀錄）要分開。收錄比例加分後最高 0.96，仍低於 0.985。
    if (score >= threshold && !(score < 0.985 && onlyNumbersDiffer(docs[i], docs[j]))) out.push([i, j, Math.min(0.999, score), 'copy']);
  }
  return out;
}
const bare = (s) => s.replace(/[\d一二三四五六七八九十]+/g, '0');
const onlyNumbersDiffer = (a, b) => a.key !== b.key && (a.bare ??= bare(a.key)) === (b.bare ??= bare(b.key));

function samePairs(docs) {
  const cache = { lines: new Map(), concepts: new Map(), terms: new Map(), cutsByRun: new Map() };
  const n = docs.length, list = docs.map(item => profile(item, cache)), out = [], dot = new Float64Array(n);
  const common = Math.min(50, Math.max(6, n * 0.05)); // 太多份都有的詞不拿來找對象，幾千份也不必兩兩全比
  for (const term of cache.terms.values()) {
    term.idf = Math.log(1 + (n + 2) / term.count);
    if (term.count >= 2 && term.count <= common) term.seen = [];
  }
  list.forEach((p, i) => {
    let sum = 0;
    const near = [];
    // 小的向量循序走訪，大的用原來的 Map 查詢，保持各詞的加總順序。
    p.vec = [];
    for (const [term, v] of p.words) {
      const w = (1 + Math.log(Math.max(1, v)) + Math.min(0, v - 1)) * term.idf, seen = term.seen;
      p.words.set(term, w); p.vec.push(term, w); sum += w * w;
      if (!seen) continue;
      // 交錯儲存文件編號和權重，避免每次遇到這個詞都重建一批配對。
      for (let m = 0; m < seen.length; m += 2) {
        const j = seen[m];
        if (!dot[j]) near.push(j);
        dot[j] += w * seen[m + 1];
      }
      seen.push(i, w);
    }
    p.norm = Math.sqrt(sum) || 1;
    for (const j of near) { if (dot[j] / p.norm / list[j].norm > 0.15) check(j, i); dot[j] = 0; }
  });
  function check(i, j) {
    const a = list[i], b = list[j], { cos, shared } = cosine(a, b), sameTitle = a.title.length > 3 && a.title === b.title;
    if (shared < 3 && !sameTitle) return;
    const score = cos + factScore(a.facts, b.facts) + (sameTitle ? 0.1 : 0) - (Math.min(a.words.size, b.words.size) < 5 ? 0.2 : 0);
    if (score >= SAME_AT && !onlyNumbersDiffer(docs[i], docs[j])) out.push([i, j, Math.min(0.99, score), 'same']);
  }
  return out;
}

const WHY = { copy: '內容幾乎一樣', same: '看起來在寫同一件事' };

// 兩兩相連的併成一組：先合副本，再看「同一件事」；副本會和它的正本一起列進去。
function groupPairs(docs, pairs) {
  const group = docs.map((_, i) => [i]), score = new Map(), linked = new Set(pairs.map(([i, j]) => i * docs.length + j)), isLinked = (i, j) => linked.has(Math.min(i, j) * docs.length + Math.max(i, j));
  const out = [];
  for (const type of ['copy', 'same']) {
    const heads = new Set();
    for (const [i, j, s] of pairs.filter((x) => x[3] === type).sort((x, y) => y[2] - x[2])) {
      const a = group[i], b = group[j];
      if (a === b) continue;
      // 甲像乙、乙像丙，不代表甲丙在寫同一件事；要兩兩都像才放在一起
      if (type === 'same' && !a.every((x) => b.every((y) => isLinked(x, y)))) continue;
      // 將小組併入大組，只在輸出時排序，避免完整匯入多次後反覆複製同一組。
      const all = a.length >= b.length ? a : b, part = all === a ? b : a;
      score.set(all, Math.min(s, score.get(a) ?? 1, score.get(b) ?? 1));
      score.delete(part);
      for (const x of part) { group[x] = all; all.push(x); }
      heads.delete(a); heads.delete(b); heads.add(all);
    }
    for (const g of heads) out.push({ ids: g.sort((x, y) => x - y).map((i) => docs[i].id), score: Math.round(score.get(g) * 1000) / 1000, type, why: WHY[type] });
  }
  return out.sort((x, y) => y.score - x.score);
}
