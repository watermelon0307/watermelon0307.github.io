/* 頭像框工坊（WARMTH OS）
   上面是展示盤：即時預覽，點裝飾可以選取、拖曳移動、拉右上角的把手縮放旋轉；下面是工具抽屜。
   作品存在這台裝置（IndexedDB warmth-frames）：每次儲存都留一個版本，可以回到任何一版。
   「裝備」寫到 localStorage warmth.frames.equip，聊天的微信風格和朋友圈會把頭像框畫在頭像上。 */
(function () {
  'use strict';
  var W = window.WOS, FK = window.FrameKit;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function get(o, p) { return p.split('.').reduce(function (a, k) { return a == null ? a : a[k]; }, o); }
  function put(o, p, v) { var ks = p.split('.'), x = o; for (var i = 0; i < ks.length - 1; i++) x = x[ks[i]]; x[ks[ks.length - 1]] = v; }
  var root = $('#fsroot'), panel = $('#panel');
  var S = {
    cfg: null, from: null, designId: null, dirty: false, tab: 'lib', sel: -1, role: 'a', hist: [], hi: -1, playing: true, pick: false, drawing: null,
    lib: { seg: 'all', series: 'all', rar: 'all', q: '', limit: 60 }, favs: [], recent: [], designs: [], me: { name: '我', av: '' }, chars: [], avSrc: null, avMode: 'me',
    bg: 'dark', motCat: 'sweet', fxCat: 'light', tmp: {}, exp: { fmt: 'png', size: 512, withAvatar: false, fps: 20 }, busy: false
  };
  var TABS = [['lib', '素材庫'], ['shape', '形狀'], ['mat', '材質'], ['color', '配色'], ['deco', '裝飾'], ['fx', '特效'], ['text', '文字'], ['layer', '圖層'], ['anim', '動畫'], ['gen', '生成'], ['scene', '場景']];
  var ROLE_N = { a: '主色', b: '輔色', c: '點綴' };
  var MOTCATS = [['pk', '貼紙包'], ['sweet', '甜美'], ['gothic', '哥德'], ['angel', '天使'], ['cyber', '賽博'], ['luxury', '奢華'], ['magic', '星空'], ['wa', '和風'], ['xianxia', '仙俠'], ['pixel', '像素'], ['liquid', '液態'], ['common', '共用']];
  var ROLES = [['a', '主色'], ['b', '輔色'], ['c', '點綴'], ['w', '白'], ['k', '黑'], ['g', '金'], ['s', '銀']];

  function toast(t) { var el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(function () { el.classList.remove('on'); }, 2400); }
  function hint(t) { $('#hint').textContent = t || ''; }

  // ---------------------------------------------------------------- 預覽頭像
  function placeholderAvatar(name) {
    var c = document.createElement('canvas'); c.width = c.height = 256; var x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 256, 256); g.addColorStop(0, '#5B4A78'); g.addColorStop(1, '#2C2340'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    x.fillStyle = 'rgba(255,240,250,.9)'; x.font = '700 110px "PingFang TC","Noto Sans TC",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(Array.from(name || '我')[0], 128, 136);
    return c.toDataURL('image/png');
  }
  function okImg(u) { return typeof u === 'string' && /^(https?:|data:image\/|blob:|\/)/i.test(u.trim()) ? u.trim() : ''; }

  // ---------------------------------------------------------------- 歷史（復原／重做）
  function pushHist() {
    var s = JSON.stringify(S.cfg);
    if (S.hist[S.hi] === s) return;
    S.hist = S.hist.slice(0, S.hi + 1); S.hist.push(s); if (S.hist.length > 80) S.hist.shift(); S.hi = S.hist.length - 1; undoBtns();
  }
  function undoBtns() { $('[data-act=undo]').disabled = S.hi <= 0; $('[data-act=redo]').disabled = S.hi >= S.hist.length - 1; }
  function jump(d) {
    var i = S.hi + d; if (i < 0 || i >= S.hist.length) return;
    S.hi = i; S.cfg = JSON.parse(S.hist[i]); if (S.sel >= S.cfg.decos.length) S.sel = -1;
    S.dirty = true; M.set(S.cfg); undoBtns(); title(); renderPanel(true);
  }

  // ---------------------------------------------------------------- 套用設定
  var liveRaf = 0;
  function live() { if (liveRaf) return; liveRaf = requestAnimationFrame(function () { liveRaf = 0; S.cfg = FK.normalize(S.cfg); M.set(S.cfg, true); }); }
  function apply(opt) {
    opt = opt || {};
    S.cfg = FK.normalize(S.cfg); S.dirty = true;
    if (S.sel >= S.cfg.decos.length) S.sel = -1;
    M.set(S.cfg, !!opt.quick);
    if (opt.hist !== false) pushHist();
    title();
    if (opt.panel) renderPanel(true);
  }
  function load(cfg, from, designId) {
    S.cfg = FK.normalize(clone(cfg)); S.from = from || null; S.designId = designId || null; S.sel = -1; S.dirty = false;
    M.set(S.cfg); pushHist(); title(); renderPanel(true);
  }
  function title() {
    $('#ttl').textContent = S.cfg ? S.cfg.name : '頭像框工坊';
    var d = S.designId ? S.designs.filter(function (x) { return x.id === S.designId; })[0] : null, sub;
    if (S.dirty) sub = d ? '有還沒儲存的修改' : (S.from && S.from.lib ? '從素材庫改的，儲存後會變成你的作品' : '還沒儲存');
    else sub = d ? '已儲存 · ' + d.versions.length + ' 個版本' : (S.from && S.from.lib ? '素材庫 · ' + FK.rarity(S.cfg) : '新作品');
    $('#sub').textContent = sub + ' · ' + FK.rarity(S.cfg, !!S.designId && !(S.from && S.from.lib));
  }

  // ---------------------------------------------------------------- 預覽元件
  var M = null;
  function startMount() {
    M = FK.mount($('#mount'), S.cfg, { avatar: S.avSrc, interactive: true, maxPx: 900 });
    M.onFrame = overlay;
  }

  // 選取框（設計座標 -256~256）
  var ovl = $('#ovl'), NS = 'http://www.w3.org/2000/svg', selG = document.createElementNS(NS, 'g'), selR = document.createElementNS(NS, 'rect'), selH = document.createElementNS(NS, 'circle'), drawP = document.createElementNS(NS, 'path');
  selR.setAttribute('class', 'sel'); selH.setAttribute('class', 'hd'); selH.setAttribute('r', '13'); drawP.setAttribute('class', 'draw');
  selG.appendChild(selR); selG.appendChild(selH); ovl.appendChild(selG); ovl.appendChild(drawP);
  function overlay(t) {
    if (S.drawing) { selG.style.display = 'none'; return; }
    var P = M && M.P;
    if (S.sel < 0 || !P || !P.decos[S.sel] || P.decos.length !== S.cfg.decos.length) { selG.style.display = 'none'; return; }
    var b = FK.decoBox(P, S.sel, t); if (!b) { selG.style.display = 'none'; return; }
    var a = b.r * Math.PI / 180, cx = b.x + b.cx * Math.cos(a) - b.cy * Math.sin(a), cy = b.y + b.cx * Math.sin(a) + b.cy * Math.cos(a);
    selG.style.display = '';
    selR.setAttribute('x', (-b.w / 2).toFixed(1)); selR.setAttribute('y', (-b.h / 2).toFixed(1)); selR.setAttribute('width', b.w.toFixed(1)); selR.setAttribute('height', b.h.toFixed(1)); selR.setAttribute('rx', 10);
    selR.setAttribute('transform', 'translate(' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ') rotate(' + b.r.toFixed(1) + ')');
    var hx = cx + (b.w / 2) * Math.cos(a) - (-b.h / 2) * Math.sin(a), hy = cy + (b.w / 2) * Math.sin(a) + (-b.h / 2) * Math.cos(a);
    selH.setAttribute('cx', hx.toFixed(1)); selH.setAttribute('cy', hy.toFixed(1));
    selH.style.display = S.cfg.decos[S.sel] && S.cfg.decos[S.sel].lock ? 'none' : '';
    S._box = { cx: cx, cy: cy, hx: hx, hy: hy, ax: b.x, ay: b.y };
  }

  // ---------------------------------------------------------------- 展示盤上的手勢
  var tray = $('#tray'), drag = null;
  function dpt(e) { var r = tray.getBoundingClientRect(); return [((e.clientX - r.left) / r.width - 0.5) * 512, ((e.clientY - r.top) / r.height - 0.5) * 512]; }
  function keyAt(dc) { var u = M.seek != null ? (M.seek / S.cfg.anim.L) % 1 : null; if (u == null || !dc.kf.length) return null; for (var i = 0; i < dc.kf.length; i++) if (Math.abs(dc.kf[i].t - u) < 0.02) return dc.kf[i]; var k = { t: u, x: dc.x, y: dc.y, r: dc.r, s: dc.s, o: dc.op }; var m = FK.motionAt(dc, M.seek, S.cfg.anim.L); k.x = m.x; k.y = m.y; k.r = m.r; k.s = m.s; k.o = m.o; dc.kf.push(k); dc.kf.sort(function (a, b) { return a.t - b.t; }); return k; }
  tray.addEventListener('pointerdown', function (e) {
    if (!S.cfg) return;
    var p = dpt(e), R = S.cfg.shape.R;
    if (S.pick) { pickColor(e); return; }
    if (S.drawing) { S.drawing.pts = [p]; drawP.setAttribute('d', ''); tray.setPointerCapture(e.pointerId); return; }
    if (S.sel >= 0 && S._box && Math.hypot(p[0] - S._box.hx, p[1] - S._box.hy) < 26 && !S.cfg.decos[S.sel].lock) {
      var dc = S.cfg.decos[S.sel]; drag = { kind: 'hd', id: e.pointerId, a0: Math.atan2(p[1] - S._box.ay, p[0] - S._box.ax), d0: Math.hypot(p[0] - S._box.ax, p[1] - S._box.ay) || 1, r0: dc.r, s0: dc.s, moved: false };
      tray.setPointerCapture(e.pointerId); return;
    }
    var hit = M.P ? FK.hitDeco(M.P, p[0], p[1], M.time()) : -1;
    if (hit >= 0) {
      if (S.sel !== hit) { S.sel = hit; if (S.tab === 'deco' || S.tab === 'anim' || S.tab === 'layer') renderPanel(true); else hint('選了「' + decoName(S.cfg.decos[hit]) + '」：拖曳移動，拉右上角的把手縮放旋轉'); }
      var d2 = S.cfg.decos[hit];
      if (!d2.lock) { drag = { kind: 'mv', id: e.pointerId, p0: p, x0: d2.x, y0: d2.y, moved: false }; tray.setPointerCapture(e.pointerId); }
    } else if (S.sel >= 0) { S.sel = -1; hint(''); if (S.tab === 'deco') renderPanel(true); }
  });
  tray.addEventListener('pointermove', function (e) {
    if (S.drawing && S.drawing.pts) { var q = dpt(e), last = S.drawing.pts[S.drawing.pts.length - 1]; if (Math.hypot(q[0] - last[0], q[1] - last[1]) > 4) { S.drawing.pts.push(q); drawP.setAttribute('d', 'M' + S.drawing.pts.map(function (v) { return v[0].toFixed(1) + ' ' + v[1].toFixed(1); }).join('L')); } return; }
    if (!drag || e.pointerId !== drag.id) return;
    var p = dpt(e), dc = S.cfg.decos[S.sel], R = S.cfg.shape.R; if (!dc) return;
    var tgt = keyAt(dc) || dc;
    if (drag.kind === 'mv') { if (!drag.moved && Math.hypot(p[0] - drag.p0[0], p[1] - drag.p0[1]) < 3) return; drag.moved = true; var nx = drag.x0 + (p[0] - drag.p0[0]) / R, ny = drag.y0 + (p[1] - drag.p0[1]) / R; if (Math.abs(nx) < 0.03) nx = 0; tgt.x = nx; tgt.y = ny; }
    else { drag.moved = true; var a = Math.atan2(p[1] - S._box.ay, p[0] - S._box.ax), d = Math.hypot(p[0] - S._box.ax, p[1] - S._box.ay); var r = drag.r0 + (a - drag.a0) * 180 / Math.PI; if (Math.abs(((r % 90) + 90) % 90) < 3) r = Math.round(r / 90) * 90; tgt.r = Math.round(r); tgt.s = Math.max(0.15, Math.min(6, drag.s0 * d / drag.d0)); if (tgt !== dc && tgt.o == null) tgt.o = dc.op; }
    live();
  });
  function endDrag(e) {
    if (S.drawing && S.drawing.pts) { finishDraw(); return; }
    if (!drag || (e && e.pointerId !== drag.id)) return;
    var moved = drag.moved; drag = null;
    if (moved) { apply(); if (S.tab === 'deco' || S.tab === 'anim') renderPanel(true); }
  }
  tray.addEventListener('pointerup', endDrag); tray.addEventListener('pointercancel', endDrag);
  function finishDraw() {
    var pts = S.drawing.pts || []; S.drawing = null; drawP.setAttribute('d', ''); tray.style.cursor = '';
    if (pts.length < 12) { toast('畫得太短了，再畫一圈'); hint(''); return; }
    var R = S.cfg.shape.R, flat = []; pts.forEach(function (p) { flat.push(+(p[0] / R).toFixed(3), +(p[1] / R).toFixed(3)); });
    S.cfg.shape.id = 'draw'; S.cfg.shape.pts = flat; apply({ panel: true }); hint(''); toast('手繪輪廓套用了');
  }
  function pickColor(e) {
    var c = M.canvas, r = c.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * c.width), y = Math.floor((e.clientY - r.top) / r.height * c.height), d;
    try { d = c.getContext('2d').getImageData(x, y, 1, 1).data; } catch (er) { toast('這張頭像的顏色讀不到'); return; }
    if (d[3] < 10) { toast('這裡是透明的，點有顏色的地方'); return; }
    S.cfg.pal[S.role] = FK.color.rgbHex(d[0], d[1], d[2]); S.pick = false; $('[data-act=pick]').setAttribute('aria-pressed', 'false');
    apply(); toast(ROLE_N[S.role] + '換成 ' + S.cfg.pal[S.role]); S.tab = 'color'; renderTabs(); renderPanel();
  }

  // ---------------------------------------------------------------- 元件
  function pctOf(v, mn, mx) { return Math.round((v - mn) / (mx - mn) * 100); }
  function rng(label, key, mn, mx, st, fmt) {
    var v = Number(get(S.cfg, key)); fmt = fmt || function (n) { return Math.round(n * 100) + '%'; };
    return '<label class="rng"><span>' + esc(label) + '</span><input type="range" data-k="' + key + '" min="' + mn + '" max="' + mx + '" step="' + st + '" value="' + v + '" style="--p:' + pctOf(v, mn, mx) + '%" aria-label="' + esc(label) + '"><output>' + esc(fmt(v)) + '</output></label>';
  }
  function sw(label, key, small) { return '<label class="lbl"><span>' + esc(label) + (small ? '<small>' + esc(small) + '</small>' : '') + '</span><input class="sw" type="checkbox" role="switch" data-k="' + key + '"' + (get(S.cfg, key) ? ' checked' : '') + '></label>'; }
  function seg(key, opts) { var v = get(S.cfg, key); return '<div class="seg" role="group" data-wk-capsule="fr-seg-' + key + '">' + opts.map(function (o) { return '<button type="button" data-act="set" data-k="' + key + '" data-v="' + esc(JSON.stringify(o[0])) + '" aria-pressed="' + (v === o[0]) + '">' + esc(o[1]) + '</button>'; }).join('') + '</div>'; }
  function roleChips(key) { var v = get(S.cfg, key); return '<div class="chips" data-wk-capsule="fr-role-' + key + '">' + ROLES.map(function (r) { var c = FK.roleColor(r[0], S.cfg.pal); return '<button type="button" class="chip" data-act="set" data-k="' + key + '" data-v="' + esc(JSON.stringify(r[0])) + '" aria-pressed="' + (v === r[0]) + '"><span style="width:14px;height:14px;border-radius:50%;background:' + c + ';box-shadow:inset 0 0 0 1px rgba(255,255,255,.3)"></span>' + r[1] + '</button>'; }).join('') + '</div>'; }
  function th(kind, key, cls) { return '<img class="th ph' + (cls ? ' ' + cls : '') + '" alt="" data-th="' + kind + ':' + esc(key) + '">'; }
  var FMT = { px: function (n) { return Math.round(n) + ' px'; }, x: function (n) { return n.toFixed(2); }, deg: function (n) { return Math.round(n) + '°'; }, s: function (n) { return n.toFixed(1) + ' 秒'; }, n1: function (n) { return n.toFixed(1); } };

  // ---------------------------------------------------------------- 分類
  function renderTabs() { $('#tabs').innerHTML = TABS.map(function (t) { return '<button type="button" class="tab" role="tab" data-act="tab" data-t="' + t[0] + '" aria-selected="' + (S.tab === t[0]) + '">' + t[1] + '</button>'; }).join(''); }
  function renderPanel(keepScroll) {
    var top = panel.scrollTop, f = PANELS[S.tab];
    panel.innerHTML = f ? f() : '';
    if (keepScroll) panel.scrollTop = top; else panel.scrollTop = 0;
    hydrate();
  }
  var PANELS = {};

  // ===== 素材庫
  PANELS.lib = function () {
    var L = FK.library(), st = S.lib, h = '<div class="seg" role="group" data-wk-capsule="fr-lib">' + [['all', '全部 ' + L.length], ['fav', '收藏'], ['recent', '最近用過'], ['mine', '我的作品']].map(function (o) { return '<button type="button" data-act="lib" data-f="seg" data-v="' + o[0] + '" aria-pressed="' + (st.seg === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>';
    if (st.seg === 'mine') return h + mineList();
    if (st.seg === 'all') {
      h += '<input class="inp" style="margin-top:10px" type="search" data-lib="q" value="' + esc(st.q) + '" placeholder="搜尋：蝴蝶結、星空、像素…" aria-label="搜尋頭像框">';
      h += '<div class="chips scroll" data-wk-capsule="fr-series" style="margin-top:8px">' + [['all', '全部系列']].concat(FK.SERIES.map(function (s) { return [s.id, s.n]; })).map(function (o) { return '<button type="button" class="chip" data-act="lib" data-f="series" data-v="' + o[0] + '" aria-pressed="' + (st.series === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>';
      h += '<div class="chips scroll" data-wk-capsule="fr-rar" style="margin-top:6px">' + [['all', '全部稀有度']].concat(FK.RARITY.slice(0, 6).map(function (r) { return [r[0], r[0] + ' ' + r[1]]; })).map(function (o) { return '<button type="button" class="chip" data-act="lib" data-f="rar" data-v="' + o[0] + '" aria-pressed="' + (st.rar === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>';
    }
    var list = L.map(function (c, i) { return { c: c, i: i }; });
    if (st.seg === 'fav') list = list.filter(function (x) { return S.favs.indexOf(x.c.src) >= 0; });
    if (st.seg === 'recent') list = S.recent.map(function (src) { for (var i = 0; i < L.length; i++) if (L[i].src === src) return { c: L[i], i: i }; return null; }).filter(Boolean);
    if (st.seg === 'all') {
      if (st.series !== 'all') list = list.filter(function (x) { return x.c.series === st.series; });
      if (st.rar !== 'all') list = list.filter(function (x) { return x.c.rarity === st.rar; });
      var q = st.q.trim(); if (q) list = list.filter(function (x) { return (x.c.name + ' ' + (x.c.kw || '') + ' ' + seriesName(x.c.series) + ' ' + x.c.decos.map(function (d) { return FK.MOT[d.m] ? FK.MOT[d.m].n : ''; }).join(' ')).indexOf(q) >= 0; });
    }
    h += '<p class="note" style="margin:10px 4px 8px">' + (st.seg === 'all' ? '共 ' + list.length + ' 款。每款由形狀、材質、配色、裝飾、框飾與特效組合而成，點一下就能拆開修改。' : st.seg === 'fav' ? '點縮圖右上角的星星收藏。' : '最近套用過的頭像框。') + '</p>';
    if (!list.length) return h + '<div class="empty">' + (st.seg === 'fav' ? '還沒有收藏' : st.seg === 'recent' ? '還沒有用過' : '找不到符合的頭像框') + '</div>';
    h += '<div class="grid">' + list.slice(0, st.limit).map(function (x) {
      var on = S.from && S.from.lib === x.c.src;
      return '<div class="it" aria-pressed="' + !!on + '"><button type="button" data-act="use" data-i="' + x.i + '" aria-label="套用 ' + esc(x.c.name) + '" style="display:block;width:100%">' + th('lib', x.i) + '<b>' + esc(x.c.name) + '</b></button><span class="rar ' + x.c.rarity + '">' + x.c.rarity + '</span>' +
        '<button type="button" class="fav" data-act="fav" data-src="' + esc(x.c.src) + '" aria-pressed="' + (S.favs.indexOf(x.c.src) >= 0) + '" aria-label="收藏"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg></button></div>';
    }).join('') + '</div>';
    if (list.length > st.limit) h += '<button type="button" class="btn block more" data-act="lib" data-f="more">再顯示 ' + Math.min(60, list.length - st.limit) + ' 款</button>';
    return h;
  };
  function seriesName(id) { for (var i = 0; i < FK.SERIES.length; i++) if (FK.SERIES[i].id === id) return FK.SERIES[i].n; return id === 'diy' ? '自訂' : ''; }
  function mineList() {
    var h = '<div class="row2" style="margin-top:10px"><button type="button" class="btn" data-act="new">' + '新作品（空白）</button><button type="button" class="btn" data-act="import">匯入 PNG／JSON</button></div>';
    if (!S.designs.length) return h + '<div class="empty">還沒有作品。改好之後按右上角的儲存，就會出現在這裡。</div>';
    h += '<div class="card" style="margin-top:10px;padding:4px 12px">' + S.designs.map(function (d) {
      var t = new Date(d.updated);
      return '<div class="ver">' + '<button type="button" data-act="open" data-id="' + esc(d.id) + '" style="display:flex;align-items:center;gap:10px;flex:1;min-width:0;text-align:left">' + th('cfgd', d.id) + '<span><b>' + esc(d.name) + '</b><small>' + (t.getMonth() + 1) + '/' + t.getDate() + ' ' + String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0') + ' · ' + d.versions.length + ' 個版本</small></span></button>' +
        '<button type="button" class="btn" data-act="vers" data-id="' + esc(d.id) + '">版本</button><button type="button" class="btn bad" data-act="del" data-id="' + esc(d.id) + '">刪除</button></div>';
    }).join('') + '</div>';
    return h;
  }

  // ===== 形狀
  PANELS.shape = function () {
    var sh = S.cfg.shape, h = '<div class="grid g4">' + Object.keys(FK.SHAPES).map(function (id) {
      var ic = id === 'custom' ? '<svg viewBox="0 0 24 24" style="stroke-width:1.8"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14"/></svg>' : id === 'draw' ? '<svg viewBox="0 0 24 24" style="stroke-width:1.8"><path d="M4 20c4-1 4-6 8-7s7 3 8-3M15 4l5 5"/></svg>' : '<svg viewBox="-230 -230 460 460"><path d="' + FK.outline({ id: id, R: 190, w: 20, round: sh.round, seed: sh.seed }).d + '"/></svg>';
      return '<button type="button" class="it" data-act="shape" data-v="' + id + '" aria-pressed="' + (sh.id === id) + '"><span class="ico">' + ic + '</span><b>' + FK.SHAPES[id].n + '</b></button>';
    }).join('') + '</div>';
    h += '<div class="card" style="margin-top:12px">' + rng('邊框厚度', 'shape.w', 4, 64, 1, FMT.px) + rng('圓角', 'shape.round', 0, 1, 0.01) + rng('大小', 'shape.R', 120, 200, 1, FMT.px) + rng('立體深度', 'mat.thick', 0, 1, 0.01) + '</div>';
    if (sh.id === 'blob') h += '<button type="button" class="btn block" style="margin-top:10px" data-act="reseed">換一個不規則輪廓</button>';
    if (sh.id === 'custom') h += '<div class="sec">自訂 SVG 路徑<small>只要 path 的 d，會自動縮放到框的大小</small></div><textarea class="inp" id="cpath" placeholder="M0 -100 L87 50 L-87 50 Z">' + esc(sh.path) + '</textarea><button type="button" class="btn p block" style="margin-top:8px" data-act="cpath">套用路徑</button>';
    if (sh.id === 'draw' || sh.id === 'custom') h += '<p class="note">頭像會被裁在輪廓裡，框體會沿著輪廓走。</p>';
    h += '<button type="button" class="btn block" style="margin-top:10px" data-act="draw">' + (sh.id === 'draw' ? '重新手繪輪廓' : '在預覽上手繪輪廓（遮罩）') + '</button>';
    return h;
  };
  // ===== 材質
  PANELS.mat = function () {
    var m = S.cfg.mat, h = '<div class="grid g4">' + Object.keys(FK.MATS).filter(function (id) { return id !== 'flat'; }).map(function (id) { return '<button type="button" class="it" data-act="mat" data-v="' + id + '" aria-pressed="' + (m.id === id) + '">' + th('mat', id) + '<b>' + FK.MATS[id].n + '</b></button>'; }).join('') + '</div>';
    h += '<p class="note">' + esc(FK.MATS[m.id].n + '：' + FK.MATS[m.id].d) + '</p>';
    h += '<div class="card" style="margin-top:10px">' + rng('粗糙度', 'mat.rough', 0, 1, 0.01) + rng('透明度', 'mat.op', 0.1, 1, 0.01) + rng('反射強度', 'mat.refl', 0, 1, 0.01) + rng('折射', 'mat.refr', 0, 1, 0.01) + rng('發光', 'mat.glow', 0, 1, 0.01) + rng('表面紋理', 'mat.tex', 0, 1, 0.01) + rng('立體厚度', 'mat.thick', 0, 1, 0.01) + '</div>';
    h += '<button type="button" class="btn block" style="margin-top:10px" data-act="matreset">還原這個材質的建議值</button>';
    return h;
  };
  // ===== 配色
  PANELS.color = function () {
    var p = S.cfg.pal, cur = p[S.role], hsl = FK.color.rgbHsl.apply(null, FK.color.hexRGB(cur)), rgb = FK.color.hexRGB(cur);
    var h = '<div class="sws">' + ['a', 'b', 'c'].map(function (r) { return '<button type="button" class="swc" data-act="role" data-v="' + r + '" aria-pressed="' + (S.role === r) + '" style="background:' + p[r] + '"><span>' + ROLE_N[r] + '</span></button>'; }).join('') + '</div>';
    h += '<div class="card" style="margin-top:10px">' +
      '<label class="rng"><span>色相</span><input type="range" data-col="h" min="0" max="360" step="1" value="' + Math.round(hsl[0]) + '" style="--p:' + Math.round(hsl[0] / 3.6) + '%;" aria-label="色相"><output>' + Math.round(hsl[0]) + '°</output></label>' +
      '<label class="rng"><span>飽和度</span><input type="range" data-col="s" min="0" max="100" step="1" value="' + Math.round(hsl[1] * 100) + '" style="--p:' + Math.round(hsl[1] * 100) + '%" aria-label="飽和度"><output>' + Math.round(hsl[1] * 100) + '%</output></label>' +
      '<label class="rng"><span>亮度</span><input type="range" data-col="l" min="0" max="100" step="1" value="' + Math.round(hsl[2] * 100) + '" style="--p:' + Math.round(hsl[2] * 100) + '%" aria-label="亮度"><output>' + Math.round(hsl[2] * 100) + '%</output></label>' +
      '<div class="hexrow"><label>HEX<input class="inp" data-hex="hex" value="' + cur + '" maxlength="7" spellcheck="false"></label><label>R<input class="inp" data-hex="r" inputmode="numeric" value="' + rgb[0] + '"></label><label>G<input class="inp" data-hex="g" inputmode="numeric" value="' + rgb[1] + '"></label><label>B<input class="inp" data-hex="b" inputmode="numeric" value="' + rgb[2] + '"></label></div>' +
      '<p class="note" style="margin-top:8px">吸管：按預覽下方的吸管，再點預覽裡的任何顏色（包含頭像）。</p></div>';
    h += '<div class="sec">漸層</div>' + seg('pal.grad', [['solid', '單色'], ['linear', '線性'], ['radial', '放射'], ['conic', '環形'], ['irid', '虹彩']]);
    if (p.grad !== 'solid' && p.grad !== 'radial') h += '<div class="card" style="margin-top:8px">' + rng('角度', 'pal.ang', -180, 180, 1, FMT.deg) + '</div>';
    h += '<div class="sec">系列配色<small>點一下換整組</small></div>';
    var sd = FK.seriesData ? FK.seriesData(S.cfg.series) || FK.seriesData('sweet') : null;
    if (sd) h += '<div class="chips">' + sd.pals.map(function (q, i) { return '<button type="button" class="pal" data-act="pal" data-v="' + esc(JSON.stringify(q)) + '" aria-label="配色 ' + (i + 1) + '"><i style="background:' + q[0] + '"></i><i style="background:' + q[1] + '"></i><i style="background:' + q[2] + '"></i></button>'; }).join('') + '</div>';
    h += '<div class="sec">配色變體<small>從目前的顏色變化出 6 組</small></div><div class="grid">' + variants().map(function (v, i) { return '<button type="button" class="it" data-act="var" data-i="' + i + '">' + th('tmp', 'var' + i) + '<b>' + v.n + '</b></button>'; }).join('') + '</div>';
    return h;
  };
  function variants() {
    var p = S.cfg.pal, sh = FK.color.shift, out = [['色相 +40°', [sh(p.a, 0, 0, 40), sh(p.b, 0, 0, 40), sh(p.c, 0, 0, 40)]], ['互補', [sh(p.a, 0, 0, 180), sh(p.b, 0, 0, 180), sh(p.c, 0, 0, 180)]], ['粉彩', [sh(p.a, 0.14, -0.18), sh(p.b, 0.1, -0.2), sh(p.c, 0.12, -0.15)]], ['深色', [sh(p.a, -0.22, 0.05), sh(p.b, -0.3, 0), sh(p.c, -0.18, 0.08)]], ['單色', [p.a, sh(p.a, 0.3), sh(p.a, -0.25)]], ['色相 -40°', [sh(p.a, 0, 0, -40), sh(p.b, 0, 0, -40), sh(p.c, 0, 0, -40)]]];
    return out.map(function (o, i) { var c = clone(S.cfg); c.pal.a = o[1][0]; c.pal.b = o[1][1]; c.pal.c = o[1][2]; c.fx = []; S.tmp['var' + i] = c; return { n: o[0], c: c }; });
  }
  // ===== 裝飾、框飾、花紋
  function decoName(d) { return d.asset ? ((FK.packName && FK.packName(d.asset)) || d.name || '匯入的圖片') : (FK.MOT[d.m] ? FK.MOT[d.m].n : d.m); }
  // 素材包的圖片框（頭像對齊圖中間的洞）：不能換配色、材質、形狀
  function isPackFrame(c) { return (c || S.cfg).decos.some(function (d) { return d.asset && /^pk:f/.test(d.asset); }); }
  PANELS.deco = function () {
    var h = '', dc = S.cfg.decos[S.sel];
    if (dc) {
      var k = 'decos.' + S.sel + '.';
      h += '<div class="sec">' + esc(decoName(dc)) + '<small>' + (dc.layer === 'back' ? '後景' : '前景') + (dc.lock ? ' · 已鎖定' : '') + '</small><span class="sp"></span><button type="button" class="chip" data-act="desel">完成</button></div>';
      h += '<div class="card">' + seg(k + 'layer', [['front', '前景（框前面）'], ['back', '後景（頭像後面）']]) + '<div style="height:6px"></div>' + rng('左右', k + 'x', -2, 2, 0.01, FMT.x) + rng('上下', k + 'y', -2, 2, 0.01, FMT.x) + rng('大小', k + 's', 0.15, 6, 0.01, FMT.x) + rng('旋轉', k + 'r', -180, 180, 1, FMT.deg) + rng('透明度', k + 'op', 0.05, 1, 0.01) + sw('左右鏡像', k + 'flip') + sw('鎖定', k + 'lock', '鎖定後在預覽上不會被拖動') + '</div>';
      h += '<div class="sec">遮罩</div>' + seg(k + 'mask', [['none', '不裁切'], ['inside', '只在框內'], ['avatar', '不蓋到頭像']]);
      if (!dc.asset) {
        h += '<div class="sec">材質</div><div class="chips scroll" data-wk-capsule="fr-mat">' + [['inherit', '跟框一樣'], ['flat', '平面']].concat(Object.keys(FK.MATS).filter(function (m) { return m !== 'flat'; }).map(function (m) { return [m, FK.MATS[m].n]; })).map(function (o) { return '<button type="button" class="chip" data-act="set" data-k="' + k + 'mat" data-v="' + esc(JSON.stringify(o[0])) + '" aria-pressed="' + (dc.mat === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>';
        h += '<div class="sec">顏色<span class="sp"></span><button type="button" class="chip" data-act="decocol" aria-pressed="' + !!dc.col + '">' + (dc.col ? '自訂中（點一下跟框一樣）' : '跟框一樣（點一下自訂）') + '</button></div>';
        if (dc.col) h += '<div class="hexrow" style="grid-template-columns:1fr 1fr 1fr">' + ['a', 'b', 'c'].map(function (r) { return '<label>' + ROLE_N[r] + '<input class="inp" type="color" data-k="' + k + 'col.' + r + '" value="' + dc.col[r] + '" style="padding:2px;height:38px"></label>'; }).join('') + '</div>';
      }
      h += '<div class="sec">動作<small>時間點在「動畫」分頁調</small></div><div class="chips scroll" data-wk-capsule="fr-mo">' + Object.keys(FK.MOTION).map(function (m) { return '<button type="button" class="chip" data-act="set" data-k="' + k + 'mo.id" data-v="' + esc(JSON.stringify(m)) + '" aria-pressed="' + (dc.mo.id === m) + '">' + FK.MOTION[m].n + '</button>'; }).join('') + '</div>';
      if (dc.mo.id !== 'none') h += '<div class="card" style="margin-top:8px">' + rng('幅度', k + 'mo.amp', 0, 1, 0.01) + rng('速度', k + 'mo.spd', 0.25, 4, 0.05, FMT.n1) + '</div>';
      h += '<div class="row2" style="margin-top:12px"><button type="button" class="btn" data-act="dup">複製</button><button type="button" class="btn" data-act="mirror">鏡像複製</button><button type="button" class="btn" data-act="order" data-v="-1">往下一層</button><button type="button" class="btn" data-act="order" data-v="1">往上一層</button></div>';
      h += '<button type="button" class="btn bad block" style="margin-top:8px" data-act="rmdeco">刪除這個裝飾</button>';
      return h;
    }
    h += '<div class="sec">加裝飾<small>點一下加到框上，接著可以拖曳</small></div><div class="chips scroll" data-wk-capsule="fr-motcat">' + MOTCATS.map(function (c) { return '<button type="button" class="chip" data-act="motcat" data-v="' + c[0] + '" aria-pressed="' + (S.motCat === c[0]) + '">' + c[1] + '</button>'; }).join('') + '</div>';
    if (S.motCat === 'pk') h += '<div class="grid g4" style="margin-top:8px">' + (FK.PACK ? FK.PACK.stickers : []).map(function (x) { return '<button type="button" class="it" data-act="addsticker" data-v="' + x.id + '"><img class="th stk" alt="" loading="lazy" src="' + esc(FK.packUrl(x.id)) + '"><b>' + esc(x.n) + '</b></button>'; }).join('') + '</div><p class="note">對話泡泡貼紙，會加在頭像右上角，可以拖到別的位置。</p>';
    else h += '<div class="grid g4" style="margin-top:8px">' + Object.keys(FK.MOT).filter(function (id) { return FK.MOT[id].cat === S.motCat; }).map(function (id) { return '<button type="button" class="it" data-act="adddeco" data-v="' + id + '">' + th('mot', id) + '<b>' + FK.MOT[id].n + '</b></button>'; }).join('') + '</div>';
    h += '<button type="button" class="btn block" style="margin-top:10px" data-act="upload">匯入自己的素材（PNG、WebP、SVG）</button>';
    if (S.cfg.decos.length) h += '<div class="sec">框上的裝飾<small>點一下選取</small></div><div class="chips">' + S.cfg.decos.map(function (d, i) { return '<button type="button" class="chip" data-act="seldeco" data-i="' + i + '">' + esc(decoName(d)) + '<i>' + (d.layer === 'back' ? '後' : '前') + '</i></button>'; }).join('') + '</div>';
    // 框飾
    h += '<div class="sec">框飾<small>沿著框排列，最多 4 種</small></div>';
    S.cfg.orn.forEach(function (o, i) {
      var k2 = 'orn.' + i + '.';
      h += '<div class="card"><div style="display:flex;align-items:center;gap:8px;margin-bottom:4px"><b style="flex:1;font-size:13px">' + esc(FK.ORN[o.id].n) + '</b><button type="button" class="chip" data-act="rmorn" data-i="' + i + '">移除</button></div>' +
        seg(k2 + 'side', [['out', '框外'], ['on', '框上'], ['in', '框內']]) + '<div style="height:6px"></div>' + seg(k2 + 'arc', [['full', '整圈'], ['top', '上半'], ['bottom', '下半'], ['sides', '左右']]) +
        rng('密度', k2 + 'n', 0.3, 3, 0.05, FMT.n1) + rng('大小', k2 + 'size', 0.4, 4, 0.05, FMT.n1) + '<div class="sec" style="margin:8px 0 6px">顏色</div>' + roleChips(k2 + 'col') + '</div>';
    });
    if (S.cfg.orn.length < 4) h += '<div class="chips scroll" style="margin-top:8px">' + Object.keys(FK.ORN).map(function (id) { return '<button type="button" class="chip" data-act="addorn" data-v="' + id + '">＋ ' + FK.ORN[id].n + '</button>'; }).join('') + '</div>';
    // 花紋
    h += '<div class="sec">框體花紋</div><div class="chips scroll" data-wk-capsule="fr-pat">' + [['none', '無']].concat(Object.keys(FK.PAT).map(function (id) { return [id, FK.PAT[id].n]; })).map(function (o) { return '<button type="button" class="chip" data-act="set" data-k="pat.id" data-v="' + esc(JSON.stringify(o[0])) + '" aria-pressed="' + (S.cfg.pat.id === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>';
    if (S.cfg.pat.id !== 'none') h += '<div class="card" style="margin-top:8px">' + rng('紋樣大小', 'pat.scale', 0.4, 2.5, 0.05, FMT.n1) + rng('明顯程度', 'pat.op', 0, 1, 0.01) + '<div class="sec" style="margin:8px 0 6px">顏色</div>' + roleChips('pat.col') + '</div>';
    return h;
  };
  // ===== 特效
  PANELS.fx = function () {
    var h = '';
    S.cfg.fx.forEach(function (f, i) {
      var E = FK.EFX[f.id], k = 'fx.' + i + '.';
      h += '<div class="card"><div style="display:flex;align-items:center;gap:8px"><b style="flex:1;font-size:13.5px">' + esc(E.n) + '<small style="display:block;font-size:11.5px;color:var(--dim);font-weight:500">' + esc(E.d) + '</small></b><button type="button" class="chip" data-act="rmfx" data-i="' + i + '">移除</button></div>' +
        rng('速度', k + 'spd', 0.25, 4, 0.05, FMT.n1) + rng('數量', k + 'n', 0.05, 1, 0.01) + rng('振幅', k + 'amp', 0, 1, 0.01) +
        '<div style="height:6px"></div>' + seg(k + 'dir', [[1, '順向'], [-1, '反向']]) + '<div style="height:6px"></div>' + seg(k + 'loop', [['loop', '循環'], ['pingpong', '來回'], ['once', '只播一次']]) + '<div style="height:6px"></div>' + seg(k + 'when', [['always', '一直播'], ['tap', '點一下才播'], ['view', '出現時播一次']]) +
        '<div class="sec" style="margin:10px 0 6px">顏色</div>' + roleChips(k + 'col') + '</div>';
    });
    if (S.cfg.fx.length < 3) {
      h += '<div class="sec">加特效<small>最多 3 個，' + FK.FXCATS.length + ' 類 ' + Object.keys(FK.EFX).length + ' 種</small></div><div class="chips scroll" data-wk-capsule="fr-fxcat">' + FK.FXCATS.map(function (c) { return '<button type="button" class="chip" data-act="fxcat" data-v="' + c[0] + '" aria-pressed="' + (S.fxCat === c[0]) + '">' + c[1] + '</button>'; }).join('') + '</div>';
      h += '<div class="chips" style="margin-top:8px">' + Object.keys(FK.EFX).filter(function (id) { return FK.EFX[id].cat === S.fxCat; }).map(function (id) { return '<button type="button" class="chip" data-act="addfx" data-v="' + id + '">＋ ' + FK.EFX[id].n + '</button>'; }).join('') + '</div>';
      var c0 = FK.EFX[Object.keys(FK.EFX).filter(function (id) { return FK.EFX[id].cat === S.fxCat; })[0]];
      if (c0) h += '<p class="note">' + Object.keys(FK.EFX).filter(function (id) { return FK.EFX[id].cat === S.fxCat; }).map(function (id) { return FK.EFX[id].n + '：' + FK.EFX[id].d; }).join('；') + '</p>';
    }
    h += '<div class="sec">整體</div><div class="card">' + rng('循環長度', 'anim.L', 1, 10, 0.5, FMT.s) + sw('靜態模式', 'anim.still', '只顯示靜態畫面，不播動畫') + '</div><p class="note">手機開了「減少動態」或省電模式時，頭像框會自動停在靜態畫面。互動特效在匯出的動圖裡會改成自動播放。</p>';
    return h;
  };
  // ===== 文字
  PANELS.text = function () {
    var t = S.cfg.text, h = '<div class="card">' + sw('顯示文字', 'text.on') + '<input class="inp" data-k="text.v" value="' + esc(t.v) + '" maxlength="40" placeholder="名字、暱稱、一句話（任何語言）" aria-label="文字內容" style="margin-top:6px"></div>';
    h += '<div class="sec">位置</div>' + seg('text.pos', [['top', '上方弧形'], ['bottom', '下方弧形'], ['ribbon', '緞帶']]);
    h += '<div class="sec">字型</div><div class="chips" data-wk-capsule="fr-font">' + Object.keys(FK.FONTS).map(function (f) { return '<button type="button" class="chip" data-act="set" data-k="text.font" data-v="' + esc(JSON.stringify(f)) + '" aria-pressed="' + (t.font === f) + '" style="font-family:' + esc(FK.FONTS[f].f) + '">' + FK.FONTS[f].n + '</button>'; }).join('') + '</div>';
    h += '<div class="card" style="margin-top:10px">' + rng('字級', 'text.size', 0.1, 1, 0.01) + rng('字距', 'text.sp', 0, 0.6, 0.01) + '</div><div class="sec">顏色</div>' + roleChips('text.col');
    return h;
  };
  // ===== 圖層
  PANELS.layer = function () {
    var c = S.cfg, L = c.layers, rows = [];
    function row(n, key, extra) { rows.push('<div class="frow"><span style="flex:1;min-width:0"><b>' + esc(n) + '</b>' + (extra ? '<small>' + esc(extra) + '</small>' : '') + '</span><input class="sw" type="checkbox" role="switch" aria-label="顯示' + esc(n) + '" data-k="' + key + '"' + (get(c, key) ? ' checked' : '') + '></div>'); }
    function drow(d, i) { rows.push('<div class="frow"><button type="button" data-act="seldeco" data-i="' + i + '" style="flex:1;min-width:0;text-align:left"><b>' + esc(decoName(d)) + '</b><small>' + (d.layer === 'back' ? '後景裝飾' : '前景裝飾') + (d.lock ? ' · 鎖定' : '') + (d.mo.id !== 'none' ? ' · ' + FK.MOTION[d.mo.id].n : '') + '</small></button><input class="sw" type="checkbox" role="switch" aria-label="顯示' + esc(decoName(d)) + '" data-k="decos.' + i + '.hide" data-inv="1"' + (!d.hide ? ' checked' : '') + '></div>'); }
    row('動態特效', 'layers.fx', c.fx.length ? c.fx.map(function (f) { return FK.EFX[f.id].n; }).join('、') : '沒有');
    row('文字', 'layers.text', c.text.on ? c.text.v : '沒有');
    c.decos.forEach(function (d, i) { if (d.layer === 'front') drow(d, i); });
    row('高光', 'layers.hl'); row('框飾', 'layers.orn', c.orn.map(function (o) { return FK.ORN[o.id].n; }).join('、') || '沒有'); row('框體', 'layers.frame', FK.MATS[c.mat.id].n + ' · ' + FK.SHAPES[c.shape.id].n);
    row('頭像', 'layers.avatar', '只在預覽與匯出時出現');
    c.decos.forEach(function (d, i) { if (d.layer === 'back') drow(d, i); });
    row('光暈', 'layers.glow');
    var h = '<p class="note" style="margin-top:0">由上到下就是畫面的前後順序。</p><div class="card" style="padding:2px 12px">' + rows.join('') + '</div>';
    h += '<div class="sec">光暈</div><div class="card">' + rng('強度', 'glow.str', 0, 1, 0.01) + rng('範圍', 'glow.size', 0, 1, 0.01) + '<div class="sec" style="margin:8px 0 6px">顏色</div>' + roleChips('glow.col') + '</div>';
    h += '<div class="sec">高光</div><div class="card">' + rng('強度', 'hl.str', 0, 1, 0.01) + rng('位置', 'hl.ang', -180, 180, 1, FMT.deg) + '</div>';
    h += '<div class="sec">頭像位置<small>只影響預覽與「連頭像一起匯出」</small></div><div class="card">' + rng('縮放', 'av.z', 0.6, 3, 0.01, FMT.x) + rng('左右', 'av.x', -1, 1, 0.01, FMT.x) + rng('上下', 'av.y', -1, 1, 0.01, FMT.x) + '</div>';
    return h;
  };
  // ===== 動畫（時間軸）
  PANELS.anim = function () {
    var c = S.cfg, L = c.anim.L, t = M && M.seek != null ? M.seek : 0, rows = [];
    c.decos.forEach(function (d, i) {
      if (d.mo.id === 'none' && !d.kf.length && i !== S.sel) return;
      var a = d.mo.delay % L, w = d.mo.dur == null ? L : Math.min(L, d.mo.dur);
      rows.push('<div class="tlr"' + (i === S.sel ? ' aria-current="true"' : '') + '><button type="button" data-act="seldeco" data-i="' + i + '">' + esc(decoName(d)) + '</button><div class="trk" data-trk="d' + i + '">' + (d.mo.id !== 'none' ? '<span class="bar0" data-bar="decos.' + i + '.mo" style="left:' + (a / L * 100) + '%;width:' + (w / L * 100) + '%"><span class="rz"></span></span>' : '') + d.kf.map(function (k, j) { return '<span class="kf" style="left:' + (k.t * 100) + '%" title="關鍵幀 ' + (k.t * L).toFixed(1) + ' 秒"></span>'; }).join('') + '<span class="ph0" style="left:' + (t / L * 100) + '%"></span></div></div>');
    });
    c.fx.forEach(function (f, i) { var a = f.delay % L, w = f.dur == null ? L : Math.min(L, f.dur); rows.push('<div class="tlr"><button type="button" data-act="tab" data-t="fx">' + esc(FK.EFX[f.id].n) + '</button><div class="trk"><span class="bar0" data-bar="fx.' + i + '" style="left:' + (a / L * 100) + '%;width:' + (w / L * 100) + '%"><span class="rz"></span></span><span class="ph0" style="left:' + (t / L * 100) + '%"></span></div></div>'); });
    var h = '<div class="card">' + rng('循環長度', 'anim.L', 1, 10, 0.5, FMT.s) + '<label class="rng"><span>播放頭</span><input type="range" data-seek="1" min="0" max="' + L + '" step="0.05" value="' + t + '" style="--p:' + (t / L * 100) + '%" aria-label="播放頭"><output>' + (M && M.seek != null ? t.toFixed(2) + ' 秒' : '播放中') + '</output></label></div>';
    h += '<div class="sec">圖層時序<small>拖色條改開始時間，拉右端改長度</small></div>';
    h += rows.length ? '<div class="tl">' + rows.join('') + '</div>' : '<div class="empty">還沒有會動的東西。到「裝飾」給裝飾一個動作，或到「特效」加特效。</div>';
    var d = c.decos[S.sel];
    if (d) {
      h += '<div class="sec">「' + esc(decoName(d)) + '」的關鍵幀<small>' + d.kf.length + ' 個</small></div><div class="row2"><button type="button" class="btn p" data-act="addkf">在 ' + t.toFixed(2) + ' 秒加關鍵幀</button>' + (d.kf.length ? '<button type="button" class="btn" data-act="delkf">刪掉這個時間的關鍵幀</button><button type="button" class="btn bad" data-act="clrkf">清除全部</button>' : '') + '</div>';
      h += '<p class="note">拖動播放頭停在某個時間，再到預覽上移動、縮放、旋轉這個裝飾，就會記在那個時間的關鍵幀上；播放時會在關鍵幀之間平滑移動。</p>';
    } else h += '<p class="note">在預覽上點一個裝飾，就能幫它加關鍵幀。</p>';
    h += '<button type="button" class="btn block" style="margin-top:8px" data-act="playnow">回到播放</button>';
    return h;
  };
  // ===== 生成
  PANELS.gen = function () {
    var h = '<div class="sec">用文字描述<small>需要已設定的 AI</small></div><div class="card"><textarea class="inp" id="aiq" placeholder="例如：粉紫色的夢幻雲朵框，上面有兔耳和星星，會飄雪" style="font-family:inherit;font-size:14px">' + esc(S.aiq || '') + '</textarea><button type="button" class="btn p block" style="margin-top:8px" data-act="ai">' + (S.busy ? '生成中…' : '生成頭像框') + '</button><p class="note" id="aist">AI 只會挑形狀、材質、配色、裝飾的位置與特效，結果一樣可以拆開修改。沒有 AI 時會改用關鍵字配對素材庫。</p></div>';
    h += '<div class="sec">參考圖配色<small>圖片只在這台裝置分析</small></div><div class="row2"><button type="button" class="btn" data-act="ref" data-v="pal">只換配色</button><button type="button" class="btn" data-act="ref" data-v="pick">挑最像的一款再換色</button></div>';
    h += '<div class="sec">局部重抽<small>其他部分保持不變</small></div><div class="row2"><button type="button" class="btn" data-act="reroll" data-v="pal"' + (isPackFrame() ? ' disabled' : '') + '>配色</button><button type="button" class="btn" data-act="reroll" data-v="mat"' + (isPackFrame() ? ' disabled' : '') + '>材質</button><button type="button" class="btn" data-act="reroll" data-v="shape"' + (isPackFrame() ? ' disabled' : '') + '>形狀</button><button type="button" class="btn" data-act="reroll" data-v="deco">裝飾</button><button type="button" class="btn" data-act="reroll" data-v="fx">特效</button></div>';
    if (isPackFrame()) h += '<p class="note">這是素材包的圖片框：配色、材質、形狀和主題變換不能用，裝飾和特效可以重抽。</p>';
    h += '<div class="sec">主題變換<small>保留形狀和裝飾，換成另一個系列的質感</small></div><div class="chips">' + FK.SERIES.filter(function (s) { return FK.seriesData(s.id) && !isPackFrame(); }).map(function (s) { return '<button type="button" class="chip" data-act="theme" data-v="' + s.id + '" aria-pressed="' + (S.cfg.series === s.id) + '">' + s.n + '</button>'; }).join('') + '</div>';
    h += '<div class="sec">配色變體</div><div class="grid">' + variants().map(function (v, i) { return '<button type="button" class="it" data-act="var" data-i="' + i + '">' + th('tmp', 'var' + i) + '<b>' + v.n + '</b></button>'; }).join('') + '</div>';
    return h;
  };
  // ===== 場景預覽
  PANELS.scene = function () {
    var me = S.me, ch = S.chars[0], h = '<p class="note" style="margin-top:0">頭像框戴起來的樣子（預覽，不會送出任何訊息）。</p>';
    h += '<div class="scn"><h4>個人主頁</h4><div class="prof"><div class="av" id="scnlive" style="width:150px;height:150px"></div><b>' + esc(me.name) + '</b><small>' + esc(S.cfg.name) + ' · ' + FK.rarity(S.cfg) + '</small></div></div>';
    h += '<div class="scn"><h4>聊天</h4>' + (ch ? '<div class="msg"><div class="av" style="width:40px;height:40px">' + th('scnc', '0') + '</div><div class="bub">' + esc(ch.name) + '：這個頭像框好適合你</div></div>' : '') + '<div class="msg me"><div class="av" style="width:44px;height:44px">' + th('scn', 'me') + '</div><div class="bub">剛換的，好看嗎？</div></div></div>';
    h += '<div class="scn"><h4>論壇</h4><div class="frow"><div class="av" style="width:46px;height:46px">' + th('scn', 'me') + '</div><span style="flex:1"><b>' + esc(me.name) + '</b><small>剛剛 · ANGEL TALK</small></span></div><p style="margin:6px 2px 0;font-size:13px;color:var(--sub)">今天做了新的頭像框。</p></div>';
    h += '<div class="scn"><h4>好友列表</h4><div class="frow"><div class="av" style="width:44px;height:44px">' + th('scn', 'me') + '</div><span><b>' + esc(me.name) + '</b><small>我</small></span></div>' + S.chars.slice(0, 2).map(function (c, i) { return '<div class="frow"><div class="av" style="width:44px;height:44px">' + th('scnc', String(i)) + '</div><span><b>' + esc(c.name) + '</b><small>' + (FK.equipped().chars && FK.equipped().chars[c.id] ? '戴著頭像框' : '沒有頭像框') + '</small></span></div>'; }).join('') + '</div>';
    return h;
  };

  // ---------------------------------------------------------------- 縮圖與即時元件
  var thIO = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { thIO.unobserve(e.target); loadTh(e.target); } }); }, { root: panel, rootMargin: '120px' });
  var sceneLive = null;
  function hydrate() {
    $$('[data-th]', panel).forEach(function (img) { thIO.observe(img); });
    $$('input[type=range]', panel).forEach(function (r) { r.style.setProperty('--p', pctOf(+r.value, +r.min, +r.max) + '%'); });
    if (sceneLive) { sceneLive.destroy(); sceneLive = null; }
    var sl = $('#scnlive'); if (sl) sceneLive = FK.mount(sl, S.cfg, { avatar: S.avSrc, interactive: true, maxPx: 400 });
  }
  function matCfg(id) { var c = FK.defaults(); c.pal = clone(S.cfg.pal); c.shape.w = 60; c.shape.R = 170; c.mat = Object.assign({ id: id }, FK.MATS[id].p); c.glow.str = 0; c.hl.str = 0.4; c.layers.avatar = 0; return c; }
  function motCfg(id) { var c = FK.defaults(); c.pal = clone(S.cfg.pal); var m = FK.MOT[id], an = m.an || [0, 0]; c.layers = { glow: 0, back: 1, avatar: 0, frame: 0, orn: 0, hl: 0, front: 1, fx: 0, text: 0 }; c.decos = [{ m: id, x: an[0] * 0.0062 * 3, y: an[1] * 0.0062 * 3, s: 3, layer: 'front' }]; return c; }
  function loadTh(img) {
    var k = img.getAttribute('data-th'), i = k.indexOf(':'), kind = k.slice(0, i), key = k.slice(i + 1), cfg = null, px = 128, opt = { avatar: null, frameOnly: true };
    if (kind === 'lib') { cfg = FK.library()[+key]; opt = { avatar: S.avSrc }; }
    else if (kind === 'mat') { cfg = matCfg(key); px = 96; }
    else if (kind === 'mot') { cfg = motCfg(key); px = 96; }
    else if (kind === 'tmp') { cfg = S.tmp[key]; opt = { avatar: S.avSrc }; }
    else if (kind === 'cfgd') { var d = S.designs.filter(function (x) { return x.id === key; })[0]; cfg = d && d.cfg; px = 92; opt = { avatar: S.avSrc }; }
    else if (kind === 'ver') { var p = key.split('|'), d2 = S.designs.filter(function (x) { return x.id === p[0]; })[0]; cfg = d2 && d2.versions[+p[1]] && d2.versions[+p[1]].cfg; px = 92; opt = { avatar: S.avSrc }; }
    else if (kind === 'scn') { cfg = S.cfg; px = 96; opt = { avatar: S.avSrc }; }
    else if (kind === 'scnc') { var c2 = S.chars[+key]; if (c2) { var eq = FK.equipped().chars || {}; cfg = eq[c2.id] || noFrame(); px = 96; opt = { avatar: okImg(c2.avatar) || placeholderAvatar(c2.name) }; } }
    if (!cfg) return;
    FK.thumb(cfg, px, opt).then(function (u) { if (u) { img.src = u; img.classList.remove('ph'); } });
  }
  function noFrame() { var c = FK.defaults(); c.layers = { glow: 0, back: 0, avatar: 1, frame: 0, orn: 0, hl: 0, front: 0, fx: 0, text: 0 }; c.shape.w = 4; return c; }

  // ---------------------------------------------------------------- 儲存、作品、版本
  function saveDb(k, v) { return FK.db.set(k, v).catch(function () { toast('這台裝置存不下來（可能是無痕模式）'); }); }
  function save() {
    var now = Date.now(), c = clone(S.cfg), d = S.designId ? S.designs.filter(function (x) { return x.id === S.designId; })[0] : null;
    if (!d) {
      if (S.from && S.from.lib && c.name.indexOf('（改）') < 0) c.name = c.name + '（改）';
      d = { id: 'f' + now.toString(36), name: c.name, cfg: c, versions: [], created: now, updated: now }; S.designs.unshift(d); S.designId = d.id; S.cfg.name = c.name;
    }
    d.cfg = c; d.name = c.name; d.updated = now; d.versions.unshift({ at: now, cfg: c }); d.versions = d.versions.slice(0, 30);
    S.designs.sort(function (a, b) { return b.updated - a.updated; });
    S.from = null; S.dirty = false; title();
    saveDb('designs', S.designs).then(function () { toast('已儲存（第 ' + d.versions.length + ' 版）'); if (S.tab === 'lib') renderPanel(true); });
  }
  function versionsSheet(id) {
    var d = S.designs.filter(function (x) { return x.id === id; })[0]; if (!d) return;
    sheet('<h3 id="sh-t">' + esc(d.name) + ' 的版本</h3><div class="card" style="padding:4px 12px">' + d.versions.map(function (v, i) { var t = new Date(v.at); return '<div class="ver">' + th('ver', id + '|' + i) + '<span>第 ' + (d.versions.length - i) + ' 版' + (i === 0 ? '（最新）' : '') + '<small>' + t.toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + '</small></span><button type="button" class="btn" data-act="restore" data-id="' + esc(id) + '" data-i="' + i + '">還原</button><button type="button" class="btn" data-act="fork" data-id="' + esc(id) + '" data-i="' + i + '">另存</button></div>'; }).join('') + '</div><button type="button" class="btn block" style="margin-top:12px" data-act="shclose">關閉</button>');
  }
  function sheet(html) { var el = $('#sheet'); el.innerHTML = '<div class="sh">' + html + '</div>'; el.hidden = false; $$('[data-th]', el).forEach(loadTh); var f = el.querySelector('h3'); if (f) { f.tabIndex = -1; f.focus(); } }
  function closeSheet() { var el = $('#sheet'); el.hidden = true; el.innerHTML = ''; }

  // ---------------------------------------------------------------- 匯出與裝備
  function exportSheet() {
    var e = S.exp, F = FK.FORMATS.filter(function (x) { return x.id === e.fmt; })[0], webp = FK.webpOK(), est = FK.estimate(S.cfg, { fmt: e.fmt, size: e.size, fps: e.fps });
    var eq = FK.equipped(), h = '<h3 id="sh-t">匯出與裝備</h3>', cur = JSON.stringify(FK.normalize(S.cfg));
    function same(c) { try { return !!c && JSON.stringify(FK.normalize(c)) === cur; } catch (er) { return false; } }
    h += '<div class="sec" style="margin-top:0">裝備</div><div class="row2"><button type="button" class="btn p" data-act="equip" data-v="me"' + (same(eq.me) ? ' disabled' : '') + '>' + (same(eq.me) ? '你正戴著這款' : eq.me ? '換成這款' : '設成我的頭像框') + '</button>' + (eq.me ? '<button type="button" class="btn" data-act="unequip" data-v="me">取下我的</button>' : '') + '</div>';
    if (S.chars.length) h += '<p class="note">給角色戴上（聊天和朋友圈裡會看到）：</p><div class="chips" style="margin-top:6px">' + S.chars.map(function (c) { var w = eq.chars && eq.chars[c.id], on = !!w, sm = same(w); return '<button type="button" class="chip" data-act="equip" data-v="' + esc(c.id) + '" aria-pressed="' + sm + '"' + (sm ? ' disabled' : '') + '>' + esc(c.name) + (sm ? '<i>戴著這款</i>' : on ? '<i>換成這款</i>' : '') + '</button>' + (on ? '<button type="button" class="chip" data-act="unequip" data-v="' + esc(c.id) + '">取下</button>' : ''); }).join('') + '</div>';
    h += '<div class="sec">匯出檔案</div><div class="chips" data-wk-capsule="fr-fmt">' + FK.FORMATS.map(function (f) { var dis = (f.id === 'webp' || f.id === 'webpa') && !webp; return '<button type="button" class="chip" data-act="efmt" data-v="' + f.id + '" aria-pressed="' + (e.fmt === f.id) + '"' + (dis ? ' disabled style="opacity:.4"' : '') + '>' + f.n + '</button>'; }).join('') + '</div><p class="note">' + esc(F.d) + ((!webp) ? '。這個瀏覽器不能編碼 WebP。' : '') + '</p>';
    if (e.fmt !== 'json') {
      h += '<div class="sec">尺寸</div><div class="chips" data-wk-capsule="fr-size">' + [128, 256, 512, 1024, 2048].map(function (s) { return '<button type="button" class="chip" data-act="esize" data-v="' + s + '" aria-pressed="' + (e.size === s) + '">' + s + '</button>'; }).join('') + '</div>';
      h += '<label class="lbl" style="margin-top:6px"><span>連頭像一起匯出<small>關掉時中間是透明的，可以套在任何頭像上</small></span><input class="sw" type="checkbox" role="switch" id="ewav"' + (e.withAvatar ? ' checked' : '') + '></label>';
    }
    if (F.anim) h += '<div class="sec">影格</div><div class="chips">' + [12, 15, 20, 24, 30].map(function (f) { return '<button type="button" class="chip" data-act="efps" data-v="' + f + '" aria-pressed="' + (e.fps === f) + '">' + f + ' fps</button>'; }).join('') + '</div><p class="note">循環 ' + S.cfg.anim.L.toFixed(1) + ' 秒（在「動畫」調），共 ' + est.frames + ' 格。' + (e.size >= 1024 ? '尺寸很大，會算比較久。' : '') + '</p>';
    h += '<p class="note">大約 ' + (est.bytes > 1048576 ? (est.bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(est.bytes / 1024)) + ' KB') + '（實際大小看內容）</p>';
    h += '<button type="button" class="btn p block" style="margin-top:10px" data-act="doexp">匯出 ' + F.n + '</button><div class="prog" id="eprog" hidden><i></i></div><div id="eres"></div><button type="button" class="btn block" style="margin-top:10px" data-act="shclose">關閉</button>';
    sheet(h);
  }
  // 桌寵：工坊在忙（匯出、AI 生成）時，桌寵會切到「工作」
  function petBusy(on, label) { try { var P = window.top.WarmthPet; if (P) P.busy('frames', on, label); } catch (e) { /* 沒有桌寵 */ } }
  function doExport() {
    if (S.busy) return; S.busy = true; petBusy(true, '在幫你匯出頭像框');
    var e = S.exp, pr = $('#eprog'), bar = pr && pr.firstChild, res = $('#eres');
    if (pr) pr.hidden = false;
    FK.exportFrame(S.cfg, { fmt: e.fmt, size: e.size, withAvatar: e.withAvatar, avatar: S.avSrc, fps: e.fps, onProgress: function (p) { if (bar) bar.style.width = Math.round(p * 100) + '%'; } }).then(function (r) {
      S.busy = false; petBusy(false); if (bar) bar.style.width = '100%';
      var url = URL.createObjectURL(r.blob), a = document.createElement('a'); a.href = url; a.download = r.name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      var share = navigator.canShare && navigator.canShare({ files: [new File([r.blob], r.name, { type: r.blob.type })] });
      if (res) res.innerHTML = '<p class="note">已下載「' + esc(r.name) + '」（' + (r.blob.size > 1048576 ? (r.blob.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(r.blob.size / 1024)) + ' KB') + '）。</p>' + (share ? '<button type="button" class="btn block" data-act="share">分享或存到相簿</button>' : '');
      S._lastExp = r;
    }).catch(function (er) { S.busy = false; petBusy(false); if (pr) pr.hidden = true; toast(er.message || '匯出失敗'); });
  }

  // ---------------------------------------------------------------- 生成
  function aiSystem() {
    var ids = function (o) { return Object.keys(o).join('、'); };
    return '你是頭像框設計師。依使用者的描述設計一個頭像框，只輸出一個 JSON 物件，不要任何說明。格式：' +
      '{"name":"名稱","shape":{"id":"circle","w":22,"round":0.3},"pal":{"a":"#RRGGBB","b":"#RRGGBB","c":"#RRGGBB","grad":"linear"},"mat":{"id":"pearl"},"decos":[{"m":"bow","layer":"front","x":0,"y":-1.05,"s":1.1,"r":0,"flip":false}],"orn":[{"id":"pearls","col":"w","side":"out","arc":"full"}],"pat":{"id":"none"},"fx":[{"id":"stardust"}],"text":{"on":false,"v":""}}。' +
      '可用的 shape.id：' + ids(FK.SHAPES).replace('、custom、draw', '') + '。mat.id：' + ids(FK.MATS).replace('、flat', '') + '。grad：solid、linear、radial、conic、irid。' +
      'decos[].m（裝飾，最多 6 個）：' + Object.keys(FK.MOT).map(function (k) { return k + '=' + FK.MOT[k].n; }).join('、') + '。layer 是 front 或 back（翅膀、光環、耳朵放 back）；x、y 以框半徑為單位，框頂是 y=-1，左右是 x=±1；s 是大小 0.4～2.5；成對的東西用 flip 鏡像。' +
      'orn[].id（框飾，最多 2 個）：' + ids(FK.ORN) + '；side：out、on、in；arc：full、top、bottom；col 用 a、b、c、w、k、g、s。pat.id：none、' + ids(FK.PAT) + '。fx[].id（最多 2 個）：' + ids(FK.EFX) + '。';
  }
  function parseAi(text) {
    var t = String(text || '').replace(/```(?:json)?/gi, ''), i = t.indexOf('{'), j = t.lastIndexOf('}'); if (i < 0 || j <= i) return null;
    try { var o = JSON.parse(t.slice(i, j + 1)); return o && typeof o === 'object' ? o : null; } catch (e) { return null; }
  }
  function localMatch(q) {
    var L = FK.library(), toks = q.split(/[\s,，、。！!？?]+/).filter(function (x) { return x.length > 0; }), best = [], bs = -1;
    L.forEach(function (c) {
      var hay = c.name + (c.kw || '') + seriesName(c.series) + c.decos.map(function (d) { return FK.MOT[d.m] ? FK.MOT[d.m].n : ''; }).join('') + FK.MATS[c.mat.id].n + c.fx.map(function (f) { return FK.EFX[f.id].n; }).join(''), s = 0;
      toks.forEach(function (t) { for (var n = Math.min(4, t.length); n >= 1; n--) for (var p = 0; p + n <= t.length; p++) if (hay.indexOf(t.substr(p, n)) >= 0) { s += n * n; } });
      if (s > bs) { bs = s; best = [c]; } else if (s === bs) best.push(c);
    });
    return bs > 0 ? best[Math.floor(FK.util.hash(q.length * 31 + q.charCodeAt(0)) * best.length)] : null;
  }
  function runAi() {
    var q = ($('#aiq') || {}).value || ''; q = q.trim(); S.aiq = q;
    if (!q) { toast('先寫一句想要的樣子'); return; }
    if (S.busy) return; S.busy = true; renderPanel(true); petBusy(true, 'AI 在幫你畫頭像框');
    var st = function (t) { var el = $('#aist'); if (el) el.textContent = t; };
    W.api('/api/ai/design', { body: { system: aiSystem(), prompt: '描述：' + q.slice(0, 300), maxTokens: 1400 } }).then(function (r) {
      var o = parseAi(r && r.text);
      if (!o || (!o.decos && !o.pal && !o.mat)) throw new Error('AI 回的內容看不懂');
      var base = FK.defaults(); ['shape', 'pal', 'mat'].forEach(function (k) { if (o[k]) base[k] = Object.assign(base[k], o[k]); });
      if (o.mat && o.mat.id && FK.MATS[o.mat.id]) base.mat = Object.assign({ id: o.mat.id }, FK.MATS[o.mat.id].p, o.mat);
      ['decos', 'orn', 'fx'].forEach(function (k) { if (Array.isArray(o[k])) base[k] = o[k]; });
      if (o.pat) base.pat = Object.assign(base.pat, o.pat); if (o.text) base.text = Object.assign(base.text, o.text);
      base.name = String(o.name || q).slice(0, 24); base.series = 'diy';
      var n = FK.normalize(base);
      if (!n.decos.length && !n.orn.length && !n.fx.length) throw new Error('AI 給的裝飾都不在素材裡');
      S.busy = false; petBusy(false); load(n, { ai: q }); S.dirty = true; title(); toast('AI 生成好了，可以接著改'); st('完成：' + n.name);
    }).catch(function (er) {
      var c = localMatch(q); S.busy = false; petBusy(false);
      if (c) { load(c, { lib: c.src }); toast('沒有可用的 AI（' + (er.message || '連不上') + '），改用關鍵字配對到「' + c.name + '」'); }
      else { renderPanel(true); toast('沒有可用的 AI，素材庫裡也找不到相近的'); }
    });
  }
  function kmeans(px, k) {
    var cs = []; for (var i = 0; i < k; i++) cs.push(px[Math.floor(i * px.length / k)].slice());
    for (var it = 0; it < 8; it++) {
      var sum = cs.map(function () { return [0, 0, 0, 0]; });
      px.forEach(function (p) { var b = 0, bd = 1e9; cs.forEach(function (c, j) { var d = (c[0] - p[0]) * (c[0] - p[0]) + (c[1] - p[1]) * (c[1] - p[1]) + (c[2] - p[2]) * (c[2] - p[2]); if (d < bd) { bd = d; b = j; } }); var s = sum[b]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; });
      cs = sum.map(function (s, j) { return s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3], s[3]] : cs[j]; });
    }
    return cs;
  }
  function refImage(mode) {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return; var u = URL.createObjectURL(f), im = new Image();
      im.onload = function () {
        var c = document.createElement('canvas'); c.width = c.height = 64; var x = c.getContext('2d'); x.drawImage(im, 0, 0, 64, 64); URL.revokeObjectURL(u);
        var d = x.getImageData(0, 0, 64, 64).data, px = []; for (var i = 0; i < d.length; i += 4) if (d[i + 3] > 128) px.push([d[i], d[i + 1], d[i + 2]]);
        if (px.length < 20) { toast('這張圖讀不到顏色'); return; }
        var cs = kmeans(px, 5).sort(function (a, b) { return b[3] - a[3]; }), hx = cs.map(function (c) { return FK.color.rgbHex(c[0], c[1], c[2]); });
        var sat = hx.slice().sort(function (a, b) { var A = FK.color.rgbHsl.apply(null, FK.color.hexRGB(a)), B = FK.color.rgbHsl.apply(null, FK.color.hexRGB(b)); return B[1] * (1 - Math.abs(B[2] - 0.55)) - A[1] * (1 - Math.abs(A[2] - 0.55)); });
        var light = hx.slice().sort(function (a, b) { return FK.color.lum(b) - FK.color.lum(a); });
        var pal = { a: sat[0], b: light[0] === sat[0] ? light[1] : light[0], c: light[light.length - 1] === sat[0] ? light[light.length - 2] : light[light.length - 1] };
        if (mode === 'pick') {
          var L = FK.library(), best = null, bd = 1e9, dist = function (a, b) { var A = FK.color.hexRGB(a), B = FK.color.hexRGB(b); return Math.abs(A[0] - B[0]) + Math.abs(A[1] - B[1]) + Math.abs(A[2] - B[2]); };
          L.forEach(function (c) { var dd = dist(c.pal.a, pal.a) + dist(c.pal.b, pal.b) * 0.6 + dist(c.pal.c, pal.c) * 0.6; if (dd < bd) { bd = dd; best = c; } });
          var n = clone(best); n.pal.a = pal.a; n.pal.b = pal.b; n.pal.c = pal.c; load(n, { lib: best.src }); S.dirty = true; title(); toast('挑了「' + best.name + '」，換成參考圖的顏色');
        } else { S.cfg.pal.a = pal.a; S.cfg.pal.b = pal.b; S.cfg.pal.c = pal.c; apply({ panel: true }); toast('配色換成參考圖的顏色'); }
      };
      im.onerror = function () { toast('讀不到這張圖片'); };
      im.src = u;
    };
    inp.click();
  }
  function reroll(part) {
    var withData = FK.SERIES.filter(function (x) { return FK.seriesData(x.id); }), rnd = function (a) { return a[Math.floor(Math.random() * a.length)]; }, c = S.cfg;
    var sd = FK.seriesData(S.cfg.series) || FK.seriesData(rnd(withData).id);
    if (isPackFrame() && (part === 'pal' || part === 'mat' || part === 'shape')) { toast('素材包的框是圖片，不能換這個'); return; }
    if (part === 'pal') { var p = rnd(sd.pals); c.pal = { a: p[0], b: p[1], c: p[2], grad: p[3], ang: c.pal.ang }; }
    if (part === 'mat') { var m = rnd(sd.mats.filter(function (x) { return x !== c.mat.id; }).concat(['pearl'])); c.mat = Object.assign({ id: m }, FK.MATS[m].p); }
    if (part === 'shape') { c.shape.id = rnd(sd.shapes.filter(function (x) { return x !== c.shape.id; }).concat(['circle'])); c.shape.seed = 1 + Math.floor(Math.random() * 900); }
    if (part === 'deco') { var kw = rnd(sd.kw), L = FK.library().filter(function (x) { return x.series === sd.id && x.kw === kw.n && x.decos.length; }), src = rnd(L.length ? L : FK.library()); c.decos = c.decos.filter(function (d) { return d.asset && /^pk:f/.test(d.asset); }).concat(clone(src.decos).filter(function (d) { return !(d.asset && /^pk:f/.test(d.asset)); })).slice(0, 24); S.sel = -1; }
    if (part === 'fx') { var n = Math.max(1, c.fx.length), ids = sd.fx.slice().sort(function () { return Math.random() - 0.5; }).slice(0, n); c.fx = ids.map(function (id) { return { id: id, spd: 1, n: 0.5, amp: 0.5, dir: 1, delay: 0, dur: null, loop: 'loop', when: 'always', col: 'c' }; }); }
    apply({ panel: true });
  }
  function themeTo(id) {
    var sd = FK.seriesData(id); if (!sd || isPackFrame()) return; var p = sd.pals[Math.floor(Math.random() * sd.pals.length)], m = sd.mats[0];
    S.cfg.series = id; S.cfg.pal = { a: p[0], b: p[1], c: p[2], grad: p[3], ang: S.cfg.pal.ang }; S.cfg.mat = Object.assign({ id: m }, FK.MATS[m].p);
    if (S.cfg.fx.length) S.cfg.fx = S.cfg.fx.map(function (f, i) { return Object.assign({}, f, { id: sd.fx[i % sd.fx.length] }); });
    apply({ panel: true }); toast('換成「' + sd.n + '」的質感');
  }

  // ---------------------------------------------------------------- 匯入
  function importFile() {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = /Android/i.test(navigator.userAgent || '') ? '' : '.json,application/json,image/png'; // Android 有圖片類型就只給相冊（還會壓掉 PNG 裡的設定），改成不限類型
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      f.arrayBuffer().then(function (buf) {
        if (!/\.(json|png)$/i.test(f.name || '') && !/^(application\/json|image\/png)$/.test(f.type || '')) { toast('請選頭像框的 JSON 或工坊匯出的 PNG'); return; }
        var o = /png$/i.test(f.type) || /\.png$/i.test(f.name) ? FK.readPngConfig(buf) : JSON.parse(new TextDecoder().decode(buf));
        if (!o || !o.cfg) { toast(/png/i.test(f.type) ? '這張 PNG 裡沒有頭像框設定（要用工坊匯出的 PNG）' : '看不懂這個檔案'); return; }
        var assets = o.assets || {}, ids = Object.keys(assets);
        return Promise.all(ids.map(function (id) { return FK.db.putAsset(id, assets[id]); })).then(function () { load(o.cfg, { file: f.name }); S.dirty = true; title(); toast('匯入了「' + FK.normalize(o.cfg).name + '」'); });
      }).catch(function () { toast('看不懂這個檔案'); });
    };
    inp.click();
  }
  function uploadDeco() {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/png,image/webp,image/svg+xml';
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      if (f.size > 4 * 1024 * 1024) { toast('素材太大了（上限 4 MB）'); return; }
      if (!/^image\/(png|webp|svg\+xml)$/.test(f.type)) { toast('只能匯入 PNG、WebP 或 SVG'); return; }
      var rd = new FileReader();
      rd.onload = function () {
        var data = String(rd.result), id = 'a' + Date.now().toString(36);
        FK.loadImage(data).then(function (im) {
          if (!im) { toast('讀不到這個素材'); return; }
          return FK.db.putAsset(id, { id: id, name: f.name.slice(0, 40), type: f.type, data: data }).then(function () {
            S.cfg.decos.push({ id: 'd' + Date.now().toString(36), asset: id, name: f.name.replace(/\.[^.]+$/, '').slice(0, 20), layer: 'front', x: 0.7, y: -0.7, s: 1, mat: 'flat' });
            S.sel = S.cfg.decos.length - 1; apply({ panel: true }); toast('素材加上去了，可以拖曳調整');
          });
        });
      };
      rd.readAsDataURL(f);
    };
    inp.click();
  }

  // ---------------------------------------------------------------- 點擊
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-act]'); if (!b || b.disabled) return;
    var a = b.getAttribute('data-act'), v = b.getAttribute('data-v');
    switch (a) {
      case 'back': if (!$('#sheet').hidden) closeSheet(); else W.back(); break;
      case 'undo': jump(-1); break;
      case 'redo': jump(1); break;
      case 'save': save(); break;
      case 'export': exportSheet(); break;
      case 'rename': var n = prompt('作品名稱', S.cfg.name); if (n && n.trim()) { S.cfg.name = n.trim().slice(0, 40); apply(); } break;
      case 'play': S.playing = !S.playing; if (S.playing) { M.seek = null; M.play(); } else M.pause(); b.setAttribute('aria-pressed', String(S.playing)); b.setAttribute('aria-label', S.playing ? '暫停動畫' : '播放動畫'); b.innerHTML = S.playing ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg>'; break;
      case 'pick': S.pick = !S.pick; b.setAttribute('aria-pressed', String(S.pick)); hint(S.pick ? '點預覽裡的顏色，會換掉「' + ROLE_N[S.role] + '」' : ''); break;
      case 'bg': S.bg = S.bg === 'dark' ? 'light' : S.bg === 'light' ? 'check' : 'dark'; $('#stage').className = 'stage' + (S.bg === 'dark' ? '' : ' ' + S.bg); saveDb('prefs', { bg: S.bg, av: S.avMode }); hint(S.bg === 'check' ? '透明格：看得出哪裡是透明的' : S.bg === 'light' ? '淺色背景' : '絨布背景'); break;
      case 'avatar': avatarSheet(); break;
      case 'avset': setAvatar(v); closeSheet(); break;
      case 'avup': var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.onchange = function () { var f = inp.files && inp.files[0]; if (!f) return; S.avSrc = URL.createObjectURL(f); S.avMode = 'up'; M.setAvatar(S.avSrc); closeSheet(); toast('換成這張試試（不會存起來）'); }; inp.click(); break;
      case 'tab': S.tab = b.getAttribute('data-t'); renderTabs(); renderPanel(); break;
      case 'lib': var fld = b.getAttribute('data-f'); if (fld === 'more') S.lib.limit += 60; else { S.lib[fld] = v; S.lib.limit = 60; } renderPanel(fld === 'more'); break;
      case 'use': var c = FK.library()[+b.getAttribute('data-i')]; if (c) { load(c, { lib: c.src }); S.recent = [c.src].concat(S.recent.filter(function (x) { return x !== c.src; })).slice(0, 24); saveDb('recent', S.recent); } break;
      case 'fav': var src = b.getAttribute('data-src'), i0 = S.favs.indexOf(src); if (i0 >= 0) S.favs.splice(i0, 1); else S.favs.unshift(src); b.setAttribute('aria-pressed', String(i0 < 0)); saveDb('favs', S.favs); break;
      case 'new': var nc = FK.defaults(); nc.name = '我的頭像框 ' + (S.designs.length + 1); load(nc, null); S.dirty = true; title(); S.tab = 'shape'; renderTabs(); renderPanel(); break;
      case 'open': var d = S.designs.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0]; if (d) load(d.cfg, null, d.id); break;
      case 'vers': versionsSheet(b.getAttribute('data-id')); break;
      case 'del': if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '再按一次'; return; } S.designs = S.designs.filter(function (x) { return x.id !== b.getAttribute('data-id'); }); if (S.designId === b.getAttribute('data-id')) S.designId = null; saveDb('designs', S.designs); renderPanel(true); title(); toast('刪掉了'); break;
      case 'restore': case 'fork': var dd = S.designs.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0], vv = dd && dd.versions[+b.getAttribute('data-i')]; if (vv) { closeSheet(); if (a === 'restore') { load(vv.cfg, null, dd.id); S.dirty = true; title(); toast('還原到這一版，儲存後會成為最新版'); } else { var cc = clone(vv.cfg); cc.name = dd.name + '（另存）'; load(cc, null, null); S.dirty = true; title(); toast('另存成新作品，記得儲存'); } } break;
      case 'shclose': closeSheet(); break;
      case 'import': importFile(); break;
      case 'shape': S.cfg.shape.id = v; if (v === 'custom' && !S.cfg.shape.path) S.cfg.shape.path = 'M0 -100C40 -100 100 -60 100 0S40 100 0 100S-100 60 -100 0S-40 -100 0 -100Z'; if (v === 'draw' && !S.cfg.shape.pts) { startDraw(); return; } apply({ panel: true }); break;
      case 'reseed': S.cfg.shape.seed = 1 + Math.floor(Math.random() * 900); apply(); break;
      case 'cpath': var pv = ($('#cpath').value || '').trim(); if (!/^[MmLlHhVvCcSsQqTtAaZz0-9eE.,\s+-]+$/.test(pv)) { toast('只能放 SVG 路徑（d 的內容）'); return; } S.cfg.shape.path = pv; S.cfg.shape.id = 'custom'; apply({ panel: true }); setTimeout(function () { if (FK.outline(S.cfg.shape).pts.length && S.cfg.shape.path) toast('套用了自訂輪廓'); }, 50); break;
      case 'draw': startDraw(); break;
      case 'mat': S.cfg.mat = Object.assign({ id: v }, FK.MATS[v].p); apply({ panel: true }); break;
      case 'matreset': S.cfg.mat = Object.assign({ id: S.cfg.mat.id }, FK.MATS[S.cfg.mat.id].p); apply({ panel: true }); break;
      case 'role': S.role = v; renderPanel(true); break;
      case 'pal': var q = JSON.parse(v); S.cfg.pal = { a: q[0], b: q[1], c: q[2], grad: q[3], ang: S.cfg.pal.ang }; apply({ panel: true }); break;
      case 'var': var vc = S.tmp['var' + b.getAttribute('data-i')]; if (vc) { S.cfg.pal = clone(vc.pal); apply({ panel: true }); } break;
      case 'set': put(S.cfg, b.getAttribute('data-k'), JSON.parse(v)); apply({ panel: true }); break;
      case 'desel': S.sel = -1; renderPanel(true); break;
      case 'seldeco': S.sel = +b.getAttribute('data-i'); if (S.tab !== 'anim' && S.tab !== 'layer') S.tab = 'deco'; renderTabs(); renderPanel(); break;
      case 'motcat': S.motCat = v; renderPanel(true); break;
      case 'adddeco': addDeco(v); break;
      case 'addsticker': addSticker(v); break;
      case 'decocol': var dc0 = S.cfg.decos[S.sel]; if (dc0) { dc0.col = dc0.col ? null : { a: S.cfg.pal.a, b: S.cfg.pal.b, c: S.cfg.pal.c }; apply({ panel: true }); } break;
      case 'dup': case 'mirror': var src2 = S.cfg.decos[S.sel]; if (src2 && S.cfg.decos.length < 24) { var cp = clone(src2); cp.id = 'd' + Date.now().toString(36); if (a === 'mirror') { cp.x = -cp.x; cp.flip = !cp.flip; cp.r = -cp.r; cp.kf.forEach(function (k) { k.x = -k.x; k.r = -k.r; }); } else { cp.x += 0.12; cp.y += 0.12; } S.cfg.decos.push(cp); S.sel = S.cfg.decos.length - 1; apply({ panel: true }); } else if (src2) toast('最多 24 個裝飾'); break;
      case 'order': var j = S.sel + (+v); if (j >= 0 && j < S.cfg.decos.length) { var arr = S.cfg.decos, t = arr[S.sel]; arr[S.sel] = arr[j]; arr[j] = t; S.sel = j; apply({ panel: true }); } break;
      case 'rmdeco': S.cfg.decos.splice(S.sel, 1); S.sel = -1; apply({ panel: true }); break;
      case 'upload': uploadDeco(); break;
      case 'addorn': S.cfg.orn.push({ id: v, col: v === 'pearls' ? 'pe' : v === 'brush' ? 'ink' : 'b', col2: 'c', n: 1, size: 1, side: v === 'ticks' ? 'on' : 'out', arc: v === 'drips' || v === 'phases' ? 'top' : 'full', mat: 'inherit' }); apply({ panel: true }); break;
      case 'rmorn': S.cfg.orn.splice(+b.getAttribute('data-i'), 1); apply({ panel: true }); break;
      case 'fxcat': S.fxCat = v; renderPanel(true); break;
      case 'addfx': addFx(v); break;
      case 'rmfx': S.cfg.fx.splice(+b.getAttribute('data-i'), 1); apply({ panel: true }); break;
      case 'addkf': var dk = S.cfg.decos[S.sel]; if (dk) { var tt = M.seek != null ? M.seek : 0, u = (tt / S.cfg.anim.L) % 1; if (!dk.kf.some(function (k) { return Math.abs(k.t - u) < 0.02; })) { var mm = FK.motionAt(Object.assign({}, dk, { mo: { id: 'none', amp: 0, spd: 1, delay: 0, dur: null } }), tt, S.cfg.anim.L); dk.kf.push({ t: u, x: mm.x, y: mm.y, r: mm.r, s: mm.s, o: mm.o }); } if (M.seek == null) { M.seek = tt; } apply({ panel: true }); toast('在 ' + tt.toFixed(2) + ' 秒加了關鍵幀，現在可以在預覽上移動它'); } break;
      case 'delkf': var dk2 = S.cfg.decos[S.sel]; if (dk2) { var u2 = ((M.seek || 0) / S.cfg.anim.L) % 1, n2 = dk2.kf.length; dk2.kf = dk2.kf.filter(function (k) { return Math.abs(k.t - u2) >= 0.02; }); if (dk2.kf.length === n2) toast('播放頭這個時間沒有關鍵幀'); apply({ panel: true }); } break;
      case 'clrkf': var dk3 = S.cfg.decos[S.sel]; if (dk3) { dk3.kf = []; apply({ panel: true }); } break;
      case 'playnow': M.seek = null; S.playing = true; M.play(); renderPanel(true); break;
      case 'ai': runAi(); break;
      case 'ref': refImage(v); break;
      case 'reroll': reroll(v); break;
      case 'theme': themeTo(v); break;
      case 'equip': FK.equip(v, S.cfg); exportSheet(); toast(v === 'me' ? '戴上了，聊天和朋友圈裡的你會換上這個頭像框' : '幫「' + charName(v) + '」戴上了'); break;
      case 'unequip': FK.equip(v, null); exportSheet(); toast('取下了'); break;
      case 'efmt': S.exp.fmt = v; exportSheet(); break;
      case 'esize': S.exp.size = +v; exportSheet(); break;
      case 'efps': S.exp.fps = +v; exportSheet(); break;
      case 'doexp': doExport(); break;
      case 'share': var r0 = S._lastExp; if (r0) navigator.share({ files: [new File([r0.blob], r0.name, { type: r0.blob.type })], title: r0.name }).catch(function () {}); break;
    }
  });
  function charName(id) { for (var i = 0; i < S.chars.length; i++) if (S.chars[i].id === id) return S.chars[i].name; return '角色'; }
  function addDeco(id) {
    if (S.cfg.decos.length >= 24) { toast('最多 24 個裝飾'); return; }
    var m = FK.MOT[id], how = m.place[0], base = { m: id, layer: m.layer || 'front', mat: 'inherit' }, add = [];
    if (how === 'ears' || how === 'wings' || how === 'sidesPair' || how === 'bottomPair') {
      var x0 = how === 'ears' ? 0.5 : how === 'wings' ? 0.6 : how === 'sidesPair' ? 0.96 : 0.42, y0 = how === 'ears' ? -0.84 : how === 'wings' ? -0.08 : how === 'sidesPair' ? 0.04 : 0.98, s0 = how === 'wings' || how === 'sidesPair' ? 1.5 : 0.88;
      add.push(Object.assign({}, base, { x: -x0, y: y0, s: s0, r: how === 'ears' ? -14 : 0 }), Object.assign({}, base, { x: x0, y: y0, s: s0, r: how === 'ears' ? 14 : 0, flip: true }));
    } else if (how === 'halo') add.push(Object.assign({}, base, { x: 0, y: -1.16, s: 1.6 }));
    else if (how === 'backCenter') add.push(Object.assign({}, base, { x: 0, y: 0, s: 3.4 }));
    else if (how === 'bottom') add.push(Object.assign({}, base, { x: 0, y: m.an && m.an[1] < 0 ? 0.84 : 1.02, s: 1.1 }));
    else if (how === 'corner' || how === 'scatter' || how === 'side') add.push(Object.assign({}, base, { x: 0.74, y: -0.74, s: how === 'scatter' ? 0.6 : 1, r: 16 }));
    else add.push(Object.assign({}, base, { x: 0, y: m.an ? -0.95 : -1.04, s: 1.1 }));
    add.forEach(function (d, i) { d.id = 'd' + Date.now().toString(36) + i; S.cfg.decos.push(d); });
    S.sel = S.cfg.decos.length - add.length; apply({ panel: true });
    hint('加了「' + m.n + '」' + (add.length > 1 ? '（一對）' : '') + '：在預覽上拖曳調整');
  }
  function addSticker(id) {
    if (S.cfg.decos.length >= 24) { toast('最多 24 個裝飾'); return; }
    var x = FK.PACK && FK.PACK.byId[id]; if (!x) return;
    var d = FK.packSticker(x); d.id = 'd' + Date.now().toString(36);
    S.cfg.decos.push(d); S.sel = S.cfg.decos.length - 1; apply({ panel: true });
    hint('加了「' + x.n + '」：在預覽上拖曳調整');
  }
  function addFx(id) {
    if (S.cfg.fx.length >= 3) { toast('最多 3 個特效'); return; }
    var E = FK.EFX[id];
    if (E.z === 'deco' && (id === 'catear' || id === 'bunnyhop') && !S.cfg.decos.some(function (d) { return d.m && (FK.MOT[d.m].tags || []).indexOf('ear') >= 0; })) { addDeco(id === 'catear' ? 'cat_ear' : 'bunny_ear'); toast('這個特效要有耳朵，幫你加了一對' + (id === 'catear' ? '貓耳' : '兔耳')); }
    S.cfg.fx.push({ id: id, spd: 1, n: 0.5, amp: 0.5, dir: 1, delay: 0, dur: null, loop: 'loop', when: 'always', col: id === 'snow' || id === 'rain' ? 'w' : 'c' });
    S.sel = -1; apply({ panel: true });
  }
  function startDraw() { S.drawing = { pts: null }; tray.style.cursor = 'crosshair'; hint('在預覽上畫一個封閉的形狀（一筆畫完）'); toast('用手指畫一圈，放開就套用'); }
  function avatarSheet() {
    var h = '<h3 id="sh-t">預覽用的頭像</h3><p class="note" style="margin-top:0">只影響預覽與「連頭像一起匯出」，不會改到你的頭像。</p><div class="chips" style="margin-top:10px">';
    h += '<button type="button" class="chip" data-act="avset" data-v="me" aria-pressed="' + (S.avMode === 'me') + '">' + esc(S.me.name) + '（我）</button>';
    S.chars.forEach(function (c) { h += '<button type="button" class="chip" data-act="avset" data-v="c:' + esc(c.id) + '" aria-pressed="' + (S.avMode === 'c:' + c.id) + '">' + esc(c.name) + '</button>'; });
    h += '<button type="button" class="chip" data-act="avset" data-v="none" aria-pressed="' + (S.avMode === 'none') + '">不放頭像</button></div><button type="button" class="btn block" style="margin-top:12px" data-act="avup">換一張照片試試</button><button type="button" class="btn block" style="margin-top:8px" data-act="shclose">關閉</button>';
    sheet(h);
  }
  function setAvatar(mode) {
    S.avMode = mode;
    if (mode === 'none') S.avSrc = null;
    else if (mode === 'me') S.avSrc = S.me.av || placeholderAvatar(S.me.name);
    else { var c = S.chars.filter(function (x) { return 'c:' + x.id === mode; })[0]; S.avSrc = c ? (okImg(c.avatar) || placeholderAvatar(c.name)) : null; }
    M.setAvatar(S.avSrc); saveDb('prefs', { bg: S.bg, av: S.avMode });
    if (S.tab === 'scene' || S.tab === 'lib') renderPanel(true);
  }

  // ---------------------------------------------------------------- 拉桿、輸入
  panel.addEventListener('input', function (e) {
    var t = e.target, k = t.getAttribute('data-k');
    if (t.type === 'range') t.style.setProperty('--p', pctOf(+t.value, +t.min, +t.max) + '%');
    if (k) {
      var v = t.type === 'checkbox' ? (t.getAttribute('data-inv') ? !t.checked : t.checked) : t.type === 'range' ? +t.value : t.value;
      put(S.cfg, k, v);
      var o = t.nextElementSibling; if (o && o.tagName === 'OUTPUT') { var f = /\.(x|y|s)$/.test(k) && k.indexOf('decos') === 0 ? FMT.x : /\.r$|ang$/.test(k) ? FMT.deg : /\.w$|shape\.R$/.test(k) ? FMT.px : /anim\.L$/.test(k) ? FMT.s : /spd$|\.n$|size$|scale$/.test(k) && k.indexOf('fx') < 0 || /spd$/.test(k) ? FMT.n1 : /av\./.test(k) ? FMT.x : function (n) { return Math.round(n * 100) + '%'; }; o.textContent = f(+t.value); }
      if (t.type === 'checkbox' || t.type === 'color') apply({ panel: t.type === 'checkbox' && /^(text\.on|anim\.still)$/.test(k) }); else live();
      return;
    }
    if (t.hasAttribute('data-col')) {
      var p = S.cfg.pal, hsl = FK.color.rgbHsl.apply(null, FK.color.hexRGB(p[S.role])), which = t.getAttribute('data-col');
      if (which === 'h') hsl[0] = +t.value; else if (which === 's') hsl[1] = +t.value / 100; else hsl[2] = +t.value / 100;
      var rgb = FK.color.hslRgb(hsl[0], hsl[1], hsl[2]); p[S.role] = FK.color.rgbHex(rgb[0], rgb[1], rgb[2]);
      t.nextElementSibling.textContent = which === 'h' ? Math.round(hsl[0]) + '°' : t.value + '%';
      var sw0 = $('.swc[data-v="' + S.role + '"]'); if (sw0) sw0.style.background = p[S.role];
      var hx = $('[data-hex=hex]'); if (hx) hx.value = p[S.role];
      live(); return;
    }
    if (t.hasAttribute('data-hex')) {
      var w = t.getAttribute('data-hex'), pal = S.cfg.pal;
      if (w === 'hex') { var val = t.value.trim(); if (/^#?[0-9a-fA-F]{6}$/.test(val)) { pal[S.role] = ('#' + val.replace('#', '')).toUpperCase(); live(); } }
      else { var c = FK.color.hexRGB(pal[S.role]), idx = { r: 0, g: 1, b: 2 }[w], n = Math.max(0, Math.min(255, parseInt(t.value, 10) || 0)); c[idx] = n; pal[S.role] = FK.color.rgbHex(c[0], c[1], c[2]); live(); }
      return;
    }
    if (t.hasAttribute('data-seek')) { M.seek = +t.value; S.playing = false; M.pause(); M.redraw(); t.nextElementSibling.textContent = (+t.value).toFixed(2) + ' 秒'; $$('.ph0', panel).forEach(function (p) { p.style.left = (+t.value / S.cfg.anim.L * 100) + '%'; }); return; }
    if (t.getAttribute('data-lib') === 'q') { S.lib.q = t.value; S.lib.limit = 60; clearTimeout(S._qt); S._qt = setTimeout(function () { var pos = t.selectionStart; renderPanel(true); var n = $('[data-lib=q]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (er) {} } }, 280); }
  });
  panel.addEventListener('change', function (e) {
    var t = e.target;
    if ((t.getAttribute('data-k') && t.type !== 'checkbox' && t.type !== 'color') || t.hasAttribute('data-col') || t.hasAttribute('data-hex')) {
      var k = t.getAttribute('data-k') || '';
      apply({ panel: /^(pal\.grad|anim\.L)$/.test(k) || t.hasAttribute('data-hex') || t.hasAttribute('data-col') });
    }
  });
  // 時間軸色條
  var tdrag = null;
  panel.addEventListener('pointerdown', function (e) {
    var bar = e.target.closest && e.target.closest('[data-bar]'); if (!bar) return;
    var trk = bar.parentNode, r = trk.getBoundingClientRect(), key = bar.getAttribute('data-bar'), o = get(S.cfg, key), L = S.cfg.anim.L;
    tdrag = { key: key, rz: !!e.target.closest('.rz'), x0: e.clientX, w: r.width, d0: o.delay % L, u0: o.dur == null ? L : Math.min(L, o.dur), bar: bar, L: L };
    bar.setPointerCapture(e.pointerId); e.preventDefault();
  });
  panel.addEventListener('pointermove', function (e) {
    if (!tdrag) return;
    var dt = (e.clientX - tdrag.x0) / tdrag.w * tdrag.L, o = get(S.cfg, tdrag.key), L = tdrag.L;
    if (tdrag.rz) { o.dur = Math.max(0.2, Math.min(L, Math.round((tdrag.u0 + dt) * 20) / 20)); if (o.dur >= L - 0.04) o.dur = null; }
    else o.delay = Math.max(0, Math.min(L - 0.05, Math.round((tdrag.d0 + dt) * 20) / 20));
    tdrag.bar.style.left = ((o.delay % L) / L * 100) + '%'; tdrag.bar.style.width = ((o.dur == null ? L : o.dur) / L * 100) + '%';
    live();
  });
  panel.addEventListener('pointerup', function () { if (tdrag) { tdrag = null; apply(); } });

  // ---------------------------------------------------------------- 啟動
  function boot() {
    renderTabs();
    var L = FK.library();
    var pick = L.filter(function (c) { return c.rarity === 'SSR'; })[3] || L[0];
    S.cfg = FK.normalize(clone(pick)); S.from = { lib: pick.src };
    var sess = null; try { sess = JSON.parse(localStorage.getItem('yowen_session') || 'null'); } catch (e) { sess = null; }
    if (sess && sess.nick) S.me.name = sess.nick;
    S.avSrc = placeholderAvatar(S.me.name);
    startMount(); pushHist(); title(); renderPanel();
    Promise.all([FK.db.get('designs'), FK.db.get('favs'), FK.db.get('recent'), FK.db.get('prefs')].map(function (p) { return p.catch(function () { return null; }); })).then(function (r) {
      S.designs = Array.isArray(r[0]) ? r[0] : []; S.favs = Array.isArray(r[1]) ? r[1] : []; S.recent = Array.isArray(r[2]) ? r[2] : [];
      var pr = r[3] || {}; if (pr.bg && pr.bg !== 'dark') { S.bg = pr.bg; $('#stage').className = 'stage ' + S.bg; } if (pr.av) S._wantAv = pr.av;
      // 從主畫面或設定直接打開時，延續上次編輯的作品
      var lastId = null; try { lastId = sessionStorage.getItem('frames.open'); } catch (e) { lastId = null; }
      var d = lastId && S.designs.filter(function (x) { return x.id === lastId; })[0];
      if (d) load(d.cfg, null, d.id);
      title(); if (S.tab === 'lib') renderPanel(true);
    });
    if (W && W.live) {
      W.api('/api/home/summary?view=avatar').then(function (d) { var u = d && d.user; if (!u) return; if (u.nickname || u.name) S.me.name = u.nickname || u.name; if (okImg(u.avatar)) S.me.av = okImg(u.avatar); setAvatar(S._wantAv && S._wantAv !== 'up' ? S._wantAv : 'me'); }).catch(function () {});
      W.api('/api/characters?view=frames').then(function (list) { S.chars = (Array.isArray(list) ? list : []).filter(function (c) { return c && c.id && c.name; }).slice(0, 12); if (S._wantAv && S._wantAv.indexOf('c:') === 0) setAvatar(S._wantAv); }).catch(function () {});
    }
    hint('點裝飾可以選取、拖曳；右上角的把手可以縮放旋轉');
  }
  FK.seriesData = FK.seriesData || function () { return null; };
  boot();
  window.addEventListener('pagehide', function () { try { if (S.designId) sessionStorage.setItem('frames.open', S.designId); } catch (e) {} });
})();
