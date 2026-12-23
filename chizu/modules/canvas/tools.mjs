// 芝芝（和指令列、自動化）用的工具。改之前先留一份版本；畫面上正開著的那張會即時跟著變。
import { store } from '../../core/store.mjs';
import { route } from '../../core/router.mjs';
import { titleOf, routeOf, canShareWithAI } from '../../core/registry.mjs';
import { snapshot } from '../../core/versions.mjs';
import { download } from '../../core/ui.mjs';
import { applyPatches, newId } from '../../canvas/surface.mjs';
import { startOf, STARTS } from './starts.mjs';
import { boundsOf, fresh } from './make.mjs';
import { diffDocs, fitPatches } from './doc.mjs';
import { readText, toDoc, isEmptyDiagram, mindDoc, relayout, readDoc } from './diagram/index.mjs';
import { REF_SIZE } from './nodes.mjs';
import { outline } from './import.mjs';
import { settleGrid, settleTypes, settleRows } from './tidy.mjs';

const say = (text) => { throw new Error(text); }, NOTE = 180, GAP = 20, TONES = ['cheese-soft', 'strawberry-soft', 'matcha-soft', 'sea-soft', 'taro-soft'];
/** 沒說哪一張就是現在打開的；沒有打開的就請對方說清楚，不要亂猜 */
function pick(id, ctx) { const o = find(id); if (ctx?.source === 'ai' && !canShareWithAI(o)) say('這張畫布設成不給芝芝看'); return o; }
function find(id) {
  const now = route.peek(), at = id || (['canvas', 'flowroom'].includes(now.id) && now.path?.[0]), o = at && store.peek(at); if (o && !o.deletedAt && o.kind === 'canvas') return o;
  const named = id && store.all('canvas').find((x) => titleOf(x) === id); return named || say(id ? '找不到這張畫布' : '要放在哪一張畫布？先打開一張，或告訴我名字');
}
const stickies = (texts, at = { x: 0, y: 0 }) => { const cols = Math.min(5, Math.ceil(Math.sqrt(texts.length))); return texts.map((text, i) => ({ id: newId('n'), type: 'sticky', x: at.x + (i % cols) * (NOTE + GAP), y: at.y + Math.floor(i / cols) * (NOTE + GAP), w: NOTE, h: NOTE, z: i + 1, data: { text: String(text).slice(0, 2000) }, style: { fill: TONES[i % TONES.length] } })); };
const create = (title, doc, more = {}) => store.create('canvas', { title, doc, count: doc.nodes.length, mode: 'free', ...more }, { label: '新增畫布' });
/** 存回去並附上復原：只把這次改的倒回去，之後手動加的不會跟著不見 */
async function write(o, doc, label, message, more = {}) {
  await snapshot(o.id, '芝芝修改前', { force: true }); const before = store.peek(o.id).doc; store.update(o.id, { doc: { ...before, ...doc }, count: doc.nodes.length }, { label, undo: false }); const back = diffDocs(doc, before);
  return { message, ids: [o.id], open: routeOf(o), undo: () => { const now = store.peek(o.id)?.doc; if (!now) return; const next = applyPatches({ nodes: now.nodes, edges: now.edges }, fitPatches(back, { node: (id) => now.nodes.find((n) => n.id === id), edge: (id) => now.edges.find((e) => e.id === id) })); store.update(o.id, { doc: { ...now, ...next }, count: next.nodes.length }, { undo: false, label: '復原' }); }, ...more };
}
const summary = (doc) => ({ 物件: doc.nodes.filter((n) => n.type !== 'group').length, 連線: doc.edges.length });

export async function create_canvas({ title = '', start = '', items = [], outline: text = '' }) {
  const st = start && (startOf(start) || STARTS.find((s) => s.name === start)); if (start && !st) say(`沒有「${start}」這種起點。可以用：${STARTS.map((s) => s.id).join('、')}`);
  const doc = text.trim() ? mindDoc(outline(text)) : st ? st.make() : { nodes: [], edges: [] }, notes = items.filter((v) => String(v).trim()).slice(0, 200), box = doc.nodes.length ? boundsOf(doc) : null;
  if (notes.length) doc.nodes = [...doc.nodes, ...stickies(notes, box ? { x: box.x, y: box.y + box.h + 60 } : undefined)];
  const o = create(title || (text.trim() ? doc.nodes[0].data.text : st?.name) || '', doc, st?.mode ? { mode: st.mode } : {});
  return { message: `開好了「${titleOf(o)}」`, data: { id: o.id, 名稱: titleOf(o), ...summary(doc) }, ids: [o.id], open: routeOf(o) };
}
export async function add_to_canvas({ canvas, notes = [], objects = [], diagram = '' }, ctx = {}) {
  const o = pick(canvas, ctx); if (o.locked) say('這張畫布鎖定了，要先解除鎖定');
  const doc = { nodes: o.doc.nodes.slice(), edges: o.doc.edges.slice() }, box = doc.nodes.length ? boundsOf(doc) : { x: 0, y: 0, w: 0, h: -60 }, top = Math.max(0, ...doc.nodes.map((n) => n.z || 0)), lost = []; let x = box.x; const y = box.y + box.h + 60, count = doc.nodes.length;
  const put = (nodes, edges = []) => { if (!nodes.length) return; const b = boundsOf({ nodes, edges }), dx = x - b.x, dy = y - b.y; doc.nodes.push(...nodes.map((n) => ({ ...n, x: n.x + dx, y: n.y + dy, z: top + (n.z || 1), born: Date.now() }))); doc.edges.push(...edges.map((e) => ({ ...e, from: e.from.node ? e.from : { x: e.from.x + dx, y: e.from.y + dy }, to: e.to.node ? e.to : { x: e.to.x + dx, y: e.to.y + dy }, born: Date.now() }))); x += b.w + 60; };
  put(stickies(notes.filter((v) => String(v).trim()).slice(0, 200)));
  const refs = objects.map((id) => store.peek(id) || (lost.push(id), null)).filter((t) => t && !t.deletedAt && (ctx.source !== 'ai' || canShareWithAI(t))).slice(0, 100); put(refs.map((t, i) => { const [w, h] = REF_SIZE[t.kind] || [280, 84]; return { id: newId('n'), type: 'ref', ref: t.id, x: 0, y: i * 150, w, h, z: i + 1, data: {}, style: {} }; }));
  if (diagram.trim()) { const d = readText(diagram); if (isEmptyDiagram(d)) say('看不出這段文字的步驟，用箭頭把它們連起來'); const made = fresh(toDoc(d), newId, null); put(made.nodes, made.edges); }
  if (doc.nodes.length === count) say(lost.length ? '找不到要放上去的資料' : '沒有說要放什麼');
  refs.forEach((t) => { try { store.link(o.id, t.id, '相關'); } catch { /* 已經連過了 */ } });
  return write(o, doc, '放到畫布上', `放了 ${doc.nodes.filter((n) => n.type !== 'group').length - o.doc.nodes.filter((n) => n.type !== 'group').length} 樣東西到「${titleOf(o)}」`, { data: { id: o.id, ...summary(doc), ...(lost.length ? { 找不到: lost } : {}) } });
}
// 步驟陣列 → 圖。{ text, next:[{ label, to }] } 的 to 是另一步的名字；沒寫 next 就接下一個
function fromSteps(steps, dir) {
  const list = steps.map((s) => (typeof s === 'string' ? { text: s } : s)).filter((s) => s?.text?.trim()), nodes = [], edges = [], by = new Map();
  const node = (text, ask) => { const t = text.trim(); if (!by.has(t)) { const n = { id: 's' + (nodes.length + 1), text: t, shape: 'round' }; nodes.push(n); by.set(t, n); } const n = by.get(t); if (ask || /[?？]$/.test(t)) n.shape = 'diamond'; return n; };
  list.forEach((s) => node(s.text, (s.next || []).length > 1)); if (nodes[0]?.shape === 'round') nodes[0].shape = 'pill';
  list.forEach((s, i) => { const from = by.get(s.text.trim()), to = s.next ? s.next.filter((n) => n?.to?.trim()) : list[i + 1] ? [{ to: list[i + 1].text }] : []; for (const n of to) edges.push({ from: from.id, to: node(n.to).id, text: n.label || '', line: 'solid', start: 'none', end: 'arrow' }); });
  return { type: 'flow', dir, title: '', nodes, edges, groups: [], notes: [] };
}
export async function draw_flowchart({ title = '', text = '', steps = [], direction }) {
  const d = steps.length ? fromSteps(steps, direction || 'TB') : readText(text); if (isEmptyDiagram(d)) say('看不出步驟。可以寫成「登入 → 驗證 ? 成功 → 首頁 : 錯誤 → 重試」，或給我一個步驟清單');
  if (direction) d.dir = direction; const doc = toDoc(d), o = create(title || d.title || d.nodes?.[0]?.text || '流程圖', doc, { mode: 'flow', dir: d.dir || 'TB', source: steps.length ? '' : text });
  return { message: `畫好了「${titleOf(o)}」，${doc.nodes.length} 個節點`, data: { id: o.id, ...summary(doc), ...(d.notes?.length ? { 提醒: d.notes } : {}) }, ids: [o.id], open: routeOf(o) };
}

function plan(o, how) {
  const doc = { nodes: o.doc.nodes, edges: o.doc.edges }, linked = doc.edges.some((e) => e.from.node && e.to.node), way = how === 'auto' || !how ? (linked ? 'flow' : 'grid') : how;
  const patches = way === 'flow' ? relayout(doc, { dir: o.dir || 'TB' }) : ({ grid: settleGrid, type: settleTypes, rows: settleRows })[way](doc);
  return { way, patches, next: applyPatches(doc, patches) };
}
const WAY = { flow: '照連線排好', grid: '排成格子', type: '同一種放在一起', rows: '拉直成一列一列' };
export async function organize_preview({ canvas, how }, ctx) { const o = pick(canvas, ctx), p = plan(o, how), a = boundsOf(o.doc), b = boundsOf(p.next), size = (v) => `${Math.round(v.w)} × ${Math.round(v.h)}`; return p.patches.length ? [{ title: titleOf(o), before: `${o.doc.nodes.length} 個物件，範圍 ${size(a)}`, after: `${WAY[p.way]}：移動 ${p.patches.length} 個，範圍 ${size(b)}。只改位置，內容不變` }] : `「${titleOf(o)}」已經很整齊了，不會有變動`; }
export async function organize_canvas({ canvas, how }, ctx) {
  const o = pick(canvas, ctx); if (o.locked) say('這張畫布鎖定了，要先解除鎖定'); if (!o.doc.nodes.length) say('這張畫布還是空的');
  const p = plan(o, how); if (!p.patches.length) return { message: `「${titleOf(o)}」已經很整齊了`, ids: [o.id], open: routeOf(o) };
  return write(o, p.next, '整理畫布', `「${titleOf(o)}」${WAY[p.way]}了，移動了 ${p.patches.length} 個`, { data: { id: o.id, 移動: p.patches.length } });
}
export async function export_canvas({ canvas, format = 'png', transparent = false, scale = 2 }, ctx = {}) {
  const o = pick(canvas, ctx); if (!o.doc.nodes.length && !o.doc.edges.length) say('這張畫布還是空的，沒有東西可以匯出');
  const { withCanvas, makeExport, mermaidOf, projectFile } = await import('./export.mjs');
  if (format === 'mermaid') { const text = mermaidOf(o, o.doc, { ai: ctx.source === 'ai' }); if (ctx.source !== 'ai') download(new Blob([text], { type: 'text/plain' }), titleOf(o) + '.mmd'); return { message: '轉成 Mermaid 了', data: { text }, ids: [o.id] }; }
  const r = format === 'json' ? { blob: new Blob([JSON.stringify(await projectFile(o))], { type: 'application/json' }), name: titleOf(o) + '.chizu.json', warnings: [] } : await withCanvas(o.id, (s) => makeExport(s, { format, transparent, scale: Math.max(1, Math.min(4, scale)), pages: 'frames' }));
  download(r.blob, r.name); return { message: `已下載「${r.name}」`, data: { 檔名: r.name, 大小: r.blob.size, ...(r.width ? { 寬: r.width, 高: r.height } : {}), ...(r.warnings?.length ? { 提醒: r.warnings } : {}) }, ids: [o.id] };
}
export const describe = (o) => { const d = readDoc(o.doc, { dir: o.dir || 'TB' }); return { ...summary(o.doc), 種類: d.type }; };
