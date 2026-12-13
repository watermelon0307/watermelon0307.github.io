/* 相簿 · 影像工具（window.AlbumTools）：全部在這台裝置上算，照片不會送出去
 *
 *   perspective(src, quad, max)  透視校正：quad＝四個角（左上、右上、右下、左下，0～1），拉成正的長方形
 *   cutout(src, opt)            去背：從四邊的背景色往內找，邊緣強的地方停下來，再羽化邊緣 → 回傳 { mask }（Uint8 0～255）
 *   applyMask(src, mask)         把 mask 當透明度套上去（去背的結果；要存 PNG）
 *   inpaint(src, mask)           物件移除：把 mask 塗到的地方用周圍補起來（多尺度擴散＋一點紋理）
 *   enhance(src, opt)            畫質修復：去雜訊（保邊）→ 小圖放大兩倍 → 銳化 → 一點局部對比
 *   musicBox(mood)               電子書背景音樂：現場合成的音樂盒（不用下載音檔）；回傳 { stop() }
 *
 * 能力上的限制（介面上也照實說）：
 *   去背最適合純色或乾淨背景（立繪、截圖、商品照）；背景很雜的照片要用「保留／擦掉」筆刷修。
 *   物件移除適合天空、牆、地面這類單純的背景裡的小東西；大塊、或背景有複雜圖案時會糊。
 *   畫質修復是傳統影像處理，不是生成式超解析度：能讓小圖、糊圖看起來乾淨清楚一點，補不出原本沒有的細節。
 */
(function () {
  'use strict';
  if (window.AlbumTools) return;

  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function fit(src, max) {
    var w = src.naturalWidth || src.width, h = src.naturalHeight || src.height, k = Math.min(1, max / Math.max(w, h));
    var c = canvas(w * k, h * k); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c;
  }
  function data(c) { return c.getContext('2d').getImageData(0, 0, c.width, c.height); }

  // ---------------------------------------------------------------- 透視校正
  // 單位正方形 → 四邊形的投影矩陣（Heckbert）
  function sq2quad(q) {
    var x0 = q[0][0], y0 = q[0][1], x1 = q[1][0], y1 = q[1][1], x2 = q[2][0], y2 = q[2][1], x3 = q[3][0], y3 = q[3][1];
    var sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, a, b, c, d, e, f, g, h;
    if (Math.abs(sx) < 1e-9 && Math.abs(sy) < 1e-9) { a = x1 - x0; b = x2 - x1; c = x0; d = y1 - y0; e = y2 - y1; f = y0; g = 0; h = 0; }
    else {
      var dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, den = dx1 * dy2 - dx2 * dy1;
      g = (sx * dy2 - dx2 * sy) / den; h = (dx1 * sy - sx * dy1) / den;
      a = x1 - x0 + g * x1; b = x3 - x0 + h * x3; c = x0; d = y1 - y0 + g * y1; e = y3 - y0 + h * y3; f = y0;
    }
    return [a, b, c, d, e, f, g, h];
  }
  function perspective(src, quad, max) {
    var S = fit(src, 3200), sw = S.width, sh = S.height;
    var P = quad.map(function (p) { return [p[0] * sw, p[1] * sh]; });
    var dist = function (a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    var W = Math.max(dist(P[0], P[1]), dist(P[3], P[2])), H = Math.max(dist(P[0], P[3]), dist(P[1], P[2]));
    var k = Math.min(1, (max || 2600) / Math.max(W, H)); W = Math.max(2, Math.round(W * k)); H = Math.max(2, Math.round(H * k));
    var M = sq2quad(P), sd = data(S).data, out = canvas(W, H), od = out.getContext('2d').createImageData(W, H), o = od.data;
    for (var y = 0; y < H; y++) {
      var v = (y + .5) / H;
      for (var x = 0; x < W; x++) {
        var u = (x + .5) / W, z = M[6] * u + M[7] * v + 1, X = (M[0] * u + M[1] * v + M[2]) / z - .5, Y = (M[3] * u + M[4] * v + M[5]) / z - .5;
        var xi = Math.floor(X), yi = Math.floor(Y), fx = X - xi, fy = Y - yi, j = (y * W + x) * 4;
        if (xi < 0) { xi = 0; fx = 0; } if (yi < 0) { yi = 0; fy = 0; } if (xi >= sw - 1) { xi = sw - 2; fx = 1; } if (yi >= sh - 1) { yi = sh - 2; fy = 1; }
        var i00 = (yi * sw + xi) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4;
        for (var ch = 0; ch < 4; ch++) o[j + ch] = (sd[i00 + ch] * (1 - fx) + sd[i10 + ch] * fx) * (1 - fy) + (sd[i01 + ch] * (1 - fx) + sd[i11 + ch] * fx) * fy;
      }
    }
    out.getContext('2d').putImageData(od, 0, 0);
    return out;
  }
  /** 自動找文件／畫框的四個角：邊緣最強的外框（找不到就回傳稍微內縮的四角） */
  function guessQuad(src) {
    var c = fit(src, 160), w = c.width, h = c.height, d = data(c).data, L = new Float32Array(w * h), E = new Float32Array(w * h);
    for (var i = 0; i < w * h; i++) L[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
    var tot = 0;
    for (var y = 1; y < h - 1; y++) for (var x = 1; x < w - 1; x++) { var k = y * w + x; E[k] = Math.abs(L[k + 1] - L[k - 1]) + Math.abs(L[k + w] - L[k - w]); tot += E[k]; }
    var th = tot / ((w - 2) * (h - 2)) * 2.2, pts = [];
    for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) if (E[y * w + x] > th) pts.push([x, y]);
    if (pts.length < 40) return [[.06, .06], [.94, .06], [.94, .94], [.06, .94]];
    // 四個角：x+y 最小／最大、x−y 最大／最小
    var best = [null, null, null, null], sc = [Infinity, -Infinity, -Infinity, Infinity];
    pts.forEach(function (p) { var s = p[0] + p[1], t = p[0] - p[1]; if (s < sc[0]) { sc[0] = s; best[0] = p; } if (t > sc[1]) { sc[1] = t; best[1] = p; } if (s > sc[2]) { sc[2] = s; best[2] = p; } if (t < sc[3]) { sc[3] = t; best[3] = p; } });
    var q = best.map(function (p) { return [p[0] / w, p[1] / h]; });
    var area = Math.abs((q[2][0] - q[0][0]) * (q[3][1] - q[1][1]) - (q[3][0] - q[1][0]) * (q[2][1] - q[0][1])) / 2;
    if (area < .15) return [[.06, .06], [.94, .06], [.94, .94], [.06, .94]];
    // 邊緣點落在「紙和背景的交界」上：往中心收一點，拉正後才不會帶到一圈背景
    var cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, cy = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4;
    return q.map(function (p) { return [p[0] + (cx - p[0]) * .025, p[1] + (cy - p[1]) * .025]; });
  }

  // ---------------------------------------------------------------- 去背
  function cutout(src, opt) {
    opt = opt || {};
    var c = fit(src, opt.max || 1400), w = c.width, h = c.height, d = data(c).data, n = w * h;
    var tol = opt.tol == null ? 34 : opt.tol;
    // 1. 邊緣強度（Sobel，亮度＋顏色）
    var L = new Float32Array(n), Ed = new Float32Array(n);
    for (var i = 0; i < n; i++) L[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
    for (var y = 1; y < h - 1; y++) for (var x = 1; x < w - 1; x++) {
      var k = y * w + x;
      var gx = L[k - w + 1] + 2 * L[k + 1] + L[k + w + 1] - L[k - w - 1] - 2 * L[k - 1] - L[k + w - 1];
      var gy = L[k + w - 1] + 2 * L[k + w] + L[k + w + 1] - L[k - w - 1] - 2 * L[k - w] - L[k - w + 1];
      Ed[k] = Math.sqrt(gx * gx + gy * gy) / 4;
    }
    // 2. 背景色：四邊像素分成幾群（簡化 k-means）
    var border = [];
    for (x = 0; x < w; x += 2) { border.push(x, (h - 1) * w + x); }
    for (y = 0; y < h; y += 2) { border.push(y * w, y * w + w - 1); }
    var cents = [];
    border.forEach(function (k) {
      var r = d[k * 4], g = d[k * 4 + 1], b = d[k * 4 + 2], a = d[k * 4 + 3];
      if (a < 20) return;
      for (var j = 0; j < cents.length; j++) { var C = cents[j]; if (Math.abs(C[0] / C[3] - r) + Math.abs(C[1] / C[3] - g) + Math.abs(C[2] / C[3] - b) < 60) { C[0] += r; C[1] += g; C[2] += b; C[3]++; return; } }
      if (cents.length < 8) cents.push([r, g, b, 1]);
    });
    cents = cents.filter(function (C) { return C[3] > border.length * .03; }).map(function (C) { return [C[0] / C[3], C[1] / C[3], C[2] / C[3]]; });
    var isBg = function (k) {
      if (d[k * 4 + 3] < 20) return true;
      var r = d[k * 4], g = d[k * 4 + 1], b = d[k * 4 + 2];
      for (var j = 0; j < cents.length; j++) { var C = cents[j], dr = r - C[0], dg = g - C[1], db = b - C[2]; if (Math.sqrt(dr * dr * .9 + dg * dg * 1.2 + db * db * .9) < tol) return true; }
      return false;
    };
    // 3. 從四邊往內填：顏色像背景、而且不是強邊緣，才算背景
    var bg = new Uint8Array(n), q = new Int32Array(n), qh = 0, qt = 0, edgeStop = opt.edge || 26;
    function seed(k) { if (!bg[k] && isBg(k)) { bg[k] = 1; q[qt++] = k; } }
    for (x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
    for (y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
    while (qh < qt) {
      var p = q[qh++], px = p % w, py = (p - px) / w;
      var nb = [px > 0 ? p - 1 : -1, px < w - 1 ? p + 1 : -1, py > 0 ? p - w : -1, py < h - 1 ? p + w : -1];
      for (var t = 0; t < 4; t++) { var m = nb[t]; if (m >= 0 && !bg[m] && Ed[m] < edgeStop && isBg(m)) { bg[m] = 1; q[qt++] = m; } }
    }
    // 4. 邊緣羽化一點（只有從四邊連得到的背景會被挖掉，主體裡同色的地方不會）
    var mask = new Uint8ClampedArray(n);
    for (i = 0; i < n; i++) mask[i] = bg[i] ? 0 : 255;
    mask = blur(mask, w, h, 1);
    return { mask: mask, w: w, h: h, bgFrac: qt / n };
  }
  function blur(m, w, h, r) {
    var o = new Uint8ClampedArray(m.length), tmp = new Float32Array(m.length), x, y, s, k;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { s = 0; var c = 0; for (k = -r; k <= r; k++) { var xx = x + k; if (xx >= 0 && xx < w) { s += m[y * w + xx]; c++; } } tmp[y * w + x] = s / c; }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { s = 0; var c2 = 0; for (k = -r; k <= r; k++) { var yy = y + k; if (yy >= 0 && yy < h) { s += tmp[yy * w + x]; c2++; } } o[y * w + x] = s / c2; }
    return o;
  }
  /** mask（w×h）套到 src，輸出和 mask 一樣大或照 max 放大 */
  function applyMask(src, cut, max) {
    var out = fit(src, max || Math.max(cut.w, cut.h)), W = out.width, H = out.height, g = out.getContext('2d'), od = g.getImageData(0, 0, W, H), o = od.data;
    var mc = canvas(cut.w, cut.h), md = mc.getContext('2d').createImageData(cut.w, cut.h);
    for (var i = 0; i < cut.mask.length; i++) { md.data[i * 4 + 3] = cut.mask[i]; }
    mc.getContext('2d').putImageData(md, 0, 0);
    var big = canvas(W, H), bg2 = big.getContext('2d'); bg2.imageSmoothingQuality = 'high'; bg2.drawImage(mc, 0, 0, W, H);
    var a = bg2.getImageData(0, 0, W, H).data;
    for (i = 0; i < W * H; i++) o[i * 4 + 3] = Math.min(o[i * 4 + 3], a[i * 4 + 3]);
    g.putImageData(od, 0, 0);
    return out;
  }

  // ---------------------------------------------------------------- 物件移除（多尺度擴散補洞）
  function inpaint(src, maskCanvas, max) {
    var c = fit(src, max || 2000), w = c.width, h = c.height, id = data(c), d = id.data;
    var mc = canvas(w, h), mg = mc.getContext('2d'); mg.drawImage(maskCanvas, 0, 0, w, h);
    var md = mg.getImageData(0, 0, w, h).data, M = new Uint8Array(w * h), any = false;
    for (var i = 0; i < w * h; i++) if (md[i * 4 + 3] > 40) { M[i] = 1; any = true; }
    if (!any) return c;
    // 稍微擴大要補的範圍（邊緣的殘影也一起補掉）
    var M2 = new Uint8Array(M);
    for (var y = 1; y < h - 1; y++) for (var x = 1; x < w - 1; x++) { var k = y * w + x; if (!M[k] && (M[k - 1] || M[k + 1] || M[k - w] || M[k + w])) M2[k] = 1; }
    M = M2;
    // 金字塔：一路縮小，最小那層先補，再一層層放大當起點
    var levels = [{ w: w, h: h, px: new Float32Array(w * h * 3), m: M }];
    for (i = 0; i < w * h; i++) { levels[0].px[i * 3] = d[i * 4]; levels[0].px[i * 3 + 1] = d[i * 4 + 1]; levels[0].px[i * 3 + 2] = d[i * 4 + 2]; }
    while (levels[levels.length - 1].w > 24 && levels[levels.length - 1].h > 24) {
      var L = levels[levels.length - 1], nw = Math.max(1, L.w >> 1), nh = Math.max(1, L.h >> 1), np = new Float32Array(nw * nh * 3), nm = new Uint8Array(nw * nh);
      for (y = 0; y < nh; y++) for (x = 0; x < nw; x++) {
        var sr = 0, sg = 0, sb = 0, cnt = 0, mm = 0;
        for (var dy = 0; dy < 2; dy++) for (var dx = 0; dx < 2; dx++) {
          var xx = Math.min(L.w - 1, x * 2 + dx), yy = Math.min(L.h - 1, y * 2 + dy), kk = yy * L.w + xx;
          if (L.m[kk]) { mm++; continue; }
          sr += L.px[kk * 3]; sg += L.px[kk * 3 + 1]; sb += L.px[kk * 3 + 2]; cnt++;
        }
        var o = y * nw + x;
        if (cnt) { np[o * 3] = sr / cnt; np[o * 3 + 1] = sg / cnt; np[o * 3 + 2] = sb / cnt; } else nm[o] = 1;
      }
      levels.push({ w: nw, h: nh, px: np, m: nm });
    }
    for (var li = levels.length - 1; li >= 0; li--) {
      var Lv = levels[li], W = Lv.w, H = Lv.h, P = Lv.px, Mk = Lv.m;
      if (li < levels.length - 1) {
        var Up = levels[li + 1];
        for (y = 0; y < H; y++) for (x = 0; x < W; x++) { var k2 = y * W + x; if (!Mk[k2]) continue; var uk = Math.min(Up.h - 1, y >> 1) * Up.w + Math.min(Up.w - 1, x >> 1); P[k2 * 3] = Up.px[uk * 3]; P[k2 * 3 + 1] = Up.px[uk * 3 + 1]; P[k2 * 3 + 2] = Up.px[uk * 3 + 2]; }
      }
      var iters = li === levels.length - 1 ? 200 : 14;
      for (var it = 0; it < iters; it++) {
        for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
          var k3 = y * W + x; if (!Mk[k3]) continue;
          var r = 0, g = 0, b = 0, c3 = 0;
          if (x > 0) { r += P[(k3 - 1) * 3]; g += P[(k3 - 1) * 3 + 1]; b += P[(k3 - 1) * 3 + 2]; c3++; }
          if (x < W - 1) { r += P[(k3 + 1) * 3]; g += P[(k3 + 1) * 3 + 1]; b += P[(k3 + 1) * 3 + 2]; c3++; }
          if (y > 0) { r += P[(k3 - W) * 3]; g += P[(k3 - W) * 3 + 1]; b += P[(k3 - W) * 3 + 2]; c3++; }
          if (y < H - 1) { r += P[(k3 + W) * 3]; g += P[(k3 + W) * 3 + 1]; b += P[(k3 + W) * 3 + 2]; c3++; }
          P[k3 * 3] = r / c3; P[k3 * 3 + 1] = g / c3; P[k3 * 3 + 2] = b / c3;
        }
      }
    }
    // 補上的地方加一點和周圍差不多的顆粒，看起來才不會像一塊糊掉的色塊
    var P0 = levels[0].px, sd = 0, sn = 0;
    for (y = 1; y < h - 1; y += 2) for (x = 1; x < w - 1; x += 2) { var k4 = y * w + x; if (M[k4] || !(M[k4 - 3] || M[k4 + 3] || M[k4 - w * 3] || M[k4 + w * 3])) continue; sd += Math.abs(d[k4 * 4] - d[(k4 + 1) * 4]); sn++; }
    var amp = sn ? Math.min(10, sd / sn * .8) : 2;
    for (i = 0; i < w * h; i++) if (M[i]) { var nz = (Math.random() - .5) * amp; d[i * 4] = P0[i * 3] + nz; d[i * 4 + 1] = P0[i * 3 + 1] + nz; d[i * 4 + 2] = P0[i * 3 + 2] + nz; d[i * 4 + 3] = 255; }
    c.getContext('2d').putImageData(id, 0, 0);
    return c;
  }

  // ---------------------------------------------------------------- 畫質修復
  function enhance(src, opt) {
    opt = opt || {};
    var sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height, big = Math.max(sw, sh);
    var scale = opt.upscale === false ? 1 : big < 900 ? 2 : big < 1500 ? 1.5 : 1;
    var c = fit(src, 2400), w = c.width, h = c.height;
    // 1. 去雜訊：保邊的雙邊濾波（3×3，差太多的鄰居權重很小）
    var id = data(c), d = id.data, s = new Uint8ClampedArray(d), sig = opt.denoise == null ? 22 : opt.denoise;
    if (sig > 0) {
      var inv = -1 / (2 * sig * sig);
      for (var y = 1; y < h - 1; y++) for (var x = 1; x < w - 1; x++) {
        var k = (y * w + x) * 4;
        for (var ch = 0; ch < 3; ch++) {
          var c0 = s[k + ch], sum = c0, ws = 1;
          for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            var v = s[k + (dy * w + dx) * 4 + ch], df = v - c0, wt = Math.exp(df * df * inv) * (dx && dy ? .6 : .85);
            sum += v * wt; ws += wt;
          }
          d[k + ch] = sum / ws;
        }
      }
      c.getContext('2d').putImageData(id, 0, 0);
    }
    // 2. 放大：分兩步、高品質內插
    if (scale > 1) {
      var mid = canvas(w * Math.sqrt(scale), h * Math.sqrt(scale)), mg = mid.getContext('2d'); mg.imageSmoothingQuality = 'high'; mg.drawImage(c, 0, 0, mid.width, mid.height);
      var o = canvas(w * scale, h * scale), og = o.getContext('2d'); og.imageSmoothingQuality = 'high'; og.drawImage(mid, 0, 0, o.width, o.height); c = o; w = c.width; h = c.height;
    }
    // 3. 銳化（unsharp mask，只加強亮度的細節，不會讓顏色出現雜邊）＋一點局部對比
    if (w * h <= 1.2e7) {
      var id2 = data(c), a = id2.data, b0 = new Uint8ClampedArray(a), amt = opt.sharp == null ? .7 : opt.sharp, th = 3;
      for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
        var i = (y * w + x) * 4;
        var Lc = b0[i] * .3 + b0[i + 1] * .59 + b0[i + 2] * .11, Lb = 0;
        for (dy = -1; dy <= 1; dy++) for (dx = -1; dx <= 1; dx++) { var j = i + (dy * w + dx) * 4; Lb += (b0[j] * .3 + b0[j + 1] * .59 + b0[j + 2] * .11) * (dx || dy ? (dx && dy ? .0625 : .125) : .25); }
        var det = Lc - Lb; if (Math.abs(det) < th) continue;
        var add = det * amt * 1.6;
        a[i] = b0[i] + add; a[i + 1] = b0[i + 1] + add; a[i + 2] = b0[i + 2] + add;
      }
      c.getContext('2d').putImageData(id2, 0, 0);
    }
    return c;
  }

  // ---------------------------------------------------------------- 電子書背景音樂：音樂盒
  var MOODS = {
    warm: { bpm: 66, root: 60, prog: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]], scale: [0, 2, 4, 7, 9] },        // C 大調：I–vi–IV–V
    night: { bpm: 58, root: 57, prog: [[0, 3, 7], [-4, 0, 3], [-7, -4, 0], [-5, -2, 2]], scale: [0, 3, 5, 7, 10] },      // A 小調
    snow: { bpm: 62, root: 64, prog: [[0, 4, 7], [-5, -1, 2], [-3, 0, 4], [-7, -3, 0]], scale: [0, 2, 4, 7, 11] }        // E 大調：I–V–vi–IV
  };
  function musicBox(mood, vol) {
    var M = MOODS[mood] || MOODS.warm;
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return { stop: function () {} };
    var ac = new AC(), out = ac.createGain(); out.gain.value = 0; out.connect(ac.destination);
    out.gain.linearRampToValueAtTime(vol || .16, ac.currentTime + 2.5);
    // 殘響：一小段衰減的雜訊當脈衝響應
    var rv = ac.createConvolver(), len = ac.sampleRate * 2.6, ir = ac.createBuffer(2, len, ac.sampleRate);
    for (var chn = 0; chn < 2; chn++) { var dd = ir.getChannelData(chn); for (var i = 0; i < len; i++) dd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    rv.buffer = ir; var wet = ac.createGain(); wet.gain.value = .45; rv.connect(wet); wet.connect(out);
    var dry = ac.createGain(); dry.gain.value = .7; dry.connect(out);
    function hz(n) { return 440 * Math.pow(2, (n - 69) / 12); }
    function note(n, t, dur, v) {
      var o1 = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain();
      o1.type = 'sine'; o2.type = 'triangle'; o1.frequency.value = hz(n); o2.frequency.value = hz(n) * 2.01;   // 一點點走音的泛音：音樂盒的金屬感
      var g2 = ac.createGain(); g2.gain.value = .18; o2.connect(g2); g2.connect(g); o1.connect(g);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
      g.connect(dry); g.connect(rv);
      o1.start(t); o2.start(t); o1.stop(t + dur + .05); o2.stop(t + dur + .05);
    }
    var beat = 60 / M.bpm, bar = 0, t0 = ac.currentTime + .2, stopped = false, tm = 0;
    function schedule() {
      if (stopped) return;
      while (t0 < ac.currentTime + 2.5) {
        var ch = M.prog[bar % M.prog.length], base = M.root;
        // 左手：分解和弦（低八度）
        note(base - 12 + ch[0], t0, beat * 3.6, .22);
        note(base + ch[1] - 12, t0 + beat, beat * 2.4, .12);
        note(base + ch[2] - 12, t0 + beat * 2, beat * 2.4, .12);
        // 右手：從音階裡挑幾個音，偏向和弦音
        for (var s = 0; s < 4; s++) {
          if (Math.random() < (s === 0 ? .95 : .55)) {
            var pool = s % 2 ? M.scale : ch.map(function (x) { return ((x % 12) + 12) % 12; });
            var pc = pool[Math.floor(Math.random() * pool.length)], oct = Math.random() < .3 ? 24 : 12;
            note(base + pc + oct, t0 + s * beat + (s ? (Math.random() - .5) * .03 : 0), beat * 2.2, s ? .09 : .13);
          }
        }
        t0 += beat * 4; bar++;
      }
      tm = setTimeout(schedule, 800);
    }
    schedule();
    return {
      stop: function () {
        if (stopped) return; stopped = true; clearTimeout(tm);
        try { out.gain.cancelScheduledValues(ac.currentTime); out.gain.setValueAtTime(out.gain.value, ac.currentTime); out.gain.linearRampToValueAtTime(0, ac.currentTime + .8); } catch (e) { /* 略過 */ }
        setTimeout(function () { try { ac.close(); } catch (e) { /* 略過 */ } }, 1000);
      },
      resume: function () { if (ac.state === 'suspended') ac.resume(); }
    };
  }

  window.AlbumTools = { perspective: perspective, guessQuad: guessQuad, cutout: cutout, applyMask: applyMask, inpaint: inpaint, enhance: enhance, musicBox: musicBox, fit: fit };
})();
