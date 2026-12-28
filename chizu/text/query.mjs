// 搜尋字串 → 查詢條件，以及每個詞要怎麼放寬（近義詞、上位詞、英文字尾、字首、少打一個字母）。
//
// 語法（可以混用，英文關鍵字也有中文寫法）：
//   "完全比對"（全形引號、「」也行）　-不要的詞　-"不要的片語"
//   tag:工作（或 #工作、標籤:工作，也包含子標籤 工作/專案）　kind:note（或 種類:筆記，可用逗號列好幾個）
//   after:2026-11、before:12/24、after:上週、after:7d（早於:、晚於:）。after 含當天，before 不含。
import { fold } from './hans.mjs';
import { tokens } from './seg.mjs';
import { classOfFolded, isStop } from './lexicon.mjs';
import { synonymsOfFolded, hasSynonym } from './synonyms.mjs';
import { topicOf } from './topics.mjs';
import { findDates, localDate, addDays, addMonths, weekday, makeDate, toNumber } from './when.mjs';
import { formOf } from './terms.mjs';

const KEY = { tag: 'tag', 标签: 'tag', kind: 'kind', type: 'kind', 种类: 'kind', 类型: 'kind', before: 'before', 早于: 'before', 之前: 'before', after: 'after', 晚于: 'after', 之后: 'after' };
const PART = new RegExp(`(-)?(?:(${Object.keys(KEY).join('|')})\\s?:\\s?|(#))?(?:"([^"]*)"|“([^”]*)”|「([^」]*)」|『([^』]*)』|([^\\s"“「『]+))`, 'g');
const KINDS = { 笔记: 'note', 待办: 'task', 任务: 'task', 日程: 'event', 行程: 'event', 事件: 'event', 活动: 'event', 专案: 'project', 项目: 'project', 便利贴: 'sticky', 便条: 'sticky', 白板: 'board', 画布: 'canvas', 收藏: 'collection', 收集箱: 'inbox', 收件匣: 'inbox', 附件: 'file', 档案: 'file' };

// → { words, chunks, exact, not, tags, notTags, kinds, notKinds, before, after, filtered, problems }，除了 problems 都是折疊後的文字
export function parseQuery(q, now) {
  const out = { words: [], chunks: [], exact: [], not: [], tags: [], notTags: [], kinds: [], notKinds: [], before: null, after: null, filtered: false, problems: [] };
  for (const m of fold(q).matchAll(PART)) {
    const quoted = m[4] ?? m[5] ?? m[6] ?? m[7], value = (quoted ?? m[8]).trim(), key = m[2] ? KEY[m[2]] : m[3] ? 'tag' : null;
    if (!value) continue;
    if (key) addFilter(out, key, value, !!m[1], now);
    else if (m[1]) out.not.push(value);
    else (quoted === undefined ? out.chunks : out.exact).push(value);
  }
  out.not = out.not.filter((v) => /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(v));
  out.filtered ||= out.not.length > 0;
  return out;
}

function addFilter(out, key, value, negated, now) {
  out.filtered = true;
  if (key === 'tag') { for (const v of value.split(/[,、]/)) if (v) (negated ? out.notTags : out.tags).push(v.replace(/^#/, '')); return; }
  if (key === 'kind') { for (const v of value.split(/[,、]/)) if (v) (negated ? out.notKinds : out.kinds).push(KINDS[v] || v); return; }
  const date = startOf(value, now);
  if (date) out[key] = date;
  else out.problems.push(`看不懂「${value}」是哪一天，這個條件沒有套用`);
}

// 「2026-11」「去年」「7d」「上週」→ 那段時間的第一天
function startOf(v, now) {
  let m;
  if ((m = /^(\d{4})(?:[-/.年](\d{1,2})月?)?(?:[-/.](\d{1,2}))?日?$/.exec(v))) return makeDate(+m[1], +(m[2] || 1), +(m[3] || 1));
  // 明確日期不依賴現在時間。毫秒時間戳沒有時區，與索引中的數字日期一致，按 UTC 換算。
  if (typeof now === 'number' || now instanceof Date) now = new Date(now).toJSON();
  if (!now || !Number.isFinite(Date.parse(now))) return null;
  const today = localDate(now), monday = addDays(today, 1 - weekday(today)), first = today.slice(0, 8) + '01', year = +today.slice(0, 4);
  if ((m = /^(\d{1,3})\s*([dwmy])$/.exec(v))) return { d: () => addDays(today, -m[1]), w: () => addDays(today, -7 * m[1]), m: () => addMonths(today, -m[1]), y: () => addMonths(today, -12 * m[1]) }[m[2]]();
  if ((m = /^(\d{1,3}|[一二两三四五六七八九十]{1,3})\s*(天|日|周|个?星期|个?礼拜|个?月|年)前?$/.exec(v)) && !/^[一二三四五六七八九十\d]+月$/.test(v)) { const n = toNumber(m[1]); return /月/.test(m[2]) ? addMonths(today, -n) : m[2] === '年' ? addMonths(today, -12 * n) : addDays(today, -n * (/周|星期|礼拜/.test(m[2]) ? 7 : 1)); }
  if ((m = /^(上上|上|这|本|下)个?(?:周|星期|礼拜)$/.exec(v)) || (m = /^(last|this|next) week$/.exec(v))) return addDays(monday, { 上上: -14, 上: -7, last: -7, 下: 7, next: 7 }[m[1]] || 0);
  if ((m = /^(上上|上|这|本|下)个?月$/.exec(v)) || (m = /^(last|this|next) month$/.exec(v))) return addMonths(first, { 上上: -2, 上: -1, last: -1, 下: 1, next: 1 }[m[1]] || 0);
  if ((m = /^(前|去|今|明)年$/.exec(v)) || (m = /^(last|this|next) year$/.exec(v))) return `${year + ({ 前: -2, 去: -1, last: -1, 明: 1, next: 1 }[m[1]] || 0)}-01-01`;
  if ((m = /^(\d{1,2}|[一二三四五六七八九十]{1,3})月$/.exec(v))) { const mm = toNumber(m[1]), d = makeDate(year, mm, 1); return d && d > today ? makeDate(year - 1, mm, 1) : d; } // 搜尋多半找過去的
  return findDates(v, now)[0]?.date || null;
}

// ---------- 每個詞怎麼放寬 ----------
export const VAGUE = new Set([...'清单 列表 纪录 记录 笔记 心得 计划 规划 企划 用品 相关 资料 内容 整理 大全 总整理 事情 东西 准备 list note notes log'.split(' ')]); // 說的是「哪一種文件」，不是在講什麼
const RANK = { w: 0.5, t: 0.4, 1: 0.6, s: 0.25, v: 0.85, a: 0.8 }; // 語意太泛的詞、時間、單字：有最好，沒有也不要扣太多分
const isHan = (s) => s.charCodeAt(0) >= 0x2e80;
const MAX_GROUPS = 16;

// → { groups:[{ word, rank, forms:[{ keys, text, weight, exact?, index }], cues:[] }], phrases:[form] }；ix 只用來查有哪些英文單字
export function buildGroups(query, ix) {
  const all = [], phrases = [], pairs = [], parts = [];
  for (let c = 0; c < query.chunks.length; c++) {
    const chunk = query.chunks[c], term = `${chunk} ${query.chunks[c + 1] ?? ''}`;
    if (!isHan(chunk) && hasSynonym(term)) { all.push(term); parts.push(chunk, query.chunks[++c]); continue; } // field trip 是校外教學，不是 trip
    const list = tokens(chunk).filter((t) => t.type !== 'punct' && t.type !== 'space');
    for (let i = 0; i < list.length; i++) {
      const t = list[i], next = list[i + 1], two = next && next.from === t.to ? fold(t.text + next.text) : '', known = two && (hasSynonym(two) || !!topicOf(two)), short = two && isHan(two) && Math.min(t.text.length, next.text.length) === 1;
      // 「修車」「種菜」「買房子」被切成一個字一個字時，合起來才是要找的東西；單字只當加分
      if (short && (known || (two.length === 2 && !isStop(t.text) && !isStop(next.text)))) { all.push(two); parts.push(fold(t.text), fold(next.text)); i++; continue; }
      all.push(...splitKnown(fold(t.text)));
      if (known) pairs.push(two);
    }
    if ((list.length > 1 || (list[0] && splitKnown(chunk).length > 1)) && chunk.length <= 40) phrases.push(formOf(chunk));
  }
  query.chunks.forEach((c, i) => { const two = `${c} ${query.chunks[i + 1] ?? ''}`; if (query.chunks[i + 1] && !isHan(c) && !isHan(query.chunks[i + 1])) phrases.push(formOf(two)); });
  const unique = [...new Set(all)], content = unique.filter((w) => !isStop(w)), words = (content.length ? content : unique).slice(0, MAX_GROUPS);
  query.words = words;
  const groups = words.map((w) => groupOf(w, ix)).filter(Boolean);
  for (const p of new Set(parts)) { const g = !words.includes(p) && !isStop(p) && groupOf(p, ix, true); if (g) groups.push({ ...g, rank: g.rank * 0.4, bonus: true }); }
  for (const p of new Set(pairs)) { const g = groupOf(p, ix); if (g) groups.push({ ...g, bonus: true }); } // 「購物清單」拆成兩個詞之後，還是要當成一件事找找看
  return { groups, phrases: phrases.filter(Boolean) };
}

// 「生日派對」這種兩個詞湊成的長詞，拆開來找才接得上各自的近義詞；整串相連的另外加分。
function splitKnown(word) {
  if (word.length < 4 || !isHan(word) || hasSynonym(word) || topicOf(word)) return [word];
  const whole = !!classOfFolded(word), known = (s) => s !== word && (hasSynonym(s) || (!whole && (classOfFolded(s) || 's') !== 's')), best = [[]]; // 詞庫裡的長詞（前端框架），兩半都有近義詞才拆
  for (let end = 2; end <= word.length; end++) for (let i = 0; i <= end - 2; i++) if (best[i] && known(word.slice(i, end)) && (!best[end] || best[i].length + 1 < best[end].length)) best[end] = [...best[i], word.slice(i, end)];
  return best[word.length] || [word];
}

// literal：只找這個詞本身，不找近義詞
function groupOf(word, ix, literal = false) {
  const exact = formOf(word);
  if (!exact) return null;
  const forms = [{ ...exact, exact: true, index: 0 }], seen = new Set([word]);
  if (literal) return { word, rank: isHan(word) && word.length === 1 ? 0.6 : 1, forms, cues: [] };
  const put = (text, weight) => { if (seen.has(text)) return; seen.add(text); const f = formOf(text, weight); if (f) forms.push(f); };
  const similar = synonymsOfFolded(word) || [];
  for (const s of similar) put(s, isHan(s) && s.length === 1 ? 0.4 : 0.74);                       // 單字近義詞（家、書）太容易誤中
  if (isHan(word)) for (const s of partsOf(word)) put(s, 0.3);
  else for (const [s, weight] of latinForms(word, ix)) put(s, weight);
  forms.forEach((f, i) => { f.index = i; });
  const topic = topicOf(word) || [...similar].map(topicOf).find(Boolean), cues = topic ? [...topic.cues].filter((c) => c.length > 1 && !seen.has(c)) : [];
  cues.members = !!topic?.searchOnly; // 「京都」一定是日本，「行程」不一定是旅行：前者看到一個就算數
  return { word, rank: VAGUE.has(word) ? 0.35 : RANK[classOfFolded(word)] ?? (isHan(word) && word.length === 1 ? 0.6 : 1), forms: forms.slice(0, 60), cues };
}

// 「牛肉麵」沒有就退一步找「牛肉」；詞庫認不得的長詞退回相鄰兩字。
function partsOf(word) {
  if (word.length < 3) return [];
  const known = [], pairs = [];
  for (let i = 0; i + 2 <= word.length; i++) {
    pairs.push(word.substr(i, 2));
    for (let len = word.length - 1; len >= 2; len--) { const s = word.substr(i, len), cls = s.length === len && classOfFolded(s); if (cls && cls !== 's' && cls !== 'w') { known.push(s); break; } }
  }
  return known.length ? known : pairs;
}

const ENDINGS = ['s', 'es', 'ed', 'd', 'ing', 'er', 'ly'];
// 英文：單複數與動詞變化 → 字首（還在打字）→ 都沒有才猜是打錯一個字母
function latinForms(word, ix) {
  const out = [], has = (w) => w.length > 1 && w !== word && ix.vocab.has(w);
  if (/^[a-z]{2,}$/.test(word)) {
    for (const e of ENDINGS) { if (has(word + e)) out.push([word + e, 0.9]); if (word.endsWith(e) && word.length - e.length > 2 && has(word.slice(0, -e.length))) out.push([word.slice(0, -e.length), 0.9]); }
    for (const w of [word.replace(/ies$/, 'y'), word.replace(/y$/, 'ies'), word.replace(/ing$/, 'e'), word.replace(/e$/, 'ing'), word.replace(/([a-z])\1ing$/, '$1')]) if (has(w)) out.push([w, 0.9]);
  }
  if (word.length >= (/^\d+$/.test(word) ? 3 : 1)) {
    const more = [];
    for (const [w, n] of ix.vocab) if (w.length > word.length && w.startsWith(word)) more.push([w, n]);
    for (const [w] of more.sort((a, b) => b[1] - a[1] || a[0].length - b[0].length).slice(0, 12)) out.push([w, 0.5 + 0.35 * word.length / w.length]);
  }
  if (!out.length && word.length >= 4 && !ix.vocab.has(word) && !/\d/.test(word)) for (const w of ix.vocab.keys()) if (oneEditApart(word, w)) { out.push([w, 0.6]); if (out.length >= 8) break; }
  return out;
}

// 差一個字母：多打、少打、打錯，或相鄰兩個打反
export function oneEditApart(a, b) {
  const d = a.length - b.length;
  if (d > 1 || d < -1 || a === b) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (d === 1) return a.slice(i + 1) === b.slice(i);
  if (d === -1) return a.slice(i) === b.slice(i + 1);
  return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}
