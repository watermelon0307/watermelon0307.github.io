// 別的白板檔 → 畫布文件（純函式）。圖片先放在 files 裡（data: 網址），由 import.mjs 存進檔案庫。
//   → { title, doc, files:{ 代號: dataURL }, notes:[轉不過來的，說給人聽] }　圖片節點用 data.file 指到代號
import { inkFrom } from '../../canvas/ink.mjs';
import { pathFrom } from '../../canvas/bezier.mjs';
import { boundsOf } from './make.mjs';

const DEG = 180 / Math.PI, r2 = (v) => Math.round((+v || 0) * 100) / 100, hex = (c) => /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c || '');
// 接近黑色的線當成「墨色」，換到夜晚外觀才看得到；接近白色的底當成卡片色
const lum = (c) => { const v = c.slice(1), h = v.length === 3 ? [...v].map((x) => x + x).join('') : v; const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); return (r * 0.3 + g * 0.59 + b * 0.11) / 255; };
const lineColor = (c) => (!hex(c) ? 'ink' : lum(c) < 0.2 ? 'ink' : c), fillColor = (c) => (!c || c === 'transparent' ? 'none' : !hex(c) ? 'surface' : lum(c) > 0.985 ? 'surface' : c);
const tally = () => { const m = new Map(); return { add: (k) => m.set(k, (m.get(k) || 0) + 1), list: () => [...m].map(([k, n]) => `${n} 個「${k}」轉不過來，先略過`) }; };

export function detect(json) {
  if (!json || typeof json !== 'object') return null;
  if (json.app === 'chizu.canvas') return 'chizu';
  if (json.type === 'excalidraw' || json.type === 'excalidraw/clipboard') return 'excalidraw';
  if (json.tldrawFileFormatVersion || (Array.isArray(json.records) && json.records.some((r) => r?.typeName === 'shape')) || (json.store && json.schema)) return 'tldraw';
  if (Array.isArray(json.nodes) && json.nodes.every((n) => 'x' in n && 'width' in n)) return 'jsoncanvas';
  return null;
}
export function convert(json) {
  const kind = detect(json);
  if (kind === 'excalidraw') return fromExcalidraw(json); if (kind === 'tldraw') return fromTldraw(json); if (kind === 'jsoncanvas') return fromJSONCanvas(json);
  throw new Error('認不得這種檔案。可以匯入：芝芝的專案檔、Excalidraw、tldraw、JSON Canvas、Mermaid');
}

// 群組節點：框住成員就好，位置和大小從成員算
function wrap(nodes, id, members, parent = null) { const list = nodes.filter((n) => members.has(n.id)); if (list.length < 2) return; const b = boundsOf({ nodes: list, edges: [] }); nodes.push({ id, type: 'group', ...b, z: Math.max(...list.map((n) => n.z || 0)), groupId: parent, data: {}, style: {} }); for (const n of list) n.groupId ||= id; }

// ── Excalidraw ──
const EX_SHAPE = { rectangle: 'rect', ellipse: 'ellipse', diamond: 'diamond' }, EX_HEAD = { arrow: 'arrow', triangle: 'arrow', triangle_outline: 'triangle', bar: 'bar', circle: 'circle', dot: 'circle', circle_outline: 'circle', diamond: 'diamond-fill', diamond_outline: 'diamond', crowfoot_many: 'crow', crowfoot_one: 'bar', crowfoot_one_or_many: 'crow' }, EX_DASH = { dashed: 'dash', dotted: 'dot' }, EX_ALIGN = { left: 'left', center: 'center', right: 'right' };
export function fromExcalidraw(json) {
  const all = (json.elements || []).filter((e) => e && !e.isDeleted), by = new Map(all.map((e) => [e.id, e])), nodes = [], edges = [], files = {}, lost = tally(), inside = new Map(); let z = 0;
  for (const e of all) if (e.type === 'text' && e.containerId && by.has(e.containerId)) inside.set(e.containerId, e);
  for (const e of all) {
    z++; const box = { id: e.id, x: r2(e.x), y: r2(e.y), w: Math.max(1, r2(e.width)), h: Math.max(1, r2(e.height)), rot: r2((e.angle || 0) * DEG), z, locked: !!e.locked, parentId: e.frameId && by.has(e.frameId) ? e.frameId : null }, opacity = e.opacity < 100 ? { opacity: e.opacity / 100 } : {}, label = inside.get(e.id), dash = EX_DASH[e.strokeStyle] ? { dash: EX_DASH[e.strokeStyle] } : {}, pts = (e.points || []).map(([x, y], i) => ({ x: e.x + x, y: e.y + y, p: e.pressures?.[i] ?? 0.5 }));
    if (EX_SHAPE[e.type]) nodes.push({ ...box, type: 'shape', data: { shape: e.type === 'rectangle' && e.roundness ? 'round' : EX_SHAPE[e.type], text: label?.originalText || label?.text || '' }, style: { fill: fillColor(e.backgroundColor), stroke: lineColor(e.strokeColor), strokeWidth: e.strokeWidth || 1, ...dash, ...opacity, ...(label ? { fontSize: Math.round(label.fontSize || 16), color: lineColor(label.strokeColor), align: EX_ALIGN[label.textAlign], valign: label.verticalAlign } : {}) } });
    else if (e.type === 'text') { if (inside.get(e.containerId) !== e) nodes.push({ ...box, type: 'text', data: { text: e.originalText || e.text || '', autoW: e.autoResize !== false }, style: { fontSize: Math.round(e.fontSize || 20), color: lineColor(e.strokeColor), align: EX_ALIGN[e.textAlign], ...(e.fontFamily === 3 || e.fontFamily === 8 ? { font: 'mono' } : e.fontFamily === 1 || e.fontFamily === 5 ? { font: 'hand' } : {}), ...opacity } }); }
    else if (e.type === 'freedraw') { if (pts.length) nodes.push({ ...inkFrom(pts, { brush: 'pen', size: Math.max(2, (e.strokeWidth || 1) * 3), color: lineColor(e.strokeColor) }), id: e.id, z, parentId: box.parentId, locked: box.locked }); }
    else if (e.type === 'image') { const f = json.files?.[e.fileId]; if (f?.dataURL) { files[e.fileId] = f.dataURL; nodes.push({ ...box, type: 'image', data: { file: e.fileId, alt: '' }, style: { ...opacity } }); } else lost.add('圖片'); }
    else if (e.type === 'frame' || e.type === 'magicframe') nodes.push({ ...box, type: 'frame', data: { title: e.name || '外框' }, style: { fill: 'surface', stroke: 'line' } });
    else if (e.type === 'embeddable' || e.type === 'iframe') { if (/^https?:/.test(e.link || '')) nodes.push({ ...box, type: 'web', data: { url: e.link } }); else lost.add('嵌入的網頁'); }
    else if (e.type === 'arrow' || e.type === 'line') {
      const end = (bind, p) => (bind && by.has(bind.elementId) && by.get(bind.elementId).type !== 'text' ? { node: bind.elementId } : { x: r2(p.x), y: r2(p.y) });
      if (pts.length < 2) continue;
      if (e.type === 'line' && (pts.length > 2 || fillColor(e.backgroundColor) !== 'none')) { const closed = Math.hypot(pts[0].x - pts.at(-1).x, pts[0].y - pts.at(-1).y) < 6; nodes.push({ ...pathFrom((closed ? pts.slice(0, -1) : pts).map(({ x, y }) => ({ x, y })), closed), id: e.id, z, parentId: box.parentId, style: { stroke: lineColor(e.strokeColor), strokeWidth: e.strokeWidth || 1, fill: closed ? fillColor(e.backgroundColor) : 'none', ...dash } }); continue; }
      const head = EX_HEAD[e.endArrowhead], tail = EX_HEAD[e.startArrowhead];
      edges.push({ id: e.id, from: end(e.startBinding, pts[0]), to: end(e.endBinding, pts.at(-1)), kind: e.elbowed ? 'elbow' : e.roundness && pts.length > 2 ? 'curve' : 'straight', arrow: head ? (tail ? 'both' : 'end') : 'none', ...(head && head !== 'arrow' ? { headEnd: head } : {}), ...(tail && (tail !== 'arrow' || !head) ? { headStart: tail } : {}), color: lineColor(e.strokeColor), width: Math.max(1, e.strokeWidth || 1), ...dash, label: label?.originalText || label?.text || '' });
    } else lost.add(e.type);
  }
  const groups = new Map(); for (const e of all) (e.groupIds || []).slice(0, 1).forEach((g) => { if (!groups.has(g)) groups.set(g, new Set()); groups.get(g).add(e.id); });
  for (const [g, m] of groups) wrap(nodes, 'g-' + g, m);
  return { title: json.appState?.name || '', doc: { nodes, edges }, files, notes: lost.list() };
}

// ── tldraw ──
const TL = { black: 'ink', grey: 'gray', white: 'surface', violet: 'taro', 'light-violet': 'taro', blue: 'sea', 'light-blue': 'sea', yellow: 'cheese', orange: 'caramel', green: 'matcha', 'light-green': 'matcha', red: 'red', 'light-red': 'strawberry' }, TL_GEO = { rectangle: 'rect', ellipse: 'ellipse', oval: 'pill', diamond: 'diamond', triangle: 'triangle', hexagon: 'hexagon', rhombus: 'parallelogram', 'rhombus-2': 'parallelogram', star: 'star', cloud: 'cloud' }, TL_W = { s: 1.5, m: 2.5, l: 4, xl: 7 }, TL_F = { s: 15, m: 20, l: 28, xl: 40 }, TL_FONT = { draw: 'hand', serif: 'serif', mono: 'mono' };
const soft = (c) => (TL[c] && !['ink', 'surface'].includes(TL[c]) ? TL[c] + '-soft' : c === 'black' ? 'gray-soft' : 'surface');
const rich = (v) => { const out = []; const walk = (n) => { if (!n) return; if (n.type === 'text') out[out.length - 1] += n.text || ''; else { if (['paragraph', 'heading', 'listItem'].includes(n.type) && (n.type !== 'listItem')) out.push(''); (n.content || []).forEach(walk); if (n.type === 'hardBreak') out.push(''); } }; walk(v); return out.join('\n'); };
export function fromTldraw(json) {
  const records = json.records || Object.values(json.store || {}), shapes = records.filter((r) => r?.typeName === 'shape'), by = new Map(shapes.map((s) => [s.id, s])), assets = new Map(records.filter((r) => r?.typeName === 'asset').map((a) => [a.id, a])), binds = new Map(), nodes = [], edges = [], files = {}, lost = tally(), pages = records.filter((r) => r?.typeName === 'page').sort((a, b) => (a.index < b.index ? -1 : 1));
  for (const b of records) if (b?.typeName === 'binding' && b.type === 'arrow') binds.set(b.fromId + ':' + b.props?.terminal, b.toId);
  // 子物件的座標是相對上一層的；不同頁面往右排開，才不會疊在一起
  const shift = new Map(pages.map((p, i) => [p.id, i])), at = (s) => { let x = s.x || 0, y = s.y || 0, rot = s.rotation || 0, up = by.get(s.parentId), page = s.parentId; for (let i = 0; up && i < 30; i++) { const c = Math.cos(up.rotation || 0), k = Math.sin(up.rotation || 0); [x, y] = [x * c - y * k + (up.x || 0), x * k + y * c + (up.y || 0)]; rot += up.rotation || 0; page = up.parentId; up = by.get(up.parentId); } return { x: x + (shift.get(page) || 0) * 3000, y, rot }; };
  const order = shapes.slice().sort((a, b) => (a.index < b.index ? -1 : 1)); let z = 0;
  for (const s of order) {
    z++; const p = s.props || {}, o = at(s), text = p.text ?? rich(p.richText), up = by.get(s.parentId), stroke = TL[p.color] || (hex(p.color) ? p.color : 'ink'), style = { ...(s.opacity < 1 ? { opacity: s.opacity } : {}), ...(p.dash === 'dashed' ? { dash: 'dash' } : p.dash === 'dotted' ? { dash: 'dot' } : {}) };
    // 繞左上角轉 → 引擎是繞中心轉，位置要換算
    const box = (w, h) => { const c = Math.cos(o.rot), k = Math.sin(o.rot), cx = o.x + (w / 2) * c - (h / 2) * k, cy = o.y + (w / 2) * k + (h / 2) * c; return { id: s.id, x: r2(cx - w / 2), y: r2(cy - h / 2), w: r2(w), h: r2(h), rot: r2(o.rot * DEG), z, locked: !!s.isLocked, parentId: up?.type === 'frame' ? up.id : null, groupId: up?.type === 'group' ? up.id : null }; };
    const font = TL_FONT[p.font] ? { font: TL_FONT[p.font] } : {}, size = Math.round((TL_F[p.size] || 20) * (p.scale || 1));
    if (s.type === 'geo') nodes.push({ ...box(p.w || 100, (p.h || 100) + (p.growY || 0)), type: 'shape', data: { shape: TL_GEO[p.geo] || 'rect', text }, style: { ...style, fill: p.fill && p.fill !== 'none' ? soft(p.color) : 'none', stroke, strokeWidth: TL_W[p.size] || 2.5, fontSize: size, ...font } });
    else if (s.type === 'text') nodes.push({ ...box(p.w || 200, size * 1.4 * Math.max(1, text.split('\n').length)), type: 'text', data: { text, autoW: p.autoSize !== false }, style: { ...style, fontSize: size, color: stroke, ...font } });
    else if (s.type === 'note') nodes.push({ ...box(200 * (p.scale || 1), 200 * (p.scale || 1) + (p.growY || 0)), type: 'sticky', data: { text }, style: { ...style, fill: soft(p.color === 'black' ? 'yellow' : p.color), ...font } });
    else if (s.type === 'frame') nodes.push({ ...box(p.w || 400, p.h || 300), type: 'frame', data: { title: p.name || '外框' }, style: { fill: 'surface', stroke: 'line' } });
    else if (s.type === 'draw' || s.type === 'highlight') { const raw = (p.segments || []).flatMap((g) => g.points || []); if (!raw.length) { lost.add('手繪筆畫'); continue; } const c = Math.cos(o.rot), k = Math.sin(o.rot); nodes.push({ ...inkFrom(raw.map((q) => ({ x: o.x + q.x * c - q.y * k, y: o.y + q.x * k + q.y * c, p: q.z ?? 0.5 })), { brush: s.type === 'highlight' ? 'highlighter' : 'pen', size: s.type === 'highlight' ? 22 : (TL_W[p.size] || 2.5) * 1.8, color: stroke }), id: s.id, z, parentId: up?.type === 'frame' ? up.id : null, groupId: up?.type === 'group' ? up.id : null }); }
    else if (s.type === 'line') { const raw = Object.values(p.points || {}).sort((a, b) => (a.index < b.index ? -1 : 1)).map((q) => ({ x: o.x + q.x, y: o.y + q.y })); if (raw.length > 1) nodes.push({ ...pathFrom(raw, false), id: s.id, z, style: { ...style, stroke, strokeWidth: TL_W[p.size] || 2.5, fill: 'none' } }); }
    else if (s.type === 'image') { const a = assets.get(p.assetId); if (/^data:image\//.test(a?.props?.src || '')) { files[p.assetId] = a.props.src; const c = p.crop; nodes.push({ ...box(p.w, p.h), type: 'image', data: { file: p.assetId, alt: p.altText || '', ...(c ? { crop: { x: c.topLeft.x, y: c.topLeft.y, w: c.bottomRight.x - c.topLeft.x, h: c.bottomRight.y - c.topLeft.y } } : {}) }, style }); } else lost.add('圖片'); }
    else if (s.type === 'bookmark' || s.type === 'embed') { if (/^https?:/.test(p.url || '')) nodes.push({ ...box(p.w || 300, p.h || 160), type: 'web', data: { url: p.url } }); }
    else if (s.type === 'arrow') { const end = (name) => { const id = binds.get(s.id + ':' + name) || p[name]?.boundShapeId; if (id && by.has(id)) return { node: id }; const q = p[name] || { x: 0, y: 0 }; return { x: r2(o.x + (q.x || 0)), y: r2(o.y + (q.y || 0)) }; }, head = p.arrowheadEnd !== 'none', tail = p.arrowheadStart && p.arrowheadStart !== 'none'; edges.push({ id: s.id, from: end('start'), to: end('end'), kind: p.kind === 'elbow' ? 'elbow' : p.bend ? 'curve' : 'straight', arrow: head ? (tail ? 'both' : 'end') : 'none', color: stroke, width: TL_W[p.size] || 2.5, ...(style.dash ? { dash: style.dash } : {}), label: text }); }
    else if (s.type !== 'group') lost.add(s.type);
  }
  for (const g of shapes.filter((s) => s.type === 'group')) { const m = new Set(nodes.filter((n) => n.groupId === g.id).map((n) => n.id)), b = boundsOf({ nodes: nodes.filter((n) => m.has(n.id)), edges: [] }), up = by.get(g.parentId); if (m.size) nodes.push({ id: g.id, type: 'group', ...b, z: ++z, groupId: up?.type === 'group' ? up.id : null, parentId: up?.type === 'frame' ? up.id : null, data: {}, style: {} }); }
  return { title: records.find((r) => r?.typeName === 'document')?.name || '', doc: { nodes, edges: edges.filter((e) => [e.from, e.to].every((p) => !p.node || nodes.some((n) => n.id === p.node))) }, files, notes: lost.list() };
}

/** 別人給的檔案不一定完整：少了位置大小的補上，壞掉的丟掉，免得整張畫布打不開 */
export function tame(doc, most = 8000) {
  const num = (v, d) => (Number.isFinite(+v) && v !== null && Math.abs(+v) < 1e7 ? +v : d), obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}), seen = new Set();
  const nodes = (doc?.nodes || []).filter((n) => n && typeof n.type === 'string' && n.id != null && !seen.has(String(n.id)) && seen.add(String(n.id))).slice(0, most).map((n, i) => ({ ...n, id: String(n.id), x: num(n.x, 0), y: num(n.y, 0), w: Math.max(1, num(n.w, 160)), h: Math.max(1, num(n.h, 80)), rot: num(n.rot, 0), z: num(n.z, i + 1), data: obj(n.data), style: obj(n.style), parentId: n.parentId ? String(n.parentId) : null, groupId: n.groupId ? String(n.groupId) : null })), ids = new Set(nodes.map((n) => n.id));
  for (const n of nodes) { if (!ids.has(n.parentId) || n.parentId === n.id) n.parentId = null; if (!ids.has(n.groupId) || n.groupId === n.id) n.groupId = null; }
  const end = (p) => (p?.node != null ? (ids.has(String(p.node)) ? { ...p, node: String(p.node) } : null) : p && Number.isFinite(+p.x) && Number.isFinite(+p.y) ? { x: +p.x, y: +p.y } : null);
  return { nodes, edges: (doc?.edges || []).filter((e) => e && e.id != null).slice(0, most).map((e) => ({ ...e, id: String(e.id), from: end(e.from), to: end(e.to) })).filter((e) => e.from && e.to) };
}

// ── JSON Canvas ──
const JC = { 1: 'red', 2: 'caramel', 3: 'cheese', 4: 'matcha', 5: 'sea', 6: 'taro' };
export function fromJSONCanvas(json) {
  const lost = tally(), color = (c) => JC[c] || (hex(c) ? c : null), nodes = json.nodes.flatMap((n, i) => {
    const box = { id: String(n.id), x: n.x, y: n.y, w: n.width, h: n.height, z: i + 1 }, c = color(n.color), look = { fill: c ? (hex(c) ? c : c + '-soft') : 'surface', stroke: c || 'line' };
    if (n.type === 'group') return [{ ...box, z: i - 1e5, type: 'frame', data: { title: n.label || '' }, style: look }];
    if (n.type === 'link') { if (/^https?:/i.test(n.url || '')) return [{ ...box, type: 'web', data: { url: n.url } }]; lost.add('網址'); return []; }
    if (n.type === 'file') return [{ ...box, type: 'shape', data: { shape: 'document', text: String(n.file || '').split('/').pop() }, style: look }];
    if (n.type === 'text') return [{ ...box, type: 'shape', data: { shape: 'round', text: String(n.text || '').replace(/^#+\s*/gm, '').replace(/\*\*(.+?)\*\*/g, '$1') }, style: { ...look, align: 'left', valign: 'top' } }];
    lost.add(n.type); return [];
  }), ids = new Set(nodes.map((n) => n.id));
  const edges = (json.edges || []).filter((e) => ids.has(String(e.fromNode)) && ids.has(String(e.toNode))).map((e, i) => ({ id: String(e.id || 'e' + i), from: { node: String(e.fromNode), ...(e.fromSide ? { side: e.fromSide } : {}) }, to: { node: String(e.toNode), ...(e.toSide ? { side: e.toSide } : {}) }, kind: 'curve', arrow: e.toEnd === 'none' ? 'none' : e.fromEnd === 'arrow' ? 'both' : 'end', color: color(e.color) || 'ink-3', label: e.label || '' }));
  return { title: '', doc: { nodes, edges }, files: {}, notes: lost.list() };
}
export function toJSONCanvas(doc, titleOf) {
  const back = Object.fromEntries(Object.entries(JC).map(([k, v]) => [v, k])), color = (v) => { const t = String(v || '').replace(/-soft$/, ''); return back[t] ? { color: back[t] } : hex(v) ? { color: v } : {}; }, real = doc.nodes.filter((n) => !['group', 'ink', 'path'].includes(n.type) && !n.hidden), ids = new Set(real.map((n) => n.id));
  return { nodes: real.map((n) => ({ id: n.id, x: Math.round(n.x), y: Math.round(n.y), width: Math.round(n.w), height: Math.round(n.h), ...(n.type === 'frame' || n.data?.shape === 'lane' ? { type: 'group', label: n.data.title || n.data.text || '' } : n.type === 'web' ? { type: 'link', url: n.data.url } : { type: 'text', text: titleOf(n) }), ...color(n.style?.fill) })), edges: doc.edges.filter((e) => ids.has(e.from.node) && ids.has(e.to.node)).map((e) => ({ id: e.id, fromNode: e.from.node, toNode: e.to.node, ...(e.from.side ? { fromSide: e.from.side } : {}), ...(e.to.side ? { toSide: e.to.side } : {}), ...(e.arrow === 'none' ? { toEnd: 'none' } : e.arrow === 'both' ? { fromEnd: 'arrow' } : {}), ...(e.label ? { label: e.label } : {}), ...color(e.color) })) };
}
