// 缺口：兩群在講相近的事、卻沒有連起來。說得出為什麼，也能直接寫一則把它們接起來。
import { findGaps } from '../../graph/community.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { paragraph } from '../notes/data.mjs';
import { topicName, writeNew } from './data.mjs';

export async function gapsIn(t, g, { limit = 6, signal } = {}) {
  const order = new Map(t.topics.map((x, i) => [x.id, i])), real = g.nodes.filter((n) => !n.ghost && t.of[n.id]), of = new Map(real.map((n) => [n.id, order.get(t.of[n.id])]));
  const nodes = real.map((n) => ({ id: n.id, title: n.title, tags: n.tags || [], keywords: t.words[n.id] || [] })), list = (await findGaps(nodes, g.edges, { of, limit, pairs: 3, signal })).filter((x) => x.kind === 'groups');
  return list.map((x) => { const a = t.topics[x.a], b = t.topics[x.b], shared = [...new Set((x.shared || []).map((w) => String(w).replace(/^#/, '')))].slice(0, 3); return { a: a.id, b: b.id, names: [topicName(a), topicName(b)], shared, pairs: x.pairs, ids: [...a.ids, ...b.ids], why: shared.length ? `兩邊都寫到${shared.map((w) => `「${w}」`).join('')}，${x.links ? `只有 ${x.links} 條連結` : '還沒有任何連結'}` : x.why }; });
}
export function bridgeNote(x) {
  const p = x.pairs?.[0], names = p ? [p.from, p.to].map((id) => titleOf(store.peek(id) || {})) : [];
  return writeNew({ title: `${x.names.join('和')}的關係`, blocks: [paragraph(names.length ? `[[${names[0]}]] 和 [[${names[1]}]] 都提到${x.shared.slice(0, 2).map((w) => `「${w}」`).join('')}。它們之間是：` : ''), paragraph('')] }, '寫一則把兩個主題接起來');
}
