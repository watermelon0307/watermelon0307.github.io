// 舞台：決定每個節點現在該用 DOM 畫、用 canvas 畫成色塊、還是先不畫，並在每一幀只做必要的事。
// 由下而上：格線 → 外框（DOM）→ 連線與遠看的節點（canvas）→ 節點（DOM）→ 筆畫與標註箭頭（canvas）→ 正在畫／拖的東西（canvas）→ 選取框
import { aabb, containsBox, inflate, overlaps, inRotBox, unionBoxes } from './geom.mjs';
import { Sheet } from './sheet.mjs';
import { paintEdges, paintLabels, paintInk, paintBoxes, edgeWidth, dashOf, LABEL_SIZE } from './paint.mjs';
import { renderBuiltin, stickyFill, LINE } from './nodes.mjs';
import { wrapText } from './text.mjs';

const LOD_STEPS = [30, 46, 70, 110, 170];   // 螢幕上長邊小於幾 px 就改畫色塊
const MAX_DOM = 420;                        // DOM 節點太多時，門檻往上調
const REST = 130;                           // 停多久算靜止（毫秒）

function withFields(node, fields) {
  const out = { ...node };
  for (const [key, v] of Object.entries(fields || {})) { const [a, b] = key.split('.'); if (b) out[a] = { ...out[a], [b]: v }; else out[a] = v; }
  return out;
}
const now = () => performance.now();
const div = (cls) => { const d = document.createElement('div'); d.className = cls; return d; };

export class Stage {
  constructor(s) {
    this.s = s;
    this.views = new Map(); this.queue = []; this.stale = new Set();
    this.boxes = []; this.tops = []; this.inks = []; this.region = null; this.lod = LOD_STEPS[0];
    this.origin = { x: 0, y: 0 }; this.movedAt = -1e9; this.moving = false;
    this.grid = div('cv-grid'); this.back = div('cv-world is-back'); this.world = div('cv-world');
    this.under = new Sheet('is-under', (ctx, area, cam) => this.paintUnder(ctx, area, cam));
    this.over = new Sheet('is-over', (ctx, area, cam) => this.paintOver(ctx, area, cam));
    this.live = document.createElement('canvas'); this.live.className = 'cv-sheet is-live'; this.live.setAttribute('aria-hidden', 'true');
    s.root.append(this.grid, this.back, this.under.el, this.world, this.over.el, this.live);
  }

  // ——— 每一幀 ———
  /** 回傳還有沒有事沒做完（要不要再排一幀）。moved：這一幀鏡頭有動 */
  frame(t, moved) {
    const { cam } = this.s;
    if (moved) { this.movedAt = t; if (!this.moving) this.setMoving(true); }
    this.placeWorld(cam);
    const rest = t - this.movedAt > REST;
    const preview = this.moving && !rest && this.s.model.index.size > MAX_DOM;
    if (this.needsCull(cam, preview) || (rest && this.region?.preview)) this.cull(preview);
    // 剛打開時多給一點時間，第一眼就看到內容；之後每幀只做一小份
    const more = this.work(t, this.started ? (this.moving ? 5 : 9) : 40);
    this.started = true; this.wireDebt = false;
    // 移動中只有露出沒畫過的地方才重畫；停下來再補一次清楚的
    for (const sheet of [this.under, this.over]) {
      if (sheet.dirty || !sheet.covers(cam, this.moving && !rest) || (rest && !sheet.crisp(cam))) {
        // 改變可見區後，舊的排程由這次實際要畫的連線取代。
        if(sheet.pending)sheet.pending.length=0;
        sheet.draw(cam);
        // 只在整張圖都落在畫布內時，才能重用超出原視口的空白。待算的連線完成後整層重畫。
        const overview = this.region?.overview;
        if (overview && !this.s.moving.size && !this.s.liveEdges.size) {
          const area = cam.visible(sheet.pad - 16);
          const lines = unionBoxes(this.s.wires.index.items.values());
          sheet.whole = containsBox(area, overview.bounds) && (!lines || containsBox(area, lines));
        }
      } else {
        if (moved) sheet.place(cam);
        if(sheet.pending?.length)this.prepareWires(sheet);
      }
    }
    if (this.moving && rest) { this.setMoving(false); this.settle(); }
    this.paintLive(cam);
    // 停下來那一刻才排進來的更新（換清楚的圖），也要有下一幀來做
    return more || this.moving || this.wireDebt || this.stale.size > 0;
  }

  setMoving(on) { this.moving = on; this.s.root.classList.toggle('is-moving', on); }
  // 縮放停下來之後才更新的細節：圖片換清楚的、在意縮放的節點重畫
  settle() {
    this.tints = this.tintTheme = null;
    const { s } = this;
    this.sharpen(s.cam);
    this.world.style.setProperty('--cv-zoom', s.cam.zoom);
    this.back.style.setProperty('--cv-zoom', s.cam.zoom);
    if (this.restZoom !== s.cam.zoom) { this.restZoom = s.cam.zoom; for (const [id, v] of this.views) if (v.type.zoomAware) this.stale.add(id); }
    s.onRest();
  }

  placeWorld(cam) {
    // 離原點很遠時 transform 的數字太大會失準，節點會抖：把世界的原點搬過來
    if (Math.abs(cam.x - this.origin.x) > 50000 || Math.abs(cam.y - this.origin.y) > 50000) { this.origin = { x: Math.round(cam.x / 1000) * 1000, y: Math.round(cam.y / 1000) * 1000 }; for (const v of this.views.values()) this.place(v, true); }
    const t = this.worldAt(cam, cam.zoom);
    if (t === this.worldT) return;
    this.worldT = this.world.style.transform = this.back.style.transform = t;
    this.placeGrid(cam);
  }

  worldAt(cam, zoom) { return `translate(${cam.w / 2 - (cam.x - this.origin.x) * zoom}px,${cam.h / 2 - (cam.y - this.origin.y) * zoom}px) scale(${zoom})`; }
  // 一般（1 倍）螢幕上，Chrome 停下來之後會沿用移動時的點陣圖，沒對齊像素，字會糊。倍率換成差一點點的，它才會重新算；兩個數字輪流用，每次停下來都不一樣
  sharpen(cam) {
    if (devicePixelRatio > 1) return;
    this.nudge = this.nudge === 2e-6 ? 4e-6 : 2e-6;
    this.world.style.transform = this.back.style.transform = this.worldAt(cam, cam.zoom * (1 + this.nudge));
  }

  placeGrid(cam) {
    const { grid } = this.s.opts, el = this.grid.style;
    if (!grid || grid.type === 'none') { if (el.display !== 'none') el.display = 'none'; return; }
    let step = grid.size * cam.zoom;
    while (step < 15) step *= 2;
    if (this.gridStep !== step || this.gridType !== grid.type) {
      this.gridStep = step; this.gridType = grid.type; el.display = '';
      this.grid.className = 'cv-grid is-' + grid.type;
      el.backgroundSize = `${step}px ${step}px`; el.width = cam.w + step * 2 + 'px'; el.height = cam.h + step * 2 + 'px';
      this.gridW = cam.w;
    } else if (this.gridW !== cam.w || this.gridH !== cam.h) { el.width = cam.w + step * 2 + 'px'; el.height = cam.h + step * 2 + 'px'; this.gridW = cam.w; }
    this.gridH = cam.h;
    const off = (size, at) => (((size / 2 - at * cam.zoom) % step) + step) % step - step;
    el.transform = `translate(${off(cam.w, cam.x)}px,${off(cam.h, cam.y)}px)`;
  }

  // ——— 誰該出現 ———
  needsCull(cam, preview = false) {
    if (!this.region || this.region.version !== this.s.model.version || this.region.pins !== this.pins()) return true;
    // 已經縮到整面參考板都在畫面內，而且每張卡片都只顯示色塊。跨回細節門檻時重新分層。
    const overview = this.region.overview;
    if (overview) return cam.zoom >= overview.limit || !containsBox(cam.visible(overview.pad), overview.bounds);
    const k = cam.zoom / this.region.zoom;
    // 只有持續移動中的大圖可以多沿用幾幀。露出新區域或停止移動時恢復一般門檻。
    return k > (preview ? 1.55 : 1.25) || k < (preview ? 0.73 : 0.8) || !containsBox(this.region.box, cam.visible(60));
  }
  // 編輯中、鍵盤停在上面、正在拖的節點，移出畫面也不能拿掉，不然輸入到一半會消失、焦點會不見
  pinned() { const { edit, focusId, moving } = this.s; return new Set([edit?.id, focusId, ...[...moving].filter((id) => this.views.has(id))].filter((id) => id && this.s.model.get(id))); }
  pins() { return (this.s.edit?.id || '') + '|' + (this.s.focusId || ''); }

  cull(preview = false) {
    const { s } = this, { model, cam } = s, pad = Math.min(440, Math.max(cam.w, cam.h) * 0.42), box = cam.visible(pad), pins = this.pinned();
    this.region = { box, zoom: cam.zoom, version: model.version, pins: this.pins() };
    const near = [];
    for (const id of model.index.query(box)) if (!model.isHidden(id)) near.push(model.nodes.get(id));
    this.lod = this.pickLod(near, cam.zoom);
    // 快速縮放大圖時，避免邊長只有幾十像素的卡片來回切換縮圖和 DOM。
    // 編輯中的卡片仍保留，鏡頭停下後立即恢復正常細節。
    if (preview && near.length > MAX_DOM && cam.zoom < 0.28) {
      this.region.preview = true;
      this.lod = Math.max(this.lod, 70);
    }
    const want = new Map(), inks = [];
    this.boxes = []; this.tops = []; this.inks = [];
    for (const n of near) {
      const type = s.typeOf(n);
      if (type.ink && !pins.has(n.id)) inks.push(n);
      else if (pins.has(n.id) || Math.max(n.w, n.h) * cam.zoom >= this.lod) want.set(n.id, n);
      else this.boxes.push(n);
    }
    for (const id of pins) if (!want.has(id) && !model.isHidden(id)) want.set(id, model.get(id));
    if (!want.size && !inks.length && near.length > MAX_DOM && near.length === model.index.size) {
      let longest = 0;
      for (const n of near) longest = Math.max(longest, n.w, n.h);
      const limit = this.region.preview ? Math.min(0.28, 70 / longest) : Math.min(0.22, LOD_STEPS[0] / longest);
      const margin = this.region.preview ? pad : 60;
      if (cam.zoom < limit) {
        const bounds = unionBoxes(near);
        if (containsBox(cam.visible(margin), bounds)) this.region.overview = { limit, bounds, pad: margin };
      }
    }
    this.sortLayers(inks, want);
    this.mountDiff(want, cam);
    this.under.dirty = this.over.dirty = true;
  }

  pickLod(nodes, zoom) {
    if (nodes.length <= MAX_DOM) return LOD_STEPS[0];
    for (const step of LOD_STEPS) {
      let n = 0;
      for (const m of nodes) {
        if (Math.max(m.w, m.h) * zoom >= step && !this.s.typeOf(m).ink && ++n > MAX_DOM) break;
      }
      if (n <= MAX_DOM || step === LOD_STEPS[LOD_STEPS.length - 1]) return step;
    }
    return LOD_STEPS[0];
  }

  // 筆畫多半疊在最上面，全部畫進同一張 canvas 最省；只有被別的節點蓋住的，才要用 DOM 排進正確的上下順序。
  // 反過來，縮成色塊的小節點如果疊在大節點（例如圖片）上面，就要畫在上層那張，不然會被遮掉
  sortLayers(inks, want) {
    if(!inks.length && !want.size){
      const ranks=this.s.model.ranks();
      this.boxes.sort((a,b)=>ranks.get(a.id)-ranks.get(b.id));
      return;
    }
    const { model } = this.s, ranks = model.ranks(), ink = new Set(inks.map((n) => n.id)), small = new Set(this.boxes.filter((n) => !this.s.isContainer(n)).map((n) => n.id)), covered = new Set(), above = new Set();
    if (ink.size || small.size) for (const n of want.values()) {
      if (this.s.isContainer(n)) continue;
      const rank = ranks.get(n.id);
      for (const id of model.index.query(aabb(n))) if (ink.has(id)) { if (ranks.get(id) < rank) covered.add(id); } else if (small.has(id) && ranks.get(id) > rank) above.add(id);
    }
    for (const n of inks) if (covered.has(n.id)) want.set(n.id, n); else this.inks.push(n);
    const byRank = (a, b) => ranks.get(a.id) - ranks.get(b.id);
    this.tops = this.boxes.filter((n) => above.has(n.id)).sort(byRank); this.boxes = this.boxes.filter((n) => !above.has(n.id)).sort(byRank);
    this.inks.sort(byRank);
  }

  mountDiff(want, cam) {
    for (const [id, v] of this.views) if (!want.has(id)) this.unmount(id, v);
    const far = (n) => Math.abs(n.x + n.w / 2 - cam.x) + Math.abs(n.y + n.h / 2 - cam.y);
    this.queue = [...want.values()].filter((n) => !this.views.has(n.id)).sort((a, b) => far(b) - far(a)).map((n) => n.id);
  }

  // 還沒輪到的節點先畫色塊，之後每一幀補幾個：快速滑過一大片時不會卡住
  work(t, budget) {
    const { model } = this.s, before = this.queue.length;
    while (this.queue.length && now() - t < budget) { const id = this.queue.pop(); if (model.get(id)) this.mount(id); }
    while (this.stale.size && now() - t < budget + 3) { const id = this.stale.values().next().value; this.stale.delete(id); const v = this.views.get(id); if (v) this.update(v); }
    // 都補齊了，把墊在底下的替代色塊擦掉
    if (before && !this.queue.length) this.under.dirty = true;
    return this.queue.length > 0 || this.stale.size > 0;
  }

  // ——— 單一節點 ———
  mount(id) {
    const old = this.views.get(id);
    if (old) return old;
    const node = this.s.model.get(id), el = div('cv-node'), body = div('cv-body'), type = this.s.typeOf(node), v = { id, el, body, type, node: null, cleanup: null, t: '', back: this.s.isContainer(node) };
    el.dataset.id = id; el.tabIndex = -1; el.setAttribute('role', 'group');
    el.append(body);
    this.views.set(id, v);
    // 先放進頁面再畫：編輯框要在頁面上才拿得到焦點
    (v.back ? this.back : this.world).append(el);
    this.update(v);
    return v;
  }
  unmount(id, v = this.views.get(id)) {
    if (!v) return;
    this.views.delete(id); this.stale.delete(id);
    try { v.cleanup?.(); } catch (e) { console.error(e); }
    v.el.remove();
  }

  update(v) {
    const { s } = this, node = s.drafts.get(v.id) || s.model.get(v.id);
    if (!node) return this.unmount(v.id, v);
    const type = s.typeOf(node), back = s.isContainer(node);
    // 換了種類、或上次畫壞了：給一個乾淨的容器重新開始
    if (type !== v.type || v.broken) this.freshBody(v, type);
    if (back !== v.back && v.el.parentNode) { v.back = back; (back ? this.back : this.world).append(v.el); }
    v.node = node;
    const title = type.title(node), selected = s.sel.has(v.id) || s.sel.has(s.model.unitOf(v.id, s.scope)), editing = s.edit?.id === v.id, cls = `cv-node${selected ? ' is-selected' : ''}${editing ? ' is-editing' : ''}${s.model.isLocked(v.id) ? ' is-locked' : ''}${s.dimmed(v.id) ? ' is-dim' : ''}`;
    if (v.el.className !== cls) v.el.className = cls;
    v.el.setAttribute('aria-label', title === type.label || title.startsWith(type.label) ? title : title + '，' + type.label);
    const mark = s.marks.get(v.id);
    v.el.classList.toggle('is-marked', !!mark?.color);
    if (mark?.color) v.el.style.setProperty('--mark', s.cssColor(mark.color)); else v.el.style.removeProperty('--mark');
    this.place(v, true);
    this.renderBody(v, node, type, { title, selected, editing });
    this.renderPorts(v, node);
  }

  freshBody(v, type) {
    try { v.cleanup?.(); } catch (e) { console.error(e); }
    const body = div('cv-body');
    v.body.replaceWith(body);
    Object.assign(v, { body, type, cleanup: null, broken: false });
  }

  renderBody(v, node, type, { title, selected, editing }) {
    const { s } = this, box = s.model.box(v.id);
    const ctx = { selected, editing, zoom: s.cam.zoom, box, title, label: type.label, theme: s.theme, images: s.images, measure: (n) => s.measureFor(n), edit: editing ? s.edit : null, surface: s.api };
    // 拖曳縮放時把當下的大小直接放進節點，使用端不必知道有「暫時的框」
    const extra = { ...(box.k && type.scale?.(node, box.k)), ...(box.wrap && node.data.autoW && { 'data.autoW': null }) };
    const seen = box === node ? node : withFields({ ...node, x: box.x, y: box.y, w: box.w, h: box.h, rot: box.rot || 0 }, extra);
    try {
      const own = type.own?.render || s.opts.renderNode, r = own ? own(seen, v.body, ctx) : false;
      if (r === false) renderBuiltin(seen, v.body, ctx); else if (typeof r === 'function') v.cleanup = r;
    } catch (e) {
      // 一個節點畫壞了，不能拖垮整張畫布
      console.error('節點畫不出來', v.id, e);
      this.freshBody(v, type);
      v.broken = true; v.body.textContent = title + '（這個節點畫不出來）'; v.body.className = 'cv-body cv-card';
    }
  }

  renderPorts(v, node) {
    const ports = this.s.portsOf(node), key = JSON.stringify(ports);
    if (v.portKey === key) return;
    v.portKey = key; v.portBox?.remove(); v.portBox = null;
    if (!ports?.length) return;
    v.portBox = div('cv-ports');
    for (const p of ports) {
      const i = div(`cv-port is-${p.side || 'right'} is-${p.kind || 'out'}`), at = (p.at ?? 0.5) * 100 + '%', across = p.side === 'left' || p.side === 'right' || !p.side;
      i.dataset.port = p.id;
      if (across) { i.style.top = at; i.style[p.side === 'left' ? 'left' : 'right'] = '0'; } else { i.style.left = at; i.style[p.side] = '0'; }
      if (p.color) i.style.setProperty('--port', this.s.cssColor(p.color));
      if (p.label) { const l = div('cv-port-label'); l.textContent = p.label; i.append(l); }
      v.portBox.append(i);
    }
    v.el.append(v.portBox);
  }

  place(v, force) {
    const { model } = this.s, b = model.box(v.id);
    if (!b) return;
    const t = `translate(${b.x - this.origin.x}px,${b.y - this.origin.y}px)${b.rot ? ` rotate(${b.rot}deg)` : ''}`;
    if (t !== v.t) v.el.style.transform = v.t = t;
    if (b.w !== v.w || b.h !== v.h) { v.w = b.w; v.h = b.h; v.el.style.width = b.w + 'px'; v.el.style.height = b.h + 'px'; }
    if (force) { const z = String(model.ranks().get(v.id) || 1); if (z !== v.z) v.el.style.zIndex = v.z = z; }
  }

  // ——— 更新入口 ———
  // patches 套用之後：有 DOM 的重畫，其他的下次 cull 會處理
  changed(patches) {
    const { model } = this.s;
    for (const p of patches) {
      if (p.kind !== 'node') continue;
      const v = this.views.get(p.id);
      if (v && !model.get(p.id)) this.unmount(p.id, v); else if (v) this.stale.add(p.id);
      // 鎖定、隱藏會影響整串底下的節點
      if (p.op === 'set' && ('locked' in p.value || 'hidden' in p.value)) for (const id of model.expand([p.id])) if (this.views.has(id)) this.stale.add(id);
    }
    this.restack();
  }
  // 整份文件換掉：沒變的節點不必重畫，但上層的鎖定、隱藏和大家的上下順序都可能變了
  reloaded(ids) { this.refresh(this.s.model.expand(ids)); this.region = null; this.restack(); }
  // 新增、刪除、換上層、換種類都會讓別的節點跟著換順序，所以每次都全部對一遍（只動真的不一樣的）
  restack() { for (const v of this.views.values()) this.place(v, true); this.dirty(); }
  dirty() {
    this.tints = this.tintTheme = null;
    this.under.dirty = this.over.dirty = true;
  }
  // 只是選取狀態變了：內建節點換 class 就好，使用端自己畫的才需要重畫
  flagged(ids) {
    const { s } = this;
    for (const id of ids) {
      const v = this.views.get(id);
      if (!v) continue;
      v.el.classList.toggle('is-selected', s.sel.has(id) || s.sel.has(s.model.unitOf(id, s.scope)));
      if (v.type.own?.render || s.opts.renderNode) this.stale.add(id);
    }
  }
  refresh(ids) { for (const id of ids) if (this.views.has(id)) this.stale.add(id); }
  refreshAll() { for (const id of this.views.keys()) this.stale.add(id); this.worldT = ''; this.gridStep = 0; this.region = null; this.dirty(); }

  // 拖曳中：只搬位置；大小有變而且內容要跟著變的才重畫
  previewed(ids) {
    for (const id of ids) {
      const v = this.views.get(id);
      if (!v) continue;
      const w = v.w, h = v.h;
      this.place(v);
      if ((w !== v.w || h !== v.h) && (v.type.liveResize || v.type.own?.liveResize || v.node.type === 'image')) this.update(v);
    }
  }

  /** 文字真正排出來的大小（節點自己的尺寸，不受縮放影響）；畫面外沒有 DOM 的就用量字寬的方式算 */
  textSize(id) {
    const { s } = this, v = this.views.get(id), run = v?.body.querySelector('.cv-text-run,.cv-edit'), n = s.drafts.get(id) || s.model.get(id);
    if (run) return { w: run.offsetWidth + 1, h: run.offsetHeight };
    if (!n) return null;
    const size = n.style.fontSize || 16, m = s.measureFor(n), text = String(n.data.text || ''), lines = n.data.autoW ? text.split('\n') : wrapText(text, s.model.box(id).w / size, m);
    return { w: Math.ceil(Math.max(...lines.map((l) => m(l)), 0.5) * size) + 1, h: Math.round(lines.length * size * LINE) };
  }
  // 橡皮擦碰到的筆畫先藏起來（有些筆畫是用 DOM 畫的）
  hideInk() { const { hiddenInk } = this.s; for (const [id, v] of this.views) if (v.type.ink) v.el.style.visibility = hiddenInk.has(id) ? 'hidden' : ''; this.over.dirty = true; }

  // ——— canvas 內容 ———
  edgeItem(id, live, raw = this.s.model.edge(id), cached) {
    if (!raw || raw.hidden) return null;
    const { s } = this, edge = s.labelAt?.id === id ? { ...raw, labelAt: s.labelAt.t } : raw;
    const route = cached === undefined ? s.wires.route(id, { live }) : cached;
    if (!route) return null;
    const mark = s.marks.get(id), width = mark?.width || edgeWidth(edge);
    return { edge, route, width, dash: dashOf(edge, width), color: s.theme.color(mark?.color || edge.color, 'var(--ink-3)') || s.theme.color('var(--ink-3)'), labelColor: edge.color ? s.theme.color('var(--ink)') : null, dim: s.dimmed(id) };
  }
  // 先補路線快取，整批好了才重畫該層。另一層以及已畫完的上千個色塊不必每一幀重畫。
  prepareWires(sheet) {
    const {s}=this, start=now(), budget=this.moving?3:6;
    const pending=sheet.pending;
    while(pending.length){
      const id=pending.pop();
      if(!s.wires.routes.has(id)&&s.model.edge(id))s.wires.route(id);
      if(now()-start>=budget)break;
    }
    if(!pending.length)sheet.dirty=true;
    this.wireDebt=true;
  }

  edgesIn(area, over) {
    const { s } = this, out = [];
    if (over && s.wires.above?.size === 0) return out;
    // 擴大同一個視窗，無需替每條連線另配一個外框。
    const sheet = over ? this.over : this.under, padded = inflate(area, 20);
    let remaining = this.moving?2:6;
    for (const id of s.wires.index.query(area)) {
      if (s.liveEdges.has(id) && !s.copying) continue;
      const edge = s.model.edge(id);
      if (!edge || edge.hidden || s.wires.isOver(edge) !== over) continue;
      // 只計入新路線的時間。遍歷已算好的連線就用完預算時，最後幾條會一直輪不到。
      const cached = s.wires.routes.get(id), missing = cached === undefined;
      if (missing && remaining <= 0) {
        this.wireDebt = true;
        if(sheet)(sheet.pending??=[]).push(id);
        continue;
      }
      const knownBox = cached?.box;
      if (cached === null || (knownBox && !overlaps(knownBox, padded))) continue;
      const start = missing ? now() : 0;
      const it = this.edgeItem(id, false, edge, cached);
      if (missing) remaining -= now() - start;
      if (it && (knownBox || overlaps(it.route.box, padded))) out.push(it);
    }
    return out;
  }
  paintWires(ctx, items, cam) {
    if (!items.length) return;
    const { theme } = this.s, paperAt = (p) => this.paperAt(p);
    paintEdges(ctx, items, { zoom: cam.zoom, paperAt });
    if (cam.zoom * LABEL_SIZE >= 6) { const l = items.filter((i) => i.edge.label && this.s.labelEdit !== i.edge.id); if (l.length) paintLabels(ctx, l, { theme, font: theme.font('--f-ui'), paperAt }); }
  }
  // 標籤的底色要和它後面的紙一樣：落在外框裡就用外框的顏色
  paperAt(p) { const { theme } = this.s, frame = this.frameColorAt(p); return frame ? theme.solid(frame) : theme.color('var(--cv-paper)'); }
  frameColorAt(p) {
    const { s } = this, { model } = s;
    let top = null;
    for (const id of model.index.query({ x: p.x, y: p.y, w: 0, h: 0 })) { const n = model.get(id); if (s.isContainer(n) && !model.isHidden(id) && inRotBox(p, n) && (!top || model.ranks().get(id) > model.ranks().get(top.id))) top = n; }
    return top && s.theme.color(top.style.fill, 'var(--surface)');
  }

  look = (node) => {
    const { s } = this, type = s.typeOf(node);
    // 縮放中沿用同一張內建卡片的縮圖配色。自訂外觀和圖片仍在每次重繪時取得。
    if (!this.moving || type.own?.lod || node.type === 'image') return this.appearance(node, type);
    if (this.tintTheme !== s.theme.colors || !this.tints) {
      this.tintTheme = s.theme.colors;
      this.tints = new WeakMap();
    }
    let look = this.tints.get(node);
    if (!look) this.tints.set(node, look = this.appearance(node, type));
    return look;
  };
  appearance(node, type) {
    const { s } = this, own = type.own?.lod?.(node, s.theme);
    if (own) return { ...own, fill: own.fill && s.theme.color(own.fill), stroke: own.stroke && s.theme.color(own.stroke), bars: own.bars && s.theme.color(own.bars) };
    const c = (v, d) => s.theme.color(v, d);
    if (node.type === 'sticky') return { fill: c(stickyFill(node), 'var(--cheese-soft)'), bars: node.data.text && s.theme.readable(stickyFill(node)) };
    if (node.type === 'text') return { bars: node.data.text && c(node.style.color, 'var(--ink-2)') };
    if (node.type === 'image') return { image: s.images.thumb(node), fill: c('surface-2', 'var(--surface-2)') };
    if (node.type === 'path') return { stroke: c(node.style.stroke, 'var(--ink)') };
    if (node.type === 'frame') return { fill: c(node.style.fill, 'var(--surface)'), stroke: c('line', 'var(--line)') };
    if (node.type === 'shape') return { fill: c(node.style.fill || 'surface', 'var(--surface)'), stroke: c(node.style.stroke, 'var(--ink-3)'), round: node.data.shape === 'ellipse', bars: node.data.text && c(node.style.color, 'var(--ink-3)') };
    return { fill: c(node.style.fill || 'surface', 'var(--surface)'), stroke: c('line-2', 'var(--line-2)'), bars: c('ink-3', 'var(--ink-3)') };
  }

  // Alt 拖曳複製時，原本那份要留在原地，跟著游標走的是之後才會新增的副本
  stillBox = (id) => (this.s.copying && this.s.moving.has(id) ? this.s.model.get(id) : this.s.model.box(id));

  paintUnder(ctx, area, cam) {
    const { s } = this, model = s.model, boxOf = this.stillBox;
    const frames = [], boxes = [];
    const collect = n => {
      if (!n || (!s.copying && s.moving.has(n.id)) || model.get(n.id) !== n || s.typeOf(n).ink) return;
      (s.isContainer(n) ? frames : boxes).push(n);
    };
    this.boxes.forEach(collect);
    for(const id of this.queue)collect(model.get(id));
    // 靜止畫面的同色路徑要完整。改變整條路徑的邊界，會讓瀏覽器的邊緣平滑取樣不同。
    const wires = this.edgesIn(area, false), opt = { boxOf, area: this.region?.preview ? area : null, looks: this.look, zoom: cam.zoom, dimmed: (id) => s.dimmed(id) };
    paintBoxes(ctx, frames, opt);
    this.paintWires(ctx, wires, cam);
    paintBoxes(ctx, boxes, opt);
    return frames.length + boxes.length + wires.length > 0;
  }
  paintOver(ctx, area, cam) {
    const { s } = this, inks = this.inks.filter((n) => (s.copying || !s.moving.has(n.id)) && !s.hiddenInk.has(n.id)), wires = this.edgesIn(area, true);
    const tops = this.tops.filter((n) => (s.copying || !s.moving.has(n.id)) && s.model.get(n.id) === n);
    if (tops.length) paintBoxes(ctx, tops, { boxOf: this.stillBox, area: this.region?.preview ? area : null, looks: this.look, zoom: cam.zoom, dimmed: (id) => s.dimmed(id) });
    if (inks.length) paintInk(ctx, inks, { theme: s.theme, boxOf: this.stillBox, dimmed: (id) => s.dimmed(id) });
    this.paintWires(ctx, wires, cam);
    return inks.length > 0 || wires.length > 0 || tops.length > 0;
  }

  // 正在動的東西：每一幀重畫，只有這幾個，所以便宜
  paintLive(cam) {
    const { s } = this, { model } = s, busy = s.moving.size || s.liveEdges.size || s.livePaint;
    if (!busy) { if (this.liveOn) { this.liveOn = false; this.live.style.display = 'none'; } return; }
    const dpr = Math.min(devicePixelRatio || 1, 2.5), w = Math.ceil(cam.w * dpr), h = Math.ceil(cam.h * dpr), ctx = this.live.getContext('2d'), k = cam.zoom * dpr;
    if (this.live.width !== w || this.live.height !== h) { this.live.width = w; this.live.height = h; this.live.style.width = cam.w + 'px'; this.live.style.height = cam.h + 'px'; } else { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h); }
    if (!this.liveOn) { this.liveOn = true; this.live.style.display = 'block'; }
    ctx.setTransform(k, 0, 0, k, (cam.w / 2 - cam.x * cam.zoom) * dpr, (cam.h / 2 - cam.y * cam.zoom) * dpr);
    const view = cam.visible(60);
    if (s.moving.size) {
      const list = [], inks = [];
      for (const id of s.moving) { if (this.views.has(id)) continue; const n = model.get(id); if (n && n.type !== 'group' && !model.isHidden(id) && overlaps(aabb(model.box(id)), view)) (s.typeOf(n).ink ? inks : list).push(n); }
      if (list.length) paintBoxes(ctx, list, { boxOf: (id) => model.box(id), looks: this.look, zoom: cam.zoom });
      if (inks.length) paintInk(ctx, inks, { theme: s.theme, boxOf: (id) => model.box(id) });
    }
    if (s.liveEdges.size) this.paintLiveWires(ctx, view, cam);
    s.livePaint?.(ctx, cam);
  }

  paintLiveWires(ctx, view, cam) {
    const { s } = this, { model, shift } = s, ids = this.liveWires(), goes = (id, key, end) => (end.node ? s.moving.has(end.node) : !!s.liveEnds?.get(id)?.[key]);
    // 兩端一起平移的線形狀不會變：拿算好的路線整條搬過去。一次拖兩千個節點時差十倍
    const whole = shift && !s.copying ? new Set(ids.filter((id) => { const e = model.edge(id); return goes(id, 'from', e.from) && goes(id, 'to', e.to); })) : null;
    if (whole?.size) {
      const was = { ...view, x: view.x - shift.x, y: view.y - shift.y }, items = s.wires.index.query(was).filter((id) => whole.has(id)).map((id) => this.edgeItem(id)).filter(Boolean);
      ctx.save(); ctx.translate(shift.x, shift.y); this.paintWires(ctx, items, cam); ctx.restore();
    }
    const near = (id) => { const e = model.edge(id), ends = s.liveEnds?.get(id) || {}, boxes = ['from', 'to'].map((k) => { const p = ends[k] || e[k]; return p.node ? model.box(p.node) : { x: p.x, y: p.y, w: 0, h: 0 }; }).filter(Boolean).map(aabb), u = unionBoxes(boxes); return !!u && overlaps(inflate(u, 60 + Math.hypot(u.w, u.h) * 0.35), view); };
    this.paintWires(ctx, ids.filter((id) => !whole?.has(id) && near(id)).map((id) => this.edgeItem(id, true)).filter(Boolean), cam);
  }

  // 複製拖曳時原本的線留著，只多畫「兩端都一起被複製」的那幾條；正在改接的那條由選取層畫
  liveWires() {
    const { s } = this, ids = [...s.liveEdges].filter((id) => id !== s.link?.id);
    return s.copying ? ids.filter((id) => { const e = s.model.edge(id); return s.moving.has(e.from.node) && s.moving.has(e.to.node); }) : ids;
  }

  // 複製拖曳的替身：外觀照抄一份留在原位，放手後真的副本出現、替身拿掉，看起來不會跳
  ghost(ids) {
    this.ghosts?.forEach((g) => g.remove());
    this.ghosts = [];
    for (const id of ids || []) {
      const v = this.views.get(id), n = this.s.model.get(id);
      if (!v) continue;
      const g = v.el.cloneNode(true);
      g.classList.remove('is-selected'); g.setAttribute('aria-hidden', 'true'); g.removeAttribute('data-id'); g.removeAttribute('tabindex');
      g.style.transform = `translate(${n.x - this.origin.x}px,${n.y - this.origin.y}px)${n.rot ? ` rotate(${n.rot}deg)` : ''}`;
      v.el.before(g); this.ghosts.push(g);
    }
  }

  destroy() { for (const [id, v] of this.views) this.unmount(id, v); }
}
