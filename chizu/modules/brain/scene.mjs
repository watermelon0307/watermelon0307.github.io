// 圖上要畫哪些點：一開始只有幾個主題，放大或點進去才有裡面的筆記。純資料，不碰畫面。
const TONES = ['cheese', 'taro', 'sea', 'matcha', 'strawberry', 'caramel', 'cocoa'];
export const toneOf = (t, id) => { const i = t.topics.findIndex((x) => x.id === id); return i < 0 ? null : TONES[i % TONES.length]; };
const MOST_TOPICS = 9, MOST_INSIDE = 26;

/** 主題之間有多近：連結算兩分，內容像的加相似度 */
export function topicTies(t, edges) {
  const w = new Map(), add = (a, b, s, link) => { const x = t.of[a], y = t.of[b]; if (!x || !y || x === y) return; const k = x < y ? `${x}|${y}` : `${y}|${x}`, c = w.get(k) || w.set(k, { s: 0, links: 0 }).get(k); c.s += s; if (link) c.links++; };
  for (const e of edges) add(e.from, e.to, 2, true); for (const p of t.near) add(p.a, p.b, p.score, false);
  return [...w].map(([k, c]) => { const [a, b] = k.split('|'); return { a, b, ...c }; }).filter((x) => x.links || x.s > 0.35).sort((a, b) => b.s - a.s);
}
/** 只有主題的總覽。opened 是已經展開的主題 */
export function overview(t, g, { opened = [], name, byKind = false }) {
  const shown = t.topics.slice(0, MOST_TOPICS), ok = new Set(shown.map((x) => x.id)), byId = new Map(g.nodes.map((n) => [n.id, n])), nodes = shown.map((x) => ({ id: x.id, title: name(x), kind: 'topic', weight: 3 + x.ids.length, color: toneOf(t, x.id), group: x.id, count: x.ids.length, solid: true })), edges = [], ties = topicTies(t, g.edges).filter((e) => ok.has(e.a) && ok.has(e.b)), many = new Map();
  for (const e of ties) { if ((many.get(e.a) || 0) > 2 && (many.get(e.b) || 0) > 2) continue; many.set(e.a, (many.get(e.a) || 0) + 1); many.set(e.b, (many.get(e.b) || 0) + 1); edges.push({ from: e.a, to: e.b, weight: Math.min(3, 0.6 + e.s / 3), rel: e.links ? `${e.links} 條連結` : '內容相近' }); }
  const had = new Set();
  for (const x of shown) if (opened.includes(x.id)) for (const id of x.ids.slice(0, MOST_INSIDE)) { const n = byId.get(id); if (!n) continue; had.add(id); nodes.push({ ...n, weight: 1, group: x.id, color: byKind ? undefined : toneOf(t, x.id) }); edges.push({ from: x.id, to: id, weight: 0.3 }); }
  for (const e of g.edges) if (had.has(e.from) && had.has(e.to)) edges.push(e);
  return { nodes, edges };
}
/** 指定的那些筆記，和它們直接連到的 */
export function within(t, g, ids, { around = true, orphans = true, ghosts = true, byKind = false } = {}) {
  const mine = new Set(ids), near = new Set(), links = new Set(); if (around) for (const e of g.edges) { if (mine.has(e.from) && !mine.has(e.to)) near.add(e.to); if (mine.has(e.to) && !mine.has(e.from)) near.add(e.from); }
  const edges = g.edges.filter((e) => (mine.has(e.from) || mine.has(e.to)) && (mine.has(e.from) || near.has(e.from)) && (mine.has(e.to) || near.has(e.to))); for (const e of edges) { links.add(e.from); links.add(e.to); }
  const nodes = g.nodes.filter((n) => (mine.has(n.id) || near.has(n.id)) && (ghosts || !n.ghost) && (orphans || links.has(n.id))).map((n) => ({ ...n, group: t.of[n.id] || (n.ghost ? 'ghost' : 'none'), color: byKind || n.ghost ? undefined : toneOf(t, t.of[n.id]) || undefined, weight: mine.has(n.id) ? 2 : 1 }));
  return { nodes, edges };
}
/** 內容很像但沒有連的，畫成淡淡的虛線，讓一群筆記看得出靠在一起 */
export const likeEdges = (t, ids, edges, limit = 120) => { const mine = new Set(ids), had = new Set(edges.map((e) => [e.from, e.to].sort().join('|'))); return t.near.filter((p) => mine.has(p.a) && mine.has(p.b) && !had.has([p.a, p.b].sort().join('|'))).slice(0, limit).map((p) => ({ from: p.a, to: p.b, weight: 0.25, rel: p.words[0] ? `都提到${p.words[0]}` : '' })); };
