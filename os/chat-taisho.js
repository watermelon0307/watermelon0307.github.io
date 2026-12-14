/* 鬼滅之刃・大正通信帖 TAISHŌ CORRESPONDENCE（os/chat-taisho.js、樣式 os/chat-taisho.css；adapters.js 在私聊載入）
 *
 * 和《鬼滅之刃》二創角色（角色庫的 official_tanjiro…）私聊時，聊天室整個換成「一本特殊的通信手帳」：
 *   和紙／宣紙的紙面、木框與黃銅、方角的書信氣泡（雙層細線＋角飾）、角色的署名（「炭治郎・來信」）、印章、明朝體。
 *   每一位角色有自己的配色、紋樣（市松、麻葉、鱗、青海波、龜甲、七寶、花菱…都是這個檔案裡用程式畫的 SVG）、頂欄布料、場景與音效。
 *   鬼殺隊用和紙、羽織紋樣、庭院；鬼方（無慘、上弦）用無限城、漆器、屏風、暗金——不看頭像也分得出兩個陣營。
 *
 * 功能照舊，只換呈現：
 *   - 功能名稱換成世界觀的說法（寄出書信、正在提筆、閱訖、聲音紀錄、繪札、寫真帖…）；「通信設定」裡可以切回一般名稱。
 *   - 時間寫成「午前 十時十二分」、日期分隔寫成「師走十四日・月曜」（一般名稱時照原本）。
 *   - 背景：角色預設的場景（蝶屋敷、狹霧山、大正淺草、無限城、花街夜景、月夜和室…），照現在的時辰換清晨／白晝／黃昏／夜晚的光；
 *     飄落的花瓣、落雪、落葉、細雨只在背景那一層動，不蓋住文字。冬天的戶外場景自動改成落雪。
 *   - 動畫：進聊天室時障子窗左右拉開（鬼方是無限城的木窗依序滑開、黑死牟是六枚月相）、寄出時信紙折起＋角色的印章落下、
 *     收到時墨字淡入、正在提筆是三枚墨點依序暈開、已讀是小小的「閱訖」印章。
 *   - 音效（WebAudio 現場合成，不用音檔）：寄出是毛筆落紙，收到是角色自己的聲音（木質風鈴、金屬清響、寺院鐘…），預設很小聲。
 *   - 系統「減少動態」或通信設定關掉動態時：不播背景動態與轉場，只淡入。
 *
 * 設定存在 localStorage['warmth.taisho']：{ off: {角色 id: true}, names: 'taisho'|'plain', scene: 'auto'|…, weather: 'auto'|…, motion, sound }。
 * 你在「快速美化」幫這位角色單獨選的聊天背景照樣優先；全部角色共用的背景、氣泡顏色在通信帖裡先讓給通信帖。
 * 簡體由 yw-hans.js 自動轉；CSS 裡的字（署名、印章）這裡先轉好再放進去。
 * 角色是二創，和原作與製作方沒有關係；紋樣都是傳統和柄，圖都是這裡畫的線條。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt || window.__ywTaisho) return;
  window.__ywTaisho = true;

  var H = document.documentElement;
  var KEY = 'warmth.taisho';
  var REDUCE = false;
  try { REDUCE = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { REDUCE = false; }

  // ---------- 設定 ----------
  var DEF = { off: {}, names: 'taisho', scene: 'auto', weather: 'auto', motion: true, sound: true };
  var C = load();
  function load() {
    var o = {}; try { o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { o = {}; }
    var c = Object.assign({}, DEF, o); if (!c.off || typeof c.off !== 'object') c.off = {};
    return c;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(C)); } catch (e) { /* 存不了就只在這次有效 */ } }
  window.addEventListener('storage', function (e) { if (e.key === KEY) { C = load(); css(true); refresh(); } });

  function hans(s) { try { var h = window.YWHans; return h && h.on && typeof h.conv === 'function' ? h.conv(s) : s; } catch (e) { return s; } }
  function q(s) { return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'; }   // CSS 字串
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ---------- 顏色 ----------
  function rgb(h) { h = String(h).replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); var n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function hex(a) { return '#' + a.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return hex([0, 1, 2].map(function (i) { return x[i] + (y[i] - x[i]) * t; })); }
  function rgba(h, a) { var x = rgb(h); return 'rgba(' + x[0] + ',' + x[1] + ',' + x[2] + ',' + a + ')'; }
  function svgUrl(s) { return 'url("data:image/svg+xml,' + encodeURIComponent(s) + '")'; }
  function rnd(n, k) { var x = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }
  var NS = "xmlns='http://www.w3.org/2000/svg'";
  function svg(w, h, body) { return '<svg ' + NS + " width='" + w + "' height='" + h + "' viewBox='0 0 " + w + ' ' + h + "'>" + body + '</svg>'; }
  function f1(n) { return Math.round(n * 10) / 10; }

  // ---------- 和柄（傳統紋樣）：回傳 { u: url(...), w, h } ----------
  // c：線或面的顏色；b：底色（給布料用；背景紋樣不給底色，透明疊在紙上）
  var P = {
    ichimatsu: function (c, b, s) { s = s || 14; return [2 * s, 2 * s, (b ? "<rect width='" + 2 * s + "' height='" + 2 * s + "' fill='" + b + "'/>" : '') + "<path d='M0 0h" + s + 'v' + s + 'H0zM' + s + ' ' + s + 'h' + s + 'v' + s + 'h-' + s + "z' fill='" + c + "'/>"]; },
    asanoha: function (c, b, s) {
      s = s || 24; var h = s * Math.sqrt(3), y = h / 2, d = '';
      function tri(a, bb, cc) { var gx = (a[0] + bb[0] + cc[0]) / 3, gy = (a[1] + bb[1] + cc[1]) / 3; [a, bb, cc].forEach(function (p) { d += 'M' + f1(p[0]) + ' ' + f1(p[1]) + 'L' + f1(gx) + ' ' + f1(gy); }); d += 'M' + f1(a[0]) + ' ' + f1(a[1]) + 'L' + f1(bb[0]) + ' ' + f1(bb[1]) + 'L' + f1(cc[0]) + ' ' + f1(cc[1]) + 'Z'; }
      for (var k = -1; k <= 1; k++) {
        var x = k * s;
        tri([x, 0], [x + s, 0], [x + s / 2, y]); tri([x + s / 2, y], [x + 1.5 * s, y], [x + s, 0]);
        tri([x + s / 2, y], [x + 1.5 * s, y], [x + s, h]); tri([x, h], [x + s, h], [x + s / 2, y]);
      }
      return [s, f1(h), (b ? "<rect width='100%' height='100%' fill='" + b + "'/>" : '') + "<path d='" + d + "' fill='none' stroke='" + c + "' stroke-width='.8'/>"];
    },
    uroko: function (c, b, s) { s = s || 18; var t = s / 2; return [s, s, (b ? "<rect width='" + s + "' height='" + s + "' fill='" + b + "'/>" : '') + "<path d='M0 " + t + 'L' + t + ' 0L' + s + ' ' + t + 'ZM-' + t + ' ' + s + 'L0 ' + t + 'L' + t + ' ' + s + 'ZM' + t + ' ' + s + 'L' + s + ' ' + t + 'L' + (s + t) + ' ' + s + "Z' fill='" + c + "'/>"]; },
    seigaiha: function (c, b, s) {
      s = s || 20; var out = "<rect width='" + 2 * s + "' height='" + s + "' fill='" + (b || 'none') + "'/>";
      [[0, 0], [2 * s, 0], [s, s / 2], [0, s], [2 * s, s], [s, 1.5 * s]].forEach(function (p) {
        out += "<circle cx='" + p[0] + "' cy='" + p[1] + "' r='" + s + "' fill='" + (b || 'none') + "' stroke='" + c + "' stroke-width='1'/>";
        [0.75, 0.5, 0.25].forEach(function (r) { out += "<circle cx='" + p[0] + "' cy='" + p[1] + "' r='" + f1(s * r) + "' fill='none' stroke='" + c + "' stroke-width='1'/>"; });
      });
      return [2 * s, s, out];
    },
    kikko: function (c, b, s) {
      s = s || 12; var h = f1(s * Math.sqrt(3)), y = h / 2, w = 3 * s, i = 0.58, cx = s, d;
      d = 'M0 ' + y + 'L' + s / 2 + ' 0H' + 1.5 * s + 'L' + 2 * s + ' ' + y + 'L' + 1.5 * s + ' ' + h + 'H' + s / 2 + 'ZM' + 2 * s + ' ' + y + 'H' + w;
      d += 'M' + f1(cx - s * i) + ' ' + y + 'L' + f1(cx - s * i / 2) + ' ' + f1(y - h * i / 2) + 'H' + f1(cx + s * i / 2) + 'L' + f1(cx + s * i) + ' ' + y + 'L' + f1(cx + s * i / 2) + ' ' + f1(y + h * i / 2) + 'H' + f1(cx - s * i / 2) + 'Z';
      return [w, h, (b ? "<rect width='" + w + "' height='" + h + "' fill='" + b + "'/>" : '') + "<path d='" + d + "' fill='none' stroke='" + c + "' stroke-width='1'/>"];
    },
    shippo: function (c, b, s) { s = s || 22; var r = s / 2, o = (b ? "<rect width='" + s + "' height='" + s + "' fill='" + b + "'/>" : ''); [[0, 0], [s, 0], [0, s], [s, s], [r, r]].forEach(function (p) { o += "<circle cx='" + p[0] + "' cy='" + p[1] + "' r='" + r + "' fill='none' stroke='" + c + "' stroke-width='.9'/>"; }); return [s, s, o]; },
    hanabishi: function (c, b, s) {
      s = s || 30; var o = (b ? "<rect width='" + s + "' height='" + s + "' fill='" + b + "'/>" : '');
      [[s / 2, s / 2], [0, 0], [s, 0], [0, s], [s, s]].forEach(function (p) {
        for (var k = 0; k < 4; k++) { var a = k * 90; o += "<ellipse cx='" + p[0] + "' cy='" + f1(p[1] - s * 0.15) + "' rx='" + f1(s * 0.085) + "' ry='" + f1(s * 0.14) + "' transform='rotate(" + a + ' ' + p[0] + ' ' + p[1] + ")' fill='" + c + "'/>"; }
      });
      return [s, s, o];
    },
    sakura: function (c, b, s) {
      s = s || 46; var o = (b ? "<rect width='" + s + "' height='" + s + "' fill='" + b + "'/>" : '');
      [[s * 0.28, s * 0.3, s * 0.2], [s * 0.76, s * 0.74, s * 0.14]].forEach(function (p) {
        for (var k = 0; k < 5; k++) { o += "<path d='M" + f1(p[0]) + ' ' + f1(p[1]) + 'q' + f1(-p[2] * 0.55) + ' ' + f1(-p[2] * 0.6) + ' 0 ' + f1(-p[2]) + 'q' + f1(p[2] * 0.55) + ' ' + f1(p[2] * 0.4) + " 0 " + f1(p[2]) + "z' transform='rotate(" + k * 72 + ' ' + f1(p[0]) + ' ' + f1(p[1]) + ")' fill='" + c + "'/>"; }
      });
      return [s, s, o];
    },
    rai: function (c, b, s) { s = s || 16; return [s, s, (b ? "<rect width='" + s + "' height='" + s + "' fill='" + b + "'/>" : '') + "<path d='M0 " + s * 0.72 + 'L' + s * 0.25 + ' ' + s * 0.28 + 'L' + s * 0.5 + ' ' + s * 0.72 + 'L' + s * 0.75 + ' ' + s * 0.28 + 'L' + s + ' ' + s * 0.72 + "' fill='none' stroke='" + c + "' stroke-width='1.2' stroke-linejoin='miter'/>"]; },
    yama: function (c, b) { var w = 64, h = 26; return [w, h, (b ? "<rect width='" + w + "' height='" + h + "' fill='" + b + "'/>" : '') + "<path d='M0 20L12 9L20 15L34 3L48 16L56 11L64 20M0 26L10 20L22 24L36 14L50 23L64 26' fill='none' stroke='" + c + "' stroke-width='1.1' stroke-linejoin='round'/>"]; },
    yuki: function (c, b, s) {
      s = s || 44; var x = s / 2, y = s / 2, r = s * 0.3, d = '';
      for (var k = 0; k < 6; k++) {
        var a = k * Math.PI / 3, ex = x + Math.cos(a) * r, ey = y + Math.sin(a) * r, mx = x + Math.cos(a) * r * 0.55, my = y + Math.sin(a) * r * 0.55;
        d += 'M' + f1(x) + ' ' + f1(y) + 'L' + f1(ex) + ' ' + f1(ey);
        [-0.6, 0.6].forEach(function (da) { d += 'M' + f1(mx) + ' ' + f1(my) + 'L' + f1(mx + Math.cos(a + da) * r * 0.32) + ' ' + f1(my + Math.sin(a + da) * r * 0.32); });
      }
      return [s, s, (b ? "<rect width='" + s + "' height='" + s + "' fill='" + b + "'/>" : '') + "<path d='" + d + "' fill='none' stroke='" + c + "' stroke-width='1' stroke-linecap='round'/><circle cx='0' cy='0' r='1.4' fill='" + c + "'/><circle cx='" + s + "' cy='" + s + "' r='1.4' fill='" + c + "'/>"];
    },
    hasu: function (c, b, s) {
      s = s || 52; var x = s / 2, y = s * 0.62, d = 'M' + x + ' ' + y + 'C' + (x - 7) + ' ' + (y - 10) + ' ' + (x - 5) + ' ' + (y - 20) + ' ' + x + ' ' + (y - 26) + 'C' + (x + 5) + ' ' + (y - 20) + ' ' + (x + 7) + ' ' + (y - 10) + ' ' + x + ' ' + y + 'Z';
      d += 'M' + x + ' ' + y + 'C' + (x - 14) + ' ' + (y - 4) + ' ' + (x - 18) + ' ' + (y - 14) + ' ' + (x - 15) + ' ' + (y - 20) + 'C' + (x - 9) + ' ' + (y - 16) + ' ' + (x - 4) + ' ' + (y - 8) + ' ' + x + ' ' + y + 'Z';
      d += 'M' + x + ' ' + y + 'C' + (x + 14) + ' ' + (y - 4) + ' ' + (x + 18) + ' ' + (y - 14) + ' ' + (x + 15) + ' ' + (y - 20) + 'C' + (x + 9) + ' ' + (y - 16) + ' ' + (x + 4) + ' ' + (y - 8) + ' ' + x + ' ' + y + 'Z';
      d += 'M' + (x - 16) + ' ' + (y + 3) + 'Q' + x + ' ' + (y + 9) + ' ' + (x + 16) + ' ' + (y + 3);
      return [s, s, (b ? "<rect width='" + s + "' height='" + s + "' fill='" + b + "'/>" : '') + "<path d='" + d + "' fill='none' stroke='" + c + "' stroke-width='1'/>"];
    },
    tsuki: function (c, b, s) {
      s = s || 40; var x = s / 2, y = s / 2, r = s * 0.18;
      return [s, s, (b ? "<rect width='" + s + "' height='" + s + "' fill='" + b + "'/>" : '') + "<circle cx='" + x + "' cy='" + y + "' r='" + r + "' fill='none' stroke='" + c + "' stroke-width='.9'/><path d='M" + x + ' ' + f1(y - r) + 'A' + r + ' ' + r + ' 0 1 0 ' + x + ' ' + f1(y + r) + 'A' + f1(r * 0.62) + ' ' + r + ' 0 1 1 ' + x + ' ' + f1(y - r) + "Z' fill='" + c + "'/>"];
    },
    cho: function (c, b, s) {
      s = s || 56; var x = s * 0.5, y = s * 0.5;
      var d = 'M' + x + ' ' + y + 'C' + (x - 4) + ' ' + (y - 14) + ' ' + (x - 18) + ' ' + (y - 16) + ' ' + (x - 15) + ' ' + (y - 4) + 'C' + (x - 13) + ' ' + (y + 1) + ' ' + (x - 6) + ' ' + (y + 1) + ' ' + x + ' ' + y + 'Z';
      d += 'M' + x + ' ' + y + 'C' + (x + 4) + ' ' + (y - 14) + ' ' + (x + 18) + ' ' + (y - 16) + ' ' + (x + 15) + ' ' + (y - 4) + 'C' + (x + 13) + ' ' + (y + 1) + ' ' + (x + 6) + ' ' + (y + 1) + ' ' + x + ' ' + y + 'Z';
      d += 'M' + x + ' ' + y + 'C' + (x - 3) + ' ' + (y + 4) + ' ' + (x - 11) + ' ' + (y + 11) + ' ' + (x - 7) + ' ' + (y + 13) + 'C' + (x - 4) + ' ' + (y + 12) + ' ' + (x - 1) + ' ' + (y + 6) + ' ' + x + ' ' + y + 'Z';
      d += 'M' + x + ' ' + y + 'C' + (x + 3) + ' ' + (y + 4) + ' ' + (x + 11) + ' ' + (y + 11) + ' ' + (x + 7) + ' ' + (y + 13) + 'C' + (x + 4) + ' ' + (y + 12) + ' ' + (x + 1) + ' ' + (y + 6) + ' ' + x + ' ' + y + 'Z';
      return [s, s, (b ? "<rect width='" + s + "' height='" + s + "' fill='" + b + "'/>" : '') + "<path d='" + d + "' fill='none' stroke='" + c + "' stroke-width='.9'/><path d='M" + x + ' ' + (y - 6) + 'V' + (y + 9) + "' stroke='" + c + "' stroke-width='1.2'/>"];
    },
    honoo: function (c, b) { var w = 34, h = 40; return [w, h, (b ? "<rect width='" + w + "' height='" + h + "' fill='" + b + "'/>" : '') + "<path d='M17 40C6 32 9 20 17 4C18 15 27 20 25 31C24 37 21 40 17 40ZM0 40C-4 34-2 27 2 20C3 27 8 30 6 36ZM34 40C30 34 32 27 36 20C37 27 42 30 40 36Z' fill='" + c + "'/>"]; },
    hishi: function (c, b, s) { s = s || 26; var t = s / 2; return [s, s, (b ? "<rect width='" + s + "' height='" + s + "' fill='" + b + "'/>" : '') + "<path d='M" + t + ' 0L' + s + ' ' + t + 'L' + t + ' ' + s + 'L0 ' + t + "Z' fill='none' stroke='" + c + "' stroke-width='.9'/><path d='M" + t + ' ' + (t - 4) + 'L' + (t + 4) + ' ' + t + 'L' + t + ' ' + (t + 4) + 'L' + (t - 4) + ' ' + t + "Z' fill='" + c + "'/>"]; },
    shima: function (c, b) { return [12, 12, "<rect width='12' height='12' fill='" + (b || 'none') + "'/><rect width='6' height='12' fill='" + c + "'/>"]; },
    kasumi: function (c, b) { var w = 140, h = 70; return [w, h, (b ? "<rect width='" + w + "' height='" + h + "' fill='" + b + "'/>" : '') + "<rect x='8' y='14' width='70' height='9' rx='4.5' fill='" + c + "'/><rect x='60' y='44' width='74' height='9' rx='4.5' fill='" + c + "'/><rect x='-30' y='44' width='40' height='9' rx='4.5' fill='" + c + "'/>"]; },
    take: function (c, b) {
      var w = 90, h = 120, o = (b ? "<rect width='" + w + "' height='" + h + "' fill='" + b + "'/>" : '');
      [[20, 30, -30], [60, 80, 25], [35, 100, -55], [75, 22, 40]].forEach(function (p) { o += "<path d='M" + p[0] + ' ' + p[1] + 'q9 -3 22 0q-13 3 -22 0z' + "' transform='rotate(" + p[2] + ' ' + p[0] + ' ' + p[1] + ")' fill='" + c + "'/>"; });
      return [w, h, o];
    },
    juzu: function (c, b, s) { s = s || 16; return [s, s, (b ? "<rect width='" + s + "' height='" + s + "' fill='" + b + "'/>" : '') + "<circle cx='" + s / 2 + "' cy='" + s / 2 + "' r='" + f1(s * 0.34) + "' fill='" + c + "'/><circle cx='" + f1(s * 0.42) + "' cy='" + f1(s * 0.4) + "' r='" + f1(s * 0.1) + "' fill='#fff' fill-opacity='.35'/>"]; },
    kusari: function (c, b) { var w = 120, h = 18; return [w, h, (b ? "<rect width='" + w + "' height='" + h + "' fill='" + b + "'/>" : '') + "<path d='M0 5Q30 2 60 6T120 5M0 12Q40 15 70 11T120 12' fill='none' stroke='" + c + "' stroke-width='1'/>"]; },
    ume: function (c, b, s) {
      s = s || 44; var o = (b ? "<rect width='" + s + "' height='" + s + "' fill='" + b + "'/>" : ''), x = s / 2, y = s / 2, r = s * 0.08;
      for (var k = 0; k < 5; k++) { var a = k * Math.PI * 2 / 5 - Math.PI / 2; o += "<circle cx='" + f1(x + Math.cos(a) * r * 1.5) + "' cy='" + f1(y + Math.sin(a) * r * 1.5) + "' r='" + f1(r) + "' fill='" + c + "'/>"; }
      o += "<path d='M" + x + ' 0L' + s + ' ' + y + 'L' + x + ' ' + s + 'L0 ' + y + "Z' fill='none' stroke='" + c + "' stroke-width='.7'/>";
      return [s, s, o];
    },
    magatama: function (c, b, s) { s = s || 40; return [s, s, (b ? "<rect width='" + s + "' height='" + s + "' fill='" + b + "'/>" : '') + "<path d='M20 12a6 6 0 1 1-1 11.9c-4 1-6 5-5 9c-5-4-6-10-2-15a8 8 0 0 1 8-5.9z' fill='" + c + "'/><path d='M0 4L5 0L10 4L15 0' transform='translate(24 30)' fill='none' stroke='" + c + "' stroke-width='1'/>"]; },
    botan: function (c, b, s) {
      s = s || 56; var o = (b ? "<rect width='" + s + "' height='" + s + "' fill='" + b + "'/>" : ''), x = s / 2, y = s / 2;
      [13, 9, 5].forEach(function (r, i) { for (var k = 0; k < 6; k++) { var a = k * 60 + i * 30; o += "<ellipse cx='" + x + "' cy='" + f1(y - r * 0.7) + "' rx='" + f1(r * 0.5) + "' ry='" + f1(r * 0.7) + "' transform='rotate(" + a + ' ' + x + ' ' + y + ")' fill='none' stroke='" + c + "' stroke-width='.8'/>"; } });
      o += "<path d='M0 0L" + s + ' ' + s + 'M' + s + " 0L0 " + s + "' stroke='" + c + "' stroke-width='.5' stroke-opacity='.6'/>";
      return [s, s, o];
    },
    fuji: function (c, b) {
      var w = 64, h = 96, o = (b ? "<rect width='" + w + "' height='" + h + "' fill='" + b + "'/>" : '');
      [[16, 0], [48, 30]].forEach(function (p) { for (var i = 0; i < 7; i++) { var r = 4.6 - i * 0.5; o += "<ellipse cx='" + f1(p[0] + (i % 2 ? 2.6 : -2.6) * (1 - i / 8)) + "' cy='" + f1(p[1] + 6 + i * 8) + "' rx='" + f1(r) + "' ry='" + f1(r * 0.72) + "' fill='" + c + "'/>"; } });
      return [w, h, o];
    },
    mokume: function (c, b) { var w = 120, h = 24; return [w, h, (b ? "<rect width='" + w + "' height='" + h + "' fill='" + b + "'/>" : '') + "<path d='M0 4Q30 7 60 3T120 4M0 11Q35 8 70 12T120 11M0 18Q25 21 55 17T120 18' fill='none' stroke='" + c + "' stroke-width='.8'/>"]; },
    biwa: function (c, b) { return [22, 22, (b ? "<rect width='22' height='22' fill='" + b + "'/>" : '') + "<path d='M4 0V22M10 0V22M16 0V22' stroke='" + c + "' stroke-width='.7'/>"]; }
  };
  function pat(name, c, b, s) { var r = P[name](c, b, s); return { u: svgUrl(svg(r[0], r[1], r[2])), w: r[0], h: r[1] }; }

  // 和紙：紙纖維＋細小顆粒（固定的「亂數」，每次都一樣）
  var paperMemo = {};
  function washi(ink, a) {
    var k = ink + a; if (paperMemo[k]) return paperMemo[k];
    var c = rgb(ink), d = '';
    for (var i = 0; i < 26; i++) {
      var x = rnd(i, 1) * 240, y = rnd(i, 2) * 240, l = 8 + rnd(i, 3) * 26, an = rnd(i, 4) * Math.PI;
      d += 'M' + f1(x) + ' ' + f1(y) + 'q' + f1(Math.cos(an) * l / 2 + 3) + ' ' + f1(Math.sin(an) * l / 2 - 2) + ' ' + f1(Math.cos(an) * l) + ' ' + f1(Math.sin(an) * l);
    }
    var s = "<filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 " + (c[0] / 255).toFixed(3) + ' 0 0 0 0 ' + (c[1] / 255).toFixed(3) + ' 0 0 0 0 ' + (c[2] / 255).toFixed(3) + ' ' + (a * 1.6).toFixed(3) + " 0 0 0 " + (-a * 0.55).toFixed(3) + "'/></filter>" +
      "<rect width='240' height='240' filter='url(#n)'/>" + "<path d='" + d + "' fill='none' stroke='" + ink + "' stroke-opacity='" + (a * 0.9).toFixed(3) + "' stroke-width='.6' stroke-linecap='round'/>";
    return (paperMemo[k] = svgUrl(svg(240, 240, s)));
  }

  // ---------- 場景（390×844 的線稿，淡淡地墊在紙下面） ----------
  var SCN = {
    chouya: function (c) {   // 蝶屋敷：紫藤棚、木造走廊
      var o = "<path d='M0 46H390M0 52H390' stroke='" + c + "' stroke-width='2'/>";
      [26, 78, 132, 196, 252, 318, 364].forEach(function (x, j) { var L = 7 + Math.round(rnd(j, 1) * 6); for (var i = 0; i < L; i++) { var r = 7 - i * 0.55; o += "<ellipse cx='" + f1(x + (i % 2 ? 4 : -4) * (1 - i / L)) + "' cy='" + (60 + i * 13) + "' rx='" + f1(r) + "' ry='" + f1(r * 0.75) + "' fill='" + c + "'/>"; } });
      o += "<path d='M0 700L390 676M0 724H390M0 760H390M0 800H390M54 560V724M336 560V700M40 560H350' stroke='" + c + "' stroke-width='3' fill='none'/>";
      return o;
    },
    sagiri: function (c) {   // 狹霧山：層層的山、霧、松
      return "<path d='M0 610L70 540L120 575L190 488L260 560L320 515L390 570V844H0Z' fill='" + c + "' fill-opacity='.55'/>" +
        "<path d='M0 690L60 640L140 676L210 610L300 668L390 628V844H0Z' fill='" + c + "' fill-opacity='.8'/>" +
        "<path d='M0 760L90 720L170 752L250 712L330 748L390 730V844H0Z' fill='" + c + "'/>" +
        "<rect x='-20' y='590' width='230' height='14' rx='7' fill='#fff' fill-opacity='.55'/><rect x='170' y='640' width='260' height='12' rx='6' fill='#fff' fill-opacity='.45'/>" +
        "<path d='M330 740L346 700L362 740ZM334 716L346 684L358 716ZM338 694L346 670L354 694ZM346 740V760' fill='" + c + "' stroke='" + c + "'/>";
    },
    asakusa: function (c) {   // 大正淺草：洋風街道、路燈、十二階
      var o = "<path d='M0 640H70V600H110V660H170V620H220V660H260V610H300V650H390V844H0Z' fill='" + c + "' fill-opacity='.8'/><path d='M318 650V420H344V650ZM314 420L331 390L348 420Z' fill='" + c + "'/>";
      [30, 360].forEach(function (x) { o += "<path d='M" + x + ' 844V600M' + (x - 9) + ' 600H' + (x + 9) + "' stroke='" + c + "' stroke-width='3'/><rect x='" + (x - 7) + "' y='578' width='14' height='20' rx='3' fill='" + c + "'/>"; });
      for (var i = 0; i < 6; i++) o += "<rect x='" + (80 + i * 36) + "' y='" + (676 + (i % 2) * 8) + "' width='10' height='12' fill='#fff' fill-opacity='.35'/>";
      return o;
    },
    mugen: function (c) {   // 無限城：往深處延伸的障子與木造樓層
      var o = '', vx = 195, vy = 390;
      for (var i = -6; i <= 6; i++) { var x = vx + i * 70; o += "<path d='M" + vx + ' ' + vy + 'L' + x + " -40M" + vx + ' ' + vy + 'L' + x + " 884' stroke='" + c + "' stroke-width='1'/>"; }
      [30, 120, 190, 240, 278, 308, 330].forEach(function (d) { o += "<rect x='" + (vx - (390 - d) * 0.62) + "' y='" + (vy - (390 - d) * 0.62) + "' width='" + (390 - d) * 1.24 + "' height='" + (390 - d) * 1.24 + "' fill='none' stroke='" + c + "' stroke-width='" + (d < 200 ? 2 : 1) + "'/>"; });
      [[60, 170], [320, 250], [110, 640], [290, 600]].forEach(function (p) { o += "<rect x='" + p[0] + "' y='" + p[1] + "' width='14' height='20' rx='3' fill='" + c + "'/>"; });
      return o;
    },
    yukaku: function (c) {   // 花街夜景：一串紙燈籠、木造街屋
      var o = "<path d='M-10 70Q195 150 400 70' fill='none' stroke='" + c + "' stroke-width='1.5'/>";
      [40, 100, 160, 230, 290, 350].forEach(function (x) { var y = 70 + 80 * (1 - Math.pow((x - 195) / 205, 2)) * 0.98; o += "<path d='M" + x + ' ' + f1(y) + 'v8' + "' stroke='" + c + "'/><ellipse cx='" + x + "' cy='" + f1(y + 22) + "' rx='11' ry='15' fill='" + c + "'/>"; });
      o += "<path d='M0 640L60 610L120 640V844H0ZM120 650L200 612L280 650V844H120ZM280 636L340 606L390 630V844H280Z' fill='" + c + "' fill-opacity='.85'/>";
      for (var i = 0; i < 9; i++) o += "<path d='M" + (10 + i * 42) + " 690V780' stroke='#fff' stroke-opacity='.25' stroke-width='2'/>";
      return o;
    },
    washitsu: function (c) {   // 月夜和室：障子窗、月、榻榻米
      var o = "<circle cx='262' cy='170' r='70' fill='" + c + "' fill-opacity='.35'/><rect x='60' y='70' width='270' height='330' fill='none' stroke='" + c + "' stroke-width='5'/>";
      for (var i = 1; i < 6; i++) o += "<path d='M" + (60 + i * 45) + " 70V400' stroke='" + c + "' stroke-width='2'/>";
      for (var j = 1; j < 8; j++) o += "<path d='M60 " + (70 + j * 41) + "H330' stroke='" + c + "' stroke-width='2'/>";
      o += "<path d='M0 690H390M0 760H390M130 690V844M260 760V844' stroke='" + c + "' stroke-width='3'/>";
      return o;
    },
    mizu: function (c) {   // 月下水面（義勇）
      var o = "<circle cx='270' cy='160' r='46' fill='" + c + "' fill-opacity='.5'/><path d='M0 560H390' stroke='" + c + "' stroke-width='1.5'/>";
      for (var i = 0; i < 12; i++) { var w = 70 - i * 3.5; o += "<path d='M" + f1(270 - w / 2 + (i % 2 ? 6 : -6)) + ' ' + (580 + i * 20) + 'h' + f1(w) + "' stroke='" + c + "' stroke-width='3' stroke-linecap='round'/>"; }
      [[90, 640, 40], [150, 760, 60], [330, 720, 30]].forEach(function (p) { o += "<ellipse cx='" + p[0] + "' cy='" + p[1] + "' rx='" + p[2] + "' ry='" + f1(p[2] * 0.22) + "' fill='none' stroke='" + c + "'/>"; });
      return o;
    },
    byobu: function (c) {   // 屏風（童磨）
      var o = '';
      for (var i = 0; i < 6; i++) { var x = i * 65; o += "<path d='M" + x + ' ' + (i % 2 ? 380 : 400) + 'L' + (x + 65) + ' ' + (i % 2 ? 400 : 380) + 'V844H' + x + "Z' fill='" + c + "' fill-opacity='" + (i % 2 ? 0.55 : 0.85) + "'/>"; }
      [[60, 560], [190, 520], [320, 600]].forEach(function (p) { o += "<path d='M" + p[0] + ' ' + p[1] + 'c-10 -14 -6 -30 0 -38c6 8 10 24 0 38zM' + p[0] + ' ' + p[1] + 'c-18 -4 -24 -18 -20 -26c8 4 16 14 20 26zM' + p[0] + ' ' + p[1] + "c18 -4 24 -18 20 -26c-8 4 -16 14 -20 26z' fill='#fff' fill-opacity='.4'/>"; });
      return o;
    },
    tera: function (c) {   // 山寺（行冥）
      return "<path d='M0 660L80 600L150 640L230 570L320 630L390 600V844H0Z' fill='" + c + "' fill-opacity='.5'/>" +
        "<path d='M60 560Q195 500 330 560L310 572H80Z' fill='" + c + "'/><rect x='100' y='572' width='190' height='12' fill='" + c + "'/><path d='M110 584V700M280 584V700M90 700H300' stroke='" + c + "' stroke-width='6'/>" +
        "<path d='M195 584v20' stroke='" + c + "' stroke-width='2'/><path d='M183 604h24l4 34h-32z' fill='" + c + "'/>";
    },
    takebayashi: function (c) {   // 竹林（實彌）
      var o = '';
      [24, 70, 128, 262, 318, 366].forEach(function (x, j) { o += "<path d='M" + x + " 0V844' stroke='" + c + "' stroke-width='" + (6 + (j % 3) * 2) + "'/>"; for (var i = 0; i < 7; i++) o += "<path d='M" + (x - 6) + ' ' + (90 + i * 110 + j * 17) + 'h12' + "' stroke='" + c + "' stroke-width='2' stroke-opacity='.7'/>"; });
      [[70, 180, -30], [128, 300, 20], [262, 120, 35], [318, 420, -20]].forEach(function (p) { o += "<path d='M" + p[0] + ' ' + p[1] + "q22 -6 46 0q-24 6 -46 0z' transform='rotate(" + p[2] + ' ' + p[0] + ' ' + p[1] + ")' fill='" + c + "'/>"; });
      return o;
    },
    tsukiyama: function (c) {   // 月夜山林（黑死牟）
      var o = "<circle cx='195' cy='190' r='92' fill='" + c + "' fill-opacity='.45'/>";
      [20, 70, 120, 280, 330, 375].forEach(function (x, j) { var h = 200 + (j % 3) * 60; o += "<path d='M" + x + ' ' + (844 - h) + 'L' + (x - 34) + ' 844H' + (x + 34) + "Z' fill='" + c + "'/>"; });
      return o;
    },
    yokan: function (c) {   // 大正洋館書房（無慘）
      var o = "<path d='M95 420V150A100 100 0 0 1 295 150V420Z' fill='none' stroke='" + c + "' stroke-width='5'/><path d='M195 50V420M95 240H295M95 330H295' stroke='" + c + "' stroke-width='2.5'/>";
      o += "<path d='M40 40Q70 230 70 440H40ZM350 40Q320 230 320 440H350Z' fill='" + c + "' fill-opacity='.7'/><path d='M0 700H390M0 712H390' stroke='" + c + "' stroke-width='2'/>";
      for (var i = 0; i < 8; i++) o += "<rect x='" + (12 + i * 47) + "' y='724' width='38' height='" + (60 + (i % 3) * 18) + "' fill='" + c + "' fill-opacity='.6'/>";
      return o;
    }
  };
  var SCN_NAME = { auto: '跟著角色', chouya: '蝶屋敷', sagiri: '狹霧山', asakusa: '大正淺草', mugen: '無限城', yukaku: '花街夜景', washitsu: '月夜和室' };
  var OUTDOOR = { sagiri: 1, asakusa: 1, chouya: 1, takebayashi: 1, tsukiyama: 1, tera: 1, mizu: 1, yukaku: 1 };
  var scnMemo = {};
  function scene(k, c, op) { var m = k + c + op; if (scnMemo[m]) return scnMemo[m]; var b = (SCN[k] || SCN.washitsu)(c); return (scnMemo[m] = svgUrl('<svg ' + NS + " width='390' height='844' viewBox='0 0 390 844' preserveAspectRatio='xMidYMax slice'><g opacity='" + op + "'>" + b + '</g></svg>')); }

  // ---------- 背景裡飄的東西（一張會往下／往上捲的圖，只動 transform） ----------
  var FX = {
    petal: function (c) { var o = ''; for (var i = 0; i < 9; i++) { var x = rnd(i, 1) * 390, y = rnd(i, 2) * 600, a = rnd(i, 3) * 360, s = 0.7 + rnd(i, 4) * 0.6; o += "<path d='M0 0q-5 -6 0 -11q5 5 0 11z' transform='translate(" + f1(x) + ' ' + f1(y) + ') rotate(' + f1(a) + ') scale(' + s.toFixed(2) + ")' fill='" + c + "'/>"; } return o; },
    snow: function () { var o = ''; for (var i = 0; i < 26; i++) o += "<circle cx='" + f1(rnd(i, 5) * 390) + "' cy='" + f1(rnd(i, 6) * 600) + "' r='" + f1(1 + rnd(i, 7) * 1.8) + "' fill='#fff' fill-opacity='" + (0.5 + rnd(i, 8) * 0.4).toFixed(2) + "'/>"; return o; },
    leaf: function (c) { var o = ''; for (var i = 0; i < 7; i++) { var x = rnd(i, 9) * 390, y = rnd(i, 10) * 600, a = rnd(i, 11) * 360; o += "<path d='M0 0q6 -3 13 0q-7 3 -13 0z' transform='translate(" + f1(x) + ' ' + f1(y) + ') rotate(' + f1(a) + ")' fill='" + c + "'/>"; } return o; },
    rain: function (c) { var o = ''; for (var i = 0; i < 30; i++) { var x = rnd(i, 12) * 390, y = rnd(i, 13) * 600; o += "<path d='M" + f1(x) + ' ' + f1(y) + 'l-2 12' + "' stroke='" + c + "' stroke-width='1' stroke-linecap='round'/>"; } return o; },
    ember: function (c) { var o = ''; for (var i = 0; i < 12; i++) o += "<circle cx='" + f1(rnd(i, 14) * 390) + "' cy='" + f1(rnd(i, 15) * 600) + "' r='" + f1(0.8 + rnd(i, 16) * 1.4) + "' fill='" + c + "'/>"; return o; },
    glint: function (c) { var o = ''; for (var i = 0; i < 10; i++) { var x = rnd(i, 17) * 390, y = rnd(i, 18) * 600, s = 2 + rnd(i, 19) * 3; o += "<path d='M" + f1(x) + ' ' + f1(y - s) + 'L' + f1(x + s * 0.3) + ' ' + f1(y) + 'L' + f1(x) + ' ' + f1(y + s) + 'L' + f1(x - s * 0.3) + ' ' + f1(y) + "Z' fill='" + c + "'/>"; } return o; },
    mist: function () { return "<rect x='-40' y='120' width='260' height='26' rx='13' fill='#fff' fill-opacity='.5'/><rect x='160' y='360' width='300' height='22' rx='11' fill='#fff' fill-opacity='.4'/><rect x='-80' y='520' width='240' height='18' rx='9' fill='#fff' fill-opacity='.35'/>"; }
  };
  var FX_MOVE = { petal: 'fall', snow: 'fall', leaf: 'fall', rain: 'rain', ember: 'rise', glint: 'twinkle', mist: 'drift' };
  var fxMemo = {};
  function fxUrl(k, c) { var m = k + c; if (fxMemo[m]) return fxMemo[m]; return (fxMemo[m] = svgUrl(svg(390, 600, FX[k](c)))); }

  // ---------- 角色 ----------
  // f：k＝鬼殺隊（和紙）、o＝鬼方（無限城、漆器）；s：署名用的短名；kana：讀音；rank：身分章；sig：來信的說法；seal：印章字
  // 白天：paper 紙、ink 墨、acc 主色（署名、印章）、acc2 副色、mine 你的短箋、frame 木框；夜：bg 紙面、th 對方的信紙
  // band：頂欄布料 [紋樣, 線／面, 底]；pat：背景紋樣 [紋樣, 顏色, 濃淡]；scene：場景；fx：飄落物；snd：收到時的聲音
  var CH = {
    tanjiro: { f: 'k', s: '炭治郎', kana: 'かまど たんじろう', rank: '鬼殺隊士', sig: '來信', seal: '日', paper: '#F1E7CE', ink: '#2A2820', acc: '#3D6A48', acc2: '#9A5B3A', mine: '#2F4A3A', frame: '#5A3E2B', band: ['ichimatsu', '#141A16', '#3E6E4C'], pat: ['ichimatsu', '#3D6A48', 0.035], scene: 'chouya', fx: 'leaf', fxc: '#6E8B52', snd: 'chime', dk: { bg: '#1C2620', th: '#26332A' } },
    nezuko: { f: 'k', s: '禰豆子', kana: 'かまど ねずこ', rank: '竈門家長女', sig: '繪札', seal: '麻', paper: '#F6E7E4', ink: '#3A2A26', acc: '#C46F86', acc2: '#9E7A7A', mine: '#6B4235', frame: '#4A3026', band: ['asanoha', '#FFFFFF', '#D9879B'], pat: ['asanoha', '#C46F86', 0.08], scene: 'washitsu', fx: 'petal', fxc: '#F2B8C6', snd: 'paper', dk: { bg: '#2A1C1C', th: '#3A2626' }, burst: 'petal' },
    zenitsu: { f: 'k', s: '善逸', kana: 'あがつま ぜんいつ', rank: '鬼殺隊士', sig: '急信', seal: '雷', paper: '#F5EAC6', ink: '#3A2C18', acc: '#C9921A', acc2: '#A8741A', mine: '#6A4A1E', frame: '#4A3420', band: ['uroko', '#F5D46A', '#E79A26'], pat: ['uroko', '#C9921A', 0.05], scene: 'washitsu', fx: 'glint', fxc: '#E8C25A', snd: 'metal', dk: { bg: '#241B10', th: '#33281A' } },
    inosuke: { f: 'k', s: '伊之助', kana: 'はしびら いのすけ', rank: '鬼殺隊士', sig: '獸信', seal: '猪', paper: '#E6DFCC', ink: '#2B2722', acc: '#556A78', acc2: '#A79A6B', mine: '#4A5560', frame: '#3B3228', band: ['yama', '#E6DFCC', '#4E5E6A'], pat: ['yama', '#556A78', 0.09], scene: 'sagiri', fx: 'leaf', fxc: '#8C8152', snd: 'wood', dk: { bg: '#1E211F', th: '#2B302C' }, rough: true },
    kanao: { f: 'k', s: '香奈乎', kana: 'つゆり かなを', rank: '鬼殺隊士・繼子', sig: '花信', seal: '蝶', paper: '#F5F1EA', ink: '#3B3640', acc: '#8273A3', acc2: '#E1B2BE', mine: '#6C6380', frame: '#5D5266', band: ['fuji', '#B8A7D6', '#F3EDF4'], pat: ['fuji', '#8273A3', 0.06], scene: 'chouya', fx: 'petal', fxc: '#C9B6E4', snd: 'chime', dk: { bg: '#211D28', th: '#2D2836' }, slow: true },
    genya: { f: 'k', s: '玄彌', kana: 'しなずがわ げんや', rank: '鬼殺隊士', sig: '手記', seal: '玄', paper: '#ECE5D7', ink: '#1F1A22', acc: '#4E2F5E', acc2: '#7A6A80', mine: '#3A2747', frame: '#2E2433', band: ['kusari', '#7A6A80', '#2E2433'], pat: ['kusari', '#4E2F5E', 0.05], scene: 'washitsu', fx: '', snd: 'wood', dk: { bg: '#1B1620', th: '#272030' }, quick: true },
    giyu: { f: 'k', s: '水柱', kana: 'とみおか ぎゆう', rank: '鬼殺隊水柱', sig: '書簡', seal: '水', paper: '#EBEEEC', ink: '#1E2630', acc: '#2F4A6B', acc2: '#7A2E33', mine: '#24384F', frame: '#1B2735', band: ['kikko', '#2E3B1A', '#A6B04A'], bandL: '#7A2E33', pat: ['seigaiha', '#2F4A6B', 0.06], scene: 'mizu', fx: '', snd: 'water', dk: { bg: '#121A24', th: '#1C2734' } },
    shinobu: { f: 'k', s: '蟲柱', kana: 'こちょう しのぶ', rank: '鬼殺隊蟲柱', sig: '來信', seal: '蝶', paper: '#F3EFF4', ink: '#2E2538', acc: '#6B4C8A', acc2: '#B89A5A', mine: '#4A3561', frame: '#3A2A45', band: ['cho', '#E8D9F2', '#5A3F78'], pat: ['cho', '#6B4C8A', 0.07], scene: 'chouya', fx: 'petal', fxc: '#BFA6DA', snd: 'chime', dk: { bg: '#1E1726', th: '#2A2134' } },
    rengoku: { f: 'k', s: '炎柱', kana: 'れんごく きょうじゅろう', rank: '鬼殺隊炎柱', sig: '來信', seal: '炎', paper: '#F4E6C4', ink: '#3A1E14', acc: '#A3321F', acc2: '#B8862F', mine: '#7E2419', frame: '#6E1F16', band: ['honoo', '#F0B43C', '#8E2316'], pat: ['honoo', '#A3321F', 0.05], scene: 'washitsu', fx: 'ember', fxc: '#E8A23A', snd: 'bellw', dk: { bg: '#24110D', th: '#341A14' } },
    tengen: { f: 'k', s: '音柱', kana: 'うずい てんげん', rank: '前鬼殺隊音柱', sig: '華信', seal: '音', paper: '#EEEDEA', ink: '#1E1C24', acc: '#6E7686', acc2: '#B5536B', mine: '#1F1D26', frame: '#18161E', band: ['juzu', '#C9CED8', '#18161E'], pat: ['hishi', '#6E7686', 0.06], scene: 'asakusa', fx: 'glint', fxc: '#D7DCE6', snd: 'musicbox', dk: { bg: '#141318', th: '#201E27' } },
    muichiro: { f: 'k', s: '霞柱', kana: 'ときとう むいちろう', rank: '鬼殺隊霞柱', sig: '書簡', seal: '霞', paper: '#E9EFED', ink: '#24302F', acc: '#5E7E7C', acc2: '#A9C2BE', mine: '#3E5552', frame: '#2E3B3A', band: ['kasumi', '#DDE8E5', '#5E7E7C'], pat: ['kasumi', '#5E7E7C', 0.05], scene: 'sagiri', fx: 'mist', snd: 'wind', dk: { bg: '#161D1D', th: '#212A2A' }, slow: true },
    mitsuri: { f: 'k', s: '戀柱', kana: 'かんろじ みつり', rank: '鬼殺隊戀柱', sig: '來信', seal: '戀', paper: '#FAEEEF', ink: '#3A2A2E', acc: '#D06A88', acc2: '#7FA06A', mine: '#6E8A5A', frame: '#5A3A3E', band: ['hanabishi', '#F7C6D2', '#7FA06A'], pat: ['sakura', '#D06A88', 0.06], scene: 'washitsu', fx: 'petal', fxc: '#F4B6C6', snd: 'chime', dk: { bg: '#261A1D', th: '#352428' }, burst: 'petal' },
    obanai: { f: 'k', s: '蛇柱', kana: 'いぐろ おばない', rank: '鬼殺隊蛇柱', sig: '書簡', seal: '蛇', paper: '#EDEEF0', ink: '#15161A', acc: '#2A2C33', acc2: '#8C93A0', mine: '#1E2026', frame: '#121317', band: ['shima', '#15161A', '#EDEEF0'], pat: ['shima', '#2A2C33', 0.025], scene: 'washitsu', fx: '', snd: 'paper', dk: { bg: '#121317', th: '#1D1F24' }, narrow: true },
    sanemi: { f: 'k', s: '風柱', kana: 'しなずがわ さねみ', rank: '鬼殺隊風柱', sig: '書簡', seal: '風', paper: '#E8E7E0', ink: '#1E2621', acc: '#3E5540', acc2: '#8A9283', mine: '#2F3E32', frame: '#252B26', band: ['take', '#3E5540', '#D9D8CF'], pat: ['take', '#3E5540', 0.06], scene: 'takebayashi', fx: 'leaf', fxc: '#7A8A6A', snd: 'snap', dk: { bg: '#161B17', th: '#212822' }, rough: true },
    gyomei: { f: 'k', s: '岩柱', kana: 'ひめじま ぎょうめい', rank: '鬼殺隊岩柱', sig: '書簡', seal: '岩', paper: '#E5E0D5', ink: '#26231E', acc: '#5E564A', acc2: '#8F7F64', mine: '#4A4339', frame: '#3A3128', band: ['juzu', '#5E4A36', '#C9BFAE'], pat: ['mokume', '#5E564A', 0.06], scene: 'tera', fx: '', snd: 'bell', dk: { bg: '#1A1815', th: '#25221E' } },
    // 鬼方：底一律是暗的漆器色，信紙也是暗色
    muzan: { f: 'o', s: '鬼舞辻無慘', kana: 'KIBUTSUJI MUZAN', rank: '鬼之始祖', sig: '來信', seal: '無', bg: '#140A0D', th: '#28131A', ink: '#EBDCCB', acc: '#B8955A', acc2: '#6E1A2A', mine: '#4A1420', frame: '#0C0608', band: ['ume', '#B8955A', '#1A0B10'], pat: ['ume', '#B8955A', 0.05], scene: 'yokan', fx: '', snd: 'clock' },
    kokushibo: { f: 'o', s: '黑死牟', kana: 'こくしぼう', rank: '上弦之壹', sig: '書簡', seal: '月', bg: '#120E19', th: '#221B2E', ink: '#E6DDF0', acc: '#A88B4A', acc2: '#5B3F7A', mine: '#3B2A52', frame: '#0B0810', band: ['tsuki', '#A88B4A', '#1B1426'], pat: ['tsuki', '#A88B4A', 0.05], scene: 'tsukiyama', fx: '', snd: 'bell', moons: true },
    doma: { f: 'o', s: '童磨', kana: 'どうま', rank: '上弦之貳', sig: '書簡', seal: '蓮', light: true, paper: '#F4F4F2', ink: '#2C2F38', acc: '#B09A62', acc2: '#8FB8CC', mine: '#5E7184', frame: '#D4CFC4', band: ['hasu', '#B09A62', '#EEF3F6'], pat: ['hasu', '#8FB8CC', 0.09], scene: 'byobu', fx: 'snow', snd: 'ice', burst: 'lotus', dk: { bg: '#161B22', th: '#212833' } },
    akaza: { f: 'o', s: '猗窩座', kana: 'あかざ', rank: '上弦之參', sig: '書簡', seal: '雪', bg: '#111B2C', th: '#1C2A42', ink: '#E4ECF8', acc: '#6E9AD8', acc2: '#C9405A', mine: '#2C4A75', frame: '#0A1220', band: ['yuki', '#9CBCEB', '#14223A'], pat: ['yuki', '#6E9AD8', 0.07], scene: 'washitsu', fx: 'snow', snd: 'wood' },
    daki: { f: 'o', s: '墮姬', kana: 'だき', rank: '上弦之陸', sig: '書簡', seal: '花', bg: '#1C0B10', th: '#33141D', ink: '#F5E4D4', acc: '#C9A04E', acc2: '#B0304A', mine: '#6A1E2E', frame: '#120609', band: ['botan', '#C9A04E', '#5A1424'], pat: ['botan', '#C9A04E', 0.05], scene: 'yukaku', fx: 'petal', fxc: '#C94A62', snd: 'shamisen' },
    gyutaro: { f: 'o', s: '妓夫太郎', kana: 'ぎゅうたろう', rank: '上弦之陸', sig: '書簡', seal: '鎌', bg: '#131812', th: '#1F271E', ink: '#DCE3D2', acc: '#7E9A5C', acc2: '#8A3A3A', mine: '#34422F', frame: '#0B0E0A', band: ['mokume', '#4A5A3E', '#1A2018'], pat: ['mokume', '#7E9A5C', 0.05], scene: 'yukaku', fx: '', snd: 'paper', rough: true },
    kaigaku: { f: 'k', s: '獪岳', kana: 'かいがく', rank: '鬼殺隊士', sig: '書簡', seal: '雷', dark: true, bg: '#111428', th: '#1C2140', ink: '#E4E2EE', acc: '#A88A3E', acc2: '#3A3F70', mine: '#2A2F55', frame: '#090B18', band: ['rai', '#A88A3E', '#141838'], pat: ['magatama', '#A88A3E', 0.05], scene: 'washitsu', fx: '', snd: 'metal' },
    nakime: { f: 'o', s: '鳴女', kana: 'なきめ', rank: '上弦之肆', sig: '書簡', seal: '琵', bg: '#170E0B', th: '#281914', ink: '#EADBC8', acc: '#B07A44', acc2: '#7A2E22', mine: '#4E2A1E', frame: '#0E0806', band: ['biwa', '#B07A44', '#24140E'], pat: ['biwa', '#B07A44', 0.04], scene: 'mugen', fx: '', snd: 'shamisen', grid: true }
  };
  // 聊天室用的是槽位代號（adapters.js 的 slotKey），要對回角色 id（official_tanjiro）才知道是誰；也接受直接給 id
  function idOf(who) { var L = INST && INST.__live, ch = L && L.charOf ? L.charOf[who] : null; return ch && ch.id ? String(ch.id) : String(who || ''); }
  function keyOf(who) { var m = /^official_([a-z]+)$/.exec(idOf(who)); return m && CH[m[1]] ? m[1] : ''; }

  // ---------- 時辰 ----------
  function tod(d) { var h = (d || new Date()).getHours(); return h >= 5 && h < 8 ? 'dawn' : h >= 8 && h < 16 ? 'day' : h >= 16 && h < 19 ? 'dusk' : 'night'; }
  var KAN = '〇一二三四五六七八九';
  function kan(n) { n = Math.floor(n); if (n < 10) return KAN[n]; if (n < 20) return '十' + (n % 10 ? KAN[n % 10] : ''); return KAN[Math.floor(n / 10)] + '十' + (n % 10 ? KAN[n % 10] : ''); }
  var TSUKI = ['睦月', '如月', '彌生', '卯月', '皐月', '水無月', '文月', '葉月', '長月', '神無月', '霜月', '師走'];
  var YOBI = ['日曜', '月曜', '火曜', '水曜', '木曜', '金曜', '土曜'];
  function hmT(ts) { var d = new Date(ts), h = d.getHours(), m = d.getMinutes(), h12 = h % 12 || 12; return (h < 12 ? '午前 ' : '午後 ') + kan(h12) + '時' + (m ? kan(m) + '分' : ''); }
  function fullT(ts) { var d = new Date(ts); return TSUKI[d.getMonth()] + kan(d.getDate()) + '日・' + YOBI[d.getDay()] + '　' + hmT(ts); }

  // ---------- 這一間的樣子（顏色、背景） ----------
  function night() { return H.classList.contains('wk-night'); }
  function look(k) {
    var c = CH[k], dk = c.f === 'o' && !c.light || c.dark || night(), o = {};
    if (dk) {
      var bg = c.bg || (c.dk && c.dk.bg) || mix(c.frame, '#000', 0.5), th = c.th || (c.dk && c.dk.th) || mix(bg, '#fff', 0.08);
      var ink = c.f === 'o' || c.dark ? c.ink : mix(c.paper, '#fff', 0.15);
      o = { dark: true, base: bg, th: th, thInk: ink, ink: ink, muted: mix(ink, bg, 0.42), line: rgba(c.acc, 0.38), acc: c.f === 'o' || c.dark ? c.acc : mix(c.acc, '#fff', 0.35),
        mine: c.f === 'o' || c.dark ? c.mine : mix(c.acc, bg, 0.3), mineInk: c.f === 'o' || c.dark ? mix(c.ink, '#fff', 0.2) : '#F4EEDF', frame: c.frame, bar: mix(bg, '#000', 0.25), field: mix(th, '#000', 0.12), sh: 'rgba(0,0,0,.6)' };
    } else {
      o = { dark: false, base: c.paper, th: mix(c.paper, '#FFFFFF', 0.55), thInk: c.ink, ink: c.ink, muted: mix(c.ink, c.paper, 0.45), line: rgba(c.ink, 0.22), acc: c.acc,
        mine: c.mine, mineInk: mix(c.paper, '#FFFFFF', 0.4), frame: c.frame, bar: mix(c.frame, c.paper, 0.06), field: mix(c.paper, '#FFFFFF', 0.7), sh: rgba(c.frame, 0.45) };
    }
    o.acc2 = c.acc2;
    return o;
  }
  function sceneOf(k) { return C.scene && C.scene !== 'auto' && SCN[C.scene] ? C.scene : CH[k].scene; }
  function fxOf(k, sc) {
    var w = C.weather || 'auto', c = CH[k];
    if (w === 'none') return '';
    if (w !== 'auto') return FX[w] ? w : '';
    var mo = new Date().getMonth();
    if ((mo === 11 || mo <= 1) && OUTDOOR[sc] && /petal|leaf/.test(c.fx || '')) return 'snow';   // 冬天的戶外：落雪
    return c.fx || '';
  }
  function lightOf(t, dk) {
    if (t === 'dawn') return 'radial-gradient(120% 55% at 50% -10%, rgba(255,206,160,' + (dk ? 0.16 : 0.32) + '), transparent 62%)';
    if (t === 'day') return 'radial-gradient(110% 50% at 82% -8%, rgba(255,250,228,' + (dk ? 0.08 : 0.5) + '), transparent 64%), repeating-linear-gradient(112deg, rgba(255,255,255,' + (dk ? 0.012 : 0.05) + ') 0 30px, transparent 30px 84px)';
    if (t === 'dusk') return 'linear-gradient(0deg, rgba(214,118,66,' + (dk ? 0.12 : 0.18) + '), transparent 46%), radial-gradient(100% 45% at 20% -6%, rgba(255,190,140,' + (dk ? 0.08 : 0.2) + '), transparent 60%)';
    return dk ? 'radial-gradient(60% 34% at 78% 4%, rgba(214,224,255,.14), transparent 70%), radial-gradient(140% 95% at 50% 42%, transparent 52%, rgba(0,0,0,.42))'
      : 'radial-gradient(80% 50% at 50% 100%, rgba(255,180,90,.2), transparent 70%), radial-gradient(140% 95% at 50% 42%, transparent 58%, rgba(60,36,10,.22))';   // 淺色的夜：燭光
  }
  var bgMemo = {};
  function bgOf(k, L, t) {
    var c = CH[k], sc = sceneOf(k), mk = k + (L.dark ? 1 : 0) + t + sc;
    if (bgMemo[mk]) return bgMemo[mk];
    var pc = L.dark ? mix(c.acc, '#fff', 0.2) : c.pat[1], po = L.dark ? c.pat[2] * 1.3 : c.pat[2];
    var pp = pat(c.pat[0], rgba(pc, po)), layers = [lightOf(t, L.dark)];
    layers.push(scene(sc, L.dark ? mix(L.ink, L.base, 0.2) : c.ink, L.dark ? 0.07 : 0.06) + ' center bottom / cover no-repeat');
    if (k === 'giyu') { var sg = pat('seigaiha', rgba(L.dark ? '#8FB0D8' : c.acc, L.dark ? 0.16 : 0.13), null, 18); layers.push('linear-gradient(180deg, ' + L.base + ' 0, ' + rgba(L.base, 0) + ' 90px) left bottom 64px / 100% 90px no-repeat', sg.u + ' left bottom / ' + sg.w + 'px ' + sg.h + 'px repeat-x'); }
    layers.push(pp.u + ' 0 0 / ' + pp.w + 'px ' + pp.h + 'px');
    layers.push(washi(L.dark ? '#FFFFFF' : c.ink, L.dark ? 0.05 : 0.07) + ' 0 0 / 240px 240px');
    layers.push('linear-gradient(180deg, ' + mix(L.base, L.dark ? '#000' : '#fff', 0.06) + ' 0%, ' + L.base + ' 40%, ' + mix(L.base, '#000', L.dark ? 0.2 : 0.05) + ' 100%)');
    return (bgMemo[mk] = layers.join(', '));
  }

  // ---------- 每位角色的 CSS 變數（字也在這裡：世界觀名稱或一般名稱） ----------
  var styleEl = null, cssKey = '';
  function css(force) {
    var nm = C.names !== 'plain', dk = night() ? 1 : 0, ck = (nm ? 'T' : 'P') + dk;
    if (!force && ck === cssKey && styleEl) return;
    cssKey = ck;
    if (!styleEl) { styleEl = document.createElement('style'); styleEl.id = 'ts-vars'; document.head.appendChild(styleEl); }
    var out = '';
    Object.keys(CH).forEach(function (k) {
      var c = CH[k], L = look(k), b = pat(c.band[0], c.band[1], c.band[2], c.band[0] === 'juzu' ? 12 : undefined);
      var faction = c.f === 'o' ? (nm ? '無限城・通信録' : '聊天室') : (nm ? '大正通信帖・鬼殺隊' : '聊天室');
      var band = b.u + ' 0 50% / auto 100% repeat-x';
      if (c.bandL) band = 'linear-gradient(90deg, ' + c.bandL + ' 50%, transparent 50%) 0 0 / 100% 100% no-repeat, ' + band;
      // 「更多」面板、表情面板在聊天室外層：用 html[data-ts] 也給同一組變數
      out += '.cr-room.ts-on.ts-' + k + ',html[data-ts="' + k + '"] .cr-sheet{' +
        '--ts-paper:' + L.base + ';--ts-th:' + L.th + ';--ts-th-ink:' + L.thInk + ';--ts-ink:' + L.ink + ';--ts-muted:' + L.muted + ';--ts-line:' + L.line + ';--ts-acc:' + L.acc + ';--ts-acc2:' + L.acc2 + ';' +
        '--ts-mine:' + L.mine + ';--ts-mine-ink:' + L.mineInk + ';--ts-frame:' + L.frame + ';--ts-bar:' + L.bar + ';--ts-field:' + L.field + ';--ts-sh:' + L.sh + ';--ts-band:' + band + ';' +
        '--ts-seal-c:' + (c.f === 'o' ? mix(c.acc2, '#C02A2A', 0.4) : '#B23A2E') + ';' +
        '--ts-hd-ink:' + (L.dark ? L.ink : mix(c.paper, '#FFFFFF', 0.3)) + ';' +
        '--ts-desk:repeating-linear-gradient(178deg, ' + rgba('#000000', 0.05) + ' 0 2px, transparent 2px 9px), linear-gradient(180deg, ' + mix(L.frame, '#FFFFFF', L.dark ? 0.02 : 0.1) + ', ' + mix(L.frame, '#000', L.dark ? 0.4 : 0.15) + ');' +
        '--ts-head:' + q(hans(faction)) + ';--ts-kana:' + q(c.kana) + ';--ts-rank:' + q(hans(c.rank)) + ';--ts-seal:' + q(hans(c.seal)) + ';' +
        '--ts-sig:' + q(hans(nm ? c.s + '・' + c.sig : c.s)) + ';--ts-send:' + q(hans(nm ? (c.f === 'o' ? '呈送' : '寄出') : '傳送')) + ';' +
        '--ts-read:' + q(hans(nm ? '閱訖' : '已讀')) + ';--ts-sent:' + q(hans(nm ? '寄出' : '已送達')) + ';--ts-typing:' + q(hans(nm ? '正在提筆……' : '輸入中…')) + ';--ts-voice:' + q(hans(nm ? '附錄・聲音紀錄' : '語音')) + ';' +
        // 給聊天室裡其他面板（更多、表情、引用）的共用變數
        '--c-ink:' + L.ink + ';--c-ink-2:' + mix(L.ink, L.base, 0.25) + ';--c-ink-3:' + L.muted + ';--c-sheet:' + L.th + ';--c-surface:' + L.th + ';--c-solid:' + L.base + ';' +
        '--c-fill:' + rgba(L.ink, 0.05) + ';--c-fill-2:' + rgba(L.ink, 0.09) + ';--c-fill-3:' + rgba(L.ink, 0.18) + ';--c-line:' + rgba(L.ink, 0.14) + ';--c-line-2:' + rgba(L.ink, 0.24) + ';' +
        '--c-acc:' + L.acc + ';--c-on-acc:' + L.mineInk + ';--c-acc-soft:' + rgba(L.acc, 0.14) + ';--c-acc-ink:' + L.acc + ';--c-love:' + (c.acc2 || L.acc) + ';--c-btn:' + L.mine + ';--c-btn-ink:' + L.mineInk + ';--c-title:var(--ts-serif);' +
        '--cr-ink:' + L.ink + ';--cr-ink-3:' + L.muted + ';--cr-their:' + L.th + ';--cr-their-c:' + L.th + ';--cr-their-ink:' + L.thInk + ';--cr-mine:' + L.mine + ';--cr-mine-c:' + L.mine + ';--cr-mine-ink:' + L.mineInk + ';' +
        '--cr-line:' + L.line + ';--cr-name:' + L.acc + ';--cr-name-me:' + L.muted + ';--cr-tick:' + L.muted + ';--cr-read:' + L.acc + ';--cr-field:' + L.field + ';--cr-send:' + L.mine + ';--cr-send-ink:' + L.mineInk + ';' +
        'color-scheme:' + (L.dark ? 'dark' : 'light') + '}';
    });
    styleEl.textContent = out;
  }

  // ---------- 音效（WebAudio 現場合成） ----------
  var AC = null;
  function ac() {
    if (AC) return AC;
    try { var K = window.AudioContext || window.webkitAudioContext; if (K) AC = new K(); } catch (e) { AC = null; }
    return AC;
  }
  document.addEventListener('pointerdown', function () { if (C.sound) { var a = ac(); if (a && a.state === 'suspended') a.resume().catch(function () {}); } }, { capture: true, passive: true });
  function tone(a, t, f, d, g, type) {
    var o = a.createOscillator(), v = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + 0.006); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(v); v.connect(a.destination); o.start(t); o.stop(t + d + 0.05);
    return o;
  }
  function noise(a, t, d, g, f, qv) {
    var n = Math.floor(a.sampleRate * d), buf = a.createBuffer(1, n, a.sampleRate), ch = buf.getChannelData(0);
    for (var i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    var s = a.createBufferSource(), bp = a.createBiquadFilter(), v = a.createGain();
    s.buffer = buf; bp.type = 'bandpass'; bp.frequency.value = f || 2400; bp.Q.value = qv || 0.8; v.gain.value = g;
    s.connect(bp); bp.connect(v); v.connect(a.destination); s.start(t);
  }
  var SND = {
    brush: function (a, t) { noise(a, t, 0.22, 0.11, 1600, 0.6); noise(a, t + 0.05, 0.12, 0.05, 3200, 1.2); },
    paper: function (a, t) { noise(a, t, 0.16, 0.12, 2800, 0.7); noise(a, t + 0.09, 0.1, 0.06, 4200, 1); },
    chime: function (a, t) { [[1760, 1.4], [2349, 1.1], [3136, 0.8]].forEach(function (p, i) { tone(a, t + i * 0.07, p[0] * (1 + (i % 2 ? 0.004 : -0.003)), p[1], 0.05); }); tone(a, t, 220, 0.08, 0.04, 'triangle'); },
    metal: function (a, t) { tone(a, t, 2637, 0.45, 0.06, 'triangle'); tone(a, t + 0.03, 3951, 0.3, 0.03); },
    wood: function (a, t) { tone(a, t, 240, 0.12, 0.12, 'sine'); noise(a, t, 0.04, 0.06, 1200, 2); },
    water: function (a, t) { var o = tone(a, t, 900, 0.22, 0.07); o.frequency.exponentialRampToValueAtTime(320, t + 0.18); },
    bellw: function (a, t) { [[523, 1], [1046, 0.6], [1568, 0.4]].forEach(function (p) { tone(a, t, p[0], 0.9 * p[1] + 0.3, 0.05 * p[1]); }); },
    musicbox: function (a, t) { [1318, 1568, 1976].forEach(function (f, i) { tone(a, t + i * 0.11, f, 0.6, 0.045, 'triangle'); }); },
    wind: function (a, t) { noise(a, t, 0.6, 0.05, 700, 0.4); },
    snap: function (a, t) { noise(a, t, 0.07, 0.16, 2600, 1.4); },
    bell: function (a, t) { [[196, 1], [541, 0.5], [1058, 0.25]].forEach(function (p) { tone(a, t, p[0], 2.4 * p[1] + 0.4, 0.06 * p[1]); }); },
    clock: function (a, t) { tone(a, t, 160, 0.18, 0.1); tone(a, t, 320, 0.08, 0.04, 'triangle'); },
    ice: function (a, t) { tone(a, t, 3200, 0.5, 0.04); tone(a, t + 0.05, 4100, 0.4, 0.03); tone(a, t + 0.1, 2700, 0.6, 0.03); },
    shamisen: function (a, t) { var o = tone(a, t, 392, 0.5, 0.06, 'sawtooth'); try { var lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2400, t); lp.frequency.exponentialRampToValueAtTime(400, t + 0.4); o.disconnect(); o.connect(lp); lp.connect(a.destination); } catch (e) { /* 略過 */ } }
  };
  function play(name) {
    if (!C.sound || !SND[name]) return;
    var a = ac(); if (!a || a.state !== 'running') return;
    try { SND[name](a, a.currentTime + 0.01); } catch (e) { /* 聲音出不來就算了 */ }
  }

  // ---------- 轉場：進通信帖時障子窗拉開 ----------
  var calm = function () { return REDUCE || !C.motion; };
  function enter(k) {
    if (calm()) return;
    var c = CH[k], L = look(k), el = document.createElement('div'), n = c.f === 'o' ? (c.grid ? 6 : 4) : 2, i, h = '';
    el.className = 'tsx' + (c.f === 'o' ? ' tsx-o' : ' tsx-k') + (c.moons ? ' tsx-moon' : '');
    el.setAttribute('aria-hidden', 'true');
    el.style.setProperty('--tsx-paper', c.f === 'o' ? L.th : mix(L.base, '#fff', L.dark ? 0.05 : 0.4));
    el.style.setProperty('--tsx-wood', c.f === 'o' ? mix(c.frame, c.acc, 0.12) : (L.dark ? mix(c.frame, '#000', 0.2) : c.frame));
    el.style.setProperty('--tsx-acc', L.acc);
    for (i = 0; i < n; i++) h += '<i style="--i:' + i + ';--n:' + n + '"></i>';
    if (c.moons) { h += '<b class="tsx-moons">'; for (i = 0; i < 6; i++) h += '<s style="--i:' + i + '"></s>'; h += '</b>'; }
    h += '<span class="tsx-seal">' + esc(hans(c.seal)) + '</span>';
    el.innerHTML = h;
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, c.moons ? 1300 : 900);
  }
  // 寄出：印章落在剛寄出的那封信上（禰豆子、蜜璃還會飄幾片花瓣、童磨是一朵蓮花）
  function stamp(k) {
    if (calm()) return;
    setTimeout(function () {
      var rows = document.querySelectorAll('.cr-room.ts-on .cr-row.cr-mine'), r = rows[rows.length - 1], b = r && r.querySelector('.xp-bub, .xp-voice, .stkm, .xp-pic');
      if (!b) return;
      var rc = b.getBoundingClientRect(), c = CH[k], el = document.createElement('div');
      el.className = 'tss' + (c.burst ? ' tss-' + c.burst : '');
      el.setAttribute('aria-hidden', 'true');
      el.style.left = Math.round(rc.left - 12) + 'px'; el.style.top = Math.round(rc.bottom - 18) + 'px';
      var h = '<b>' + esc(hans(c.seal)) + '</b>';
      if (c.burst === 'petal') for (var i = 0; i < 6; i++) h += '<i style="--i:' + i + ';--x:' + Math.round((rnd(i, 21) - 0.3) * 120) + 'px;--r:' + Math.round(rnd(i, 22) * 360) + 'deg"></i>';
      if (c.burst === 'lotus') h += '<u></u>';
      el.innerHTML = h;
      document.body.appendChild(el);
      setTimeout(function () { el.remove(); }, 1500);
    }, 40);
  }

  // ---------- 通信設定 ----------
  var sheet = null;
  function sw(on) { return '<i class="tsp-sw" aria-hidden="true"></i>'; }
  function openSet(inst, who) {
    var k = keyOf(who); if (!k) return;
    closeSet();
    var c = CH[k], on = !C.off[k], el = document.createElement('div');
    el.className = 'tsp' + (look(k).dark ? ' tsp-dk' : '');
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '通信設定');
    var L = look(k);
    el.style.setProperty('--tsp-paper', L.th); el.style.setProperty('--tsp-ink', L.ink); el.style.setProperty('--tsp-muted', L.muted); el.style.setProperty('--tsp-acc', L.acc); el.style.setProperty('--tsp-frame', L.dark ? mix(L.base, '#000', 0.3) : c.frame);
    function seg(name, val, opts) { return '<div class="tsp-seg" role="radiogroup" aria-label="' + esc(name) + '">' + opts.map(function (o) { return '<button type="button" role="radio" data-k="' + name + '" data-v="' + o[0] + '" aria-checked="' + (val === o[0]) + '">' + esc(o[1]) + '</button>'; }).join('') + '</div>'; }
    function tg(key, label, sub, val) { return '<button type="button" class="tsp-row" role="switch" data-t="' + key + '" aria-checked="' + !!val + '"><span><b>' + esc(label) + '</b><small>' + esc(sub) + '</small></span>' + sw() + '</button>'; }
    el.innerHTML = '<div class="tsp-scrim" data-x="1"></div><div class="tsp-card"><div class="tsp-hd"><span class="tsp-seal">' + esc(c.seal) + '</span><div><b>通信設定</b><small>' + esc(c.s + '・' + (c.f === 'o' ? '無限城通信録' : '大正通信帖')) + '</small></div><button type="button" class="tsp-x" data-x="1" aria-label="關閉">×</button></div>' +
      tg('on', '大正通信帖', '這一間聊天室用大正風格（只換外觀，聊天記錄和功能都不變）', on) +
      '<div class="tsp-lb">功能名稱</div>' + seg('names', C.names === 'plain' ? 'plain' : 'taisho', [['taisho', '大正（寄出、閱訖、聲音紀錄）'], ['plain', '一般（傳送、已讀、語音）']]) +
      '<div class="tsp-lb">背景場景</div>' + seg('scene', C.scene || 'auto', Object.keys(SCN_NAME).map(function (x) { return [x, SCN_NAME[x]]; })) +
      '<div class="tsp-lb">天氣</div>' + seg('weather', C.weather || 'auto', [['auto', '跟著季節'], ['none', '無'], ['snow', '落雪'], ['rain', '細雨'], ['petal', '花瓣'], ['leaf', '落葉']]) +
      tg('motion', '背景動態與轉場', REDUCE ? '系統開了「減少動態」，這裡會一直保持安靜' : '飄落物、障子窗拉開、印章落下', C.motion) +
      tg('sound', '音效', '毛筆落紙、紙張、風鈴；音量很小', C.sound) +
      '<p class="tsp-note">' + esc('角色是《鬼滅之刃》的二創，和原作與製作方沒有關係。') + '</p></div>';
    document.body.appendChild(el);
    sheet = el;
    requestAnimationFrame(function () { el.classList.add('on'); });
    el.addEventListener('click', function (e) {
      var t = e.target.closest('[data-x],[data-k],[data-t]'); if (!t) return;
      if (t.hasAttribute('data-x')) { closeSet(); return; }
      if (t.hasAttribute('data-k')) {
        var kk = t.getAttribute('data-k'); C[kk] = t.getAttribute('data-v');
        Array.prototype.forEach.call(el.querySelectorAll('[data-k="' + kk + '"]'), function (b) { b.setAttribute('aria-checked', String(b === t)); });
      } else {
        var tk = t.getAttribute('data-t'), v = t.getAttribute('aria-checked') !== 'true';
        t.setAttribute('aria-checked', String(v));
        if (tk === 'on') { if (v) delete C.off[k]; else C.off[k] = true; } else C[tk] = v;
      }
      save(); css(true); refresh();
    });
    el.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSet(); });
    var f = el.querySelector('.tsp-x'); if (f) f.focus();
  }
  function closeSet() { if (!sheet) return; var s = sheet; sheet = null; s.classList.remove('on'); setTimeout(function () { s.remove(); }, 260); }

  // ---------- 接上聊天室 ----------
  var INST = null;
  function refresh() { if (INST) try { INST.setState({}); } catch (e) { /* 下次重畫就會套上 */ } }
  var TOOL = { '照片': '寫真帖', '拍照': '寫真', '表情包': '繪札', '語音': '聲音紀錄', '寫信': '書信', '紅包': '祝儀袋', '轉帳': '匯兌', '一起聽': '同聽', '視訊': '影像通信', '鈴聲與手機': '電話機' };

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__ts || !W.live) return;
    inst.__ts = true; INST = inst;
    var seen = {}, lastWho = '', lastView = '';
    var prev = inst.renderVals, oHm = inst.hm, oFull = inst.full;
    inst.renderVals = function () {
      var s = inst.state || {}, who = s.who, k = keyOf(who), on = !!(k && s.view === 'chat' && !C.off[k]), nm = on && C.names !== 'plain';
      // 時間的寫法：只在通信帖開著、用大正名稱時換
      if (nm && typeof oHm === 'function') { inst.hm = hmT; inst.full = fullT; }
      var v;
      try { v = prev.apply(this, arguments); } finally { if (nm) { inst.hm = oHm; inst.full = oFull; } }
      try {
        var dts = on ? k : '';
        if ((H.getAttribute('data-ts') || '') !== dts) { if (dts) H.setAttribute('data-ts', dts); else H.removeAttribute('data-ts'); }
        if (!k || !v) { lastWho = who; lastView = s.view; return v; }
        var label = hans(on ? '通信設定' : '大正通信帖');
        // 換形態那顆按鈕的位置：鬼滅角色沒有形態，這裡放「通信設定」
        if (!v.fm || !v.fm.on) v.fm = { on: true, to: on ? 'ts' : 'ts-off', label: label, aria: '大正通信帖的通信設定：主題、功能名稱、場景、天氣、動態與音效', go: function () { openSet(inst, who); } };
        if (!on) { lastWho = who; lastView = s.view; return v; }
        css(false);
        var c = CH[k], L = look(k), t = tod();
        // 配色：照「霧」主題重算一次（不受全部角色共用的氣泡顏色影響），再換成通信帖的顏色
        if (inst.THEMES && inst.THEMES.mist && typeof inst.lookTheme === 'function') {
          try { v.t = inst.lookTheme(inst.THEMES.mist, who, undefined, { look: Object.assign({}, s.look, { mine: 'theme', theirs: 'theme' }), theme: 'mist' }); } catch (e) { /* 用原本的 */ }
        }
        var T = v.t = Object.assign({}, v.t);
        T.bg = bgOf(k, L, t); T.text = L.ink; T.muted = L.muted; T.starOp = 0; T.bf = 'none';
        T.bar = L.bar; T.line = L.line; T.chip = rgba(L.dark ? '#000000' : L.ink, L.dark ? 0.28 : 0.06); T.quoteBg = rgba(L.ink, 0.07);
        T.theirs = L.th; T.theirsText = L.thInk; T.theirsBd = '0'; T.theirsSh = 'none'; T.theirsTail = L.th;
        T.mine = L.mine; T.mineText = L.mineInk; T.mineBd = '0'; T.mineSh = 'none'; T.mineTail = L.mine;
        T.sendBg = L.mine; T.sendInk = L.mineInk; T.sendSh = 'none';
        T.fs = 15.5; T.lh = 27;
        var mv = calm() ? ' ts-still' : '';
        var fx = mv ? '' : fxOf(k, sceneOf(k));
        v.cs = Object.assign({}, v.cs, { form: ((v.cs && v.cs.form) || '') + ' ts-on ts-' + k + ' ts-' + c.f + (L.dark ? ' ts-dk' : ' ts-lt') + mv + (nm ? '' : ' ts-plain') + (fx ? ' ts-fx ts-fx-' + FX_MOVE[fx] : '') + (c.rough ? ' ts-rough' : '') + (c.narrow ? ' ts-narrow' : '') + (c.slow ? ' ts-slow' : '') + (c.quick ? ' ts-quick' : ''), dark: L.dark ? 'cs-dark' : '' });
        if (fx) fxSet(fx, c.fxc || L.acc);
        // 自己幫這位角色選的聊天背景照樣優先；全部共用的背景先讓給通信帖
        var wl = typeof inst.wallOf === 'function' ? inst.wallOf(who) : null;
        if (v.wp && (!wl || wl.scope === 'all')) v.wp = Object.assign({}, v.wp, { op: 0, dim: 0 });
        if (nm) {
          v.ph = hans(c.f === 'o' ? '書寫通信內容……' : '提筆寫下欲傳達的話語……');
          if (Array.isArray(v.tools)) v.tools = v.tools.map(function (o) { return o && TOOL[o.n] ? Object.assign({}, o, { n: TOOL[o.n] }) : o; });
          if (v.sh && v.sh.title === '更多') v.sh = Object.assign({}, v.sh, { title: '文具抽屜' });
        }
        // 進來、寄出、收到
        var msgs = Array.isArray(v.msgs) ? v.msgs : [], mine = 0, theirs = 0;
        for (var i = 0; i < msgs.length; i++) { if (msgs[i] && msgs[i].mine) mine++; else if (msgs[i] && msgs[i].theirs) theirs++; }
        var sk = seen[who];
        if (who !== lastWho || lastView !== 'chat') { enter(k); seen[who] = { m: mine, t: theirs }; }
        else if (sk) {
          if (mine > sk.m) { play('brush'); stamp(k); }
          if (theirs > sk.t) play(c.snd);
          sk.m = mine; sk.t = theirs;
        } else seen[who] = { m: mine, t: theirs };
      } catch (e) { /* 維持原本的樣子 */ }
      lastWho = who; lastView = s.view;
      return v;
    };
    try { inst.setState({}); } catch (e) { /* 下一次重畫就會套上 */ }
    // 系統換成夜色：紙面跟著換
    try { new MutationObserver(function () { css(false); bgMemo = {}; refresh(); }).observe(H, { attributes: true, attributeFilter: ['class'] }); } catch (e) { /* 略過 */ }
    // 時辰變了（清晨→白晝…）：每 5 分鐘看一次
    var lastT = tod();
    setInterval(function () { var t = tod(); if (t !== lastT) { lastT = t; refresh(); } }, 300000);
  });

  // 飄落物那一層：只有一張圖、一種動法，用 CSS 變數換
  var fxKey = '', fxEl = null;
  function fxSet(k, c) {
    var m = k + c; if (m === fxKey) return; fxKey = m;
    if (!fxEl) { fxEl = document.createElement('style'); fxEl.id = 'ts-fx'; document.head.appendChild(fxEl); }
    fxEl.textContent = '.cr-room.ts-on.ts-fx{--ts-fx:' + fxUrl(k, c) + '}';
  }

  window.YWTaisho = { keyOf: keyOf, chars: CH, hm: hmT, full: fullT, config: function () { return JSON.parse(JSON.stringify(C)); }, open: function (who) { if (INST) openSet(INST, who || INST.state.who); } };
})();
