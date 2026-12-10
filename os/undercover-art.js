/* 誰是臥底 UNDERCOVER · 卡面美術（一般 script，載入後是 window.UCArt；不依賴其他檔案）
 *
 * 美術方向：現代二次元桌遊；午夜紫、霧面黑、香檳金；精緻、立體（賽璐璐式亮面＋暗面，不用模糊）。
 * 卡面＝CSS 漸層底（圓角、光暈）＋一張 viewBox 0 0 300 400（3:4）的 SVG（線稿、文字），48px～280px 寬都清楚。
 * 不用 SVG filter；卡面不用 id（字串可以快取、重複插入）；只有桌面用漸層 id（每次呼叫都是新的一組）。
 *
 *   UCArt.THEMES                            六套主題 [{ id, name, en, tag, vars, price, dark }]（dark：介面是深色系）
 *   UCArt.theme(id)                         → 主題物件（不認得的 id → midnight）
 *   UCArt.back(themeId)                     → 卡背 HTML（同一主題每個人完全相同，180° 轉過來也幾乎一樣）
 *   UCArt.front({ word, themeId, label })   → 詞語卡 HTML；word 是 '' 或 null → 白板卡（「你沒有詞語」）
 *   UCArt.role(role, themeId, { word })     → 身分牌 HTML：'civ' 平民／'spy' 臥底／'blank' 白板（word 選填，小字顯示在下方）
 *   UCArt.table(themeId)                    → 圓桌 SVG 字串（viewBox 0 0 1000 1000，圓桌貼齊四邊）
 *   UCArt.icon(name)                        → 24×24 線條圖示（currentColor、1.75 線寬、寬高 1em）；不認得 → ''
 *   UCArt.ICONS                             → 全部圖示名稱
 *   UCArt.ROLES                             → ['civ', 'spy', 'blank']
 * 主題 vars（套在介面根元素上）：--uc-bg、--uc-bg2、--uc-card、--uc-card2、--uc-brand、--uc-gold、--uc-text、--uc-mute、--uc-line、
 *   --uc-civ、--uc-spy、--uc-blank、--uc-table、--uc-glow、--uc-ink。
 *   --uc-brand／--uc-gold／--uc-civ／--uc-spy／--uc-blank 當文字色時，在 --uc-bg 與 --uc-card 上對比都 ≥ 4.5；
 *   --uc-ink 是「品牌色、金色底上的字」（淺色主題是白字，深色主題是深字），按鈕字請用它，不要寫死顏色。
 * 卡面根元素 .uca-face 寬高都是 100%，大小與翻牌由外層決定（外層請用 3:4）；
 * 圓角＝寬 10.667%／高 8%（150px 寬時 16px），外層若要加陰影請用同樣的圓角。
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || window.UCArt) return;
  var D = window.document;
  var PI = Math.PI;
  var SERIF = "'Noto Serif TC','Songti TC','PMingLiU','Noto Serif CJK TC',serif";
  var ROUND = "'Zen Maru Gothic','Kiwi Maru','PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif";

  /* ───────────── 小工具 ───────────── */
  function r1(v) { return Math.round(v * 10) / 10; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;'; }); }
  function hx(h) { h = String(h).replace('#', ''); if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mix(a, b, t) {
    var x = hx(a), y = hx(b), o = '#', i, v;
    for (i = 0; i < 3; i++) { v = Math.round(x[i] + (y[i] - x[i]) * t); o += (v < 16 ? '0' : '') + v.toString(16); }
    return o.toUpperCase();
  }
  function rgba(h, a) { var c = hx(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  /* SVG 字串（全部回傳字串） */
  function op(v) { return v == null || v === 1 ? '' : ' opacity="' + v + '"'; }
  function stk(st, sw) { return st ? ' stroke="' + st + '" stroke-width="' + (sw == null ? 1 : sw) + '"' : ''; }
  function P(d, f, st, sw, ex) { return '<path d="' + d + '" fill="' + (f || 'none') + '"' + stk(st, sw) + (ex || '') + '/>'; }
  function Ci(x, y, r, f, st, sw, ex) { return '<circle cx="' + r1(x) + '" cy="' + r1(y) + '" r="' + r1(r) + '" fill="' + (f || 'none') + '"' + stk(st, sw) + (ex || '') + '/>'; }
  function El(x, y, rx, ry, f, st, sw, ex) { return '<ellipse cx="' + r1(x) + '" cy="' + r1(y) + '" rx="' + r1(rx) + '" ry="' + r1(ry) + '" fill="' + (f || 'none') + '"' + stk(st, sw) + (ex || '') + '/>'; }
  function Re(x, y, w, h, rx, f, st, sw, ex) { return '<rect x="' + r1(x) + '" y="' + r1(y) + '" width="' + r1(w) + '" height="' + r1(h) + '" rx="' + r1(rx) + '" fill="' + (f || 'none') + '"' + stk(st, sw) + (ex || '') + '/>'; }
  function G(tr, inner, ex) { return '<g' + (tr ? ' transform="' + tr + '"' : '') + (ex || '') + '>' + inner + '</g>'; }
  function at(x, y, s, r) { return 'translate(' + r1(x) + ' ' + r1(y) + ')' + (r ? ' rotate(' + r1(r) + ')' : '') + (s != null && s !== 1 ? ' scale(' + s + ')' : ''); }
  var EO = ' fill-rule="evenodd"';
  // 文字：置中；ls＝字距（em），x 補回最後一個字後面多出來的字距
  function Tx(x, y, str, fs, fill, o) {
    o = o || {};
    var ls = o.ls || 0;
    return '<text x="' + r1(x + ls * fs / 2) + '" y="' + r1(y) + '" text-anchor="middle" fill="' + fill + '"' + (o.ex || '') +
      ' style="font-family:' + (o.fam || SERIF) + ';font-size:' + r1(fs) + 'px;font-weight:' + (o.wt || 700) + (ls ? ';letter-spacing:' + r1(ls * fs * 10) / 10 + 'px' : '') + '">' + esc(str) + '</text>';
  }
  // 小圖形
  function dia(x, y, r, f, ex) { return P('M' + r1(x) + ',' + r1(y - r) + 'L' + r1(x + r) + ',' + r1(y) + 'L' + r1(x) + ',' + r1(y + r) + 'L' + r1(x - r) + ',' + r1(y) + 'Z', f, null, 0, ex); }
  function spkD(x, y, R) { var w = R * .26; return 'M' + r1(x) + ',' + r1(y - R) + 'Q' + r1(x + w) + ',' + r1(y - w) + ' ' + r1(x + R) + ',' + r1(y) + 'Q' + r1(x + w) + ',' + r1(y + w) + ' ' + r1(x) + ',' + r1(y + R) + 'Q' + r1(x - w) + ',' + r1(y + w) + ' ' + r1(x - R) + ',' + r1(y) + 'Q' + r1(x - w) + ',' + r1(y - w) + ' ' + r1(x) + ',' + r1(y - R) + 'Z'; }
  function spk(x, y, R, f, o) { return P(spkD(x, y, R), f, null, 0, op(o)); }
  function starPts(cx, cy, R, r) { var a = [], i, ang, rr; for (i = 0; i < 10; i++) { ang = -PI / 2 + i * PI / 5; rr = i % 2 ? r : R; a.push([cx + rr * Math.cos(ang), cy + rr * Math.sin(ang)]); } return a; }
  function poly(pts) { var d = '', i; for (i = 0; i < pts.length; i++) d += (i ? 'L' : 'M') + r1(pts[i][0]) + ',' + r1(pts[i][1]); return d + 'Z'; }
  function starD(cx, cy, R, r) { return poly(starPts(cx, cy, R, r)); }
  function starRight(cx, cy, R, r) { var p = starPts(cx, cy, R, r); return poly([p[0], p[1], p[2], p[3], p[4], p[5]]); }
  // 四角：左上原樣、右上左右鏡射、左下上下鏡射、右下（＝轉 180°）
  function corners(c) { return c + G('translate(300 0) scale(-1 1)', c) + G('translate(0 400) scale(1 -1)', c) + G('translate(300 400) scale(-1 -1)', c); }
  function twin(c) { return c + G('rotate(180 150 200)', c); } // 180° 成對
  // 圓角矩形周長上等距取點（花邊用）
  function rrPts(x0, y0, x1, y1, r, step) {
    var pts = [], segs = [], tot = 0, i, s, t, d;
    var add = function (f, len) { segs.push([f, len]); tot += len; };
    var arc = function (cx, cy, a0) { return function (u) { var a = a0 + u * PI / 2; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }; };
    var lin = function (ax, ay, bx, by) { return function (u) { return [ax + (bx - ax) * u, ay + (by - ay) * u]; }; };
    add(lin(x0 + r, y0, x1 - r, y0), x1 - x0 - 2 * r); add(arc(x1 - r, y0 + r, -PI / 2), PI * r / 2);
    add(lin(x1, y0 + r, x1, y1 - r), y1 - y0 - 2 * r); add(arc(x1 - r, y1 - r, 0), PI * r / 2);
    add(lin(x1 - r, y1, x0 + r, y1), x1 - x0 - 2 * r); add(arc(x0 + r, y1 - r, PI / 2), PI * r / 2);
    add(lin(x0, y1 - r, x0, y0 + r), y1 - y0 - 2 * r); add(arc(x0 + r, y0 + r, PI), PI * r / 2);
    var n = Math.max(8, Math.round(tot / step)), k = tot / n;
    for (i = 0; i < n; i++) {
      d = i * k + k / 2;
      for (s = 0; s < segs.length; s++) { if (d <= segs[s][1] || s === segs.length - 1) { t = segs[s][1] ? Math.min(1, d / segs[s][1]) : 0; pts.push(segs[s][0](t)); break; } d -= segs[s][1]; }
    }
    return pts;
  }
  function dotsPath(pts, r) { var d = '', i; for (i = 0; i < pts.length; i++) d += 'M' + r1(pts[i][0] - r) + ',' + r1(pts[i][1]) + 'a' + r + ',' + r + ' 0 1 0 ' + (2 * r) + ',0a' + r + ',' + r + ' 0 1 0 ' + (-2 * r) + ',0'; return d; }
  // 直線裁切：沿線取樣，只留在 inside() 裡面的段落（端點再用二分法修準）
  function clipLine(x1, y1, x2, y2, inside) {
    var L = Math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1)), N = Math.max(8, Math.ceil(L / 1.6)), out = '', i, t, inn, prev = false, t0 = 0;
    var pt = function (u) { return [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u]; };
    var edge = function (a, b) { var j, m; for (j = 0; j < 9; j++) { m = (a + b) / 2; var p = pt(m); if (inside(p[0], p[1]) === inside(pt(a)[0], pt(a)[1])) a = m; else b = m; } return (a + b) / 2; };
    for (i = 0; i <= N; i++) {
      t = i / N; var p = pt(t); inn = inside(p[0], p[1]);
      if (inn && !prev) t0 = i ? edge((i - 1) / N, t) : 0;
      if (!inn && prev) { var t1 = edge((i - 1) / N, t), a = pt(t0), b = pt(t1); if (t1 - t0 > .004) out += 'M' + r1(a[0]) + ',' + r1(a[1]) + 'L' + r1(b[0]) + ',' + r1(b[1]); }
      prev = inn;
    }
    if (prev) { var a2 = pt(t0), b2 = pt(1); out += 'M' + r1(a2[0]) + ',' + r1(a2[1]) + 'L' + r1(b2[0]) + ',' + r1(b2[1]); }
    return out;
  }
  function inRR(x, y, b) {
    if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) return false;
    var r = b[4], cx = Math.min(Math.max(x, b[0] + r), b[2] - r), cy = Math.min(Math.max(y, b[1] + r), b[3] - r);
    return (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r;
  }
  // 45° 菱形格（以卡片中心對稱）
  function lattice(step, inside) {
    var d = '', k;
    for (k = -24; k <= 24; k++) {
      d += clipLine(-60, 200 - 210 + k * step, 360, 200 + 210 + k * step, inside);
      d += clipLine(-60, 200 + 210 + k * step, 360, 200 - 210 + k * step, inside);
    }
    return d;
  }

  /* ───────────── 共用圖形 ───────────── */
  // 假面舞會面具（寬 92，中心 0,0）；EYES 用 evenodd 挖洞
  var MASK = 'M-50,-15C-44,-12 -31,-16 -19,-14C-11,-12.6 -5,-8.5 0,-8.5C5,-8.5 11,-12.6 19,-14C31,-16 44,-12 50,-15C49,-1 41,12 25,13.5C14,14.5 7,9.5 0,5C-7,9.5 -14,14.5 -25,13.5C-41,12 -49,-1 -50,-15Z';
  var EYES = 'M7.5,-.5C11.5,-6.5 23,-8.5 32,-5.5C27.5,3 15,5 7.5,-.5ZM-7.5,-.5C-11.5,-6.5 -23,-8.5 -32,-5.5C-27.5,3 -15,5 -7.5,-.5Z';
  var MASK_L = 'M0,-8.5C-5,-8.5 -11,-12.6 -19,-14C-31,-16 -44,-12 -50,-15C-49,-1 -41,12 -25,13.5C-14,14.5 -7,9.5 0,5Z';
  var EYE_L = 'M-7.5,-.5C-11.5,-6.5 -23,-8.5 -32,-5.5C-27.5,3 -15,5 -7.5,-.5Z';
  var MASK_HI = 'M-44,-12.4C-36,-13.6 -27,-14.6 -19.5,-13M44,-12.4C36,-13.6 27,-14.6 19.5,-13';
  function maskArt(fill, line, hi, shade, lw) {
    return P(MASK + EYES, shade, null, 0, EO + ' transform="translate(0 3.2)"') + P(MASK + EYES, fill, line, lw == null ? 1.4 : lw, EO) + P(MASK_HI, 'none', hi, 2.2, op(.85));
  }
  // 撲克牌花色（通用符號，約 20 高，中心 0,0）
  var SUIT = {
    heart: 'M0,8.5C-10,1.6 -12.4,-4.6 -7.6,-8.4C-4.4,-10.8 -1.2,-9.2 0,-6.2C1.2,-9.2 4.4,-10.8 7.6,-8.4C12.4,-4.6 10,1.6 0,8.5Z',
    spade: 'M0,-9.6C-9.8,-2.4 -12.2,2.6 -8.2,6.2C-5.4,8.6 -2.4,7.8 -1.1,5.6L-2.8,10.4H2.8L1.1,5.6C2.4,7.8 5.4,8.6 8.2,6.2C12.2,2.6 9.8,-2.4 0,-9.6Z',
    diamond: 'M0,-10.2C2.6,-5.6 5.4,-2.4 8,0C5.4,2.4 2.6,5.6 0,10.2C-2.6,5.6 -5.4,2.4 -8,0C-5.4,-2.4 -2.6,-5.6 0,-10.2Z',
    club: 'M0,-10A4.6,4.6 0 0 1 3.4,-2.3A4.6,4.6 0 1 1 1.2,5.2L2.8,10.4H-2.8L-1.2,5.2A4.6,4.6 0 1 1 -3.4,-2.3A4.6,4.6 0 0 1 0,-10Z'
  };
  function suit(k, x, y, s, f, r, o) { return G(at(x, y, s, r), P(SUIT[k], f), op(o)); }
  // 蝴蝶結（寬約 64，中心 0,0）
  function bow(c, cd, cl) {
    return P('M-3,3C-9,11 -14,18 -19,26L-11,25L-7,31C-3,22 -1,13 1,5Z', cd) + P('M3,3C9,11 14,18 19,26L11,25L7,31C3,22 1,13 -1,5Z', cd) +
      P('M-3,-1C-13,-14 -30,-17 -32,-6C-34,5 -17,7 -3,3Z', c) + P('M3,-1C13,-14 30,-17 32,-6C34,5 17,7 3,3Z', c) +
      P('M-6,0C-13,-7 -22,-9 -25,-4C-21,-5 -14,-3 -6,1Z', cd, null, 0, op(.75)) + P('M6,0C13,-7 22,-9 25,-4C21,-5 14,-3 6,1Z', cd, null, 0, op(.75)) +
      P('M-27,-9C-25,-12 -21,-13 -18,-12', 'none', cl, 1.6, op(.8)) + P('M27,-9C25,-12 21,-13 18,-12', 'none', cl, 1.6, op(.8)) +
      Re(-5.5, -5, 11, 10, 3.5, c, cd, 1.2) + P('M-2.6,-2.6H1.4', 'none', cl, 1.2, op(.8));
  }
  // 包裝糖果（橫放，寬約 100，中心 0,0）
  function candy(c, cd, wrap, wrapD, stripe) {
    return P('M-24,-4L-47,-19C-43,-7 -43,7 -47,19L-24,4Z', wrap, wrapD, 1.2) + P('M24,-4L47,-19C43,-7 43,7 47,19L24,4Z', wrap, wrapD, 1.2) +
      P('M-28,-1L-42,-11M-28,1L-42,11M28,-1L42,-11M28,1L42,11', 'none', wrapD, 1, op(.7)) +
      El(0, 0, 29, 22, c, cd, 1.4) + P('M-27,6C-18,18 14,21 27,7C22,20 -18,23 -27,6Z', cd, null, 0, op(.55)) +
      P('M-16,-18C-8,-6 -8,8 -16,19M0,-22C8,-10 8,10 0,22M16,-19C24,-7 24,7 17,18', 'none', stripe, 3.2, op(.85)) +
      El(-11, -11, 7, 3.4, '#FFFFFF', null, 0, ' transform="rotate(-24 -11 -11)" opacity=".6"');
  }
  // 放大鏡（鏡片中心 0,0，半徑 10）
  function lens(rim, glass, hi, lw) {
    return P('M7.2,7.2L16,16', 'none', rim, (lw || 2.4) * 2) + Ci(0, 0, 10, glass, rim, lw || 2.4) + P('M-5.6,-3.2A6.4,6.4 0 0 1 -1.6,-6.2', 'none', hi, 1.6, op(.9));
  }
  // 懷錶（中心 0,0，半徑 13）
  function watch(rim, face, ink, lw) {
    return Ci(0, -16.5, 3.2, 'none', rim, lw || 1.6) + Re(-2.6, -14.4, 5.2, 2.8, 1, rim) +
      Ci(0, 0, 13, face, rim, (lw || 1.6) * 1.3) + Ci(0, 0, 10.4, 'none', rim, .6, op(.7)) +
      P('M0,-9.4V-7.6M9.4,0H7.6M0,9.4V7.6M-9.4,0H-7.6', 'none', ink, 1) + P('M0,0L-3.4,-5.4M0,0L5.6,-3.6', 'none', ink, 1.3) + Ci(0, 0, 1.1, ink);
  }

  /* ───────────── 主題 ───────────── */
  var ORDER = ['midnight', 'candy', 'fog', 'neon', 'rabbit', 'school'];
  var TH = {
    midnight: {
      name: '午夜假面', en: 'MIDNIGHT MASQUERADE', tag: '燭光與面具之間，謊言也穿上了禮服。', price: 0, dark: true,
      vars: {
        '--uc-bg': '#15111F', '--uc-bg2': '#1E1830', '--uc-card': '#292136', '--uc-card2': '#342A44', '--uc-brand': '#C5ABE7', '--uc-gold': '#D6B77E',
        '--uc-text': '#F1EAF8', '--uc-mute': '#ADA1C2', '--uc-line': 'rgba(197,171,231,.22)', '--uc-civ': '#7FA7E6', '--uc-spy': '#E3637B',
        '--uc-blank': '#EEE8F2', '--uc-table': '#2C2040', '--uc-glow': 'rgba(197,171,231,.42)', '--uc-ink': '#1A1426'
      }
    },
    candy: {
      name: '糖果密語', en: 'CANDY WHISPER', tag: '甜甜的悄悄話裡，藏著一顆酸糖。', price: 120, dark: false,
      vars: {
        '--uc-bg': '#FFF4F7', '--uc-bg2': '#FBE5EE', '--uc-card': '#FFFFFF', '--uc-card2': '#FCEEF4', '--uc-brand': '#C02C67', '--uc-gold': '#89601F',
        '--uc-text': '#47293F', '--uc-mute': '#7A5A71', '--uc-line': 'rgba(214,110,154,.24)', '--uc-civ': '#2969B2', '--uc-spy': '#C32D4D',
        '--uc-blank': '#6F6092', '--uc-table': '#F8D9E5', '--uc-glow': 'rgba(228,138,174,.42)', '--uc-ink': '#FFFFFF'
      }
    },
    fog: {
      name: '霧都偵探', en: 'FOGGY DETECTIVE', tag: '煤氣燈下霧氣未散，真相只差一步。', price: 180, dark: true,
      vars: {
        '--uc-bg': '#161A20', '--uc-bg2': '#1F252D', '--uc-card': '#262D37', '--uc-card2': '#303844', '--uc-brand': '#A9BDCF', '--uc-gold': '#CDA56C',
        '--uc-text': '#EFE8DC', '--uc-mute': '#A7AFB8', '--uc-line': 'rgba(169,189,207,.2)', '--uc-civ': '#82A9D6', '--uc-spy': '#DF7781',
        '--uc-blank': '#ECE6DC', '--uc-table': '#3B2A20', '--uc-glow': 'rgba(240,196,120,.36)', '--uc-ink': '#161A20'
      }
    },
    neon: {
      name: '新霓市情報局', en: 'NEON INTEL BUREAU', tag: '機密檔案已解鎖——內鬼就在頻道裡。', price: 180, dark: true,
      vars: {
        '--uc-bg': '#090B12', '--uc-bg2': '#0F1421', '--uc-card': '#141A29', '--uc-card2': '#1B2336', '--uc-brand': '#36E2F0', '--uc-gold': '#FF5CB8',
        '--uc-text': '#E6F7FF', '--uc-mute': '#93A8BF', '--uc-line': 'rgba(54,226,240,.24)', '--uc-civ': '#4D9DFF', '--uc-spy': '#FF3B6B',
        '--uc-blank': '#E8F1F7', '--uc-table': '#0C1220', '--uc-glow': 'rgba(54,226,240,.45)', '--uc-ink': '#061016'
      }
    },
    rabbit: {
      name: '白兔的謊言', en: "WHITE RABBIT'S LIE", tag: '懷錶滴答作響，兔子說的話能信幾分？', price: 150, dark: false,
      vars: {
        '--uc-bg': '#FBF6EF', '--uc-bg2': '#F3E8DE', '--uc-card': '#FFFDF8', '--uc-card2': '#F6EDE4', '--uc-brand': '#9E4F62', '--uc-gold': '#806232',
        '--uc-text': '#3D2A2F', '--uc-mute': '#75606A', '--uc-line': 'rgba(170,85,105,.22)', '--uc-civ': '#406A9B', '--uc-spy': '#B42E43',
        '--uc-blank': '#6F6378', '--uc-table': '#EFE1D3', '--uc-glow': 'rgba(196,111,132,.34)', '--uc-ink': '#FFFFFF'
      }
    },
    school: {
      name: '放學後的秘密', en: 'AFTER-SCHOOL SECRET', tag: '夕陽染紅教室，紙條上寫著誰的秘密？', price: 120, dark: true,
      vars: {
        '--uc-bg': '#17172E', '--uc-bg2': '#211F3D', '--uc-card': '#282848', '--uc-card2': '#333356', '--uc-brand': '#F2A65A', '--uc-gold': '#F6CF7A',
        '--uc-text': '#F5F0E6', '--uc-mute': '#B0AECB', '--uc-line': 'rgba(242,166,90,.22)', '--uc-civ': '#78A9EE', '--uc-spy': '#EC697A',
        '--uc-blank': '#F2EDE4', '--uc-table': '#9A6440', '--uc-glow': 'rgba(242,166,90,.4)', '--uc-ink': '#1E1730'
      }
    }
  };
  var THEMES = [];
  ORDER.forEach(function (id) {
    var t = TH[id];
    t.id = id;
    THEMES.push({ id: id, name: t.name, en: t.en, tag: t.tag, vars: t.vars, price: t.price, dark: t.dark });
  });
  function tid(id) { return TH[id] ? id : 'midnight'; }
  function theme(id) { var k = tid(id), i; for (i = 0; i < THEMES.length; i++) if (THEMES[i].id === k) return THEMES[i]; return THEMES[0]; }

  /* ───────────── 卡面配色與各主題的框、徽記、卡背 ─────────────
   * dark：卡面本身是深色（字用淺色）；bgF／bgB：正面／卡背的 CSS 底（都用百分比，任何大小都等比例）。 */
  var ART = {};

  /* —— 午夜假面：天鵝絨紫＋香檳金花飾 —— */
  ART.midnight = {
    dark: 1,
    bgF: 'radial-gradient(64% 38% at 50% 52%,rgba(214,183,126,.16),rgba(214,183,126,0) 100%),radial-gradient(120% 58% at 50% -6%,rgba(197,171,231,.24),rgba(197,171,231,0) 72%),linear-gradient(168deg,#362B46 0%,#281F35 52%,#1C1627 100%)',
    bgB: 'radial-gradient(58% 44% at 50% 50%,rgba(160,116,222,.36),rgba(160,116,222,0) 100%),linear-gradient(155deg,#3E2E59 0%,#2B2041 48%,#1B1428 100%)',
    ink: '#FBF6FF', inkSh: 'rgba(8,4,16,.62)', cap: '#D6B77E', g: '#D6B77E', gD: '#8E7249', gL: '#F7E9C8', plate: '#211830',
    pearl: '#F1EBF7', pearlD: '#A99CBF', hole: 'rgba(255,255,255,.035)',
    frame: function (f) {
      var g = f.g;
      return Re(12, 12, 276, 376, 22, 'none', g, 1.6) + Re(19, 19, 262, 362, 16, 'none', g, .7, op(.5)) +
        corners(dia(33, 33, 6.4, g) + dia(33, 33, 2.4, f.plate) + P('M43,27H98M27,43V98', 'none', g, 1.2) + P('M43,35H74M35,43V74', 'none', g, .7, op(.7)) +
          spk(52, 52, 5, g, .5) + Ci(103, 27, 1.8, g) + Ci(27, 103, 1.8, g) + dia(80, 35, 2, g, op(.8)) + dia(35, 80, 2, g, op(.8)));
    },
    top: function (f) {
      return G(at(150, 68, .52), maskArt(f.g, f.gD, f.gL, f.gD, 2)) + P('M84,68H116M184,68H216', 'none', f.g, .9, op(.8)) + dia(79, 68, 3.2, f.g) + dia(221, 68, 3.2, f.g);
    },
    capDeco: function (f, x0, x1, y) { return P('M' + r1(x0 - 30) + ',' + y + 'H' + r1(x0) + 'M' + r1(x1) + ',' + y + 'H' + r1(x1 + 30), 'none', f.g, .8, op(.7)) + dia(x0 - 34, y, 2.6, f.g) + dia(x1 + 34, y, 2.6, f.g); },
    flourish: function (f, y) { return P('M104,' + y + 'C118,' + (y - 6) + ' 132,' + (y - 6) + ' 142,' + y + 'M196,' + y + 'C182,' + (y - 6) + ' 168,' + (y - 6) + ' 158,' + y, 'none', f.g, .9, op(.75)) + dia(150, y, 3.4, f.g); },
    back: function (f) {
      var g = f.g, s = '';
      var inside = function (x, y) {
        if (!inRR(x, y, [24, 24, 276, 376, 12])) return false;
        if (Math.pow((x - 150) / 86, 2) + Math.pow((y - 200) / 116, 2) < 1) return false;
        var cx = x < 150 ? 24 : 276, cy = y < 200 ? 24 : 376;
        return (x - cx) * (x - cx) + (y - cy) * (y - cy) > 50 * 50;
      };
      s += P(lattice(26, inside), 'none', g, .6, op(.22));
      s += twin(spk(98, 124, 3.2, f.gL, .8) + spk(202, 72, 2.6, f.gL, .7) + spk(46, 200, 3, f.gL, .7) + spk(236, 150, 2.4, g, .8));
      s += Re(10, 10, 280, 380, 24, 'none', g, 2) + Re(17, 17, 266, 366, 18, 'none', g, .8, op(.6));
      var fan = '', i, a, c = 24;
      fan += P('M' + (c + 36) + ',' + c + 'A36,36 0 0 1 ' + c + ',' + (c + 36), 'none', g, 1.2) + P('M' + (c + 26) + ',' + c + 'A26,26 0 0 1 ' + c + ',' + (c + 26), 'none', g, .8);
      for (i = 1; i < 6; i++) { a = i / 6 * PI / 2; fan += P('M' + r1(c + 9 * Math.cos(a)) + ',' + r1(c + 9 * Math.sin(a)) + 'L' + r1(c + 26 * Math.cos(a)) + ',' + r1(c + 26 * Math.sin(a)), 'none', g, .8); }
      fan += dia(c + 32, c + 32, 3.6, g) + Ci(c + 44, c, 1.6, g) + Ci(c, c + 44, 1.6, g);
      s += corners(fan);
      // 中央橢圓徽章：上下兩張面具（180° 對稱，從桌子哪一邊看都是正的）
      s += El(150, 200, 78, 108, f.plate, g, 2.2) + El(150, 200, 71, 101, 'none', g, 1, ' stroke-dasharray=".2 4.2"');
      s += dia(150, 90, 5.4, g) + dia(150, 310, 5.4, g) + dia(70, 200, 4.4, g) + dia(230, 200, 4.4, g);
      var mk = maskArt(g, f.gD, f.gL, '#120C1C', 1.2) + dia(0, -11.5, 2.8, f.gL) + spk(-55, -19, 4.4, f.gL, .9) + spk(55, -19, 4.4, f.gL, .9) + Ci(-50, -24, 1.2, g) + Ci(50, -24, 1.2, g);
      s += G('translate(150 158) scale(1.1)', mk) + G('translate(150 242) rotate(180) scale(1.1)', mk);
      s += P('M94,200H140M160,200H206', 'none', g, 1) + dia(150, 200, 5.6, g) + Ci(90, 200, 1.6, g) + Ci(210, 200, 1.6, g);
      s += twin(Tx(150, 62, 'UNDERCOVER', 11.5, g, { ls: .42, wt: 700 }) + P('M112,74H188', 'none', g, .6, op(.6)));
      return s;
    }
  };

  /* —— 糖果密語：粉彩糖果、蕾絲花邊、緞帶 —— */
  ART.candy = {
    dark: 0,
    bgF: 'radial-gradient(66% 38% at 50% 52%,rgba(255,206,224,.6),rgba(255,206,224,0) 100%),repeating-linear-gradient(135deg,rgba(228,138,174,.045) 0 2.6%,rgba(228,138,174,0) 2.6% 5.2%),linear-gradient(170deg,#FFFFFF 0%,#FFF6FA 58%,#FCE8F1 100%)',
    bgB: 'radial-gradient(56% 42% at 50% 50%,rgba(255,240,246,.5),rgba(255,240,246,0) 100%),repeating-linear-gradient(135deg,rgba(255,255,255,.17) 0 2.4%,rgba(255,255,255,0) 2.4% 4.8%),linear-gradient(158deg,#F4A3C4 0%,#E383AE 50%,#CC6C9F 100%)',
    ink: '#4A2B43', inkSh: 'rgba(236,140,180,.38)', cap: '#C2638F', g: '#E48AAE', gD: '#C9679A', gL: '#FFFFFF', mint: '#9FD8C5', mintD: '#6CB8A2', lilac: '#CDB8F0', lilacD: '#A68CD6', gold: '#D9A54C',
    pearl: '#FFFFFF', pearlD: '#B4A8C8', hole: 'rgba(180,160,210,.08)',
    frame: function (f) {
      return Re(11, 11, 278, 378, 24, 'none', f.g, 2) + P(dotsPath(rrPts(19, 19, 281, 381, 16, 12.6), 5), f.g, null, 0, op(.22)) +
        Re(29, 29, 242, 342, 10, 'none', f.g, 1.6, ' stroke-dasharray="0 6.2"' + op(.6)) +
        corners(spk(44, 46, 6, f.mint) + spk(56, 36, 3, f.lilac) + Ci(38, 60, 1.8, f.gold, null, 0, op(.8)));
    },
    top: function (f) { return G(at(150, 64, .62), bow(f.g, f.gD, '#FFFFFF')) + Ci(110, 66, 2, f.lilac) + Ci(190, 66, 2, f.lilac) + Ci(98, 66, 1.4, f.mint) + Ci(202, 66, 1.4, f.mint); },
    capDeco: function (f, x0, x1, y) { return P(SUIT.heart, f.g, null, 0, ' transform="' + at(x0 - 8, y + .5, .42) + '"') + P(SUIT.heart, f.g, null, 0, ' transform="' + at(x1 + 8, y + .5, .42) + '"') + Ci(x0 - 20, y, 1.4, f.lilac) + Ci(x1 + 20, y, 1.4, f.lilac); },
    flourish: function (f, y) { return P('M118,' + y + 'H136M164,' + y + 'H182', 'none', f.g, 1.6, ' stroke-dasharray="0 5"') + spk(150, y, 4.6, f.gold, .9); },
    back: function (f) {
      var s = '', W = '#FFFFFF';
      s += P(dotsPath(rrPts(16, 16, 284, 384, 18, 12.4), 5.4), W, null, 0, op(.9)) + Re(10, 10, 280, 380, 24, 'none', W, 2.2) +
        Re(30, 30, 240, 340, 12, 'none', W, 1.8, ' stroke-dasharray="0 6.4"' + op(.75));
      s += twin(spk(66, 82, 8, W, .95) + spk(84, 66, 3.6, f.mint) + spk(232, 104, 5.4, W, .85) + spk(64, 300, 4.2, f.mint, .9) + spk(242, 248, 3.6, W, .8) +
        spk(98, 128, 3, W, .7) + Ci(214, 70, 2.2, W, null, 0, op(.85)) + Ci(54, 178, 1.8, f.gold) + Ci(246, 178, 1.6, W, null, 0, op(.8)));
      // 中央：蕾絲圓章＋糖果＋上下兩個蝴蝶結
      s += Ci(150, 200, 70, rgba('#B9488A', .25)) + Ci(150, 200, 64, '#FFF6FA', f.gold, 2.4) + Ci(150, 200, 57, 'none', f.g, 1.6, ' stroke-dasharray="0 5.2"');
      s += P(dotsPath((function () { var a = [], i; for (i = 0; i < 28; i++) a.push([150 + 70 * Math.cos(i / 28 * 2 * PI), 200 + 70 * Math.sin(i / 28 * 2 * PI)]); return a; })(), 4.6), W, null, 0, op(.95));
      s += G(at(150, 202, 1.02), candy('#F08DB5', '#D9689A', f.lilac, f.lilacD, '#FFFFFF'));
      s += twin(G(at(150, 130, .9), bow(f.mint, f.mintD, '#FFFFFF')));
      s += twin(Tx(150, 58, 'UNDERCOVER', 11.5, W, { ls: .42, wt: 700, ex: op(.95) }));
      return s;
    }
  };

  /* —— 霧都偵探：泛黃紙、黃銅框、煤氣燈與霧 —— */
  ART.fog = {
    dark: 0,
    bgF: 'radial-gradient(78% 62% at 50% 44%,#F8F1E2 0%,#EFE3CB 56%,#E0CCA8 100%)',
    bgB: 'radial-gradient(56% 40% at 50% 50%,rgba(240,196,120,.3),rgba(240,196,120,0) 100%),radial-gradient(90% 30% at 50% 0%,rgba(190,210,225,.16),rgba(190,210,225,0) 100%),linear-gradient(165deg,#566878 0%,#3E4C5B 50%,#2A3440 100%)',
    ink: '#33281D', inkSh: 'rgba(120,88,48,.22)', cap: '#86643A', g: '#A8823F', gD: '#6F5326', gL: '#EAD3A2', fogc: '#7F93A6', bg2: '#D6B57C',
    pearl: '#FFFBF3', pearlD: '#A89C88', hole: 'rgba(120,100,70,.07)',
    notch: function (i, r) { // 內凹圓角的框（維多利亞風），i＝內縮
      var x0 = i, y0 = i, x1 = 300 - i, y1 = 400 - i;
      return 'M' + (x0 + r) + ',' + y0 + 'H' + (x1 - r) + 'A' + r + ',' + r + ' 0 0 0 ' + x1 + ',' + (y0 + r) + 'V' + (y1 - r) + 'A' + r + ',' + r + ' 0 0 0 ' + (x1 - r) + ',' + y1 +
        'H' + (x0 + r) + 'A' + r + ',' + r + ' 0 0 0 ' + x0 + ',' + (y1 - r) + 'V' + (y0 + r) + 'A' + r + ',' + r + ' 0 0 0 ' + (x0 + r) + ',' + y0 + 'Z';
    },
    frame: function (f) {
      var g = f.g;
      return Ci(62, 318, 9, '#8A6234', null, 0, op(.06)) + Ci(246, 92, 6, '#8A6234', null, 0, op(.07)) + Ci(226, 338, 4, '#8A6234', null, 0, op(.06)) + Ci(80, 120, 3.4, '#8A6234', null, 0, op(.06)) +
        P(f.notch(13, 22), 'none', g, 1.8) + P(f.notch(19, 18), 'none', g, .7, op(.8)) +
        corners(dia(22, 22, 4.2, g) + P('M38,27H58M27,38V58', 'none', g, .9, op(.8)) + Ci(62, 27, 1.5, g) + Ci(27, 62, 1.5, g));
    },
    top: function (f) { return G(at(146, 63, .95), lens(f.ink, rgba('#B9CCDA', .35), '#FFFFFF', 2.2)) + P('M88,66H124M176,66H212', 'none', f.g, .9) + Ci(84, 66, 1.8, f.g) + Ci(216, 66, 1.8, f.g); },
    capDeco: function (f, x0, x1, y) { return P('M' + r1(x0 - 28) + ',' + y + 'H' + r1(x0) + 'M' + r1(x1) + ',' + y + 'H' + r1(x1 + 28), 'none', f.g, .8) + Ci(x0 - 32, y, 1.6, f.g) + Ci(x1 + 32, y, 1.6, f.g); },
    flourish: function (f, y) { return P('M112,' + y + 'H140M160,' + y + 'H188', 'none', f.g, .9) + Ci(150, y, 2.6, 'none', f.g, 1) ; },
    back: function (f) {
      var s = '', b = f.bg2, W = '#FFFFFF';
      s += twin(P('M-10,112C40,96 92,124 150,110S252,92 310,108', 'none', W, 18, op(.05)) + P('M-10,150C60,166 110,140 170,152S262,170 310,150', 'none', W, 12, op(.045)) + P('M-10,74C50,64 120,84 180,72S270,60 310,70', 'none', W, 9, op(.04)));
      s += P(f.notch(10, 24), 'none', b, 2) + P(f.notch(17, 19), 'none', b, .8, op(.75));
      s += corners(dia(20, 20, 4.6, b) + P('M36,26H60M26,36V60', 'none', b, 1, op(.8)) + Ci(64, 26, 1.6, b) + Ci(26, 64, 1.6, b) + spk(42, 42, 4, b, .8));
      // 中央：黃銅圓章＋鏡片裡的一隻眼（180° 對稱）
      var tk = '', i, a, r0, r2;
      for (i = 0; i < 24; i++) { a = i / 24 * 2 * PI; r0 = i % 6 === 0 ? 55 : 58; r2 = 62; tk += 'M' + r1(150 + r0 * Math.cos(a)) + ',' + r1(200 + r0 * Math.sin(a)) + 'L' + r1(150 + r2 * Math.cos(a)) + ',' + r1(200 + r2 * Math.sin(a)); }
      s += Ci(150, 200, 70, rgba('#141A21', .35)) + Ci(150, 200, 67, '#2E3946', b, 2.4) + P(tk, 'none', b, 1, op(.75)) + Ci(150, 200, 52, 'none', b, .8, op(.7));
      s += dia(150, 124, 5, b) + dia(150, 276, 5, b) + dia(74, 200, 4.4, b) + dia(226, 200, 4.4, b);
      s += Ci(150, 200, 41, rgba('#C9DCEA', .12), b, 4) + Ci(150, 200, 36.5, 'none', '#F2DDB0', .8, op(.6));
      s += P('M112,200Q150,172 188,200Q150,228 112,200Z', rgba('#F2E6CF', .16), b, 1.6) + Ci(150, 200, 11.5, '#8FA7BC', b, 1.2) + Ci(150, 200, 4.6, '#1C232C') + Ci(146.4, 196.6, 2, '#FFFFFF', null, 0, op(.85));
      s += twin(P('M124,176A36,36 0 0 1 142,166', 'none', W, 2.6, op(.42)) + P('M122,184A33,33 0 0 1 126,178', 'none', W, 2.2, op(.3)));
      s += twin(Tx(150, 60, 'UNDERCOVER', 11.5, b, { ls: .42, wt: 700 }) + P('M120,72H180', 'none', b, .6, op(.55)));
      return s;
    }
  };

  /* —— 新霓市情報局：霓虹青／洋紅、HUD 線、機密印章 —— */
  ART.neon = {
    dark: 1,
    bgF: 'radial-gradient(62% 34% at 50% 52%,rgba(54,226,240,.15),rgba(54,226,240,0) 100%),radial-gradient(100% 40% at 50% 104%,rgba(255,92,184,.18),rgba(255,92,184,0) 100%),linear-gradient(165deg,#162238 0%,#0E1526 55%,#0A0F1C 100%)',
    bgB: 'radial-gradient(54% 40% at 50% 50%,rgba(54,226,240,.22),rgba(54,226,240,0) 100%),radial-gradient(90% 34% at 50% 0%,rgba(255,92,184,.18),rgba(255,92,184,0) 100%),radial-gradient(90% 34% at 50% 100%,rgba(255,92,184,.18),rgba(255,92,184,0) 100%),linear-gradient(160deg,#131C30 0%,#0C1222 55%,#080C17 100%)',
    ink: '#F2FDFF', inkSh: 'rgba(0,0,0,.55)', cap: '#5EEAF4', g: '#36E2F0', gD: '#1B7F8C', gL: '#C8FBFF', mag: '#FF5CB8',
    pearl: '#EAF6FB', pearlD: '#7F98AD', hole: 'rgba(54,226,240,.05)', glow: 1,
    grid: function (x0, y0, x1, y1, st) { var d = '', v; for (v = x0 + st; v < x1; v += st) d += 'M' + v + ',' + y0 + 'V' + y1; for (v = y0 + st; v < y1; v += st) d += 'M' + x0 + ',' + v + 'H' + x1; return d; },
    brk: function (g, w) { return P('M21,64V31Q21,21 31,21H64', 'none', g, w * 3.2, op(.16)) + P('M21,64V31Q21,21 31,21H64', 'none', g, w); },
    frame: function (f) {
      var g = f.g, t = '', y;
      for (y = 152; y <= 248; y += 12) t += 'M14,' + y + 'H' + (y === 200 ? 24 : 19) + 'M286,' + y + 'H' + (y === 200 ? 276 : 281);
      return P(f.grid(20, 20, 280, 380, 26), 'none', g, .6, op(.07)) + Re(12, 12, 276, 376, 20, 'none', g, .9, op(.45)) + corners(f.brk(g, 2)) + P(t, 'none', g, 1, op(.6)) +
        corners(Ci(30, 30, 1.6, f.mag) + P('M70,21H84', 'none', f.mag, 2, op(.8)));
    },
    top: function (f) {
      return Re(104, 52, 92, 21, 3, rgba(f.mag, .1), f.mag, 1.2) + Tx(150, 66.4, 'TOP SECRET', 10, f.mag, { ls: .22, wt: 700, fam: ROUND }) +
        P('M84,62.5H98M202,62.5H216', 'none', f.g, 1.2, op(.7)) + Ci(80, 62.5, 1.6, f.g) + Ci(220, 62.5, 1.6, f.g);
    },
    capDeco: function (f, x0, x1, y) { return P('M' + r1(x0 - 26) + ',' + y + 'H' + r1(x0 - 6) + 'M' + r1(x1 + 6) + ',' + y + 'H' + r1(x1 + 26), 'none', f.g, 1.2, op(.75)) + Re(x0 - 32, y - 2.5, 5, 5, 1, f.mag) + Re(x1 + 27, y - 2.5, 5, 5, 1, f.mag); },
    flourish: function (f, y) { return P('M104,' + y + 'H140M160,' + y + 'H196', 'none', f.g, 1, op(.6)) + Re(146.5, y - 3.5, 7, 7, 1, 'none', f.mag, 1.2, ' transform="rotate(45 150 ' + y + ')"'); },
    back: function (f) {
      var g = f.g, m = f.mag, s = '';
      var inside = function (x, y) { return inRR(x, y, [20, 20, 280, 380, 14]) && Math.pow((x - 150) / 92, 2) + Math.pow((y - 200) / 92, 2) > 1; };
      var gl = '', v;
      for (v = 20; v <= 280; v += 20) gl += clipLine(v, 0, v, 400, inside);
      for (v = 20; v <= 380; v += 20) gl += clipLine(0, v, 300, v, inside);
      s += P(gl, 'none', g, .6, op(.09));
      s += twin(P('M40,110H76L90,96H128M60,140H96L108,152H120M232,74V100L246,114', 'none', g, 1.1, op(.4)) + Ci(128, 96, 2.2, g) + Ci(120, 152, 2, m) + Ci(40, 110, 2, g) + Ci(246, 114, 2, g, null, 0, op(.6)));
      s += Re(10, 10, 280, 380, 22, 'none', g, 1.4, op(.8)) + Re(17, 17, 266, 366, 16, 'none', m, .8, op(.6)) + corners(f.brk(g, 2.4));
      // 中央：準星＋眼睛
      s += Ci(150, 200, 64, 'none', g, 6, op(.12)) + Ci(150, 200, 64, rgba('#061018', .5), g, 1.6) + Ci(150, 200, 52, 'none', g, .9, ' stroke-dasharray="7 4"' + op(.7));
      s += P('M150,122V136M150,264V278M72,200H86M214,200H228', 'none', g, 2);
      s += twin(P('M199.5,150.5A70,70 0 0 1 220,200', 'none', m, 7, op(.16)) + P('M199.5,150.5A70,70 0 0 1 220,200', 'none', m, 2.2));
      s += P('M108,200Q150,166 192,200Q150,234 108,200Z', 'none', g, 6, op(.14)) + P('M108,200Q150,166 192,200Q150,234 108,200Z', rgba(g, .06), g, 2) +
        Ci(150, 200, 14, rgba(m, .18), m, 2) + Ci(150, 200, 5.4, g) + Ci(146, 196, 1.8, '#FFFFFF');
      var stamp = G('translate(150 64) rotate(-5)', Re(-60, -12, 120, 24, 3, rgba(m, .08), m, 1.6) + Re(-56, -8.5, 112, 17, 2, 'none', m, .6, op(.6)) + Tx(0, 4.6, 'CLASSIFIED', 12.5, m, { ls: .2, wt: 700, fam: ROUND }));
      s += twin(stamp);
      return s;
    }
  };

  /* —— 白兔的謊言：奶油色、玫瑰、懷錶、撲克牌花色 —— */
  ART.rabbit = {
    dark: 0,
    bgF: 'radial-gradient(66% 38% at 50% 52%,rgba(244,204,212,.45),rgba(244,204,212,0) 100%),linear-gradient(170deg,#FFFDF8 0%,#FBF3E9 58%,#F3E5D6 100%)',
    bgB: 'radial-gradient(56% 42% at 50% 50%,rgba(255,220,206,.32),rgba(255,220,206,0) 100%),linear-gradient(158deg,#C0687A 0%,#A14E61 50%,#7F3748 100%)',
    ink: '#3D2A2F', inkSh: 'rgba(196,111,132,.26)', cap: '#A9566A', g: '#C46F84', gD: '#8E3F52', gL: '#FFF4EA', gold: '#B8914F', goldL: '#E8CC8E', navy: '#3E4A6B', cream: '#FFF3E6',
    pearl: '#FFFFFF', pearlD: '#B2A6AE', hole: 'rgba(196,111,132,.06)',
    frame: function (f) {
      return Re(11, 11, 278, 378, 22, 'none', f.g, 1.8) + Re(18, 18, 264, 364, 16, 'none', f.gold, .8, op(.8)) +
        suit('heart', 38, 44, .78, f.g) + suit('spade', 262, 44, .78, f.navy) + suit('club', 38, 356, .78, f.navy, 180) + suit('diamond', 262, 356, .78, f.g) +
        corners(P('M30,70V60M60,30H70', 'none', f.gold, .8, op(.7)));
    },
    top: function (f) { return G(at(150, 68, 1.05), watch(f.gold, '#FFFBF5', f.gD, 1.4)) + P('M134,64C118,60 104,66 90,64M166,64C182,60 196,66 210,64', 'none', f.gold, 1.4, ' stroke-dasharray="0 3.6"') + Ci(86, 64, 1.8, f.g) + Ci(214, 64, 1.8, f.g); },
    capDeco: function (f, x0, x1, y) { return suit('heart', x0 - 10, y, .36, f.g) + suit('spade', x1 + 10, y, .36, f.navy) + P('M' + r1(x0 - 34) + ',' + y + 'H' + r1(x0 - 18) + 'M' + r1(x1 + 18) + ',' + y + 'H' + r1(x1 + 34), 'none', f.gold, .8); },
    flourish: function (f, y) { return P('M112,' + y + 'H140M160,' + y + 'H188', 'none', f.gold, .8) + suit('diamond', 150, y, .32, f.g); },
    back: function (f) {
      var c = f.cream, s = '', ks = ['spade', 'heart', 'club', 'diamond'], i, j, x, y, n = 0;
      for (j = 0; j < 11; j++) for (i = 0; i < 7; i++) {
        x = 26 + i * 41 + (j % 2 ? 20.5 : 0); y = 34 + j * 33.2;
        if (x > 268) continue;
        if (Math.pow((x - 150) / 98, 2) + Math.pow((y - 196) / 128, 2) < 1) continue;
        if ((x < 60 || x > 240) && (y < 66 || y > 334)) continue;
        s += suit(ks[n++ % 4], x, y, .62, c, y < 200 ? 0 : 180, .16);
      }
      s += Re(10, 10, 280, 380, 24, 'none', c, 1.8, op(.9)) + Re(17, 17, 266, 366, 18, 'none', f.goldL, .9, op(.85));
      s += corners(suit('heart', 34, 34, .62, c, -45, .9) + P('M50,24H68M24,50V68', 'none', f.goldL, 1, op(.8)) + Ci(72, 24, 1.6, f.goldL) + Ci(24, 72, 1.6, f.goldL));
      // 中央：懷錶（快到十二點），兔耳朵從錶後面探出來
      var ear = function (sx) { return G('translate(150 152) scale(' + sx + ' 1) rotate(-12)', P('M-10,6C-17,-22 -15,-50 -6,-60C3,-50 4,-22 -1,6Z', '#FFFBF5', f.gD, 1.4) + P('M-8,-2C-12,-22 -11,-42 -6,-50C-1,-42 -1,-22 -3,-2Z', '#F2B9C4')); };
      s += ear(1) + ear(-1);
      s += Ci(150, 214, 68, rgba('#4A1E2A', .28)) + Ci(150, 140, 7.4, 'none', f.goldL, 2.4) + Re(143, 144, 14, 8, 2.4, f.goldL, f.gD, 1);
      s += Ci(150, 212, 62, f.goldL, f.gD, 1.6) + Ci(150, 212, 56, '#FFFBF5', f.gold, 1.2) + Ci(150, 212, 49, 'none', f.g, .7, op(.6));
      var tk = '', a, r0;
      for (i = 0; i < 12; i++) { a = i / 12 * 2 * PI; r0 = i % 3 === 0 ? 39 : 43; tk += 'M' + r1(150 + r0 * Math.cos(a)) + ',' + r1(212 + r0 * Math.sin(a)) + 'L' + r1(150 + 47 * Math.cos(a)) + ',' + r1(212 + 47 * Math.sin(a)); }
      s += P(tk, 'none', f.gD, 1.6) + suit('heart', 150, 236, .7, f.g, 0, .85);
      s += P('M150,212L141,186M150,212L154,177', 'none', f.navy, 2.2) + Ci(150, 212, 3, f.navy) + Ci(150, 212, 1.2, f.goldL);
      s += P('M108,174A50,50 0 0 1 128,160', 'none', '#FFFFFF', 3, op(.7));
      s += twin(Tx(150, 54, 'UNDERCOVER', 11.5, c, { ls: .42, wt: 700, ex: op(.95) }));
      return s;
    }
  };

  /* —— 放學後的秘密：筆記本紙、夕陽、粉筆、摺好的紙條 —— */
  ART.school = {
    dark: 0,
    bgF: 'linear-gradient(170deg,#FFFDF7 0%,#FBF7EC 58%,#F2EBDA 100%)',
    bgB: 'radial-gradient(100% 30% at 50% 0%,rgba(246,170,92,.55),rgba(246,170,92,0) 100%),radial-gradient(100% 30% at 50% 100%,rgba(246,170,92,.55),rgba(246,170,92,0) 100%),radial-gradient(50% 36% at 50% 50%,rgba(150,140,236,.28),rgba(150,140,236,0) 100%),linear-gradient(180deg,#3B3972 0%,#27264E 50%,#3B3972 100%)',
    ink: '#2C2A55', inkSh: 'rgba(44,42,85,.13)', cap: '#6A6690', g: '#F2A65A', gD: '#C9772E', gL: '#FFE2BF', rule: '#A9C3E8', margin: '#EC8F8C', chalk: '#FFFFFF', gold: '#F6C96A',
    pearl: '#FFFFFF', pearlD: '#ADA8BE', hole: 'rgba(120,130,190,.07)',
    frame: function (f) {
      var d = '', y;
      for (y = 112; y <= 370; y += 26) d += 'M16,' + y + 'H284';
      return P(d, 'none', f.rule, 1, op(.7)) + P('M46,14V386', 'none', f.margin, 1.2, op(.7)) +
        Ci(27, 126, 5.6, rgba('#8A7F64', .16)) + Ci(27, 200, 5.6, rgba('#8A7F64', .16)) + Ci(27, 274, 5.6, rgba('#8A7F64', .16)) +
        P('M250,386L286,350V372Q286,386 272,386Z', '#EDE5D2', rgba('#9A8C6C', .4), .8) + P('M250,386L286,350', 'none', rgba('#9A8C6C', .35), 3, op(.35)) +
        Re(12, 12, 276, 376, 22, 'none', rgba('#9A8C6C', .35), 1);
    },
    top: function (f) {
      return G('translate(150 34) rotate(-4)', Re(-50, -12, 100, 24, 1.4, rgba(f.g, .78)) + P('M-38,-12L-48,12M-22,-12L-32,12M-6,-12L-16,12M10,-12L0,12M26,-12L16,12M42,-12L32,12', 'none', '#FFFFFF', 3, op(.28)) +
        P('M-50,-12l-2,4 2,4 -2,4 2,4 -2,4M50,-12l2,4 -2,4 2,4 -2,4 2,4', 'none', rgba(f.gD, .5), .8)) +
        P(starD(258, 66, 9, 4), 'none', rgba(f.ink, .5), 1.2) + P('M238,82q6,-4 12,0', 'none', rgba(f.ink, .4), 1.2);
    },
    capDeco: function (f, x0, x1, y) { return P('M' + r1(x0 - 30) + ',' + (y + 1) + 'q8,-4 16,0t14,0M' + r1(x1 + 2) + ',' + (y + 1) + 'q8,-4 16,0t14,0', 'none', rgba(f.ink, .4), 1.1); },
    flourish: function (f, y) { return P('M120,' + y + 'q7.5,-5 15,0t15,0t15,0t15,0', 'none', rgba(f.g, .9), 1.8); },
    back: function (f) {
      var s = '', c = f.chalk, d = '', y;
      for (y = 40; y <= 360; y += 24) d += 'M24,' + y + 'H276';
      s += P(d, 'none', c, .8, op(.08)) + P('M52,18V382M248,18V382', 'none', f.g, 1, op(.32));
      s += twin(P(starD(78, 92, 11, 4.8), 'none', c, 1.6, op(.5)) + G(at(228, 86, .7), P(SUIT.heart, 'none', c, 2.2), op(.5)) +
        P('M58,244L84,232L72,256L70,246ZM70,246L84,232', 'none', c, 1.4, op(.45)) + P('M226,148a9,9 0 1 0 8,13a7,7 0 1 1 -8,-13Z', 'none', c, 1.4, op(.42)) +
        spk(104, 66, 4, f.gold, .9) + Ci(236, 118, 1.8, c, null, 0, op(.6)) + Ci(64, 196, 1.6, f.gold));
      s += Re(11, 11, 278, 378, 22, 'none', c, 1.8, op(.85)) + Re(18, 18, 264, 364, 16, 'none', c, 1.2, ' stroke-dasharray="7 5"' + op(.45));
      // 中央：四角摺到中間的紙條＋星星貼紙（180° 對稱）
      var T = [150, 134], R = [216, 200], B = [150, 266], L = [84, 200], C = [150, 200];
      s += P(poly([T, R, B, L]), rgba('#0B0A20', .3), null, 0, ' transform="translate(0 6)"');
      s += P(poly([T, R, C]), '#FFFDF6') + P(poly([R, B, C]), '#ECE3CF') + P(poly([B, L, C]), '#FFFDF6') + P(poly([L, T, C]), '#ECE3CF');
      s += P(poly([T, R, B, L]), 'none', '#CFC3A6', 1.2) + P('M150,134V266M84,200H216', 'none', '#CFC3A6', .9);
      s += P('M100,180H126M100,190H120M174,210H200M180,220H200', 'none', f.rule, 1.2, op(.8));
      s += P(starD(150, 201, 17, 7.4), '#F6C96A', '#D9A040', 1.2) + P(starRight(150, 201, 17, 7.4), '#E9AE46', null, 0, op(.6)) + Ci(145, 195, 2.4, '#FFFFFF', null, 0, op(.8));
      s += twin(Tx(150, 58, 'UNDERCOVER', 11.5, c, { ls: .42, wt: 700, ex: op(.9) }));
      return s;
    }
  };

  /* ───────────── 版面：詞語怎麼排 ───────────── */
  function chars(s) { return String(s).match(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S]/g) || []; }
  function cw(c) { // 估計字寬（em）：寧可估大，字永遠不會超出框
    if (c.length > 1) return 1.1;
    var k = c.charCodeAt(0);
    if (k >= 0xFF61 && k <= 0xFF9F) return .56;
    if (k >= 0x2E80) return 1;
    if (c === ' ') return .3;
    if (/[MWmw@%&]/.test(c)) return .94;
    if (/[A-Z0-9#?$]/.test(c)) return .76;
    if (/[ijlIt.,:;'!|`\-]/.test(c)) return .38;
    if (/[a-z]/.test(c)) return .62;
    return .68;
  }
  function wlen(a, ls) { var w = 0, i; for (i = 0; i < a.length; i++) w += cw(a[i]); return w + ls * Math.max(0, a.length - 1); }
  function alnum(c) { return /[A-Za-z0-9]/.test(c); }
  function trimA(a) { while (a.length && a[0] === ' ') a = a.slice(1); while (a.length && a[a.length - 1] === ' ') a = a.slice(0, -1); return a; }
  var WMAX = 212, LS = .04;
  // 回傳 { lines:[字串], fs }：一行放得下就一行；五個字以上（或太擠）就拆兩行，不在英文單字中間拆
  function layoutWord(w) {
    var s = String(w).replace(/\r/g, '').replace(/[ \t]+/g, ' '), parts, cs, one, i, best = null, L, R, mw, fs2;
    if (s.indexOf('\n') >= 0) {
      parts = s.split('\n').map(function (x) { return trimA(chars(x)); }).filter(function (x) { return x.length; }).slice(0, 2);
      if (parts.length === 2) { mw = Math.max(wlen(parts[0], LS), wlen(parts[1], LS)); return { lines: [parts[0].join(''), parts[1].join('')], fs: Math.min(72, WMAX / mw) }; }
      s = parts.length ? parts[0].join('') : '';
    }
    cs = trimA(chars(s));
    one = { lines: [cs.join('')], fs: Math.min(128, WMAX / Math.max(.5, wlen(cs, LS))) };
    if (cs.length < 3 || one.fs >= 47) return one;
    for (i = 1; i < cs.length; i++) {
      if (alnum(cs[i - 1]) && alnum(cs[i])) continue;
      L = trimA(cs.slice(0, i)); R = trimA(cs.slice(i));
      if (!L.length || !R.length) continue;
      mw = Math.max(wlen(L, LS), wlen(R, LS));
      fs2 = Math.min(72, WMAX / mw) + (cs[i - 1] === ' ' || cs[i] === ' ' ? 1.5 : 0) + (L.length >= R.length ? .5 : 0);
      if (!best || fs2 > best.score) best = { lines: [L.join(''), R.join('')], fs: Math.min(72, WMAX / mw), score: fs2 };
    }
    return best && best.fs > one.fs * 1.15 ? { lines: best.lines, fs: best.fs } : one;
  }
  // 把詞語畫在 (150, cy) 置中；回傳 SVG 字串
  function wordSvg(f, w, cy) {
    var L = layoutWord(w), fs = L.fs, n = L.lines.length, lh = fs * 1.2, s = '', i, y;
    for (i = 0; i < n; i++) {
      y = cy + (i - (n - 1) / 2) * lh + fs * .36;
      if (f.glow) s += Tx(150, y, L.lines[i], fs, 'none', { ls: LS, wt: 900, ex: ' stroke="' + f.g + '" stroke-width="' + r1(fs * .1) + '" opacity=".26"' });
      s += Tx(150, y + Math.max(1.6, fs * .035), L.lines[i], fs, f.inkSh, { ls: LS, wt: 900 }) + Tx(150, y, L.lines[i], fs, f.ink, { ls: LS, wt: 900 });
    }
    return s;
  }
  function captionSvg(f, label, y) {
    var cs = chars(label), n = cs.length || 1, ls = .3, fs = Math.min(17.5, 168 / wlen(cs, ls)), w = wlen(cs, ls) * fs;
    return Tx(150, y + fs * .36, label, fs, f.cap, { fam: ROUND, wt: 700, ls: ls }) + f.capDeco(f, 150 - w / 2 - 9, 150 + w / 2 + 9, y);
  }

  /* ───────────── 樣式（只注入一次） ───────────── */
  var CSS = '.uca-face{position:relative;display:block;width:100%;height:100%;box-sizing:border-box;margin:0;padding:0;border:0;border-radius:10.667%/8%;overflow:hidden;line-height:1;text-align:left;' +
    '-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;background-color:#292136}' +
    '.uca-face>.uca-svg{position:absolute;left:0;top:0;width:100%;height:100%;display:block;overflow:hidden;margin:0;pointer-events:none}' +
    '.uca-ic{display:inline-block;width:1em;height:1em;vertical-align:-.14em;flex:none;overflow:visible}' +
    '.uca-table{display:block;width:100%;height:100%;overflow:visible}';
  var cssDone = false;
  function css() {
    if (cssDone || !D) return;
    try {
      if (!D.getElementById('uca-css')) {
        var st = D.createElement('style');
        st.id = 'uca-css';
        st.textContent = CSS;
        (D.head || D.documentElement).appendChild(st);
      }
      cssDone = true;
    } catch (e) { /* 沒有 DOM：字串照樣能用 */ }
  }
  function svgWrap(inner) {
    return '<svg class="uca-svg" viewBox="0 0 300 400" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><g stroke-linecap="round" stroke-linejoin="round">' + inner + '</g></svg>';
  }
  function wrap(cls, bg, inner, aria) {
    css();
    return '<div class="uca-face ' + cls + '" style="background:' + bg + '" role="img" aria-label="' + esc(aria) + '">' + svgWrap(inner) + '</div>';
  }

  /* ───────────── 卡背 ───────────── */
  var backCache = {};
  function back(themeId) {
    var k = tid(themeId);
    if (!backCache[k]) {
      var a = ART[k], inner = '';
      try { inner = a.back(a); } catch (e) { inner = ''; }
      backCache[k] = wrap('uca-back uca-t-' + k, a.bgB, inner, '牌背');
    }
    css();
    return backCache[k];
  }

  /* ───────────── 詞語卡（正面）／白板卡 ───────────── */
  var frontCache = {}, frontKeys = 0;
  function front(o) {
    if (o == null || typeof o !== 'object') o = { word: o };
    var k = tid(o.themeId || o.theme), w = o.word == null ? '' : String(o.word).replace(/^\s+|\s+$/g, ''), label = o.label == null ? '你的詞語' : String(o.label);
    var key = k + '\u0001' + w + '\u0001' + label;
    if (frontCache[key]) { css(); return frontCache[key]; }
    var a = ART[k], s = '', out;
    try {
      s += a.frame(a) + a.top(a);
      if (w) s += wordSvg(a, w, 206) + a.flourish(a, 298);
      else s += blankCenter(a);
      if (label) s += captionSvg(a, label, 345);
    } catch (e) { s = ''; }
    out = wrap('uca-front uca-t-' + k + (w ? '' : ' uca-blank'), a.bgF, s, w ? (label ? label + '：' : '') + w : '你沒有詞語');
    if (frontKeys++ > 400) { frontCache = {}; frontKeys = 0; }
    frontCache[key] = out;
    return out;
  }
  // 白板：空的珍珠框＋淡淡的「你沒有詞語」
  function blankCenter(f) {
    var p = f.pearl, pd = f.pearlD, s = '';
    var bd = rrPts(60, 146, 240, 266, 24, 10.6);
    s += Re(60, 146, 180, 120, 24, f.hole) + Re(69, 155, 162, 102, 16, 'none', f.dark ? p : pd, .8, op(f.dark ? .45 : .6));
    s += P(dotsPath(bd, 2.5), p, pd, .7) + P(dotsPath(bd.map(function (q) { return [q[0] - .8, q[1] - .8]; }), .8), '#FFFFFF', null, 0, op(.9));
    s += spk(222, 150, 7, f.dark ? p : pd, .75) + spk(232, 166, 3, f.dark ? p : pd, .6) + spk(78, 252, 4.4, f.dark ? p : pd, .55);
    s += Tx(150, 206 + 24 * .36, '你沒有詞語', 24, f.dark ? p : mix(pd, '#000000', .3), { ls: .24, wt: 700, ex: op(f.dark ? .62 : .75) });
    return s;
  }

  /* ───────────── 身分牌 ───────────── */
  var ROLE = { civ: ['平民', 'CIVILIAN'], spy: ['臥底', 'UNDERCOVER'], blank: ['白板', 'BLANK'] };
  var ROLE_ALIAS = { civilian: 'civ', undercover: 'spy', white: 'blank' };
  var SH = 'M150,80C171,90 193,94 213,92C214,147 197,192 150,220C103,192 86,147 87,92C107,94 129,90 150,80Z';
  var SH_L = 'M150,80C129,90 107,94 87,92C86,147 103,192 150,220Z';
  // 卡面上的身份色（介面用的 --uc-civ／--uc-spy 為了文字對比會調深或調淺，卡面維持飽和的原色）
  var FACE_ROLE = {
    midnight: ['#7FA7E6', '#E0506A'], candy: ['#4F8ED6', '#D23C5C'], fog: ['#82A9D6', '#D6525F'],
    neon: ['#4D9DFF', '#FF3B6B'], rabbit: ['#4C7DB5', '#B42E43'], school: ['#78A9EE', '#EA5B6E']
  };
  function roleCols(k, t, f) {
    var fr = FACE_ROLE[k] || FACE_ROLE.midnight, c = { civ: fr[0], spy: fr[1] };
    return {
      civ: c.civ, civD: mix(c.civ, '#0B1630', .38), civL: mix(c.civ, '#FFFFFF', .34), civT: f.dark ? mix(c.civ, '#FFFFFF', .3) : mix(c.civ, '#000000', .28),
      spy: c.spy, spyD: mix(c.spy, '#1A0610', .45), spyL: mix(c.spy, '#FFFFFF', .3), spyT: f.dark ? mix(c.spy, '#FFFFFF', .14) : mix(c.spy, '#000000', .12),
      blankT: f.dark ? f.pearl : mix(f.pearlD, '#000000', .34)
    };
  }
  function civEmblem(f, c) {
    var trim = f.dark ? f.g : (f.gold || f.g), s = '';
    s += P(SH, mix(c.civ, '#000000', .55), null, 0, ' transform="translate(0 5)" opacity=".55"') + P(SH, c.civD, trim, 2.8) + P(SH_L, c.civ) + P(SH, 'none', trim, 2.8);
    s += G('translate(150 150) scale(.84) translate(-150 -150)', P(SH, 'none', c.civL, 1.4, op(.75)));
    s += P('M150,84V216', 'none', trim, .9, op(.5));
    s += P(starD(150, 145, 37, 15.5), mix(c.civ, '#000000', .45), null, 0, ' transform="translate(0 3)" opacity=".5"') + P(starD(150, 145, 37, 15.5), '#F7F4FF', trim, 1.8) + P(starRight(150, 145, 37, 15.5), mix('#F7F4FF', c.civ, .22));
    s += spk(196, 104, 6, '#FFFFFF', .9) + spk(104, 194, 3.6, '#FFFFFF', .6);
    return s;
  }
  function spyEmblem(f, c) {
    var trim = f.dark ? f.g : (f.gold || f.g), s = '';
    var rib = P('M68,128C54,148 62,178 50,212L59,209L62,219C72,190 68,162 80,138Z', c.spyD, trim, .9) + P('M72,132C64,152 68,172 62,194', 'none', c.spyL, 1.1, op(.5));
    s += rib + G('translate(300 0) scale(-1 1)', rib);
    s += G('translate(150 148) scale(1.66)', P(MASK + EYES, '#12070C', null, 0, EO + ' transform="translate(0 3.2)" opacity=".55"') +
      P(MASK + EYES, '#2A1520', null, 0, EO) + P(MASK_L + EYE_L, c.spy, null, 0, EO) + P('M0,-8.5V5', 'none', trim, .7, op(.7)) +
      P(MASK + EYES, 'none', trim, 1.15, EO) + P('M-44,-12.4C-36,-13.6 -27,-14.6 -19.5,-13', 'none', c.spyL, 1.8, op(.9)) + P('M44,-12.4C36,-13.6 27,-14.6 19.5,-13', 'none', '#6B4A5C', 1.4, op(.8)) +
      dia(0, -11.6, 3, trim) + Ci(-47, -12.6, 1.6, trim) + Ci(47, -12.6, 1.6, trim));
    s += spk(214, 96, 5.4, f.dark ? f.gL || '#FFFFFF' : trim, .9) + spk(88, 92, 3, f.dark ? '#FFFFFF' : trim, .6);
    return s;
  }
  function blankEmblem(f) {
    var p = f.pearl, pd = f.pearlD, s = '', i, a, x, y;
    // 橢圓鏡框（下緣和「白板」兩字之間留一點空）
    s += El(150, 142, 58, 72, f.hole) + El(150, 142, 58, 72, 'none', pd, 12) + El(150, 142, 58, 72, 'none', p, 8.8) + P('M109,91A58,72 0 0 1 150,70', 'none', '#FFFFFF', 2.2, op(.9));
    for (i = 0; i < 20; i++) { a = i / 20 * 2 * PI; x = 150 + 58 * Math.cos(a); y = 142 + 72 * Math.sin(a); s += Ci(x, y, 3.1, p, pd, .8) + Ci(x - 1, y - 1, .95, '#FFFFFF'); }
    s += El(150, 142, 47, 61, 'none', pd, .8, op(.55));
    s += P('M120,118L142,96M125,133L157,101', 'none', f.dark ? '#FFFFFF' : pd, 3.2, op(f.dark ? .16 : .22));
    s += spk(214, 80, 8, f.dark ? p : pd, .85) + spk(226, 102, 3.4, f.dark ? p : pd, .6) + spk(86, 206, 5, f.dark ? p : pd, .6);
    return s;
  }
  var roleCache = {};
  function role(rl, themeId, o) {
    o = o || {};
    rl = ROLE[rl] ? rl : ROLE_ALIAS[rl] || 'civ';
    var k = tid(themeId), w = o.word == null ? '' : String(o.word).replace(/^\s+|\s+$/g, ''), key = rl + '\u0001' + k + '\u0001' + w;
    if (roleCache[key]) { css(); return roleCache[key]; }
    var a = ART[k], c = roleCols(k, TH[k], a), s = '', bg, col, glowC;
    try {
      s += a.frame(a);
      s += rl === 'civ' ? civEmblem(a, c) : rl === 'spy' ? spyEmblem(a, c) : blankEmblem(a);
      col = rl === 'civ' ? c.civT : rl === 'spy' ? c.spyT : c.blankT;
      s += Tx(150, 260 + 52 * .36, ROLE[rl][0], 52, a.inkSh, { ls: .2, wt: 900, ex: ' transform="translate(0 2.2)"' }) + Tx(150, 260 + 52 * .36, ROLE[rl][0], 52, col, { ls: .2, wt: 900 });
      s += Tx(150, 309, ROLE[rl][1], 12, col, { ls: .46, wt: 700, ex: op(.85) });
      if (w) s += rolePlate(a, w, col);
      else s += a.flourish(a, 342);
    } catch (e) { s = ''; }
    glowC = rl === 'civ' ? c.civ : rl === 'spy' ? c.spy : (a.dark ? a.pearl : a.pearlD);
    bg = 'radial-gradient(58% 40% at 50% 38%,' + rgba(glowC, a.dark ? .3 : .22) + ',' + rgba(glowC, 0) + ' 100%),' + a.bgF;
    roleCache[key] = wrap('uca-role uca-r-' + rl + ' uca-t-' + k, bg, s, ROLE[rl][0] + (w ? '，詞語：' + w : ''));
    return roleCache[key];
  }
  function rolePlate(f, w, col) {
    var cs = chars('「' + w + '」'), fs = Math.min(23, 176 / wlen(cs, .04)), bw = Math.min(236, wlen(cs, .04) * fs + 34);
    return Re(150 - bw / 2, 325, bw, 36, 18, f.dark ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.6)', f.dark ? rgba(f.g, .55) : rgba(f.g, .6), 1) +
      Tx(150, 343 + fs * .36, '「' + w + '」', fs, f.ink, { ls: .04, wt: 700 });
  }

  /* ───────────── 圓桌（viewBox 0 0 1000 1000） ───────────── */
  var tbN = 0;
  function rg(id, stops, o) {
    o = o || {};
    var s = '<radialGradient id="' + id + '" cx="' + (o.cx || .5) + '" cy="' + (o.cy || .5) + '" r="' + (o.r || .5) + '"' + (o.fx != null ? ' fx="' + o.fx + '" fy="' + o.fy + '"' : '') + '>', i;
    for (i = 0; i < stops.length; i++) s += '<stop offset="' + stops[i][0] + '" stop-color="' + stops[i][1] + '"' + (stops[i][2] != null ? ' stop-opacity="' + stops[i][2] + '"' : '') + '/>';
    return s + '</radialGradient>';
  }
  function lg(id, stops, x1, y1, x2, y2) {
    var s = '<linearGradient id="' + id + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '">', i;
    for (i = 0; i < stops.length; i++) s += '<stop offset="' + stops[i][0] + '" stop-color="' + stops[i][1] + '"' + (stops[i][2] != null ? ' stop-opacity="' + stops[i][2] + '"' : '') + '/>';
    return s + '</linearGradient>';
  }
  function ring(n, r, cx, cy, fn) { var s = '', i, a; for (i = 0; i < n; i++) { a = i / n * 2 * PI - PI / 2; s += fn(cx + r * Math.cos(a), cy + r * Math.sin(a), a * 180 / PI + 90, i); } return s; }
  function ticks(n, r0, r1_, every, r2) { var d = '', i, a, ra; for (i = 0; i < n; i++) { a = i / n * 2 * PI; ra = every && i % every === 0 ? r2 : r1_; d += 'M' + r1(500 + r0 * Math.cos(a)) + ',' + r1(500 + r0 * Math.sin(a)) + 'L' + r1(500 + ra * Math.cos(a)) + ',' + r1(500 + ra * Math.sin(a)); } return d; }
  var TABLE = {
    midnight: function (u) {
      var d = '', s = '';
      d += rg(u + 'c', [[0, '#4A3766'], [.55, '#33244A'], [.86, '#271B39'], [1, '#1E152C']], { cy: .46, r: .54 }) + rg(u + 'v', [[.72, '#000000', 0], [1, '#000000', .38]]) +
        lg(u + 'r', [[0, '#F2DDAE'], [.45, '#B9975F'], [1, '#6E5532']], 0, 0, 1, 1);
      s += Ci(500, 500, 500, 'url(#' + u + 'c)');
      s += El(380, 330, 330, 220, '#FFFFFF', null, 0, ' opacity=".022" transform="rotate(-24 380 330)"') + El(640, 700, 260, 150, '#000000', null, 0, ' opacity=".06" transform="rotate(-24 640 700)"');
      s += ring(24, 410, 500, 500, function (x, y, r) { return G(at(x, y, 1, r), dia(0, 0, 9, '#D6B77E') + P('M0,-24V-14M0,14V24', 'none', '#D6B77E', 2), op(.16)); });
      s += Ci(500, 500, 382, 'none', '#D6B77E', 2, op(.14)) + Ci(500, 500, 372, 'none', '#D6B77E', 5, ' stroke-dasharray="1 16" stroke-linecap="round" opacity=".14"');
      s += Ci(500, 500, 150, 'none', '#D6B77E', 3, op(.16)) + Ci(500, 500, 136, 'none', '#D6B77E', 4, ' stroke-dasharray="1 13" stroke-linecap="round" opacity=".16"');
      s += G('translate(500 500) scale(2.5)', P(MASK + EYES, '#D6B77E', null, 0, EO), op(.13)) + dia(500, 342, 12, '#D6B77E', op(.18)) + dia(500, 658, 12, '#D6B77E', op(.18));
      s += Ci(500, 500, 500, 'url(#' + u + 'v)');
      s += Ci(500, 500, 484, 'none', '#140D1E', 30, op(.55)) + Ci(500, 500, 492, 'none', 'url(#' + u + 'r)', 8, op(.9)) + Ci(500, 500, 474, 'none', '#D6B77E', 2, op(.35));
      return [d, s];
    },
    candy: function (u) {
      var d = '', s = '', g = '', i;
      d += rg(u + 'c', [[0, '#FFF0F5'], [.6, '#FBDCE8'], [1, '#F2C4D6']], { cy: .46, r: .54 }) + rg(u + 'v', [[.74, '#B8467F', 0], [1, '#B8467F', .2]]);
      s += Ci(500, 500, 500, 'url(#' + u + 'c)');
      for (i = 0; i < 9; i++) g += 'M' + (40 + i * 115) + ',0V1000M0,' + (40 + i * 115) + 'H1000';
      s += P(g, 'none', '#FFFFFF', 46, op(.2));
      s += P(dotsPath((function () { var a = [], k; for (k = 0; k < 64; k++) a.push([500 + 430 * Math.cos(k / 64 * 2 * PI), 500 + 430 * Math.sin(k / 64 * 2 * PI)]); return a; })(), 21), '#FFFFFF', null, 0, op(.55));
      s += Ci(500, 500, 400, 'none', '#FFFFFF', 3, ' stroke-dasharray="1 15" stroke-linecap="round" opacity=".8"');
      s += Ci(500, 500, 150, '#FFFFFF', null, 0, op(.22)) + Ci(500, 500, 150, 'none', '#E48AAE', 3, ' stroke-dasharray="1 12" stroke-linecap="round" opacity=".4"') + G('translate(500 500) scale(2.6)', candy('#F4A8C7', '#E48AAE', '#D9C8F4', '#B9A2E2', '#FFFFFF'), op(.4));
      s += ring(12, 300, 500, 500, function (x, y, r, k) { return spk(x, y, k % 2 ? 9 : 14, k % 2 ? '#B9A2E2' : '#FFFFFF', .6); });
      s += Ci(500, 500, 500, 'url(#' + u + 'v)') + Ci(500, 500, 490, 'none', '#E48AAE', 18, op(.55)) + Ci(500, 500, 490, 'none', '#FFFFFF', 4, ' stroke-dasharray="1 14" stroke-linecap="round"') + Ci(500, 500, 476, 'none', '#FFFFFF', 3, op(.8));
      return [d, s];
    },
    fog: function (u) {
      var d = '', s = '', gr = '', i, y;
      d += rg(u + 'w', [[0, '#6B4C37'], [.7, '#4C3426'], [1, '#33231A']], { cy: .45, r: .55 }) + rg(u + 'l', [[0, '#3E6455'], [.7, '#2C4A3E'], [1, '#213A30']], { cy: .44, r: .52 }) +
        rg(u + 'g', [[0, '#FFD89A', .22], [1, '#FFD89A', 0]], { cy: .38, r: .5 }) + lg(u + 'b', [[0, '#F0D7A0'], [.5, '#B08A4E'], [1, '#6E5328']], 0, 0, 1, 1);
      s += Ci(500, 500, 500, 'url(#' + u + 'w)');
      for (i = 0; i < 22; i++) { y = 30 + i * 44; gr += 'M0,' + y + 'C250,' + (y + (i % 3 - 1) * 14) + ' 520,' + (y - (i % 2 ? 16 : -10)) + ' 1000,' + (y + (i % 4 - 1.5) * 8); }
      s += P(gr, 'none', '#1E140E', 3, op(.25)) + P('M0,250H1000M0,500H1000M0,750H1000', 'none', '#1E140E', 4, op(.3));
      s += Ci(500, 500, 382, 'url(#' + u + 'l)') + Ci(500, 500, 382, 'none', 'url(#' + u + 'b)', 6) + Ci(500, 500, 366, 'none', '#D2AE74', 2, ' stroke-dasharray="14 8" opacity=".55"');
      s += ring(8, 382, 500, 500, function (x, y) { return Ci(x, y, 9, '#D2AE74', '#6E5328', 2); });
      var star = '';
      for (i = 0; i < 8; i++) { var a = i / 8 * 2 * PI - PI / 2, rr = i % 2 ? 70 : 140, a1 = a - PI / 8, a2 = a + PI / 8; star += 'M500,500L' + r1(500 + 26 * Math.cos(a1)) + ',' + r1(500 + 26 * Math.sin(a1)) + 'L' + r1(500 + rr * Math.cos(a)) + ',' + r1(500 + rr * Math.sin(a)) + 'L' + r1(500 + 26 * Math.cos(a2)) + ',' + r1(500 + 26 * Math.sin(a2)) + 'Z'; }
      s += P(star, '#D2AE74', null, 0, op(.16)) + Ci(500, 500, 170, 'none', '#D2AE74', 2, op(.16)) + Ci(500, 500, 44, 'none', '#D2AE74', 4, op(.2));
      s += Ci(500, 500, 500, 'url(#' + u + 'g)');
      s += Ci(500, 500, 488, 'none', '#21160F', 24, op(.5)) + Ci(500, 500, 496, 'none', '#7A5A40', 6, op(.7)) + Ci(500, 500, 476, 'none', '#8C6A4C', 2, op(.5));
      return [d, s];
    },
    neon: function (u) {
      var d = '', s = '', hx2 = '', i, j, x, y, R = 34, h = R * Math.sqrt(3);
      d += rg(u + 'c', [[0, '#16233B'], [.6, '#0E1729'], [1, '#080D18']], { cy: .5, r: .5 }) + lg(u + 'h', [[0, '#FFFFFF', 0], [.5, '#FFFFFF', .07], [1, '#FFFFFF', 0]], 0, 0, 1, 1);
      s += Ci(500, 500, 500, 'url(#' + u + 'c)');
      for (j = -1; j < 12; j++) for (i = -1; i < 11; i++) {
        x = 30 + i * R * 3 + (j % 2 ? R * 1.5 : 0); y = 20 + j * h / 2;
        if (Math.pow(x - 500, 2) + Math.pow(y - 500, 2) > 450 * 450) continue;
        hx2 += 'M' + r1(x + R) + ',' + r1(y) + 'L' + r1(x + R / 2) + ',' + r1(y + h / 2) + 'L' + r1(x - R / 2) + ',' + r1(y + h / 2) + 'L' + r1(x - R) + ',' + r1(y) + 'L' + r1(x - R / 2) + ',' + r1(y - h / 2) + 'L' + r1(x + R / 2) + ',' + r1(y - h / 2) + 'Z';
      }
      s += P(hx2, 'none', '#36E2F0', 1.4, op(.07));
      s += P(ticks(72, 430, 446, 6, 456), 'none', '#36E2F0', 2.4, op(.35));
      s += Ci(500, 500, 418, 'none', '#36E2F0', 1.6, op(.3)) + Ci(500, 500, 160, 'none', '#36E2F0', 2, op(.25)) + Ci(500, 500, 128, 'none', '#36E2F0', 1.6, ' stroke-dasharray="20 12" opacity=".22"');
      s += P('M500,300V360M500,640V700M300,500H360M640,500H700', 'none', '#36E2F0', 3, op(.25));
      s += P('M612,388A160,160 0 0 1 660,500M388,612A160,160 0 0 1 340,500', 'none', '#FF5CB8', 5, op(.32));
      s += P('M420,500Q500,440 580,500Q500,560 420,500Z', 'none', '#36E2F0', 3, op(.22)) + Ci(500, 500, 24, 'none', '#FF5CB8', 3, op(.3));
      s += P('M90,640L640,90L760,90L210,640Z', 'url(#' + u + 'h)');
      s += Ci(500, 500, 490, 'none', '#36E2F0', 14, op(.12)) + Ci(500, 500, 490, 'none', '#36E2F0', 3, op(.75)) + Ci(500, 500, 474, 'none', '#FF5CB8', 2, op(.45)) + Ci(500, 500, 499, 'none', '#05080F', 3);
      return [d, s];
    },
    rabbit: function (u) {
      var d = '', s = '', ch = '', i, j;
      d += rg(u + 'c', [[0, '#FFFBF4'], [.65, '#F7EADB'], [1, '#EDD9C6']], { cy: .46, r: .54 }) + rg(u + 'v', [[.74, '#8E3F52', 0], [1, '#8E3F52', .16]]);
      s += Ci(500, 500, 500, 'url(#' + u + 'c)');
      for (j = 0; j < 10; j++) for (i = 0; i < 10; i++) if ((i + j) % 2) ch += 'M' + i * 100 + ',' + j * 100 + 'h100v100h-100Z';
      s += P(ch, '#C46F84', null, 0, op(.055));
      s += ring(16, 300, 500, 500, function (x, y, r, k) { return suit(['spade', 'heart', 'club', 'diamond'][k % 4], x, y, 2.2, k % 2 ? '#C46F84' : '#3E4A6B', r, .1); });
      s += G('translate(500 500) scale(7)', watch('#B8914F', 'none', '#8E3F52', 1.2), op(.2));
      s += Ci(500, 500, 500, 'url(#' + u + 'v)');
      s += P(dotsPath((function () { var a = [], k; for (k = 0; k < 72; k++) a.push([500 + 452 * Math.cos(k / 72 * 2 * PI), 500 + 452 * Math.sin(k / 72 * 2 * PI)]); return a; })(), 18), '#C46F84', null, 0, op(.16));
      s += Ci(500, 500, 488, 'none', '#C46F84', 18, op(.5)) + Ci(500, 500, 474, 'none', '#B8914F', 3, op(.6)) + Ci(500, 500, 497, 'none', '#8E3F52', 4, op(.6));
      return [d, s];
    },
    school: function (u) {
      var d = '', s = '', gr = '', i, y;
      d += rg(u + 'w', [[0, '#C98F5C'], [.65, '#A96F45'], [1, '#86532F']], { cy: .44, r: .56 }) + lg(u + 's', [[0, '#FFC27A', 0], [.5, '#FFC27A', .16], [1, '#FFC27A', 0]], 0, 0, 1, 0);
      s += Ci(500, 500, 500, 'url(#' + u + 'w)');
      for (i = 0; i < 26; i++) { y = 20 + i * 38; gr += 'M0,' + y + 'C200,' + (y + (i % 3 - 1) * 12) + ' 600,' + (y + (i % 2 ? 14 : -8)) + ' 1000,' + (y + (i % 4 - 1.5) * 7); }
      s += P(gr, 'none', '#6B3F22', 2.4, op(.22)) + P('M0,333H1000M0,666H1000', 'none', '#5A341C', 4, op(.3));
      s += G('rotate(-28 500 500)', P('M180,-100H330V1100H180Z', 'url(#' + u + 's)') + P('M380,-100H600V1100H380Z', 'url(#' + u + 's)') + P('M650,-100H730V1100H650Z', 'url(#' + u + 's)'));
      s += P(starD(500, 500, 120, 50), 'none', '#FFFFFF', 4, op(.18)) + Ci(500, 500, 176, 'none', '#FFFFFF', 3, ' stroke-dasharray="18 14" opacity=".16"');
      s += Ci(500, 500, 486, 'none', '#6B3F22', 26, op(.45)) + Ci(500, 500, 474, 'none', '#E7B887', 3, op(.45)) + Ci(500, 500, 497, 'none', '#4E2C16', 4, op(.6));
      return [d, s];
    }
  };
  function table(themeId) {
    var k = tid(themeId), u = 'ucatb' + (++tbN) + '-', r = ['', ''];
    css();
    try { r = TABLE[k](u); } catch (e) { r = ['', Ci(500, 500, 500, TH[k].vars['--uc-table'])]; }
    return '<svg class="uca-table uca-t-' + k + '" viewBox="0 0 1000 1000" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><defs>' + r[0] +
      '<clipPath id="' + u + 'k"><circle cx="500" cy="500" r="500"/></clipPath></defs><g clip-path="url(#' + u + 'k)" stroke-linecap="round" stroke-linejoin="round">' + r[1] + '</g></svg>';
  }

  /* ───────────── 小圖示（24×24、currentColor、1.75 線寬） ───────────── */
  function dt(x, y, r) { return '<circle cx="' + x + '" cy="' + y + '" r="' + (r || 1.1) + '" fill="currentColor" stroke="none"/>'; }
  var MIC = '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.75 11a6.25 6.25 0 0 0 12.5 0M12 17.25V21M8.75 21h6.5"/>';
  var SPK = '<path d="M4.5 9.25h2.75l4.25-3.5v12.5l-4.25-3.5H4.5a.75.75 0 0 1-.75-.75v-4a.75.75 0 0 1 .75-.75z"/>';
  var IC = {
    ballot: '<path d="M4.5 11.5h15v7.25a1.75 1.75 0 0 1-1.75 1.75H6.25a1.75 1.75 0 0 1-1.75-1.75z"/><path d="M8.25 11.5V4.75c0-.7.55-1.25 1.25-1.25h5c.7 0 1.25.55 1.25 1.25v6.75"/><path d="m10.25 7.6 1.3 1.3 2.4-2.6M9.5 15.75h5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.25V12l3.25 2"/>',
    mask: '<path d="M2.75 9.1c2.6-1.9 5.9-1.7 7.6.3.6.7 1 1 1.65 1s1.05-.3 1.65-1c1.7-2 5-2.2 7.6-.3.3 4.3-1.6 7.4-4.8 7.4-1.8 0-3.1-.9-4.45-2.55-1.35 1.65-2.65 2.55-4.45 2.55-3.2 0-5.1-3.1-4.8-7.4z"/><path d="M6.25 12.4c.85-.95 2.4-1 3.25 0M14.5 12.4c.85-1 2.4-.95 3.25 0"/>',
    mic: MIC,
    wave: '<path d="M4 10.25v3.5M8 7.25v9.5M12 4v16M16 7.75v8.5M20 10.25v3.5"/>',
    check: '<path d="m4.75 12.5 4.5 4.5 10-10"/>',
    dots: dt(5.5, 12, 1.65) + dt(12, 12, 1.65) + dt(18.5, 12, 1.65),
    eye: '<path d="M2.5 12S6 5.75 12 5.75 21.5 12 21.5 12 18 18.25 12 18.25 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    'eye-off': '<path d="M9.75 6A9.6 9.6 0 0 1 12 5.75c6 0 9.5 6.25 9.5 6.25a17 17 0 0 1-2.55 3.35M6.55 7.55C3.95 9.35 2.5 12 2.5 12s3.5 6.25 9.5 6.25c1.95 0 3.65-.65 5.05-1.55"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3.75 3.75l16.5 16.5"/>',
    note: '<path d="M7 3.5h7.5l4.25 4.25v11A1.75 1.75 0 0 1 17 20.5H7a1.75 1.75 0 0 1-1.75-1.75V5.25C5.25 4.28 6.03 3.5 7 3.5z"/><path d="M14.25 3.75v3.75c0 .28.22.5.5.5h3.75M8.75 12.5h6.5M8.75 16h4"/>',
    book: '<path d="M12 6.6C10.3 5.1 7.7 4.6 4 4.8v13.5c3.7-.2 6.3.3 8 1.7 1.7-1.4 4.3-1.9 8-1.7V4.8c-3.7-.2-6.3.3-8 1.8zM12 6.6V20"/>',
    chat: '<path d="M6.5 4.5h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6.25L7 19.75V16.5h-.5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z"/><path d="M8.5 9.25h7M8.5 12.5h4.5"/>',
    smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.25c.9 1.3 2.1 1.95 3.5 1.95s2.6-.65 3.5-1.95"/>' + dt(9, 10) + dt(15, 10),
    crown: '<path d="M4.5 17 3.5 7.75l4.75 3.75L12 5.25l3.75 6.25 4.75-3.75L19.5 17z"/><path d="M5 20.25h14"/>',
    star: '<path d="m12 3.25 2.6 5.6 6.1.7-4.5 4.2 1.2 6.05L12 16.8l-5.4 3 1.2-6.05-4.5-4.2 6.1-.7z"/>',
    trophy: '<path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 5.75H5.6a2.1 2.1 0 0 0 0 4.2h2.3M16.5 5.75h1.9a2.1 2.1 0 0 1 0 4.2h-2.3M12 13.5v3.5M8.5 20.25h7M9.75 17h4.5l.6 3.25h-5.7z"/>',
    replay: '<path d="M4.75 12a7.25 7.25 0 1 0 2.1-5.1"/><path d="M4.5 3.75V7.5h3.75"/><path d="M10.5 9.4v5.2l4.25-2.6z"/>',
    share: '<path d="M12 14.5V3.75M8.25 7.25 12 3.5l3.75 3.75"/><path d="M8.25 10.75h-1.5A1.75 1.75 0 0 0 5 12.5v6.25c0 .97.78 1.75 1.75 1.75h10.5c.97 0 1.75-.78 1.75-1.75V12.5c0-.97-.78-1.75-1.75-1.75h-1.5"/>',
    home: '<path d="M4 10.75 12 4l8 6.75v8c0 .97-.78 1.75-1.75 1.75H5.75A1.75 1.75 0 0 1 4 18.75z"/><path d="M9.75 20.5v-5.25h4.5v5.25"/>',
    again: '<path d="M19.25 11.25A7.25 7.25 0 0 0 6.1 7.1M4.75 12.75A7.25 7.25 0 0 0 17.9 16.9"/><path d="M5.75 3.75v3.5h3.5M18.25 20.25v-3.5h-3.5"/>',
    gear: '<path d="M12.56 5.17 14.15 3.16A9.1 9.1 0 0 1 16.73 4.23L16.44 6.78A6.85 6.85 0 0 1 17.22 7.56L19.77 7.27A9.1 9.1 0 0 1 20.84 9.85L18.83 11.44A6.85 6.85 0 0 1 18.83 12.56L20.84 14.15A9.1 9.1 0 0 1 19.77 16.73L17.22 16.44A6.85 6.85 0 0 1 16.44 17.22L16.73 19.77A9.1 9.1 0 0 1 14.15 20.84L12.56 18.83A6.85 6.85 0 0 1 11.44 18.83L9.85 20.84A9.1 9.1 0 0 1 7.27 19.77L7.56 17.22A6.85 6.85 0 0 1 6.78 16.44L4.23 16.73A9.1 9.1 0 0 1 3.16 14.15L5.17 12.56A6.85 6.85 0 0 1 5.17 11.44L3.16 9.85A9.1 9.1 0 0 1 4.23 7.27L6.78 7.56A6.85 6.85 0 0 1 7.56 6.78L7.27 4.23A9.1 9.1 0 0 1 9.85 3.16L11.44 5.17A6.85 6.85 0 0 1 12.56 5.17Z"/><circle cx="12" cy="12" r="2.75"/>',
    sound: SPK + '<path d="M15 9.25a4 4 0 0 1 0 5.5M17.75 6.5a8 8 0 0 1 0 11"/>',
    'sound-off': SPK + '<path d="m15.5 9.5 5 5M20.5 9.5l-5 5"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.25 10.5V7.75a3.75 3.75 0 0 1 7.5 0v2.75M12 14.5v2.25"/>',
    users: '<circle cx="9.25" cy="8.25" r="3.25"/><path d="M3.25 19.5c.55-3.3 2.9-5.25 6-5.25s5.45 1.95 6 5.25M15.25 5.25a3 3 0 0 1 0 5.9M17.5 14.6c1.75.6 2.95 2.25 3.25 4.9"/>',
    robot: '<rect x="4.75" y="8" width="14.5" height="11" rx="3"/><path d="M12 8V5.5M9.75 15.6h4.5M2.75 12.25v3M21.25 12.25v3"/><circle cx="12" cy="4.25" r="1.25"/>' + dt(9.25, 12.4, 1.25) + dt(14.75, 12.4, 1.25),
    search: '<circle cx="10.75" cy="10.75" r="6.25"/><path d="m15.4 15.4 4.6 4.6"/>',
    shop: '<path d="M4.25 9 5.6 4.75c.13-.45.5-.75.95-.75h10.9c.45 0 .82.3.95.75L19.75 9"/><path d="M4.25 9a2.6 2.6 0 0 0 5.2 0 2.55 2.55 0 0 0 5.1 0 2.6 2.6 0 0 0 5.2 0"/><path d="M5.5 11.75v7c0 .97.78 1.75 1.75 1.75h9.5c.97 0 1.75-.78 1.75-1.75v-7M10 20.5v-4.25h4v4.25"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    close: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
    back: '<path d="M14.75 5.5 8.25 12l6.5 6.5"/>',
    send: '<path d="M20.5 3.5 10.6 13.4"/><path d="M20.5 3.5 14.25 20.25l-3.65-6.85L3.75 9.75z"/>',
    flag: '<path d="M5.5 20.75V4"/><path d="M5.5 4.5c2.1-1.2 4.2-1.2 6.3 0s4.2 1.2 6.7 0v8.75c-2.5 1.2-4.6 1.2-6.7 0s-4.2-1.2-6.3 0"/>',
    spark: '<path d="M11 4.5c.55 3.6 2.4 5.45 6 6-3.6.55-5.45 2.4-6 6-.55-3.6-2.4-5.45-6-6 3.6-.55 5.45-2.4 6-6z"/><path d="M18.5 3v3.5M16.75 4.75h3.5M18 17.25v3M16.5 18.75h3"/>',
    timer: '<circle cx="12" cy="13.25" r="7.25"/><path d="M12 13.25V9.75M9.75 3h4.5M12 3v3M18.25 6.75 19.5 5.5"/>',
    ghost: '<path d="M5.75 19.75v-8.5a6.25 6.25 0 0 1 12.5 0v8.5l-2.1-1.5-2.05 1.5-2.1-1.5-2.1 1.5-2.05-1.5z"/><path d="M11 14.1c.6.55 1.4.55 2 0"/>' + dt(9.75, 11.1, 1.15) + dt(14.25, 11.1, 1.15),
    heart: '<path d="M12 19.75S3.75 15.1 3.75 9.5A4.25 4.25 0 0 1 12 7.6a4.25 4.25 0 0 1 8.25 1.9c0 5.6-8.25 10.25-8.25 10.25z"/>',
    bolt: '<path d="M13.25 2.75 5.5 13.25h6.25l-1 8 7.75-10.5H12.25z"/>',
    calendar: '<rect x="4" y="5.25" width="16" height="15" rx="2.25"/><path d="M4 9.75h16M8.25 3.25v4M15.75 3.25v4"/>' + dt(8.25, 13.5, .95) + dt(12, 13.5, .95) + dt(15.75, 13.5, .95) + dt(8.25, 17, .95) + dt(12, 17, .95),
    palette: '<path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.15 0 1.85-.85 1.6-1.85-.35-1.45.55-2.65 2.05-2.65h1.6a3.25 3.25 0 0 0 3.25-3.25C20.5 7.1 16.7 3.5 12 3.5z"/>' + dt(7.75, 11.25, 1.2) + dt(9.6, 7.6, 1.2) + dt(13.9, 6.9, 1.2) + dt(16.8, 9.9, 1.2),
    edit: '<path d="m4.5 19.5.9-4.2L15.6 5.1a2 2 0 0 1 2.8 0l.5.5a2 2 0 0 1 0 2.8L8.7 18.6z"/><path d="m13.75 7 3.25 3.25"/>',
    trash: '<path d="M4.5 6.75h15M9.5 6.75V4.5h5v2.25"/><path d="m6.5 6.75.9 12.25a1.6 1.6 0 0 0 1.6 1.5h6a1.6 1.6 0 0 0 1.6-1.5l.9-12.25M10.25 10.5v6M13.75 10.5v6"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.25"/>' + dt(12, 7.9, 1.05),
    play: '<path d="M8 5.25v13.5c0 .47.52.76.92.5l10.5-6.75a.6.6 0 0 0 0-1L8.92 4.75a.6.6 0 0 0-.92.5z"/>',
    pause: '<rect x="6.75" y="5" width="3.5" height="14" rx="1.1"/><rect x="13.75" y="5" width="3.5" height="14" rx="1.1"/>',
    skip: '<path d="M5.5 5.75v12.5c0 .48.54.77.94.5l9.3-6.25a.6.6 0 0 0 0-1l-9.3-6.25a.6.6 0 0 0-.94.5zM18.75 5v14"/>',
    door: '<path d="M14.5 4H18c.55 0 1 .45 1 1v15.25M3.75 20.25h16.5"/><path d="M5.25 20.25V5.6c0-.48.34-.89.8-.98l7.25-1.45a1 1 0 0 1 1.2.98v16.1"/>' + dt(11.25, 12.5, 1),
    'mic-off': MIC + '<path d="m3.75 3.75 16.5 16.5"/>',
    hand: '<path d="M8.25 12.25v-6a1.5 1.5 0 0 1 3 0v5M11.25 10.75v-6a1.5 1.5 0 0 1 3 0v6M14.25 10.75v-4a1.5 1.5 0 0 1 3 0v6.75c0 4.25-2.65 7.25-6.25 7.25-2.35 0-4.05-1.1-5.35-3.2L3.6 14.2a1.55 1.55 0 0 1 2.55-1.75l2.1 2.55"/>',
    cards: '<rect x="3.5" y="6.25" width="10.5" height="14.25" rx="1.75"/><path d="m9.25 4.4 6.35-1.5a1.75 1.75 0 0 1 2.1 1.3l3.05 12.85a1.75 1.75 0 0 1-1.3 2.1l-2.95.7M8.75 10.75l1.9 2.6-1.9 2.6-1.9-2.6z"/>'
  };
  var ICONS = Object.keys(IC);
  function icon(name) {
    var s = IC[name];
    if (!s) return '';
    css();
    return '<svg class="uca-ic" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + s + '</svg>';
  }

  css();
  window.UCArt = {
    THEMES: THEMES, ICONS: ICONS, ROLES: ['civ', 'spy', 'blank'],
    theme: theme, back: back, front: front, role: role, table: table, icon: icon,
    // 給特效模組用的小工具（不是公開 API 的一部分，可以不理）
    _layout: layoutWord
  };
})();
