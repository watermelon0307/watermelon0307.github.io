/* 歲序簿 MONEY JOURNAL — 原創 SVG 素材庫（全部用程式畫，沒有外部圖檔、沒有 Emoji、沒有現成圖示）
 *
 * 統一的造型語言：0.5／0.9／1.3 三種線寬、圓頭線端、雕版式的排線陰影；每個物件都用同一組「材質」class 上色，
 * 三套主題各自提供同名的漸層與紋理（LG.A.defs(theme)），所以同一個物件可以整組換膚：
 *   mt-silver 銀色金屬（冷色多段反光＋拉絲紋理）   mt-porc 珍珠陶瓷（半霧面釉）   mt-glass 冰川玻璃（厚邊、淡藍折射）
 *   mt-ribbon 絲綢緞帶（柔和高光＋織紋）           mt-pearl 珍珠                 mt-wax 火漆      mt-paper 藝術紙
 *   ln 主線  ln2 細線  ln3 極細線  ink 實心墨色  occ 遮住後方線條的底色
 *
 * 素材類別（企劃第 05 節）：
 *   植物線稿  flower(id,{g})：百合 lily、白薔薇 rose、鳶尾 iris、鈴蘭 valley、繡球 hydrangea、銀蓮花 anemone（g＝0–1 生長進度）
 *   幾何構成  tri／diamond／rings／orbit        精密線條  cross／ruler／leader／cropMarks
 *   印刷元素  roman／microtext／barcode         金屬部件  gear／key／ornFrame（懷錶在 objects）
 *   透明材質  crystal（真的 3D 多面體投影，可旋轉）  紙質  paperTile／lace   布料  ribbonBand／bow／pearlString
 *   印章      waxSeal／badge／foilMark／stamp   功能物件  musicBox／envelope／ticket／glasshouse／pocketWatch／specimenFile／ledgerBook
 *   動態粒子  dust／inkBloom／glints
 */
(function () {
  'use strict';
  var LG = window.LG = window.LG || {};
  if (LG.A) return;
  var A = {};
  var TAU = Math.PI * 2, RAD = Math.PI / 180;
  function f(n) { return Math.round(n * 10) / 10; }
  function f2(n) { return Math.round(n * 100) / 100; }
  function clamp(x, a, b) { return Math.max(a == null ? 0 : a, Math.min(b == null ? 1 : b, x)); }
  function ease(t) { t = clamp(t); return t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function pol(cx, cy, r, deg) { var a = (deg - 90) * RAD; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function rng(seed) { var s = seed >>> 0 || 1; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  A.util = { f: f, clamp: clamp, ease: ease, lerp: lerp, pol: pol, esc: esc, rng: rng };

  var ROMAN = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  A.roman = function (n) { n = Math.max(1, Math.floor(n)); var s = ''; ROMAN.forEach(function (r) { while (n >= r[0]) { s += r[1]; n -= r[0]; } }); return s; };
  A.MONTH_EN = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
  A.MONTH_ZH = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
  A.WEEK_ZH = ['日', '一', '二', '三', '四', '五', '六'];
  A.WEEK_EN = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

  // =====================================================================
  //  紋理磚（canvas 程序產生）：藝術紙纖維、金屬拉絲、絲綢織紋
  // =====================================================================
  var tiles = {};
  function tile(name, w, h, draw) {
    if (tiles[name]) return tiles[name];
    try {
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var x = c.getContext('2d'); draw(x, w, h, rng(name.length * 7919 + 13));
      tiles[name] = c.toDataURL('image/png');
    } catch (e) { tiles[name] = ''; }
    return tiles[name];
  }
  /** 藝術紙：細纖維、極淡顆粒、不規則墨色。dark＝深色紙（星序金庫用的夜色紙） */
  A.paperTile = function (dark) {
    return tile(dark ? 'paper-dark' : 'paper', 256, 256, function (x, w, h, r) {
      var i, a, px, py;
      for (i = 0; i < 26; i++) {   // 不規則墨色：大塊、很淡的雲斑
        px = r() * w; py = r() * h; var rad = 30 + r() * 70, g = x.createRadialGradient(px, py, 0, px, py, rad);
        var tone = r() < 0.5 ? (dark ? '160,170,255' : '120,96,60') : (dark ? '10,12,30' : '255,255,255');
        g.addColorStop(0, 'rgba(' + tone + ',' + (dark ? 0.035 : 0.05) + ')'); g.addColorStop(1, 'rgba(' + tone + ',0)');
        x.fillStyle = g;
        [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]].forEach(function (o) { x.save(); x.translate(o[0], o[1]); x.fillRect(px - rad, py - rad, rad * 2, rad * 2); x.restore(); });
      }
      for (i = 0; i < 5200; i++) {   // 極淡顆粒
        a = r() * (dark ? 0.09 : 0.07); x.fillStyle = r() < 0.55 ? 'rgba(' + (dark ? '210,215,255' : '70,56,36') + ',' + a + ')' : 'rgba(' + (dark ? '0,0,10' : '255,255,255') + ',' + a * 1.6 + ')';
        x.fillRect(r() * w, r() * h, 1, 1);
      }
      x.lineCap = 'round';
      for (i = 0; i < 420; i++) {   // 細纖維
        px = r() * w; py = r() * h; var len = 4 + r() * 16, ang = r() * TAU, bend = (r() - 0.5) * 8;
        x.strokeStyle = r() < 0.6 ? 'rgba(' + (dark ? '190,196,255' : '96,78,52') + ',' + (0.03 + r() * 0.07) + ')' : 'rgba(' + (dark ? '0,0,12' : '255,255,255') + ',' + (0.1 + r() * 0.2) + ')';
        x.lineWidth = 0.4 + r() * 0.5; x.beginPath(); x.moveTo(px, py);
        x.quadraticCurveTo(px + Math.cos(ang) * len / 2 + bend, py + Math.sin(ang) * len / 2 - bend, px + Math.cos(ang) * len, py + Math.sin(ang) * len); x.stroke();
      }
    });
  };
  /** 金屬拉絲：水平方向的極細明暗線 */
  A.brushTile = function () {
    return tile('brush', 128, 64, function (x, w, h, r) {
      for (var y = 0; y < h; y++) { var n = 1 + Math.floor(r() * 3); for (var k = 0; k < n; k++) { var a = r() * 0.16, px = r() * w, len = 20 + r() * 110; x.fillStyle = r() < 0.5 ? 'rgba(255,255,255,' + a + ')' : 'rgba(20,30,50,' + a * 0.8 + ')'; x.fillRect(px, y, len, 1); if (px + len > w) x.fillRect(0, y, px + len - w, 1); } }
    });
  };
  /** 絲綢：細密斜紋 */
  A.silkTile = function () {
    return tile('silk', 12, 12, function (x, w, h) {
      x.lineWidth = 0.7;
      for (var i = -12; i < 24; i += 3) { x.strokeStyle = 'rgba(255,255,255,.2)'; x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 12, 12); x.stroke(); x.strokeStyle = 'rgba(10,20,50,.1)'; x.beginPath(); x.moveTo(i + 1.5, 0); x.lineTo(i + 13.5, 12); x.stroke(); }
    });
  };

  // =====================================================================
  //  材質定義：三套主題各一組同名的漸層／紋理／濾鏡
  // =====================================================================
  function lg(id, x1, y1, x2, y2, stops, extra) {
    return '<linearGradient id="' + id + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"' + (extra || '') + '>' + stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>'; }).join('') + '</linearGradient>';
  }
  function rg(id, cx, cy, r, stops, extra) {
    return '<radialGradient id="' + id + '" cx="' + cx + '" cy="' + cy + '" r="' + r + '"' + (extra || '') + '>' + stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>'; }).join('') + '</radialGradient>';
  }
  var PAL = {
    porcelain: {
      silver: [[0, '#F6F9FC'], [.2, '#C6D0DB'], [.42, '#8795A6'], [.55, '#EAF0F5'], [.74, '#A8B4C2'], [1, '#69788A']],
      silverV: [[0, '#72808F'], [.22, '#EEF3F7'], [.45, '#A3B0BE'], [.62, '#FBFDFE'], [.82, '#96A3B2'], [1, '#5F6D7E']],
      porc: [[0, '#FFFFFF'], [.55, '#F1F5F9'], [1, '#D3DEE9']],
      porcDeep: [[0, '#E6EDF4'], [1, '#BFCDDC']],
      glass: [[0, '#CBE3F3', .62], [.38, '#FFFFFF', .1], [.7, '#B9D8EE', .22], [1, '#8FBBDB', .5]],
      glassEdge: [[0, '#8DB6D5'], [.5, '#F2FAFF'], [1, '#6E9CC0']],
      ribbon: [[0, '#7FA6C8'], [.25, '#CFE2F1'], [.5, '#86ABCB'], [.78, '#B9D3E7'], [1, '#6990B4']],
      ribbonDark: [[0, '#5D83A8'], [1, '#89ACCB']],
      pearl: [[0, '#FFFFFF'], [.45, '#EEF2F7'], [.85, '#C5D0DE'], [1, '#A7B5C8']],
      wax: [[0, '#B9D0E4'], [.55, '#7398BC'], [1, '#456A92']],
      irid: [[0, '#E3D6F5', .7], [.35, '#C4E6F4', .55], [.7, '#F7DDE8', .6], [1, '#CFDDF9', .7]],
      hatch: '#5E7F9E', hatchA: 0, brushA: .55, paperA: .5
    },
    fragments: {
      silver: [[0, '#FFFEFA'], [.5, '#F3EFE4'], [1, '#E2DCCB']],
      silverV: [[0, '#E9E4D5'], [.5, '#FFFEFA'], [1, '#E2DCCB']],
      porc: [[0, '#FFFFFC'], [.6, '#F8F5EC'], [1, '#ECE6D7']],
      porcDeep: [[0, '#EFEADC'], [1, '#DDD6C3']],
      glass: [[0, '#1F3FBF', .07], [.4, '#FFFFFF', .02], [1, '#1F3FBF', .11]],
      glassEdge: [[0, '#1F3FBF'], [.5, '#5A76DB'], [1, '#1F3FBF']],
      ribbon: [[0, '#1B37A8'], [.3, '#3F5ED6'], [.55, '#1F3FBF'], [.8, '#3552C9'], [1, '#16308F']],
      ribbonDark: [[0, '#122A82'], [1, '#1F3FBF']],
      pearl: [[0, '#FFFFFF'], [.6, '#F5F1E6'], [1, '#D9D2BF']],
      wax: [[0, '#D0694C'], [.55, '#B4452C'], [1, '#86301D']],
      irid: [[0, '#1F3FBF', .12], [.5, '#FFFFFF', .05], [1, '#B4452C', .1]],
      hatch: '#1F3FBF', hatchA: .5, brushA: 0, paperA: .9
    },
    astral: {
      silver: [[0, '#F5F6FD'], [.2, '#B8BCDB'], [.44, '#5E6390'], [.56, '#E2E4F6'], [.76, '#8F94BD'], [1, '#3F446E']],
      silverV: [[0, '#474C78'], [.24, '#E6E8F8'], [.46, '#8388B4'], [.62, '#FAFAFF'], [.84, '#7479A6'], [1, '#353A62']],
      porc: [[0, '#2A3160'], [.55, '#171D40'], [1, '#0B0F26']],
      porcDeep: [[0, '#10142E'], [1, '#1E2550']],
      glass: [[0, '#BDB4FF', .34], [.4, '#9CCBFF', .08], [.72, '#FFC9EA', .14], [1, '#B6B0F0', .36]],
      glassEdge: [[0, '#A9A4E0'], [.5, '#F4F2FF'], [1, '#8FB9E8']],
      ribbon: [[0, '#6B67A8'], [.28, '#D6D3F6'], [.5, '#7C78B8'], [.78, '#B9B5E6'], [1, '#4F4C8A']],
      ribbonDark: [[0, '#3F3C74'], [1, '#6F6BAC']],
      pearl: [[0, '#FFFFFF'], [.45, '#DAD7F4'], [.85, '#8D89C4'], [1, '#5F5C99']],
      wax: [[0, '#CFCBF0'], [.55, '#827EBE'], [1, '#44417C']],
      irid: [[0, '#CDBBFF', .75], [.33, '#A5DDF6', .6], [.66, '#FFCFE6', .6], [1, '#C4CCFF', .75]],
      hatch: '#B9B5E6', hatchA: 0, brushA: .4, paperA: .7
    }
  };
  A.PAL = PAL;
  /** 整份 <defs>：切換主題時整組換掉，所有物件跟著換材質 */
  A.defs = function (theme) {
    var p = PAL[theme] || PAL.fragments, dark = theme === 'astral';
    var paper = A.paperTile(dark), brush = A.brushTile(), silk = A.silkTile();
    var h = '';
    h += lg('lg-silver', 0, 0, 1, 1, p.silver) + lg('lg-silver-v', 0, 0, 0, 1, p.silverV) + lg('lg-silver-h', 0, 0, 1, 0, p.silverV);
    h += lg('lg-porc', 0, 0, .3, 1, p.porc) + lg('lg-porc-deep', 0, 0, 0, 1, p.porcDeep);
    h += rg('lg-porc-r', '38%', '30%', '80%', p.porc);
    h += lg('lg-glass', 0, 0, 1, 1, p.glass) + lg('lg-glass-edge', 0, 0, 1, 1, p.glassEdge);
    h += lg('lg-ribbon', 0, 0, 1, 0, p.ribbon) + lg('lg-ribbon-v', 0, 0, 0, 1, p.ribbon) + lg('lg-ribbon-dark', 0, 0, 0, 1, p.ribbonDark);
    h += rg('lg-pearl', '36%', '30%', '75%', p.pearl) + rg('lg-wax', '40%', '34%', '72%', p.wax);
    h += lg('lg-irid', 0, 0, 1, 1, p.irid);
    h += lg('lg-shine', 0, 0, 1, 1, [[0, '#FFFFFF', 0], [.45, '#FFFFFF', .0], [.5, '#FFFFFF', .7], [.55, '#FFFFFF', 0], [1, '#FFFFFF', 0]]);
    if (paper) h += '<pattern id="lg-p-paper" width="256" height="256" patternUnits="userSpaceOnUse"><image href="' + paper + '" width="256" height="256" opacity="' + p.paperA + '"/></pattern>';
    if (brush) h += '<pattern id="lg-p-brush" width="128" height="64" patternUnits="userSpaceOnUse"><image href="' + brush + '" width="128" height="64" opacity="' + p.brushA + '"/></pattern>';
    if (silk) h += '<pattern id="lg-p-silk" width="12" height="12" patternUnits="userSpaceOnUse"><image href="' + silk + '" width="12" height="12"/></pattern>';
    // 雕版排線（三種密度）：生活標本把金屬與暗面畫成排線
    [['1', 5], ['2', 3.2], ['3', 2]].forEach(function (d) {
      h += '<pattern id="lg-p-hatch' + d[0] + '" width="' + d[1] + '" height="' + d[1] + '" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><line x1="0" y1="0" x2="0" y2="' + d[1] + '" stroke="' + p.hatch + '" stroke-width=".45" opacity="' + (p.hatchA || .55) + '"/></pattern>';
    });
    // 鏤空蕾絲：扇形連環＋小孔（當成 mask 的圖樣：白＝留、黑＝透空）
    h += '<pattern id="lg-p-lace" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="#fff"/>' +
      '<circle cx="12" cy="12" r="4.2" fill="#000"/><circle cx="0" cy="0" r="4.2" fill="#000"/><circle cx="24" cy="0" r="4.2" fill="#000"/><circle cx="0" cy="24" r="4.2" fill="#000"/><circle cx="24" cy="24" r="4.2" fill="#000"/>' +
      '<circle cx="12" cy="0" r="1.5" fill="#000"/><circle cx="0" cy="12" r="1.5" fill="#000"/><circle cx="24" cy="12" r="1.5" fill="#000"/><circle cx="12" cy="24" r="1.5" fill="#000"/>' +
      '<circle cx="6" cy="6" r=".9" fill="#000"/><circle cx="18" cy="6" r=".9" fill="#000"/><circle cx="6" cy="18" r=".9" fill="#000"/><circle cx="18" cy="18" r=".9" fill="#000"/></pattern>';
    h += '<pattern id="lg-p-lace-ln" width="24" height="24" patternUnits="userSpaceOnUse"><g fill="none" stroke="currentColor" stroke-width=".45">' +
      '<circle cx="12" cy="12" r="5.4"/><circle cx="0" cy="0" r="5.4"/><circle cx="24" cy="0" r="5.4"/><circle cx="0" cy="24" r="5.4"/><circle cx="24" cy="24" r="5.4"/><path d="M12 6.6Q15 9 17.4 12Q15 15 12 17.4Q9 15 6.6 12Q9 9 12 6.6z"/></g></pattern>';
    // 浮雕（火漆、徽章、陶瓷浮雕）
    h += '<filter id="lg-f-emboss" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur in="SourceAlpha" stdDeviation="1.1" result="b"/>' +
      '<feSpecularLighting in="b" surfaceScale="3.2" specularConstant=".85" specularExponent="16" lighting-color="#fff" result="s"><feDistantLight azimuth="225" elevation="48"/></feSpecularLighting>' +
      '<feComposite in="s" in2="SourceAlpha" operator="in" result="s2"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="s2"/></feMerge></filter>';
    // 壓印凹凸（紙上的鋼印）
    h += '<filter id="lg-f-deboss" x="-5%" y="-5%" width="110%" height="110%"><feOffset in="SourceAlpha" dx=".6" dy=".7" result="o"/><feComposite in="o" in2="SourceAlpha" operator="out" result="sh"/><feFlood flood-color="#fff" flood-opacity=".8"/><feComposite in2="sh" operator="in" result="hl"/>' +
      '<feOffset in="SourceAlpha" dx="-.5" dy="-.6" result="o2"/><feComposite in="o2" in2="SourceAlpha" operator="out" result="sh2"/><feFlood flood-color="#000" flood-opacity=".22"/><feComposite in2="sh2" operator="in" result="dk"/><feMerge><feMergeNode in="hl"/><feMergeNode in="dk"/></feMerge></filter>';
    // 墨水暈染（切換主題）
    h += '<filter id="lg-f-ink" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".012 .018" numOctaves="3" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="90" xChannelSelector="R" yChannelSelector="G"/></filter>';
    h += '<filter id="lg-f-inkedge" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="1" seed="2" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.6"/></filter>';
    h += '<filter id="lg-f-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter>';
    return h;
  };

  // =====================================================================
  //  植物線稿：六種花，共用同一套筆觸（主線 fl-p、葉 fl-l、莖 fl-s、細脈 fl-v、花心 fl-c）
  //  viewBox 0 0 100 140，土面在 y=138。g＝0–1：種子 → 抽芽 → 展葉 → 含苞 → 初綻 → 盛放
  // =====================================================================
  function qpt(p0, p1, p2, t) { var u = 1 - t; return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]; }
  function qtan(p0, p1, p2, t) { return Math.atan2(2 * (1 - t) * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]), 2 * (1 - t) * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0])) / RAD + 90; }
  function qsub(p0, p1, p2, t) { var a = [lerp(p0[0], p1[0], t), lerp(p0[1], p1[1], t)], e = qpt(p0, p1, p2, t); return 'M' + f(p0[0]) + ' ' + f(p0[1]) + 'Q' + f(a[0]) + ' ' + f(a[1]) + ' ' + f(e[0]) + ' ' + f(e[1]); }
  var di = 0, HEAD = false;
  function pa(cls, d, tr, extra) { if (HEAD && cls.indexOf('fl-s') === 0) return ''; return '<path class="' + cls + ' dr" style="--i:' + (di++) + '" pathLength="1" d="' + d + '"' + (tr ? ' transform="' + tr + '"' : '') + (extra || '') + '/>'; }
  function T(x, y, ang, sc) { return 'translate(' + f(x) + ' ' + f(y) + ') rotate(' + f(ang) + ')' + (sc != null && sc !== 1 ? ' scale(' + f2(sc) + ')' : ''); }
  // 花瓣外形（局部座標：基部 0,0，尖端 0,-len）
  function dPetal(len, wid, kind) {
    var w = wid, l = len;
    if (kind === 'point') return 'M0 0C' + f(-w * .7) + ' ' + f(-l * .12) + ' ' + f(-w * 1.05) + ' ' + f(-l * .58) + ' 0 ' + f(-l) + 'C' + f(w * 1.05) + ' ' + f(-l * .58) + ' ' + f(w * .7) + ' ' + f(-l * .12) + ' 0 0Z';
    if (kind === 'round') return 'M0 0C' + f(-w * .9) + ' ' + f(-l * .1) + ' ' + f(-w * 1.25) + ' ' + f(-l * .92) + ' ' + f(-w * .22) + ' ' + f(-l) + 'Q0 ' + f(-l * .93) + ' ' + f(w * .22) + ' ' + f(-l) + 'C' + f(w * 1.25) + ' ' + f(-l * .92) + ' ' + f(w * .9) + ' ' + f(-l * .1) + ' 0 0Z';
    if (kind === 'obov') return 'M0 0C' + f(-w * .5) + ' ' + f(-l * .2) + ' ' + f(-w * 1.2) + ' ' + f(-l * .78) + ' ' + f(-w * .5) + ' ' + f(-l * .97) + 'Q0 ' + f(-l * 1.06) + ' ' + f(w * .5) + ' ' + f(-l * .97) + 'C' + f(w * 1.2) + ' ' + f(-l * .78) + ' ' + f(w * .5) + ' ' + f(-l * .2) + ' 0 0Z';
    return 'M0 0C' + f(-w) + ' ' + f(-l * .3) + ' ' + f(-w) + ' ' + f(-l * .75) + ' 0 ' + f(-l) + 'C' + f(w) + ' ' + f(-l * .75) + ' ' + f(w) + ' ' + f(-l * .3) + ' 0 0Z';
  }
  function petal(x, y, ang, len, wid, kind, veins, sc) {
    var tr = T(x, y, ang, sc), h = pa('fl-p occ', dPetal(len, wid, kind), tr);
    if (veins !== false) h += pa('fl-v', 'M0 ' + f(-len * .08) + 'Q' + f(wid * .12) + ' ' + f(-len * .5) + ' 0 ' + f(-len * .86), tr);
    if (veins === 2) h += pa('fl-v', 'M' + f(-wid * .2) + ' ' + f(-len * .16) + 'Q' + f(-wid * .5) + ' ' + f(-len * .45) + ' ' + f(-wid * .42) + ' ' + f(-len * .7), tr) + pa('fl-v', 'M' + f(wid * .2) + ' ' + f(-len * .16) + 'Q' + f(wid * .5) + ' ' + f(-len * .45) + ' ' + f(wid * .42) + ' ' + f(-len * .7), tr);
    return h;
  }
  // 披針形葉：中脈＋側脈
  function leaf(x, y, ang, len, wid, sc, veins, curve) {
    if (sc <= 0.02 || HEAD) return '';
    var tr = T(x, y, ang, sc), c = curve || 0;
    var d = 'M0 0C' + f(-wid + c) + ' ' + f(-len * .25) + ' ' + f(-wid * .8 + c * 1.5) + ' ' + f(-len * .7) + ' ' + f(c * 2) + ' ' + f(-len) + 'C' + f(wid * .9 + c * 1.5) + ' ' + f(-len * .66) + ' ' + f(wid + c) + ' ' + f(-len * .22) + ' 0 0Z';
    var h = pa('fl-l occ', d, tr) + pa('fl-v', 'M0 0Q' + f(c * 1.2) + ' ' + f(-len * .5) + ' ' + f(c * 1.9) + ' ' + f(-len * .94), tr);
    for (var i = 1; i <= (veins || 0); i++) {
      var t = i / ((veins || 0) + 1), yy = -len * t, k = Math.sin(t * Math.PI) * wid * .72, cx = c * 2 * t * t;
      h += pa('fl-v', 'M' + f(cx) + ' ' + f(yy) + 'Q' + f(cx - k * .6) + ' ' + f(yy - len * .07) + ' ' + f(cx - k) + ' ' + f(yy - len * .13), tr) + pa('fl-v', 'M' + f(cx) + ' ' + f(yy) + 'Q' + f(cx + k * .6) + ' ' + f(yy - len * .07) + ' ' + f(cx + k) + ' ' + f(yy - len * .13), tr);
    }
    return h;
  }
  // 鋸齒緣卵形葉（薔薇、繡球）
  function serrLeaf(x, y, ang, len, wid, sc, teeth, veins) {
    if (sc <= 0.02 || HEAD) return '';
    var tr = T(x, y, ang, sc), n = teeth || 7, i, t, w, yy, d = 'M0 0', pts = [];
    function W(t) { return Math.sin(Math.pow(t, .72) * Math.PI) * wid; }
    for (i = 1; i <= n; i++) { t = i / n; pts.push([W(t), -len * t, W(t - .5 / n), -len * (t - .5 / n)]); }
    // 左緣：每一齒先鼓出去、再收一個小缺口
    for (i = 0; i < n; i++) { var q = pts[i]; d += 'Q' + f(-q[2] - .9) + ' ' + f(q[3] + .4) + ' ' + f(i === n - 1 ? 0 : -q[0]) + ' ' + f(i === n - 1 ? -len : q[1]) + (i < n - 1 ? 'l.75 .55' : ''); }
    for (i = n - 1; i >= 0; i--) { var q2 = pts[i], ex = i === 0 ? 0 : pts[i - 1][0], ey = i === 0 ? 0 : pts[i - 1][1]; d += (i < n - 1 ? '' : '') + 'Q' + f(q2[2] + .9) + ' ' + f(q2[3] + .4) + ' ' + f(i === 0 ? 0 : ex - .75) + ' ' + f(i === 0 ? 0 : ey + .55) + (i > 0 ? 'l.75 -.55' : ''); }
    var h = pa('fl-l occ', d + 'Z', tr) + pa('fl-v', 'M0 0L0 ' + f(-len * .95), tr);
    for (i = 1; i <= (veins || 3); i++) { t = i / ((veins || 3) + 1); w = W(t) * .8; yy = -len * t; h += pa('fl-v', 'M0 ' + f(yy) + 'Q' + f(-w * .6) + ' ' + f(yy - len * .04) + ' ' + f(-w) + ' ' + f(yy - len * .11), tr) + pa('fl-v', 'M0 ' + f(yy) + 'Q' + f(w * .6) + ' ' + f(yy - len * .04) + ' ' + f(w) + ' ' + f(yy - len * .11), tr); }
    return h;
  }
  function soil(seedOnly) {
    var h = pa('fl-v', 'M30 138.5H70') + pa('fl-v', 'M36 140.2h6M46 140.6h10M60 140.2h5');
    if (seedOnly) h += pa('fl-p occ', 'M50 137.5c-3.2 0-4.6-2.2-4.6-4.2 0-2.6 2.2-4.6 4.6-4.6s4.6 2 4.6 4.6c0 2-1.4 4.2-4.6 4.2Z') + pa('fl-v', 'M50 129v8.3');
    return h;
  }
  function stage(g) { return g < 0.06 ? 0 : g < 0.3 ? 1 : g < 0.55 ? 2 : g < 0.74 ? 3 : g < 0.97 ? 4 : 5; }
  A.STAGES = ['種子', '抽芽', '展葉', '含苞', '初綻', '盛放'];
  A.stage = stage;
  // 每一種花回傳整株的 SVG 片段
  var FL = {};
  // ---- 百合：六枚反捲的尖瓣、六支長雄蕊、互生的披針葉 ----
  FL.lily = function (g) {
    var p0 = [50, 138], p1 = [44, 96], p2 = [52, 46], st = ease(g / .5), top = qpt(p0, p1, p2, st), open = ease((g - .62) / .38), bud = ease((g - .46) / .2), h = '';
    h += pa('fl-s', qsub(p0, p1, p2, st));
    [[.2, -58, 26, .16], [.34, 54, 28, .24], [.48, -50, 26, .32], [.62, 48, 24, .4], [.76, -40, 20, .48]].forEach(function (L) {
      if (st < L[0]) return; var p = qpt(p0, p1, p2, L[0]); h += leaf(p[0], p[1], L[1], L[2], 4.6, ease((g - L[3]) / .2), 0, L[1] < 0 ? -2.5 : 2.5);
    });
    if (bud <= 0) return h;
    var cx = top[0], cy = top[1], len = lerp(15, 34, open) * lerp(.55, 1, bud), wid = lerp(4.2, 7.8, open);
    // 後三瓣
    [180, 60, -60].forEach(function (a) { h += petal(cx, cy, a * lerp(.06, 1, open), len * .92, wid * 1.08, 'point', open > .4 ? 2 : true); });
    // 前三瓣
    [0, 120, -120].forEach(function (a) { h += petal(cx, cy, a * lerp(.06, 1, open), len, wid, 'point', true); });
    if (open > .35) {
      var k = ease((open - .35) / .65);
      for (var i = 0; i < 6; i++) {
        var a = 30 + i * 60, e = pol(cx, cy, 17.5 * k, a), m = pol(cx, cy, 10 * k, a + 10);
        h += pa('fl-s', 'M' + f(cx) + ' ' + f(cy) + 'Q' + f(m[0]) + ' ' + f(m[1]) + ' ' + f(e[0]) + ' ' + f(e[1]), '', ' style="stroke-width:.55"');
        h += '<ellipse class="fl-c" cx="' + f(e[0]) + '" cy="' + f(e[1]) + '" rx="2.7" ry="1.05" transform="rotate(' + f(a + 62) + ' ' + f(e[0]) + ' ' + f(e[1]) + ')"/>';
      }
      [[4, -9], [-5, -7], [7, 3], [-7, 5], [1, 9], [-2, -12], [9, -4], [-9, -2]].forEach(function (d) { h += '<circle class="fl-c" cx="' + f(cx + d[0] * k) + '" cy="' + f(cy + d[1] * k) + '" r=".45"/>'; });
      h += '<circle class="fl-c" cx="' + f(cx) + '" cy="' + f(cy) + '" r="1.5"/>';
    }
    return h;
  };
  // ---- 白薔薇：層層圓瓣、中心螺旋、三出鋸齒葉、小刺 ----
  FL.rose = function (g) {
    var p0 = [50, 138], p1 = [57, 100], p2 = [48, 48], st = ease(g / .5), top = qpt(p0, p1, p2, st), open = ease((g - .62) / .38), bud = ease((g - .46) / .2), h = '';
    h += pa('fl-s', qsub(p0, p1, p2, st));
    [[.16, -1], [.4, 1], [.58, -1]].forEach(function (th) { if (st > th[0]) { var p = qpt(p0, p1, p2, th[0]); h += pa('fl-s', 'M' + f(p[0]) + ' ' + f(p[1] + 1.6) + 'q' + f(th[1] * 1.2) + ' -1.2 ' + f(th[1] * 3.4) + ' -2.6q' + f(-th[1] * 2.2) + ' -.4 ' + f(-th[1] * 3.2) + ' -1.6', '', ' style="stroke-width:.7"'); } });
    [[.28, -64, .2], [.5, 60, .32]].forEach(function (L) {
      if (st < L[0]) return; var p = qpt(p0, p1, p2, L[0]), s = ease((g - L[2]) / .22); if (s <= .02) return;
      var e = pol(p[0], p[1], 13 * s, L[1]), tip = e;
      h += pa('fl-s', 'M' + f(p[0]) + ' ' + f(p[1]) + 'L' + f(e[0]) + ' ' + f(e[1]), '', ' style="stroke-width:.7"');
      var mid = pol(p[0], p[1], 7 * s, L[1]);
      h += serrLeaf(mid[0], mid[1], L[1] - 58, 14, 5.2, s, 6, 3) + serrLeaf(mid[0], mid[1], L[1] + 58, 14, 5.2, s, 6, 3);
      h += serrLeaf(tip[0], tip[1], L[1], 19, 6.6, s, 7, 4);
    });
    if (bud <= 0) return h;
    var cx = top[0], cy = top[1] - 2 * open, i;
    // 萼片
    for (i = 0; i < 5; i++) h += petal(cx, cy, 36 + i * 72 + (1 - open) * (i * 72 > 180 ? -1 : 1) * 0, lerp(9, 24, open) * bud, 2.6, 'point', false);
    var R = lerp(9, 22, open) * bud;
    for (i = 0; i < 5; i++) h += petal(cx, cy, (i * 72 + 8) * lerp(.1, 1, open), R, R * .5, 'round', open > .5);
    if (open > .2) for (i = 0; i < 5; i++) h += petal(cx, cy, i * 72 + 44, R * .72, R * .4, 'round', false);
    if (open > .45) for (i = 0; i < 3; i++) h += petal(cx, cy, i * 120 + 14, R * .46, R * .3, 'round', false);
    var s = lerp(1, .9, open) * bud;
    h += pa('fl-p occ', 'M0 -4.6C3.4 -4.6 5 -2 4.6 .6 4.2 3.4 1.6 4.8 -.8 4.4 -3.4 4 -4.8 1.6 -4.2 -.8 -3.7 -2.8 -1.8 -3.8 0 -3.3 1.8 -2.9 2.8 -1.3 2.4 .3 2 1.7 .6 2.4 -.6 2 -1.7 1.6 -2.1 .5 -1.6 -.4', T(cx, cy, 20, s));
    return h;
  };
  // ---- 鳶尾：三枚直立的旗瓣、三枚下垂帶鬚的垂瓣、劍形葉 ----
  FL.iris = function (g) {
    var p0 = [50, 138], p1 = [52, 100], p2 = [50, 58], st = ease(g / .5), top = qpt(p0, p1, p2, st), open = ease((g - .62) / .38), bud = ease((g - .46) / .2), h = '';
    [[-15, 84, .08, -5], [13, 94, .16, 4], [-5, 68, .26, -2], [22, 60, .34, 6]].forEach(function (L) { h += leaf(50 + (L[0] < 0 ? -2 : 2), 138, L[0], L[1], 3.9, ease((g - L[2]) / .3), 0, L[3]); });
    h += pa('fl-s', qsub(p0, p1, p2, st));
    if (st > .7) h += leaf(qpt(p0, p1, p2, .7)[0], qpt(p0, p1, p2, .7)[1], 20, 17, 3.2, ease((g - .4) / .2), 0, 2);
    if (bud <= 0) return h;
    var cx = top[0], cy = top[1], k = lerp(.5, 1, bud), o = ease((open - .08) / .92);
    // 垂瓣：從花心往外探、再向下垂（左右各一，正面一枚）
    if (o > 0) {
      [1, -1].forEach(function (sx) {
        var tr = 'translate(' + f(cx) + ' ' + f(cy + 1) + ') scale(' + f2(sx * k * lerp(.35, 1, o)) + ' ' + f2(k * lerp(.35, 1, o)) + ')';
        h += pa('fl-p occ', 'M0 0C6 -4 15 -5 21 0C27 5 28 15 23 23C20 28 14 28 12 23C10 17 7 6 0 0Z', tr);
        h += pa('fl-v', 'M2 0C9 0 18 5 19 21', tr) + pa('fl-v', 'M6 -1.5C14 -2 22 4 23 15M3 2.5C8 5 13 12 14 21', tr);
        for (var j = 0; j < 4; j++) h += pa('fl-v', 'M' + f(5 + j * 2.6) + ' ' + f(.6 + j * 1.5) + 'l1.6 -1.9', tr);
      });
      var tr0 = T(cx, cy + 2, 180, k * lerp(.3, 1, o));
      h += pa('fl-p occ', 'M0 0C-3 -3 -8.6 -9 -8.4 -17C-8.2 -23 -3.4 -26 0 -26C3.4 -26 8.2 -23 8.4 -17C8.6 -9 3 -3 0 0Z', tr0) + pa('fl-v', 'M0 -2V-22M-2.4 -5Q-5.6 -11 -5.2 -18M2.4 -5Q5.6 -11 5.2 -18', tr0);
      for (var j2 = 0; j2 < 5; j2++) h += pa('fl-v', 'M-1.5 ' + f(-4 - j2 * 2.1) + 'h3', tr0);
    }
    // 旗瓣：三枚直立、向內合抱
    var sp = lerp(5, 27, open), L2 = lerp(15, 30, open) * k;
    [-1, 1].forEach(function (sx) {
      var tr = 'translate(' + f(cx) + ' ' + f(cy) + ') rotate(' + f(sx * sp) + ') scale(' + sx + ' 1)';
      h += pa('fl-p occ', 'M0 0C-5 -3 -10 -11 -8.5 ' + f(-L2 * .62) + 'C-7.5 ' + f(-L2 * .9) + ' -2 ' + f(-L2) + ' 1.5 ' + f(-L2 * .9) + 'C4 ' + f(-L2 * .6) + ' 3 -8 0 0Z', tr) + pa('fl-v', 'M-.6 -2C-3 -9 -4.6 ' + f(-L2 * .5) + ' -2.4 ' + f(-L2 * .86), tr) + pa('fl-v', 'M-2.4 -4C-6 -10 -6.6 ' + f(-L2 * .5) + ' -5 ' + f(-L2 * .74), tr);
    });
    h += petal(cx, cy, 0, L2 * 1.02, L2 * .25, 'obov', 2);
    if (open < .15) h += pa('fl-l occ', 'M-3.2 0C-4 -6 -2 -10 0 -12C2 -10 4 -6 3.2 0Z', T(cx, cy + 3, 0, k));
    return h;
  };
  // ---- 鈴蘭：兩片寬大的基生葉、弓形花序、一串下垂的鐘形小花 ----
  FL.valley = function (g) {
    var h = '', l1 = ease((g - .04) / .36), l2 = ease((g - .12) / .36), st = ease((g - .2) / .45), open = ease((g - .6) / .4);
    if (l1 > .02) { var t1 = T(46, 138, -24, l1); h += pa('fl-l occ', 'M0 0C-13 -16 -16 -46 -2 -76C9 -52 11 -22 0 0Z', t1) + pa('fl-v', 'M0 -2Q-5 -40 -2 -72', t1) + pa('fl-v', 'M-1 -6Q-10 -36 -4 -66M0 -6Q4 -36 0 -66M-1 -10Q-12 -32 -7 -56', t1); }
    if (l2 > .02) { var t2 = T(53, 138, 30, l2); h += pa('fl-l occ', 'M0 0C-10 -16 -11 -38 3 -62C12 -42 12 -18 0 0Z', t2) + pa('fl-v', 'M0 -2Q-1 -32 3 -58', t2) + pa('fl-v', 'M0 -6Q-6 -30 0 -52M1 -6Q8 -30 5 -52', t2); }
    if (st <= 0) return h;
    var p0 = [50, 138], p1 = [45, -8], p2 = [92, 50];
    h += pa('fl-s', qsub(p0, p1, p2, st));
    var bells = [[.5, 4.5], [.62, 4.3], [.72, 4], [.81, 3.6], [.89, 3.1], [.95, 2.6], [.995, 2]];
    bells.forEach(function (b, i) {
      if (st < b[0]) return;
      var p = qpt(p0, p1, p2, b[0]), s = ease((g - (.42 + i * .06)) / .2); if (s <= .02) return;
      var dx = (i % 2 ? 1.4 : -.6), dy = (i % 2 ? 9.5 : 5) - i * .35, bx = p[0] + dx, by = p[1] + dy, r = b[1] * lerp(.6, 1, open) * s;
      h += pa('fl-v', 'M' + f(p[0]) + ' ' + f(p[1]) + 'Q' + f(p[0] + dx * 1.6) + ' ' + f(p[1] + 1.2) + ' ' + f(bx) + ' ' + f(by), '', ' style="stroke-width:.6"');
      var tr = T(bx, by, (i % 2 ? -5 : 7), 1), o = open;
      if (i >= 5 && open < .85) { h += '<circle class="fl-p occ" cx="' + f(bx) + '" cy="' + f(by + r * .6) + '" r="' + f(r * .6) + '"/>'; return; }
      h += pa('fl-p occ', 'M0 0C' + f(-r * .5) + ' 0 ' + f(-r) + ' ' + f(r * .5) + ' ' + f(-r) + ' ' + f(r * 1.25) + 'Q' + f(-r * (1 + .28 * o)) + ' ' + f(r * 1.62) + ' ' + f(-r * (1.06 + .2 * o)) + ' ' + f(r * (1.72 + .1 * o)) + 'Q' + f(-r * .5) + ' ' + f(r * 1.32) + ' 0 ' + f(r * 1.72) + 'Q' + f(r * .5) + ' ' + f(r * 1.32) + ' ' + f(r * (1.06 + .2 * o)) + ' ' + f(r * (1.72 + .1 * o)) + 'Q' + f(r * (1 + .28 * o)) + ' ' + f(r * 1.62) + ' ' + f(r) + ' ' + f(r * 1.25) + 'C' + f(r) + ' ' + f(r * .5) + ' ' + f(r * .5) + ' 0 0 0Z', tr);
      h += pa('fl-v', 'M' + f(-r * .34) + ' ' + f(r * .3) + 'Q' + f(-r * .55) + ' ' + f(r * .8) + ' ' + f(-r * .5) + ' ' + f(r * 1.2), tr);
    });
    return h;
  };
  // ---- 繡球：許多四瓣小花組成的圓頂、對生的寬卵形鋸齒葉 ----
  FL.hydrangea = function (g) {
    var p0 = [50, 138], p1 = [46, 104], p2 = [50, 66], st = ease(g / .48), top = qpt(p0, p1, p2, st), open = ease((g - .58) / .42), bud = ease((g - .44) / .2), h = '';
    h += pa('fl-s', qsub(p0, p1, p2, st));
    [[.3, -70, 25, .18], [.34, 72, 27, .24], [.68, -56, 21, .34], [.72, 58, 22, .4]].forEach(function (L) { if (st < L[0]) return; var p = qpt(p0, p1, p2, L[0]); h += serrLeaf(p[0], p[1], L[1], L[2], L[2] * .42, ease((g - L[3]) / .22), 9, 4); });
    if (bud <= 0) return h;
    var cx = top[0], cy = top[1] - 17 * bud, R = lerp(8, 24, open) * bud, r = rng(41), pts = [], n = Math.round(lerp(7, 27, open)), i;
    for (i = 0; i < n; i++) { var rr = Math.sqrt((i + .6) / n) * R, a = i * 137.5; pts.push([cx + Math.cos(a * RAD) * rr, cy + Math.sin(a * RAD) * rr * .86, r() * 90, i]); }
    pts.sort(function (a, b) { return a[1] - b[1]; });
    pts.forEach(function (p) {
      var s = lerp(3.4, 6, open) * (1 - .2 * (p[3] / n)), tr = T(p[0], p[1], p[2], 1), d = '';
      for (var k = 0; k < 4; k++) { var a0 = k * 90, t = pol(0, 0, s, a0), l = pol(0, 0, s * .98, a0 - 40), q = pol(0, 0, s * .98, a0 + 40); d += 'M0 0C' + f(l[0] * .5) + ' ' + f(l[1] * .5) + ' ' + f(l[0]) + ' ' + f(l[1]) + ' ' + f(t[0]) + ' ' + f(t[1]) + 'C' + f(q[0]) + ' ' + f(q[1]) + ' ' + f(q[0] * .5) + ' ' + f(q[1] * .5) + ' 0 0Z'; }
      h += pa('fl-p occ', d, tr) + '<circle class="fl-c" cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r=".6"/>';
    });
    return h;
  };
  // ---- 銀蓮花：寬闊相疊的花瓣、深色花心與一圈雄蕊、深裂的葉 ----
  FL.anemone = function (g) {
    var p0 = [50, 138], p1 = [43, 102], p2 = [51, 50], st = ease(g / .5), top = qpt(p0, p1, p2, st), open = ease((g - .62) / .38), bud = ease((g - .46) / .2), h = '';
    h += pa('fl-s', qsub(p0, p1, p2, st));
    function lobed(x, y, ang, len, s) { if (s <= .02) return ''; var o = ''; [[-44, .74], [0, 1], [44, .74]].forEach(function (L) { o += leaf(x, y, ang + L[0], len * L[1], len * .15, s, 1, 0); var e = pol(x, y, len * L[1] * .52 * s, ang + L[0]); o += leaf(e[0], e[1], ang + L[0] - 34, len * .36, len * .08, s, 0, 0) + leaf(e[0], e[1], ang + L[0] + 34, len * .36, len * .08, s, 0, 0); }); return o; }
    h += lobed(49, 137, -52, 30, ease((g - .08) / .3)) + lobed(51, 137, 50, 27, ease((g - .16) / .3));
    if (st > .66) { var w = qpt(p0, p1, p2, .66), ws = ease((g - .36) / .22); h += lobed(w[0], w[1], -70, 15, ws) + lobed(w[0], w[1], 66, 15, ws) + lobed(w[0], w[1], 4, 12, ws); }
    if (bud <= 0) return h;
    var cx = top[0], cy = top[1], L = lerp(11, 24, open) * bud, i;
    for (i = 0; i < 4; i++) h += petal(cx, cy, (i * 90 + 45) * lerp(.08, 1, open), L * .96, L * .48, 'obov', open > .5 ? 2 : false);
    for (i = 0; i < 4; i++) h += petal(cx, cy, (i * 90) * lerp(.08, 1, open), L, L * .46, 'obov', open > .5 ? 2 : true);
    if (open > .3) {
      var k = ease((open - .3) / .7);
      for (i = 0; i < 22; i++) { var a = i * (360 / 22), e1 = pol(cx, cy, 4.2 * k, a), e2 = pol(cx, cy, 7.4 * k, a + 3); h += pa('fl-v', 'M' + f(e1[0]) + ' ' + f(e1[1]) + 'L' + f(e2[0]) + ' ' + f(e2[1])) + '<circle class="fl-c" cx="' + f(e2[0]) + '" cy="' + f(e2[1]) + '" r=".5"/>'; }
      h += '<circle class="fl-c" cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(3.6 * k) + '"/>';
    } else h += '<circle class="fl-c" cx="' + f(cx) + '" cy="' + f(cy) + '" r="1.2"/>';
    return h;
  };
  A.FL = FL;
  /** 一株花（<g> 內容，座標系 100×140）。opts.g 生長進度（預設 1）、opts.soil 是否畫土面 */
  A.flowerG = function (id, opts) {
    opts = opts || {}; var g = opts.g == null ? 1 : clamp(opts.g); di = 0;
    var h = opts.soil ? soil(stage(g) === 0) : '';
    if (stage(g) > 0 || !opts.soil) h += (FL[id] || FL.lily)(Math.max(g, opts.soil ? 0 : .08));
    return h;
  };
  /** 一株花的完整 <svg> */
  A.flower = function (id, opts) {
    opts = opts || {};
    return '<svg class="lg-fl' + (opts.cls ? ' ' + opts.cls : '') + '" viewBox="' + (opts.vb || '0 0 100 140') + '" ' + (opts.w ? 'width="' + opts.w + '" ' : '') + (opts.h ? 'height="' + opts.h + '" ' : '') + 'aria-hidden="true">' + A.flowerG(id, opts) + '</svg>';
  };
  /** 只有花頭（沒有莖葉）的 <g> 內容；座標沿用 100×140，花心位置見 A.BLOOM_C */
  A.BLOOM_C = { lily: [52, 46], rose: [48, 46], iris: [50, 56], valley: [70, 46], hydrangea: [50, 49], anemone: [51, 50] };
  A.bloomG = function (id) { di = 0; HEAD = id !== 'valley'; var h; try { h = (FL[id] || FL.lily)(1); } finally { HEAD = false; } return h; };
  /** 只有花頭（票根、印章、標誌用）：以花心為中心的正方形 */
  A.bloom = function (id, opts) {
    opts = opts || {};
    var c = A.BLOOM_C[id] || [50, 48], r = { valley: 30, iris: 34, lily: 36 }[id] || 30;
    return '<svg class="lg-fl' + (opts.cls ? ' ' + opts.cls : '') + '" viewBox="' + (c[0] - r) + ' ' + (c[1] - r) + ' ' + r * 2 + ' ' + r * 2 + '" ' + (opts.w ? 'width="' + opts.w + '" height="' + opts.w + '" ' : '') + 'aria-hidden="true">' + A.bloomG(id) + '</svg>';
  };

  LG.A = A;
})();
