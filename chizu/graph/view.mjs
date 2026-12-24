// 圖譜元件。知識圖譜、筆記局部圖、物件關係、角色關係、文獻關係都用這一個。
//
//   import { GraphView } from '…/graph/view.mjs';
//   html`<${GraphView} nodes=${nodes} edges=${edges} options=${{ colorBy: 'auto' }} onOpen=${(node) => …} onSelect=${(node) => …} handle=${ref} />`
//   元件會填滿外層容器，外層要有高度。樣式檔（graph.css）會自己載入。
//
//   nodes [{ id, title, kind?, icon?（圖示名稱或表情）, color?, tags?, group?, time?, weight?, ghost?, pinned?, aliases?, solid?（沒有連線也畫成實色）, picture?（圖或 canvas，近看時畫成圓形照片） }]
//   edges [{ from, to, rel?（關係名稱）, directed?, weight?, color? }]　指到不存在的節點會略過，重複的會合併
//   onOpen(node)　打開（連按兩下、手機再點一次、Enter）　　onSelect(node | null)　　onContext({ type:'node'|'edge'|'canvas', node, edge, x, y })　右鍵或長按，x、y 是視窗座標
//   onEdge(edge)　點到連線　　onLayout(positions)　停下來時的位置，存起來下次放進 options.positions　　onOptions(patch)　使用者在面板改了什麼（時間列打開、關上是 { timeline }）　　onZoom(倍率)　縮放時
//   renderCard(node)　自己決定點選後那張卡片的內容；回傳 null 就不顯示　　empty　沒有資料時顯示的內容　　label　給螢幕報讀的名稱　　children 疊在圖上面
//
//   options（全部可省略，會跟使用者在面板上的調整合併）：
//     colorBy 'auto'（種類，節點有 color 就用它）|'tag'|'group'|'none'　　sizeBy 'links'|'weight'|'same'　　layout 'force'|'tree'|'radial'|'layered'|'circle'|'concentric'|'grid'
//     focus 節點 id：只看它附近（局部圖）　depth 1–3　　orphans、ghosts：false 就不顯示孤立的、還沒建立的　　filter(node)
//     labels、showRel、arrows、hulls（分群底色）、pins：true／false　　labelScale 越大越早出現名稱　　kindNames、groupNames：{ 代號: 顯示名稱 }　　節點的 cat：{ key, name, color, at }＝自己分好的類，圖例照這個列
//     spacing 鬆緊 0.5–2　cluster 群聚 0–1　seed　positions　dragPins 拖過就固定（不開的話按住 Shift 拖也會固定）
//     tools：false 或 ['search','options','zoom','legend','time','card','depth']　　embed 嵌在長頁面裡：滾輪與直向滑動留給頁面　　open 'double'|'single'　　wheel 'zoom'|'pan'
//   handle（useRef() 或函式）拿到的方法見下面 makeApi。
import { html, useEffect, useLayoutEffect, useRef, useState, useId } from '../core/lib.mjs';
import { Stage } from './stage.mjs';
import { Icon, cls, useStyles, useSame, useOptions, giveHandle } from './base.mjs';
import { Search, Legend, OptionsPanel, TimeBar, NodeCard, DepthPicker } from './panels.mjs';

const DEFAULTS = { colorBy: 'auto', sizeBy: 'links', layout: 'force', depth: 1, orphans: true, ghosts: true, labels: true, showRel: false, arrows: true, hulls: false, spacing: 1, cluster: 0 };
const ALL = ['search', 'options', 'zoom', 'legend', 'time', 'card', 'depth'], SMALL = ['zoom', 'depth'];

function toolsOf(o) { const t = o.tools; return new Set(t === false ? [] : Array.isArray(t) ? t : o.embed ? SMALL : ALL); }

export function GraphView(props) {
  const { nodes = [], edges = [], onSelect, handle, empty, label, children } = props, styled = useStyles(), root = useRef(null), canvas = useRef(null), stage = useRef(null), latest = useRef(props), id = useId();
  latest.current = props;
  const [options, change] = useOptions(DEFAULTS, props.options, props.onOptions), list = useSame(nodes), lines = useSame(edges), tools = toolsOf(options);
  const [ui, setUi] = useState({ ready: false, selected: null, panel: false, time: !!options.timeline, version: 0, marked: null }), patch = (p) => setUi((u) => ({ ...u, ...p })), [slow, setSlow] = useState(false);
  const [clock, setClock] = useState(null);

  useLayoutEffect(() => {
    const call = (name) => (...a) => latest.current[name]?.(...a), s = stage.current = new Stage(root.current, canvas.current, {
      select: (node) => { patch({ selected: node?.id ?? null }); latest.current.onSelect?.(node); }, open: call('onOpen'), context: call('onContext'), ready: () => patch({ ready: true }),
      resized: () => reserve(root.current, stage.current), get layout() { return latest.current.onLayout && call('onLayout'); }, get edge() { return latest.current.onEdge && call('onEdge'); },          // 舞台會看有沒有給，每次都問最新的
      get frame() { const f = latest.current.onZoom, c = stage.current?.camera; return f && c && (() => { if (c.z !== c.told) f(c.told = c.z); }); },
      time: (c) => setClock({ t: c.t, playing: c.playing, count: c.count() })
    });
    const drop = giveHandle(handle, makeApi(s, patch));
    return () => { drop(); s.destroy(); stage.current = null; };
  }, []);
  useLayoutEffect(() => { stage.current.set(list, lines, options); patch({ version: stage.current.scene, selected: stage.current.scene.nodes[stage.current.select]?.id ?? null }); }, [list, lines, options]);
  useEffect(() => { if (ui.ready) return; const t = setTimeout(() => setSlow(true), 450); return () => clearTimeout(t); }, [ui.ready]);
  useLayoutEffect(() => { reserve(root.current, stage.current); }, [styled, ui.selected, ui.time, ui.panel, options.embed]);

  const s = stage.current, scene = s?.scene, count = scene?.nodes.length ?? 0, node = ui.selected != null ? scene?.nodes[scene.at.get(ui.selected)] : null, hasTime = (scene?.times.length ?? 0) > 1 && scene.times[0] < scene.times[scene.times.length - 1];
  const openTime = (on) => { latest.current.onOptions?.({ timeline: on }); patch({ time: on }); if (on) { s.clock.play(); s.wake(); } else { s.clock.set(null); setClock(null); s.wake(); } };
  const size = () => reserve(root.current, stage.current);
  const mark = (key) => { const next = ui.marked === key ? null : key; patch({ marked: next }); s.mark(next === null ? null : scene.nodes.filter((n, i) => scene.cat.key[i] === next).map((n) => n.id)); };

  return html`<div ref=${root} class=${cls('gx', (node || ui.panel) && 'has-card', ui.panel && 'has-panel', options.embed && 'is-embed')} style="position:relative;overflow:hidden;width:100%;height:100%" tabindex="0" role="application" aria-label=${label || '關係圖'} aria-describedby=${id + 'd'} onKeyDown=${(e) => keys(e, s, latest.current, root.current)}>
    <canvas ref=${canvas} style=${`position:absolute;inset:0;width:100%;height:100%;touch-action:${options.embed ? 'pan-y' : 'none'}`} aria-hidden="true"></canvas>
    <p id=${id + 'd'} class="gx-sr">方向鍵移到相連的節點，Enter 打開，Esc 取消選取，加號和減號縮放，斜線搜尋。</p>
    <p class="gx-sr" role="status">${node ? describe(scene, node) : ''}</p>
    ${styled && s && html`
      ${count > 0 && html`<div class="gx-top">
        ${tools.has('search') && html`<${Search} stage=${s} scene=${ui.version} />`}
        <span class="gx-sp"></span>
        ${tools.has('depth') && options.focus != null && html`<${DepthPicker} value=${options.depth} onChange=${(depth) => change({ depth })} />`}
        ${tools.has('time') && hasTime && html`<button type="button" class=${cls('gx-btn', ui.time && 'is-on')} aria-pressed=${String(ui.time)} title="看它怎麼長出來的" aria-label="時間播放" onClick=${() => openTime(!ui.time)}><${Icon} name="hourglass" /></button>`}
        ${tools.has('options') && html`<button type="button" class=${cls('gx-btn', ui.panel && 'is-on')} aria-expanded=${String(ui.panel)} title="顯示方式" aria-label="顯示方式" onClick=${() => patch({ panel: !ui.panel })}><${Icon} name="sliders-horizontal" /></button>`}
      </div>`}
      ${ui.panel && html`<${OptionsPanel} options=${options} scene=${scene} onChange=${change} onClose=${() => patch({ panel: false })} stage=${s} title=${label} depth=${options.focus != null && !tools.has('depth')} />`}
      ${tools.has('legend') && count > 0 && html`<${Legend} scene=${scene} theme=${s.paints} marked=${ui.marked} onMark=${mark} raised=${ui.time} onSize=${size} />`}
      ${tools.has('zoom') && count > 0 && html`<div class=${cls('gx-zoom', ui.time && 'is-up')} role="group" aria-label="縮放">
        <button type="button" class="gx-btn is-step" title="放大" aria-label="放大" onClick=${() => s.zoomBy(1.4)}><${Icon} name="plus" /></button>
        <button type="button" class="gx-btn is-step" title="縮小" aria-label="縮小" onClick=${() => s.zoomBy(1 / 1.4)}><${Icon} name="minus" /></button>
        <button type="button" class="gx-btn" title="看全部" aria-label="看全部" onClick=${() => s.fit()}><${Icon} name="corners-out" /></button>
      </div>`}
      ${ui.time && hasTime && html`<${TimeBar} stage=${s} state=${clock} scene=${ui.version} onClose=${() => openTime(false)} />`}
      ${node && tools.has('card') && html`<${NodeCard} key=${node.id} scene=${scene} paints=${s.paints} node=${node} render=${props.renderCard} onOpen=${props.onOpen} onGo=${(i) => { s.setSelect(i); s.goTo(i); }} onClose=${() => s.setSelect(-1)} raised=${ui.time} onSize=${size} />`}
      ${!ui.ready && slow && count > 0 && html`<p class="gx-wait" role="status">正在排 ${count.toLocaleString('zh-TW')} 個節點…</p>`}
      ${count === 0 && html`<div class="gx-empty">${empty ?? (nodes.length ? html`<b>這個條件下沒有節點</b><p>放寬篩選，或把孤立的節點也顯示出來。</p>` : html`<b>這裡還沒有節點</b><p>有了內容，再把它們連起來，關係就會長在這裡。</p>`)}</div>`}`}
    ${children}
  </div>`;
}

// 工具列、時間軸、卡片會擋住邊緣：告訴鏡頭，置中時避開
function reserve(root, stage) {
  if (!root || !stage) return;
  const r = root.getBoundingClientRect(), k = r.width ? root.clientWidth / r.width : 1, box = (q) => { const b = root.querySelector(q)?.getBoundingClientRect(); return b && b.width ? { top: (b.top - r.top) * k, bottom: (b.bottom - r.top) * k, left: (b.left - r.left) * k, w: b.width * k, h: b.height * k } : null; };
  const top = box('.gx-top'), time = box('.gx-time'), panel = box('.gx-panel'), card = panel || box('.gx-card'), low = card && card.w > root.clientWidth * 0.7;
  const inset = { top: top ? Math.min(top.bottom, root.clientHeight * 0.2) : 0, right: panel && !low ? Math.min(root.clientWidth * 0.5, root.clientWidth - panel.left) : 0, left: 0, bottom: Math.min(root.clientHeight * 0.55, Math.max(time ? root.clientHeight - time.top : 0, low ? root.clientHeight - card.top : 0)) };
  const was = stage.camera.inset; stage.camera.inset = inset;
  if (stage.auto && stage.ready && ['top', 'right', 'bottom'].some((side) => was[side] !== inset[side])) { stage.stale = true; stage.wake(); }
  if (card && stage.select >= 0) { if (low) stage.reveal(stage.select); else stage.dodge({ x: card.left, y: card.top, w: card.w, h: card.h }); } else if (low && !stage.auto && was.bottom !== inset.bottom) stage.fit();
  // 名稱不要寫在工具、圖例、卡片底下
  stage.blocks = ['.gx-find', '.gx-depth', '.gx-top .gx-btn', '.gx-zoom', '.gx-legend', '.gx-time', '.gx-panel', '.gx-card'].flatMap((q) => [...root.querySelectorAll(q)]).map((el) => el.getBoundingClientRect()).filter((b) => b.width && b.height).map((b) => ({ x: (b.left - r.left) * k, y: (b.top - r.top) * k, w: b.width * k, h: b.height * k })); stage.redraw();
}
const describe = (scene, node) => { const i = scene.at.get(node.id), kind = scene.cat.legend.find((c) => c.key === scene.cat.key[i])?.name; return `${scene.titles[i]}${kind ? `，${kind}` : ''}，${scene.deg[i] ? `${scene.deg[i]} 個連結` : '沒有連結'}${node.ghost ? '，還沒建立' : ''}`; };

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
function keys(e, s, props, root) {
  if (e.target === root) delete root.dataset.by;
  if (e.target !== root || !s || e.ctrlKey || e.metaKey || e.altKey) return;
  if (ARROWS[e.key]) s.step(...ARROWS[e.key]);
  else if (e.key === 'Enter') { const n = s.scene.nodes[s.select]; if (!n) return; props.onOpen?.(n); }
  else if (e.key === 'Escape') { if (s.select < 0 && !s.path && !s.hits.length) return; s.path = null; s.search(''); s.setSelect(-1); s.aim(); }
  else if (e.key === '+' || e.key === '=') s.zoomBy(1.3); else if (e.key === '-') s.zoomBy(1 / 1.3); else if (e.key === '0') s.fit();
  else if (e.key === '/') { const box = root.querySelector('.gx-in input'); if (!box) return; if (box.offsetParent) box.focus(); else root.querySelector('.gx-find-b').click(); }
  else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { const n = s.select; if (n < 0) return; const r = root.getBoundingClientRect(); s.on.context?.({ type: 'node', node: s.scene.nodes[n], edge: null, x: r.left + s.painter.px[n], y: r.top + s.painter.py[n] }); }
  else return;
  e.preventDefault(); e.stopPropagation();
}

// 給呼叫端用的把手
function makeApi(s, patch) {
  const at = (id) => s.scene.at.get(id) ?? -1, ids = (list) => list.map((i) => s.scene.nodes[i].id);
  let turn = 0;
  const go = (step) => { if (!s.hits.length) return null; turn = (turn + step + s.hits.length) % s.hits.length; const i = s.hits[turn]; s.setSelect(i); s.goTo(i); return s.scene.nodes[i].id; };
  return {
    fit: (list) => s.fit(list),                                             // 看全部；給 id 陣列就只看那些
    focus: (id, { zoom, select = true } = {}) => { const i = at(id); if (i < 0) return false; if (select) s.setSelect(i); s.goTo(i, zoom); return true; },     // 鏡頭平滑移過去
    zoomIn: () => s.zoomBy(1.4), zoomOut: () => s.zoomBy(1 / 1.4),
    search: (q) => { turn = -1; const r = ids(s.search(q)); s.aim(); return r; }, next: () => go(1), prev: () => go(-1),
    select: (id) => s.setSelect(id == null ? -1 : at(id)), selected: () => s.scene.nodes[s.select]?.id ?? null,
    highlight: (list) => s.mark(list), clear: () => { s.path = null; s.markIds = s.marked = null; s.search(''); s.setSelect(-1); s.aim(); patch({ marked: null }); },
    showPath: (a, b) => s.showPath(a, b),                                    // 沒有路就回 null
    pin: (id) => s.pin(id), unpin: (id) => s.unpin(id), isPinned: (id) => s.pinned.has(id), positions: () => s.positions(), relayout: (seed) => s.rearrange(seed),
    play: () => { patch({ time: true }); const ok = s.clock.play(); s.wake(); return ok; }, pause: () => s.clock.pause(), setTime: (t) => { patch({ time: t !== null }); s.clock.set(t); s.wake(); },
    toPNG: (o) => s.toPNG(o), toSVG: (o) => s.toSVG(o),
    screenPos: (id) => { const i = at(id), r = s.root.getBoundingClientRect(); return i < 0 ? null : { x: r.left + s.camera.sx(s.x[i]), y: r.top + s.camera.sy(s.y[i]) }; },
    nodeAt: (x, y) => { const r = s.root.getBoundingClientRect(), i = s.hit({ x: x - r.left, y: y - r.top }); return i < 0 ? null : s.scene.nodes[i].id; },
    stats: () => ({ nodes: s.scene.nodes.length, edges: s.scene.edges.length, paintMs: s.stats.paint, settled: s.runner.settled, mode: s.runner.mode })
  };
}
