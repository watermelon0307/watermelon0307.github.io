// 畫布文件 → 圖（純函式），再交給 mermaid-write／arrows 變成文字。只讀得出「形狀＋連線」這部分，顏色與位置不在文字裡。
import { cardLabel } from './place.mjs';

const text = (n) => String(n.data?.text ?? n.data?.title ?? '').trim();
const edgeOf = (e) => ({ text: e.label || '', line: Array.isArray(e.dash) || e.dash ? 'dash' : (e.width || 0) >= 3 ? 'thick' : 'solid', start: e.headStart || (e.arrow === 'both' ? 'arrow' : 'none'), end: e.headEnd || (e.arrow === 'none' ? 'none' : 'arrow') });

/** 這份文件最像哪一種圖 */
export function kindOf(doc) {
  const has = (fn) => doc.nodes.some(fn);
  if (has((n) => n.data?.role === 'life')) return 'sequence';
  if (has((n) => n.data?.mind)) return 'mind';
  if (has((n) => n.data?.shape === 'class')) return 'class';
  if (has((n) => ['start', 'choice', 'fork'].includes(n.data?.role))) return 'state';
  return 'flow';
}

/** used：這張圖用到畫布上的哪些東西（改文字時只動這些，旁邊的便利貼、照片不會被碰到）
 *  titleOf(node)：不是形狀的東西（便利貼、資料卡）叫什麼名字。loose：沒有連線的形狀要不要也算進去 */
export function readDoc(doc, { type = kindOf(doc), dir = 'TB', titleOf = text, loose = true } = {}) {
  if (type === 'sequence') return readSequence(doc);
  if (type === 'mind') return readMind(doc);
  const linked = new Set(doc.edges.flatMap((e) => [e.from.node, e.to.node]).filter(Boolean)), frames = new Set(), node = new Map(doc.nodes.map((n) => [n.id, n]));
  const real = doc.nodes.filter((n) => !['group', 'ink', 'path', 'frame'].includes(n.type) && !n.hidden && n.data?.shape !== 'lane' && (linked.has(n.id) || (loose && n.type === 'shape' && (text(n) || n.data?.role))));
  const homeOf = (n) => { let at = n; for (let i = 0; at && i < 20; i++) { if (at.parentId && node.get(at.parentId)?.type === 'frame') return at.parentId; at = node.get(at.groupId || at.parentId); } return null; };
  const add = (id) => { for (let at = id, i = 0; at && !frames.has(at) && i < 20; i++) { frames.add(at); at = homeOf(node.get(at)); } };
  for (const n of real) add(homeOf(n)); for (const id of linked) if (node.get(id)?.type === 'frame') add(id);
  const keys = new Map(), seen = new Set(), keyOf = (n) => { let k = n.data?.key || n.id; if (seen.has(k)) k = n.id; seen.add(k); keys.set(n.id, k); return k; };
  const groups = [...frames].map((id) => ({ raw: node.get(id), id: keyOf(node.get(id)) })), group = (n) => keys.get(homeOf(n)) || null;
  const nodes = real.map((n) => ({ id: keyOf(n), group: group(n), ...shapeOf(n, type, titleOf) }));
  const edges = doc.edges.filter((e) => keys.has(e.from.node) && keys.has(e.to.node) && !(e.dash === 'dot' && (node.get(e.to.node).data?.role === 'note' || node.get(e.from.node).data?.role === 'note'))).map((e) => ({ from: keys.get(e.from.node), to: keys.get(e.to.node), ...edgeOf(e), ...(e.card ? { text: e.label === cardLabel({ text: e.text, fromCard: e.card[0], toCard: e.card[1] }) ? e.text || '' : e.label, fromCard: e.card[0], toCard: e.card[1] } : {}) }));
  for (const n of nodes) if (n.shape === 'note') { const e = doc.edges.find((x) => x.dash === 'dot' && (keys.get(x.to.node) === n.id || keys.get(x.from.node) === n.id)); n.of = e && (keys.get(e.to.node) === n.id ? keys.get(e.from.node) : keys.get(e.to.node)); }
  const used = { nodes: [...real.map((n) => n.id), ...frames], edges: doc.edges.filter((e) => keys.has(e.from.node) && keys.has(e.to.node)).map((e) => e.id) };
  return { type, dir, title: '', nodes, edges, groups: groups.map(({ raw, id }) => ({ id, text: raw.data?.title || '', parent: group(raw) })), notes: [], used };
}
function shapeOf(n, type, titleOf) {
  const { role } = n.data || {}, fill = /^#[0-9a-f]{6}$/i.test(n.style?.fill || '') ? { fill: n.style.fill } : {};
  if (type === 'class' && n.data?.shape === 'class') { const [head = '', attrs = '', methods = ''] = text(n).split(/^\s*-{2,}\s*$/m).map((s) => s.trim()), st = /^[«<]{1,2}(.+?)[»>]{1,2}\s*\n?/.exec(head), rows = (s) => s.split('\n').map((v) => v.trim()).filter(Boolean); return { text: (st ? head.slice(st[0].length) : head).trim() || '類別', shape: 'class', stereo: st?.[1] || '', attrs: rows(attrs), methods: rows(methods) }; }
  if (type === 'class') return { text: titleOf(n) || '類別', shape: 'class', stereo: '', attrs: [], methods: [] };
  if (type === 'state' && ['start', 'end', 'choice', 'fork', 'note'].includes(role)) return { text: role === 'note' ? text(n) : '', shape: role };
  return { text: titleOf(n) || text(n) || '未命名', shape: n.type === 'shape' ? n.data.shape || 'rect' : 'rect', ...fill };
}

function readSequence(doc) {
  const node = new Map(doc.nodes.map((n) => [n.id, n])), lives = doc.nodes.filter((n) => n.data?.role === 'life').sort((a, b) => a.x - b.x), id = new Map(lives.map((n, i) => [n.id, n.data.key || 'P' + (i + 1)]));
  const actors = lives.map((n) => { const head = doc.nodes.find((h) => h.data?.role === 'head' && h.groupId && h.groupId === n.groupId); return { id: id.get(n.id), text: head ? text(head) : id.get(n.id), person: head?.data.shape === 'actor' }; });
  const rows = [], y = (end) => { const n = node.get(end.node); return n.y + n.h * (end.t ?? 0.5); };
  for (const e of doc.edges) {
    if (e.role === 'else') { rows.push([e.from.y ?? 0, 2, { kind: 'else', word: e.word || 'else', text: e.label === '不然' || e.label === '同時' ? e.note || '' : e.label }]); continue; }
    if (id.has(e.from.node) && id.has(e.to.node)) rows.push([y(e.from), 1, { kind: 'msg', from: id.get(e.from.node), to: id.get(e.to.node), ...edgeOf(e) }]);
  }
  for (const n of doc.nodes) {
    if (n.data?.role === 'block') { rows.push([n.y, 0, { kind: 'open', word: n.data.word || 'loop', text: n.data.note ?? text(n) }], [n.y + n.h, 3, { kind: 'close' }]); }
    if (n.data?.role === 'note') rows.push([n.y + 18, 1, { kind: 'note', side: n.data.side || 'over', of: (n.data.of || []).filter((k) => actors.some((a) => a.id === k)), text: text(n) }]);
  }
  rows.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const homes = new Set(lives.map((n) => n.groupId)), used = { nodes: doc.nodes.filter((n) => ['life', 'head', 'block', 'note'].includes(n.data?.role) || (n.type === 'group' && homes.has(n.id))).map((n) => n.id), edges: doc.edges.filter((e) => e.role === 'else' || (id.has(e.from.node) && id.has(e.to.node))).map((e) => e.id) };
  return { type: 'sequence', title: '', actors, steps: rows.map((r) => r[2]).filter((s) => s.kind !== 'note' || s.of.length), notes: [], used };
}

export function mindRootOf(doc, id = null) {
  const up = new Map(doc.edges.filter((e) => e.mind).map((e) => [e.to.node, e.from.node]));
  let at = id || doc.nodes.find((n) => n.data?.mind && !up.has(n.id))?.id;
  for (let i = 0; up.has(at) && i < 200; i++) at = up.get(at);
  return at || null;
}
function readMind(doc, rootId = mindRootOf(doc)) {
  const node = new Map(doc.nodes.map((n) => [n.id, n])), root = node.get(rootId), seen = new Set();
  const walk = (n) => { seen.add(n.id); const right = doc.edges.filter((e) => e.mind && e.from.node === n.id && node.has(e.to.node) && !seen.has(e.to.node)).map((e) => node.get(e.to.node)).sort((a, b) => (a.x < n.x) - (b.x < n.x) || a.y - b.y); return { text: text(n) || '想法', children: right.map(walk) }; };
  const tree = root ? walk(root) : { text: '中心主題', children: [] };
  return { type: 'mind', root: tree, notes: [], used: { nodes: [...seen], edges: doc.edges.filter((e) => e.mind && seen.has(e.from.node) && seen.has(e.to.node)).map((e) => e.id) } };
}
/** 圖 → 縮排大綱（貼到筆記用） */
export function toOutline(d) { const walk = (n, deep) => ['  '.repeat(deep) + '- ' + n.text.replace(/\n/g, ' '), ...n.children.flatMap((k) => walk(k, deep + 1))]; return walk(d.root, 0).join('\n'); }
