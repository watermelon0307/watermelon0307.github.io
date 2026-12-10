/* 永夜圓桌 ETERNAL NIGHT · 卡面／卡背／星燈／圓桌／圖示（一般 script，載入後是 window.ENArt；不依賴其他檔案、不連網）
 *
 * 美術方向：黑金塔羅＋哥德式中世紀奇幻。金色細線雕版、立體斜切面（每個尖角一半亮一半暗）、放射光暈。
 * 全部是手寫 SVG 字串：只用漸層與 clipPath，不用任何 SVG filter；卡片用 viewBox 等比縮放，48px～300px 寬都清楚。
 * 每次回傳的 SVG 內部 id（漸層、裁切）都會換成獨一無二的前綴，同一頁放幾百張也不會互相干擾。
 *
 *   ENArt.THEMES                         [{ id, name, en, tag, price, dark, vars }]（vars＝介面根元素用的 CSS 變數）
 *                                        --en-text／--en-mute 在 bg、bg2、panel、panel2 上對比都 ≥ 4.5:1；
 *                                        gold、dawn、night、ok、fail 也可當文字色；gold2 是高光（淺色主題不保證文字對比）；
 *                                        額外的 --en-ink＝放在金色底上的文字色
 *   ENArt.theme(id)                      → 主題物件（未知 → night）
 *   ENArt.ROLES / ENArt.ROLE_IDS          九種身分 { code, name, faction:'dawn'|'night', en }
 *   ENArt.EVENTS                         { E01: '血色月蝕', …, E24: '最後曙光' }
 *   ENArt.identity(roleId, themeId)      身分牌正面（塔羅 3:5，viewBox 0 0 300 500；未知身分 → 牌背）
 *   ENArt.back(kind, themeId)            牌背：'identity'（3:5）｜'vote'｜'quest'｜'event'（5:7，viewBox 0 0 250 350）
 *   ENArt.vote(approve, themeId)         投票牌正面：true 贊成／false 反對
 *   ENArt.quest(success, themeId)        任務牌正面：true 成功／false 失敗
 *   ENArt.event(evt, themeId)            事件牌正面：evt = { code:'E01', name, text }（說明文字自動斷行、縮放）
 *   ENArt.lamp(state, index, themeId)    星燈（viewBox 0 0 120 120）：state 'idle'｜'current'｜'lit'｜'broken'，index 0–4
 *   ENArt.table(themeId)                 圓桌桌面（viewBox 0 0 1000 1000，圓形貼齊四邊，圓外透明）
 *   ENArt.SOCKETS                        桌面五個燈座的中心（0–1 比例）：[{ x, y, r }]
 *   ENArt.icon(name)                     24×24 線條圖示（currentColor、線寬 1.75、1em；未知 → ''）
 *   ENArt.ICONS                          全部圖示名稱
 *   ENArt.QUESTS                         五個任務地點名稱（星燈 index 0–4 的順序）
 *
 * 回傳的 HTML 根元素都是 width/height 100%：大小、陰影、3D 翻牌由外層負責。
 * 同一種牌在同一個主題下，牌背完全相同（沒有任何陣營、結果的線索）。
 */
(function () {
  'use strict';
  if (window.ENArt) return;

  var PI = Math.PI, TAU = PI * 2;
  var ZH = "'Noto Serif TC','Source Han Serif TC','Songti TC','STSong','PMingLiU','MingLiU',serif";
  var EN = "'Cinzel','Cormorant SC','Palatino Linotype',Palatino,'Book Antiqua','Times New Roman',serif";

  /* ───────── 小工具 ───────── */
  function r1(v) { return Math.round(v * 10) / 10; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;'; }); }
  function rng(seed) { var t = seed >>> 0; return function () { t = (t + 0x6D2B79F5) >>> 0; var x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
  function hx(h) { h = String(h).replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mix(a, b, t) { var x = hx(a), y = hx(b), o = '#', i, v; for (i = 0; i < 3; i++) { v = Math.round(x[i] + (y[i] - x[i]) * t); o += (v < 16 ? '0' : '') + v.toString(16); } return o; }
  function pt(r, a, cx, cy) { return r1((cx || 0) + r * Math.cos(a)) + ',' + r1((cy || 0) + r * Math.sin(a)); }

  /* ───────── SVG 字串 ───────── */
  function paint(f, s, w) { return ' fill="' + (f || 'none') + '"' + (s ? ' stroke="' + s + '" stroke-width="' + (w == null ? 1 : w) + '"' : ''); }
  function P(d, f, s, w, x) { return '<path d="' + d + '"' + paint(f, s, w) + (x || '') + '/>'; }
  function C(cx, cy, r, f, s, w, x) { return '<circle cx="' + r1(cx) + '" cy="' + r1(cy) + '" r="' + r1(r) + '"' + paint(f, s, w) + (x || '') + '/>'; }
  function E(cx, cy, rx, ry, f, s, w, x) { return '<ellipse cx="' + r1(cx) + '" cy="' + r1(cy) + '" rx="' + r1(rx) + '" ry="' + r1(ry) + '"' + paint(f, s, w) + (x || '') + '/>'; }
  function R(x, y, w, h, rx, f, s, sw, ex) { return '<rect x="' + r1(x) + '" y="' + r1(y) + '" width="' + r1(w) + '" height="' + r1(h) + '"' + (rx ? ' rx="' + rx + '"' : '') + paint(f, s, sw) + (ex || '') + '/>'; }
  function G(t, inner, x) { return '<g' + (t ? ' transform="' + t + '"' : '') + (x || '') + '>' + inner + '</g>'; }
  function O(v) { return ' opacity="' + v + '"'; }
  function tr(x, y, s, r) { return 'translate(' + r1(x) + ' ' + r1(y) + ')' + (s != null && s !== 1 ? ' scale(' + s + ')' : '') + (r ? ' rotate(' + r + ')' : ''); }
  function U(id) { return 'url(#§' + id + ')'; }
  function clip(id) { return ' clip-path="url(#§' + id + ')"'; }
  function stops(a) { var s = '', i; for (i = 0; i < a.length; i++) s += '<stop offset="' + a[i][0] + '" stop-color="' + a[i][1] + '"' + (a[i][2] != null ? ' stop-opacity="' + a[i][2] + '"' : '') + '/>'; return s; }
  function LG(id, x1, y1, x2, y2, st) { return '<linearGradient id="§' + id + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '">' + stops(st) + '</linearGradient>'; }
  function RG(id, cx, cy, r, st, user) { return '<radialGradient id="§' + id + '" cx="' + cx + '" cy="' + cy + '" r="' + r + '"' + (user ? ' gradientUnits="userSpaceOnUse"' : '') + '>' + stops(st) + '</radialGradient>'; }
  function CP(id, inner) { return '<clipPath id="§' + id + '">' + inner + '</clipPath>'; }

  // 每次輸出都換一組獨一無二的 id 前綴
  var UID = 0;
  function inst(tpl) { if (!tpl || tpl.indexOf('§') < 0) return tpl || ''; UID++; return tpl.split('§').join('ena' + UID.toString(36) + '_'); }
  var CACHE = {};
  function memo(key, fn) { var v = CACHE[key]; if (v == null) { try { v = fn(); } catch (e) { v = ''; } CACHE[key] = v; } return v; }

  // 文字寬度估計（em）：中文全形 1、Cinzel 大寫偏寬
  function emw(s, en) {
    var w = 0, i, c;
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      if (c > 0x2E7F) w += 1;
      else if (c === 32) w += en ? .34 : .3;
      else if (en) w += c >= 65 && c <= 90 ? (c === 77 || c === 87 ? .95 : c === 73 ? .4 : .74) : c >= 48 && c <= 57 ? .64 : .5;
      else w += c >= 48 && c <= 57 ? .56 : .6;
    }
    return w;
  }
  function fitFs(str, maxW, fsMax, en, ls) { var n = str.length, w = emw(str, en), sp = (n - 1) * (ls || 0); return r1(Math.max(4, Math.min(fsMax, (maxW - sp) / (w || 1)))); }
  // SVG 文字：o = { fs, fill, en, w, ls, anchor, op, stroke, sw, len }
  function T(x, y, str, o) {
    var ls = o.ls || 0, a = o.anchor || 'middle';
    var s = '<text x="' + r1(x + (a === 'middle' ? ls / 2 : 0)) + '" y="' + r1(y) + '" font-family="' + (o.en ? EN : ZH) + '" font-size="' + o.fs + '" font-weight="' + (o.w || 700) + '" text-anchor="' + a + '" fill="' + (o.fill || '#fff') + '"';
    if (ls) s += ' letter-spacing="' + ls + '"';
    if (o.stroke) s += ' stroke="' + o.stroke + '" stroke-width="' + (o.sw || 2) + '" stroke-linejoin="round" paint-order="stroke"';
    if (o.len) s += ' textLength="' + o.len + '" lengthAdjust="spacingAndGlyphs"';
    if (o.op != null) s += ' opacity="' + o.op + '"';
    return s + '>' + esc(str) + '</text>';
  }

  /* ───────── 形狀 ───────── */
  function star(n, R0, r, rot) { var d = '', i, a; for (i = 0; i < n * 2; i++) { a = -PI / 2 + (rot || 0) + i * PI / n; d += (i ? 'L' : 'M') + pt(i % 2 ? r : R0, a); } return d + 'Z'; }
  function poly(n, R0, rot) { var d = '', i; for (i = 0; i < n; i++) d += (i ? 'L' : 'M') + pt(R0, -PI / 2 + (rot || 0) + i * TAU / n); return d + 'Z'; }
  // 四芒星（內凹）
  function spk(R0, k) { var w = r1(R0 * (k || .2)), q = r1(R0); return 'M0,' + (-q) + 'Q' + w + ',' + (-w) + ' ' + q + ',0Q' + w + ',' + w + ' 0,' + q + 'Q' + (-w) + ',' + w + ' ' + (-q) + ',0Q' + (-w) + ',' + (-w) + ' 0,' + (-q) + 'Z'; }
  // 斜切面星：每個尖角一半亮一半暗（立體感）
  function fstar(n, R0, r, lt, dk, ln, lw, rot) {
    var a, d = PI / n, i, L = '', K = '';
    for (i = 0; i < n; i++) {
      a = -PI / 2 + (rot || 0) + i * 2 * d;
      L += 'M0,0L' + pt(r, a - d) + 'L' + pt(R0, a) + 'Z';
      K += 'M0,0L' + pt(R0, a) + 'L' + pt(r, a + d) + 'Z';
    }
    return P(L, lt) + P(K, dk) + (ln ? P(star(n, R0, r, rot), 'none', ln, lw || 1, ' stroke-linejoin="round"') : '');
  }
  // 放射細線（alt：每隔一條變短）
  function spokes(n, a, b, ph, alt, cx, cy) { var d = '', i, t, e; for (i = 0; i < n; i++) { t = (ph || 0) + i * TAU / n; e = alt && i % 2 ? a + (b - a) * alt : b; d += 'M' + pt(a, t, cx, cy) + 'L' + pt(e, t, cx, cy); } return d; }
  // 楔形光芒
  function wedges(n, a, b, w, ph, cx, cy) { var d = '', i, t; for (i = 0; i < n; i++) { t = (ph || 0) + i * TAU / n; d += 'M' + pt(a, t - w, cx, cy) + 'L' + pt(b, t, cx, cy) + 'L' + pt(a, t + w, cx, cy) + 'Z'; } return d; }
  // 新月：外圓半徑 R0，內弧 x 半徑 R0*k；開口朝 rot 方向（0＝朝右）
  function moon(R0, k, rot) {
    var a = rot || 0, t = pt(R0, a - PI / 2), b = pt(R0, a + PI / 2);
    return 'M' + t + 'A' + R0 + ',' + R0 + ' 0 1 0 ' + b + 'A' + r1(R0 * k) + ',' + R0 + ' ' + r1(a * 180 / PI) + ' 1 1 ' + t + 'Z';
  }
  // 月相：L＝亮面比例（0 新月 → 1 滿月），亮面在右
  function phase(R0, L) {
    if (L <= .02) return '';
    if (L >= .98) return 'M0,' + (-R0) + 'A' + R0 + ',' + R0 + ' 0 1,1 0,' + R0 + 'A' + R0 + ',' + R0 + ' 0 1,1 0,' + (-R0) + 'Z';
    var rx = r1(Math.max(.01, R0 * Math.abs(1 - 2 * L)));
    return 'M0,' + (-R0) + 'A' + R0 + ',' + R0 + ' 0 0,1 0,' + R0 + 'A' + rx + ',' + R0 + ' 0 0,' + (L < .5 ? 0 : 1) + ' 0,' + (-R0) + 'Z';
  }
  // 半圈光芒（地平線上方）
  function upRays(n, a, b, w) { var d = '', i, t; for (i = 0; i < n; i++) { t = PI + (i + .5) * PI / n; d += 'M' + pt(a, t - w) + 'L' + pt(b, t) + 'L' + pt(a, t + w) + 'Z'; } return d; }
  // 很多小圓點合成一條 path
  function dots(list) { var d = '', i, x, y, r; for (i = 0; i < list.length; i++) { x = list[i][0]; y = list[i][1]; r = list[i][2]; d += 'M' + r1(x - r) + ',' + r1(y) + 'a' + r + ',' + r + ' 0 1,0 ' + r1(r * 2) + ',0a' + r + ',' + r + ' 0 1,0 ' + r1(-r * 2) + ',0'; } return d; }
  function ring(cx, cy, r) { return 'M' + r1(cx - r) + ',' + r1(cy) + 'a' + r + ',' + r + ' 0 1,0 ' + r1(r * 2) + ',0a' + r + ',' + r + ' 0 1,0 ' + r1(-r * 2) + ',0'; }
  // 尖拱（哥德式窗）
  function arch(L, Rr, S, A, B) {
    var M = (L + Rr) / 2, w = (Rr - L) / 2, h = S - A;
    return 'M' + L + ',' + B + 'V' + S + 'C' + L + ',' + r1(S - h * .56) + ' ' + r1(M - w * .4) + ',' + r1(A + h * .2) + ' ' + M + ',' + A +
      'C' + r1(M + w * .4) + ',' + r1(A + h * .2) + ' ' + Rr + ',' + r1(S - h * .56) + ' ' + Rr + ',' + S + 'V' + B + 'Z';
  }
  function leaf(len, w) { return 'M0,0Q' + r1(len * .42) + ',' + r1(-w) + ' ' + r1(len) + ',0Q' + r1(len * .42) + ',' + r1(w) + ' 0,0Z'; }
  // 星空小點（固定種子，同一張牌每次都一樣）
  function starfield(seed, x0, y0, w, h, n, c) {
    var R0 = rng(seed), L = [], S = '', i, x, y;
    for (i = 0; i < n; i++) { x = x0 + R0() * w; y = y0 + R0() * h; L.push([x, y, r1(.45 + R0() * R0() * 1.3)]); }
    for (i = 0; i < 5; i++) { x = x0 + R0() * w; y = y0 + R0() * h; S += G(tr(x, y), P(spk(2.6 + R0() * 2.4, .2), c)); }
    return P(dots(L), c, null, 0, O(.75)) + G('', S, O(.85));
  }

  /* ───────── 主題 ───────── */
  var THEMES = [
    { id: 'night', name: '永夜王城', en: 'Eternal Citadel', tag: '預設', price: '免費', dark: true, vars: {
      '--en-bg': '#0B0911', '--en-bg2': '#15101F', '--en-panel': '#1B1528', '--en-panel2': '#251D36', '--en-gold': '#D8B26A', '--en-gold2': '#F2DEAA',
      '--en-text': '#EFE7D6', '--en-mute': '#ADA3BD', '--en-line': 'rgba(216,178,106,.26)', '--en-dawn': '#EBC46F', '--en-night': '#A88DEE',
      '--en-ok': '#7FD3A9', '--en-fail': '#F07490', '--en-table': '#2A1A11', '--en-glow': 'rgba(242,196,110,.42)', '--en-ink': '#1C1206' } },
    { id: 'silver', name: '銀白神殿', en: 'Silver Sanctum', tag: '聖潔', price: '¥6 / 3000 虹幣', dark: false, vars: {
      '--en-bg': '#E6E9F0', '--en-bg2': '#D8DCE7', '--en-panel': '#F8F9FC', '--en-panel2': '#EDEFF5', '--en-gold': '#765B23', '--en-gold2': '#B79554',
      '--en-text': '#1D2131', '--en-mute': '#525A6E', '--en-line': 'rgba(70,82,112,.22)', '--en-dawn': '#7E5917', '--en-night': '#6148B0',
      '--en-ok': '#1E6C4C', '--en-fail': '#AD314C', '--en-table': '#D9DDE6', '--en-glow': 'rgba(150,172,228,.45)', '--en-ink': '#FFFFFF' } },
    { id: 'rose', name: '薔薇夜宴', en: 'Rose Soirée', tag: '華麗', price: '¥12', dark: true, vars: {
      '--en-bg': '#13070C', '--en-bg2': '#200B14', '--en-panel': '#29101B', '--en-panel2': '#361625', '--en-gold': '#E7AE9C', '--en-gold2': '#F8D7C8',
      '--en-text': '#F7E7E3', '--en-mute': '#C9A6AD', '--en-line': 'rgba(231,174,156,.28)', '--en-dawn': '#F2C37C', '--en-night': '#C291F2',
      '--en-ok': '#86D4AE', '--en-fail': '#FF7D96', '--en-table': '#3A121C', '--en-glow': 'rgba(244,140,150,.4)', '--en-ink': '#2A0E14' } },
    { id: 'rabbit', name: '白兔茶會', en: 'White Rabbit Tea', tag: '童話', price: '¥12', dark: false, vars: {
      '--en-bg': '#F3EDE5', '--en-bg2': '#EAE0EE', '--en-panel': '#FFFCF7', '--en-panel2': '#F6EFF5', '--en-gold': '#825D1E', '--en-gold2': '#CFA35A',
      '--en-text': '#2D2137', '--en-mute': '#625369', '--en-line': 'rgba(120,90,140,.24)', '--en-dawn': '#865B0D', '--en-night': '#6A4BBB',
      '--en-ok': '#207151', '--en-fail': '#B33453', '--en-table': '#EADCC8', '--en-glow': 'rgba(196,164,236,.45)', '--en-ink': '#FFFDF8' } },
    { id: 'abyss', name: '深海夢遊', en: 'Abyssal Dream', tag: '夢幻', price: '¥18', dark: true, vars: {
      '--en-bg': '#03111A', '--en-bg2': '#061E2C', '--en-panel': '#0A2433', '--en-panel2': '#0F3043', '--en-gold': '#D9C78F', '--en-gold2': '#F2EACB',
      '--en-text': '#E3F3F4', '--en-mute': '#97BAC3', '--en-line': 'rgba(110,220,215,.24)', '--en-dawn': '#F0D08A', '--en-night': '#A39AF4',
      '--en-ok': '#5EE2C2', '--en-fail': '#FF8199', '--en-table': '#0B2B37', '--en-glow': 'rgba(90,228,216,.38)', '--en-ink': '#06202A' } },
    { id: 'neon', name: '新霓市・秘密會議', en: 'Neon Conclave', tag: '賽博', price: '¥18', dark: true, vars: {
      '--en-bg': '#07060F', '--en-bg2': '#0E0B1F', '--en-panel': '#130F27', '--en-panel2': '#1B1637', '--en-gold': '#52E5FF', '--en-gold2': '#C2F7FF',
      '--en-text': '#EEEDFF', '--en-mute': '#A8A3CE', '--en-line': 'rgba(82,229,255,.26)', '--en-dawn': '#FFCB62', '--en-night': '#C27DFF',
      '--en-ok': '#52FFB8', '--en-fail': '#FF5E89', '--en-table': '#0D0B1C', '--en-glow': 'rgba(255,79,216,.36)', '--en-ink': '#05121A' } }
  ];
  var TMAP = {};
  THEMES.forEach(function (t) { TMAP[t.id] = t; });
  function tid(id) { return TMAP[id] ? id : 'night'; }
  function theme(id) { return TMAP[tid(id)]; }

  // 卡面美術用的調色盤（和介面變數分開）：card 卡底（邊→中→心）、win 窗內夜空、gold 金屬（暗→中→亮）
  var PAL = {
    night: { dark: 1, card: ['#06050A', '#120E1C', '#241B35'], win: ['#07060D', '#1D1631'], gold: ['#86632A', '#D8B26A', '#F9E8BC'], txt: '#F4E7C9', sub: '#C2AE88', lab: '#F3DDA4', pat: '#D8B26A', patA: .16, motif: 'star', pattern: 'lattice' },
    silver: { dark: 0, card: ['#C2C7D3', '#E4E7EE', '#FBFCFE'], win: ['#0C1323', '#29385A'], gold: ['#575E75', '#99A1B7', '#FFFFFF'], txt: '#1D2232', sub: '#525B71', lab: '#3F4760', pat: '#7E879E', patA: .3, motif: 'moon', pattern: 'rosette' },
    rose: { dark: 1, card: ['#0C0307', '#1E0912', '#39121F'], win: ['#0D0308', '#2C0E1B'], gold: ['#8A4B45', '#E3A694', '#FDE3D6'], txt: '#F9E5DE', sub: '#D0A096', lab: '#F7CDBF', pat: '#E3A694', patA: .15, motif: 'rose', pattern: 'trellis' },
    rabbit: { dark: 0, card: ['#DACBBA', '#F2EAE0', '#FFFDF9'], win: ['#1C1330', '#3B2B57'], gold: ['#84632B', '#C4A062', '#FFF6E0'], txt: '#2C2135', sub: '#685676', lab: '#6A4B22', pat: '#A98DCB', patA: .3, motif: 'diamond', pattern: 'checker' },
    abyss: { dark: 1, card: ['#02090E', '#061D28', '#0E3545'], win: ['#020A11', '#0B2E3E'], gold: ['#5D7D79', '#C4DCD2', '#F6FFFB'], txt: '#E5F6F4', sub: '#93BFC1', lab: '#D9F2EC', pat: '#6ED9D1', patA: .16, motif: 'bubble', pattern: 'scales' },
    neon: { dark: 1, card: ['#030208', '#0B091A', '#191339'], win: ['#04030B', '#170F38'], gold: ['#167387', '#4FE3FF', '#D6FCFF'], txt: '#EFF1FF', sub: '#A3ABDD', lab: '#BDF6FF', pat: '#4FE3FF', patA: .15, motif: 'hex', pattern: 'grid', acc: '#FF4FD8' }
  };
  // 陣營色：晨曦＝金／象牙，永夜＝紫／銀（各主題微調）
  var FACB = {
    dawn: { glow: '#EDB458', hi: '#FFF8E2', line: '#F6DFA6', mid: '#DCAB55', deep: '#3E2A0D', m3: ['#FFF3CF', '#E0B05A', '#8A6020'], band: ['#FBEABF', '#DDAE57', '#9E7124'], bandTxt: '#2A1906', bandLn: '#FFF4D2', sym: 'sun' },
    night: { glow: '#7C5BDA', hi: '#F5F3FF', line: '#DAD5F6', mid: '#9C84E8', deep: '#1E1540', m3: ['#F1EEFF', '#A79BD8', '#4A3D84'], band: ['#8F73DC', '#5D41B8', '#33216E'], bandTxt: '#FFFFFF', bandLn: '#D9D0FF', sym: 'moon' }
  };
  var FACX = {
    rose: { dawn: { glow: '#F0A268' }, night: { glow: '#9B4FC4', mid: '#B289E6' } },
    abyss: { dawn: { glow: '#E6C070' }, night: { glow: '#5C67E0', mid: '#8E93EE', m3: ['#EEF0FF', '#9AA3DE', '#3E4790'] } },
    neon: { dawn: { glow: '#FFAE3C', line: '#FFE6A8' }, night: { glow: '#B04DFF', line: '#EBD9FF', mid: '#B57CFF' } },
    silver: { night: { glow: '#8C7CE8' } },
    rabbit: { dawn: { glow: '#F2B866' }, night: { glow: '#A177E6' } }
  };
  function fac(t, f) { var b = FACB[f], x = FACX[t] && FACX[t][f], o = {}, k; for (k in b) o[k] = b[k]; if (x) for (k in x) o[k] = x[k]; return o; }

  /* ───────── 身分 ───────── */
  var ROLES = {
    prophet: { code: 'A01', name: '星之預言者', faction: 'dawn', en: 'Star Seer' },
    keeper: { code: 'A02', name: '守燈人', faction: 'dawn', en: 'Lamp Warden' },
    knight: { code: 'A03', name: '白銀騎士', faction: 'dawn', en: 'Silver Knight' },
    herald: { code: 'A04', name: '黎明信使', faction: 'dawn', en: 'Herald of Dawn' },
    judge: { code: 'B01', name: '終幕裁決者', faction: 'night', en: 'Final Arbiter' },
    witch: { code: 'B02', name: '偽星魔女', faction: 'night', en: 'False-Star Witch' },
    sovereign: { code: 'B03', name: '無影君主', faction: 'night', en: 'Shadowless Sovereign' },
    ghost: { code: 'B04', name: '失序幽靈', faction: 'night', en: 'Wraith of Disorder' },
    apostle: { code: 'B05', name: '黑月使徒', faction: 'night', en: 'Black Moon Apostle' }
  };
  var ROLE_IDS = ['prophet', 'keeper', 'knight', 'herald', 'judge', 'witch', 'sovereign', 'ghost', 'apostle'];
  var EVENTS = {
    E01: '血色月蝕', E02: '沉默鐘聲', E03: '王冠易主', E04: '破碎契約', E05: '星辰逆行', E06: '迷霧降臨', E07: '黎明微光', E08: '虛假神諭',
    E09: '雙重王冠', E10: '時間裂縫', E11: '無聲契約', E12: '星燈共鳴', E13: '遺失的信件', E14: '黑月審判', E15: '命運迴廊', E16: '白銀誓言',
    E17: '月下獨白', E18: '星光指引', E19: '倒轉沙漏', E20: '圓桌裂痕', E21: '無眠之夜', E22: '王城密會', E23: '群星見證', E24: '最後曙光'
  };

  /* ───────── 共用：卡框 ───────── */
  // 主題小圖樣（卡角、牌背）
  function motif(mo, c, dk) {
    switch (mo) {
      case 'moon': return P(moon(4.6, .55, -.5), c);
      case 'rose': return C(0, 0, 4.4, dk, c, .9) + P('M0,-2.3C2,-2.3 2.6,.1 1,1.3C-.7,2.5 -2.8,1 -2.1,-.7C-1.6,-2 .1,-1.9 .5,-.8', 'none', c, .75);
      case 'diamond': return P('M0,-5.4L3.6,0L0,5.4L-3.6,0Z', c) + P('M0,-2.6L1.7,0L0,2.6L-1.7,0Z', dk);
      case 'bubble': return C(-1.7, 1.5, 2.6, 'none', c, .85) + C(2.4, -1.9, 1.8, 'none', c, .85) + C(2.9, 2.7, 1.05, c);
      case 'hex': return P(poly(6, 4.8, 0), 'none', c, .95) + C(0, 0, 1.5, c);
      default: return P(spk(5.6, .2), c);
    }
  }
  // 卡角：弧形缺角＋兩道捲草＋主題小圖樣（原點＝內框角）
  function corner(p) {
    var c = p.gold[1], dk = p.dark ? p.card[0] : p.card[2];
    return P('M0,16A16,16 0 0 0 16,0', 'none', c, 1.1) +
      P('M16,0.2C22,0.2 26.4,1.8 28.8,4.8C30.8,7.3 29.6,10.4 27,10.4C24.8,10.4 23.9,8 25.5,7', 'none', c, .9) +
      P('M0.2,16C0.2,22 1.8,26.4 4.8,28.8C7.3,30.8 10.4,29.6 10.4,27C10.4,24.8 8,23.9 7,25.5', 'none', c, .9) +
      P('M30,2H46M2,30V46', 'none', c, .75, O(.75)) + C(49, 2, 1.4, c) + C(2, 49, 1.4, c) +
      G('translate(6.8 6.8)', motif(p.motif, c, dk));
  }
  function cardDefs(p) {
    return RG('bg', '50%', '44%', '72%', [[0, p.card[2]], [.55, p.card[1]], [1, p.card[0]]]) +
      LG('gm', 0, 0, 1, 1, [[0, p.gold[2]], [.26, p.gold[1]], [.5, p.gold[0]], [.74, p.gold[1]], [1, p.gold[2]]]) +
      LG('nm', 0, 0, 0, 1, p.dark ? [[0, p.gold[2]], [.55, p.gold[1]], [1, mix(p.gold[1], p.gold[0], .45)]] : [[0, p.txt], [1, p.txt]]);
  }
  function body(W, H) { return R(0, 0, W, H, r1(W * .047), U('bg')); }
  function frameLines(W, H, p) {
    var k = corner(p);
    return R(7.5, 7.5, W - 15, H - 15, 8, 'none', U('gm'), 2.4) +
      R(13, 13, W - 26, H - 26, 5, 'none', p.gold[1], .8, O(.55)) +
      G('translate(13 13)', k) + G('translate(' + (W - 13) + ' 13) scale(-1 1)', k) +
      G('translate(13 ' + (H - 13) + ') scale(1 -1)', k) + G('translate(' + (W - 13) + ' ' + (H - 13) + ') scale(-1 -1)', k);
  }
  function cartouche(cx, cy, text, p, w) {
    var h = 9.5, a = cx - w / 2, b = cx + w / 2;
    var d = 'M' + a + ',' + cy + 'L' + (a + 9) + ',' + (cy - h) + 'H' + (b - 9) + 'L' + b + ',' + cy + 'L' + (b - 9) + ',' + (cy + h) + 'H' + (a + 9) + 'Z';
    return P(d, p.dark ? p.card[0] : p.card[2], p.gold[1], 1.1) + P('M' + (a - 16) + ',' + cy + 'H' + (a - 4) + 'M' + (b + 4) + ',' + cy + 'H' + (b + 16), 'none', p.gold[1], .8) +
      C(a - 19, cy, 1.5, p.gold[1]) + C(b + 19, cy, 1.5, p.gold[1]) +
      T(cx, cy + 4.7, text, { en: 1, fs: 13, w: 700, ls: 2.4, fill: p.lab });
  }
  function divider(cx, y, w, c) {
    return P('M' + (cx - w) + ',' + y + 'H' + (cx - 10) + 'M' + (cx + 10) + ',' + y + 'H' + (cx + w), 'none', c, .8) +
      P('M' + cx + ',' + (y - 4.6) + 'L' + (cx + 5.4) + ',' + y + 'L' + cx + ',' + (y + 4.6) + 'L' + (cx - 5.4) + ',' + y + 'Z', c) +
      C(cx - w - 3.4, y, 1.5, c) + C(cx + w + 3.4, y, 1.5, c);
  }
  function foot(cx, y, c) { return G(tr(cx, y), P(spk(5.4, .22), c) + P('M-28,0H-10M10,0H28', 'none', c, .7) + C(-31, 0, 1.3, c) + C(31, 0, 1.3, c)); }
  // 大字標題：深色主題用金色漸層＋下方暗影；淺色主題用深色字＋白色高光
  function title(cx, y, str, fs, ls, p) {
    return T(cx, y + (p.dark ? 1.8 : 1.2), str, { fs: fs, w: 900, ls: ls, fill: p.dark ? '#000' : '#fff', op: p.dark ? .55 : .8 }) +
      T(cx, y, str, { fs: fs, w: 900, ls: ls, fill: U('nm') });
  }
  function cardHtml(cls, W, H, defs, inner, p, label) {
    return '<div class="ena-card ' + cls + '" style="background:' + p.card[1] + '" role="img" aria-label="' + esc(label) + '">' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<defs>' + defs + '</defs><g stroke-linecap="round" stroke-linejoin="round">' + inner + '</g></svg></div>';
  }

  /* ───────── 身分插圖（原點＝窗心；範圍約 x ±90、y ±125） ───────── */
  function illDefs(q) {
    return LG('mt', 0, 0, 1, 0, [[0, q.m3[0]], [.45, q.m3[1]], [1, q.m3[2]]]) +
      LG('mv', 0, 0, 0, 1, [[0, q.m3[0]], [.5, q.m3[1]], [1, q.m3[2]]]) +
      RG('gl', '50%', '50%', '50%', [[0, q.glow, .78], [.45, q.glow, .26], [1, q.glow, 0]]) +
      RG('fl', '50%', '66%', '62%', [[0, '#FFFFFF'], [.32, '#FFF0C2'], [.68, '#F6B94E'], [1, '#D2702A']]) +
      RG('vd', '50%', '42%', '60%', [[0, '#1D1533'], [1, '#020105']]) +
      LG('sv', 0, 0, 1, 0, [[0, '#FBFCFF'], [.48, '#C3C9D9'], [1, '#666F88']]) +
      LG('sd', 0, 0, 1, 0, [[0, '#D9DEEA'], [.5, '#9AA3B8'], [1, '#4C546A']]);
  }
  var ILL = {
    // 星之預言者：星芒中的眼睛
    prophet: function (q) {
      var s = '', i, t, x, y, dx, dy, l, L = '';
      s += C(0, -10, 116, U('gl'));
      s += P(spokes(48, 62, 122, 0, .74, 0, -10), 'none', q.line, .6, O(.42));
      s += G('translate(0 -10) rotate(45)', fstar(4, 76, 13, q.m3[1], q.m3[2], q.line, .9));
      s += G('translate(0 -10) scale(.8 1)', fstar(4, 114, 19, q.m3[0], q.m3[1], q.line, 1.1));
      s += C(0, -10, 48, q.deep, q.line, 1.6) + C(0, -10, 42, 'none', q.line, .6, O(.6));
      var eye = 'M-42,-10Q0,-48 42,-10Q0,28 -42,-10Z';
      for (i = 0; i < 7; i++) { // 睫毛：沿上眼瞼的法線
        t = .2 + i * .1;
        x = (1 - t) * (1 - t) * -42 + t * t * 42; y = (1 - t) * (1 - t) * -10 + 2 * t * (1 - t) * -48 + t * t * -10;
        dx = 84; dy = 2 * (1 - t) * -38 + 2 * t * 38; l = Math.sqrt(dx * dx + dy * dy);
        L += 'M' + r1(x + dy / l * 3.5) + ',' + r1(y - dx / l * 3.5) + 'L' + r1(x + dy / l * 11) + ',' + r1(y - dx / l * 11);
      }
      s += P(L, 'none', q.line, 1.4);
      s += P(eye, q.hi, q.line, 1.8);
      s += G('', C(0, -10, 17, U('mv')) + C(0, -10, 17, 'none', q.deep, 1.2) + G('translate(0 -10)', P(spk(10.5, .2), '#120C1F')) + C(-5.5, -16, 3.2, '#fff', null, 0, O(.9)), clip('ey'));
      s += P(eye, 'none', q.line, 1.8);
      s += G(tr(-40, 88), P(star(5, 8, 3.4), q.line)) + G(tr(0, 128), P(star(5, 9, 3.8), q.hi)) + G(tr(40, 88), P(star(5, 8, 3.4), q.line));
      s += G(tr(-74, -92), P(spk(6, .2), q.hi)) + G(tr(76, -64), P(spk(4.5, .2), q.line)) + G(tr(-80, 34), P(spk(4, .2), q.line)) + G(tr(78, 40), P(spk(5.5, .2), q.hi));
      return s;
    },
    // 守燈人：哥德式提燈＋兩顆一模一樣的候選之星
    keeper: function (q) {
      var s = '', i, ch = '';
      s += C(0, -4, 104, U('gl'));
      s += P(spokes(24, 60, 104, PI / 24, .7, 0, -4), 'none', q.line, .7, O(.35));
      for (i = 0; i < 4; i++) ch += i % 2 ? E(0, -138 + i * 10, 2.6, 5.8, 'none', q.line, 1.6) : E(0, -138 + i * 10, 5, 3, 'none', q.line, 1.6);
      s += ch + C(0, -100, 6.5, 'none', q.line, 2.2);
      s += P('M0,-93L-28,-68L0,-68Z', q.m3[0]) + P('M0,-93L28,-68L0,-68Z', q.m3[1]) + P('M-28,-68L0,-93L28,-68Z', 'none', q.line, 1.3) + C(0, -94, 3.6, q.hi, q.line, 1);
      s += P('M-39,-68H39L33,-58H-33Z', q.deep, q.line, 1.3);
      s += P('M-33,-58L-27,44H27L33,-58Z', U('gw'), q.line, 2);
      s += G('translate(0 -6)', P('M0,-36C7.5,-23 12.5,-14 12.5,-4C12.5,6.5 6.5,13 0,13C-6.5,13 -12.5,6.5 -12.5,-4C-12.5,-14 -7.5,-23 0,-36Z', U('fl')) + P('M0,-16C3.4,-9 5.4,-5 5.4,-.4C5.4,4 3,7 0,7C-3,7 -5.4,4 -5.4,-.4C-5.4,-5 -3.4,-9 0,-16Z', '#FFFDF3'));
      s += P('M-11.5,-58L-9.2,44M11.5,-58L9.2,44M-32,-44H32M-28.4,30H28.4', 'none', q.line, 1.5);
      s += P('M-30,-30L-14,-6M-14,-30L-29,-6M30,-30L14,-6M14,-30L29,-6', 'none', q.line, .7, O(.45));
      s += P('M-36,44H36L30,56H-30Z', q.deep, q.line, 1.3) + P('M-10,56L0,72L10,56Z', q.mid, q.line, 1.1);
      s += P('M-50,-30Q-62,-34 -70,-36M50,-30Q62,-34 70,-36', 'none', q.line, .8, ' stroke-dasharray="2 3"' + O(.6));
      s += G(tr(-80, -38), P(spk(13, .2), q.hi) + C(0, 0, 2, q.glow)) + G(tr(80, -38), P(spk(13, .2), q.hi) + C(0, 0, 2, q.glow));
      s += G(tr(-66, -70), P(spk(4.5, .2), q.line)) + G(tr(66, -70), P(spk(4.5, .2), q.line)) + G(tr(-70, 70), P(spk(4, .2), q.line, null, 0, O(.7))) + G(tr(72, 64), P(spk(5, .2), q.line, null, 0, O(.7)));
      return s;
    },
    // 白銀騎士：銀劍與盾、月桂
    knight: function (q) {
      var s = '', i, lv = '', a, x, y;
      s += C(0, 0, 110, U('gl'));
      s += P(spokes(32, 70, 112, 0, .7), 'none', q.line, .6, O(.3));
      s += P('M0,-86L-7,-86L-7,100L0,128Z', '#F4F6FB') + P('M0,-86L7,-86L7,100L0,128Z', '#9DA6BC') + P('M-7,-86H7V100L0,128L-7,100Z', 'none', '#566078', .9) + P('M0,-82V96', 'none', '#6D768E', .7, O(.7));
      s += R(-4.6, -120, 9.2, 26, 2, q.deep, q.line, 1) + P('M-4.6,-114L4.6,-110M-4.6,-106L4.6,-102M-4.6,-98L4.6,-94', 'none', q.line, .8);
      s += P('M-48,-93Q-52,-85 -43,-84H43Q52,-85 48,-93Q40,-89 30,-90H-30Q-40,-89 -48,-93Z', U('mt'), q.deep, .8) + C(0, -88, 4.5, q.hi, q.deep, .8);
      s += C(0, -125, 6.5, U('mt'), q.deep, .8);
      var sh = 'M-58,-60Q0,-72 58,-60L58,-2C58,42 32,72 0,94C-32,72 -58,42 -58,-2Z';
      s += P(sh, U('sv'));
      s += P('M0,-66Q29,-66 58,-60L58,-2C58,42 32,72 0,94Z', '#000', null, 0, O(.16));
      s += P(sh, 'none', '#4C556C', 1.2) + G('scale(.86) translate(0 3)', P(sh, 'none', q.mid, 2.4));
      s += G('translate(0 6)', P(wedges(12, 17, 31, .13, PI / 12), q.mid) + C(0, 0, 15, U('mt'), q.deep, 1) + C(0, 0, 9.5, 'none', q.deep, .8, O(.6)));
      for (i = 0; i < 6; i++) { // 月桂：沿弧排列的葉子
        a = PI * (.62 + i * .055); x = -30 + 64 * Math.cos(a) + 34; y = 46 + 64 * Math.sin(a) + 10;
        lv += G(tr(x, y, 1, r1(a * 180 / PI + 70)), P(leaf(15, 5), q.mid, q.deep, .5)) + G(tr(x, y, 1, r1(a * 180 / PI + 130)), P(leaf(12, 4.2), q.m3[0], q.deep, .5));
      }
      s += G('', lv) + G('scale(-1 1)', lv);
      return s;
    },
    // 黎明信使：日出前的帶翼信函
    herald: function (q) {
      var s = '', i, w = '', cv = '', t, ax, ay, dx, dy, a, len, n = 9;
      s += C(0, 40, 120, U('gl'));
      s += G('translate(0 96)', P(upRays(13, 72, 150, .05), q.mid, null, 0, O(.4)) + P('M-66,0A66,66 0 0 1 66,0Z', U('sn')) + P('M-110,0H110', 'none', q.line, 1.2));
      // 左翼（右翼鏡像）：三層扇貝狀的羽毛（飛羽、次羽、覆羽），前緣是翼骨
      var qb = function (A, Cc, B, t) { return [(1 - t) * (1 - t) * A[0] + 2 * t * (1 - t) * Cc[0] + t * t * B[0], (1 - t) * (1 - t) * A[1] + 2 * t * (1 - t) * Cc[1] + t * t * B[1]]; };
      var tier = function (Sh, Tp, Bt, c1, c2, nf, bump, fill, line) {
        var d = 'M' + r1(Sh[0]) + ',' + r1(Sh[1]) + 'Q' + r1(c1[0]) + ',' + r1(c1[1]) + ' ' + r1(Tp[0]) + ',' + r1(Tp[1]), k, e0, e1, mx, my, dx, dy, l, fl = '', bo;
        for (k = 0; k < nf; k++) {
          e0 = qb(Tp, c2, Bt, k / nf); e1 = qb(Tp, c2, Bt, (k + 1) / nf);
          dx = e1[0] - e0[0]; dy = e1[1] - e0[1]; l = Math.sqrt(dx * dx + dy * dy) || 1;
          mx = (e0[0] + e1[0]) / 2 - dy / l * bump; my = (e0[1] + e1[1]) / 2 + dx / l * bump;
          d += 'Q' + r1(mx) + ',' + r1(my) + ' ' + r1(e1[0]) + ',' + r1(e1[1]);
          if (k > 0) { bo = qb(Sh, c1, Tp, .15 + .8 * (1 - k / nf)); fl += 'M' + r1(e0[0]) + ',' + r1(e0[1]) + 'L' + r1(e0[0] + (bo[0] - e0[0]) * .62) + ',' + r1(e0[1] + (bo[1] - e0[1]) * .62); }
        }
        return P(d + 'Z', fill, line, .8) + P(fl, 'none', line, .7, O(.55));
      };
      w += tier([-22, -8], [-108, -90], [-34, 26], [-44, -80], [-114, -12], 9, 7, q.hi, q.deep);
      w += tier([-22, -8], [-86, -72], [-30, 14], [-40, -66], [-90, -14], 7, 6, q.m3[0], q.deep);
      w += tier([-22, -8], [-62, -56], [-26, 2], [-34, -50], [-64, -16], 5, 5, q.mid, q.deep);
      var bone = 'M-22,-8Q-44,-80 -108,-90';
      w += P(bone, 'none', q.deep, 6.4) + P(bone, 'none', q.m3[0], 3.8) + P('M-27,-22Q-46,-76 -100,-87', 'none', '#FFFFFF', 1.1, O(.75)) + C(-108, -90, 3.2, q.m3[0], q.deep, .8);
      s += G('', w) + G('scale(-1 1)', w);
      s += R(-38, -24, 76, 50, 3, '#FFF9EA', q.deep, 1.2) + P('M-38,26L-8,2M38,26L8,2', 'none', '#C9A56A', 1) + P('M-38,-24L0,8L38,-24', '#F6E9C8', q.deep, 1.2);
      s += C(0, 6, 11, '#A93A26', '#6B1E12', 1.2) + G('translate(0 6)', P(wedges(8, 4.2, 8.6, .3, 0), '#F2C27A') + C(0, 0, 3.4, '#F2C27A'));
      s += G(tr(-84, 44), P(spk(5, .2), q.hi)) + G(tr(86, 30), P(spk(4, .2), q.line)) + G(tr(0, -112), P(spk(7, .2), q.hi)) + G(tr(-20, -122), P(spk(3, .2), q.line)) + G(tr(24, -104), P(spk(3.4, .2), q.line));
      return s;
    },
    // 終幕裁決者：闔上的帷幕前的天秤
    judge: function (q) {
      var s = '', i, L = '', K = '', x0, x1;
      for (i = 0; i < 6; i++) {
        x0 = -112 + i * 19; x1 = x0 + 19;
        var band = 'M' + x0 + ',-150Q' + (x0 + 4) + ',0 ' + (x0 - 2) + ',150H' + (x1 - 2) + 'Q' + (x1 + 4) + ',0 ' + x1 + ',-150Z';
        if (i % 2) K += band; else L += band;
      }
      s += G('', P(L, '#3A2470') + P(K, '#25184D')) + G('scale(-1 1)', P(L, '#3A2470') + P(K, '#25184D'));
      var ridge = '';
      for (i = 0; i < 6; i++) { x0 = -102 + i * 19; ridge += 'M' + x0 + ',-120Q' + (x0 + 4) + ',0 ' + (x0 - 1) + ',150'; }
      s += P(ridge, 'none', '#8F78D8', 1, O(.35)) + G('scale(-1 1)', P(ridge, 'none', '#8F78D8', 1, O(.35)));
      s += P('M0,-130V150', 'none', '#0D0820', 2.4);
      s += C(0, 10, 96, U('gl'), null, 0, O(.95));
      s += P('M-112,-150H112V-136Q84,-98 56,-136Q28,-98 0,-136Q-28,-98 -56,-136Q-84,-98 -112,-136Z', '#2E1C5E', q.line, .9);
      s += P('M-112,-128Q-84,-92 -56,-128Q-28,-92 0,-128Q28,-92 56,-128Q84,-92 112,-128', 'none', q.line, .8, O(.45));
      for (i = 1; i < 4; i++) { x0 = -112 + i * 56; s += P('M' + x0 + ',-136V-124', 'none', q.line, 1) + P('M' + (x0 - 3.4) + ',-124H' + (x0 + 3.4) + 'L' + x0 + ',-110Z', q.mid, q.line, .7); }
      s += R(-112, 116, 224, 34, 0, '#0E0920') + P('M-112,116H112', 'none', q.line, 1.2);
      s += R(-3.6, -74, 7.2, 172, 1.5, U('mt'), q.deep, .7);
      s += P('M-30,104H30L24,92H-24Z', U('mt'), q.deep, .8) + R(-40, 104, 80, 8, 2, U('mt'), q.deep, .8);
      s += G('translate(0 -92)', P(moon(10, .55, -PI / 2), q.hi, q.deep, .6));
      s += P('M-70,-70H70', 'none', q.line, 3.4) + P('M0,-81L7,-70L0,-59L-7,-70Z', q.hi, q.deep, .7) + C(-70, -70, 3, q.hi) + C(70, -70, 3, q.hi);
      s += P('M-70,-68L-90,6M-70,-68L-50,6M70,-68L50,6M70,-68L90,6', 'none', q.line, .9);
      s += P('M-96,6Q-70,32 -44,6Z', U('mt'), q.deep, .9) + P('M44,6Q70,32 96,6Z', U('mt'), q.deep, .9);
      s += C(-70, -1, 6, '#F4C969', '#8A5F1E', .8) + G('translate(70 -2)', P(moon(7, .5, -.4), q.hi, q.deep, .6));
      return s;
    },
    // 偽星魔女：裂開的手鏡與鏡中的假星
    witch: function (q) {
      var s = '', i, a, bd = '';
      s += C(0, -14, 110, U('gl'));
      s += P(spokes(40, 84, 118, 0, .6, 0, -14), 'none', q.line, .6, O(.3));
      s += P('M-7,58L-5,114Q0,124 5,114L7,58Z', U('mt'), q.deep, .9) + E(0, 76, 11, 6, U('mt'), q.deep, .9) + C(0, 120, 5, U('mt'), q.deep, .8);
      s += E(0, -16, 58, 78, 'none', q.deep, 9) + E(0, -16, 58, 78, 'none', U('mt'), 5.4) + E(0, -16, 53.5, 73.5, 'none', q.hi, .8, O(.7));
      for (i = 0; i < 20; i++) { a = i * TAU / 20; bd += 'M' + r1(66 * Math.cos(a) - 1.7) + ',' + r1(-16 + 86 * Math.sin(a)) + 'a1.7,1.7 0 1,0 3.4,0a1.7,1.7 0 1,0 -3.4,0'; }
      s += P(bd, q.line);
      s += E(0, -16, 52, 72, U('mg'));
      s += G('', G('translate(6 -12) rotate(8)', P(star(5, 34, 13.5), q.mid, null, 0, O(.42))) +
        G('translate(0 -18)', fstar(5, 34, 13.5, q.hi, q.line, q.deep, .8)) +
        P('M-38,-62L-20,-82M-30,-40L-4,-72', 'none', '#fff', 5, O(.12)) +
        P('M14,-38L34,-78M14,-38L46,-18M14,-38L-10,-86M14,-38L-30,10M14,-38L2,30M14,-38L50,-50', 'none', '#170F2E', 2.2) +
        P('M14,-38L22,-52L28,-60L34,-78M14,-38L30,-30L46,-18M14,-38L4,-58L-2,-70L-10,-86M14,-38L-4,-22L-18,-4L-30,10M14,-38L10,-14L2,30M14,-38L34,-44L50,-50', 'none', '#FFFFFF', .9, O(.85)), clip('mr'));
      s += G('translate(0 -106) rotate(14)', fstar(5, 17, 7, q.mid, q.deep, q.line, 1) + P('M-3,-15L1,-4L-2,4L2,14', 'none', '#fff', .9, O(.8)));
      s += G(tr(-80, -98), P(spk(5, .2), q.hi)) + G(tr(78, 52), P(spk(6, .2), q.line)) + G(tr(-76, 64), P(spk(3.6, .2), q.line));
      return s;
    },
    // 無影君主：懸在虛空之上的王冠
    sovereign: function (q) {
      var s = '';
      s += C(0, -30, 108, U('gl'));
      s += P(spokes(36, 74, 116, 0, .65, 0, -30), 'none', q.line, .6, O(.28));
      s += P('M-100,150C-94,80 -66,44 -32,32L0,56L32,32C66,44 94,80 100,150Z', U('ck'), q.line, 1.2);
      s += P('M-60,150C-58,110 -48,80 -30,60M60,150C58,110 48,80 30,60M-20,150C-18,120 -12,96 -6,80M20,150C18,120 12,96 6,80', 'none', q.mid, .9, O(.45));
      s += P('M-32,32L-70,-36L-44,-30L-24,8Z', q.deep, q.line, 1.1) + P('M32,32L70,-36L44,-30L24,8Z', q.deep, q.line, 1.1) + P('M-36,24L-62,-26L-44,-22Z', q.mid, null, 0, O(.35)) + P('M36,24L62,-26L44,-22Z', q.mid, null, 0, O(.35));
      s += E(0, -8, 29, 37, U('vd')) + E(0, -8, 29, 37, 'none', q.line, .9, ' stroke-dasharray="3 3.4"' + O(.75)) + E(0, -8, 23, 31, 'none', q.mid, .6, O(.3));
      s += P('M-40,-56L-44,-94L-30,-72L-20,-104L-10,-76L0,-118L10,-76L20,-104L30,-72L44,-94L40,-56Q0,-63 -40,-56Z', U('mt'), q.deep, 1);
      s += P('M-40,-56Q0,-63 40,-56L38,-44Q0,-51 -38,-44Z', U('mv'), q.deep, 1);
      s += C(-44, -96, 3.6, q.hi, q.deep, .6) + C(-20, -106, 3.6, q.hi, q.deep, .6) + C(0, -121, 4.4, q.hi, q.deep, .6) + C(20, -106, 3.6, q.hi, q.deep, .6) + C(44, -96, 3.6, q.hi, q.deep, .6);
      s += P('M-24,-55L-20,-50L-24,-45L-28,-50Z', '#7A5BD0') + P('M0,-58L5,-51L0,-44L-5,-51Z', '#5A3DB0', q.hi, .6) + P('M24,-55L28,-50L24,-45L20,-50Z', '#7A5BD0');
      s += C(0, 48, 10.5, '#050309', q.line, 1.6) + G('translate(-2 48)', P(moon(6.5, .55, PI), q.mid, null, 0, O(.8)));
      return s;
    },
    // 失序幽靈：碎裂的時鐘與空蕩的兜帽
    ghost: function (q) {
      var s = '', a0 = -.38, a1 = .42, cy = -34;
      s += C(0, -10, 116, U('gl'));
      var face = 'M0,' + cy + 'L' + pt(72, a1, 0, cy) + 'A72,72 0 1,1 ' + pt(72, a0, 0, cy) + 'Z';
      s += P(face, q.deep, q.line, 2.4);
      s += P('M0,' + cy + 'L' + pt(64, a1, 0, cy) + 'A64,64 0 1,1 ' + pt(64, a0, 0, cy) + 'Z', 'none', q.line, .7, O(.55));
      var tk = '', i, t;
      for (i = 0; i < 12; i++) { t = i * TAU / 12 - PI / 2; if (t > a0 - .05 && t < a1 + .05) continue; tk += 'M' + pt(i % 3 ? 58 : 52, t, 0, cy) + 'L' + pt(64, t, 0, cy); }
      s += P(tk, 'none', q.line, 2);
      s += G(tr(18, -12, 1, 14), P('M0,' + cy + 'L' + pt(72, a0, 0, cy) + 'A72,72 0 0,1 ' + pt(72, a1, 0, cy) + 'Z', q.deep, q.line, 2.2) + P('M' + pt(52, 0, 0, cy) + 'L' + pt(64, 0, 0, cy), 'none', q.line, 2));
      s += P('M0,' + cy + 'L-26,' + (cy - 20) + 'M0,' + cy + 'L-8,' + (cy + 24) + 'L8,' + (cy + 44), 'none', q.line, 3) + C(0, cy, 4, q.hi);
      s += P('M-50,' + (cy - 46) + 'L-30,' + (cy - 26) + 'L-36,' + (cy - 10) + 'L-14,' + (cy + 10) + 'L-20,' + (cy + 30), 'none', '#fff', 1, O(.6));
      s += G(tr(82, -70, 1, 30), P('M0,-6L5,4L-4,3Z', q.line, null, 0, O(.8))) + G(tr(92, -40, 1, -20), P('M0,-4L3,3L-3,2Z', q.line, null, 0, O(.6)));
      var hood = 'M0,-30C-34,-30 -50,0 -52,32C-54,64 -58,94 -70,122L-48,110L-38,128L-20,112L-4,130L12,112L30,128L42,110L68,122C56,94 52,64 50,32C48,0 34,-30 0,-30Z';
      s += P(hood, U('hd'), q.line, 1.3);
      s += P('M0,-16C-22,-16 -32,6 -30,30C-22,44 22,44 30,30C32,6 22,-16 0,-16Z', '#030208', q.mid, .8, O(.94));
      s += P('M-40,60C-34,80 -36,98 -46,112M38,60C32,82 34,100 42,110M0,48C2,72 -2,96 4,120', 'none', q.line, .8, O(.4));
      s += P('M-78,40C-92,30 -96,10 -84,0M80,30C96,22 98,0 86,-8M-70,96C-84,100 -94,92 -92,82', 'none', q.line, .9, O(.45));
      return s;
    },
    // 黑月使徒：黑色新月與聖杯
    apostle: function (q) {
      var s = '';
      s += C(0, -56, 96, U('gl'));
      s += P(spokes(36, 60, 100, 0, .6, 0, -56), 'none', q.line, .6, O(.32));
      s += G('translate(8 -58)', P(moon(46, .3, -.3), '#06040B', q.line, 1.8) + P(moon(41, .38, -.3), 'none', q.mid, .8, O(.45)));
      s += G('translate(8 -6)', P('M0,-9C3,-4 5,-1 5,2A5,5 0 0 1 -5,2C-5,-1 -3,-4 0,-9Z', q.mid, q.line, .6)) + G('translate(3 6) scale(.62)', P('M0,-9C3,-4 5,-1 5,2A5,5 0 0 1 -5,2C-5,-1 -3,-4 0,-9Z', q.mid, q.line, .6));
      s += P('M-48,14C-46,50 -25,68 0,68C25,68 46,50 48,14Z', U('mt'), q.deep, 1.2);
      s += P('M0,14C0,30 0,50 0,68C25,68 46,50 48,14Z', '#000', null, 0, O(.15));
      s += E(0, 14, 48, 8.5, U('mv'), q.deep, 1.2) + E(0, 15.5, 41, 5.6, '#2A0E4E') + E(-10, 14.5, 14, 1.8, '#8E6FE0', null, 0, O(.7));
      s += G('translate(0 42)', P(spk(9, .2), q.deep) + C(0, 0, 2.4, q.hi));
      s += R(-5, 67, 10, 28, 2, U('mt'), q.deep, 1) + E(0, 80, 12.5, 6.5, U('mt'), q.deep, 1);
      s += P('M-38,120C-32,104 -12,95 0,95C12,95 32,104 38,120Z', U('mt'), q.deep, 1.2) + E(0, 120, 38, 4.4, U('mv'), q.deep, 1);
      s += G(tr(-74, -110), P(spk(5, .2), q.hi)) + G(tr(78, -96), P(spk(6.5, .2), q.line)) + G(tr(-80, 30), P(spk(4, .2), q.line)) + G(tr(76, 52), P(spk(4.6, .2), q.hi));
      return s;
    }
  };
  // 個別插圖需要的額外漸層
  function illExtra(role, q, p) {
    switch (role) {
      case 'keeper': return RG('gw', '50%', '46%', '62%', [[0, '#FFF6D6', .95], [.4, q.glow, .75], [1, q.deep, .9]]);
      case 'herald': return RG('sn', '50%', '100%', '100%', [[0, '#FFFBEA'], [.45, '#FFE29A'], [1, q.glow]]);
      case 'witch': return LG('mg', 0, 0, 1, 1, [[0, '#6E5BB8'], [.45, '#2B2058'], [1, '#0D0820']]) + CP('mr', E(0, -16, 52, 72, '#000'));
      case 'sovereign': return LG('ck', 0, 0, 0, 1, [[0, '#2E2160'], [1, '#07050F']]);
      case 'ghost': return LG('hd', 0, 0, 0, 1, [[0, q.mid, .55], [.6, q.deep, .55], [1, q.deep, .05]]);
      case 'prophet': return CP('ey', P('M-42,-10Q0,-48 42,-10Q0,28 -42,-10Z', '#000'));
    }
    return '';
  }

  // 陣營帶（緞帶）
  function band(f, q, p, y) {
    var h = 13, s = '';
    s += P('M27,' + (y - h + 6) + 'H11L18.5,' + (y + 3) + 'L11,' + (y + h + 6) + 'H27Z', q.band[2], p.gold[0], .6) +
      P('M273,' + (y - h + 6) + 'H289L281.5,' + (y + 3) + 'L289,' + (y + h + 6) + 'H273Z', q.band[2], p.gold[0], .6);
    s += P('M27,' + (y + h) + 'L35,' + (y + h + 6) + 'V' + (y + h) + 'ZM273,' + (y + h) + 'L265,' + (y + h + 6) + 'V' + (y + h) + 'Z', mix(q.band[2], '#000000', .45));
    s += P('M27,' + (y - h) + 'Q150,' + (y - h - 5) + ' 273,' + (y - h) + 'V' + (y + h) + 'Q150,' + (y + h - 5) + ' 27,' + (y + h) + 'Z', U('bd'), p.gold[1], 1);
    s += P('M33,' + (y - h + 3.4) + 'Q150,' + (y - h - 1.6) + ' 267,' + (y - h + 3.4) + 'M33,' + (y + h - 3.4) + 'Q150,' + (y + h - 8.4) + ' 267,' + (y + h - 3.4), 'none', q.bandLn, .7, O(.7));
    var sym = f === 'dawn' ? P(wedges(8, 3.6, 7.4, .3, 0), q.bandTxt) + C(0, 0, 3, q.bandTxt) : P(moon(6.4, .55, -.4), q.bandTxt);
    s += G(tr(98, y - 2.4), sym) + G(tr(202, y - 2.4), sym);
    s += T(150, y + 3.4, f === 'dawn' ? '晨　曦' : '永　夜', { fs: 16, w: 900, ls: 3, fill: q.bandTxt });
    return s;
  }

  function identityHtml(role, t) {
    var p = PAL[t], M = ROLES[role], f = M.faction, q = fac(t, f);
    var W = 300, H = 500, L = 44, Rr = 256, S = 170, A = 58, B = 338, cx = 150;
    var win = arch(L, Rr, S, A, B);
    var defs = cardDefs(p) + illDefs(q) + illExtra(role, q, p) +
      LG('wb', 0, 0, 0, 1, [[0, p.win[1]], [1, p.win[0]]]) +
      LG('bd', 0, 0, 0, 1, [[0, q.band[0]], [.5, q.band[1]], [1, q.band[2]]]) +
      CP('wc', P(win, '#000'));
    var s = body(W, H) + frameLines(W, H, p);
    s += cartouche(cx, 33, M.code, p, 64);
    s += P(win, U('wb'));
    s += G('', starfield(hashStr(role), L, A, Rr - L, B - A, 46, q.line) + G('translate(150 198)', ILL[role](q, p)), clip('wc'));
    s += P(win, 'none', p.dark ? '#000' : p.gold[0], 5, O(p.dark ? .5 : .25)) + P(win, 'none', U('gm'), 2.8) + P(arch(L + 5.5, Rr - 5.5, S + 1, A + 8, B - 5.5), 'none', p.gold[1], .8, O(.6));
    s += R(L - 8, S - 2.4, 16, 4.8, 1.2, U('gm')) + R(Rr - 8, S - 2.4, 16, 4.8, 1.2, U('gm'));
    s += G(tr(cx, A - 7.5), P(spk(6.4, .22), p.gold[2])) + C(cx - 10, A - 4, 1.3, p.gold[1]) + C(cx + 10, A - 4, 1.3, p.gold[1]);
    s += band(f, q, p, 361);
    var n = M.name.length, fs = n >= 5 ? 35 : n === 4 ? 37 : 39, ls = n >= 5 ? 3 : n === 4 ? 7 : 13;
    s += title(cx, 422, M.name, fs, ls, p);
    s += divider(cx, 438, 70, p.gold[1]);
    var en = M.en.toUpperCase();
    s += T(cx, 459, en, { en: 1, fs: fitFs(en, 226, 12, 1, 2.2), w: 700, ls: 2.2, fill: p.sub });
    s += foot(cx, 476, p.gold[1]);
    return cardHtml('ena-r35 ena-id', W, H, defs, s, p, M.name + '（' + (f === 'dawn' ? '晨曦' : '永夜') + '）');
  }
  function hashStr(s) { var h = 2166136261, i; for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  /* ───────── 牌背 ───────── */
  // 主題底紋（畫在內框裡，外面用 clipPath 裁掉）
  function pattern(p, W, H) {
    var c = p.pat, a = p.patA, cx = W / 2, cy = H / 2, d = '', d2 = '', i, j, x, y, st, n;
    switch (p.pattern) {
      case 'rosette':
        for (i = 1; i < 22; i++) d += ring(cx, cy, i * 16);
        for (i = 0; i < 24; i++) d2 += 'M' + pt(20, i * TAU / 24, cx, cy) + 'L' + pt(H, i * TAU / 24, cx, cy);
        return P(d, 'none', c, .7, O(a)) + P(d2, 'none', c, .5, O(a * .7));
      case 'checker':
        st = 25; n = Math.ceil(H / st / 2) + 1;
        for (j = -n; j <= n; j++) for (i = -n; i <= n; i++) if (((i + j) % 2 + 2) % 2 === 0) { x = cx - st / 2 + i * st; y = cy - st / 2 + j * st; if (x + st > 0 && x < W && y + st > 0 && y < H) d += 'M' + r1(x) + ',' + r1(y) + 'h' + st + 'v' + st + 'h' + (-st) + 'Z'; }
        for (j = -10; j <= 10; j++) for (i = -6; i <= 6; i++) { x = cx + i * st; y = cy + j * st; if (x > 0 && x < W && y > 0 && y < H) d2 += 'M' + r1(x) + ',' + r1(y - 2.4) + 'l1.6,2.4l-1.6,2.4l-1.6,-2.4Z'; }
        return P(d, c, null, 0, O(a * .42)) + P(d2, c, null, 0, O(a * 1.4));
      case 'scales':
        st = 30;
        for (j = 0; j * 15 < H + 30; j++) for (i = -1; i * st < W + st; i++) { x = (j % 2 ? st / 2 : 0) + i * st; y = j * 15; d += 'M' + r1(x - 15) + ',' + y + 'A15,15 0 0 1 ' + r1(x + 15) + ',' + y; }
        return P(d, 'none', c, .8, O(a));
      case 'grid':
        for (x = cx % 20; x < W; x += 20) d += 'M' + r1(x) + ',0V' + H;
        for (y = cy % 20; y < H; y += 20) d += 'M0,' + r1(y) + 'H' + W;
        var R0 = rng(7), tr2 = '', nd = [];
        for (i = 0; i < 14; i++) {
          x = Math.round(R0() * W / 20) * 20 + cx % 20; y = Math.round(R0() * H / 20) * 20 + cy % 20;
          var l1 = (R0() < .5 ? -1 : 1) * 20 * (1 + Math.floor(R0() * 3)), l2 = (R0() < .5 ? -1 : 1) * 20 * (1 + Math.floor(R0() * 2));
          tr2 += 'M' + r1(x) + ',' + r1(y) + 'h' + l1 + 'v' + l2; nd.push([x, y, 1.8], [x + l1, y + l2, 1.8]);
          tr2 += 'M' + r1(W - x) + ',' + r1(H - y) + 'h' + (-l1) + 'v' + (-l2); nd.push([W - x, H - y, 1.8], [W - x - l1, H - y - l2, 1.8]);
        }
        return P(d, 'none', c, .5, O(a * .7)) + P(tr2, 'none', p.acc, .9, O(.42)) + P(dots(nd), p.acc, null, 0, O(.6));
      case 'trellis':
        st = 30; n = Math.ceil(H / st) + 2;
        for (i = -n; i <= n; i++) { d += 'M' + r1(cx + i * st - H) + ',' + r1(cy - H) + 'L' + r1(cx + i * st + H) + ',' + r1(cy + H) + 'M' + r1(cx + i * st + H) + ',' + r1(cy - H) + 'L' + r1(cx + i * st - H) + ',' + r1(cy + H); }
        var L2 = [];
        for (j = -n; j <= n; j++) for (i = -n; i <= n; i++) if ((i + j) % 2 === 0) { x = cx + i * st / 2; y = cy + j * st / 2; if (x > 0 && x < W && y > 0 && y < H) L2.push([x, y, 2.6]); }
        return P(d, 'none', c, .6, O(a)) + P(dots(L2), c, null, 0, O(a * 1.6));
      default:
        st = 26; n = Math.ceil(H / st) + 2;
        for (i = -n; i <= n; i++) { d += 'M' + r1(cx + i * st - H) + ',' + r1(cy - H) + 'L' + r1(cx + i * st + H) + ',' + r1(cy + H) + 'M' + r1(cx + i * st + H) + ',' + r1(cy - H) + 'L' + r1(cx + i * st - H) + ',' + r1(cy + H); }
        for (j = -n; j <= n; j++) for (i = -n; i <= n; i++) if ((i + j) % 2 === 0) { x = cx + i * st / 2; y = cy + j * st / 2; if (x > 0 && x < W && y > 0 && y < H) d2 += 'M' + r1(x) + ',' + r1(y - 2.2) + 'L' + r1(x + 1.5) + ',' + r1(y) + 'L' + r1(x) + ',' + r1(y + 2.2) + 'L' + r1(x - 1.5) + ',' + r1(y) + 'Z'; }
        return P(d, 'none', c, .55, O(a)) + P(d2, c, null, 0, O(a * 2));
    }
  }
  function backEmblem(kind, p, cx, cy) {
    var g = p.gold, s = '', i, a;
    var disc = function (r) { return C(cx, cy, r, U('md')) + C(cx, cy, r, 'none', U('gm'), 2.6) + C(cx, cy, r - 5.5, 'none', g[1], .7, O(.6)); };
    switch (kind) {
      case 'identity':
        s += C(cx, cy, 140, U('hl'));
        s += P(spokes(40, 106, 140, 0, .72, cx, cy), 'none', g[1], .8, O(.55));
        s += C(cx, cy, 100, 'none', U('gm'), 2.6) + P(spokes(72, 92, 98.5, 0, 0, cx, cy), 'none', g[1], .7, O(.7));
        s += disc(92);
        s += G(tr(cx, cy), P(poly(5, 64, 0), 'none', g[1], .7, O(.4)) + C(0, 0, 64, 'none', g[1], .5, O(.35)));
        for (i = 0; i < 5; i++) { a = -PI / 2 + i * TAU / 5; s += G(tr(cx + 64 * Math.cos(a), cy + 64 * Math.sin(a)), P(spk(9, .2), g[2]) + C(0, 0, 1.8, g[1])); }
        s += G(tr(cx, cy), P(wedges(16, 30, 46, .1, 0), g[1], null, 0, O(.8)) + C(0, 0, 30, U('gm')) + C(8, -6, 27.5, p.win[0]) + C(8, -6, 27.5, 'none', g[1], .6, O(.5)));
        break;
      case 'vote':
        s += C(cx, cy, 104, U('hl'));
        // 月桂葉直接算成絕對座標、合併成兩條 path（左右鏡像），元素少、縮小也清楚
        var la = '', lb = '', lf = function (x0, y0, len, w, deg, mir) {
          var t = deg * PI / 180, co = Math.cos(t), si = Math.sin(t), q = function (x, y) { var X = x0 + x * co - y * si, Y = y0 + x * si + y * co; return r1(mir ? cx * 2 - X : X) + ',' + r1(Y); };
          return 'M' + q(0, 0) + 'Q' + q(len * .42, -w) + ' ' + q(len, 0) + 'Q' + q(len * .42, w) + ' ' + q(0, 0) + 'Z';
        }, k;
        for (k = 0; k < 2; k++) for (i = 0; i < 9; i++) {
          a = PI * (.58 + i * .085);
          la += lf(cx + 82 * Math.cos(a), cy + 82 * Math.sin(a), 17, 5.4, a * 180 / PI + 95, k);
          lb += lf(cx + 82 * Math.cos(a), cy + 82 * Math.sin(a), 14, 4.6, a * 180 / PI + 150, k);
        }
        s += P(la, g[1], g[0], .5) + P(lb, g[2], g[0], .5, O(.85));
        s += disc(66);
        s += G(tr(cx, cy + 4), P('M-30,12L-34,-20L-18,-6L-8,-30L0,-8L8,-30L18,-6L34,-20L30,12Z', U('gm'), g[0], 1) + P('M-30,12H30V20H-30Z', U('gm'), g[0], 1) +
          C(-34, -22, 3, g[2]) + C(-8, -32, 3, g[2]) + C(8, -32, 3, g[2]) + C(34, -22, 3, g[2]) + C(0, -11, 3.6, p.win[0], g[2], .8) + C(0, 16, 2, p.win[0]));
        break;
      case 'quest':
        s += C(cx, cy, 110, U('hl'));
        s += G(tr(cx, cy), fstar(8, 92, 50, g[1], g[0], g[2], .8, PI / 8));
        s += disc(58);
        s += G(tr(cx, cy), P(spokes(16, 12, 40, 0, .6), 'none', g[1], .8, O(.6)) + fstar(4, 34, 7, g[2], g[1]) + C(0, 0, 5, '#FFF8E6'));
        for (i = 0; i < 5; i++) { a = -PI / 2 + i * TAU / 5; s += C(cx + 46 * Math.cos(a), cy + 46 * Math.sin(a), 2.4, g[2]); }
        break;
      default: // event：命運之輪＋八相月
        s += C(cx, cy, 110, U('hl'));
        s += C(cx, cy, 84, 'none', U('gm'), 2.4) + C(cx, cy, 76, 'none', g[1], .6, O(.6));
        for (i = 0; i < 8; i++) {
          a = -PI / 2 + i * TAU / 8;
          var mx = cx + 80 * Math.cos(a), my = cy + 80 * Math.sin(a);
          s += C(mx, my, 8.5, p.win[0], g[1], 1);
          s += G(tr(mx, my) + (i > 0 && i < 4 ? ' scale(-1 1)' : ''), P(phase(6.2, [1, .75, .5, .25, 0, .25, .5, .75][i]), g[2]));
        }
        s += disc(66);
        s += G(tr(cx, cy), fstar(8, 52, 9, g[2], g[1], null, 0, 0) + G('scale(.6)', fstar(8, 52, 9, g[1], g[0], null, 0, PI / 8)) + C(0, 0, 8, p.win[0], g[2], 1.2) + C(0, 0, 3, g[2]));
    }
    return s;
  }
  var BACK_LABEL = { identity: '身分', vote: '投票', quest: '任務', event: '事件' };
  function backHtml(kind, t) {
    var p = PAL[t], id = kind === 'identity', W = id ? 300 : 250, H = id ? 500 : 350, cx = W / 2, cy = id ? 250 : 166;
    var defs = cardDefs(p) + RG('md', '50%', '42%', '58%', [[0, p.win[1]], [1, p.win[0]]]) + RG('hl', '50%', '50%', '50%', [[0, p.gold[1], p.dark ? .3 : .42], [.6, p.gold[1], p.dark ? .08 : .12], [1, p.gold[1], 0]]) +
      CP('pc', R(13, 13, W - 26, H - 26, 5, '#000'));
    var s = body(W, H) + G('', pattern(p, W, H), clip('pc')) + frameLines(W, H, p);
    s += backEmblem(kind, p, cx, cy);
    if (id) {
      s += T(cx, 84, '永　夜　圓　桌', { fs: 16, w: 900, ls: 3, fill: p.lab });
      s += divider(cx, 100, 46, p.gold[1]);
      s += divider(cx, 404, 46, p.gold[1]);
      s += T(cx, 428, 'ETERNAL NIGHT', { en: 1, fs: 13, w: 700, ls: 4, fill: p.lab });
    } else {
      s += T(cx, 312, BACK_LABEL[kind].split('').join('　'), { fs: 16, w: 900, ls: 3, fill: p.lab });
      s += G(tr(cx, 38), P(spk(6, .22), p.gold[2])) + P('M' + (cx - 34) + ',38H' + (cx - 12) + 'M' + (cx + 12) + ',38H' + (cx + 34), 'none', p.gold[1], .8);
    }
    return cardHtml(id ? 'ena-r35 ena-back' : 'ena-r57 ena-back', W, H, defs, s, p, BACK_LABEL[kind] + '牌背面');
  }

  /* ───────── 投票／任務正面 ───────── */
  function medal(cx, cy, r, p) {
    return C(cx, cy, r, U('md')) + C(cx, cy, r, 'none', U('gm'), 2.6) + C(cx, cy, r - 6, 'none', p.gold[1], .7, O(.55)) + P(spokes(60, r - 6, r - 1.6, 0, 0, cx, cy), 'none', p.gold[1], .55, O(.55));
  }
  function frontDefs(p, q, glowCenter) {
    return cardDefs(p) + illDefs(q) + RG('md', '50%', '44%', '56%', [[0, p.win[1]], [1, p.win[0]]]) + CP('mc', C(125, 140, 77, '#000')) +
      RG('cw', '30%', '30%', '90%', [[0, '#FFFFFF'], [.5, '#FBEED2'], [1, '#C9A46E']]);
  }
  function candleArt(q) {
    var s = '';
    s += C(0, -20, 76, U('gl'));
    s += P(spokes(36, 30, 74, 0, .66, 0, -22), 'none', q.line, .7, O(.5));
    s += P('M-13,-4C-13,-8 -9,-10 -6,-8C-4,-6 -2,-9 0,-8C3,-7 5,-10 8,-8C11,-6 13,-7 13,-4V48H-13Z', U('cw'), '#8C6A38', .8);
    s += P('M-13,-4C-13.5,4 -11.5,11 -9.8,13C-8,11 -8.4,4 -8,-2Z', '#FFFDF6', null, 0, O(.9)) + P('M8,-6C8,2 9.4,8 10.6,9.6C12,8 12.4,2 12,-4Z', '#FFFDF6', null, 0, O(.75));
    s += P('M0,-8V-15', 'none', '#2A1D10', 1.8);
    s += G('translate(0 -16)', P('M0,-44C8.5,-29 14,-18 14,-8C14,3 7.5,10 0,10C-7.5,10 -14,3 -14,-8C-14,-18 -8.5,-29 0,-44Z', U('fl')) + P('M0,-22C3.6,-14 6,-9.4 6,-4.4C6,.4 3.4,3.6 0,3.6C-3.4,3.6 -6,.4 -6,-4.4C-6,-9.4 -3.6,-14 0,-22Z', '#FFFEF6'));
    s += P('M-38,46H38Q35,57 0,59Q-35,57 -38,46Z', U('mt'), q.deep, .9) + E(0, 46, 38, 5.4, U('mv'), q.deep, .8) + C(45, 50, 7, 'none', U('mt'), 3);
    return s;
  }
  function swordsArt(q) {
    var one = P('M0,-74L6.5,-62V36H-6.5V-62Z', U('sv')) + P('M0,-74L6.5,-62V36H0Z', '#000', null, 0, O(.18)) + P('M0,-74L6.5,-62V36H-6.5V-62Z', 'none', '#3C445A', .8) + P('M0,-66V32', 'none', '#7A8296', .7) +
      P('M-25,35Q-27,42 -20,43H20Q27,42 25,35Q14,38.5 0,37.5Q-14,38.5 -25,35Z', U('mt'), q.deep, .8) + R(-3.6, 43, 7.2, 19, 2, q.deep, q.line, .7) + C(0, 66, 5.2, U('mt'), q.deep, .8);
    return C(0, 0, 74, U('gl')) + G('translate(0 -30)', P(moon(30, .55, -PI / 2), '#06040B', q.line, 1.2)) + G('translate(0 4) rotate(-40)', one) + G('translate(0 4) rotate(40)', one) +
      G(tr(-50, -44), P(spk(5, .2), q.hi)) + G(tr(52, -48), P(spk(4, .2), q.line)) + G(tr(-44, 52), P(spk(3.6, .2), q.line));
  }
  function successArt(q) {
    return C(0, 0, 78, U('gl')) + P(spokes(48, 28, 80, 0, .62), 'none', q.line, .7, O(.55)) +
      G('rotate(22.5)', fstar(8, 46, 18, q.m3[1], q.m3[2], null, 0)) + fstar(8, 70, 21, q.hi, q.m3[1], q.line, .9) + C(0, 0, 11, '#FFFFFF') + C(0, 0, 15, 'none', '#FFF6D6', 1.4, O(.7)) +
      G(tr(-52, -50), P(spk(6, .2), q.hi)) + G(tr(54, 44), P(spk(5, .2), q.hi)) + G(tr(50, -54), P(spk(3.6, .2), q.line));
  }
  function failArt(q) {
    var s = C(0, 0, 80, U('gl')) + C(0, -4, 56, U('vd')) + C(0, -4, 56, 'none', q.line, 1.2, O(.75)) + G('translate(0 -4)', P(moon(56, .8, PI * .8), q.mid, null, 0, O(.32)));
    var st = G('translate(0 4)', fstar(5, 44, 18, q.m3[0], q.m3[1], q.deep, .9)), i;
    var pc = [['fa', 'translate(-6 3) rotate(-7)'], ['fb', 'translate(5 -5) rotate(6)'], ['fc', 'translate(5 8) rotate(10)']];
    for (i = 0; i < 3; i++) s += G(pc[i][1], G('', st, clip(pc[i][0])));
    s += G('translate(-14 58) rotate(20)', P('M0,-5L4,3L-3,2Z', q.m3[1])) + G('translate(16 64) rotate(-30)', P('M0,-4L3,2L-3,3Z', q.m3[0])) + G('translate(2 72)', P('M0,-3L2,2L-2,1Z', q.m3[1], null, 0, O(.7)));
    s += P('M-62,-34L-54,-30M60,26L68,32M-58,40L-66,46M62,-42L54,-36', 'none', q.line, 1.2, O(.6));
    return s;
  }
  var CRACK1 = '4,-50 -2,-30 5,-16 -4,2 -12,18 -6,30 -30,56', CRACK2 = '-4,2 12,-2 22,8 36,4 60,12';
  function failDefs() {
    return CP('fa', P('M-70,-70L4,-70L' + CRACK1.replace(/ /g, 'L') + 'L-30,70L-70,70Z', '#000')) +
      CP('fb', P('M4,-70L70,-70L70,12L60,12L36,4L22,8L12,-2L-4,2L5,-16L-2,-30L4,-50Z', '#000')) +
      CP('fc', P('M-4,2L12,-2L22,8L36,4L60,12L70,12L70,70L-30,70L-30,56L-6,30L-12,18Z', '#000'));
  }
  function voteHtml(ok, t) {
    var p = PAL[t], q = fac(t, ok ? 'dawn' : 'night'), W = 250, H = 350, cx = 125, cy = 140;
    var s = body(W, H) + frameLines(W, H, p);
    s += C(cx, cy, 104, U('gl'), null, 0, O(.55)) + medal(cx, cy, 84, p);
    s += G('', G(tr(cx, cy + 8), ok ? candleArt(q) : swordsArt(q)), clip('mc'));
    s += title(cx, 270, ok ? '贊成' : '反對', 46, 12, p);
    s += divider(cx, 284, 52, p.gold[1]);
    s += T(cx, 304, ok ? 'APPROVE' : 'REJECT', { en: 1, fs: 12, w: 700, ls: 4.4, fill: p.sub });
    s += foot(cx, 324, p.gold[1]);
    return cardHtml('ena-r57 ena-vote', W, H, frontDefs(p, q), s, p, ok ? '贊成' : '反對');
  }
  function questHtml(ok, t) {
    var p = PAL[t], q = fac(t, ok ? 'dawn' : 'night'), W = 250, H = 350, cx = 125, cy = 140;
    var s = body(W, H) + frameLines(W, H, p);
    s += C(cx, cy, 104, U('gl'), null, 0, O(.55)) + G(tr(cx, cy), fstar(8, 104, 70, p.gold[1], p.gold[0], null, 0, PI / 8), O(.55)) + medal(cx, cy, 84, p);
    s += G('', G(tr(cx, cy), ok ? successArt(q) : failArt(q)), clip('mc'));
    s += title(cx, 270, ok ? '成功' : '失敗', 46, 12, p);
    s += divider(cx, 284, 52, p.gold[1]);
    s += T(cx, 304, ok ? 'SUCCESS' : 'FAILURE', { en: 1, fs: 12, w: 700, ls: 4.4, fill: p.sub });
    s += foot(cx, 324, p.gold[1]);
    return cardHtml('ena-r57 ena-quest', W, H, frontDefs(p, q) + (ok ? '' : failDefs()), s, p, ok ? '任務成功' : '任務失敗');
  }

  /* ───────── 事件牌 ───────── */
  // 圖騰（原點＝圓章中心，半徑約 44）：c 線條、h 亮色、k 暗色、a 強調色
  var GLYPH = {
    E01: function (c, h, k) { // 血色月蝕
      return P(spokes(24, 38, 47, 0, .55), 'none', c, 1, O(.7)) + C(0, 0, 32, '#9A2235', c, 1.6) + C(9, -6, 28, k) + C(9, -6, 28, 'none', '#E46F7E', .8, O(.6)) +
        G('translate(-24 22)', P('M0,-6C2.4,-2 4,0 4,2.2A4,4 0 0 1 -4,2.2C-4,0 -2.4,-2 0,-6Z', '#C8344A'));
    },
    E02: function (c, h, k) { // 沉默鐘聲
      return P('M-24,16C-24,-6 -19,-26 0,-28C19,-26 24,-6 24,16L30,24H-30Z', h, k, 1.2) + P('M0,-28V-36M-5,-36H5', 'none', c, 2) + C(0, 29, 4.6, c) +
        P('M-36,-8A12,12 0 0 0 -36,12M-42,-14A20,20 0 0 0 -42,18M36,-8A12,12 0 0 1 36,12M42,-14A20,20 0 0 1 42,18', 'none', c, 1.4, ' stroke-dasharray="2 3"' + O(.55)) +
        P('M-34,-34L34,36', 'none', k, 6) + P('M-34,-34L34,36', 'none', c, 2.6);
    },
    E03: function (c, h, k) { // 王冠易主
      return P('M-22,10L-25,-14L-13,-4L-6,-22L0,-6L6,-22L13,-4L25,-14L22,10Z', h, k, 1.2) + R(-22, 10, 44, 7, 1.5, h, k, 1.2) +
        P('M-38,-10A40,40 0 0 1 10,-38M38,10A40,40 0 0 1 -10,38', 'none', c, 2) + P('M4,-44L12,-38L5,-31M-4,44L-12,38L-5,31', 'none', c, 2);
    },
    E04: function (c, h, k) { // 破碎契約
      return G('scale(1.18)', G('rotate(-8) translate(-4 0)', P('M-28,-26H-2L-6,-14L2,-4L-6,8L0,26H-28Z', h, k, 1.2) + P('M-22,-14H-8M-22,-6H-10M-22,2H-12', 'none', k, 1, O(.6))) +
        G('rotate(9) translate(6 2)', P('M2,-26H28V26H4L-2,8L6,-4L-2,-14Z', h, k, 1.2) + P('M8,-14H22M10,-6H22M8,2H20', 'none', k, 1, O(.6))) +
        G('translate(14 18)', C(0, 0, 7, '#A93A26', '#5E1C10', 1) + P('M-3,-3L3,3', 'none', '#F1BE8C', 1)));
    },
    E05: function (c, h, k) { // 星辰逆行
      return G('', fstar(5, 18, 7.4, h, c, k, .8)) + P('M30,-22A38,38 0 1 0 34,16', 'none', c, 2) + P('M25,-31L31,-21L20,-17', 'none', c, 2) +
        G(tr(36, 24), P(spk(4, .2), h)) + G(tr(-38, -24), P(spk(3, .2), c));
    },
    E06: function (c, h, k) { // 迷霧降臨
      return G('translate(4 -12)', P(moon(24, .5, PI * .85), h, k, 1)) +
        P('M-40,4C-30,-2 -20,-2 -10,4S10,10 20,4S34,-2 40,2M-40,16C-30,10 -20,10 -10,16S10,22 20,16S34,10 40,14M-34,28C-24,22 -14,22 -4,28S16,34 26,28', 'none', c, 3, O(.9));
    },
    E07: function (c, h, k) { // 黎明微光
      return G('translate(0 12)', P(upRays(9, 28, 48, .07), c, null, 0, O(.8)) + P('M-24,0A24,24 0 0 1 24,0Z', h, k, 1) + P('M-44,0H44M-34,8H34M-22,15H22', 'none', c, 1.6));
    },
    E08: function (c, h, k) { // 虛假神諭：裂開的水晶球
      return C(0, -6, 30, k, c, 1.6) + C(-8, -14, 10, h, null, 0, O(.25)) + G('translate(0 -6)', P(spk(10, .2), h)) +
        P('M14,-34L6,-18L12,-8L2,6', 'none', h, 1.4) + P('M-26,26H26L20,34H-20Z', c, k, 1) + P('M-18,22H18', 'none', c, 2);
    },
    E09: function (c, h, k) { // 雙重王冠
      var cr = P('M-18,8L-21,-12L-10,-3L-5,-18L0,-5L5,-18L10,-3L21,-12L18,8Z', 'F', k, 1.1) + R(-18, 8, 36, 6, 1.4, 'F', k, 1.1);
      return G('translate(12 -10) scale(1.2)', cr.replace(/"F"/g, '"' + c + '"'), O(.55)) + G('translate(-6 8) scale(1.2)', cr.replace(/"F"/g, '"' + h + '"'));
    },
    E10: function (c, h, k) { // 時間裂縫
      return C(0, 0, 32, k, c, 1.8) + P(spokes(12, 24, 29, 0, 0), 'none', c, 1.6) + P('M0,0L-12,-14M0,0L18,6', 'none', h, 2.4) +
        P('M-6,-40L2,-20L-6,-6L6,8L-2,22L6,40', 'none', h, 2) + C(0, 0, 3, h);
    },
    E11: function (c, h, k) { // 無聲契約：扣在一起的雙環＋封蠟
      return C(-12, -4, 20, 'none', k, 7.4) + C(-12, -4, 20, 'none', h, 4.4) + C(12, -4, 20, 'none', k, 7.4) + C(12, -4, 20, 'none', h, 4.4) +
        P('M-6.4,-23A20,20 0 0 1 4,-14', 'none', k, 7.4) + P('M-6.4,-23A20,20 0 0 1 4,-14', 'none', h, 4.4) +
        G('translate(0 22)', P('M0,-11C5,-11 6,-8 9,-7C12,-4 10,0 11,3C11,8 6,9 3,11C0,12 -3,12 -6,10C-10,8 -11,4 -10,0C-11,-4 -9,-8 -5,-10C-3,-11 -2,-11 0,-11Z', '#A93A26', '#5E1C10', 1) + P('M-4,0H4', 'none', '#F1BE8C', 1.6)) +
        P('M-36,22H-26M26,22H36', 'none', c, 1.4, O(.6));
    },
    E12: function (c, h, k) { // 星燈共鳴
      return P('M-10,-26H10L13,-18H-13Z', c, k, 1) + P('M-13,-18L-11,18H11L13,-18Z', h, k, 1.2) + P('M-14,18H14L10,24H-10Z', c, k, 1) +
        G('translate(0 0)', P(spk(7, .22), '#F2B84C')) + P('M0,-26V-32', 'none', c, 1.6) +
        P('M-22,-12A16,16 0 0 0 -22,12M-30,-20A28,28 0 0 0 -30,20M22,-12A16,16 0 0 1 22,12M30,-20A28,28 0 0 1 30,20', 'none', c, 1.6, O(.8));
    },
    E13: function (c, h, k) { // 遺失的信件
      return G('rotate(-12) scale(1.2)', R(-20, -12, 40, 26, 2, h, k, 1.2) + P('M-20,-12L0,4L20,-12', 'none', k, 1.2) +
        G('translate(-20 -4) rotate(200)', P(leaf(18, 5), c, k, .6)) + G('translate(20 -4) rotate(-20)', P(leaf(18, 5), c, k, .6))) +
        P('M-40,30Q-30,20 -24,26T-8,28', 'none', c, 1.4, ' stroke-dasharray="2 3"') + T(30, 34, '?', { fs: 18, w: 900, fill: c, en: 1 });
    },
    E14: function (c, h, k) { // 黑月審判
      return C(0, -4, 34, k, c, 1.6) + P('M0,-24V24M-22,-16H22M-22,-16L-30,4M-22,-16L-14,4M22,-16L14,4M22,-16L30,4', 'none', h, 1.4) +
        P('M-32,4Q-22,12 -12,4ZM12,4Q22,12 32,4Z', h, null, 0) + P('M-8,26H8', 'none', h, 2);
    },
    E15: function (c, h, k) { // 命運迴廊
      return P(arch(-34, 34, 0, -40, 34), 'none', c, 2) + P(arch(-22, 22, 4, -22, 26), 'none', c, 1.6, O(.8)) + P(arch(-12, 12, 8, -6, 20), 'none', c, 1.3, O(.6)) +
        P('M-34,34L-8,16M34,34L8,16', 'none', c, 1, O(.6)) + G('translate(0 8)', P(spk(5, .2), h));
    },
    E16: function (c, h, k) { // 白銀誓言
      return P('M0,40L-5,30V-14H5V30Z', h, k, 1) + P('M-18,-16H18', 'none', c, 4) + R(-2.6, -32, 5.2, 16, 1.4, c) + C(0, -36, 4, c) +
        P('M-26,6C-12,0 12,12 26,6C20,16 10,20 0,16C-10,12 -20,16 -26,6Z', '#5B4A9A', c, 1) + G(tr(-30, -30), P(spk(5, .2), h)) + G(tr(28, -26), P(spk(4, .2), h));
    },
    E17: function (c, h, k) { // 月下獨白
      return G('translate(-14 -16)', P(moon(18, .5, PI * .9), h, k, 1)) + P('M2,4H38A4,4 0 0 1 42,8V24A4,4 0 0 1 38,28H18L8,36V28H2A4,4 0 0 1 -2,24V8A4,4 0 0 1 2,4Z', 'none', c, 1.6) +
        C(10, 16, 2, c) + C(20, 16, 2, c) + C(30, 16, 2, c) + G(tr(-34, 20), P(spk(4, .2), c));
    },
    E18: function (c, h, k) { // 星光指引
      return G('translate(0 -20)', fstar(4, 18, 4.4, h, c) + C(0, 0, 3, '#fff')) + P('M0,-2L-12,40H12Z', h, null, 0, O(.25)) + P('M-28,40L-6,6M28,40L6,6', 'none', c, 1.6) +
        P('M-18,30H18M-11,20H11', 'none', c, 1, O(.6));
    },
    E19: function (c, h, k) { // 倒轉沙漏
      return G('rotate(180)', P('M-14,-24H14M-14,24H14M-11,-24C-11,-6 0,-4 0,0S11,6 11,24M11,-24C11,-6 0,-4 0,0S-11,6 -11,24', 'none', c, 2) + P('M-8,20L8,20L0,12Z', h)) +
        P('M-30,-14A32,32 0 0 1 14,-30', 'none', c, 1.6) + P('M8,-35L14,-30L8,-24', 'none', c, 1.6) + P('M30,14A32,32 0 0 1 -14,30', 'none', c, 1.6) + P('M-8,35L-14,30L-8,24', 'none', c, 1.6);
    },
    E20: function (c, h, k) { // 圓桌裂痕
      var i, a, d = '';
      for (i = 0; i < 5; i++) { a = -PI / 2 + i * TAU / 5; d += ring(r1(30 * Math.cos(a)), r1(4 + 14 * Math.sin(a)), 3); }
      return E(0, 4, 38, 20, k, c, 1.6) + E(0, 4, 30, 14, 'none', c, .7, O(.5)) + P(d, h) + P('M-6,-16L0,-4L-6,6L4,14L0,24', 'none', '#fff', 1.6) + P('M-6,-16L0,-4L-6,6L4,14L0,24', 'none', '#E46F7E', .8);
    },
    E21: function (c, h, k) { // 無眠之夜
      return G('translate(18 -22)', P(moon(14, .5, PI * .8), h, k, .8)) + R(-8, -2, 16, 34, 1.5, h, k, 1) +
        G('translate(0 -8)', P('M0,-20C5,-11 8,-6 8,-1A8,8 0 0 1 -8,-1C-8,-6 -5,-11 0,-20Z', '#F6B94E') + P('M0,-9C2,-5 3,-3 3,-1A3,3 0 0 1 -3,-1C-3,-3 -2,-5 0,-9Z', '#FFF6D6')) +
        P('M-20,34H20', 'none', c, 2) + G(tr(-30, -26), P(spk(4, .2), c)) + G(tr(-22, -40), P(spk(2.6, .2), c));
    },
    E22: function (c, h, k) { // 王城密會
      return P('M-36,30V-4H-28V-12H-22V-4H-14V-20L-8,-30L-2,-20V-6H2V-20L8,-30L14,-20V-4H22V-12H28V-4H36V30Z', h, k, 1.1) +
        C(0, 14, 5, k) + P('M-3,16L-5,28H5L3,16Z', k) + P('M-30,8H-20M20,8H30', 'none', k, 1.2);
    },
    E23: function (c, h, k) { // 群星見證
      var i, a, s = '', d = '';
      for (i = 0; i < 8; i++) { a = -PI / 2 + i * TAU / 8; s += G(tr(34 * Math.cos(a), 34 * Math.sin(a)), P(spk(i % 2 ? 4 : 6, .2), h)); d += 'M0,0L' + pt(28, a); }
      return P(d, 'none', c, .8, O(.5)) + C(0, 0, 34, 'none', c, .8, ' stroke-dasharray="2 4"') + s + fstar(5, 13, 5.4, h, c);
    },
    E24: function (c, h, k) { // 最後曙光
      return G('translate(0 14)', P(upRays(11, 27, 52, .06), c, null, 0, O(.8)) + P('M-24,0A24,24 0 0 1 24,0Z', '#FFE7A6', k, 1) + P('M-15,0A15,15 0 0 1 15,0Z', '#FFF8E2') + P('M-48,0H48M-30,9H30', 'none', c, 1.8)) +
        G(tr(0, -38), P(spk(4, .2), h));
    }
  };
  var NOSTART = '，。、；：！？」』）》〉…—．,.;:!?)';
  var NOEND = '「『（《〈(';
  function wrap(text, maxEm) {
    var lines = [], cur = '', w = 0, i, ch, cw, last;
    for (i = 0; i < text.length; i++) {
      ch = text.charAt(i);
      if (ch === '\n') { lines.push(cur); cur = ''; w = 0; continue; }
      cw = emw(ch);
      if (w + cw > maxEm + .01 && cur && NOSTART.indexOf(ch) < 0) {
        last = cur.charAt(cur.length - 1);
        if (NOEND.indexOf(last) >= 0 && cur.length > 1) { lines.push(cur.slice(0, -1)); cur = last; w = emw(last); }
        else { lines.push(cur); cur = ''; w = 0; }
      }
      cur += ch; w += cw;
    }
    if (cur) lines.push(cur);
    return lines;
  }
  // 說明文字排版：先算需要幾行，再把每行平均分配；放不下就縮字
  function layout(text, W, H, fsMax, fsMin, lh) {
    var fs, lines, i, mw, total = emw(text), n;
    for (fs = fsMax; fs >= fsMin; fs -= .5) {
      n = Math.max(1, Math.ceil(total / (W / fs) - 1e-6));
      lines = wrap(text, Math.min(W / fs, total / n + 1.5));
      if (lines.length > n) lines = wrap(text, W / fs);
      for (mw = 0, i = 0; i < lines.length; i++) mw = Math.max(mw, emw(lines[i]));
      if (mw * fs <= W + fs * .55 && (lines.length - 1) * fs * lh + fs <= H) return { fs: fs, lines: lines };
    }
    return { fs: fsMin, lines: wrap(text, W / fsMin).slice(0, Math.max(1, Math.floor((H - fsMin) / (fsMin * lh)) + 1)) };
  }
  function eventHtml(evt, t) {
    evt = evt || {};
    var code = String(evt.code || '').toUpperCase(), name = String(evt.name || EVENTS[code] || '命運事件'), text = String(evt.text == null ? '' : evt.text);
    var p = PAL[t], W = 250, H = 350, cx = 125, cy = 104;
    var defs = cardDefs(p) + RG('md', '50%', '42%', '58%', [[0, p.win[1]], [1, p.win[0]]]) + RG('hl', '50%', '50%', '50%', [[0, p.gold[1], p.dark ? .32 : .4], [1, p.gold[1], 0]]);
    var s = body(W, H) + frameLines(W, H, p);
    s += cartouche(cx, 32, /^E\d\d$/.test(code) ? code : 'EVENT', p, 58);
    s += C(cx, cy, 86, U('hl')) + medal(cx, cy, 58, p);
    var gl = GLYPH[code], gc = p.dark ? p.gold[1] : '#E6D2A2', gh = p.dark ? p.gold[2] : '#FFF6DE', gk = p.win[0];
    s += G(tr(cx, cy, 1.1), gl ? gl(gc, gh, gk) : fstar(8, 34, 10, gh, gc, null, 0) + C(0, 0, 6, gk, gc, 1));
    var nls = name.length <= 4 ? 6 : 3, nf = fitFs(name, 196, 27, 0, nls);
    s += title(cx, 196, name, nf, nls, p);
    s += divider(cx, 211, 60, p.gold[1]);
    if (text) {
      var L = layout(text, 192, 84, 15.5, 8.5, 1.5), y0 = 262 - (L.lines.length - 1) * L.fs * 1.5 / 2 + L.fs * .36, i;
      for (i = 0; i < L.lines.length; i++) s += T(cx, y0 + i * L.fs * 1.5, L.lines[i], { fs: L.fs, w: 500, fill: p.dark ? mix(p.txt, p.card[1], .12) : p.txt });
    }
    s += foot(cx, 324, p.gold[1]);
    return cardHtml('ena-r57 ena-event', W, H, defs, s, p, name + (text ? '：' + text : ''));
  }

  /* ───────── 星燈 ───────── */
  // 五個任務地點的剪影（原點＝地平線中央，往上約 34）
  function pine(x, h, w) { return 'M' + (x - w) + ',0L' + x + ',' + r1(-h * .55) + 'L' + (x + w) + ',0ZM' + r1(x - w * .78) + ',' + r1(-h * .3) + 'L' + x + ',' + r1(-h * .8) + 'L' + r1(x + w * .78) + ',' + r1(-h * .3) + 'ZM' + r1(x - w * .55) + ',' + r1(-h * .6) + 'L' + x + ',' + (-h) + 'L' + r1(x + w * .55) + ',' + r1(-h * .6) + 'Z'; }
  var EMB = [
    function (f, l) { return P(pine(-15, 22, 8) + pine(0, 32, 10) + pine(15, 24, 8), f) + P('M-26,-7C-18,-11 -10,-3 -2,-7S14,-11 22,-6M-24,-15C-16,-19 -8,-12 0,-15S16,-19 24,-14', 'none', l, 2, O(.6)); },
    function (f, l) {
      var pal = 'M-17,0V-15L-13.5,-22L-10,-15V-9H-4V-21L0,-31L4,-21V-9H10V-15L13.5,-22L17,-15V0Z';
      return P(pal, f) + G('scale(1 -.55)', P(pal, f), O(.35)) + P('M-26,0H26', 'none', l, 1.4) + P('M-20,4H-8M6,6H20', 'none', l, 1, O(.6));
    },
    function (f, l) { return P('M-13,0V-15L0,-28L13,-15V0ZM-2.4,-28L0,-36L2.4,-28Z', f) + C(0, -15, 4, l, null, 0, O(.8)) + P('M-4,0V-6A4,4 0 0 1 4,-6V0Z', l, null, 0, O(.8)) + G('translate(0 -39)', P(spk(3.4, .22), l)) + P('M-22,0V-9L-13,-14V0ZM22,0V-9L13,-14V0Z', f, null, 0, O(.8)); },
    function (f, l) { return P('M-6,0V-30L0,-40L6,-30V0ZM-21,0V-11L-15,-16L-9,-11V0ZM9,0V-11L15,-16L21,-11V0Z', f) + C(0, -21, 4.4, l) + P('M0,-21L0,-24.4M0,-21L2.6,-19.4', 'none', f, 1.1); },
    function (f, l) {
      return P('M-9,-9V-27C-9,-32 -4.5,-35 0,-38C4.5,-35 9,-32 9,-27V-9Z', f) + P('M-13.4,-9V-25.6L-11.6,-30L-9.8,-25.6V-9ZM9.8,-9V-25.6L11.6,-30L13.4,-25.6V-9Z', f) +
        P('M-14,-11H14V-6H-14ZM-16,-17H-12V-6H-16ZM12,-17H16V-6H12ZM-12,-6H-9V-1H-12ZM9,-6H12V-1H9ZM-18,-1H18V2H-18ZM-14,2H14V4.5H-14Z', f) +
        P('M0,-31.5L1.8,-28.5L0,-25.5L-1.8,-28.5Z', l, null, 0, O(.9)) + P('M-5,-22H5M-5,-17H5', 'none', l, .9, O(.55));
    }
  ];
  function lampHtml(state, idx, t) {
    var p = PAL[t], g = p.gold, lit = state === 'lit', cur = state === 'current', brk = state === 'broken';
    var dn = fac(t, 'dawn'), nt = fac(t, 'night');
    var defs = RG('h', '50%', '50%', '50%', lit ? [[0, '#FFF6D8', .9], [.35, dn.glow, .55], [1, dn.glow, 0]] : cur ? [[0, dn.glow, 0], [.6, dn.glow, .3], [.78, dn.glow, .16], [1, dn.glow, 0]] : brk ? [[0, nt.glow, .5], [1, nt.glow, 0]] : [[0, g[1], .1], [1, g[1], 0]]) +
      RG('sk', '50%', '34%', '68%', lit ? [[0, '#FFFCEC'], [.3, '#FFE6A0'], [.72, '#EBA748'], [1, '#93531C']] : brk ? [[0, '#3C2454'], [.7, '#1A0F29'], [1, '#08050F']] : cur ? [[0, mix(p.win[1], '#B88A3C', .35)], [.65, p.win[1]], [1, p.win[0]]] : [[0, p.win[1]], [.7, mix(p.win[1], p.win[0], .5)], [1, p.win[0]]]) +
      LG('m', 0, 0, 1, 1, brk ? [[0, '#B7B0C8'], [.5, '#5E5670'], [1, '#2C2738']] : [[0, g[2]], [.3, g[1]], [.55, g[0]], [.8, g[1]], [1, g[2]]]) +
      CP('c', C(60, 60, 35, '#000')) + RG('sm', '50%', '50%', '50%', [[0, nt.glow, .42], [.6, nt.mid, .16], [1, nt.mid, 0]]);
    var s = '', mo = brk ? .55 : idle(state) ? .72 : 1;
    s += C(60, 60, 60, U('h'));
    s += G('translate(60 60)', G('rotate(45)', fstar(4, 47, 30, brk ? '#6E6680' : g[1], brk ? '#3A3448' : g[0])) + fstar(4, 58, 30, brk ? '#8A829C' : g[2], brk ? '#4A4458' : g[1]), O(mo));
    if (cur) s += C(60, 60, 50.5, 'none', dn.glow, 1.4, ' stroke-dasharray="2.4 3.2"' + O(.9));
    s += C(60, 60, 40, p.dark ? '#08060C' : g[0], U('m'), 4.6);
    s += C(60, 60, 35, U('sk'));
    var inner = '';
    if (!lit) inner += starfield(31 + idx * 7, 25, 25, 70, 50, 14, brk ? '#9C8AB8' : g[2]);
    if (lit) inner += G('translate(60 39)', P(spokes(24, 8, 30, 0, .6), 'none', '#FFFFFF', 1, O(.7)));
    var ef = lit ? '#3B230A' : brk ? '#2A2236' : cur ? g[1] : mix(g[1], p.win[0], .35);
    inner += G('translate(60 90) scale(.94)', EMB[idx] ? EMB[idx](ef, lit ? '#FFF4D0' : brk ? '#6B5C84' : g[2]) : '', O(brk ? .8 : 1));
    if (lit) inner += G('translate(60 39)', fstar(8, 14, 5.6, '#FFFFFF', '#FFE08A', '#C98A2A', .6) + C(0, 0, 3.2, '#FFFFFF'));
    else if (cur) inner += G('translate(60 39)', fstar(8, 12, 5, g[2], g[1], g[2], .5) + C(0, 0, 2, '#fff')) + G('translate(60 39)', P(spokes(8, 15, 19.5, PI / 8), 'none', g[2], .9, O(.7)));
    else if (brk) inner += G('translate(60 39)', G('translate(-3 1) rotate(-14)', P('M0,0L-5,-5L0,-13L3,-5Z', '#8A7CA8')) + G('translate(4 2) rotate(18)', P('M0,0L5,-5L12,0L5,3Z', '#6E6290')) + G('translate(0 4)', P('M0,0L4,5L0,12L-4,5Z', '#5C5078')));
    else inner += G('translate(60 39)', P(star(8, 12, 5), 'none', g[1], 1, O(.75)) + C(0, 0, 1.8, g[1], null, 0, O(.7)));
    if (brk) inner += P('M66,50L74,40L82,36M66,50L80,56L95,58M66,50L60,64L56,78L50,95M66,50L54,46L40,40L28,38M66,50L70,66L78,84', 'none', '#0A0610', 2.2) +
      P('M66,50L74,40L82,36M66,50L80,56L95,58M66,50L60,64L56,78L50,95M66,50L54,46L40,40L28,38M66,50L70,66L78,84', 'none', '#D9CCF2', .8, O(.8));
    s += G('', inner, clip('c'));
    s += P('M36,48A26,26 0 0 1 52,30', 'none', '#FFFFFF', 3, O(lit ? .45 : brk ? .12 : .22));
    s += C(60, 60, 35.6, 'none', g[1], .8, O(.7));
    if (brk) s += C(46, 16, 9, U('sm')) + C(60, 9, 11, U('sm')) + C(75, 15, 8, U('sm')) + C(66, 2, 7, U('sm'), null, 0, O(.7)) + P('M88,40L96,36L92,44Z', '#5E5670');
    if (cur) s += G('translate(60 6)', P(spk(5, .2), dn.line)) + G('translate(60 114)', P(spk(3.6, .2), dn.line, null, 0, O(.8)));
    return '<div class="ena-lamp" data-state="' + (lit ? 'lit' : cur ? 'current' : brk ? 'broken' : 'idle') + '" data-i="' + idx + '" role="img" aria-label="' + QUESTS[idx] + '・' + (lit ? '已點亮' : cur ? '進行中' : brk ? '已破碎' : '未點亮') + '">' +
      '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><defs>' + defs + '</defs><g stroke-linecap="round" stroke-linejoin="round">' + s + '</g></svg></div>';
  }
  function idle(st) { return st !== 'lit' && st !== 'current' && st !== 'broken'; }
  var QUESTS = ['迷霧森林', '倒影宮殿', '沉眠教堂', '失序鐘塔', '永夜王座'];

  /* ───────── 圓桌 ───────── */
  var TM = {
    night: { mat: 'wood', rim: ['#120A06', '#2A190F', '#43291A'], top: ['#2B1A10', '#382215'], seam: '#100804', grain: '#0B0503', inlay: ['#86632A', '#D8B26A', '#F9E8BC'], eng: '#D8B26A', engA: .42, sock: ['#050306', '#1E1510'], glow: '#F2C46E', glowA: .2, mid: ['#0B0705', '#20150D'], vign: '#030201' },
    silver: { mat: 'marble', rim: ['#8D95A8', '#BCC2CF', '#E3E6ED'], top: ['#E7E9EF', '#DFE2EA'], seam: '#B8BECB', grain: '#97A0B4', inlay: ['#575E75', '#99A1B7', '#FFFFFF'], eng: '#5D6782', engA: .38, sock: ['#141B2B', '#3A4664'], glow: '#FFFFFF', glowA: .35, mid: ['#0C1323', '#29385A'], vign: '#7D869C' },
    rose: { mat: 'wood', rim: ['#120408', '#2E0C15', '#4A1520'], top: ['#3A0F17', '#46141E'], seam: '#130408', grain: '#120307', inlay: ['#8A4B45', '#E3A694', '#FDE3D6'], eng: '#E3A694', engA: .4, sock: ['#080205', '#2A0A12'], glow: '#F4A08A', glowA: .2, mid: ['#0D0308', '#2C0E1B'], vign: '#050103' },
    rabbit: { mat: 'wood', rim: ['#A88B6A', '#CDB596', '#E6D6BE'], top: ['#EADCC6', '#E2D1B6'], seam: '#C4AC8A', grain: '#BDA27E', inlay: ['#84632B', '#C4A062', '#FFF6E0'], eng: '#8C6CB6', engA: .45, sock: ['#1C1330', '#3B2B57'], glow: '#FFFFFF', glowA: .3, mid: ['#1C1330', '#3B2B57'], vign: '#9C8566', checker: '#A98DCB' },
    abyss: { mat: 'stone', rim: ['#010608', '#06202A', '#0E3644'], top: ['#0A2C38', '#0C3240'], seam: '#03131A', grain: '#05202A', inlay: ['#5D7D79', '#C4DCD2', '#F6FFFB'], eng: '#6ED9D1', engA: .5, sock: ['#01060A', '#0A2733'], glow: '#5FE6D8', glowA: .16, mid: ['#020A11', '#0B2E3E'], vign: '#000304' },
    neon: { mat: 'glass', rim: ['#020206', '#0A0918', '#18153A'], top: ['#0B0A19', '#0E0C1F'], seam: '#05040C', grain: '#221D48', inlay: ['#167387', '#4FE3FF', '#D6FCFF'], eng: '#FF4FD8', engA: .55, sock: ['#020208', '#140F33'], glow: '#4FE3FF', glowA: .14, mid: ['#04030B', '#170F38'], vign: '#000000' }
  };
  var SR = 222, SOCKETS = [];
  (function () { for (var i = 0; i < 5; i++) { var a = -PI / 2 + i * TAU / 5; SOCKETS.push({ x: Math.round((500 + SR * Math.cos(a)) * 10) / 10000, y: Math.round((500 + SR * Math.sin(a)) * 10) / 10000, r: .046 }); } })();
  function tableHtml(t) {
    var m = TM[t], g = m.inlay, s = '', i, a, d = '', d2 = '', R0 = rng(hashStr('table' + t)), x, y;
    var defs = LG('rm', 0, 0, 0, 1, [[0, m.rim[2]], [.5, m.rim[1]], [1, m.rim[0]]]) +
      LG('gd', 0, 0, 1, 1, [[0, g[2]], [.3, g[1]], [.5, g[0]], [.7, g[1]], [1, g[2]]]) +
      RG('vg', '50%', '50%', '50%', [[0, m.vign, 0], [.6, m.vign, 0], [.88, m.vign, .32], [1, m.vign, .62]]) +
      RG('cl', '50%', '46%', '50%', [[0, m.glow, m.glowA], [.55, m.glow, m.glowA * .35], [1, m.glow, 0]]) +
      RG('sk', '50%', '40%', '55%', [[0, m.sock[1]], [.7, m.sock[0]], [1, '#000000']]) +
      RG('md', '50%', '44%', '55%', [[0, m.mid[1]], [1, m.mid[0]]]) + CP('tp', C(500, 500, 470));
    s += C(500, 500, 500, U('rm'));
    s += C(500, 500, 496.5, 'none', U('gd'), 3.4) + C(500, 500, 486, 'none', g[1], 1, O(.5));
    s += C(500, 500, 474, m.seam) + C(500, 500, 470, m.top[0]);
    // 桌面材質
    if (m.mat === 'wood') {
      for (i = 0; i < 24; i += 2) { a = i * TAU / 24 - PI / 2; d += 'M' + pt(128, a, 500, 500) + 'L' + pt(470, a, 500, 500) + 'A470,470 0 0,1 ' + pt(470, a + TAU / 24, 500, 500) + 'L' + pt(128, a + TAU / 24, 500, 500) + 'A128,128 0 0,0 ' + pt(128, a, 500, 500) + 'Z'; }
      s += P(d, m.top[1]);
      for (i = 0; i < 24; i++) {
        a = i * TAU / 24 - PI / 2 + TAU / 48;
        var j, off, b0, b1;
        for (j = 0; j < 3; j++) {
          off = (j - 1) * .036 + (R0() - .5) * .012; b0 = 140 + R0() * 40; b1 = 450 - R0() * 40;
          d2 += 'M' + pt(b0, a + off, 500, 500) + 'Q' + pt((b0 + b1) / 2, a + off + (R0() - .5) * .02, 500, 500) + ' ' + pt(b1, a + off * .92, 500, 500);
        }
      }
      s += P(d2, 'none', m.grain, 1.6, O(.32));
      s += P(spokes(24, 128, 470, -PI / 2, 0, 500, 500), 'none', m.seam, 2.4, O(.85));
    } else if (m.mat === 'marble') {
      // 大理石紋：幾條斜向、會分岔的細紋，裁切在桌面內
      for (i = 0; i < 7; i++) {
        x = 40 + R0() * 500; y = 120 + R0() * 760;
        var k2, px2 = x, py2 = y, seg = 'M' + r1(x) + ',' + r1(y);
        for (k2 = 0; k2 < 6; k2++) {
          px2 += 70 + R0() * 60; py2 += (R0() - .45) * 90;
          seg += 'L' + r1(px2) + ',' + r1(py2);
          if (R0() < .3) d2 += 'M' + r1(px2) + ',' + r1(py2) + 'q' + r1(30 + R0() * 40) + ',' + r1((R0() - .5) * 60) + ' ' + r1(70 + R0() * 50) + ',' + r1((R0() - .5) * 90);
        }
        d += seg;
      }
      s += G('', P(d, 'none', m.grain, 7, O(.08)) + P(d, 'none', m.grain, 1.8, O(.34)) + P(d2, 'none', m.grain, 1, O(.3)), clip('tp'));
    } else if (m.mat === 'stone') {
      for (i = 0; i < 9; i++) d += ring(500, 500, 150 + i * 36 + R0() * 8);
      var sp = [];
      for (i = 0; i < 90; i++) { a = R0() * TAU; x = 140 + R0() * 320; sp.push([500 + x * Math.cos(a), 500 + x * Math.sin(a), r1(1 + R0() * 2.2)]); }
      s += P(d, 'none', m.grain, 3, O(.5)) + P(dots(sp), m.eng, null, 0, O(.35));
    } else {
      for (i = 0; i < 12; i++) d += ring(500, 500, 140 + i * 28);
      s += P(d, 'none', m.grain, 1.2, O(.7)) + P(spokes(36, 128, 470, 0, 0, 500, 500), 'none', m.grain, 1, O(.5)) +
        P('M210,300A340,340 0 0 1 420,170', 'none', '#FFFFFF', 18, O(.05)) + P('M240,330A300,300 0 0 1 400,220', 'none', '#FFFFFF', 6, O(.06));
    }
    if (m.checker) {
      var ck = '';
      for (i = 0; i < 64; i += 2) { a = i * TAU / 64; ck += 'M' + pt(452, a, 500, 500) + 'L' + pt(470, a, 500, 500) + 'A470,470 0 0,1 ' + pt(470, a + TAU / 64, 500, 500) + 'L' + pt(452, a + TAU / 64, 500, 500) + 'A452,452 0 0,0 ' + pt(452, a, 500, 500) + 'Z'; }
      s += P(ck, m.checker, null, 0, O(.55));
    }
    s += C(500, 500, 470, U('cl')) + C(500, 500, 470, U('vg'));
    // 鑲金環
    s += C(500, 500, 452, 'none', U('gd'), 3.2) + C(500, 500, 442, 'none', g[1], 1, O(.6)) + C(500, 500, 330, 'none', U('gd'), 2.8) + C(500, 500, 320, 'none', g[1], .9, O(.5));
    // 星圖刻紋
    var e = m.eng, ea = m.engA, st = '', ln = '', fd = [];
    s += P(spokes(72, 430, 442, 0, 0, 500, 500), 'none', e, 1.6, O(ea)) + P(spokes(12, 412, 442, 0, 0, 500, 500), 'none', e, 2.4, O(ea)) + C(500, 500, 386, 'none', e, 1, O(ea * .7)) + C(500, 500, 344, 'none', e, 1.2, O(ea * .8));
    for (i = 0; i < 9; i++) {
      var ca = i * TAU / 9 + R0() * .3, cr = 360 + R0() * 50, k, n = 3 + Math.floor(R0() * 3), px, py, prev = null;
      for (k = 0; k < n; k++) {
        px = 500 + (cr + (R0() - .5) * 46) * Math.cos(ca + (k - n / 2) * .07 + (R0() - .5) * .03);
        py = 500 + (cr + (R0() - .5) * 46) * Math.sin(ca + (k - n / 2) * .07 + (R0() - .5) * .03);
        if (prev) ln += 'M' + r1(prev[0]) + ',' + r1(prev[1]) + 'L' + r1(px) + ',' + r1(py);
        prev = [px, py];
        if (k === 1 || R0() < .25) st += G(tr(px, py), P(spk(8 + R0() * 5, .2), e)); else fd.push([px, py, 3.2]);
      }
    }
    for (i = 0; i < 40; i++) { a = R0() * TAU; x = 340 + R0() * 95; fd.push([500 + x * Math.cos(a), 500 + x * Math.sin(a), r1(1.2 + R0() * 1.6)]); }
    s += P(ln, 'none', e, 1.4, O(ea * .9)) + P(dots(fd), e, null, 0, O(ea * 1.1)) + G('', st, O(Math.min(1, ea * 1.6)));
    // 五個燈座
    var pent = '';
    for (i = 0; i < 5; i++) { a = -PI / 2 + i * TAU / 5; pent += (i ? 'L' : 'M') + pt(SR, a, 500, 500); }
    s += P(pent + 'Z', 'none', g[1], 1.4, O(.32)) + C(500, 500, SR, 'none', g[1], 1, O(.22));
    for (i = 0; i < 5; i++) {
      a = -PI / 2 + i * TAU / 5; x = 500 + SR * Math.cos(a); y = 500 + SR * Math.sin(a);
      s += C(x, y + 4, 54, '#000', null, 0, O(.25)) + C(x, y, 52, 'none', U('gd'), 4) + C(x, y, 47.5, U('sk')) + C(x, y, 40, 'none', g[1], 1, O(.4)) + G(tr(x, y), P(spk(13, .2), g[1]), O(.45));
    }
    // 中央徽章：日月交蝕
    s += C(500, 500, 118, U('md')) + C(500, 500, 118, 'none', U('gd'), 4) + C(500, 500, 108, 'none', g[1], 1, O(.55)) + P(spokes(60, 108, 116, 0, 0, 500, 500), 'none', g[1], 1, O(.5));
    s += G('translate(500 500)', P(wedges(16, 56, 96, .09, 0), g[1], null, 0, O(.75)) + P(wedges(16, 56, 80, .07, PI / 16), g[0], null, 0, O(.8)) + C(0, 0, 50, U('gd')) + C(12, -9, 45, m.mid[0]) + C(12, -9, 45, 'none', g[1], 1.2, O(.45)));
    for (i = 0; i < 5; i++) { a = -PI / 2 + i * TAU / 5; s += G(tr(500 + 88 * Math.cos(a), 500 + 88 * Math.sin(a)), P(spk(7, .2), g[2])); }
    return '<div class="ena-table" role="img" aria-label="圓桌">' +
      '<svg viewBox="0 0 1000 1000" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><defs>' + defs + '</defs><g stroke-linecap="round" stroke-linejoin="round">' + s + '</g></svg></div>';
  }

  /* ───────── 圖示（24×24、currentColor、線寬 1.75） ───────── */
  var IC = {
    crown: '<path d="M4.6 17.4 3.4 7.8l5 3.6L12 5l3.6 6.4 5-3.6-1.2 9.6z"/><path d="M5 20.4h14"/>',
    candle: '<rect x="9" y="10.6" width="6" height="9.8" rx="1"/><path d="M12 3.2c1.5 1.7 2.1 2.8 2.1 3.8a2.1 2.1 0 0 1-4.2 0c0-1 .6-2.1 2.1-3.8z"/><path d="M6.4 20.4h11.2"/>',
    sword: '<path d="M20.2 3.8 19.3 6.5l-8.8 8.8-1.8-1.8 8.8-8.8z"/><path d="M6.8 11.6l5.6 5.6M8.4 15.6l-3.2 3.2"/><circle cx="4.4" cy="19.6" r="1.1"/>',
    shield: '<path d="M12 3.2 19.4 6v5.4c0 4.6-3.1 8-7.4 9.6-4.3-1.6-7.4-5-7.4-9.6V6z"/><path d="M8.4 13.2 12 10l3.6 3.2"/>',
    eye: '<path d="M2.4 12S5.8 5.6 12 5.6 21.6 12 21.6 12 18.2 18.4 12 18.4 2.4 12 2.4 12z"/><circle cx="12" cy="12" r="3"/>',
    'eye-off': '<path d="M9.6 5.9A9.6 9.6 0 0 1 12 5.6c6.2 0 9.6 6.4 9.6 6.4a16 16 0 0 1-2.5 3.3M14.2 14.3a3 3 0 0 1-4.4-4.2M6.6 7.4C3.9 9.2 2.4 12 2.4 12s3.4 6.4 9.6 6.4c1.7 0 3.1-.5 4.4-1.2"/><path d="M3.6 3.6l16.8 16.8"/>',
    moon: '<path d="M19.4 14.6A8 8 0 1 1 9.4 4.6a6.2 6.2 0 0 0 10 10z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4l1.5 1.5M17.1 17.1l1.5 1.5M5.4 18.6l1.5-1.5M17.1 6.9l1.5-1.5"/>',
    scroll: '<path d="M6 6.6a2 2 0 1 1 2-2h10v13"/><path d="M18 17.4a2 2 0 1 1-2 2H6v-13"/><path d="M9.6 9.6h4.8M9.6 13.2h4.8"/>',
    quill: '<path d="M19.6 3.6C12.8 5 8.6 9.4 7.8 15.6c5.4-.6 10.2-4.8 11.8-12z"/><path d="M7.8 15.6 5.2 20.6M11 12.2l4.2-4.2"/>',
    hourglass: '<path d="M6.4 3.6h11.2M6.4 20.4h11.2"/><path d="M7.6 3.6c0 4.4 4.4 5.4 4.4 8.4s-4.4 4-4.4 8.4M16.4 3.6c0 4.4-4.4 5.4-4.4 8.4s4.4 4 4.4 8.4"/><path d="M9.8 17.8 12 16l2.2 1.8"/>',
    bell: '<path d="M6.2 16.6V11a5.8 5.8 0 0 1 11.6 0v5.6l1.6 2H4.6z"/><path d="M10 20.4a2 2 0 0 0 4 0M12 3.2v2"/>',
    book: '<path d="M12 6.6C10 5.2 7.2 4.7 3.6 5v13.2c3.6-.3 6.4.2 8.4 1.6 2-1.4 4.8-1.9 8.4-1.6V5c-3.6-.3-6.4.2-8.4 1.6z"/><path d="M12 6.6v13.2"/>',
    note: '<path d="M5.4 3.6h9.2l4 4v12.8H5.4z"/><path d="M14.6 3.6v4h4M8.6 11.6h6.8M8.6 15h6.8M8.6 8.2h3"/>',
    check: '<path d="M4.6 12.6l4.6 4.6L19.4 7"/>',
    cross: '<path d="M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4"/>',
    lock: '<rect x="5" y="10.4" width="14" height="10" rx="2"/><path d="M8 10.4V7.6a4 4 0 0 1 8 0v2.8M12 14.4v2.4"/>',
    users: '<circle cx="9" cy="8.4" r="3.4"/><path d="M2.8 19.8c.6-3.4 3-5.4 6.2-5.4s5.6 2 6.2 5.4"/><path d="M15.6 5.2a3.2 3.2 0 0 1 0 6.4M17.4 14.6c2.1.6 3.4 2.3 3.8 5.2"/>',
    robot: '<rect x="4.8" y="8" width="14.4" height="11" rx="3"/><path d="M12 4.6V8M9.4 12.4v1.6M14.6 12.4v1.6M9.6 16.4h4.8M2.8 12.4v3M21.2 12.4v3"/><circle cx="12" cy="3.6" r="1"/>',
    replay: '<path d="M4.4 12a7.6 7.6 0 1 0 2.2-5.4"/><path d="M4.4 4.4v3.8h3.8"/><path d="M10.4 9.2v5.6l4.4-2.8z"/>',
    home: '<path d="M3.4 11.2 12 4l8.6 7.2"/><path d="M5.8 9.6v10.8h12.4V9.6"/><path d="M10 20.4v-5.2h4v5.2"/>',
    again: '<path d="M4.4 10.4a7.8 7.8 0 0 1 13.8-3.6M19.6 13.6a7.8 7.8 0 0 1-13.8 3.6"/><path d="M18.6 3.4v3.8h-3.8M5.4 20.6v-3.8h3.8"/>',
    sound: '<path d="M3.8 9.4h3.6L12 5.4v13.2l-4.6-4H3.8z"/><path d="M15.4 9a4.2 4.2 0 0 1 0 6M18 6.4a7.8 7.8 0 0 1 0 11.2"/>',
    'sound-off': '<path d="M3.8 9.4h3.6L12 5.4v13.2l-4.6-4H3.8z"/><path d="M15.8 9.6l4.8 4.8M20.6 9.6l-4.8 4.8"/>',
    back: '<path d="M15 4.8 7.8 12l7.2 7.2"/>',
    close: '<path d="M6.4 6.4l11.2 11.2M17.6 6.4 6.4 17.6"/>',
    send: '<path d="M20.6 3.4 3.4 10.4l7 3.2 3.2 7z"/><path d="M20.6 3.4 10.4 13.6"/>',
    spark: '<path d="M12 3.6c.8 4.6 3.6 7.6 8.4 8.4-4.8.8-7.6 3.8-8.4 8.4-.8-4.6-3.6-7.6-8.4-8.4 4.8-.8 7.6-3.8 8.4-8.4z"/>',
    lamp: '<path d="M12 2.6v1.8M9.6 4.4h4.8l1.2 2.8H8.4z"/><path d="M7.6 7.2h8.8l-.8 10.6H8.4z"/><path d="M6.8 20.2h10.4M8.4 17.8l-.6 2.4M15.6 17.8l.6 2.4"/><path d="M12 10.2c.9 1 1.3 1.8 1.3 2.5a1.3 1.3 0 0 1-2.6 0c0-.7.4-1.5 1.3-2.5z"/>',
    door: '<path d="M5.4 20.4V10.2a6.6 6.6 0 0 1 13.2 0v10.2"/><path d="M3.4 20.4h17.2M12 3.6v16.8"/><path d="M10 14h.01M14 14h.01"/>',
    fog: '<path d="M3.4 8.8c1.8-1.4 3.6-1.4 5.4 0s3.6 1.4 5.4 0 3.6-1.4 5.4 0"/><path d="M3.4 13.2c1.8-1.4 3.6-1.4 5.4 0s3.6 1.4 5.4 0 3.6-1.4 5.4 0"/><path d="M6.2 17.6c1.8-1.4 3.6-1.4 5.4 0s3.6 1.4 5.4 0"/>',
    info: '<circle cx="12" cy="12" r="8.8"/><path d="M12 11v5.4M12 7.8h.01"/>',
    play: '<path d="M8 5.2v13.6L18.6 12z"/>',
    pause: '<path d="M8.6 5.4v13.2M15.4 5.4v13.2"/>',
    skip: '<path d="M5.8 5.6v12.8L15 12z"/><path d="M18.4 5.6v12.8"/>',
    trophy: '<path d="M7.6 4h8.8v5a4.4 4.4 0 0 1-8.8 0z"/><path d="M7.6 5.8H4.6a3 3 0 0 0 3.2 4M16.4 5.8h3a3 3 0 0 1-3.2 4"/><path d="M12 13.4v3.2M8.4 20.4h7.2M9.6 20.4l.4-3.8h4l.4 3.8"/>',
    flag: '<path d="M5.6 21V3.6"/><path d="M5.6 4.4h12.2l-2.6 4 2.6 4H5.6"/>',
    chat: '<path d="M4 6.6A2.6 2.6 0 0 1 6.6 4h10.8A2.6 2.6 0 0 1 20 6.6v6.8a2.6 2.6 0 0 1-2.6 2.6H11l-4.6 3.8V16A2.6 2.6 0 0 1 4 13.4z"/>',
    timer: '<circle cx="12" cy="13.4" r="7.4"/><path d="M12 13.4V9.6M10 2.8h4M18.2 6.6l1.4-1.4"/>',
    mask: '<path d="M2.8 8.6c3-1 6.1-.7 9.2 1 3.1-1.7 6.2-2 9.2-1-.2 4.3-2.1 7-5 7-1.8 0-3.3-.9-4.2-2.6-.9 1.7-2.4 2.6-4.2 2.6-2.9 0-4.8-2.7-5-7z"/><path d="M6.4 11.2c.8-.6 1.8-.6 2.6 0M15 11.2c.8-.6 1.8-.6 2.6 0"/>',
    key: '<circle cx="7.6" cy="12" r="3.8"/><path d="M11.4 12h9.2M17.6 12v3M20.6 12v2.4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    share: '<circle cx="6.2" cy="12" r="2.4"/><circle cx="17.6" cy="6" r="2.4"/><circle cx="17.6" cy="18" r="2.4"/><path d="M8.4 10.9l7-3.7M8.4 13.1l7 3.7"/>',
    edit: '<path d="M15.6 4.6l3.8 3.8L8.8 19 4 20l1-4.8z"/><path d="M13.4 6.8l3.8 3.8"/>',
    trash: '<path d="M4.4 6.6h15.2M9.4 6.6V4h5.2v2.6M6.4 6.6l1 13.8h9.2l1-13.8"/><path d="M10 10.4v6.4M14 10.4v6.4"/>',
    calendar: '<rect x="4" y="5.4" width="16" height="15" rx="2"/><path d="M4 9.8h16M8.4 3.4v4M15.6 3.4v4"/>',
    palette: '<path d="M12 3.4a8.6 8.6 0 0 0 0 17.2c1.4 0 2-1 1.4-2.2-.6-1.2 0-2.6 1.5-2.6h1.9a3.8 3.8 0 0 0 3.8-3.8c0-4.8-3.8-8.6-8.6-8.6z"/><path d="M7.6 11.6h.01M9.4 7.6h.01M14.2 7h.01M17 10.2h.01"/>',
    compass: '<circle cx="12" cy="12" r="8.8"/><path d="M15.6 8.4l-2 5.2-5.2 2 2-5.2z"/>'
  };
  (function () { // 用程式算的：五角星、齒輪
    var d = '', i, a;
    for (i = 0; i < 10; i++) { a = -PI / 2 + i * PI / 5; d += (i ? 'L' : 'M') + pt(i % 2 ? 4 : 9.4, a, 12, 12.8); }
    IC.star = '<path d="' + d + 'Z"/>';
    d = '';
    for (i = 0; i < 8; i++) {
      a = -PI / 2 + i * TAU / 8;
      d += (i ? 'L' : 'M') + pt(7.2, a - .3, 12, 12) + 'L' + pt(9.6, a - .17, 12, 12) + 'L' + pt(9.6, a + .17, 12, 12) + 'L' + pt(7.2, a + .3, 12, 12) +
        'A7.2 7.2 0 0 1 ' + pt(7.2, a + TAU / 8 - .3, 12, 12);
    }
    IC.gear = '<path d="' + d + 'Z"/><circle cx="12" cy="12" r="2.8"/>';
  })();
  var ICONS = ['crown', 'candle', 'sword', 'shield', 'eye', 'eye-off', 'moon', 'sun', 'star', 'scroll', 'quill', 'hourglass', 'bell', 'book', 'note', 'check', 'cross', 'lock', 'users', 'robot', 'replay', 'home', 'again', 'gear', 'sound', 'sound-off', 'back', 'close', 'send', 'spark', 'lamp', 'door', 'fog', 'info', 'play', 'pause', 'skip', 'trophy', 'flag', 'chat', 'timer', 'mask', 'key', 'plus', 'minus', 'share', 'edit', 'trash', 'calendar', 'palette', 'compass'];
  var icCache = {};
  function icon(name) {
    if (icCache[name]) return icCache[name];
    var s = IC[name];
    if (!s) return '';
    css();
    return (icCache[name] = '<svg class="ena-ic" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + s + '</svg>');
  }

  /* ───────── 樣式（只注入一次） ───────── */
  var CSS = '.ena-card{position:relative;display:block;width:100%;height:100%;box-sizing:border-box;overflow:hidden;line-height:0;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}' +
    '.ena-card>svg,.ena-lamp>svg,.ena-table>svg{display:block;width:100%;height:100%;overflow:hidden}' +
    '.ena-r35{border-radius:4.7%/2.82%}.ena-r57{border-radius:5.6%/4%}' +
    '.ena-lamp,.ena-table{position:relative;display:block;width:100%;height:100%;line-height:0;-webkit-user-select:none;user-select:none}' +
    '.ena-table{border-radius:50%}' +
    '.ena-ic{display:inline-block;width:1em;height:1em;vertical-align:-.14em;flex:none;overflow:visible}';
  function css() {
    try {
      if (document.getElementById('ena-css')) return;
      var st = document.createElement('style');
      st.id = 'ena-css';
      st.textContent = CSS;
      (document.head || document.documentElement).appendChild(st);
    } catch (e) { }
  }
  css();

  /* ───────── 公開 API ───────── */
  function identity(roleId, themeId) {
    var t = tid(themeId);
    if (!ROLES[roleId]) return back('identity', t);
    css();
    return inst(memo('id|' + roleId + '|' + t, function () { return identityHtml(roleId, t); }));
  }
  function back(kind, themeId) {
    var t = tid(themeId);
    if (!BACK_LABEL[kind]) kind = 'identity';
    css();
    return inst(memo('bk|' + kind + '|' + t, function () { return backHtml(kind, t); }));
  }
  function vote(approve, themeId) { var t = tid(themeId); css(); return inst(memo('vo|' + !!approve + '|' + t, function () { return voteHtml(!!approve, t); })); }
  function quest(success, themeId) { var t = tid(themeId); css(); return inst(memo('qu|' + !!success + '|' + t, function () { return questHtml(!!success, t); })); }
  function event(evt, themeId) {
    var t = tid(themeId);
    css();
    var key = 'ev|' + t + '|' + (evt && evt.code) + '|' + (evt && evt.name) + '|' + (evt && evt.text);
    return inst(memo(key, function () { return eventHtml(evt, t); }));
  }
  function lamp(state, index, themeId) {
    var t = tid(themeId), i = Math.max(0, Math.min(4, (+index || 0) | 0));
    css();
    return inst(memo('lp|' + state + '|' + i + '|' + t, function () { return lampHtml(state, i, t); }));
  }
  function table(themeId) { var t = tid(themeId); css(); return inst(memo('tb|' + t, function () { return tableHtml(t); })); }

  window.ENArt = {
    THEMES: THEMES, ROLES: ROLES, ROLE_IDS: ROLE_IDS, EVENTS: EVENTS, QUESTS: QUESTS, SOCKETS: SOCKETS, ICONS: ICONS,
    theme: theme, identity: identity, back: back, vote: vote, quest: quest, event: event, lamp: lamp, table: table, icon: icon,
    palette: function (themeId) { var p = PAL[tid(themeId)]; return { gold: p.gold.slice(), card: p.card.slice(), win: p.win.slice(), txt: p.txt, dark: !!p.dark, dawn: fac(tid(themeId), 'dawn'), night: fac(tid(themeId), 'night') }; }
  };
})();
