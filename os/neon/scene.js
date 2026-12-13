// 新霓市・2.5D 等距像素場景（NeonScene）
// 每個場所的室內、玩家的家、戶外景點都用這裡畫：沒有圖片素材，地板、牆、家具、人物全部用程式一格一格畫出來。
//   NeonScene.mount(el, model, cb) → handle 或 null（沒有 canvas 時回傳 null，呼叫端改用清單）
//     model = { w, h, floor, wall, light: { night 0–1, wx 'clear|cloud|rain|snow|fog', season }, objs, npcs, me, exits }
//       objs[]：{ code, name, art, sprite, x, y, w, h, rot, tone, tint, seats, on }      on＝開著（燈、螢幕會發光）
//       npcs[]：{ id, n, look: { skin, hair, top, tone, style }, x, y, doing, gear, seat: 坐在哪個物件上, pose }
//       me：{ x, y, av（本體的捏臉資料）或 look, gear: ['bag', 'hat', 'umbrella', 'instrument'], warp: true 才會瞬間移動 }
//       exits[]：{ x, y, n, to }；另外可以給 floorTone、wallTone（顏色）、win: false（牆上不要自動開窗）
//     cb    = { onObj(code), onNpc(id), onExit(to), onMove(code, x, y, rot), onInfo(code) 長按家具, onHold(x, y) 長按地板, onMe() 連點自己 }
//     handle = { update(model), walkTo(code) → Promise<true 到了｜false 走不到>, pose('sit' | 'lie' | 'stand', code), setMode('play' | 'decor'), mode(),
//                select(code), zoom(0 | 1), me(), npc(id), obj(code), canPlace(code, x, y, rot), move(code, x, y, rot), tileXY(x, y), objXY(code),
//                view(), stats(), bench(n), redraw(), destroy(), el, canvas }
//     點家具：先亮起來、玩家走到旁邊，才呼叫 onObj(code) 一次。walkTo 只負責走，不會呼叫 onObj。
//   NeonScene.layout(venue, roomKey, saved) → { w, h, objs, exits, … }   沒有座標的物件自動排位，結果固定
//   NeonScene.path(grid, from, to) → [[x, y], …]                          A*，八方向、不切角
//   NeonScene.order(boxes) → 畫的先後順序（遮擋）
//   NeonScene.thumb(canvasOrSize, kind, params) → canvas                  家具小圖（商店、裝修清單用）
// 座標：格子 (x, y)，x 往畫面右下、y 往畫面左下；(0, 0) 在最裡面的牆角。兩面後牆在 y=0（右邊那面）和 x=0（左邊那面）。
// 物件的 w、h 是「還沒旋轉」的寬和深；rot 0＝正面朝 +y、1＝朝 +x、2＝朝 −y、3＝朝 −x，rot 是奇數時佔地變成 h × w。
(function () {
  'use strict';
  var W = typeof window !== 'undefined' ? window : globalThis;
  if (W.NeonScene && W.NeonScene.v) return;
  var HAS_DOC = typeof document !== 'undefined';

  var HW = 16, HH = 8;            // 一格在畫面上是 32 × 16 邏輯像素的菱形
  var WALLH = 54, FR = 6;         // 牆高、地板側邊的厚度
  var KINDS = ('bed sofa chair bench table desk counter shelf rack cabinet fridge stove sink machine vending screen tv pc terminal ' +
    'piano drum instrument easel plant tree flowerbed lamp streetlamp sign board door gate elevator stairs window bath toilet washer ' +
    'tank ride stall stage booth car train boat statue fountain mailbox bin crate rug mirror wardrobe toy pet book misc').split(' ');
  var FLOORS = ['wood', 'tile', 'grass', 'sand', 'stone', 'metal', 'carpet'];

  function dict() { return Object.create(null); }                 // 沒有原型的對照表：名字叫 constructor、toString 的也不會撞到內建的東西
  function set(s) { var o = dict(), a = s.split(' '), i; for (i = 0; i < a.length; i++) o[a[i]] = 1; return o; }
  var KSET = set(KINDS.join(' '));
  // 靠牆排的東西（排位用）
  var WALLSET = set('shelf rack cabinet fridge screen board window door wardrobe mirror sign tv elevator stairs counter');
  // 靠牆時直接掛在牆上、不擋路的東西
  var FLATSET = set('window board mirror sign screen door elevator');
  var BIGSET = set('bed sofa table desk stage ride tank');
  var HUGSET = set('bed sofa desk tank stage');          // 牆邊還有空位時，喜歡靠牆
  var EDGESET = set('machine vending terminal plant lamp bin crate washer sink stove toilet mailbox booth pc fridge streetlamp tree flowerbed statue cabinet gate bath wardrobe shelf rack');
  var OUTSET = set('tree streetlamp fountain flowerbed car boat ride stall gate statue mailbox');
  var FRONTSET = set('desk pc piano easel counter');      // 有正面的：椅子放在正面那一側
  var DEF_SIZE = { bed: [1, 2], sofa: [2, 1], bench: [2, 1], desk: [2, 1], counter: [2, 1], piano: [2, 1], stage: [3, 2], ride: [2, 2], tank: [2, 1],
    car: [2, 1], train: [3, 1], boat: [2, 1], fountain: [2, 2], rug: [2, 2], stall: [2, 1], bath: [2, 1], tv: [2, 1] };
  var REL = { chair: ['table', 'desk', 'pc', 'piano', 'easel', 'counter'], lamp: ['bed', 'sofa', 'desk'], plant: ['sofa', 'bench', 'counter'],
    book: ['sofa', 'desk', 'bed'], toy: ['bed', 'sofa'], pet: ['sofa', 'bed'], bin: ['desk', 'counter', 'stall', 'bench'], crate: ['stall', 'counter'],
    instrument: ['stage', 'piano'], drum: ['stage'], easel: ['table'], misc: ['table'] };
  var SEATKIND = { bed: 'lie', sofa: 'sit', chair: 'sit', bench: 'sit', bath: 'lie', toilet: 'sit', piano: 'sit', ride: 'sit', car: 'sit', boat: 'sit', train: 'sit', stage: 'sit', booth: 'sit' };

  // ---------- 小工具 ----------
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function int(v, d) { v = Number(v); return v === v && isFinite(v) ? Math.round(v) : d; }
  function hash2(a, b) {
    var n = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16;
    return (n >>> 0) / 4294967296;
  }
  function hashStr(s) { var h = 2166136261, i; s = String(s); for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ---------- 顏色 ----------
  function rgb(c) {
    c = String(c || '#888888');
    if (c.length === 4) return [parseInt(c[1] + c[1], 16), parseInt(c[2] + c[2], 16), parseInt(c[3] + c[3], 16)];
    return [parseInt(c.substr(1, 2), 16) || 0, parseInt(c.substr(3, 2), 16) || 0, parseInt(c.substr(5, 2), 16) || 0];
  }
  function h2(n) { n = clamp(Math.round(n), 0, 255); return (n < 16 ? '0' : '') + n.toString(16); }
  function hex(r, g, b) { return '#' + h2(r) + h2(g) + h2(b); }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return hex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); }
  var RAMPS = {};
  // 一個顏色配出亮、中、暗三階（亮的偏暖、暗的偏紫藍，像素畫常用的配法），再加描邊色
  function ramp(c) {
    var r = RAMPS[c]; if (r) return r;
    r = RAMPS[c] = { hh: mix(c, '#ffffff', 0.5), h: mix(c, '#fff3d8', 0.3), m: c, l: mix(c, '#3b2a60', 0.24), d: mix(c, '#2c1d4c', 0.44), o: mix(c, '#1d1330', 0.72) };
    return r;
  }
  var NAMED = { w: '#f3ede2', white: '#f3ede2', k: '#3d3a4c', black: '#3d3a4c', r: '#d9584f', red: '#d9584f', b: '#6f9fd8', blue: '#6f9fd8',
    g: '#6dbb7a', green: '#6dbb7a', y: '#f0c75e', yellow: '#f0c75e', p: '#f2a0b9', pink: '#f2a0b9', o: '#ee9a4d', orange: '#ee9a4d',
    v: '#a487e0', violet: '#a487e0', purple: '#a487e0', n: '#b98152', brown: '#b98152', wood: '#c08a58', natural: '#c9a06e', c: '#f1e3c4', cream: '#f1e3c4',
    t: '#58b8b0', teal: '#58b8b0', s: '#aab3c2', silver: '#b9c1cf', grey: '#9aa1b0', gray: '#9aa1b0', gold: '#e0b64a', navy: '#3d4f8a', mint: '#9ad8c0',
    beige: '#eadcc0', sky: '#8fd0ee', rose: '#e58a9c', lime: '#b5d96a', dark: '#3d3a4c', light: '#f3ede2' };
  var CJK = [['奶油', '#f1e3c4'], ['米', '#eadcc0'], ['杏', '#f0d2b0'], ['薄荷', '#9ad8c0'], ['咖啡', '#8a5a3c'], ['胡桃', '#8a5a3c'], ['原木', '#c9a06e'],
    ['白', '#f3ede2'], ['黑', '#3d3a4c'], ['灰', '#9aa1b0'], ['銀', '#b9c1cf'], ['金', '#e0b64a'], ['紅', '#d9584f'], ['粉', '#f2a0b9'], ['櫻', '#f4b4c8'],
    ['橘', '#ee9a4d'], ['橙', '#ee9a4d'], ['黃', '#f0c75e'], ['綠', '#6dbb7a'], ['青', '#58b8b0'], ['藍', '#6f9fd8'], ['靛', '#4d5fa8'], ['紫', '#a487e0'],
    ['棕', '#b98152'], ['褐', '#9a6a44'], ['木', '#c08a58'], ['霓', '#e86ad0'], ['海', '#5fb0d8'], ['天', '#8fd0ee']];
  var PAL = ['#d9584f', '#ee9a4d', '#f0c75e', '#6dbb7a', '#58b8b0', '#6f9fd8', '#a487e0', '#f2a0b9', '#b98152', '#aab3c2'];
  // 把資料裡的顏色（#rrggbb、代號、中文色名）變成畫得出來的顏色；看不懂的字串固定對到調色盤裡的一個顏色
  function colorOf(v, def) {
    if (v == null || v === '') return def;
    if (typeof v === 'number') return PAL[Math.abs(v | 0) % PAL.length];
    var s = String(v), i;
    if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(s)) return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toLowerCase();
    var k = s.toLowerCase();
    if (NAMED.hasOwnProperty(k)) return NAMED[k];
    for (i = 0; i < CJK.length; i++) if (s.indexOf(CJK[i][0]) >= 0) return CJK[i][1];
    return PAL[hashStr(s) % PAL.length];
  }

  // ---------- 格子與尋路 ----------
  function mkGrid(w, h) { return { w: w, h: h, b: new Uint8Array(w * h) }; }
  function normGrid(grid) {
    if (!grid) return null;
    if (grid.b && grid.w > 0 && grid.h > 0) return grid;
    if (Array.isArray(grid) && grid.length && (Array.isArray(grid[0]) || typeof grid[0] === 'string')) {
      var h = grid.length, w = grid[0].length, G = mkGrid(w, h), x, y, c;
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) { c = grid[y][x]; G.b[y * w + x] = (c && c !== '.' && c !== ' ' && c !== '0') ? 1 : 0; }
      return G;
    }
    return null;
  }
  var DX = [1, 0, -1, 0, 1, -1, -1, 1], DY = [0, 1, 0, -1, 1, 1, -1, -1];
  // 小頂堆：存「排序鍵 × 65536 + 格子編號」的數字（鍵小的先出，一樣就比編號，結果才固定）
  function heapPush(hp, v) {
    var i = hp.length, p; hp.push(v);
    while (i > 0) { p = (i - 1) >> 1; if (hp[p] <= v) break; hp[i] = hp[p]; i = p; }
    hp[i] = v;
  }
  function heapPop(hp) {
    var top = hp[0], v = hp.pop(), n = hp.length, i = 0, l, r, c;
    if (!n) return top;
    for (;;) {
      l = 2 * i + 1; if (l >= n) break;
      r = l + 1; c = (r < n && hp[r] < hp[l]) ? r : l;
      if (v <= hp[c]) break;
      hp[i] = hp[c]; i = c;
    }
    hp[i] = v; return top;
  }
  // A*：八方向，直走 10、斜走 14；斜走時兩邊的格子都要是空的（不切角）。走不到回傳 []。
  function path(grid, from, to) {
    var G = normGrid(grid); if (!G || !from || !to) return [];
    var w = G.w, h = G.h, b = G.b, sx = from[0] | 0, sy = from[1] | 0, tx = to[0] | 0, ty = to[1] | 0;
    if (sx < 0 || sy < 0 || sx >= w || sy >= h || tx < 0 || ty < 0 || tx >= w || ty >= h) return [];
    if (b[ty * w + tx]) return [];
    if (sx === tx && sy === ty) return [[sx, sy]];
    var n = w * h, g = new Int32Array(n), came = new Int32Array(n), st = new Uint8Array(n), hp = [], M = 65536;
    var s = sy * w + sx, t = ty * w + tx, cur, cx, cy, d, nx, ny, ni, ng, dx, dy, mn, hh;
    while (M < n) M *= 2;                                  // 很大的格子：格子編號要放得進排序鍵的尾數
    came[s] = -1; st[s] = 1; heapPush(hp, s);
    while (hp.length) {
      cur = heapPop(hp) % M;
      if (st[cur] === 2) continue;
      st[cur] = 2;
      if (cur === t) break;
      cx = cur % w; cy = (cur - cx) / w;
      for (d = 0; d < 8; d++) {
        nx = cx + DX[d]; ny = cy + DY[d];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        ni = ny * w + nx;
        if (b[ni] || st[ni] === 2) continue;
        if (d > 3 && (b[cy * w + nx] || b[ny * w + cx])) continue;
        ng = g[cur] + (d > 3 ? 14 : 10);
        if (st[ni] === 1 && ng >= g[ni]) continue;
        dx = nx > tx ? nx - tx : tx - nx; dy = ny > ty ? ny - ty : ty - ny; mn = dx < dy ? dx : dy;
        hh = 10 * (dx + dy) - 6 * mn;
        g[ni] = ng; came[ni] = cur; st[ni] = 1;
        heapPush(hp, ((ng + hh) * 2048 + (hh > 2047 ? 2047 : hh)) * M + ni);
      }
    }
    if (st[t] !== 2) return [];
    var out = [];
    for (cur = t; cur !== -1; cur = came[cur]) out.push([cur % w, (cur - cur % w) / w]);
    out.reverse(); return out;
  }
  function pathCost(p) { var c = 0, i; for (i = 1; i < p.length; i++) c += (p[i][0] !== p[i - 1][0] && p[i][1] !== p[i - 1][1]) ? 14 : 10; return c; }
  // 從一格出發，到每一格要走多遠（走不到是 -1）
  function flood(grid, from) {
    var G = normGrid(grid), w = G.w, h = G.h, b = G.b, n = w * h, g = new Int32Array(n), st = new Uint8Array(n), hp = [], i, M = 65536;
    while (M < n) M *= 2;
    for (i = 0; i < n; i++) g[i] = -1;
    var sx = from[0] | 0, sy = from[1] | 0; if (sx < 0 || sy < 0 || sx >= w || sy >= h) return g;
    var s = sy * w + sx, cur, cx, cy, d, nx, ny, ni, ng;
    g[s] = 0; st[s] = 1; heapPush(hp, s);
    while (hp.length) {
      cur = heapPop(hp) % M; if (st[cur] === 2) continue; st[cur] = 2;
      cx = cur % w; cy = (cur - cx) / w;
      for (d = 0; d < 8; d++) {
        nx = cx + DX[d]; ny = cy + DY[d];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        ni = ny * w + nx; if (b[ni] || st[ni] === 2) continue;
        if (d > 3 && (b[cy * w + nx] || b[ny * w + cx])) continue;
        ng = g[cur] + (d > 3 ? 14 : 10);
        if (st[ni] === 1 && ng >= g[ni]) continue;
        g[ni] = ng; st[ni] = 1; heapPush(hp, ng * M + ni);
      }
    }
    return g;
  }

  // ---------- 物件的佔地 ----------
  function kindOf(o) { return o && KSET[o.sprite] ? o.sprite : 'misc'; }
  function fw(o) { return (o.rot & 1) ? (o.h || 1) : (o.w || 1); }
  function fd(o) { return (o.rot & 1) ? (o.w || 1) : (o.h || 1); }
  // 掛在牆上（不擋路）：有牆的房間、是牆面類的東西、貼著它面對的那面牆
  function isFlat(o, wall) {
    if (!wall || !FLATSET[kindOf(o)]) return false;
    return ((o.rot | 0) === 0 && o.y === 0) || ((o.rot | 0) === 1 && o.x === 0);
  }
  function blocks(o, wall) { return kindOf(o) !== 'rug' && !isFlat(o, wall); }
  function gridOf(model, skipCode) {
    var w = model.w | 0, h = model.h | 0, G = mkGrid(w, h), objs = model.objs || [], i, o, x, y, x1, y1, wall = model.wall !== false;
    for (i = 0; i < objs.length; i++) {
      o = objs[i]; if (!o || o.code === skipCode || !blocks(o, wall)) continue;
      x1 = Math.min(w, o.x + fw(o)); y1 = Math.min(h, o.y + fd(o));
      for (y = Math.max(0, o.y); y < y1; y++) for (x = Math.max(0, o.x); x < x1; x++) G.b[y * w + x] = 1;
    }
    return G;
  }
  // 可以站著跟這個物件互動的格子：擋路的物件是貼著它四邊的空格；不擋路的（地毯、牆上的東西）是它自己那幾格
  function accessTiles(G, o, wall) {
    var out = [], w = G.w, h = G.h, x0 = o.x, y0 = o.y, x1 = o.x + fw(o), y1 = o.y + fd(o), x, y;
    function add(x, y) { if (x >= 0 && y >= 0 && x < w && y < h && !G.b[y * w + x]) out.push([x, y]); }
    if (!blocks(o, wall)) { for (y = y0; y < y1; y++) for (x = x0; x < x1; x++) add(x, y); if (out.length) return out; }
    for (x = x0; x < x1; x++) add(x, y1);
    for (y = y0; y < y1; y++) add(x1, y);
    for (y = y0; y < y1; y++) add(x0 - 1, y);
    for (x = x0; x < x1; x++) add(x, y0 - 1);
    return out;
  }

  // ---------- 遮擋順序 ----------
  // 兩個佔地的先後：-1＝a 先畫（a 在後面）、1＝a 後畫、0＝在畫面上左右錯開，誰先都可以
  function cmpBox(a, b) {
    var e = 0.001;
    if (a.x1 - a.y0 <= b.x0 - b.y1 + e || b.x1 - b.y0 <= a.x0 - a.y1 + e) return 0;
    var ab = a.x1 <= b.x0 + e || a.y1 <= b.y0 + e, ba = b.x1 <= a.x0 + e || b.y1 <= a.y0 + e;
    if (ab && !ba) return -1;
    if (ba && !ab) return 1;
    if (ab && ba) return 0;
    var za = a.z || 0, zb = b.z || 0;                      // 佔地重疊（坐在椅子上的人）：看層次
    if (za !== zb) return za < zb ? -1 : 1;
    var ca = a.x0 + a.x1 + a.y0 + a.y1, cb = b.x0 + b.x1 + b.y0 + b.y1;
    return ca < cb ? -1 : ca > cb ? 1 : 0;
  }
  var ordN = 0, ordAdj = null, ordIn = null, ordDone = null, ordKey = null;
  // 畫的順序：items = [{ x0, y0, x1, y1, z }]（格子座標，可以是小數），回傳索引陣列（先畫的在前）。
  // 多格的家具不能只比中心點，這裡兩兩比較後做拓撲排序；人物用一個小方塊代表，繞著桌子走也不會忽前忽後。
  function order(items, out) {
    var n = items.length, i, j, c, k, best, bk;
    out = out || []; out.length = n;
    if (n > ordN) { ordN = n + 24; ordAdj = new Uint8Array(ordN * ordN); ordIn = new Int16Array(ordN); ordDone = new Uint8Array(ordN); ordKey = new Float32Array(ordN); }
    for (i = 0; i < n; i++) { ordIn[i] = 0; ordDone[i] = 0; ordKey[i] = items[i].x0 + items[i].x1 + items[i].y0 + items[i].y1; }
    for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) {
      c = cmpBox(items[i], items[j]);
      ordAdj[i * n + j] = c < 0 ? 1 : 0; ordAdj[j * n + i] = c > 0 ? 1 : 0;
      if (c < 0) ordIn[j]++; else if (c > 0) ordIn[i]++;
    }
    for (k = 0; k < n; k++) {
      best = -1; bk = 0;
      for (i = 0; i < n; i++) if (!ordDone[i] && ordIn[i] === 0 && (best < 0 || ordKey[i] < bk)) { best = i; bk = ordKey[i]; }
      if (best < 0) for (i = 0; i < n; i++) if (!ordDone[i] && (best < 0 || ordKey[i] < bk)) { best = i; bk = ordKey[i]; }   // 理論上不會有循環；真的遇到就照中心點
      ordDone[best] = 1; out[k] = best;
      for (j = 0; j < n; j++) if (ordAdj[best * n + j] && !ordDone[j]) ordIn[j]--;
    }
    return out;
  }

  // ---------- 自動排位 ----------
  var OUT_WORDS = ['公園', '廣場', '沙灘', '海灘', '花園', '植物園', '碼頭', '夜市', '市集', '天台', '街', '步道', '操場', '露台', '遊樂'];
  function guessWall(venue, items) {
    if (venue.wall === false || venue.outdoor === true) return false;
    if (venue.wall === true || venue.outdoor === false) return true;
    var n = 0, out = 0, i;
    for (i = 0; i < items.length; i++) { if (items[i].rug) continue; n++; if (OUTSET[items[i].kind]) out++; }
    return !(out >= 2 && out * 3 >= n);
  }
  function guessFloor(venue, wall) {
    if (FLOORS.indexOf(venue.floor) >= 0) return venue.floor;
    var s = String(venue.name || '') + ' ' + String(venue.cat || '') + ' ' + String(venue.blurb || '');
    function has(a) { for (var i = 0; i < a.length; i++) if (s.indexOf(a[i]) >= 0) return true; return false; }
    if (!wall) return has(['沙灘', '海灘', '海月']) ? 'sand' : has(['公園', '花園', '植物', '草', '農', '森']) ? 'grass' : 'stone';
    if (has(['實驗', '科技', '機房', '車站', '地鐵', '工廠', '倉庫', '太空'])) return 'metal';
    if (has(['劇院', '酒店', '飯店', '影城', '電影', '錄音', '圖書', '書庫', '檔案館', '休息室'])) return 'carpet';
    if (has(['百貨', '商店', '超市', '便利', '診所', '醫', '銀行', '水族', '浴', '廚', '冰', '購物', '市場'])) return 'tile';
    if (has(['美術', '展', '博物', '古董', '大堂', '大廳'])) return 'stone';
    return 'wood';
  }
  // 從物件的 vars（可換的款式）和目前狀態找出要畫的顏色：第一組款式是主色、第二組是配色
  function varTone(o, st) {
    var out = { tone: undefined, tint: undefined }, v = o && o.vars, keys, i, k, opts, sel, j, lab;
    if (!v || typeof v !== 'object') return out;
    keys = Object.keys(v);
    for (i = 0; i < keys.length && i < 2; i++) {
      k = keys[i]; opts = v[k]; if (!Array.isArray(opts) || !opts.length) continue;
      sel = st && st[k] != null ? st[k] : (o.st && o.st[k] != null ? o.st[k] : null); lab = null;
      for (j = 0; j < opts.length; j++) if (Array.isArray(opts[j]) && opts[j][0] === sel) lab = opts[j];
      if (!lab) lab = Array.isArray(opts[0]) ? opts[0] : [opts[0], opts[0]];
      out[i ? 'tint' : 'tone'] = colorOf(/^#/.test(String(lab[0])) ? lab[0] : (String(lab[1] || '') + String(lab[0] || '')), undefined);
    }
    return out;
  }
  function byCode(a, b) { return a.code < b.code ? -1 : a.code > b.code ? 1 : 0; }
  function mkItem(o, idx) {
    var kind = kindOf(o), sz = Array.isArray(o.size) && o.size.length >= 2 ? o.size : (DEF_SIZE[kind] || [1, 1]);
    var w = clamp(int(sz[0], 1), 1, 6), d = clamp(int(sz[1], 1), 1, 6);
    return { o: o, i: idx, code: String(o.code), kind: kind, w: w, d: d, rug: kind === 'rug', x: -1, y: -1, rot: 0, fw: w, fd: d, flat: false, put: false, fix: false, sv: false };
  }
  function lMark(L, it, on) {
    var x, y, i;
    for (y = it.y; y < it.y + it.fd; y++) for (x = it.x; x < it.x + it.fw; x++) {
      i = y * L.RW + x;
      if (it.rug) L.rug[i] = on ? 1 : 0; else L.occ[i] = on ? (it.flat ? 2 : 1) : (L.keep[i] ? 3 : 0);
    }
  }
  function lFits(L, it, x, y, rot) {
    var w = rot & 1 ? it.d : it.w, d = rot & 1 ? it.w : it.d, xx, yy, i;
    if (x < 0 || y < 0 || x + w > L.RW || y + d > L.RH) return false;
    for (yy = y; yy < y + d; yy++) for (xx = x; xx < x + w; xx++) {
      i = yy * L.RW + xx;
      if (it.rug) { if (L.rug[i]) return false; } else if (L.occ[i]) return false;
    }
    return true;
  }
  function lPut(L, it, x, y, rot) {
    it.x = x; it.y = y; it.rot = rot; it.fw = rot & 1 ? it.d : it.w; it.fd = rot & 1 ? it.w : it.d;
    it.flat = !!(!it.rug && L.wall && FLATSET[it.kind] && ((rot === 0 && y === 0) || (rot === 1 && x === 0)));
    lMark(L, it, true); it.put = true; L.placed.push(it);
  }
  function lTake(L, it) {
    var i = L.placed.indexOf(it); if (i >= 0) L.placed.splice(i, 1);
    lMark(L, it, false); it.put = false;
  }
  function lAccess(L, p, seen) {
    var w = L.RW, h = L.RH, x, y;
    function ok(x, y) { return x >= 0 && y >= 0 && x < w && y < h && seen[y * w + x] === 1; }
    if (p.rug || p.flat) for (y = p.y; y < p.y + p.fd; y++) for (x = p.x; x < p.x + p.fw; x++) if (ok(x, y)) return true;
    for (x = p.x; x < p.x + p.fw; x++) if (ok(x, p.y + p.fd) || ok(x, p.y - 1)) return true;
    for (y = p.y; y < p.y + p.fd; y++) if (ok(p.x + p.fw, y) || ok(p.x - 1, y)) return true;
    return false;
  }
  // 從入口走得到哪些格子；回傳走不到的物件
  function lReach(L) {
    var w = L.RW, h = L.RH, n = w * h, seen = L.seen, q = L.q, qh = 0, qt = 0, i, c, x, y, bad = [];
    for (i = 0; i < n; i++) seen[i] = 0;
    c = L.ey * w + L.ex; seen[c] = 1; q[qt++] = c;
    while (qh < qt) {
      c = q[qh++]; x = c % w; y = (c - x) / w;
      if (x + 1 < w && !seen[c + 1] && L.occ[c + 1] !== 1) { seen[c + 1] = 1; q[qt++] = c + 1; }
      if (x > 0 && !seen[c - 1] && L.occ[c - 1] !== 1) { seen[c - 1] = 1; q[qt++] = c - 1; }
      if (y + 1 < h && !seen[c + w] && L.occ[c + w] !== 1) { seen[c + w] = 1; q[qt++] = c + w; }
      if (y > 0 && !seen[c - w] && L.occ[c - w] !== 1) { seen[c - w] = 1; q[qt++] = c - w; }
    }
    for (i = 0; i < L.placed.length; i++) if (!lAccess(L, L.placed[i], seen)) bad.push(L.placed[i]);
    return bad;
  }
  function lTryPut(L, it, x, y, rot) {
    if (!lFits(L, it, x, y, rot)) return false;
    lPut(L, it, x, y, rot);
    if (it.rug || !lReach(L).length) return true;
    lTake(L, it); return false;
  }
  function lGap(p, x, y, w, d) {      // 兩個佔地之間隔幾格（貼著是 0）
    var gx = Math.max(0, x - (p.x + p.fw), p.x - (x + w)), gy = Math.max(0, y - (p.y + p.fd), p.y - (y + d));
    return gx > gy ? gx : gy;
  }
  function lNearest(L, it, x, y, w, d, bigOnly) {
    var best = 9, i, p, g;
    for (i = 0; i < L.placed.length; i++) {
      p = L.placed[i]; if (p === it || p.rug || p.flat) continue;
      if (bigOnly && !(BIGSET[p.kind] || p.w * p.d >= 2) ) continue;
      g = lGap(p, x, y, w, d); if (g < best) best = g;
    }
    return best;
  }
  function lWalls(L, items) {
    var wl = [], i, it, total = 0;
    for (i = 0; i < items.length; i++) { it = items[i]; if (!it.put && !it.rug && WALLSET[it.kind]) { wl.push(it); total += it.w; } }
    wl.sort(byCode);
    var slack = (L.RW - 1) + (L.RH - 2) - total, gapEvery = slack >= wl.length ? 1 : slack * 2 >= wl.length ? 2 : 0;
    var nx = 1, wy = 1, cnt = 0, pass, useN, pos, done, x, y;
    for (i = 0; i < wl.length; i++) {
      it = wl[i]; done = 0;
      var firstN = (L.RW - nx) >= (L.RH - 1 - wy);
      for (pass = 0; pass < 2 && !done; pass++) {
        useN = pass === 0 ? firstN : !firstN;
        if (useN) { for (pos = nx; pos + it.w <= L.RW && !done; pos++) if (lTryPut(L, it, pos, 0, 0)) { done = 1; nx = pos + it.w; } }
        else { for (pos = wy; pos + it.w <= L.RH - 1 && !done; pos++) if (lTryPut(L, it, 0, pos, 1)) { done = 2; wy = pos + it.w; } }
      }
      if (!done) continue;
      cnt++;
      if (gapEvery && cnt % gapEvery === 0) { if (done === 1) nx++; else wy++; }
      // 正前方那一排盡量留空，才走得過去
      if (done === 1) { y = it.fd; if (y < L.RH) for (x = it.x; x < it.x + it.fw; x++) L.soft[y * L.RW + x] = 1; }
      else { x = it.fw; if (x < L.RW) for (y = it.y; y < it.y + it.fd; y++) L.soft[y * L.RW + x] = 1; }
    }
  }
  function lRing(L, x, y, w, d) {
    var xx, yy;
    for (yy = y - 1; yy <= y + d; yy++) for (xx = x - 1; xx <= x + w; xx++) {
      if (xx < 0 || yy < 0 || xx >= L.RW || yy >= L.RH) continue;
      if (xx >= x && xx < x + w && yy >= y && yy < y + d) continue;
      if (L.occ[yy * L.RW + xx] === 1) return false;
    }
    return true;
  }
  function lPlaceBig(L, it) {
    var mode, rot, x, y, w, d, hug, sc, cands, i, xx, yy, soft, c;
    for (mode = 0; mode < 3; mode++) {
      cands = [];
      for (rot = 0; rot < 2; rot++) {
        if (rot === 1 && it.w === it.d && !HUGSET[it.kind]) continue;
        w = rot ? it.d : it.w; d = rot ? it.w : it.d;
        for (y = 0; y + d <= L.RH; y++) for (x = 0; x + w <= L.RW; x++) {
          if (!lFits(L, it, x, y, rot)) continue;
          hug = !!HUGSET[it.kind] && ((rot === 0 && y === 0 && x >= 1) || (rot === 1 && x === 0 && y >= 1));
          if (mode < 2) {
            if (!hug && (x < 2 || y < 2)) continue;                    // 不靠牆的大件，離牆至少留一條走道
            if (x + w > L.RW - 1 || y + d > L.RH - 1) continue;        // 前面留一排
            if (mode === 0 && !lRing(L, x, y, w, d)) continue;         // 四周一圈不貼別的家具
          }
          soft = 0;
          for (yy = y; yy < y + d; yy++) for (xx = x; xx < x + w; xx++) if (L.soft[yy * L.RW + xx]) soft++;
          sc = Math.min(lNearest(L, it, x, y, w, d, true), 4) * 10 + (hug ? 26 : 0) - soft * 6 -
            (Math.abs(x + w / 2 - L.RW / 2) + Math.abs(y + d / 2 - (L.RH / 2 - 0.5))) * 2;
          cands.push([sc, y, x, rot]);
        }
      }
      cands.sort(function (a, b) { return (b[0] - a[0]) || (a[1] - b[1]) || (a[2] - b[2]) || (a[3] - b[3]); });
      for (i = 0; i < cands.length && i < 80; i++) { c = cands[i]; if (lTryPut(L, it, c[2], c[1], c[3])) return true; }
    }
    return false;
  }
  function lPlaceSmall(L, it, attach) {
    var cands = [], rel = REL[it.kind], j, p, r, x, y, base, i, c, fr, isSeat = it.kind === 'chair';
    function add(x, y, rot, sc) { if (lFits(L, it, x, y, rot)) cands.push([sc - (L.soft[y * L.RW + x] ? 4 : 0), y, x, rot, null]); }
    if (rel) for (j = 0; j < L.placed.length; j++) {
      p = L.placed[j]; r = rel.indexOf(p.kind); if (r < 0 || p.flat) continue;
      base = 300 - r * 10 - (attach[p.code] || 0) * 12;
      fr = (isSeat && FRONTSET[p.kind]) ? (p.rot & 3) : -1;            // 書桌、鋼琴這類有正面的：椅子放在正面那一側、面向它
      i = cands.length;
      for (x = p.x; x < p.x + p.fw; x++) add(x, p.y - 1, 0, base + (fr === 2 ? 9 : 0));
      for (y = p.y; y < p.y + p.fd; y++) add(p.x + p.fw, y, isSeat ? 3 : 0, base - 1 + (fr === 1 ? 9 : 0));
      for (y = p.y; y < p.y + p.fd; y++) add(p.x - 1, y, isSeat ? 1 : 0, base - 2 + (fr === 3 ? 9 : 0));
      for (x = p.x; x < p.x + p.fw; x++) add(x, p.y + p.fd, isSeat ? 2 : 0, base - 3 + (fr === 0 ? 9 : 0));
      for (; i < cands.length; i++) cands[i][4] = p.code;
    }
    if (EDGESET[it.kind] || WALLSET[it.kind]) {
      for (x = 1; x < L.RW; x++) add(x, 0, 0, 150 + Math.min(lNearest(L, it, x, 0, 1, 1, false), 3) * 6);
      for (y = 1; y < L.RH - 1; y++) add(0, y, 1, 149 + Math.min(lNearest(L, it, 0, y, 1, 1, false), 3) * 6);
      for (y = 1; y < L.RH - 1; y++) add(L.RW - 1, y, 0, 110 + Math.min(lNearest(L, it, L.RW - 1, y, 1, 1, false), 3) * 6);
      for (x = 1; x < L.RW - 1; x++) if (Math.abs(x - L.ex) > 1) add(x, L.RH - 1, 1, 100 + Math.min(lNearest(L, it, x, L.RH - 1, 1, 1, false), 3) * 6);
    }
    for (y = 1; y < L.RH - 1; y++) for (x = 1; x < L.RW - 1; x++)
      add(x, y, 0, Math.min(lNearest(L, it, x, y, 1, 1, false), 3) * 8 - (Math.abs(x + 0.5 - L.RW / 2) + Math.abs(y + 0.5 - L.RH / 2)));
    for (y = 0; y < L.RH; y++) for (x = 0; x < L.RW; x++) add(x, y, 0, -100);           // 真的沒地方了：哪裡有空放哪裡
    cands.sort(function (a, b) { return (b[0] - a[0]) || (a[1] - b[1]) || (a[2] - b[2]) || (a[3] - b[3]); });
    for (i = 0; i < cands.length; i++) {
      c = cands[i];
      if (lTryPut(L, it, c[2], c[1], c[3])) { if (c[4]) attach[c[4]] = (attach[c[4]] || 0) + 1; return true; }
    }
    return false;
  }
  function lPlaceRug(L, it) {
    var best = null, rot, w, d, x, y, xx, yy, sc, v;
    for (rot = 0; rot < 2; rot++) {
      if (rot === 1 && it.w === it.d) continue;
      w = rot ? it.d : it.w; d = rot ? it.w : it.d;
      for (y = 0; y + d <= L.RH; y++) for (x = 0; x + w <= L.RW; x++) {
        if (!lFits(L, it, x, y, rot)) continue;
        sc = -(Math.abs(x + w / 2 - L.RW / 2) + Math.abs(y + d / 2 - L.RH / 2)) * 0.5 - ((x === 0 || y === 0) ? 4 : 0);
        for (yy = y; yy < y + d; yy++) for (xx = x; xx < x + w; xx++) { v = L.occ[yy * L.RW + xx]; sc += v === 0 ? 2 : v === 3 ? 1 : v === 2 ? 0 : L.under[yy * L.RW + xx] ? 3 : -2; }
        if (!best || sc > best[0]) best = [sc, x, y, rot];
      }
    }
    if (!best) return false;
    lPut(L, it, best[1], best[2], best[3]); return true;
  }
  function lGrid(L) { var G = mkGrid(L.RW, L.RH), i; for (i = 0; i < G.b.length; i++) G.b[i] = L.occ[i] === 1 ? 1 : 0; return G; }
  function lPathOk(L, G, p) {
    var acc = accessTiles(G, { x: p.x, y: p.y, w: p.fw, h: p.fd, rot: 0, sprite: (p.rug || p.flat) ? 'rug' : 'misc' }, false), i;
    for (i = 0; i < acc.length; i++) if (path(G, [L.ex, L.ey], acc[i]).length) return true;
    return false;
  }
  function lTry(items, RW, RH, wall) {
    var n = RW * RH, L = { RW: RW, RH: RH, wall: wall, occ: new Uint8Array(n), rug: new Uint8Array(n), soft: new Uint8Array(n), under: new Uint8Array(n),
      keep: new Uint8Array(n), seen: new Uint8Array(n), q: new Int32Array(n), placed: [], ex: RW >> 1, ey: RH - 1 };
    var i, it, o, rot, attach = dict(), list, G, x, y, done;
    for (i = 0; i < items.length; i++) { it = items[i]; it.put = false; it.fix = false; it.sv = false; it.flat = false; it.x = it.y = -1; }
    L.keep[L.ey * RW + L.ex] = 1; L.keep[(L.ey - 1) * RW + L.ex] = 1;          // 入口和它前面那一格不放東西
    L.occ[L.ey * RW + L.ex] = 3; L.occ[(L.ey - 1) * RW + L.ex] = 3;
    // 資料裡已經寫好座標的，先放
    for (i = 0; i < items.length; i++) {
      it = items[i]; o = it.o;
      if (typeof o.x === 'number' && typeof o.y === 'number') { rot = int(o.rot, 0) & 3; if (lFits(L, it, int(o.x, -1), int(o.y, -1), rot)) { lPut(L, it, int(o.x, -1), int(o.y, -1), rot); it.fix = true; } }
    }
    lWalls(L, items);
    list = [];
    for (i = 0; i < items.length; i++) { it = items[i]; if (!it.put && !it.rug && (BIGSET[it.kind] || it.w * it.d >= 2)) list.push(it); }
    list.sort(function (a, b) { return (b.w * b.d - a.w * a.d) || byCode(a, b); });
    for (i = 0; i < list.length; i++) if (!lPlaceBig(L, list[i])) return null;
    list = [];
    for (i = 0; i < items.length; i++) { it = items[i]; if (!it.put && !it.rug) list.push(it); }
    list.sort(byCode);
    for (i = 0; i < list.length; i++) if (!lPlaceSmall(L, list[i], attach)) return null;
    for (i = 0; i < L.placed.length; i++) {
      it = L.placed[i];
      if (it.kind === 'table' || it.kind === 'sofa' || it.kind === 'bed') for (y = it.y; y < it.y + it.fd; y++) for (x = it.x; x < it.x + it.fw; x++) L.under[y * RW + x] = 1;
    }
    list = [];
    for (i = 0; i < items.length; i++) if (items[i].rug && !items[i].put) list.push(items[i]);
    list.sort(byCode);
    for (i = 0; i < list.length; i++) if (!lPlaceRug(L, list[i])) return null;
    // 最後用尋路再確認一次：每個物件都要走得到；走不到的換位置
    G = lGrid(L); list = L.placed.slice();
    for (i = 0; i < list.length; i++) {
      it = list[i]; if (lPathOk(L, G, it)) continue;
      if (it.fix) continue;
      lTake(L, it); done = false;
      for (y = RH - 2; y >= 0 && !done; y--) for (x = 0; x < RW && !done; x++) {
        if (!lFits(L, it, x, y, 0)) continue;
        lPut(L, it, x, y, 0); G = lGrid(L);
        if (lPathOk(L, G, it) && !lReach(L).length) done = true; else lTake(L, it);
      }
      if (!done) return null;
      G = lGrid(L);
    }
    return L;
  }
  function lSnap(items) { var s = [], i; for (i = 0; i < items.length; i++) s.push([items[i].x, items[i].y, items[i].rot, items[i].put, items[i].sv]); return s; }
  function lRestore(L, items, s) {
    var i, n = L.RW * L.RH;
    for (i = 0; i < n; i++) { L.occ[i] = L.keep[i] ? 3 : 0; L.rug[i] = 0; }
    L.placed.length = 0;
    for (i = 0; i < items.length; i++) { items[i].put = false; items[i].sv = s[i][4]; if (s[i][3]) lPut(L, items[i], s[i][0], s[i][1], s[i][2]); }
  }
  // 玩家存下來的位置蓋在自動排位上面：位置不合理的略過；擋到自動排的東西就請它讓開
  function lSaved(L, items, saved) {
    if (!saved || typeof saved !== 'object') return;
    var by = dict(), codes = Object.keys(saved).sort(), i, k, v, it, x, y, rot, w, d, snap, hit, j, p, xx, yy, ok, r, moved;
    for (i = 0; i < items.length; i++) by[items[i].code] = items[i];
    for (k = 0; k < codes.length; k++) {
      it = by[codes[k]]; v = saved[codes[k]];
      if (!it || !it.put || !Array.isArray(v)) continue;
      x = int(v[0], -1); y = int(v[1], -1); rot = int(v[2], 0); if (rot < 0 || rot > 3) rot = 0;
      w = rot & 1 ? it.d : it.w; d = rot & 1 ? it.w : it.d;
      if (x < 0 || y < 0 || x + w > L.RW || y + d > L.RH) continue;
      if (x === it.x && y === it.y && rot === it.rot) { it.sv = true; continue; }
      snap = lSnap(items); hit = []; ok = true;
      lTake(L, it);
      for (j = 0; j < L.placed.length && ok; j++) {
        p = L.placed[j]; if (p.rug !== it.rug) continue;
        if (x < p.x + p.fw && p.x < x + w && y < p.y + p.fd && p.y < y + d) { if (p.sv || p.fix) ok = false; else hit.push(p); }
      }
      // 入口那一格一定要留著；入口前面那一格是自動排位時才保留的，玩家自己要放可以
      if (ok && !it.rug) for (yy = y; yy < y + d; yy++) for (xx = x; xx < x + w; xx++) {
        if (xx === L.ex && yy === L.ey) ok = false;
        else if (L.keep[yy * L.RW + xx]) { L.keep[yy * L.RW + xx] = 0; if (L.occ[yy * L.RW + xx] === 3) L.occ[yy * L.RW + xx] = 0; }
      }
      if (ok) {
        for (j = 0; j < hit.length; j++) lTake(L, hit[j]);
        ok = lFits(L, it, x, y, rot);
      }
      if (ok) {
        lPut(L, it, x, y, rot); it.sv = true;
        for (j = 0; j < hit.length && ok; j++) {
          p = hit[j]; moved = false;
          for (r = 1; r < L.RW + L.RH && !moved; r++) for (yy = snap[items.indexOf(p)][1] - r; yy <= snap[items.indexOf(p)][1] + r && !moved; yy++)
            for (xx = snap[items.indexOf(p)][0] - r; xx <= snap[items.indexOf(p)][0] + r && !moved; xx++) {
              if (Math.max(Math.abs(xx - snap[items.indexOf(p)][0]), Math.abs(yy - snap[items.indexOf(p)][1])) !== r) continue;
              if (lTryPut(L, p, xx, yy, p.rot)) moved = true;
            }
          if (!moved) ok = false;
        }
        if (ok && lReach(L).length) ok = false;
      }
      if (!ok) { L.keep[(L.ey - 1) * L.RW + L.ex] = 1; lRestore(L, items, snap); }
    }
  }
  // 自動排位：同樣的輸入一定得到同樣的結果。
  //   venue.objs 裡 room 等於 roomKey 的物件（沒有 room 的算第一個房間）；saved = { 物件代號: [x, y, rot] }
  //   回傳 { w, h, objs, exits, entry: [x, y], floor, wall }
  function layout(venue, roomKey, saved) {
    venue = venue && typeof venue === 'object' ? venue : {};
    var src = Array.isArray(venue.objs) ? venue.objs : [], rooms = Array.isArray(venue.rooms) ? venue.rooms : [];
    var first = rooms.length && rooms[0] != null ? (Array.isArray(rooms[0]) ? rooms[0][0] : rooms[0]) : null;
    var key = roomKey != null && roomKey !== '' ? roomKey : first, items = [], seen = dict(), i, o, it;
    for (i = 0; i < src.length; i++) {
      o = src[i]; if (!o || typeof o !== 'object' || o.code == null) continue;
      if (key != null) { if (o.room != null ? o.room !== key : (first != null && key !== first)) continue; }
      if (seen[o.code]) continue; seen[o.code] = 1;
      items.push(mkItem(o, i));
    }
    var wall = guessWall(venue, items), area = 0, wallLen = 0, maxSide = 1;
    for (i = 0; i < items.length; i++) { it = items[i]; if (it.rug) continue; area += it.w * it.d; if (WALLSET[it.kind]) wallLen += it.w; maxSide = Math.max(maxSide, it.w, it.d); }
    var want = area * 2.4 + items.length * 1.5 + 16;
    var RW = clamp(Math.ceil(Math.sqrt(want * 1.25)), 7, 16), RH = clamp(Math.ceil(want / RW), 7, 14);
    while (wallLen > (RW - 1) + (RH - 2) && (RW < 16 || RH < 14)) { if (RW < 16 && (RW <= RH + 2 || RH >= 14)) RW++; else RH++; }
    RW = Math.max(RW, Math.min(16, maxSide + 4)); RH = Math.max(RH, Math.min(14, maxSide + 4));
    for (i = 0; i < items.length; i++) {
      o = items[i].o;
      if (typeof o.x === 'number' && typeof o.y === 'number' && o.x >= 0 && o.y >= 0) { RW = Math.max(RW, Math.min(16, int(o.x, 0) + items[i].w + 1)); RH = Math.max(RH, Math.min(14, int(o.y, 0) + items[i].d + 2)); }
    }
    var L = null, tries = 0;
    for (;;) {
      L = lTry(items, RW, RH, wall);
      if (L || tries++ > 30) break;
      // 放不下就把房間加大；先在 16 × 14 以內，真的塞不下（物件太多）才超過
      if (RW < 16 && (RW <= RH + 2 || RH >= 14)) RW++; else if (RH < 14) RH++; else if (RW <= RH + 2) RW++; else RH++;
    }
    if (!L) {                                                   // 理論上到不了這裡；保底排成一列，至少每個東西都在房間裡
      RW = Math.max(7, items.length + 2); RH = 7;
      L = { RW: RW, RH: RH, ex: RW >> 1, ey: RH - 1 };
      for (i = 0; i < items.length; i++) { it = items[i]; it.x = 1 + i; it.y = 1; it.rot = 0; it.w = it.d = 1; }
    } else lSaved(L, items, saved);
    var objs = [], vt;
    for (i = 0; i < items.length; i++) {
      it = items[i]; o = it.o; vt = varTone(o, null);
      objs.push({ code: o.code, name: o.name || '', art: o.art || '', sprite: it.kind, x: it.x, y: it.y, w: it.w, h: it.d, rot: it.rot,
        tone: o.tone != null ? o.tone : vt.tone, tint: o.tint != null ? o.tint : vt.tint, seats: int(o.seats, 0), on: !!(o.on != null ? o.on : (o.st && o.st.on)) });
    }
    var ent = [L.ex, L.ey - 1];                                  // 進門後站的位置；玩家把家具搬到門口正前方時，就站在門口那一格
    for (i = 0; i < items.length; i++) { it = items[i]; if (!it.rug && !it.flat && ent[0] >= it.x && ent[0] < it.x + it.fw && ent[1] >= it.y && ent[1] < it.y + it.fd) ent = [L.ex, L.ey]; }
    return { w: L.RW, h: L.RH, objs: objs, exits: [{ x: L.ex, y: L.ey, n: '出口', to: 'out' }], entry: ent, floor: guessFloor(venue, wall), wall: wall };
  }

  var R = { path: path, cost: pathCost, flood: flood, grid: mkGrid, gridOf: gridOf, access: accessTiles, order: order, cmp: cmpBox, layout: layout,
    colorOf: colorOf, varTone: varTone, kindOf: kindOf, isFlat: isFlat, blocks: blocks, fw: fw, fd: fd, hash2: hash2, hashStr: hashStr, mix: mix, ramp: ramp };
  // ---------- 像素繪圖工具（以下只在瀏覽器裡用到）----------
  function mkCanvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; }
  var XS = [];
  // 多邊形掃描線填色：只填「像素中心在裡面」的像素，邊緣是整齊的階梯，不做反鋸齒
  function fillPoly(g, pts, col) {
    var n = pts.length >> 1, minY = 1e9, maxY = -1e9, i, j, y, yc, k, ya, yb, a, b, t;
    for (i = 0; i < n; i++) { y = pts[2 * i + 1]; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    g.fillStyle = col;
    for (y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      yc = y + 0.5; k = 0;
      for (i = 0; i < n; i++) {
        j = (i + 1) % n; ya = pts[2 * i + 1]; yb = pts[2 * j + 1];
        if ((ya <= yc && yb > yc) || (yb <= yc && ya > yc)) XS[k++] = pts[2 * i] + (yc - ya) / (yb - ya) * (pts[2 * j] - pts[2 * i]);
      }
      for (i = 1; i < k; i++) { t = XS[i]; for (j = i - 1; j >= 0 && XS[j] > t; j--) XS[j + 1] = XS[j]; XS[j + 1] = t; }
      for (i = 0; i + 1 < k; i += 2) { a = Math.ceil(XS[i] - 0.5); b = Math.ceil(XS[i + 1] - 0.5); if (b > a) g.fillRect(a, y, b - a, 1); }
    }
  }
  function fillEllipse(g, cx, cy, rx, ry, col) {
    var y, yc, hw, a, b;
    if (rx <= 0 || ry <= 0) return;
    g.fillStyle = col;
    for (y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      yc = (y + 0.5 - cy) / ry; if (yc <= -1 || yc >= 1) continue;
      hw = rx * Math.sqrt(1 - yc * yc); a = Math.ceil(cx - hw - 0.5); b = Math.ceil(cx + hw - 0.5);
      if (b > a) g.fillRect(a, y, b - a, 1);
    }
  }
  function pxLine(g, x0, y0, x1, y1, col) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    var dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx - dy, e2, guard = 0;
    g.fillStyle = col;
    for (;;) {
      g.fillRect(x0, y0, 1, 1);
      if ((x0 === x1 && y0 === y1) || guard++ > 600) break;
      e2 = 2 * err; if (e2 > -dy) { err -= dy; x0 += sx; } if (e2 < dx) { err += dx; y0 += sy; }
    }
  }
  var SIDECOL = {};
  function sideCol(col) { return SIDECOL[col] || (SIDECOL[col] = mix(col, '#2c1d4c', 0.2)); }   // 右側面（背光）上的色塊暗一點

  // ---------- 家具積木：用方塊、圓柱、圓球、柱子拼出一件家具，旋轉時整組一起轉 ----------
  function Builder(w, d, rot, P) {
    this.W = w; this.D = d; this.rot = rot & 3; this.P = P || {};
    this.FW = (rot & 1) ? d : w; this.FD = (rot & 1) ? w : d;
    this.parts = []; this.glows = []; this.pools = []; this.shadow = 'foot'; this.shr = 0.3; this.outline = true;
    this.ou = 0; this.ov = 0; this.sb = null;
  }
  // 畫的東西只佔 cw×cd（本地座標 0–cw、0–cd）、佔地卻比較大時：擺在佔地正中間（轉向也不會跳到角落），方形影子只鋪在 sb 那一塊
  Builder.prototype.mid = function (cw, cd, sb) {
    this.ou = (this.W - cw) / 2; this.ov = (this.D - cd) / 2; this.sb = sb || [0, 0, cw, cd]; return this;
  };
  Builder.prototype.tf = function (u, v) {
    var r = this.rot;
    u += this.ou; v += this.ov;
    return r === 0 ? [u, v] : r === 1 ? [v, this.W - u] : r === 2 ? [this.W - u, this.D - v] : [this.D - v, u];
  };
  Builder.prototype.add = function (p, u0, v0, u1, v1, z0, z1) {
    var a = this.tf(u0, v0), b = this.tf(u1, v1);
    p.u0 = Math.min(a[0], b[0]); p.u1 = Math.max(a[0], b[0]); p.v0 = Math.min(a[1], b[1]); p.v1 = Math.max(a[1], b[1]);
    p.z0 = z0; p.z1 = z1; p.i = this.parts.length; this.parts.push(p); return p;
  };
  // 哪一個面看得到：回傳 'L'（朝左下）、'R'（朝右下）或 ''（背面）
  var VIS = { f: ['L', 'R', '', ''], r: ['R', '', '', 'L'], b: ['', '', 'L', 'R'], l: ['', 'L', 'R', ''] };
  function BoxPart(B, u0, v0, u1, v1, col, opt) { this.t = 'box'; this.B = B; this.l = [u0, v0, u1, v1]; this.c = typeof col === 'string' ? ramp(col) : col; this.opt = opt || {}; this.dec = []; }
  BoxPart.prototype.face = function (f, a0, a1, za, zb, col) { this.dec.push([0, f, a0, a1, za, zb, col]); return this; };
  BoxPart.prototype.dot = function (f, a, z, col, w, h) { this.dec.push([1, f, a, z, col, w || 1, h || 1]); return this; };
  BoxPart.prototype.line = function (f, a0, za, a1, zb, col) { this.dec.push([2, f, a0, za, a1, zb, col]); return this; };
  BoxPart.prototype.disc = function (f, a, z, r, col) { this.dec.push([3, f, a, z, r, col]); return this; };
  BoxPart.prototype.top = function (a0, b0, a1, b1, col) { this.dec.push([4, a0, b0, a1, b1, col]); return this; };
  BoxPart.prototype.tdisc = function (a, b, r, col) { this.dec.push([5, a, b, r, col]); return this; };
  BoxPart.prototype.tdot = function (a, b, col, w, h) { this.dec.push([6, a, b, col, w || 1, h || 1]); return this; };
  // 面上的點（a 是沿著面由左到右 0–1）→ 本地座標
  BoxPart.prototype.fp = function (f, a) {
    var l = this.l;
    return f === 'f' ? [l[0] + a * (l[2] - l[0]), l[3]] : f === 'b' ? [l[2] - a * (l[2] - l[0]), l[1]] :
      f === 'r' ? [l[2], l[3] - a * (l[3] - l[1])] : [l[0], l[1] + a * (l[3] - l[1])];
  };
  Builder.prototype.box = function (u0, v0, u1, v1, z0, z1, col, opt) { return this.add(new BoxPart(this, u0, v0, u1, v1, col, opt), u0, v0, u1, v1, z0, z1); };
  Builder.prototype.post = function (u, v, z0, z1, col, t) { return this.add({ t: 'post', p: this.tf(u, v), c: ramp(col), w: t || 2 }, u - 0.04, v - 0.04, u + 0.04, v + 0.04, z0, z1); };
  Builder.prototype.cyl = function (u, v, r, z0, z1, col, opt) { return this.add({ t: 'cyl', p: this.tf(u, v), r: r, c: ramp(col), opt: opt || {} }, u - r, v - r, u + r, v + r, z0, z1); };
  Builder.prototype.ball = function (u, v, z, rx, ry, col, opt) {
    var k = rx / 22.6;
    return this.add({ t: 'ball', p: this.tf(u, v), z: z, rx: rx, ry: ry, c: ramp(col), opt: opt || {} }, u - k, v - k, u + k, v + k, z - ry, z + ry);
  };
  Builder.prototype.flat = function (u0, v0, u1, v1, z, col) {
    var a = this.tf(u0, v0), b = this.tf(u1, v0), c = this.tf(u1, v1), d = this.tf(u0, v1);
    return this.add({ t: 'flat', q: [a, b, c, d], c: col }, u0, v0, u1, v1, z, z + 0.01);
  };
  Builder.prototype.prism = function (pts, z0, z1, col, opt) {
    var i, q = [], u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9, t;
    for (i = 0; i < pts.length; i++) { t = this.tf(pts[i][0], pts[i][1]); q.push(t); u0 = Math.min(u0, pts[i][0]); u1 = Math.max(u1, pts[i][0]); v0 = Math.min(v0, pts[i][1]); v1 = Math.max(v1, pts[i][1]); }
    return this.add({ t: 'prism', q: q, c: typeof col === 'string' ? ramp(col) : col, opt: opt || {} }, u0, v0, u1, v1, z0, z1);
  };
  // 自己畫：draw(g, T)，T(u, v, z) 回傳畫布上的 [x, y]（本地座標，已經算好旋轉）
  Builder.prototype.fn = function (u0, v0, u1, v1, z0, z1, draw) { return this.add({ t: 'fn', draw: draw }, u0, v0, u1, v1, z0, z1); };
  Builder.prototype.glow = function (u, v, z, r, col) { var t = this.tf(u, v); this.glows.push({ x: (t[0] - t[1]) * HW, y: (t[0] + t[1]) * HH - z, r: r, col: col || '#ffd890' }); };
  Builder.prototype.pool = function (u, v, r, col) { var t = this.tf(u, v); this.pools.push({ x: (t[0] - t[1]) * HW, y: (t[0] + t[1]) * HH, r: r, col: col || '#ffd890' }); };

  function cmpPart(a, b) {
    var e = 0.0005, uab = a.u1 <= b.u0 + e, uba = b.u1 <= a.u0 + e, vab = a.v1 <= b.v0 + e, vba = b.v1 <= a.v0 + e, ab, ba;
    if (uab || uba || vab || vba) { ab = uab || vab; ba = uba || vba; return ab && !ba ? -1 : ba && !ab ? 1 : 0; }
    if (a.z1 <= b.z0 + e) return -1;
    if (b.z1 <= a.z0 + e) return 1;
    return a.i < b.i ? -1 : 1;
  }
  function sortParts(parts) {
    var n = parts.length, indeg = [], done = [], out = [], i, j, k, c, adj = [], best;
    for (i = 0; i < n; i++) { indeg.push(0); done.push(0); adj.push([]); }
    for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) { c = cmpPart(parts[i], parts[j]); if (c < 0) { adj[i].push(j); indeg[j]++; } else if (c > 0) { adj[j].push(i); indeg[i]++; } }
    for (k = 0; k < n; k++) {
      best = -1;
      for (i = 0; i < n; i++) if (!done[i] && indeg[i] === 0) { best = i; break; }
      if (best < 0) for (i = 0; i < n; i++) if (!done[i]) { best = i; break; }
      done[best] = 1; out.push(parts[best]);
      for (j = 0; j < adj[best].length; j++) indeg[adj[best][j]]--;
    }
    return out;
  }
  function drawPart(g, p, ox, oy, B) {
    function X(u, v) { return ox + (u - v) * HW; }
    function Y(u, v, z) { return oy + (u + v) * HH - z; }
    var c = p.c, u0 = p.u0, v0 = p.v0, u1 = p.u1, v1 = p.v1, z0 = p.z0, z1 = p.z1, i, d, vis, A, Bp, cx, cy, rx, ry, x, y, t, col;
    if (p.t === 'box') {
      fillPoly(g, [X(u0, v1), Y(u0, v1, z1), X(u1, v1), Y(u1, v1, z1), X(u1, v1), Y(u1, v1, z0), X(u0, v1), Y(u0, v1, z0)], c.left || c.m);
      fillPoly(g, [X(u1, v1), Y(u1, v1, z1), X(u1, v0), Y(u1, v0, z1), X(u1, v0), Y(u1, v0, z0), X(u1, v1), Y(u1, v1, z0)], c.right || c.l);
      fillPoly(g, [X(u0, v0), Y(u0, v0, z1), X(u1, v0), Y(u1, v0, z1), X(u1, v1), Y(u1, v1, z1), X(u0, v1), Y(u0, v1, z1)], c.top || c.h);
      if (p.opt.rim !== false && z1 - z0 >= 2 && (u1 - u0) + (v1 - v0) >= 0.5) {
        col = c.rim || c.hh;
        pxLine(g, X(u0, v1) + 1, Y(u0, v1, z1) - 1, X(u1, v1) - 1, Y(u1, v1, z1) - 1, col);
        pxLine(g, X(u1, v1), Y(u1, v1, z1) - 1, X(u1, v0) - 2, Y(u1, v0, z1), col);
      }
      if (z0 === 0 && z1 - z0 >= 6 && p.opt.ao !== false) {
        col = c.d;
        pxLine(g, X(u0, v1), Y(u0, v1, 0) - 1, X(u1, v1) - 1, Y(u1, v1, 0) - 1, col);
        pxLine(g, X(u1, v1), Y(u1, v1, 0) - 1, X(u1, v0) - 1, Y(u1, v0, 0), col);
      }
      for (i = 0; i < p.dec.length; i++) {
        d = p.dec[i];
        if (d[0] < 4) {
          vis = VIS[d[1]][B.rot]; if (!vis) continue;
          if (d[0] === 0) {
            A = p.fp(d[1], d[2]); Bp = p.fp(d[1], d[3]); A = B.tf(A[0], A[1]); Bp = B.tf(Bp[0], Bp[1]);
            fillPoly(g, [X(A[0], A[1]), Y(A[0], A[1], z0 + d[5]), X(Bp[0], Bp[1]), Y(Bp[0], Bp[1], z0 + d[5]), X(Bp[0], Bp[1]), Y(Bp[0], Bp[1], z0 + d[4]), X(A[0], A[1]), Y(A[0], A[1], z0 + d[4])], vis === 'R' ? sideCol(d[6]) : d[6]);
          } else if (d[0] === 1) {
            A = p.fp(d[1], d[2]); A = B.tf(A[0], A[1]);
            g.fillStyle = vis === 'R' ? sideCol(d[4]) : d[4];
            g.fillRect(Math.round(X(A[0], A[1]) - d[5] / 2), Math.round(Y(A[0], A[1], z0 + d[3]) - d[6]), d[5], d[6]);
          } else if (d[0] === 2) {
            A = p.fp(d[1], d[2]); Bp = p.fp(d[1], d[4]); A = B.tf(A[0], A[1]); Bp = B.tf(Bp[0], Bp[1]);
            pxLine(g, X(A[0], A[1]) + (vis === 'L' ? 0 : -1), Y(A[0], A[1], z0 + d[3]) - 1, X(Bp[0], Bp[1]) + (vis === 'L' ? -1 : 0), Y(Bp[0], Bp[1], z0 + d[5]) - 1, vis === 'R' ? sideCol(d[6]) : d[6]);
          } else {
            A = p.fp(d[1], d[2]); A = B.tf(A[0], A[1]); cx = X(A[0], A[1]); cy = Y(A[0], A[1], z0 + d[3]); rx = d[4] * 0.9; ry = d[4];
            g.fillStyle = vis === 'R' ? sideCol(d[5]) : d[5];
            for (x = Math.floor(-rx); x <= Math.ceil(rx); x++) {              // 斜面上的圓：每一直行跟著面的斜度上下錯開
              t = 1 - (x + 0.5) * (x + 0.5) / (rx * rx); if (t <= 0) continue;
              t = ry * Math.sqrt(t); y = cy + (x + 0.5) * (vis === 'L' ? 0.5 : -0.5);
              g.fillRect(Math.round(cx) + x, Math.round(y - t), 1, Math.max(1, Math.round(2 * t)));
            }
          }
        } else if (d[0] === 4) {
          var l = p.l, q0 = B.tf(l[0] + d[1] * (l[2] - l[0]), l[1] + d[2] * (l[3] - l[1])), q1 = B.tf(l[0] + d[3] * (l[2] - l[0]), l[1] + d[2] * (l[3] - l[1])),
            q2 = B.tf(l[0] + d[3] * (l[2] - l[0]), l[1] + d[4] * (l[3] - l[1])), q3 = B.tf(l[0] + d[1] * (l[2] - l[0]), l[1] + d[4] * (l[3] - l[1]));
          fillPoly(g, [X(q0[0], q0[1]), Y(q0[0], q0[1], z1), X(q1[0], q1[1]), Y(q1[0], q1[1], z1), X(q2[0], q2[1]), Y(q2[0], q2[1], z1), X(q3[0], q3[1]), Y(q3[0], q3[1], z1)], d[5]);
        } else {
          A = B.tf(p.l[0] + d[1] * (p.l[2] - p.l[0]), p.l[1] + d[2] * (p.l[3] - p.l[1]));
          if (d[0] === 5) fillEllipse(g, X(A[0], A[1]), Y(A[0], A[1], z1), d[3], d[3] / 2, d[4]);
          else { g.fillStyle = d[3]; g.fillRect(Math.round(X(A[0], A[1]) - d[4] / 2), Math.round(Y(A[0], A[1], z1) - d[5] / 2), d[4], d[5]); }
        }
      }
    } else if (p.t === 'post') {
      x = Math.round(X(p.p[0], p.p[1]) - p.w / 2); y = Math.round(Y(p.p[0], p.p[1], z1));
      g.fillStyle = c.m; g.fillRect(x, y, p.w, Math.round(z1 - z0));
      if (p.w > 1) { g.fillStyle = c.l; g.fillRect(x + p.w - 1, y, 1, Math.round(z1 - z0)); }
    } else if (p.t === 'cyl') {
      cx = X(p.p[0], p.p[1]); cy = Y(p.p[0], p.p[1], 0); rx = p.r * 22.6; ry = p.r * 11.3;
      for (x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        t = (x + 0.5 - cx) / rx; if (t <= -1 || t >= 1) continue;
        d = ry * Math.sqrt(1 - t * t);
        g.fillStyle = t < -0.72 ? c.m : t < -0.3 ? c.h : t < 0.35 ? c.m : t < 0.78 ? c.l : c.d;
        y = Math.round(cy - z1); g.fillRect(x, y, 1, Math.max(1, Math.round(cy - z0 + d) - y));
      }
      fillEllipse(g, cx, cy - z1, rx, ry, p.opt.top || c.h);
      if (p.opt.rim !== false && rx > 4) {                               // 上緣一圈亮邊
        g.fillStyle = c.hh;
        for (x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) { t = (x + 0.5 - cx) / rx; if (t <= -1 || t >= 0.5) continue; g.fillRect(x, Math.round(cy - z1 + ry * Math.sqrt(1 - t * t)) - 1, 1, 1); }
      }
      if (p.opt.inner) fillEllipse(g, cx, cy - z1 + (p.opt.inner[2] || 0), rx * p.opt.inner[0], ry * p.opt.inner[0], p.opt.inner[1]);
    } else if (p.t === 'ball') {
      cx = X(p.p[0], p.p[1]); cy = Y(p.p[0], p.p[1], p.z); rx = p.rx; ry = p.ry;
      for (y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        var nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, rr = nx * nx + ny * ny;
        if (rr >= 1) continue;
        t = -(nx * 0.55 + ny * 0.8) + (p.opt.flatShade ? 0 : (1 - rr) * 0.25);
        g.fillStyle = t > 0.52 ? c.h : t > -0.28 ? c.m : t > -0.7 ? c.l : c.d;
        g.fillRect(x, y, 1, 1);
      }
    } else if (p.t === 'flat') {
      fillPoly(g, [X(p.q[0][0], p.q[0][1]), Y(p.q[0][0], p.q[0][1], z0), X(p.q[1][0], p.q[1][1]), Y(p.q[1][0], p.q[1][1], z0), X(p.q[2][0], p.q[2][1]), Y(p.q[2][0], p.q[2][1], z0), X(p.q[3][0], p.q[3][1]), Y(p.q[3][0], p.q[3][1], z0)], p.c);
    } else if (p.t === 'prism') {
      var q = p.q, n = q.length, area = 0, j, faces = [], pts = [], nu, nv, f;
      for (i = 0; i < n; i++) { j = (i + 1) % n; area += q[i][0] * q[j][1] - q[j][0] * q[i][1]; }
      for (i = 0; i < n; i++) {
        j = (i + 1) % n; nu = (q[j][1] - q[i][1]) * (area > 0 ? 1 : -1); nv = -(q[j][0] - q[i][0]) * (area > 0 ? 1 : -1);
        if (nu + nv <= 0.0001) continue;
        f = clamp(nu / (Math.abs(nu) + Math.abs(nv)), 0, 1);
        faces.push([q[i][0] + q[i][1] + q[j][0] + q[j][1], i, j, f]);
      }
      faces.sort(function (a, b) { return a[0] - b[0]; });
      for (i = 0; i < faces.length; i++) {
        A = q[faces[i][1]]; Bp = q[faces[i][2]]; f = faces[i][3];
        fillPoly(g, [X(A[0], A[1]), Y(A[0], A[1], z1), X(Bp[0], Bp[1]), Y(Bp[0], Bp[1], z1), X(Bp[0], Bp[1]), Y(Bp[0], Bp[1], z0), X(A[0], A[1]), Y(A[0], A[1], z0)], f < 0.3 ? (c.left || c.m) : f > 0.7 ? (c.right || c.l) : mix(c.left || c.m, c.right || c.l, 0.5));
      }
      if (!p.opt.noTop) { for (i = 0; i < n; i++) pts.push(X(q[i][0], q[i][1]), Y(q[i][0], q[i][1], z1)); fillPoly(g, pts, c.top || c.h); }
    } else if (p.t === 'fn') {
      p.draw(g, function (u, v, z) { var w = B.tf(u, v); return [X(w[0], w[1]), Y(w[0], w[1], z || 0)]; });
    }
  }
  // 自動描邊：透明像素只要貼著有顏色的像素，就填上那個顏色的深色版（比純黑的線柔和）
  function outlinePass(c, on) {
    var g = c.getContext('2d'), w = c.width, h = c.height, img = g.getImageData(0, 0, w, h), d = img.data, n = w * h, src = new Uint8Array(n), mask = new Uint8Array(n), i, x, y, j, top = h, bot = 0;
    for (i = 0; i < n; i++) { src[i] = d[i * 4 + 3] > 60 ? 1 : 0; d[i * 4 + 3] = src[i] ? 255 : 0; }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x;
      if (src[i]) { mask[i] = 1; if (y < top) top = y; if (y > bot) bot = y; continue; }
      if (!on) continue;
      j = (y + 1 < h && src[i + w]) ? i + w : (x + 1 < w && src[i + 1]) ? i + 1 : (x > 0 && src[i - 1]) ? i - 1 : (y > 0 && src[i - w]) ? i - w : -1;
      if (j < 0) continue;
      d[i * 4] = d[j * 4] * 0.3 + 14; d[i * 4 + 1] = d[j * 4 + 1] * 0.24 + 8; d[i * 4 + 2] = d[j * 4 + 2] * 0.34 + 26; d[i * 4 + 3] = 255;
      mask[i] = 1; if (y < top) top = y; if (y > bot) bot = y;
    }
    g.putImageData(img, 0, 0);
    return { mask: mask, top: top, bot: bot };
  }
  // 選取時外面那一圈亮邊
  function mkHalo(e, col) {
    var w = e.w, h = e.h, c = mkCanvas(w + 2, h + 2), g = c.getContext('2d'), x, y, i, m = e.mask;
    g.fillStyle = col;
    for (y = -1; y <= h; y++) for (x = -1; x <= w; x++) {
      if (x >= 0 && y >= 0 && x < w && y < h && m[y * w + x]) continue;
      i = 0;
      if (x + 1 >= 0 && x + 1 < w && y >= 0 && y < h && m[y * w + x + 1]) i = 1;
      else if (x - 1 >= 0 && x - 1 < w && y >= 0 && y < h && m[y * w + x - 1]) i = 1;
      else if (y + 1 >= 0 && y + 1 < h && x >= 0 && x < w && m[(y + 1) * w + x]) i = 1;
      else if (y - 1 >= 0 && y - 1 < h && x >= 0 && x < w && m[(y - 1) * w + x]) i = 1;
      if (i) g.fillRect(x + 1, y + 1, 1, 1);
    }
    return c;
  }
  // 整件家具的剪影（裝修時疊一層綠色或紅色）
  function mkSil(e, col) {
    var w = e.w, h = e.h, c = mkCanvas(w, h), g = c.getContext('2d'), x, y, m = e.mask, x0;
    g.fillStyle = col;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { if (!m[y * w + x]) continue; x0 = x; while (x + 1 < w && m[y * w + x + 1]) x++; g.fillRect(x0, y, x - x0 + 1, 1); }
    return c;
  }
  var SHAD = {};
  // 影子：q＝[u0, v0, u1, v1]（佔地座標）是影子鋪的範圍，沒給就是整塊佔地；圓的影子在那一塊的正中間
  function mkShadow(FW, FD, kind, r, q) {
    var u0 = q ? q[0] : 0, v0 = q ? q[1] : 0, u1 = q ? q[2] : FW, v1 = q ? q[3] : FD;
    var key = FW + '|' + FD + '|' + kind + '|' + r + '|' + u0 + '|' + v0 + '|' + u1 + '|' + v1, s = SHAD[key];
    if (s) return s;
    var w = (FW + FD) * HW + 6, h = (FW + FD) * HH + 6, c = mkCanvas(w, h), g = c.getContext('2d'), ox = FD * HW + 2, oy = 2, in_ = 0.05;
    function X(u, v) { return ox + (u - v) * HW + 2; }
    function Y(u, v) { return oy + (u + v) * HH + 1; }
    if (kind === 'round') fillEllipse(g, X((u0 + u1) / 2, (v0 + v1) / 2), Y((u0 + u1) / 2, (v0 + v1) / 2), r * 22.6 + 1, r * 11.3 + 1, '#1c1232');
    else fillPoly(g, [X(u0 + in_, v0 + in_), Y(u0 + in_, v0 + in_), X(u1 - in_, v0 + in_), Y(u1 - in_, v0 + in_), X(u1 - in_, v1 - in_), Y(u1 - in_, v1 - in_), X(u0 + in_, v1 - in_), Y(u0 + in_, v1 - in_)], '#1c1232');
    return (SHAD[key] = { c: c, ax: ox, ay: oy });
  }
  function shadowBox(B) {
    if (!B.sb) return null;
    var a = B.tf(B.sb[0], B.sb[1]), b = B.tf(B.sb[2], B.sb[3]), r = function (v) { return Math.round(v * 1000) / 1000; };
    return [r(Math.min(a[0], b[0])), r(Math.min(a[1], b[1])), r(Math.max(a[0], b[0])), r(Math.max(a[1], b[1]))];
  }
  var RC = {};                      // 每一種家具的畫法（在下面）
  var SPR = {}, SPRN = 0;
  function sprKey(kind, w, d, rot, P) { return kind + '|' + w + '|' + d + '|' + rot + '|' + (P.tone || '') + '|' + (P.tint || '') + '|' + (P.on ? 1 : 0) + '|' + (P.mount ? 1 : 0) + '|' + (P.season || '') + '|' + (P.out ? 1 : 0) + '|' + (P.night ? 1 : 0) + '|' + (P.wx || ''); }
  // 畫一件家具（有快取）：回傳 { c, ax, ay, w, h, mask, top, glows, pools, sh }；(ax, ay) 是佔地最裡面那個角在圖上的位置
  function sprite(kind, w, d, rot, P) {
    P = P || {};
    var key = sprKey(kind, w, d, rot, P), e = SPR[key];
    if (e) return e;
    if (SPRN > 500) { SPR = {}; SPRN = 0; }
    var B = new Builder(w, d, rot, P), i, p, k, minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9, x, y, us, vs, zs, a, b, c2;
    (KSET[kind] ? RC[kind] : RC.misc)(B, P);
    var parts = sortParts(B.parts);
    for (i = 0; i < parts.length; i++) {
      p = parts[i]; us = [p.u0, p.u1]; vs = [p.v0, p.v1]; zs = [p.z0, p.z1];
      for (a = 0; a < 2; a++) for (b = 0; b < 2; b++) for (c2 = 0; c2 < 2; c2++) {
        x = (us[a] - vs[b]) * HW; y = (us[a] + vs[b]) * HH - zs[c2];
        if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
      if (p.t === 'ball') { k = (p.p[0] - p.p[1]) * HW; y = (p.p[0] + p.p[1]) * HH - p.z; minX = Math.min(minX, k - p.rx); maxX = Math.max(maxX, k + p.rx); minY = Math.min(minY, y - p.ry); maxY = Math.max(maxY, y + p.ry); }
      if (p.t === 'cyl') { k = (p.p[0] - p.p[1]) * HW; minX = Math.min(minX, k - p.r * 22.6); maxX = Math.max(maxX, k + p.r * 22.6); }
      if (p.pad) { minX -= p.pad; maxX += p.pad; minY -= p.pad; maxY += p.pad; }
    }
    if (!parts.length) { minX = -4; maxX = 4; minY = -4; maxY = 4; }
    minX = Math.floor(minX) - 3; minY = Math.floor(minY) - 3; maxX = Math.ceil(maxX) + 3; maxY = Math.ceil(maxY) + 3;
    var c = mkCanvas(maxX - minX, maxY - minY), g = c.getContext('2d'), ol;
    for (i = 0; i < parts.length; i++) drawPart(g, parts[i], -minX, -minY, B);
    ol = outlinePass(c, B.outline);
    e = { kind: kind, c: c, ax: -minX, ay: -minY, w: c.width, h: c.height, mask: ol.mask, top: ol.top + minY, bot: ol.bot + minY, halo: null, dk: null, glows: B.glows, pools: B.pools,
      sh: B.shadow === 'none' ? null : mkShadow(B.FW, B.FD, B.shadow, B.shr, shadowBox(B)), badge: !!B.badge };
    SPR[key] = e; SPRN++;
    return e;
  }

  // ---------- 家具的畫法 ----------
  // 每一種都是 RC.名稱(B, P)：B 是積木工具（本地座標：寬 0–B.W、深 0–B.D，正面在深度最大的那一邊），
  // P = { tone 主色, tint 配色, on 開著, mount 掛在牆上, out 戶外, season, night, wx }
  var WOOD = '#c08a58', WOOD2 = '#96663f', CREAM = '#f1e3c4', WHITE = '#f4efe6', STEEL = '#aab3c2', IRON = '#5c6274', DARK = '#3d3a4c',
    GLASS = '#a8dcf0', SCR0 = '#262a40', LEAF = '#5fb36a', LEAF2 = '#3f9460', STONE = '#b9b4ac', GOLD = '#e0b64a', RED = '#d9584f', WARM = '#ffd890', COOL = '#8fe6ff';
  var GOODS = ['#d9584f', '#f0c75e', '#6dbb7a', '#6f9fd8', '#f2a0b9', '#ee9a4d', '#a487e0', '#58b8b0', '#f4efe6'];
  function scr(bx, f, a0, a1, z0, z1, on, style) {
    var da = a1 - a0, dz = z1 - z0, i;
    bx.face(f, a0, a1, z0, z1, on ? '#c4f1ff' : SCR0);
    if (!on) { bx.line(f, a0 + da * 0.12, z0 + dz * 0.55, a0 + da * 0.4, z1 - 1, '#40466a'); return bx; }
    if (style === 'tv') { bx.face(f, a0, a1, z0, z0 + dz * 0.42, '#86d48e'); bx.face(f, a0 + da * 0.1, a0 + da * 0.45, z0 + dz * 0.42, z0 + dz * 0.62, '#5fae78'); bx.dot(f, a0 + da * 0.74, z0 + dz * 0.9, '#fff3a0', 2, 2); }
    else if (style === 'ad') { bx.face(f, a0, a0 + da * 0.48, z0, z1, '#ff9ccb'); bx.face(f, a0 + da * 0.48, a1, z0 + dz * 0.5, z1, '#8feaff'); bx.face(f, a0 + da * 0.48, a1, z0, z0 + dz * 0.5, '#ffe08a'); bx.face(f, a0 + da * 0.1, a0 + da * 0.38, z0 + dz * 0.3, z0 + dz * 0.42, '#ffffff'); }
    else if (style === 'code') { bx.face(f, a0, a1, z0, z1, '#2b3358'); for (i = 0; i < Math.floor(dz / 2) - 1; i++) bx.face(f, a0 + da * 0.12, a0 + da * (0.45 + ((i * 7) % 4) * 0.12), z1 - 2 - i * 2, z1 - 1 - i * 2, ['#8feaff', '#ffd27a', '#b7f09a', '#ff9ccb'][i % 4]); }
    else { bx.face(f, a0, a1, z1 - Math.max(2, dz * 0.24), z1, '#5fb7e8'); bx.face(f, a0 + da * 0.1, a0 + da * 0.46, z0 + dz * 0.14, z0 + dz * 0.6, '#ffffff'); bx.face(f, a0 + da * 0.56, a0 + da * 0.9, z0 + dz * 0.14, z0 + dz * 0.6, '#ffd27a'); }
    return bx;
  }
  function doors(bx, f, n, z0, z1, col, knob) {      // 一排櫃門
    var i, a0, a1;
    for (i = 0; i < n; i++) {
      a0 = (i + 0.1) / n; a1 = (i + 0.9) / n;
      bx.face(f, a0, a1, z0, z1, col);
      bx.dot(f, i % 2 ? a0 + 0.14 / n : a1 - 0.14 / n, (z0 + z1) / 2 + 1, knob || GOLD, 1, 2);
    }
    return bx;
  }
  RC.bed = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#7fa6dc'), c2 = colorOf(P.tint, '#b98152'), i, by = Math.min(0.72, D * 0.4);
    B.box(0, 0, W, 0.16, 0, 17, c2).face('f', 0.1, 0.9, 10, 15, ramp(c2).l).face('b', 0.1, 0.9, 4, 14, ramp(c2).l);
    B.box(0, 0.16, W, D, 0, 5, c2);
    B.box(0.04, 0.16, W - 0.04, D - 0.04, 5, 9, '#f7f2e8');
    for (i = 0; i < W; i++) B.box(i + 0.2, 0.22, i + 0.8, 0.5, 9, 11.5, '#ffffff', { rim: false });
    B.box(0.02, by, W - 0.02, D - 0.02, 5.5, 10.5, c1).top(0, 0.3, 1, 0.42, ramp(c1).hh).top(0, 0.66, 1, 0.78, ramp(c1).hh);
    B.box(0.02, by - 0.08, W - 0.02, by + 0.03, 9, 11.5, mix(c1, '#ffffff', 0.6), { rim: false });
  };
  RC.sofa = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#e08a6c'), c2 = colorOf(P.tint, CREAM), i, n = Math.max(1, Math.round(W)), a = 0.17, sw = (W - 2 * a) / n, cu = mix(c1, '#ffffff', 0.14);
    B.box(0, 0, W, D * 0.34, 0, 15, c1);
    B.box(0, D * 0.34, a, D, 0, 11, c1);
    B.box(W - a, D * 0.34, W, D, 0, 11, c1);
    B.box(a, D * 0.34, W - a, D, 0, 6, c1);
    for (i = 0; i < n; i++) B.box(a + i * sw + 0.02, D * 0.36, a + (i + 1) * sw - 0.02, D - 0.03, 6, 8.5, cu);
    B.box(a + 0.05, D * 0.38, a + 0.3, D * 0.62, 8.5, 13, c2, { rim: false });
    if (W >= 2) B.box(W - a - 0.3, D * 0.38, W - a - 0.05, D * 0.62, 8.5, 13, mix(c2, c1, 0.35), { rim: false });
  };
  RC.chair = function (B, P) {
    var c1 = colorOf(P.tone, WOOD), c2 = colorOf(P.tint, '#e8c66a');
    B.mid(1, 1);
    B.post(0.26, 0.26, 0, 7, c1); B.post(0.74, 0.26, 0, 7, c1); B.post(0.26, 0.74, 0, 7, c1); B.post(0.74, 0.74, 0, 7, c1);
    B.box(0.2, 0.2, 0.8, 0.8, 7, 9, c1).top(0.1, 0.1, 0.9, 0.9, c2);
    B.box(0.2, 0.2, 0.8, 0.3, 9, 19, c1).face('f', 0.2, 0.8, 3, 7, ramp(c1).d).face('b', 0.2, 0.8, 3, 7, ramp(c1).d);
    B.shadow = 'round'; B.shr = 0.3;
  };
  RC.bench = function (B, P) {
    var W = B.W, c1 = colorOf(P.tone, '#c9965f'), c2 = colorOf(P.tint, IRON), i;
    B.mid(W, 1, [0, 0.16, W, 0.9]);
    for (i = 0; i < 2; i++) B.box(i ? W - 0.16 : 0.06, 0.26, i ? W - 0.06 : 0.16, 0.82, 0, 7, c2, { rim: false });
    B.box(0, 0.3, W, 0.84, 7, 8.5, c1).top(0, 0.3, 1, 0.38, ramp(c1).l).top(0, 0.66, 1, 0.74, ramp(c1).l);
    B.post(0.1, 0.26, 8.5, 15, c2); B.post(W - 0.1, 0.26, 8.5, 15, c2);
    B.box(0, 0.22, W, 0.3, 11, 16, c1).face('f', 0, 1, 2, 3, ramp(c1).d).face('b', 0, 1, 2, 3, ramp(c1).d);
  };
  RC.table = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#cf9d68'), c2 = P.tint ? colorOf(P.tint, CREAM) : null;
    if (W === 1 && D === 1) {
      B.cyl(0.5, 0.5, 0.2, 0, 1.5, c1, { rim: false }); B.post(0.5, 0.5, 1.5, 10, c1, 3);
      B.cyl(0.5, 0.5, 0.44, 10, 12, c1, c2 ? { top: c2 } : {});
      B.cyl(0.42, 0.46, 0.07, 12, 15, '#ffffff', { rim: false, top: '#8a5a3c' });
      B.shadow = 'round'; B.shr = 0.42; return;
    }
    B.post(0.12, 0.12, 0, 10, c1); B.post(W - 0.12, 0.12, 0, 10, c1); B.post(0.12, D - 0.12, 0, 10, c1); B.post(W - 0.12, D - 0.12, 0, 10, c1);
    var t = B.box(0.03, 0.03, W - 0.03, D - 0.03, 10, 12.5, c1);
    if (c2) t.top(0.3, 0, 0.7, 1, c2);
    B.cyl(W * 0.5, D * 0.5, 0.09, 12.5, 15.5, '#eef3f6', { rim: false });
    B.ball(W * 0.5, D * 0.5, 19, 3.4, 3, '#f2a0b9', { flatShade: 1 });
    B.ball(W * 0.5 - 0.06, D * 0.5 + 0.03, 17.5, 2.4, 2, LEAF, { flatShade: 1 });
    if (W >= 2 || D >= 2) B.cyl(W * 0.25, D * 0.6, 0.06, 12.5, 14.5, '#ffffff', { rim: false, top: '#8a5a3c' });
  };
  RC.desk = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#c9965f'), c2 = colorOf(P.tint, '#f4efe6');
    B.box(0.04, 0.12, 0.12, D - 0.1, 0, 10.5, c1, { rim: false });
    doors(B.box(W - 0.46, 0.1, W - 0.04, D - 0.08, 0, 10.5, c1), 'f', 1, 1.5, 4.5, ramp(c1).l).face('f', 0.1, 0.9, 6, 9, ramp(c1).l).dot('f', 0.5, 8, GOLD, 2, 1);
    B.box(0, 0.04, W, D - 0.04, 10.5, 12.5, c1);
    B.box(W * 0.32, 0.36, W * 0.32 + 0.3, 0.62, 12.5, 13.2, c2, { rim: false });
    B.cyl(0.2, 0.28, 0.07, 12.5, 16, '#6f9fd8', { rim: false });
    B.post(0.18, 0.26, 16, 19, '#f0c75e', 1); B.post(0.23, 0.3, 16, 18, RED, 1);
  };
  RC.counter = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#c9a27a'), c2 = colorOf(P.tint, '#f4efe6'), i, n = Math.max(1, Math.round(W * 2));
    var b = B.box(0, 0.08, W, D - 0.06, 0, 12, c1);
    for (i = 0; i < n; i++) b.face('f', (i + 0.12) / n, (i + 0.88) / n, 2, 10, ramp(c1).l);
    b.face('f', 0, 1, 0, 1.5, ramp(c1).d);
    B.box(0, 0.04, W, D, 12, 14, c2);
    scr(B.box(W - 0.5, 0.3, W - 0.14, 0.62, 14, 19, DARK), 'b', 0.15, 0.85, 1.5, 4, P.on, 'ui').dot('f', 0.5, 2.5, '#9be38b', 2, 1);
    if (W >= 2) { B.cyl(0.36, 0.5, 0.16, 14, 15, STEEL, { rim: false }); B.ball(0.36, 0.5, 18, 4.4, 3.6, '#f6d7a8'); }
    if (P.on) B.glow(W - 0.32, 0.46, 17, 7, COOL);
  };
  RC.shelf = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#b98152'), i, j, n = Math.round(W * 3), b = B.box(0, 0.02, W, D * 0.62, 0, 30, c1), h;
    for (j = 0; j < 3; j++) {
      b.face('f', 0.05, 0.95, 3 + j * 9, 10.5 + j * 9, ramp(c1).d);
      for (i = 0; i < n; i++) {
        h = 3 + ((hash2(i * 7 + j * 3, W * 11 + (P.tint ? hashStr(P.tint) : 5)) * 4) | 0);
        b.face('f', 0.08 + i * 0.86 / n, 0.08 + (i + 0.8) * 0.86 / n, 3 + j * 9, 3 + j * 9 + h, GOODS[(i * 5 + j * 2 + (hashStr(String(P.tint || '')) % 7)) % GOODS.length]);
      }
    }
    b.face('r', 0.15, 0.85, 3, 27, ramp(c1).l).face('l', 0.15, 0.85, 3, 27, ramp(c1).l);
  };
  RC.rack = function (B, P) {
    var W = B.W, c1 = colorOf(P.tone, STEEL), i, n = Math.round(W * 4), h, col;
    B.mid(W, 1, [0, 0.18, W, 0.82]);
    B.box(0.06, 0.22, 0.16, 0.78, 0, 1.5, c1, { rim: false }); B.box(W - 0.16, 0.22, W - 0.06, 0.78, 0, 1.5, c1, { rim: false });
    B.post(0.11, 0.5, 1.5, 25, c1); B.post(W - 0.11, 0.5, 1.5, 25, c1);
    B.box(0.1, 0.47, W - 0.1, 0.53, 24, 25.5, c1, { rim: false });
    for (i = 0; i < n; i++) {
      h = 9 + ((hash2(i, 31 + W) * 5) | 0); col = i === 0 && P.tint ? colorOf(P.tint, RED) : GOODS[(i * 3 + 1 + (hashStr(String(P.tint || '')) % 5)) % GOODS.length];
      B.box(0.18 + i * (W - 0.36) / n, 0.3, 0.18 + (i + 0.72) * (W - 0.36) / n, 0.7, 23 - h, 23, col, { rim: false });
    }
  };
  RC.cabinet = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#c9965f'), n = Math.max(2, Math.round(W * 2));
    doors(B.box(0, 0.04, W, D * 0.7, 0, 16, c1), 'f', n, 2, 14, ramp(c1).h, colorOf(P.tint, GOLD)).face('f', 0, 1, 0, 1.5, ramp(c1).d);
    B.box(-0.0, 0.02, W, D * 0.72, 16, 17.5, ramp(c1).l);
    B.box(0.2, 0.2, 0.5, 0.45, 17.5, 20, '#6f9fd8', { rim: false }); B.box(0.24, 0.22, 0.52, 0.47, 20, 22, '#f0c75e', { rim: false });
    if (W >= 2) { B.cyl(W - 0.4, 0.35, 0.1, 17.5, 21, '#f4efe6', { rim: false }); B.ball(W - 0.4, 0.35, 24, 4, 3.6, LEAF); }
  };
  RC.fridge = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#e9eef2'), b = B.box(0.08, 0.06, W - 0.08, D * 0.8, 0, 30, c1);
    b.face('f', 0, 1, 19, 20, ramp(c1).d).face('f', 0.8, 0.88, 22, 28, IRON).face('f', 0.8, 0.88, 9, 17, IRON).face('f', 0, 1, 0, 2, ramp(c1).d);
    b.dot('f', 0.25, 26, RED, 2, 2).dot('f', 0.42, 24, '#f0c75e', 2, 2).dot('f', 0.3, 14, '#6dbb7a', 2, 2);
    if (P.on) b.dot('f', 0.14, 28, '#9be38b', 2, 1);
  };
  RC.stove = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#dfe3e8'), i, n = Math.max(1, Math.round(W)), b = B.box(0, 0.06, W, D * 0.86, 0, 12, c1), hot = P.on ? '#ff8a4a' : '#55586a';
    b.top(0.04, 0.08, 0.96, 0.92, '#3d3f50');
    for (i = 0; i < n; i++) {
      b.tdisc((i + 0.3) / n, 0.34, 3.4, hot).tdisc((i + 0.3) / n, 0.34, 1.6, P.on ? '#ffe08a' : '#3d3f50');
      b.tdisc((i + 0.7) / n, 0.68, 3.4, '#55586a').tdisc((i + 0.7) / n, 0.68, 1.6, '#3d3f50');
      b.face('f', (i + 0.14) / n, (i + 0.86) / n, 1.5, 8, '#4a4d60').face('f', (i + 0.22) / n, (i + 0.78) / n, 3, 6.5, P.on ? '#ffb46a' : '#6c7088').face('f', (i + 0.2) / n, (i + 0.8) / n, 8.5, 9.2, STEEL);
      b.dot('f', (i + 0.25) / n, 11.5, DARK, 1, 1).dot('f', (i + 0.5) / n, 11.5, DARK, 1, 1).dot('f', (i + 0.75) / n, 11.5, P.on ? RED : DARK, 1, 1);
    }
    B.box(0, 0.02, W, 0.1, 12, 16, c1, { rim: false });
    if (P.on) { B.glow(0.3, 0.4, 13, 7, '#ffb060'); B.pool(0.5, 0.8, 0.9, '#ffb060'); }
  };
  RC.sink = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#f1e3c4'), c2 = colorOf(P.tint, '#cfd6dd'), n = Math.max(2, Math.round(W * 2));
    doors(B.box(0, 0.06, W, D * 0.86, 0, 11, c1), 'f', n, 1.5, 9.5, ramp(c1).h, IRON);
    B.box(0, 0.04, W, D * 0.88, 11, 13, c2).top(0.16, 0.24, 0.84, 0.84, '#8e98a6').top(0.2, 0.3, 0.8, 0.8, P.on ? '#8fd3ee' : '#a9b3bf');
    B.box(0, 0.02, W, 0.1, 13, 17, c1, { rim: false });
    B.post(W * 0.5, 0.16, 13, 19, STEEL, 2);
    B.box(W * 0.5 - 0.04, 0.16, W * 0.5 + 0.04, 0.4, 18, 19.5, STEEL, { rim: false });
    if (P.on) B.post(W * 0.5, 0.38, 13.5, 18, '#bfeaff', 1);
  };
  RC.machine = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#6878b8'), c2 = colorOf(P.tint, '#f0c75e'), b = B.box(0.08, 0.08, W - 0.08, D * 0.78, 0, 25, c1);
    scr(b, 'f', 0.14, 0.86, 13, 21, P.on, 'ui');
    b.face('f', 0.1, 0.9, 22, 24.5, P.on ? c2 : ramp(c2).d).face('f', 0.2, 0.8, 2, 7, ramp(c1).d).face('f', 0.3, 0.7, 3, 4.5, DARK);
    B.box(0.08, D * 0.78, W - 0.08, D * 0.94, 9, 11, ramp(c1).l).tdot(0.25, 0.5, RED, 2, 1).tdot(0.5, 0.5, '#f0c75e', 2, 1).tdot(0.75, 0.5, '#9be38b', 2, 1);
    if (P.on) { B.glow(W * 0.5, D * 0.8, 17, 9, COOL); B.pool(W * 0.5, D + 0.2, 0.8, COOL); }
  };
  RC.vending = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, RED), i, j, b = B.box(0.05, 0.1, W - 0.05, D * 0.84, 0, 32, c1), n = Math.round(W * 4);
    b.face('f', 0.08, 0.72, 11, 29, P.on ? '#d8f4ff' : '#59607c');
    for (j = 0; j < 3; j++) {
      b.face('f', 0.08, 0.72, 11 + j * 6, 12 + j * 6, P.on ? '#9fb6c9' : '#454a63');
      for (i = 0; i < n; i++) b.face('f', 0.11 + i * 0.6 / n, 0.11 + (i + 0.6) * 0.6 / n, 12 + j * 6, 15.5 + j * 6, GOODS[(i + j * 3) % 8]);
    }
    b.face('f', 0.78, 0.94, 14, 27, ramp(c1).d).dot('f', 0.86, 25, P.on ? '#9be38b' : '#6c7088', 2, 1).dot('f', 0.86, 22, '#f4efe6', 2, 2).dot('f', 0.86, 18, DARK, 2, 1);
    b.face('f', 0.12, 0.68, 3, 8, DARK).face('f', 0.06, 0.94, 29.5, 31.5, colorOf(P.tint, '#f4efe6'));
    if (P.on) { B.glow(W * 0.45, D * 0.84, 20, 11, '#cfefff'); B.pool(W * 0.45, D + 0.25, 1, '#cfefff'); }
  };
  RC.screen = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#34364a');
    if (P.mount) {
      scr(B.box(0.08, 0, W - 0.08, 0.07, 20, 40, c1), 'f', 0.06, 0.94, 1.5, 18.5, P.on, 'ad');
      if (P.on) { B.glow(W * 0.5, 0.1, 30, 13, COOL); B.pool(W * 0.5, 0.8, 1.1, COOL); }
      B.shadow = 'none'; return;
    }
    B.mid(W, 1);
    B.box(0.28, 0.3, W - 0.28, 0.7, 0, 2, IRON, { rim: false });
    B.post(W * 0.5, 0.5, 2, 13, IRON, 3);
    var b = B.box(0.08, 0.42, W - 0.08, 0.56, 12, 32, c1);
    scr(b, 'f', 0.07, 0.93, 1.5, 18.5, P.on, 'ad'); b.face('b', 0.2, 0.8, 4, 16, ramp(c1).d);
    if (P.on) { B.glow(W * 0.5, 0.6, 22, 12, COOL); B.pool(W * 0.5, 1.1, 1, COOL); }
    B.shadow = 'round'; B.shr = 0.3;
  };
  RC.tv = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#b98152'), n = Math.max(2, Math.round(W * 2));
    doors(B.box(0, 0.14, W, D * 0.8, 0, 7, c1), 'f', n, 1.5, 5.5, ramp(c1).h);
    B.box(W * 0.5 - 0.1, 0.4, W * 0.5 + 0.1, 0.52, 7, 9, DARK, { rim: false });
    var b = B.box(0.08, 0.4, W - 0.08, 0.5, 9, 9 + Math.min(16, 9 + W * 4), '#2b2c3c');
    scr(b, 'f', 0.05, 0.95, 1, b.z1 - b.z0 - 1, P.on, 'tv');
    if (P.on) { B.glow(W * 0.5, 0.55, 16, 12, COOL); B.pool(W * 0.5, D + 0.3, 1.2, COOL); }
  };
  RC.pc = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#cf9d68'), c2 = colorOf(P.tint, '#34364a');
    B.post(0.1, 0.16, 0, 10, c1); B.post(0.1, D - 0.14, 0, 10, c1); B.post(W - 0.1, 0.16, 0, 10, c1);
    var t = B.box(W - 0.34, 0.24, W - 0.1, D - 0.16, 0, 9, c2); t.dot('f', 0.5, 7, P.on ? '#7df0c0' : '#6c7088', 1, 1).face('f', 0.25, 0.75, 2, 3, ramp(c2).d);
    B.box(0, 0.08, W, D - 0.06, 10, 12, c1);
    B.box(W * 0.5 - 0.08, 0.26, W * 0.5 + 0.08, 0.36, 12, 14, c2, { rim: false });
    scr(B.box(W * 0.5 - 0.34, 0.26, W * 0.5 + 0.34, 0.34, 14, 25, c2), 'f', 0.07, 0.93, 1, 10, P.on, 'code');
    B.box(W * 0.5 - 0.26, 0.5, W * 0.5 + 0.2, 0.68, 12, 12.8, '#e6e9ee', { rim: false });
    B.box(W * 0.5 + 0.26, 0.54, W * 0.5 + 0.33, 0.64, 12, 12.8, '#e6e9ee', { rim: false });
    if (P.on) { B.glow(W * 0.5, 0.4, 19, 10, COOL); B.pool(W * 0.5, D + 0.2, 0.9, COOL); }
  };
  RC.terminal = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#5a68a8'), c2 = colorOf(P.tint, '#8feaff');
    B.box(0.22, 0.22, W - 0.22, D - 0.22, 0, 2.5, IRON, { rim: false });
    B.box(0.3, 0.28, W - 0.3, D - 0.3, 2.5, 15, c1).face('f', 0.2, 0.8, 5, 8, ramp(c1).d).dot('f', 0.5, 12, '#f4efe6', 3, 2);
    var b = B.box(0.18, 0.26, W - 0.18, D - 0.34, 15, 27, c1);
    scr(b, 'f', 0.1, 0.9, 2, 10.5, P.on, 'ui'); b.face('f', 0, 1, 0, 1, P.on ? c2 : ramp(c1).d);
    if (P.on) { B.glow(W * 0.5, D - 0.3, 21, 9, COOL); B.pool(W * 0.5, D + 0.1, 0.8, COOL); }
    B.shadow = 'round'; B.shr = 0.3;
  };
  RC.piano = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#4a3a44'), i, n = Math.round(W * 7);
    var b = B.box(0, 0.02, W, D * 0.5, 0, 21, c1); b.face('f', 0.3, 0.7, 13, 18.5, '#f7f2e8').face('f', 0.34, 0.66, 15, 15.6, '#9aa1b0').face('f', 0.34, 0.6, 16.6, 17.2, '#9aa1b0');
    B.post(0.06, D * 0.7, 0, 9, c1); B.post(W - 0.06, D * 0.7, 0, 9, c1);
    var k = B.box(0.02, D * 0.5, W - 0.02, D * 0.74, 9, 11, c1).top(0.04, 0.2, 0.96, 0.95, '#fbf8f0');
    for (i = 1; i < n; i++) if (i % 7 !== 3 && i % 7 !== 0) k.top(i / n - 0.012, 0.2, i / n + 0.012, 0.62, '#2b2c3c');
    B.cyl(W * 0.5, D * 0.9, 0.13, 0, 6.5, '#b0463e', { top: '#d9584f' });
  };
  RC.drum = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, RED), cx = W * 0.5;
    B.mid(W, 1); B.shadow = 'round'; B.shr = 0.5;
    B.post(cx - 0.34, 0.2, 0, 20, STEEL, 1); B.post(cx + 0.34, 0.2, 0, 22, STEEL, 1);
    B.cyl(cx - 0.34, 0.2, 0.17, 20, 20.8, GOLD, { rim: false }); B.cyl(cx + 0.34, 0.2, 0.19, 22, 22.8, GOLD, { rim: false });
    B.fn(cx - 0.22, 0.36, cx + 0.22, 0.5, 0, 13, function (g, T) {            // 大鼓：正面朝外的一個圓
      var p = T(cx, 0.45, 6.5); fillEllipse(g, p[0], p[1], 7, 7, ramp(c1).l); fillEllipse(g, p[0], p[1], 5.6, 5.6, '#f7f2e8'); fillEllipse(g, p[0], p[1], 1.6, 1.6, ramp(c1).m);
    });
    B.cyl(cx - 0.16, 0.5, 0.1, 13, 16, c1, { top: '#f7f2e8' }); B.cyl(cx + 0.16, 0.44, 0.1, 13.5, 16.5, c1, { top: '#f7f2e8' });
    B.post(cx - 0.32, 0.68, 0, 8, STEEL, 1); B.cyl(cx - 0.32, 0.68, 0.13, 8, 11, '#e6e9ee', { top: '#f7f2e8' });
    B.cyl(cx + 0.3, 0.7, 0.15, 3, 10, c1, { top: '#f7f2e8' });
    B.cyl(cx, 0.86, 0.11, 0, 6, DARK, { top: '#5c6274' });
  };
  RC.instrument = function (B, P) {
    var W = B.W, c1 = colorOf(P.tone, '#e0934a'), c2 = colorOf(P.tint, '#5a3b2a');
    B.mid(W >= 2 ? 2 : 1, 1, W >= 2 ? [0.14, 0.24, 1.92, 0.8] : null);
    B.post(0.36, 0.58, 0, 9, IRON, 1); B.post(0.64, 0.58, 0, 9, IRON, 1); B.post(0.5, 0.36, 0, 12, IRON, 1);
    B.fn(0.3, 0.42, 0.7, 0.56, 2, 30, function (g, T) {
      var p = T(0.5, 0.5, 8), x = Math.round(p[0]), y = Math.round(p[1]), r = ramp(c1);
      g.fillStyle = c2; g.fillRect(x - 1, y - 21, 2, 15); g.fillRect(x - 2, y - 24, 4, 4);
      g.fillStyle = '#f4efe6'; g.fillRect(x - 3, y - 23, 1, 1); g.fillRect(x + 2, y - 22, 1, 1);
      fillEllipse(g, x, y - 5, 4.2, 3.6, r.m); fillEllipse(g, x, y + 0.5, 5.6, 4.6, r.m);
      fillEllipse(g, x - 1.5, y - 1, 2.6, 2.4, r.h); fillEllipse(g, x + 2.4, y + 2, 2.2, 2, r.l);
      fillEllipse(g, x, y - 1.5, 1.7, 1.7, '#3d2a22'); g.fillStyle = '#f4efe6'; g.fillRect(x - 2, y + 3, 4, 1);
    }).pad = 2;
    if (W >= 2) { var a = B.box(1.14, 0.3, 1.86, 0.72, 0, 13, '#3d3a4c'); a.face('f', 0.1, 0.9, 1.5, 9, '#6c6a7c').dot('f', 0.25, 12, GOLD, 1, 1).dot('f', 0.5, 12, GOLD, 1, 1).dot('f', 0.75, 12, P.on ? RED : GOLD, 1, 1); }
    if (W >= 2) B.shadow = 'foot'; else { B.shadow = 'round'; B.shr = 0.28; }
  };
  RC.easel = function (B, P) {
    var c1 = colorOf(P.tone, '#c9965f'), c2 = colorOf(P.tint, '#8fd0ee');
    B.mid(1, 1);
    B.fn(0.2, 0.2, 0.8, 0.8, 0, 27, function (g, T) {
      var a = T(0.22, 0.74, 0), b = T(0.78, 0.74, 0), c = T(0.5, 0.2, 0), t = T(0.5, 0.5, 27), r = ramp(c1);
      pxLine(g, c[0], c[1], t[0], t[1], r.d); pxLine(g, a[0], a[1], t[0], t[1], r.m); pxLine(g, a[0] + 1, a[1], t[0] + 1, t[1], r.m);
      pxLine(g, b[0], b[1], t[0], t[1], r.l); pxLine(g, b[0] - 1, b[1], t[0] - 1, t[1], r.l);
    });
    B.box(0.16, 0.5, 0.84, 0.58, 8, 9.5, c1, { rim: false });
    var b = B.box(0.18, 0.46, 0.82, 0.52, 9.5, 24, '#f7f2e8');
    b.face('f', 0.08, 0.92, 1, 13.5, c2).face('f', 0.08, 0.92, 1, 5, '#86d48e').face('f', 0.3, 0.7, 5, 7.5, '#5fae78').dot('f', 0.72, 11.5, '#fff3a0', 2, 2).face('b', 0.1, 0.9, 1, 13, '#e3d9c6');
    B.shadow = 'round'; B.shr = 0.3;
  };

  // 戶外植物跟著季節換顏色
  function leafCols(P) {
    var s = P.out ? P.season : '';
    return s === 'spring' ? ['#8fd18a', '#6fbf7a', '#f7b6cf'] : s === 'autumn' ? ['#e9a23f', '#d9703a', '#f0c75e'] : s === 'winter' ? ['#a9cfc6', '#8fbdb6', '#ffffff'] : ['#5fb36a', '#3f9460', '#f7e08a'];
  }
  RC.plant = function (B, P) {
    var W = B.W, D = B.D, c2 = colorOf(P.tint, '#d9825f'), L = leafCols(P), c1 = P.tone ? colorOf(P.tone, L[0]) : L[0], cx = W * 0.5, cy = D * 0.5;
    B.cyl(cx, cy, 0.19, 0, 6, c2, { top: '#6b4a3a' }); B.cyl(cx, cy, 0.22, 5, 7, c2, { top: '#6b4a3a', inner: [0.8, '#5a3d30'] });
    B.ball(cx - 0.12, cy + 0.08, 12, 5.5, 5, L[1]); B.ball(cx + 0.14, cy - 0.06, 13, 5.5, 5, L[1]);
    B.ball(cx, cy, 16, 6.5, 6, c1); B.ball(cx - 0.02, cy + 0.02, 21, 4.6, 4.4, c1);
    if (P.tone) B.fn(cx - 0.3, cy - 0.3, cx + 0.3, cy + 0.3, 10, 24, function (g, T) { var p = T(cx, cy, 17), i; g.fillStyle = '#fff6c8'; for (i = 0; i < 5; i++) g.fillRect(Math.round(p[0] - 5 + hash2(i, 3) * 10), Math.round(p[1] - 5 + hash2(i, 9) * 9), 1, 1); });
    B.shadow = 'round'; B.shr = 0.26;
  };
  RC.tree = function (B, P) {
    var W = B.W, D = B.D, k = Math.min(W, D), cx = W * 0.5, cy = D * 0.5, L = leafCols(P), c1 = P.tone ? colorOf(P.tone, L[0]) : L[0], s = k > 1 ? 1.45 : 1, i;
    var winter = P.out && P.season === 'winter';
    B.cyl(cx, cy, 0.1 * s, 0, 15 * s, '#8a5a3c', { rim: false });
    B.ball(cx - 0.2 * s, cy + 0.14 * s, 22 * s, 9 * s, 8 * s, L[1]); B.ball(cx + 0.22 * s, cy - 0.12 * s, 23 * s, 9 * s, 8 * s, L[1]);
    B.ball(cx, cy, 27 * s, 12.5 * s, 11 * s, c1); B.ball(cx - 0.04, cy + 0.04, 36 * s, 8.5 * s, 7.5 * s, winter ? '#f4f8fb' : c1);
    B.fn(cx - 0.5 * s, cy - 0.5 * s, cx + 0.5 * s, cy + 0.5 * s, 16 * s, 44 * s, function (g, T) {
      var p = T(cx, cy, 28 * s), n = Math.round(12 * s * s), x, y;
      for (i = 0; i < n; i++) {
        x = (hash2(i, 5) - 0.5) * 22 * s; y = (hash2(i, 11) - 0.5) * 22 * s;
        if (x * x / (121 * s * s) + y * y / (100 * s * s) > 0.8) continue;
        g.fillStyle = i % 3 === 0 ? L[2] : ramp(c1).h; g.fillRect(Math.round(p[0] + x), Math.round(p[1] + y), i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1);
      }
    });
    B.shadow = 'round'; B.shr = 0.44 * s;
  };
  RC.flowerbed = function (B, P) {
    var W = B.W, D = B.D, c2 = colorOf(P.tint, STONE), L = leafCols(P), i, n = Math.round(W * D * 4), fl = P.tone ? [colorOf(P.tone, RED), '#ffffff'] : (P.out && P.season === 'autumn') ? ['#e9783f', '#a487e0', '#f0c75e'] : (P.out && P.season === 'winter') ? ['#ffffff', '#cfe6f2'] : ['#f2a0b9', '#f0c75e', '#ffffff', RED];
    B.box(0.02, 0.02, W - 0.02, D - 0.02, 0, 4.5, c2).top(0.08 / W, 0.08 / D, 1 - 0.08 / W, 1 - 0.08 / D, '#6b4a3a');
    for (i = 0; i < n; i++) {
      var u = 0.2 + hash2(i, 3 + W) * (W - 0.4), v = 0.2 + hash2(i, 17 + D) * (D - 0.4);
      B.ball(u, v, 7, 3.6, 3.2, i % 2 ? L[0] : L[1], { flatShade: 1 });
      B.ball(u + 0.02, v + 0.02, 9.5, 1.6, 1.5, fl[i % fl.length], { flatShade: 1 });
    }
  };
  RC.lamp = function (B, P) {
    var c1 = colorOf(P.tone, '#f2d9a0'), c2 = colorOf(P.tint, '#5c5468'), on = !!P.on, r = ramp(on ? '#fff0b8' : c1);
    B.mid(1, 1);
    B.cyl(0.5, 0.5, 0.15, 0, 1.6, c2, { rim: false }); B.post(0.5, 0.5, 1.6, 22, c2, 2);
    B.fn(0.3, 0.3, 0.7, 0.7, 20, 31, function (g, T) {
      var p = T(0.5, 0.5, 20), x = Math.round(p[0]), y = Math.round(p[1]), i, hw;
      for (i = 0; i < 10; i++) {                                             // 燈罩：上窄下寬
        hw = 7 - Math.floor(i * 0.36);
        g.fillStyle = on ? (i > 7 ? '#fff6cf' : '#ffe9a0') : r.m; g.fillRect(x - hw, y - 1 - i, hw * 2, 1);
        g.fillStyle = on ? '#fffbe6' : r.h; g.fillRect(x - hw + 1, y - 1 - i, 2, 1);
        g.fillStyle = on ? '#ffd27a' : r.l; g.fillRect(x + hw - 2, y - 1 - i, 2, 1);
      }
      g.fillStyle = on ? '#fffbe6' : r.d; g.fillRect(x - 6, y, 12, 1);
    });
    if (on) { B.glow(0.5, 0.5, 25, 13, WARM); B.pool(0.5, 0.5, 2.6, WARM); }
    B.shadow = 'round'; B.shr = 0.2;
  };
  RC.streetlamp = function (B, P) {
    var c1 = colorOf(P.tone, '#4a5a66'), on = !!P.on;
    B.mid(1, 1);
    B.cyl(0.5, 0.5, 0.13, 0, 3, c1, { rim: false }); B.post(0.5, 0.5, 3, 44, c1, 2);
    B.box(0.46, 0.5, 0.54, 0.82, 43, 44.5, c1, { rim: false });
    B.box(0.4, 0.66, 0.6, 0.9, 38, 43, on ? '#fff0b8' : '#cfd6dc', on ? { rim: false } : {}).face('f', 0.2, 0.8, 1, 4, on ? '#fffbe6' : '#e6ebf0').face('r', 0.2, 0.8, 1, 4, on ? '#ffe9a0' : '#b9c1cf');
    B.box(0.38, 0.64, 0.62, 0.92, 43, 44.5, c1, { rim: false });
    if (on) { B.glow(0.5, 0.78, 40, 15, WARM); B.pool(0.5, 0.9, 3.2, WARM); }
    B.shadow = 'round'; B.shr = 0.16;
  };
  function signFace(b, f, c2, on) {
    b.face(f, 0.06, 0.94, 1, b.z1 - b.z0 - 1, on ? mix(c2, '#ffffff', 0.25) : c2);
    b.face(f, 0.16, 0.84, (b.z1 - b.z0) * 0.56, (b.z1 - b.z0) * 0.56 + 2, '#ffffff').face(f, 0.16, 0.6, (b.z1 - b.z0) * 0.24, (b.z1 - b.z0) * 0.24 + 1.5, '#ffffff');
  }
  RC.sign = function (B, P) {
    var W = B.W, c1 = colorOf(P.tone, '#3d4f8a'), c2 = colorOf(P.tint, '#ff8fc8'), b;
    if (P.mount) {
      b = B.box(0.1, 0, W - 0.1, 0.07, 24, 38, c1); signFace(b, 'f', c2, P.on);
      if (P.on) { B.glow(W * 0.5, 0.1, 31, 12, c2); B.pool(W * 0.5, 0.7, 1, c2); }
      B.shadow = 'none'; return;
    }
    B.mid(W, 1);
    B.post(W * 0.5 - 0.2, 0.5, 0, 13, IRON, 2); B.post(W * 0.5 + 0.2, 0.5, 0, 13, IRON, 2);
    b = B.box(0.08, 0.43, W - 0.08, 0.57, 12, 27, c1); signFace(b, 'f', c2, P.on); signFace(b, 'b', c2, P.on);
    if (P.on) { B.glow(W * 0.5, 0.6, 20, 11, c2); B.pool(W * 0.5, 1, 0.9, c2); }
    B.shadow = 'round'; B.shr = 0.26;
  };
  function boardFace(b, f, h) {
    b.face(f, 0.05, 0.95, 1.5, h - 1.5, '#dcae72');
    b.face(f, 0.12, 0.36, h * 0.5, h - 3.5, '#ffffff').face(f, 0.44, 0.62, h * 0.42, h - 3.5, '#fff3a0').face(f, 0.68, 0.9, h * 0.55, h - 4.5, '#ffd0e0').face(f, 0.14, 0.5, 3, h * 0.38, '#cfeaff').face(f, 0.6, 0.88, 3.5, h * 0.42, '#ffffff');
    b.dot(f, 0.24, h - 3, RED, 1, 1).dot(f, 0.53, h - 3, '#6f9fd8', 1, 1).dot(f, 0.79, h - 4, '#6dbb7a', 1, 1);
  }
  RC.board = function (B, P) {
    var W = B.W, c1 = colorOf(P.tone, '#96663f'), b;
    if (P.mount) { b = B.box(0.06, 0, W - 0.06, 0.06, 20, 40, c1); boardFace(b, 'f', 20); B.shadow = 'none'; return; }
    B.mid(W, 1);
    B.post(0.14, 0.5, 0, 12, c1, 2); B.post(W - 0.14, 0.5, 0, 12, c1, 2);
    b = B.box(0.04, 0.44, W - 0.04, 0.56, 11, 30, c1); boardFace(b, 'f', 19); b.face('b', 0.06, 0.94, 1.5, 17.5, ramp(c1).h);
    B.shadow = 'round'; B.shr = 0.28;
  };
  function doorFace(b, f, c1, on, h) {
    if (on) { b.face(f, 0.12, 0.88, 0, h - 3, '#2b2438').face(f, 0.12, 0.34, 0, h - 3, ramp(c1).l); return; }
    b.face(f, 0.12, 0.88, 0, h - 3, c1).face(f, 0.22, 0.78, h * 0.52, h - 7, ramp(c1).l).face(f, 0.22, 0.78, 3, h * 0.44, ramp(c1).l);
    b.face(f, 0.3, 0.7, h * 0.62, h - 9, '#bfe6f2').dot(f, 0.76, h * 0.46, GOLD, 2, 2);
  }
  RC.door = function (B, P) {
    var W = B.W, c1 = colorOf(P.tone, '#c9794f'), c2 = colorOf(P.tint, '#f4efe6'), b;
    if (P.mount) {
      b = B.box(0.1, 0, W - 0.1, 0.07, 0, 43, c2); doorFace(b, 'f', c1, P.on, 43);
      B.flat(0.22, 0.22, W - 0.22, 0.7, 0.2, '#b5524a');
      B.shadow = 'none'; return;
    }
    B.mid(W, 1, [0.04, 0.26, W - 0.04, 0.74]);
    b = B.box(0.08, 0.42, W - 0.08, 0.58, 0, 43, c2); doorFace(b, 'f', c1, P.on, 43); doorFace(b, 'b', c1, P.on, 43);
  };
  RC.gate = function (B, P) {
    var W = B.W, c1 = colorOf(P.tone, '#c9c2b6'), c2 = colorOf(P.tint, '#d9584f'), pw = W > 1 ? 0.22 : 0.16, b;
    B.mid(W, 1, [0, 0.2, W, 0.8]);
    B.box(0, 0.34, pw, 0.66, 0, 27, c1).face('f', 0.15, 0.85, 22, 24, ramp(c1).d); B.box(W - pw, 0.34, W, 0.66, 0, 27, c1).face('f', 0.15, 0.85, 22, 24, ramp(c1).d);
    b = B.box(-0.0, 0.36, W, 0.64, 27, 33, c2); b.face('f', 0.25, 0.75, 1.2, 4.8, '#f7f2e8').face('b', 0.25, 0.75, 1.2, 4.8, '#f7f2e8');
    B.box(pw, 0.47, pw + (W - 2 * pw) * 0.42, 0.53, 1, 11, IRON, { rim: false }).face('f', 0, 1, 2, 9, '#7c8296').face('b', 0, 1, 2, 9, '#7c8296');
    if (P.on) { B.glow(W * 0.5, 0.6, 30, 12, WARM); B.pool(W * 0.5, 1.1, 1.4, WARM); }
  };
  function liftFace(b, f, on) {
    b.face(f, 0.12, 0.8, 0, 34, '#cfd6df').face(f, 0.455, 0.475, 0, 34, '#8e98a8').face(f, 0.12, 0.8, 33, 34, '#8e98a8');
    b.face(f, 0.3, 0.62, 37, 41, SCR0).dot(f, 0.46, 38.6, on ? '#ffb46a' : '#6c7088', 3, 2).face(f, 0.86, 0.94, 15, 21, '#e6ebf0').dot(f, 0.9, 18.5, on ? '#9be38b' : '#8e98a8', 1, 2);
  }
  RC.elevator = function (B, P) {
    var W = B.W, c1 = colorOf(P.tone, '#9aa3b4'), b;
    if (P.mount) { b = B.box(0.04, 0, W - 0.04, 0.08, 0, 44, c1); liftFace(b, 'f', P.on); if (P.on) B.glow(W * 0.45, 0.1, 40, 6, '#ffb46a'); B.shadow = 'none'; return; }
    b = B.box(0.04, 0.06, W - 0.04, B.D * 0.82, 0, 44, c1); liftFace(b, 'f', P.on);
    if (P.on) B.glow(W * 0.45, B.D * 0.82, 40, 6, '#ffb46a');
  };
  RC.stairs = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#c2b39c'), c2 = colorOf(P.tint, '#96663f'), n = D > 1 ? 6 : 4, i;
    for (i = 0; i < n; i++) B.box(0.06, D * (1 - (i + 1) / n), W - 0.06, D * (1 - i / n), 0, (i + 1) * (D > 1 ? 4.5 : 5.5), c1, { ao: i === 0 });
    B.post(0.04, D - 0.06, 0, 16, c2, 2); B.post(0.04, 0.06, 0, n * (D > 1 ? 4.5 : 5.5) + 12, c2, 2);
    B.fn(0, 0, 0.08, D, 10, 44, function (g, T) { var a = T(0.04, D - 0.06, 16), b = T(0.04, 0.06, n * (D > 1 ? 4.5 : 5.5) + 12); pxLine(g, a[0], a[1], b[0], b[1], ramp(c2).h); pxLine(g, a[0], a[1] + 1, b[0], b[1] + 1, ramp(c2).l); });
  };
  function glassCols(P) { return P.night ? ['#27305e', '#3a4580', '#ffe9a0'] : (P.wx === 'rain' || P.wx === 'fog' || P.wx === 'cloud' || P.wx === 'snow') ? ['#aebccb', '#c6d2dd', '#e6edf3'] : ['#8fd3f0', '#bfe9f7', '#ffffff']; }
  function winFace(b, f, P, h, c2) {
    var G = glassCols(P);
    b.face(f, 0.1, 0.9, 2, h - 2, G[0]).face(f, 0.1, 0.9, 2, h * 0.45, G[1]);
    if (P.night) b.dot(f, 0.3, h - 5, '#ffffff', 1, 1).dot(f, 0.62, h - 8, '#ffffff', 1, 1).dot(f, 0.74, h - 4, G[2], 2, 2).dot(f, 0.24, 5, G[2], 1, 1).dot(f, 0.5, 4, G[2], 1, 1).dot(f, 0.7, 6, '#ff9ccb', 1, 1);
    else b.line(f, 0.2, h * 0.45, 0.42, h - 3, G[2]).line(f, 0.3, h * 0.4, 0.48, h - 5, G[2]);
    b.face(f, 0.485, 0.515, 2, h - 2, '#f4efe6').face(f, 0.1, 0.9, h * 0.5 - 0.6, h * 0.5 + 0.6, '#f4efe6');
    if (c2) b.face(f, 0.1, 0.24, 2, h - 2, c2).face(f, 0.76, 0.9, 2, h - 2, c2).face(f, 0.1, 0.9, h - 4, h - 2, ramp(c2).l);
  }
  RC.window = function (B, P) {
    var W = B.W, c1 = colorOf(P.tone, '#f4efe6'), c2 = P.tint ? colorOf(P.tint, '#f2a0b9') : null, b;
    if (P.mount) { b = B.box(0.08, 0, W - 0.08, 0.06, 18, 44, c1); winFace(b, 'f', P, 26, c2); B.box(0.04, 0, W - 0.04, 0.13, 16.5, 18, c1, { rim: false }); B.shadow = 'none'; return; }
    B.mid(W, 1);
    B.post(0.1, 0.5, 0, 14, c1, 2); B.post(W - 0.1, 0.5, 0, 14, c1, 2);
    b = B.box(0.06, 0.45, W - 0.06, 0.55, 12, 40, c1); winFace(b, 'f', P, 28, c2); winFace(b, 'b', P, 28, c2);
    B.shadow = 'round'; B.shr = 0.28;
  };
  RC.bath = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#f3f6f8'), on = !!P.on;
    var b = B.box(0.02, 0.1, W - 0.02, D - 0.1, 0, 9.5, c1);
    b.top(0.06 / W, 0.14, 1 - 0.06 / W, 0.86, '#c5cfd8').top(0.1 / W, 0.2, 1 - 0.1 / W, 0.82, on ? '#8fd3ee' : '#dfe6ec');
    if (on) b.tdot(0.3, 0.4, '#ffffff', 2, 1).tdot(0.55, 0.6, '#ffffff', 2, 1).tdot(0.7, 0.35, '#e8f8ff', 3, 1).tdot(0.42, 0.7, '#e8f8ff', 2, 1);
    B.post(0.14, D * 0.5, 9.5, 14, STEEL, 2); B.box(0.12, D * 0.5 - 0.04, 0.3, D * 0.5 + 0.04, 13, 14.5, STEEL, { rim: false });
    B.box(W - 0.3, 0.14, W - 0.08, 0.3, 9.5, 11, colorOf(P.tint, '#f2a0b9'), { rim: false });
  };
  RC.toilet = function (B, P) {
    var c1 = colorOf(P.tone, '#f3f6f8'), c2 = colorOf(P.tint, c1);
    B.mid(1, 1);
    B.box(0.24, 0.06, 0.76, 0.3, 5, 18, c1).dot('f', 0.5, 12, STEEL, 2, 1);
    B.cyl(0.5, 0.58, 0.17, 0, 7, c1, { rim: false });
    B.cyl(0.5, 0.58, 0.25, 7, 9.5, c2, { inner: [0.62, '#cfe6f2'] });
    B.shadow = 'round'; B.shr = 0.28;
  };
  RC.washer = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#eef2f5'), i, n = Math.max(1, Math.round(W)), b = B.box(0.06, 0.08, W - 0.06, D * 0.84, 0, 17, c1);
    b.face('f', 0, 1, 13.5, 16, '#c5cfd8').face('f', 0, 1, 0, 1.5, ramp(c1).d);
    for (i = 0; i < n; i++) {
      b.disc('f', (i + 0.5) / n, 7, 5, '#8e98a8').disc('f', (i + 0.5) / n, 7, 3.8, P.on ? '#8fd3ee' : '#4a5670').dot('f', (i + 0.42) / n, 9, '#e8f8ff', 1, 1);
      b.dot('f', (i + 0.2) / n, 15.5, P.on ? '#9be38b' : '#8e98a8', 2, 1).dot('f', (i + 0.75) / n, 15.5, DARK, 3, 1);
    }
    if (P.on) B.glow(W * 0.5, D * 0.85, 7, 6, COOL);
  };
  RC.tank = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#96663f'), water = { h: '#bfeef8', m: '#5fb7d9', l: '#4a9ccc', d: '#3d83b4', hh: '#e8fbff' }, i, n = Math.round(W * 3), fs = ['f', 'r', 'b', 'l'], k;
    doors(B.box(0, 0.1, W, D - 0.1, 0, 8, c1), 'f', Math.max(2, Math.round(W * 2)), 1.5, 6.5, ramp(c1).h);
    var b = B.box(0.04, 0.14, W - 0.04, D - 0.14, 8, 25, water);
    for (k = 0; k < 4; k++) {
      b.face(fs[k], 0, 1, 0, 2, '#e6d3a0');
      for (i = 0; i < n; i++) {
        b.face(fs[k], 0.1 + i * 0.8 / n, 0.1 + i * 0.8 / n + 0.03, 2, 5 + hash2(i, k) * 6, '#4fae6a');
        b.dot(fs[k], 0.16 + hash2(i, 7 + k) * 0.7, 6 + hash2(i, 13 + k) * 8, ['#ff9c4a', '#ffe08a', '#ff8fb0', '#ffffff'][(i + k) % 4], 2, 1);
      }
      b.line(fs[k], 0.08, 9, 0.2, 15, '#e8fbff');
    }
    B.box(0.02, 0.12, W - 0.02, D - 0.12, 25, 26.5, DARK, { rim: false });
    if (P.on) { B.glow(W * 0.5, D * 0.6, 17, 13, COOL); B.pool(W * 0.5, D + 0.2, 1.3, COOL); }
  };
  RC.ride = function (B, P) {
    var W = B.W, D = B.D, k = Math.min(W, D), cx = W * 0.5, cy = D * 0.5, R = k * 0.47, c1 = colorOf(P.tone, RED), c2 = colorOf(P.tint, '#fbf4e4'), i, a, hz = 24 + k * 3, hc = ['#f2a0b9', '#8fd0ee', '#f0c75e', '#b7f09a', '#c9a8f0', '#ffb46a'], on = !!P.on;
    B.cyl(cx, cy, R, 0, 3.5, '#e8c66a', { top: '#f6e3a8' });
    B.cyl(cx, cy, R * 0.16, 3.5, hz, '#fbf4e4', { rim: false });
    for (i = 0; i < 6; i++) {
      a = i * Math.PI / 3 + 0.5;
      B.post(cx + Math.cos(a) * R * 0.68, cy + Math.sin(a) * R * 0.68, 3.5, hz, GOLD, 1);
      B.ball(cx + Math.cos(a) * R * 0.68, cy + Math.sin(a) * R * 0.68, 9 + (i % 2) * 3, 3.2, 2.6, hc[i]);
      B.ball(cx + Math.cos(a) * R * 0.68 + 0.05, cy + Math.sin(a) * R * 0.68 + 0.05, 12.5 + (i % 2) * 3, 1.8, 1.7, hc[i], { flatShade: 1 });
    }
    B.fn(cx - R, cy - R, cx + R, cy + R, hz - 3, hz + 16 + k * 2, function (g, T) {          // 條紋傘頂：一圈一圈往上縮
      var p = T(cx, cy, hz), rx = R * 22.6 + 1, ry = R * 11.3 + 0.5, H = 13 + k * 2, z, f, x, y, dx, dy, s, r1 = ramp(c1), r2 = ramp(c2);
      for (z = -3; z <= H; z++) {
        f = z < 0 ? 1 : 1 - z / (H + 1.5);
        for (y = Math.floor(-ry * f); y <= Math.ceil(ry * f); y++) for (x = Math.floor(-rx * f); x <= Math.ceil(rx * f); x++) {
          dx = (x + 0.5) / (rx * f); dy = (y + 0.5) / (ry * f); if (dx * dx + dy * dy >= 1) continue;
          s = Math.floor((Math.atan2(dy, dx) + Math.PI) / (Math.PI / 6) + 0.5) % 2;
          g.fillStyle = z < 0 ? (s ? r2.m : r1.m) : (s ? (dx > 0.35 ? r1.l : dx < -0.4 ? r1.h : r1.m) : (dx > 0.35 ? r2.l : r2.m));
          g.fillRect(Math.round(p[0]) + x, Math.round(p[1] - z) + y, 1, 1);
        }
      }
      fillEllipse(g, p[0], p[1] - H - 2, 2.2, 2.2, GOLD);
      if (on) { g.fillStyle = '#fff6cf'; for (x = -Math.floor(rx) + 2; x < rx - 1; x += 4) { f = (x + 0.5) / rx; g.fillRect(Math.round(p[0]) + x, Math.round(p[1] + 1 + ry * Math.sqrt(Math.max(0, 1 - f * f))), 2, 2); } }
    }).pad = 3;
    if (on) { B.glow(cx, cy, hz - 4, 18 * k * 0.6 + 6, WARM); B.pool(cx, cy, 1.3 * k + 0.6, WARM); }
    B.shadow = 'round'; B.shr = R;
  };
  RC.stall = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, RED), c2 = colorOf(P.tint, '#fbf4e4'), i, n = Math.round(W * 4), b;
    b = B.box(0.04, 0.34, W - 0.04, D * 0.88, 0, 10, WOOD);
    for (i = 0; i < n; i++) b.face('f', i / n, (i + 1) / n, 0, 9, i % 2 ? c2 : c1);
    b.face('f', 0, 1, 8.5, 10, '#d9a86a');
    for (i = 0; i < Math.round(W * 3); i++) B.ball(0.2 + i * (W - 0.4) / Math.max(1, Math.round(W * 3) - 1), 0.56 + (i % 2) * 0.1, 11.6, 2.4, 2.2, GOODS[(i * 2 + 1) % 7], { flatShade: 1 });
    B.post(0.08, 0.3, 10, 26, WOOD2, 2); B.post(W - 0.08, 0.3, 10, 26, WOOD2, 2); B.post(0.08, D * 0.9, 10, 24, WOOD2, 2); B.post(W - 0.08, D * 0.9, 10, 24, WOOD2, 2);
    for (i = 0; i < n; i++) {
      B.box(i * W / n, 0.2, (i + 1) * W / n, 0.62, 27, 29.5, i % 2 ? c2 : c1, { rim: false });
      B.box(i * W / n, 0.62, (i + 1) * W / n, D, 24.5, 27, i % 2 ? c2 : c1, { rim: false }).face('f', 0, 1, -2, 0, i % 2 ? c1 : c2);
    }
    if (P.on) { B.glow(W * 0.5, 0.7, 20, 14, WARM); B.pool(W * 0.5, D + 0.3, 1.5, WARM); }
  };
  RC.stage = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#7a5646'), c2 = colorOf(P.tint, '#9b3a58'), i, n = Math.max(2, Math.round(W)), lc = ['#ff8fc8', '#8feaff', '#ffe08a', '#b7f09a'], b;
    b = B.box(0, 0, W, D, 0, 6, c1); b.face('f', 0, 1, 0, 4.5, c2).face('r', 0, 1, 0, 4.5, c2).face('l', 0, 1, 0, 4.5, c2).face('b', 0, 1, 0, 4.5, c2);
    for (i = 1; i < W * 2; i++) b.top(i / (W * 2) - 0.004, 0, i / (W * 2) + 0.004, 1, ramp(c1).l);
    b = B.box(0.04, 0, W - 0.04, 0.06, 6, 34, c2); for (i = 1; i < W * 3; i++) b.face('f', i / (W * 3) - 0.01, i / (W * 3) + 0.01, 0, 28, ramp(c2).d);
    B.post(0.04, 0.12, 6, 37, IRON, 2); B.post(W - 0.04, 0.12, 6, 37, IRON, 2);
    B.box(0, 0.08, W, 0.16, 35, 37.5, IRON, { rim: false });
    for (i = 0; i < n; i++) {
      B.box((i + 0.4) * W / n, 0.1, (i + 0.6) * W / n, 0.2, 31, 35, DARK, { rim: false }).dot('f', 0.5, 1.5, P.on ? lc[i % 4] : '#8e98a8', 2, 2);
      if (P.on) { B.glow((i + 0.5) * W / n, 0.2, 31, 8, lc[i % 4]); B.pool((i + 0.5) * W / n, D * 0.6, 1.1, lc[i % 4]); }
    }
    B.post(W * 0.5, D * 0.75, 6, 19, STEEL, 1); B.ball(W * 0.5, D * 0.75, 20, 1.6, 1.6, DARK, { flatShade: 1 });
  };
  RC.booth = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#f2a0b9'), c2 = colorOf(P.tint, '#fbf4e4'), b = B.box(0.06, 0.06, W - 0.06, D - 0.06, 0, 31, c1), i;
    b.face('f', 0.1, 0.62, 0, 23, '#2b2438').face('f', 0.1, 0.4, 2, 23, c2).face('f', 0.1, 0.62, 21, 23, ramp(c2).l);
    for (i = 0; i < 3; i++) b.face('f', 0.14 + i * 0.09, 0.16 + i * 0.09, 2, 21, ramp(c2).l);
    scr(b, 'f', 0.7, 0.92, 14, 21, P.on, 'ad'); b.face('f', 0.74, 0.88, 8, 10, DARK).dot('f', 0.81, 12.5, GOLD, 2, 1);
    b.face('r', 0.2, 0.8, 6, 24, ramp(c1).h).face('l', 0.2, 0.8, 6, 24, ramp(c1).h);
    b = B.box(0.02, 0.02, W - 0.02, D - 0.02, 31, 35, c2); b.face('f', 0.1, 0.9, 1, 3, P.on ? '#ffe08a' : ramp(c1).m).face('r', 0.1, 0.9, 1, 3, ramp(c1).m);
    if (P.on) { B.glow(W * 0.5, D, 33, 10, WARM); B.pool(W * 0.5, D + 0.3, 1.1, WARM); }
  };
  RC.car = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#e0705e'), i, b, c;
    b = B.box(0.02, 0.14, W - 0.02, D - 0.14, 2.5, 10, c1);
    for (i = 0; i < 2; i++) {
      c = i ? 'b' : 'f';
      b.disc(c, 0.2, 0.3, 3.4, '#2b2c3c').disc(c, 0.2, 0.3, 1.4, '#9aa1b0').disc(c, 0.8, 0.3, 3.4, '#2b2c3c').disc(c, 0.8, 0.3, 1.4, '#9aa1b0').face(c, 0, 1, 2.6, 3.4, ramp(c1).d);
    }
    b.dot('r', 0.2, 5, '#fff3a0', 2, 2).dot('r', 0.8, 5, '#fff3a0', 2, 2).face('r', 0.3, 0.7, 1.5, 3.5, DARK).dot('l', 0.2, 5, '#ff6a5a', 2, 2).dot('l', 0.8, 5, '#ff6a5a', 2, 2);
    c = B.box(W * 0.24, 0.18, W * 0.76, D - 0.18, 10, 16.5, c1);
    c.face('f', 0.08, 0.46, 1, 5.5, '#bfe6f2').face('f', 0.54, 0.92, 1, 5.5, '#bfe6f2').face('b', 0.08, 0.46, 1, 5.5, '#bfe6f2').face('b', 0.54, 0.92, 1, 5.5, '#bfe6f2').face('r', 0.12, 0.88, 1, 5.5, '#d2f0f8').face('l', 0.12, 0.88, 1, 5.5, '#a8d4e6');
    if (P.on) { B.glow(W, D * 0.5, 7, 9, '#fff3a0'); B.pool(W + 0.7, D * 0.5, 1.2, '#fff3a0'); }
  };
  RC.train = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#f3f1ea'), c2 = colorOf(P.tint, '#3fa9c9'), i, k, f, n = Math.round(W * 2), b;
    B.box(0.06, 0.2, W - 0.06, D - 0.2, 0, 3.5, DARK, { rim: false }).disc('f', 0.1, 1.2, 2.2, '#6c7088').disc('f', 0.24, 1.2, 2.2, '#6c7088').disc('f', 0.76, 1.2, 2.2, '#6c7088').disc('f', 0.9, 1.2, 2.2, '#6c7088')
      .disc('b', 0.1, 1.2, 2.2, '#6c7088').disc('b', 0.24, 1.2, 2.2, '#6c7088').disc('b', 0.76, 1.2, 2.2, '#6c7088').disc('b', 0.9, 1.2, 2.2, '#6c7088');
    b = B.box(0, 0.12, W, D - 0.12, 3.5, 23, c1);
    for (k = 0; k < 2; k++) {
      f = k ? 'b' : 'f';
      b.face(f, 0, 1, 3, 6, c2).face(f, 0, 1, 16.5, 17.5, c2);
      for (i = 0; i < n; i++) {
        if (i % 2 === 0) b.face(f, (i + 0.14) / n, (i + 0.86) / n, 8.5, 15, P.on ? '#ffe9a0' : '#5a6788');
        else b.face(f, (i + 0.2) / n, (i + 0.8) / n, 0.5, 16, mix(c1, '#8e98a8', 0.35)).face(f, (i + 0.49) / n, (i + 0.51) / n, 0.5, 16, '#8e98a8').face(f, (i + 0.26) / n, (i + 0.44) / n, 9, 14.5, P.on ? '#ffe9a0' : '#5a6788').face(f, (i + 0.56) / n, (i + 0.74) / n, 9, 14.5, P.on ? '#ffe9a0' : '#5a6788');
      }
    }
    b.face('r', 0.15, 0.85, 9, 16, '#5a6788').face('r', 0, 1, 3, 6, c2).dot('r', 0.2, 6.5, '#fff3a0', 2, 2).dot('r', 0.8, 6.5, '#fff3a0', 2, 2);
    b.face('l', 0.15, 0.85, 9, 16, '#5a6788').face('l', 0, 1, 3, 6, c2).dot('l', 0.2, 6.5, '#ff6a5a', 2, 2).dot('l', 0.8, 6.5, '#ff6a5a', 2, 2);
    B.box(0.04, 0.18, W - 0.04, D - 0.18, 23, 25, '#b9c1cf');
    for (i = 0; i < Math.round(W); i++) B.box(i + 0.3, 0.32, i + 0.7, D - 0.32, 25, 27, '#9aa3b4', { rim: false });
    if (P.on) { B.glow(W * 0.5, D - 0.12, 13, 14, WARM); B.pool(W * 0.5, D + 0.3, 1.5, WARM); }
  };
  RC.boat = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#f6f1e6'), c2 = colorOf(P.tint, RED), m = D * 0.5, hw = Math.min(0.34, D * 0.34), b;
    B.fn(0, 0, W, D, 0, 0.5, function (g, T) {
      var p = T(W * 0.5, m, 0), q = T(0, m, 0), r = T(W, m, 0), k = Math.sqrt((r[0] - q[0]) * (r[0] - q[0]) + (r[1] - q[1]) * (r[1] - q[1])) / 2;
      fillEllipse(g, p[0], p[1] + 1, Math.max(12, k * 0.86 + 5), Math.max(6, k * 0.5 + 2), '#5fb7d9'); fillEllipse(g, p[0], p[1] + 1, Math.max(9, k * 0.86), Math.max(4, k * 0.5 - 1), '#7fcbe6');
      g.fillStyle = '#e8fbff'; g.fillRect(Math.round(p[0] - k * 0.6), Math.round(p[1] + 3), 3, 1); g.fillRect(Math.round(p[0] + k * 0.4), Math.round(p[1] - 2), 3, 1); g.fillRect(Math.round(p[0] - 2), Math.round(p[1] + 5), 4, 1);
    }).pad = 6;
    B.prism([[0.06, m - hw * 0.8], [W * 0.66, m - hw], [W - 0.04, m], [W * 0.66, m + hw], [0.06, m + hw * 0.8]], 0.5, 5, c1);
    B.prism([[0.04, m - hw * 0.86], [W * 0.66, m - hw - 0.03], [W - 0.0, m], [W * 0.66, m + hw + 0.03], [0.04, m + hw * 0.86]], 5, 7, c2, { top: 1 });
    B.prism([[0.1, m - hw * 0.66], [W * 0.64, m - hw * 0.8], [W - 0.14, m], [W * 0.64, m + hw * 0.8], [0.1, m + hw * 0.66]], 7, 7.4, '#d9a86a');
    b = B.box(W * 0.2, m - hw * 0.5, W * 0.52, m + hw * 0.5, 7.4, 15, c1);
    b.face('f', 0.15, 0.85, 3, 6, '#bfe6f2').face('b', 0.15, 0.85, 3, 6, '#bfe6f2').face('r', 0.15, 0.85, 3, 6, '#d2f0f8').face('l', 0.15, 0.85, 3, 6, '#a8d4e6');
    B.box(W * 0.17, m - hw * 0.58, W * 0.55, m + hw * 0.58, 15, 16.5, c2, { rim: false });
    B.post(W * 0.36, m, 16.5, 27, WOOD2, 1);
    B.fn(W * 0.36, m - 0.05, W * 0.5, m + 0.05, 22, 27, function (g, T) { var p = T(W * 0.36, m, 26); g.fillStyle = c2; g.fillRect(Math.round(p[0]) + 1, Math.round(p[1]), 5, 3); g.fillStyle = ramp(c2).h; g.fillRect(Math.round(p[0]) + 1, Math.round(p[1]), 5, 1); }).pad = 6;
    if (P.on) { B.glow(W * 0.36, m, 12, 8, WARM); B.pool(W * 0.5, m, 1.2, WARM); }
    B.shadow = 'none';
  };
  RC.statue = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#a9b0ba'), cx = W * 0.5, cy = D * 0.5, s = Math.min(W, D) > 1 ? 1.4 : 1;
    B.sb = [cx - 0.44 * s, cy - 0.44 * s, cx + 0.44 * s, cy + 0.44 * s];
    B.box(cx - 0.34 * s, cy - 0.34 * s, cx + 0.34 * s, cy + 0.34 * s, 0, 3, STONE);
    B.box(cx - 0.26 * s, cy - 0.26 * s, cx + 0.26 * s, cy + 0.26 * s, 3, 10 * s, STONE).face('f', 0.25, 0.75, 2, 5, GOLD).face('r', 0.25, 0.75, 2, 5, GOLD);
    B.cyl(cx, cy, 0.13 * s, 10 * s, 22 * s, c1, { rim: false });
    B.ball(cx + 0.1, cy - 0.1, 20 * s, 2.4 * s, 4.4 * s, c1); B.ball(cx - 0.12, cy + 0.1, 17 * s, 2.2 * s, 3.4 * s, c1);
    B.ball(cx, cy, 26 * s, 4.2 * s, 4.2 * s, c1);
    B.ball(cx + 0.14, cy - 0.14, 29 * s, 2.4 * s, 2.4 * s, GOLD, { flatShade: 1 });
  };
  RC.fountain = function (B, P) {
    var W = B.W, D = B.D, k = Math.min(W, D), cx = W * 0.5, cy = D * 0.5, R = k * 0.46, c1 = colorOf(P.tone, STONE), wt = P.on ? '#7fe0ee' : '#6cc3e0';
    B.cyl(cx, cy, R, 0, 6, c1, { inner: [0.84, wt, 1] });
    B.cyl(cx, cy, R * 0.16, 6, 13 + k * 2, c1, { rim: false });
    B.cyl(cx, cy, R * 0.4, 13 + k * 2, 15.5 + k * 2, c1, { inner: [0.76, wt, 0.5] });
    B.cyl(cx, cy, R * 0.1, 15.5 + k * 2, 19 + k * 2, c1, { rim: false });
    B.fn(cx - R, cy - R, cx + R, cy + R, 6.5, 30 + k * 2, function (g, T) {
      var p = T(cx, cy, 19 + k * 2), b = T(cx, cy, 6), i, t, x, y, rx = R * 22.6 * 0.6, ry = R * 11.3 * 0.6;
      g.fillStyle = '#e8fbff';
      for (i = 0; i < 4; i++) g.fillRect(Math.round(p[0]) - 1 + (i % 2), Math.round(p[1]) - 2 - i * 2, 1, 2);
      for (i = -1; i <= 1; i += 2) for (t = 0; t <= 1.001; t += 0.09) {              // 兩道往外落下的水
        x = p[0] + i * t * rx * 0.9; y = p[1] - 6 + t * t * (b[1] - p[1] + 6);
        g.fillStyle = t < 0.5 ? '#e8fbff' : '#bfeef8'; g.fillRect(Math.round(x), Math.round(y), 1, 2);
      }
      g.fillStyle = '#ffffff';
      for (i = 0; i < 7; i++) g.fillRect(Math.round(b[0] + (hash2(i, 3) - 0.5) * rx * 2.2), Math.round(b[1] + (hash2(i, 8) - 0.5) * ry * 2), 2, 1);
    });
    if (P.on) { B.glow(cx, cy, 12, 16, COOL); B.pool(cx, cy, k * 1.2, COOL); }
    B.shadow = 'round'; B.shr = R;
  };
  RC.mailbox = function (B, P) {
    var c1 = colorOf(P.tone, '#3d9a66'), c2 = colorOf(P.tint, '#f4efe6');
    B.mid(1, 1);
    B.post(0.5, 0.5, 0, 9, IRON, 3);
    var b = B.box(0.26, 0.3, 0.74, 0.7, 9, 23, c1);
    b.face('f', 0.15, 0.85, 9.5, 10.8, '#2b2c3c').face('f', 0.2, 0.8, 3, 7.5, c2).face('f', 0.3, 0.7, 4.5, 5.2, ramp(c1).d).face('r', 0.2, 0.8, 3, 7.5, c2);
    B.box(0.22, 0.26, 0.78, 0.74, 23, 25, ramp(c1).l);
    B.shadow = 'round'; B.shr = 0.22;
  };
  RC.bin = function (B, P) {
    var c1 = colorOf(P.tone, '#7a90a4'), c2 = colorOf(P.tint, '#4f5d6e');
    B.mid(1, 1);
    B.cyl(0.5, 0.5, 0.2, 0, 12, c1, { rim: false });
    B.cyl(0.5, 0.5, 0.215, 7, 8.5, ramp(c1).h, { rim: false, top: ramp(c1).h });
    B.cyl(0.5, 0.5, 0.235, 12, 14, c2);
    B.cyl(0.5, 0.5, 0.06, 14, 15.5, c2, { rim: false });
    B.shadow = 'round'; B.shr = 0.22;
  };
  function crateBox(B, u0, v0, u1, v1, z0, z1, c1) {
    var b = B.box(u0, v0, u1, v1, z0, z1, c1), fs = ['f', 'r', 'b', 'l'], k, h = z1 - z0, d = ramp(c1).d, l = ramp(c1).l;
    for (k = 0; k < 4; k++) b.face(fs[k], 0, 1, 0, 1.6, l).face(fs[k], 0, 1, h - 1.6, h, l).face(fs[k], 0, 0.12, 0, h, l).face(fs[k], 0.88, 1, 0, h, l).line(fs[k], 0.12, 1.6, 0.88, h - 1.6, d);
    b.top(0.3, 0, 0.34, 1, l).top(0.64, 0, 0.68, 1, l);
    return b;
  }
  RC.crate = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#c9965f');
    B.mid(W >= 2 ? 2 : 1, 1, W >= 2 ? [0.04, 0.04, 1.92, 0.96] : null);
    crateBox(B, 0.08, 0.08, Math.min(W, 1) - 0.08, Math.min(D, 1) - 0.08, 0, 13, c1);
    if (W >= 2) { crateBox(B, 1.1, 0.14, 1.86, 0.9, 0, 11, mix(c1, '#8a5a3c', 0.25)); crateBox(B, 0.5, 0.2, 1.2, 0.8, 13, 22, mix(c1, '#fff3d8', 0.15)); }
    else B.box(0.3, 0.3, 0.64, 0.62, 13, 17, colorOf(P.tint, '#6f9fd8'), { rim: false });
  };
  RC.rug = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#d9788a'), c2 = colorOf(P.tint, CREAM), i;
    B.flat(0.06, 0.06, W - 0.06, D - 0.06, 0, c2);
    B.flat(0.16, 0.16, W - 0.16, D - 0.16, 0, c1);
    B.flat(0.26, 0.26, W - 0.26, D - 0.26, 0, mix(c1, '#ffffff', 0.18));
    B.flat(0.32, 0.32, W - 0.32, D - 0.32, 0, c1);
    B.fn(0, 0, W, D, 0, 0.2, function (g, T) {
      var p = T(W * 0.5, D * 0.5, 0), a = T(W * 0.5, 0.42, 0), b = T(W - 0.42, D * 0.5, 0), c = T(W * 0.5, D - 0.42, 0), d = T(0.42, D * 0.5, 0);
      fillPoly(g, [a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]], c2);
      a = T(W * 0.5, 0.56, 0); b = T(W - 0.56, D * 0.5, 0); c = T(W * 0.5, D - 0.56, 0); d = T(0.56, D * 0.5, 0);
      if (W + D > 2) fillPoly(g, [a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]], mix(c1, '#3b2a60', 0.15));
      g.fillStyle = c2; g.fillRect(Math.round(p[0]) - 1, Math.round(p[1]) - 1, 2, 2);
    });
    for (i = 0; i < W * 4; i++) { B.flat(0.1 + i * (W - 0.2) / (W * 4), 0, 0.1 + (i + 0.5) * (W - 0.2) / (W * 4), 0.06, 0, c2); B.flat(0.1 + i * (W - 0.2) / (W * 4), D - 0.06, 0.1 + (i + 0.5) * (W - 0.2) / (W * 4), D, 0, c2); }
    B.shadow = 'none'; B.outline = false;
  };
  function mirrorFace(b, f, h) {
    b.face(f, 0.12, 0.88, 2, h - 2, '#cfeaf4').face(f, 0.12, 0.88, 2, h * 0.36, '#b4d8e8');
    b.line(f, 0.22, h * 0.5, 0.5, h - 4, '#ffffff').line(f, 0.3, h * 0.42, 0.62, h - 5, '#ffffff').line(f, 0.6, 5, 0.74, h * 0.34, '#e8f8ff');
  }
  RC.mirror = function (B, P) {
    var W = B.W, c1 = colorOf(P.tone, GOLD), b;
    if (P.mount) { b = B.box(0.18, 0, W - 0.18, 0.05, 13, 42, c1); mirrorFace(b, 'f', 29); B.shadow = 'none'; return; }
    B.mid(W, 1);
    B.box(0.2, 0.4, 0.3, 0.72, 0, 2, c1, { rim: false }); B.box(W - 0.3, 0.4, W - 0.2, 0.72, 0, 2, c1, { rim: false });
    b = B.box(0.18, 0.46, W - 0.18, 0.54, 2, 34, c1); mirrorFace(b, 'f', 32); b.face('b', 0.14, 0.86, 2, 30, ramp(c1).d);
    B.shadow = 'round'; B.shr = 0.26;
  };
  RC.wardrobe = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#b98152'), c2 = colorOf(P.tint, GOLD), i, n = Math.max(2, Math.round(W * 2)), b = B.box(0.02, 0.04, W - 0.02, D * 0.74, 0, 32, c1);
    b.face('f', 0, 1, 0, 2, ramp(c1).d).face('f', 0.04, 0.96, 3, 8, ramp(c1).h).dot('f', 0.5, 6.5, c2, 3, 1);
    for (i = 0; i < n; i++) { b.face('f', (i + 0.08) / n, (i + 0.92) / n, 9.5, 30.5, ramp(c1).h).face('f', (i + 0.2) / n, (i + 0.8) / n, 12, 28, mix(c1, '#fff3d8', 0.42)); b.dot('f', i % 2 ? (i + 0.2) / n : (i + 0.8) / n, 20.5, c2, 1, 3); }
    b.face('r', 0.12, 0.88, 3, 29, ramp(c1).h).face('l', 0.12, 0.88, 3, 29, ramp(c1).h);
    B.box(0, 0.02, W, D * 0.76, 32, 34, ramp(c1).l);
  };
  RC.toy = function (B, P) {
    var c1 = colorOf(P.tone, '#c9965f'), c2 = colorOf(P.tint, '#f6dfc0');
    B.mid(1, 1);
    B.box(0.1, 0.62, 0.3, 0.82, 0, 3.5, '#6f9fd8', { rim: false }); B.box(0.68, 0.16, 0.88, 0.36, 0, 3.5, '#f0c75e', { rim: false }); B.box(0.72, 0.2, 0.9, 0.38, 3.5, 6.5, RED, { rim: false });
    B.ball(0.5, 0.5, 5.5, 5.4, 5, c1); B.ball(0.36, 0.64, 2.4, 2.4, 2, c1, { flatShade: 1 }); B.ball(0.64, 0.64, 2.4, 2.4, 2, c1, { flatShade: 1 });
    B.ball(0.5, 0.52, 13.5, 4.8, 4.4, c1);
    B.fn(0.3, 0.3, 0.7, 0.7, 10, 20, function (g, T) {
      var p = T(0.5, 0.52, 13.5), x = Math.round(p[0]), y = Math.round(p[1]), r = ramp(c1);
      fillEllipse(g, x - 4, y - 4, 2, 2, r.m); fillEllipse(g, x + 4, y - 4, 2, 2, r.l); g.fillStyle = c2; g.fillRect(x - 4, y - 4, 1, 1); g.fillRect(x + 3, y - 4, 1, 1);
      fillEllipse(g, x, y + 1.5, 2.4, 1.8, c2); g.fillStyle = '#3d2a22'; g.fillRect(x - 3, y - 1, 1, 1); g.fillRect(x + 2, y - 1, 1, 1); g.fillRect(x - 1, y + 1, 2, 1);
      g.fillStyle = RED; g.fillRect(x - 2, y + 4, 4, 1);
    }).pad = 2;
    B.shadow = 'round'; B.shr = 0.3;
  };
  RC.pet = function (B, P) {
    var c1 = colorOf(P.tone, '#f0b36a'), c2 = colorOf(P.tint, '#e58a9c');
    B.mid(1, 1);
    B.cyl(0.5, 0.52, 0.36, 0, 3.5, c2, { inner: [0.74, '#fbf4e4', 0.5] });
    B.cyl(0.84, 0.2, 0.09, 0, 2, '#6f9fd8', { top: '#96663f', rim: false });
    B.ball(0.52, 0.5, 6, 6.4, 4.2, c1);
    B.ball(0.36, 0.62, 8, 3.6, 3.2, c1);
    B.fn(0.2, 0.3, 0.8, 0.8, 3, 14, function (g, T) {
      var p = T(0.36, 0.62, 8), x = Math.round(p[0]), y = Math.round(p[1]), r = ramp(c1), q = T(0.62, 0.42, 6);
      g.fillStyle = r.m; g.fillRect(x - 3, y - 5, 2, 2); g.fillRect(x + 1, y - 5, 2, 2); g.fillRect(x - 3, y - 6, 1, 1); g.fillRect(x + 2, y - 6, 1, 1);
      g.fillStyle = '#ffd0d8'; g.fillRect(x - 2, y - 4, 1, 1); g.fillRect(x + 1, y - 4, 1, 1);
      g.fillStyle = '#3d2a22'; g.fillRect(x - 2, y, 2, 1); g.fillRect(x + 1, y, 2, 1); g.fillStyle = '#ff9aa8'; g.fillRect(x, y + 1, 1, 1);
      g.fillStyle = r.l; g.fillRect(Math.round(q[0]) - 1, Math.round(q[1]) - 3, 3, 1); g.fillRect(Math.round(q[0]) + 2, Math.round(q[1]) - 2, 3, 1); g.fillRect(Math.round(q[0]) + 4, Math.round(q[1]) - 1, 2, 1);
      g.fillStyle = r.m; g.fillRect(Math.round(q[0]) + 5, Math.round(q[1]), 2, 3); g.fillRect(Math.round(q[0]) + 4, Math.round(q[1]) + 3, 2, 1);
    }).pad = 3;
    B.shadow = 'round'; B.shr = 0.36;
  };
  RC.book = function (B, P) {
    var c1 = colorOf(P.tone, '#c08a58'), c2 = colorOf(P.tint, RED);
    B.mid(1, 1);
    B.post(0.2, 0.2, 0, 7, c1); B.post(0.8, 0.2, 0, 7, c1); B.post(0.2, 0.8, 0, 7, c1); B.post(0.8, 0.8, 0, 7, c1);
    B.box(0.12, 0.12, 0.88, 0.88, 7, 9, c1);
    B.box(0.2, 0.2, 0.62, 0.52, 9, 11, c2, { rim: false }).face('f', 0.05, 0.95, 0.5, 1.5, '#fbf8f0');
    B.box(0.24, 0.22, 0.64, 0.54, 11, 13, '#6f9fd8', { rim: false }).face('f', 0.05, 0.95, 0.5, 1.5, '#fbf8f0');
    B.box(0.22, 0.2, 0.58, 0.5, 13, 15, '#f0c75e', { rim: false }).face('f', 0.05, 0.95, 0.5, 1.5, '#fbf8f0');
    B.box(0.4, 0.56, 0.84, 0.84, 9, 10, '#fbf8f0', { rim: false }).top(0.48, 0, 0.52, 1, '#c5cfd8').top(0.1, 0.25, 0.4, 0.32, '#9aa1b0').top(0.1, 0.55, 0.4, 0.62, '#9aa1b0').top(0.6, 0.25, 0.9, 0.32, '#9aa1b0').top(0.6, 0.55, 0.9, 0.62, '#9aa1b0');
    B.shadow = 'round'; B.shr = 0.34;
  };
  RC.misc = function (B, P) {
    var W = B.W, D = B.D, c1 = colorOf(P.tone, '#a99be0'), c2 = colorOf(P.tint, '#fbf4e4');
    B.box(0.16, 0.16, W - 0.16, D - 0.16, 0, 2, ramp(c2).l, { rim: false });
    B.box(0.22, 0.22, W - 0.22, D - 0.22, 2, 9, c2).face('f', 0.2, 0.8, 2, 5, ramp(c2).l).face('r', 0.2, 0.8, 2, 5, ramp(c2).l);
    B.box(0.16, 0.16, W - 0.16, D - 0.16, 9, 11, c1);
    B.badge = true;
  };

  // ---------- 人物（紙娃娃）----------
  // 本體的膚色、髮色、服裝表（跟 NeonCity.dc.html 的 SKIN / HAIRC / OUTFIT 同順序），snap.av 的數字直接對得上
  var AV_SKIN = ['#FCE6D6', '#F6D4BC', '#EBC2A0', '#D8A680', '#B8825C', '#8E5C3E'];
  var AV_HAIR = ['#2a2430', '#5a3a2a', '#c0935f', '#e6e0ee', '#7A4FD8', '#E8509E', '#2EB8D8', '#C8463E'];
  var AV_TOP = [['#2a3350', '#41E8FF'], ['#4a4a6a', '#FF9CCB'], ['#2a3142', '#E8ECF4'], ['#2c4272', '#FFD86B'], ['#EDE8E0', '#FF5F6D'], ['#C9A88A', '#FFF4E4'], ['#E6ECF4', '#5E9C8C']];
  var AV_BOT = ['#3a4060', '#5a6788', '#2a3142', '#3a4a78', '#4a5670', '#7a6a5c', '#5a6a7c'];
  var AV_LONG = { 1: 'long', 19: 'long', 20: 'pony', 2: 'mid', 4: 'mid', 13: 'mid', 14: 'mid', 18: 'mid', 5: 'mid', 3: 'pony', 16: 'bun', 10: 'buzz' };
  var NPC_TOPS = ['#e58a9c', '#6f9fd8', '#6dbb7a', '#f0c75e', '#a487e0', '#ee9a4d', '#58b8b0', '#f4efe6', '#d9584f', '#7c8296'];
  var NPC_BOTS = ['#4a5670', '#3a4060', '#7a6a5c', '#5a6a7c', '#8a5a3c', '#3d3a4c'];
  var STYLES = ['short', 'mid', 'long', 'pony', 'bun', 'short'];
  function pickCol(v, table, def) {
    if (typeof v === 'number' && table) return table[Math.abs(v | 0) % table.length];
    return colorOf(v, def);
  }
  // 把各種寫法的外觀（本體的 av、NPC 的 look、什麼都沒有）整理成畫得出來的一組顏色；seed 讓沒指定的部分每個人固定不一樣
  function mkLook(src, seed, gear) {
    var h = hashStr(seed == null ? 'me' : seed), L = {}, av = null, lk = src && typeof src === 'object' ? src : {}, i, g, s;
    if (typeof lk.hc === 'number' || typeof lk.outfit === 'number' || typeof lk.hb === 'number') av = lk;
    L.skin = av ? AV_SKIN[clamp(av.skin | 0, 0, 5)] : pickCol(lk.skin, AV_SKIN, AV_SKIN[h % 5]);
    L.hair = av ? AV_HAIR[clamp(av.hc | 0, 0, 7)] : pickCol(lk.hair, AV_HAIR, AV_HAIR[(h >>> 3) % 3]);
    L.top = av ? AV_TOP[clamp(av.outfit | 0, 0, 6)][0] : pickCol(lk.top != null ? lk.top : lk.tone, null, NPC_TOPS[(h >>> 6) % NPC_TOPS.length]);
    L.trim = av ? AV_TOP[clamp(av.outfit | 0, 0, 6)][1] : colorOf(lk.trim != null ? lk.trim : (lk.top != null ? lk.tone : null), mix(L.top, '#ffffff', 0.45));
    L.bot = av ? AV_BOT[clamp(av.outfit | 0, 0, 6)] : colorOf(lk.bottom != null ? lk.bottom : lk.bot, NPC_BOTS[(h >>> 10) % NPC_BOTS.length]);
    L.style = av ? (AV_LONG[av.hb | 0] || 'short') : (STYLES.indexOf(lk.style) >= 0 || lk.style === 'buzz' ? lk.style : lk.style === 'bob' ? 'mid' : STYLES[(h >>> 13) % STYLES.length]);
    L.skirt = av ? false : (lk.skirt != null ? !!lk.skirt : ((h >>> 17) % 4 === 0));
    L.shoe = colorOf(lk.shoe, '#3d3a4c');
    L.hat = (av && av.acc === 6) ? L.trim : null; L.bag = null; L.umb = null; L.inst = null; L.glass = !!(av && (av.acc === 1 || av.acc === 2));
    g = Array.isArray(gear) ? gear : [];
    for (i = 0; i < g.length; i++) {
      s = g[i] && typeof g[i] === 'object' ? String(g[i].k || g[i].id || g[i].n || '') : String(g[i]);
      var gc = g[i] && typeof g[i] === 'object' && g[i].c ? colorOf(g[i].c, null) : null;
      if (/bag|pack|包/.test(s)) L.bag = gc || '#c9794f';
      else if (/hat|cap|帽/.test(s)) L.hat = gc || '#d9584f';
      else if (/umb|傘/.test(s)) L.umb = gc || '#6f9fd8';
      else if (/inst|guitar|吉他|樂器|琴/.test(s)) L.inst = gc || '#c9824a';
      else if (/glass|眼鏡/.test(s)) L.glass = true;
    }
    L.key = [L.skin, L.hair, L.top, L.trim, L.bot, L.style, L.skirt ? 1 : 0, L.shoe, L.hat || '', L.bag || '', L.umb || '', L.inst || '', L.glass ? 1 : 0].join(',');
    return L;
  }
  var CHW = 30, CHH = 44, CHX = 15, CHY = 39;        // 人物圖的大小和腳底中心的位置
  // d：0 正面（朝畫面下）、1 右前、2 右側、3 右後、4 背面；左邊三個方向用鏡像。pose：idle walk sit；f：第幾格
  function drawChar(g, L, d, pose, f) {
    var ox = CHX, oy = CHY, walk = pose === 'walk', sit = pose === 'sit', back = d >= 3, side = d === 2;
    function R(x, y, w, h, c) { g.fillStyle = c; g.fillRect(ox + x, oy + y, w, h); }
    var sk = L.skin, skd = mix(sk, '#b0503a', 0.28), hr = L.hair, hrl = mix(hr, '#ffffff', 0.28), hrd = mix(hr, '#1d1330', 0.3), tp = L.top, tpd = mix(tp, '#2c1d4c', 0.26), tpl = mix(tp, '#fff3d8', 0.25),
      bt = L.bot, btd = mix(bt, '#1d1330', 0.3), btl = mix(bt, '#ffffff', 0.18), sh = L.shoe, eye = '#3a2a3c', GLF = '#2b2c3c', gl = mix(sk, '#eaf6ff', 0.62);
    var bob = walk ? [0, -1, 0, 0, -1, 0][f] : (pose === 'idle' && f === 1 ? 1 : 0);
    var la = 0, lb = 0, xa = 0, xb = 0, hy = bob, i;
    if (walk) { la = [0, 1, 1, 0, 0, 0][f]; lb = [0, 0, 0, 0, 1, 1][f]; if (side) { xa = [-2, -1, 1, 2, 1, -1][f]; xb = -xa; } else if (d === 1 || d === 3) { xa = la; xb = lb; } }
    // —— 背在後面的東西（正面看時先畫，才會被身體擋住）——
    var ins = L.inst, insD = ins ? mix(ins, '#2a1a12', 0.55) : '', insL = ins ? mix(ins, '#ffffff', 0.3) : '';
    if (ins && !back) {
      if (side) { R(-5, -28 + hy, 2, 9, insD); R(-6, -31 + hy, 4, 3, insD); R(-6, -30 + hy, 1, 1, '#f4efe6'); R(-7, -19 + hy, 5, 10, ins); R(-7, -19 + hy, 1, 10, insL); R(-6, -15 + hy, 2, 2, insD); }
      else { R(6, -22 + hy, 2, 6, insD); R(7, -27 + hy, 2, 6, insD); R(7, -30 + hy, 3, 3, insD); R(10, -29 + hy, 1, 1, '#f4efe6'); R(-8, -13 + hy, 4, 7, ins); R(-8, -13 + hy, 1, 7, insL); R(-7, -7 + hy, 3, 1, insD); }
    }
    if (L.bag && side) { R(-5, -14 + hy, 3, 7, L.bag); R(-5, -14 + hy, 3, 1, mix(L.bag, '#ffffff', 0.3)); }
    // —— 長頭髮垂在背後 ——
    if (!back && (L.style === 'long' || L.style === 'mid')) R(side ? -5 : -5, -17 + hy, side ? 4 : 11, L.style === 'long' ? 6 : 3, hrd);
    if (!back && L.style === 'pony' && side) { R(-7, -22 + hy, 2, 6, hr); R(-8, -20 + hy, 1, 3, hrd); }
    // —— 腿 ——
    if (sit) {
      if (!back) {
        if (side) { R(-1, -8, 6, 3, bt); R(-1, -8, 6, 1, btl); R(3, -5, 2, 3, btd); R(3, -2, 3, 2, sh); }
        else { R(-3, -8, 3, 2, btl); R(1, -8, 3, 2, btl); R(-3, -6, 3, 3, bt); R(1, -6, 3, 3, bt); R(-3 + (d === 1 ? 1 : 0), -3, 3, 2, sh); R(1 + (d === 1 ? 1 : 0), -3, 3, 2, sh); }
      }
    } else if (side) {
      R(-1 + xb, -8, 3, 6 - lb, btd); R(-1 + xb, -2 - lb, 4, 2, sh);
      R(-1 + xa, -8, 3, 6 - la, bt); R(-1 + xa, -2 - la, 4, 2, sh);
    } else {
      R(-3 + xa, -8, 3, 6 - la, bt); R(1 + xb, -8, 3, 6 - lb, bt); R(-1, -8, 2, 2, bt);
      R(-1 + xa, -8 + 1, 1, 5 - la, btd); R(3 + xb, -8 + 1, 1, 5 - lb, btd);
      R(-3 + xa, -2 - la, 3, 2, sh); R(1 + xb, -2 - lb, 3, 2, sh);
      if (L.skirt && !back) { R(-4, -9, 9, 4, bt); R(-4, -6, 9, 1, btd); R(-3 + xa, -5, 3, 3 - la, sk); R(1 + xb, -5, 3, 3 - lb, sk); }
      else if (L.skirt) { R(-4, -9, 9, 4, bt); R(-4, -6, 9, 1, btd); R(-3 + xa, -5, 3, 3 - la, skd); R(1 + xb, -5, 3, 3 - lb, skd); }
    }
    // —— 身體和手 ——
    var ty = -15 + hy, th = 7 - (hy > 0 ? 1 : 0);
    if (side) {
      R(-2, ty, 5, th, tp); R(-2, ty, 1, th, tpd); R(-2, ty + th - 1, 5, 1, tpd);
      var ax = walk ? -Math.round(xa / 2) : (sit ? 1 : 0);
      R(-1 + ax, ty + 1, 2, 5, tpd); R(-1 + ax, ty + 6, 2, 1, sk);
      if (!back) R(2, ty, 1, 1, sk);
    } else {
      R(-3, ty, 7, th, tp); R(3, ty, 1, th, tpd); R(-3, ty + th - 1, 7, 1, tpd); R(-3, ty, 1, th - 1, tpl);
      if (!back) { R(d === 1 ? 0 : -1, ty, d === 1 ? 2 : 3, 1, sk); R(d === 1 ? 1 : 0, ty + 1, 1, 1, L.trim); R(d === 1 ? 1 : 0, ty + 3, 1, 1, L.trim); }
      R(-5, ty + 1, 2, 5 - (walk ? lb : 0), tp); R(-5, ty + 6 - (walk ? lb : 0), 2, 1, sk);
      R(4, ty + 1, 2, 5 - (walk ? la : 0), tpd); R(4, ty + 6 - (walk ? la : 0), 2, 1, skd);
      if (L.bag && !back) { R(-3, ty, 1, 6, L.bag); R(3, ty, 1, 6, mix(L.bag, '#000000', 0.2)); }
      if (L.bag && back) { R(-3, ty + 1, 7, 6, L.bag); R(-3, ty + 1, 7, 1, mix(L.bag, '#ffffff', 0.3)); R(-1, ty + 4, 3, 2, mix(L.bag, '#000000', 0.2)); R(3, ty + 1, 1, 6, mix(L.bag, '#000000', 0.2)); }
      if (ins && !back) { R(-3, ty + 4, 2, 1, insD); R(-1, ty + 3, 2, 1, insD); R(1, ty + 2, 2, 1, insD); R(3, ty + 1, 1, 1, insD); }       // 胸前的背帶
      if (ins && back) { R(-3, ty - 2, 7, 4, ins); R(-4, ty + 2, 9, 6, ins); R(-3, ty + 8, 7, 1, ins); R(-4, ty + 2, 1, 6, insL); R(-3, ty - 2, 1, 4, insL); R(-1, ty + 2, 3, 2, insD); R(-2, ty + 6, 5, 1, '#f4efe6'); }
    }
    // —— 頭 ——
    var y0 = -25 + hy;
    function headShape(c) { R(-3, y0, 7, 1, c); R(-4, y0 + 1, 9, 1, c); R(-5, y0 + 2, 11, 6, c); R(-4, y0 + 8, 9, 1, c); R(-3, y0 + 9, 7, 1, c); }
    if (d === 4) {
      headShape(hr); R(-2, y0 + 9, 5, 1, sk); R(-3, y0 + 1, 3, 1, hrl); R(3, y0 + 3, 2, 5, hrd);
    } else if (d === 3) {
      headShape(hr); R(4, y0 + 5, 2, 2, sk); R(5, y0 + 7, 1, 1, sk); R(0, y0 + 9, 3, 1, sk); R(-3, y0 + 1, 3, 1, hrl); R(-5, y0 + 4, 1, 4, hrd);
    } else if (d === 2) {
      headShape(sk); R(-3, y0, 7, 1, hr); R(-4, y0 + 1, 9, 1, hr); R(-5, y0 + 2, 11, 2, hr); R(-5, y0 + 4, 6, 4, hr); R(-4, y0 + 8, 4, 1, hr);
      R(1, y0 + 4, 3, 1, hr); R(-2, y0 + 1, 3, 1, hrl); R(-5, y0 + 5, 1, 3, hrd);
      R(3, y0 + 5, 1, 2, eye); R(4, y0 + 8, 1, 1, skd); R(1, y0 + 6, 1, 1, skd);
      if (L.glass) { R(2, y0 + 4, 3, 1, GLF); R(2, y0 + 5, 3, 2, gl); R(3, y0 + 5, 1, 2, eye); R(-2, y0 + 5, 4, 1, GLF); }
    } else if (d === 1) {
      headShape(sk); R(-3, y0, 7, 1, hr); R(-4, y0 + 1, 9, 1, hr); R(-5, y0 + 2, 11, 2, hr); R(-5, y0 + 4, 3, 4, hr); R(-4, y0 + 8, 2, 1, hr);
      R(-2, y0 + 4, 3, 1, hr); R(3, y0 + 4, 3, 1, hr); R(-2, y0 + 1, 3, 1, hrl); R(-5, y0 + 5, 1, 3, hrd);
      R(0, y0 + 5, 1, 2, eye); R(4, y0 + 5, 1, 2, eye); R(-1, y0 + 7, 1, 1, mix(sk, '#ff7a8a', 0.4)); R(5, y0 + 7, 1, 1, mix(sk, '#ff7a8a', 0.4)); R(2, y0 + 8, 1, 1, skd);
      if (L.glass) { R(-1, y0 + 5, 3, 2, gl); R(3, y0 + 5, 3, 2, gl); R(0, y0 + 5, 1, 2, eye); R(4, y0 + 5, 1, 2, eye); R(-1, y0 + 4, 3, 1, GLF); R(3, y0 + 4, 3, 1, GLF); R(2, y0 + 5, 1, 1, GLF); R(-2, y0 + 5, 1, 1, GLF); }
    } else {
      headShape(sk); R(-3, y0, 7, 1, hr); R(-4, y0 + 1, 9, 1, hr); R(-5, y0 + 2, 11, 2, hr); R(-5, y0 + 4, 4, 1, hr); R(2, y0 + 4, 4, 1, hr); R(-5, y0 + 5, 1, 2, hr); R(5, y0 + 5, 1, 2, hr);
      R(-2, y0 + 1, 3, 1, hrl);
      R(-3, y0 + 5, 1, 2, eye); R(2, y0 + 5, 1, 2, eye); R(-4, y0 + 7, 1, 1, mix(sk, '#ff7a8a', 0.4)); R(3, y0 + 7, 1, 1, mix(sk, '#ff7a8a', 0.4)); R(-1, y0 + 8, 2, 1, skd);
      if (L.glass) { R(-4, y0 + 5, 3, 2, gl); R(1, y0 + 5, 3, 2, gl); R(-3, y0 + 5, 1, 2, eye); R(2, y0 + 5, 1, 2, eye); R(-4, y0 + 4, 3, 1, GLF); R(1, y0 + 4, 3, 1, GLF); R(-1, y0 + 5, 2, 1, GLF); }
    }
    if (ins && back) { R(0, y0 - 2, 2, 12, insD); R(-1, y0 - 5, 4, 3, insD); R(-1, y0 - 4, 1, 1, '#f4efe6'); R(2, y0 - 3, 1, 1, '#f4efe6'); }
    // —— 髮型 ——
    if (L.style === 'buzz') { if (d < 3) { R(-5, y0 + 3, 11, 1, sk); R(-5, y0 + 2, 1, 1, sk); R(5, y0 + 2, 1, 1, sk); } }
    if (L.style === 'mid' || L.style === 'long') {
      i = L.style === 'long' ? 9 : 5;
      if (d === 0) { R(-5, y0 + 5, 1, i, hr); R(5, y0 + 5, 1, i, hrd); if (L.style === 'long') { R(-5, y0 + 10, 2, 4, hr); R(4, y0 + 10, 2, 4, hrd); } }
      else if (d === 1) { R(-5, y0 + 5, 2, i, hr); }
      else if (d === 2) { R(-5, y0 + 5, 4, i - 1, hr); R(-5, y0 + 5, 1, i - 1, hrd); }
      else { R(-4, y0 + 9, 9, i - 3, hr); R(3, y0 + 9, 2, i - 3, hrd); R(-5, y0 + 6, 1, i - 2, hr); R(5, y0 + 6, 1, i - 2, hrd); }
    }
    if (L.style === 'pony') { if (d === 4) { R(-1, y0 + 7, 3, 7, hr); R(1, y0 + 8, 1, 6, hrd); R(-1, y0 + 6, 3, 1, L.trim); } else if (d === 3) { R(-4, y0 + 6, 3, 7, hr); R(-4, y0 + 6, 1, 7, hrd); } else if (d === 1) { R(-6, y0 + 4, 2, 6, hr); } else if (d === 0) { R(4, y0 - 1, 2, 2, hr); } }
    if (L.style === 'bun') { if (d === 2) { R(-5, y0 - 2, 4, 3, hr); R(-5, y0 - 2, 1, 3, hrd); } else { R(-2, y0 - 3, 5, 3, hr); R(-1, y0 - 3, 2, 1, hrl); R(2, y0 - 2, 1, 2, hrd); } }
    // —— 帽子、雨傘 ——
    if (L.hat) {
      var hd = mix(L.hat, '#1d1330', 0.28);
      R(-3, y0 - 1, 7, 1, L.hat); R(-4, y0, 9, 1, L.hat); R(-5, y0 + 1, 11, 2, L.hat); R(-3, y0, 3, 1, mix(L.hat, '#ffffff', 0.35));
      if (d === 0) R(-5, y0 + 3, 11, 1, hd); else if (d === 1) R(-2, y0 + 3, 9, 1, hd); else if (d === 2) R(0, y0 + 3, 8, 1, hd); else R(-5, y0 + 3, 11, 1, L.hat);
    }
    if (L.umb) {
      var ud = mix(L.umb, '#1d1330', 0.25), ul = mix(L.umb, '#ffffff', 0.3), ux = side ? 2 : 4;
      R(ux, y0 - 4, 1, 16, '#5c6274');
      R(ux - 3, y0 - 9, 7, 1, L.umb); R(ux - 6, y0 - 8, 13, 1, L.umb); R(ux - 8, y0 - 7, 17, 1, L.umb); R(ux - 9, y0 - 6, 19, 2, L.umb);
      R(ux - 6, y0 - 8, 4, 1, ul); R(ux - 8, y0 - 7, 3, 1, ul); R(ux + 4, y0 - 6, 6, 2, ud); R(ux, y0 - 10, 1, 1, '#5c6274');
      for (i = 0; i < 5; i++) R(ux - 9 + i * 4, y0 - 4, 3, 1, i > 2 ? ud : L.umb);
    }
  }
  // 躺著：只看得到頭和一小截被子（或身體）
  function drawLie(g, L, cover) {
    var ox = CHX, oy = CHY - 6, sk = L.skin, hr = L.hair, c = cover || L.top;
    function R(x, y, w, h, col) { g.fillStyle = col; g.fillRect(ox + x, oy + y, w, h); }
    R(-4, -2, 12, 5, c); R(-4, -2, 12, 1, mix(c, '#ffffff', 0.35)); R(5, 0, 3, 3, mix(c, '#2c1d4c', 0.22));
    R(-3, -11, 7, 1, hr); R(-4, -10, 9, 1, hr); R(-5, -9, 11, 2, hr); R(-5, -7, 11, 4, sk); R(-4, -3, 9, 1, sk); R(-5, -7, 4, 1, hr); R(2, -7, 4, 1, hr); R(-5, -6, 1, 2, hr); R(5, -6, 1, 2, hr);
    R(-3, -5, 2, 1, '#3a2a3c'); R(2, -5, 2, 1, '#3a2a3c'); R(-4, -4, 1, 1, mix(sk, '#ff7a8a', 0.4)); R(4, -4, 1, 1, mix(sk, '#ff7a8a', 0.4));
  }
  var CHS = {}, CHSN = 0;
  // 人物的一格圖（有快取）：回傳 { c, mask, top }；flip＝左右鏡像
  function charSprite(L, d, pose, f, flip, cover) {
    var key = L.key + '|' + d + '|' + pose + '|' + f + '|' + (flip ? 1 : 0) + '|' + (cover || ''), e = CHS[key], c, g, ol, t;
    if (e) return e;
    if (CHSN > 900) { CHS = {}; CHSN = 0; }
    c = mkCanvas(CHW, CHH); g = c.getContext('2d');
    if (flip) { g.translate(CHW, 0); g.scale(-1, 1); }
    if (pose === 'lie') drawLie(g, L, cover); else drawChar(g, L, d, pose, f);
    g.setTransform(1, 0, 0, 1, 0, 0);
    ol = outlinePass(c, true);
    e = CHS[key] = { c: c, mask: ol.mask, top: ol.top - CHY, w: CHW, h: CHH, halo: null }; CHSN++;
    return e;
  }
  var EMO = { read: '📖', work: '💼', eat: '🍴', drink: '☕', talk: '💬', chat: '💬', sleep: '💤', rest: '💤', shop: '🛍️', music: '🎵', play: '🎮', phone: '📱', clean: '🧹', cook: '🍳', study: '✏️',
    photo: '📷', paint: '🎨', sing: '🎤', dance: '🎶', wait: '⏳', think: '💭', happy: '😊' };
  var EMO_CJK = [['看書', '📖'], ['閱讀', '📖'], ['讀', '📖'], ['工作', '💼'], ['上班', '💼'], ['值班', '💼'], ['用餐', '🍴'], ['吃', '🍴'], ['咖啡', '☕'], ['喝', '☕'], ['聊', '💬'], ['說話', '💬'],
    ['睡', '💤'], ['休息', '💤'], ['買', '🛍️'], ['逛', '🛍️'], ['購物', '🛍️'], ['唱', '🎤'], ['音樂', '🎵'], ['聽', '🎵'], ['玩', '🎮'], ['手機', '📱'], ['打掃', '🧹'], ['清潔', '🧹'], ['煮', '🍳'], ['料理', '🍳'],
    ['作業', '✏️'], ['上課', '✏️'], ['寫', '✏️'], ['拍', '📷'], ['畫', '🎨'], ['跳舞', '🎶'], ['練', '🎶'], ['排隊', '⏳'], ['等', '⏳'], ['想', '💭']];
  var SIT_DOING = /read|eat|drink|study|work|rest|sit|看書|閱讀|讀|用餐|吃|喝|作業|寫|休息|坐/;
  function emoteOf(doing) {
    if (!doing) return '';
    var s = String(doing), i;
    if (EMO.hasOwnProperty(s)) return EMO[s];
    for (i = 0; i < EMO_CJK.length; i++) if (s.indexOf(EMO_CJK[i][0]) >= 0) return EMO_CJK[i][1];
    if (s.length <= 4 && !/[a-zA-Z0-9一-鿿]/.test(s)) return s;       // 本身就是表情符號
    return '';
  }
  R.mkLook = mkLook; R.emoteOf = emoteOf;

  // ---------- 地板、牆、背景 ----------
  function pk(c) { var a = rgb(c); return (0xff000000 | (a[2] << 16) | (a[1] << 8) | a[0]) >>> 0; }
  function pkMix(c, r, g, b, t) {            // 已經打包的顏色往 (r, g, b) 靠近 t（0–256）
    var cr = c & 255, cg = (c >>> 8) & 255, cb = (c >>> 16) & 255;
    return (0xff000000 | ((cb + (((b - cb) * t) >> 8)) << 16) | ((cg + (((g - cg) * t) >> 8)) << 8) | (cr + (((r - cr) * t) >> 8))) >>> 0;
  }
  var FLOOR_BASE = { wood: '#d8a878', tile: '#efe6d6', grass: '#7cc46c', sand: '#ecd9a8', stone: '#c9c4ba', metal: '#aeb8c6', carpet: '#c97b88' };
  // 地板：回傳 f(tx, ty, u, v, U, V) → 打包好的顏色。(u, v) 是這一格裡的位置 0–31，(U, V) 是整個房間連續的座標，花紋才接得起來。
  function floorFn(kind, tone, lt) {
    var base = colorOf(tone, FLOOR_BASE[kind] || FLOOR_BASE.wood), P, a, b, c, d, e, f2;
    if (kind === 'tile') {
      a = pk(base); b = pk(mix(base, '#9fc4c8', 0.32)); c = pk(mix(base, '#7c8a96', 0.4)); d = pk(mix(base, '#ffffff', 0.5)); e = pk(mix(mix(base, '#9fc4c8', 0.32), '#ffffff', 0.4));
      return function (tx, ty, u, v, U, V) {
        var uu = U & 15, vv = V & 15, alt = ((U >> 4) + (V >> 4)) & 1;
        if (uu < 2 || vv < 2) return c;
        if (uu < 4 || vv < 4) return alt ? e : d;
        return alt ? b : a;
      };
    }
    if (kind === 'grass') {
      if (lt.season === 'autumn') base = mix(base, '#c9b85a', 0.45); else if (lt.season === 'winter') base = mix(base, '#cfe2d8', 0.5); else if (lt.season === 'spring') base = mix(base, '#9fdc7c', 0.3);
      P = [pk(base), pk(mix(base, '#fff3a8', 0.14)), pk(mix(base, '#2f6a4a', 0.14))]; a = pk(mix(base, '#2f6a4a', 0.34)); b = pk(mix(base, '#fff7c0', 0.36));
      var fl = lt.season === 'autumn' ? [pk('#e9783f'), pk('#d9a03a')] : lt.season === 'winter' ? [pk('#ffffff'), pk('#eef6fb')] : [pk('#ffffff'), pk('#f7b6cf'), pk('#ffe27a')], snow = lt.wx === 'snow' || lt.season === 'winter', SN = [pk('#f4f9fd'), pk('#d6e4f0')];
      return function (tx, ty, u, v, U, V) {
        var r = hash2(U, V), n = hash2((U + (V >> 1)) >> 4, (V - (U >> 2)) >> 4), fh = hash2(tx * 7 + 1, ty * 13 + 5), fx, fy, m;
        if (fh < (snow ? 0.5 : 0.34)) { fx = 5 + ((hash2(tx, ty + 99) * 22) | 0); fy = 5 + ((hash2(tx + 57, ty) * 22) | 0); m = Math.abs(u - fx) + Math.abs(v - fy); if (m <= 2) return fl[((fh * 97) | 0) % fl.length]; if (m <= 4 && !snow) return a; }
        if (snow) {                                                       // 積雪：一片一片的，草從縫裡露出來
          m = hash2((U + (V >> 1)) >> 3, (V - (U >> 2)) >> 3);
          if (n > 0.52 || m > 0.74) return r < 0.1 ? SN[1] : SN[0];
          if (r > 0.94) return SN[0];
        }
        if (r < 0.045) return a;
        if (r < 0.075) return b;
        return P[n < 0.34 ? 0 : n < 0.67 ? 1 : 2];
      };
    }
    if (kind === 'sand') {
      P = [pk(base), pk(mix(base, '#fff7dc', 0.3)), pk(mix(base, '#b08a5a', 0.16))]; a = pk(mix(base, '#b08a5a', 0.3)); b = pk('#f7b6c0'); c = pk('#ffffff');
      return function (tx, ty, u, v, U, V) {
        var r = hash2(U, V), w = (U + ((V * 3) >> 2) + (((hash2(V >> 5, 3) * 6) | 0))) % 26, sh = hash2(tx * 11 + 3, ty * 5 + 1), m;
        if (sh < 0.1) { m = Math.abs(u - 16) + Math.abs(v - 14); if (m <= 2) return b; if (m <= 3) return c; }
        if (w < 2 && hash2(U >> 5, V >> 4) < 0.7) return P[2];
        if (r < 0.04) return a;
        if (r < 0.1) return P[1];
        return P[0];
      };
    }
    if (kind === 'stone') {
      P = [pk(base), pk(mix(base, '#fff3d8', 0.16)), pk(mix(base, '#6c6a78', 0.12)), pk(mix(base, '#8a7f9a', 0.14))]; a = pk(mix(base, '#4a4658', 0.36)); b = pk(mix(base, '#ffffff', 0.3));
      return function (tx, ty, u, v, U, V) {
        var row = V >> 4, off = (row & 1) * 8, cu = (U + off) & 15, vv = V & 15, t;
        if (vv < 2 || cu < 2) return a;
        if (vv < 3 || cu < 3) return b;
        t = hash2(((U + off) >> 4) * 17 + 3, row * 29);
        if (hash2(U, V) < 0.03) return a;
        return P[t < 0.4 ? 0 : t < 0.62 ? 1 : t < 0.84 ? 2 : 3];
      };
    }
    if (kind === 'metal') {
      a = pk(base); b = pk(mix(base, '#3a4258', 0.4)); c = pk(mix(base, '#ffffff', 0.4)); d = pk(mix(base, '#4a5670', 0.12)); e = pk(mix(base, '#ffffff', 0.7));
      return function (tx, ty, u, v, U, V) {
        if (u < 2 || v < 2) return b;
        if (u < 4 || v < 4) return c;
        if ((u > 5 && u < 9 && v > 5 && v < 9) || (u > 24 && u < 28 && v > 24 && v < 28) || (u > 5 && u < 9 && v > 24 && v < 28) || (u > 24 && u < 28 && v > 5 && v < 9)) return (u + v) & 4 ? e : b;
        if (((u + v) & 7) < 2 && ((u - v) & 15) < 6 && u > 10 && u < 24 && v > 10 && v < 24) return d;
        return a;
      };
    }
    if (kind === 'carpet') {
      a = pk(base); b = pk(mix(base, '#3b2a60', 0.1)); c = pk(mix(base, '#fff3d8', 0.3)); d = pk(mix(base, '#3b2a60', 0.26)); e = pk(mix(base, '#ffe08a', 0.6));
      return function (tx, ty, u, v, U, V) {
        var m = Math.abs(u - 16) + Math.abs(v - 16);
        if (m <= 2) return e;
        if (m >= 9 && m <= 11) return c;
        if (u < 2 || v < 2) return d;
        return ((U >> 1) + (V >> 1)) & 1 ? a : b;
      };
    }
    P = [pk(base), pk(mix(base, '#fff3d8', 0.14)), pk(mix(base, '#8a5a3c', 0.1)), pk(mix(base, '#8a5a3c', 0.2))]; a = pk(mix(base, '#5a3520', 0.4)); b = pk(mix(base, '#6a4028', 0.2));
    return function (tx, ty, u, v, U, V) {                                    // 木地板：一條一條的木板，接縫錯開
      var pr = V >> 3, off = (hash2(pr, 7) * 48) | 0, seg = ((U + off) / 48) | 0, t;
      if ((V & 7) < 2) return a;
      if ((U + off) % 48 < 2) return a;
      if (hash2(U * 13 + (V >> 1), V) < 0.03) return b;
      t = hash2(pr * 31 + seg, 3);
      return P[t < 0.32 ? 0 : t < 0.58 ? 1 : t < 0.82 ? 2 : 3];
    };
  }
  var WALL_BASE = { wood: '#f3dfc4', tile: '#eef3f1', grass: '#f3dfc4', sand: '#f3e6cc', stone: '#ded8cc', metal: '#c8d1dc', carpet: '#ecd9e2' };
  // 牆：回傳 f(side, s, z)（side 0＝左邊那面、1＝右邊那面；s 沿牆的像素、z 高度）→ 顏色
  function wallFn(floor, tone, lt, wins) {
    var base = colorOf(tone, WALL_BASE[floor] || WALL_BASE.wood), sh = ['#ffffff', '#3b2a60'], k, i, C = [[], []];
    var dadoC = floor === 'tile' ? mix(base, '#7cc7c0', 0.25) : floor === 'metal' ? mix(base, '#5a6788', 0.3) : floor === 'stone' ? mix(base, '#8a8478', 0.3) : floor === 'carpet' ? '#8a5a70' : '#c9a27a';
    var skirtC = floor === 'metal' ? '#5a6274' : floor === 'tile' ? '#9aa8ae' : floor === 'stone' ? '#8a8478' : '#7a5238';
    var accent = floor === 'tile' ? '#7cc7c0' : floor === 'metal' ? '#8feaff' : floor === 'carpet' ? '#e0b64a' : '#fbf0dc';
    var G = lt.nq === 2 ? ['#232a58', '#343e7a', '#ffe9a0'] : (lt.wx === 'rain' || lt.wx === 'cloud' || lt.wx === 'fog' || lt.wx === 'snow') ? ['#a8b8c8', '#c4d0dc', '#e6edf3'] : lt.nq === 1 ? ['#f0a27a', '#f7c89a', '#fff0d0'] : ['#86cdf0', '#bfe9f7', '#ffffff'];
    var cur = floor === 'tile' ? '#7cc7c0' : floor === 'metal' ? '#6f9fd8' : floor === 'carpet' ? '#b0485e' : '#e58a9c';
    var cols = [base, mix(base, '#b08a6a', 0.07), dadoC, mix(dadoC, '#3b2a60', 0.16), skirtC, mix(skirtC, '#ffffff', 0.3), mix(base, '#ffffff', 0.4), accent, mix(base, '#3b2a60', 0.1), '#fbf6ea', '#e3dccc', G[0], G[1], G[2], cur, mix(cur, '#3b2a60', 0.2), mix(dadoC, '#fff3d8', 0.25), '#2b2f58'];
    for (k = 0; k < 2; k++) for (i = 0; i < cols.length; i++) C[k].push(pk(k ? mix(cols[i], sh[1], i >= 9 && i <= 13 ? 0.04 : 0.13) : cols[i]));
    var theme = floor === 'tile' ? 1 : floor === 'metal' ? 2 : floor === 'stone' ? 3 : 0;
    return function (side, s, z) {
      var P = C[side], w = wins[side], n = w.length, a, b, wd;
      for (i = 0; i < n; i++) {
        if (s < w[i][0] || s >= w[i][1] || z < 19 || z > 46) continue;
        a = s - w[i][0]; b = z - 20; wd = w[i][1] - w[i][0];
        if (b < 0) return P[10];                                           // 窗台
        if (a < 2 || a >= wd - 2 || b < 2 || b > 24) return P[9];
        if (b > 20 || ((a < 6 || a >= wd - 6) && b > 4)) return (a + (b > 20 ? 0 : 1)) & 1 ? P[14] : P[15];   // 窗簾
        if (a === (wd >> 1) || a === (wd >> 1) - 1 || b === 12) return P[9];
        if (lt.nq === 2) { if (b < 8 && hash2(a >> 1, 5 + i) < 0.5 + b * 0.02) return hash2(a, b * 7 + i) < 0.16 ? P[13] : P[17]; if (hash2(a * 3 + i, b * 5) < 0.035) return P[13]; return b > 12 ? P[11] : P[12]; }
        if (((a + b) % 11) < 2 && b > 5 && a > 7 && a < wd - 7) return P[13];
        return b > 12 ? P[11] : P[12];
      }
      if (z <= 4) return z === 4 ? P[5] : P[4];
      if (z > WALLH - 3) return P[6];
      if (s < 2) return P[8];
      if (theme === 1) { if (z < 24) return ((s & 7) === 0 || (z & 7) === 5) ? P[3] : P[2]; if (z < 27) return P[7]; return P[0]; }
      if (theme === 2) { if ((s & 31) === 0 || z === 27) return P[3]; if ((s & 31) === 1 || z === 28) return P[6]; if (z === 42 || z === 43) return P[7]; if (((s & 31) === 5 || (s & 31) === 27) && (z === 9 || z === 22 || z === 33 || z === 48)) return P[3]; return z < 27 ? P[2] : P[0]; }
      if (theme === 3) { a = ((z >> 3) & 1) * 8; if ((z & 7) === 5 || ((s + a) & 15) === 0) return P[3]; return hash2((s + a) >> 4, z >> 3) < 0.3 ? P[1] : P[0]; }
      if (z < 19) return (s & 15) === 0 ? P[3] : (s & 15) === 1 ? P[16] : P[2];
      if (z < 21) return z === 20 ? P[16] : P[3];
      return ((s >> 2) & 1) ? P[1] : P[0];
    };
  }
  var FRINGE = { wood: ['#7a5a48', '#5c4336'], tile: ['#a9b2b8', '#868f96'], grass: ['#8a6048', '#6a4636'], sand: ['#cdb98a', '#ad9868'], stone: ['#9a958c', '#7a766e'], metal: ['#727c8e', '#565e70'], carpet: ['#6a4a58', '#4f3642'] };
  // 把整個房間的地板和牆畫成一張圖（只在房間、光線、牆邊的家具變了才重畫）
  function buildRoom(room, lt, taken) {
    var w = room.w, h = room.h, wall = room.wall, top = wall ? WALLH + 6 : 4, cw = (w + h) * HW + 12, ch = top + (w + h) * HH + FR + 4, ox = h * HW + 6, oy = top;
    var c = mkCanvas(cw, ch), g = c.getContext('2d'), img = g.createImageData(cw, ch), px = new Uint32Array(img.data.buffer);
    var wins = [[], []], i, x, y, s, k, col, X, Y, U, V, tx, ty, z, e, U2, V2, hit, side;
    if (wall && room.win !== false && room.win !== 0) {
      for (i = 1; i + 1 < w; i += 3) if (!taken[1][i] && !taken[1][i + 1]) wins[1].push([i * 16 + 5, i * 16 + 27]);
      for (i = 1; i + 1 < h; i += 3) if (!taken[0][i] && !taken[0][i + 1]) wins[0].push([i * 16 + 5, i * 16 + 27]);
    }
    var F = floorFn(room.floor, room.floorTone, lt), WF = wall ? wallFn(room.floor, room.wallTone, lt, wins) : null, fr = FRINGE[room.floor] || FRINGE.wood;
    var frL = [pk(fr[0]), pk(mix(fr[0], '#1d1330', 0.25))], frR = [pk(fr[1]), pk(mix(fr[1], '#1d1330', 0.25))], grassTop = pk(mix(FLOOR_BASE.grass, '#2f6a4a', 0.3)), frHi = pk(mix(fr[0], '#ffffff', 0.25));
    var capC = wall ? pk(mix(colorOf(room.wallTone, WALL_BASE[room.floor] || WALL_BASE.wood), '#ffffff', 0.55)) : 0, endL = wall ? pk(mix(colorOf(room.wallTone, WALL_BASE[room.floor] || WALL_BASE.wood), '#3b2a60', 0.2)) : 0, endR = wall ? pk(mix(colorOf(room.wallTone, WALL_BASE[room.floor] || WALL_BASE.wood), '#3b2a60', 0.34)) : 0;
    var patch = wall && lt.wx !== 'rain' && lt.wx !== 'fog' && lt.nq !== 1, pr = lt.nq === 2 ? 170 : 255, pg = lt.nq === 2 ? 190 : 244, pb = lt.nq === 2 ? 255 : 205, pt = lt.nq === 2 ? 34 : 52;
    for (y = 0; y < ch; y++) {
      Y = y - oy;
      for (x = 0; x < cw; x++) {
        X = x - ox; U = X + 2 * Y + 1; V = 2 * Y - X; tx = U >> 5; ty = V >> 5; col = 0;
        if (tx >= 0 && ty >= 0 && tx < w && ty < h) {
          col = F(tx, ty, U & 31, V & 31, U, V);
          if (patch) {
            hit = false;
            for (i = 0; i < wins[1].length && !hit; i++) { s = U - ((V * 5) >> 3); if (V > 5 && V < 60 && s > wins[1][i][0] * 2 + 6 && s < wins[1][i][1] * 2 - 6 && ((s - wins[1][i][0] * 2) % 22 > 2)) hit = true; }
            for (i = 0; i < wins[0].length && !hit; i++) { s = V - ((U * 5) >> 3); if (U > 5 && U < 60 && s > wins[0][i][0] * 2 + 6 && s < wins[0][i][1] * 2 - 6 && ((s - wins[0][i][0] * 2) % 22 > 2)) hit = true; }
            if (hit) col = pkMix(col, pr, pg, pb, pt);
          }
        } else if (wall && X >= 0 && X < w * 16 && Y < ((X + 1) >> 1)) {
          z = ((X + 1) >> 1) - Y; if (z <= WALLH) col = WF(1, X, z); else if (z <= WALLH + 2) col = capC;
        } else if (wall && X < 0 && X >= -h * 16 && Y < ((-X) >> 1)) {
          z = ((-X) >> 1) - Y; if (z <= WALLH) col = WF(0, -X - 1, z); else if (z <= WALLH + 2) col = capC;
        } else if (wall && X >= w * 16 && X < w * 16 + 3) {
          e = X - w * 16; z = w * 8 - ((e + 1) >> 1) - Y; if (z >= 1 && z <= WALLH + 2) col = endR;
        } else if (wall && X < -h * 16 && X >= -h * 16 - 3) {
          e = -h * 16 - 1 - X; z = h * 8 - ((e + 1) >> 1) - Y; if (z >= 1 && z <= WALLH + 2) col = endL;
        }
        if (!col && (ty >= h || tx >= w)) {                                 // 地板前緣的厚度
          for (k = 1; k <= FR; k++) { U2 = (U - 2 * k) >> 5; V2 = (V - 2 * k) >> 5; if (U2 >= 0 && V2 >= 0 && U2 < w && V2 < h) break; }
          if (k <= FR) { side = tx >= w ? frR : frL; col = k === 1 ? (room.floor === 'grass' ? grassTop : frHi) : (room.floor === 'grass' && k === 2 && hash2(X, 3) < 0.6) ? grassTop : k > FR - 2 ? side[1] : side[0]; }
        }
        if (col) px[y * cw + x] = col;
      }
    }
    g.putImageData(img, 0, 0);
    return { c: c, ox: ox, oy: oy, wins: wins };
  }
  // 背景：室內是暗色的底；戶外是天空、遠方的城市和地面
  function buildBackdrop(vw, vh, room, lt) {
    var c = mkCanvas(vw, vh), g = c.getContext('2d'), i, x, y, n = lt.night, bw, bh, hy, k, t, col;
    if (room.wall) {
      g.fillStyle = mix('#1e1a2e', '#0e0c1a', n * 0.6); g.fillRect(0, 0, vw, vh);
      fillEllipse(g, vw / 2, vh * 0.52, vw * 0.62, vh * 0.56, mix('#262138', '#131024', n * 0.6));
      fillEllipse(g, vw / 2, vh * 0.52, vw * 0.44, vh * 0.4, mix('#2e2844', '#181530', n * 0.6));
      return c;
    }
    var grey = lt.wx === 'rain' || lt.wx === 'fog' ? 0.6 : lt.wx === 'cloud' || lt.wx === 'snow' ? 0.4 : 0;
    var top = lt.nq === 2 ? '#121838' : lt.nq === 1 ? '#5a5aa8' : '#6cc0ee', bot = lt.nq === 2 ? '#2c3270' : lt.nq === 1 ? '#f7b68a' : '#d8f2fb', gc = lt.nq === 2 ? '#2a3048' : '#a3adb8';
    top = mix(top, gc, grey); bot = mix(bot, gc, grey * 0.8); hy = Math.round(vh * 0.44);
    for (i = 0; i < 12; i++) { g.fillStyle = mix(top, bot, i / 11); g.fillRect(0, Math.floor(i * hy / 12), vw, Math.ceil(hy / 12) + 1); }
    if (lt.nq === 2 && grey < 0.5) { g.fillStyle = '#ffffff'; for (i = 0; i < 46; i++) g.fillRect((hash2(i, 3) * vw) | 0, (hash2(i, 7) * hy * 0.8) | 0, 1, 1); fillEllipse(g, vw * 0.8, hy * 0.26, 8, 8, '#fff6cf'); fillEllipse(g, vw * 0.8 + 4, hy * 0.26 - 2, 7, 7, mix(top, bot, 0.25)); }
    else if (lt.nq < 2 && grey < 0.3) { fillEllipse(g, vw * 0.8, hy * (lt.nq ? 0.62 : 0.24), 12, 12, lt.nq ? '#ffd9a8' : '#fff9d8'); fillEllipse(g, vw * 0.8, hy * (lt.nq ? 0.62 : 0.24), 8, 8, lt.nq ? '#fff0c8' : '#ffffff'); }
    k = grey > 0.3 ? 7 : 4; col = mix('#ffffff', gc, lt.nq === 2 ? 0.7 : grey * 0.5);
    for (i = 0; i < k; i++) { x = hash2(i, 31) * vw; y = 8 + hash2(i, 37) * hy * 0.5; t = 10 + hash2(i, 41) * 14; fillEllipse(g, x, y, t, 4, col); fillEllipse(g, x - t * 0.4, y - 3, t * 0.5, 4, col); fillEllipse(g, x + t * 0.3, y - 4, t * 0.45, 5, col); }
    col = mix(lt.nq === 2 ? '#1a1e44' : lt.nq === 1 ? '#6a5a8c' : '#9fbcd8', gc, grey * 0.5);                 // 遠方的城市
    for (x = -4, i = 0; x < vw; i++) {
      bw = 9 + ((hash2(i, 51) * 14) | 0); bh = 10 + ((hash2(i, 57) * 34) | 0);
      g.fillStyle = hash2(i, 61) < 0.5 ? col : mix(col, bot, 0.25); g.fillRect(x, hy - bh, bw, bh);
      if (lt.nq > 0) for (k = 0; k < 6; k++) { g.fillStyle = hash2(i * 9 + k, 71) < 0.2 ? '#ff9ccb' : hash2(i * 9 + k, 73) < 0.3 ? '#8feaff' : '#ffe9a0'; if (hash2(i * 13 + k, 79) < 0.6) g.fillRect(x + 2 + ((hash2(i + k, 83) * (bw - 4)) | 0), hy - bh + 3 + ((hash2(i * 3 + k, 89) * (bh - 5)) | 0), 1, 2); }
      x += bw + ((hash2(i, 67) * 3) | 0);
    }
    var ground = room.floor === 'sand' ? '#ecd9a8' : room.floor === 'grass' ? '#8fcf7a' : room.floor === 'stone' ? '#bdb8ae' : '#b9b4ac', dark = mix('#ffffff', '#3c4690', n * 0.85);
    function shade(cc) { var a = rgb(cc), b = rgb(dark); return hex(a[0] * b[0] / 255, a[1] * b[1] / 255, a[2] * b[2] / 255); }
    ground = mix(ground, gc, grey * 0.3);
    if (lt.wx === 'snow' || lt.season === 'winter') ground = mix(ground, '#eef4f8', 0.72); else if (lt.season === 'autumn' && room.floor === 'grass') ground = mix(ground, '#c9b85a', 0.4);
    for (i = 0; i < 10; i++) { g.fillStyle = shade(mix(mix(ground, bot, 0.45), ground, i / 9)); g.fillRect(0, hy + Math.floor(i * (vh - hy) / 10), vw, Math.ceil((vh - hy) / 10) + 1); }
    if (room.floor === 'sand') {                                              // 沙灘：遠一點是海
      for (i = 0; i < 6; i++) { g.fillStyle = shade(mix('#4fa8d8', '#8fd8ee', i / 5)); g.fillRect(0, hy + i * 4, vw, 4); }
      g.fillStyle = shade('#f4fbff'); for (i = 0; i < 26; i++) g.fillRect((hash2(i, 91) * vw) | 0, hy + 2 + ((hash2(i, 93) * 20) | 0), 3 + ((hash2(i, 95) * 6) | 0), 1);
      g.fillRect(0, hy + 24, vw, 1); g.fillStyle = shade('#f7ecc8'); g.fillRect(0, hy + 25, vw, 2);
    }
    g.fillStyle = shade(mix(ground, '#3b2a60', 0.12));
    for (i = 0; i < 90; i++) { y = hy + (room.floor === 'sand' ? 28 : 3) + ((hash2(i, 101) * (vh - hy - 4)) | 0); if (y < vh) g.fillRect((hash2(i, 103) * vw) | 0, y, 2, 1); }
    return c;
  }
  // 一團霧：邊緣用網點慢慢散開
  var FOG = null;
  function fogSprite() {
    if (FOG) return FOG;
    var w = 150, h = 26, c = mkCanvas(w, h), g = c.getContext('2d'), x, y, dx, dy, v, BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    g.fillStyle = '#e8eef5';
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      dx = (x + 0.5 - w / 2) / (w / 2); dy = (y + 0.5 - h / 2) / (h / 2); v = (1 - Math.sqrt(dx * dx + dy * dy)) * 1.5 + Math.sin(x / 9) * 0.12;
      if (v * 16 > BAY[(y & 3) * 4 + (x & 3)] + 0.5) g.fillRect(x, y, 1, 1);
    }
    return (FOG = c);
  }
  var LSPR = {};
  // 一團光（給夜晚的燈用）：中間亮、往外一階一階變暗，邊緣用網點過渡
  function lightSprite(col, rx, ry, power) {
    rx = Math.max(2, Math.round(rx)); ry = Math.max(2, Math.round(ry));
    var key = col + '|' + rx + '|' + ry + '|' + power, e = LSPR[key];
    if (e) return e;
    var w = rx * 2 + 2, h = ry * 2 + 2, c = mkCanvas(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data, a = rgb(col), x, y, dx, dy, r, v, i;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      dx = (x + 0.5 - w / 2) / rx; dy = (y + 0.5 - h / 2) / ry; r = Math.sqrt(dx * dx + dy * dy); if (r >= 1) continue;
      v = Math.pow(1 - r, 1.15) * 7; v = v - Math.floor(v) > 0.82 && ((x + y) & 1) ? Math.ceil(v) : Math.floor(v + 0.18); v = clamp(v, 0, 7) / 7;
      i = (y * w + x) * 4; d[i] = a[0]; d[i + 1] = a[1]; d[i + 2] = a[2]; d[i + 3] = Math.round(v * 255 * power);
    }
    g.putImageData(img, 0, 0);
    return (LSPR[key] = { c: c, w: w, h: h });
  }

  // 家具小圖：thumb(64, 'sofa', { tone: '#e08a6c' }) 或 thumb(現成的 canvas, …)。params：size [w, d]、rot、tone、tint、on、mount、season、bg
  function thumb(target, kind, P) {
    if (!HAS_DOC) return null;
    P = P || {};
    var c = target && target.getContext ? target : null, g, k = KSET[kind] ? kind : 'misc', sz = Array.isArray(P.size) ? P.size : (DEF_SIZE[k] || [1, 1]), e, cw, ch, sc, dx, dy, pad = P.pad != null ? P.pad : 3;
    try { if (!c) c = mkCanvas(int(target, 64) || 64, int(target, 64) || 64); g = c.getContext('2d'); } catch (err) { g = null; }
    if (!g) return null;
    e = sprite(k, clamp(int(sz[0], 1), 1, 6), clamp(int(sz[1], 1), 1, 6), int(P.rot, 0) & 3, { tone: P.tone, tint: P.tint, on: !!P.on, mount: P.mount != null ? !!P.mount : !!FLATSET[k], season: P.season, out: !!P.out, night: !!P.night, wx: P.wx });
    cw = c.width; ch = c.height;
    sc = Math.min((cw - pad * 2) / e.w, (ch - pad * 2) / e.h); if (sc >= 1) sc = Math.min(4, Math.floor(sc));
    g.clearRect(0, 0, cw, ch);
    if (P.bg) { g.fillStyle = P.bg; g.fillRect(0, 0, cw, ch); }
    g.imageSmoothingEnabled = sc < 1;
    dx = Math.round((cw - e.w * sc) / 2); dy = Math.round((ch - e.h * sc) / 2);
    if (e.sh && P.shadow !== false) { g.globalAlpha = 0.22; g.drawImage(e.sh.c, dx + (e.ax - e.sh.ax) * sc, dy + (e.ay - e.sh.ay) * sc, e.sh.c.width * sc, e.sh.c.height * sc); g.globalAlpha = 1; }
    g.drawImage(e.c, dx, dy, e.w * sc, e.h * sc);
    return c;
  }

  // ---------- 場景本體 ----------
  var CSS = [
    '.nsc{position:relative;width:100%;overflow:hidden;border-radius:18px;background:#15121f;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;outline:none;font-family:"Noto Sans TC",system-ui,sans-serif}',
    '.nsc canvas{position:absolute;display:block}',
    '.nsc .nsc-px{image-rendering:crisp-edges;image-rendering:pixelated}',
    '.nsc .nsc-ov{left:0;top:0;width:100%;height:100%;pointer-events:none}',
    '.nsc-zoom{position:absolute;right:8px;top:8px;width:44px;height:44px;border-radius:22px;border:0;padding:0;background:rgba(14,10,38,.66);color:#F2F4FF;font:700 20px/44px system-ui,sans-serif;box-shadow:inset 0 0 0 1px rgba(190,200,255,.28);cursor:pointer}',
    '.nsc-bar{position:absolute;left:8px;right:8px;bottom:8px;display:none;gap:8px;align-items:center;padding:8px 8px 8px 12px;border-radius:16px;background:rgba(14,10,38,.86);box-shadow:inset 0 0 0 1px rgba(190,200,255,.22);font-size:13px;line-height:18px;color:#DDE2FF}',
    '.nsc.decor .nsc-bar{display:flex}',
    '.nsc-bar .h{flex:1;min-width:0}',
    '.nsc-bar button{flex:none;min-height:44px;min-width:56px;padding:0 12px;border-radius:14px;border:0;font:700 14px "Noto Sans TC",system-ui,sans-serif;color:#F2F4FF;background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 1px rgba(190,200,255,.24);cursor:pointer}',
    '.nsc-bar button.pri{background:linear-gradient(110deg,#FF4FD8,#9B6BFF 52%,#41E8FF)}',
    '.nsc-bar button[disabled]{opacity:.42;cursor:default}',
    '.nsc-live{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',
    '.nsc:focus-visible{box-shadow:0 0 0 2px #8FF6FF}'
  ].join('\n');
  function css() { if (document.getElementById('nsc-css')) return; var s = document.createElement('style'); s.id = 'nsc-css'; s.textContent = CSS; document.head.appendChild(s); }
  var DIR8 = [4, 5, 6, 3, -1, 7, 2, 1, 0];                      // (dx + 1) * 3 + (dy + 1) → 八個方向（0＝朝畫面正下方，順著往右轉）
  var D5 = [0, 1, 2, 3, 4, 3, 2, 1];
  function dirOf(dx, dy, def) { var sx = dx > 0.01 ? 1 : dx < -0.01 ? -1 : 0, sy = dy > 0.01 ? 1 : dy < -0.01 ? -1 : 0, d = DIR8[(sx + 1) * 3 + (sy + 1)]; return d < 0 ? def : d; }
  function now() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }
  var FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif', EFONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  var FONT_T = '700 11px ' + FONT, FONT_E = '13px ' + EFONT;

  function mount(el, model, cb) {
    if (!HAS_DOC || !el || !model || typeof model !== 'object') return null;
    var cv, g;
    try { cv = document.createElement('canvas'); g = cv.getContext ? cv.getContext('2d') : null; } catch (err) { g = null; }
    if (!g) return null;
    cb = cb || {};
    css();
    var wrap = document.createElement('div'), ov = document.createElement('canvas'), og = ov.getContext('2d'), lc = document.createElement('canvas'), lg = lc.getContext('2d');
    var zoomBtn = document.createElement('button'), bar = document.createElement('div'), barHint = document.createElement('div'), bRot = document.createElement('button'), bNo = document.createElement('button'), bOk = document.createElement('button'), live = document.createElement('div');
    wrap.className = 'nsc'; wrap.tabIndex = 0; wrap.setAttribute('role', 'application'); wrap.setAttribute('aria-label', '場景：點地板走過去，點家具或人互動');
    cv.className = 'nsc-px'; ov.className = 'nsc-ov';
    zoomBtn.className = 'nsc-zoom'; zoomBtn.type = 'button'; zoomBtn.setAttribute('data-k', 'zoom');
    bar.className = 'nsc-bar'; barHint.className = 'h';
    bRot.type = bNo.type = bOk.type = 'button'; bRot.textContent = '旋轉'; bNo.textContent = '取消'; bOk.textContent = '確定'; bOk.className = 'pri';
    bRot.setAttribute('data-k', 'rot'); bNo.setAttribute('data-k', 'no'); bOk.setAttribute('data-k', 'ok');
    live.className = 'nsc-live'; live.setAttribute('aria-live', 'polite');
    bar.appendChild(barHint); bar.appendChild(bRot); bar.appendChild(bNo); bar.appendChild(bOk);
    wrap.appendChild(cv); wrap.appendChild(ov); wrap.appendChild(zoomBtn); wrap.appendChild(bar); wrap.appendChild(live);
    el.appendChild(wrap);

    var alive = true, visible = true, inView = true, reduce = false, raf = 0, idleTimer = 0, idleMs = 0, lastT = 0, bobF = 0, tick = 0;
    var dpr = 1, K = 3, vw = 100, vh = 100, cssW = 358, cssH = 300, zoom = 0, offX = 0, offY = 0;
    var room = { w: 7, h: 7, floor: 'wood', wall: true, floorTone: null, wallTone: null, win: null, cache: null, sig: '' };
    var light = { night: 0, wx: 'clear', season: 'summer', nq: 0 }, ambient = '#ffffff', needLight = false, back = null, backSig = '';
    var objs = [], byCode = dict(), grid = mkGrid(7, 7), exits = [], rugs = [], solids = [];
    var ents = [], me = null, npcBy = dict();
    var cam = { x: 0, y: 0, free: false, init: false };
    var mode = 'play', sel = null, selT = 0, dec = null, mark = null, walkTok = 0;
    var boxes = [], drawRefs = [], ord = [], ordDirty = true;
    var ptrs = {}, nPtr = 0, down = null, pinch0 = 0, longTimer = 0, lastTap = 0;
    var parts = null, nPart = 0, partT = 0;
    var stats = { draws: 0, raf: 0, ms: 0, last: 0 };
    var exitSpr = null, tileOk = null, tileBad = null, markSpr = null, MS = [0, 0, 1], entSh = null, backDirty = true, TWT = dict(), TWE = dict(), tagTimer = 0, settling = false;
    try { reduce = !!(W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (err) { reduce = false; }

    // —— 模型 → 內部資料 ——
    function sprOf(o) {
      var k = o.kind, seas = (k === 'tree' || k === 'plant' || k === 'flowerbed') ? light.season : '', isWin = k === 'window';
      return sprite(k, o.w, o.h, o.rot, { tone: o.tone, tint: o.tint, on: o.on, mount: o.flat, season: seas, out: !room.wall && !!seas, night: isWin && light.nq === 2, wx: isWin ? light.wx : '' });
    }
    function refreshObj(o) {
      o.kind = kindOf(o); o.flat = isFlat(o, room.wall); o.block = blocks(o, room.wall); o.fw = fw(o); o.fd = fd(o);
      o.spr = sprOf(o); o.px = (o.x - o.y) * HW; o.py = (o.x + o.y) * HH;
      var b = o.box || (o.box = { x0: 0, y0: 0, x1: 0, y1: 0, z: 0 });
      b.x0 = o.x; b.y0 = o.y; b.x1 = o.x + o.fw; b.y1 = o.y + o.fd;
      if (o.flat) { if (o.rot === 0) b.y1 = o.y + 0.12; else b.x1 = o.x + 0.12; }
    }
    function mkObj(s) {
      var o = { code: s.code, name: s.name || '', art: s.art || '', sprite: s.sprite, x: int(s.x, 0), y: int(s.y, 0), w: clamp(int(s.w, 1), 1, 8), h: clamp(int(s.h, 1), 1, 8), rot: int(s.rot, 0) & 3,
        tone: s.tone, tint: s.tint, on: !!s.on, seats: int(s.seats, 0), box: null };
      refreshObj(o); return o;
    }
    function rebuildLists() {
      var i, o;
      rugs.length = 0; solids.length = 0; byCode = dict();
      for (i = 0; i < objs.length; i++) { o = objs[i]; byCode[o.code] = o; if (o.kind === 'rug') rugs.push(o); else solids.push(o); }
      grid = gridOf({ w: room.w, h: room.h, wall: room.wall, objs: objs }, null);
      boxes.length = 0; drawRefs.length = 0;
      for (i = 0; i < solids.length; i++) { boxes.push(solids[i].box); drawRefs.push(solids[i]); }
      for (i = 0; i < ents.length; i++) { boxes.push(ents[i].box); drawRefs.push(ents[i]); }
      ordDirty = true;
    }
    function roomSig() {
      var s = [room.w, room.h, room.floor, room.wall, room.floorTone, room.wallTone, room.win, light.nq, light.wx, light.season].join('|'), i, o;
      for (i = 0; i < solids.length; i++) { o = solids[i]; if ((o.y === 0 || o.x === 0) && (o.flat || o.spr.top < -24)) s += '|' + o.x + ',' + o.y + ',' + o.fw + ',' + o.fd; }
      return s;
    }
    function ensureRoom() {
      var sig = roomSig(), taken, i, o, k;
      if (room.cache && sig === room.sig) return;
      taken = [new Uint8Array(room.h + 2), new Uint8Array(room.w + 2)];
      for (i = 0; i < solids.length; i++) {
        o = solids[i]; if (!(o.flat || o.spr.top < -24)) continue;
        if (o.y === 0) for (k = o.x; k < o.x + o.fw && k < room.w; k++) taken[1][k] = 1;
        if (o.x === 0) for (k = o.y; k < o.y + o.fd && k < room.h; k++) taken[0][k] = 1;
      }
      room.cache = buildRoom(room, light, taken); room.sig = sig;
    }
    function setLight(l) {
      l = l || {};
      var n = clamp(Number(l.night) || 0, 0, 1), wx = String(l.wx || 'clear'), se = String(l.season || 'summer'), WXMAP = { storm: 'rain', neon: 'clear', sunny: 'clear', cloudy: 'cloud' }, nq = n < 0.22 ? 0 : n < 0.6 ? 1 : 2, ch, i, lamp = false, c;
      if (WXMAP.hasOwnProperty(wx)) wx = WXMAP[wx];                       // 本體的天氣代號：雷雨當成雨、霓虹夜當成晴
      ch = nq !== light.nq || wx !== light.wx || se !== light.season;
      light.night = n; light.wx = wx; light.season = se; light.nq = nq;
      for (i = 0; i < objs.length; i++) if (objs[i].on && objs[i].spr.pools.length) lamp = true;
      c = room.wall ? mix('#ffffff', lamp ? '#5f5c9a' : '#474c8a', n) : mix('#ffffff', '#434a90', n * 0.94);
      if (wx === 'rain') c = mix(c, '#93a6c6', room.wall ? 0.14 : 0.36); else if (wx === 'cloud') c = mix(c, '#b4bfd4', room.wall ? 0.1 : 0.24);
      else if (wx === 'fog') c = mix(c, '#c2cad8', room.wall ? 0.1 : 0.28); else if (wx === 'snow') c = mix(c, '#cfdaf0', room.wall ? 0.08 : 0.2);
      ambient = c; needLight = c.toLowerCase() !== '#ffffff';
      return ch;
    }
    function seatSpot(o, i) {
      var k = o.kind, W2 = o.w, D2 = o.h, lu = W2 / 2, lv = D2 / 2, z = 8, md = SEATKIND[k] || 'sit', turn = 0, n, t, r = o.rot;
      if (k === 'bed') { lu = (i % W2) + 0.5; lv = 0.36; z = 11; }
      else if (k === 'sofa') { n = Math.max(1, Math.round(W2)); lu = 0.17 + ((i % n) + 0.5) * (W2 - 0.34) / n; lv = D2 * 0.68; z = 8.5; }
      else if (k === 'bench') { lu = (i % W2) + 0.5; lv = (D2 - 1) / 2 + 0.58; z = 8.5; }
      else if (k === 'chair') { lv = (D2 - 1) / 2 + 0.54; z = 9; }
      else if (k === 'piano') { lv = D2 * 0.9; z = 6.5; turn = 2; }
      else if (k === 'toilet') { lv = (D2 - 1) / 2 + 0.6; z = 9.5; }
      else if (k === 'bath') { lu = W2 * 0.3; z = 7; }
      else if (k === 'stage') { lv = D2 * 0.9; z = 6; }
      else if (k === 'car' || k === 'boat' || k === 'train' || k === 'ride') { z = 10; lu = W2 * 0.4 + (i % 2) * 0.3; }
      t = r === 0 ? [lu, lv] : r === 1 ? [lv, W2 - lu] : r === 2 ? [W2 - lu, D2 - lv] : [D2 - lv, lu];
      return { fx: o.x + t[0], fy: o.y + t[1], z: z, mode: md, dir: [7, 1, 3, 5][(r + turn) & 3], front: ((r + turn) & 3) < 2, flip: r === 0 || r === 3 };
    }
    function entBox(e) {
      var b = e.box, r = 0.3;
      b.x0 = e.fx - r; b.x1 = e.fx + r; b.y0 = e.fy - r; b.y1 = e.fy + r; b.z = e.seat ? (e.seatFront ? 1 : -1) : 0; ordDirty = true;
    }
    function sitOn(e, o, i, md) {
      var s = seatSpot(o, i || 0);
      e.seat = o; e.seatI = i || 0; e.pose = md || s.mode; e.fx = s.fx; e.fy = s.fy; e.seatZ = s.z; e.dir = s.dir; e.seatFront = e.pose === 'lie' ? true : s.front; e.lieFlip = s.flip; e.path = null;
      entBox(e);
    }
    function standUp(e) {
      if (!e.seat) return;
      e.seat = null; e.pose = 'idle'; e.fx = e.tx + 0.5; e.fy = e.ty + 0.5; entBox(e);
    }
    function seatAt(x, y) {
      var i, o;
      for (i = 0; i < solids.length; i++) { o = solids[i]; if (x >= o.x && y >= o.y && x < o.x + o.fw && y < o.y + o.fd && (o.seats > 0 || SEATKIND[o.kind]) && o.block) return o; }
      return null;
    }
    function mkEnt(id, s, isMe) {
      var e = { id: id, me: !!isMe, n: s.n || s.name || '', tx: clamp(int(s.x, 0), 0, room.w - 1), ty: clamp(int(s.y, 0), 0, room.h - 1), fx: 0, fy: 0, dir: isMe ? 0 : (hashStr(id) % 8), pose: 'idle', seat: null, seatI: 0, seatZ: 0, seatFront: true, lieFlip: false,
        path: null, pi: 0, speed: isMe ? 3.7 : 2.1, dist: 0, done: null, faceObj: null, doing: s.doing || '', emo: emoteOf(s.doing), home: null, wanderAt: 0, tagT: 0, look: null, lookSrc: '', box: { x0: 0, y0: 0, x1: 0, y1: 0, z: 0 }, spr: null, sprK: -1, sprL: null, bob: isMe ? 0 : (hashStr(id) & 1) };
      e.fx = e.tx + 0.5; e.fy = e.ty + 0.5; e.home = [e.tx, e.ty];
      setLook(e, s);
      entBox(e);
      return e;
    }
    function setLook(e, s) {
      var src = e.me ? (s.av || s.look) : s.look, key = JSON.stringify([src || null, s.gear || null]);
      if (key === e.lookSrc && e.look) return false;
      e.lookSrc = key; e.look = mkLook(src, e.me ? 'me' : e.id, s.gear); return true;
    }
    function seatNpc(e, o, s) {
      var k, n = 0, acc;
      for (k = 0; k < ents.length; k++) if (ents[k] !== e && ents[k].seat === o) n++;
      if (!o.block || grid.b[e.ty * room.w + e.tx]) { acc = accessTiles(grid, o, room.wall); if (acc.length) { e.tx = acc[0][0]; e.ty = acc[0][1]; } }
      sitOn(e, o, n, s.pose === 'lie' ? 'lie' : s.pose === 'sit' ? 'sit' : null);
    }
    function placeNpc(e, s) {
      var o = null;
      if (s.seat != null && byCode[s.seat]) o = byCode[s.seat]; else o = seatAt(e.tx, e.ty);
      if (o && (s.pose !== 'stand')) seatNpc(e, o, s);
      else if (e.seat) standUp(e);
    }
    function tileFree(x, y) { return x >= 0 && y >= 0 && x < room.w && y < room.h && !grid.b[y * room.w + x]; }
    function putAt(e, t) { e.tx = t[0]; e.ty = t[1]; e.fx = t[0] + 0.5; e.fy = t[1] + 0.5; entBox(e); }
    // 離 (x, y) 最近的空格。NPC 會先找「不是玩家腳下、不是出口、沒有別人站著」的；真的沒有才退而求其次
    function freeNear(x, y, e) {
      var pass, r, dx, dy, tx, ty, i, bad, R2 = Math.max(room.w, room.h);
      for (pass = (e && !e.me) ? 0 : 1; pass < 2; pass++) for (r = 0; r <= R2; r++) for (dy = -r; dy <= r; dy++) for (dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        tx = x + dx; ty = y + dy; if (!tileFree(tx, ty)) continue;
        if (pass === 0) {
          bad = false;
          for (i = 0; i < exits.length && !bad; i++) if (exits[i].x === tx && exits[i].y === ty) bad = true;
          for (i = 0; i < ents.length && !bad; i++) if (ents[i] !== e && !ents[i].seat && ents[i].tx === tx && ents[i].ty === ty) bad = true;
          if (bad) continue;
        }
        return [tx, ty];
      }
      return null;
    }
    // 站的地方不能站（被家具佔了、跟玩家疊在同一格、擋在出口上）：挪到最近的空格
    function unstick(e, strict) {
      var bad = !tileFree(e.tx, e.ty), i, t;
      if (!bad && strict && !e.me) {
        if (me && me !== e && !me.seat && me.tx === e.tx && me.ty === e.ty) bad = true;
        for (i = 0; i < exits.length && !bad; i++) if (exits[i].x === e.tx && exits[i].y === e.ty) bad = true;
      }
      if (!bad) return false;
      t = freeNear(e.tx, e.ty, e); if (t) putAt(e, t);
      return !!t;
    }
    // 房間裡的東西變了之後，把人整理一遍：坐著的跟著椅子走（椅子沒了就站起來）、站在家具裡的挪出來、走到一半路被擋住的重新找路
    function fixEnts() {
      var i, e, o, k, a, b, bad, acc, okT, t, fn, p, last;
      for (i = 0; i < ents.length; i++) {
        e = ents[i];
        if (e.seat) {
          o = e.seat;
          if (byCode[o.code] !== o || !o.block) standUp(e);
          else {
            acc = accessTiles(grid, o, room.wall); okT = false;
            for (k = 0; k < acc.length; k++) if (acc[k][0] === e.tx && acc[k][1] === e.ty) okT = true;
            if (!okT && acc.length) { e.tx = acc[0][0]; e.ty = acc[0][1]; }
            sitOn(e, o, e.seatI, e.pose === 'lie' ? 'lie' : e.pose === 'sit' ? 'sit' : null);
            continue;
          }
        }
        if (!e.path) { unstick(e, false); continue; }
        o = e.faceObj && e.faceObj.kind ? e.faceObj : null;
        last = e.path[e.path.length - 1]; bad = !!(o && byCode[o.code] !== o);
        for (k = e.pi; k < e.path.length && !bad; k++) {
          b = e.path[k]; if (!tileFree(b[0], b[1])) bad = true;
          if (k > e.pi) { a = e.path[k - 1]; if (a[0] !== b[0] && a[1] !== b[1] && (!tileFree(a[0], b[1]) || !tileFree(b[0], a[1]))) bad = true; }
        }
        if (!bad && o) {                                                    // 要去的家具搬走了：終點已經不在它旁邊
          acc = accessTiles(grid, o, room.wall); okT = !acc.length || Math.max(Math.max(o.x - last[0], last[0] - (o.x + o.fw - 1), 0), Math.max(o.y - last[1], last[1] - (o.y + o.fd - 1), 0)) <= 1;
          if (!okT) bad = true;
        }
        if (!bad) continue;
        fn = e.done; e.done = null;
        if (!tileFree(e.tx, e.ty)) {
          t = [clamp(Math.floor(e.fx), 0, room.w - 1), clamp(Math.floor(e.fy), 0, room.h - 1)];
          if (tileFree(t[0], t[1])) { e.tx = t[0]; e.ty = t[1]; } else { t = freeNear(e.tx, e.ty, e); if (t) putAt(e, t); }
        }
        t = (o && byCode[o.code] !== o) ? null : (o && e.me) ? approachTile(o) : last;
        p = (t && tileFree(t[0], t[1])) ? path(grid, [e.tx, e.ty], t) : [];
        if (p.length) { e.path = p; e.pi = 0; e.done = fn; }
        else { haltEnt(e); if (fn) fn(false); if (!e.path && !e.seat) unstick(e, false); }
      }
      ordDirty = true;
    }
    function applyModel(m, first) {
      var i, s, o, e, seen = dict(), changed = false, lightCh, roomCh = false, src, moved;
      var nw = clamp(int(m.w, room.w), 3, 40), nh = clamp(int(m.h, room.h), 3, 40), nf = FLOORS.indexOf(m.floor) >= 0 ? m.floor : (first ? 'wood' : room.floor), nwall = m.wall !== false;
      if (nw !== room.w || nh !== room.h || nf !== room.floor || nwall !== room.wall || (m.floorTone || null) !== room.floorTone || (m.wallTone || null) !== room.wallTone || (m.win === undefined ? null : m.win) !== room.win) roomCh = true;
      room.w = nw; room.h = nh; room.floor = nf; room.wall = nwall; room.floorTone = m.floorTone || null; room.wallTone = m.wallTone || null; room.win = m.win === undefined ? null : m.win;
      lightCh = setLight(m.light);
      // 物件：照代號比對，只動有變的
      src = Array.isArray(m.objs) ? m.objs : [];
      for (i = 0; i < src.length; i++) {
        s = src[i]; if (!s || s.code == null || seen[s.code]) continue; seen[s.code] = 1;
        o = byCode[s.code];
        if (!o || first) { if (!o) { o = mkObj(s); objs.push(o); byCode[o.code] = o; changed = true; } continue; }
        if (dec && dec.o === o) continue;                                    // 正在搬的那一件先不動
        moved = o.x !== int(s.x, 0) || o.y !== int(s.y, 0) || o.rot !== (int(s.rot, 0) & 3) || o.w !== clamp(int(s.w, 1), 1, 8) || o.h !== clamp(int(s.h, 1), 1, 8) || o.sprite !== s.sprite;
        if (moved || o.tone !== s.tone || o.tint !== s.tint || o.on !== !!s.on || roomCh || lightCh) {
          o.x = int(s.x, 0); o.y = int(s.y, 0); o.rot = int(s.rot, 0) & 3; o.w = clamp(int(s.w, 1), 1, 8); o.h = clamp(int(s.h, 1), 1, 8); o.sprite = s.sprite; o.tone = s.tone; o.tint = s.tint; o.on = !!s.on;
          refreshObj(o); if (moved) changed = true; ordDirty = true;
        }
        o.name = s.name || ''; o.art = s.art || ''; o.seats = int(s.seats, 0);
      }
      for (i = objs.length - 1; i >= 0; i--) if (!seen[objs[i].code]) { if (sel === objs[i]) sel = null; if (dec && dec.o === objs[i]) dec = null; objs.splice(i, 1); changed = true; }
      if ((roomCh || lightCh) && !first) for (i = 0; i < objs.length; i++) refreshObj(objs[i]);
      if (changed || roomCh || first) rebuildLists();
      exits = [];
      src = Array.isArray(m.exits) ? m.exits : [];
      for (i = 0; i < src.length; i++) if (src[i]) exits.push({ x: clamp(int(src[i].x, 0), 0, room.w - 1), y: clamp(int(src[i].y, 0), 0, room.h - 1), n: src[i].n || '出口', to: src[i].to });
      // 玩家：只有第一次（或明講要瞬移）才照模型放；之後留在自己走到的地方
      s = m.me || {};
      if (!me) { if (s.x == null && exits.length) s = { x: exits[0].x, y: Math.max(0, exits[0].y - 1), av: s.av, look: s.look, gear: s.gear }; me = mkEnt('me', s, true); ents.unshift(me); changed = true; }
      else {
        setLook(me, s);
        if (s.warp === true || me.tx >= room.w || me.ty >= room.h) { standUp(me); cancelWalk(me); me.tx = clamp(int(s.x, me.tx), 0, room.w - 1); me.ty = clamp(int(s.y, me.ty), 0, room.h - 1); me.fx = me.tx + 0.5; me.fy = me.ty + 0.5; entBox(me); }
      }
      // NPC：新的直接出現；位置變了就走過去；不在名單上的離開
      seen = dict(); src = Array.isArray(m.npcs) ? m.npcs : [];
      for (i = 0; i < src.length; i++) {
        s = src[i]; if (!s || s.id == null || seen[s.id]) continue; seen[s.id] = 1;
        e = npcBy[s.id];
        if (!e) { e = mkEnt(s.id, s, false); npcBy[s.id] = e; ents.push(e); placeNpc(e, s); if (!e.seat) unstick(e, true); e.wanderAt = now() + 2500 + (hashStr(s.id) % 5000); changed = true; continue; }
        e.n = s.n || s.name || ''; setLook(e, s);
        if (e.doing !== (s.doing || '')) { e.doing = s.doing || ''; e.emo = emoteOf(s.doing); }
        if (int(s.x, e.home[0]) !== e.home[0] || int(s.y, e.home[1]) !== e.home[1] || (s.seat != null && (!e.seat || e.seat.code !== s.seat))) {
          e.home = [clamp(int(s.x, 0), 0, room.w - 1), clamp(int(s.y, 0), 0, room.h - 1)];
          npcGo(e, s);
        }
      }
      for (i = ents.length - 1; i >= 1; i--) if (!seen[ents[i].id]) { delete npcBy[ents[i].id]; ents.splice(i, 1); changed = true; }
      if (changed) rebuildLists();
      fixEnts();
      ensureRoom();
      setLight(m.light);
      setupParticles();
      backDirty = true;
    }
    function npcGo(e, s) {
      var o = (s.seat != null && byCode[s.seat]) ? byCode[s.seat] : seatAt(e.home[0], e.home[1]), t = e.home, acc, f, started = false;
      if (o && s.pose === 'stand') o = null;
      if (e.seat) standUp(e);
      if (o) { acc = accessTiles(grid, o, room.wall); if (acc.length) t = acc[0]; }
      if (!tileFree(t[0], t[1]) || (!o && me && !me.seat && me.tx === t[0] && me.ty === t[1])) { f = freeNear(t[0], t[1], e); if (f) t = f; }   // 要去的那一格不能站：站到旁邊
      walkEnt(e, t[0], t[1], function (ok) {
        if (!ok && started) return;                                         // 走到一半被改了目的地或被擋下來：不要瞬間移動
        if (!ok) putAt(e, t);                                               // 一開始就走不到：直接放過去
        if (o && byCode[o.code] === o) seatNpc(e, o, s);
      });
      started = true;
    }

    // —— 走路 ——
    function walkEnt(e, tx, ty, done, faceObj) {
      var p, old = e.done;
      if (e.seat) standUp(e);
      p = path(grid, [e.tx, e.ty], [tx, ty]);
      e.done = null; if (old) old(false);
      if (!p.length) { haltEnt(e); if (done) done(false); kick(); return false; }
      e.faceObj = faceObj || null;
      if (p.length === 1 && Math.abs(e.fx - tx - 0.5) < 0.01 && Math.abs(e.fy - ty - 0.5) < 0.01) { e.path = null; e.pose = 'idle'; faceTo(e); if (done) done(true); return true; }
      e.path = p; e.pi = 0; e.pose = 'walk'; e.done = done || null;
      if (e.me) cam.free = false;
      kick();
      return true;
    }
    // 停下來：正要踏進去的那一格走完才停（不會卡在兩格中間）
    function haltEnt(e) {
      if (e.path) { if (Math.abs(e.fx - e.tx - 0.5) < 0.01 && Math.abs(e.fy - e.ty - 0.5) < 0.01) { e.path = null; e.pose = 'idle'; } else { e.path = [[e.tx, e.ty]]; e.pi = 0; } }
      else if (e.pose === 'walk') e.pose = 'idle';
    }
    function stopWalk(e) { var fn = e.done; e.done = null; haltEnt(e); if (fn) fn(false); }                    // 取消這一趟（回報 false），人慢慢停下來
    function cancelWalk(e) { var fn = e.done; e.done = null; e.path = null; if (e.pose === 'walk') e.pose = 'idle'; if (fn) fn(false); }   // 取消這一趟，人馬上不走了（位置由呼叫的地方決定）
    function faceTo(e) {
      var o = e.faceObj; if (!o) return;
      if (o.fx != null) e.dir = dirOf(o.fx - e.fx, o.fy - e.fy, e.dir);
      else e.dir = dirOf(clamp(e.fx, o.x + 0.01, o.x + o.fw - 0.01) - e.fx, clamp(e.fy, o.y + 0.01, o.y + o.fd - 0.01) - e.fy, e.dir);
    }
    function stepEnt(e, dt) {
      var sp = e.speed * dt, nd, tx, ty, dx, dy, d, fn;
      while (e.path && sp > 0) {
        nd = e.path[e.pi]; tx = nd[0] + 0.5; ty = nd[1] + 0.5; dx = tx - e.fx; dy = ty - e.fy; d = Math.sqrt(dx * dx + dy * dy);
        e.tx = nd[0]; e.ty = nd[1];
        if (d > 0.001) e.dir = dirOf(dx, dy, e.dir);
        if (d <= sp) {
          e.fx = tx; e.fy = ty; sp -= d; e.dist += d; e.pi++;
          if (e.pi >= e.path.length) { e.path = null; e.pose = 'idle'; faceTo(e); fn = e.done; e.done = null; entBox(e); if (fn) fn(true); return; }
        } else { e.fx += dx / d * sp; e.fy += dy / d * sp; e.dist += sp; sp = 0; }
      }
      entBox(e);
    }
    // 走到物件旁邊：回傳 Promise（true＝到了、false＝走不到）
    function approachTile(o) {
      var acc = accessTiles(grid, o, room.wall), dist = flood(grid, [me.tx, me.ty]), best = null, bd = 1e9, i, d, x, y;
      for (i = 0; i < acc.length; i++) { d = dist[acc[i][1] * room.w + acc[i][0]]; if (d >= 0 && d < bd) { bd = d; best = acc[i]; } }
      if (!best) for (y = o.y - 1; y <= o.y + o.fd; y++) for (x = o.x - 1; x <= o.x + o.fw; x++) {      // 四邊都被擋住：斜角也可以
        if (x < 0 || y < 0 || x >= room.w || y >= room.h || grid.b[y * room.w + x]) continue;
        d = dist[y * room.w + x]; if (d >= 0 && d < bd) { bd = d; best = [x, y]; }
      }
      return best;
    }
    function walkTo(code) {
      var o = byCode[code];
      function run(res) {
        var t, tok;
        if (!alive || !o || byCode[code] !== o) { res(false); return; }
        if (me.seat === o) { res(true); return; }
        t = approachTile(o);
        if (!t) { res(false); return; }                                     // 走不到：不影響正在走的那一趟
        tok = ++walkTok;
        walkEnt(me, t[0], t[1], function (ok) { res(!!ok && tok === walkTok); }, o);
        kick();
      }
      if (typeof Promise === 'undefined') { var r = { then: function (f) { run(f); return r; } }; return r; }
      return new Promise(run);
    }
    function say(t) { live.textContent = t; }
    function select(o) { if (sel !== o) { sel = o; selT = now() + 700; } kick(); }
    function tapObj(o) {
      var tok = ++walkTok, t;
      select(o); say('走向' + (o.name || '物件'));
      if (me.seat === o) { if (cb.onObj) cb.onObj(o.code); return; }
      t = approachTile(o);
      if (!t) { stopWalk(me); kick(); if (cb.onObj) cb.onObj(o.code); return; }                 // 走不到：留在原地，直接回報
      walkEnt(me, t[0], t[1], function (ok) { if (!ok || !alive || tok !== walkTok || byCode[o.code] !== o) return; if (cb.onObj) cb.onObj(o.code); }, o);
    }
    function tapNpc(e) {
      var tok = ++walkTok, t = null, bd = 1e9, dist, x, y, d, cx = Math.floor(e.fx), cy = Math.floor(e.fy);
      e.tagT = now() + 2800; later(2860); say(e.n || '市民');
      if (Math.max(Math.abs(me.fx - e.fx), Math.abs(me.fy - e.fy)) <= 1.6 && !me.path) { me.faceObj = e; faceTo(me); kick(); if (cb.onNpc) cb.onNpc(e.id); return; }
      dist = flood(grid, [me.tx, me.ty]);
      for (y = cy - 1; y <= cy + 1; y++) for (x = cx - 1; x <= cx + 1; x++) {
        if (x < 0 || y < 0 || x >= room.w || y >= room.h || (x === cx && y === cy) || grid.b[y * room.w + x]) continue;
        d = dist[y * room.w + x]; if (d >= 0 && d + ((x !== cx && y !== cy) ? 3 : 0) < bd) { bd = d + ((x !== cx && y !== cy) ? 3 : 0); t = [x, y]; }
      }
      if (!t) { if (cb.onNpc) cb.onNpc(e.id); kick(); return; }
      walkEnt(me, t[0], t[1], function (ok) { if (!ok || !alive || tok !== walkTok) return; e.tagT = now() + 2000; later(2060); if (cb.onNpc) cb.onNpc(e.id); }, e);
    }
    function tapExit(x) {
      var tok = ++walkTok;
      say(x.n || '出口');
      if (!walkEnt(me, x.x, x.y, function (ok) { if (!alive || tok !== walkTok || !ok) return; if (cb.onExit) cb.onExit(x.to); })) { if (cb.onExit) cb.onExit(x.to); }
    }
    function tapFloor(tx, ty) {
      if (tx < 0 || ty < 0 || tx >= room.w || ty >= room.h) return;          // 點到房間外面：什麼都不動，正在走的那一趟照走
      if (sel) { sel = null; kick(); }
      if (grid.b[ty * room.w + tx]) return;
      ++walkTok;
      if (walkEnt(me, tx, ty, null)) mark = { x: tx, y: ty, t: now() + 900 };
      kick();
    }
    function pose(kind, code) {
      var o = code != null ? byCode[code] : (me.seat || null), i, n = 0;
      if (kind === 'stand' || !kind) { standUp(me); stopWalk(me); kick(); return true; }
      if (!o || (kind !== 'sit' && kind !== 'lie')) return false;
      cancelWalk(me);
      if (!o.block) { standUp(me); me.pose = 'idle'; kick(); return false; }
      for (i = 1; i < ents.length; i++) if (ents[i].seat === o) n++;
      sitOn(me, o, n, kind); kick();
      return true;
    }

    // —— 鏡頭與大小 ——
    function camClamp() {
      var minX = -room.h * HW - 6, maxX = room.w * HW + 6, minY = -(room.wall ? WALLH + 10 : 44), maxY = (room.w + room.h) * HH + FR + 22 + (mode === 'decor' ? Math.round(64 * dpr / K) : 0);
      if (maxX - minX <= vw) cam.x = (minX + maxX - vw) / 2; else cam.x = clamp(cam.x, minX, maxX - vw);
      if (maxY - minY <= vh) cam.y = (minY + maxY - vh) / 2; else cam.y = clamp(cam.y, minY, maxY - vh);
    }
    function camStep(dt, snap) {
      if (cam.free && !snap) return false;
      var tx = (me.fx - me.fy) * HW - vw / 2, ty = (me.fx + me.fy) * HH - vh * 0.58, ox = cam.x, oy = cam.y, k = (snap || reduce) ? 1 : Math.min(1, dt * 7);
      cam.x = tx; cam.y = ty; camClamp(); tx = cam.x; ty = cam.y;
      cam.x = ox + (tx - ox) * k; cam.y = oy + (ty - oy) * k;
      if (Math.abs(cam.x - tx) < 0.6 && Math.abs(cam.y - ty) < 0.6) { cam.x = tx; cam.y = ty; return false; }
      return true;
    }
    // 場景的大小＝掛上去的元素「內容區」的大小（不含 padding；用版面大小，不受外層 transform 縮放影響）
    function measure(out) {
      var st = null, px = 0, py = 0, w, h;
      try { st = W.getComputedStyle ? W.getComputedStyle(el) : null; } catch (err) { st = null; }
      if (st) { px = (parseFloat(st.paddingLeft) || 0) + (parseFloat(st.paddingRight) || 0); py = (parseFloat(st.paddingTop) || 0) + (parseFloat(st.paddingBottom) || 0); }
      w = Math.round(wrap.clientWidth || ((el.clientWidth || 0) - px)); h = Math.round((el.clientHeight || 0) - py);
      out[0] = Math.max(120, w > 0 ? w : 358);
      out[1] = h < 80 ? Math.round(parseFloat(el.style.height) || 300) : h;
      out[2] = clamp(W.devicePixelRatio || 1, 1, 4);
      return out;
    }
    function fit() {
      var s0;
      measure(MS); cssW = MS[0]; cssH = MS[1]; dpr = MS[2];
      wrap.style.height = cssH + 'px';
      s0 = clamp(cssW / 240, 1, 1.6);
      K = zoom ? Math.max(Math.round(s0 * dpr) + 1, Math.round(s0 * 1.67 * dpr)) : Math.max(1, Math.round(s0 * dpr));
      vw = Math.ceil(cssW * dpr / K); vh = Math.ceil(cssH * dpr / K);
      cv.width = vw; cv.height = vh; lc.width = vw; lc.height = vh;
      cv.style.width = (vw * K / dpr) + 'px'; cv.style.height = (vh * K / dpr) + 'px';
      offX = Math.round((cssW - vw * K / dpr) / 2 * dpr) / dpr; offY = Math.round((cssH - vh * K / dpr) / 2 * dpr) / dpr;   // 對齊到裝置像素
      cv.style.left = offX + 'px'; cv.style.top = offY + 'px';
      ov.width = Math.round(cssW * dpr); ov.height = Math.round(cssH * dpr);
      g.imageSmoothingEnabled = false; lg.imageSmoothingEnabled = false;
      zoomBtn.textContent = zoom ? '－' : '＋'; zoomBtn.setAttribute('aria-label', zoom ? '縮小' : '放大');
      backSig = ''; backDirty = true;
      setupParticles();
      if (me) { if (cam.free) camClamp(); else camStep(0, true); }
    }
    function setZoom(z) {
      z = z ? 1 : 0; if (z === zoom) return;
      var cx = cam.x + vw / 2, cy = cam.y + vh / 2;
      zoom = z; fit();
      if (cam.free) { cam.x = cx - vw / 2; cam.y = cy - vh / 2; camClamp(); }
      draw(now()); kick();
    }

    // —— 天氣粒子 ——
    function setupParticles() {
      var kind = (light.wx === 'rain' || light.wx === 'snow') ? light.wx : '', n, i;
      n = !kind ? 0 : room.wall ? 0 : Math.min(kind === 'rain' ? 70 : 54, Math.round(vw * vh / (kind === 'rain' ? 620 : 800)));
      if (n !== nPart || !parts) { parts = new Float32Array(Math.max(1, n) * 3); for (i = 0; i < n; i++) { parts[i * 3] = hash2(i, 5) * vw; parts[i * 3 + 1] = hash2(i, 9) * vh; parts[i * 3 + 2] = 0.6 + hash2(i, 13) * 0.8; } }
      nPart = n;
      var ms = reduce ? 0 : ((kind || light.wx === 'fog') ? 100 : 500);
      if (ms !== idleMs) { if (idleTimer) clearInterval(idleTimer); idleTimer = 0; idleMs = ms; if (ms && alive) idleTimer = setInterval(idle, ms); }
    }
    function drawWeather(t, dt) {
      var i, x, y, sp, wx = light.wx, cx = cam.x | 0, cy = cam.y | 0, w, k, s, z, X, n;
      if (nPart) {
        if (wx === 'rain') {
          g.fillStyle = 'rgba(200,225,255,0.62)';
          for (i = 0; i < nPart; i++) {
            sp = parts[i * 3 + 2]; x = parts[i * 3] - 34 * sp * dt; y = parts[i * 3 + 1] + 150 * sp * dt;
            if (y > vh) { y -= vh + 6; x = hash2(i, (t / 37) | 0) * (vw + 30); }
            if (x < -3) x += vw + 6;
            parts[i * 3] = x; parts[i * 3 + 1] = y;
            g.fillRect(x | 0, y | 0, 1, 3); g.fillRect((x | 0) - 1, (y | 0) + 3, 1, 2);
          }
        } else {
          g.fillStyle = 'rgba(255,255,255,0.9)';
          for (i = 0; i < nPart; i++) {
            sp = parts[i * 3 + 2]; x = parts[i * 3] + Math.sin(t / 700 + i) * 6 * dt; y = parts[i * 3 + 1] + 16 * sp * dt;
            if (y > vh) { y -= vh + 3; x = hash2(i, (t / 91) | 0) * vw; }
            parts[i * 3] = x; parts[i * 3 + 1] = y;
            g.fillRect(x | 0, y | 0, sp > 1 ? 2 : 1, sp > 1 ? 2 : 1);
          }
        }
      }
      if ((wx === 'rain' || wx === 'snow') && room.wall && room.cache) {            // 室內：雨雪只出現在窗戶上
        g.fillStyle = wx === 'rain' ? 'rgba(235,245,255,0.8)' : 'rgba(255,255,255,0.95)';
        for (k = 0; k < 2; k++) {
          w = room.cache.wins[k];
          for (i = 0; i < w.length; i++) for (n = 0; n < 5; n++) {
            s = w[i][0] + 7 + ((hash2(n * 7 + i, (t / (wx === 'rain' ? 420 : 2400) + n * 0.37) | 0) * (w[i][1] - w[i][0] - 14)) | 0);
            z = 40 - (((t / (wx === 'rain' ? 24 : 160)) + n * 7 + i * 3) % 17);
            X = k ? s : -s - 1;
            g.fillRect(X - cx, (k ? ((X + 1) >> 1) : ((-X) >> 1)) - (z | 0) - cy, 1, wx === 'rain' ? 2 : 1);
          }
        }
      }
      if (wx === 'fog') {
        g.globalAlpha = 0.2 - light.night * 0.08; g.fillStyle = '#e2e8f0'; g.fillRect(0, 0, vw, vh);
        g.globalAlpha = 0.42 - light.night * 0.16; s = fogSprite();
        for (i = 0; i < 6; i++) { y = ((i * 0.17 + 0.06) * vh) | 0; x = (((t / 120) * (0.5 + i * 0.17) + i * 97) % (vw + 170)) - 160; g.drawImage(s, x | 0, y); }
        g.globalAlpha = 1;
      }
    }

    // —— 畫 ——
    function small(kind) {
      var c = mkCanvas(36, 20), x = c.getContext('2d'), p = [18, 2, 32, 10, 18, 18, 4, 10];
      if (kind === 'exit') { fillPoly(x, [18, 3, 30, 10, 18, 17, 6, 10], '#3fa9c9'); fillPoly(x, [18, 5, 26, 10, 18, 15, 10, 10], '#7fe0ee'); x.fillStyle = '#ffffff'; x.fillRect(17, 8, 2, 4); x.fillRect(15, 10, 6, 1); x.fillRect(16, 11, 4, 1); x.fillRect(17, 12, 2, 1); }
      else if (kind === 'mark') { x.fillStyle = '#ffffff'; x.fillRect(17, 3, 2, 1); x.fillRect(17, 16, 2, 1); x.fillRect(5, 9, 2, 2); x.fillRect(29, 9, 2, 2); x.fillRect(11, 6, 2, 1); x.fillRect(23, 6, 2, 1); x.fillRect(11, 13, 2, 1); x.fillRect(23, 13, 2, 1); }
      else fillPoly(x, p, kind === 'ok' ? '#6ee39a' : '#ff6a7a');
      return c;
    }
    // 人物現在該用哪一格圖：方向、姿勢、第幾格沒變就沿用上一張（不用每一張畫面都去查快取）
    function entSprite(e) {
      var p = e.pose, lie = p === 'lie', d = lie ? 0 : D5[e.dir], flip = lie ? e.lieFlip : e.dir > 4, f = 0, k;
      if (p === 'walk') f = Math.floor(e.dist * 7) % 6; else if (p === 'idle') f = (!reduce && ((bobF + e.bob) & 1)) ? 1 : 0;
      k = (lie ? 3 : p === 'walk' ? 1 : p === 'sit' ? 2 : 0) * 1000 + d * 100 + f * 10 + (flip ? 1 : 0);
      if (e.spr && e.sprK === k && e.sprL === e.look) return e.spr;
      e.sprK = k; e.sprL = e.look;
      return (e.spr = charSprite(e.look, d, lie ? 'lie' : p, f, flip, lie && e.seat && e.seat.kind === 'bed' ? colorOf(e.seat.tone, '#7fa6dc') : ''));
    }
    function entScreen(e, out) {
      out[0] = Math.round((e.fx - e.fy) * HW) - CHX; out[1] = Math.round((e.fx + e.fy) * HH) - CHY - (e.seat ? Math.round(e.pose === 'lie' ? e.seatZ - 6 : e.seatZ - 8) : 0);
      return out;
    }
    var ES = [0, 0];
    // 一盞燈要用的光圖（0＝地上的光圈、1＝燈本身在光照圖上、2＝燈本身的光暈）：記在那盞燈上，亮度沒變就不重找
    function lsOf(p, kind, power) {
      var c = p.ls || (p.ls = [null, null, null]), pw = p.lp || (p.lp = [-1, -1, -1]);
      if (c[kind] && pw[kind] === power) return c[kind];
      pw[kind] = power;
      return (c[kind] = kind === 0 ? lightSprite(p.col, p.r * 22.6, p.r * 11.3, power) : kind === 1 ? lightSprite(p.col, p.r * 1.5, p.r * 1.5, power) : lightSprite(p.col, p.r, p.r, power));
    }
    function draw(t) {
      var t0 = now(), cx, cy, i, o, e, s, x, y, n, dt, a, k, r, pl, hl;
      if (!alive || !room.cache) return;
      dt = partT ? Math.min(0.2, (t - partT) / 1000) : 0.05; partT = t;
      cx = cam.x | 0; cy = cam.y | 0;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, vw, vh);
      g.drawImage(room.cache.c, -room.cache.ox - cx, -room.cache.oy - cy);
      if (!exitSpr) { exitSpr = small('exit'); tileOk = small('ok'); tileBad = small('bad'); markSpr = small('mark'); }
      for (i = 0; i < exits.length; i++) g.drawImage(exitSpr, (exits[i].x - exits[i].y) * HW - 18 - cx, (exits[i].x + exits[i].y) * HH - 2 - cy);
      for (i = 0; i < rugs.length; i++) { o = rugs[i]; g.drawImage(o.spr.c, o.px - o.spr.ax - cx, o.py - o.spr.ay - cy); }
      if (mark) { if (t > mark.t || !me.path) mark = null; else g.drawImage(markSpr, (mark.x - mark.y) * HW - 18 - cx, (mark.x + mark.y) * HH - 2 - cy); }
      // 影子
      g.globalAlpha = 0.24;
      for (i = 0; i < solids.length; i++) { o = solids[i]; s = o.spr.sh; if (s) g.drawImage(s.c, o.px - s.ax - cx, o.py - s.ay - cy); }
      s = entSh || (entSh = mkShadow(1, 1, 'round', 0.2));
      for (i = 0; i < ents.length; i++) { e = ents[i]; if (!e.seat) g.drawImage(s.c, Math.round((e.fx - e.fy) * HW) - HW - s.ax - cx, Math.round((e.fx + e.fy) * HH) - HH - s.ay - cy); }
      g.globalAlpha = 1;
      // 裝修：腳下的格子，放得下是綠的、放不下是紅的
      if (dec) { o = dec.o; s = dec.ok ? tileOk : tileBad; g.globalAlpha = 0.62; for (y = o.y; y < o.y + o.fd; y++) for (x = o.x; x < o.x + o.fw; x++) g.drawImage(s, (x - y) * HW - 18 - cx, (x + y) * HH - 2 - cy); g.globalAlpha = 1; }
      // 家具和人，由後往前
      n = drawRefs.length;
      if (ordDirty || ord.length !== n) { order(boxes, ord); ordDirty = false; }
      for (i = 0; i < n; i++) {
        o = drawRefs[ord[i]];
        if (o.spr && o.kind) {
          s = o.spr; x = o.px - s.ax - cx; y = o.py - s.ay - cy;
          if (x > vw || y > vh || x + s.w < 0 || y + s.h < 0) continue;
          g.drawImage(s.c, x, y);
          if (dec && dec.o === o) {                                        // 裝修中：整件染成綠色（放得下）或紅色（放不下），外面一圈同色的邊
            if (!s.dk) s.dk = { ok: mkSil(s, '#6ee39a'), bad: mkSil(s, '#ff6a7a'), okH: mkHalo(s, '#6ee39a'), badH: mkHalo(s, '#ff6a7a') };
            g.globalAlpha = 0.34; g.drawImage(dec.ok ? s.dk.ok : s.dk.bad, x, y);
            g.globalAlpha = 1; g.drawImage(dec.ok ? s.dk.okH : s.dk.badH, x - 1, y - 1);
          } else if (o === sel) {
            hl = s.halo || (s.halo = mkHalo(s, '#ffffff'));
            g.globalAlpha = (reduce || t > selT) ? 0.95 : 0.6 + 0.4 * Math.abs(Math.sin((selT - t) / 110));
            g.drawImage(hl, x - 1, y - 1); g.globalAlpha = 1;
          }
        } else {
          e = o; s = entSprite(e); entScreen(e, ES); x = ES[0] - cx; y = ES[1] - cy;
          if (x > vw || y > vh || x + CHW < 0 || y + CHH < 0) continue;
          g.drawImage(s.c, x, y);
        }
      }
      // 夜晚與天色：整張畫面乘上環境光，開著的燈在光照圖上挖出亮的一塊
      if (needLight) {
        lg.globalCompositeOperation = 'source-over'; lg.globalAlpha = 1; lg.fillStyle = ambient; lg.fillRect(0, 0, vw, vh);
        if (light.night > 0.15) {
          lg.globalCompositeOperation = 'lighter'; r = Math.round(Math.min(1, light.night * 1.1) * 20) / 20;
          for (i = 0; i < objs.length; i++) {
            o = objs[i]; if (!o.on) continue; pl = o.spr.pools;
            for (k = 0; k < pl.length; k++) { s = lsOf(pl[k], 0, r); lg.drawImage(s.c, o.px + pl[k].x - (s.w >> 1) - cx, o.py + pl[k].y - (s.h >> 1) - cy); }
            pl = o.spr.glows;
            for (k = 0; k < pl.length; k++) { s = lsOf(pl[k], 1, r); lg.drawImage(s.c, o.px + pl[k].x - (s.w >> 1) - cx, o.py + pl[k].y - (s.h >> 1) - cy); }
          }
        }
        lg.globalCompositeOperation = 'destination-in'; lg.drawImage(cv, 0, 0);
        g.globalCompositeOperation = 'multiply'; g.drawImage(lc, 0, 0);
        if (light.night > 0.15) {
          g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(0.5, light.night * 0.5);
          for (i = 0; i < objs.length; i++) {
            o = objs[i]; if (!o.on) continue; pl = o.spr.glows;
            for (k = 0; k < pl.length; k++) { s = lsOf(pl[k], 2, 0.7); g.drawImage(s.c, o.px + pl[k].x - (s.w >> 1) - cx, o.py + pl[k].y - (s.h >> 1) - cy); }
          }
          g.globalAlpha = 1;
        }
      }
      if (!back || backDirty) {
        backDirty = false;
        a = vw + '|' + vh + '|' + room.wall + '|' + room.floor + '|' + light.nq + '|' + light.wx + '|' + light.season + '|' + Math.round(light.night * 10);
        if (a !== backSig) { back = buildBackdrop(vw, vh, room, light); backSig = a; }
      }
      g.globalCompositeOperation = 'destination-over'; g.drawImage(back, 0, 0);
      g.globalCompositeOperation = 'source-over';
      drawWeather(t, dt);
      drawOverlay(t, cx, cy);
      stats.draws++; stats.last = now() - t0; stats.ms = stats.ms ? stats.ms * 0.9 + stats.last * 0.1 : stats.last;
    }
    function bubble(text, lx, ly, kind) {
      var x = offX + lx * K / dpr, y = offY + ly * K / dpr, w, h = kind === 'emo' ? 20 : 18, r = h / 2;
      og.font = kind === 'emo' ? FONT_E : FONT_T;
      w = kind === 'emo' ? TWE[text] : TWT[text];                          // 字寬量一次就記起來
      if (w === undefined) { w = Math.max(h, og.measureText(text).width + (kind === 'emo' ? 6 : 14)); if (kind === 'emo') TWE[text] = w; else TWT[text] = w; }
      x = clamp(x - w / 2, 2, cssW - w - 2); y = clamp(kind === 'exit' ? y : y - h, 2, cssH - h - 2);
      og.fillStyle = kind === 'emo' ? 'rgba(255,255,255,0.94)' : kind === 'exit' ? 'rgba(20,60,84,0.82)' : 'rgba(20,14,44,0.86)';
      og.beginPath(); og.moveTo(x + r, y); og.lineTo(x + w - r, y); og.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2); og.lineTo(x + r, y + h); og.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5); og.fill();
      og.fillStyle = kind === 'emo' ? '#000000' : '#F2F4FF'; og.textAlign = 'center'; og.textBaseline = 'middle';
      og.fillText(text, x + w / 2, y + h / 2 + (kind === 'emo' ? 1 : 0.5));
      return y;
    }
    function drawOverlay(t, cx, cy) {
      var i, o, e, y, float = reduce ? 0 : Math.round(Math.sin(t / 260) * 1.2);
      og.setTransform(dpr, 0, 0, dpr, 0, 0); og.clearRect(0, 0, cssW, cssH);
      for (i = 0; i < exits.length; i++) bubble(exits[i].n, (exits[i].x - exits[i].y) * HW - cx, (exits[i].x + exits[i].y) * HH + 18 - cy, 'exit');
      for (i = 0; i < solids.length; i++) {
        o = solids[i];
        if (o.spr.badge && o.art && o !== sel) bubble(o.art, o.px + (o.fw - o.fd) * HW / 2 - cx, o.py + o.spr.top - 1 - cy, 'emo');
      }
      for (i = 1; i < ents.length; i++) {
        e = ents[i]; entScreen(e, ES); y = ES[1] + CHY + entSprite(e).top - cy - 2;
        if (e.tagT > t && e.n) y = bubble(e.n, ES[0] + CHX - cx, y, 'tag') * dpr / K - offY * dpr / K - 1;
        if (e.emo && e.pose !== 'walk') bubble(e.emo, ES[0] + CHX - cx, y, 'emo');
      }
      if (sel && mode === 'play') {
        o = sel; y = o.py + o.spr.top - 2 - cy + (me.path ? float : 0);
        y = bubble(o.name || '物件', o.px + (o.fw - o.fd) * HW / 2 - cx, y, 'tag') * dpr / K - offY * dpr / K - 1;
        if (o.art) bubble(o.art, o.px + (o.fw - o.fd) * HW / 2 - cx, y, 'emo');
      }
    }

    // —— 動畫迴圈：有東西在動才跑；靜止時只有低頻的待機更新 ——
    function moving(t) {
      var i;
      for (i = 0; i < ents.length; i++) if (ents[i].path) return true;
      if (down && down.moved) return true;
      if (sel && t < selT && !reduce) return true;
      return false;
    }
    function frame(t) {
      var dt, i, m;
      raf = 0; if (!alive) return;
      t = now();
      dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0.016; lastT = t;
      for (i = 0; i < ents.length; i++) if (ents[i].path) stepEnt(ents[i], dt);
      m = camStep(dt, false);
      draw(t); stats.raf++;
      if ((m || moving(t)) && visible) raf = requestAnimationFrame(frame); else lastT = 0;
    }
    // 看不到的時候（被藏起來、捲出畫面、分頁在背景）不跑動畫：正在走的人直接到終點，等著的 walkTo／onObj 才不會永遠卡住
    function settle() {
      var i, e, fn, nd, again = true, n = 0;
      if (settling) return;
      settling = true;
      while (again && n++ < 8) {
        again = false;
        for (i = 0; i < ents.length; i++) {
          e = ents[i]; if (!e.path) continue;
          nd = e.path[e.path.length - 1];
          e.tx = nd[0]; e.ty = nd[1]; e.fx = nd[0] + 0.5; e.fy = nd[1] + 0.5; e.path = null; e.pose = 'idle'; faceTo(e); entBox(e);
          fn = e.done; e.done = null; again = true; if (fn) fn(true);
        }
      }
      settling = false; lastT = 0;
      if (me && !cam.free) camStep(0, true);
    }
    function kick() { if (!alive || raf) return; if (!visible) { settle(); return; } raf = requestAnimationFrame(frame); }
    // 沒有待機更新的時候（減少動態）：過一會兒補畫一張，名字牌才會準時消失
    function later(ms) {
      if (idleMs || !alive) return;
      clearTimeout(tagTimer);
      tagTimer = setTimeout(function () { tagTimer = 0; if (alive && visible && !raf) draw(now()); }, ms);
    }
    function wander(e, t) {
      var c = [], x, y, d;
      e.wanderAt = t + 4000 + (hash2(hashStr(e.id), (t / 1000) | 0) * 7000);
      if (e.seat || e.path || (e.doing && SIT_DOING.test(String(e.doing)))) return;
      for (d = 0; d < 4; d++) {
        x = e.tx + DX[d]; y = e.ty + DY[d];
        if (x < 0 || y < 0 || x >= room.w || y >= room.h || grid.b[y * room.w + x]) continue;
        if (Math.abs(x - e.home[0]) > 2 || Math.abs(y - e.home[1]) > 2) continue;
        if (exits.length && x === exits[0].x && y === exits[0].y) continue;
        c.push([x, y]);
      }
      if (c.length) { d = c[(hash2(hashStr(e.id) + 7, (t / 500) | 0) * c.length) | 0]; walkEnt(e, d[0], d[1], null); }
    }
    function idle() {
      var t = now(), i;
      if (!alive || !visible || raf) return;
      tick++;
      if (idleMs >= 500 || tick % 5 === 0) { bobF++; if (!reduce && mode === 'play') for (i = 1; i < ents.length; i++) if (t > ents[i].wanderAt) wander(ents[i], t); }
      if (raf) return;
      draw(t);
    }
    function setVisible() {
      var v = inView && !document.hidden;
      if (v === visible) return;
      visible = v;
      if (!v) { if (raf) cancelAnimationFrame(raf); raf = 0; lastT = 0; settle(); } else { partT = 0; draw(now()); kick(); }
    }

    // —— 指標：點、拖曳、雙指縮放 ——
    function toLocal(ev, out) {
      var r = cv.getBoundingClientRect();
      out[0] = (ev.clientX - r.left) * vw / r.width + (cam.x | 0); out[1] = (ev.clientY - r.top) * vh / r.height + (cam.y | 0);
      return out;
    }
    function tileAt(wx, wy, out) { var U = wx + 2 * wy, V = 2 * wy - wx; out[0] = Math.floor(U / 32); out[1] = Math.floor(V / 32); return out; }
    function hitEnt(wx, wy) {
      var i, e, s, x, y, n = drawRefs.length;
      for (i = n - 1; i >= 0; i--) {
        e = drawRefs[ord[i]]; if (e.kind || e.me) continue;
        entScreen(e, ES); x = Math.floor(wx - ES[0]); y = Math.floor(wy - ES[1]); s = entSprite(e);
        if (x >= 3 && y >= CHY + s.top - 3 && x < CHW - 3 && y < CHY + 3) return e;
      }
      return null;
    }
    function hitObj(wx, wy) {
      var i, o, s, x, y, n = drawRefs.length, T = [0, 0];
      for (i = n - 1; i >= 0; i--) {
        o = drawRefs[ord[i]]; if (!o.kind) continue;
        s = o.spr; x = Math.floor(wx - (o.px - s.ax)); y = Math.floor(wy - (o.py - s.ay));
        if (x >= 0 && y >= 0 && x < s.w && y < s.h && s.mask[y * s.w + x]) return o;
      }
      tileAt(wx, wy, T);
      for (i = 0; i < solids.length; i++) { o = solids[i]; if (T[0] >= o.x && T[1] >= o.y && T[0] < o.x + o.fw && T[1] < o.y + o.fd && o.block) return o; }
      for (i = rugs.length - 1; i >= 0; i--) { o = rugs[i]; if (T[0] >= o.x && T[1] >= o.y && T[0] < o.x + o.fw && T[1] < o.y + o.fd) return o; }
      return null;
    }
    var PT = [0, 0], TT = [0, 0];
    function tap(ev) {
      var e, o, i, t = now(), dbl = t - lastTap < 320;
      lastTap = t;
      toLocal(ev, PT); tileAt(PT[0], PT[1], TT);
      if (mode === 'decor') { o = hitObj(PT[0], PT[1]); if (o && (!dec || dec.o !== o)) decPick(o); return; }
      entScreen(me, ES);
      if (dbl && PT[0] >= ES[0] + 4 && PT[0] < ES[0] + CHW - 4 && PT[1] >= ES[1] + 10 && PT[1] < ES[1] + CHY + 2) { if (cb.onMe) cb.onMe(); return; }
      e = hitEnt(PT[0], PT[1]); if (e) { tapNpc(e); return; }
      o = hitObj(PT[0], PT[1]);
      if (o && o.kind !== 'rug') { tapObj(o); return; }
      for (i = 0; i < exits.length; i++) if (exits[i].x === TT[0] && exits[i].y === TT[1]) { tapExit(exits[i]); return; }
      if (o) { tapObj(o); return; }
      tapFloor(TT[0], TT[1]);
    }
    function pinchDist() { var k = Object.keys(ptrs); if (k.length < 2) return 0; return Math.sqrt(Math.pow(ptrs[k[0]].x - ptrs[k[1]].x, 2) + Math.pow(ptrs[k[0]].y - ptrs[k[1]].y, 2)); }
    function onDown(ev) {
      if (ev.button > 0 || ev.target === zoomBtn || (ev.target && ev.target.closest && ev.target.closest('.nsc-bar'))) return;
      if (!ptrs[ev.pointerId]) nPtr++;
      ptrs[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      try { wrap.setPointerCapture(ev.pointerId); } catch (err) { /* 沒有也沒關係 */ }
      if (nPtr >= 2) { pinch0 = pinchDist(); down = null; clearTimeout(longTimer); return; }
      down = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, cx: cam.x, cy: cam.y, moved: false, drag: false, long: false, gx: 0, gy: 0 };
      toLocal(ev, PT); tileAt(PT[0], PT[1], TT);
      var o;
      if (mode === 'decor') {
        o = hitObj(PT[0], PT[1]);
        if (o) { if (!dec || dec.o !== o) decPick(o); if (dec && dec.o === o) { down.drag = true; down.gx = TT[0] - o.x; down.gy = TT[1] - o.y; } }
      } else {
        clearTimeout(longTimer);
        longTimer = setTimeout(function () {
          if (!alive || !down || down.moved) return;
          down.long = true; toLocal({ clientX: down.x, clientY: down.y }, PT); tileAt(PT[0], PT[1], TT);
          var h = hitObj(PT[0], PT[1]);
          if (h && cb.onInfo) cb.onInfo(h.code); else if (!h && cb.onHold) cb.onHold(TT[0], TT[1]);
        }, 560);
      }
      if (ev.cancelable && ev.pointerType !== 'mouse') ev.preventDefault();
    }
    function onMove(ev) {
      var p = ptrs[ev.pointerId], d, r;
      if (!p) return;
      p.x = ev.clientX; p.y = ev.clientY;
      if (nPtr >= 2) { d = pinchDist(); if (pinch0 > 0 && d > 0) { r = d / pinch0; if (r > 1.18 && !zoom) { setZoom(1); pinch0 = d; } else if (r < 0.85 && zoom) { setZoom(0); pinch0 = d; } } return; }
      if (!down || ev.pointerId !== down.id) return;
      if (!down.moved && Math.abs(ev.clientX - down.x) + Math.abs(ev.clientY - down.y) > 7) { down.moved = true; clearTimeout(longTimer); }
      if (!down.moved) return;
      if (down.drag && dec) { toLocal(ev, PT); tileAt(PT[0], PT[1], TT); decTo(TT[0] - down.gx, TT[1] - down.gy, dec.o.rot); }
      else { cam.free = true; cam.x = down.cx - (ev.clientX - down.x) * dpr / K; cam.y = down.cy - (ev.clientY - down.y) * dpr / K; camClamp(); }
      kick();
    }
    function onUp(ev) {
      var d = down;
      if (ptrs[ev.pointerId]) { delete ptrs[ev.pointerId]; nPtr = Math.max(0, nPtr - 1); }
      clearTimeout(longTimer);
      if (!d || ev.pointerId !== d.id) return;
      down = null;
      if (ev.type === 'pointercancel') return;
      if (!d.moved && !d.long) tap(ev);
      kick();
    }
    function onKey(ev) {
      var k = ev.key, dx = 0, dy = 0, i, o, best = null, bd = 9, d;
      if (mode !== 'play') return;
      if (k === 'ArrowUp') dy = -1; else if (k === 'ArrowDown') dy = 1; else if (k === 'ArrowLeft') dx = -1; else if (k === 'ArrowRight') dx = 1;
      else if (k === 'Enter' || k === ' ') {
        for (i = 0; i < objs.length; i++) { o = objs[i]; d = Math.max(Math.max(o.x - me.tx, me.tx - (o.x + o.fw - 1), 0), Math.max(o.y - me.ty, me.ty - (o.y + o.fd - 1), 0)); if (d < bd) { bd = d; best = o; } }
        if (best && bd <= 1) { ev.preventDefault(); tapObj(best); }
        return;
      } else return;
      ev.preventDefault();
      if (me.path) return;
      for (i = 0; i < exits.length; i++) if (exits[i].x === me.tx + dx && exits[i].y === me.ty + dy) { tapExit(exits[i]); return; }
      tapFloor(me.tx + dx, me.ty + dy);
    }

    // —— 裝修模式 ——
    function decCheck(o, x, y, rot) {
      var w = rot & 1 ? o.h : o.w, d = rot & 1 ? o.w : o.h, i, p, xx, yy, G, dist, acc, k, okp, flat, blk;
      if (x < 0 || y < 0 || x + w > room.w || y + d > room.h) return '超出房間了';
      flat = room.wall && FLATSET[o.kind] && ((rot === 0 && y === 0) || (rot === 1 && x === 0)); blk = o.kind !== 'rug' && !flat;
      if (room.wall && (o.kind === 'window' || o.kind === 'door' || o.kind === 'elevator') && !flat) return '這個要靠著牆放';
      for (i = 0; i < objs.length; i++) {
        p = objs[i]; if (p === o) continue;
        if ((p.kind === 'rug') !== (o.kind === 'rug')) continue;
        if (x < p.x + p.fw && p.x < x + w && y < p.y + p.fd && p.y < y + d) return '這裡已經有東西了';
      }
      if (blk) {
        for (i = 0; i < exits.length; i++) if (exits[i].x >= x && exits[i].x < x + w && exits[i].y >= y && exits[i].y < y + d) return '不能擋住出口';
        for (i = 0; i < ents.length; i++) if (ents[i].seat !== o && ents[i].tx >= x && ents[i].tx < x + w && ents[i].ty >= y && ents[i].ty < y + d) return '這裡有人站著';
        G = gridOf({ w: room.w, h: room.h, wall: room.wall, objs: objs }, o.code);
        for (yy = y; yy < y + d; yy++) for (xx = x; xx < x + w; xx++) G.b[yy * room.w + xx] = 1;
        dist = flood(G, [me.tx, me.ty]);
        for (i = 0; i < exits.length; i++) if (dist[exits[i].y * room.w + exits[i].x] < 0) return '這樣會走不到出口';
        for (i = 0; i < objs.length; i++) {
          p = objs[i]; acc = accessTiles(G, p === o ? { x: x, y: y, w: o.w, h: o.h, rot: rot, sprite: o.sprite } : p, room.wall); okp = false;
          for (k = 0; k < acc.length && !okp; k++) if (dist[acc[k][1] * room.w + acc[k][0]] >= 0) okp = true;
          if (!okp) return p === o ? '放這裡會走不到它' : '這樣會擋住「' + (p.name || '別的家具') + '」';
        }
      }
      return '';
    }
    function decUI() {
      var ch = dec && (dec.o.x !== dec.x0 || dec.o.y !== dec.y0 || dec.o.rot !== dec.r0);
      barHint.textContent = !dec ? '點一下家具，再拖到想放的位置' : dec.ok ? (dec.o.name || '家具') + (ch ? '：放這裡可以' : '：拖曳移動，或按旋轉') : dec.why;
      bRot.disabled = !dec; bNo.disabled = !dec; bOk.disabled = !dec || !dec.ok;
    }
    function decPick(o) {
      if (dec && dec.o !== o) decCancel();
      dec = { o: o, x0: o.x, y0: o.y, r0: o.rot, ok: true, why: '' }; sel = null; selT = now() + 500;
      decUI(); kick();
    }
    function decTo(x, y, rot) {
      if (!dec) return;
      var o = dec.o, w = rot & 1 ? o.h : o.w, d = rot & 1 ? o.w : o.h;
      x = clamp(x, 0, Math.max(0, room.w - w)); y = clamp(y, 0, Math.max(0, room.h - d));
      if (x === o.x && y === o.y && rot === o.rot) return;
      o.x = x; o.y = y; o.rot = rot; refreshObj(o); ordDirty = true; carry(o);
      dec.why = (x === dec.x0 && y === dec.y0 && rot === dec.r0) ? '' : decCheck(o, x, y, rot); dec.ok = !dec.why;
      decUI(); kick();
    }
    function carry(o) {                                                       // 坐在上面的人跟著家具一起動
      var i, e;
      for (i = 0; i < ents.length; i++) { e = ents[i]; if (e.seat === o) sitOn(e, o, e.seatI, e.pose === 'lie' ? 'lie' : e.pose === 'sit' ? 'sit' : null); }
    }
    function decCancel() {
      if (!dec) return;
      var o = dec.o; o.x = dec.x0; o.y = dec.y0; o.rot = dec.r0; refreshObj(o); dec = null; rebuildLists(); fixEnts(); ensureRoom(); decUI(); draw(now());
    }
    function decConfirm() {
      if (!dec || !dec.ok) return false;
      var o = dec.o, ch = o.x !== dec.x0 || o.y !== dec.y0 || o.rot !== dec.r0;
      dec = null; rebuildLists(); fixEnts(); ensureRoom(); decUI(); draw(now());
      if (ch) { say((o.name || '家具') + '放好了'); if (cb.onMove) cb.onMove(o.code, o.x, o.y, o.rot); }
      return ch;
    }
    function setMode(m) {
      m = m === 'decor' ? 'decor' : 'play';
      if (m === mode) return;
      if (mode === 'decor') decCancel();
      mode = m; sel = null; mark = null;
      if (m === 'decor') { ++walkTok; if (me.path) { var fn = me.done; me.path = null; me.done = null; me.pose = 'idle'; me.fx = me.tx + 0.5; me.fy = me.ty + 0.5; entBox(me); if (fn) fn(false); } wrap.className = 'nsc decor'; }
      else wrap.className = 'nsc';
      decUI(); camClamp(); draw(now()); kick();
    }
    // 不用手拖、直接指定位置（測試或別的系統用）：放得下才會生效，並且呼叫 onMove
    function moveObj(code, x, y, rot) {
      var o = byCode[code], why;
      if (!o) return { ok: false, err: '沒有這個物件' };
      rot = int(rot, o.rot) & 3; x = int(x, o.x); y = int(y, o.y);
      if (dec) decCancel();
      if (x === o.x && y === o.y && rot === o.rot) return { ok: true };
      why = decCheck(o, x, y, rot);
      if (why) return { ok: false, err: why };
      o.x = x; o.y = y; o.rot = rot; refreshObj(o); rebuildLists(); fixEnts(); ensureRoom(); draw(now()); kick();
      if (cb.onMove) cb.onMove(o.code, o.x, o.y, o.rot);
      return { ok: true };
    }

    function onZoom(ev) { ev.preventDefault(); setZoom(zoom ? 0 : 1); }
    function onRot() { if (dec) decTo(dec.o.x, dec.o.y, (dec.o.rot + 1) & 3); }
    function onWheel(ev) { if (ev.ctrlKey || Math.abs(ev.deltaY) > 40) { ev.preventDefault(); setZoom(ev.deltaY < 0 ? 1 : 0); } }
    function onVis() { setVisible(); }
    var ro = null, io = null;
    function onResize() { if (!alive) return; measure(MS); if (MS[0] === cssW && MS[1] === cssH && MS[2] === dpr) return; fit(); draw(now()); kick(); }   // 大小沒變就不動（重設 canvas 會把畫面清掉）
    wrap.addEventListener('pointerdown', onDown); wrap.addEventListener('pointermove', onMove); wrap.addEventListener('pointerup', onUp); wrap.addEventListener('pointercancel', onUp);
    wrap.addEventListener('keydown', onKey); wrap.addEventListener('wheel', onWheel, { passive: false });
    zoomBtn.addEventListener('click', onZoom); bRot.addEventListener('click', onRot); bNo.addEventListener('click', decCancel); bOk.addEventListener('click', decConfirm);
    document.addEventListener('visibilitychange', onVis);
    if (W.ResizeObserver) { ro = new W.ResizeObserver(onResize); ro.observe(el); }
    if (W.addEventListener) W.addEventListener('resize', onResize);
    if (W.IntersectionObserver) { io = new W.IntersectionObserver(function (en) { inView = !!(en[en.length - 1] && en[en.length - 1].isIntersecting); setVisible(); }); io.observe(wrap); }

    fit();
    applyModel(model, true);
    camStep(0, true);
    decUI();
    draw(now());

    return {
      el: wrap,
      update: function (m) { if (!alive || !m) return; applyModel(m, false); if (cam.free) camClamp(); draw(now()); kick(); },
      walkTo: walkTo,
      pose: pose,
      setMode: setMode,
      mode: function () { return mode; },
      select: function (code) { sel = code != null && byCode[code] ? byCode[code] : null; selT = now() + 700; draw(now()); kick(); },
      zoom: function (z) { if (z == null) return zoom; setZoom(z); return zoom; },
      me: function () { return { x: me.tx, y: me.ty, fx: me.fx, fy: me.fy, pose: me.pose, dir: me.dir, seat: me.seat ? me.seat.code : null, walking: !!me.path }; },
      npc: function (id) { var e = npcBy[id]; return e ? { x: e.tx, y: e.ty, fx: e.fx, fy: e.fy, pose: e.pose, seat: e.seat ? e.seat.code : null, walking: !!e.path } : null; },
      obj: function (code) { var o = byCode[code]; return o ? { code: o.code, x: o.x, y: o.y, w: o.w, h: o.h, rot: o.rot, on: o.on, flat: o.flat, block: o.block } : null; },
      canPlace: function (code, x, y, rot) { var o = byCode[code]; if (!o) return { ok: false, err: '沒有這個物件' }; var why = decCheck(o, int(x, o.x), int(y, o.y), int(rot, o.rot) & 3); return { ok: !why, err: why }; },
      move: moveObj,
      // 格子中心、物件在畫面上的位置（CSS 像素，相對於視窗），給測試和提示框用
      tileXY: function (x, y) { var r = cv.getBoundingClientRect(); return { x: r.left + (((x - y) * HW) - (cam.x | 0)) * r.width / vw, y: r.top + (((x + y + 1) * HH) - (cam.y | 0)) * r.height / vh }; },
      objXY: function (code) { var o = byCode[code], r = cv.getBoundingClientRect(), s, x, y, bx = -1, by = -1, bd = 1e9, cx2, cy2, d; if (!o) return null; s = o.spr; cx2 = s.w / 2; cy2 = (s.top + o.spr.ay + s.bot + o.spr.ay) / 2;
        for (y = 0; y < s.h; y++) for (x = 0; x < s.w; x++) if (s.mask[y * s.w + x]) { d = Math.abs(x - cx2) + Math.abs(y - cy2); if (d < bd) { bd = d; bx = x; by = y; } }
        return { x: r.left + (o.px - s.ax + bx + 0.5 - (cam.x | 0)) * r.width / vw, y: r.top + (o.py - s.ay + by + 0.5 - (cam.y | 0)) * r.height / vh }; },
      view: function () { return { vw: vw, vh: vh, k: K, dpr: dpr, zoom: zoom, camX: cam.x | 0, camY: cam.y | 0, free: cam.free, cssW: cssW, cssH: cssH }; },
      stats: function () { return { draws: stats.draws, raf: stats.raf, running: !!raf, ms: stats.ms, last: stats.last, idleMs: idleMs, visible: visible, sprites: SPRN, chars: CHSN, particles: nPart }; },
      // 連畫 n 次、量平均一張要幾毫秒（每張最後讀一個像素，確定真的畫完）
      bench: function (n) { var i, t0, t = now(); n = n || 60; t0 = now(); for (i = 0; i < n; i++) { me.dist += 0.17; ordDirty = true; draw(t + i * 16); g.getImageData(0, 0, 1, 1); } return (now() - t0) / n; },
      redraw: function () { draw(now()); },
      canvas: cv,
      destroy: function () {
        if (!alive) return;
        alive = false;
        if (raf) cancelAnimationFrame(raf); raf = 0;
        if (idleTimer) clearInterval(idleTimer); idleTimer = 0; clearTimeout(longTimer); clearTimeout(tagTimer); tagTimer = 0;
        wrap.removeEventListener('pointerdown', onDown); wrap.removeEventListener('pointermove', onMove); wrap.removeEventListener('pointerup', onUp); wrap.removeEventListener('pointercancel', onUp);
        wrap.removeEventListener('keydown', onKey); wrap.removeEventListener('wheel', onWheel);
        zoomBtn.removeEventListener('click', onZoom); bRot.removeEventListener('click', onRot); bNo.removeEventListener('click', decCancel); bOk.removeEventListener('click', decConfirm);
        document.removeEventListener('visibilitychange', onVis);
        if (ro) ro.disconnect();
        if (W.removeEventListener) W.removeEventListener('resize', onResize);
        if (io) io.disconnect();
        var i, fn; for (i = 0; i < ents.length; i++) { fn = ents[i].done; ents[i].done = null; ents[i].path = null; if (fn) fn(false); }
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      }
    };
  }

  /*__TAIL__*/
  W.NeonScene = { v: 1, KINDS: KINDS, FLOORS: FLOORS, DEF_SIZE: DEF_SIZE, R: R, mount: mount, path: path, layout: layout, order: order, colorOf: colorOf, varTone: varTone, thumb: thumb, _sprite: sprite, _char: charSprite };
})();
