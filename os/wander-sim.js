/* 餘溫・平行漫遊 WANDER — 旅行模擬引擎（window.WanderSim；不碰畫面，node 也能跑：node tools/wander-test/run.js）
   sim = WanderSim.create(WanderCity.build() 的結果, { chars:[{ id, name, color, avatar, tone, traits?, likes?, partner?, family? }], seed, start: Date })
   sim.advance(遊戲分鐘)   往前推進（每一步最多 1 分鐘；高倍速與離線補算只是多跑幾步，不播動畫）
   sim.S                    整份存檔（純資料，JSON 化就能存；WanderSim.load(city, 存檔) 接回去）
   四層：人格決策（score：需求 × 性格 × 天氣 × 距離 × 花費）→ 行程規劃（planDay：午餐、黃昏、晚餐、回民宿四個集合點，中間各自行動）
        → 動作執行（隊伍 party 的狀態機：idle／move／act／wait／sleep；沿 WanderCity 的路線一段一段走，輪渡要等船）
        → 事件記憶（emit：每個步驟寫一筆事件；照片、消費、背包、收藏都跟著事件變）。
   時間線上的每一句話都是某個步驟真的執行之後才寫的；沒有任何地方會憑空補一段旅行記憶。 */
(function (root) {
  'use strict';
  var DATA = root.WanderData || (typeof require === 'function' ? require('./wander-data.js') : null);
  var TX0 = root.WanderText || (typeof require === 'function' ? require('./wander-text.js') : null);
  var DAY = 1440;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hashStr(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  var MEAL = { breakfast: 1, restaurant: 1, noodle: 1, snack: 1, bistro: 1 }, LIGHT = { cafe: 1, dessert: 1, tea: 1 };
  var SHOPK = { book: 1, record: 1, fashion: 1, stationery: 1, scent: 1, toy: 1, dept: 1, flower: 1, souvenir: 1, antique: 1, mall: 1 };
  var SEEK = { view: 1, park: 1, street: 1, landmark: 1, museum: 1, gallery: 1, garden: 1, deck: 1, aquarium: 1, themepark: 1, cruise: 1 };
  var OUT = { view: 1, park: 1, street: 1, landmark: 1, garden: 1, themepark: 1, snack: 1, cruise: 1 };
  var DUR = { breakfast: [18, 28], restaurant: [48, 70], noodle: [22, 34], snack: [40, 60], bistro: [60, 85], cafe: [38, 68], dessert: [24, 40], tea: [40, 60], view: [22, 46], park: [24, 48], street: [28, 55], landmark: [10, 18], museum: [60, 95], gallery: [45, 70], garden: [50, 78], deck: [44, 66], aquarium: [70, 96], themepark: [110, 160], cruise: [52, 56], conv: [5, 9], stay: [45, 90] };
  Object.keys(SHOPK).forEach(function (k) { DUR[k] = [14, 34]; });
  var NEED = ['energy', 'satiety', 'mood', 'explore', 'social', 'comfort'];
  var TRAITS = ['curiosity', 'social', 'foodie', 'shopper', 'artsy', 'stamina', 'early', 'photo'];
  var ALLTAGS = ['sweet', 'salty', 'spicy', 'light', 'rich', 'coffee', 'tea', 'local', 'quiet', 'view', 'art', 'cute', 'style', 'music', 'history', 'walk', 'cat', 'cold', 'wine'];
  var WXT = { // 各季節的天氣機率（清晨另外有起霧的機會）
    winter: [['clear', 30], ['partly', 26], ['cloudy', 20], ['overcast', 10], ['drizzle', 8], ['rain', 4], ['snow', 2]],
    spring: [['clear', 26], ['partly', 26], ['cloudy', 18], ['overcast', 8], ['drizzle', 12], ['rain', 10]],
    summer: [['clear', 30], ['partly', 26], ['cloudy', 14], ['drizzle', 8], ['rain', 12], ['storm', 10]],
    autumn: [['clear', 36], ['partly', 28], ['cloudy', 16], ['overcast', 8], ['drizzle', 8], ['rain', 4]]
  };
  var WXV = { clear: [0.08, 0, 0, 0], partly: [0.34, 0, 0, 0], cloudy: [0.62, 0, 0, 0], overcast: [0.9, 0, 0, 0], drizzle: [0.85, 0.35, 0, 0], rain: [0.95, 0.8, 0, 0], storm: [1, 1, 0, 0], snow: [0.9, 0, 0.7, 0], fog: [0.5, 0, 0, 0.75] };
  var TEMP = { winter: [4, 11], spring: [12, 21], summer: [25, 33], autumn: [14, 23] };

  function build(city, S, opts) {
    var TX = (opts && opts.text) || (TX0.forCity ? TX0.forCity(city.def.id) : TX0), def = city.def, POI = city.poi, INN = POI.inn, listeners = {}, rtCache = new Map(), sim;
    /* 每座城市自己的行程設定（wander-data.js 的 plan）：傍晚看風景去哪、下雨改去哪、晚上去哪、報時的鐘在哪、拍天際線朝哪裡看。沒給的就用空清單，行程照樣排得出來 */
    var PLAN = def.plan || {}, CLIM = def.climate || {}, WXT_ = CLIM.wx || WXT, TEMP_ = CLIM.temp || TEMP;
    function have(list) { return (list || []).filter(function (id) { return POI[id]; }); }
    function lineName(id) { var ln = (def.metro || []).filter(function (l) { return l.id === id; })[0]; return ln ? ln.name : '地鐵'; }
    var poiIdx = {}; city.pois.forEach(function (p, i) { poiIdx[p.id] = i; });
    function rnd() { var a = (S.rs = (S.rs + 0x6D2B79F5) | 0), t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    function ri(a, b) { return a + Math.floor(rnd() * (b - a + 1)); }
    function pick(arr) { return arr[Math.floor(rnd() * arr.length) % arr.length]; }
    function on(type, fn) { (listeners[type] = listeners[type] || []).push(fn); return function () { var l = listeners[type], i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); }; }
    function fire(type, a, b) { var l = listeners[type]; if (l) for (var i = 0; i < l.length; i++) try { l[i](a, b); } catch (e) { /* 略過 */ } }

    // ---------- 時間 ----------
    function hod(t) { return (((t == null ? S.t : t) % DAY) + DAY) % DAY / 60; }
    function dayOf(t) { return Math.floor((t == null ? S.t : t) / DAY); }
    function dateOf(d) { var a = S.day0; return new Date(a[0], a[1], a[2] + d); }
    function doy(d) { return DATA.dayOfYear(dateOf(d)); }
    function season() { return S.season; }
    function sunOf(d, h) { return DATA.sun(def, doy(d), h); }
    function fmt(t) { var m = Math.floor((((t % DAY) + DAY) % DAY)), h = Math.floor(m / 60); return (h < 10 ? '0' : '') + h + ':' + (m % 60 < 10 ? '0' : '') + (m % 60); }

    // ---------- 天氣（每 3 小時一格，格與格之間連續內插）----------
    function wxSlot(i) {
      if (S.wx[i]) return S.wx[i];
      var prev = i > 0 ? wxSlot(i - 1) : null, d = Math.floor(i / 8), h = (i % 8) * 3, tb = WXT_[season()], k, r = hashStr(S.seed + ':wx:' + i) / 4294967296, r2 = hashStr(S.seed + ':wy:' + i) / 4294967296;
      if (d === 0) k = h < 15 ? 'clear' : 'partly';
      else if (prev && r2 < 0.56) k = prev.k === 'fog' ? 'partly' : prev.k;
      else { var tot = 0, acc = 0; tb.forEach(function (x) { tot += x[1]; }); k = tb[0][0]; for (var j = 0; j < tb.length; j++) { acc += tb[j][1]; if (r * tot < acc) { k = tb[j][0]; break; } } }
      if (d > 0 && h === 6 && r2 > 0.9 && (k === 'clear' || k === 'partly' || k === 'cloudy')) k = 'fog';
      if (S.wxF && i >= S.wxFi) k = S.wxF;
      var tr = TEMP_[season()], temp = Math.round(tr[0] + (tr[1] - tr[0]) * clamp(Math.sin((h + 1.5 - 6) / 24 * Math.PI * 2) * 0.5 + 0.5, 0, 1) - (WXV[k][1] > 0 ? 2 : 0));
      if (k === 'snow' && temp > 3) { if (S.wxF === 'snow' && i >= S.wxFi) temp = Math.min(temp, 1); else k = 'drizzle'; }   // 天氣是玩家指定的雪：把氣溫壓到 1° 以下，不改成雨
      return (S.wx[i] = { k: k, wind: d === 0 ? 1 : Math.min(3, Math.floor(r2 * 3.4)), temp: temp });
    }
    function wxAt(t) {
      t = t == null ? S.t : t; var f = t / 180 - 0.5, i = Math.floor(f), u = f - i, a = wxSlot(Math.max(0, i)), b = wxSlot(Math.max(0, i + 1)), va = WXV[a.k], vb = WXV[b.k], s = u * u * (3 - 2 * u);
      var now = wxSlot(Math.max(0, Math.floor(t / 180)));
      return { k: now.k, cloud: va[0] + (vb[0] - va[0]) * s, rain: va[1] + (vb[1] - va[1]) * s, snow: va[2] + (vb[2] - va[2]) * s, fog: va[3] + (vb[3] - va[3]) * s, wind: (a.wind + (b.wind - a.wind) * s) / 3, windLv: now.wind, temp: Math.round(a.temp + (b.temp - a.temp) * s), wet: S.wet, cover: S.cover };
    }

    // ---------- 文字 ----------
    function C(id) { return S.chars[S.ci[id]]; }
    function nm(id) { return C(id).name; }
    function gname(ids) { return ids.length >= 3 && ids.length === S.chars.length ? '大家' : TX.names(ids.map(nm)); }
    function vars(P, v) { var o = { g: gname(P.m), a: nm(P.m[0]), cur: def.currency }; if (P.m.length > 1) o.b = nm(P.m[1]); if (v) for (var k in v) o[k] = v[k]; return o; }
    function quote(c, key, chance) {
      if (rnd() > (chance == null ? 0.5 : chance)) return null;
      if (c.phrases && c.phrases.length && rnd() < 0.18) return { by: c.id, text: pick(c.phrases) };
      var tn = TX.TONES[c.tone] || TX.TONES.soft, arr = tn[key]; return arr ? { by: c.id, text: pick(arr) } : null;
    }
    function ambFor(c) {
      var p = c.at ? POI[c.at] : null, w = wxAt(), n = sunOf(dayOf(), hod()).el < -0.05, key = 'amb_street';
      if (c.st === 'metro') key = 'amb_transit'; else if (c.st === 'ferry') key = 'amb_river';
      else if (p) { var k = p.k; key = k === 'stay' ? 'amb_inn' : (k === 'view' || k === 'pier' || k === 'cruise') ? 'amb_river' : k === 'park' || k === 'garden' ? 'amb_park' : LIGHT[k] ? 'amb_cafe' : MEAL[k] ? 'amb_food' : SHOPK[k] || k === 'conv' ? 'amb_shop' : (k === 'museum' || k === 'gallery' || k === 'deck' || k === 'aquarium') ? 'amb_indoor' : 'amb_street'; }
      if (w.rain > 0.3 && (key === 'amb_street' || key === 'amb_park')) key = 'amb_rain'; else if (n && (key === 'amb_street' || key === 'amb_river') && rnd() < 0.6) key = 'amb_night';
      return TX.say(key, null, rnd);
    }
    /* 寫一筆事件。who＝角色 id 陣列；o：{ ty 類別, text, poi, q 引言, photo, cost, item, key 重要 } */
    function emit(who, o) {
      var e = { id: S.nid++, t: Math.round(S.t * 100) / 100, d: dayOf(), who: who.slice(), ty: o.ty || 'explore', text: o.text, poi: o.poi || null };
      var c0 = C(who[0]); if (c0) { e.x = Math.round(c0.x); e.z = Math.round(c0.z); }
      if (o.q) e.q = o.q; if (o.photo != null) e.photo = o.photo; if (o.cost) e.cost = o.cost; if (o.item) e.item = o.item; if (o.key) e.key = 1; if (o.place) e.place = o.place;
      S.events.push(e);
      /* 卡片上的那一句：這件事的主詞是別人（句子裡只點了同行者的名字）時，不蓋掉自己原本那一句 */
      var names = who.length > 1 ? who.map(nm) : null;
      who.forEach(function (id, wi) { var c = C(id); if (o.ty !== 'sys' || who.length <= 2) { var mine = !names || !c.act || o.text.indexOf(c.name) >= 0 || o.text.indexOf('大家') >= 0 || !names.some(function (n, j) { return j !== wi && o.text.indexOf(n) >= 0; }); if (mine) c.act = o.text; c.q = o.q && o.q.by === id ? o.q.text : (o.q ? null : c.q && S.t - c.qt < 12 ? c.q : null); if (o.q && o.q.by === id) c.qt = S.t; c.amb = ambFor(c); c.ambT = S.t; } });
      fire('event', e); return e;
    }
    function sayEv(P, ty, key, v, extra) { var o = { ty: ty, text: TX.say(key, vars(P, v), rnd), poi: P.at || null }; if (extra) for (var k in extra) o[k] = extra[k]; return emit(P.m, o); }

    // ---------- 地點 ----------
    function openAt(p, t, need) { if (!p.h) return true; var h = hod(t), a = p.h[0], b = p.h[1], e = h + (need || 0) / 60; if (b > 24) return h >= a || e <= b - 24; return h >= a && e <= b; }
    function crowd(p, t) { var h = hod(t), base = MEAL[p.k] ? (Math.exp(-Math.pow(h - 12.2, 2) / 1.3) + Math.exp(-Math.pow(h - 18.8, 2) / 1.6)) : LIGHT[p.k] ? Math.exp(-Math.pow(h - 15.2, 2) / 3) : SEEK[p.k] ? 0.25 + 0.6 * Math.exp(-Math.pow(h - 15, 2) / 14) : 0.2 + 0.4 * Math.exp(-Math.pow(h - 16, 2) / 12); return clamp(base * (0.75 + (hashStr(p.id + dayOf(t)) % 50) / 100), 0, 1); }
    function travel(fromNode, pid) { // 分鐘
      var key = fromNode * 512 + poiIdx[pid], r = rtCache.get(key); if (r) return r;
      var rt = city.route(fromNode, POI[pid].door); r = rt ? { min: rt.time / 60, dist: rt.dist, modes: rt.modes } : { min: 999, dist: 1e6, modes: {} }; rtCache.set(key, r); return r;
    }
    function nodeOf(P) { return P.node != null ? P.node : INN.door; }

    // ---------- 人格決策 ----------
    function nextAnchor(c) { var pl = S.plan; if (!pl) return null; for (var i = 0; i < pl.an.length; i++) { var a = pl.an[i]; if (!a.done && !(c.skip && c.skip[a.id])) return a; } return null; }
    function score(c, p, ctx) {
      var k = p.k, need = c.needs, tr = c.traits, s, h = ctx.h, dur = DUR[k]; if (!dur) return -99;
      if (!openAt(p, ctx.t + ctx.tt, dur[0])) return -99;
      if (c.today[p.id] || ctx.avoid[p.id]) return -99;
      var hunger = (100 - need.satiety) / 100;
      if (MEAL[k]) { if (hunger < 0.4) return -99; if (k === 'breakfast' && h > 10.6) return -99; if (k === 'snack' && h < 17) return -99; if (k !== 'breakfast' && h < 10.4) return -99; s = 0.3 + hunger * 2.8 + tr.foodie * 0.4 + (k === 'breakfast' ? 0.5 : 0); }
      else if (LIGHT[k]) { if (c.lightToday >= 2 || h < 9.4) return -99; s = 0.5 + (100 - need.energy) / 100 * 0.8 + tr.foodie * 0.35 + (h >= 13.8 && h < 17 ? 0.4 : 0) - (hunger < 0.15 ? 0.5 : 0) - c.lightToday * 0.5; }
      else if (SHOPK[k]) { if (h < 10) return -99; s = 0.3 + tr.shopper * 1.15 - (c.money < 300 ? 0.7 : 0) - c.shopToday * 0.22; }
      else if (SEEK[k]) {
        s = 0.45 + need.explore / 100 * 1.0 + tr.curiosity * 0.5;
        if (k === 'museum' || k === 'gallery') s += tr.artsy * 0.8 - 0.25; if (k === 'park') s += (100 - need.energy) / 100 * 0.35;
        if (k === 'themepark' || k === 'aquarium' || k === 'deck') s += 0.05 - (c.money < 500 ? 0.9 : 0);
        if (k === 'cruise') { if (h < 18.2) return -99; s += 0.5; }
        if (k === 'landmark') s -= 0.2;
      }
      else if (k === 'conv') { if (!c.errand) return -99; s = 2.4; }
      else if (k === 'stay') { s = (need.energy < 26 ? 2.6 : 0.05) + (need.social < 22 ? 0.7 : 0) + (ctx.rain ? 0.4 : 0) + (ctx.h < 9.5 ? (1 - tr.early) * 0.5 : 0); if (c.stayToday) s -= 1.2; }
      else return -99;
      if (p.tags) for (var i = 0; i < p.tags.length; i++) if (c.likes[p.tags[i]]) s += 0.2;
      if (!c.visited[p.id]) s += 0.2 + tr.curiosity * 0.45; else if ((c.fav[p.id] || 0) >= 4.5) s += 0.3; else s -= 0.35;
      if (ctx.rain) s += OUT[k] ? (c.umb ? -0.5 : -1.1) : 0.3;
      if (ctx.night) { if (k === 'view' || k === 'street') s += 0.35; if (k === 'park' || k === 'garden' || k === 'landmark') s -= 0.8; }
      s -= ctx.tt / (24 + tr.stamina * 10);
      if (need.energy < 30 && !LIGHT[k] && !MEAL[k] && k !== 'stay') s -= 0.8;
      if ((p.c || 0) > c.money * 0.4) s -= 1.4;
      s -= crowd(p, ctx.t + ctx.tt) * (1 - tr.social) * 0.4;
      return s + rnd() * 0.4;
    }
    /* 這個角色現在最想做的幾件事（已排除來不及趕回集合點的） */
    function options(c, node, limit) {
      var an = nextAnchor(c), w = wxAt(), ctx = { t: S.t, h: hod(), rain: w.rain > 0.25, night: sunOf(dayOf(), hod()).el < -0.07, avoid: c.avoid || {} }, out = [];
      for (var i = 0; i < city.pois.length; i++) {
        var p = city.pois[i]; if (!DUR[p.k]) continue;
        var tv = travel(node, p.id); if (tv.min > 60) continue; ctx.tt = tv.min;
        var dur = DUR[p.k];
        if (an) { var back = p.id === an.poi ? 0 : travel(p.door, an.poi).min; if (S.t + tv.min + (dur[0] + dur[1]) / 2 + back > an.t + 4) continue; }
        else if (hod() > 21.2 && p.k !== 'stay') continue;
        var s = score(c, p, ctx); if (s > -50) out.push({ poi: p.id, s: s, tt: tv.min });
      }
      out.sort(function (a, b) { return b.s - a.s; });
      return out.slice(0, limit || 5);
    }

    // ---------- 行程規劃：一天四個集合點 ----------
    function planDay(d) {
      var sr = sunOf(d, 12), sunset = sr.set, base = d * DAY, rainEve = WXV[wxSlot(d * 8 + 5).k][1] > 0.3;
      function vote(kinds, near, t) {
        var best = null, bs = -1e9;
        city.pois.forEach(function (p) {
          if (!kinds[p.k] || !openAt(p, t, 50)) return; var s = rnd() * 1.2;
          S.chars.forEach(function (c) { s += (c.visited[p.id] ? -0.5 : 0.3) + (p.tags || []).reduce(function (a, g) { return a + (c.likes[g] ? 0.15 : 0); }, 0); });
          if (near) s -= travel(POI[near].door, p.id).min / 14; if (S.used[p.id] === d - 1) s -= 1.5;
          if (s > bs) { bs = s; best = p.id; }
        });
        return best;
      }
      var vAll = have(PLAN.views), vRain = have(PLAN.rainViews), vFirst = have(PLAN.firstView ? [PLAN.firstView] : []);
      var views = rainEve && vRain.length ? vRain : d === 0 && vFirst.length ? vFirst : vAll.length ? vAll : vRain.length ? vRain : [INN.id], vw = pick(views.filter(function (v) { return S.used[v] !== d - 1 || views.length < 3; })) || views[0];
      var lunchT = base + 11 * 60 + 40 + ri(0, 25), sunT = base + Math.round(sunset * 60) - 42, dinT = Math.max(base + Math.round(sunset * 60) + 62, base + 18 * 60 + ri(0, 20));
      var FBL = POI[PLAN.lunch] ? PLAN.lunch : 'noodle', FBD = POI[PLAN.dinner] ? PLAN.dinner : 'snack', lunch = vote({ restaurant: 1, noodle: 1, bistro: 1 }, 'inn', lunchT) || FBL, din = vote({ restaurant: 1, snack: 1, bistro: 1, noodle: 1 }, vw, dinT) || FBD;
      var an = [{ id: 'lunch', t: lunchT, poi: lunch, act: 'meal' }, { id: 'sunset', t: sunT, poi: vw, act: LIGHT[POI[vw].k] ? 'meal' : 'sunset' }, { id: 'dinner', t: dinT, poi: din, act: 'meal' }];
      if (din === lunch) an[2].poi = din = FBD;
      var w = wxSlot(d * 8 + 6);
      if (rnd() < 0.62 && WXV[w.k][1] < 0.3) {   // 晚飯後的夜遊：離遊船碼頭近就可能去坐船，否則在夜裡好逛的幾個地方挑一個
        var nCr = POI.cruise && have(PLAN.nightCruise).length ? have(PLAN.nightCruise) : null, nList = have(PLAN.night), np = nCr && travel(POI[din].door, 'cruise').min < 22 ? pick(nCr) : nList.length ? pick(nList) : null;
        if (np && (np !== vw || np === PLAN.firstView)) an.push({ id: 'night', t: dinT + 82, poi: np, act: np === 'cruise' ? 'cruise' : LIGHT[POI[np].k] ? 'meal' : 'night' });
      }
      /* 有些晚上改去雲雀樂園看八點的煙火：晚飯吃完趕得上、沒下雨、每個人都付得起門票才排 */
      var tpk = POI.themepark, t20 = base + FW.h0 * 60;
      if (tpk && WXV[w.k][1] < 0.3 && dinT + 52 + travel(POI[din].door, 'themepark').min <= t20 - 30 && S.chars.every(function (c) { return c.money >= (tpk.c || 0) + 200; }) && S.used.themepark !== d - 1 && rnd() < 0.45) {
        an = an.filter(function (a) { return a.id !== 'night'; }); an.push({ id: 'night', t: t20 - 24, poi: 'themepark', act: 'fireworks' });
      }
      an.push({ id: 'home', t: base + 21 * 60 + 25 + ri(0, 45), poi: 'inn', act: 'home' });
      an.forEach(function (a) { S.used[a.poi] = d; });
      S.plan = { d: d, an: an, sunset: sunset, rise: sr.rise };
      S.chars.forEach(function (c) { c.today = {}; c.lightToday = 0; c.shopToday = 0; c.stayToday = 0; c.avoid = {}; c.skip = {}; c.wake = base + 6 * 60 + 35 + Math.round((1 - c.traits.early) * 105) + ri(0, 18); c.dayDist = 0; c.daySpend = 0; });
      fire('plan', S.plan);
    }

    // ---------- 隊伍 ----------
    function party(ids, from) {
      var P = { id: S.pid++, m: ids.slice(), mode: 'idle', think: 1 + rnd() * 3, at: from ? from.at : null, node: from ? from.node : INN.door, x: from ? from.x : INN.pos[0], z: from ? from.z : INN.pos[1], legs: null, li: 0, lt: 0, sc: null, si: 0, se: 0 };
      S.parties.push(P); ids.forEach(function (id) { C(id).p = P.id; }); return P;
    }
    function P_(id) { for (var i = 0; i < S.parties.length; i++) if (S.parties[i].id === id) return S.parties[i]; return null; }
    function dissolve(P) { var i = S.parties.indexOf(P); if (i >= 0) S.parties.splice(i, 1); }
    function setSt(P, st) { P.m.forEach(function (id) { C(id).st = st; }); }
    function place(P) { // 把隊伍的位置寫回角色（同隊的人稍微錯開）
      var n = P.m.length, y = city.groundY(P.x, P.z);
      P.m.forEach(function (id, i) { var c = C(id), a = i / Math.max(1, n) * Math.PI * 2 + 0.6, r = n > 1 ? 2.6 : 0; c.x = P.x + Math.cos(a) * r; c.z = P.z + Math.sin(a) * r; c.y = y; c.at = P.at; });
    }
    function sample(P, force) { // 記錄軌跡
      P.m.forEach(function (id) { var tk = S.tracks[id] || (S.tracks[id] = []), l = tk[tk.length - 1]; if (force || !l || Math.hypot(l[0] - P.x, l[1] - P.z) > 7) tk.push([Math.round(P.x * 10) / 10, Math.round(P.z * 10) / 10, Math.round(S.t * 100) / 100, city.groundY(P.x, P.z)]); });
    }
    function ferryPhase(t) { var fy = def.ferry; if (!fy) return { u: 0, dock: null, none: true }; var ph = ((t % fy.period) + fy.period) % fy.period, d = fy.dock, cr = (fy.period - 2 * d) / 2; if (ph < d) return { u: 0, dock: 'a' }; if (ph < d + cr) return { u: (ph - d) / cr, dock: null }; if (ph < 2 * d + cr) return { u: 1, dock: 'b' }; return { u: 1 - (ph - 2 * d - cr) / cr, dock: null }; }
    function ferryPos(u) { var a = city.piers.pierW.berth, b = city.piers.pierE.berth; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; }

    /* 出發去某個地點。plan：{ poi, act, an（集合點 id）} */
    function go(P, plan) {
      var p = POI[plan.poi], target = p.door, c0 = C(P.m[0]);
      var outside = OUT[p.k] || p.k === 'street';
      if (p.spotN && p.spotN.length && outside) target = plan.an ? p.spotN[Math.floor(p.spotN.length / 2)] : p.spotN[Math.floor(rnd() * p.spotN.length)];
      var from = nodeOf(P), walkOnly = null, rt = city.route(from, target);
      if (rt && rt.modes.ferry && rt.modes.metro) { /* 兩種都用到就照最快的 */ }
      if (rt && !rt.modes.ferry && POI.pierW && c0.traits.curiosity + rnd() * 0.6 > 1.0) { var alt = city.route(from, target, { noMetro: true }); if (alt && alt.modes.ferry && alt.time < rt.time + 16 * 60) rt = alt; }
      if (!rt) { P.mode = 'idle'; P.think = 5; return false; }
      var legs = city.legs(rt), sp = city.speed.walk, f0 = legs.length ? legs[0].a : [city.nodes[target].x, city.nodes[target].z], d0 = Math.hypot(P.x - f0[0], P.z - f0[1]);
      if (d0 > 1.5) legs.unshift({ type: 'walk', a: [P.x, P.z], b: [f0[0], f0[1]], len: d0, t: d0 / sp, name: '', etype: 'door' });
      if (!outside && target === p.door) { var l1 = legs.length ? legs[legs.length - 1].b : [P.x, P.z], d1 = Math.hypot(p.pos[0] - l1[0], p.pos[1] - l1[1]); if (d1 > 1.5) legs.push({ type: 'walk', a: [l1[0], l1[1]], b: [p.pos[0], p.pos[1]], len: d1, t: d1 / sp, name: '', etype: 'door' }); }
      P.plan = plan; P.target = target; P.legs = legs; P.li = 0; P.lt = 0; P.fs = null; P.cw = 0; P.cwN = 5 + rnd() * 5; P.pause = 0; P.from = P.at;
      var mins = Math.round(rt.time / 60), fromName = P.at ? (POI[P.at].short || POI[P.at].n) : '這裡', v = { to: p.short || p.n, from: fromName, n: mins, road: '' };
      for (var i = 0; i < rt.edges.length; i++) { var e = city.edges[rt.edges[i]]; if (e.name && e.len > 60 && (e.type === 'ave' || e.type === 'st' || e.type === 'ped')) { v.road = e.name; break; } }
      var key = rt.modes.metro ? 'goMetro' : rt.modes.ferry ? 'goFerry' : 'goWalk', txt = TX.say(key, vars(P, v), rnd); if (key === 'goWalk' && !v.road) txt = TX.fill(TX.T.goWalk[rnd() < 0.5 ? 0 : 1], vars(P, v), rnd);
      P.at = null; P.mode = 'move'; setSt(P, 'walk'); P.m.forEach(function (id) { var c = C(id); c.since = S.t; c.dest = plan.poi; }); sample(P, true);
      emit(P.m, { ty: 'move', text: txt, poi: plan.poi });
      return true;
    }
    function cityWalk(P, L) {
      var w = wxAt(), h = hod(), dk = city.districtAt(P.x, P.z), a = P.m[Math.floor(rnd() * P.m.length)], c = C(a), pool = ['window', 'light', 'alley', 'crowd', 'smell', 'shop'];
      if (h > 7 && h < 18) pool.push('cat', 'flower', 'building', 'park', 'poster'); if (h > 13 && h < 21 && L.etype === 'ped') pool.push('busker', 'busker'); if ((S.season === 'autumn' || S.season === 'winter') && (dk === '衡復風貌區' || dk === '武康路')) pool.push('leaf', 'leaf');
      if (w.rain > 0.3) pool = ['window', 'light', 'smell']; if (h < 6 || h > 23) pool = ['light', 'window'];
      var k = pick(pool), v = vars(P, { a: c.name }), ev = { ty: k === 'building' || k === 'cat' ? 'photo' : 'explore' };
      if ((k === 'building' || (k === 'cat' && c.traits.photo > 0.5)) && c.traits.photo + rnd() > 0.8) ev.photo = snap(c, null, k === 'cat' ? '路上遇見的貓' : '路上的老房子');
      ev.text = TX.say('cw_' + k, v, rnd); if (k === 'cat') ev.q = quote(c, 'cat', 0.6); emit(P.m, ev);
      P.pause = k === 'busker' ? 3 + rnd() * 3 : k === 'park' ? 2 : k === 'light' ? 0.8 : 1 + rnd() * 1.5; c.needs.mood = clamp(c.needs.mood + 2, 0, 100); c.needs.explore = clamp(c.needs.explore - 3, 0, 100);
    }
    function moveStep(P, dt) {
      if (P.pause > 0) { P.pause -= dt; return; }
      var rem = dt * 60, fy = def.ferry;
      while (rem > 0 && P.li < P.legs.length) {
        var L = P.legs[P.li];
        if (L.type === 'ferry') {
          var ph = ferryPhase(S.t), fromA = Math.hypot(L.a[0] - POI[fy.a].pos[0], L.a[1] - POI[fy.a].pos[1]) < Math.hypot(L.a[0] - POI[fy.b].pos[0], L.a[1] - POI[fy.b].pos[1]), side = fromA ? 'a' : 'b', other = fromA ? 'b' : 'a';
          if (!P.fs) { P.fs = 'wait'; setSt(P, 'wait'); P.at = fromA ? fy.a : fy.b; if (ph.dock !== side) sayEv(P, 'move', 'ferryWait'); }
          if (P.fs === 'wait') { if (ph.dock === side) { P.fs = 'ride'; setSt(P, 'ferry'); P.m.forEach(function (id) { pay(C(id), fy.fare, '輪渡船票', 'ticket'); }); sayEv(P, 'move', 'ferryBoard'); P.rideT = S.t; } else { P.x = L.a[0]; P.z = L.a[1]; return; } }
          if (P.fs === 'ride') {
            var fp = ferryPos(ph.u); P.x = fp[0]; P.z = fp[1]; P.at = null;
            if (!P.rideSaid && ph.dock == null && S.t - P.rideT > 1.2) { P.rideSaid = 1; var c = C(P.m[0]); sayEv(P, 'move', 'ferryRide', { view: TX.pick(TX.T.ferryView, rnd) }, { q: quote(c, 'wind', 0.7) }); }
            if (ph.dock === other) { P.fs = null; P.rideSaid = 0; setSt(P, 'walk'); P.at = other === 'a' ? fy.a : fy.b; sayEv(P, 'move', 'ferryArrive', { pier: POI[P.at].n }); P.at = null; P.li++; P.lt = 0; continue; }
            return;
          }
        }
        if (L.type === 'board' && P.lt === 0) {
          var nx = P.legs[P.li + 1], st = stationAt(L.a);
          if (nx && nx.type === 'metro') { setSt(P, 'wait'); P.m.forEach(function (id) { pay(C(id), 3, '地鐵票', 'ticket'); }); sayEv(P, 'move', 'metroIn', { st: st, line: lineName(L.line) }); }
          else { sayEv(P, 'move', 'metroOut', { st: st }); }
        }
        if (L.type === 'metro' && P.lt === 0) setSt(P, 'metro');
        if (L.type === 'walk' && P.lt === 0) setSt(P, 'walk');
        var left = L.t - P.lt, use = Math.min(rem, left); P.lt += use; rem -= use;
        var f = L.t > 0 ? P.lt / L.t : 1; P.x = L.a[0] + (L.b[0] - L.a[0]) * f; P.z = L.a[1] + (L.b[1] - L.a[1]) * f;
        if (L.type === 'walk') { var dm = L.len * (use / (L.t || 1)); P.m.forEach(function (id) { var c = C(id); c.dayDist += dm; c.dist += dm; }); P.cw += use / 60; if (P.cw > P.cwN && L.len > 30) { P.cw = 0; P.cwN = 5 + rnd() * 6; if (rnd() < 0.42) { cityWalk(P, L); sample(P); return; } } }
        if (P.lt >= L.t - 1e-6) { P.li++; P.lt = 0; if (L.bridge) { /* 略過 */ } }
      }
      sample(P);
      if (P.li >= P.legs.length) arrive(P);
    }
    function stationAt(pt) { var best = '', bd = 1e9; city.pois.forEach(function (p) { if (p.k !== 'metro') return; var d = Math.hypot(p.pos[0] - pt[0], p.pos[1] - pt[1]); if (d < bd) { bd = d; best = p.n; } }); return best; }
    function arrive(P) {
      var plan = P.plan, p = POI[plan.poi];
      P.node = P.target; P.legs = null; P.at = p.id; sample(P, true);
      P.node = OUT[p.k] || p.k === 'street' ? P.target : p.door;
      sample(P, true);
      P.m.forEach(function (id) { var c = C(id); c.since = S.t; c.dest = null; });
      if (plan.an) { P.mode = 'wait'; P.wait = plan.an; setSt(P, 'wait'); P.waitT = S.t; return; }
      if (!openAt(p, S.t, 10)) { sayEv(P, 'explore', 'arriveShut', { poi: p.short || p.n }); P.m.forEach(function (id) { C(id).avoid[p.id] = 1; }); P.mode = 'idle'; P.think = 1.5; return; }
      begin(P, script(P, p, plan.act));
    }
    function begin(P, sc) { P.sc = sc; P.si = 0; P.se = S.t; P.mode = 'act'; }
    function actStep(P) {
      while (P.mode === 'act' && S.t >= P.se) {
        if (P.si >= P.sc.length) { P.sc = null; P.mode = 'idle'; P.think = 1 + rnd() * 2.5; setSt(P, 'think'); return; }
        var st = P.sc[P.si++]; P.se = S.t + (st.d || 0); OPS[st.op](P, st);
      }
    }

    // ---------- 背包、錢、照片 ----------
    /* 樂園的煙火（3D 那邊照同一個時間放）：每晚 20:00 起十八分鐘；下大雨就不放 */
    var FW = { h0: 20, h1: 20.3 };
    function fwOn() { var h = hod(), w = wxAt(); return POI.themepark && h >= FW.h0 && h < FW.h1 && w.rain < 0.5; }
    function fwSee(P, near) {   // 這一隊看見煙火了：在樂園裡的拍一張、心情大好；遠遠看見的只記一句
      var c = C(P.m.map(C).sort(function (a, b) { return b.traits.photo - a.traits.photo; })[0].id), d = dayOf();
      if (!fwOn() || P.fwDay === d) return; P.fwDay = d;
      if (near) { setSt(P, 'view'); emit(P.m, { ty: 'photo', text: TX.say('fwStart', vars(P, { a: c.name }), rnd), poi: 'themepark', photo: snap(c, 'themepark', '雲雀堡的煙火'), q: quote(c, 'night', 0.8), key: 1 }); P.m.forEach(function (id) { var x = C(id); x.needs.mood = clamp(x.needs.mood + 14, 0, 100); }); bond(P.m, 5); }
      else { var who = C(P.m[Math.floor(rnd() * P.m.length)]); who.fwFar = (who.fwFar || 0) + 1; if (who.fwFar <= 2) emit(P.m, { ty: 'sys', text: TX.say('fwFar', vars(P, { a: who.name }), rnd), poi: P.at || null }); }   // 遠遠看見的：同一個人最多記兩次，不然每天晚上都是同一句
    }
    function pay(c, amt, what, kind) { amt = Math.round(amt); c.money -= amt; c.spent += amt; c.daySpend += amt; if (what) S.receipts.push({ t: S.t, d: dayOf(), by: c.id, n: what, p: amt, poi: c.at || null, k: kind || 'pay' }); }
    function give(c, it) { it.id = S.nid++; it.t = S.t; c.inv.push(it); return it; }
    function has(c, k) { for (var i = 0; i < c.inv.length; i++) if (c.inv[i].k === k) return c.inv[i]; return null; }
    /* 拍照：記下「在哪裡、朝哪裡、當時的天光」，相簿打開時由 3D 真的拍出來 */
    function snap(c, lookPoi, caption, kind) {
      var pos = [c.x, (c.y || 0.15) + 1.65, c.z], look, tgt = lookPoi ? POI[lookPoi] : null, w = wxAt(), i, d;
      var solid = function (x, z) { return city.heightAt(x, z) > 3; };
      /* 人在店裡（站在建築的範圍內）時，相機退到門外幾步，不從牆裡面拍 */
      if (solid(pos[0], pos[2])) { var at = c.at ? POI[c.at] : null, dn = at && at.door != null ? city.nodes[at.door] : null; if (dn) { var ox = dn.x - at.pos[0], oz = dn.z - at.pos[1], ol = Math.hypot(ox, oz) || 1; pos = [dn.x + ox / ol * 3, city.groundY(dn.x, dn.z) + 1.65, dn.z + oz / ol * 3]; } }
      if (tgt) {
        look = [tgt.pos[0], Math.min(tgt.top * 0.5, 90), tgt.pos[1]]; d = Math.hypot(look[0] - pos[0], look[2] - pos[2]);
        /* 離主體太近就退後，退到的位置不能在別的建築裡 */
        if (d < 30) { var ux = (pos[0] - look[0]) / (d || 1), uz = (pos[2] - look[2]) / (d || 1), bk = [46, 38, 30, 24, 18]; if (d < 0.5) { ux = 0.7; uz = 0.7; } for (i = 0; i < bk.length; i++) { var cx = look[0] + ux * bk[i], cz = look[2] + uz * bk[i]; if (!solid(cx, cz) || i === bk.length - 1) { pos = [cx, pos[1], cz]; break; } } }
      } else {
        /* 沒有指定主體：試幾個方向，朝最開闊的那一邊拍（不會對著一面牆） */
        var best = -1, ba = 0; for (i = 0; i < 6; i++) { var a = rnd() * Math.PI * 2, open = 0; for (var r2 = 8; r2 <= 72; r2 += 8) { if (solid(pos[0] + Math.cos(a) * r2, pos[2] + Math.sin(a) * r2)) break; open = r2; } if (open > best) { best = open; ba = a; } }
        look = [pos[0] + Math.cos(ba) * 40, 9 + rnd() * 10, pos[2] + Math.sin(ba) * 40];
      }
      d = Math.hypot(look[0] - pos[0], look[2] - pos[2]);
      var ph = { id: S.nid++, t: S.t, d: dayOf(), by: c.id, poi: c.at || lookPoi || null, pos: pos, look: look, fov: tgt ? clamp(2 * Math.atan(tgt.top * 0.75 / Math.max(60, d)) * 57.3 + 14, 26, 62) : 52, cap: caption || '', kind: kind || 'scene', env: { hour: hod(), doy: doy(dayOf()), cloud: w.cloud, rain: w.rain, snow: w.snow, fog: w.fog, wet: S.wet, snowCover: S.cover, wind: w.wind }, filter: c.filter || 'natural', with: P_(c.p) ? P_(c.p).m.filter(function (x) { return x !== c.id; }) : [] };
      S.photos.push(ph); c.photos++; fire('photo', ph); return ph.id;
    }

    // ---------- 動作腳本（純資料，存檔時原樣存）----------
    function script(P, p, act) {
      var k = p.k, first = !P.m.some(function (id) { return C(id).visited[p.id]; }), sc = [], nm0 = p.short || p.n, q = crowd(p, S.t);
      sc.push({ d: 1, op: 'arr', first: first });
      if (MEAL[k] || LIGHT[k]) {
        sc.push({ d: 1.5, op: 'say', ty: 'eat', key: 'eatLook', st: 'think' });
        if (q > 0.72 && k !== 'snack') sc.push({ d: 0, op: 'queue', n: Math.round(4 + (q - 0.72) * 40) });
        sc.push({ d: 1.5, op: 'say', ty: 'eat', key: 'eatSeat', v: { n: P.m.length }, st: 'rest' });
        sc.push({ d: 3.5, op: 'menu' }); sc.push({ d: ri(4, 9), op: 'order' }); sc.push({ d: 1, op: 'served' });
        var d = DUR[k], e = ri(d[0], d[1]) - 14; sc.push({ d: e * 0.5, op: 'eat' }); if (P.m.length > 1) sc.push({ d: e * 0.5, op: 'share' }); else sc.push({ d: e * 0.5, op: 'say', ty: 'eat', key: 'eatEat', st: 'eat' });
        sc.push({ d: 1, op: 'rate' }); sc.push({ d: 1, op: 'pay' });
      } else if (SHOPK[k] || k === 'post') {
        sc.push({ d: 1, op: 'say', ty: 'shop', key: 'shopIn', st: 'shop' });
        var n = ri(1, 2); for (var i = 0; i < n; i++) sc.push({ d: ri(5, 11), op: 'browse' });
        sc.push({ d: 2, op: 'buy' });
      } else if (k === 'conv') { sc.push({ d: ri(4, 7), op: 'conv' }); }
      else if (k === 'view') { var dv = ri(DUR.view[0], DUR.view[1]); sc.push({ d: dv * 0.4, op: 'view' }); sc.push({ d: dv * 0.25, op: 'photo', look: p.look }); sc.push({ d: dv * 0.35, op: 'view2' }); }
      else if (k === 'park') { var dp = ri(DUR.park[0], DUR.park[1]); sc.push({ d: dp * 0.5, op: 'say', ty: 'rest', key: 'park', st: 'rest' }); sc.push({ d: dp * 0.5, op: 'park2' }); }
      else if (k === 'street') { var ds = ri(DUR.street[0], DUR.street[1]); sc.push({ d: ds * 0.3, op: 'say', ty: 'explore', key: 'stroll', st: 'walk' }); sc.push({ d: 0, op: 'wander', n: 2, each: ds * 0.35 }); }
      else if (k === 'landmark') { sc.push({ d: ri(8, 14), op: 'landmark' }); }
      else if (k === 'museum' || k === 'gallery') { var dm = ri(DUR[k][0], DUR[k][1]); sc.push({ d: 2, op: 'ticket' }); sc.push({ d: dm * 0.3, op: 'say', ty: 'explore', key: 'museumIn', st: 'think' }); sc.push({ d: dm * 0.35, op: 'exhibit' }); sc.push({ d: dm * 0.25, op: 'exhibit' }); sc.push({ d: 4, op: 'giftshop' }); }
      else if (k === 'garden') { var dg = ri(DUR.garden[0], DUR.garden[1]); sc.push({ d: 2, op: 'ticket' }); sc.push({ d: dg * 0.4, op: 'say', ty: 'explore', key: 'gardenWalk', st: 'walk' }); sc.push({ d: dg * 0.25, op: 'photo' }); sc.push({ d: dg * 0.35, op: 'say', ty: 'explore', key: 'gardenWalk', st: 'walk' }); }
      else if (k === 'deck') { var dd = ri(DUR.deck[0], DUR.deck[1]); sc.push({ d: 3, op: 'ticket' }); sc.push({ d: dd * 0.3, op: 'say', ty: 'explore', key: 'deckUp', st: 'wait' }); sc.push({ d: dd * 0.4, op: 'deck' }); sc.push({ d: dd * 0.3, op: 'photo', look: p.look, high: p.top * 0.72 }); }
      else if (k === 'aquarium') { var da = ri(DUR.aquarium[0], DUR.aquarium[1]); sc.push({ d: 3, op: 'ticket' }); for (var j = 0; j < 3; j++) sc.push({ d: da / 3, op: 'say', ty: 'explore', key: 'aquarium', st: 'think' }); }
      else if (k === 'themepark' && act === 'fireworks') { sc.push({ d: 2, op: 'ticket' }); sc.push({ d: 0, op: 'fwWait' }); sc.push({ d: 4, op: 'fwShow' }); sc.push({ d: 0, op: 'fwStay' }); sc.push({ d: 4, op: 'fwEnd' }); }   // 晚上專程來看八點的煙火
      else if (k === 'themepark') { var dt2 = ri(DUR.themepark[0], DUR.themepark[1]); sc.push({ d: 3, op: 'ticket' }); sc.push({ d: dt2 * 0.2, op: 'say', ty: 'explore', key: 'parkRide', st: 'walk' }); sc.push({ d: 0, op: 'queue', n: ri(8, 22), key: 'ferrisQueue' }); sc.push({ d: 20, op: 'ferris' }); sc.push({ d: dt2 * 0.3, op: 'say', ty: 'explore', key: 'parkRide', st: 'walk' }); sc.push({ d: dt2 * 0.2, op: 'photo' }); }
      else if (k === 'cruise') { sc.push({ d: 4, op: 'ticket' }); sc.push({ d: 0, op: 'cruise' }); }
      else if (k === 'stay') { if (act === 'home') sc = [{ d: 2, op: 'home' }, { d: 0, op: 'evening' }]; else sc.push({ d: ri(DUR.stay[0], DUR.stay[1]), op: 'stayin' }); }
      if (k !== 'stay') sc.push({ d: 0.5, op: 'leave' });
      return sc;
    }
    function menuOf(p) { return TX.MENU[p.id] || TX.MENU[p.k === 'bistro' ? 'bar' : p.k] || TX.MENU.cafe; }
    function aiPick(c, p) {
      var menu = menuOf(p), sc = menu.map(function (it, i) { return { i: i, s: (c.likes[it[2]] ? 1 : 0) + rnd() * 1.2 - (it[1] > c.money * 0.2 ? 2 : 0) }; }).sort(function (a, b) { return b.s - a.s; });
      var n = MEAL[p.k] && p.k !== 'breakfast' && p.k !== 'noodle' ? (rnd() < 0.5 ? 2 : 1) : (p.k === 'breakfast' ? ri(1, 2) : rnd() < 0.3 ? 2 : 1);
      return sc.slice(0, n).map(function (x) { return x.i; });
    }
    var OPS = {
      arr: function (P, st) {
        var p = POI[P.at], v = { poi: p.short || p.n, desc: p.desc || '' }; setSt(P, 'think');
        sayEv(P, 'explore', st.first ? 'arrive' : 'arriveAgain', v, { key: st.first });
        P.m.forEach(function (id) { var c = C(id); c.visited[p.id] = (c.visited[p.id] || 0) + 1; c.today[p.id] = 1; c.places++; if (LIGHT[p.k]) c.lightToday++; if (SHOPK[p.k]) c.shopToday++; if (p.k === 'stay') c.stayToday++; });
        P.m.forEach(function (id) { var c = C(id), b = has(c, 'bottle'); if (b && rnd() < 0.7) { c.inv.splice(c.inv.indexOf(b), 1); emit([id], { ty: 'sys', text: TX.say('drinkDone', { a: c.name, item: b.n }, rnd), poi: p.id }); } });
      },
      say: function (P, st) { if (st.st) setSt(P, st.st); var c = C(P.m[Math.floor(rnd() * P.m.length)]), v = st.v ? JSON.parse(JSON.stringify(st.v)) : {}; if (typeof v.n === 'number' && v.n < 7) v.n = '零一兩三四五六'[v.n]; v.a = c.name; if (P.m.length > 1) { var o = P.m.filter(function (x) { return x !== c.id; }); v.b = nm(o[0]); } v.poi = POI[P.at] ? (POI[P.at].short || POI[P.at].n) : ''; sayEv(P, st.ty, st.key, v); },
      queue: function (P, st) { setSt(P, 'wait'); P.se = S.t + st.n; sayEv(P, st.key ? 'explore' : 'eat', st.key || 'eatQueue', { n: st.n }); P.m.forEach(function (id) { C(id).needs.mood -= 2; }); },
      menu: function (P) {
        var p = POI[P.at]; setSt(P, 'think'); P.ord = { poi: p.id, picks: {}, until: P.se };
        P.m.forEach(function (id) { P.ord.picks[id] = aiPick(C(id), p); });
        fire('menu', P, P.ord);
      },
      order: function (P) {
        var p = POI[P.at], menu = menuOf(p), list = [], ord = P.ord || { picks: {} }; setSt(P, 'wait');
        P.m.forEach(function (id) { var pk = ord.picks[id] && ord.picks[id].length ? ord.picks[id] : aiPick(C(id), p); ord.picks[id] = pk; list.push(nm(id) + (list.length ? '選了' : '點了') + pk.map(function (i) { return menu[i][0]; }).join('和')); });
        P.ord = ord; emit(P.m, { ty: 'eat', text: TX.say('eatOrder', { list: list.join('，') }, rnd) + (ord.byPlayer ? '（你幫忙點的）' : ''), poi: p.id });
        var c = C(P.m[0]); emit([c.id], { ty: 'eat', text: TX.say('eatWait', { a: c.name }, rnd), poi: p.id });
      },
      served: function (P) {
        var p = POI[P.at], menu = menuOf(p); setSt(P, 'eat'); emit(P.m, { ty: 'eat', text: TX.say('eatServed', null, rnd), poi: p.id });
        var ph = P.m.map(C).sort(function (a, b) { return b.traits.photo - a.traits.photo; })[0];
        if (ph.traits.photo + rnd() * 0.6 > 0.75) { var it = menu[P.ord.picks[ph.id][0]][0]; emit([ph.id], { ty: 'photo', text: TX.say('photoFood', { a: ph.name, item: it }, rnd), poi: p.id, photo: snap(ph, null, it + '・' + (p.short || p.n), 'food'), q: quote(ph, 'photo', 0.5) }); }
        P.m.forEach(function (id) { var c = C(id); P.ord.picks[id].forEach(function (i) { give(c, { k: 'food', n: menu[i][0], st: '剛上桌', from: p.id, left: 1 }); }); });
      },
      eat: function (P) { setSt(P, 'eat'); var p = POI[P.at], c = C(P.m[Math.floor(rnd() * P.m.length)]); emit(P.m, { ty: 'eat', text: TX.say('eatEat', vars(P, { a: c.name }), rnd), poi: p.id, q: quote(c, 'yum', 0.55) }); P.m.forEach(function (id) { C(id).inv.forEach(function (it) { if (it.k === 'food') { it.left = 0.5; it.st = '吃了一半'; } }); }); },
      share: function (P) {
        var p = POI[P.at], menu = menuOf(p), a = C(P.m[0]), b = C(P.m[1]), it = menu[P.ord.picks[a.id][0]][0];
        emit([a.id, b.id], { ty: 'talk', text: TX.say('eatShare', { a: a.name, b: b.name, item: it }, rnd), poi: p.id, q: quote(b, 'yum', 0.5) }); bond(P.m, 3);
      },
      rate: function (P) {
        var p = POI[P.at], menu = menuOf(p), meal = MEAL[p.k];
        P.m.forEach(function (id) {
          var c = C(id), pk = P.ord.picks[id], it = menu[pk[0]], like = c.likes[it[2]] ? 1 : 0, r = clamp(Math.round((3.1 + like * 1.0 + c.traits.foodie * 0.4 + (rnd() - 0.35) * 1.6) * 2) / 2, 2, 5);
          c.needs.satiety = clamp(c.needs.satiety + (meal ? 52 : 20) + pk.length * 6, 0, 100); c.needs.mood = clamp(c.needs.mood + (r - 3) * 4, 0, 100); c.needs.energy = clamp(c.needs.energy + (meal ? 6 : 9), 0, 100);
          c.inv = c.inv.filter(function (x) { return x.k !== 'food'; });
          var key = r >= 4.5 ? 'rate5' : r >= 4 ? 'rate4' : r >= 3 ? 'rate3' : 'rate2'; if (r >= 4.5) c.fav[p.id] = r; else if (!c.fav[p.id]) c.fav[p.id] = r;
          S.meals.push({ t: S.t, d: dayOf(), by: id, poi: p.id, item: it[0], r: r });
          if (r >= 4.5 || r <= 2.5 || rnd() < 0.4) emit([id], { ty: 'eat', text: TX.say(key, { a: c.name, item: it[0] }, rnd) + '（' + r + '★）', poi: p.id, key: r >= 4.5 });
        });
      },
      pay: function (P) {
        var p = POI[P.at], menu = menuOf(p), tot = 0; setSt(P, 'think');
        P.m.forEach(function (id) { var c = C(id), s = 0; P.ord.picks[id].forEach(function (i) { s += menu[i][1]; }); pay(c, s, p.short || p.n, 'meal'); tot += s; });
        emit(P.m, { ty: 'eat', text: TX.say('pay', vars(P, { p: tot }), rnd), poi: p.id, cost: tot }); P.ord = null; if (P.m.length > 1) bond(P.m, 4);
      },
      browse: function (P) { setSt(P, 'shop'); var p = POI[P.at], c = C(P.m[Math.floor(rnd() * P.m.length)]); emit(P.m.length > 2 ? [c.id] : P.m, { ty: 'shop', text: TX.say('br_' + p.k, vars(P, { a: c.name }), rnd) || TX.say('br_mall', vars(P), rnd), poi: p.id, q: quote(c, 'shop', 0.4) }); },
      buy: function (P) {
        var p = POI[P.at], goods = TX.GOODS[p.k] || TX.GOODS.souvenir;
        P.m.forEach(function (id) {
          var c = C(id), it = pick(goods), want = c.traits.shopper * 0.9 + rnd() * 0.6 - it[1] / Math.max(200, c.money) * 1.2; if (c.inv.some(function (x) { return x.n === it[0]; })) want = 0;
          if (want > 0.55 && c.money > it[1] + 200) { pay(c, it[1], it[0], 'buy'); give(c, { k: 'bag', n: it[0], st: '還在紙袋裡', from: p.id, p: it[1] }); c.needs.mood = clamp(c.needs.mood + 5, 0, 100); if (/明信片/.test(it[0])) give(c, { k: 'postcard', n: '空白明信片', st: '還沒寫', from: p.id }); emit([id], { ty: 'shop', text: TX.say('buy', { a: c.name, item: it[0], p: it[1], cur: def.currency }, rnd), poi: p.id, cost: it[1], item: it[0], key: 1 }); }
          else if (rnd() < 0.5) emit([id], { ty: 'shop', text: TX.say('noBuy', { a: c.name }, rnd), poi: p.id });
          if (p.k === 'post') { var pc = c.inv.filter(function (x) { return x.k === 'postcard' && x.st === '寫好了'; }); pc.forEach(function (x) { c.inv.splice(c.inv.indexOf(x), 1); S.sent.push({ t: S.t, d: dayOf(), by: id, text: x.text || '' }); emit([id], { ty: 'sys', text: TX.say('postcardSend', { a: c.name }, rnd), poi: p.id, key: 1 }); }); }
        });
      },
      conv: function (P) {
        var p = POI[P.at], w = wxAt(); setSt(P, 'shop');
        P.m.forEach(function (id) {
          var c = C(id);
          if (c.errand) { var it = c.errand; pay(c, it === '雨傘' ? 25 : it === '充電線' ? 39 : 12, it, 'buy'); if (it === '雨傘') { c.umb = 1; give(c, { k: 'umbrella', n: '透明雨傘', st: '收著' }); } else give(c, { k: 'misc', n: it, st: '新買的' }); emit([id], { ty: 'shop', text: TX.say(it === '雨傘' ? 'convUmb' : 'convFix', { a: c.name, item: it }, rnd), poi: p.id, key: 1 }); c.errand = null; }
          else { var m = TX.MENU.conv, d = pick(m); pay(c, d[1], d[0], 'buy'); if (/茶|水|豆奶/.test(d[0])) give(c, { k: 'bottle', n: d[0], st: '喝了幾口' }); else c.needs.satiety = clamp(c.needs.satiety + 10, 0, 100); emit([id], { ty: 'shop', text: TX.say('conv', { a: c.name, item: d[0] }, rnd), poi: p.id }); }
          if (w.rain > 0.2 && !c.umb) { pay(c, 25, '透明雨傘', 'buy'); c.umb = 1; give(c, { k: 'umbrella', n: '透明雨傘', st: '撐著' }); emit([id], { ty: 'shop', text: TX.say('convUmb', { a: c.name }, rnd), poi: p.id }); }
        });
      },
      view: function (P) {
        var p = POI[P.at], night = sunOf(dayOf(), hod()).el < -0.06, c = C(P.m[Math.floor(rnd() * P.m.length)]), key = P.m.length === 2 && rnd() < 0.5 ? 'viewPair' : night ? 'viewNight' : 'view'; setSt(P, 'view');
        emit(P.m, { ty: 'rest', text: TX.say(key, vars(P, { a: c.name, poi: p.short || p.n }), rnd), poi: p.id, q: quote(c, night ? 'night' : 'wind', 0.75) }); P.m.forEach(function (id) { var x = C(id); x.needs.mood = clamp(x.needs.mood + 6, 0, 100); x.needs.explore = clamp(x.needs.explore - 14, 0, 100); }); if (P.m.length > 1) bond(P.m, 3);
      },
      view2: function (P) { var p = POI[P.at], c = C(P.m[Math.floor(rnd() * P.m.length)]), night = sunOf(dayOf(), hod()).el < -0.06; setSt(P, 'view'); emit(P.m.length > 2 ? [c.id] : P.m, { ty: 'rest', text: TX.say(night ? 'viewNight' : 'view', vars(P, { a: c.name, poi: p.short || p.n }), rnd), poi: p.id, q: quote(c, 'view', 0.6) }); },
      photo: function (P, st) {
        var p = POI[P.at], who = P.m.map(C).sort(function (a, b) { return b.traits.photo + rnd() * 0.5 - a.traits.photo - rnd() * 0.5; })[0], look = st.look || null, lp = look ? POI[look] : null; setSt(P, 'photo');
        if (st.high) who.y = st.high;
        var id = snap(who, look, (lp ? (lp.short || lp.n) + '・從' : '') + (p.short || p.n) + (lp ? '看過去' : ''));
        if (st.high) who.y = city.groundY(who.x, who.z);
        var key = P.m.length > 1 && rnd() < 0.3 ? 'photoPair' : 'photoView', o = P.m.filter(function (x) { return x !== who.id; });
        emit(P.m.length > 2 ? [who.id] : P.m, { ty: 'photo', text: TX.say(key, { a: who.name, b: o.length ? nm(o[0]) : '', look: lp ? (lp.short || lp.n) : '眼前的風景', poi: p.short || p.n }, rnd), poi: p.id, photo: id, q: quote(who, 'photo', 0.45), key: 1 });
      },
      park2: function (P) { var p = POI[P.at], c = C(P.m[Math.floor(rnd() * P.m.length)]), pair = P.m.length > 1; setSt(P, 'rest'); emit(pair ? P.m.slice(0, 2) : [c.id], { ty: pair ? 'talk' : 'rest', text: TX.say(pair ? 'parkPair' : 'parkSolo', vars(P, { a: pair ? nm(P.m[0]) : c.name }), rnd), poi: p.id, q: quote(c, 'view', 0.4) }); P.m.forEach(function (id) { var x = C(id); x.needs.energy = clamp(x.needs.energy + 8, 0, 100); x.needs.comfort = clamp(x.needs.comfort + 8, 0, 100); }); if (pair) bond(P.m, 2); },
      wander: function (P, st) { // 沿著街區走到另一頭：真的移動，不是只寫字
        var p = POI[P.at], spots = (p.spotN || []).filter(function (n) { return n !== P.node; });
        if (!spots.length || st.n <= 0) return;
        var tgt = pick(spots), rt = city.route(P.node, tgt, { noMetro: true, noFerry: true }); if (!rt || rt.time > 20 * 60) return;
        P.sc.splice(P.si, 0, { d: st.each, op: 'strollStop' }, { d: 0, op: 'wander', n: st.n - 1, each: st.each });
        P.inner = { legs: city.legs(rt), li: 0, lt: 0, node: tgt }; P.mode = 'stroll'; setSt(P, 'walk');
      },
      strollStop: function (P) { var p = POI[P.at], c = C(P.m[Math.floor(rnd() * P.m.length)]), key = pick(['cw_window', 'cw_shop', 'cw_smell', 'cw_busker', 'cw_building']), ev = { ty: 'explore', text: TX.say(key, vars(P, { a: c.name }), rnd), poi: p.id }; setSt(P, 'think'); if (key === 'cw_building' && c.traits.photo + rnd() > 0.9) { ev.ty = 'photo'; ev.photo = snap(c, null, (p.short || p.n) + '的街景'); } emit(P.m, ev); },
      landmark: function (P) { var p = POI[P.at], c = C(P.m.map(C).sort(function (a, b) { return b.traits.photo - a.traits.photo; })[0].id); setSt(P, 'photo'); emit(P.m, { ty: 'photo', text: TX.say('landmark', vars(P, { a: c.name, poi: p.short || p.n }), rnd), poi: p.id, photo: snap(c, p.id, p.short || p.n), q: quote(c, 'photo', 0.4), key: 1 }); },
      ticket: function (P) { var p = POI[P.at]; setSt(P, 'wait'); if (p.c) P.m.forEach(function (id) { var c = C(id); pay(c, p.c, (p.short || p.n) + '門票', 'ticket'); give(c, { k: 'ticket', n: (p.short || p.n) + '票根', st: '已使用', from: p.id }); }); },
      exhibit: function (P) { var p = POI[P.at], c = C(P.m[Math.floor(rnd() * P.m.length)]), key = p.id === 'modelhall' ? 'modelLook' : 'museumLook'; setSt(P, 'think'); emit(P.m.length > 2 ? [c.id] : P.m, { ty: 'explore', text: TX.say(key, { a: c.name, ex: TX.pick(TX.T[p.k === 'gallery' ? 'ex_gallery' : 'ex_museum'], rnd) }, rnd), poi: p.id, key: p.id === 'modelhall' }); P.m.forEach(function (id) { var x = C(id); x.needs.explore = clamp(x.needs.explore - 10, 0, 100); x.needs.mood = clamp(x.needs.mood + x.traits.artsy * 6, 0, 100); }); },
      giftshop: function (P) { var p = POI[P.at], c = C(P.m[Math.floor(rnd() * P.m.length)]), it = pick(TX.GOODS.museum); setSt(P, 'shop'); if (c.traits.shopper + rnd() > 0.95 && c.money > 300 && !c.inv.some(function (x) { return x.n === it[0]; })) { pay(c, it[1], it[0], 'buy'); give(c, { k: 'bag', n: it[0], st: '還在紙袋裡', from: p.id, p: it[1] }); emit([c.id], { ty: 'shop', text: TX.say('buy', { a: c.name, item: it[0], p: it[1], cur: def.currency }, rnd), poi: p.id, cost: it[1], item: it[0] }); } },
      deck: function (P) { var p = POI[P.at], c = C(P.m[Math.floor(rnd() * P.m.length)]); setSt(P, 'view'); emit(P.m, { ty: 'explore', text: TX.say('deckLook', vars(P, { a: c.name }), rnd), poi: p.id, q: quote(c, 'view', 0.8), key: 1 }); P.m.forEach(function (id) { var x = C(id); x.needs.mood = clamp(x.needs.mood + 8, 0, 100); x.needs.explore = clamp(x.needs.explore - 20, 0, 100); }); },
      /* 八點的煙火：到得早就在湖邊等到八點；開始時記一筆（附照片），一刻鐘後放完 */
      fwWait: function (P) {
        var t20 = dayOf() * DAY + FW.h0 * 60;
        if (S.t < t20 - 0.4) { if (!P.fwSaid) { P.fwSaid = 1; var c = C(P.m[Math.floor(rnd() * P.m.length)]); setSt(P, 'wait'); emit(P.m, { ty: 'rest', text: TX.say('fwBefore', vars(P, { a: c.name }), rnd), poi: P.at }); } P.sc.splice(P.si, 0, { d: Math.min(12, t20 - S.t), op: 'nop', st: 'view' }, { d: 0, op: 'fwWait' }); }
        else P.fwSaid = 0;
      },
      fwShow: function (P) { fwSee(P, true); },
      fwStay: function (P) { var tEnd = dayOf() * DAY + FW.h1 * 60 - 3; if (S.t < tEnd) P.sc.splice(P.si, 0, { d: Math.min(8, tEnd - S.t), op: 'nop', st: 'view' }, { d: 0, op: 'fwStay' }); },   // 一直看到快放完
      fwEnd: function (P) { var c = C(P.m[Math.floor(rnd() * P.m.length)]); setSt(P, 'view'); if (P.fwDay === dayOf() && hod() < FW.h1 + 0.2) emit(P.m, { ty: 'sys', text: TX.say('fwEnd', vars(P, { a: c.name }), rnd), poi: P.at, key: 1 }); },
      ferris: function (P) { var p = POI[P.at], c = C(P.m[Math.floor(rnd() * P.m.length)]); setSt(P, 'view'); emit(P.m, { ty: 'explore', text: TX.say('ferrisTop', vars(P, { a: c.name }), rnd), poi: p.id, q: quote(c, 'view', 0.7), photo: c.traits.photo > 0.4 ? snap(c, PLAN.skyline || p.id, '摩天輪上') : undefined, key: 1 }); bond(P.m, 4); },
      cruise: function (P) { // 遊船：沿江開出去再回來，角色跟著船走
        var b = city.piers.cruise ? city.piers.cruise.berth : [P.x, P.z], me = [P.x, P.z], cp = (def.cruisePath || []).map(function (q) { return city.warp(q[0], q[1]); }), pts = [me, b].concat(cp, cp.slice(0, -1).reverse(), [b, me]), len = 0, i;   // 遊船的航線：def.cruisePath（去程；回程照原路）
        for (i = 0; i + 1 < pts.length; i++) len += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        P.ride = { pts: pts, len: len, t0: S.t, t1: S.t + 52, kind: 'cruise', said: 0 }; P.mode = 'ride'; setSt(P, 'ferry'); P.keepAt = P.at;
        emit(P.m, { ty: 'explore', text: TX.say('cruiseOn', vars(P), rnd), poi: P.at, key: 1 });
      },
      stayin: function (P) { var c = C(P.m[0]); setSt(P, 'rest'); emit(P.m, { ty: 'rest', text: TX.say('stayin', vars(P), rnd), poi: 'inn' }); P.m.forEach(function (id) { var x = C(id); x.needs.energy = clamp(x.needs.energy + 22, 0, 100); x.needs.social = clamp(x.needs.social + 24, 0, 100); x.needs.comfort = clamp(x.needs.comfort + 14, 0, 100); var pc = has(x, 'postcard'); if (pc && pc.st === '還沒寫') { pc.st = '寫好了'; pc.n = '寫好的明信片'; pc.text = lastKeyText(x.id); } }); },
      home: function (P) { var c = C(P.m[0]); setSt(P, 'rest'); emit(P.m, { ty: 'rest', text: TX.say('home', vars(P), rnd), poi: 'inn', key: 1 }); },
      evening: function (P) { // 回民宿之後各自收尾，然後睡
        var ms = P.m.slice(); dissolve(P);
        ms.forEach(function (id, k) {
          var c = C(id), Q = party([id], P), sc = [], bags = c.inv.filter(function (x) { return x.k === 'bag'; });
          if (bags.length) sc.push({ d: 6 + k * 2, op: 'unbag' });
          if (c.photos > c.sorted) sc.push({ d: 10, op: 'sortPhotos' });
          if (has(c, 'postcard') && has(c, 'postcard').st === '還沒寫') sc.push({ d: 12, op: 'writeCard' });
          sc.push({ d: 18 + ri(0, 16), op: 'bath' }); sc.push({ d: 0, op: 'sleep' }); begin(Q, sc); Q.se = S.t + 2 + k * 3;
        });
      },
      unbag: function (P) { var c = C(P.m[0]), bags = c.inv.filter(function (x) { return x.k === 'bag'; }); setSt(P, 'shop'); bags.forEach(function (b) { b.k = 'souvenir'; b.st = '擺在床頭'; }); emit(P.m, { ty: 'rest', text: TX.say('evBag', { a: c.name, item: TX.names(bags.map(function (b) { return b.n; })) }, rnd), poi: 'inn' }); },
      sortPhotos: function (P) { var c = C(P.m[0]), n = c.photos - c.sorted; c.sorted = c.photos; setSt(P, 'think'); emit(P.m, { ty: 'rest', text: TX.say('evPhoto', { a: c.name, n: Math.max(1, Math.round(n * 0.6)) }, rnd), poi: 'inn' }); },
      writeCard: function (P) { var c = C(P.m[0]), pc = has(c, 'postcard'); setSt(P, 'think'); if (pc) { pc.st = '寫好了'; pc.n = '寫好的明信片'; pc.text = lastKeyText(c.id); } emit(P.m, { ty: 'rest', text: TX.say('evCard', { a: c.name }, rnd), poi: 'inn' }); },
      bath: function (P) { var c = C(P.m[0]); setSt(P, 'rest'); emit(P.m, { ty: 'rest', text: TX.say('evBath', { a: c.name }, rnd), poi: 'inn' }); },
      sleep: function (P) { var c = C(P.m[0]); P.mode = 'sleep'; setSt(P, 'sleep'); emit(P.m, { ty: 'rest', text: TX.say('sleep', { a: c.name }, rnd), poi: 'inn', q: quote(c, 'sleep', 0.5) }); if (c.wake < S.t + 300) c.wake = (dayOf() + 1) * DAY + 6 * 60 + 35 + Math.round((1 - c.traits.early) * 105) + ri(0, 18); },
      wake: function (P) { var c = C(P.m[0]), w = wxAt(), sk = w.rain > 0.3 ? 'rain' : w.snow > 0.3 ? 'snow' : w.fog > 0.4 ? 'fog' : w.cloud > 0.6 ? 'cloudy' : 'clear'; setSt(P, 'think'); emit(P.m, { ty: 'rest', text: TX.say('wake', { a: c.name, sky: pick(TX.SKYLINE[sk]) }, rnd), poi: 'inn', q: quote(c, 'wake', 0.6) }); },
      wash: function (P) { var c = C(P.m[0]); setSt(P, 'rest'); emit(P.m, { ty: 'rest', text: TX.say('wash', { a: c.name }, rnd), poi: 'inn' }); if (c.forgot && !c.forgotSaid) { c.forgotSaid = 1; c.errand = c.forgot; emit(P.m, { ty: 'sys', text: TX.say('forgot', { a: c.name, item: c.forgot }, rnd), poi: 'inn', key: 1 }); } },
      meetGo: function (P, st) { // 集合點到齊之後的團體活動
        var p = POI[P.at], a = st.act; S.plan.an.forEach(function (x) { if (x.id === st.an) x.done = 1; });
        emit(P.m, { ty: 'talk', text: TX.say('meet', vars(P, { poi: p.short || p.n }), rnd), poi: p.id, key: 1 }); bond(P.m, 2);
        if (a === 'sunset') P.m.forEach(function (id) { var c = C(id); c.visited[p.id] = (c.visited[p.id] || 0) + 1; c.today[p.id] = 1; c.places++; });
        var sc = a === 'sunset' ? [{ d: 14, op: 'view' }, { d: 10, op: 'photo', look: p.look }, { d: 0, op: 'duskWait' }] : a === 'night' ? script(P, p, 'night') : a === 'fireworks' ? script(P, p, 'fireworks') : a === 'home' ? [{ d: 2, op: 'home' }, { d: 0, op: 'evening' }] : script(P, p, a);
        P.sc.splice.apply(P.sc, [P.si, 0].concat(sc));
      },
      duskWait: function (P) { // 等到太陽下山、燈亮起來
        var sset = dayOf() * DAY + S.plan.sunset * 60;
        if (S.t < sset - 4) { P.sc.splice(P.si, 0, { d: Math.max(1, sset - 3 - S.t), op: 'view2' }, { d: 0, op: 'duskWait' }); return; }
        if (wxAt().cloud < 0.8) emit(P.m, { ty: 'sys', text: TX.say('dusk', null, rnd), poi: P.at, key: 1 });
        P.sc.splice(P.si, 0, { d: 15, op: 'nop', st: 'view' }, { d: 13, op: 'lights' }, { d: 10, op: 'photo', look: POI[P.at].look });
      },
      lights: function (P) { var c = C(P.m[Math.floor(rnd() * P.m.length)]); setSt(P, 'view'); emit(P.m, { ty: 'sys', text: TX.say('lightsOn', null, rnd), poi: P.at, q: quote(c, 'night', 0.8), key: 1 }); P.m.forEach(function (id) { C(id).needs.mood = clamp(C(id).needs.mood + 8, 0, 100); }); },
      nop: function (P, st) { if (st.st) setSt(P, st.st); },
      leave: function (P) { var p = POI[P.at]; if (!p) return; var favBy = P.m.filter(function (id) { return (C(id).fav[p.id] || 0) >= 4.5 && !C(id).favSaid[p.id]; }); if (favBy.length) { favBy.forEach(function (id) { C(id).favSaid[p.id] = 1; }); emit(favBy, { ty: 'sys', text: TX.say('leaveFav', { poi: p.short || p.n }, rnd), poi: p.id, key: 1 }); } }
    };
    function lastKeyText(id) { for (var i = S.events.length - 1; i >= 0; i--) { var e = S.events[i]; if (e.key && e.who.indexOf(id) >= 0 && e.d === dayOf()) return e.text; } return ''; }
    function bond(ids, n) { for (var i = 0; i < ids.length; i++) for (var j = i + 1; j < ids.length; j++) { var k = ids[i] < ids[j] ? ids[i] + '|' + ids[j] : ids[j] + '|' + ids[i]; S.rel[k] = (S.rel[k] || 0) + n; } }

    // ---------- 決定下一步（同一個地點、同時有空的人一起商量）----------
    function decide(P) {
      var here = S.parties.filter(function (Q) { return Q !== P && Q.mode === 'idle' && Q.at === P.at && Q.at && Q.node === P.node && Math.hypot(Q.x - P.x, Q.z - P.z) < 30; }), all = P.m.slice();
      here.forEach(function (Q) { all = all.concat(Q.m); });
      var cs = all.map(C), node = nodeOf(P), an = nextAnchor(cs[0]);
      // 該去集合點了：全部一起走
      if (an) { var tt = travel(node, an.poi).min; if (S.t + tt + 8 >= an.t || (an.id === 'home' && hod() > 21)) { var G = regroup(all, P, here); return go(G, { poi: an.poi, act: an.act, an: an.id }) || null; } }
      if (!an && hod() > 20.5) { var G2 = regroup(all, P, here); if (G2.at === 'inn') { begin(G2, [{ d: 1, op: 'evening' }]); return; } return go(G2, { poi: 'inn', act: 'home' }); }
      // 你指定的地點優先
      var cmd = cs.filter(function (c) { return c.cmd; })[0];
      var opts = {}, top = {};
      cs.forEach(function (c) { var o = options(c, node, 5); if (c.cmd && POI[c.cmd]) { o.unshift({ poi: c.cmd, s: 99, tt: travel(node, c.cmd).min, cmd: 1 }); } opts[c.id] = o; top[c.id] = o[0]; });
      var left = cs.slice().sort(function (a, b) { return (b.cmd ? 5 : 0) + b.traits.social - (a.cmd ? 5 : 0) - a.traits.social + (rnd() - 0.5) * 0.6; }), groups = [];
      while (left.length) {
        var lead = left.shift(), t0 = top[lead.id];
        if (!t0) { groups.push({ ids: [lead.id], poi: null }); continue; }
        var g = { ids: [lead.id], poi: t0.poi, cmd: t0.cmd };
        left = left.filter(function (c) {
          var mine = top[c.id], sc = -99; (opts[c.id] || []).forEach(function (o) { if (o.poi === t0.poi) sc = o.s; });
          var bondK = (S.rel[lead.id < c.id ? lead.id + '|' + c.id : c.id + '|' + lead.id] || 0) / 60, mate = (lead.partner === c.id || c.partner === lead.id) ? 0.9 : 0, want = c.traits.social * 0.5 + (c.needs.social - 40) / 100 + mate + Math.min(0.4, bondK);
          if (c.cmd) return true;
          if (mine && sc > -50 && sc >= mine.s - 0.35 - want) { g.ids.push(c.id); return false; }
          if (mine && sc <= -50 && t0.cmd) return true;
          return true;
        });
        groups.push(g);
      }
      // 沒事可做的人：提早去集合點，或回民宿
      var parts = [];
      var early = null; groups = groups.filter(function (g) { if (g.poi) return true; if (early) { early.ids = early.ids.concat(g.ids); return false; } g.poi = an ? an.poi : 'inn'; g.early = 1; early = g; return true; });
      if (groups.length > 1 && all.length > 1 && an) { groups.forEach(function (g) { if (!g.early) parts.push(TX.fill(TX.T.splitPart[0], { g: gname(g.ids), poi: POI[g.poi].short || POI[g.poi].n }, rnd)); }); if (parts.length > 1) emit(all, { ty: 'talk', text: TX.fill(TX.T.split[0], { parts: parts.join('，'), time: fmt(an.t), meet: POI[an.poi].short || POI[an.poi].n }, rnd), poi: P.at, key: 1 }); }
      here.concat([P]).forEach(dissolve);
      groups.forEach(function (g) {
        var Q = party(g.ids, P); g.ids.forEach(function (id) { var c = C(id); if (c.cmd === g.poi) { c.cmd = null; } });
        if (g.early) { if (!an && g.poi === P.at) begin(Q, [{ d: 1, op: 'evening' }]); else go(Q, { poi: g.poi, act: an ? an.act : 'home', an: an ? an.id : null }); }
        else if (g.poi === P.at) { begin(Q, script(Q, POI[g.poi], null)); }
        else { if (g.cmd) emit(g.ids, { ty: 'sys', text: '收到你的建議，' + gname(g.ids) + '決定去' + (POI[g.poi].short || POI[g.poi].n) + '。', poi: P.at, key: 1 }); go(Q, { poi: g.poi, act: null }); }
      });
    }
    function regroup(all, P, here) { if (!here.length) return P; here.concat([P]).forEach(dissolve); return party(all, P); }
    function waitStep(P) { // 在集合點等人
      var an = null; (S.plan ? S.plan.an : []).forEach(function (a) { if (a.id === P.wait) an = a; });
      if (!an || an.done) { P.mode = 'idle'; P.think = 0.5; return; }
      var ready = S.parties.filter(function (Q) { return Q.mode === 'wait' && Q.wait === an.id && Q.at === an.poi; }), n = 0, exp = 0;
      ready.forEach(function (Q) { n += Q.m.length; }); S.chars.forEach(function (c) { if (!(c.skip && c.skip[an.id])) exp++; });
      if (!P.waitSaid && ready.length === 1 && n < exp && S.t - P.waitT > 2) { P.waitSaid = 1; sayEv(P, 'talk', 'meetWait', { poi: POI[an.poi].short || POI[an.poi].n }); }
      if (n >= exp || S.t > an.t + 28) {
        var ids = []; ready.forEach(function (Q) { ids = ids.concat(Q.m); }); ready.forEach(dissolve);
        var G = party(ids, P); G.at = an.poi; G.node = P.node; S.chars.forEach(function (c) { if (ids.indexOf(c.id) < 0) { c.skip = c.skip || {}; c.skip[an.id] = 1; } });
        if (!openAt(POI[an.poi], S.t, 20) && an.act === 'meal') { an.done = 1; emit(ids, { ty: 'sys', text: TX.say('arriveShut', { g: gname(ids), poi: POI[an.poi].short || POI[an.poi].n }, rnd), poi: an.poi }); ids.forEach(function (id) { C(id).avoid[an.poi] = 1; }); G.mode = 'idle'; G.think = 1; return; }
        begin(G, [{ d: 1, op: 'meetGo', an: an.id, act: an.act }]);
      }
    }
    function rideStep(P) {
      var r = P.ride, f = clamp((S.t - r.t0) / (r.t1 - r.t0), 0, 1), d = f * r.len, i;
      for (i = 0; i + 1 < r.pts.length; i++) { var a = r.pts[i], b = r.pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d <= l || i === r.pts.length - 2) { var u = clamp(d / (l || 1), 0, 1); P.x = a[0] + (b[0] - a[0]) * u; P.z = a[1] + (b[1] - a[1]) * u; r.h = Math.atan2(b[0] - a[0], b[1] - a[1]); break; } d -= l; }
      P.at = null; sample(P);
      if (!r.said && f > 0.45) { r.said = 1; var c = C(P.m[Math.floor(rnd() * P.m.length)]); emit(P.m, { ty: 'explore', text: TX.say('cruiseMid', vars(P, { a: c.name }), rnd), poi: 'cruise', q: quote(c, 'night', 0.7), photo: snap(c, PLAN.cruiseLook || PLAN.skyline || 'cruise', PLAN.cruiseShot || '遊船上') }); bond(P.m, 4); }
      if (f >= 1) { P.at = P.keepAt; P.ride = null; emit(P.m, { ty: 'move', text: TX.say('cruiseOff', vars(P), rnd), poi: 'cruise' }); P.sc = [{ d: 0.5, op: 'leave' }]; P.si = 0; P.se = S.t; P.mode = 'act'; setSt(P, 'think'); sample(P, true); }
    }
    function strollStep(P, dt) {
      var I = P.inner, rem = dt * 60;
      while (rem > 0 && I.li < I.legs.length) { var L = I.legs[I.li], use = Math.min(rem, L.t - I.lt); I.lt += use; rem -= use; var f = L.t > 0 ? I.lt / L.t : 1; P.x = L.a[0] + (L.b[0] - L.a[0]) * f; P.z = L.a[1] + (L.b[1] - L.a[1]) * f; var dm = L.len * (use / (L.t || 1)); P.m.forEach(function (id) { var c = C(id); c.dayDist += dm; c.dist += dm; }); if (I.lt >= L.t - 1e-6) { I.li++; I.lt = 0; } }
      sample(P);
      if (I.li >= I.legs.length) { P.node = I.node; P.inner = null; P.mode = 'act'; P.se = S.t; sample(P, true); }
    }

    // ---------- 每一步 ----------
    function needs(c, P, dt, w) {
      var n = c.needs, st = c.st, sleeping = P.mode === 'sleep', walking = P.mode === 'move' || P.mode === 'stroll', outdoor = !P.at || OUT[(POI[P.at] || {}).k];
      n.energy += (sleeping ? 0.215 : walking ? -(0.14 - c.traits.stamina * 0.06) : st === 'rest' || st === 'eat' ? 0.03 : -0.035) * dt;
      n.satiety += (sleeping ? -0.035 : -0.125) * dt;
      n.mood += ((62 - n.mood) * 0.004 + (n.energy < 20 ? -0.06 : 0) + (n.satiety < 20 ? -0.05 : 0)) * dt;
      n.explore += (sleeping ? 0.06 : walking ? -0.05 : st === 'rest' || st === 'eat' ? 0.16 : 0.02) * dt;
      n.social += (P.m.length > 1 ? -(0.085 - c.traits.social * 0.075) * Math.min(3, P.m.length - 1) * 0.6 : 0.11 + (sleeping ? 0.05 : 0)) * dt;
      n.comfort += (outdoor ? ((w.rain > 0.25 && !c.umb ? -0.4 : w.rain > 0.25 ? -0.08 : 0) + (w.temp < 6 ? -0.05 : 0) + (walking ? -0.03 : 0.02)) : 0.2) * dt;
      for (var i = 0; i < NEED.length; i++) n[NEED[i]] = clamp(n[NEED[i]], 0, 100);
      if (S.t - (c.ambT || 0) > 9) { c.amb = ambFor(c); c.ambT = S.t; }
    }
    function tick(dt) {
      var d0 = dayOf(); S.t += dt; var d1 = dayOf(), w = wxAt(), h = hod();
      if (d1 !== d0 || !S.plan) { if (d1 !== d0) endDay(d0); planDay(d1); }
      // 天氣的累積效果與轉變
      S.wet = clamp(S.wet + (w.rain > 0.1 ? w.rain * 0.09 : -0.006) * dt, 0, 1); S.cover = clamp(S.cover + (w.snow > 0.1 ? w.snow * 0.012 : -(w.temp > 1 ? 0.004 : 0.0008)) * dt, 0, 1);
      var raining = w.rain > 0.28, snowing = w.snow > 0.3;
      if (raining !== S.fRain) { S.fRain = raining; S.parties.forEach(function (P) { if (P.mode === 'sleep') return; var out = !P.at || OUT[(POI[P.at] || {}).k]; if (!out) return; if (raining) { var u = P.m.map(C).filter(function (c) { return c.umb; }); if (u.length) { var o = P.m.filter(function (x) { return x !== u[0].id; }); sayEv(P, 'sys', o.length ? 'rainShare' : 'rainUmb', { a: u[0].name, b: o.length ? nm(o[0]) : '' }, { q: quote(u[0], 'rain', 0.5) }); P.m.forEach(function (id) { C(id).umb = C(id).umb || 0; }); if (o.length) bond(P.m, 3); } else { sayEv(P, 'sys', 'rainNo', null, { q: quote(C(P.m[0]), 'rain', 0.6) }); P.m.forEach(function (id) { var c = C(id); c.errand = c.errand || '雨傘'; c.needs.comfort -= 8; }); if (P.mode === 'move') P.pause = 2 + rnd() * 3; } } else emit(P.m, { ty: 'sys', text: TX.say('rainStop', null, rnd), poi: P.at }); }); }
      if (snowing !== S.fSnow) { S.fSnow = snowing; if (snowing) S.parties.forEach(function (P) { if (P.mode !== 'sleep' && (!P.at || OUT[(POI[P.at] || {}).k])) sayEv(P, 'sys', 'snowStart', null, { q: quote(C(P.m[0]), 'snow', 0.8) }); }); }
      // 整點：城裡報時的鐘（上海是海關大樓；附近醒著的人聽得到）
      var hr = Math.floor(h); if (hr !== S.fHour) { S.fHour = hr; var bell = POI[PLAN.chime]; if (hr >= 7 && hr <= 22 && bell) { var near = []; S.chars.forEach(function (c) { if (c.st !== 'sleep' && Math.hypot(c.x - bell.pos[0], c.z - bell.pos[1]) < 520) near.push(c.id); }); if (near.length) emit(near, { ty: 'sys', text: TX.say('chime', { n: hr > 12 ? hr - 12 : hr }, rnd), poi: bell.id }); } fire('hour', hr); }
      var fwNow = fwOn(); if (fwNow && !S.fFw) S.parties.forEach(function (P) {   // 八點整：人在樂園裡的都看得到；在附近戶外的，有一半的機會抬頭看見
        if (P.mode === 'sleep' || P.mode === 'ride' || P.fs) return; var tp = POI.themepark, dist = Math.hypot(P.x - tp.pos[0], P.z - tp.pos[1]);
        if (P.at === 'themepark') { if (P.mode === 'act' && !(P.sc || []).some(function (st) { return st.op === 'fwShow'; })) fwSee(P, true); }
        else if (dist < 1500 && (!P.at || OUT[(POI[P.at] || {}).k]) && rnd() < 0.4) fwSee(P, false);
      }); S.fFw = fwNow ? 1 : 0;
      var ps = S.parties.slice();
      for (var i = 0; i < ps.length; i++) {
        var P = ps[i]; if (S.parties.indexOf(P) < 0) continue;
        if (P.mode === 'sleep') { var c = C(P.m[0]); if (S.t >= c.wake) { begin(P, [{ d: 1, op: 'wake' }, { d: 14 + ri(0, 14), op: 'wash' }]); P.se = S.t; } }
        else if (P.mode === 'idle') { P.think -= dt; if (P.think <= 0) decide(P); }
        else if (P.mode === 'move') moveStep(P, dt);
        else if (P.mode === 'act') actStep(P);
        else if (P.mode === 'wait') waitStep(P);
        else if (P.mode === 'ride') rideStep(P);
        else if (P.mode === 'stroll') strollStep(P, dt);
      }
      for (i = 0; i < S.parties.length; i++) { var Q = S.parties[i]; place(Q); for (var j = 0; j < Q.m.length; j++) needs(C(Q.m[j]), Q, dt, w); }
    }
    function endDay(d) {
      var j = { d: d, date: dateOf(d).getTime(), wx: [wxSlot(d * 8 + 3).k, wxSlot(d * 8 + 5).k], n: 0, dist: 0, spend: 0, places: [], photos: 0, by: {} };
      S.events.forEach(function (e) { if (e.d !== d) return; j.n++; if (e.poi && e.ty === 'explore' && e.key && j.places.indexOf(e.poi) < 0) j.places.push(e.poi); if (e.photo != null) j.photos++; });
      S.chars.forEach(function (c) { j.dist += c.dayDist; j.spend += c.daySpend; j.by[c.id] = { dist: Math.round(c.dayDist), spend: c.daySpend, diary: diary(c, d) }; });
      S.journal[d] = j; S.prevTracks = S.tracks; S.tracks = {};
      // 存檔瘦身：三天以前的事件只留重點
      if (S.events.length > 2600) S.events = S.events.filter(function (e) { return e.d >= d - 2 || e.key; });
      fire('day', j);
    }
    function diary(c, d) {
      var pl = [], meal = null, fav = null, ph = 0, shared = {}; S.events.forEach(function (e) { if (e.d !== d || e.who.indexOf(c.id) < 0) return; if (e.poi && e.ty === 'explore' && e.key && POI[e.poi] && pl.indexOf(POI[e.poi].short || POI[e.poi].n) < 0) pl.push(POI[e.poi].short || POI[e.poi].n); if (e.photo != null) ph++; e.who.forEach(function (o) { if (o !== c.id) shared[o] = (shared[o] || 0) + 1; }); });
      S.meals.forEach(function (m) { if (m.d === d && m.by === c.id && (!meal || m.r > meal.r)) meal = m; });
      var mate = Object.keys(shared).sort(function (a, b) { return shared[b] - shared[a]; })[0], w = TX.WX[wxSlot(d * 8 + 4).k] || '', s = '今天' + (w ? '（' + w + '）' : '') + (pl.length ? '去了' + pl.slice(0, 5).join('、') + (pl.length > 5 ? '等 ' + pl.length + ' 個地方' : '') + '。' : '沒有走太遠。');
      if (meal) s += (meal.r >= 4.5 ? '最喜歡' : '吃了') + (POI[meal.poi].short || POI[meal.poi].n) + '的' + meal.item + '（' + meal.r + '★）。';
      if (ph) s += '拍了 ' + ph + ' 張照片。'; if (mate && C(mate)) s += '大部分時間和' + C(mate).name + '在一起。'; s += '走了 ' + (c.dayDist / 1000).toFixed(1) + ' 公里。';
      return s;
    }

    sim = {
      S: S, city: city, on: on,
      advance: function (min) { var n = 0; while (min > 1e-9 && n < 200000) { var s = Math.min(1, min); tick(s); min -= s; n++; } },
      hod: hod, dayOf: dayOf, dateOf: dateOf, fmt: fmt, weather: wxAt, sun: function () { return sunOf(dayOf(), hod()); }, doy: function () { return doy(dayOf()); },
      ferry: function () { return ferryPhase(S.t); }, char: C, party: P_, openAt: openAt, crowd: crowd, travel: travel, menuOf: menuOf,
      clock: function () { var d = dayOf(), dt = dateOf(d), w = wxAt(); return { day: d + 1, time: fmt(S.t), h: hod(), date: dt, wx: TX.WX[w.k] || '', wind: TX.WIND[w.windLv] || '', temp: w.temp, k: w.k }; },
      /* 你指定某個角色去某個地點：正在路上就馬上轉向，正在做事就做完再去 */
      sendTo: function (cid, pid) {
        var c = C(cid), P = P_(c.p); if (!c || !POI[pid] || !P) return false; c.cmd = pid;
        if (P.mode === 'sleep') return true;
        if (P.mode === 'move' && P.fs == null && P.legs && P.legs[P.li] && P.legs[P.li].type === 'walk') { P.node = city.nearestNode(P.x, P.z, function (n) { return n.kind === 'x' || n.kind === 'm'; }); P.at = null; P.mode = 'idle'; P.think = 0.2; P.legs = null; sample(P, true); }
        else if (P.mode === 'idle') P.think = Math.min(P.think, 0.3);
        else if (P.mode === 'wait') { /* 集合點等人時不走 */ }
        return true;
      },
      /* 指定天氣（null＝交還給模擬）。從下一個時段開始生效，旅人會照新的天氣反應 */
      forceWeather: function (k) { var i0 = Math.floor(S.t / 180); S.wxF = k || null; S.wxFi = i0; Object.keys(S.wx).forEach(function (j) { if (+j >= i0) delete S.wx[j]; }); },
      setOrder: function (pid, cid, picks) { var P = P_(pid); if (!P || !P.ord) return false; P.ord.picks[cid] = picks.slice(0, 4); P.ord.byPlayer = 1; return true; },
      /* 這個角色接下來可能做什麼（給介面顯示，不改變任何狀態；用另一顆亂數，不影響模擬） */
      nextMoves: function (cid) {
        var c = C(cid), P = P_(c.p), keep = S.rs, an = nextAnchor(c), out = [];
        if (P && (P.mode === 'move' || P.mode === 'stroll') && c.dest) out.push('前往' + (POI[c.dest].short || POI[c.dest].n));
        if (P && P.mode !== 'sleep') options(c, nodeOf(P), 3).forEach(function (o) { var p = POI[o.poi], n = p.short || p.n; out.push(MEAL[p.k] ? '去' + n + '吃東西' : LIGHT[p.k] ? '去' + n + '坐坐' : SHOPK[p.k] ? '逛' + n : p.k === 'stay' ? '回民宿休息' : p.k === 'conv' ? '去便利商店' : '去' + n); });
        if (an) out.push(fmt(an.t) + ' 在' + (POI[an.poi].short || POI[an.poi].n) + '會合');
        S.rs = keep; return out.slice(0, 4);
      },
      eventsOf: function (d, cid) { return S.events.filter(function (e) { return e.d === d && (!cid || e.who.indexOf(cid) >= 0); }); },
      /* 某個時刻角色在哪裡（歷史回放用，查當天與前一天的軌跡） */
      posAt: function (cid, t) {
        var tk = S.tracks[cid] || [], pv = (S.prevTracks || {})[cid] || [], arr = tk.length && t >= tk[0][2] ? tk : pv; if (!arr.length) arr = tk; if (!arr.length) return null;
        var lo = 0, hi = arr.length - 1; if (t <= arr[0][2]) return arr[0]; if (t >= arr[hi][2]) return arr[hi];
        while (hi - lo > 1) { var m = (lo + hi) >> 1; if (arr[m][2] <= t) lo = m; else hi = m; }
        var a = arr[lo], b = arr[hi], u = (t - a[2]) / Math.max(1e-6, b[2] - a[2]); if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 400 && b[2] - a[2] < 1) u = 1; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, t, a[3]];
      },
      track: function (cid) { return S.tracks[cid] || []; },
      diary: diary,
      serialize: function () { return JSON.stringify(S); },
      /* 離線補算：一次推進很多分鐘，回傳這段期間的摘要 */
      catchUp: function (min) {
        var t0 = S.t, e0 = S.nid, sp = {}, ph = S.photos.length; S.chars.forEach(function (c) { sp[c.id] = c.spent; });
        sim.advance(min);
        var ev = S.events.filter(function (e) { return e.id >= e0; }), places = [], by = {};
        ev.forEach(function (e) { if (e.poi && e.key && e.ty === 'explore' && places.indexOf(e.poi) < 0) places.push(e.poi); });
        S.chars.forEach(function (c) { by[c.id] = { spend: c.spent - sp[c.id], at: c.at, act: c.act }; });
        return { from: t0, to: S.t, n: ev.length, places: places, photos: S.photos.length - ph, by: by, keys: ev.filter(function (e) { return e.key; }).slice(-8) };
      },
      KINDS: { MEAL: MEAL, LIGHT: LIGHT, SHOP: SHOPK, SEE: SEEK, OUT: OUT }, NEED: NEED, TRAITS: TRAITS
    };
    return sim;
  }

  function defaults(ch, i) {
    var h = hashStr(ch.id + ':' + (ch.name || '')), tr = {}, likes = {}, k;
    TRAITS.forEach(function (t, j) { var v = ((h >>> (j * 3)) % 97) / 96; tr[t] = ch.traits && ch.traits[t] != null ? ch.traits[t] : 0.2 + v * 0.7; });
    if (ch.likes) ch.likes.forEach(function (g) { likes[g] = 1; }); else for (k = 0; k < 6; k++) likes[ALLTAGS[(h >>> (k * 4 + 1)) % ALLTAGS.length]] = 1;
    return { id: String(ch.id), name: ch.name || ('旅人 ' + (i + 1)), color: ch.color || ['#C9A45C', '#7C9CC4', '#B98AA6', '#7FAE9B', '#C48A6A', '#8E8BC4'][i % 6], avatar: ch.avatar || '', tone: ch.tone || ['soft', 'cool', 'bright', 'tsun', 'lazy'][h % 5], traits: tr, likes: likes, partner: ch.partner || null, family: !!ch.family, phrases: (ch.phrases || []).slice(0, 8), filter: ['natural', 'film', 'natural', 'dream', 'mono'][(h >>> 5) % 5] };
  }
  function create(city, opts) {
    opts = opts || {};
    var start = opts.start || new Date(), seed = String(opts.seed == null ? Math.floor(Math.random() * 1e9) : opts.seed), TX = opts.text || (TX0.forCity ? TX0.forCity(city.def.id) : TX0);
    var S = { v: 1, gsig: city.sig, city: city.def.id, seed: seed, rs: hashStr(seed), t: 6 * 60 + 20, day0: [start.getFullYear(), start.getMonth(), start.getDate()], season: opts.season || DATA.seasonOf(start.getMonth(), city.def.lat), wx: {}, wet: 0, cover: 0,
      chars: [], ci: {}, parties: [], pid: 1, nid: 1, events: [], photos: [], receipts: [], meals: [], sent: [], tracks: {}, prevTracks: {}, journal: {}, rel: {}, used: {}, plan: null, fRain: false, fSnow: false, fHour: -1, made: Date.now() };
    (opts.chars || []).slice(0, 6).forEach(function (ch, i) {
      var c = defaults(ch, i); c.needs = { energy: 86, satiety: 44, mood: 68, explore: 78, social: 62, comfort: 80 };
      c.money = 3000; c.spent = 0; c.dist = 0; c.dayDist = 0; c.daySpend = 0; c.places = 0; c.photos = 0; c.sorted = 0; c.inv = []; c.fav = {}; c.favSaid = {}; c.visited = {}; c.today = {}; c.avoid = {}; c.skip = {};
      c.x = city.poi.inn.pos[0]; c.z = city.poi.inn.pos[1]; c.y = 0.15; c.at = 'inn'; c.st = 'sleep'; c.act = ''; c.q = null; c.amb = ''; c.since = S.t; c.umb = 0; c.lightToday = 0; c.shopToday = 0; c.stayToday = 0;
      S.ci[c.id] = S.chars.length; S.chars.push(c);
    });
    var sim = build(city, S, opts), inn = city.poi.inn, r = function () { S.rs = (S.rs + 0x6D2B79F5) | 0; var t = Math.imul(S.rs ^ (S.rs >>> 15), 1 | S.rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    // 出發日（前一天）：行李、機場、飛行、入住。這些是模擬當場擲骰決定的（誰忘了帶什麼、飛機餐選什麼），之後的行為會跟著它走
    var ids = S.chars.map(function (c) { return c.id; }), g = TX.names(S.chars.map(function (c) { return c.name; })), room = (1 + Math.floor(r() * 3)) + 'F-0' + (1 + Math.floor(r() * 5)), t = -DAY + 9 * 60;
    function pre(who, min, ty, text, key) { t += min; S.events.push({ id: S.nid++, t: t, d: -1, who: who, ty: ty, text: text, poi: null, key: key ? 1 : undefined }); }
    var TRIP = opts.trip || null;   // 出發那一段（os/wander-go.js）實際發生的事：誰帶了什麼、忘了什麼、飛機餐、怎麼進市區、換了多少現金。沒有就照舊擲骰
    S.chars.forEach(function (c) {
      var pk = TRIP && TRIP.pack && TRIP.pack[c.id];
      if (pk) {
        pre([c.id], 4, 'rest', TX.say(TX.T['p_pack_' + pk.style] ? 'p_pack_' + pk.style : 'p_pack', { a: c.name, thing: pk.items && pk.items.length ? pk.items[Math.floor(r() * pk.items.length)] : TX.pick(TX.PACK, r) }, r));
        if (pk.forgot) c.forgot = String(pk.forgot).slice(0, 8); if (pk.umbrella) { c.umb = 1; c.inv.push({ id: S.nid++, k: 'umbrella', n: '摺疊傘', st: '收在背包裡', t: t }); }
      } else {
        pre([c.id], 4, 'rest', TX.say('p_pack', { a: c.name, thing: TX.pick(TX.PACK, r) }, r));
        if (r() < 0.3) c.forgot = TX.pick(TX.FORGET, r); if (c.forgot !== '雨傘' && r() < 0.55) { c.umb = 1; c.inv.push({ id: S.nid++, k: 'umbrella', n: '摺疊傘', st: '收在背包裡', t: t }); }
      }
      c.inv.push({ id: S.nid++, k: 'key', n: '房卡', st: room, t: t });
    });
    pre(ids, 70, 'move', TX.say('p_airport', { g: g }, r), 1); pre(ids, 12, 'sys', TX.say('p_bag', { a: S.chars[0].name }, r));
    S.chars.forEach(function (c) { pre([c.id], 9, 'rest', TX.say('p_wait', { a: c.name, do: TX.pick(TX.T.p_do, r) }, r)); });
    pre(ids, 40, 'move', TX.say('p_board', { a: S.chars[S.chars.length - 1].name }, r), 1);
    S.chars.forEach(function (c) { var meal = (TRIP && TRIP.meal && TRIP.meal[c.id]) || TX.pick(TX.T.meal, r); c.inv.push({ id: S.nid++, k: 'ticket', n: '登機證存根', st: '已使用', t: t }); pre([c.id], 14, 'eat', TX.say('p_meal', { a: c.name, meal: meal }, r)); });
    pre([S.chars[0].id], 30, 'explore', TX.say('p_window', { a: S.chars[0].name }, r));
    var way = TRIP && TRIP.transport, fare = way === 'taxi' ? Math.round(180 / S.chars.length) : way === 'bus' ? 45 : 30;
    pre(ids, 80, 'move', TX.say(way && TX.T['p_land_' + way] ? 'p_land_' + way : 'p_land', { g: g }, r), 1);
    if (TRIP && TRIP.cash > 0) S.chars.forEach(function (c) { c.money = Math.max(200, Math.round(TRIP.cash) - fare); }); pre(ids, 75, 'rest', TX.say('p_checkin', { g: g, poi: inn.short || inn.n, room: room }, r), 1);
    S.chars.forEach(function (c) { pre([c.id], 10, 'rest', TX.say('p_unpack', { a: c.name }, r)); });
    S.room = room;
    S.chars.forEach(function (c) { var P = { id: S.pid++, m: [c.id], mode: 'sleep', think: 0, at: 'inn', node: inn.door, x: inn.pos[0], z: inn.pos[1], legs: null, li: 0, lt: 0, sc: null, si: 0, se: 0 }; S.parties.push(P); c.p = P.id; });
    sim.advance(0.01);
    return sim;
  }
  function load(city, data, opts) {
    var S = typeof data === 'string' ? JSON.parse(data) : data;
    if (!S || S.v !== 1 || S.city !== city.def.id || !S.chars || !S.chars.length) return null;
    S.ci = {}; S.chars.forEach(function (c, i) { S.ci[c.id] = i; });
    /* 導航圖和存檔時不是同一張（城市改過：多了門口、路線換了接法——或是沒有簽名的舊存檔）：節點編號對不上了。
       每一隊照「人在哪個地點／站在哪裡」重新掛到現在這張圖上；正在走的那一段照原本的路線走完，目的地換成現在的節點 */
    if (S.gsig !== city.sig) {
      var near = function (x, z, list) { var best = list[0], bd = 1e18; list.forEach(function (n) { var N = city.nodes[n]; if (!N) return; var d = (N.x - x) * (N.x - x) + (N.z - z) * (N.z - z); if (d < bd) { bd = d; best = n; } }); return best; };
      var street = function (x, z) { return city.nearestNode(x, z, function (n) { return n.kind === 'x' || n.kind === 'm'; }); };
      var nodesOf = function (pid) { var p = city.poi[pid]; return p ? [p.door].concat(p.spotN || []) : null; };
      (S.parties || []).forEach(function (P) {
        var at = P.at && nodesOf(P.at);
        P.node = at ? near(P.x, P.z, at) : street(P.x, P.z);
        if (P.legs && P.legs.length && P.plan && city.poi[P.plan.poi]) { var L = P.legs[P.legs.length - 1], tn = nodesOf(P.plan.poi), p = city.poi[P.plan.poi]; P.target = Math.hypot(L.b[0] - p.pos[0], L.b[1] - p.pos[1]) < 2 ? p.door : near(L.b[0], L.b[1], tn); }
        else if (P.legs && P.legs.length) { P.legs = null; P.mode = 'idle'; P.think = 0.5; }
        if (P.inner) { var I = P.inner, il = I.legs && I.legs[I.legs.length - 1]; I.node = at && il ? near(il.b[0], il.b[1], at) : P.node; }
      });
      S.gsig = city.sig;
    }
    return build(city, S, opts);
  }

  var api = { create: create, load: load, defaults: defaults, TRAITS: TRAITS, NEED: NEED, TAGS: ALLTAGS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.WanderSim = api;
})(typeof window !== 'undefined' ? window : globalThis);
