// 新霓市・地下灰線・迷霧事件簿（調查案件）（模組 id：mist）
// 怎麼跟新霓市溝通：見 docs/neon-city/modules.md；這個模組的說明：docs/neon-city/mist.md。
//   ・數值一律用 H.apply(fx, 'mist') 改（時間、行動力、線索、霓幣、聲望、收藏、旗標），失敗就把原因顯示給玩家、流程不前進。
//   ・進度只存在 H.ext('mist')（線索、謎題、推論、訪談、結局、零號記憶車站），開新人生會清空。
//   ・劇情、線索、謎底全部寫死在 os/neon/mist-data.js（第一次需要時才載入），不用 AI、離線也能玩。
//   ・跨模組旗標：結案設 flags['mist.gl00X'] = 結局代號；GL-001 結案另設 flags['hidden.zero_station'] = true。
// 檔案分三段：一、規則（純函式，資料測試直接呼叫，不碰畫面也不改數值）；二、畫面；三、模組註冊。
(function () {
  'use strict';
  var W = typeof window !== 'undefined' ? window : this;
  if (W.NeonMist) return;
  var HAS_DOC = typeof document !== 'undefined';
  var DATA_SRC = (function () {
    try { var s = HAS_DOC && document.currentScript && document.currentScript.src; if (s) return s.replace(/mist\.js(\?.*)?$/, 'mist-data.js'); } catch (e) {}
    return 'neon/mist-data.js';
  })();

  // 背包裡可以疊的東西（模組啟動就註冊，重新整理後名字才不會不見）
  var GOODS = { 'mist.soda': { n: '灰線汽水', cat: '飲料', p: 35, keep: 0, use: { en: 2, mood: 3, min: 3 }, desc: '零號記憶車站紀念品商店的汽水，瓶身印著停在 23:40 的鐘。' } };
  // 在灰線閒晃時偶爾冒出來的城市動態（不需要載入劇情資料）
  var LEGENDS = [
    '有人說，灰線舊車站的大鐘，每到 23:40 就會輕輕響一下。',
    '謎語咖啡館今天的謎語卡：「什麼東西越擦越亮，卻什麼也照不出來？」',
    '鏡像迷宮的工作人員說，閉館後偶爾還聽得到腳步聲——大概是風。',
    '灰線電台的夜班 DJ 又放了那首沒有名字的歌。',
    '午夜古董店新收了一批舊車票，梅姨說「每一張都去過某個地方」。',
    '無名書庫的地下室多了一張告示：「借閱舊地圖，請先登記。」'
  ];

  // ======================================================================
  // 一、規則（純函式）
  // ======================================================================
  var R = {};
  R.inWin = function (win, min) { if (!win) return true; var a = win[0], b = win[1]; return a <= b ? min >= a && min < b : min >= a || min < b; };
  R.hm = function (m) { m = ((Math.round(m) % 1440) + 1440) % 1440; return (m < 600 ? '0' : '') + Math.floor(m / 60) + ':' + (m % 60 < 10 ? '0' : '') + (m % 60); };
  R.fmtWin = function (win) { if (!win) return '任何時間'; return R.hm(win[0]) + '–' + (win[1] === 1440 ? '24:00' : R.hm(win[1])); };
  R.fmtT = function (t) { return t ? '第 ' + t[0] + ' 天 ' + R.hm(t[1]) : ''; };
  // 資料索引：代號 → 所屬案件、種類
  R.index = function (D) {
    if (D._ix) return D._ix;
    var ix = {};
    D.cases.forEach(function (c) {
      ix[c.id] = { t: 'case', c: c };
      c.clues.forEach(function (x) { ix[x.id] = { t: 'clue', c: c, o: x }; });
      c.puzzles.forEach(function (x) { ix[x.id] = { t: 'puz', c: c, o: x }; });
      c.links.forEach(function (x) { ix[x.id] = { t: 'link', c: c, o: x }; });
    });
    Object.defineProperty(D, '_ix', { value: ix, enumerable: false });
    return ix;
  };
  R.caseOf = function (D, cid) { var x = R.index(D)[cid]; return x && x.t === 'case' ? x.c : null; };
  R.get = function (D, id) { var x = R.index(D)[id]; return x ? x.o : null; };
  // 進度
  R.blank = function () { return { v: 1, c: {}, z: {}, r: {} }; };
  R.norm = function (P) {
    if (!P || typeof P !== 'object' || P.v !== 1) return R.blank();
    if (!P.c || typeof P.c !== 'object') P.c = {};
    if (!P.z || typeof P.z !== 'object') P.z = {};
    if (!P.r || typeof P.r !== 'object') P.r = {};
    Object.keys(P.c).forEach(function (k) { var p = P.c[k]; if (!p || typeof p !== 'object') { delete P.c[k]; return; } ['k', 'p', 'i', 'q', 'x', 'o', 'ps', 'h'].forEach(function (f) { if (!p[f] || typeof p[f] !== 'object') p[f] = {}; }); });
    return P;
  };
  R.cp = function (P, cid) { return P.c[cid] || null; };
  R.startCase = function (P, cid, t) { if (P.c[cid]) return false; P.c[cid] = { s: 1, t0: t, k: {}, p: {}, i: {}, q: {}, x: {}, o: {}, ps: {}, h: {} }; return true; };
  // 某個條件成立了沒：線索、謎題、推論代號；'start'、'end'；'t:人物.話題'；'x:旗標'
  R.has = function (D, P, cid, tok) {
    var p = P.c[cid];
    if (tok === 'start') return !!p;
    if (tok === 'end') return !!(p && p.s === 2);
    if (!p) return false;
    if (tok.indexOf('t:') === 0) return !!p.q[tok.slice(2)];
    if (tok.indexOf('x:') === 0) return !!p.x[tok.slice(2)];
    var ix = R.index(D)[tok]; if (!ix) return false;
    var q = P.c[ix.c.id]; if (!q) return false;
    return ix.t === 'clue' ? !!q.k[tok] : ix.t === 'puz' ? !!q.p[tok] : ix.t === 'link' ? !!q.i[tok] : ix.t === 'case' ? q.s === 2 : false;
  };
  R.needOk = function (D, P, cid, need) { return (need || []).every(function (t) { return R.has(D, P, cid, t); }); };
  R.unlocked = function (D, P, c) { if (!c.lock) return true; var n = 0; c.lock.of.forEach(function (id) { if (P.c[id] && P.c[id].s === 2) n++; }); return n >= c.lock.any; };
  // 案件狀態：lock 未解鎖／new 未開始／open 調查中／done 已完成
  R.state = function (D, P, cid) { var c = R.caseOf(D, cid), p = P.c[cid]; if (p && p.s === 2) return 'done'; if (p) return 'open'; return R.unlocked(D, P, c) ? 'new' : 'lock'; };
  R.STATE_N = { lock: '未解鎖', 'new': '未開始', open: '調查中', done: '已完成' };
  // 唯讀時間軸：每一格 { y, t, on }，on 表示已經拿到對應線索
  R.chron = function (P, c) { var p = P.c[c.id]; return (c.chron || []).map(function (e) { return { y: e.y, t: e.t, on: !!(p && p.k[e.need]) }; }); };
  R.clueCount = function (P, c) { var p = P.c[c.id]; return p ? c.clues.filter(function (x) { return p.k[x.id]; }).length : 0; };
  R.atOk = function (at, snap) { if (!at) return true; if (!snap || snap.virt) return false; return at.d === snap.dist && (at.l === -1 || at.l === snap.loc); };
  R.placeName = function (D, at, dists) {
    if (!at) return '任何地方';
    if (at.l === -1) return (D.anywhere && D.anywhere[at.d]) || '這一區任何地點';
    var nm = D.places[at.d + ':' + at.l];
    if (dists) { var d = dists.filter(function (x) { return x.k === at.d; })[0]; if (d && d.locs[at.l]) nm = d.locs[at.l].n; }
    return nm || '某個地方';
  };
  // 人物在不在這裡（回傳那一筆出沒資料）
  R.npcHere = function (npc, snap) { if (!snap || snap.virt) return null; for (var i = 0; i < npc.where.length; i++) { var w = npc.where[i]; if (w.d === snap.dist && w.l === snap.loc && R.inWin(w.win, snap.min)) return w; } return null; };
  // 這個案件裡已經知道這個人了嗎
  R.npcKnown = function (D, P, nid, cid) { var n = D.npcs[nid]; if (!n || !n.cases[cid]) return false; var c = R.caseOf(D, cid); if (!c || c.npcs.indexOf(nid) < 0) return false; return R.has(D, P, cid, n.cases[cid]); };
  R.topic = function (npc, key) { return (npc.topics && npc.topics[key]) || null; };
  // 這個地點現在能做的事（只算調查中的案件）。ok=false 代表地點對、時段不對（給玩家看要什麼時候來）
  R.leads = function (D, P, snap) {
    var out = [], seenNpc = {};
    if (!snap || snap.virt) return out;
    D.cases.forEach(function (c) {
      var p = P.c[c.id]; if (!p || p.s !== 1) return;
      c.clues.forEach(function (x) {
        if (x.how !== 'search' || p.k[x.id] || !R.needOk(D, P, c.id, x.need) || !R.atOk(x.at, snap)) return;
        var ok = R.inWin(x.win, snap.min);
        out.push({ t: 'clue', cid: c.id, id: x.id, s: x.s, n: x.act, ok: ok, why: ok ? '' : '這裡只有 ' + R.fmtWin(x.win) + ' 才找得到', min: x.min, ap: x.ap || 0, sub: c.code + ' · ' + x.min + ' 分' + (x.ap ? ' · 行動力 −' + x.ap : '') });
      });
      c.puzzles.forEach(function (z) {
        if (!z.at || p.p[z.id] || !R.needOk(D, P, c.id, z.need) || !R.atOk(z.at, snap)) return;
        var ok = R.inWin(z.win, snap.min);
        out.push({ t: 'puz', cid: c.id, id: z.id, s: z.s, n: '謎題：' + z.n, ok: ok, why: ok ? '' : '這裡只有 ' + R.fmtWin(z.win) + ' 才能做', min: z.min, ap: 0, sub: c.code + ' · 謎題' });
      });
      c.npcs.forEach(function (nid) {
        if (seenNpc[nid] || !R.npcKnown(D, P, nid, c.id)) return;
        var n = D.npcs[nid], w = R.npcHere(n, snap); if (!w) return;
        seenNpc[nid] = 1;
        out.push({ t: 'npc', cid: c.id, id: nid, s: '和' + n.call + '聊聊', n: '和' + n.n + '（' + n.role + '）聊聊', ok: true, why: '', min: 10, ap: 0, sub: n.n + w.doing });
      });
    });
    return out;
  };
  // 調查一條線索要付出的代價（關鍵證據另外加 1 條城市線索 clues）
  R.clueFx = function (x) { var fx = { min: x.min || 0 }; if (x.ap) fx.ap = x.ap; if (x.key) fx.clues = 1; return fx; };
  R.puzFx = function (D, z) { var fx = { min: z.min || 0 }, n = z.key ? 1 : 0, g = z.gives && R.get(D, z.gives); if (g && g.key) n++; if (n) fx.clues = Math.min(3, n); return fx; };
  R.talkFx = function (D, topic) { var fx = { min: 10 }, g = topic && topic.gives && R.get(D, topic.gives); if (g && g.key) fx.clues = 1; return fx; };
  R.linkFind = function (c, a, b) { for (var i = 0; i < c.links.length; i++) { var L = c.links[i]; if ((L.a === a && L.b === b) || (L.a === b && L.b === a)) return L; } return null; };
  R.ready = function (D, P, cid) { var c = R.caseOf(D, cid), miss = c.final.need.filter(function (t) { return !R.has(D, P, cid, t); }); return { ok: !miss.length, miss: miss }; };
  R.endFx = function (c, e) {
    var fx = {}; Object.keys(e.fx).forEach(function (k) { fx[k] = typeof e.fx[k] === 'object' ? JSON.parse(JSON.stringify(e.fx[k])) : e.fx[k]; });
    fx.items = [JSON.parse(JSON.stringify(e.item))];
    fx.flags = Object.assign({}, c.flags || {}); fx.flags['mist.' + c.id] = e.id;
    return fx;
  };
  R.zeroOpen = function (P, snap) { return !!((snap && snap.flags && snap.flags['hidden.zero_station'] === true) || (P.c.gl001 && P.c.gl001.s === 2)); };
  R.price = function (p) { var m = (W.NeonCatalog && W.NeonCatalog.MULT && W.NeonCatalog.MULT.green) || 0.65; return Math.max(1, Math.round(p * m)); };

  // —— 謎題：新舊地圖比對 ——
  R.mapHit = function (map, x, y, found) {
    var best = -1, bd = 1e9;
    map.diffs.forEach(function (d, i) { var dd = Math.hypot(d.x - x, d.y - y); if (dd <= d.r && dd < bd) { bd = dd; best = i; } });
    if (best >= 0 && found && found.indexOf(best) >= 0) return -2;
    return best;
  };
  // —— 謎題：訊號面板（開口 上1 右2 下4 左8，順時針轉）——
  R.rot = function (m, k) { var x = m; for (var i = 0; i < ((k % 4) + 4) % 4; i++) x = ((x << 1) | (x >> 3)) & 15; return x; };
  R.pipeMasks = function (g, cur) { return g.tiles.map(function (m, i) { return R.rot(m, cur[i]); }); };
  R.pipePort = function (g, r, c, dir) { return (g.inP[0] === r && g.inP[1] === c && g.inP[2] === dir) || (g.outP[0] === r && g.outP[1] === c && g.outP[2] === dir); };
  // 每一格的開口都要接到鄰格或入口／出口，不能有斷頭
  R.pipesOk = function (g, masks) {
    for (var i = 0; i < masks.length; i++) {
      var r = (i / g.w) | 0, c = i % g.w, m = masks[i];
      var nb = [[r - 1, c, 1, 4], [r, c + 1, 2, 8], [r + 1, c, 4, 1], [r, c - 1, 8, 2]];
      for (var j = 0; j < 4; j++) {
        var q = nb[j], open = !!(m & q[2]);
        if (q[0] < 0 || q[1] < 0 || q[0] >= g.h || q[1] >= g.w) { if (open !== R.pipePort(g, r, c, q[2])) return false; }
        else if (open !== !!(masks[q[0] * g.w + q[1]] & q[3])) return false;
      }
    }
    return true;
  };
  // 從入口沿著接好的線路走得到的格子（畫面用來亮燈）
  R.pipeLit = function (g, masks) {
    var lit = {}, st = [g.inP[0] * g.w + g.inP[1]];
    if (!(masks[st[0]] & g.inP[2])) return lit;
    while (st.length) {
      var i = st.pop(); if (lit[i]) continue; lit[i] = 1;
      var r = (i / g.w) | 0, c = i % g.w, m = masks[i];
      [[r - 1, c, 1, 4], [r, c + 1, 2, 8], [r + 1, c, 4, 1], [r, c - 1, 8, 2]].forEach(function (q) { if (q[0] < 0 || q[1] < 0 || q[0] >= g.h || q[1] >= g.w) return; var j = q[0] * g.w + q[1]; if ((m & q[2]) && (masks[j] & q[3]) && !lit[j]) st.push(j); });
    }
    return lit;
  };
  R.pipesSolutions = function (g) {
    var n = g.w * g.h, opts = g.tiles.map(function (m) { var s = []; for (var k = 0; k < 4; k++) { var x = R.rot(m, k); if (s.indexOf(x) < 0) s.push(x); } return s; });
    var cur = [], out = [];
    function ok(i) {
      var r = (i / g.w) | 0, c = i % g.w, m = cur[i];
      if (r === 0 ? !!(m & 1) !== R.pipePort(g, r, c, 1) : !!(m & 1) !== !!(cur[i - g.w] & 4)) return false;
      if (c === 0 ? !!(m & 8) !== R.pipePort(g, r, c, 8) : !!(m & 8) !== !!(cur[i - 1] & 2)) return false;
      if (r === g.h - 1 && !!(m & 4) !== R.pipePort(g, r, c, 4)) return false;
      if (c === g.w - 1 && !!(m & 2) !== R.pipePort(g, r, c, 2)) return false;
      return true;
    }
    (function go(i) { if (i === n) { out.push(cur.slice()); return; } for (var j = 0; j < opts[i].length; j++) { cur[i] = opts[i][j]; if (ok(i)) go(i + 1); } })(0);
    return out;
  };
  // —— 謎題：鏡子與光（0＝／、1＝＼；方向 0上 1右 2下 3左）——
  R.beam = function (g, st) {
    var r = g.src[0], c = g.src[1], d = g.src[2], path = [], seen = {};
    for (var n = 0; n < 200; n++) {
      if (r < 0 || c < 0 || r >= g.h || c >= g.w) return { hit: g.tgt[0] === r && g.tgt[1] === c, path: path, end: [r, c], d: d };
      var key = r + ',' + c + ',' + d; if (seen[key]) return { hit: false, path: path, loop: true };
      seen[key] = 1; path.push([r, c]);
      if (g.walls.some(function (w) { return w[0] === r && w[1] === c; })) return { hit: false, path: path, wall: [r, c] };
      for (var i = 0; i < g.mirrors.length; i++) if (g.mirrors[i][0] === r && g.mirrors[i][1] === c) { d = st[i] ? [3, 2, 1, 0][d] : [1, 0, 3, 2][d]; break; }
      r += [-1, 0, 1, 0][d]; c += [0, 1, 0, -1][d];
    }
    return { hit: false, path: path, loop: true };
  };
  R.beamSolutions = function (g) { var n = g.mirrors.length, out = []; for (var x = 0; x < (1 << n); x++) { var st = []; for (var i = 0; i < n; i++) st.push((x >> i) & 1); if (R.beam(g, st).hit) out.push(st); } return out; };
  // —— 謎題：時間軸排序（年份嚴格遞增才算對）——
  R.orderOk = function (z, ord) {
    if (!ord || ord.length !== z.events.length) return false;
    var seen = {}; for (var i = 0; i < ord.length; i++) { if (seen[ord[i]] || z.events[ord[i]] == null) return false; seen[ord[i]] = 1; }
    for (var j = 1; j < ord.length; j++) if (!(z.events[ord[j - 1]].y < z.events[ord[j]].y)) return false;
    return true;
  };
  R.orderRight = function (z, ord) { var sorted = z.events.map(function (e, i) { return i; }).sort(function (a, b) { return z.events[a].y - z.events[b].y; }); return ord.filter(function (e, i) { return sorted[i] === e; }).length; };
  // —— 謎題：旋律（每個音的唱名 → 樂譜上的詞）——
  R.melAnswer = function (z) { return z.mel.notes.map(function (n) { return n[0]; }); };
  R.melOk = function (z, seq) { var a = R.melAnswer(z); return !!seq && seq.length === a.length && seq.every(function (v, i) { return v === a[i]; }); };
  R.melText = function (z, seq) { return seq.map(function (i) { return z.mel.words[i]; }).join(''); };
  // —— 古董清潔與修復 ——
  R.dustDone = function (lv) { return !!lv && lv.every(function (v) { return v <= 0; }); };
  R.fragOk = function (f) { return !!f && f.every(function (v) { return v % 4 === 0; }); };

  // ======================================================================
  // 二、畫面
  // ======================================================================
  var M = { id: 'mist' }, H = null, D = W.NeonMistData || null, P = R.blank(), loading = null;
  var UI = function () { return W.NeonUI; };
  var openH = [];            // 這個模組開著的面板（進度變了就重畫）
  var audio = null, sndT = [];

  function save() { if (H) H.setExt('mist', P); }
  function reload() { P = R.norm(H ? H.ext('mist') : null); }
  function snap() { return H.snap(); }
  function stamp() { var s = snap(); return [s.day, s.min]; }
  function dists() { try { return H.dists(); } catch (e) { return null; } }
  function place(at) { return R.placeName(D, at, dists()); }
  function needData() { for (var k in P.c) if (P.c[k] && P.c[k].s === 1) return true; return false; }
  function load(cb) {
    if (D || (D = W.NeonMistData)) { R.index(D); if (cb) cb(true); return; }
    if (!HAS_DOC) { if (cb) cb(false); return; }
    if (loading) { if (cb) loading.push(cb); return; }
    loading = cb ? [cb] : [];
    var s = document.createElement('script'); s.src = DATA_SRC; s.async = true;
    var done = function (ok) { var q = loading || []; loading = null; D = W.NeonMistData || null; if (D) R.index(D); q.forEach(function (f) { try { f(!!D && ok); } catch (e) { console.warn('[迷霧事件簿]', e); } }); if (D && H) H.refresh(); };
    s.onload = function () { done(true); };
    s.onerror = function () { s.remove(); done(false); };
    document.head.appendChild(s);
  }

  var CSS = [
    '.mi-cs{display:block;width:100%;text-align:left;border:0;font:inherit;color:#F2F4FF;border-radius:20px;padding:14px;margin:8px 0;min-height:44px;cursor:pointer;background:linear-gradient(rgba(255,255,255,.05),rgba(255,255,255,0) 70px),rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(190,200,255,.13)}',
    '.mi-cs[disabled]{cursor:default;opacity:.62}.mi-cs:not([disabled]):active{transform:scale(.985)}',
    '.mi-cd{font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:10px;letter-spacing:.2em;color:#8F98BE}',
    '.mi-cn{font-size:17px;font-weight:900;line-height:24px;margin-top:2px;word-break:break-word}',
    '.mi-ch{font-size:12.5px;line-height:18px;color:#A9B3D8;margin-top:2px}',
    '.mi-ln{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px;font-size:12px;color:#A9B3D8}',
    '.mi-tag{display:inline-flex;align-items:center;height:22px;padding:0 9px;border-radius:11px;font-size:11.5px;font-weight:700;white-space:nowrap}',
    '.mi-tag.lock{color:#9AA1C2;background:rgba(127,136,174,.16)}.mi-tag.new{color:#C9CFEE;background:rgba(255,255,255,.08)}.mi-tag.open{color:#8FF6FF;background:rgba(65,232,255,.14)}.mi-tag.done{color:#FFB3EE;background:rgba(255,79,216,.16)}.mi-tag.key{color:#FFE38A;background:rgba(255,216,107,.14)}',
    '.mi-bar{flex:1;min-width:80px}',
    '.mi-h2{font-size:12px;letter-spacing:.16em;color:#8FF6FF;font-weight:700;margin:16px 2px 4px}',
    '.mi-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 8px}',
    '.mi-tab{min-height:44px;padding:0 13px;border-radius:22px;border:0;font:inherit;font-size:14px;color:#B7BEDA;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(200,210,255,.14);cursor:pointer}',
    '.mi-tab[aria-pressed="true"]{color:#fff;background:linear-gradient(110deg,rgba(255,79,216,.5),rgba(65,232,255,.38));box-shadow:inset 0 0 0 1px rgba(255,255,255,.34)}',
    '.mi-msg{border-radius:14px;padding:10px 12px;margin:8px 0;font-size:14px;line-height:22px;color:#DDE2FF;background:rgba(65,232,255,.08);box-shadow:inset 0 0 0 1px rgba(65,232,255,.18)}',
    '.mi-msg.bad{color:#FFD6D6;background:rgba(255,140,140,.1);box-shadow:inset 0 0 0 1px rgba(255,140,140,.28)}',
    '.mi-msg.good{color:#F6E8FF;background:rgba(155,107,255,.14);box-shadow:inset 0 0 0 1px rgba(255,79,216,.3)}',
    '.mi-say{border-radius:4px 16px 16px 16px;padding:10px 12px;margin:8px 0;font-size:14.5px;line-height:23px;color:#F2F4FF;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(190,200,255,.12)}',
    '.mi-clue{border-radius:16px;padding:12px;margin:8px 0;background:rgba(0,0,0,.26);box-shadow:inset 0 0 0 1px rgba(190,200,255,.12)}',
    '.mi-clue b{display:block;font-size:15px;line-height:22px}.mi-clue p{margin:6px 0 0;font-size:13.5px;line-height:21px;color:#DDE2FF}.mi-clue small{display:block;margin-top:6px;font-size:11.5px;color:#8F98BE}',
    '.mi-clue.unk b{color:#9AA3C6}',
    '.mi-svg{display:block;width:100%;height:auto;border-radius:16px;background:#0A0820;box-shadow:inset 0 0 0 1px rgba(190,200,255,.12);touch-action:manipulation;-webkit-user-select:none;user-select:none}',
    '.mi-cap{font-size:12px;color:#A9B3D8;margin:10px 2px 4px}',
    '.mi-btns{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.mi-btns>.nui-b{flex:1 1 140px}',
    '.mi-sel{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}',
    '.mi-pick{min-height:44px;min-width:44px;max-width:100%;padding:6px 12px;border-radius:14px;border:0;font:inherit;font-size:13.5px;line-height:18px;text-align:left;color:#C9CFEE;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(200,210,255,.14);cursor:pointer}',
    '.mi-pick[aria-pressed="true"]{color:#fff;background:linear-gradient(110deg,rgba(255,79,216,.45),rgba(65,232,255,.32));box-shadow:inset 0 0 0 1px rgba(255,255,255,.4)}',
    '.mi-pick[disabled]{opacity:.45;cursor:default}',
    '.mi-ord{display:flex;align-items:center;gap:8px;padding:6px 6px 6px 12px;margin:6px 0;border-radius:16px;background:rgba(0,0,0,.26);box-shadow:inset 0 0 0 1px rgba(190,200,255,.12)}',
    '.mi-ord .n{flex:none;width:22px;font-family:Orbitron,sans-serif;font-size:12px;color:#8FF6FF}.mi-ord .t{flex:1;min-width:0;font-size:14px;line-height:20px}',
    '.mi-ord.yr{padding:10px 12px;align-items:flex-start}.mi-ord.yr .n{width:auto;min-width:44px;max-width:38%;line-height:20px;overflow-wrap:anywhere}.mi-ord.off{opacity:.55}.mi-ord.off .t{color:#9AA3C6}',
    '.mi-ar{flex:none;width:44px;height:44px;border-radius:14px;border:0;font:inherit;font-size:16px;color:#E6E9FF;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(190,200,255,.18);cursor:pointer}.mi-ar[disabled]{opacity:.3;cursor:default}',
    '.mi-pipes{display:grid;gap:6px;margin:10px auto;position:relative}',
    '.mi-tile{width:100%;aspect-ratio:1;min-height:44px;border:0;padding:0;border-radius:12px;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px rgba(190,200,255,.16);cursor:pointer;position:relative}',
    '.mi-tile svg{width:100%;height:100%;display:block;transition:transform .18s ease}',
    '.mi-tile.fix{box-shadow:inset 0 0 0 2px rgba(255,216,107,.6)}',
    '.mi-port{display:flex;justify-content:space-between;font-size:12px;color:#A9B3D8;margin:4px 2px}',
    '.mi-slots{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0;min-height:44px}',
    '.mi-slot{min-width:54px;height:44px;padding:0 8px;border-radius:12px;display:inline-flex;align-items:center;justify-content:center;font-size:14px;color:#F2F4FF;background:rgba(0,0,0,.3);box-shadow:inset 0 0 0 1px rgba(190,200,255,.2)}',
    '.mi-slot.e{color:#5E668A}',
    '.mi-dust{display:grid;gap:0;position:absolute;inset:0;border-radius:16px;overflow:hidden;touch-action:none}',
    '.mi-dc{border:0;padding:0;margin:0;min-height:44px;cursor:pointer;background:rgba(120,108,92,.92);transition:opacity .2s}',
    '.mi-dc[data-v="1"]{background:rgba(120,108,92,.55)}.mi-dc[data-v="0"]{background:transparent;cursor:default}',
    '.mi-frag{display:grid;grid-template-columns:1fr 1fr;gap:4px;width:min(260px,100%);margin:10px auto}',
    '.mi-frag button{aspect-ratio:1;border:0;padding:0;border-radius:10px;background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(190,200,255,.16);cursor:pointer;min-height:44px}',
    '.mi-frag svg{width:100%;height:100%;display:block;transition:transform .18s}',
    '.mi-zgrid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0}',
    '.mi-zt{min-height:72px;border:0;border-radius:18px;padding:12px;text-align:left;font:inherit;color:#F2F4FF;cursor:pointer;background:linear-gradient(150deg,rgba(155,107,255,.16),rgba(65,232,255,.06));box-shadow:inset 0 0 0 1px rgba(190,200,255,.16)}',
    '.mi-zt b{display:block;font-size:15px}.mi-zt span{display:block;margin-top:4px;font-size:11.5px;color:#A9B3D8}',
    '.mi-steps{margin:6px 0;padding:0;list-style:none}.mi-steps li{display:flex;gap:10px;align-items:flex-start;padding:7px 4px;font-size:13.5px;line-height:20px;color:#9AA3C6;border-bottom:1px solid rgba(190,200,255,.06)}',
    '.mi-steps li i{flex:none;width:22px;height:22px;border-radius:11px;font-style:normal;font-size:11px;line-height:22px;text-align:center;background:rgba(255,255,255,.07);color:#8F98BE}',
    '.mi-steps li.on{color:#F2F4FF}.mi-steps li.on i{background:linear-gradient(110deg,#FF4FD8,#41E8FF);color:#0B0820;font-weight:900}',
    '.mi-p .nui-x{width:44px;height:44px;border-radius:22px;line-height:44px}',
    '@media (prefers-reduced-motion:reduce){.mi-tile svg,.mi-frag svg{transition:none}}'
  ].join('\n');
  function css() { if (!HAS_DOC || document.getElementById('nui-mist')) return; var s = document.createElement('style'); s.id = 'nui-mist'; s.textContent = CSS; document.head.appendChild(s); }
  function el(t, a, k) { return UI().el(t, a, k); }
  function msg(box, text, tone) { if (!box) return; box.innerHTML = ''; if (!text) return; box.appendChild(el('div', { class: 'mi-msg' + (tone ? ' ' + tone : ''), role: tone === 'bad' ? 'alert' : 'status', text: text })); }
  // 打開一層面板並登記（進度變了會呼叫 rr 重畫）
  // 這個模組開的面板都加上 mi-p（只在自己的面板裡把關閉鈕放大到 44px）
  function mark(h) { if (h && h.el && h.el.classList) h.el.classList.add('mi-p'); return h; }
  function uopen(o) { css(); return mark(UI().open(o)); }
  function panel(o, rr) {
    css();
    var userClose = o.onClose;
    o.onClose = function (why) { var i = openH.indexOf(h); if (i >= 0) openH.splice(i, 1); if (userClose) userClose(why); };
    var h = UI().open(o); h.rr = rr || null; openH.push(h);
    mark(h);
    if (rr) rr(h);
    return h;
  }
  function rerender(except) { openH.slice().forEach(function (h) { if (h !== except && h.rr && !h.closed) { try { var top = h.body.scrollTop; h.rr(h); h.body.scrollTop = top; } catch (e) { console.warn('[迷霧事件簿]', e); } } }); }
  // 套用變化：失敗就把原因寫在 box 裡、回傳 false（流程不前進）
  // 成功時回傳做完那一刻的時間 [第幾天, 第幾分鐘]（用套用前的時間加上花掉的分鐘，不依賴畫面更新的時機）
  function apply(fx, box) {
    var s0 = snap(), r = H.apply(fx, 'mist');
    if (!r.ok) { msg(box, r.err || '現在不能這麼做', 'bad'); return false; }
    return [s0.day, s0.min + (fx.min || 0)];
  }
  function changed(except) { save(); try { H.refresh(); } catch (e) {} rerender(except); }
  function ico(name) {
    var P0 = { case: 'M5 4h10l4 4v12H5zM14 4v5h5M8 13h8M8 16.5h5', pin: 'M12 21s-6-5.2-6-10a6 6 0 0 1 12 0c0 4.8-6 10-6 10zM12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', train: 'M6 4h12v11a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3zM6 10h12M9 21l1.5-3M15 21l-1.5-3M9 14h.01M15 14h.01' };
    return '<svg viewBox="0 0 24 24" fill="none" stroke="#8FF6FF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="' + (P0[name] || P0.case) + '"/></svg>';
  }

  // ---------- 迷霧事件簿首頁 ----------
  function openBook() {
    load(function (ok) {
      if (!ok) { failPanel(); return; }
      panel({ kick: 'GREYLINE / CASE ARCHIVE', title: '迷霧事件簿', sub: '' }, renderBook);
    });
  }
  function failPanel() {
    var h = uopen({ kick: 'GREYLINE / CASE ARCHIVE', title: '迷霧事件簿' });
    h.body.appendChild(UI().p('案件資料沒有載入成功，可能是網路不穩。'));
    h.body.appendChild(el('div', { class: 'mi-btns' }, [UI().btn('再試一次', function () { h.close(); openBook(); }, { primary: true })]));
  }
  function renderBook(h) {
    var s = snap(), U = UI(); h.clear();
    var open = D.cases.filter(function (c) { return R.state(D, P, c.id) === 'open'; }).length;
    h.setTitle('迷霧事件簿', '地下灰線・' + (open ? open + ' 件調查中' : '未解之謎'));
    // 這裡能做的事
    var L = R.leads(D, P, s), here = s.virt ? '' : s.locName;
    if (L.length || (s.dist === 'green' && s.loc === 0 && R.zeroOpen(P, s))) {
      h.body.appendChild(el('div', { class: 'mi-h2', text: '這裡（' + here + '）可以做的事' }));
      if (s.dist === 'green' && s.loc === 0 && R.zeroOpen(P, s)) h.body.appendChild(U.row({ title: '前往：零號記憶車站', sub: '灰線舊車站的地下・10 分', run: function () { openStation(); } }));
      L.forEach(function (x) { h.body.appendChild(U.row({ title: x.n, sub: x.ok ? x.sub : x.why, dis: !x.ok, why: x.why, run: function () { runLead(x); } })); });
    }
    h.body.appendChild(el('div', { class: 'mi-h2', text: '案件' }));
    D.cases.forEach(function (c) {
      var st = R.state(D, P, c.id), n = R.clueCount(P, c), tot = c.clues.length;
      var b = el('button', { class: 'mi-cs', type: 'button', 'aria-label': c.code + ' ' + c.n + '，' + R.STATE_N[st] }, [
        el('div', { class: 'mi-cd', text: c.code + ' · ' + c.type }),
        el('div', { class: 'mi-cn', text: st === 'lock' ? '？？？' : c.n }),
        el('div', { class: 'mi-ch', text: st === 'lock' ? '完成任兩件案件後解鎖' : c.hook }),
        el('div', { class: 'mi-ln' }, [el('span', { class: 'mi-tag ' + st, text: R.STATE_N[st] }), el('span', { text: '線索 ' + (st === 'lock' ? '?' : n) + '/' + tot }), el('div', { class: 'mi-bar' }, [U.bar(st === 'lock' ? 0 : (n / tot) * 100)])])
      ]);
      if (st === 'lock') b.disabled = true; else b.addEventListener('click', function () { openCase(c.id); });
      h.body.appendChild(b);
    });
    h.body.appendChild(U.note('線索只能實地調查取得：到對的地點、對的時間，調查會花時間，有些還要行動力。找到關鍵證據時，你在城市裡的「線索」也會增加。'));
  }
  function runLead(x) {
    if (x.t === 'clue') openSearch(x.cid, x.id);
    else if (x.t === 'puz') openPuzzle(x.cid, x.id);
    else if (x.t === 'npc') openTalk(x.id, x.cid);
  }

  // ---------- 調查一條線索 ----------
  function openSearch(cid, xid) {
    load(function (ok) {
      if (!ok) { failPanel(); return; }
      var c = R.caseOf(D, cid), x = R.get(D, xid), done = false, found = null;
      panel({ kick: 'INVESTIGATE · ' + c.code, title: x.act, sub: place(x.at) }, function (h) {
        var U = UI(); h.clear();
        if (found) { showFound(h, c, x, found); return; }
        var p = P.c[cid], s = snap();
        var card = U.card({ code: c.code + ' · 線索 ' + (c.clues.indexOf(x) + 1) + '/' + c.clues.length, title: x.act, state: place(x.at) + ' · ' + R.fmtWin(x.win), tone: 'ok', art: ico('pin'),
          desc: '調查要花 ' + x.min + ' 分鐘' + (x.ap ? '，還有 ' + x.ap + ' 點行動力' : '') + '。' });
        h.body.appendChild(card);
        var box = el('div'); h.body.appendChild(box);
        var why = !p || p.s !== 1 ? '這個案件現在沒有在調查' : p.k[xid] ? '這條線索已經找到了' : !R.needOk(D, P, cid, x.need) ? '還需要更多線索' : !R.atOk(x.at, s) ? '要到' + place(x.at) + '才能調查' : !R.inWin(x.win, s.min) ? '這裡只有 ' + R.fmtWin(x.win) + ' 才找得到' : '';
        if (why) msg(box, why, 'bad');
        h.body.appendChild(el('div', { class: 'mi-btns' }, [U.btn('開始調查', function (b) {
          if (done) return;
          var s2 = snap(), p2 = P.c[cid];
          if (!p2 || p2.k[xid] || !R.needOk(D, P, cid, x.need) || !R.atOk(x.at, s2) || !R.inWin(x.win, s2.min)) { msg(box, '現在沒辦法在這裡調查', 'bad'); b.disabled = false; return; }
          var t = apply(R.clueFx(x), box); if (!t) { b.disabled = false; return; }
          done = true; found = t; p2.k[xid] = found;
          H.log('【迷霧事件簿】' + x.log, 'sys');
          changed(h); h.rr(h);
        }, { primary: true, dis: !!why, why: why ? '不能調查' : '' })]));
      });
    });
  }
  function clueCard(c, x, t) {
    return el('div', { class: 'mi-clue' }, [el('b', { text: x.n }), x.key ? el('span', { class: 'mi-tag key', text: '關鍵證據', style: { marginTop: '4px' } }) : null, el('p', { text: x.txt }), t ? el('small', { text: '取得：' + R.fmtT(t) }) : null]);
  }
  function showFound(h, c, x, t) {
    var U = UI();
    if (x.find) h.body.appendChild(el('div', { class: 'mi-say', text: x.find }));
    h.body.appendChild(el('div', { class: 'mi-msg good', text: '找到線索：' + x.n + (x.key ? '（關鍵證據，城市線索 +1）' : '') }));
    h.body.appendChild(clueCard(c, x, t));
    h.body.appendChild(el('div', { class: 'mi-btns' }, [U.btn('打開案件', function () { h.close(); openCase(c.id, 'clue'); }), U.btn('好', function () { h.close(); }, { primary: true })]));
  }

  // ---------- 案件 ----------
  var TABS = [['log', '日誌'], ['clue', '線索'], ['npc', '訪談'], ['tl', '時間軸'], ['board', '關聯板'], ['puz', '謎題'], ['end', '結局']];
  function openCase(cid, tab) {
    load(function (ok) {
      if (!ok) { failPanel(); return; }
      var c = R.caseOf(D, cid), cur = tab || (P.c[cid] ? 'log' : 'log'), sel = [];
      panel({ kick: 'CASE ' + c.code + ' · ' + c.type, title: c.n, back: true, closeLabel: '回到上一頁' }, function (h) {
        var U = UI(), st = R.state(D, P, cid); h.clear();
        h.setTitle(c.n, R.STATE_N[st] + ' · 線索 ' + R.clueCount(P, c) + '/' + c.clues.length);
        if (st === 'lock') { h.body.appendChild(U.p('完成任兩件案件後才會解鎖。')); return; }
        if (st === 'new') {
          c.intro.forEach(function (t) { h.body.appendChild(U.p(t)); });
          if (c.archive) h.body.appendChild(U.note(c.archive));
          var box = el('div'); h.body.appendChild(box);
          h.body.appendChild(el('div', { class: 'mi-btns' }, [U.btn('開始調查', function () {
            if (!R.startCase(P, cid, stamp())) return;
            H.log('【迷霧事件簿】開始調查 ' + c.code + '〈' + c.n + '〉。', 'sys');
            changed();
          }, { primary: true })]));
          return;
        }
        var tabs = el('div', { class: 'mi-tabs', role: 'tablist' });
        TABS.forEach(function (t) {
          var b = el('button', { class: 'mi-tab', type: 'button', role: 'tab', 'aria-pressed': String(cur === t[0]), text: t[1] });
          b.addEventListener('click', function () { cur = t[0]; h.rr(h); });
          tabs.appendChild(b);
        });
        h.body.appendChild(tabs);
        var body = el('div'); h.body.appendChild(body);
        ({ log: tabLog, clue: tabClue, npc: tabNpc, tl: tabTl, board: tabBoard, puz: tabPuz, end: tabEnd })[cur](body, c, h, sel, function (t) { cur = t; h.rr(h); h.body.scrollTop = 0; });
      });
    });
  }
  function events(c) {
    var p = P.c[c.id], ev = [];
    if (!p) return ev;
    ev.push([p.t0, '開始調查 ' + c.code + '〈' + c.n + '〉。']);
    c.clues.forEach(function (x) { if (p.k[x.id]) ev.push([p.k[x.id], x.log]); });
    c.puzzles.forEach(function (z) { if (p.p[z.id]) ev.push([p.p[z.id], z.log]); });
    c.links.forEach(function (L) { if (p.i[L.id]) ev.push([p.i[L.id], '推論：' + L.n]); });
    if (p.s === 2) { var e = c.endings.filter(function (x) { return x.id === p.e; })[0]; if (e) ev.push([p.te, '結案：' + e.n + '。']); }
    ev.sort(function (a, b) { return a[0][0] - b[0][0] || a[0][1] - b[0][1]; });
    return ev;
  }
  function tabLog(box, c) {
    var U = UI(), p = P.c[c.id];
    box.appendChild(el('div', { class: 'mi-h2', text: '案件背景' }));
    c.intro.forEach(function (t) { box.appendChild(U.p(t)); });
    if (c.archive) box.appendChild(U.note(c.archive));
    if (c.steps) {
      box.appendChild(el('div', { class: 'mi-h2', text: 'GL-002 調查流程（' + c.steps.filter(function (x) { return x.done.every(function (t) { return R.has(D, P, c.id, t); }); }).length + '/10）' }));
      var ul = el('ol', { class: 'mi-steps' });
      c.steps.forEach(function (x, i) { var on = x.done.every(function (t) { return R.has(D, P, c.id, t); }); ul.appendChild(el('li', { class: on ? 'on' : '' }, [el('i', { text: on ? '✓' : String(i + 1) }), el('span', { text: (i < 9 ? '0' : '') + (i + 1) + ' ' + x.n })])); });
      box.appendChild(ul);
    }
    box.appendChild(el('div', { class: 'mi-h2', text: '事件日誌' }));
    events(c).forEach(function (e) { box.appendChild(el('div', { class: 'mi-clue' }, [el('small', { text: R.fmtT(e[0]), style: { marginTop: 0 } }), el('p', { text: e[1] })])); });
    if (p && p.s === 2) box.appendChild(el('div', { class: 'mi-msg good', text: '真相：' + c.final.truth }));
  }
  function clueHint(c, x) {
    var p = P.c[c.id];
    if (x.how === 'search') return R.needOk(D, P, c.id, x.need) ? '到「' + place(x.at) + '」調查（' + R.fmtWin(x.win) + '）' : '還需要更多線索';
    if (x.how === 'puzzle') { var z = R.get(D, x.puzzle); return R.needOk(D, P, c.id, z.need) ? '解開謎題「' + z.n + '」' + (z.at ? '（' + place(z.at) + '）' : '') : '還需要更多線索'; }
    if (x.how === 'talk') { var n = D.npcs[x.npc]; return R.npcKnown(D, P, x.npc, c.id) ? '也許' + n.call + '知道些什麼——把線索拿給他看看' : '有人知道更多，但你還不知道是誰'; }
    return '';
  }
  function tabClue(box, c) {
    var p = P.c[c.id];
    box.appendChild(el('div', { class: 'mi-h2', text: '線索收藏 ' + R.clueCount(P, c) + '/' + c.clues.length }));
    c.clues.forEach(function (x, i) {
      if (p.k[x.id]) box.appendChild(clueCard(c, x, p.k[x.id]));
      else box.appendChild(el('div', { class: 'mi-clue unk' }, [el('b', { text: (i + 1) + '. ？？？' }), el('small', { text: p.s === 2 ? '沒有找到' : clueHint(c, x) })]));
    });
  }
  function tabNpc(box, c) {
    var U = UI(), s = snap(), any = false;
    box.appendChild(el('div', { class: 'mi-h2', text: 'NPC 訪談' }));
    c.npcs.forEach(function (nid) {
      if (!R.npcKnown(D, P, nid, c.id)) return; any = true;
      var n = D.npcs[nid], w = R.npcHere(n, s);
      var where = n.where.map(function (x) { return R.fmtWin(x.win) + ' ' + place({ d: x.d, l: x.l }); }).join('；');
      box.appendChild(U.card({ code: n.role, title: n.n, state: w ? '在這裡・' + w.doing : '不在這裡', tone: w ? 'ok' : 'off', art: ico('pin'), desc: n.look + '　通常出現：' + where + '。',
        actions: [{ n: w ? '上前搭話' : '不在這裡', sub: w ? '每問一個問題 10 分鐘' : '照上面的時間地點去找他', dis: !w || P.c[c.id].s !== 1, why: P.c[c.id].s !== 1 ? '案件已結束' : '不在這裡', run: function () { openTalk(nid, c.id); } }] }));
    });
    if (!any) box.appendChild(UI().note('你還不知道該找誰問。先找找線索吧。'));
  }
  function tabTl(box, c, h) {
    var U = UI(), p = P.c[c.id];
    // 沒有排序謎題的案件：資料裡寫死的唯讀時間軸，拿到對應線索的那一格才會亮
    if (c.chron) {
      var rows = R.chron(P, c), lit = rows.filter(function (e) { return e.on; }).length;
      box.appendChild(el('div', { class: 'mi-h2', text: c.code + ' 的時間軸　' + lit + '/' + rows.length }));
      box.appendChild(U.note(lit < rows.length ? '找到更多線索，空白的格子就會補上。' : '這件事的來龍去脈，已經全部對上了。'));
      rows.forEach(function (e) {
        box.appendChild(el('div', { class: 'mi-ord yr' + (e.on ? '' : ' off') }, [el('span', { class: 'n', text: e.on ? e.y : '？' }), el('span', { class: 't', text: e.on ? e.t : '（還不知道這段發生了什麼）' })]));
      });
    }
    c.puzzles.filter(function (z) { return z.kind === 'order'; }).forEach(function (z) {
      box.appendChild(el('div', { class: 'mi-h2', text: z.n }));
      if (p.p[z.id]) {
        var ord = z.events.map(function (e, i) { return i; }).sort(function (a, b) { return z.events[a].y - z.events[b].y; });
        box.appendChild(el('div', { class: 'mi-msg good', text: '時間軸已經還原（' + R.fmtT(p.p[z.id]) + '）。' }));
        ord.forEach(function (i) { box.appendChild(el('div', { class: 'mi-ord yr' }, [el('span', { class: 'n', text: String(z.events[i].y) }), el('span', { class: 't', text: z.events[i].t })])); });
        return;
      }
      if (!R.needOk(D, P, c.id, z.need)) { box.appendChild(U.note('還需要更多線索，才排得出時間軸。')); return; }
      orderUI(box, c, z, h);
    });
  }
  function tabBoard(box, c, h, sel) {
    var U = UI(), p = P.c[c.id], got = c.clues.filter(function (x) { return p.k[x.id]; });
    var core = c.links.filter(function (L) { return L.core; }), coreN = core.filter(function (L) { return p.i[L.id]; }).length;
    box.appendChild(el('div', { class: 'mi-h2', text: 'GREYLINE · CASE ' + c.code + '　進度 ' + got.length + '/' + c.clues.length }));
    box.appendChild(boardSvg(c));
    box.appendChild(U.note('選兩條線索連起來，看看能推出什麼。關鍵推論 ' + coreN + '/' + core.length + '，全部推論 ' + c.links.filter(function (L) { return p.i[L.id]; }).length + '/' + c.links.length + '。'));
    var out = el('div');
    if (p.s === 1) {
      var wrap = el('div', { class: 'mi-sel', role: 'group', 'aria-label': '選兩條線索' });
      got.forEach(function (x) {
        var b = el('button', { class: 'mi-pick', type: 'button', 'aria-pressed': String(sel.indexOf(x.id) >= 0), text: (c.clues.indexOf(x) + 1) + '. ' + x.n });
        b.addEventListener('click', function () { var i = sel.indexOf(x.id); if (i >= 0) sel.splice(i, 1); else { sel.push(x.id); if (sel.length > 2) sel.shift(); } h.rr(h); });
        wrap.appendChild(b);
      });
      box.appendChild(wrap);
      box.appendChild(el('div', { class: 'mi-btns' }, [U.btn(sel.length === 2 ? '把這兩條連起來（10 分）' : '先選兩條線索', function (b) {
        if (sel.length !== 2) return;
        var L = R.linkFind(c, sel[0], sel[1]);
        if (L && p.i[L.id]) { msg(out, '「' + L.n + '」已經在板上了。'); b.disabled = false; return; }
        var t = apply({ min: 10 }, out); if (!t) { b.disabled = false; return; }
        if (L) { p.i[L.id] = t; sel.length = 0; H.log('【迷霧事件簿】推論：' + L.n, 'sys'); changed(h); h.rr(h); msg(h.body.querySelector('[data-out]'), '推論成立：' + L.n + '——' + L.txt, 'good'); }
        else { var wr = D.wrong[(sel[0].charCodeAt(1) + sel[1].charCodeAt(1)) % D.wrong.length]; sel.length = 0; h.rr(h); msg(h.body.querySelector('[data-out]'), wr + '（花了 10 分鐘，沒有其他損失）'); }
      }, { primary: true, dis: sel.length !== 2 })]));
    }
    out.setAttribute('data-out', '1'); box.appendChild(out);
    box.appendChild(el('div', { class: 'mi-h2', text: '推論' }));
    var anyL = false;
    c.links.forEach(function (L) { if (!p.i[L.id]) return; anyL = true; box.appendChild(el('div', { class: 'mi-clue' }, [el('b', { text: L.n }), L.core ? el('span', { class: 'mi-tag key', text: '關鍵推論' }) : null, el('p', { text: L.txt }), el('small', { text: R.get(D, L.a).n + ' ＋ ' + R.get(D, L.b).n })])); });
    if (!anyL) box.appendChild(U.note('還沒有任何推論。'));
  }
  function boardSvg(c) {
    var p = P.c[c.id], n = c.clues.length, W0 = 320, H0 = 220, cx = 160, cy = 110, rx = 122, ry = 82, pos = [];
    var s = '<svg class="mi-svg" viewBox="0 0 ' + W0 + ' ' + H0 + '" role="img" aria-label="證據關聯板">';
    s += '<defs><radialGradient id="mib" cx="50%" cy="50%" r="60%"><stop offset="0" stop-color="#1B1240"/><stop offset="1" stop-color="#0A0820"/></radialGradient></defs><rect width="320" height="220" fill="url(#mib)"/>';
    for (var i = 0; i < n; i++) { var a = -Math.PI / 2 + i * 2 * Math.PI / n; pos.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
    c.links.forEach(function (L) { if (!p.i[L.id]) return; var A = pos[c.clues.map(function (x) { return x.id; }).indexOf(L.a)], B = pos[c.clues.map(function (x) { return x.id; }).indexOf(L.b)]; s += '<line x1="' + A[0].toFixed(1) + '" y1="' + A[1].toFixed(1) + '" x2="' + B[0].toFixed(1) + '" y2="' + B[1].toFixed(1) + '" stroke="' + (L.core ? '#FF4FD8' : '#41E8FF') + '" stroke-width="2.4" stroke-linecap="round" opacity=".9"/>'; });
    c.clues.forEach(function (x, i) { var q = pos[i], got = !!p.k[x.id]; s += '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="15" fill="' + (got ? '#2A1E5C' : '#141029') + '" stroke="' + (got ? (x.key ? '#FFD86B' : '#8FF6FF') : '#3A3560') + '" stroke-width="2"/><text x="' + q[0].toFixed(1) + '" y="' + (q[1] + 4.5).toFixed(1) + '" text-anchor="middle" font-size="13" font-weight="700" fill="' + (got ? '#F2F4FF' : '#5E668A') + '">' + (got ? i + 1 : '?') + '</text>'; });
    return el('div', { html: s + '</svg>' });
  }
  function tabPuz(box, c, h, sel, go) {
    var U = UI(), p = P.c[c.id], s = snap();
    box.appendChild(el('div', { class: 'mi-h2', text: '謎題' }));
    c.puzzles.forEach(function (z) {
      var solved = !!p.p[z.id], needOk = R.needOk(D, P, c.id, z.need), atOk = R.atOk(z.at, s), winOk = R.inWin(z.win, s.min);
      var where = z.at ? place(z.at) + (z.win ? '（' + R.fmtWin(z.win) + '）' : '') : '事件簿裡就能做';
      var why = solved ? '' : !needOk ? '還需要更多線索' : !atOk ? '要到' + place(z.at) : !winOk ? '只有 ' + R.fmtWin(z.win) + ' 能做' : p.s !== 1 ? '案件已結束' : '';
      box.appendChild(U.row({ title: z.n, sub: solved ? '已解開 · ' + R.fmtT(p.p[z.id]) : why || where, right: solved ? '✓' : null, dis: solved || !!why, run: function () { if (z.kind === 'order') go('tl'); else openPuzzle(c.id, z.id); } }));
    });
  }
  function tabEnd(box, c, h) {
    var U = UI(), p = P.c[c.id];
    if (p.s === 2) {
      var e = c.endings.filter(function (x) { return x.id === p.e; })[0];
      box.appendChild(el('div', { class: 'mi-h2', text: '結局：' + (e ? e.n : '') }));
      box.appendChild(el('div', { class: 'mi-msg good', text: c.final.truth }));
      if (e) { box.appendChild(U.p(e.txt)); box.appendChild(U.note('城市動態：' + e.feed)); if (P.r['n.' + c.id]) box.appendChild(U.note(e.news)); }
      box.appendChild(U.note('結案時間：' + R.fmtT(p.te)));
      return;
    }
    var rd = R.ready(D, P, c.id);
    box.appendChild(el('div', { class: 'mi-h2', text: '還原真相' }));
    if (!rd.ok) {
      var cl = c.clues.length - R.clueCount(P, c), pz = c.puzzles.filter(function (z) { return c.final.need.indexOf(z.id) >= 0 && !p.p[z.id]; }), core = c.links.filter(function (L) { return L.core && !p.i[L.id]; }).length, tk = rd.miss.filter(function (t) { return t.indexOf('t:') === 0; });
      box.appendChild(U.p('還不能下結論。還差：'));
      if (cl) box.appendChild(U.row({ title: '線索還有 ' + cl + ' 條沒找到', sub: '看看「線索」分頁的提示', right: R.clueCount(P, c) + '/' + c.clues.length, dis: true }));
      pz.forEach(function (z) { box.appendChild(U.row({ title: '謎題：' + z.n, sub: '還沒解開', right: '✗', dis: true })); });
      if (core) box.appendChild(U.row({ title: '關鍵推論還差 ' + core + ' 個', sub: '到「關聯板」把相關的線索連起來', right: '✗', dis: true }));
      tk.forEach(function (t) { var nid = t.slice(2).split('.')[0]; box.appendChild(U.row({ title: '還要跟' + (D.npcs[nid] ? D.npcs[nid].call : '某個人') + '好好談一次', sub: '把對的線索拿給對的人看', right: '✗', dis: true })); });
      return;
    }
    box.appendChild(el('div', { class: 'mi-msg good', text: c.final.truth }));
    box.appendChild(U.p('真相已經清楚了。接下來，你想怎麼處理這些資料？（選了就不能改）'));
    var out = el('div');
    c.endings.forEach(function (e) {
      var fx = e.fx, gain = [];
      if (fx.coin) gain.push('+' + fx.coin + ' 霓幣'); if (fx.rep && fx.rep.green) gain.push('灰線聲望 +' + fx.rep.green); if (fx.fans) gain.push('粉絲 +' + fx.fans); if (fx.mood) gain.push('心情 +' + fx.mood);
      if (fx.attr) Object.keys(fx.attr).forEach(function (k) { gain.push({ cha: '魅力', int: '智力', phy: '體能', eq: '情商', cre: '創意', fin: '財商', hp: '健康' }[k] + ' +' + fx.attr[k]); });
      gain.push('收藏：' + e.item.n);
      box.appendChild(U.card({ code: c.code + ' · 結局', title: e.n, art: ico('case'), desc: e.d + '　獎勵：' + gain.join('、'), actions: [{ n: '選擇這個結局', sub: '確認後結案', run: function () { confirmEnd(c, e, out); } }] }));
    });
    box.appendChild(out);
  }
  function confirmEnd(c, e, out) {
    mark(UI().choice({ kick: c.code + ' · 結案', title: e.n, text: e.d + '\n選了就不能改。確定嗎？', choices: [
      { n: '確定，就這麼做', run: function () { finish(c, e, out); } },
      { n: '再想想', run: function () {} }
    ] }));
  }
  function finish(c, e, out) {
    var p = P.c[c.id];
    if (!p || p.s !== 1 || P.r['end.' + c.id] || !R.ready(D, P, c.id).ok) return;
    var t = apply(R.endFx(c, e), out); if (!t) return;
    p.s = 2; p.e = e.id; p.te = t; P.r['end.' + c.id] = 1;
    H.feed('城市', e.feed, 'green');
    H.log('【迷霧事件簿】' + c.code + '〈' + c.n + '〉結案：' + e.n + '。', 'sys');
    changed();
    var h = uopen({ kick: c.code + ' · CASE CLOSED', title: e.n, sub: c.n });
    h.body.appendChild(UI().p(e.txt));
    if (c.id === 'gl001') h.body.appendChild(el('div', { class: 'mi-msg good', text: '解鎖隱藏地點：零號記憶車站（入口在灰線舊車站）。' }));
    var unl = D.cases.filter(function (x) { return x.lock && R.unlocked(D, P, x) && !P.c[x.id]; });
    unl.forEach(function (x) { h.body.appendChild(el('div', { class: 'mi-msg good', text: '新案件解鎖：' + x.code + '〈' + x.n + '〉' })); });
    h.body.appendChild(el('div', { class: 'mi-btns' }, [UI().btn('好', function () { h.close(); }, { primary: true })]));
  }

  // ---------- 時間軸排序 ----------
  function orderUI(box, c, z, h) {
    var U = UI(), p = P.c[c.id], ord = p.o[z.id] && p.o[z.id].length === z.events.length ? p.o[z.id] : z.start.slice();
    box.appendChild(U.note(z.intro));
    var list = el('div'); box.appendChild(list);
    var out = el('div');
    function draw() {
      list.innerHTML = '';
      ord.forEach(function (ei, i) {
        var up = el('button', { class: 'mi-ar', type: 'button', 'aria-label': '往上移：' + z.events[ei].t, text: '▲' }), dn = el('button', { class: 'mi-ar', type: 'button', 'aria-label': '往下移：' + z.events[ei].t, text: '▼' });
        if (i === 0) up.disabled = true; if (i === ord.length - 1) dn.disabled = true;
        up.addEventListener('click', function () { mv(i, -1); }); dn.addEventListener('click', function () { mv(i, 1); });
        list.appendChild(el('div', { class: 'mi-ord', 'data-ev': String(ei) }, [el('span', { class: 'n', text: String(i + 1) }), el('span', { class: 't', text: z.events[ei].t }), up, dn]));
      });
    }
    function mv(i, d) { var j = i + d; if (j < 0 || j >= ord.length) return; var t = ord[i]; ord[i] = ord[j]; ord[j] = t; p.o[z.id] = ord.slice(); save(); draw(); }
    draw();
    box.appendChild(el('div', { class: 'mi-btns' }, [hintBtn(c, z, out), U.btn('確認順序（' + z.min + ' 分）', function (b) {
      var ok = R.orderOk(z, ord), fx = ok ? R.puzFx(D, z) : { min: z.min };
      var t = apply(fx, out); if (!t) { b.disabled = false; return; }
      if (!ok) { msg(out, '順序還不對：有 ' + R.orderRight(z, ord) + ' 張放在對的位置。（花了 ' + z.min + ' 分鐘）', 'bad'); b.disabled = false; return; }
      p.p[z.id] = t; H.log('【迷霧事件簿】' + z.log, 'sys'); changed();
    }, { primary: true })]));
    out.setAttribute('data-out', '1'); box.appendChild(out);
  }
  function hintBtn(c, z, out) {
    var p = P.c[c.id];
    return UI().btn('提示', function (b) {
      var n = p.h[z.id] || 0, t = z.hints[Math.min(n, z.hints.length - 1)];
      p.h[z.id] = Math.min(z.hints.length, n + 1); save();
      msg(out, '提示 ' + Math.min(n + 1, z.hints.length) + '/' + z.hints.length + '：' + t);
      b.disabled = false;
    }, { once: false });
  }

  // ---------- 謎題（地點型） ----------
  function openPuzzle(cid, zid, o) {
    load(function (ok) {
      if (!ok) { failPanel(); return; }
      o = o || {};
      var c = R.caseOf(D, cid), z = R.get(D, zid), s = snap(), p = P.c[cid];
      if (!o.replay) {
        var why = !p || p.s !== 1 ? '這個案件現在沒有在調查' : p.p[zid] ? '這個謎題已經解開了' : !R.needOk(D, P, cid, z.need) ? '還需要更多線索' : !R.atOk(z.at, s) ? '要到' + place(z.at) + '才能做' : !R.inWin(z.win, s.min) ? '這裡只有 ' + R.fmtWin(z.win) + ' 能做' : '';
        if (why) { var h0 = uopen({ kick: 'PUZZLE · ' + c.code, title: z.n }); msg(h0.body, why, 'bad'); return; }
      }
      var kick = (o.replay ? 'REPLAY · ' : 'PUZZLE · ') + c.code;
      var h = panel({ kick: kick, title: z.n, sub: z.at ? place(z.at) : '', onClose: function () { stopSound(); if (o.onClose) o.onClose(); } });
      h.body.appendChild(UI().p(z.intro));
      var area = el('div'), out = el('div', { 'aria-live': 'polite' });
      h.body.appendChild(area);
      var solve = function (extra) {
        if (o.replay) { if (o.onSolved) o.onSolved(h, out); return; }
        var p2 = P.c[cid]; if (!p2 || p2.p[zid]) return;
        var fx = R.puzFx(D, z); if (extra) Object.keys(extra).forEach(function (k) { fx[k] = extra[k]; });
        var t = apply(fx, out); if (!t) return false;
        p2.p[zid] = t; if (z.gives) p2.k[z.gives] = t;
        H.log('【迷霧事件簿】' + z.log, 'sys');
        changed(h);
        h.clear(); h.setTitle(z.n, '已解開');
        if (z.result) h.body.appendChild(el('div', { class: 'mi-msg good', text: z.result }));
        if (z.gives) showFound(h, c, R.get(D, z.gives), t);
        else h.body.appendChild(el('div', { class: 'mi-btns' }, [UI().btn('回到案件', function () { h.close(); }, { primary: true })]));
        return true;
      };
      ({ mapdiff: puzMap, pipes: puzPipes, melody: puzMel, beam: puzBeam, clean: puzClean })[z.kind](h, area, out, c, z, solve, o);
      h.body.appendChild(out);
    });
  }
  function puzState(c, z, o) { if (o && o.replay) return {}; var p = P.c[c.id]; return p.ps; }

  // 新舊地圖比對
  function mapSvg(map, which, found, flash) {
    var m = map[which], S = {}, s = '<svg class="mi-svg" viewBox="0 0 ' + map.w + ' ' + map.h + '" role="img" aria-label="' + m.title + '" data-map="' + which + '">';
    m.st.forEach(function (x) { S[x[0]] = x; });
    s += '<rect width="' + map.w + '" height="' + map.h + '" fill="#0B0820"/>';
    for (var gx = 20; gx < map.w; gx += 20) s += '<line x1="' + gx + '" y1="0" x2="' + gx + '" y2="' + map.h + '" stroke="rgba(143,246,255,.05)"/>';
    s += '<text x="10" y="20" font-size="12" font-weight="700" fill="#C9CFEE">' + m.title + '</text>';
    m.lines.forEach(function (L) { for (var i = 1; i < L.st.length; i++) { var A = S[L.st[i - 1]], B = S[L.st[i]], dash = L.dash.indexOf(L.st[i - 1] + '-' + L.st[i]) >= 0; s += '<line x1="' + A[2] + '" y1="' + A[3] + '" x2="' + B[2] + '" y2="' + B[3] + '" stroke="' + L.c + '" stroke-width="4" stroke-linecap="round"' + (dash ? ' stroke-dasharray="6 6"' : '') + '/>'; } });
    m.st.forEach(function (x) { var below = x[3] < 168, lx = Math.min(map.w - 4, Math.max(4, x[2])); s += '<circle cx="' + x[2] + '" cy="' + x[3] + '" r="5.5" fill="#0B0820" stroke="#F2F4FF" stroke-width="2"/><text x="' + lx + '" y="' + (below ? x[3] + 18 : x[3] - 10) + '" text-anchor="' + (x[2] > map.w - 30 ? 'end' : x[2] < 30 ? 'start' : 'middle') + '" font-size="10" fill="#DDE2FF">' + x[1] + '</text>'; });
    found.forEach(function (i) { var d = map.diffs[i]; s += '<circle cx="' + d.x + '" cy="' + d.y + '" r="' + d.r + '" fill="rgba(255,79,216,.12)" stroke="#FF4FD8" stroke-width="2.5"/>'; });
    if (flash) s += '<circle cx="' + flash[0] + '" cy="' + flash[1] + '" r="' + (flash[2] || 14) + '" fill="none" stroke="' + (flash[3] || '#9AA3C6') + '" stroke-width="2" stroke-dasharray="4 4"/>';
    return s + '</svg>';
  }
  function puzMap(h, area, out, c, z, solve, o) {
    var U = UI(), map = z.map, ps = puzState(c, z, o), found = (ps[z.id] || []).slice(), flash = null, ft = 0;
    var cnt = el('div', { class: 'mi-cap' }), wrapA = el('div'), wrapB = el('div'), list = el('div');
    var fin = U.btn('完成比對（' + z.min + ' 分）', function (b) { if (found.length < map.need) { b.disabled = false; return; } if (solve() === false) b.disabled = false; }, { primary: true });
    function draw() {
      cnt.textContent = '找到 ' + found.length + '／' + map.diffs.length + ' 處（至少 ' + map.need + ' 處）';
      wrapA.innerHTML = mapSvg(map, 'old', found, flash); wrapB.innerHTML = mapSvg(map, 'now', found, flash);
      list.innerHTML = ''; found.forEach(function (i) { list.appendChild(el('div', { class: 'mi-ch', text: '✓ ' + map.diffs[i].n })); });
      fin.disabled = found.length < map.need;
      [wrapA, wrapB].forEach(function (w) { var sv = w.firstChild; sv.addEventListener('click', tap); });
    }
    function tap(ev) {
      var sv = ev.currentTarget, r = sv.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * map.w, y = (ev.clientY - r.top) / r.height * map.h;
      var i = R.mapHit(map, x, y, found);
      clearTimeout(ft);
      if (i >= 0) { found.push(i); ps[z.id] = found.slice(); if (!o.replay) save(); flash = null; msg(out, '找到了：' + map.diffs[i].n, 'good'); }
      else if (i === -2) { msg(out, '這一處已經圈起來了。'); }
      else { flash = [Math.round(x), Math.round(y), 12, '#9AA3C6']; msg(out, '這裡兩張圖看起來一樣。'); ft = setTimeout(function () { flash = null; draw(); }, 900); }
      draw();
    }
    area.appendChild(cnt); area.appendChild(el('div', { class: 'mi-cap', text: '舊圖：2031 年再版' })); area.appendChild(wrapA); area.appendChild(el('div', { class: 'mi-cap', text: '現在的路線圖' })); area.appendChild(wrapB); area.appendChild(list);
    area.appendChild(el('div', { class: 'mi-btns' }, [UI().btn('提示', function (b) {
      var left = map.diffs.map(function (d, i) { return i; }).filter(function (i) { return found.indexOf(i) < 0; });
      var p = P.c[c.id], n = (p && p.h[z.id]) || 0; if (p) { p.h[z.id] = n + 1; save(); }
      if (left.length) { var d = map.diffs[left[0]]; flash = [d.x, d.y, d.r + 4, '#FFD86B']; clearTimeout(ft); ft = setTimeout(function () { flash = null; draw(); }, 2200); }
      msg(out, '提示：' + z.hints[n % z.hints.length] + (left.length ? '（黃色虛線圈起來的附近，有一處不一樣）' : ''));
      draw(); b.disabled = false;
    }, { once: false }), fin]));
    draw();
  }
  // 訊號面板
  function pipeSvg(m, lit) {
    var col = lit ? '#41E8FF' : '#5E668A', s = '<svg viewBox="0 0 60 60" aria-hidden="true"><rect x="2" y="2" width="56" height="56" rx="10" fill="' + (lit ? 'rgba(65,232,255,.10)' : 'rgba(0,0,0,.25)') + '"/>';
    [[1, 'M30 30V2'], [2, 'M30 30H58'], [4, 'M30 30V58'], [8, 'M30 30H2']].forEach(function (q) { if (m & q[0]) s += '<path d="' + q[1] + '" stroke="' + col + '" stroke-width="9" stroke-linecap="round"/>'; });
    return s + '<circle cx="30" cy="30" r="7" fill="' + col + '"/></svg>';
  }
  function puzPipes(h, area, out, c, z, solve, o) {
    var U = UI(), g = z.grid, ps = puzState(c, z, o), cur = (ps[z.id] && ps[z.id].length === g.tiles.length ? ps[z.id] : g.start).slice(), fixed = {}, done = false;
    var p = P.c[c.id];
    area.appendChild(el('div', { class: 'mi-port' }, [el('span', { text: '◀ 入口：' + g.inN + '（左上）' }), el('span', { text: '出口：' + g.outN + '（右上）▶' })]));
    var grid = el('div', { class: 'mi-pipes', style: { gridTemplateColumns: 'repeat(' + g.w + ', 1fr)', maxWidth: (g.w * 74) + 'px' } });
    area.appendChild(grid);
    var lamp = el('div', { class: 'mi-cap', text: '' }); area.appendChild(lamp);
    var fin = U.btn('讀取面板紀錄（' + z.min + ' 分）', function (b) { if (!R.pipesOk(g, R.pipeMasks(g, cur))) { b.disabled = false; return; } if (solve() === false) b.disabled = false; }, { primary: true });
    function draw() {
      var masks = R.pipeMasks(g, cur), lit = R.pipeLit(g, masks), ok = R.pipesOk(g, masks);
      grid.innerHTML = '';
      g.tiles.forEach(function (m, i) {
        var b = el('button', { class: 'mi-tile' + (fixed[i] ? ' fix' : ''), type: 'button', 'data-i': String(i), 'data-r': String(cur[i] % 4), 'aria-label': '第 ' + ((i / g.w | 0) + 1) + ' 列第 ' + (i % g.w + 1) + ' 格' + (fixed[i] ? '（提示固定）' : '') });
        b.innerHTML = pipeSvg(m, ok || !!lit[i]); b.firstChild.style.transform = 'rotate(' + (cur[i] * 90) + 'deg)';
        if (fixed[i] || done) b.disabled = true;
        b.addEventListener('click', function () { if (fixed[i] || done) return; cur[i] = (cur[i] + 1) % 4; ps[z.id] = cur.slice(); if (!o.replay) save(); draw(); });
        grid.appendChild(b);
      });
      lamp.textContent = ok ? '● ' + g.outN + '的燈號亮了！' : '○ ' + g.outN + '的燈號還沒亮（已接通 ' + Object.keys(lit).length + '／' + g.tiles.length + ' 格）';
      lamp.style.color = ok ? '#8FF6FF' : '#A9B3D8';
      fin.disabled = !ok;
      if (ok && o.replay && !done) { done = true; solve(); }
    }
    var sol = null;
    area.appendChild(el('div', { class: 'mi-btns' }, [U.btn('提示', function (b) {
      var n = (p && !o.replay ? p.h[z.id] : fixed.n) || 0;
      if (!o.replay && p) { p.h[z.id] = n + 1; save(); } else fixed.n = n + 1;
      var t = z.hints[Math.min(n, z.hints.length - 1)];
      if (n >= z.hints.length - 1) {
        // 提示用完之後：每按一次，幫你把一格轉對並固定（最多 3 格）
        sol = sol || R.pipesSolutions(g)[0];
        var fx = Object.keys(fixed).filter(function (k) { return k !== 'n'; }).length;
        if (fx < 3) { for (var i = 0; i < g.tiles.length; i++) { if (fixed[i]) continue; if (R.rot(g.tiles[i], cur[i]) !== sol[i]) { for (var k = 0; k < 4; k++) if (R.rot(g.tiles[i], k) === sol[i]) { cur[i] = k; break; } fixed[i] = 1; ps[z.id] = cur.slice(); if (!o.replay) save(); t += '（黃框那一格已經幫你轉對了）'; break; } } }
      }
      msg(out, '提示：' + t); draw(); b.disabled = false;
    }, { once: false }), o.replay ? null : fin]));
    draw();
  }
  // 旋律（Web Audio 合成原創旋律；畫面也看得到每個音在哪一格）
  var FREQ = [261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88];
  function ctx() { if (audio && audio.state !== 'closed') return audio; var A = W.AudioContext || W.webkitAudioContext; if (!A) return null; try { audio = new A(); } catch (e) { audio = null; } return audio; }
  function tone(a, f, t0, dur, vol) {
    var o1 = a.createOscillator(), o2 = a.createOscillator(), g = a.createGain();
    o1.type = 'triangle'; o2.type = 'sine'; o1.frequency.value = f; o2.frequency.value = f * 2;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.22, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.25, dur));
    var g2 = a.createGain(); g2.gain.value = 0.25; o2.connect(g2); g2.connect(g); o1.connect(g); g.connect(a.destination);
    o1.start(t0); o2.start(t0); o1.stop(t0 + dur + 0.05); o2.stop(t0 + dur + 0.05);
  }
  function stopSound() { sndT.forEach(clearTimeout); sndT = []; if (audio) { try { audio.close(); } catch (e) {} audio = null; } }
  function chime() { stopSound(); var a = ctx(); if (!a) return false; var t = a.currentTime + 0.05; [659.25, 523.25, 392.0, 523.25].forEach(function (f, i) { tone(a, f, t + i * 0.42, 0.8, 0.18); }); return true; }
  function melSvg(z, hi) {
    var m = z.mel, beats = 0, x0 = 46, Wd = 320, Hd = 190, lane = 22, top = 16, tot = m.notes.reduce(function (s, n) { return s + n[1]; }, 0), k = (Wd - x0 - 10) / tot;
    var s = '<svg class="mi-svg" viewBox="0 0 ' + Wd + ' ' + Hd + '" role="img" aria-label="唱片旋律的音高圖：共 ' + m.notes.length + ' 個音">';
    s += '<rect width="' + Wd + '" height="' + Hd + '" fill="#0B0820"/>';
    for (var i = 6; i >= 0; i--) { var y = top + (6 - i) * lane; s += '<line x1="' + x0 + '" y1="' + (y + lane / 2) + '" x2="' + (Wd - 8) + '" y2="' + (y + lane / 2) + '" stroke="rgba(190,200,255,.12)"/><text x="8" y="' + (y + lane / 2 + 4) + '" font-size="11" fill="#A9B3D8">' + m.names[i] + '</text>'; }
    m.notes.forEach(function (n, j) { var x = x0 + beats * k, w = n[1] * k - 4, y = top + (6 - n[0]) * lane + 3; beats += n[1]; s += '<rect x="' + x.toFixed(1) + '" y="' + y + '" width="' + w.toFixed(1) + '" height="' + (lane - 6) + '" rx="6" fill="' + (hi === j ? '#FF4FD8' : '#41E8FF') + '" opacity="' + (hi === j ? 1 : 0.8) + '"/><text x="' + (x + 6).toFixed(1) + '" y="' + (y + lane - 10) + '" font-size="10" font-weight="700" fill="#0B0820">' + (j + 1) + '</text>'; });
    return s + '</svg>';
  }
  function puzMel(h, area, out, c, z, solve, o) {
    var U = UI(), m = z.mel, p = P.c[c.id], seq = [], hi = -1;
    if (p && !p.x.heard) { p.x.heard = 1; changed(h); }   // 十步流程的「聆聽唱片」：唱片放上轉盤就算
    var vis = el('div'), slots = el('div', { class: 'mi-slots', 'aria-label': '你的答案' }), bank = el('div', { class: 'mi-sel' });
    area.appendChild(el('div', { class: 'mi-cap', text: '唱片的音高圖（越上面越高；左邊是唱名）' })); area.appendChild(vis);
    area.appendChild(el('div', { class: 'mi-btns' }, [U.btn('▶ 播放唱片', function (b) { play(m.notes, b); }, { once: false }), U.btn('聽一次音階 Do→Si', function (b) { play([[0, 0.5], [1, 0.5], [2, 0.5], [3, 0.5], [4, 0.5], [5, 0.5], [6, 0.5]], b, true); }, { once: false })]));
    area.appendChild(el('div', { class: 'mi-clue' }, [el('b', { text: '樂譜殘頁' }), el('p', { text: m.names.map(function (n, i) { return n + ' ' + m.words[i]; }).join('｜') })]));
    area.appendChild(el('div', { class: 'mi-cap', text: '照旋律的順序，點下面的詞：' })); area.appendChild(slots); area.appendChild(bank);
    function draw() {
      vis.innerHTML = melSvg(z, hi);
      slots.innerHTML = '';
      for (var i = 0; i < m.notes.length; i++) slots.appendChild(el('span', { class: 'mi-slot' + (seq[i] == null ? ' e' : ''), text: seq[i] == null ? String(i + 1) : m.words[seq[i]] }));
      bank.innerHTML = '';
      m.words.forEach(function (w, i) { var b = el('button', { class: 'mi-pick', type: 'button', text: w, 'data-w': String(i) }); if (seq.length >= m.notes.length) b.disabled = true; b.addEventListener('click', function () { if (seq.length < m.notes.length) { seq.push(i); draw(); } }); bank.appendChild(b); });
    }
    function play(notes, btn, scale) {
      stopSound(); var a = ctx();
      if (!a) { msg(out, '這台裝置不能播放聲音，請看上面的音高圖解題。'); return; }
      if (a.resume) a.resume();
      var spb = 60 / m.bpm, t = a.currentTime + 0.08, acc = 0;
      notes.forEach(function (n, j) { tone(a, FREQ[n[0]], t + acc * spb, n[1] * spb * 0.95); (function (jj, at) { sndT.push(setTimeout(function () { hi = scale ? -1 : jj; draw(); }, at * 1000)); })(j, (acc * spb) + 0.08); acc += n[1]; });
      sndT.push(setTimeout(function () { hi = -1; draw(); }, (acc * spb + 0.4) * 1000));
    }
    area.appendChild(el('div', { class: 'mi-btns' }, [U.btn('退一格', function (b) { seq.pop(); draw(); b.disabled = false; }, { once: false }), U.btn('清除', function (b) { seq = []; draw(); b.disabled = false; }, { once: false }), hintBtn(c, z, out)]));
    area.appendChild(el('div', { class: 'mi-btns' }, [U.btn('送出答案（' + z.min + ' 分）', function (b) {
      if (seq.length !== m.notes.length) { msg(out, '還有空格沒填。', 'bad'); b.disabled = false; return; }
      if (!R.melOk(z, seq)) { msg(out, '「' + R.melText(z, seq) + '」……好像不太對，再聽（看）一次？', 'bad'); b.disabled = false; return; }
      stopSound(); if (solve() === false) b.disabled = false;
    }, { primary: true })]));
    draw();
  }
  // 鏡子與光
  function puzBeam(h, area, out, c, z, solve, o) {
    var U = UI(), g = z.grid, ps = puzState(c, z, o), st = (ps[z.id] && ps[z.id].length === g.mirrors.length ? ps[z.id] : g.start).slice(), fixed = {}, cell = 56, pad = 18;
    var box = el('div'); area.appendChild(box);
    var cap = el('div', { class: 'mi-cap' }); area.appendChild(cap);
    var fin = U.btn('看看畫框背面（' + z.min + ' 分）', function (b) { if (!R.beam(g, st).hit) { b.disabled = false; return; } if (solve() === false) b.disabled = false; }, { primary: true });
    function draw() {
      var Wd = g.w * cell + pad * 2, Hd = g.h * cell + pad * 2, tr = R.beam(g, st), s = '<svg class="mi-svg" viewBox="0 0 ' + Wd + ' ' + Hd + '" role="group" aria-label="鏡子與光的盤面">';
      s += '<rect width="' + Wd + '" height="' + Hd + '" fill="#0B0820"/>';
      for (var r = 0; r < g.h; r++) for (var q = 0; q < g.w; q++) s += '<rect x="' + (pad + q * cell + 2) + '" y="' + (pad + r * cell + 2) + '" width="' + (cell - 4) + '" height="' + (cell - 4) + '" rx="8" fill="rgba(255,255,255,.03)" stroke="rgba(190,200,255,.08)"/>';
      g.walls.forEach(function (w) { s += '<rect x="' + (pad + w[1] * cell + 12) + '" y="' + (pad + w[0] * cell + 12) + '" width="' + (cell - 24) + '" height="' + (cell - 24) + '" rx="6" fill="#3A3058" stroke="#6E62A0"/>'; });
      var pts = [[pad - 14, pad + g.src[0] * cell + cell / 2]];
      tr.path.forEach(function (c0) { pts.push([pad + c0[1] * cell + cell / 2, pad + c0[0] * cell + cell / 2]); });
      if (tr.end && tr.path.length) { var lc = tr.path[tr.path.length - 1], ext = cell / 2 + pad - 6; pts.push([pad + lc[1] * cell + cell / 2 + [0, 1, 0, -1][tr.d] * ext, pad + lc[0] * cell + cell / 2 + [-1, 0, 1, 0][tr.d] * ext]); }
      s += '<polyline points="' + pts.map(function (x) { return x[0].toFixed(1) + ',' + x[1].toFixed(1); }).join(' ') + '" fill="none" stroke="#FFE38A" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>';
      s += '<path d="M2 ' + (pad + g.src[0] * cell + cell / 2 - 8) + 'l12 8-12 8z" fill="#FFE38A"/>';
      var ty = pad + g.tgt[0] * cell + cell / 2; s += '<rect x="' + (Wd - 14) + '" y="' + (ty - 18) + '" width="10" height="36" rx="3" fill="' + (tr.hit ? '#FF4FD8' : '#5E668A') + '"/>';
      g.mirrors.forEach(function (m, i) { var x = pad + m[1] * cell, y = pad + m[0] * cell; s += '<g data-m="' + i + '" role="button" tabindex="0" aria-label="鏡子 ' + (i + 1) + '：' + (st[i] ? '＼' : '／') + (fixed[i] ? '（提示固定）' : '') + '" style="cursor:pointer"><rect x="' + x + '" y="' + y + '" width="' + cell + '" height="' + cell + '" fill="transparent"/>' + '<line x1="' + (x + (st[i] ? 10 : cell - 10)) + '" y1="' + (y + 10) + '" x2="' + (x + (st[i] ? cell - 10 : 10)) + '" y2="' + (y + cell - 10) + '" stroke="' + (fixed[i] ? '#FFD86B' : '#C9B8FF') + '" stroke-width="5" stroke-linecap="round"/></g>'; });
      box.innerHTML = s + '</svg>';
      [].forEach.call(box.querySelectorAll('[data-m]'), function (gEl) {
        var i = +gEl.getAttribute('data-m');
        var flip = function () { if (fixed[i]) return; st[i] = st[i] ? 0 : 1; ps[z.id] = st.slice(); if (!o.replay) save(); draw(); };
        gEl.addEventListener('click', flip); gEl.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
      });
      cap.textContent = tr.hit ? '● 光照到畫框背面了！' : '○ 光還沒照到右邊的畫框';
      cap.style.color = tr.hit ? '#FFB3EE' : '#A9B3D8';
      fin.disabled = !tr.hit;
    }
    var sol = null, p = P.c[c.id];
    area.appendChild(el('div', { class: 'mi-btns' }, [U.btn('提示', function (b) {
      var n = (p && p.h[z.id]) || 0; if (p) { p.h[z.id] = n + 1; save(); }
      var t = z.hints[Math.min(n, z.hints.length - 1)];
      if (n >= z.hints.length - 1) { sol = sol || R.beamSolutions(g)[0]; for (var i = 0; i < st.length; i++) if (!fixed[i] && st[i] !== sol[i]) { st[i] = sol[i]; fixed[i] = 1; ps[z.id] = st.slice(); save(); t += '（黃色那一面鏡子已經幫你轉對了）'; break; } }
      msg(out, '提示：' + t); draw(); b.disabled = false;
    }, { once: false }), fin]));
    draw();
  }
  // 古董清潔與修復（買下 → 物品歷史 → 清灰塵 → 轉回圖紋 → 收藏或借展）
  function fragSvg(i) {
    // 四塊拼成一個圓：每一塊是四分之一圓弧，加一個朝向圓心的小圓點
    var arcs = ['M60 60V8A52 52 0 0 0 8 60Z', 'M0 60V8A52 52 0 0 1 52 60Z', 'M0 0H52A52 52 0 0 1 0 52Z', 'M60 0V52A52 52 0 0 1 8 0Z'];
    var dots = [[50, 50], [10, 50], [10, 10], [50, 10]];
    return '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="' + arcs[i] + '" fill="rgba(155,107,255,.28)" stroke="#C9B8FF" stroke-width="2"/><circle cx="' + dots[i][0] + '" cy="' + dots[i][1] + '" r="5" fill="#FFD86B"/></svg>';
  }
  function puzClean(h, area, out, c, z, solve, o) {
    var U = UI(), p = P.c[c.id], ps = p.ps, cost = R.price(z.price);
    var st = ps[z.id] && ps[z.id].d ? ps[z.id] : { d: [], f: z.frag.start.slice() };
    if (st.d.length !== z.dust.w * z.dust.h) { st.d = []; for (var i = 0; i < z.dust.w * z.dust.h; i++) st.d.push(z.dust.taps); }
    function keep() { ps[z.id] = st; save(); }
    function draw() {
      area.innerHTML = '';
      var bought = !!p.x.bought, clean = R.dustDone(st.d), fixed = R.fragOk(st.f);
      area.appendChild(U.card({ code: 'GL-ANT · K-07', title: '蒙灰的老木框', state: !bought ? '待售 · ' + cost + ' 霓幣' : !clean ? '需要維護 · 清潔中' : !fixed ? '需要維護 · 圖紋裂開' : '修復完成', tone: !bought ? 'off' : fixed && clean ? 'ok' : 'warn', art: ico('case'), desc: z.history }));
      if (!bought) {
        area.appendChild(el('div', { class: 'mi-btns' }, [U.btn('買下來（' + cost + ' 霓幣）', function (b) { if (!apply({ coin: -cost }, out)) { b.disabled = false; return; } p.x.bought = 1; keep(); changed(h); msg(out, '梅姨把木框放到工作台上：「慢慢來，別刮到木頭。」', 'good'); draw(); }, { primary: true })]));
        return;
      }
      if (!clean) {
        var left = st.d.filter(function (v) { return v > 0; }).length;
        area.appendChild(el('div', { class: 'mi-cap', text: '清潔：點灰塵（或用手指抹過去），還有 ' + left + ' 塊' }));
        var stage = el('div', { style: { position: 'relative', margin: '8px 0' } });
        stage.innerHTML = '<svg class="mi-svg" viewBox="0 0 300 180" aria-hidden="true"><rect width="300" height="180" fill="#2A1E16"/><rect x="14" y="14" width="272" height="152" rx="6" fill="none" stroke="#B88A5A" stroke-width="10"/><rect x="34" y="34" width="232" height="112" fill="#1A1430"/><circle cx="150" cy="90" r="30" fill="none" stroke="#C9B8FF" stroke-width="2" opacity=".5"/></svg>';
        var dust = el('div', { class: 'mi-dust', style: { gridTemplateColumns: 'repeat(' + z.dust.w + ',1fr)', gridTemplateRows: 'repeat(' + z.dust.h + ',1fr)' } });
        var last = -1;
        st.d.forEach(function (v, i) {
          var b = el('button', { class: 'mi-dc', type: 'button', 'data-v': String(v), 'data-i': String(i), 'aria-label': '灰塵 ' + (i + 1) + (v ? '' : '（乾淨了）') });
          b.addEventListener('click', function () { rub(i); });
          dust.appendChild(b);
        });
        dust.addEventListener('pointermove', function (e) { if (e.buttons !== 1 && e.pointerType === 'mouse') return; var t = document.elementFromPoint(e.clientX, e.clientY); if (!t || !t.getAttribute || t.parentNode !== dust) return; var i = +t.getAttribute('data-i'); if (i !== last) { last = i; rub(i); } });
        stage.appendChild(dust); area.appendChild(stage);
        area.appendChild(UI().bar((1 - left / st.d.length) * 100));
        return;
      }
      if (!fixed) {
        area.appendChild(el('div', { class: 'mi-cap', text: '修復：點每一塊圖紋，把它轉回原位，拼成一個完整的圓' }));
        var fr = el('div', { class: 'mi-frag' });
        st.f.forEach(function (r, i) { var b = el('button', { type: 'button', 'data-f': String(i), 'data-r': String(r % 4), 'aria-label': '圖紋 ' + (i + 1) }); b.innerHTML = fragSvg(i); b.firstChild.style.transform = 'rotate(' + (r * 90) + 'deg)'; b.addEventListener('click', function () { st.f[i] = (st.f[i] + 1) % 4; keep(); draw(); }); fr.appendChild(b); });
        area.appendChild(fr);
        area.appendChild(el('div', { class: 'mi-btns' }, [hintBtn(c, z, out)]));
        return;
      }
      area.appendChild(el('div', { class: 'mi-msg good', text: '木框恢復了原本的顏色。框角露出一枚小小的、反過來寫的「眠」字，旁邊是「2033」和「K-07」。' }));
      area.appendChild(U.p('要怎麼處理這只木框？'));
      area.appendChild(el('div', { class: 'mi-btns' }, [
        U.btn('收進我的收藏（' + z.min + ' 分）', function (b) { if (solve({ items: [z.item] }) === false) b.disabled = false; }, { primary: true }),
        U.btn('借給古董店櫥窗展出（' + z.min + ' 分）', function (b) { if (solve({ items: [z.show] }) === false) b.disabled = false; })
      ]));
    }
    function rub(i) { if (st.d[i] <= 0) return; st.d[i]--; keep(); draw(); }
    draw();
  }

  // ---------- 訪談 ----------
  function openTalk(nid, cid) {
    load(function (ok) {
      if (!ok) { failPanel(); return; }
      var n = D.npcs[nid], ctxCase = cid, said = null, got = null, note = '';
      // 問一個話題：第一次問花 10 分鐘（給線索時另外加城市線索），問過的再看一次不花時間
      function ask(h, c, key, asked) {
        var p = P.c[c.id], tp = R.topic(n, key), out = h.body.querySelector('[aria-live]');
        var gives = tp && tp.gives && !p.k[tp.gives] ? R.get(D, tp.gives) : null;
        if (!asked) {
          if (p.s !== 1) return;
          if (!R.npcHere(n, snap())) { msg(out, n.call + '已經離開了。', 'bad'); return; }
          var t = apply(gives ? R.talkFx(D, tp) : { min: 10 }, out); if (!t) return;
          p.q[nid + '.' + key] = tp ? 1 : 2;
          if (gives) { p.k[gives.id] = t; H.log('【迷霧事件簿】' + gives.log, 'sys'); }
          changed(h);
        }
        said = tp ? tp.a : n.deflect[(key.length + nid.length) % n.deflect.length];
        got = gives ? { c: c, x: gives } : null;
        note = tp ? '' : n.call + '好像不想談這件事，或是不知道。換個人、換條線索問問看。';
        h.rr(h); h.body.scrollTop = 0;
      }
      panel({ kick: 'INTERVIEW · 訪談', title: n.n + '・' + n.role, back: true }, function (h) {
        var U = UI(), s = snap(), w = R.npcHere(n, s); h.clear();
        h.setTitle(n.n + '・' + n.role, w ? w.doing : '不在這裡');
        h.body.appendChild(U.note(n.look));
        h.body.appendChild(el('div', { class: 'mi-say', text: said || n.greet }));
        var out = el('div', { 'aria-live': 'polite' }); h.body.appendChild(out);
        if (got) { out.appendChild(el('div', { class: 'mi-msg good', text: '獲得線索：' + got.x.n + (got.x.key ? '（關鍵證據，城市線索 +1）' : '') })); out.appendChild(clueCard(got.c, got.x, P.c[got.c.id].k[got.x.id])); }
        else if (note) msg(out, note);
        var cs = D.cases.filter(function (c) { return R.state(D, P, c.id) === 'open' && R.npcKnown(D, P, nid, c.id); });
        if (!cs.length) { h.body.appendChild(U.note('現在沒有要問' + n.call + '的事。')); return; }
        if (!cs.some(function (c) { return c.id === ctxCase; })) ctxCase = cs[0].id;
        if (cs.length > 1) { var tb = el('div', { class: 'mi-tabs' }); cs.forEach(function (c) { var b = el('button', { class: 'mi-tab', type: 'button', 'aria-pressed': String(c.id === ctxCase), text: c.code }); b.addEventListener('click', function () { ctxCase = c.id; h.rr(h); }); tb.appendChild(b); }); h.body.appendChild(tb); }
        var c = R.caseOf(D, ctxCase), p = P.c[c.id];
        h.body.appendChild(el('div', { class: 'mi-h2', text: c.code + '：想問什麼？' }));
        var keys = [['r:' + c.id, '打聽：' + c.rumor]].concat(c.clues.filter(function (x) { return p.k[x.id]; }).map(function (x) { return [x.id, '出示：' + x.n]; }));
        keys.forEach(function (k) {
          var asked = p.q[nid + '.' + k[0]];
          h.body.appendChild(U.row({ title: k[1], sub: asked ? '問過了（再看一次，不花時間）' : !w ? n.call + '已經不在這裡了' : '10 分鐘', dis: !asked && !w, why: n.call + '已經不在這裡了', run: function () { ask(h, c, k[0], asked); } }));
        });
      });
    });
  }

  // ---------- 零號記憶車站 ----------
  function openStation() {
    load(function (ok) {
      if (!ok) { failPanel(); return; }
      var s = snap(), Z = D.station;
      if (!R.zeroOpen(P, s)) { var h0 = uopen({ kick: Z.kick, title: Z.n }); msg(h0.body, '這裡還進不去。（完成 GL-001〈不存在的第七站〉後解鎖）', 'bad'); return; }
      if (!(s.dist === 'green' && s.loc === 0)) { var h1 = uopen({ kick: Z.kick, title: Z.n }); msg(h1.body, '入口在灰線舊車站。', 'bad'); return; }
      var r = H.apply({ min: Z.enter.min }, 'mist');
      if (!r.ok) { var h2 = uopen({ kick: Z.kick, title: Z.n }); msg(h2.body, r.err, 'bad'); return; }
      if (!P.z.in) { P.z.in = [s.day, s.min + Z.enter.min]; H.log('【零號記憶車站】第一次走進零號記憶車站。', 'sys'); changed(); }
      panel({ kick: Z.kick, title: Z.n, sub: '灰線舊車站的地下' }, function (h) {
        var U = UI(); h.clear();
        h.body.appendChild(el('div', { html: stationSvg() }));
        h.body.appendChild(U.p(Z.enter.txt));
        var grid = el('div', { class: 'mi-zgrid' });
        Z.areas.forEach(function (a) {
          var got = a.gift && P.z.g && P.z.g[a.id], tag = a.shop ? '商店' : a.id === 'desk' ? '委託・紀念' : got ? '已收下紀念' : a.gift ? '有一份紀念收藏' : '';
          var b = el('button', { class: 'mi-zt', type: 'button', 'data-area': a.id }, [el('b', { text: a.n }), el('span', { text: tag })]);
          b.addEventListener('click', function () { openArea(a.id); });
          grid.appendChild(b);
        });
        h.body.appendChild(grid);
        var gn = Z.areas.filter(function (a) { return a.gift && P.z.g && P.z.g[a.id]; }).length, gt = Z.areas.filter(function (a) { return a.gift; }).length;
        h.body.appendChild(U.note('紀念收藏 ' + gn + '/' + gt + '。每一區都可以看看、動手試試；紀念收藏每樣只能拿一次。'));
      });
    });
  }
  function stationSvg() {
    return '<svg class="mi-svg" viewBox="0 0 320 120" role="img" aria-label="零號記憶車站的平面圖"><rect width="320" height="120" fill="#0B0820"/><rect x="14" y="18" width="292" height="84" rx="14" fill="none" stroke="rgba(143,246,255,.35)" stroke-width="1.5"/><line x1="14" y1="78" x2="306" y2="78" stroke="#9A86C4" stroke-width="4" stroke-dasharray="10 6"/><circle cx="160" cy="44" r="18" fill="none" stroke="#FFD86B" stroke-width="2"/><line x1="160" y1="44" x2="160" y2="32" stroke="#FFD86B" stroke-width="2"/><line x1="160" y1="44" x2="168" y2="44" stroke="#FFD86B" stroke-width="2"/><text x="160" y="72" text-anchor="middle" font-size="10" fill="#C9CFEE">23:40</text><text x="24" y="36" font-size="11" fill="#8FF6FF" font-weight="700">ZERO</text><text x="296" y="36" text-anchor="end" font-size="10" fill="#A9B3D8">鐘塔站</text></svg>';
  }
  function openArea(aid) {
    var Z = D.station, a = Z.areas.filter(function (x) { return x.id === aid; })[0];
    P.z.g = P.z.g || {}; P.z.d = P.z.d || {}; P.z.b = P.z.b || {};
    if (aid === 'desk' && !P.z.d.visit) { P.z.d.visit = 1; save(); }
    panel({ kick: Z.kick, title: a.n, back: true }, function (h) {
      var U = UI(), out = el('div', { 'aria-live': 'polite' }); h.clear();
      var g1 = P.c.gl001, look = a.lookBy && g1 && a.lookBy[g1.e] ? a.look + a.lookBy[g1.e] : a.look;
      h.body.appendChild(U.p(look));
      h.body.appendChild(out);
      (a.acts || []).forEach(function (x) {
        if (x.start) {
          var st = R.state(D, P, x.start);
          h.body.appendChild(U.row({ title: x.n, sub: st === 'new' ? x.min + ' 分' : st === 'done' ? '已結案' : '已經接下這個委託了', dis: st !== 'new', why: st === 'done' ? '已結案' : '已經接下了', once: true, run: function (r) {
            if (R.state(D, P, x.start) !== 'new') return;
            var t = apply({ min: x.min }, out); if (!t) { r.disabled = false; return; }
            R.startCase(P, x.start, t); P.z.d[x.id] = 1;
            H.log('【迷霧事件簿】接下委託：GL-002〈午夜播放的空白唱片〉。', 'sys');
            changed(h); h.rr(h); msg(h.body.querySelector('[aria-live]'), x.txt + '（已加進迷霧事件簿）', 'good');
          } }));
          return;
        }
        h.body.appendChild(U.row({ title: x.n, sub: x.min + ' 分' + (P.z.d[x.id] ? ' · 做過了' : ''), run: function (r) {
          if (x.puzzle) { openPuzzle('gl001', x.puzzle, { replay: true, onSolved: function (ph, pout) { if (!apply({ min: x.min }, pout)) return; P.z.d[x.id] = 1; changed(ph); msg(pout, x.txt, 'good'); } }); return; }
          if (!apply({ min: x.min }, out)) return;
          P.z.d[x.id] = 1; changed(h); h.rr(h);
          if (x.sound === 'chime' && !chime()) x.txt += '（這台裝置不能播放聲音）';
          msg(h.body.querySelector('[aria-live]'), x.txt, 'good');
        } }));
      });
      if (a.shop) {
        h.body.appendChild(el('div', { class: 'mi-h2', text: '商品' }));
        a.shop.forEach(function (it) {
          var price = R.price(it.p), own = it.kind === 'item' && P.z.b[it.id], inv = (snap().inv || {})[it.id] || 0;
          h.body.appendChild(U.row({ title: it.n, sub: own ? '已購買' : price + ' 霓幣' + (it.kind === 'inv' ? '（背包裡有 ' + inv + ' 瓶）' : '・限購一個'), dis: !!own, why: '已購買', once: true, run: function (r) {
            if (it.kind === 'item' && P.z.b[it.id]) return;
            var fx = { coin: -price }; if (it.kind === 'item') fx.items = [{ id: it.id, n: it.n, cat: it.cat, note: it.note, from: '零號記憶車站' }]; else { fx.inv = {}; fx.inv[it.id] = 1; }
            // 被拒絕（例如霓幣不夠）：把這一列解鎖，玩家不用關掉商店就能再試
            if (!apply(fx, out)) { r.disabled = false; return; }
            if (it.kind === 'item') P.z.b[it.id] = 1;
            changed(h); h.rr(h); msg(h.body.querySelector('[aria-live]'), '買了「' + it.n + '」。', 'good');
          } }));
        });
      }
      if (a.gift) {
        var got = P.z.g[a.id], can = a.giftNeed === 'visit' || P.z.d[a.giftNeed];
        h.body.appendChild(el('div', { class: 'mi-h2', text: '紀念收藏' }));
        h.body.appendChild(U.row({ title: (got ? '已收下：' : '收下紀念：') + a.gift.n, sub: got ? '每樣只能拿一次' : can ? '5 分' : '先試試上面的互動', right: got ? '✓' : null, dis: !!got || !can, why: got ? '已收下' : '先試試上面的互動', once: true, run: function (r) {
          if (P.z.g[a.id]) return;
          var it = { id: a.gift.id, n: a.gift.n, cat: a.gift.cat, note: a.gift.note, from: '零號記憶車站' };
          var t = apply({ min: 5, items: [it] }, out); if (!t) { r.disabled = false; return; }
          P.z.g[a.id] = t; changed(h); h.rr(h); msg(h.body.querySelector('[aria-live]'), '收下了「' + a.gift.n + '」，放進你的收藏。', 'good');
        } }));
      }
    });
  }

  // ======================================================================
  // 三、模組註冊
  // ======================================================================
  M.init = function (h) {
    H = h; reload();
    if (W.NeonCatalog) Object.keys(GOODS).forEach(function (k) { W.NeonCatalog.add(k, GOODS[k]); });
    if (needData()) setTimeout(function () { load(); }, 1200);
  };
  // 結案隔天：推一則後續城市動態（每個案件只推一次；換日當下剛好重新整理的話，讀檔時補推）
  function news(s) {
    if (!s) return;
    var todo = Object.keys(P.c).filter(function (k) { var p = P.c[k]; return p && p.s === 2 && !P.r['n.' + k] && p.te && p.te[0] < s.day; });
    if (todo.length) load(function (ok) { if (!ok) return; todo.forEach(function (k) { if (P.r['n.' + k]) return; var c = R.caseOf(D, k), e = c && c.endings.filter(function (x) { return x.id === P.c[k].e; })[0]; if (e) { H.feed('城市', e.news, 'green'); P.r['n.' + k] = 1; } }); save(); });
  }
  M.on = function (type, s, data) {
    if (type === 'load' || type === 'life') { reload(); if (type === 'life') P = R.blank(); if (needData()) load(); if (type === 'load') news(s); return false; }
    if (type === 'day') { news(s); return false; }
    if (type === 'tick') {
      if (s.dist === 'green' && !s.virt && Math.random() < 0.18) { H.feed('都市傳說', LEGENDS[Math.floor(Math.random() * LEGENDS.length)], 'green'); return true; }
      return false;
    }
    return false;
  };
  M.acts = function (s) {
    if (!H || !s || s.virt || s.scr !== 'city') return [];
    var out = [], green = s.dist === 'green', L = [];
    if (D) L = R.leads(D, P, s).filter(function (x) { return x.ok; });
    else if (needData()) load();
    var open = 0; for (var k in P.c) if (P.c[k] && P.c[k].s === 1) open++;
    if (green || L.length) out.push({ k: 'book', n: '迷霧事件簿', sub: open ? open + ' 件調查中' : '地下灰線的未解之謎', run: openBook });
    if (green && s.loc === 0 && R.zeroOpen(P, s)) out.push({ k: 'zero', n: '前往：零號記憶車站', sub: '灰線舊車站的地下', run: openStation });
    else if (L.length === 1) out.push({ k: 'lead', n: '調查：' + L[0].s, sub: L[0].sub, run: function () { runLead(L[0]); } });
    else if (L.length > 1) out.push({ k: 'lead', n: '調查：這裡有 ' + L.length + ' 件事', sub: '打開迷霧事件簿看看', run: openBook });
    return out;
  };
  W.NeonMist = { v: 1, R: R };
  (W.NeonMods = W.NeonMods || []).push(M);
  if (W.NeonHost) W.NeonHost.register(M);
})();
