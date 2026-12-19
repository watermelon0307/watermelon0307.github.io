/* 小小田園 PIXEL FARM · 規則引擎（window.FarmSim；Node 也能 require）
 *
 * 整個世界是一個可以 JSON 存起來的物件 state；所有改動都走 FarmSim.act(state, actorId, action)，
 * 玩家、AI 居民、之後的聯機伺服器用的是同一套動作與同一套檢查——AI 不能「說」自己做了事，只能送動作，被拒絕就是沒做成。
 * 這個檔案不碰畫面、不碰時鐘、不用 Math.random（亂數種子存在 state.rng，重播結果一樣）。
 *
 *   newWorld({ seed, name, farmName, type, owner:{ id, name, look } }) → state
 *   addActor(state, { id, kind:'player'|'ai', name, look, charId, role }) → actor｜null（最多 8 位玩家）
 *   act(state, actorId, action) → { ok:true, ev:[…] }｜{ ok:false, code, msg }
 *   tick(state, minutes) → ev[]            時間往前；到凌晨兩點強制換日
 *   hint(state, actorId, x, y) → { use, interact }   這一格現在按「用」「互動」會做什麼（給準星與手機按鍵的字）
 *   path(state, map, sx, sy, tx, ty, { adjacent }) → [[x,y]…]｜null   A*（四方向）
 *   walkable / blockOf / doorAt / season / clock / sellPrice / count / recipeOk / fishPool …
 *
 * 動作（action.t）：move slot swap use interact warp ship unship chest buy sell cook craft eat cast reel sleep wake trash
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./farm-data.js'));
  else root.FarmSim = factory(root.FarmData);
})(typeof self !== 'undefined' ? self : this, function (D) {
  'use strict';
  var G = D.G, ITEMS = D.ITEMS, CROPS = D.CROPS, FISH = D.FISH, OBJ = D.OBJECTS;
  var FW = 56, FH = 40, HW = 14, HH = 10, VW = 44, VH = 30;
  var REACH = 1.9;          // 人離目標格中心最多幾格
  var DIRS = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];   // 0 下、1 右下、2 右、3 右上、4 上、5 左上、6 左、7 左下

  // ───────── 亂數 ─────────
  function mulberry(a) { return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function rnd(s) { s.rng = (s.rng + 0x6D2B79F5) >>> 0; var t = s.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function rint(s, a, b) { return a + Math.floor(rnd(s) * (b - a + 1)); }
  function fail(code, msg) { return { ok: false, code: code, msg: msg }; }

  // ───────── 地圖生成 ─────────
  function blankMap(w, h, fill) { var g = new Array(w * h); for (var i = 0; i < g.length; i++) g[i] = fill; return { w: w, h: h, g: g, o: {}, soil: {} }; }
  function put(m, x, y, o) { m.o[y * m.w + x] = o; return o; }
  function rect(m, x0, y0, x1, y1, v) { for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) if (x >= 0 && y >= 0 && x < m.w && y < m.h) m.g[y * m.w + x] = v; }

  function genFarm(type, seed) {
    var T = D.FARM_TYPES[type] || D.FARM_TYPES.field, R = mulberry(seed ^ 0x5F3759DF), m = blankMap(FW, FH, G.GRASS), x, y;
    m.water = T.water === 'sea' ? 'pond' : T.water;
    var keep = {};   // 不放雜物的格子
    function reserve(x0, y0, x1, y1) { for (var yy = y0; yy <= y1; yy++) for (var xx = x0; xx <= x1; xx++) keep[yy * FW + xx] = 1; }
    rect(m, 0, 0, FW - 1, 1, G.CLIFF);
    if (type === 'valley') {   // 山壁往裡多長一些
      for (y = 2; y < FH; y++) { var d = 2 + Math.round(1.5 + 1.5 * Math.sin(y * 0.45)); rect(m, 0, y, d, y, G.CLIFF); }
      for (x = 0; x < FW; x++) { var d2 = Math.round(1 + 1.2 * Math.sin(x * 0.3 + 1)); if (x < 18 || x > 32) rect(m, x, 2, x, 2 + d2, G.CLIFF); }
    }
    // 水
    if (T.water === 'pond') {
      var cx = type === 'sakura' ? 40 : 12, cy = type === 'sakura' ? 11 : 29, rx = type === 'sakura' ? 4.6 : 5.4, ry = type === 'sakura' ? 3.2 : 3.6;
      for (y = 0; y < FH; y++) for (x = 0; x < FW; x++) { var dx = (x - cx) / rx, dy = (y - cy) / ry; if (dx * dx + dy * dy <= 1) m.g[y * FW + x] = G.WATER; }
      reserve(Math.floor(cx - rx - 1), Math.floor(cy - ry - 1), Math.ceil(cx + rx + 1), Math.ceil(cy + ry + 1));
      if (type === 'forest') { for (y = 0; y < FH; y++) for (x = 0; x < FW; x++) { var ex = (x - 44) / 3.4, ey = (y - 30) / 2.6; if (ex * ex + ey * ey <= 1) m.g[y * FW + x] = G.WATER; } reserve(40, 26, 48, 33); }
    } else if (T.water === 'river') {
      var rxc = type === 'valley' ? 46 : 43;
      for (y = 2; y < FH; y++) { var off = Math.round(1.2 * Math.sin(y * 0.35)); rect(m, rxc + off, y, rxc + off + 2, y, G.WATER); reserve(rxc + off - 1, y, rxc + off + 3, y); }
      if (type === 'river') { for (x = 2; x < 40; x++) { var o2 = Math.round(1.1 * Math.sin(x * 0.4)); rect(m, x, 33 + o2, x, 34 + o2, G.WATER); reserve(x, 32 + o2, x, 35 + o2); } rect(m, 40, 32, 46, 35, G.WATER); rect(m, 24, 31, 25, 36, G.BRIDGE); }
    } else if (T.water === 'sea') {
      rect(m, 0, 31, FW - 1, 34, G.SAND); rect(m, 0, 35, FW - 1, FH - 1, G.SEA);
      for (x = 0; x < FW; x++) { if (Math.sin(x * 0.5) > 0.3) m.g[30 * FW + x] = G.SAND; if (Math.sin(x * 0.37 + 2) > 0.5) m.g[35 * FW + x] = G.SAND; }
      rect(m, 30, 35, 31, 37, G.BRIDGE);   // 小碼頭
      // 岸上再給一個小池塘，淡水魚也釣得到
      for (y = 0; y < FH; y++) for (x = 0; x < FW; x++) { var px = (x - 10) / 3.4, py = (y - 24) / 2.4; if (px * px + py * py <= 1) m.g[y * FW + x] = G.WATER; }
      reserve(5, 20, 15, 28);
    }
    // 家、路、田
    rect(m, 19, 2, 31, 9, G.GRASS);
    put(m, 22, 3, { k: 'house' });
    rect(m, 24, 7, 25, 19, G.PATH); rect(m, 24, 18, FW - 1, 19, G.PATH);
    for (x = 26; x < FW; x++) for (y = 18; y <= 19; y++) if (m.g[y * FW + x] === G.PATH && isWaterCol(m, x, y)) m.g[y * FW + x] = G.BRIDGE;
    put(m, 28, 7, { k: 'bin' }); put(m, 21, 7, { k: 'mailbox' }); put(m, 30, 6, { k: 'well' });
    rect(m, 8, 10, 20, 16, G.DIRT);
    put(m, 7, 9, { k: 'sign', text: '田' });
    reserve(6, 2, 32, 21); reserve(24, 17, FW - 1, 20);
    put(m, FW - 1, 18, { k: 'exit', to: { map: 'village', x: 1, y: 14, dir: 2 } });
    put(m, FW - 1, 19, { k: 'exit', to: { map: 'village', x: 1, y: 15, dir: 2 } });
    if (type === 'sakura') { [10, 14].forEach(function (yy) { put(m, 23, yy, { k: 'lantern' }); put(m, 26, yy, { k: 'lantern' }); }); [[20, 5], [29, 3], [33, 9], [36, 14], [45, 13], [35, 7]].forEach(function (p) { if (m.g[p[1] * FW + p[0]] === G.GRASS) put(m, p[0], p[1], { k: 'sakuratree', hp: 5 }); }); }
    // 邊界
    for (y = 2; y < FH; y++) [0, FW - 1].forEach(function (bx) { var i = y * FW + bx; if (m.g[i] === G.GRASS && !m.o[i]) put(m, bx, y, { k: (y % 3 === 0) ? 'pine' : 'bush', fixed: 1 }); });
    for (x = 1; x < FW - 1; x++) { var bi = (FH - 1) * FW + x; if (m.g[bi] === G.GRASS && !m.o[bi]) put(m, x, FH - 1, { k: (x % 4 === 0) ? 'pine' : 'bush', fixed: 1 }); }
    // 樹、石頭、雜草
    for (y = 2; y < FH - 1; y++) for (x = 1; x < FW - 1; x++) {
      var i2 = y * FW + x; if (m.g[i2] !== G.GRASS || m.o[i2] || keep[i2]) continue;
      var r = R(), near = m.o[i2 - 1] || m.o[i2 - FW] || m.o[i2 - FW - 1] || m.o[i2 - FW + 1];
      if (r < T.trees) { if (!near) put(m, x, y, { k: T.sakura && R() < 0.55 ? 'sakuratree' : ((type === 'forest' || type === 'valley') && R() < 0.35 ? 'pine' : 'tree'), hp: 5 }); }
      else if (r < T.trees + T.rocks) put(m, x, y, { k: 'rock', hp: 2 });
      else if (r < T.trees + T.rocks + 0.05) put(m, x, y, { k: 'weed', v: Math.floor(R() * 3) });
      else if (r < T.trees + T.rocks + 0.06) put(m, x, y, { k: 'log', hp: 2 });
      else if (r < T.trees + T.rocks + 0.09) put(m, x, y, { k: 'flower', v: Math.floor(R() * 4) });
    }
    // 田裡留幾株雜草和石頭，新手教學用得到
    [[10, 11, 'weed'], [13, 14, 'weed'], [17, 12, 'rock'], [19, 15, 'weed'], [9, 15, 'log']].forEach(function (p) { put(m, p[0], p[1], p[2] === 'weed' ? { k: 'weed', v: p[0] % 3 } : { k: p[2], hp: 2 }); });
    return m;
  }
  function isWaterCol(m, x, y) { for (var d = -3; d <= 3; d++) { var yy = y + d; if (yy >= 0 && yy < m.h && (m.g[yy * m.w + x] === G.WATER)) return true; } return false; }

  function genHouse() {
    var m = blankMap(HW, HH, G.FLOOR); m.indoor = 1;
    rect(m, 0, 0, HW - 1, 1, G.WALL); rect(m, 9, 2, 12, 5, G.TATAMI);
    put(m, 10, 2, { k: 'bed' }); put(m, 2, 2, { k: 'stove' }); put(m, 4, 2, { k: 'bench' }); put(m, 6, 2, { k: 'chest', inv: [], fixed: 1 });
    put(m, 8, 2, { k: 'shelf' }); put(m, 4, 5, { k: 'table' }); put(m, 5, 7, { k: 'rug' }); put(m, 1, 2, { k: 'plant' }); put(m, 12, 7, { k: 'lamp' });
    put(m, 6, 9, { k: 'exit', to: { map: 'farm', x: 24, y: 7, dir: 0 } }); put(m, 7, 9, { k: 'exit', to: { map: 'farm', x: 24, y: 7, dir: 0 } });
    return m;
  }

  function genVillage(seed) {
    var R = mulberry(seed ^ 0x1B873593), m = blankMap(VW, VH, G.GRASS), x, y; m.water = 'river';
    rect(m, 0, 0, VW - 1, 1, G.CLIFF);
    rect(m, 0, 25, VW - 1, 26, G.SAND); rect(m, 0, 27, VW - 1, VH - 1, G.SEA);
    for (x = 0; x < VW; x++) if (Math.sin(x * 0.45) > 0.2) m.g[24 * VW + x] = G.SAND;
    for (y = 2; y < 27; y++) { var off = Math.round(Math.sin(y * 0.4)); rect(m, 33 + off, y, 35 + off, y, G.WATER); }
    rect(m, 0, 14, VW - 1, 15, G.PATH);
    for (x = 30; x < 40; x++) for (y = 14; y <= 15; y++) if (isWaterCol(m, x, y)) m.g[y * VW + x] = G.BRIDGE;
    put(m, 7, 8, { k: 'shop_seed' }); rect(m, 9, 12, 9, 13, G.PATH);
    put(m, 22, 8, { k: 'shop_tackle' }); rect(m, 23, 12, 23, 13, G.PATH);
    put(m, 15, 11, { k: 'well' }); put(m, 12, 12, { k: 'sign', text: '種子行' }); put(m, 26, 12, { k: 'sign', text: '漁具' });
    [4, 12, 18, 28, 40].forEach(function (lx) { put(m, lx, 13, { k: 'lantern' }); });
    rect(m, 18, 16, 19, 26, G.PATH); rect(m, 18, 27, 19, 28, G.BRIDGE);   // 往海邊的小路與碼頭
    put(m, 0, 14, { k: 'exit', to: { map: 'farm', x: FW - 2, y: 18, dir: 6 } }); put(m, 0, 15, { k: 'exit', to: { map: 'farm', x: FW - 2, y: 19, dir: 6 } });
    for (y = 2; y < 24; y++) for (x = 1; x < VW - 1; x++) {
      var i = y * VW + x; if (m.g[i] !== G.GRASS || m.o[i]) continue;
      if (y >= 12 && y <= 17) continue; if (x >= 5 && x <= 28 && y >= 6 && y <= 13) continue; if (x >= 16 && x <= 21) continue; if (x >= 31 && x <= 37) continue;
      var r = R(), near = m.o[i - 1] || m.o[i - VW] || m.o[i - VW - 1] || m.o[i - VW + 1];
      if (r < 0.09) { if (!near) put(m, x, y, { k: R() < 0.4 ? 'sakuratree' : (R() < 0.3 ? 'pine' : 'tree'), fixed: 1 }); }
      else if (r < 0.13) put(m, x, y, { k: 'flower', v: Math.floor(R() * 4) });
      else if (r < 0.15) put(m, x, y, { k: 'bush', fixed: 1 });
    }
    for (y = 2; y < 25; y++) [VW - 1].forEach(function (bx) { var i = y * VW + bx; if (m.g[i] === G.GRASS && !m.o[i]) put(m, bx, y, { k: 'bush', fixed: 1 }); });
    return m;
  }

  // ───────── 衍生資料（擋路、門），不存檔 ─────────
  var cache = new WeakMap();
  function touch(m) { cache.delete(m); }
  function derived(m) {
    var c = cache.get(m); if (c) return c;
    var n = m.w * m.h, block = new Uint8Array(n), cover = {}, doors = {}, i;
    for (i = 0; i < n; i++) { var gv = m.g[i]; if (gv === G.WATER || gv === G.SEA || gv === G.WALL || gv === G.CLIFF || gv === G.VOID) block[i] = 1; }
    Object.keys(m.o).forEach(function (k) {
      var o = m.o[k], d = OBJ[o.k] || {}, w = d.w || 1, h = d.h || 1, x0 = k % m.w, y0 = Math.floor(k / m.w);
      for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) { var j = (y0 + yy) * m.w + x0 + xx; if (j < 0 || j >= n) continue; cover[j] = +k; if (d.block) block[j] = 1; }
      if (o.k === 'house') doors[(y0 + 3) * m.w + x0 + 2] = { kind: 'warp', to: { map: 'house', x: 6, y: 8, dir: 4 } };
      if (o.k === 'shop_seed') doors[(y0 + 3) * m.w + x0 + 2] = { kind: 'shop', shop: 'seed' };
      if (o.k === 'shop_tackle') doors[(y0 + 3) * m.w + x0 + 1] = { kind: 'shop', shop: 'tackle' };
      if (o.k === 'exit') doors[k] = { kind: 'warp', to: o.to };
    });
    c = { block: block, cover: cover, doors: doors }; cache.set(m, c); return c;
  }
  function inMap(m, x, y) { return x >= 0 && y >= 0 && x < m.w && y < m.h; }
  function walkable(s, map, x, y) { var m = s.maps[map]; return !!m && inMap(m, x, y) && !derived(m).block[y * m.w + x]; }
  function objAt(m, x, y) { if (!inMap(m, x, y)) return null; var k = derived(m).cover[y * m.w + x]; return k == null ? null : { key: k, o: m.o[k], x: k % m.w, y: Math.floor(k / m.w) }; }
  function doorAt(s, map, x, y) { var m = s.maps[map]; return (m && inMap(m, x, y) && derived(m).doors[y * m.w + x]) || null; }

  // ───────── 時間 ─────────
  function season(s) { return D.SEASONS[Math.floor(s.day / D.DAYS_PER_SEASON) % 4].id; }
  function clock(s) {
    var mm = Math.floor(s.min), h = Math.floor(mm / 60) % 24, mi = mm % 60, si = Math.floor(s.day / D.DAYS_PER_SEASON) % 4;
    return { year: Math.floor(s.day / (D.DAYS_PER_SEASON * 4)) + 1, season: D.SEASONS[si].id, seasonName: D.SEASONS[si].name, seasonTitle: D.SEASONS[si].title,
      dom: s.day % D.DAYS_PER_SEASON + 1, h: h, m: mi, text: (h < 10 ? '0' : '') + h + ':' + Math.floor(mi / 10) + '0', night: mm >= 1140 || mm < 360, weather: s.weather, weatherName: D.WEATHER[s.weather] };
  }
  function wet(w) { return w === 'rain' || w === 'storm' || w === 'snow'; }
  function rollWeather(s, day) {
    var se = D.SEASONS[Math.floor(day / D.DAYS_PER_SEASON) % 4].id, r = rnd(s);
    if (day % D.DAYS_PER_SEASON === 0) return 'sun';
    if (se === 'spring') return r < 0.18 ? 'rain' : r < 0.32 ? 'petal' : r < 0.37 ? 'fog' : 'sun';
    if (se === 'summer') return r < 0.14 ? 'rain' : r < 0.22 ? 'storm' : 'sun';
    if (se === 'fall') return r < 0.2 ? 'rain' : r < 0.26 ? 'storm' : r < 0.36 ? 'fog' : 'sun';
    return r < 0.4 ? 'snow' : r < 0.46 ? 'fog' : 'sun';
  }

  // ───────── 物品欄 ─────────
  function addItem(a, id, n, q) {
    var it = ITEMS[id]; if (!it || n <= 0) return n; q = q || 0; var i, sl;
    if (it.stack > 0) for (i = 0; i < a.inv.length && n > 0; i++) { sl = a.inv[i]; if (sl && sl.id === id && (sl.q || 0) === q && sl.n < it.stack) { var t = Math.min(n, it.stack - sl.n); sl.n += t; n -= t; } }
    for (i = 0; i < a.inv.length && n > 0; i++) if (!a.inv[i]) { var t2 = it.stack > 0 ? Math.min(n, it.stack) : 1; a.inv[i] = q ? { id: id, n: t2, q: q } : { id: id, n: t2 }; n -= t2; }
    return n;   // 放不下的數量
  }
  function count(a, id) { var c = 0; a.inv.forEach(function (sl) { if (sl && sl.id === id) c += sl.n; }); return c; }
  function hasRoom(a, id, q) { q = q || 0; var it = ITEMS[id]; return a.inv.some(function (sl) { return !sl || (it.stack > 0 && sl.id === id && (sl.q || 0) === q && sl.n < it.stack); }); }
  function takeSlot(a, i, n) { var sl = a.inv[i]; if (!sl || sl.n < n) return false; sl.n -= n; if (sl.n <= 0) a.inv[i] = null; return true; }
  function matches(id, key) {
    if (key.charAt(0) !== '@') return id === key; var it = ITEMS[id]; if (!it) return false;
    if (key === '@fish') return it.kind === 'fish'; if (key === '@forage') return it.kind === 'forage';
    if (key === '@veg') return it.kind === 'crop' && !CROPS[it.crop].flower; return false;
  }
  function countKey(a, key) { var c = 0; a.inv.forEach(function (sl) { if (sl && matches(sl.id, key)) c += sl.n; }); return c; }
  function takeKey(a, key, n) {   // 先用便宜的、品質低的
    var idx = []; a.inv.forEach(function (sl, i) { if (sl && matches(sl.id, key)) idx.push(i); });
    idx.sort(function (p, q) { return sellPrice(a.inv[p]) - sellPrice(a.inv[q]); });
    for (var j = 0; j < idx.length && n > 0; j++) { var sl = a.inv[idx[j]], t = Math.min(n, sl.n); sl.n -= t; n -= t; if (sl.n <= 0) a.inv[idx[j]] = null; }
    return n === 0;
  }
  function sellPrice(sl) { if (!sl) return 0; var it = ITEMS[sl.id]; return it && it.sell ? Math.floor(it.sell * D.QUALITY_MUL[sl.q || 0]) : 0; }
  function needOk(a, need) {   // 同一樣東西不能同時算進兩個條件：把條件照「指定的」先扣、再扣類別
    var have = {}; a.inv.forEach(function (sl) { if (sl) have[sl.id] = (have[sl.id] || 0) + sl.n; });
    var keys = Object.keys(need).sort(function (p, q) { return (p.charAt(0) === '@') - (q.charAt(0) === '@'); });
    for (var i = 0; i < keys.length; i++) { var k = keys[i], n = need[k];
      if (k.charAt(0) !== '@') { if ((have[k] || 0) < n) return false; have[k] -= n; continue; }
      Object.keys(have).forEach(function (id) { if (n > 0 && have[id] > 0 && matches(id, k)) { var t = Math.min(n, have[id]); have[id] -= t; n -= t; } });
      if (n > 0) return false; }
    return true;
  }
  function takeNeed(a, need) { Object.keys(need).sort(function (p, q) { return (p.charAt(0) === '@') - (q.charAt(0) === '@'); }).forEach(function (k) { takeKey(a, k, need[k]); }); }
  function recipeOk(s, actorId, kind, id) {
    var a = s.actors[actorId], r = (kind === 'craft' ? D.CRAFTS : D.RECIPES)[id]; if (!a || !r) return { ok: false, why: '沒有這個做法' };
    var lv = D.levelOf(a.xp[kind === 'craft' ? 'craft' : 'cook'] || 0);
    if (lv < r.lv) return { ok: false, why: (kind === 'craft' ? '製作' : '料理') + ' Lv.' + r.lv + ' 才會做', locked: true };
    if (!needOk(a, r.need)) return { ok: false, why: '材料不夠' };
    return { ok: true };
  }

  // ───────── 經驗 ─────────
  function gainXp(a, skill, n, ev) {
    var before = D.levelOf(a.xp[skill] || 0); a.xp[skill] = (a.xp[skill] || 0) + n; var after = D.levelOf(a.xp[skill]);
    if (after > before) ev.push({ t: 'level', actor: a.id, skill: skill, lv: after });
  }
  function spend(a, n) { a.energy = Math.max(0, +(a.energy - n).toFixed(2)); }

  // ───────── 世界 ─────────
  function newActor(o) {
    var inv = []; for (var i = 0; i < D.INV_SIZE; i++) inv.push(null);
    return { id: String(o.id), kind: o.kind === 'ai' ? 'ai' : 'player', name: String(o.name || '農夫').slice(0, 12), look: o.look || D.defaultLook(hash(String(o.id))), charId: o.charId || null,
      map: 'house', x: 10.5, y: 4.5, dir: 0, energy: D.MAX_ENERGY, inv: inv, slot: 0, xp: { farm: 0, fish: 0, forage: 0, cook: 0, craft: 0 }, water: ITEMS.can.cap, asleep: false, fishing: null };
  }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function newWorld(o) {
    o = o || {}; var seed = (o.seed == null ? 20261218 : o.seed) >>> 0, type = D.FARM_TYPES[o.type] ? o.type : 'field';
    var s = { v: 1, seed: seed, rng: seed ^ 0x9E3779B9, name: String(o.name || '我的田園').slice(0, 16), farmName: String(o.farmName || '小小田園').slice(0, 16), type: type,
      day: 0, min: D.DAY_START, weather: 'sun', tomorrow: 'sun', gold: 500, maps: { farm: genFarm(type, seed), house: genHouse(), village: genVillage(seed) },
      actors: {}, order: [], roles: {}, perm: { memberChest: true, memberBuild: false, memberInvite: false, adminSell: true, guestFarm: false },
      bin: [], stats: { earned: 0, shipped: {}, caught: {}, days: 0 }, lastSale: null, flags: {} };
    s.tomorrow = rollWeather(s, 1);
    var ow = o.owner || { id: 'p1', name: '農夫' }, a = addActor(s, { id: ow.id, kind: 'player', name: ow.name, look: ow.look, role: 'owner' });
    spawnForage(s);
    return s;
  }
  function addActor(s, o) {
    if (s.actors[o.id]) return s.actors[o.id];
    if (o.kind !== 'ai' && s.order.filter(function (id) { return s.actors[id].kind === 'player'; }).length >= D.MAX_PLAYERS) return null;
    if (s.order.length >= D.MAX_PLAYERS + 4) return null;
    var a = newActor(o); s.actors[a.id] = a; s.order.push(a.id);
    s.roles[a.id] = o.role || (s.order.length === 1 ? 'owner' : 'member');
    var n = s.order.length - 1; a.x = 8.5 + (n % 3); a.y = 5.5 + Math.floor(n / 3) % 3;
    ['hoe', 'can', 'axe', 'pick', 'scythe', 'rod'].forEach(function (t) { addItem(a, t, 1); });
    if (a.kind === 'player') addItem(a, 'seed_' + starterSeed(season(s)), 15);
    return a;
  }
  function starterSeed(se) { return ({ spring: 'turnip', summer: 'tomato', fall: 'eggplant', winter: 'spinach' })[se]; }
  function removeActor(s, id) { if (!s.actors[id] || s.roles[id] === 'owner') return false; delete s.actors[id]; delete s.roles[id]; s.order = s.order.filter(function (x) { return x !== id; }); return true; }

  // 權限（對照規格的共享農場權限表）
  function can(s, id, what) {
    var r = s.roles[id] || 'guest', p = s.perm;
    if (r === 'owner') return true;
    if (what === 'farm') return r !== 'guest' || !!p.guestFarm;
    if (what === 'chest') return r === 'admin' || (r === 'member' && !!p.memberChest);
    if (what === 'build') return r === 'admin' || (r === 'member' && !!p.memberBuild);
    if (what === 'sell') return r === 'admin' && !!p.adminSell;
    if (what === 'invite') return r === 'admin' || (r === 'member' && !!p.memberInvite);
    return false;
  }

  // ───────── 每天早上 ─────────
  function freeTiles(m, ground, limit, s) {
    var out = [], dv = derived(m);
    for (var i = 0; i < m.g.length; i++) if (m.g[i] === ground && !dv.cover[i] && !m.soil[i]) out.push(i);
    var pick = []; while (pick.length < limit && out.length) pick.push(out.splice(Math.floor(rnd(s) * out.length), 1)[0]); return pick;
  }
  function spawnForage(s) {
    var se = season(s), ids = Object.keys(ITEMS).filter(function (id) { var it = ITEMS[id]; return it.kind === 'forage' && it.seasons.indexOf(se) >= 0; });
    var land = ids.filter(function (id) { return !ITEMS[id].beach; }), beach = ids.filter(function (id) { return ITEMS[id].beach; });
    ['farm', 'village'].forEach(function (mk) {
      var m = s.maps[mk], have = 0; Object.keys(m.o).forEach(function (k) { if (m.o[k].k === 'forage') have++; });
      var cap = mk === 'farm' ? (s.type === 'forest' ? 12 : 6) : 7, add = Math.max(0, Math.min(3, cap - have));
      if (land.length) freeTiles(m, G.GRASS, add, s).forEach(function (i) { m.o[i] = { k: 'forage', item: land[Math.floor(rnd(s) * land.length)] }; });
      if (beach.length && have < cap) freeTiles(m, G.SAND, 1 + (s.type === 'beach' && mk === 'farm' ? 1 : 0), s).forEach(function (i) { m.o[i] = { k: 'forage', item: beach[0] }; });
      touch(m);
    });
  }
  function spawnDebris(s) {
    var m = s.maps.farm, n = 0; Object.keys(m.o).forEach(function (k) { var kk = m.o[k].k; if (kk === 'weed' || kk === 'rock' || kk === 'log') n++; });
    if (n > 70) return;
    freeTiles(m, G.GRASS, 2, s).forEach(function (i) {
      var x = i % m.w, y = Math.floor(i / m.w); if (x > 5 && x < 33 && y < 22) return;   // 家和田附近不長
      var r = rnd(s); m.o[i] = r < 0.55 ? { k: 'weed', v: Math.floor(rnd(s) * 3) } : r < 0.8 ? { k: 'rock', hp: 2 } : r < 0.93 ? { k: 'log', hp: 2 } : { k: 'tree', hp: 5 };
    });
    touch(m);
  }
  function endDay(s, forced) {
    var ev = [], m = s.maps.farm, se0 = season(s), total = 0, items = [];
    // 出貨箱
    s.bin.forEach(function (sl) { var p = sellPrice(sl) * sl.n; total += p; items.push({ id: sl.id, n: sl.n, q: sl.q || 0, gold: p }); s.stats.shipped[sl.id] = (s.stats.shipped[sl.id] || 0) + sl.n; });
    s.bin = []; s.gold += total; s.stats.earned += total; s.lastSale = { day: s.day, total: total, items: items };
    // 作物長大（今天有澆到水的才長）
    Object.keys(m.soil).forEach(function (k) {
      var so = m.soil[k], c = so.c; if (!c || c.dead) return; var def = CROPS[c.id];
      if (!so.w) return;
      if (c.st === 4) return;
      c.d++;
      if (c.st === 5) { if (c.d >= def.regrow) { c.st = 4; c.d = 0; } }
      else if (c.d >= def.days[c.st]) { c.st++; c.d = 0; }
    });
    // 換日
    s.day++; s.stats.days++; s.min = D.DAY_START; s.weather = s.tomorrow; s.tomorrow = rollWeather(s, s.day + 1);
    var se = season(s), w = wet(s.weather);
    if (se !== se0) {   // 換季：肥料沒了、不是這一季的作物枯掉、上一季的採集物消失
      Object.keys(s.maps).forEach(function (mk) { var mm = s.maps[mk]; Object.keys(mm.o).forEach(function (k) { if (mm.o[k].k === 'forage') delete mm.o[k]; }); touch(mm); });
      Object.keys(m.soil).forEach(function (k) { var so = m.soil[k]; so.f = 0; if (so.c && CROPS[so.c.id].seasons.indexOf(se) < 0) so.c.dead = 1; });
      ev.push({ t: 'season', season: se });
    }
    // 烏鴉：田夠大又沒有稻草人看著的作物，有一點點機率被吃
    var crops = Object.keys(m.soil).filter(function (k) { return m.soil[k].c && !m.soil[k].c.dead; });
    if (crops.length >= 12) {
      var scare = Object.keys(m.o).filter(function (k) { return m.o[k].k === 'scarecrow'; }).map(function (k) { return [k % m.w, Math.floor(k / m.w)]; }), eaten = 0;
      crops.forEach(function (k) { var x = k % m.w, y = Math.floor(k / m.w); if (eaten >= 2) return; if (scare.some(function (p) { return Math.abs(p[0] - x) + Math.abs(p[1] - y) <= 8; })) return; if (rnd(s) < 0.015) { delete m.soil[k].c; eaten++; } });
      if (eaten) ev.push({ t: 'crow', n: eaten });
    }
    // 水：雨雪天整片田都濕；晴天只剩灑水器澆的
    Object.keys(m.soil).forEach(function (k) { m.soil[k].w = w ? 1 : 0; });
    if (!w) Object.keys(m.o).forEach(function (k) { if (m.o[k].k !== 'sprinkler') return; var x = k % m.w, y = Math.floor(k / m.w); [[0, 1], [1, 0], [0, -1], [-1, 0]].forEach(function (d) { var so = m.soil[(y + d[1]) * m.w + x + d[0]]; if (so) so.w = 1; }); });
    // 沒種東西的田放太久會長回草地
    Object.keys(m.soil).forEach(function (k) { var so = m.soil[k]; if (so.c || so.f) { so.idle = 0; return; } so.idle = (so.idle || 0) + 1; if (so.idle >= 4 && rnd(s) < 0.35) delete m.soil[k]; });
    spawnForage(s); spawnDebris(s);
    s.order.forEach(function (id) {
      var a = s.actors[id], slept = a.asleep; a.asleep = false; a.fishing = null;
      a.energy = slept ? D.MAX_ENERGY : Math.round(D.MAX_ENERGY * 0.5);
      if (!slept) { a.map = 'house'; a.x = 9.5; a.y = 4.5 + (s.order.indexOf(id) % 3); a.dir = 0; }
    });
    ev.push({ t: 'day', day: s.day, weather: s.weather, forced: !!forced, sale: s.lastSale });
    return ev;
  }
  function tick(s, minutes) {
    s.min += minutes;
    if (s.min >= D.DAY_END) return endDay(s, true);
    return [];
  }

  // ───────── 魚 ─────────
  function waterKind(s, map, x, y) { var m = s.maps[map], gv = m.g[y * m.w + x]; return gv === G.SEA ? 'sea' : gv === G.WATER ? (m.water || 'pond') : null; }
  function fishPool(s, water, lv, bait) {
    var se = season(s), mm = s.min, out = [];
    Object.keys(FISH).forEach(function (id) {
      var f = FISH[id]; if (f.water.indexOf(water) < 0) return; if (f.seasons.length && f.seasons.indexOf(se) < 0) return;
      if (mm < f.time[0] || mm >= f.time[1]) return; if (f.weather && f.weather.indexOf(s.weather) < 0) return;
      var w = f.w; if (f.w <= 2) w *= 1 + lv * 0.25 + (bait ? 0.5 : 0);
      out.push({ id: id, w: w });
    });
    return out;
  }

  // ───────── 動作 ─────────
  function near(a, x, y) { return Math.abs(a.x - (x + 0.5)) <= REACH && Math.abs(a.y - (y + 0.5)) <= REACH; }
  function act(s, id, A) {
    var a = s.actors[id]; if (!a) return fail('NOACTOR', '這個人不在農場裡');
    if (!A || typeof A.t !== 'string') return fail('BAD', '看不懂的動作');
    var fn = ACTS[A.t]; if (!fn) return fail('BAD', '看不懂的動作');
    if (a.asleep && A.t !== 'wake') return fail('ASLEEP', '正在睡覺');
    var ev = [], r = fn(s, a, A, ev);
    if (r) return r;
    return { ok: true, ev: ev };
  }
  var ACTS = {
    move: function (s, a, A) {
      var m = s.maps[a.map], x = +A.x, y = +A.y; if (!isFinite(x) || !isFinite(y)) return fail('BAD', '位置不對');
      if (Math.abs(x - a.x) > 3 || Math.abs(y - a.y) > 3) return fail('FAR', '一次走太遠了');
      if (!walkable(s, a.map, Math.floor(x), Math.floor(y))) return fail('BLOCK', '走不過去');
      a.x = x; a.y = y; if (A.dir != null) a.dir = (A.dir | 0) & 7; if (a.fishing) a.fishing = null;
    },
    face: function (s, a, A) { a.dir = (A.dir | 0) & 7; },
    slot: function (s, a, A) { var i = A.i | 0; if (i < 0 || i >= D.HOTBAR) return fail('BAD', '沒有這一格'); a.slot = i; },
    swap: function (s, a, A) { var i = A.a | 0, j = A.b | 0; if (i < 0 || j < 0 || i >= a.inv.length || j >= a.inv.length) return fail('BAD', '沒有這一格'); var t = a.inv[i]; a.inv[i] = a.inv[j]; a.inv[j] = t; },
    trash: function (s, a, A) { var sl = a.inv[A.i | 0]; if (!sl) return fail('EMPTY', '這一格是空的'); if (ITEMS[sl.id].kind === 'tool') return fail('TOOL', '工具不能丟'); a.inv[A.i | 0] = null; },
    warp: function (s, a, A, ev) {
      var x = A.x | 0, y = A.y | 0, d = doorAt(s, a.map, x, y); if (!d || d.kind !== 'warp') return fail('NODOOR', '這裡沒有門');
      if (!near(a, x, y)) return fail('FAR', '太遠了');
      a.map = d.to.map; a.x = d.to.x + 0.5; a.y = d.to.y + 0.5; a.dir = d.to.dir || 0; a.fishing = null;
      ev.push({ t: 'warp', actor: a.id, map: a.map });
    },
    use: function (s, a, A, ev) {
      var x = A.x | 0, y = A.y | 0, m = s.maps[a.map]; if (!inMap(m, x, y)) return fail('OUT', '超出地圖');
      if (!near(a, x, y)) return fail('FAR', '太遠了');
      var sl = a.inv[a.slot]; if (!sl) return fail('EMPTY', '手上沒有東西');
      var it = ITEMS[sl.id], i = y * m.w + x, gv = m.g[i], hit = objAt(m, x, y), so = m.soil[i], onFarm = a.map === 'farm';
      function tired(n) { if (a.energy < n) return fail('TIRED', '太累了，吃點東西或去睡覺吧'); spend(a, n); return null; }
      if (it.kind === 'tool' || it.kind === 'seed' || it.kind === 'fert' || it.kind === 'place') { if (onFarm && !can(s, a.id, 'farm')) return fail('PERM', '訪客不能動這座農場'); }
      var e;
      if (sl.id === 'hoe') {
        if (!onFarm) return fail('NOFARM', '這裡不能耕種');
        if (hit) return fail('BLOCKED', '上面有東西'); if (so) return fail('ALREADY', '這裡已經是田了');
        if (gv !== G.GRASS && gv !== G.DIRT) return fail('GROUND', '這種地翻不動');
        if ((e = tired(2))) return e;
        m.soil[i] = { w: wet(s.weather) ? 1 : 0, f: 0 }; ev.push({ t: 'till', x: x, y: y, actor: a.id }); return;
      }
      if (sl.id === 'can') {
        if (gv === G.WATER || gv === G.SEA || (hit && hit.o.k === 'well')) { a.water = ITEMS.can.cap; ev.push({ t: 'refill', actor: a.id }); return; }
        if (a.water <= 0) return fail('NOWATER', '澆水壺空了，去水邊或井邊裝水');
        if (!so) return fail('NOSOIL', '這裡不是田');
        if ((e = tired(1))) return e;
        a.water--; so.w = 1; ev.push({ t: 'water', x: x, y: y, actor: a.id }); return;
      }
      if (sl.id === 'scythe') {
        if (so && so.c && so.c.dead) { delete so.c; ev.push({ t: 'clear', x: x, y: y }); return; }
        if (hit && hit.o.k === 'weed') { delete m.o[hit.key]; touch(m); var nf = rnd(s) < 0.7 ? 1 : 2; give(s, a, 'fiber', nf, 0, ev); gainXp(a, 'forage', 1, ev); ev.push({ t: 'cut', x: x, y: y }); return; }
        if (hit && hit.o.k === 'flower') { delete m.o[hit.key]; touch(m); ev.push({ t: 'cut', x: x, y: y }); return; }
        return fail('NOTHING', '這裡沒有草可以割');
      }
      if (sl.id === 'axe') {
        if (!hit) return fail('NOTHING', '這裡沒有可以砍的');
        var k = hit.o.k;
        if (hit.o.fixed) return fail('FIXED', '這個不能動');
        if (k === 'tree' || k === 'sakuratree' || k === 'pine') {
          if ((e = tired(2))) return e; hit.o.hp = (hit.o.hp || 5) - 1; ev.push({ t: 'chop', x: hit.x, y: hit.y, actor: a.id });
          if (hit.o.hp <= 0) { m.o[hit.key] = { k: 'stump', hp: 2 }; touch(m); give(s, a, 'wood', rint(s, 6, 10), 0, ev); if (rnd(s) < 0.5) give(s, a, 'sap', rint(s, 1, 2), 0, ev); if (k === 'sakuratree' && season(s) === 'spring') give(s, a, 'sakura', 2, 0, ev); gainXp(a, 'forage', 8, ev); ev.push({ t: 'fell', x: hit.x, y: hit.y }); }
          return;
        }
        if (k === 'stump' || k === 'log') { if ((e = tired(2))) return e; hit.o.hp = (hit.o.hp || 2) - 1; ev.push({ t: 'chop', x: hit.x, y: hit.y, actor: a.id }); if (hit.o.hp <= 0) { delete m.o[hit.key]; touch(m); give(s, a, 'wood', k === 'log' ? rint(s, 3, 5) : 2, 0, ev); gainXp(a, 'forage', 3, ev); } return; }
        if (k === 'weed') { delete m.o[hit.key]; touch(m); ev.push({ t: 'cut', x: x, y: y }); return; }
        if (k === 'chest' || k === 'scarecrow' || k === 'sprinkler') return pickUp(s, a, m, hit, ev);
        return fail('NOTHING', '斧頭砍不動這個');
      }
      if (sl.id === 'pick') {
        if (hit && hit.o.fixed) return fail('FIXED', '這個不能動');
        if (hit && (hit.o.k === 'rock' || hit.o.k === 'bigrock')) {
          if ((e = tired(2))) return e; hit.o.hp = (hit.o.hp || (hit.o.k === 'rock' ? 2 : 6)) - 1; ev.push({ t: 'crack', x: hit.x, y: hit.y, actor: a.id });
          if (hit.o.hp <= 0) { delete m.o[hit.key]; touch(m); give(s, a, 'stone', hit.o.k === 'rock' ? rint(s, 2, 4) : rint(s, 8, 12), 0, ev); gainXp(a, 'forage', 3, ev); }
          return;
        }
        if (hit && (hit.o.k === 'chest' || hit.o.k === 'scarecrow' || hit.o.k === 'sprinkler')) return pickUp(s, a, m, hit, ev);
        if (so) { if (so.c && !so.c.dead && so.c.st > 0) return fail('CROP', '上面還有作物'); if ((e = tired(1))) return e; delete m.soil[i]; ev.push({ t: 'untill', x: x, y: y }); return; }
        return fail('NOTHING', '這裡沒有可以敲的');
      }
      if (sl.id === 'rod') return fail('CAST', '釣竿要用拋的');
      if (it.kind === 'seed') {
        if (!so) return fail('NOSOIL', '要先用鋤頭翻成田'); if (so.c) return fail('ALREADY', '這格已經種了');
        var cd = CROPS[it.crop]; if (cd.seasons.indexOf(season(s)) < 0) return fail('SEASON', cd.name + '這個季節種不活');
        takeSlot(a, a.slot, 1); so.c = { id: it.crop, st: 0, d: 0 }; so.idle = 0; gainXp(a, 'farm', 1, ev); ev.push({ t: 'plant', x: x, y: y, crop: it.crop, actor: a.id }); return;
      }
      if (it.kind === 'fert') {
        if (!so) return fail('NOSOIL', '肥料要撒在田裡'); if (so.f) return fail('ALREADY', '這格已經施過肥了');
        if (so.c && so.c.st > 1) return fail('LATE', '作物已經長大了，來不及施肥');
        takeSlot(a, a.slot, 1); so.f = it.q; ev.push({ t: 'fert', x: x, y: y, actor: a.id }); return;
      }
      if (it.kind === 'place') {
        if (!onFarm) return fail('NOFARM', '只能放在自己的農場'); if (!can(s, a.id, 'build')) return fail('PERM', '你沒有建造的權限');
        if (hit || so || derived(m).block[i] || derived(m).doors[i]) return fail('BLOCKED', '這裡放不下'); if (gv !== G.GRASS && gv !== G.DIRT && gv !== G.SAND) return fail('GROUND', '這裡放不下');
        if (s.order.some(function (oid) { var b = s.actors[oid]; return b.map === a.map && Math.floor(b.x) === x && Math.floor(b.y) === y; })) return fail('BLOCKED', '有人站在這裡');
        takeSlot(a, a.slot, 1); m.o[i] = sl.id === 'chest' ? { k: 'chest', inv: [] } : { k: sl.id }; touch(m); ev.push({ t: 'place', x: x, y: y, k: sl.id, actor: a.id }); return;
      }
      if (it.eat) return ACTS.eat(s, a, { i: a.slot }, ev);
      return fail('NOUSE', '這個東西不能這樣用');
    },
    interact: function (s, a, A, ev) {
      var x = A.x | 0, y = A.y | 0, m = s.maps[a.map]; if (!inMap(m, x, y)) return fail('OUT', '超出地圖');
      if (!near(a, x, y)) return fail('FAR', '太遠了');
      var i = y * m.w + x, so = m.soil[i], hit = objAt(m, x, y), door = doorAt(s, a.map, x, y);
      if (so && so.c && !so.c.dead && so.c.st === 4) {
        if (a.map === 'farm' && !can(s, a.id, 'farm')) return fail('PERM', '訪客不能採收');
        var c = so.c, def = CROPS[c.id], lv = D.levelOf(a.xp.farm), f = so.f || 0, r = rnd(s), q = 0;
        var pR = f >= 2 ? 0.02 + 0.01 * lv : 0, pG = 0.02 + 0.015 * lv + 0.08 * f, pS = 0.08 + 0.03 * lv + 0.12 * f;
        if (r < pR) q = 3; else if (r < pR + pG) q = 2; else if (r < pR + pG + pS) q = 1;
        if (!hasRoom(a, c.id, q)) return fail('FULL', '背包滿了');
        var n = (def.yield || 1) + (def.extra && rnd(s) < def.extra ? 1 : 0);
        addItem(a, c.id, n, q); gainXp(a, 'farm', def.xp, ev);
        if (def.regrow) { c.st = 5; c.d = 0; } else { delete so.c; so.f = so.f; }
        ev.push({ t: 'harvest', x: x, y: y, item: c.id, n: n, q: q, actor: a.id }); return;
      }
      if (hit && hit.o.k === 'forage') {
        var fid = hit.o.item; if (!hasRoom(a, fid, 0)) return fail('FULL', '背包滿了');
        var fq = rnd(s) < 0.05 + 0.04 * D.levelOf(a.xp.forage) ? 1 : 0; addItem(a, fid, 1, fq); delete m.o[hit.key]; touch(m); gainXp(a, 'forage', 5, ev);
        ev.push({ t: 'pick', x: x, y: y, item: fid, n: 1, q: fq, actor: a.id }); return;
      }
      if (door && door.kind === 'shop') {
        var sh = D.SHOPS[door.shop]; if (s.min < sh.hours[0] || s.min >= sh.hours[1]) return fail('CLOSED', sh.name + '現在沒開（' + hhmm(sh.hours[0]) + '–' + hhmm(sh.hours[1]) + '）');
        ev.push({ t: 'open', ui: 'shop', shop: door.shop }); return;
      }
      if (door && door.kind === 'warp') return ACTS.warp(s, a, A, ev);
      if (hit) {
        var k = hit.o.k;
        if (k === 'bin') { ev.push({ t: 'open', ui: 'bin' }); return; }
        if (k === 'chest') { if (!can(s, a.id, 'chest')) return fail('PERM', '你沒有開共享倉庫的權限'); ev.push({ t: 'open', ui: 'chest', map: a.map, key: hit.key }); return; }
        if (k === 'bed') { ev.push({ t: 'open', ui: 'bed' }); return; }
        if (k === 'stove') { ev.push({ t: 'open', ui: 'cook' }); return; }
        if (k === 'bench') { ev.push({ t: 'open', ui: 'craft' }); return; }
        if (k === 'sign') { ev.push({ t: 'say', text: hit.o.text || '' }); return; }
        if (k === 'mailbox') { ev.push({ t: 'open', ui: 'mail' }); return; }
        if (k === 'well') { a.water = ITEMS.can.cap; ev.push({ t: 'refill', actor: a.id }); return; }
      }
      var other = null; s.order.forEach(function (oid) { var b = s.actors[oid]; if (oid !== a.id && b.map === a.map && Math.floor(b.x) === x && Math.floor(b.y) === y) other = b; });
      if (other) { ev.push({ t: 'talk', to: other.id }); return; }
      return fail('NOTHING', '這裡沒有可以互動的');
    },
    eat: function (s, a, A, ev) {
      var sl = a.inv[A.i | 0]; if (!sl) return fail('EMPTY', '這一格是空的'); var it = ITEMS[sl.id]; if (!it.eat) return fail('NOEAT', '這個不能吃');
      if (a.energy >= D.MAX_ENERGY) return fail('FULLENERGY', '體力是滿的');
      var gain = Math.round(it.eat * (1 + 0.15 * (sl.q || 0))); takeSlot(a, A.i | 0, 1); a.energy = Math.min(D.MAX_ENERGY, a.energy + gain); ev.push({ t: 'eat', actor: a.id, item: sl.id, gain: gain });
    },
    ship: function (s, a, A, ev) {
      if (!can(s, a.id, 'farm')) return fail('PERM', '訪客不能出貨');
      var i = A.i | 0, sl = a.inv[i], n = Math.max(1, A.n | 0); if (!sl) return fail('EMPTY', '這一格是空的'); if (!ITEMS[sl.id].sell) return fail('NOSELL', '這個賣不掉'); n = Math.min(n, sl.n);
      var q = sl.q || 0, ex = null; s.bin.forEach(function (b) { if (b.id === sl.id && (b.q || 0) === q) ex = b; });
      if (ex) ex.n += n; else s.bin.push(q ? { id: sl.id, n: n, q: q } : { id: sl.id, n: n });
      takeSlot(a, i, n); ev.push({ t: 'ship', item: sl.id, n: n, actor: a.id });
    },
    unship: function (s, a, A, ev) {
      var b = s.bin[A.i | 0]; if (!b) return fail('EMPTY', '箱子裡沒有這個'); if (!hasRoom(a, b.id, b.q)) return fail('FULL', '背包滿了');
      var left = addItem(a, b.id, b.n, b.q); if (left > 0) b.n = left; else s.bin.splice(A.i | 0, 1);
    },
    chest: function (s, a, A, ev) {
      if (!can(s, a.id, 'chest')) return fail('PERM', '你沒有開共享倉庫的權限');
      var m = s.maps[A.map || a.map], o = m && m.o[A.key]; if (!o || o.k !== 'chest') return fail('NOCHEST', '箱子不見了');
      if (a.kind === 'player' && (A.map || a.map) !== a.map) return fail('FAR', '太遠了');
      if (A.op === 'put') {
        var sl = a.inv[A.i | 0], n = Math.max(1, A.n | 0); if (!sl) return fail('EMPTY', '這一格是空的'); if (ITEMS[sl.id].kind === 'tool') return fail('TOOL', '工具隨身帶著就好'); n = Math.min(n, sl.n);
        var q = sl.q || 0, ex = null; o.inv.forEach(function (b) { if (b.id === sl.id && (b.q || 0) === q) ex = b; });
        if (!ex && o.inv.length >= 36) return fail('FULL', '箱子滿了');
        if (ex) ex.n += n; else o.inv.push(q ? { id: sl.id, n: n, q: q } : { id: sl.id, n: n }); takeSlot(a, A.i | 0, n); ev.push({ t: 'store', item: sl.id, n: n, actor: a.id });
      } else {
        var b2 = o.inv[A.i | 0]; if (!b2) return fail('EMPTY', '箱子裡沒有這個'); var want = Math.min(Math.max(1, A.n | 0 || b2.n), b2.n);
        if (!hasRoom(a, b2.id, b2.q)) return fail('FULL', '背包滿了'); var left = addItem(a, b2.id, want, b2.q); b2.n -= (want - left); if (b2.n <= 0) o.inv.splice(A.i | 0, 1);
      }
    },
    buy: function (s, a, A, ev) {
      var sh = D.SHOPS[A.shop], n = Math.max(1, A.n | 0); if (!sh) return fail('NOSHOP', '沒有這家店');
      if (s.min < sh.hours[0] || s.min >= sh.hours[1]) return fail('CLOSED', sh.name + '打烊了');
      if (a.kind === 'player' && a.map !== 'village') return fail('FAR', '要到店門口才能買');
      if (sh.stock(season(s)).indexOf(A.item) < 0) return fail('NOSTOCK', '這裡沒有賣這個'); var it = ITEMS[A.item], cost = it.buy * n;
      if (s.roles[a.id] === 'guest') return fail('PERM', '訪客不能用農場的錢');
      if (s.gold < cost) return fail('GOLD', '金幣不夠'); if (!hasRoom(a, A.item, 0)) return fail('FULL', '背包滿了');
      var left = addItem(a, A.item, n, 0); s.gold -= it.buy * (n - left); ev.push({ t: 'buy', item: A.item, n: n - left, gold: it.buy * (n - left), actor: a.id });
    },
    sell: function (s, a, A, ev) {
      var sh = D.SHOPS[A.shop]; if (!sh) return fail('NOSHOP', '沒有這家店'); if (s.min < sh.hours[0] || s.min >= sh.hours[1]) return fail('CLOSED', sh.name + '打烊了');
      if (a.kind === 'player' && a.map !== 'village') return fail('FAR', '要到店門口才能賣');
      if (s.roles[a.id] === 'guest') return fail('PERM', '訪客不能賣農場的東西');
      var i = A.i | 0, sl = a.inv[i], n = Math.max(1, A.n | 0); if (!sl) return fail('EMPTY', '這一格是空的'); var p = sellPrice(sl); if (!p) return fail('NOSELL', '這個賣不掉'); n = Math.min(n, sl.n);
      takeSlot(a, i, n); s.gold += p * n; s.stats.earned += p * n; s.stats.shipped[sl.id] = (s.stats.shipped[sl.id] || 0) + n; ev.push({ t: 'sold', item: sl.id, n: n, gold: p * n, actor: a.id });
    },
    cook: function (s, a, A, ev) { return make(s, a, 'cook', A.id, ev); },
    craft: function (s, a, A, ev) { return make(s, a, 'craft', A.id, ev); },
    cast: function (s, a, A, ev) {
      var sl = a.inv[a.slot]; if (!sl || sl.id !== 'rod') return fail('NOROD', '要先拿著釣竿');
      var x = A.x | 0, y = A.y | 0, m = s.maps[a.map]; if (!inMap(m, x, y)) return fail('OUT', '拋到外面去了');
      if (Math.abs(a.x - (x + 0.5)) > 5.6 || Math.abs(a.y - (y + 0.5)) > 5.6) return fail('FAR', '拋不了那麼遠');
      var wk = waterKind(s, a.map, x, y); if (!wk) return fail('NOWATER', '浮標沒有落在水裡');
      if (a.energy < 3) return fail('TIRED', '太累了，吃點東西或去睡覺吧'); spend(a, 3);
      var bait = count(a, 'bait') > 0; if (bait) takeKey(a, 'bait', 1);
      var lv = D.levelOf(a.xp.fish), pool = fishPool(s, wk, lv, bait), tot = 0, r, pickId = wk === 'sea' ? 'sardine' : 'crucian';
      pool.forEach(function (p) { tot += p.w; }); r = rnd(s) * tot; for (var j = 0; j < pool.length; j++) { r -= pool[j].w; if (r <= 0) { pickId = pool[j].id; break; } }
      var wait = Math.round((bait ? 1200 : 2200) + rnd(s) * (bait ? 2200 : 4200));
      a.fishing = { fish: pickId, x: x, y: y, min: s.min };
      ev.push({ t: 'bite', actor: a.id, x: x, y: y, fish: pickId, diff: FISH[pickId].diff, wait: wait, water: wk });
    },
    reel: function (s, a, A, ev) {
      var f = a.fishing; if (!f) return fail('NOFISH', '沒有魚上鉤'); a.fishing = null;
      if (!A.ok) { ev.push({ t: 'escape', actor: a.id, fish: f.fish }); return; }
      var lv = D.levelOf(a.xp.fish), r = rnd(s), q = 0; if (A.perfect && r < 0.25 + 0.05 * lv) q = 2; else if (r < 0.2 + 0.06 * lv + (A.perfect ? 0.4 : 0)) q = 1;
      if (!hasRoom(a, f.fish, q)) return fail('FULL', '背包滿了，魚游走了');
      addItem(a, f.fish, 1, q); s.stats.caught[f.fish] = (s.stats.caught[f.fish] || 0) + 1; gainXp(a, 'fish', 6 + FISH[f.fish].diff * 4, ev);
      ev.push({ t: 'catch', actor: a.id, fish: f.fish, q: q, first: s.stats.caught[f.fish] === 1 });
    },
    sleep: function (s, a, A, ev) {
      if (a.kind === 'player' && a.map !== 'house') return fail('NOBED', '要回家躺在床上才能睡');
      a.asleep = true; a.fishing = null; ev.push({ t: 'asleep', actor: a.id });
      var awake = s.order.filter(function (id) { var b = s.actors[id]; return b.kind === 'player' && !b.asleep && !b.away; });
      if (!awake.length) { s.order.forEach(function (id) { s.actors[id].asleep = true; }); endDay(s, false).forEach(function (e) { ev.push(e); }); }
      else ev.push({ t: 'waiting', n: awake.length });
    },
    wake: function (s, a) { a.asleep = false; },
    note: function (s, a, A) { if (A.k === 'tut') a.tut = Math.max(a.tut | 0, A.v | 0); else if (A.k === 'look' && A.v && typeof A.v === 'object') a.look = A.v; else if (A.k === 'away') a.away = !!A.v; else return fail('BAD', '看不懂的動作'); }
  };
  function hhmm(m) { var h = Math.floor(m / 60) % 24, mi = m % 60; return (h < 10 ? '0' : '') + h + ':' + (mi < 10 ? '0' : '') + mi; }
  function give(s, a, id, n, q, ev) { var left = addItem(a, id, n, q); if (n - left > 0) ev.push({ t: 'gain', actor: a.id, item: id, n: n - left, q: q || 0 }); if (left > 0) ev.push({ t: 'lost', actor: a.id, item: id, n: left }); }
  function pickUp(s, a, m, hit, ev) {
    if (!can(s, a.id, 'build')) return fail('PERM', '你沒有建造的權限');
    if (hit.o.fixed) return fail('FIXED', '這個不能動');
    if (hit.o.k === 'chest' && hit.o.inv && hit.o.inv.length) return fail('NOTEMPTY', '箱子裡還有東西');
    if (!hasRoom(a, hit.o.k, 0)) return fail('FULL', '背包滿了');
    addItem(a, hit.o.k, 1, 0); delete m.o[hit.key]; touch(m); ev.push({ t: 'unplace', x: hit.x, y: hit.y });
  }
  function make(s, a, kind, id, ev) {
    var r = (kind === 'craft' ? D.CRAFTS : D.RECIPES)[id], chk = recipeOk(s, a.id, kind, id); if (!chk.ok) return fail(chk.locked ? 'LEVEL' : 'NEED', chk.why);
    if (a.kind === 'player' && kind === 'cook' && a.map !== 'house') return fail('FAR', '要在廚房才能煮');
    var n = r.n || 1; if (!hasRoom(a, id, 0)) return fail('FULL', '背包滿了');
    takeNeed(a, r.need); addItem(a, id, n, 0);
    gainXp(a, kind === 'craft' ? 'craft' : 'cook', 10 + r.lv * 6, ev); ev.push({ t: 'made', actor: a.id, item: id, n: n, kind: kind });
  }

  // ───────── 這一格會發生什麼（畫面用） ─────────
  function hint(s, id, x, y) {
    var a = s.actors[id], m = a && s.maps[a.map], out = { use: '', interact: '' }; if (!m || !inMap(m, x, y)) return out;
    var i = y * m.w + x, so = m.soil[i], hit = objAt(m, x, y), door = doorAt(s, a.map, x, y), sl = a.inv[a.slot], gv = m.g[i], k = hit && hit.o.k;
    if (so && so.c && !so.c.dead && so.c.st === 4) out.interact = '採收';
    else if (k === 'forage') out.interact = '撿起';
    else if (door && door.kind === 'shop') out.interact = '逛店';
    else if (door && door.kind === 'warp') out.interact = '進去';
    else if (k === 'bin') out.interact = '出貨';
    else if (k === 'chest') out.interact = '開箱';
    else if (k === 'bed') out.interact = '睡覺';
    else if (k === 'stove') out.interact = '料理';
    else if (k === 'bench') out.interact = '製作';
    else if (k === 'sign') out.interact = '看';
    else if (k === 'well') out.interact = '裝水';
    else if (k === 'mailbox') out.interact = '信箱';
    else if (s.order.some(function (oid) { var b = s.actors[oid]; return oid !== id && b.map === a.map && Math.floor(b.x) === x && Math.floor(b.y) === y; })) out.interact = '說話';
    if (sl) {
      var it = ITEMS[sl.id];
      if (sl.id === 'hoe' && a.map === 'farm' && !hit && !so && (gv === G.GRASS || gv === G.DIRT)) out.use = '鋤地';
      else if (sl.id === 'can') out.use = (gv === G.WATER || gv === G.SEA || k === 'well') ? '裝水' : (so && !so.w ? '澆水' : '');
      else if (sl.id === 'scythe' && (k === 'weed' || (so && so.c && so.c.dead))) out.use = '割草';
      else if (sl.id === 'axe' && hit && !hit.o.fixed && /^(tree|sakuratree|pine|stump|log)$/.test(k)) out.use = '砍';
      else if (sl.id === 'pick' && hit && !hit.o.fixed && /^(rock|bigrock)$/.test(k)) out.use = '敲';
      else if (sl.id === 'rod' && (gv === G.WATER || gv === G.SEA)) out.use = '拋竿';
      else if (it.kind === 'seed' && so && !so.c) out.use = '播種';
      else if (it.kind === 'fert' && so && !so.f && (!so.c || so.c.st <= 1)) out.use = '施肥';
      else if (it.kind === 'place' && a.map === 'farm' && !hit && !so && !derived(m).block[i]) out.use = '放置';
      else if (it.eat && !out.use) out.use = '吃';
    }
    return out;
  }

  // ───────── 尋路（A*，四方向） ─────────
  function path(s, map, sx, sy, tx, ty, opt) {
    var m = s.maps[map]; if (!m) return null; opt = opt || {};
    var W = m.w, H = m.h, bl = derived(m).block, start = sy * W + sx, n = W * H;
    function goal(i) { var x = i % W, y = (i / W) | 0; return opt.adjacent ? (Math.abs(x - tx) + Math.abs(y - ty) === 1) : (x === tx && y === ty); }
    if (opt.adjacent ? false : bl[ty * W + tx]) return null;
    var gS = new Float32Array(n).fill(Infinity), came = new Int32Array(n).fill(-1), open = [start], inOpen = new Uint8Array(n), closed = new Uint8Array(n), guard = 0;
    gS[start] = 0; inOpen[start] = 1;
    function h(i) { return Math.abs(i % W - tx) + Math.abs(((i / W) | 0) - ty); }
    while (open.length && guard++ < 6000) {
      var bi = 0, bf = Infinity; for (var k = 0; k < open.length; k++) { var f = gS[open[k]] + h(open[k]); if (f < bf) { bf = f; bi = k; } }
      var cur = open.splice(bi, 1)[0]; inOpen[cur] = 0;
      if (goal(cur)) { var out = []; while (cur !== start) { out.push([cur % W, (cur / W) | 0]); cur = came[cur]; } return out.reverse(); }
      closed[cur] = 1; var cx = cur % W, cy = (cur / W) | 0;
      for (var d = 0; d < 8; d += 2) { var nx = cx + DIRS[d][0], ny = cy + DIRS[d][1]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; var ni = ny * W + nx; if (bl[ni] || closed[ni]) continue;
        var ng = gS[cur] + 1 + (m.soil[ni] && m.soil[ni].c ? 0.6 : 0);   // 盡量不踩作物
        if (ng < gS[ni]) { gS[ni] = ng; came[ni] = cur; if (!inOpen[ni]) { open.push(ni); inOpen[ni] = 1; } } }
    }
    return null;
  }

  function serialize(s) { return JSON.stringify(s); }
  function parse(str) { var s = typeof str === 'string' ? JSON.parse(str) : str; if (!s || s.v !== 1 || !s.maps || !s.actors) throw new Error('存檔格式不對'); return s; }

  return {
    VERSION: 1, DIRS: DIRS, REACH: REACH, newWorld: newWorld, addActor: addActor, removeActor: removeActor, act: act, tick: tick, endDay: endDay, hint: hint, path: path,
    walkable: walkable, objAt: function (s, map, x, y) { return objAt(s.maps[map], x, y); }, doorAt: doorAt, blockOf: function (s, map) { return derived(s.maps[map]).block; },
    season: season, clock: clock, wet: wet, sellPrice: sellPrice, count: count, countKey: countKey, addItem: addItem, hasRoom: hasRoom, recipeOk: recipeOk, needOk: needOk,
    fishPool: fishPool, waterKind: waterKind, can: can, serialize: serialize, parse: parse, touch: touch, rnd: rnd
  };
});
