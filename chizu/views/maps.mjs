// 心智圖（從分組或上下層長出分支）和關係圖（誰連到誰）。兩個都是看的，點下去打開那一筆。
import { html, useMemo, useRef } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { kindInfo, iconOf, titleOf } from '../core/registry.mjs';
import { MindMap } from '../graph/mind.mjs';
import { GraphView } from '../graph/view.mjs';
import { openObject } from '../core/ui.mjs';
import { optionOf, isLink } from './fields.mjs';
import { colorOf } from './card.mjs';

export const parentField = (source, id) => source.field(id) || source.fields.find((f) => f.type === 'relation' && f.relation?.many === false && (f.id === 'parentId' || (source.collection && f.relation.collectionId === source.collection.id)));
/** 上下層：每一筆放在它的上層底下；繞圈的、上層不在這裡的，當成最上層 */
export function treeOf(source, items, f) { const ids = new Map(items.map((o) => [o.id, o])), kids = new Map(), up = (o) => { const p = f && [].concat(source.get(o, f.id) ?? [])[0]; return p && p !== o.id && ids.has(p) ? p : null; }, loops = (o) => { const s = new Set([o.id]); let p = up(o); while (p) { if (s.has(p)) return true; s.add(p); p = up(ids.get(p)); } return false; }; for (const o of items) { const p = loops(o) ? null : up(o); if (!kids.has(p)) kids.set(p, []); kids.get(p).push(o); } return kids; }

const TONES = ['cheese', 'sea', 'matcha', 'taro', 'strawberry', 'caramel', 'cocoa'];
export function Mind({ source, view, onView, data, open }) {
  const pf = view.opts?.parent !== undefined || !view.group ? parentField(source, view.opts?.parent) : null, h = useRef(), leaf = (o) => ({ id: o.id, text: source.title(o), link: '#item:' + o.id, plain: true, icon: o.icon || undefined, children: [] });
  const tree = useMemo(() => { const root = { id: 'root', text: source.name, children: [] }; if (pf) { const k = treeOf(source, data.items, pf), grow = (o, d) => ({ ...leaf(o), collapsed: d > 1 && (k.get(o.id)?.length || 0) > 6, children: (k.get(o.id) || []).map((x) => grow(x, d + 1)) }); root.children = (k.get(null) || []).slice(0, 200).map((o, i) => ({ ...grow(o, 0), color: TONES[i % 7] })); } else if (data.groups) root.children = data.groups.filter((g) => g.items.length).map((g, i) => ({ id: 'g' + g.id, text: g.name, color: g.color && !g.color.startsWith('c-') ? g.color : TONES[i % 7], collapsed: g.items.length > 30, children: g.items.slice(0, 200).map(leaf) })); else root.children = data.items.slice(0, 200).map((o, i) => ({ ...leaf(o), color: TONES[i % 7] })); return root; }, [source, data, pf]);
  return html`<div class="vw-fig"><${MindMap} key=${source.id} value=${tree} readOnly handle=${h} label=${source.name} options=${{ structure: view.opts?.structure || 'both', look: view.opts?.look || 'soft' }} onOptions=${(x) => onView({ opts: { ...view.opts, ...x } })} onLink=${(link) => { const o = source.item(String(link?.url || link).replace(/^#item:/, '')); if (o) open(o); }} /></div>`;
}
export function Graph({ source, view, data, open }) {
  const links = source.fields.filter(isLink), out = !!view.opts?.links, color = source.field(view.color);
  const { nodes, edges } = useMemo(() => {
    const mixed = out || new Set(data.items.map((o) => o.kind)).size > 1, nodes = new Map(data.items.map((o) => { const v = color && [].concat(source.get(o, color.id) ?? [])[0]; return [o.id, { id: o.id, title: source.title(o), icon: o.icon || (mixed ? iconOf(o) : undefined), kind: o.kind, color: colorOf(source, view, o).replace(/^[tc]-/, '') || undefined, tags: o.tags, group: color ? optionOf(color, v)?.name || (v ? String(v) : '沒填') : undefined, time: o.createdAt }]; })), edges = [], seen = new Set();
    const link = (from, to, rel) => { if (!nodes.has(to)) { const t = out && store.peek(to); if (!t || t.deletedAt) return; nodes.set(to, { id: to, title: titleOf(t), icon: iconOf(t), kind: t.kind, color: kindInfo(t.kind).color }); } const k = from < to ? from + to : to + from; if (seen.has(k)) return; seen.add(k); edges.push({ from, to, rel, directed: true }); };
    for (const o of data.items) { for (const f of links) for (const to of [].concat(source.get(o, f.id) ?? [])) if (typeof to === 'string') link(o.id, to, f.name); for (const l of o.links || []) link(o.id, l.to, l.rel); } return { nodes: [...nodes.values()], edges };
  }, [source, data.items, view.color, out]);
  return html`<div class="vw-fig"><${GraphView} nodes=${nodes} edges=${edges} label=${source.name} options=${{ colorBy: color ? 'group' : 'auto', showRel: edges.length < 40, groupTones: Object.fromEntries((color?.options || []).map((x) => [x.name, String(x.color || '').replace(/^c-/, '')])) }} onOpen=${(n) => { const o = source.item(n.id); if (o) open(o); else { const t = store.peek(n.id); if (t) openObject(t); } }} />${!edges.length && html`<p class="vw-none is-over">還沒有互相連起來。加一個「關聯」欄位，連過之後線就會出現。</p>`}</div>`;
}
