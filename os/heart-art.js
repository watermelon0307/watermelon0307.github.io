/* 餘溫桌遊俱樂部 · 大心臟 HEART PANIC —— 美術（os/heart-art.js）
 * 一般 <script>：window.HPArt。全部是即時產生的 SVG 字串，不下載任何圖片。
 *   HPArt.face(card)          牌面：A～10 用傳統點陣、J／Q／K 是原創的徽章肖像、鬼牌是原創的「黑白兔子小丑」（紅／黑兩款）、心跳失序的特殊牌
 *   HPArt.back(themeId)       卡背：同一個主題下所有牌（包括鬼牌與特殊牌）的卡背一模一樣，看背面無法分辨任何一張
 *   HPArt.rabbit(variant)     鬼牌事件時浮現的兔子小丑（大圖，不含牌框）
 *   HPArt.hand(hue)           拍牌時疊在中央的手掌
 *   HPArt.suit(s, color)      花色圖形；HPArt.icon(name) 介面圖示
 *   HPArt.THEMES / theme(id)  七款主題（只改美術、音效與動畫，不提供任何情報或優勢）
 * 卡片比例 5:7（viewBox 0 0 100 140）。SVG 不用濾鏡（iPad 的 WebKit 很吃效能），漸層 id 都帶主題名稱避免互相蓋掉。
 */
(function (G) {
  'use strict';

  var RED = '#D3324D', INK = '#1F1A2E', PAPER = '#FFFDF8', PAPER2 = '#F6EFE4', GOLD = '#C59A4A';
  var RANK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

  // 花色（20×20 的方框內）
  var SUIT_D = {
    H: 'M10 18.2C10 18.2 1.2 12.3 1.2 6.6 1.2 3.6 3.5 1.6 6 1.6 7.8 1.6 9.3 2.7 10 4.3 10.7 2.7 12.2 1.6 14 1.6 16.5 1.6 18.8 3.6 18.8 6.6 18.8 12.3 10 18.2 10 18.2Z',
    D: 'M10 1.2Q13.4 6.2 17.6 10 13.4 13.8 10 18.8 6.6 13.8 2.4 10 6.6 6.2 10 1.2Z',
    S: 'M10 1.4C10 1.4 1.6 7.4 1.6 11.9 1.6 14.7 3.7 16.5 6.1 16.5 7.6 16.5 8.9 15.8 9.5 14.7 9.3 16.6 8.4 17.9 7 18.9L13 18.9C11.6 17.9 10.7 16.6 10.5 14.7 11.1 15.8 12.4 16.5 13.9 16.5 16.3 16.5 18.4 14.7 18.4 11.9 18.4 7.4 10 1.4 10 1.4Z',
    C: 'M10 1.6A4.1 4.1 0 0 1 13.6 7.7 4.1 4.1 0 1 1 10.6 14.2C10.8 16.3 11.6 17.8 13.2 18.9L6.8 18.9C8.4 17.8 9.2 16.3 9.4 14.2A4.1 4.1 0 1 1 6.4 7.7 4.1 4.1 0 0 1 10 1.6Z'
  };
  function suitColor(s) { return s === 'H' || s === 'D' ? RED : INK; }
  function suit(s, color, x, y, size, flip) {
    var k = (size || 20) / 20, t = 'translate(' + r2(x || 0) + ' ' + r2(y || 0) + ')' + (flip ? ' rotate(180 ' + r2(10 * k) + ' ' + r2(10 * k) + ')' : '') + ' scale(' + r2(k) + ')';
    return '<path transform="' + t + '" d="' + SUIT_D[s] + '" fill="' + (color || suitColor(s)) + '"/>';
  }
  function r2(v) { return Math.round(v * 100) / 100; }
  function svg(inner, vb, cls) { return '<svg class="' + (cls || 'hp-svg') + '" viewBox="' + (vb || '0 0 100 140') + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' + inner + '</svg>'; }

  // ───────── 主題 ─────────
  // vars：介面用的 CSS 變數；back：卡背配色 [底, 亮, 線, 心]；felt：牌桌
  var THEMES = [
    { id: 'pulse', name: '心跳紫夜', en: 'Violet Pulse', tag: '預設', dark: true, motif: 'heart',
      back: ['#2A1446', '#5A2C86', '#F7B6D8', '#FF5C9E'],
      vars: { '--hp-bg': '#120A1F', '--hp-bg2': '#24113A', '--hp-felt': '#2B1645', '--hp-felt2': '#170C28', '--hp-acc': '#FF5C9E', '--hp-acc2': '#FFC1DD', '--hp-text': '#FBEFFF', '--hp-mute': '#B9A6D0', '--hp-panel': '#21133A', '--hp-panel2': '#2E1C4C', '--hp-line': 'rgba(255,160,210,.22)', '--hp-gold': '#FFD27A', '--hp-ok': '#7EF0C0', '--hp-bad': '#FF6F8A' } },
    { id: 'candy', name: '甜心糖果', en: 'Sweet Candy', tag: '可愛', dark: false, motif: 'candy',
      back: ['#FF9CC6', '#FFE1EF', '#FFFFFF', '#FF4F95'],
      vars: { '--hp-bg': '#FFEAF3', '--hp-bg2': '#FFD9EA', '--hp-felt': '#FFF5FA', '--hp-felt2': '#FFD3E6', '--hp-acc': '#F23D86', '--hp-acc2': '#B7186A', '--hp-text': '#3B1430', '--hp-mute': '#83597A', '--hp-panel': '#FFFFFF', '--hp-panel2': '#FFF0F7', '--hp-line': 'rgba(220,80,150,.24)', '--hp-gold': '#A8620B', '--hp-ok': '#127B55', '--hp-bad': '#C61F4A' } },
    { id: 'rose', name: '午夜薔薇', en: 'Midnight Rose', tag: '華麗', dark: true, motif: 'rose',
      back: ['#2A0711', '#6B1428', '#E8B08C', '#E8405F'],
      vars: { '--hp-bg': '#12040A', '--hp-bg2': '#260A16', '--hp-felt': '#3A0E1C', '--hp-felt2': '#1B050C', '--hp-acc': '#F0506E', '--hp-acc2': '#F7C7B0', '--hp-text': '#FCEBE6', '--hp-mute': '#CDA0A6', '--hp-panel': '#2A0C17', '--hp-panel2': '#3A1322', '--hp-line': 'rgba(240,170,150,.24)', '--hp-gold': '#F0C58A', '--hp-ok': '#86E0B6', '--hp-bad': '#FF7D96' } },
    { id: 'y2k', name: '千禧電波', en: 'Y2K Wave', tag: '電波', dark: true, motif: 'star',
      back: ['#1B2B7A', '#3C8BFF', '#D9F4FF', '#FF7BE5'],
      vars: { '--hp-bg': '#0A1033', '--hp-bg2': '#18205A', '--hp-felt': '#1A2A72', '--hp-felt2': '#0C1440', '--hp-acc': '#7CC8FF', '--hp-acc2': '#FF9BEA', '--hp-text': '#F1F6FF', '--hp-mute': '#A6B5E6', '--hp-panel': '#16205A', '--hp-panel2': '#1F2C70', '--hp-line': 'rgba(140,200,255,.26)', '--hp-gold': '#FFE27A', '--hp-ok': '#7CFFD0', '--hp-bad': '#FF7CA8' } },
    { id: 'bunny', name: '白兔夢境', en: 'White Bunny Dream', tag: '童話', dark: false, motif: 'bunny',
      back: ['#E9E3F5', '#FFFFFF', '#9C88C6', '#E46A9A'],
      vars: { '--hp-bg': '#F4F1FA', '--hp-bg2': '#E6DFF3', '--hp-felt': '#FFFFFF', '--hp-felt2': '#E8E0F4', '--hp-acc': '#7A55C9', '--hp-acc2': '#C2408A', '--hp-text': '#2A2140', '--hp-mute': '#66597F', '--hp-panel': '#FFFFFF', '--hp-panel2': '#F3EFFA', '--hp-line': 'rgba(110,90,170,.22)', '--hp-gold': '#8A5A12', '--hp-ok': '#167A57', '--hp-bad': '#BB2E58' } },
    { id: 'neon', name: '霓虹脈搏', en: 'Neon Pulse', tag: '賽博', dark: true, motif: 'wave',
      back: ['#06060F', '#141238', '#41F2FF', '#FF3FD0'],
      vars: { '--hp-bg': '#05050C', '--hp-bg2': '#0F0C24', '--hp-felt': '#100E2A', '--hp-felt2': '#05050E', '--hp-acc': '#41F2FF', '--hp-acc2': '#FF5ED8', '--hp-text': '#EEF2FF', '--hp-mute': '#9EA6D8', '--hp-panel': '#110F2A', '--hp-panel2': '#1A1740', '--hp-line': 'rgba(65,242,255,.24)', '--hp-gold': '#FFE066', '--hp-ok': '#5CFFB9', '--hp-bad': '#FF5E8E' } },
    { id: 'jirai', name: '暗黑地雷', en: 'Dark Ribbon', tag: '暗黑', dark: true, motif: 'ribbon',
      back: ['#0E0B10', '#2A2230', '#F2A9C4', '#D23A6C'],
      vars: { '--hp-bg': '#0B090D', '--hp-bg2': '#1A1520', '--hp-felt': '#1E1823', '--hp-felt2': '#0C0A0F', '--hp-acc': '#F28DB4', '--hp-acc2': '#D9D2DE', '--hp-text': '#F6EEF3', '--hp-mute': '#B2A3B2', '--hp-panel': '#1A151F', '--hp-panel2': '#251E2B', '--hp-line': 'rgba(242,141,180,.22)', '--hp-gold': '#F0D0A0', '--hp-ok': '#8FE6C2', '--hp-bad': '#FF7092' } }
  ];
  var TMAP = {}; THEMES.forEach(function (t) { TMAP[t.id] = t; });
  function theme(id) { return TMAP[id] || TMAP.pulse; }

  // ───────── 卡背 ─────────
  var BACK = {};
  function heartAt(x, y, k, fill, op) { return '<path transform="translate(' + r2(x - 10 * k) + ' ' + r2(y - 10 * k) + ') scale(' + r2(k) + ')" d="' + SUIT_D.H + '" fill="' + fill + '"' + (op != null ? ' opacity="' + op + '"' : '') + '/>'; }
  function motif(m, x, y, k, c, op) {
    if (m === 'star') return '<path transform="translate(' + r2(x) + ' ' + r2(y) + ') scale(' + r2(k) + ')" d="M0 -9 2.6 -2.6 9 0 2.6 2.6 0 9 -2.6 2.6 -9 0 -2.6 -2.6Z" fill="' + c + '" opacity="' + op + '"/>';
    if (m === 'rose') return '<g transform="translate(' + r2(x) + ' ' + r2(y) + ') scale(' + r2(k) + ')" fill="none" stroke="' + c + '" stroke-width="1.6" opacity="' + op + '"><circle r="7"/><path d="M-3 -1C-1 -5 4 -4 3 0S-2 4-3 1"/></g>';
    if (m === 'candy') return '<g transform="translate(' + r2(x) + ' ' + r2(y) + ') scale(' + r2(k) + ')" opacity="' + op + '"><circle r="5" fill="' + c + '"/><path d="M-5 0-10-4V4ZM5 0 10-4V4Z" fill="' + c + '"/></g>';
    if (m === 'bunny') return '<g transform="translate(' + r2(x) + ' ' + r2(y) + ') scale(' + r2(k) + ')" fill="' + c + '" opacity="' + op + '"><ellipse cx="-3" cy="-7" rx="2" ry="5"/><ellipse cx="3" cy="-7" rx="2" ry="5"/><circle cy="1" r="5"/></g>';
    if (m === 'wave') return '<path transform="translate(' + r2(x) + ' ' + r2(y) + ') scale(' + r2(k) + ')" d="M-10 0H-5L-3 -6 0 6 3 -3 5 0H10" fill="none" stroke="' + c + '" stroke-width="1.8" stroke-linejoin="round" opacity="' + op + '"/>';
    if (m === 'ribbon') return '<g transform="translate(' + r2(x) + ' ' + r2(y) + ') scale(' + r2(k) + ')" fill="' + c + '" opacity="' + op + '"><path d="M0 0-9-5V5ZM0 0 9-5V5Z"/><circle r="2.4"/></g>';
    return heartAt(x, y, k * 0.9, c, op);
  }
  function back(id) {
    var th = theme(id); if (BACK[th.id]) return BACK[th.id];
    var b = th.back, g = 'hpb-' + th.id, s = '';
    s += '<defs><linearGradient id="' + g + 'a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + b[1] + '"/><stop offset="1" stop-color="' + b[0] + '"/></linearGradient>';
    s += '<radialGradient id="' + g + 'r" cx=".5" cy=".5" r=".55"><stop offset="0" stop-color="' + b[3] + '" stop-opacity=".55"/><stop offset="1" stop-color="' + b[3] + '" stop-opacity="0"/></radialGradient></defs>';
    s += '<rect x="1" y="1" width="98" height="138" rx="9" fill="' + b[0] + '"/>';
    s += '<rect x="5.5" y="5.5" width="89" height="129" rx="6" fill="url(#' + g + 'a)"/>';
    // 斜格紋＋小圖樣
    s += '<g stroke="' + b[2] + '" stroke-width=".5" opacity=".28">';
    for (var i = -14; i < 16; i++) s += '<path d="M' + (i * 9) + ' 5L' + (i * 9 + 130) + ' 135M' + (i * 9 + 130) + ' 5L' + (i * 9) + ' 135"/>';
    s += '</g>';
    for (var yy = 0; yy < 8; yy++) for (var xx = 0; xx < 5; xx++) { var px = 14 + xx * 18 + (yy % 2 ? 9 : 0), py = 14 + yy * 16; if (px < 92 && Math.abs(px - 50) + Math.abs(py - 70) > 30) s += motif(th.motif, px, py, 0.32, b[2], 0.55); }
    s += '<rect x="5.5" y="5.5" width="89" height="129" rx="6" fill="none" stroke="' + b[2] + '" stroke-width="1.1" opacity=".75"/>';
    s += '<rect x="9" y="9" width="82" height="122" rx="4" fill="none" stroke="' + b[2] + '" stroke-width=".5" opacity=".5"/>';
    // 中央徽章：菱形框＋愛心
    s += '<circle cx="50" cy="70" r="30" fill="url(#' + g + 'r)"/>';
    s += '<path d="M50 44 74 70 50 96 26 70Z" fill="' + b[0] + '" stroke="' + b[2] + '" stroke-width="1.2"/>';
    s += '<path d="M50 49.5 68.5 70 50 90.5 31.5 70Z" fill="none" stroke="' + b[2] + '" stroke-width=".5" opacity=".7"/>';
    s += heartAt(50, 70.5, 0.95, b[3]);
    s += '<path d="M44.6 64.8C46.2 63.4 48 63.6 49 65" stroke="#fff" stroke-width="1.1" fill="none" stroke-linecap="round" opacity=".7"/>';
    s += '<path d="M38 70H62" stroke="#fff" stroke-width=".7" opacity=".0"/>';
    // 心電圖線
    s += '<path d="M14 120H36L40 114 44 126 48 117 51 120H86" fill="none" stroke="' + b[2] + '" stroke-width=".9" stroke-linejoin="round" opacity=".6"/>';
    s += '<path d="M14 20H49L53 14 57 26 61 17 64 20H86" fill="none" stroke="' + b[2] + '" stroke-width=".9" stroke-linejoin="round" opacity=".6"/>';
    BACK[th.id] = svg(s, null, 'hp-svg hp-back-svg');
    return BACK[th.id];
  }

  // ───────── 牌面 ─────────
  var PIPS = {
    2: [[50, 30], [50, 110, 1]],
    3: [[50, 30], [50, 70], [50, 110, 1]],
    4: [[33, 30], [67, 30], [33, 110, 1], [67, 110, 1]],
    5: [[33, 30], [67, 30], [50, 70], [33, 110, 1], [67, 110, 1]],
    6: [[33, 30], [67, 30], [33, 70], [67, 70], [33, 110, 1], [67, 110, 1]],
    7: [[33, 30], [67, 30], [50, 50], [33, 70], [67, 70], [33, 110, 1], [67, 110, 1]],
    8: [[33, 30], [67, 30], [50, 50], [33, 70], [67, 70], [50, 90, 1], [33, 110, 1], [67, 110, 1]],
    9: [[33, 30], [67, 30], [33, 56.7], [67, 56.7], [50, 70], [33, 83.3, 1], [67, 83.3, 1], [33, 110, 1], [67, 110, 1]],
    10: [[33, 30], [67, 30], [50, 43.3], [33, 56.7], [67, 56.7], [33, 83.3, 1], [67, 83.3, 1], [50, 96.7, 1], [33, 110, 1], [67, 110, 1]]
  };
  function frame(inner) {
    return '<rect x="1" y="1" width="98" height="138" rx="9" fill="' + PAPER + '" stroke="#D9CFC0" stroke-width="1"/>' +
      '<rect x="3.5" y="3.5" width="93" height="133" rx="7" fill="none" stroke="#EFE6D8" stroke-width=".8"/>' + inner;
  }
  function corners(txt, s, col, small) {
    var fs = txt.length > 1 ? 12.5 : 15, o = '';
    o += '<g font-family="\'Playfair Display\',\'Noto Serif TC\',Georgia,serif" font-weight="700" text-anchor="middle" fill="' + col + '">';
    o += '<text x="11" y="18" font-size="' + fs + '" letter-spacing="' + (txt.length > 1 ? '-1' : '0') + '">' + txt + '</text>';
    o += '<text x="11" y="18" font-size="' + fs + '" transform="rotate(180 50 70)" letter-spacing="' + (txt.length > 1 ? '-1' : '0') + '">' + txt + '</text></g>';
    if (s) { o += suit(s, col, 5.5, 21, small || 11); o += suit(s, col, 83.5, 108, small || 11, true); }
    return o;
  }
  var FACE = {};
  function face(c) {
    if (!c) return '';
    var key = c.joker ? 'J' + c.joker : c.sp ? 'X' + c.sp : c.s + c.r;
    if (FACE[key]) return FACE[key];
    var out;
    if (c.joker) out = jokerFace(c.joker);
    else if (c.sp) out = specialFace(c.sp);
    else if (c.r >= 11) out = courtFace(c.r, c.s);
    else if (c.r === 1) out = aceFace(c.s);
    else {
      var col = suitColor(c.s), s = '';
      PIPS[c.r].forEach(function (p) { s += suit(c.s, col, p[0] - 9, p[1] - 9, 18, p[2]); });
      out = svg(frame(corners(RANK[c.r], c.s, col) + s), null, 'hp-svg hp-face-svg');
    }
    FACE[key] = out; return out;
  }
  function aceFace(st) {
    var col = suitColor(st), s = '';
    s += '<circle cx="50" cy="70" r="27" fill="none" stroke="' + col + '" stroke-width=".7" opacity=".35"/>';
    s += '<circle cx="50" cy="70" r="31" fill="none" stroke="' + GOLD + '" stroke-width=".5" stroke-dasharray="1.2 2.2" opacity=".8"/>';
    for (var k = 0; k < 8; k++) { var a = k * Math.PI / 4; s += '<circle cx="' + r2(50 + Math.cos(a) * 35) + '" cy="' + r2(70 + Math.sin(a) * 35) + '" r="1.1" fill="' + GOLD + '" opacity=".8"/>'; }
    s += suit(st, col, 32, 52, 36);
    if (st === 'H' || st === 'S') s += '<path d="M40.5 60.5C42.5 57.8 45.5 57.6 47.4 59" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".55"/>';
    return svg(frame(corners('A', st, col) + s), null, 'hp-svg hp-face-svg');
  }
  // J／Q／K：原創的徽章肖像（不是任何既有撲克牌的人物）——上下對稱的半身剪影、各自的頭飾、花色寶石
  function courtFace(r, st) {
    var col = suitColor(st), red = col === RED, tint = red ? '#F7D9DE' : '#E1DEEC', deep = red ? '#8E1D33' : '#2C2547', s = '';
    s += '<rect x="15" y="22" width="70" height="96" rx="5" fill="' + tint + '"/>';
    s += '<rect x="15" y="22" width="70" height="96" rx="5" fill="none" stroke="' + GOLD + '" stroke-width="1.1"/>';
    s += '<rect x="18" y="25" width="64" height="90" rx="3.5" fill="none" stroke="' + col + '" stroke-width=".5" opacity=".6"/>';
    s += '<path d="M18 70H82" stroke="' + GOLD + '" stroke-width=".7" stroke-dasharray="1.5 1.5"/>';
    var half = bust(r, st, col, deep);
    s += '<g>' + half + '</g><g transform="rotate(180 50 70)">' + half + '</g>';
    return svg(frame(corners(RANK[r], st, col) + s), null, 'hp-svg hp-face-svg');
  }
  function bust(r, st, col, deep) {
    var skin = '#FBE7D9', hair = r === 13 ? '#5B4636' : r === 12 ? '#6E3E2C' : '#3B2A22', s = '';
    // 肩膀與衣領
    s += '<path d="M29 70C29.5 62.5 35 57.6 41.5 56.4L50 60.5 58.5 56.4C65 57.6 70.5 62.5 71 70Z" fill="' + deep + '"/>';
    s += '<path d="M33 70C34 64 38 60 43 58.6L47 70Z" fill="' + col + '" opacity=".35"/>';
    s += '<path d="M40 55 50 66 60 55 56 54 50 60 44 54Z" fill="' + PAPER + '"/>';
    s += '<path d="M42 57.2 57 70" stroke="' + GOLD + '" stroke-width="2" opacity=".9"/><path d="M42 57.2 57 70" stroke="' + PAPER + '" stroke-width=".5" stroke-dasharray="1 1.4"/>';
    s += suit(st, GOLD, 45.5, 61.5, 9);
    // 頭與頭髮
    if (r === 12) s += '<path d="M38.5 44C37 52 39 56 41 58L59 58C61 56 63 52 61.5 44Z" fill="' + hair + '"/>';
    s += '<ellipse cx="50" cy="44" rx="8.6" ry="9.6" fill="' + skin + '"/>';
    if (r === 11) s += '<path d="M41.3 42C41.5 36 45 33.5 50 33.5S58.5 36 58.7 42C56 39.5 52 38.8 50 38.8S44 39.5 41.3 42Z" fill="' + hair + '"/>';
    if (r === 12) s += '<path d="M41.2 44C41 37 45 34 50 34S59 37 58.8 44C57 40 54 38.3 50 38.3S43 40 41.2 44Z" fill="' + hair + '"/>';
    if (r === 13) s += '<path d="M41.4 43C41.3 38 44.5 35 50 35S58.7 38 58.6 43C57 40.5 54 39.5 50 39.5S43 40.5 41.4 43Z" fill="' + hair + '"/><path d="M43 48.5C44 55 47 57 50 57S56 55 57 48.5C55 51 53 51.6 50 51.6S45 51 43 48.5Z" fill="' + hair + '"/>';
    s += '<path d="M46.3 44.2Q47.5 43.2 48.6 44.2M51.4 44.2Q52.5 43.2 53.7 44.2" stroke="#3A2A28" stroke-width=".8" fill="none" stroke-linecap="round"/>';
    s += '<path d="M48.4 48.6Q50 49.8 51.6 48.6" stroke="' + (r === 13 ? '#F3D7C6' : '#C94F63') + '" stroke-width=".8" fill="none" stroke-linecap="round"/>';
    s += '<circle cx="45.6" cy="47" r="1.3" fill="#F6A9B6" opacity=".55"/><circle cx="54.4" cy="47" r="1.3" fill="#F6A9B6" opacity=".55"/>';
    // 頭飾：J 羽毛軟帽、Q 愛心頭冠、K 王冠
    if (r === 11) {
      s += '<path d="M39.5 37.5C40 32 44.5 29.5 50 29.5S60 32 60.5 37.5C57 35.6 53.5 35 50 35S43 35.6 39.5 37.5Z" fill="' + col + '"/>';
      s += '<path d="M57 31C62 25 67.5 25.5 70 27.5 66.5 27.8 62.5 29.6 59.4 33Z" fill="' + GOLD + '"/><path d="M60 30.2 67.5 27.3" stroke="' + PAPER + '" stroke-width=".4"/>';
      s += '<circle cx="50" cy="31.8" r="1.4" fill="' + GOLD + '"/>';
    } else if (r === 12) {
      s += '<path d="M41 34.5 43.5 28.5 46.8 32.5 50 26.5 53.2 32.5 56.5 28.5 59 34.5Z" fill="' + GOLD + '"/>';
      s += '<path d="M41 34.5H59" stroke="' + GOLD + '" stroke-width="1.6"/>';
      s += heartAt(50, 31.2, 0.18, col);
      s += '<circle cx="43.5" cy="28.5" r=".9" fill="' + PAPER + '"/><circle cx="56.5" cy="28.5" r=".9" fill="' + PAPER + '"/>';
    } else {
      s += '<path d="M40 35.5 40.6 26.5 45.2 31 50 24.5 54.8 31 59.4 26.5 60 35.5Z" fill="' + GOLD + '" stroke="#8A6524" stroke-width=".5"/>';
      s += '<path d="M40 35.5H60V37.4H40Z" fill="' + col + '"/>';
      s += '<circle cx="40.6" cy="26.3" r="1.1" fill="' + GOLD + '"/><circle cx="59.4" cy="26.3" r="1.1" fill="' + GOLD + '"/><circle cx="50" cy="24.2" r="1.2" fill="' + GOLD + '"/>';
      s += suit(st, col, 47.6, 29, 4.8);
    }
    return s;
  }

  // ───────── 鬼牌：黑白兔子小丑（原創）─────────
  // variant 'R'：粉紅點綴；'B'：銀黑點綴。兩張完全等價，只是配色不同
  function rabbitArt(v, cx, cy, k) {
    var acc = v === 'R' ? '#E8436B' : '#2A2533', acc2 = v === 'R' ? '#FF9EB5' : '#9C98A8', s = '';
    s += '<g transform="translate(' + r2(cx) + ' ' + r2(cy) + ') scale(' + r2(k) + ')">';
    // 耳朵（一黑一白，右耳折下）
    s += '<path d="M-14 -22C-19 -42 -17 -60 -10 -62 -3 -63 -1 -44 -4 -22Z" fill="#1E1A24"/>';
    s += '<path d="M-12.4 -25C-15.5 -41 -14 -55 -10.2 -56.5 -6.5 -57.5 -5.2 -42 -6.6 -25Z" fill="' + acc2 + '" opacity=".75"/>';
    s += '<path d="M4 -22C6 -40 12 -52 19 -50 25 -48 22 -38 14 -32 11 -29 9 -25 9.5 -21Z" fill="#FFFFFF" stroke="#1E1A24" stroke-width="1.4"/>';
    s += '<path d="M7.5 -24C9.5 -36 13.5 -45 18 -44.2 21.5 -43.4 19 -37.5 13.6 -33 11 -30.5 9.8 -27 10 -24Z" fill="' + acc2 + '" opacity=".75"/>';
    // 小丑帽（雙角帽，左黑右白，鈴鐺）
    s += '<path d="M-24 -18C-30 -30 -36 -30 -40 -27 -32 -26 -28 -21 -25 -12Z" fill="#1E1A24"/>';
    s += '<path d="M24 -18C30 -30 36 -30 40 -27 32 -26 28 -21 25 -12Z" fill="#FFFFFF" stroke="#1E1A24" stroke-width="1.2"/>';
    s += '<circle cx="-40.5" cy="-27" r="3.2" fill="' + acc + '" stroke="#1E1A24" stroke-width=".8"/><circle cx="40.5" cy="-27" r="3.2" fill="' + acc + '" stroke="#1E1A24" stroke-width=".8"/>';
    // 頭（左半黑、右半白）
    s += '<path d="M0 -24C-15 -24 -26 -13 -26 0 -26 13 -15 22 0 22Z" fill="#1E1A24"/>';
    s += '<path d="M0 -24C15 -24 26 -13 26 0 26 13 15 22 0 22Z" fill="#FFFFFF" stroke="#1E1A24" stroke-width="1.4"/>';
    // 眼睛：黑半邊白眼＋菱形妝；白半邊黑眼＋星形淚痣
    s += '<ellipse cx="-10" cy="-3" rx="4.6" ry="5.4" fill="#FFFFFF"/><circle cx="-9.2" cy="-2.2" r="2.4" fill="#1E1A24"/><circle cx="-8.4" cy="-3.2" r=".9" fill="#FFFFFF"/>';
    s += '<path d="M-10 -14.5-7.6 -10.6-10 -6.8-12.4 -10.6Z" fill="' + acc + '"/>';
    s += '<ellipse cx="10" cy="-3" rx="4.6" ry="5.4" fill="#1E1A24"/><circle cx="10.8" cy="-4" r="1.3" fill="#FFFFFF"/>';
    s += '<path d="M11 6.5 11.8 8.4 13.8 8.6 12.3 9.9 12.8 11.9 11 10.8 9.2 11.9 9.7 9.9 8.2 8.6 10.2 8.4Z" fill="' + acc + '"/>';
    // 鼻子、嘴（大大的小丑笑）
    s += '<circle cx="0" cy="5" r="3.4" fill="' + acc + '" stroke="#1E1A24" stroke-width=".8"/><circle cx="-1" cy="3.9" r="1" fill="#FFFFFF" opacity=".7"/>';
    s += '<path d="M-9 10C-5 16 5 16 9 10" stroke="' + acc + '" stroke-width="2.2" fill="none" stroke-linecap="round"/>';
    s += '<path d="M-9 10C-5 16 5 16 9 10" stroke="#1E1A24" stroke-width=".6" fill="none" stroke-linecap="round"/>';
    // 荷葉領
    s += '<g stroke="#1E1A24" stroke-width="1.1">';
    for (var i = -3; i <= 3; i++) s += '<path d="M' + (i * 9.5 - 5) + ' 22Q' + (i * 9.5) + ' 33 ' + (i * 9.5 + 5) + ' 22Z" fill="' + (i % 2 ? '#FFFFFF' : '#1E1A24') + '"/>';
    s += '</g>';
    s += '<circle cx="0" cy="25" r="3" fill="' + acc + '" stroke="#1E1A24" stroke-width=".8"/>';
    s += '</g>';
    return s;
  }
  function jokerFace(v) {
    var acc = v === 'R' ? '#E8436B' : '#2A2533', s = '';
    s += '<rect x="14" y="18" width="72" height="104" rx="6" fill="' + (v === 'R' ? '#FFF1F4' : '#F2F1F5') + '"/>';
    // 黑白菱格底紋
    s += '<g opacity=".14">';
    for (var y = 0; y < 8; y++) for (var x = 0; x < 6; x++) if ((x + y) % 2 === 0) s += '<path d="M' + (14 + x * 12 + 6) + ' ' + (18 + y * 13) + 'l6 6.5-6 6.5-6-6.5Z" fill="#1E1A24"/>';
    s += '</g>';
    s += '<rect x="14" y="18" width="72" height="104" rx="6" fill="none" stroke="' + acc + '" stroke-width="1.2"/>';
    s += rabbitArt(v, 50, 76, 0.86);
    s += '<g font-family="\'Playfair Display\',Georgia,serif" font-weight="700" font-size="8.5" fill="' + acc + '" text-anchor="middle">';
    var L = 'JOKER'.split('');
    L.forEach(function (ch, i) { s += '<text x="8" y="' + (16 + i * 8.6) + '">' + ch + '</text>'; s += '<text x="8" y="' + (16 + i * 8.6) + '" transform="rotate(180 50 70)">' + ch + '</text>'; });
    s += '</g>';
    return svg(frame(s), null, 'hp-svg hp-face-svg');
  }
  function rabbit(v) { return svg(rabbitArt(v || 'B', 60, 72, 1.15), '0 0 120 120', 'hp-svg hp-rabbit-svg'); }

  // ───────── 心跳失序的特殊牌（原創；不參與數字配對）─────────
  var SP = {
    beat: { zh: '心跳共鳴', en: 'RESONANCE', c: '#FF4F8B', draw: function () { return heartAt(50, 66, 1.5, '#FF4F8B') + '<path d="M26 66H38L42 58 47 76 52 54 56 66H74" stroke="#fff" stroke-width="2.2" fill="none" stroke-linejoin="round"/>'; } },
    mirror: { zh: '鏡像心臟', en: 'MIRROR', c: '#7A6CF0', draw: function () { return heartAt(40, 66, 1.05, '#7A6CF0') + '<g transform="translate(100 0) scale(-1 1)">' + heartAt(40, 66, 1.05, '#7A6CF0', 0.35) + '</g><path d="M50 40V92" stroke="#7A6CF0" stroke-width="1" stroke-dasharray="2 2"/><path d="M33 98H67M33 98l5-4M67 98l-5 4" stroke="#7A6CF0" stroke-width="1.6" fill="none" stroke-linecap="round"/>'; } },
    fake: { zh: '虛假心跳', en: 'FAKE', c: '#6B6F86', draw: function () { return heartAt(50, 66, 1.4, 'none') + '<path transform="translate(36 52) scale(1.4)" d="' + SUIT_D.H + '" fill="none" stroke="#6B6F86" stroke-width="1.3" stroke-dasharray="2 1.6"/><path d="M36 52 64 80M64 52 36 80" stroke="#E8436B" stroke-width="2.4" stroke-linecap="round"/>'; } },
    warp: { zh: '時間錯位', en: 'WARP', c: '#1FA5A0', draw: function () { return '<circle cx="50" cy="66" r="17" fill="none" stroke="#1FA5A0" stroke-width="2"/><path d="M50 55V66L58 70" stroke="#1FA5A0" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M30 92 40 92M44 92 54 92M58 92 70 92" stroke="#1FA5A0" stroke-width="2" stroke-linecap="round"/><path d="M66 88l5 4-5 4" stroke="#1FA5A0" stroke-width="2" fill="none"/>'; } },
    pulse: { zh: '雙重脈搏', en: 'DOUBLE', c: '#F08A2C', draw: function () { return heartAt(42, 62, 0.95, '#F08A2C') + heartAt(58, 72, 0.95, '#F08A2C', 0.6); } },
    hush: { zh: '靜默時刻', en: 'HUSH', c: '#5E7FB8', draw: function () { return heartAt(50, 64, 1.3, '#5E7FB8') + '<path d="M37 86H63" stroke="#5E7FB8" stroke-width="2" stroke-linecap="round"/><path d="M64 46l8-8M68 50l8-4" stroke="#5E7FB8" stroke-width="1.6" stroke-linecap="round" opacity=".5"/><path d="M30 44 72 92" stroke="#5E7FB8" stroke-width="2.2" stroke-linecap="round"/>'; } }
  };
  function specialFace(code) {
    var d = SP[code] || SP.beat, s = '';
    s += '<rect x="10" y="12" width="80" height="116" rx="7" fill="' + d.c + '" opacity=".09"/>';
    s += '<rect x="10" y="12" width="80" height="116" rx="7" fill="none" stroke="' + d.c + '" stroke-width="1.1"/>';
    s += d.draw();
    s += '<text x="50" y="116" text-anchor="middle" font-family="\'Noto Sans TC\',sans-serif" font-weight="700" font-size="10" fill="' + d.c + '">' + d.zh + '</text>';
    s += '<text x="50" y="27" text-anchor="middle" font-family="\'Playfair Display\',Georgia,serif" font-weight="700" font-size="7" letter-spacing="1.5" fill="' + d.c + '">' + d.en + '</text>';
    return svg(frame(s), null, 'hp-svg hp-face-svg');
  }

  // ───────── 手掌（拍牌時疊在中央）─────────
  function hand(hue) {
    var h = (+hue || 0) % 360, c1 = 'hsl(' + h + ' 70% 86%)', c2 = 'hsl(' + h + ' 55% 58%)', s = '';
    s += '<path d="M30 92C20 84 14 70 16 60 17 55 22 54 25 58L31 67 30 28C30 23 37 22 38 28L40 56 41 18C41 12 49 12 49 18L50 55 52 21C52 15 60 15 60 21L60 58 63 30C63 25 70 25 70 30L69 70C69 86 60 98 46 98 39 98 34 96 30 92Z" fill="' + c1 + '" stroke="' + c2 + '" stroke-width="2.4" stroke-linejoin="round"/>';
    s += '<path d="M38 78C43 82 53 82 58 76" stroke="' + c2 + '" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".6"/>';
    return svg(s, '0 0 86 104', 'hp-svg hp-hand-svg');
  }

  // ───────── 圖示（線條，跟著文字顏色）─────────
  var IC = {
    back: '<path d="M15 5 8 12l7 7"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>', gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.9 1.9M16.6 16.6l1.9 1.9M5.5 18.5l1.9-1.9M16.6 7.4l1.9-1.9"/>',
    pause: '<path d="M8.5 5v14M15.5 5v14"/>', play: '<path d="M7 4.5v15L19 12Z"/>', heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.4 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>',
    users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19c.6-3.4 3-5.2 6-5.2s5.4 1.8 6 5.2"/><path d="M16 5.6a3 3 0 0 1 0 5.8M18 13.8c1.6.6 2.7 2.2 3 5.2"/>',
    robot: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4.5V8M9 13h.01M15 13h.01"/>', book: '<path d="M4 5.5C7 4 10 4 12 6c2-2 5-2 8-.5V19c-3-1.5-6-1.5-8 .5-2-2-5-2-8-.5Z"/><path d="M12 6v13.5"/>',
    trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0Z"/><path d="M7 6H4.5c0 3 1.2 4.5 3 4.8M17 6h2.5c0 3-1.2 4.5-3 4.8M12 14v3.5M8.5 20h7"/>', palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 1.8-1.2 1.2-2.2-.7-1.2 0-2.6 1.5-2.6h1.8A4 4 0 0 0 20.5 12 8.5 8.5 0 0 0 12 3.5Z"/><circle cx="8" cy="11" r="1"/><circle cx="11" cy="7.5" r="1"/><circle cx="15.5" cy="8.5" r="1"/>',
    copy: '<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M5 16V6a2 2 0 0 1 2-2h8"/>', bolt: '<path d="M13 3 5.5 13.5H11L10 21l8-11h-5.5Z"/>', duel: '<path d="M5 19 15 9M9 19l-4-4M19 5l-4 4M13 5h6v6"/>', team: '<circle cx="8" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.5"/><path d="M2.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M13.6 14.4c.9-.6 1.9-.9 2.9-.9 2.3 0 4.2 1.6 4.7 4.5"/>',
    brain: '<path d="M9 5a3 3 0 0 0-3 3 3 3 0 0 0-1.5 5.3A3 3 0 0 0 8 18a2.6 2.6 0 0 0 4 1V6a2.6 2.6 0 0 0-3-1ZM15 5a3 3 0 0 1 3 3 3 3 0 0 1 1.5 5.3A3 3 0 0 1 16 18a2.6 2.6 0 0 1-4 1"/>',
    chaos: '<path d="M4 12h3l2-5 3 10 2-7 1.5 2H20"/>', sliders: '<path d="M5 6h14M5 12h14M5 18h14"/><circle cx="9" cy="6" r="1.8"/><circle cx="15" cy="12" r="1.8"/><circle cx="8" cy="18" r="1.8"/>',
    sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4Z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>', mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4Z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
    smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.2c1.8 2 5.2 2 7 0M9 10h.01M15 10h.01"/>', replay: '<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5"/><path d="M4.5 4.5v4h4"/>', home: '<path d="M4 11 12 4.5l8 6.5M6.5 9.5V19h11V9.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', check: '<path d="M5 12.5 10 17l9-10"/>', ff: '<path d="M4 6v12l7.5-6ZM12.5 6v12L20 12Z"/>', info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8h.01"/>',
    lock: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>', globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.6 5.2 3.6 8.5s-1 6.1-3.6 8.5c-2.6-2.4-3.6-5.2-3.6-8.5S9.4 5.9 12 3.5Z"/>',
    chat: '<path d="M5 6.5h14v9H11l-4 3.5v-3.5H5Z"/>', star: '<path d="M12 3.8l2.5 5.2 5.6.7-4.1 3.9 1 5.6L12 16.5l-5 2.7 1-5.6-4.1-3.9 5.6-.7Z"/>'
  };
  function icon(name) { var d = IC[name]; return d ? '<svg class="hp-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>' : ''; }

  var API = { THEMES: THEMES, theme: theme, back: back, face: face, rabbit: rabbit, hand: hand, suit: function (s, c) { return svg(suit(s, c), '0 0 20 20'); }, icon: icon, SP: SP, RANK: RANK };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else G.HPArt = API;
})(typeof window !== 'undefined' ? window : this);
