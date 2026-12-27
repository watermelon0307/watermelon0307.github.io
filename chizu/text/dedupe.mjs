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

const shingles = (s) => { const out = new Set(); for (let i = 0; i <= s.length - SHINGLE; i++) out.add(s.substr(i, SHINGLE)); return out; };

// 用排序過的雜湊取最小的幾個當代表（MinHash），相同代表越多的越值得逐字比。
const BANDS = 16, ENOUGH_BANDS = 3;
function sketch(set) {
  const min = new Uint32Array(BANDS).fill(0xffffffff);
  for (const g of set) { const a = hash32(g, 0x811c9dc5), b = hash32(g, 0x7ee3623b) | 1; for (let i = 0; i < BANDS; i++) { const h = (a + Math.imul(i, b)) >>> 0; if (h < min[i]) min[i] = h; } }
  return min;
}

// 兩份文件的相似度：長度差很多時看「短的有多少在長的裡面」，抓得到「後來又補了一段」的舊版本
function overlap(a, b) {
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  let both = 0;
  for (const g of small) if (big.has(g)) both++;
  const jaccard = both / (a.size + b.size - both), inside = both / small.size;
  return { same: 2 * both / (a.size + b.size), jaccard, inside };
}

// ---------- 同一件事 ----------
const NOT_TOPICAL = new Set(['w', 's', '1', 'v', 'a', 't']);
const CONCEPT = new Map();
// 近義詞換成同一個代表（開會、會議、meeting → 同一個），兩種寫法才比得起來
function conceptOf(key) {
  if (!CONCEPT.has(key)) { const same = synonymsOfFolded(key); CONCEPT.set(key, same ? [key, ...same].sort()[0] : key); }
  return CONCEPT.get(key);
}

function profile(item, cutsByRun) {
  const out = new Map(), facts = new Set(), title = titleOf(item);
  for (const [text, w] of [[title, 2.5], [item.text, 1]]) for (const t of tokens(text, { cutsByRun })) {
    const key = fold(t.text);
    if (t.type === 'num' && /^\d[\d,.]*$/.test(key) && key.length > 2) facts.add(key.replace(/,/g, ''));
    if (key.length < 2 || !['word', 'latin', 'tag'].includes(t.type) || isStop(t.text) || VAGUE.has(key)) continue;
    const weight = NOT_TOPICAL.has(t.cls) ? 0.35 : 1, k = conceptOf(key);
    out.set(k, (out.get(k) || 0) + w * weight);
  }
  for (const [k, v] of out) out.set(k, 1 + Math.log(Math.max(1, v)) + Math.min(0, v - 1));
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
  const [small, big] = a.vec.size < b.vec.size ? [a.vec, b.vec] : [b.vec, a.vec];
  let dot = 0, shared = 0;
  for (const [k, v] of small) { const o = big.get(k); if (o) { dot += v * o; shared++; } }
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
  const docs = [...(items || [])].map((x, i) => (typeof x === 'string' ? { id: i, title: '', text: x } : { id: x.id ?? i, title: String(x.title ?? ''), text: String(x.text ?? ''), time: x.time })).filter((d) => compact(d.title + d.text));
  const pairs = [...copyPairs(docs, threshold), ...samePairs(docs)];
  return groupPairs(docs, pairs);
}

function copyPairs(docs, threshold) {
  const out = [], sets = [], sketches = [], buckets = new Map(), exact = new Map(), alike = (a, b) => { let n = 0; for (let i = 0; i < BANDS; i++) if (a[i] === b[i]) n++; return n >= ENOUGH_BANDS; };
  docs.forEach((d, i) => {
    // 標題有寫進內文第一行的匯入方式很常見，比對時不重複算
    const body = compact(d.text), title = compact(d.title), s = !title || body.startsWith(title) ? body || title : title + body;
    d.key = s;
    if (exact.has(s)) { out.push([exact.get(s), i, 1, 'copy']); return; }
    exact.set(s, i);
    if (s.length < MIN_COPY) return;
    sets[i] = shingles(s);
    sketches[i] = sketch(sets[i]);
    sketches[i].forEach((h, band) => { const k = band * 4294967296 + h; if (buckets.has(k)) buckets.get(k).push(i); else buckets.set(k, [i]); });
  });
  const seen = new Set();
  for (const list of buckets.values()) for (let x = 1; x < list.length; x++) for (let y = Math.max(0, x - 40); y < x; y++) {
    const [i, j] = [list[y], list[x]], k = i * docs.length + j;
    if (seen.has(k)) continue;
    seen.add(k);
    if (!alike(sketches[i], sketches[j])) continue;
    const o = overlap(sets[i], sets[j]), score = Math.max(o.same, o.inside >= 0.95 && Math.min(sets[i].size, sets[j].size) >= 30 ? 0.86 + 0.1 * o.same : 0);
    // 只差在數字的不是副本，是同一個範本填了不同內容（每月帳單、每天的習慣紀錄）
    if (score >= threshold && !(o.same < 0.985 && onlyNumbersDiffer(docs[i].key, docs[j].key))) out.push([i, j, Math.min(0.999, score), 'copy']);
  }
  return out;
}
const bare = (s) => s.replace(/[\d一二三四五六七八九十]+/g, '0');
const onlyNumbersDiffer = (a, b) => a !== b && bare(a) === bare(b);

function samePairs(docs) {
  const cutsByRun = new Map();
  const n = docs.length, list = docs.map(item => profile(item, cutsByRun)), df = new Map(), where = new Map(), out = [], dot = new Float64Array(n);
  for (const p of list) for (const k of p.words.keys()) df.set(k, (df.get(k) || 0) + 1);
  const common = Math.min(50, Math.max(6, n * 0.05)); // 太多份都有的詞不拿來找對象，幾千份也不必兩兩全比
  list.forEach((p, i) => {
    let sum = 0;
    p.vec = new Map();
    for (const [k, v] of p.words) { const w = v * Math.log(1 + (n + 2) / df.get(k)); p.vec.set(k, w); sum += w * w; }
    p.norm = Math.sqrt(sum) || 1;
    const near = [];
    for (const [k, w] of p.vec) {
      if (df.get(k) > common || df.get(k) < 2) continue;
      const seen = where.get(k);
      if (seen) for (const [j, v] of seen) { if (!dot[j]) near.push(j); dot[j] += w * v; }
      if (seen) seen.push([i, w]); else where.set(k, [[i, w]]);
    }
    for (const j of near) { if (dot[j] / p.norm / list[j].norm > 0.15) check(j, i); dot[j] = 0; }
  });
  function check(i, j) {
    const a = list[i], b = list[j], { cos, shared } = cosine(a, b), sameTitle = a.title.length > 3 && a.title === b.title;
    if (shared < 3 && !sameTitle) return;
    const score = cos + factScore(a.facts, b.facts) + (sameTitle ? 0.1 : 0) - (Math.min(a.vec.size, b.vec.size) < 5 ? 0.2 : 0);
    if (score >= SAME_AT && !onlyNumbersDiffer(docs[i].key, docs[j].key)) out.push([i, j, Math.min(0.99, score), 'same']);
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
      const all = [...a, ...b].sort((x, y) => x - y);
      score.set(all, Math.min(s, score.get(a) ?? 1, score.get(b) ?? 1));
      for (const x of all) group[x] = all;
      heads.delete(a); heads.delete(b); heads.add(all);
    }
    for (const g of heads) out.push({ ids: g.map((i) => docs[i].id), score: Math.round(score.get(g) * 1000) / 1000, type, why: WHY[type] });
  }
  return out.sort((x, y) => y.score - x.score);
}
