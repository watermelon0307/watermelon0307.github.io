// 新霓市・圖鑑、作品、人生紀錄、相簿、計數器（NeonLib）
// 接口：docs/neon-city/world.md 第 5 節。全部系統、場所、小遊戲共用同一份，不要各自再存一套。
//   NeonLib.coll   城市物品圖鑑（收集到的東西：名稱、分類、稀有度、取得日、取得地點、物品故事）
//   NeonLib.works  玩家做出來的作品（歌、畫、服裝…）：每一類最多 30 件，資料只存參數（JSON ≤ 1,500 字元）
//   NeonLib.life   人生紀錄（時間軸，最多 300 則，舊的會被擠掉）
//   NeonLib.album  相簿（最多 200 張；縮圖是照色調與名稱用程式畫的，不存圖片）
//   NeonLib.stat   計數器（任務、成就用）
// 存檔：拆成好幾個 W.store，任何一個都不會超過上限——
//   lib.coll、lib.coll1…lib.coll5（圖鑑分片，每片約 30,000 字元）、lib.w.<種類>＋lib.w.<種類>.b（每類作品兩個，各 15 件）、lib.life、lib.album、lib.stat
// 只記真的發生過的事：這裡不改任何遊戲數值（霓幣、背包那些都走 NeonWorld.apply）。
(function () {
  'use strict';
  var G = typeof window !== 'undefined' ? window : globalThis;
  var W = G.NeonWorld;
  if (!W || (G.NeonLib && G.NeonLib.v)) return;
  var HAS_DOC = typeof document !== 'undefined';

  var CATS = ['料理', '古董', '玩偶', '飾品', '家具', '服裝', '票券', '海洋', '植物', '寵物', '郵票', '印章', '唱片', '節慶', '感官', '其他'];
  var CAT_ART = { '料理': '🍱', '古董': '🏺', '玩偶': '🧸', '飾品': '💍', '家具': '🛋️', '服裝': '👗', '票券': '🎫', '海洋': '🐠', '植物': '🌿', '寵物': '🐾', '郵票': '✉️', '印章': '🔖', '唱片': '💿', '節慶': '🎐', '感官': '🫧', '其他': '📦' };
  var RARES = ['普通', '精緻', '稀有', '特殊', '季節限定', '活動限定'];
  var KINDS = { song: '歌曲', garment: '服裝設計', painting: '畫作', pixel: '像素畫', nail: '美甲', bracelet: '手作飾品', bouquet: '花藝', photo: '攝影作品', recipe: '食譜', design: '設計稿', game: '遊戲', product: '產品', magazine: '雜誌', sticker: '貼紙', itabag: '痛包', plush: '玩偶', perfume: '香氛', jewelry: '珠寶', sand: '沙雕', bonsai: '盆景', script: '劇本', stage: '舞台' };
  var KIND_ART = { song: '🎵', garment: '👗', painting: '🖼️', pixel: '🟪', nail: '💅', bracelet: '📿', bouquet: '💐', photo: '📷', recipe: '📒', design: '📐', game: '🎮', product: '📦', magazine: '📰', sticker: '🏷️', itabag: '🎒', plush: '🧸', perfume: '🧴', jewelry: '💎', sand: '🏖️', bonsai: '🪴', script: '📜', stage: '🎭' };
  var LIFE = ['住所', '工作', '學業', '創作', '旅行', '朋友', '城市', '節慶', '成就'];
  var LIM = { shards: 6, shard: 30000, works: 30, data: 1500, life: 300, once: 1000, album: 200, stat: 600, name: 24, text: 60, story: 100 };
  var IK = /^[a-z0-9][a-z0-9_.:-]{0,47}$/i, SK = /^[a-z0-9][a-z0-9_.:-]{0,39}$/i;

  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function cp(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function UI() { return G.NeonUI; }
  function str(v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); }
  function now() { var s = W.snap(); return s && s.scr === 'city' ? s : null; }

  // ================= 圖鑑 =================
  // 每一片：{ v: 1, m: { 代號: [名稱, 分類序號, 稀有度序號, 取得那天, 取得地點, 物品故事] } }
  var cidx = null, cobjs = [];
  function shard(i) { return W.store(i ? 'lib.coll' + i : 'lib.coll', function () { return { v: 1, m: {} }; }); }
  // 代號 → 在第幾片。存檔快取被清掉（開新人生、讀檔）時會自己重建
  function collIndex() {
    var objs = [], same = !!cidx, i;
    for (i = 0; i < LIM.shards; i++) { objs.push(shard(i).get()); if (objs[i] !== cobjs[i]) same = false; }
    if (same) return cidx;
    cidx = {}; cobjs = objs;
    objs.forEach(function (x, si) { if (!isObj(x.m)) x.m = {}; Object.keys(x.m).forEach(function (id) { if (cidx[id] == null) cidx[id] = si; }); });
    return cidx;
  }
  function collRow(id, e) { return { id: id, n: String(e[0] || ''), cat: CATS[e[1]] || '其他', rare: RARES[e[2]] || '普通', day: e[3] || 1, from: String(e[4] || ''), story: String(e[5] || '') }; }
  var coll = {
    err: '',
    // 收進圖鑑；回傳是不是新的（已經有了、資料不對、放不下都是 false，原因在 coll.err）
    add: function (id, meta) {
      coll.err = '';
      id = String(id || ''); meta = isObj(meta) ? meta : {};
      var n = str(meta.n, LIM.name), s = now();
      if (!IK.test(id) || !n) { coll.err = '圖鑑資料不對'; return false; }
      if (!s) { coll.err = '還沒進城'; return false; }
      var idx = collIndex();
      if (idx[id] != null) return false;
      var ci = CATS.indexOf(meta.cat), ri = RARES.indexOf(meta.rare);
      var e = [n, ci < 0 ? CATS.length - 1 : ci, ri < 0 ? 0 : ri, s.day, str(meta.from, 16), str(meta.story, LIM.story)];
      var len = JSON.stringify(id).length + JSON.stringify(e).length + 2;
      for (var i = 0; i < LIM.shards; i++) {
        var st = shard(i), x = st.get();
        if (st.size() + len > LIM.shard) continue;
        x.m[id] = e;
        if (!st.save()) { delete x.m[id]; continue; }
        idx[id] = i;
        W.emit('coll', { id: id, n: n, cat: CATS[e[1]], rare: RARES[e[2]] });
        return true;
      }
      coll.err = '圖鑑已經放滿了';
      return false;
    },
    has: function (id) { return collIndex()[String(id)] != null; },
    get: function (id) { var i = collIndex()[String(id)]; if (i == null) return null; var e = shard(i).get().m[id]; return Array.isArray(e) ? collRow(String(id), e) : null; },
    // 依取得的先後排列；cat 省略就是全部
    list: function (cat) {
      var idx = collIndex(), out = [];
      cobjs.forEach(function (x, si) { Object.keys(x.m).forEach(function (id) { var e = x.m[id]; if (idx[id] !== si || !Array.isArray(e)) return; var r = collRow(id, e); if (!cat || r.cat === cat) out.push(r); }); });
      return out.map(function (r, i) { return [r, i]; }).sort(function (a, b) { return a[0].day - b[0].day || a[1] - b[1]; }).map(function (p) { return p[0]; });
    },
    count: function (cat) { return cat ? coll.list(cat).length : Object.keys(collIndex()).length; },
    open: function (cat) { return openColl(cat); }
  };

  // ================= 作品 =================
  // 每一類兩個 store（各放 15 件，任何一個都不會超過約 25,000 字元）：
  //   lib.w.<種類>   { v: 1, seq: 流水號, a: [{ id, n, d: 哪一天, s: 分數或 null, w: 在哪裡做的, data }] }
  //   lib.w.<種類>.b { v: 1, a: [同上] }
  // 作品 id＝「種類.流水號」，刪掉之後號碼不會再拿來用（別的系統記著的 id 不會指到別件作品）
  var HALF = 15;
  function wstA(kind) { return W.store('lib.w.' + kind, function () { return { v: 1, seq: 0, a: [] }; }); }
  function wstB(kind) { return W.store('lib.w.' + kind + '.b', function () { return { v: 1, a: [] }; }); }
  function workRow(kind, x) { return { id: x.id, kind: kind, n: x.n, data: cp(x.data), score: x.s == null ? null : x.s, where: x.w || '', day: x.d || 1 }; }
  function seqOf(id) { return Number(String(id).split('.')[1]) || 0; }
  function workFind(id) {
    id = String(id || '');
    var kind = id.split('.')[0];
    if (!has(KINDS, kind)) return null;
    var sts = [wstA(kind), wstB(kind)];
    for (var j = 0; j < 2; j++) { var a = sts[j].get().a; for (var i = 0; i < a.length; i++) if (a[i] && a[i].id === id) return { kind: kind, st: sts[j], a: a, i: i }; }
    return null;
  }
  function workCount(kind) { return wstA(kind).get().a.length + wstB(kind).get().a.length; }
  var works = {
    err: '',
    // 存一件作品；回傳作品 id，存不了就回傳 null（原因在 works.err）
    add: function (kind, o) {
      works.err = '';
      o = isObj(o) ? o : {};
      if (!has(KINDS, kind)) { works.err = '不認得的作品種類'; return null; }
      var s = now(); if (!s) { works.err = '還沒進城'; return null; }
      var data = o.data === undefined ? null : o.data, js;
      try { js = JSON.stringify(data); } catch (e) { js = null; }
      if (js == null) { works.err = '作品資料不能存'; return null; }
      if (js.length > LIM.data) { works.err = '作品資料太大了（上限 ' + LIM.data + ' 字元）'; return null; }
      if (workCount(kind) >= LIM.works) { works.err = '「' + KINDS[kind] + '」已經有 ' + LIM.works + ' 件了，先整理舊的作品再存'; return null; }
      var A = wstA(kind), B = wstB(kind), xa = A.get(), into = xa.a.length < HALF ? A : B, list = into.get().a;
      var seq = (xa.seq | 0) + 1, id = kind + '.' + seq;
      var it = { id: id, n: str(o.n, LIM.name) || (KINDS[kind] + ' ' + seq), d: s.day, s: typeof o.score === 'number' && isFinite(o.score) ? Math.max(0, Math.min(100, Math.round(o.score))) : null, w: str(o.where, 16), data: JSON.parse(js) };
      list.push(it); xa.seq = seq;
      var ok = into.save() && (into === A || A.save());
      if (!ok) { list.pop(); xa.seq = seq - 1; if (into === B) B.save(); works.err = '存檔空間不夠，作品沒有存到'; return null; }
      W.emit('make', { kind: kind, id: id, n: it.n });
      return id;
    },
    get: function (id) { var f = workFind(id); return f ? workRow(f.kind, f.a[f.i]) : null; },
    // 新的在前；kind 省略就是全部種類
    list: function (kind) {
      var ks = kind ? (has(KINDS, kind) ? [kind] : []) : Object.keys(KINDS), out = [];
      ks.forEach(function (k) { wstA(k).get().a.concat(wstB(k).get().a).forEach(function (x) { if (x && x.id) out.push(workRow(k, x)); }); });
      return out.map(function (r, i) { return [r, i]; }).sort(function (a, b) { return b[0].day - a[0].day || (a[0].kind === b[0].kind ? seqOf(b[0].id) - seqOf(a[0].id) : a[1] - b[1]); }).map(function (p) { return p[0]; });
    },
    count: function (kind) { if (kind) return has(KINDS, kind) ? workCount(kind) : 0; return Object.keys(KINDS).reduce(function (n, k) { return n + workCount(k); }, 0); },
    full: function (kind) { return has(KINDS, kind) && workCount(kind) >= LIM.works; },
    del: function (id) {
      var f = workFind(id); if (!f) return false;
      var old = f.a.splice(f.i, 1)[0];
      if (!f.st.save()) { f.a.splice(f.i, 0, old); return false; }
      W.emit('lib.del', { what: 'works', kind: f.kind, id: old.id });
      return true;
    },
    rename: function (id, n) {
      var f = workFind(id), v = str(n, LIM.name); if (!f || !v) return false;
      var old = f.a[f.i].n; f.a[f.i].n = v;
      if (!f.st.save()) { f.a[f.i].n = old; return false; }
      return true;
    },
    open: function (kind) { return openWorks(kind); }
  };

  // ================= 人生紀錄 =================
  // { v: 1, a: [[哪一天, 幾點幾分（分鐘）, 種類序號, 文字]], once: [只記一次的鍵（雜湊）] }
  function lstore() { return W.store('lib.life', function () { return { v: 1, a: [], once: [] }; }); }
  var life = {
    // 記一筆；onceKey 相同的只記第一次。回傳有沒有記下來
    add: function (kind, text, onceKey) {
      var t = str(text, LIM.text), s = now(); if (!t || !s) return false;
      var st = lstore(), x = st.get(), ki = LIFE.indexOf(kind), hk = null;
      if (ki < 0) ki = LIFE.indexOf('城市');
      if (onceKey != null && onceKey !== '') { hk = W.hash(String(onceKey)).toString(36); if (x.once.indexOf(hk) >= 0) return false; }
      var keepA = x.a.slice(), keepO = x.once.slice();
      x.a.push([s.day, s.min, ki, t]);
      if (x.a.length > LIM.life) x.a.splice(0, x.a.length - LIM.life);
      if (hk) { x.once.push(hk); if (x.once.length > LIM.once) x.once.splice(0, x.once.length - LIM.once); }
      if (!st.save()) { x.a = keepA; x.once = keepO; return false; }
      W.emit('memo', { kind: LIFE[ki], text: t, day: s.day });
      return true;
    },
    // 照時間先後（舊的在前）
    list: function () { return lstore().get().a.filter(function (e) { return Array.isArray(e); }).map(function (e) { return { day: e[0] || 1, min: e[1] || 0, hm: W.hm(e[1] || 0), kind: LIFE[e[2]] || '城市', text: String(e[3] || '') }; }); },
    count: function () { return lstore().get().a.length; },
    open: function () { return openLife(); }
  };

  // ================= 相簿 =================
  // { v: 1, seq: 流水號, a: [[id, 哪一天, 分鐘, 名稱, 地點, 同行的人, 色調]] }
  function astore() { return W.store('lib.album', function () { return { v: 1, seq: 0, a: [] }; }); }
  function photoRow(e) { return { id: e[0], day: e[1] || 1, min: e[2] || 0, hm: W.hm(e[2] || 0), n: String(e[3] || ''), where: String(e[4] || ''), who: String(e[5] || ''), tone: String(e[6] || '') }; }
  var album = {
    err: '',
    // 放一張照片；回傳 id，放不了回傳 null（原因在 album.err）
    add: function (o) {
      album.err = '';
      o = isObj(o) ? o : {};
      var n = str(o.n, 20), s = now();
      if (!n) { album.err = '照片要有名稱'; return null; }
      if (!s) { album.err = '還沒進城'; return null; }
      var st = astore(), x = st.get();
      if (x.a.length >= LIM.album) { album.err = '相簿滿了（' + LIM.album + ' 張），先刪掉幾張再拍'; return null; }
      var seq = (x.seq | 0) + 1, id = 'p' + seq;
      x.a.push([id, s.day, s.min, n, str(o.where, 16), str(o.who, 16), str(o.tone, 10) || (s.night ? 'night' : 'day')]); x.seq = seq;
      if (!st.save()) { x.a.pop(); x.seq = seq - 1; album.err = '存檔空間不夠，照片沒有存到'; return null; }
      W.emit('lib.photo', { id: id, n: n, where: str(o.where, 16) });
      return id;
    },
    // 新的在前
    list: function () { return astore().get().a.filter(function (e) { return Array.isArray(e); }).map(photoRow).reverse(); },
    get: function (id) { var a = astore().get().a; for (var i = 0; i < a.length; i++) if (a[i] && a[i][0] === id) return photoRow(a[i]); return null; },
    count: function () { return astore().get().a.length; },
    full: function () { return astore().get().a.length >= LIM.album; },
    del: function (id) {
      var st = astore(), a = st.get().a;
      for (var i = 0; i < a.length; i++) if (a[i] && a[i][0] === id) { var old = a.splice(i, 1)[0]; if (!st.save()) { a.splice(i, 0, old); return false; } W.emit('lib.del', { what: 'album', id: id }); return true; }
      return false;
    },
    svg: function (p) { return thumb(p || {}); },
    open: function () { return openAlbum(); }
  };

  // ================= 計數器 =================
  function sstore() { return W.store('lib.stat', function () { return { v: 1, c: {} }; }); }
  function statSet(key, fn) {
    key = String(key || '');
    if (!SK.test(key)) return 0;
    var st = sstore(), c = st.get().c, had = Object.prototype.hasOwnProperty.call(c, key), old = had && typeof c[key] === 'number' ? c[key] : 0, v = fn(old);
    if (typeof v !== 'number' || !isFinite(v)) return old;
    v = Math.max(-1e9, Math.min(1e9, Math.round(v * 100) / 100));
    if (v === old && had) return old;
    if (!had && Object.keys(c).length >= LIM.stat) { console.warn('[新霓市紀錄] 計數器太多了，沒有記：' + key); return 0; }
    c[key] = v;
    if (!st.save()) { if (had) c[key] = old; else delete c[key]; return old; }
    W.emit('stat', { key: key, v: v, d: v - old });
    return v;
  }
  var stat = {
    // 加 n（預設 1）；回傳加完的數字
    inc: function (key, n) { var d = n == null ? 1 : Number(n); return statSet(key, function (old) { return old + d; }); },
    // 只留比較大的那個（最高分之類）
    max: function (key, v) { return statSet(key, function (old) { return Math.max(old, Number(v)); }); },
    get: function (key) { var c = sstore().get().c, v = c[String(key)]; return typeof v === 'number' ? v : 0; },
    all: function () { return cp(sstore().get().c); }
  };

  // ================= 相片縮圖（程式畫的） =================
  var TONES = {
    dawn: ['#F6B8A8', '#FCE7C8', '#FFF3D6', '#6E5A7A', 'city'], day: ['#6FA8E8', '#CFE6FA', '#FFF6C8', '#4F6B8A', 'city'],
    dusk: ['#5A3E8A', '#FF9A7A', '#FFD9A0', '#2E2244', 'city'], night: ['#0B0A26', '#2A1E5C', '#E8ECFF', '#120E2A', 'city'],
    neon: ['#1A0B3A', '#7A2BD8', '#41E8FF', '#160A30', 'city'], sea: ['#7FC8E8', '#D8F2F8', '#FFFFFF', '#2E7FA8', 'sea'],
    green: ['#9AD8B0', '#E8F6D8', '#FFF8C8', '#3E7A52', 'hill'], snow: ['#BFD0E8', '#F4F8FF', '#FFFFFF', '#8FA4C4', 'hill'],
    rain: ['#4A5670', '#8A98B4', '#C9D3E6', '#2A3246', 'city'], warm: ['#E8A86A', '#FBE3B8', '#FFF4D8', '#8A5A3A', 'room'],
    indoor: ['#3A3458', '#8A7FB8', '#FFE7A8', '#241F3A', 'room']
  };
  var TONE_KEYS = Object.keys(TONES), thumbSeq = 0;
  // 回傳一段 inline SVG：同一張照片（色調＋名稱＋地點）每次畫出來都一樣。不放任何玩家輸入的文字進去
  function thumb(p) {
    var seed = String(p.tone || '') + '|' + String(p.n || '') + '|' + String(p.where || ''), R = W.rng('photo|' + seed);
    var T = TONES[p.tone] || TONES[TONE_KEYS[W.hash(seed) % TONE_KEYS.length]], gid = 'nlbg' + (++thumbSeq), o = [], i, x, hgt;
    o.push('<svg viewBox="0 0 120 90" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + T[0] + '"/><stop offset="1" stop-color="' + T[1] + '"/></linearGradient></defs>');
    o.push('<rect width="120" height="90" fill="url(#' + gid + ')"/>');
    o.push('<circle cx="' + Math.round(20 + R() * 80) + '" cy="' + Math.round(14 + R() * 16) + '" r="' + Math.round(5 + R() * 4) + '" fill="' + T[2] + '" opacity=".9"/>');
    if (T[4] === 'city') {
      x = 0; while (x < 120) { var bw = Math.round(8 + R() * 12); hgt = Math.round(16 + R() * 34); o.push('<rect x="' + x + '" y="' + (72 - hgt) + '" width="' + (bw - 1) + '" height="' + hgt + '" fill="' + T[3] + '" opacity=".85"/>'); if (R() < 0.7) o.push('<rect x="' + (x + 2) + '" y="' + (76 - hgt) + '" width="2" height="2" fill="' + T[2] + '" opacity=".8"/>'); x += bw; }
      o.push('<rect y="72" width="120" height="18" fill="' + T[3] + '"/>');
    } else if (T[4] === 'sea') {
      o.push('<rect y="50" width="120" height="40" fill="' + T[3] + '"/>');
      for (i = 0; i < 4; i++) { var wy = 56 + i * 8, wx = Math.round(R() * 20); o.push('<path d="M' + (wx - 20) + ' ' + wy + ' q10 -4 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0" fill="none" stroke="' + T[2] + '" stroke-width="1.2" opacity=".55"/>'); }
    } else if (T[4] === 'hill') {
      o.push('<path d="M0 62 Q' + Math.round(20 + R() * 20) + ' ' + Math.round(30 + R() * 14) + ' 60 58 T120 ' + Math.round(48 + R() * 10) + ' V90 H0 Z" fill="' + T[3] + '" opacity=".8"/>');
      o.push('<path d="M0 74 Q40 ' + Math.round(58 + R() * 8) + ' 80 72 T120 70 V90 H0 Z" fill="' + T[3] + '"/>');
    } else {
      o.push('<rect y="62" width="120" height="28" fill="' + T[3] + '"/>');
      o.push('<rect x="' + Math.round(10 + R() * 20) + '" y="22" width="34" height="26" rx="2" fill="' + T[2] + '" opacity=".55"/>');
      o.push('<rect x="' + Math.round(62 + R() * 20) + '" y="46" width="30" height="20" rx="3" fill="' + T[3] + '" opacity=".9"/>');
    }
    o.push('</svg>');
    return o.join('');
  }

  // ================= 畫面 =================
  function css() {
    if (!HAS_DOC || document.getElementById('nlb-css')) return;
    var s = document.createElement('style'); s.id = 'nlb-css';
    s.textContent = [
      '.nui-sh[data-nlb] .nui-chip{min-height:44px;padding:0 16px}',
      '.nlb-sec{font-size:12px;line-height:18px;font-weight:700;letter-spacing:.08em;color:#8FF6FF;margin:16px 2px 6px}',
      '.nlb-ent{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;margin:6px 0;border-radius:14px;background:rgba(0,0,0,.24);box-shadow:inset 0 0 0 1px rgba(190,200,255,.1)}',
      '.nlb-ent .tm{flex:none;width:42px;font-size:12px;line-height:22px;color:#9AA3C6}',
      '.nlb-ent .tg{flex:none;font-size:11px;line-height:20px;padding:0 8px;border-radius:10px;color:#0E0A26;background:#8FF6FF;margin-top:1px}',
      '.nlb-ent .tx{flex:1;min-width:0;font-size:14px;line-height:22px;color:#E6E9FF;word-break:break-word}',
      '.nlb-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:8px 0}',
      '.nlb-ph{display:flex;flex-direction:column;min-height:44px;padding:0;border:0;border-radius:14px;overflow:hidden;background:rgba(0,0,0,.3);box-shadow:inset 0 0 0 1px rgba(190,200,255,.14);color:#E6E9FF;font:inherit;cursor:pointer;text-align:left}',
      '.nlb-ph svg{display:block;width:100%;height:auto;aspect-ratio:4/3}',
      '.nlb-ph span{display:block;padding:6px 8px 8px;font-size:12px;line-height:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.nlb-big{border-radius:18px;overflow:hidden;margin:6px 0 10px;box-shadow:inset 0 0 0 1px rgba(190,200,255,.16)}',
      '.nlb-big svg{display:block;width:100%;height:auto;aspect-ratio:4/3}',
      '.nlb-in{display:block;width:100%;box-sizing:border-box;min-height:48px;padding:0 14px;margin:8px 0;border-radius:14px;border:0;font:inherit;font-size:15px;color:#F2F4FF;background:rgba(0,0,0,.32);box-shadow:inset 0 0 0 1px rgba(190,200,255,.2)}',
      '.nlb-msg{margin:8px 0;padding:10px 12px;border-radius:14px;font-size:13px;line-height:20px;color:#0E2A1A;background:#9BE38B}',
      '.nlb-msg.bad{color:#3A0E0E;background:#FF9C9C}'
    ].join('\n');
    document.head.appendChild(s);
  }
  function sheet(name, o) { css(); var h = UI().open(o); h.el.setAttribute('data-nlb', name); return h; }
  function dayText(day) { return '第 ' + day + ' 天 · ' + W.cal(day).text; }
  function say(h, text, bad) { var N = UI(), e = N.el('div', { class: 'nlb-msg' + (bad ? ' bad' : ''), role: bad ? 'alert' : 'status', text: text }); if (h.body.firstChild) h.body.insertBefore(e, h.body.firstChild); else h.body.appendChild(e); }
  function sec(t) { return UI().el('div', { class: 'nlb-sec', text: t }); }

  // 入口：四本冊子
  function openHub() {
    var N = UI(); if (!N) return null;
    var h = sheet('hub', { kick: 'NEON COLLECTION', title: '收藏與紀錄', sub: '' });
    function draw() {
      if (h.closed) return;
      h.clear();
      var s = W.snap();
      h.setTitle('收藏與紀錄', s ? dayText(s.day) : '');
      h.body.appendChild(N.row({ icon: '📚', title: '城市物品圖鑑', sub: '已收集 ' + coll.count() + ' 件', run: function () { openColl('', draw); } }));
      h.body.appendChild(N.row({ icon: '🎨', title: '我的作品', sub: works.count() + ' 件', run: function () { openWorks('', draw); } }));
      h.body.appendChild(N.row({ icon: '🗓️', title: '人生紀錄', sub: life.count() + ' 則', run: function () { openLife(draw); } }));
      h.body.appendChild(N.row({ icon: '🖼️', title: '相簿', sub: album.count() + ' 張', run: function () { openAlbum(draw); } }));
      h.body.appendChild(N.note('這些都跟著存檔走，重新整理之後還在。只會記下真的發生過的事。'));
    }
    draw();
    return h;
  }

  function openColl(cat0, onBack) {
    var N = UI(); if (!N) return null;
    var cur = CATS.indexOf(cat0) >= 0 ? cat0 : '';
    var h = sheet('coll', { kick: 'NEON COLLECTION', title: '城市物品圖鑑', sub: '', back: true, closeLabel: '返回', onClose: function () { if (onBack) onBack(); } });
    function draw() {
      h.clear();
      var all = coll.list(), cnt = {}, rare = {};
      all.forEach(function (c) { cnt[c.cat] = (cnt[c.cat] || 0) + 1; rare[c.rare] = (rare[c.rare] || 0) + 1; });
      h.setTitle('城市物品圖鑑', '已收集 ' + all.length + ' 件');
      h.body.appendChild(N.chips([['', '全部 ' + all.length]].concat(CATS.filter(function (c) { return cnt[c]; }).map(function (c) { return [c, c + ' ' + cnt[c]]; })), cur, function (v) { cur = v; draw(); }));
      var list = (cur ? all.filter(function (c) { return c.cat === cur; }) : all).slice().reverse();
      if (!all.length) { h.body.appendChild(N.p('還沒有收集到東西。在城市裡逛逛、買東西、參加活動，遇到值得留下的就會記在這裡。')); return; }
      h.body.appendChild(N.note('稀有度：' + RARES.filter(function (r) { return rare[r]; }).map(function (r) { return r + ' ' + rare[r]; }).join('・')));
      list.forEach(function (c) {
        var r = N.row({ icon: CAT_ART[c.cat] || '📦', title: c.n, sub: c.cat + ' · 第 ' + c.day + ' 天' + (c.from ? ' · ' + c.from : ''), right: c.rare, run: function () { openCollItem(c); } });
        r.setAttribute('data-id', c.id); h.body.appendChild(r);
      });
    }
    draw();
    return h;
  }
  function openCollItem(c) {
    var N = UI(), h = sheet('coll-item', { kick: c.cat + ' · ' + c.rare, title: c.n, sub: '', back: true, closeLabel: '返回' });
    h.body.appendChild(N.card({ code: 'NEON COLLECTION', title: c.n, state: c.rare, tone: c.rare === '普通' ? 'off' : 'ok', art: CAT_ART[c.cat] || '📦', desc: c.story || '這件東西還沒有留下故事。' }));
    h.body.appendChild(N.kv([['分類', c.cat], ['稀有度', c.rare], ['取得日', dayText(c.day)], ['取得地點', c.from || '沒有紀錄']]));
    return h;
  }

  function openWorks(kind0, onBack) {
    var N = UI(); if (!N) return null;
    var cur = has(KINDS, kind0) ? kind0 : '', msg = null;
    var h = sheet('works', { kick: 'MY WORKS', title: '我的作品', sub: '', back: true, closeLabel: '返回', onClose: function () { if (onBack) onBack(); } });
    function draw() {
      if (h.closed) return;
      h.clear();
      var all = works.list(), cnt = {};
      all.forEach(function (w) { cnt[w.kind] = (cnt[w.kind] || 0) + 1; });
      h.setTitle('我的作品', all.length + ' 件');
      h.body.appendChild(N.chips([['', '全部 ' + all.length]].concat(Object.keys(KINDS).filter(function (k) { return cnt[k]; }).map(function (k) { return [k, KINDS[k] + ' ' + cnt[k]]; })), cur, function (v) { cur = v; draw(); }));
      if (msg) { say(h, msg[0], msg[1]); msg = null; }
      var list = cur ? all.filter(function (w) { return w.kind === cur; }) : all;
      if (!all.length) h.body.appendChild(N.p('還沒有作品。到工作室、教室或家裡動手做一件，完成後會收在這裡。'));
      list.forEach(function (w) {
        var r = N.row({ icon: KIND_ART[w.kind] || '🎨', title: w.n, sub: KINDS[w.kind] + ' · 第 ' + w.day + ' 天' + (w.where ? ' · ' + w.where : ''), right: w.score == null ? '›' : w.score + ' 分', run: function () { openWork(w.id, function (m) { msg = m || null; draw(); }); } });
        r.setAttribute('data-id', w.id); h.body.appendChild(r);
      });
      h.body.appendChild(N.note('每一類最多保存 ' + LIM.works + ' 件；滿了要先刪掉舊的，才能再存新的。'));
    }
    draw();
    return h;
  }
  function openWork(id, onDone) {
    var N = UI(), w = works.get(id); if (!w) return null;
    var out = null;
    var h = sheet('work', { kick: 'MY WORKS · ' + KINDS[w.kind], title: w.n, sub: '', back: true, closeLabel: '返回', onClose: function () { if (onDone) onDone(out); } });
    function draw(m, bad) {
      h.clear();
      w = works.get(id); if (!w) { h.close(); return; }
      h.setTitle(w.n, KINDS[w.kind] + ' · ' + dayText(w.day));
      if (m) say(h, m, bad);
      h.body.appendChild(N.card({ code: KINDS[w.kind], title: w.n, state: w.score == null ? '' : '完成度 ' + w.score + ' 分', art: KIND_ART[w.kind] || '🎨', desc: (w.where ? '在' + w.where + '完成。' : '') + '作品編號 ' + w.id + '。' }));
      h.body.appendChild(sec('幫作品改名'));
      var inp = N.el('input', { class: 'nlb-in', type: 'text', maxlength: String(LIM.name), value: w.n, 'aria-label': '作品名稱', 'data-k': 'name' });
      h.body.appendChild(inp);
      h.body.appendChild(N.btn('存下新名字', function () {
        var v = str(inp.value, LIM.name);
        if (!v) { draw('名字不能是空的。', true); return; }
        if (v === w.n) { draw('名字沒有變。', true); return; }
        if (works.rename(id, v)) draw('改好了：' + v); else draw('沒有改成功，再試一次。', true);
      }, { primary: true, once: false }));
      h.body.appendChild(sec('整理'));
      h.body.appendChild(N.row({ icon: '🗑️', title: '刪除這件作品', sub: '刪掉就沒有了，位置會空出來', run: function () {
        N.choice({ kick: 'MY WORKS', title: '刪除「' + w.n + '」？', text: '刪掉之後不能復原，已經發行或展出的紀錄不會受影響。', choices: [
          { n: '刪除', run: function () { if (works.del(id)) { out = ['已經刪除：' + w.n, false]; h.close(); } else draw('沒有刪成功，再試一次。', true); } },
          { n: '留著', hint: '什麼都不會改變', run: function () {} }
        ] });
      } }));
    }
    draw();
    return h;
  }

  function openLife(onBack) {
    var N = UI(); if (!N) return null;
    var cur = '';
    var h = sheet('life', { kick: 'MY NEON LIFE', title: '人生紀錄', sub: '', back: true, closeLabel: '返回', onClose: function () { if (onBack) onBack(); } });
    function draw() {
      h.clear();
      var all = life.list(), cnt = {};
      all.forEach(function (e) { cnt[e.kind] = (cnt[e.kind] || 0) + 1; });
      h.setTitle('人生紀錄', all.length + ' 則');
      h.body.appendChild(N.chips([['', '全部 ' + all.length]].concat(LIFE.filter(function (k) { return cnt[k]; }).map(function (k) { return [k, k + ' ' + cnt[k]]; })), cur, function (v) { cur = v; draw(); }));
      if (!all.length) { h.body.appendChild(N.p('還沒有紀錄。搬家、第一份工作、完成作品、去旅行……重要的事發生時會自動記在這裡。')); return; }
      var list = (cur ? all.filter(function (e) { return e.kind === cur; }) : all).slice().reverse(), last = 0;
      list.forEach(function (e) {
        if (e.day !== last) { last = e.day; h.body.appendChild(sec(dayText(e.day))); }
        h.body.appendChild(N.el('div', { class: 'nlb-ent' }, [N.el('span', { class: 'tm', text: e.hm }), N.el('span', { class: 'tg', text: e.kind }), N.el('span', { class: 'tx', text: e.text })]));
      });
      h.body.appendChild(N.note('最多保留最近 ' + LIM.life + ' 則，更早的會慢慢被新的取代。'));
    }
    draw();
    return h;
  }

  function openAlbum(onBack) {
    var N = UI(); if (!N) return null;
    var msg = null;
    var h = sheet('album', { kick: 'NEON ALBUM', title: '相簿', sub: '', back: true, closeLabel: '返回', onClose: function () { if (onBack) onBack(); } });
    function draw() {
      if (h.closed) return;
      h.clear();
      var all = album.list();
      h.setTitle('相簿', all.length + ' 張');
      if (msg) { say(h, msg[0], msg[1]); msg = null; }
      if (!all.length) { h.body.appendChild(N.p('還沒有照片。在景點、展覽或活動現場拍一張，就會收進這裡。')); return; }
      var grid = N.el('div', { class: 'nlb-grid' });
      all.forEach(function (p) {
        var b = N.el('button', { class: 'nlb-ph', type: 'button', 'data-id': p.id, 'aria-label': p.n + '，第 ' + p.day + ' 天', onClick: function () { openPhoto(p.id, function (m) { msg = m || null; draw(); }); } }, [N.el('div', { html: thumb(p) }), N.el('span', { text: p.n })]);
        grid.appendChild(b);
      });
      h.body.appendChild(grid);
      h.body.appendChild(N.note('相簿最多 ' + LIM.album + ' 張（目前 ' + all.length + ' 張）。照片是照拍攝當時的地點與光線畫出來的。'));
    }
    draw();
    return h;
  }
  function openPhoto(id, onDone) {
    var N = UI(), p = album.get(id); if (!p) return null;
    var out = null;
    var h = sheet('photo', { kick: 'NEON ALBUM', title: p.n, sub: dayText(p.day) + ' ' + p.hm, back: true, closeLabel: '返回', onClose: function () { if (onDone) onDone(out); } });
    h.body.appendChild(N.el('div', { class: 'nlb-big', html: thumb(p) }));
    h.body.appendChild(N.kv([['名稱', p.n], ['地點', p.where || '沒有紀錄'], ['同行', p.who || '自己一個人'], ['拍攝', dayText(p.day) + ' ' + p.hm]]));
    h.body.appendChild(N.row({ icon: '🗑️', title: '刪除這張照片', sub: '刪掉就沒有了', run: function () {
      N.choice({ kick: 'NEON ALBUM', title: '刪除「' + p.n + '」？', text: '刪掉之後不能復原。', choices: [
        { n: '刪除', run: function () { if (album.del(id)) { out = ['已經刪除：' + p.n, false]; h.close(); } } },
        { n: '留著', hint: '什麼都不會改變', run: function () {} }
      ] });
    } }));
    return h;
  }

  var L = { v: 1, CATS: CATS.slice(), RARES: RARES.slice(), KINDS: KINDS, LIFE: LIFE.slice(), LIM: LIM, coll: coll, works: works, life: life, album: album, stat: stat, open: function () { return openHub(); } };
  G.NeonLib = L;
  W.sys({ id: 'lib', init: function () {}, on: function () {} });
})();
