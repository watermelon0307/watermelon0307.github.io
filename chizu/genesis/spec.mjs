// 應用規格的基本動作：空白的應用、走訪節點、插入、搬移、刪除、複製。都是純函式：不改傳進來的，沒動到的部分沿用同一份。
import { shortId } from '../core/id.mjs';

export const FORMAT = 'chizu-app/1';
export const RESERVED = new Set(['vars', 'item', 'index', 'form', 'record', 'page', 'params', 'args', 'app', 'user', 'now', 'today', 'event', 'error', 'result', 'true', 'false', 'null', 'and', 'or', 'not']);
export const isId = (s) => typeof s === 'string' && /^[a-z][a-z0-9_]*$/.test(s) && !RESERVED.has(s);
export const nodeId = () => 'n_' + shortId(6);
export const list = (v) => (Array.isArray(v) ? v : v === null || v === undefined || v === '' ? [] : [v]);
export const uniqueId = (base, taken) => { const used = new Set(taken); let id = isId(base) ? base : 'x', n = 2; while (used.has(id)) id = `${isId(base) ? base : 'x'}_${n++}`; return id; };

export const blankApp = (patch = {}) => ({
  format: FORMAT, name: '新的應用', desc: '', icon: 'app-window', color: 'cheese', version: '1.0.0', author: '',
  theme: { id: 'auto', mode: 'auto', accent: null, round: 'normal' }, nav: { type: 'bottom' }, tables: [], vars: [],
  pages: [{ id: 'home', title: '首頁', icon: 'house', children: [] }], dialogs: [], actions: [], automations: [], assistant: null, on: {}, ...patch
});

/** 全部的「畫面」：頁與對話框。 */
export const screens = (spec) => [...spec.pages.map((o) => ({ kind: 'page', o })), ...spec.dialogs.map((o) => ({ kind: 'dialog', o }))];
export const screenOf = (spec, id) => screens(spec).find((s) => s.o.id === id) || null;
/** 走過每一個節點：fn(node, { parent, screen, index, depth })。回傳 false 就不往裡面走。 */
export function walk(nodes, fn, info = { parent: null, screen: null, depth: 0 }) { nodes.forEach((node, index) => { if (fn(node, { ...info, index }) !== false && node.children) walk(node.children, fn, { ...info, parent: node, depth: info.depth + 1 }); }); }
export const walkApp = (spec, fn) => screens(spec).forEach(({ o, kind }) => walk(o.children || [], fn, { parent: null, screen: o, kind, depth: 0 }));
export function findNode(spec, id) { let hit = null; walkApp(spec, (node, info) => { if (hit) return false; if (node.id === id) hit = { node, ...info }; return !hit; }); return hit; }
/** 從最外層到這個節點的一串（不含自己） */
export function parentsOf(spec, id) { const out = []; for (let at = findNode(spec, id)?.parent; at; at = findNode(spec, at.id)?.parent) out.unshift(at); return out; }

// ---------- 改 ----------
function mapNodes(nodes, fn) {
  let changed = false; const out = [];
  for (const n of nodes) { const r = fn(n); if (r === null) { changed = true; continue; } let next = r === undefined ? n : r; if (next === n && n.children?.length) { const kids = mapNodes(n.children, fn); if (kids !== n.children) next = { ...n, children: kids }; } if (Array.isArray(next)) { out.push(...next); changed = true; } else { out.push(next); if (next !== n) changed = true; } }
  return changed ? out : nodes;
}
const mapScreens = (spec, fn) => { const each = (l) => { const next = l.map((o) => { const kids = fn(o.children || [], o); return kids === (o.children || []) ? o : { ...o, children: kids }; }); return next.some((o, i) => o !== l[i]) ? next : l; }; const pages = each(spec.pages), dialogs = each(spec.dialogs); return pages === spec.pages && dialogs === spec.dialogs ? spec : { ...spec, pages, dialogs }; };
/** 換掉某個節點：patch 是要改的欄位，或 (節點) => 新節點 */
export const updateNode = (spec, id, patch) => mapScreens(spec, (kids) => mapNodes(kids, (n) => (n.id === id ? (typeof patch === 'function' ? patch(n) : { ...n, ...patch }) : undefined)));
export const removeNodes = (spec, ids) => { const gone = new Set(list(ids)); return mapScreens(spec, (kids) => mapNodes(kids, (n) => (gone.has(n.id) ? null : undefined))); };
/** 放進去。into 是容器節點的 id，或頁、對話框的 id；index 省略就放最後 */
export function insertNodes(spec, nodes, { into, index } = {}) {
  const put = (kids = []) => { const at = index === undefined || index === null ? kids.length : Math.max(0, Math.min(index, kids.length)); return [...kids.slice(0, at), ...nodes, ...kids.slice(at)]; }, s = screenOf(spec, into);
  if (s) return patchScreen(spec, into, { children: put(s.o.children) });
  return updateNode(spec, into, (n) => ({ ...n, children: put(n.children) }));
}
/** 搬到別的地方。搬進自己裡面會回傳原本的規格 */
export function moveNodes(spec, ids, { into, index } = {}) {
  ids = list(ids); const picked = ids.map((id) => findNode(spec, id)).filter(Boolean); if (!picked.length || ids.includes(into) || parentsOf(spec, into).some((p) => ids.includes(p.id))) return spec;
  // 在同一個容器往後搬時，前面拿掉幾個，位置就要往前補幾個
  const before = index === undefined || index === null ? 0 : picked.filter((p) => (p.parent ? p.parent.id : p.screen.id) === into && p.index < index).length;
  return insertNodes(removeNodes(spec, ids), picked.map((p) => p.node), { into, index: index === undefined || index === null ? undefined : index - before });
}
/** 同樣的內容、全新的 id */
export const freshIds = (node) => ({ ...structuredClone(node), id: nodeId(), ...(node.children ? { children: node.children.map(freshIds) } : null) });
export function duplicateNode(spec, id) { const hit = findNode(spec, id); if (!hit) return { spec, id }; const copy = freshIds(hit.node); return { spec: insertNodes(spec, [copy], { into: hit.parent?.id || hit.screen.id, index: hit.index + 1 }), id: copy.id }; }
/** 往前（-1）或往後（1）一格；已經在最邊邊時，移到上一層旁邊 */
export function nudgeNode(spec, id, dir) {
  const hit = findNode(spec, id); if (!hit) return spec; const into = hit.parent?.id || hit.screen.id, kids = (hit.parent || hit.screen).children, to = hit.index + dir;
  if (to >= 0 && to < kids.length) return moveNodes(spec, id, { into, index: dir > 0 ? to + 1 : to });
  if (!hit.parent) return spec; const up = findNode(spec, hit.parent.id); return moveNodes(spec, id, { into: up.parent?.id || up.screen.id, index: up.index + (dir > 0 ? 1 : 0) });
}
export function patchScreen(spec, id, patch) { const each = (l) => l.map((o) => (o.id === id ? { ...o, ...(typeof patch === 'function' ? patch(o) : patch) } : o)); return { ...spec, pages: each(spec.pages), dialogs: each(spec.dialogs) }; }
export const patchIn = (spec, key, id, patch) => ({ ...spec, [key]: spec[key].map((o) => (o.id === id ? { ...o, ...(typeof patch === 'function' ? patch(o) : patch) } : o)) });
/** 規格裡的每一段步驟：fn(步驟陣列, { where, node?, screen?, event }) */
export function walkSteps(spec, fn) {
  const each = (on, where) => { for (const [event, steps] of Object.entries(on || {})) if (Array.isArray(steps)) fn(steps, { ...where, event }); };
  each(spec.on, { where: 'app' }); for (const t of spec.tables) each(t.on, { where: 'table', table: t }); for (const a of spec.actions) fn(a.steps || [], { where: 'action', action: a, event: 'run' });
  for (const { o, kind } of screens(spec)) { each(o.on, { where: kind, screen: o }); if (o.every?.do) fn(o.every.do, { where: kind, screen: o, event: 'every' }); }
  walkApp(spec, (node, { screen }) => each(node.on, { where: 'node', node, screen }));
}
/** 步驟裡的步驟也走（條件、迴圈、抓錯） */
export function eachStep(steps, fn, path = []) { steps.forEach((s, i) => { if (!s || typeof s !== 'object') return; const p = [...path, i]; fn(s, p); for (const k of STEP_KIDS) if (Array.isArray(s[k])) eachStep(s[k], fn, [...p, k]); for (const [j, c] of list(s.cases).entries()) if (Array.isArray(c?.do)) eachStep(c.do, fn, [...p, 'cases', j, 'do']); }); }
export const STEP_KIDS = ['then', 'else', 'steps', 'catch'];
