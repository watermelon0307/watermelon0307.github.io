/* 傳話遊戲・圖形稿 → 一筆一筆的畫（os/dp-shapes.js）
 * 一般 <script> 是 window.DPShapes；Node 可以 require（測試）。不碰 DOM。
 *
 * AI 角色（模型或內建畫技）先出「圖形稿」，這裡把它變成畫板的畫作 JSON（dp-canvas.js 的 v1 格式）：
 * 輪廓變成有手感的筆畫（帶一點抖動、轉角稍微畫過頭），實心的地方變成色塊或蠟筆塗色，
 * 每一筆都有時間，所以畫冊回放、你畫我猜看 AI 作畫都是一筆一筆畫出來的。
 *
 * 圖形稿：{ shapes:[…] }，畫布 x 0～100、y 0～75（4:3）
 *   { t:'circle',  cx, cy, r }               { t:'ellipse', cx, cy, rx, ry }
 *   { t:'rect',    x0, y0, x1, y1 }          { t:'line', pts:[[x, y], …], smooth? }（開放的線）
 *   { t:'poly',    pts:[[x, y], …] }（封閉）  { t:'arc', cx, cy, r, a0, a1 }（角度，0＝右、順時針）
 *   { t:'dot',     cx, cy, r }（實心小圓點）
 *   共同欄位：fill（#RRGGBB，實心）、stroke（#RRGGBB 輪廓，預設墨色；'none'＝不要輪廓）、lw（線寬，畫布寬 100 時的單位，0.3～4）
 *
 *   DPShapes.parse(textOrObject)   → 檢查過、夾在範圍內的 shapes 陣列（模型回的內容不能直接信）；失敗回 []
 *   DPShapes.toDraw(shapes, style) → 畫作 JSON（style 見 STYLES；也可以自己給 { brush, jitter, speed, fill:'solid'|'hatch', seed }）
 *   DPShapes.STYLES                 → 幾種畫風（AI 人格會挑一種再微調）
 */
(function (root) {
  'use strict';
  var INK = '#2B2B33', MAXS = 90, MAXP = 80;
  var STYLES = {
    neat:   { brush: 'round',  jitter: 0.25, speed: 0.075, gap: [160, 380], fill: 'solid', fillAlpha: 0.95, lw: 0.6 },
    pencil: { brush: 'pencil', jitter: 0.5,  speed: 0.06,  gap: [200, 520], fill: 'hatch', fillAlpha: 0.9,  lw: 0.85, hatch: 1.6 },
    crayon: { brush: 'crayon', jitter: 0.7,  speed: 0.055, gap: [220, 600], fill: 'hatch', fillAlpha: 1,    lw: 0.9,  hatch: 2.2 },
    marker: { brush: 'marker', jitter: 0.45, speed: 0.08,  gap: [150, 420], fill: 'solid', fillAlpha: 0.8,  lw: 1.1 },
    messy:  { brush: 'round',  jitter: 1.4,  speed: 0.11,  gap: [90, 260],  fill: 'hatch', fillAlpha: 1,    lw: 0.8,  hatch: 3.4, wobble: 0.1 },
    tiny:   { brush: 'pencil', jitter: 0.6,  speed: 0.05,  gap: [300, 800], fill: 'none',  fillAlpha: 1,    lw: 0.8,  shrink: 0.7 }
  };

  // ───────── 小工具 ─────────
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function hex(c) { c = String(c || '').trim(); if (/^#[0-9a-f]{3}$/i.test(c)) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]; return /^#[0-9a-f]{6}$/i.test(c) ? c.toUpperCase() : ''; }
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function cx(v) { return clamp(num(v, 50), -5, 105); }
  function cy(v) { return clamp(num(v, 37.5), -5, 80); }
  function pts(a) {
    if (!Array.isArray(a)) return [];
    var out = [];
    for (var i = 0; i < a.length && out.length < MAXP; i++) { var p = a[i]; if (Array.isArray(p) && p.length >= 2 && isFinite(+p[0]) && isFinite(+p[1])) out.push([cx(p[0]), cy(p[1])]); else if (p && typeof p === 'object' && isFinite(+p.x) && isFinite(+p.y)) out.push([cx(p.x), cy(p.y)]); }
    return out;
  }

  // ───────── 檢查模型回的圖形稿 ─────────
  function parse(src) {
    var o = src;
    if (typeof src === 'string') {
      var s = src.replace(/```(?:json)?/gi, '').trim(), a = s.indexOf('{'), b = s.lastIndexOf('}'), a2 = s.indexOf('['), b2 = s.lastIndexOf(']');
      try { o = JSON.parse(a >= 0 && b > a && (a2 < 0 || a < a2) ? s.slice(a, b + 1) : s.slice(a2, b2 + 1)); } catch (e) { return []; }
    }
    var list = Array.isArray(o) ? o : (o && Array.isArray(o.shapes) ? o.shapes : []);
    var out = [];
    for (var i = 0; i < list.length && out.length < MAXS; i++) {
      var q = list[i]; if (!q || typeof q !== 'object') continue;
      var t = String(q.t || q.type || '').toLowerCase(), r = null;
      var fill = hex(q.fill), noStroke = String(q.stroke || '').toLowerCase() === 'none', stroke = noStroke ? '' : hex(q.stroke || q.color), lw = clamp(num(q.lw != null ? q.lw : q.sw, 0), 0, 4);
      if (t === 'circle' || t === 'dot') r = { t: t, cx: cx(q.cx), cy: cy(q.cy), r: clamp(num(q.r, 4), 0.3, 60) };
      else if (t === 'ellipse') r = { t: t, cx: cx(q.cx), cy: cy(q.cy), rx: clamp(num(q.rx, 6), 0.3, 70), ry: clamp(num(q.ry, 4), 0.3, 60) };
      else if (t === 'rect') {
        var x0 = num(q.x0 != null ? q.x0 : q.x, 0), y0 = num(q.y0 != null ? q.y0 : q.y, 0);
        var x1 = q.x1 != null ? num(q.x1, 0) : x0 + num(q.w != null ? q.w : q.width, 0), y1 = q.y1 != null ? num(q.y1, 0) : y0 + num(q.h != null ? q.h : q.height, 0);
        r = { t: t, x0: cx(Math.min(x0, x1)), y0: cy(Math.min(y0, y1)), x1: cx(Math.max(x0, x1)), y1: cy(Math.max(y0, y1)) };
        if (r.x1 - r.x0 < 0.3 || r.y1 - r.y0 < 0.3) r = null;
      } else if (t === 'line' || t === 'path' || t === 'polyline') { var P = pts(q.pts || q.points); if (P.length >= 2) r = { t: 'line', pts: P, smooth: !!q.smooth }; }
      else if (t === 'poly' || t === 'polygon') { var P2 = pts(q.pts || q.points); if (P2.length >= 3) r = { t: 'poly', pts: P2 }; }
      else if (t === 'arc') r = { t: t, cx: cx(q.cx), cy: cy(q.cy), r: clamp(num(q.r, 6), 0.5, 60), a0: num(q.a0, 0), a1: num(q.a1, 180) };
      if (!r) continue;
      if (fill && r.t !== 'line' && r.t !== 'arc') r.fill = fill;
      if (stroke) r.stroke = stroke; else if (noStroke && r.fill) r.stroke = 'none';
      if (r.t === 'dot') { r.fill = r.fill || stroke || INK; r.stroke = 'none'; }
      if (lw) r.lw = lw;
      out.push(r);
    }
    return out;
  }

  // ───────── 輪廓取樣（還沒抖動） ─────────
  function ellipsePts(x, y, rx, ry, R, over) {
    var n = clamp(Math.round((rx + ry) * 1.4), 14, 64), a0 = R() * Math.PI * 2, span = Math.PI * 2 * (1 + (over || 0)), out = [];
    for (var i = 0; i <= n; i++) { var a = a0 + span * i / n; out.push([x + Math.cos(a) * rx, y + Math.sin(a) * ry]); }
    return out;
  }
  function arcPts(s) {
    var a0 = s.a0 * Math.PI / 180, a1 = s.a1 * Math.PI / 180, n = clamp(Math.round(Math.abs(a1 - a0) * s.r * 0.7), 6, 48), out = [];
    for (var i = 0; i <= n; i++) { var a = a0 + (a1 - a0) * i / n; out.push([s.cx + Math.cos(a) * s.r, s.cy + Math.sin(a) * s.r]); }
    return out;
  }
  function resample(P, step, closed) {
    var src = closed ? P.concat([P[0]]) : P, out = [src[0]];
    for (var i = 1; i < src.length; i++) {
      var a = src[i - 1], b = src[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / step));
      for (var k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
    }
    return out;
  }
  /** Catmull-Rom：把幾個點連成順的曲線 */
  function smoothPts(P) {
    if (P.length < 3) return P;
    var out = [];
    for (var i = 0; i < P.length - 1; i++) {
      var p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
      for (var k = 0; k < 6; k++) {
        var t = k / 6, t2 = t * t, t3 = t2 * t;
        out.push([0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]);
      }
    }
    out.push(P[P.length - 1]);
    return out;
  }
  function rectPts(s, R) {
    // 從左上角開始順時針，每個角稍微畫過頭一點點
    var o = 0.6 + R() * 0.6, x0 = s.x0, y0 = s.y0, x1 = s.x1, y1 = s.y1;
    return [[x0, y0], [x1 + o, y0], [x1, y0 - o * 0.3], [x1, y1 + o], [x1 + o * 0.3, y1], [x0 - o, y1], [x0, y1 + o * 0.3], [x0, y0 - o * 0.5]];
  }
  /** 封閉圖形的頂點（給塗色用） */
  function outline(s, R) {
    if (s.t === 'circle' || s.t === 'dot') return ellipsePts(s.cx, s.cy, s.r, s.r, R, 0);
    if (s.t === 'ellipse') return ellipsePts(s.cx, s.cy, s.rx, s.ry, R, 0);
    if (s.t === 'rect') return [[s.x0, s.y0], [s.x1, s.y0], [s.x1, s.y1], [s.x0, s.y1]];
    if (s.t === 'poly') return s.pts;
    return null;
  }

  // ───────── 手感：低頻的抖動 ─────────
  function wobble(P, amt, R, closed) {
    if (!amt) return P;
    var n = P.length, ph1 = R() * 6.28, ph2 = R() * 6.28, f1 = 0.6 + R() * 1.2, f2 = 2 + R() * 2.5;
    return P.map(function (p, i) {
      var t = i / Math.max(1, n - 1), dx = Math.sin(ph1 + t * 6.28 * f1) * amt + Math.sin(ph2 + t * 6.28 * f2) * amt * 0.35, dy = Math.cos(ph2 + t * 6.28 * f1) * amt + Math.cos(ph1 + t * 6.28 * f2) * amt * 0.35;
      if (closed && (i === 0 || i === n - 1)) { dx *= 0.4; dy *= 0.4; }
      return [p[0] + dx + (R() - 0.5) * amt * 0.25, p[1] + dy + (R() - 0.5) * amt * 0.25];
    });
  }

  // ───────── 塗色：沿著掃描線來回塗 ─────────
  function hatch(poly, step, R, angle) {
    // 先轉一個角度，塗完再轉回來（斜斜的塗色比較像手塗）
    var ca = Math.cos(angle), sa = Math.sin(angle), rot = function (p) { return [p[0] * ca - p[1] * sa, p[0] * sa + p[1] * ca]; }, back = function (p) { return [p[0] * ca + p[1] * sa, -p[0] * sa + p[1] * ca]; };
    var Q = poly.map(rot), ys = Q.map(function (p) { return p[1]; }), ymin = Math.min.apply(null, ys), ymax = Math.max.apply(null, ys), out = [], dir = 1, line = [];
    for (var y = ymin + step * 0.5; y < ymax; y += step) {
      var xs = [];
      for (var i = 0, j = Q.length - 1; i < Q.length; j = i++) { var a = Q[i], b = Q[j]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); }
      if (xs.length < 2) continue;
      xs.sort(function (p, q) { return p - q; });
      var l = xs[0] + step * 0.25, r = xs[xs.length - 1] - step * 0.25; if (r <= l) continue;
      if (dir > 0) { line.push([l, y + (R() - 0.5) * step * 0.3]); line.push([r, y + (R() - 0.5) * step * 0.3]); } else { line.push([r, y + (R() - 0.5) * step * 0.3]); line.push([l, y + (R() - 0.5) * step * 0.3]); }
      dir = -dir;
      if (line.length >= 24) { out.push(line.map(back)); line = [line[line.length - 1]]; }
    }
    if (line.length > 1) out.push(line.map(back));
    return out;
  }
  function polyArea(P) { var a = 0; for (var i = 0, j = P.length - 1; i < P.length; j = i++) a += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return Math.abs(a / 2); }

  // ───────── 圖形稿 → 畫作 ─────────
  function toDraw(shapes, style) {
    style = Object.assign({}, STYLES.neat, typeof style === 'string' ? STYLES[style] : style || {});
    var R = rng(style.seed || 7), list = Array.isArray(shapes) ? shapes : parse(shapes), ops = [], t = 0;
    var shrink = style.shrink || 1, wob = style.wobble || 0, D = { dx: 0, dy: 0, k: 1, ox: 50, oy: 37.5 };
    // 畫得比較小（新手）：整張往中間縮；靈魂畫手：每個部件都歪一點、大小不太對（眼睛跑掉、耳朵太大）
    function tr(p) {
      var x = p[0], y = p[1];
      if (wob) { x = D.ox + (x - D.ox) * D.k + D.dx; y = D.oy + (y - D.oy) * D.k + D.dy; }
      if (shrink !== 1) { x = 50 + (x - 50) * shrink; y = 37.5 + (y - 37.5) * shrink; }
      return [x, y];
    }
    function center(s) { if (s.cx != null) return [s.cx, s.cy]; if (s.t === 'rect') return [(s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2]; var P = s.pts || [[50, 37.5]], x = 0, y = 0; P.forEach(function (p) { x += p[0]; y += p[1]; }); return [x / P.length, y / P.length]; }
    function nx(p) { return [+(clamp(p[0], -2, 102) / 100).toFixed(4), +(clamp(p[1], -2, 77) / 75).toFixed(4)]; }
    function stroke(P, color, lw, brush) {
      if (!P || P.length < 2) return;
      var speed = style.speed * (0.8 + R() * 0.4), tt = 0, out = [], prev = null;
      P.forEach(function (p) { var q = nx(p); if (prev) tt += Math.hypot((q[0] - prev[0]) * 100, (q[1] - prev[1]) * 75) / speed; out.push([q[0], q[1], Math.round(tt), 0]); prev = q; });
      t += style.gap[0] + R() * (style.gap[1] - style.gap[0]);
      ops.push({ t: 's', l: 1, b: brush || style.brush, c: color, s: Math.round(clamp(lw, 0.3, 4) * 10 * 10) / 10, a: 1, seed: 1 + Math.floor(R() * 2e9), at: Math.round(t), pts: out });
      t += tt;
    }
    function solid(s, color) {
      t += style.gap[0] * 0.6 + R() * 100;
      var o = { t: 'sh', l: 1, c: color, s: 1, a: style.fillAlpha, fill: true, at: Math.round(t) };
      if (s.t === 'rect') { var a = nx(tr([s.x0, s.y0])), b = nx(tr([s.x1, s.y1])); o.k = 'rect'; o.x0 = a[0]; o.y0 = a[1]; o.x1 = b[0]; o.y1 = b[1]; }
      else if (s.t === 'circle' || s.t === 'dot' || s.t === 'ellipse') { var rx = s.rx || s.r, ry = s.ry || s.r, c = tr([s.cx, s.cy]), a2 = nx([c[0] - rx * shrink, c[1] - ry * shrink]), b2 = nx([c[0] + rx * shrink, c[1] + ry * shrink]); o.k = 'ellipse'; o.x0 = a2[0]; o.y0 = a2[1]; o.x1 = b2[0]; o.y1 = b2[1]; }
      else { o.k = 'poly'; o.pts = s.pts.map(function (p) { return nx(tr(p)); }); }
      ops.push(o); t += 260;
    }
    list.forEach(function (s) {
      var lw = (s.lw || style.lw) * (style.lwScale || 1), ink = s.stroke === 'none' ? '' : (s.stroke || INK);
      if (wob) { var c0 = center(s); D = { ox: c0[0], oy: c0[1], k: 1 + (R() - 0.4) * wob * 5, dx: (R() - 0.5) * wob * 40, dy: (R() - 0.5) * wob * 30 }; }
      // 1 塗色
      if (s.fill) {
        var poly = outline(s, R);
        if (s.t === 'dot' || style.fill === 'solid' || (poly && polyArea(poly) < 14)) solid(s, s.fill);
        else if (style.fill === 'hatch' && poly) {
          var P = poly.map(tr), step = (style.hatch || 2) * (0.85 + R() * 0.3);
          hatch(P, step, R, (R() - 0.5) * 0.9).forEach(function (h) { stroke(wobble(h, style.jitter * 0.3, R, false), s.fill, Math.max(lw, step * 0.75), style.brush === 'pencil' ? 'crayon' : style.brush); });
        } else if (style.fill !== 'none') solid(s, s.fill);
      }
      // 2 輪廓
      if (!ink) return;
      var base = s.t === 'circle' ? ellipsePts(s.cx, s.cy, s.r, s.r, R, 0.06 + R() * 0.08)
        : s.t === 'ellipse' ? ellipsePts(s.cx, s.cy, s.rx, s.ry, R, 0.05 + R() * 0.08)
        : s.t === 'rect' ? resample(rectPts(s, R), 2.2, false)
        : s.t === 'poly' ? resample(s.pts, 2.2, true)
        : s.t === 'line' ? resample(s.smooth ? smoothPts(s.pts) : s.pts, 2, false)
        : s.t === 'arc' ? arcPts(s) : null;
      if (!base) return;
      var size = s.t === 'circle' ? s.r : s.t === 'ellipse' ? (s.rx + s.ry) / 2 : 10;
      stroke(wobble(base.map(tr), style.jitter * clamp(size / 14, 0.35, 1.4), R, s.t !== 'line' && s.t !== 'arc'), ink, lw);
    });
    return { v: 1, bg: style.bg || 'cream', layers: [{ id: 1, name: '圖層 1', vis: true, op: 1 }], ops: ops };
  }
  /** 整張畫要畫多久（毫秒，照 at 與每一筆的時間） */
  function duration(d) {
    var end = 0; (d && d.ops || []).forEach(function (o) { var e = (o.at || 0) + (o.t === 's' && o.pts && o.pts.length ? o.pts[o.pts.length - 1][2] : 200); if (e > end) end = e; });
    return end;
  }
  /** 把整張畫的時間拉長或縮短成 ms（你畫我猜：AI 作畫要配合回合時間） */
  function retime(d, ms) {
    var cur = duration(d); if (!cur || !ms) return d;
    var k = ms / cur;
    return { v: d.v, bg: d.bg, layers: d.layers, ops: d.ops.map(function (o) { var c = {}; for (var key in o) c[key] = o[key]; if (c.at != null) c.at = Math.round(c.at * k); if (c.t === 's' && Array.isArray(c.pts)) c.pts = c.pts.map(function (p) { return [p[0], p[1], Math.round(p[2] * k), p[3]]; }); return c; }) };
  }

  var API = { parse: parse, toDraw: toDraw, duration: duration, retime: retime, STYLES: STYLES, INK: INK, _hatch: hatch, _rng: rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.DPShapes = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
