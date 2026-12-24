// 立體地圖：同一份節點與連線，放進立體空間裡轉著看。給的東西和 graph/view.mjs 的 GraphView 一樣，兩邊可以直接換（見 map-box.mjs）。
import { html, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { Icon, cls, giveHandle, useOptions, useSame, useStyles } from '../../graph/base.mjs';
import { DepthPicker, Legend, NodeCard, Search } from '../../graph/panels.mjs';
import { Space } from './space-stage.mjs';

const DEFAULTS = { colorBy: 'auto', sizeBy: 'links', depth: 1, cluster: 0.35, labels: true }, ALL = ['search', 'zoom', 'legend', 'card', 'depth'], ARROWS = { ArrowLeft: [-0.24, 0], ArrowRight: [0.24, 0], ArrowUp: [0, 0.18], ArrowDown: [0, -0.18] };

export function SpaceView(props) {
  const { T, nodes = [], edges = [], handle, empty, label, children } = props, styled = useStyles(), root = useRef(null), gl = useRef(null), ink = useRef(null), stage = useRef(null), latest = useRef(props), id = useId(); latest.current = props;
  const [local, setLocal] = useState(null), [all, change] = useOptions(DEFAULTS, { ...props.options, ...(local && { focus: local }) }, props.onOptions), stamp = JSON.stringify(all), options = useMemo(() => all, [stamp]), list = useSame(nodes), lines = useSame(edges), tools = new Set(Array.isArray(options.tools) ? options.tools : options.tools === false ? [] : ALL);
  const [ui, setUi] = useState({ ready: false, selected: null, version: 0, marked: null }), patch = (p) => setUi((u) => ({ ...u, ...p })), [slow, setSlow] = useState(false);

  useLayoutEffect(() => {
    let s; const call = (name) => (...a) => latest.current[name]?.(...a);
    try { s = stage.current = new Space(T, root.current, gl.current, ink.current, { select: (n) => { patch({ selected: n?.id ?? null }); latest.current.onSelect?.(n); }, open: call('onOpen'), ready: () => patch({ ready: true }), dressed: () => patch({ version: Math.random() }) }); } catch (e) { console.warn(e); latest.current.onFail?.(); return undefined; }
    const drop = giveHandle(handle, makeApi(s, patch)); return () => { drop(); s.destroy(); stage.current = null; };
  }, []);
  useLayoutEffect(() => { const s = stage.current; if (!s) return; try { s.set(list, lines, options); } catch (e) { console.warn(e); latest.current.onFail?.(); return; } patch({ version: s.scene, selected: s.scene.nodes[s.select]?.id ?? null }); }, [list, lines, options]);
  useEffect(() => { if (local && !list.some((n) => n.id === local)) setLocal(null); }, [list]);
  useEffect(() => { if (ui.ready) return undefined; const t = setTimeout(() => setSlow(true), 450); return () => clearTimeout(t); }, [ui.ready]);
  useLayoutEffect(() => { reserve(root.current, stage.current); }, [styled, ui.selected, ui.ready, ui.version, stamp]);

  const s = stage.current, scene = s?.scene, count = scene?.nodes.length ?? 0, i = ui.selected != null ? scene?.at.get(ui.selected) ?? -1 : -1, node = i >= 0 ? scene.nodes[i] : null, size = () => reserve(root.current, stage.current);
  const mark = (key) => { const next = ui.marked === key ? null : key; patch({ marked: next }); s.mark(next === null ? null : scene.nodes.filter((n, k) => scene.cat.key[k] === next).map((n) => n.id)); };
  return html`<div ref=${root} class=${cls('gx br-space', node && tools.has('card') && 'has-card')} style="position:relative;overflow:hidden;width:100%;height:100%" tabindex="0" role="application" aria-label=${(label || '關係圖') + '，立體'} aria-describedby=${id + 'd'} onKeyDown=${(e) => keys(e, s, latest.current, root.current)}>
    <canvas ref=${gl} style="position:absolute;inset:0;width:100%;height:100%" aria-hidden="true"></canvas><canvas ref=${ink} style="position:absolute;inset:0;width:100%;height:100%;touch-action:none" aria-hidden="true"></canvas>
    <p id=${id + 'd'} class="gx-sr">方向鍵轉動，Tab 走到下一個節點，Enter 打開，加號和減號縮放，零看全部。按 Esc 後再按 Tab 就離開。</p><p class="gx-sr" role="status">${node ? describe(scene, i) : ''}</p>
    ${styled && s && html`
      ${count > 0 && html`<div class="gx-top">${tools.has('search') && html`<${Search} stage=${s} scene=${ui.version} />`}<span class="gx-sp"></span>
        ${tools.has('depth') && options.focus != null && html`<${DepthPicker} value=${options.depth} onChange=${(depth) => change({ depth })} />`}
        ${local ? html`<button type="button" class="gx-btn br-say" onClick=${() => setLocal(null)}>看全部</button>` : tools.has('card') && node && scene.deg[i] > 0 && options.focus == null && html`<button type="button" class="gx-btn br-say" onClick=${() => setLocal(node.id)}>只看周圍</button>`}</div>`}
      ${tools.has('legend') && count > 0 && html`<${Legend} scene=${scene} theme=${s.paints} marked=${ui.marked} onMark=${mark} onSize=${size} />`}
      ${tools.has('zoom') && count > 0 && html`<div class="gx-zoom" role="group" aria-label="縮放">
        <button type="button" class="gx-btn is-step" title="放大" aria-label="放大" onClick=${() => s.zoomBy(1.4)}><${Icon} name="plus" /></button><button type="button" class="gx-btn is-step" title="縮小" aria-label="縮小" onClick=${() => s.zoomBy(1 / 1.4)}><${Icon} name="minus" /></button><button type="button" class="gx-btn" title="看全部" aria-label="看全部" onClick=${() => s.fit()}><${Icon} name="corners-out" /></button></div>`}
      ${node && tools.has('card') && html`<${NodeCard} key=${node.id} scene=${scene} paints=${s.paints} node=${node} render=${props.renderCard} onOpen=${props.onOpen} onGo=${(k) => { s.setSelect(k); s.goTo(k); }} onClose=${() => s.setSelect(-1)} onSize=${size} />`}
      ${!ui.ready && slow && count > 0 && html`<p class="gx-wait" role="status">正在排 ${count.toLocaleString('zh-TW')} 個節點…</p>`}
      ${count === 0 && html`<div class="gx-empty">${empty ?? html`<b>這裡還沒有節點</b><p>有了內容，再把它們連起來，關係就會長在這裡。</p>`}</div>`}`}
    ${children}</div>`;
}

const describe = (scene, i) => { const kind = scene.cat.legend.find((c) => c.key === scene.cat.key[i])?.name; return `${scene.titles[i]}${kind ? `，${kind}` : ''}，${scene.deg[i] ? `${scene.deg[i]} 個連結` : '沒有連結'}${scene.ghost[i] ? '，還沒建立' : ''}`; };
// 卡片、按鈕蓋住的地方：名字不寫在下面；手機上卡片在下半部，鏡頭的中心往上移
function reserve(root, stage) {
  if (!root || !stage) return; const r = root.getBoundingClientRect(), k = r.width ? root.clientWidth / r.width : 1, box = (el) => { const b = el.getBoundingClientRect(); return { x: (b.left - r.left) * k, y: (b.top - r.top) * k, w: b.width * k, h: b.height * k }; };
  stage.blocks = ['.gx-find', '.gx-depth', '.gx-top .gx-btn', '.gx-zoom', '.gx-legend', '.gx-card', '.br-flat > *'].flatMap((q) => [...root.querySelectorAll(q)]).map(box).filter((b) => b.w && b.h);
  const card = root.querySelector('.gx-card'), c = card && box(card), low = c && c.w > root.clientWidth * 0.7; stage.inset = { ...stage.inset, bottom: low ? Math.min(root.clientHeight * 0.5, root.clientHeight - c.y) : 0 }; stage.redraw();
}

function keys(e, s, props, root) {
  if (e.target === root) delete root.dataset.by; if (e.target !== root || !s || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Tab') { if (s.leave) { s.leave = false; return; } if (!s.walk(e.shiftKey ? -1 : 1)) return; } else if (ARROWS[e.key]) s.turnBy(...ARROWS[e.key]);
  else if (e.key === 'Enter') { const n = s.scene.nodes[s.select]; if (!n) return; props.onOpen?.(n); }
  else if (e.key === 'Escape') { s.leave = true; if (s.select < 0 && !s.hits.length) return; s.search(''); s.setSelect(-1); s.aim(); }
  else if (e.key === '+' || e.key === '=') s.zoomBy(1.3); else if (e.key === '-') s.zoomBy(1 / 1.3); else if (e.key === '0') s.fit();
  else if (e.key === '/') { const box = root.querySelector('.gx-in input'); if (!box) return; if (box.offsetParent) box.focus(); else root.querySelector('.gx-find-b')?.click(); }
  else return;
  e.preventDefault(); e.stopPropagation();
}

// 和 graph/view.mjs 的把手同名：呼叫端不用知道現在是平面還是立體
function makeApi(s, patch) {
  const at = (id) => s.scene.at.get(id) ?? -1; let turn = 0;
  const go = (step) => { if (!s.hits.length) return null; clearTimeout(s.soon); turn = (turn + step + s.hits.length) % s.hits.length; const i = s.hits[turn]; s.setSelect(i); s.goTo(i); return s.scene.nodes[i].id; };
  return {
    fit: (ids) => s.fit(ids), focus: (id, { select = true } = {}) => { const i = at(id); if (i < 0) return false; if (select) s.setSelect(i); s.goTo(i); return true; }, zoomIn: () => s.zoomBy(1.4), zoomOut: () => s.zoomBy(1 / 1.4),
    search: (q) => { turn = -1; const r = s.search(q).map((i) => s.scene.nodes[i].id); s.aim(); return r; }, next: () => go(1), prev: () => go(-1),
    select: (id) => s.setSelect(id == null ? -1 : at(id)), selected: () => s.scene.nodes[s.select]?.id ?? null, highlight: (ids) => { s.mark(ids); if (ids?.length) s.fit(ids); }, clear: () => { s.hold(null); s.search(''); s.setSelect(-1); s.aim(); patch({ marked: null }); },
    play: () => false, pause: () => {}, setTime: () => {}, showPath: () => null,
    screenPos: (id) => { const i = at(id), r = s.root.getBoundingClientRect(); return i < 0 ? null : { x: r.left + s.sx[i], y: r.top + s.sy[i] }; }, nodeAt: (x, y) => { const r = s.root.getBoundingClientRect(), i = s.hit({ x: x - r.left, y: y - r.top }); return i < 0 ? null : s.scene.nodes[i].id; },
    positions: () => Object.fromEntries(s.scene.nodes.map((n, i) => [n.id, s.spot(i).map((v) => Math.round(v * 10) / 10)])), stats: () => ({ nodes: s.scene.nodes.length, edges: s.scene.edges.length, paintMs: s.stats.paint, frameMs: s.stats.frame, layoutMs: s.stats.layout, frames: s.stats.frames, moving: !!s.awake, drift: s.drift, yaw: s.yaw, pitch: s.pitch, dist: s.dist, space: true })
  };
}
