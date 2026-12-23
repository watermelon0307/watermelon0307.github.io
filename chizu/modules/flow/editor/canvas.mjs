// 無限畫布：把畫布引擎接到流程。節點、迴圈、便條由引擎擺位置；「＋」、流動光點、群組名稱疊在上面一層，跟著鏡頭走。
import { html, render, signal, effect, useRef, useEffect, useLayoutEffect } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { go } from '../../../core/router.mjs';
import { Icon, IconBtn, cx, loadCSS, menu, toast, reduced, isTouch, showKey } from '../../../core/ui.mjs';
import { createSurface } from '../../../canvas/surface.mjs';
import { routeEdge } from '../../../canvas/edges.mjs';
import { TRIGGER, LOOP_PAD, edgesOf, whyNot, disconnect, isContainer, groupOf } from '../../../flow/index.mjs';
import { NodeCard, NODE_STATES, nodeInfo } from '../node-card.mjs';
import { docOf, patchesTo, fromPatches, outsOf, mainPort, canSwap, swapUp, NOTE } from './doc.mjs';
import { pickStep } from './library.mjs';

loadCSS(new URL('../../../canvas/canvas.css', import.meta.url).href);
const views = new Map();                                                           // 每條流程上次看到哪裡（這次開著的期間）
const toneOf = (flow, id) => (id === TRIGGER ? 'cheese' : groupOf(flow.nodes.find((n) => n.id === id)?.type).tone);

// ---------- 節點的畫法 ----------
const LoopHead = ({ info, state, issue, node, selected, count, onAdd }) => { const st = NODE_STATES[state?.status]; return html`<div class=${cx('fe-loop t-' + info.tone, selected && 'is-sel', node.off && 'is-off', st && 's-' + state.status, !st && issue?.level === 'error' && 'is-bad')}>
  <header><span class="nc-ic"><${Icon} n=${info.icon} /></span><span class="nc-b"><b>${info.name}</b><small>${(!st && issue?.text) || (node.off ? '已停用' : info.sum)}</small></span>${st ? html`<span class=${'nc-st t-' + st.tone} title=${st.text}><${Icon} n=${st.icon} /></span>` : issue ? html`<span class=${'nc-st t-' + (issue.level === 'error' ? 'bad' : 'warn')} title=${issue.text}><${Icon} n="circle-alert" /></span>` : null}${count > 0 && html`<button type="button" class="fe-loop-add cv-ui" aria-label="在迴圈最後加一步" title="在迴圈最後加一步" onClick=${onAdd}><${Icon} n="plus" /></button>`}</header>
  ${!count && html`<button type="button" class="fe-loop-empty cv-ui" onClick=${onAdd}><${Icon} n="plus" />加每一筆要做的事</button>`}</div>`; };

/** 掛上畫布。回傳給其他面板用的動作 */
function mount(host, s) {
  const cards = new Map(), hoverLine = signal(null), geo = signal(0), dropOn = signal(null), hover = { id: null }; let queued = false, gliding = 0, dead = false, linking = false, box = null, home = null;
  const flowNow = () => s.flow.peek(), nodeOf = (id) => (id === TRIGGER ? TRIGGER : flowNow()?.nodes.find((n) => n.id === id));

  function paint(node, el, { selected }) {
    const c = cards.get(node.id), flow = flowNow(), n = nodeOf(node.id); if (!c || !n) return; if (c.fresh) el.style.setProperty('--at', Math.min(c.fresh - 1, 20) * 90 + 'ms');
    if (node.type === 'loop') { const count = flow.nodes.filter((x) => x.parent === n.id).length; render(html`<${LoopHead} info=${c.info} state=${c.state} issue=${c.issue} node=${n} selected=${selected} count=${count} onAdd=${(e) => pickStep(e.currentTarget, s, { parent: n.id })} />`, el); return; }
    render(html`<${NodeCard} flow=${flow} node=${n} info=${c.info} state=${c.state} issue=${c.issue} selected=${selected} class=${c.fresh ? 'is-new' : ''} />`, el);
  }
  const type = (label, more) => ({ label, resize: 'none', rotate: false, w: 224, h: 68, minW: 1, minH: 1, title: (n) => cards.get(n.id)?.info.name || label, ports: (n) => n.data.ports, render: paint, lod: (n) => ({ fill: toneOf(flowNow(), n.id), stroke: 'surface', bars: 'surface' }), ...more });
  const surface = createSurface(host, {
    doc: docOf(flowNow()), label: '流程畫布。方向鍵移動節點，Tab 走到下一個，Enter 打開設定。', hotkeys: false, grid: { type: 'dots', size: 24 }, snap: { objects: true, gaps: true, grid: false, px: 6 }, minZoom: 0.12, maxZoom: 2, blankDrag: isTouch.peek() ? 'pan' : 'select',
    insets: { top: 24, right: 24, bottom: 76, left: 24 }, edgeDefaults: { kind: 'curve', arrow: 'none', color: 'fe-wire-on', width: 2 }, reducedMotion: reduced.peek(),
    nodeTypes: { start: type('觸發器'), step: type('步驟'), loop: type('迴圈', { container: true, accept: (box2, child) => child.type === 'step' || child.type === 'loop', grip: (n, b) => ({ x: 0, y: 0, w: b.w, h: LOOP_PAD.top - 6 }), lod: () => ({ fill: 'surface', stroke: 'line' }) }) },
    canConnect: ({ from, to, edge }) => { const f = flowNow(), old = edge?.from?.node, base = old && old !== TRIGGER && edge.from.port !== 'body' ? disconnect(f, old, edge.from.port, edge.to.node) : f, a = nodeOf(from.node); if (!a || !nodeOf(to.node)) return '便條不能接線'; return whyNot(base, from.node, from.port || (a === TRIGGER ? 'out' : mainPort(a)), to.node) || true; },
    onChange(patches, { label }) {
      const flow = flowNow(), r = fromPatches(flow, patches, { after: s.one.peek() }); if (r.said.length) toast(r.said[0]);
      const added = r.names.size, before = new Map(flow.nodes.map((n) => [n.id, n]));
      if (!s.edit(added ? `貼上 ${added} 步` : label || '修改', () => r.flow)) queue();
      if (added) { const ids = [...r.names.values()], top = ids.filter((id) => { const n = nodeOf(id); return n && !before.has(id) && !ids.includes(n.parent); }); queueMicrotask(() => { sync(); s.choose(top.length ? top : ids); }); }
    },
    onSelect(ids, { edges }) { const line = edges.find((e) => surface.edge(e)) || null; if (line && !ids.length) { s.sel.value = []; s.line.value = line; } else { s.line.value = null; s.choose(ids); } },
    onOpen: (node) => { if (node.type !== 'sticky') s.show(node.id); },
    onContext: (e) => contextMenu(e),
    onBlank: ({ x, y, clientX, clientY }) => pickStep({ x: clientX, y: clientY }, s, near(x, y), { title: '加什麼？' }),
    onHover: (id) => { hover.id = id; clip(); },
    onUndo: () => s.undo(), onRedo: () => s.redo(),
    onLinkDrop: ({ from, x, y, clientX, clientY }) => { const n = nodeOf(from.node); if (!n) return null; const back = from.port === 'in'; return pickStep({ x: clientX, y: clientY }, s, back ? { before: from.node, x: x - 224, y: y - 34 } : { after: from.node, port: from.port, insert: false, x, y: y - 34 }, { title: '接什麼？' }).then(() => null); },
    onDropExternal: (dt, at) => { const text = dt.getData('text/plain') || dt.getData('application/json'); if (text && /"nodes"\s*:/.test(text)) { try { s.pasteFlow(text); } catch (e) { toast(e.message, { tone: 'bad' }); } } else if (text && at) s.edit('貼上成便條', (f) => ({ ...f, notes: [...f.notes, { id: 'n_' + Date.now().toString(36), x: Math.round(at.x), y: Math.round(at.y), w: 220, h: 140, text: text.slice(0, 2000) }] })); }
  });

  // ---------- 流程變了，畫布跟上 ----------
  // 每張卡片上會變的東西（名稱、摘要、狀態、問題）算成一行字，不一樣才重畫
  function readCards(flow) {
    const states = s.states.peek(), issue = s.issueOf.peek(), dirty = [], alive = new Set(); let born = 0;
    for (const n of [TRIGGER, ...flow.nodes]) {
      const id = n === TRIGGER ? TRIGGER : n.id, info = nodeInfo(flow, n), st = states[id], i = issue.get(id), sig = [info.name, info.icon, info.tone, info.sum, n.off, st?.status, st?.error?.message, i?.level, i?.text, isContainer(n) && flow.nodes.filter((x) => x.parent === id).length].join('|'), old = cards.get(id); alive.add(id);
      if (!old || old.sig !== sig) { cards.set(id, { info, state: st, issue: i, sig, fresh: old ? old.fresh : ready && cards.size > 0 && ++born }); if (old) dirty.push(id); }
    }
    for (const id of cards.keys()) if (!alive.has(id)) cards.delete(id);
    return dirty;
  }
  let ready = false;
  function sync() {
    queued = false; const flow = flowNow(); if (dead || !flow) return;
    const dirty = readCards(flow), patches = patchesTo(surface, docOf(flow));
    const moves = patches.filter((p) => p.op === 'set' && p.kind === 'node' && ('x' in p.value || 'y' in p.value) && !('parentId' in p.value));
    if (ready && moves.length && moves.length < 160 && !reduced.peek() && !surface.el.classList.contains('is-busy')) glide(patches, moves); else if (patches.length) surface.apply(patches);
    if (dirty.length) surface.refresh(dirty);
    const want = s.sel.peek(), have = surface.selection.ids; if (want.length !== have.length || want.some((x) => !have.includes(x))) { if (want.length || !surface.selection.edges.length) surface.select(want.filter((x) => surface.node(x))); }
    geo.value++; clip();
  }
  // 自動排列時節點滑過去，不要瞬間跳開
  function glide(patches, moves) {
    cancelAnimationFrame(gliding); const from = new Map(moves.map((p) => { const n = surface.node(p.id); return [p.id, { x: n.x, y: n.y }]; })), rest = patches.filter((p) => !moves.includes(p)), size = moves.map((p) => ({ ...p, value: Object.fromEntries(Object.entries(p.value).filter(([k]) => k !== 'x' && k !== 'y')) })).filter((p) => Object.keys(p.value).length), t0 = performance.now();
    if (rest.length || size.length) surface.apply([...rest, ...size]);
    host.classList.add('is-gliding');
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / 220), e = 1 - (1 - k) ** 3; if (dead) return;
      surface.apply(moves.filter((p) => surface.node(p.id)).map((p) => { const a = from.get(p.id), x = p.value.x ?? a.x, y = p.value.y ?? a.y; return { op: 'set', kind: 'node', id: p.id, value: { x: k === 1 ? x : a.x + (x - a.x) * e, y: k === 1 ? y : a.y + (y - a.y) * e } }; }));
      if (k < 1) gliding = requestAnimationFrame(tick); else { gliding = 0; host.classList.remove('is-gliding'); geo.value++; }
    };
    tick(t0);
  }
  const queue = () => { if (!queued) { queued = true; queueMicrotask(sync); } };

  // ---------- 引擎的選取框是直角的；節點自己有圓角外框，所以把那一塊挖掉不畫 ----------
  const lines = surface.el.querySelector('.cv-lines');
  function clip() {
    if (!lines) return; const holes = [];
    if (box) holes.push(box); const h = hover.id && surface.node(hover.id); if (h && h.type !== 'group') { const a = surface.toScreen(h.x, h.y), b = surface.toScreen(h.x + h.w, h.y + h.h); holes.push({ x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y }); }
    const css = linking || !holes.length ? '' : `path(evenodd, "M-9 -9H9999V9999H-9Z${merge(holes).map((r) => `M${(r.x - 7).toFixed(1)} ${(r.y - 7).toFixed(1)}h${(r.w + 14).toFixed(1)}v${(r.h + 14).toFixed(1)}h${(-r.w - 14).toFixed(1)}Z`).join('')}")`;
    if (lines.style.clipPath !== css) lines.style.clipPath = css;
  }
  // 兩個洞疊在一起會互相抵銷，有交集就併成一個
  const merge = (l) => (l.length < 2 || l[0].x > l[1].x + l[1].w + 14 || l[1].x > l[0].x + l[0].w + 14 || l[0].y > l[1].y + l[1].h + 14 || l[1].y > l[0].y + l[0].h + 14 ? l : [{ x: Math.min(l[0].x, l[1].x), y: Math.min(l[0].y, l[1].y), w: Math.max(l[0].x + l[0].w, l[1].x + l[1].w) - Math.min(l[0].x, l[1].x), h: Math.max(l[0].y + l[0].h, l[1].y + l[1].h) - Math.min(l[0].y, l[1].y) }]);

  // ---------- 疊在上面的一層 ----------
  const layer = (cls) => { const el = document.createElement('div'); el.className = cls; return el; }, over = layer('cv-ui fe-over'), below = layer('fe-over is-below'); surface.el.append(over); surface.el.insertBefore(below, surface.el.querySelector('.cv-world:not(.is-back)'));
  const follow = () => { const o = surface.toScreen(0, 0), z = surface.view.zoom; over.style.transform = below.style.transform = `translate(${o.x}px,${o.y}px) scale(${z})`; over.style.setProperty('--k', String(Math.min(2.2, Math.max(1, 1 / z)))); over.classList.toggle('is-far', z < 0.42); clip(); };
  const routes = () => { const flow = flowNow(), ports = (id) => surface.node(id)?.data.ports; return edgesOf(flow).map((e) => { const r = routeEdge({ from: { node: e.from, port: e.port }, to: { node: e.to, port: 'in' }, kind: e.port === 'body' ? 'straight' : 'curve', arrow: 'none', id: e.id }, { info: (id) => { const n = surface.node(id); return n && { box: n, ports: ports(id) }; } }); return r && { ...e, r }; }).filter(Boolean); };
  render(html`<${Over} s=${s} geo=${geo} hover=${hoverLine} dropOn=${dropOn} routes=${routes} surface=${surface} />`, over); render(html`<${Trail} s=${s} geo=${geo} routes=${routes} />`, below);

  // 滑過連線：引擎沒有往外說，自己算最近的一條
  let moveRaf = 0, last = null;
  const seek = () => { moveRaf = 0; if (dead || !last) return; const e = last; if (e.buttons || surface.el.classList.contains('is-busy') || e.target.closest?.('.cv-node')) { if (!e.target.closest?.('.fe-over')) hoverLine.value = null; return; } if (e.target.closest?.('.cv-ui')) return; hoverLine.value = nearLine(e.clientX, e.clientY, 12)?.id || null; };
  const nearLine = (cx2, cy, px) => { const p = surface.clientToWorld(cx2, cy), reach = px / surface.view.zoom; let best = null, low = reach; for (const e of routes()) { const b = e.r.box; if (e.port === 'body' || p.x < b.x - reach || p.x > b.x + b.w + reach || p.y < b.y - reach || p.y > b.y + b.h + reach) continue; const d = toPoly(p, e.r.poly); if (d < low) { low = d; best = e; } } return best; };
  const onMove = (e) => { if (e.pointerType !== 'mouse') return; last = e; if (!moveRaf) moveRaf = requestAnimationFrame(seek); }, onLeave = () => { last = null; hoverLine.value = null; };
  const onDown = (e) => { linking = !!e.target.closest?.('.cv-port'); if (linking) clip(); }, onUp = () => { if (linking) { linking = false; setTimeout(clip, 60); } };
  surface.el.addEventListener('pointermove', onMove); surface.el.addEventListener('pointerleave', onLeave); surface.el.addEventListener('pointerdown', onDown, true); addEventListener('pointerup', onUp, true); addEventListener('pointercancel', onUp, true);

  // 拖到空白處：接在左邊最近的一步後面
  function near(x, y) {
    let best = null, low = 520; for (const n of [TRIGGER, ...flowNow().nodes]) { const id = n === TRIGGER ? TRIGGER : n.id, b = surface.node(id); if (!b || (n !== TRIGGER && n.parent) || b.x + b.w > x + 60) continue; const d = Math.hypot(x - b.x - b.w, (y - b.y - b.h / 2) * 1.4); if (d < low) { low = d; best = id; } }
    return { ...(best ? { after: best, insert: false } : null), x: Math.round(x), y: Math.round(y - 34) };
  }
  function contextMenu({ node, edge, x, y, clientX, clientY }) {
    const at = { x: clientX, y: clientY };
    if (edge) { const e = edgesOf(flowNow()).find((l) => l.id === edge.id); if (e) menu(at, [{ label: '在這裡加一步', icon: 'plus', run: () => pickStep(at, s, { edge: e }) }, { label: '拿掉這條線', icon: 'trash-2', danger: true, run: () => s.unlink(e) }]); return; }
    if (node?.type === 'sticky') { menu(at, [{ label: '刪除便條', icon: 'trash-2', danger: true, run: () => s.remove([node.id]) }]); return; }
    if (node?.type === 'group') { menu(at, [{ label: '解散群組', icon: 'ungroup', run: () => surface.ungroup() }]); return; }
    if (node) { stepMenu(at, s, node.id); return; }
    menu(at, [{ label: '加一步', icon: 'plus', hint: '/', run: () => pickStep(at, s, near(x, y)) }, { label: '加便條', icon: 'sticky-note', run: () => note({ x, y }) }, { label: '貼上', icon: 'clipboard', hint: showKey('mod+v'), run: () => { if (!surface.paste().length) toast('還沒有複製任何步驟'); } }, '-', { label: '自動排列', icon: 'wand-sparkles', run: s.tidy }, { label: '看全部', icon: 'maximize', hint: 'F', run: () => fit() }]);
  }
  const note = (at) => { const c = at || surface.toWorld(host.clientWidth / 2, host.clientHeight / 2), id = s.addNote(c); setTimeout(() => surface.edit(id), 60); };
  const fit = (ms = 260) => { const b = surface.contentBox(), w = host.clientWidth - 48, h = host.clientHeight - 100; if (!b) return; if (ms === 0 && w / b.w < 0.5) { const z = Math.max(0.6, Math.min(1, h / b.h)); surface.setView({ x: b.x + w / z / 2 - 24, y: b.y + b.h / 2 + 26 / z, zoom: z }); return; } surface.fit(null, { padding: 24, maxZoom: 1 }); };
  // 選到的節點被面板蓋到、或在畫面外時，才移鏡頭
  // 鏡頭只移動剛好的距離，前面的步驟才不會跑出畫面；要你處理的那一步才移到正中間。near：遠看時順便拉近，不然看不清楚
  const reveal = (id, { force, near: closer } = {}) => {
    const n = surface.node(id), v = surface.view; if (!n) return; if (force || (closer && v.zoom < 0.45)) { surface.center(id, { zoom: Math.max(v.zoom, 0.8), ms: 260 }); return; }
    const p = surface.toScreen(n.x, n.y), q = surface.toScreen(n.x + n.w, n.y + n.h), off = (lo, hi, min, max) => (hi - lo > max - min || lo < min ? min - lo : hi > max ? max - hi : 0), dx = off(p.x, q.x, 24, host.clientWidth - 64), dy = off(p.y, q.y, 24, host.clientHeight - 96);
    if (dx || dy) surface.setView({ x: v.x - dx / v.zoom, y: v.y - dy / v.zoom }, 260);
  };

  const offs = [
    surface.on('view', follow), surface.on('doc', () => { geo.value++; }), surface.on('resize', () => { if (home && surface.view.x === home.x && surface.view.zoom === home.zoom) { fit(0); home = surface.view; } follow(); }), surface.on('selbox', (r) => { box = r && !r.editing ? { x: r.x, y: r.y, w: r.w, h: r.h } : null; clip(); }),
    effect(() => { s.flow.value; s.states.value; s.issueOf.value; queue(); }), effect(() => { s.sel.value; queue(); }),
    // 失敗、等你確認：把鏡頭帶過去
    effect(() => { const r = s.run.value, bad = r && Object.entries(s.states.value).find(([, x]) => x.status === 'failed' || x.status === 'approval'); const key = bad && `${r.id}|${bad[0]}|${bad[1].status}`; if (key && key !== mount.told) { mount.told = key; setTimeout(() => !dead && reveal(bad[0], { force: true }), 80); } })
  ];
  const look = (id, { fresh } = {}) => setTimeout(() => !dead && reveal(id, { near: true }), fresh ? 260 : 30); s.looks.add(look);
  readCards(flowNow()); surface.refresh(); const old = views.get(s.id); if (old) surface.setView(old); else { fit(0); home = surface.view; } follow(); ready = true;

  return {
    surface, fit, note, near, reveal,
    /** 從元件庫拖過來：在線上就插進去，不然接在左邊最近的一步 */
    aim(x, y) { const r = host.getBoundingClientRect(), inside = x > r.left && x < r.right && y > r.top && y < r.bottom, e = inside ? nearLine(x, y, 30) : null; dropOn.value = e?.id || null; host.classList.toggle('is-aim', inside); return inside; },
    place(x, y) { const inside = this.aim(x, y), id = dropOn.peek(), p = surface.clientToWorld(x, y), e = id && edgesOf(flowNow()).find((l) => l.id === id), hit = flowNow().nodes.find((n) => { const b = isContainer(n) && surface.node(n.id); return b && p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h; }); dropOn.value = null; host.classList.remove('is-aim'); return !inside ? null : e ? { edge: e } : hit ? { parent: hit.id } : near(p.x - 112, p.y); },
    destroy() { dead = true; views.set(s.id, surface.view); cancelAnimationFrame(gliding); cancelAnimationFrame(moveRaf); s.looks.delete(look); offs.forEach((fn) => fn()); removeEventListener('pointerup', onUp, true); removeEventListener('pointercancel', onUp, true); render(null, over); render(null, below); surface.destroy(); }
  };
}
const toPoly = (p, poly) => { let low = Infinity; for (let i = 1; i < poly.length; i++) { const a = poly[i - 1], b = poly[i], dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0; low = Math.min(low, Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t)); } return low; };
const midOf = (r) => { const poly = r.poly, len = poly.slice(1).reduce((s, b, i) => s + Math.hypot(b.x - poly[i].x, b.y - poly[i].y), 0); let left = len / 2; for (let i = 1; i < poly.length; i++) { const a = poly[i - 1], b = poly[i], d = Math.hypot(b.x - a.x, b.y - a.y); if (left <= d || i === poly.length - 1) { const t = d ? left / d : 0; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; } left -= d; } return poly[0]; };
const pathOf = ({ kind, pts }) => (kind === 'curve' ? `M${pts[0].x} ${pts[0].y}C${pts.slice(1).map((p) => `${p.x} ${p.y}`).join(' ')}` : `M${pts.map((p) => `${p.x} ${p.y}`).join('L')}`);

// 「＋」就在接點旁邊：拖它等於從那個接點拉線。引擎從接點開始認手勢，所以把按下的動作轉交給接點
function pull(ev, surface, end) {
  if (ev.button > 0) return; const btn = ev.currentTarget, id = ev.pointerId, x0 = ev.clientX, y0 = ev.clientY, off = () => { removeEventListener('pointermove', move, true); removeEventListener('pointerup', off, true); removeEventListener('pointercancel', off, true); };
  const move = (e) => {
    if (e.pointerId !== id || Math.hypot(e.clientX - x0, e.clientY - y0) < 5) return; off();
    const port = surface.el.querySelector(`.cv-node[data-id="${end.id}"] .cv-port[data-port="${end.port}"]`), r = port?.getBoundingClientRect(); if (!r) return;
    btn.dataset.pulled = 1; setTimeout(() => { delete btn.dataset.pulled; }, 400);
    port.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: id, pointerType: e.pointerType, isPrimary: true, button: 0, buttons: 1, clientX: r.left, clientY: r.top }));
  };
  addEventListener('pointermove', move, true); addEventListener('pointerup', off, true); addEventListener('pointercancel', off, true);
}

// ---------- 疊上去的東西 ----------
const GONE = ['idle', 'skipped'];
/** 執行走過的線：上了前一步的顏色；正在往下傳的那條有光點在流動 */
function Trail({ s, geo, routes }) {
  geo.value; const flow = s.flow.value, states = s.states.value, active = s.active.value; if (!flow || !s.run.value) return null;
  const went = (id) => states[id] && !GONE.includes(states[id].status), busy = (id) => ['running', 'retrying'].includes(states[id]?.status), lines = routes().filter((e) => went(e.to) && (went(e.from) || e.from === TRIGGER)), color = (e) => ({ color: `var(--${toneOf(flow, e.from)})` });
  return html`<svg class="fe-lines" aria-hidden="true">${lines.map((e) => html`<path key=${'w' + e.id} class=${cx('fe-went', busy(e.to) && 'is-now', states[e.to]?.status === 'failed' && 'is-bad')} style=${color(e)} d=${pathOf(e.r)} />`)}${active && lines.filter((e) => busy(e.to)).map((e) => html`<path key=${'d' + e.id} class="fe-dots" style=${color(e)} d=${pathOf(e.r)} />`)}</svg>`;
}
function Over({ s, geo, hover, dropOn, routes, surface }) {
  geo.value; const flow = s.flow.value; if (!flow) return null; const states = s.states.value, active = s.active.value, line = s.line.value, near = hover.value, drop = dropOn.value, lines = routes(), used = new Set(lines.map((e) => `${e.from}:${e.port}`)), hot = lines.find((e) => e.id === (line || near));
  // 沒有下一步的出口：旁邊放一個「＋」。迴圈裡面的加法在迴圈標題上
  const ends = [TRIGGER, ...flow.nodes].filter((n) => n === TRIGGER || !n.parent).flatMap((n) => { const id = n === TRIGGER ? TRIGGER : n.id, b = surface.node(id); if (!b) return []; const outs = outsOf(n); return outs.filter((p) => !used.has(`${id}:${p.id}`)).map((p) => { const port = b.data.ports.find((x) => x.id === p.id); return port && { id, port: p.id, name: outs.length > 1 || p.id === 'error' ? p.label : '', down: port.side === 'bottom', x: b.x + (port.side === 'bottom' ? b.w / 2 : b.w), y: b.y + (port.side === 'bottom' ? b.h : b.h * port.at), first: id === TRIGGER && !flow.nodes.length }; }); }).filter(Boolean);
  const gap = (e) => (e.name ? 26 + [...e.name].length * 11.5 : 30);
  return html`<svg class="fe-lines" aria-hidden="true">
      ${ends.map((e) => html`<path key=${'e' + e.id + e.port} class="fe-stub" d=${e.down ? `M${e.x} ${e.y}v${26}` : `M${e.x} ${e.y}h${gap(e)}`} />`)}
      ${hot && !active && html`<path class="fe-hot" d=${pathOf(hot.r)} />`}${drop && lines.filter((e) => e.id === drop).map((e) => html`<path key="drop" class="fe-hot is-drop" d=${pathOf(e.r)} />`)}
    </svg>
    ${ends.map((e) => html`<button type="button" key=${e.id + e.port} class=${cx('fe-plus', e.first && 'is-first')} style=${{ left: e.x + (e.down ? 0 : gap(e)) + 'px', top: e.y + (e.down ? 26 : 0) + 'px' }} aria-label=${`在「${nodeInfo(flow, e.id === TRIGGER ? TRIGGER : flow.nodes.find((n) => n.id === e.id)).name}」${e.name ? `的「${e.name}」` : ''}後面加一步`} title="點一下加一步，拖出去可以接線" onPointerDown=${(ev) => pull(ev, surface, e)} onClick=${(ev) => { if (!ev.currentTarget.dataset.pulled) pickStep(ev.currentTarget, s, { after: e.id, port: e.port }); }}><${Icon} n="plus" />${e.first && html`<span>加第一步</span>`}</button>`)}
    ${hot && !active && hot.port !== 'body' && (() => { const m = midOf(hot.r); return html`<span key=${'m' + hot.id} class="fe-mid" style=${{ left: m.x + 'px', top: m.y + 'px' }}><button type="button" class="fe-plus is-on" aria-label="在這條線中間加一步" title="在中間加一步" onClick=${(ev) => pickStep(ev.currentTarget, s, { edge: hot })}><${Icon} n="plus" /></button>${line === hot.id && hot.from !== TRIGGER && html`<button type="button" class="fe-plus is-cut" aria-label="拿掉這條線" title="拿掉這條線" onClick=${() => { s.unlink(hot); s.line.value = null; }}><${Icon} n="x" /></button>`}</span>`; })()}
    ${(flow.groups || []).filter((g) => g.name).map((g) => { const b = surface.contentBox([g.id]); return b && html`<span key=${g.id} class="fe-group" style=${{ left: b.x + 'px', top: b.y - 26 + 'px' }}>${g.name}</span>`; })}`;
}

// 接線與拆線也能從選單做：只用鍵盤、或手指不好拉線的時候用
function wires(s, id) {
  const f = s.flow.peek(), name = (x) => nodeInfo(f, s.node(x)).name, outs = outsOf(s.node(id)).map((o) => ({ label: o.label || '接著做', icon: 'arrow-right', sub: f.nodes.filter((x) => x.id !== id && x.type !== NOTE && !whyNot(f, id, o.id, x.id)).map((x) => ({ label: x.name, icon: nodeInfo(f, x).icon, run: () => { try { s.link(id, o.id, x.id); } catch (e) { toast(e.message, { tone: 'warn' }); } } })) })).filter((o) => o.sub.length);
  const lines = edgesOf(f).filter((e) => (e.to === id && e.from !== TRIGGER && e.port !== 'body') || (e.from === id && e.port !== 'body')), cut = lines.map((e) => ({ label: `「${name(e.from)}」到「${name(e.to)}」`, icon: 'x', run: () => s.unlink(e) }));
  return [outs.length > 0 && { label: '接到…', icon: 'link', sub: outs.length > 1 ? outs : outs[0].sub }, cut.length > 0 && { label: '拿掉連線…', icon: 'unlink', sub: cut }];
}
/** 一個步驟的選單：畫布右鍵、步驟清單的三點都用這一份 */
export function stepMenu(at, s, id) {
  if (id === TRIGGER) { menu(at, [{ label: '設定觸發方式', icon: 'sliders-horizontal', run: () => s.show(TRIGGER) }, { label: '後面加一步', icon: 'plus', run: () => pickStep(at, s, { after: TRIGGER }) }], { title: '觸發器' }); return; }
  const n = s.node(id); if (!n) return; const many = s.sel.peek().length > 1 && s.sel.peek().includes(id) ? s.sel.peek() : [id], flowId = n.type === 'logic.subflow' && store.peek(n.params.flowId) && n.params.flowId;
  menu(at, [{ label: '打開設定', icon: 'sliders-horizontal', hint: 'Enter', run: () => s.show(id) }, flowId && { label: '打開那條流程', icon: 'workflow', run: () => go('#/flow/edit/' + flowId) }, { label: '只跑這一步', icon: 'play', run: () => { s.show(id); s.tab.value = 'props'; s.test(id); } }, '-',
    { label: '前面加一步', icon: 'arrow-left', run: () => pickStep(at, s, { before: id }) }, { label: '後面加一步', icon: 'arrow-right', run: () => pickStep(at, s, { after: id }) }, many.length < 2 && canSwap(s.flow.peek(), id) && { label: '往前移一步', icon: 'arrow-up', run: () => s.edit('往前移一步', (f) => swapUp(f, id)) }, n.parent && { label: '移出迴圈', icon: 'log-out', run: () => s.move(many, null) }, ...(many.length < 2 ? wires(s, id) : []), '-',
    { label: '再來一份', icon: 'copy', hint: showKey('mod+d'), run: () => s.duplicate(many) }, many.length > 1 && s.canvas && { label: '組成群組', icon: 'group', hint: showKey('mod+g'), run: () => s.canvas.surface.group() }, { label: n.off ? '啟用' : '停用', icon: n.off ? 'eye' : 'eye-off', run: () => s.toggleOff(many) }, { label: '刪除', icon: 'trash-2', danger: true, run: () => s.remove(many) }].filter(Boolean), { title: many.length > 1 ? `${many.length} 個步驟` : n.name });
}

// ---------- 元件 ----------
export function Canvas({ s, map = true, children }) {
  const host = useRef(), corner = useRef();
  useLayoutEffect(() => { const c = mount(host.current, s); s.canvas = c; if (map && corner.current) c.surface.minimap({ parent: corner.current, width: 168, height: 104 }); return () => { s.canvas = null; c.destroy(); }; }, [s]);
  return html`<div class=${cx('fe-canvas', s.sel.value.length > 0 && 'has-sel')}><div class="fe-surface" ref=${host} />${map && html`<div class="fe-map" ref=${corner} aria-hidden="true" />`}${children}</div>`;
}
/** 畫布下方的工具列 */
export function CanvasTools({ s }) {
  const c = () => s.canvas, zoom = useRef(), [undo, redo] = [s.past.value.length, s.future.value.length], hand = s.hand.value;
  useEffect(() => { const sf = c()?.surface; if (!sf) return; const show = () => { if (zoom.current) zoom.current.textContent = Math.round(sf.view.zoom * 100) + '%'; }; show(); return sf.on('view', show); }, []);
  const tool = (v) => { s.hand.value = v; c()?.surface.setTool(v ? 'hand' : 'select'); };
  return html`<div class="fe-tools" role="toolbar" aria-label="畫布工具">
    <button type="button" class="fe-add" aria-label="加一步" onClick=${() => { s.lib.value = s.lib.value ? null : {}; }}><${Icon} n="plus" /><span>加一步</span></button><i />
    <${IconBtn} n=${hand ? 'hand' : 'mouse-pointer-2'} label=${hand ? '拖曳畫布中，按一下改回選取' : '選取中，按一下改成拖曳畫布'} onClick=${() => tool(!hand)} /><i />
    <${IconBtn} n="undo-2" label=${undo ? `復原：${s.past.value.at(-1).label}` : '復原'} disabled=${!undo} onClick=${s.undo} /><${IconBtn} n="redo-2" label=${redo ? `重做：${s.future.value.at(-1).label}` : '重做'} disabled=${!redo} onClick=${s.redo} /><i />
    <${IconBtn} n="zoom-out" label="縮小" onClick=${() => c()?.surface.zoomOut()} /><button type="button" class="fe-zoom" aria-label="回到原本大小" title="回到原本大小" ref=${zoom} onClick=${() => c()?.surface.zoomTo(1)}>100%</button><${IconBtn} n="zoom-in" label="放大" onClick=${() => c()?.surface.zoomIn()} /><${IconBtn} n="maximize" label="看全部（F）" onClick=${() => c()?.fit()} /><i />
    <${IconBtn} n="wand-sparkles" label="自動排列" onClick=${s.tidy} /><${IconBtn} n="sticky-note" label="加便條" onClick=${() => c()?.note()} />
  </div>`;
}
