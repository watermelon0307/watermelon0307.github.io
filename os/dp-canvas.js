/* 傳話遊戲・2D 畫板（os/dp-canvas.js）
 * 一般 <script>，要先載入 brush-engine.js（WarmthBrush）。window.DPCanvas。
 *
 *   var pad = DPCanvas.mount(el, opts)    在 el 裡放一塊畫板（含工具列）。opts 見 mount() 上面的說明
 *   DPCanvas.render(draw, w, h, opt)      把一張畫作 JSON 畫成一個 <canvas>（縮圖、畫冊、GIF、給 AI 看）
 *   DPCanvas.image(draw, opt)             同上，直接回 data URL（opt.type、opt.max、opt.quality）
 *   DPCanvas.pack(draw)／unpack(draw)     存檔／傳輸用的精簡格式（點座標壓成 base64）
 *
 * 畫作 JSON（v1）：{ v, bg, layers:[{ id, name, vis, op }], ops:[…] }，座標一律是 0～1（畫布固定 4:3）
 *   s  筆畫：{ t:'s', l 圖層, b 筆刷, c 顏色, s 粗細（畫布寬 1000 時的像素）, a 不透明度, seed, at 開始時間(ms), pts:[[x, y, dt, 筆壓], …] }
 *   sh 圖形：{ t:'sh', l, k:'line'|'rect'|'ellipse', c, s, a, fill, x0, y0, x1, y1, at }；k:'poly' 是多邊形，用 pts:[[x, y], …]（AI 畫的實心色塊）
 *   f  油漆桶：{ t:'f', l, x, y, c, a, tol, at }（只看這個圖層的顏色，換解析度重畫結果一樣）
 *   tf 套索移動／縮放：{ t:'tf', l, ids:[第幾個 op], m:[a, b, c, d, e, f], at }（畫的時候把這些筆畫套上變形）
 *   clr 清空圖層：{ t:'clr', l, at }（l 是 '*' 時清空全部圖層，一次復原就回來）
 *   ly 圖層操作：{ t:'ly', act:'add'|'del'|'up'|'down'|'vis'|'op', id, v, at }（圖層的增刪也能復原）
 * 復原就是拿掉最後一個 op、重做就是放回去；每個圖層每 24 個 op 存一張檢查點，復原時從最近的檢查點重畫，不用整張重畫。
 */
(function (root) {
  'use strict';
  var doc = root.document, WB = root.WarmthBrush;
  var ASPECT = 3 / 4, LOGIC = 1000, MAX_LAYERS = 8, CHK_EVERY = 24;

  // ───────── 筆刷與工具 ─────────
  // wb：交給 WarmthBrush 畫；sku：商城筆刷（買了或試用中才能用）；temp：先畫在暫存層、整筆畫完再疊（同一筆不會自己疊深）
  var BRUSHES = [
    { id: 'pencil', zh: '鉛筆', wb: 'pencil', size: 4, note: '細膩手繪線條' },
    { id: 'round', zh: '原子筆', wb: 'round', size: 5, note: '乾淨俐落、筆壓粗細' },
    { id: 'marker', zh: '馬克筆', wb: 'marker', size: 10, temp: 1, alpha: 0.5, note: '半透明，疊色變深' },
    { id: 'crayon', zh: '蠟筆', wb: 'crayon', size: 12, note: '蠟質顆粒卡在紙紋裡' },
    { id: 'airbrush', zh: '噴槍', wb: 'airbrush', size: 14, note: '柔柔的霧，停久會疊厚' },
    { id: 'hilite', zh: '螢光筆', size: 16, temp: 1, note: '半透明的高亮' },
    { id: 'pixel', zh: '像素筆', size: 10, note: '方方的像素格' },
    { id: 'pastel', zh: '粉彩', wb: 'pastel', size: 16, sku: 'brush-pastel', note: '粉粉的顏料、細粉' },
    { id: 'butter', zh: '水彩筆', wb: 'butter', size: 20, sku: 'brush-butter', note: '柔和混色、濕邊擴散' },
    { id: 'glow', zh: '星光筆', wb: 'glow', size: 12, sku: 'brush-glow', note: '會發光，夜色紙最美' },
    { id: 'oil', zh: '厚塗油彩', wb: 'oil', size: 18, sku: 'brush-oil', note: '鬃毛筆觸與反光' }
  ];
  var BY = {}; BRUSHES.forEach(function (b) { BY[b.id] = b; });
  var TOOLS = [
    { id: 'brush', zh: '筆刷', key: 'b' }, { id: 'eraser', zh: '橡皮擦', key: 'e' }, { id: 'fill', zh: '油漆桶', key: 'g' }, { id: 'picker', zh: '吸管', key: 'i' },
    { id: 'line', zh: '直線', key: 'l' }, { id: 'rect', zh: '矩形', key: 'r' }, { id: 'ellipse', zh: '圓形', key: 'o' }, { id: 'lasso', zh: '套索', key: 's' }, { id: 'hand', zh: '移動畫布', key: 'h' }
  ];
  var SWATCH = ['#2B2B33', '#6B6B78', '#FFFFFF', '#E8536B', '#F28CA6', '#F4A23C', '#F6D04D', '#FFF0B5', '#6BBF59', '#A8D8A0', '#3FA7A3', '#4D8FE0',
    '#9CC6F2', '#8A6BD6', '#C9B6F0', '#9B6B4A', '#D9B38C', '#F7E4D2', '#C0392B', '#1F4E79', '#2E7D32', '#5D4037', '#FF8A65', '#B0BEC5'];
  var PAPER = { cream: '#F7F1E6', lilac: '#EEE8F6', mint: '#E8F4EE', night: '#171C2C', white: '#FFFFFF' };

  // ───────── 小工具 ─────────
  function el(tag, cls, html) { var n = doc.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function rgbOf(hex) { var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')); var n = m ? parseInt(m[1], 16) : 0x2B2B33; return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function hexOf(r, g, b) { return '#' + [r, g, b].map(function (v) { return ('0' + clamp(Math.round(v), 0, 255).toString(16)).slice(-2); }).join('').toUpperCase(); }
  function okHex(h) { return /^#[0-9a-f]{6}$/i.test(String(h || '')); }
  function canvas(w, h) { var c = doc.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; }
  function rng(seed) { return WB ? WB.rng(seed) : Math.random; }
  function now() { return (root.performance && performance.now) ? performance.now() : Date.now(); }
  function ls(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 略過 */ } }
  function paperColor(bg) { return PAPER[bg] || (okHex(bg) ? bg : PAPER.cream); }
  function emptyDraw(bg) { return { v: 1, bg: bg || 'cream', layers: [{ id: 1, name: '圖層 1', vis: true, op: 1 }], ops: [] }; }

  // ───────── 精簡格式（存檔、傳到伺服器） ─────────
  // 每一點四個 16 位元數字：x、y（0～65535）、距離上一點的毫秒、筆壓×1000；整筆轉成 base64
  function b64(u8) { var s = ''; for (var i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return root.btoa(s); }
  function unb64(s) { var bin = root.atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function packPts(pts) {
    var a = new Uint16Array(pts.length * 4), prev = 0;
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      a[i * 4] = clamp(Math.round(p[0] * 65535), 0, 65535); a[i * 4 + 1] = clamp(Math.round(p[1] * 65535), 0, 65535);
      a[i * 4 + 2] = clamp(Math.round((p[2] || 0) - prev), 0, 65535); prev = p[2] || 0;
      a[i * 4 + 3] = clamp(Math.round((p[3] || 0) * 1000), 0, 1000);
    }
    return b64(new Uint8Array(a.buffer));
  }
  function unpackPts(s) {
    var u = unb64(s), a = new Uint16Array(u.buffer, u.byteOffset, Math.floor(u.length / 2)), out = [], t = 0;
    for (var i = 0; i + 3 < a.length; i += 4) { t += a[i + 2]; out.push([a[i] / 65535, a[i + 1] / 65535, t, a[i + 3] / 1000]); }
    return out;
  }
  function pack(d) {
    if (!d) return d;
    return { v: 1, bg: d.bg, layers: d.layers, ops: d.ops.map(function (o) { if (o.t !== 's' || typeof o.pts === 'string') return o; var c = {}; for (var k in o) c[k] = o[k]; c.pts = packPts(o.pts); return c; }) };
  }
  function unpack(d) {
    if (!d || !Array.isArray(d.ops)) return emptyDraw();
    return { v: 1, bg: d.bg || 'cream', layers: Array.isArray(d.layers) && d.layers.length ? d.layers.map(function (l) { return { id: l.id, name: l.name || '圖層', vis: l.vis !== false, op: l.op == null ? 1 : l.op }; }) : emptyDraw().layers,
      ops: d.ops.map(function (o) { if (o.t !== 's' || typeof o.pts !== 'string') return o; var c = {}; for (var k in o) c[k] = o[k]; try { c.pts = unpackPts(o.pts); } catch (e) { c.pts = []; } return c; }) };
  }

  // ───────── 圖層結構（ly op 重播出來） ─────────
  function layersAt(base, ops, upto) {
    var L = base.map(function (l) { return { id: l.id, name: l.name, vis: l.vis, op: l.op }; });
    for (var i = 0; i < upto; i++) {
      var o = ops[i]; if (o.t !== 'ly') continue;
      var k = indexOfLayer(L, o.id);
      if (o.act === 'add' && L.length < MAX_LAYERS && k < 0) L.splice(o.at2 == null ? L.length : clamp(o.at2, 0, L.length), 0, { id: o.id, name: o.v || ('圖層 ' + o.id), vis: true, op: 1 });
      else if (k < 0) continue;
      else if (o.act === 'del' && L.length > 1) L.splice(k, 1);
      else if (o.act === 'up' && k < L.length - 1) { var t = L[k]; L[k] = L[k + 1]; L[k + 1] = t; }
      else if (o.act === 'down' && k > 0) { var t2 = L[k]; L[k] = L[k - 1]; L[k - 1] = t2; }
      else if (o.act === 'vis') L[k].vis = !!o.v;
      else if (o.act === 'op') L[k].op = clamp(Number(o.v) || 0, 0, 1);
    }
    return L;
  }
  function indexOfLayer(L, id) { for (var i = 0; i < L.length; i++) if (L[i].id === id) return i; return -1; }

  // ───────── 畫一個 op（共用：即時、重畫、回放、縮圖） ─────────
  function xform(m, x, y) { return m ? [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]] : [x, y]; }
  function mmul(a, b) { // a 之後再套 b
    return [b[0] * a[0] + b[2] * a[1], b[1] * a[0] + b[3] * a[1], b[0] * a[2] + b[2] * a[3], b[1] * a[2] + b[3] * a[3], b[0] * a[4] + b[2] * a[5] + b[4], b[1] * a[4] + b[3] * a[5] + b[5]];
  }
  /** 每個 op 最後要套的變形（套索可以對同一筆移動好幾次） */
  function transforms(ops, upto) {
    var T = {};
    for (var i = 0; i < upto; i++) { var o = ops[i]; if (o.t !== 'tf' || !o.m) continue; (o.ids || []).forEach(function (id) { T[id] = T[id] ? mmul(T[id], o.m) : o.m.slice(); }); }
    return T;
  }
  function msc(m) { return m ? Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1 : 1; }
  function pt(p, W, H, m) { var q = xform(m, p[0], p[1]); return { x: q[0] * W, y: q[1] * H, t: p[2] || 0, pr: p[3] || 0 }; }
  /** 把一筆的第 i0～i1 段畫到 ctx 上（st 是這一筆的狀態，要一路傳下去） */
  function strokeRange(ctx, o, W, H, m, st, i0, i1) {
    var P = o.pts; if (!P || !P.length) return;
    var b = BY[o.b] || BY.round, scale = W / LOGIC * msc(m);
    if (o.b === 'pixel') { pixelRange(ctx, o, W, H, m, i0, i1, scale); return; }
    if (o.b === 'hilite') { hiliteRange(ctx, o, W, H, m, i0, i1, scale); return; }
    var id = o.b === 'eraser' ? 'eraser' : (b.wb || 'round');
    if (!WB) return;
    for (var i = Math.max(0, i0); i <= i1 && i < P.length; i++) {
      var cur = pt(P[i], W, H, m);
      if (i === 0) WB.stroke(ctx, id, cur, { x: cur.x + 0.01, y: cur.y + 0.01, t: cur.t + 16, pr: cur.pr }, st);
      else WB.stroke(ctx, id, pt(P[i - 1], W, H, m), cur, st);
    }
  }
  function hiliteRange(ctx, o, W, H, m, i0, i1, scale) {
    var P = o.pts; ctx.save(); ctx.lineCap = 'square'; ctx.lineJoin = 'round'; ctx.strokeStyle = o.c; ctx.lineWidth = Math.max(1, o.s * scale * 1.6);
    ctx.beginPath();
    var a = pt(P[Math.max(0, i0 - 1)], W, H, m); ctx.moveTo(a.x, a.y);
    for (var i = Math.max(1, i0); i <= i1 && i < P.length; i++) { var c = pt(P[i], W, H, m); ctx.lineTo(c.x, c.y); }
    if (P.length === 1 || i1 === 0) ctx.lineTo(a.x + 0.5, a.y);
    ctx.stroke(); ctx.restore();
  }
  function pixelRange(ctx, o, W, H, m, i0, i1, scale) {
    var P = o.pts, cell = Math.max(2, Math.round(o.s * scale * 0.9));
    ctx.save(); ctx.fillStyle = o.c;
    function dot(x, y) { ctx.fillRect(Math.floor(x / cell) * cell, Math.floor(y / cell) * cell, cell, cell); }
    for (var i = Math.max(0, i0); i <= i1 && i < P.length; i++) {
      var b = pt(P[i], W, H, m);
      if (i === 0) { dot(b.x, b.y); continue; }
      var a = pt(P[i - 1], W, H, m), n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (cell * 0.5)));
      for (var k = 1; k <= n; k++) dot(a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n);
    }
    ctx.restore();
  }
  function strokeState(o, W, m) { return { color: o.c, size: o.s * msc(m), dpr: W / LOGIC, rnd: rng(o.seed || 1) }; }
  /** 一整筆畫到 target 圖層（要暫存層的筆先畫在 tmp，再用不透明度疊上去） */
  function drawStroke(target, o, W, H, m, tmp) {
    var b = BY[o.b] || BY.round, alpha = o.a == null ? 1 : o.a, eraser = o.b === 'eraser';
    var useTmp = b.temp || alpha < 1, st = strokeState(o, W, m);
    if (!useTmp) { strokeRange(target, o, W, H, m, st, 0, o.pts.length - 1); return; }
    tmp = sizeTmp(tmp, W, H); var tx = tmp.getContext('2d'); tx.clearRect(0, 0, W, H);
    strokeRange(tx, eraser ? swapColor(o) : o, W, H, m, st, 0, o.pts.length - 1);
    commitTmp(target, tmp, o);
  }
  function swapColor(o) { var c = {}; for (var k in o) c[k] = o[k]; c.b = 'round'; c.c = '#000000'; c.s = o.s * 1.8; return c; }
  function sizeTmp(tmp, W, H) { tmp = tmp || canvas(W, H); if (tmp.width !== W || tmp.height !== H) { tmp.width = W; tmp.height = H; } return tmp; }
  function commitTmp(target, tmp, o) {
    var b = BY[o.b] || BY.round, alpha = (o.a == null ? 1 : o.a) * (b.alpha || 1);
    target.save();
    target.globalAlpha = o.b === 'hilite' ? alpha * 0.42 : alpha;
    target.globalCompositeOperation = o.b === 'eraser' ? 'destination-out' : o.b === 'hilite' ? 'multiply' : 'source-over';
    target.drawImage(tmp, 0, 0);
    target.restore();
  }
  function drawShape(ctx, o, W, H, m) {
    var a = xform(m, o.x0 || 0, o.y0 || 0), b = xform(m, o.x1 || 0, o.y1 || 0), x0 = a[0] * W, y0 = a[1] * H, x1 = b[0] * W, y1 = b[1] * H, scale = W / LOGIC * msc(m);
    ctx.save(); ctx.globalAlpha = o.a == null ? 1 : o.a; ctx.strokeStyle = ctx.fillStyle = o.c; ctx.lineWidth = Math.max(1, o.s * scale); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    if (o.k === 'poly') { (o.pts || []).forEach(function (p, i) { var q = xform(m, p[0], p[1]); if (i) ctx.lineTo(q[0] * W, q[1] * H); else ctx.moveTo(q[0] * W, q[1] * H); }); ctx.closePath(); }
    else if (o.k === 'line') { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }
    else if (o.k === 'rect') ctx.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
    else ctx.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, 0, 0, Math.PI * 2);
    if (o.fill && o.k !== 'line') ctx.fill(); else ctx.stroke();
    ctx.restore();
  }
  /** 油漆桶：只看這個圖層。核心區直接換色，外圍 2px 墊在原本的線條下面（不會蓋掉線、也不會留白邊） */
  function drawFill(ctx, o, W, H, m) {
    var q0 = xform(m, o.x, o.y), x = clamp(Math.floor(q0[0] * W), 0, W - 1), y = clamp(Math.floor(q0[1] * H), 0, H - 1);
    var img; try { img = ctx.getImageData(0, 0, W, H); } catch (e) { return; }
    var d = img.data, i0 = (y * W + x) * 4, r0 = d[i0], g0 = d[i0 + 1], b0 = d[i0 + 2], a0 = d[i0 + 3], tol = o.tol == null ? 48 : o.tol;
    var col = rgbOf(o.c), fa = Math.round(255 * (o.a == null ? 1 : o.a));
    if (Math.abs(r0 - col[0]) < 2 && Math.abs(g0 - col[1]) < 2 && Math.abs(b0 - col[2]) < 2 && Math.abs(a0 - fa) < 2) return;
    var mask = new Uint8Array(W * H), stack = [x, y];
    function same(p) { var j = p * 4; if (a0 < 8 && d[j + 3] < 8) return true; return Math.abs(d[j] - r0) <= tol && Math.abs(d[j + 1] - g0) <= tol && Math.abs(d[j + 2] - b0) <= tol && Math.abs(d[j + 3] - a0) <= tol; }
    while (stack.length) {
      var sy = stack.pop(), sx = stack.pop(), p = sy * W + sx;
      if (mask[p] || !same(p)) continue;
      var lx = sx, rx = sx;
      while (lx > 0 && !mask[p - (sx - lx) - 1] && same(p - (sx - lx) - 1)) lx--;
      while (rx < W - 1 && !mask[p + (rx - sx) + 1] && same(p + (rx - sx) + 1)) rx++;
      for (var xx = lx; xx <= rx; xx++) {
        var q = sy * W + xx; mask[q] = 1;
        if (sy > 0 && !mask[q - W] && same(q - W)) stack.push(xx, sy - 1);
        if (sy < H - 1 && !mask[q + W] && same(q + W)) stack.push(xx, sy + 1);
      }
    }
    // 外圍 2px
    var rim = new Uint8Array(W * H), R = Math.max(1, Math.round(W / 700));
    for (var yy = 0; yy < H; yy++) for (var x2 = 0; x2 < W; x2++) {
      var k = yy * W + x2; if (!mask[k]) continue;
      for (var dy = -R; dy <= R; dy++) for (var dx = -R; dx <= R; dx++) {
        var nx = x2 + dx, ny = yy + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        var n2 = ny * W + nx; if (!mask[n2]) rim[n2] = 1;
      }
    }
    for (var z = 0; z < W * H; z++) {
      var j = z * 4;
      if (mask[z]) { d[j] = col[0]; d[j + 1] = col[1]; d[j + 2] = col[2]; d[j + 3] = fa; }
      else if (rim[z]) { // 填色墊在原本像素下面
        var ea = d[j + 3] / 255, fa2 = fa / 255, oa = ea + fa2 * (1 - ea);
        if (oa <= 0) continue;
        d[j] = Math.round((d[j] * ea + col[0] * fa2 * (1 - ea)) / oa); d[j + 1] = Math.round((d[j + 1] * ea + col[1] * fa2 * (1 - ea)) / oa); d[j + 2] = Math.round((d[j + 2] * ea + col[2] * fa2 * (1 - ea)) / oa);
        d[j + 3] = Math.round(oa * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  function drawOp(ctx, o, W, H, T, idx, tmp) {
    var m = T ? T[idx] : null;
    if (o.t === 's') { if (o.pts && o.pts.length) drawStroke(ctx, o, W, H, m, tmp); }
    else if (o.t === 'sh') drawShape(ctx, o, W, H, m);
    else if (o.t === 'f') drawFill(ctx, o, W, H, m);
    else if (o.t === 'clr') ctx.clearRect(0, 0, W, H);
  }
  /** 整張畫成一個 canvas（縮圖、畫冊、GIF、給 AI 看）。opt：{ paper:false 不鋪紙, upto: 只畫到第幾個 op } */
  function render(d, W, H, opt) {
    d = d && typeof d === 'object' ? unpack(d) : emptyDraw();
    opt = opt || {};
    W = Math.max(8, Math.round(W || 640)); H = Math.max(6, Math.round(H || W * ASPECT));
    var upto0 = opt.upto == null ? d.ops.length : Math.min(opt.upto, d.ops.length);
    if (W < 1200 && !opt._big && d.ops.slice(0, upto0).some(function (o) { return o.t === 'f'; })) {
      // 有油漆桶：先用畫板的解析度畫，再縮小（細線在小圖上會有縫，填色會漏出去）
      var big = render(d, 1200, 900, { paper: opt.paper, upto: opt.upto, partial: opt.partial, _big: true }), sm = canvas(W, H), sx = sm.getContext('2d');
      sx.imageSmoothingQuality = 'high'; sx.drawImage(big, 0, 0, W, H); return sm;
    }
    var out = canvas(W, H), ctx = out.getContext('2d'), upto = upto0;
    if (opt.paper !== false) paintPaper(ctx, W, H, d.bg);
    var L = layersAt(d.layers, d.ops, upto), T = transforms(d.ops, upto), tmp = canvas(W, H);
    L.forEach(function (ly) {
      if (!ly.vis) return;
      var lc = canvas(W, H), lx = lc.getContext('2d');
      for (var i = 0; i < upto; i++) { var o = d.ops[i]; if ((o.l === ly.id || (o.t === 'clr' && o.l === '*')) && o.t !== 'ly' && o.t !== 'tf') drawOp(lx, o, W, H, T, i, tmp); }
      ctx.save(); ctx.globalAlpha = ly.op; ctx.drawImage(lc, 0, 0); ctx.restore();
    });
    if (opt.partial) { // 正在畫的那一筆（聯機時別人看得到）
      var p = opt.partial; if (p.t === 's' && p.pts && p.pts.length) drawStroke(ctx, p, W, H, null, tmp);
    }
    return out;
  }
  function paintPaper(ctx, W, H, bg) {
    var c = paperColor(bg);
    if (WB && PAPER[bg] && bg !== 'white') { WB.paper(ctx, W, H, bg === 'night' ? 'night' : bg === 'lilac' ? 'lilac' : 'cream', W / 900); if (bg === 'mint') { ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#E8F4EE'; ctx.fillRect(0, 0, W, H); ctx.restore(); } }
    else { ctx.fillStyle = c; ctx.fillRect(0, 0, W, H); }
  }
  function image(d, opt) {
    opt = opt || {};
    var max = opt.max || 640, W = max, H = Math.round(max * ASPECT), c = render(d, W, H, opt);
    try { return c.toDataURL(opt.type || 'image/webp', opt.quality == null ? 0.82 : opt.quality); } catch (e) { return c.toDataURL('image/png'); }
  }
  /** 最後一次「清空全部」之後的 op（之前的都看不到了） */
  function liveOps(ops) { var k = 0; for (var i = ops.length - 1; i >= 0; i--) if (ops[i].t === 'clr' && ops[i].l === '*') { k = i + 1; break; } return k ? ops.slice(k) : ops; }
  function isEmpty(d) { d = d && Array.isArray(d.ops) ? d : unpack(d); return !liveOps(d.ops).some(function (o) { return (o.t === 's' && o.b !== 'eraser') || o.t === 'sh' || o.t === 'f'; }); }
  function strokeCount(d) { d = d && Array.isArray(d.ops) ? d : unpack(d); return liveOps(d.ops).filter(function (o) { return (o.t === 's' && o.b !== 'eraser') || o.t === 'sh'; }).length; }

  // ───────── 圖示 ─────────
  var IC = {
    brush: '<path d="M4 20c2.5 0 4-1.2 4-3.6 0-1.3 1-2.4 2.3-2.4L20 4.3 19.7 4 10 13.7C8.6 13.7 7.4 14.9 7.4 16.3 7.4 18.4 6 20 4 20z"/>',
    eraser: '<path d="M8.5 19.5h11M4.8 14.3l8.8-8.8a2 2 0 0 1 2.8 0l2.6 2.6a2 2 0 0 1 0 2.8l-7.7 7.7a3 3 0 0 1-4.2 0l-2.3-2.3a1.4 1.4 0 0 1 0-2zM9.3 9.8l5.6 5.6"/>',
    fill: '<path d="M5 12.5 11.5 6l6.5 6.5-5.2 5.2a2 2 0 0 1-2.8 0L5 12.7zM9 4l3 3M5 12.5h13M19.5 15.5s1.5 1.8 1.5 3a1.5 1.5 0 0 1-3 0c0-1.2 1.5-3 1.5-3z"/>',
    picker: '<path d="M14.5 5.5l4 4M17 3.8a2.3 2.3 0 0 1 3.2 3.2L18 9.2 14.8 6zM15.6 8.4 7 17l-3 1 1-3 8.6-8.6"/>',
    line: '<path d="M5 19 19 5"/><circle cx="5" cy="19" r="1.6"/><circle cx="19" cy="5" r="1.6"/>',
    rect: '<rect x="4.5" y="6.5" width="15" height="11" rx="1.5"/>',
    ellipse: '<ellipse cx="12" cy="12" rx="8" ry="6"/>',
    lasso: '<path d="M7 16.5c-2-1.2-3-3-3-4.8C4 8 7.6 5 12 5s8 3 8 6.7-3.6 6.6-8 6.6c-1 0-2-.1-2.8-.4"/><path d="M9.2 17.9c-.4 1.6-1.8 2.6-3.2 2.1"/><circle cx="8" cy="16.6" r="1.5"/>',
    hand: '<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12M11 11V5a1.5 1.5 0 0 1 3 0v6M14 11V6.5a1.5 1.5 0 0 1 3 0V14c0 3.6-2.4 6-5.8 6-2.3 0-3.8-1-5-2.8L4 13.8a1.5 1.5 0 0 1 2.5-1.6L8 14"/>',
    undo: '<path d="M9 8H5V4M5.3 8A8 8 0 1 1 4 12"/>', redo: '<path d="M15 8h4V4M18.7 8A8 8 0 1 0 20 12"/>',
    layers: '<path d="m12 4 8.5 4.5L12 13 3.5 8.5zM3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5"/>',
    trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10.5 10.5v5M13.5 10.5v5"/>',
    fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    eyeoff: '<path d="M3 3l18 18M10.6 6c.5-.1 1-.1 1.4-.1 6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.4 3.2M6.6 6.7C4 8.4 2.5 12 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', up: '<path d="m6 14 6-6 6 6"/>', down: '<path d="m6 10 6 6 6-6"/>', star: '<path d="m12 4 2.4 5 5.4.6-4 3.8 1.1 5.4L12 16.2 7.1 18.8l1.1-5.4-4-3.8 5.4-.6z"/>',
    lock: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    more: '<circle cx="5.5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="18.5" cy="12" r="1.6" fill="currentColor"/>'
  };
  function svg(name, cls) { return '<svg class="' + (cls || 'dpc-i') + '" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (IC[name] || '') + '</svg>'; }

  // ───────── 畫板 ─────────
  /**
   * opts：
   *   paper         'cream'|'lilac'|'mint'|'night'|'white'（預設 cream）
   *   draw          一開始載入的畫作（草稿）
   *   tools         可用的工具 id 陣列（null＝全部）；brushes：可用的筆刷 id（null＝全部，商城的還是要買或試用）
   *   colors        只能用這幾個顏色（缺色挑戰）；maxColors：色盤只給前幾個（房主限制顏色數量）
   *   layers        false＝不能開圖層
   *   oneStroke     一筆到底；fade 筆跡慢慢消失（神秘畫布）；blind 看不到自己的筆跡（盲畫）
   *   readonly      只能看（回放、別人畫的）
   *   ui            false＝不放工具列（只有畫布）
   *   unlocked(sku) 商城筆刷能不能用；shop() 按「到商城看看」
   *   onChange(pad) 每多一個 op／復原／重做；onOp(op, kind) 給聯機同步：kind＝'add'|'undo'|'redo'；onLive(partial) 正在畫的那一筆（節流）
   *   onSound(kind, v) 給音效：'draw'（v＝速度 0～1）、'up'、'tool'、'undo'
   */
  function mount(host, opts) {
    opts = opts || {};
    var draw = unpack(opts.draw || emptyDraw(opts.paper));
    if (opts.paper) draw.bg = opts.paper;
    var redo = [], P = {}, destroyed = false;
    var st = {
      tool: 'brush', brush: ls('warmth.drawparty.brush', 'round'), color: '#2B2B33', size: 6, alpha: 1, fillShape: false,
      layer: draw.layers[draw.layers.length - 1].id, view: { z: 1, x: 0, y: 0 }, locked: false, seq: Date.now() % 100000
    };
    if (!BY[st.brush]) st.brush = 'round';   // 第一次用原子筆：線條清楚，猜畫的人比較認得出來；鉛筆留給想畫細膩的人
    st.size = ls('warmth.drawparty.size', BY[st.brush].size);
    var recent = ls('warmth.drawparty.recent', []), favs = ls('warmth.drawparty.favs', []);
    if (opts.colors && opts.colors.length) st.color = opts.colors[0];

    // DOM
    var wrap = el('div', 'dpc' + (opts.readonly ? ' dpc-ro' : '') + (opts.ui === false ? ' dpc-bare' : ''));
    var stage = el('div', 'dpc-stage'), cv = el('canvas', 'dpc-cv'), hint = el('div', 'dpc-hint');
    stage.appendChild(cv); stage.appendChild(hint); wrap.appendChild(stage);
    host.innerHTML = ''; host.appendChild(wrap);
    var ctx = cv.getContext('2d');
    var cssW = 0, cssH = 0, dpr = 1, RW = 0, RH = 0, paperCv = null, LC = {}, tmp = null, fadeCv = null, onion = null, onionA = 0.28, overlay = null, dirty = true, raf = 0, startedAt = Date.now();

    // ── 版面 ──
    // 量版面大小用 clientWidth／clientHeight：外層正在做縮放動畫（例如畫冊翻頁時彈出來）也不會量到縮小的尺寸
    function box() { var r = stage.getBoundingClientRect(); return { width: stage.clientWidth || r.width, height: stage.clientHeight || r.height }; }
    function fit() {
      var r = box(); if (!r.width || !r.height) return false;
      var w = r.width, h = w * ASPECT; if (h > r.height) { h = r.height; w = h / ASPECT; }
      w = Math.floor(w); h = Math.floor(h);
      var d2 = Math.min(2, root.devicePixelRatio || 1);
      if (w === cssW && h === cssH && d2 === dpr && RW && P.sw === r.width && P.sh === r.height) return true;
      // 轉動裝置或開關工具時，讓原本放大的位置留在中央。
      var v = st.view, x0 = cssW ? (P.sw / 2 - v.x) / cssW : 0.5, y0 = cssH ? (P.sh / 2 - v.y) / cssH : 0.5;
      cssW = w; cssH = h; dpr = d2; P.sw = r.width; P.sh = r.height;
      cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      var want = clamp(Math.round(Math.max(cssW * dpr * 1.25, 1200)), 1200, 1600);
      if (want !== RW) { RW = want; RH = Math.round(RW * ASPECT); rebuild(); }
      v.x = r.width / 2 - x0 * w; v.y = r.height / 2 - y0 * h; clampView();
      dirty = true; return true;
    }
    function centerView() { var r = box(); st.view.x = (r.width - cssW * st.view.z) / 2; st.view.y = (r.height - cssH * st.view.z) / 2; clampView(); }
    function clampView() {
      var r = box(), z = st.view.z, w = cssW * z, h = cssH * z;
      if (z <= 1) { st.view.x = (r.width - w) / 2; st.view.y = (r.height - h) / 2; return; }
      st.view.x = clamp(st.view.x, r.width - w - 40, 40); st.view.y = clamp(st.view.y, r.height - h - 40, 40);
    }
    function rebuild() {
      paperCv = canvas(RW, RH); paintPaper(paperCv.getContext('2d'), RW, RH, draw.bg);
      LC = {}; tmp = canvas(RW, RH); fadeCv = opts.fade ? canvas(RW, RH) : null;
      if (onion) onion.cv = null;
      renderAll();
    }
    // ── 圖層的點陣（含檢查點） ──
    function layerList() { return layersAt(draw.layers, draw.ops, draw.ops.length); }
    function lc(id) { var c = LC[id]; if (!c) { c = LC[id] = { cv: canvas(RW, RH), done: 0, chk: [] }; } return c; }
    function renderAll() { layerList().forEach(function (l) { renderLayer(l.id, true); }); dirty = true; }
    /** 從最近的檢查點重畫這個圖層到最新 */
    function renderLayer(id, scratch) {
      var c = lc(id), x = c.cv.getContext('2d'), n = draw.ops.length, T = transforms(draw.ops, n), start = 0, last = -1;
      for (var i = n - 1; i >= 0; i--) if ((draw.ops[i].l === id || draw.ops[i].l === '*') && draw.ops[i].t === 'clr') { last = i; break; }
      start = last + 1;
      var chk = null;
      if (!scratch) for (var k = c.chk.length - 1; k >= 0; k--) if (c.chk[k].idx >= start && c.chk[k].idx <= n) { chk = c.chk[k]; break; }
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, RW, RH);
      if (chk) { x.drawImage(chk.cv, 0, 0); start = chk.idx; }
      x.restore();
      if (scratch) c.chk = [];
      var cnt = 0;
      for (var j = start; j < n; j++) {
        var o = draw.ops[j]; if (o.l !== id || o.t === 'ly' || o.t === 'tf') continue;
        drawOp(x, o, RW, RH, T, j, tmp); cnt++;
        if (cnt % CHK_EVERY === 0 && !c.chk.some(function (q) { return q.idx === j + 1; })) saveChk(c, j + 1);
      }
      c.done = n;
    }
    function saveChk(c, idx) {
      var k = canvas(RW, RH); k.getContext('2d').drawImage(c.cv, 0, 0); c.chk.push({ idx: idx, cv: k });
      // 每張都是整張大小的點陣：全部圖層合起來最多留 6 張，太多就從張數最多的圖層拿掉比較舊的
      for (;;) {
        var tot = 0, most = null; for (var id in LC) { var q = LC[id]; tot += q.chk.length; if (!most || q.chk.length > most.chk.length) most = q; }
        if (tot <= 6 || !most || most.chk.length < 2) break;
        most.chk.splice(most.chk.length > 2 ? 1 : 0, 1);
      }
    }
    function dropChk(id, fromIdx) { var c = LC[id]; if (!c) return; c.chk = c.chk.filter(function (q) { return q.idx <= fromIdx; }); }
    function layerOf(id) { var L = layerList(); for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; }

    // ── 畫面 ──
    function paint() {
      raf = 0; if (destroyed) return;
      if (!RW && !fit()) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
      var v = st.view, k = dpr * v.z;
      ctx.setTransform(k, 0, 0, k, v.x * dpr, v.y * dpr);
      ctx.save(); ctx.shadowColor = 'rgba(80,60,40,.18)'; ctx.shadowBlur = 14 * dpr; ctx.shadowOffsetY = 4 * dpr; ctx.fillStyle = paperColor(draw.bg); ctx.fillRect(0, 0, cssW, cssH); ctx.restore();
      ctx.drawImage(paperCv, 0, 0, cssW, cssH);
      if (onion && onion.draw) {
        if (!onion.cv || onion.cv.width !== RW) onion.cv = render(onion.draw, RW, RH, { paper: false });
        ctx.save(); ctx.globalAlpha = onionA; ctx.drawImage(onion.cv, 0, 0, cssW, cssH); ctx.restore();
      }
      if (opts.blind) { /* 盲畫：只畫筆尖 */ }
      else if (opts.fade) ctx.drawImage(fadeCv, 0, 0, cssW, cssH);
      else {
        layerList().forEach(function (l) {
          if (!l.vis) return;
          var c = lc(l.id);
          ctx.save(); ctx.globalAlpha = l.op;
          if (P.live && P.live.tmp && P.live.op.l === l.id) {
            // 正在畫、要暫存層的那一筆：先把圖層和暫存層合起來再貼
            var mix = P.mix || (P.mix = canvas(RW, RH)); if (mix.width !== RW) { mix.width = RW; mix.height = RH; }
            var mx = mix.getContext('2d'); mx.globalCompositeOperation = 'source-over'; mx.globalAlpha = 1; mx.clearRect(0, 0, RW, RH); mx.drawImage(c.cv, 0, 0); commitTmp(mx, tmp, P.live.op);
            ctx.drawImage(mix, 0, 0, cssW, cssH);
          } else if (P.sel && P.sel.layer === l.id) {
            ctx.drawImage(P.sel.base, 0, 0, cssW, cssH);
            ctx.save(); var m = P.sel.m; ctx.transform(m[0], m[1], m[2], m[3], m[4] * cssW, m[5] * cssH); ctx.drawImage(P.sel.cv, 0, 0, cssW, cssH); ctx.restore();
          } else ctx.drawImage(c.cv, 0, 0, cssW, cssH);
          ctx.restore();
        });
      }
      paintOverlay();
    }
    function paintOverlay() {
      var o = overlay, v = st.view;
      if (P.shape) { drawShape(ctx, P.shape, cssW, cssH, null); }
      if (P.lasso && P.lasso.pts.length > 1) {
        ctx.save(); ctx.lineWidth = 1.4 / v.z; ctx.setLineDash([5 / v.z, 4 / v.z]); ctx.strokeStyle = '#7A5CC9'; ctx.beginPath();
        P.lasso.pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0] * cssW, p[1] * cssH); else ctx.moveTo(p[0] * cssW, p[1] * cssH); });
        ctx.stroke(); ctx.restore();
      }
      if (P.sel) {
        var b = selBox();
        ctx.save(); ctx.lineWidth = 1.4 / v.z; ctx.setLineDash([6 / v.z, 4 / v.z]); ctx.strokeStyle = '#7A5CC9'; ctx.strokeRect(b.x0 * cssW, b.y0 * cssH, (b.x1 - b.x0) * cssW, (b.y1 - b.y0) * cssH);
        ctx.setLineDash([]); ctx.fillStyle = '#fff'; var hs = 9 / v.z;
        [[b.x1, b.y1]].forEach(function (q) { ctx.fillRect(q[0] * cssW - hs / 2, q[1] * cssH - hs / 2, hs, hs); ctx.strokeRect(q[0] * cssW - hs / 2, q[1] * cssH - hs / 2, hs, hs); });
        ctx.restore();
      }
      if (opts.blind && P.tip) { ctx.save(); ctx.fillStyle = 'rgba(122,92,201,.55)'; ctx.beginPath(); ctx.arc(P.tip[0] * cssW, P.tip[1] * cssH, 5 / v.z, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
      if (o) o(ctx, cssW, cssH);
    }
    function queue() { if (!raf && !destroyed) raf = (root.requestAnimationFrame || setTimeout)(paint); }
    function redraw() { dirty = true; queue(); }

    // ── 座標 ──
    function toCanvas(e) {
      var r = cv.getBoundingClientRect(), v = st.view;
      return [(e.clientX - r.left - v.x) / (cssW * v.z), (e.clientY - r.top - v.y) / (cssH * v.z)];
    }
    function inside(p) { return p[0] >= -0.02 && p[0] <= 1.02 && p[1] >= -0.02 && p[1] <= 1.02; }

    // ── 加一個 op ──
    function push(o, silent) {
      o.at = o.at == null ? Date.now() - startedAt : o.at;
      draw.ops.push(o); redo.length = 0;
      var idx = draw.ops.length - 1;
      if (o.t === 'ly') { renderAll(); }
      else if (o.t === 'tf') { dropChk(o.l, 0); renderLayer(o.l, true); }
      else if (o.t === 'clr') { if (o.l === '*') { LC = {}; renderAll(); } else renderLayer(o.l, true); }
      else {
        var c = lc(o.l), x = c.cv.getContext('2d');
        if (!o._live) drawOp(x, o, RW, RH, null, idx, tmp);
        c.done = draw.ops.length;
        var cnt = 0; for (var i = 0; i < draw.ops.length; i++) if (draw.ops[i].l === o.l && draw.ops[i].t !== 'ly' && draw.ops[i].t !== 'tf') cnt++;
        if (cnt % CHK_EVERY === 0) saveChk(c, draw.ops.length);
      }
      delete o._live;
      redraw(); changed('add', o, silent);
      return idx;
    }
    function changed(kind, o, silent) {
      refreshUI();
      if (!silent && opts.onOp) { try { opts.onOp(o, kind); } catch (e) { /* 略過 */ } }
      if (opts.onChange) { try { opts.onChange(api); } catch (e) { /* 略過 */ } }
    }
    function undo() {
      if (!draw.ops.length || opts.readonly) return false;
      if (P.sel) { dropSel(); return true; }   // 還沒放下的套索移動：先取消它
      var o = draw.ops.pop(); redo.push(o);
      var n = draw.ops.length;
      if (o.t === 'ly' || (o.t === 'clr' && o.l === '*')) { LC = {}; renderAll(); fixLayer(); }
      else { dropChk(o.l, n); renderLayer(o.l, o.t === 'tf'); }
      if (opts.oneStroke) st.locked = strokesNow() >= 1;
      redraw(); sound('undo'); changed('undo', o);
      return true;
    }
    function redoOne() {
      if (!redo.length || opts.readonly) return false;
      var o = redo.pop(); draw.ops.push(o);
      if (o.t === 'ly' || (o.t === 'clr' && o.l === '*')) { LC = {}; renderAll(); fixLayer(); }
      else if (o.t === 'tf' || o.t === 'clr') renderLayer(o.l, true);
      else { var c = lc(o.l); drawOp(c.cv.getContext('2d'), o, RW, RH, transforms(draw.ops, draw.ops.length), draw.ops.length - 1, tmp); }
      if (opts.oneStroke) st.locked = strokesNow() >= 1;
      redraw(); sound('undo'); changed('redo', o);
      return true;
    }
    function fixLayer() { var L = layerList(); if (!L.some(function (l) { return l.id === st.layer; })) st.layer = L[L.length - 1].id; }
    function strokesNow() { return strokeCount(draw); }
    function sound(k, v) { if (opts.onSound) { try { opts.onSound(k, v); } catch (e) { /* 略過 */ } } }

    // ── 指標輸入 ──
    var pointers = {}, penSeen = 0, pinch = null;
    function down(e) {
      if (destroyed) return;
      if (e.pointerType === 'pen') penSeen = Date.now();
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY, type: e.pointerType };
      // 「更多」開著的時候點紙：只把面板收起來，不畫、不倒色、不用掉一筆到底的那一筆（第二根手指下來照樣能縮放）
      if (moreOpen) { setMore(false); e.preventDefault(); return; }
      if (e.pointerType === 'touch' && touches().length >= 2 && !(P.live && P.live.pen)) {   // 兩指：縮放／平移；剛下筆的那一筆取消
        cancelLive(); P.shape = null; P.lasso = null; P.pan = null; if (P.sel) P.sel.drag = null; startPinch(); redraw(); e.preventDefault(); return;
      }
      if (e.pointerType === 'touch' && Date.now() - penSeen < 1500) return;   // 有在用觸控筆：手掌不畫
      if (e.button === 1 || st.tool === 'hand' || P.space) { P.pan = { pid: e.pointerId, x: e.clientX, y: e.clientY, vx: st.view.x, vy: st.view.y }; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* 略過 */ } e.preventDefault(); return; }
      if (e.button > 0 || opts.readonly) return;
      try { cv.setPointerCapture(e.pointerId); } catch (x) { /* 略過 */ }
      e.preventDefault();
      var p = toCanvas(e);
      if (st.tool === 'picker') { pick(p); return; }
      if (st.locked) { flash(opts.oneStroke ? '一筆到底：已經畫完一筆了，可以復原重畫' : '現在不能畫'); return; }
      if (!inside(p)) return;
      var L = layerOf(st.layer); if (L && !L.vis) { flash('這個圖層藏起來了，先打開眼睛再畫'); return; }
      if (st.tool === 'fill') { push({ t: 'f', l: st.layer, x: +p[0].toFixed(4), y: +p[1].toFixed(4), c: st.color, a: st.alpha, tol: 48 }); sound('tool'); afterOne(); return; }
      if (st.tool === 'line' || st.tool === 'rect' || st.tool === 'ellipse') { P.shape = { t: 'sh', l: st.layer, k: st.tool, c: st.color, s: st.size, a: st.alpha, fill: st.fillShape && st.tool !== 'line', x0: p[0], y0: p[1], x1: p[0], y1: p[1], pid: e.pointerId }; redraw(); return; }
      if (st.tool === 'lasso') { if (P.sel) { if (selHit(p)) { P.sel.drag = { p: p, m: P.sel.m.slice(), mode: selHit(p) }; return; } commitSel(); } P.lasso = { pts: [p], pid: e.pointerId }; return; }
      // 筆刷／橡皮擦
      var brush = st.tool === 'eraser' ? 'eraser' : st.brush, b = BY[brush] || BY.round;
      var o = { t: 's', l: st.layer, b: brush, c: st.color, s: st.size, a: st.tool === 'eraser' ? 1 : st.alpha, seed: (st.seq = (st.seq * 1103515245 + 12345) >>> 0) % 2147483647 || 7, pts: [] };
      if (st.tool === 'eraser') o.s = st.size * 1.2;
      var useTmp = !!(b.temp || o.a < 1);
      P.live = { op: o, pid: e.pointerId, pen: e.pointerType === 'pen', t0: now(), st: strokeState(o, RW), tmp: useTmp, last: null, smooth: null, speed: 0 };
      if (useTmp) tmp.getContext('2d').clearRect(0, 0, RW, RH);
      addPoint(e, p);
    }
    function move(e) {
      if (destroyed) return;
      if (pointers[e.pointerId]) { pointers[e.pointerId].x = e.clientX; pointers[e.pointerId].y = e.clientY; }
      if (pinch) { doPinch(); e.preventDefault(); return; }
      var p = toCanvas(e);
      if (opts.blind) { P.tip = p; redraw(); }
      if (P.pan && P.pan.pid === e.pointerId) { st.view.x = P.pan.vx + e.clientX - P.pan.x; st.view.y = P.pan.vy + e.clientY - P.pan.y; clampView(); redraw(); return; }
      if (P.shape && P.shape.pid === e.pointerId) {
        var x1 = clamp(p[0], 0, 1), y1 = clamp(p[1], 0, 1);
        if (e.shiftKey && P.shape.k !== 'line') { var dd = Math.max(Math.abs(x1 - P.shape.x0), Math.abs(y1 - P.shape.y0) / ASPECT); x1 = P.shape.x0 + Math.sign(x1 - P.shape.x0 || 1) * dd; y1 = P.shape.y0 + Math.sign(y1 - P.shape.y0 || 1) * dd * ASPECT; }
        P.shape.x1 = x1; P.shape.y1 = y1; redraw(); return;
      }
      if (P.lasso && P.lasso.pid === e.pointerId) { var lp = P.lasso.pts[P.lasso.pts.length - 1]; if (Math.hypot(p[0] - lp[0], p[1] - lp[1]) > 0.004) P.lasso.pts.push(p); redraw(); return; }
      if (P.sel && P.sel.drag) { dragSel(p); return; }
      if (!P.live || P.live.pid !== e.pointerId) return;
      var list = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
      if (list && list.length) list.forEach(function (ce) { addPoint(ce, toCanvas(ce)); }); else addPoint(e, p);
      e.preventDefault();
    }
    function up(e) {
      delete pointers[e.pointerId];
      if (pinch) { if (touches().length < 2) pinch = null; return; }
      if (P.pan && P.pan.pid === e.pointerId) { P.pan = null; return; }
      if (P.shape && P.shape.pid === e.pointerId) {
        var s = P.shape; P.shape = null; delete s.pid;
        if (Math.hypot(s.x1 - s.x0, (s.y1 - s.y0) / ASPECT) < 0.004) { redraw(); return; }
        ['x0', 'y0', 'x1', 'y1'].forEach(function (k) { s[k] = +s[k].toFixed(4); });
        push(s); sound('up'); afterOne(); return;
      }
      if (P.lasso && P.lasso.pid === e.pointerId) { var poly = P.lasso.pts; P.lasso = null; startSel(poly); redraw(); return; }
      if (P.sel && P.sel.drag) { P.sel.drag = null; return; }
      if (!P.live || P.live.pid !== e.pointerId) return;
      finishLive();
    }
    function addPoint(e, p) {
      var L = P.live, t = Math.round(now() - L.t0), pr = e.pointerType === 'pen' || (e.pointerType === 'touch' && e.pressure > 0 && e.pressure !== 0.5) ? +(e.pressure || 0).toFixed(3) : 0;
      // 穩定器：輕微平滑，筆越快越少平滑（不會拖泥帶水）
      var x = p[0], y = p[1];
      if (L.smooth) { var k = 0.55; x = L.smooth[0] + (x - L.smooth[0]) * k; y = L.smooth[1] + (y - L.smooth[1]) * k; }
      L.smooth = [x, y];
      var pts = L.op.pts, last = pts[pts.length - 1];
      if (last && Math.hypot((x - last[0]) * RW, (y - last[1]) * RH) < 0.8 && t - last[2] < 60) return;
      var q = [+clamp(x, -0.05, 1.05).toFixed(4), +clamp(y, -0.05, 1.05).toFixed(4), t, pr];
      pts.push(q);
      var i = pts.length - 1;
      if (opts.fade) { P.fadeUntil = Date.now() + 9000; if (L.op.b !== 'eraser') strokeRange(fadeCv.getContext('2d'), L.op, RW, RH, null, L.st, i, i); }   // 神秘畫布：只畫在會淡掉的那一層，真正的圖層等這一筆畫完再畫
      else strokeRange(L.tmp ? tmp.getContext('2d') : lc(L.op.l).cv.getContext('2d'), L.op.b === 'eraser' && L.tmp ? swapColor(L.op) : L.op, RW, RH, null, L.st, i, i);
      if (last) { var sp = Math.hypot(q[0] - last[0], q[1] - last[1]) / Math.max(1, q[2] - last[2]) * 400; L.speed = L.speed * 0.7 + clamp(sp, 0, 1) * 0.3; sound('draw', L.speed); }
      liveTick();
      redraw();
    }
    var liveT = 0;
    function liveTick() { if (!opts.onLive) return; var t = Date.now(); if (t - liveT < 120) return; liveT = t; try { opts.onLive(P.live ? P.live.op : null); } catch (e) { /* 略過 */ } }
    function finishLive() {
      var L = P.live; P.live = null;
      if (!L || !L.op.pts.length) { redraw(); return; }
      if (opts.fade) push(L.op);                     // 整筆畫到真正的圖層
      else {
        if (L.tmp) commitTmp(lc(L.op.l).cv.getContext('2d'), tmp, L.op);
        L.op._live = true; push(L.op);               // 已經邊畫邊放在圖層上了
      }
      if (opts.onLive) { try { opts.onLive(null); } catch (e) { /* 略過 */ } }
      sound('up'); afterOne();
    }
    function cancelLive() {
      if (!P.live) return;
      var L = P.live; P.live = null;
      if (!L.tmp && !opts.fade) renderLayer(L.op.l, false);
      if (opts.onLive) { try { opts.onLive(null); } catch (e) { /* 略過 */ } }
      redraw();
    }
    function afterOne() { if (opts.oneStroke && strokesNow() >= 1) { st.locked = true; flash('一筆完成！不滿意可以復原重畫'); refreshUI(); } }
    function touches() { return Object.keys(pointers).filter(function (id) { return pointers[id].type === 'touch'; }); }
    function startPinch() {
      var ids = touches(), a = pointers[ids[0]], b = pointers[ids[1]], r = cv.getBoundingClientRect();
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2 - r.left, cy: (a.y + b.y) / 2 - r.top, z: st.view.z, vx: st.view.x, vy: st.view.y };
    }
    function doPinch() {
      var ids = touches(); if (ids.length < 2) return;
      var a = pointers[ids[0]], b = pointers[ids[1]], r = cv.getBoundingClientRect();
      var d = Math.hypot(a.x - b.x, a.y - b.y) || 1, cx = (a.x + b.x) / 2 - r.left, cy = (a.y + b.y) / 2 - r.top;
      var z = clamp(pinch.z * d / pinch.d, 1, 6);
      // 以兩指中點為準縮放，再加上中點的平移
      st.view.x = cx - (pinch.cx - pinch.vx) * z / pinch.z; st.view.y = cy - (pinch.cy - pinch.vy) * z / pinch.z; st.view.z = z;
      clampView(); redraw(); refreshZoom();
    }
    function wheel(e) {
      var v = st.view;
      if (!(e.ctrlKey || e.metaKey) && v.z <= 1) return;     // 沒按 Ctrl、也沒放大：讓頁面照常捲動
      e.preventDefault();
      var r = cv.getBoundingClientRect(), cx = e.clientX - r.left, cy = e.clientY - r.top;
      if (!(e.ctrlKey || e.metaKey)) { v.x -= e.deltaX; v.y -= e.deltaY; clampView(); redraw(); return; }   // 放大之後：滾輪／觸控板平移
      var z = clamp(v.z * Math.exp(-e.deltaY * 0.01), 1, 6);
      v.x = cx - (cx - v.x) * z / v.z; v.y = cy - (cy - v.y) * z / v.z; v.z = z;
      clampView(); redraw(); refreshZoom();
    }
    function zoomBy(k) {
      var r = stage.getBoundingClientRect(), v = st.view, cx = r.width / 2, cy = r.height / 2, z = clamp(v.z * k, 1, 6);
      v.x = cx - (cx - v.x) * z / v.z; v.y = cy - (cy - v.y) * z / v.z; v.z = z; clampView(); redraw(); refreshZoom();
    }
    function pick(p) {
      if (!inside(p)) return;
      var flat = canvas(RW, RH), x = flat.getContext('2d'), px;
      x.drawImage(paperCv, 0, 0);
      layerList().forEach(function (l) { if (l.vis && LC[l.id]) { x.globalAlpha = l.op; x.drawImage(LC[l.id].cv, 0, 0); } });
      x.globalAlpha = 1;
      try { px = x.getImageData(clamp(Math.floor(p[0] * RW), 0, RW - 1), clamp(Math.floor(p[1] * RH), 0, RH - 1), 1, 1).data; } catch (e) { return; }
      var hex = hexOf(px[0], px[1], px[2]);
      if (opts.colors && opts.colors.length && opts.colors.indexOf(hex) < 0) { flash('這一回合只能用指定的顏色'); return; }
      setColor(hex); sound('tool'); flash('吸到顏色 ' + hex);
      if (st.prevTool) setTool(st.prevTool);
    }

    // ── 套索：選取這個圖層的筆畫與圖形，拖曳移動、拉右下角縮放 ──
    function inPoly(x, y, poly) { var c = false; for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) { var a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1] || 1e-9) + a[0]) c = !c; } return c; }
    function opPoints(o, T, i) {
      var m = T[i];
      if (o.t === 's') return o.pts.map(function (p) { return xform(m, p[0], p[1]); });
      if (o.t === 'sh' && o.k === 'poly') return (o.pts || []).map(function (p) { return xform(m, p[0], p[1]); });
      if (o.t === 'sh') return [xform(m, o.x0, o.y0), xform(m, o.x1, o.y1), xform(m, o.x0, o.y1), xform(m, o.x1, o.y0)];
      if (o.t === 'f') return [xform(m, o.x, o.y)];
      return [];
    }
    function startSel(poly) {
      if (poly.length < 3) return;
      var T = transforms(draw.ops, draw.ops.length), ids = [];
      draw.ops.forEach(function (o, i) {
        if (o.l !== st.layer || (o.t !== 's' && o.t !== 'sh' && o.t !== 'f')) return;
        var pts = opPoints(o, T, i); if (!pts.length) return;
        var hit = pts.filter(function (q) { return inPoly(q[0], q[1], poly); }).length;
        if (hit / pts.length >= 0.6) ids.push(i);
      });
      // 清空圖層之前的筆畫不算
      var lastClr = -1; draw.ops.forEach(function (o, i) { if ((o.l === st.layer || o.l === '*') && o.t === 'clr') lastClr = i; });
      ids = ids.filter(function (i) { return i > lastClr; });
      if (!ids.some(function (i) { return draw.ops[i].t !== 'f'; })) { flash('圈起來的地方沒有可以移動的筆畫'); return; }
      var bx = [1, 1, 0, 0];
      ids.forEach(function (i) { if (draw.ops[i].t !== 'f') opPoints(draw.ops[i], T, i).forEach(function (q) { bx[0] = Math.min(bx[0], q[0]); bx[1] = Math.min(bx[1], q[1]); bx[2] = Math.max(bx[2], q[0]); bx[3] = Math.max(bx[3], q[1]); }); });
      var pad = 0.01;
      // 底圖（沒有選到的）和選到的分開畫，拖的時候只要貼圖
      var base = canvas(RW, RH), selc = canvas(RW, RH), bx2 = base.getContext('2d'), sx = selc.getContext('2d'), set = {};
      ids.forEach(function (i) { set[i] = 1; });
      var start = lastClr + 1;
      for (var i = start; i < draw.ops.length; i++) { var o = draw.ops[i]; if (o.l !== st.layer || o.t === 'ly' || o.t === 'tf') continue; drawOp(set[i] ? sx : bx2, o, RW, RH, T, i, tmp); }
      P.sel = { layer: st.layer, ids: ids, box: { x0: bx[0] - pad, y0: bx[1] - pad, x1: bx[2] + pad, y1: bx[3] + pad }, m: [1, 0, 0, 1, 0, 0], base: base, cv: selc, drag: null };
      refreshUI();
    }
    function selBox() { var b = P.sel.box, m = P.sel.m, a = xform(m, b.x0, b.y0), c = xform(m, b.x1, b.y1); return { x0: a[0], y0: a[1], x1: c[0], y1: c[1] }; }
    function selHit(p) {
      var b = selBox(), hs = 0.03 / st.view.z;
      if (Math.abs(p[0] - b.x1) < hs && Math.abs(p[1] - b.y1) < hs * 1.3) return 'scale';
      return p[0] >= b.x0 && p[0] <= b.x1 && p[1] >= b.y0 && p[1] <= b.y1 ? 'move' : '';
    }
    function dragSel(p) {
      var d = P.sel.drag, m0 = d.m, b0 = P.sel.box;
      if (d.mode === 'move') P.sel.m = [m0[0], m0[1], m0[2], m0[3], m0[4] + p[0] - d.p[0], m0[5] + p[1] - d.p[1]];
      else {
        var ox = m0[0] * b0.x0 + m0[4], oy = m0[3] * b0.y0 + m0[5], w0 = (b0.x1 - b0.x0) * m0[0], h0 = (b0.y1 - b0.y0) * m0[3];
        var k = clamp(Math.max((p[0] - ox) / (w0 || 1e-6), (p[1] - oy) / (h0 || 1e-6)), 0.1, 8), s = m0[0] * k;
        // 以左上角為準等比例縮放
        P.sel.m = [s, 0, 0, s, ox - s * b0.x0, oy - s * b0.y0];
      }
      redraw();
    }
    function commitSel() {
      var S = P.sel; if (!S) return; P.sel = null;
      var m = S.m;
      if (Math.abs(m[0] - 1) > 1e-4 || Math.abs(m[4]) > 1e-4 || Math.abs(m[5]) > 1e-4) push({ t: 'tf', l: S.layer, ids: S.ids, m: m.map(function (v) { return +v.toFixed(5); }) });
      else redraw();
      refreshUI();
    }
    function dropSel() { if (P.sel) { P.sel = null; redraw(); refreshUI(); } }

    // ── 設定 ──
    function setTool(id) {
      if (opts.tools && opts.tools.indexOf(id) < 0) return;
      if (P.sel && id !== 'lasso') commitSel();
      if (id === 'picker' && st.tool !== 'picker') st.prevTool = st.tool;
      st.tool = id; refreshUI(); sound('tool');
      stage.style.cursor = id === 'hand' ? 'grab' : id === 'picker' ? 'copy' : 'crosshair';
    }
    function setBrush(id) {
      var b = BY[id]; if (!b) return false;
      if (!brushOk(id)) return false;
      st.brush = id; lsSet('warmth.drawparty.brush', id);
      if (st.tool !== 'brush') setTool('brush');
      refreshUI(); return true;
    }
    function brushOk(id) {
      var b = BY[id]; if (!b) return false;
      if (opts.brushes && opts.brushes.indexOf(id) < 0) return false;
      if (b.sku) return !!(opts.unlocked && opts.unlocked(b.sku));
      return true;
    }
    function setColor(hex) {
      if (!okHex(hex)) return;
      hex = hex.toUpperCase();
      if (opts.colors && opts.colors.length && opts.colors.map(function (c) { return c.toUpperCase(); }).indexOf(hex) < 0) return;
      st.color = hex;
      recent = [hex].concat(recent.filter(function (c) { return c !== hex; })).slice(0, 8); lsSet('warmth.drawparty.recent', recent);
      if (st.tool === 'eraser' || st.tool === 'picker' || st.tool === 'hand' || st.tool === 'lasso') setTool('brush');
      refreshUI();
    }
    function setSize(n) { st.size = clamp(Math.round(n), 1, 80); lsSet('warmth.drawparty.size', st.size); refreshUI(); }
    function setAlpha(a) { st.alpha = clamp(a, 0.1, 1); refreshUI(); }
    function addLayer() {
      if (opts.layers === false) return;
      var L = layerList(); if (L.length >= MAX_LAYERS) { flash('最多 ' + MAX_LAYERS + ' 個圖層'); return; }
      var id = 1; L.forEach(function (l) { id = Math.max(id, l.id + 1); }); draw.ops.forEach(function (o) { if (o.t === 'ly' && o.id >= id) id = o.id + 1; });
      var k = indexOfLayer(L, st.layer);
      push({ t: 'ly', act: 'add', id: id, v: '圖層 ' + id, at2: k + 1 });
      st.layer = id; refreshUI();
    }
    function layerAct(act, id, v) { var L = layerList(); if (act === 'del' && L.length <= 1) return; push({ t: 'ly', act: act, id: id, v: v }); fixLayer(); refreshUI(); }
    function clearAll() {
      if (opts.readonly) return;
      dropSel(); st.locked = false;
      push({ t: 'clr', l: '*' });
    }
    function flash(msg) { hint.textContent = msg; hint.classList.add('on'); clearTimeout(flash.t); flash.t = setTimeout(function () { hint.classList.remove('on'); }, 2200); }

    // ── 神秘畫布：淡出 ──
    var fadeTimer = 0;
    if (opts.fade) fadeTimer = setInterval(function () {
      if (!fadeCv || !(P.fadeUntil > Date.now())) return;
      var x = fadeCv.getContext('2d'); x.save(); x.globalCompositeOperation = 'destination-out'; x.globalAlpha = 0.09; x.fillStyle = '#000'; x.fillRect(0, 0, fadeCv.width, fadeCv.height); x.restore();
      redraw();
    }, 140);

    // ── 回放：照時間一筆一筆畫出來（AI 作畫、畫冊回放、聯機觀看都用） ──
    function play(d, o, tries) {
      o = o || {};
      if (!RW && !fit()) { if ((tries || 0) < 50) setTimeout(function () { play(d, o, (tries || 0) + 1); }, 100); return { total: 0 }; }
      d = unpack(d); var speed = o.speed || 1, ops = d.ops, timeline = [], t = 0;
      // 時間軸：每一筆的開始時間照原本的 at，但停頓最多算 0.6 秒；筆畫內部照 dt
      var lastEnd = 0;
      ops.forEach(function (op, i) {
        var dur = op.t === 's' && op.pts.length ? op.pts[op.pts.length - 1][2] : 120;
        var gap = op.at == null ? 120 : clamp(op.at - lastEnd, 30, 600);
        t += gap; timeline.push({ i: i, start: t, dur: dur }); t += dur; lastEnd = (op.at == null ? lastEnd : op.at) + dur;
      });
      api.stopPlay();
      draw = { v: 1, bg: d.bg, layers: d.layers, ops: [] }; redo.length = 0; LC = {}; paperCv = null; rebuild();
      var t0 = now(), k = 0, partial = null, pst = null, ptmp = null, done = false;
      function step() {
        if (destroyed || P.playId !== myId) return;
        var el2 = (now() - t0) * speed;
        while (k < timeline.length && el2 >= timeline[k].start) {
          var e = timeline[k], op = ops[e.i];
          if (op.t === 's' && op.pts.length > 1 && el2 < e.start + e.dur) {
            // 正在畫的這一筆：畫到目前時間為止
            if (!partial || partial.op !== op) { partial = { op: op, i: 0 }; pst = strokeState(op, RW); ptmp = !!((BY[op.b] || {}).temp || (op.a != null && op.a < 1)); if (ptmp) tmp.getContext('2d').clearRect(0, 0, RW, RH); }
            var tt = el2 - e.start, target = ptmp ? tmp.getContext('2d') : lc(op.l).cv.getContext('2d');
            var j = partial.i; while (j < op.pts.length && op.pts[j][2] <= tt) j++;
            if (j > partial.i) { strokeRange(target, op.b === 'eraser' && ptmp ? swapColor(op) : op, RW, RH, null, pst, partial.i, j - 1); partial.i = j; }
            if (ptmp) { P.live = { op: op, tmp: true }; }
            break;
          }
          // 整筆畫完（或不是筆畫）
          if (partial && partial.op === op) {
            var tg = ptmp ? tmp.getContext('2d') : lc(op.l).cv.getContext('2d');
            strokeRange(tg, op.b === 'eraser' && ptmp ? swapColor(op) : op, RW, RH, null, pst, partial.i, op.pts.length - 1);
            if (ptmp) { commitTmp(lc(op.l).cv.getContext('2d'), tmp, op); P.live = null; }
            draw.ops.push(op); partial = null;
          } else {
            draw.ops.push(op);
            if (op.t === 'ly') renderAll(); else if (op.t === 'tf' || op.t === 'clr') renderLayer(op.l, true); else drawOp(lc(op.l).cv.getContext('2d'), op, RW, RH, null, draw.ops.length - 1, tmp);
          }
          if (o.onOp) { try { o.onOp(op, draw.ops.length, ops.length); } catch (x) { /* 略過 */ } }
          if (op.t === 's' && o.onSound) { try { o.onSound('draw', 0.5); } catch (x) { /* 略過 */ } }
          k++;
        }
        redraw();
        if (k >= timeline.length && !partial) { if (!done) { done = true; P.playId = 0; if (o.onDone) o.onDone(); } return; }
        P.playRaf = (root.requestAnimationFrame || setTimeout)(step);
      }
      var myId = P.playId = (P.playId || 0) + 1;
      step();
      return { total: t / speed };
    }

    // ── 工具列 ──
    var ui = {};
    function buildUI() {
      if (opts.ui === false || opts.readonly) return;
      var bar = el('div', 'dpc-bar'), side = el('div', 'dpc-side');
      ui.bar = bar; ui.side = side;
      var tools = TOOLS.filter(function (t) { return !opts.tools || opts.tools.indexOf(t.id) >= 0; });
      var shapeIds = ['line', 'rect', 'ellipse'];
      // 浮動工具膠囊（派對節目）：常用的筆刷／橡皮擦／油漆桶＋復原／重做一直看得到；
      // 吸管、圖形、套索、移動、圖層、原尺寸、清空放在「更多」裡（窄畫板時是彈出的面板，寬畫板時直接排在工具列）
      var MAIN = { brush: 1, eraser: 1, fill: 1 };
      var tb = el('div', 'dpc-tools'), more = el('div', 'dpc-more');
      more.setAttribute('role', 'group'); more.setAttribute('aria-label', '更多工具');
      tools.forEach(function (t) {
        if (shapeIds.indexOf(t.id) > 0) return;   // 直線／矩形／圓形收在同一顆
        var isShape = t.id === 'line';
        var b = el('button', 'dpc-btn', svg(isShape ? 'rect' : t.id === 'brush' ? 'brush' : t.id) + '<span>' + (isShape ? '圖形' : t.zh) + '</span>');
        b.type = 'button'; b.setAttribute('data-tool', isShape ? 'shape' : t.id); b.title = (isShape ? '圖形（直線、矩形、圓形）' : t.zh) + (t.key && !isShape ? '（' + t.key.toUpperCase() + '）' : '');
        (MAIN[t.id] ? tb : more).appendChild(b);
      });
      var hist = el('div', 'dpc-hist');
      hist.innerHTML = '<button type="button" class="dpc-btn" data-act="undo" title="復原（Ctrl+Z）">' + svg('undo') + '<span>復原</span></button><button type="button" class="dpc-btn" data-act="redo" title="重做（Ctrl+Shift+Z）">' + svg('redo') + '<span>重做</span></button>';
      var more2 = el('div', 'dpc-more2');
      more2.innerHTML = (opts.layers === false ? '' : '<button type="button" class="dpc-btn" data-act="layers" title="圖層">' + svg('layers') + '<span>圖層</span></button>') +
        '<button type="button" class="dpc-btn" data-act="fit" title="重設畫布大小">' + svg('fit') + '<span>原尺寸</span></button>' +
        '<button type="button" class="dpc-btn dpc-danger" data-act="clear" title="清空畫布">' + svg('trash') + '<span>清空</span></button>';
      more.appendChild(more2);
      var mb = el('button', 'dpc-btn dpc-morebtn', svg('more') + '<span>更多</span>');
      mb.type = 'button'; mb.setAttribute('data-act', 'more'); mb.setAttribute('aria-expanded', 'false'); mb.title = '更多工具：吸管、圖形、套索、移動畫布、圖層、原尺寸、清空';
      ui.more = more; ui.mb = mb;
      bar.appendChild(tb); bar.appendChild(hist); bar.appendChild(mb); bar.appendChild(more);
      // 顏色與粗細
      var cols = el('div', 'dpc-colors');
      var swatches = (opts.colors && opts.colors.length) ? opts.colors : SWATCH.slice(0, opts.maxColors || SWATCH.length);
      ui.sw = swatches;
      cols.innerHTML = '<button type="button" class="dpc-cur" data-act="color" title="色盤"><i></i></button>' +
        swatches.slice(0, 12).map(function (c) { return '<button type="button" class="dpc-sw" data-c="' + c + '" style="--c:' + c + '" title="' + c + '"></button>'; }).join('');
      var sz = el('div', 'dpc-size');
      sz.innerHTML = '<span class="dpc-prev" title="目前的筆觸大小"><i class="dpc-dot"></i></span>' +
        '<label><span>粗細</span><input type="range" min="1" max="60" step="1" data-k="size" aria-label="粗細"><b data-v="size"></b></label>' +
        '<label><span>不透明</span><input type="range" min="10" max="100" step="5" data-k="alpha" aria-label="不透明"><b data-v="alpha"></b></label>';
      side.appendChild(cols); side.appendChild(sz);
      wrap.appendChild(bar); wrap.appendChild(side);
      var pop = el('div', 'dpc-pop'); pop.hidden = true; wrap.appendChild(pop); ui.pop = pop;
      wrap.addEventListener('click', onClick);
      sz.addEventListener('input', function (e) {
        var k = e.target.getAttribute('data-k');
        if (k === 'size') setSize(+e.target.value); else if (k === 'alpha') setAlpha(+e.target.value / 100);
      });
      refreshUI();
    }
    function onClick(e) {
      var b = e.target.closest('button'); if (!b || !wrap.contains(b)) return;
      var t = b.getAttribute('data-tool'), a = b.getAttribute('data-act'), c = b.getAttribute('data-c');
      if (a === 'more') { setMore(!moreOpen); return; }
      if (moreOpen && b.closest('.dpc-more')) setMore(false);
      else if (moreOpen && !b.closest('.dpc-pop')) setMore(false);
      if (t === 'brush') { if (st.tool === 'brush') openPop('brush'); else { setTool('brush'); closePop(); } return; }
      if (t === 'shape') { if (['line', 'rect', 'ellipse'].indexOf(st.tool) >= 0) openPop('shape'); else { setTool(st.lastShape || 'rect'); closePop(); } return; }
      if (t) { setTool(t); closePop(); return; }
      if (c) { setColor(c); if (b.closest('.dpc-pop')) refreshPop(); return; }
      if (a === 'undo') undo(); else if (a === 'redo') redoOne();
      else if (a === 'layers') openPop('layers'); else if (a === 'color') openPop('color');
      else if (a === 'fit') { st.view.z = 1; centerView(); redraw(); refreshZoom(); }
      else if (a === 'clear') { if (strokesNow() || draw.ops.length) openPop('clear'); }
      else if (a === 'clear-yes') { clearAll(); closePop(); }
      else if (a === 'pop-close') closePop();
      else if (a === 'pick-brush') { var id = b.getAttribute('data-id'); if (setBrush(id)) closePop(); else if (BY[id] && BY[id].sku && opts.shop) opts.shop(BY[id].sku); }
      else if (a === 'pick-shape') { st.lastShape = b.getAttribute('data-id'); setTool(st.lastShape); refreshPop(); }
      else if (a === 'shape-fill') { st.fillShape = !st.fillShape; refreshPop(); }
      else if (a === 'fav') { if (favs.indexOf(st.color) < 0) { favs = [st.color].concat(favs).slice(0, 12); lsSet('warmth.drawparty.favs', favs); } refreshPop(); }
      else if (a === 'unfav') { favs = favs.filter(function (x) { return x !== b.getAttribute('data-c2'); }); lsSet('warmth.drawparty.favs', favs); refreshPop(); }
      else if (a === 'ly-add') { addLayer(); refreshPop(); }
      else if (a === 'ly-sel') { st.layer = +b.getAttribute('data-id'); refreshPop(); refreshUI(); }
      else if (a === 'ly-vis') { var id2 = +b.getAttribute('data-id'), L = layerOf(id2); layerAct('vis', id2, !(L && L.vis)); refreshPop(); }
      else if (a === 'ly-up' || a === 'ly-down' || a === 'ly-del') { layerAct(a.slice(3), +b.getAttribute('data-id')); refreshPop(); }
    }
    var moreOpen = false;
    function setMore(on) {
      moreOpen = !!on; if (!ui.more) return;
      ui.more.classList.toggle('on', moreOpen); wrap.classList.toggle('dpc-moreopen', moreOpen);
      if (ui.mb) ui.mb.setAttribute('aria-expanded', String(moreOpen));
      if (moreOpen) { closePop(); placeMore(); }
    }
    // 「更多」的面板接在工具膠囊正下方（工具膠囊和紙一起置中，不一定在最上面）
    function placeMore() { if (ui.more && ui.bar) ui.more.style.top = (ui.bar.offsetTop + ui.bar.offsetHeight + 8) + 'px'; }
    var popKind = '';
    function openPop(kind) { if (!ui.pop) return; if (popKind === kind && !ui.pop.hidden) { closePop(); return; } popKind = kind; ui.pop.hidden = false; refreshPop(); }
    function closePop() { if (!ui.pop) return; popKind = ''; ui.pop.hidden = true; }
    function refreshPop() {
      var p = ui.pop; if (!p || p.hidden) return;
      var head = function (t) { return '<div class="dpc-pop-h"><b>' + t + '</b><button type="button" class="dpc-x" data-act="pop-close" aria-label="關閉">' + svg('close') + '</button></div>'; };
      if (popKind === 'brush') {
        p.innerHTML = head('筆刷') + '<div class="dpc-brushes">' + BRUSHES.filter(function (b) { return !opts.brushes || opts.brushes.indexOf(b.id) >= 0; }).map(function (b) {
          var ok = brushOk(b.id);
          return '<button type="button" class="dpc-brush' + (st.brush === b.id ? ' on' : '') + (ok ? '' : ' locked') + '" data-act="pick-brush" data-id="' + b.id + '"><canvas data-sw="' + b.id + '"></canvas><b>' + b.zh + (ok ? '' : ' ' + svg('lock', 'dpc-i dpc-lk')) + '</b><small>' + (ok ? b.note : '商城筆刷・點一下去看看') + '</small></button>';
        }).join('') + '</div>';
        if (WB) p.querySelectorAll('canvas[data-sw]').forEach(function (c) { var id = c.getAttribute('data-sw'), b = BY[id]; swatchOf(c, b, st.color); });
      } else if (popKind === 'shape') {
        p.innerHTML = head('圖形') + '<div class="dpc-row">' + ['line', 'rect', 'ellipse'].map(function (k) { return '<button type="button" class="dpc-chip' + (st.tool === k ? ' on' : '') + '" data-act="pick-shape" data-id="' + k + '">' + svg(k) + (k === 'line' ? '直線' : k === 'rect' ? '矩形' : '圓形') + '</button>'; }).join('') +
          '<button type="button" class="dpc-chip' + (st.fillShape ? ' on' : '') + '" data-act="shape-fill">' + svg('fill') + (st.fillShape ? '實心' : '空心') + '</button></div><p class="dpc-note">按住 Shift 畫正方形、正圓。</p>';
      } else if (popKind === 'color') {
        var all = (opts.colors && opts.colors.length) ? opts.colors : SWATCH.slice(0, opts.maxColors || SWATCH.length), free = !(opts.colors && opts.colors.length) && !opts.maxColors, rgb = rgbOf(st.color);
        p.innerHTML = head('色盤') + '<div class="dpc-grid">' + all.map(function (c) { return '<button type="button" class="dpc-sw' + (c.toUpperCase() === st.color ? ' on' : '') + '" data-c="' + c + '" style="--c:' + c + '"></button>'; }).join('') + '</div>' +
          (free ? '<div class="dpc-sub">最近用過</div><div class="dpc-grid sm">' + recent.map(function (c) { return '<button type="button" class="dpc-sw" data-c="' + c + '" style="--c:' + c + '"></button>'; }).join('') + '</div>' +
            '<div class="dpc-sub">收藏的顏色 <button type="button" class="dpc-mini" data-act="fav">' + svg('star') + '收藏目前的顏色</button></div><div class="dpc-grid sm dpc-favs">' + (favs.length ? favs.map(function (c) { return '<span class="dpc-fav"><button type="button" class="dpc-sw" data-c="' + c + '" style="--c:' + c + '"></button><button type="button" class="dpc-unfav" data-act="unfav" data-c2="' + c + '" aria-label="拿掉這個收藏的顏色">×</button></span>'; }).join('') : '<small class="dpc-note">還沒有收藏</small>') + '</div>' +
            '<div class="dpc-sub">自訂</div><div class="dpc-rgb">' + ['R', 'G', 'B'].map(function (k, i) { return '<label><span>' + k + '</span><input type="range" min="0" max="255" value="' + rgb[i] + '" data-rgb="' + i + '"><b>' + rgb[i] + '</b></label>'; }).join('') +
            '<label class="hex"><span>HEX</span><input type="text" maxlength="7" value="' + st.color + '" data-hex spellcheck="false" autocomplete="off"><i style="--c:' + st.color + '"></i></label></div>'
            : '<p class="dpc-note">' + (opts.colors && opts.colors.length ? '缺色挑戰：這一回合只能用這幾個顏色。' : '房主限制了顏色數量。') + '</p>');
        p.querySelectorAll('[data-rgb]').forEach(function (inp) { inp.addEventListener('input', function () { var v = [0, 1, 2].map(function (i) { return +p.querySelector('[data-rgb="' + i + '"]').value; }); inp.nextElementSibling.textContent = inp.value; var h = hexOf(v[0], v[1], v[2]); st.color = h; var hx = p.querySelector('[data-hex]'); hx.value = h; hx.nextElementSibling.style.setProperty('--c', h); refreshUI(); }); inp.addEventListener('change', function () { setColor(st.color); }); });
        var hx = p.querySelector('[data-hex]'); if (hx) hx.addEventListener('change', function () { var v = hx.value.trim(); if (v[0] !== '#') v = '#' + v; if (okHex(v)) { setColor(v); refreshPop(); } else hx.value = st.color; });
      } else if (popKind === 'layers') {
        var L = layerList();
        p.innerHTML = head('圖層（' + L.length + '／' + MAX_LAYERS + '）') + '<div class="dpc-layers">' + L.slice().reverse().map(function (l) {
          return '<div class="dpc-ly' + (l.id === st.layer ? ' on' : '') + '"><button type="button" class="dpc-ly-v" data-act="ly-vis" data-id="' + l.id + '" aria-label="' + (l.vis ? '藏起來' : '顯示') + '">' + svg(l.vis ? 'eye' : 'eyeoff') + '</button>' +
            '<button type="button" class="dpc-ly-n" data-act="ly-sel" data-id="' + l.id + '"><canvas data-ly="' + l.id + '"></canvas><b>' + l.name + '</b></button>' +
            '<button type="button" class="dpc-ly-b" data-act="ly-up" data-id="' + l.id + '" aria-label="往上">' + svg('up') + '</button><button type="button" class="dpc-ly-b" data-act="ly-down" data-id="' + l.id + '" aria-label="往下">' + svg('down') + '</button>' +
            (L.length > 1 ? '<button type="button" class="dpc-ly-b" data-act="ly-del" data-id="' + l.id + '" aria-label="刪除圖層">' + svg('trash') + '</button>' : '') + '</div>';
        }).join('') + '</div><button type="button" class="dpc-wide" data-act="ly-add"' + (L.length >= MAX_LAYERS ? ' disabled' : '') + '>' + svg('plus') + '新增圖層</button>';
        p.querySelectorAll('canvas[data-ly]').forEach(function (c) { var id = +c.getAttribute('data-ly'), lcv = LC[id]; c.width = 64; c.height = 48; var x = c.getContext('2d'); x.fillStyle = paperColor(draw.bg); x.fillRect(0, 0, 64, 48); if (lcv) x.drawImage(lcv.cv, 0, 0, 64, 48); });
      } else if (popKind === 'clear') {
        p.innerHTML = head('清空畫布？') + '<p class="dpc-note">所有圖層都會清空。可以按「復原」救回來。</p><div class="dpc-row"><button type="button" class="dpc-chip" data-act="pop-close">先不要</button><button type="button" class="dpc-chip dpc-danger on" data-act="clear-yes">清空</button></div>';
      }
    }
    function swatchOf(c, b, color) {
      var w = 96, h = 30; c.width = w * 2; c.height = h * 2; c.style.width = w + 'px'; c.style.height = h + 'px';
      var x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
      var pts = []; for (var i = 0; i <= 22; i++) { var t = i / 22; pts.push([0.08 + t * 0.84, 0.55 - Math.sin(t * Math.PI * 1.6) * 0.25, i * 14, 0]); }
      var o = { t: 's', b: b.id, c: color, s: b.id === 'pixel' ? 16 : Math.max(8, b.size) * 3.2, a: 1, seed: 5, pts: pts };
      drawStroke(x, o, c.width, c.height, null, null);
    }
    function refreshUI() {
      if (!ui.bar) return;
      ui.bar.querySelectorAll('[data-tool]').forEach(function (b) {
        var t = b.getAttribute('data-tool'), on = t === st.tool || (t === 'shape' && ['line', 'rect', 'ellipse'].indexOf(st.tool) >= 0);
        b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
        if (t === 'brush') b.querySelector('span').textContent = (BY[st.brush] || BY.pencil).zh;
      });
      if (ui.mb) {
        // 「更多」裡的工具正在用：膠囊上的「更多」換成那個工具的圖示和名字，一眼看得出現在拿的是什麼
        var sec = ui.more.querySelector('.dpc-btn.on[data-tool]');
        ui.mb.classList.toggle('on', !!sec);
        ui.mb.innerHTML = sec ? sec.innerHTML : svg('more') + '<span>更多</span>';
      }
      var u = ui.bar.querySelector('[data-act="undo"]'), r = ui.bar.querySelector('[data-act="redo"]');
      if (u) u.disabled = !draw.ops.length; if (r) r.disabled = !redo.length;
      ui.side.querySelectorAll('.dpc-sw').forEach(function (b) {
        var color = b.getAttribute('data-c').toUpperCase(), active = color === st.color;
        b.classList.toggle('on', active); b.setAttribute('aria-pressed', String(active));
        b.setAttribute('aria-label', '選擇顏色 ' + color);
      });
      ui.side.querySelector('.dpc-cur').setAttribute('aria-label', '色盤，目前顏色 ' + st.color);
      var cur = ui.side.querySelector('.dpc-cur i'); if (cur) cur.style.background = st.color;
      var si = ui.side.querySelector('[data-k="size"]'), ai = ui.side.querySelector('[data-k="alpha"]');
      if (si && +si.value !== st.size) si.value = st.size; if (ai && Math.round(+ai.value) !== Math.round(st.alpha * 100)) ai.value = Math.round(st.alpha * 100);
      var sv = ui.side.querySelector('[data-v="size"]'), av = ui.side.querySelector('[data-v="alpha"]'); if (sv) sv.textContent = st.size; if (av) av.textContent = Math.round(st.alpha * 100) + '%';
      var dot = ui.side.querySelector('.dpc-dot'); if (dot) { var px = Math.max(2, st.size * (cssW || 600) / LOGIC * (st.tool === 'eraser' ? 1.2 : 1)); dot.style.width = dot.style.height = Math.min(44, px) + 'px'; dot.style.background = st.tool === 'eraser' ? 'transparent' : st.color; dot.style.opacity = st.alpha; dot.classList.toggle('er', st.tool === 'eraser'); }
      wrap.classList.toggle('dpc-locked', !!st.locked);
    }
    var zoomReset;
    function refreshZoom() {
      if (opts.onZoom) opts.onZoom(st.view.z);
      if (!zoomReset && st.view.z > 1) {
        zoomReset = el('button', 'dpc-zoom-reset');
        zoomReset.type = 'button';
        zoomReset.onclick = function () { st.view.z = 1; centerView(); redraw(); refreshZoom(); };
        stage.appendChild(zoomReset);
      }
      if (!zoomReset) return;
      zoomReset.hidden = st.view.z <= 1;
      var percent = Math.round(st.view.z * 100) + '%';
      zoomReset.textContent = percent + ' ↙';
      zoomReset.setAttribute('aria-label', '目前放大至 ' + percent + '，還原畫布大小');
    }

    // ── 鍵盤 ──
    function key(e) {
      if (destroyed || opts.readonly || wrap.closest('[inert]')) return;
      if (e.target && e.target.closest('button') && (e.key === ' ' || e.key === 'Enter')) return;
      var tag = (e.target && e.target.tagName) || ''; if (/INPUT|TEXTAREA|SELECT/.test(tag) || (e.target && e.target.isContentEditable)) return;
      if (!wrap.isConnected || wrap.offsetParent === null) return;
      var k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) redoOne(); else undo(); return; }
      if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redoOne(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (k === ' ') { P.space = true; stage.style.cursor = 'grab'; e.preventDefault(); return; }
      if (k === 'enter' && P.sel) { commitSel(); return; }
      if (k === 'escape') { if (P.sel) dropSel(); closePop(); setMore(false); return; }
      if (k === '[') { setSize(st.size - 2); return; } if (k === ']') { setSize(st.size + 2); return; }
      if (k === '=' || k === '+') { zoomBy(1.25); return; } if (k === '-') { zoomBy(0.8); return; } if (k === '0') { st.view.z = 1; centerView(); redraw(); refreshZoom(); return; }
      for (var i = 0; i < TOOLS.length; i++) if (TOOLS[i].key === k) { setTool(TOOLS[i].id); return; }
    }
    function keyUp(e) { if (e.key === ' ') { P.space = false; stage.style.cursor = st.tool === 'hand' ? 'grab' : 'crosshair'; } }

    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    function interrupted(e) {
      if (!pointers[e.pointerId]) return;
      delete pointers[e.pointerId];
      if (P.live && P.live.pid === e.pointerId) cancelLive();
      if (P.shape && P.shape.pid === e.pointerId) P.shape = null;
      if (P.lasso && P.lasso.pid === e.pointerId) P.lasso = null;
      if (P.pan && P.pan.pid === e.pointerId) P.pan = null;
      if (P.sel && P.sel.drag) P.sel.drag = null;
      if (touches().length < 2) pinch = null;
      redraw();
    }
    cv.addEventListener('pointercancel', interrupted);
    cv.addEventListener('lostpointercapture', interrupted);
    cv.addEventListener('pointerleave', function () { if (opts.blind) { P.tip = null; redraw(); } });
    cv.addEventListener('wheel', wheel, { passive: false });
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    doc.addEventListener('keydown', key); doc.addEventListener('keyup', keyUp);
    // 工具列、色塊列放不下要左右滑的時候：邊緣淡出（dpc-fl／dpc-fr），讓人知道後面還有
    function edges() {
      [ui.bar, ui.cols].forEach(function (el) {
        if (!el) return;
        var max = el.scrollWidth - el.clientWidth;
        el.classList.toggle('dpc-fl', max > 2 && el.scrollLeft > 2);
        el.classList.toggle('dpc-fr', max > 2 && el.scrollLeft < max - 2);
      });
    }
    // 有工具列的畫板：畫板量成剛好一張 4:3 的紙（外層扣掉工具膠囊和色卡），紙的四周不會留下另一種顏色的色帶；
    // 工具膠囊、紙、色卡靠在一起放在中間（.dpc-fitted）。唯讀的畫板（畫冊、猜的人看的畫）照外層的大小。
    function sizeStage() {
      if (!ui.bar || destroyed) return;
      var W = wrap.clientWidth, H = wrap.clientHeight; if (!W || !H) return;
      var cs = root.getComputedStyle(wrap), rg = parseFloat(cs.rowGap) || 0, cg = parseFloat(cs.columnGap) || 0;
      var side = root.getComputedStyle(ui.bar).display === 'grid';   // 寬又橫的畫板：工具在左、色卡在右
      var aw = side ? W - ui.bar.offsetWidth - ui.side.offsetWidth - cg * 2 : W;
      var ah = side ? H : H - ui.bar.offsetHeight - ui.side.offsetHeight - rg * 2;
      var w = Math.max(0, aw), h = w * ASPECT; if (h > ah) { h = Math.max(0, ah); w = h / ASPECT; }
      var sw = Math.floor(w) + 'px', sh = Math.floor(h) + 'px';
      if (stage.style.width !== sw) stage.style.width = sw;
      if (stage.style.height !== sh) stage.style.height = sh;
      wrap.classList.toggle('dpc-sidemode', side);
      if (moreOpen && ui.mb && !ui.mb.offsetWidth) setMore(false);
      else if (moreOpen) placeMore();
    }
    var ro = root.ResizeObserver ? new ResizeObserver(function () { if (fit()) redraw(); edges(); }) : null;
    if (ro) ro.observe(stage); else root.addEventListener('resize', function () { sizeStage(); if (fit()) redraw(); edges(); });
    buildUI();
    if (ui.bar) {
      ui.cols = ui.side && ui.side.querySelector('.dpc-colors'); ui.bar.addEventListener('scroll', edges, { passive: true }); if (ui.cols) ui.cols.addEventListener('scroll', edges, { passive: true }); edges();
      wrap.classList.add('dpc-fitted'); sizeStage();
      var rw = root.ResizeObserver ? new ResizeObserver(sizeStage) : null;
      if (rw) { rw.observe(wrap); rw.observe(ui.bar); rw.observe(ui.side); }
      ui.ro = rw;
    }
    fit(); redraw();

    var api = {
      el: wrap,
      zoom: function (scale) {
        if (typeof scale === 'number' && isFinite(scale) && !destroyed) zoomBy(clamp(scale, 1, 6) / st.view.z);
        return st.view.z;
      },
      toJSON: function (packed) { var d = { v: 1, bg: draw.bg, layers: draw.layers, ops: draw.ops.slice() }; return packed ? pack(d) : d; },
      load: function (d) { api.stopPlay(); draw = unpack(d); redo.length = 0; LC = {}; if (RW) rebuild(); fixLayer(); st.locked = !!(opts.oneStroke && strokesNow() >= 1); redraw(); refreshUI(); },
      image: function (o) { return image(api.toJSON(), o); },
      isEmpty: function () { return isEmpty(draw); },
      strokes: function () { return strokesNow(); },
      undo: undo, redo: redoOne, clear: clearAll,
      setTool: setTool, setBrush: setBrush, setColor: setColor, setSize: setSize, setAlpha: setAlpha,
      tool: function () { return st.tool; }, color: function () { return st.color; }, brush: function () { return st.brush; },
      lock: function (v) { st.locked = !!v; refreshUI(); }, locked: function () { return !!st.locked; },
      onion: function (d, a) { onion = d ? { draw: d, cv: null } : null; if (a != null) onionA = a; redraw(); },
      overlay: function (fn) { overlay = fn || null; redraw(); },
      play: play,
      stopPlay: function () { P.playId = (P.playId || 0) + 1; P.live = null; },
      /** 聯機觀看：直接放一個別人畫好的 op（不會觸發 onOp） */
      addOp: function (o) { if (!o) return; var c = {}; for (var k in o) c[k] = o[k]; if (c.t === 's' && typeof c.pts === 'string') c.pts = unpackPts(c.pts); push(c, true); },
      /** 聯機觀看：別人復原了 */
      popOp: function () { if (!draw.ops.length) return; var o = draw.ops.pop(); if (o.t === 'ly') { LC = {}; renderAll(); } else renderLayer(o.l, true); redraw(); },
      /** 聯機：拿掉某一筆（雙人共畫時，對方復原的是他自己那一筆，不一定是最後一筆）。u 是畫家那邊給每一筆的編號；找不到回傳 false */
      removeOp: function (u) {
        if (u == null) return false;
        for (var i = draw.ops.length - 1; i >= 0; i--) {
          if (draw.ops[i].u !== u) continue;
          var o = draw.ops.splice(i, 1)[0];
          if (o.t === 'ly' || o.t === 'tf' || o.l === '*') { LC = {}; renderAll(); fixLayer(); }
          else { dropChk(o.l, i); renderLayer(o.l, true); }
          if (opts.oneStroke) st.locked = strokesNow() >= 1;
          redraw(); refreshUI();
          return true;
        }
        return false;
      },
      /** 聯機觀看：正在畫的那一筆（null＝畫完了） */
      partial: function (o) {
        if (!o) { overlay = null; redraw(); return; }
        var c = {}; for (var k in o) c[k] = o[k]; if (typeof c.pts === 'string') c.pts = unpackPts(c.pts);
        overlay = function (x, w, h) { if (c.pts && c.pts.length) { x.save(); drawStroke(x, c, w, h, null, null); x.restore(); } };
        redraw();
      },
      flash: flash, redraw: redraw, fit: function () { RW = 0; fit(); redraw(); },
      /** 目前的檢視（測試、把畫布座標換成螢幕座標用） */
      _view: function () { return { x: st.view.x, y: st.view.y, z: st.view.z, w: cssW, h: cssH }; },
      destroy: function () {
        destroyed = true; clearInterval(fadeTimer); api.stopPlay();
        doc.removeEventListener('keydown', key); doc.removeEventListener('keyup', keyUp);
        if (ro) ro.disconnect(); if (ui.ro) ui.ro.disconnect();
        if (raf && root.cancelAnimationFrame) root.cancelAnimationFrame(raf);
        host.innerHTML = '';
      }
    };
    return api;
  }

  root.DPCanvas = { mount: mount, render: render, image: image, pack: pack, unpack: unpack, isEmpty: isEmpty, strokeCount: strokeCount, empty: emptyDraw,
    BRUSHES: BRUSHES, BY: BY, TOOLS: TOOLS, SWATCH: SWATCH, PAPER: PAPER, MAX_LAYERS: MAX_LAYERS, ASPECT: ASPECT, svg: svg,
    _packPts: packPts, _unpackPts: unpackPts };
})(window);
