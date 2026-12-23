// 畫布：每一筆是一張卡片，想放哪就放哪，可以拉線、貼便利貼、框起來。位置存在這個視圖裡，換別的視圖不會亂掉。
import { html, render, useState, useRef, useMemo, useEffect, useLayoutEffect } from '../core/lib.mjs';
import { cx, IconBtn, Btn, Empty, loadCSS, toast, popover } from '../core/ui.mjs';
import { store } from '../core/store.mjs';
import { createSurface, applyPatches } from '../canvas/surface.mjs';
import { shownFields } from './source.mjs';
import { viewState } from './parts.mjs';
import { Meta } from './cell.mjs';
import { isEmpty } from './fields.mjs';
import { CARD_W, cardHeight, placeAll, arrange, keepOf } from './more-board.mjs';
import { NONE, nameOf, colorField, toneOf, ColorPick, setPanel, itemMenu, pointAt } from './more-parts.mjs';

setPanel('canvas', ColorPick);
await loadCSS(new URL('../canvas/canvas.css', import.meta.url).href);
const cams = new Map();                                                            // 每個視圖上次看哪裡，只記在這次使用裡
const FILLS = [{ v: 'cheese-soft', t: 'cheese' }, { v: 'strawberry-soft', t: 'strawberry' }, { v: 'sea-soft', t: 'sea' }, { v: 'matcha-soft', t: 'matcha' }, { v: 'taro-soft', t: 'taro' }, { v: 'surface', t: 'gray' }];

/** 卡片裡面的樣子 */
function Card({ p, item, fields, paint, on }) {
  const { source } = p, tone = toneOf(source, paint, item), done = source.done(item);
  return html`<div class=${cx('mv-cc', tone.class, done && 'is-done', on && 'is-on')} style=${tone.style}><b>${paint && html`<i class="mv-dot" />`}${nameOf(source, item)}</b><span class="mv-ir-m"><${Meta} source=${source} item=${item} fields=${fields} /></span></div>`;
}

export default function CanvasView(p) {
  const { source, view, items, groups, patch, create, open, readonly, narrow, auto, empty } = p, host = useRef(), board = useRef(), now = useRef(), [picked, setPicked] = useState(NONE), saved = view.opts?.canvas || {}, paint = colorField(source, view);
  const fields = shownFields(source, view).filter((f) => f.id !== paint?.id).slice(0, 3), metas = (o) => fields.some((f) => !isEmpty(source.get(o, f.id))), sizeOf = (o, w) => cardHeight(nameOf(source, o), metas(o), w || saved.at?.[o.id]?.w), at = useMemo(() => placeAll(items, groups, saved.at || {}, sizeOf), [items, saved.at, view.fields, view.order]);
  now.current = { ...p, saved, at, fields, paint, sizeOf };

  const save = (next) => { const { view: v, saved: s } = now.current; patch({ opts: { ...v.opts, canvas: { at: s.at || now.current.at, nodes: s.nodes || NONE, edges: s.edges || NONE, ...next } } }, viewState); };
  /** 該出現在畫布上的全部東西 */
  const wanted = () => { const { items: list, at: pos, saved: s, sizeOf: h } = now.current, cards = list.map((o) => ({ type: 'card', id: o.id, w: CARD_W, ...pos[o.id], h: h(o, pos[o.id]?.w), data: {} })), here = new Set([...cards, ...(s.nodes || NONE)].map((n) => n.id)); return { nodes: [...(s.nodes || NONE), ...cards], edges: (s.edges || NONE).filter((e) => [e.from, e.to].every((k) => !k.node || here.has(k.node))) }; };

  useLayoutEffect(() => {
    const key = view.id, list = items, s = board.current = createSurface(host.current, {
      doc: { ...wanted(), view: cams.get(key) }, history: true, readOnly: readonly, label: `${source.name}的畫布`, edgeDefaults: { kind: 'curve', arrow: 'end' }, insets: { top: 24, right: 24, bottom: 88, left: 24 },
      nodeTypes: { card: { label: '卡片', title: (n) => { const o = now.current.source.item(n.id); return o ? nameOf(now.current.source, o) : ''; }, w: CARD_W, minW: 160, resize: 'x', rotate: false, editable: false,
        render(node, el, ctx) { const c = now.current, item = c.source.item(node.id); render(item ? html`<${Card} p=${c} item=${item} fields=${c.fields} paint=${c.paint} on=${ctx.selected} />` : null, el); return () => render(null, el); } } },
      onChange: (patches) => keep(patches), onSelect: (ids) => setPicked([...ids]), onView: (v) => cams.set(key, v),
      onOpen: (node) => { const o = now.current.source.item(node.id); if (o) now.current.open(o); },
      onBlank: ({ x, y }) => { if (!readonly) addCard(x, y); },
      onContext: ({ node, clientX, clientY }) => { const o = node && now.current.source.item(node.id); if (o) itemMenu(pointAt(clientX, clientY), now.current, o); }
    });
    const start = () => { const b = s.contentBox(), { clientWidth: w, clientHeight: h } = host.current; if (b && Math.min(w / b.w, h / b.h) < 0.6) s.setView({ x: b.x + (w / 2 - 20) / 0.8, y: b.y + (h / 2 - 20) / 0.8, zoom: 0.8 }); else s.fit(); };      // 全部塞進來會小到看不見字時，改從左上角看起
    if (!cams.has(key)) requestAnimationFrame(() => { if (board.current !== s) return; start(); const { x, y } = s.view; setTimeout(() => { if (board.current === s && s.view.x === x && s.view.y === y) start(); }, 260); });      // 版面第一次量完高度還會變；沒被動過才重擺
    return () => { s.endEdit(); cams.set(key, s.view); s.destroy(); board.current = null; };
  }, []);

  // 資料在別的地方改了：多的拿掉、少的補上、內容重畫
  useEffect(() => {
    const s = board.current; if (!s || s.editing) return; const want = wanted(), have = s.getDoc(), list = [], ids = new Set(want.nodes.map((n) => n.id)), old = new Map(have.nodes.map((n) => [n.id, n])), lines = new Set(have.edges.map((e) => e.id));
    for (const e of have.edges) if (!want.edges.some((x) => x.id === e.id)) list.push({ op: 'del', kind: 'edge', id: e.id, prev: e });
    for (const n of have.nodes) if (!ids.has(n.id)) list.push({ op: 'del', kind: 'node', id: n.id, prev: n });
    for (const n of want.nodes) { const o = old.get(n.id); if (!o) list.push({ op: 'add', kind: 'node', id: n.id, value: n }); else if (n.type === 'card' && (o.h !== n.h || o.x !== n.x || o.y !== n.y || o.w !== n.w)) list.push({ op: 'set', kind: 'node', id: n.id, value: { x: n.x, y: n.y, w: n.w, h: n.h } }); }
    for (const e of want.edges) if (!lines.has(e.id)) list.push({ op: 'add', kind: 'edge', id: e.id, value: e });
    if (list.length) s.apply(list); s.refresh(items.map((o) => o.id));
  }, [items, at, saved.nodes, saved.edges, source, view.fields, paint?.id]);

  /** 畫布上改了什麼 → 存位置；刪掉、復原、複製卡片就動到真的資料 */
  function keep(patches) {
    const c = now.current, s = board.current, at2 = { ...c.at }, gone = [], copied = []; let extra = { nodes: c.saved.nodes || NONE, edges: c.saved.edges || NONE };
    const isCard = (x) => (x.value?.type || x.prev?.type) === 'card' || !!at2[x.id] || !!c.source.item(x.id);
    for (const x of patches) {
      if (x.kind === 'edge' || !isCard(x)) continue;
      if (x.op === 'del') { gone.push(x.id); continue; }
      if (x.op === 'add') { const o = store.peek(x.id); if (o) { if (o.deletedAt) store.restore(x.id); } else copied.push(x); }
      const n = s.node(x.id); if (n) at2[x.id] = keepOf(n);
    }
    extra = applyPatches({ ...extra, view: null }, patches.filter((x) => x.kind === 'edge' || !isCard(x)));
    if (copied.length) { s.apply(copied.map((x) => ({ op: 'del', kind: 'node', id: x.id, prev: x.value }))); toast('卡片要從選單複製，畫布上只能複製便利貼和線'); }
    save({ at: at2, nodes: extra.nodes, edges: extra.edges });
    const real = gone.filter((id) => c.source.item(id)); if (real.length) { c.source.remove(real); toast(real.length > 1 ? `已刪除 ${real.length} 筆` : '已移到垃圾桶', { undo: true, icon: 'trash' }); }
    const h = patches.filter((x) => x.op === 'set' && x.kind === 'node' && 'w' in (x.value || {}) && c.source.item(x.id)); if (h.length) s.apply(h.map((x) => ({ op: 'set', kind: 'node', id: x.id, value: { h: c.sizeOf(c.source.item(x.id), s.node(x.id).w) } })));
  }
  const middle = () => { const r = host.current.getBoundingClientRect(), c = board.current.clientToWorld(r.left + r.width / 2, r.top + r.height / 2); return [c.x, c.y]; };
  function addCard(x, y) { const c = now.current, made = c.create({}); if (!made) return; save({ at: { ...c.at, [made.id]: { x: Math.round(x - CARD_W / 2), y: Math.round(y - 30) } } }); c.open(made); }
  const addNode = (node) => { const s = board.current, [x, y] = middle(), id = s.add({ ...node, x: x - node.w / 2, y: y - node.h / 2 }); s.select([id]); if (node.type !== 'frame') s.edit(id); };
  const tidy = () => { const c = now.current, next = arrange(c.groups.length ? c.groups : [{ items: c.items }], (o) => c.sizeOf(o, CARD_W)); board.current.commit(Object.entries(next).filter(([id]) => board.current.node(id)).map(([id, q]) => ({ op: 'set', kind: 'node', id, value: { ...q, w: CARD_W } })), '整理'); requestAnimationFrame(() => board.current?.fit()); };
  const remove = () => board.current.remove(picked), one = picked.length === 1 ? source.item(picked[0]) : null, notes = picked.filter((id) => (saved.nodes || NONE).some((n) => n.id === id && n.type === 'sticky'));

  return html`<div class=${cx('mv-cv', auto && 'is-auto')}><div class="mv-cv-h" ref=${host} />${!items.length && !(saved.nodes || NONE).length && html`<div class="mv-float">${empty || html`<${Empty} small icon="frame" title="空白的畫布" />`}</div>`}
    <div class="mv-cv-t" role="toolbar" aria-label="畫布工具">${picked.length ? html`${one && html`<${Btn} size="s" kind="plain" icon="arrow-square-out" onClick=${() => open(one)}>打開</${Btn}>`}${!one && html`<span class="mv-cv-n">${picked.length} 個</span>`}${notes.length > 0 && !readonly && html`<button type="button" class="mv-cv-c" aria-label="便利貼顏色" onClick=${(e) => popover(e, ({ close }) => html`<div class="mv-cv-p">${FILLS.map((f) => html`<button type="button" key=${f.v} class=${'t-' + f.t} aria-label=${f.t} onClick=${() => { board.current.style({ fill: f.v }, notes); close(); }} />`)}</div>`, { width: 260 })}><i /></button>`}${!readonly && html`<${IconBtn} n="trash" label="刪除" onClick=${remove} />`}<${IconBtn} n="x" label="取消選取" onClick=${() => board.current.clear()} />`
      : html`${!readonly && html`<${Btn} size="s" kind="plain" icon="plus" onClick=${() => addCard(...middle())}>${narrow ? '新增' : '新增一筆'}</${Btn}><i /><${IconBtn} n="sticky-note" label="貼一張便利貼" onClick=${() => addNode({ type: 'sticky', w: 180, h: 140, data: { text: '' } })} /><${IconBtn} n="type" label="寫字" onClick=${() => addNode({ type: 'text', w: 200, h: 40, data: { text: '', autoW: true } })} /><${IconBtn} n="frame" label="加外框" onClick=${() => addNode({ type: 'frame', w: 560, h: 380, data: { title: '新的框' } })} /><${IconBtn} n="layout-grid" label="排整齊" onClick=${tidy} /><i />`}${!narrow && html`<${IconBtn} n="magnifying-glass-minus" label="縮小" onClick=${() => board.current.zoomOut()} /><${IconBtn} n="magnifying-glass-plus" label="放大" onClick=${() => board.current.zoomIn()} />`}<${IconBtn} n="corners-out" label="看全部" onClick=${() => board.current.fit()} />`}</div></div>`;
}
