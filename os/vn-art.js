/* 餘溫 · 視覺小說模式的美術（window.VNArt）
   全部用程式畫，不用外部圖片：
   - palette(opts)：從聊天主題的深淺與色相，壓成低飽和的單色調（夜：靛藍；日：霧紫）
   - scene(kind, w, h, pal, seed)：全螢幕場景（SVG 字串）；依畫面比例重新構圖，直向、橫向都不會被裁掉重點
       night 雪夜街燈｜dusk 黃昏天台｜day 午後窗邊｜dawn 清晨海岸
   - fx(kind, n)：氛圍粒子（只用 transform／opacity 的 CSS 動畫）：snow rain dust petal leaf firefly
   - grain()：網點＋顆粒的印刷質感（一張靜態小圖，疊一次就好）
   - silhouette(o)：沒有立繪時的「剪影名片」：依性別換髮型、輪廓光、身後一枚淡淡的名字印
   - pick(now)：依時段與月份選場景與粒子
   這些圖只當作餘溫自己的佈景；角色立繪由使用者上傳。 */
(function () {
  'use strict';
  if (window.VNArt) return;

  // ---------- 顏色 ----------
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function hsl2rgb(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360; s = clamp(s, 0, 100) / 100; l = clamp(l, 0, 100) / 100;
    if (!s) { var v = Math.round(l * 255); return [v, v, v]; }
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    function f(t) { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }
    return [Math.round(f(h + 1 / 3) * 255), Math.round(f(h) * 255), Math.round(f(h - 1 / 3) * 255)];
  }
  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0, d = mx - mn;
    if (d) { s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
    return [h, s * 100, l * 100];
  }
  function parse(c) {
    c = String(c || '').trim();
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
    if (m) { var x = m[1]; if (x.length === 3) x = x[0] + x[0] + x[1] + x[1] + x[2] + x[2]; var n = parseInt(x, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
    m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/i.exec(c);
    if (m) return [+m[1], +m[2], +m[3]];
    m = /hsla?\(\s*([\d.]+)[ ,]+([\d.]+)%[ ,]+([\d.]+)%/i.exec(c);
    if (m) return hsl2rgb(+m[1], +m[2], +m[3]);
    return null;
  }
  function hex(rgb) { return '#' + rgb.map(function (v) { var s = Math.round(clamp(v, 0, 255)).toString(16); return s.length < 2 ? '0' + s : s; }).join(''); }
  function mix(a, b, t) { var A = parse(a) || [0, 0, 0], B = parse(b) || [0, 0, 0]; return hex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]); }
  function rgba(c, a) { var A = parse(c) || [0, 0, 0]; return 'rgba(' + A[0] + ',' + A[1] + ',' + A[2] + ',' + (+a).toFixed(3) + ')'; }
  function H(h, s, l) { return hex(hsl2rgb(h, s, l)); }
  function hueOf(c) { var A = parse(c); if (!A) return null; var x = rgb2hsl(A[0], A[1], A[2]); return x[1] < 12 ? null : x[0]; }
  function lum(c) { var A = parse(c) || [0, 0, 0]; var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(A[0]) + 0.7152 * f(A[1]) + 0.0722 * f(A[2]); }

  /** 主題 → 低飽和單色調。opts：{ dark, accent（主題重點色，可省）, hue（直接指定色相） } */
  function palette(o) {
    o = o || {};
    var dark = o.dark !== false, h = o.hue != null ? o.hue : hueOf(o.accent);
    if (h == null) h = dark ? 228 : 252;
    // 太鮮的暖色（紅、橘）往冷一點靠：佈景要安靜，不要搶人物
    var warm = h < 40 || h > 330;
    var s = warm ? 22 : 30;
    if (dark) return {
      tone: 'night', hue: h, dark: true,
      deep: H(h, s + 6, 6), mid: H(h, s, 17), light: H(h, s - 6, 44), glow: H(h, 46, 90), haze: H(h, s - 8, 30),
      sil: H(h, s + 4, 9), ink: '#F2F4FD', sub: H(h, 24, 78)
    };
    return {
      tone: 'day', hue: h, dark: false,
      deep: H(h, 14, 34), mid: H(h, 16, 62), light: H(h, 22, 86), glow: '#FFFFFF', haze: H(h, 20, 92),
      sil: H(h, 14, 46), ink: H(h, 26, 15), sub: H(h, 14, 36)
    };
  }

  // ---------- 亂數（同一個種子畫出同一張圖） ----------
  function rng(seed) {
    var h = 2166136261; seed = String(seed || 'warmth');
    for (var i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
  }
  function f1(x) { return (Math.round(x * 10) / 10).toString(); }
  function svgWrap(w, h, defs, body) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + f1(w) + ' ' + f1(h) + '" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><defs>' + defs + '</defs>' + body + '</svg>';
  }
  function lg(id, stops, x2, y2) {
    return '<linearGradient id="' + id + '" x1="0" y1="0" x2="' + (x2 == null ? 0 : x2) + '" y2="' + (y2 == null ? 1 : y2) + '">' + stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>'; }).join('') + '</linearGradient>';
  }
  function rg(id, stops, cx, cy, r) {
    return '<radialGradient id="' + id + '" cx="' + (cx == null ? 0.5 : cx) + '" cy="' + (cy == null ? 0.5 : cy) + '" r="' + (r == null ? 0.5 : r) + '">' + stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>'; }).join('') + '</radialGradient>';
  }

  // 遠方的城市：一排高低不一的樓，少數窗戶亮著
  function skyline(R, w, base, hMin, hMax, fill, win, winOp, from, to, gapP) {
    var s = '', x = from;
    while (x < to) {
      var bw = Math.max(14, w * (0.024 + R() * 0.05)), bh = hMin + R() * (hMax - hMin);
      if (R() < (gapP || 0)) { x += bw * 0.6; continue; }
      var y = base - bh;
      s += '<rect x="' + f1(x) + '" y="' + f1(y) + '" width="' + f1(bw + 0.6) + '" height="' + f1(bh + 2) + '" fill="' + fill + '"/>';
      if (R() < 0.22) s += '<rect x="' + f1(x + bw * 0.42) + '" y="' + f1(y - bh * 0.12) + '" width="' + f1(Math.max(1.2, bw * 0.06)) + '" height="' + f1(bh * 0.12) + '" fill="' + fill + '"/>';
      if (win) {
        var cols = Math.max(1, Math.floor(bw / 7)), rows = Math.max(1, Math.floor(bh / 9));
        for (var r = 1; r < rows; r++) for (var c = 0; c < cols; c++) if (R() < 0.07) s += '<rect x="' + f1(x + 3 + c * ((bw - 4) / cols)) + '" y="' + f1(y + r * 9) + '" width="2.2" height="3" fill="' + win + '" opacity="' + f1(winOp * (0.5 + R() * 0.5)) + '"/>';
      }
      x += bw;
    }
    return s;
  }

  // ---------- 場景 ----------
  var SCENES = {
    // 雪夜街燈：路燈在一側，遠方城市的燈很淡，地上一片燈光
    night: function (w, h, P, R) {
      var port = h > w, m = Math.min(w, h), hor = h * (port ? 0.6 : 0.62), gnd = h * (port ? 0.8 : 0.82);
      var lx = w * (port ? 0.2 : 0.17), ltop = h * (port ? 0.27 : 0.2), mx = w * (port ? 0.78 : 0.8), my = h * (port ? 0.12 : 0.15), mr = m * 0.034;
      var sky0 = P.dark ? P.deep : mix(P.mid, P.light, 0.35), sky1 = P.dark ? P.mid : P.light, sky2 = P.dark ? mix(P.mid, P.light, 0.38) : mix(P.light, P.glow, 0.55);
      var far = P.dark ? mix(P.mid, P.deep, 0.45) : mix(P.mid, P.light, 0.45), near = P.dark ? P.sil : P.sil;
      var d = lg('sky', [[0, sky0], [0.58, sky1], [1, sky2]]) +
        rg('moonH', [[0, P.glow, 0.5], [0.25, P.glow, 0.16], [1, P.glow, 0]]) +
        rg('lampG', [[0, P.glow, P.dark ? 0.62 : 0.85], [0.18, P.glow, P.dark ? 0.26 : 0.45], [1, P.glow, 0]]) +
        lg('cone', [[0, P.glow, P.dark ? 0.2 : 0.36], [1, P.glow, 0]]) +
        lg('fog', [[0, P.haze, 0], [0.55, P.haze, P.dark ? 0.55 : 0.6], [1, P.haze, 0]]) +
        lg('snow', [[0, P.dark ? P.light : P.glow, 0], [0.3, P.dark ? P.light : P.glow, P.dark ? 0.22 : 0.5], [1, P.dark ? P.mid : P.light, P.dark ? 0.5 : 0.8]]) +
        rg('vig', [[0.55, P.deep, 0], [1, P.deep, P.dark ? 0.72 : 0.32]], 0.5, 0.42, 0.78);
      var b = '<rect width="' + f1(w) + '" height="' + f1(h) + '" fill="url(#sky)"/>';
      // 月亮與月暈
      b += '<circle cx="' + f1(mx) + '" cy="' + f1(my) + '" r="' + f1(mr * 9) + '" fill="url(#moonH)"/>';
      b += '<circle cx="' + f1(mx) + '" cy="' + f1(my) + '" r="' + f1(mr) + '" fill="' + P.glow + '" opacity="' + (P.dark ? 0.82 : 0.95) + '"/>';
      b += '<circle cx="' + f1(mx + mr * 0.42) + '" cy="' + f1(my - mr * 0.18) + '" r="' + f1(mr * 0.92) + '" fill="' + sky0 + '" opacity="' + (P.dark ? 0.5 : 0.3) + '"/>';
      // 遠景城市（兩層）＋霧
      b += skyline(R, w, hor + h * 0.02, h * 0.05, h * 0.2, far, P.glow, P.dark ? 0.55 : 0.45, -20, w + 20, 0.08);
      b += '<rect x="0" y="' + f1(hor - h * 0.12) + '" width="' + f1(w) + '" height="' + f1(h * 0.2) + '" fill="url(#fog)"/>';
      b += skyline(R, w, gnd - h * 0.03, h * 0.08, h * 0.26, mix(far, near, 0.55), P.glow, P.dark ? 0.75 : 0.5, -20, w * (port ? 0.34 : 0.3), 0.15);
      b += skyline(R, w, gnd - h * 0.03, h * 0.06, h * 0.22, mix(far, near, 0.55), P.glow, P.dark ? 0.75 : 0.5, w * (port ? 0.92 : 0.9), w + 20, 0.1);
      // 地面積雪＋一圈燈光
      b += '<rect x="0" y="' + f1(gnd - h * 0.035) + '" width="' + f1(w) + '" height="' + f1(h - gnd + h * 0.04) + '" fill="url(#snow)"/>';
      b += '<ellipse cx="' + f1(lx + w * 0.02) + '" cy="' + f1(gnd + h * 0.035) + '" rx="' + f1(m * 0.34) + '" ry="' + f1(h * 0.03) + '" fill="' + P.glow + '" opacity="' + (P.dark ? 0.16 : 0.34) + '"/>';
      // 欄杆（低低的一排，在路燈後面）
      var ry = gnd - h * 0.05, rx0 = -10, rx1 = w * (port ? 0.62 : 0.5), step = Math.max(14, m * 0.032);
      b += '<rect x="' + f1(rx0) + '" y="' + f1(ry) + '" width="' + f1(rx1 - rx0) + '" height="2.2" fill="' + near + '" opacity=".85"/>';
      b += '<rect x="' + f1(rx0) + '" y="' + f1(ry + h * 0.022) + '" width="' + f1(rx1 - rx0) + '" height="1.4" fill="' + near + '" opacity=".7"/>';
      for (var x = rx0; x < rx1; x += step) b += '<rect x="' + f1(x) + '" y="' + f1(ry) + '" width="1.6" height="' + f1(h * 0.05) + '" fill="' + near + '" opacity=".8"/>';
      // 路燈：燈柱、燈臂、燈罩、光暈、光錐
      var pw = Math.max(3, m * 0.008), hx = lx + m * 0.06, hy = ltop + m * 0.012;
      b += '<polygon points="' + f1(hx - m * 0.012) + ',' + f1(hy + m * 0.02) + ' ' + f1(hx + m * 0.012) + ',' + f1(hy + m * 0.02) + ' ' + f1(hx + m * 0.2) + ',' + f1(gnd + h * 0.03) + ' ' + f1(hx - m * 0.2) + ',' + f1(gnd + h * 0.03) + '" fill="url(#cone)"/>';
      b += '<circle cx="' + f1(hx) + '" cy="' + f1(hy + m * 0.02) + '" r="' + f1(m * 0.3) + '" fill="url(#lampG)"/>';
      b += '<rect x="' + f1(lx - pw / 2) + '" y="' + f1(ltop) + '" width="' + f1(pw) + '" height="' + f1(gnd - ltop + h * 0.02) + '" fill="' + near + '"/>';
      b += '<rect x="' + f1(lx - pw * 1.6) + '" y="' + f1(gnd - h * 0.02) + '" width="' + f1(pw * 3.2) + '" height="' + f1(h * 0.03) + '" rx="1.5" fill="' + near + '"/>';
      b += '<path d="M' + f1(lx) + ' ' + f1(ltop + m * 0.01) + ' q' + f1(m * 0.01) + ' ' + f1(-m * 0.03) + ' ' + f1(m * 0.06) + ' ' + f1(-m * 0.01) + '" stroke="' + near + '" stroke-width="' + f1(pw * 0.75) + '" fill="none"/>';
      b += '<path d="M' + f1(hx - m * 0.02) + ' ' + f1(hy + m * 0.012) + ' L' + f1(hx - m * 0.012) + ' ' + f1(hy - m * 0.006) + ' L' + f1(hx + m * 0.012) + ' ' + f1(hy - m * 0.006) + ' L' + f1(hx + m * 0.02) + ' ' + f1(hy + m * 0.012) + 'Z" fill="' + near + '"/>';
      b += '<ellipse cx="' + f1(hx) + '" cy="' + f1(hy + m * 0.016) + '" rx="' + f1(m * 0.014) + '" ry="' + f1(m * 0.006) + '" fill="' + P.glow + '"/>';
      // 長椅（在燈旁邊）
      var bx = lx + m * (port ? 0.1 : 0.14), by = gnd - h * 0.012, bw = m * 0.16, bh = m * 0.03;
      b += '<rect x="' + f1(bx) + '" y="' + f1(by - bh) + '" width="' + f1(bw) + '" height="' + f1(m * 0.008) + '" fill="' + near + '"/>';
      b += '<rect x="' + f1(bx) + '" y="' + f1(by - bh * 2.1) + '" width="' + f1(bw) + '" height="' + f1(m * 0.006) + '" fill="' + near + '"/>';
      b += '<rect x="' + f1(bx) + '" y="' + f1(by - bh * 1.6) + '" width="' + f1(bw) + '" height="' + f1(m * 0.005) + '" fill="' + near + '"/>';
      [0.08, 0.92].forEach(function (k) { b += '<rect x="' + f1(bx + bw * k - 1) + '" y="' + f1(by - bh * 2.1) + '" width="2" height="' + f1(bh * 2.1) + '" fill="' + near + '"/>'; });
      // 地上的雪堆起伏
      var sd = 'M0 ' + f1(gnd + h * 0.01);
      for (var sx = 0; sx <= w + 40; sx += 40) sd += ' Q' + f1(sx + 20) + ' ' + f1(gnd + h * 0.01 - (R() * 6 + 2)) + ' ' + f1(sx + 40) + ' ' + f1(gnd + h * 0.01);
      b += '<path d="' + sd + ' V' + f1(h) + ' H0Z" fill="' + (P.dark ? P.light : P.glow) + '" opacity="' + (P.dark ? 0.08 : 0.28) + '"/>';
      b += '<rect width="' + f1(w) + '" height="' + f1(h) + '" fill="url(#vig)"/>';
      return svgWrap(w, h, d, b);
    },
    // 黃昏天台：低低的夕陽、電線、欄杆在前景，幾隻鳥
    dusk: function (w, h, P, R) {
      var port = h > w, m = Math.min(w, h), hor = h * (port ? 0.66 : 0.68), warm = (P.hue + 330) % 360;
      var sky0 = P.dark ? P.deep : P.mid, sky1 = P.dark ? mix(P.mid, H(warm, 26, 38), 0.45) : mix(P.light, H(warm, 40, 82), 0.45), sky2 = P.dark ? mix(P.light, H(warm, 40, 62), 0.5) : mix(P.glow, H(warm, 60, 90), 0.5);
      var sunx = w * (port ? 0.3 : 0.3), suny = hor - h * 0.075, sr = m * 0.07, far = P.dark ? mix(P.mid, P.deep, 0.35) : mix(P.mid, P.light, 0.35), near = P.sil;
      var d = lg('sky', [[0, sky0], [0.5, sky1], [0.9, sky2]]) + rg('sunH', [[0, P.glow, 0.7], [0.3, sky2, 0.4], [1, sky2, 0]]) +
        lg('fog', [[0, sky2, 0], [0.6, sky2, 0.65], [1, sky2, 0]]) + lg('floor', [[0, near, 0.85], [1, P.deep, 1]]) + lg('cl', [[0, P.glow, 0], [0.5, P.glow, 1], [1, P.glow, 0]], 1, 0) +
        rg('vig', [[0.55, P.deep, 0], [1, P.deep, P.dark ? 0.66 : 0.3]], 0.5, 0.45, 0.8);
      var b = '<rect width="' + f1(w) + '" height="' + f1(h) + '" fill="url(#sky)"/>';
      b += '<circle cx="' + f1(sunx) + '" cy="' + f1(suny) + '" r="' + f1(sr * 6) + '" fill="url(#sunH)"/>';
      b += '<circle cx="' + f1(sunx) + '" cy="' + f1(suny) + '" r="' + f1(sr) + '" fill="' + P.glow + '" opacity="' + (P.dark ? 0.7 : 0.9) + '"/>';
      // 雲：幾道細長的雲
      for (var c = 0; c < 6; c++) { var cy = h * (0.16 + R() * 0.34), cx = R() * w, cw = w * (0.3 + R() * 0.4), ch = Math.max(2, h * (0.003 + R() * 0.005)); b += '<rect x="' + f1(cx - cw / 2) + '" y="' + f1(cy) + '" width="' + f1(cw) + '" height="' + f1(ch) + '" rx="' + f1(ch / 2) + '" fill="url(#cl)" opacity="' + f1(P.dark ? 0.12 + R() * 0.12 : 0.35 + R() * 0.25) + '"/>'; }
      b += skyline(R, w, hor + h * 0.02, h * 0.04, h * 0.14, far, P.glow, 0.4, -20, w + 20, 0.05);
      b += '<rect x="0" y="' + f1(hor - h * 0.06) + '" width="' + f1(w) + '" height="' + f1(h * 0.12) + '" fill="url(#fog)"/>';
      // 電線桿＋電線
      var px = w * (port ? 0.86 : 0.88), ptop = h * 0.16;
      b += '<rect x="' + f1(px - 2) + '" y="' + f1(ptop) + '" width="4" height="' + f1(h - ptop) + '" fill="' + near + '"/>';
      b += '<rect x="' + f1(px - m * 0.06) + '" y="' + f1(ptop + h * 0.02) + '" width="' + f1(m * 0.12) + '" height="3" fill="' + near + '"/>';
      b += '<rect x="' + f1(px - m * 0.045) + '" y="' + f1(ptop + h * 0.05) + '" width="' + f1(m * 0.09) + '" height="2.4" fill="' + near + '"/>';
      [[0.02, 0.18], [0.05, 0.26], [0.02, 0.36]].forEach(function (k, i) {
        var y0 = ptop + h * k[0] + 1, x0 = px + (i % 2 ? -m * 0.045 : -m * 0.06) * (i === 2 ? -1 : 1);
        b += '<path d="M' + f1(x0) + ' ' + f1(y0) + ' Q' + f1(x0 - w * 0.5) + ' ' + f1(y0 + h * k[1] * 0.5) + ' ' + f1(-20) + ' ' + f1(y0 + h * (0.02 + i * 0.03)) + '" stroke="' + near + '" stroke-width="1.1" fill="none" opacity=".8"/>';
      });
      // 鳥
      for (var bi = 0; bi < 4; bi++) { var bx = w * (0.35 + R() * 0.4), by = h * (0.2 + R() * 0.16), bs = m * (0.008 + R() * 0.008); b += '<path d="M' + f1(bx - bs) + ' ' + f1(by - bs * 0.5) + ' Q' + f1(bx - bs * 0.4) + ' ' + f1(by - bs * 0.7) + ' ' + f1(bx) + ' ' + f1(by) + ' Q' + f1(bx + bs * 0.4) + ' ' + f1(by - bs * 0.7) + ' ' + f1(bx + bs) + ' ' + f1(by - bs * 0.5) + '" stroke="' + near + '" stroke-width="1.2" fill="none" opacity=".8"/>'; }
      // 天台地面＋欄杆
      var ry = h * (port ? 0.8 : 0.8), step = Math.max(16, m * 0.045);
      b += '<rect x="0" y="' + f1(ry + h * 0.07) + '" width="' + f1(w) + '" height="' + f1(h) + '" fill="url(#floor)"/>';
      b += '<rect x="0" y="' + f1(ry) + '" width="' + f1(w) + '" height="' + f1(Math.max(3, m * 0.008)) + '" fill="' + near + '"/>';
      b += '<rect x="0" y="' + f1(ry + h * 0.035) + '" width="' + f1(w) + '" height="2" fill="' + near + '" opacity=".85"/>';
      for (var x = 0; x < w; x += step) b += '<rect x="' + f1(x) + '" y="' + f1(ry) + '" width="2.2" height="' + f1(h * 0.075) + '" fill="' + near + '"/>';
      b += '<rect width="' + f1(w) + '" height="' + f1(h) + '" fill="url(#vig)"/>';
      return svgWrap(w, h, d, b);
    },
    // 午後窗邊：大窗格、斜斜的光、窗台上的一盆植物；地上有窗格的影子
    day: function (w, h, P, R) {
      var port = h > w, m = Math.min(w, h);
      var wx0 = w * (port ? 0.06 : 0.08), wx1 = w * (port ? 0.7 : 0.56), wy0 = h * (port ? 0.1 : 0.1), wy1 = h * (port ? 0.6 : 0.66);
      var wall0 = P.dark ? P.deep : P.mid, wall1 = P.dark ? P.mid : mix(P.mid, P.light, 0.5), paneA = P.dark ? mix(P.light, P.glow, 0.4) : P.glow, paneB = P.dark ? P.light : P.light, frame = P.sil;
      var d = lg('wall', [[0, wall0], [1, wall1]]) + lg('pane', [[0, paneA], [1, paneB]]) + lg('cl', [[0, '#FFFFFF', 0], [0.5, '#FFFFFF', 1], [1, '#FFFFFF', 0]], 1, 0) +
        lg('beam', [[0, P.glow, P.dark ? 0.22 : 0.42], [1, P.glow, 0]], 1, 1) +
        lg('floor', [[0, P.dark ? P.mid : mix(P.mid, P.light, 0.4)], [1, P.dark ? P.deep : P.mid]]) +
        rg('vig', [[0.5, P.deep, 0], [1, P.deep, P.dark ? 0.7 : 0.34]], 0.4, 0.4, 0.85);
      var b = '<rect width="' + f1(w) + '" height="' + f1(h) + '" fill="url(#wall)"/>';
      var fy = h * (port ? 0.74 : 0.78);
      b += '<rect x="0" y="' + f1(fy) + '" width="' + f1(w) + '" height="' + f1(h - fy) + '" fill="url(#floor)"/>';
      // 窗：外面是亮的天空與幾朵雲
      b += '<rect x="' + f1(wx0) + '" y="' + f1(wy0) + '" width="' + f1(wx1 - wx0) + '" height="' + f1(wy1 - wy0) + '" fill="url(#pane)"/>';
      for (var c = 0; c < 5; c++) { var ccw = (wx1 - wx0) * (0.3 + R() * 0.4), ccx = wx0 + R() * (wx1 - wx0), ccy = wy0 + (0.15 + R() * 0.55) * (wy1 - wy0), cch = Math.max(2, m * (0.006 + R() * 0.008)); b += '<rect x="' + f1(ccx - ccw / 2) + '" y="' + f1(ccy) + '" width="' + f1(ccw) + '" height="' + f1(cch) + '" rx="' + f1(cch / 2) + '" fill="url(#cl)" opacity="' + f1(P.dark ? 0.14 : 0.5) + '"/>'; }
      b += skyline(R, w, wy1, h * 0.03, h * 0.09, P.dark ? P.light : mix(P.light, P.mid, 0.35), null, 0, wx0, wx1, 0.1);
      // 窗框與窗格
      var cols = port ? 2 : 3, rows = 3, fw = Math.max(4, m * 0.014);
      b += '<rect x="' + f1(wx0 - fw) + '" y="' + f1(wy0 - fw) + '" width="' + f1(wx1 - wx0 + fw * 2) + '" height="' + f1(fw) + '" fill="' + frame + '"/>';
      b += '<rect x="' + f1(wx0 - fw) + '" y="' + f1(wy1) + '" width="' + f1(wx1 - wx0 + fw * 2) + '" height="' + f1(fw * 2.2) + '" fill="' + frame + '"/>';
      b += '<rect x="' + f1(wx0 - fw) + '" y="' + f1(wy0) + '" width="' + f1(fw) + '" height="' + f1(wy1 - wy0) + '" fill="' + frame + '"/>';
      b += '<rect x="' + f1(wx1) + '" y="' + f1(wy0) + '" width="' + f1(fw) + '" height="' + f1(wy1 - wy0) + '" fill="' + frame + '"/>';
      for (var i = 1; i < cols; i++) b += '<rect x="' + f1(wx0 + (wx1 - wx0) * i / cols - fw * 0.35) + '" y="' + f1(wy0) + '" width="' + f1(fw * 0.7) + '" height="' + f1(wy1 - wy0) + '" fill="' + frame + '"/>';
      for (var j = 1; j < rows; j++) b += '<rect x="' + f1(wx0) + '" y="' + f1(wy0 + (wy1 - wy0) * j / rows - fw * 0.3) + '" width="' + f1(wx1 - wx0) + '" height="' + f1(fw * 0.6) + '" fill="' + frame + '"/>';
      // 窗簾（右側）
      var cx0 = wx1 + fw, cx1 = cx0 + m * 0.09, cd = 'M' + f1(cx0) + ' ' + f1(wy0 - fw * 3) + ' H' + f1(cx1);
      cd += ' C' + f1(cx1 + m * 0.02) + ' ' + f1(h * 0.4) + ' ' + f1(cx1 - m * 0.03) + ' ' + f1(h * 0.55) + ' ' + f1(cx1 + m * 0.01) + ' ' + f1(fy + h * 0.02) + ' H' + f1(cx0 - m * 0.01) + ' C' + f1(cx0 + m * 0.02) + ' ' + f1(h * 0.5) + ' ' + f1(cx0 - m * 0.01) + ' ' + f1(h * 0.3) + ' ' + f1(cx0) + ' ' + f1(wy0) + 'Z';
      b += '<path d="' + cd + '" fill="' + frame + '" opacity="' + (P.dark ? 0.75 : 0.42) + '"/>';
      for (var k = 1; k < 4; k++) b += '<path d="M' + f1(cx0 + (cx1 - cx0) * k / 4) + ' ' + f1(wy0) + ' C' + f1(cx0 + (cx1 - cx0) * k / 4 + m * 0.012) + ' ' + f1(h * 0.4) + ' ' + f1(cx0 + (cx1 - cx0) * k / 4 - m * 0.012) + ' ' + f1(h * 0.55) + ' ' + f1(cx0 + (cx1 - cx0) * k / 4) + ' ' + f1(fy) + '" stroke="' + (P.dark ? P.deep : P.light) + '" stroke-width="1" fill="none" opacity=".35"/>';
      // 斜斜的光束與地上的窗影
      b += '<polygon points="' + f1(wx0) + ',' + f1(wy0) + ' ' + f1(wx1) + ',' + f1(wy0) + ' ' + f1(wx1 + w * 0.5) + ',' + f1(h) + ' ' + f1(wx0 + w * 0.32) + ',' + f1(h) + '" fill="url(#beam)"/>';
      var sk = w * 0.18;
      for (var q = 0; q < cols; q++) {
        var qx0 = wx0 + (wx1 - wx0) * q / cols + fw, qx1 = wx0 + (wx1 - wx0) * (q + 1) / cols - fw, qy0 = fy + h * 0.03, qy1 = h * 0.98;
        b += '<polygon points="' + f1(qx0 + sk * 0.5) + ',' + f1(qy0) + ' ' + f1(qx1 + sk * 0.5) + ',' + f1(qy0) + ' ' + f1(qx1 + sk * 1.3) + ',' + f1(qy1) + ' ' + f1(qx0 + sk * 1.3) + ',' + f1(qy1) + '" fill="' + P.glow + '" opacity="' + (P.dark ? 0.08 : 0.24) + '"/>';
      }
      // 窗台上的一盆植物
      var pxp = wx0 + (wx1 - wx0) * 0.18, pyp = wy1 - m * 0.002;
      b += '<path d="M' + f1(pxp - m * 0.035) + ' ' + f1(pyp - m * 0.06) + ' H' + f1(pxp + m * 0.035) + ' L' + f1(pxp + m * 0.026) + ' ' + f1(pyp) + ' H' + f1(pxp - m * 0.026) + 'Z" fill="' + frame + '"/>';
      for (var lf = 0; lf < 7; lf++) { var a = -150 + lf * 20 + R() * 10, L = m * (0.05 + R() * 0.05); b += '<ellipse cx="' + f1(pxp + Math.cos(a * Math.PI / 180) * L * 0.55) + '" cy="' + f1(pyp - m * 0.06 + Math.sin(a * Math.PI / 180) * L * 0.55) + '" rx="' + f1(L * 0.55) + '" ry="' + f1(m * 0.011) + '" transform="rotate(' + f1(a) + ' ' + f1(pxp + Math.cos(a * Math.PI / 180) * L * 0.55) + ' ' + f1(pyp - m * 0.06 + Math.sin(a * Math.PI / 180) * L * 0.55) + ')" fill="' + frame + '"/>'; }
      b += '<rect width="' + f1(w) + '" height="' + f1(h) + '" fill="url(#vig)"/>';
      return svgWrap(w, h, d, b);
    },
    // 清晨海岸：水平線、海面的細光、遠方的燈塔，一層薄霧
    dawn: function (w, h, P, R) {
      var port = h > w, m = Math.min(w, h), hor = h * (port ? 0.56 : 0.58);
      var sky0 = P.dark ? P.deep : P.mid, sky1 = P.dark ? P.mid : P.light, sky2 = P.dark ? mix(P.light, P.glow, 0.25) : P.glow;
      var sea0 = P.dark ? mix(P.mid, P.light, 0.25) : mix(P.light, P.mid, 0.2), sea1 = P.dark ? P.deep : P.mid, near = P.sil;
      var d = lg('sky', [[0, sky0], [0.65, sky1], [1, sky2]]) + lg('sea', [[0, sea0], [1, sea1]]) + rg('sunH', [[0, P.glow, 0.75], [0.35, sky2, 0.3], [1, sky2, 0]]) +
        lg('fog', [[0, sky2, 0], [0.5, sky2, 0.7], [1, sky2, 0]]) + rg('vig', [[0.55, P.deep, 0], [1, P.deep, P.dark ? 0.62 : 0.28]], 0.5, 0.45, 0.8);
      var b = '<rect width="' + f1(w) + '" height="' + f1(h) + '" fill="url(#sky)"/>';
      var sx = w * 0.62, sr = m * 0.09;
      b += '<circle cx="' + f1(sx) + '" cy="' + f1(hor) + '" r="' + f1(sr * 5) + '" fill="url(#sunH)"/>';
      b += '<circle cx="' + f1(sx) + '" cy="' + f1(hor) + '" r="' + f1(sr * 0.55) + '" fill="' + P.glow + '" opacity="' + (P.dark ? 0.6 : 0.9) + '"/>';
      b += '<rect x="0" y="' + f1(hor) + '" width="' + f1(w) + '" height="' + f1(h - hor) + '" fill="url(#sea)"/>';
      for (var i = 0; i < 46; i++) { var y = hor + (h - hor) * Math.pow(R(), 1.6), L = w * (0.02 + R() * 0.12) * (1 + (y - hor) / (h - hor)); var x = sx + (R() - 0.5) * w * (0.2 + (y - hor) / (h - hor) * 0.9); b += '<rect x="' + f1(x - L / 2) + '" y="' + f1(y) + '" width="' + f1(L) + '" height="' + f1(1 + (y - hor) / (h - hor) * 1.5) + '" fill="' + P.glow + '" opacity="' + f1(0.1 + R() * 0.35) + '"/>'; }
      // 遠方的岬角與燈塔
      var lx = w * (port ? 0.16 : 0.12);
      b += '<path d="M-10 ' + f1(hor) + ' Q' + f1(lx) + ' ' + f1(hor - h * 0.05) + ' ' + f1(lx + w * 0.16) + ' ' + f1(hor - h * 0.012) + ' T' + f1(lx + w * 0.3) + ' ' + f1(hor) + 'Z" fill="' + near + '" opacity=".85"/>';
      b += '<path d="M' + f1(lx + w * 0.06 - m * 0.008) + ' ' + f1(hor - h * 0.04) + ' L' + f1(lx + w * 0.06 - m * 0.005) + ' ' + f1(hor - h * 0.1) + ' H' + f1(lx + w * 0.06 + m * 0.005) + ' L' + f1(lx + w * 0.06 + m * 0.008) + ' ' + f1(hor - h * 0.04) + 'Z" fill="' + near + '"/>';
      b += '<circle cx="' + f1(lx + w * 0.06) + '" cy="' + f1(hor - h * 0.105) + '" r="' + f1(m * 0.006) + '" fill="' + P.glow + '"/>';
      b += '<rect x="0" y="' + f1(hor - h * 0.05) + '" width="' + f1(w) + '" height="' + f1(h * 0.1) + '" fill="url(#fog)"/>';
      // 近處的木棧道
      var py = h * 0.86;
      b += '<polygon points="' + f1(w * 0.55) + ',' + f1(py) + ' ' + f1(w + 10) + ',' + f1(py - h * 0.04) + ' ' + f1(w + 10) + ',' + f1(h) + ' ' + f1(w * 0.45) + ',' + f1(h) + '" fill="' + near + '" opacity=".9"/>';
      for (var p = 0; p < 6; p++) { var px = w * (0.6 + p * 0.08); b += '<rect x="' + f1(px) + '" y="' + f1(py - h * 0.05 - p * h * 0.006) + '" width="3" height="' + f1(h * 0.06) + '" fill="' + near + '"/>'; }
      b += '<rect width="' + f1(w) + '" height="' + f1(h) + '" fill="url(#vig)"/>';
      return svgWrap(w, h, d, b);
    }
  };

  /** 依時段（與月份）選場景、粒子、裝飾字 */
  function pick(now, force) {
    var d = now ? new Date(now) : new Date(), hr = d.getHours(), mo = d.getMonth() + 1;
    var kind = SCENES[force] ? force : hr >= 5 && hr < 8 ? 'dawn' : hr >= 8 && hr < 16 ? 'day' : hr >= 16 && hr < 19 ? 'dusk' : 'night';
    var season = mo === 12 || mo <= 2 ? 'winter' : mo <= 5 ? 'spring' : mo <= 8 ? 'summer' : 'autumn';
    var fx = kind === 'night' ? (season === 'winter' ? 'snow' : season === 'summer' ? 'firefly' : season === 'spring' ? 'petal' : 'rain')
      : kind === 'dusk' ? (season === 'autumn' ? 'leaf' : season === 'spring' ? 'petal' : season === 'winter' ? 'snow' : 'dust')
      : kind === 'day' ? 'dust' : 'dust';
    var word = { night: season === 'winter' ? 'Snowfall' : season === 'autumn' ? 'Rain' : 'Midnight', dusk: 'Afterglow', day: 'Afternoon', dawn: 'Daybreak' }[kind];
    return { kind: kind, fx: fx, word: word, season: season };
  }

  /** 粒子：每顆一個 <i>，CSS 變數帶位置、大小、速度；動畫只動 transform／opacity */
  function fx(kind, n, seed) {
    var R = rng('fx' + kind + (seed || '')), s = '';
    for (var i = 0; i < n; i++) {
      var x = (R() * 100).toFixed(2), sz, dur, dl, dx, op;
      switch (kind) {
        case 'snow': sz = 1.6 + Math.pow(R(), 2.2) * 4.6; dur = 9 + R() * 11; dx = (R() - 0.5) * 70; op = 0.35 + R() * 0.55; break;
        case 'rain': sz = 1; dur = 0.7 + R() * 0.5; dx = -14 - R() * 10; op = 0.18 + R() * 0.3; break;
        case 'petal': case 'leaf': sz = 5 + R() * 5; dur = 11 + R() * 9; dx = (R() - 0.2) * 120; op = 0.4 + R() * 0.45; break;
        case 'firefly': sz = 2 + R() * 2.5; dur = 6 + R() * 6; dx = (R() - 0.5) * 60; op = 0.5 + R() * 0.5; break;
        default: sz = 1.2 + R() * 2.4; dur = 14 + R() * 14; dx = (R() - 0.5) * 40; op = 0.25 + R() * 0.45;
      }
      dl = -(R() * dur);
      var y = kind === 'firefly' || kind === 'dust' ? (30 + R() * 60).toFixed(1) : '0';
      s += '<i style="--x:' + x + '%;--y:' + y + '%;--s:' + sz.toFixed(2) + 'px;--d:' + dur.toFixed(2) + 's;--dl:' + dl.toFixed(2) + 's;--dx:' + dx.toFixed(1) + 'px;--o:' + op.toFixed(2) + ';--r:' + Math.round(R() * 360) + 'deg"></i>';
    }
    return s;
  }

  /** 網點＋顆粒（靜態小圖塊） */
  var grainURI = null;
  function grain() {
    if (grainURI) return grainURI;
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><filter id="n" x="0" y="0"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 1.1 -.32"/></filter><rect width="180" height="180" filter="url(#n)"/></svg>';
    grainURI = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
    return grainURI;
  }

  // ---------- 剪影名片 ----------
  // 四分之三側身的半身剪影（臉朝光的那一側）：頭、耳、脖子、立領大衣；髮型三種：short（短髮）long（長髮過肩）bob（齊肩）。
  // 座標 400×600；只有靠光那一側描輪廓光，身後一枚淡淡的名字印。
  var HEAD = 'M214 104C252 104 280 132 282 176C284 204 276 224 266 236C256 252 238 266 220 270C208 272 196 268 188 260C180 252 174 240 170 228C166 222 161 215 159 207L161 199C156 197 152 193 152 188C152 184 155 180 158 176C156 164 154 150 158 138C166 116 188 104 214 104Z';
  var EAR = 'M258 188C268 182 276 190 274 204C272 216 264 222 258 220Z';
  var NECK = 'M188 250C190 274 188 292 180 308L264 308C254 290 250 268 252 240Z';
  var BODY = 'M178 300C150 312 112 322 84 338C56 354 40 380 34 420C28 470 24 540 22 600L384 600C380 540 374 470 366 420C358 380 340 354 312 340C290 328 272 314 262 300Z';
  var COAT = 'M178 300C166 318 164 338 172 356L210 420M264 300C276 318 278 338 270 356L224 420M196 310L216 366L242 310';
  var HAIR = {
    short: { front: 'M150 172C146 132 168 100 208 92C250 84 288 108 292 156C296 190 288 216 276 232C272 214 270 200 264 190C266 170 262 152 252 140C238 150 214 152 196 146C192 160 182 172 168 178C172 166 168 158 162 156C158 162 154 168 150 172Z', strands: 'M196 146C190 130 196 112 214 102M226 148C226 130 236 114 254 108M168 178C174 166 182 150 196 146' },
    long: { back: 'M206 86C270 84 302 140 300 214C298 290 310 360 332 424C302 434 270 428 248 412C256 362 254 320 248 290Z', front: 'M148 196C138 132 172 90 216 90C264 88 294 126 294 178C280 152 256 140 232 138C214 152 190 158 168 156C162 170 156 182 148 196ZM158 160C142 214 146 292 134 362C130 392 118 412 104 426C132 430 158 418 170 400C176 360 176 300 172 252Z', strands: 'M232 138C224 118 230 102 246 94M168 156C176 138 188 124 206 118M150 250C146 300 142 340 128 380' },
    bob: { front: 'M146 214C136 140 170 94 214 92C262 90 296 130 294 190C294 226 288 252 280 266C268 264 262 252 262 238C268 214 266 184 254 162C236 170 204 168 182 158C174 174 166 198 164 232C158 228 150 222 146 214Z', strands: 'M182 158C186 140 198 124 218 116M254 162C252 146 246 132 234 122M164 232C160 210 162 190 168 174' }
  };
  function silhouette(o) {
    o = o || {};
    var P = o.pal || palette({ dark: true }), id = 'vs' + Math.floor(Math.random() * 1e6).toString(36);
    var hair = HAIR[o.hair] || HAIR.bob, tint = o.tint || P.light, glyph = String(o.glyph || '').slice(0, 1);
    // 剪影本體是實心的（不透出後面的街景）；顏色帶一點這位角色頭像的色調
    var body = P.dark ? mix(P.sil, tint, 0.08) : mix(P.sil, tint, 0.16), shade = P.dark ? mix(body, '#000000', 0.25) : mix(body, P.deep, 0.25);
    var d = lg(id + 'f', [[0, body], [0.7, shade]]) +
      lg(id + 'v', [[0, P.glow, P.dark ? 0.12 : 0.18], [0.4, P.glow, 0], [1, P.glow, 0]], 1, 0) +
      rg(id + 'r', [[0, P.glow, P.dark ? 0.82 : 1], [0.45, P.glow, P.dark ? 0.4 : 0.62], [0.85, P.glow, 0]], 0.12, 0.22, 0.95) +
      rg(id + 'b', [[0, P.glow, P.dark ? 0.55 : 0.7], [0.6, P.glow, 0]], 0.95, 0.3, 0.7) +
      rg(id + 'h', [[0, P.glow, P.dark ? 0.18 : 0.34], [1, P.glow, 0]], 0.5, 0.5, 0.5) +
      lg(id + 'mg', [[0, '#fff'], [0.74, '#fff'], [1, '#fff', 0]]) +
      '<mask id="' + id + 'm" maskContentUnits="userSpaceOnUse"><rect x="-20" y="-20" width="440" height="640" fill="url(#' + id + 'mg)"/></mask>';
    var s = '<svg class="vn-sil" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false"><defs>' + d + '</defs>';
    s += '<ellipse cx="190" cy="200" rx="180" ry="180" fill="url(#' + id + 'h)"/>';
    if (glyph) s += '<text x="322" y="470" text-anchor="middle" font-size="140" font-family="\'Noto Serif TC\',\'Songti TC\',serif" fill="' + P.glow + '" opacity="' + (P.dark ? 0.05 : 0.12) + '">' + glyph.replace(/[<>&]/g, '') + '</text>';
    var parts = [hair.back, BODY, NECK, HEAD, EAR, hair.front].filter(Boolean), all = parts.map(function (p) { return '<path d="' + p + '"/>'; }).join('');
    s += '<g mask="url(#' + id + 'm)">';
    // 輪廓光：整個剪影往光源那邊錯開一點點，露出來的邊就是亮邊（只有外輪廓會亮，裡面的接縫不會）
    s += '<g transform="translate(-2.6 -1.6)" fill="url(#' + id + 'r)">' + all + '</g>';
    s += '<g transform="translate(2 0)" fill="url(#' + id + 'b)">' + all + '</g>';
    s += '<g fill="url(#' + id + 'f)">' + all + '</g>';
    // 靠光那一側的體積感
    s += '<path d="' + HEAD + '" fill="url(#' + id + 'v)"/><path d="' + BODY + '" fill="url(#' + id + 'v)"/>';
    // 大衣的領子、髮絲：很細的反光線
    s += '<path d="' + COAT + '" fill="none" stroke="' + P.glow + '" stroke-opacity="' + (P.dark ? 0.1 : 0.2) + '" stroke-width="1.2" stroke-linecap="round"/>';
    s += '<path d="' + hair.strands + '" fill="none" stroke="' + P.glow + '" stroke-opacity="' + (P.dark ? 0.2 : 0.3) + '" stroke-width="1.1" stroke-linecap="round"/>';
    s += '</g></svg>';
    return s;
  }
  function hairOf(gender) { var g = String(gender || ''); return /女|female|woman|girl|她/i.test(g) ? 'long' : /男|male|man|boy|他/i.test(g) ? 'short' : 'bob'; }

  // ---------- 表情的小符號（漫畫式，細線） ----------
  var EMOTE = {
    happy: '<path d="M6 16c3-6 9-6 12 0M26 10l2-5M30 14l5-2M30 20l5 1"/>',
    shy: '<path d="M6 20l4-4M12 20l4-4M18 20l4-4M27 8c0 5 3 7 6 7"/>',
    sad: '<path d="M20 4c-4 7-7 11-7 15a7 7 0 0 0 14 0c0-4-3-8-7-15z"/>',
    angry: '<path d="M8 8l6 6M14 8l-6 6M24 22l6 6M30 22l-6 6M8 22c4 0 6 2 6 6M30 8c-4 0-6-2-6-6"/>',
    surprised: '<path d="M20 4v18M20 30v1"/>'
  };
  function emote(k) { var p = EMOTE[k]; return p ? '<svg viewBox="0 0 40 36" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + p + '</g></svg>' : ''; }

  window.VNArt = {
    palette: palette, scene: function (kind, w, h, pal, seed) { var f = SCENES[kind] || SCENES.night; return f(Math.max(200, w), Math.max(200, h), pal, rng(seed || kind)); },
    kinds: Object.keys(SCENES), pick: pick, fx: fx, grain: grain, silhouette: silhouette, hairOf: hairOf, emote: emote,
    color: { parse: parse, mix: mix, rgba: rgba, hex: hex, hueOf: hueOf, lum: lum, hsl: H }
  };
})();
