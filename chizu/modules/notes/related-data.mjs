// 只讀清單中能參與本機比對的筆記。建立一般雙向關聯，不改動筆記正文。
import { store } from '../../core/store.mjs';
import { canSearchLocally } from '../../core/registry.mjs';
import { gapTextLimit } from '../../graph/gap-input.mjs';
import { nameOf, noteReferences, textOf } from './data.mjs';

const eligible = o => o?.kind === 'note' && canSearchLocally(o) && !o.archived && !o.locked;
export function scopeFor(notes) {
  return new Map(notes.filter(eligible).map(note => [note.id, note]));
}
export function stillCurrent(scope, valid) {
  if (valid && !valid()) return false;
  for (const [id, note] of scope) if (store.peek(id) !== note || !eligible(note)) return false;
  return true;
}

// 只在此次範圍內解析名稱與別名，每條邊只計一次。
function connections(scope) {
  const names = new Map(), refs = new Map(), edges = [], linked = new Map();
  const index = note => {
    const { titles, references } = noteReferences(note);
    for (const name of titles) {
      if (!names.has(name)) names.set(name, new Set());
      names.get(name).add(note.id);
    }
    refs.set(note.id, references);
    linked.set(note.id, new Set());
  };
  const add = (from, to) => {
    if (!scope.has(to) || from === to || linked.get(from).has(to)) return;
    linked.get(from).add(to);
    linked.get(to).add(from);
    edges.push({ from, to });
  };
  const resolve = note => {
    for (const l of note.links || []) add(note.id, l.to);
    for (const ref of refs.get(note.id)) {
      if (ref.id) add(note.id, ref.id);
      else for (const target of names.get(ref.name) || []) add(note.id, target);
    }
  };
  return { edges, linked, index, resolve };
}

export async function connectionData(scope, signal) {
  signal?.throwIfAborted?.();
  const graph = connections(scope), nodes = [], maxText = gapTextLimit(scope.size);
  let start = performance.now();
  const visit = async fn => {
    for (const note of scope.values()) {
      if (performance.now() - start > 9) {
        await new Promise(resolve => setTimeout(resolve));
        start = performance.now();
      }
      signal?.throwIfAborted?.();
      fn(note);
    }
  };
  await visit(note => {
    graph.index(note);
    const tags = Array.isArray(note.tags) ? note.tags.filter(t => typeof t === 'string') : [];
    nodes.push({ id:note.id, title:nameOf(note), text:textOf(note).slice(0, maxText), tags });
  });
  await visit(graph.resolve);
  return { nodes, edges:graph.edges, linked:graph.linked };
}

export function uniquePairs(groups, linked) {
  const out = [], matched = new Map();
  for (const group of groups) for (const { from, to, why } of group.pairs) {
    if (from === to || !linked.has(from) || !linked.has(to) || linked.get(from).has(to)) continue;
    if (matched.get(from)?.has(to) || matched.get(to)?.has(from)) continue;
    if (!matched.has(from)) matched.set(from, new Set());
    matched.get(from).add(to);
    out.push({ from, to, why });
    if (out.length === 12) return out;
  }
  return out;
}

// 重新確認同一批物件仍在原來的狀態。只要有一篇被修改或上鎖，整批都不要寫入。
export function connectPairs(scope, pairs, valid) {
  if (!pairs.length || !stillCurrent(scope, valid)) return false;
  // 最多十二組，只重看實際選擇的節點，不必在按下按鈕時重掃整份清單。
  const ids = new Set(pairs.flatMap(p => [p.from, p.to]));
  if (pairs.length > 12 || [...ids].some(id => !scope.has(id))) return false;
  const subset = new Map([...ids].map(id => [id, scope.get(id)]));
  const graph = connections(subset);
  subset.forEach(graph.index);
  subset.forEach(graph.resolve);
  const chosen = uniquePairs([{ pairs }], graph.linked);
  if (chosen.length !== pairs.length) return false;
  store.tx('連起相關筆記', () => {
    for (const { from, to } of chosen) if (!store.link(from, to)) throw Error('無法建立關聯');
  });
  return true;
}
