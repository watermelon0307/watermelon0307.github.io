/* 人格調香室的洛可可香水瓶（os/Persona.html 用）
 * window.PSBottles.svg(配方, 尺寸) → 一只裝著這份配方的香水瓶（SVG 字串）
 * - 瓶身裡的液體照香調一層一層疊：最下面是基調（角色原始人格的灰紫＋放在基調的性格包），中間中調，最上面前調；厚度照 YWPersona.composition
 * - 3D 版在 persona-3d.js，用的是同一組瓶身輪廓（PSBottles.SHAPES）和同一份分層（PSBottles.layers）
 * - 瓶型 rc.bottle：shell 貝殼／heart 心形／atomizer 噴霧球／crystal 八角水晶／urn 雙耳花瓶／medal 鏡框徽章
 * - 金飾 rc.finish：gold 古金／rose 玫瑰金／pearl 珍珠銀
 * - 尺寸：big（調配台大瓶，有氣泡和液面波紋）、mid、sm、xs（存檔列表的小圖示）
 * 全部畫在 140×200 的畫布上；每只瓶子的 id 都不一樣，同一頁放很多只也不會互相蓋掉。 */
(function () {
  'use strict';
  if (window.PSBottles) return;

  var LIST = [
    { id: 'shell', n: '貝殼', en: 'ROCAILLE' },
    { id: 'heart', n: '心形', en: 'CŒUR' },
    { id: 'atomizer', n: '噴霧球', en: 'ATOMISEUR' },
    { id: 'crystal', n: '八角水晶', en: 'CRISTAL' },
    { id: 'urn', n: '雙耳花瓶', en: 'AMPHORE' },
    { id: 'medal', n: '鏡框徽章', en: 'MÉDAILLON' }
  ];
  var FIN = [
    { id: 'gold', n: '古金', c: ['#FFF3CC', '#E0B55A', '#94681F'] },
    { id: 'rose', n: '玫瑰金', c: ['#FFE8E0', '#DDA08F', '#97584C'] },
    { id: 'pearl', n: '珍珠銀', c: ['#FFFFFF', '#D3CFE0', '#7E7993'] }
  ];
  var BASE_TINT = '#D2C2E0';   // 原始人格那一層
  var uid = 0;

  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return list[0]; }
  function f1(n) { return Math.round(n * 10) / 10; }
  function pt(cx, cy, r, deg) { var a = deg * Math.PI / 180; return [f1(cx + r * Math.cos(a)), f1(cy + r * Math.sin(a))]; }

  // 貝殼的扇形外緣：一段一段向外鼓的波浪
  var SHELL = (function () {
    var cx = 70, cy = 134, R = 46, a0 = 150, a1 = 390, N = 9, step = (a1 - a0) / N, p = pt(cx, cy, R, a0), d = 'M' + p, valleys = [p];
    for (var i = 0; i < N; i++) {
      var m = pt(cx, cy, R * 1.17, a0 + step * (i + 0.5)), e = pt(cx, cy, R, a0 + step * (i + 1));
      d += ' Q' + m + ' ' + e; valleys.push(e);
    }
    d += ' Q96 180 70 189 Q44 180 30.2 157 Z';
    return { d: d, valleys: valleys };
  })();

  // 一排珍珠（沿著二次曲線）
  function pearls(x0, y0, cx, cy, x1, y1, n, r) {
    var h = '';
    for (var i = 0; i <= n; i++) {
      var t = i / n, u = 1 - t, x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1;
      h += '<circle cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + r + '" fill="url(#PRL)" stroke="rgba(120,96,110,.35)" stroke-width=".4"/>';
    }
    return h;
  }
  // 小玫瑰
  function rose(x, y, r) {
    return '<g transform="translate(' + x + ' ' + y + ')"><circle r="' + r + '" fill="#F2AFC0"/><path d="M0 0m-' + f1(r * .5) + ' 0a' + f1(r * .5) + ' ' + f1(r * .5) + ' 0 1 1 ' + f1(r * .6) + ' ' + f1(r * .4) + 'M0 0m-' + f1(r * .2) + ' -' + f1(r * .55) + 'a' + f1(r * .7) + ' ' + f1(r * .7) + ' 0 0 1 ' + f1(r * .75) + ' ' + f1(r * .7) + '" fill="none" stroke="#C9667F" stroke-width="' + f1(r * .22) + '" stroke-linecap="round"/>' +
      '<path d="M' + f1(r * .7) + ' ' + f1(r * .5) + 'q' + f1(r * 1.1) + ' ' + f1(r * .2) + ' ' + f1(r * 1.3) + ' ' + f1(r * 1.1) + 'q-' + f1(r * .9) + ' 0 -' + f1(r * 1.3) + ' -' + f1(r * 1.1) + 'z" fill="#A9C9A4"/></g>';
  }
  // C 形渦卷（洛可可的招牌曲線）
  function scroll(d, w) { return '<path d="' + d + '" fill="none" stroke="url(#GLD)" stroke-width="' + (w || 2) + '" stroke-linecap="round"/>'; }

  // 每只瓶子：body 是會裝液體的玻璃（剪裁範圍），top／bot 是液面和瓶底，bx 是氣泡能出現的左右範圍
  var SHAPES = {
    shell: {
      body: SHELL.d, top: 100, bot: 189, bx: [44, 96],
      neck: 'M62 62h16v30h-16z',
      hl: 'M38 132c0-18 8-30 18-38',
      front: function () {
        var h = '';
        SHELL.valleys.forEach(function (v, i) { if (i && i < SHELL.valleys.length - 1) h += '<path d="M70 186L' + v + '" stroke="url(#GLD)" stroke-width=".9" opacity=".75"/>'; });
        h += '<path d="M48 190q22-9 44 0l-5 8q-17 4-34 0z" fill="url(#GLD)"/>' + scroll('M50 191c-8 0-10-8-4-9', 1.6) + scroll('M90 191c8 0 10-8 4-9', 1.6);
        h += '<rect x="57" y="84" width="26" height="10" rx="4" fill="url(#GLD)"/>' + pearls(58, 89, 70, 92, 82, 89, 6, 1.2);
        return h;
      },
      stopper: function () {
        return '<path d="M58 66q12 6 24 0l-3-6H61z" fill="url(#GLD)"/><circle cx="70" cy="44" r="16" fill="url(#PRL)" stroke="rgba(120,96,110,.3)" stroke-width=".6"/>' +
          '<ellipse cx="64" cy="38" rx="5" ry="3.4" fill="#fff" opacity=".85" transform="rotate(-30 64 38)"/><path d="M70 28q-3-8 0-12q3 4 0 12z" fill="url(#GLD)"/>' + scroll('M64 26q6-6 12 0', 1.4);
      }
    },
    heart: {
      body: 'M70 96C58 74 18 76 18 112c0 30 34 50 52 72 18-22 52-42 52-72 0-36-40-38-52-16z', top: 104, bot: 184, bx: [40, 100],
      neck: 'M63 64h14v34h-14z',
      hl: 'M30 106c2-12 10-18 20-18',
      front: function () {
        return pearls(28, 120, 70, 156, 112, 120, 12, 1.5) +
          '<rect x="58" y="86" width="24" height="10" rx="4" fill="url(#GLD)"/>' +
          '<path d="M70 95C60 82 42 86 49 99c4 7 14 3 21-4zM70 95c10-13 28-9 21 4-4 7-14 3-21-4z" fill="#F4B9C8" stroke="url(#GLD)" stroke-width="1.2"/>' +
          '<path d="M67 97l-10 21 5-2 3 5 4-23zM73 97l10 21-5-2-3 5-4-23z" fill="#EBA2B6" stroke="url(#GLD)" stroke-width=".9"/><circle cx="70" cy="96" r="4" fill="#F7C6D3" stroke="url(#GLD)" stroke-width="1.2"/>' +
          scroll('M60 178c4 8 16 8 20 0', 1.6) + '<circle cx="70" cy="186" r="2.4" fill="url(#GLD)"/>';
      },
      stopper: function (col) {
        return '<path d="M60 66h20l-2-6H62z" fill="url(#GLD)"/><path d="M70 58C64 50 50 46 50 36c0-10 13-13 20-4 7-9 20-6 20 4 0 10-14 14-20 22z" fill="' + col + '" fill-opacity=".8" stroke="url(#GLD)" stroke-width="1.4"/>' +
          '<path d="M56 36c0-4 4-6 7-5" stroke="#fff" stroke-width="2" stroke-linecap="round" fill="none" opacity=".85"/>';
      }
    },
    atomizer: {
      body: 'M58 100c22 0 40 18 40 40s-18 40-40 40-40-18-40-40 18-40 40-40z', top: 112, bot: 180, bx: [34, 82],
      neck: 'M52 86h12v18H52z',
      hl: 'M28 132c2-12 10-20 20-24',
      back: function () {
        return '<path d="M69 96c18 0 22-10 34-12" fill="none" stroke="url(#GLD)" stroke-width="2.4" stroke-linecap="round"/>' +
          '<path d="M116 108v20" stroke="url(#GLD)" stroke-width="1.2"/><circle cx="116" cy="130" r="3.6" fill="url(#GLD)"/>' +
          '<path d="M111 132l-2 22M114 133l-1 23M116 133v24M118 133l1 23M121 132l2 22" stroke="url(#GLD)" stroke-width="1.3" stroke-linecap="round"/>' +
          '<path d="M108 154h16" stroke="url(#GLD)" stroke-width="2.2" stroke-linecap="round"/>';
      },
      front: function () {
        return '<path d="M20 134q38 18 76 0" fill="none" stroke="url(#GLD)" stroke-width="2.4"/>' + pearls(24, 138, 58, 156, 92, 138, 9, 1.3) +
          '<path d="M36 178q22 9 44 0l4 10q-26 7-52 0z" fill="url(#GLD)"/>' +
          '<rect x="46" y="92" width="24" height="12" rx="4" fill="url(#GLD)"/>';
      },
      stopper: function () {
        return '<path d="M49 92q9-24 18 0z" fill="url(#GLD)"/><rect x="38" y="80" width="12" height="4" rx="2" fill="url(#GLD)"/><circle cx="58" cy="70" r="2.6" fill="url(#GLD)"/>' +
          '<ellipse cx="114" cy="92" rx="13" ry="17" transform="rotate(-18 114 92)" fill="url(#SLK)"/>' +
          '<path d="M104 82l18 22M100 92l16 18M108 76l18 20M120 76l-14 30M126 84l-12 24M114 74l-14 26" stroke="url(#GLD)" stroke-width=".7" opacity=".9"/>' +
          '<ellipse cx="114" cy="92" rx="13" ry="17" transform="rotate(-18 114 92)" fill="none" stroke="url(#GLD)" stroke-width="1"/>' +
          '<ellipse cx="110" cy="85" rx="3.4" ry="5" transform="rotate(-18 110 85)" fill="#fff" opacity=".55"/>';
      }
    },
    crystal: {
      body: 'M40 92h60l16 20v48l-16 22H40l-16-22v-48z', top: 104, bot: 182, bx: [36, 104],
      neck: 'M62 76h16v18h-16z',
      hl: 'M30 116v40',
      front: function () {
        return '<path d="M40 92l12 14h36l12-14M24 112l28-6M116 112l-28-6M24 160l28 6M116 160l-28 6M40 182l12-16h36l12 16M52 106v60M88 106v60" fill="none" stroke="#fff" stroke-width=".8" opacity=".55"/>' +
          scroll('M27 106c2-8 8-12 14-12', 2) + scroll('M113 106c-2-8-8-12-14-12', 2) + scroll('M27 166c2 8 8 12 14 12', 2) + scroll('M113 166c-2 8-8 12-14 12', 2) +
          '<rect x="58" y="86" width="24" height="9" rx="3" fill="url(#GLD)"/>' + '<path d="M44 182h52l-4 8H48z" fill="url(#GLD)"/>';
      },
      stopper: function (col) {
        return '<rect x="60" y="68" width="20" height="9" rx="3" fill="url(#GLD)"/><path d="M70 10l15 28-6 30H61l-6-30z" fill="' + col + '" fill-opacity=".5" stroke="url(#GLD)" stroke-width="1.2"/>' +
          '<path d="M70 10l-6 28 6 30M70 10l6 28-6 30M55 38h30" fill="none" stroke="#fff" stroke-width=".9" opacity=".75"/>';
      }
    },
    urn: {
      body: 'M60 84h20c0 8 2 12 8 16 20 10 26 28 22 48-4 18-20 26-30 28H60c-10-2-26-10-30-28-4-20 2-38 22-48 6-4 8-8 8-16z', top: 110, bot: 176, bx: [40, 100],
      neck: '',
      hl: 'M36 140c-2-14 4-26 14-32',
      front: function () {
        return scroll('M53 102c-17-4-35 4-31 20 2 10 12 12 12 4 0-6-6-6-6-2', 3) + scroll('M87 102c17-4 35 4 31 20-2 10-12 12-12 4 0-6 6-6 6-2', 3) +
          '<path d="M38 116q32 22 64 0" fill="none" stroke="url(#GLD)" stroke-width="1.4"/>' + pearls(42, 120, 70, 134, 98, 120, 8, 1.2) +
          rose(40, 116, 4.2) + rose(100, 116, 4.2) + rose(70, 127, 4.6) +
          '<rect x="55" y="79" width="30" height="7" rx="3" fill="url(#GLD)"/>' +
          '<path d="M60 176h20l-2 6q10 4 12 10H50q2-6 12-10z" fill="url(#GLD)"/>';
      },
      stopper: function (col) {
        return '<circle cx="70" cy="64" r="13" fill="' + col + '" fill-opacity=".55" stroke="url(#GLD)" stroke-width="1.3"/><ellipse cx="65" cy="59" rx="4" ry="2.6" fill="#fff" opacity=".8" transform="rotate(-30 65 59)"/>' +
          '<path d="M62 79h16l-3-4h-10z" fill="url(#GLD)"/><path d="M64 52q6-24 12 0z" fill="url(#GLD)"/><circle cx="70" cy="30" r="2.4" fill="url(#GLD)"/>';
      }
    },
    medal: {
      body: 'M70 84c21 0 38 21 38 46s-17 46-38 46-38-21-38-46 17-46 38-46z', top: 96, bot: 176, bx: [44, 96],
      neck: 'M63 64h14v24h-14z',
      hl: 'M42 120c2-14 8-24 16-28',
      front: function () {
        var h = '<ellipse cx="70" cy="130" rx="41" ry="49" fill="none" stroke="url(#GLD)" stroke-width="4.5"/><ellipse cx="70" cy="130" rx="35.5" ry="43.5" fill="none" stroke="url(#GLD)" stroke-width=".8"/>';
        for (var i = 0; i < 20; i++) { var a = i / 20 * Math.PI * 2; h += '<circle cx="' + f1(70 + 41 * Math.cos(a)) + '" cy="' + f1(130 + 49 * Math.sin(a)) + '" r="1.1" fill="#fff" opacity=".8"/>'; }
        h += '<path d="M70 92c-10 0-18-6-18-12 4 2 6 0 8-4 2 3 4 3 5 0 1 3 3 3 5 0 2 3 4 3 5 0 1 3 3 3 5 0 2 4 4 6 8 4 0 6-8 12-18 12z" fill="url(#GLD)"/>' +
          scroll('M29 130c-8-4-8-16 0-18', 2.4) + scroll('M111 130c8-4 8-16 0-18', 2.4) + scroll('M29 130c-8 4-8 16 0 18', 2.4) + scroll('M111 130c8 4 8 16 0 18', 2.4) +
          '<path d="M56 176q14 12 28 0M62 180l-8 12M78 180l8 12" fill="none" stroke="url(#GLD)" stroke-width="2.4" stroke-linecap="round"/>' +
          '<path d="M70 120c-4-6-13-3-10 4 2 4 10 9 10 9s8-5 10-9c3-7-6-10-10-4z" fill="none" stroke="url(#GLD)" stroke-width="1.4"/>';
        return h;
      },
      stopper: function () {
        return '<rect x="58" y="56" width="24" height="9" rx="3" fill="url(#GLD)"/><path d="M57 56l3-18 6 10 4-16 4 16 6-10 3 18z" fill="url(#GLD)"/>' +
          '<circle cx="60" cy="37" r="2.2" fill="url(#PRL)"/><circle cx="70" cy="31" r="2.6" fill="url(#PRL)"/><circle cx="80" cy="37" r="2.2" fill="url(#PRL)"/><circle cx="70" cy="51" r="2.4" fill="#E58AA3"/>';
      }
    }
  };

  // 液體分層（由下往上）：[{ c: 顏色, pct, note }]
  function layers(P, rc) {
    var nt = P.notes(rc), out = [];
    ['b', 'h', 't'].forEach(function (k) { nt[k].forEach(function (x) { if (x.pct > 0) out.push({ c: x.id ? P.packColor(x.id) : BASE_TINT, pct: x.pct, note: k }); }); });
    return out;
  }

  function svg(P, rc, size, over) {
    rc = P.norm(rc); size = size || 'mid'; over = over || {};
    var shape = SHAPES[over.bottle || rc.bottle] || SHAPES.shell, fin = find(FIN, over.finish || rc.finish), g = fin.c;
    var id = 'psb' + (++uid), big = size === 'big', col = P.colorOf(rc);
    var H = shape.bot - shape.top, y = shape.bot, lay = '', bub = '';
    layers(P, rc).forEach(function (c) {
      var h = H * c.pct / 100; y -= h;
      lay += '<rect x="0" y="' + f1(y) + '" width="140" height="' + f1(h + 0.6) + '" fill="' + c.c + '"/>';
    });
    if (big) for (var i = 0; i < 7; i++) bub += '<circle class="ps-bub" cx="' + f1(shape.bx[0] + (i * 17) % (shape.bx[1] - shape.bx[0])) + '" cy="' + (shape.bot - 8) + '" r="' + (1.6 + (i % 3)) + '" style="animation-delay:' + (i * 0.55) + 's"/>';
    var wave = big ? '<path class="ps-wave" d="M-40 ' + shape.top + ' q15 -5 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 v8 h-210z" fill="rgba(255,255,255,.32)"/>' : '';
    var defs = '<defs>' +
      '<clipPath id="' + id + 'c"><path d="' + shape.body + '"/></clipPath>' +
      '<linearGradient id="' + id + 'g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + g[0] + '"/><stop offset=".35" stop-color="' + g[1] + '"/><stop offset=".55" stop-color="' + g[2] + '"/><stop offset=".75" stop-color="' + g[0] + '"/><stop offset="1" stop-color="' + g[1] + '"/></linearGradient>' +
      '<radialGradient id="' + id + 'p" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#F6EDF1"/><stop offset="1" stop-color="#D9C7D3"/></radialGradient>' +
      '<radialGradient id="' + id + 's" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#FCE1E8"/><stop offset=".6" stop-color="#EFA9BC"/><stop offset="1" stop-color="#C77790"/></radialGradient>' +
      '<radialGradient id="' + id + 'v" cx=".38" cy=".42" r=".7"><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#4A2C3C" stop-opacity=".22"/></radialGradient>' +
      '<linearGradient id="' + id + 'w" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".3" stop-color="#fff" stop-opacity=".05"/><stop offset=".85" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity=".35"/></linearGradient>' +
      '</defs>';
    var edge = 'rgba(96,66,84,.38)';
    var out = '<svg class="ps-bottle ' + size + '" viewBox="0 0 140 200" aria-hidden="true">' + defs +
      (shape.back ? shape.back(col) : '') +
      (shape.neck ? '<path d="' + shape.neck + '" fill="rgba(255,255,255,.55)" stroke="' + edge + '" stroke-width="1.1"/><path d="' + shape.neck + '" fill="url(#' + id + 'w)"/>' : '') +
      '<g clip-path="url(#' + id + 'c)"><rect width="140" height="200" fill="rgba(255,255,255,.5)"/>' + lay + wave + bub + '<rect width="140" height="200" fill="url(#' + id + 'v)"/><rect width="140" height="200" fill="url(#' + id + 'w)"/></g>' +
      '<path d="' + shape.body + '" fill="none" stroke="' + edge + '" stroke-width="1.3"/>' +
      '<path d="' + shape.hl + '" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" opacity=".75"/>' +
      shape.front(col) + shape.stopper(col) + '</svg>';
    return out.replace(/url\(#GLD\)/g, 'url(#' + id + 'g)').replace(/url\(#PRL\)/g, 'url(#' + id + 'p)').replace(/url\(#SLK\)/g, 'url(#' + id + 's)');
  }

  window.PSBottles = { LIST: LIST, FIN: FIN, SHAPES: SHAPES, SHELL_VALLEYS: SHELL.valleys, BASE_TINT: BASE_TINT, layers: layers, svg: svg, find: find };
})();
