// 新霓市・飲品調製小遊戲（舊巷奶茶店、海景咖啡館、家裡的飲料機）
// 介面：NeonMini.drink.open({ H, where: 'home' | 'teashop' | 'cafe' | 店名, order, supply, min, onDone(res) })，說明見 docs/neon-city/minigames.md
// 杯子 → 茶底 → 奶 → 甜度、冰塊 → 配料 → 倒入（按住）→ 搖杯（按住或連點）→ 封膜插吸管 → 成品（SVG 分層顏色）
// 扣材料／付錢／拿成品都在最後一步用一次 H.apply()；中途離開什麼都不扣。共用工具在 mini-toast.js 的 NeonMini._kit（要先載入）。
(function () {
  'use strict';
  var W = typeof window !== 'undefined' ? window : this;
  var NM = W.NeonMini = W.NeonMini || {};
  var K = NM._kit;
  if (!K) { if (W.console) console.warn('[新霓市小遊戲] 飲品調製需要先載入 mini-toast.js'); return; }

  // ===================== 資料與規則（純函式，Node 測試也能跑） =====================
  // cost：做一杯的基本價（NC，再乘各區物價倍率）；典型一杯「蜜桃烏龍＋燕麥奶＋椰果」＝ 36＋12＋5 ＝ 53
  var BASES = {
    jasmine: { w: '茉莉綠茶', col: '#C8C46A', cost: 32, en: 3, mood: 2 },
    oolong: { w: '蜜桃烏龍', col: '#D9976A', cost: 36, en: 3, mood: 3 },
    butterfly: { w: '蝶豆花茶', col: '#3F5BD0', cost: 38, en: 2, mood: 3 },
    berry: { w: '草莓果茶', col: '#E0566F', cost: 38, en: 2, mood: 3, food: 1 },
    black: { w: '紅茶', col: '#8E3E1E', cost: 30, en: 4, mood: 2 },
    coffee: { w: '咖啡', col: '#3A2114', cost: 45, en: 9, mood: 1 }
  };
  var BASE_ORDER = ['jasmine', 'oolong', 'butterfly', 'berry', 'black', 'coffee'];
  var MILKS = { fresh: { w: '鮮奶', col: '#F5EFE6', cost: 10, food: 3, mood: 1 }, oat: { w: '燕麥奶', col: '#E9DABF', cost: 12, food: 3, mood: 1 } };
  var MILK_ORDER = ['', 'fresh', 'oat'];
  var SUGARS = [[0, '無糖', 0], [3, '微糖', 1], [5, '半糖', 1], [7, '少糖', 2], [10, '全糖', 2]];
  var ICES = [['none', '去冰', 0], ['light', '微冰', 2], ['less', '少冰', 4], ['normal', '正常冰', 6]];
  var ADDS = { coconut: { w: '椰果', cost: 5, food: 2, mood: 0, col: '#FFF6DD' }, pearl: { w: '珍珠', cost: 5, food: 3, mood: 1, col: '#2A1A14' }, agar: { w: '寒天', cost: 5, food: 1, mood: 0, col: '#CFE6FF' }, berry: { w: '果粒', cost: 5, food: 1, mood: 1, col: '#D8344F' } };
  var ADD_ORDER = ['coconut', 'pearl', 'agar', 'berry'];
  var CUPS = [['glass', '玻璃杯', '店內用、插細吸管'], ['takeaway', '外帶杯', '封膜、插粗吸管']];
  var MAX_ADDS = 3, TARGET_FILL = 0.8, FILL_MAX = 1.12, STAR = 88, MAKE_MIN = 8;

  function sugarIdx(v) {
    if (typeof v === 'number') { for (var i = 0; i < SUGARS.length; i++) if (SUGARS[i][0] === v) return i; return -1; }
    v = String(v == null ? '' : v); for (var j = 0; j < SUGARS.length; j++) if (SUGARS[j][1] === v) return j;
    return /^\d+$/.test(v) ? sugarIdx(Number(v)) : -1;
  }
  function iceKey(v) { v = String(v == null ? '' : v); if (v === '正常') return 'normal'; for (var i = 0; i < ICES.length; i++) if (ICES[i][0] === v || ICES[i][1] === v) return ICES[i][0]; return ''; }
  function iceName(k) { for (var i = 0; i < ICES.length; i++) if (ICES[i][0] === k) return ICES[i][1]; return ''; }
  function iceCount(k) { for (var i = 0; i < ICES.length; i++) if (ICES[i][0] === k) return ICES[i][2]; return 0; }
  function sugarName(v) { var i = sugarIdx(v); return i >= 0 ? SUGARS[i][1] : ''; }
  function addsOf(c) { var a = Array.isArray(c.adds) ? c.adds : []; return ADD_ORDER.filter(function (k) { return a.indexOf(k) >= 0; }).slice(0, MAX_ADDS); }
  function pourScore(c) {
    if (c.ap) return 42;
    var f = Number(c.f) || 0; if (f < 0.05) return 0;
    var s = 50 * K.clamp(1 - Math.abs(f - TARGET_FILL) / 0.22, 0, 1); if (f > 1) s -= 15;
    return Math.max(0, Math.round(s));
  }
  function shakeScore(c) { return c.as ? 25 : Math.round(30 * K.clamp(Number(c.sh) || 0, 0, 1)); }
  function finishScore(c) { return c.cup === 'takeaway' ? (c.sl ? 10 : 0) + (c.st ? 10 : 0) : (c.st ? 20 : 0); }
  function drinkScore(c) { var p = { pour: pourScore(c), shake: shakeScore(c), finish: finishScore(c) }; p.total = K.clamp(p.pour + p.shake + p.finish, 0, 100); p.star = p.total >= STAR; return p; }
  // 自動命名：例「蜜桃烏龍燕麥拿鐵・半糖少冰・椰果」（最長 24 字，收藏的名字上限）
  function drinkName(c) {
    var B = BASES[c.base] || BASES.black, m = c.milk, core;
    if (c.base === 'coffee') core = m === 'oat' ? '燕麥拿鐵' : m === 'fresh' ? '拿鐵' : '黑咖啡';
    else core = B.w + (m === 'oat' ? '燕麥拿鐵' : m === 'fresh' ? '拿鐵' : '');
    var a = addsOf(c).map(function (k) { return ADDS[k].w; }).join('＋');
    return (core + '・' + sugarName(c.sugar) + iceName(c.ice) + (a ? '・' + a : '')).slice(0, 24);
  }
  function drinkId(c) { return 'drink.' + K.hash(['d1', c.base, c.milk || '', sugarIdx(c.sugar), c.ice, addsOf(c).join(',')].join('|')); }
  function drinkUse(c) {
    var B = BASES[c.base] || BASES.black, M = MILKS[c.milk], en = B.en || 0, mood = B.mood || 0, food = B.food || 0, si = sugarIdx(c.sugar);
    if (M) { food += M.food; mood += M.mood; }
    if (si >= 0) mood += SUGARS[si][2];
    addsOf(c).forEach(function (k) { food += ADDS[k].food; mood += ADDS[k].mood; });
    var o = { en: K.clamp(en, 0, 40), mood: K.clamp(mood, 0, 40), min: 3 }; if (food) o.food = K.clamp(food, 0, 40);
    return o;
  }
  function drinkPrice(c) { var B = BASES[c.base] || BASES.black, M = MILKS[c.milk]; return B.cost + (M ? M.cost : 0) + addsOf(c).length * 5; }
  function shopPrice(c, dist) { var C = W.NeonCatalog, m = (C && C.MULT && C.MULT[dist]) || 1; return Math.max(1, Math.round(drinkPrice(c) * m)); }
  function drinkMats(c) { var out = [['tea.' + c.base, 1]]; if (MILKS[c.milk]) out.push(['milk.' + c.milk, 1]); addsOf(c).forEach(function (k) { out.push(['add.' + k, 1]); }); return out; }
  // 最後一步交給 H.apply 的整筆變化；o：{ supply:'self'|'pay'|'shop', act:'eat'|'bag'|'deliver', min, dist, fav, from }
  function drinkFx(c, o) {
    o = o || {};
    var id = drinkId(c), u = drinkUse(c), fx = { min: o.min != null ? o.min : MAKE_MIN }, iv = {};
    if (o.supply === 'self') drinkMats(c).forEach(function (m) { iv[m[0]] = (iv[m[0]] || 0) - m[1]; });
    else if (o.supply === 'pay') fx.coin = -shopPrice(c, o.dist);
    if (o.act === 'bag') iv[id] = (iv[id] || 0) + 1;
    if (o.act === 'eat') { ['food', 'mood', 'en'].forEach(function (k) { if (u[k]) fx[k] = u[k]; }); fx.min += u.min || 0; }
    if (o.fav) fx.items = [{ id: 'recipe.' + id, n: drinkName(c), cat: '配方', from: String(o.from || '飲料機').slice(0, 24), note: drinkNote(c) }];
    if (Object.keys(iv).length) fx.inv = iv;
    if (!fx.min) delete fx.min;
    return fx;
  }
  function mixedCol(c) { var B = BASES[c.base] || BASES.black, M = MILKS[c.milk]; return M ? K.mix(B.col, M.col, c.base === 'coffee' ? 0.5 : c.base === 'butterfly' ? 0.4 : 0.45) : B.col; }
  function drinkNote(c) {
    var C = W.NeonCatalog, parts = [(CUPS.filter(function (x) { return x[0] === c.cup; })[0] || ['', ''])[1], C ? C.name('tea.' + c.base) : c.base, MILKS[c.milk] ? C.name('milk.' + c.milk) : '不加奶', sugarName(c.sugar), iceName(c.ice)];
    addsOf(c).forEach(function (k) { parts.push(C ? C.name('add.' + k) : k); });
    return parts.filter(Boolean).join('・').slice(0, 140);
  }
  // 對單：spec { base, milk（'' 或 'none' 代表不加奶）, sugar（數字或「半糖」）, ice（'less' 或「少冰」）, adds:[…] }；只比對有寫的項目
  function norm(pfx, v) { v = String(v == null ? '' : v); if (!v || v === 'none') return ''; return v.indexOf(pfx + '.') === 0 ? v : pfx + '.' + v; }
  function drinkMatch(c, spec) {
    if (!spec || typeof spec !== 'object') return null;
    var C = W.NeonCatalog, nm = function (id) { return id ? (C && C.name(id)) || id : '不加'; }, rows = [];
    if (spec.base) { var wb = norm('tea', spec.base), gb = 'tea.' + c.base; rows.push(['茶底', nm(wb), nm(gb), wb === gb]); }
    if (spec.milk !== undefined && spec.milk !== null) { var wm = norm('milk', spec.milk), gm = MILKS[c.milk] ? 'milk.' + c.milk : ''; rows.push(['奶', wm ? nm(wm) : '不加奶', gm ? nm(gm) : '不加奶', wm === gm]); }
    if (spec.sugar !== undefined && spec.sugar !== null && spec.sugar !== '') { var ws = sugarIdx(spec.sugar), gs = sugarIdx(c.sugar); rows.push(['甜度', ws >= 0 ? SUGARS[ws][1] : String(spec.sugar), gs >= 0 ? SUGARS[gs][1] : '—', ws >= 0 && ws === gs]); }
    if (spec.ice) { var wi = iceKey(spec.ice); rows.push(['冰塊', iceName(wi) || String(spec.ice), iceName(c.ice) || '—', !!wi && wi === c.ice]); }
    if (Array.isArray(spec.adds)) {
      var wa = spec.adds.map(function (x) { return String(x).replace(/^add\./, ''); }).filter(function (k) { return ADDS[k]; }).sort(), ga = addsOf(c).slice().sort();
      rows.push(['配料', wa.length ? wa.map(function (k) { return ADDS[k].w; }).join('、') : '不加', ga.length ? ga.map(function (k) { return ADDS[k].w; }).join('、') : '不加', wa.join(',') === ga.join(',')]);
    }
    var ok = rows.filter(function (r) { return r[3]; }).length;
    return { match: rows.length ? ok === rows.length : null, ratio: rows.length ? ok / rows.length : 1, rows: rows };
  }
  function orderSpecText(spec) {
    if (!spec) return '';
    var C = W.NeonCatalog, out = [];
    if (spec.base) out.push(C.name(norm('tea', spec.base)) || spec.base);
    if (spec.milk !== undefined && spec.milk !== null) out.push(norm('milk', spec.milk) ? C.name(norm('milk', spec.milk)) : '不加奶');
    if (spec.sugar !== undefined && spec.sugar !== null && spec.sugar !== '') out.push(sugarName(spec.sugar) || String(spec.sugar));
    if (spec.ice) out.push(iceName(iceKey(spec.ice)) || String(spec.ice));
    if (Array.isArray(spec.adds)) out.push(spec.adds.length ? '加' + spec.adds.map(function (x) { var k = String(x).replace(/^add\./, ''); return ADDS[k] ? ADDS[k].w : k; }).join('、') : '不加料');
    return out.join('・');
  }

  // ===================== 畫面（SVG：杯子分層顏色真的反映茶底、奶、配料） =====================
  var NS = 'http://www.w3.org/2000/svg', uidN = 0;
  function S_(tag, a, parent) { var e = document.createElementNS(NS, tag); Object.keys(a || {}).forEach(function (k) { e.setAttribute(k, a[k]); }); if (parent) parent.appendChild(e); return e; }
  var X = 180, TY = 44, BY = 252, TW = 70, BW = 52, TYi = TY + 4, BYi = BY - 6;
  function halfW(y) { return BW - 5 + (TW - BW) * (BYi - y) / (BYi - TYi); }
  function yAt(f) { return BYi - K.clamp(f, 0, 1.02) * (BYi - TYi); }
  function cupPath(inset) { var tw = TW - inset, bw = BW - inset, ty = TY + (inset ? 2 : 0), by = BY - inset; return 'M' + (X - tw) + ' ' + ty + 'L' + (X + tw) + ' ' + ty + 'L' + (X + bw) + ' ' + (by - 7) + 'Q' + (X + bw) + ' ' + by + ' ' + (X + bw - 7) + ' ' + by + 'L' + (X - bw + 7) + ' ' + by + 'Q' + (X - bw) + ' ' + by + ' ' + (X - bw) + ' ' + (by - 7) + 'Z'; }
  function buildSvg() {
    var id = 'nmd' + (++uidN);
    var svg = S_('svg', { viewBox: '0 0 360 280', class: 'nm-svg', role: 'img', 'aria-label': '飲料杯預覽' });
    var defs = S_('defs', {}, svg);
    var clip = S_('clipPath', { id: id + 'c' }, defs); S_('path', { d: cupPath(5) }, clip);
    var lg = S_('linearGradient', { id: id + 'l', x1: '0', y1: '0', x2: '0', y2: '1' }, defs);
    var stops = [0, 0.38, 0.62, 1].map(function (o) { return S_('stop', { offset: String(o), 'stop-color': '#888' }, lg); });
    var neon = S_('linearGradient', { id: id + 'n', x1: '0', y1: '0', x2: '1', y2: '0' }, defs);
    S_('stop', { offset: '0', 'stop-color': '#FF4FD8' }, neon); S_('stop', { offset: '.5', 'stop-color': '#9B6BFF' }, neon); S_('stop', { offset: '1', 'stop-color': '#41E8FF' }, neon);
    var glow = S_('radialGradient', { id: id + 'g', cx: '.5', cy: '0', r: '.9' }, defs);
    S_('stop', { offset: '0', 'stop-color': 'rgba(155,107,255,.24)' }, glow); S_('stop', { offset: '1', 'stop-color': 'rgba(155,107,255,0)' }, glow);
    // 台面
    S_('rect', { x: 0, y: 0, width: 360, height: 280, fill: '#131129' }, svg);
    S_('rect', { x: 0, y: 0, width: 360, height: 280, fill: 'url(#' + id + 'g)' }, svg);
    var gl = ''; for (var x = 0; x <= 360; x += 40) gl += 'M' + (x + 0.5) + ' 6V280'; for (var y = 46; y <= 280; y += 40) gl += 'M0 ' + (y + 0.5) + 'H360';
    S_('path', { d: gl, stroke: 'rgba(143,246,255,.05)', 'stroke-width': 1, fill: 'none' }, svg);
    S_('rect', { x: 0, y: 0, width: 360, height: 3, fill: 'url(#' + id + 'n)', opacity: 0.75 }, svg);
    var R = {};
    R.spill = S_('ellipse', { cx: X, cy: BY + 6, rx: 0, ry: 0, fill: 'rgba(217,151,106,.5)' }, svg);
    S_('ellipse', { cx: X, cy: BY + 3, rx: BW + 16, ry: 9, fill: 'rgba(0,0,0,.45)' }, svg);
    var steel = S_('linearGradient', { id: id + 's', x1: '0', y1: '0', x2: '1', y2: '0' }, defs);
    S_('stop', { offset: '0', 'stop-color': '#7D86A8' }, steel); S_('stop', { offset: '.45', 'stop-color': '#E4E8F5' }, steel); S_('stop', { offset: '1', 'stop-color': '#8C94B4' }, steel);
    R.pitcher = S_('g', { opacity: 0, transform: 'translate(' + (X - 26) + ' 27) rotate(112)' }, svg);
    S_('path', { d: 'M-21 0L21 0L16 50Q16 54 12 54L-12 54Q-16 54 -16 50Z', fill: 'url(#' + id + 's)', stroke: 'rgba(255,255,255,.55)', 'stroke-width': 1.2 }, R.pitcher);
    S_('path', { d: 'M21 8q12 4 10 18q-2 10 -12 12', fill: 'none', stroke: '#9AA3C2', 'stroke-width': 4, 'stroke-linecap': 'round' }, R.pitcher);
    S_('rect', { x: -21, y: -2, width: 42, height: 5, rx: 2, fill: '#C9CFE6' }, R.pitcher);
    R.cup = S_('g', {}, svg);
    var inner = S_('g', { 'clip-path': 'url(#' + id + 'c)' }, R.cup);
    R.liq = S_('rect', { x: X - TW, y: BYi, width: TW * 2, height: 0, fill: 'url(#' + id + 'l)', opacity: 0.92 }, inner);
    R.foam = S_('rect', { x: X - TW, y: BYi, width: TW * 2, height: 0, fill: 'rgba(255,255,255,.4)' }, inner);
    R.adds = S_('g', {}, inner);
    R.ice = S_('g', {}, inner);
    R.stream = S_('rect', { x: X - 28, y: 27, width: 7, height: 0, rx: 3.5, opacity: 0 }, R.cup);
    // 吸管：杯子裡的一段（透過杯子看，淡一點）＋杯口以上的一段
    var above = S_('clipPath', { id: id + 'a' }, defs); S_('rect', { x: 0, y: 0, width: 360, height: TY - 1 }, above);
    var sTr = 'rotate(9 ' + (X + 19) + ' 120)';
    R.strawIn = S_('rect', { x: X + 14, y: -6, width: 11, height: 230, rx: 5, fill: '#FF4FD8', opacity: 0, transform: sTr }, inner);
    R.body = S_('path', { d: cupPath(0), fill: 'rgba(255,255,255,.05)', stroke: 'rgba(220,235,255,.7)', 'stroke-width': 3, 'stroke-linejoin': 'round' }, R.cup);
    R.shine = S_('path', { d: 'M' + (X - TW + 12) + ' ' + (TY + 12) + 'L' + (X - BW + 9) + ' ' + (BY - 20), stroke: 'rgba(255,255,255,.22)', 'stroke-width': 6, 'stroke-linecap': 'round' }, R.cup);
    R.sticker = S_('g', { opacity: 0 }, R.cup);
    S_('rect', { x: X - 30, y: 150, width: 60, height: 22, rx: 8, fill: 'rgba(14,10,38,.55)', stroke: '#FF4FD8', 'stroke-width': 1.2 }, R.sticker);
    var tx = S_('text', { x: X, y: 165, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 800, fill: '#8FF6FF', 'font-family': 'Orbitron,system-ui,sans-serif', 'letter-spacing': '1' }, R.sticker); tx.textContent = 'NEON TEA';
    R.target = S_('g', {}, R.cup);
    var ty0 = yAt(TARGET_FILL);
    S_('line', { x1: X - halfW(ty0) - 2, y1: ty0, x2: X + halfW(ty0) + 2, y2: ty0, stroke: '#8FF6FF', 'stroke-width': 1.5, 'stroke-dasharray': '5 4', opacity: 0.9 }, R.target);
    S_('path', { d: 'M' + (X + halfW(ty0) + 10) + ' ' + ty0 + 'l8 -6v12z', fill: '#8FF6FF' }, R.target);
    var tt = S_('text', { x: X + halfW(ty0) + 22, y: ty0 + 4, 'font-size': 12, 'font-weight': 700, fill: '#8FF6FF', 'font-family': '"Noto Sans TC",system-ui,sans-serif' }, R.target); tt.textContent = '目標';
    R.seal = S_('g', { opacity: 0 }, R.cup);
    S_('rect', { x: X - TW - 3, y: TY - 5, width: TW * 2 + 6, height: 9, rx: 4, fill: 'url(#' + id + 'n)', opacity: 0.85 }, R.seal);
    S_('rect', { x: X - TW - 3, y: TY - 5, width: TW * 2 + 6, height: 3, rx: 2, fill: 'rgba(255,255,255,.45)' }, R.seal);
    R.straw = S_('g', { opacity: 0, 'clip-path': 'url(#' + id + 'a)' }, R.cup);
    R.strawR = S_('rect', { x: X + 14, y: -6, width: 11, height: 230, rx: 5, fill: '#FF4FD8', opacity: 0.95, transform: sTr }, R.straw);
    R.strawH = S_('rect', { x: X + 17, y: -6, width: 3, height: 230, rx: 1.5, fill: 'rgba(255,255,255,.45)', transform: sTr }, R.straw);
    R.base = S_('ellipse', { cx: X, cy: BY - 1, rx: BW - 2, ry: 5, fill: 'rgba(220,235,255,.18)', stroke: 'rgba(220,235,255,.5)', 'stroke-width': 1.5 }, R.cup);
    R.hint = S_('text', { x: X, y: 150, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700, fill: '#A9B3D8', 'font-family': '"Noto Sans TC",system-ui,sans-serif' }, svg);
    R.svg = svg; R.stops = stops;
    return R;
  }
  // 配料顆粒的位置（從杯底往上排，固定亂數）
  function addSlots(n) {
    var out = [], rnd = K.rng(42), row = 0;
    while (out.length < n && row < 6) {
      var y = BYi - 7 - row * 11, hw = halfW(y) - 7, cnt = Math.max(1, Math.floor((hw * 2) / 13));
      for (var i = 0; i < cnt && out.length < n; i++) out.push({ x: X - hw + (i + 0.5) * (hw * 2 / cnt) + (rnd() - 0.5) * 4, y: y + (rnd() - 0.5) * 3, r: rnd() * 1.6 });
      row++;
    }
    return out;
  }
  function drawAdds(R, adds) {
    while (R.adds.firstChild) R.adds.removeChild(R.adds.firstChild);
    if (!adds.length) return;
    var slots = addSlots(adds.length === 1 ? 14 : adds.length === 2 ? 18 : 20);
    slots.forEach(function (s, i) {
      var k = adds[i % adds.length], A = ADDS[k], deg = (s.r * 57.3).toFixed(0);
      if (k === 'pearl') { S_('circle', { cx: s.x, cy: s.y, r: 5.6, fill: A.col }, R.adds); S_('circle', { cx: s.x - 1.8, cy: s.y - 1.8, r: 1.4, fill: 'rgba(255,255,255,.35)' }, R.adds); }
      else if (k === 'coconut') S_('rect', { x: s.x - 4.5, y: s.y - 4.5, width: 9, height: 9, rx: 2, fill: 'rgba(255,248,226,.8)', stroke: 'rgba(255,255,255,.7)', 'stroke-width': 0.8, transform: 'rotate(' + deg + ' ' + s.x + ' ' + s.y + ')' }, R.adds);
      else if (k === 'agar') S_('rect', { x: s.x - 5, y: s.y - 4, width: 10, height: 8, rx: 2, fill: 'rgba(200,228,255,.5)', stroke: 'rgba(255,255,255,.75)', 'stroke-width': 0.8, transform: 'rotate(' + deg + ' ' + s.x + ' ' + s.y + ')' }, R.adds);
      else S_('path', { d: 'M' + (s.x - 4) + ' ' + s.y + 'q4 -7 8 0q-4 6 -8 0z', fill: A.col, transform: 'rotate(' + deg + ' ' + s.x + ' ' + s.y + ')' }, R.adds);
    });
  }
  var ICE_POS = [[-30, 0, 0.2], [10, -3, -0.3], [36, 2, 0.5], [-8, 4, 0.9], [24, 8, -0.6], [-42, 9, 0.4]];
  function drawIce(R, n) {
    while (R.ice.firstChild) R.ice.removeChild(R.ice.firstChild);
    for (var i = 0; i < n; i++) { var p = ICE_POS[i]; S_('rect', { x: X + p[0] - 10, y: p[1] - 10, width: 20, height: 20, rx: 4, fill: 'rgba(225,245,255,.3)', stroke: 'rgba(255,255,255,.6)', 'stroke-width': 1.2, transform: 'rotate(' + (p[2] * 57.3).toFixed(0) + ' ' + (X + p[0]) + ' ' + p[1] + ')' }, R.ice); }
  }

  // ===================== 遊戲本體 =====================
  var STEPS = ['杯子與茶底', '奶', '甜度與冰塊', '配料', '倒入', '搖杯與封膜', '完成'];
  function open(o) {
    o = o || {};
    var H = o.H || W.NeonHost, UI = W.NeonUI, C = W.NeonCatalog;
    if (!H || !UI || !C || typeof document === 'undefined') return null;
    if (UI.isOpen() && o.stack !== true && document.querySelector('.nm-svg')) return null;
    K.restore(H);
    var snap = H.snap(), where = String(o.where || 'home'), home = where === 'home';
    var supply = o.supply === 'self' || o.supply === 'pay' || o.supply === 'shop' ? o.supply : home ? 'self' : o.order ? 'shop' : 'pay';
    var order = o.order && typeof o.order === 'object' ? o.order : null, spec = order && order.spec && typeof order.spec === 'object' ? order.spec : null;
    var makeMin = o.min != null ? K.clamp(Math.round(o.min), 0, 200) : MAKE_MIN;
    var reduced = K.reduced(), finished = null, doneCalled = false;
    var place = where === 'teashop' ? '奶茶店' : where === 'cafe' ? '海景咖啡館' : home ? '家裡的飲料機' : (snap.locName || '店裡');
    var S = { step: 0, cup: '', base: '', milk: '', sugar: null, ice: '', adds: [], f: 0, ap: 0, pouring: false, sh: 0, as: 0, shaking: false, sl: 0, st: 0, fav: false, last: 0 };
    var G = K.shell({
      kick: 'NEON TEA BAR · ' + place, title: '飲品調製', order: order, orderSpec: orderSpecText(spec),
      sub: supply === 'self' ? '用背包裡的材料，完成時才會扣' : supply === 'pay' ? snap.distName + '・一杯照當區物價付費，完成時才付' : '店家提供材料（照單製作）',
      onClose: function () { S.pouring = false; S.shaking = false; if (!doneCalled) { doneCalled = true; var r = finished || { ok: false }; if (o.onDone) try { o.onDone(r); } catch (e) { console.warn('[新霓市小遊戲]', e); } } }
    });
    G.onPause = function () { S.pouring = false; S.shaking = false; };
    var R = buildSvg(); G.stage.appendChild(R.svg);
    var inv = function (id) { return (snap.inv || {})[id] || 0; };
    var refreshSnap = function () { try { snap = H.snap(); } catch (e) {} };
    function optDis(id) { return supply === 'self' && inv(id) <= 0; }
    var mult = (C.MULT && C.MULT[snap.dist]) || 1;
    function matSub(id, cost) { return supply === 'self' ? '背包 ×' + inv(id) : supply === 'shop' ? '店家提供' : cost ? '+' + Math.round(cost * mult) + ' NC' : ''; }
    function comp() { return { cup: S.cup, base: S.base, milk: S.milk, sugar: S.sugar, ice: S.ice, adds: S.adds.slice(), f: S.f, ap: S.ap, sh: S.sh, as: S.as, sl: S.sl, st: S.st }; }

    // —— 畫杯子 ——
    var addsKey = '', iceKey0 = -1, wob = 0;
    function render(ts) {
      var c = comp(), B = BASES[S.base], M = MILKS[S.milk];
      R.hint.textContent = S.cup ? '' : '先選杯子';
      R.cup.setAttribute('opacity', S.cup ? '1' : '0.35');
      var tk = S.cup === 'takeaway';
      R.body.setAttribute('stroke', tk ? 'rgba(255,255,255,.5)' : 'rgba(220,235,255,.75)'); R.body.setAttribute('stroke-width', tk ? '2' : '3.2');
      R.body.setAttribute('fill', tk ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.04)');
      R.base.setAttribute('opacity', tk ? '0.4' : '1');
      R.sticker.setAttribute('opacity', tk ? '1' : '0');
      // 液體顏色：沒搖之前奶浮在上面，搖越久越混
      var tea = B ? B.col : '#888888', top, bot;
      if (M) { var mx = mixedCol(c); top = K.mix(M.col, mx, S.sh); bot = K.mix(tea, mx, S.sh); }
      else { top = K.mix(tea, '#FFFFFF', 0.12); bot = K.mix(tea, '#000000', 0.1); }
      R.stops[0].setAttribute('stop-color', top); R.stops[1].setAttribute('stop-color', top); R.stops[2].setAttribute('stop-color', bot); R.stops[3].setAttribute('stop-color', K.mix(bot, '#000000', 0.08));
      var ly = yAt(S.f); R.liq.setAttribute('y', ly.toFixed(1)); R.liq.setAttribute('height', Math.max(0, BYi + 6 - ly).toFixed(1));
      var fh = S.f > 0.05 ? 7 * K.clamp(S.sh, 0, 1) : 0; R.foam.setAttribute('y', ly.toFixed(1)); R.foam.setAttribute('height', fh.toFixed(1)); R.foam.setAttribute('fill', K.mix(top, '#FFFFFF', 0.55)); R.foam.setAttribute('opacity', '0.55');
      var ak = S.adds.join(','); if (ak !== addsKey) { addsKey = ak; drawAdds(R, addsOf(c)); }
      var ic = iceCount(S.ice); if (ic !== iceKey0) { iceKey0 = ic; drawIce(R, ic); }
      var floatY = S.f > 0.12 ? ly + 9 : BYi - 30 - (S.adds.length ? 10 : 0); R.ice.setAttribute('transform', 'translate(0 ' + floatY.toFixed(1) + ')');
      // 倒的水流
      var pourOn = S.step === 4 && S.pouring;
      R.pitcher.setAttribute('opacity', S.step === 4 ? '1' : '0');
      R.stream.setAttribute('opacity', pourOn ? '0.92' : '0'); R.stream.setAttribute('fill', M && S.f > 0.45 ? M.col : tea);
      R.stream.setAttribute('height', Math.max(0, ly - 27).toFixed(1));
      if (pourOn && !reduced) R.stream.setAttribute('x', (X - 28 + Math.sin((ts || 0) / 60) * 1.2).toFixed(1));
      // 溢出
      var ov = Math.max(0, S.f - 1); R.spill.setAttribute('rx', ov > 0 ? (BW + 20 + ov * 260).toFixed(0) : '0'); R.spill.setAttribute('ry', ov > 0 ? (8 + ov * 40).toFixed(1) : '0'); R.spill.setAttribute('fill', K.mix(bot, '#000000', 0.2)); R.spill.setAttribute('opacity', '0.55');
      R.target.setAttribute('opacity', S.step === 4 ? '1' : '0.35');
      R.seal.setAttribute('opacity', tk && S.sl ? '1' : '0');
      R.straw.setAttribute('opacity', S.st ? '1' : '0'); R.strawIn.setAttribute('opacity', S.st ? '0.7' : '0');
      R.strawR.setAttribute('width', tk ? '11' : '6'); R.strawIn.setAttribute('width', tk ? '11' : '6'); R.strawR.setAttribute('fill', tk ? '#FF4FD8' : '#41E8FF'); R.strawIn.setAttribute('fill', tk ? '#FF4FD8' : '#41E8FF'); R.strawH.setAttribute('opacity', tk ? '1' : '0.6');
      // 搖杯晃動
      var ang = S.shaking && !reduced ? Math.sin((ts || 0) / 38) * 6 : 0; if (Math.abs(ang - wob) > 0.01 || ang === 0 && wob !== 0) { wob = ang; R.cup.setAttribute('transform', ang ? 'rotate(' + ang.toFixed(2) + ' ' + X + ' ' + (BY - 30) + ')' : ''); }
    }
    var dirty = false;
    function redraw() { if (dirty) return; dirty = true; G.raf('draw', function (ts) { dirty = false; render(ts); }); }

    // —— 倒、搖（按住）——
    function loop(ts) {
      if (!S.pouring && !S.shaking) return;
      var dt = S.last ? Math.min(0.1, (ts - S.last) / 1000) : 0; S.last = ts;
      if (S.pouring) { S.f = Math.min(FILL_MAX, S.f + 0.24 * dt); S.ap = 0; if (S.f >= FILL_MAX) { S.pouring = false; G.say('溢出來了！可以「倒掉重來」。', 'bad'); renderPanel(); } }
      if (S.shaking) { S.sh = Math.min(1, S.sh + 0.42 * dt); if (S.sh >= 1) { S.shaking = false; G.say('搖勻了！', 'ok'); renderPanel(); } }
      updUnder(); render(ts);
      if (S.pouring || S.shaking) G.raf('loop', loop);
    }
    function startLoop() { S.last = 0; G.raf('loop', loop); }
    // 杯子本身也可以按住來倒（畫布才用 touch-action:none）
    G.on(R.svg, 'pointerdown', function (e) { if (S.step !== 4 || finished) return; e.preventDefault(); try { R.svg.setPointerCapture(e.pointerId); } catch (x) {} startPour(); });
    var endSvg = function () { if (S.step === 4 && S.pouring) stopPour(); };
    G.on(R.svg, 'pointerup', endSvg); G.on(R.svg, 'pointercancel', endSvg);
    function startPour() { if (S.f >= FILL_MAX) { G.say('已經滿出來了，先「倒掉重來」。', 'bad'); return; } S.pouring = true; S.ap = 0; G.say('倒入中……到刻度線就放開。'); startLoop(); }
    function stopPour() {
      if (!S.pouring) { renderPanel(); return; } S.pouring = false;
      var p = pourScore(comp()); G.say(S.f > 1 ? '溢出來了！' : '液面 ' + Math.round(S.f * 100) + '%（目標 ' + Math.round(TARGET_FILL * 100) + '%）・倒入分數 ' + p + '／50', S.f > 1 ? 'bad' : Math.abs(S.f - TARGET_FILL) < 0.06 ? 'ok' : '');
      renderPanel(); render();
    }

    // —— 面板 ——
    var gauge = null;
    function updUnder() {
      if (!gauge) return;
      if (S.step === 4) { var pc = Math.round(S.f * 100); gauge.fl.style.width = K.clamp(S.f / FILL_MAX * 100, 0, 100).toFixed(1) + '%'; gauge.bar.setAttribute('aria-valuenow', String(pc)); gauge.bar.setAttribute('data-fill', S.f.toFixed(3)); gauge.now.textContent = pc + '%' + (S.f > 1 ? '（溢出）' : ''); }
      if (S.step === 5) { var sp = Math.round(S.sh * 100); gauge.fl.style.width = sp + '%'; gauge.bar.setAttribute('aria-valuenow', String(sp)); gauge.bar.setAttribute('data-shake', S.sh.toFixed(3)); gauge.now.textContent = sp + '%'; }
    }
    function bar(label, right, target) {
      var b = K.el('div', { class: 'nm-gauge plain', role: 'meter', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': '100' }), fl = K.el('i', { class: 'fl', 'aria-hidden': 'true' }); b.appendChild(fl);
      if (target != null) b.appendChild(K.el('i', { class: 'tg', 'aria-hidden': 'true', style: { left: (target * 100).toFixed(1) + '%' } }));
      var now = K.el('b'); gauge = { bar: b, fl: fl, now: now };
      G.under.appendChild(b); G.under.appendChild(K.el('div', { class: 'nm-read' }, [K.el('span', {}, [label + '：', now]), K.el('span', { text: right })]));
      updUnder();
    }
    function priceLine(P) {
      if (supply === 'pay' && S.base) P.appendChild(K.el('div', { class: 'nm-read', style: { margin: '2px 2px 0' } }, [K.el('span', { text: '這一杯' }), K.el('b', { 'data-price': String(shopPrice(comp(), snap.dist)), text: shopPrice(comp(), snap.dist) + ' NC（' + snap.distName + '物價）' })]));
    }
    function renderPanel() {
      var P = G.panel, st = S.step; P.textContent = ''; G.under.textContent = ''; gauge = null;
      if (st < 6) G.step(st, STEPS.length, STEPS[st]);
      G.small(st === 6);
      if (st === 0) panelBase(P);
      else if (st === 1) panelMilk(P);
      else if (st === 2) panelSugarIce(P);
      else if (st === 3) panelAdds(P);
      else if (st === 4) panelPour(P);
      else if (st === 5) panelShake(P);
      else panelFinish(P);
      navState(); redraw();
    }
    function canNext() {
      var st = S.step;
      if (st === 0) return !!(S.cup && S.base);
      if (st === 2) return S.sugar != null && !!S.ice;
      if (st === 4) return !S.pouring && S.f >= 0.05;
      if (st === 5) return !S.shaking && S.sh >= 1 && !!S.st && (S.cup !== 'takeaway' || !!S.sl);
      return true;
    }
    function navState() {
      if (finished) { G.nav(null, true, '完成'); return; }
      var st = S.step;
      if (st === 6) G.nav(true, null);
      else G.nav(st === 0 ? null : !(S.pouring || S.shaking), canNext(), '下一步 ›');
    }
    function fxText(u) { var a = []; if (u.food) a.push('飽食 +' + u.food); if (u.mood) a.push('心情 ' + (u.mood > 0 ? '+' : '') + u.mood); if (u.en) a.push('精力 +' + u.en); return a.join('・'); }
    function panelBase(P) {
      P.appendChild(K.sec('杯子'));
      P.appendChild(K.opts(CUPS.map(function (c) { return K.opt({ k: 'cup.' + c[0], title: c[1], sub: c[2], on: S.cup === c[0], run: function () { S.cup = c[0]; if (c[0] === 'glass') S.sl = 0; renderPanel(); } }); })));
      P.appendChild(K.sec('茶底'));
      P.appendChild(K.opts(BASE_ORDER.map(function (k) { var id = 'tea.' + k; return K.opt({ k: id, title: C.name(id) === '咖啡豆' ? '咖啡' : C.name(id), sub: matSub(id), sw: BASES[k].col, on: S.base === k, dis: optDis(id), why: '缺少材料', run: function () { S.base = k; renderPanel(); } }); })));
      priceLine(P);
      if (supply === 'self') P.appendChild(UI.note('沒有的材料要先去便利商店買；完成時茶底、奶、每種配料各扣 1 份。'));
      var mine = Object.keys(snap.inv || {}).filter(function (id) { return id.indexOf('drink.') === 0 && C.get(id); });
      if (mine.length) {
        P.appendChild(K.sec('背包裡調好的飲料'));
        mine.slice(0, 6).forEach(function (id) {
          var it = C.get(id), u = K.cleanUse(it.use), b = UI.btn('喝掉一杯', function () {
            var fx = Object.assign({ inv: {} }, u); fx.inv[id] = -1; var r = H.apply(fx, 'mini');
            if (!r.ok) { G.say(r.err || '沒辦法喝', 'bad'); b.disabled = false; return; }
            G.say('喝掉了「' + it.n + '」。' + fxText(u), 'ok'); H.log('你喝掉了自己調的「' + it.n + '」。', 'act'); refreshSnap(); renderPanel();
          });
          b.setAttribute('data-eat', id);
          P.appendChild(K.el('div', { class: 'nui-row', style: { cursor: 'default' } }, [K.el('span', { class: 'rt' }, [K.el('b', { text: it.n + ' ×' + snap.inv[id] }), K.el('span', { text: fxText(u) })]), b]));
        });
      }
      if (!order) P.appendChild(K.favSection({ H: H, kind: 'd', snap: snap, label: '收藏的配方', unit: '配方', useSub: '照這份配方再調一杯（倒和搖還是要自己來）', onUse: usePreset, say: G.say, onChange: function () { refreshSnap(); renderPanel(); } }));
    }
    function usePreset(c) {
      if (!c || !BASES[c.base]) return;
      var need = drinkMats(c).filter(function (m) { return optDis(m[0]); });
      if (need.length) { G.say('缺少材料：' + need.map(function (m) { return C.name(m[0]); }).join('、') + '（可以去便利商店買）', 'bad'); return; }
      S.cup = c.cup === 'takeaway' ? 'takeaway' : 'glass'; S.base = c.base; S.milk = MILKS[c.milk] ? c.milk : ''; S.sugar = sugarIdx(c.sugar) >= 0 ? SUGARS[sugarIdx(c.sugar)][0] : 5; S.ice = iceKey(c.ice) || 'less'; S.adds = addsOf(c);
      S.f = 0; S.ap = 0; S.sh = 0; S.as = 0; S.sl = 0; S.st = 0;
      G.say('套用了配方：' + drinkName(comp()) + '。', 'ok'); go(4);
    }
    function panelMilk(P) {
      P.appendChild(K.sec('加奶'));
      P.appendChild(K.opts(MILK_ORDER.map(function (k) {
        if (!k) return K.opt({ k: 'milk.none', title: '不加奶', sub: '清爽', on: !S.milk, run: function () { S.milk = ''; renderPanel(); } });
        var id = 'milk.' + k; return K.opt({ k: id, title: C.name(id), sub: matSub(id, MILKS[k].cost), sw: MILKS[k].col, on: S.milk === k, dis: optDis(id), why: '缺少材料', run: function () { S.milk = k; renderPanel(); } });
      })));
      priceLine(P);
    }
    function panelSugarIce(P) {
      P.appendChild(K.sec('甜度'));
      P.appendChild(K.opts(SUGARS.map(function (s) { return K.opt({ k: 'sugar.' + s[0], title: s[1], on: S.sugar === s[0], run: function () { S.sugar = s[0]; renderPanel(); } }); })));
      P.appendChild(K.sec('冰塊'));
      P.appendChild(K.opts(ICES.map(function (s) { return K.opt({ k: 'ice.' + s[0], title: s[1], on: S.ice === s[0], run: function () { S.ice = s[0]; renderPanel(); } }); })));
      if (!canNext()) P.appendChild(UI.note('甜度和冰塊都選好，才能下一步。'));
    }
    function panelAdds(P) {
      P.appendChild(K.sec('配料（最多 ' + MAX_ADDS + ' 種，可不加）'));
      P.appendChild(K.opts(ADD_ORDER.map(function (k) {
        var id = 'add.' + k, on = S.adds.indexOf(k) >= 0, full = !on && S.adds.length >= MAX_ADDS;
        return K.opt({ k: id, title: C.name(id), sub: matSub(id, ADDS[k].cost), on: on, dis: optDis(id) || full, why: optDis(id) ? '缺少材料' : '最多 3 種', run: function () { if (on) S.adds = S.adds.filter(function (x) { return x !== k; }); else S.adds.push(k); renderPanel(); } });
      })));
      priceLine(P);
    }
    function panelPour(P) {
      bar('液面', '刻度線 ' + Math.round(TARGET_FILL * 100) + '%', TARGET_FILL / FILL_MAX);
      var tools = K.el('div', { class: 'nm-tools' });
      var hb = UI.btn(S.pouring ? '倒入中…' : '按住「倒」', function () {}, { once: false, primary: true, dis: S.f >= FILL_MAX });
      hb.setAttribute('data-pour', 'hold'); K.hold(hb, startPour, stopPour); tools.appendChild(hb);
      var au = UI.btn('自動倒好', function () { S.f = TARGET_FILL; S.ap = 1; G.say('幫你倒到刻度線了（分數比自己倒準略低）。', 'ok'); renderPanel(); }, { once: false }); au.setAttribute('data-pour', 'auto'); tools.appendChild(au);
      var rs = UI.btn('倒掉重來', function () { S.f = 0; S.ap = 0; S.sh = 0; S.as = 0; S.sl = 0; S.st = 0; G.say('倒掉了，重新來。'); renderPanel(); }, { once: false, dis: S.f <= 0 }); rs.setAttribute('data-pour', 'reset'); tools.appendChild(rs);
      P.appendChild(tools);
      P.appendChild(UI.note('按住「倒」或直接按住杯子，放開就停。太少或溢出來都會扣分；「自動倒好」給不方便按住的人用。'));
    }
    function panelShake(P) {
      bar('搖勻', S.sh >= 1 ? '搖好了' : '按住或連點');
      var tools = K.el('div', { class: 'nm-tools' });
      var t0 = 0;
      var hb = UI.btn(S.sh >= 1 ? '搖好了' : '按住「搖」', function () {}, { once: false, primary: S.sh < 1, dis: S.sh >= 1 });
      hb.setAttribute('data-shake', 'hold');
      K.hold(hb, function () { if (S.sh >= 1) return; S.shaking = true; t0 = Date.now(); startLoop(); }, function (ms) {
        if (!S.shaking && S.sh < 1) return;
        S.shaking = false; if (ms < 220 && S.sh < 1) S.sh = Math.min(1, S.sh + 0.12);   // 連點：每點一下 +12%
        S.as = 0; if (S.sh >= 1) G.say('搖勻了！', 'ok'); renderPanel();
      });
      tools.appendChild(hb);
      var au = UI.btn('自動搖勻', function () { S.sh = 1; S.as = 1; G.say('幫你搖勻了（分數略低）。', 'ok'); renderPanel(); }, { once: false, dis: S.sh >= 1 }); au.setAttribute('data-shake', 'auto'); tools.appendChild(au);
      P.appendChild(tools);
      P.appendChild(K.sec(S.cup === 'takeaway' ? '封膜、插吸管' : '插吸管'));
      var t2 = K.el('div', { class: 'nm-tools' });
      if (S.cup === 'takeaway') { var sl = UI.btn(S.sl ? '已封膜' : '封膜', function () { S.sl = 1; G.say('封好膜了。', 'ok'); renderPanel(); }, { dis: S.sl || S.sh < 1, why: S.sl ? '' : '先搖勻' }); sl.setAttribute('data-seal', '1'); t2.appendChild(sl); }
      var sw = UI.btn(S.st ? '已插吸管' : '插吸管', function () { S.st = 1; G.say('插好吸管了，可以看成品了！', 'ok'); renderPanel(); }, { dis: S.st || S.sh < 1 || (S.cup === 'takeaway' && !S.sl), why: S.st ? '' : S.sh < 1 ? '先搖勻' : '先封膜' }); sw.setAttribute('data-straw', '1'); t2.appendChild(sw);
      P.appendChild(t2);
    }
    function summary() {
      var c = comp(), sc = drinkScore(c), m = drinkMatch(c, spec), total = m ? Math.round(sc.total * 0.4 + m.ratio * 60) : sc.total;
      return { c: c, sc: sc, m: m, total: total, name: drinkName(c), id: drinkId(c), use: drinkUse(c), mats: drinkMats(c), price: drinkPrice(c) };
    }
    function fxFor(Rr, act) { return drinkFx(Rr.c, { supply: supply, act: act, min: makeMin, dist: snap.dist, fav: S.fav, from: place }); }
    function recipeItem(Rr) { return drinkFx(Rr.c, { supply: 'shop', act: 'deliver', min: 0, fav: true, from: place }).items[0]; }
    function hasRecipe(Rr) { return (snap.items || []).some(function (x) { return x.id === 'recipe.' + Rr.id; }); }
    function panelFinish(P) {
      var Rr = summary();
      G.step(6, STEPS.length, STEPS[6]);
      P.appendChild(K.el('div', { class: 'nm-big', 'data-name': Rr.name, text: Rr.name }));
      P.appendChild(K.el('div', { class: 'nm-score' }, [K.el('b', { text: String(Rr.total) }), K.el('span', { text: '分' + (Rr.sc.star ? '・招牌等級' : '') + '・喝下去 ' + fxText(Rr.use) })]));
      P.appendChild(UI.bar(Rr.total));
      if (Rr.m) P.appendChild(K.cmpLine(Rr.m));
      var already = hasRecipe(Rr), full = !already && K.favFull(snap, 'd');
      if (full) S.fav = false;
      P.appendChild(K.el('div', { style: { marginTop: '12px' } }, [K.opt({ k: 'fav', title: already ? '已收藏這份配方' : S.fav ? '✓ 同時收藏配方' : '同時收藏配方', sub: already ? '在收藏裡' : '放進收藏，之後可以照著調（最多 ' + K.FAVCAP + ' 份）', on: S.fav || already, dis: already || full, why: already ? '在收藏裡' : K.FULLWHY, run: function () { S.fav = !S.fav; renderPanel(); } })]));
      var acts = K.el('div', { class: 'nm-acts' }), list = [];
      if (order) list.push(['deliver', '交給客人', true]);
      if (supply !== 'shop') { list.push(['eat', '喝掉', !order]); list.push(['bag', '放進背包', false]); }
      list.forEach(function (a) {
        var ck = H.check(fxFor(Rr, a[0]));
        var b = UI.btn(a[1], function () { finish(a[0], b); }, { primary: a[2], dis: !ck.ok, why: ck.err }); b.setAttribute('data-act', a[0]); acts.appendChild(b);
      });
      P.appendChild(acts);
      var matTxt = Rr.mats.map(function (m) { return C.name(m[0]) + ' ×' + m[1]; }).join('、');
      P.appendChild(UI.note(supply === 'self' ? '完成時會用掉：' + matTxt + '；花 ' + makeMin + ' 分鐘' : supply === 'pay' ? '這一杯 ' + shopPrice(Rr.c, snap.dist) + ' NC（照' + snap.distName + '物價）' : '材料由店家提供：' + matTxt));
      if (Rr.m) { P.appendChild(K.sec('對單')); P.appendChild(K.cmpTable(Rr.m)); }
      P.appendChild(K.sec('分數'));
      P.appendChild(UI.kv([['倒入', Rr.sc.pour + '／50（液面 ' + Math.round(S.f * 100) + '%' + (S.ap ? '・自動' : '') + '）'], ['搖杯', Rr.sc.shake + '／30' + (S.as ? '（自動）' : '')], ['封膜吸管', Rr.sc.finish + '／20']]));
    }
    function finish(act, b) {
      if (finished) return;
      var Rr = summary(), fx = fxFor(Rr, act);
      var def = { i: Rr.id, n: Rr.name, p: Rr.price, u: Rr.use, c: { cup: S.cup, base: S.base, milk: S.milk, sugar: S.sugar, ice: S.ice, adds: addsOf(Rr.c) }, a: snap.day, f: S.fav ? 1 : 0 };
      K.reg(def);
      var r = H.apply(fx, 'mini');
      if (!r.ok) { G.say(r.err || '沒辦法完成', 'bad'); b.disabled = false; return; }
      K.remember(H, 'd', def); refreshSnap();
      finished = { ok: true, id: Rr.id, name: Rr.name, score: Rr.total, match: Rr.m ? Rr.m.match : null, action: act, recipe: S.fav };
      G.done = true;
      H.log('你調了一杯「' + Rr.name + '」，' + (act === 'eat' ? '當場喝掉了。' : act === 'bag' ? '放進背包。' : '交給客人。'), 'act');
      var P = G.panel; P.textContent = ''; G.under.textContent = ''; G.say(''); G.stepsEl.style.display = 'none'; G.small(true);
      P.appendChild(K.el('div', { class: 'nui-k', text: 'COMPLETE', style: { marginTop: '6px' } }));
      P.appendChild(K.el('div', { class: 'nm-big', 'data-name': Rr.name, text: (act === 'eat' ? '喝掉了「' + Rr.name + '」' : act === 'bag' ? '放進背包：' + Rr.name + ' ×1' : '交給客人：' + Rr.name) }));
      P.appendChild(K.el('div', { class: 'nm-score', 'data-match': String(finished.match) }, [K.el('b', { text: String(Rr.total) }), K.el('span', { text: '分' + (Rr.m ? (Rr.m.match ? '・完全照單' : '・和客人的單不太一樣') : '') })]));
      if (act === 'eat') P.appendChild(UI.p(fxText(Rr.use)));
      var box = K.el('div', { class: 'nm-acts' });
      if (!hasRecipe(Rr)) {
        var fFull = K.favFull(snap, 'd');
        var fb = UI.btn('收藏這份配方', function () {
          if (K.favFull(snap, 'd')) { G.say(K.FULLWHY, 'bad'); return; }
          var rr = H.apply({ items: [recipeItem(Rr)] }, 'mini');
          if (!rr.ok) { G.say(rr.err, 'bad'); fb.disabled = false; return; }
          K.setFav(H, 'd', Rr.id); refreshSnap(); finished.recipe = true; fb.textContent = '已收藏配方'; G.say('收藏好了，之後可以在飲料機「照這份配方再調一杯」。', 'ok');
        }, { dis: fFull, why: K.FULLWHY }); fb.setAttribute('data-act', 'fav'); box.appendChild(fb);
      } else box.appendChild(UI.note('這份配方已經在收藏裡。'));
      P.appendChild(box);
      G.onNext = function () { G.close(); };
      navState(); G.scrollTop(); redraw();
    }
    function go(st) { S.pouring = false; S.shaking = false; S.step = st; renderPanel(); G.scrollTop(); }
    G.onNext = function () {
      if (finished) { G.close(); return; }
      if (!canNext()) { G.say(S.step === 0 ? '先選杯子和茶底。' : S.step === 2 ? '先選甜度和冰塊。' : S.step === 4 ? '先倒一點進去。' : '先搖勻、' + (S.cup === 'takeaway' ? '封膜、' : '') + '插吸管。', 'bad'); return; }
      G.say(''); if (S.step < 6) go(S.step + 1);
    };
    G.onBack = function () { if (finished) return; G.say(''); if (S.step > 0) go(S.step - 1); };
    renderPanel();
    return { close: function () { G.done = true; G.h.close('all'); }, state: S };
  }

  NM.drink = {
    v: 1,
    open: open,
    R: {
      BASES: BASES, BASE_ORDER: BASE_ORDER, MILKS: MILKS, MILK_ORDER: MILK_ORDER, SUGARS: SUGARS, ICES: ICES, ADDS: ADDS, ADD_ORDER: ADD_ORDER, CUPS: CUPS,
      MAX_ADDS: MAX_ADDS, TARGET_FILL: TARGET_FILL, STAR: STAR, MAKE_MIN: MAKE_MIN,
      fx: drinkFx, score: drinkScore, name: drinkName, id: drinkId, use: drinkUse, price: drinkPrice, shopPrice: shopPrice, mats: drinkMats, match: drinkMatch, note: drinkNote, color: mixedCol, sugarIdx: sugarIdx, iceKey: iceKey
    }
  };
})();
