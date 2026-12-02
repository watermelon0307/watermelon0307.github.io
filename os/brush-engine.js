/* 餘溫筆刷引擎（畫室、商城預覽共用）
 *
 * WarmthBrush.LIST                         筆刷清單（免費三支＋商城四支）
 * WarmthBrush.paper(ctx, w, h, kind, dpr)  鋪紙（奶油、藕紫、夜色），帶紙紋
 * WarmthBrush.stroke(ctx, id, a, b, st)    從 a 畫到 b（裝置像素）。st：{ color, size（CSS px）, dpr, rnd, lw }
 * WarmthBrush.layered(id)                  這支筆要先畫在暫存層、整筆畫完再疊上去（馬克筆：同一筆不會自己疊深）
 * WarmthBrush.replay(ctx, s, w, h, dpr)    重畫一筆存下來的筆畫（s.pts 是 0～1 的座標，換螢幕大小也對得上）
 * WarmthBrush.swatch(canvas, id, color)    在小畫布上畫一筆示範
 * WarmthBrush.rng(seed)                    可重現的亂數（同一筆每次重畫都一樣）
 */
(function () {
  'use strict';
  if (window.WarmthBrush) return;
  // 免費：圓頭筆、鉛筆素描、馬克筆、蠟筆、噴槍（＋橡皮擦）；商城：粉彩 ¥6、奶油水彩 ¥8、星塵光筆 ¥10、厚塗油彩 ¥12
  var LIST = [
    { id: 'round', name: '圓頭筆', en: 'Round', free: true, desc: '乾淨俐落的線條' },
    { id: 'pencil', name: '鉛筆素描', en: 'Graphite', free: true, desc: '石墨顆粒、吃進紙紋' },
    { id: 'marker', name: '馬克筆', en: 'Marker', free: true, desc: '半透明，和別的筆畫疊色會變深' },
    { id: 'crayon', name: '蠟筆', en: 'Wax Crayon', free: true, desc: '蠟質的顆粒，會卡在紙紋裡' },
    { id: 'airbrush', name: '噴槍', en: 'Airbrush', free: true, desc: '柔柔的霧，停久一點顏色會疊厚' },
    { id: 'eraser', name: '橡皮擦', en: 'Eraser', free: true, desc: '只擦墨色，不會擦到紙' },
    { id: 'pastel', name: '粉彩', en: 'Soft Pastel', sku: 'brush-pastel', price: 6, desc: '粉粉的顏料、邊緣會落下細粉' },
    { id: 'butter', name: '奶油水彩', en: 'Butter Watercolor', sku: 'brush-butter', price: 8, desc: '柔和混色・濕邊擴散・紙張紋理' },
    { id: 'glow', name: '星塵光筆', en: 'Stardust', sku: 'brush-glow', price: 10, desc: '會發光的筆，夜色紙上最好看' },
    { id: 'oil', name: '厚塗油彩', en: 'Impasto', sku: 'brush-oil', price: 12, desc: '鬃毛筆觸、顏料的厚度與反光' }
  ];
  var BY = {}; LIST.forEach(function (b) { BY[b.id] = b; });
  var PAPERS = { cream: '#F4EFE4', lilac: '#ECE7F3', night: '#141A2A' };

  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function rgb(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')); var n = m ? parseInt(m[1], 16) : 0x333333;
    return { r: n >> 16 & 255, g: n >> 8 & 255, b: n & 255 };
  }
  function hsl(c) {
    var r = c.r / 255, g = c.g / 255, b = c.b / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0, d = mx - mn;
    if (d) { s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
    return { h: h, s: s * 100, l: l * 100 };
  }
  function rgba(c, a) { return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + a + ')'; }
  function shade(c, k) { var f = function (v) { return Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))); }; return { r: f(c.r), g: f(c.g), b: f(c.b) }; }

  function paper(ctx, w, h, kind, dpr) {
    var col = PAPERS[kind] || PAPERS.cream, dark = kind === 'night', r = rng(7);
    ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = col; ctx.fillRect(0, 0, w, h);
    var n = Math.round(w * h / (900 * dpr * dpr) * 3), s = 1.3 * dpr;
    for (var i = 0; i < n; i++) { ctx.fillStyle = dark ? 'rgba(255,255,255,' + r() * 0.04 + ')' : 'rgba(60,45,20,' + r() * 0.045 + ')'; ctx.fillRect(r() * w, r() * h, s, s); }
    // 紙纖維：幾條很淡的長纖維
    ctx.strokeStyle = dark ? 'rgba(255,255,255,.025)' : 'rgba(90,70,40,.035)'; ctx.lineWidth = 0.8 * dpr;
    for (var j = 0; j < n / 60; j++) { var x = r() * w, y = r() * h, a = r() * Math.PI; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 30 * dpr, y + Math.sin(a) * 30 * dpr); ctx.stroke(); }
    ctx.restore();
  }

  // 粗細：有筆壓用筆壓，沒有就看速度（慢＝粗）；跟上一段平滑過渡
  function widthOf(a, b, st) {
    var d = Math.hypot(b.x - a.x, b.y - a.y) / st.dpr, v = d / Math.max(1, b.t - a.t);
    var w = b.pr > 0 ? 0.25 + b.pr * 1.25 : Math.max(0.42, Math.min(1.3, 1.25 - v * 0.2));
    st.lw = st.lw == null ? w : st.lw + (w - st.lw) * 0.35;
    return st.lw;
  }
  function stroke(ctx, id, a, b, st) {
    var c = rgb(st.color), dpr = st.dpr || 1, size = (st.size || 8) * dpr, rnd = st.rnd || Math.random, w = widthOf(a, b, st);
    var d = Math.hypot(b.x - a.x, b.y - a.y), i, t, px, py, k;
    ctx.save();
    if (id === 'round' || id === 'eraser' || id === 'marker') {
      ctx.globalCompositeOperation = id === 'eraser' ? 'destination-out' : 'source-over';
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = id === 'eraser' ? '#000' : rgba(c, 1);
      ctx.lineWidth = id === 'eraser' ? size * 1.8 : id === 'marker' ? size * 1.5 : size * w;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    } else if (id === 'pencil') {
      ctx.globalCompositeOperation = 'source-over';
      var steps = Math.max(1, Math.ceil(d / (1.6 * dpr))), spread = size * 0.45 * w, dots = Math.max(2, Math.round(size / dpr / 2.5));
      for (i = 0; i <= steps; i++) {
        t = i / steps; px = a.x + (b.x - a.x) * t; py = a.y + (b.y - a.y) * t;
        for (k = 0; k < dots; k++) { ctx.fillStyle = rgba(c, 0.12 + rnd() * 0.26); ctx.fillRect(px + (rnd() - 0.5) * spread, py + (rnd() - 0.5) * spread, 1.1 * dpr, 1.1 * dpr); }
      }
    } else if (id === 'crayon' || id === 'pastel') {
      // 蠟筆／粉彩：紙紋凸起的地方才沾得到顏色（用位置算的紋理，同一個地方每一筆都一樣，像真的紙）
      ctx.globalCompositeOperation = 'source-over';
      var soft = id === 'pastel', stepsC = Math.max(1, Math.ceil(d / (1.4 * dpr))), halfC = size * (soft ? 0.95 : 0.6) * w, cell = 1.6 * dpr;
      var nC = Math.max(4, Math.round(halfC / dpr * (soft ? 2.2 : 2.6)));
      for (i = 0; i <= stepsC; i++) {
        t = i / stepsC; px = a.x + (b.x - a.x) * t; py = a.y + (b.y - a.y) * t;
        for (k = 0; k < nC; k++) {
          var rx = (rnd() * 2 - 1) * halfC, ry = (rnd() * 2 - 1) * halfC;
          if (rx * rx + ry * ry > halfC * halfC) continue;
          var qx = px + rx, qy = py + ry, gx = Math.floor(qx / cell), gy = Math.floor(qy / cell);
          var tooth = ((Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453) % 1 + 1) % 1;      // 紙紋：0～1，固定在這個位置
          if (tooth < (soft ? 0.18 : 0.34)) continue;
          ctx.fillStyle = rgba(c, soft ? 0.16 + rnd() * 0.2 : 0.55 + rnd() * 0.35);
          ctx.fillRect(gx * cell, gy * cell, cell, cell);
        }
        if (soft && rnd() < 0.5) {                                                // 粉彩：邊緣落下的細粉
          var fa = rnd() * Math.PI * 2, fr = halfC * (1 + rnd() * 0.6);
          ctx.fillStyle = rgba(c, 0.1 + rnd() * 0.15); ctx.fillRect(px + Math.cos(fa) * fr, py + Math.sin(fa) * fr, 1.2 * dpr, 1.2 * dpr);
        }
      }
    } else if (id === 'airbrush') {
      // 噴槍：一層一層很淡的霧，停在同一個地方顏色會慢慢疊厚，外圍有細細的噴點
      ctx.globalCompositeOperation = 'source-over';
      var stepsA = Math.max(1, Math.ceil(d / (3 * dpr))), ra = size * 1.6, dwell = Math.min(3, Math.max(1, (b.t - a.t) / 40));
      for (i = 0; i <= stepsA; i++) {
        t = i / stepsA; px = a.x + (b.x - a.x) * t; py = a.y + (b.y - a.y) * t;
        var gA = ctx.createRadialGradient(px, py, 0, px, py, ra);
        gA.addColorStop(0, rgba(c, 0.05 * dwell)); gA.addColorStop(0.55, rgba(c, 0.025 * dwell)); gA.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = gA; ctx.beginPath(); ctx.arc(px, py, ra, 0, Math.PI * 2); ctx.fill();
        for (k = 0; k < 3; k++) { var sa2 = rnd() * Math.PI * 2, sr = ra * Math.sqrt(rnd()); ctx.fillStyle = rgba(c, 0.18 + rnd() * 0.25); ctx.fillRect(px + Math.cos(sa2) * sr, py + Math.sin(sa2) * sr, 0.9 * dpr, 0.9 * dpr); }
      }
    } else if (id === 'butter') {
      ctx.globalCompositeOperation = 'multiply';
      var hs = hsl(c), steps2 = Math.max(1, Math.ceil(d / (2.2 * dpr)));
      for (i = 0; i <= steps2; i++) {
        t = i / steps2; px = a.x + (b.x - a.x) * t; py = a.y + (b.y - a.y) * t;
        st.hue = (st.hue || 0) + (rnd() - 0.5) * 1.6; st.hue = Math.max(-14, Math.min(14, st.hue));
        var rr = size * 1.25 * w * (0.9 + rnd() * 0.2), col = 'hsla(' + (hs.h + st.hue).toFixed(1) + ',' + Math.min(90, hs.s + 6).toFixed(1) + '%,' + Math.min(86, hs.l + 12).toFixed(1) + '%,';
        var g = ctx.createRadialGradient(px, py, 0, px, py, rr);
        g.addColorStop(0, col + '0.045)'); g.addColorStop(0.78, col + '0.07)'); g.addColorStop(1, col + '0.12)');   // 邊緣比較深：濕邊
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, rr, 0, Math.PI * 2); ctx.fill();
      }
    } else if (id === 'glow') {
      ctx.globalCompositeOperation = 'lighter';
      var core = shade(c, 0.55), steps3 = Math.max(1, Math.ceil(d / (2 * dpr)));
      for (i = 0; i <= steps3; i++) {
        t = i / steps3; px = a.x + (b.x - a.x) * t; py = a.y + (b.y - a.y) * t;
        var r2 = size * 0.75 * w, g2 = ctx.createRadialGradient(px, py, 0, px, py, r2);
        g2.addColorStop(0, rgba(core, 0.32)); g2.addColorStop(0.45, rgba(c, 0.12)); g2.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(px, py, r2, 0, Math.PI * 2); ctx.fill();
        if (rnd() < 0.07) { ctx.fillStyle = 'rgba(255,255,255,.9)'; var sx = px + (rnd() - 0.5) * size * 3, sy = py + (rnd() - 0.5) * size * 3, ss = (0.8 + rnd() * 1.4) * dpr; ctx.fillRect(sx - ss / 2, sy - ss / 2, ss, ss); }
      }
    } else if (id === 'oil') {
      // 厚塗：先壓出一層有厚度的顏料（柔邊的底），再刷上鬃毛的紋路；一側反光、一側陰影；越畫顏料越少，筆尾會乾擦
      ctx.globalCompositeOperation = 'source-over';
      var dk = shade(c, -0.35), lt = shade(c, 0.42), ang = Math.atan2(b.y - a.y, b.x - a.x), ca = Math.cos(ang), sa = Math.sin(ang), nx = -sa, ny = ca;
      var steps4 = Math.max(1, Math.ceil(d / (1.6 * dpr))), half = size * 0.8 * w;
      st.load = st.load == null ? 1 : st.load;
      st.drift = st.drift || 0;
      for (i = 0; i <= steps4; i++) {
        t = i / steps4; px = a.x + (b.x - a.x) * t; py = a.y + (b.y - a.y) * t;
        st.load = Math.max(0.3, st.load - d / steps4 / (1100 * dpr));
        st.drift = Math.max(-0.25, Math.min(0.25, st.drift + (rnd() - 0.5) * 0.08));
        var L = st.load, hw = half * (0.92 + st.drift * 0.3);
        // 底：一顆扁的顏料
        ctx.fillStyle = rgba(c, 0.4 * L + 0.1);
        ctx.setTransform(ca, sa, -sa, ca, px, py); ctx.beginPath(); ctx.ellipse(0, 0, Math.max(1, 2.6 * dpr), hw, 0, 0, Math.PI * 2); ctx.fill();
        // 鬃毛紋：亮、暗交錯的細刷痕
        for (k = 0; k < 4; k++) {
          var o = (rnd() * 2 - 1) * hw * 0.9, dark = rnd() < 0.5, len = (2 + rnd() * 3) * dpr;
          if (rnd() > L + 0.15) continue;
          ctx.fillStyle = rgba(dark ? dk : lt, (dark ? 0.3 : 0.26) * (0.5 + L * 0.5));
          ctx.fillRect(-len / 2, o - 0.45 * dpr, len, 0.9 * dpr);
        }
        // 一側反光、一側陰影（顏料的厚度）
        if (rnd() < 0.7) { ctx.fillStyle = rgba({ r: 255, g: 250, b: 236 }, 0.22 * L); ctx.fillRect(-1.2 * dpr, -hw * 0.82, 2.4 * dpr, 0.9 * dpr); }
        if (rnd() < 0.7) { ctx.fillStyle = rgba(dk, 0.22 * L); ctx.fillRect(-1.2 * dpr, hw * 0.78, 2.4 * dpr, 1.1 * dpr); }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
    }
    ctx.restore();
  }
  function layered(id) { return id === 'marker'; }
  function replay(ctx, s, w, h, dpr, tmp) {
    var pts = s.pts || []; if (!pts.length) return;
    var st = { color: s.c, size: s.s, dpr: dpr, rnd: rng(s.seed) }, target = ctx, layer = null;
    if (layered(s.b)) {
      layer = tmp || document.createElement('canvas'); layer.width = w; layer.height = h;
      target = layer.getContext('2d'); target.clearRect(0, 0, w, h);
    }
    var P = function (p) { return { x: p[0] * w, y: p[1] * h, t: p[2], pr: p[3] || 0 }; }, prev = P(pts[0]);
    stroke(target, s.b, prev, { x: prev.x + 0.01, y: prev.y + 0.01, t: prev.t + 16, pr: prev.pr }, st);   // 點一下也有一點
    for (var i = 1; i < pts.length; i++) { var cur = P(pts[i]); stroke(target, s.b, prev, cur, st); prev = cur; }
    if (layer) { ctx.save(); ctx.globalAlpha = 0.48; ctx.drawImage(layer, 0, 0); ctx.restore(); }
  }
  function swatch(cv, id, color, paperKind) {
    var dpr = Math.min(2, window.devicePixelRatio || 1), cw = cv.clientWidth || cv.width, ch = cv.clientHeight || cv.height;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    var x = cv.getContext('2d');
    if (paperKind) paper(x, cv.width, cv.height, paperKind, dpr); else x.clearRect(0, 0, cv.width, cv.height);
    var pts = [], n = 26;
    for (var i = 0; i <= n; i++) { var t = i / n; pts.push([0.1 + t * 0.8, 0.55 - Math.sin(t * Math.PI * 1.6) * 0.22, i * 14, 0]); }
    replay(x, { b: id === 'eraser' ? 'round' : id, c: id === 'eraser' ? '#C9CED8' : color, s: Math.max(3, ch / 7), seed: 11, pts: pts }, cv.width, cv.height, dpr);
  }
  window.WarmthBrush = { LIST: LIST, BY: BY, PAPERS: PAPERS, paper: paper, stroke: stroke, layered: layered, replay: replay, swatch: swatch, rng: rng };
})();
