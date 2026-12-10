/* 誰是臥底 UNDERCOVER · 全螢幕特效（一般 script，載入後是 window.UCFx；建議先載入 undercover-art.js，才有主題配色與卡面）
 *
 * 全部是「不擋操作」的覆蓋層（pointer-events: none），加在 opts.host 裡面（host 要是 position relative/absolute 的容器）；
 * 沒給 host 就用 position: fixed 蓋在 document.body 上。
 * 每個函式都回傳 Promise<boolean>：正常播完 → true；被 cancel() 或被同頻道的新特效取代 → false；不會 throw。
 * 動畫只用 Web Animations 動 transform / opacity；結束靠 setTimeout，背景分頁也會照樣 resolve。
 * 不用 CSS filter、backdrop-filter、SVG filter；光暈全部是放射漸層假裝的；卡面用 data URI 當背景圖（一張卡一個節點）。
 * 每個特效最多約 80 個元素。
 *
 *   UCFx.lightsOut({ host, at })                    1.4 s  熄燈：房間暗下、聚光燈落在桌上、「秘密集會」（at：聚光燈位置，可省略）
 *   UCFx.voteStart({ host })                        1.2 s  投票開始：懷錶＋投票箱落下、「誰在說謊？」
 *   UCFx.reveal({ host, role, at, name, word })     1.2 s  出局揭曉（role：'civ' | 'spy' | 'blank'；at：DOMRect，可省略＝中央）
 *   UCFx.win({ host, side, words, title })          3.0 s  結算（side：'civ' | 'spy' | 'blank' | 'team' | 'solo' | 'none'；words：{ civ, spy }）
 *   UCFx.reshuffle({ host })                        1.4 s  「身份失序」洗牌
 *   UCFx.stamp(text, { host, tone })                0.9 s  印章（tone：'info' | 'good' | 'bad' | 'tie'）；自己的頻道
 *   UCFx.ballot({ host, from, to })                 0.56 s 一張選票從 from 飛到 to（DOMRect）；自己的頻道，可同時多張（最多 16）
 *   UCFx.cancel()                                   立刻結束全部、移除 DOM
 *   UCFx.busy()                                     有沒有特效正在播
 * 共通 opts：mode 'full'（預設）| 'short'（約 40% 時間）| 'off'（直接 resolve true，不顯示）；
 *           reduce：只淡入淡出（系統「減少動態」也會自動套用）；theme：主題 id（配色、卡背跟著 UCArt）；noFlash：不要大片亮光。
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || window.UCFx) return;

  var D = window.document, PI = Math.PI;
  var SERIF = '"Noto Serif TC","Songti TC","PMingLiU","Noto Serif CJK TC",serif';
  var ROUND = '"Zen Maru Gothic","Kiwi Maru","PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
  var OUT = 'cubic-bezier(.2,.8,.3,1)', IN = 'cubic-bezier(.55,0,.85,.35)', INOUT = 'cubic-bezier(.65,0,.35,1)';
  var POP = 'cubic-bezier(.2,1.5,.4,1)', DECEL = 'cubic-bezier(.15,.7,.35,1)', ACCEL = 'cubic-bezier(.5,0,.9,.5)';
  var HAS_WAAPI = typeof Element !== 'undefined' && !!Element.prototype.animate;

  function ART() { return window.UCArt || null; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;'; }); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function r1(v) { v = Math.round(v * 10) / 10; return isFinite(v) ? v : 0; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function hx(h) { h = String(h).replace('#', ''); if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2); return [parseInt(h.substr(0, 2), 16) || 0, parseInt(h.substr(2, 2), 16) || 0, parseInt(h.substr(4, 2), 16) || 0]; }
  function mix(a, b, t) {
    var x = hx(a), y = hx(b), o = '#', i, v;
    for (i = 0; i < 3; i++) { v = Math.round(x[i] + (y[i] - x[i]) * t); o += (v < 16 ? '0' : '') + v.toString(16); }
    return o.toUpperCase();
  }
  function rgba(h, a) { var c = hx(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + r1(a * 100) / 100 + ')'; }

  /* ───────── 配色（跟著 UCArt 主題；特效永遠演在暗幕上，亮色主題把強調色往亮處推） ───────── */
  var DEF = { bg: '#15111F', text: '#F1EAF8', brand: '#C5ABE7', gold: '#D6B77E', civ: '#7FA7E6', spy: '#E0506A', blank: '#EEE8F2' };
  var palCache = {};
  function pal(id) {
    var A = ART(), t = null, v, k, p;
    try { t = A && A.theme ? A.theme(id) : null; } catch (e) { t = null; }
    k = t && t.id ? String(t.id) : 'midnight';
    if (palCache[k]) return palCache[k];
    v = t && t.vars ? t.vars : {};
    var g = function (n) { var c = v['--uc-' + n]; return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : DEF[n]; };
    p = { id: k, dark: !t || t.dark !== false, bg: g('bg'), text: g('text'), brand: g('brand'), gold: g('gold'), civ: g('civ'), spy: g('spy'), blank: g('blank') };
    if (p.dark) p.night = mix(p.bg, '#000000', .35);
    else {
      p.night = mix(mix(p.text, p.brand, .5), '#000000', .42);   // 亮色主題的暗幕：帶主題色的深莓紫／深玫瑰棕，不會灰濁
      p.text = mix(p.bg, '#FFFFFF', .6);
      p.brand = mix(p.brand, '#FFFFFF', .42); p.gold = mix(p.gold, '#FFE3A6', .5);
      p.civ = mix(p.civ, '#FFFFFF', .3); p.spy = mix(p.spy, '#FF7D8E', .25); p.blank = '#F2EEF6';
    }
    p.pearl = mix(p.blank, '#FFFFFF', .55);
    p.goldL = mix(p.gold, '#FFFFFF', .45); p.goldD = mix(p.gold, '#000000', .5);
    p.brandL = mix(p.brand, '#FFFFFF', .4); p.brandD = mix(p.brand, '#000000', .5);
    p.civL = mix(p.civ, '#FFFFFF', .42); p.civD = mix(p.civ, '#000000', .5);
    p.spyL = mix(p.spy, '#FFFFFF', .36); p.spyD = mix(p.spy, '#000000', .55);
    p.spyM = mix(p.spy, '#A8102C', .3);          // 面具用的深緋紅
    p.vel = mix(p.spy, '#2E0A36', .6);           // 紫紅絲絨
    p.light = k === 'neon' ? mix(p.brand, '#FFFFFF', .35) : mix(p.gold, '#FFF4DC', .55);
    if (t) palCache[k] = p;
    return p;
  }

  /* ───────── 樣式（只注入一次） ───────── */
  var CSS = '.ucfx{position:absolute;left:0;top:0;right:0;bottom:0;overflow:hidden;pointer-events:none;z-index:60;font-family:' + ROUND + ';line-height:1;text-align:left;color:#F1EAF8;-webkit-user-select:none;user-select:none;contain:layout style;isolation:isolate}' +
    '.ucfx.ucfx-fixed{position:fixed;z-index:2147483000}' +
    '.ucfx *{box-sizing:border-box;margin:0;padding:0;border:0;pointer-events:none}' +
    '.ucfx-full{position:absolute;left:0;top:0;width:100%;height:100%}' +
    '.ucfx-a{position:absolute;left:0;top:0;width:0;height:0}' +
    '.ucfx-c{position:absolute;display:flex;flex-direction:column;align-items:center;justify-content:center}' +
    '.ucfx-p,.ucfx-i{position:absolute;background-repeat:no-repeat;background-position:center;background-size:100% 100%}' +
    '.ucfx-card{border-radius:10.667%/8%;overflow:hidden}' +
    '.ucfx-flip{position:absolute;left:0;top:0;width:100%;height:100%;-webkit-transform-style:preserve-3d;transform-style:preserve-3d}' +
    '.ucfx-face{position:absolute;left:0;top:0;width:100%;height:100%;border-radius:10.667%/8%;-webkit-backface-visibility:hidden;backface-visibility:hidden}' +
    '.ucfx-face.ucfx-fr{-webkit-transform:rotateY(180deg);transform:rotateY(180deg)}' +
    '.ucfx-tt b{display:block;font-family:' + SERIF + ';font-weight:900;font-size:1em;letter-spacing:.12em;padding-left:.12em;line-height:1.18;white-space:nowrap}' +
    '.ucfx-tt i{display:flex;align-items:center;font-style:normal;font-family:' + ROUND + ';font-weight:700;font-size:max(9px,.22em);letter-spacing:.4em;padding-left:.4em;margin-top:.7em;white-space:nowrap}' +
    '.ucfx-tt i:before,.ucfx-tt i:after{content:"";display:block;flex:none;width:2.4em;height:1px;background:linear-gradient(90deg,rgba(255,255,255,0),currentColor)}' +
    '.ucfx-tt i:before{margin-right:.9em}.ucfx-tt i:after{margin-left:.5em;background:linear-gradient(90deg,currentColor,rgba(255,255,255,0))}' +
    '.ucfx-rv small{display:block;font-family:' + ROUND + ';font-weight:700;font-size:max(11px,.4em);letter-spacing:.08em;padding:.42em 1em .46em;border-radius:2em;margin-bottom:.45em;white-space:nowrap;color:var(--ucfx-t);background:var(--ucfx-n7);box-shadow:inset 0 0 0 1px var(--ucfx-g4)}' +
    '.ucfx-rv b{display:block;font-family:' + SERIF + ';font-weight:900;letter-spacing:.1em;padding-left:.1em;line-height:1.15;white-space:nowrap}' +
    '.ucfx-rv em{display:block;font-style:normal;font-family:' + ROUND + ';font-weight:700;font-size:max(10px,.34em);letter-spacing:.16em;margin-top:.6em;color:var(--ucfx-t);opacity:.88;white-space:nowrap}' +
    '.ucfx-ws{display:flex;flex-wrap:wrap;justify-content:center;gap:.5em .6em;max-width:100%;padding:0 .6em}' +
    '.ucfx-ws span{display:inline-flex;align-items:center;gap:.55em;padding:.46em 1em .5em;border-radius:2em;font-family:' + ROUND + ';font-weight:700;letter-spacing:.06em;white-space:nowrap;color:var(--ucfx-t);background:var(--ucfx-n7);box-shadow:inset 0 0 0 1px var(--ucfx-g4)}' +
    '.ucfx-ws em{font-style:normal;font-size:.8em;letter-spacing:.16em}' +
    '.ucfx-st{display:flex;align-items:center;gap:.38em;white-space:nowrap;font-family:' + SERIF + ';font-weight:900;letter-spacing:.1em;line-height:1.1;padding:.36em .62em .38em .72em;border-radius:.34em;background:var(--ucfx-n9)}' +
    '.ucfx-st:before,.ucfx-st:after{content:"";display:block;flex:none;width:.2em;height:.2em;background:currentColor;opacity:.75;-webkit-transform:rotate(45deg);transform:rotate(45deg)}' +
    '.ucfx-ch1{position:absolute;display:flex;align-items:center;justify-content:center;font-family:' + SERIF + ';font-weight:900;line-height:1;white-space:nowrap}' +
    '.ucfx-pn{display:flex;flex-direction:column;align-items:center;gap:.42em;padding:.9em 1.5em 1em;border-radius:.8em;max-width:100%;text-align:center;color:var(--ucfx-t);background:var(--ucfx-n9);box-shadow:inset 0 0 0 1px var(--ucfx-g5),0 .5em 1.4em rgba(0,0,0,.35)}' +
    '.ucfx-pn b{font-family:' + SERIF + ';font-weight:900;letter-spacing:.08em;line-height:1.3}' +
    '.ucfx-pn small{font-family:' + ROUND + ';font-weight:700;font-size:max(10px,.46em);letter-spacing:.18em;color:var(--ucfx-g);line-height:1.4}' +
    '.ucfx-pn span{display:block;width:3em;height:2.4em;background:center/contain no-repeat}';
  function css() {
    if (D.getElementById('ucfx-css')) return;
    var st = D.createElement('style');
    st.id = 'ucfx-css';
    st.textContent = CSS;
    (D.head || D.documentElement).appendChild(st);
  }

  /* ───────── 小圖（SVG 字串 → data URI；全部快取） ───────── */
  function P(d, f, st, sw, ex) { return '<path d="' + d + '" fill="' + (f || 'none') + '"' + (st ? ' stroke="' + st + '" stroke-width="' + (sw == null ? 1 : sw) + '"' : '') + (ex || '') + '/>'; }
  function Ci(x, y, r, f, st, sw, ex) { return '<circle cx="' + r1(x) + '" cy="' + r1(y) + '" r="' + r1(r) + '" fill="' + (f || 'none') + '"' + (st ? ' stroke="' + st + '" stroke-width="' + (sw == null ? 1 : sw) + '"' : '') + (ex || '') + '/>'; }
  function G(t, s) { return '<g transform="' + t + '">' + s + '</g>'; }
  function dia(x, y, r, f, ex) { return P('M' + r1(x) + ',' + r1(y - r) + 'L' + r1(x + r) + ',' + r1(y) + 'L' + r1(x) + ',' + r1(y + r) + 'L' + r1(x - r) + ',' + r1(y) + 'Z', f, null, 0, ex); }
  function spkD(x, y, R) { var w = R * .24; return 'M' + r1(x) + ',' + r1(y - R) + 'Q' + r1(x + w) + ',' + r1(y - w) + ' ' + r1(x + R) + ',' + r1(y) + 'Q' + r1(x + w) + ',' + r1(y + w) + ' ' + r1(x) + ',' + r1(y + R) + 'Q' + r1(x - w) + ',' + r1(y + w) + ' ' + r1(x - R) + ',' + r1(y) + 'Q' + r1(x - w) + ',' + r1(y - w) + ' ' + r1(x) + ',' + r1(y - R) + 'Z'; }
  function starPts(cx, cy, R, r) { var o = [], i, a, q; for (i = 0; i < 10; i++) { a = -PI / 2 + i * PI / 5; q = i % 2 ? r : R; o.push(r1(cx + q * Math.cos(a)) + ',' + r1(cy + q * Math.sin(a))); } return o; }
  function starD(cx, cy, R, r) { return 'M' + starPts(cx, cy, R, r).join('L') + 'Z'; }
  function starRight(cx, cy, R, r) { return 'M' + starPts(cx, cy, R, r).slice(0, 6).join('L') + 'L' + r1(cx) + ',' + r1(cy) + 'Z'; }
  function svgUrl(svg) { return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")'; }
  var UC = {}, UCN = 0;
  function pic(key, vb, inner) {
    if (UC[key]) return UC[key];
    if (++UCN > 200) { UC = {}; UCN = 1; }
    UC[key] = svgUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '"><g stroke-linecap="round" stroke-linejoin="round">' + inner + '</g></svg>');
    return UC[key];
  }

  // 面具（和卡面同一個輪廓：貓眼形、上揚的尾端）
  var MASK = 'M-50,-15C-44,-12 -31,-16 -19,-14C-11,-12.6 -5,-8.5 0,-8.5C5,-8.5 11,-12.6 19,-14C31,-16 44,-12 50,-15C49,-1 41,12 25,13.5C14,14.5 7,9.5 0,5C-7,9.5 -14,14.5 -25,13.5C-41,12 -49,-1 -50,-15Z';
  var EYES = 'M7.5,-.5C11.5,-6.5 23,-8.5 32,-5.5C27.5,3 15,5 7.5,-.5ZM-7.5,-.5C-11.5,-6.5 -23,-8.5 -32,-5.5C-27.5,3 -15,5 -7.5,-.5Z';
  var MASK_L = 'M0,-8.5C-5,-8.5 -11,-12.6 -19,-14C-31,-16 -44,-12 -50,-15C-49,-1 -41,12 -25,13.5C-14,14.5 -7,9.5 0,5Z';
  var EYE_L = 'M-7.5,-.5C-11.5,-6.5 -23,-8.5 -32,-5.5C-27.5,3 -15,5 -7.5,-.5Z';
  var MASK_HI = 'M-44,-12.4C-36,-13.6 -27,-14.6 -19.5,-13M44,-12.4C36,-13.6 27,-14.6 19.5,-13';
  var EO = ' fill-rule="evenodd"';
  var MVB = '-54 -22 108 42';
  function maskU(p, kind) {
    var f, d, t, h;
    if (kind === 'spy') { f = p.spyM; d = mix(p.spyM, '#000000', .55); t = p.gold; h = p.spyL; } else { f = p.gold; d = p.goldD; t = p.goldL; h = '#FFFFFF'; }
    return pic('mask' + kind + p.id, MVB,
      P(MASK + EYES, d, null, 0, EO + ' transform="translate(0 3)" opacity=".6"') +
      P(MASK + EYES, f, t, 2, EO) +
      P(MASK_L + EYE_L, mix(f, '#000000', .22), null, 0, EO + ' opacity=".5"') +
      P(MASK_HI, 'none', h, 1.6, ' opacity=".85"') +
      dia(0, -11.6, 3.4, t) + dia(0, -11.6, 1.4, '#FFFFFF') + dia(-47, -12.6, 1.6, t) + dia(47, -12.6, 1.6, t));
  }
  function spkU(c) { return pic('spk' + c, '-10 -10 20 20', P(spkD(0, 0, 9.6), c) + Ci(0, 0, 1.5, '#FFFFFF', null, 0, ' opacity=".9"')); }
  function dotBg(c, a) { return 'background:radial-gradient(closest-side,' + rgba(c, a) + ',' + rgba(c, a * .5) + ' 45%,' + rgba(c, 0) + ');'; }
  function glowBg(c, a) { return 'background:radial-gradient(closest-side,' + rgba(c, a) + ' 0%,' + rgba(c, a * .5) + ' 38%,' + rgba(c, a * .16) + ' 68%,' + rgba(c, 0) + ' 100%);'; }
  function starU(c) {
    return pic('star' + c, '-12 -12 24 24', P(starD(0, 1.3, 10.6, 4.5), mix(c, '#000000', .45)) + P(starD(0, 0, 10.6, 4.5), c, mix(c, '#FFFFFF', .55), .6) +
      P(starRight(0, 0, 10.6, 4.5), mix(c, '#FFFFFF', .3)) + Ci(-3, -2.4, 1.1, '#FFFFFF', null, 0, ' opacity=".85"'));
  }
  function ribbonU(c) {
    var d = 'M0,1C5,5 5,10 0,14S-5,23 0,27S5,36 0,40';
    return pic('rib' + c, '-6 -2 12 44', P(d, 'none', mix(c, '#000000', .35), 3.4, ' transform="translate(.6 .8)"') + P(d, 'none', c, 3.2) + P(d, 'none', mix(c, '#FFFFFF', .5), 1, ' transform="translate(-.7 0)" opacity=".8"'));
  }
  function ballotU(p) {
    var edge = mix(p.gold, '#4A3A28', .45), paper = '#FBF5E8', sh = 'M-13.5,-7.5L12.5,-9.5L14,7.5L-12,9.5Z';
    return pic('bal' + p.id, '-16 -12 32 24',
      P(sh, '#000000', null, 0, ' transform="translate(.8 1.5)" opacity=".25"') + P(sh, paper, edge, .9) +
      P('M.05,-8.55L12.5,-9.5L14,7.5L.7,8.6Z', '#E6DBC6', null, 0, ' opacity=".6"') + P('M0,-8.6L.7,8.6', 'none', edge, .7, ' opacity=".6"') +
      P('M-10.5,-3.2H-3.6M-10.2,.6H-3.4M-9.9,4.2H-5.2', 'none', mix(edge, paper, .35), .7) +
      Ci(7, -.4, 2.9, p.spyM, p.gold, .7) + dia(7, -.4, 1.1, p.goldL));
  }
  // 立體投票箱：上蓋、正面、側面（賽璐璐分色）＋金色飾邊＋面具徽記
  function boxU(p) {
    var base = mix(mix(p.brand, '#6A3FA0', .35), p.night, .5), fr = mix(base, '#FFFFFF', .04), top = mix(base, '#FFFFFF', .24), side = mix(base, '#000000', .34), g = p.gold, gD = p.goldD;
    return pic('box' + p.id, '0 0 120 112',
      '<ellipse cx="60" cy="105" rx="52" ry="5.5" fill="#000000" opacity=".32"/>' +
      P('M96,34L112,20V86L96,100Z', side, gD, 1.2) + P('M8,34H96V100H8Z', fr, gD, 1.2) + P('M8,34H50V100H8Z', '#FFFFFF', null, 0, ' opacity=".05"') +
      P('M14,40H90V94H14Z', 'none', g, 1.4, ' opacity=".9"') + P('M17.6,43.6H86.4V90.4H17.6Z', 'none', g, .7, ' opacity=".45"') +
      P('M104,30V84', 'none', g, .8, ' opacity=".45"') +
      P('M8,34L24,20H112L96,34Z', top, gD, 1.2) + P('M12,32.6L25,21.6H108', 'none', '#FFFFFF', .8, ' opacity=".3"') +
      P('M41,29.6L47.6,24.4H80.6L74,29.6Z', '#0E0A14', g, 1.1) +
      G('translate(52 68) scale(.44)', P(MASK + EYES, g, null, 0, EO) + P(MASK_L + EYE_L, '#000000', null, 0, EO + ' opacity=".2"')) +
      dia(52, 56.5, 2.4, g) + dia(30, 68, 1.4, g, ' opacity=".7"') + dia(74, 68, 1.4, g, ' opacity=".7"') +
      P('M4,98H100V105H4Z', mix(base, '#000000', .45), gD, 1) + P('M100,98L114,84V91L100,105Z', mix(base, '#000000', .6), gD, 1));
  }
  // 懷錶（指針另外一張圖，才能單獨轉）
  function clockU(p) {
    var g = p.gold, gD = p.goldD, ink = '#2A2233', t = '', i, a, r0;
    for (i = 0; i < 12; i++) { a = i * PI / 6; r0 = i % 3 ? 18.6 : 16.4; t += 'M' + r1(Math.sin(a) * r0) + ',' + r1(-Math.cos(a) * r0) + 'L' + r1(Math.sin(a) * 20.6) + ',' + r1(-Math.cos(a) * 20.6); }
    return pic('clk' + p.id, '-32 -40 64 72',
      Ci(0, -34, 4.2, 'none', gD, 3.4) + Ci(0, -34, 4.2, 'none', g, 1.8) +
      '<rect x="-4.6" y="-32.4" width="9.2" height="6.4" rx="1.8" fill="' + g + '" stroke="' + gD + '" stroke-width="1"/>' +
      Ci(0, 3, 28, '#000000', null, 0, ' opacity=".28"') + Ci(0, 0, 28, gD) + Ci(0, 0, 26.6, g) +
      P('M-26.6,0A26.6,26.6 0 0 1 0,-26.6V-22.8A22.8,22.8 0 0 0 -22.8,0Z', '#FFFFFF', null, 0, ' opacity=".28"') +
      Ci(0, 0, 22.8, '#FBF6EA', gD, 1) + Ci(0, 0, 21.6, 'none', mix(g, '#FBF6EA', .5), .6) +
      P(t, 'none', ink, 1.4) + P('M0,0L-8.4,-8.2', 'none', ink, 2.8) + Ci(0, 0, 2.6, g, gD, .8));
  }
  function handU() { return pic('hand', '-3 -24 6 28', P('M0,2.6V-18.6', 'none', '#2A2233', 2.1) + P('M0,-22.6L2,-18.4L0,-16.8L-2,-18.4Z', '#2A2233') + Ci(0, 0, 1.3, '#2A2233')); }
  var SH = 'M150,80C171,90 193,94 213,92C214,147 197,192 150,220C103,192 86,147 87,92C107,94 129,90 150,80Z';
  var SH_L = 'M150,80C129,90 107,94 87,92C86,147 103,192 150,220Z';
  function shieldU(p) {
    var c = p.civ, d = mix(c, '#0B1630', .42), g = p.gold;
    return pic('sh' + p.id, '78 72 144 158',
      P(SH, '#000000', null, 0, ' transform="translate(0 6)" opacity=".3"') + P(SH, d, g, 4.4) + P(SH_L, c) + P(SH, 'none', g, 4.4) +
      G('translate(150 150) scale(.84) translate(-150 -150)', P(SH, 'none', mix(c, '#FFFFFF', .38), 1.8, ' opacity=".75"')) +
      P(starD(150, 147, 39, 16.5), mix(c, '#000000', .45), null, 0, ' transform="translate(0 3.4)"') + P(starD(150, 147, 39, 16.5), '#F7F4FF', g, 2.2) +
      P(starRight(150, 147, 39, 16.5), mix('#F7F4FF', c, .22)) + P(spkD(197, 104, 7), '#FFFFFF'));
  }
  function crownU(p) {
    var g = p.gold, gD = p.goldD, gL = p.goldL, body = 'M-20,8L-23.5,-12L-10,-3L0,-17.5L10,-3L23.5,-12L20,8Z';
    return pic('crown' + p.id, '-28 -25 56 42',
      P(body, gD, null, 0, ' transform="translate(0 2.6)"') + P(body, g, gD, 1.4) + P('M0,-17.5L10,-3L23.5,-12L20,8H0Z', gL, null, 0, ' opacity=".42"') +
      '<rect x="-21.5" y="6" width="43" height="7.4" rx="2.2" fill="' + g + '" stroke="' + gD + '" stroke-width="1.4"/>' +
      '<rect x="0" y="7.2" width="20" height="5" fill="' + gL + '" opacity=".35"/>' +
      dia(0, 9.7, 2.8, p.spyM) + Ci(-11, 9.7, 1.9, p.civ) + Ci(11, 9.7, 1.9, p.civ) +
      Ci(-23.5, -13.6, 2.5, gL, gD, 1) + Ci(0, -19.2, 2.7, gL, gD, 1) + Ci(23.5, -13.6, 2.5, gL, gD, 1) +
      P('M-17.5,3.5L-19.5,-6.5', 'none', '#FFFFFF', 1.3, ' opacity=".6"'));
  }
  function medalU(p) {
    var g = p.gold, gD = p.goldD, gL = p.goldL, b = p.brand, bump = '', i, a;
    for (i = 0; i < 16; i++) { a = i / 16 * 2 * PI; bump += Ci(Math.cos(a) * 19, Math.sin(a) * 19, 5.2, i % 2 ? gD : g); }
    return pic('medal' + p.id, '-30 -30 60 76',
      P('M-9,10L-19,42L-11.5,37L-5,44L1,14Z', b, mix(b, '#000000', .4), 1) + P('M9,10L19,42L11.5,37L5,44L-1,14Z', mix(b, '#000000', .2), mix(b, '#000000', .45), 1) +
      Ci(0, 2, 23, '#000000', null, 0, ' opacity=".25"') + bump + Ci(0, 0, 19, gD) + Ci(0, 0, 16.6, g, gL, 1) + Ci(0, 0, 12.6, 'none', gD, .9, ' opacity=".6"') +
      P(starD(0, .8, 9.6, 4), gD) + P(starD(0, 0, 9.6, 4), gL) + P(starRight(0, 0, 9.6, 4), '#FFFFFF', null, 0, ' opacity=".45"') +
      P('M-12,-8A14,14 0 0 1 -4,-14', 'none', '#FFFFFF', 1.4, ' opacity=".6"'));
  }
  function pearlCardU(p) {
    return pic('pcard' + p.id, '0 0 30 40',
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".5" stop-color="#E6DEF6"/><stop offset="1" stop-color="#D3E3F4"/></linearGradient></defs>' +
      '<rect x="1" y="1.6" width="28" height="38" rx="3.6" fill="#000000" opacity=".18"/>' +
      '<rect x="1" y="1" width="28" height="38" rx="3.6" fill="url(#g)" stroke="' + p.gold + '" stroke-width="1"/>' +
      '<rect x="3.8" y="3.8" width="22.4" height="32.4" rx="2.2" fill="none" stroke="#A797D2" stroke-width=".6"/>' +
      P('M1.6,25L28.4,11V15.5L1.6,29.5Z', '#FFFFFF', null, 0, ' opacity=".6"') + P(spkD(15, 20, 5.2), '#B9A8E0') + P(spkD(15, 20, 2.4), '#FFFFFF') +
      dia(15, 7.4, 1.1, p.gold) + dia(15, 32.6, 1.1, p.gold));
  }
  function pearlRingU(p) {
    var s = '', i, a;
    for (i = 0; i < 18; i++) { a = i / 18 * 2 * PI; s += Ci(Math.cos(a) * 24, Math.sin(a) * 30, 3.2, i % 3 ? '#F4F0FA' : '#FFFFFF', '#BDB3D9', .5); }
    return pic('pring' + p.id, '-32 -38 64 76', '<ellipse cx="0" cy="0" rx="24" ry="30" fill="none" stroke="' + p.gold + '" stroke-width="1.2" opacity=".8"/>' + s +
      P(spkD(0, 0, 11), '#FFFFFF') + P(spkD(0, 0, 11), 'none', '#CFC4EA', .7) + P(spkD(9, -11, 3.6), '#FFFFFF', null, 0, ' opacity=".8"'));
  }
  function scaleU(p) {
    var g = p.gold, gD = p.goldD;
    var pan = function (x) { return P('M' + (x - 7) + ',3L' + x + ',-12L' + (x + 7) + ',3', 'none', g, 1) + P('M' + (x - 9.5) + ',3H' + (x + 9.5) + 'A9.5,4.6 0 0 1 ' + (x - 9.5) + ',3Z', g, gD, 1); };
    return pic('scale' + p.id, '-32 -26 64 52', P('M0,-18V18', 'none', gD, 3.6) + P('M0,-18V18', 'none', g, 2.2) + P('M-11,20H11', 'none', g, 3.2) + P('M-22,-12H22', 'none', g, 2.2) +
      Ci(0, -20, 3, g, gD, .9) + pan(-22) + pan(22));
  }
  // 布幔頂（一格一個扇形，repeat-x 鋪滿）
  function valU(p) {
    var c0 = mix(p.vel, '#140510', .45), c1 = mix(p.vel, '#FFFFFF', .12);
    return pic('val' + p.id, '0 0 50 40',
      P('M0,0H50V22C50,31 39,36 25,36C11,36 0,31 0,22Z', c0) + P('M0,0H50V13C50,21 39,26 25,26C11,26 0,21 0,13Z', c1, null, 0, ' opacity=".55"') +
      P('M0,22C0,31 11,36 25,36C39,36 50,31 50,22', 'none', p.gold, 1.7) + P('M0,24V33M50,24V33', 'none', p.gold, 1.7) + Ci(0, 23, 2.8, p.gold) + Ci(50, 23, 2.8, p.gold));
  }
  function swirlU(p) {
    var arc = function (r, a0, a1) { return 'M' + r1(r * Math.cos(a0)) + ',' + r1(r * Math.sin(a0)) + 'A' + r + ',' + r + ' 0 0 1 ' + r1(r * Math.cos(a1)) + ',' + r1(r * Math.sin(a1)); };
    var s = '', i, a;
    for (i = 0; i < 3; i++) {
      a = i * 2 * PI / 3;
      s += P(arc(45, a, a + 1.75), 'none', p.brand, 3.2, ' opacity=".3"') + P(arc(45, a + .3, a + 1.75), 'none', p.brandL, 1.1, ' opacity=".85"');
      s += P(arc(33, a + 1, a + 2.4), 'none', p.gold, 2, ' opacity=".35"') + P(spkD(r1(45 * Math.cos(a + 1.75)), r1(45 * Math.sin(a + 1.75)), 3.4), '#FFFFFF', null, 0, ' opacity=".9"');
    }
    return pic('swirl' + p.id, '-50 -50 100 100', s);
  }

  /* ───────── 卡面（UCArt 的 HTML → 單一元素的背景圖） ───────── */
  var faceCache = {};
  function faceBg(html, key) {
    if (faceCache[key]) return faceCache[key];
    html = String(html || '');
    var m = /style="background:([^"]*)"/.exec(html), s = html.indexOf('<svg'), e = html.lastIndexOf('</svg>'), out = '';
    if (m && s >= 0 && e > s) out = 'background:' + svgUrl(html.slice(s, e + 6)) + ' center/100% 100% no-repeat,' + m[1] + ';';
    if (out) faceCache[key] = out;
    return out;
  }
  function plainCard(p, c) { return 'background:linear-gradient(160deg,' + mix(c, '#FFFFFF', .18) + ',' + mix(c, '#000000', .5) + ');box-shadow:inset 0 0 0 2px ' + rgba(p.gold, .7) + ';'; }
  function backBg(p) { var A = ART(), h = ''; try { h = A && A.back ? A.back(p.id) : ''; } catch (e) { h = ''; } return faceBg(h, 'b:' + p.id) || plainCard(p, p.brandD); }
  function roleBg(p, role) {
    var A = ART(), h = '';
    try { h = A && A.role ? A.role(role, p.id) : ''; } catch (e) { h = ''; }
    return faceBg(h, 'r:' + p.id + ':' + role) || plainCard(p, role === 'spy' ? p.spy : role === 'blank' ? '#D9D3E6' : p.civ);
  }

  /* ───────── 執行框架（和 panic-fx.js 同一套） ───────── */
  var chans = {}, multi = {};
  var reduceMQ = null;
  try { reduceMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch (e) { reduceMQ = null; }

  function end(run, ok) {
    if (run.done) return;
    run.done = true;
    var i, L;
    for (i = 0; i < run.timers.length; i++) clearTimeout(run.timers[i]);
    for (i = 0; i < run.anims.length; i++) { try { run.anims[i].cancel(); } catch (e) { /* 略過 */ } }
    run.anims = [];
    try { if (run.root && run.root.parentNode) run.root.parentNode.removeChild(run.root); } catch (e) { /* 略過 */ }
    if (run.cap) { L = multi[run.ch] || []; i = L.indexOf(run); if (i >= 0) L.splice(i, 1); }
    else if (chans[run.ch] === run) chans[run.ch] = null;
    try { run.res(ok); } catch (e) { /* 略過 */ }
  }
  function stop(ch, ok) { var r = chans[ch], L = multi[ch]; if (r) end(r, ok); if (L) while (L.length) end(L[0], ok); }
  // build(run, reduce, opts, pal) 建好 DOM、排好動畫，回傳總長（未縮放的毫秒）；cap：可同時播放的數量（選票）
  function begin(ch, opts, base, build, cap) {
    var run = { ch: ch, cap: cap || 0, k: 1, anims: [], timers: [], done: false, res: null, root: null };
    var pr = new Promise(function (r) { run.res = r; });
    try {
      opts = opts && typeof opts === 'object' ? opts : {};
      if (opts.mode === 'off' || !D || !D.body) { run.done = true; run.res(true); return pr; }
      css();
      if (cap) { var L = multi[ch] || (multi[ch] = []); while (L.length >= cap) end(L[0], false); L.push(run); }
      else { stop(ch, false); chans[ch] = run; }
      run.k = opts.mode === 'short' ? .4 : 1;
      run.nf = !!opts.noFlash;
      var reduce = !!opts.reduce || !HAS_WAAPI || !!(reduceMQ && reduceMQ.matches);
      var host = opts.host && opts.host.nodeType === 1 && opts.host.appendChild ? opts.host : D.body;
      var p = pal(opts.theme);
      var root = D.createElement('div');
      root.className = 'ucfx' + (host === D.body || host === D.documentElement ? ' ucfx-fixed' : '');
      root.setAttribute('aria-hidden', 'true');
      root.style.cssText = '--ucfx-t:' + p.text + ';--ucfx-g:' + p.gold + ';--ucfx-g4:' + rgba(p.gold, .45) + ';--ucfx-g5:' + rgba(p.gold, .55) + ';--ucfx-n7:' + rgba(p.night, .74) + ';--ucfx-n9:' + rgba(p.night, .9);
      host.appendChild(root);
      run.root = root;
      var R = root.getBoundingClientRect();
      run.R = R; run.W = R.width || window.innerWidth || 390; run.H = R.height || window.innerHeight || 700;
      run.u = Math.min(run.W, run.H, 640) / 100;
      var total = build(run, reduce, opts, p) || base;
      run.timers.push(setTimeout(function () { end(run, true); }, Math.round(total * run.k) + 40));
    } catch (e) {
      end(run, false);
    }
    return pr;
  }
  // WAAPI：時間全部乘上 run.k（short 模式）。多個關鍵影格時，緩動套在「每一段」上（整體 linear），offset 才會準。
  function an(run, el, frames, dur, delay, easing, o) {
    if (!el || !HAS_WAAPI || run.done) return null;
    try {
      var ez = easing || OUT, i;
      if (frames.length > 2) {
        var se = ez === POP ? 'cubic-bezier(.25,1.3,.5,1)' : ez;
        for (i = 0; i < frames.length - 1; i++) if (!frames[i].easing) frames[i].easing = se;
        ez = 'linear';
      }
      var t = { duration: Math.max(16, dur * run.k), delay: (delay || 0) * run.k, easing: ez, fill: (o && o.fill) || 'both', iterations: (o && o.it) || 1 };
      var a = el.animate(frames, t);
      run.anims.push(a);
      return a;
    } catch (e) { return null; }
  }
  // 退場淡出（fill: forwards，等待期間不會蓋掉進場動畫）
  function fade(run, el, at, dur, from) { return an(run, el, [{ opacity: from == null ? 1 : from }, { opacity: 0 }], dur || 260, at, 'ease-in', { fill: 'forwards' }); }
  function div(par, cls, style, html) {
    var d = D.createElement('div');
    if (cls) d.className = cls;
    if (style) d.style.cssText = style;
    if (html) d.innerHTML = html;
    par.appendChild(d);
    return d;
  }
  function full(par, style, html) { return div(par, 'ucfx-full', style, html); }
  // 單一元素：中心在 (x, y)、大小 w×h（小圖、光暈、粒子）
  function sp(par, x, y, w, h, style, cls) { return div(par, cls || 'ucfx-p', 'left:' + r1(x - w / 2) + 'px;top:' + r1(y - h / 2) + 'px;width:' + r1(w) + 'px;height:' + r1(h) + 'px;' + (style || '')); }
  function img(u) { return 'background-image:' + u + ';'; }
  function attr(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;'); }
  // 錨點＋內容：錨點放在 (x, y)，內容 w×h 置中（flex 置中，不必量字寬）；錨點和內容可以各自做動畫
  function node(par, x, y, w, h, html, cls, style) {
    var a = div(par, 'ucfx-a', 'left:' + r1(x) + 'px;top:' + r1(y) + 'px');
    a.c = div(a, 'ucfx-c' + (cls ? ' ' + cls : ''), 'left:' + r1(-w / 2) + 'px;top:' + r1(-h / 2) + 'px;width:' + r1(w) + 'px;height:' + r1(h) + 'px;' + (style || ''), html);
    return a;
  }
  function pt(run, r) { // DOMRect（或 {left,top,width,height} / {x,y}）→ 覆蓋層座標的中心點
    if (!r) return null;
    try {
      if (r.getBoundingClientRect) r = r.getBoundingClientRect();
      var l = r.left != null ? r.left : r.x, t = r.top != null ? r.top : r.y, w = r.width || 0, h = r.height || 0;
      var x = l + w / 2 - run.R.left, y = t + h / 2 - run.R.top;
      if (!isFinite(x) || !isFinite(y)) return null;
      return { x: x, y: y, w: w, h: h };
    } catch (e) { return null; }
  }
  function keep(run, c, mx, my) { return { x: clamp(c.x, mx, Math.max(mx, run.W - mx)), y: clamp(c.y, my, Math.max(my, run.H - my)) }; }
  function fitFs(W, n, fs, ls) { return Math.max(12, Math.min(fs, W * .86 / (Math.max(1, n) * (1 + (ls == null ? .12 : ls)) + .5))); }
  // 光束：從畫面上方外的頂點打下來的錐形漸層，左右邊緣自然變淡（假柔光，不用模糊）
  function coneBg(L, x, y, rx, a) {
    var top = -Math.max(80, y * .6), half = Math.atan2(rx, y - top) * 180 / PI;
    return 'background:conic-gradient(from ' + r1(180 - half) + 'deg at ' + r1(x) + 'px ' + r1(top) + 'px,rgba(' + L + ',0) 0deg,rgba(' + L + ',' + r1(a * 40) / 100 + ') ' + r1(half * .45) + 'deg,rgba(' + L + ',' + a + ') ' + r1(half) + 'deg,rgba(' + L + ',' + r1(a * 40) / 100 + ') ' + r1(half * 1.55) + 'deg,rgba(' + L + ',0) ' + r1(half * 2) + 'deg,rgba(' + L + ',0) 360deg);';
  }
  function vig(run, x, y, p, a0, a1) {
    if (!p.dark) { a0 = a0 * .6 + .3; a1 = a1 * .5 + .44; }   // 亮色主題：暗幕要更深，特效上的字才讀得清楚
    return full(run.root, 'background:radial-gradient(circle at ' + r1(x) + 'px ' + r1(y) + 'px,' + rgba(p.night, a0) + ' 0%,' + rgba(p.night, a1) + ' ' + r1(Math.max(run.W, run.H) * .72) + 'px)'); }
  // 標題：明朝體大字（金色厚邊）＋兩側金線的小標
  function title(run, par, x, y, text, kick, fs, p, o) {
    o = o || {};
    var html = '<b style="color:' + (o.col || p.text) + ';text-shadow:0 .035em 0 ' + (o.edge || p.goldD) + ',0 .075em 0 rgba(0,0,0,.38)">' + esc(text) + '</b>' + (kick ? '<i style="color:' + (o.kc || p.gold) + '">' + esc(kick) + '</i>' : '');
    var N = hx(p.night).join(','), n = String(text).length, a = o.plate == null ? (p.dark ? .5 : .66) : o.plate;
    // 字後面墊一片柔和的暗色橢圓（放射漸層），亮色桌面上也讀得清楚
    var plate = a ? 'background:radial-gradient(' + r1(fs * (n * .6 + 1.8)) + 'px ' + r1(fs * 1.45) + 'px at 50% 50%,rgba(' + N + ',' + a + '),rgba(' + N + ',' + r1(a * 55) / 100 + ') 55%,rgba(' + N + ',0) 100%);' : '';
    return node(par, x, y, Math.max(run.W, fs * 8), fs * 2.8, html, 'ucfx-tt', 'font-size:' + r1(fs) + 'px;' + plate);
  }
  function rise(run, n, fs, delay, dur) { an(run, n.c, [{ opacity: 0, transform: 'translateY(' + r1(fs * .35) + 'px) scale(.96)' }, { opacity: 1, transform: 'none' }], dur || 420, delay, OUT); }
  // 小粒子：亮點往外散（位移、透明度分開做，速度才連續）
  function burst(run, par, x, y, n, rad, s, cols, delay, dur) {
    var i, a, r, e;
    for (i = 0; i < n; i++) {
      a = i / n * 2 * PI + rnd(-.3, .3); r = rad * rnd(.7, 1.15);
      e = sp(par, x, y, s, s, img(spkU(cols[i % cols.length])));
      an(run, e, [{ transform: 'translate(0,0) scale(.4) rotate(0deg)' }, { transform: 'translate(' + r1(Math.cos(a) * r) + 'px,' + r1(Math.sin(a) * r) + 'px) scale(.75) rotate(140deg)' }], dur || 560, delay + i * 12, DECEL);
      an(run, e, [{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: .9, offset: .55 }, { opacity: 0 }], dur || 560, delay + i * 12, 'linear');
    }
  }
  function twinkle(run, par, x, y, s, c, delay, dur) {
    var e = sp(par, x, y, s, s, img(spkU(c)));
    an(run, e, [{ opacity: 0, transform: 'scale(0) rotate(0deg)' }, { opacity: 1, transform: 'scale(1) rotate(45deg)', offset: .45 }, { opacity: 0, transform: 'scale(.15) rotate(90deg)' }], dur || 620, delay, 'ease-in-out');
    return e;
  }
  // 細細的光點漂移（灰塵、淚光、珍珠粉）
  function motes(run, par, n, box, c, s, dy, delay, dur) {
    var i, e, d, dl;
    for (i = 0; i < n; i++) {
      d = s * rnd(.6, 1.3); dl = delay + rnd(0, dur * .4);
      e = sp(par, box.x + rnd(-box.w, box.w) / 2, box.y + rnd(-box.h, box.h) / 2, d, d, dotBg(c, .95));
      an(run, e, [{ transform: 'translate(0,0)' }, { transform: 'translate(' + r1(rnd(-1, 1) * Math.abs(dy) * .3) + 'px,' + r1(dy * rnd(.6, 1.2)) + 'px)' }], dur, dl, 'linear');
      an(run, e, [{ opacity: 0 }, { opacity: rnd(.6, 1), offset: .3 }, { opacity: rnd(.4, .8), offset: .7 }, { opacity: 0 }], dur, dl, 'linear');
    }
  }
  // 落下（取樣成多段 linear 關鍵影格：等速下落、正弦擺動、自轉；flip＞0 時用 scaleY 做翻面）
  function fall(run, el, dy, sway, rot, flip, dur, delay) {
    var fr = [], n = flip ? 12 : 8, i, t, ph = rnd(0, 2 * PI), s;
    for (i = 0; i <= n; i++) {
      t = i / n;
      s = 'translate(' + r1(sway * Math.sin(ph + t * PI * 2.3)) + 'px,' + r1(dy * t) + 'px) rotate(' + r1(rot * t) + 'deg)';
      if (flip) s += ' scaleY(' + r1(Math.cos(ph + t * PI * flip) * 100) / 100 + ')';
      fr.push({ offset: t, opacity: t < .06 ? 0 : t > .9 ? 0 : 1, transform: s });
    }
    fr[1].opacity = 1;
    an(run, el, fr, dur, delay, 'linear');
  }
  // 減少動態：一張置中的小卡，淡入淡出
  function simple(run, p, ttl, sub, total, picU) {
    var fs = clamp(run.u * 6.4, 18, 32);
    var html = '<div class="ucfx-pn">' + (picU ? '<span style="background-image:' + attr(picU) + '"></span>' : '') + '<b>' + esc(ttl) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>';
    var n = node(run.root, run.W / 2, run.H * .46, Math.min(run.W - 16, fs * 16), run.H, html, null, 'font-size:' + r1(fs) + 'px');
    an(run, n, [{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 1, offset: .82 }, { opacity: 0 }], total, 0, 'linear');
    return total;
  }

  /* ───────── 熄燈：秘密集會 ───────── */
  function lightsOut(o) {
    return begin('main', o, 1400, function (run, reduce, o, p) {
      var W = run.W, H = run.H, u = run.u, root = run.root;
      if (reduce) return simple(run, p, '秘密集會', 'SECRET GATHERING', 1400, maskU(p, 'gold'));
      var c = pt(run, o.at); c = c ? keep(run, c, W * .2, H * .22) : { x: W / 2, y: H * .5 };
      var rx = clamp(Math.min(W * .42, H * .7), 90, 340), ry = rx * .6, N = hx(p.night).join(','), L = hx(p.light).join(','), la = p.dark ? 1 : .55;
      // 1) 房間整個暗下來
      var dim = full(root, 'background:' + p.night);
      an(run, dim, [{ opacity: 0 }, { opacity: .93, offset: .3 }, { opacity: .93, offset: .38 }, { opacity: 0, offset: .6 }, { opacity: 0 }], 1400, 0, 'ease-in-out');
      // 2) 聚光燈：中間留一個亮洞的暗幕（和全暗交叉淡化）
      var spot = full(root, 'background:radial-gradient(' + r1(rx) + 'px ' + r1(ry) + 'px at ' + r1(c.x) + 'px ' + r1(c.y) + 'px,rgba(' + N + ',0) 0%,rgba(' + N + ',.12) 50%,rgba(' + N + ',.88) 100%)');
      an(run, spot, [{ opacity: 0 }, { opacity: 0, offset: .28 }, { opacity: 1, offset: .52 }, { opacity: 1, offset: .8 }, { opacity: 0 }], 1400, 0, 'ease-in-out');
      // 3) 光束（梯形＋橢圓下緣）與桌上的光圈：放射／線性漸層假光
      var poly = [r1(c.x - rx * .72) + 'px 0px', r1(c.x + rx * .72) + 'px 0px'], i, a;
      for (i = 0; i <= 10; i++) { a = i / 10 * PI; poly.push(r1(c.x + Math.cos(a) * rx * .96) + 'px ' + r1(c.y + Math.sin(a) * ry * .96) + 'px'); }
      var cp = 'polygon(' + poly.join(',') + ')', beam = full(root, coneBg(L, c.x, c.y, rx, r1(13 * la) / 100) + '-webkit-clip-path:' + cp + ';clip-path:' + cp);
      var pool = sp(root, c.x, c.y, rx * 2, ry * 2, 'background:radial-gradient(closest-side,rgba(' + L + ',' + r1(24 * la) / 100 + '),rgba(' + L + ',' + r1(10 * la) / 100 + ') 62%,rgba(' + L + ',0))');
      [beam, pool].forEach(function (e) { an(run, e, [{ opacity: 0 }, { opacity: 0, offset: .34 }, { opacity: 1, offset: .46 }, { opacity: .7, offset: .5 }, { opacity: 1, offset: .56 }, { opacity: 1, offset: .8 }, { opacity: 0 }], 1400, 0, 'ease-out'); });
      motes(run, root, 8, { x: c.x, y: c.y * .6, w: rx * .9, h: c.y * .8 }, p.light, clamp(u * 1.1, 3, 6), -H * .08, 620, 760);
      // 4) 標題
      var fs = fitFs(W, 4, clamp(u * 9.6, 26, 60)), ty = clamp(c.y + fs * .25, fs * 2.2, H - fs * 1.4);
      var mk = sp(root, c.x, ty - fs * 1.35, fs * 1.9, fs * 1.9 * 42 / 108, img(maskU(p, 'gold')));
      an(run, mk, [{ opacity: 0, transform: 'translateY(' + r1(fs * .3) + 'px) scale(.8)' }, { opacity: 1, transform: 'none' }], 380, 600, OUT);
      fade(run, mk, 1080, 240);
      var t = title(run, root, c.x, ty, '秘密集會', 'SECRET GATHERING', fs, p);
      rise(run, t, fs, 640, 420);
      fade(run, t, 1080, 260);
      return 1400;
    });
  }

  /* ───────── 投票開始：誰在說謊？ ───────── */
  function voteStart(o) {
    return begin('main', o, 1200, function (run, reduce, o, p) {
      var W = run.W, H = run.H, u = run.u, root = run.root, i, e;
      if (reduce) return simple(run, p, '誰在說謊？', 'TIME TO VOTE', 1200, boxU(p));
      var fs = fitFs(W, 5, clamp(u * 8.8, 24, 54)), bs = clamp(u * 25, 78, 150), bh = bs * 112 / 120, cx = W / 2;
      var by = clamp(H * .4, bh * .62 + 6, H - bh * .5 - fs * 2.4), ty = by + bh * .5 + fs * 1.05;
      var bg = vig(run, cx, by, p, .3, .78);
      an(run, bg, [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .8 }, { opacity: 0 }], 1200, 0, 'ease-in-out');
      var halo = sp(root, cx, by, bs * 2.6, bs * 2.6, glowBg(p.brand, .34));
      an(run, halo, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1)', offset: .4 }, { opacity: .8, transform: 'scale(1.04)', offset: .8 }, { opacity: 0, transform: 'scale(1.1)' }], 1200, 0, 'ease-out');
      // 投票箱：落下、落地壓扁一下
      var box = node(root, cx, by, bs, bh, '', 'ucfx-i', img(boxU(p)) + 'transform-origin:50% 92%');
      an(run, box, [{ transform: 'translateY(' + r1(-H * .6) + 'px)' }, { transform: 'translateY(0px)' }], 400, 0, ACCEL);
      an(run, box, [{ opacity: 0 }, { opacity: 1 }], 140, 0, 'linear');
      an(run, box.c, [{ transform: 'scale(1.09,.88)' }, { transform: 'scale(.97,1.04)', offset: .45 }, { transform: 'none' }], 280, 400, 'ease-out', { fill: 'forwards' });
      fade(run, box, 960, 220);
      // 懷錶：掉下來、擺盪、指針轉兩圈
      var cs = bs * .5, cl = node(root, cx + bs * .6, by - bh * .3, cs, cs * 1.125, '', 'ucfx-i', img(clockU(p)) + 'transform-origin:50% 6%');
      an(run, cl, [{ transform: 'translateY(' + r1(-H * .55) + 'px)' }, { transform: 'translateY(0px)' }], 380, 110, ACCEL);
      an(run, cl, [{ opacity: 0 }, { opacity: 1 }], 140, 110, 'linear');
      an(run, cl.c, [{ transform: 'rotate(-18deg)' }, { transform: 'rotate(-18deg)', offset: .28 }, { transform: 'rotate(11deg)', offset: .48 }, { transform: 'rotate(-6deg)', offset: .66 }, { transform: 'rotate(2.5deg)', offset: .84 }, { transform: 'rotate(0deg)' }], 900, 110, 'ease-in-out');
      var s = cs / 64, hand = div(cl.c, 'ucfx-p', 'left:' + r1(cs * .5 - 3 * s) + 'px;top:' + r1(cs * .625 - 24 * s) + 'px;width:' + r1(6 * s) + 'px;height:' + r1(28 * s) + 'px;transform-origin:50% 85.71%;' + img(handU()));
      an(run, hand, [{ transform: 'rotate(0deg)' }, { transform: 'rotate(720deg)' }], 820, 300, INOUT);
      fade(run, cl, 960, 220);
      // 落地的光圈與亮點
      var ring = sp(root, cx, by + bh * .44, bs * 1.5, bs * .42, 'border-radius:50%;box-shadow:inset 0 0 0 ' + r1(Math.max(1.5, u * .45)) + 'px ' + rgba(p.gold, .85));
      an(run, ring, [{ opacity: .95, transform: 'scale(.5)' }, { opacity: 0, transform: 'scale(1.5)' }], 420, 400, OUT);
      burst(run, root, cx, by - bh * .1, 6, bs * .9, clamp(u * 3, 9, 16), [p.goldL, '#FFFFFF'], 400, 520);
      // 三張選票滑進投票口
      var sx = cx - bs * .5 + 61 / 120 * bs, sy = by - bh * .5 + 27 / 112 * bh, bw = bs * .3;
      for (i = 0; i < 3; i++) {
        e = sp(root, sx, sy - bw * .22, bw, bw * .75, img(ballotU(p)) + 'transform-origin:50% 100%');
        an(run, e, [{ opacity: 0, transform: 'translate(' + r1((i - 1) * bs * .55) + 'px,' + r1(-bs * .95) + 'px) rotate(' + ((i - 1) * 50 - 10) + 'deg)' },
          { opacity: 1, transform: 'translate(' + r1((i - 1) * bs * .2) + 'px,' + r1(-bs * .45) + 'px) rotate(' + ((i - 1) * 18) + 'deg)', offset: .45 },
          { opacity: 1, transform: 'translate(0px,0px) rotate(0deg) scale(.95,.95)', offset: .78 },
          { opacity: 0, transform: 'translate(0px,' + r1(bw * .15) + 'px) rotate(0deg) scale(.85,.08)' }], 430, 470 + i * 105, 'ease-in');
      }
      // 標題
      var t = title(run, root, cx, ty, '誰在說謊？', 'TIME TO VOTE', fs, p);
      rise(run, t, fs, 460, 360);
      fade(run, t, 960, 220);
      return 1200;
    });
  }

  /* ───────── 出局揭曉 ───────── */
  var VERD = { spy: '是臥底！', blank: '是白板', civ: '是平民' };
  // 主體（ew×eh）放在座位上、文字在下方（放不下改上方，再不行整組移到中間）
  function place(run, at, ew, eh, fs, th) {
    var W = run.W, H = run.H, c = pt(run, at), x = c ? c.x : W / 2, y = c ? c.y : H * .4, gap = fs * .45, tw = Math.max(ew, fs * 5.6), ty;
    x = clamp(x, Math.min(W / 2, tw / 2 + 6), Math.max(W / 2, W - tw / 2 - 6));
    y = clamp(y, Math.min(H / 2, eh / 2 + 6), Math.max(H / 2, H - eh / 2 - 6));
    if (y + eh / 2 + gap + th <= H - 4) ty = y + eh / 2 + gap + th / 2;
    else if (y - eh / 2 - gap - th >= 4) ty = y - eh / 2 - gap - th / 2;
    else { y = Math.max(eh / 2 + 4, (H - (eh + gap + th)) / 2 + eh / 2); ty = y + eh / 2 + gap + th / 2; }
    return { x: x, y: y, ty: ty };
  }
  // 判決文字：名字膠囊＋大字；背後墊一片柔和的暗色橢圓（放射漸層），蓋在座位上也讀得清楚
  function verdict(run, p, x, y, name, text, word, fs, col, edge) {
    var html = (name ? '<small>' + esc(name) + '</small>' : '') + '<b style="color:' + col + ';text-shadow:0 .04em 0 ' + edge + ',0 .085em 0 rgba(0,0,0,.42)">' + esc(text) + '</b>' + (word ? '<em>詞語・' + esc(word) + '</em>' : '');
    var N = hx(p.night).join(','), plate = 'background:radial-gradient(' + r1(fs * 3.9) + 'px ' + r1(fs * 1.9) + 'px at 50% 50%,rgba(' + N + ',.72),rgba(' + N + ',.5) 50%,rgba(' + N + ',0) 100%);';
    return node(run.root, x, y, Math.max(run.W, fs * 8), fs * 3.4, html, 'ucfx-rv', 'font-size:' + r1(fs) + 'px;' + plate);
  }
  // 面具碎裂的幾何：撞擊點放射 8 道裂痕＋一圈內環 → 16 片（座標是面具的 viewBox）
  function shardGeo() {
    var ix = rnd(-8, 6), iy = rnd(-7, -2), n = 8, rays = [], sh = [], i, A, B, aB, am, rm, a1, m1, b1, ring = '', c0 = '', c1 = '';
    var q = function (x, y) { return r1((x + 54) / 108 * 100) + '% ' + r1((y + 22) / 42 * 100) + '%'; };
    var at = function (a, r) { return [ix + Math.cos(a) * r, iy + Math.sin(a) * r]; };
    var add = function (poly, a, k) {
      var cx = 0, cy = 0;
      poly.forEach(function (pp) { cx += clamp(pp[0], -50, 50); cy += clamp(pp[1], -16, 14); });
      cx /= poly.length; cy /= poly.length;
      sh.push({ poly: poly.map(function (pp) { return q(pp[0], pp[1]); }).join(','), ox: r1((cx + 54) / 108 * 100), oy: r1((cy + 22) / 42 * 100), a: a, k: k });
    };
    for (i = 0; i < n; i++) rays.push({ a: (i + rnd(-.28, .28)) / n * 2 * PI - PI / 2, r: rnd(8, 12.5) });
    for (i = 0; i < n; i++) {
      A = rays[i]; B = rays[(i + 1) % n]; aB = B.a + (i === n - 1 ? 2 * PI : 0);
      am = (A.a + aB) / 2; rm = (A.r + B.r) / 2 * rnd(.95, 1.25);
      a1 = at(A.a, A.r); m1 = at(am, rm); b1 = at(aB, B.r);
      add([[ix, iy], a1, m1, b1], am, 0);
      add([a1, at(A.a, 140), at(am, 140), at(aB, 140), b1, m1], am, 1);
      ring += (i ? 'L' : 'M') + r1(a1[0]) + ',' + r1(a1[1]) + 'L' + r1(m1[0]) + ',' + r1(m1[1]);
      var k1 = at(A.a + rnd(-.08, .08), 26), e1 = at(A.a + rnd(-.05, .05), 70), seg = 'M' + r1(ix) + ',' + r1(iy) + 'L' + r1(a1[0]) + ',' + r1(a1[1]) + 'L' + r1(k1[0]) + ',' + r1(k1[1]) + 'L' + r1(e1[0]) + ',' + r1(e1[1]);
      if (i % 3 === 0) c0 += seg; else c1 += seg;
    }
    return { sh: sh, c0: c0, c1: c1 + ring + 'Z' };
  }
  function crackU(d) {
    return svgUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + MVB + '"><defs><clipPath id="k"><path d="' + MASK + EYES + '" clip-rule="evenodd"/></clipPath></defs><g clip-path="url(#k)" fill="none" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="' + d + '" stroke="#2A0410" stroke-width="2.4" opacity=".55"/><path d="' + d + '" stroke="#FFF3EE" stroke-width="1"/></g></svg>');
  }
  function reveal(o) {
    return begin('main', o, 1200, function (run, reduce, o, p) {
      var role = o.role === 'spy' || o.role === 'undercover' ? 'spy' : o.role === 'blank' || o.role === 'white' ? 'blank' : 'civ';
      var W = run.W, H = run.H, u = run.u, root = run.root, i, e;
      var name = o.name == null ? '' : String(o.name), word = o.word == null ? '' : String(o.word);
      if (reduce) return simple(run, p, (name ? name + ' ' : '') + VERD[role], word ? '詞語・' + word : '', 1200, role === 'spy' ? maskU(p, 'spy') : role === 'blank' ? pearlCardU(p) : starU(p.civ));
      var fs = fitFs(W, 5, clamp(u * 8.4, 24, 50), .1), th = fs * (word ? 2.9 : 2.3), L, t;
      if (role === 'spy') {
        var mw = clamp(u * 36, 116, 230), mh = mw * 42 / 108;
        L = place(run, o.at, mw, mh, fs, th);
        var bg = vig(run, L.x, L.y, p, .22, .74);
        an(run, bg, [{ opacity: 0 }, { opacity: 1, offset: .16 }, { opacity: 1, offset: .84 }, { opacity: 0 }], 1200, 0, 'ease-in-out');
        var gl = sp(root, L.x, L.y, mw * 2, mw * 2, glowBg(p.spy, .5));
        an(run, gl, [{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1)', offset: .25 }, { opacity: .8, transform: 'scale(1.02)', offset: .42 }, { opacity: 1, transform: 'scale(1.25)', offset: .5 }, { opacity: 0, transform: 'scale(1.45)' }], 1200, 0, 'ease-out');
        // 面具：彈出 → 抖動、裂開 → 碎成 16 片
        var m = node(root, L.x, L.y, mw, mh, '');
        an(run, m.c, [{ opacity: 0, transform: 'scale(.45) rotate(-8deg)' }, { opacity: 1, transform: 'scale(1.1) rotate(2deg)', offset: .6 }, { opacity: 1, transform: 'scale(1) rotate(0deg)' }], 330, 30, 'ease-out');
        an(run, m, [{ transform: 'translate(0,0)' }, { transform: 'translate(-2px,1px)' }, { transform: 'translate(2px,-1px)' }, { transform: 'translate(-1.5px,-1px)' }, { transform: 'translate(1.5px,1px)' }, { transform: 'translate(0,0)' }], 150, 370, 'linear', { fill: 'none' });
        var mU = maskU(p, 'spy'), whole = div(m.c, 'ucfx-full ucfx-i', img(mU));
        an(run, whole, [{ opacity: 1 }, { opacity: 0 }], 16, 515, 'linear', { fill: 'forwards' });
        var geo = shardGeo(), ca = div(m.c, 'ucfx-full ucfx-i', img(crackU(geo.c0))), cb = div(m.c, 'ucfx-full ucfx-i', img(crackU(geo.c1)));
        an(run, ca, [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .94 }, { opacity: 0 }], 170, 350, 'linear');
        an(run, cb, [{ opacity: 0 }, { opacity: 1, offset: .3 }, { opacity: 1, offset: .9 }, { opacity: 0 }], 95, 425, 'linear');
        geo.sh.forEach(function (s) {
          var cp = 'polygon(' + s.poly + ')', d = div(m.c, 'ucfx-full ucfx-i', img(mU) + '-webkit-clip-path:' + cp + ';clip-path:' + cp + ';transform-origin:' + s.ox + '% ' + s.oy + '%');
          var dist = mw * (s.k ? rnd(.34, .6) : rnd(.14, .28)), dx = Math.cos(s.a) * dist, dy = Math.sin(s.a) * dist * .8 - mh * rnd(.2, .7), g = mh * rnd(1.4, 2.6), rot = rnd(-1, 1) * (s.k ? 220 : 120), fr = [{ offset: 0, opacity: 0, transform: 'none' }];
          [.02, .12, .27, .46, .7, 1].forEach(function (tt) {
            var ee = 1 - (1 - tt) * (1 - tt);
            fr.push({ offset: tt, opacity: tt < .5 ? 1 : Math.max(0, (1 - tt) / .5), transform: 'translate(' + r1(dx * ee) + 'px,' + r1(dy * ee + g * tt * tt) + 'px) rotate(' + r1(rot * ee) + 'deg) scale(' + r1((1 - .2 * tt) * 100) / 100 + ')' });
          });
          an(run, d, fr, 640, 512, 'linear');
        });
        if (!run.nf) { e = sp(root, L.x, L.y, mw * 1.5, mw * 1.5, glowBg('#FFFFFF', .85)); an(run, e, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(.75)', offset: .22 }, { opacity: 0, transform: 'scale(1.4)' }], 380, 500, 'ease-out'); }
        e = sp(root, L.x, L.y, mw * 1.15, mw * 1.15, 'border-radius:50%;box-shadow:inset 0 0 0 ' + r1(Math.max(1.5, u * .5)) + 'px ' + rgba(p.spyL, .85));
        an(run, e, [{ opacity: .9, transform: 'scale(.3)' }, { opacity: 0, transform: 'scale(1.5)' }], 480, 515, OUT);
        burst(run, root, L.x, L.y, 8, mw * .75, clamp(u * 2.8, 8, 15), [p.goldL, p.spyL, '#FFFFFF'], 515, 560);
        t = verdict(run, p, L.x, L.ty, name, VERD.spy, word, fs, p.spyL, p.spyD);
        an(run, t.c, [{ opacity: 0, transform: 'scale(1.3)' }, { opacity: 1, transform: 'scale(.97)', offset: .6 }, { opacity: 1, transform: 'none' }], 320, 470, OUT);
        fade(run, t, 1020, 180);
        return 1200;
      }
      var cw = clamp(u * 22, 70, 132), ch = cw * 4 / 3;
      L = place(run, o.at, cw, ch, fs, th);
      if (role === 'blank') {
        var bg2 = vig(run, L.x, L.y, p, .2, .7);
        an(run, bg2, [{ opacity: 0 }, { opacity: 1, offset: .18 }, { opacity: 1, offset: .84 }, { opacity: 0 }], 1200, 0, 'ease-in-out');
        var pg = sp(root, L.x, L.y, cw * 2.8, cw * 2.8, glowBg('#FFFFFF', run.nf ? .26 : .46));
        an(run, pg, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1)', offset: .45 }, { opacity: .85, transform: 'scale(1.06)', offset: .8 }, { opacity: 0, transform: 'scale(1.12)' }], 1200, 0, 'ease-out');
        // 珍珠粉從四周聚過來
        for (i = 0; i < 10; i++) {
          var a = i / 10 * 2 * PI + rnd(-.2, .2), rr = cw * rnd(.95, 1.45), d = clamp(u * 1.8, 5, 10) * rnd(.7, 1.2);
          e = sp(root, L.x, L.y, d, d, dotBg('#FFFFFF', 1));
          an(run, e, [{ opacity: 0, transform: 'translate(' + r1(Math.cos(a) * rr) + 'px,' + r1(Math.sin(a) * rr) + 'px) scale(1.2)' }, { opacity: 1, transform: 'translate(' + r1(Math.cos(a) * rr * .55) + 'px,' + r1(Math.sin(a) * rr * .55) + 'px) scale(1)', offset: .45 }, { opacity: 0, transform: 'translate(' + r1(Math.cos(a) * cw * .12) + 'px,' + r1(Math.sin(a) * cw * .12) + 'px) scale(.4)' }], 520, i * 18, 'ease-in');
        }
        var card = node(root, L.x, L.y, cw, ch, '<div class="ucfx-full" style="background:linear-gradient(140deg,rgba(255,255,255,.9),rgba(236,228,250,.55) 45%,rgba(222,238,250,.2) 70%,rgba(255,255,255,0))"></div><div class="ucfx-p" style="left:0;top:-30%;width:42%;height:160%;background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.75),rgba(255,255,255,0))"></div>', 'ucfx-card', roleBg(p, 'blank') + 'box-shadow:0 ' + r1(cw * .05) + 'px ' + r1(cw * .16) + 'px rgba(0,0,0,.35)');
        an(run, card.c, [{ opacity: 0, transform: 'translateY(' + r1(ch * .06) + 'px) scale(.86)' }, { opacity: 1, transform: 'none' }], 400, 260, OUT);
        an(run, card.c.firstChild, [{ opacity: 1 }, { opacity: 1, offset: .3 }, { opacity: 0 }], 520, 300, 'ease-out');
        an(run, card.c.lastChild, [{ transform: 'translateX(-120%) rotate(16deg)' }, { transform: 'translateX(260%) rotate(16deg)' }], 520, 540, INOUT);
        fade(run, card, 1000, 200);
        e = sp(root, L.x, L.y, ch * 1.2, ch * 1.2, 'border-radius:50%;box-shadow:inset 0 0 0 ' + r1(Math.max(1.5, u * .45)) + 'px rgba(255,255,255,.75)');
        an(run, e, [{ opacity: .9, transform: 'scale(.45)' }, { opacity: 0, transform: 'scale(1.3)' }], 520, 380, OUT);
        for (i = 0; i < 6; i++) twinkle(run, root, L.x + (i % 2 ? 1 : -1) * cw * rnd(.42, .62), L.y + (i / 5 - .5) * ch * 1.05, clamp(u * 3.4, 10, 18), i % 3 ? '#FFFFFF' : p.goldL, 560 + i * 70, 520);
        t = verdict(run, p, L.x, L.ty, name, VERD.blank, word, fs, p.pearl, mix(p.blank, '#6E6496', .6));
        rise(run, t, fs, 520, 360);
        fade(run, t, 1020, 180);
        return 1200;
      }
      // 平民：卡片安靜地翻面，帶著一點遺憾淡出
      var bg3 = vig(run, L.x, L.y, p, .18, .66);
      an(run, bg3, [{ opacity: 0 }, { opacity: 1, offset: .18 }, { opacity: 1, offset: .84 }, { opacity: 0 }], 1200, 0, 'ease-in-out');
      var cg = sp(root, L.x, L.y, cw * 2.6, cw * 2.6, glowBg(p.civ, .4));
      an(run, cg, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1)', offset: .5 }, { opacity: .5, transform: 'scale(1.04)', offset: .85 }, { opacity: 0, transform: 'scale(1.06)' }], 1200, 0, 'ease-out');
      var fc = node(root, L.x, L.y, cw, ch, '', null, 'perspective:' + r1(cw * 4.5) + 'px'), fl = div(fc.c, 'ucfx-flip');
      div(fl, 'ucfx-face', backBg(p) + 'box-shadow:0 ' + r1(cw * .05) + 'px ' + r1(cw * .16) + 'px rgba(0,0,0,.4)');
      div(fl, 'ucfx-face ucfx-fr', roleBg(p, 'civ') + 'box-shadow:0 ' + r1(cw * .05) + 'px ' + r1(cw * .16) + 'px rgba(0,0,0,.4)');
      an(run, fc.c, [{ opacity: 0, transform: 'translateY(' + r1(ch * .05) + 'px) scale(.92)' }, { opacity: 1, transform: 'none' }], 240, 0, OUT);
      an(run, fl, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }], 600, 180, INOUT);
      an(run, fc, [{ opacity: 1, transform: 'translateY(0px) scale(1)' }, { opacity: 0, transform: 'translateY(' + r1(ch * .1) + 'px) scale(.97)' }], 360, 840, 'ease-in', { fill: 'forwards' });
      motes(run, root, 8, { x: L.x, y: L.y + ch * .2, w: cw * 1.1, h: ch * .5 }, p.civL, clamp(u * 1.4, 4, 8), ch * .5, 620, 560);
      t = verdict(run, p, L.x, L.ty, name, VERD.civ, word, fs, p.civL, p.civD);
      an(run, t.c, [{ opacity: 0, transform: 'translateY(' + r1(-fs * .2) + 'px)' }, { opacity: 1, transform: 'none' }], 420, 540, 'ease-out');
      an(run, t, [{ opacity: 1, transform: 'translateY(0px)' }, { opacity: 0, transform: 'translateY(' + r1(fs * .25) + 'px)' }], 200, 1000, 'ease-in', { fill: 'forwards' });
      return 1200;
    });
  }

  /* ───────── 結算 ───────── */
  var WIN = { civ: ['平民勝利', 'CIVILIANS WIN'], spy: ['臥底勝利', 'UNDERCOVER WINS'], blank: ['空白奇蹟', 'BLANK MIRACLE'], team: ['默契滿分', 'PERFECT SYNC'], solo: ['本局冠軍', 'CHAMPION'], none: ['平局', 'DRAW'] };
  function wordsHtml(w, p) {
    if (!w || typeof w !== 'object') return '';
    var s = (w.civ ? '<span><em style="color:' + p.civL + '">平民詞</em>' + esc(w.civ) + '</span>' : '') + (w.spy ? '<span><em style="color:' + p.spyL + '">臥底詞</em>' + esc(w.spy) + '</span>' : '');
    return s ? '<div class="ucfx-ws">' + s + '</div>' : '';
  }
  function win(o) {
    return begin('main', o, 3000, function (run, reduce, o, p) {
      var side = WIN[o.side] ? o.side : 'none', W = run.W, H = run.H, u = run.u, root = run.root, i, e, s;
      var tt = side === 'solo' && o.title ? String(o.title) : WIN[side][0], kick = WIN[side][1], wh = wordsHtml(o.words, p);
      if (reduce) {
        var ws = o.words && typeof o.words === 'object' ? [o.words.civ ? '平民詞・' + o.words.civ : '', o.words.spy ? '臥底詞・' + o.words.spy : ''].filter(Boolean).join('　') : '';
        return simple(run, p, tt, ws, 3000, side === 'civ' ? shieldU(p) : side === 'spy' ? maskU(p, 'spy') : side === 'blank' ? pearlRingU(p) : side === 'team' ? medalU(p) : side === 'solo' ? crownU(p) : scaleU(p));
      }
      var fs = fitFs(W, tt.length, clamp(u * 11.6, 30, 76)), es = clamp(u * 21, 64, 132), cfs = clamp(u * 3.5, 12, 16);
      var blockH = es + fs * 2.3 + (wh ? cfs * 3.4 : 0), top = Math.max(6, (H - blockH) / 2 - H * .02);
      var ey = top + es / 2, ty = top + es + fs * 1.15, wy = ty + fs * 1.05 + cfs * 1.6, cx = W / 2;
      var tIn = side === 'spy' ? 820 : 380, tCol = p.text, tEdge = p.goldD;
      var bg = vig(run, cx, ey, p, side === 'none' ? .35 : .45, side === 'none' ? .72 : .86);
      an(run, bg, [{ opacity: 0 }, { opacity: 1 }], 420, 0, 'ease-out');
      fade(run, bg, 2600, 400);
      if (side === 'civ') {
        e = sp(root, cx, ey, es * 3.2, es * 3.2, glowBg(p.civ, .5));
        an(run, e, [{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1)', offset: .3 }, { opacity: .7, transform: 'scale(.95)', offset: .6 }, { opacity: 1, transform: 'scale(1.03)', offset: .85 }, { opacity: 0, transform: 'scale(1.05)' }], 3000, 0, 'ease-in-out');
        e = node(root, cx, ey, es * 144 / 158, es, '', 'ucfx-i', img(shieldU(p)));
        an(run, e.c, [{ opacity: 0, transform: 'translateY(' + r1(-es * .3) + 'px) scale(.6)' }, { opacity: 1, transform: 'scale(1.08)', offset: .6 }, { opacity: 1, transform: 'none' }], 560, 140, OUT);
        fade(run, e, 2620, 360);
        var cc = [p.civ, p.civL, p.pearl, p.goldL];
        for (i = 0; i < 26; i++) {
          var star = i % 3 !== 2, z = star ? es * rnd(.15, .26) : es * rnd(.1, .14);
          e = sp(root, rnd(W * .02, W * .98), -z * 1.6, z, star ? z : z * 3.6, img(star ? starU(cc[i % 4]) : ribbonU(cc[(i + 1) % 4])));
          fall(run, e, H + z * 4, rnd(10, 32), rnd(-260, 260), 0, rnd(1700, 2400), rnd(0, 1000));
        }
      } else if (side === 'spy') {
        tCol = p.id === 'neon' ? p.text : p.goldL; tEdge = p.spyD;
        var cw2 = W * .52, fold = clamp(W * .045, 12, 30), v0 = mix(p.vel, '#0A0208', .72), v1 = mix(p.vel, '#1A0516', .4), v2 = mix(p.vel, '#FF9DBA', .07);
        var vel = 'background:linear-gradient(to bottom,rgba(0,0,0,.3),rgba(0,0,0,0) 22%,rgba(0,0,0,0) 72%,rgba(0,0,0,.45)),repeating-linear-gradient(90deg,' + v0 + ' 0px,' + v1 + ' ' + r1(fold * .5) + 'px,' + v2 + ' ' + r1(fold) + 'px,' + v1 + ' ' + r1(fold * 1.5) + 'px,' + v0 + ' ' + r1(fold * 2) + 'px);';
        var tw = r1(Math.max(2, u * .7));
        var cL = div(root, 'ucfx-p', 'left:0;top:0;width:' + r1(cw2) + 'px;height:100%;' + vel + 'box-shadow:inset -' + tw + 'px 0 0 ' + p.gold + ',inset -' + r1(tw * 2.4) + 'px 0 0 rgba(0,0,0,.35)');
        var cR = div(root, 'ucfx-p', 'left:' + r1(W - cw2) + 'px;top:0;width:' + r1(cw2) + 'px;height:100%;' + vel + 'box-shadow:inset ' + tw + 'px 0 0 ' + p.gold + ',inset ' + r1(tw * 2.4) + 'px 0 0 rgba(0,0,0,.35)');
        an(run, cL, [{ transform: 'translateX(-102%)' }, { transform: 'translateX(0%)' }], 760, 0, 'cubic-bezier(.3,.85,.3,1)');
        an(run, cR, [{ transform: 'translateX(102%)' }, { transform: 'translateX(0%)' }], 760, 0, 'cubic-bezier(.3,.85,.3,1)');
        an(run, cL, [{ opacity: 1, transform: 'translateX(0%)' }, { opacity: 0, transform: 'translateX(-38%)' }], 420, 2560, 'ease-in', { fill: 'forwards' });
        an(run, cR, [{ opacity: 1, transform: 'translateX(0%)' }, { opacity: 0, transform: 'translateX(38%)' }], 420, 2560, 'ease-in', { fill: 'forwards' });
        var vh = clamp(H * .11, 26, 64), va = div(root, 'ucfx-p', 'left:0;top:0;width:100%;height:' + r1(vh) + 'px;background-image:' + valU(p) + ';background-size:' + r1(vh * 1.25) + 'px 100%;background-repeat:repeat-x;background-position:' + r1(W / 2 - vh * .625) + 'px 0');
        an(run, va, [{ transform: 'translateY(-105%)' }, { transform: 'translateY(0%)' }], 560, 120, OUT);
        fade(run, va, 2560, 420);
        var mw2 = Math.min(W * .78, es * 2.1), mh2 = mw2 * 42 / 108;
        ey = top + es / 2 + (es - mh2) * .3;
        e = sp(root, cx, ey, mw2 * 2, mw2 * 2, glowBg(p.light, .3));
        an(run, e, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1)', offset: .4 }, { opacity: .75, transform: 'scale(.96)', offset: .7 }, { opacity: 1, transform: 'scale(1.02)' }], 2000, 640, 'ease-in-out');
        fade(run, e, 2620, 360);
        e = node(root, cx, ey, mw2, mh2, '', 'ucfx-i', img(maskU(p, 'spy')));
        an(run, e.c, [{ opacity: 0, transform: 'scale(.3) rotate(-14deg)' }, { opacity: 1, transform: 'scale(1.1) rotate(3deg)', offset: .6 }, { opacity: 1, transform: 'scale(1) rotate(0deg)' }], 520, 680, OUT);
        an(run, e, [{ transform: 'translateY(0px)' }, { transform: 'translateY(' + r1(-mh2 * .08) + 'px)' }], 900, 1200, 'ease-in-out', { it: 2, fill: 'none' });
        fade(run, e, 2620, 360);
        burst(run, root, cx, ey, 8, mw2 * .9, clamp(u * 3, 9, 16), [p.goldL, '#FFFFFF', p.spyL], 900, 700);
        for (i = 0; i < 6; i++) twinkle(run, root, cx + rnd(-1, 1) * mw2 * .7, ey + rnd(-1, 1) * mh2 * 1.6, clamp(u * 3, 9, 16), i % 2 ? p.goldL : '#FFFFFF', 1500 + i * 160, 600);
      } else if (side === 'blank') {
        tCol = p.pearl; tEdge = mix(p.blank, '#6E6496', .6);
        e = sp(root, cx, ey + es * .3, Math.max(W, H) * 1.05, Math.max(W, H) * 1.05, glowBg('#F3ECFF', run.nf ? .2 : .36));
        an(run, e, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1)', offset: .25 }, { opacity: .75, transform: 'scale(.97)', offset: .55 }, { opacity: 1, transform: 'scale(1)', offset: .8 }, { opacity: 0, transform: 'scale(1.03)' }], 3000, 0, 'ease-in-out');
        e = node(root, cx, ey, es * 64 / 76, es, '', 'ucfx-i', img(pearlRingU(p)));
        an(run, e.c, [{ opacity: 0, transform: 'scale(.5) rotate(-20deg)' }, { opacity: 1, transform: 'scale(1.06) rotate(4deg)', offset: .6 }, { opacity: 1, transform: 'none' }], 620, 160, OUT);
        fade(run, e, 2620, 360);
        for (i = 0; i < 9; i++) {
          var pw = clamp(u * 9, 26, 54) * rnd(.75, 1.15);
          e = sp(root, W * (i + .5) / 9 + rnd(-W * .03, W * .03), H + pw * .8, pw, pw * 4 / 3, img(pearlCardU(p)));
          fall(run, e, -(H + pw * 2.6), rnd(10, 26), rnd(-50, 50), 0, rnd(2200, 2800), rnd(0, 600));
        }
        for (i = 0; i < 10; i++) twinkle(run, root, rnd(W * .08, W * .92), rnd(H * .1, H * .9), clamp(u * 3.2, 10, 18), i % 3 ? '#FFFFFF' : p.goldL, 300 + i * 210, 640);
      } else if (side === 'team') {
        tCol = p.goldL; tEdge = p.goldD;
        e = sp(root, cx, ey, es * 3, es * 3, glowBg(p.gold, .45));
        an(run, e, [{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1)', offset: .3 }, { opacity: .8, offset: .8 }, { opacity: 0, transform: 'scale(1.05)' }], 3000, 0, 'ease-in-out');
        e = node(root, cx, ey, es * 60 / 76, es, '', 'ucfx-i', img(medalU(p)));
        an(run, e.c, [{ opacity: 0, transform: 'translateY(' + r1(-es * .4) + 'px) scale(.5) rotate(-12deg)' }, { opacity: 1, transform: 'scale(1.08) rotate(3deg)', offset: .6 }, { opacity: 1, transform: 'none' }], 560, 140, OUT);
        fade(run, e, 2620, 360);
        var gc = [p.gold, p.goldL, mix(p.gold, '#FFFFFF', .7), mix(p.gold, '#E8A33A', .45), p.brand, p.pearl];
        for (i = 0; i < 44; i++) {
          var cz = clamp(u * 2.4, 7, 13) * rnd(.75, 1.25), sh = i % 4;
          e = sp(root, rnd(W * .02, W * .98), -cz * 2, sh === 0 ? cz * .55 : cz, sh === 0 ? cz * 1.5 : cz, 'background:' + gc[i % gc.length] + ';border-radius:' + (sh === 1 ? '50%' : sh === 2 ? '1px' : '.5px') + (sh === 3 ? ';transform:rotate(45deg)' : ''));
          fall(run, e, H + cz * 5, rnd(14, 40), rnd(-360, 360), rnd(3, 6), rnd(1700, 2500), rnd(0, 1100));
        }
      } else if (side === 'solo') {
        tCol = p.goldL; tEdge = p.goldD;
        var L2 = hx(p.light).join(','), rx = clamp(Math.min(W * .4, H * .5), 90, 300), poly = [r1(cx - rx * .55) + 'px 0px', r1(cx + rx * .55) + 'px 0px'], k, ang, cy2 = ey + es * .42;
        for (k = 0; k <= 10; k++) { ang = k / 10 * PI; poly.push(r1(cx + Math.cos(ang) * rx * .7) + 'px ' + r1(cy2 + Math.sin(ang) * rx * .26) + 'px'); }
        var beam = full(root, coneBg(L2, cx, cy2, rx * .7, .17) + '-webkit-clip-path:polygon(' + poly.join(',') + ');clip-path:polygon(' + poly.join(',') + ')');
        var pool = sp(root, cx, cy2, rx * 1.5, rx * .56, 'background:radial-gradient(closest-side,rgba(' + L2 + ',.3),rgba(' + L2 + ',0))');
        [beam, pool].forEach(function (b) { an(run, b, [{ opacity: 0 }, { opacity: 1, offset: .5 }, { opacity: .75, offset: .6 }, { opacity: 1 }], 500, 80, 'ease-out'); fade(run, b, 2600, 400); });
        e = node(root, cx, ey, es * 56 / 42 * .8, es * .8, '', 'ucfx-i', img(crownU(p)));
        an(run, e, [{ transform: 'translateY(' + r1(-H * .45) + 'px)', easing: ACCEL }, { transform: 'translateY(0px)', offset: .62, easing: DECEL }, { transform: 'translateY(' + r1(-es * .1) + 'px)', offset: .8, easing: ACCEL }, { transform: 'translateY(0px)' }], 700, 260, 'linear');
        an(run, e, [{ opacity: 0 }, { opacity: 1 }], 160, 260, 'linear');
        an(run, e.c, [{ transform: 'rotate(-8deg)' }, { transform: 'rotate(-8deg)', offset: .6 }, { transform: 'rotate(4deg)', offset: .8 }, { transform: 'rotate(0deg)' }], 700, 260, 'ease-out');
        fade(run, e, 2620, 360);
        burst(run, root, cx, ey, 8, es * 1.1, clamp(u * 3.2, 10, 17), [p.goldL, '#FFFFFF'], 700, 640);
        for (i = 0; i < 6; i++) twinkle(run, root, cx + rnd(-1, 1) * es * .9, ey + rnd(-.6, .6) * es, clamp(u * 3, 9, 16), i % 2 ? p.goldL : '#FFFFFF', 1300 + i * 190, 600);
      } else {
        e = node(root, cx, ey, es * 64 / 52 * .8, es * .8, '', 'ucfx-i', img(scaleU(p)));
        an(run, e.c, [{ opacity: 0, transform: 'translateY(' + r1(es * .12) + 'px)' }, { opacity: 1, transform: 'none' }], 700, 200, 'ease-out');
        an(run, e, [{ transform: 'rotate(0deg)' }, { transform: 'rotate(-3deg)', offset: .25 }, { transform: 'rotate(3deg)', offset: .75 }, { transform: 'rotate(0deg)' }], 1600, 600, 'ease-in-out', { fill: 'none' });
        fade(run, e, 2600, 400);
        for (i = 0; i < 2; i++) { s = sp(root, cx, ty, fs * 5, fs * 5, 'border-radius:50%;box-shadow:inset 0 0 0 1px ' + rgba(p.gold, .55)); an(run, s, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: .8, transform: 'scale(.7)', offset: .3 }, { opacity: 0, transform: 'scale(1.25)' }], 1800, 300 + i * 700, 'ease-out'); }
        motes(run, root, 8, { x: cx, y: H * .5, w: W * .8, h: H * .7 }, p.light, clamp(u * 1.2, 3, 7), -H * .12, 200, 2400);
      }
      var t = title(run, root, cx, ty, tt, kick, fs, p, { col: tCol, edge: tEdge, plate: side === 'spy' ? .3 : null });
      rise(run, t, fs, tIn, 480);
      fade(run, t, 2640, 360);
      if (wh) {
        var w = node(root, cx, wy, W, cfs * 3, wh, null, 'font-size:' + r1(cfs) + 'px');
        an(run, w.c, [{ opacity: 0, transform: 'translateY(' + r1(cfs * .6) + 'px)' }, { opacity: 1, transform: 'none' }], 420, tIn + 320, OUT);
        fade(run, w, 2640, 360);
      }
      return 3000;
    });
  }

  /* ───────── 身份失序：洗牌 ───────── */
  function reshuffle(o) {
    return begin('main', o, 1400, function (run, reduce, o, p) {
      var W = run.W, H = run.H, u = run.u, root = run.root, i, e;
      if (reduce) return simple(run, p, '身份失序', 'SHUFFLE', 1400, swirlU(p));
      var cx = W / 2, cy = H * .47, cw = clamp(u * 13, 40, 80), ch = cw * 4 / 3, R = clamp(Math.min(W, H) * .33, 70, 210);
      R = Math.max(cw * .9, Math.min(R, Math.min(cy, H - cy) - ch * .62, W / 2 - ch * .62));
      var bg = vig(run, cx, cy, p, .3, .8);
      an(run, bg, [{ opacity: 0 }, { opacity: 1, offset: .14 }, { opacity: 1, offset: .86 }, { opacity: 0 }], 1400, 0, 'ease-in-out');
      e = sp(root, cx, cy, R * 3, R * 3, glowBg(p.brand, .32));
      an(run, e, [{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1)', offset: .3 }, { opacity: .7, transform: 'scale(.8)', offset: .75 }, { opacity: 0, transform: 'scale(.6)' }], 1400, 0, 'ease-in-out');
      e = sp(root, cx, cy, R * 2.5, R * 2.5, img(swirlU(p)));
      an(run, e, [{ transform: 'rotate(0deg) scale(.6)' }, { transform: 'rotate(420deg) scale(1.05)' }], 1400, 0, 'cubic-bezier(.4,.1,.5,1)');
      an(run, e, [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: .9, offset: .7 }, { opacity: 0 }], 1400, 0, 'linear');
      // 8 張卡背：飛出、繞圈、收成一疊（公轉和自轉分開寫在同一串 transform 裡，最後都轉正）
      var bb = backBg(p) + 'border-radius:10.667%/8%;box-shadow:0 ' + r1(cw * .05) + 'px ' + r1(cw * .14) + 'px rgba(0,0,0,.4)';
      for (i = 0; i < 8; i++) {
        var th = i * 45, f1 = th + 70, f2 = th + 330, f3 = th + 420, psi3 = 360 * Math.round(f2 / 360) + rnd(-7, 7);
        e = sp(root, cx, cy, cw, ch, bb);
        an(run, e, [
          { offset: 0, opacity: 0, transform: 'rotate(' + th + 'deg) translateY(0px) rotate(0deg) scale(.35)', easing: ACCEL },
          { offset: .22, opacity: 1, transform: 'rotate(' + f1 + 'deg) translateY(' + r1(-R) + 'px) rotate(0deg) scale(1)', easing: 'linear' },
          { offset: .6, opacity: 1, transform: 'rotate(' + f2 + 'deg) translateY(' + r1(-R) + 'px) rotate(0deg) scale(1)', easing: 'cubic-bezier(.3,.3,.3,1)' },
          { offset: .8, opacity: 1, transform: 'rotate(' + f3 + 'deg) translateY(0px) rotate(' + r1(psi3 - f3) + 'deg) scale(.92)', easing: 'linear' },
          { offset: .87, opacity: 1, transform: 'rotate(' + f3 + 'deg) translateY(0px) rotate(' + r1(psi3 - f3) + 'deg) scale(.92)', easing: 'ease-in' },
          { offset: 1, opacity: 0, transform: 'rotate(' + f3 + 'deg) translateY(' + r1(-ch * .12) + 'px) rotate(' + r1(psi3 - f3) + 'deg) scale(1.05)' }
        ], 1400, 0, 'linear');
      }
      burst(run, root, cx, cy, 6, R * .9, clamp(u * 3, 9, 16), [p.brandL, p.goldL, '#FFFFFF'], 1080, 420);
      // 標題：四個字從四散的位置歸位
      var fs = fitFs(W, 4, clamp(u * 9.4, 26, 58)), txt = '身份失序', gap = fs * 1.16, sh = 'text-shadow:0 .035em 0 ' + p.goldD + ',0 .075em 0 rgba(0,0,0,.4)';
      for (i = 0; i < 4; i++) {
        e = sp(root, cx + (i - 1.5) * gap, cy, fs * 1.2, fs * 1.3, 'font-size:' + r1(fs) + 'px;color:' + p.text + ';' + sh, 'ucfx-ch1');
        e.textContent = txt.charAt(i);
        an(run, e, [{ opacity: 0, transform: 'translate(' + r1(rnd(-W * .32, W * .32)) + 'px,' + r1(rnd(-H * .28, H * .28)) + 'px) rotate(' + r1(rnd(-110, 110)) + 'deg) scale(.6)' }, { opacity: 1, transform: 'translate(0px,0px) rotate(0deg) scale(1)' }], 460, 180 + i * 50, OUT);
        an(run, e, [{ opacity: 1, transform: 'translate(0px,0px) rotate(0deg) scale(1)' }, { opacity: 0, transform: 'translate(0px,' + r1(-fs * .4) + 'px) rotate(0deg) scale(1.04)' }], 240, 860 + i * 25, 'ease-in', { fill: 'forwards' });
      }
      e = sp(root, cx, cy + fs * 1.05, fs * 8, fs * .5, 'font-size:' + r1(Math.max(9, fs * .22)) + 'px;letter-spacing:.4em;padding-left:.4em;font-family:' + ROUND + ';font-weight:700;color:' + p.gold, 'ucfx-ch1');
      e.textContent = 'IDENTITY SHUFFLE';
      an(run, e, [{ opacity: 0 }, { opacity: 1 }], 300, 480, 'ease-out');
      fade(run, e, 860, 220);
      return 1400;
    });
  }

  /* ───────── 印章（平票、無人出局、PK、第 N 輪…） ───────── */
  function stamp(text, o) {
    if (text && typeof text === 'object' && !text.nodeType && o == null) { o = text; text = o.text; }
    var t = text == null ? '' : String(text);
    return begin('stamp', o, 900, function (run, reduce, o, p) {
      if (!t) return 16;
      var W = run.W, H = run.H, u = run.u, root = run.root, col, lt, i, e;
      if (o.tone === 'good') { col = p.gold; lt = p.goldL; } else if (o.tone === 'bad') { col = p.spy; lt = p.spyL; } else if (o.tone === 'tie') { col = p.pearl; lt = '#FFFFFF'; } else { col = p.brand; lt = p.brandL; }
      var len = t.length, fs = Math.min(clamp(u * 8.6, 22, 52), W * .8 / (len * 1.12 + 1.7)), x = W / 2, y = H * .42;
      var plate = '<div class="ucfx-st" style="color:' + lt + ';box-shadow:inset 0 0 0 .06em ' + col + ',inset 0 0 0 .13em ' + rgba(p.night, .9) + ',inset 0 0 0 .16em ' + rgba(col, .6) + ',0 .1em 0 rgba(0,0,0,.35),0 .3em .9em rgba(0,0,0,.3)">' + esc(t) + '</div>';
      var n = node(root, x, y, W, fs * 3, plate, null, 'font-size:' + r1(fs) + 'px');
      if (reduce) { an(run, n, [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .8 }, { opacity: 0 }], 900, 0, 'linear'); return 900; }
      an(run, n.c, [{ opacity: 0, transform: 'scale(1.9) rotate(-11deg)' }, { opacity: 1, transform: 'scale(.94) rotate(-3.5deg)', offset: .27 }, { opacity: 1, transform: 'scale(1.03) rotate(-4.5deg)', offset: .37 }, { opacity: 1, transform: 'scale(1) rotate(-4deg)', offset: .8 }, { opacity: 0, transform: 'scale(1.04) rotate(-4deg)' }], 900, 0, OUT);
      var rw = fs * (len * 1.12 + 2.2);
      e = sp(root, x, y, rw, fs * 2.2, 'border-radius:' + r1(fs * .5) + 'px;box-shadow:inset 0 0 0 ' + r1(Math.max(1.5, fs * .05)) + 'px ' + rgba(col, .8) + ';transform:rotate(-4deg)');
      an(run, e, [{ opacity: .9, transform: 'rotate(-4deg) scale(.9)' }, { opacity: 0, transform: 'rotate(-4deg) scale(1.3)' }], 420, 240, OUT);
      for (i = 0; i < 6; i++) {
        var a = i / 6 * 2 * PI + .26, ex = Math.cos(a) * rw * .5, ey = Math.sin(a) * fs * .9, z = Math.max(4, fs * .16);
        e = sp(root, x + ex, y + ey, z, z, 'background:' + lt + ';transform:rotate(45deg)');
        an(run, e, [{ opacity: 0, transform: 'translate(0px,0px) rotate(45deg) scale(.3)' }, { opacity: 1, transform: 'translate(' + r1(Math.cos(a) * fs * .5) + 'px,' + r1(Math.sin(a) * fs * .4) + 'px) rotate(45deg) scale(1)', offset: .35 }, { opacity: 0, transform: 'translate(' + r1(Math.cos(a) * fs * 1.1) + 'px,' + r1(Math.sin(a) * fs * .8) + 'px) rotate(45deg) scale(.4)' }], 440, 230, 'ease-out');
      }
      return 900;
    });
  }

  /* ───────── 選票飛行 ───────── */
  function ballot(o) {
    return begin('ballot', o, 560, function (run, reduce, o, p) {
      var a = pt(run, o.from), b = pt(run, o.to), u = run.u, root = run.root, e;
      if (!a || !b) return 16;
      var s = clamp(u * 5.4, 16, 30), bw = s, bh = s * .75;
      if (reduce) { e = sp(root, b.x, b.y, bw, bh, img(ballotU(p))); an(run, e, [{ opacity: 0 }, { opacity: 1, offset: .3 }, { opacity: 0 }], 560, 0, 'linear'); return 560; }
      var dx = b.x - a.x, dy = b.y - a.y, dist = Math.sqrt(dx * dx + dy * dy) || 1, apex = clamp(.46 - dy / dist * .14, .3, .62);
      var arc = Math.max(0, Math.min(clamp(dist * .32, 22, 110), Math.min(a.y, b.y) - s * .8));   // 弧頂不要飛出畫面
      var mx = div(root, 'ucfx-a', 'left:' + r1(a.x) + 'px;top:' + r1(a.y) + 'px'), my = div(mx, 'ucfx-a');
      e = sp(my, 0, 0, bw, bh, img(ballotU(p)));
      an(run, mx, [{ transform: 'translateX(0px)' }, { transform: 'translateX(' + r1(dx) + 'px)' }], 400, 0, 'cubic-bezier(.3,.15,.5,1)');
      an(run, my, [{ offset: 0, transform: 'translateY(0px)', easing: 'cubic-bezier(.25,.6,.45,1)' }, { offset: apex, transform: 'translateY(' + r1(Math.min(0, dy) - arc) + 'px)', easing: 'cubic-bezier(.55,0,.75,.45)' }, { offset: 1, transform: 'translateY(' + r1(dy) + 'px)' }], 400, 0, 'linear');
      an(run, e, [{ opacity: 0, transform: 'rotate(-35deg) scale(.55)' }, { opacity: 1, transform: 'rotate(-10deg) scale(1.1)', offset: .2 }, { opacity: 1, transform: 'rotate(190deg) scale(.95)', offset: .88 }, { opacity: 0, transform: 'rotate(215deg) scale(.5)' }], 420, 0, 'linear');
      e = sp(root, b.x, b.y, s * 2.4, s * 2.4, 'border-radius:50%;box-shadow:inset 0 0 0 1.5px ' + rgba(p.gold, .9));
      an(run, e, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(.6)', offset: .2 }, { opacity: 0, transform: 'scale(1.35)' }], 230, 330, OUT);
      twinkle(run, root, b.x, b.y, s * .9, p.goldL, 340, 220);
      return 560;
    }, 16);
  }

  function cancel() { var k; for (k in chans) if (chans[k]) end(chans[k], false); for (k in multi) while (multi[k].length) end(multi[k][0], false); }
  function busy() { var k; for (k in chans) if (chans[k]) return true; for (k in multi) if (multi[k].length) return true; return false; }
  // 公開函式一律包一層：參數再怪也只回傳 Promise，不會 throw
  function safe(fn) { return function (a, b) { try { return fn(a, b); } catch (e) { return Promise.resolve(false); } }; }

  window.UCFx = {
    lightsOut: safe(lightsOut), voteStart: safe(voteStart), reveal: safe(reveal), win: safe(win), reshuffle: safe(reshuffle),
    stamp: safe(stamp), ballot: safe(ballot), cancel: function () { try { cancel(); } catch (e) { /* 略過 */ } }, busy: function () { try { return busy(); } catch (e) { return false; } }
  };
})();
