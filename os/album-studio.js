/* 相簿 WARMTH ALBUM——創作工具（os/Album.html，接在 album.js 後面，共用 window.AL）
 *
 *   AL.edit(id)              06 照片編輯器：裁切、旋轉、翻轉、拉直；曝光、對比、色溫、飽和度、陰影／亮部；
 *                            濾鏡（日系、膠片、復古、冷調、夢幻、黑白）；文字、貼紙、筆刷；相框；馬賽克與遮蔽。
 *                            存檔保留原圖（另存一份編輯版本），也能另存副本、還原。
 *   AL.batchFilter(ids, f)   AI 助手「把這些照片做成…風格」
 *   AL.book({ album | ids }) 07 實體相冊模擬：3D 封面、拖曳翻頁、紙張陰影、雙頁排版、書籤、手寫留言、翻頁音效、最後一頁的信
 *   AL.collage(mode)         拼圖：九宮格、長圖、自由拼貼（存回相簿）
 *   AL.widget(kind, ids)     09 桌面小工具：拍立得、膠片、照片牆 → WARMTH 主畫面的相框小組件
 */
(function () {
  'use strict';
  var AL = window.AL;
  if (!AL) return;
  var DB = AL.DB, $ = AL.$, $$ = AL.$$, esc = AL.esc, ic = AL.ic, toast = AL.toast;
  var layer = function () { return $('#al-layer'); };
  var tops = [];   // 疊在最上面的全螢幕工具（返回鍵先關它）
  AL.closeTop = function () { var t = tops[tops.length - 1]; if (!t) return false; t.close(); return true; };

  // ============================================================
  // 影像處理
  // ============================================================
  var FILTERS = [
    ['none', '原圖', {}],
    ['jp', '日系', { ex: .12, ct: -.12, sat: -.12, temp: -.06, fade: .08, tint: [200, 230, 235, .06] }],
    ['film', '膠片', { ct: .1, sat: -.18, temp: .1, fade: .1, grain: .07, vig: .28, tint: [255, 210, 160, .05] }],
    ['retro', '復古', { sepia: .4, ct: -.04, fade: .14, vig: .38, temp: .14, grain: .05 }],
    ['cool', '冷調', { temp: -.28, sat: -.06, ct: .06, tint: [150, 190, 255, .06] }],
    ['dream', '夢幻', { ex: .08, ct: -.16, sat: .12, glow: .32, tint: [255, 190, 230, .08] }],
    ['mono', '黑白', { sat: -1, ct: .18, grain: .05, vig: .2 }]
  ];
  var FK = {}; FILTERS.forEach(function (f) { FK[f[0]] = f; });
  var ADJ = [['ex', '曝光', -1, 1], ['ct', '對比', -1, 1], ['temp', '色溫', -1, 1], ['sat', '飽和度', -1, 1], ['sh', '陰影', -1, 1], ['hl', '亮部', -1, 1]];
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  /** 逐像素：曝光、對比、陰影／亮部、色溫、飽和度、褪色、懷舊、色調、顆粒 */
  function pixels(g, w, h, P) {
    var ex = (P.ex || 0), ct = (P.ct || 0), sat = (P.sat || 0), temp = (P.temp || 0), sh = (P.sh || 0), hl = (P.hl || 0), fade = P.fade || 0, sepia = P.sepia || 0, grain = P.grain || 0, tint = P.tint;
    if (!ex && !ct && !sat && !temp && !sh && !hl && !fade && !sepia && !grain && !tint) return;
    var lut = new Uint8ClampedArray(256), em = Math.pow(2, ex * 1.2), cm = ct >= 0 ? 1 + ct * 1.2 : 1 + ct * .8;
    for (var i = 0; i < 256; i++) {
      var v = i / 255 * em;
      v = (v - .5) * cm + .5;
      if (sh) v += sh * .35 * Math.max(0, 1 - v * 2.2) * (1 - v);
      if (hl) v += hl * .35 * Math.max(0, v * 2.2 - 1.2) * v;
      v = fade + v * (1 - fade);
      lut[i] = clamp(v * 255, 0, 255);
    }
    var d = g.getImageData(0, 0, w, h), a = d.data, sm = 1 + sat, tr = temp * 26, tb = -temp * 30;
    for (var k = 0; k < a.length; k += 4) {
      var r = lut[a[k]], gg = lut[a[k + 1]], b = lut[a[k + 2]];
      r += tr; b += tb;
      var L = r * .299 + gg * .587 + b * .114;
      r = L + (r - L) * sm; gg = L + (gg - L) * sm; b = L + (b - L) * sm;
      if (sepia) { var sr = L * 1.07 + 28, sg = L * .92 + 12, sb = L * .7; r += (sr - r) * sepia; gg += (sg - gg) * sepia; b += (sb - b) * sepia; }
      if (tint) { r += (tint[0] - r) * tint[3]; gg += (tint[1] - gg) * tint[3]; b += (tint[2] - b) * tint[3]; }
      if (grain) { var n = (Math.random() - .5) * grain * 255; r += n; gg += n; b += n; }
      a[k] = r; a[k + 1] = gg; a[k + 2] = b;
    }
    g.putImageData(d, 0, 0);
  }
  function vignette(g, w, h, s) {
    if (!s) return;
    var gr = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .3, w / 2, h / 2, Math.hypot(w, h) * .56);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,' + s + ')');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
  function glow(g, cv, w, h, s) {
    if (!s) return;
    var t = document.createElement('canvas'), k = 24; t.width = Math.max(1, Math.round(w / k)); t.height = Math.max(1, Math.round(h / k));
    var tg = t.getContext('2d'); tg.drawImage(cv, 0, 0, t.width, t.height);
    g.save(); g.globalAlpha = s; g.globalCompositeOperation = 'screen'; g.imageSmoothingEnabled = true; g.drawImage(t, 0, 0, w, h); g.restore();
  }
  var STK = {
    heart: { p: 'M12 20.3s-7.4-4.6-7.4-10.1A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.4 2.6c0 5.5-7.4 10.1-7.4 10.1z', c: '#FF8FB1' },
    star: { p: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z', c: '#FFD36E' },
    spark: { p: 'M12 2l2 7 7 3-7 3-2 7-2-7-7-3 7-3z', c: '#FFFFFF' },
    moon: { p: 'M19.5 14.8A8 8 0 1 1 9.2 4.5a6.2 6.2 0 0 0 10.3 10.3z', c: '#F5E6B8' },
    flower: { p: 'M12 9.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM12 2.8a3 3 0 0 1 2.4 4.9A3 3 0 0 1 12 9 3 3 0 0 1 9.6 7.7 3 3 0 0 1 12 2.8zM12 15a3 3 0 0 1 2.4 1.3 3 3 0 0 1-4.8 0A3 3 0 0 1 12 15zM5.2 9.6A3 3 0 0 1 9 11a3 3 0 0 1-.5 3.2 3 3 0 0 1-3.3-4.6zM18.8 9.6a3 3 0 0 1-3.3 4.6A3 3 0 0 1 15 11a3 3 0 0 1 3.8-1.4z', c: '#FFB7CE' },
    bow: { p: 'M12 11.5c-2.5-3-7-4.5-8-2.5s.5 6 3 6.5c1.8.3 3.6-1.4 5-4zm0 0c2.5-3 7-4.5 8-2.5s-.5 6-3 6.5c-1.8.3-3.6-1.4-5-4zM11 12l-2.5 8M13 12l2.5 8', c: '#E8798F' },
    snow: { p: 'M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 2 3-2M9 20l3-2 3 2', c: '#DDEBFF', stroke: true },
    cloud: { p: 'M7 18a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.5a4.3 4.3 0 0 1-.5 8.5z', c: '#FFFFFF' }
  };
  function drawSticker(g, s, x, y, size) {
    var S = STK[s.k]; if (!S) return;
    g.save(); g.translate(x, y); g.rotate(s.rot || 0); var k = size / 24; g.scale(k, k); g.translate(-12, -12);
    var p = new Path2D(S.p);
    g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 3 / k * 2; g.shadowOffsetY = 1 / k * 2;
    if (S.stroke) { g.strokeStyle = S.c; g.lineWidth = 1.6; g.lineCap = 'round'; g.stroke(p); }
    else { g.fillStyle = S.c; g.fill(p); g.shadowColor = 'transparent'; g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1; g.stroke(p); }
    g.restore();
  }
  var FONTS = { hand: '"Iansui","Kaiti TC",cursive', serif: '"Noto Serif TC","Songti TC",serif', sans: '"Noto Sans TC","PingFang TC",sans-serif' };

  /** 把編輯設定畫到畫布上。src＝原圖（Image），max＝輸出最長邊 */
  function render(src, E, max) {
    var sw = src.naturalWidth || src.width, shh = src.naturalHeight || src.height;
    var rot = ((E.rot || 0) % 360 + 360) % 360, side = rot % 180 !== 0;
    var bw = side ? shh : sw, bh = side ? sw : shh;
    // 裁切比例（置中）
    var cw = bw, ch = bh, R = E.crop && E.crop !== 'free' ? E.crop.split(':').map(Number) : null;
    if (R) { var want = R[0] / R[1]; if (bw / bh > want) cw = bh * want; else ch = bw / want; }
    // 拉直：放大到不露出邊
    var ang = (E.str || 0) * Math.PI / 180, zoom = ang ? (Math.abs(Math.cos(ang)) + Math.abs(Math.sin(ang)) * Math.max(cw / ch, ch / cw)) : 1;
    var k = Math.min(1, (max || 4096) / Math.max(cw, ch)), W = Math.max(1, Math.round(cw * k)), H = Math.max(1, Math.round(ch * k));
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    g.save(); g.translate(W / 2, H / 2); g.rotate(ang); g.scale(zoom, zoom); g.rotate(rot * Math.PI / 180); g.scale(E.fh ? -1 : 1, E.fv ? -1 : 1);
    g.drawImage(src, -sw * k / 2, -shh * k / 2, sw * k, shh * k); g.restore();
    // 調整＋濾鏡
    var F = (FK[E.f] || FK.none)[2], P = {};
    ['ex', 'ct', 'sat', 'temp', 'sh', 'hl'].forEach(function (n) { P[n] = (E[n] || 0) + (F[n] || 0); });
    P.fade = F.fade; P.sepia = F.sepia; P.grain = F.grain; P.tint = F.tint;
    try { pixels(g, W, H, P); } catch (e) { /* 圖太大時略過 */ }
    glow(g, cv, W, H, F.glow); vignette(g, W, H, F.vig);
    // 馬賽克／遮蔽
    var U = Math.max(W, H);
    if (E.mask && E.mask.length) {
      var px = document.createElement('canvas'), bs = Math.max(6, Math.round(U / 42)); px.width = Math.max(1, Math.round(W / bs)); px.height = Math.max(1, Math.round(H / bs));
      px.getContext('2d').drawImage(cv, 0, 0, px.width, px.height);
      E.mask.forEach(function (m) {
        g.save(); g.beginPath(); m.pts.forEach(function (q) { g.moveTo(q[0] * W + m.r * U, q[1] * H); g.arc(q[0] * W, q[1] * H, m.r * U, 0, 6.29); }); g.clip();
        if (m.k === 'bar') { g.fillStyle = '#0B0E16'; g.fillRect(0, 0, W, H); } else { g.imageSmoothingEnabled = false; g.drawImage(px, 0, 0, W, H); }
        g.restore();
      });
    }
    // 筆刷
    (E.draw || []).forEach(function (s) {
      g.save(); g.strokeStyle = s.c; g.lineWidth = s.w * U; g.lineCap = 'round'; g.lineJoin = 'round'; g.shadowColor = s.c; g.shadowBlur = s.glow ? s.w * U * 1.5 : 0;
      g.beginPath(); s.pts.forEach(function (q, i) { if (i) g.lineTo(q[0] * W, q[1] * H); else g.moveTo(q[0] * W, q[1] * H); }); g.stroke(); g.restore();
    });
    // 貼紙、文字
    (E.items || []).forEach(function (it) {
      if (it.t === 'stk') drawSticker(g, it, it.x * W, it.y * H, it.s * U);
      else {
        g.save(); g.translate(it.x * W, it.y * H); g.rotate(it.rot || 0);
        g.font = (it.font === 'hand' ? '400 ' : '600 ') + Math.round(it.s * U) + 'px ' + FONTS[it.font || 'hand']; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = it.s * U * .25; g.fillStyle = it.c || '#fff';
        String(it.text || '').split('\n').forEach(function (ln, i, arr) { g.fillText(ln, 0, (i - (arr.length - 1) / 2) * it.s * U * 1.25); });
        g.restore();
      }
    });
    // 相框
    if (E.frame && E.frame !== 'none') cv = frame(cv, E);
    return cv;
  }
  function frame(cv, E) {
    var W = cv.width, H = cv.height, U = Math.max(W, H), o = document.createElement('canvas'), g;
    if (E.frame === 'polaroid') {
      var m = Math.round(U * .045), b = Math.round(U * .2);
      o.width = W + m * 2; o.height = H + m + b; g = o.getContext('2d');
      g.fillStyle = '#FBF8F2'; g.fillRect(0, 0, o.width, o.height); g.drawImage(cv, m, m);
      g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(m, m, W, 1);
      if (E.cap) { g.fillStyle = '#4A3A33'; g.font = Math.round(b * .3) + 'px ' + FONTS.hand; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(E.cap, o.width / 2, H + m + b / 2); }
      if (E.stamp) { var d = new Date(E.at || Date.now()); g.fillStyle = '#FF9A3C'; g.font = '600 ' + Math.round(U * .028) + 'px monospace'; g.textAlign = 'right'; g.shadowColor = 'rgba(255,140,40,.8)'; g.shadowBlur = 6; g.fillText("'" + String(d.getFullYear()).slice(2) + ' ' + (d.getMonth() + 1) + ' ' + d.getDate(), m + W - U * .02, m + H - U * .025); }
    } else if (E.frame === 'film') {
      var fm = Math.round(U * .075), sm = Math.round(U * .02);
      o.width = W + sm * 2; o.height = H + fm * 2; g = o.getContext('2d');
      g.fillStyle = '#0B0B0B'; g.fillRect(0, 0, o.width, o.height); g.drawImage(cv, sm, fm);
      g.fillStyle = '#E8E2D2';
      var hw = fm * .32, hh = fm * .42, gap = hw * 1.9;
      for (var x = gap / 2; x < o.width; x += gap) { rr(g, x, fm * .28, hw, hh, 2); rr(g, x, o.height - fm * .28 - hh, hw, hh, 2); }
      g.fillStyle = '#E9A23B'; g.font = '600 ' + Math.round(fm * .26) + 'px monospace'; g.fillText('WARMTH 400  ' + (E.cap || '▶ 12A'), sm + 4, fm - 6);
    } else if (E.frame === 'white') {
      var wm = Math.round(U * .05); o.width = W + wm * 2; o.height = H + wm * 2; g = o.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, o.width, o.height); g.drawImage(cv, wm, wm);
    } else if (E.frame === 'round') {
      o.width = W; o.height = H; g = o.getContext('2d'); g.save(); rrPath(g, 0, 0, W, H, U * .06); g.clip(); g.drawImage(cv, 0, 0); g.restore();
    } else return cv;
    return o;
  }
  function rrPath(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function rr(g, x, y, w, h, r) { rrPath(g, x, y, w, h, r); g.fill(); }
  function srcImg(id) { return DB.fullBlob(id).then(function (b) { if (!b) throw new Error('找不到這張照片'); return DB.loadImg(b); }).then(function (o) { return o.im; }); }

  // ============================================================
  // 06｜編輯器
  // ============================================================
  var TABS = [['base', '基礎'], ['color', '色彩'], ['filter', '濾鏡'], ['deco', '裝飾'], ['frame', '相框'], ['priv', '隱私'], ['ai', 'AI 工具']];
  AL.edit = function (id) {
    var p = DB.byId(id); if (!p) return;
    const verify=DB.permission(id);
    var E = { rot: 0, fh: false, fv: false, crop: 'free', str: 0, f: 'none', items: [], draw: [], mask: [], frame: 'none', cap: '', at: p.at, stamp: false };
    ADJ.forEach(function (a) { E[a[0]] = 0; });
    var hist = [], tab = 'base', mode = null, selItem = -1, img = null, prev = null, pv = null, pvK = 1;
    var T = null, imgHist = [], TL = window.AlbumTools;
    var el = document.createElement('div'); el.className = 'ed'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '編輯照片');
    el.innerHTML = '<div class="ed-top"><button class="pill" data-e="cancel">取消</button><span class="ed-t"><b>編輯</b><small>原圖會保留</small></span><button class="ib" data-e="undo" aria-label="復原">' + ic('recent') + '</button><button class="pill pri" data-e="save">完成</button></div>' +
      '<div class="ed-stage"><canvas class="ed-cv" aria-label="預覽"></canvas><div class="ed-hint" aria-live="polite"></div><div class="ed-busy">讀取中…</div></div>' +
      '<div class="ed-panel"></div><div class="ed-tabs" role="tablist">' + TABS.map(function (t) { return '<button role="tab" data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
    layer().appendChild(el);
    var cv = $('.ed-cv', el), stage = $('.ed-stage', el), panel = $('.ed-panel', el), hint = $('.ed-hint', el);
    var top = { close: function () { close(); } }; tops.push(top);
    function close() { el.classList.remove('on'); tops.splice(tops.indexOf(top), 1); setTimeout(function () { el.remove(); }, 380); }
    requestAnimationFrame(function () { el.classList.add('on'); });
    srcImg(id).then(function (im) {
      img = im;
      // 預覽用縮小的原圖（整張重畫才不會卡）
      var k = Math.min(1, 1100 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      prev = c; $('.ed-busy', el).remove(); draw(); showTab('base');
    }, function (e) { toast(e && e.message ? e.message : '這張照片讀不出來'); close(); });
    var raf = 0;
    function draw() {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(function () {
        if (!prev) return;
        pv = T ? T.view() : render(prev, E, 1100);
        var r = stage.getBoundingClientRect(), k = Math.min((r.width - 24) / pv.width, (r.height - 24) / pv.height);
        pvK = k;
        cv.width = pv.width; cv.height = pv.height; cv.style.width = Math.round(pv.width * k) + 'px'; cv.style.height = Math.round(pv.height * k) + 'px';
        cv.getContext('2d').drawImage(pv, 0, 0);
        if (!T && selItem >= 0 && E.items[selItem]) { var it = E.items[selItem], g = cv.getContext('2d'), fw = frameOff(); g.save(); g.strokeStyle = 'rgba(174,200,245,.9)'; g.setLineDash([6, 5]); g.lineWidth = 2; var U = Math.max(fw.w, fw.h), s = it.s * U * (it.t === 'txt' ? Math.max(1.2, String(it.text).length * .55) : 1); g.strokeRect(fw.x + it.x * fw.w - s / 2 - 6, fw.y + it.y * fw.h - it.s * U / 2 - 6, s + 12, it.s * U + 12); g.restore(); }
      });
    }
    function snap() { hist.push(JSON.stringify(E)); if (hist.length > 40) hist.shift(); }
    // 相框外的位移（座標換回照片本身）
    function frameOff() {
      if (!pv) return { x: 0, y: 0, w: 1, h: 1 };
      var e2 = Object.assign({}, E, { frame: 'none' }), base = render(prev, Object.assign(e2, { items: [], draw: [], mask: [], f: 'none' }), 1100);
      var W = base.width, H = base.height, U = Math.max(W, H);
      if (E.frame === 'polaroid') { var m = Math.round(U * .045); return { x: m, y: m, w: W, h: H }; }
      if (E.frame === 'film') return { x: Math.round(U * .02), y: Math.round(U * .075), w: W, h: H };
      if (E.frame === 'white') { var wm = Math.round(U * .05); return { x: wm, y: wm, w: W, h: H }; }
      return { x: 0, y: 0, w: W, h: H };
    }
    function norm(e) { var r = cv.getBoundingClientRect(), f = frameOff(), x = (e.clientX - r.left) / pvK, y = (e.clientY - r.top) / pvK; return [(x - f.x) / f.w, (y - f.y) / f.h]; }
    function slider(k, n, a, b) { var v = E[k] || 0; return '<label class="ed-sl"><span>' + n + '</span><input type="range" min="' + a * 100 + '" max="' + b * 100 + '" value="' + Math.round(v * 100) + '" data-k="' + k + '"><em class="num">' + Math.round(v * 100) + '</em></label>'; }
    function showTab(t) {
      tab = t; mode = null; if (!T) hint.textContent = '';
      $$('.ed-tabs button', el).forEach(function (b) { b.setAttribute('aria-selected', b.getAttribute('data-tab') === t); });
      var h = '';
      if (t === 'base') h = '<div class="chips"><button class="pill" data-e="rotL">↺ 向左轉</button><button class="pill" data-e="rotR">↻ 向右轉</button><button class="pill' + (E.fh ? ' on' : '') + '" data-e="fh">⇋ 水平翻轉</button><button class="pill' + (E.fv ? ' on' : '') + '" data-e="fv">⇵ 垂直翻轉</button></div>' +
        '<div class="ed-lb">裁切</div><div class="chips">' + [['free', '原始'], ['1:1', '1:1'], ['4:5', '4:5'], ['3:4', '3:4'], ['4:3', '4:3'], ['16:9', '16:9'], ['9:16', '9:16']].map(function (c) { return '<button class="pill' + (E.crop === c[0] ? ' on' : '') + '" data-e="crop" data-v="' + c[0] + '">' + c[1] + '</button>'; }).join('') + '</div>' +
        '<label class="ed-sl"><span>拉直</span><input type="range" min="-15" max="15" step="0.5" value="' + E.str + '" data-k="str" data-raw="1"><em class="num">' + E.str + '°</em></label>' +
        '<button class="pill" data-e="tool" data-v="persp" style="margin-top:6px">' + ic('persp') + '透視校正（拉正斜拍的紙、畫、螢幕）</button>';
      else if (t === 'color') h = ADJ.map(function (a) { return slider(a[0], a[1], a[2], a[3]); }).join('') + '<button class="pill" data-e="autoAdj" style="margin-top:6px">' + ic('spark') + '自動調整</button>';
      else if (t === 'filter') h = '<div class="ed-fl">' + FILTERS.map(function (f) { return '<button data-e="filter" data-v="' + f[0] + '" aria-pressed="' + (E.f === f[0]) + '"><canvas data-fp="' + f[0] + '" width="120" height="120"></canvas><span>' + f[1] + '</span></button>'; }).join('') + '</div>';
      else if (t === 'deco') h = '<div class="chips"><button class="pill" data-e="addText">' + ic('edit') + '文字</button><button class="pill' + (mode === 'brush' ? ' on' : '') + '" data-e="brush">' + ic('create') + '筆刷</button>' + (selItem >= 0 ? '<button class="pill dng" data-e="delItem">刪除選取的</button>' : '') + '<button class="pill" data-e="clearDeco">清掉全部</button></div>' +
        '<div class="ed-lb">貼紙（點一下放到照片中央，拖曳移動）</div><div class="ed-stk">' + Object.keys(STK).map(function (k) { return '<button data-e="stk" data-v="' + k + '" aria-label="' + k + '"><svg viewBox="0 0 24 24"><path d="' + STK[k].p + '" fill="' + (STK[k].stroke ? 'none' : STK[k].c) + '" stroke="' + STK[k].c + '" stroke-width="1.4"/></svg></button>'; }).join('') + '</div>' +
        '<div class="ed-lb">顏色</div><div class="ed-col">' + ['#FFFFFF', '#FFD36E', '#FF8FB1', '#AEC8F5', '#8FE3C9', '#1B1F2B'].map(function (c) { return '<button data-e="col" data-v="' + c + '" style="background:' + c + '" aria-label="' + c + '"></button>'; }).join('') + '</div>';
      else if (t === 'frame') h = '<div class="chips">' + [['none', '無'], ['polaroid', '拍立得'], ['film', '膠片'], ['white', '白邊'], ['round', '圓角']].map(function (f) { return '<button class="pill' + (E.frame === f[0] ? ' on' : '') + '" data-e="frame" data-v="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>' +
        (E.frame === 'polaroid' || E.frame === 'film' ? '<label class="fld"><span>' + (E.frame === 'polaroid' ? '手寫文字' : '底片編號') + '</span><input class="inp" maxlength="24" data-e2="cap" value="' + esc(E.cap) + '" placeholder="' + (E.frame === 'polaroid' ? 'Little memories ♡' : 'FILM NO.001') + '"></label>' : '') +
        (E.frame === 'polaroid' ? '<button class="pill' + (E.stamp ? ' on' : '') + '" data-e="stamp" style="margin-top:10px">' + ic('stamp') + '日期印章</button>' : '');
      else if (t === 'priv') h = '<p class="ed-p">在照片上塗抹要遮住的地方。</p><div class="chips"><button class="pill' + (mode === 'mosaic' ? ' on' : '') + '" data-e="mosaic">馬賽克</button><button class="pill' + (mode === 'bar' ? ' on' : '') + '" data-e="bar">敏感資訊遮蔽</button><button class="pill" data-e="clearMask">清掉遮蔽</button></div>' +
        '<label class="ed-sl"><span>筆刷大小</span><input type="range" min="2" max="12" value="' + Math.round((E.mr || .045) * 100) + '" data-k="mr" data-raw="1"><em class="num">' + Math.round((E.mr || .045) * 100) + '</em></label>';
      else if (t === 'ai') h = '<p class="ed-p">全部在這台裝置上處理，照片不會送出去。做完一樣可以復原。</p>' +
        '<div class="ed-ai">' + [['cut', '去背', '純色、乾淨背景最準；可以用筆刷修'], ['erase', '物件移除', '塗掉不要的東西，用周圍補起來'], ['enh', '畫質修復', '去雜訊＋放大＋清晰'], ['persp', '透視校正', '把斜拍的拉正']].map(function (x) {
          return '<button data-e="tool" data-v="' + x[0] + '"><b>' + x[1] + '</b><small>' + x[2] + '</small></button>'; }).join('') + '</div>' +
        '<div class="chips" style="margin-top:10px"><button class="pill" data-e="autoAdj">' + ic('spark') + '自動調整色彩</button><button class="pill' + (E.sharp ? ' on' : '') + '" data-e="sharpen">存檔時銳化</button></div>' +
        '<p class="ed-p" style="margin-top:12px">動態效果（飄雪、落櫻、雨滴、星光）在看照片時的「⋯ › 動態效果」。拼圖在「創作」分頁。</p>';
      if (T) h = toolPanel();
      panel.innerHTML = h;
      if (t === 'filter') $$('[data-fp]', panel).forEach(function (c) {
        var k = Math.max(prev.width, prev.height), s = document.createElement('canvas'), m = Math.min(prev.width, prev.height);
        s.width = s.height = 120; s.getContext('2d').drawImage(prev, (prev.width - m) / 2, (prev.height - m) / 2, m, m, 0, 0, 120, 120);
        var o = render(s, { f: c.getAttribute('data-fp') }, 120); c.getContext('2d').drawImage(o, 0, 0); void k;
      });
    }
    var color = '#FFFFFF';
    el.addEventListener('input', function (e) {
      var k = e.target.getAttribute('data-k'), k2 = e.target.getAttribute('data-e2');
      if (k2 === 'cap') { E.cap = e.target.value; draw(); return; }
      if (!k) return;
      var raw = e.target.getAttribute('data-raw'), v = raw ? +e.target.value : e.target.value / 100;
      if (k === 'mr') v = +e.target.value / 100;
      if (!e.target.__s) { snap(); e.target.__s = 1; }
      E[k] = v; var em = e.target.parentNode.querySelector('em'); if (em) em.textContent = k === 'str' ? v + '°' : Math.round(raw ? +e.target.value : v * 100);
      draw();
    });
    el.addEventListener('change', function (e) { e.target.__s = 0; });
    el.addEventListener('click', function (e) {
      var tb = e.target.closest('[data-tab]'); if (tb) { showTab(tb.getAttribute('data-tab')); return; }
      var b = e.target.closest('[data-e]'); if (!b) return;
      var a = b.getAttribute('data-e'), v = b.getAttribute('data-v');
      if (a === 'cancel') { if (hist.length) AL.confirmBox('不存了嗎？', '這次的修改會丟掉。', '不存', true).then(function (ok) { if (ok) close(); }); else close(); return; }
      if (a === 'undo') {
        if (T) { toolEnd(); return; }
        if (!hist.length) return;
        var hv = hist.pop();
        if (hv === 'IMG') { var ih = imgHist.pop(); if (ih) { img = ih.img; prev = ih.prev; E.alpha = ih.alpha; } }
        else E = JSON.parse(hv);
        selItem = -1; draw(); showTab(tab); return;
      }
      if (a === 'tool') { toolStart(v); return; }
      if (a === 'tApply') { T && T.apply(); return; }
      if (a === 'tCancel') { toolEnd(); return; }
      if (a === 'tBrush') { if (T) { T.brush = v; $$('[data-e="tBrush"]', panel).forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-v') === v); }); } return; }
      if (a === 'tAuto') { T && T.auto && T.auto(); return; }
      if (a === 'save') { saveSheet(); return; }
      snap();
      if (a === 'rotL') E.rot = (E.rot + 270) % 360; else if (a === 'rotR') E.rot = (E.rot + 90) % 360;
      else if (a === 'fh') E.fh = !E.fh; else if (a === 'fv') E.fv = !E.fv;
      else if (a === 'crop') E.crop = v; else if (a === 'filter') E.f = v;
      else if (a === 'frame') { E.frame = v; if (v === 'polaroid' && !E.cap) E.cap = p.note ? p.note.slice(0, 18) : ''; }
      else if (a === 'stamp') E.stamp = !E.stamp;
      else if (a === 'autoAdj') auto();
      else if (a === 'sharpen') { E.sharp = !E.sharp; toast(E.sharp ? '存檔時會銳化（預覽看不出來）' : '取消銳化'); }
      else if (a === 'stk') { E.items.push({ t: 'stk', k: v, x: .5 + (Math.random() - .5) * .2, y: .5 + (Math.random() - .5) * .2, s: .12, rot: (Math.random() - .5) * .5 }); selItem = E.items.length - 1; hint.textContent = '拖曳移動，兩指或下方滑桿縮放'; }
      else if (a === 'addText') { hist.pop(); AL.prompt('要寫什麼', '', '今天的雪下得很安靜。').then(function (t) { if (!t) return; snap(); E.items.push({ t: 'txt', text: t, x: .5, y: .82, s: .06, c: color, font: 'hand' }); selItem = E.items.length - 1; draw(); showTab('deco'); }); return; }
      else if (a === 'delItem') { if (selItem >= 0) E.items.splice(selItem, 1); selItem = -1; }
      else if (a === 'clearDeco') { E.items = []; E.draw = []; selItem = -1; }
      else if (a === 'col') { color = v; if (selItem >= 0 && E.items[selItem].t === 'txt') E.items[selItem].c = v; else hist.pop(); }
      else if (a === 'brush') { hist.pop(); mode = mode === 'brush' ? null : 'brush'; hint.textContent = mode ? '在照片上畫畫' : ''; b.classList.toggle('on', !!mode); return; }
      else if (a === 'mosaic' || a === 'bar') { hist.pop(); mode = mode === a ? null : a; hint.textContent = mode ? '在照片上塗抹要遮住的地方' : ''; $$('[data-e="mosaic"],[data-e="bar"]', panel).forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-e') === mode); }); return; }
      else if (a === 'clearMask') E.mask = [];
      draw(); if (['crop', 'filter', 'frame', 'stamp', 'fh', 'fv', 'delItem', 'clearDeco'].indexOf(a) >= 0) showTab(tab);
    });
    function auto() {
      // 照亮度分布：太暗就提亮、太灰就加對比
      var s = document.createElement('canvas'); s.width = 64; s.height = 64; var g = s.getContext('2d'); g.drawImage(prev, 0, 0, 64, 64);
      var d = g.getImageData(0, 0, 64, 64).data, sum = 0, mn = 255, mx = 0, sat = 0;
      for (var i = 0; i < d.length; i += 4) { var L = d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114; sum += L; mn = Math.min(mn, L); mx = Math.max(mx, L); sat += Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]); }
      var avg = sum / 4096; sat /= 4096;
      E.ex = clamp((118 - avg) / 160, -.5, .6); E.ct = clamp((200 - (mx - mn)) / 300, -.1, .35); E.sat = clamp((70 - sat) / 160, -.2, .3); E.sh = avg < 90 ? .3 : 0;
      toast('自動調整好了'); if (tab === 'color') showTab('color');
    }
    // 拖曳：貼紙／文字、筆刷、遮蔽
    var drag = null;
    function tq(e) { var r = cv.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)]; }
    cv.addEventListener('pointerdown', function (e) {
      if (T) { if (T.down) { T.act = true; T.down(tq(e)); try { cv.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ } draw(); } return; }
      var q = norm(e);
      if (mode === 'brush') { snap(); drag = { k: 'draw', s: { c: color, w: .008, pts: [q] } }; E.draw.push(drag.s); }
      else if (mode === 'mosaic' || mode === 'bar') { snap(); drag = { k: 'mask', s: { k: mode, r: E.mr || .045, pts: [q] } }; E.mask.push(drag.s); }
      else {
        var hit = -1;
        for (var i = E.items.length - 1; i >= 0; i--) { var it = E.items[i], w = it.s * (it.t === 'txt' ? Math.max(1.2, String(it.text).length * .55) : 1) * .7 + .03; if (Math.abs(q[0] - it.x) < w && Math.abs(q[1] - it.y) < it.s * .9 + .03) { hit = i; break; } }
        selItem = hit;
        if (hit >= 0) { snap(); drag = { k: 'item', i: hit, dx: q[0] - E.items[hit].x, dy: q[1] - E.items[hit].y }; }
        if (tab === 'deco') showTab('deco');
      }
      if (drag) { try { cv.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ } }
      draw();
    });
    cv.addEventListener('pointermove', function (e) {
      if (T) { if (T.move && T.act) { T.move(tq(e)); draw(); } return; }
      if (!drag) return;
      var q = norm(e);
      if (drag.k === 'item') { var it = E.items[drag.i]; it.x = clamp(q[0] - drag.dx, -.1, 1.1); it.y = clamp(q[1] - drag.dy, -.1, 1.1); }
      else drag.s.pts.push(q);
      draw();
    });
    function up() { drag = null; if (T) { T.act = false; if (T.up) T.up(); } }
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', function (e) { if (selItem < 0) return; e.preventDefault(); var it = E.items[selItem]; it.s = clamp(it.s * (e.deltaY < 0 ? 1.08 : .92), .02, .6); draw(); }, { passive: false });
    // 兩指縮放選取的貼紙
    var pts = {}, pin = null;
    stage.addEventListener('pointerdown', function (e) { pts[e.pointerId] = [e.clientX, e.clientY]; var k = Object.keys(pts); if (k.length === 2 && selItem >= 0) { pin = { d: Math.hypot(pts[k[0]][0] - pts[k[1]][0], pts[k[0]][1] - pts[k[1]][1]), s: E.items[selItem].s }; drag = null; } });
    stage.addEventListener('pointermove', function (e) { if (!pts[e.pointerId]) return; pts[e.pointerId] = [e.clientX, e.clientY]; var k = Object.keys(pts); if (pin && k.length === 2 && E.items[selItem]) { E.items[selItem].s = clamp(pin.s * Math.hypot(pts[k[0]][0] - pts[k[1]][0], pts[k[0]][1] - pts[k[1]][1]) / pin.d, .02, .6); draw(); } });
    function sup(e) { delete pts[e.pointerId]; if (Object.keys(pts).length < 2) pin = null; }
    stage.addEventListener('pointerup', sup); stage.addEventListener('pointercancel', sup);

    // ---------- AI 工具：結果直接改「這次編輯的底圖」（原圖照樣保留），可以復原 ----------
    function bake(cvs, alpha) {
      imgHist.push({ img: img, prev: prev, alpha: E.alpha }); hist.push('IMG'); if (imgHist.length > 8) { imgHist.shift(); hist.splice(hist.indexOf('IMG'), 1); }
      img = cvs; prev = TL.fit(cvs, 1100); if (alpha != null) E.alpha = alpha;
    }
    function busy(msg, fn) {
      hint.textContent = msg; el.classList.add('wait');
      setTimeout(function () { try { fn(); } catch (er) { toast('處理不了這張（可能太大）'); } el.classList.remove('wait'); }, 60);
    }
    function toolEnd() { T = null; hint.textContent = ''; el.classList.remove('tooling'); draw(); showTab(tab); }
    function brushPaint(g, a, b, r, erase) {
      g.save(); g.globalCompositeOperation = erase ? 'destination-out' : 'source-over'; g.strokeStyle = g.fillStyle = 'rgba(255,70,110,.55)'; g.lineWidth = r * 2; g.lineCap = 'round';
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.restore();
    }
    function toolStart(k) {
      if (!TL || !prev) return;
      if (E.rot || E.str || E.fh || E.fv || (E.crop && E.crop !== 'free')) toast('工具作用在原始方向的照片上，旋轉、裁切之後照樣套用');
      if (k === 'enh') {
        busy('修復中…（大圖要幾秒）', function () {
          var w0 = img.naturalWidth || img.width, out = TL.enhance(img, {});
          bake(out); hint.textContent = ''; draw();
          toast('修復好了' + (out.width > w0 * 1.2 ? '：放大成 ' + out.width + '×' + out.height : '') + '。不滿意可以按左上的復原');
        });
        return;
      }
      el.classList.add('tooling');
      if (k === 'persp') {
        T = { k: k, q: TL.guessQuad(prev), on: -1 };
        T.view = function () {
          var c = TL.fit(prev, 1100), g = c.getContext('2d'), W = c.width, H = c.height, P = T.q.map(function (p) { return [p[0] * W, p[1] * H]; }), U = Math.max(W, H);
          g.save(); g.fillStyle = 'rgba(5,8,16,.45)'; g.beginPath(); g.rect(0, 0, W, H); g.moveTo(P[0][0], P[0][1]); P.slice(1).concat([P[0]]).reverse().forEach(function (p) { g.lineTo(p[0], p[1]); }); g.fill('evenodd');
          g.strokeStyle = '#AEC8F5'; g.lineWidth = U * .004; g.beginPath(); P.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); g.stroke();
          P.forEach(function (p) { g.beginPath(); g.arc(p[0], p[1], U * .022, 0, 6.29); g.fillStyle = '#fff'; g.fill(); g.lineWidth = U * .004; g.strokeStyle = '#4A6BB5'; g.stroke(); });
          g.restore(); return c;
        };
        T.down = function (q) { var bi = -1, bd = .09; T.q.forEach(function (p, i) { var dd = Math.hypot(p[0] - q[0], p[1] - q[1]); if (dd < bd) { bd = dd; bi = i; } }); T.on = bi >= 0 ? bi : false; };
        T.move = function (q) { if (T.on !== false && T.on >= 0) T.q[T.on] = q; };
        T.up = function () { T.on = false; };
        T.auto = function () { T.q = TL.guessQuad(prev); draw(); };
        T.apply = function () { busy('拉正中…', function () { bake(TL.perspective(img, T.q, 2600)); toolEnd(); toast('拉正了'); }); };
        hint.textContent = '拖四個角，對準要拉正的範圍';
      } else if (k === 'cut') {
        T = { k: k, tol: 34, brush: 'keep', on: false, r: 22 };
        T.run = function () { T.cut = TL.cutout(img, { tol: T.tol, max: 1400 }); };
        T.view = function () { return T.cut ? TL.applyMask(prev, T.cut, 1100) : TL.fit(prev, 1100); };
        T.paint = function (q) {
          if (!T.cut) return;
          var c = T.cut, cx = q[0] * c.w, cy = q[1] * c.h, r = T.r * c.w / 1100, keep = T.brush === 'keep';
          var steps = T.last ? Math.max(1, Math.ceil(Math.hypot(cx - T.last[0], cy - T.last[1]) / (r / 2))) : 1;
          for (var s2 = 0; s2 < steps; s2++) {
            var px = T.last ? T.last[0] + (cx - T.last[0]) * (s2 + 1) / steps : cx, py = T.last ? T.last[1] + (cy - T.last[1]) * (s2 + 1) / steps : cy;
            for (var y = Math.max(0, Math.floor(py - r)); y < Math.min(c.h, py + r); y++) for (var x = Math.max(0, Math.floor(px - r)); x < Math.min(c.w, px + r); x++) {
              var dd = Math.hypot(x - px, y - py); if (dd > r) continue;
              var f = Math.min(1, (r - dd) / (r * .35)), i = y * c.w + x;
              c.mask[i] = keep ? Math.max(c.mask[i], 255 * f) : Math.min(c.mask[i], 255 * (1 - f));
            }
          }
          T.last = [cx, cy];
        };
        T.down = function (q) { T.on = true; T.last = null; T.paint(q); };
        T.move = function (q) { T.paint(q); };
        T.up = function () { T.on = false; T.last = null; };
        T.apply = function () { busy('去背中…', function () { bake(TL.applyMask(img, T.cut, 2400), true); toolEnd(); toast('去背好了，會存成透明背景的 PNG'); }); };
        busy('找背景中…', function () { T.run(); hint.textContent = T.cut.bgFrac < .05 ? '找不太到背景：可以調高「範圍」，或用「擦掉」筆刷' : '用「保留／擦掉」筆刷修邊'; draw(); showTab(tab); });
      } else if (k === 'erase') {
        var mc = document.createElement('canvas'); mc.width = prev.width; mc.height = prev.height;
        T = { k: k, mc: mc, on: false, r: 26, brush: 'paint' };
        T.view = function () { var c = TL.fit(prev, 1100), g = c.getContext('2d'); g.drawImage(mc, 0, 0, c.width, c.height); return c; };
        T.down = function (q) { T.on = true; T.last = [q[0] * mc.width, q[1] * mc.height]; brushPaint(mc.getContext('2d'), T.last, [T.last[0] + .1, T.last[1]], T.r * mc.width / 1100, T.brush === 'clear'); };
        T.move = function (q) { var b = [q[0] * mc.width, q[1] * mc.height]; brushPaint(mc.getContext('2d'), T.last, b, T.r * mc.width / 1100, T.brush === 'clear'); T.last = b; };
        T.up = function () { T.on = false; };
        T.apply = function () {
          busy('補起來中…', function () {
            var out = TL.inpaint(img, mc, 2000);
            if (E.alpha) { var g = out.getContext('2d'), a = TL.fit(img, Math.max(out.width, out.height)); g.globalCompositeOperation = 'destination-in'; g.drawImage(a, 0, 0); }
            bake(out); var g2 = mc.getContext('2d'); g2.clearRect(0, 0, mc.width, mc.height); draw(); hint.textContent = '補好了。還可以再塗別的地方，或按「完成」';
          });
        };
        hint.textContent = '塗滿要移除的東西（塗大一點點比較自然）';
      }
      draw(); showTab(tab);
    }
    function toolPanel() {
      var head = '<div class="ed-tool"><b>' + { persp: '透視校正', cut: '去背', erase: '物件移除' }[T.k] + '</b><span class="sp"></span><button class="pill" data-e="tCancel">' + (T.k === 'erase' ? '完成' : '取消') + '</button><button class="pill pri" data-e="tApply">' + (T.k === 'erase' ? '移除' : '套用') + '</button></div>';
      if (T.k === 'persp') return head + '<div class="chips"><button class="pill" data-e="tAuto">' + ic('spark') + '自動找邊</button></div><p class="ed-p">拉正後會變成四個角圍起來的長方形。</p>';
      if (T.k === 'cut') return head + '<div class="chips"><button class="pill' + (T.brush === 'keep' ? ' on' : '') + '" data-e="tBrush" data-v="keep">保留（塗回來）</button><button class="pill' + (T.brush === 'erase' ? ' on' : '') + '" data-e="tBrush" data-v="erase">擦掉</button></div>' +
        '<label class="ed-sl"><span>背景範圍</span><input type="range" min="8" max="90" value="' + T.tol + '" data-t="tol"><em class="num">' + T.tol + '</em></label>' +
        '<label class="ed-sl"><span>筆刷大小</span><input type="range" min="6" max="70" value="' + T.r + '" data-t="r"><em class="num">' + T.r + '</em></label>' +
        '<p class="ed-p">自動去背最適合純色、乾淨的背景（立繪、截圖、商品照）；背景複雜時用筆刷修。</p>';
      return head + '<div class="chips"><button class="pill' + (T.brush === 'paint' ? ' on' : '') + '" data-e="tBrush" data-v="paint">塗要移除的</button><button class="pill' + (T.brush === 'clear' ? ' on' : '') + '" data-e="tBrush" data-v="clear">擦掉塗錯的</button></div>' +
        '<label class="ed-sl"><span>筆刷大小</span><input type="range" min="8" max="80" value="' + T.r + '" data-t="r"><em class="num">' + T.r + '</em></label>' +
        '<p class="ed-p">適合天空、牆、地面這類單純背景上的小東西。大塊或背景圖案複雜時會糊，可以分幾次塗。</p>';
    }
    el.addEventListener('input', function (e) {
      var tk = e.target.getAttribute('data-t'); if (!tk || !T) return;
      var v = +e.target.value; T[tk] = v; var em = e.target.parentNode.querySelector('em'); if (em) em.textContent = v;
      if (tk === 'tol' && T.k === 'cut') { clearTimeout(T.tt); T.tt = setTimeout(function () { busy('重新找背景…', function () { T.run(); hint.textContent = '用「保留／擦掉」筆刷修邊'; draw(); }); }, 220); }
    });
    function saveSheet() {
      var s = AL.sheet('<h3>存起來</h3><p class="lead">原圖一直保留，之後可以在「⋯ › 還原成原圖」。</p><div class="btns" style="flex-direction:column"><button class="pill pri" data-x="over">儲存（保留原圖）</button><button class="pill" data-x="copy">另存一張副本</button><button class="pill" data-x="0">繼續編輯</button></div>', { focus: false });
      s.el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-x]'); if (!b) return; var x = b.getAttribute('data-x'); s.close(); if (x === '0') return;
        toast('處理中…');
        setTimeout(function () {
          var out;
          try { out = render(img, E, 4096); if (E.sharp) sharpen(out); } catch (er) { toast('照片太大，處理不了'); return; }
          var png = E.frame === 'round' || !!E.alpha;
          DB.canvasBlob(out, png ? 'image/png' : 'image/jpeg', .92).then(async function (b2) { await verify();return DB.saveEdit(id,b2,x==='copy'); }).then(function (r) {
            if (E.frame === 'polaroid') DB.patch([x === 'copy' && r && r.id ? r.id : id], function (q) { if (q.kind.indexOf('polaroid') < 0) q.kind.push('polaroid'); }).catch(e=>toast(e.message||'相簿未儲存'));
            toast(x === 'copy' ? '另存了一張副本' : '存好了'); close(); AL.viewerRefresh();
          }, function (er) { toast(er && er.message ? er.message : '存不進去'); });
        }, 30);
      });
    }
  };
  function sharpen(cv) {
    var g = cv.getContext('2d'), w = cv.width, h = cv.height;
    if (w * h > 9e6) return;
    var d = g.getImageData(0, 0, w, h), s = new Uint8ClampedArray(d.data), a = d.data, k = .45;
    for (var y = 1; y < h - 1; y++) for (var x = 1; x < w - 1; x++) {
      var i = (y * w + x) * 4;
      for (var c = 0; c < 3; c++) { var v = s[i + c] * (1 + 4 * k) - k * (s[i + c - 4] + s[i + c + 4] + s[i + c - w * 4] + s[i + c + w * 4]); a[i + c] = v; }
    }
    g.putImageData(d, 0, 0);
  }
  AL.batchFilter = function (ids, f) {
    const verify=DB.permission(ids);
    var n = 0;
    toast('套用中… 0 / ' + ids.length);
    ids.reduce(function (pr, id) {
      return pr.then(function () {
        var p = DB.byId(id); if (!p || p.video) return;
        return srcImg(id).then(function (im) { var out = render(im, { f: f, frame: f === 'film' ? 'none' : 'none' }, 4096); return DB.canvasBlob(out, 'image/jpeg', .92); }).then(async function(b){await verify(id);return DB.saveEdit(id,b,false);}).then(function () { n++; if (n % 3 === 0) toast('套用中… ' + n + ' / ' + ids.length); }, function () { /* 略過 */ });
      });
    }, Promise.resolve()).then(function () { toast('套用了 ' + n + ' 張「' + (FK[f] ? FK[f][1] : f) + '」，原圖都還在'); });
  };

  // ============================================================
  // 07｜實體相冊模擬（電子書）
  // ============================================================
  var actx = null;
  function flipSound() {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      var n = actx.sampleRate * .32, buf = actx.createBuffer(1, n, actx.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) { var t = i / n; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.2) * (t < .08 ? t / .08 : 1); }
      var src = actx.createBufferSource(), bp = actx.createBiquadFilter(), g = actx.createGain();
      bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = .7; g.gain.value = .22;
      src.buffer = buf; src.connect(bp); bp.connect(g); g.connect(actx.destination); src.start();
    } catch (e) { /* 略過 */ }
  }
  AL.book = function (o) {
    var a = o.album ? AL.albumOf(o.album) : null;
    var ids = o.ids || (a ? AL.albumPhotos(a.id, true).map(function (p) { return p.id; }) : []);
    var ps = ids.map(DB.byId).filter(function (p) { return p && !p.del && !p.video; });
    if (!ps.length) { toast('這本還沒有照片'); return; }
    var st = (a && a.style) || o.style || 'vintage', title = (a && a.n) || o.title || '紀念冊', key = o.key || (a ? 'album:' + a.id : 'tmp');
    var pages = [{ t: 'cover' }, { t: 'title' }];
    ps.forEach(function (p) { pages.push({ t: 'photo', p: p }); });
    pages.push({ t: 'letter' });
    if (pages.length % 2) pages.push({ t: 'blank' });
    pages.push({ t: 'end' }); pages.push({ t: 'back' });
    if (pages.length % 2) pages.splice(pages.length - 1, 0, { t: 'blank' });
    var leaves = pages.length / 2, cur = 0;
    var bm = ((AL.S.PR.bookmarks || {})[key]) || 0;
    var el = document.createElement('div'); el.className = 'bk bks-' + st; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '電子紀念冊 ' + title);
    var d0 = new Date(ps[0].at), d1 = new Date(ps[ps.length - 1].at);
    function pageHTML(pg, i) {
      var side = i % 2 ? 'l' : 'r';
      if (pg.t === 'cover') return '<div class="bk-cover"><i' + AL.bg((a && a.cover) || ps[0].id, 'f') + '></i><span class="kick">' + esc(st === 'film' ? 'ROLL NO.001' : st === 'holo' ? 'MEMORY ARCHIVE' : 'Memories') + '</span><b>' + esc(title) + '</b><small class="num">' + d0.getFullYear() + '.' + (d0.getMonth() + 1) + ' — ' + d1.getFullYear() + '.' + (d1.getMonth() + 1) + '</small></div>';
      if (pg.t === 'back') return '<div class="bk-cover bk-back"><span>WARMTH</span></div>';
      if (pg.t === 'title') return '<div class="bk-pg ' + side + '"><div class="bk-ti"><span class="kick">A little book of</span><b>' + esc(title) + '</b><p>' + ps.length + ' 張照片<br>' + AL.ymdZh(d0) + (ps.length > 1 ? '<br>～' + AL.ymdZh(d1) : '') + '</p></div></div>';
      if (pg.t === 'letter') { var lt = (a && a.letter) || ''; return '<div class="bk-pg ' + side + '"><button class="bk-env" data-b="letter" aria-label="打開信"><span class="flap"></span><span class="seal">❦</span><span class="to">' + (lt ? '給未來的自己' : '寫一封信放在這裡') + '</span></button></div>'; }
      if (pg.t === 'end') return '<div class="bk-pg ' + side + '"><div class="bk-ti"><span class="kick">The end</span><b style="font-size:20px">未完待續</b><p>下一頁，留給還沒發生的回憶。</p></div></div>';
      if (pg.t === 'blank') return '<div class="bk-pg ' + side + '"></div>';
      var p = pg.p, n = ps.indexOf(p) + 1;
      return '<div class="bk-pg ' + side + '"><figure class="bk-ph" style="--r:' + (((n * 37) % 7) - 3) + 'deg"><i' + AL.bg(p.id, 'f') + '></i></figure>' +
        '<button class="bk-cap" data-b="cap" data-id="' + p.id + '">' + esc(p.note || '輕觸寫一句話…') + '</button><span class="bk-no num">' + AL.md(p.at) + ' · ' + AL.pad(n) + '</span></div>';
    }
    var lv = '';
    for (var i = 0; i < leaves; i++) lv += '<div class="lf" data-i="' + i + '" style="z-index:' + (leaves - i) + '"><div class="fc fr">' + pageHTML(pages[i * 2], i * 2) + '</div><div class="fc bk2">' + pageHTML(pages[i * 2 + 1], i * 2 + 1) + '</div></div>';
    el.innerHTML = '<div class="bk-top"><button class="ib" data-b="close" aria-label="關閉">' + ic('x') + '</button><span class="bk-t"><b>' + esc(title) + '</b><small class="num" data-pn></small></span><button class="ib" data-b="mark" aria-label="書籤">' + '<svg class="ic" viewBox="0 0 24 24"><path d="M7 4h10v16l-5-4-5 4z"/></svg></button><button class="ib" data-b="snd" aria-label="翻頁音效">' + '<svg class="ic" viewBox="0 0 24 24"><path d="M5 9.5h3.5L13 5.5v13l-4.5-4H5zM16.5 9a4 4 0 0 1 0 6"/></svg></button><button class="ib" data-b="mus" aria-label="背景音樂">' + '<svg class="ic" viewBox="0 0 24 24"><path d="M9 17.5V6l10-2v11.5M9 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 15.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM9 9.5l10-2"/></svg></button></div>' +
      '<div class="bk-stage"><div class="bk-book">' + lv + '<span class="ribbon" aria-hidden="true"></span></div></div>' +
      '<div class="bk-bot"><button class="pill" data-b="prev">‹ 上一頁</button><span class="bk-hint">拖曳書頁翻頁</span><button class="pill" data-b="next">下一頁 ›</button></div>';
    layer().appendChild(el);
    AL.hydrate(el);
    var book = $('.bk-book', el), lfs = $$('.lf', el), snd = AL.S.PR.bookSnd !== false;
    var top = { close: function () { close(); } }; tops.push(top);
    // 背景音樂：現場合成的音樂盒（album-tools.js），依相冊主題換調性；瀏覽器要使用者先碰一下才能出聲，所以第一次點書或翻頁時才開始
    var mus = AL.S.PR.bookMusic === true, box = null;
    var mood = /star|holo|rose|dark/.test(st) ? 'night' : (new Date().getMonth() === 11 || new Date().getMonth() <= 1) ? 'snow' : 'warm';
    function music(on) {
      if (on && !box && window.AlbumTools) box = window.AlbumTools.musicBox(mood);
      if (!on && box) { box.stop(); box = null; }
      var b = $('[data-b="mus"]', el); if (b) b.classList.toggle('on', !!box);
    }
    el.addEventListener('pointerdown', function () { if (mus && !box) music(true); }, { once: false });
    function close() { music(false); el.classList.remove('on'); tops.splice(tops.indexOf(top), 1); setTimeout(function () { el.remove(); }, 450); }
    function lay(anim) {
      lfs.forEach(function (l, i) {
        l.style.transition = anim === false ? 'none' : '';
        l.style.transform = 'rotateY(' + (i < cur ? -180 : 0) + 'deg)';
        l.style.zIndex = i < cur ? i + 1 : leaves - i;
      });
      book.classList.toggle('closed', cur === 0); book.classList.toggle('done', cur === leaves);
      $('[data-pn]', el).textContent = cur === 0 ? '封面' : cur === leaves ? '封底' : (cur * 2 - 1) + '–' + (cur * 2) + ' / ' + (pages.length - 2);
      $('.ribbon', el).classList.toggle('on', bm > 0 && bm === cur);
      $('[data-b="mark"]', el).classList.toggle('on', bm > 0 && bm === cur);
      $('[data-b="snd"]', el).classList.toggle('on', snd);
    }
    function go(d) { var n = clamp(cur + d, 0, leaves); if (n === cur) return; cur = n; if (snd) flipSound(); AL.vib(5); lay(); }
    if (bm > 0 && bm < leaves) { cur = bm; setTimeout(function () { toast('從書籤那一頁繼續'); }, 500); }
    lay(false);
    requestAnimationFrame(function () { el.classList.add('on'); });
    // 拖曳翻頁
    var dr = null;
    book.addEventListener('pointerdown', function (e) {
      if (e.target.closest('[data-b]')) return;
      var r = book.getBoundingClientRect(), right = e.clientX > r.left + r.width / 2;
      var i = right ? cur : cur - 1; if (i < 0 || i >= leaves) return;
      dr = { i: i, x: e.clientX, w: r.width / 2, fwd: right, moved: false };
      lfs[i].style.transition = 'none'; lfs[i].style.zIndex = leaves + 2;
      try { book.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
    });
    book.addEventListener('pointermove', function (e) {
      if (!dr) return;
      var dx = e.clientX - dr.x; if (Math.abs(dx) > 5) dr.moved = true;
      var a2 = dr.fwd ? clamp(dx / dr.w * 180, -180, 0) : clamp(-180 + dx / dr.w * 180, -180, 0);
      dr.a = a2; lfs[dr.i].style.transform = 'rotateY(' + a2 + 'deg)';
      lfs[dr.i].style.setProperty('--shade', String(Math.abs(Math.sin(a2 * Math.PI / 180)) * .45));
    });
    function up(e) {
      if (!dr) return;
      var d2 = dr; dr = null; lfs[d2.i].style.transition = ''; lfs[d2.i].style.setProperty('--shade', '0');
      if (!d2.moved) {
        var r = book.getBoundingClientRect();
        if (!e.target.closest('[data-b]')) go(e.clientX > r.left + r.width / 2 ? 1 : -1);
        else lay();
        return;
      }
      if (d2.fwd && d2.a < -55) go(1); else if (!d2.fwd && d2.a > -125) go(-1); else lay();
    }
    book.addEventListener('pointerup', up); book.addEventListener('pointercancel', up);
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-b]'); if (!b) return;
      var k = b.getAttribute('data-b');
      if (k === 'close') close();
      else if (k === 'prev') go(-1); else if (k === 'next') go(1);
      else if (k === 'snd') { snd = !snd; DB.setPrefs({ bookSnd: snd }).catch(e=>toast(e.message||'相簿未儲存')); lay(); }
      else if (k === 'mus') { mus = !box; DB.setPrefs({ bookMusic: mus }).catch(e=>toast(e.message||'相簿未儲存')); music(mus); toast(mus ? '背景音樂：音樂盒（' + { warm: '溫暖', night: '夜晚', snow: '冬雪' }[mood] + '）' : '音樂關了'); }
      else if (k === 'mark') { var all = Object.assign({}, AL.S.PR.bookmarks || {}); bm = bm === cur ? 0 : cur; all[key] = bm; DB.setPrefs({ bookmarks: all }).catch(e=>toast(e.message||'相簿未儲存')); toast(bm ? '夾了書籤' : '拿掉書籤'); lay(); }
      else if (k === 'cap') {
        var p = DB.byId(b.getAttribute('data-id'));
        AL.prompt('寫在照片下面', p.note, '今天的雪下得很安靜。').then(function (t) { if (t == null) return; DB.put({...p,note:t}).then(function () { b.textContent = t || '輕觸寫一句話…'; }).catch(e=>toast(e.message||'相簿未儲存')); });
      }
      else if (k === 'letter') {
        var lt = (a && a.letter) || '';
        var s = AL.sheet('<div class="bk-letter"><span class="kick">Dear me</span><textarea class="inp" rows="9" maxlength="1500" placeholder="寫一封信給以後翻開這本相冊的自己…">' + esc(lt) + '</textarea></div><div class="btns"><button class="pill" data-x="0">闔上</button>' + (a ? '<button class="pill pri" data-x="1">封好信</button>' : '') + '</div>', { focus: !lt });
        s.el.addEventListener('click', function (e2) { var x = e2.target.closest('[data-x]'); if (!x) return; if (x.getAttribute('data-x') === '1' && a) { a.letter = $('textarea', s.el).value.trim(); DB.saveAlbums(AL.S.A).then(function () { $('.to', b).textContent = a.letter ? '給未來的自己' : '寫一封信放在這裡'; toast('信封好了'); }).catch(e=>toast(e.message||'相簿未儲存')); } s.close(); });
      }
    });
    el.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); });
  };

  // ============================================================
  // 拼圖
  // ============================================================
  AL.collage = function (mode) {
    var max = mode === 'nine' ? 9 : mode === 'long' ? 12 : 6;
    AL.pickPhotos(mode === 'nine' ? '九宮格：選 2～9 張' : mode === 'long' ? '長圖：選 2～12 張' : '自由拼貼：選 2～6 張', { max: max }).then(function (ids) {
      if (!ids) return;
      if (ids.length < 2) { toast('至少選兩張'); return; }
      toast('拼起來中…');
      Promise.all(ids.map(srcImg)).then(function (ims) {
        var seed = 1;
        function make() {
          var c = document.createElement('canvas'), g = c.getContext('2d');
          if (mode === 'nine') {
            var n = ims.length, cols = n <= 4 ? 2 : 3, rows = Math.ceil(n / cols), S = 720, gap = 12;
            c.width = cols * S + (cols + 1) * gap; c.height = rows * S + (rows + 1) * gap; g.fillStyle = '#FBF8F2'; g.fillRect(0, 0, c.width, c.height);
            ims.forEach(function (im, i) { cover(g, im, gap + (i % cols) * (S + gap), gap + Math.floor(i / cols) * (S + gap), S, S); });
          } else if (mode === 'long') {
            var W2 = 1080, hs = ims.map(function (im) { return Math.round(W2 * im.naturalHeight / im.naturalWidth); }), gp = 16;
            c.width = W2 + gp * 2; c.height = hs.reduce(function (a, b) { return a + b + gp; }, gp) + 90; g.fillStyle = '#0D1426'; g.fillRect(0, 0, c.width, c.height);
            var y = gp; ims.forEach(function (im, i) { g.drawImage(im, gp, y, W2, hs[i]); y += hs[i] + gp; });
            g.fillStyle = '#CDB58A'; g.font = 'italic 34px "Cormorant Garamond",serif'; g.textAlign = 'center'; g.fillText('— WARMTH · ' + AL.ymdZh(Date.now()) + ' —', c.width / 2, c.height - 34);
          } else {
            var CW = 1440, CH = 1800; c.width = CW; c.height = CH;
            var gr = g.createLinearGradient(0, 0, 0, CH); gr.addColorStop(0, '#F6EFE4'); gr.addColorStop(1, '#EADFCB'); g.fillStyle = gr; g.fillRect(0, 0, CW, CH);
            var rnd = function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
            var cols2 = 2, rows2 = Math.ceil(ims.length / cols2);
            ims.forEach(function (im, i) {
              var cx = CW * ((i % cols2) + .5) / cols2 + (rnd() - .5) * 120, cy = CH * (Math.floor(i / cols2) + .5) / rows2 + (rnd() - .5) * 100, S2 = 560 + rnd() * 80, rot = (rnd() - .5) * .3;
              g.save(); g.translate(cx, cy); g.rotate(rot); g.shadowColor = 'rgba(60,40,20,.35)'; g.shadowBlur = 24; g.shadowOffsetY = 10;
              g.fillStyle = '#FFFFFF'; g.fillRect(-S2 / 2 - 18, -S2 / 2 - 18, S2 + 36, S2 + 96); g.shadowColor = 'transparent';
              cover(g, im, -S2 / 2, -S2 / 2, S2, S2);
              g.fillStyle = 'rgba(255,205,215,.8)'; g.save(); g.rotate(-.08); g.fillRect(-70, -S2 / 2 - 40, 140, 40); g.restore();
              g.restore();
            });
          }
          return c;
        }
        var c = make();
        var s = AL.sheet('<h3>拼圖</h3><div style="border-radius:14px;overflow:hidden;max-height:52vh;overflow-y:auto"><img alt="拼圖預覽" style="width:100%;display:block"></div><div class="btns">' + (mode === 'free' ? '<button class="pill" data-x="re">重新排列</button>' : '') + '<button class="pill pri" data-x="save">存到相簿</button></div>', { focus: false });
        var im0 = $('img', s.el); im0.src = c.toDataURL('image/jpeg', .8);
        s.el.addEventListener('click', function (e) {
          var b = e.target.closest('[data-x]'); if (!b) return;
          if (b.getAttribute('data-x') === 're') { seed = Math.floor(Math.random() * 9999) + 1; c = make(); im0.src = c.toDataURL('image/jpeg', .8); return; }
          b.disabled = true;
          DB.canvasBlob(c, 'image/jpeg', .9).then(function (bl) { return DB.add(bl, { src: 'collage', name: (mode === 'nine' ? '九宮格' : mode === 'long' ? '長圖' : '自由拼貼') + ' ' + AL.ymd(Date.now()), kind: ['polaroid'].filter(function () { return mode === 'free'; }), at: Date.now() }); }).then(function () { s.close(); toast('存到相簿了'); });
        });
      }, function () { toast('有照片讀不出來'); });
    });
  };
  function cover(g, im, x, y, w, h) {
    var iw = im.naturalWidth, ih = im.naturalHeight, k = Math.max(w / iw, h / ih), sw = w / k, sh = h / k;
    g.drawImage(im, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
  }

  // ============================================================
  // 09｜桌面小工具：交給主畫面自己的相框小組件（位置、大小、編輯都照主畫面的規則）
  // ============================================================
  function homeInst() {
    try {
      var fs = window.parent.document.querySelectorAll('iframe');
      for (var i = 0; i < fs.length; i++) { var w = fs[i].contentWindow; if (w && w.WOS && w.WOS.page === 'Home' && w.WOS.instance) { var inst = w.WOS.instance(); if (inst && typeof inst.wAdd === 'function') return inst; } }
    } catch (e) { /* 略過 */ }
    return null;
  }
  AL.widget = function (kind, ids) {
    var need = kind === 'wall' ? 6 : 1;
    (ids && ids.length ? Promise.resolve(ids) : AL.pickPhotos(kind === 'wall' ? '照片牆：選 2～6 張' : '選一張放到桌面', { max: need })).then(async function (ids2) {
      if (!ids2 || !ids2.length) return;
      const verify=DB.permission(ids2);
      if(ids2.some(id=>DB.byId(id)?.priv)&&!await AL.confirmBox('將私密照片放在桌面？','這會另存一份桌面可見的圖片。','同意使用'))return;
      await verify();
      var frameK = kind === 'film' ? 'film' : kind === 'wall' ? 'none' : 'polaroid', sz = kind === 'wall' ? 'm' : 's';
      var now = new Date(), cap = kind === 'film' ? 'FILM NO.001' : kind === 'wall' ? '生活中的小小碎片' : 'Little memories♡';
      var p0 = DB.byId(ids2[0]); if (p0 && p0.note && kind === 'polaroid') cap = p0.note.slice(0, 16);
      var mk = kind === 'wall' ? Promise.all(ids2.slice(0, 6).map(srcImg)).then(function (ims) {
        var c = document.createElement('canvas'); c.width = 840; c.height = 400; var g = c.getContext('2d'); g.fillStyle = '#0D1426'; g.fillRect(0, 0, 840, 400);
        var cells = ims.length <= 2 ? [[0, 0, 420, 400], [420, 0, 420, 400]] : ims.length === 3 ? [[0, 0, 420, 400], [420, 0, 420, 200], [420, 200, 420, 200]] : [[0, 0, 400, 400], [400, 0, 220, 200], [620, 0, 220, 200], [400, 200, 220, 200], [620, 200, 220, 200], [0, 0, 0, 0]];
        if (ims.length >= 6) cells = [[0, 0, 280, 400], [280, 0, 280, 200], [560, 0, 280, 200], [280, 200, 186, 200], [466, 200, 187, 200], [653, 200, 187, 200]];
        ims.forEach(function (im, i) { var r = cells[i]; if (r && r[2]) { g.save(); rrPath(g, r[0] + 3, r[1] + 3, r[2] - 6, r[3] - 6, 14); g.clip(); cover(g, im, r[0] + 3, r[1] + 3, r[2] - 6, r[3] - 6); g.restore(); } });
        return c.toDataURL('image/jpeg', .84);
      }) : DB.fullBlob(ids2[0]).then(function (b) { return AL.shrinkData(b, 640, .85); }).then(function (r) { return r.url; });
      return mk.then(async function (img) {
        await verify();
        if (img.length > 880000) { toast('照片太大，放不進小組件'); return; }
        var cfg = { img: img, frame: frameK, cap: cap, pre: 0 };
        var inst = homeInst();
        if (inst) {
          if (!inst.deskCurrent?.()) { toast('桌面狀態已改變，請重新開啟'); return; }
          if (inst._deskProblem) { toast(inst.deskMessage()); return; }
          const same=(inst.state.wl||[]).filter(w=>w.k==='photo' && w.sz===sz && w.c?.frame===frameK);
          // The new photo and the page it belongs on are one change. Don't
          // mark the album entry until Home confirms the write.
          const ok=same.length ? inst.wCfg(same[same.length-1].id,cfg,true) : inst.wAdd('photo',sz,cfg);
          if (!ok) { toast(inst._deskProblem?inst.deskMessage():'主畫面放滿了，先移除一些小組件吧'); return; }
          done();
          return;
        }
        // 單獨開啟相簿時保留未知格式，不用空清單取代無法讀取的資料。
        try {
          const key='warmth.home.widgets', raw=localStorage.getItem(key);
          const o=raw===null ? {v:1,seq:4,list:[]} : JSON.parse(raw);
          if (o?.v!==1 || !Array.isArray(o.list) || o.list.some(w=>!w?.id || typeof w.k!=='string')) {
            toast('無法讀取桌面，已保留原檔'); return;
          }
          const ex=o.list.find(w=>w.k==='photo' && w.sz===sz && w.c?.frame===frameK);
          if (ex) ex.c={...ex.c,...cfg};
          else {
            const used=new Set(o.list.map(w=>String(w.id)));
            o.seq=Number.isSafeInteger(o.seq) && o.seq>0 && o.seq<1e9 ? o.seq : o.list.length+1;
            while (used.has('w'+o.seq)) o.seq++;
            o.list.push({id:'w'+o.seq++,k:'photo',sz:sz,p:0,st:{sk:'glass',c:0,op:100,r:28,f:'sans',ink:'auto'},c:cfg});
          }
          if (localStorage.getItem(key)!==raw || AL.W?.isCurrentProfile?.()===false || window.top.ywLock?.writable?.()===false) {
            toast('桌面已更新，請再試一次'); return;
          }
          const saved=JSON.stringify(o);
          localStorage.setItem(key,saved);
          if (localStorage.getItem(key)!==saved) { toast('桌面尚未儲存，請再試一次'); return; }
          done();
        } catch (e) { toast(e instanceof SyntaxError?'無法讀取桌面，已保留原檔':'裝置空間不夠，小組件沒有存到'); }
      }, function () { toast('照片讀不出來'); });
      function done() {
        ids2.forEach(function (id) { var p = DB.byId(id); if (p && kind === 'polaroid' && p.kind.indexOf('polaroid') < 0) { DB.put({...p,kind:p.kind.concat('polaroid')}).catch(e=>toast(e.message||'相簿未儲存')); } });
        toast('放到主畫面了（' + (kind === 'film' ? '膠片' : kind === 'wall' ? '照片牆' : '拍立得') + '）', AL.W && AL.W.home ? { n: '去看看', go: function () { AL.W.home(); } } : null);
      }
    }).catch(e=>toast(e.message||'相簿狀態已改變，請重新選擇'));
  };
})();
