/* 餘溫 · 視覺小說模式的美術（window.VNArt）
   全部用程式畫，不用外部圖片：
   - palette(opts)：從聊天主題的深淺與色相，壓成低飽和的單色調（夜：中間調的靛藍；日：霧紫）
   - scene(kind, w, h, pal, seed, lay)：全螢幕場景（SVG 字串）。lay 告訴場景「地平線在哪、人物站在哪一側」，
       道具（路燈、電線桿、窗、燈塔、月亮）一律放到人物的另一側，地面以下（名牌、對話框那一帶）不放直立的道具。
       night 雪夜街燈｜dusk 黃昏天台｜day 窗邊（上午／午後）｜dawn 清晨海岸
   - fx(kind, n)：氛圍粒子（只用 transform／opacity 的 CSS 動畫）：snow rain dust petal leaf firefly
   - grain()：網點＋顆粒的印刷質感（一張靜態小圖，疊一次就好）
   - card(o)：沒有立繪的角色用的「肖像窗」：拱形的直式窗，裡面是這位角色頭像徽章的顏色、徽章上的小圖案與那一個字，
       再壓進場景的色調。每位角色天生就不一樣，和有插畫頭像的角色（照片肖像窗）是同一套語言。
   - archMask()：肖像窗的形狀（上面是拱、下緣羽化），給 CSS mask 用
   - bake(src, pal, o)：把立繪／頭像預先壓進場景的色調（色相疊色、光源側的輪廓光、下緣的環境暗部），
       算一次存成圖片，舞台上就不必每一格做混色
   - thumb(kind, pal)：存檔格用的小場景
   - ambient()：程式產生的環境音（風雪、雨、海浪、室內），不用外部音檔
   - pick(now)：依時段與月份選場景、粒子、裝飾字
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
  // 一個顏色壓到指定的明度、飽和度（保留色相）：徽章的顏色拿來染肖像窗時用
  function retone(c, s, l) { var A = parse(c); if (!A) return null; var x = rgb2hsl(A[0], A[1], A[2]); return H(x[0], Math.min(x[1], s), l); }

  /** 主題 → 低飽和單色調。opts：{ dark, accent（主題重點色，可省）, hue（直接指定色相） } */
  function palette(o) {
    o = o || {};
    var dark = o.dark !== false, h = o.hue != null ? o.hue : hueOf(o.accent);
    if (h == null) h = dark ? 234 : 254;   // 主題是中性色：夜晚偏靛藍、白天偏霧紫
    // 太鮮的暖色（紅、橘）往冷一點靠：佈景要安靜，不要搶人物
    var warm = h < 40 || h > 330;
    var s = warm ? 20 : 30;
    // 夜：天空落在中間調（L 24～28），燈與雪是另一層高光；最深的地方也不到純黑
    if (dark) return {
      tone: 'night', hue: h, dark: true,
      deep: H(h, s + 10, 9), mid: H(h, s + 4, 25), light: H(h, s - 2, 52), glow: H(h, 54, 93), haze: H(h, s - 4, 40),
      sil: H(h, s + 8, 15), ink: '#F3F5FE', sub: H(h, 28, 80)
    };
    return {
      tone: 'day', hue: h, dark: false,
      deep: H(h, 16, 30), mid: H(h, 18, 60), light: H(h, 24, 86), glow: '#FFFFFF', haze: H(h, 22, 92),
      sil: H(h, 16, 46), ink: H(h, 28, 14), sub: H(h, 16, 34)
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
  function stops(list) { return list.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>'; }).join(''); }
  function lg(id, st, x2, y2) { return '<linearGradient id="' + id + '" x1="0" y1="0" x2="' + (x2 == null ? 0 : x2) + '" y2="' + (y2 == null ? 1 : y2) + '">' + stops(st) + '</linearGradient>'; }
  function rg(id, st, cx, cy, r) { return '<radialGradient id="' + id + '" cx="' + (cx == null ? 0.5 : cx) + '" cy="' + (cy == null ? 0.5 : cy) + '" r="' + (r == null ? 0.5 : r) + '">' + stops(st) + '</radialGradient>'; }
  function rect(x, y, w, h, fill, op, extra) { return '<rect x="' + f1(x) + '" y="' + f1(y) + '" width="' + f1(w) + '" height="' + f1(h) + '" fill="' + fill + '"' + (op != null ? ' opacity="' + f1(op * 100) / 100 + '"' : '') + (extra || '') + '/>'; }
  // 網點（印刷感）：給光束、光圈用
  function dots(id, col, r, gap) { return '<pattern id="' + id + '" width="' + gap + '" height="' + gap + '" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><circle cx="' + gap / 2 + '" cy="' + gap / 2 + '" r="' + r + '" fill="' + col + '"/></pattern>'; }

  // 遠方的城市：一排高低不一的樓，少數窗戶亮著
  function skyline(R, w, base, hMin, hMax, fill, win, winOp, from, to, gapP) {
    var s = '', x = from;
    while (x < to) {
      var bw = Math.max(14, w * (0.024 + R() * 0.05)), bh = hMin + R() * (hMax - hMin);
      if (R() < (gapP || 0)) { x += bw * 0.6; continue; }
      var y = base - bh;
      s += rect(x, y, bw + 0.6, bh + 2, fill);
      if (R() < 0.22) s += rect(x + bw * 0.42, y - bh * 0.12, Math.max(1.2, bw * 0.06), bh * 0.12, fill);
      if (win) {
        var cols = Math.max(1, Math.floor(bw / 7)), rows = Math.max(1, Math.floor(bh / 9));
        for (var r = 1; r < rows; r++) for (var c = 0; c < cols; c++) if (R() < 0.07) s += rect(x + 3 + c * ((bw - 4) / cols), y + r * 9, 2.2, 3, win, winOp * (0.5 + R() * 0.5));
      }
      x += bw;
    }
    return s;
  }

  // ---------- 場景 ----------
  // lay：{ g: 地面（0～1，名牌上方留空）, f: 人物站的位置（0～1） }。道具都放到人物的另一側（S(x) 會依人物的位置鏡射）。
  var SCENES = {
    // 雪夜街燈：路燈在空的那一側，遠方城市的燈很淡，地上一圈燈光
    night: function (w, h, P, R, lay) {
      var port = h > w, m = Math.min(w, h), gnd = h * lay.g, hor = gnd - h * (port ? 0.12 : 0.15);
      var S = lay.S, lx = w * S(port ? 0.14 : 0.15), ltop = gnd - h * (port ? 0.36 : 0.46), mx = w * S(port ? 0.36 : 0.39), my = h * (port ? 0.11 : 0.14), mr = m * (port ? 0.03 : 0.034);
      var sky0 = P.dark ? mix(P.deep, P.mid, 0.25) : mix(P.mid, P.light, 0.35), sky1 = P.dark ? P.mid : P.light, sky2 = P.dark ? mix(P.mid, P.light, 0.42) : mix(P.light, P.glow, 0.55);
      var far = P.dark ? mix(P.mid, P.deep, 0.32) : mix(P.mid, P.light, 0.45), near = P.dark ? mix(P.deep, P.mid, 0.3) : P.sil;
      var d = lg('sky', [[0, sky0], [0.62, sky1], [1, sky2]]) +
        rg('moonH', [[0, P.glow, 0.55], [0.22, P.glow, 0.18], [1, P.glow, 0]]) +
        rg('lampG', [[0, P.glow, P.dark ? 0.8 : 0.9], [0.16, P.glow, P.dark ? 0.32 : 0.5], [1, P.glow, 0]]) +
        lg('cone', [[0, P.glow, P.dark ? 0.3 : 0.4], [1, P.glow, 0]]) +
        lg('fog', [[0, P.haze, 0], [0.55, P.haze, P.dark ? 0.6 : 0.6], [1, P.haze, 0]]) +
        lg('snow', [[0, P.dark ? P.light : P.glow, P.dark ? 0.5 : 0.7], [0.4, P.dark ? mix(P.mid, P.light, 0.5) : P.light, P.dark ? 0.55 : 0.85], [1, P.dark ? P.mid : P.light, 0.9]]) +
        rg('pool', [[0, P.glow, P.dark ? 0.42 : 0.55], [0.5, P.glow, P.dark ? 0.12 : 0.2], [1, P.glow, 0]]) +
        dots('ht', P.glow, 0.9, 5) +
        rg('vig', [[0.55, P.deep, 0], [1, P.deep, P.dark ? 0.62 : 0.3]], 0.5, 0.42, 0.8);
      var b = rect(0, 0, w, h, 'url(#sky)');
      // 月亮與月暈
      b += '<circle cx="' + f1(mx) + '" cy="' + f1(my) + '" r="' + f1(mr * 9) + '" fill="url(#moonH)"/>';
      b += '<circle cx="' + f1(mx) + '" cy="' + f1(my) + '" r="' + f1(mr) + '" fill="' + P.glow + '" opacity="' + (P.dark ? 0.9 : 0.95) + '"/>';
      b += '<circle cx="' + f1(mx + mr * 0.42 * (S(1) ? 1 : -1)) + '" cy="' + f1(my - mr * 0.18) + '" r="' + f1(mr * 0.92) + '" fill="' + sky0 + '" opacity="' + (P.dark ? 0.55 : 0.3) + '"/>';
      // 遠景城市（兩層）＋霧
      b += skyline(R, w, hor + h * 0.02, h * 0.04, h * 0.17, far, P.glow, P.dark ? 0.7 : 0.45, -20, w + 20, 0.08);
      b += rect(0, hor - h * 0.1, w, h * 0.18, 'url(#fog)');
      var nx0 = lay.f > 0.5 ? -20 : w * (port ? 0.8 : 0.74), nx1 = lay.f > 0.5 ? w * (port ? 0.2 : 0.26) : w + 20;
      b += skyline(R, w, gnd - h * 0.02, h * 0.06, h * 0.2, mix(far, near, 0.5), P.glow, P.dark ? 0.85 : 0.5, nx0, nx1, 0.15);
      // 地面積雪＋一圈燈光（地面以下什麼都不放：名牌、對話框在那裡）
      b += rect(0, gnd - h * 0.02, w, h - gnd + h * 0.03, 'url(#snow)');
      b += '<ellipse cx="' + f1(lx + w * 0.03 * (lay.f > 0.5 ? 1 : -1)) + '" cy="' + f1(gnd + h * 0.03) + '" rx="' + f1(m * 0.42) + '" ry="' + f1(h * 0.05) + '" fill="url(#pool)"/>';
      b += '<ellipse cx="' + f1(lx + w * 0.03 * (lay.f > 0.5 ? 1 : -1)) + '" cy="' + f1(gnd + h * 0.03) + '" rx="' + f1(m * 0.34) + '" ry="' + f1(h * 0.04) + '" fill="url(#ht)" opacity="' + (P.dark ? 0.5 : 0.6) + '"/>';
      // 欄杆（低低的一排，只在路燈那一側）
      var ry = gnd - h * 0.045, rx0 = lay.f > 0.5 ? -10 : w * 0.55, rx1 = lay.f > 0.5 ? w * 0.45 : w + 10, step = Math.max(14, m * 0.032);
      b += rect(rx0, ry, rx1 - rx0, 2, near, 0.8) + rect(rx0, ry + h * 0.02, rx1 - rx0, 1.3, near, 0.6);
      for (var x = rx0; x < rx1; x += step) b += rect(x, ry, 1.5, h * 0.045, near, 0.75);
      // 路燈：光錐、光暈、燈柱、燈臂、燈罩（燈臂朝向人物那一側）
      var dir = lay.f > 0.5 ? 1 : -1, pw = Math.max(3, m * 0.008), hx = lx + m * 0.06 * dir, hy = ltop + m * 0.012;
      b += '<polygon points="' + f1(hx - m * 0.012) + ',' + f1(hy + m * 0.02) + ' ' + f1(hx + m * 0.012) + ',' + f1(hy + m * 0.02) + ' ' + f1(hx + m * 0.22) + ',' + f1(gnd + h * 0.03) + ' ' + f1(hx - m * 0.22) + ',' + f1(gnd + h * 0.03) + '" fill="url(#cone)"/>';
      b += '<polygon points="' + f1(hx - m * 0.012) + ',' + f1(hy + m * 0.02) + ' ' + f1(hx + m * 0.012) + ',' + f1(hy + m * 0.02) + ' ' + f1(hx + m * 0.22) + ',' + f1(gnd + h * 0.03) + ' ' + f1(hx - m * 0.22) + ',' + f1(gnd + h * 0.03) + '" fill="url(#ht)" opacity="' + (P.dark ? 0.16 : 0.22) + '"/>';
      b += '<circle cx="' + f1(hx) + '" cy="' + f1(hy + m * 0.02) + '" r="' + f1(m * 0.3) + '" fill="url(#lampG)"/>';
      b += rect(lx - pw / 2, ltop, pw, gnd - ltop, near);
      b += rect(lx - pw * 1.5, gnd - h * 0.014, pw * 3, h * 0.016, near, null, ' rx="1.5"');
      b += '<path d="M' + f1(lx) + ' ' + f1(ltop + m * 0.01) + ' q' + f1(m * 0.01 * dir) + ' ' + f1(-m * 0.03) + ' ' + f1(m * 0.06 * dir) + ' ' + f1(-m * 0.01) + '" stroke="' + near + '" stroke-width="' + f1(pw * 0.75) + '" fill="none"/>';
      b += '<path d="M' + f1(hx - m * 0.02) + ' ' + f1(hy + m * 0.012) + ' L' + f1(hx - m * 0.012) + ' ' + f1(hy - m * 0.006) + ' L' + f1(hx + m * 0.012) + ' ' + f1(hy - m * 0.006) + ' L' + f1(hx + m * 0.02) + ' ' + f1(hy + m * 0.012) + 'Z" fill="' + near + '"/>';
      b += '<ellipse cx="' + f1(hx) + '" cy="' + f1(hy + m * 0.016) + '" rx="' + f1(m * 0.014) + '" ry="' + f1(m * 0.006) + '" fill="' + P.glow + '"/>';
      // 長椅（燈下，朝人物那一側）
      var bw = m * 0.15, bx = lx + m * 0.08 * dir - (dir < 0 ? bw : 0), by = gnd - h * 0.004, bh = m * 0.026;
      b += rect(bx, by - bh, bw, m * 0.007, near) + rect(bx, by - bh * 2.1, bw, m * 0.006, near) + rect(bx, by - bh * 1.6, bw, m * 0.005, near);
      [0.08, 0.92].forEach(function (k) { b += rect(bx + bw * k - 1, by - bh * 2.1, 2, bh * 2.1, near); });
      // 地上的雪堆起伏
      var sd = 'M0 ' + f1(gnd + h * 0.01);
      for (var sx = 0; sx <= w + 40; sx += 40) sd += ' Q' + f1(sx + 20) + ' ' + f1(gnd + h * 0.01 - (R() * 6 + 2)) + ' ' + f1(sx + 40) + ' ' + f1(gnd + h * 0.01);
      b += '<path d="' + sd + ' V' + f1(h) + ' H0Z" fill="' + (P.dark ? P.light : P.glow) + '" opacity="' + (P.dark ? 0.1 : 0.3) + '"/>';
      b += rect(0, 0, w, h, 'url(#vig)');
      return svgWrap(w, h, d, b);
    },
    // 黃昏天台：低低的夕陽、電線桿在空的那一側，欄杆在地面線上，幾隻鳥
    dusk: function (w, h, P, R, lay) {
      var port = h > w, m = Math.min(w, h), gnd = h * lay.g, hor = gnd - h * (port ? 0.1 : 0.13), warm = (P.hue + 330) % 360, S = lay.S;
      var sky0 = P.dark ? mix(P.deep, P.mid, 0.4) : P.mid, sky1 = P.dark ? mix(P.mid, H(warm, 30, 40), 0.45) : mix(P.light, H(warm, 40, 82), 0.45), sky2 = P.dark ? mix(P.light, H(warm, 44, 66), 0.5) : mix(P.glow, H(warm, 60, 90), 0.5);
      var sunx = w * S(port ? 0.2 : 0.3), suny = hor - h * 0.06, sr = m * 0.07, far = P.dark ? mix(P.mid, P.deep, 0.3) : mix(P.mid, P.light, 0.35), near = P.dark ? mix(P.deep, P.mid, 0.25) : P.sil;
      var d = lg('sky', [[0, sky0], [0.55, sky1], [0.95, sky2]]) + rg('sunH', [[0, P.glow, 0.75], [0.3, sky2, 0.42], [1, sky2, 0]]) +
        lg('fog', [[0, sky2, 0], [0.6, sky2, 0.65], [1, sky2, 0]]) + lg('floor', [[0, mix(near, sky2, 0.25), 1], [1, P.dark ? P.deep : P.mid, 1]]) + lg('cl', [[0, P.glow, 0], [0.5, P.glow, 1], [1, P.glow, 0]], 1, 0) +
        dots('ht', P.glow, 0.85, 5) +
        rg('vig', [[0.55, P.deep, 0], [1, P.deep, P.dark ? 0.6 : 0.28]], 0.5, 0.45, 0.8);
      var b = rect(0, 0, w, h, 'url(#sky)');
      b += '<circle cx="' + f1(sunx) + '" cy="' + f1(suny) + '" r="' + f1(sr * 6) + '" fill="url(#sunH)"/>';
      b += '<circle cx="' + f1(sunx) + '" cy="' + f1(suny) + '" r="' + f1(sr * 3.2) + '" fill="url(#ht)" opacity="' + (P.dark ? 0.25 : 0.35) + '"/>';
      b += '<circle cx="' + f1(sunx) + '" cy="' + f1(suny) + '" r="' + f1(sr) + '" fill="' + P.glow + '" opacity="' + (P.dark ? 0.8 : 0.92) + '"/>';
      for (var c = 0; c < 6; c++) { var cy = h * (0.14 + R() * 0.3), cx = R() * w, cw = w * (0.3 + R() * 0.4), ch = Math.max(2, h * (0.003 + R() * 0.005)); b += rect(cx - cw / 2, cy, cw, ch, 'url(#cl)', P.dark ? 0.14 + R() * 0.12 : 0.35 + R() * 0.25, ' rx="' + f1(ch / 2) + '"'); }
      b += skyline(R, w, hor + h * 0.02, h * 0.04, h * 0.13, far, P.glow, 0.5, -20, w + 20, 0.05);
      b += rect(0, hor - h * 0.05, w, h * 0.1, 'url(#fog)');
      // 電線桿＋電線（在空的那一側，桿子立在欄杆後面，到地面線為止）
      var px = w * S(port ? 0.08 : 0.1), ptop = h * (port ? 0.15 : 0.12), dir = lay.f > 0.5 ? 1 : -1;
      b += rect(px - 2, ptop, 4, gnd - ptop, near);
      b += rect(px - m * 0.06, ptop + h * 0.02, m * 0.12, 3, near) + rect(px - m * 0.045, ptop + h * 0.05, m * 0.09, 2.4, near);
      [[0.02, 0.2], [0.05, 0.28], [0.02, 0.36]].forEach(function (k, i) {
        var y0 = ptop + h * k[0] + 1, x0 = px + (i === 1 ? m * 0.045 : m * 0.06) * dir * (i === 2 ? -1 : 1), x1 = dir > 0 ? w + 20 : -20;
        b += '<path d="M' + f1(x0) + ' ' + f1(y0) + ' Q' + f1((x0 + x1) / 2) + ' ' + f1(y0 + h * k[1] * 0.5) + ' ' + f1(x1) + ' ' + f1(y0 + h * (0.02 + i * 0.03)) + '" stroke="' + near + '" stroke-width="1.1" fill="none" opacity=".75"/>';
      });
      for (var bi = 0; bi < 4; bi++) { var bx = w * S(0.2 + R() * 0.26), by = h * (0.2 + R() * 0.14), bs = m * (0.008 + R() * 0.008); b += '<path d="M' + f1(bx - bs) + ' ' + f1(by - bs * 0.5) + ' Q' + f1(bx - bs * 0.4) + ' ' + f1(by - bs * 0.7) + ' ' + f1(bx) + ' ' + f1(by) + ' Q' + f1(bx + bs * 0.4) + ' ' + f1(by - bs * 0.7) + ' ' + f1(bx + bs) + ' ' + f1(by - bs * 0.5) + '" stroke="' + near + '" stroke-width="1.2" fill="none" opacity=".8"/>'; }
      // 天台：地面線上一道欄杆，地面以下是平平的地板
      var ry = gnd - h * 0.06, step = Math.max(16, m * 0.045);
      b += rect(0, gnd, w, h - gnd, 'url(#floor)');
      b += rect(0, ry, w, Math.max(3, m * 0.007), near) + rect(0, ry + h * 0.03, w, 2, near, 0.85);
      for (var x = 0; x < w; x += step) b += rect(x, ry, 2, gnd - ry, near);
      b += rect(0, 0, w, h, 'url(#vig)');
      return svgWrap(w, h, d, b);
    },
    // 窗邊：窗在空的那一側；窗外是失焦的城市與雲，窗簾的影子，斜斜的光束帶網點，地上有窗格的影子
    day: function (w, h, P, R, lay) {
      var port = h > w, m = Math.min(w, h), gnd = h * lay.g, S = lay.S, left = lay.f > 0.5;
      var a = S(port ? 0.05 : 0.06), bnd = S(port ? 0.58 : 0.44), wx0 = w * Math.min(a, bnd), wx1 = w * Math.max(a, bnd), wy0 = h * (port ? 0.09 : 0.1), wy1 = port ? Math.min(gnd - h * 0.06, h * 0.36) : gnd - h * 0.06;
      var wall0 = P.dark ? mix(P.deep, P.mid, 0.4) : P.mid, wall1 = P.dark ? P.mid : mix(P.mid, P.light, 0.5), paneA = P.dark ? mix(P.light, P.glow, 0.35) : P.glow, paneB = P.dark ? mix(P.mid, P.light, 0.7) : P.light, frame = P.dark ? mix(P.deep, P.mid, 0.3) : P.sil;
      var d = lg('wall', [[0, wall0], [1, wall1]]) + lg('pane', [[0, paneA], [1, paneB]]) + lg('cl', [[0, '#FFFFFF', 0], [0.5, '#FFFFFF', 1], [1, '#FFFFFF', 0]], 1, 0) +
        '<linearGradient id="beam" x1="' + (left ? 0 : 1) + '" y1="0" x2="' + (left ? 1 : 0) + '" y2="1">' + stops([[0, P.glow, P.dark ? 0.26 : 0.45], [1, P.glow, 0]]) + '</linearGradient>' +
        lg('floor', [[0, P.dark ? P.mid : mix(P.mid, P.light, 0.4)], [1, P.dark ? P.deep : P.mid]]) +
        lg('cur', [[0, frame, P.dark ? 0.7 : 0.4], [1, frame, P.dark ? 0.85 : 0.55]]) +
        '<linearGradient id="shadow" x1="' + (left ? 0 : 1) + '" y1="0" x2="' + (left ? 1 : 0) + '" y2="0">' + stops([[0, P.deep, P.dark ? 0.5 : 0.24], [1, P.deep, 0]]) + '</linearGradient>' +
        dots('ht', P.glow, 1, 6) +
        '<filter id="soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="' + f1(m * 0.006) + '"/></filter>' +
        '<clipPath id="win"><rect x="' + f1(wx0) + '" y="' + f1(wy0) + '" width="' + f1(wx1 - wx0) + '" height="' + f1(wy1 - wy0) + '"/></clipPath>' +
        rg('vig', [[0.5, P.deep, 0], [1, P.deep, P.dark ? 0.6 : 0.3]], 0.4, 0.4, 0.85);
      var b = rect(0, 0, w, h, 'url(#wall)');
      b += rect(0, gnd, w, h - gnd, 'url(#floor)');
      // 窗外：天空、雲、遠方失焦的城市（一起包在窗裡）
      var ow = '<rect x="' + f1(wx0) + '" y="' + f1(wy0) + '" width="' + f1(wx1 - wx0) + '" height="' + f1(wy1 - wy0) + '" fill="url(#pane)"/>';
      for (var c = 0; c < 5; c++) { var ccw = (wx1 - wx0) * (0.3 + R() * 0.4), ccx = wx0 + R() * (wx1 - wx0), ccy = wy0 + (0.12 + R() * 0.4) * (wy1 - wy0), cch = Math.max(3, m * (0.008 + R() * 0.01)); ow += rect(ccx - ccw / 2, ccy, ccw, cch, 'url(#cl)', P.dark ? 0.18 : 0.55, ' rx="' + f1(cch / 2) + '"'); }
      ow += '<g filter="url(#soft)">' + skyline(R, w, wy1 + 2, h * 0.04, h * 0.14, P.dark ? mix(P.mid, P.light, 0.45) : mix(P.light, P.mid, 0.42), null, 0, wx0 - 10, wx1 + 10, 0.08) + '</g>';
      ow += '<g filter="url(#soft)" opacity=".75">' + skyline(R, w, wy1 + 2, h * 0.02, h * 0.07, P.dark ? mix(P.mid, P.light, 0.25) : mix(P.light, P.mid, 0.62), null, 0, wx0 - 10, wx1 + 10, 0.2) + '</g>';
      b += '<g clip-path="url(#win)">' + ow + '</g>';
      // 窗框與窗格
      var cols = port ? 2 : 3, rows = 3, fw = Math.max(4, m * 0.012);
      b += rect(wx0 - fw, wy0 - fw, wx1 - wx0 + fw * 2, fw, frame) + rect(wx0 - fw * 1.6, wy1, wx1 - wx0 + fw * 3.2, fw * 1.8, frame);
      b += rect(wx0 - fw, wy0, fw, wy1 - wy0, frame) + rect(wx1, wy0, fw, wy1 - wy0, frame);
      for (var i = 1; i < cols; i++) b += rect(wx0 + (wx1 - wx0) * i / cols - fw * 0.3, wy0, fw * 0.6, wy1 - wy0, frame);
      for (var j = 1; j < rows; j++) b += rect(wx0, wy0 + (wy1 - wy0) * j / rows - fw * 0.25, wx1 - wx0, fw * 0.5, frame);
      // 窗簾（靠畫面邊緣那一側，半透明，有柔和的褶）＋落在牆上的影子
      var edge = left ? wx0 - fw : wx1 + fw, cw = m * 0.1, cx0 = left ? edge - cw : edge, cx1 = cx0 + cw;
      // 窗的另一側（朝人物）牆上一道柔和的陰影，讓窗有深度
      b += rect(left ? wx1 + fw : wx0 - fw - cw * 1.4, wy0 - fw, cw * 1.4, wy1 - wy0 + fw * 3, 'url(#shadow)');
      var cd = 'M' + f1(cx0) + ' ' + f1(wy0 - fw * 3) + ' H' + f1(cx1) + ' C' + f1(cx1 + m * 0.015) + ' ' + f1(h * 0.35) + ' ' + f1(cx1 - m * 0.02) + ' ' + f1(h * 0.5) + ' ' + f1(cx1 + m * 0.01) + ' ' + f1(gnd) + ' H' + f1(cx0 - m * 0.01) + ' C' + f1(cx0 + m * 0.015) + ' ' + f1(h * 0.45) + ' ' + f1(cx0 - m * 0.01) + ' ' + f1(h * 0.3) + ' ' + f1(cx0) + ' ' + f1(wy0) + 'Z';
      b += '<path d="' + cd + '" fill="url(#cur)"/>';
      for (var k = 1; k < 4; k++) { var fx0 = cx0 + (cx1 - cx0) * k / 4; b += '<path d="M' + f1(fx0) + ' ' + f1(wy0) + ' C' + f1(fx0 + m * 0.01) + ' ' + f1(h * 0.4) + ' ' + f1(fx0 - m * 0.01) + ' ' + f1(h * 0.5) + ' ' + f1(fx0) + ' ' + f1(gnd) + '" stroke="' + (P.dark ? P.light : P.glow) + '" stroke-width="1" fill="none" opacity=".18"/>'; }
      // 斜斜的光束（帶網點）朝人物那一側落下，地上有窗格的影子
      var sk = w * 0.22 * (left ? 1 : -1);
      var beam = f1(wx0) + ',' + f1(wy0) + ' ' + f1(wx1) + ',' + f1(wy0) + ' ' + f1(wx1 + sk * 1.5) + ',' + f1(h) + ' ' + f1(wx0 + sk * 1.1) + ',' + f1(h);
      b += '<polygon points="' + beam + '" fill="url(#beam)"/>';
      b += '<polygon points="' + beam + '" fill="url(#ht)" opacity="' + (P.dark ? 0.12 : 0.2) + '"/>';
      for (var q = 0; q < cols; q++) {
        var qx0 = wx0 + (wx1 - wx0) * q / cols + fw, qx1 = wx0 + (wx1 - wx0) * (q + 1) / cols - fw, qy0 = gnd + h * 0.02, qy1 = h;
        b += '<polygon points="' + f1(qx0 + sk * 0.4) + ',' + f1(qy0) + ' ' + f1(qx1 + sk * 0.4) + ',' + f1(qy0) + ' ' + f1(qx1 + sk * 1.2) + ',' + f1(qy1) + ' ' + f1(qx0 + sk * 1.2) + ',' + f1(qy1) + '" fill="' + P.glow + '" opacity="' + (P.dark ? 0.08 : 0.22) + '"/>';
      }
      // 塵埃在光裡（靜態的幾點）
      for (var z = 0; z < 16; z++) { var zx = wx0 + (wx1 - wx0) * R() + sk * R(), zy = wy0 + (gnd - wy0) * R(); b += '<circle cx="' + f1(zx) + '" cy="' + f1(zy) + '" r="' + f1(0.6 + R() * 1.2) + '" fill="' + P.glow + '" opacity="' + f1(0.2 + R() * 0.4) + '"/>'; }
      b += rect(0, 0, w, h, 'url(#vig)');
      return svgWrap(w, h, d, b);
    },
    // 清晨海岸：水平線、海面的細光、岬角與燈塔在空的那一側，一層薄霧，近處是沙灘與浪
    dawn: function (w, h, P, R, lay) {
      var port = h > w, m = Math.min(w, h), gnd = h * lay.g, hor = gnd - h * (port ? 0.16 : 0.18), S = lay.S;
      var sky0 = P.dark ? mix(P.deep, P.mid, 0.45) : P.mid, sky1 = P.dark ? P.mid : P.light, sky2 = P.dark ? mix(P.light, P.glow, 0.3) : P.glow;
      var sea0 = P.dark ? mix(P.mid, P.light, 0.3) : mix(P.light, P.mid, 0.2), sea1 = P.dark ? mix(P.deep, P.mid, 0.5) : P.mid, near = P.dark ? mix(P.deep, P.mid, 0.3) : P.sil;
      var d = lg('sky', [[0, sky0], [0.65, sky1], [1, sky2]]) + lg('sea', [[0, sea0], [1, sea1]]) + rg('sunH', [[0, P.glow, 0.8], [0.35, sky2, 0.32], [1, sky2, 0]]) +
        lg('fog', [[0, sky2, 0], [0.5, sky2, 0.7], [1, sky2, 0]]) + lg('sand', [[0, P.dark ? mix(P.mid, P.light, 0.35) : mix(P.light, P.glow, 0.4)], [1, P.dark ? P.mid : P.light]]) +
        dots('ht', P.glow, 0.85, 5) + rg('vig', [[0.55, P.deep, 0], [1, P.deep, P.dark ? 0.58 : 0.26]], 0.5, 0.45, 0.8);
      var b = rect(0, 0, w, h, 'url(#sky)');
      var sx = w * S(port ? 0.22 : 0.34), sr = m * 0.09;
      b += '<circle cx="' + f1(sx) + '" cy="' + f1(hor) + '" r="' + f1(sr * 5) + '" fill="url(#sunH)"/>';
      b += '<circle cx="' + f1(sx) + '" cy="' + f1(hor) + '" r="' + f1(sr * 2.4) + '" fill="url(#ht)" opacity="' + (P.dark ? 0.2 : 0.3) + '"/>';
      b += '<circle cx="' + f1(sx) + '" cy="' + f1(hor) + '" r="' + f1(sr * 0.55) + '" fill="' + P.glow + '" opacity="' + (P.dark ? 0.7 : 0.92) + '"/>';
      b += rect(0, hor, w, gnd - hor + 2, 'url(#sea)');
      for (var i = 0; i < 42; i++) { var y = hor + (gnd - hor) * Math.pow(R(), 1.5), t = (y - hor) / (gnd - hor), L = w * (0.02 + R() * 0.1) * (1 + t); var x = sx + (R() - 0.5) * w * (0.2 + t * 0.8); b += rect(x - L / 2, y, L, 1 + t * 1.4, P.glow, 0.12 + R() * 0.35); }
      // 岬角與燈塔
      var lx = w * S(port ? 0.12 : 0.1), dir = lay.f > 0.5 ? 1 : -1, e0 = dir > 0 ? -10 : w + 10;
      b += '<path d="M' + f1(e0) + ' ' + f1(hor) + ' Q' + f1(lx) + ' ' + f1(hor - h * 0.05) + ' ' + f1(lx + w * 0.14 * dir) + ' ' + f1(hor - h * 0.012) + ' T' + f1(lx + w * 0.26 * dir) + ' ' + f1(hor) + 'Z" fill="' + near + '" opacity=".85"/>';
      var tx = lx + w * 0.05 * dir;
      b += '<path d="M' + f1(tx - m * 0.008) + ' ' + f1(hor - h * 0.04) + ' L' + f1(tx - m * 0.005) + ' ' + f1(hor - h * 0.1) + ' H' + f1(tx + m * 0.005) + ' L' + f1(tx + m * 0.008) + ' ' + f1(hor - h * 0.04) + 'Z" fill="' + near + '"/>';
      b += '<circle cx="' + f1(tx) + '" cy="' + f1(hor - h * 0.105) + '" r="' + f1(m * 0.006) + '" fill="' + P.glow + '"/>';
      b += rect(0, hor - h * 0.05, w, h * 0.1, 'url(#fog)');
      // 海鷗兩三隻
      for (var g = 0; g < 3; g++) { var gx = w * S(0.18 + R() * 0.24), gy = h * (0.18 + R() * 0.12), gs = m * (0.01 + R() * 0.006); b += '<path d="M' + f1(gx - gs) + ' ' + f1(gy) + ' Q' + f1(gx - gs * 0.4) + ' ' + f1(gy - gs * 0.6) + ' ' + f1(gx) + ' ' + f1(gy) + ' Q' + f1(gx + gs * 0.4) + ' ' + f1(gy - gs * 0.6) + ' ' + f1(gx + gs) + ' ' + f1(gy) + '" stroke="' + near + '" stroke-width="1.1" fill="none" opacity=".7"/>'; }
      // 沙灘與浪花（地面以下）
      var wd = 'M0 ' + f1(gnd);
      for (var wx = 0; wx <= w + 60; wx += 60) wd += ' Q' + f1(wx + 30) + ' ' + f1(gnd - 4 - R() * 5) + ' ' + f1(wx + 60) + ' ' + f1(gnd);
      b += '<path d="' + wd + ' V' + f1(h) + ' H0Z" fill="url(#sand)"/>';
      b += '<path d="' + wd + '" stroke="' + P.glow + '" stroke-width="1.4" fill="none" opacity="' + (P.dark ? 0.5 : 0.8) + '"/>';
      b += rect(0, 0, w, h, 'url(#vig)');
      return svgWrap(w, h, d, b);
    }
  };
  function layOf(lay, h) {
    lay = lay || {};
    var f = lay.f == null ? 0.64 : clamp(lay.f, 0, 1), g = clamp(lay.g == null ? 0.66 : lay.g, 0.48, 0.84);
    var S = f > 0.5 ? function (x) { return x; } : function (x) { return 1 - x; };
    return { f: f, g: g, S: S };
  }

  /** 依時段（與月份）選場景、粒子、裝飾字 */
  function pick(now, force) {
    var d = now ? new Date(now) : new Date(), hr = d.getHours(), mo = d.getMonth() + 1;
    var kind = SCENES[force] ? force : hr >= 5 && hr < 8 ? 'dawn' : hr >= 8 && hr < 16 ? 'day' : hr >= 16 && hr < 19 ? 'dusk' : 'night';
    var season = mo === 12 || mo <= 2 ? 'winter' : mo <= 5 ? 'spring' : mo <= 8 ? 'summer' : 'autumn';
    var fx = kind === 'night' ? (season === 'winter' ? 'snow' : season === 'summer' ? 'firefly' : season === 'spring' ? 'petal' : 'rain')
      : kind === 'dusk' ? (season === 'autumn' ? 'leaf' : season === 'spring' ? 'petal' : season === 'winter' ? 'snow' : 'dust')
      : 'dust';
    var word = { night: season === 'winter' ? 'Snowfall' : fx === 'rain' ? 'Rain' : 'Midnight', dusk: 'Afterglow', day: hr >= 12 && hr < 16 ? 'Afternoon' : 'Morning', dawn: 'Daybreak' }[kind];
    if (force === 'day' && !(hr >= 8 && hr < 16)) word = 'Afternoon';
    var sound = kind === 'dawn' ? 'sea' : kind === 'day' ? 'room' : fx === 'rain' ? 'rain' : 'wind';
    return { kind: kind, fx: fx, word: word, season: season, sound: sound };
  }

  /** 粒子：每顆一個 <i>，CSS 變數帶位置、大小、速度；動畫只動 transform／opacity */
  function fx(kind, n, seed) {
    var R = rng('fx' + kind + (seed || '')), s = '';
    for (var i = 0; i < n; i++) {
      var x = (R() * 100).toFixed(2), sz, dur, dl, dx, op;
      switch (kind) {
        case 'snow': sz = 1.6 + Math.pow(R(), 2.2) * 4.6; dur = 9 + R() * 11; dx = (R() - 0.5) * 70; op = 0.4 + R() * 0.55; break;
        case 'rain': sz = 1; dur = 0.7 + R() * 0.5; dx = -14 - R() * 10; op = 0.18 + R() * 0.3; break;
        case 'petal': case 'leaf': sz = 5 + R() * 5; dur = 11 + R() * 9; dx = (R() - 0.2) * 120; op = 0.4 + R() * 0.45; break;
        case 'firefly': sz = 2 + R() * 2.5; dur = 6 + R() * 6; dx = (R() - 0.5) * 60; op = 0.5 + R() * 0.5; break;
        default: sz = 1.2 + R() * 2.4; dur = 14 + R() * 14; dx = (R() - 0.5) * 40; op = 0.25 + R() * 0.45;
      }
      dl = -(R() * dur);
      var y = kind === 'firefly' || kind === 'dust' ? (20 + R() * 55).toFixed(1) : '0';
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

  // ---------- 肖像窗 ----------
  // 座標 300×440：上面是拱（起拱線 y=150），下緣在對話框後面羽化掉。
  var ARCH = 'M0 440V158C0 72 66 10 150 0C234 10 300 72 300 158V440Z';
  var ARCH_IN = 'M8 440V159C8 78 70 20 150 9C230 20 292 78 292 159V440';
  var archURI = null;
  function archMask() {
    if (archURI) return archURI;
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 440" preserveAspectRatio="none"><defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset=".72" stop-color="#fff"/><stop offset=".97" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><path d="' + ARCH + '" fill="url(#f)"/></svg>';
    archURI = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
    return archURI;
  }
  /** 肖像窗的細線框（雙線：外框貼邊、內框往內一點） */
  function frame(P) {
    var a = P.dark ? 0.62 : 0.95, b = P.dark ? 0.24 : 0.55;
    return '<svg class="vn-cfr" viewBox="0 0 300 440" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M1 440V158C1 73 67 11 150 1C233 11 299 73 299 158V440" fill="none" stroke="' + P.glow + '" stroke-opacity="' + a + '" stroke-width="1.2" vector-effect="non-scaling-stroke"/>' +
      '<path d="' + ARCH_IN + '" fill="none" stroke="' + P.glow + '" stroke-opacity="' + b + '" stroke-width="1" vector-effect="non-scaling-stroke"/>' +
      '<path d="M2 158h10M288 158h10" stroke="' + P.glow + '" stroke-opacity="' + a + '" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>';
  }
  /** 沒有立繪的角色：徽章的顏色＋徽章的小圖案（淡淡的浮水印）＋那一個字，放進拱形的窗。
      o：{ pal, colors:[徽章的漸層色], motif:'<g>…</g>'（徽章 240×240 座標的圖形，已經整理過）, glyph, name, seed } */
  function card(o) {
    var P = o.pal || palette({ dark: true }), id = 'vc' + Math.floor(Math.random() * 1e7).toString(36), R = rng(o.seed || o.name || 'card');
    var cs = (o.colors || []).filter(Boolean), c0 = cs[0] || P.light, c1 = cs[cs.length - 1] || P.mid;
    // 徽章的顏色壓進場景：夜裡是中低明度、白天是霧面的中間調；色相留著，所以每個人不一樣
    var top = P.dark ? mix(retone(c0, 30, 46) || P.light, P.mid, 0.45) : mix(retone(c0, 30, 66) || P.light, P.mid, 0.3);
    var bot = P.dark ? mix(retone(c1, 28, 22) || P.mid, P.deep, 0.4) : mix(retone(c1, 28, 46) || P.mid, P.mid, 0.35);
    var ink = P.dark ? P.glow : '#FFFFFF';
    var d = lg(id + 'g', [[0, top], [1, bot]]) +
      rg(id + 'l', [[0, P.glow, P.dark ? 0.42 : 0.6], [0.5, P.glow, P.dark ? 0.1 : 0.16], [1, P.glow, 0]], 0.16, 0.12, 0.9) +
      lg(id + 'r', [[0, P.glow, P.dark ? 0.34 : 0.5], [0.3, P.glow, 0]], 1, 0) +
      rg(id + 'h', [[0, ink, P.dark ? 0.16 : 0.24], [0.7, ink, 0]], 0.5, 0.5, 0.5) +
      dots(id + 'd', ink, 0.95, 6) +
      lg(id + 'm', [[0, '#fff', 1], [0.6, '#fff', 0.2], [1, '#fff', 0]], 0.9, 0.7) +
      '<mask id="' + id + 'k"><rect width="300" height="440" fill="url(#' + id + 'm)"/></mask>';
    var s = '<svg class="vn-cbg" viewBox="0 0 300 440" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><defs>' + d + '</defs>';
    s += '<rect width="300" height="440" fill="url(#' + id + 'g)"/>';
    // 徽章上的小圖案，放大成很淡的浮水印
    // 徽章上的小圖案：縮成拱頂下的一枚徽記（讀不到範圍時就放大成很淡的浮水印）
    if (o.motif && o.mbox) {
      var mb = o.mbox, sc = 46 / Math.max(mb.w, mb.h, 1);
      s += '<g transform="translate(' + f1(150 - (mb.x + mb.w / 2) * sc) + ' ' + f1(66 - (mb.y + mb.h / 2) * sc) + ') scale(' + f1(sc * 100) / 100 + ')" color="' + ink + '" opacity="' + (P.dark ? 0.62 : 0.8) + '">' + o.motif + '</g>';
    } else if (o.motif) s += '<g transform="translate(-30 26) scale(1.5)" color="' + ink + '" opacity="' + (P.dark ? 0.12 : 0.18) + '">' + o.motif + '</g>';
    // 網點：左上濃、右下淡
    s += '<rect width="300" height="440" fill="url(#' + id + 'd)" mask="url(#' + id + 'k)" opacity="' + (P.dark ? 0.2 : 0.26) + '"/>';
    s += '<rect width="300" height="440" fill="url(#' + id + 'l)"/>';
    // 光暈與兩圈細環（字在中間）
    s += '<circle cx="150" cy="204" r="114" fill="url(#' + id + 'h)"/>';
    s += '<circle cx="150" cy="204" r="88" fill="none" stroke="' + ink + '" stroke-opacity="' + (P.dark ? 0.3 : 0.5) + '" stroke-width="1" vector-effect="non-scaling-stroke"/>';
    s += '<circle cx="150" cy="204" r="80" fill="none" stroke="' + ink + '" stroke-opacity="' + (P.dark ? 0.12 : 0.22) + '" stroke-width="1" vector-effect="non-scaling-stroke"/>';
    // 環上的四個小點，像羅盤的刻度
    [[150, 116], [238, 204], [150, 292], [62, 204]].forEach(function (p) { s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="2" fill="' + ink + '" opacity="' + (P.dark ? 0.5 : 0.7) + '"/>'; });
    // 字下面：一道細線、一顆菱形、名字
    s += '<path d="M114 310H141M159 310H186" stroke="' + ink + '" stroke-opacity="' + (P.dark ? 0.45 : 0.7) + '" stroke-width="1" vector-effect="non-scaling-stroke"/><path d="M150 305.5l4.5 4.5-4.5 4.5-4.5-4.5z" fill="' + ink + '" opacity="' + (P.dark ? 0.6 : 0.8) + '"/>';
    var nm = Array.from(String(o.name || '')).slice(0, 6).join(' ');
    if (nm) s += '<text x="150" y="336" text-anchor="middle" font-size="17" letter-spacing="7" font-family="\'Noto Serif TC\',\'Songti TC\',\'PMingLiU\',serif" fill="' + ink + '" opacity="' + (P.dark ? 0.72 : 0.9) + '">' + nm.replace(/[<>&]/g, '') + '</text>';
    // 光源側的輪廓光
    s += '<rect width="300" height="440" fill="url(#' + id + 'r)"/>';
    // 幾顆星塵
    for (var i = 0; i < 9; i++) s += '<circle cx="' + f1(30 + R() * 240) + '" cy="' + f1(40 + R() * 260) + '" r="' + f1(0.6 + R() * 1.1) + '" fill="' + ink + '" opacity="' + f1(0.25 + R() * 0.4) + '"/>';
    return s + '</svg>';
  }

  /** 把一張圖預先壓進場景的色調。o：{ tone（0～1，色相疊色）, rim（光源側亮邊）, shade（下緣暗部）, side（'l' 光從左邊來）, max（最長邊）, alpha（有透明背景）}
      回傳 Promise<blob 網址>；失敗就回傳原圖 */
  var bakeCache = {};
  function bake(src, P, o) {
    o = o || {};
    var key = src + '|' + P.tone + P.hue + '|' + [o.tone, o.rim, o.shade, o.side, o.max].join(',');
    if (bakeCache[key]) return bakeCache[key];
    var p = new Promise(function (res) {
      var im = new Image();
      im.decoding = 'async';
      im.onload = function () {
        try {
          var nw = im.naturalWidth || 512, nh = im.naturalHeight || 512, k = Math.min(1, (o.max || 1600) / Math.max(nw, nh));
          var w = Math.max(1, Math.round(nw * k)), h = Math.max(1, Math.round(nh * k));
          var c = document.createElement('canvas'); c.width = w; c.height = h;
          var x = c.getContext('2d');
          x.drawImage(im, 0, 0, w, h);
          if (o.tone > 0) {
            x.globalCompositeOperation = 'color'; x.globalAlpha = o.tone;
            x.fillStyle = P.dark ? mix(P.mid, P.light, 0.35) : mix(P.mid, P.light, 0.3); x.fillRect(0, 0, w, h);
            x.globalAlpha = 1;
            if (o.alpha) { x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, 0, w, h); }
          }
          x.globalCompositeOperation = 'source-atop';
          if (o.shade > 0) { var g = x.createLinearGradient(0, h * 0.5, 0, h); g.addColorStop(0, rgba(P.deep, 0)); g.addColorStop(1, rgba(P.deep, o.shade)); x.fillStyle = g; x.fillRect(0, 0, w, h); }
          if (o.rim > 0) { var r = o.side === 'r' ? x.createLinearGradient(w, 0, w * 0.62, 0) : x.createLinearGradient(0, 0, w * 0.38, 0); r.addColorStop(0, rgba(P.glow, o.rim)); r.addColorStop(1, rgba(P.glow, 0)); x.fillStyle = r; x.fillRect(0, 0, w, h); }
          x.globalCompositeOperation = 'source-over';
          c.toBlob(function (b) { res(b ? URL.createObjectURL(b) : src); }, 'image/png');
        } catch (e) { res(src); }
      };
      im.onerror = function () { res(src); };
      im.src = src;
    });
    bakeCache[key] = p;
    return p;
  }

  /** 存檔格的小場景（快取成 data URL） */
  var thumbCache = {};
  function thumb(kind, P) {
    var k = kind + P.tone + P.hue;
    if (thumbCache[k]) return thumbCache[k];
    var f = SCENES[kind] || SCENES.night, svg = f(120, 160, P, rng('thumb' + kind), layOf({ g: 0.72, f: 0.72 }, 160));
    thumbCache[k] = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
    return thumbCache[k];
  }

  // ---------- 表情的小符號（漫畫式，細線） ----------
  var EMOTE = {
    happy: '<path d="M6 16c3-6 9-6 12 0M26 10l2-5M30 14l5-2M30 20l5 1"/>',
    shy: '<path d="M6 20l4-4M12 20l4-4M18 20l4-4M27 8c0 5 3 7 6 7"/>',
    sad: '<path d="M20 4c-4 7-7 11-7 15a7 7 0 0 0 14 0c0-4-3-8-7-15z"/>',
    angry: '<path d="M8 8l6 6M14 8l-6 6M24 22l6 6M30 22l-6 6M8 22c4 0 6 2 6 6M30 8c-4 0-6-2-6-6"/>',
    surprised: '<path d="M20 4v18M20 30v1"/>'
  };
  function emote(k) { var p = EMOTE[k]; return p ? '<svg viewBox="0 0 40 36" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + p + '</g></svg>' : ''; }

  // ---------- 環境音（WebAudio 程式產生；預設關） ----------
  // wind：低沉的風＋偶爾一聲很輕的鈴｜rain：雨聲｜sea：慢慢起伏的浪｜room：室內很低的底噪＋偶爾的鳥鳴
  function ambient() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    var ctx = null, master = null, bed = null, kind = '', vol = 0, ducked = false, timers = [];
    function buf(type) {
      var n = ctx.sampleRate * 3, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), last = 0, b0 = 0, b1 = 0, b2 = 0;
      for (var i = 0; i < n; i++) {
        var w = Math.random() * 2 - 1;
        if (type === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.4; }
        else { b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048; d[i] = (b0 + b1 + b2 + w * 0.02) * 0.9; }
      }
      return b;
    }
    function src(type) { var s = ctx.createBufferSource(); s.buffer = buf(type); s.loop = true; return s; }
    function lfo(freq, depth, target, base) { var o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = freq; g.gain.value = depth; o.connect(g); g.connect(target); if (base != null) target.value = base; o.start(); return o; }
    function chime() {
      if (!ctx || kind !== 'wind') return;
      var t = ctx.currentTime, g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
      [1568, 2093 * (Math.random() < 0.5 ? 1 : 1.122)].forEach(function (f) { var o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + 3); });
      g.connect(bed.out);
      timers.push(setTimeout(chime, 9000 + Math.random() * 9000));
    }
    function chirp() {
      if (!ctx || kind !== 'room') return;
      var t = ctx.currentTime, g = ctx.createGain(); g.connect(bed.out);
      for (var i = 0; i < 2; i++) { var o = ctx.createOscillator(), t0 = t + i * 0.16; o.type = 'sine'; o.frequency.setValueAtTime(2600, t0); o.frequency.exponentialRampToValueAtTime(3500, t0 + 0.09); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.02, t0 + 0.02); g.gain.linearRampToValueAtTime(0, t0 + 0.11); o.connect(g); o.start(t0); o.stop(t0 + 0.12); }
      timers.push(setTimeout(chirp, 12000 + Math.random() * 14000));
    }
    function makeBed(k) {
      var out = ctx.createGain(), nodes = [];
      out.gain.value = 0; out.connect(master);
      if (k === 'rain') {
        var s = src('pink'), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
        hp.type = 'highpass'; hp.frequency.value = 700; lp.type = 'lowpass'; lp.frequency.value = 5200; g.gain.value = 0.7;
        s.connect(hp); hp.connect(lp); lp.connect(g); g.connect(out); s.start(); nodes.push(s, lfo(0.09, 0.12, g.gain));
      } else if (k === 'sea') {
        var s2 = src('brown'), lp2 = ctx.createBiquadFilter(), g2 = ctx.createGain();
        lp2.type = 'lowpass'; lp2.frequency.value = 520; g2.gain.value = 0.55;
        s2.connect(lp2); lp2.connect(g2); g2.connect(out); s2.start();
        nodes.push(s2, lfo(0.11, 0.45, g2.gain), lfo(0.11, 260, lp2.frequency));
      } else if (k === 'room') {
        var s3 = src('pink'), lp3 = ctx.createBiquadFilter(), g3 = ctx.createGain();
        lp3.type = 'lowpass'; lp3.frequency.value = 900; g3.gain.value = 0.12;
        s3.connect(lp3); lp3.connect(g3); g3.connect(out); s3.start(); nodes.push(s3);
      } else {
        var s4 = src('brown'), bp = ctx.createBiquadFilter(), g4 = ctx.createGain();
        bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.7; g4.gain.value = 0.6;
        s4.connect(bp); bp.connect(g4); g4.connect(out); s4.start();
        nodes.push(s4, lfo(0.06, 220, bp.frequency), lfo(0.045, 0.3, g4.gain));
      }
      return { out: out, nodes: nodes };
    }
    function level() { return vol * (ducked ? 0.35 : 1); }
    var api = {
      /** 在使用者點擊時呼叫：建立／喚醒 AudioContext（iPhone、iPad 一定要在點擊裡） */
      unlock: function () {
        if (!vol) return;
        try {
          if (!ctx) { ctx = new AC(); master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination); if (kind) { var k = kind; kind = ''; api.set(k, vol); } }
          if (ctx.state === 'suspended') ctx.resume();
        } catch (e) { /* 略過 */ }
      },
      set: function (k, v) {
        vol = clamp(+v || 0, 0, 1);
        if (!vol) { api.stop(); kind = k; return; }
        if (!ctx) { kind = k; return; }
        var t = ctx.currentTime;
        master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(level(), t, 0.6);
        if (k === kind && bed) return;
        timers.forEach(clearTimeout); timers = [];
        var old = bed; kind = k; bed = makeBed(k);
        bed.out.gain.setTargetAtTime(1, t, 0.8);
        if (old) { old.out.gain.setTargetAtTime(0, t, 0.5); setTimeout(function () { old.nodes.forEach(function (n) { try { n.stop(); } catch (e) { /* 略過 */ } }); try { old.out.disconnect(); } catch (e) { /* 略過 */ } }, 3000); }
        if (k === 'wind') timers.push(setTimeout(chime, 4000 + Math.random() * 5000));
        if (k === 'room') timers.push(setTimeout(chirp, 6000 + Math.random() * 6000));
      },
      duck: function (on) { ducked = !!on; if (ctx && master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.25); },
      stop: function () {
        timers.forEach(clearTimeout); timers = [];
        var c = ctx; ctx = null; bed = null; master = null;
        if (c) { try { c.close(); } catch (e) { /* 略過 */ } }
      },
      get running() { return !!(ctx && ctx.state === 'running' && vol); }
    };
    return api;
  }

  window.VNArt = {
    palette: palette,
    scene: function (kind, w, h, pal, seed, lay) { var f = SCENES[kind] || SCENES.night; w = Math.max(200, w); h = Math.max(200, h); return f(w, h, pal, rng(seed || kind), layOf(lay, h)); },
    kinds: Object.keys(SCENES), pick: pick, fx: fx, grain: grain, card: card, frame: frame, archMask: archMask, bake: bake, thumb: thumb, emote: emote, ambient: ambient,
    color: { parse: parse, mix: mix, rgba: rgba, hex: hex, hueOf: hueOf, lum: lum, hsl: H, retone: retone }
  };
})();
