/* WARMTH OS 音樂播放器：更多播放樣式（播放模式那一排，和「立體、黑膠、封套…」一起隨時切換）
   掛在 Music.dc.html 全螢幕播放器的空位 #mxs（播放模式是下面七種之一時才有）：
   - line  線稿：白色線條唱盤，藍色唱臂；播放時唱盤傾斜成立體，音符從溝紋裡一個個升起來
   - carou 木馬：桃紅底、奶油色唱機；播放時金色旋轉木馬從唱片上升起，木馬上下起伏、繞著轉，歌名用手寫字慢慢寫出來
   - holo  幻彩卡：粉彩光暈背景上一張玻璃卡片，壓克力唱盤裡放幻彩 CD；手指移動卡片會跟著傾斜
   - mag   雜誌：整頁專輯取色，大標題、撕紙邊的封面照片、PLAY 標籤、右邊曲目表
   - shelf 書架：一排專輯盒立在架上，正在播的抽出來、黑膠從盒子裡滑出；下面是時間軸
   - crate 唱片箱：木箱裡一疊唱片往後靠，前面那張舉起來；上下滑可以翻、點前面那張就播
   - spine CD 牆：一排透明 CD 盒的書背，正在播的打開成一整盒、光碟滑出來轉
   - glass 玻璃：一圈厚玻璃卡片浮在空中，正在播的那張面向你、其他的往後轉；封面隔著玻璃看（中間清楚、邊緣霧化），背景是封面顏色的點點雲；左右滑換歌
   點唱盤／封面／前面那張玻璃＝播放暫停；點書背、曲目、後面的唱片、旁邊的玻璃＝換成那首。
   減少動態效果（播放器設定、系統的減少動態、省電模式）開著時不轉、不飄，只留靜態的樣子。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || typeof W.adapt !== 'function') return;
  var KEYS = ['line', 'carou', 'holo', 'mag', 'shelf', 'crate', 'spine', 'glass'];
  var NAMES = { line: '線稿', carou: '木馬', holo: '幻彩卡', mag: '雜誌', shelf: '書架', crate: '唱片箱', spine: 'CD 牆', glass: '玻璃' };
  var NOTES = ['♪', '♫', '♬', '♩', '♭', '♯', '𝄞'];
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function picUrl(u, n) { return String(u || '').replace(/^http:\/\//, 'https://').split('?')[0].replace(/["'\\()\s]/g, '') + '?param=' + n + 'y' + n; }
  function seeded(n) { var x = Math.floor(Math.abs(Number(n) || 7) * 2654435761) % 4294967296 || 1; return function () { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  W.adapt('Music', function (inst) {
    if (!inst || typeof inst.song !== 'function' || inst.__mxs) return;
    inst.__mxs = true;
    try { init(inst); } catch (e) { console.warn('[music-styles]', e); }
  });

  function init(inst) {
    css();
    var root = document.createElement('div');
    root.className = 'mxs';
    var st = { key: '', mode: '', browse: 0, browseFor: null, tiltX: 0, tiltY: 0 };

    function cur() { return inst.song(inst.state.cur) || null; }
    function hero() { return cur() || (inst.SONGS || []).filter(function (x) { return !x.nc; })[0] || (inst.SONGS || [])[0] || null; }
    function qIds() { var s = inst.state; return s.queue && s.queue.length ? s.queue : (inst.SONGS || []).map(function (x) { return x.id; }); }
    function around(n, back) {   // 以正在播的為中心，前面 back 首、總共 n 首
      var q = qIds(), so = hero(), out = [];
      if (!q.length) return so ? [so] : [];
      var i0 = Math.max(0, so ? q.indexOf(so.id) : 0), m = Math.min(n, q.length);
      for (var k = 0; k < m; k++) { var x = inst.song(q[((i0 - back + k) % q.length + q.length) % q.length]); if (x) out.push(x); }
      return out;
    }
    function cols(so) { var c = (so && so.c) || []; return [c[0] || '#3A3F7A', c[1] || '#8FB8FF']; }
    function art(so, px) {   // 會放進 style="…"：網址用單引號，不然屬性在 url( 就斷掉、封面出不來
      var g = so && so.pic ? 'linear-gradient(150deg,' + cols(so)[0] + ',' + cols(so)[1] + ')' : (inst.cover ? inst.cover(so) : 'linear-gradient(150deg,#3A3F7A,#8FB8FF)');
      return (so && so.pic ? "url('" + picUrl(so.pic, px) + "') center/cover no-repeat, " + g : g).replace(/"/g, "'");
    }
    function artist(so) { return so ? (so.a || []).join(' / ') : ''; }
    function fmt(t) { return inst.fmt ? inst.fmt(t) : String(Math.floor(t)); }
    function playing() { return !!inst.state.playing && !!cur(); }

    // ---------- 七種樣式 ----------
    var B = {};
    B.line = function (so) {
      var r = seeded(so ? so.id : 3), notes = '';
      for (var i = 0; i < 16; i++) {
        var a = r() * Math.PI * 2, d = 26 + r() * 58, x = 85 + Math.cos(a) * d, y = 85 + Math.sin(a) * d;
        notes += '<i style="left:' + x.toFixed(0) + 'px;top:' + y.toFixed(0) + 'px;--d:' + (2.6 + r() * 2.2).toFixed(2) + 's;--dl:-' + (r() * 4).toFixed(2) + 's;--sz:' + (12 + r() * 14).toFixed(0) + 'px;--rz:' + (r() * 50 - 25).toFixed(0) + 'deg">' + NOTES[i % NOTES.length] + '</i>';
      }
      return '<div class="ln"><div class="ln-sc"><div class="ln-pl" data-act="toggle">' +
        '<div class="ln-rec"><b class="ln-rip"></b><b class="ln-rip r2"></b><span class="ln-lab"></span></div>' +
        '<svg class="ln-arm" viewBox="0 0 80 120" aria-hidden="true"><circle cx="62" cy="12" r="7" fill="#C9CED8"/><path d="M62 12 L66 70 Q66 92 46 104" fill="none" stroke="#3E6FD8" stroke-width="3.2" stroke-linecap="round"/><rect x="38" y="100" width="14" height="9" rx="2" fill="#7E8696" transform="rotate(-38 45 104)"/></svg>' +
        '<div class="ln-notes">' + notes + '</div></div></div>' +
        '<p class="ln-time mx-time">00:00</p><p class="ln-ti">' + esc(so ? so.t : '選一首歌') + '</p></div>';
    };
    B.carou = function (so) {
      var ride = '', N = 8;
      for (var i = 0; i < N; i++) {
        var a = i * 360 / N;
        ride += '<span class="cr-p" style="--a:' + a + 'deg;--dl:-' + (i * 0.35).toFixed(2) + 's"><b class="cr-pole"></b><svg class="cr-h" viewBox="0 0 40 30" aria-hidden="true"><path d="M6 20c2-6 7-9 13-9h7l4-5 3 1-1 5 4 3-2 2-4-1-2 4v6h-2l-1-5h-8l-3 5h-2l1-6c-3 0-5 1-7 3z" fill="#FFF8EA"/><path d="M26 6l-2-3 3 1z" fill="#E8C66A"/></svg></span>';
      }
      var sp = '';
      var r = seeded(so ? so.id : 5);
      for (var k = 0; k < 14; k++) sp += '<i style="left:' + (20 + r() * 300).toFixed(0) + 'px;top:' + (10 + r() * 230).toFixed(0) + 'px;--d:' + (1.6 + r() * 2.4).toFixed(2) + 's;--dl:-' + (r() * 3).toFixed(2) + 's"></i>';
      return '<div class="cr"><div class="cr-spk">' + sp + '</div><div class="cr-sc"><div class="cr-base" data-act="toggle">' +
        '<div class="cr-rec"><span class="cr-lab" style="background:' + art(so, 80) + '"></span></div>' +
        '<div class="cr-arm"><b></b><i></i></div>' +
        '<div class="cr-ride"><div class="cr-rot"><b class="cr-ring"></b><b class="cr-ring top"></b><b class="cr-ring hub"></b>' + ride + '</div></div>' +
        '</div></div><p class="cr-ti"><span>' + esc(so ? so.t : 'Golden Reverie') + '</span></p></div>';
    };
    B.holo = function (so) {
      return '<div class="ho"><b class="ho-bl b1"></b><b class="ho-bl b2"></b><b class="ho-bl b3"></b><b class="ho-ln"></b><span class="ho-star">✦</span>' +
        '<div class="ho-card"><div class="ho-box" data-act="toggle"><div class="ho-cd"><span class="ho-art" style="background:' + art(so, 120) + '"></span><span class="ho-scr">' + esc(so ? so.t : 'Best Wishes') + '</span></div>' +
        '<svg class="ho-arm" viewBox="0 0 60 90" aria-hidden="true"><circle cx="46" cy="10" r="7" fill="#F4F6FA" stroke="#C9CFDA"/><path d="M46 10 L48 52 Q48 68 34 78" fill="none" stroke="#DADFE8" stroke-width="3" stroke-linecap="round"/></svg></div>' +
        '<div class="ho-tx"><b>' + esc(so ? so.t : 'Good Fortune') + '</b><small>' + esc(so ? artist(so) + (so.al ? ' · ' + so.al : '') : '') + '</small><button type="button" data-act="toggle" class="ho-go"><span class="mx-pl">播放</span> <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h9M8 4l4 4-4 4M14 3v10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button></div></div></div>';
    };
    B.mag = function (so) {
      var list = around(7, 0), name = so ? (so.a && so.a[0]) || so.t : 'WARMTH';
      var u = 0; for (var ci = 0; ci < name.length; ci++) u += name.charCodeAt(ci) > 0x2e80 ? 1 : 0.78;
      var big = Math.max(20, Math.min(44, Math.floor(184 / Math.max(1, Math.min(u, 9)))));   // 太長的名字換行，最多兩行
      return '<div class="mg" style="--pg:' + inst.mix(cols(so)[1], '#FFE04A', 0.55) + '">' +
        '<p class="mg-k">ALBUMS<small>Nº ' + String(((so && so.id) || 7) % 100).replace(/-/, '') + '</small></p>' +
        '<h3 class="mg-n" style="font-size:' + big + 'px">' + esc(name) + '</h3>' +
        '<svg class="mg-br" viewBox="0 0 160 40" aria-hidden="true"><path d="M4 30C30 8 52 34 78 14s50 10 78-6" fill="none" stroke="' + cols(so)[0] + '" stroke-width="9" stroke-linecap="round" opacity=".85"/></svg>' +
        '<div class="mg-ph" data-act="toggle"><span style="background:' + art(so, 300) + '"></span></div>' +
        '<button type="button" class="mg-play" data-act="toggle"><span class="mx-pl">PLAY</span></button>' +
        '<p class="mg-al">' + esc(so ? so.al || so.t : '') + '</p>' +
        '<ol class="mg-tr">' + list.map(function (x, i) { return '<li data-id="' + x.id + '"' + (so && x.id === so.id ? ' class="on"' : '') + '><i>' + (i < 9 ? '0' : '') + (i + 1) + '</i><b>' + esc(x.t) + '</b><em>' + fmt(x.d) + '</em></li>'; }).join('') + '</ol></div>';
    };
    B.shelf = function (so) {
      var L = around(13, 6), mid = L.indexOf(so), r = seeded(so ? so.id : 9), bars = '';
      if (mid < 0) mid = Math.min(6, L.length - 1);
      for (var k = 0; k < 64; k++) bars += '<i style="height:' + (4 + Math.abs(Math.sin(k * 0.7 + r() * 3)) * 16 + r() * 6).toFixed(0) + 'px"></i>';
      var sp = function (x) { var c = cols(x), h = 132 + Math.round(seeded(x.id)() * 34); return '<button type="button" class="sh-sp" data-id="' + x.id + '" style="height:' + h + 'px;background:linear-gradient(90deg,rgba(0,0,0,.18),rgba(255,255,255,.12) 30%,rgba(0,0,0,.1) 70%,rgba(0,0,0,.28)),' + c[0] + ';--c2:' + c[1] + '"><span>' + esc(x.t) + '</span></button>'; };
      return '<div class="sh"><div class="sh-row">' + L.slice(0, mid).map(sp).join('') +
        '<div class="sh-cur" data-act="toggle"><span class="sh-vin"><i style="background:' + art(so, 80) + '"></i></span><span class="sh-box" style="background:' + art(so, 300) + '"></span></div>' +
        L.slice(mid + 1).map(sp).join('') + '</div><b class="sh-plank"></b>' +
        '<p class="sh-cap"><b>' + esc(so ? so.t : '') + '</b><small>' + esc(artist(so)) + '</small></p>' +
        '<div class="sh-tl"><button type="button" data-act="prev" aria-label="上一首">‹</button><div class="sh-wv">' + bars + '<b class="sh-pg"></b></div><button type="button" data-act="next" aria-label="下一首">›</button></div></div>';
    };
    B.crate = function (so) {
      var L = around(8, 0), b = Math.min(st.browse, L.length - 1), html = '';
      for (var i = L.length - 1; i >= 0; i--) {
        var x = L[i], k = i - b;
        if (k < 0 || k > 4) continue;
        html += '<button type="button" class="ct-rec' + (k === 0 ? ' front' : '') + '" ' + (k === 0 ? 'data-act="cplay" data-id="' + x.id + '"' : 'data-br="' + i + '"') + ' style="--k:' + k + ';background:' + art(x, 300) + '"><span>' + esc(x.t) + '</span></button>';
      }
      var f = L[b] || so;
      return '<div class="ct"><p class="ct-h">選一張，播放。<small>上下滑翻唱片</small></p><div class="ct-sc">' + html + '</div>' +
        '<div class="ct-box"><span>WARMTH RECORDS</span></div>' +
        '<p class="ct-cap"><b>' + esc(f ? f.t : '') + '</b><small>' + esc(artist(f)) + '</small><small class="ct-st"' + (f && so && f.id === so.id ? ' data-live="1">' : '>點前面那張播放') + '</small></p></div>';
    };
    B.spine = function (so) {
      var L = around(13, 5), mid = L.indexOf(so);
      if (mid < 0) mid = Math.min(5, L.length - 1);
      var sp = function (x, i) { return '<button type="button" class="cs-sp" data-id="' + x.id + '" style="background:' + art(x, 200) + ';background-position:' + (20 + (i * 17) % 60) + '% 50%;background-size:auto 100%"><i></i></button>'; };
      return '<div class="cs"><div class="cs-row">' + L.slice(0, mid).map(sp).join('') +
        '<div class="cs-cur" data-act="toggle"><span class="cs-cd"><i style="background:' + art(so, 240) + '"></i></span><span class="cs-case" style="background:' + art(so, 300) + '"><b></b></span></div>' +
        L.slice(mid + 1).map(function (x, i) { return sp(x, i + mid + 1); }).join('') + '</div>' +
        '<p class="cs-cap">' + esc(so ? so.t : '') + '<small>' + esc(artist(so)) + '</small></p></div>';
    };

    // ---------- 玻璃：一圈厚玻璃卡片浮在空中 ----------
    // 卡片的 DOM 一直留著（用歌的 id 對應），換歌只改每張卡的位置，所以會轉過去而不是整個重畫；最多 7 張（前後各 3 張，最外面那兩張透明，等著轉進來）。
    // 隔著玻璃看封面：中間是清楚的封面，往邊緣淡成一張先模糊好的小圖（封面縮成 9×9 再放大，卡片建立時畫一次，不用 filter／backdrop-filter），
    // 邊緣一圈再錯開放大一次（斜邊的折射）；亮邊、斜面、一點色散、高光都是靜態的漸層和內陰影，只有前面那張的傾斜與高光會跟著手指。
    // 背景的點點雲：換歌時畫一次（顏色取自封面），整片只有一個很慢的漂移（播放時才動；減少動態、簡化特效時不動）。
    var G = { on: false, el: null, st: null, dw: null, cv: [], cvi: 0, cards: {}, front: null, key: '', dustKey: '', drag: null, w: 0, raf: 0, gxT: 0, first: true };
    function gReduce() { return root.classList.contains('rd') || document.documentElement.classList.contains('wk-lite'); }
    function gOff() { G.on = false; G.cards = {}; G.drag = null; G.key = ''; G.dustKey = ''; G.front = null; }
    function gBuild() {
      root.className = 'mxs mx-glass';
      root.innerHTML = '<div class="gl" data-no-press><div class="gl-dw" aria-hidden="true"><canvas></canvas><canvas></canvas></div>' +
        '<div class="gl-st" role="group" aria-label="播放清單：左右滑動換歌，點前面那張播放或暫停"></div></div>';
      G.el = root.firstChild; G.dw = G.el.firstChild; G.cv = [G.dw.children[0], G.dw.children[1]]; G.cvi = 0; G.st = G.el.lastChild;
      G.cards = {}; G.front = null; G.key = ''; G.dustKey = ''; G.w = 0; G.on = true; G.first = true;
    }
    function gWin(so) {   // 以正在播的為中心：前 3 首、後 3 首（歌不夠就少放，不重複）
      var q = qIds().filter(function (id) { return !!inst.song(id); }), out = [], seen = {};
      if (!so) return out;
      var i0 = q.indexOf(so.id);
      if (i0 < 0) { q = [so.id].concat(q); i0 = 0; }
      var n = Math.min(7, q.length), back = Math.min(3, Math.floor((n - 1) / 2));
      for (var k = -back; k < n - back; k++) {
        var id = q[((i0 + k) % q.length + q.length) % q.length];
        if (seen[id]) continue;
        seen[id] = 1; out.push({ id: id, k: k });
      }
      return out;
    }
    function gUnit() { return Math.max(132, Math.min((G.w || 390) * 0.36, 236)); }
    function gSlot(kf, sd) {   // kf：離前面幾格（可以是小數，拖曳中）
      var A = Math.abs(kf), s = kf < 0 ? -1 : 1, a1 = Math.min(A, 1), a2 = Math.max(0, Math.min(A - 1, 1)), a3 = Math.max(0, Math.min(A - 2, 1.5)), w = Math.min(A, 1), U = gUnit();
      var x = s * U * (a1 + 0.62 * a2 + 0.5 * a3), z = -(180 * a1 + 200 * a2 + 220 * a3), ry = -s * (40 * a1 + 12 * a2 + 8 * a3), y = sd.dy * w + 10 * a1 - 6 * a2;
      return 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,' + z.toFixed(1) + 'px) rotateY(' + ry.toFixed(2) + 'deg) rotateX(' + (sd.rx * w).toFixed(2) + 'deg) rotateZ(' + (sd.rz * w).toFixed(2) + 'deg)';
    }
    function gOp(kf) { var A = Math.abs(kf); return A <= 1 ? 1 : A <= 2 ? 1 - 0.4 * (A - 1) : Math.max(0, 0.6 * (3 - A)); }
    function gLayout(p) {
      p = p || 0;
      for (var id in G.cards) {
        var c = G.cards[id], kf = c.k + p, A = Math.abs(kf);
        c.el.style.transform = gSlot(kf, c.seed);
        c.el.style.opacity = gOp(kf).toFixed(3);
        c.el.style.zIndex = String(100 - Math.round(A * 10));
        c.el.style.visibility = A > 2.96 ? 'hidden' : 'visible';
      }
    }
    function rrect(g, x, y, w, h, r) { g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    function gTex(cv, url) {   // 先模糊好的封面：只畫、不讀像素（跨網域的封面一樣能畫）
      var im = new Image();
      im.onload = function () {
        try {
          var N = cv.width, t = document.createElement('canvas'), m = document.createElement('canvas'), c2 = document.createElement('canvas');
          t.width = t.height = 9; m.width = m.height = 36; c2.width = c2.height = N;
          var tg = t.getContext('2d'), mg = m.getContext('2d'), g = cv.getContext('2d'), sw = im.naturalWidth || 300, sh = im.naturalHeight || 300;
          tg.drawImage(im, sw * 0.09, sh * 0.09, sw * 0.82, sh * 0.82, 0, 0, 9, 9);   // 中間放大一點：透過厚玻璃看，圖會被放大
          mg.imageSmoothingEnabled = true; mg.drawImage(t, 0, 0, 36, 36);
          g.imageSmoothingEnabled = true; try { g.imageSmoothingQuality = 'high'; } catch (e) { /* 略過 */ }
          g.drawImage(m, 0, 0, N, N);
          c2.getContext('2d').drawImage(cv, 0, 0);
          var o = [[-4, 0], [4, 0], [0, -4], [0, 4]];
          for (var i = 0; i < o.length; i++) { g.globalAlpha = 1 / (i + 2); g.drawImage(c2, o[i][0], o[i][1]); }
          c2.getContext('2d').drawImage(cv, 0, 0);
          var b = N * 0.052, rr = N * 0.104;   // 邊緣一圈：同一張圖再放大、錯開（斜邊的折射）
          g.globalAlpha = 0.92; g.save(); g.beginPath(); rrect(g, 0, 0, N, N, rr); rrect(g, b, b, N - 2 * b, N - 2 * b, Math.max(2, rr - b)); g.clip('evenodd');
          g.drawImage(c2, -N * 0.16, -N * 0.12, N * 1.32, N * 1.3); g.restore(); g.globalAlpha = 1;
          cv.classList.add('on');
        } catch (e) { /* 畫不了：卡片維持封面的漸層底 */ }
      };
      im.src = url;
    }
    function gCard(so) {
      var c = document.createElement('button'), r = seeded(Math.abs(so.id) + 17);
      var sd = { dy: (r() - 0.5) * 22, rz: (r() - 0.5) * 5, rx: (r() - 0.5) * 8, hx: (-30 + r() * 16).toFixed(1) + '%', hy: (-36 + r() * 14).toFixed(1) + '%' };
      c.type = 'button';
      c.className = 'gl-c' + (so.nc ? ' nc' : '');
      c.innerHTML = '<span class="gl-s"><i class="gl-e l"></i><i class="gl-e r"></i><span class="gl-f" style="background:' + (inst.cover ? inst.cover({ c: cols(so) }) : '#22263A').replace(/"/g, "'") + '">' +
        (so.pic ? '<canvas class="gl-b" width="128" height="128"></canvas>' : '<span class="gl-b" style="background:' + (inst.cover ? inst.cover(so) : '').replace(/"/g, "'") + '"></span>') +
        '<span class="gl-a" style="background:' + art(so, 300) + '"></span><i class="gl-r"></i><i class="gl-i"></i><i class="gl-h"></i>' +
        '<span class="gl-t"><b data-t="' + esc(so.t) + '">' + esc(so.t) + '</b><small>' + esc(artist(so)) + '</small></span></span></span>';
      c.style.setProperty('--hx', sd.hx); c.style.setProperty('--hy', sd.hy);
      if (so.pic) gTex(c.querySelector('canvas'), picUrl(so.pic, 300));
      return { el: c, so: so, k: 0, seed: sd, slab: c.firstChild };
    }
    function gKill(id) { var c = G.cards[id]; if (!c) return; clearTimeout(c.t); if (c.el.parentNode) c.el.parentNode.removeChild(c.el); delete G.cards[id]; }
    function gMark() {
      for (var id in G.cards) {
        var c = G.cards[id], f = c.k === 0;
        if (c.gone) continue;
        if (c.el.classList.contains('f') !== f) {
          c.el.classList.toggle('f', f);
          if (!f) { c.slab.style.transform = ''; c.el.style.setProperty('--hx', c.seed.hx); c.el.style.setProperty('--hy', c.seed.hy); }
        }
        if (f) { c.el.setAttribute('data-act', 'toggle'); c.el.removeAttribute('data-id'); }
        else { c.el.removeAttribute('data-act'); c.el.setAttribute('data-id', String(c.so.id)); }
        c.el.tabIndex = Math.abs(c.k) <= 1 ? 0 : -1;
      }
      gLabel();
    }
    function gLabel() {
      var on = playing();
      for (var id in G.cards) {
        if (G.cards[id].gone) continue;
        var c = G.cards[id], l = (c.k === 0 ? (on ? '暫停：' : '播放：') : '換成這首：') + c.so.t;
        if (c.el.getAttribute('aria-label') !== l) c.el.setAttribute('aria-label', l);
      }
    }
    function gCols(so) {   // 點點雲的顏色：封面的主色（music-3d.js 向雲端問來的）＋亮一點的版本，深色的舞台上才看得見
      var c = cols(so), c2 = so && /^#[0-9a-f]{6}$/i.test(so.c2 || '') ? so.c2 : inst.mix(c[0], c[1], 0.5);
      return [lift(c[0], 0.3), lift(c[1], 0.12), lift(c2, 0.28), inst.mix(c[1], '#FFFFFF', 0.6)];
    }
    function lift(hex, t) {   // 太暗的顏色在深色舞台上看不見：先加一點白，再一路提亮到夠亮
      var x = inst.mix(hex, '#FFFFFF', t), v = inst.hx(x);
      for (var i = 0; i < 6 && (0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]) < 120; i++) { x = inst.mix(x, '#FFFFFF', 0.22); v = inst.hx(x); }
      return x;
    }
    function gauss(r) { return (r() + r() + r() + r() - 2) * 0.87; }
    function gDraw(cv, so, w, h) {
      var d = Math.min(2, window.devicePixelRatio || 1), g;
      cv.width = Math.max(1, Math.round(w * d)); cv.height = Math.max(1, Math.round(h * d));
      g = cv.getContext('2d');
      if (!g) return;
      g.setTransform(d, 0, 0, d, 0, 0);
      var r = seeded(Math.abs((so && so.id) || 7) + 3), C = gCols(so), i, n;
      for (i = 0; i < 8; i++) {   // 幾顆很淡的散景
        var bx = r() * w, by = r() * h * 0.8, br = 16 + r() * 34, gr = g.createRadialGradient(bx, by, 0, bx, by, br);
        gr.addColorStop(0, inst.rgba(C[i % 3], (0.14 + r() * 0.1).toFixed(2))); gr.addColorStop(1, inst.rgba(C[i % 3], 0));
        g.fillStyle = gr; g.fillRect(bx - br, by - br, br * 2, br * 2);
      }
      // 點描的雲：幾團高斯分布的小點（避開下面歌名那一帶）
      var CL = [[0.08, 0.34, 0.11, 0.1, 1000], [0.93, 0.3, 0.1, 0.1, 900], [0.03, 0.66, 0.07, 0.1, 420], [0.97, 0.72, 0.07, 0.1, 440], [0.5, 0.48, 0.22, 0.16, 420]];
      for (i = 0; i < CL.length; i++) {
        var q = CL[i], hue = C[i % 3], tone = [hue, inst.mix(hue, '#FFFFFF', 0.3), inst.mix(hue, '#FFFFFF', 0.6), C[(i + 1) % 3]], hx = q[0] * w, hy = q[1] * h, hr = Math.max(q[2] * w, q[3] * h) * 1.6;
        var hz = g.createRadialGradient(hx, hy, 0, hx, hy, hr);   // 雲底下一層很淡的同色霧
        hz.addColorStop(0, inst.rgba(hue, 0.2)); hz.addColorStop(1, inst.rgba(hue, 0));
        g.globalAlpha = 1; g.fillStyle = hz; g.fillRect(hx - hr, hy - hr, hr * 2, hr * 2);
        for (n = 0; n < q[4]; n++) {
          var x = hx + gauss(r) * q[2] * w, y = hy + gauss(r) * q[3] * h, rad = 0.35 + Math.pow(r(), 2.6) * 1.6, pick = r();
          g.globalAlpha = 0.25 + r() * 0.7; g.fillStyle = tone[pick < 0.45 ? 0 : pick < 0.75 ? 1 : pick < 0.93 ? 2 : 3];
          g.beginPath(); g.arc(x, y, rad, 0, 6.2832); g.fill();
        }
      }
      g.fillStyle = '#FFFFFF';
      for (n = 0; n < 60; n++) { g.globalAlpha = 0.12 + r() * 0.4; g.beginPath(); g.arc(r() * w, r() * h * 0.82, 0.4 + r() * 0.6, 0, 6.2832); g.fill(); }
      g.globalAlpha = 1;
    }
    function gDust(so) {
      var key = (so ? so.id : 0) + '|' + cols(so).join(',') + '|' + ((so && so.c2) || '') + '|' + G.w;
      if (key === G.dustKey) return;
      G.dustKey = key;
      var nx = G.cv[G.cvi ^ 1], old = G.cv[G.cvi];
      gDraw(nx, so, G.dw.offsetWidth || 440, G.dw.offsetHeight || 470);
      nx.classList.add('on'); old.classList.remove('on'); G.cvi ^= 1;
      clearTimeout(G.dT); G.dT = setTimeout(function () { if (!old.classList.contains('on')) old.width = old.height = 1; }, 1000);
    }
    function gGlitch(c) {   // 換歌時歌名錯開一下（一次、0.3 秒，只動 transform／opacity）
      if (!c) return;
      var t = c.el.querySelector('.gl-t');
      t.classList.remove('gx'); void t.offsetWidth; t.classList.add('gx');
      clearTimeout(G.gxT); G.gxT = setTimeout(function () { t.classList.remove('gx'); }, 380);
    }
    function gRender(so, force) {
      if (!G.on || !G.el || G.el.parentNode !== root) gBuild();
      var w = root.clientWidth || 390;
      if (w !== G.w) { G.w = w; G.el.style.setProperty('--gs', (w >= 600 ? 256 : 232) + 'px'); force = true; }
      var list = gWin(so), key = list.map(function (x) { return x.id + ':' + x.k; }).join(',');
      if (key === G.key && !force) return;
      G.key = key;
      var want = {}, fresh = [], first = G.first, red = gReduce(), prev = G.front, id;
      list.forEach(function (x) { want[x.id] = x.k; });
      for (id in G.cards) {
        var o = G.cards[id];
        if (id in want || o.gone) continue;
        if (red || Math.abs(o.k) >= 3) { gKill(id); continue; }
        o.gone = true; o.k = o.k < 0 ? -3.4 : 3.4;   // 看得見的那幾張轉出去再拿掉，不是突然消失
        o.el.tabIndex = -1; o.el.setAttribute('aria-hidden', 'true'); o.el.removeAttribute('data-act'); o.el.removeAttribute('data-id');
        o.t = setTimeout(gKill.bind(null, id), 720);
      }
      list.forEach(function (x) {
        var c = G.cards[x.id];
        if (c && c.gone) { clearTimeout(c.t); c.gone = false; c.el.removeAttribute('aria-hidden'); }
        if (!c) {
          c = G.cards[x.id] = gCard(inst.song(x.id));
          c.k = first ? 0 : (x.k < 0 ? -3 : 3);
          c.el.style.transition = 'none';
          c.el.style.transform = gSlot(c.k, c.seed);
          c.el.style.opacity = first ? '0' : '0';
          c.el.style.visibility = 'hidden';
          G.st.appendChild(c.el);
          fresh.push(c);
        }
        c.k = x.k;
      });
      if (fresh.length) { void G.st.offsetWidth; fresh.forEach(function (c) { c.el.style.transition = ''; }); }
      gLayout(0);
      gMark();
      G.front = list.length ? String((list.filter(function (x) { return x.k === 0; })[0] || list[0]).id) : null;
      if (!first && prev != null && G.front !== prev && !red) gGlitch(G.cards[G.front]);
      gDust(so);
      G.first = false;
    }
    function gScale() { var r = root.getBoundingClientRect(); return root.offsetWidth ? r.width / root.offsetWidth : 1; }
    function gTilt(e) {   // 前面那張跟著手指（或滑鼠）微微傾斜，高光跟著走
      if (!G.on || gReduce() || G.front == null) return;
      var c = G.cards[G.front];
      if (!c) return;
      var r = G.st.getBoundingClientRect(), x = Math.max(-0.5, Math.min(0.5, (e.clientX - r.left) / r.width - 0.5)), y = Math.max(-0.5, Math.min(0.5, (e.clientY - r.top) / r.height - 0.5));
      c.slab.style.transform = 'rotateY(' + (x * 16).toFixed(2) + 'deg) rotateX(' + (-y * 12).toFixed(2) + 'deg)';
      c.el.style.setProperty('--hx', (x * 80 - 8).toFixed(1) + '%');
      c.el.style.setProperty('--hy', (y * 70 - 14).toFixed(1) + '%');
    }
    function gUntilt() { var c = G.on && G.front != null ? G.cards[G.front] : null; if (c) { c.slab.style.transform = ''; c.el.style.setProperty('--hx', c.seed.hx); c.el.style.setProperty('--hy', c.seed.hy); } }
    function gStep(dir) {   // 左滑＝下一首、右滑＝上一首（照播放器原本的 next／prev；右滑一定換到上一首，不是從頭播）
      if (dir > 0) { if (inst.next) inst.next(false); }
      else if (inst.prev) { if ((inst.state.pos || 0) > 3) inst.setState({ pos: 0 }); inst.prev(); }
      render();
    }

    // ---------- 放進模板的空位、跟著播放狀態更新 ----------
    function mode() { var m = (inst.state.pl || {}).mode; return KEYS.indexOf(m) >= 0 ? m : ''; }
    function render(force) {
      var m = mode(), so = hero();
      if (!m) return;
      if (G.on && (m !== 'glass' || !so)) gOff();
      if (!so) {   // 還沒有任何歌（App 裡只放網易雲的真歌，沒登入、沒搜尋前是空的）
        if (st.key !== m + '|empty') { st.key = m + '|empty'; root.className = 'mxs mx-' + m; root.innerHTML = '<div class="mx-empty"><b>' + esc(NAMES[m]) + '</b><span>從音樂首頁搜一首歌或打開歌單，這裡就會換上它的樣子</span></div>'; }
        return;
      }
      if (m === 'glass') { st.key = 'glass'; gRender(so, force); tick(); return; }
      if (st.browseFor !== (so && so.id)) { st.browse = 0; st.browseFor = so && so.id; }
      var key = m + '|' + (so ? so.id : '') + '|' + qIds().slice(0, 40).join(',') + '|' + (m === 'crate' ? st.browse : '');
      if (key !== st.key || force) {
        st.key = key;
        root.className = 'mxs mx-' + m;
        root.innerHTML = B[m](so);
      }
      tick();
    }
    function tick() {
      var so = cur(), on = playing();
      var reduce = !!(inst.state.fx && inst.state.fx.reduce) || !!(mq && mq.matches) || lsGet('warmth.lowpower') === '1';
      root.classList.toggle('on', on);
      root.classList.toggle('rd', reduce);
      var t = root.querySelector('.mx-time');
      if (t) t.textContent = fmt(inst.state.pos || 0);
      var pl = root.querySelectorAll('.mx-pl');
      for (var i = 0; i < pl.length; i++) pl[i].textContent = root.classList.contains('mx-mag') ? (on ? 'PAUSE' : 'PLAY') : (on ? '暫停' : '播放');
      var cst = root.querySelector('.ct-st');
      if (cst && cst.getAttribute('data-live')) cst.textContent = on ? '正在播放' : '已暫停 · 點唱片繼續';
      if (G.on) gLabel();
      var pg = root.querySelector('.sh-pg');
      if (pg) pg.style.left = (so && so.d ? Math.min(100, (inst.state.pos || 0) / so.d * 100) : 0).toFixed(2) + '%';
    }
    function mount() {
      var h = document.getElementById('mxs');
      if (h && root.parentNode !== h) { h.appendChild(root); render(true); }
      return h;
    }
    root.addEventListener('click', function (e) {
      if (Date.now() - swiped < 400) return;   // 剛剛是滑動翻唱片，不算點
      var a = e.target.closest('[data-act]'), q = qIds();
      var id = e.target.closest('[data-id]');
      var br = e.target.closest('[data-br]');
      if (br) { st.browse = +br.getAttribute('data-br'); render(); return; }
      if (a) {
        var act = a.getAttribute('data-act');
        if (act === 'toggle') { if (!cur()) { var h0 = hero(); if (h0) inst.play(h0.id, q); } else inst.setState({ playing: !inst.state.playing }); }
        else if (act === 'prev' && inst.prev) inst.prev();
        else if (act === 'next' && inst.next) inst.next();
        else if (act === 'cplay' && id) { var sid = +id.getAttribute('data-id'); if (cur() && sid === cur().id) inst.setState({ playing: !inst.state.playing }); else inst.play(sid, q); }
        render(); return;
      }
      if (id) { inst.play(+id.getAttribute('data-id'), q); render(); }
    });
    // 唱片箱：上下滑翻唱片
    var sy = null, swiped = 0;
    root.addEventListener('pointerdown', function (e) { if (mode() === 'crate') sy = e.clientY; });
    root.addEventListener('pointerup', function (e) {
      if (sy == null) return;
      var dy = e.clientY - sy; sy = null;
      if (Math.abs(dy) < 28) return;
      swiped = Date.now();
      var n = around(8, 0).length;
      st.browse = Math.max(0, Math.min(n - 1, st.browse + (dy < 0 ? 1 : -1)));
      render();
    });
    // 幻彩卡：手指／滑鼠移動時卡片傾斜
    root.addEventListener('pointermove', function (e) {
      if (mode() !== 'holo' || root.classList.contains('rd')) return;
      var card = root.querySelector('.ho-card'); if (!card) return;
      var r = root.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = 'rotateY(' + (x * 16).toFixed(2) + 'deg) rotateX(' + (-y * 12).toFixed(2) + 'deg)';
      card.style.setProperty('--gx', (50 + x * 60).toFixed(1) + '%');
    });
    root.addEventListener('pointerleave', function () { var card = root.querySelector('.ho-card'); if (card) card.style.transform = ''; });

    // 玻璃：左右滑換歌（方向在第一下移動時決定；上下滑完全交給頁面：舞台是 touch-action: pan-y，不攔、不 preventDefault）
    root.addEventListener('pointerdown', function (e) {
      if (!G.on || mode() !== 'glass' || (e.pointerType === 'mouse' && e.button !== 0) || !e.target.closest('.gl-st')) return;
      G.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, h: null, p: 0, lx: e.clientX, lt: e.timeStamp, v: 0 };
    });
    root.addEventListener('pointermove', function (e) {
      if (!G.on) return;
      var d = G.drag;
      if (d && d.id === e.pointerId) {
        var dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (d.h === null) {
          if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
          d.h = Math.abs(dx) > Math.abs(dy);
          if (!d.h) { G.drag = null; return; }
          try { G.st.setPointerCapture(e.pointerId); } catch (x) { /* 略過 */ }
          G.el.classList.add('drag');
        }
        var dt = Math.max(1, e.timeStamp - d.lt);
        d.v = 0.7 * d.v + 0.3 * ((e.clientX - d.lx) / dt); d.lx = e.clientX; d.lt = e.timeStamp;
        d.p = Math.max(-1.3, Math.min(1.3, dx / gScale() / gUnit()));
        if (!G.raf) G.raf = requestAnimationFrame(function () { G.raf = 0; if (G.drag && G.drag.h) gLayout(G.drag.p); });
      }
      gTilt(e);
    });
    function gEnd(e, cancel) {
      var d = G.drag;
      if (!d || d.id !== e.pointerId) return;
      G.drag = null;
      if (!d.h) return;
      swiped = Date.now();
      G.el.classList.remove('drag');
      var dir = 0;
      if (!cancel) { if (d.p < -0.28 || (d.v < -0.3 && d.p < -0.05)) dir = 1; else if (d.p > 0.28 || (d.v > 0.3 && d.p > 0.05)) dir = -1; }
      if (dir) gStep(dir); else gLayout(0);
    }
    root.addEventListener('pointerup', function (e) { if (G.on) gEnd(e, false); });
    root.addEventListener('pointercancel', function (e) { if (G.on) { gEnd(e, true); gUntilt(); } });
    root.addEventListener('pointerleave', function () { gUntilt(); });
    window.addEventListener('resize', function () { if (G.on && mode() === 'glass') render(true); });

    setInterval(function () { if (mount()) render(); }, 250);
    if (window.MutationObserver) new MutationObserver(function () { try { mount(); } catch (e) { /* 略過 */ } }).observe(document.body, { childList: true, subtree: true });
    mount();
  }

  function css() {
    if (document.getElementById('mxs-css')) return;
    var s = document.createElement('style');
    s.id = 'mxs-css';
    s.textContent = [
      '.mxs{position:absolute;top:0;right:0;bottom:0;left:0;overflow:hidden;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}',
      '.mxs :where(button){font:inherit;border:0;padding:0;margin:0;background:none;color:inherit;cursor:pointer}',
      '.mxs [data-act],.mxs [data-id],.mxs [data-br]{cursor:pointer}',
      '.mxs.rd *,.mxs.rd *::before,.mxs.rd *::after{animation:none!important;transition:none!important}',
      '.mxs :where(p,h3,ol){margin:0}',

      // ---- 線稿 ----
      '.ln{position:absolute;left:14px;right:14px;top:4px;bottom:6px;border-radius:30px;background:linear-gradient(180deg,#FBFBFC,#E9EAEE 70%,#DCDDE3);box-shadow:inset 0 1px 0 #fff,0 20px 40px -18px rgba(0,0,0,.5);overflow:hidden}',
      '.ln-sc{position:absolute;left:0;right:0;top:0;height:262px;perspective:760px;perspective-origin:50% 30%}',
      '.ln-pl{position:absolute;left:50%;top:38px;width:214px;height:214px;margin-left:-107px;border-radius:30px;background:linear-gradient(145deg,#D3D5DB,#BFC2CA);box-shadow:inset 0 1px 0 rgba(255,255,255,.6),0 18px 30px -14px rgba(40,44,60,.45);transform-style:preserve-3d;transform:rotateZ(-14deg);transition:transform 1.4s cubic-bezier(.3,.9,.25,1)}',
      '.mxs.on .ln-pl{transform:translateY(18px) rotateX(58deg) rotateZ(-14deg) scale(1.08)}',
      '.ln-rec{position:absolute;left:22px;top:22px;width:170px;height:170px;border-radius:50%;background:radial-gradient(circle,#fff 0 17%,transparent 17.5%),repeating-radial-gradient(circle,#FFFFFF 0 3.2px,#2B2E36 3.4px 3.9px,#FFFFFF 4.1px 6px);box-shadow:0 0 0 2px #fff,0 0 0 3px #9EA3AE,0 10px 18px -6px rgba(0,0,0,.35);animation:mxspin 3.2s linear infinite;animation-play-state:paused}',
      '.mxs.on .ln-rec{animation-play-state:running}',
      '.ln-lab{position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:radial-gradient(circle,#1C2230 0 3px,#A9CCEA 3.5px)}',
      '.ln-rip{position:absolute;top:30%;right:30%;bottom:30%;left:30%;border-radius:50%;border:1.5px solid rgba(62,111,216,.5);opacity:0}',
      '.mxs.on .ln-rip{animation:lnrip 2.6s ease-out infinite}.mxs.on .ln-rip.r2{animation-delay:-1.3s}',
      '@keyframes lnrip{0%{top:30%;right:30%;bottom:30%;left:30%;opacity:.9}100%{top:-6%;right:-6%;bottom:-6%;left:-6%;opacity:0}}',
      '.ln-arm{position:absolute;right:-8px;top:-8px;width:80px;height:120px;transform-origin:62px 12px;transform:rotate(-24deg);transition:transform 1s cubic-bezier(.3,1.3,.5,1)}',
      '.mxs.on .ln-arm{transform:rotate(2deg)}',
      '.ln-notes{position:absolute;left:22px;top:22px;width:170px;height:170px;transform-style:preserve-3d;pointer-events:none}',
      '.ln-notes i{position:absolute;font-style:normal;font-size:var(--sz);line-height:1;color:#16181D;opacity:0;transform-origin:50% 100%;transform:rotateZ(14deg) rotateX(-58deg)}',
      '.mxs.on .ln-notes i{animation:lnup var(--d) ease-out var(--dl) infinite}',
      '@keyframes lnup{0%{opacity:0;transform:rotateZ(14deg) rotateX(-58deg) translateY(0) scale(.4)}15%{opacity:1}100%{opacity:0;transform:rotateZ(14deg) rotateX(-58deg) translateY(-150px) translateX(12px) rotate(var(--rz)) scale(1.1)}}',
      '.ln-time{position:absolute;left:0;right:0;top:268px;text-align:center;font:600 11px/1 ui-monospace,Menlo,monospace;letter-spacing:.12em;color:#80848F}',
      '.ln-ti{position:absolute;left:24px;right:24px;top:286px;text-align:center;font:italic 700 17px/1.3 Georgia,"Times New Roman",serif;color:#1B1E26;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',

      // ---- 木馬 ----
      '.cr{position:absolute;left:10px;right:10px;top:2px;bottom:4px;border-radius:30px;overflow:hidden;background:radial-gradient(90% 70% at 50% 40%,#D2387A,#A01857 60%,#7A0F42);box-shadow:0 22px 40px -18px rgba(70,0,30,.7)}',
      '.cr-spk i{position:absolute;width:4px;height:4px;border-radius:50%;background:#FFE7A6;box-shadow:0 0 8px 2px rgba(255,214,120,.8);opacity:0}',
      '.mxs.on .cr-spk i{animation:crtw var(--d) ease-in-out var(--dl) infinite}',
      '@keyframes crtw{0%,100%{opacity:0;transform:scale(.4)}50%{opacity:1;transform:scale(1)}}',
      '.cr-sc{position:absolute;left:0;right:0;top:0;height:270px;perspective:820px;perspective-origin:50% 0%}',
      '.cr-base{position:absolute;left:50%;top:72px;width:290px;height:196px;margin-left:-145px;border-radius:20px;background:linear-gradient(160deg,#FFF6E6,#F1E1C3);box-shadow:0 12px 0 #D8C29A,0 26px 30px rgba(60,0,20,.45);transform-style:preserve-3d;transform:rotateX(50deg)}',
      '.cr-rec{position:absolute;left:28px;top:14px;width:168px;height:168px;border-radius:50%;background:radial-gradient(circle,transparent 0 22%,rgba(255,255,255,.07) 22.5% 23%,transparent 23.5%),repeating-radial-gradient(circle,#15151A 0 2px,#202027 2.3px 3.4px),#18181D;box-shadow:0 4px 8px rgba(0,0,0,.4);animation:mxspin 2.8s linear infinite;animation-play-state:paused}',
      '.mxs.on .cr-rec{animation-play-state:running}',
      '.cr-lab{position:absolute;left:50%;top:50%;width:38px;height:38px;margin:-19px 0 0 -19px;border-radius:50%;box-shadow:0 0 0 3px #F3E3C5}',
      '.cr-arm b{position:absolute;right:26px;top:16px;width:22px;height:22px;border-radius:50%;background:linear-gradient(145deg,#FFFDF7,#D9C7A3);box-shadow:0 3px 0 #C2AC84}',
      '.cr-arm i{position:absolute;right:35px;top:26px;width:6px;height:104px;border-radius:3px;background:linear-gradient(90deg,#E9DCC2,#FFF9EE,#D7C6A4);transform-origin:50% 0;transform:rotate(18deg);transition:transform 1s}',
      '.mxs.on .cr-arm i{transform:rotate(34deg)}',
      '.cr-ride{position:absolute;left:112px;top:98px;width:0;height:0;transform-style:preserve-3d;transform:scale3d(.2,.2,.01);opacity:0;transition:transform 1.4s cubic-bezier(.3,1.25,.4,1),opacity .8s}',
      '.mxs.on .cr-ride{transform:none;opacity:1}',
      '.cr-rot{position:absolute;left:0;top:0;transform-style:preserve-3d;animation:crrot 9s linear infinite;animation-play-state:paused}',
      '.mxs.on .cr-rot{animation-play-state:running}',
      '@keyframes crrot{to{transform:rotateZ(-360deg)}}',
      '.cr-ring{position:absolute;left:-74px;top:-74px;width:148px;height:148px;border-radius:50%;border:2px solid #F6D57A;box-shadow:0 0 12px rgba(255,210,110,.9),inset 0 0 10px rgba(255,210,110,.6);transform:translateZ(4px)}',
      '.cr-ring.top{transform:translateZ(92px);border-width:3px}',
      '.cr-ring.hub{left:-10px;top:-10px;width:20px;height:20px;transform:translateZ(104px);background:#F6D57A}',
      '.cr-p{position:absolute;left:0;top:0;width:0;height:0;transform-style:preserve-3d;transform:rotateZ(var(--a)) translateY(66px)}',
      '.cr-pole{position:absolute;left:-1px;top:0;width:2px;height:92px;background:linear-gradient(#FFF3C8,#E3B54A);box-shadow:0 0 6px rgba(255,210,110,.9);transform-origin:50% 0;transform:rotateX(90deg)}',
      '.cr-h{position:absolute;left:-23px;top:-36px;width:46px;height:34px;transform-origin:50% 100%;transform:rotateX(-90deg) translateY(-30px);filter:drop-shadow(0 0 4px rgba(255,220,140,.9));animation:crbob 1.8s ease-in-out var(--dl) infinite;animation-play-state:paused}',
      '.mxs.on .cr-h{animation-play-state:running}',
      '@keyframes crbob{0%,100%{transform:rotateX(-90deg) translateY(-30px)}50%{transform:rotateX(-90deg) translateY(-50px)}}',
      '.cr-ti{position:absolute;left:0;right:0;top:272px;text-align:center;font:400 34px/1.2 "Snell Roundhand","Segoe Script","Brush Script MT",cursive;color:#FFE4F0;text-shadow:0 2px 12px rgba(120,0,50,.5);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 18px}',
      '.cr-ti span{display:inline-block;-webkit-clip-path:inset(0 100% 0 0);clip-path:inset(0 100% 0 0);animation:crwr 3.2s ease-out .3s forwards}',
      '@keyframes crwr{to{-webkit-clip-path:inset(0 0 0 0);clip-path:inset(0 0 0 0)}}',

      // ---- 幻彩卡 ----
      '.ho{position:absolute;left:10px;right:10px;top:0;bottom:4px;border-radius:30px;overflow:hidden;background:linear-gradient(160deg,#F5F2FF,#FDEFF6 40%,#EAF6FF);perspective:900px}',
      '.ho-bl{position:absolute;border-radius:50%;filter:blur(30px);opacity:.75;animation:hodr 12s ease-in-out infinite alternate}',
      '.ho-bl.b1{left:-40px;top:-30px;width:220px;height:200px;background:#C9F2D9}.ho-bl.b2{right:-50px;top:40px;width:220px;height:220px;background:#FFD9EC;animation-delay:-4s}.ho-bl.b3{left:60px;bottom:-60px;width:240px;height:160px;background:#D8E6FF;animation-delay:-8s}',
      '@keyframes hodr{to{transform:translate(30px,-20px) scale(1.15)}}',
      '.ho-ln{position:absolute;left:-20%;top:46%;width:140%;height:120px;border-top:1.5px solid rgba(255,255,255,.9);border-radius:50%;transform:rotate(-12deg);filter:blur(.5px)}',
      '.ho-star{position:absolute;left:24px;top:18px;font-size:18px;color:#1A1C24}',
      '.ho-card{position:absolute;left:50%;top:16px;width:236px;margin-left:-118px;border-radius:26px;padding:12px 12px 14px;box-sizing:border-box;background:linear-gradient(180deg,rgba(255,255,255,.55),rgba(255,255,255,.85));box-shadow:inset 0 0 0 1px rgba(255,255,255,.9),0 24px 40px -16px rgba(80,60,140,.35);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);transform-style:preserve-3d;transition:transform .35s ease-out;--gx:50%}',
      '.ho-box{position:relative;height:176px;border-radius:18px;background:linear-gradient(150deg,rgba(255,255,255,.55),rgba(255,255,255,.12));box-shadow:inset 0 0 0 1px rgba(255,255,255,.95),inset 0 -14px 30px rgba(170,190,230,.25),0 10px 20px -10px rgba(60,60,120,.3);overflow:hidden}',
      '.ho-box::after{content:"";position:absolute;top:0;right:0;bottom:0;left:0;background:linear-gradient(115deg,transparent 30%,rgba(255,255,255,.55) var(--gx),transparent 70%);pointer-events:none;mix-blend-mode:soft-light}',
      '.ho-cd{position:absolute;left:24px;top:14px;width:148px;height:148px;border-radius:50%;background:radial-gradient(circle,transparent 0 13%,rgba(255,255,255,.9) 13.5% 15%,transparent 15.5%),conic-gradient(from 0deg,#FFD36E,#FF8FB3,#B48CFF,#7FD3FF,#8BF0B5,#FFF08A,#FFD36E);box-shadow:0 6px 16px rgba(80,60,140,.3),inset 0 0 0 1px rgba(255,255,255,.7);animation:mxspin 5s linear infinite;animation-play-state:paused}',
      '.mxs.on .ho-cd{animation-play-state:running}',
      '.ho-cd::before{content:"";position:absolute;top:0;right:0;bottom:0;left:0;border-radius:50%;background:repeating-radial-gradient(circle,rgba(255,255,255,.18) 0 1px,transparent 1.5px 3px)}',
      '.ho-art{position:absolute;left:50%;top:50%;width:62px;height:62px;margin:-31px 0 0 -31px;border-radius:50%;box-shadow:0 0 0 2px rgba(255,255,255,.85)}',
      '.ho-scr{position:absolute;left:50%;top:50%;width:90px;margin-left:-45px;margin-top:-10px;text-align:center;font:400 15px/1 "Snell Roundhand","Segoe Script",cursive;color:#fff;text-shadow:0 1px 4px rgba(0,0,0,.6);transform:rotate(-24deg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ho-arm{position:absolute;right:6px;top:6px;width:52px;height:80px;transform-origin:46px 10px;transform:rotate(-18deg);transition:transform .9s}',
      '.mxs.on .ho-arm{transform:rotate(4deg)}',
      '.ho-tx{padding:12px 4px 0}.ho-tx b{display:block;font:800 21px/1.2 -apple-system,"Helvetica Neue",sans-serif;color:#15171E;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ho-tx small{display:block;margin-top:4px;font-size:11px;line-height:1.45;color:#7A7F8E;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ho-go{margin-top:8px;display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:700;color:#15171E}',

      // ---- 雜誌 ----
      '.mg{position:absolute;left:10px;right:10px;top:0;bottom:4px;border-radius:24px;overflow:hidden;background:var(--pg);color:#111;box-shadow:0 22px 40px -18px rgba(0,0,0,.6)}',
      '.mg::before{content:"";position:absolute;top:0;right:0;bottom:0;left:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.025) 0 1px,transparent 1px 3px);pointer-events:none}',
      '.mg-k{position:absolute;left:16px;top:14px;font:900 13px/1 "Arial Black","Helvetica Neue",sans-serif;letter-spacing:.08em}.mg-k small{margin-left:8px;font-size:9px;font-weight:700;opacity:.6}',
      '.mg-n{position:absolute;left:14px;top:36px;width:190px;font-family:"Arial Black","Helvetica Neue",Impact,sans-serif;font-weight:900;line-height:.95;letter-spacing:-.02em;text-transform:uppercase;transform:rotate(-6deg);transform-origin:0 0;overflow-wrap:anywhere;max-height:2.1em;overflow:hidden}',
      '.mg-br{position:absolute;left:20px;top:112px;width:150px;height:38px;transform:rotate(-6deg)}',
      '.mg-ph{position:absolute;left:18px;top:142px;width:156px;height:156px;padding:7px;box-sizing:border-box;background:#FBFAF4;transform:rotate(4deg);box-shadow:0 10px 18px rgba(0,0,0,.28);-webkit-clip-path:polygon(0 3%,6% 0,14% 2%,22% 0,31% 3%,40% 0,50% 2%,59% 0,68% 3%,77% 0,86% 2%,94% 0,100% 3%,98% 12%,100% 22%,97% 32%,100% 42%,98% 52%,100% 62%,97% 72%,100% 82%,98% 92%,100% 98%,92% 100%,83% 97%,74% 100%,64% 98%,54% 100%,44% 97%,34% 100%,24% 98%,14% 100%,5% 97%,0 100%,2% 90%,0 80%,3% 70%,0 60%,2% 50%,0 40%,3% 30%,0 20%,2% 10%);clip-path:polygon(0 3%,6% 0,14% 2%,22% 0,31% 3%,40% 0,50% 2%,59% 0,68% 3%,77% 0,86% 2%,94% 0,100% 3%,98% 12%,100% 22%,97% 32%,100% 42%,98% 52%,100% 62%,97% 72%,100% 82%,98% 92%,100% 98%,92% 100%,83% 97%,74% 100%,64% 98%,54% 100%,44% 97%,34% 100%,24% 98%,14% 100%,5% 97%,0 100%,2% 90%,0 80%,3% 70%,0 60%,2% 50%,0 40%,3% 30%,0 20%,2% 10%)}',
      '.mg-ph span{display:block;width:100%;height:100%;filter:saturate(1.1) contrast(1.05)}',
      '.mxs.on .mg-ph{animation:mgbob 3.6s ease-in-out infinite}@keyframes mgbob{50%{transform:rotate(2.5deg) translateY(-3px)}}',
      '.mg-play{position:absolute;left:120px;top:282px;padding:6px 12px;background:#111;color:var(--pg);font:900 11px/1 "Arial Black",sans-serif;letter-spacing:.14em;box-shadow:3px 3px 0 rgba(0,0,0,.25)}',
      '.mg-al{position:absolute;left:18px;bottom:8px;width:96px;font-size:9.5px;font-weight:700;line-height:1.3;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.mg-tr{position:absolute;right:0;top:0;bottom:0;width:168px;padding:44px 12px 10px 14px;box-sizing:border-box;list-style:none;background:rgba(255,255,255,.42);box-shadow:inset 1px 0 0 rgba(0,0,0,.08)}',
      '.mg-tr li{display:flex;align-items:baseline;gap:7px;padding:7px 0;border-bottom:1px solid rgba(0,0,0,.12);font-size:11px;cursor:pointer}',
      '.mg-tr li i{font-style:normal;font-weight:900;font-size:10px;opacity:.55}.mg-tr li b{flex:1;min-width:0;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mg-tr li em{font-style:normal;font-size:9.5px;opacity:.55}',
      '.mg-tr li.on b{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:3px}.mg-tr li.on i{opacity:1}',

      // ---- 書架 ----
      '.sh{position:absolute;left:10px;right:10px;top:0;bottom:4px;border-radius:26px;overflow:hidden;background:linear-gradient(180deg,#F3F3F1,#E2E2DE 70%,#D6D6D1);box-shadow:0 22px 40px -18px rgba(0,0,0,.55)}',
      '.sh-row{position:absolute;left:0;right:0;top:34px;height:180px;display:flex;align-items:flex-end;justify-content:center;gap:2px}',
      '.sh-sp{flex:none;width:21px;border-radius:2px 2px 1px 1px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12),2px 0 4px rgba(0,0,0,.18);position:relative;overflow:hidden;transition:transform .25s}',
      '.sh-sp:active{transform:translateY(-6px)}',
      '.sh-sp::before{content:"";position:absolute;left:0;right:0;top:10px;height:5px;background:var(--c2);opacity:.85}.sh-sp::after{content:"";position:absolute;left:0;right:0;bottom:12px;height:3px;background:var(--c2);opacity:.7}',
      '.sh-sp span{position:absolute;left:50%;top:22px;bottom:20px;writing-mode:vertical-rl;transform:translateX(-50%);font-size:9.5px;font-weight:700;color:rgba(255,255,255,.92);text-shadow:0 1px 1px rgba(0,0,0,.35);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.sh-cur{position:relative;flex:none;width:160px;height:150px;margin:0 6px 0 4px;perspective:600px;transition:width .9s cubic-bezier(.3,1,.3,1)}','.mxs.on .sh-cur{width:206px}',
      '.sh-box{position:absolute;left:0;top:0;width:150px;height:150px;border-radius:3px;box-shadow:0 14px 22px -8px rgba(0,0,0,.45),inset 0 0 0 1px rgba(255,255,255,.18);transform:rotateY(-8deg);transform-origin:0 50%}',
      '.sh-vin{position:absolute;left:8px;top:7px;width:136px;height:136px;border-radius:50%;background:repeating-radial-gradient(circle,#18181C 0 1.6px,#26262D 1.9px 3px);box-shadow:0 6px 12px rgba(0,0,0,.4);transition:transform 1s cubic-bezier(.3,1,.3,1)}',
      '.sh-vin i{position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;box-shadow:0 0 0 2px #111}',
      '.mxs.on .sh-vin{transform:translateX(52px);animation:shspin 3s linear infinite}@keyframes shspin{from{transform:translateX(52px) rotate(0)}to{transform:translateX(52px) rotate(360deg)}}',
      '.sh-plank{position:absolute;left:-10px;right:-10px;top:214px;height:16px;background:linear-gradient(180deg,#FBFBFA,#CFCFCA 40%,#B5B5AF);box-shadow:0 10px 16px -6px rgba(0,0,0,.35)}',
      '.sh-cap{position:absolute;left:0;right:0;top:238px;text-align:center}.sh-cap b{display:block;font-size:14px;color:#1C1D21;padding:0 24px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sh-cap small{display:block;margin-top:2px;font-size:11px;color:#7C7D84}',
      '.sh-tl{position:absolute;left:14px;right:14px;top:284px;height:34px;display:flex;align-items:center;gap:8px}',
      '.sh-tl button{width:28px;height:28px;border-radius:14px;font-size:18px;line-height:28px;color:#2A2B30;background:rgba(0,0,0,.06)}',
      '.sh-wv{position:relative;flex:1;height:26px;display:flex;align-items:center;justify-content:space-between}.sh-wv i{display:block;width:2px;border-radius:1px;background:#9B9CA3}',
      '.sh-pg{position:absolute;top:-2px;bottom:-2px;width:2px;margin-left:-1px;background:#E5484D;box-shadow:0 0 0 3px rgba(229,72,77,.18);transition:left .25s linear}',

      // ---- 唱片箱 ----
      '.ct{position:absolute;left:10px;right:10px;top:0;bottom:4px;border-radius:28px;overflow:hidden;background:radial-gradient(80% 60% at 50% 20%,#3A3532,#1D1A19 70%);box-shadow:0 22px 40px -18px rgba(0,0,0,.7)}',
      '.ct-h{position:absolute;left:18px;top:14px;font-size:17px;font-weight:800;letter-spacing:.08em;color:#ECE6DF}.ct-h small{display:block;margin-top:3px;font-size:10px;font-weight:600;letter-spacing:.06em;color:#9C948C}',
      '.ct-sc{position:absolute;left:0;right:0;top:66px;height:200px;perspective:700px;perspective-origin:50% 0%;touch-action:none}',
      '.ct-rec{position:absolute;left:50%;top:calc(22px - var(--k) * 10px);width:176px;height:176px;margin-left:-88px;border-radius:4px;box-shadow:0 -2px 0 rgba(255,255,255,.12) inset,0 12px 20px -6px rgba(0,0,0,.6);transform-origin:50% 100%;transform:translateZ(calc(var(--k) * -26px)) rotateX(-30deg);filter:brightness(calc(1 - var(--k) * .09));transition:transform .5s cubic-bezier(.3,1.2,.4,1),top .5s,filter .5s}',
      '.ct-rec span{position:absolute;left:8px;right:8px;top:6px;font-size:10px;font-weight:800;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.7);text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:0}',
      '.ct-rec:not(.front) span{opacity:.9}',
      '.ct-rec.front{top:26px;transform:translateZ(30px) rotateX(-4deg);z-index:9}',
      '.mxs.on .ct-rec.front{animation:ctlift 3s ease-in-out infinite}@keyframes ctlift{50%{transform:translateZ(30px) rotateX(-4deg) translateY(-5px)}}',
      '.ct-box{position:absolute;left:30px;right:30px;top:184px;height:96px;border-radius:6px;background:repeating-linear-gradient(0deg,#9A6A3E 0 26px,#7E5430 26px 28px),#8D5F37;box-shadow:inset 0 2px 0 rgba(255,255,255,.18),inset 0 -6px 12px rgba(0,0,0,.35),0 14px 20px -8px rgba(0,0,0,.6);z-index:10;display:flex;align-items:center;justify-content:center}',
      '.ct-box span{font:900 13px/1 "Arial Black",sans-serif;letter-spacing:.3em;color:rgba(30,16,6,.55);text-shadow:0 1px 0 rgba(255,255,255,.18)}',
      '.ct-cap{position:absolute;left:0;right:0;top:286px;text-align:center}.ct-cap small+small{margin-top:1px;font-size:10px;color:#C9A577}.ct-cap b{display:block;font-size:14px;color:#F2ECE6;padding:0 24px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ct-cap small{display:block;margin-top:3px;font-size:11px;color:#A39A92}',

      // ---- CD 牆 ----
      '.cs{position:absolute;left:10px;right:10px;top:0;bottom:4px;border-radius:26px;overflow:hidden;background:linear-gradient(180deg,#FFFFFF,#F1F1F3);box-shadow:0 22px 40px -18px rgba(0,0,0,.5)}',
      '.cs-row{position:absolute;left:0;right:0;top:56px;height:180px;display:flex;align-items:center;justify-content:center;gap:4px}',
      '.cs-sp{position:relative;flex:none;width:24px;height:168px;border-radius:5px;overflow:hidden;box-shadow:0 8px 14px -6px rgba(0,0,0,.45),inset 0 0 0 1px rgba(255,255,255,.5);transition:transform .25s}',
      '.cs-sp:active{transform:translateY(-6px)}',
      '.cs-sp i{position:absolute;top:0;right:0;bottom:0;left:0;background:linear-gradient(90deg,rgba(255,255,255,.55),rgba(255,255,255,0) 30%,rgba(0,0,0,0) 70%,rgba(0,0,0,.25)),radial-gradient(circle at 50% 50%,rgba(0,0,0,.55) 0 5px,transparent 5.5px)}',
      '.cs-cur{position:relative;flex:none;width:178px;height:172px;margin:0 6px;transition:width .9s cubic-bezier(.3,1,.3,1)}','.mxs.on .cs-cur{width:236px}','.cs-case{z-index:2}',
      '.cs-case{position:absolute;left:0;top:0;width:172px;height:172px;border-radius:6px;box-shadow:0 16px 26px -10px rgba(0,0,0,.5);overflow:hidden}',
      '.cs-case b{position:absolute;top:0;right:0;bottom:0;left:0;background:linear-gradient(90deg,rgba(255,255,255,.75) 0 7%,rgba(255,255,255,.15) 7.5% 9%,transparent 9.5%),linear-gradient(125deg,rgba(255,255,255,.45),rgba(255,255,255,0) 40%);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.75)}',
      '.cs-cd{position:absolute;left:14px;top:10px;width:152px;height:152px;border-radius:50%;background:radial-gradient(circle,transparent 0 9%,#E9EBF0 9.5% 14%,rgba(255,255,255,.4) 14.5% 16%,transparent 16.5%),conic-gradient(from 30deg,#E6ECF8,#FFD3EC,#CDEBFF,#DDFBE6,#FFF0C2,#E9D6FF,#E6ECF8);box-shadow:0 6px 12px rgba(0,0,0,.25);transition:transform 1s cubic-bezier(.3,1,.3,1)}',
      '.cs-cd i{position:absolute;top:16%;right:16%;bottom:16%;left:16%;border-radius:50%;opacity:.88;-webkit-mask:radial-gradient(circle,transparent 0 22%,#000 23%);mask:radial-gradient(circle,transparent 0 22%,#000 23%)}',
      '.mxs.on .cs-cd{animation:csspin 3.4s linear infinite}@keyframes csspin{from{transform:translateX(70px) rotate(0)}to{transform:translateX(70px) rotate(360deg)}}',
      '.cs-cap{position:absolute;left:0;right:0;top:254px;text-align:center;font-size:14px;font-weight:700;color:#1E1F24;padding:0 24px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cs-cap small{display:block;margin-top:3px;font-size:11px;font-weight:500;color:#85868D}',

      // ---- 玻璃 ----
      '.mxs.mx-glass{overflow:visible}',
      '.gl{position:absolute;top:0;right:0;bottom:0;left:0;--gs:232px;--gr:24px;color:#fff}',
      '.gl-dw{position:absolute;left:-24px;right:-24px;top:-90px;bottom:-40px;pointer-events:none;animation:gldr 28s ease-in-out infinite alternate;animation-play-state:paused}',
      '.mxs.on .gl-dw{animation-play-state:running}',
      'html.wk-lite .mxs .gl-dw{animation:none}',
      '.gl-dw canvas{position:absolute;top:0;left:0;width:100%;height:100%;opacity:0;transition:opacity .9s ease}',
      '.gl-dw canvas.on{opacity:1}',
      '@keyframes gldr{0%{transform:translate3d(-10px,6px,0) scale(1.03)}100%{transform:translate3d(12px,-8px,0) scale(1.08)}}',
      '.gl-st{position:absolute;top:0;right:0;bottom:0;left:0;perspective:1100px;perspective-origin:50% 42%;touch-action:pan-y}',
      '.mxs .gl-c{position:absolute;left:50%;top:50%;width:var(--gs);height:var(--gs);margin:calc(var(--gs) / -2 - 10px) 0 0 calc(var(--gs) / -2);transform-style:preserve-3d;-webkit-transform-style:preserve-3d;transition:transform .68s cubic-bezier(.22,.8,.24,1),opacity .5s ease,visibility .5s;-webkit-tap-highlight-color:transparent;outline:none}',
      '.gl.drag .gl-c,.gl.drag .gl-h{transition:none}',
      '.gl-c:focus-visible .gl-f{box-shadow:0 0 0 2px #FFFFFF,0 30px 52px -24px rgba(0,0,0,.7)}',
      '.gl-s{position:absolute;top:0;right:0;bottom:0;left:0;transform-style:preserve-3d;-webkit-transform-style:preserve-3d;transition:transform .45s cubic-bezier(.2,.8,.2,1)}',
      '.gl-c.f .gl-s{transform:rotateY(-8deg) rotateX(6deg)}',
      '.gl-e{position:absolute;top:var(--gr);bottom:var(--gr);left:0;width:16px;margin-left:-8px;background:linear-gradient(90deg,rgba(255,255,255,.62),rgba(196,212,245,.16) 30%,rgba(150,170,215,.1) 70%,rgba(255,255,255,.4)),linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,0) 40%,rgba(255,255,255,.12))}',
      '.gl-e.l{transform:rotateY(-90deg)}.gl-e.r{left:100%;transform:rotateY(90deg)}',
      '.gl-f{position:absolute;top:0;right:0;bottom:0;left:0;border-radius:var(--gr);overflow:hidden;transform:translateZ(8px);box-shadow:0 30px 52px -24px rgba(0,0,0,.7)}',
      '.gl-c.nc .gl-f{opacity:.55}',
      '.gl-b{position:absolute;top:0;left:0;width:100%;height:100%;opacity:0;transition:opacity .4s ease}.gl-b.on,span.gl-b{opacity:1}',
      'span.gl-b{transform:scale(1.16)}',
      '.gl-a{position:absolute;top:0;right:0;bottom:0;left:0;opacity:.38;-webkit-mask:radial-gradient(closest-side,#000 56%,rgba(0,0,0,.45) 80%,transparent 99%);mask:radial-gradient(closest-side,#000 56%,rgba(0,0,0,.45) 80%,transparent 99%);transition:opacity .5s ease}',
      '.gl-c.f .gl-a{opacity:1}',
      '.gl-r{position:absolute;top:0;right:0;bottom:0;left:0;border-radius:inherit;pointer-events:none;background:linear-gradient(158deg,rgba(255,255,255,.34),rgba(255,255,255,.07) 26%,rgba(255,255,255,0) 44%),linear-gradient(180deg,rgba(6,8,20,0) 44%,rgba(6,8,20,.5));box-shadow:inset 0 0 0 1px rgba(255,255,255,.38),inset 0 1.5px 0 rgba(255,255,255,.7),inset 0 -1px 0 rgba(255,255,255,.2),inset 0 0 0 7px rgba(255,255,255,.06),inset 6px 1px 11px -6px rgba(255,74,140,.78),inset -6px -1px 11px -6px rgba(70,200,255,.78),inset 0 0 28px rgba(255,255,255,.14)}',
      '.gl-r::before{content:"";position:absolute;top:0;right:0;bottom:0;left:0;border-radius:inherit;padding:1.5px;background:linear-gradient(140deg,rgba(255,255,255,.95),rgba(255,255,255,.3) 26%,rgba(255,255,255,.06) 52%,rgba(255,255,255,.22) 78%,rgba(255,255,255,.7));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude}',
      '.gl-r::after{content:"";position:absolute;top:0;right:0;bottom:0;left:0;border-radius:inherit;padding:12px;background:linear-gradient(160deg,rgba(255,255,255,.2),rgba(255,255,255,.05) 35%,rgba(255,255,255,.03) 65%,rgba(255,255,255,.12));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude}',
      '.gl-i{position:absolute;top:12px;right:12px;bottom:12px;left:12px;border-radius:calc(var(--gr) - 12px);pointer-events:none;box-shadow:0 0 0 1px rgba(255,255,255,.2),0 -1px 0 1px rgba(255,255,255,.1),inset 0 1px 2px rgba(0,0,0,.18),-1.5px 0 0 0 rgba(255,80,150,.42),1.5px 0 0 0 rgba(80,200,255,.42)}',
      '.gl-h{position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;background:radial-gradient(34% 30% at 50% 50%,rgba(255,255,255,.4),rgba(255,255,255,.1) 55%,rgba(255,255,255,0)),linear-gradient(118deg,rgba(255,255,255,0) 41%,rgba(255,255,255,.16) 48%,rgba(255,255,255,0) 55%);transform:translate(var(--hx,-24%),var(--hy,-30%));transition:transform .45s cubic-bezier(.2,.8,.2,1)}',
      '.gl-c.f .gl-h{transform:translate3d(var(--hx,-24%),var(--hy,-30%),0)}',
      '.gl-t{position:absolute;left:18px;right:18px;bottom:16px;text-align:left;pointer-events:none}',
      '.gl-t b{position:relative;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font:700 24px/1.22 var(--wk-serif,"Songti TC","Noto Serif TC",serif);letter-spacing:.02em;color:#FFFFFF;text-shadow:0 1px 2px rgba(0,0,0,.4),0 6px 18px rgba(0,0,0,.3);overflow-wrap:anywhere}',
      '.gl-t small{display:block;margin-top:4px;font-size:13px;line-height:1.35;color:rgba(255,255,255,.84);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 2px rgba(0,0,0,.45)}',
      '.gl-t b::before,.gl-t b::after{content:attr(data-t);position:absolute;top:0;left:0;right:0;opacity:0;text-shadow:none;pointer-events:none}',
      '.gl-t b::before{color:#FF5C8A;-webkit-clip-path:inset(0 0 52% 0);clip-path:inset(0 0 52% 0)}',
      '.gl-t b::after{color:#5FD4FF;-webkit-clip-path:inset(48% 0 0 0);clip-path:inset(48% 0 0 0)}',
      '.gl-t.gx b{animation:glj .3s cubic-bezier(.3,.7,.3,1) 1}',
      '.gl-t.gx b::before{animation:glr .3s ease-out 1}.gl-t.gx b::after{animation:glc .3s ease-out 1}',
      '@keyframes glj{0%{transform:translate3d(4px,0,0) skewX(-10deg)}35%{transform:translate3d(-3px,0,0) skewX(5deg)}100%{transform:none}}',
      '@keyframes glr{0%{opacity:.95;transform:translate3d(-7px,0,0)}55%{opacity:.6;transform:translate3d(3px,0,0)}100%{opacity:0;transform:none}}',
      '@keyframes glc{0%{opacity:.95;transform:translate3d(7px,0,0)}55%{opacity:.6;transform:translate3d(-3px,0,0)}100%{opacity:0;transform:none}}',

      '.mx-empty{position:absolute;left:24px;right:24px;top:70px;height:190px;border-radius:26px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)}.mx-empty b{font-size:18px;color:#F4F1FA}.mx-empty span{max-width:230px;font-size:12.5px;line-height:1.6;color:rgba(244,241,250,.65)}',
      '@keyframes mxspin{to{transform:rotate(360deg)}}'
    ].join('\n');
    document.head.appendChild(s);
  }
  /* 播放樣式那一排：十八個樣式，畫面一次只放得下五個，第五個剛好貼齊右邊，看起來就像全部了。
     - 每個縮成 56px，右邊會露出第六個的一截；有東西的那一邊淡出，一看就知道還能往旁邊滑（滑到底那邊就不淡）
     - 打開播放器、換樣式時，把選中的那個捲到這一排中間（只捲這一排，不會把整個播放器推歪）
     - 全螢幕播放器本身改成 overflow:clip：模板裡是 overflow:hidden，hidden 還是能被程式捲動，
       鍵盤 Tab 到外面、或有東西被捲進畫面時，整個播放器會被往左推、右邊露一條黑 */
  W.adapt('Music', function (inst) {
    if (!inst || inst.__mxrow) return;
    inst.__mxrow = true;
    try { modeRow(); } catch (e) { console.warn('[music-styles] row', e); }
  });

  function modeRow() {
    if (!document.getElementById('mx-row-css')) {
      var fade = 'linear-gradient(90deg,transparent var(--mxa,0px),#000 calc(var(--mxa,0px) + var(--mxl,0px)),#000 calc(var(--mxb,100000px) - var(--mxr,0px)),transparent var(--mxb,100000px))';
      var s = document.createElement('style');
      s.id = 'mx-row-css';
      s.textContent = [
        '#mfp{overflow:clip!important}',
        '#mmodes>[data-wk-capsule]{width:max-content!important;-webkit-mask-image:' + fade + ';mask-image:' + fade + '}',
        '#mmodes>[data-wk-capsule]>button{width:56px!important}'
      ].join('\n');
      document.head.appendChild(s);
    }
    var row = null, fp = null, seen = '', open = false, q = 0;
    function calm() { return !!(mq && mq.matches); }
    function edge() {
      if (!row) return;
      var sl = row.scrollLeft, max = row.scrollWidth - row.clientWidth, pad = row.clientLeft + (parseFloat(getComputedStyle(row).paddingLeft) || 0);
      // 遮罩畫在裡面那條（跟著內容一起捲），所以要換算成它自己的座標
      row.style.setProperty('--mxa', (sl - pad) + 'px');
      row.style.setProperty('--mxb', (sl - pad + row.clientWidth) + 'px');
      row.style.setProperty('--mxl', sl > 2 ? '26px' : '0px');
      row.style.setProperty('--mxr', sl < max - 2 ? '34px' : '0px');
    }
    function center(smooth) {
      var on = row && row.querySelector('button[aria-pressed="true"]');
      if (!on) return edge();
      var max = row.scrollWidth - row.clientWidth;
      var x = Math.max(0, Math.min(max, on.offsetLeft + on.offsetWidth / 2 - row.clientWidth / 2 + (on.offsetParent === row ? 0 : on.offsetParent.offsetLeft)));
      if (Math.abs(x - row.scrollLeft) < 2) return edge();
      try { row.scrollTo({ left: x, behavior: smooth && !calm() ? 'smooth' : 'auto' }); } catch (e) { row.scrollLeft = x; }
      edge();
    }
    function check() {
      q = 0;
      var r = document.getElementById('mmodes');
      if (r !== row) {
        row = r;
        if (row && !row.__mxrow) {
          row.__mxrow = true;
          row.addEventListener('scroll', edge, { passive: true });
        }
        seen = '';
      }
      if (!row) return;
      var f = document.getElementById('mfp');
      if (f !== fp) { fp = f; if (fp) mo.observe(fp, { attributes: true, attributeFilter: ['aria-hidden', 'aria-pressed'], childList: true, subtree: true }); }
      var isOpen = !!fp && fp.getAttribute('aria-hidden') !== 'true';
      var on = row.querySelector('button[aria-pressed="true"]'), key = on ? on.textContent : '';
      if (isOpen && (!open || key !== seen)) center(open && !!seen);  // 剛打開：直接跳到；開著換樣式：滑過去
      else if (key !== seen) edge();
      open = isOpen; seen = key;
    }
    function soon() { if (!q) q = requestAnimationFrame(check); }
    var mo = new MutationObserver(soon);
    var host = document.getElementById('mroot') || document.body;
    mo.observe(host, { childList: true });
    window.addEventListener('resize', function () { if (row) center(false); }, { passive: true });
    soon();
    setTimeout(soon, 600);
  }
})();
