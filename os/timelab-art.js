/* 時光研究所的圖（os/timelab-art.js，window.TLArt）：全部是手繪感的向量插畫，沒有任何點陣／像素圖。
 * - 17 種計時器造型 A.face()（14 種一般＋3 種月份限定）：圖會跟著專注進度變（花瓣一片片開、蛋糕裝飾越來越多、沙子往下流、愛心鐘裡的玫瑰色慢慢升高……）
 *   動態部分用 A.faceSet(元素, 進度) 只改屬性，不整個重畫，所以 CSS 動畫不會一直重來；
 *   外框加 .run（計時中）／.brk（休息中）時，CSS 才播「跟著計時走」的動畫（.an），氣氛動畫（.al）一直播。
 * - 80 種花 A.plant()／A.bloom()：20 種花形 × 4 種顏色，六個生長階段（種子、發芽、幼苗、花苞、綻放、成熟）
 * - 55 隻 Q 版寵物 A.pet(id, cls, 配件)：11 種動物 × 5 種毛色，20 種配件 A.acc()
 * - 22 件手繪家具 A.decor()、12 位月份生物 A.boss()、22 個專注場景 A.scene()、監督員 A.sup()、陪讀小夥伴 A.buddy()、線條圖示 A.svg()
 * - 24 款手帳貼紙 A.sticker()（白邊由 CSS 畫）、8 種心情小臉 A.mood()（清單在 A.MOODS） */
(function () {
  'use strict';
  var INK = '#6B5646', SW = ' stroke="' + INK + '" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"';
  var uid = 0;
  function f1(n) { return Math.round(n * 10) / 10; }
  function rot(n, step, cx, cy, fn) { var s = ''; for (var i = 0; i < n; i++) s += '<g transform="rotate(' + f1(i * step) + ' ' + cx + ' ' + cy + ')">' + fn(i) + '</g>'; return s; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function pie(cx, cy, r, p) {
    if (p <= 0.001) return 'M0 0';
    if (p >= 0.999) return 'M' + cx + ' ' + (cy - r) + 'A' + r + ' ' + r + ' 0 1 1 ' + cx + ' ' + (cy + r) + 'A' + r + ' ' + r + ' 0 1 1 ' + cx + ' ' + (cy - r) + 'Z';
    var a = p * 2 * Math.PI - Math.PI / 2;
    return 'M' + cx + ' ' + cy + 'L' + cx + ' ' + (cy - r) + 'A' + r + ' ' + r + ' 0 ' + (p > 0.5 ? 1 : 0) + ' 1 ' + f1(cx + r * Math.cos(a)) + ' ' + f1(cy + r * Math.sin(a)) + 'Z';
  }
  // 月相：f＝亮的比例（0 新月 → 1 滿月），右邊先亮
  function moonD(cx, cy, r, f) {
    if (f <= 0.01) return 'M0 0';
    if (f >= 0.99) return pie(cx, cy, r, 1);
    return 'M' + cx + ' ' + (cy - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + cx + ' ' + (cy + r) + 'A' + f1(Math.abs(1 - 2 * f) * r) + ' ' + r + ' 0 0 ' + (f < 0.5 ? 0 : 1) + ' ' + cx + ' ' + (cy - r) + 'Z';
  }
  function star4(x, y, r, fill, cls) { return '<path' + (cls ? ' class="' + cls + '"' : '') + ' d="M' + x + ' ' + (y - r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x - r) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y - r) + 'Z" fill="' + fill + '"/>'; }
  function q(el, k) { return el.querySelectorAll('[data-k="' + k + '"]'); }
  function blush(x1, x2, y, c) { return '<ellipse cx="' + x1 + '" cy="' + y + '" rx="4" ry="2.4" fill="' + (c || '#F59AAE') + '" opacity=".55"/><ellipse cx="' + x2 + '" cy="' + y + '" rx="4" ry="2.4" fill="' + (c || '#F59AAE') + '" opacity=".55"/>'; }
  function happy(x1, x2, y, w) { w = w || 3; return '<path d="M' + (x1 - w) + ' ' + y + 'q' + w + ' -' + w + ' ' + 2 * w + ' 0M' + (x2 - w) + ' ' + y + 'q' + w + ' -' + w + ' ' + 2 * w + ' 0" fill="none"' + SW + '/>'; }
  function sleepy(x1, x2, y, w) { w = w || 3; return '<path d="M' + (x1 - w) + ' ' + y + 'q' + w + ' ' + w + ' ' + 2 * w + ' 0M' + (x2 - w) + ' ' + y + 'q' + w + ' ' + w + ' ' + 2 * w + ' 0" fill="none"' + SW + '/>'; }
  function dots(x1, x2, y, r, c) { r = r || 2.2; c = c || '#3B2E28'; return '<g class="al blink"><circle cx="' + x1 + '" cy="' + y + '" r="' + r + '" fill="' + c + '"/><circle cx="' + x2 + '" cy="' + y + '" r="' + r + '" fill="' + c + '"/><circle cx="' + (x1 + r * .35) + '" cy="' + (y - r * .4) + '" r="' + r * .35 + '" fill="#fff"/><circle cx="' + (x2 + r * .35) + '" cy="' + (y - r * .4) + '" r="' + r * .35 + '" fill="#fff"/></g>'; }
  function strawberry(x, y, s) {
    s = s || 1; var t = 'translate(' + x + ' ' + y + ') scale(' + s + ')';
    return '<g transform="' + t + '"><path d="M0 8C-8 3-7.5-5 0-5C7.5-5 8 3 0 8Z" fill="#F2606E"' + SW + '/><g fill="#FFE7A8"><circle cx="-3" cy="-1" r=".8"/><circle cx="2.5" cy="-1.5" r=".8"/><circle cx="0" cy="2.5" r=".8"/><circle cx="-2.5" cy="3.5" r=".7"/><circle cx="3" cy="2.5" r=".7"/></g><path d="M-4-5.5L0-3.5L4-5.5L2-7L0-5.5L-2-7Z" fill="#7FB46E"' + SW + '/></g>';
  }
  function dollop(x, y) { return '<path d="M' + (x - 7) + ' ' + y + 'C' + (x - 9) + ' ' + (y - 5) + ' ' + (x - 3) + ' ' + (y - 6) + ' ' + x + ' ' + (y - 11) + 'C' + (x + 3) + ' ' + (y - 6) + ' ' + (x + 9) + ' ' + (y - 5) + ' ' + (x + 7) + ' ' + y + 'Z" fill="#FFFFFF"' + SW + '/><path d="M' + (x - 3) + ' ' + (y - 3) + 'q3 1.5 6 0" fill="none" stroke="#E8DCCB" stroke-width="1.4" stroke-linecap="round"/>'; }
  function frost(cx, cy, rx, ry, depth, k, fill) {
    var d = 'M' + (cx - rx) + ' ' + cy + 'A' + rx + ' ' + ry + ' 0 0 1 ' + (cx + rx) + ' ' + cy;
    for (var i = 0; i <= 40; i++) { var t = Math.PI * i / 40, b = Math.max(0, Math.sin(t * k)); d += 'L' + f1(cx + rx * Math.cos(t)) + ' ' + f1(cy + ry * Math.sin(t) + 2 + depth * b * b * b); }
    return '<path d="' + d + 'Z" fill="' + fill + '"' + SW + '/>';
  }

  // ===================== 番茄鐘造型 =====================
  // d(u)：畫出整張圖（u 用來讓 clipPath 的 id 不重複）；s(svg, p)：依進度 0～1 更新會動的部分
  var FACE = {};
  FACE.flower = {
    d: function () {
      var pet = function (i) {
        var c = i % 2 ? '#F9CAD7' : '#F5AFC4';
        return '<path d="M88 66C80 58 80 38 88 30C96 38 96 58 88 66Z" fill="none" stroke="' + INK + '" stroke-opacity=".28" stroke-width="1.4" stroke-dasharray="3 3"/>' +
          '<g data-k="pt" data-i="' + i + '"><path d="M88 66C80 58 80 38 88 30C96 38 96 58 88 66Z" fill="' + c + '"' + SW + '/><path d="M88 59C86.5 52 86.5 44 88 38" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2" stroke-linecap="round"/></g>';
      };
      return '<path d="M20 166Q88 156 156 166" fill="none" stroke="#9CC48B" stroke-width="3" stroke-linecap="round"/><g class="al sway">' +
        '<path d="M88 100C86 126 92 146 86 166" fill="none" stroke="#7FA86F" stroke-width="5" stroke-linecap="round"/>' +
        '<path d="M87 138C72 140 62 132 58 120C72 118 84 126 87 138Z" fill="#A9D08F"' + SW + '/><path d="M89 128C102 126 112 116 114 104C100 104 90 114 89 128Z" fill="#A9D08F"' + SW + '/>' +
        rot(12, 30, 88, 80, pet) +
        '<circle cx="88" cy="80" r="17" fill="#FFE08A"' + SW + '/><g fill="#F2B84B" opacity=".6"><circle cx="82" cy="72" r="1.4"/><circle cx="95" cy="73" r="1.4"/><circle cx="88" cy="69" r="1.2"/></g>' +
        happy(82, 94, 81, 2.6) + blush(78, 98, 85) + '<path d="M85.5 86q2.5 2.2 5 0" fill="none"' + SW + '/></g>' +
        '<g class="an pollen" fill="#FFE08A">' + star4(58, 56, 3, '#FFF3B8') + star4(122, 48, 2.5, '#FFF3B8') + star4(124, 108, 2, '#FFF3B8') + '</g>';
    },
    s: function (el, p) {
      q(el, 'pt').forEach(function (g) { var i = +g.getAttribute('data-i'), k = clamp(p * 12 - i, 0, 1); g.setAttribute('opacity', k ? 1 : 0); g.setAttribute('transform', 'translate(88 66) scale(' + f1(0.2 + 0.8 * k) + ') translate(-88 -66)'); });
    }
  };
  FACE.cake = {
    d: function () {
      var D = [dollop(58, 104), strawberry(116, 101), '<g fill="#6C7FD0"' + SW + '><circle cx="38" cy="108" r="3.6"/><circle cx="44" cy="111" r="3.6"/><circle cx="40" cy="114" r="3.4"/></g>',
        dollop(88, 110), strawberry(138, 106, 0.9),
        '<g transform="rotate(-8 106 66)"><ellipse cx="106" cy="70" rx="9" ry="3.6" fill="#BDEBD6"' + SW + '/><rect x="98" y="64.5" width="16" height="3" rx="1.5" fill="#FFF7EC"/><ellipse cx="106" cy="63" rx="9" ry="3.6" fill="#BDEBD6"' + SW + '/></g>',
        dollop(70, 68), strawberry(88, 56, 1.25),
        '<g><rect x="63" y="38" width="6" height="18" rx="2" fill="#FFF7EC"' + SW + '/><path d="M63 43l6-3M63 49l6-3" stroke="#F49AAA" stroke-width="1.6"/><path class="al flick" d="M66 37C63 33 65 29 66 27C67 29 69 33 66 37Z" fill="#FFC85E" stroke="#F09A3E" stroke-width="1.2"/></g>',
        '<g transform="rotate(12 110 52)"><rect x="100" y="46" width="22" height="13" rx="3" fill="#8A5A44"' + SW + '/><path d="M104 53q3-3 6 0t6 0" fill="none" stroke="#FFF7EC" stroke-width="1.4" stroke-linecap="round"/></g>',
        '<g><rect x="48" y="94" width="4" height="1.6" rx=".8" fill="#F5AFC4" transform="rotate(30 50 95)"/><rect x="128" y="92" width="4" height="1.6" rx=".8" fill="#A9CFF2" transform="rotate(-20 130 93)"/><rect x="76" y="124" width="4" height="1.6" rx=".8" fill="#FFE08A" transform="rotate(50 78 125)"/><rect x="104" y="128" width="4" height="1.6" rx=".8" fill="#BDEBD6" transform="rotate(-40 106 129)"/>' +
        star4(46, 84, 4, '#FFE08A') + star4(132, 78, 3.5, '#FFE08A') + '</g>'];
      return '<ellipse cx="88" cy="152" rx="70" ry="13" fill="#FFFFFF"' + SW + '/><ellipse cx="88" cy="150" rx="58" ry="9" fill="none" stroke="#E8DCCB" stroke-width="1.4" stroke-dasharray="2 4"/>' +
        '<path d="M30 108V142A58 10 0 0 0 146 142V108Z" fill="#FFE9C7"' + SW + '/><path d="M30 126A58 10 0 0 0 146 126" fill="none" stroke="#F49AAA" stroke-width="4"/>' + frost(88, 108, 58, 10, 9, 7, '#FFFFFF') +
        '<path d="M50 74V100A38 8 0 0 0 126 100V74Z" fill="#FFE9C7"' + SW + '/><path d="M50 88A38 8 0 0 0 126 88" fill="none" stroke="#F49AAA" stroke-width="3.4"/>' + frost(88, 74, 38, 8, 7, 5, '#F9C4D2') +
        D.map(function (x, i) { return '<g data-k="dc" data-i="' + i + '" class="pop">' + x + '</g>'; }).join('');
    },
    s: function (el, p) { q(el, 'dc').forEach(function (g) { var on = p >= (+g.getAttribute('data-i') + 1) / 12; g.classList.toggle('on', on); }); }
  };
  FACE.hourglass = {
    d: function (u) {
      var top = 'M56 30C56 60 82 74 84 88L92 88C94 74 120 60 120 30Z', bot = 'M84 88C82 102 56 116 56 146L120 146C120 116 94 102 92 88Z';
      return '<defs><clipPath id="hgt' + u + '"><path d="' + top + '"/></clipPath><clipPath id="hgb' + u + '"><path d="' + bot + '"/></clipPath></defs>' +
        '<g class="al bob"><rect x="40" y="18" width="96" height="12" rx="6" fill="#C99A6E"' + SW + '/><rect x="40" y="146" width="96" height="12" rx="6" fill="#C99A6E"' + SW + '/>' +
        '<rect x="44" y="30" width="6" height="116" rx="3" fill="#B98760"' + SW + '/><rect x="126" y="30" width="6" height="116" rx="3" fill="#B98760"' + SW + '/>' +
        '<path d="M56 30C56 60 82 74 84 88C82 102 56 116 56 146L120 146C120 116 94 102 92 88C94 74 120 60 120 30Z" fill="#E6F4F8" fill-opacity=".55"/>' +
        '<g clip-path="url(#hgt' + u + ')"><path data-k="st" d="M50 40Q88 46 126 40V90H50Z" fill="#F2C98B"/></g>' +
        '<line data-k="fl" class="an flow" x1="88" y1="86" x2="88" y2="140" stroke="#E7B46E" stroke-width="2.4" stroke-dasharray="3 3"/>' +
        '<g clip-path="url(#hgb' + u + ')"><path data-k="sb" d="M50 146V140Q88 130 126 140V146Z" fill="#F2C98B"/><path data-k="sb2" d="M50 146V142Q88 134 126 142V146Z" fill="#E7B46E" opacity=".5"/></g>' +
        '<path d="M56 30C56 60 82 74 84 88C82 102 56 116 56 146L120 146C120 116 94 102 92 88C94 74 120 60 120 30Z" fill="none"' + SW + '/>' +
        '<path d="M64 38C64 54 74 64 80 72M64 138C64 124 72 114 78 108" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/>' +
        '<circle cx="62" cy="24" r="2" fill="#FFF3D6"/><circle cx="114" cy="152" r="2" fill="#FFF3D6"/></g>';
    },
    s: function (el, p) {
      var yt = 40 + 48 * p, yb = 144 - 50 * p;
      q(el, 'st').forEach(function (e) { e.setAttribute('d', p >= 0.995 ? 'M0 0' : 'M50 ' + f1(yt) + 'Q88 ' + f1(yt + 6) + ' 126 ' + f1(yt) + 'V90H50Z'); });
      q(el, 'sb').forEach(function (e) { e.setAttribute('d', 'M50 146V' + f1(yb + 4) + 'Q88 ' + f1(yb - 10) + ' 126 ' + f1(yb + 4) + 'V146Z'); });
      q(el, 'sb2').forEach(function (e) { e.setAttribute('d', 'M50 146V' + f1(yb + 10) + 'Q88 ' + f1(yb) + ' 126 ' + f1(yb + 10) + 'V146Z'); });
      q(el, 'fl').forEach(function (e) { e.setAttribute('y2', f1(yb - 4)); e.setAttribute('opacity', p > 0.001 && p < 0.995 ? 1 : 0); });
    }
  };
  FACE.ring = {
    d: function () {
      var C = f1(2 * Math.PI * 66);
      return '<circle cx="88" cy="88" r="66" fill="none" stroke="' + INK + '" stroke-opacity=".3" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round"/>' +
        '<circle data-k="arc" cx="88" cy="88" r="66" fill="none" stroke="var(--acc,#8FA98B)" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + C + '" stroke-dashoffset="' + C + '" transform="rotate(-90 88 88)"/>' +
        '<circle data-k="hd" cx="88" cy="22" r="8" fill="#fff"' + SW + '/>' +
        '<g class="al bob"><path d="M62 96C62 78 74 70 88 70C102 70 114 78 114 96C114 112 102 120 88 120C74 120 62 112 62 96Z" fill="#F27A6E"' + SW + '/>' +
        '<path d="M70 86C72 80 76 77 80 76" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>' +
        '<path d="M88 72L82 64L88 67L92 60L94 68L101 66L95 73Z" fill="#7FB46E"' + SW + '/>' + dots(80, 96, 96, 2.4) + blush(74, 102, 102) + '<path d="M85 102q3 2.6 6 0" fill="none"' + SW + '/></g>';
    },
    s: function (el, p) {
      var C = 2 * Math.PI * 66, a = p * 2 * Math.PI - Math.PI / 2;
      q(el, 'arc').forEach(function (e) { e.setAttribute('stroke-dashoffset', f1(C * (1 - p))); e.setAttribute('opacity', p > 0.002 ? 1 : 0); });
      q(el, 'hd').forEach(function (e) { e.setAttribute('cx', f1(88 + 66 * Math.cos(a))); e.setAttribute('cy', f1(88 + 66 * Math.sin(a))); });
    }
  };
  FACE.soda = {
    d: function (u) {
      var glass = 'M52 36L60 154Q61 162 69 162H107Q115 162 116 154L124 36Z', b = '';
      for (var i = 0; i < 9; i++) b += '<circle class="bub" style="animation-delay:' + f1(-i * 0.47) + 's;animation-duration:' + f1(2.6 + (i % 3) * 0.6) + 's" cx="' + (66 + (i * 17) % 44) + '" cy="160" r="' + (1.6 + (i % 3)) + '" fill="none" stroke="#fff" stroke-width="1.3"/>';
      return '<defs><clipPath id="sd' + u + '"><path d="' + glass + '"/></clipPath><clipPath id="sl' + u + '"><rect data-k="lv" x="40" y="44" width="96" height="130"/></clipPath><linearGradient id="sg' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C9F2E2"/><stop offset="1" stop-color="#7FD3B4"/></linearGradient></defs>' +
        '<path d="M100 150L108 20L126 10" fill="none" stroke="' + INK + '" stroke-width="7.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M100 150L108 20L126 10" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M100 150L108 20L126 10" fill="none" stroke="#F5AFC4" stroke-width="5" stroke-dasharray="5 5" stroke-linejoin="round"/>' +
        '<path d="' + glass + '" fill="#F2FBFF" fill-opacity=".6"/>' +
        '<g clip-path="url(#sd' + u + ')"><g clip-path="url(#sl' + u + ')"><rect x="40" y="30" width="96" height="140" fill="url(#sg' + u + ')"/><g class="an">' + b + '</g></g>' +
        '<g data-k="ice"><rect x="66" y="50" width="18" height="18" rx="4" fill="#fff" fill-opacity=".65" stroke="#fff" stroke-width="1.4" transform="rotate(14 75 59)"/><rect x="88" y="56" width="16" height="16" rx="4" fill="#fff" fill-opacity=".55" stroke="#fff" stroke-width="1.4" transform="rotate(-10 96 64)"/></g>' +
        '<rect data-k="sf" x="40" y="44" width="96" height="3" fill="#fff" opacity=".7"/></g>' +
        '<path d="' + glass + '" fill="none"' + SW + '/><path d="M60 46L66 148" stroke="#fff" stroke-width="3.4" stroke-linecap="round" opacity=".85"/>' +
        '<g transform="rotate(-18 56 36)"><circle cx="56" cy="36" r="13" fill="#FFF3B0"' + SW + '/><circle cx="56" cy="36" r="9.5" fill="#FFE66E"/><path d="M56 27v18M47 36h18M50 30l12 12M62 30L50 42" stroke="#FFF7CF" stroke-width="1.4"/></g>' +
        '<path d="M118 34C120 24 130 20 136 22C134 30 126 36 118 34Z" fill="#8FD19E"' + SW + '/><path d="M120 32L132 24" stroke="#5FA86F" stroke-width="1.2"/>';
    },
    s: function (el, p) {
      var y = 46 + 100 * p;
      q(el, 'lv').forEach(function (e) { e.setAttribute('y', f1(y)); });
      q(el, 'sf').forEach(function (e) { e.setAttribute('y', f1(y - 1)); });
      q(el, 'ice').forEach(function (e) { e.setAttribute('transform', 'translate(0 ' + f1(Math.min(y - 46, 76)) + ')'); });
    }
  };
  var STARS = [[40, 50], [130, 42], [58, 128], [146, 98], [30, 96], [112, 136], [70, 30], [148, 64], [44, 74], [100, 22], [122, 118], [26, 120], [86, 146], [154, 128]];
  FACE.moon = {
    d: function (u) {
      return '<defs><radialGradient id="mg' + u + '" cx=".5" cy=".4" r=".7"><stop offset="0" stop-color="#3D4A8E"/><stop offset="1" stop-color="#1C2352"/></radialGradient><clipPath id="mc' + u + '"><path data-k="lit" d="M0 0"/></clipPath></defs>' +
        '<circle cx="88" cy="88" r="80" fill="url(#mg' + u + ')"' + SW + '/>' +
        STARS.map(function (s, i) { return '<g data-k="sr" data-i="' + i + '" class="pop"><g class="al tw" style="animation-delay:' + f1(-i * 0.37) + 's">' + star4(s[0], s[1], 3 + (i % 3), '#FFF1B8') + '</g></g>'; }).join('') +
        '<circle cx="88" cy="82" r="36" fill="#323C78" stroke="#4E5AA0" stroke-width="1.6"/>' +
        '<circle cx="88" cy="82" r="44" fill="#FFF1B8" opacity=".14" data-k="gl"/>' +
        '<path data-k="lit" d="M0 0" fill="#FFF1B8" stroke="#E9CF7A" stroke-width="1.4"/>' +
        '<g clip-path="url(#mc' + u + ')"><circle cx="102" cy="70" r="5" fill="#F2DD95"/><circle cx="110" cy="92" r="3.4" fill="#F2DD95"/><circle cx="74" cy="66" r="3" fill="#F2DD95"/>' +
        '<g data-k="mf">' + sleepy(80, 96, 84, 3) + blush(76, 100, 90) + '</g></g>' +
        '<g class="al drift"><path d="M34 140C30 130 40 124 48 128C50 118 66 118 68 128C76 124 86 130 82 140Z" fill="#FFFFFF" fill-opacity=".92"' + SW + '/></g>';
    },
    s: function (el, p) {
      var d = moonD(88, 82, 36, p);
      q(el, 'lit').forEach(function (e) { e.setAttribute('d', d); });
      q(el, 'gl').forEach(function (e) { e.setAttribute('opacity', f1(0.05 + p * 0.2)); });
      q(el, 'mf').forEach(function (e) { e.setAttribute('opacity', p > 0.55 ? 1 : 0); });
      q(el, 'sr').forEach(function (g) { g.classList.toggle('on', p >= +g.getAttribute('data-i') / 14 - 0.001); });
    }
  };
  FACE.cat = {
    d: function () {
      var tk = rot(12, 30, 88, 104, function (i) { return '<circle cx="88" cy="' + (i % 3 ? 54 : 55) + '" r="' + (i % 3 ? 1.6 : 3) + '" fill="' + INK + '" opacity=".6"/>'; });
      return '<circle cx="88" cy="104" r="58" fill="#FFF6E8"' + SW + '/><circle cx="88" cy="104" r="50" fill="none" stroke="#F3D9B8" stroke-width="1.4" stroke-dasharray="1 5"/>' +
        '<path data-k="pie" d="M0 0" fill="#F5AFC4" opacity=".5"/>' + tk +
        '<g data-k="hand"><path d="M88 104V66" stroke="' + INK + '" stroke-width="3.4" stroke-linecap="round"/><circle cx="88" cy="64" r="3.6" fill="#F27A6E"' + SW + '/></g><circle cx="88" cy="104" r="4.6" fill="#FFE08A"' + SW + '/>' +
        '<g class="al tail"><path d="M130 52C150 58 152 84 140 96" fill="none" stroke="' + INK + '" stroke-width="10" stroke-linecap="round"/><path d="M130 52C150 58 152 84 140 96" fill="none" stroke="#FFD9B0" stroke-width="7" stroke-linecap="round"/><path d="M147 76l-5 3M146 86l-5 1" stroke="#F0A86A" stroke-width="2" stroke-linecap="round"/></g>' +
        '<g class="cat-body"><ellipse cx="98" cy="46" rx="38" ry="15" fill="#FFD9B0"' + SW + '/><path d="M92 34q3 6 0 12M104 33q3 6 0 12M116 36q2 5 0 10" fill="none" stroke="#F0A86A" stroke-width="2.4" stroke-linecap="round"/>' +
        '<g class="paw"><ellipse cx="46" cy="58" rx="8" ry="5" fill="#FFF3E2"' + SW + '/></g>' +
        '<path d="M40 34L38 18L52 27Z" fill="#FFD9B0"' + SW + '/><path d="M68 32L72 16L58 26Z" fill="#FFD9B0"' + SW + '/><path d="M42 30L41 22L48 27Z" fill="#F7B8C4"/><path d="M66 29L68 21L61 26Z" fill="#F7B8C4"/>' +
        '<ellipse cx="55" cy="40" rx="19" ry="16" fill="#FFD9B0"' + SW + '/><path d="M50 27q2 4 0 7M56 26q2 4 0 7" stroke="#F0A86A" stroke-width="2" stroke-linecap="round" fill="none"/>' +
        '<g class="ec">' + sleepy(48, 62, 41, 3) + '</g><g class="eo">' + dots(48, 62, 41, 2.3) + '</g>' + blush(44, 66, 46) +
        '<path d="M53.5 45h3l-1.5 1.6z" fill="#E98A9B"/><path d="M52 48q1.5 1.6 3 0q1.5 1.6 3 0" fill="none"' + SW + '/></g>' +
        '<g class="zz" fill="' + INK + '" font-family="Jost, sans-serif" font-weight="600"><text x="74" y="22" font-size="12">z</text><text x="84" y="12" font-size="9">z</text></g>';
    },
    s: function (el, p) {
      q(el, 'pie').forEach(function (e) { e.setAttribute('d', pie(88, 104, 46, p)); });
      q(el, 'hand').forEach(function (e) { e.setAttribute('transform', 'rotate(' + f1(p * 360) + ' 88 104)'); });
    }
  };
  FACE.bunny = {
    d: function () {
      var tk = rot(12, 30, 88, 108, function (i) { return i % 3 ? '<circle cx="88" cy="66" r="1.6" fill="' + INK + '" opacity=".55"/>' : '<path d="M88 64v6" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round"/>'; });
      return '<path d="M80 40C60 30 36 34 24 46" fill="none" stroke="#D9B45E" stroke-width="2.6" stroke-dasharray="5 3" stroke-linecap="round"/>' +
        '<g class="al earL"><ellipse cx="70" cy="34" rx="9" ry="22" transform="rotate(-16 70 34)" fill="#FFFFFF"' + SW + '/><ellipse cx="70" cy="35" rx="4.4" ry="15" transform="rotate(-16 70 35)" fill="#F9C4D2"/></g>' +
        '<g class="al earR"><ellipse cx="106" cy="34" rx="9" ry="22" transform="rotate(16 106 34)" fill="#FFFFFF"' + SW + '/><ellipse cx="106" cy="35" rx="4.4" ry="15" transform="rotate(16 106 35)" fill="#F9C4D2"/></g>' +
        '<rect x="80" y="44" width="16" height="10" rx="3" fill="#F2D48A"' + SW + '/><circle cx="88" cy="42" r="5" fill="none" stroke="#D9B45E" stroke-width="2.4"/>' +
        '<circle cx="88" cy="108" r="58" fill="#F2D48A"' + SW + '/><circle cx="88" cy="108" r="51" fill="#FFFDF6"' + SW + '/>' + tk +
        blush(66, 110, 126) + '<path d="M86 128h4l-2 2.2z" fill="#F08AA2"/><path d="M84.5 132q1.75 2 3.5 0q1.75 2 3.5 0" fill="none"' + SW + '/>' +
        '<path d="M70 130h-12M70 134l-11 3M106 130h12M106 134l11 3" stroke="' + INK + '" stroke-width="1.2" stroke-linecap="round" opacity=".5"/>' +
        '<g data-k="mh"><path d="M88 108V70" stroke="' + INK + '" stroke-width="3.6" stroke-linecap="round"/><path d="M88 66l-4 7h8z" fill="' + INK + '"/></g>' +
        '<g class="an sec"><circle cx="88" cy="108" r="44" fill="none"/><path d="M88 116V66" stroke="#F08AA2" stroke-width="1.6" stroke-linecap="round"/></g>' +
        '<circle cx="88" cy="108" r="5" fill="#F9C4D2"' + SW + '/>';
    },
    s: function (el, p) { q(el, 'mh').forEach(function (e) { e.setAttribute('transform', 'rotate(' + f1(p * 360) + ' 88 108)'); }); }
  };
  var JL = [[70, 108, '#F9B8D6', 1], [104, 82, '#B8E8FF', 0.85], [80, 64, '#D8C2FF', 0.7], [110, 128, '#FFD6B0', 0.6]];
  FACE.jelly = {
    d: function (u) {
      var jar = 'M52 54Q46 58 46 68V146Q46 160 60 160H116Q130 160 130 146V68Q130 58 124 54Z', jb = '';
      JL.forEach(function (j, i) {
        var t = 'translate(' + j[0] + ' ' + j[1] + ') scale(' + j[3] + ')';
        jb += '<g data-k="jf" data-i="' + i + '" class="pop"><g class="al float" style="animation-delay:' + f1(-i * 1.3) + 's;animation-duration:' + f1(4 + i * 0.8) + 's"><g transform="' + t + '">' +
          '<path class="al tent" d="M-9 2C-11 10-7 14-10 22M-3 3C-4 12 0 16-2 24M3 3C4 12 0 16 2 24M9 2C11 10 7 14 10 22" fill="none" stroke="' + j[2] + '" stroke-width="2.2" stroke-linecap="round"/>' +
          '<path class="al pulse" d="M-14 3C-14-10-6-15 0-15C6-15 14-10 14 3C10 1 6 4 0 2C-6 4-10 1-14 3Z" fill="' + j[2] + '" fill-opacity=".9"' + SW + '/>' +
          happy(-5, 5, -3, 2) + '<ellipse cx="-8" cy="-1" rx="2.6" ry="1.5" fill="#F59AAE" opacity=".5"/><ellipse cx="8" cy="-1" rx="2.6" ry="1.5" fill="#F59AAE" opacity=".5"/></g></g></g>';
      });
      var b = ''; for (var i = 0; i < 6; i++) b += '<circle class="bub" style="animation-delay:' + f1(-i * 0.8) + 's;animation-duration:' + f1(3.4 + (i % 3) * 0.7) + 's" cx="' + (58 + i * 12) + '" cy="156" r="' + (1.4 + (i % 2)) + '" fill="none" stroke="#fff" stroke-width="1.2"/>';
      return '<defs><clipPath id="jc' + u + '"><path d="' + jar + '"/></clipPath><linearGradient id="jg' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFE9F6"/><stop offset="1" stop-color="#5FAED6"/></linearGradient><linearGradient id="jl' + u + '" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#FFFBE6" stop-opacity=".85"/><stop offset="1" stop-color="#FFFBE6" stop-opacity="0"/></linearGradient></defs>' +
        '<rect x="60" y="26" width="56" height="26" rx="6" fill="#D9B48A"' + SW + '/><path d="M60 38h56" stroke="#B8875E" stroke-width="1.6"/><path d="M58 50C70 56 106 56 118 50" fill="none" stroke="#E7A6B8" stroke-width="3" stroke-linecap="round"/><path d="M116 50q8 4 6 14M116 50q2 8-4 12" fill="none" stroke="#E7A6B8" stroke-width="2.4" stroke-linecap="round"/>' +
        '<g clip-path="url(#jc' + u + ')"><rect x="40" y="60" width="96" height="110" fill="url(#jg' + u + ')"/><rect data-k="lt" x="40" y="160" width="96" height="0" fill="url(#jl' + u + ')"/><g class="an">' + b + '</g>' + jb +
        '<path d="M40 150Q56 142 66 150T96 150T136 148V170H40Z" fill="#F3DDB4" opacity=".9"/><path d="M58 148C56 138 62 132 60 124M64 148C66 140 70 136 68 128" fill="none" stroke="#7FC4A0" stroke-width="2.4" stroke-linecap="round"/></g>' +
        '<path d="' + jar + '" fill="none"' + SW + '/><path d="M56 72V140" stroke="#fff" stroke-width="3.4" stroke-linecap="round" opacity=".75"/><path d="M122 76v20" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>';
    },
    s: function (el, p) {
      q(el, 'jf').forEach(function (g) { g.classList.toggle('on', p >= +g.getAttribute('data-i') / 4 - 0.001); });
      q(el, 'lt').forEach(function (e) { var h = 100 * p; e.setAttribute('y', f1(160 - h)); e.setAttribute('height', f1(h)); });
    }
  };
  FACE.perfume = {
    d: function (u) {
      var body = 'M48 96Q48 68 74 64H102Q128 68 128 96V138Q128 160 104 160H72Q48 160 48 138Z', sp = '';
      for (var i = 0; i < 6; i++) sp += star4(62 + (i * 13) % 52, 100 + (i * 19) % 50, 2.4 + (i % 2), '#FFFFFF', 'al tw');
      return '<defs><clipPath id="pc' + u + '"><path d="' + body + '"/></clipPath><linearGradient id="pg' + u + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F9B8D6"/><stop offset="1" stop-color="#B79BE0"/></linearGradient></defs>' +
        '<path d="M60 40C48 40 40 48 40 56" fill="none" stroke="#D9B45E" stroke-width="2.6"/><ellipse cx="38" cy="66" rx="9" ry="11" fill="#F5AFC4"' + SW + '/><path d="M38 77v10M35 87h6l-1 10h-4z" stroke="#D9B45E" stroke-width="1.6" fill="#F2D48A"/>' +
        '<rect x="76" y="46" width="24" height="18" rx="3" fill="#F2D48A"' + SW + '/><path d="M88 46C80 38 74 30 80 24C84 20 88 24 88 28C88 24 92 20 96 24C102 30 96 38 88 46Z" fill="#FBD3E2"' + SW + '/><path d="M84 28q-2 4 1 8" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>' +
        '<path d="' + body + '" fill="#FFF4FA" fill-opacity=".55"/>' +
        '<g clip-path="url(#pc' + u + ')"><g data-k="lq"><g class="al wave"><path d="M20 0Q32-6 44 0T68 0T92 0T116 0T140 0T164 0V120H20Z" fill="url(#pg' + u + ')"/></g><g>' + sp + '</g></g></g>' +
        '<path d="' + body + '" fill="none"' + SW + '/><path d="M58 92Q58 76 70 72M58 104V138" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" opacity=".85"/>' +
        '<path d="M100 120l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6-4.5-4 6-1z" fill="#FFF3B8"' + SW + '/>' +
        star4(138, 70, 5, '#FFF3B8', 'al tw') + star4(144, 116, 3.4, '#FFF3B8', 'al tw');
    },
    s: function (el, p) { q(el, 'lq').forEach(function (e) { e.setAttribute('transform', 'translate(0 ' + f1(160 - 92 * p) + ')'); }); }
  };
  FACE.ribbon = {
    d: function () {
      var sc = rot(24, 15, 88, 102, function () { return '<circle cx="88" cy="40" r="7.4" fill="#2A2228"/>'; });
      var lace = rot(24, 15, 88, 102, function () { return '<circle cx="88" cy="38" r="1.3" fill="#FCE4EC"/>'; });
      var hearts = rot(12, 30, 88, 102, function (i) { return '<path data-k="ht" data-i="' + i + '" d="M88 60C84 56 80 58 80 61.5C80 64.5 84 67 88 70C92 67 96 64.5 96 61.5C96 58 92 56 88 60Z" fill="#FCE4EC" stroke="#2A2228" stroke-width="1.4" transform="scale(.82) translate(19.3 18.4)"/>'; });
      return sc + lace + '<circle cx="88" cy="102" r="58" fill="#FCE4EC" stroke="#2A2228" stroke-width="1.8"/><circle cx="88" cy="102" r="52" fill="none" stroke="#E7A6B8" stroke-width="1.2" stroke-dasharray="1 4"/>' + hearts +
        '<g data-k="hand"><path d="M88 102V80" stroke="#2A2228" stroke-width="3" stroke-linecap="round"/><path d="M88 75C85.5 72.5 83 73.8 83 76C83 78 85.5 79.6 88 81.4C90.5 79.6 93 78 93 76C93 73.8 90.5 72.5 88 75Z" fill="#E86A8E" stroke="#2A2228" stroke-width="1.2"/></g>' +
        '<circle cx="88" cy="102" r="7" fill="#E86A8E" stroke="#2A2228" stroke-width="1.6"/><circle cx="88" cy="102" r="3" fill="#FCE4EC"/>' +
        '<g class="al bow"><g class="al tailL"><path d="M84 36C76 50 70 62 62 76L72 74L74 84C80 68 84 52 88 38Z" fill="#2A2228" stroke="#2A2228" stroke-width="1.2" stroke-linejoin="round"/></g><g class="al tailR"><path d="M92 36C100 50 106 62 114 76L104 74L102 84C96 68 92 52 88 38Z" fill="#2A2228" stroke="#2A2228" stroke-width="1.2" stroke-linejoin="round"/></g>' +
        '<path d="M88 32C76 18 52 12 50 26C48 40 72 42 88 34Z" fill="#2A2228"/><path d="M88 32C100 18 124 12 126 26C128 40 104 42 88 34Z" fill="#2A2228"/>' +
        '<path d="M58 24C64 22 74 26 80 30M118 24C112 22 102 26 96 30" fill="none" stroke="#5A4C58" stroke-width="2" stroke-linecap="round"/>' +
        '<rect x="80" y="26" width="16" height="14" rx="5" fill="#3A3038" stroke="#2A2228" stroke-width="1.4"/><circle cx="88" cy="33" r="2.4" fill="#F5AFC4"/></g>';
    },
    s: function (el, p) {
      q(el, 'ht').forEach(function (e) { e.setAttribute('fill', p >= (+e.getAttribute('data-i') + 1) / 12 ? '#E86A8E' : '#FCE4EC'); });
      q(el, 'hand').forEach(function (e) { e.setAttribute('transform', 'rotate(' + f1(p * 360) + ' 88 102)'); });
    }
  };
  FACE.crystal = {
    d: function (u) {
      var dust = ''; for (var i = 0; i < 16; i++) { var a = i / 16 * Math.PI * 2, r = 30 + (i % 3) * 7; dust += i % 4 ? '<circle cx="' + f1(r * Math.cos(a)) + '" cy="' + f1(r * Math.sin(a)) + '" r="' + (1.2 + (i % 2) * 0.8) + '" fill="#FFF6C8"/>' : star4(f1(r * Math.cos(a)), f1(r * Math.sin(a)), 4, '#FFF6C8'); }
      return '<defs><radialGradient id="cg' + u + '" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#FBF6FF"/><stop offset=".6" stop-color="#D9CCF8"/><stop offset="1" stop-color="#A996E6"/></radialGradient><clipPath id="cc' + u + '"><circle cx="88" cy="84" r="56"/></clipPath><linearGradient id="cm' + u + '" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#C6A2F2"/><stop offset="1" stop-color="#F7B6E0"/></linearGradient></defs>' +
        '<path d="M50 150Q88 136 126 150L134 166H42Z" fill="#8E6CC4"' + SW + '/><path d="M58 146C60 136 70 132 76 136M118 146C116 136 106 132 100 136" fill="none" stroke="#D9B45E" stroke-width="3" stroke-linecap="round"/><path d="M48 166H128" stroke="#D9B45E" stroke-width="3" stroke-linecap="round"/>' +
        '<circle cx="88" cy="84" r="56" fill="url(#cg' + u + ')"/>' +
        '<g clip-path="url(#cc' + u + ')"><g data-k="mist"><g class="al wave"><path d="M0 0Q14-7 28 0T56 0T84 0T112 0T140 0T168 0T196 0V130H0Z" fill="url(#cm' + u + ')" opacity=".7"/></g></g>' +
        '<g transform="translate(88 84) scale(1 .42)"><g class="al swirl">' + dust + '</g></g><g transform="translate(88 74) scale(.7 .3) rotate(30)"><g class="al swirl rev">' + dust + '</g></g></g>' +
        '<circle cx="88" cy="84" r="56" fill="none"' + SW + '/><path d="M60 62C64 50 74 42 86 40" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".85"/><circle cx="56" cy="76" r="3" fill="#fff" opacity=".8"/>' +
        star4(30, 40, 5, '#FFF3B8', 'al tw') + star4(146, 54, 4, '#FFF3B8', 'al tw') + star4(150, 120, 3, '#FFF3B8', 'al tw');
    },
    s: function (el, p) { q(el, 'mist').forEach(function (e) { e.setAttribute('transform', 'translate(0 ' + f1(142 - 112 * p) + ')'); }); }
  };
  FACE.vinyl = {
    d: function () {
      var gr = ''; [48, 43, 38, 33, 27].forEach(function (r) { gr += '<circle cx="76" cy="90" r="' + r + '" fill="none" stroke="#4A4246" stroke-width="1"/>'; });
      return '<rect x="12" y="24" width="152" height="132" rx="20" fill="#D9A576"' + SW + '/><rect x="18" y="30" width="140" height="120" rx="15" fill="#E8BE92" opacity=".55"/>' +
        '<circle cx="76" cy="90" r="60" fill="#4B4448"' + SW + '/>' +
        '<g class="an spin"><circle cx="76" cy="90" r="55" fill="#2B2528"/>' + gr + '<circle cx="76" cy="90" r="17" fill="#F5AFC4"/>' +
        '<g fill="#FFF7EC"><circle cx="76" cy="80" r="3.2"/><circle cx="85" cy="87" r="3.2"/><circle cx="81" cy="97" r="3.2"/><circle cx="71" cy="97" r="3.2"/><circle cx="67" cy="87" r="3.2"/></g><circle cx="76" cy="89" r="2.4" fill="#FFE08A"/>' +
        '<path d="M62 96a16 16 0 0 0 10 9" fill="none" stroke="#E58BA6" stroke-width="2" stroke-linecap="round"/></g>' +
        '<path d="M40 64A44 44 0 0 1 62 48" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".18"/><circle cx="76" cy="90" r="2.4" fill="#C9C2C6"/>' +
        '<circle cx="140" cy="44" r="10" fill="#E9E4E6"' + SW + '/><g data-k="arm"><path d="M140 44V104L132 116" fill="none" stroke="' + INK + '" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M140 44V104L132 116" fill="none" stroke="#F4F0F2" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><rect x="125" y="113" width="12" height="9" rx="2" transform="rotate(34 131 117)" fill="#F5AFC4"' + SW + '/></g>' +
        '<circle cx="146" cy="134" r="6" fill="#F2D48A"' + SW + '/><circle cx="128" cy="136" r="4" fill="#BDEBD6"' + SW + '/>' +
        '<g class="an notes" fill="' + INK + '"><path d="M150 18v-12l8-2v10" fill="none" stroke="' + INK + '" stroke-width="1.6"/><circle cx="148" cy="18" r="2.6"/><circle cx="156" cy="16" r="2.6"/></g>';
    },
    s: function (el, p, o) { var a = o && (o.run || p > 0.002) ? 15 + 24 * p : 0; q(el, 'arm').forEach(function (e) { e.setAttribute('transform', 'rotate(' + f1(a) + ' 140 44)'); }); }
  };
  var A = {};
  A.FACE = FACE;
  A.faceSet = function (el, p, o) {
    if (!el) return; var F = FACE[el.getAttribute('data-face')]; if (!F) return;
    p = clamp(+p || 0, 0, 1); var run = !!(o && o.run);
    if (el._p != null && Math.abs(el._p - p) < 0.0006 && el._r === run) return;
    el._p = p; el._r = run; F.s(el, p, o || {});
  };
  A.hydrate = function (root) { (root || document).querySelectorAll('.tl-face[data-face]').forEach(function (el) { el._p = null; A.faceSet(el, +el.getAttribute('data-p') || 0, { run: el.classList.contains('run') }); }); };

  // ===================== 花 =====================
  var FC = { white: ['#FFFFFF', '#E3D9CF'], pink: ['#F7B6C8', '#E58BA6'], yellow: ['#FFE08A', '#E8B44C'], blue: ['#A9CFF2', '#6FA4D8'], peach: ['#FFC9A8', '#F09C78'], red: ['#F2838B', '#CF5560'],
    violet: ['#B79BE0', '#8E6CC4'], lilac: ['#D9C6F2', '#AF92DA'], coral: ['#FFAE9A', '#EB7D69'], wine: ['#B4566E', '#86364D'], cream: ['#FFF3D1', '#E6CF96'], navy: ['#6A7FD0', '#3F4F9A'], mint: ['#C4EEDB', '#86CFB0'] };
  var LEAF = '#A9D08F', STEM = '#7FA86F';
  function ring(n, r, fn) { var s = ''; for (var i = 0; i < n; i++) s += '<g transform="rotate(' + f1(i * 360 / n) + ')">' + fn(i, r) + '</g>'; return s; }
  function ctr(r, c) { return '<circle r="' + r + '" fill="' + (c || '#FFD45E') + '" stroke="' + (c ? INK : '#D9A030') + '" stroke-width="1.2"/>'; }
  var HEAD = {
    daisy: function (c) { return ring(12, 0, function () { return '<ellipse cy="-10" rx="3.2" ry="7.4" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1.1"/>'; }) + ctr(5); },
    sakura: function (c) { return ring(5, 0, function () { return '<path d="M0 0C-7-4-8.5-13-3.4-16L0-13.4L3.4-16C8.5-13 7-4 0 0Z" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1.1"/>'; }) + ring(5, 0, function () { return '<path d="M0-2V-6" stroke="' + c[1] + '" stroke-width="1"/><circle cy="-6.5" r="1" fill="#E8B44C"/>'; }) + '<circle r="2" fill="' + c[1] + '"/>'; },
    tulip: function (c) { return '<path d="M-10-12C-12 2-7 9 0 9C7 9 12 2 10-12L5-6L0-15L-5-6Z" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1.2" stroke-linejoin="round"/><path d="M0-15C-3-6-3 3 0 9M-5-6C-6 0-4 6-1 8" fill="none" stroke="' + c[1] + '" stroke-width="1" opacity=".7"/>'; },
    forget: function (c) { return [[-7, -2, 1], [6, -6, 0.9], [2, 7, 0.95]].map(function (o) { return '<g transform="translate(' + o[0] + ' ' + o[1] + ') scale(' + o[2] + ')">' + ring(5, 0, function () { return '<circle cy="-3.6" r="3.4" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1"/>'; }) + '<circle r="1.7" fill="#FFE08A"/></g>'; }).join(''); },
    cosmos: function (c) { return ring(8, 0, function () { return '<path d="M-4.2-3L-5.4-14.5L-2.6-13L0-15.6L2.6-13L5.4-14.5L4.2-3Z" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1.1" stroke-linejoin="round"/>'; }) + ctr(4.2); },
    lily: function (c) { return '<path d="M-14-6C-8-16 6-18 14-8" fill="none" stroke="' + STEM + '" stroke-width="1.8" stroke-linecap="round"/>' + [[-11, -8], [-4, -12], [4, -12], [11, -6]].map(function (o) { return '<path transform="translate(' + o[0] + ' ' + o[1] + ')" d="M-4 1C-4-5 4-5 4 1L5 5L2.5 4L0 6L-2.5 4L-5 5Z" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1" stroke-linejoin="round"/>'; }).join(''); },
    lavender: function (c) { var s = '<path d="M0 12V-16" stroke="' + STEM + '" stroke-width="1.6"/>'; for (var i = 0; i < 8; i++) s += '<ellipse cx="' + (i % 2 ? 2.6 : -2.6) + '" cy="' + (8 - i * 3.4) + '" rx="2.8" ry="3.4" fill="' + (i % 2 ? c[0] : c[1]) + '" stroke="' + c[1] + '" stroke-width=".8"/>'; return s; },
    sun: function (c) { return ring(16, 0, function () { return '<ellipse cy="-12" rx="3" ry="6.6" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1"/>'; }) + '<circle r="8" fill="#8A5A3A" stroke="' + INK + '" stroke-width="1.2"/><g fill="#B98458"><circle cx="-3" cy="-2" r="1"/><circle cx="2" cy="-3" r="1"/><circle cx="3" cy="2" r="1"/><circle cx="-2" cy="3" r="1"/><circle r="1"/></g>'; },
    bell: function (c) { var d = ''; for (var i = 0; i < 10; i++) { var a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 7 : 14; d += (i ? 'L' : 'M') + f1(r * Math.cos(a)) + ' ' + f1(r * Math.sin(a)); } return '<path d="' + d + 'Z" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1.2" stroke-linejoin="round"/>' + ring(5, 0, function () { return '<path d="M0-2V-11" stroke="' + c[1] + '" stroke-width=".9" opacity=".7"/>'; }) + '<circle r="2.6" fill="#fff" opacity=".9"/>'; },
    poppy: function (c) { return ring(4, 0, function () { return '<path d="M0 0C-9-2-11-12-5-14C-2-15 2-15 5-14C11-12 9-2 0 0Z" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1.1"/>'; }) + '<circle r="3.6" fill="#3E3340"/><g fill="#3E3340">' + ring(8, 0, function () { return '<circle cy="-5.6" r=".9"/>'; }) + '</g>'; },
    camellia: function (c) { return ring(6, 0, function () { return '<circle cy="-8" r="7" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1.1"/>'; }) + '<g transform="rotate(30)">' + ring(5, 0, function () { return '<circle cy="-4.4" r="5" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1"/>'; }) + '</g>' + ctr(2.8); },
    morning: function (c) { return '<circle r="13.5" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1.2"/>' + ring(5, 0, function () { return '<path d="M0-3L-1.6-13.4M0-3L1.6-13.4" stroke="#fff" stroke-width="1.2" opacity=".75"/>'; }) + '<circle r="4.4" fill="#FFFDF2"/><circle r="1.6" fill="#FFE08A"/>'; },
    hydra: function (c) { return [[0, 0], [-8, -4], [8, -4], [-5, 6], [5, 6], [0, -9], [-10, 5], [10, 5]].map(function (o, i) { return '<g transform="translate(' + o[0] + ' ' + o[1] + ') rotate(' + i * 20 + ')">' + ring(4, 0, function () { return '<ellipse cy="-2.6" rx="2.4" ry="2.8" fill="' + (i % 2 ? c[0] : c[1]) + '" stroke="' + c[1] + '" stroke-width=".7"/>'; }) + '<circle r=".9" fill="#fff"/></g>'; }).join(''); },
    jasmine: function (c) { return '<g transform="rotate(15)">' + ring(5, 0, function () { return '<ellipse cx="2" cy="-7.4" rx="3.2" ry="7.6" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1.1"/>'; }) + '</g><circle r="2.4" fill="#FFE08A" stroke="#E8B44C" stroke-width="1"/>'; },
    dandelion: function (c, col) { if (col === 'white') return ring(20, 0, function () { return '<path d="M0-2V-13" stroke="#E3D9CF" stroke-width="1"/><circle cy="-14" r="1.8" fill="#FFFFFF" stroke="#E3D9CF" stroke-width=".8"/>'; }) + '<circle r="3" fill="#C9B79A"/>'; return ring(22, 0, function () { return '<ellipse cy="-9" rx="1.6" ry="6" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width=".8"/>'; }) + '<g transform="rotate(8)">' + ring(14, 0, function () { return '<ellipse cy="-5" rx="1.5" ry="4.2" fill="' + c[1] + '"/>'; }) + '</g>'; },
    carnation: function (c) { return '<path d="M-6 6C-4 10 4 10 6 6L4 12H-4Z" fill="' + LEAF + '" stroke="' + STEM + '" stroke-width="1"/><path d="M-11 3L-13-5L-9-7L-10-12L-5-11L-3-15L1-12L5-15L7-10L12-11L11-5L13-1C10 7-8 8-11 3Z" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1.2" stroke-linejoin="round"/><path d="M-8-1L-5-4L-2-1L1-5L4-1L7-4L9 0" fill="none" stroke="' + c[1] + '" stroke-width="1" stroke-linejoin="round"/>'; },
    iris: function (c) { return '<path d="M0-2C-4-8-3-16 0-17C3-16 4-8 0-2Z" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1.1"/><path d="M0-1C-6-6-13-6-14-1C-12 5-5 6 0 2Z" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1.1"/><path d="M0-1C6-6 13-6 14-1C12 5 5 6 0 2Z" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1.1"/><path d="M0 1C-4 6-3 13 0 14C3 13 4 6 0 1Z" fill="' + c[1] + '" stroke="' + c[1] + '" stroke-width="1.1"/><path d="M-9 0h4M5 0h4" stroke="#FFD45E" stroke-width="2" stroke-linecap="round"/>'; },
    dahlia: function (c) { return ring(16, 0, function () { return '<ellipse cy="-11" rx="3" ry="5.6" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1"/>'; }) + '<g transform="rotate(11)">' + ring(12, 0, function () { return '<ellipse cy="-7" rx="2.6" ry="4.4" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1"/>'; }) + '</g>' + ring(8, 0, function () { return '<ellipse cy="-3.4" rx="2" ry="3" fill="' + c[1] + '"/>'; }); },
    gardenia: function (c) { return ring(6, 0, function () { return '<path d="M0 0C-8-3-9-12-2-14C4-14 6-6 0 0Z" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1.1"/>'; }) + '<g transform="rotate(30) scale(.62)">' + ring(5, 0, function () { return '<path d="M0 0C-8-3-9-12-2-14C4-14 6-6 0 0Z" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1.6"/>'; }) + '</g><circle r="2" fill="' + c[1] + '"/>'; },
    rose: function (c) { return '<circle r="12.5" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1.2"/><path d="M0 0C3-1 3-5 0-5C-5-5-6 1-2 4C3 7 9 3 8-3C7-9-1-12-6-9C-11-6-11 3-7 8" fill="none" stroke="' + c[1] + '" stroke-width="1.4" stroke-linecap="round"/>'; }
  };
  function fparts(fid) { var a = String(fid || '').split('-'); return { t: HEAD[a[0]] ? a[0] : 'daisy', c: FC[a[1]] ? a[1] : 'pink' }; }
  A.bloom = function (fid, cls) { var f = fparts(fid); return '<svg viewBox="-20 -20 40 40" class="tl-bloom ' + (cls || '') + '" aria-hidden="true">' + HEAD[f.t](FC[f.c], f.c) + '</svg>'; };
  A.seed = function (fid) { var f = fparts(fid), c = FC[f.c]; return '<svg viewBox="0 0 40 40" class="tl-seedpk" aria-hidden="true"><path d="M8 6H32V34H8Z" fill="#FFF7EC"' + SW + '/><path d="M8 6H32V12H8Z" fill="' + c[0] + '" stroke="' + INK + '" stroke-width="1.4"/><g transform="translate(20 24) scale(.48)">' + HEAD[f.t](c, f.c) + '</g></svg>'; };

  // ===================== 寵物 =====================
  // [主色, 淺色（肚子／口鼻）, 耳內, 花紋色]
  var PAL = {
    cat: { cream: ['#FFE3C2', '#FFF6EA', '#F7B8C4', '#F0B27A'], calico: ['#FFFFFF', '#FFFFFF', '#F7B8C4', '#F0A15E'], black: ['#4A4250', '#6A6070', '#B98CA8', '#2E2834'], gray: ['#A9B7C8', '#E6ECF3', '#F7B8C4', '#8494A8'], ginger: ['#F7B26A', '#FFF1DE', '#F7B8C4', '#E08A3E'] },
    bunny: { white: ['#FFFFFF', '#FFFFFF', '#F9C4D2', '#EEE'], milk: ['#E8CDB0', '#FFF4E6', '#F9C4D2', '#C9A07A'], gray: ['#BDB8C2', '#F1EEF3', '#F9C4D2', '#8F8898'], dutch: ['#FFFFFF', '#FFFFFF', '#F9C4D2', '#5A4C58'], sakura: ['#FDE3EA', '#FFFFFF', '#F7A9BF', '#F7A9BF'] },
    puppy: { shiba: ['#F2B470', '#FFF6EA', '#F7B8C4', '#F2B470'], samoyed: ['#FFFFFF', '#FFFFFF', '#F7B8C4', '#F2EEE8'], choco: ['#9A6A4E', '#D9B494', '#F7B8C4', '#7A4E36'], beagle: ['#FFFFFF', '#FFFFFF', '#F7B8C4', '#C98A54'], poodle: ['#F6C9A0', '#FFE9D6', '#F7B8C4', '#E9AE7E'] },
    hamster: { gold: ['#F6C27E', '#FFF4E2', '#F7B8C4', '#E9A659'], pearl: ['#F4F1F6', '#FFFFFF', '#F7B8C4', '#D9D2E2'], gray: ['#B7B2BB', '#F6F3F7', '#F7B8C4', '#8F8898'], pudding: ['#F8DC8E', '#FFF8E2', '#F7B8C4', '#EFC45E'], choco: ['#A87C5E', '#F3E1CF', '#F7B8C4', '#86593E'] },
    chick: { yellow: ['#FFE27A', '#FFF3B8', '#F6A24A', '#F6A24A'], white: ['#FFFFFF', '#FFFFFF', '#F6A24A', '#F6A24A'], brown: ['#D9A97A', '#F3D8B8', '#F6A24A', '#B98458'], pink: ['#FBC6D4', '#FFE6EE', '#F6A24A', '#F08AA2'], mint: ['#BDEBD6', '#E6FAF0', '#F6A24A', '#86CFB0'] },
    fox: { red: ['#F29A55', '#FFF6EA', '#5A4038', '#3E2E2A'], snow: ['#FFFFFF', '#FFFFFF', '#F7B8C4', '#C9D6E2'], silver: ['#A8A9B8', '#F2F2F6', '#5A5868', '#4A4858'], fennec: ['#F2D3A4', '#FFF8EC', '#F7B8C4', '#E2B57E'], star: ['#C9B6F0', '#F6F0FF', '#F7B8C4', '#FFE08A'] },
    owl: { brown: ['#B98A62', '#F3DFC6', '#8A6244', '#8A6244'], snowy: ['#FFFFFF', '#FFFFFF', '#C9C2BA', '#5A4C48'], barn: ['#E3B57E', '#FFFFFF', '#B98458', '#B98458'], gray: ['#A9A6AE', '#E9E6EC', '#6E6A74', '#6E6A74'], night: ['#5A6AB8', '#C9D2F6', '#3E4C94', '#FFE08A'] },
    hedgehog: { chestnut: ['#9A6A4E', '#FBE6CF', '#F7B8C4', '#7A4E36'], cream: ['#E9D3A8', '#FFF6E6', '#F7B8C4', '#CDB383'], choco: ['#6E4C3E', '#E9D2BE', '#F7B8C4', '#4E3428'], white: ['#E9E4EC', '#FFFFFF', '#F7B8C4', '#C9C2CF'], berry: ['#F2A7BE', '#FFF0F4', '#F7B8C4', '#D9708F'] }
  };
  var O = INK, PW = ' stroke="' + O + '" stroke-width="1.5" stroke-linejoin="round"';
  function face(y, g, light, mouth) { return dots(32 - g, 32 + g, y, 2.2, light ? '#FFE9A0' : '#3B2E28') + blush(32 - g - 4, 32 + g + 4, y + 4) + (mouth === false ? '' : '<path d="M29.5 ' + (y + 4.4) + 'q1.25 1.4 2.5 0q1.25 1.4 2.5 0" fill="none" stroke="' + O + '" stroke-width="1.2" stroke-linecap="round"/>'); }
  function body(C, cy) { return '<ellipse cx="32" cy="' + (cy || 43) + '" rx="15.5" ry="10.5" fill="' + C[0] + '"' + PW + '/><ellipse cx="32" cy="' + ((cy || 43) + 3) + '" rx="8" ry="5.6" fill="' + C[1] + '"/><ellipse cx="25" cy="52.5" rx="4" ry="2.4" fill="' + C[1] + '"' + PW + '/><ellipse cx="39" cy="52.5" rx="4" ry="2.4" fill="' + C[1] + '"' + PW + '/>'; }
  var PET = {
    cat: function (C, k) {
      var s = '<path d="M46 47C58 47 60 34 53 30" fill="none" stroke="' + O + '" stroke-width="7" stroke-linecap="round"/><path d="M46 47C58 47 60 34 53 30" fill="none" stroke="' + (k === 'calico' ? '#F0A15E' : C[0]) + '" stroke-width="4.2" stroke-linecap="round"/>' + body(C) +
        '<path d="M19 18L18 5L28 12Z" fill="' + C[0] + '"' + PW + '/><path d="M45 18L46 5L36 12Z" fill="' + (k === 'calico' ? '#4A4250' : C[0]) + '"' + PW + '/><path d="M20.5 15L20 9L25 12.5Z" fill="' + C[2] + '"/><path d="M43.5 15L44 9L39 12.5Z" fill="' + C[2] + '"/>' +
        '<ellipse cx="32" cy="24" rx="15" ry="12.6" fill="' + C[0] + '"' + PW + '/>';
      if (k === 'calico') s += '<path d="M18.5 21C19 15 24 12 29 12C27 18 23 22 18.5 21Z" fill="#F0A15E"/><path d="M45.5 21C45 15 40 12 36 12.4C38 17 41 21 45.5 21Z" fill="#4A4250"/>';
      if (k === 'ginger' || k === 'cream') s += '<path d="M28.5 12.5v4M32 11.6v5M35.5 12.5v4" stroke="' + C[3] + '" stroke-width="1.7" stroke-linecap="round"/>';
      return s + '<ellipse cx="32" cy="28.6" rx="5.4" ry="3.6" fill="' + C[1] + '"/><path d="M31 26.8h2l-1 1.3z" fill="#E98A9B"/>' + face(24.5, 6, k === 'black') + '<path d="M17 27h-5M17 29.5l-4.4 1.4M47 27h5M47 29.5l4.4 1.4" stroke="' + O + '" stroke-width="1" stroke-linecap="round" opacity=".55"/>';
    },
    bunny: function (C, k) {
      var ear = k === 'dutch' ? C[3] : C[0];
      return '<circle cx="47" cy="46" r="4.6" fill="' + C[1] + '"' + PW + '/>' + body(C) +
        '<g class="al earw"><ellipse cx="25" cy="9" rx="4.6" ry="10.5" transform="rotate(-12 25 9)" fill="' + ear + '"' + PW + '/><ellipse cx="25" cy="10" rx="2.2" ry="7" transform="rotate(-12 25 10)" fill="' + C[2] + '"/></g>' +
        '<ellipse cx="39" cy="9" rx="4.6" ry="10.5" transform="rotate(12 39 9)" fill="' + ear + '"' + PW + '/><ellipse cx="39" cy="10" rx="2.2" ry="7" transform="rotate(12 39 10)" fill="' + C[2] + '"/>' +
        '<ellipse cx="32" cy="26" rx="14" ry="12" fill="' + C[0] + '"' + PW + '/>' +
        (k === 'dutch' ? '<path d="M18.2 26C18.4 19 23 14.6 30 14.2C29 20 25 25 18.2 26ZM45.8 26C45.6 19 41 14.6 34 14.2C35 20 39 25 45.8 26Z" fill="' + C[3] + '"/>' : '') +
        (k === 'sakura' ? '<g transform="translate(40 15) scale(.32)">' + HEAD.sakura(FC.pink) + '</g>' : '') +
        '<path d="M31 28.4h2l-1 1.2z" fill="#F08AA2"/>' + face(26, 5.6);
    },
    puppy: function (C, k) {
      var pointy = k === 'shiba' || k === 'samoyed', s = (k === 'shiba' ? '<path d="M45 40C53 38 55 30 50 28C46 27 45 32 49 33" fill="none" stroke="' + O + '" stroke-width="6.4" stroke-linecap="round"/><path d="M45 40C53 38 55 30 50 28C46 27 45 32 49 33" fill="none" stroke="' + C[0] + '" stroke-width="3.8" stroke-linecap="round"/>' : '<path d="M46 46C54 46 56 40 54 36" fill="none" stroke="' + O + '" stroke-width="5.6" stroke-linecap="round"/><path d="M46 46C54 46 56 40 54 36" fill="none" stroke="' + C[0] + '" stroke-width="3.2" stroke-linecap="round"/>') + body(C);
      if (pointy) s += '<path d="M19 19L20 7L29 13Z" fill="' + C[0] + '"' + PW + '/><path d="M45 19L44 7L35 13Z" fill="' + C[0] + '"' + PW + '/><path d="M21 16L21.6 10.4L26 13.5Z" fill="' + C[2] + '"/><path d="M43 16L42.4 10.4L38 13.5Z" fill="' + C[2] + '"/>';
      if (k === 'poodle') s += '<g fill="' + C[3] + '"' + PW + '><circle cx="26" cy="11" r="5"/><circle cx="32" cy="9" r="5.4"/><circle cx="38" cy="11" r="5"/></g>';
      if (k === 'samoyed') s += '<g fill="#FFFFFF"' + PW + '><circle cx="19" cy="28" r="4.4"/><circle cx="45" cy="28" r="4.4"/><circle cx="22" cy="34" r="4"/><circle cx="42" cy="34" r="4"/></g>';
      s += '<ellipse cx="32" cy="25" rx="14.6" ry="12.4" fill="' + C[0] + '"' + PW + '/>';
      if (k === 'shiba') s += '<path d="M19 30C21 24 26 26 32 28C38 26 43 24 45 30C42 36 22 36 19 30Z" fill="' + C[1] + '"/><ellipse cx="26" cy="20" rx="1.8" ry="1.2" fill="' + C[1] + '"/><ellipse cx="38" cy="20" rx="1.8" ry="1.2" fill="' + C[1] + '"/>';
      if (k === 'beagle') s += '<path d="M24 13C26 18 26 30 28 34L36 34C38 30 38 18 40 13C36 12 28 12 24 13Z" fill="#FFFFFF"/><path d="M18 26C18 18 22 14 27 13C26 19 24 24 18 26ZM46 26C46 18 42 14 37 13C38 19 40 24 46 26Z" fill="' + C[3] + '"/>';
      if (!pointy) s += '<ellipse cx="18.5" cy="25" rx="5" ry="9" transform="rotate(16 18.5 25)" fill="' + (k === 'beagle' ? '#7A4E36' : C[3]) + '"' + PW + '/><ellipse cx="45.5" cy="25" rx="5" ry="9" transform="rotate(-16 45.5 25)" fill="' + (k === 'beagle' ? '#7A4E36' : C[3]) + '"' + PW + '/>';
      return s + '<ellipse cx="32" cy="29.4" rx="5.6" ry="3.8" fill="' + C[1] + '"/><ellipse cx="32" cy="27.6" rx="2.2" ry="1.5" fill="#3B2E28"/>' + face(24.6, 6, false, false) + '<path d="M30 31q2 1.8 4 0" fill="none" stroke="' + O + '" stroke-width="1.2" stroke-linecap="round"/><path d="M31 32.4q1 2.4 2 0" fill="#F08AA2"/>';
    },
    hamster: function (C, k) {
      return '<circle cx="19.5" cy="17" r="4.6" fill="' + C[0] + '"' + PW + '/><circle cx="44.5" cy="17" r="4.6" fill="' + C[0] + '"' + PW + '/><circle cx="19.5" cy="17" r="2.2" fill="' + C[2] + '"/><circle cx="44.5" cy="17" r="2.2" fill="' + C[2] + '"/>' +
        '<ellipse cx="32" cy="35" rx="20" ry="17.5" fill="' + C[0] + '"' + PW + '/><ellipse cx="32" cy="39" rx="13" ry="11.6" fill="' + C[1] + '"/>' +
        (k === 'gold' || k === 'choco' ? '<path d="M28 18.5q4-2 8 0" fill="none" stroke="' + C[3] + '" stroke-width="2.2" stroke-linecap="round"/>' : '') +
        '<ellipse cx="19" cy="36" rx="5.6" ry="4.4" fill="' + C[1] + '"/><ellipse cx="45" cy="36" rx="5.6" ry="4.4" fill="' + C[1] + '"/>' +
        '<path d="M31 32.6h2l-1 1.2z" fill="#F08AA2"/>' + face(30.5, 7) +
        '<ellipse cx="32" cy="45.6" rx="3" ry="4.4" fill="#5A4C48" transform="rotate(20 32 45.6)"/><path d="M31 43.6l2.4 3.6" stroke="#F3E1CF" stroke-width="1"/><ellipse cx="28" cy="46" rx="2.6" ry="2" fill="' + C[1] + '"' + PW + '/><ellipse cx="36" cy="46" rx="2.6" ry="2" fill="' + C[1] + '"' + PW + '/>' +
        '<ellipse cx="24" cy="52" rx="3.6" ry="2" fill="' + C[2] + '"' + PW + '/><ellipse cx="40" cy="52" rx="3.6" ry="2" fill="' + C[2] + '"' + PW + '/>';
    },
    chick: function (C, k) {
      return '<path d="M26 51v3M24 54h4M38 51v3M36 54h4" stroke="' + C[2] + '" stroke-width="1.6" stroke-linecap="round"/>' +
        '<ellipse cx="32" cy="34" rx="17" ry="17.4" fill="' + C[0] + '"' + PW + '/><ellipse cx="32" cy="41" rx="10" ry="8" fill="' + C[1] + '"/>' +
        '<path d="M15.6 36C11 34 11 42 16 43" fill="' + C[0] + '"' + PW + '/><path d="M48.4 36C53 34 53 42 48 43" fill="' + C[0] + '"' + PW + '/>' +
        '<path d="M30 17.4C29 13 31 11 33 11M32 17.4C33 13 36 12 37.6 13.4" fill="none" stroke="' + O + '" stroke-width="1.5" stroke-linecap="round"/>' +
        (k === 'pink' ? '<g transform="translate(40 18) scale(.36)">' + HEAD.sakura(FC.pink) + '</g>' : '') +
        dots(26, 38, 30, 2.2) + blush(22, 42, 34.5) + '<path d="M29.4 33.4H34.6L32 37Z" fill="' + C[2] + '"' + PW + '/>';
    },
    fox: function (C, k) {
      var big = k === 'fennec' ? 1.35 : 1, ex = function (x, d) { return 'M' + x + ' 18L' + f1(x + d * 1.5 * big) + ' ' + f1(18 - 13 * big) + 'L' + (x - d * 9) + ' 12Z'; };
      return '<path d="M44 46C62 50 64 30 52 22C56 34 50 40 44 40Z" fill="' + C[0] + '"' + PW + '/><path d="M52 22C58 28 60 32 59 37C56 34 54 28 52 22Z" fill="' + C[1] + '"/>' + body(C) +
        '<path d="' + ex(19, -1) + '" fill="' + C[0] + '"' + PW + '/><path d="' + ex(45, 1) + '" fill="' + C[0] + '"' + PW + '/>' +
        '<path d="M20.4 15.6L' + f1(19 - 1.2 * big) + ' ' + f1(18 - 9.4 * big) + 'L25.6 12.6Z" fill="' + C[2] + '"/><path d="M43.6 15.6L' + f1(45 + 1.2 * big) + ' ' + f1(18 - 9.4 * big) + 'L38.4 12.6Z" fill="' + C[2] + '"/>' +
        '<ellipse cx="32" cy="25" rx="15" ry="12.4" fill="' + C[0] + '"' + PW + '/><path d="M17.4 25C22 34 28 33 32 31C36 33 42 34 46.6 25C42 29 37 29 32 28C27 29 22 29 17.4 25Z" fill="' + C[1] + '"/>' +
        (k === 'star' ? '<path d="M32 13l1.2 2.6 2.8.4-2 2 .5 2.8L32 19.4l-2.5 1.4.5-2.8-2-2 2.8-.4z" fill="' + C[3] + '"/>' : '') +
        '<ellipse cx="32" cy="28.4" rx="2" ry="1.4" fill="#3B2E28"/>' + face(24.4, 6, false, false) + '<path d="M30 30.6q2 1.6 4 0" fill="none" stroke="' + O + '" stroke-width="1.2" stroke-linecap="round"/>';
    },
    owl: function (C, k) {
      var s = '<path d="M26 51v3M38 51v3" stroke="#F0B65A" stroke-width="2" stroke-linecap="round"/><path d="M18 18L16 7L25 14Z" fill="' + C[0] + '"' + PW + '/><path d="M46 18L48 7L39 14Z" fill="' + C[0] + '"' + PW + '/>' +
        '<ellipse cx="32" cy="32" rx="17.4" ry="19.4" fill="' + C[0] + '"' + PW + '/><path d="M15.4 34C12 40 16 48 21 48C19 42 18 38 15.4 34ZM48.6 34C52 40 48 48 43 48C45 42 46 38 48.6 34Z" fill="' + C[2] + '"' + PW + '/>' +
        '<ellipse cx="32" cy="42" rx="10" ry="8" fill="' + C[1] + '"/><path d="M28 39l1.6 1.6L31.2 39M33 42l1.6 1.6L36.2 42M28 45l1.6 1.6 1.6-1.6" fill="none" stroke="' + C[3] + '" stroke-width="1.1" stroke-linecap="round"/>';
      if (k === 'barn') s += '<path d="M32 21C27 14 17 18 18.6 27C20 35 29 37 32 39C35 37 44 35 45.4 27C47 18 37 14 32 21Z" fill="' + C[1] + '"' + PW + '/>';
      else s += '<circle cx="25.4" cy="27" r="7" fill="' + C[1] + '"/><circle cx="38.6" cy="27" r="7" fill="' + C[1] + '"/>';
      if (k === 'snowy') s += '<g fill="' + C[3] + '"><circle cx="22" cy="40" r=".9"/><circle cx="42" cy="39" r=".9"/><circle cx="20" cy="22" r=".8"/><circle cx="44" cy="21" r=".8"/></g>';
      if (k === 'night') s += star4(20, 40, 2.2, C[3]) + star4(44, 42, 1.8, C[3]) + star4(32, 14, 2, C[3]);
      return s + dots(25.4, 38.6, 27, 2.8, k === 'night' ? '#2E2A4E' : '#3B2E28') + '<path d="M30.4 31L33.6 31L32 34.4Z" fill="#F0B65A"' + PW + '/>' + blush(20, 44, 33);
    },
    hedgehog: function (C, k) {
      var sp = '';
      for (var i = 0; i <= 22; i++) { var t = Math.PI * (1.02 + i / 22 * 0.96), r = i % 2 ? 1 : 1.2; sp += (i ? 'L' : 'M') + f1(32 + 20 * r * Math.cos(t)) + ' ' + f1(30 + 17 * r * Math.sin(t)); }
      var s = '<path d="' + sp + 'L52 32L12 32Z" fill="' + C[3] + '"' + PW + '/>' + body(C, 44) +
        '<circle cx="21" cy="17" r="3.4" fill="' + C[1] + '"' + PW + '/><circle cx="43" cy="17" r="3.4" fill="' + C[1] + '"' + PW + '/>' +
        '<ellipse cx="32" cy="28" rx="13.6" ry="11.6" fill="' + C[1] + '"' + PW + '/><path d="M19 22C22 16 28 15 32 18C36 15 42 16 45 22C40 19 36 20 32 22C28 20 24 19 19 22Z" fill="' + C[3] + '"/>';
      if (k === 'berry') s += '<g fill="#E2435E"' + PW + '><circle cx="18" cy="12" r="2.6"/><circle cx="46" cy="13" r="2.6"/></g><path d="M18 9.4v-2M46 10.4v-2" stroke="#7FB46E" stroke-width="1.4"/>';
      return s + '<ellipse cx="32" cy="31.4" rx="2.2" ry="1.6" fill="#3B2E28"/>' + face(27.4, 5.4, false, false) + '<path d="M30.4 33.6q1.6 1.4 3.2 0" fill="none" stroke="' + O + '" stroke-width="1.2" stroke-linecap="round"/>';
    }
  };

  // ===================== 家具 =====================
  var DEC = {
    mug: '<path class="al steam" d="M15 10c-2-3 2-5 0-8M21 10c-2-3 2-5 0-8" fill="none" stroke="#C9B8B0" stroke-width="1.6" stroke-linecap="round"/><path d="M9 14H27V30Q27 36 21 36H15Q9 36 9 30Z" fill="#FFF7EC"' + SW + '/><path d="M27 18h3a4.5 4.5 0 0 1 0 9h-3" fill="none"' + SW + '/><path d="M18 26c-3-2.4-4-4-2.4-5.4 1-.8 2-.2 2.4.6.4-.8 1.4-1.4 2.4-.6 1.6 1.4.6 3-2.4 5.4z" fill="#F5AFC4"/>',
    books: '<rect x="6" y="28" width="28" height="7" rx="2" fill="#A9CFF2"' + SW + '/><rect x="8" y="21" width="24" height="7" rx="2" fill="#F5AFC4"' + SW + '/><rect x="5" y="14" width="27" height="7" rx="2" fill="#BDEBD6"' + SW + '/><path d="M10 14v7M12 21v7M10 28v7" stroke="#fff" stroke-width="1.4"/><path d="M24 14C24 8 28 6 30 8C28 9 26 11 26 14Z" fill="#F2606E"' + SW + '/>',
    succulent: '<path d="M10 24H30L28 36H12Z" fill="#E7A27E"' + SW + '/><path d="M9 22H31V26H9Z" fill="#D98D68"' + SW + '/><g fill="#A9D08F"' + SW + '><path d="M20 22C14 20 12 14 14 10C18 12 20 16 20 22Z"/><path d="M20 22C26 20 28 14 26 10C22 12 20 16 20 22Z"/><path d="M20 22C18 16 18 10 20 6C22 10 22 16 20 22Z"/></g><circle cx="20" cy="6" r="1.6" fill="#F5AFC4"/>',
    lamp: '<circle cx="24" cy="16" r="12" fill="#FFE9A0" opacity=".35"/><path d="M10 36H26" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round"/><path d="M18 36V24L26 14" fill="none" stroke="' + INK + '" stroke-width="2.2" stroke-linecap="round"/><path d="M20 10L32 8L34 18Z" fill="#F5AFC4"' + SW + '/><circle cx="30" cy="17" r="2.4" fill="#FFE08A"/>',
    vase: '<path d="M14 18Q10 26 12 32Q14 36 20 36Q26 36 28 32Q30 26 26 18Z" fill="#A9CFF2"' + SW + '/><path d="M15 26q5 3 10 0" fill="none" stroke="#fff" stroke-width="1.4"/><path d="M18 18C16 12 14 8 12 6M20 18V4M22 18C24 12 26 8 28 7" fill="none" stroke="' + STEM + '" stroke-width="1.4"/><g transform="translate(12 6) scale(.28)">' + HEAD.daisy(FC.white) + '</g><g transform="translate(20 5) scale(.3)">' + HEAD.cosmos(FC.pink) + '</g><g transform="translate(28 7) scale(.26)">' + HEAD.daisy(FC.yellow) + '</g>',
    cake: '<path d="M6 34L30 26L34 34Z" fill="#FFE9C7"' + SW + '/><path d="M6 34L30 26L32 30L8 36Z" fill="#F49AAA" opacity=".55"/><path d="M6 30L30 22L34 30L6 34Z" fill="#FFF7EC"' + SW + '/>' + strawberry(28, 20, 0.7),
    candle: '<path class="al flick" d="M20 14C17 10 19 6 20 4C21 6 23 10 20 14Z" fill="#FFC85E" stroke="#F09A3E" stroke-width="1"/><path d="M20 14v4" stroke="' + INK + '" stroke-width="1.2"/><path d="M10 18H30V34Q30 36 28 36H12Q10 36 10 34Z" fill="#E9D7F6" fill-opacity=".85"' + SW + '/><rect x="12" y="22" width="16" height="8" rx="1.6" fill="#FFF7EC"/><path d="M16 26h8" stroke="#B79BE0" stroke-width="1.2"/>',
    teapot: '<path d="M8 22C2 20 2 28 7 30" fill="none"' + SW + '/><path d="M30 24L37 16" stroke="' + INK + '" stroke-width="3.4" stroke-linecap="round"/><path d="M30 24L37 16" stroke="#FFF7EC" stroke-width="1.6" stroke-linecap="round"/><path d="M8 26C8 18 14 15 20 15C26 15 32 18 32 26C32 33 27 36 20 36C13 36 8 33 8 26Z" fill="#FFF7EC"' + SW + '/><path d="M13 15Q20 10 27 15Z" fill="#F5AFC4"' + SW + '/><circle cx="20" cy="10.6" r="2" fill="#F5AFC4"' + SW + '/><g transform="translate(20 26) scale(.3)">' + HEAD.sakura(FC.pink) + '</g>',
    clock: '<path d="M10 36l3-4M30 36l-3-4" stroke="' + INK + '" stroke-width="2" stroke-linecap="round"/><circle cx="20" cy="22" r="12" fill="#FFF7EC"' + SW + '/><circle cx="12" cy="10" r="4" fill="#F5AFC4"' + SW + '/><circle cx="28" cy="10" r="4" fill="#F5AFC4"' + SW + '/><path d="M20 15v7l4 3" fill="none" stroke="' + INK + '" stroke-width="1.6" stroke-linecap="round"/>',
    fishbowl: '<path d="M10 14Q4 22 8 30Q12 36 20 36Q28 36 32 30Q36 22 30 14Z" fill="#CDEBF6" fill-opacity=".85"' + SW + '/><path d="M8 22Q20 18 32 22" fill="none" stroke="#fff" stroke-width="1.4"/><g class="al swim"><path d="M16 28c2-3 6-3 8 0-2 3-6 3-8 0zM24 28l3-2v4z" fill="#F29A55"/><circle cx="18" cy="27.4" r=".7" fill="#3B2E28"/></g><path d="M12 34C12 30 14 28 13 25M15 34c0-3 2-4 1-6" fill="none" stroke="#7FC4A0" stroke-width="1.4" stroke-linecap="round"/>',
    globe: '<path d="M12 36H28M20 36V30" stroke="' + INK + '" stroke-width="2" stroke-linecap="round"/><path d="M8 18A12 12 0 0 0 30 26" fill="none" stroke="#D9B45E" stroke-width="2"/><circle cx="20" cy="18" r="10" fill="#A9CFF2"' + SW + '/><path d="M14 13c3 0 4 3 2 5s1 5 3 4M23 10c-1 3 2 4 4 3M24 22c1-2 3-2 4-1" fill="none" stroke="#7FB46E" stroke-width="2" stroke-linecap="round"/>',
    radio: '<path d="M12 14L24 6" stroke="' + INK + '" stroke-width="1.4" stroke-linecap="round"/><rect x="5" y="14" width="30" height="20" rx="5" fill="#D9A576"' + SW + '/><circle cx="14" cy="24" r="6" fill="#F3E1CF"' + SW + '/><g fill="#C49A73"><circle cx="12" cy="22" r="1"/><circle cx="16" cy="22" r="1"/><circle cx="12" cy="26" r="1"/><circle cx="16" cy="26" r="1"/><circle cx="14" cy="24" r="1"/></g><rect x="23" y="19" width="8" height="4" rx="1" fill="#FFF7EC"' + SW + '/><circle cx="25" cy="28" r="2" fill="#F5AFC4"' + SW + '/><circle cx="30" cy="28" r="2" fill="#BDEBD6"' + SW + '/>',
    frame: '<path d="M14 6L20 2L26 6" fill="none" stroke="' + INK + '" stroke-width="1.2"/><rect x="5" y="6" width="30" height="26" rx="2" fill="#D9A576"' + SW + '/><rect x="9" y="10" width="22" height="18" fill="#E6F4F8"/><path d="M9 24Q15 18 20 22Q25 17 31 22V28H9Z" fill="#A9D08F"/><circle cx="25" cy="15" r="3" fill="#FFD9A0"/>',
    wreath: '<path d="M20 2v6" stroke="' + INK + '" stroke-width="1.2"/><g transform="translate(20 21)">' + ring(12, 0, function (i) { return '<ellipse cy="-11" rx="3" ry="5" fill="' + (i % 2 ? '#A9D08F' : '#8FBF7A') + '"' + SW + ' transform="rotate(30 0 -11)"/>'; }) + '<g transform="translate(-7 -8) scale(.22)">' + HEAD.daisy(FC.white) + '</g><g transform="translate(8 -7) scale(.22)">' + HEAD.cosmos(FC.peach) + '</g><g transform="translate(0 10)"><path d="M0 0C-6-5-9 0-6 2C-4 3-2 1 0 0C2 1 4 3 6 2C9 0 6-5 0 0Z" fill="#F5AFC4"' + SW + '/></g></g>',
    calendar: '<rect x="7" y="7" width="26" height="28" rx="3" fill="#FFF7EC"' + SW + '/><path d="M7 14H33" stroke="' + INK + '" stroke-width="1.4"/><rect x="7" y="7" width="26" height="7" rx="3" fill="#F5AFC4"/><circle cx="13" cy="6" r="1.6" fill="' + INK + '"/><circle cx="27" cy="6" r="1.6" fill="' + INK + '"/><g fill="#C9B8B0"><rect x="10" y="18" width="3" height="3" rx="1"/><rect x="16" y="18" width="3" height="3" rx="1"/><rect x="22" y="18" width="3" height="3" rx="1"/><rect x="28" y="18" width="2.6" height="3" rx="1"/><rect x="10" y="24" width="3" height="3" rx="1"/><rect x="16" y="24" width="3" height="3" rx="1"/><rect x="28" y="24" width="2.6" height="3" rx="1"/><rect x="10" y="30" width="3" height="2.6" rx="1"/></g><circle cx="23.5" cy="25.5" r="3.6" fill="none" stroke="#E2435E" stroke-width="1.4"/>',
    bow: '<path d="M20 2V12" stroke="' + INK + '" stroke-width="1.2"/><g class="al sway2"><path d="M20 16C12 6 4 8 5 15C6 22 14 20 20 17Z" fill="#F5AFC4"' + SW + '/><path d="M20 16C28 6 36 8 35 15C34 22 26 20 20 17Z" fill="#F5AFC4"' + SW + '/><path d="M18 18L12 34L16 32L18 36L20 19ZM22 18L28 34L24 32L22 36L20 19Z" fill="#F5AFC4"' + SW + '/><rect x="16.6" y="13" width="6.8" height="7" rx="2.6" fill="#E58BA6"' + SW + '/></g>',
    moon: '<path d="M20 2v4" stroke="' + INK + '" stroke-width="1.2"/><circle cx="20" cy="20" r="14" fill="#FFE9A0" opacity=".3"/><path d="M26 8A12 12 0 1 0 32 26A10 10 0 1 1 26 8Z" fill="#FFF1B8"' + SW + '/>' + sleepy(16, 22, 21, 2) + star4(31, 12, 3, '#FFE08A', 'al tw') + star4(34, 32, 2.4, '#FFE08A', 'al tw'),
    wclock: '<circle cx="20" cy="16" r="13" fill="#D9A576"' + SW + '/><circle cx="20" cy="16" r="10" fill="#FFF7EC"' + SW + '/><path d="M20 10v6l4 2" fill="none" stroke="' + INK + '" stroke-width="1.6" stroke-linecap="round"/><g class="al pend"><path d="M20 29V36" stroke="' + INK + '" stroke-width="1.4"/><circle cx="20" cy="37" r="2.6" fill="#E3B76A"' + SW + '/></g>',
    ivy: '<path d="M20 2V8" stroke="' + INK + '" stroke-width="1.2"/><path d="M11 8H29L27 18H13Z" fill="#FFF7EC"' + SW + '/><g class="al sway2"><path d="M14 16C10 22 12 30 9 36M26 16C30 22 28 30 31 36M20 18C21 24 19 28 20 34" fill="none" stroke="' + STEM + '" stroke-width="1.4"/><g fill="' + LEAF + '"' + SW + '><ellipse cx="11" cy="24" rx="2.6" ry="3.6" transform="rotate(-30 11 24)"/><ellipse cx="10" cy="32" rx="2.4" ry="3.4" transform="rotate(20 10 32)"/><ellipse cx="29" cy="25" rx="2.6" ry="3.6" transform="rotate(30 29 25)"/><ellipse cx="30" cy="33" rx="2.4" ry="3.4" transform="rotate(-20 30 33)"/><ellipse cx="20" cy="27" rx="2.4" ry="3.4"/></g></g>'
  };
  var GARLAND = '<path d="M2 4Q40 22 80 8Q120 22 158 4" fill="none" stroke="' + INK + '" stroke-width="1.2"/>' + [[12, 8.6, '#FFE08A'], [28, 13, '#F5AFC4'], [46, 14, '#A9CFF2'], [64, 11, '#FFE08A'], [96, 11.4, '#F5AFC4'], [114, 14, '#BDEBD6'], [132, 13, '#FFE08A'], [148, 8.6, '#A9CFF2']].map(function (b, i) { return '<g class="al glow" style="animation-delay:' + f1(-i * 0.4) + 's"><circle cx="' + b[0] + '" cy="' + (b[1] + 4) + '" r="6" fill="' + b[2] + '" opacity=".35"/><ellipse cx="' + b[0] + '" cy="' + (b[1] + 4) + '" rx="2.6" ry="3.4" fill="' + b[2] + '"' + SW + '/></g>'; }).join('');
  A.decor = function (id, cls) {
    if (id === 'garland') return '<svg viewBox="0 0 160 28" class="tl-decsvg ' + (cls || '') + '" aria-hidden="true">' + GARLAND + '</svg>';
    return '<svg viewBox="0 0 40 40" class="tl-decsvg ' + (cls || '') + '" aria-hidden="true">' + (DEC[id] || '') + '</svg>';
  };

  // ===================== 每月生物 =====================
  var SKIN = '#FFE6D6', HAIRL = ' stroke="' + INK + '" stroke-width="1.6" stroke-linejoin="round"';
  var BOSS = [
    // 1 雪之精靈
    '<g class="al tw">' + star4(18, 26, 4, '#FFFFFF') + star4(80, 30, 3.4, '#FFFFFF') + star4(74, 74, 3, '#FFFFFF') + '</g><path d="M48 18l3 6 6-2-2 6 6 3-6 3 2 6-6-2-3 6-3-6-6 2 2-6-6-3 6-3-2-6 6 2z" fill="#DDF0FF"' + SW + '/><ellipse cx="48" cy="58" rx="25" ry="22" fill="#FFFFFF"' + SW + '/><path d="M24 62C18 60 16 66 22 70M72 62C78 60 80 66 74 70" fill="#FFFFFF"' + SW + '/>' + happy(40, 56, 56, 3.4) + blush(34, 62, 62, '#9FD0F2') + '<path d="M45 63q3 2.6 6 0" fill="none"' + SW + '/>',
    // 2 巧克力兔兔
    '<ellipse cx="38" cy="22" rx="7" ry="17" transform="rotate(-10 38 22)" fill="#B4826A"' + SW + '/><ellipse cx="58" cy="22" rx="7" ry="17" transform="rotate(10 58 22)" fill="#B4826A"' + SW + '/><path d="M32 10C34 6 42 6 44 11C42 14 41 12 40 15C38 12 36 15 34 12Z" fill="#6E4636"/><path d="M52 11C54 6 62 6 64 10C62 13 61 11 60 14C58 11 56 14 54 12Z" fill="#6E4636"/><ellipse cx="48" cy="54" rx="24" ry="21" fill="#B4826A"' + SW + '/><ellipse cx="48" cy="60" rx="12" ry="9" fill="#F3DCC8"/>' + dots(39, 57, 50, 2.6) + blush(33, 63, 57) + '<path d="M46.5 56h3l-1.5 1.6z" fill="#F08AA2"/><path d="M38 76C34 70 38 64 44 68C48 64 54 66 52 72C50 78 44 80 38 76Z" fill="#E86A8E"' + SW + '/><path d="M40 70c2 1 3 3 2 5" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>',
    // 3 沉睡的花園魔女
    '<path d="M22 60C20 40 30 30 48 30C66 30 76 40 74 60C70 70 62 72 48 72C34 72 26 70 22 60Z" fill="#8F7A5E"' + HAIRL + '/><circle cx="48" cy="54" r="17" fill="' + SKIN + '"' + SW + '/><path d="M31 48C36 38 60 38 65 48C58 44 52 46 48 50C44 46 38 44 31 48Z" fill="#8F7A5E"/><path d="M14 36C30 34 66 34 82 36C70 30 62 28 58 26L50 6C48 4 46 6 46 8L40 26C34 28 26 30 14 36Z" fill="#6E8F64"' + SW + '/><g transform="translate(44 26) scale(.4)">' + HEAD.rose(FC.pink) + '</g><g transform="translate(56 30) scale(.32)">' + HEAD.daisy(FC.white) + '</g><g transform="translate(34 31) scale(.3)">' + HEAD.forget(FC.blue) + '</g>' + sleepy(42, 54, 55, 2.6) + blush(37, 59, 60) + '<path d="M46 62q2 1.4 4 0" fill="none"' + SW + '/><text x="68" y="52" font-size="11" font-family="Jost,sans-serif" fill="' + INK + '">z</text>',
    // 4 櫻花守護者
    '<g class="al tw"><g transform="translate(16 22) scale(.36)">' + HEAD.sakura(FC.pink) + '</g><g transform="translate(80 64) scale(.3)">' + HEAD.sakura(FC.pink) + '</g></g><circle cx="30" cy="30" r="9" fill="#F7B6C8"' + HAIRL + '/><circle cx="66" cy="30" r="9" fill="#F7B6C8"' + HAIRL + '/><path d="M26 58C24 40 34 32 48 32C62 32 72 40 70 58L66 72H30Z" fill="#F7B6C8"' + HAIRL + '/><path d="M30 80L40 70H56L66 80Z" fill="#FFFFFF"' + SW + '/><path d="M40 70L48 80L56 70" fill="none" stroke="#E58BA6" stroke-width="2"/><circle cx="48" cy="55" r="15" fill="' + SKIN + '"' + SW + '/><path d="M33 50C38 40 58 40 63 50C56 46 52 46 48 49C44 46 40 46 33 50Z" fill="#F7B6C8"/><g transform="translate(62 40) scale(.34)">' + HEAD.sakura(FC.white) + '</g>' + dots(42, 54, 56, 2.2) + blush(38, 58, 61) + '<path d="M46 62q2 1.6 4 0" fill="none"' + SW + '/>',
    // 5 森林小鹿
    '<path d="M34 30C30 22 26 18 22 12M30 24L24 22M60 30C64 22 68 18 72 12M64 24L70 22" fill="none" stroke="#B98458" stroke-width="3" stroke-linecap="round"/><ellipse cx="24" cy="14" rx="3.4" ry="2" fill="' + LEAF + '"/><ellipse cx="72" cy="13" rx="3.4" ry="2" fill="' + LEAF + '"/><ellipse cx="26" cy="40" rx="10" ry="6" transform="rotate(-24 26 40)" fill="#C49A68"' + SW + '/><ellipse cx="70" cy="40" rx="10" ry="6" transform="rotate(24 70 40)" fill="#C49A68"' + SW + '/><ellipse cx="48" cy="52" rx="20" ry="22" fill="#C49A68"' + SW + '/><ellipse cx="48" cy="64" rx="10" ry="8" fill="#F3DCC8"/><g fill="#FFF6EA"><circle cx="38" cy="38" r="2"/><circle cx="58" cy="40" r="2"/><circle cx="46" cy="34" r="1.6"/></g>' + dots(40, 56, 52, 3) + blush(34, 62, 59) + '<ellipse cx="48" cy="62" rx="3" ry="2" fill="#3B2E28"/>',
    // 6 星空圖書館管理員
    '<path d="M28 26L22 14L36 22ZM68 26L74 14L60 22Z" fill="#8790D2"' + SW + '/><ellipse cx="48" cy="50" rx="24" ry="27" fill="#8790D2"' + SW + '/><circle cx="39" cy="44" r="9" fill="#E6E8FF"/><circle cx="57" cy="44" r="9" fill="#E6E8FF"/><circle cx="39" cy="44" r="9" fill="none" stroke="#D9B45E" stroke-width="2"/><circle cx="57" cy="44" r="9" fill="none" stroke="#D9B45E" stroke-width="2"/><path d="M48 44h0" stroke="#D9B45E" stroke-width="2"/>' + dots(39, 57, 44, 3) + '<path d="M45.6 51h4.8L48 55Z" fill="#F0B65A"' + SW + '/><path d="M30 64L48 70L66 64V80L48 86L30 80Z" fill="#6A72BE"' + SW + '/><path d="M48 70V86" stroke="' + INK + '" stroke-width="1.4"/>' + star4(38, 76, 3, '#FFE08A') + star4(58, 76, 3, '#FFE08A') + star4(48, 18, 4, '#FFE08A', 'al tw'),
    // 7 海洋水母精靈
    '<g class="al float"><path class="al tent" d="M34 56C30 66 36 72 32 82M42 58C40 70 46 74 42 86M54 58C56 70 50 74 54 86M62 56C66 66 60 72 64 82" fill="none" stroke="#76C2D4" stroke-width="3" stroke-linecap="round"/><path d="M22 56C22 32 34 22 48 22C62 22 74 32 74 56C66 52 60 58 48 54C36 58 30 52 22 56Z" fill="#B8E8F2"' + SW + '/><path d="M32 34C36 28 42 26 46 26" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>' + happy(40, 56, 42, 3) + blush(35, 61, 47) + '<path d="M46 47q2 1.6 4 0" fill="none"' + SW + '/></g><circle cx="18" cy="30" r="3" fill="none" stroke="#76C2D4" stroke-width="1.4"/><circle cx="80" cy="44" r="2.4" fill="none" stroke="#76C2D4" stroke-width="1.4"/>',
    // 8 夏日煙火祭
    '<g class="al tw"><g transform="translate(24 26)">' + ring(10, 0, function (i) { return '<path d="M0-6V-14" stroke="' + (i % 2 ? '#F7B6C8' : '#FFE08A') + '" stroke-width="2" stroke-linecap="round"/>'; }) + '</g><g transform="translate(74 22)">' + ring(10, 0, function (i) { return '<path d="M0-5V-11" stroke="' + (i % 2 ? '#A9CFF2' : '#FFE08A') + '" stroke-width="2" stroke-linecap="round"/>'; }) + '</g></g><path d="M48 40C34 40 26 50 26 60C26 72 36 80 48 80C60 80 70 72 70 60C70 50 62 40 48 40Z" fill="#EE957A"' + SW + '/><path d="M30 62C36 58 60 58 66 62" fill="none" stroke="#FFF7EC" stroke-width="2"/><path d="M48 40L44 30L48 33L52 30Z" fill="#7FB46E"' + SW + '/>' + dots(40, 56, 56, 2.6) + blush(34, 62, 62) + '<path d="M45 64q3 2.4 6 0" fill="none"' + SW + '/><path d="M70 66L82 54" stroke="' + INK + '" stroke-width="1.6"/>' + star4(83, 52, 5, '#FFE08A', 'al tw'),
    // 9 魔法學院
    '<path d="M48 76L22 66V36L48 46Z" fill="#FFF7EC"' + SW + '/><path d="M48 76L74 66V36L48 46Z" fill="#FFF7EC"' + SW + '/><path d="M26 44l16 6M26 52l16 6M54 50l16-6M54 58l16-6" stroke="#C9B8B0" stroke-width="1.4"/><path d="M22 36C16 30 10 32 8 38C14 38 18 40 22 44ZM74 36C80 30 86 32 88 38C82 38 78 40 74 44Z" fill="#D8C2FF"' + SW + '/><path d="M48 46V76" stroke="' + INK + '" stroke-width="1.6"/>' + happy(36, 60, 58, 3) + blush(32, 64, 63) + '<path d="M28 34L48 18L68 34L48 40Z" fill="#A487CE"' + SW + '/><path d="M68 34V44" stroke="#D9B45E" stroke-width="1.6"/><circle cx="68" cy="45" r="2.4" fill="#D9B45E"/>' + star4(48, 10, 4, '#FFE08A', 'al tw') + star4(18, 22, 3, '#FFE08A', 'al tw'),
    // 10 黑貓魔女
    '<path d="M30 40L28 26L40 34ZM66 40L68 26L56 34Z" fill="#4A4250"' + SW + '/><ellipse cx="48" cy="56" rx="22" ry="19" fill="#4A4250"' + SW + '/><path d="M20 36C34 34 62 34 76 36C68 32 62 30 60 28L52 8C50 4 46 4 46 8L38 28C34 30 28 32 20 36Z" fill="#6C5A80"' + SW + '/><path d="M38 28C44 30 54 30 60 28" fill="none" stroke="#E7A6B8" stroke-width="3"/><path d="M58 18A5 5 0 1 0 62 24A4 4 0 1 1 58 18Z" fill="#FFE08A"/>' + dots(40, 56, 54, 2.8, '#FFE9A0') + blush(34, 62, 61) + '<path d="M47 59h2l-1 1.2z" fill="#F08AA2"/><path d="M45 62q1.5 1.4 3 0q1.5 1.4 3 0" fill="none" stroke="#C9C2CF" stroke-width="1.2" stroke-linecap="round"/>',
    // 11 紅茶與楓葉
    '<path class="al steam" d="M40 24c-3-4 3-7 0-11M50 24c-3-4 3-7 0-11" fill="none" stroke="#C9B8B0" stroke-width="2" stroke-linecap="round"/><path d="M70 50h4a8 8 0 0 1 0 16h-6" fill="none"' + SW + '/><path d="M22 40H74V58C74 72 64 80 48 80C32 80 22 72 22 58Z" fill="#FFF7EC"' + SW + '/><ellipse cx="48" cy="40" rx="26" ry="6" fill="#C46A3E"' + SW + '/><path d="M18 82H78" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round"/>' + dots(40, 56, 58, 2.6) + blush(34, 62, 64) + '<path d="M45 66q3 2.4 6 0" fill="none"' + SW + '/><path d="M60 22l3 5 5-2-1 5 5 2-5 3 2 4-5-1-2 5-2-5-5 1 2-4-5-3 5-2-1-5 5 2z" fill="#E8844F"' + SW + '/>',
    // 12 聖誕雪兔
    '<ellipse cx="38" cy="22" rx="7" ry="17" transform="rotate(-10 38 22)" fill="#FFFFFF"' + SW + '/><ellipse cx="58" cy="22" rx="7" ry="17" transform="rotate(10 58 22)" fill="#FFFFFF"' + SW + '/><ellipse cx="38" cy="23" rx="3.4" ry="12" transform="rotate(-10 38 23)" fill="#F9C4D2"/><ellipse cx="58" cy="23" rx="3.4" ry="12" transform="rotate(10 58 23)" fill="#F9C4D2"/><g fill="#7FB46E"' + SW + '><path d="M62 10C66 6 72 8 70 12C74 12 74 18 68 16C66 14 64 14 62 10Z"/></g><circle cx="64" cy="16" r="2.4" fill="#E2435E"/><circle cx="68" cy="18" r="2.2" fill="#E2435E"/><ellipse cx="48" cy="54" rx="24" ry="21" fill="#FFFFFF"' + SW + '/>' + dots(39, 57, 50, 2.6) + blush(33, 63, 57) + '<path d="M46.5 56h3l-1.5 1.6z" fill="#F08AA2"/><path d="M26 66C36 72 60 72 70 66L72 74C60 80 36 80 24 74Z" fill="#E2435E"' + SW + '/><path d="M60 74L64 88L70 84L66 72Z" fill="#E2435E"' + SW + '/><path d="M30 70l4 3M40 72l4 2M54 72l4-2M64 70l4-3" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>'
  ];
  A.boss = function (month, color) { return '<svg viewBox="0 0 96 96" class="tl-boss-svg" aria-hidden="true"><circle cx="48" cy="50" r="44" fill="' + (color || '#EEE') + '" opacity=".22"/>' + (BOSS[month] || BOSS[0]) + '</svg>'; };

  // ===================== 場景 =====================
  function sv(s) { return '<svg viewBox="0 0 120 110" aria-hidden="true">' + s + '</svg>'; }
  function book(x, y, w, h, c, r) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="1.6" fill="' + c + '"' + (r ? ' transform="rotate(' + r + ' ' + (x + w / 2) + ' ' + (y + h) + ')"' : '') + ' stroke="#5E4434" stroke-width=".8"/>'; }
  var SC = {
    rain: { wall: 'linear-gradient(180deg,#EADFCB,#DCCBB0)', desk: 'linear-gradient(180deg,#A47A55,#8A6243)', frame: '#7A5A40', day: 'linear-gradient(180deg,#B9C9D6,#D9E2E6)', night: 'linear-gradient(180deg,#2A3550,#41506E)', fx: 'rain',
      deco: sv('<path d="M12 10Q60 6 108 10V94H12Z" fill="#8A6243" stroke="#5E4434" stroke-width="1.2"/><path d="M16 36H104M16 64H104" stroke="#6E4C33" stroke-width="3" stroke-linecap="round"/>' +
        book(18, 15, 7, 20, '#E9A8B5') + book(26, 17, 6, 18, '#8FA98B') + book(33, 14, 8, 21, '#E3B76A') + book(42, 18, 5, 17, '#7FA3D6', 8) + '<path d="M62 35C60 26 66 20 72 22C70 28 66 32 62 35Z" fill="#9BC38A"/><path d="M64 35H76L74 28H66Z" fill="#E7A27E"/>' + book(82, 15, 7, 20, '#C98BB8') + book(90, 17, 6, 18, '#E9A8B5') +
        book(18, 43, 9, 20, '#7FA3D6') + book(28, 45, 6, 18, '#E3B76A') + book(35, 42, 7, 21, '#E9A8B5', -10) + '<circle cx="70" cy="54" r="7" fill="#FFF7EC" stroke="#5E4434" stroke-width="1"/><path d="M70 50v4l3 2" stroke="#5E4434" stroke-width="1.2" fill="none"/>' + book(85, 44, 6, 19, '#C98BB8') + book(92, 46, 8, 17, '#F6E7C8') +
        '<path d="M18 72H48V77H18ZM20 77H46V82H20ZM18 82H48V88H18Z" fill="#E3B76A" stroke="#5E4434" stroke-width=".8"/><path d="M20 77H46V82H20Z" fill="#8FA98B"/><path d="M18 82H48V88H18Z" fill="#E9A8B5"/>' + book(70, 72, 7, 16, '#7FA3D6') + book(78, 70, 6, 18, '#E3B76A', 6)) },
    cafe: { wall: 'linear-gradient(180deg,#FCE4E6,#F7D3D8)', desk: 'linear-gradient(180deg,#F6F0E6,#E8DCCB)', frame: '#E39AAC', day: 'linear-gradient(180deg,#CDE9F6,#FBEFF4)', night: 'linear-gradient(180deg,#3A3460,#6A5A86)', fx: '',
      deco: sv('<path d="M8 20Q60 26 112 20" fill="none" stroke="#E39AAC" stroke-width="2"/><g fill="#E39AAC"><path d="M12 21h11l-5.5 10z"/><path d="M36 23h11l-5.5 10z"/><path d="M60 23.6h11l-5.5 10z"/><path d="M84 22.6h11l-5.5 10z"/></g><g fill="#FFF7EE"><path d="M24 22h11l-5.5 10z"/><path d="M48 23.4h11l-5.5 10z"/><path d="M72 23.4h11l-5.5 10z"/><path d="M96 21.6h11l-5.5 10z"/></g>' +
        '<rect x="20" y="62" width="44" height="30" rx="5" fill="#FFF7EE" stroke="#E39AAC" stroke-width="1.2"/><rect x="20" y="62" width="44" height="9" rx="4" fill="#F6B6C6"/><path d="M20 76h44" stroke="#F6B6C6" stroke-width="4"/>' + strawberry(33, 58, 0.8) + strawberry(48, 57, 0.8) +
        '<path d="M78 66h22v18a8 8 0 0 1-8 8h-6a8 8 0 0 1-8-8z" fill="#FFFFFF" stroke="#E39AAC" stroke-width="2"/><path d="M100 70h4a5 5 0 0 1 0 10h-4" fill="none" stroke="#E39AAC" stroke-width="2"/><path d="M84 60c-2-4 2-6 0-10M92 60c-2-4 2-6 0-10" stroke="#C9B8B0" stroke-width="2" fill="none" stroke-linecap="round"/>') },
    class: { wall: 'linear-gradient(180deg,#F3EAD6,#E8DCC0)', desk: 'linear-gradient(180deg,#C9A06B,#B08550)', frame: '#8C7A5A', day: 'linear-gradient(180deg,#F6C99A,#F9E3C2)', night: 'linear-gradient(180deg,#2E3558,#56507A)', fx: 'leaf',
      deco: sv('<rect x="6" y="14" width="108" height="62" rx="5" fill="#3F5E4E" stroke="#B08550" stroke-width="4"/><path d="M16 30q20-3 40 0M16 40q28-2 56 0M16 50q15-2 30 0" stroke="#F3EAD6" stroke-width="2" stroke-linecap="round" opacity=".85" fill="none"/><text x="76" y="60" font-size="13" fill="#F6E7C8" font-family="Jost,sans-serif">E=mc²</text><rect x="20" y="76" width="18" height="4" rx="2" fill="#F3EAD6"/>' +
        '<circle cx="96" cy="94" r="10" fill="#FFFDF7" stroke="#8C7A5A" stroke-width="2"/><path d="M96 88v6l4 2" stroke="#3B302A" stroke-width="1.6" fill="none" stroke-linecap="round"/>') },
    jelly: { wall: 'linear-gradient(180deg,#14385A,#0C2440)', desk: 'linear-gradient(180deg,#22486A,#183652)', frame: '#4F86A8', day: 'linear-gradient(180deg,#3FA2C8,#1E6A96)', night: 'linear-gradient(180deg,#123E66,#0A2340)', fx: 'bubble',
      deco: sv('<g opacity=".92"><path d="M30 40a18 16 0 0 1 36 0q-9-3-18 0t-18 0z" fill="#FFB8D8"/><path d="M34 40c0 10-4 14 0 24M42 40c0 12 4 16 0 28M50 40c0 10-4 16 0 26M58 40c0 12 4 14 0 22M62 40c0 8-3 10 0 18" stroke="#FFB8D8" stroke-width="2" fill="none" stroke-linecap="round"/></g>' +
        '<g opacity=".85"><path d="M78 22a13 11 0 0 1 26 0q-6.5-2-13 0t-13 0z" fill="#B8E8FF"/><path d="M81 22c0 8-3 10 0 18M88 22c0 9 3 12 0 20M95 22c0 8-3 11 0 18M101 22c0 7 2 9 0 14" stroke="#B8E8FF" stroke-width="1.8" fill="none" stroke-linecap="round"/></g>' +
        '<g opacity=".75"><path d="M84 70a9 8 0 0 1 18 0q-4.5-1.6-9 0t-9 0z" fill="#E8C8FF"/><path d="M87 70c0 6-2 8 0 13M93 70c0 7 2 9 0 14M99 70c0 6-2 8 0 12" stroke="#E8C8FF" stroke-width="1.5" fill="none" stroke-linecap="round"/></g>') },
    goth: { wall: 'linear-gradient(180deg,#2A1A26,#1C1018)', desk: 'linear-gradient(180deg,#3A2232,#2A1724)', frame: '#D8A877', day: 'linear-gradient(180deg,#B88AA8,#E8C2D4)', night: 'linear-gradient(180deg,#1A1028,#3A2046)', fx: 'rain',
      deco: sv('<path d="M60 92V40M44 92h32M60 40c-14 0-18-10-18-18M60 40c14 0 18-10 18-18M60 40V18" stroke="#D8A877" stroke-width="3" fill="none" stroke-linecap="round"/><rect x="38" y="12" width="8" height="12" rx="2" fill="#FFF4E8"/><rect x="56" y="8" width="8" height="12" rx="2" fill="#FFF4E8"/><rect x="74" y="12" width="8" height="12" rx="2" fill="#FFF4E8"/>' +
        '<g fill="#FFD27A"><path d="M42 12c-2-3 2-6 0-8 3 2 4 5 0 8zM60 8c-2-3 2-6 0-8 3 2 4 5 0 8zM78 12c-2-3 2-6 0-8 3 2 4 5 0 8z"/></g><g transform="translate(104 62) scale(.5)">' + HEAD.rose(FC.pink) + '</g><g transform="translate(16 72) scale(.44)">' + HEAD.rose(FC.wine) + '</g>') },
    neon: { wall: 'linear-gradient(180deg,#22264A,#171A36)', desk: 'linear-gradient(180deg,#30355E,#24284A)', frame: '#7FF6FF', day: 'linear-gradient(180deg,#8FB8FF,#FF9FCF)', night: 'linear-gradient(180deg,#120E2E,#3A1E58)', fx: 'rain',
      deco: sv('<rect x="14" y="16" width="92" height="34" rx="12" fill="none" stroke="#FF6FB5" stroke-width="3"/><text x="60" y="40" text-anchor="middle" font-size="16" font-weight="500" fill="#FF9FCF" font-family="Jost,sans-serif" letter-spacing="3">NEON</text>' +
        '<rect x="22" y="62" width="76" height="34" rx="6" fill="#0E1030" stroke="#7FF6FF" stroke-width="2"/><path d="M28 70h30M28 77h46M28 84h22" stroke="#7FF6C8" stroke-width="2" stroke-linecap="round"/><rect x="54" y="96" width="12" height="6" rx="2" fill="#7FF6FF"/>') },
    rabbit: { wall: 'linear-gradient(180deg,#EEF3E2,#DCE7CC)', desk: 'linear-gradient(180deg,#B89270,#9C7756)', frame: '#8A7050', day: 'linear-gradient(180deg,#BFE3C8,#E8F4DA)', night: 'linear-gradient(180deg,#1F3A30,#3A5A48)', fx: 'leaf',
      deco: sv('<path d="M10 92h44" stroke="#8A7050" stroke-width="3" stroke-linecap="round"/><path d="M18 92v-12h16v12" fill="#C98B6A"/><path d="M26 80c-8-8-8-18 0-24 8 6 8 16 0 24z" fill="#7FA37A"/><path d="M26 80c-12-2-16-10-14-18 8 2 14 10 14 18zM26 80c12-2 16-10 14-18-8 2-14 10-14 18z" fill="#9BC38A"/>' +
        '<g transform="translate(70 50)"><ellipse cx="18" cy="34" rx="18" ry="14" fill="#FFFFFF"/><circle cx="18" cy="16" r="11" fill="#FFFFFF"/><path d="M12 8c-3-10-2-18 2-18s4 10 2 18zM22 8c-1-10 1-18 5-17s2 10-1 18z" fill="#FFFFFF"/><path d="M13 6c-2-7-1-12 1-12s2 6 1 12z" fill="#F6B6C6"/><circle cx="14" cy="15" r="1.6" fill="#3B302A"/><circle cx="22" cy="15" r="1.6" fill="#3B302A"/><circle cx="18" cy="19" r="1.4" fill="#F08AA2"/></g>') },
    star: { wall: 'linear-gradient(180deg,#1C2050,#121540)', desk: 'linear-gradient(180deg,#3B3C80,#2B2C66)', frame: '#E5C779', day: 'linear-gradient(180deg,#5A64C8,#9C8BE0)', night: 'linear-gradient(180deg,#0A0C24,#232A6A)', fx: 'star',
      deco: sv('<path d="M92 16a14 14 0 1 0 10 24 11 11 0 1 1-10-24z" fill="#FFF0B8"/><g transform="rotate(-12 34 40)"><rect x="18" y="30" width="34" height="22" rx="3" fill="#B6A9FF"/><path d="M35 30v22" stroke="#3B3C80" stroke-width="2"/><path d="M22 36h9M22 41h9M39 36h9M39 41h9" stroke="#3B3C80" stroke-width="1.4" stroke-linecap="round"/></g>' +
        '<g transform="rotate(10 78 76)"><rect x="64" y="66" width="30" height="20" rx="3" fill="#88D7EC"/><path d="M79 66v20" stroke="#3B3C80" stroke-width="2"/></g>' + star4(20, 84, 5, '#FFE9A8') + star4(104, 68, 3.4, '#FFE9A8') + star4(60, 16, 3.4, '#FFE9A8')) }
  };
  A.SC = SC;

  // ===================== 線條圖示 =====================
  A.IC = {
    focus: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 1.5M10 2.5h4',
    tasks: 'M4 6.5l2 2 3.5-3.5M12 7h8M4 13.5l2 2 3.5-3.5M12 14h8M5 20h.01M12 20h8',
    sound: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14a2 2 0 0 1 2-2h1v7H6a2 2 0 0 1-2-2zM20 14a2 2 0 0 0-2-2h-1v7h1a2 2 0 0 0 2-2z',
    garden: 'M12 21v-6M12 15c-4 0-6.5-2.6-6.5-6.5 4 0 6.5 2.6 6.5 6.5zM12 12.5c0-4 2.3-7.5 6.5-8 0 4.2-2.6 7.5-6.5 8zM6 21h12',
    stats: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    play: 'M8 5.5v13l10.5-6.5z', pause: 'M8 5v14M16 5v14', stop: 'M6.5 6.5h11v11h-11z', skip: 'M6 5.5l9 6.5-9 6.5zM18 5.5v13', reset: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v4.5h4.5',
    plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', check: 'M5 12.5l4.2 4.2L19 7', x: 'M6 6l12 12M18 6L6 18', edit: 'M4 20h4l10-10-4-4L4 16zM13.5 6.5l4 4', trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13',
    full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', note: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
    user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0', chat: 'M4.5 5.5h15v10h-8l-4.5 3.5v-3.5h-2.5z', shield: 'M12 3.5l7 3v5.5c0 4.5-3 7.5-7 8.5-4-1-7-4-7-8.5V6.5z',
    pal: 'M12 3.5a8.5 8.5 0 1 0 0 17c1.3 0 1.9-.8 1.9-1.7 0-1.3-1.2-1.6-1.2-2.8 0-1 .8-1.7 1.9-1.7h2.1c2.3 0 3.8-1.6 3.8-3.9C20.5 6.7 16.7 3.5 12 3.5zM7.5 12h.01M9.5 8h.01M14 7h.01',
    face: 'M12 20.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM12 9.5V13l2 1.2M8 4.5l-2-1M16 4.5l2-1', export: 'M12 15V4M7.5 8.5 12 4l4.5 4.5M5 14v5.5h14V14', import: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 14v5.5h14V14',
    dew: 'M12 3.5c3.4 4.4 6 7.6 6 10.6a6 6 0 0 1-12 0c0-3 2.6-6.2 6-10.6zM9.5 14.5a2.6 2.6 0 0 0 2.5 2.5', bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
    book: 'M4 5.5c3-1 5.5-1 8 1 2.5-2 5-2 8-1v13c-3-1-5.5-1-8 1-2.5-2-5-2-8-1zM12 6.5v13', paw: 'M12 20c-3 0-5-1.6-5-3.6S9.5 12 12 12s5 2.4 5 4.4-2 3.6-5 3.6zM6.5 11a1.8 2.2 0 1 0 0-.1M17.5 11a1.8 2.2 0 1 0 0-.1M9.5 7.5a1.8 2.2 0 1 0 0-.1M14.5 7.5a1.8 2.2 0 1 0 0-.1',
    sofa: 'M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3zM5 18v2M19 18v2', gift: 'M4 10h16v4H4zM5.5 14h13v6h-13zM12 10v10M12 10c-1.5-4-6-4.5-6-2s4 2 6 2zM12 10c1.5-4 6-4.5 6-2s-4 2-6 2z',
    flag: 'M5 21V4M5 4c4-2 7 2 11 0v8c-4 2-7-2-11 0', sparkle: 'M12 3l1.8 5.4L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.6zM18.5 16l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z', lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', seed: 'M12 20c-4-2-6-6-5-10 1-3.5 4-5.5 5-6.5 1 1 4 3 5 6.5 1 4-1 8-5 10zM12 20V9',
    leaf: 'M5 19c0-8 6-14 14-14 0 8-6 14-14 14zM5 19l7-7', heart: 'M12 20C5 15 3.5 11.8 3.5 9a4.3 4.3 0 0 1 8.5-1.6A4.3 4.3 0 0 1 20.5 9c0 2.8-1.5 6-8.5 11z', moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
    // 陪讀動作
    read: 'M4 5.5c3-1 5.5-1 8 1 2.5-2 5-2 8-1v13c-3-1-5.5-1-8 1-2.5-2-5-2-8-1zM12 6.5v13', write: 'M4 20h4l10-10-4-4L4 16z', pc: 'M4 5h16v11H4zM2 19h20', tea: 'M5 9h11v5a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5zM16 10h2a2.5 2.5 0 0 1 0 5h-2M9 3c-1 1.5 1 2.5 0 4M12.5 3c-1 1.5 1 2.5 0 4',
    tidy: 'M4 20h16M6 20V9h12v11M9 9V5h6v4', music: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z', plant: 'M12 20v-8M12 12c-4 0-6-3-6-6 4 0 6 3 6 6zM12 14c4 0 6-3 6-6-4 0-6 3-6 6zM8 20h8',
    doze: 'M14 4h5l-5 6h5M8 10h4l-4 5h4M4 16h3l-3 4h3', wait: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
    // 研究方向
    scholar: 'M4 5.5c3-1 5.5-1 8 1 2.5-2 5-2 8-1v13c-3-1-5.5-1-8 1-2.5-2-5-2-8-1zM12 6.5v13', lingo: 'M5 19L15 9M14 4l1 3 3 1-3 1-1 3-1-3-3-1 3-1zM19 12l.6 1.4L21 14l-1.4.6L19 16l-.6-1.4L17 14l1.4-.6z',
    artist: 'M19.5 4.5c-2.6.4-6.3 3.4-9 7.2l2.3 2.3c3.8-2.7 6.8-6.4 6.7-9.5zM10 13c-2.5 0-4 1.5-4 4 0 1.2-.8 2-2 2.5 3 1.5 8 .5 8-4z', engineer: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1',
    writer: 'M16 3.5l4.5 4.5L9 19.5H4.5V15zM13.5 6l4.5 4.5', gardener: 'M5 19c0-8 6-14 14-14 0 8-6 14-14 14zM5 19l7-7', traveler: 'M7 3.5h10M7 20.5h10M8 3.5c0 5 8 5 8 8.5s-8 3.5-8 8.5M16 3.5c0 5-8 5-8 8.5s8 3.5 8 8.5', alchemist: 'M9.5 3.5h5M10 3.5v5L5 18a2 2 0 0 0 1.8 2.8h10.4A2 2 0 0 0 19 18l-5-9.5v-5M7.5 14h9',
    // 音軌
    t_cat: 'M7 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM10 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM14 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 20c-3 0-5-1.5-5-3.5S9.5 12 12 12s5 2.5 5 4.5-2 3.5-5 3.5z',
    t_rain: 'M7 14a4.5 4.5 0 0 1 .6-9 5.5 5.5 0 0 1 10.4 2A3.5 3.5 0 0 1 17 14zM8 17l-1 3M12 17l-1 3M16 17l-1 3', t_fire: 'M12 21c-4 0-6.5-2.6-6.5-6 0-4 4-6 4-10 3 2 4.5 4.5 4.5 7 1-1 1.5-2 1.5-3 2 2 3 4 3 6 0 3.4-2.5 6-6.5 6z',
    t_thunder: 'M13 3L5 13h6l-1 8 8-10h-6z', t_birds: 'M3 13c3-3 6-3 9 0 3-3 6-3 9 0M6 8c2-2 4-2 6 0', t_cafe: 'M5 9h11v5a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5zM16 10h2a2.5 2.5 0 0 1 0 5h-2M9 3c-1 1.5 1 2.5 0 4M12.5 3c-1 1.5 1 2.5 0 4',
    t_page: 'M4 5.5c3-1 5.5-1 8 1 2.5-2 5-2 8-1v13c-3-1-5.5-1-8 1-2.5-2-5-2-8-1zM12 6.5v13', t_library: 'M3.5 9.5L12 4l8.5 5.5M5 9.5v9M9.5 9.5v9M14.5 9.5v9M19 9.5v9M3 20.5h18',
    t_waves: 'M3 9c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 19c2-2 4-2 6 0s4 2 6 0 4-2 6 0', t_wind: 'M3 9h12a3 3 0 1 0-3-3M3 14h16a3 3 0 1 1-3 3M3 19h8',
    t_keys: 'M3 7h18v11H3zM6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M7 14h10', t_clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
    // 徽章
    b_first: 'M12 7.5c-4.4 0-7.5 2.9-7.5 6.4S7.6 20.5 12 20.5s7.5-3.1 7.5-6.6S16.4 7.5 12 7.5zM12 7.5V4.5M9 6.5c1-.9 2-1.2 3-1M15 6.5c-1-.9-2-1.2-3-1', b_star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
    b_sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4', b_moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
    b_wave: 'M3 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 19c2-2 4-2 6 0s4 2 6 0 4-2 6 0M12 3v7', b_fire: 'M12 21c-4 0-6.5-2.6-6.5-6 0-4 4-6 4-10 3 2 4.5 4.5 4.5 7 1-1 1.5-2 1.5-3 2 2 3 4 3 6 0 3.4-2.5 6-6.5 6z',
    b_clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', b_crown: 'M4 18h16M5 18L3.5 7.5 9 11l3-6 3 6 5.5-3.5L19 18z', b_note: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
    b_ribbon: 'M12 13a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM9 12.5L7 20l5-2.5 5 2.5-2-7.5', b_target: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01'
  };
  ['garden', 'paw', 'sofa', 'face', 'sparkle', 'leaf', 'heart', 'gift', 'flag', 'book', 'dew', 'seed'].forEach(function (k) { A.IC['b_' + k] = A.IC[k]; });
  A.BADGE_IC = { first: 'b_first', s10: 'b_first', s100: 'b_crown', deep: 'b_wave', early: 'b_sun', night: 'b_moon', streak7: 'b_fire', streak30: 'b_fire', goal10: 'b_target', task50: 'b_star', h10: 'b_clock', h100: 'b_crown', mixer: 'b_note',
    f1: 'b_seed', f10: 'b_garden', f40: 'b_leaf', f80: 'b_sparkle', p5: 'b_paw', p20: 'b_paw', p40: 'b_heart', d5: 'b_sofa', d20: 'b_gift', face6: 'b_face', face13: 'b_face', sc8: 'b_flag', boss: 'b_ribbon', m3: 'b_ribbon', m12: 'b_crown', lv10: 'b_star', lv30: 'b_book', lv50: 'b_sparkle' };

  // ===================== 時光研究所新增的圖 =====================
  // 改名或換了 id 的造型（舊 id 保留給以前存的檔）；月份限定造型是原造型重新上色再加裝飾
  var BASE = { jellyglobe: 'jelly', shortcake: 'cake', starmoon: 'moon', ice: 'hourglass', sakurawatch: 'bunny', jellybell: 'jelly' };
  FACE.jellyglobe = FACE.jelly; FACE.shortcake = FACE.cake; FACE.starmoon = FACE.moon;
  function tint(base, map, extra) {
    var F = FACE[base];
    return { d: function (u) { var s = F.d(u); Object.keys(map).forEach(function (c) { s = s.split(c).join(map[c]); }); return s + (extra ? extra(u) : ''); }, s: F.s };
  }
  function flake(x, y, r, c) {
    return '<g class="al tw" stroke="' + (c || '#FFFFFF') + '" stroke-width="1.4" stroke-linecap="round" fill="none"><path d="M' + x + ' ' + f1(y - r) + 'V' + f1(y + r) + 'M' + f1(x - r * 0.87) + ' ' + f1(y - r / 2) + 'L' + f1(x + r * 0.87) + ' ' + f1(y + r / 2) + 'M' + f1(x - r * 0.87) + ' ' + f1(y + r / 2) + 'L' + f1(x + r * 0.87) + ' ' + f1(y - r / 2) + '"/></g>';
  }
  function heartPath(x, y, s, fill, stroke) { return '<path transform="translate(' + x + ' ' + y + ') scale(' + s + ')" d="M0 -3C-2.4-5.4-5-4.2-5-2C-5 0-2.4 1.6 0 3.4C2.4 1.6 5 0 5-2C5-4.2 2.4-5.4 0-3Z" fill="' + fill + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="1"' : '') + '/>'; }
  FACE.ice = tint('hourglass', { '#C99A6E': '#BFD8EC', '#B98760': '#9FC0DE', '#F2C98B': '#DDF0FB', '#E7B46E': '#A9D4F0', '#E6F4F8': '#F4FBFF', '#FFF3D6': '#FFFFFF' },
    function () { return flake(24, 42, 7, '#9FC0DE') + flake(152, 62, 5.4, '#9FC0DE') + flake(26, 130, 4.6, '#BFD8EC') + flake(150, 136, 6.4, '#9FC0DE') + flake(88, 8, 4, '#BFD8EC'); });
  FACE.sakurawatch = tint('bunny', { '#F2D48A': '#F9CADA', '#D9B45E': '#E79AB2', '#FFFDF6': '#FFF7F9' },
    function () {
      var fl = [[34, 92, 0.52, 'pink'], [142, 92, 0.52, 'white'], [52, 154, 0.4, 'white'], [124, 154, 0.44, 'pink'], [26, 54, 0.34, 'pink']];
      return fl.map(function (f, i) { return '<g class="al float" style="animation-delay:' + f1(-i * 0.9) + 's"><g transform="translate(' + f[0] + ' ' + f[1] + ') scale(' + f[2] + ')">' + HEAD.sakura(FC[f[3]]) + '</g></g>'; }).join('') +
        '<g class="al tw"><path d="M150 40c3-2 6 0 5 3-3 1-5 0-5-3z" fill="#F7B6C8"/><path d="M18 120c3-2 6 0 5 3-3 1-5 0-5-3z" fill="#F7B6C8"/></g>';
    });
  FACE.jellybell = tint('jelly', { '#D9B48A': '#EAE0F8', '#B8875E': '#C9B6E8', '#E7A6B8': '#9FD6E8', '#5FAED6': '#7C86DE', '#BFE9F6': '#DDF4FB', '#F3DDB4': '#E9E2F6' },
    function () {
      var pearls = ''; for (var i = 0; i < 7; i++) pearls += '<circle cx="' + (64 + i * 8) + '" cy="26" r="2.6" fill="#FFFFFF" stroke="#C9B6E8" stroke-width="1"/>';
      return '<circle cx="88" cy="18" r="5.4" fill="none" stroke="#D9B45E" stroke-width="2.6"/>' + pearls + star4(30, 60, 4.4, '#FFF3B8', 'al tw') + star4(148, 100, 3.6, '#FFF3B8', 'al tw') + star4(140, 40, 2.8, '#FFF3B8', 'al tw');
    });
  // 哥德愛心鐘：黑色蕾絲包住的心形鐘，心裡的玫瑰色液體隨進度上升，下面掛一顆會擺的小愛心
  function heartPt(t, s, cx, cy) { var x = 16 * Math.pow(Math.sin(t), 3), y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t); return [cx + x * s, cy - y * s]; }
  function heartD(s, cx, cy) { var d = ''; for (var i = 0; i < 80; i++) { var p = heartPt(i / 80 * Math.PI * 2, s, cx, cy); d += (i ? 'L' : 'M') + f1(p[0]) + ' ' + f1(p[1]); } return d + 'Z'; }
  FACE.heart = {
    d: function (u) {
      var H = heartD(3.7, 88, 84), lace = '', roman = [['XII', 88, 83], ['III', 121, 102], ['VI', 88, 130], ['IX', 55, 102]];
      for (var i = 0; i < 34; i++) { var p = heartPt(i / 34 * Math.PI * 2, 4.08, 88, 84.6); lace += '<circle cx="' + f1(p[0]) + '" cy="' + f1(p[1]) + '" r="5.2" fill="#2A2228"/><circle cx="' + f1(p[0]) + '" cy="' + f1(p[1]) + '" r="1.5" fill="#F7D6E0"/>'; }
      return '<defs><clipPath id="hc' + u + '"><path d="' + H + '"/></clipPath><linearGradient id="hg' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E06A92"/><stop offset="1" stop-color="#8E2E52"/></linearGradient></defs>' +
        '<g class="an swing"><path d="M88 146V163" stroke="#2A2228" stroke-width="1.6"/>' + heartPath(88, 166, 1.3, '#E86A8E', '#2A2228') + '</g>' +
        lace + '<path d="' + H + '" fill="#FCEAF0" stroke="#2A2228" stroke-width="2.2"/>' +
        '<g clip-path="url(#hc' + u + ')"><g data-k="hl"><g class="al wave"><path d="M0 0Q12-6 24 0T48 0T72 0T96 0T120 0T144 0T168 0T192 0V140H0Z" fill="url(#hg' + u + ')" opacity=".88"/></g></g>' +
        '<path d="M42 66C46 54 56 48 66 50" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".75"/></g>' +
        '<path d="' + heartD(3.25, 88, 84) + '" fill="none" stroke="#E7A6B8" stroke-width="1.1" stroke-dasharray="1 4"/>' +
        roman.map(function (r) { return '<text x="' + r[1] + '" y="' + r[2] + '" text-anchor="middle" font-size="9.5" font-family="\'Cormorant Garamond\',\'Noto Serif TC\',serif" font-weight="600" fill="#2A2228" opacity=".8">' + r[0] + '</text>'; }).join('') +
        '<g data-k="hh"><path d="M88 102L78 92" stroke="#2A2228" stroke-width="3.2" stroke-linecap="round"/></g>' +
        '<g data-k="hand"><path d="M88 102V78" stroke="#2A2228" stroke-width="2.4" stroke-linecap="round"/>' + heartPath(88, 74, 1.1, '#E86A8E', '#2A2228') + '</g>' +
        '<circle cx="88" cy="102" r="5" fill="#2A2228"/><circle cx="88" cy="102" r="2" fill="#F7D6E0"/>' +
        '<g transform="translate(88 58)"><path d="M0 0C-8-9-20-9-19-1C-18 6-6 5 0 1Z" fill="#2A2228"/><path d="M0 0C8-9 20-9 19-1C18 6 6 5 0 1Z" fill="#2A2228"/><path d="M-2 2L-6 9L-3 8L-1 11Z M2 2L6 9L3 8L1 11Z" fill="#2A2228"/><rect x="-4" y="-4" width="8" height="8" rx="3" fill="#3A3038"/><circle r="1.7" fill="#E86A8E"/></g>' +
        '<g transform="translate(34 46) scale(.62)">' + HEAD.rose(['#3E2A36', '#1C1218']) + '</g><g transform="translate(144 50) scale(.56)">' + HEAD.rose(FC.wine) + '</g>' +
        '<path d="M26 54C22 62 26 70 30 74M150 58C154 66 150 74 146 78" fill="none" stroke="#2A2228" stroke-width="1.4" stroke-linecap="round"/>' +
        star4(22, 24, 4.4, '#F7D6E0', 'al tw') + star4(156, 28, 3.6, '#F7D6E0', 'al tw') + star4(154, 132, 3, '#F7D6E0', 'al tw') + star4(20, 128, 3.4, '#F7D6E0', 'al tw');
    },
    s: function (el, p) {
      q(el, 'hl').forEach(function (e) { e.setAttribute('transform', 'translate(0 ' + f1(150 - 116 * p) + ')'); });
      q(el, 'hand').forEach(function (e) { e.setAttribute('transform', 'rotate(' + f1(p * 360) + ' 88 102)'); });
      q(el, 'hh').forEach(function (e) { e.setAttribute('transform', 'rotate(' + f1(p * 30) + ' 88 102)'); });
    }
  };
  A.face = function (id, p, cls) {
    var k = FACE[id] ? id : 'flower', b = BASE[k]; uid++;
    return '<div class="tl-face fc-' + (b || k) + (b ? ' fc-' + k : '') + (cls ? ' ' + cls : '') + '" data-face="' + k + '" data-p="' + (p || 0) + '"><svg viewBox="0 0 176 176" aria-hidden="true">' + FACE[k].d('f' + uid) + '</svg></div>';
  };

  // ---- 新花形：百合、薄荷 ----
  HEAD.lilium = function (c) {
    return ring(6, 0, function (i) {
      var sc = i % 2 ? ' transform="scale(.88)"' : '';
      return '<g' + sc + '><path d="M0 0C-5.4-4-6.4-10.4-3.2-15.4L0-17.6L3.2-15.4C6.4-10.4 5.4-4 0 0Z" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1.1" stroke-linejoin="round"/><path d="M0-3V-13.4" stroke="' + c[1] + '" stroke-width=".9" opacity=".55"/><circle cx="-1.3" cy="-7.4" r=".65" fill="' + c[1] + '"/><circle cx="1.4" cy="-9.6" r=".65" fill="' + c[1] + '"/></g>';
    }) + ring(6, 0, function () { return '<path d="M0 0L1.6-9.4" stroke="#9BBF6A" stroke-width=".8"/><ellipse cx="1.8" cy="-10" rx="1.5" ry=".8" fill="#E8964C" transform="rotate(30 1.8 -10)"/>'; }) + '<circle r="2.3" fill="#D8E9A8" stroke="#9BBF6A" stroke-width=".8"/>';
  };
  HEAD.mint = function (c) {
    var lf = function (x, y, r, s) { var t = ' transform="translate(' + x + ' ' + y + ') rotate(' + r + ') scale(' + s + ')"'; return '<path' + t + ' d="M0 0C-5.4-2-7.4-8-5.2-13.4C-3.4-11.6-1.4-12.6 0-15.4C1.4-12.6 3.4-11.6 5.2-13.4C7.4-8 5.4-2 0 0Z" fill="#A6DDB0" stroke="#5FA86F" stroke-width="1.1" stroke-linejoin="round"/><path' + t + ' d="M0-1V-12.4M0-5l-3-3M0-8l3-3" stroke="#5FA86F" stroke-width=".8" fill="none"/>'; };
    var spike = function (x, y) { var s = ''; for (var i = 0; i < 5; i++) s += '<circle cx="' + f1(x + (i % 2 ? 1.3 : -1.3)) + '" cy="' + f1(y - i * 2.3) + '" r="1.7" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width=".7"/>'; return s; };
    return lf(-6, 9, -42, 1) + lf(6, 9, 42, 1) + lf(0, 7, 0, 1.1) + lf(-4, -1, -22, 0.68) + lf(5, -1, 26, 0.68) + spike(0, -7) + spike(-6.4, -3) + spike(6.4, -3);
  };
  // ---- 植物六個階段：0 種子、1 發芽、2 幼苗、3 花苞、4 綻放、5 成熟（可以收成） ----
  A.plant = function (fid, stage, cls) {
    var f = fparts(fid), c = FC[f.c], st = Math.max(0, Math.min(5, stage | 0)), s = '<ellipse cx="30" cy="68" rx="24" ry="7" fill="#C49A73"' + SW + '/><path d="M12 66q6-3 12 0M34 67q6-3 12 0" fill="none" stroke="#A97D58" stroke-width="1.4" stroke-linecap="round"/>';
    var Y1 = [0, 58, 44, 34, 30, 28], Y2 = [0, 56, 40, 30, 28, 26], Y3 = [0, 54, 38, 28, 24, 22];
    if (st === 0) s += '<ellipse cx="30" cy="64" rx="3.6" ry="2.6" fill="#8A6244"' + SW + '/>' + star4(38, 56, 3, '#FFE9A0', 'al tw');
    if (st >= 1) s += '<path d="M30 66C30 ' + Y1[st] + ' 30 ' + Y2[st] + ' 30 ' + Y3[st] + '" fill="none" stroke="' + STEM + '" stroke-width="2.6" stroke-linecap="round"/>';
    if (st === 1) s += '<path d="M30 56C24 56 21 52 21 48C26 48 30 52 30 56ZM30 56C36 56 39 52 39 48C34 48 30 52 30 56Z" fill="' + LEAF + '"' + SW + '/>';
    if (st >= 2) s += '<path d="M30 58C21 58 16 52 15 46C23 46 29 51 30 58Z" fill="' + LEAF + '"' + SW + '/><path d="M30 50C39 50 44 44 45 38C37 38 31 43 30 50Z" fill="' + LEAF + '"' + SW + '/>';
    if (st === 3) s += '<path d="M30 30C24 26 24 16 30 10C36 16 36 26 30 30Z" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="1.3"/><path d="M30 31C26 30 24 27 24 24L30 27L36 24C36 27 34 30 30 31Z" fill="' + LEAF + '"' + SW + '/>';
    if (st === 4) s += '<g class="al sway2"><g transform="translate(30 20) scale(.86)">' + HEAD[f.t](c, f.c) + '</g></g>' + star4(48, 14, 3, '#FFF3B8', 'al tw');
    if (st === 5) s += '<circle cx="30" cy="20" r="21" fill="#FFF3B8" opacity=".4" class="al tw"/><path d="M30 46C24 42 18 40 13 33M30 42C36 38 42 36 47 29" fill="none" stroke="' + STEM + '" stroke-width="1.8" stroke-linecap="round"/>' +
      '<g transform="translate(12 31) scale(.5)">' + HEAD[f.t](c, f.c) + '</g><g transform="translate(48 27) scale(.46)">' + HEAD[f.t](c, f.c) + '</g>' +
      '<g class="al sway2"><g transform="translate(30 18) scale(1.06)">' + HEAD[f.t](c, f.c) + '</g></g>' + star4(50, 10, 3.6, '#FFF3B8', 'al tw') + star4(10, 18, 3, '#FFF3B8', 'al tw') + star4(54, 46, 2.4, '#FFF3B8', 'al tw');
    return '<svg viewBox="0 0 60 76" class="tl-plant st' + st + ' ' + (cls || '') + '" aria-hidden="true">' + s + '</svg>';
  };

  // ---- 新寵物：水母、小熊、小龍 ----
  PAL.jelly = { berry: ['#FBB8CF', '#FFE3EC', '#F27A9E', '#FFFFFF'], soda: ['#BDEFFF', '#E9FBFF', '#7FCFEA', '#FFFFFF'], moon: ['#FFF1B8', '#FFFBE6', '#E9CF7A', '#FFFFFF'], lilac: ['#D9C6F2', '#F2EBFC', '#AF92DA', '#FFFFFF'], star: ['#6A7FD0', '#AFC0F2', '#3F4F9A', '#FFE08A'] };
  PAL.bear = { mint: ['#BDEBD6', '#F0FBF5', '#F7B8C4', '#86CFB0'], honey: ['#F2C27A', '#FFF1DA', '#F7B8C4', '#D99A4A'], choco: ['#9A6A4E', '#E3C4A8', '#F7B8C4', '#7A4E36'], milk: ['#FFFDF6', '#FFFFFF', '#F7B8C4', '#E9DCCB'], sakura: ['#FBD3DF', '#FFF2F6', '#F49AB4', '#F49AB4'] };
  PAL.dragon = { star: ['#6A7FD0', '#C9D2F6', '#FFE08A', '#FFE08A'], mint: ['#9FDCC0', '#E6FAF0', '#FFF3B8', '#5FB894'], peach: ['#FFC2A8', '#FFF0E6', '#FFE08A', '#F09C78'], snow: ['#F4F6FB', '#FFFFFF', '#BFD8EC', '#A9C2DA'], ember: ['#E8806A', '#FFE0C2', '#FFD27A', '#C2503E'] };
  PET.jelly = function (C, k) {
    var t = '';
    [22, 28, 34, 40].forEach(function (x, i) { t += '<path class="al tent" style="animation-delay:' + f1(-i * 0.5) + 's" d="M' + x + ' 37C' + (x - 2.4) + ' 43 ' + (x + 2.4) + ' 47 ' + x + ' 53" fill="none" stroke="' + C[2] + '" stroke-width="2.2" stroke-linecap="round"/>'; });
    return '<g class="al float">' + t + '<path d="M14 38C12 22 22 12 32 12C42 12 52 22 50 38C46 36 42 39 38 37C34 39 30 39 26 37C22 39 18 36 14 38Z" fill="' + C[0] + '" fill-opacity=".94"' + PW + '/>' +
      '<path d="M20 23C22 18 26 16 30 15.6" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>' +
      (k === 'star' ? star4(23, 21, 2.4, C[3]) + star4(43, 25, 2, C[3]) + star4(37, 17, 1.6, C[3]) : '<circle cx="42" cy="20" r="2" fill="' + C[1] + '"/><circle cx="45" cy="25" r="1.3" fill="' + C[1] + '"/>') +
      (k === 'moon' ? '<path d="M39 15a4 4 0 1 0 3.4 6 3.2 3.2 0 1 1-3.4-6z" fill="#E9CF7A"/>' : '') + (k === 'berry' ? strawberry(44, 18, 0.32) : '') +
      face(28, 6, k === 'star') + '</g>';
  };
  PET.bear = function (C, k) {
    return body(C) + '<circle cx="19" cy="14" r="5.4" fill="' + C[0] + '"' + PW + '/><circle cx="45" cy="14" r="5.4" fill="' + C[0] + '"' + PW + '/><circle cx="19" cy="14" r="2.6" fill="' + C[2] + '"/><circle cx="45" cy="14" r="2.6" fill="' + C[2] + '"/>' +
      '<ellipse cx="32" cy="25" rx="15" ry="12.6" fill="' + C[0] + '"' + PW + '/>' +
      '<ellipse cx="32" cy="29.6" rx="6" ry="4.2" fill="' + C[1] + '"' + PW + '/><ellipse cx="32" cy="28" rx="2.2" ry="1.5" fill="#3B2E28"/>' +
      (k === 'mint' ? '<path d="M38 13.4c1-4 5-5 7-3-2 .4-4 1.4-7 3z" fill="#7FC4A0"' + PW + '/>' : '') +
      (k === 'honey' ? '<path d="M41 41c0-3 2-5 5-5s5 2 5 5z" fill="#FFD27A"' + PW + '/><path d="M42 38h8" stroke="' + O + '" stroke-width="1"/>' : '') +
      (k === 'sakura' ? '<g transform="translate(42 13) scale(.3)">' + HEAD.sakura(FC.pink) + '</g>' : '') +
      (k === 'milk' ? '<path d="M26 40q6 4 12 0" fill="none" stroke="#F49AB4" stroke-width="2" stroke-linecap="round"/>' : '') +
      face(23.6, 6.2, false, false) + '<path d="M30 31.2q2 1.6 4 0" fill="none" stroke="' + O + '" stroke-width="1.2" stroke-linecap="round"/>';
  };
  PET.dragon = function (C, k) {
    return '<path d="M44 44C54 46 58 40 56 34C60 33 61 30 59 27C57 30 55 31 53 32C54 38 50 41 44 40Z" fill="' + C[0] + '"' + PW + '/>' +
      '<g class="al earw"><path d="M19 34C9 31 7 21 12 16C14 22 18 25 23 28Z" fill="' + C[1] + '"' + PW + '/></g><path d="M45 34C55 31 57 21 52 16C50 22 46 25 41 28Z" fill="' + C[1] + '"' + PW + '/>' +
      body(C) +
      '<path d="M23 14L20 4L27 11Z" fill="' + C[2] + '"' + PW + '/><path d="M41 14L44 4L37 11Z" fill="' + C[2] + '"' + PW + '/>' +
      '<ellipse cx="32" cy="25" rx="15" ry="12.4" fill="' + C[0] + '"' + PW + '/>' +
      '<path d="M28 13.6l2-3.4 2 3.4 2-3.4 2 3.4" fill="' + C[3] + '"' + PW + '/>' +
      (k === 'star' ? star4(23, 19, 1.8, C[3]) + star4(41, 19, 1.4, C[3]) : '<circle cx="23" cy="19" r="1.3" fill="' + C[3] + '"/><circle cx="41" cy="20" r="1" fill="' + C[3] + '"/>') +
      '<ellipse cx="32" cy="29.6" rx="6.4" ry="4" fill="' + C[1] + '"/><circle cx="30" cy="28.6" r=".7" fill="#3B2E28"/><circle cx="34" cy="28.6" r=".7" fill="#3B2E28"/>' +
      face(24.2, 6.2, false, false) + '<path d="M30 31.6q2 1.6 4 0" fill="none" stroke="' + O + '" stroke-width="1.2" stroke-linecap="round"/>' +
      (k === 'ember' ? '<path class="al flick" d="M57 25c-2-3 0-5 1-7 1 2 3 4 1 7z" fill="#FFC85E"/>' : '') + (k === 'snow' ? flake(48, 10, 3, '#A9C2DA') : '');
  };
  // ---- 寵物配件：依動物決定戴的位置（頭頂、側邊、眼睛、脖子、手上） ----
  var ANC = { cat: [12, 24.5, 35, 42, 14], bunny: [15, 26, 37, 41, 16], puppy: [13, 24.6, 36, 42, 15], hamster: [18, 30.5, 41, 43, 20], chick: [17, 30, 40, 42, 20], fox: [13, 24.4, 36, 42, 15],
    owl: [13, 27, 38, 43, 16], hedgehog: [14, 27.4, 38, 42, 18], jelly: [12, 28, 37, 42, 15], bear: [12.5, 23.6, 36, 41, 13], dragon: [12, 24.2, 36, 42, 15] };
  function bowP(c1, c2) { return '<path d="M0 0C-6-5-9-1-7 2C-5 4-2 2 0 0C2 2 5 4 7 2C9-1 6-5 0 0Z" fill="' + c1 + '"' + PW + '/><circle r="1.7" fill="' + c2 + '"/>'; }
  function star5(r, fill) { var d = ''; for (var i = 0; i < 10; i++) { var a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; d += (i ? 'L' : 'M') + f1(rr * Math.cos(a)) + ' ' + f1(rr * Math.sin(a)); } return '<path d="' + d + 'Z" fill="' + fill + '"' + PW + '/>'; }
  function scarf(c, c2, extra) { return '<path d="M-13-2C-6 2 6 2 13-2L13 3C6 7-6 7-13 3Z" fill="' + c + '"' + PW + '/><path d="M6 3l1.6 9 4.4-1-1.8-8" fill="' + c + '"' + PW + '/><path d="M-8 1v4M-3 2v4M2 2v4M7 1v4" stroke="' + c2 + '" stroke-width=".9"/>' + (extra || ''); }
  function crownOf(list) { return list.map(function (f, i) { var x = (i - (list.length - 1) / 2) * 5; return '<g transform="translate(' + f1(x) + ' ' + f1(Math.abs(x) * 0.22 - 1) + ') scale(.2)">' + HEAD[f[0]](FC[f[1]]) + '</g>'; }).join(''); }
  var ACC = {
    'a-bow': ['side', bowP('#F5AFC4', '#E58BA6')],
    'a-flower': ['side', '<g transform="scale(.34)">' + HEAD.daisy(FC.white) + '</g>'],
    'a-scarf': ['neck', scarf('#F2838B', '#CF5560')],
    'a-glasses': ['eye', '<g fill="none" stroke="#6B5646" stroke-width="1.3"><circle cx="-6.2" r="4.2"/><circle cx="6.2" r="4.2"/><path d="M-2 0h4M-10.4-1l-3-1.4M10.4-1l3-1.4"/></g><circle cx="-7.6" cy="-1.6" r="1" fill="#fff" opacity=".85"/><circle cx="4.8" cy="-1.6" r="1" fill="#fff" opacity=".85"/>'],
    'a-beret': ['top', '<path d="M-12 1C-12-6-4-9 2-9C9-9 13-5 12 1C6-1-6-1-12 1Z" fill="#B4566E"' + PW + '/><path d="M1-9l1-3" stroke="#6B5646" stroke-width="1.6" stroke-linecap="round"/>'],
    'a-straw': ['top', '<ellipse cy="1" rx="15" ry="3.6" fill="#F2D48A"' + PW + '/><path d="M-8 1C-8-7 8-7 8 1Z" fill="#F2D48A"' + PW + '/><path d="M-8-1C-3 1 3 1 8-1" stroke="#F2838B" stroke-width="2"/>'],
    'a-crown': ['top', crownOf([['daisy', 'pink'], ['cosmos', 'white'], ['daisy', 'yellow'], ['cosmos', 'pink'], ['daisy', 'white']])],
    'a-star': ['side', star5(4.6, '#FFE08A')],
    'acc-1': ['side', flake(0, 0, 4.6, '#8FBEE0') + '<circle r="1.4" fill="#fff"/>'],
    'acc-2': ['side', bowP('#8A5A44', '#F5AFC4') + '<circle cx="-4.4" cy="-.6" r=".7" fill="#F5AFC4"/><circle cx="4.4" cy="-.6" r=".7" fill="#F5AFC4"/>'],
    'acc-3': ['top', crownOf([['rose', 'pink'], ['rose', 'red'], ['rose', 'white'], ['rose', 'red'], ['rose', 'pink']])],
    'acc-4': ['side', '<g transform="scale(.32)">' + HEAD.sakura(FC.pink) + '</g><g transform="translate(5 4) scale(.2)">' + HEAD.sakura(FC.white) + '</g>'],
    'acc-5': ['top', '<path d="M-6 0C-8-6-11-8-13-13M-10-6l-5-.4M-8-3l-4 2M6 0C8-6 11-8 13-13M10-6l5-.4M8-3l4 2" fill="none" stroke="#C49A68" stroke-width="2" stroke-linecap="round"/>'],
    'acc-6': ['top', '<path d="M-10 1C-8-6-4-12 4-14C2-10 6-4 10 1Z" fill="#6A7FD0"' + PW + '/>' + star4(0, -5, 2, '#FFE08A') + star4(5, -1, 1.4, '#FFE08A') + '<circle cx="4" cy="-14" r="2" fill="#FFE08A"' + PW + '/>'],
    'acc-7': ['side', '<path d="M-4 0C-4-4-2-5 0-5C2-5 4-4 4 0C2-1-2-1-4 0Z" fill="#F9B8D6"' + PW + '/><path d="M-2 0v3M0 0v4M2 0v3" stroke="#F9B8D6" stroke-width="1" stroke-linecap="round"/>'],
    'acc-8': ['hand', '<path d="M0 0L-4 10" stroke="#C49A68" stroke-width="2" stroke-linecap="round"/><circle cy="-4" r="7" fill="#FFF7EC"' + PW + '/><path d="M-4-6c2 2 6 2 7-2" stroke="#EE957A" stroke-width="2" fill="none"/><circle cx="2" cy="-1" r="1.6" fill="#76C2D4"/>'],
    'acc-9': ['top', '<ellipse cy="1" rx="14" ry="3.4" fill="#5A4C80"' + PW + '/><path d="M-8 1C-6-6-2-12 6-17C3-10 6-4 8 1Z" fill="#5A4C80"' + PW + '/><path d="M-7-2C-2 0 3 0 7-2" stroke="#FFE08A" stroke-width="1.8"/>' + star4(1, -7, 1.8, '#FFE08A')],
    'acc-10': ['top', '<path d="M-13 3C-10-4 10-4 13 3" fill="none" stroke="#2A2228" stroke-width="2"/><path d="M-11-1L-12-10L-5-4Z" fill="#2A2228"/><path d="M11-1L12-10L5-4Z" fill="#2A2228"/><path d="M-10-3l-.6-4.4 3 2.4z" fill="#F5AFC4"/><path d="M10-3l.6-4.4-3 2.4z" fill="#F5AFC4"/>'],
    'acc-11': ['neck', scarf('#D4845A', '#A85A34', '<path d="M-3 4l1.4-2 1.6 1.4 1.4-2 .4 2.6 2-.4-1.6 2.2 1 1.6-3-.6v2h-1v-2l-3 .6 1-1.6Z" fill="#E2435E"/>')],
    'acc-12': ['top', '<path d="M-10 0C-8-8-1-12 6-11C9-10 11-6 12-1L9 0C8-4 6-6 3-6C1-3 2-1 3 0Z" fill="#E2435E"' + PW + '/><rect x="-11" y="-1" width="16" height="4" rx="2" fill="#fff"' + PW + '/><circle cx="11" cy="0" r="2.4" fill="#fff"' + PW + '/>']
  };
  A.ACC = ACC;
  function accFor(sp, id) {
    var a = ACC[id]; if (!a) return '';
    var n = ANC[sp] || ANC.cat, x = 32, y = n[0];
    if (a[0] === 'eye') y = n[1]; else if (a[0] === 'neck') y = n[2]; else if (a[0] === 'side') { x = n[3]; y = n[4]; } else if (a[0] === 'hand') { x = 51; y = 42; }
    return '<g class="tl-acc" transform="translate(' + x + ' ' + y + ')">' + a[1] + '</g>';
  }
  A.pet = function (id, cls, acc) {
    var a = String(id || '').split('-'), sp = PET[a[0]] ? a[0] : 'cat', P = PAL[sp], k = P[a[1]] ? a[1] : Object.keys(P)[0];
    return '<svg viewBox="0 0 64 56" class="tl-petsvg sp-' + sp + ' ' + (cls || '') + '" aria-hidden="true">' + PET[sp](P[k], k) + (acc ? accFor(sp, acc) : '') + '</svg>';
  };
  A.acc = function (id, cls) { var a = ACC[id]; return '<svg viewBox="-16 -18 32 32" class="tl-accsvg ' + (cls || '') + '" aria-hidden="true">' + (a ? a[1] : '') + '</svg>'; };

  // ---- 限定家具：星辰書架（六月）、楓葉茶具（十一月） ----
  DEC.starshelf = '<path d="M5 6H35V36H5Z" fill="#3B3C80"' + SW + '/><path d="M5 16H35M5 26H35" stroke="' + INK + '" stroke-width="1.4"/>' + book(8, 8, 4, 8, '#B6A9FF') + book(13, 9, 3, 7, '#FFE08A') + book(17, 8, 4, 8, '#88D7EC') +
    '<circle cx="28" cy="12" r="3.4" fill="#FFF0B8"/><path d="M29.6 9.2a3.4 3.4 0 1 0 1.6 4.6 2.6 2.6 0 1 1-1.6-4.6z" fill="#E9CF7A"/>' + book(8, 18, 3, 8, '#F7B6C8') + book(12, 19, 4, 7, '#B6A9FF', -8) +
    '<circle cx="27" cy="22" r="3.4" fill="#C9D2F6" stroke="' + INK + '" stroke-width="1"/><path d="M24 22h6" stroke="' + INK + '" stroke-width=".6"/>' + book(8, 28, 6, 7, '#88D7EC') + book(15, 28, 4, 7, '#FFE08A') + star4(29, 31, 3, '#FFE9A8', 'al tw') + star4(36, 4, 2.4, '#FFE9A8', 'al tw');
  DEC.mapletea = '<path class="al steam" d="M13 14c-2-3 2-5 0-8" fill="none" stroke="#C9B8B0" stroke-width="1.4" stroke-linecap="round"/><path d="M4 18H22V28Q22 34 16 34H10Q4 34 4 28Z" fill="#FFF7EC"' + SW + '/><path d="M22 21h2.6a3.6 3.6 0 0 1 0 7.2H22" fill="none"' + SW + '/><path d="M2 35H24" stroke="' + INK + '" stroke-width="1.6" stroke-linecap="round"/>' +
    '<path d="M13 24l1.4-2.6 1.4 2 1.6-1-.4 2.6 2 .4-2 1.4.8 1.6-2.4-.4-.6 2-1.4-1.6-1.6 1.6-.4-2-2.4.4 1-1.6-2-1.4 2-.4-.4-2.6 1.6 1z" fill="#D4845A"/>' +
    '<path d="M28 26c-2-6 4-10 8-6-1 4-4 6-8 6z" fill="#E2735A"' + SW + '/><path d="M30 34l2-8" stroke="#A85A34" stroke-width="1.2"/><path d="M26 34c0-3 2-4 4-4" fill="none" stroke="#E8A04C" stroke-width="1.6"/>';

  // ---- 場景：新增 14 個（和風茶室、雪夜木屋、玻璃別墅、便利商店、香水工坊、櫻花庭院、自訂房間與 7 個月份限定） ----
  function lantern(x, y, c) { return '<g class="al tw" style="animation-duration:3.4s"><ellipse cx="' + x + '" cy="' + (y + 8) + '" rx="7" ry="9" fill="' + c + '" stroke="#8A3040" stroke-width="1"/><path d="M' + (x - 7) + ' ' + (y + 8) + 'h14M' + (x - 6) + ' ' + (y + 4) + 'h12M' + (x - 6) + ' ' + (y + 12) + 'h12" stroke="#8A3040" stroke-width=".6"/><rect x="' + (x - 3) + '" y="' + (y - 2) + '" width="6" height="2.4" fill="#3B302A"/><rect x="' + (x - 3) + '" y="' + (y + 16.6) + '" width="6" height="2.4" fill="#3B302A"/></g>'; }
  function bottle(x, y, kind, c) {
    if (kind === 0) return '<path d="M' + x + ' ' + y + 'h12v-10q0-4-4-5v-3h-4v3q-4 1-4 5z" fill="' + c + '" stroke="#3B302A" stroke-width="1"/><circle cx="' + (x + 6) + '" cy="' + (y - 20) + '" r="2.4" fill="#D8B07A"/>';
    if (kind === 1) return '<circle cx="' + (x + 6) + '" cy="' + (y - 6) + '" r="6.6" fill="' + c + '" stroke="#3B302A" stroke-width="1"/><rect x="' + (x + 4) + '" y="' + (y - 17) + '" width="4" height="5" fill="#D8B07A" stroke="#3B302A" stroke-width=".8"/>';
    return heartPath(x + 6, y - 6, 1.8, c, '#3B302A') + '<rect x="' + (x + 4.4) + '" y="' + (y - 16) + '" width="3.2" height="4" fill="#D8B07A"/>';
  }
  function flowers(list, t) { return list.map(function (f) { return '<g transform="translate(' + f[0] + ' ' + f[1] + ') scale(' + f[2] + ')">' + HEAD[t || f[4] || 'sakura'](FC[f[3]]) + '</g>'; }).join(''); }
  function shelfLine(y, c) { return '<path d="M8 ' + y + 'H112" stroke="' + c + '" stroke-width="3" stroke-linecap="round"/>'; }
  SC.washitsu = { wall: 'linear-gradient(180deg,#F1E6CF,#E6D5B4)', desk: 'repeating-linear-gradient(90deg,#C9CF94 0 30px,#BCC386 30px 32px)', frame: '#6E5238', day: 'linear-gradient(180deg,#DCE8D2,#F3EFE0)', night: 'linear-gradient(180deg,#26344A,#3E4A62)', fx: 'leaf',
    deco: sv('<rect x="14" y="8" width="34" height="68" rx="2" fill="#F8F1E2" stroke="#6E5238" stroke-width="1.4"/><rect x="12" y="5" width="38" height="5" rx="2" fill="#6E5238"/><rect x="12" y="74" width="38" height="5" rx="2" fill="#6E5238"/><path d="M18 54L26 40L31 47L36 37L44 54Z" fill="#9AA6A0" opacity=".8"/><circle cx="38" cy="24" r="5" fill="#E8806A" opacity=".85"/><path d="M20 62h22M20 66h14" stroke="#6E5238" stroke-width="1" opacity=".45"/>' +
      '<path d="M66 96Q62 84 68 78H86Q92 84 88 96Z" fill="#4E5E78" stroke="#3B302A" stroke-width="1"/><path d="M77 78C75 64 70 54 64 48M77 78C79 62 86 52 94 46M77 78V56" stroke="#6E8F64" stroke-width="1.6" fill="none"/>' +
      flowers([[64, 47, 0.32, 'red', 'camellia'], [94, 45, 0.28, 'white'], [77, 54, 0.26, 'violet', 'bell']]) + '<path d="M58 100H110" stroke="#6E5238" stroke-width="3" stroke-linecap="round"/><path d="M98 98Q98 92 104 92Q110 92 110 98Z" fill="#7FA37A" stroke="#3B302A" stroke-width="1"/>') };
  SC.snowcabin = { wall: 'repeating-linear-gradient(180deg,#B98A62 0 14px,#A87A54 14px 16px)', desk: 'linear-gradient(180deg,#8A6243,#6E4C33)', frame: '#F4F6FB', day: 'linear-gradient(180deg,#C9D8EA,#EEF3FA)', night: 'linear-gradient(180deg,#1E2A48,#3A4A70)', fx: 'snow',
    deco: sv('<path d="M10 110V42H80V110" fill="#C9C2BA" stroke="#5E4434" stroke-width="1.4"/><path d="M6 42H84V34H6Z" fill="#8A6243" stroke="#5E4434" stroke-width="1.2"/><path d="M24 110V68Q24 58 36 58H54Q66 58 66 68V110Z" fill="#3A2A22"/>' +
      '<path d="M10 54h14M66 54h14M10 66h14M66 66h14M10 78h14M66 78h14M10 90h14M66 90h14M17 42v12M73 42v12M17 66v12M73 66v12M17 90v12M73 90v12" stroke="#A89F96" stroke-width="1"/>' +
      '<g class="al flick"><path d="M34 106C28 98 34 90 38 82C40 90 46 92 44 82C52 90 56 100 50 106Z" fill="#FFB050"/><path d="M38 106C36 100 40 96 42 92C44 96 47 100 45 106Z" fill="#FFE08A"/></g><path d="M28 106H62" stroke="#6E4C33" stroke-width="4" stroke-linecap="round"/>' +
      '<rect x="15" y="24" width="5" height="10" fill="#FFF7EC"/><path class="al flick" d="M17.5 24c-1.5-2 0-4 0-5 1 1 2 3 0 5z" fill="#FFC85E"/><rect x="66" y="22" width="5" height="12" fill="#FFF7EC"/><path class="al flick" d="M68.5 22c-1.5-2 0-4 0-5 1 1 2 3 0 5z" fill="#FFC85E"/><path d="M30 34c4-6 10-6 14-2 4-4 10-4 14 2" fill="#6E8F64"/>' +
      '<path d="M94 6v10" stroke="#5E4434" stroke-width="1"/><path d="M89 16h10v18l6 4c3 2 1 7-3 6l-13-4Z" fill="#E2435E" stroke="#5E4434" stroke-width="1"/><path d="M89 16h10v5H89z" fill="#fff"/>' + flake(106, 60, 5, '#FFFFFF') + flake(98, 84, 4, '#FFFFFF')) };
  SC.seaglass = { wall: 'linear-gradient(180deg,#EAF4F6,#D6E8EC)', desk: 'linear-gradient(180deg,#F3EDE2,#E2D6C2)', frame: '#FFFFFF', day: 'linear-gradient(180deg,#BFE6F6 0 52%,#7FC4DE 52%,#5FAED6)', night: 'linear-gradient(180deg,#1C2A52 0 52%,#2A4A78 52%,#1E3A62)', fx: 'none',
    deco: sv(shelfLine(40, '#C9B79A') + shelfLine(80, '#C9B79A') + '<path d="M20 38H52L46 30H26Z" fill="#7FA3D6" stroke="#3B4A6A" stroke-width="1"/><path d="M36 30V6" stroke="#5E4434" stroke-width="1.4"/><path d="M37 8L50 26H37Z" fill="#FFFFFF" stroke="#7FA3D6" stroke-width="1"/><path d="M35 10L24 26H35Z" fill="#F7B6C8" stroke="#E58BA6" stroke-width="1"/>' +
      '<path d="M70 38V22Q70 18 74 16V10H80V16Q84 18 84 22V38Z" fill="#CDEBF6" fill-opacity=".7" stroke="#7FA3B8" stroke-width="1"/><path d="M70 38V30Q77 27 84 30V38Z" fill="#F3DDB4"/><rect x="74" y="7" width="6" height="4" fill="#C49A73"/>' +
      '<path d="M98 38l2-6 2 6 6 0-5 3 2 6-5-4-5 4 2-6-5-3z" fill="#FFAE9A" stroke="#EB7D69" stroke-width=".8"/>' +
      '<path d="M16 78Q22 66 28 78Z" fill="#FFE6D6" stroke="#E0B8A0" stroke-width="1"/><path d="M19 77l3-9M22 77v-9M25 77l-3-9" stroke="#E0B8A0" stroke-width=".8"/><path d="M40 78c0-6 10-6 10 0z" fill="#F9C4D2" stroke="#E58BA6" stroke-width="1"/><circle cx="62" cy="73" r="5" fill="#FFF7EC" stroke="#C9B79A" stroke-width="1"/><path d="M62 73a2.5 2.5 0 1 1 2 2" fill="none" stroke="#C9B79A" stroke-width=".8"/>' +
      '<path d="M96 48v8" stroke="#8C7A5A" stroke-width="1"/><circle cx="96" cy="64" r="9" fill="#9FD6E8" fill-opacity=".7" stroke="#5FAED6" stroke-width="1.2"/><path d="M87 64h18M96 55v18" stroke="#C49A73" stroke-width=".8"/>') };
  SC.konbini = { wall: 'linear-gradient(180deg,#F4F7FA,#E2E8EE)', desk: 'linear-gradient(180deg,#DCE3EA,#C2CCD6)', frame: '#9AA8B8', day: 'linear-gradient(180deg,#B9C9D6,#D9E2E6)', night: 'linear-gradient(180deg,#141A30,#2A2E50)', fx: 'rain',
    deco: sv('<rect x="6" y="8" width="56" height="96" rx="3" fill="#E6F6FA" stroke="#7F98AE" stroke-width="1.4"/><rect x="9" y="11" width="50" height="90" fill="#D6F0F8" opacity=".6"/><path d="M6 38H62M6 70H62" stroke="#7F98AE" stroke-width="1.4"/>' +
      [[12, '#7FC4A0'], [20, '#F2838B'], [28, '#FFE08A'], [36, '#7FA3D6'], [44, '#F7B6C8'], [52, '#BDEBD6']].map(function (b) { return '<rect x="' + b[0] + '" y="18" width="6" height="18" rx="2" fill="' + b[1] + '"/><rect x="' + (b[0] + 1.5) + '" y="14" width="3" height="5" fill="#fff"/>'; }).join('') +
      [12, 20, 28, 36, 44, 52].map(function (x, i) { return '<rect x="' + x + '" y="54" width="6" height="14" rx="1.4" fill="' + ['#E8806A', '#76C2D4', '#94BE86', '#F2D48A', '#A487CE', '#F7B6C8'][i] + '"/>'; }).join('') +
      [12, 26, 40].map(function (x, i) { return '<path d="M' + x + ' 100V84l6-4 6 4v16Z" fill="#FFFFFF" stroke="#7F98AE" stroke-width=".8"/><rect x="' + (x + 2) + '" y="90" width="8" height="5" fill="' + ['#7FA3D6', '#F2838B', '#94BE86'][i] + '"/>'; }).join('') +
      '<path d="M70 42H114M70 72H114M70 102H114" stroke="#9AA8B8" stroke-width="2"/><rect x="72" y="4" width="40" height="12" rx="3" fill="#2A2E50"/><text x="92" y="13" text-anchor="middle" font-size="8" fill="#7FF6C8" font-family="Jost,sans-serif" letter-spacing="1">24H</text>' +
      '<rect x="74" y="24" width="12" height="18" rx="3" fill="#FFB050"/><rect x="88" y="26" width="12" height="16" rx="3" fill="#76C2D4"/><rect x="101" y="28" width="11" height="14" rx="3" fill="#F7B6C8"/>' +
      [74, 88, 102].map(function (x) { return '<path d="M' + x + ' 72L' + (x + 5.5) + ' 61L' + (x + 11) + ' 72Z" fill="#fff" stroke="#9AA8B8" stroke-width=".8"/><rect x="' + (x + 2.5) + '" y="67" width="6" height="5" fill="#3B4A3A"/>'; }).join('') +
      [74, 88, 102].map(function (x, i) { return '<path d="M' + x + ' 88h10l-1 14h-8z" fill="' + ['#F2838B', '#FFE08A', '#7FC4A0'][i] + '" stroke="#9AA8B8" stroke-width=".8"/><path d="M' + x + ' 91h10" stroke="#fff" stroke-width="1.4"/>'; }).join('')) };
  SC.perfumery = { wall: 'linear-gradient(180deg,#3E2E4A,#2C2036)', desk: 'linear-gradient(180deg,#6E4C5E,#523848)', frame: '#D8B07A', day: 'linear-gradient(180deg,#C9A8E0,#F2D6E8)', night: 'linear-gradient(180deg,#1E1430,#3E2650)', fx: 'star',
    deco: sv(shelfLine(44, '#D8B07A') + shelfLine(84, '#D8B07A') + '<path d="M14 2v10M30 2v14M104 2v12" stroke="#8C7A5A" stroke-width="1"/><path d="M10 12C12 20 18 20 18 12Z" fill="#9BC38A"/><path d="M26 16C28 24 34 24 34 16Z" fill="#B79BE0"/><path d="M100 14C102 22 108 22 108 14Z" fill="#F7B6C8"/>' +
      bottle(40, 42, 0, '#F7B6C8') + bottle(56, 42, 1, '#B79BE0') + bottle(72, 42, 2, '#9FD6E8') + bottle(86, 42, 0, '#FFE08A') +
      bottle(12, 82, 1, '#9FDCC0') + bottle(28, 82, 2, '#E86A8E') + bottle(44, 82, 0, '#C9B6F0') + '<path d="M70 82Q70 70 82 70H96Q108 70 108 82Z" fill="#2A2228"/><ellipse cx="89" cy="71" rx="13" ry="3" fill="#9FDCC0"/><circle class="al tw" cx="85" cy="66" r="2.2" fill="#C9F2E2"/><circle class="al tw" cx="93" cy="62" r="1.6" fill="#C9F2E2"/>' +
      star4(62, 10, 3, '#FFE9A8', 'al tw') + star4(84, 20, 2.4, '#FFE9A8', 'al tw')) };
  SC.sakuragarden = { wall: 'linear-gradient(180deg,#FFF1F4,#FBE0E8)', desk: 'linear-gradient(180deg,#C9A27A,#A9805A)', frame: '#B48A6A', day: 'linear-gradient(180deg,#CDEAF8,#FDE8EF)', night: 'linear-gradient(180deg,#2A2A52,#5A4A7A)', fx: 'petal',
    deco: sv('<path d="M120 8C100 14 86 22 70 40M92 18C90 28 92 36 98 44M78 32C70 34 62 32 56 26" stroke="#6E4C3E" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      flowers([[70, 40, 0.36, 'pink'], [56, 26, 0.32, 'white'], [98, 44, 0.34, 'pink'], [84, 24, 0.3, 'peach'], [106, 14, 0.3, 'pink'], [64, 34, 0.24, 'white'], [92, 34, 0.26, 'pink'], [114, 8, 0.24, 'white']]) +
      '<path d="M30 4V22" stroke="#8C7A5A" stroke-width="1"/><path d="M22 34C22 24 26 20 30 20C34 20 38 24 38 34Z" fill="#CDEBF6" fill-opacity=".85" stroke="#7FA3B8" stroke-width="1.2"/><path d="M24 30q6 3 12 0" stroke="#F2838B" stroke-width="1.6" fill="none"/><path d="M30 34v6" stroke="#8C7A5A" stroke-width=".8"/><g class="al sway2"><rect x="27" y="40" width="6" height="16" fill="#FFF7EC" stroke="#E39AAC" stroke-width=".8"/></g>' +
      '<path d="M10 92H70" stroke="#B48A6A" stroke-width="3" stroke-linecap="round"/><path d="M22 90l18-16" stroke="#C49A68" stroke-width="1.2"/><circle cx="26" cy="86" r="4" fill="#BDEBD6"/><circle cx="31" cy="82" r="4" fill="#FFF7EC"/><circle cx="36" cy="78" r="4" fill="#F7B6C8"/><ellipse cx="54" cy="89" rx="10" ry="2.6" fill="#FFF7EC" stroke="#B48A6A" stroke-width="1"/><path d="M50 88q4-6 8 0" fill="#7FA37A"/>') };
  SC.custom = { wall: 'linear-gradient(180deg,#EADFCB,#DCCBB0)', desk: 'linear-gradient(180deg,#A47A55,#8A6243)', frame: '#7A5A40', day: 'linear-gradient(180deg,#B9C9D6,#D9E2E6)', night: 'linear-gradient(180deg,#2A3550,#41506E)', fx: 'rain',
    deco: sv('<rect x="22" y="10" width="76" height="60" rx="4" fill="#D9A576" stroke="#5E4434" stroke-width="1.4"/><rect x="28" y="16" width="64" height="48" fill="#FFF7EC"/><path d="M28 56L46 38L58 50L68 42L92 60V64H28Z" fill="#BFD8C2"/><circle cx="76" cy="28" r="6" fill="#FFE08A"/><path d="M40 92H80" stroke="#5E4434" stroke-width="3" stroke-linecap="round"/><path d="M50 90L52 80H68L70 90Z" fill="#E7A27E"/><path d="M60 80C56 72 52 70 48 70M60 80C64 72 68 70 72 70M60 80V68" stroke="#7FA86F" stroke-width="1.6" fill="none"/>') };
  SC.choco = { wall: 'linear-gradient(180deg,#F6E6DA,#EBD2BF)', desk: 'linear-gradient(180deg,#7A4E36,#5E3A28)', frame: '#8A5A44', day: 'linear-gradient(180deg,#F9DCC8,#FBEFE6)', night: 'linear-gradient(180deg,#3A2A36,#5E4250)', fx: 'none',
    deco: sv(shelfLine(52, '#8A5A44') + shelfLine(94, '#8A5A44') + '<path d="M30 10V50M18 50H42" stroke="#D9B45E" stroke-width="1.6"/><ellipse cx="30" cy="22" rx="10" ry="2.4" fill="#FFF7EC" stroke="#D9B45E"/><ellipse cx="30" cy="36" rx="14" ry="3" fill="#FFF7EC" stroke="#D9B45E"/>' +
      '<circle cx="26" cy="18" r="3" fill="#F7B6C8"/><circle cx="33" cy="18" r="3" fill="#8A5A44"/><circle cx="22" cy="32" r="3.4" fill="#BDEBD6"/><circle cx="30" cy="31" r="3.4" fill="#F7B6C8"/><circle cx="38" cy="32" r="3.4" fill="#8A5A44"/>' +
      '<g transform="translate(58 20)"><ellipse cx="10" cy="24" rx="9" ry="8" fill="#7A4E36"/><circle cx="10" cy="13" r="6" fill="#7A4E36"/><ellipse cx="7" cy="4" rx="2" ry="6" fill="#7A4E36"/><ellipse cx="13" cy="4" rx="2" ry="6" fill="#7A4E36"/><circle cx="8" cy="12" r=".9" fill="#FFF7EC"/><circle cx="12" cy="12" r=".9" fill="#FFF7EC"/><path d="M4 20h12" stroke="#F5AFC4" stroke-width="2"/></g>' +
      heartPath(97, 40, 2.4, '#E2435E', '#8A3040') + '<path d="M90 30l14 0" stroke="#FFE08A" stroke-width="1.4"/>' +
      '<path d="M18 80H34V86Q34 92 26 92Q18 92 18 86Z" fill="#FFF7EC" stroke="#8A5A44" stroke-width="1.2"/><path d="M34 82h3a3 3 0 0 1 0 6h-3" fill="none" stroke="#8A5A44"/>' +
      '<path d="M46 80H62V86Q62 92 54 92Q46 92 46 86Z" fill="#FFF7EC" stroke="#8A5A44" stroke-width="1.2"/><path d="M62 82h3a3 3 0 0 1 0 6h-3" fill="none" stroke="#8A5A44"/>' +
      '<path d="M78 92C76 82 82 76 92 76C102 76 108 82 106 92Z" fill="#F5AFC4" stroke="#8A5A44" stroke-width="1.2"/><path d="M106 84l8-6" stroke="#8A5A44" stroke-width="2.4" stroke-linecap="round"/><path d="M84 76Q92 70 100 76Z" fill="#FFF7EC" stroke="#8A5A44"/>') };
  SC.rosehouse = { wall: 'linear-gradient(180deg,#E8F2E2,#D2E4C8)', desk: 'linear-gradient(180deg,#B8A48A,#9C8870)', frame: '#F2F2EC', day: 'linear-gradient(180deg,#D8EEF2,#F2F8EE)', night: 'linear-gradient(180deg,#22304A,#3A4A62)', fx: 'rain',
    deco: sv('<path d="M10 110V40Q10 6 60 6Q110 6 110 40V110" fill="#E6F4F8" fill-opacity=".5" stroke="#F2F2EC" stroke-width="3"/><path d="M60 6V110M10 52H110M35 10V110M85 10V110" stroke="#F2F2EC" stroke-width="2"/>' +
      '<path d="M14 110C20 92 12 78 22 62C30 50 26 36 40 28M106 110C98 94 108 80 96 64C88 52 94 40 80 32" fill="none" stroke="#6E8F64" stroke-width="2" stroke-linecap="round"/>' +
      '<g fill="#A9D08F" stroke="#6E8F64" stroke-width=".8"><ellipse cx="18" cy="88" rx="4" ry="2.4" transform="rotate(-30 18 88)"/><ellipse cx="26" cy="58" rx="4" ry="2.4" transform="rotate(30 26 58)"/><ellipse cx="102" cy="88" rx="4" ry="2.4" transform="rotate(30 102 88)"/><ellipse cx="92" cy="56" rx="4" ry="2.4" transform="rotate(-30 92 56)"/></g>' +
      flowers([[22, 74, 0.42, 'pink'], [32, 44, 0.38, 'red'], [40, 28, 0.32, 'white'], [100, 76, 0.42, 'red'], [90, 46, 0.38, 'pink'], [80, 32, 0.32, 'white'], [16, 100, 0.36, 'white'], [104, 102, 0.36, 'pink']], 'rose') +
      '<path d="M52 18v10" stroke="#8C7A5A" stroke-width="1"/><path d="M44 28h16l-2 10h-12z" fill="#E7A27E" stroke="#8C7A5A" stroke-width="1"/><path d="M52 28c-4-6-2-10 2-10" fill="none" stroke="#6E8F64" stroke-width="1.4"/>') };
  SC.forestg = { wall: 'linear-gradient(180deg,#E6F0DA,#D2E2C0)', desk: 'linear-gradient(180deg,#9C8060,#7E6448)', frame: '#7A6044', day: 'linear-gradient(180deg,#CDE8C4,#F0F6DE)', night: 'linear-gradient(180deg,#1C3028,#344A3C)', fx: 'leaf',
    deco: sv(shelfLine(56, '#7A6044') + shelfLine(98, '#7A6044') + '<path d="M16 54V30Q16 22 26 22H34Q44 22 44 30V54Z" fill="#E6F4F8" fill-opacity=".6" stroke="#7A9A8A" stroke-width="1.2"/><path d="M16 54V44Q30 38 44 44V54Z" fill="#8FBF7A"/><path d="M24 44c0-4 4-6 6-4M34 44c0-6-4-8-6-4" stroke="#6E8F64" fill="none"/><path d="M26 40a3 3 0 0 1 6 0z" fill="#F2838B"/><path d="M22 22h16v-3H22z" fill="#C49A68"/>' +
      '<g transform="translate(60 26)"><path d="M6 28V20M18 28V20" stroke="#C49A68" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="12" cy="18" rx="10" ry="5" fill="#C49A68"/><path d="M20 16C22 10 24 8 26 8" stroke="#C49A68" stroke-width="3" stroke-linecap="round"/><circle cx="27" cy="7" r="3.6" fill="#C49A68"/><path d="M26 4l-1-5M26-1l-2-1M28 4l2-5M30-1l2-1" stroke="#8C6A48" stroke-width="1" stroke-linecap="round"/><g fill="#FFF7EC"><circle cx="9" cy="16" r="1"/><circle cx="14" cy="15" r="1"/><circle cx="12" cy="19" r="1"/></g></g>' +
      '<path d="M18 96v-6M28 96v-8" stroke="#FFF7EC" stroke-width="3"/><path d="M12 90a6 5 0 0 1 12 0z" fill="#F2838B"/><path d="M21 88a7 6 0 0 1 14 0z" fill="#E8806A"/><g fill="#fff"><circle cx="16" cy="87" r="1"/><circle cx="20" cy="86" r=".8"/><circle cx="27" cy="84" r="1"/><circle cx="31" cy="86" r=".8"/></g>' +
      '<path d="M80 96L82 84H98L100 96Z" fill="#E7A27E"/><path d="M90 84C86 74 80 70 74 70M90 84C94 74 100 70 106 70M90 84V66" stroke="#6E8F64" stroke-width="1.6" fill="none"/><g fill="#A9D08F"><circle cx="78" cy="72" r="2"/><circle cx="84" cy="76" r="2"/><circle cx="102" cy="72" r="2"/><circle cx="96" cy="76" r="2"/><circle cx="90" cy="70" r="2"/></g>' +
      flowers([[52, 92, 0.24, 'white', 'daisy'], [60, 94, 0.2, 'yellow', 'daisy']])) };
  SC.matsuri = { wall: 'linear-gradient(180deg,#2A2448,#1E1A36)', desk: 'linear-gradient(180deg,#8A5A44,#6E4433)', frame: '#E8806A', day: 'linear-gradient(180deg,#F6B48A,#FBD9B0)', night: 'linear-gradient(180deg,#141030,#3A2458)', fx: 'star',
    deco: sv('<path d="M2 10Q60 32 118 8" fill="none" stroke="#C9B8B0" stroke-width="1"/>' + lantern(14, 14, '#F2838B') + lantern(38, 21, '#FFF7EC') + lantern(62, 23, '#F2838B') + lantern(86, 19, '#FFF7EC') + lantern(108, 12, '#F2838B') +
      '<g transform="rotate(-15 30 72)"><path d="M30 84V98" stroke="#C49A68" stroke-width="2.4" stroke-linecap="round"/><circle cx="30" cy="72" r="14" fill="#FFF7EC" stroke="#3B302A" stroke-width="1"/><path d="M20 74c4-4 10-4 14 2" stroke="#76C2D4" stroke-width="3" fill="none"/><circle cx="34" cy="66" r="3" fill="#F2838B"/></g>' +
      '<path d="M76 58l4-6h8l4 6" fill="none" stroke="#F2838B" stroke-width="1.4"/><path d="M74 60Q70 82 84 86Q98 82 94 60Z" fill="#CDEBF6" fill-opacity=".75" stroke="#7FA3B8" stroke-width="1"/><path d="M74 68Q84 64 94 68" stroke="#9FD6E8" fill="none"/><g class="al tw" style="animation-duration:4s"><path d="M80 74c3-3 7-3 8 0-1 3-5 3-8 0zM80 74l-4-2v4z" fill="#F2606E"/></g>' +
      '<g class="al tw"><path d="M104 54v-6M104 66v6M98 60h-6M110 60h6M100 56l-3-3M108 56l3-3M100 64l-3 3M108 64l3 3" stroke="#FFE08A" stroke-width="1.4" stroke-linecap="round"/></g>') };
  SC.magic = { wall: 'linear-gradient(180deg,#2E2650,#211C3E)', desk: 'linear-gradient(180deg,#5A4470,#44345A)', frame: '#C9A86A', day: 'linear-gradient(180deg,#8A7AD0,#C9B6F0)', night: 'linear-gradient(180deg,#120E2A,#2E2458)', fx: 'star',
    deco: sv('<g transform="translate(60 48)"><g class="al swirl"><circle r="34" fill="none" stroke="#C9A86A" stroke-width="1.2" stroke-dasharray="3 3"/><circle r="26" fill="none" stroke="#C9A86A" stroke-width=".8"/><path d="M0-26L22.5 13L-22.5 13Z M0 26L-22.5-13L22.5-13Z" fill="none" stroke="#C9A86A" stroke-width=".8"/></g></g>' +
      '<g class="al tw" style="animation-duration:5s"><g transform="rotate(-14 30 30)"><rect x="18" y="22" width="26" height="18" rx="2" fill="#B6A9FF" stroke="#3B3C80" stroke-width="1"/><path d="M31 22v18" stroke="#3B3C80" stroke-width="1.2"/></g></g>' +
      '<g transform="rotate(12 88 26)"><rect x="76" y="18" width="24" height="16" rx="2" fill="#F7B6C8" stroke="#3B3C80" stroke-width="1"/><path d="M88 18v16" stroke="#3B3C80" stroke-width="1.2"/></g>' +
      '<g transform="rotate(-6 92 66)"><rect x="80" y="58" width="22" height="15" rx="2" fill="#88D7EC" stroke="#3B3C80" stroke-width="1"/><path d="M91 58v15" stroke="#3B3C80" stroke-width="1.2"/></g>' +
      shelfLine(100, '#C9A86A') + '<circle cx="28" cy="90" r="9" fill="#C9D2F6" fill-opacity=".8" stroke="#3B3C80" stroke-width="1"/><path d="M20 99h16l-2-3h-12z" fill="#C9A86A"/><path d="M24 86a5 5 0 0 1 4-3" stroke="#fff" stroke-width="1.6" fill="none"/>' +
      bottle(50, 98, 1, '#9FDCC0') + bottle(66, 98, 0, '#E86A8E') + '<path d="M86 98l18-14" stroke="#8A5A44" stroke-width="2.4" stroke-linecap="round"/>' + star4(105, 83, 3.4, '#FFE08A', 'al tw')) };
  SC.gothroom = { wall: 'linear-gradient(180deg,#2A1A2E,#1C1020)', desk: 'linear-gradient(180deg,#3A2232,#2A1724)', frame: '#B4566E', day: 'linear-gradient(180deg,#9A7AA8,#D8B8CC)', night: 'linear-gradient(180deg,#140A1E,#2E1838)', fx: 'rain',
    deco: sv('<path d="M30 100V42Q30 10 60 6Q90 10 90 42V100Z" fill="#3A2A44" stroke="#C9A86A" stroke-width="2"/><path d="M36 96V44Q36 16 60 12Q84 16 84 44V96Z" fill="#B8A0C8" opacity=".32"/><path d="M42 40Q44 28 52 24" stroke="#fff" stroke-width="2" fill="none" opacity=".4"/>' +
      '<path d="M30 100Q35 106 40 100Q45 106 50 100Q55 106 60 100Q65 106 70 100Q75 106 80 100Q85 106 90 100" fill="none" stroke="#F7D6E0" stroke-width="1.4"/>' +
      '<path d="M14 100V64M8 100h12M14 64c-6 0-8-6-8-10M14 64c6 0 8-6 8-10M14 64V50" stroke="#C9A86A" stroke-width="2" fill="none" stroke-linecap="round"/><rect x="4" y="46" width="4" height="8" fill="#FFF4E8"/><rect x="12" y="42" width="4" height="8" fill="#FFF4E8"/><rect x="20" y="46" width="4" height="8" fill="#FFF4E8"/>' +
      '<g fill="#FFD27A"><path class="al flick" d="M6 46c-1.4-2 0-4 0-5 1 1 2 3 0 5z"/><path class="al flick" d="M14 42c-1.4-2 0-4 0-5 1 1 2 3 0 5z"/><path class="al flick" d="M22 46c-1.4-2 0-4 0-5 1 1 2 3 0 5z"/></g>' +
      '<g transform="translate(92 58)"><path d="M6 42C2 32 4 22 10 18L8 8L14 14L18 14L24 8L22 18C28 22 30 32 26 42Z" fill="#1A1218"/><g class="al tw" style="animation-duration:5.2s"><circle cx="13" cy="22" r="1.5" fill="#FFE08A"/><circle cx="19" cy="22" r="1.5" fill="#FFE08A"/></g><path d="M26 40C34 40 34 30 30 26" stroke="#1A1218" stroke-width="3" fill="none" stroke-linecap="round"/></g>' +
      flowers([[48, 100, 0.4, 'wine'], [70, 101, 0.34, 'red']], 'rose')) };
  SC.xmas = { wall: 'linear-gradient(180deg,#F2F6F8,#E2EAEE)', desk: 'linear-gradient(180deg,#B48A6A,#96704E)', frame: '#E2435E', day: 'linear-gradient(180deg,#D6E4EE,#F4F8FA)', night: 'linear-gradient(180deg,#1A2240,#34406A)', fx: 'snow',
    deco: sv(shelfLine(104, '#B48A6A') + '<path d="M60 10L42 40H51L36 64H47L30 94H90L73 64H84L69 40H78Z" fill="#5E9A6A" stroke="#3E6A4A" stroke-width="1.2"/><rect x="55" y="94" width="10" height="9" fill="#8A5A44"/>' +
      '<path transform="translate(60 10)" d="M0-7l2 4.4 4.8.6-3.5 3.3.9 4.7L0 3.6-4.2 5.9l.9-4.7-3.5-3.3 4.8-.6z" fill="#FFE08A" stroke="#C99A3E" stroke-width=".8"/>' +
      [[54, 32, '#E2435E'], [66, 46, '#FFE08A'], [50, 56, '#76C2D4'], [70, 64, '#E2435E'], [44, 82, '#FFE08A'], [60, 76, '#F7B6C8'], [76, 86, '#76C2D4']].map(function (o) { return '<circle cx="' + o[0] + '" cy="' + o[1] + '" r="3" fill="' + o[2] + '" stroke="#3E6A4A" stroke-width=".6"/>'; }).join('') +
      '<path d="M46 50Q60 58 74 48M40 74Q60 84 80 72" fill="none" stroke="#FFF3B8" stroke-width="1" stroke-dasharray="1 3" class="al tw"/>' +
      '<rect x="10" y="84" width="16" height="20" fill="#E2435E"/><path d="M18 84v20M10 94h16" stroke="#FFE08A" stroke-width="2"/><rect x="94" y="88" width="18" height="16" fill="#7FC4A0"/><path d="M103 88v16M94 96h18" stroke="#E2435E" stroke-width="2"/>' + flake(16, 30, 4, '#BFD8EC') + flake(104, 40, 5, '#BFD8EC')) };
  // fx 新增 snow（雪）、petal（櫻花瓣）；opt：{win 窗外天氣, lamp 檯燈開關, curtain 窗簾 0～1, room 自訂房間顏色, img 自訂相框圖片網址}
  A.scene = function (id, night, deco, opt) {
    opt = opt || {};
    var c = SC[id] || SC.rain, room = opt.room, fx = '', dh = '';
    if (id === 'custom' && room) c = Object.assign({}, c, { wall: room.wall || c.wall, desk: room.desk || c.desk, frame: room.frame || c.frame });
    var kind = opt.win || (id === 'custom' && room && room.win) || c.fx;
    if (kind === 'clear' || kind === 'none') kind = '';
    var i;
    if (kind === 'bubble') for (i = 0; i < 7; i++) fx += '<i style="left:' + (8 + i * 13) + '%;animation-delay:' + (-i * 1.1).toFixed(1) + 's;width:' + (5 + (i % 3) * 3) + 'px;height:' + (5 + (i % 3) * 3) + 'px"></i>';
    if (kind === 'star') for (i = 0; i < 9; i++) fx += '<i style="left:' + (6 + i * 10.5) + '%;top:' + (8 + (i * 37) % 60) + '%;animation-delay:' + (-i * 0.4).toFixed(1) + 's"></i>';
    if (kind === 'leaf') for (i = 0; i < 5; i++) fx += '<i style="left:' + (20 + i * 18) + '%;animation-delay:' + (-i * 1.8).toFixed(1) + 's"></i>';
    if (kind === 'snow') for (i = 0; i < 14; i++) fx += '<i style="left:' + (3 + i * 7) + '%;animation-delay:' + (-i * 0.9).toFixed(1) + 's;animation-duration:' + (6 + (i % 4) * 1.6).toFixed(1) + 's;width:' + (3 + (i % 3)) + 'px;height:' + (3 + (i % 3)) + 'px"></i>';
    if (kind === 'petal') for (i = 0; i < 8; i++) fx += '<i style="left:' + (6 + i * 12) + '%;animation-delay:' + (-i * 1.3).toFixed(1) + 's;animation-duration:' + (7 + (i % 3) * 1.5).toFixed(1) + 's"></i>';
    if (deco) {
      if (deco.wall) dh += '<span class="tl-sc-item ' + (deco.wall === 'garland' ? 'garland' : 'wall') + '">' + A.decor(deco.wall) + '</span>';
      if (deco.d1) dh += '<span class="tl-sc-item d1">' + A.decor(deco.d1) + '</span>';
      if (deco.d2) dh += '<span class="tl-sc-item d2">' + A.decor(deco.d2) + '</span>';
    }
    var art = c.deco;
    if (id === 'custom' && opt.img) art = sv('<defs><clipPath id="cimg' + (++uid) + '"><rect x="28" y="16" width="64" height="48"/></clipPath></defs><rect x="22" y="10" width="76" height="60" rx="4" fill="#D9A576" stroke="#5E4434" stroke-width="1.4"/><image href="' + String(opt.img).replace(/"/g, '') + '" x="28" y="16" width="64" height="48" preserveAspectRatio="xMidYMid slice" clip-path="url(#cimg' + uid + ')"/><path d="M40 92H80" stroke="#5E4434" stroke-width="3" stroke-linecap="round"/><path d="M50 90L52 80H68L70 90Z" fill="#E7A27E"/><path d="M60 80C56 72 52 70 48 70M60 80C64 72 68 70 72 70M60 80V68" stroke="#7FA86F" stroke-width="1.6" fill="none"/>');
    var lamp = opt.lamp == null ? '' : opt.lamp ? ' lamp-on' : ' lamp-off';
    var style = '--wall:' + c.wall + ';--desk:' + c.desk + ';--frame:' + c.frame + ';--sky:' + (night ? c.night : c.day) + (opt.curtain != null ? ';--curtain:' + Math.max(0, Math.min(1, +opt.curtain || 0)) : '') + (opt.lampB != null ? ';--lampb:' + opt.lampB : '') + (opt.lampK ? ';--lampc:' + opt.lampK : '');
    return { cls: 'fx-' + (kind || 'none') + (night ? ' night' : '') + lamp + (opt.curtain != null ? ' has-curtain' : ''), style: style,
      html: '<div class="tl-sc-wall"></div><div class="tl-sc-sky">' + (kind === 'rain' ? '<i></i>' : '') + '</div>' + (opt.curtain != null ? '<div class="tl-sc-curtain"><i></i><i></i></div>' : '') + '<div class="tl-sc-deco">' + art + '</div><div class="tl-sc-lamp"></div><div class="tl-sc-desk"></div>' + dh + '<div class="tl-sc-fx">' + fx + '</div>' };
  };

  // ---- 監督員：黑貓監督員、白兔時間管理員 ----
  var SUP = {
    cat: function () {
      return '<ellipse cx="60" cy="113" rx="34" ry="5" fill="#000" opacity=".12"/>' +
        '<g class="al tail"><path d="M84 102C104 102 106 78 94 72" fill="none" stroke="#2A2228" stroke-width="10" stroke-linecap="round"/><path d="M84 102C104 102 106 78 94 72" fill="none" stroke="#3A3240" stroke-width="7" stroke-linecap="round"/></g>' +
        '<path d="M34 110C30 86 40 68 60 68C80 68 90 86 86 110Z" fill="#3A3240" stroke="#2A2228" stroke-width="1.8"/><path d="M52 74Q60 86 68 74Q64 82 60 84Q56 82 52 74Z" fill="#5A5068"/>' +
        '<path d="M32 32L30 8L48 21Z" fill="#3A3240" stroke="#2A2228" stroke-width="1.8" stroke-linejoin="round"/><path d="M88 32L90 8L72 21Z" fill="#3A3240" stroke="#2A2228" stroke-width="1.8" stroke-linejoin="round"/><path d="M35 27L34 15L43 21Z" fill="#C98CA8"/><path d="M85 27L86 15L77 21Z" fill="#C98CA8"/>' +
        '<ellipse cx="60" cy="44" rx="30" ry="25" fill="#3A3240" stroke="#2A2228" stroke-width="1.8"/>' +
        '<path d="M40 24Q60 10 80 24L78 30H42Z" fill="#4E5A8E" stroke="#2A2228" stroke-width="1.6"/><path d="M38 30H82Q85 34 80 34H40Q35 34 38 30Z" fill="#2A2228"/><path d="M55 18l5-4 5 4-5 4z" fill="#FFE08A" stroke="#C99A3E" stroke-width=".8"/>' +
        '<g class="al blink"><ellipse cx="48" cy="46" rx="5" ry="6" fill="#FFE08A"/><ellipse cx="72" cy="46" rx="5" ry="6" fill="#FFE08A"/><ellipse cx="48" cy="47" rx="2" ry="4" fill="#2A2228"/><ellipse cx="72" cy="47" rx="2" ry="4" fill="#2A2228"/><circle cx="49.6" cy="44" r="1.4" fill="#fff"/><circle cx="73.6" cy="44" r="1.4" fill="#fff"/></g>' +
        '<path d="M58 54h4l-2 2.4z" fill="#F08AA2"/><path d="M56 58q2 2 4 0q2 2 4 0" fill="none" stroke="#9A8FA8" stroke-width="1.4" stroke-linecap="round"/>' + blush(42, 78, 55, '#C98CA8') +
        '<path d="M38 52H26M38 56l-11 3M82 52h12M82 56l11 3" stroke="#9A8FA8" stroke-width="1.1" stroke-linecap="round"/>' +
        '<path d="M44 70Q60 78 76 70" stroke="#E86A8E" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="60" cy="77" r="4" fill="#FFE08A" stroke="#C99A3E" stroke-width="1.2"/>' +
        '<g transform="rotate(-8 60 98)"><rect x="46" y="86" width="28" height="22" rx="3" fill="#C99A6E" stroke="#2A2228" stroke-width="1.4"/><rect x="50" y="90" width="20" height="15" fill="#FFF7EC"/><path d="M53 94h12M53 98h9M53 102h11" stroke="#9A8FA8" stroke-width="1.2"/><rect x="55" y="84" width="10" height="4" rx="1.5" fill="#9A8FA8"/></g>' +
        '<ellipse cx="45" cy="98" rx="6" ry="5" fill="#3A3240" stroke="#2A2228" stroke-width="1.4"/><ellipse cx="75" cy="99" rx="6" ry="5" fill="#3A3240" stroke="#2A2228" stroke-width="1.4"/>';
    },
    rabbit: function () {
      return '<ellipse cx="60" cy="113" rx="34" ry="5" fill="#000" opacity=".1"/>' +
        '<g class="al earL"><ellipse cx="46" cy="22" rx="8" ry="21" transform="rotate(-10 46 22)" fill="#FFFFFF" stroke="#6B5646" stroke-width="1.6"/><ellipse cx="46" cy="24" rx="3.8" ry="14" transform="rotate(-10 46 24)" fill="#F9C4D2"/></g>' +
        '<g class="al earR"><ellipse cx="74" cy="22" rx="8" ry="21" transform="rotate(10 74 22)" fill="#FFFFFF" stroke="#6B5646" stroke-width="1.6"/><ellipse cx="74" cy="24" rx="3.8" ry="14" transform="rotate(10 74 24)" fill="#F9C4D2"/></g>' +
        '<path d="M34 110C30 86 40 70 60 70C80 70 90 86 86 110Z" fill="#FFFFFF" stroke="#6B5646" stroke-width="1.6"/><path d="M46 74L60 96L74 74L74 110H46Z" fill="#E2435E" stroke="#6B5646" stroke-width="1.4"/><path d="M60 96V110" stroke="#6B5646" stroke-width="1"/><circle cx="56" cy="102" r="1.4" fill="#FFE08A"/><circle cx="64" cy="102" r="1.4" fill="#FFE08A"/>' +
        '<path d="M52 72l8 4 8-4-2 7-6-3-6 3z" fill="#5A4C80" stroke="#6B5646" stroke-width="1"/>' +
        '<ellipse cx="60" cy="50" rx="25" ry="22" fill="#FFFFFF" stroke="#6B5646" stroke-width="1.6"/>' + dots(51, 69, 50, 2.6) + blush(45, 75, 57) +
        '<path d="M58 56h4l-2 2.2z" fill="#F08AA2"/><path d="M56 60q2 2 4 0q2 2 4 0" fill="none" stroke="#6B5646" stroke-width="1.3" stroke-linecap="round"/>' +
        '<circle cx="70" cy="49" r="6.4" fill="none" stroke="#D9B45E" stroke-width="1.6"/><path d="M76 50Q84 60 80 70" fill="none" stroke="#D9B45E" stroke-width="1" stroke-dasharray="2 2"/>' +
        '<path d="M86 82Q96 86 94 96" fill="none" stroke="#D9B45E" stroke-width="1.6" stroke-dasharray="3 2"/><circle cx="92" cy="100" r="11" fill="#F2D48A" stroke="#6B5646" stroke-width="1.6"/><circle cx="92" cy="100" r="8" fill="#FFFDF6"/><path d="M92 95v5l3 2" stroke="#6B5646" stroke-width="1.4" fill="none" stroke-linecap="round"/><rect x="89" y="86" width="6" height="4" rx="1.4" fill="#D9B45E"/>' +
        '<ellipse cx="82" cy="100" rx="6" ry="5" fill="#FFFFFF" stroke="#6B5646" stroke-width="1.4"/><ellipse cx="40" cy="98" rx="6" ry="5" fill="#FFFFFF" stroke="#6B5646" stroke-width="1.4"/>';
    }
  };
  A.sup = function (kind, cls) { return '<svg viewBox="0 0 120 120" class="tl-supsvg ' + (cls || '') + '" aria-hidden="true">' + (SUP[kind] || SUP.cat)() + '</svg>'; };

  // ---- 陪讀小夥伴（官方角色）：黑貓、白兔，依動作換道具和表情 ----
  var ACT = { tidy: ['o', 'stack'], prep: ['o', 'stack'], read: ['o', 'book'], write: ['o', 'pencil'], type: ['o', 'laptop'], flip: ['o', 'flip'], think: ['o', 'think'], blink: ['o', ''], drink: ['h', 'cup'], hair: ['h', 'paw'],
    putdown: ['o', 'closed'], wait: ['o', 'clock'], tea: ['h', 'cup'], stretch: ['h', 'stretch'], chat: ['h', 'chat'], close: ['h', 'closed'], cheer: ['h', 'spark'], lamp: ['o', 'lamp'], night: ['o', 'booklamp'], sleep: ['s', 'zz'] };
  var PROP = {
    stack: '<path d="M44 66h26v5H44zM46 61h22v5H46zM45 56h24v5H45z" fill="#F5AFC4" stroke="#6B5646" stroke-width="1.1"/><path d="M46 61h22v5H46z" fill="#A9CFF2"/><path d="M45 56h24v5H45z" fill="#FFE08A"/>',
    book: '<path d="M22 60Q32 56 40 60Q48 56 58 60V70Q48 66 40 70Q32 66 22 70Z" fill="#FFF7EC" stroke="#6B5646" stroke-width="1.2"/><path d="M40 60V70" stroke="#6B5646" stroke-width="1"/><path d="M26 63h10M44 63h10M26 66h8" stroke="#C9B8B0" stroke-width=".9"/>',
    closed: '<rect x="28" y="60" width="24" height="10" rx="2" fill="#B4566E" stroke="#6B5646" stroke-width="1.2"/><path d="M30 63h20" stroke="#F7D6E0" stroke-width="1"/>',
    flip: '<path d="M22 60Q32 56 40 60Q48 56 58 60V70Q48 66 40 70Q32 66 22 70Z" fill="#FFF7EC" stroke="#6B5646" stroke-width="1.2"/><g class="al flipp"><path d="M40 60Q46 52 54 54V64Q46 62 40 70Z" fill="#FFFDF6" stroke="#6B5646" stroke-width="1"/></g>',
    pencil: '<rect x="24" y="62" width="30" height="9" rx="1.6" fill="#FFF7EC" stroke="#6B5646" stroke-width="1.1"/><path d="M28 66h14" stroke="#C9B8B0" stroke-width=".9"/><g class="al scrib"><path d="M48 54L56 64" stroke="#FFC85E" stroke-width="3" stroke-linecap="round"/><path d="M56 64l1.4 2" stroke="#6B5646" stroke-width="1.6" stroke-linecap="round"/></g>',
    laptop: '<path d="M24 54h32v14H24z" fill="#C9D2F6" stroke="#6B5646" stroke-width="1.2"/><path d="M20 70h40l-3-2H23z" fill="#E9E4EC" stroke="#6B5646" stroke-width="1.2"/><g class="al tw" style="animation-duration:1.2s"><path d="M28 58h12M28 62h18" stroke="#6A7FD0" stroke-width="1.4" stroke-linecap="round"/></g>',
    think: '<circle cx="62" cy="14" r="9" fill="#FFF7EC" stroke="#6B5646" stroke-width="1.1"/><circle cx="54" cy="25" r="2.4" fill="#FFF7EC" stroke="#6B5646" stroke-width="1"/><g fill="#6B5646"><circle cx="58" cy="14" r="1.2"/><circle cx="62" cy="14" r="1.2"/><circle cx="66" cy="14" r="1.2"/></g>',
    cup: '<path class="al steam" d="M56 46c-2-3 2-5 0-8M61 46c-2-3 2-5 0-8" fill="none" stroke="#C9B8B0" stroke-width="1.4" stroke-linecap="round"/><path d="M52 50h14v9q0 5-5 5h-4q-5 0-5-5z" fill="#FFF7EC" stroke="#6B5646" stroke-width="1.2"/><path d="M66 52h2a3 3 0 0 1 0 6h-2" fill="none" stroke="#6B5646" stroke-width="1.2"/>',
    paw: '<ellipse cx="52" cy="40" rx="5" ry="4" fill="currentColor" stroke="#6B5646" stroke-width="1.2" class="al bob"/>',
    clock: '<circle cx="64" cy="16" r="8" fill="#FFF7EC" stroke="#6B5646" stroke-width="1.2"/><path d="M64 11v5l3 2" stroke="#6B5646" stroke-width="1.2" fill="none" stroke-linecap="round"/>',
    stretch: '<path d="M14 26l-6-10M66 26l6-10" stroke="#6B5646" stroke-width="1.4" stroke-linecap="round" opacity=".5"/>' + star4(8, 12, 3, '#FFE08A', 'al tw') + star4(72, 12, 3, '#FFE08A', 'al tw'),
    chat: '<path d="M52 6h22v14H60l-5 4v-4h-3z" fill="#FFF7EC" stroke="#6B5646" stroke-width="1.1"/>' + heartPath(63, 13, 0.9, '#F5AFC4'),
    spark: star4(12, 18, 4, '#FFE08A', 'al tw') + star4(68, 14, 3.4, '#FFE08A', 'al tw') + star4(70, 44, 2.6, '#F5AFC4', 'al tw') + star4(8, 46, 2.6, '#F5AFC4', 'al tw'),
    lamp: '<circle cx="66" cy="34" r="16" fill="#FFE9A0" opacity=".35"/><path d="M60 70H72M66 70V44" stroke="#6B5646" stroke-width="1.6" stroke-linecap="round"/><path d="M58 44h16l-4-8h-8z" fill="#FFE08A" stroke="#6B5646" stroke-width="1.2"/>',
    zz: '<g class="zz" fill="#6B5646" font-family="Jost, sans-serif" font-weight="600"><text x="58" y="18" font-size="10">z</text><text x="66" y="10" font-size="7">z</text></g>'
  };
  PROP.booklamp = PROP.lamp + PROP.book;
  function buddyBody(kind, eyes) {
    var cat = kind !== 'rabbit', fur = cat ? '#3A3240' : '#FFFFFF', ln = cat ? '#2A2228' : '#6B5646';
    var e = eyes === 'h' ? happy(32, 48, 36, 3) : eyes === 's' ? sleepy(32, 48, 36, 3) : (cat ? '<g class="al blink"><ellipse cx="32" cy="36" rx="3.2" ry="3.8" fill="#FFE08A"/><ellipse cx="48" cy="36" rx="3.2" ry="3.8" fill="#FFE08A"/><ellipse cx="32" cy="36.6" rx="1.3" ry="2.6" fill="#2A2228"/><ellipse cx="48" cy="36.6" rx="1.3" ry="2.6" fill="#2A2228"/></g>' : dots(32, 48, 36, 2.4));
    if (eyes === 'h' || eyes === 's') e = e.split(INK).join(cat ? '#FFE08A' : INK);
    var ears = cat ? '<path d="M22 26L20 10L32 18Z" fill="' + fur + '" stroke="' + ln + '" stroke-width="1.5" stroke-linejoin="round"/><path d="M58 26L60 10L48 18Z" fill="' + fur + '" stroke="' + ln + '" stroke-width="1.5" stroke-linejoin="round"/><path d="M24 22L23 14L29 18Z" fill="#C98CA8"/><path d="M56 22L57 14L51 18Z" fill="#C98CA8"/>'
      : '<g class="al earL"><ellipse cx="32" cy="12" rx="5" ry="13" transform="rotate(-10 32 12)" fill="#fff" stroke="' + ln + '" stroke-width="1.5"/><ellipse cx="32" cy="13" rx="2.4" ry="9" transform="rotate(-10 32 13)" fill="#F9C4D2"/></g><g class="al earR"><ellipse cx="48" cy="12" rx="5" ry="13" transform="rotate(10 48 12)" fill="#fff" stroke="' + ln + '" stroke-width="1.5"/><ellipse cx="48" cy="13" rx="2.4" ry="9" transform="rotate(10 48 13)" fill="#F9C4D2"/></g>';
    return '<ellipse cx="40" cy="76" rx="24" ry="3.4" fill="#000" opacity=".1"/>' + (cat ? '<path class="al tail" d="M58 70C72 70 74 54 66 50" fill="none" stroke="' + ln + '" stroke-width="6" stroke-linecap="round"/><path class="al tail" d="M58 70C72 70 74 54 66 50" fill="none" stroke="' + fur + '" stroke-width="3.6" stroke-linecap="round"/>' : '<circle cx="60" cy="68" r="5" fill="#fff" stroke="' + ln + '" stroke-width="1.4"/>') +
      '<path d="M20 74C18 58 26 48 40 48C54 48 62 58 60 74Z" fill="' + fur + '" stroke="' + ln + '" stroke-width="1.5"/>' + ears +
      '<ellipse cx="40" cy="34" rx="20" ry="17" fill="' + fur + '" stroke="' + ln + '" stroke-width="1.5"/>' + e + blush(27, 53, 41, cat ? '#C98CA8' : null) +
      '<path d="M38.6 40.4h2.8l-1.4 1.6z" fill="#F08AA2"/><path d="M37.4 43q1.3 1.4 2.6 0q1.3 1.4 2.6 0" fill="none" stroke="' + (cat ? '#9A8FA8' : INK) + '" stroke-width="1.1" stroke-linecap="round"/>' +
      (cat ? '<path d="M30 49Q40 54 50 49" stroke="#E86A8E" stroke-width="2.6" fill="none" stroke-linecap="round"/>' : '<path d="M34 49l6 3 6-3-1.4 5-4.6-2.4-4.6 2.4z" fill="#E2435E" stroke="' + ln + '" stroke-width=".8"/>');
  }
  A.buddy = function (kind, act, cls) {
    var a = ACT[act] || ACT.blink, cat = kind !== 'rabbit';
    return '<svg viewBox="0 0 80 80" class="tl-buddy b-' + (cat ? 'cat' : 'rabbit') + ' act-' + (ACT[act] ? act : 'blink') + ' ' + (cls || '') + '" style="color:' + (cat ? '#3A3240' : '#FFFFFF') + '" aria-hidden="true">' + buddyBody(kind, a[0]) + (PROP[a[1]] || '') + '</svg>';
  };
  A.ACTS = Object.keys(ACT);

  // ---- 圖示補充：音庫分類、六個分頁、手帳與工作室用的線條圖示 ----
  Object.assign(A.IC, {
    c_rain: A.IC.t_rain, c_forest: 'M12 3l6 9h-3.5l4 6h-13l4-6H6zM12 18v3', c_water: A.IC.t_waves, c_animal: A.IC.paw, c_home: 'M3.5 11L12 4l8.5 7M6 9.5V20h12V9.5M10 20v-5h4v5', c_study: A.IC.book,
    c_city: 'M3 20.5h18M5 20.5V9h5v11.5M10 20.5V4h7v16.5M17 20.5V12h3v8.5M12.5 8h2M12.5 11h2M12.5 14h2M7 12h1M7 15h1', c_asmr: 'M7 10a5 5 0 0 1 10 0c0 3-3 4-3 7a3 3 0 0 1-6 0M10 10a2 2 0 0 1 4 0', c_noise: 'M3 12h2l2-6 3 12 3-9 2 5 2-2h4', c_fantasy: 'M5 19L15 9M14 4l1 3 3 1-3 1-1 3-1-3-3-1 3-1zM19 12l.6 1.4L21 14l-1.4.6L19 16l-.6-1.4L17 14l1.4-.6z',
    quest: A.IC.flag, trophy: 'M7 4h10v4a5 5 0 0 1-10 0zM7 6H4.5a2.5 2.5 0 0 0 3 3.5M17 6h2.5a2.5 2.5 0 0 1-3 3.5M12 13v4M8.5 20.5h7M9.5 17h5v3.5h-5z', calendar: 'M4.5 6h15v14h-15zM4.5 10h15M8.5 3.5v4M15.5 3.5v4M8 13.5h.01M12 13.5h.01M16 13.5h.01M8 17h.01M12 17h.01',
    info: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 11v5.5M12 7.6h.01', sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.5v2M12 19.5v2M4.6 4.6L6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4',
    stamp: 'M9.5 4.5h5l-.8 6.5h-3.4zM5.5 13.5c0-1.4 1.1-2.5 2.5-2.5h8c1.4 0 2.5 1.1 2.5 2.5V16h-13zM5 19.5h14',
    mood: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM8.5 14.5c1 1.4 2.2 2 3.5 2s2.5-.6 3.5-2M9 10h.01M15 10h.01', sticker: 'M5 4.5h14v9l-5.5 6H5zM13.5 19.5v-6h5.5', brush: 'M19.5 4.5c-2.6.4-6.3 3.4-9 7.2l2.3 2.3c3.8-2.7 6.8-6.4 6.7-9.5zM10 13c-2.5 0-4 1.5-4 4 0 1.2-.8 2-2 2.5 3 1.5 8 .5 8-4z',
    exam: 'M6 3.5h9l3.5 3.5v13.5H6zM15 3.5V7h3.5M9 11.5l2 2 3.5-3.5M9 17h6', plan: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', home: 'M3.5 11L12 4l8.5 7M6 9.5V20h12V9.5', grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
    eye: 'M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', eyeoff: 'M3 3l18 18M10.5 5.7c.5-.1 1-.2 1.5-.2 6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.6 3.4M6.6 6.6C4 8.3 2.5 12 2.5 12s3.5 6.5 9.5 6.5c1.6 0 3-.4 4.3-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2',
    img: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9h.01', share: 'M7 12v7.5h10V12M12 4v11M8 7.5L12 3.5l4 4', copy: 'M8.5 8.5h11v11h-11zM5 15.5H4.5v-11h11V5', link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    lamp: 'M8 3.5h8l3 7H5zM12 10.5V19M8 20.5h8', window: 'M5 4h14v16H5zM12 4v16M5 12h14', camera: 'M4 8h3l1.5-2.5h7L17 8h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z', mic: 'M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v3',
    pip: 'M3.5 5h17v14h-17zM12 12h6.5v5H12z', battery: 'M3.5 8h15v8h-15zM18.5 10.5h2v3h-2M6 10.5v3M8.5 10.5v3', cloud: 'M7 18.5a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.6a4.4 4.4 0 0 1-1 8.9z', loop: 'M17 2.5l3 3-3 3M4 11.5v-1a5 5 0 0 1 5-5h11M7 21.5l-3-3 3-3M20 12.5v1a5 5 0 0 1-5 5H4',
    seg: 'M12 3.5a8.5 8.5 0 0 1 8.5 8.5H12zM20.5 13.5A8.5 8.5 0 0 1 13.5 20.5V13.5zM12 20.5a8.5 8.5 0 0 1-8.5-8.5', up: 'M12 20V5M6 11l6-6 6 6', inf: 'M12 12c-2-3-3.6-4.5-5.5-4.5a4.5 4.5 0 0 0 0 9c1.9 0 3.5-1.5 5.5-4.5s3.6-4.5 5.5-4.5a4.5 4.5 0 0 1 0 9c-1.9 0-3.5-1.5-5.5-4.5z',
    bolt: 'M13 3L5 13h6l-1 8 8-10h-6z', feather: 'M19.5 4.5C14 4.5 7.5 9 7 17l-2.5 3M7 17h6.5c3-1.5 5-4.5 6-8.5M9.5 13.5h6', gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 13.5l1.6 1.2-2 3.5-1.9-.8a7 7 0 0 1-2.1 1.2l-.3 2h-4l-.3-2a7 7 0 0 1-2.1-1.2l-1.9.8-2-3.5 1.6-1.2a7 7 0 0 1 0-2.4L3 9.9l2-3.5 1.9.8A7 7 0 0 1 9 6l.3-2h4l.3 2a7 7 0 0 1 2.1 1.2l1.9-.8 2 3.5-1.6 1.2a7 7 0 0 1 0 2.4z',
    chev: 'M9 5l7 7-7 7', back: 'M15 5l-7 7 7 7', more: 'M5 12h.01M12 12h.01M19 12h.01', star: A.IC.b_star, hourglass: 'M7 3.5h10M7 20.5h10M8 3.5c0 5 8 5 8 8.5s-8 3.5-8 8.5M16 3.5c0 5-8 5-8 8.5s8 3.5 8 8.5', volume: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11',
    mute: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5', shuffle: 'M4 7h3c4 0 6 10 10 10h3M17 14l3 3-3 3M4 17h3c1.6 0 2.8-1.6 4-3.6M17 4l3 3-3 3M13 9.6C14.2 8 15.4 7 17 7h3', repeat: A.IC.reset, once: 'M5 12h14M13 6l6 6-6 6', map: 'M12 21s-6.5-5.5-6.5-11a6.5 6.5 0 0 1 13 0c0 5.5-6.5 11-6.5 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    crown: A.IC.b_crown, clock: A.IC.t_clock, tree: 'M12 3l6 9h-3.5l4 6h-13l4-6H6zM12 18v3', wand: 'M5 19L15 9M14 4l1 3 3 1-3 1-1 3-1-3-3-1 3-1z', mail: 'M4 6h16v12H4zM4 7l8 6 8-6', dot: 'M12 12h.01', ear: 'M7 10a5 5 0 0 1 10 0c0 3-3 4-3 7a3 3 0 0 1-6 0',
    b_exam: 'M6 3.5h9l3.5 3.5v13.5H6zM15 3.5V7h3.5M9 11.5l2 2 3.5-3.5M9 17h6', b_seg: 'M12 3.5a8.5 8.5 0 0 1 8.5 8.5H12zM20.5 13.5A8.5 8.5 0 0 1 13.5 20.5V13.5zM12 20.5a8.5 8.5 0 0 1-8.5-8.5', b_write: 'M4 20h4l10-10-4-4L4 16zM13.5 6.5l4 4', b_rest: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5zM14 4h4l-4 4h4'
  });
  Object.assign(A.BADGE_IC, { exam1: 'b_exam', seg1: 'b_seg', note10: 'b_write', pet3: 'b_heart', rest1: 'b_rest' });
  // ── 手帳貼紙 A.sticker()：24 款（12 款一般＋12 款每月限定），白邊和陰影交給 CSS 的 drop-shadow，像真的割好的貼紙 ──
  function eyes(x1, x2, y, r) { r = r || 1.8; return '<circle cx="' + x1 + '" cy="' + y + '" r="' + r + '" fill="#3B2E28"/><circle cx="' + x2 + '" cy="' + y + '" r="' + r + '" fill="#3B2E28"/><circle cx="' + f1(x1 + r * .35) + '" cy="' + f1(y - r * .4) + '" r="' + f1(r * .36) + '" fill="#fff"/><circle cx="' + f1(x2 + r * .35) + '" cy="' + f1(y - r * .4) + '" r="' + f1(r * .36) + '" fill="#fff"/>'; }
  function smile(x, y, w) { w = w || 1.8; return '<path d="M' + f1(x - w) + ' ' + y + 'q' + w + ' ' + f1(w * .9) + ' ' + f1(2 * w) + ' 0" fill="none"' + SW + '/>'; }
  function starD(r, ir) { var d = ''; for (var i = 0; i < 10; i++) { var a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? ir : r; d += (i ? 'L' : 'M') + f1(rr * Math.cos(a)) + ' ' + f1(rr * Math.sin(a)); } return d + 'Z'; }
  function thick(d, c, w) { return '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width="' + (w + 2) + '" stroke-linecap="round"/><path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round"/>'; }
  var STK = {
    heart: function () { return '<path d="M0 15C-9 9-17 3-17-6C-17-12-12.5-15.5-8-15.5C-4.4-15.5-1.6-13.3 0-10.4C1.6-13.3 4.4-15.5 8-15.5C12.5-15.5 17-12 17-6C17 3 9 9 0 15Z" fill="#F7A3B8"' + SW + '/><path d="M-11.5-6.5C-11.5-9.5-9.5-11.5-7-11.8" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".85"/><circle cx="-11.6" cy="-2.6" r="1.1" fill="#fff" opacity=".85"/>' + star4(14, -15, 3.2, '#FFE08A'); },
    star: function () { return '<path d="' + starD(19, 8.6) + '" fill="#FFE08A"' + SW + '/>' + eyes(-4.2, 4.2, 1, 1.7) + smile(0, 4.6, 1.8) + blush(-8, 8, 5); },
    flower: function () { return '<path d="M2 12C8 8 15 10 17 15C11 18 5 17 2 12Z" fill="' + LEAF + '"' + SW + '/><path d="M-2 13C-7 10-13 12-15 16C-10 19-5 18-2 13Z" fill="' + LEAF + '"' + SW + '/><g transform="translate(0 -2) scale(1.08)">' + HEAD.cosmos(FC.pink) + '</g>'; },
    cat: function () {
      return '<path d="M-14-4L-13-17.5L-4-11Z" fill="#F6E7D3"' + SW + '/><path d="M14-4L13-17.5L4-11Z" fill="#F6E7D3"' + SW + '/><path d="M-12-7L-11.6-13.8L-7-10.8Z" fill="#F5AFC4"/><path d="M12-7L11.6-13.8L7-10.8Z" fill="#F5AFC4"/>' +
        '<ellipse cx="0" cy="2" rx="17" ry="14" fill="#F6E7D3"' + SW + '/><path d="M-3-11v4M0-12v5M3-11v4" stroke="#E2B48A" stroke-width="1.6" stroke-linecap="round"/>' + eyes(-6.5, 6.5, 2, 2) +
        '<path d="M-1.4 5.2h2.8L0 6.8Z" fill="#E58BA6"/><path d="M0 6.8q-1.6 2.2-3.4 1M0 6.8q1.6 2.2 3.4 1" fill="none"' + SW + '/><path d="M-9 6l-7-1M-9 8.4l-7 1.4M9 6l7-1M9 8.4l7 1.4" stroke="' + INK + '" stroke-width="1" stroke-linecap="round"/>' + blush(-10.5, 10.5, 7.5);
    },
    cup: function () {
      return thick('M9 .5C14.5 0 16.5 3 16.5 6S14 11.6 9 10.6', '#F7B6C8', 2) + '<path d="M-13-4H9V9C9 14 5 17 0 17H-4C-9 17-13 14-13 9Z" fill="#F7B6C8"' + SW + '/><ellipse cx="-2" cy="-4" rx="11" ry="3.2" fill="#9A6A50"' + SW + '/>' +
        '<rect x="-7.5" y="-8.4" width="5.4" height="4.6" rx="1.3" fill="#fff"' + SW + '/><rect x="0" y="-7.6" width="5.4" height="4.6" rx="1.3" fill="#FFE3EC"' + SW + '/>' + heartPath(-2, 7.5, 1.1, '#fff') +
        '<path d="M-6-12c-2-2 2-4 0-6M1-12.6c-2-2 2-4 0-6" fill="none" stroke="#C9B8A6" stroke-width="1.6" stroke-linecap="round"/>';
    },
    book: function () {
      return '<path d="M-19-8V14C-12 12-5 12 0 16C5 12 12 12 19 14V-8" fill="#94BE86"' + SW + '/><path d="M0-8C-5-12-12-12-17-10V12C-12 10-5 10 0 14Z" fill="#FFFBF2"' + SW + '/><path d="M0-8C5-12 12-12 17-10V12C12 10 5 10 0 14Z" fill="#FFFBF2"' + SW + '/>' +
        '<path d="M-13-5c3-1 6-1 9 .5M-13-1c3-1 6-1 9 .5M-13 3c3-1 6-1 9 .5M-13 7c3-1 6-1 9 .5M4-2.5c3-1.5 6-1.5 9-.5M4 1.5c3-1.5 6-1.5 9-.5M4 5.5c3-1.5 6-1.5 9-.5" fill="none" stroke="#C9B8A6" stroke-width="1.2" stroke-linecap="round"/>' +
        '<path d="M9-10.6V-3l2.4-2.2 2.4 2.2V-11" fill="#F2838B"' + SW + '/>';
    },
    moon: function () { return '<path d="' + moonD(-3, 0, 17, 0.42) + '" fill="#FFE08A"' + SW + '/><path d="M4.8-4q2.2 2 4.4 0M6 1.6q1.1 1 2.2 0" fill="none"' + SW + '/><ellipse cx="10" cy="-.4" rx="2" ry="1.3" fill="#F59AAE" opacity=".6"/>' + star4(-12, -9, 3.4, '#FFE08A') + star4(-13, 8, 2.4, '#FFF3D1') + '<circle cx="-7" cy="15" r="1.3" fill="#FFE08A"/>'; },
    cloud: function () { return '<path d="M-14 11C-20 11-21 2-15.5 0C-17-7-9-11.5-4-7.5C-2-14.5 9-14.5 10.5-6.5C16.5-7.5 20.5-1 17.5 4C20.5 7.5 18 11.5 13.5 11Z" fill="#EEF6FD"' + SW + '/>' + eyes(-4, 4, 1.5, 1.6) + smile(0, 4.6, 1.6) + blush(-8, 8, 4.6, '#F5AFC4'); },
    leaf: function () {
      return '<path d="M-14 14l-4 4" stroke="' + STEM + '" stroke-width="2.4" stroke-linecap="round"/><path d="M-14 14C-16-2-6-14 15-16C15 4 4 14-14 14Z" fill="' + LEAF + '"' + SW + '/>' +
        '<path d="M-14 14L9-9.5M-7.1 6.8L-8.6.6M-7.1 6.8L-.9 7.6M-2.5 2L-3.6-4.2M-2.5 2L3.6 2.8M2.1-2.8L1.2-8.2M2.1-2.8L7.6-2.2" fill="none" stroke="' + STEM + '" stroke-width="1.3" stroke-linecap="round"/>' +
        '<path d="M10 7c0 2-1.4 3.2-2.8 3.2S4.4 9 4.4 7s2.8-4.6 2.8-4.6S10 5 10 7Z" fill="#DDF0FB"' + SW + '/><circle cx="6.4" cy="6.8" r=".8" fill="#fff"/>';
    },
    ribbon: function () {
      return '<path d="M-2 2L-8 17L-4.4 15.2L-2.2 18.4L1.6 4Z" fill="#F2838B"' + SW + '/><path d="M2 2L8 17L4.4 15.2L2.2 18.4L-1.6 4Z" fill="#F2838B"' + SW + '/>' +
        '<path d="M0 0C-8-10-18-8-17 0C-16 7-7 6 0 0Z" fill="#F7A3B8"' + SW + '/><path d="M0 0C8-10 18-8 17 0C16 7 7 6 0 0Z" fill="#F7A3B8"' + SW + '/>' +
        '<path d="M-4-1C-8-3.4-11-3.4-13.4-1M4-1C8-3.4 11-3.4 13.4-1" fill="none" stroke="#E58BA6" stroke-width="1.3" stroke-linecap="round"/><rect x="-3.6" y="-4" width="7.2" height="7.6" rx="2.6" fill="#F2838B"' + SW + '/>';
    },
    note: function () {
      return '<path d="M-3.2 8.6V-9.6L13.8-13.6V4.6" fill="none" stroke="' + INK + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M-3.2-9.6L13.8-13.6V-9L-3.2-5Z" fill="' + INK + '" stroke="' + INK + '" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<ellipse cx="-8" cy="10" rx="5.4" ry="4.2" transform="rotate(-20 -8 10)" fill="#B79BE0"' + SW + '/><ellipse cx="9" cy="6" rx="5.4" ry="4.2" transform="rotate(-20 9 6)" fill="#B79BE0"' + SW + '/>' +
        '<ellipse cx="-9.6" cy="8.6" rx="1.8" ry="1.1" transform="rotate(-20 -9.6 8.6)" fill="#fff" opacity=".8"/><ellipse cx="7.4" cy="4.6" rx="1.8" ry="1.1" transform="rotate(-20 7.4 4.6)" fill="#fff" opacity=".8"/>' + star4(-13, -9, 3, '#FFE08A');
    },
    sun: function () { return rot(8, 45, 0, 0, function () { return '<path d="M0-19.5L3-13.4H-3Z" fill="#FFB65E"' + SW + '/>'; }) + '<circle r="12" fill="#FFD45E"' + SW + '/>' + eyes(-4.2, 4.2, -1, 1.7) + smile(0, 3, 2.4) + blush(-7.6, 7.6, 3.4); },
    'stk-1': function () { return '<circle r="18" fill="#EAF4FB"' + SW + '/>' + rot(6, 60, 0, 0, function () { return '<path d="M0-1.6V-13.5M0-9l-3.4-3M0-9l3.4-3M0-5l-2.4-2.2M0-5l2.4-2.2" fill="none" stroke="#6FA4D8" stroke-width="1.8" stroke-linecap="round"/>'; }) + '<circle r="2.2" fill="#fff" stroke="#6FA4D8" stroke-width="1.4"/>'; },
    'stk-2': function () {
      var sq = ''; for (var r = 0; r < 2; r++) for (var c = 0; c < 2; c++) sq += '<rect x="' + (-9.5 + c * 10) + '" y="' + (-13.5 + r * 8) + '" width="9" height="7" rx="1.4" fill="#A06A50" stroke="#6E4434" stroke-width="1"/>';
      return '<g transform="rotate(-12)"><rect x="-12" y="-16" width="24" height="31" rx="2.4" fill="#8A5A44"' + SW + '/>' + sq + '<path d="M-13 2H13V15C13 16.2 12.2 17 11 17H-11C-12.2 17-13 16.2-13 15Z" fill="#F7B6C8"' + SW + '/>' +
        '<path d="M-13 2L-10 4.4L-7 2L-4 4.4L-1 2L2 4.4L5 2L8 4.4L11 2L13 3.6" fill="none" stroke="#E3D9CF" stroke-width="1.6" stroke-linejoin="round"/>' + heartPath(0, 10, 1.15, '#fff') + '</g>';
    },
    'stk-3': function () { return '<path d="M3 10C10 6 16 9 18 14C12 17 6 16 3 10Z" fill="' + LEAF + '"' + SW + '/><path d="M-3 11C-9 8-15 11-16 16C-10 18-5 17-3 11Z" fill="' + LEAF + '"' + SW + '/><g transform="translate(0 -2) scale(1.18)">' + HEAD.rose(FC.red) + '</g>'; },
    'stk-4': function () { return '<g transform="scale(1.15)">' + HEAD.sakura(FC.pink) + '</g><path d="M14.5 11c2.4-1 4 .6 3.4 2.6-.6 1.8-2.6 2.4-4 1.6l.4-1.4-1.4.4c-.6-1.4.2-2.6 1.6-3.2Z" fill="#F7B6C8" stroke="#E58BA6" stroke-width="1"/>'; },
    'stk-5': function () {
      return thick('M-6-10C-8-14-9-17-12-19.5M-8.6-14.4L-13-14M6-10C8-14 9-17 12-19.5M8.6-14.4L13-14', '#9A6A50', 2.2) +
        '<path d="M-9-6C-15-8-19.5-6-19.5-3C-16-1-12-2-9-3Z" fill="#C49A68"' + SW + '/><path d="M9-6C15-8 19.5-6 19.5-3C16-1 12-2 9-3Z" fill="#C49A68"' + SW + '/>' +
        '<path d="M0-12C9-12 12-6 11 2C10 9 6 15.5 0 15.5C-6 15.5-10 9-11 2C-12-6-9-12 0-12Z" fill="#C49A68"' + SW + '/><ellipse cx="0" cy="8.6" rx="6.4" ry="5.4" fill="#F6E7D3"/>' +
        '<ellipse cx="0" cy="5.8" rx="2.1" ry="1.5" fill="#3B2E28"/><path d="M0 7.2v1.4M-2.2 9.6q2.2 1.4 4.4 0" fill="none" stroke="' + INK + '" stroke-width="1.2" stroke-linecap="round"/>' + eyes(-5, 5, 0, 1.8) +
        '<g fill="#F6E7D3"><circle cx="-4" cy="-7" r="1.1"/><circle cx="0" cy="-8.6" r="1"/><circle cx="4" cy="-7" r="1.1"/></g>' + blush(-7.6, 7.6, 4.2);
    },
    'stk-6': function () { return '<path d="M-18 9L-3-2M-13 17L1 5M-19.5 14.5L-2 1.5" stroke="#B79BE0" stroke-width="2.6" stroke-linecap="round" opacity=".9"/><g transform="translate(5 -4) rotate(14)"><path d="' + starD(13, 6) + '" fill="#FFE08A"' + SW + '/>' + happy(-3, 3, 0.6, 1.6) + smile(0, 3.4, 1.4) + '</g>' + star4(-12, -13, 2.8, '#FFE08A') + star4(15, 13, 2.4, '#D9C6F2'); },
    'stk-7': function () {
      return '<path d="M-8 4C-10 9-6 11-8 17M-3 5C-4 10-1 12-3 18.5M3 5C4 10 1 12 3 18.5M8 4C10 9 6 11 8 17" fill="none" stroke="#F59AAE" stroke-width="2.2" stroke-linecap="round"/>' +
        '<path d="M-14 5C-15-8-7-15.5 0-15.5C7-15.5 15-8 14 5C10 7 6 4 3 6C1 7-1 7-3 6C-6 4-10 7-14 5Z" fill="#F9C3D8"' + SW + '/><path d="M-8.4-6C-7.4-10-4.4-12-1.4-12.4" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".85"/>' +
        eyes(-4.4, 4.4, -2, 1.7) + smile(0, 1.4, 1.6) + blush(-8.4, 8.4, 1.2) + '<circle cx="7.4" cy="-9" r="1.2" fill="#fff" opacity=".8"/>';
    },
    'stk-8': function () { var C = ['#F2838B', '#FFD45E', '#76C2D4', '#B79BE0']; return '<circle r="19" fill="#4E4A72"' + SW + '/>' + rot(12, 30, 0, 0, function (i) { var c = C[i % 4]; return '<path d="M0-6.5V-13.5" stroke="' + c + '" stroke-width="2.4" stroke-linecap="round"/><circle cy="-16" r="1.6" fill="' + c + '"/>'; }) + '<circle r="3.4" fill="#FFE08A"/>' + star4(-11, 11, 2.2, '#FFF3D1') + star4(12, -11, 1.8, '#FFF3D1'); },
    'stk-9': function () { return thick('M-15 17L3-3', '#7A68A8', 3) + thick('M-15 17L-11 12.6', '#FFE08A', 3) + '<g transform="translate(7 -7) rotate(-12)"><path d="' + starD(10, 4.6) + '" fill="#FFE08A"' + SW + '/></g>' + star4(15, 7, 2.8, '#FFE08A') + star4(-6, -12, 2.4, '#D9C6F2') + '<circle cx="16" cy="-16" r="1.5" fill="#F7A3B8"/><circle cx="-1" cy="4" r="1.1" fill="#D9C6F2"/>'; },
    'stk-10': function () {
      return thick('M9 15C17 15 19.5 8 16 3.5', '#3A3340', 3.2) + '<path d="M-10 16.5C-12 8-10 2-6-1H6C10 2 12 8 10 16.5Z" fill="#3A3340"' + SW + '/>' +
        '<path d="M-11-6L-10-18.5L-3-12Z" fill="#3A3340"' + SW + '/><path d="M11-6L10-18.5L3-12Z" fill="#3A3340"' + SW + '/><ellipse cx="0" cy="-6" rx="11" ry="9" fill="#3A3340"' + SW + '/>' +
        '<path d="M-9.4-9.6L-9-15.4L-5.6-12.2Z" fill="#B4566E"/><path d="M9.4-9.6L9-15.4L5.6-12.2Z" fill="#B4566E"/>' +
        '<ellipse cx="-4.4" cy="-6" rx="2.6" ry="3" fill="#FFD45E"/><ellipse cx="4.4" cy="-6" rx="2.6" ry="3" fill="#FFD45E"/><ellipse cx="-4.4" cy="-6" rx=".9" ry="2.2" fill="#2A2228"/><ellipse cx="4.4" cy="-6" rx=".9" ry="2.2" fill="#2A2228"/>' +
        '<path d="M-1.1-2h2.2L0-.9Z" fill="#F5AFC4"/><path d="M-6.4 1.6C-2 3.6 2 3.6 6.4 1.6" stroke="#E2435E" stroke-width="2" fill="none" stroke-linecap="round"/><circle cy="4.4" r="1.9" fill="#FFD45E" stroke="' + INK + '" stroke-width="1"/>';
    },
    'stk-11': function () { return '<path d="M0 10L0 18.5" stroke="#A85A34" stroke-width="2.2" stroke-linecap="round"/><path d="M0-17.5L3-9L8-12L7-5L15.5-7L11 0L16.5 3L8 5L9 11.5L2 7.5L0 10.5L-2 7.5L-9 11.5L-8 5L-16.5 3L-11 0L-15.5-7L-7-5L-8-12L-3-9Z" fill="#E8794E"' + SW + '/><path d="M0 10V-12M0 4L10-2M0 4L-10-2M0 7.6L6 9.4M0 7.6L-6 9.4" fill="none" stroke="#C25A34" stroke-width="1.2" stroke-linecap="round"/>'; },
    'stk-12': function () {
      return '<path d="M-3-3.6C-8-10-8.6-17-4.4-19.5C-.4-15.6-.4-9-1.2-3.6Z" fill="' + LEAF + '"' + SW + '/><path d="M3-3.4C3-10 6.4-16.4 11.6-17.4C12.6-12 9.6-7 5.4-2.6Z" fill="' + LEAF + '"' + SW + '/><path d="M-3.6-6C-4.6-10-4.6-14-4.2-17M4.2-5.6C5.6-9 7.6-12.6 10-15" fill="none" stroke="' + STEM + '" stroke-width="1" stroke-linecap="round"/>' +
        '<path d="M-15.5 10C-15.5 0-8-5 1-5C10-5 16.5 1 16.5 9C16.5 14 12.6 16.5 6.6 16.5H-9.4C-13.4 16.5-15.5 14-15.5 10Z" fill="#FFFFFF"' + SW + '/>' +
        '<circle cx="-4" cy="4" r="2.1" fill="#E2435E" stroke="' + INK + '" stroke-width="1"/><circle cx="6" cy="4" r="2.1" fill="#E2435E" stroke="' + INK + '" stroke-width="1"/><circle cx="-3.3" cy="3.3" r=".7" fill="#fff"/><circle cx="6.7" cy="3.3" r=".7" fill="#fff"/>' +
        '<ellipse cx="-8.6" cy="8" rx="2.6" ry="1.5" fill="#F59AAE" opacity=".55"/><ellipse cx="10.6" cy="8" rx="2.6" ry="1.5" fill="#F59AAE" opacity=".55"/><circle cx="-15" cy="-9" r="1.5" fill="#BFD8EC"/><circle cx="15" cy="-6" r="1.1" fill="#BFD8EC"/>';
    }
  };
  A.sticker = function (id, cls) { var f = STK[id] || STK.heart; return '<svg viewBox="-24 -24 48 48" class="tl-stksvg' + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + f() + '</svg>'; };
  // ── 心情 A.mood()：8 種圓圓的小臉，手帳的心情記錄用 ──
  A.MOODS = [['joy', '開心', '#FFD45E'], ['love', '幸福', '#F7A3B8'], ['calm', '平靜', '#A9D08F'], ['fire', '有幹勁', '#FFB65E'], ['tired', '好累', '#D9C9B6'], ['sad', '難過', '#A9CFF2'], ['anx', '焦慮', '#C9B4EA'], ['angry', '煩躁', '#F2938F']];
  var MOODF = {
    joy: function () { return happy(-5.4, 5.4, -1.6, 2.6) + '<path d="M-4.4 3.4Q0 9 4.4 3.4Z" fill="#B4566E"' + SW + '/>' + blush(-9, 9, 3); },
    love: function () { return heartPath(-5.4, -2, 0.62, '#E2435E') + heartPath(5.4, -2, 0.62, '#E2435E') + smile(0, 4.4, 2.6) + blush(-9.4, 9.4, 3.4); },
    calm: function () { return sleepy(-5.4, 5.4, -2.6, 2.6) + smile(0, 4, 1.8) + blush(-9, 9, 2.6); },
    fire: function () { return '<path d="M-8.6-6.6L-3-5M8.6-6.6L3-5" fill="none"' + SW + '/>' + eyes(-5, 5, -1.6, 1.9) + '<path d="M-4 3.4Q0 7.6 4 3.4" fill="#fff"' + SW + '/><path d="M2-15c3.4 2.6 3.6 6 1.4 7.6C5-10 2.6-11.4 1-12.4c.4 1.6-1 2.6-2.2 3C-2.4-11.4-1-14 2-15Z" fill="#F2838B" stroke="' + INK + '" stroke-width="1.1" stroke-linejoin="round"/>'; },
    tired: function () { return '<path d="M-8.4-1.6h5.4M3-1.6h5.4" fill="none"' + SW + '/><path d="M-3.6 5c1.2-1.2 2.4 1.2 3.6 0s2.4 1.2 3.6 0" fill="none"' + SW + '/><path d="M10.4-8c0 1.8-1.2 2.8-2.4 2.8S5.6-6.2 5.6-8 8-12 8-12s2.4 2.2 2.4 4Z" fill="#DDF0FB" stroke="' + INK + '" stroke-width="1.1"/>'; },
    sad: function () { return '<path d="M-8.6-5.4L-3.4-6.6M8.6-5.4L3.4-6.6" fill="none"' + SW + '/>' + eyes(-5, 5, -1.4, 1.9) + '<path d="M-3.4 6Q0 2.8 3.4 6" fill="none"' + SW + '/><path d="M-6.4 1.6c0 1.6-.8 2.6-1.8 2.6s-1.8-1-1.8-2.6 1.8-3.4 1.8-3.4 1.8 1.8 1.8 3.4Z" fill="#A9CFF2" stroke="' + INK + '" stroke-width="1"/>'; },
    anx: function () { return '<circle cx="-5" cy="-1.6" r="3" fill="#fff"' + SW + '/><circle cx="5" cy="-1.6" r="3" fill="#fff"' + SW + '/><circle cx="-5" cy="-1.4" r="1.1" fill="#3B2E28"/><circle cx="5" cy="-1.4" r="1.1" fill="#3B2E28"/><path d="M-4 5.4l2-1.4 2 1.4 2-1.4 2 1.4" fill="none"' + SW + '/><path d="M11-7.6c0 1.6-1 2.6-2.1 2.6S6.8-6 6.8-7.6 8.9-11 8.9-11s2.1 1.8 2.1 3.4Z" fill="#DDF0FB" stroke="' + INK + '" stroke-width="1"/>'; },
    angry: function () { return '<path d="M-8.6-6.4L-3-4.4M8.6-6.4L3-4.4" fill="none"' + SW + '/>' + eyes(-5, 5, -1, 1.8) + '<path d="M-3.6 5.6Q0 3 3.6 5.6" fill="none"' + SW + '/><path d="M8.4-12.4l1.6 1.6M12-12.4l-1.6 1.6M8.4-8.4l1.6-1.6M12-8.4l-1.6-1.6" stroke="#CF5560" stroke-width="1.6" stroke-linecap="round"/>'; }
  };
  A.mood = function (k, cls) { var m = A.MOODS.filter(function (x) { return x[0] === k; })[0] || A.MOODS[0]; return '<svg viewBox="-16 -16 32 32" class="tl-moodsvg' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><circle r="13.6" fill="' + m[2] + '"' + SW + '/><path d="M-8-7.6C-6.6-9.8-4.6-11-2.4-11.4" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>' + (MOODF[m[0]] || MOODF.joy)() + '</svg>'; };
  A.trackIc = function (id, cat) { return A.IC['t_' + id] ? 't_' + id : A.IC['c_' + cat] ? 'c_' + cat : 'note'; };
  // 不認得的圖示名稱一律畫成小點（以前會把名稱當成路徑資料）
  A.svg = function (k, cls) { var d = A.IC[k]; if (d == null) d = /^[Mm]\s*[\d.\-]/.test(String(k)) ? k : A.IC.dot; return '<svg viewBox="0 0 24 24"' + (cls ? ' class="' + cls + '"' : '') + ' aria-hidden="true"><path d="' + d + '"/></svg>'; };
  window.TLArt = A;
})();
