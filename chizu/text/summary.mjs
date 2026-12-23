// 抽取式摘要：挑原文裡最能代表全文的句子，照原本的次序排，不改寫、不編造，每一句都能點回原文。
//
//   summarize(text, { mode, max }) → { text, points, sourceSpans, needed, reason }
//     mode：'short'  一兩句話（預設最多 90 字）
//           'detail' 一小段（預設約全文三成，最多 320 字）
//           'points' 條列重點（預設最多 5 條）
//     max：short、detail 是字數上限，points 是條數上限
//     points 和 sourceSpans 一一對應，span 是 [起, 迄]
//     needed：false＝不需要摘要（太短、是清單、只有程式碼），reason 說明原因；text 仍會給可以直接顯示的內容
import { fold } from './hans.mjs';
import { tokens, sentenceSpans, language } from './seg.mjs';
import { parseLines, isListKind, plain } from './lines.mjs';
import { termWeights, looksLikeTitle } from './keywords.mjs';

const SHORT_TEXT = 80; // 字；一眼看完的東西不必摘要
const width = (s) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x2e80 ? 0.5 : 1), 0);

export function summarize(text, { mode = 'short', max } = {}) {
  const src = String(text ?? ''), lines = parseLines(src), en = !['zh-Hant', 'zh-Hans', 'ja'].includes(language(src)), all = candidates(src, lines), skip = whyNot(src, lines, all);
  if (skip) return { ...skip, needed: false };
  const scored = scoreAll(src, lines, all), picked = pick(scored, mode, limits(mode, max, all)).sort((a, b) => a.from - b.from), points = picked.map((s) => (mode === 'points' ? asPoint(s.text) : s.text));
  return { text: mode === 'points' ? points.join('\n') : join(points, en), points, sourceSpans: picked.map((s) => [s.from, s.to]), needed: true, reason: '' };
}

// ---------- 要不要摘要 ----------
function whyNot(src, lines, all) {
  const body = lines.filter((l) => !['blank', 'meta', 'rule', 'tablerule'].includes(l.kind)), none = { text: '', points: [], sourceSpans: [] };
  if (!body.length) return { ...none, reason: '還沒有內容' };
  if (body.every((l) => l.kind === 'code')) return { ...none, reason: '這是程式碼，摘要幫不上忙' };
  const rest = body.filter((l) => l.kind !== 'heading' && !(l === body[0] && looksLikeTitle(l, lines, lines.indexOf(l)))), items = rest.filter((l) => isItem(l) && !FIELD.test(plain(l.content))), prose = rest.filter((l) => /[。！？!?]/.test(l.content) || width(plain(l.content)) > 24), whole = () => ({ points: all.map((s) => s.text), sourceSpans: all.map((s) => [s.from, s.to]) });
  if (items.length > 2 && items.length >= rest.length * 0.7 && prose.length < 3) return { ...whole(), text: listLine(items), reason: '這是一份清單，逐項看比較清楚' };
  if (body.filter((l) => l.kind === 'table').length > body.length * 0.7) return { ...none, text: '', reason: '這是一張表格，直接看表格比較清楚' };
  if (!all.length) return { ...none, reason: '沒有可以摘要的句子' }; // 只有標題或一堆符號
  const size = width(body.map((l) => plain(l.content)).join(''));
  if (size <= SHORT_TEXT || all.length < 3) return { ...whole(), text: size <= SHORT_TEXT * 3 ? all.map((s) => s.text).join('\n') : all[0].text, reason: '內容不長，直接看就好' };
  return null;
}
// 清單的一項：核取方塊、短的條列，或一行只有幾個字、沒有句號
function isItem(l) {
  const w = width(plain(l.content));
  if (l.kind === 'todo') return true;
  return (isListKind(l.kind) ? w <= 24 : l.kind === 'text' && w <= 16) && !/[。！？!?]|[，,].*[，,]/.test(l.content);
}
function listLine(items) {
  const done = items.filter((l) => l.checked).length, todo = items.filter((l) => l.kind === 'todo').length, names = items.slice(0, 3).map((l) => plain(l.content).replace(/[。；;，,]$/, ''));
  return `共 ${items.length} 項${todo ? `，完成 ${done} 項` : ''}：${names.join('、')}${items.length > 3 ? '…' : ''}`;
}

// ---------- 候選句 ----------
// 標題行不算候選（摘要通常就放在標題下面）；欄位行（時間：、出席：）也不算。
const FIELD = /^(?:時間|日期|地點|出席者?|與會者?|列席|主席|主持人?|記錄人?|紀錄人?|作者|來源|出處|材料|份量|人數|标签|標籤|时间|地点|出席|与会者?|主持人?|记录人?|材料|作者|来源|date|time|location|attendees|from|to|cc|tags?)\s*[:：]/i;
const GREETING = /^(?:hi|hello|dear|hey)\b.{0,30}$|^(?:thanks|thank you|best|regards|cheers|sincerely)\b.{0,40}$|^(?:親愛的|您好|你好|大家好|亲爱的).{0,12}$|^(?:謝謝|感謝|祝好|敬上|谢谢).{0,10}$/i;
function candidates(src, lines) {
  const first = lines.findIndex((l) => l.kind !== 'blank' && l.kind !== 'meta'), titled = looksLikeTitle(lines[first], lines, first), out = [];
  let section = 0, weighty = false;
  for (const s of sentenceSpans(src, lines)) {
    const l = lines[s.line];
    if (l.kind === 'heading') { section++; weighty = WEIGHTY.test(l.content); continue; }
    if (titled && s.line === first) continue;
    const clean = plain(s.text);
    if (!clean || width(clean) < 2) continue;
    // 「決議：」「待辦：」這種只有冒號的行是小標，底下的內容才是重點
    if (l.kind === 'text' && /[：:]$/.test(clean) && width(clean) <= 14) { section++; weighty = WEIGHTY.test(clean); continue; }
    out.push({ ...s, text: clean, raw: s.text, section, weighty, field: FIELD.test(clean), start: s.from === l.start, item: isListKind(l.kind) });
  }
  const real = out.filter((s) => !s.field);
  return real.length > 2 ? real : out;
}
const WEIGHTY = /決議|决议|結論|结论|重點|重点|決定|决定|下一步|總結|总结|摘要|decision|conclusion|summary|next step|takeaway/i; // 這種小標底下的，寫的人自己就認為重要

// ---------- 給分 ----------
const CUE = /(?:重點|关键|關鍵|核心|結論|结论|總之|总之|總結|总结|因此|所以|也就是說|換句話說|最重要|主要|決議|决议|決定|决定|必須|必须|一定要|務必|务必|記得|记得|預計|预计|最大的?|目標|目标|原因是|導致|导致|顯示|显示|發現|发现|建議|建议|做法|意思是|提醒|截止|宣布|最常見|最常见|錯誤|错误|注意|千萬|千万|不要|避免|改成|改為|改为|取消|否則|否则|就直接|\bkey\b|\bimportant|\btherefore|\bconclu|\bin short|\bdecided|\bresult|\bgoal|\bmust\b|\bdeadline|\blaunch)/i;
const WEAK_START = /^(?:例如|比如|譬如|像是|另外|還有|而且|此外|不過|但是|可是|然後|對了|順帶一提|他說|她說|他们|他們|這樣|那樣|它|也|還|例如|for example|also|and|but|e\.g\.)/i;
const MAX_RANKED = 400;

function scoreAll(src, lines, all) {
  const weights = termWeights(src), max = Math.max(1e-9, ...[...weights.values()].map((w) => w.score));
  for (const s of all) {
    s.words = new Map();
    for (const t of tokens(s.text)) { const k = fold(t.text), w = weights.get(k); if (w) s.words.set(k, w.score / max); }
    s.size = width(s.text);
  }
  const rank = centrality(all.length > MAX_RANKED ? [...all].sort((a, b) => sum(b.words) - sum(a.words)).slice(0, MAX_RANKED) : all), last = all.length - 1;
  const seenSection = new Set();
  all.forEach((s, i) => {
    const info = sum(s.words) / Math.sqrt(4 + s.words.size), opener = !seenSection.has(s.section);
    seenSection.add(s.section);
    s.score = 0.6 * info + 0.9 * (rank.get(s) || 0) + 0.3 * (1 - i / all.length)
      + (i === 0 ? 0.55 : opener ? 0.22 : s.start && !s.item ? 0.12 : 0) + (i === last && last > 4 ? 0.08 : 0)
      + (s.weighty ? 0.35 : 0) + (CUE.test(s.text) ? 0.28 : 0) + (/\d/.test(s.text) ? 0.08 : 0)
      - (WEAK_START.test(s.text) ? 0.22 : 0) - (/[？?]$/.test(s.text) ? 0.3 : 0) - (/^[（(「“"]/.test(s.text) ? 0.12 : 0)
      - (s.size < 8 ? 0.45 : 0) - (s.field ? 0.7 : 0) - (GREETING.test(s.text) ? 1.5 : 0);
  });
  return all;
}
const sum = (m) => { let n = 0; for (const v of m.values()) n += v; return n; };

// 和越多句子共用重點詞的句子越「中心」（TextRank）。→ Map(句子 → 0–1)
function centrality(list) {
  const n = list.length, where = new Map(), edges = list.map(() => new Map());
  list.forEach((s, i) => { for (const k of s.words.keys()) if (where.has(k)) where.get(k).push(i); else where.set(k, [i]); });
  for (const [k, at] of where) {
    if (at.length < 2 || at.length > n * 0.8 + 2) continue;
    for (let x = 0; x < at.length; x++) for (let y = x + 1; y < at.length; y++) {
      const a = at[x], b = at[y], w = (list[a].words.get(k) + list[b].words.get(k)) / 2 / (Math.log(3 + list[a].words.size) + Math.log(3 + list[b].words.size));
      edges[a].set(b, (edges[a].get(b) || 0) + w);
      edges[b].set(a, (edges[b].get(a) || 0) + w);
    }
  }
  const total = edges.map((e) => sum(e));
  let rank = new Float64Array(n).fill(1);
  for (let step = 0; step < 25; step++) {
    const next = new Float64Array(n).fill(0.15);
    for (let a = 0; a < n; a++) if (total[a]) for (const [b, w] of edges[a]) next[b] += 0.85 * rank[a] * w / total[a];
    rank = next;
  }
  const top = Math.max(1e-9, ...rank);
  return new Map(list.map((s, i) => [s, rank[i] / top]));
}

// ---------- 挑句子 ----------
function limits(mode, max, all) {
  const total = all.reduce((n, s) => n + s.size, 0);
  if (mode === 'points') return { count: Math.max(1, Math.floor(max || Math.min(5, Math.max(3, Math.round(all.length / 3))))), chars: Infinity };
  if (mode === 'detail') return { count: 12, chars: max || Math.min(320, Math.max(120, total * 0.32)) };
  return { count: max && max > 120 ? 4 : 2, chars: max || 90 };
}

// 每次挑「分數高、又和已經挑的不重複」的一句（MMR）；detail、points 會讓每個段落都有機會被選到。
function pick(all, mode, { count, chars }) {
  const out = [], left = new Set(all), covered = new Set(), repeat = new Map();
  let used = 0;
  while (out.length < count && left.size) {
    const room = chars - used;
    let best = null, top = -Infinity;
    for (const s of left) {
      if (out.length && mode !== 'short' && s.size > room) { left.delete(s); continue; } // 放不下的不用再比
      const value = s.score - 0.9 * (repeat.get(s) || 0) + (mode !== 'short' && !covered.has(s.section) ? 0.3 : 0);
      if (value > top) { top = value; best = s; }
    }
    if (!best || (out.length && (top < 0.1 || best.size > room))) break;
    left.delete(best);
    if (best.size > room) best = shorten(best, room); // 第一句就超過長度：留最重要的幾個分句
    out.push(best);
    covered.add(best.section);
    used += best.size;
    for (const s of left) repeat.set(s, Math.max(repeat.get(s) || 0, likeness(s, best)));
  }
  return out;
}
function likeness(a, b) {
  let both = 0;
  for (const [k, w] of a.words) if (b.words.has(k)) both += w;
  return both / Math.max(1e-9, Math.min(sum(a.words), sum(b.words)));
}

// 長句取相連的幾個分句，位置跟著縮小，點回原文還是對的。
function shorten(s, room) {
  const parts = [...s.raw.matchAll(/[^，,；;、：:]+[，,；;、：:]?/g)].map((m) => ({ from: m.index, to: m.index + m[0].length, text: m[0], size: width(m[0]), value: 0 }));
  for (const p of parts) for (const t of tokens(p.text)) p.value += s.words.get(fold(t.text)) || 0;
  let best = null;
  for (let i = 0; i < parts.length; i++) for (let j = i, size = 0, value = i === 0 ? 0.3 : 0; j < parts.length; j++) {
    size += parts[j].size; value += parts[j].value;
    if (size > Math.max(room, parts[i].size)) break;
    if (!best || value > best.value) best = { value, from: parts[i].from, to: parts[j].to };
  }
  const raw = s.raw.slice(best.from, best.to), text = cut(plain(raw).replace(/[，,；;、：:\s]+$/, ''), room), head = raw.length - raw.trimStart().length;
  return { ...s, text, from: s.from + best.from + head, to: s.from + best.from + raw.trimEnd().length, size: width(text) };
}
function cut(text, room) {
  if (width(text) <= room) return text;
  let out = '';
  for (const t of tokens(text, { spaces: true })) { if (width(out + t.text) > room - 1) break; out += t.text; }
  return out.trimEnd() + '…';
}

// ---------- 輸出 ----------
const LEAD = /^(?:因此|所以|另外|此外|還有|而且|並且|然後|總之|對了|不過|但是|其中|首先|其次|最後|接著|同時|例如|therefore|also|finally|first|then|and|so|but)[，,\s]+/i;
const asPoint = (s) => s.replace(LEAD, '').replace(/[。．；;，,]+$/, '');
function join(list, en) {
  return list.map((s, i) => (/[。．.！!？?…」』”"）)]$/.test(s) ? s : i < list.length - 1 || list.length > 1 ? s + (en ? '.' : '。') : s)).join(en ? ' ' : '');
}
