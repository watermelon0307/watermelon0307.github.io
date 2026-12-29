// 便利貼：一張是一個 sticky 物件；一面牆是一個 wall 物件，只記名稱和牆上額外畫的東西（連線、外框、手寫字）。
// 沒有指定牆的都在「隨手貼」。同一張在「排好」和「自由貼」看到的是同一個物件，只是擺法不同。
import { loadDraft as loadCalendarDraft } from '../calendar/draft-loader.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { today, diffDays } from '../../core/time.mjs';

export const PAPERS = [['cream', '奶油黃', 'cheese'], ['pink', '莓果粉', 'strawberry'], ['blue', '湖水藍', 'sea'], ['green', '抹茶綠', 'matcha'], ['purple', '芋頭紫', 'taro'], ['orange', '焦糖橘', 'caramel'], ['white', '白', 'surface']];
export const toneOf = (style) => PAPERS.find((p) => p[0] === style)?.[2] || 'cheese';
const fillOf = (style) => (style === 'white' ? 'surface' : toneOf(style) + '-soft'), styleOf = (fill) => PAPERS.find((p) => fillOf(p[0]) === fill)?.[0];
export const SIZE = 190, GAP = 24;

const alive = (id) => (id && store.has(id) && !store.get(id).deletedAt ? id : null);
export const walls = () => store.all('wall').filter((w) => !w.main).sort((a, b) => (a.order || 0) - (b.order || 0) || a.createdAt.localeCompare(b.createdAt));
const mainWall = () => store.all('wall').find((w) => w.main);
export const wallOf = (id) => (id ? store.get(id) : mainWall()) || null;
export const wallName = (id) => (id ? titleOf(store.get(id) || {}) || '沒有名稱' : '隨手貼');
const byOrder = (a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (a.order ?? 0) - (b.order ?? 0) || b.createdAt.localeCompare(a.createdAt);
/** 這面牆上的便利貼：釘選的在前，再照自己排的順序，新的在前 */
export const onWall = (id = null) => store.all('sticky').filter((o) => (alive(o.wallId) || null) === (id || null)).sort(byOrder);
export const headOf = (o) => (o.content || '').split('\n').find((l) => l.trim())?.replace(/^\s*(?:\[[ x]?\]|[-*•☐☑])\s*/i, '').trim().slice(0, 40) || '空白便利貼';

// ── 一張 ──
/** 勾選框存成看得懂的字，畫布、匯出、複製出去都一樣；打 [ ] 也認得 */
export const boxes = (t = '') => t.replace(/^(\s*)\[( |x)?\][ \t]*/gim, (_, sp, x) => sp + (/x/i.test(x || '') ? '☑ ' : '☐ '));
export function stick(content = '', { wallId = null, style, ...more } = {}, opts = {}) {
  const l = onWall(wallId), first = l.find((o) => !o.pinned); return store.create('sticky', { content: boxes(content), wallId, style: style || PAPERS[l.length % 6][0], order: first ? (first.order ?? 0) - 1 : 0, x: null, y: null, w: SIZE, h: SIZE, ...more }, { label: '貼一張便利貼', ...opts });
}
export const write = (id, content) => store.update(id, { content }, { label: '改便利貼', merge: 'sticky' + id });
export const paint = (ids, style) => store.updateMany([].concat(ids), { style }, { label: '換顏色' });
export const pin = (id) => store.update(id, (o) => ({ ...o, pinned: !o.pinned }), { label: '釘選' });
export const peel = (ids) => { ids = [].concat(ids); store.remove(ids, { label: ids.length > 1 ? `撕掉 ${ids.length} 張便利貼` : '撕掉便利貼' }); };
/** 換順序：放到 before 前面；沒有就排到最後 */
export function sortTo(wallId, id, before) {
  const l = onWall(wallId).filter((o) => o.id !== id), i = before ? l.findIndex((o) => o.id === before) : l.length, me = store.peek(id); l.splice(i < 0 ? l.length : i, 0, me);
  store.tx('排便利貼', () => l.forEach((o, n) => { if (o.order !== n) store.update(o.id, { order: n }); if (o.id === id && before && !!store.peek(before).pinned !== !!o.pinned) store.update(id, { pinned: !!store.peek(before).pinned }); }));
}
export const moveTo = (ids, wallId) => store.updateMany([].concat(ids), { wallId, x: null, y: null, parentId: null }, { label: '換一面牆' });

// ── 可以勾的行：「☐ 買牛奶」 ──
export const linesOf = (o) => boxes(o.content || '').split('\n').map((t, i) => { const m = /^\s*([☐☑])\s*(.*)$/.exec(t); return m ? { i, box: true, on: m[1] === '☑', text: m[2] } : { i, text: t }; });
export const tick = (id, i) => store.update(id, (o) => { const l = boxes(o.content).split('\n'); l[i] = l[i].replace(/[☐☑]/, (m) => (m === '☑' ? '☐' : '☑')); o.content = l.join('\n'); }, { label: '勾選' });

// ── 變成別的東西：原本那張撕掉，可以一次復原 ──
const rest = (o) => { const l = boxes(o.content || '').split('\n').map((s) => s.trim()).filter(Boolean); return { title: headOf(o), more: l.slice(1) }; };
export async function turn(id, to) {
  const o = store.peek(id), { runTool } = await import('../../core/registry.mjs'), { title, more } = rest(o); if (!o.content?.trim()) throw new Error('這張還是空白的');
  const g = await store.gather(`便利貼變成${{ task: '待辦', event: '日程', note: '筆記' }[to]}`, async () => {
    let r;
    if (to === 'note') r = await runTool('create_note', { title, content: more.map((s) => s.replace(/^[☐☑]/, (m) => (m === '☑' ? '- [x]' : '- [ ]'))).join('\n') }, { source: 'user' });
    else { const D = await loadCalendarDraft(), a = D.readAs(to, title), base = Object.fromEntries(Object.entries(a).filter(([, v]) => v !== undefined && v !== '')); r = await runTool(to === 'task' ? 'create_task' : 'create_event', to === 'task' ? { ...base, ...(o.due && !base.due && { due: o.due }), ...(more.length && { checklist: more.map((s) => s.replace(/^[-*•☐☑]\s*/, '')) }) } : { ...base, date: base.date || o.due || today(), ...(!base.start && { allDay: true }), ...(more.length && { note: more.join('\n') }), conflict: 'keep' }, { source: 'user' }); }
    store.remove([id], { label: '變成別的東西' }); return r;
  });
  return { ...g.out, undoId: g.undoId };
}
export const dueSoon = () => store.where('sticky', (o) => o.due && o.due <= today()), late = (o) => o.due && diffDays(today(), o.due) < 0;

// ── 牆 ──
export const addWall = (title) => store.create('wall', { title, order: walls().length + 1 }, { label: '新增一面牆' });
export const renameWall = (id, title) => store.update(id, { title }, { label: '改名' });
export function dropWall(id, keep) { store.tx('拿掉一面牆', () => { const l = onWall(id); if (keep) moveTo(l.map((o) => o.id), null); else store.remove(l.map((o) => o.id)); store.remove([id]); }); }

// ── 自由貼：物件 ↔ 畫布 ──
const KEEP = ['parentId', 'groupId', 'locked', 'hidden'];
/** 沒擺過的排在已經擺好的下面 */
export function docOf(id, wide = 5) {
  const l = onWall(id).slice().reverse(), w = wallOf(id), extra = w?.extra || {}, nodes = [...(extra.nodes || [])], left = []; let bottom = -Infinity, x0 = 0;
  for (const o of l) { if (o.x == null) { left.push(o); continue; } nodes.push(node(o, o.x, o.y)); if (o.y + o.h > bottom) bottom = o.y + o.h; x0 = Math.min(x0, o.x); }
  const y0 = bottom === -Infinity ? 0 : bottom + GAP * 2; left.reverse().forEach((o, i) => nodes.push(node(o, x0 + (i % wide) * (SIZE + GAP), y0 + Math.floor(i / wide) * (SIZE + GAP))));
  return { nodes, edges: extra.edges || [], view: settings.peek('sticky.cam', {})[id || 'main'] || null };
}
const node = (o, x, y) => ({ id: o.id, type: 'sticky', x, y, w: o.w || SIZE, h: o.h || SIZE, rot: o.r || 0, z: o.z || 1, ...Object.fromEntries(KEEP.filter((k) => o[k]).map((k) => [k, o[k]])), data: { text: o.content || '' }, style: { fill: fillOf(o.style), ...(o.look || {}) } });
export function saveDoc(id, next, patches, label) {
  const touched = new Set(patches.filter((p) => p.kind === 'node').map((p) => p.id)), has = new Map(onWall(id).map((o) => [o.id, o]));
  store.tx(label || '擺放便利貼', () => {
    // 畫面上算出來的位置，一動就全部記下來，免得下次打開又重排
    for (const n of next.nodes) if (n.type === 'sticky' && (touched.has(n.id) || has.get(n.id)?.x == null)) {
      const { fill, ...look } = n.style || {}, v = { x: n.x, y: n.y, w: n.w, h: n.h, r: n.rot || 0, z: n.z || 0, ...Object.fromEntries(KEEP.map((k) => [k, n[k] ?? null])), content: boxes(n.data?.text || ''), style: styleOf(fill) || 'cream', look: Object.keys(look).length ? look : null };
      if (has.has(n.id)) store.update(n.id, v); else store.create('sticky', { ...v, id: n.id, wallId: id || null, order: Math.min(0, ...[...has.values()].map((o) => o.order ?? 0)) - 1 });
    }
    const gone = patches.filter((p) => p.op === 'del' && p.kind === 'node' && has.has(p.id)).map((p) => p.id); if (gone.length) store.remove(gone);
    const w = wallOf(id), ids = new Set(next.nodes.map((n) => n.id)), extra = { nodes: next.nodes.filter((n) => n.type !== 'sticky'), edges: next.edges.filter((e) => [e.from, e.to].every((p) => !p.node || ids.has(p.node))) }, was = w?.extra || { nodes: [], edges: [] };
    if (JSON.stringify(extra) !== JSON.stringify(was)) { if (w) store.update(w.id, { extra }); else store.create('wall', { main: true, title: '隨手貼', extra }); }
  });
}
/** 鏡頭停在哪裡記在這台裝置上：不算改內容，不進復原 */
export const saveView = (id, view) => settings.set('sticky.cam', (o = {}) => ({ ...o, [id || 'main']: view }));
