/* 月夜狼人 · 身份卡（一般 script，載入後是 window.WWCards；不依賴其他檔案）
 *
 * 每一種身份一張高清卡面：哥德式尖拱窗裡是角色立繪（assets/werewolf/cards/<id>.webp），下面是徽記、名字與能力，
 * 底色跟著陣營走（好人＝夜藍、狼人＝酒紅、第三方＝紫）。卡面是用 canvas 畫出來的（600×972），所以放大也清楚。
 *
 * 卡背全場只有一張（狼月）：同一場對局裡每個人的身份卡都用同一個圖，不可能從背面看出身份；抽到之後翻開才看得到正面。
 *
 * 用法（werewolf.js 的 tarot()／cardBack() 已經接好）：
 *   <div class="ww-tarot" data-wwcard="seer">…原本的 CSS 卡面…</div>     正面
 *   <div class="ww-tarot back" data-wwcard="back">…</div>                 卡背
 *   WWCards.watch(root)      root 底下只要出現帶 data-wwcard 的元素，就把畫好的卡面設成它的背景並加上 .hd
 *                            （畫不出來或圖載不到時什麼都不做，原本的 CSS 卡面照樣顯示）
 *   WWCards.warm(ids)        先在背景把這幾張畫好（預設：卡背）
 *   WWCards.url(id) → Promise<blob 網址>      WWCards.peek(id) → 已經畫好的網址或 null
 *   WWCards.CARDS / WWCards.ORDER             20 種身份（＋引擎裡的狼王）的資料：{ id, zh, en, faction, skill, playable }
 */
(function () {
  'use strict';
  if (window.WWCards) return;
  var BASE = (function () { var s = document.currentScript && document.currentScript.src; try { return new URL('../assets/werewolf/cards/', s || location.href).href; } catch (e) { return '../assets/werewolf/cards/'; } })();
  var W = 600, H = 972;
  var SERIF = '"Noto Serif TC", "Songti TC", "Source Han Serif TC", "PMingLiU", "STSong", Georgia, serif';
  var LATIN = '"WarmthLatin", "Cormorant Garamond", "Cormorant", Didot, "Bodoni 72", Georgia, "Times New Roman", serif';

  // 徽記：和介面圖示同一套畫法（24×24、只有線條）
  var SIG = {
    seer: '<path d="M2.8 12c2.6-4.4 5.7-6.6 9.2-6.6s6.6 2.2 9.2 6.6c-2.6 4.4-5.7 6.6-9.2 6.6S5.4 16.4 2.8 12z"/><circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r=".9"/><path d="M12 1.8v1.8M5.4 3.9l1 1.4M18.6 3.9l-1 1.4"/>',
    witch: '<path d="M9.5 2.8h5M10.4 2.8v5.1L5.6 16.4a3.6 3.6 0 0 0 3.1 5.3h6.6a3.6 3.6 0 0 0 3.1-5.3l-4.8-8.5V2.8"/><path d="M7.2 14.2c2.2-1 4.4 1 6.6 0s3-.4 3 0"/><circle cx="10.6" cy="17.6" r=".7"/><circle cx="13.6" cy="18.8" r=".5"/>',
    hunter: '<circle cx="12" cy="12" r="7.2"/><circle cx="12" cy="12" r="2.6"/><path d="M12 1.8v5M12 17.2v5M1.8 12h5M17.2 12h5"/>',
    guard: '<path d="M12 2.6l7.6 3v6.2c0 4.7-3.2 8-7.6 9.6-4.4-1.6-7.6-4.9-7.6-9.6V5.6z"/><path d="M12 6.6v11M7.8 10.8h8.4"/>',
    idiot: '<path d="M3.4 10.2c3.4-.4 5.4 2 8.6 2s5.2-2.4 8.6-2l-2.2 8.6H5.6z"/><circle cx="3.4" cy="8.2" r="1.4"/><circle cx="20.6" cy="8.2" r="1.4"/><circle cx="12" cy="5.4" r="1.4"/><path d="M6.4 9.2L12 6.8l5.6 2.4M5 21.2h14"/>',
    villager: '<path d="M12 2.6c1.8 2.3 1.8 3.7 0 5.3-1.8-1.6-1.8-3-0-5.3z"/><path d="M8.6 9.6h6.8l.8 9.6H7.8z"/><path d="M8.2 14.2h7.6M6 21.4h12"/>',
    knight: '<path d="M12 2.4l1.8 2.4v9.4h-3.6V4.800z"/><path d="M7.600 14.200h8.800M12 14.200v5.200"/><circle cx="12" cy="20.600" r="1.200"/>',
    dreamer: '<circle cx="12" cy="9" r="6.200"/><path d="M12 2.800v12.400M5.800 9h12.400M7.600 4.600l8.800 8.800M16.400 4.600l-8.800 8.800"/><path d="M8.400 14.200v5.400M12 15.200v6.200M15.600 14.200v5.400"/>',
    gravedigger: '<path d="M6.600 20.600V9.400a5.400 5.400 0 0 1 10.800 0v11.200z"/><path d="M12 8v6M9.800 10.200h4.400M4 20.600h16"/>',
    magician: '<path d="M7.400 16.400V6.200c3-1 6.200-1 9.200 0v10.200"/><path d="M3.600 16.400c5.600 2 11.200 2 16.800 0"/><path d="M7.400 12.800c3 .8 6.200.8 9.200 0"/><path d="M19.400 2.600l.5 1.300 1.300.5-1.300.5-.5 1.300-.5-1.300-1.300-.5 1.300-.5z"/>',
    wolf: '<path d="M4.4 3.2l3.6 5.4h8l3.6-5.4 1.2 8.4-3.2 5.6L12 21.2l-5.6-4-3.2-5.6z"/><path d="M9 12.2l1.4.9M15 12.2l-1.4.9M10.8 16.4h2.4L12 17.8z"/>',
    wolfking: '<path d="M4.4 6.2l3.6 4.6h8l3.6-4.6 1.2 7.6-3.2 4.8L12 22l-5.600-3.400-3.200-4.800z"/><path d="M8.200 5.200l1.600 1.600L12 3.200l2.200 3.600 1.600-1.600-.8 3.600H9z"/><path d="M9.200 14l1.300.8M14.800 14l-1.300.8M10.800 17.600h2.400L12 18.800z"/>',
    whitewolf: '<path d="M4.600 7.400l3.400 4h8l3.400-4 1 6.600-3 4.600L12 21.600l-5.400-3-3-4.600z"/><path d="M7 5.400l2 1.800 3-4.400 3 4.400 2-1.800-.8 3.200H7.800z"/><circle cx="12" cy="1.700" r=".7"/><path d="M9.200 14l1.300.8M14.800 14l-1.300.8"/>',
    wolfbeauty: '<path d="M12 12.600c-3.400 0-5.200-2-5.200-4.600 0-1.600 1-3 2.400-3.600.4-1.200 1.500-2 2.800-2s2.400.8 2.800 2c1.400.6 2.400 2 2.400 3.600 0 2.600-1.800 4.600-5.200 4.600z"/><path d="M9.600 7.600c.6-1.200 1.400-1.800 2.400-1.800s1.800.6 2.400 1.800c-.4 1.400-1.200 2.200-2.400 2.200s-2-.8-2.400-2.200z"/><path d="M12 12.600v9M12 17c-2.200 0-3.600-1-4.200-2.800M12 19c2 0 3.400-.8 4-2.400"/>',
    dreadknight: '<path d="M5.400 20.400V10.600a6.600 6.600 0 0 1 13.200 0v9.800l-3.400-1.800-3.200 2.600-3.200-2.600z"/><path d="M5.400 11.600h13.200M12 11.600v6.600M8.400 14.400h2M13.600 14.400h2"/><path d="M12 4V1.800"/>',
    gargoyle: '<path d="M12 8.400c-1.200-2.600-3.400-4.200-6.600-4.800-1.200 3.200-2 6.600-1.400 10.200 1.200-1.400 2.400-2 3.800-1.800.4 1.600 1.200 2.800 2.400 3.600L12 13.400l1.800 2.200c1.200-.8 2-2 2.400-3.600 1.400-.2 2.600.4 3.800 1.800.6-3.600-.2-7-1.400-10.200-3.200.6-5.400 2.200-6.600 4.800z"/><path d="M10.200 15.600L12 21.400l1.800-5.800"/><circle cx="12" cy="6" r="1.400"/>',
    wolfwitch: '<path d="M15.600 3.200a8.800 8.800 0 1 0 5.200 12.400A7 7 0 0 1 15.600 3.200z"/><path d="M17.800 6.600l.7 1.700 1.700.7-1.700.7-.7 1.700-.7-1.700-1.700-.7 1.700-.7z"/><path d="M7.200 12.600l1.300.8M12.400 12.600l-1.300.8M8.800 16.200h2L9.800 17.400z"/>',
    cupid: '<path d="M12 20.400C6.600 16.600 3.800 13.400 3.800 9.800a4.200 4.200 0 0 1 8.200-1.400 4.200 4.200 0 0 1 8.200 1.400c0 3.600-2.800 6.800-8.200 10.600z"/><path d="M3.200 20.800L20.800 3.200M20.800 3.200h-4.400M20.800 3.200v4.400M3.200 20.800l1-3.400M3.200 20.800l3.400-1"/>',
    thief: '<circle cx="7.400" cy="7.400" r="3.600"/><path d="M10 10l10.400 10.400M16.400 16.400l2-2M18.600 18.600l1.600-1.600"/><circle cx="16.600" cy="7.400" r="3.600"/><path d="M14 10L3.600 20.400M7.600 16.400l-2-2M5.400 18.600l-1.600-1.600"/>',
    piper: '<path d="M9 17.400V4.600l9.400-2v12.200"/><circle cx="6.600" cy="17.400" r="2.400"/><circle cx="16" cy="14.800" r="2.400"/><path d="M9 8.400l9.400-2"/><path d="M3.400 21.600h17.200"/>',
    fox: '<path d="M3.600 3.400l5 4.400h6.800l5-4.400.4 8.200L12 21.400 3.200 11.600z"/><path d="M8.400 12.200l1.600.6M15.600 12.200l-1.600.6M11 17.200h2l-1 1.400z"/><path d="M3.200 11.600L8 16M20.800 11.600L16 16"/>'
  };
  // 20 種身份（順序＝圖鑑的順序）。art＝立繪檔名（沒寫就用 id）；fy＝立繪裁切時臉大概在多高（0＝最上面）
  var CARDS = {
    villager: { zh: '平民', en: 'VILLAGER', faction: 'good', skill: '沒有夜間技能，靠發言、推理與投票找出狼人。' },
    seer: { zh: '預言家', en: 'SEER', faction: 'good', skill: '每晚查驗一名玩家，得知他是好人還是狼人。' },
    witch: { zh: '女巫', en: 'WITCH', faction: 'good', skill: '一瓶解藥、一瓶毒藥，整局各能用一次。' },
    guard: { zh: '守衛', en: 'GUARDIAN', faction: 'good', skill: '每晚守護一名玩家，不能連續兩晚守同一人。' },
    hunter: { zh: '獵人', en: 'HUNTER', faction: 'good', skill: '出局時可以開槍，帶走一名玩家。' },
    idiot: { zh: '白痴', en: 'FOOL', faction: 'good', skill: '被放逐時翻牌留在場上，但從此失去投票權。' },
    knight: { zh: '騎士', en: 'KNIGHT', faction: 'good', skill: '白天可以發起一次決鬥：對方是狼人就立刻出局。' },
    dreamer: { zh: '攝夢人', en: 'DREAMER', faction: 'good', skill: '每晚選一名玩家，得知他當晚是否受特殊能力影響。' },
    gravedigger: { zh: '守墓人', en: 'GRAVEDIGGER', faction: 'good', skill: '夜晚得知上一輪被放逐者屬於哪個陣營。' },
    magician: { zh: '魔術師', en: 'MAGICIAN', faction: 'good', skill: '每晚可以交換兩名玩家的夜間技能目標。' },
    wolf: { zh: '狼人', en: 'WEREWOLF', faction: 'wolf', skill: '每晚與狼隊友密談，共同襲擊一名玩家。' },
    wolfking: { zh: '狼王', en: 'WOLF KING', faction: 'wolf', art: 'whitewolf', skill: '與狼人同行；出局時可以開槍帶走一名玩家。' },
    whitewolf: { zh: '白狼王', en: 'WHITE WOLF KING', faction: 'wolf', skill: '狼人陣營；擁有一次額外的強制淘汰能力。' },
    wolfbeauty: { zh: '狼美人', en: 'WOLF BEAUTY', faction: 'wolf', skill: '每晚魅惑一名玩家；自己出局時對方一同出局。' },
    dreadknight: { zh: '惡靈騎士', en: 'DREAD KNIGHT', faction: 'wolf', skill: '干擾查驗類的技能，讓對方得到錯誤的結果。' },
    gargoyle: { zh: '石像鬼', en: 'GARGOYLE', faction: 'wolf', skill: '每晚可以查驗一名玩家的身份。' },
    wolfwitch: { zh: '狼巫', en: 'WOLF WITCH', faction: 'wolf', skill: '可以驗出場上是否存在特定的神職。' },
    cupid: { zh: '丘比特', en: 'CUPID', faction: 'third', skill: '開局連結兩名玩家成為戀人，從此同生共死。' },
    thief: { zh: '盜賊', en: 'THIEF', faction: 'third', skill: '開局從兩張備選身份裡挑一張，作為自己的身份。' },
    piper: { zh: '吹笛者', en: 'PIED PIPER', faction: 'third', skill: '每晚魅惑玩家；所有存活者都被魅惑時獨自獲勝。' },
    fox: { zh: '狐狸', en: 'FOX', faction: 'third', skill: '達成特定的存活條件後，獨立獲勝。' }
  };
  var ORDER = ['villager', 'seer', 'witch', 'guard', 'hunter', 'idiot', 'knight', 'dreamer', 'gravedigger', 'magician', 'wolf', 'wolfking', 'whitewolf', 'wolfbeauty', 'dreadknight', 'gargoyle', 'wolfwitch', 'cupid', 'thief', 'piper', 'fox'];
  ORDER.forEach(function (id) { CARDS[id].id = id; });
  var FACTION = {
    good: { zh: '好人陣營', en: 'VILLAGE', a: '#1b2747', b: '#0b1020', glow: 'rgba(120,150,255,.20)', ink: '#aebcf0' },
    wolf: { zh: '狼人陣營', en: 'WEREWOLVES', a: '#451320', b: '#17060b', glow: 'rgba(255,110,130,.20)', ink: '#f0a6b2' },
    third: { zh: '第三方', en: 'THIRD PARTY', a: '#33204a', b: '#120a1e', glow: 'rgba(200,140,255,.20)', ink: '#d2b6f2' }
  };

  // ---------- 畫圖的小工具 ----------
  function gold(x, y0, y1) { var g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#f6e7bd'); g.addColorStop(0.45, '#d3b377'); g.addColorStop(1, '#94743f'); return g; }
  function rr(x, l, t, w, h, r) { x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); }
  // 哥德式尖拱窗
  function arch(x, l, t, r, b, spring) { x.beginPath(); x.moveTo(l, b); x.lineTo(l, spring); x.quadraticCurveTo(l, t + (spring - t) * 0.24, (l + r) / 2, t); x.quadraticCurveTo(r, t + (spring - t) * 0.24, r, spring); x.lineTo(r, b); x.closePath(); }
  function spaced(x, text, cx, y, gap) {          // 置中、字與字之間加間距（不靠 ctx.letterSpacing，舊瀏覽器也一樣）
    var ch = Array.from(text), ws = ch.map(function (c) { return x.measureText(c).width; }), tot = ws.reduce(function (a, b) { return a + b; }, 0) + gap * (ch.length - 1), px = cx - tot / 2;
    x.textAlign = 'left'; ch.forEach(function (c, i) { x.fillText(c, px, y); px += ws[i] + gap; }); x.textAlign = 'center';
    return tot;
  }
  function wrap(x, text, max) {                   // 中文逐字換行，標點不落在行首
    var out = [], line = '';
    Array.from(text).forEach(function (c) {
      if (x.measureText(line + c).width > max && line && '，。；：、！？）」'.indexOf(c) < 0) { out.push(line); line = c; } else line += c;
    });
    if (line) out.push(line);
    if (out.length === 2) {                        // 兩行時排得平均一點：盡量斷在標點後面，不留下孤零零的幾個字
      var all = Array.from(out[0] + out[1]), half = all.length / 2, best = -1;
      for (var i = 2; i < all.length - 2; i++) if ('，、；：'.indexOf(all[i - 1]) >= 0 && (best < 0 || Math.abs(i - half) < Math.abs(best - half))) best = i;
      if (best < 0 || Math.abs(best - half) > all.length * 0.3) best = Math.ceil(half);
      var a = all.slice(0, best).join(''), b = all.slice(best).join('');
      if (x.measureText(a).width <= max && x.measureText(b).width <= max) out = [a, b];
    }
    return out;
  }
  function sigPaths(markup) {                      // '<path d="…"/><circle …/>' → Path2D
    var p = new Path2D(), m, re = /<path d="([^"]+)"\s*\/>|<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"\s*\/>/g;
    while ((m = re.exec(markup))) {
      if (m[1]) p.addPath(new Path2D(m[1]));
      else { var c = new Path2D(); c.arc(+m[2], +m[3], +m[4], 0, Math.PI * 2); p.addPath(c); }
    }
    return p;
  }
  function emblem(x, id, cx, cy, size, stroke, lw) {
    var p = sigPaths(SIG[id] || SIG.villager), s = size / 24;
    x.save(); x.translate(cx - size / 2, cy - size / 2); x.scale(s, s); x.lineWidth = (lw || 1.5) / s * (size / 60); x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = stroke; x.stroke(p); x.restore();
  }
  function corner(x) {                             // 左上角的花飾（其他三個角用鏡射）
    x.beginPath();
    x.moveTo(0, 84); x.bezierCurveTo(2, 40, 40, 2, 84, 0);
    x.moveTo(20, 20); x.bezierCurveTo(36, 16, 48, 26, 46, 40); x.bezierCurveTo(44, 50, 31, 51, 30, 42); x.bezierCurveTo(29, 36, 36, 34, 38, 39);
    x.moveTo(8, 62); x.bezierCurveTo(16, 60, 22, 64, 22, 70);
    x.moveTo(62, 8); x.bezierCurveTo(60, 16, 64, 22, 70, 22);
    x.stroke();
    x.beginPath(); x.moveTo(13, 6); x.lineTo(19, 13); x.lineTo(13, 20); x.lineTo(7, 13); x.closePath(); x.fill();
  }
  function corners(x, m) {
    [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]].forEach(function (c) { x.save(); x.translate(c[0], c[1]); x.scale(c[2], c[3]); corner(x); x.restore(); });
  }
  function grain(x, a) {                           // 一點紙紋，不要太平
    var s = 1234567;
    x.save(); x.globalAlpha = a;
    for (var i = 0; i < 2600; i++) { s = (s * 16807) % 2147483647; var px = s % W; s = (s * 16807) % 2147483647; var py = s % H; x.fillStyle = (i & 1) ? '#fff' : '#000'; x.fillRect(px, py, 1.4, 1.4); }
    x.restore();
  }
  function base(x, a, b, glow) {
    var g = x.createLinearGradient(0, 0, W * 0.3, H); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, W, H);
    var r = x.createRadialGradient(W / 2, H * 0.32, 20, W / 2, H * 0.32, W * 0.9); r.addColorStop(0, glow); r.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = r; x.fillRect(0, 0, W, H);
    grain(x, 0.035);
  }
  function frame(x) {
    x.strokeStyle = gold(x, 0, H); x.fillStyle = gold(x, 0, H);
    x.lineWidth = 3; rr(x, 15, 15, W - 30, H - 30, 30); x.stroke();
    x.lineWidth = 1; x.globalAlpha = 0.6; rr(x, 25, 25, W - 50, H - 50, 23); x.stroke(); x.globalAlpha = 1;
    x.lineWidth = 1.6; corners(x, 34);
  }
  function loadImg(url) { return new Promise(function (res) { var i = new Image(); i.decoding = 'async'; i.onload = function () { res(i); }; i.onerror = function () { res(null); }; i.src = url; }); }
  function cover(x, img, l, t, w, h, fy) {         // 把圖鋪滿一個框（像 CSS 的 object-fit: cover），fy＝垂直方向對準哪裡
    var s = Math.max(w / img.width, h / img.height), dw = img.width * s, dh = img.height * s;
    x.drawImage(img, l + (w - dw) / 2, t + (h - dh) * (fy == null ? 0.3 : fy), dw, dh);
  }

  // ---------- 正面 ----------
  function drawFace(c, img) {
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var x = cv.getContext('2d'), F = FACTION[c.faction] || FACTION.good;
    base(x, F.a, F.b, F.glow);
    // 拱窗：立繪
    var L = 60, R = W - 60, T = 54, B = 660, SP = 246;
    x.save(); arch(x, L, T, R, B, SP); x.clip();
    if (img) cover(x, img, L, T, R - L, B - T, c.fy == null ? 0.15 : c.fy);
    else {                                         // 沒有立繪：放大的徽記
      var bg = x.createRadialGradient(W / 2, 360, 10, W / 2, 360, 330); bg.addColorStop(0, F.glow.replace('.20', '.42')); bg.addColorStop(1, 'rgba(0,0,0,.35)'); x.fillStyle = bg; x.fillRect(L, T, R - L, B - T);
      emblem(x, c.id, W / 2, 360, 250, gold(x, 235, 485), 1.3);
    }
    var sh = x.createLinearGradient(0, B - 190, 0, B); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(6,5,10,.78)'); x.fillStyle = sh; x.fillRect(L, B - 190, R - L, 190);   // 底下壓暗，接名牌
    var vg = x.createRadialGradient(W / 2, 340, 180, W / 2, 340, 420); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.42)'); x.fillStyle = vg; x.fillRect(L, T, R - L, B - T);
    x.restore();
    x.strokeStyle = gold(x, T, B); x.lineWidth = 3.2; arch(x, L, T, R, B, SP); x.stroke();
    x.lineWidth = 1; x.globalAlpha = 0.55; arch(x, L + 9, T + 12, R - 9, B - 9, SP + 4); x.stroke(); x.globalAlpha = 1;
    frame(x);
    // 拱頂的小菱形
    x.fillStyle = gold(x, 30, 60); x.beginPath(); x.moveTo(W / 2, 37); x.lineTo(W / 2 + 9, 48); x.lineTo(W / 2, 59); x.lineTo(W / 2 - 9, 48); x.closePath(); x.fill();
    // 徽記圓牌（壓在拱窗底緣）
    var ey = B;
    x.beginPath(); x.arc(W / 2, ey, 47, 0, Math.PI * 2); var eg = x.createRadialGradient(W / 2, ey - 10, 4, W / 2, ey, 47); eg.addColorStop(0, F.a); eg.addColorStop(1, F.b); x.fillStyle = eg; x.fill();
    x.strokeStyle = gold(x, ey - 47, ey + 47); x.lineWidth = 3; x.stroke();
    x.beginPath(); x.arc(W / 2, ey, 39, 0, Math.PI * 2); x.lineWidth = 1; x.globalAlpha = 0.6; x.stroke(); x.globalAlpha = 1;
    emblem(x, c.id, W / 2, ey, 50, gold(x, ey - 25, ey + 25), 2.0);
    // 名字
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    var n = Array.from(c.zh).length, fs = n <= 2 ? 82 : n === 3 ? 76 : 66;
    x.font = '700 ' + fs + 'px ' + SERIF; x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 12; x.shadowOffsetY = 3;
    var ng = x.createLinearGradient(0, 728, 0, 798); ng.addColorStop(0, '#fbf4e2'); ng.addColorStop(1, '#d9c7a0'); x.fillStyle = ng;
    spaced(x, c.zh, W / 2, 794, n <= 2 ? 26 : n === 3 ? 16 : 8);
    x.shadowColor = 'transparent'; x.shadowBlur = 0; x.shadowOffsetY = 0;
    x.font = '500 23px ' + LATIN; x.fillStyle = '#cdb27c'; spaced(x, c.en, W / 2, 833, 7);
    // 分隔線
    x.strokeStyle = 'rgba(211,179,119,.55)'; x.lineWidth = 1; x.beginPath(); x.moveTo(160, 854); x.lineTo(W / 2 - 14, 854); x.moveTo(W / 2 + 14, 854); x.lineTo(W - 160, 854); x.stroke();
    x.fillStyle = '#d3b377'; x.beginPath(); x.moveTo(W / 2, 847); x.lineTo(W / 2 + 7, 854); x.lineTo(W / 2, 861); x.lineTo(W / 2 - 7, 854); x.closePath(); x.fill();
    // 能力
    x.font = '400 21px ' + SERIF; x.fillStyle = 'rgba(236,228,212,.86)';
    var lines = wrap(x, c.skill || '', 372).slice(0, 2);                     // 寬度留給左右下角的花飾
    lines.forEach(function (ln, i) { x.fillText(ln, W / 2, (lines.length > 1 ? 887 : 901) + i * 28); });
    // 陣營
    x.font = '500 15px ' + SERIF; x.fillStyle = F.ink; spaced(x, F.zh + ' · ' + F.en, W / 2, 945, 4);
    return cv;
  }
  // ---------- 卡背（全場同一張）----------
  function drawBack(img) {
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var x = cv.getContext('2d');
    base(x, '#1a2444', '#0a0e1c', 'rgba(120,150,255,.16)');
    // 細格紋
    x.save(); rr(x, 26, 26, W - 52, H - 52, 22); x.clip(); x.strokeStyle = 'rgba(211,179,119,.10)'; x.lineWidth = 1;
    for (var i = -H; i < W + H; i += 34) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + H, H); x.stroke(); x.beginPath(); x.moveTo(i, H); x.lineTo(i + H, 0); x.stroke(); }
    x.restore();
    // 中央的拱窗：狼月
    var L = 92, R = W - 92, T = 150, B = 822, SP = 372;
    x.save(); arch(x, L, T, R, B, SP); x.clip();
    if (img) cover(x, img, L, T, R - L, B - T, 0.4);
    else {
      var sky = x.createLinearGradient(0, T, 0, B); sky.addColorStop(0, '#1f2c56'); sky.addColorStop(1, '#0b1022'); x.fillStyle = sky; x.fillRect(L, T, R - L, B - T);
      var mg = x.createRadialGradient(W / 2 - 18, 420, 10, W / 2, 440, 150); mg.addColorStop(0, '#fffbe8'); mg.addColorStop(0.7, '#e3d6ad'); mg.addColorStop(1, '#b9a878'); x.fillStyle = mg; x.beginPath(); x.arc(W / 2, 440, 150, 0, Math.PI * 2); x.fill();
      emblem(x, 'wolf', W / 2, 452, 190, '#141a33', 2.2);
    }
    var vg = x.createRadialGradient(W / 2, 470, 150, W / 2, 470, 430); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(4,6,14,.6)'); x.fillStyle = vg; x.fillRect(L, T, R - L, B - T);
    x.restore();
    x.strokeStyle = gold(x, T, B); x.lineWidth = 3.2; arch(x, L, T, R, B, SP); x.stroke();
    x.lineWidth = 1; x.globalAlpha = 0.55; arch(x, L - 10, T - 14, R + 10, B + 10, SP - 4); x.stroke(); x.globalAlpha = 1;
    frame(x);
    // 上下各一個小月相
    x.fillStyle = gold(x, 70, 110);
    [[W / 2, 92], [W / 2, H - 92]].forEach(function (p) {
      x.beginPath(); x.arc(p[0], p[1], 15, 0, Math.PI * 2); x.fill();
      x.save(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(p[0] + 8, p[1] - 3, 13, 0, Math.PI * 2); x.fill(); x.restore();
      [-46, 46].forEach(function (dx) { x.beginPath(); x.moveTo(p[0] + dx, p[1] - 5); x.lineTo(p[0] + dx + 5, p[1]); x.lineTo(p[0] + dx, p[1] + 5); x.lineTo(p[0] + dx - 5, p[1]); x.closePath(); x.fill(); });
    });
    // destination-out 會把底色挖掉：補回底色
    x.save(); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#10162c'; x.fillRect(0, 0, W, H); x.restore();
    return cv;
  }

  // ---------- 快取與套用 ----------
  var urls = {}, pending = {};
  function fontsReady() { try { return document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, new Promise(function (r) { setTimeout(r, 1200); })]) : Promise.resolve(); } catch (e) { return Promise.resolve(); } }
  function toUrl(cv) { return new Promise(function (res) { try { cv.toBlob(function (b) { res(b ? URL.createObjectURL(b) : null); }, 'image/jpeg', 0.92); } catch (e) { res(null); } }); }
  function url(id) {
    if (urls[id]) return Promise.resolve(urls[id]);
    if (pending[id]) return pending[id];
    var c = id === 'back' ? null : CARDS[id];
    if (id !== 'back' && !c) return Promise.resolve(null);
    pending[id] = Promise.all([loadImg(BASE + (id === 'back' ? 'back' : (c.art || id)) + '.webp'), fontsReady()]).then(function (r) {
      var cv; try { cv = id === 'back' ? drawBack(r[0]) : drawFace(c, r[0]); } catch (e) { return null; }
      return toUrl(cv);
    }).then(function (u) { delete pending[id]; if (u) urls[id] = u; return u; });
    return pending[id];
  }
  function paintOne(el) {
    var id = el.getAttribute('data-wwcard'); if (!id || el.__wwcard === id) return;
    var set = function (u) { if (!u || el.getAttribute('data-wwcard') !== id) return; el.__wwcard = id; el.style.backgroundImage = 'url("' + u + '")'; el.classList.add('hd'); };
    if (urls[id]) set(urls[id]); else url(id).then(set);
  }
  function paint(root) { var list = (root || document).querySelectorAll('[data-wwcard]'); for (var i = 0; i < list.length; i++) paintOne(list[i]); }
  function watch(root) {
    if (!root || root.__wwcards) return; root.__wwcards = true;
    paint(root);
    try { new MutationObserver(function () { paint(root); }).observe(root, { childList: true, subtree: true }); } catch (e) { /* 沒有 MutationObserver：呼叫端自己 paint */ }
  }
  function warm(ids) { (ids || ['back']).forEach(function (id) { url(id); }); }

  window.WWCards = { CARDS: CARDS, ORDER: ORDER, FACTION: FACTION, W: W, H: H, url: url, peek: function (id) { return urls[id] || null; }, paint: paint, watch: watch, warm: warm, draw: function (id, img) { return id === 'back' ? drawBack(img) : drawFace(CARDS[id], img); } };
})();
