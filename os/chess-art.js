/* 餘溫棋藝俱樂部 · 西洋棋 CHESS CLUB —— 平面美術（os/chess-art.js）
 * 一般 <script>：window.CCArt。全部是這裡自己畫的 SVG（原創的斯湯頓式剪影），不載入任何外部圖片或字型圖示。
 *   piece(type, color, cls)    平面棋子（type＝p n b r q k，color＝w b）
 *   icon(name)                 線條圖示（和謊言公館同一套筆觸）
 *   SKINS                      六款棋盤的平面配色（3D 版的材質在 chess-3d.js）
 *   skin(id)                   取一款（找不到就回 C01 古典胡桃木）
 *   swatch(id)                 棋盤外觀的小縮圖（2×2 格＋一顆棋子）
 *   CLS                        復盤的落子分類（精彩、最佳、良好、不準確、失誤、重大失誤）的名字、符號與顏色
 */
(function () {
  'use strict';
  // ── 棋子剪影（100×100，底座共用） ──
  var BASE = 'M20 80h60a4 4 0 0 1 4 4v2a4 4 0 0 1-4 4H20a4 4 0 0 1-4-4v-2a4 4 0 0 1 4-4z';
  var BODY = {
    p: 'M30 80C34 72 38 66 40 58H36a3 3 0 0 1 0-6h6C37 48 34 43 34 37a16 16 0 0 1 32 0c0 6-3 11-8 15h6a3 3 0 0 1 0 6h-4c2 8 6 14 10 22z',
    r: 'M28 16h9v6h7v-6h12v6h7v-6h9v13l-6 5v18c0 12 2 20 6 28H28c4-8 6-16 6-28V34l-6-5z',
    n: 'M30 80c2-10 8-16 14-22 4-4 6-8 4-12-4 2-8 4-12 6-4 2-8 0-9-3-1-3 0-5 3-8l14-14c2-6 6-10 10-12l2-6 4 5c10 2 18 10 20 22 2 12 0 26-4 44z',
    b: 'M32 80c4-8 8-14 10-24h-4a3 3 0 0 1 0-6h5c-6-4-9-10-9-17 0-8 6-15 16-21 10 6 16 13 16 21 0 7-3 13-9 17h5a3 3 0 0 1 0 6h-4c2 10 6 16 10 24z',
    q: 'M30 80c4-10 7-20 8-30L24 26l14 12 6-20 6 16 6-16 6 20 14-12-14 24c1 10 4 20 8 30z',
    k: 'M30 80c4-10 7-20 8-30-6-2-12-8-12-16 0-7 6-12 13-12 5 0 9 3 11 7 2-4 6-7 11-7 7 0 13 5 13 12 0 8-6 14-12 16 1 10 4 20 8 30z'
  };
  // 加在剪影上的細節（只描線）與小零件（填色）
  var LINE = {
    p: 'M38 58h24', r: 'M34 34h32M33 64h34', n: 'M60 18c7 5 11 13 12 24M37 47l3-2', b: 'M55 22l-9 11M38 56h24',
    q: 'M38 50h24M35 64h30', k: 'M38 50h24M35 64h30M50 29v10'
  };
  var PART = {
    n: '<circle cx="50" cy="30" r="2.6" class="cc-eye"/>',
    b: '<circle cx="50" cy="9" r="4.2"/>',
    q: '<circle cx="24" cy="25" r="4"/><circle cx="44" cy="17" r="4"/><circle cx="56" cy="17" r="4"/><circle cx="76" cy="25" r="4"/><circle cx="50" cy="12" r="4.6"/>',
    k: '<path d="M47 26v-9h-6v-6h6V5h6v6h6v6h-6v9z"/>'
  };
  var NAMES = { p: '兵', n: '騎士', b: '主教', r: '城堡', q: '皇后', k: '國王' };
  var LETTER = { p: '', n: 'N', b: 'B', r: 'R', q: 'Q', k: 'K' };
  function piece(type, color, cls) {
    if (!BODY[type]) return '';
    var w = color === 'w';
    return '<svg class="cc-pc ' + (w ? 'w' : 'b') + (cls ? ' ' + cls : '') + '" viewBox="0 0 100 100" aria-hidden="true">' +
      '<g class="cc-pc-body"><path d="' + BASE + '"/><path d="' + BODY[type] + '"/>' + (PART[type] || '') + '</g>' +
      '<path class="cc-pc-line" d="' + LINE[type] + '"/></svg>';
  }

  // ── 圖示 ──
  var IC = {
    back: '<path d="m15 5-7 7 7 7"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M21.5 12h-3M5.5 12h-3M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1M18.7 18.7l-2.1-2.1M7.4 7.4 5.3 5.3"/>',
    play: '<path d="M7 4.5v15l12-7.5z"/>', pause: '<path d="M8 5v14M16 5v14"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>', flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    draw: '<path d="M3 12h4l3-3 3 2 4-4M3 12l4 4 2-1M21 12h-4l-3 3"/><path d="M14 15l1.5 1.5M12 17l1.5 1.5"/>',
    flip: '<path d="M7 4v16M7 4 3.5 7.5M7 4l3.5 3.5M17 20V4M17 20l-3.5-3.5M17 20l3.5-3.5"/>',
    sound: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
    mute: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="m17 9.5 5 5M22 9.5l-5 5"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .7 3.2 2.4 3.6 5.2"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
    trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 14v4M8 21h8M9.5 18h5"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-.9 2-1.9 0-1.4-1.3-1.7-1.3-3 0-1 .8-1.6 1.9-1.6H17a4 4 0 0 0 4-4C21 6.4 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="15" cy="7" r="1.2"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    download: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.3 2.4c-.6.3-.9.8-.9 1.5V14M12 17.2v.1"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9.5 2.5h5"/>', chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    star: '<path d="M12 3c.6 5.4 3.6 8.4 9 9-5.4.6-8.4 3.6-9 9-.6-5.4-3.6-8.4-9-9 5.4-.6 8.4-3.6 9-9z"/>',
    puzzle: '<path d="M4 8h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4H4v-4a2 2 0 1 0 0-4z"/>',
    cap: '<path d="M2.5 9 12 4.5 21.5 9 12 13.5z"/><path d="M6 11v4.5c1.6 1.6 3.6 2.5 6 2.5s4.4-.9 6-2.5V11M21.5 9v5"/>',
    sword: '<path d="M14.5 4H20v5.5L9 20.5 3.5 15z"/><path d="M6 12.5l5.5 5.5M4 20l2-2"/>',
    first: '<path d="M6 5v14M18 5l-8 7 8 7z"/>', prev: '<path d="M16 5l-8 7 8 7"/>', next: '<path d="M8 5l8 7-8 7"/>', last: '<path d="M18 5v14M6 5l8 7-8 7z"/>',
    eye: '<path d="M2 12c3-5 6.5-7.5 10-7.5S19 7 22 12c-3 5-6.5 7.5-10 7.5S5 17 2 12z"/><circle cx="12" cy="12" r="3.2"/>',
    cube: '<path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7z"/><path d="M3.5 7 12 11.5 20.5 7M12 11.5v10"/>',
    grid: '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M3.5 9.2h17M3.5 14.8h17M9.2 3.5v17M14.8 3.5v17"/>',
    knight: '<path d="M7 20c.5-3 2.5-5 4.5-6.5 1.2-1 1.6-2.2 1-3.4-1.2.6-2.4 1.2-3.6 1.8-1.4.6-2.6 0-2.9-1-.3-.9 0-1.6.9-2.4l4.2-4.2c.6-1.8 1.8-3 3-3.6l.6-1.8 1.2 1.5c3 .6 5.4 3 6 6.6.6 3.6 0 7.8-1.2 13z"/><path d="M5 20h15"/>'
  };
  function icon(n) { var d = IC[n]; return d ? '<svg class="cc-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>' : ''; }

  // ── 棋盤外觀（平面配色；3D 材質在 chess-3d.js 的同名皮膚裡） ──
  var SKINS = [
    { id: 'walnut', code: 'C01', zh: '古典胡桃木', en: 'Classic Walnut', note: '胡桃木與楓木鑲嵌、黃楊木與黑檀棋子', light: '#E8CFA2', dark: '#8A5A36', frame: '#3F2414', wf: '#F4E7CF', bf: '#2A1A14', accent: '#FFD98A', bg: '#120C08', bg2: '#22160E', ink: '#F2E4CC', tag: '預設' },
    { id: 'rose', code: 'C02', zh: '薔薇庭院', en: 'Rose Garden', note: '玫瑰與白色大理石、粉白水晶棋子', light: '#F6ECEA', dark: '#D79CA9', frame: '#C98F86', wf: '#FFFFFF', bf: '#E77FA5', accent: '#FFC2D6', bg: '#1D0F14', bg2: '#33161F', ink: '#FBE7EC', glass: true },
    { id: 'cathedral', code: 'C03', zh: '午夜教堂', en: 'Midnight Cathedral', note: '哥德式黑紫棋盤、珍珠與黑曜石棋子', light: '#9A8DB4', dark: '#2A1C34', frame: '#2A1832', wf: '#EFEAFB', bf: '#1D1224', accent: '#C9A6FF', bg: '#0B0710', bg2: '#1C1028', ink: '#EAE0F8' },
    { id: 'neon', code: 'C04', zh: '新霓市', en: 'Neon City', note: '全息投影棋子、霓虹格線', light: '#1E2439', dark: '#080A12', frame: '#BFC6D3', wf: '#43F2FF', bf: '#FF4FA8', accent: '#43F2FF', bg: '#05060C', bg2: '#0E1022', ink: '#DFF8FF', holo: true },
    { id: 'rabbit', code: 'C05', zh: '白兔夢境', en: 'Rabbit Dream', note: '奶油與薄荷色的童話棋盤、白瓷與夜藍瓷棋子', light: '#FFF6EA', dark: '#A9DCCD', frame: '#F0B3C6', wf: '#FFFAF3', bf: '#343062', accent: '#FFD36E', bg: '#2A2236', bg2: '#3D3050', ink: '#FFF4F8' },
    { id: 'stars', code: 'C06', zh: '星月之間', en: 'Between Stars', note: '深藍星空棋盤、透明與煙燻玻璃棋子', light: '#BFC8EE', dark: '#101A4A', frame: '#DFE3E8', wf: '#F2F6FF', bf: '#5A6CB8', accent: '#B8C8FF', bg: '#04060F', bg2: '#0D1430', ink: '#E6ECFF', glass: true }
  ];
  function skin(id) { for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i]; return SKINS[0]; }
  function swatch(id) {
    var s = skin(id);
    return '<svg class="cc-sw" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="6" fill="' + s.frame + '"/>' +
      '<rect x="4" y="4" width="16" height="16" fill="' + s.light + '"/><rect x="20" y="4" width="16" height="16" fill="' + s.dark + '"/>' +
      '<rect x="4" y="20" width="16" height="16" fill="' + s.dark + '"/><rect x="20" y="20" width="16" height="16" fill="' + s.light + '"/>' +
      '<g transform="translate(9 7) scale(.24)"><path d="' + BASE + '" fill="' + s.wf + '"/><path d="' + BODY.k + '" fill="' + s.wf + '"/><path d="M47 26v-9h-6v-6h6V5h6v6h6v6h-6v9z" fill="' + s.wf + '"/></g>' +
      '<g transform="translate(19 15) scale(.24)"><path d="' + BASE + '" fill="' + s.bf + '"/><path d="' + BODY.q + '" fill="' + s.bf + '"/></g></svg>';
  }

  // ── 復盤分類 ──
  var CLS = {
    brilliant: { zh: '精彩', sym: '!!', color: '#5FD3E8' },
    best: { zh: '最佳', sym: '★', color: '#8FD46A' },
    good: { zh: '良好', sym: '✓', color: '#B9C7A0' },
    inaccuracy: { zh: '不準確', sym: '?!', color: '#F2C14E' },
    mistake: { zh: '失誤', sym: '?', color: '#F08A3C' },
    blunder: { zh: '重大失誤', sym: '??', color: '#E5484D' },
    book: { zh: '開局定式', sym: '書', color: '#C7A982' }
  };

  window.CCArt = { piece: piece, icon: icon, SKINS: SKINS, skin: skin, swatch: swatch, CLS: CLS, NAMES: NAMES, LETTER: LETTER, BODY: BODY, BASE: BASE };
})();
