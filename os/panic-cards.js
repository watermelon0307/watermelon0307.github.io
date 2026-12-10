/* 失控貓咪 CAT PANIC! · 卡面／卡背／抽牌箱／貓咪插圖（一般 script，載入後是 window.PanicCards；不依賴其他檔案）
 *
 * 美術方向：日系手繪貓咪、無厘頭漫畫、奶油糖果色、誇張表情、復古印刷質感。
 * 每張卡＝一格漫畫：貓咪的姿勢和表情直接說明功能。全部是手寫 SVG（不用 filter、不用 id），
 * 紙紋只在載入時用 canvas 產生一張 96×96 的小雜訊圖，全部卡片共用。
 *
 * 用法：
 *   PanicCards.html({ id: 'c12', k: 'panic' }, { size: 's'|'m'|'l', sel, dim, can, idle, cls })  → 卡面 HTML 字串
 *   PanicCards.back('paw', { cls })        → 卡背（6 種主題，見 THEMES；全部 180° 旋轉對稱）
 *   PanicCards.box({ count, shake, hot, open, cls })  → 中央抽牌堆（紙箱）
 *   PanicCards.art(kind)                   → 該張卡的插圖 SVG（快取）
 *   PanicCards.cat(mood, coat, { head })   → 單獨的貓咪 SVG（表情：idle panic calm sad crown sleep sly …）
 *   PanicCards.icon(kind)                  → 24×24 單色小圖示（currentColor）
 * 尺寸：卡片的寬高來自祖先的 CSS 變數 --cw / --ch（沒有就 72px × 100.8px）；內部全部以 --cw 等比例縮放。
 */
(function () {
  'use strict';
  if (window.PanicCards) return;

  var O = '#4A3328';            // 主線條：深咖啡
  var CREAM = '#FBF3E4';
  var FONT = "'Zen Maru Gothic','Kiwi Maru','Noto Sans TC','PingFang TC',sans-serif";
  var PI = Math.PI;

  /* ───────────── 卡牌資料 ───────────── */
  var CAT_TEXT = '單張沒有效果。兩張相同：隨機抽走指定玩家一張手牌；三張相同：指定玩家和牌名，對方有就交出一張；五種不同：從棄牌堆取回一張牌。';
  // [id, zh, en, count, color, type, tag, quote, text, extra]
  var DEF = [
    ['panic', '失控貓咪', 'PANIC CAT', 5, '#E76D79', 'crisis', '危機', '本喵已經忍無可忍！', '抽到時必須立刻使用救命罐罐，否則淘汰。安撫成功後，秘密把牠放回牌堆任意位置。'],
    ['calm', '救命罐罐', 'CALM DOWN', 8, '#9AC8A0', 'calm', '安撫', '沒有什麼是一個罐罐解決不了的。', '解除一次失控貓咪危機。不能被「才不要喵！」取消。'],
    ['nope', '才不要喵！', 'NOPE', 5, '#E9A9C4', 'counter', '反制', '駁回！下一位！', '取消其他玩家剛打出的功能牌或組合技，也能取消另一張「才不要喵！」。不用等到自己的回合。'],
    ['zoom', '深夜暴走', 'ZOOMIES', 4, '#F1AE72', 'attack', '攻擊', '睡什麼睡，起來陪我玩！', '立刻結束你的回合、不用抽牌；下一位玩家要連續進行兩個回合。'],
    ['dayoff', '拒絕營業', 'DAY OFF', 5, '#9BC9E8', 'skip', '跳過', '本店今日公休。', '不抽牌，結束一個回合。身上有多個待執行回合時，只抵消其中一個。'],
    ['vision', '貓咪預言', 'CAT VISION', 5, '#B6A1DB', 'vision', '預知', '喵已經看見你的未來。', '偷看牌堆最上面三張，不能改變順序，也不會結束回合。'],
    ['shuffle', '紙箱大風吹', 'SHUFFLE', 4, '#F1D581', 'shuffle', '洗牌', '全部重新來過！', '把抽牌堆重新洗勻，大家先前看過的順序全部失效。'],
    ['favor', '交出罐罐！', 'FAVOR', 4, '#F3C9A5', 'favor', '索取', '你應該懂我的意思吧？', '指定一位玩家交給你一張手牌，由對方自己決定交哪張。'],
    ['bottom', '沙發底下', 'UNDER THE SOFA', 2, '#7CC5B8', 'original', '底牌', '這裡怎麼還有東西？', '改抽牌堆最底下那張，然後結束回合。'],
    ['reverse', '尾巴反轉', 'TAIL SPIN', 2, '#7FB7D6', 'original', '反轉', '等等，方向反了！', '反轉出牌方向，不抽牌，結束一個回合。'],
    ['fate', '命運肉球', 'FATE PAW', 2, '#8E86C9', 'original', '命運', '命運由本喵決定。', '偷看牌堆最上面三張，照你想要的順序放回去。'],
    ['target', '指定暴走', 'TARGETED ZOOMIES', 2, '#F29A85', 'original', '指定', '決定了，就是你！', '指定一位其他玩家連續進行兩個回合，你不用抽牌、回合結束。'],
    ['xray', '貓咪透視', 'CAT X-RAY', 2, '#79C29A', 'original', '透視', '你是不是藏了什麼？', '隨機偷看指定玩家的一張手牌（只有你看得到）。'],
    ['clone', '貓咪分身', 'COPYCAT', 2, '#D3A6D8', 'original', '複製', '一隻不夠，那就兩隻！', '複製上一張成功結算的功能牌效果。'],
    ['orange', '橘橘大王', 'KING TANGERINE', 4, '#F2E6D2', 'cat', '角色', '這一區的罐罐都歸本王。', CAT_TEXT, { sym: 'crown', acc: '#EFAE3A', trait: '貪吃' }],
    ['black', '暗夜小黑', 'MIDNIGHT', 4, '#F2E6D2', 'cat', '角色', '月亮出來了，該搗蛋了。', CAT_TEXT, { sym: 'moon', acc: '#7F68B4', trait: '神秘' }],
    ['snow', '棉花雪球', 'SNOWBALL', 4, '#F2E6D2', 'cat', '角色', '抱一下就不痛了喔。', CAT_TEXT, { sym: 'bow', acc: '#78B7E4', trait: '治癒' }],
    ['calico', '三花魔女', 'CALICO WITCH', 4, '#F2E6D2', 'cat', '角色', '變變變——變出小魚乾！', CAT_TEXT, { sym: 'wand', acc: '#E7849F', trait: '魔法' }],
    ['gray', '灰灰博士', 'DR. GRAY', 4, '#F2E6D2', 'cat', '角色', '根據本喵的計算……', CAT_TEXT, { sym: 'glasses', acc: '#62BD93', trait: '智慧' }]
  ];
  var KINDS = [], META = {}, CATS = ['orange', 'black', 'snow', 'calico', 'gray'];
  DEF.forEach(function (d, i) {
    var n = i + 1, m = {
      no: (n < 10 ? '00' : '0') + n, n: n, zh: d[1], en: d[2], count: d[3], color: d[4], type: d[5], tag: d[6], quote: d[7], text: d[8]
    };
    if (d[9]) { m.sym = d[9].sym; m.accent = d[9].acc; m.trait = d[9].trait; }
    KINDS.push(d[0]); META[d[0]] = m;
  });

  /* ───────────── 顏色小工具 ───────────── */
  function hx(h) { h = h.replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mix(a, b, t) {
    var x = hx(a), y = hx(b), o = '#', i, v;
    for (i = 0; i < 3; i++) { v = Math.round(x[i] + (y[i] - x[i]) * t); o += (v < 16 ? '0' : '') + v.toString(16); }
    return o;
  }

  /* ───────────── SVG 小工具（全部回傳字串） ───────────── */
  function r1(v) { return Math.round(v * 10) / 10; }
  function sk(w, st) { return w === 0 ? ' stroke="none"' : ' stroke="' + (st || O) + '" stroke-width="' + (w == null ? 2.2 : w) + '"'; }
  function path(d, f, w, st, ex) { return '<path d="' + d + '" fill="' + (f || 'none') + '"' + sk(w, st) + (ex || '') + '/>'; }
  function line(d, st, w, op) { return '<path d="' + d + '" fill="none" stroke="' + (st || O) + '" stroke-width="' + (w || 2) + '"' + (op != null ? ' opacity="' + op + '"' : '') + '/>'; }
  function circ(x, y, r, f, w, st, ex) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + (f || 'none') + '"' + sk(w, st) + (ex || '') + '/>'; }
  function ell(x, y, rx, ry, f, w, st, ex) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + (f || 'none') + '"' + sk(w, st) + (ex || '') + '/>'; }
  function rect(x, y, w, h, rx, f, sw, st, ex) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + rx + '" fill="' + (f || 'none') + '"' + sk(sw, st) + (ex || '') + '/>'; }
  function grp(tr, inner, cls, op) { return '<g' + (tr ? ' transform="' + tr + '"' : '') + (cls ? ' class="' + cls + '"' : '') + (op != null ? ' opacity="' + op + '"' : '') + '>' + inner + '</g>'; }
  function at(x, y, s, r) { return 'translate(' + x + ' ' + y + ')' + (s != null && s !== 1 ? ' scale(' + s + ')' : '') + (r ? ' rotate(' + r + ')' : ''); }
  function op(v) { return ' opacity="' + v + '"'; }
  function txt(x, y, str, size, fill, ex) {
    return '<text x="' + x + '" y="' + y + '" font-size="' + size + '" font-family="' + FONT + '" font-weight="900" text-anchor="middle" fill="' + (fill || O) + '"' + (ex || '') + '>' + str + '</text>';
  }
  // 雙層線條：先畫粗的深色外框，再畫細一點的填色，做出有描邊的粗線（手腳、尾巴、箭頭）
  function limb(d, f, w) { return line(d, O, w + 3.4) + line(d, f, w); }
  function bg(c) { return rect(-20, -20, 140, 140, 0, c, 0); }

  // 放射集中線（漫畫背景）
  function burst(cx, cy, n, R, f, o) {
    var d = '', i, a, w = PI / n * 0.55;
    for (i = 0; i < n; i++) {
      a = (i / n) * 2 * PI;
      d += 'M' + cx + ',' + cy + 'L' + r1(cx + R * Math.cos(a - w)) + ',' + r1(cy + R * Math.sin(a - w)) + 'L' + r1(cx + R * Math.cos(a + w)) + ',' + r1(cy + R * Math.sin(a + w)) + 'Z';
    }
    return path(d, f, 0, null, o != null ? op(o) : '');
  }
  // 圓周上一圈凸起：fluffy（Q 圓弧）或 spiky（L 尖刺）
  function blob(rx, ry, cy, n, amp, sharp, ph) {
    var d = '', i, a, am, k, x, y;
    for (i = 0; i <= n; i++) {
      a = -PI / 2 + (i / n) * 2 * PI + (ph || 0);
      x = r1(rx * Math.cos(a)); y = r1(cy + ry * Math.sin(a));
      if (i === 0) { d = 'M' + x + ',' + y; continue; }
      am = a - PI / n;
      k = 1 + (typeof amp === 'function' ? amp(am) : amp);
      d += (sharp ? 'L' : 'Q') + r1(rx * k * Math.cos(am)) + ',' + r1(cy + ry * k * Math.sin(am)) + (sharp ? 'L' : ' ') + x + ',' + y;
    }
    return d + 'Z';
  }
  function star5(R, r) {
    var d = '', i, a, rr;
    for (i = 0; i < 10; i++) { a = -PI / 2 + i * PI / 5; rr = i % 2 ? r : R; d += (i ? 'L' : 'M') + r1(rr * Math.cos(a)) + ',' + r1(rr * Math.sin(a)); }
    return d + 'Z';
  }
  var SPARK = 'M0,-6Q1,-1 6,0Q1,1 0,6Q-1,1 -6,0Q-1,-1 0,-6Z';
  var HEART = 'M0,4.2C-7.4,-1 -5.6,-7.6 0,-3.8C5.6,-7.6 7.4,-1 0,4.2Z';
  var DROP = 'M0,-6.4C2.4,-2.6 4.2,0 4.2,2.2A4.2,4.2 0 0 1 -4.2,2.2C-4.2,0 -2.4,-2.6 0,-6.4Z';
  var STAR = star5(6, 2.7);
  function spark(x, y, s, f, cls, w) { return grp(at(x, y, s), path(SPARK, f || '#fff', w == null ? 1.3 : w), cls); }
  function heart(x, y, s, f, r) { return grp(at(x, y, s, r), path(HEART, f || '#F27B93', 1.5) + ell(-2.6, -2.4, 1.2, .8, '#fff', 0, null, op(.8))); }
  function drop(x, y, s, r) { return grp(at(x, y, s, r), path(DROP, '#BFE4F7', 1.4) + ell(-1.4, 1.6, .9, 1.4, '#fff', 0)); }
  function zz(x, y, s) { return grp(at(x, y, s), line('M-3,-3H3L-3,3H3', O, 1.8)); }
  function bang(x, y, s, r, f) { return grp(at(x, y, s, r), path('M-2.2,-10H2.2L1.2,2.4H-1.2Z', f || '#EE5B6B', 1.4) + circ(0, 6.4, 2, f || '#EE5B6B', 1.4)); }
  function qmark(x, y, s, r, f) { return grp(at(x, y, s, r), txt(0, 5, '?', 15, f || '#fff', ' stroke="' + O + '" stroke-width="2.2" paint-order="stroke"')); }
  function fish(x, y, s, r, f) {
    return grp(at(x, y, s, r), path('M-10,0C-6,-6 3,-6.6 7,0C3,6.6 -6,6 -10,0Z', f || '#A9C7DA', 1.6) + path('M6.4,0L12,-5V5Z', f || '#A9C7DA', 1.6) +
      circ(-5.6, -1, 1, O, 0) + line('M-1,-3.4Q1,0 -1,3.4M2.4,-3Q4,0 2.4,3', O, .9, .6));
  }
  // 漂浮的小卡（預言／命運／風吹用）
  function minic(x, y, r, s, mark, f) {
    return grp(at(x, y, s, r), rect(-7, -9.6, 14, 19.2, 2.6, f || '#FFF8EC', 1.8) + rect(-4.8, -7.4, 9.6, 14.8, 1.6, 'none', .9, '#B6A1DB') + (mark || ''));
  }

  /* ───────────── 貓咪 ───────────── */
  var COAT = {
    orange: { f: '#F9B86D', s: '#E3893F', m: '#FFF1DD', ie: '#F6A7A3', eye: O, cr: '#F2A84C', ln: O, tip: '#E3893F' },
    black: { f: '#4B4060', s: '#4B4060', ie: '#9B86BF', eye: '#2B2238', iris: '#F6D766', cr: '#F6D766', ln: '#E8DCF6', tip: '#4B4060', nose: '#E99AB3' },
    snow: { f: '#FFFFFF', s: '#D6E8F6', ie: '#F8BCC8', eye: '#3F5C88', cr: '#93C8F0', ln: O, fluffy: 1, tip: '#E6F1FA' },
    calico: { f: '#FFF9EF', p1: '#F2A257', p2: '#54475A', ie: '#F6AFB8', eye: O, cr: '#E9B65E', ln: O, tip: '#54475A' },
    gray: { f: '#B4BCC8', s: '#8B95A6', m: '#EFF2F6', ie: '#F2B1B6', eye: '#31443A', cr: '#8FD0A0', ln: O, tip: '#8B95A6' }
  };
  var MOOD = {
    idle: { eyes: 'round', mouth: 'w', ears: 'up', blush: 1 },
    panic: { eyes: 'panic', mouth: 'scream', ears: 'alarm', spiky: 1, gloom: 1 },
    calm: { eyes: 'happy', mouth: 'w', ears: 'up', blush: 2 },
    sad: { eyes: 'teary', mouth: 'frown', ears: 'down', blush: 0 },
    crown: { eyes: 'smug', mouth: 'smile', ears: 'up', blush: 1, acc: 'crown' },
    sleep: { eyes: 'closed', mouth: 'w', ears: 'up', blush: 1 },
    sly: { eyes: 'sly', mouth: 'smirk', ears: 'up', blush: 0 },
    disgust: { eyes: 'flat', mouth: 'wavy', ears: 'back', blush: 0 },
    wild: { eyes: 'wild', mouth: 'grin', ears: 'back', blush: 1 },
    dizzy: { eyes: 'spiral', mouth: 'o', ears: 'up', blush: 1 },
    puppy: { eyes: 'sparkle', mouth: 'w', ears: 'tilt', blush: 2 },
    mystic: { eyes: 'mystic', mouth: 'w', ears: 'up', blush: 0 },
    focus: { eyes: 'focus', mouth: 'smirk', ears: 'up', blush: 0 },
    shock: { eyes: 'shock', mouth: 'o', ears: 'up', blush: 0, gloom: 1 },
    curious: { eyes: 'round', mouth: 'o', ears: 'up', blush: 1, look: [-1.4, .2] },
    wink: { eyes: 'wink', mouth: 'smile', ears: 'up', blush: 1 },
    smart: { eyes: 'round', mouth: 'w', ears: 'up', blush: 1, look: [.9, -.9] },
    happy: { eyes: 'happy', mouth: 'smile', ears: 'up', blush: 2 }
  };
  var HEAD = 'M0,-23C18,-23 31,-13 31,3C31,18 18,25 0,25C-18,25 -31,18 -31,3C-31,-13 -18,-23 0,-23Z';
  var FLUFFY = blob(31.6, 24.4, 1.4, 22, function (a) { var c = Math.abs(Math.cos(a)), s = Math.sin(a); return .1 + (s > 0 ? .1 * c : 0); });
  var SPIKY = blob(31.5, 25, 1.6, 17, function (a) { return .16 + .14 * Math.max(0, -Math.sin(a)); }, true);

  function ear(side, C, mode, coat) {
    var rot = mode === 'back' ? -40 : mode === 'down' ? -84 : mode === 'tilt' ? -22 : mode === 'alarm' ? -10 : 0;
    var f = coat === 'calico' ? (side < 0 ? C.p1 : C.p2) : C.f;
    var ie = coat === 'calico' && side > 0 ? '#C98BA6' : C.ie;
    var g = path('M-29,-3C-31,-17 -29,-29 -25.4,-34.2C-23,-37.2 -19,-35.4 -3.6,-22Z', f, 2.4) +
      path('M-24.6,-12C-25.6,-20 -24.9,-26.6 -23.1,-29.6C-21.6,-31.2 -19,-29.6 -9.6,-21.2Z', ie, 0);
    var tr = (side > 0 ? 'scale(-1 1)' : '') + (rot ? ' rotate(' + rot + ' -17 -17)' : '') + (mode === 'down' ? ' translate(-1 7)' : mode === 'alarm' ? ' translate(0 -4.6)' : '');
    return grp(tr, g);
  }
  function eye(t, x, y, side, C, coat, look) {
    var dx = look ? look[0] : 0, dy = look ? look[1] : 0, blk = coat === 'black', s = '';
    var hl = circ(r1(x - 1.3 + dx), r1(y - 1.9 + dy), 1.55, '#fff', 0) + circ(r1(x + 1.5 + dx), r1(y + 1.6 + dy), .75, '#fff', 0);
    var half = function (lid) { // 半閉：上眼瞼線＋半圓瞳孔
      return path('M' + (x - 3.4) + ',' + (y - .6) + 'A3.4,3.4 0 0 0 ' + (x + 3.4) + ',' + (y - .6) + 'Z', blk ? C.iris : C.eye, blk ? 1 : 0) +
        (blk ? ell(x, y + .7, 1.1, 1.9, C.eye, 0) : '') + circ(x - 1, y + .6, .7, '#fff', 0) + line(lid, O, 2.3);
    };
    switch (t) {
      case 'round': case 'focus': case 'teary':
        if (blk) s += ell(x, y, 4.5, 5.1, C.iris, 1.3) + ell(r1(x + dx * .7), r1(y + dy * .7), 1.8, 3.9, C.eye, 0);
        else s += ell(x, y, 4, 4.8, C.eye, 0) + line('M' + (x - 2.6) + ',' + (y + 2.6) + 'q2.6,2 5.2,0', C.cr, 1.3);
        s += hl;
        if (t === 'focus') s += line('M' + (x - 3.4 * side) + ',' + (y - 5.8) + 'L' + (x + 4.8 * side) + ',' + (y - 8.8), O, 2.1);
        if (t === 'teary') s += circ(x + 1.4, y - 1.4, 1.1, '#fff', 0) + line('M' + (x - 3.2 * side) + ',' + (y - 9.2) + 'L' + (x + 4.4 * side) + ',' + (y - 6.8), O, 1.8) +
          path('M' + (x + 2.6 * side) + ',' + (y + 3.6) + 'q' + (1.4 * side) + ',5 ' + (.2 * side) + ',8.6q' + (-1.4 * side) + ',-2 ' + (-.6 * side) + ',-7Z', '#BFE4F7', 1.1);
        return s;
      case 'happy': return line('M' + (x - 4.2) + ',' + (y + 1.8) + 'Q' + x + ',' + (y - 4.6) + ' ' + (x + 4.2) + ',' + (y + 1.8), O, 2.5);
      case 'closed': return line('M' + (x - 4.2) + ',' + (y) + 'Q' + x + ',' + (y + 3.8) + ' ' + (x + 4.2) + ',' + y, O, 2.3) + line('M' + (x - 4.4 * side) + ',' + (y + .2) + 'l' + (-1.6 * side) + ',-1', O, 1.4);
      case 'panic':
        var pr = side < 0 ? 6.8 : 5.9;
        return circ(x, y - .6, pr, '#fff', 1.9) + circ(x + .5 * side, y, 1.5, O, 0);
      case 'shock': return circ(x, y, 4.6, '#fff', 1.6) + circ(x, y + .3, 1.3, O, 0);
      case 'wild':
        var wr = side < 0 ? 5.6 : 4.6;
        return (blk ? circ(x, y, wr + .5, C.iris, 1.3) : circ(x, y, wr, O, 1.2)) + circ(x, y, blk ? wr - 1 : wr, C.eye, 0) +
          circ(x - 1.6, y - 1.8, wr * .38, '#fff', 0) + circ(x + 1.8, y + 1.6, .9, '#fff', 0);
      case 'sparkle':
        if (blk) s += ell(x, y, 5.3, 6.1, C.iris, 1.3) + ell(x, y + .4, 3.6, 4.6, C.eye, 0);
        else s += ell(x, y, 5.1, 6.1, C.eye, 0) + path('M' + (x - 3.6) + ',' + (y + 2.6) + 'Q' + x + ',' + (y + 6.6) + ' ' + (x + 3.6) + ',' + (y + 2.6) + 'Q' + x + ',' + (y + 4.4) + ' ' + (x - 3.6) + ',' + (y + 2.6) + 'Z', C.cr, 0);
        return s + circ(x - 1.8, y - 2.3, 2.3, '#fff', 0) + circ(x + 2, y + 1.8, 1.1, '#fff', 0) + grp(at(x + 2.2, y - 3.4, .35), path(SPARK, '#fff', 0)) +
          line('M' + (x - 2.8 * side) + ',' + (y - 10.4) + 'L' + (x + 4.6 * side) + ',' + (y - 8.4), O, 1.6);
      case 'mystic':
        return ell(x, y, 4.6, 5.2, '#FFF6D2', 1.3) + grp(at(x, y, .62), path(SPARK, '#B08AE6', 0)) + circ(x - 1.6, y - 2.2, 1, '#fff', 0);
      case 'spiral':
        return line('M' + x + ',' + y + 'm-.8,0a.8,.8 0 1,1 1.6,0a1.8,1.8 0 1,1 -3.6,0a2.8,2.8 0 1,1 5.6,0a3.8,3.8 0 1,1 -7.6,0', O, 1.35);
      case 'flat': return half('M' + (x - 5) + ',' + (y - .7) + 'H' + (x + 5));
      case 'smug': return half('M' + (x - 5) + ',' + (y - .2) + 'Q' + x + ',' + (y - 2.4) + ' ' + (x + 5) + ',' + (y - .2));
      case 'sly': return half('M' + (x - 5 * side) + ',' + (y - 2.2) + 'L' + (x + 4.8 * side) + ',' + (y + .2));
      case 'wink': return side < 0 ? eye('round', x, y, side, C, coat, look) : line('M' + (x - 4) + ',' + (y - 2.4) + 'L' + (x + 3) + ',' + y + 'L' + (x - 4) + ',' + (y + 2.4), O, 2.3);
    }
    return '';
  }
  function mouth(t, C, coat) {
    var ln = C.ln, nose = path('M-2.4,4.9C-1,4.1 1,4.1 2.4,4.9C1.7,6.8 .7,7.4 0,7.4C-.7,7.4 -1.7,6.8 -2.4,4.9Z', C.nose || '#E8888A', 1, O);
    var red = '#9C3F47', tg = '#F48E98';
    switch (t) {
      case 'w': return nose + line('M0,7.4V8.6M-4.8,8.4Q-2.4,11.8 0,8.6Q2.4,11.8 4.8,8.4', ln, 1.7);
      case 'smile': return nose + path('M-5,8.6Q0,9.6 5,8.6Q4.2,15.2 0,15.2Q-4.2,15.2 -5,8.6Z', red, 1.6) + path('M-2.8,13.1Q0,11 2.8,13.1Q1.7,15.1 0,15.1Q-1.7,15.1 -2.8,13.1Z', tg, 0);
      case 'scream': return nose + path('M-6.8,10Q-7.8,23.4 0,23.4Q7.8,23.4 6.8,10Q0,7.4 -6.8,10Z', red, 1.9) +
        path('M-3.8,19.4Q0,15.6 3.8,19.4Q2.6,22.6 0,22.6Q-2.6,22.6 -3.8,19.4Z', tg, 0) + path('M-5.4,10.1L-4.2,13L-3,9.4Z', '#fff', .9) + path('M5.4,10.1L4.2,13L3,9.4Z', '#fff', .9);
      case 'frown': return nose + line('M-3.8,12.2Q0,8.8 3.8,12.2', ln, 1.8);
      case 'wavy': return nose + line('M-5.4,11q1.35,-1.7 2.7,0t2.7,0t2.7,0t2.7,0', ln, 1.6);
      case 'smirk': return nose + line('M-4.8,8.4Q-2.4,11.8 0,8.6Q3.6,12.6 6.4,7.6', ln, 1.8) + path('M2.3,10.1L3.3,12.9L4.5,9.6Z', '#fff', .9);
      case 'o': return nose + ell(0, 11.4, 2, 2.4, red, 1.4);
      case 'grin': return nose + path('M-6.2,8.6Q0,10 6.2,8.6Q5.6,17.6 0,17.6Q-5.6,17.6 -6.2,8.6Z', red, 1.7) +
        path('M.6,13.6Q5.6,13.4 6.2,19.4Q6.2,23 3.2,23Q.2,22.6 .5,17.4Z', tg, 1.4) + line('M3.1,16.6V20.4', '#D66A78', .9);
    }
    return nose;
  }
  // 貓頭：以 (0,0) 為中心，大約 x -31..31、y -36..25
  function head(coat, mood, o) {
    o = o || {};
    var C = COAT[coat] || COAT.orange, md = MOOD[mood] || MOOD.idle;
    var et = o.eyes || md.eyes, mt = o.mouth || md.mouth, ea = o.ears || md.ears, look = o.look || md.look;
    var spiky = o.spiky != null ? o.spiky : md.spiky;
    var s = '', i;
    var ears = ear(-1, C, ea, coat) + ear(1, C, ea, coat);
    s += o.earCls ? grp('', ears, o.earCls) : ears;
    s += path(spiky ? SPIKY : C.fluffy ? FLUFFY : HEAD, C.f, 2.5);
    // 花紋
    if (coat === 'orange' || coat === 'gray') {
      s += line('M-5.4,-22Q-4.8,-18.4 -5.8,-15M0,-23V-15.6M5.4,-22Q4.8,-18.4 5.8,-15', C.s, 2.5);
      s += line('M-30.6,-2.6Q-27.6,-2 -25,-1M-31,3.2Q-27.8,3.2 -25.4,3.8M30.6,-2.6Q27.6,-2 25,-1M31,3.2Q27.8,3.2 25.4,3.8', C.s, 2);
      s += ell(-4.3, 9.6, 6.4, 4.9, C.m, 0) + ell(4.3, 9.6, 6.4, 4.9, C.m, 0);
    } else if (coat === 'calico') {
      s += path('M-25.4,-12.6C-20,-20.6 -9.4,-21.4 -6.2,-15.2C-3.6,-10 -8.8,-4.4 -15.6,-4.6C-22.6,-4.8 -28.4,-7.6 -25.4,-12.6Z', C.p1, 0);
      s += path('M5.8,-21.4C12.4,-23.6 21.4,-20.6 24.6,-15.4C26.2,-11.4 20,-8.6 14.6,-10.8C10.2,-12.8 6,-16 5.8,-21.4Z', C.p2, 0);
    } else if (coat === 'snow') {
      s += line('M-3,-23.6Q-1,-29.4 3.4,-28.6Q.4,-27 1.4,-23.4', O, 1.6) + path('M-3,-23.6Q-1,-29.4 3.4,-28.6Q.4,-27 1.4,-23.4Z', '#fff', 0);
    }
    // 腮紅／陰影線
    var gl = md.gloom || o.gloom, bl = o.blush != null ? o.blush : md.blush;
    if (gl) s += line('M-10,-19V-11.4M-6,-20.6V-12.2M-2,-21.4V-12.6M2,-21.4V-12.6M6,-20.6V-12.2M10,-19V-11.4', coat === 'black' ? '#A9B9F2' : '#7D8FD0', 1.3, .85);
    if (bl) {
      s += ell(-19.6, 8.6, 4.9, 2.8, '#F59C9C', 0, null, op(bl > 1 ? .8 : .58)) + ell(19.6, 8.6, 4.9, 2.8, '#F59C9C', 0, null, op(bl > 1 ? .8 : .58));
      if (bl > 1) s += line('M-21.6,7.2l-1,2.6M-19,7.2l-1,2.6M-16.4,7.2l-1,2.6M17.6,7.2l-1,2.6M20.2,7.2l-1,2.6M22.8,7.2l-1,2.6', '#E57272', .9);
    }
    var ey = eye(et, -11.6, 1, -1, C, coat, look) + eye(et, 11.6, 1, 1, C, coat, look);
    s += o.eyeCls ? grp('', ey, o.eyeCls) : ey;
    s += mouth(mt, C, coat);
    if (o.whisk !== false) s += line('M-30.4,5.4L-39,3.6M-30.4,9.4L-39,10.4M30.4,5.4L39,3.6M30.4,9.4L39,10.4', O, 1.3);
    if (o.acc === 'crown' || (o.acc == null && md.acc === 'crown')) s += crown(0, -25, 1, 6);
    return s;
  }
  function crown(x, y, s, r) {
    return grp(at(x, y, s, r), path('M-12,4L-14.4,-11L-6.6,-4.4L0,-14.6L6.6,-4.4L14.4,-11L12,4Z', '#F7CB4D', 2) + path('M-12,4H12V8.4H-12Z', '#F1B53A', 2) +
      circ(0, 6.2, 1.6, '#E8546A', .9) + circ(-7, 6.2, 1.2, '#6FB6E8', .9) + circ(7, 6.2, 1.2, '#6FB6E8', .9) +
      circ(-14.4, -11.4, 1.8, '#FFF3C4', 1.2) + circ(0, -15, 1.9, '#FFF3C4', 1.2) + circ(14.4, -11.4, 1.8, '#FFF3C4', 1.2) + line('M-9,-1L-10.2,-6', '#fff', 1.2, .8));
  }
  // 坐姿身體（頭部原點座標），畫在頭之前
  function body(coat, o) {
    o = o || {};
    var C = COAT[coat] || COAT.orange, s = '';
    var tf = coat === 'calico' ? C.p2 : C.f;
    if (o.tail !== false) s += grp('', limb('M18,40C34,42 40,28 32,16', tf, 5.4), o.tailCls);
    s += path(o.spiky ? 'M-17,15L-22,19L-21,24L-26,29L-23,34L-27,41L-21,47C-15,51 15,51 21,47L27,41L23,34L26,29L21,24L22,19L17,15Z' : 'M-17,15C-25,24 -27,40 -21,47C-15,51 15,51 21,47C27,40 25,24 17,15Z', C.f, 2.4);
    if (coat === 'orange' || coat === 'gray') s += path('M-8.6,22C-12,32 -11,42 -6,46.4H6C11,42 12,32 8.6,22Z', C.m, 0);
    if (coat === 'calico') s += path('M8,24C14,22 21,26 22,34C22,39 16,40 12,37C8,34 6,28 8,24Z', C.p1, 0);
    if (coat === 'snow') s += line('M-8,24l2,2.4l2,-2.4l2,2.4l2,-2.4l2,2.4l2,-2.4l2,2.4', '#D6E8F6', 1.6);
    if (o.paws !== false) s += paw(-7.4, 47, C) + paw(7.4, 47, C);
    return s;
  }
  function paw(x, y, C, r, s) {
    return grp(at(x, y, s || 1, r), ell(0, 0, 6.2, 4.4, C.f, 2.2) + line('M-1.8,-1.6V1.2M1.8,-1.6V1.2', O, 1.1));
  }

  // 奔跑中的貓（深夜暴走卡、特效用）：在 0..100 的座標裡大約佔 x 8–96、y 34–86
  function runner(coat, mood, tailCls) {
    var C = COAT[coat] || COAT.orange, tf = coat === 'calico' ? C.p2 : C.f;
    return grp('', limb('M32,60C22,54 16,46 10,40', tf, 5.2), tailCls) +
      limb('M40,68L22,76', C.f, 5.8) + limb('M44,70L30,82', C.f, 5.8) + paw(21, 76.6, C, 66, .62) + paw(29.4, 83, C, 50, .62) +
      path('M30,60C30,51 44,48 57,50C68,52 73,57 72,63C71,71 61,73 47,73C35,73 30,67 30,60Z', C.f, 2.4) +
      (C.s && coat !== 'black' && coat !== 'snow' ? line('M42,50.6Q44,55 42,58M49,50Q51,55 49,58.4M56,50.6Q58,55 56,58.4', C.s, 2.2) : '') +
      (coat === 'calico' ? path('M44,51C50,49 56,50 58,54C58,58 52,60 47,58C44,56 43,53 44,51Z', C.p1, 0) : '') +
      limb('M64,68L80,78', C.f, 5.8) + limb('M60,70L72,84', C.f, 5.8) + paw(81, 78.6, C, -60, .62) + paw(72.6, 84.6, C, -40, .62) +
      H(coat, mood || 'wild', 76, 50, .54, 14);
  }

  // 獨立的貓咪插圖（UI／特效用）
  var catCache = {};
  function cat(mood, coat, o) {
    o = o || {};
    if (!MOOD[mood]) mood = 'idle';
    if (!COAT[coat]) coat = 'orange';
    var key = mood + '|' + coat + '|' + (o.head ? 1 : 0) + (o.pose || '');
    if (catCache[key]) return catCache[key];
    var C = COAT[coat], s = '';
    if (o.pose === 'run') {
      catCache[key] = '<svg class="pc-catsvg" viewBox="4 28 96 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g stroke-linecap="round" stroke-linejoin="round">' + runner(coat, mood) + '</g></svg>';
      return catCache[key];
    }
    if (!o.head) {
      if (mood === 'panic') {
        s += limb('M-16,22L-32,-4', C.f, 7.4) + limb('M16,22L32,-4', C.f, 7.4) + paw(-33, -7, C, 160, .95) + paw(33, -7, C, -160, .95);
        s += body(coat, { spiky: 1, paws: false, tail: false }) + grp(at(30, 22, 1, 30), path(blob(6.4, 17, 0, 12, .5, true), coat === 'calico' ? C.p2 : C.f, 2.2));
      } else if (mood === 'sleep') {
        s += path('M-34,46C-36,30 -22,20 0,20C22,20 36,30 34,46Z', C.f, 2.4) + limb('M24,44C36,46 42,36 36,30', coat === 'calico' ? C.p2 : C.f, 5.4) + paw(-14, 46, C) + paw(-2, 47, C);
      } else s += body(coat);
    }
    s += grp(mood === 'sleep' && !o.head ? at(0, 6) : '', head(coat, mood));
    if (mood === 'panic') s += drop(-38, -16, 1, -30) + drop(39, -8, .9, 30) + bang(36, -32, .8, 14);
    if (mood === 'sleep') s += zz(30, -26, 1) + zz(38, -36, .75);
    if (mood === 'calm') s += heart(-34, -26, .9, null, -14) + heart(36, -30, .7, null, 12);
    if (mood === 'sad') s += line('M-26,-40V-32M-20,-42V-33M20,-42V-33M26,-40V-32', '#7D8FD0', 1.4, .7);
    if (mood === 'sly') s += spark(32, -32, .7, '#FFE58A');
    var vb = o.head ? '-46 -44 92 72' : '-50 -46 100 100';
    catCache[key] = '<svg class="pc-catsvg" viewBox="' + vb + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g stroke-linecap="round" stroke-linejoin="round">' + s + '</g></svg>';
    return catCache[key];
  }

  /* ───────────── 每張卡的插圖（viewBox 0 0 100 100；重點放在 x 7–93、y 14–86 的安全區） ───────────── */
  function H(coat, mood, x, y, s, r, o) { return grp(at(x, y, s, r), head(coat, mood, o)); }
  var ART = {
    panic: function () {
      var C = COAT.orange;
      return bg('#F8CFD2') + burst(50, 50, 18, 90, '#F3AAB2') +
        grp(at(17, 24), grp('', line('M-11,-5l-4.4,-3M-12.4,1h-5M11,-5l4.4,-3M12.4,1h5M0,-12.6v-4.6', '#F5B731', 2.4), 'ia ia-blink') +
          path('M-7.6,3V-1.6A7.6,7.6 0 0 1 7.6,-1.6V3Z', '#EE5B6B', 2) + line('M-3.8,-2.6A3.8,3.8 0 0 1 -.4,-5.8', '#fff', 1.6) + rect(-10.4, 3, 20.8, 4.6, 1.4, '#A77F6A', 2)) +
        bang(80, 23, .9, 10) + bang(89, 27, .7, 22) +
        grp(at(83, 63, 1, 28), path(blob(6.4, 17, 0, 12, .5, true), C.f, 2.2) + line('M-2,-8l4,-3M-2,0l4,-3M-2,8l4,-3', C.s, 1.8)) +
        path('M34,64L30,70L35,73L31,80H69L65,73L70,70L66,64Z', C.f, 2.2) +
        H('orange', 'panic', 50, 50, .84, 0, { earCls: 'ia ia-ear' }) +
        grp(at(50, 50, .84), paw(-27, 13, C, 64, 1.25) + paw(27, 13, C, -64, 1.25)) +
        drop(19, 60, 1.1, -34) + drop(84, 52, .9, 30) +
        path('M-10,81H110V112H-10Z', '#E2AC86', 2.4) + line('M-10,87H110', '#C98E6C', 1.4) +
        grp(at(18, 80, 1, -76), path('M-6,-7H6V5Q6,8 3,8H-3Q-6,8 -6,5Z', '#9FCBEA', 1.8) + line('M6,-4q4.4,0 4.4,3.4t-4.4,3.4', O, 1.8)) +
        path('M23,84Q30,81 40,84Q36,88 28,87Q22,87 23,84Z', '#C3E2F4', 1.3) +
        grp(at(78, 88, 1, 14), rect(-7, -8.6, 14, 17, 1.4, '#FFFDF6', 1.6) + line('M-4,-4H4M-4,0H4M-4,4H1', '#B9A08F', 1.1)) +
        grp(at(10, 50, 1, -24), rect(-5.6, -7, 11.2, 14, 1.2, '#FFFDF6', 1.5) + line('M-3,-3H3M-3,0H3M-3,3H1', '#B9A08F', 1));
    },
    calm: function () {
      var C = COAT.orange;
      return bg('#D7EDDA') + circ(58, 56, 40, '#fff', 0, null, op(.32)) + circ(58, 56, 29, '#fff', 0, null, op(.4)) +
        spark(14, 24, .8) + spark(90, 84, .6) + spark(88, 22, .55) +
        limb('M14,86C4,82 4,68 12,62', C.f, 5.4) + ell(24, 72, 13, 15, C.f, 2.4) +
        path('M37,40V83A22.5,6 0 0 0 82,83V40', '#E3E9EE', 2.4) +
        path('M37,48V74A22.5,6 0 0 0 82,74V48A22.5,6 0 0 1 37,48Z', '#F7A1B4', 1.8) + line('M37,52.4A22.5,6 0 0 0 82,52.4M37,69.6A22.5,6 0 0 0 82,69.6', '#fff', 1.1, .75) +
        fish(61, 62.6, 1.05, 0, '#FFF6E2') + line('M41.4,44V80', '#fff', 2.4, .7) +
        ell(59.5, 40, 22.5, 6, '#F3F6F8', 2.4) + ell(59.5, 40, 18.4, 4.4, '#D3DCE3', 1.2) + ell(67, 39.2, 4.4, 2, 'none', 1.6) +
        H('orange', 'calm', 30, 44, .62, -12) +
        paw(44, 57, C, -70, 1.05) + paw(43, 73, C, -80, 1.05) +
        grp(at(26, 18), grp('', heart(0, 0, 1.15), 'ia ia-heart')) + grp(at(44, 12), grp('', heart(0, 0, .8, '#F59AB2', 14), 'ia ia-heart ia-d2')) +
        line('M72,30q-3,-4 0,-8t0,-8M78,31q-3,-4 0,-8', '#fff', 1.8, .9);
    },
    nope: function () {
      var C = COAT.calico;
      return bg('#F8DDE8') + burst(42, 62, 14, 90, '#F3C6D8') +
        line('M10,16L22,28M22,16L10,28', '#E57FA6', 3.4, .55) + line('M80,86L90,96', '#E57FA6', 3, .4) +
        H('calico', 'disgust', 66, 38, .66, 8) + drop(86, 30, .8, 20) +
        grp('', grp('', limb('M-6,112C6,98 16,88 26,80', C.f, 15) +
          circ(23, 48, 7.8, C.f, 2.4) + circ(34.4, 41, 8.4, C.f, 2.4) + circ(47.6, 41, 8.4, C.f, 2.4) + circ(58.6, 48.6, 7.8, C.f, 2.4) +
          ell(40.4, 64, 23.4, 19.6, C.f, 2.6) +
          path('M30.4,62C30.4,55 35,52.4 40.4,52.4C45.8,52.4 50.4,55 50.4,62C50.4,70 46,72.6 40.4,72.6C34.8,72.6 30.4,70 30.4,62Z', '#F6A7BC', 1.6) +
          ell(23.6, 48.6, 3.4, 3.8, '#F6A7BC', 1.2) + ell(34.6, 41.6, 3.6, 4, '#F6A7BC', 1.2) + ell(47.4, 41.6, 3.6, 4, '#F6A7BC', 1.2) + ell(58, 49.2, 3.4, 3.8, '#F6A7BC', 1.2) +
          ell(36.6, 57.4, 2, 1.3, '#fff', 0, null, op(.7)), 'ia ia-paw')) +
        line('M8,52L2,50M10,42L4,37M70,68L77,70M66,80L72,85', O, 1.8);
    },
    zoom: function () {
      var C = COAT.gray;
      return bg('#FBE1C8') +
        rect(9, 13, 32, 29, 3, '#45507F', 2.4) + line('M25,13V42M9,27.5H41', '#FFF3E0', 2.2) + path('M33.6,17.8A5,5 0 1 0 37,24.6A4,4 0 1 1 33.6,17.8Z', '#FFE9A6', 0) +
        circ(15, 19, .9, '#fff', 0) + circ(19, 35, .8, '#fff', 0) + circ(31, 37, .7, '#fff', 0) +
        grp(at(80, 25), circ(0, 0, 11.4, '#FFF8EA', 2.4) + line('M0,0V-7M0,0H5.6', O, 2.2) + circ(0, 0, 1.3, O, 0) + line('M0,-9.4v1.4M9.4,0h-1.4M0,9.4v-1.4M-9.4,0h1.4', O, 1.3)) +
        txt(80, 45.4, '3AM', 6.2, '#B4683A') +
        path('M-10,84H110V112H-10Z', '#F3C9A2', 2.2) +
        line('M3,52H22M0,60H18M6,68H24M2,76H16', '#fff', 2.4, .95) + line('M9,56H20M12,72H22', O, 1.4, .45) +
        ell(18, 84, 7, 4, '#FFF8EA', 1.6) + ell(10, 82, 4.6, 3, '#FFF8EA', 1.6) +
        runner('gray', 'wild', 'ia ia-tail');
    },
    dayoff: function () {
      var C = COAT.snow;
      return bg('#DAEAF6') + ell(20, 24, 12, 5.6, '#fff', 0, null, op(.85)) + ell(28, 20, 8, 5, '#fff', 0, null, op(.85)) + ell(80, 86, 14, 4.6, '#fff', 0, null, op(.6)) +
        path('M24,46L76,46L70,38L30,38Z', '#9B6B45', 2) +
        H('snow', 'sleep', 50, 50, .66, 0, { eyeCls: '' }) +
        path('M18,56L4,44L14,36L28,48Z', '#E8BE89', 2.2) + path('M82,56L96,44L86,36L72,48Z', '#E8BE89', 2.2) +
        path('M17,54H83V95H17Z', '#DBA86F', 2.4) + path('M17,54H83L80,60H20Z', '#C4925C', 0) + line('M17,54H83', O, 2.4) +
        rect(44, 54, 12, 41, 0, '#EFD3A1', 0, null, op(.7)) +
        line('M36,64L50,57.4L64,64', O, 1.2) + circ(50, 57.4, 1.4, '#B9A08F', 1) +
        grp(at(50, 72, 1, -4), rect(-17, -8.6, 34, 17.2, 3, '#FFF5DF', 2) + txt(0, 4.4, '休息中', 10.2, '#D2565E')) +
        grp('', zz(76, 36, 1.2) + zz(84, 26, .95) + zz(90, 17, .72), 'ia ia-z');
    },
    vision: function () {
      var C = COAT.black;
      return bg('#E4DAF3') + spark(12, 16, .55) + spark(90, 46, .5) + spark(10, 60, .42) + circ(86, 14, 1.2, '#fff', 0) + circ(16, 42, 1, '#fff', 0) +
        grp('', minic(25, 24, -16, 1, qmark(0, 0, .62, 0, '#B6A1DB')) + minic(50, 18, 0, 1.05, grp(at(0, 0, .6), path(STAR, '#F6D766', 1.2))) + minic(75, 24, 16, 1, qmark(0, 0, .62, 0, '#B6A1DB')), 'ia ia-float') +
        grp(at(50, 50, .62), body('black', { paws: false, tail: false })) +
        H('black', 'mystic', 50, 50, .62) +
        grp('', circ(50, 76, 24, '#fff', 0, null, op(.28)) + circ(50, 76, 19.5, '#fff', 0, null, op(.35)), 'ia ia-glow') +
        path('M37,88H63L60,95H40Z', '#8E6FB8', 2.2) + rect(35, 86, 30, 4, 2, '#F6D766', 2) +
        circ(50, 74, 15, '#D9EBFA', 2.4) + path('M42,78Q46,70 52,74Q58,78 60,70', 'none', 1.6, '#fff', op(.9)) + line('M41,68A10,10 0 0 1 48,62.4', '#fff', 2.2, .95) + spark(57, 80, .45, '#F6D766', null, 0) +
        paw(36.6, 72, C, 70) + paw(63.4, 72, C, -70);
    },
    shuffle: function () {
      var C = COAT.calico;
      return bg('#FBF0C6') +
        line('M50,52m-38,0a38,30 0 1,1 76,0M50,52m-30,6a30,24 0 1,0 60,-6M50,52m-44,10a44,36 0 0,0 70,22', '#fff', 3, .9) +
        grp('', minic(16, 30, -30, 1, qmark(0, 0, .55, 0, '#E3B23C')) + minic(84, 28, 26, 1, grp(at(0, 0, .6), path(HEART, '#F27B93', 1.2))) +
          minic(86, 76, -18, .9, '') + grp(at(14, 74, 1, 20), path('M-9,-6H9V7H-9Z', '#DBA86F', 2) + path('M-9,-6L-4,-11H13L9,-6Z', '#E8BE89', 2) + path('M9,-6L13,-11V2L9,7Z', '#C4925C', 2)) +
          path('M30,14l4,2l-3,3Z', '#F27B93', 1) + path('M70,90l5,-1l-1,4Z', '#7FB7D6', 1) + rect(66, 12, 5, 3.6, .6, '#9AC8A0', 1, null, ' transform="rotate(30 68 14)"') + rect(28, 88, 5, 3.6, .6, '#B6A1DB', 1, null, ' transform="rotate(-20 30 90)"'),
        'ia ia-spin') +
        grp(at(50, 54, .62, -24), body('calico', { paws: false }) + paw(-24, 26, C, 40) + paw(24, 30, C, -60) + paw(-10, 47, C) + paw(10, 49, C, 20) + head('calico', 'dizzy')) +
        line('M24,46q-4,-6 0,-12M78,60q4,6 0,12', O, 1.8, .6) + drop(78, 40, .8, 30);
    },
    favor: function () {
      var C = COAT.snow;
      return bg('#FCE7D4') + burst(50, 40, 22, 80, '#FFF4E8', .9) +
        spark(16, 22, .9, '#fff') + spark(84, 18, .7, '#FFE58A') + spark(88, 50, .5, '#fff') + spark(12, 54, .55, '#FFE58A') +
        grp(at(50, 44, .7), body('snow', { paws: false })) +
        H('snow', 'puppy', 50, 40, .7, -6, { eyeCls: 'ia ia-twinkle' }) +
        path('M28,67H72C72,79 63,87 50,87C37,87 28,79 28,67Z', '#F49AAE', 2.4) + ell(50, 67, 22, 4.6, '#D8728A', 2.2) + ell(50, 67.6, 18.4, 2.8, '#C45F77', 0) +
        grp(at(50, 78, .55), path('M0,4C-5,1 -4,-3 0,-1C4,-3 5,1 0,4Z', '#fff', 0) + circ(-4, -4, 1.6, '#fff', 0) + circ(0, -6, 1.6, '#fff', 0) + circ(4, -4, 1.6, '#fff', 0)) +
        paw(30, 70, C, 70) + paw(70, 70, C, -70) +
        grp(at(82, 30), path('M-9,-6Q-9,-11 0,-11Q9,-11 9,-6Q9,-1 0,-1L-4,3L-3,-1Q-9,-1 -9,-6Z', '#fff', 1.6) + circ(-3.4, -6, 1, O, 0) + circ(0, -6, 1, O, 0) + circ(3.4, -6, 1, O, 0));
    },
    bottom: function () {
      var C = COAT.orange;
      return bg('#D5EEEA') +
        path('M-10,-10H110V44H-10Z', '#E39C90', 2.4) +
        rect(-4, 2, 52, 26, 7, '#F0B6AB', 2.2) + rect(52, 2, 52, 26, 7, '#F0B6AB', 2.2) + line('M6,8Q22,5 40,8M60,8Q76,5 94,8', '#fff', 1.6, .6) +
        circ(22, 16, 1.4, '#C98377', 0) + circ(78, 16, 1.4, '#C98377', 0) + line('M-10,33H110', '#C98377', 1.4) +
        path('M-10,40H110V50Q100,52 90,50Q80,52 70,50Q60,52 50,50Q40,52 30,50Q20,52 10,50Q0,52 -10,50Z', '#F2C5BA', 2.2) +
        path('M-10,51H110V62H-10Z', '#4E7E78', 0, null, op(.55)) + rect(10, 49, 5, 9, 1.5, '#A77F6A', 1.8) + rect(85, 49, 5, 9, 1.5, '#A77F6A', 1.8) +
        line('M-10,62H110', '#9FCFC6', 1.4) +
        grp(at(25, 58, 1, -12), rect(-7, -9.6, 14, 19.2, 2.6, '#FFF8EC', 1.8) + qmark(0, 0, .6, 0, '#7CC5B8')) + spark(14, 48, .6, '#FFE58A') +
        path('M60,72C60,64 74,62 90,63C104,64 112,68 112,76C112,84 100,86 86,86C70,86 60,80 60,72Z', C.f, 2.4) + line('M80,63.6Q82,68 80,71M88,63.6Q90,68 88,71.4M96,64.4Q98,68 96,71.6', C.s, 2.2) +
        grp('', limb('M60,76L34,63', C.f, 6.4) + paw(32, 62, C, 62), 'ia ia-reach') +
        H('orange', 'curious', 66, 72, .5, -8) + qmark(78, 44, .9, 12, '#fff');
    },
    reverse: function () {
      var C = COAT.orange;
      var arc = function (a0, a1) {
        var R = 36, x0 = 50 + R * Math.cos(a0), y0 = 52 + R * Math.sin(a0), x1 = 50 + R * Math.cos(a1), y1 = 52 + R * Math.sin(a1);
        return 'M' + r1(x0) + ',' + r1(y0) + 'A' + R + ',' + R + ' 0 0 1 ' + r1(x1) + ',' + r1(y1);
      };
      var head1 = function (a) { // 箭頭（沿切線方向）
        var R = 36, x = 50 + R * Math.cos(a), y = 52 + R * Math.sin(a), deg = a * 180 / PI + 90;
        return grp(at(r1(x), r1(y), 1, r1(deg)), path('M0,-8L9,0L0,8Z', '#FFF6E6', 2.2));
      };
      return bg('#D7E8F4') + circ(50, 52, 46, '#fff', 0, null, op(.3)) +
        grp('', line(arc(PI * 1.05, PI * 1.82), O, 10) + line(arc(PI * 1.05, PI * 1.82), '#FFF6E6', 6.2) + head1(PI * 1.86) +
          line(arc(PI * .05, PI * .82), O, 10) + line(arc(PI * .05, PI * .82), '#FFF6E6', 6.2) + head1(PI * .86), 'ia ia-rot') +
        line('M28,32A28,28 0 0 1 40,25M74,74A28,28 0 0 1 60,79', O, 1.6, .5) +
        grp(at(50, 54, .58), grp('', limb('M18,40C40,46 46,20 30,12', C.f, 5.4), 'ia ia-tail2') + body('orange', { tail: false }) + head('orange', 'dizzy')) +
        drop(30, 44, .7, -30);
    },
    fate: function () {
      var C = COAT.snow;
      var stars = '';
      [[12, 18], [30, 10], [70, 12], [88, 22], [8, 46], [92, 50], [20, 90], [80, 92]].forEach(function (p, i) { stars += circ(p[0], p[1], i % 2 ? .9 : 1.3, '#fff', 0, null, op(.9)); });
      return bg('#D8D4EF') + circ(50, 40, 44, '#EDEAFB', 0, null, op(.6)) + stars + spark(14, 32, .55) + spark(86, 36, .5) +
        grp('', circ(50, 36, 22, '#fff', 0, null, op(.35)) + circ(50, 36, 15, '#fff', 0, null, op(.45)), 'ia ia-glow') +
        minic(24, 72, -10, 1.2, grp(at(0, 0, .55), path('M2,-6A6,6 0 1 0 6,3A4.6,4.6 0 1 1 2,-6Z', '#F6D766', 1.2))) +
        minic(76, 72, 10, 1.2, grp(at(0, 0, .55), path(HEART, '#F27B93', 1.2))) +
        minic(50, 68, 0, 1.3, grp(at(0, 0, .62), path(STAR, '#F6D766', 1.2))) +
        line('M30,88Q50,98 70,88', O, 1.8) + path('M66,84.6L71.6,87.6L66.4,91.6Z', O, 0) + line('M70,54Q50,44 30,54', O, 1.8, 0) +
        limb('M50,-10C50,6 51,14 50,24', C.f, 13) +
        circ(39, 30, 6.4, C.f, 2.2) + circ(46.4, 24.6, 6.6, C.f, 2.2) + circ(53.6, 24.6, 6.6, C.f, 2.2) + circ(61, 30, 6.4, C.f, 2.2) +
        ell(50, 40, 15.4, 12.6, C.f, 2.4) + path('M43.6,40C43.6,35.6 46.6,34 50,34C53.4,34 56.4,35.6 56.4,40C56.4,45 53.6,46.6 50,46.6C46.4,46.6 43.6,45 43.6,40Z', '#C9B5F2', 1.3) +
        ell(39.4, 30.6, 2.6, 2.8, '#C9B5F2', 1) + ell(46.6, 25, 2.6, 2.8, '#C9B5F2', 1) + ell(53.4, 25, 2.6, 2.8, '#C9B5F2', 1) + ell(60.6, 30.6, 2.6, 2.8, '#C9B5F2', 1) +
        grp('', spark(30, 46, .7, '#FFE58A') + spark(72, 44, .6, '#fff') + spark(62, 56, .45, '#FFE58A'), 'ia ia-spark');
    },
    target: function () {
      var C = COAT.orange;
      var fl = '', i, a;
      for (i = 0; i < 16; i++) { a = i / 16 * 2 * PI; fl += 'M' + r1(70 + 22 * Math.cos(a)) + ',' + r1(58 + 22 * Math.sin(a)) + 'L' + r1(70 + 60 * Math.cos(a)) + ',' + r1(58 + 60 * Math.sin(a)); }
      return bg('#FBDAD2') + line(fl, '#fff', 1.6, .8) +
        grp(at(70, 58), grp('', circ(0, 0, 17.6, 'none', 2.6, '#E8546A') + line('M0,-22.6V-14M0,22.6V14M-22.6,0H-14M22.6,0H14', '#E8546A', 2.6), 'ia ia-ring')) +
        grp(at(70, 60, .42), body('snow', { tail: false }) + head('snow', 'shock')) + drop(85, 46, .75, 26) + bang(70, 31, .78, 0) +
        grp(at(25, 58, .54), body('orange') + head('orange', 'focus')) +
        limb('M33,66L47,60', C.f, 5.2) + paw(49.4, 59, C, -100, .95) + line('M53.6,56.4l3,-1.4M54,59.8l3.2,.4', O, 1.3);
    },
    xray: function () {
      var C = COAT.orange;
      return bg('#D6EEDF') + burst(56, 52, 16, 80, '#E8F6EC') +
        H('orange', 'idle', 40, 54, .74, -4, { eyes: 'round' }) +
        grp(at(40, 34, .74, -4), path('M-22,-2C-22,-16 -12,-22 0,-22C12,-22 22,-16 22,-2Z', '#B58457', 2.2) + line('M-12,-20V-2M0,-22V-2M12,-20V-2M-21,-11H21', '#8F6340', 1.4) +
          path('M-24,-2H18Q14,5 0,5Q-12,5 -24,-2Z', '#9B6E48', 2.2) + circ(0, -23, 2.6, '#8F6340', 1.6)) +
        limb('M78,72L90,88', '#A77F6A', 5) +
        grp('', circ(58, 54, 17.4, 'none', 7.4) + circ(58, 54, 17.4, 'none', 4, '#F1C75C') + circ(58, 54, 15.6, '#E9FBF6', 0, null, op(.5)) +
          ell(58, 54, 8.4, 10, O, 0) + circ(54.6, 49.6, 3.4, '#fff', 0) + circ(61.6, 58.6, 1.6, '#fff', 0) + line('M52.4,62.4q5.6,4 11.2,0', '#F2A84C', 2) +
          line('M47.4,46A12,12 0 0 1 54,40.6', '#fff', 2.4, .9), 'ia ia-lens') +
        paw(78, 72, C, -40) + qmark(84, 22, 1, 14, '#fff') + spark(14, 20, .6);
    },
    clone: function () {
      return bg('#F2E0F3') + spark(12, 20, .6) + spark(46, 14, .45, '#FFE58A') + spark(10, 80, .5) + circ(92, 88, 1.2, '#fff', 0) +
        grp(at(28, 60, .52), body('gray') + head('gray', 'idle')) +
        ell(68, 52, 23.4, 32, '#F1D581', 2.4) + ell(68, 52, 18.4, 27, '#E7F1FB', 2) +
        grp(at(68, 56, .44), grp('scale(-1 1)', body('gray') + head('gray', 'idle')), null, .9) +
        grp('', ell(68, 52, 12, 18, 'none', 1.4, '#fff') + ell(68, 52, 6, 9, 'none', 1.2, '#fff'), 'ia ia-ripple', .8) +
        line('M56,34L64,26M58,40L70,28', '#fff', 2.2, .9) +
        circ(68, 19, 3, '#F7CB4D', 1.6) + circ(68, 85, 2.4, '#F7CB4D', 1.6) + path('M60,88H76L74,94H62Z', '#C9A24A', 2) +
        spark(44, 38, .55, '#F7CB4D') + spark(90, 26, .5, '#fff');
    },

    /* —— 角色貓 —— */
    orange: function () {
      var C = COAT.orange;
      return bg('#FBE7B6') + burst(50, 48, 20, 90, '#FFF3CF') +
        grp(at(16, 80), path('M-8,-2V10A8,2.6 0 0 0 8,10V-2', '#E3E9EE', 1.8) + ell(0, -2, 8, 2.6, '#F3F6F8', 1.8) + path('M-8,2V7A8,2.6 0 0 0 8,7V2A8,2.6 0 0 1 -8,2Z', '#F7A1B4', 1.2)) +
        grp(at(17, 70), path('M-7,-2V7A7,2.3 0 0 0 7,7V-2', '#E3E9EE', 1.8) + ell(0, -2, 7, 2.3, '#F3F6F8', 1.8)) +
        path('M14,112L22,78C28,72 38,70 50,70C62,70 72,72 78,78L86,112Z', '#D9545B', 2.4) +
        path('M26,74C34,82 66,82 74,74C76,78 74,84 70,86C60,90 40,90 30,86C26,84 24,78 26,74Z', '#FFF8EE', 2.2) +
        circ(36, 83, 1.1, O, 0) + circ(50, 86, 1.1, O, 0) + circ(64, 83, 1.1, O, 0) + circ(43, 79, .9, O, 0) + circ(57, 79, .9, O, 0) +
        H('orange', 'crown', 50, 48, .98, 0, { eyeCls: 'ia ia-blink2', acc: 'none' }) + crown(50, 23, 1.05, -8) +
        grp(at(80, 82, 1, -24), fish(0, 0, 1.3)) + paw(74, 86, C, -20) + spark(84, 18, .7, '#fff') + spark(14, 36, .55, '#fff');
    },
    black: function () {
      var C = COAT.black, st = '';
      [[12, 16, .5], [88, 70, .45], [14, 64, .4], [86, 14, .35]].forEach(function (p) { st += spark(p[0], p[1], p[2], '#FFF3C4', null, 0); });
      return bg('#9C8CC6') + st + circ(30, 30, 1, '#fff', 0) + circ(76, 40, 1.2, '#fff', 0) + circ(20, 86, .9, '#fff', 0) +
        circ(80, 22, 17, '#FFF1BC', 0, null, op(.22)) + path('M78.2,9.6A12.5,12.5 0 1 0 91.9,25.7A10.6,10.6 0 0 1 78.2,9.6Z', '#FFF1BC', 2.2) + circ(74, 24, 1.4, '#F4E1A0', 0) + circ(78.6, 29.6, 1, '#F4E1A0', 0) +
        path('M10,112L18,80C24,74 36,72 50,72C64,72 76,74 82,80L90,112Z', '#55377D', 2.4) +
        path('M24,72L16,58L36,70ZM76,72L84,58L64,70Z', '#7A4FA8', 2.2) +
        path('M30,72Q50,84 70,72L66,80Q50,88 34,80Z', '#8E63BE', 2) +
        grp(at(50, 82), path('M2,-5.4A5.6,5.6 0 1 0 6,3.6A4.4,4.4 0 1 1 2,-5.4Z', '#F6D766', 1.6)) +
        H('black', 'sly', 47, 54, .96, -3, { eyes: 'round', eyeCls: 'ia ia-blink2' }) + spark(18, 30, .55, '#F6D766', 'ia ia-spark', 1);
    },
    snow: function () {
      var C = COAT.snow;
      var mm = function (x, y, r, f) { return grp(at(x, y, 1, r), rect(-5.4, -4.4, 10.8, 8.8, 3.6, f, 1.6) + line('M-5,-1.4H5', '#fff', 1, .8)); };
      return bg('#D8EBF8') + circ(50, 50, 40, '#fff', 0, null, op(.35)) +
        mm(14, 22, -20, '#FBD3DF') + mm(86, 24, 16, '#FFFFFF') + mm(12, 70, 10, '#FFFFFF') + mm(88, 66, -14, '#FBD3DF') +
        spark(28, 14, .5) + spark(74, 12, .45) + circ(20, 46, 1.2, '#fff', 0) + circ(82, 46, 1.1, '#fff', 0) +
        path(blob(30, 26, 0, 16, .14), C.f, 2.4, O, ' transform="translate(50 96)"') +
        H('snow', 'calm', 50, 50, .98, 0, { eyeCls: 'ia ia-blink2' }) +
        grp(at(74, 22, 1, 18), path('M0,0C-6,-8 -15,-6 -13,1C-12,6 -5,4 0,0Z', '#F59AB5', 2) + path('M0,0C6,-8 15,-6 13,1C12,6 5,4 0,0Z', '#F59AB5', 2) +
          path('M-1.6,1L-5,9L-1,7.6Z', '#F59AB5', 1.6) + path('M1.6,1L5,9L1,7.6Z', '#F59AB5', 1.6) + circ(0, 0, 3.2, '#F27B9C', 1.8)) +
        grp(at(50, 86), rect(-10, -6, 20, 12, 5.4, '#FBD3DF', 2) + line('M-9,-1.6H9', '#fff', 1.4)) + paw(38, 86, C, 40) + paw(62, 86, C, -40);
    },
    calico: function () {
      var C = COAT.calico;
      return bg('#F9D6E1') + burst(50, 54, 18, 90, '#FCE6EE') +
        spark(14, 20, .6, '#fff') + spark(20, 76, .45, '#FFE58A') + circ(88, 88, 1.2, '#fff', 0) +
        path('M12,112L20,82C26,76 38,74 50,74C62,74 74,76 80,82L88,112Z', '#7C5AA6', 2.4) + path('M34,76L50,90L66,76Q50,82 34,76Z', '#E7849F', 2) +
        H('calico', 'wink', 48, 56, .9, -4, { eyeCls: 'ia ia-blink2' }) +
        grp(at(46, 34, .95, -10), ell(0, 0, 30, 6.4, '#E7849F', 2.4) + path('M-17,-2C-14,-18 -6,-30 6,-36C14,-40 22,-38 26,-34C20,-34 14,-30 12,-24C10,-16 14,-8 17,-2Q0,3 -17,-2Z', '#E7849F', 2.4) +
          path('M-16.4,-5.6Q0,-1.6 16.4,-5.6L16.8,-1.6Q0,2.4 -16.8,-1.6Z', '#7C5AA6', 1.6) + grp(at(0, -3, .5), path(STAR, '#F6D766', 1.6))) +
        limb('M72,88L86,48', '#8F6340', 3.4) + grp(at(86, 45, 1.1), path(STAR, '#F6D766', 2)) + paw(74, 84, C, -30) +
        grp('', spark(78, 30, .5, '#FFE58A') + spark(92, 58, .4, '#fff') + circ(70, 38, 1.2, '#fff', 0), 'ia ia-spark');
    },
    gray: function () {
      var C = COAT.gray, gl = '', i;
      for (i = 0; i < 12; i++) gl += 'M-10,' + (i * 10) + 'H110M' + (i * 10) + ',-10V110';
      return bg('#D6EFE3') + line(gl, '#fff', .8, .65) +
        txt(16, 22, 'π', 9, '#62BD93') + txt(84, 30, '∑', 9, '#62BD93') + txt(15, 62, '1+1', 6.2, '#62BD93') + txt(86, 62, '=喵', 6.2, '#62BD93') +
        path('M14,112L22,80C28,74 38,72 50,72C62,72 72,74 78,80L86,112Z', '#FFFDF6', 2.4) + path('M42,72L50,84L58,72Z', '#62BD93', 2) +
        H('gray', 'smart', 50, 48, .96, 0, { eyeCls: 'ia ia-blink2' }) +
        grp(at(50, 48, .96), circ(-11.6, 1, 7.6, '#fff', 2.2, O, ' fill-opacity=".18"') + circ(11.6, 1, 7.6, '#fff', 2.2, O, ' fill-opacity=".18"') + line('M-4,0Q0,-2.4 4,0M-19.2,0L-29,-3M19.2,0L29,-3', O, 2) + line('M-15,-3A4,4 0 0 1 -11,-5M8,-3A4,4 0 0 1 12,-5', '#fff', 1.4)) +
        grp(at(50, 88, 1, -4), path('M-20,-8L0,-6L20,-8V8L0,10L-20,8Z', '#FFF8EC', 2) + line('M0,-6V10', O, 1.6) + line('M-16,-3H-4M-16,1H-4M-16,5H-8M4,-3H16M4,1H14', '#9FBFD6', 1.1)) +
        paw(30, 86, C, 30) + paw(70, 86, C, -30);
    }
  };

  var artCache = {};
  function art(kind) {
    if (artCache[kind]) return artCache[kind];
    var fn = ART[kind];
    if (!fn) return '';
    var s = '';
    try { s = fn(); } catch (e) { s = ''; }
    artCache[kind] = '<svg class="pc-svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g stroke-linecap="round" stroke-linejoin="round">' + s + '</g></svg>';
    return artCache[kind];
  }

  /* ───────────── 小圖示（24×24、currentColor） ───────────── */
  var IC = {
    panic: '<path d="M5.2 9.4 5.6 3.2l4.2 3.4h4.4l4.2-3.4.4 6.2c1.6 2.6 1.4 6-1 8.2-1.6 1.4-3.6 2.1-5.8 2.1s-4.2-.7-5.8-2.1c-2.4-2.2-2.6-5.6-1-8.2z"/><circle cx="9.2" cy="11.6" r="1.6"/><circle cx="14.8" cy="11.6" r="1.6"/><path d="M10.4 16.2c.5-.9 1-.9 1.6 0 .5-.9 1-.9 1.6 0"/>',
    calm: '<path d="M5.5 7.2v10.6c0 1.5 2.9 2.7 6.5 2.7s6.5-1.2 6.5-2.7V7.2"/><ellipse cx="12" cy="7.2" rx="6.5" ry="2.6"/><path d="M12 16.4c-2-1.4-2.6-2.4-2.6-3.2 0-.9.7-1.5 1.4-1.5.6 0 1 .3 1.2.8.2-.5.6-.8 1.2-.8.7 0 1.4.6 1.4 1.5 0 .8-.6 1.8-2.6 3.2z"/>',
    nope: '<ellipse cx="12" cy="15.4" rx="5.2" ry="4.4"/><circle cx="5.6" cy="9.6" r="1.9"/><circle cx="9.4" cy="6" r="2"/><circle cx="14.6" cy="6" r="2"/><circle cx="18.4" cy="9.6" r="1.9"/>',
    zoom: '<path d="M13.4 2.8 6.6 13h5l-1.2 8.2L17.4 11h-5z"/><path d="M2.6 8.4h3M1.8 12.4h3.2M3 16.4h3"/>',
    dayoff: '<path d="M3.6 11h16.8v9H3.6z"/><path d="M3.6 11 6 7h12l2.4 4"/><path d="M14.6 2.6h4l-4 3.6h4"/><path d="M8.6 15.4h6.8"/>',
    vision: '<circle cx="12" cy="10.4" r="6.6"/><path d="M7.6 20.6h8.8l-1.4-3.4H9z"/><path d="M9.2 8.2a3.4 3.4 0 0 1 2.6-1.6"/>',
    shuffle: '<path d="M3.2 7h3.6c4.4 0 5.8 10 10.2 10h3.6"/><path d="M3.2 17h3.6c1.6 0 2.8-1.4 3.8-3.2M13.4 10.2c1-1.8 2.2-3.2 3.8-3.2h3.6"/><path d="m18.4 4.6 2.6 2.4-2.6 2.4M18.4 14.6l2.6 2.4-2.6 2.4"/>',
    favor: '<path d="M3 11.6h18c0 4.6-4 7.8-9 7.8s-9-3.2-9-7.8z"/><path d="M9 4.6c0 1.4 1.4 1.4 1.4 2.8M13.6 4.6c0 1.4 1.4 1.4 1.4 2.8"/>',
    bottom: '<path d="M4.6 10.4V7.6c0-1.2.9-2 2-2h10.8c1.1 0 2 .8 2 2v2.8"/><path d="M3 10.4h18v4.4H3z"/><path d="M5 14.8v2.4M19 14.8v2.4"/><path d="M9 20.4h6"/>',
    reverse: '<path d="M19.4 9.4A7.6 7.6 0 0 0 5.8 7.2"/><path d="m5.4 3.4.4 3.8 3.8-.4"/><path d="M4.6 14.6a7.6 7.6 0 0 0 13.6 2.2"/><path d="m18.6 20.6-.4-3.8-3.8.4"/>',
    fate: '<ellipse cx="12" cy="15" rx="4.6" ry="4"/><circle cx="6.8" cy="10" r="1.7"/><circle cx="10" cy="6.8" r="1.8"/><circle cx="14" cy="6.8" r="1.8"/><circle cx="17.2" cy="10" r="1.7"/><path d="M20.6 2.6l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5z"/>',
    target: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.4"/><path d="M12 2v3.4M12 18.6V22M2 12h3.4M18.6 12H22"/>',
    xray: '<circle cx="10" cy="10" r="6"/><path d="m14.4 14.4 6 6"/><path d="M7.4 8.6a3 3 0 0 1 2.2-1.8"/>',
    clone: '<rect x="3.6" y="6" width="10" height="14" rx="2"/><path d="M8 6V5.4c0-1.2.9-2 2-2h8.4c1.1 0 2 .8 2 2v11.2c0 1.2-.9 2-2 2h-4.8"/>',
    orange: '<path d="M4.4 18 3 7.4l5 4L12 4.6l4 6.8 5-4L19.6 18z"/><path d="M4.4 20.6h15.2"/>',
    black: '<path d="M14.6 3.4a8.6 8.6 0 1 0 6 13.4A7 7 0 0 1 14.6 3.4z"/>',
    snow: '<path d="M12 12C9.4 7.6 4 6.6 3.4 9.6c-.6 3.2 3.4 4.6 8.6 2.4zM12 12c2.6-4.4 8-5.4 8.6-2.4.6 3.2-3.4 4.6-8.6 2.4zM11 13l-2.6 6.4M13 13l2.6 6.4"/>',
    calico: '<path d="M4 20.4 13.6 10.8"/><path d="m16.6 2.8 1.2 3 3.2.3-2.4 2.1.7 3.2-2.7-1.7-2.8 1.7.8-3.2L12.2 6l3.2-.3z"/>',
    gray: '<circle cx="7" cy="13.4" r="4"/><circle cx="17" cy="13.4" r="4"/><path d="M11 13.4c.6-.8 1.4-.8 2 0M3 13.4 1.6 10.6M21 13.4l1.4-2.8"/>'
  };
  var icCache = {};
  function icon(kind) {
    if (icCache[kind]) return icCache[kind];
    var s = IC[kind];
    if (!s) return '';
    icCache[kind] = '<svg class="pc-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + s + '</svg>';
    return icCache[kind];
  }

  /* ───────────── 卡面 HTML ───────────── */
  var tintCache = {};
  function vars(kind) {
    if (tintCache[kind]) return tintCache[kind];
    var m = META[kind], c = m.color, a = m.accent || c;
    tintCache[kind] = '--pc-c:' + c + ';--pc-a:' + a + ';--pc-d:' + mix(a, '#4A3328', .42) + ';--pc-t:' + mix(a, '#FFF8EE', .64);
    return tintCache[kind];
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;'; }); }
  // 小字（台詞、英文副標、編號）一律用 SVG 文字＋viewBox：跟著 --cw 等比縮放，不受頁面 CSS 或瀏覽器最小字級影響，永遠塞得進框
  function svgText(lines, vw, vh, fs, cls, ex) {
    var s = '<svg class="' + cls + '" viewBox="0 0 ' + vw + ' ' + vh + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">', i, y, gap = fs * 1.3;
    for (i = 0; i < lines.length; i++) {
      y = vh / 2 + (i - (lines.length - 1) / 2) * gap + fs * .36;
      s += '<text x="' + (vw / 2) + '" y="' + r1(y) + '" text-anchor="middle" style="font-size:' + r1(fs) + 'px;font-family:' + FONT + ';' + (ex || '') + '>' + esc(lines[i]) + '</text>';
    }
    return s + '</svg>';
  }
  function split2(q) { // 兩行：盡量在中間附近的標點後面斷
    var n = q.length, mid = Math.ceil(n / 2), best = -1, d, i;
    for (i = 2; i < n - 2; i++) if ('，。！？、…—'.indexOf(q.charAt(i - 1)) >= 0) { d = Math.abs(i - mid); if (d <= 3 && (best < 0 || d < Math.abs(best - mid))) best = i; }
    if (best < 0) best = mid;
    return [q.slice(0, best), q.slice(best)];
  }
  var qCache = {}, QBR = { calm: 10 }; // 長台詞手動斷行的位置（含「）
  var QA = 'font-weight:700;font-style:italic;letter-spacing:0;fill:#4A3328;fill-opacity:.82"';
  function quoteSvg(k, size) {
    var key = k + size;
    if (qCache[key]) return qCache[key];
    var m = META[k], q = '「' + m.quote + '」', n = q.length, out;
    if (size === 'l') out = svgText([q], 300, 26, Math.min(17, 296 / n), 'pc-qs', QA);
    else if (m.type === 'cat') out = svgText([q], 260, 30, Math.min(18, 254 / n), 'pc-qs', QA);
    else if (n <= 13) out = svgText([q], 200, 44, Math.min(17, 196 / n), 'pc-qs', QA);
    else { var ls = QBR[k] ? [q.slice(0, QBR[k]), q.slice(QBR[k])] : split2(q), ml = Math.max(ls[0].length, ls[1].length); out = svgText(ls, 200, 44, Math.min(17, 194 / ml), 'pc-qs', QA); }
    qCache[key] = out;
    return out;
  }
  var enCache = {};
  function enSvg(k) {
    if (enCache[k]) return enCache[k];
    var en = META[k].en, est = en.length * 8.6;
    enCache[k] = svgText([en], 220, 14, 11, 'pc-ens', 'font-weight:800;font-style:normal;letter-spacing:1.3px;fill:var(--pc-d)"' + (est > 214 ? ' textLength="214" lengthAdjust="spacingAndGlyphs"' : ''));
    return enCache[k];
  }
  function html(card, opts) {
    opts = opts || {};
    if (typeof card === 'string') card = { k: card };
    card = card || {};
    var k = META[card.k] ? card.k : 'panic', m = META[k], size = opts.size === 's' || opts.size === 'l' ? opts.size : 'm';
    var cls = 'pc-card pc-' + size + (m.type === 'cat' ? ' pc-catk' : '') + (m.zh.length > 4 ? ' pc-n5' : '') +
      (opts.sel ? ' sel' : '') + (opts.dim ? ' dim' : '') + (opts.can ? ' can' : '') + (opts.idle ? ' idle' : '') + (opts.cls ? ' ' + esc(opts.cls) : '');
    var s = '<div class="' + cls + '" data-k="' + k + '"' + (card.id != null ? ' data-id="' + esc(card.id) + '"' : '') + ' style="' + vars(k) + '" role="img" aria-label="' + m.zh + '">' +
      '<div class="pc-in">' +
      (size !== 's' ? '<span class="pc-no">' + svgText([m.no], 30, 13, 10.4, 'pc-nos', 'font-weight:900;font-style:normal;letter-spacing:.4px;fill:#FFF9EE"') + '</span>' : '') +
      '<div class="pc-ttl"><span class="pc-zh">' + m.zh + '</span>' + (size !== 's' ? '<span class="pc-en">' + enSvg(k) + '</span>' : '') + '</div>' +
      '<div class="pc-art">' + art(k) + '</div>' +
      (m.sym ? '<span class="pc-sym">' + icon(k) + '</span>' : '') +
      (size !== 's' ? '<div class="pc-q">' + quoteSvg(k, size) + '</div>' : '') +
      (size === 'l' ? '<div class="pc-tx"><span class="pc-tag">' + m.tag + '</span>' + m.text + '</div>' : '') +
      '</div></div>';
    return s;
  }

  /* ───────────── 卡背（6 種主題，全部 180° 旋轉對稱） ───────────── */
  var THEMES = [
    { id: 'paw', zh: '經典肉球' }, { id: 'berry', zh: '草莓喵喵' }, { id: 'midnight', zh: '午夜星喵' },
    { id: 'rabbit', zh: '白兔夢境' }, { id: 'neon', zh: '新霓喵市' }, { id: 'rainbow', zh: '虹色幻喵' }
  ];
  var BT = {
    // fg 圖樣色、em 亮半邊貓、ed 暗半邊貓、el 亮貓的五官線、ln 邊框線、mo 圖樣（paw/seed/star/cloud/grid/spark）
    paw: { fg: '#6A4785', em: '#FBF0DA', ed: '#7A55A0', el: '#4A2C5E', ln: '#F4E3C3', mo: 'paw' },
    berry: { fg: '#F7B9C5', em: '#FFF6EC', ed: '#C2405C', el: '#B3384F', ln: '#FFF0E6', mo: 'seed' },
    midnight: { fg: '#F3D98B', em: '#F6E2A0', ed: '#33427E', el: '#1E2A57', ln: '#F3D98B', mo: 'star' },
    rabbit: { fg: '#E4D6F4', em: '#FFFFFF', ed: '#C7B3EC', el: '#7E66B4', ln: '#A88FD6', mo: 'cloud' },
    neon: { fg: '#3AE3E8', em: '#FF7CC8', ed: '#221B45', el: '#1A1433', ln: '#3AE3E8', mo: 'grid' },
    rainbow: { fg: '#FFFFFF', em: '#FFFFFF', ed: '#B9A6EC', el: '#7D6BC0', ln: '#FFFFFF', mo: 'spark' }
  };
  function motif(mo, c) {
    switch (mo) {
      case 'paw': return ell(0, 1.6, 3.4, 2.8, c, 0) + circ(-3.6, -2.6, 1.3, c, 0) + circ(-1.3, -4.6, 1.35, c, 0) + circ(1.3, -4.6, 1.35, c, 0) + circ(3.6, -2.6, 1.3, c, 0);
      case 'seed': return path('M0,-4.4C2.8,-4.4 4.2,-1.6 3.4,1.4C2.6,4.2 1,5.4 0,5.4C-1,5.4 -2.6,4.2 -3.4,1.4C-4.2,-1.6 -2.8,-4.4 0,-4.4Z', c, 0) + path('M-2.4,-4.2L0,-2.4L2.4,-4.2L0,-5.8Z', '#9AD0A4', 0) + ell(-1.2, 0, .5, .8, '#FFF3C4', 0) + ell(1.2, 1.6, .5, .8, '#FFF3C4', 0);
      case 'star': return grp(at(0, 0, .55), path(SPARK, c, 0));
      case 'cloud': return path('M-5,2.4C-6.8,2.4 -6.8,-.4 -5,-.6C-5,-3 -2,-3.6 -1,-1.8C0,-4 3.8,-3.6 3.6,-.8C5.8,-.8 5.8,2.4 3.6,2.4Z', c, 0);
      case 'grid': return circ(0, 0, 1.1, c, 0);
      case 'spark': return grp(at(0, 0, .45), path(SPARK, c, 0, null, op(.85)));
    }
    return '';
  }
  // 徽章：兩隻貓從中間的窗台兩側探頭（上面一隻、下面一隻旋轉 180°），整個圖案 180° 對稱
  function emblem(t) {
    var f = t.em, d = t.ed, l = t.el, ln = t.ln, pk = t.id === 'neon' ? '#FFFFFF' : '#F4A6B4', bun = t.id === 'rabbit';
    var half = function () {
      var ears = bun ?
        ell(-6.6, -23, 3.4, 9, f, 1.5, l, ' transform="rotate(-14 -6.6 -23)"') + ell(6.6, -23, 3.4, 9, f, 1.5, l, ' transform="rotate(14 6.6 -23)"') +
        ell(-6.6, -23, 1.5, 6, pk, 0, null, ' transform="rotate(-14 -6.6 -23)"') + ell(6.6, -23, 1.5, 6, pk, 0, null, ' transform="rotate(14 6.6 -23)"') :
        path('M-12.4,-8L-12.6,-21.4C-12.4,-23.6 -10.4,-24.2 -9,-22.8L-2.6,-15.6Z', f, 1.6, l) + path('M2.6,-15.6L9,-22.8C10.4,-24.2 12.4,-23.6 12.6,-21.4L12.4,-8Z', f, 1.6, l) +
        path('M-10.8,-11.6L-10.8,-19.6L-5.8,-14.8Z', pk, 0) + path('M10.8,-11.6L10.8,-19.6L5.8,-14.8Z', pk, 0);
      return ears + path('M-13.4,0C-13.4,-11.4 -7.8,-17.4 0,-17.4C7.8,-17.4 13.4,-11.4 13.4,0Z', f, 1.6, l) +
        ell(-5.4, -8.2, 2.2, 2.7, l, 0) + ell(5.4, -8.2, 2.2, 2.7, l, 0) + circ(-6.1, -9.2, .9, '#fff', 0) + circ(4.7, -9.2, .9, '#fff', 0) +
        path('M-1.2,-4.8H1.2L0,-3.6Z', pk, .7, l) + line('M-2.2,-2.6Q-1.1,-1.6 0,-2.8Q1.1,-1.6 2.2,-2.6', l, .8) +
        ell(-9.6, -4.4, 2.3, 1.3, pk, 0, null, op(.75)) + ell(9.6, -4.4, 2.3, 1.3, pk, 0, null, op(.75));
    };
    var paws = function () {
      return ell(-17.4, -2.2, 3.4, 2.5, f, 1.4, l) + ell(17.4, -2.2, 3.4, 2.5, f, 1.4, l) + line('M-18.4,-3.2V-1.6M-16.4,-3.2V-1.6M16.4,-3.2V-1.6M18.4,-3.2V-1.6', l, .8);
    };
    var e = circ(0, 0, 26.4, d, 1.6, ln) + circ(0, 0, 23.6, 'none', .7, ln, ' stroke-dasharray="1.4 2"' + op(.8)) +
      half() + grp('rotate(180)', half()) +
      rect(-25, -2, 50, 4, 2, ln, 1.2, l) + circ(-8, 0, .8, l, 0) + circ(0, 0, 1, l, 0) + circ(8, 0, .8, l, 0) +
      paws() + grp('rotate(180)', paws());
    var sp = grp(at(-26, -26, .5), path(SPARK, ln, 0)) + grp(at(26, 26, .5), path(SPARK, ln, 0)) + grp(at(26, -26, .36), path(SPARK, ln, 0)) + grp(at(-26, 26, .36), path(SPARK, ln, 0));
    return grp('translate(50 70)', e + sp);
  }
  var backCache = {};
  function backSvg(theme) {
    if (backCache[theme]) return backCache[theme];
    var t = BT[theme] || BT.paw, s = '', x, y, i, j, ang;
    t.id = theme;
    // 圖樣格點：(x,y) 與 (100-x,140-y) 成對，對應的圖樣旋轉 180°
    for (j = 0; j <= 6; j++) {
      for (i = 0; i < 5; i++) {
        x = j % 2 ? i * 25 : 12.5 + i * 25; y = 10 + j * 20;
        if (!(j % 2) && i > 3) continue;
        if (Math.abs(x - 50) < 30 && Math.abs(y - 70) < 34) continue;
        ang = (y < 70 || (y === 70 && x < 50)) ? -18 : 162;
        s += grp(at(x, y, theme === 'grid' ? 1 : 1.35, ang), motif(t.mo, t.fg), null, theme === 'paw' ? .9 : theme === 'rainbow' ? .9 : .8);
      }
    }
    if (t.mo === 'grid') s = line('M0,20H100M0,46H100M0,94H100M0,120H100M20,0V140M80,0V140', t.fg, .5, .35) + line('M0,10H100M0,130H100', '#FF5FB8', .5, .4) + s;
    s += rect(4.5, 4.5, 91, 131, 6, 'none', 1.1, t.ln, op(.85)) + rect(7.2, 7.2, 85.6, 125.6, 4.4, 'none', .6, t.ln, ' stroke-dasharray="2 1.6"' + op(.7));
    // 四角小肉球（左上／右下一對、右上／左下一對）
    s += grp(at(13, 13, .9, -45), motif('paw', t.ln)) + grp(at(87, 127, .9, 135), motif('paw', t.ln)) + grp(at(87, 13, .9, 45), motif('paw', t.ln)) + grp(at(13, 127, .9, -135), motif('paw', t.ln));
    if (theme === 'neon') s += circ(50, 70, 27, 'none', 3.4, '#FF5FB8', op(.25)) + circ(50, 70, 27, 'none', 1, '#FF5FB8');
    s += emblem(t);
    s += txt(50, 33.2, 'CAT PANIC!', 5.4, t.ln, ' letter-spacing=".6"' + op(.9)) + grp('rotate(180 50 70)', txt(50, 33.2, 'CAT PANIC!', 5.4, t.ln, ' letter-spacing=".6"' + op(.9)));
    backCache[theme] = '<svg class="pc-bsvg" viewBox="0 0 100 140" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g stroke-linecap="round" stroke-linejoin="round">' + s + '</g></svg>';
    return backCache[theme];
  }
  function back(theme, opts) {
    opts = opts || {};
    if (!BT[theme]) theme = 'paw';
    return '<div class="pc-back' + (opts.sel ? ' sel' : '') + (opts.dim ? ' dim' : '') + (opts.cls ? ' ' + esc(opts.cls) : '') + '" data-theme="' + theme + '">' + backSvg(theme) + '</div>';
  }

  /* ───────────── 抽牌堆：紙箱 ───────────── */
  var boxSvg = null;
  function makeBox() {
    var C = COAT.orange, s = '';
    s += ell(70, 113, 56, 6, O, 0, null, op(.16));
    // 箱子內部＋偷看的貓（.open 時才露出來）
    s += path('M18,58L36,46H122L104,58Z', '#7A5236', 0);
    s += grp('', grp(at(66, 54, .6), head('orange', 'idle', { ears: 'up', whisk: false })), 'pb-face');
    // 本體
    s += path('M104,58L122,46V96L104,108Z', '#C08A55', 2.4);
    s += path('M18,58H104V108H18Z', '#DCA86E', 2.4);
    s += path('M18,58H104V63H18Z', '#C8945E', 0) + line('M18,58H104', O, 2.4);
    s += rect(54, 58, 14, 50, 0, '#F1D7A8', 0, null, op(.75)) + line('M54,58V108M68,58V108', '#C9A06E', .8);
    s += grp(at(41, 84, 1, -6), rect(-17, -9, 34, 18, 2.6, 'none', 1.6, '#C9584E') + txt(0, -.6, '易碎・小心貓', 5.6, '#C9584E') + txt(0, 6, 'FRAGILE', 3.6, '#C9584E', ' letter-spacing=".8"'), null, .9);
    s += grp(at(88, 92, 1.1, 12), motif('paw', '#9C5A3C'), null, .7);
    s += rect(76, 70, 22, 9, 4.5, '#5A3A26', 1.8) + grp('', ell(82.4, 74.6, 1.9, 2.2, '#F6D766', 0) + ell(91.6, 74.6, 1.9, 2.2, '#F6D766', 0) + ell(82.4, 74.8, .7, 1.6, O, 0) + ell(91.6, 74.8, .7, 1.6, O, 0), 'pb-eyes');
    // 蓋子
    var lid = path('M12,54L32,40H128L108,54Z', '#E9BD86', 2.4) + path('M108,54L128,40V50L108,65Z', '#C99559', 2.4) + path('M12,54H108V65H12Z', '#DFAE73', 2.4) +
      path('M54,40H66L58,54H46Z', '#F6E2B8', 0, null, op(.8)) + rect(46, 54, 14, 11, 0, '#F6E2B8', 0, null, op(.8)) + line('M12,54H108', O, 2.4) +
      ell(58, 46, 4.6, 1.6, '#6E4A30', 0) + ell(84, 46, 4.6, 1.6, '#6E4A30', 0) + ell(36, 47, 1.6, .7, '#9C6A44', 0) + ell(100, 45, 1.6, .7, '#9C6A44', 0);
    s += grp('', lid, 'pb-lid');
    // 耳朵（從蓋子上的洞冒出來）
    var bear = function (x, m) {
      return grp(at(x, 46, 1) + (m ? ' scale(-1 1)' : ''), path('M-6.4,.6C-6.6,-5 -5,-10.6 -2.6,-13C-1.4,-14.2 .2,-13.8 1.2,-12.6C3.4,-9.6 5.6,-4.6 6.4,.6Z', C.f, 2.1) +
        path('M-3.8,-.6C-3.8,-4.6 -3,-8.4 -1.6,-10C-.8,-10.6 .2,-10.2 .8,-9.2C2.2,-6.8 3.4,-3.4 3.8,-.6Z', C.ie, 0));
    };
    s += grp('', bear(57, 0) + bear(83, 1), 'pb-ears');
    s += grp('', drop(116, 26, 1.1, 24) + line('M106,22l4,-6M112,30l7,-2', O, 1.4, .7), 'pb-sweat');
    return '<svg class="pc-boxsvg" viewBox="0 0 140 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g stroke-linecap="round" stroke-linejoin="round">' + s + '</g></svg>';
  }
  function box(opts) {
    opts = opts || {};
    if (!boxSvg) boxSvg = makeBox();
    var c = opts.count;
    return '<div class="pc-box' + (opts.shake ? ' shake' : '') + (opts.hot ? ' hot' : '') + (opts.open ? ' open' : '') + (opts.cls ? ' ' + esc(opts.cls) : '') + '">' +
      '<div class="pc-box-in">' + boxSvg + '</div>' +
      (c != null && c !== false ? '<span class="pc-box-n">' + esc(c) + '</span>' : '') + '</div>';
  }

  /* ───────────── 紙紋：一張 96×96 的雜訊圖，所有卡片共用 ───────────── */
  (function grain() {
    try {
      var cv = document.createElement('canvas'), N = 96, g, im, d, i, r, a;
      cv.width = cv.height = N;
      g = cv.getContext('2d');
      if (!g) return;
      im = g.createImageData(N, N); d = im.data;
      for (i = 0; i < N * N; i++) {
        r = Math.random();
        if (r < .16) { a = 10 + Math.random() * 20; d[i * 4] = 74; d[i * 4 + 1] = 51; d[i * 4 + 2] = 40; d[i * 4 + 3] = a; }
        else if (r < .24) { d[i * 4] = 255; d[i * 4 + 1] = 255; d[i * 4 + 2] = 250; d[i * 4 + 3] = 46; }
      }
      g.putImageData(im, 0, 0);
      // 幾條細纖維
      g.strokeStyle = 'rgba(150,110,80,.10)'; g.lineWidth = .6;
      for (i = 0; i < 9; i++) { var x = Math.random() * N, y = Math.random() * N, an = Math.random() * PI; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an) * 6, y + Math.sin(an) * 6); g.stroke(); }
      var url = cv.toDataURL('image/png');
      var st = document.createElement('style');
      st.id = 'pc-grain-css';
      st.textContent = '.pc-in,.pc-back,.pc-box-n{background-image:url(' + url + ')}' +
        '.pc-back[data-theme="rainbow"]{background-image:url(' + url + '),linear-gradient(135deg,#FFD0DE 0%,#FFE6B6 17%,#D2F4C8 33%,#C4E6FB 50%,#D2F4C8 67%,#FFE6B6 83%,#FFD0DE 100%)}';
      (document.head || document.documentElement).appendChild(st);
    } catch (e) { /* 沒有 canvas 就不要紙紋 */ }
  })();

  window.PanicCards = {
    KINDS: KINDS, CATS: CATS, META: META, THEMES: THEMES,
    MOODS: ['idle', 'panic', 'calm', 'sad', 'crown', 'sleep', 'sly'],
    EXTRA_MOODS: ['disgust', 'wild', 'dizzy', 'puppy', 'mystic', 'focus', 'shock', 'curious', 'wink', 'smart', 'happy'],
    COATS: ['orange', 'black', 'snow', 'calico', 'gray'],
    html: html, art: art, cat: cat, back: back, box: box, icon: icon
  };
})();
