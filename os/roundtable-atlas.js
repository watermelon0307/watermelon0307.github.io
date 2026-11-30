/* ROUND TABLE · Thought Atlas 思想關聯圖
   把觀點畫成可拖曳、可縮放的節點圖（SVG）。中心是會議主題；每個觀點連到它「相關」的觀點（沒有就連到主題）。
   ● 支持 support　● 延伸 extend　┄ 待討論 open
   RTAtlas.create(el, { topic, onSelect(point|null), onMove(), embedded, minK }) → { set(points), select(id), fit(), zoom(f), destroy() }
   embedded：嵌在可捲動的頁面裡（上下劃過讓頁面捲動、⌘／Ctrl＋滾輪才縮放、圖例由呼叫端放在地圖外）
   位置寫回 point.x／point.y（呼叫端負責存檔），新觀點用 500ms 浮現。 */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var TYPE_ZH = { support: '支持', extend: '延伸', open: '待討論' };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }
  function lines(t, per, max) {
    var s = String(t || '').replace(/\s+/g, ' ').trim(), out = [];
    var arr = Array.from ? Array.from(s) : s.split('');
    for (var i = 0; i < arr.length && out.length < max; i += per) out.push(arr.slice(i, i + per).join(''));
    if (arr.length > per * max) out[max - 1] = out[max - 1].slice(0, per - 1) + '…';
    return out;
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function legendHtml() { return '<div class="rt-atlas-legend" aria-hidden="true"><span><i class="lg-s"></i>支持</span><span><i class="lg-e"></i>延伸</span><span><i class="lg-o"></i>待討論</span></div>'; }

  function create(host, opts) {
    opts = opts || {};
    var REDUCE = false; try { REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches || !!opts.calm; } catch (e) { REDUCE = !!opts.calm; }
    var EMB = !!opts.embedded;   // 嵌在可捲動的頁面裡（會議成果檔案）：不搶頁面捲動，圖例由呼叫端放在地圖外
    var MIN_K = opts.minK || 0.72, RES_B = EMB ? 6 : 40;   // RES_B：底部留給圖例的高度，節點不會被圖例壓到
    var wrap = document.createElement('div');
    wrap.className = 'rt-atlas' + (EMB ? ' embedded' : '');
    wrap.setAttribute('data-no-press', '');
    wrap.innerHTML =
      '<svg class="rt-atlas-svg" xmlns="' + NS + '" role="img" aria-label="思想關聯圖">' +
        '<defs><radialGradient id="rtaGlow"><stop offset="0" stop-color="#CBD6E4" stop-opacity=".32"/><stop offset=".45" stop-color="#A9BDD8" stop-opacity=".1"/><stop offset="1" stop-color="#A9BDD8" stop-opacity="0"/></radialGradient></defs>' +
        '<g class="rta-cam"><g class="rta-rings"></g><g class="rta-edges"></g><g class="rta-nodes"></g></g>' +
      '</svg>' +
      (EMB ? '' : legendHtml()) +
      '<div class="rt-atlas-zoom"><button type="button" data-z="in" aria-label="放大"><svg viewBox="0 0 24 24"><path d="M12 6v12M6 12h12"/></svg></button><button type="button" data-z="out" aria-label="縮小"><svg viewBox="0 0 24 24"><path d="M6 12h12"/></svg></button><button type="button" data-z="fit" aria-label="全部顯示"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button></div>' +
      '<p class="rt-atlas-empty" hidden>觀點會在討論中慢慢浮現。</p>';
    host.appendChild(wrap);
    var svg = wrap.querySelector('svg'), cam = wrap.querySelector('.rta-cam'), gE = wrap.querySelector('.rta-edges'), gN = wrap.querySelector('.rta-nodes'), gR = wrap.querySelector('.rta-rings');
    var empty = wrap.querySelector('.rt-atlas-empty');
    var W = 390, H = 400, k = 1, tx = 0, ty = 0, pts = [], byId = {}, known = {}, sel = null, first = true, userCam = false;

    function size() {
      W = wrap.offsetWidth || 390; H = wrap.offsetHeight || 400;
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    }
    // 標籤反向補償縮放：拉遠看全圖時（k＜1）字不跟著縮到看不清，最多補到 0.8 倍；放大時維持原本字級
    function apply() { cam.setAttribute('transform', 'translate(' + tx.toFixed(1) + ',' + ty.toFixed(1) + ') scale(' + k.toFixed(3) + ')'); wrap.style.setProperty('--lk', Math.max(0.8, Math.min(1, k)).toFixed(3)); }
    function rings() {
      gR.innerHTML = [90, 180, 270].map(function (r, i) { return '<circle r="' + r + '" class="rta-ring" style="opacity:' + (0.5 - i * 0.13) + '"/>'; }).join('');
    }

    // ---------- 版面：簡單的力導向，舊節點幾乎不動，新節點找位置 ----------
    function relOf(p) { return (p.rel || []).filter(function (r) { return byId[r] && r !== p.id; }); }
    function place(p, i) {
      var rel = relOf(p), a = hash(p.id) * Math.PI * 2;
      if (rel.length && byId[rel[0]].x != null) { var q = byId[rel[0]]; p.x = q.x + Math.cos(a) * 96; p.y = q.y + Math.sin(a) * 96; }
      else { var ga = i * 2.39996; p.x = Math.cos(ga) * (140 + (i % 3) * 18); p.y = Math.sin(ga) * (120 + (i % 3) * 16); }
    }
    // 每個節點連同標籤大約佔 LW×LH（點在上、兩行字在下），互相推開到不重疊為止
    var LW = 124, LH = 54;   // 標籤拉遠時會補償放大，間距也預留得寬一點
    function layout(fresh) {
      var nodes = pts.slice(), n = nodes.length;
      if (!n) return;
      var mob = nodes.map(function (p) { return p.pinned ? 0 : fresh[p.id] ? 1 : 0.35; });
      if (!nodes.some(function (p) { return fresh[p.id]; })) return;
      var links = [];
      nodes.forEach(function (p, i) {
        var rel = relOf(p);
        if (!rel.length) links.push([i, -1]);
        rel.forEach(function (r) { for (var j = 0; j < n; j++) if (nodes[j].id === r) links.push([i, j]); });
      });
      var IT = 260;
      for (var it = 0; it < IT; it++) {
        var al = 1 - it / IT;
        for (var a = 0; a < n; a++) {
          var A = nodes[a];
          // 主題（中心）和它的標籤是一塊 150×120 的空地
          var rx = Math.abs(A.x), ry = A.y - 22;
          if (rx < 130 && Math.abs(ry) < 76) {
            var px0 = 130 - rx, py0 = 76 - Math.abs(ry);
            if (px0 < py0 * 1.3) A.x += (A.x >= 0 ? 1 : -1) * px0 * 0.3 * mob[a]; else A.y += (ry >= 0 ? 1 : -1) * py0 * 0.3 * mob[a];
          }
          for (var b = a + 1; b < n; b++) {
            var B = nodes[b], dx = B.x - A.x, dy = B.y - A.y, d2 = dx * dx + dy * dy || 1, d = Math.sqrt(d2);
            var f = Math.min(10, 9000 / d2) * al, ux = dx / d, uy = dy / d;
            A.x -= ux * f * mob[a]; A.y -= uy * f * mob[a]; B.x += ux * f * mob[b]; B.y += uy * f * mob[b];
            var ox = LW - Math.abs(dx), oy = LH - Math.abs(dy);
            if (ox > 0 && oy > 0) {
              var ma = mob[a], mb = mob[b], tot = ma + mb || 1;
              if (ox < oy * 1.5) { var sx = (dx >= 0 ? 1 : -1) * ox * 0.5; A.x -= sx * ma / tot; B.x += sx * mb / tot; }
              else { var sy = (dy >= 0 ? 1 : -1) * oy * 0.5; A.y -= sy * ma / tot; B.y += sy * mb / tot; }
            }
          }
        }
        links.forEach(function (l) {
          var A = nodes[l[0]], B = l[1] < 0 ? { x: 0, y: 0 } : nodes[l[1]], L = l[1] < 0 ? 170 : 118;
          var dx = B.x - A.x, dy = B.y - A.y, d = Math.sqrt(dx * dx + dy * dy) || 1, f = (d - L) / d * 0.07 * al;
          A.x += dx * f * mob[l[0]]; A.y += dy * f * mob[l[0]];
          if (l[1] >= 0) { B.x -= dx * f * mob[l[1]]; B.y -= dy * f * mob[l[1]]; }
        });
        // 手機是直的：往中線收得多一點、上下收得少一點，整張圖會長成直的
        nodes.forEach(function (p, i) { p.x -= p.x * 0.014 * al * mob[i]; p.y -= p.y * 0.004 * al * mob[i]; });
      }
      nodes.forEach(function (p) { p.x = Math.round(p.x); p.y = Math.round(p.y); });
    }

    // ---------- 繪製 ----------
    function edgePath(a, b) {
      var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y;
      var c = 0.14, cx = mx - dy * c, cy = my + dx * c;
      return 'M' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) + 'Q' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ' ' + b.x.toFixed(1) + ' ' + b.y.toFixed(1);
    }
    function draw(fresh) {
      fresh = fresh || {};
      var deg = {};
      pts.forEach(function (p) { relOf(p).forEach(function (r) { deg[r] = (deg[r] || 0) + 1; deg[p.id] = (deg[p.id] || 0) + 1; }); });
      var eh = '';
      pts.forEach(function (p) {
        var rel = relOf(p), tos = rel.length ? rel.map(function (r) { return byId[r]; }) : [{ x: 0, y: 0, id: '__root' }];
        tos.forEach(function (q) {
          var on = sel && (sel === p.id || sel === q.id);
          eh += '<path class="rta-e t-' + esc(p.type) + (fresh[p.id] && !REDUCE ? ' is-new' : '') + (on ? ' on' : '') + '" d="' + edgePath(q, p) + '"' + (p.type === 'open' ? '' : ' pathLength="1"') + '/>';
        });
      });
      gE.innerHTML = eh;
      // 行距用 em：標籤字級跟著縮放補償時，行與行之間也一起撐開，不會疊在一起
      var nh = '<g class="rta-n rta-root" transform="translate(0,0)"><circle r="64" fill="url(#rtaGlow)"/><circle class="rta-orbit" r="24"/><circle class="rta-core" r="9"/>' +
        lines(opts.topic || '', 9, 3).map(function (l, i) { return '<text class="rta-root-lb" y="28" dy="' + (1.25 + i * 1.22).toFixed(2) + 'em">' + esc(l) + '</text>'; }).join('') + '</g>';
      pts.forEach(function (p) {
        var r = 5.5 + Math.min(4, deg[p.id] || 0) * 0.9, ls = lines(p.text, 9, 2);
        nh += '<g class="rta-n t-' + esc(p.type) + (sel === p.id ? ' sel' : '') + '" data-id="' + esc(p.id) + '" transform="translate(' + p.x + ',' + p.y + ')" role="button" aria-label="' + esc((TYPE_ZH[p.type] || '') + '：' + p.text) + '">' +
          '<g class="rta-in' + (fresh[p.id] && !REDUCE ? ' is-new' : '') + '"><circle class="rta-hit" r="26"/><circle class="rta-halo" r="' + (r + 9) + '"/><circle class="rta-dot" r="' + r.toFixed(1) + '"/>' +
          ls.map(function (l, i) { return '<text class="rta-lb" y="' + (r + 4).toFixed(1) + '" dy="' + (1.05 + i * 1.27).toFixed(2) + 'em">' + esc(l) + '</text>'; }).join('') + '</g></g>';
      });
      gN.innerHTML = nh;
      svg.classList.toggle('has-sel', !!sel);
      empty.hidden = pts.length > 0;
    }

    function fit(animate) {
      size();
      var xs = [0], ys = [0];
      pts.forEach(function (p) { xs.push(p.x); ys.push(p.y); });
      var x0 = Math.min.apply(null, xs) - 72, x1 = Math.max.apply(null, xs) + 72, y0 = Math.min.apply(null, ys) - 46, y1 = Math.max.apply(null, ys) + 64, HH = H - RES_B;
      k = clamp(Math.min(W / (x1 - x0), HH / (y1 - y0)), MIN_K, 1.25);
      tx = W / 2 - (x0 + x1) / 2 * k; ty = HH / 2 - (y0 + y1) / 2 * k;
      if (animate && !REDUCE) { cam.style.transition = 'transform .45s cubic-bezier(.22,1,.36,1)'; setTimeout(function () { cam.style.transition = ''; }, 480); }
      apply();
    }

    // ---------- 手勢：拖曳畫布、雙指縮放、滾輪、拖節點、點節點 ----------
    var ptr = new Map(), mode = null, dragId = null, moved = 0, pinch = null, last = null;
    function local(e) { var r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left) * (W / (r.width || W)), y: (e.clientY - r.top) * (H / (r.height || H)) }; }
    function world(pt) { return { x: (pt.x - tx) / k, y: (pt.y - ty) / k }; }
    function zoomAt(f, cx, cy) {
      var nk = clamp(k * f, 0.35, 2.6); f = nk / k;
      tx = cx - (cx - tx) * f; ty = cy - (cy - ty) * f; k = nk; apply();
    }
    svg.addEventListener('pointerdown', function (e) {
      try { svg.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
      ptr.set(e.pointerId, local(e));
      if (ptr.size === 2) {
        var a = Array.from(ptr.values());
        pinch = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, k: k, mx: (a[0].x + a[1].x) / 2, my: (a[0].y + a[1].y) / 2, tx: tx, ty: ty };
        mode = 'pinch'; return;
      }
      var n = e.target.closest && e.target.closest('.rta-n[data-id]');
      mode = n ? 'node' : 'pan'; dragId = n ? n.getAttribute('data-id') : null; moved = 0; last = local(e);
    });
    svg.addEventListener('pointermove', function (e) {
      if (!ptr.has(e.pointerId)) return;
      var p = local(e); ptr.set(e.pointerId, p);
      if (mode === 'pinch' && ptr.size >= 2) {
        var a = Array.from(ptr.values()), d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, mx = (a[0].x + a[1].x) / 2, my = (a[0].y + a[1].y) / 2;
        var nk = clamp(pinch.k * d / pinch.d, 0.35, 2.6), f = nk / pinch.k;
        k = nk; tx = mx - (pinch.mx - pinch.tx) * f; ty = my - (pinch.my - pinch.ty) * f; userCam = true; apply(); return;
      }
      if (!last) return;
      var dx = p.x - last.x, dy = p.y - last.y; moved += Math.abs(dx) + Math.abs(dy); last = p;
      if (mode === 'pan') { tx += dx; ty += dy; if (moved > 5) userCam = true; apply(); }
      else if (mode === 'node' && moved > 5 && byId[dragId]) {
        var w = world(p), q = byId[dragId]; q.x = Math.round(w.x); q.y = Math.round(w.y); q.pinned = true;
        var g = gN.querySelector('.rta-n[data-id="' + dragId.replace(/"/g, '') + '"]'); if (g) g.setAttribute('transform', 'translate(' + q.x + ',' + q.y + ')');
        var keep = sel; draw(); sel = keep;
      }
    });
    function up(e) {
      if (!ptr.has(e.pointerId)) return;
      ptr.delete(e.pointerId);
      if (mode === 'pinch') { if (ptr.size === 0) mode = null; else { mode = 'pan'; last = Array.from(ptr.values())[0]; moved = 99; } return; }
      if (e.type === 'pointercancel') { mode = null; dragId = null; last = null; return; }   // 瀏覽器接手捲動頁面：不當成點擊
      if (mode === 'node') { if (moved <= 5) select(dragId, true); else if (opts.onMove) opts.onMove(); }
      else if (mode === 'pan' && moved <= 5) select(null, true);
      mode = null; dragId = null; last = null;
    }
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    // 滾輪：獨立的地圖畫面直接縮放；嵌在頁面裡時只有按住 ⌘／Ctrl（或觸控板雙指縮放）才縮放，其他時候讓頁面照常捲動
    svg.addEventListener('wheel', function (e) { if (EMB && !e.ctrlKey && !e.metaKey) return; e.preventDefault(); var p = local(e); userCam = true; zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, p.x, p.y); }, { passive: false });
    wrap.querySelector('.rt-atlas-zoom').addEventListener('click', function (e) {
      var b = e.target.closest('[data-z]'); if (!b) return;
      var z = b.getAttribute('data-z');
      if (z === 'fit') { userCam = false; fit(true); } else { userCam = true; zoomAt(z === 'in' ? 1.25 : 0.8, W / 2, H / 2); }
    });

    function select(id, user) {
      sel = id && byId[id] ? id : null;
      draw();
      if (user && opts.onSelect) opts.onSelect(sel ? byId[sel] : null);
    }

    var ro = null;
    if (window.ResizeObserver) { ro = new ResizeObserver(function () { var w0 = W, h0 = H; size(); if (Math.abs(W - w0) > 2 || Math.abs(H - h0) > 2) fit(false); }); ro.observe(wrap); }

    size(); rings(); apply();
    return {
      el: wrap,
      set: function (list) {
        pts = (list || []).filter(function (p) { return p && p.id && p.text; });
        byId = {}; pts.forEach(function (p) { byId[p.id] = p; });
        var fresh = {}, i = 0;
        pts.forEach(function (p) { if (p.x == null || p.y == null) { place(p, i); fresh[p.id] = 1; } i++; });
        layout(fresh);
        var anim = {};
        if (!first) pts.forEach(function (p) { if (!known[p.id]) anim[p.id] = 1; });
        pts.forEach(function (p) { known[p.id] = 1; });
        if (sel && !byId[sel]) sel = null;
        draw(anim);
        if (first) { first = false; fit(false); }
        else if (Object.keys(anim).length && !userCam) fit(true);   // 圖長大了：使用者沒有自己移過畫面，就跟著調整到全部看得見
        return Object.keys(fresh).length > 0;
      },
      select: function (id) { select(id, false); },
      fit: function () { fit(true); },
      zoom: function (f) { zoomAt(f, W / 2, H / 2); },
      destroy: function () { if (ro) ro.disconnect(); wrap.remove(); }
    };
  }
  window.RTAtlas = { create: create, TYPE_ZH: TYPE_ZH };
})();
