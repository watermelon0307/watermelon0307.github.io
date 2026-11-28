/* ANIMA 自介卡引擎：把自介／OC 資料排成一張卡（SVG），可直接存成 PNG。
   每個模板有自己的版式與裝飾（不是同一張卡換顏色）。字型只用系統字，畫面預覽和存出來的圖會一致。 */
(function () {
  'use strict';
  if (window.AnimaCards) return;

  var SANS = '"PingFang TC","Noto Sans CJK TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
  var SERIF = '"Songti TC","Noto Serif CJK TC","Noto Serif TC","PMingLiU",serif';
  var MONO = '"Menlo","Consolas","Noto Sans Mono CJK TC",monospace';

  var RATIOS = { tall: [1080, 1440, '直式 3:4'], square: [1080, 1080, '正方形'], long: [1080, 0, '長圖'] };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function f(n) { return Math.round(n * 10) / 10; }

  // ---------- 文字量測與換行 ----------
  var mctx = null;
  function measure(text, size, weight, family) {
    if (!mctx) { try { mctx = document.createElement('canvas').getContext('2d'); } catch (e) { mctx = null; } }
    if (!mctx) return String(text).length * size;
    mctx.font = (weight || 400) + ' ' + size + 'px ' + family;
    return mctx.measureText(String(text)).width;
  }
  function wrap(text, maxW, size, weight, family, maxLines) {
    var out = [], paras = String(text || '').split('\n');
    for (var p = 0; p < paras.length; p++) {
      var chars = Array.from(paras[p]), line = '';
      if (!chars.length) { out.push(''); continue; }
      for (var i = 0; i < chars.length; i++) {
        var test = line + chars[i];
        if (line && measure(test, size, weight, family) > maxW) { out.push(line); line = chars[i].trim() ? chars[i] : ''; }
        else line = test;
      }
      if (line) out.push(line);
    }
    if (maxLines && out.length > maxLines) { out = out.slice(0, maxLines); out[maxLines - 1] = out[maxLines - 1].replace(/.$/, '…'); }
    return out;
  }
  function textLines(lines, x, y, lh, attrs) {
    return lines.map(function (l, i) { return '<text x="' + f(x) + '" y="' + f(y + i * lh) + '" ' + attrs + '>' + esc(l) + '</text>'; }).join('');
  }

  // ---------- 小裝飾 ----------
  function star(cx, cy, r, fill, op) { return '<path d="M' + cx + ' ' + (cy - r) + 'L' + (cx + r * 0.28) + ' ' + (cy - r * 0.28) + 'L' + (cx + r) + ' ' + cy + 'L' + (cx + r * 0.28) + ' ' + (cy + r * 0.28) + 'L' + cx + ' ' + (cy + r) + 'L' + (cx - r * 0.28) + ' ' + (cy + r * 0.28) + 'L' + (cx - r) + ' ' + cy + 'L' + (cx - r * 0.28) + ' ' + (cy - r * 0.28) + 'Z" fill="' + fill + '"' + (op ? ' opacity="' + op + '"' : '') + '/>'; }
  function heart(cx, cy, s, fill) { return '<path transform="translate(' + f(cx - s / 2) + ' ' + f(cy - s / 2) + ') scale(' + f(s / 100) + ')" d="M50 92C18 70 2 50 2 31 2 13 16 2 31 2c10 0 16 6 19 12 3-6 9-12 19-12 15 0 29 11 29 29 0 19-16 39-48 61z" fill="' + fill + '"/>'; }
  function bow(cx, cy, s, fill, edge) { return '<g transform="translate(' + cx + ' ' + cy + ') scale(' + s + ')"><path d="M0 0C-14-18-38-16-38 0S-14 18 0 0Z" fill="' + fill + '" stroke="' + edge + '" stroke-width="2.5"/><path d="M0 0C14-18 38-16 38 0S14 18 0 0Z" fill="' + fill + '" stroke="' + edge + '" stroke-width="2.5"/><path d="M-3 3L-12 30M3 3L12 30" stroke="' + edge + '" stroke-width="5" stroke-linecap="round"/><circle r="8" fill="' + fill + '" stroke="' + edge + '" stroke-width="2.5"/></g>'; }
  function leaf(x, y, s, rot, fill) { return '<path transform="translate(' + x + ' ' + y + ') rotate(' + rot + ') scale(' + s + ')" d="M0 0C10-18 30-22 44-18 40-4 26 10 0 0Z" fill="' + fill + '"/><path transform="translate(' + x + ' ' + y + ') rotate(' + rot + ') scale(' + s + ')" d="M0 0C14-6 26-10 40-16" stroke="#fff" stroke-opacity=".55" stroke-width="2" fill="none"/>'; }
  function clover(x, y, s, fill) { return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')" fill="' + fill + '"><circle cx="0" cy="-9" r="9"/><circle cx="9" cy="0" r="9"/><circle cx="0" cy="9" r="9"/><circle cx="-9" cy="0" r="9"/><path d="M2 8q4 14 12 20" stroke="' + fill + '" stroke-width="3" fill="none" stroke-linecap="round"/></g>'; }
  function rose(x, y, s, a, b) { return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><circle r="22" fill="' + a + '"/><path d="M-12-4C-8-16 10-16 12-2 14 10 0 16-8 10-14 6-10-6-2-6 6-6 8 4 0 6" stroke="' + b + '" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M-20 14C-34 22-40 16-38 6M18 14C32 22 38 16 36 6" stroke="#4E6B3A" stroke-width="3" fill="none"/><path d="M-38 6C-30 4-26 10-24 14M36 6C28 4 24 10 22 14" fill="#4E6B3A"/></g>'; }

  // ---------- 模板 ----------
  // 每個模板：{ id, n, desc, font, bg(w,h), head(ctx), row(ctx), deco(w,h), pad, labelW, ... }
  var T = {};
  T.mint = {
    id: 'mint', n: '薄荷奶油', desc: '薄荷手帳、紙膠帶、四葉草', family: SANS,
    c: { paper: '#EEF5EF', ink: '#2F4A3E', soft: '#5C7A6B', chip: '#CFE5D5', line: '#A9C8B2', accent: '#5E9E80', petal: '#F0B6C4' },
    pad: 84, top: 120,
    bg: function (w, h, c) {
      return '<defs><pattern id="g" width="36" height="36" patternUnits="userSpaceOnUse"><path d="M36 0H0V36" fill="none" stroke="' + c.line + '" stroke-opacity=".28" stroke-width="1.2"/></pattern><pattern id="dots" width="18" height="18" patternUnits="userSpaceOnUse"><rect width="18" height="18" fill="#BFE0CC"/><circle cx="9" cy="9" r="3" fill="#fff" opacity=".85"/></pattern></defs>' +
        '<rect width="' + w + '" height="' + h + '" fill="' + c.paper + '"/><rect width="' + w + '" height="' + h + '" fill="url(#g)"/>' +
        '<rect x="34" y="34" width="' + (w - 68) + '" height="' + (h - 68) + '" rx="40" fill="none" stroke="' + c.line + '" stroke-width="3" stroke-dasharray="14 10"/>' +
        '<rect x="' + (w / 2 - 150) + '" y="14" width="300" height="56" fill="url(#dots)" opacity=".9" transform="rotate(-3 ' + w / 2 + ' 42)"/>';
    },
    deco: function (w, h, c) {
      return clover(w - 120, 150, 1.6, c.accent) + clover(w - 70, 210, 0.9, c.line) + leaf(70, h - 90, 1.6, -20, c.line) + leaf(120, h - 70, 1.1, 10, c.accent) +
        heart(w - 92, h - 98, 34, c.petal) + star(140, 168, 10, c.accent, 0.7);
    },
    head: function (x) {
      var c = x.c, w = x.w, out = '', ax = x.pad + 90, ay = x.top + 96;
      out += '<circle cx="' + ax + '" cy="' + ay + '" r="96" fill="#fff"/><circle cx="' + ax + '" cy="' + ay + '" r="104" fill="none" stroke="' + c.accent + '" stroke-width="4" stroke-dasharray="10 9"/>';
      out += x.avatar(ax, ay, 88, 'circle');
      var tx = ax + 136;
      out += '<text x="' + tx + '" y="' + (ay - 30) + '" font-family=\'' + SANS + '\' font-size="64" font-weight="800" fill="' + c.ink + '">' + esc(x.title) + '</text>';
      if (x.sub) out += '<text x="' + tx + '" y="' + (ay + 22) + '" font-family=\'' + SANS + '\' font-size="32" fill="' + c.soft + '">' + esc(x.sub) + '</text>';
      out += '<rect x="' + tx + '" y="' + (ay + 46) + '" width="' + Math.min(w - tx - x.pad, 300) + '" height="10" rx="5" fill="' + c.chip + '"/>';
      return { svg: out, y: ay + 150 };
    },
    row: function (x, label, lines, y, size) {
      var c = x.c, lw = Math.max(140, measure(label, size * 0.8, 700, SANS) + 40), h = Math.max(lines.length * size * 1.45, size * 1.45);
      var out = '<rect x="' + x.pad + '" y="' + f(y - size * 1.02) + '" width="' + f(lw) + '" height="' + f(size * 1.38) + '" rx="' + f(size * 0.69) + '" fill="' + c.chip + '"/>' +
        '<text x="' + f(x.pad + lw / 2) + '" y="' + f(y - size * 0.1) + '" text-anchor="middle" font-family=\'' + SANS + '\' font-size="' + f(size * 0.8) + '" font-weight="700" fill="' + c.ink + '">' + esc(label) + '</text>' +
        textLines(lines, x.pad + lw + 26, y, size * 1.45, 'font-family=\'' + SANS + '\' font-size="' + size + '" fill="' + c.ink + '"');
      out += '<path d="M' + x.pad + ' ' + f(y + h - size * 0.62) + 'H' + (x.w - x.pad) + '" stroke="' + c.line + '" stroke-width="2" stroke-dasharray="2 9" stroke-linecap="round"/>';
      return { svg: out, h: h + size * 0.55, valueX: x.pad + lw + 26 };
    },
    valueW: function (x, label, size) { return x.w - x.pad * 2 - Math.max(140, measure(label, size * 0.8, 700, SANS) + 40) - 26; }
  };

  T.jirai = {
    id: 'jirai', n: '地雷蝴蝶結', desc: '黑粉蕾絲、緞帶、愛心符號', family: SANS,
    c: { paper: '#17111A', ink: '#F6E9F0', soft: '#D9B8CA', chip: '#FF9FC8', line: '#FF9FC8', accent: '#E25E9A', petal: '#FFD1E4' },
    pad: 96, top: 170,
    bg: function (w, h, c) {
      var lace = '', n = Math.floor(w / 46);
      for (var i = 0; i <= n; i++) { var cx = i * (w / n); lace += '<circle cx="' + f(cx) + '" cy="22" r="22" fill="#FFF4FA"/><circle cx="' + f(cx) + '" cy="' + (h - 22) + '" r="22" fill="#FFF4FA"/><circle cx="' + f(cx) + '" cy="22" r="7" fill="#F2CFE0"/><circle cx="' + f(cx) + '" cy="' + (h - 22) + '" r="7" fill="#F2CFE0"/>'; }
      var m = Math.floor(h / 46), side = '';
      for (var j = 0; j <= m; j++) { var cy = j * (h / m); side += '<circle cx="22" cy="' + f(cy) + '" r="22" fill="#FFF4FA"/><circle cx="' + (w - 22) + '" cy="' + f(cy) + '" r="22" fill="#FFF4FA"/>'; }
      return '<defs><radialGradient id="v" cx=".5" cy=".3" r=".9"><stop offset="0" stop-color="#2E1E2A"/><stop offset="1" stop-color="#0E0A10"/></radialGradient><pattern id="chk" width="28" height="28" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="#FF9FC8" opacity=".06"/><rect x="14" y="14" width="14" height="14" fill="#FF9FC8" opacity=".06"/></pattern></defs>' +
        lace + side + '<rect x="40" y="40" width="' + (w - 80) + '" height="' + (h - 80) + '" rx="28" fill="url(#v)"/><rect x="40" y="40" width="' + (w - 80) + '" height="' + (h - 80) + '" rx="28" fill="url(#chk)"/>' +
        '<rect x="58" y="58" width="' + (w - 116) + '" height="' + (h - 116) + '" rx="20" fill="none" stroke="' + c.chip + '" stroke-width="2" stroke-dasharray="4 8"/>';
    },
    deco: function (w, h, c) {
      return bow(w / 2, 86, 2.1, '#141016', c.accent) + heart(110, h - 120, 40, c.chip) + heart(150, h - 92, 22, c.petal) +
        '<path d="M' + (w - 120) + ' ' + (h - 150) + 'v60M' + (w - 144) + ' ' + (h - 126) + 'h48" stroke="#D9D3E0" stroke-width="8" stroke-linecap="round"/>';
    },
    head: function (x) {
      var c = x.c, w = x.w, ay = x.top + 110, out = '';
      out += '<circle cx="' + w / 2 + '" cy="' + ay + '" r="112" fill="' + c.chip + '"/>' + x.avatar(w / 2, ay, 100, 'circle');
      out += bow(w / 2 + 92, ay - 86, 0.9, c.chip, '#141016');
      out += '<text x="' + w / 2 + '" y="' + (ay + 190) + '" text-anchor="middle" font-family=\'' + SANS + '\' font-size="66" font-weight="900" fill="' + c.chip + '" letter-spacing="4">' + esc(x.title) + '</text>';
      if (x.sub) out += '<text x="' + w / 2 + '" y="' + (ay + 244) + '" text-anchor="middle" font-family=\'' + SANS + '\' font-size="30" fill="' + c.soft + '">♡ ' + esc(x.sub) + ' ♡</text>';
      return { svg: out, y: ay + 320 };
    },
    row: function (x, label, lines, y, size) {
      var c = x.c, h = Math.max(lines.length, 1) * size * 1.45;
      var out = heart(x.pad + 16, y - size * 0.36, size * 0.8, c.chip) +
        '<text x="' + (x.pad + 44) + '" y="' + f(y) + '" font-family=\'' + SANS + '\' font-size="' + f(size * 0.82) + '" font-weight="800" fill="' + c.chip + '">' + esc(label) + '</text>' +
        textLines(lines, x.pad + 44, y + size * 1.3, size * 1.45, 'font-family=\'' + SANS + '\' font-size="' + size + '" fill="' + c.ink + '"');
      out += '<path d="M' + x.pad + ' ' + f(y + size * 1.3 + h - size * 0.7) + 'H' + (x.w - x.pad) + '" stroke="' + c.line + '" stroke-opacity=".5" stroke-width="2" stroke-dasharray="10 8"/>';
      return { svg: out, h: h + size * 1.9 };
    },
    valueW: function (x) { return x.w - x.pad * 2 - 44; }
  };

  T.gothic = {
    id: 'gothic', n: '哥德薔薇', desc: '酒紅絲絨、金色雕花框、薔薇', family: SERIF,
    c: { paper: '#24090F', ink: '#F1E4D2', soft: '#C7AE8E', chip: '#C9A45C', line: '#8E6A35', accent: '#7A1426', petal: '#B23A4E' },
    pad: 112, top: 150,
    bg: function (w, h, c) {
      return '<defs><radialGradient id="v" cx=".5" cy=".45" r=".8"><stop offset="0" stop-color="#3A0F1A"/><stop offset="1" stop-color="#0E0407"/></radialGradient><pattern id="dam" width="80" height="80" patternUnits="userSpaceOnUse"><path d="M40 8C52 24 52 34 40 40 28 34 28 24 40 8ZM40 72C52 56 52 46 40 40 28 46 28 56 40 72Z" fill="#C9A45C" opacity=".05"/></pattern></defs>' +
        '<rect width="' + w + '" height="' + h + '" fill="url(#v)"/><rect width="' + w + '" height="' + h + '" fill="url(#dam)"/>' +
        '<rect x="44" y="44" width="' + (w - 88) + '" height="' + (h - 88) + '" fill="none" stroke="' + c.chip + '" stroke-width="3"/>' +
        '<rect x="60" y="60" width="' + (w - 120) + '" height="' + (h - 120) + '" fill="none" stroke="' + c.chip + '" stroke-width="1.2"/>' +
        [[60, 60, 1, 1], [w - 60, 60, -1, 1], [60, h - 60, 1, -1], [w - 60, h - 60, -1, -1]].map(function (p) { return '<path transform="translate(' + p[0] + ' ' + p[1] + ') scale(' + p[2] + ' ' + p[3] + ')" d="M0 0C30 4 44 18 46 48M0 0C4 30 18 44 48 46M14 14C24 14 32 20 34 32" stroke="' + c.chip + '" stroke-width="2.4" fill="none"/>'; }).join('');
    },
    deco: function (w, h, c) { return rose(w - 150, 150, 1.6, c.petal, '#3A0F1A') + rose(150, h - 150, 1.4, c.accent, '#E9B9C2') + rose(205, h - 120, 0.9, c.petal, '#3A0F1A'); },
    head: function (x) {
      var c = x.c, w = x.w, ay = x.top + 110, out = '';
      out += '<rect x="' + (w / 2 - 110) + '" y="' + (ay - 130) + '" width="220" height="260" rx="110" fill="none" stroke="' + c.chip + '" stroke-width="4"/>' + x.avatar(w / 2, ay, 100, 'arch');
      out += '<text x="' + w / 2 + '" y="' + (ay + 210) + '" text-anchor="middle" font-family=\'' + SERIF + '\' font-size="64" font-weight="700" fill="' + c.chip + '" letter-spacing="6">' + esc(x.title) + '</text>';
      if (x.sub) out += '<text x="' + w / 2 + '" y="' + (ay + 262) + '" text-anchor="middle" font-family=\'' + SERIF + '\' font-size="30" fill="' + c.soft + '" font-style="italic">' + esc(x.sub) + '</text>';
      out += '<path d="M' + (w / 2 - 160) + ' ' + (ay + 300) + 'H' + (w / 2 - 20) + 'M' + (w / 2 + 20) + ' ' + (ay + 300) + 'H' + (w / 2 + 160) + '" stroke="' + c.chip + '" stroke-width="2"/>' + star(w / 2, ay + 300, 12, c.chip);
      return { svg: out, y: ay + 360 };
    },
    row: function (x, label, lines, y, size) {
      var c = x.c, lw = 210, h = Math.max(lines.length, 1) * size * 1.5;
      var out = '<text x="' + (x.pad + lw - 24) + '" y="' + f(y) + '" text-anchor="end" font-family=\'' + SERIF + '\' font-size="' + f(size * 0.86) + '" font-weight="700" fill="' + c.chip + '">' + esc(label) + '</text>' +
        '<path d="M' + (x.pad + lw) + ' ' + f(y - size * 1.0) + 'V' + f(y + h - size * 0.9) + '" stroke="' + c.line + '" stroke-width="2"/>' +
        textLines(lines, x.pad + lw + 26, y, size * 1.5, 'font-family=\'' + SERIF + '\' font-size="' + size + '" fill="' + c.ink + '"');
      return { svg: out, h: h + size * 0.6 };
    },
    valueW: function (x) { return x.w - x.pad * 2 - 236; }
  };

  T.y2k = {
    id: 'y2k', n: 'Y2K 電子銀', desc: '鍍鉻視窗、星光、千禧桌面', family: SANS,
    c: { paper: '#D9DEE8', ink: '#141826', soft: '#4B5470', chip: '#3D6BFF', line: '#9AA5BE', accent: '#FF6FD8', petal: '#7CF5FF' },
    pad: 110, top: 190,
    bg: function (w, h, c) {
      return '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F4F6FB"/><stop offset=".45" stop-color="#C9D0DE"/><stop offset=".55" stop-color="#EEF1F7"/><stop offset="1" stop-color="#AEB8CC"/></linearGradient>' +
        '<linearGradient id="bar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2B4BFF"/><stop offset="1" stop-color="#9F7BFF"/></linearGradient>' +
        '<linearGradient id="win" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#EEF1F8"/></linearGradient></defs>' +
        '<rect width="' + w + '" height="' + h + '" fill="url(#bg)"/>' +
        '<rect x="70" y="80" width="' + (w - 140) + '" height="' + (h - 150) + '" rx="18" fill="url(#win)" stroke="#5C6680" stroke-width="3"/>' +
        '<rect x="70" y="80" width="' + (w - 140) + '" height="70" rx="18" fill="url(#bar)"/><rect x="70" y="128" width="' + (w - 140) + '" height="22" fill="url(#bar)"/>' +
        '<text x="104" y="128" font-family=\'' + MONO + '\' font-size="30" font-weight="700" fill="#fff">profile.exe</text>' +
        [0, 1, 2].map(function (i) { return '<rect x="' + (w - 132 - i * 54) + '" y="98" width="40" height="34" rx="8" fill="#fff" opacity=".9"/>'; }).join('') +
        '<path d="M' + (w - 122) + ' 108l20 14M' + (w - 102) + ' 108l-20 14" stroke="#2B4BFF" stroke-width="4"/>';
    },
    deco: function (w, h, c) { return star(60, 60, 34, '#fff') + star(w - 60, h - 46, 40, '#fff') + star(w - 160, h - 30, 18, c.petal) + star(110, h - 40, 22, c.accent, 0.9) + star(w - 40, 210, 16, '#fff'); },
    head: function (x) {
      var c = x.c, w = x.w, ay = x.top + 100, ax = x.pad + 100, out = '';
      out += '<rect x="' + (ax - 104) + '" y="' + (ay - 104) + '" width="208" height="208" rx="26" fill="#fff" stroke="#5C6680" stroke-width="3"/>' + x.avatar(ax, ay, 92, 'rect');
      out += '<text x="' + (ax + 140) + '" y="' + (ay - 20) + '" font-family=\'' + SANS + '\' font-size="62" font-weight="900" fill="' + c.ink + '" font-style="italic">' + esc(x.title) + '</text>';
      if (x.sub) out += '<text x="' + (ax + 140) + '" y="' + (ay + 30) + '" font-family=\'' + MONO + '\' font-size="28" fill="' + c.soft + '">' + esc(x.sub) + '</text>';
      out += '<rect x="' + (ax + 140) + '" y="' + (ay + 56) + '" width="280" height="22" rx="11" fill="#E3E8F3" stroke="#9AA5BE" stroke-width="2"/><rect x="' + (ax + 144) + '" y="' + (ay + 60) + '" width="200" height="14" rx="7" fill="url(#bar)"/>';
      return { svg: out, y: ay + 168 };
    },
    row: function (x, label, lines, y, size) {
      var c = x.c, h = Math.max(lines.length, 1) * size * 1.45;
      var out = '<text x="' + x.pad + '" y="' + f(y) + '" font-family=\'' + MONO + '\' font-size="' + f(size * 0.78) + '" font-weight="700" fill="' + c.chip + '">&gt; ' + esc(label) + '</text>' +
        textLines(lines, x.pad + 30, y + size * 1.25, size * 1.45, 'font-family=\'' + SANS + '\' font-size="' + size + '" fill="' + c.ink + '"');
      return { svg: out, h: h + size * 1.7 };
    },
    valueW: function (x) { return x.w - x.pad * 2 - 30; }
  };

  T.pixel = {
    id: 'pixel', n: '像素遊戲機', desc: '點陣邊框、狀態視窗、愛心條', family: MONO,
    c: { paper: '#1E1F3B', ink: '#EAF0FF', soft: '#9EA8D8', chip: '#FFD86B', line: '#5A5FA8', accent: '#FF7BAC', petal: '#7CF2C4' },
    pad: 100, top: 150,
    bg: function (w, h, c) {
      var px = 12, frame = '';
      for (var x = 40; x < w - 40; x += px * 2) frame += '<rect x="' + x + '" y="40" width="' + px + '" height="' + px + '" fill="' + c.line + '"/><rect x="' + x + '" y="' + (h - 52) + '" width="' + px + '" height="' + px + '" fill="' + c.line + '"/>';
      return '<defs><pattern id="sl" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="4" fill="#fff" opacity=".025"/></pattern></defs><rect width="' + w + '" height="' + h + '" fill="' + c.paper + '"/><rect width="' + w + '" height="' + h + '" fill="url(#sl)"/>' + frame +
        '<path d="M64 64H' + (w - 64) + 'V' + (h - 64) + 'H64Z" fill="none" stroke="#EAF0FF" stroke-width="6"/><path d="M76 76H' + (w - 76) + 'V' + (h - 76) + 'H76Z" fill="none" stroke="' + c.line + '" stroke-width="4"/>';
    },
    deco: function (w, h, c) {
      var hp = '';
      for (var i = 0; i < 5; i++) hp += heart(w - 300 + i * 46, h - 116, 32, i < 4 ? c.accent : '#3A3C6E');
      return hp + '<text x="' + (w - 300 - 26) + '" y="' + (h - 104) + '" text-anchor="end" font-family=\'' + MONO + '\' font-size="26" fill="' + c.soft + '">LOVE</text>' + star(130, h - 116, 16, c.chip);
    },
    head: function (x) {
      var c = x.c, w = x.w, ay = x.top + 96, ax = x.pad + 92, out = '';
      out += '<rect x="' + (ax - 100) + '" y="' + (ay - 100) + '" width="200" height="200" fill="#0F1030" stroke="#EAF0FF" stroke-width="6"/>' + x.avatar(ax, ay, 88, 'rect');
      out += '<text x="' + (ax + 136) + '" y="' + (ay - 34) + '" font-family=\'' + MONO + '\' font-size="58" font-weight="700" fill="' + c.chip + '">' + esc(x.title) + '</text>';
      if (x.sub) out += '<text x="' + (ax + 136) + '" y="' + (ay + 12) + '" font-family=\'' + MONO + '\' font-size="28" fill="' + c.soft + '">' + esc(x.sub) + '</text>';
      out += '<text x="' + (ax + 136) + '" y="' + (ay + 66) + '" font-family=\'' + MONO + '\' font-size="26" fill="' + c.petal + '">HP</text><rect x="' + (ax + 186) + '" y="' + (ay + 44) + '" width="260" height="26" fill="#0F1030" stroke="#EAF0FF" stroke-width="4"/><rect x="' + (ax + 192) + '" y="' + (ay + 50) + '" width="210" height="14" fill="' + c.petal + '"/>';
      return { svg: out, y: ay + 170 };
    },
    row: function (x, label, lines, y, size) {
      var c = x.c, h = Math.max(lines.length, 1) * size * 1.45;
      var out = '<path d="M' + x.pad + ' ' + f(y - size * 0.75) + 'l' + f(size * 0.5) + ' ' + f(size * 0.36) + 'l' + f(-size * 0.5) + ' ' + f(size * 0.36) + 'z" fill="' + c.chip + '"/>' +
        '<text x="' + (x.pad + 30) + '" y="' + f(y) + '" font-family=\'' + MONO + '\' font-size="' + f(size * 0.82) + '" font-weight="700" fill="' + c.chip + '">' + esc(label) + '</text>' +
        textLines(lines, x.pad + 30, y + size * 1.3, size * 1.45, 'font-family=\'' + SANS + '\' font-size="' + size + '" fill="' + c.ink + '"');
      return { svg: out, h: h + size * 1.8 };
    },
    valueW: function (x) { return x.w - x.pad * 2 - 30; }
  };

  T.moon = {
    id: 'moon', n: '月光星語', desc: '夜空、星座連線、新月', family: SANS,
    c: { paper: '#101736', ink: '#F4F6FF', soft: '#AFBCE8', chip: '#CFE0FF', line: '#5D6CB0', accent: '#FFE6A8', petal: '#C9B8FF' },
    pad: 96, top: 150,
    bg: function (w, h, c) {
      var s = '', seed = 7, rnd = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
      for (var i = 0; i < 90; i++) s += '<circle cx="' + f(rnd() * w) + '" cy="' + f(rnd() * h) + '" r="' + f(0.8 + rnd() * 2.2) + '" fill="#fff" opacity="' + f(0.3 + rnd() * 0.6) + '"/>';
      return '<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0B1030"/><stop offset=".6" stop-color="#18215A"/><stop offset="1" stop-color="#2A2463"/></linearGradient></defs><rect width="' + w + '" height="' + h + '" fill="url(#sky)"/>' + s +
        '<path d="M140 120L230 180 300 150 380 230" stroke="' + c.soft + '" stroke-opacity=".5" stroke-width="2" fill="none"/>' + [[140, 120], [230, 180], [300, 150], [380, 230]].map(function (p) { return star(p[0], p[1], 9, '#fff'); }).join('') +
        '<rect x="50" y="50" width="' + (w - 100) + '" height="' + (h - 100) + '" rx="46" fill="none" stroke="' + c.soft + '" stroke-opacity=".45" stroke-width="2"/>';
    },
    deco: function (w, h, c) { return '<path d="M' + (w - 140) + ' 92a74 74 0 1 0 64 112 60 60 0 0 1-64-112z" fill="' + c.accent + '"/>' + star(w - 230, 110, 14, '#fff') + star(140, h - 130, 18, c.petal) + star(w - 130, h - 150, 12, '#fff'); },
    head: function (x) {
      var c = x.c, w = x.w, ay = x.top + 110, out = '';
      out += '<circle cx="' + w / 2 + '" cy="' + ay + '" r="110" fill="none" stroke="' + c.chip + '" stroke-opacity=".7" stroke-width="2"/><circle cx="' + w / 2 + '" cy="' + ay + '" r="96" fill="#1B2350"/>' + x.avatar(w / 2, ay, 92, 'circle');
      out += '<text x="' + w / 2 + '" y="' + (ay + 182) + '" text-anchor="middle" font-family=\'' + SANS + '\' font-size="62" font-weight="800" fill="' + c.ink + '" letter-spacing="6">' + esc(x.title) + '</text>';
      if (x.sub) out += '<text x="' + w / 2 + '" y="' + (ay + 232) + '" text-anchor="middle" font-family=\'' + SANS + '\' font-size="30" fill="' + c.soft + '">' + esc(x.sub) + '</text>';
      return { svg: out, y: ay + 300 };
    },
    row: function (x, label, lines, y, size) {
      var c = x.c, h = Math.max(lines.length, 1) * size * 1.45;
      var out = star(x.pad + 12, y - size * 0.35, size * 0.42, c.accent) +
        '<text x="' + (x.pad + 36) + '" y="' + f(y) + '" font-family=\'' + SANS + '\' font-size="' + f(size * 0.8) + '" font-weight="700" fill="' + c.chip + '" letter-spacing="2">' + esc(label) + '</text>' +
        textLines(lines, x.pad + 36, y + size * 1.3, size * 1.45, 'font-family=\'' + SANS + '\' font-size="' + size + '" fill="' + c.ink + '"');
      out += '<path d="M' + (x.pad + 36) + ' ' + f(y + size * 1.3 + h - size * 0.72) + 'H' + (x.w - x.pad) + '" stroke="' + c.line + '" stroke-opacity=".6" stroke-width="1.6"/>';
      return { svg: out, h: h + size * 1.9 };
    },
    valueW: function (x) { return x.w - x.pad * 2 - 36; }
  };

  T.berry = {
    id: 'berry', n: '草莓牛奶', desc: '草莓點點、奶油格紋、圓角便條', family: SANS,
    c: { paper: '#FFF3F6', ink: '#5A2A3A', soft: '#9C6A7A', chip: '#FFC7D6', line: '#F3A9BD', accent: '#E2577A', petal: '#7BC29A' },
    pad: 92, top: 140,
    bg: function (w, h, c) {
      return '<defs><pattern id="ck" width="60" height="60" patternUnits="userSpaceOnUse"><rect width="60" height="60" fill="' + c.paper + '"/><rect width="30" height="60" fill="#FFE3EB" opacity=".7"/><rect width="60" height="30" fill="#FFE3EB" opacity=".7"/></pattern>' +
        '<g id="sb"><path d="M0 -14C10 -14 16 -6 16 4 16 16 6 24 0 26-6 24-16 16-16 4-16-6-10-14 0-14Z" fill="' + c.accent + '"/><path d="M-8-14C-4-20 4-20 8-14 4-10-4-10-8-14Z" fill="' + c.petal + '"/><circle cx="-6" cy="0" r="1.6" fill="#FFE9A8"/><circle cx="5" cy="4" r="1.6" fill="#FFE9A8"/><circle cx="-1" cy="12" r="1.6" fill="#FFE9A8"/></g></defs>' +
        '<rect width="' + w + '" height="' + h + '" fill="url(#ck)"/><rect x="52" y="64" width="' + (w - 104) + '" height="' + (h - 116) + '" rx="48" fill="#FFFDFB" stroke="' + c.line + '" stroke-width="4"/>';
    },
    deco: function (w, h, c) { return '<use href="#sb" transform="translate(' + (w - 110) + ' 96) scale(2.2) rotate(18)"/><use href="#sb" transform="translate(110 ' + (h - 96) + ') scale(1.8) rotate(-14)"/><use href="#sb" transform="translate(170 ' + (h - 70) + ') scale(1.1)"/>' + heart(w - 120, h - 110, 34, c.chip); },
    head: function (x) {
      var c = x.c, w = x.w, ay = x.top + 96, ax = x.pad + 96, out = '';
      out += '<circle cx="' + ax + '" cy="' + ay + '" r="104" fill="' + c.chip + '"/>' + x.avatar(ax, ay, 92, 'circle');
      out += '<rect x="' + (ax + 128) + '" y="' + (ay - 92) + '" width="' + Math.min(x.w - ax - 128 - x.pad, 520) + '" height="76" rx="38" fill="' + c.chip + '"/>';
      out += '<text x="' + (ax + 160) + '" y="' + (ay - 38) + '" font-family=\'' + SANS + '\' font-size="52" font-weight="900" fill="' + c.ink + '">' + esc(x.title) + '</text>';
      if (x.sub) out += '<text x="' + (ax + 140) + '" y="' + (ay + 30) + '" font-family=\'' + SANS + '\' font-size="30" fill="' + c.soft + '">' + esc(x.sub) + '</text>';
      return { svg: out, y: ay + 156 };
    },
    row: function (x, label, lines, y, size) {
      var c = x.c, h = Math.max(lines.length, 1) * size * 1.45, bw = x.w - x.pad * 2;
      var out = '<rect x="' + x.pad + '" y="' + f(y - size * 1.25) + '" width="' + bw + '" height="' + f(h + size * 1.55) + '" rx="26" fill="#FFF6F8" stroke="' + c.line + '" stroke-width="2" stroke-dasharray="1 8" stroke-linecap="round"/>' +
        '<text x="' + (x.pad + 30) + '" y="' + f(y) + '" font-family=\'' + SANS + '\' font-size="' + f(size * 0.78) + '" font-weight="800" fill="' + c.accent + '">' + esc(label) + '</text>' +
        textLines(lines, x.pad + 30, y + size * 1.25, size * 1.45, 'font-family=\'' + SANS + '\' font-size="' + size + '" fill="' + c.ink + '"');
      return { svg: out, h: h + size * 2.2 };
    },
    valueW: function (x) { return x.w - x.pad * 2 - 60; }
  };

  T.cyber = {
    id: 'cyber', n: '賽博身份卡', desc: '新霓市市民證、掃描線、條碼', family: MONO,
    c: { paper: '#070A14', ink: '#DFF7FF', soft: '#7FA6B8', chip: '#7CF5FF', line: '#1F4B5C', accent: '#FF4FD8', petal: '#B6FF5A' },
    pad: 100, top: 180,
    bg: function (w, h, c) {
      var bars = '', x0 = w - 360;
      for (var i = 0; i < 40; i++) { var bw = (i * 7 % 5) + 2; bars += '<rect x="' + (x0 + i * 7) + '" y="' + (h - 150) + '" width="' + bw + '" height="70" fill="' + c.chip + '" opacity=".8"/>'; }
      return '<defs><pattern id="sl" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="2" fill="' + c.chip + '" opacity=".05"/></pattern><linearGradient id="hd" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="' + c.accent + '"/><stop offset="1" stop-color="' + c.chip + '"/></linearGradient></defs>' +
        '<rect width="' + w + '" height="' + h + '" fill="' + c.paper + '"/><rect width="' + w + '" height="' + h + '" fill="url(#sl)"/>' +
        '<path d="M60 60H' + (w - 140) + 'L' + (w - 60) + ' 140V' + (h - 60) + 'H140L60 ' + (h - 140) + 'Z" fill="none" stroke="' + c.chip + '" stroke-width="3"/>' +
        '<rect x="60" y="92" width="' + (w - 240) + '" height="8" fill="url(#hd)"/>' +
        '<text x="84" y="84" font-family=\'' + MONO + '\' font-size="24" fill="' + c.chip + '" letter-spacing="6">NEON CITY // CITIZEN ID</text>' + bars;
    },
    deco: function (w, h, c) { return '<text x="100" y="' + (h - 92) + '" font-family=\'' + MONO + '\' font-size="24" fill="' + c.soft + '">ISSUED 2049 · WARMTH OS</text>' + '<circle cx="' + (w - 110) + '" cy="200" r="14" fill="' + c.accent + '"/><circle cx="' + (w - 110) + '" cy="200" r="26" fill="none" stroke="' + c.accent + '" stroke-opacity=".5" stroke-width="2"/>'; },
    head: function (x) {
      var c = x.c, w = x.w, ay = x.top + 104, ax = x.pad + 100, out = '';
      out += '<path d="M' + (ax - 104) + ' ' + (ay - 104) + 'H' + (ax + 84) + 'L' + (ax + 104) + ' ' + (ay - 84) + 'V' + (ay + 104) + 'H' + (ax - 84) + 'L' + (ax - 104) + ' ' + (ay + 84) + 'Z" fill="#0E1626" stroke="' + c.chip + '" stroke-width="3"/>' + x.avatar(ax, ay, 90, 'rect');
      out += '<text x="' + (ax + 140) + '" y="' + (ay - 36) + '" font-family=\'' + SANS + '\' font-size="60" font-weight="800" fill="' + c.ink + '">' + esc(x.title) + '</text>';
      if (x.sub) out += '<text x="' + (ax + 140) + '" y="' + (ay + 10) + '" font-family=\'' + MONO + '\' font-size="26" fill="' + c.chip + '">' + esc(x.sub) + '</text>';
      out += '<text x="' + (ax + 140) + '" y="' + (ay + 60) + '" font-family=\'' + MONO + '\' font-size="24" fill="' + c.petal + '">STATUS: ONLINE</text>';
      return { svg: out, y: ay + 168 };
    },
    row: function (x, label, lines, y, size) {
      var c = x.c, h = Math.max(lines.length, 1) * size * 1.45;
      var out = '<text x="' + x.pad + '" y="' + f(y) + '" font-family=\'' + MONO + '\' font-size="' + f(size * 0.74) + '" fill="' + c.chip + '" letter-spacing="2">[' + esc(label) + ']</text>' +
        textLines(lines, x.pad, y + size * 1.25, size * 1.45, 'font-family=\'' + SANS + '\' font-size="' + size + '" fill="' + c.ink + '"');
      out += '<path d="M' + x.pad + ' ' + f(y + size * 1.25 + h - size * 0.72) + 'H' + (x.pad + 120) + '" stroke="' + c.accent + '" stroke-width="3"/>';
      return { svg: out, h: h + size * 1.9 };
    },
    valueW: function (x) { return x.w - x.pad * 2; }
  };

  var ORDER = ['mint', 'berry', 'jirai', 'gothic', 'moon', 'y2k', 'pixel', 'cyber'];

  // ---------- 排版 ----------
  /** card: { tpl, ratio, title, sub, avatar(dataURL), fields:[{label,value,on}] } */
  function render(card) {
    var t = T[card.tpl] || T.mint, R = RATIOS[card.ratio] || RATIOS.tall, w = R[0];
    // pal：主題配色（「跟隨主題」的卡片用），只接受 #RRGGBB
    var C = t.c;
    if (card.pal && typeof card.pal === 'object') { C = Object.assign({}, t.c); Object.keys(t.c).forEach(function (k) { if (/^#[0-9a-fA-F]{6}$/.test(card.pal[k] || '')) C[k] = card.pal[k]; }); }
    var fields = (card.fields || []).filter(function (x) { return x && x.on !== false && String(x.value || '').trim(); });
    var avatarHref = card.avatar || '';
    function build(size, fixedH) {
      var x = { w: w, pad: t.pad, top: t.top, c: C, title: card.title || '我的自介', sub: card.sub || '' };
      var clipN = 0, defs = '';
      x.avatar = function (cx, cy, r, shape) {
        var id = 'av' + (clipN++), clip;
        if (shape === 'rect') clip = '<rect x="' + (cx - r) + '" y="' + (cy - r) + '" width="' + (2 * r) + '" height="' + (2 * r) + '" rx="' + (r * 0.18) + '"/>';
        else if (shape === 'arch') clip = '<path d="M' + (cx - r) + ' ' + (cy + r * 1.15) + 'V' + cy + 'A' + r + ' ' + r + ' 0 0 1 ' + (cx + r) + ' ' + cy + 'V' + (cy + r * 1.15) + 'Z"/>';
        else clip = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '"/>';
        defs += '<clipPath id="' + id + '">' + clip + '</clipPath>';
        if (!avatarHref) return '<g clip-path="url(#' + id + ')"><rect x="' + (cx - r) + '" y="' + (cy - r * 1.2) + '" width="' + (2 * r) + '" height="' + (2.4 * r) + '" fill="' + C.chip + '"/>' + '<circle cx="' + cx + '" cy="' + (cy - r * 0.18) + '" r="' + (r * 0.34) + '" fill="#fff" opacity=".8"/><path d="M' + (cx - r * 0.62) + ' ' + (cy + r * 0.78) + 'a' + (r * 0.62) + ' ' + (r * 0.5) + ' 0 0 1 ' + (r * 1.24) + ' 0" fill="#fff" opacity=".8"/></g>';
        return '<image href="' + avatarHref + '" x="' + (cx - r) + '" y="' + (cy - r * (shape === 'arch' ? 1 : 1)) + '" width="' + (2 * r) + '" height="' + (2 * r * (shape === 'arch' ? 1.15 : 1)) + '" preserveAspectRatio="xMidYMid slice" clip-path="url(#' + id + ')"/>';
      };
      var head = t.head(x), y = head.y + size, body = '';
      fields.forEach(function (fd) {
        var lines = wrap(fd.value, t.valueW(x, fd.label, size), size, 400, t.family);
        var r = t.row(x, fd.label, lines, y, size);
        body += r.svg; y += r.h;
      });
      var h = fixedH || Math.max(y + t.pad + 60, 900);
      return { h: h, end: y, svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '">' + t.bg(w, h, C) + '<defs>' + defs + '</defs>' + head.svg + body + t.deco(w, h, C) + '</svg>' };
    }
    if (!R[1]) { var lg = build(40); return { svg: lg.svg, w: w, h: lg.h, fit: true }; }
    // 固定尺寸：字太多就縮小字級，最小 26px；還是放不下就提示改用長圖
    var size = 40, out = build(size, R[1]);
    while (out.end > R[1] - t.pad - 40 && size > 26) { size -= 2; out = build(size, R[1]); }
    return { svg: out.svg, w: w, h: R[1], fit: out.end <= R[1] - t.pad - 20 };
  }

  function svgUrl(svg) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }
  function toPng(svg, w, h) {
    return new Promise(function (res, rej) {
      var img = new Image();
      img.onload = function () {
        try {
          var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
          cv.getContext('2d').drawImage(img, 0, 0, w, h);
          res(cv.toDataURL('image/png'));
        } catch (e) { rej(e); }
      };
      img.onerror = function () { rej(new Error('卡片畫不出來')); };
      img.src = svgUrl(svg);
    });
  }

  window.AnimaCards = {
    TEMPLATES: ORDER.map(function (k) { return { id: k, n: T[k].n, desc: T[k].desc, c: T[k].c }; }),
    RATIOS: RATIOS,
    render: render, svgUrl: svgUrl, toPng: toPng
  };
})();
