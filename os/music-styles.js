/* WARMTH OS 音樂播放器：更多播放樣式（播放模式那一排，和「立體、黑膠、封套…」一起隨時切換）
   掛在 Music.dc.html 全螢幕播放器的空位 #mxs（播放模式是下面八種之一時才有）：
   - line  線稿：白色線條唱盤，藍色唱臂，圓標是封面的單色線稿版；播放時唱盤傾斜成立體，音符和五線譜飄帶從溝紋裡一路往上流
   - carou 木馬：桃紅底、奶油色唱機，圓標是封面；播放時金色旋轉木馬從唱片上升起，八匹木馬上下起伏、整座繞著轉，歌名用手寫字慢慢寫出來（太長會縮到放得下）
   - holo  幻彩卡：一張收藏卡，封面是卡面主圖，上面一層會流動的彩虹箔和閃粉；卡上印著封面的 CD 在壓克力轉盤上轉；手指移動卡片跟著傾斜、反光跟著走
   - mag   雜誌：整頁的顏色從封面取（頁底、大標、筆刷、PLAY 標籤、曲目表），字的顏色照亮度挑深或淺，一定看得清楚
   - shelf 書架：木頭層板上一排書，每本書背都是那首歌的封面（中間一段貼歌名），兩端各一本封面朝外；正在播的是唱片封套，黑膠從封套上面升起來轉
   - crate 唱片箱：立體木箱裡立著一排唱片封套（每張都是封面），上下拖曳像在唱片行翻唱片，有慣性、會停在某一張；翻到的那張抽高一點，點它就播
   - spine CD 牆：一排透明 CD 盒的書背，正在播的打開成一整盒、光碟滑出來轉
   - glass 玻璃：一圈厚玻璃卡片浮在空中，正在播的那張面向你、其他的往後轉；封面隔著玻璃看（中間清楚、邊緣霧化），背景是封面顏色的點點雲；左右滑換歌
   點唱盤／封面／前面那張玻璃＝播放暫停；點書背、曲目、後面的唱片、旁邊的玻璃＝換成那首。
   減少動態效果（播放器設定、系統的減少動態）開著時不轉、不飄，只留靜態的樣子。
   流暢優先（設定裡的省電）：前六種照樣轉、照樣冒音符（那就是這個樣式的內容），只拿掉閃光、背景小星星這類裝飾；CD 牆、玻璃維持原本的做法（跟減少動態一樣靜止）。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || typeof W.adapt !== 'function') return;
  var KEYS = ['line', 'carou', 'holo', 'mag', 'shelf', 'crate', 'spine', 'glass'];
  var NAMES = { line: '線稿', carou: '木馬', holo: '幻彩卡', mag: '雜誌', shelf: '書架', crate: '唱片箱', spine: 'CD 牆', glass: '玻璃' };
  var NOTES = ['♪\uFE0E', '♫\uFE0E', '♬\uFE0E', '♩\uFE0E', '♪\uFE0E', '♫\uFE0E'];   // 加上「文字樣式」選擇符：iPhone 不會畫成彩色表情符號
  var HEX = /^#[0-9a-f]{6}$/i;
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  // 旋轉木馬的馬（側面、往右跑）：一張 SVG 當背景，八匹共用，不用每匹都放一份 SVG 節點
  var HORSE = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 48'><g stroke-linecap='round' stroke-linejoin='round' fill='none'>" +
    "<path d='M15 21c-6-1-9 3-10 10 3-3 6-4 10-4' fill='#E9BE5C'/>" +
    "<path d='M20 29l-3 11M25 30l1 11' stroke='#EAD9B8' stroke-width='3.4'/>" +
    "<path d='M41 28l6 5 4-3M37 30l4 7 5-1' stroke='#F4E6CB' stroke-width='3.2'/>" +
    "<ellipse cx='29' cy='23.5' rx='15' ry='8.5' fill='#FFF9EE' stroke='#C9A25A' stroke-width='1.1'/>" +
    "<path d='M35 23c0-7 4-12 10-14l6 4c-4 2-6 6-6 13z' fill='#FFF9EE' stroke='#C9A25A' stroke-width='1.1'/>" +
    "<path d='M43 8c4-4 11-3 14 2l2 4c-1 3-5 3-7 1l-4-1z' fill='#FFF9EE' stroke='#C9A25A' stroke-width='1.1'/>" +
    "<path d='M45 6l1-4 2.5 3.5z' fill='#FFF9EE' stroke='#C9A25A' stroke-width='.8'/>" +
    "<path d='M44 7c-5 2-8 7-8 14' stroke='#E9BE5C' stroke-width='3.2'/>" +
    "<path d='M24 17c3-2 9-2 11 0v6c-4 1-8 1-11 0z' fill='#E2457E'/>" +
    "<path d='M24 17c3-2 9-2 11 0M24 23c3 1 8 1 11 0' stroke='#E9BE5C' stroke-width='1.5'/>" +
    "<path d='M53 12l-11 7' stroke='#C99A3A' stroke-width='1.1'/>" +
    "<circle cx='52.6' cy='9.6' r='1.1' fill='#3A1A26'/></g></svg>";

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function picUrl(u, n) { return String(u || '').replace(/^http:\/\//, 'https://').split('?')[0].replace(/["'\\()\s]/g, '') + '?param=' + n + 'y' + n; }
  function seeded(n) { var x = Math.floor(Math.abs(Number(n) || 7) * 2654435761) % 4294967296 || 1; return function () { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  W.adapt('Music', function (inst) {
    if (!inst || typeof inst.song !== 'function' || inst.__mxs) return;
    inst.__mxs = true;
    try { init(inst); } catch (e) { console.warn('[music-styles]', e); }
  });

  function init(inst) {
    css();
    var root = document.createElement('div');
    root.className = 'mxs';
    var st = { key: '', mode: '', fit: false };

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
    function cols(so) { var c = (so && so.c) || []; return [HEX.test(c[0] || '') ? c[0] : '#3A3F7A', HEX.test(c[1] || '') ? c[1] : '#8FB8FF']; }
    function art(so, px) {   // 會放進 style="…"：網址用單引號，不然屬性在 url( 就斷掉、封面出不來
      var g = so && so.pic ? 'linear-gradient(150deg,' + cols(so)[0] + ',' + cols(so)[1] + ')' : (inst.cover ? inst.cover(so) : 'linear-gradient(150deg,#3A3F7A,#8FB8FF)');
      return (so && so.pic ? "url('" + picUrl(so.pic, px) + "') center/cover no-repeat, " + g : g).replace(/"/g, "'");
    }
    function artist(so) { return so ? (so.a || []).join(' / ') : ''; }
    function fmt(t) { return inst.fmt ? inst.fmt(t) : String(Math.floor(t)); }
    function playing() { return !!inst.state.playing && !!cur(); }
    function isLite() { return lsGet('warmth.lowpower') === '1' || document.documentElement.classList.contains('wk-lite'); }
    function pad2(n) { return (n < 10 ? '0' : '') + n; }

    // ---------- 顏色：亮度、對比，從封面的顏色挑看得清楚的字色 ----------
    function lum(hex) {   // WCAG 的相對亮度（0 黑、1 白）
      var v = inst.hx(hex).map(function (c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
      return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    }
    function cr(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
    function pal3(so) { var c = cols(so); return [c[0], c[1], so && HEX.test(so.c2 || '') ? so.c2 : inst.mix(c[0], c[1], 0.5)]; }
    function byLum(p) { return p.slice().sort(function (a, b) { return lum(a) - lum(b); }); }
    function inkOn(bg, tint) {   // 放在 bg 上的字：帶一點封面的色調，對比不到 7 就退回純黑／純白
      var darkInk = cr('#000000', bg) >= cr('#FFFFFF', bg);
      var t = darkInk ? inst.mix(tint || '#000000', '#000000', 0.68) : inst.mix(tint || '#FFFFFF', '#FFFFFF', 0.8);
      return cr(t, bg) >= 7 ? t : (darkInk ? '#111114' : '#FFFFFF');
    }
    function hsl(hex) {   // #RRGGBB → [色相, 彩度, 亮度]（0～1）
      var v = inst.hx(hex).map(function (c) { return c / 255; }), mx = Math.max(v[0], v[1], v[2]), mn = Math.min(v[0], v[1], v[2]), l = (mx + mn) / 2, d = mx - mn, h = 0, sa = 0;
      if (d) { sa = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === v[0] ? (v[1] - v[2]) / d + (v[1] < v[2] ? 6 : 0) : mx === v[1] ? (v[2] - v[0]) / d + 2 : (v[0] - v[1]) / d + 4; h /= 6; }
      return [h, sa, l];
    }
    function hex3(h, sa, l) {
      var q = l < 0.5 ? l * (1 + sa) : l + sa - l * sa, p = 2 * l - q;
      var f = function (t) { t = (t + 1) % 1; var c = t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; return ('0' + Math.round(c * 255).toString(16)).slice(-2); };
      return ('#' + f(h + 1 / 3) + f(h) + f(h - 1 / 3)).toUpperCase();
    }
    function chroma(hex) { var v = inst.hx(hex); return Math.max(v[0], v[1], v[2]) - Math.min(v[0], v[1], v[2]); }
    function shade(hex, bg, want) {   // 色相不變，只調亮度（淺底變深、深底變亮），直到跟底色的對比夠
      var x = hsl(hex), c = hex, dir = cr('#000000', bg) >= cr('#FFFFFF', bg) ? -1 : 1;
      for (var i = 0; i < 24 && cr(c, bg) < want; i++) { x[2] = clamp(x[2] + dir * 0.04, 0, 1); c = hex3(x[0], x[1], x[2]); }
      return c;
    }
    function sig(L) { return L.map(function (x) { return x ? x.id + (x.pic ? 'p' : '') + (x.c || []).join('') + (x.c2 || '') : ''; }).join(','); }

    // ---------- 六種樣式（CD 牆在後面；唱片箱、玻璃是自己一套，DOM 留著只改位置） ----------
    var B = {};

    // 線稿：音符和五線譜不放在會傾斜的唱盤裡（以前在 3D 裡反向轉回來、往上飛 150px，大多飛出卡片外被切掉、只剩很淡的幾顆），
    // 改成蓋在上面的一層平面：.ln-fx 剛好框住唱片傾斜後的那個橢圓，音符從橢圓裡的溝紋位置冒出來往上飄
    B.line = function (so) {
      var r = seeded(so ? so.id : 3), lite = isLite(), fx = '', i;
      for (i = 0; i < (lite ? 7 : 13); i++) {
        var a = r() * 6.2832, d = 0.36 + r() * 0.56;
        fx += '<i class="ln-n v' + (i % 3) + (i % 4 === 1 ? ' bl' : '') + '" style="left:' + (50 + Math.cos(a) * d * 50).toFixed(1) + '%;top:' + (50 + Math.sin(a) * d * 50).toFixed(1) + '%;font-size:' + (15 + r() * 11).toFixed(0) + 'px;animation-duration:' + (2.9 + r() * 1.9).toFixed(2) + 's;animation-delay:-' + (r() * 4.8).toFixed(2) + 's"><b>' + NOTES[i % NOTES.length] + '</b></i>';
      }
      var RB = [[27, 40, -18], [73, 30, 14], [50, 70, -3]];   // 飄帶的起點（橢圓裡的百分比）和斜度
      for (i = 0; i < (lite ? 2 : 3); i++) {
        fx += '<span class="ln-rb' + (i === 1 ? ' bl' : '') + '" style="left:' + RB[i][0] + '%;top:' + RB[i][1] + '%;transform:rotate(' + RB[i][2] + 'deg)"><span class="ln-rw" style="animation-delay:-' + (i * 1.6).toFixed(1) + 's">' + staff(r, i) + '</span></span>';
      }
      return '<div class="ln"><div class="ln-sc"><div class="ln-pl" data-act="toggle">' +
        '<div class="ln-rec"><b class="ln-rip"></b><b class="ln-rip r2"></b><span class="ln-lab"><i style="background:' + art(so, 120) + '"></i></span></div>' +
        '<svg class="ln-arm" viewBox="0 0 80 120" aria-hidden="true"><circle cx="62" cy="12" r="7" fill="#F4F5F8" stroke="#2B2E36" stroke-width="1.4"/><circle cx="62" cy="12" r="2.2" fill="#2B2E36"/><path d="M62 12 L66 70 Q66 92 46 104" fill="none" stroke="#3E6FD8" stroke-width="3.2" stroke-linecap="round"/><rect x="38" y="100" width="14" height="9" rx="2" fill="#F4F5F8" stroke="#2B2E36" stroke-width="1.3" transform="rotate(-38 45 104)"/></svg>' +
        '</div></div><div class="ln-fx" aria-hidden="true">' + fx + '</div>' +
        '<p class="ln-time mx-time">00:00</p><p class="ln-ti">' + esc(so ? so.t : '選一首歌') + '</p></div>';
    };
    function staff(r, n) {   // 一段直立的五線譜：五條平行的波浪線＋幾顆音符；上下每 60px 重複一次，往上平移 60px 就無縫接回去
      var P = 60, A = 3.5 + r() * 4, ph = r() * 6.2832, d = '', heads = '', l, y, k, p;
      var X = function (yy, ll) { return 13 + ll * 3.4 + A * Math.sin(yy / P * 6.2832 + ph); };
      for (l = 0; l < 5; l++) for (y = 0; y <= P * 3; y += 5) d += (y ? 'L' : 'M') + X(y, l).toFixed(1) + ' ' + y;
      for (k = 0; k < 2; k++) {
        var y1 = 12 + k * 30 + r() * 10, l1 = Math.floor(r() * 4);
        for (p = 0; p < 3; p++) {
          var yy = y1 + p * P, xx = X(yy, l1) + 1.7;
          heads += '<ellipse cx="' + xx.toFixed(1) + '" cy="' + yy.toFixed(1) + '" rx="2.1" ry="2.7" transform="rotate(-28 ' + xx.toFixed(1) + ' ' + yy.toFixed(1) + ')"/><path d="M' + (xx + 2).toFixed(1) + ' ' + (yy - 1).toFixed(1) + 'h11' + (n % 2 ? 'l-2 4' : '') + '"/>';
        }
      }
      return '<svg viewBox="0 0 40 180" width="40" height="180"><path d="' + d + '" fill="none" stroke="currentColor" stroke-width=".9"/><g fill="currentColor" stroke="currentColor" stroke-width="1.1" stroke-linecap="round">' + heads + '</g></svg>';
    }

    // 旋轉木馬：每一塊都直接給完整的 3D 位置（轉角→往外推→立起來），不靠零大小的中間層；馬只在自己那一片裡上下（2D 平移，不放濾鏡）。
    // 柱子和頂上的金球在轉軸上，不跟著轉也看不出差別，放在轉的那層外面。
    B.carou = function (so) {
      var N = 8, R = 54, HP = 90, HV = 13, HR = 26, lite = isLite(), ride = '', sp = '', i;
      var wv = 2 * R * Math.tan(Math.PI / N) + 1.2, lr = Math.sqrt(R * R + HR * HR), phi = -Math.atan(HR / R) * 180 / Math.PI;
      for (i = 0; i < N; i++) {
        var a = i * 360 / N;
        ride += '<span class="cr-st" style="height:' + HP + 'px;margin-top:-' + HP + 'px;transform:rotateZ(' + a + 'deg) translateY(' + (R - 11) + 'px) rotateX(-90deg)"><b class="cr-pole"></b><i class="cr-hs' + (i % 2 ? ' up' : '') + '"></i></span>' +
          '<span class="cr-vl" style="width:' + wv.toFixed(1) + 'px;margin-left:-' + (wv / 2).toFixed(1) + 'px;transform:rotateZ(' + a + 'deg) translateY(' + R + 'px) translateZ(' + HP + 'px) rotateX(-90deg)"></span>' +
          '<span class="cr-rf' + (i % 2 ? ' b' : '') + '" style="width:' + wv.toFixed(1) + 'px;height:' + lr.toFixed(1) + 'px;margin:-' + lr.toFixed(1) + 'px 0 0 -' + (wv / 2).toFixed(1) + 'px;transform:rotateZ(' + a + 'deg) translateY(' + R + 'px) translateZ(' + (HP + HV) + 'px) rotateX(' + phi.toFixed(2) + 'deg)"></span>';
      }
      var r = seeded(so ? so.id : 5);
      if (!lite) for (var k = 0; k < 12; k++) sp += '<i style="left:' + (6 + r() * 88).toFixed(1) + '%;top:' + (4 + r() * 70).toFixed(1) + '%;animation-duration:' + (1.8 + r() * 2.4).toFixed(2) + 's;animation-delay:-' + (r() * 3).toFixed(2) + 's"></i>';
      return '<div class="cr"><div class="cr-spk" aria-hidden="true">' + sp + '</div><div class="cr-sc"><div class="cr-base" data-act="toggle">' +
        '<div class="cr-rec"><span class="cr-lab" style="background:' + art(so, 120) + '"></span></div><b class="cr-shn"></b>' +
        '<div class="cr-arm"><b></b><i></i></div>' +
        '<div class="cr-ride"><div class="cr-rot"><b class="cr-fl"></b>' + ride + '</div>' +
        '<b class="cr-col" style="height:' + (HP + HV) + 'px;margin-top:-' + (HP + HV) + 'px"></b><b class="cr-fin" style="transform:translateZ(' + (HP + HV + HR - 3) + 'px) rotateX(-90deg)"></b></div>' +
        '</div></div><p class="cr-ti"><span>' + esc(so ? so.t : 'Golden Reverie') + '</span></p></div>';
    };

    // 幻彩卡：收藏卡（卡框、卡名、稀有度、卡號），封面是主圖；彩虹箔和反光跟著手指（--px／--py），播放時箔自己慢慢流
    B.holo = function (so) {
      var p = pal3(so), q = qIds(), idx = so ? q.indexOf(so.id) : -1, no = idx >= 0 ? idx + 1 : 1, tot = Math.max(q.length, no), lite = isLite();
      var h1 = inst.mix(p[0], '#FFFFFF', 0.5), h2 = inst.mix(p[1], '#FFFFFF', 0.55), rr = seeded(so ? so.id : 11)();
      var rare = rr > 0.66 ? ['SSR', '★★★'] : rr > 0.33 ? ['SR', '★★☆'] : ['R', '★☆☆'];
      var sk = '', r = seeded(so ? so.id + 3 : 13), i;
      if (!lite) for (i = 0; i < 6; i++) sk += '<i class="ho-sk" style="left:' + (4 + r() * 90).toFixed(0) + '%;top:' + (4 + r() * 88).toFixed(0) + '%;font-size:' + (9 + r() * 9).toFixed(0) + 'px;animation-delay:-' + (r() * 2.6).toFixed(2) + 's">✦</i>';
      return '<div class="ho" style="--h1:' + h1 + ';--h2:' + h2 + '"><b class="ho-ln"></b>' + sk +
        '<div class="ho-fl"><div class="ho-card"><div class="ho-in">' +
        '<p class="ho-hd"><b>' + esc(so ? so.t : 'Good Fortune') + '</b><span class="ho-rr">' + rare[0] + '</span></p>' +
        '<div class="ho-win" data-act="toggle"><span class="ho-art" style="background:' + art(so, 300) + '"></span><i class="ho-foil"><i></i></i>' + (lite ? '' : '<i class="ho-glit" style="background:' + glit(r) + '"></i>') + '<i class="ho-glare"></i></div>' +
        '<div class="ho-cdw" data-act="toggle"><span class="ho-acr"></span><span class="ho-cd"><i style="background:' + art(so, 300) + '"></i></span><i class="ho-cds"></i><b class="ho-hub"></b>' +
        '<svg class="ho-arm" viewBox="0 0 40 60" aria-hidden="true"><circle cx="31" cy="7" r="5" fill="#F6F7FB" stroke="#C3C8D6"/><path d="M31 7 L32 36 Q32 46 23 52" fill="none" stroke="#D5DAE6" stroke-width="2.4" stroke-linecap="round"/></svg></div>' +
        '<p class="ho-ty"><b>' + esc(artist(so) || '—') + '</b></p>' +
        '<p class="ho-ab">' + esc(so && so.al ? '《' + so.al + '》' : '單曲') + '<br><small>♪ ' + esc(so ? fmt(so.d) : '00:00') + ' · ' + rare[1] + '</small></p>' +
        '<button type="button" data-act="toggle" class="ho-go"><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1l7 4-7 4z" fill="currentColor"/></svg><span class="mx-pl">播放</span></button>' +
        '<p class="ho-ft"><span>No.' + pad2(no) + '/' + pad2(tot) + '</span><span>WARMTH OS · HOLO</span><span>' + rare[1] + '</span></p>' +
        '</div><i class="ho-edge"></i></div></div></div>';
    };

    function glit(r) {   // 閃粉：十幾顆亂數位置的小亮點（不是整齊的點陣）
      var g = [];
      for (var i = 0; i < 16; i++) g.push('radial-gradient(circle at ' + (r() * 100).toFixed(1) + '% ' + (r() * 100).toFixed(1) + '%,#FFFFFF 0 ' + (0.6 + r() * 0.9).toFixed(1) + 'px,rgba(255,255,255,0) ' + (1.6 + r() * 1.6).toFixed(1) + 'px)');
      return g.join(',');
    }
    // 雜誌：整頁的顏色都從封面來（雲端問到真正的封面色以後 so.c 會換，render 的 key 有帶顏色，所以會跟著重畫）
    function magPal(so) {
      var p = pal3(so), L = byLum(p), page = p[0], light = cr('#000000', page) >= cr('#FFFFFF', page), i;
      page = inst.mix(page, light ? '#FFFCF4' : '#07070B', 0.1);   // 往紙的顏色靠一點點，像印出來的
      var ink = inkOn(page, light ? L[0] : L[2]);
      for (i = 0; i < 6 && cr(ink, page) < 7; i++) { page = inst.mix(page, light ? '#FFFFFF' : '#000000', 0.18); ink = inkOn(page, light ? L[0] : L[2]); }   // 封面是很中間的灰：頁面往亮或暗推一點
      // 重點色（筆刷、PLAY 的影子、目前這首的編號）：封面另外兩個顏色裡比較鮮豔的那個；跟頁面分不開就保持色相、調深或調亮
      var ac = chroma(p[2]) > chroma(p[1]) + 24 ? p[2] : p[1];
      if (cr(ac, page) < 3.2) ac = shade(ac, page, 3.2);
      return {
        light: light, page: page, ink: ink, ac: ac, hd: cr(ac, page) >= 3.1 ? ac : ink,
        paper: light ? '#FBFAF4' : inst.mix(page, '#FFFFFF', 0.9),
        panel: light ? 'rgba(255,255,255,.34)' : 'rgba(255,255,255,.07)',
        dv: inst.rgba(ink, 0.18)
      };
    }
    B.mag = function (so) {
      var list = around(7, 0), name = so ? (so.a && so.a[0]) || so.t : 'WARMTH', P = magPal(so);
      var u = 0; for (var ci = 0; ci < name.length; ci++) u += name.charCodeAt(ci) > 0x2e80 ? 1 : 0.78;
      var big = Math.max(20, Math.min(44, Math.floor(184 / Math.max(1, Math.min(u, 9)))));   // 太長的名字換行，最多兩行
      var qi = so ? qIds().indexOf(so.id) : -1, no = pad2(qi >= 0 ? qi + 1 : 1);
      return '<div class="mg' + (P.light ? '' : ' mg-dark') + '" style="--pg:' + P.page + ';--ink:' + P.ink + ';--ac:' + P.ac + ';--hd:' + P.hd + ';--pp:' + P.paper + ';--pn:' + P.panel + ';--dv:' + P.dv + '">' +
        '<b class="mg-dot" aria-hidden="true"></b>' +
        '<p class="mg-k">ALBUMS<small>Nº ' + no + '</small></p>' +
        '<h3 class="mg-n" style="font-size:' + big + 'px">' + esc(name) + '</h3>' +
        '<svg class="mg-br" viewBox="0 0 160 40" aria-hidden="true"><path d="M4 30C30 8 52 34 78 14s50 10 78-6" fill="none" stroke="' + P.ac + '" stroke-width="9" stroke-linecap="round" opacity=".9"/></svg>' +
        '<div class="mg-ph" data-act="toggle"><span style="background:' + art(so, 300) + '"></span></div>' +
        '<button type="button" class="mg-play" data-act="toggle"><span class="mx-pl">PLAY</span></button>' +
        '<p class="mg-al"><i aria-hidden="true"></i>' + esc(so ? so.al || so.t : '') + '</p>' +
        '<ol class="mg-tr"><li class="mg-th" aria-hidden="true">TRACKS</li>' + list.map(function (x, i) { return '<li data-id="' + x.id + '"' + (so && x.id === so.id ? ' class="on"' : '') + '><i>' + pad2(i + 1) + '</i><b>' + esc(x.t) + '</b><em>' + fmt(x.d) + '</em></li>'; }).join('') + '</ol></div>';
    };

    // 書架：正在播的左右各最多 4 本（歌不夠就少放、不重複）
    function shelfList(so) {
      var q = qIds().filter(function (id) { return !!inst.song(id); }), i0 = q.indexOf(so.id), L = [], R = [], seen = {};
      if (i0 < 0) { q = [so.id].concat(q); i0 = 0; }
      seen[so.id] = 1;
      for (var k = 1; k < q.length && (L.length < 4 || R.length < 4); k++) {
        var a = q[(i0 + k) % q.length], b = q[((i0 - k) % q.length + q.length) % q.length];
        if (R.length < 4 && !seen[a]) { seen[a] = 1; R.push(inst.song(a)); }
        if (L.length < 4 && !seen[b]) { seen[b] = 1; L.unshift(inst.song(b)); }
      }
      return { L: L, R: R, all: L.concat([so], R) };
    }
    function spine(x, cls) {   // 書背：封面的一條（直的切一段）＋中間一塊貼歌名的標籤，標籤用封面的深色、字色照亮度挑
      var c = byLum(cols(x)), rr = seeded(x.id), h = 126 + Math.round(rr() * 38), w = 15 + Math.round(rr() * 4), pos = Math.round(rr() * 100);
      var plate = inst.mix(c[0], '#000000', 0.3);
      return '<button type="button" class="sh-sp' + (cls ? ' ' + cls : '') + '" data-id="' + x.id + '" aria-label="換成這首：' + esc(x.t) + '" style="height:' + h + 'px;width:' + w + 'px;--pc:' + inst.rgba(plate, 0.86) + ';--pt:' + inkOn(plate, c[1]) + '">' +
        '<i style="background:' + art(x, 300) + ';background-size:auto 100%;background-position:' + pos + '% 50%"></i><span>' + esc(x.t) + '</span></button>';
    }
    function book(x, side) {   // 封面朝外的書：書衣是封面的深色，上面貼封面、下面印歌名
      var c = byLum(cols(x)), bg = inst.mix(c[0], '#000000', 0.18);
      return '<button type="button" class="sh-fo ' + side + '" data-id="' + x.id + '" aria-label="換成這首：' + esc(x.t) + '" style="--bc:' + bg + ';--bt:' + inkOn(bg, c[1]) + '">' +
        '<span class="sh-fc"><i style="background:' + art(x, 300) + '"></i><b>' + esc(x.t) + '</b><small>' + esc(artist(x)) + '</small></span></button>';
    }
    B.shelf = function (so) {
      var S = shelfList(so), L = S.L, R = S.R, r = seeded(so ? so.id : 9), bars = '', row = '', k;
      for (k = 0; k < 56; k++) bars += '<i style="height:' + (4 + Math.abs(Math.sin(k * 0.7 + r() * 3)) * 15 + r() * 6).toFixed(0) + 'px"></i>';
      L.forEach(function (x, i) { row += i === 0 && L.length >= 2 ? book(x, 'l') : spine(x, ''); });
      row += '<div class="sh-cur" data-act="toggle"><span class="sh-vin"><i style="background:' + art(so, 120) + '"></i></span><span class="sh-box" style="background:' + art(so, 300) + '"><b></b></span></div>';
      R.forEach(function (x, i) { var last = i === R.length - 1; row += last && R.length >= 2 ? book(x, 'r') : spine(x, i === R.length - 2 && R.length >= 3 ? 'lean' : ''); });
      var tint = inst.mix(byLum(cols(so))[1], '#E9E0D3', 0.86);
      return '<div class="sh" style="--wl:' + tint + '"><div class="sh-row">' + row + '</div><b class="sh-plank"></b>' +
        '<p class="sh-cap"><b>' + esc(so ? so.t : '') + '</b><small>' + esc(artist(so)) + '</small></p>' +
        '<div class="sh-tl"><button type="button" data-act="prev" aria-label="上一首">‹</button><div class="sh-wv">' + bars + '<b class="sh-pg"></b></div><button type="button" data-act="next" aria-label="下一首">›</button></div></div>';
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

    // ---------- 唱片箱：立體木箱，上下拖曳翻唱片 ----------
    // 木箱是 CSS 的立體盒子（前板、兩側、後板、箱底），封套立在箱子裡，前板自然擋住封套下半截。
    // 封套的 DOM 一直留著（用歌在清單裡的位置對應），只放翻到的那張前 4 張、後 7 張；拖曳、慣性、停在某一張都是改每張的 transform（requestAnimationFrame）。
    // 往下拉＝把翻到的那張往前翻倒、看後面那張；往上推＝翻回來。翻到的那張抽高一點，歌名寫在下面；點它就播（正在播的那張＝播放／暫停），點別張＝翻到那張。
    var K = { on: false, el: null, sc: null, cr: null, ids: [], key: '', recs: {}, f: 0, t: 0, v: 0, raf: 0, lt: 0, drag: null, cur: null, shown: -1, cap: '' };
    var KU = 58;   // 拖多遠（px）翻一張；箱子大小（寬 252、高 80、深 200、封套 146）寫在 CSS 的 .ct-* 裡
    function kReduce() { return root.classList.contains('rd'); }
    function kOff() { cancelAnimationFrame(K.raf); K.raf = 0; K.on = false; K.recs = {}; K.drag = null; K.key = ''; K.shown = -1; K.cur = null; K.cap = ''; }
    function kBuild() {
      root.className = 'mxs mx-crate';
      root.innerHTML = '<div class="ct" data-no-press><p class="ct-h">選一張，播放。<small>上下拖曳翻唱片 · 點唱片播放</small></p><p class="ct-no" aria-hidden="true"></p>' +
        '<div class="ct-sc" tabindex="0" role="group" aria-label="唱片箱：上下拖曳或用方向鍵翻唱片，點翻到的那張播放"><div class="ct-cr">' +
        '<i class="ct-fl"></i><i class="ct-bp"></i><i class="ct-sd l"></i><i class="ct-sd r"></i>' +
        '<i class="ct-fp"><b></b><span>WARMTH RECORDS</span></i><i class="ct-rt"></i></div></div>' +
        '<p class="ct-cap" aria-live="polite"><b></b><small></small><small class="ct-st"></small></p></div>';
      K.el = root.firstChild; K.sc = K.el.querySelector('.ct-sc'); K.cr = K.el.querySelector('.ct-cr');
      K.recs = {}; K.key = ''; K.shown = -1; K.cap = ''; K.on = true;
    }
    function kList(so) { var q = qIds().filter(function (id) { return !!inst.song(id); }); if (so && q.indexOf(so.id) < 0) q = [so.id].concat(q); return q; }
    function kSlotI(k) {   // 每一格：[往前(z), 抽高, 傾斜(正＝往後靠、負＝往前倒), 不透明, 變暗]
      if (k === 0) return [6, 40, 12, 1, 0];
      if (k < 0) { var a = Math.min(-k, 5); return [18 + a * 12, 0, -(36 - a * 4), a > 3 ? 0 : 1, Math.min(0.5, 0.2 + a * 0.1)]; }
      var b = Math.min(k, 8); return [-12 - (b - 1) * 12, 0, 17 + Math.min(b - 1, 6) * 2.6, b > 6 ? 0 : 1, Math.min(0.72, 0.16 + b * 0.09)];
    }
    function kSlot(kf) { var a = Math.floor(kf), t = kf - a, A = kSlotI(a), Bv = kSlotI(a + 1); return A.map(function (v, i) { return v + (Bv[i] - v) * t; }); }
    function kMake(i) {
      var so = inst.song(K.ids[i]), el = document.createElement('button');
      el.type = 'button'; el.className = 'ct-rec'; el.tabIndex = -1;
      el.setAttribute('data-k', String(i));
      // 上面留 20px 給「正在播的那張露出一截黑膠」（不畫在盒子外：Chrome 在這個 3D 場景裡不畫超出盒子的子元素）
      el.innerHTML = '<b class="ct-vn"></b><span class="ct-sl" style="background:' + art(so, 300) + '"><i class="ct-dm"></i></span>';
      K.cr.appendChild(el);
      var c = K.recs[i] = { el: el, dm: el.lastChild.firstChild, so: so };
      return c;
    }
    function kKill(i) { var c = K.recs[i]; if (!c) return; if (c.el.parentNode) c.el.parentNode.removeChild(c.el); delete K.recs[i]; }
    function kLayout() {
      var f = K.f, n = K.ids.length, lo = Math.max(0, Math.floor(f) - 4), hi = Math.min(n - 1, Math.ceil(f) + 7), i, j;
      for (j in K.recs) if (+j < lo || +j > hi) kKill(j);
      for (i = lo; i <= hi; i++) {
        var c = K.recs[i] || kMake(i), s = kSlot(i - f);
        c.el.style.transform = 'translate3d(0,' + (-s[1]).toFixed(1) + 'px,' + s[0].toFixed(1) + 'px) rotateX(' + s[2].toFixed(2) + 'deg)';
        c.el.style.opacity = s[3].toFixed(3);
        c.el.style.visibility = s[3] < 0.02 ? 'hidden' : 'visible';
        c.dm.style.opacity = s[4].toFixed(3);
      }
      var near = clamp(Math.round(f), 0, Math.max(0, n - 1));
      if (near !== K.shown) { K.shown = near; kMark(); }
    }
    function kMark() {
      var so = cur();
      for (var j in K.recs) {
        var c = K.recs[j], f = +j === K.shown;
        c.el.classList.toggle('f', f);
        c.el.classList.toggle('pl', !!so && c.so && c.so.id === so.id);
        c.el.tabIndex = f ? 0 : -1;
        c.el.setAttribute('aria-label', (f ? (so && c.so && c.so.id === so.id ? (playing() ? '暫停：' : '播放：') : '播放：') : '翻到這張：') + (c.so ? c.so.t : ''));
      }
      kCap();
    }
    function kCap() {
      var so = cur(), f = inst.song(K.ids[K.shown]), live = !!(f && so && f.id === so.id);
      var s = (f ? f.id : '') + '|' + live + '|' + playing() + '|' + K.ids.length;
      if (s === K.cap || !K.el) return;
      K.cap = s;
      var cap = K.el.querySelector('.ct-cap');
      cap.children[0].textContent = f ? f.t : '';
      cap.children[1].textContent = artist(f);
      cap.children[2].textContent = live ? (playing() ? '正在播放 · 點唱片暫停' : '已暫停 · 點唱片繼續') : '點唱片播放這張';
      K.el.querySelector('.ct-no').textContent = pad2(K.shown + 1) + ' / ' + pad2(K.ids.length);
      for (var j in K.recs) { var c = K.recs[j]; c.el.classList.toggle('pl', !!so && !!c.so && c.so.id === so.id); }
    }
    function kStep(ts) {
      K.raf = 0;
      if (!K.on) return;
      var dt = K.lt ? Math.min(0.05, Math.max(0.001, (ts - K.lt) / 1000)) : 1 / 60;
      K.lt = ts;
      if (!K.drag) {   // 彈簧（臨界阻尼）：不會彈過頭，慣性帶過去以後穩穩停在那一張
        var acc = 190 * (K.t - K.f) - 2 * Math.sqrt(190) * K.v;
        K.v += acc * dt; K.f += K.v * dt;
        if (Math.abs(K.t - K.f) < 0.002 && Math.abs(K.v) < 0.03) { K.f = K.t; K.v = 0; kLayout(); K.lt = 0; return; }
      }
      kLayout();
      K.raf = requestAnimationFrame(kStep);
    }
    function kAnim() { if (kReduce() && !K.drag) { K.f = K.t; K.v = 0; kLayout(); return; } if (!K.raf) { K.lt = 0; K.raf = requestAnimationFrame(kStep); } }
    function kGo(i) { if (!K.ids.length) return; K.t = clamp(Math.round(i), 0, K.ids.length - 1); kAnim(); }
    function kRender(so, force) {
      if (!K.on || !K.el || K.el.parentNode !== root) { kBuild(); force = true; }
      var ids = kList(so), key = ids.join(',');
      if (key !== K.key || force) {
        K.key = key; K.ids = ids;
        for (var j in K.recs) kKill(j);
        K.f = K.t = Math.max(0, ids.indexOf(so.id)); K.v = 0; K.cur = so.id; K.shown = -1; K.cap = '';
        kLayout();
        return;
      }
      if (so.id !== K.cur) {   // 換歌了（按了下一首，或在別的地方換）：翻到正在播的那張
        K.cur = so.id; kMark();
        var i1 = ids.indexOf(so.id);
        if (i1 >= 0 && !K.drag) kGo(i1);
      }
    }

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
    function keyOf(m, so) {   // 什麼變了要整個重畫：雜誌、書架、幻彩卡要帶顏色（雲端問到封面色以後 so.c 會換）
      var k = m + '|' + so.id + '|' + (so.pic || '');
      if (m === 'mag') return k + '|' + sig(around(7, 0)) + '|' + qIds().indexOf(so.id);
      if (m === 'shelf') return k + '|' + sig(shelfList(so).all);
      if (m === 'holo') return k + '|' + sig([so]) + '|' + qIds().indexOf(so.id) + '/' + qIds().length;
      if (m === 'spine') return k + '|' + qIds().slice(0, 40).join(',');
      return k;
    }
    function render(force) {
      var m = mode(), so = hero();
      if (!m) return;
      if (G.on && (m !== 'glass' || !so)) gOff();
      if (K.on && (m !== 'crate' || !so)) kOff();
      if (!so) {   // 還沒有任何歌（App 裡只放網易雲的真歌，沒登入、沒搜尋前是空的）
        if (st.key !== m + '|empty') { st.key = m + '|empty'; root.className = 'mxs mx-' + m; root.innerHTML = '<div class="mx-empty"><b>' + esc(NAMES[m]) + '</b><span>從音樂首頁搜一首歌或打開歌單，這裡就會換上它的樣子</span></div>'; }
        return;
      }
      if (m === 'glass') { st.key = 'glass'; gRender(so, force); tick(); return; }
      if (m === 'crate') { st.key = 'crate'; kRender(so, force); tick(); return; }
      var key = keyOf(m, so);
      if (key !== st.key || force) {
        st.key = key;
        root.className = 'mxs mx-' + m;
        root.innerHTML = B[m](so);
        st.fit = m === 'carou';
      }
      tick();
    }
    function fitTitle() {   // 木馬的手寫歌名：放不下就把字縮小到剛好（最小 16px，再長才用…）
      var s = root.querySelector('.cr-ti span');
      if (!s) { st.fit = false; return; }
      var box = s.parentNode.clientWidth;
      if (!box) return;   // 播放器還沒排版好：下一輪再量
      st.fit = false;
      s.style.fontSize = '';
      var w = s.scrollWidth;
      if (w > box) s.style.fontSize = Math.max(16, Math.floor(34 * box / w * 10) / 10) + 'px';
    }
    function tick() {
      var so = cur(), on = playing(), m = mode(), lowp = lsGet('warmth.lowpower') === '1';
      // 減少動態：播放器設定或系統的減少動態。流暢優先只讓 CD 牆、玻璃跟以前一樣靜止；其他六種照樣動，只拿掉裝飾（.lt）
      var reduce = !!(inst.state.fx && inst.state.fx.reduce) || !!(mq && mq.matches) || (lowp && (m === 'spine' || m === 'glass'));
      root.classList.toggle('on', on);
      root.classList.toggle('rd', reduce);
      root.classList.toggle('lt', isLite());
      var t = root.querySelector('.mx-time');
      if (t) t.textContent = fmt(inst.state.pos || 0);
      var pl = root.querySelectorAll('.mx-pl');
      for (var i = 0; i < pl.length; i++) pl[i].textContent = root.classList.contains('mx-mag') ? (on ? 'PAUSE' : 'PLAY') : (on ? '暫停' : '播放');
      if (G.on) gLabel();
      if (K.on) kCap();
      if (st.fit) fitTitle();
      var pg = root.querySelector('.sh-pg');
      if (pg) pg.style.left = (so && so.d ? Math.min(100, (inst.state.pos || 0) / so.d * 100) : 0).toFixed(2) + '%';
    }
    function mount() {
      var h = document.getElementById('mxs');
      if (h && root.parentNode !== h) { h.appendChild(root); render(true); }
      return h;
    }
    var swiped = 0;
    root.addEventListener('click', function (e) {
      if (Date.now() - swiped < 400) return;   // 剛剛是拖曳翻唱片／滑玻璃，不算點
      var a = e.target.closest('[data-act]'), q = qIds();
      var id = e.target.closest('[data-id]');
      var rec = K.on ? e.target.closest('.ct-rec') : null;
      if (rec) {   // 唱片箱：點翻到的那張＝播（正在播的＝播放／暫停），點別張＝翻到那張
        var ki = +rec.getAttribute('data-k'), kid = K.ids[ki];
        if (ki !== K.shown) { kGo(ki); return; }
        if (cur() && kid === cur().id) inst.setState({ playing: !inst.state.playing }); else if (kid != null) inst.play(kid, q);
        render(); return;
      }
      if (a) {
        var act = a.getAttribute('data-act');
        if (act === 'toggle') { if (!cur()) { var h0 = hero(); if (h0) inst.play(h0.id, q); } else inst.setState({ playing: !inst.state.playing }); }
        else if (act === 'prev' && inst.prev) inst.prev();
        else if (act === 'next' && inst.next) inst.next();
        render(); return;
      }
      if (id) { inst.play(+id.getAttribute('data-id'), q); render(); }
    });

    // 唱片箱：上下拖曳翻唱片（箱子那一塊 touch-action: none，拖曳不會變成捲頁面）；放手時照速度多翻幾張，再用彈簧停在最近的那張
    root.addEventListener('pointerdown', function (e) {
      if (!K.on || mode() !== 'crate' || (e.pointerType === 'mouse' && e.button !== 0) || !e.target.closest('.ct-sc')) return;
      K.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, f0: K.f, moved: false, ly: e.clientY, lt: e.timeStamp, v: 0 };
      K.v = 0; K.t = K.f;
    });
    root.addEventListener('pointermove', function (e) {
      var d = K.drag;
      if (!K.on || !d || d.id !== e.pointerId) return;
      var dy = e.clientY - d.y, k = gScale() || 1;
      if (!d.moved) {
        if (Math.abs(dy) < 6 && Math.abs(e.clientX - d.x) < 6) return;
        d.moved = true;
        try { K.sc.setPointerCapture(e.pointerId); } catch (x) { /* 略過 */ }
        K.el.classList.add('drag');
      }
      var n = K.ids.length, f = d.f0 + dy / k / KU;
      if (f < 0) f = -0.5 * (1 - 1 / (1 - f * 1.4));   // 拉過頭有阻力
      else if (f > n - 1) f = n - 1 + 0.5 * (1 - 1 / (1 + (f - n + 1) * 1.4));
      var dt = Math.max(1, e.timeStamp - d.lt);
      d.v = 0.7 * d.v + 0.3 * ((e.clientY - d.ly) / k / KU) / (dt / 1000);
      d.ly = e.clientY; d.lt = e.timeStamp;
      K.f = f;
      kAnim();
    });
    function kEnd(e, cancel) {
      var d = K.drag;
      if (!d || d.id !== e.pointerId) return;
      K.drag = null;
      if (!d.moved) return;
      swiped = Date.now();
      K.el.classList.remove('drag');
      var v = cancel || e.timeStamp - d.lt > 120 ? 0 : clamp(d.v, -24, 24);   // 停住一下才放手＝沒有慣性
      K.v = v;
      kGo(K.f + v * 0.2);
    }
    root.addEventListener('pointerup', function (e) { if (K.on) kEnd(e, false); });
    root.addEventListener('pointercancel', function (e) { if (K.on) kEnd(e, true); });
    root.addEventListener('keydown', function (e) {   // 鍵盤：方向鍵翻唱片
      if (!K.on || !e.target.closest || !e.target.closest('.ct-sc')) return;
      var dir = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      kGo(K.shown + dir);
      setTimeout(function () { var c = K.recs[K.shown]; if (c && K.el.contains(document.activeElement)) c.el.focus({ preventScroll: true }); }, 30);
    });

    // 幻彩卡：手指／滑鼠移動時卡片傾斜，彩虹箔和反光跟著走（--px／--py：-0.5～0.5）
    function hoMove(e) {
      if (mode() !== 'holo' || root.classList.contains('rd')) return;
      var card = root.querySelector('.ho-card'); if (!card) return;
      var r = card.getBoundingClientRect(); if (!r.width) return;
      var x = clamp((e.clientX - r.left) / r.width - 0.5, -0.6, 0.6), y = clamp((e.clientY - r.top) / r.height - 0.5, -0.6, 0.6);
      card.style.transform = 'rotateY(' + (x * 26).toFixed(2) + 'deg) rotateX(' + (-y * 20).toFixed(2) + 'deg)';
      card.style.setProperty('--px', x.toFixed(3));
      card.style.setProperty('--py', y.toFixed(3));
      card.classList.add('tl');
    }
    function hoLeave() { var card = root.querySelector('.ho-card'); if (card) { card.style.transform = ''; card.style.setProperty('--px', '0'); card.style.setProperty('--py', '0'); card.classList.remove('tl'); } }
    root.addEventListener('pointermove', hoMove);
    root.addEventListener('pointerdown', hoMove);
    root.addEventListener('pointerleave', hoLeave);
    root.addEventListener('pointercancel', function () { if (mode() === 'holo') hoLeave(); });
    root.addEventListener('pointerup', function (e) { if (mode() === 'holo' && e.pointerType !== 'mouse') hoLeave(); });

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
    window.addEventListener('resize', function () { if (G.on && mode() === 'glass') render(true); if (mode() === 'carou') st.fit = true; });

    setInterval(function () { if (mount()) render(); }, 250);
    if (window.MutationObserver) new MutationObserver(function () { try { mount(); } catch (e) { /* 略過 */ } }).observe(document.body, { childList: true, subtree: true });
    mount();
  }

  function css() {
    if (document.getElementById('mxs-css')) return;
    var s = document.createElement('style');
    var horse = 'url("data:image/svg+xml;utf8,' + HORSE.replace(/#/g, '%23') + '")';
    s.id = 'mxs-css';
    s.textContent = [
      '.mxs{position:absolute;top:0;right:0;bottom:0;left:0;overflow:hidden;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}',
      '.mxs :where(button){font:inherit;border:0;padding:0;margin:0;background:none;color:inherit;cursor:pointer}',
      '.mxs [data-act],.mxs [data-id],.mxs [data-k]{cursor:pointer}',
      '.mxs.rd *,.mxs.rd *::before,.mxs.rd *::after{animation:none!important;transition:none!important}',
      '.mxs :where(p,h3,ol){margin:0}',

      // ---- 線稿 ----
      '.ln{position:absolute;left:14px;right:14px;top:4px;bottom:6px;border-radius:30px;background:radial-gradient(circle at 7px 7px,rgba(40,46,62,.11) 0 .8px,rgba(40,46,62,0) 1.3px) 0 0/14px 14px,linear-gradient(180deg,#FCFCFD,#EDEEF2 70%,#E1E2E7);box-shadow:inset 0 1px 0 #fff,inset 0 0 0 1px rgba(30,34,46,.07),0 20px 40px -18px rgba(0,0,0,.5);overflow:hidden}',
      '.ln-sc{position:absolute;left:0;right:0;top:0;height:262px;perspective:760px;perspective-origin:50% 30%}',
      '.ln-pl{position:absolute;left:50%;top:38px;width:214px;height:214px;margin-left:-107px;border-radius:30px;background:linear-gradient(145deg,#F7F8FA,#D8DAE0);box-shadow:inset 0 0 0 1.2px #A3A8B5,inset 0 0 0 8px #F2F3F6,inset 0 0 0 9px rgba(163,168,181,.6),inset 0 1px 0 rgba(255,255,255,.9),0 18px 30px -14px rgba(40,44,60,.45);transform:rotateZ(-14deg);transition:transform 1.4s cubic-bezier(.3,.9,.25,1)}',
      '.mxs.on .ln-pl{transform:translateY(18px) rotateX(58deg) rotateZ(-14deg) scale(1.08)}',
      '.ln-rec{position:absolute;left:22px;top:22px;width:170px;height:170px;border-radius:50%;background:repeating-radial-gradient(circle,#FFFFFF 0 3.2px,#2B2E36 3.4px 3.9px,#FFFFFF 4.1px 6px);box-shadow:0 0 0 1.5px #2B2E36,0 0 0 5px #fff,0 0 0 6px #9EA3AE,0 10px 18px -6px rgba(0,0,0,.35);animation:mxspin 3.2s linear infinite;animation-play-state:paused}',
      '.mxs.on .ln-rec{animation-play-state:running}',
      '.ln-lab{position:absolute;left:50%;top:50%;width:64px;height:64px;margin:-32px 0 0 -32px;border-radius:50%;overflow:hidden;background:#EEF2FA;box-shadow:0 0 0 1.5px #2B2E36,0 0 0 4.5px #fff,0 0 0 5.5px rgba(43,46,54,.55)}',
      '.ln-lab i{position:absolute;top:0;right:0;bottom:0;left:0;-webkit-filter:grayscale(1) contrast(1.5) brightness(1.08) sepia(.5) hue-rotate(184deg) saturate(1.9);filter:grayscale(1) contrast(1.5) brightness(1.08) sepia(.5) hue-rotate(184deg) saturate(1.9)}',
      '.ln-lab::after{content:"";position:absolute;left:50%;top:50%;width:7px;height:7px;margin:-3.5px 0 0 -3.5px;border-radius:50%;background:#F4F5F8;box-shadow:0 0 0 1.5px #2B2E36}',
      '.ln-rip{position:absolute;left:50%;top:50%;width:64px;height:64px;margin:-32px 0 0 -32px;border-radius:50%;border:1.2px solid rgba(62,111,216,.55);box-sizing:border-box;opacity:0}',
      '.mxs.on .ln-rip{animation:lnrip 2.6s ease-out infinite}.mxs.on .ln-rip.r2{animation-delay:-1.3s}',
      '@keyframes lnrip{0%{opacity:.9;transform:scale(1)}100%{opacity:0;transform:scale(2.8)}}',
      '.ln-arm{position:absolute;right:-8px;top:-8px;width:80px;height:120px;transform-origin:62px 12px;transform:rotate(-24deg);transition:transform 1s cubic-bezier(.3,1.3,.5,1)}',
      '.mxs.on .ln-arm{transform:rotate(2deg)}',
      // 音符／五線譜那一層：框住唱片傾斜後的橢圓（量過：中心在 .ln 的 167px 高、寬 190、高 122）；暫停時整層淡掉、動畫也停
      '.ln-fx{position:absolute;left:50%;top:106px;width:190px;height:122px;margin-left:-95px;pointer-events:none;opacity:0;transition:opacity .45s ease}',
      '.mxs.on .ln-fx{opacity:1;transition:opacity .7s ease .6s}',
      '.ln-n{position:absolute;width:0;height:0;opacity:0;animation:lnu0 3.4s cubic-bezier(.3,.55,.4,1) infinite;animation-play-state:paused}',
      '.ln-n.v1{animation-name:lnu1}.ln-n.v2{animation-name:lnu2}',
      '.mxs.on .ln-n{animation-play-state:running}',
      '.ln-n b{position:absolute;left:-.5em;bottom:-.15em;width:1em;text-align:center;font:400 1em/1 "Apple Symbols","Segoe UI Symbol","Noto Music","Noto Sans Symbols 2","Noto Sans Symbols",serif;color:#1B1E26;text-shadow:0 0 3px #fff,0 0 1px #fff}',
      '.ln-n.bl b{color:#3E6FD8}',
      '@keyframes lnu0{0%{opacity:0;transform:translate3d(0,0,0) scale(.3)}12%{opacity:1}70%{opacity:.95}100%{opacity:0;transform:translate3d(16px,-112px,0) scale(1.05) rotate(16deg)}}',
      '@keyframes lnu1{0%{opacity:0;transform:translate3d(0,0,0) scale(.3)}12%{opacity:1}50%{transform:translate3d(-13px,-56px,0) scale(.9) rotate(-10deg)}75%{opacity:.9}100%{opacity:0;transform:translate3d(5px,-120px,0) scale(1.1) rotate(6deg)}}',
      '@keyframes lnu2{0%{opacity:0;transform:translate3d(0,0,0) scale(.3)}12%{opacity:1}45%{transform:translate3d(11px,-48px,0) scale(.85) rotate(12deg)}75%{opacity:.9}100%{opacity:0;transform:translate3d(-15px,-106px,0) scale(1) rotate(-12deg)}}',
      '.ln-rb{position:absolute;width:40px;height:120px;margin:-116px 0 0 -20px;transform-origin:50% 100%;color:rgba(27,30,38,.62)}',
      '.ln-rb.bl{color:rgba(62,111,216,.7)}',
      '.ln-rw{position:absolute;top:0;right:0;bottom:0;left:0;overflow:hidden;transform-origin:50% 100%;-webkit-mask-image:linear-gradient(0deg,transparent,#000 22%,#000 50%,transparent 96%);mask-image:linear-gradient(0deg,transparent,#000 22%,#000 50%,transparent 96%);animation:lnsw 4.4s ease-in-out infinite alternate;animation-play-state:paused}',
      '.ln-rw svg{position:absolute;left:0;top:0;display:block;animation:lnfl 3s linear infinite;animation-play-state:inherit}',
      '.mxs.on .ln-rw{animation-play-state:running}',
      '@keyframes lnfl{from{transform:translate3d(0,0,0)}to{transform:translate3d(0,-60px,0)}}',
      '@keyframes lnsw{from{transform:skewX(-7deg)}to{transform:skewX(7deg)}}',
      '.mxs.lt .ln-rw{-webkit-mask-image:none;mask-image:none;opacity:.7}',
      '.ln-time{position:absolute;left:0;right:0;top:268px;text-align:center;font:600 11px/1 ui-monospace,Menlo,monospace;letter-spacing:.12em;color:#80848F}',
      '.ln-ti{position:absolute;left:24px;right:24px;top:286px;text-align:center;font:italic 700 17px/1.3 Georgia,"Times New Roman",serif;color:#1B1E26;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',

      // ---- 木馬 ----
      '.cr{position:absolute;left:10px;right:10px;top:2px;bottom:4px;border-radius:30px;overflow:hidden;background:radial-gradient(60% 46% at 50% 30%,rgba(255,196,150,.3),rgba(255,196,150,0)),radial-gradient(90% 70% at 50% 40%,#D43A7E,#A0185A 58%,#6C0C3E);box-shadow:inset 0 0 0 1px rgba(255,220,200,.12),0 22px 40px -18px rgba(70,0,30,.7)}',
      '.cr-spk i{position:absolute;width:3px;height:3px;border-radius:50%;background:#FFE9B0;box-shadow:0 0 6px 1px rgba(255,214,120,.75);opacity:0;animation:crtw 2.4s ease-in-out infinite;animation-play-state:paused}',
      '.mxs.on .cr-spk i{animation-play-state:running}',
      '@keyframes crtw{0%,100%{opacity:0;transform:scale(.4)}50%{opacity:1;transform:scale(1)}}',
      '.cr-sc{position:absolute;left:0;right:0;top:0;height:270px;perspective:860px;perspective-origin:50% 10%}',
      '.cr-base{position:absolute;left:50%;top:80px;width:290px;height:196px;margin-left:-145px;border-radius:22px;background:linear-gradient(160deg,#FFF8EB,#F1E1C2);box-shadow:inset 0 0 0 1.5px rgba(214,170,90,.6),inset 0 0 0 6px #FFF8EB,inset 0 0 0 7px rgba(214,170,90,.4),0 11px 0 #D8C097,0 12px 0 #BFA273,0 30px 34px rgba(60,0,20,.5);transform-style:preserve-3d;transform:rotateX(56deg)}',
      '.cr-rec{position:absolute;left:26px;top:14px;width:168px;height:168px;border-radius:50%;background:radial-gradient(circle,rgba(0,0,0,0) 0 31%,rgba(255,255,255,.07) 31.5% 32%,rgba(0,0,0,0) 32.5%),repeating-radial-gradient(circle,#131317 0 1.6px,#1F1F26 1.9px 3px);box-shadow:0 0 0 2px #2A2A31,0 0 0 3px rgba(214,170,90,.5),0 5px 10px rgba(60,20,0,.35);animation:mxspin 3s linear infinite;animation-play-state:paused}',
      '.mxs.on .cr-rec{animation-play-state:running}',
      '.cr-lab{position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;box-shadow:0 0 0 2px #E9BE5C,0 0 0 4px #FFF1C8}',
      '.cr-lab::after{content:"";position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:#F4E6C8;box-shadow:0 0 0 1px #8A6A2A}',
      '.cr-shn{position:absolute;left:26px;top:14px;width:168px;height:168px;border-radius:50%;pointer-events:none;background:conic-gradient(from 210deg,rgba(255,255,255,0),rgba(255,236,210,.16) 7%,rgba(255,255,255,0) 15%,rgba(255,255,255,0) 50%,rgba(255,236,210,.12) 57%,rgba(255,255,255,0) 65%);-webkit-mask:radial-gradient(circle,transparent 0 33%,#000 34%);mask:radial-gradient(circle,transparent 0 33%,#000 34%)}',
      '.cr-arm b{position:absolute;right:24px;top:16px;width:24px;height:24px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#FFFDF5,#E9D7B0 60%,#C7AD7C);box-shadow:0 3px 0 #BFA273,inset 0 0 0 2px rgba(214,170,90,.6)}',
      '.cr-arm i{position:absolute;right:33px;top:27px;width:6px;height:106px;border-radius:3px;background:linear-gradient(90deg,#D9B96A,#FFF6D8 45%,#C9A24F);transform-origin:50% 0;transform:rotate(16deg);transition:transform 1s cubic-bezier(.3,1.2,.4,1)}',
      '.cr-arm i::after{content:"";position:absolute;left:-4px;bottom:-6px;width:14px;height:12px;border-radius:3px;background:linear-gradient(#F6E7C2,#CDAE6C)}',
      '.mxs.on .cr-arm i{transform:rotate(33deg)}',
      // 旋轉木馬：.cr-ride 框住唱片正中間（120×120），收起來時縮成一點、隱藏；播放時升起來
      '.cr-ride{position:absolute;left:50px;top:38px;width:120px;height:120px;transform-style:preserve-3d;transform:scale3d(.06,.06,.06);visibility:hidden;transition:transform .8s cubic-bezier(.5,0,.75,0),visibility 0s .8s}',
      '.mxs.on .cr-ride{transform:scale3d(1.1,1.1,1.1);visibility:visible;transition:transform 1.5s cubic-bezier(.3,1.25,.4,1),visibility 0s}',
      '.cr-rot{position:absolute;top:0;right:0;bottom:0;left:0;transform-style:preserve-3d;animation:crrot 14s linear infinite;animation-play-state:paused}',
      '.mxs.on .cr-rot{animation-play-state:running}',
      '@keyframes crrot{from{transform:rotateZ(0deg)}to{transform:rotateZ(-360deg)}}',
      '.cr-rot>*,.cr-ride>b{position:absolute;left:50%;top:50%;display:block;transform-origin:50% 100%}',
      '.cr-fl{width:128px;height:128px;margin:-64px 0 0 -64px;border-radius:50%;transform-origin:50% 50%!important;transform:translateZ(3px);background:radial-gradient(circle,rgba(0,0,0,0) 0 23%,#E9BE5C 23.5% 25.5%,rgba(0,0,0,0) 26%),repeating-conic-gradient(from 0deg,#7E1440 0 22.5deg,#9B2352 22.5deg 45deg);-webkit-mask:radial-gradient(circle,transparent 0 23%,#000 23.5%);mask:radial-gradient(circle,transparent 0 23%,#000 23.5%);box-shadow:0 0 0 2.5px #E2B44E,0 0 0 4.5px #FFF1C6,0 0 0 5.5px rgba(160,110,30,.5)}',
      '.cr-st{width:44px;margin-left:-22px}',
      '.cr-pole{position:absolute;left:50%;top:0;bottom:0;width:3px;margin-left:-1.5px;border-radius:2px;background:repeating-linear-gradient(160deg,#FFF3C8 0 3px,#D9A441 3px 6px)}',
      '.cr-hs{position:absolute;left:-3px;right:-3px;bottom:18px;height:36px;background:' + horse + ' 50% 100%/contain no-repeat;animation:crbob 2.4s ease-in-out infinite;animation-play-state:paused}',
      '.cr-hs.up{animation-delay:-1.2s}',
      '.mxs.on .cr-hs{animation-play-state:running}',
      '@keyframes crbob{0%,100%{transform:translate3d(0,0,0)}50%{transform:translate3d(0,-20px,0)}}',
      '.cr-vl{height:14px;margin-top:-14px;background:linear-gradient(#E9BE5C,#E9BE5C) 0 0/100% 2px no-repeat,radial-gradient(circle,#FFF8D6 0 1.3px,rgba(255,240,190,.55) 1.9px,rgba(255,240,190,0) 2.6px) 3px 4px/8.6px 6px repeat-x,repeating-linear-gradient(90deg,#FBEAD2 0 6.5px,#E04F86 6.5px 13px)}',
      '.cr-vl::after{content:"";position:absolute;left:0;right:0;top:100%;height:5px;background:radial-gradient(circle at 50% 0,#E9BE5C 0 3px,rgba(233,190,92,0) 3.4px) 0 0/6.5px 5px repeat-x}',
      '.cr-rf{-webkit-clip-path:polygon(0 100%,100% 100%,50% 0);clip-path:polygon(0 100%,100% 100%,50% 0);background:linear-gradient(0deg,#F7E3C6,#FFF6E6)}',
      '.cr-rf.b{background:linear-gradient(0deg,#C93C72,#EC6C9C)}',
      '.cr-col{width:16px;margin-left:-8px;transform:rotateX(-90deg);background:repeating-linear-gradient(180deg,rgba(255,255,255,0) 0 9px,rgba(255,255,255,.4) 9px 10px),linear-gradient(90deg,#9C6F1F,#E7BE5E 25%,#FFF3C6 45%,#E7BE5E 65%,#9C6F1F)}',
      '.cr-fin{width:14px;height:26px;margin:-26px 0 0 -7px;background:radial-gradient(circle at 40% 35%,#FFF6C8,#E2B14A 55%,#9A6A18) 50% 100%/12px 12px no-repeat,linear-gradient(#E9BE5C,#E9BE5C) 50% 0/1.6px 16px no-repeat}',
      '.cr-fin::after{content:"";position:absolute;left:8px;top:0;width:12px;height:8px;background:#E2457E;-webkit-clip-path:polygon(0 0,100% 50%,0 100%);clip-path:polygon(0 0,100% 50%,0 100%)}',
      // 手寫歌名：基本樣子是看得見的，clip-path 只在動畫裡（減少動態時直接顯示整句）；左右多留空間給花體字的尾巴
      '.cr-ti{position:absolute;left:14px;right:14px;top:268px;height:58px;display:flex;align-items:center;justify-content:center;pointer-events:none}',
      '.cr-ti span{display:block;max-width:100%;padding:0 10px;box-sizing:border-box;font:400 34px/1.5 "Snell Roundhand","Segoe Script","Brush Script MT",cursive;color:#FFEAF3;text-shadow:0 2px 12px rgba(120,0,50,.5);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;animation:crwr 2.8s cubic-bezier(.45,.1,.35,1) .35s both}',
      '@keyframes crwr{from{-webkit-clip-path:inset(-30% 100% -30% 0);clip-path:inset(-30% 100% -30% 0)}to{-webkit-clip-path:inset(-30% -5% -30% -5%);clip-path:inset(-30% -5% -30% -5%)}}',

      // ---- 幻彩卡 ----
      '.ho{position:absolute;left:10px;right:10px;top:0;bottom:4px;border-radius:30px;overflow:hidden;background:radial-gradient(55% 45% at 10% 6%,var(--h1),rgba(255,255,255,0)),radial-gradient(60% 50% at 94% 92%,var(--h2),rgba(255,255,255,0)),linear-gradient(160deg,#F7F4FF,#FDF0F7 45%,#EEF6FF);touch-action:none}',
      '.ho-ln{position:absolute;left:-20%;top:50%;width:140%;height:120px;border-top:1.5px solid rgba(255,255,255,.9);border-radius:50%;transform:rotate(-12deg)}',
      '.ho-sk{position:absolute;font-style:normal;line-height:1;color:#fff;text-shadow:0 0 6px rgba(190,160,255,.9);opacity:0;animation:hotw 2.6s ease-in-out infinite;animation-play-state:paused}',
      '.mxs.on .ho-sk{animation-play-state:running}',
      '@keyframes hotw{0%,100%{opacity:0;transform:scale(.4) rotate(0)}50%{opacity:.95;transform:scale(1) rotate(45deg)}}',
      '.ho-fl{position:absolute;left:50%;top:13px;width:216px;height:304px;margin-left:-108px;perspective:900px}',
      '.mxs.on .ho-fl{animation:hofl 5s ease-in-out infinite}',
      '@keyframes hofl{0%,100%{transform:translate3d(0,0,0)}50%{transform:translate3d(0,-5px,0)}}',
      '.ho-card{position:absolute;top:0;right:0;bottom:0;left:0;border-radius:15px;padding:7px;box-sizing:border-box;background:linear-gradient(135deg,#FBF8FF,#CFC6E8 22%,#FFFFFF 40%,#C3D7F3 60%,#F6E8D2 80%,#D6CCEE);box-shadow:inset 0 1px 0 rgba(255,255,255,.95),0 0 0 1px rgba(120,110,170,.28),0 26px 40px -18px rgba(70,50,130,.55),0 6px 14px -6px rgba(70,50,130,.3);transition:transform .5s cubic-bezier(.2,.8,.2,1);--px:0;--py:0}',
      '.ho-card.tl{transition:transform .12s linear}',
      '.ho-in{position:relative;height:100%;border-radius:9px;padding:8px 9px 0;box-sizing:border-box;background:linear-gradient(170deg,var(--h1),#FFFFFF 42%,var(--h2));box-shadow:inset 0 0 0 1px rgba(170,140,80,.4);overflow:hidden}',
      '.ho-hd{display:flex;align-items:center;gap:6px;height:18px}',
      '.ho-hd b{flex:1;min-width:0;font:800 14px/1.1 -apple-system,"Helvetica Neue","PingFang TC",sans-serif;color:#16171F;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ho-rr{flex:none;padding:3px 6px;border-radius:6px;font:900 8.5px/1 -apple-system,"Helvetica Neue",sans-serif;letter-spacing:.1em;color:#5A4510;background:linear-gradient(135deg,#FFF6CE,#E6BE58 50%,#FFF0B6);box-shadow:inset 0 0 0 .5px rgba(120,90,20,.5)}',
      '.ho-win{position:relative;margin-top:6px;height:140px;border-radius:3px;overflow:hidden;isolation:isolate;box-shadow:0 0 0 2px #D8B65F,0 0 0 3px rgba(255,255,255,.85),0 2px 6px 3px rgba(120,90,40,.18)}',
      '.ho-art{position:absolute;top:0;right:0;bottom:0;left:0}',
      '.ho-foil{position:absolute;left:-60%;top:-60%;width:220%;height:220%;mix-blend-mode:color-dodge;opacity:.42;pointer-events:none;transform:translate3d(calc(var(--px) * -36%),calc(var(--py) * -36%),0);transition:transform .5s cubic-bezier(.2,.8,.2,1)}',
      '.ho-card.tl .ho-foil,.ho-card.tl .ho-glare{transition:transform .12s linear}',
      '.ho-foil i{position:absolute;top:0;right:0;bottom:0;left:0;background:repeating-linear-gradient(118deg,#FF7EC8 0%,#FFE07A 4%,#7CFFC4 8%,#76D4FF 12%,#B98CFF 16%,#FF7EC8 20%);animation:hofo 7s ease-in-out infinite alternate;animation-play-state:paused}',
      '.mxs.on .ho-foil i{animation-play-state:running}',
      '@keyframes hofo{from{transform:translate3d(-7%,-3%,0)}to{transform:translate3d(7%,3%,0)}}',
      '.ho-glit{position:absolute;top:0;right:0;bottom:0;left:0;pointer-events:none;mix-blend-mode:screen;opacity:.6;animation:hogl 3.2s ease-in-out infinite;animation-play-state:paused}',
      '.mxs.on .ho-glit{animation-play-state:running}',
      '@keyframes hogl{0%,100%{opacity:.2}50%{opacity:.85}}',
      '.ho-glare{position:absolute;left:-50%;top:-50%;width:200%;height:200%;pointer-events:none;background:radial-gradient(closest-side,rgba(255,255,255,.6),rgba(255,255,255,0) 55%);mix-blend-mode:soft-light;transform:translate3d(calc(var(--px) * 60% - 14%),calc(var(--py) * 60% - 18%),0);transition:transform .5s cubic-bezier(.2,.8,.2,1)}',
      '.ho-edge{position:absolute;top:0;right:0;bottom:0;left:0;border-radius:inherit;pointer-events:none;padding:7px;background:linear-gradient(125deg,rgba(255,126,200,.5),rgba(255,224,122,.45) 20%,rgba(124,255,196,.45) 40%,rgba(118,212,255,.5) 60%,rgba(185,140,255,.5) 80%,rgba(255,126,200,.5));mix-blend-mode:soft-light;-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude}',
      '.ho-cdw{position:absolute;right:13px;top:126px;width:80px;height:80px}',
      '.ho-acr{position:absolute;left:-7px;top:-7px;right:-7px;bottom:-7px;border-radius:50%;background:radial-gradient(circle at 32% 26%,rgba(255,255,255,.95),rgba(255,255,255,.45) 38%,rgba(225,232,250,.55));box-shadow:inset 0 0 0 1px rgba(255,255,255,.95),inset 0 -3px 6px rgba(150,160,210,.35),0 10px 18px -8px rgba(60,40,120,.5)}',
      '.ho-cd{position:absolute;top:0;right:0;bottom:0;left:0;border-radius:50%;overflow:hidden;box-shadow:0 0 0 1px rgba(255,255,255,.95),0 3px 8px rgba(40,30,80,.35);animation:mxspin 4s linear infinite;animation-play-state:paused}',
      '.mxs.on .ho-cd{animation-play-state:running}',
      '.ho-cd i{position:absolute;top:0;right:0;bottom:0;left:0}',
      '.ho-cds{position:absolute;top:0;right:0;bottom:0;left:0;border-radius:50%;pointer-events:none;background:conic-gradient(from 30deg,rgba(255,126,200,.55),rgba(255,224,122,.5),rgba(124,255,196,.5),rgba(118,212,255,.55),rgba(185,140,255,.55),rgba(255,126,200,.55));mix-blend-mode:color-dodge;opacity:.55;-webkit-mask:radial-gradient(circle,transparent 0 24%,#000 25% 40%,transparent 41% 56%,#000 57% 70%,transparent 71%);mask:radial-gradient(circle,transparent 0 24%,#000 25% 40%,transparent 41% 56%,#000 57% 70%,transparent 71%)}',
      '.ho-hub{position:absolute;left:50%;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:radial-gradient(circle,#E4E8F2 0 3.5px,rgba(255,255,255,.75) 4px 10px,rgba(255,255,255,.95) 10.5px);box-shadow:0 0 0 1px rgba(150,160,190,.5)}',
      '.ho-arm{position:absolute;right:-4px;top:-12px;width:30px;height:46px;transform-origin:31px 7px;transform:rotate(-26deg);transition:transform .9s cubic-bezier(.3,1.2,.4,1)}',
      '.mxs.on .ho-arm{transform:rotate(2deg)}',
      '.ho-ty{margin-top:10px;padding-right:86px;font-size:11px;line-height:16px;color:#3A3D4A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-bottom:1px solid rgba(170,140,80,.35)}',
      '.ho-ty b{font-weight:700}',
      '.ho-ab{margin-top:5px;padding-right:86px;font:italic 500 10.5px/1.45 Georgia,"Songti TC",serif;color:#555A6A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ho-ab small{font:600 9.5px/1.4 -apple-system,"Helvetica Neue",sans-serif;font-style:normal;letter-spacing:.04em;color:#8C7A4A}',
      '.ho-go{margin-top:7px;display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 11px;border-radius:12px;font-size:11.5px;font-weight:800;color:#fff;background:linear-gradient(135deg,#2A2D3A,#4A4E62);box-shadow:0 4px 10px -4px rgba(30,30,60,.5),inset 0 1px 0 rgba(255,255,255,.2)}',
      '.ho-ft{position:absolute;left:9px;right:9px;bottom:6px;display:flex;justify-content:space-between;font:700 8px/1 ui-monospace,Menlo,monospace;letter-spacing:.06em;color:#7E7660}',

      // ---- 雜誌 ----（顏色全部是 B.mag 算好放在 --pg／--ink／--ac／--hd／--pp／--pn／--dv 的封面色）
      '.mg{position:absolute;left:10px;right:10px;top:0;bottom:4px;border-radius:24px;overflow:hidden;background:var(--pg);color:var(--ink);box-shadow:0 22px 40px -18px rgba(0,0,0,.6);transition:background-color .6s}',
      '.mg::before{content:"";position:absolute;top:0;right:0;bottom:0;left:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.025) 0 1px,transparent 1px 3px);pointer-events:none}',
      '.mg.mg-dark::before{background:repeating-linear-gradient(0deg,rgba(255,255,255,.025) 0 1px,transparent 1px 3px)}',
      '.mg-dot{position:absolute;left:-20px;bottom:-30px;width:150px;height:110px;background:radial-gradient(circle,var(--ac) 0 1.6px,transparent 2px) 0 0/8px 8px;opacity:.28;-webkit-mask:radial-gradient(closest-side,#000,transparent);mask:radial-gradient(closest-side,#000,transparent);pointer-events:none}',
      '.mg-k{position:absolute;left:16px;top:14px;font:900 13px/1 "Arial Black","Helvetica Neue",sans-serif;letter-spacing:.08em}.mg-k small{margin-left:8px;font-size:9px;font-weight:700;opacity:.6}',
      '.mg-n{position:absolute;left:14px;top:36px;width:190px;color:var(--hd);font-family:"Arial Black","Helvetica Neue",Impact,sans-serif;font-weight:900;line-height:.95;letter-spacing:-.02em;text-transform:uppercase;transform:rotate(-6deg);transform-origin:0 0;overflow-wrap:anywhere;max-height:2.1em;overflow:hidden}',
      '.mg-br{position:absolute;left:20px;top:112px;width:150px;height:38px;transform:rotate(-6deg)}',
      '.mg-ph{position:absolute;left:18px;top:142px;width:156px;height:156px;padding:7px;box-sizing:border-box;background:var(--pp);transform:rotate(4deg);box-shadow:0 10px 18px rgba(0,0,0,.28);-webkit-clip-path:polygon(0 3%,6% 0,14% 2%,22% 0,31% 3%,40% 0,50% 2%,59% 0,68% 3%,77% 0,86% 2%,94% 0,100% 3%,98% 12%,100% 22%,97% 32%,100% 42%,98% 52%,100% 62%,97% 72%,100% 82%,98% 92%,100% 98%,92% 100%,83% 97%,74% 100%,64% 98%,54% 100%,44% 97%,34% 100%,24% 98%,14% 100%,5% 97%,0 100%,2% 90%,0 80%,3% 70%,0 60%,2% 50%,0 40%,3% 30%,0 20%,2% 10%);clip-path:polygon(0 3%,6% 0,14% 2%,22% 0,31% 3%,40% 0,50% 2%,59% 0,68% 3%,77% 0,86% 2%,94% 0,100% 3%,98% 12%,100% 22%,97% 32%,100% 42%,98% 52%,100% 62%,97% 72%,100% 82%,98% 92%,100% 98%,92% 100%,83% 97%,74% 100%,64% 98%,54% 100%,44% 97%,34% 100%,24% 98%,14% 100%,5% 97%,0 100%,2% 90%,0 80%,3% 70%,0 60%,2% 50%,0 40%,3% 30%,0 20%,2% 10%)}',
      '.mg-ph span{display:block;width:100%;height:100%}',
      '.mxs.on .mg-ph{animation:mgbob 3.6s ease-in-out infinite}@keyframes mgbob{0%,100%{transform:rotate(4deg)}50%{transform:rotate(2.5deg) translateY(-3px)}}',
      '.mg-play{position:absolute;left:120px;top:282px;padding:6px 12px;background:var(--ink);color:var(--pg);font:900 11px/1 "Arial Black",sans-serif;letter-spacing:.14em;box-shadow:3px 3px 0 var(--ac)}',
      '.mg-al{position:absolute;left:18px;bottom:9px;width:98px;font-size:9.5px;font-weight:700;line-height:1.3;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.mg-al i{display:block;width:44px;height:9px;margin-bottom:3px;background:repeating-linear-gradient(90deg,var(--ink) 0 1px,transparent 1px 2px,var(--ink) 2px 4px,transparent 4px 5px,var(--ink) 5px 6px,transparent 6px 8px);opacity:.8}',
      '.mg-tr{position:absolute;right:0;top:0;bottom:0;width:168px;padding:16px 12px 10px 14px;box-sizing:border-box;list-style:none;background:var(--pn);box-shadow:inset 1px 0 0 var(--dv)}',
      '.mg-th{display:block!important;padding:0 0 8px!important;margin-bottom:2px;border-bottom:2px solid var(--ink)!important;font:900 10px/1 "Arial Black",sans-serif;letter-spacing:.24em;cursor:default!important}',
      '.mg-tr li{display:flex;align-items:baseline;gap:7px;padding:7px 0;border-bottom:1px solid var(--dv);font-size:11px;cursor:pointer}',
      '.mg-tr li i{font-style:normal;font-weight:900;font-size:10px;opacity:.55}.mg-tr li b{flex:1;min-width:0;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mg-tr li em{font-style:normal;font-size:9.5px;opacity:.6}',
      '.mg-tr li.on b{text-decoration:underline;text-decoration-color:var(--ac);text-decoration-thickness:2px;text-underline-offset:3px}.mg-tr li.on i{opacity:1;color:var(--hd)}',

      // ---- 書架 ----
      '.sh{position:absolute;left:10px;right:10px;top:0;bottom:4px;border-radius:26px;overflow:hidden;background:radial-gradient(70% 58% at 50% 8%,rgba(255,248,232,.95),rgba(255,248,232,0) 72%),linear-gradient(180deg,var(--wl,#E6DCCD),#CBBDA9 74%,#BCAC95);box-shadow:0 22px 40px -18px rgba(0,0,0,.55)}',
      '.sh::before{content:"";position:absolute;left:0;right:0;top:226px;bottom:0;background:linear-gradient(180deg,rgba(60,36,16,.2),rgba(60,36,16,.06) 30%,rgba(255,255,255,.08))}',
      '.sh-row{position:absolute;left:0;right:0;top:30px;height:184px;display:flex;align-items:flex-end;justify-content:center;gap:2px}',
      '.sh-row::after{content:"";position:absolute;left:0;right:0;bottom:0;height:22px;background:linear-gradient(0deg,rgba(40,22,8,.22),rgba(40,22,8,0));pointer-events:none}',
      '.sh-sp{position:relative;flex:none;border-radius:2px 2px 1px 1px;overflow:hidden;box-shadow:2px 0 5px -1px rgba(40,22,8,.35),-1px 0 0 rgba(0,0,0,.12);transition:transform .25s;z-index:1}',
      '.sh-sp:active{transform:translateY(-6px)}',
      '.sh-sp.lean{transform:rotate(8deg);transform-origin:0 100%;margin-right:16px}',
      '.sh-sp.lean:active{transform:rotate(8deg) translateY(-6px)}',
      '.sh-sp i{position:absolute;top:0;right:0;bottom:0;left:0}',
      '.sh-sp::before{content:"";position:absolute;top:0;right:0;bottom:0;left:0;z-index:2;background:linear-gradient(90deg,rgba(0,0,0,.34),rgba(255,255,255,.22) 22%,rgba(255,255,255,.04) 45%,rgba(0,0,0,.08) 70%,rgba(0,0,0,.4)),linear-gradient(180deg,rgba(255,250,235,.16),rgba(0,0,0,0) 30%,rgba(0,0,0,.18))}',
      '.sh-sp::after{content:"";position:absolute;left:0;right:0;top:8px;bottom:8px;z-index:2;border-top:2px solid rgba(233,196,110,.85);border-bottom:2px solid rgba(233,196,110,.85);pointer-events:none}',
      '.sh-sp span{position:absolute;left:2px;right:2px;top:20%;bottom:20%;z-index:1;display:flex;align-items:center;justify-content:center;padding:5px 0;box-sizing:border-box;border-radius:1px;background:var(--pc);writing-mode:vertical-rl;font-size:9.5px;font-weight:700;line-height:1;color:var(--pt);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.sh-fo{position:relative;flex:none;width:54px;height:80px;margin:0 3px;z-index:2;transition:transform .25s}',
      '.sh-fo.l{margin-right:-5px;transform:perspective(320px) rotateY(26deg);transform-origin:0 100%}.sh-fo.r{margin-left:-5px;transform:perspective(320px) rotateY(-26deg);transform-origin:100% 100%}',
      '.sh-fo:active{translate:0 -5px}',
      '.sh-fc{position:absolute;top:0;right:0;bottom:0;left:0;border-radius:2px 4px 4px 2px;padding:4px 4px 0;box-sizing:border-box;background:linear-gradient(90deg,rgba(0,0,0,.28),rgba(255,255,255,.12) 6%,rgba(0,0,0,0) 12%),var(--bc);box-shadow:3px 1px 0 -1px #F3ECDF,5px 2px 0 -1px #D9CFBF,8px 6px 10px -4px rgba(40,22,8,.45);text-align:center;overflow:hidden}',
      '.sh-fo.r .sh-fc{box-shadow:-3px 1px 0 -1px #F3ECDF,-5px 2px 0 -1px #D9CFBF,-8px 6px 10px -4px rgba(40,22,8,.45)}',
      '.sh-fc i{display:block;width:46px;height:46px;border-radius:1px;box-shadow:0 0 0 .5px rgba(255,255,255,.25)}',
      '.sh-fc b{display:block;margin-top:4px;font:700 8px/1.15 Georgia,"Songti TC",serif;color:var(--bt);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.sh-fc small{display:block;margin-top:2px;font-size:6.5px;line-height:1.1;color:var(--bt);opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.sh-cur{position:relative;flex:none;width:114px;height:114px;margin:0 6px 0 5px;z-index:1}',
      '.sh-box{position:absolute;left:0;top:0;width:114px;height:114px;border-radius:2px;box-shadow:0 14px 18px -8px rgba(40,22,8,.5),3px 0 6px rgba(40,22,8,.25)}',
      '.sh-box b{position:absolute;top:0;right:0;bottom:0;left:0;background:linear-gradient(125deg,rgba(255,255,255,.3),rgba(255,255,255,0) 38%),linear-gradient(0deg,rgba(0,0,0,.12),rgba(0,0,0,0) 30%);box-shadow:inset 0 0 0 1px rgba(255,255,255,.2),inset 0 3px 0 rgba(0,0,0,.18)}',
      '.sh-vin{position:absolute;left:7px;top:6px;width:100px;height:100px;border-radius:50%;background:radial-gradient(circle,rgba(0,0,0,0) 0 30%,rgba(255,255,255,.08) 30.5% 31%,rgba(0,0,0,0) 31.5%),repeating-radial-gradient(circle,#17171B 0 1.5px,#25252C 1.8px 3px);box-shadow:0 0 0 1px #0C0C0E;transition:transform 1s cubic-bezier(.3,1,.3,1)}',
      '.sh-vin i{position:absolute;left:50%;top:50%;width:38px;height:38px;margin:-19px 0 0 -19px;border-radius:50%;box-shadow:0 0 0 2px #111}',
      '.sh-vin::after{content:"";position:absolute;left:50%;top:50%;width:5px;height:5px;margin:-2.5px 0 0 -2.5px;border-radius:50%;background:#EDE6DA}',
      '.mxs.on .sh-vin{transform:translateY(-50px);animation:shspin 3.2s linear infinite}@keyframes shspin{from{transform:translateY(-50px) rotate(0)}to{transform:translateY(-50px) rotate(360deg)}}',
      '.sh-plank{position:absolute;left:0;right:0;top:214px;height:18px;background:repeating-linear-gradient(90deg,rgba(255,236,200,.08) 0 1px,rgba(0,0,0,0) 1px 9px,rgba(90,50,20,.1) 9px 10px,rgba(0,0,0,0) 10px 17px),linear-gradient(180deg,#E9C597 0,#D2A170 3px,#B9864F 5px,#9E6C3C 13px,#7E532D);box-shadow:0 1px 0 rgba(255,240,215,.6) inset,0 12px 18px -8px rgba(50,26,8,.55)}',
      '.sh-cap{position:absolute;left:0;right:0;top:240px;text-align:center}.sh-cap b{display:block;font-size:14px;color:#2A1E14;padding:0 24px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sh-cap small{display:block;margin-top:2px;font-size:11px;color:#6E5D4C}',
      '.sh-tl{position:absolute;left:14px;right:14px;top:284px;height:34px;display:flex;align-items:center;gap:8px}',
      '.sh-tl button{width:28px;height:28px;border-radius:14px;font-size:18px;line-height:28px;color:#3A2A1C;background:rgba(80,50,20,.1)}',
      '.sh-wv{position:relative;flex:1;height:26px;display:flex;align-items:center;justify-content:space-between}.sh-wv i{display:block;width:2px;border-radius:1px;background:rgba(90,66,44,.5)}',
      '.sh-pg{position:absolute;top:-2px;bottom:-2px;width:2px;margin-left:-1px;background:#C8502E;box-shadow:0 0 0 3px rgba(200,80,46,.18);transition:left .25s linear}',

      // ---- 唱片箱 ----（立體木箱：.ct-cr 是箱子本身，往後倒 38 度＝從斜上方看進箱子裡）
      '.ct{position:absolute;left:10px;right:10px;top:0;bottom:4px;border-radius:28px;overflow:hidden;background:radial-gradient(60% 48% at 50% 0%,rgba(255,206,150,.28),rgba(255,206,150,0) 72%),radial-gradient(120% 60% at 50% 115%,rgba(0,0,0,.55),rgba(0,0,0,0) 70%),linear-gradient(180deg,#302824,#1B1715);box-shadow:0 22px 40px -18px rgba(0,0,0,.7)}',
      '.ct-h{position:absolute;left:18px;top:13px;z-index:2;font-size:15px;font-weight:800;letter-spacing:.08em;color:#F1E9E0;pointer-events:none}.ct-h small{display:block;margin-top:3px;font-size:10px;font-weight:600;letter-spacing:.04em;color:#A0968C}',
      '.ct-no{position:absolute;right:18px;top:16px;z-index:2;font:700 11px/1 ui-monospace,Menlo,monospace;letter-spacing:.1em;color:#D2AE7E;pointer-events:none}',
      '.ct-sc{position:absolute;left:0;right:0;top:34px;height:250px;perspective:900px;perspective-origin:50% 8%;touch-action:none;cursor:grab;outline:none}',
      '.ct.drag .ct-sc{cursor:grabbing}',
      '.ct-sc:focus-visible{box-shadow:inset 0 0 0 2px rgba(255,220,170,.5);border-radius:20px}',
      '.ct-cr{position:absolute;left:50%;top:112px;width:252px;height:80px;margin-left:-126px;transform-style:preserve-3d;transform:scale3d(.84,.84,.84) rotateX(-36deg)}',
      '.ct-cr>i{position:absolute;left:0;top:0;display:block}',
      '.ct-fp{width:252px;height:80px;transform:translateZ(100px);border-radius:2px;background:linear-gradient(180deg,rgba(0,0,0,0) 0 25px,rgba(36,18,6,.6) 25px 27px,rgba(0,0,0,0) 27px 52px,rgba(36,18,6,.6) 52px 54px,rgba(0,0,0,0) 54px),repeating-linear-gradient(90deg,rgba(255,235,200,.06) 0 1px,rgba(0,0,0,0) 1px 7px,rgba(70,36,12,.08) 7px 8px,rgba(0,0,0,0) 8px 13px),linear-gradient(180deg,#C08A52,#A2703F 55%,#8A5C32);box-shadow:inset 0 2px 0 rgba(255,232,195,.35),inset 0 -4px 8px rgba(0,0,0,.3),inset 6px 0 8px -4px rgba(0,0,0,.3),inset -6px 0 8px -4px rgba(0,0,0,.3)}',
      '.ct-fp b{position:absolute;left:50%;top:7px;width:62px;height:13px;margin-left:-31px;border-radius:7px;background:#160C05;box-shadow:inset 0 3px 4px rgba(0,0,0,.7),0 1px 0 rgba(255,222,175,.3)}',
      '.ct-fp span{position:absolute;left:0;right:0;top:34px;text-align:center;font:900 11px/1 "Arial Black","Helvetica Neue",sans-serif;letter-spacing:.32em;color:rgba(34,16,4,.6);text-shadow:0 1px 0 rgba(255,222,175,.22)}',
      '.ct-rt{width:252px;height:10px;top:-5px!important;transform:translateZ(95px) rotateX(90deg);background:linear-gradient(90deg,#B98A57,#E3BC88 50%,#B98A57);box-shadow:inset 0 0 0 1px rgba(90,52,20,.35)}',
      '.ct-bp{width:252px;height:80px;transform:translateZ(-100px);background:linear-gradient(180deg,rgba(0,0,0,0) 0 25px,rgba(20,10,4,.55) 25px 27px,rgba(0,0,0,0) 27px 52px,rgba(20,10,4,.55) 52px 54px,rgba(0,0,0,0) 54px),repeating-linear-gradient(90deg,rgba(255,235,200,.05) 0 1px,rgba(0,0,0,0) 1px 9px),linear-gradient(180deg,#86603A,#5E4024)}',
      '.ct-sd{left:26px!important;width:200px;height:80px;background:linear-gradient(180deg,rgba(0,0,0,0) 0 25px,rgba(20,10,4,.5) 25px 27px,rgba(0,0,0,0) 27px 52px,rgba(20,10,4,.5) 52px 54px,rgba(0,0,0,0) 54px),repeating-linear-gradient(90deg,rgba(255,235,200,.05) 0 1px,rgba(0,0,0,0) 1px 9px),linear-gradient(90deg,#664427,#8E6034 70%,#A27140)}',
      '.ct-sd.l{transform:rotateY(90deg) translateZ(-126px)}.ct-sd.r{transform:rotateY(90deg) translateZ(126px)}',
      '.ct-fl{width:252px;height:200px;top:-20px!important;transform:rotateX(90deg);background:radial-gradient(70% 60% at 50% 55%,rgba(0,0,0,0),rgba(0,0,0,.45)),repeating-linear-gradient(90deg,rgba(0,0,0,0) 0 40px,rgba(20,10,4,.5) 40px 42px),linear-gradient(180deg,#4E3520,#3A2716)}',
      '.ct-rec{position:absolute;left:53px;top:-86px;width:146px;height:166px;transform-origin:50% 100%;outline:none;-webkit-tap-highlight-color:transparent}',
      '.ct-sl{position:absolute;left:0;right:0;bottom:0;height:146px;border-radius:3px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14),inset 0 2px 0 rgba(255,255,255,.25)}',
      '.ct-sl::after{content:"";position:absolute;top:0;right:0;bottom:0;left:0;z-index:2;border-radius:inherit;background:linear-gradient(165deg,rgba(255,255,255,.24),rgba(255,255,255,0) 36%),linear-gradient(0deg,rgba(0,0,0,.18),rgba(0,0,0,0) 30%);pointer-events:none}',
      '.ct-rec.f .ct-sl{box-shadow:inset 0 0 0 1px rgba(255,255,255,.3),inset 0 2px 0 rgba(255,255,255,.35),0 0 26px rgba(255,200,140,.3)}',
      '.ct-rec:focus-visible .ct-sl{box-shadow:0 0 0 2px #FFE2B8}',
      '.ct-dm{position:absolute;top:0;right:0;bottom:0;left:0;z-index:1;border-radius:inherit;background:linear-gradient(180deg,rgba(14,8,4,.55),rgba(14,8,4,.92));opacity:0;pointer-events:none}',
      '.ct-vn{position:absolute;left:14px;right:14px;bottom:146px;height:0;border-radius:60px 60px 0 0/22px 22px 0 0;background:radial-gradient(circle at 50% 59px,#D8B36E 0 9px,#141417 9.5px),repeating-radial-gradient(circle at 50% 59px,#141417 0 1.5px,#24242B 1.8px 3px);transition:height .45s cubic-bezier(.3,1.3,.4,1)}',
      '.ct-rec.pl .ct-vn{height:20px}',
      '.ct-cap{position:absolute;left:0;right:0;bottom:9px;text-align:center;pointer-events:none}.ct-cap b{display:block;font-size:14px;color:#F2ECE6;padding:0 24px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ct-cap small{display:block;margin-top:2px;font-size:11px;color:#A39A92;padding:0 24px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ct-cap .ct-st{margin-top:1px;font-size:10px;color:#D2AE7E}',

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
