/* 角色手機 CHARACTER PHONE · 畫面素材（window.CPArt）
 * 全部原創、全部用程式畫：App 圖示（SVG）、八種手機風格的圖示外形與桌布、相冊裡的「照片」（Canvas 構圖）、
 * 專輯／書／商品的封面。沒有使用任何外部圖片。
 */
(function (root) {
  'use strict';
  var E = root.CPEngine, RNG = E.RNG, hash = E.hash, TAU = Math.PI * 2;

  // ---------- 圖示字形（24×24，線條） ----------
  var G = {
    msg: 'M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2H11l-4 3.5V16h-.5a2 2 0 0 1-2-2z',
    call: 'M7.2 4.2l2.4 3.6-1.5 1.7c1 2.3 2.9 4.2 5.2 5.2l1.7-1.5 3.6 2.4-.8 2.6c-.3.9-1.2 1.4-2.1 1.3C9.5 18.7 5.3 14.5 4.5 8.3c-.1-.9.4-1.8 1.3-2.1z',
    contacts: 'M12 11.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM5.5 19.5c.7-3.3 3.3-5 6.5-5s5.8 1.7 6.5 5',
    photos: 'M4 6.5h16v11H4zM4 15.5l4.2-4 3.3 3 2.5-2.2 6 5M15.6 9.6h.01',
    notes: 'M6 4h9l3.5 3.5V20H6zM14.5 4v4h4M8.8 12h6.4M8.8 15.5h4.4',
    cal: 'M4.5 6.5h15v13h-15zM4.5 10.2h15M8.5 4v4M15.5 4v4M8.3 13.6h.01M12 13.6h.01M15.7 13.6h.01M8.3 16.6h.01M12 16.6h.01',
    music: 'M9 17.5V6.5l9.5-2v11M9 17.5a2.5 2 0 1 1-5 0 2.5 2 0 0 1 5 0zM18.5 15.5a2.5 2 0 1 1-5 0 2.5 2 0 0 1 5 0z',
    web: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM14.8 9.2l-1.6 4-4 1.6 1.6-4z',
    wallet: 'M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3M4 7.5V17a2.5 2.5 0 0 0 2.5 2.5H20V8H6.5A2.5 2.5 0 0 1 4 7.5zM16.2 13.8h.01',
    shop: 'M5.5 8.5h13l-.9 11.5H6.4zM9 8.5V7.2a3 3 0 0 1 6 0v1.3',
    weather: 'M8 6.2V4.6M3.9 8l1.2.9M12.2 7.5l1-1M8 9.2a2.6 2.6 0 0 0-2.5 3.4M9.2 19h7.6a3.4 3.4 0 0 0 .4-6.8 4.6 4.6 0 0 0-8.8 1.3A2.8 2.8 0 0 0 9.2 19z',
    clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2',
    calc: 'M6 3.5h12v17H6zM8.5 6.5h7v3h-7zM9 13h.01M12 13h.01M15 13h.01M9 16.5h.01M12 16.5h.01M15 16.5h.01',
    read: 'M12 6.5c-1.8-1.4-4.3-1.8-7.5-1.5v13c3.2-.3 5.7.1 7.5 1.5 1.8-1.4 4.3-1.8 7.5-1.5V5c-3.2-.3-5.7.1-7.5 1.5zM12 6.5v13',
    usage: 'M5 19.5h14M7.5 19.5v-6M12 19.5V7M16.5 19.5v-9.5',
    settings: 'M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1M15 9.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4zM9 14.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4zM17 19.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z',
    angel: 'M12 6.2c2.2 0 4-.6 4-1.4S14.2 3.4 12 3.4s-4 .6-4 1.4 1.8 1.4 4 1.4zM12 9.5v11M12 12c-2.6-2.6-5.6-3-8-2 .4 3 2.4 5.2 5.6 5.6M12 12c2.6-2.6 5.6-3 8-2-.4 3-2.4 5.2-5.6 5.6',
    mail: 'M4 6.5h16v11H4zM4 7.5l8 6 8-6',
    health: 'M12 19.5s-7-4.2-7-9.3A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.2c0 5.1-7 9.3-7 9.3zM7.5 12.5h2.2l1.2-2.2 1.8 4 1.1-1.8h2.7',
    store: 'M5 5h6v6H5zM13 5h6v6h-6zM5 13h6v6H5zM16 13v6M13 16h6',
    ach: 'M8 4.5h8v5a4 4 0 0 1-8 0zM8 6H5c0 2.5 1.2 4 3.2 4.3M16 6h3c0 2.5-1.2 4-3.2 4.3M12 13.5v3.5M8.5 19.5h7M9.5 17h5',
    folder: 'M4 7h6l1.6 2H20v10H4z',
    // 介面用
    back: 'M15 5l-7 7 7 7', x: 'M6 6l12 12M18 6L6 18', chev: 'M9 5l7 7-7 7', down: 'M6 9l6 6 6-6', plus: 'M12 5v14M5 12h14', search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5l4.5 4.5',
    play: 'M8 5.5v13l10.5-6.5z', pause: 'M8 5.5v13M16 5.5v13', next: 'M6 6l9 6-9 6zM18 6v12', prev: 'M18 6l-9 6 9 6zM6 6v12', heart: 'M12 19.5s-7-4.2-7-9.3A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.2c0 5.1-7 9.3-7 9.3z',
    lock: 'M7 11h10v8.5H7zM9 11V8a3 3 0 0 1 6 0v3', wifi: 'M4 9.5a12 12 0 0 1 16 0M7 13a7.5 7.5 0 0 1 10 0M10 16.3a3 3 0 0 1 4 0M12 19.2h.01', bt: 'M7.5 8l9 8-4.5 4V4l4.5 4-9 8',
    moon: 'M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z', bell: 'M6.5 16.5v-5a5.5 5.5 0 0 1 11 0v5l1.5 2H5zM10 20.5a2 2 0 0 0 4 0', belloff: 'M6.5 16.5v-5a5.5 5.5 0 0 1 8.6-4.5M17.5 12v4.5l1.5 2H9M4 4l16 16',
    sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4', vol: 'M4 10v4h3l5 4V6L7 10zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11',
    bolt: 'M13 3L5.5 13.5H11L10 21l8-11h-5.5z', out: 'M10 5H5v14h14v-5M13 4h7v7M20 4l-9 9', info: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 11v5.5M12 7.8h.01', check: 'M5 12.5l4.5 4.5L19 7.5',
    pin: 'M12 21s-6.5-6-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15 12 21 12 21zM12 12.6a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z', inc: 'M6 15l6-6 6 6', arrin: 'M17 7L7 17M7 9v8h8', arrout: 'M7 17L17 7M9 7h8v8', miss: 'M5 8l7 6 7-6M19 12V8h-4',
    grid: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z', list: 'M8 7h11M8 12h11M8 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01', tag: 'M4 4h8l8 8-8 8-8-8zM8.5 8.5h.01', box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
    alarm: 'M12 20a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM12 9v4l2.5 1.5M5 4L3 6M19 4l2 2', globe: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM3.5 12h17M12 3.5c2.6 2.4 2.6 14.6 0 17M12 3.5c-2.6 2.4-2.6 14.6 0 17', timer: 'M12 21a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM12 13.5V9.5M9.5 3h5', stop: 'M12 21a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM12 13.5l3-3M10 3h4M18 6.5l1.5-1.5',
    star: 'M12 3.8l2.4 5.1 5.6.7-4.1 3.8 1 5.5-4.9-2.7-4.9 2.7 1-5.5L4 9.6l5.6-.7z', rain: 'M8.2 14h8.6a3.4 3.4 0 0 0 .4-6.8 4.6 4.6 0 0 0-8.8 1.3A2.8 2.8 0 0 0 8.2 14zM9 17l-1 2.5M13 17l-1 2.5M17 17l-1 2.5', cloud: 'M8.2 18h8.6a3.4 3.4 0 0 0 .4-6.8 4.6 4.6 0 0 0-8.8 1.3A2.8 2.8 0 0 0 8.2 18z', wind: 'M3 9h10a2.5 2.5 0 1 0-2.5-2.5M3 13h15a2.5 2.5 0 1 1-2.5 2.5M3 17h7',
    eyeoff: 'M4 4l16 16M9.5 6.3A9 9 0 0 1 21 12a9.6 9.6 0 0 1-2.6 3.3M6.3 7.6A9.7 9.7 0 0 0 3 12a9 9 0 0 0 11.6 5.4M10 10a3 3 0 0 0 4 4', book: 'M6 4h11v15.5H7.5A1.5 1.5 0 0 1 6 18zM6 18a1.5 1.5 0 0 1 1.5-1.5H17', flame: 'M12 21c-3.6 0-6-2.4-6-5.6 0-3.4 3-5 3-8.4 2.2 1 3.4 3 3.4 4.8 1-.6 1.6-1.8 1.6-3 2.4 1.6 4 4 4 6.6 0 3.2-2.4 5.6-6 5.6z', foot: 'M8 4.5c1.6 0 2.6 1.6 2.6 4S9.8 13 8.6 13 6 11.4 6 8.6 6.6 4.5 8 4.5zM7 15h2.6l-.2 2.4a1.3 1.3 0 0 1-2.6 0zM16 8.5c1.6 0 2.4 1.9 2 4.3s-1.4 4.2-2.6 4.2-2-1.6-2-4 1-4.5 2.6-4.5z'
  };
  function svg(d, cls) { return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : '') + '><path d="' + (G[d] || d) + '"/></svg>'; }

  // ---------- 八種風格 ----------
  // L／D：App 內的淺色、深色介面；home：桌面文字；shape：圖示外形；font：字體；ic：圖示配色
  var F = {
    sans: '-apple-system, BlinkMacSystemFont, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif',
    serif: '"Noto Serif TC", "Songti TC", "PMingLiU", Georgia, serif',
    round: '"Zen Maru Gothic", "Chiron GoRound TC", "Yuanti TC", "Hiragino Maru Gothic ProN", "Noto Sans TC", sans-serif',
    mono: '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, "Noto Sans TC", monospace',
    hand: '"LXGW WenKai TC", "Klee One", "Hannotate TC", "Kaiti TC", "DFKai-SB", cursive',
    pixel: '"DotGothic16", "Cubic 11", "Zpix", ui-monospace, Menlo, "Noto Sans TC", monospace'
  };
  var TH = {
    jirai: { inks: ['#FFE6F1', '#2B1320', '#F1E4FF'], font: 'round', shape: 'lace', dark: true, acc: '#FF7FB9', acc2: '#B79CFF', home: '#FFE6F1', L: ['#FFF1F6', '#FFFFFF', '#2B1320', '#96607A', 'rgba(255,110,170,.24)'], D: ['#170C13', '#25131D', '#FFE4F0', '#C58EA9', 'rgba(255,143,196,.2)'], walls: ['黑蕾絲', '粉格紋', '紫星夜'], widget: 'bunny', radius: 22 },
    bungei: { inks: ['#3A332A', '#3B2A1A', '#EDE4D0'], font: 'serif', shape: 'paper', dark: false, acc: '#8A6A44', acc2: '#5E7A6A', home: '#3A332A', L: ['#F3ECDD', '#FBF7EC', '#37322A', '#8C8272', 'rgba(90,70,40,.2)'], D: ['#1E1B17', '#2A2620', '#EDE4D0', '#A3978A', 'rgba(237,228,208,.16)'], walls: ['米白紙', '牛皮紙', '夜藍麻布'], widget: 'reading', radius: 6 },
    tech: { inks: ['#CFEFFF', '#D4FFE6', '#FFE0F6'], font: 'mono', shape: 'squircle', dark: true, acc: '#4CC9FF', acc2: '#7CFFB2', home: '#CFEFFF', L: ['#EEF3F8', '#FFFFFF', '#0C1622', '#5A6B7C', 'rgba(20,60,100,.16)'], D: ['#070B14', '#0E1624', '#D8ECFF', '#6F8CA8', 'rgba(76,201,255,.2)'], walls: ['電路藍', '終端綠', '洋紅網格'], widget: 'sysmon', radius: 10 },
    sunny: { inks: ['#5A3B12', '#1F4A66', '#5A2A12'], font: 'round', shape: 'circle', dark: false, acc: '#FF9A3D', acc2: '#3DB7E9', home: '#5A3B12', L: ['#FFF6D8', '#FFFFFF', '#4A3113', '#A07E4E', 'rgba(255,160,60,.24)'], D: ['#2A2110', '#3A2E18', '#FFF0C8', '#C9AE78', 'rgba(255,200,110,.2)'], walls: ['奶油晴天', '藍天白雲', '芒果黃昏'], widget: 'album', radius: 24 },
    cool: { inks: ['#E3E4E6', '#1C1D1F', '#E3E4E6'], font: 'sans', shape: 'square', dark: true, acc: '#B9BDC4', acc2: '#8A8F98', home: '#E3E4E6', L: ['#ECECEC', '#F8F8F8', '#1C1D1F', '#77797E', 'rgba(0,0,0,.14)'], D: ['#131415', '#1E1F21', '#E1E2E4', '#8B8D92', 'rgba(255,255,255,.12)'], walls: ['深灰', '淺灰', '純黑'], widget: 'bare', radius: 4 },
    art: { inks: ['#2E2A26', '#1F2E4A', '#F1E9DC'], font: 'hand', shape: 'blob', dark: false, acc: '#D8553A', acc2: '#2F5FB3', home: '#2E2A26', L: ['#F6F1E8', '#FFFDF8', '#2B2723', '#857A6C', 'rgba(60,40,20,.2)'], D: ['#1B1917', '#282420', '#F1E9DC', '#A8998A', 'rgba(241,233,220,.16)'], walls: ['暖色筆觸', '藍色時期', '夜裡的螢光'], widget: 'swatch', radius: 18 },
    gamer: { inks: ['#E6E0FF', '#DFFFD6', '#FFF0C8'], font: 'pixel', shape: 'pixel', dark: true, acc: '#7CFF6B', acc2: '#FF5FD2', home: '#E6E0FF', L: ['#ECE9FF', '#FFFFFF', '#17143A', '#6A64A0', 'rgba(60,40,160,.2)'], D: ['#0E0F26', '#191A3C', '#E6E0FF', '#8E88C9', 'rgba(140,120,255,.26)'], walls: ['像素夜城', '地城綠', '合成黃昏'], widget: 'quest', radius: 0 },
    biz: { inks: ['#EDE6D6', '#E6E8EC', '#F1E2D0'], font: 'sans', shape: 'rrect', dark: true, acc: '#CDB58A', acc2: '#7FA6D9', home: '#EDE6D6', L: ['#F1F2F4', '#FFFFFF', '#141A24', '#667084', 'rgba(20,30,50,.14)'], D: ['#0C1017', '#151B26', '#E9E4D8', '#8792A6', 'rgba(205,181,138,.18)'], walls: ['深藍金線', '石墨銀', '酒紅'], widget: 'agenda', radius: 12 }
  };
  var IDS = E.ARCH_IDS;

  // ---------- 圖示：外形＋配色都跟著風格 ----------
  var SUNNY_C = ['#FFB02E', '#FF7A59', '#3DB7E9', '#5CCB8F', '#FF8FB0', '#8C7BFF', '#F2C230'];
  var ART_C = ['#D8553A', '#2F5FB3', '#E2A72E', '#3E8E6E', '#B0559C', '#E57F5B', '#4A5568'];
  var GAME_C = ['#7CFF6B', '#FF5FD2', '#5CE1FF', '#FFD84D', '#FF7A59', '#B79CFF'];
  function scallop(n, R, rr) { var d = ''; for (var i = 0; i < n; i++) { var a = TAU * i / n, x = 30 + Math.cos(a) * R, y = 30 + Math.sin(a) * R; d += 'M' + (x + rr).toFixed(1) + ' ' + y.toFixed(1) + 'a' + rr + ' ' + rr + ' 0 1 0 ' + (-2 * rr) + ' 0a' + rr + ' ' + rr + ' 0 1 0 ' + (2 * rr) + ' 0z'; } return d; }
  var LACE = scallop(14, 23.5, 5.6);
  function blob(seed) {
    var r = RNG(seed), n = 7, pts = [], d = '';
    for (var i = 0; i < n; i++) { var a = TAU * i / n + (r() - 0.5) * 0.3, R = 23 + r() * 6; pts.push([30 + Math.cos(a) * R, 30 + Math.sin(a) * R]); }
    for (i = 0; i < n; i++) { var p0 = pts[(i + n - 1) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n]; if (!i) d = 'M' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1); d += 'C' + (p1[0] + (p2[0] - p0[0]) / 5).toFixed(1) + ' ' + (p1[1] + (p2[1] - p0[1]) / 5).toFixed(1) + ' ' + (p2[0] - (p3[0] - p1[0]) / 5).toFixed(1) + ' ' + (p2[1] - (p3[1] - p1[1]) / 5).toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1); }
    return d + 'z';
  }
  var pixCache = {};
  function pixGlyph(id) {   // 把線條圖示點陣化成 15×15 的像素圖
    if (pixCache[id]) return pixCache[id];
    var N = 15, c = document.createElement('canvas'), d = ''; c.width = c.height = N;
    try {
      var x = c.getContext('2d'); x.scale(N / 24, N / 24); x.lineWidth = 2.5; x.lineCap = 'square'; x.lineJoin = 'miter'; x.strokeStyle = '#000'; x.stroke(new Path2D(G[id] || id));
      var px = x.getImageData(0, 0, N, N).data;
      for (var j = 0; j < N; j++) for (var i = 0; i < N; i++) if (px[(j * N + i) * 4 + 3] > 96) d += 'M' + i + ' ' + j + 'h1v1h-1z';
    } catch (e) { d = ''; }
    return (pixCache[id] = d);
  }
  /** 一顆 App 圖示（HTML 字串）。th＝風格 id，app＝App id */
  function icon(app, th, key) {
    var h = hash((key || '') + '|' + app), bg = '', gl = '', sw = 1.7, T = TH[th], c;
    switch (T.shape) {
      case 'lace': c = h % 3 === 0; bg = '<path d="' + LACE + '" fill="' + (c ? '#FF8FC4' : '#1C0F17') + '"/><circle cx="30" cy="30" r="22.5" fill="' + (c ? '#FF8FC4' : '#1C0F17') + '"/><circle cx="30" cy="30" r="19.2" fill="none" stroke="' + (c ? '#2B1320' : '#FF8FC4') + '" stroke-width=".9" stroke-dasharray="1.2 2.4" stroke-linecap="round"/>'; gl = c ? '#2B1320' : '#FFB3D6'; sw = 1.8; break;
      case 'paper': bg = '<rect x="5" y="5" width="50" height="50" rx="5" fill="#FBF6EA" stroke="#5A4A36" stroke-width="1"/><path d="M9.5 9.5h41v41h-41z" fill="none" stroke="#5A4A36" stroke-width=".5" opacity=".45"/><rect x="43.5" y="43" width="7" height="7" rx="1" fill="#B5432F" opacity="' + (h % 4 === 0 ? '.85' : '0') + '"/>'; gl = '#3A332A'; sw = 1.25; break;
      case 'squircle': bg = '<path d="M30 4c18 0 26 8 26 26s-8 26-26 26S4 48 4 30 12 4 30 4z" fill="#0B1422" stroke="#4CC9FF" stroke-width="1.1"/><path d="M10 16v-3.5a2.500 2.500 0 0 1 2.5-2.500H16M44 50h3.5a2.500 2.500 0 0 0 2.5-2.500V44" fill="none" stroke="#7CFFB2" stroke-width="1.1" stroke-linecap="round"/>'; gl = h % 5 === 0 ? '#7CFFB2' : '#8FDcFF'.toUpperCase(); sw = 1.5; break;
      case 'circle': c = SUNNY_C[h % SUNNY_C.length]; bg = '<circle cx="30" cy="30" r="26" fill="' + c + '"/><path d="M11 22a21 21 0 0 1 22-13" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".5"/>'; gl = '#FFFFFF'; sw = 2.3; break;
      case 'square': bg = '<rect x="6" y="6" width="48" height="48" rx="4" fill="#26272A" stroke="rgba(255,255,255,.14)" stroke-width="1"/>'; gl = '#C9CBD0'; sw = 1.2; break;
      case 'blob': c = ART_C[h % ART_C.length]; bg = '<g transform="rotate(' + (h % 40 - 20) + ' 30 30)"><path d="' + blob(h) + '" fill="' + c + '"/><path d="' + blob(h + 7) + '" fill="none" stroke="#2B2723" stroke-width=".9" opacity=".55" transform="translate(1.6 -1.2)"/></g>'; gl = '#FFF9EE'; sw = 1.9; break;
      case 'pixel': c = GAME_C[h % GAME_C.length]; bg = '<path d="M12 4h36v4h4v4h4v36h-4v4h-4v4H12v-4H8v-4H4V12h4V8h4z" fill="#1B1C44"/><path d="M12 4h36v4H12zM48 8h4v4h-4zM52 12h4v36h-4zM8 8h4v4H8zM4 12h4v36H4zM8 48h4v4H8zM12 52h36v4H12zM48 48h4v4h-4z" fill="' + c + '"/>'; gl = c; break;
      default: bg = '<defs><linearGradient id="bz' + (h % 997) + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#232C3D"/><stop offset="1" stop-color="#0E131C"/></linearGradient></defs><rect x="4.500" y="4.500" width="51" height="51" rx="13" fill="url(#bz' + (h % 997) + ')" stroke="rgba(205,181,138,.5)" stroke-width="1"/><path d="M14 5h32" stroke="#E6D3A8" stroke-width="1.2" stroke-linecap="round" opacity=".8"/>'; gl = '#E3CFA2'; sw = 1.35;
    }
    var glyph = T.shape === 'pixel' ? '<svg class="cp-gl px" viewBox="0 0 15 15" shape-rendering="crispEdges" aria-hidden="true"><path d="' + pixGlyph(app) + '" fill="' + gl + '"/></svg>'
      : '<svg class="cp-gl" viewBox="0 0 24 24" aria-hidden="true"' + (T.shape === 'blob' ? ' style="transform:rotate(' + (h % 14 - 7) + 'deg)"' : '') + '><path d="' + (G[app] || G.folder) + '" fill="none" stroke="' + gl + '" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    return '<span class="cp-ic sh-' + T.shape + '"><svg class="cp-icbg" viewBox="0 0 60 60" aria-hidden="true">' + bg + '</svg>' + glyph + '</span>';
  }

  // ---------- Canvas 小工具 ----------
  function cv(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function hsl(h, s, l, a) { return 'hsl' + (a == null ? '' : 'a') + '(' + Math.round(((h % 360) + 360) % 360) + ',' + s + '%,' + l + '%' + (a == null ? '' : ',' + a) + ')'; }
  function lin(x, x0, y0, x1, y1, stops) { var g = x.createLinearGradient(x0, y0, x1, y1); stops.forEach(function (s, i) { g.addColorStop(Array.isArray(s) ? s[0] : i / (stops.length - 1), Array.isArray(s) ? s[1] : s); }); return g; }
  function rad(x, cx, cy, r0, r1, stops) { var g = x.createRadialGradient(cx, cy, r0, cx, cy, r1); stops.forEach(function (s, i) { g.addColorStop(i / (stops.length - 1), s); }); return g; }
  function circ(x, cx, cy, r, fill) { x.beginPath(); x.arc(cx, cy, Math.max(0, r), 0, TAU); if (fill) { x.fillStyle = fill; x.fill(); } }
  function rr(x, X, Y, W, H, R, fill) { x.beginPath(); if (x.roundRect) x.roundRect(X, Y, W, H, R); else x.rect(X, Y, W, H); if (fill) { x.fillStyle = fill; x.fill(); } }
  function grain(x, w, h, r, amt) { var n = Math.round(w * h / 90); for (var i = 0; i < n; i++) { x.fillStyle = r() < 0.5 ? 'rgba(255,255,255,' + amt + ')' : 'rgba(0,0,0,' + amt + ')'; x.fillRect(r() * w, r() * h, 1.2, 1.2); } }
  function vignette(x, w, h, a) { x.fillStyle = rad(x, w / 2, h / 2, Math.min(w, h) * 0.3, Math.max(w, h) * 0.75, ['rgba(0,0,0,0)', 'rgba(0,0,0,' + a + ')']); x.fillRect(0, 0, w, h); }
  function heart(x, cx, cy, s, fill) { x.beginPath(); x.moveTo(cx, cy + s * 0.9); x.bezierCurveTo(cx - s * 1.5, cy - s * 0.2, cx - s * 0.7, cy - s * 1.2, cx, cy - s * 0.35); x.bezierCurveTo(cx + s * 0.7, cy - s * 1.2, cx + s * 1.5, cy - s * 0.2, cx, cy + s * 0.9); x.fillStyle = fill; x.fill(); }
  function stroke(x, r, w, h, col, width, len) {   // 一筆顏料
    var px = r() * w, py = r() * h, a = r() * TAU; x.strokeStyle = col; x.lineCap = 'round';
    for (var k = 0; k < 5; k++) { x.globalAlpha = 0.16 + r() * 0.2; x.lineWidth = width * (0.5 + r() * 0.7); x.beginPath(); x.moveTo(px + (r() - 0.5) * 8, py + (r() - 0.5) * 8); var a2 = a + (r() - 0.5) * 0.9; x.quadraticCurveTo(px + Math.cos(a) * len * 0.5 + (r() - 0.5) * 30, py + Math.sin(a) * len * 0.5 + (r() - 0.5) * 30, px + Math.cos(a2) * len, py + Math.sin(a2) * len); x.stroke(); }
    x.globalAlpha = 1;
  }
  function bunnyPath(x, cx, cy, s) {   // 兔子剪影（頭＋兩隻耳朵）
    x.beginPath(); x.ellipse(cx - s * 0.42, cy - s * 1.25, s * 0.26, s * 0.78, -0.16, 0, TAU); x.ellipse(cx + s * 0.42, cy - s * 1.25, s * 0.26, s * 0.78, 0.16, 0, TAU); x.ellipse(cx, cy, s * 0.92, s * 0.8, 0, 0, TAU);
  }

  // ---------- 桌布（每種風格三張） ----------
  var wallCache = {};
  function paintWall(x, th, v, w, h) {
    var r = RNG('wall|' + th + '|' + v), i, k, u = w / 374;
    if (th === 'jirai') {
      var base = v === 1 ? '#FFD3E6' : v === 2 ? '#1A1030' : '#110810', ink = v === 1 ? '#1E0F18' : '#FF8FC4';
      x.fillStyle = base; x.fillRect(0, 0, w, h);
      if (v === 1) { x.fillStyle = 'rgba(255,255,255,.55)'; for (i = 0; i < w; i += 34 * u) x.fillRect(i, 0, 17 * u, h); for (i = 0; i < h; i += 34 * u) x.fillRect(0, i, w, 17 * u); }
      else { x.strokeStyle = v === 2 ? 'rgba(183,156,255,.09)' : 'rgba(255,143,196,.07)'; x.lineWidth = 14 * u; for (i = -h; i < w; i += 46 * u) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h, h); x.stroke(); } }
      x.fillStyle = v === 1 ? 'rgba(30,15,24,.16)' : v === 2 ? 'rgba(183,156,255,.2)' : 'rgba(255,143,196,.16)'; bunnyPath(x, w * 0.74, h * 0.74, 96 * u); x.fill();
      for (k = 0; k < 2; k++) {   // 上下兩條蕾絲：半透明的底＋扇形邊，狀態列的字壓在上面還看得清楚
        var yy = k ? h - 22 * u : 22 * u, lr = 11 * u;
        x.fillStyle = v === 1 ? 'rgba(30,15,24,.13)' : 'rgba(255,143,196,.2)'; x.beginPath(); x.rect(0, k ? yy : 0, w, k ? h - yy : yy);
        for (i = 0; i <= w + lr; i += lr * 2) { x.moveTo(i + lr, yy); x.arc(i, yy, lr, 0, TAU); } x.fill();
        x.strokeStyle = ink; x.lineWidth = 1.4 * u; x.beginPath();
        for (i = 0; i <= w + lr; i += lr * 2) { if (k) { x.moveTo(i - lr, yy); x.arc(i, yy, lr, Math.PI, TAU); } else { x.moveTo(i + lr, yy); x.arc(i, yy, lr, 0, Math.PI); } } x.stroke();
        for (i = 0; i <= w + lr; i += lr * 2) circ(x, i, k ? yy - 3 * u : yy + 3 * u, 2.2 * u, ink);
      }
      for (i = 0; i < 16; i++) { var hx = r() * w, hy = 70 * u + r() * (h - 150 * u), hs = (5 + r() * 9) * u; if (r() < 0.6) heart(x, hx, hy, hs, v === 2 ? 'rgba(255,143,196,.5)' : (v === 1 ? 'rgba(30,15,24,.55)' : 'rgba(255,143,196,.6)')); else { x.strokeStyle = v === 1 ? 'rgba(30,15,24,.5)' : 'rgba(255,255,255,.5)'; x.lineWidth = 1.6 * u; x.beginPath(); x.moveTo(hx - hs, hy); x.lineTo(hx + hs, hy); x.moveTo(hx, hy - hs * 1.3); x.lineTo(hx, hy + hs * 1.3); x.stroke(); } }
    } else if (th === 'bungei') {
      var p = [['#F1E9D8', '#3A332A', '#B5432F'], ['#C9A979', '#FFF8EA', '#7A3B22'], ['#1D2536', '#E9E0CC', '#D9B36C']][v];
      x.fillStyle = p[0]; x.fillRect(0, 0, w, h);
      for (i = 0; i < 900; i++) { x.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,.1)' : 'rgba(60,40,20,.06)'; x.lineWidth = 0.7; var fx = r() * w, fy = r() * h, fa = r() * TAU; x.beginPath(); x.moveTo(fx, fy); x.lineTo(fx + Math.cos(fa) * 9 * u, fy + Math.sin(fa) * 9 * u); x.stroke(); }
      x.strokeStyle = p[1]; x.globalAlpha = 0.1; x.lineWidth = 1; for (i = 46 * u; i < w; i += 46 * u) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } x.globalAlpha = 1;
      for (k = 0; k < 3; k++) { x.fillStyle = p[1]; x.globalAlpha = 0.07 + k * 0.05; x.beginPath(); x.moveTo(0, h); var my = h * (0.8 + k * 0.06); x.lineTo(0, my); for (i = 0; i <= 8; i++) x.lineTo(w * i / 8, my - Math.sin(i * 1.3 + k * 2 + v) * 34 * u - (i % 3 === k ? 40 * u : 0)); x.lineTo(w, h); x.fill(); } x.globalAlpha = 1;
      x.strokeStyle = p[1]; x.lineWidth = 1.4 * u; x.lineCap = 'round'; var bx = w * 0.72, by = h * 0.62; x.beginPath(); x.moveTo(bx, by); x.bezierCurveTo(bx - 20 * u, by - 90 * u, bx + 30 * u, by - 150 * u, bx - 6 * u, by - 250 * u); x.stroke();
      for (i = 0; i < 9; i++) { var tt = i / 9, lx = bx + Math.sin(tt * 4) * 14 * u - 8 * u * tt, ly = by - 20 * u - tt * 220 * u, side = i % 2 ? 1 : -1; x.beginPath(); x.ellipse(lx + side * 13 * u, ly - 6 * u, 13 * u, 5 * u, side * -0.6, 0, TAU); x.globalAlpha = 0.75; x.stroke(); if (i > 5) circ(x, lx + side * 4 * u, ly - 16 * u, 4.5 * u, p[2]); x.globalAlpha = 1; }
      if (v === 2) circ(x, w * 0.24, h * 0.2, 30 * u, 'rgba(233,224,204,.85)');
      rr(x, w * 0.1, h * 0.86, 30 * u, 30 * u, 3 * u, p[2]); x.globalAlpha = 1;
    } else if (th === 'tech') {
      var tc = ['#4CC9FF', '#7CFFB2', '#FF5FD2'][v];
      x.fillStyle = lin(x, 0, 0, 0, h, ['#05080F', '#0A1220', '#060A12']); x.fillRect(0, 0, w, h);
      x.fillStyle = 'rgba(255,255,255,.07)'; for (i = 0; i < w; i += 22 * u) for (k = 0; k < h; k += 22 * u) x.fillRect(i, k, 1.3, 1.3);
      x.strokeStyle = tc; x.lineWidth = 1.2 * u; for (i = 0; i < 16; i++) { var cx0 = Math.round(r() * 17) * 22 * u, cy0 = Math.round(r() * 34) * 22 * u, L1 = Math.round(1 + r() * 5) * 22 * u, L2 = Math.round(1 + r() * 4) * 22 * u * (r() < 0.5 ? 1 : -1); x.globalAlpha = 0.16 + r() * 0.3; x.beginPath(); x.moveTo(cx0, cy0); x.lineTo(cx0 + L1, cy0); x.lineTo(cx0 + L1, cy0 + L2); x.stroke(); circ(x, cx0, cy0, 2.6 * u, tc); x.beginPath(); x.arc(cx0 + L1, cy0 + L2, 3.4 * u, 0, TAU); x.stroke(); } x.globalAlpha = 1;
      x.fillStyle = rad(x, w / 2, h * 0.86, 10, w * 0.8, [tc + '55', tc + '00']); x.fillRect(0, h * 0.4, w, h * 0.6);
      x.strokeStyle = tc; x.lineWidth = 1.5 * u; for (k = 0; k < 3; k++) { x.globalAlpha = 0.5 - k * 0.14; x.beginPath(); x.arc(w / 2, h * 0.9, (120 + k * 46) * u, Math.PI * 1.12, Math.PI * 1.88); x.stroke(); } x.globalAlpha = 1;
    } else if (th === 'sunny') {
      var sp = [['#FFF4CC', '#FFE089', '#FFB02E', '#8FD694', '#FFFFFF'], ['#BFE8FF', '#E9F7FF', '#FFD84D', '#7FD3A0', '#FFFFFF'], ['#FFC9A3', '#FFE2B8', '#FF7A59', '#F2A65A', '#FFF3DC']][v];
      x.fillStyle = lin(x, 0, 0, 0, h, [sp[0], sp[1]]); x.fillRect(0, 0, w, h);
      circ(x, w * 0.76, h * 0.2, 86 * u, rad(x, w * 0.76, h * 0.2, 10, 86 * u, [sp[2], sp[2] + 'CC'])); x.strokeStyle = sp[2]; x.lineWidth = 5 * u; x.lineCap = 'round'; for (i = 0; i < 12; i++) { var sa = TAU * i / 12; x.globalAlpha = 0.5; x.beginPath(); x.moveTo(w * 0.76 + Math.cos(sa) * 100 * u, h * 0.2 + Math.sin(sa) * 100 * u); x.lineTo(w * 0.76 + Math.cos(sa) * 118 * u, h * 0.2 + Math.sin(sa) * 118 * u); x.stroke(); } x.globalAlpha = 1;
      for (i = 0; i < 4; i++) { var ccx = r() * w, ccy = h * (0.1 + r() * 0.36), cs = (26 + r() * 22) * u; x.fillStyle = sp[4]; x.globalAlpha = 0.86; x.beginPath(); x.ellipse(ccx, ccy, cs * 1.8, cs * 0.62, 0, 0, TAU); x.fill(); circ(x, ccx - cs * 0.6, ccy - cs * 0.3, cs * 0.7, sp[4]); circ(x, ccx + cs * 0.4, ccy - cs * 0.5, cs * 0.86, sp[4]); } x.globalAlpha = 1;
      for (k = 0; k < 3; k++) { x.fillStyle = k === 1 ? sp[2] : sp[3]; x.globalAlpha = k === 1 ? 0.55 : 0.92; x.beginPath(); x.moveTo(0, h); x.lineTo(0, h * (0.78 + k * 0.06)); x.quadraticCurveTo(w * (0.25 + k * 0.2), h * (0.64 + k * 0.08), w * 0.6, h * (0.8 + k * 0.05)); x.quadraticCurveTo(w * 0.85, h * (0.86 + k * 0.03), w, h * (0.74 + k * 0.07)); x.lineTo(w, h); x.fill(); } x.globalAlpha = 1;
      for (i = 0; i < 30; i++) circ(x, r() * w, r() * h * 0.7, (2 + r() * 3) * u, ['#FF8FB0', '#3DB7E9', '#FFFFFF', sp[2]][i % 4]);
    } else if (th === 'cool') {
      var cp = [['#232427', '#111213'], ['#D9DADC', '#B9BBBF'], ['#050505', '#0C0C0D']][v];
      x.fillStyle = lin(x, 0, 0, 0, h, cp); x.fillRect(0, 0, w, h);
      x.strokeStyle = v === 1 ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.28)'; x.lineWidth = 1; x.beginPath(); x.moveTo(w * 0.12, h * 0.66); x.lineTo(w * 0.88, h * 0.66); x.stroke();
      grain(x, w, h, r, 0.03);
    } else if (th === 'art') {
      var ap = [['#F4EDE0', ['#D8553A', '#E2A72E', '#2F5FB3', '#3E8E6E', '#E8C7B0']], ['#E8EEF4', ['#1F3F7A', '#2F5FB3', '#7FA6D9', '#C9D8EA', '#D8553A']], ['#141218', ['#FF5FD2', '#5CE1FF', '#FFD84D', '#7CFF6B', '#B79CFF']]][v];
      x.fillStyle = ap[0]; x.fillRect(0, 0, w, h);
      for (i = 0; i < 2600; i++) { x.fillStyle = v === 2 ? 'rgba(255,255,255,.03)' : 'rgba(80,60,40,.05)'; x.fillRect(r() * w, r() * h, 1 + r() * 2, 1); }
      for (i = 0; i < 15; i++) stroke(x, r, w, h, ap[1][i % ap[1].length], (26 + r() * 42) * u, (120 + r() * 240) * u);
      for (i = 0; i < 46; i++) circ(x, r() * w, r() * h, (0.8 + r() * 4) * u, ap[1][Math.floor(r() * 5)]);
      x.strokeStyle = v === 2 ? '#F1E9DC' : '#2B2723'; x.lineWidth = 1.6 * u; x.globalAlpha = 0.7; x.beginPath(); var sx0 = w * 0.62, sy0 = h * 0.93; x.moveTo(sx0, sy0); for (i = 1; i < 16; i++) x.lineTo(sx0 + i * 6 * u, sy0 + Math.sin(i * 1.9) * 7 * u - (i === 5 ? 14 * u : 0)); x.stroke(); x.globalAlpha = 1;
    } else if (th === 'gamer') {
      var s = Math.max(3, Math.round(4 * u)), gw = Math.ceil(w / s), gh = Math.ceil(h / s), gp = [['#0E0F26', '#1B1C44', '#2A2C66', '#FFE9A8', '#7CFF6B', '#FF5FD2'], ['#07130C', '#0F2A18', '#1C4A2A', '#C8FFB0', '#7CFF6B', '#FFD84D'], ['#2A0F3A', '#6A1F5E', '#C9457A', '#FFD84D', '#5CE1FF', '#FF5FD2']][v];
      function px(i, j, c, ww, hh) { x.fillStyle = c; x.fillRect(i * s, j * s, (ww || 1) * s, (hh || 1) * s); }
      for (k = 0; k < gh; k++) px(0, k, k < gh * 0.34 ? gp[0] : k < gh * 0.6 ? gp[1] : gp[2], gw, 1);
      for (i = 0; i < 70; i++) px(Math.floor(r() * gw), Math.floor(r() * gh * 0.55), r() < 0.2 ? gp[5] : '#FFFFFF');
      var mx = Math.floor(gw * 0.68), my2 = Math.floor(gh * 0.14); for (k = -6; k <= 6; k++) for (i = -6; i <= 6; i++) if (i * i + k * k <= 38) px(mx + i, my2 + k, (i + 3) * (i + 3) + (k + 2) * (k + 2) < 9 ? gp[0] : gp[3]);
      var col = 0; while (col < gw) { var bw = 5 + Math.floor(r() * 7), bh = Math.floor(gh * (0.1 + r() * 0.22)), top = Math.floor(gh * 0.86) - bh; px(col, top, '#06060F', bw, bh + 2); for (k = top + 2; k < top + bh - 1; k += 3) for (i = col + 1; i < col + bw - 1; i += 2) if (r() < 0.42) px(i, k, r() < 0.7 ? gp[3] : gp[4]); col += bw + (r() < 0.3 ? 1 : 0); }
      px(0, Math.floor(gh * 0.86), '#06060F', gw, gh); for (i = 0; i < gw; i += 2) px(i, Math.floor(gh * 0.86), gp[4]);
    } else {
      var bp = [['#0A1220', '#131D30', '#CDB58A'], ['#17191D', '#24272D', '#C9CED6'], ['#1E0A10', '#34121C', '#D9B38C']][v];
      x.fillStyle = lin(x, 0, 0, w * 0.4, h, [bp[1], bp[0]]); x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(255,255,255,.035)'; x.lineWidth = 1; for (i = -h; i < w; i += 9 * u) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h * 0.5, h); x.stroke(); }
      for (i = 0; i < 13; i++) { var bw2 = (14 + r() * 26) * u, bh2 = h * (0.08 + r() * 0.3); x.fillStyle = 'rgba(255,255,255,' + (0.02 + r() * 0.035) + ')'; x.fillRect(i * w / 13, h - bh2, bw2, bh2); }
      x.strokeStyle = bp[2]; x.lineWidth = 1.1 * u; x.globalAlpha = 0.8; x.beginPath(); x.arc(w * 1.1, h * 0.2, w * 0.86, Math.PI * 0.62, Math.PI * 1.12); x.stroke(); x.globalAlpha = 0.35; x.beginPath(); x.arc(w * 1.1, h * 0.2, w * 0.94, Math.PI * 0.62, Math.PI * 1.12); x.stroke(); x.globalAlpha = 1;
      vignette(x, w, h, 0.4);
    }
  }
  function wall(th, v, w, h) {
    var k = th + v + 'x' + w; if (wallCache[k]) return wallCache[k];
    var c = cv(w, h), x = c.getContext('2d'); paintWall(x, th, v, w, h);
    return (wallCache[k] = c.toDataURL(th === 'gamer' ? 'image/png' : 'image/jpeg', 0.86));
  }

  // ---------- 相冊：程序化的「照片」 ----------
  var GRADE = { jirai: ['#FF8FC4', 0.16, 0.42], bungei: ['#C9A26A', 0.18, 0.26], tech: ['#2E9BD6', 0.14, 0.34], sunny: ['#FFD25A', 0.12, 0.12], cool: ['#808080', 0, 0.36], art: ['#D8553A', 0.08, 0.3], gamer: ['#6A4CFF', 0.16, 0.4], biz: ['#5E7BA8', 0.12, 0.34] };
  function paintPhoto(x, p, arch, S) {
    var r = RNG(p.sd), u = S / 300, H = p.hue, i, k, night = p.night;
    switch (p.kind) {
      case 'cafe': case 'dessert': case 'food': {
        var tb = r() < 0.5, tc = tb ? hsl(28 + r() * 10, 30, night ? 22 : 34) : hsl(H, 16, night ? 26 : 86);
        x.fillStyle = tc; x.fillRect(0, 0, S, S);
        if (tb) { x.strokeStyle = 'rgba(0,0,0,.12)'; for (i = 0; i < 26; i++) { x.lineWidth = 0.6 + r() * 1.6; x.beginPath(); var gy = r() * S; x.moveTo(0, gy); x.bezierCurveTo(S * 0.3, gy + (r() - 0.5) * 16, S * 0.7, gy + (r() - 0.5) * 16, S, gy + (r() - 0.5) * 10); x.stroke(); } }
        else { x.strokeStyle = 'rgba(120,120,140,.14)'; x.lineWidth = 1; for (i = 0; i < 7; i++) { x.beginPath(); x.moveTo(r() * S, 0); x.bezierCurveTo(r() * S, S * 0.3, r() * S, S * 0.6, r() * S, S); x.stroke(); } }
        var cx = S * (0.42 + r() * 0.16), cy = S * (0.46 + r() * 0.12);
        x.fillStyle = 'rgba(0,0,0,.22)'; x.beginPath(); x.ellipse(cx + 10 * u, cy + 12 * u, 92 * u, 88 * u, 0, 0, TAU); x.fill();
        if (p.kind === 'cafe') {
          circ(x, cx, cy, 86 * u, '#F4F0EA'); circ(x, cx, cy, 70 * u, '#E6E0D6'); circ(x, cx, cy, 54 * u, '#FBF8F2'); circ(x, cx, cy, 46 * u, rad(x, cx - 8 * u, cy - 8 * u, 4, 46 * u, [hsl(26, 50, 46), hsl(22, 56, 24)]));
          x.fillStyle = 'rgba(255,245,230,.9)'; for (i = 0; i < 4; i++) { x.beginPath(); x.ellipse(cx, cy - 18 * u + i * 11 * u, (18 - i * 3) * u, 6 * u, 0, 0, TAU); x.fill(); } x.fillRect(cx - 1.2 * u, cy - 22 * u, 2.4 * u, 46 * u);
          x.strokeStyle = '#FBF8F2'; x.lineWidth = 9 * u; x.beginPath(); x.arc(cx + 58 * u, cy, 16 * u, -1.2, 1.2); x.stroke();
          x.strokeStyle = '#C9C4BC'; x.lineWidth = 4 * u; x.lineCap = 'round'; x.beginPath(); x.moveTo(cx - 70 * u, cy + 62 * u); x.lineTo(cx - 28 * u, cy + 74 * u); x.stroke();
        } else if (p.kind === 'dessert') {
          circ(x, cx, cy, 88 * u, '#FFFDF8'); circ(x, cx, cy, 68 * u, '#F5EFE6'); var dc = hsl(arch === 'jirai' ? 340 : H, 62, 78);
          circ(x, cx, cy, 44 * u, dc); circ(x, cx, cy, 36 * u, '#FFF7EC'); for (i = 0; i < 7; i++) { var da = TAU * i / 7; circ(x, cx + Math.cos(da) * 24 * u, cy + Math.sin(da) * 24 * u, 8 * u, hsl(350, 70, 52)); circ(x, cx + Math.cos(da) * 24 * u - 2 * u, cy + Math.sin(da) * 24 * u - 2 * u, 2 * u, 'rgba(255,255,255,.7)'); } circ(x, cx, cy, 9 * u, '#FFFFFF');
          x.strokeStyle = '#D8D2C8'; x.lineWidth = 3 * u; x.lineCap = 'round'; for (i = -1; i <= 1; i++) { x.beginPath(); x.moveTo(cx + 96 * u + i * 5 * u, cy - 30 * u); x.lineTo(cx + 96 * u + i * 5 * u, cy - 4 * u); x.stroke(); } x.beginPath(); x.moveTo(cx + 96 * u, cy - 4 * u); x.lineTo(cx + 96 * u, cy + 64 * u); x.stroke();
        } else {
          circ(x, cx, cy, 90 * u, hsl(H, 12, 22)); circ(x, cx, cy, 78 * u, hsl(30, 60, 52)); x.strokeStyle = hsl(44, 70, 78); x.lineWidth = 3 * u; for (i = 0; i < 16; i++) { x.beginPath(); x.arc(cx + (r() - 0.5) * 40 * u, cy + (r() - 0.5) * 40 * u, (18 + r() * 34) * u, r() * TAU, r() * TAU + 1.6); x.stroke(); }
          x.fillStyle = '#FFFFFF'; x.beginPath(); x.ellipse(cx - 30 * u, cy - 24 * u, 22 * u, 17 * u, 0.3, 0, TAU); x.fill(); circ(x, cx - 30 * u, cy - 24 * u, 9 * u, '#F2B632'); for (i = 0; i < 9; i++) circ(x, cx + (r() - 0.2) * 60 * u, cy + (r() - 0.2) * 56 * u, 4 * u, hsl(110, 46, 40));
          x.strokeStyle = '#3A2A1E'; x.lineWidth = 5 * u; x.lineCap = 'round'; x.beginPath(); x.moveTo(cx + 40 * u, cy - 110 * u); x.lineTo(cx + 96 * u, cy + 40 * u); x.moveTo(cx + 54 * u, cy - 112 * u); x.lineTo(cx + 106 * u, cy + 34 * u); x.stroke();
        }
        x.fillStyle = lin(x, 0, 0, S, S, [[0, 'rgba(255,240,200,0)'], [0.42, 'rgba(255,240,200,0)'], [0.5, night ? 'rgba(255,190,110,.2)' : 'rgba(255,246,220,.34)'], [0.66, 'rgba(255,240,200,0)'], [1, 'rgba(255,240,200,0)']]); x.fillRect(0, 0, S, S);
        break;
      }
      case 'place': {
        x.fillStyle = hsl(28, 30, night ? 12 : 20); x.fillRect(0, 0, S, S);
        for (k = 0; k < 4; k++) { var sy = S * (0.08 + k * 0.23), sx = 0; x.fillStyle = hsl(28, 34, 14); x.fillRect(0, sy + 56 * u, S, 7 * u); while (sx < S) { var bw = (7 + r() * 13) * u, bh = (34 + r() * 20) * u; x.fillStyle = hsl(H + r() * 140, 30 + r() * 30, 30 + r() * 34); x.fillRect(sx, sy + 56 * u - bh, bw - 1.2 * u, bh); if (r() < 0.3) { x.fillStyle = 'rgba(255,255,255,.4)'; x.fillRect(sx + bw * 0.3, sy + 56 * u - bh + 6 * u, bw * 0.3, 2 * u); } sx += bw; } }
        x.fillStyle = rad(x, S * 0.5, S * 0.2, 4, S * 0.66, ['rgba(255,214,140,.62)', 'rgba(255,190,110,0)']); x.fillRect(0, 0, S, S); x.fillStyle = '#1A1210'; x.fillRect(S * 0.5 - 1 * u, 0, 2 * u, S * 0.14); circ(x, S * 0.5, S * 0.17, 12 * u, '#FFE6A8');
        break;
      }
      case 'sky': case 'sea': case 'street': case 'rain': {
        var dusk = !night && r() < 0.4, top = night ? hsl(232, 46, 12) : dusk ? hsl(268, 40, 52) : hsl(206, 70, 62), bot = night ? hsl(262, 40, 26) : dusk ? hsl(22, 90, 70) : hsl(196, 80, 86);
        if (p.kind === 'rain') { top = hsl(220, 22, 14); bot = hsl(220, 20, 28); }
        x.fillStyle = lin(x, 0, 0, 0, S, [top, bot]); x.fillRect(0, 0, S, S);
        if (night && p.kind !== 'rain') { for (i = 0; i < 60; i++) circ(x, r() * S, r() * S * 0.6, r() * 1.2 * u + 0.3, 'rgba(255,255,255,' + (0.3 + r() * 0.6) + ')'); circ(x, S * (0.2 + r() * 0.6), S * 0.2, 16 * u, '#FFF4D6'); }
        else if (p.kind !== 'rain') { circ(x, S * (0.2 + r() * 0.6), S * (dusk ? 0.56 : 0.2), (dusk ? 30 : 20) * u, dusk ? '#FFE0A0' : '#FFFBE6'); for (i = 0; i < 4; i++) { var ccx = r() * S, ccy = S * (0.1 + r() * 0.36), cs = (16 + r() * 18) * u; x.fillStyle = dusk ? 'rgba(255,214,190,.8)' : 'rgba(255,255,255,.88)'; x.beginPath(); x.ellipse(ccx, ccy, cs * 2, cs * 0.6, 0, 0, TAU); x.fill(); circ(x, ccx - cs * 0.6, ccy - cs * 0.3, cs * 0.7, x.fillStyle); circ(x, ccx + cs * 0.5, ccy - cs * 0.45, cs * 0.85, x.fillStyle); } }
        if (p.kind === 'sea') {
          x.fillStyle = lin(x, 0, S * 0.56, 0, S, [hsl(200, 60, night ? 20 : 46), hsl(190, 60, night ? 14 : 62)]); x.fillRect(0, S * 0.56, S, S); x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 1.4 * u; x.lineCap = 'round'; for (i = 0; i < 40; i++) { var wy = S * (0.58 + r() * 0.3), wx = r() * S; x.beginPath(); x.moveTo(wx, wy); x.lineTo(wx + (8 + r() * 26) * u, wy); x.stroke(); }
          x.fillStyle = hsl(40, 50, night ? 30 : 80); x.beginPath(); x.moveTo(0, S); x.lineTo(0, S * 0.86); x.quadraticCurveTo(S * 0.5, S * 0.78, S, S * 0.92); x.lineTo(S, S); x.fill();
        } else if (p.kind === 'sky') {
          var sx2 = 0; x.fillStyle = night ? '#07080F' : dusk ? '#2A1B2E' : '#3C4A5A'; while (sx2 < S) { var w2 = (16 + r() * 34) * u, h2 = S * (0.08 + r() * 0.2); x.fillRect(sx2, S - h2, w2, h2); if (night || dusk) { var keep = x.fillStyle; for (k = S - h2 + 6 * u; k < S - 4 * u; k += 9 * u) for (i = sx2 + 4 * u; i < sx2 + w2 - 5 * u; i += 8 * u) if (r() < 0.3) { x.fillStyle = 'rgba(255,220,140,.9)'; x.fillRect(i, k, 3 * u, 4 * u); } x.fillStyle = keep; } sx2 += w2; }
          x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 1 * u; for (k = 0; k < 2; k++) { x.beginPath(); x.moveTo(0, S * (0.58 + k * 0.04)); x.quadraticCurveTo(S * 0.5, S * (0.68 + k * 0.04), S, S * (0.56 + k * 0.05)); x.stroke(); }
        } else {
          var vx = S * (0.4 + r() * 0.2), vy = S * 0.52; x.fillStyle = night || p.kind === 'rain' ? '#15161C' : '#8A8F98'; x.beginPath(); x.moveTo(vx, vy); x.lineTo(-S * 0.3, S); x.lineTo(S * 1.3, S); x.fill();
          for (k = 0; k < 2; k++) for (i = 0; i < 4; i++) { var t0 = i / 4, t1 = (i + 0.86) / 4, sd = k ? 1 : -1, x0 = vx + sd * (20 + t0 * 190) * u, x1 = vx + sd * (20 + t1 * 190) * u, bh0 = (30 + t0 * 190) * u, bh1 = (30 + t1 * 190) * u; x.fillStyle = hsl(H + i * 30, 14, (night || p.kind === 'rain' ? 12 : 44) + i * 4); x.beginPath(); x.moveTo(x0, vy + t0 * 20 * u); x.lineTo(x0, vy - bh0 * 0.7); x.lineTo(x1, vy - bh1 * 0.8); x.lineTo(x1, vy + t1 * 60 * u); x.fill(); if (night || p.kind === 'rain') for (var q = 0; q < 5; q++) circ(x, x0 + (x1 - x0) * r(), vy - bh0 * 0.6 * r(), 2.4 * u, r() < 0.5 ? 'rgba(255,214,130,.9)' : hsl(H + 180, 80, 70)); }
          x.fillStyle = 'rgba(255,255,255,.6)'; for (i = 0; i < 6; i++) { var cy2 = S * (0.6 + i * 0.07), cw = (10 + i * 16) * u; x.fillRect(vx - cw / 2, cy2, cw, (2 + i * 1.6) * u); }
          if (p.kind === 'rain') { for (i = 0; i < 26; i++) { var bx = r() * S, by = S * (0.3 + r() * 0.36), br = (6 + r() * 16) * u; circ(x, bx, by, br, hsl(r() < 0.5 ? 40 : H + r() * 200, 90, 66, 0.26)); x.fillStyle = hsl(40, 90, 70, 0.1); x.fillRect(bx - br * 0.4, S * 0.66, br * 0.8, S * 0.34); } x.strokeStyle = 'rgba(220,230,255,.34)'; x.lineWidth = 1; for (i = 0; i < 120; i++) { var rx = r() * S, ry = r() * S; x.beginPath(); x.moveTo(rx, ry); x.lineTo(rx - 5 * u, ry + 18 * u); x.stroke(); } }
        }
        break;
      }
      case 'plant': {
        x.fillStyle = hsl(H, 14, night ? 24 : 88); x.fillRect(0, 0, S, S); x.fillStyle = night ? hsl(230, 40, 20) : hsl(200, 70, 84); rr(x, S * 0.1, S * 0.06, S * 0.5, S * 0.56, 4 * u, x.fillStyle); x.strokeStyle = '#FFFFFF'; x.lineWidth = 6 * u; x.strokeRect(S * 0.1, S * 0.06, S * 0.5, S * 0.56); x.beginPath(); x.moveTo(S * 0.35, S * 0.06); x.lineTo(S * 0.35, S * 0.62); x.stroke();
        x.fillStyle = hsl(28, 30, night ? 20 : 46); x.fillRect(0, S * 0.76, S, S * 0.24); var px0 = S * 0.66, py0 = S * 0.76; x.fillStyle = hsl(16, 50, 48); x.beginPath(); x.moveTo(px0 - 32 * u, py0 - 46 * u); x.lineTo(px0 + 32 * u, py0 - 46 * u); x.lineTo(px0 + 24 * u, py0); x.lineTo(px0 - 24 * u, py0); x.fill();
        for (i = 0; i < 9; i++) { var la = -Math.PI / 2 + (r() - 0.5) * 1.9, ll = (50 + r() * 70) * u, ex = px0 + Math.cos(la) * ll, ey = py0 - 46 * u + Math.sin(la) * ll; x.strokeStyle = hsl(130, 36, 26); x.lineWidth = 2 * u; x.beginPath(); x.moveTo(px0, py0 - 46 * u); x.quadraticCurveTo(px0 + Math.cos(la) * ll * 0.4, py0 - 46 * u - ll * 0.6, ex, ey); x.stroke(); x.fillStyle = hsl(120 + r() * 30, 40, 30 + r() * 16); x.beginPath(); x.ellipse(ex, ey, 16 * u, 7 * u, la, 0, TAU); x.fill(); }
        x.fillStyle = 'rgba(255,240,200,.16)'; x.beginPath(); x.moveTo(S * 0.1, S * 0.62); x.lineTo(S * 0.6, S * 0.62); x.lineTo(S, S); x.lineTo(S * 0.3, S); x.fill();
        break;
      }
      case 'game': {
        var N = 60, c2 = cv(N, N), g = c2.getContext('2d'); g.fillStyle = '#12143A'; g.fillRect(0, 0, N, N); for (i = 0; i < 30; i++) { g.fillStyle = '#fff'; g.fillRect(Math.floor(r() * N), Math.floor(r() * 30), 1, 1); }
        g.fillStyle = '#2A2C66'; for (i = 0; i < 6; i++) g.fillRect(Math.floor(r() * 50), 30 + Math.floor(r() * 18), 8 + Math.floor(r() * 10), 2); g.fillStyle = '#3BD16F'; g.fillRect(0, 52, N, 8); g.fillStyle = '#2A9A50'; for (i = 0; i < N; i += 3) g.fillRect(i, 52, 1, 1);
        g.fillStyle = '#FFD84D'; g.fillRect(27, 44, 6, 8); g.fillStyle = '#FF5FD2'; g.fillRect(28, 40, 4, 4); g.fillStyle = '#fff'; g.fillRect(29, 41, 1, 1); g.fillStyle = '#FF5A5A'; g.fillRect(3, 3, 18, 2); g.fillStyle = '#7CFF6B'; g.fillRect(3, 6, 12, 2); g.fillStyle = '#FFD84D'; for (i = 0; i < 3; i++) g.fillRect(48 + i * 4, 3, 2, 2);
        x.imageSmoothingEnabled = false; x.drawImage(c2, 0, 0, S, S); x.imageSmoothingEnabled = true; x.fillStyle = 'rgba(0,0,0,.14)'; for (i = 0; i < S; i += 3) x.fillRect(0, i, S, 1);
        break;
      }
      case 'art': {
        x.fillStyle = hsl(30, 26, night ? 20 : 62); x.fillRect(0, 0, S, S); x.save(); x.translate(S * 0.5, S * 0.47); x.rotate((r() - 0.5) * 0.12); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(-S * 0.33 + 5 * u, -S * 0.36 + 7 * u, S * 0.66, S * 0.72); x.fillStyle = '#FBF7EE'; x.fillRect(-S * 0.33, -S * 0.36, S * 0.66, S * 0.72);
        x.beginPath(); x.rect(-S * 0.33, -S * 0.36, S * 0.66, S * 0.72); x.clip(); x.translate(-S * 0.33, -S * 0.36); var pal = [hsl(H, 64, 50), hsl(H + 40, 70, 60), hsl(H + 200, 50, 42), hsl(H + 150, 40, 70)]; for (i = 0; i < 9; i++) stroke(x, r, S * 0.66, S * 0.72, pal[i % 4], (14 + r() * 22) * u, (50 + r() * 110) * u); x.restore();
        for (i = 0; i < 3; i++) { x.save(); x.translate(S * (0.14 + i * 0.1), S * 0.9); x.rotate(-0.5 + i * 0.2); rr(x, -5 * u, -34 * u, 10 * u, 44 * u, 3 * u, pal[i]); x.fillStyle = '#EDE6D8'; x.fillRect(-5 * u, -40 * u, 10 * u, 8 * u); x.restore(); }
        x.strokeStyle = '#3A2A1E'; x.lineWidth = 4 * u; x.lineCap = 'round'; x.beginPath(); x.moveTo(S * 0.72, S * 0.96); x.lineTo(S * 0.94, S * 0.74); x.stroke();
        break;
      }
      case 'vanity': default: {
        if (p.kind === 'vanity') {
          x.fillStyle = hsl(338, 70, night ? 30 : 90); x.fillRect(0, 0, S, S); x.fillStyle = 'rgba(255,255,255,.5)'; for (i = 0; i < S; i += 24 * u) x.fillRect(i, 0, 12 * u, S);
          heart(x, S * 0.4, S * 0.4, 62 * u, '#1E0F18'); heart(x, S * 0.4, S * 0.4, 52 * u, hsl(200, 30, 86)); x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.ellipse(S * 0.33, S * 0.33, 14 * u, 6 * u, -0.6, 0, TAU); x.fill(); x.fillStyle = '#1E0F18'; x.fillRect(S * 0.4 - 6 * u, S * 0.56, 12 * u, 70 * u);
          for (i = 0; i < 4; i++) { var bx2 = S * (0.62 + i * 0.09), by2 = S * (0.6 + (i % 2) * 0.06); rr(x, bx2, by2, 18 * u, 30 * u, 6 * u, hsl(330 + i * 16, 70, 60 + i * 5)); x.fillStyle = '#1E0F18'; x.fillRect(bx2 + 4 * u, by2 - 20 * u, 10 * u, 22 * u); }
          x.fillStyle = '#FF7FB9'; x.beginPath(); x.moveTo(S * 0.72, S * 0.26); x.lineTo(S * 0.58, S * 0.16); x.lineTo(S * 0.58, S * 0.36); x.fill(); x.beginPath(); x.moveTo(S * 0.72, S * 0.26); x.lineTo(S * 0.86, S * 0.16); x.lineTo(S * 0.86, S * 0.36); x.fill(); circ(x, S * 0.72, S * 0.26, 8 * u, '#FF4F9F'); for (i = 0; i < 12; i++) circ(x, S * 0.1 + i * 12 * u, S * 0.9 + Math.sin(i) * 6 * u, 4.5 * u, '#FFFFFF');
        } else {
          x.fillStyle = hsl(arch === 'tech' || arch === 'gamer' ? 220 : 30, 18, night ? 16 : (arch === 'tech' || arch === 'gamer' ? 22 : 74)); x.fillRect(0, 0, S, S);
          var kc = arch === 'gamer' ? '#7CFF6B' : arch === 'tech' ? '#4CC9FF' : '#B8B2A6'; rr(x, S * 0.1, S * 0.56, S * 0.62, S * 0.26, 8 * u, '#1C1E24'); for (k = 0; k < 4; k++) for (i = 0; i < 11; i++) { x.fillStyle = (arch === 'gamer' || arch === 'tech') && r() < 0.5 ? kc : '#3A3D46'; rr(x, S * 0.12 + i * 16.2 * u, S * 0.58 + k * 17 * u, 13 * u, 13 * u, 2 * u, x.fillStyle); }
          x.save(); x.translate(S * 0.36, S * 0.28); x.rotate(-0.1); x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(-70 * u + 4 * u, -56 * u + 5 * u, 140 * u, 112 * u); x.fillStyle = '#FBF7EE'; x.fillRect(-70 * u, -56 * u, 140 * u, 112 * u); x.strokeStyle = 'rgba(60,80,120,.3)'; x.lineWidth = 1; for (i = 0; i < 8; i++) { x.beginPath(); x.moveTo(-60 * u, -40 * u + i * 12 * u); x.lineTo(-60 * u + (60 + r() * 60) * u, -40 * u + i * 12 * u); x.stroke(); } x.restore();
          circ(x, S * 0.84, S * 0.3, 34 * u, '#F4F0EA'); circ(x, S * 0.84, S * 0.3, 26 * u, hsl(24, 50, 28)); x.strokeStyle = hsl(H, 50, 46); x.lineWidth = 5 * u; x.lineCap = 'round'; x.beginPath(); x.moveTo(S * 0.6, S * 0.12); x.lineTo(S * 0.74, S * 0.5); x.stroke();
          x.fillStyle = rad(x, S * 0.2, 0, 4, S * 0.9, [night ? 'rgba(255,200,120,.3)' : 'rgba(255,250,230,.3)', 'rgba(255,240,200,0)']); x.fillRect(0, 0, S, S);
        }
      }
    }
    // 調色：每種風格的照片色調不一樣
    var gd = GRADE[arch] || GRADE.cool;
    if (arch === 'cool') { x.globalCompositeOperation = 'saturation'; x.fillStyle = '#808080'; x.fillRect(0, 0, S, S); x.globalCompositeOperation = 'source-over'; }
    else if (gd[1]) { x.globalCompositeOperation = 'soft-light'; x.fillStyle = gd[0]; x.globalAlpha = Math.min(1, gd[1] * 3); x.fillRect(0, 0, S, S); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; }
    if (arch === 'art') { x.fillStyle = lin(x, 0, 0, S, 0, ['rgba(255,120,60,.3)', 'rgba(255,120,60,0)', 'rgba(255,120,60,0)']); x.fillRect(0, 0, S, S); }
    vignette(x, S, S, gd[2]); if (p.kind !== 'game') grain(x, S, S, r, 0.05);
  }
  var photoCache = new Map();
  function photo(p, arch, S) {
    var k = p.id + '|' + arch + '|' + S, hit = photoCache.get(k); if (hit) return hit;
    var c = cv(S, S), x = c.getContext('2d'), url = '';
    try { paintPhoto(x, p, arch, S); url = c.toDataURL('image/jpeg', 0.82); } catch (e) { url = ''; }
    if (photoCache.size > 260) photoCache.delete(photoCache.keys().next().value);
    photoCache.set(k, url); return url;
  }

  // ---------- 封面（SVG）：專輯、書、商品 ----------
  function cover(hue, seed, arch) {
    var r = RNG(seed), a = hsl(hue, arch === 'cool' ? 0 : 56, arch === 'cool' ? 30 : 46), b = hsl(hue + 40 + r() * 120, arch === 'cool' ? 0 : 64, 70), c = hsl(hue + 200, arch === 'cool' ? 0 : 40, 20), t = Math.floor(r() * 4), s = '<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="100" height="100" fill="' + a + '"/>';
    if (t === 0) s += '<circle cx="' + (30 + r() * 40) + '" cy="' + (36 + r() * 30) + '" r="' + (22 + r() * 16) + '" fill="' + b + '"/><rect x="0" y="' + (62 + r() * 16) + '" width="100" height="6" fill="' + c + '"/>';
    else if (t === 1) { for (var i = 0; i < 7; i++) s += '<rect x="' + (i * 15 - 4) + '" y="0" width="8" height="100" fill="' + (i % 2 ? b : c) + '" opacity="' + (0.35 + r() * 0.5) + '" transform="rotate(' + (18 + r() * 10) + ' 50 50)"/>'; }
    else if (t === 2) s += '<path d="M0 100L' + (40 + r() * 20) + ' ' + (20 + r() * 20) + 'L100 100z" fill="' + b + '"/><circle cx="' + (64 + r() * 20) + '" cy="' + (22 + r() * 12) + '" r="9" fill="' + c + '"/>';
    else s += '<circle cx="50" cy="50" r="38" fill="none" stroke="' + b + '" stroke-width="10"/><circle cx="50" cy="50" r="16" fill="' + c + '"/><circle cx="50" cy="50" r="4" fill="' + a + '"/>';
    return s + '</svg>';
  }
  var PROD = {
    wear: 'M34 22l-16 10 8 12 6-4v38h36V40l6 4 8-12-16-10c-3 6-8 8-16 8s-13-2-16-8z', acc: 'M50 24c10-12 28-6 24 10-3 12-16 14-24 6-8 8-21 6-24-6-4-16 14-22 24-10zM46 40l-8 34M54 40l8 34', beauty: 'M40 44h20v36H40zM44 44V30h12v14M46 30l2-10h4l2 10',
    bag: 'M26 40h48l-4 40H30zM38 40v-6a12 12 0 0 1 24 0v6', toy: 'M50 48a16 14 0 1 0 0-28 16 14 0 0 0 0 28zM38 26c-6-10-2-18 4-14M62 26c6-10 2-18-4-14M36 80c0-18 4-30 14-30s14 12 14 30z', gadget: 'M22 34h56v32H22zM30 42h6M40 42h6M50 42h6M60 42h8M30 50h38M30 58h6M40 58h20M64 58h4',
    paper: 'M30 20h32l10 10v50H30zM62 20v10h10M38 44h24M38 54h24M38 64h14', book: 'M28 22h40a4 4 0 0 1 4 4v52H32a4 4 0 0 1-4-4zM28 70a4 4 0 0 1 4-4h40M40 34h20', home: 'M34 34h32l-4 46H38zM30 34h40M44 34c0-8 12-8 12 0',
    music: 'M50 82a32 32 0 1 0 0-64 32 32 0 0 0 0 64zM50 58a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM50 26a24 24 0 0 1 24 24', game: 'M28 40h44a10 10 0 0 1 10 12l-3 14a6 6 0 0 1-10 3l-6-7H37l-6 7a6 6 0 0 1-10-3l-3-14a10 10 0 0 1 10-12zM34 48v10M29 53h10M64 50h.1M70 56h.1'
  };
  function product(kind, hue, arch) {
    var g = arch === 'cool', bg = hsl(hue, g ? 0 : 46, arch === 'gamer' || arch === 'tech' || arch === 'biz' ? 22 : 90), fg = hsl(hue + 10, g ? 0 : 50, arch === 'gamer' || arch === 'tech' || arch === 'biz' ? 74 : 36);
    return '<svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="' + bg + '"/><ellipse cx="50" cy="86" rx="30" ry="4" fill="rgba(0,0,0,.14)"/><path d="' + (PROD[kind] || PROD.paper) + '" fill="' + hsl(hue + 30, g ? 0 : 60, arch === 'gamer' || arch === 'tech' || arch === 'biz' ? 36 : 78) + '" stroke="' + fg + '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/></svg>';
  }
  // 兔子（地雷系的組件）
  function bunny() {
    return '<svg viewBox="0 0 120 120" aria-hidden="true"><g fill="#FFE6F1" stroke="#2B1320" stroke-width="2.6" stroke-linejoin="round"><path d="M44 52C36 30 34 12 42 8s14 14 14 40"/><path d="M76 52c8-22 10-40 2-44S64 22 64 48"/><ellipse cx="60" cy="76" rx="36" ry="32"/></g><path d="M44 46c-3-12-4-24-1-30M76 46c3-12 4-24 1-30" fill="none" stroke="#FF8FC4" stroke-width="4" stroke-linecap="round"/><g fill="#2B1320"><ellipse cx="46" cy="74" rx="3.6" ry="5"/><ellipse cx="74" cy="74" rx="3.6" ry="5"/></g><circle cx="47" cy="72.400" r="1.300" fill="#fff"/><circle cx="75" cy="72.400" r="1.300" fill="#fff"/><path d="M57 84l3 3 3-3M60 87v3" fill="none" stroke="#2B1320" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="38" cy="86" rx="6" ry="3.6" fill="#FF8FC4" opacity=".7"/><ellipse cx="82" cy="86" rx="6" ry="3.6" fill="#FF8FC4" opacity=".7"/><g stroke="#2B1320" stroke-width="2.2" stroke-linejoin="round"><path d="M90 40l14-8v18z" fill="#FF7FB9"/><path d="M90 40l-14-8v18z" fill="#FF7FB9"/><circle cx="90" cy="41" r="4.6" fill="#1E0F18"/></g></svg>';
  }

  root.CPArt = { G: G, svg: svg, TH: TH, F: F, IDS: IDS, icon: icon, wall: wall, photo: photo, cover: cover, product: product, bunny: bunny, hsl: hsl };
})(typeof window !== 'undefined' ? window : globalThis);
