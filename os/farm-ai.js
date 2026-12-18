/* 小小田園 PIXEL FARM · AI 居民（window.FarmAI）
 *
 * 居民是世界裡真的角色（FarmSim 的 actor，kind:'ai'）：有位置、體力、背包、技能。這個檔案只決定「接下來要做什麼」，
 * 然後像玩家一樣送動作：F.do(動作, true, 居民id) → FarmSim.act。被規則拒絕（太遠、沒體力、背包滿）就是沒做成，不會假裝做了。
 *
 * 行為樹（每次想一下，由上往下第一個成立的）：
 *   睡覺時間或沒體力 → 回家睡 ｜ 餓了有東西吃 → 吃 ｜ 背包快滿或傍晚 → 回家把東西放進共享倉庫
 *   照交代的工作（澆水／採收／播種／釣魚／採集）｜ 沒交代：熟了先收 → 乾了先澆 → 照個性挑一件事 ｜ 休息
 * 路徑用 FarmSim.path（A*），跨地圖會自己走門。
 *
 * 語言模型只在「你跟他說話」時才呼叫（POST /api/ai/design，走外殼目前設定的模型），用來產生他的回話、理解你交代的事；
 * 日常工作全部是上面的規則，不會在背景自己花額度。沒有接上模型時用內建的回話，畫面會註明。
 * 對話一律是農場日常、朋友之間的閒聊，不寫戀愛或親密內容。
 * 居民只在你開著遊戲時活動（離線不會偷偷消耗你的東西）；每天最多自己播 12 顆種子、開 6 格新田。
 */
(function () {
  'use strict';
  var D = window.FarmData, S = window.FarmSim, G = D.G, RT = {};
  var WALK = 3.1;   // 每秒幾格
  var ORDERS = [{ id: 'auto', label: '自由活動' }, { id: 'water', label: '幫我澆水' }, { id: 'harvest', label: '幫我採收' }, { id: 'plant', label: '幫我播種' }, { id: 'fish', label: '去釣魚' }, { id: 'gather', label: '去採集砍柴' }, { id: 'rest', label: '休息一下' }];
  var ORDER_NAME = {}; ORDERS.forEach(function (o) { ORDER_NAME[o.id] = o.label; });
  function W() { return window.WOS || null; }
  function live() { var w = W(); return !!(w && w.live && typeof w.api === 'function'); }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ───────── 角色庫 ─────────
  var BUILTIN = [
    { id: 'helper_sui', name: '阿穗', builtin: true, occupation: '農家幫手', persona: '勤快、話少、做事仔細，喜歡把田整理得整整齊齊。', catch: ['交給我。', '田的事我熟。'] },
    { id: 'helper_nagi', name: '小凪', builtin: true, occupation: '愛釣魚的鄰居', persona: '慢條斯理，喜歡水邊，覺得等魚上鉤是最好的休息。', catch: ['不急，魚會來的。', '今天水色不錯。'] }
  ];
  function lookFor(c) {
    var lk = D.defaultLook(hash('look' + c.id)), g = String(c.gender || '');
    if (/女|female|她/i.test(g)) { lk.hair = [1, 2, 3, 4, 7, 8, 9][hash(c.id) % 7]; lk.bottom = hash(c.id + 'b') % 3; }
    else if (/男|male|他/i.test(g)) { lk.hair = [0, 5, 6, 10, 11][hash(c.id) % 5]; lk.bottom = hash(c.id + 'b') % 2; }
    if (c.id === 'helper_sui') { lk.hat = 1; lk.top = 2; } if (c.id === 'helper_nagi') { lk.hat = 2; lk.top = 3; }
    return lk;
  }
  function snap(c) {
    var d = c.data || {}, sp = d.speech || {};
    var o = { id: String(c.id), name: String(c.name || '角色').slice(0, 12), builtin: !!c.builtin, occupation: String(c.occupation || d.occupation || '').slice(0, 40), persona: String(c.persona || d.persona || '').slice(0, 300),
      notes: String(c.notes || sp.notes || '').slice(0, 160), catch: (Array.isArray(c.catch) ? c.catch : Array.isArray(sp.catchphrases) ? sp.catchphrases : []).slice(0, 3).map(String), gender: String(c.gender || d.gender || '') };
    o.look = lookFor(o); return o;
  }
  function cast() {
    var get = live() ? Promise.resolve().then(function () { return W().api('/api/characters'); }).catch(function () { return null; }) : Promise.resolve(null);
    return get.then(function (arr) {
      if (arr && !Array.isArray(arr) && Array.isArray(arr.characters)) arr = arr.characters;
      var list = (Array.isArray(arr) ? arr : []).filter(function (c) { return c && c.id && c.name && c.kind !== 'npc'; }).slice(0, 60).map(snap);
      return list.concat(BUILTIN.map(snap));
    });
  }
  function mem(s, id) { s.ai = s.ai || {}; return s.ai[id] || (s.ai[id] = { char: { name: (s.actors[id] || {}).name || '' }, order: 'auto', said: [], day: { n: -1, seeds: 0, tills: 0 } }); }
  function remember(s, id, c) { var m = mem(s, id); m.char = { id: c.id, name: c.name, builtin: !!c.builtin, occupation: c.occupation, persona: c.persona, notes: c.notes, catch: c.catch, gender: c.gender }; m.pref = prefOf(c); }
  function prefOf(c) { var t = (c.persona || '') + (c.occupation || '') + (c.notes || ''); if (/釣|海|水|河|魚|靜|慢|悠/.test(t)) return 'fish'; if (/森|山|力|運動|冒險|戰|獵|木|探/.test(t)) return 'gather'; return ['farm', 'farm', 'fish', 'gather'][hash(c.id || c.name || '') % 4]; }
  function dismiss(s, id) {
    var a = s.actors[id]; if (!a || a.kind !== 'ai') return false; var chest = null, m = s.maps.house; Object.keys(m.o).forEach(function (k) { if (m.o[k].k === 'chest') chest = m.o[k]; });
    if (chest) a.inv.forEach(function (sl) { if (!sl || D.ITEMS[sl.id].kind === 'tool') return; var ex = null; chest.inv.forEach(function (b) { if (b.id === sl.id && (b.q || 0) === (sl.q || 0)) ex = b; }); if (ex) ex.n += sl.n; else if (chest.inv.length < 36) chest.inv.push(sl.q ? { id: sl.id, n: sl.n, q: sl.q } : { id: sl.id, n: sl.n }); });
    delete RT[id]; if (s.ai) delete s.ai[id]; return S.removeActor(s, id);
  }

  // ───────── 找目標 ─────────
  function tiles(m, test) { var out = []; Object.keys(m.soil).forEach(function (k) { if (test(m.soil[k])) out.push([k % m.w, Math.floor(k / m.w)]); }); return out; }
  function nearest(a, list) { var best = null, bd = 1e9; list.forEach(function (p) { var d = Math.abs(p[0] + 0.5 - a.x) + Math.abs(p[1] + 0.5 - a.y); if (d < bd) { bd = d; best = p; } }); return best; }
  function objs(m, test) { var out = []; Object.keys(m.o).forEach(function (k) { if (test(m.o[k])) out.push([k % m.w, Math.floor(k / m.w)]); }); return out; }
  function shore(s, mapKey, a) {
    var m = s.maps[mapKey], bl = S.blockOf(s, mapKey), c = [];
    for (var i = 0; i < m.g.length; i++) { var g = m.g[i]; if (g !== G.WATER && g !== G.SEA) continue; var x = i % m.w, y = Math.floor(i / m.w); [[0, 1], [1, 0], [0, -1], [-1, 0]].forEach(function (d) { var nx = x + d[0], ny = y + d[1]; if (nx < 1 || ny < 2 || nx >= m.w - 1 || ny >= m.h - 1) return; if (!bl[ny * m.w + nx] && !m.soil[ny * m.w + nx]) c.push([nx, ny, x, y]); }); }
    c.sort(function (p, q) { return (Math.abs(p[0] - a.x) + Math.abs(p[1] - a.y)) - (Math.abs(q[0] - a.x) + Math.abs(q[1] - a.y)); });
    return c.slice(0, 8);
  }
  function slotOf(a, test) { for (var i = 0; i < a.inv.length; i++) if (a.inv[i] && test(a.inv[i])) return i; return -1; }
  function holdItem(F, a, test) { var i = slotOf(a, test); if (i < 0) return false; if (i >= D.HOTBAR) { F.do({ t: 'swap', a: i, b: D.HOTBAR - 1 }, true, a.id); i = D.HOTBAR - 1; } if (a.slot !== i) F.do({ t: 'slot', i: i }, true, a.id); return true; }
  function cargo(a) { var n = 0; a.inv.forEach(function (sl) { if (sl && D.ITEMS[sl.id].kind !== 'tool' && D.ITEMS[sl.id].kind !== 'seed' && sl.id !== 'bait') n++; }); return n; }
  function freeSlots(a) { return a.inv.filter(function (x) { return !x; }).length; }

  // ───────── 計畫：一串步驟 ─────────
  /* 步驟：{ go:[map,x,y], adj } 走到（或走到旁邊）｜{ act:動作, hold:挑物品的函式, face:[x,y] } ｜ { wait:毫秒 } ｜ { fn } */
  var LINK = { 'farm>house': [[24, 7], [24, 6]], 'house>farm': [[6, 8], [6, 9]], 'farm>village': [[54, 18], [55, 18]], 'village>farm': [[1, 14], [0, 14]] };
  function route(from, to) { if (from === to) return []; if (from === 'house') return ['house>farm'].concat(to === 'village' ? ['farm>village'] : []); if (from === 'village') return ['village>farm'].concat(to === 'house' ? ['farm>house'] : []); return [from + '>' + to]; }
  function plan(s, a, F) {
    var m = mem(s, a.id), farm = s.maps.farm, min = s.min, raining = S.wet(s.weather), steps = [], label = '';
    if (m.day.n !== s.day) m.day = { n: s.day, seeds: 0, tills: 0 };
    function goAct(map, x, y, act, hold, wait) { steps.push({ go: [map, x, y], adj: true }); steps.push({ act: act, hold: hold, face: [x, y], wait: wait || 420 }); }
    // 1 睡覺
    if (min >= 1290 || a.energy < 6) { steps.push({ go: ['house', 8 - (hash(a.id) % 3), 5 + (hash(a.id) % 2)] }); steps.push({ act: { t: 'sleep' }, wait: 600 }); return { steps: steps, label: '回家睡覺' }; }
    if (min < 400) return { steps: [{ wait: 1500 }], label: '剛起床' };
    // 2 吃
    if (a.energy < 30) { var fi = slotOf(a, function (sl) { return D.ITEMS[sl.id].eat > 0 && (D.ITEMS[sl.id].kind === 'food' || D.ITEMS[sl.id].kind === 'forage'); }); if (fi >= 0) return { steps: [{ act: { t: 'eat', i: fi }, wait: 800 }], label: '吃點東西' }; if (a.energy < 12) return { steps: [{ go: ['house', 7, 6] }, { wait: 4000 }], label: '累了，回家休息' }; }
    // 3 放東西
    if (cargo(a) >= 9 || freeSlots(a) < 3 || (min >= 1140 && cargo(a) > 0)) {
      var ck = null, hm = s.maps.house; Object.keys(hm.o).forEach(function (k) { if (hm.o[k].k === 'chest') ck = +k; });
      if (ck != null && S.can(s, a.id, 'chest')) { steps.push({ go: ['house', ck % hm.w, Math.floor(ck / hm.w)], adj: true }); steps.push({ fn: function () { for (var i = a.inv.length - 1; i >= 0; i--) { var sl = a.inv[i]; if (sl && D.ITEMS[sl.id].kind !== 'tool' && D.ITEMS[sl.id].kind !== 'seed' && sl.id !== 'bait') F.do({ t: 'chest', map: 'house', key: ck, op: 'put', i: i, n: sl.n }, true, a.id); } }, wait: 900 }); return { steps: steps, label: '把收穫放進共享倉庫' }; }
    }
    var order = m.order || 'auto', job = order;
    if (order === 'rest') return { steps: [{ go: ['farm', 26 + hash(a.id) % 4, 9] }, { wait: 6000 }], label: '在家門口休息' };
    var ripe = tiles(farm, function (so) { return so.c && !so.c.dead && so.c.st === 4; }), dry = raining ? [] : tiles(farm, function (so) { return so.c && !so.c.dead && so.c.st !== 4 && !so.w; });
    var seedI = slotOf(a, function (sl) { var it = D.ITEMS[sl.id]; return it.kind === 'seed' && D.CROPS[it.crop].seasons.indexOf(S.season(s)) >= 0; }), empty = tiles(farm, function (so) { return !so.c; });
    if (order === 'auto') {
      if (ripe.length && freeSlots(a) > 1) job = 'harvest'; else if (dry.length && a.energy > 15) job = 'water'; else if (seedI >= 0 && empty.length && m.day.seeds < 12) job = 'plant';
      else { var slot = Math.floor(min / 120) + hash(a.id + s.day) % 3; job = [m.pref || 'farm', 'gather', 'fish', 'rest'][slot % 4]; if (job === 'farm') job = 'gather'; }
    }
    if (job === 'harvest') { var t = nearest(a, ripe); if (!t) return idle(a, order === 'harvest' ? '沒有可以採收的，等一下再看' : ''); goAct('farm', t[0], t[1], { t: 'interact', x: t[0], y: t[1] }); return { steps: steps, label: '正在採收' }; }
    if (job === 'water') {
      if (raining) return idle(a, '下雨了，不用澆水');
      var d = nearest(a, dry); if (!d) return idle(a, order === 'water' ? '田都澆過了' : '');
      if (a.water <= 0) { var well = objs(farm, function (o) { return o.k === 'well'; })[0]; if (well) { goAct('farm', well[0], well[1], { t: 'use', x: well[0], y: well[1] }, function (sl) { return sl.id === 'can'; }); return { steps: steps, label: '去井邊裝水' }; } }
      goAct('farm', d[0], d[1], { t: 'use', x: d[0], y: d[1] }, function (sl) { return sl.id === 'can'; }); return { steps: steps, label: '正在澆水' };
    }
    if (job === 'plant') {
      if (seedI < 0) return idle(a, order === 'plant' ? '我身上沒有這一季的種子，放幾包到我這裡或倉庫吧' : '');
      if (m.day.seeds >= 12) return idle(a, '今天播得差不多了');
      var e = nearest(a, empty);
      if (!e) { if (m.day.tills >= 6) return idle(a, '沒有空的田了'); var spot = tillSpot(s); if (!spot) return idle(a, '沒有空的田了'); goAct('farm', spot[0], spot[1], { t: 'use', x: spot[0], y: spot[1] }, function (sl) { return sl.id === 'hoe'; }); steps.push({ fn: function () { m.day.tills++; } }); return { steps: steps, label: '正在翻土' }; }
      var sid = a.inv[seedI].id; goAct('farm', e[0], e[1], { t: 'use', x: e[0], y: e[1] }, function (sl) { return sl.id === sid; }); steps.push({ fn: function () { m.day.seeds++; } }); return { steps: steps, label: '正在播種' };
    }
    if (job === 'fish') {
      if (a.energy < 10 || freeSlots(a) < 2) return idle(a, '');
      var spots = shore(s, 'farm', a), sp = spots[hash(a.id + s.day + Math.floor(min / 180)) % Math.max(1, Math.min(3, spots.length))]; if (!sp) return idle(a, '找不到能釣魚的水邊');
      steps.push({ go: ['farm', sp[0], sp[1]] }); steps.push({ fish: [sp[2], sp[3]] }); return { steps: steps, label: '正在水邊釣魚' };
    }
    if (job === 'gather') {
      var fg = nearest(a, objs(farm, function (o) { return o.k === 'forage'; })); if (fg && freeSlots(a) > 1) { goAct('farm', fg[0], fg[1], { t: 'interact', x: fg[0], y: fg[1] }); return { steps: steps, label: '正在採集' }; }
      var wd = nearest(a, objs(farm, function (o) { return o.k === 'weed'; })); if (wd) { goAct('farm', wd[0], wd[1], { t: 'use', x: wd[0], y: wd[1] }, function (sl) { return sl.id === 'scythe'; }, 320); return { steps: steps, label: '正在割雜草' }; }
      if (a.energy > 30) { var lg = nearest(a, objs(farm, function (o) { return (o.k === 'log' || o.k === 'stump' || (order === 'gather' && /^(tree|pine)$/.test(o.k))) && !o.fixed; })); if (lg) { goAct('farm', lg[0], lg[1], { t: 'use', x: lg[0], y: lg[1] }, function (sl) { return sl.id === 'axe'; }); return { steps: steps, label: '正在劈柴' }; }
        var rk = nearest(a, objs(farm, function (o) { return o.k === 'rock' && !o.fixed; })); if (rk) { goAct('farm', rk[0], rk[1], { t: 'use', x: rk[0], y: rk[1] }, function (sl) { return sl.id === 'pick'; }); return { steps: steps, label: '正在敲石頭' }; } }
      return idle(a, '');
    }
    return idle(a, '');
  }
  function idle(a, why) { var hx = 22 + hash(a.id + Math.floor(Date.now() / 20000)) % 8, hy = 9 + hash(a.id) % 3; return { steps: [{ go: ['farm', hx, hy] }, { wait: 3500 }], label: why || '在農場散步', why: why }; }
  function tillSpot(s) {   // 在已經有田的旁邊、門前那塊泥土地上找一格
    var m = s.maps.farm, best = null;
    for (var y = 10; y <= 16 && !best; y++) for (var x = 8; x <= 20 && !best; x++) { var i = y * m.w + x; if (m.g[i] === G.DIRT && !m.soil[i] && !S.objAt(s, 'farm', x, y)) best = [x, y]; }
    return best;
  }

  // ───────── 執行 ─────────
  function rt(id) { return RT[id] || (RT[id] = { steps: [], path: null, cool: 400 + Math.random() * 800, label: '', stuck: 0 }); }
  function update(s, dt, F) {
    s.order.forEach(function (id) {
      var a = s.actors[id]; if (a.kind !== 'ai') return; var r = rt(id);
      if (a.asleep) { r.label = '正在睡覺'; r.steps = []; r.path = null; return; }
      if (r.cool > 0) { r.cool -= dt; return; }
      if (r.path && r.path.length) return walk(s, a, r, dt, F);
      var st = r.steps[0];
      if (!st) { var p = plan(s, a, F); r.steps = p.steps; r.label = p.label; r.why = p.why || ''; r.cool = 120; return; }
      if (st.go) {
        var tm = st.go[0];
        if (a.map !== tm) { var hop = route(a.map, tm)[0], L = LINK[hop]; if (!L) { r.steps = []; return; } var at = Math.abs(a.x - (L[0][0] + 0.5)) < 0.3 && Math.abs(a.y - (L[0][1] + 0.5)) < 0.3; if (at) { var w = F.do({ t: 'warp', x: L[1][0], y: L[1][1] }, true, id); r.cool = 300; if (!w.ok) fail(r); return; } return setPath(s, a, r, L[0][0], L[0][1], false); }
        var done = st.adj ? (Math.abs(Math.floor(a.x) - st.go[1]) + Math.abs(Math.floor(a.y) - st.go[2]) === 1) : (Math.floor(a.x) === st.go[1] && Math.floor(a.y) === st.go[2]);
        if (done) { r.steps.shift(); return; }
        return setPath(s, a, r, st.go[1], st.go[2], !!st.adj);
      }
      r.steps.shift();
      if (st.wait && !st.act && !st.fn && !st.fish) { r.cool = st.wait; return; }
      if (st.fn) { st.fn(); r.cool = st.wait || 100; return; }
      if (st.fish) return fish(s, a, r, st.fish, F);
      if (st.act) {
        if (st.face) { var dx = st.face[0] + 0.5 - a.x, dy = st.face[1] + 0.5 - a.y; F.do({ t: 'face', dir: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 6) : (dy > 0 ? 0 : 4) }, true, id); }
        if (st.hold && !holdItem(F, a, st.hold)) { fail(r); return; }
        var res = F.do(st.act, true, id); r.cool = st.wait || 400; if (!res.ok) fail(r); else r.stuck = 0;
      }
    });
  }
  function fail(r) { r.steps = []; r.path = null; r.stuck++; r.cool = 500 + r.stuck * 400; }
  function setPath(s, a, r, x, y, adj) {
    var p = S.path(s, a.map, Math.floor(a.x), Math.floor(a.y), x, y, { adjacent: adj });
    if (!p) { fail(r); return; } if (!p.length) { a.x = Math.floor(a.x) + 0.5; a.y = Math.floor(a.y) + 0.5; if (!adj) r.steps[0] && r.steps[0].go && (Math.floor(a.x) === x && Math.floor(a.y) === y) && r.steps.shift(); return; }
    r.path = p;
  }
  function walk(s, a, r, dt, F) {
    var n = r.path[0], tx = n[0] + 0.5, ty = n[1] + 0.5, dx = tx - a.x, dy = ty - a.y, l = Math.hypot(dx, dy), stp = WALK * (a.energy <= 0 ? 0.6 : 1) * dt / 1000;
    if (!S.walkable(s, a.map, n[0], n[1])) { r.path = null; r.cool = 200; return; }   // 路上被放了東西：重想
    var dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 6) : (dy > 0 ? 0 : 4);
    if (l <= stp) { F.do({ t: 'move', x: tx, y: ty, dir: dir }, true, a.id); r.path.shift(); if (!r.path.length) r.path = null; }
    else F.do({ t: 'move', x: a.x + dx / l * stp, y: a.y + dy / l * stp, dir: dir }, true, a.id);
  }
  function fish(s, a, r, w, F) {
    var dx = w[0] + 0.5 - a.x, dy = w[1] + 0.5 - a.y; F.do({ t: 'face', dir: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 6) : (dy > 0 ? 0 : 4) }, true, a.id);
    if (!holdItem(F, a, function (sl) { return sl.id === 'rod'; })) return fail(r);
    var res = F.do({ t: 'cast', x: w[0], y: w[1] }, true, a.id); if (!res.ok) return fail(r);
    var bite = res.ev.filter(function (e) { return e.t === 'bite'; })[0], lv = D.levelOf(a.xp.fish || 0), p = Math.max(0.15, Math.min(0.92, 0.6 + 0.05 * lv - 0.04 * bite.diff));
    r.cool = bite.wait + 900 + bite.diff * 250;
    r.steps.unshift({ fn: function () { if (a.fishing) F.do({ t: 'reel', ok: S.rnd(s) < p, perfect: false }, true, a.id); }, wait: 700 });
  }
  function reset(s) { RT = {}; if (s && s.ai) Object.keys(s.ai).forEach(function (id) { if (!s.actors[id]) delete s.ai[id]; }); }
  function status(s, id) { var a = s.actors[id], r = RT[id], m = mem(s, id); if (!a) return ''; return (a.asleep ? '正在睡覺' : (r && r.label) || '正在想要做什麼') + '（' + ORDER_NAME[m.order || 'auto'] + '）'; }

  // ───────── 說話 ─────────
  function pick(arr, seed) { return arr[hash(String(seed)) % arr.length]; }
  function greet(s, id) { var m = mem(s, id), c = m.char, cl = S.clock(s), lines = (c.catch && c.catch.length ? c.catch : []).concat([cl.night ? '這麼晚還沒睡？' : cl.h < 10 ? '早安，今天' + cl.weatherName + '。' : '嗯？有事要交代嗎？']); return pick(lines, id + s.day + cl.h); }
  var CANNED = { auto: '好，那我自己看著辦。', water: '澆水是吧，我去。', harvest: '熟的我都幫你收起來。', plant: '有種子我就種下去。', fish: '好啊，我去水邊坐坐。', gather: '我去附近撿點東西、順便砍柴。', rest: '那我歇一會兒。' };
  function applyOrder(s, id, order) { if (!ORDER_NAME[order]) return false; mem(s, id).order = order; var r = RT[id]; if (r) { r.steps = []; r.path = null; r.cool = 300; } return true; }
  function context(s, id) {
    var a = s.actors[id], cl = S.clock(s), farm = s.maps.farm, ripe = 0, dry = 0, grow = 0; Object.keys(farm.soil).forEach(function (k) { var so = farm.soil[k]; if (so.c && !so.c.dead) { if (so.c.st === 4) ripe++; else { grow++; if (!so.w) dry++; } } });
    var bag = a.inv.filter(function (sl) { return sl && D.ITEMS[sl.id].kind !== 'tool'; }).map(function (sl) { return D.ITEMS[sl.id].name + '×' + sl.n; }).join('、') || '沒有東西';
    return '農場「' + s.farmName + '」，第 ' + cl.year + ' 年' + cl.seasonName + '季 ' + cl.dom + ' 日 ' + cl.text + '，天氣' + cl.weatherName + '。田裡：成熟 ' + ripe + ' 格、生長中 ' + grow + ' 格（其中 ' + dry + ' 格還沒澆水）。你的體力 ' + Math.round(a.energy) + '/100，背包：' + bag + '。你現在' + status(s, id) + '。';
  }
  function talk(s, id, text, order) {
    var m = mem(s, id), c = m.char, a = s.actors[id];
    if (order) { applyOrder(s, id, order); return Promise.resolve({ text: CANNED[order] }); }
    if (!live()) return Promise.resolve({ text: pick(['嗯。', '我知道了。', '田裡的事交給我。'], text), note: '（沒有接上語言模型，這是內建的回話；用上面的按鈕可以交代工作）' });
    var sys = '你在一個像素農場遊戲裡扮演「' + c.name + '」，是住在這座農場的居民，正在和農場主人「' + s.actors[s.order[0]].name + '」面對面說話。\n' +
      (c.occupation ? '身分：' + c.occupation + '\n' : '') + (c.persona ? '個性：' + c.persona + '\n' : '') + (c.notes ? '說話方式：' + c.notes + '\n' : '') + (c.catch && c.catch.length ? '口頭禪：' + c.catch.join('／') + '\n' : '') +
      '只聊農場日常與朋友之間的閒聊：作物、天氣、釣魚、吃的、今天做了什麼。不寫戀愛、曖昧或親密內容。不要說自己是 AI，不要描述你沒有真的做過的事（你做過什麼只以下面的狀態為準）。\n' +
      '狀態：' + context(s, id) + '\n' +
      '你能接的工作只有這幾種（order 的值）：auto 自由活動、water 澆水、harvest 採收、plant 播種、fish 釣魚、gather 採集砍柴、rest 休息。對方如果在交代工作，就把 order 設成最接近的那一種；只是聊天就設成 keep。\n' +
      '只輸出一個 JSON：{"say":"你說的話，繁體中文，40 字以內，符合個性","order":"keep"}';
    var hist = m.said.slice(-4).map(function (x) { return x; }).join('\n'), prompt = (hist ? '之前的對話：\n' + hist + '\n\n' : '') + '對方說：' + String(text).slice(0, 200);
    var late = new Promise(function (res) { setTimeout(function () { res(null); }, 20000); });
    return Promise.race([Promise.resolve().then(function () { return W().api('/api/ai/design', { body: { system: sys.slice(0, 7800), prompt: prompt.slice(0, 3800), maxTokens: 300 } }); }).catch(function (e) { try { console.warn('[小小田園] 語言模型沒有回應：' + ((e && (e.code || e.message)) || '')); } catch (x) { /* 略過 */ } return null; }), late]).then(function (r) {
      var t = String((r && r.text) || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, ''), i = t.indexOf('{'), j = t.lastIndexOf('}'), o = null;
      if (i >= 0 && j > i) { try { o = JSON.parse(t.slice(i, j + 1)); } catch (e) { o = null; } }
      if (!o || typeof o.say !== 'string' || !o.say.trim()) return { text: pick(['嗯…讓我想想。', '我剛剛恍神了，你再說一次？'], text), note: '（語言模型這次沒有回應，這是內建的回話）' };
      var say = o.say.trim().slice(0, 120), note = '';
      if (o.order && o.order !== 'keep' && applyOrder(s, id, o.order)) note = '（' + c.name + ' 接下了：' + ORDER_NAME[o.order] + '）';
      m.said.push(s.actors[s.order[0]].name + '：' + String(text).slice(0, 80)); m.said.push(c.name + '：' + say); if (m.said.length > 12) m.said = m.said.slice(-12);
      return { text: say, note: note };
    });
  }

  window.FarmAI = { ORDERS: ORDERS, live: live, cast: cast, remember: remember, dismiss: dismiss, update: update, reset: reset, status: status, greet: greet, talk: talk, applyOrder: applyOrder, plan: plan, _rt: function () { return RT; } };
})();
