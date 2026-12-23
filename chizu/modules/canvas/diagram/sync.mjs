// 文字和圖兩邊互改（純函式）。圖在畫布上是真的那一份，文字是它的另一種寫法。
import { readText, writeText, toDoc, readDoc, isEmptyDiagram } from './index.mjs';
import { diffDocs } from '../doc.mjs';
import { fresh } from '../make.mjs';
import { newId } from '../../../canvas/model.mjs';

const plain = (s) => String(s || '').replace(/[?？\s]+$/, '').trim();

/** 新讀到的圖對回畫布上原本的節點：先看字一不一樣，再看代號。對得上，顏色、大小、連結才留得住 */
export function rekey(d, before) {
  if (!d.nodes || !before?.nodes) return d;
  const to = new Map(), taken = new Set(), pair = (n, o) => { to.set(n.id, o.id); taken.add(o.id); };
  const match = (list, was) => {
    for (const n of list) { const o = n.text && was.find((x) => !taken.has(x.id) && plain(x.text) === plain(n.text)); if (o) pair(n, o); }
    for (const n of list) if (!to.has(n.id)) { const o = was.find((x) => x.id === n.id && !taken.has(x.id)); if (o) pair(n, o); }
  };
  match(d.nodes, before.nodes); match(d.groups, before.groups);
  const busy = new Set([...before.nodes, ...before.groups].map((x) => x.id));
  for (const n of [...d.nodes, ...d.groups]) if (!to.has(n.id)) { let k = n.id; for (let i = 2; busy.has(k); i++) k = `${n.id}_${i}`; busy.add(k); to.set(n.id, k); }
  const f = (id) => (id ? to.get(id) ?? id : id);
  return { ...d, nodes: d.nodes.map((n) => ({ ...n, id: f(n.id), group: f(n.group), of: f(n.of) })), groups: d.groups.map((g) => ({ ...g, id: f(g.id), parent: f(g.parent) })), edges: d.edges.map((e) => ({ ...e, from: f(e.from), to: f(e.to) })) };
}

// 自己排過位置的圖：舊的不動，新的放在它上一步的旁邊（相對位置照自動排版算出來的）
function hold(next, old) {
  const was = new Map(old.nodes.map((n) => [n.id, n])), auto = new Map(next.nodes.map((n) => [n.id, { x: n.x, y: n.y }]));
  for (const n of next.nodes) {
    const o = was.get(n.id); if (o) { n.x = o.x; n.y = o.y; if (n.type === 'frame') { n.w = o.w; n.h = o.h; } continue; }
    const e = next.edges.find((x) => x.to.node === n.id && was.has(x.from.node)) || next.edges.find((x) => x.from.node === n.id && was.has(x.to.node)), by = e && (was.has(e.from.node) ? e.from.node : e.to.node); if (!by) continue;
    n.x = was.get(by).x + auto.get(n.id).x - auto.get(by).x; n.y = was.get(by).y + auto.get(n.id).y - auto.get(by).y;
  }
}

/** 文字 → 畫布要改哪些。→ { patches, d, notes }；看不出是圖就沒有 patches */
export function textToPatches(text, doc, { auto = true, titleOf } = {}) {
  const raw = readText(text); if (isEmptyDiagram(raw)) return { d: raw, notes: raw?.notes || [], patches: null };
  const before = readDoc(doc, { titleOf }), like = before.nodes && raw.nodes, d = like ? rekey(raw, before) : raw, mine = new Set(before.used.nodes), lines = new Set(before.used.edges);
  const old = { nodes: doc.nodes.filter((n) => mine.has(n.id)).map((n) => (n.data?.key ? n : { ...n, data: { ...n.data, key: n.id } })), edges: doc.edges.filter((e) => lines.has(e.id)) }, rest = { nodes: doc.nodes.filter((n) => !mine.has(n.id)), edges: doc.edges.filter((e) => !lines.has(e.id)) }, busy = [...rest.nodes, ...rest.edges].map((x) => x.id);
  let next = toDoc(d, { old: like ? old : null, avoid: busy });
  if (!like && next.nodes.some((n) => busy.includes(n.id))) next = fresh(next, newId, null);
  if (like && !auto) hold(next, old); else if (!like && old.nodes.length) { const at = (k) => Math.min(...old.nodes.map((n) => n[k])) - Math.min(...next.nodes.map((n) => n[k])), dx = at('x'), dy = at('y'); for (const n of next.nodes) { n.x += dx; n.y += dy; } for (const e of next.edges) for (const p of [e.from, e.to]) if (!p.node) { p.x += dx; p.y += dy; } }
  const z = Math.max(0, ...doc.nodes.map((n) => n.z || 0)); next.nodes.forEach((n, i) => { n.z ??= z + i + 1; });
  // 連到別的東西的線，那一端如果被刪掉了，線也要跟著走
  const have = new Set([...rest.nodes, ...next.nodes].map((n) => n.id)), ok = (e) => [e.from, e.to].every((p) => !p.node || have.has(p.node));
  return { d, notes: d.notes || [], patches: diffDocs({ nodes: doc.nodes, edges: doc.edges }, { nodes: [...rest.nodes, ...next.nodes], edges: [...rest.edges.filter(ok), ...next.edges] }) };
}
/** 畫布 → 文字 */
export const docToText = (doc, { style = 'arrows', dir = 'TB', titleOf } = {}) => { const d = readDoc(doc, { dir, titleOf }); return isEmptyDiagram(d) || (d.type === 'mind' && !d.used.nodes.length) ? '' : writeText(d, style); };
/** 兩張圖的內容一不一樣（不管順序、位置、顏色）。一樣的話，使用者打的字就原樣留著 */
export function sameDiagram(a, b) {
  const sign = (d) => { if (isEmptyDiagram(d)) return ''; if (d.type === 'sequence') return JSON.stringify([d.actors.map((x) => x.text), d.steps]); if (d.type === 'mind') return JSON.stringify(d.root); const name = new Map(d.nodes.map((n) => [n.id, plain(n.text) + (['class', 'state'].includes(d.type) ? JSON.stringify([n.attrs, n.methods]) : '')])); return JSON.stringify([d.type, d.dir || 'TB', d.nodes.map((n) => name.get(n.id)).sort(), d.edges.map((e) => [name.get(e.from), name.get(e.to), e.text || '', e.line || 'solid', e.start || 'none', e.end || 'none'].join('\u0001')).sort(), (d.groups || []).map((g) => g.text).sort()]); };
  return sign(a) === sign(b);
}
