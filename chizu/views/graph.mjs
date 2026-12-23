// 關係圖：每一筆是一個點，關聯欄位、負責人和手動連過的都是線。用來找誰牽連最多、誰落單。
import { html, useRef, useMemo } from '../core/lib.mjs';
import { cx, Chip, Toggle, Field, Btn, openObject, objectMenu, menu, addLink, toast } from '../core/ui.mjs';
import { store } from '../core/store.mjs';
import { titleOf, iconOf, kindInfo } from '../core/registry.mjs';
import { GraphView } from '../graph/view.mjs';
import { viewState, toggleIn } from './parts.mjs';
import { toneProps } from './cell.mjs';
import { NONE, nameOf, colorField, colorOf, paintOf, ColorPick, setPanel, itemMenu, pointAt } from './more-parts.mjs';

const linked = (source) => source.fields.filter((f) => ['relation', 'person'].includes(f.type) && !f.hidden);
setPanel('graph', ({ source, view, opt }) => { const list = linked(source), off = view.opts?.off || NONE; return html`<${ColorPick} source=${source} view=${view} opt=${opt} />${list.length > 0 && html`<div class="mv-yes"><small>用哪些欄位連線</small><div>${list.map((f) => html`<${Chip} key=${f.id} on=${!off.includes(f.id)} onClick=${() => opt({ off: toggleIn(off, f.id) })}>${f.name}</${Chip}>`)}</div></div>`}<${Field} label="顯示落單的" row><${Toggle} on=${view.opts?.alone !== false} label="顯示落單的" onChange=${(v) => opt({ alone: v })} /></${Field}><${Field} label="顯示關係名稱" row><${Toggle} on=${!!view.opts?.rel} label="顯示關係名稱" onChange=${(v) => opt({ rel: v })} /></${Field}>`; }, { noFields: true });

/** 點和線。自己這份資料用選項的顏色，連出去的東西照種類上色 */
export function network(source, items, { off = NONE, paint } = {}) {
  const nodes = new Map(), edges = new Map(), own = new Set(items.map((o) => o.id)), fields = linked(source).filter((f) => !off.includes(f.id));
  const put = (o) => { if (!nodes.has(o.id)) nodes.set(o.id, own.has(o.id) ? { id: o.id, title: nameOf(source, o), kind: source.kind, icon: o.icon, color: paint && colorOf(source, paint, o) ? paintOf(colorOf(source, paint, o)) : undefined, time: o.createdAt } : { id: o.id, title: titleOf(o), kind: o.kind, icon: iconOf(o), time: o.createdAt }); };
  const line = (from, to, rel) => { const key = [from, to].sort().join('|'); if (from !== to && !edges.has(key)) edges.set(key, { from, to, rel, directed: true }); };
  items.forEach(put);
  for (const o of items) {
    for (const f of fields) for (const id of [].concat(source.get(o, f.id) || NONE)) { const t = store.get(id); if (t && !t.deletedAt) { put(t); line(o.id, id, f.name); } }
    for (const l of store.linksOf(o.id)) { const t = store.get(l.id); if (!t || t.deletedAt) continue; put(t); if (l.dir === 'in') line(l.id, o.id, l.rel); else line(o.id, l.id, l.rel); }
  }
  return { nodes: [...nodes.values()], edges: [...edges.values()] };
}

export default function GraphOfView(p) {
  const { source, view, items, patch, open, readonly, narrow, auto } = p, opts = view.opts || {}, paint = colorField(source, view), handle = useRef(), spots = useRef(opts.spots);
  const { nodes, edges } = useMemo(() => network(source, items, { off: opts.off, paint }), [items, source, opts.off, paint?.id]), kinds = useMemo(() => Object.fromEntries([...new Set(nodes.map((n) => n.kind))].map((k) => [k, k === source.kind ? source.name : kindInfo(k).name])), [nodes]);
  const options = useMemo(() => ({ colorBy: paint ? 'auto' : 'none', orphans: opts.alone !== false, showRel: !!opts.rel, kindNames: kinds, positions: spots.current, embed: auto, tools: narrow ? ['zoom', 'card', 'search'] : ['search', 'zoom', 'legend', 'card'] }), [paint?.id, opts.alone, opts.rel, kinds, auto, narrow]);
  const show = (n) => { const o = source.item(n.id); if (o) open(o); else if (store.peek(n.id)) openObject(store.peek(n.id)); };
  const context = ({ node, x, y }) => {
    if (!node) return; const at = pointAt(x, y), o = source.item(node.id), link = { label: '連到別的東西', icon: 'link', run: () => addLink(node.id).catch((e) => toast(e.message, { tone: 'warn' })) };
    if (o) itemMenu(at, p, o, readonly ? NONE : [link]); else { const other = store.peek(node.id); if (other) menu(at, [{ label: '打開', icon: 'arrow-square-out', run: () => show(node) }, link, ...objectMenu(other)], { title: titleOf(other) }); }
  };
  const marks = useMemo(() => { const seen = new Set(items.flatMap((o) => source.get(o, paint?.id) ?? NONE)); return (paint?.options || NONE).filter((o) => seen.has(o.id)); }, [items, paint]);
  if (!items.length) return p.empty;
  return html`<div class=${cx('mv-gf', auto && 'is-auto')}><${GraphView} nodes=${nodes} edges=${edges} options=${options} onOpen=${show} onContext=${context} onLayout=${(pos) => { spots.current = pos; if (!readonly && nodes.length < 400) patch({ opts: { ...opts, spots: pos } }, viewState); }} handle=${handle} label=${`${source.name}的關係圖`} />
    ${marks.length > 0 && html`<ul class="mv-lg" aria-label=${paint.name}>${marks.map((o) => { const t = toneProps(o.color); return html`<li key=${o.id}><i class=${cx('mv-dot', t.class)} style=${t.style} />${o.name}</li>`; })}</ul>`}
    ${!edges.length && html`<div class="mv-tipbar"><span>還沒有連線。在一筆資料裡加上關聯，線就會出現。</span>${items[0] && !readonly && html`<${Btn} size="s" onClick=${() => addLink(items[0].id)}>連第一條</${Btn}>`}</div>`}</div>`;
}
