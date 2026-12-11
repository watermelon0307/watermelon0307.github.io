/* 餘溫棋藝俱樂部 · 中國象棋 XIANGQI CLUB —— 平面美術（os/xq-art.js）
 * 一般 <script>：window.XQArt。全部是這裡自己畫的 SVG，不載入外部圖片；棋子字用霞鶩文楷（Google Fonts，OFL），沒有網路時退回系統楷體／宋體。
 *   piece(type, color, cls)   平面棋子（圓形木棋＋內圈＋字）。type＝k a b n r c p，color＝w（紅）b（黑）
 *   FACE                      棋子上的字：紅 帥仕相傌俥炮兵、黑 將士象馬車砲卒
 *   icon(name)                線條圖示（和西洋棋同一套筆觸，另外加了象棋用的幾個）
 *   SKINS / skin(id)          六款棋盤：X01 楚河漢界｜X02 白玉青山｜X03 玄金帝都｜X04 水墨江山｜X05 落櫻棋夢｜X06 新霓戰局
 *   swatch(id)                棋盤小縮圖
 *   boardSVG(skinId, side, o) 平面棋盤（九路十線、楚河漢界、九宮斜線、炮兵位記號、兩邊的路數）
 *   SOUNDS                    落子音效：古琴、木質、玉石、陶瓷、電子
 *   CLS                       復盤分類（和西洋棋同一套）
 *   RANKS                     段位表（餘溫自訂，不是官方等級）
 */
(function () {
  'use strict';
  var FACE = { w: { k: '帥', a: '仕', b: '相', n: '傌', r: '俥', c: '炮', p: '兵' }, b: { k: '將', a: '士', b: '象', n: '馬', r: '車', c: '砲', p: '卒' } };
  var NAMES = { k: '將帥', a: '仕士', b: '相象', n: '馬', r: '車', c: '炮', p: '兵卒' };
  var FONT = '"LXGW WenKai TC","Kaiti TC","STKaiti","BiauKai","DFKai-SB","Noto Serif TC",serif';

  function piece(type, color, cls) {
    var f = FACE[color === 'b' ? 'b' : 'w'][type]; if (!f) return '';
    return '<svg class="xq-pc ' + (color === 'b' ? 'b' : 'w') + (cls ? ' ' + cls : '') + '" viewBox="0 0 100 100" aria-hidden="true">' +
      '<circle class="xq-pc-side" cx="50" cy="54" r="44"/><circle class="xq-pc-face" cx="50" cy="49" r="44"/>' +
      '<path class="xq-pc-gl" d="M17 40A34 34 0 0 1 83 40"/><circle class="xq-pc-ring" cx="50" cy="49" r="36.5"/>' +
      '<text class="xq-pc-ch" x="50" y="51" text-anchor="middle" dominant-baseline="central">' + f + '</text></svg>';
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
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
    trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 14v4M8 21h8M9.5 18h5"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-.9 2-1.9 0-1.4-1.3-1.7-1.3-3 0-1 .8-1.6 1.9-1.6H17a4 4 0 0 0 4-4C21 6.4 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="15" cy="7" r="1.2"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    download: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.3 2.4c-.6.3-.9.8-.9 1.5V14M12 17.2v.1"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    star: '<path d="M12 3c.6 5.4 3.6 8.4 9 9-5.4.6-8.4 3.6-9 9-.6-5.4-3.6-8.4-9-9 5.4-.6 8.4-3.6 9-9z"/>',
    puzzle: '<path d="M4 8h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4H4v-4a2 2 0 1 0 0-4z"/>',
    cap: '<path d="M2.5 9 12 4.5 21.5 9 12 13.5z"/><path d="M6 11v4.5c1.6 1.6 3.6 2.5 6 2.5s4.4-.9 6-2.5V11M21.5 9v5"/>',
    sword: '<path d="M14.5 4H20v5.5L9 20.5 3.5 15z"/><path d="M6 12.5l5.5 5.5M4 20l2-2"/>',
    first: '<path d="M6 5v14M18 5l-8 7 8 7z"/>', prev: '<path d="M16 5l-8 7 8 7"/>', next: '<path d="M8 5l8 7-8 7"/>', last: '<path d="M18 5v14M6 5l8 7-8 7z"/>',
    eye: '<path d="M2 12c3-5 6.5-7.5 10-7.5S19 7 22 12c-3 5-6.5 7.5-10 7.5S5 17 2 12z"/><circle cx="12" cy="12" r="3.2"/>',
    cube: '<path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7z"/><path d="M3.5 7 12 11.5 20.5 7M12 11.5v10"/>',
    disc: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="6"/><path d="M9 9.5h6M12 9.5v5.5M9.5 12.5h5M9 15h6"/>',
    scroll: '<path d="M6 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7"/><path d="M6 4a2 2 0 0 0-2 2v1h4V6a2 2 0 0 0-2-2zM7 20a2 2 0 0 1-2-2v-1h4v1a2 2 0 0 1-2 2z"/><path d="M10 9h6M10 12h6M10 15h4"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    watch: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/><path d="M10 9l4 2-4 2z"/>',
    seal: '<rect x="5" y="5" width="14" height="14" rx="2.5"/><path d="M9 9h6v6H9zM12 9v6M9 12h6"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'
  };
  function icon(n) { var d = IC[n]; return d ? '<svg class="cc-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>' : ''; }

  // ── 六款棋盤（平面配色；3D 的材質在 xq-3d.js 同名的造型裡） ──
  //   board 棋盤面、line 線、frame 外框、rf/re/ri 紅子的面／邊／字、bf/be/bi 黑子的面／邊／字、snd 預設的落子音效
  var SKINS = [
    { id: 'wood', code: 'X01', zh: '楚河漢界', en: 'River Border', note: '傳統原木棋盤、黃楊木棋子、硃砂紅與墨黑的字', tag: '預設',
      board: '#E9C68E', line: '#5E3D1F', frame: '#5A3519', rf: '#F3DFB4', re: '#B88A55', ri: '#B3261E', bf: '#F3DFB4', be: '#B88A55', bi: '#1F1915',
      accent: '#FFD98A', bg: '#140D08', bg2: '#2A1A0E', ink: '#F4E6CC', snd: 'wood' },
    { id: 'jade', code: 'X02', zh: '白玉青山', en: 'Jade Mountains', note: '白玉棋盤與遠處青山，白玉與翡翠棋子',
      board: '#E1EADF', line: '#4D7466', frame: '#2F5A4A', rf: '#F7F4EA', re: '#CFC8B4', ri: '#B23A2E', bf: '#2F8D69', be: '#14513B', bi: '#F4FFF9',
      accent: '#A4E3C4', bg: '#0C1613', bg2: '#163029', ink: '#E8F4EE', snd: 'jade' },
    { id: 'gold', code: 'X03', zh: '玄金帝都', en: 'Gilded Ebony', note: '黑檀木棋盤、鎏金線條與雕刻、包金邊的棋子',
      board: '#2B201A', line: '#D9B25F', frame: '#120D0A', rf: '#3A2A21', re: '#D9B25F', ri: '#FF6A52', bf: '#3A2A21', be: '#D9B25F', bi: '#F2D38A',
      accent: '#E9C46A', bg: '#0A0706', bg2: '#1E1510', ink: '#F6E7C8', snd: 'guqin' },
    { id: 'ink', code: 'X04', zh: '水墨江山', en: 'Ink Landscape', note: '宣紙棋盤、水墨線條、遠山，黑白兩色的瓷棋子',
      board: '#EFE7D5', line: '#2A2926', frame: '#34312C', rf: '#FAF6EC', re: '#CFC6B2', ri: '#B3261E', bf: '#2E2A26', be: '#161412', bi: '#F4EFE4',
      accent: '#E8A27A', bg: '#121211', bg2: '#25231F', ink: '#F1ECE2', snd: 'guqin' },
    { id: 'sakura', code: 'X05', zh: '落櫻棋夢', en: 'Sakura Dream', note: '淡粉櫻花棋盤、白瓷與梅紫色的棋子、飄落的花瓣',
      board: '#F8E4E7', line: '#B06C7C', frame: '#E5AFBE', rf: '#FFF8F8', re: '#EAB9C5', ri: '#D23F66', bf: '#6A466C', be: '#3E2544', bi: '#FFE6EE',
      accent: '#FFB7CB', bg: '#1F1016', bg2: '#3A1C28', ink: '#FFEFF3', snd: 'ceramic' },
    { id: 'neon', code: 'X06', zh: '新霓戰局', en: 'Neon Battle', note: '全息棋盤、電子光效的棋子',
      board: '#070B18', line: '#43F2FF', frame: '#10142A', rf: '#0B1022', re: '#FF4F7A', ri: '#FF5C86', bf: '#0B1022', be: '#43F2FF', bi: '#43F2FF',
      accent: '#43F2FF', bg: '#05060C', bg2: '#0E1022', ink: '#DFF8FF', snd: 'electro', holo: true }
  ];
  function skin(id) { for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i]; return SKINS[0]; }
  function swatch(id) {
    var s = skin(id), h = '<svg class="cc-sw xq-sw" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="6" fill="' + s.frame + '"/><rect x="3" y="3" width="34" height="34" rx="3" fill="' + s.board + '"/>';
    h += '<g stroke="' + s.line + '" stroke-width=".8" opacity=".85">';
    for (var i = 0; i < 5; i++) h += '<line x1="' + (7 + i * 6.5) + '" y1="6" x2="' + (7 + i * 6.5) + '" y2="34"/><line x1="7" y1="' + (6 + i * 7) + '" x2="33" y2="' + (6 + i * 7) + '"/>';
    h += '</g><circle cx="13.5" cy="27" r="5.6" fill="' + s.rf + '" stroke="' + s.re + '" stroke-width="1"/><text x="13.5" y="27.4" font-size="6.6" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="' + s.ri + '" font-family=\'' + FONT.replace(/"/g, '') + '\'>帥</text>';
    h += '<circle cx="26.5" cy="13" r="5.6" fill="' + s.bf + '" stroke="' + s.be + '" stroke-width="1"/><text x="26.5" y="13.4" font-size="6.6" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="' + s.bi + '" font-family=\'' + FONT.replace(/"/g, '') + '\'>將</text></svg>';
    return h;
  }

  // ── 平面棋盤：viewBox 0 0 100 110；交叉點 (f, r) 在 x＝10＋f×10、y＝10＋(9－r)×10（紅方在下） ──
  var CN = '一二三四五六七八九', AR = '１２３４５６７８９';
  function XY(f, r, side) { if (side === 'b') { f = 8 - f; r = 9 - r; } return [10 + f * 10, 10 + (9 - r) * 10]; }
  function boardSVG(id, side, o) {
    o = o || {};
    var s = skin(id), L = function (a, b) { return '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '"/>'; };
    var h = '<svg class="xq-bsvg" viewBox="0 0 100 110" preserveAspectRatio="none" aria-hidden="true"><g class="xq-lines" stroke="' + s.line + '" fill="none" stroke-linecap="square">';
    var f, r;
    for (r = 0; r <= 9; r++) h += L(XY(0, r, side), XY(8, r, side));
    for (f = 0; f <= 8; f++) {
      if (f === 0 || f === 8) h += L(XY(f, 0, side), XY(f, 9, side));
      else { h += L(XY(f, 0, side), XY(f, 4, side)); h += L(XY(f, 5, side), XY(f, 9, side)); }
    }
    h += L(XY(3, 0, side), XY(5, 2, side)) + L(XY(5, 0, side), XY(3, 2, side)) + L(XY(3, 7, side), XY(5, 9, side)) + L(XY(5, 7, side), XY(3, 9, side));
    // 炮位、兵位的小角記號
    var marks = [[1, 2], [7, 2], [1, 7], [7, 7], [0, 3], [2, 3], [4, 3], [6, 3], [8, 3], [0, 6], [2, 6], [4, 6], [6, 6], [8, 6]], g = 1.1, l = 2.4;
    h += '</g><g class="xq-marks" stroke="' + s.line + '" fill="none">';
    marks.forEach(function (m) {
      var p = XY(m[0], m[1], side);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (d) {
        var ff = m[0] + (side === 'b' ? -d[0] : d[0]); if (ff < 0 || ff > 8) return;
        var x = p[0] + d[0] * g, y = p[1] + d[1] * g;
        h += '<path d="M' + (x + d[0] * l) + ' ' + y + 'H' + x + 'V' + (y + d[1] * l) + '"/>';
      });
    });
    h += '</g><rect class="xq-border" x="8.2" y="8.2" width="83.6" height="93.6" fill="none" stroke="' + s.line + '"/>';
    // 楚河漢界（平面棋盤四個字都朝上，比較好讀；3D 棋盤才照實體棋盤把漢界朝向黑方）
    h += '<g class="xq-river" fill="' + s.line + '" font-family=\'' + FONT.replace(/"/g, '') + '\' font-weight="700" font-size="6.2" text-anchor="middle" dominant-baseline="central">';
    h += '<text x="26" y="55">楚</text><text x="36" y="55">河</text><text x="64" y="55">漢</text><text x="74" y="55">界</text></g>';
    if (o.coords !== false) {
      h += '<g class="xq-coords" fill="' + s.line + '" font-size="3.3" font-weight="700" text-anchor="middle" dominant-baseline="central">';
      for (f = 0; f <= 8; f++) {
        var pb = XY(f, 0, side), pt = XY(f, 9, side);
        var red = CN.charAt(8 - f), blk = AR.charAt(f);
        if (side === 'b') { h += '<text x="' + pb[0] + '" y="104.6">' + blk + '</text><text x="' + pt[0] + '" y="5.4">' + red + '</text>'; }
        else { h += '<text x="' + pb[0] + '" y="104.6">' + red + '</text><text x="' + pt[0] + '" y="5.4">' + blk + '</text>'; }
      }
      h += '</g>';
    }
    return h + '</svg>';
  }

  var SOUNDS = [
    { id: 'auto', zh: '跟著棋盤' }, { id: 'guqin', zh: '古琴' }, { id: 'wood', zh: '木質' }, { id: 'jade', zh: '玉石' }, { id: 'ceramic', zh: '清脆陶瓷' }, { id: 'electro', zh: '電子音' }
  ];
  var CLS = {
    brilliant: { zh: '精彩', sym: '!!', color: '#5FD3E8' },
    best: { zh: '最佳', sym: '★', color: '#8FD46A' },
    good: { zh: '良好', sym: '✓', color: '#B9C7A0' },
    inaccuracy: { zh: '不準確', sym: '?!', color: '#F2C14E' },
    mistake: { zh: '失誤', sym: '?', color: '#F08A3C' },
    blunder: { zh: '重大失誤', sym: '??', color: '#E5484D' },
    book: { zh: '開局定式', sym: '譜', color: '#C7A982' }
  };
  var RANKS = [
    { zh: '初入棋門', lo: 0, hi: 599 }, { zh: '青銅棋士', lo: 600, hi: 899 }, { zh: '白銀棋士', lo: 900, hi: 1199 }, { zh: '黃金棋士', lo: 1200, hi: 1499 },
    { zh: '翡翠棋師', lo: 1500, hi: 1799 }, { zh: '紫玉棋師', lo: 1800, hi: 2099 }, { zh: '玄金宗師', lo: 2100, hi: 2399 }, { zh: '棋道大師', lo: 2400, hi: 2699 }, { zh: '無雙棋聖', lo: 2700, hi: null }
  ];

  window.XQArt = { piece: piece, FACE: FACE, NAMES: NAMES, FONT: FONT, icon: icon, SKINS: SKINS, skin: skin, swatch: swatch, boardSVG: boardSVG, XY: XY, SOUNDS: SOUNDS, CLS: CLS, RANKS: RANKS, CN: CN, AR: AR };
})();
