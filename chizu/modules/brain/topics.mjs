// 把寫過的東西分成幾個主題：寫到同樣的事、標籤一樣、互相連起來的放在一起。純函式，由 worker.mjs 在背景跑。
//
//   buildTopics(docs, links) 　docs [{ id, title, tags, text, time }]　links [{ from, to }]
//     → { topics:[{ id, name, words, ids, hub }], of:{ 筆記id: 主題id }, near:[{ a, b, score, words }], mentions:[{ from, to }], words:{ 筆記id:[最有代表性的詞] } }
//        near 是內容像的，mentions 是寫到另一則的名字卻沒有連的
import { communities, centrality } from '../../graph/community.mjs';
import { words as cut } from '../../text/seg.mjs';
import { isStop } from '../../text/lexicon.mjs';
import { fold } from '../../text/hans.mjs';

const READ = 6000, KEEP = 26, COMMON = 140, LIKE = 0.13, PER_NOTE = 8;
// 每一則都會出現、說不出在講什麼的詞
const DULL = new Set(['时候', '东西', '事情', '地方', '方式', '问题', '内容', '部分', '开始', '觉得', '需要', '可以', '一下', '一点', '一个', '今天', '明天', '昨天', '现在', '笔记', '记录', '资料', '第一', '第二', '第三', '重点', '整理', '使用', '相关', '其他', '之后', '之前', '每天', '一次', '有点', '下次', '最后', '分钟', '小时', '做法', '效果', '星期', '左右'].map(fold));
const useful = (w) => (/[\u3400-\u9fff]/.test(w) ? w.length > 1 && !/^[只很這那哪这]/.test(w) : /^[a-z][a-z0-9+#.-]{2,}$/i.test(w)) && !isStop(w) && !DULL.has(fold(w));

/** 一段文字裡有意義的詞 → Map(折過的詞 → { n, w 原本的寫法 }) */
export function termsIn(text) {
  const out = new Map(); for (const w of cut(String(text || '').slice(0, READ))) { if (!useful(w)) continue; const k = fold(w).toLowerCase(), t = out.get(k); if (t) t.n++; else out.set(k, { n: 1, w }); }
  return out;
}
function vectorsOf(docs) {
  const raw = docs.map((d) => {
    const v = new Map(), add = (k, n, w) => { const t = v.get(k); if (t) t.n += n; else v.set(k, { n, w }); };
    for (const [k, t] of termsIn(d.text)) add(k, 1 + Math.log(t.n), t.w); for (const [k, t] of termsIn(d.title)) add(k, 3 * t.n, t.w); for (const t of d.tags || []) add(fold(t).toLowerCase(), 4, t);
    return v;
  }), df = new Map(); for (const v of raw) for (const k of v.keys()) df.set(k, (df.get(k) || 0) + 1);
  const N = docs.length, written = new Map();
  const vecs = raw.map((v) => {
    const l = [...v].map(([k, t]) => { if (!written.has(k)) written.set(k, t.w); return [k, t.n * Math.log(1 + N / df.get(k))]; }).sort((a, b) => b[1] - a[1]).slice(0, KEEP), len = Math.hypot(...l.map((x) => x[1])) || 1;
    return new Map(l.map(([k, n]) => [k, n / len]));
  });
  return { vecs, df, written };
}
function nearPairs(docs, vecs, df) {
  const holds = new Map(), score = new Map(), N = docs.length, many = Math.max(6, N * 0.45);
  vecs.forEach((v, i) => { for (const [k, x] of v) if (df.get(k) > 1 && df.get(k) <= many) (holds.get(k) || holds.set(k, []).get(k)).push([i, x]); });
  // 很多則都有的詞不兩兩比（幾百則會變成幾萬對），只和排在旁邊的幾則比，一樣看得出是同一群
  for (const l of holds.values()) for (let a = 0; a < l.length; a++) for (let b = a + 1, end = l.length > COMMON ? Math.min(l.length, a + 5) : l.length; b < end; b++) { const key = l[a][0] * N + l[b][0]; score.set(key, (score.get(key) || 0) + l[a][1] * l[b][1]); }
  const mine = docs.map(() => []); for (const [key, s] of score) if (s >= LIKE) { const a = Math.floor(key / N), b = key % N, p = { a, b, s }; mine[a].push(p); mine[b].push(p); }
  const keep = new Set(); for (const l of mine) for (const p of l.sort((x, y) => y.s - x.s).slice(0, PER_NOTE)) keep.add(p); return [...keep].sort((x, y) => y.s - x.s);
}
const shared = (va, vb, written) => [...va].filter(([k]) => vb.has(k)).map(([k, x]) => [k, x * vb.get(k)]).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => written.get(k));

/** 寫到別則的名字：名字的前兩個字當線索，整份文字只掃一遍 */
function mentionsIn(docs) {
  const names = new Map(); for (const d of docs) { const t = fold(d.title || '').toLowerCase().trim(); if (t.length < 2 || t.length > 24 || (t.length === 2 && isStop(d.title))) continue; const k = t.slice(0, 2); (names.get(k) || names.set(k, []).get(k)).push({ t, id: d.id }); }
  const out = []; for (const d of docs) { const s = fold(d.text || '').toLowerCase().slice(0, 20000), seen = new Set([d.id]); for (let i = 0; i + 1 < s.length; i++) for (const x of names.get(s.slice(i, i + 2)) || []) if (!seen.has(x.id) && s.startsWith(x.t, i) && !(/[a-z0-9]/.test(x.t[0]) && /[a-z0-9]/.test(s[i - 1] || '')) && !(/[a-z0-9]$/.test(x.t) && /[a-z0-9]/.test(s[i + x.t.length] || ''))) { seen.add(x.id); out.push({ from: d.id, to: x.id }); } }
  return out;
}

function nameTopic(ids, at, docs, vecs, written, used) {
  const tags = new Map(), sum = new Map(), seen = new Map();
  for (const id of ids) { const i = at.get(id); for (const t of docs[i].tags || []) tags.set(t, (tags.get(t) || 0) + 1); for (const [k, x] of vecs[i]) { sum.set(k, (sum.get(k) || 0) + x); seen.set(k, (seen.get(k) || 0) + 1); } }
  const best = [...sum].filter(([k]) => seen.get(k) > 1 || ids.length < 3).map(([k, x]) => [written.get(k), x * Math.sqrt(seen.get(k)), k]).sort((a, b) => b[1] - a[1]), tag = [...tags].sort((a, b) => b[1] - a[1]).find(([t, n]) => n > 1 && n >= ids.length * 0.4 && !used.has(t));
  const words = best.map((x) => x[0]).filter((w) => w !== tag?.[0]).slice(0, 6), name = tag?.[0] || words.find((w) => !used.has(w)) || words[0] || '其他'; used.add(name); return { name, words: words.filter((w) => w !== name).slice(0, 5) };
}

export function buildTopics(docs, links = [], { resolution = 1.05 } = {}) {
  const at = new Map(docs.map((d, i) => [d.id, i])), { vecs, df, written } = vectorsOf(docs), pairs = nearPairs(docs, vecs, df), real = links.filter((l) => at.has(l.from) && at.has(l.to) && l.from !== l.to);
  const edges = [...pairs.map((p) => ({ from: docs[p.a].id, to: docs[p.b].id, weight: p.s })), ...real.map((l) => ({ from: l.from, to: l.to, weight: 0.7 }))], nodes = docs.map((d) => ({ id: d.id })), { groups } = communities(nodes, edges, { resolution }), rank = centrality(nodes, edges, { by: 'pagerank' }), used = new Set(), of = {};
  const topics = groups.filter((g) => g.ids.length > 1).sort((a, b) => b.ids.length - a.ids.length).map((g) => { const ids = [...g.ids].sort((a, b) => (rank.get(b) || 0) - (rank.get(a) || 0)), t = { id: 't_' + ids[0], ids, hub: ids[0], ...nameTopic(ids, at, docs, vecs, written, used) }; ids.forEach((id) => { of[id] = t.id; }); return t; });
  return {
    topics, of, near: pairs.slice(0, 4000).map((p) => ({ a: docs[p.a].id, b: docs[p.b].id, score: Math.round(p.s * 1000) / 1000, words: shared(vecs[p.a], vecs[p.b], written) })), mentions: mentionsIn(docs),
    words: Object.fromEntries(docs.map((d, i) => [d.id, [...vecs[i].keys()].slice(0, 10).map((k) => written.get(k))]))
  };
}

const DAY = 86400000;
/** 最近反覆出現的：這段時間寫到好幾次、比以前常出現的詞。old 是以前也寫過這件事的筆記 */
export function recentThemes(docs, { now = Date.now(), days = 21, limit = 5 } = {}) {
  const from = now - days * DAY, old = now - (days + 9) * DAY, count = new Map(); let recent = 0, before = 0;
  for (const d of docs) { const t = Date.parse(d.time) || 0, isNew = t >= from; if (isNew) recent++; else before++; const seen = termsIn(`${d.title}\n${(d.tags || []).join('\n')}\n${d.text}`); for (const tag of d.tags || []) { const k = fold(tag).toLowerCase(); if (!seen.has(k)) seen.set(k, { n: 1, w: tag }); } for (const [k, x] of seen) { const c = count.get(k) || count.set(k, { w: x.w, now: [], old: [], tag: false }).get(k); if ((d.tags || []).some((g) => fold(g).toLowerCase() === k)) c.tag = true; if (isNew) c.now.push(d.id); else if (t < old) c.old.push([t, d.id]); } }
  if (recent < 2) return [];
  const list = [...count.values()].filter((c) => c.now.length > 1 && c.now.length <= Math.max(3, recent * 0.7)).map((c) => ({ ...c, s: c.now.length * Math.log(1 + ((c.now.length + 0.3) / recent) / ((c.old.length + 0.5) / (before + 1))) * (c.tag ? 1.3 : 1) * (c.w.length > 2 ? 1.15 : 1) })).sort((a, b) => b.s - a.s), out = [];
  // 幾乎都出現在同一批筆記裡的詞算同一件事
  for (const c of list) { if (out.length >= limit) break; if (out.some((o) => o.word.includes(c.w) || c.w.includes(o.word) || c.now.filter((id) => o.now.includes(id)).length >= Math.min(c.now.length, o.now.length) * 0.75)) continue; out.push({ word: c.w, now: c.now, old: c.old.sort((a, b) => b[0] - a[0]).slice(0, 6).map((x) => x[1]) }); }
  return out;
}
