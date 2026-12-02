/* 餘溫・桌遊俱樂部 — 陳列櫃的物件插圖（os/bgc-art.js）
 * 一般 <script>，掛在 window.BGClub.art。全部是原創的內嵌 SVG（不載任何外部資源、沒有商標美術）。
 *
 *   BGClub.art.object(category, { uid }) → '<svg>…</svg>'   九大類各自的物件（櫃子上的主視覺、分類標頭的小徽記共用同一張）
 *   BGClub.art.board(gameId, { uid }) → '<svg>…</svg>'      推薦對局的小棋盤（五子棋、黑白棋、卡牌；其他給分類物件）
 *   BGClub.art.ratio(category) → 寬高比（櫃子排版用）
 *
 * 材質：象牙紙、黃銅、胡桃木、鼠尾草綠；燭火與窗光是整個畫面唯一的暖光點。
 * 每張圖的 <defs> id 都帶 uid，同一頁畫兩次不會撞名。
 */
(function (root) {
  'use strict';
  var C = {
    ivory: '#EFE7D3', ivory2: '#D9CDB0', ivory3: '#B9AA88', ink: '#2A241B',
    brass: '#C9AE7C', brass2: '#E3CC9A', brass3: '#8E7650', brass4: '#5E4C30',
    walnut: '#3A2C21', walnut2: '#2B2119', walnut3: '#4E3B2B',
    sage: '#B9C8A8', sage2: '#8FA487', sage3: '#5F7259', felt: '#1D2A25', felt3: '#26352F',
    wax: '#8A4A3C', glow: '#FFD9A0'
  };
  function svg(vb, uid, label, defs, body) {
    return '<svg class="bgc-obj" viewBox="' + vb + '" aria-hidden="true" focusable="false"><defs>' + defs.replace(/§/g, uid) + '</defs>' + body.replace(/§/g, uid) + '</svg>';
  }
  // 共用的漸層：黃銅、象牙、胡桃木
  function common() {
    return '<linearGradient id="brass§" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + C.brass2 + '"/><stop offset=".55" stop-color="' + C.brass + '"/><stop offset="1" stop-color="' + C.brass3 + '"/></linearGradient>' +
      '<linearGradient id="ivory§" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F7F0DE"/><stop offset="1" stop-color="' + C.ivory2 + '"/></linearGradient>' +
      '<linearGradient id="wood§" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="' + C.walnut2 + '"/><stop offset=".45" stop-color="' + C.walnut3 + '"/><stop offset="1" stop-color="' + C.walnut2 + '"/></linearGradient>' +
      '<radialGradient id="shadow§" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>';
  }
  function shadow(cx, cy, rx, ry) { return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="url(#shadow§)"/>'; }

  var OBJ = {
    // 卡牌：三張攤開的牌，最前面一張是原創的「月與星」牌面
    card: { vb: '6 38 108 62', draw: function () {
      var back = '<rect x="-15" y="-44" width="30" height="44" rx="3" fill="' + C.walnut + '" stroke="url(#brass§)" stroke-width="1.2"/><rect x="-11.5" y="-40.5" width="23" height="37" rx="1.6" fill="none" stroke="' + C.brass3 + '" stroke-width=".7"/>' +
        '<path d="M0 -34 6 -22 0 -10 -6 -22z" fill="none" stroke="' + C.brass + '" stroke-width=".8"/><circle cx="0" cy="-22" r="1.6" fill="' + C.brass + '"/>';
      var face = '<rect x="-15" y="-44" width="30" height="44" rx="3" fill="url(#ivory§)" stroke="' + C.ivory3 + '" stroke-width=".8"/><rect x="-12" y="-41" width="24" height="38" rx="1.6" fill="none" stroke="' + C.brass3 + '" stroke-width=".6" opacity=".8"/>' +
        '<path d="M3.5 -30a8 8 0 1 0 0 13 6.2 6.2 0 1 1 0-13z" fill="' + C.brass3 + '"/><path d="M6.5 -27.5l.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9z" fill="' + C.brass3 + '"/>' +
        '<text x="-10" y="-34" font-family="Georgia,serif" font-size="6" fill="' + C.ink + '">7</text><text x="10" y="-6" font-family="Georgia,serif" font-size="6" fill="' + C.ink + '" transform="rotate(180 8 -8)">7</text>';
      return shadow(60, 95, 38, 4) +
        '<g transform="translate(60 94) rotate(-20) translate(0 0)">' + back + '</g>' +
        '<g transform="translate(60 94) rotate(-4)">' + back.replace(C.walnut, C.felt3) + '</g>' +
        '<g transform="translate(62 95) rotate(14)">' + face + '</g>';
    } },
    // 身份推理：放在小支架上的半臉面具
    deduction: { vb: '6 28 108 72', draw: function () {
      return shadow(60, 95, 30, 4) +
        '<path d="M52 95h16l-3-4h-10z" fill="url(#wood§)"/><path d="M59 91V64h2v27z" fill="url(#brass§)"/>' +
        '<path d="M30 52c4-12 16-15 30-9 14-6 26-3 30 9 1 6-2 13-8 16-7 3-14 0-18-5-2-2-6-2-8 0-4 5-11 8-18 5-6-3-9-10-8-16z" fill="url(#ivory§)" stroke="' + C.ivory3 + '" stroke-width=".8"/>' +
        '<path d="M40 52c3-4 9-5 13-1-2 5-9 7-13 1zM67 51c4-4 10-3 13 1-4 6-11 4-13-1z" fill="' + C.felt + '"/>' +
        '<path d="M32 50c6-9 18-10 28-4 10-6 22-5 28 4" fill="none" stroke="url(#brass§)" stroke-width="1.4"/>' +
        '<path d="M60 46v-9M56 39l4-4 4 4" fill="none" stroke="' + C.brass + '" stroke-width="1"/>' +
        '<path d="M90 55c6 1 10 6 9 14M30 55c-5 2-8 8-6 15" fill="none" stroke="' + C.sage2 + '" stroke-width="1.2" stroke-linecap="round"/>';
    } },
    // 派對遊戲：沙漏＋速寫本
    party: { vb: '8 32 104 68', draw: function () {
      return shadow(60, 95, 36, 4) +
        '<g transform="rotate(-8 78 80)"><rect x="62" y="56" width="34" height="38" rx="2" fill="url(#ivory§)" stroke="' + C.ivory3 + '" stroke-width=".8"/>' +
        '<path d="M64 56v-3M69 56v-3M74 56v-3M79 56v-3M84 56v-3M89 56v-3M94 56v-3" stroke="' + C.brass3 + '" stroke-width="1.2" stroke-linecap="round"/>' +
        '<path d="M68 82c4-9 9-12 13-6s7 1 9-6" fill="none" stroke="' + C.sage3 + '" stroke-width="1.3" stroke-linecap="round"/><circle cx="84" cy="66" r="3" fill="none" stroke="' + C.sage3 + '" stroke-width="1"/></g>' +
        '<rect x="30" y="38" width="28" height="4" rx="1.5" fill="url(#brass§)"/><rect x="30" y="90" width="28" height="4" rx="1.5" fill="url(#brass§)"/>' +
        '<path d="M33 42v48M55 42v48" stroke="' + C.brass3 + '" stroke-width="1.4"/>' +
        '<path d="M36 43c0 14 7 17 8 23-1 6-8 9-8 23h16c0-14-7-17-8-23 1-6 8-9 8-23z" fill="rgba(220,235,225,.13)" stroke="rgba(235,240,230,.5)" stroke-width=".8"/>' +
        '<path d="M39 48h10c-1 6-4 9-5 12-1-3-4-6-5-12z" fill="' + C.brass2 + '" opacity=".85"/><path d="M38 89c1-7 4-9 6-11 2 2 5 4 6 11z" fill="' + C.brass2 + '" opacity=".85"/><path d="M44 66v12" stroke="' + C.brass2 + '" stroke-width=".8" stroke-dasharray="1.2 1.6"/>';
    } },
    // 心理博弈：倒扣的骰盅＋兩顆骰子
    bluff: { vb: '12 36 100 64', draw: function () {
      function die(x, y, s, r, pips) {
        var d = '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ')"><rect x="' + (-s / 2) + '" y="' + (-s / 2) + '" width="' + s + '" height="' + s + '" rx="' + (s * .18) + '" fill="url(#ivory§)" stroke="' + C.ivory3 + '" stroke-width=".7"/>';
        pips.forEach(function (p) { d += '<circle cx="' + (p[0] * s * .27) + '" cy="' + (p[1] * s * .27) + '" r="' + (s * .085) + '" fill="' + C.ink + '"/>'; });
        return d + '</g>';
      }
      return shadow(56, 95, 40, 4) +
        '<path d="M28 94 34 46c1-5 23-5 24 0l6 48z" fill="url(#wood§)"/><path d="M34 46c1-5 23-5 24 0" fill="none" stroke="' + C.walnut3 + '" stroke-width="1"/>' +
        '<path d="M28 94h36" stroke="url(#brass§)" stroke-width="3" stroke-linecap="round"/><path d="M31.5 70h29" stroke="' + C.brass3 + '" stroke-width="1.2"/>' +
        '<path d="M38 52l-2 36" stroke="rgba(255,240,215,.12)" stroke-width="3" stroke-linecap="round"/>' +
        die(80, 86, 15, -12, [[-1, -1], [0, 0], [1, 1]]) + die(98, 88, 12, 18, [[-1, -1], [1, -1], [-1, 1], [1, 1]]);
    } },
    // 棋類：等距棋盤上的騎士與兵（櫃子上最寬的一件）
    abstract: { vb: '0 0 180 100', draw: function () {
      var cells = '';
      for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) {
        var x = 90 + (c - r) * 14, y = 62 + (c + r) * 7;
        cells += '<path d="M' + x + ' ' + y + 'l14 7-14 7-14-7z" fill="' + ((r + c) % 2 ? C.walnut : C.ivory2) + '" opacity="' + ((r + c) % 2 ? 1 : .9) + '"/>';
      }
      return shadow(90, 96, 66, 5) +
        '<path d="M90 60l60 30-60 30-60-30z" transform="translate(0 -3)" fill="' + C.walnut2 + '"/>' +
        '<path d="M30 87v4l60 30 60-30v-4l-60 30z" transform="translate(0 -3)" fill="' + C.walnut3 + '"/>' +
        '<g transform="translate(0 -6)">' + cells + '</g>' +
        '<path d="M90 57l60 30M90 57 30 87" transform="translate(0 0)" stroke="' + C.brass3 + '" stroke-width=".8" opacity=".7"/>' +
        // 騎士（象牙）
        '<g transform="translate(78 0)"><ellipse cx="0" cy="83" rx="13" ry="4.5" fill="' + C.ivory3 + '"/><path d="M-12 82c0-5 3-6 5-7h14c2 1 5 2 5 7z" fill="url(#ivory§)"/>' +
        '<path d="M-8 75c1-9 4-13 2-19-4 2-8 1-9-2 2-6 7-12 15-15l1-5 4 4c7 4 9 14 6 24-1 5 0 9 1 13z" fill="url(#ivory§)" stroke="' + C.ivory3 + '" stroke-width=".7"/>' +
        '<circle cx="2" cy="44" r="1.2" fill="' + C.ink + '"/><path d="M8 40c4 4 5 12 3 22" fill="none" stroke="' + C.brass3 + '" stroke-width=".9"/></g>' +
        // 兵（胡桃木＋黃銅頭）
        '<g transform="translate(114 6)"><ellipse cx="0" cy="83" rx="8" ry="3" fill="' + C.walnut2 + '"/><path d="M-7 82c0-4 2-5 4-6l1-12h4l1 12c2 1 4 2 4 6z" fill="url(#wood§)"/><circle cx="0" cy="60" r="6" fill="url(#brass§)"/><path d="M-4 66h8" stroke="' + C.brass3 + '" stroke-width="2" stroke-linecap="round"/></g>';
    } },
    // 劇情推理：燭台＋封蠟信（燭火是畫面上的暖光點）
    mystery: { vb: '0 0 120 100', draw: function () {
      return '<radialGradient id="flame§" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="' + C.glow + '" stop-opacity=".55"/><stop offset="1" stop-color="' + C.glow + '" stop-opacity="0"/></radialGradient>'.replace(/§/g, '§') +
        shadow(60, 95, 36, 4) +
        '<circle cx="40" cy="30" r="26" fill="url(#flame§)" class="bgc-flame-glow"/>' +
        '<g transform="rotate(6 80 84)"><rect x="60" y="72" width="40" height="24" rx="1.5" fill="url(#ivory§)" stroke="' + C.ivory3 + '" stroke-width=".8"/><path d="M60 72l20 13 20-13" fill="none" stroke="' + C.ivory3 + '" stroke-width=".9"/>' +
        '<circle cx="80" cy="85" r="5" fill="' + C.wax + '"/><path d="M77.5 85h5M80 82.5v5" stroke="rgba(255,220,200,.45)" stroke-width=".9"/></g>' +
        '<path d="M28 95h24l-4-4H32z" fill="url(#brass§)"/><path d="M38 91V58h4v33z" fill="url(#brass§)"/><path d="M31 58h18l-2 3H33z" fill="url(#brass§)"/>' +
        '<rect x="35" y="36" width="10" height="22" rx="1.5" fill="url(#ivory§)"/><path d="M36 40c2 1 2 6 1 9" stroke="' + C.ivory3 + '" stroke-width="1" fill="none"/>' +
        '<path d="M40 36v-3" stroke="' + C.ink + '" stroke-width="1"/><path class="bgc-flame" d="M40 21c4 5 4 9 0 12-4-3-4-7 0-12z" fill="' + C.glow + '"/><path d="M40 26c1.6 2 1.6 4 0 5.6-1.6-1.6-1.6-3.6 0-5.6z" fill="#FFF4DC"/>';
    } },
    // 角色扮演：二十面骰＋地圖卷軸
    rpg: { vb: '10 24 104 76', draw: function () {
      return shadow(60, 95, 40, 4) +
        '<g transform="rotate(-6 58 84)"><rect x="34" y="78" width="60" height="14" rx="7" fill="url(#ivory§)" stroke="' + C.ivory3 + '" stroke-width=".8"/>' +
        '<ellipse cx="94" cy="85" rx="4" ry="7" fill="' + C.ivory2 + '" stroke="' + C.ivory3 + '" stroke-width=".8"/><path d="M42 85c6-4 10 3 16-1s9 2 14-1" fill="none" stroke="' + C.sage3 + '" stroke-width="1" stroke-dasharray="2 2"/>' +
        '<path d="M76 81l3 3m0-3-3 3" stroke="' + C.wax + '" stroke-width="1"/><path d="M30 84h4M30 88h4" stroke="' + C.brass3 + '" stroke-width="1"/></g>' +
        '<g transform="translate(46 54)"><path d="M0-24 21-12v24L0 24-21 12v-24z" fill="' + C.sage2 + '"/>' +
        '<path d="M0-24 21-12 0-6-21-12z" fill="' + C.sage + '"/><path d="M-21-12 0-6-12 14-21 12z" fill="' + C.sage3 + '"/><path d="M21-12 0-6 12 14 21 12z" fill="#73876B"/>' +
        '<path d="M0-6-12 14H12z" fill="' + C.sage2 + '"/><path d="M-12 14 0 24 12 14" fill="' + C.sage3 + '"/>' +
        '<path d="M0-24 21-12v24L0 24-21 12v-24zM0-6-12 14H12zM0-6 0-24M-21-12 0-6 21-12M-12 14-21 12M12 14 21 12M-12 14 0 24 12 14" fill="none" stroke="rgba(240,246,230,.45)" stroke-width=".8" stroke-linejoin="round"/>' +
        '<text x="0" y="9" text-anchor="middle" font-family="Georgia,serif" font-size="9" fill="' + C.ink + '">20</text></g>';
    } },
    // 經營競爭：亮著窗的小洋樓＋一疊籌碼
    economy: { vb: '8 30 120 70', draw: function () {
      var chips = '';
      for (var i = 0; i < 5; i++) chips += '<ellipse cx="98" cy="' + (92 - i * 4.2) + '" rx="13" ry="4.5" fill="' + (i % 2 ? C.sage2 : 'url(#brass§)') + '" stroke="' + C.brass4 + '" stroke-width=".6"/>';
      chips += '<ellipse cx="98" cy="' + (92 - 5 * 4.2) + '" rx="13" ry="4.5" fill="url(#brass§)"/><ellipse cx="98" cy="' + (92 - 5 * 4.2) + '" rx="8" ry="2.6" fill="none" stroke="' + C.brass3 + '" stroke-width=".8"/>';
      return shadow(64, 95, 50, 4) +
        '<path d="M24 95V58l22-14 22 14v37z" fill="' + C.ivory2 + '"/><path d="M46 44l22 14v37H46z" fill="' + C.ivory3 + '"/>' +
        '<path d="M20 60 46 40l26 20" fill="none" stroke="' + C.walnut3 + '" stroke-width="5" stroke-linejoin="round"/><path d="M20 60 46 40l26 20" fill="none" stroke="' + C.brass3 + '" stroke-width="1"/>' +
        '<rect x="56" y="38" width="6" height="12" fill="' + C.walnut3 + '"/>' +
        '<rect x="30" y="62" width="9" height="10" fill="' + C.glow + '" class="bgc-window"/><rect x="53" y="62" width="9" height="10" fill="' + C.glow + '" opacity=".75" class="bgc-window"/>' +
        '<path d="M34.5 62v10M30 67h9M57.5 62v10M53 67h9" stroke="' + C.walnut + '" stroke-width="1"/>' +
        '<path d="M40 95V81a6 6 0 0 1 12 0v14z" fill="' + C.walnut + '"/><circle cx="49" cy="88" r=".9" fill="' + C.brass2 + '"/>' +
        '<path d="M18 95c2-6 6-7 8-5M70 95c1-5 4-6 6-4" stroke="' + C.sage2 + '" stroke-width="3" stroke-linecap="round" fill="none"/>' +
        '<rect x="22" y="52" width="10" height="3" rx="1" fill="url(#brass§)" transform="rotate(-33 27 53)" opacity=".9"/>' +
        chips;
    } },
    // 原創工坊：攤開的藍圖＋圓規
    workshop: { vb: '10 18 104 82', draw: function () {
      var grid = '';
      for (var i = 1; i < 8; i++) grid += '<path d="M' + (24 + i * 9) + ' 60v34M24 ' + (60 + i * 4.6) + 'h72" stroke="rgba(230,240,235,.16)" stroke-width=".6"/>';
      return shadow(60, 95, 44, 4) +
        '<g transform="skewX(-8) translate(10 0)"><rect x="24" y="60" width="72" height="34" rx="1.5" fill="#4E6460"/>' + grid +
        '<path d="M48 70l9-5 9 5v10l-9 5-9-5z" fill="none" stroke="#E6EEE6" stroke-width="1"/><path d="M57 65v20M48 70l18 10M66 70 48 80" stroke="#E6EEE6" stroke-width=".5" opacity=".6"/>' +
        '<path d="M74 86h16M74 89h10" stroke="#E6EEE6" stroke-width=".8" opacity=".7"/></g>' +
        '<rect x="20" y="88" width="8" height="8" rx="4" fill="#5B7470" stroke="#3B4D49" stroke-width=".6"/>' +
        '<g transform="translate(86 26) rotate(16)"><circle cx="0" cy="0" r="4" fill="url(#brass§)"/><path d="M0-4v-6" stroke="' + C.brass3 + '" stroke-width="2" stroke-linecap="round"/>' +
        '<path d="M-1.5 3-12 58M1.5 3 9 58" stroke="url(#brass§)" stroke-width="2.6" stroke-linecap="round"/><path d="M-12 58l-1 6M9 58l.6 5" stroke="' + C.ivory3 + '" stroke-width="1.2" stroke-linecap="round"/>' +
        '<path d="M-7 30h11" stroke="' + C.brass3 + '" stroke-width="1"/></g>';
    } }
  };

  function object(cat, o) {
    var d = OBJ[cat] || OBJ.workshop, uid = (o && o.uid) || ('o' + (++object.n));
    return svg(d.vb, uid, '', common(), d.draw());
  }
  object.n = 0;
  function ratio(cat) { var d = OBJ[cat] || OBJ.workshop, v = d.vb.split(' '); return (+v[2]) / (+v[3]); }

  // ───────── 推薦對局的小棋盤 ─────────
  function board(gameId, o) {
    var uid = (o && o.uid) || ('b' + (++object.n));
    if (gameId === 'gomoku') {
      var g = '', st = '', n = 9, s = 10, x0 = 15, y0 = 15;
      for (var i = 0; i < n; i++) g += '<path d="M' + x0 + ' ' + (y0 + i * s) + 'h' + ((n - 1) * s) + 'M' + (x0 + i * s) + ' ' + y0 + 'v' + ((n - 1) * s) + '"/>';
      [[4, 4, 1], [4, 5, 0], [3, 5, 1], [5, 3, 0], [2, 6, 1], [5, 5, 0], [3, 3, 0], [5, 4, 1]].forEach(function (p) {
        st += '<circle cx="' + (x0 + p[0] * s) + '" cy="' + (y0 + p[1] * s) + '" r="4.2" fill="url(#' + (p[2] ? 'blk' : 'wht') + '§)"/>';
      });
      return svg('0 0 110 110', uid, '', '<linearGradient id="bd§" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C9A774"/><stop offset="1" stop-color="#9C7A4B"/></linearGradient><radialGradient id="blk§" cx=".35" cy=".3" r=".7"><stop offset="0" stop-color="#5A5A52"/><stop offset="1" stop-color="#101210"/></radialGradient><radialGradient id="wht§" cx=".35" cy=".3" r=".7"><stop offset="0" stop-color="#FFFDF4"/><stop offset="1" stop-color="#CFC6B0"/></radialGradient>',
        '<rect x="3" y="3" width="104" height="104" rx="4" fill="url(#bd§)"/><g stroke="rgba(50,35,15,.55)" stroke-width=".7">' + g + '</g><circle cx="55" cy="55" r="1.4" fill="rgba(50,35,15,.7)"/>' + st);
    }
    if (gameId === 'othello') {
      var q = '', d2 = '';
      for (var r = 0; r < 6; r++) for (var c = 0; c < 6; c++) q += '<rect x="' + (7 + c * 16) + '" y="' + (7 + r * 16) + '" width="15" height="15" rx="1" fill="' + ((r + c) % 2 ? '#2E4A3C' : '#33523F') + '"/>';
      [[2, 2, 0], [3, 3, 0], [2, 3, 1], [3, 2, 1], [1, 2, 1], [4, 3, 0], [3, 1, 1]].forEach(function (p) { d2 += '<circle cx="' + (14.5 + p[0] * 16) + '" cy="' + (14.5 + p[1] * 16) + '" r="6" fill="url(#' + (p[2] ? 'blk' : 'wht') + '§)"/>'; });
      return svg('0 0 110 110', uid, '', '<radialGradient id="blk§" cx=".35" cy=".3" r=".7"><stop offset="0" stop-color="#5A5A52"/><stop offset="1" stop-color="#101210"/></radialGradient><radialGradient id="wht§" cx=".35" cy=".3" r=".7"><stop offset="0" stop-color="#FFFDF4"/><stop offset="1" stop-color="#CFC6B0"/></radialGradient>',
        '<rect x="3" y="3" width="104" height="104" rx="5" fill="#1C2A22" stroke="' + C.brass3 + '" stroke-width="1"/>' + q + d2);
    }
    if (o && o.ring) {
      // 規則圖專案的環形棋盤：一圈 36 格（每邊 10 格）、分區色、幾棟小樓、中央廣場
      var cols = ['#B4556B', '#8E7650', '#5E7F6A', '#6F6A8E', '#A2744A', '#4F7486'], t = '', bl = '', n2 = 10, sz = 9.2, x1 = 9;
      var pos = function (k) { var e = Math.floor(k / (n2 - 1)), i2 = k % (n2 - 1); return e === 0 ? [i2, 0] : e === 1 ? [n2 - 1, i2] : e === 2 ? [n2 - 1 - i2, n2 - 1] : [0, n2 - 1 - i2]; };
      for (var k = 0; k < (n2 - 1) * 4; k++) {
        var pp = pos(k), x = x1 + pp[0] * sz, y = x1 + pp[1] * sz, corner = k % (n2 - 1) === 0;
        t += '<rect x="' + (x + .6).toFixed(1) + '" y="' + (y + .6).toFixed(1) + '" width="' + (sz - 1.2).toFixed(1) + '" height="' + (sz - 1.2).toFixed(1) + '" rx="1.2" fill="' + (corner ? '#E3CC9A' : cols[Math.floor(k / 6) % cols.length]) + '" opacity="' + (corner ? '.9' : '.78') + '"/>';
        if (!corner && (k * 7) % 5 === 1) bl += '<path d="M' + (x + 2).toFixed(1) + ' ' + (y + sz - 2).toFixed(1) + 'v-4l2.6-2.4 2.6 2.4v4z" fill="#EFE7D3" opacity=".92"/><rect x="' + (x + 3.9).toFixed(1) + '" y="' + (y + sz - 4.4).toFixed(1) + '" width="1.4" height="1.6" fill="#E9B85C"/>';
      }
      return svg('0 0 110 110', uid, '', '<radialGradient id="pl§" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#2E4438"/><stop offset="1" stop-color="#18241F"/></radialGradient>',
        '<rect x="3" y="3" width="104" height="104" rx="6" fill="url(#pl§)" stroke="' + C.brass3 + '" stroke-width="1"/>' + t + bl +
        '<circle cx="55" cy="55" r="15" fill="none" stroke="' + C.brass3 + '" stroke-width=".8" stroke-dasharray="2 2.4"/><circle cx="55" cy="55" r="5.2" fill="#B4556B"/><circle cx="55" cy="55" r="2.4" fill="#E9A9B4"/>' +
        '<path d="M40 64l4-6 4 6M62 46l4-6 4 6" stroke="#8FA487" stroke-width="1.4" fill="none" stroke-linecap="round"/>');
    }
    var cat = (o && o.category) || 'card';
    return object(cat, { uid: uid });
  }

  root.BGClub = root.BGClub || {};
  root.BGClub.art = { object: object, board: board, ratio: ratio, COLORS: C };
})(window);
