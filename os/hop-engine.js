/* 兔兔跳跳 HOP —— 規則引擎（os/hop-engine.js）
 *
 * 純邏輯：瀏覽器是 window.HopEngine、Node 用 require；不碰畫面、不碰網路。
 * 座標：y 往上；路線每一步往 -x（畫面左上）或 -z（畫面右上）走。平台站在地面（y = 0）上，頂面在 y = h。
 * 時間：秒，用比賽時鐘（暫停時停住）。會動、會轉的平台只看比賽時鐘，所以同一顆種子＋同樣的放開時間和力道
 *   一定得到同樣的結果：挑戰碼裡的「好友幽靈」就是靠這個重播。放開時間取到 0.01 秒、力道取到 0.001。
 * 玩法：按住蓄力 → 放開跳，力道 p（0～1）× D_MAX ＝ 這一跳的水平距離；方向永遠朝下一個平台「原本的位置」（路線上的中心）。
 *   會左右移動的平台會穿過路線：抓好時機，讓落地那一刻平台剛好在路線上。
 *   落點在頂面裡＝站穩；離中心夠近＝Perfect（連續 Perfect 分數 2、4、6、8…）；出了頂面一點點＝踩邊晃一下掉下去；再遠＝掉下去。
 *   跳太近、落回原本的平台＝不加分，連擊中斷。
 * 特殊平台：spring 彈簧（自動彈到下一個平台中心）、music 音樂盒（停留 2 秒＋10）、chest 寶箱（＋5 和糖果）、ice 冰塊（會滑）、
 *   move 左右來回、spin 旋轉長板、portal 傳送門（換到另一個夢境主題）、rainbow 彩虹（這一跳分數 ×2）、hidden 隱藏（蓄力時才慢慢看得到）、goal 終點。
 */
(function (G) {
  'use strict';
  var VERSION = 1;
  var D_MAX = 7.6;          // 按滿跳多遠
  var T_FULL = 1.45;        // 按多久算滿（秒）
  var FOOT = 0.26;          // 重心出了頂面但還在這個距離內＝踩在邊上
  var SLIDE = 0.9;          // 冰塊滑行的基本距離
  var LANE = 3;             // 路線左右偏離中線不超過這麼多（雙人競速的兩條路線才不會撞在一起）
  var RACE_GAP = 9.6;       // 雙人競速兩條路線的間距（往畫面右邊）
  var THEMES = ['sweet', 'star', 'neon', 'sakura', 'cat', 'sea'];
  var SPECIALS = ['spring', 'music', 'chest', 'ice', 'move', 'spin', 'portal', 'rainbow', 'hidden'];

  // 每個主題的平台款式：形狀（box 方、round 圓、poly 多邊形）＋比例。畫面在 hop-scene.js 照 kind 蓋模型。
  var KINDS = {
    sweet: [{ k: 'cake', s: 'round', r: 1 }, { k: 'macaron', s: 'round', r: 0.92 }, { k: 'pudding', s: 'round', r: 0.86 }, { k: 'candybox', s: 'box', a: [0.86, 1.14] }, { k: 'heart', s: 'poly', poly: 'heart', r: 1.12 }],
    star: [{ k: 'cloud', s: 'round', r: 1.06 }, { k: 'moon', s: 'round', r: 0.96 }, { k: 'star', s: 'poly', poly: 'star', r: 1.3 }, { k: 'planet', s: 'round', r: 0.9 }, { k: 'gift', s: 'box', a: [0.9, 1.1] }],
    neon: [{ k: 'roof', s: 'box', a: [0.8, 1.2] }, { k: 'sign', s: 'box', a: [0.74, 1.05] }, { k: 'arcade', s: 'box', a: [0.9, 1.1] }, { k: 'drum', s: 'round', r: 0.92 }],
    sakura: [{ k: 'deck', s: 'box', a: [0.84, 1.16] }, { k: 'stone', s: 'round', r: 0.98 }, { k: 'lantern', s: 'box', a: [0.8, 0.95] }, { k: 'bridge', s: 'box', a: [0.7, 1.15] }, { k: 'lily', s: 'round', r: 1.02 }],
    cat: [{ k: 'books', s: 'box', a: [0.85, 1.12] }, { k: 'tower', s: 'round', r: 0.94 }, { k: 'cauldron', s: 'round', r: 0.9 }, { k: 'cathead', s: 'box', a: [0.92, 1.05] }],
    sea: [{ k: 'jelly', s: 'round', r: 1.02 }, { k: 'shell', s: 'poly', poly: 'shell', r: 1.2 }, { k: 'crystal', s: 'poly', poly: 'hex', r: 1.08 }, { k: 'coral', s: 'round', r: 0.94 }, { k: 'clam', s: 'round', r: 1 }]
  };

  // ───────── 小工具 ─────────
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hyp(x, z) { return Math.sqrt(x * x + z * z); }
  function qp(p) { return Math.round(clamp(+p || 0, 0, 1) * 1000) / 1000; }
  function qt(t) { return Math.round((+t || 0) * 100) / 100; }
  function rng(seed) {   // mulberry32：小、快、每個平台都重現得出來
    var a = (seed >>> 0) || 1;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function hashStr(s) { s = String(s || ''); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function gauss(rnd) { var u = 1 - rnd(), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function pickW(list, rnd) {   // [[值, 權重], …]
    var tot = 0, i; for (i = 0; i < list.length; i++) tot += list[i][1];
    var x = rnd() * tot; for (i = 0; i < list.length; i++) { x -= list[i][1]; if (x <= 0) return list[i][0]; }
    return list[list.length - 1][0];
  }

  // ───────── 形狀 ─────────
  function polyPts(name, r) {
    var out = [], i, a;
    if (name === 'star') { for (i = 0; i < 10; i++) { a = -Math.PI / 2 + i * Math.PI / 5; var rr = i % 2 ? r * 0.56 : r; out.push([Math.cos(a) * rr, Math.sin(a) * rr]); } return out; }
    if (name === 'hex') { for (i = 0; i < 6; i++) { a = i * Math.PI / 3 + Math.PI / 6; out.push([Math.cos(a) * r, Math.sin(a) * r]); } return out; }
    if (name === 'shell') {   // 扇貝：圓弧＋尖底
      for (i = 0; i <= 12; i++) { a = Math.PI * (1.08 + i * 0.84 / 12) ; out.push([Math.cos(a) * r, Math.sin(a) * r * 0.92 + r * 0.34]); }
      out.push([r * 0.22, r * 0.62]); out.push([-r * 0.22, r * 0.62]);
      return out.reverse();
    }
    // heart：上面兩個圓、下面尖
    for (i = 0; i < 28; i++) {
      var t = i / 28 * Math.PI * 2, x = 16 * Math.pow(Math.sin(t), 3), y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      out.push([x / 17 * r, -(y + 2) / 17 * r]);
    }
    return out;
  }
  function polyInside(pts, x, z) {
    var c = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var xi = pts[i][0], zi = pts[i][1], xj = pts[j][0], zj = pts[j][1];
      if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) c = !c;
    }
    return c;
  }
  function segDist(px, pz, ax, az, bx, bz) {
    var vx = bx - ax, vz = bz - az, wx = px - ax, wz = pz - az, L = vx * vx + vz * vz, t = L ? clamp((wx * vx + wz * vz) / L, 0, 1) : 0;
    return hyp(px - (ax + vx * t), pz - (az + vz * t));
  }
  function polyIn(pts) {   // 內切圓半徑（從原點量；Perfect 範圍用）
    var m = Infinity; for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) m = Math.min(m, segDist(0, 0, pts[j][0], pts[j][1], pts[i][0], pts[i][1]));
    return m;
  }
  /** 平台局部座標裡一點到頂面邊緣的帶號距離：負＝在裡面 */
  function sdLocal(p, x, z) {
    if (p.shape === 'round') return hyp(x, z) - p.r;
    if (p.shape === 'poly') {
      var m = Infinity, pts = p.poly;
      for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) m = Math.min(m, segDist(x, z, pts[j][0], pts[j][1], pts[i][0], pts[i][1]));
      return polyInside(pts, x, z) ? -m : m;
    }
    var qx = Math.abs(x) - p.w / 2, qz = Math.abs(z) - p.d / 2;
    return hyp(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
  }
  function extent(p, dir) {   // 沿著前進方向，中心到邊緣有多遠（排間距用）
    if (p.special === 'spin') return p.w / 2;
    if (p.shape === 'round') return p.r;
    if (p.shape === 'poly') { var m = 0; p.poly.forEach(function (q) { m = Math.max(m, Math.abs(dir === 'x' ? q[0] : q[1])); }); return m; }
    return dir === 'x' ? p.w / 2 : p.d / 2;
  }
  function perfectR(p) {
    var base = p.shape === 'round' ? p.r * 0.3 : p.shape === 'poly' ? p.inR * 0.36 : Math.min(p.w, p.d) * 0.17;
    return clamp(base, 0.16, 0.34);
  }

  // ───────── 平台的姿態（跟著比賽時鐘） ─────────
  // move：沿著跟來路垂直的軸來回（amp 振幅、spd 角速度、ph 相位）；spin：繞中心轉（spd 角速度）。w、d 永遠是方塊的寬和深。
  function pose(p, t) {
    var x = p.x, z = p.z, rot = p.rot0 || 0;
    if (p.special === 'move') { var o = p.amp * Math.sin(p.spd * t + p.ph); x += p.ax * o; z += p.az * o; }
    else if (p.special === 'spin') rot += p.spd * t;
    return { x: x, z: z, rot: rot };
  }
  // three.js 的 rotation.y＝θ：局部 (x, z) → 世界 (x cosθ + z sinθ, −x sinθ + z cosθ)
  function toLocal(ps, wx, wz) { var dx = wx - ps.x, dz = wz - ps.z, c = Math.cos(ps.rot), s = Math.sin(ps.rot); return { x: dx * c - dz * s, z: dx * s + dz * c }; }
  function toWorld(ps, lx, lz) { var c = Math.cos(ps.rot), s = Math.sin(ps.rot); return { x: ps.x + lx * c + lz * s, z: ps.z - lx * s + lz * c }; }
  function sdWorld(p, t, wx, wz) { var l = toLocal(pose(p, t), wx, wz); return sdLocal(p, l.x, l.z); }

  // ───────── 跳躍 ─────────
  function flight(p) { return 0.36 + 0.22 * p; }               // 在空中多久（秒）
  function apex(p) { return 0.9 + 1.7 * p; }                    // 拋物線最高點比起跳點高多少
  function holdOf(p) { return qp(p) * T_FULL; }
  function powerOf(holdSec) { return qp(holdSec / T_FULL); }
  function slideOf(p) { return SLIDE * (0.6 + 0.4 * p); }

  // ───────── 賽道 ─────────
  var MODES = {
    classic: { id: 'classic', zh: '經典', fall: 'end', score: true },
    timed: { id: 'timed', zh: '限時', fall: 'respawn', time: 60, score: true },
    dream: { id: 'dream', zh: '夢境', fall: 'end', score: true, dream: true, spw: 1.8 },
    casual: { id: 'casual', zh: '休閒', fall: 'respawn', score: false, guide: true, spw: 1.2 },
    level: { id: 'level', zh: '關卡', fall: 'fail', score: true },
    race: { id: 'race', zh: '雙人競速', fall: 'respawn', score: true, goal: 25 },
    party: { id: 'party', zh: '多人派對', fall: 'next', score: true },
    relay: { id: 'relay', zh: '接力', fall: 'end', score: true },
    coop: { id: 'coop', zh: '合作', fall: 'heart', score: true, hearts: 3 }
  };
  var LEVELS = 300, COOP_LEVELS = 30;
  var CHAPTERS = ['sweet', 'star', 'sakura', 'sea', 'neon', 'cat'];   // 50 關一章，由甜到夜
  var INTRO = [['spring', 'chest', 'rainbow'], ['music', 'move'], ['ice'], ['spin'], ['portal', 'hidden'], []];
  function levelSpec(n) {
    n = clamp(Math.round(+n || 1), 1, LEVELS);
    var c = Math.floor((n - 1) / 50), k = (n - 1) % 50, allow = [];
    for (var i = 0; i <= c; i++) allow = allow.concat(INTRO[i]);
    if (k < 5 && c === 0) allow = [];
    var boss = n % 10 === 0;
    var prog = (n - 1) / (LEVELS - 1);
    return {
      n: n, chapter: c, theme: CHAPTERS[c], seed: (hashStr('hop-level-' + n) ^ 0x9e3779b9) >>> 0,
      count: 8 + Math.floor(k / 5) + c + (boss ? 2 : 0),
      diff: clamp(0.08 + prog * 0.78 + (boss ? 0.08 : 0), 0, 0.95),
      allow: allow, spw: boss ? 0.6 : 1, boss: boss,
      stars: function (count, perf) { return perf >= Math.ceil(count * 0.5) ? 3 : perf >= Math.ceil(count * 0.25) ? 2 : 1; }
    };
  }
  function coopSpec(n) {
    n = clamp(Math.round(+n || 1), 1, COOP_LEVELS);
    var allow = ['spring', 'chest', 'rainbow', 'music', 'move', 'ice', 'spin', 'portal'].slice(0, 2 + Math.floor(n / 4));
    return { n: n, theme: THEMES[(n - 1) % THEMES.length], seed: (hashStr('hop-coop-' + n) ^ 0x85ebca6b) >>> 0, count: 9 + Math.floor(n / 3), diff: clamp(0.06 + (n - 1) / (COOP_LEVELS - 1) * 0.6, 0, 0.8), allow: allow, sizeMul: 1.22, hearts: 3 };
  }

  /**
   * 開一條賽道。opts：{ seed, mode, theme, level（關卡規格）, coop（合作關卡規格）, lane（雙人競速第幾條，0／1）}
   * 平台照順序產生、記在 plats 裡，同一顆種子不管什麼時候問，都是同一個平台。
   */
  function track(opts) {
    opts = opts || {};
    var mode = MODES[opts.mode] || MODES.classic, spec = opts.level || opts.coop || null;
    var seed = (spec ? spec.seed : (opts.seed >>> 0)) || 1;
    var tr = {
      v: VERSION, seed: seed, mode: mode.id, theme: spec ? spec.theme : (THEMES.indexOf(opts.theme) >= 0 ? opts.theme : 'sweet'),
      spec: spec, count: spec ? spec.count : (mode.goal || 0), dream: !!mode.dream, spw: mode.spw || 1,   // 雙人競速：第 25 格是終點
      allow: spec ? spec.allow : SPECIALS.slice(), sizeMul: (spec && spec.sizeMul) || 1, diffFix: spec ? spec.diff : null,
      off: opts.lane ? { x: RACE_GAP / Math.SQRT2, z: -RACE_GAP / Math.SQRT2 } : { x: 0, z: 0 },
      plats: [], rnd: rng(seed), themeFrom: [[0, null]]
    };
    tr.themeFrom[0][1] = tr.theme;
    var p0 = { i: 0, x: tr.off.x, z: tr.off.z, h: 1.1, shape: 'box', w: 2.8, d: 2.8, kind: KINDS[tr.theme][0].s === 'box' ? KINDS[tr.theme][0].k : 'base', theme: tr.theme, special: '', dir: 'z', col: 0, rot0: 0 };
    if (KINDS[tr.theme][0].s === 'round') { p0.shape = 'round'; p0.r = 1.45; p0.kind = KINDS[tr.theme][0].k; delete p0.w; delete p0.d; }
    finish(p0);
    tr.plats.push(p0);
    return tr;
  }
  function finish(p) { if (p.shape === 'poly') p.inR = polyIn(p.poly); p.pr = perfectR(p); return p; }
  function themeAt(tr, i) { var th = tr.theme; for (var k = 0; k < tr.themeFrom.length; k++) if (tr.themeFrom[k][0] <= i) th = tr.themeFrom[k][1]; return th; }
  function diffAt(tr, i) {
    if (tr.diffFix != null) return clamp(tr.diffFix + (i / Math.max(1, tr.count)) * 0.08, 0, 0.98);
    return 1 - Math.exp(-i / 45);
  }
  function plat(tr, i) {
    if (i < 0) return null;
    if (tr.count && i > tr.count) return null;
    while (tr.plats.length <= i) tr.plats.push(gen(tr, tr.plats.length));
    return tr.plats[i];
  }
  function gen(tr, i) {
    var rnd = tr.rnd, prev = tr.plats[i - 1], d = diffAt(tr, i);
    // 夢境：每 12 個平台換一次主題
    if (tr.dream && i % 12 === 0) { var opts = THEMES.filter(function (x) { return x !== themeAt(tr, i - 1); }); tr.themeFrom.push([i, opts[Math.floor(rnd() * opts.length)]]); }
    var theme = themeAt(tr, i);
    // 方向：大致沿著畫面往上走，左右不超過 LANE
    var lat = ((prev.x - tr.off.x) - (prev.z - tr.off.z)) / Math.SQRT2, dir;
    if (lat > LANE) dir = 'x'; else if (lat < -LANE) dir = 'z'; else dir = rnd() < 0.5 - lat * 0.06 ? 'z' : 'x';
    if (prev.special === 'move') dir = prev.dir;   // 從移動平台起跳：直直往前，平台的晃動跟這一跳垂直，才公平
    var goal = tr.count && i === tr.count;
    // 特殊平台
    var special = '';
    if (goal) special = 'goal';
    else if (i >= 4 && !prev.special && tr.allow.length) {
      var ps = tr.spw * (tr.spec ? (tr.spec.spw || 1) : 1) * lerp(0.1, 0.3, d);
      if (rnd() < ps) {
        var w = { spring: 1, music: 0.8, chest: 0.9, ice: 0.9 * (0.4 + d), move: 1.1 * (0.3 + d), spin: 0.8 * (0.2 + d), portal: tr.dream ? 0.9 : 0.35, rainbow: 0.8, hidden: 0.7 * (0.2 + d) };
        var list = tr.allow.filter(function (s) { return w[s] && !(tr.count && i >= tr.count - 1 && (s === 'spring' || s === 'portal')); }).map(function (s) { return [s, w[s]]; });
        if (list.length) special = pickW(list, rnd);
      }
    }
    if (prev.special === 'spring' && (special === 'spring' || special === 'portal' || special === 'hidden' || special === 'spin')) special = '';
    // 大小與款式
    var s = lerp(1.25, 0.66, d) * (0.88 + rnd() * 0.24) * tr.sizeMul;
    if (special === 'ice') s = Math.max(s, 1.02);   // 冰塊會滑：至少大到滑得回中間
    var kinds = KINDS[theme], kd = kinds[Math.floor(rnd() * kinds.length)];
    var p = { i: i, x: 0, z: 0, h: 0.85 + rnd() * 0.5, theme: theme, kind: kd.k, special: special, dir: dir, col: Math.floor(rnd() * 4), rot0: 0 };
    if (special === 'goal') { p.shape = 'round'; p.r = 1.35 * tr.sizeMul; p.kind = 'goal'; p.h = 1.25; }
    else if (special === 'spin') { p.shape = 'box'; p.w = clamp(s * 2.9, 2.2, 3.4); p.d = 0.86; p.kind = 'plank'; p.rot0 = rnd() * Math.PI; }
    else if (special === 'spring') { p.shape = 'round'; p.r = clamp(s * 0.8, 0.62, 1); p.kind = 'spring'; }
    else if (special === 'music' || special === 'chest') { p.shape = 'box'; p.w = clamp(s * (dir === 'x' ? 1.5 : 1.8), 1.3, 2.4); p.d = clamp(s * (dir === 'x' ? 1.8 : 1.5), 1.3, 2.4); p.kind = special; }
    else if (kd.s === 'round') { p.shape = 'round'; p.r = s * kd.r; }
    else if (kd.s === 'poly') { p.shape = 'poly'; p.poly = polyPts(kd.poly, s * kd.r); p.r = s * kd.r; }
    else { p.shape = 'box'; p.w = 2 * s * lerp(kd.a[0], kd.a[1], rnd()); p.d = 2 * s * lerp(kd.a[0], kd.a[1], rnd()); }
    if (special === 'move') { p.amp = lerp(0.55, 1.25, d); p.ax = dir === 'x' ? 0 : 1; p.az = dir === 'x' ? 1 : 0; p.ph = rnd() * Math.PI * 2; p.spd = (Math.PI * 2) / lerp(3.4, 1.9, d); }
    if (special === 'spin') { p.spd = (rnd() < 0.5 ? -1 : 1) * lerp(0.6, 1.35, d); }
    finish(p);
    // 距離
    var gap = (0.5 + rnd() * (0.75 + 2.4 * d)) * (tr.spec && tr.spec.sizeMul ? 0.92 : 1);
    var dist = extent(prev, dir) + gap + extent(p, dir);
    var maxD = D_MAX - (special === 'ice' ? 1.2 : 0.45) - (prev.special === 'move' ? prev.amp * 0.5 : 0);
    dist = Math.min(dist, maxD);
    if (dir === 'x') { p.x = prev.x - dist; p.z = prev.z; } else { p.x = prev.x; p.z = prev.z - dist; }
    if (special === 'portal') {   // 傳送門：之後換到另一個主題
      var others = THEMES.filter(function (x) { return x !== theme; });
      p.to = others[Math.floor(rnd() * others.length)];
      tr.themeFrom.push([i + 1, p.to]);
    }
    return p;
  }
  // ───────── 跑者 ─────────
  function runner(o) {
    o = o || {};
    return { id: o.id || 'me', name: o.name || '你', idx: 0, rel: { x: 0, z: 0 }, landT: 0, score: 0, combo: 0, maxCombo: 0, perfects: 0, jumps: 0, falls: 0, alive: true, music: false, chests: 0, candy: 0, best: 0, longest: 0 };
  }
  function where(tr, run, t) {
    var p = plat(tr, run.idx), ps = pose(p, t), w = toWorld(ps, run.rel.x, run.rel.z);
    return { x: w.x, z: w.z, y: p.h };
  }

  /** 預測這一跳（不改任何狀態）。t0＝放開的比賽時間 */
  function predict(tr, run, p, t0, auto) {
    p = qp(p); t0 = qt(t0);
    var cur = plat(tr, run.idx), tgt = plat(tr, run.idx + 1);
    var from = where(tr, run, t0);
    var dur = flight(p), t1 = t0 + dur;
    if (!tgt) return { kind: 'stay', p: p, t0: t0, t1: t1, dur: dur, from: from, to: from, dir: { x: 0, z: -1 }, top0: cur.h, top1: cur.h, idx: run.idx, rel: { x: run.rel.x, z: run.rel.z }, perfect: false, special: '' };
    var aim = auto ? pose(tgt, t1) : { x: tgt.x, z: tgt.z }, dx = aim.x - from.x, dz = aim.z - from.z, L = hyp(dx, dz) || 1, ux = dx / L, uz = dz / L;
    var dist = auto ? L : p * D_MAX;
    var lx = from.x + ux * dist, lz = from.z + uz * dist;
    var res = { kind: 'fall', p: p, t0: t0, t1: t1, dur: dur, from: from, to: { x: lx, z: lz, y: 0 }, dir: { x: ux, z: uz }, top0: cur.h, top1: 0, idx: run.idx, perfect: false, dist: dist, special: '' };
    var sdT = sdWorld(tgt, t1, lx, lz), sdC = sdWorld(cur, t1, lx, lz);
    if (sdT <= 0) {
      res.kind = 'land'; res.idx = run.idx + 1; res.top1 = tgt.h; res.to.y = tgt.h; res.special = tgt.special;
      var fx = lx, fz = lz;
      if (tgt.special === 'ice') {   // 冰塊：順著跳的方向再滑一段，看最後停在哪
        var sl = slideOf(p); fx = lx + ux * sl; fz = lz + uz * sl;
        res.slide = { x: fx, z: fz, d: sl };
        var sdF = sdWorld(tgt, t1, fx, fz);
        if (sdF > 0) { res.kind = sdF < FOOT ? 'edge' : 'slip'; res.edge = { x: fx, z: fz }; res.idx = run.idx; res.top1 = tgt.h; return res; }
      }
      var lp = toLocal(pose(tgt, t1), fx, fz);
      res.rel = { x: lp.x, z: lp.z };
      res.off = hyp(lp.x, lp.z);
      res.perfect = !!auto || res.off <= tgt.pr;
      return res;
    }
    if (sdT < FOOT) { res.kind = 'edge'; res.top1 = tgt.h; res.to.y = tgt.h; res.edge = { x: lx, z: lz }; res.on = run.idx + 1; return res; }
    if (sdC <= 0) {
      var lc = toLocal(pose(cur, t1), lx, lz);
      res.kind = 'stay'; res.idx = run.idx; res.top1 = cur.h; res.to.y = cur.h; res.rel = { x: lc.x, z: lc.z }; res.special = cur.special;
      return res;
    }
    if (sdC < FOOT) { res.kind = 'edge'; res.top1 = cur.h; res.to.y = cur.h; res.edge = { x: lx, z: lz }; res.on = run.idx; return res; }
    res.short = dist < hyp(aim.x - from.x, aim.z - from.z);
    return res;
  }

  /**
   * 真的跳：算結果、更新跑者（分數、連擊、站在哪）。
   * 回傳 predict 的結果，再加上 points、combo、bonus（寶箱糖果、傳送門）、chain（彈簧自動彈出去的下一跳）。
   */
  function jump(tr, run, p, t0, opt) {
    opt = opt || {};
    var r = predict(tr, run, p, t0, opt.auto);
    var mode = MODES[tr.mode] || MODES.classic;
    run.jumps += opt.auto ? 0 : 1;
    r.points = 0; r.bonus = null;
    if (r.kind === 'land') {
      var tgt = plat(tr, r.idx);
      run.idx = r.idx; run.rel = r.rel; run.landT = r.t1; run.music = false;
      if (opt.auto) { r.points = 2; }
      else if (r.perfect) { run.combo++; run.perfects++; r.points = Math.min(32, 2 * run.combo); }
      else { run.combo = 0; r.points = 1; }
      if (tgt.special === 'rainbow') r.points *= 2;
      if (tgt.special === 'chest' && !tgt.opened) { tgt.opened = true; var c = 3 + Math.floor(rng(tr.seed ^ (tgt.i * 2654435761))() * 6); r.bonus = { chest: c }; r.points += 5; run.chests++; run.candy += c; }
      if (tgt.special === 'portal') { r.bonus = { portal: tgt.to }; r.points += 5; }
      if (tgt.special === 'goal') r.goal = true;
      run.maxCombo = Math.max(run.maxCombo, run.combo);
      run.longest = Math.max(run.longest, r.dist || 0);
      r.combo = run.combo;
      if (!mode.score) r.points = 0;
      run.score += r.points;
      if (tgt.special === 'spring' && plat(tr, r.idx + 1)) {   // 彈簧：壓一下（0.18 秒）自動彈到下一個平台中心
        var nx = plat(tr, r.idx + 1), from = where(tr, run, r.t1), ps = pose(nx, r.t1 + 0.18 + flight(0.6));
        var pAuto = qp(hyp(ps.x - from.x, ps.z - from.z) / D_MAX);
        r.chain = jump(tr, run, pAuto, r.t1 + 0.18, { auto: true });
      }
    } else if (r.kind === 'stay') {
      run.rel = r.rel; run.landT = r.t1; run.combo = 0; r.combo = 0;
    } else {
      run.combo = 0; r.combo = 0; run.falls++;
      run.alive = mode.fall !== 'end' && mode.fall !== 'fail' && mode.fall !== 'next';
    }
    r.score = run.score;
    return r;
  }
  /** 天然呆的「幸運跌倒」：把踩邊的結果改成在邊上站穩（不是 Perfect、連擊中斷、＋1） */
  function rescue(tr, run, r) {
    if (!r || r.kind !== 'edge' || r.on == null) return false;
    var p = plat(tr, r.on), ps = pose(p, r.t1), l = toLocal(ps, r.edge.x, r.edge.z);
    for (var k = 0; k < 24 && sdLocal(p, l.x, l.z) > -0.12; k++) { l.x *= 0.94; l.z *= 0.94; }
    var mode = MODES[tr.mode] || MODES.classic, w = toWorld(ps, l.x, l.z);
    r.kind = r.on === run.idx ? 'stay' : 'land'; r.rescued = true; r.idx = r.on; r.rel = { x: l.x, z: l.z }; r.to = { x: w.x, z: w.z, y: p.h }; r.top1 = p.h; r.perfect = false; r.special = p.special;
    run.alive = true; run.falls = Math.max(0, run.falls - 1); run.idx = r.on; run.rel = r.rel; run.landT = r.t1; run.combo = 0; r.combo = 0;
    r.points = r.kind === 'land' && mode.score ? 1 : 0; run.score += r.points; r.score = run.score;
    return true;
  }
  /** 掉下去之後（限時、休閒、競速、合作）：回到最後站穩的平台中間 */
  function respawn(tr, run, t) { run.rel = { x: 0, z: 0 }; run.landT = qt(t); run.alive = true; run.music = false; return where(tr, run, t); }
  /** 音樂盒：在上面停留 2 秒＋10（每次站上去算一次） */
  function stayBonus(tr, run, t) {
    var p = plat(tr, run.idx);
    if (!p || p.special !== 'music' || run.music || t - run.landT < 2) return 0;
    run.music = true;
    var mode = MODES[tr.mode] || MODES.classic, pts = mode.score ? 10 : 0;
    run.score += pts;
    return pts || -1;
  }

  /** 一跳（含彈簧連跳、冰塊滑行、踩邊晃一下）的動畫什麼時候結束 */
  function endOf(r) {
    var x = r; while (x.chain) x = x.chain;
    if (x.kind === 'land' || x.kind === 'stay') return x.t1 + (x.slide ? 0.32 : 0);
    if (x.kind === 'edge' || x.kind === 'slip') return x.t1 + (x.slide ? 0.3 : 0) + 0.66;
    return x.t1;
  }

  // ───────── AI 玩家 ─────────
  // 等級：落點誤差（距離的標準差）、看移動平台抓時機的程度、想多久
  var AI_LEVELS = [null,
    { zh: '新手', sd: 0.62, time: 0.25, think: [0.7, 1.4] },
    { zh: '普通', sd: 0.36, time: 0.55, think: [0.55, 1.1] },
    { zh: '熟練', sd: 0.24, time: 0.8, think: [0.45, 0.9] },
    { zh: '高手', sd: 0.15, time: 0.92, think: [0.35, 0.75] },
    { zh: '專家', sd: 0.085, time: 1, think: [0.3, 0.6] }];
  // 人格：誤差倍率、想多久的倍率、跳躍風格（畫面）、技能
  var PERSONAS = {
    genki: { zh: '元氣型', sd: 1.15, think: 0.75, style: 'flip', skill: 'cheer' },
    tsundere: { zh: '傲嬌型', sd: 1, think: 0.95, style: 'spin', skill: 'proud' },
    kuudere: { zh: '三無型', sd: 0.6, think: 1.25, style: 'stiff', skill: 'calc' },
    tennen: { zh: '天然呆', sd: 1.35, think: 1.1, style: 'wobble', skill: 'lucky' },
    cool: { zh: '冷靜型', sd: 0.8, think: 1, style: 'backflip', skill: 'rhythm' },
    gentle: { zh: '溫柔型', sd: 0.92, think: 1.15, style: 'float', skill: 'guard' }
  };
  var SKILLS = {
    cheer: { zh: '元氣加油', d: '掉下去時大喊一聲幫你撐住：一局一次，把你拉回平台上。' },
    proud: { zh: '不服輸', d: '連續 3 次 Perfect 之後哼一聲：接下來 5 跳分數 ×2。' },
    calc: { zh: '精準計算', d: '每 10 跳幫你算一次距離：蓄力時顯示落點。' },
    lucky: { zh: '幸運跌倒', d: '踩邊的時候有一半機會晃回來站穩（一局兩次）。' },
    rhythm: { zh: '穩定節奏', d: '連擊每多一層，再多 1 分。' },
    guard: { zh: '溫柔守護', d: '開局前 3 跳和每次掉下去之後的下一跳，都看得到落點。' }
  };
  function persona(text, id) {
    var t = String(text || '');
    if (/傲嬌|嘴硬|哼/.test(t)) return 'tsundere';
    if (/三無|冷淡|面無表情|沉默寡言/.test(t)) return 'kuudere';
    if (/天然|迷糊|呆/.test(t)) return 'tennen';
    if (/元氣|活潑|開朗|熱情/.test(t)) return 'genki';
    if (/溫柔|體貼|善良/.test(t)) return 'gentle';
    if (/冷靜|理性|成熟/.test(t)) return 'cool';
    var keys = Object.keys(PERSONAS); return keys[hashStr(id || t) % keys.length];
  }
  function prof(level, per) { var L = AI_LEVELS[clamp(Math.round(+level || 3), 1, 5)], P = PERSONAS[per] || PERSONAS.cool; return { level: clamp(Math.round(+level || 3), 1, 5), L: L, P: P, per: PERSONAS[per] ? per : 'cool' }; }
  /**
   * AI 怎麼跳：回傳 { wait（再等多久開始蓄力）, hold（按多久）, p }。t＝現在的比賽時間。
   * 只看平台（跟真人一樣看得到的東西）；會動的平台：高等級會挑時機，讓落地那一刻平台剛好在路線上。
   * opt.press＝落後時更專心（傲嬌的「不服輸」）
   */
  function aiPlan(tr, run, t, pr, rnd, opt) {
    rnd = rnd || Math.random; opt = opt || {};
    var tgt = plat(tr, run.idx + 1);
    var think = lerp(pr.L.think[0], pr.L.think[1], rnd()) * pr.P.think;
    var here = plat(tr, run.idx);
    if (here && here.special === 'music' && !run.music) think = Math.max(think, 2.05 - (t - run.landT));   // 音樂盒：大家都知道要多站一下
    if (!tgt) return { wait: think, hold: 0, p: 0 };
    var best = null, moving = tgt.special === 'move' || tgt.special === 'spin' || plat(tr, run.idx).special === 'move';
    var tries = moving ? 44 : 1;
    for (var k = 0; k < tries; k++) {
      // 放開的時間＝現在＋想多久＋按多久；按多久又看力道（站在會動的平台上，起跳點也跟著時間變），反覆修正到穩定
      var w = think + k * 0.06, pp = staticP(tr, run, t + w, tgt), plan = null;
      for (var it = 0; it < (moving ? 10 : 2); it++) { plan = aimAt(tr, run, t + w + holdOf(pp), tgt); pp = plan.p; }
      if (!best || plan.lat < best.cost - 0.02) best = { w: w, p: plan.p, cost: plan.lat };
      if (plan.lat < 0.05) break;
    }
    // 低等級不太會抓時機：常常照想好的時間直接跳
    if (moving && rnd() > pr.L.time) { var w0 = think + rnd() * 0.6; best = { w: w0, p: aimAt(tr, run, t + w0 + holdOf(staticP(tr, run, t + w0, tgt)), tgt).p, cost: 0 }; }
    var sd = pr.L.sd * pr.P.sd * (opt.press ? 0.6 : 1);
    if (pr.level >= 4 && tgt.special !== 'ice') sd *= 0.9;
    var p = qp(best.p + gauss(rnd) * sd / D_MAX);
    return { wait: best.w, hold: holdOf(p), p: p };
  }
  function staticP(tr, run, t, tgt) { var f = where(tr, run, t); return clamp(hyp(tgt.x - f.x, tgt.z - f.z) / D_MAX, 0, 1); }
  function aimAt(tr, run, tRelease, tgt) {
    // 先猜一個力道，用落地時間的平台位置修正兩次；cost：越小越好（會動的平台＝偏離路線多少，旋轉長板＝順著路線的容錯不夠多少）
    var from = where(tr, run, tRelease), dx = tgt.x - from.x, dz = tgt.z - from.z, L = hyp(dx, dz) || 1, ux = dx / L, uz = dz / L;
    var p = L / D_MAX;
    for (var i = 0; i < 2; i++) {
      var a1 = pose(tgt, tRelease + flight(p)), vx = a1.x - from.x, vz = a1.z - from.z;
      var along = vx * ux + vz * uz;
      if (tgt.special === 'ice') along += Math.max(-slideOf(p), -extent(tgt, tgt.dir) + 0.15);   // 冰塊：落在近的那一側、滑到中間（平台太小就盡量靠近邊緣落地）
      p = clamp(along / D_MAX, 0, 1);
    }
    var a2 = pose(tgt, tRelease + flight(p)), wx = a2.x - from.x, wz = a2.z - from.z, cost = Math.abs(wx * uz - wz * ux);
    if (tgt.special === 'spin') {
      // 長板局部的 x 軸在世界裡是 (cos, −sin)；跳的方向跟它的夾角決定沿路線還有多少板子可以踩
      var c = Math.cos(a2.rot), s = Math.sin(a2.rot), along2 = Math.abs(ux * c - uz * s), across = Math.abs(ux * s + uz * c);
      var margin = Math.min(along2 > 1e-3 ? tgt.w / 2 / along2 : 99, across > 1e-3 ? tgt.d / 2 / across : 99);
      cost = Math.max(0, 0.9 - margin);
    }
    return { p: p, lat: cost };
  }
  /** 不播動畫、直接把一整局跑完（派對裡 AI 的回合可以跳過動畫） */
  function simulate(opts, pr, rnd, cap) {
    rnd = rnd || Math.random; cap = cap || 400;
    var tr = track(opts), run = runner({}), t = 0, log = [];
    while (run.alive && run.jumps < cap) {
      var plan = aiPlan(tr, run, t, pr, rnd);
      var t0 = qt(t + plan.wait + plan.hold);
      if (plat(tr, run.idx).special === 'music' && !run.music && t0 - run.landT >= 2) stayBonus(tr, run, t0);
      var r = jump(tr, run, plan.p, t0);
      log.push({ T: Math.round(t0 * 100), P: Math.round(plan.p * 1000) });
      t = r.t1; while (r.chain) { r = r.chain; t = r.t1; }
      if (r.goal) break;
    }
    return { score: run.score, perfects: run.perfects, jumps: run.jumps, maxCombo: run.maxCombo, idx: run.idx, log: log, run: run, tr: tr };
  }

  // ───────── 挑戰碼（好友幽靈） ─────────
  // 格式：HOP1- ＋ base64url( 版本、模式、主題、種子、分數、名字、每一跳的放開時間差（0.01 秒）和力道（0.001）、檢查碼 )
  var MODE_CODE = ['classic', 'race', 'timed', 'dream'];
  function vput(a, n) { n = Math.max(0, Math.floor(n)); do { var b = n & 127; n = Math.floor(n / 128); a.push(n ? b | 128 : b); } while (n); }
  function vget(st) { var n = 0, m = 1, b; do { if (st.i >= st.a.length) throw new Error('short'); b = st.a[st.i++]; n += (b & 127) * m; m *= 128; } while (b & 128); return n; }
  function utf8(s) { var out = []; s = String(s || ''); for (var i = 0; i < s.length; i++) { var c = s.codePointAt(i); if (c > 0xffff) i++; if (c < 0x80) out.push(c); else if (c < 0x800) out.push(0xc0 | c >> 6, 0x80 | c & 63); else if (c < 0x10000) out.push(0xe0 | c >> 12, 0x80 | c >> 6 & 63, 0x80 | c & 63); else out.push(0xf0 | c >> 18, 0x80 | c >> 12 & 63, 0x80 | c >> 6 & 63, 0x80 | c & 63); } return out; }
  function unutf8(a) { var s = '', i = 0; while (i < a.length) { var c = a[i++]; if (c >= 0xf0) c = (c & 7) << 18 | (a[i++] & 63) << 12 | (a[i++] & 63) << 6 | (a[i++] & 63); else if (c >= 0xe0) c = (c & 15) << 12 | (a[i++] & 63) << 6 | (a[i++] & 63); else if (c >= 0xc0) c = (c & 31) << 6 | (a[i++] & 63); s += String.fromCodePoint(c); } return s; }
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function b64(a) { var s = ''; for (var i = 0; i < a.length; i += 3) { var n = a[i] << 16 | (a[i + 1] || 0) << 8 | (a[i + 2] || 0); s += B64[n >> 18 & 63] + B64[n >> 12 & 63] + (i + 1 < a.length ? B64[n >> 6 & 63] : '') + (i + 2 < a.length ? B64[n & 63] : ''); } return s; }
  function unb64(s) { var a = [], buf = 0, bits = 0; for (var i = 0; i < s.length; i++) { var v = B64.indexOf(s[i]); if (v < 0) throw new Error('bad'); buf = buf << 6 | v; bits += 6; if (bits >= 8) { bits -= 8; a.push(buf >> bits & 255); } } return a; }
  function encodeGhost(g) {
    var a = [1, Math.max(0, MODE_CODE.indexOf(g.mode)), Math.max(0, THEMES.indexOf(g.theme))];
    var seed = g.seed >>> 0; a.push(seed >>> 24 & 255, seed >>> 16 & 255, seed >>> 8 & 255, seed & 255);
    vput(a, clamp(g.score | 0, 0, 1e7));
    var nm = utf8(String(g.name || '').slice(0, 12)).slice(0, 36); a.push(nm.length); nm.forEach(function (b) { a.push(b); });
    var js = (g.jumps || []).slice(0, 600), last = 0; vput(a, js.length);
    js.forEach(function (j) { vput(a, Math.max(0, j.T - last)); last = Math.max(last, j.T); vput(a, clamp(j.P | 0, 0, 1000)); });
    var sum = 0; a.forEach(function (b) { sum = (sum + b) & 255; }); a.push(sum ^ 0x5a);
    return 'HOP1-' + b64(a);
  }
  function decodeGhost(str) {
    try {
      var m = /HOP1-([A-Za-z0-9_-]{12,})/.exec(String(str || '')); if (!m) return null;
      var a = unb64(m[1]), sum = 0; for (var i = 0; i < a.length - 1; i++) sum = (sum + a[i]) & 255;
      if ((sum ^ 0x5a) !== a[a.length - 1] || a[0] !== 1) return null;
      var st = { a: a.slice(0, -1), i: 3 };
      var g = { v: 1, mode: MODE_CODE[a[1]] || 'classic', theme: THEMES[a[2]] || 'sweet' };
      g.seed = ((a[3] << 24) | (a[4] << 16) | (a[5] << 8) | a[6]) >>> 0; st.i = 7;
      g.score = vget(st);
      var n = st.a[st.i++]; g.name = unutf8(st.a.slice(st.i, st.i + n)); st.i += n;
      var cnt = vget(st), T = 0; g.jumps = [];
      for (var k = 0; k < cnt; k++) { T += vget(st); g.jumps.push({ T: T, P: Math.min(1000, vget(st)) }); }
      return g;
    } catch (e) { return null; }
  }
  /** 照挑戰碼把好友那一局重跑一次，核對分數（防止亂改的挑戰碼） */
  function replay(g, opts) {
    var tr = track(Object.assign({ seed: g.seed, mode: g.mode === 'race' ? 'classic' : g.mode, theme: g.theme }, opts || {})), run = runner({ name: g.name }), out = [];
    for (var k = 0; k < g.jumps.length && run.alive; k++) {
      var t0 = g.jumps[k].T / 100;
      if (plat(tr, run.idx).special === 'music' && !run.music && t0 - run.landT >= 2) stayBonus(tr, run, t0);
      var r = jump(tr, run, g.jumps[k].P / 1000, t0); out.push(r);
    }
    return { score: run.score, run: run, tr: tr, results: out, ok: run.score === g.score };
  }

  var API = {
    VERSION: VERSION, D_MAX: D_MAX, T_FULL: T_FULL, FOOT: FOOT, RACE_GAP: RACE_GAP, THEMES: THEMES, SPECIALS: SPECIALS, KINDS: KINDS,
    MODES: MODES, LEVELS: LEVELS, COOP_LEVELS: COOP_LEVELS, CHAPTERS: CHAPTERS, AI_LEVELS: AI_LEVELS, PERSONAS: PERSONAS, SKILLS: SKILLS,
    rng: rng, hashStr: hashStr, qp: qp, qt: qt, clamp: clamp, lerp: lerp,
    track: track, plat: plat, pose: pose, toLocal: toLocal, toWorld: toWorld, sdLocal: sdLocal, sdWorld: sdWorld, polyPts: polyPts, themeAt: themeAt, diffAt: diffAt,
    flight: flight, apex: apex, holdOf: holdOf, powerOf: powerOf, slideOf: slideOf,
    levelSpec: levelSpec, coopSpec: coopSpec,
    runner: runner, where: where, predict: predict, jump: jump, respawn: respawn, stayBonus: stayBonus, rescue: rescue, endOf: endOf,
    persona: persona, prof: prof, aiPlan: aiPlan, simulate: simulate,
    encodeGhost: encodeGhost, decodeGhost: decodeGhost, replay: replay
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else G.HopEngine = API;
})(typeof window !== 'undefined' ? window : this);
