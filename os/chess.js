/* 餘溫棋藝俱樂部 · 西洋棋 CHESS CLUB —— 介面（os/chess.js）
 *
 * 入口：os/ChessClub.html（data-wos-root 的 #cc）。從桌遊俱樂部的遊戲目錄進來，返回回俱樂部。
 * 檔案：chess-engine.js（規則，自己寫的）、chess-ai.js（棋力，自己寫的）、chess-worker.js（AI 在背景執行緒算）、
 *       chess-3d.js（3D 棋盤，需要時才載入；不能用時改用平面棋盤）、chess-art.js（平面棋子、圖示、配色）、
 *       chess-sfx.js（音效）、chess-lines.js（角色台詞）、chess-train.js（謎題、開局、殘局）、chess.css。
 *       測試：node tools/chess-test/run.js、node tools/chess-test/train.js
 * 公平：合法性一律由規則引擎判斷；角色個性只影響聊天和棋風傾向，AI 看不到任何你看不到的東西。
 * 計時：棋鐘與所有延遲都走自己的時鐘（暫停時停住）；3D 動畫也一起停。
 * 後端：GET /api/characters（kind !== 'npc' 的角色可以當對手）。不寫任何角色記憶。線上對戰、段位競技還沒開放。
 * localStorage（每個身分各一份）：warmth.chess.settings／setup／live（未下完的棋）／stats（戰績與棋譜）
 */
/* global Worker, URL, Blob */
(function () {
  'use strict';
  var W = window.WOS || { live: false, api: function () { return Promise.reject(new Error('offline')); }, back: function () { history.back(); } };
  var E = window.CCEngine, AI = window.CCAI, A = window.CCArt, LN = window.CCLines, TR = window.CCTrain;
  var root = document.getElementById('cc'), viewEl = document.getElementById('ccview');
  var sheetWrap = document.getElementById('ccsheet'), toastEl = document.getElementById('cctoast');
  if (!root || !E || !AI || !A || !LN || !TR) return;
  function SFX() { return window.CCSfx || null; }
  var REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var STOP = { stop: true };

  // ───────── 小工具 ─────────
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return v === undefined ? null : false; } }
  function $(sel, el) { return (el || root).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || root).querySelectorAll(sel)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function hash(s) { s = String(s || ''); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function ic(n) { return A.icon(n); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function chance(p) { return Math.random() < p; }
  var tT = 0;
  function toast(msg, ms) { if (!msg) return; toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2200); }
  function buzz(ms) { if (!SET.haptics) return; try { if (navigator.vibrate) navigator.vibrate(ms || 10); } catch (e) { /* 略過 */ } }
  var VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  var PZH = { p: '兵', n: '馬', b: '象', r: '車', q: '后', k: '王' };
  var SIDE = { w: '白方', b: '黑方' };
  function other(c) { return c === 'w' ? 'b' : 'w'; }
  function dateStr(t) { var d = new Date(t); return d.getFullYear() + '/' + pad2(d.getMonth() + 1) + '/' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }

  // ───────── 設定 ─────────
  var SET_DEF = { sfx: true, vol: 0.85, haptics: true, lines: true, legal: true, autoQueen: false, coords: true, anim: 'full', view: 'auto', skin: 'walnut', flipLocal: false };
  var SET = Object.assign({}, SET_DEF, ls('warmth.chess.settings') || {});
  var KIND = { walnut: 'wood', rose: 'crystal', cathedral: 'stone', neon: 'holo', rabbit: 'porcelain', stars: 'crystal' };
  function saveSet() { ls('warmth.chess.settings', SET); applySet(); }
  function applySet() {
    var sk = A.skin(SET.skin), S2 = SFX();
    if (S2) { try { S2.setEnabled(!!SET.sfx); S2.setVolume(+SET.vol); S2.setKind(KIND[sk.id] || 'wood'); } catch (e) { /* 略過 */ } }
    var vars = { '--cc-bg': sk.bg, '--cc-bg2': sk.bg2, '--cc-ink': sk.ink, '--cc-acc': sk.accent, '--cc-light': sk.light, '--cc-dark': sk.dark, '--cc-frame': sk.frame, '--cc-wf': sk.wf, '--cc-bf': sk.bf };
    Object.keys(vars).forEach(function (k) { root.style.setProperty(k, vars[k]); });
    root.setAttribute('data-skin', sk.id);
    root.classList.toggle('cc-reduce', REDUCE || SET.anim === 'off');
    root.classList.toggle('cc-lite', SET.anim === 'lite');
    try { var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', sk.bg); } catch (e) { /* 略過 */ }
  }
  function sfx(name) { var S2 = SFX(); if (!S2 || !SET.sfx) return; try { S2.play(name); } catch (e) { /* 略過 */ } }
  document.addEventListener('pointerdown', function () { var S2 = SFX(); try { if (S2) S2.unlock(); } catch (e) { /* 略過 */ } }, true);

  // ───────── 等級、棋風、時間 ─────────
  var LVN = [null, '初學者', '入門棋手', '普通棋手', '熟練棋手', '中階棋手', '進階棋手', '高手', '專家', '大師', '極限'];
  function lvTag(lv) { return 'Lv. ' + pad2(lv) + ' · ' + LVN[lv]; }
  var PERS = {}; AI.PERSONAS.forEach(function (p) { PERS[p.id] = p; });
  var PKEY = [
    ['tsundere', /傲嬌|嘴硬|口是心非|不坦率|彆扭/], ['schemer', /腹黑|心機|算計|狡猾|陰險|城府|謀略/], ['gentle', /溫柔|體貼|溫和|治癒|療癒|照顧|善良|暖心/],
    ['kuudere', /三無|冷淡|寡言|無口|高冷|冰山|面無表情|沉默/], ['puppy', /犬系|黏人|熱情|活潑|元氣|小狗|陽光|開朗/], ['wave', /電波|天然|奇特|中二|不可思議|古怪|神秘/],
    ['rational', /理性|邏輯|學者|分析|嚴謹|博士|冷靜|精明/], ['lazy', /慵懶|懶散|佛系|隨性|愛睡|悠閒|懶洋洋/]];
  var PIDS = AI.PERSONAS.map(function (p) { return p.id; });
  function guessPersona(txt, id) { for (var i = 0; i < PKEY.length; i++) if (PKEY[i][1].test(txt || '')) return PKEY[i][0]; return PIDS[hash(id) % PIDS.length]; }
  var TCS = [
    { id: 'bullet', zh: '子彈', note: '1 分', base: 60, inc: 0 }, { id: 'b21', zh: '超快', note: '2+1', base: 120, inc: 1 }, { id: 'b32', zh: '閃電', note: '3+2', base: 180, inc: 2 },
    { id: 'rapid', zh: '快棋', note: '10 分', base: 600, inc: 0 }, { id: 'classic', zh: '標準', note: '30 分', base: 1800, inc: 0 }, { id: 'casual', zh: '休閒', note: '不限時', base: 0, inc: 0 },
    { id: 'custom', zh: '自訂', note: '', base: 0, inc: 0 }];
  function tcOf(st) {
    var t = TCS.filter(function (x) { return x.id === st.tc; })[0] || TCS[3];
    if (t.id === 'custom') return { id: 'custom', zh: '自訂', base: clamp(+st.cMin || 10, 1, 90) * 60, inc: clamp(+st.cInc || 0, 0, 30) };
    return { id: t.id, zh: t.zh, base: t.base, inc: t.inc };
  }
  function tcLabel(tc) { if (!tc || !tc.base) return '不限時'; var m = Math.round(tc.base / 60); return tc.inc ? m + '+' + tc.inc : m + ' 分鐘'; }
  var SETUP_DEF = { opp: 'ai', persona: 'auto', lv: 6, color: 'w', tc: 'rapid', cMin: 10, cInc: 5 };
  var SETUP = Object.assign({}, SETUP_DEF, ls('warmth.chess.setup') || {});
  SETUP.lv = clamp(+SETUP.lv || 6, 1, 10);
  function saveSetup() { ls('warmth.chess.setup', SETUP); }

  // ───────── 戰績 ─────────
  var slots = window.WarmthBoardSave.open('warmth.chess.live', toast);
  var ST_DEF = { games: 0, w: 0, l: 0, d: 0, byLv: {}, best: 0, hist: [], pz: {}, daily: {}, streak: 0, lastDaily: '', lessons: {}, ends: {} };
  var ST = Object.assign({}, ST_DEF, slots.history());
  ['byLv', 'pz', 'daily', 'lessons', 'ends'].forEach(function (k) { if (!ST[k] || typeof ST[k] !== 'object') ST[k] = {}; });
  if (!Array.isArray(ST.hist)) ST.hist = [];
  function saveSt() { return slots.saveHistory(ST); }

  // ───────── 角色 ─────────
  var DATA = { chars: [], loaded: false };
  function loadChars() {
    if (DATA.loaded) return Promise.resolve(DATA.chars);
    if (DATA.pending) return DATA.pending;
    return DATA.pending = W.api('/api/characters').then(function (r) {
      if (!slots.owned()) return;
      var list = Array.isArray(r) ? r : (r && (r.characters || r.items)) || [];
      DATA.chars = list.filter(function (c) { return c && c.id && c.name && c.kind !== 'npc'; }).map(function (c) {
        var d = c.data || {}, txt = [d.persona, d.personality, d.identity, Array.isArray(d.tags) ? d.tags.join(' ') : '', c.desc].filter(Boolean).join(' ');
        return { kind: 'char', id: c.id, name: String(c.name).slice(0, 12), avatar: typeof c.avatar === 'string' ? c.avatar : '', persona: guessPersona(txt, c.id) };
      });
      DATA.loaded = true;
    }).catch(function () { DATA.chars = []; }).then(function () { DATA.pending = null; return DATA.chars; });
  }
  function charById(id) { return DATA.chars.filter(function (c) { return c.id === id; })[0] || null; }
  function hueOf(p) { return hash((p && (p.id || p.name)) || '?') % 360; }
  function avatar(p, cls) {
    var src = p && p.avatar;
    if (src && /^(https?:|data:image\/|\/|\.\.?\/|blob:)/.test(src)) return '<span class="cc-av ' + (cls || '') + '"><img src="' + esc(src) + '" alt="" loading="lazy" decoding="async" draggable="false"></span>';
    if (!p || p.kind === 'ai' || p.kind === 'coach') return '<span class="cc-av ai ' + (cls || '') + '">' + ic(p && p.kind === 'coach' ? 'cap' : 'knight') + '</span>';
    if (p.kind === 'me' || p.kind === 'p2') return '<span class="cc-av me ' + (cls || '') + '">' + A.piece('k', p.color || 'w') + '</span>';
    return '<span class="cc-av ' + (cls || '') + '" style="--h:' + hueOf(p) + '"><b>' + esc((p.name || '?').charAt(0)) + '</b></span>';
  }

  // ═════════════════════════ 暫停得住的時鐘 ═════════════════════════
  var CLK = { off: 0, pausedAt: 0 };
  function clock() { return (CLK.pausedAt || performance.now()) - CLK.off; }
  var TM = { list: [], h: 0, seq: 0 };
  function after(ms, fn) { var t = { at: clock() + Math.max(0, ms), fn: fn, id: ++TM.seq }; TM.list.push(t); arm(); return t.id; }
  function cancel(id) { if (!id) return; TM.list = TM.list.filter(function (x) { return x.id !== id; }); arm(); }
  function clearTimers() { TM.list = []; arm(); }
  function arm() {
    clearTimeout(TM.h); TM.h = 0;
    if (CLK.pausedAt || !TM.list.length) return;
    var nx = Infinity; TM.list.forEach(function (x) { if (x.at < nx) nx = x.at; });
    TM.h = setTimeout(fire, Math.max(0, nx - clock()));
  }
  function fire() {
    var c = clock() + 1, due = TM.list.filter(function (x) { return x.at <= c; });
    TM.list = TM.list.filter(function (x) { return x.at > c; });
    due.sort(function (a, b) { return a.at - b.at || a.id - b.id; }).forEach(function (x) { try { x.fn(); } catch (e) { if (window.console) console.error(e); } });
    arm();
  }
  function clockPause(on) {
    if (on && !CLK.pausedAt) { CLK.pausedAt = performance.now(); arm(); }
    else if (!on && CLK.pausedAt) { CLK.off += performance.now() - CLK.pausedAt; CLK.pausedAt = 0; arm(); }
  }
  function sleep(ms) { return new Promise(function (res) { after(ms, res); }); }
  function wait(p, ms) {
    return new Promise(function (res) {
      var done = false, id = after(ms || 4000, function () { if (!done) { done = true; res(false); } });
      Promise.resolve(p).then(function () { if (!done) { done = true; cancel(id); res(true); } }, function () { if (!done) { done = true; cancel(id); res(false); } });
    });
  }

  // ═════════════════════════ AI：背景執行緒（不能用就在主執行緒算） ═════════════════════════
  var AIW = (function () {
    var w = null, broken = false, seq = 0, pend = {};
    function make() {
      try { w = new Worker('chess-worker.js'); } catch (e) { w = null; broken = true; return; }
      w.onmessage = function (e) {
        var d = e.data || {}, p = pend[d.id]; if (!p) return;
        if (d.progress) { if (p.prog) p.prog(d.progress[0], d.progress[1]); return; }
        delete pend[d.id];
        if (d.ok) p.res(d.result); else p.rej(new Error(d.error || 'AI 錯誤'));
      };
      w.onerror = function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); broken = true; try { w.terminate(); } catch (e) { /* 略過 */ } w = null; var ps = pend; pend = {}; Object.keys(ps).forEach(function (k) { ps[k].rej({ worker: true }); }); };
    }
    function main(cmd, args, prog) {
      return new Promise(function (res, rej) {
        setTimeout(function () {
          try { var a = args.slice(); if (cmd === 'review') a[2] = Object.assign({}, a[2] || {}, { timeMs: Math.min((a[2] && a[2].timeMs) || 80, 80), onProgress: prog }); res(AI[cmd].apply(null, a)); }
          catch (e) { rej(e); }
        }, 30);
      });
    }
    function call(cmd, args, prog) {
      if (!w && !broken) make();
      if (!w) return main(cmd, args, prog);
      return new Promise(function (res, rej) { var id = ++seq; pend[id] = { res: res, rej: rej, prog: prog }; w.postMessage({ id: id, cmd: cmd, args: args }); })
        .catch(function (e) { if (e && e.worker) return main(cmd, args, prog); throw e; });
    }
    function stop() { if (w) { try { w.terminate(); } catch (e) { /* 略過 */ } w = null; } var ps = pend; pend = {}; Object.keys(ps).forEach(function (k) { ps[k].rej(STOP); }); }
    return { call: call, stop: stop };
  })();

  // ═════════════════════════ 畫面共用 ═════════════════════════
  var S = { screen: 'lobby', back: null };
  function show(screen, html) {
    if (!slots.owned()) return;
    requestId++;
    if (screen !== 'game') leaveGame();
    S.screen = screen; root.setAttribute('data-screen', screen);
    viewEl.innerHTML = html; viewEl.scrollTop = 0;
  }
  function topbar(title, sub, right) {
    return '<header class="cc-top"><button class="cc-ib" data-a="back" aria-label="返回">' + ic('back') + '</button><div class="cc-tt"><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div><div class="cc-tr">' + (right || '') + '</div></header>';
  }
  function seg(name, opts, cur, dis) {
    return '<div class="cc-seg" role="radiogroup">' + opts.map(function (o) { var v = o[0], on = String(v) === String(cur), off = dis && dis.indexOf(v) >= 0; return '<button role="radio" aria-checked="' + on + '" class="' + (on ? 'on' : '') + (off ? ' lock' : '') + '" data-set="' + name + '" data-v="' + esc(v) + '"' + (off ? ' aria-disabled="true"' : '') + '>' + esc(o[1]) + (o[2] ? '<small>' + esc(o[2]) + '</small>' : '') + '</button>'; }).join('') + '</div>';
  }
  function tog(name, on, label, note) {
    return '<button class="cc-tog' + (on ? ' on' : '') + '" role="switch" aria-checked="' + !!on + '" data-tog="' + name + '"><span class="cc-tog-t"><b>' + esc(label) + '</b>' + (note ? '<small>' + esc(note) + '</small>' : '') + '</span><i aria-hidden="true"></i></button>';
  }
  var SHEET = null;
  function openSheet(html, ctx) { SHEET = ctx || {}; sheetWrap.innerHTML = html; sheetWrap.hidden = false; requestAnimationFrame(function () { sheetWrap.classList.add('on'); }); }
  function closeSheet() { SHEET = null; sheetWrap.classList.remove('on'); setTimeout(function () { if (!SHEET) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; } }, 260); }
  function sheet(title, body, cls) { return '<div class="cc-sheet ' + (cls || '') + '"><header><b>' + esc(title) + '</b><button class="cc-ib sm" data-a="close" aria-label="關閉">' + ic('close') + '</button></header><div class="cc-sheet-body">' + body + '</div></div>'; }
  function logo() {
    return '<div class="cc-logo" aria-hidden="true"><span class="cc-logo-ring"></span><span class="cc-logo-ring r2"></span><span class="cc-logo-b">' + A.swatch(SET.skin) + '</span><span class="cc-logo-k">' + A.piece('k', 'w') + '</span><span class="cc-logo-q">' + A.piece('q', 'b') + '</span></div>';
  }

  // ═════════════════════════ 大廳 ═════════════════════════
  var requestId = 0;
  function lobby() {
    var state = slots.inspect(), live = state.data, h = '<div class="cc-lobby">' + topbar('西洋棋', '桌遊俱樂部', '<button class="cc-ib" data-a="settings" aria-label="設定">' + ic('gear') + '</button>');
    h += '<section class="cc-hero">' + logo() + '<h1><em>CHESS CLUB</em>西洋棋</h1><p>六十四格裡沒有運氣，只有你和對手的每一個決定。<br>和角色們下一盤，或者先從一道殘局開始。</p></section>';
    if (live) h += '<button class="cc-resume" data-a="resume">' + ic('play') + '<span><b>繼續上一盤</b><small>' + esc((live.cfg.mode === 'local' ? '同裝置對戰' : '對手：' + live.cfg.opp.name + ' · ' + lvTag(live.cfg.opp.lv)) + ' · 第 ' + (Math.floor(live.ucis.length / 2) + 1) + ' 回合') + '</small></span></button>';
    if (state.unavailable) h += '<p class="cc-note" role="alert">無法使用本機儲存空間，離開前請先匯出棋譜。</p>';
    if (state.damaged) h += '<p class="cc-note" role="status">這份棋局讀不了，原存檔已保留。</p>';
    if (state.backup) h += '<button class="cc-row" data-a="recover">' + ic('play') +
      '<span><b>' + (state.backup === '.checkpoint' ? '讀取上次正常存檔' : '繼續另一盤棋') +
      '</b><small>開啟後可接著下，最新進度會自動儲存。</small></span></button>';
    var tc = tcOf(SETUP);
    h += '<div class="cc-main-acts"><button class="cc-big pri" data-a="setup">' + ic('knight') + '<span><b>角色對弈</b><small>和角色一對一 · Lv. 1～10 · 八種棋風</small></span></button>';
    h += '<button class="cc-big" data-a="quick">' + ic('play') + '<span><b>快速開始</b><small>' + esc(lvTag(SETUP.lv) + ' · ' + (tc.base ? tcLabel(tc) : '不限時')) + '</small></span></button>';
    h += '<button class="cc-big" data-a="train">' + ic('puzzle') + '<span><b>棋藝訓練</b><small>每日殘局、戰術謎題、開局教學、殘局練習</small></span></button>';
    h += '<button class="cc-big" data-a="friend">' + ic('users') + '<span><b>好友對戰</b><small>同一台裝置輪流下；線上房間還沒開放</small></span></button>';
    h += '<button class="cc-big off" data-a="ranked" aria-disabled="true">' + ic('trophy') + '<span><b>段位競技</b><small>還沒開放</small></span></button></div>';
    h += '<nav class="cc-sub-acts"><button data-a="rules">' + ic('help') + '<span>規則</span></button><button data-a="records">' + ic('chart') + '<span>戰績與棋譜</span></button><button data-a="skins">' + ic('palette') + '<span>棋盤造型</span></button></nav>';
    h += '<p class="cc-fine">合法性由規則引擎判斷，棋力由餘溫自己寫的引擎計算；角色只負責聊天和表情，看不到任何你看不到的東西。</p></div>';
    show('lobby', h);
  }

  // ═════════════════════════ 角色對弈：設定 ═════════════════════════
  function setupScreen() {
    var tc = tcOf(SETUP), selChar = SETUP.opp !== 'ai' ? charById(SETUP.opp) : null;
    if (SETUP.opp !== 'ai' && !selChar && DATA.loaded) SETUP.opp = 'ai';
    var h = '<div class="cc-doc">' + topbar('角色對弈', 'CHESS CLUB · 經典對弈') + '<div class="cc-scroll">';
    h += '<section class="cc-sec"><h3>對手</h3><div class="cc-opps">';
    h += '<button class="cc-opp' + (SETUP.opp === 'ai' ? ' on' : '') + '" data-opp="ai">' + avatar({ kind: 'ai' }) + '<b>AI 對手</b><small>不聊天也行</small></button>';
    DATA.chars.forEach(function (c) { h += '<button class="cc-opp' + (SETUP.opp === c.id ? ' on' : '') + '" data-opp="' + esc(c.id) + '">' + avatar(c) + '<b>' + esc(c.name) + '</b><small>' + esc(PERS[c.persona].zh) + '</small></button>'; });
    if (!DATA.chars.length) h += '<p class="cc-note">' + (DATA.loaded ? '還沒有可以邀請的角色，先和 AI 對手下吧。' : '正在找角色……') + '</p>';
    h += '</div></section>';
    var curP = SETUP.persona === 'auto' ? (selChar ? selChar.persona : 'rational') : SETUP.persona;
    h += '<section class="cc-sec"><h3>棋風<small>' + (SETUP.persona === 'auto' ? (selChar ? '依角色個性自動決定' : '預設：理性型') : '手動指定') + '</small></h3><div class="cc-pers">';
    h += '<button class="cc-per' + (SETUP.persona === 'auto' ? ' on' : '') + '" data-per="auto"><b>自動</b><small>' + esc(selChar ? '跟著 ' + selChar.name + ' 的個性' : '理性型') + '</small></button>';
    AI.PERSONAS.forEach(function (p) { h += '<button class="cc-per' + (SETUP.persona === p.id ? ' on' : '') + (SETUP.persona === 'auto' && curP === p.id ? ' auto' : '') + '" data-per="' + p.id + '"><b>' + esc(p.zh) + '</b><small>' + esc(p.style) + '</small></button>'; });
    h += '</div><p class="cc-note">' + esc(PERS[curP].note) + '。棋風只改變下法傾向，不會讓棋力變強或變弱。</p></section>';
    h += '<section class="cc-sec"><h3>難度<small>' + esc(lvTag(SETUP.lv)) + '</small></h3><div class="cc-lvs">';
    for (var lv = 1; lv <= 10; lv++) { var L = AI.LEVELS[lv]; h += '<button class="cc-lv' + (SETUP.lv === lv ? ' on' : '') + '" data-lv="' + lv + '"><b>' + pad2(lv) + '</b><span>' + esc(L.zh) + '</span><small>' + L.elo + (lv === 10 ? '+' : '') + '</small></button>'; }
    h += '</div><p class="cc-note">' + esc(AI.LEVELS[SETUP.lv].note) + '。等級分（Elo）是企劃目標，實際棋力還需要和真人對局校準。</p></section>';
    h += '<section class="cc-sec"><h3>執子</h3>' + seg('color', [['w', '白方', '先走'], ['b', '黑方', '後走'], ['r', '隨機']], SETUP.color) + '</section>';
    h += '<section class="cc-sec"><h3>時間<small>' + esc(tc.base ? tcLabel(tc) + (tc.inc ? '（每步加 ' + tc.inc + ' 秒）' : '') : '不限時') + '</small></h3>' + seg('tc', TCS.map(function (t) { return [t.id, t.zh, t.id === 'custom' ? tcLabel(tcOf({ tc: 'custom', cMin: SETUP.cMin, cInc: SETUP.cInc })) : t.note]; }), SETUP.tc);
    if (SETUP.tc === 'custom') h += '<div class="cc-steps"><div class="cc-step"><span>每方時間</span><button data-step="cMin:-1">−</button><b>' + clamp(+SETUP.cMin || 10, 1, 90) + ' 分</b><button data-step="cMin:1">＋</button></div><div class="cc-step"><span>每步加秒</span><button data-step="cInc:-1">−</button><b>' + clamp(+SETUP.cInc || 0, 0, 30) + ' 秒</b><button data-step="cInc:1">＋</button></div></div>';
    h += '</section>';
    h += '<section class="cc-sec"><h3>棋盤<small>' + esc(A.skin(SET.skin).code + ' ' + A.skin(SET.skin).zh) + '</small></h3><div class="cc-skins-row">' + A.SKINS.map(function (s) { return '<button class="cc-skin-mini' + (SET.skin === s.id ? ' on' : '') + '" data-skin="' + s.id + '" aria-label="' + esc(s.zh) + '">' + A.swatch(s.id) + '</button>'; }).join('') + '</div>';
    h += seg('view', [['auto', '自動'], ['3d', '立體'], ['2d', '平面']], SET.view) + '</section>';
    h += '</div><footer class="cc-foot"><button class="cc-btn pri" data-a="start">' + ic('play') + '<span>開始對弈</span></button></footer></div>';
    show('setup', h);
  }
  function buildOpp(st) {
    var c = st.opp !== 'ai' ? charById(st.opp) : null, lv = clamp(+st.lv || 6, 1, 10);
    var per = st.persona !== 'auto' && PERS[st.persona] ? st.persona : (c ? c.persona : 'rational');
    if (c) return { kind: 'char', id: c.id, name: c.name, avatar: c.avatar, persona: per, lv: lv };
    return { kind: 'ai', id: 'ai', name: 'AI 對手', avatar: '', persona: per, lv: lv };
  }
  function startFromSetup() {
    saveSetup();
    var me = SETUP.color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : SETUP.color;
    startGame({ mode: 'ai', opp: buildOpp(SETUP), me: me, tc: tcOf(SETUP), startFen: E.START || null });
  }

  // ═════════════════════════ 棋藝訓練 ═════════════════════════
  function trainScreen() {
    var dp = TR.daily(), done = !!ST.daily[dayKey()];
    var h = '<div class="cc-doc">' + topbar('棋藝訓練', '每天一點點，棋感慢慢長出來') + '<div class="cc-scroll">';
    h += '<button class="cc-daily' + (done ? ' done' : '') + '" data-pz="' + dp.id + '" data-daily="1"><span class="cc-daily-b">' + miniBoard(dp.fen) + '</span><span class="cc-daily-t"><small>每日殘局 · ' + esc(dayKey()) + '</small><b>' + esc(dp.zh) + '</b><i>' + esc(TR.CAT[dp.cat]) + ' · ' + (dp.fen.split(' ')[1] === 'w' ? '白方先走' : '黑方先走') + '</i><em>' + (done ? '今天已完成 ✓' : (ST.streak ? '連續 ' + ST.streak + ' 天' : '開始今天的題目')) + '</em></span></button>';
    h += '<section class="cc-sec"><h3>戰術謎題<small>已解 ' + Object.keys(ST.pz).length + ' / ' + TR.PUZZLES.length + '</small></h3>';
    ['m1', 'm2', 'tac'].forEach(function (cat) {
      h += '<h4>' + esc(TR.CAT[cat]) + '</h4><div class="cc-pzs">';
      TR.PUZZLES.filter(function (p) { return p.cat === cat; }).forEach(function (p, i) { h += '<button class="cc-pz' + (ST.pz[p.id] ? ' done' : '') + '" data-pz="' + p.id + '"><span>' + miniBoard(p.fen) + '</span><b>' + (i + 1) + '. ' + esc(p.zh) + '</b><small>' + (p.fen.split(' ')[1] === 'w' ? '白先' : '黑先') + (ST.pz[p.id] ? ' · 已解' : '') + '</small></button>'; });
      h += '</div>';
    });
    h += '</section><section class="cc-sec"><h3>開局教學<small>照著走一遍，記住每一步在想什麼</small></h3><div class="cc-list">';
    TR.OPENINGS.forEach(function (o) { h += '<button class="cc-row' + (ST.lessons[o.id] ? ' done' : '') + '" data-lesson="' + o.id + '">' + ic('book') + '<span><b>' + esc(o.zh) + ' <em>' + esc(o.en) + '</em></b><small>你執' + (o.side === 'w' ? '白' : '黑') + ' · ' + o.moves.length + ' 步 · ' + esc(o.idea) + '</small></span>' + (ST.lessons[o.id] ? '<i class="cc-ok">' + ic('check') + '</i>' : '') + '</button>'; });
    h += '</div></section><section class="cc-sec"><h3>殘局練習<small>對手用最高等級來守</small></h3><div class="cc-list">';
    TR.ENDGAMES.forEach(function (e) { h += '<button class="cc-row' + (ST.ends[e.id] ? ' done' : '') + '" data-end="' + e.id + '">' + ic('sword') + '<span><b>' + esc(e.zh) + '</b><small>' + (e.goal === 'mate' ? '目標：將死' : '目標：守成和棋') + ' · ' + esc(e.note) + '</small></span>' + (ST.ends[e.id] ? '<i class="cc-ok">' + ic('check') + '</i>' : '') + '</button>'; });
    h += '</div></section></div></div>';
    show('train', h);
  }
  function miniBoard(fen) {
    var rows = String(fen).split(' ')[0].split('/'), sk = A.skin(SET.skin), h = '<svg class="cc-mini" viewBox="0 0 80 80" aria-hidden="true"><rect width="80" height="80" fill="' + sk.light + '"/>';
    for (var r = 0; r < 8; r++) for (var f = 0; f < 8; f++) if ((r + f) % 2) h += '<rect x="' + f * 10 + '" y="' + r * 10 + '" width="10" height="10" fill="' + sk.dark + '"/>';
    rows.forEach(function (row, r) {
      var f = 0;
      row.split('').forEach(function (ch) {
        if (/\d/.test(ch)) { f += +ch; return; }
        var w = ch === ch.toUpperCase(), t = ch.toLowerCase();
        h += '<g transform="translate(' + (f * 10 - 0.75) + ' ' + (r * 10 - 0.55) + ') scale(.115)" fill="' + (w ? sk.wf : sk.bf) + '" stroke="' + (w ? 'rgba(30,18,8,.85)' : 'rgba(255,245,230,.55)') + '" stroke-width="5" stroke-linejoin="round" paint-order="stroke"><path d="' + A.BASE + '"/><path d="' + A.BODY[t] + '"/></g>';
        f++;
      });
    });
    return h + '</svg>';
  }

  // ═════════════════════════ 戰績、造型、規則 ═════════════════════════
  function recordsScreen() {
    var n = ST.games || 0, rate = n ? Math.round(ST.w / n * 100) : 0;
    var h = '<div class="cc-doc">' + topbar('戰績與棋譜', '和 AI、角色的對局') + '<div class="cc-scroll">';
    h += '<div class="cc-stats"><div><b>' + n + '</b><small>對局</small></div><div><b>' + (ST.w || 0) + '</b><small>勝</small></div><div><b>' + (ST.l || 0) + '</b><small>負</small></div><div><b>' + (ST.d || 0) + '</b><small>和</small></div><div><b>' + rate + '%</b><small>勝率</small></div></div>';
    h += '<section class="cc-sec"><h3>各等級<small>' + (ST.best ? '最高擊敗 ' + lvTag(ST.best) : '還沒贏過 AI') + '</small></h3><div class="cc-lvbars">';
    for (var lv = 1; lv <= 10; lv++) { var b = ST.byLv[lv] || [0, 0, 0], t = b[0] + b[1] + b[2]; h += '<div class="cc-lvbar"><span>' + pad2(lv) + '</span><i><em class="w" style="width:' + (t ? b[0] / t * 100 : 0) + '%"></em><em class="d" style="width:' + (t ? b[2] / t * 100 : 0) + '%"></em><em class="l" style="width:' + (t ? b[1] / t * 100 : 0) + '%"></em></i><small>' + (t ? b[0] + '勝 ' + b[1] + '負 ' + b[2] + '和' : '—') + '</small></div>'; }
    h += '</div></section><section class="cc-sec"><h3>訓練<small>謎題 ' + Object.keys(ST.pz).length + ' / ' + TR.PUZZLES.length + ' · 開局 ' + Object.keys(ST.lessons).length + ' / ' + TR.OPENINGS.length + ' · 殘局 ' + Object.keys(ST.ends).length + ' / ' + TR.ENDGAMES.length + '</small></h3>';
    h += '<p class="cc-note">每日殘局' + (ST.streak ? '連續 ' + ST.streak + ' 天' : '還沒開始') + '。</p></section>';
    h += '<section class="cc-sec"><h3>最近的對局<small>保留最近 30 盤</small></h3><div class="cc-list">';
    if (!ST.hist.length) h += '<p class="cc-note">還沒有棋譜。下完一盤之後會出現在這裡，可以復盤或匯出 PGN。</p>';
    ST.hist.forEach(function (x, i) {
      var me = x.mode === 'local' ? null : x.me, res = x.result === '1/2-1/2' ? 'd' : (me ? ((x.result === '1-0') === (me === 'w') ? 'w' : 'l') : (x.result === '1-0' ? 'w' : 'l'));
      var tag = me ? (res === 'w' ? '勝' : res === 'l' ? '負' : '和') : (x.result === '1-0' ? '白勝' : x.result === '0-1' ? '黑勝' : '和');
      h += '<button class="cc-row cc-hist" data-hist="' + i + '"><span class="cc-res-chip ' + res + '">' + tag + '</span><span><b>' + esc(x.mode === 'local' ? '同裝置對戰' : '對 ' + x.opp.name + ' · ' + lvTag(x.opp.lv)) + '</b><small>' + esc(dateStr(x.t) + ' · ' + Math.ceil(x.ucis.length / 2) + ' 回合 · ' + reasonZh(x.reason) + (x.acc && me ? ' · 準確度 ' + x.acc[me] + '%' : '')) + '</small></span>' + ic('next') + '</button>';
    });
    h += '</div></section></div></div>';
    show('records', h);
  }
  function skinsScreen() {
    var h = '<div class="cc-doc">' + topbar('棋盤造型', '六款棋盤與棋子，只換外觀') + '<div class="cc-scroll"><div class="cc-skins">';
    A.SKINS.forEach(function (s) { h += '<button class="cc-skin' + (SET.skin === s.id ? ' on' : '') + '" data-skin="' + s.id + '" style="--sb:' + s.bg + ';--sb2:' + s.bg2 + ';--sa:' + s.accent + '"><span class="cc-skin-pv">' + A.swatch(s.id) + '</span><span class="cc-skin-t"><small>' + s.code + (s.tag ? ' · ' + esc(s.tag) : '') + '</small><b>' + esc(s.zh) + '</b><em>' + esc(s.en) + '</em><i>' + esc(s.note) + '</i></span>' + (SET.skin === s.id ? '<span class="cc-ok">' + ic('check') + '</span>' : '') + '</button>'; });
    h += '</div><p class="cc-note pad">立體棋盤和平面棋盤用同一套配色；不能顯示 3D 的裝置會自動改用平面棋盤。所有造型的棋子大小、形狀都一樣，不影響判讀。</p></div></div>';
    show('skins', h);
  }
  function rulesScreen() {
    var R = [
      ['走法', ['王：往任何方向走一格。', '后：橫、直、斜都可以走任意格數。', '車：橫、直走任意格數。', '象：斜走任意格數。', '馬：走「日」字（直走兩格再橫走一格），可以跳過其他棋子。', '兵：往前走一格；第一次可以走兩格；吃子要斜前方一格。']],
      ['特殊規則', ['王車易位：王和車都還沒動過、中間沒有棋子、王沒有被將軍、經過和到達的格子都沒被攻擊時，王往車的方向走兩格，車跳到王的另一邊。', '吃過路兵：對方的兵一次走兩格、剛好停在你的兵旁邊時，下一步可以把它當成只走一格那樣斜吃。只有緊接著的那一步可以。', '升變：兵走到最後一排，必須變成后、車、象或馬。']],
      ['勝負', ['將軍：王被攻擊。必須立刻解除（移開王、擋住、或吃掉攻擊的子）。', '將死：被將軍而且無法解除——將死對方就贏了。', '認輸、超時也會輸；超時的時候如果對方的子力不足以將死，算和棋。']],
      ['和棋', ['逼和：輪到的一方沒被將軍，卻沒有任何合法的步。', '三次重複：同一個局面（同一方走、同樣的易位和過路兵權利）出現三次。', '五十步：連續五十個回合雙方都沒有吃子、也沒有動兵。', '子力不足：剩下的棋子不可能將死（例如王對王、王對王象、王對王馬）。', '雙方同意和棋。']],
      ['這裡的設計', ['合法的步由規則引擎判斷，AI 和角色都改不了。', '悔棋、提示在練習時隨時可以用；戰績會記下你用了幾次。', '棋鐘在白方走完第一步之後才開始走；切到別的 App 時會自動暫停。']]];
    var h = '<div class="cc-doc">' + topbar('規則', '國際通用的西洋棋規則') + '<div class="cc-scroll cc-rules">';
    R.forEach(function (s) { h += '<section class="cc-sec"><h3>' + esc(s[0]) + '</h3><ul>' + s[1].map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></section>'; });
    h += '</div></div>';
    show('rules', h);
  }
  function settingsSheet() {
    var b = '<div class="cc-set">' + tog('s:sfx', SET.sfx, '音效', '落子、吃子、將軍的聲音') + '<label class="cc-range"><span>音量</span><input type="range" min="0" max="1" step="0.05" value="' + SET.vol + '" data-range="vol"></label>';
    b += tog('s:haptics', SET.haptics, '震動', '支援的裝置才有') + tog('s:lines', SET.lines, '角色台詞', '對手會說話、評論局面') + tog('s:legal', SET.legal, '顯示可以走的格子', '選起棋子時標出合法落點');
    b += tog('s:autoQueen', SET.autoQueen, '兵自動升變為后', '關掉時會讓你選擇') + tog('s:coords', SET.coords, '平面棋盤顯示座標', 'a～h、1～8') + tog('s:flipLocal', SET.flipLocal, '同裝置對戰時自動翻轉', '每走一步棋盤轉向下一位');
    b += '<h4>畫面</h4>' + seg('view', [['auto', '自動'], ['3d', '立體'], ['2d', '平面']], SET.view) + '<h4>動畫</h4>' + seg('anim', [['full', '完整'], ['lite', '精簡'], ['off', '關閉']], SET.anim) + '</div>';
    openSheet(sheet('設定', b), { settings: true });
  }
  function friendSheet() {
    var b = '<div class="cc-list"><button class="cc-row" data-a="local">' + ic('users') + '<span><b>同裝置對戰</b><small>兩個人用這台裝置輪流下 · ' + esc(tcLabel(tcOf(SETUP))) + '</small></span>' + ic('next') + '</button>';
    ['建立私人房間', '輸入邀請碼', '即時線上對戰'].forEach(function (x) { b += '<button class="cc-row off" data-a="online" aria-disabled="true">' + ic('lock') + '<span><b>' + x + '</b><small>還沒開放</small></span></button>'; });
    b += '</div><p class="cc-note">線上對戰需要伺服器同步棋局與棋鐘，開放之前不會顯示任何假的線上資料。</p>';
    openSheet(sheet('好友對戰', b));
  }
  function reasonZh(r) { return { checkmate: '將死', stalemate: '逼和', threefold: '三次重複局面', fifty: '五十步規則', insufficient: '子力不足', resign: '認輸', timeout: '超時', tdraw: '超時（對方子力不足）', agree: '同意和棋', airesign: '對手認輸' }[r] || '—'; }

  // ═════════════════════════ 對局 ═════════════════════════
  var G = null, TOKEN = 0, TICK = 0;
  function alive(tok) { return G && G.token === tok; }
  function swallow(e) { if (e !== STOP && window.console) console.error(e); }
  function ucis() { return G.g.history().map(function (m) { return m.uci; }); }
  function capturedOf(g) { var c = { w: [], b: [] }; g.history().forEach(function (m) { if (m.captured) c[m.color].push(m.captured); }); return c; }
  function matVal(m) { return m.p + 3 * m.n + 3 * m.b + 5 * m.r + 9 * m.q; }
  function lastPair(g) { var m = g.lastMove(); return m ? [m.from, m.to] : null; }
  function checkSq(g) { return g.inCheck() ? g.kingSquare(g.turn()) : null; }
  function cpOf(r) { return r.mate != null ? (r.mate > 0 ? 1500 : -1500) : clamp(r.score, -1500, 1500); }

  // cfg：{ mode:'ai'|'local'|'puzzle'|'lesson'|'drill', opp, me, tc, startFen, puzzle, lesson, drill, daily }
  function startGame(cfg, saved, selection) {
    if (!slots.owned()) return;
    requestId++;
    var playable = !cfg.fromHist && ['ai','local','drill'].includes(cfg.mode);
    var slot = playable && slots.begin(selection);
    if (playable && !slot) return;
    var fen = cfg.startFen || null, g;
    try { g = E.game(fen || undefined); if (saved) saved.ucis.forEach(function (u) { if (!g.move(u)) throw new Error('棋譜壞了'); }); }
    catch (e) {
      slots.reject(selection);
      toast('讀不了這盤棋，原存檔已保留。');
      if (!G) lobby();
      return;
    }
    leaveGame();
    var tc = cfg.tc && cfg.tc.base ? cfg.tc : { id: 'casual', zh: '休閒', base: 0, inc: 0 };
    G = { slot: slot, token: ++TOKEN, cfg: cfg, mode: cfg.mode, g: g, startFen: g.startFen(), me: cfg.me || 'w', opp: cfg.opp || null, tc: tc,
      clk: saved && saved.clk ? { w: saved.clk.w, b: saved.clk.b } : { w: tc.base * 1000, b: tc.base * 1000 }, turnAt: clock(), warned: {}, tickSec: -1,
      sel: null, pendDesel: false, busy: false, thinking: false, over: false, result: null, paused: false,
      undos: saved ? saved.undos || 0 : 0, hints: saved ? saved.hints || 0 : 0, drawCool: 0, evalAI: null, evalBook: true, lineCool: 0, moodAt: 0, resignN: 0,
      t0: saved ? saved.t0 || Date.now() : Date.now(), board: null, is3d: false, pz: null, ls: null, rv: null, review: null, idleId: 0 };
    if (G.mode === 'local') { G.me = 'w'; G.opp = { kind: 'p2', name: '玩家二', color: 'b' }; }
    if (G.mode === 'puzzle') G.pz = { p: cfg.puzzle, step: 0, miss: 0, solved: false, hint: 0, daily: !!cfg.daily };
    if (G.mode === 'lesson') G.ls = { o: cfg.lesson, step: 0, miss: 0, done: false };
    renderGame();
    var tok = G.token;
    mountBoard().then(function () {
      if (!alive(tok)) return;
      startTick();
      if (G.mode === 'puzzle') return puzzleIntro();
      if (G.mode === 'lesson') return lessonNext();
      if (G.mode === 'drill') bubble(cfg.drill.note + '\n' + cfg.drill.tip, 'coach');
      if (saved && slot) {
        // The last move may already be durable while its animation or
        // the history write was interrupted.
        var status = G.g.status();
        if (status.over || saved.pending) { endGame(status.over ? status : saved.pending); return; }
      }
      if (saved && !cfg.fromHist) { paint(); if (G.mode === 'ai' || G.mode === 'drill') bubble('棋局接著下。輪到' + (G.g.turn() === G.me ? '你' : G.opp.name) + '了。', 'sys'); }
      else if (G.mode === 'ai') say(G.me === 'w' ? 'greet_w' : 'greet_b', null, 1, true);
      else if (G.mode === 'local') bubble('同裝置對戰：白方先走。走完一步把裝置交給對方。', 'sys');
      paint();
      if (aiToMove()) aiTurn(); else armIdle();
    }).catch(swallow);
  }
  function leaveGame() {
    if (!G) return;
    if (G.board && G.board.dispose) try { G.board.dispose(); } catch (e) { /* 略過 */ }
    AIW.stop(); stopTick(); clearTimers();
    if (G.paused) { clockPause(false); }
    G = null; root.classList.remove('cc-3d', 'cc-2d', 'cc-paused');
  }
  function aiSide() { return G.mode === 'ai' || G.mode === 'drill' ? other(G.me) : null; }
  function aiToMove() { return !!G && !G.over && !!aiSide() && G.g.turn() === aiSide(); }
  function humanTurn() {
    if (!G || G.over || G.busy || G.paused || G.mode === 'review') return false;
    if (G.mode === 'local') return true;
    if (G.mode === 'puzzle') return !G.pz.solved && !G.pz.auto && G.g.turn() === G.me;
    if (G.mode === 'lesson') return !G.ls.done && !G.ls.auto && G.g.turn() === G.me;
    return G.g.turn() === G.me && !G.thinking;
  }
  function subTitle() {
    if (!G) return '';
    if (G.mode === 'review') return '復盤分析' + (G.rv && G.rv.data && G.cfg.mode !== 'local' ? ' · 你的準確度 ' + G.rv.data.accuracy[G.me] + '%' : '');
    if (G.mode === 'puzzle') return (G.pz.daily ? '每日殘局' : '戰術謎題') + ' · ' + G.pz.p.zh;
    if (G.mode === 'lesson') return '開局教學 · ' + G.ls.o.zh;
    if (G.mode === 'drill') return '殘局練習 · ' + G.cfg.drill.zh;
    if (G.mode === 'local') return '同裝置對戰 · ' + (G.tc.base ? tcLabel(G.tc) : '不限時');
    return '經典對弈 · ' + (G.tc.base ? tcLabel(G.tc) : '不限時');
  }
  function renderGame() {
    var h = '<div class="cc-game" data-mode="' + G.mode + '">';
    h += '<header class="cc-hud"><button class="cc-ib" data-a="pause" aria-label="暫停">' + ic(G.mode === 'ai' || G.mode === 'local' || G.mode === 'drill' ? 'pause' : 'back') + '</button><div class="cc-tt"><b class="cc-brand">CHESS CLUB</b><small id="ccsub">' + esc(subTitle()) + '</small></div>';
    h += '<div class="cc-tr"><button class="cc-ib" data-a="flip" aria-label="翻轉棋盤">' + ic('flip') + '</button><button class="cc-ib" data-a="view" aria-label="切換立體或平面">' + ic('cube') + '</button><button class="cc-ib" data-a="mute" aria-label="音效">' + ic(SET.sfx ? 'sound' : 'mute') + '</button></div></header>';
    h += '<div class="cc-play"><section class="cc-col">';
    h += '<div class="cc-pl opp" id="ccopp"></div><div class="cc-bubwrap"><div class="cc-bub" id="ccbub" hidden><p></p></div></div>';
    h += '<div class="cc-stagewrap"><div class="cc-stage" id="ccstage"></div><div class="cc-fx" id="ccfx"></div><button class="cc-recenter" data-a="recenter" hidden>' + ic('refresh') + '回到正面</button><div class="cc-veil" id="ccveil"><span class="cc-spin"></span><b>正在擺棋盤……</b></div></div>';
    h += '<div class="cc-pl me" id="ccme"></div><div class="cc-strip" id="ccstrip"></div><nav class="cc-acts" id="ccacts"></nav>';
    h += '</section><aside class="cc-side"><div class="cc-side-h"><b>棋譜</b><small id="ccsideinfo"></small></div><div class="cc-moves" id="ccmoves"></div></aside></div></div>';
    show('game', h);
    layoutMode();
  }

  // ── 3D 或平面棋盤 ──
  function boardSide() { return G.mode === 'local' && SET.flipLocal ? G.g.turn() : G.me; }
  function mountBoard() {
    var host = $('#ccstage'), tok = G.token, veil = $('#ccveil');
    var bg = G.mode === 'review' && G.rv && G.rv.g ? G.rv.g : G.g;
    var opts = { skin: SET.skin, side: G.board ? G.board.side : (G.keepSide || boardSide()), pieces: bg.pieces(), captured: capturedOf(bg), coords: SET.coords, onSlow: function () { toast('畫面有點吃力，已經降低畫質'); } };
    var done = function (ctl, is3d) {
      G.board = ctl; G.is3d = is3d; root.classList.toggle('cc-3d', is3d); root.classList.toggle('cc-2d', !is3d);
      ctl.on('tap', onTap); ctl.on('land', onLand); ctl.on('layout', function () { var b = $('.cc-recenter'); if (b && G && G.board) b.hidden = !G.board.userMoved; });
      ctl.mark({ last: lastPair(bg), check: checkSq(bg) });
      if (veil) veil.classList.add('off');
    };
    var use2D = function (why) {
      if (!alive(tok)) return;
      if (G.board && G.board.dispose) try { G.board.dispose(); } catch (e) { /* 略過 */ }
      host.innerHTML = '';
      done(board2D(host, opts), false);
      if (why) toast(why, 2600);
    };
    if (SET.view === '2d') { use2D(); return Promise.resolve(); }
    var t = null;
    return import('./chess-3d.js').then(function (mod) {
      if (!alive(tok)) throw STOP;
      var C3 = (mod && mod.default) || window.CC3D;
      if (!C3 || !C3.supported) throw new Error('nogl');
      t = C3.mount(host, opts);
      return wait(t.ready, 20000);
    }).then(function (ok) {
      if (!alive(tok)) { if (t) t.dispose(); throw STOP; }
      if (!ok) throw new Error('timeout');
      done(t, true);
    }).catch(function (e) {
      if (e === STOP) throw e;
      if (t) try { t.dispose(); } catch (er) { /* 略過 */ }
      use2D(SET.view === '3d' ? '這台裝置顯示不了立體棋盤，先用平面棋盤' : '');
    });
  }
  function remountBoard() {
    if (!G) return;
    var host = $('#ccstage'), veil = $('#ccveil');
    if (G.board) { G.keepSide = G.board.side; try { G.board.dispose(); } catch (e) { /* 略過 */ } }
    G.board = null; if (host) host.innerHTML = ''; if (veil) veil.classList.remove('off');
    G.busy = true;
    var tok = G.token;
    mountBoard().then(function () {
      if (!alive(tok)) return; G.busy = false;
      var g = G.mode === 'review' && G.rv && G.rv.g ? G.rv.g : G.g;
      G.board.set(g.pieces(), { captured: capturedOf(g), last: lastPair(g), check: checkSq(g) });
      if (G.mode === 'review') reviewShow(); paint();
    }).catch(swallow);
  }

  // ═════════════════════════ 平面棋盤（和 3D 同一套介面） ═════════════════════════
  var FILES = 'abcdefgh';
  function board2D(host, o) {
    var side = o.side === 'b' ? 'b' : 'w', sk = A.skin(o.skin), dead = false, L = { tap: [], land: [], layout: [] };
    var emit = function (t, a) { (L[t] || []).forEach(function (f) { try { f(a); } catch (e) { swallow(e); } }); };
    var wrap = document.createElement('div'); wrap.className = 'cc-b2wrap';
    var bd = document.createElement('div'); bd.className = 'cc-b2' + (sk.glass ? ' glass' : '') + (sk.holo ? ' holo' : '');
    bd.innerHTML = '<div class="cc-b2-sq"></div><div class="cc-b2-mk"><i class="mk last"></i><i class="mk last"></i><i class="mk check"></i><i class="mk sel"></i><i class="mk hint"></i><i class="mk hint"></i></div><div class="cc-b2-dots"></div><div class="cc-b2-pcs"></div><div class="cc-b2-caps"><span class="w"></span><span class="b"></span></div>';
    wrap.appendChild(bd); host.appendChild(wrap);
    var sqEl = bd.querySelector('.cc-b2-sq'), mk = bd.querySelectorAll('.mk'), dotsEl = bd.querySelector('.cc-b2-dots'), pcsEl = bd.querySelector('.cc-b2-pcs');
    var pieces = [];
    function cr(sq) { var f = FILES.indexOf(sq[0]), r = +sq[1] - 1; return side === 'w' ? [f, 7 - r] : [7 - f, r]; }
    function sqAt(c, r) { if (c < 0 || c > 7 || r < 0 || r > 7) return null; return side === 'w' ? FILES[c] + (8 - r) : FILES[7 - c] + (r + 1); }
    function tf(sq) { var p = cr(sq); return 'translate(' + p[0] * 100 + '%,' + p[1] * 100 + '%)'; }
    function drawSquares() {
      var h = '';
      for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) {
        var sq = sqAt(c, r), f = FILES.indexOf(sq[0]), rk = +sq[1], dark = (f + rk) % 2 === 1 ? 0 : 1;
        h += '<i class="' + (dark ? 'd' : 'l') + '">' + (o.coords !== false && c === 0 ? '<em class="rk">' + rk + '</em>' : '') + (o.coords !== false && r === 7 ? '<em class="fl">' + sq[0] + '</em>' : '') + '</i>';
      }
      sqEl.innerHTML = h;
    }
    function mkPiece(q) { var el = document.createElement('div'); el.className = 'cc-p2'; el.innerHTML = A.piece(q.type, q.color); el.style.transform = tf(q.sq); pcsEl.appendChild(el); return { el: el, type: q.type, color: q.color, sq: q.sq }; }
    function at(sq) { for (var i = 0; i < pieces.length; i++) if (pieces[i].sq === sq) return pieces[i]; return null; }
    function put(el, sq) { if (!sq) { el.style.display = 'none'; return; } el.style.display = ''; el.style.transform = tf(sq); }
    var lastM = null, checkM = null, selM = null, hintM = [null, null];
    function set(list, opt) {
      opt = opt || {};
      pcsEl.innerHTML = ''; pieces = [];
      (list || []).forEach(function (q) { pieces.push(mkPiece(q)); });
      select(null); mark({ last: opt.last || null, check: opt.check || null });
    }
    function select(sq, targets) {
      selM = sq || null; put(mk[3], selM);
      pieces.forEach(function (p) { p.el.classList.toggle('lift', !!sq && p.sq === sq); });
      var h = '';
      (targets || []).forEach(function (t) { h += '<i class="' + (t.capture ? 'ring' : 'dot') + '" style="transform:' + tf(t.sq) + '"></i>'; });
      dotsEl.innerHTML = h;
    }
    function mark(m) {
      if ('last' in m) { lastM = m.last || null; put(mk[0], lastM && lastM[0]); put(mk[1], lastM && lastM[1]); }
      if ('check' in m) { checkM = m.check || null; put(mk[2], checkM); }
    }
    var hintTo = 0;
    function hint(from, to) { hintM = [from, to]; put(mk[4], from); put(mk[5], to); clearTimeout(hintTo); hintTo = setTimeout(function () { put(mk[4], null); put(mk[5], null); }, 2800); }
    function anim(el, ms) { el.style.transition = REDUCE || SET.anim === 'off' ? 'none' : 'transform ' + ms + 'ms cubic-bezier(.22,1,.36,1), opacity .2s'; }
    function move(mv) {
      var p = at(mv.from); select(null);
      if (!p) return Promise.resolve();
      var dragged = p.el.classList.contains('drag');
      p.el.classList.remove('drag'); p.el.style.left = ''; p.el.style.top = '';
      var flags = mv.flags || '', capSq = flags.indexOf('e') >= 0 ? mv.epCapture : (mv.captured ? mv.to : null), victim = capSq ? at(capSq) : null;
      var ms = dragged ? 120 : 250;
      if (victim) { pieces.splice(pieces.indexOf(victim), 1); setTimeout(function () { victim.el.classList.add('gone'); setTimeout(function () { if (victim.el.parentNode) victim.el.parentNode.removeChild(victim.el); }, 260); }, ms * 0.75); }
      p.sq = mv.to; anim(p.el, ms); p.el.style.transform = tf(mv.to);
      if (mv.rookFrom) { var rk = at(mv.rookFrom); if (rk) { rk.sq = mv.rookTo; setTimeout(function () { anim(rk.el, 220); rk.el.style.transform = tf(mv.rookTo); }, 90); } }
      return new Promise(function (res) {
        setTimeout(function () {
          if (dead) { res(); return; }
          if (mv.promotion) { p.type = mv.promotion; p.el.innerHTML = A.piece(mv.promotion, mv.color); p.el.classList.remove('pop'); void p.el.offsetWidth; p.el.classList.add('pop'); }
          emit('land', { capture: !!victim, castle: /[kq]/.test(flags), promotion: !!mv.promotion, check: !!mv.check });
          mark({ last: [mv.from, mv.to] });
          res();
        }, (REDUCE || SET.anim === 'off' ? 0 : ms) + (mv.rookFrom ? 140 : 20));
      });
    }
    function sparkle(sq) {
      if (!sq) return;
      var s = document.createElement('div'); s.className = 'cc-b2-spark'; s.style.transform = tf(sq); s.innerHTML = '<i></i><i></i><i></i><i></i><i></i><i></i>';
      bd.appendChild(s); setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 1400);
    }
    function flip(sd) {
      side = sd === 'b' ? 'b' : 'w'; drawSquares();
      pieces.forEach(function (p) { anim(p.el, 0); p.el.style.transform = tf(p.sq); });
      mark({ last: lastM, check: checkM }); select(selM);
      bd.classList.remove('turn'); void bd.offsetWidth; bd.classList.add('turn');
      return Promise.resolve();
    }
    function mate(ksq) { var p = at(ksq); if (p) p.el.classList.add('mated'); return new Promise(function (r) { setTimeout(r, 900); }); }
    // 點選與拖曳：按下就算點一次；拖到別的格子放開再算一次
    var drag = null;
    function sqFromPt(x, y) { var rc = bd.getBoundingClientRect(); if (!rc.width) return null; return sqAt(Math.floor((x - rc.left) / rc.width * 8), Math.floor((y - rc.top) / rc.height * 8)); }
    bd.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      var sq = sqFromPt(e.clientX, e.clientY); if (!sq) return;
      emit('tap', { sq: sq, phase: 'down' });
      var p = at(sq);
      if (p && selM === sq) { drag = { p: p, x: e.clientX, y: e.clientY, on: false, id: e.pointerId, from: sq }; try { bd.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ } }
      else drag = { p: null, from: sq, id: e.pointerId };
    });
    bd.addEventListener('pointermove', function (e) {
      if (!drag || !drag.p || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.on && dx * dx + dy * dy < 36) return;
      if (!drag.on) { drag.on = true; drag.p.el.classList.add('drag'); anim(drag.p.el, 0); }
      var rc = bd.getBoundingClientRect(), s = rc.width / 8, k = bd.offsetWidth ? rc.width / bd.offsetWidth : 1;
      drag.p.el.style.transform = 'translate(' + ((e.clientX - rc.left) / k - s / k / 2) + 'px,' + ((e.clientY - rc.top) / k - s / k / 2) + 'px) scale(1.12)';
    });
    function endDrag(e, cancelIt) {
      if (!drag || e.pointerId !== drag.id) return;
      var d = drag; drag = null;
      var sq = cancelIt ? null : sqFromPt(e.clientX, e.clientY);
      if (d.on) { emit('tap', { sq: sq && sq !== d.from ? sq : null, phase: 'drop' }); if (d.p.el.classList.contains('drag')) { d.p.el.classList.remove('drag'); anim(d.p.el, 160); d.p.el.style.transform = tf(d.p.sq); } }
      else if (sq === d.from) emit('tap', { sq: sq, phase: 'up' });
    }
    bd.addEventListener('pointerup', function (e) { endDrag(e, false); });
    bd.addEventListener('pointercancel', function (e) { endDrag(e, true); });
    // 大小：取容器較短的一邊
    function fit() {
      if (dead) return;
      var w = host.clientWidth, h = host.clientHeight, s = Math.floor(Math.max(120, Math.min(w, h) - 12));
      wrap.style.width = s + 'px'; wrap.style.height = s + 'px'; emit('layout');
    }
    var ro = null; try { ro = new ResizeObserver(fit); ro.observe(host); } catch (e) { window.addEventListener('resize', fit); }
    drawSquares(); set(o.pieces, {}); fit();
    return {
      ready: Promise.resolve(true), get userMoved() { return false; }, get side() { return side; },
      set: set, select: select, move: move, mark: mark, hint: hint, sparkle: sparkle, flip: flip, mate: mate, home: function () { return Promise.resolve(); },
      toScreen: function (sq) { var rc = bd.getBoundingClientRect(), p = cr(sq); return { x: rc.left + (p[0] + 0.5) * rc.width / 8, y: rc.top + (p[1] + 0.5) * rc.height / 8, visible: true }; },
      on: function (t, cb) { (L[t] = L[t] || []).push(cb); return function () { L[t] = L[t].filter(function (f) { return f !== cb; }); }; },
      pause: function () {}, resize: fit, stats: function () { return { flat: true }; },
      dispose: function () { dead = true; try { if (ro) ro.disconnect(); else window.removeEventListener('resize', fit); } catch (e) { /* 略過 */ } L = { tap: [], land: [], layout: [] }; if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }
    };
  }

  // ═════════════════════════ 畫面更新 ═════════════════════════
  function fmtClock(ms) {
    if (ms == null) return '—';
    ms = Math.max(0, ms);
    if (ms < 10000) return '0:0' + (Math.floor(ms / 100) / 10).toFixed(1);
    var s = Math.ceil(ms / 1000);
    return Math.floor(s / 60) + ':' + pad2(s % 60);
  }
  function running() { return G && G.tc.base > 0 && !G.over && G.g.ply() >= 1 && G.mode !== 'review'; }
  function remaining(c) { var v = G.clk[c]; if (running() && G.g.turn() === c) v -= clock() - G.turnAt; return v; }
  function capsHTML(list, color) {
    var order = { q: 0, r: 1, b: 2, n: 3, p: 4 };
    return list.slice().sort(function (a, b) { return order[a] - order[b]; }).map(function (t) { return A.piece(t, color, 'mini'); }).join('');
  }
  function plCard(c) {
    var g = G.mode === 'review' && G.rv && G.rv.g ? G.rv.g : G.g, caps = capturedOf(g), mt = g.material(), diff = matVal(mt[c]) - matVal(mt[other(c)]);
    var local = G.cfg.mode === 'local', coach = G.cfg.mode === 'puzzle' || G.cfg.mode === 'lesson', isOpp = !local && c !== G.me, p, name, sub;
    if (local) { p = { kind: c === 'w' ? 'me' : 'p2', color: c }; name = c === 'w' ? '玩家一' : '玩家二'; sub = SIDE[c]; }
    else if (isOpp && coach) { p = { kind: 'coach' }; name = '棋藝教練'; sub = SIDE[c]; }
    else if (isOpp) { p = G.opp || { kind: 'ai' }; name = p.name || 'AI 對手'; sub = lvTag(p.lv) + (p.kind === 'char' ? ' · ' + PERS[p.persona].zh : ''); }
    else { p = { kind: 'me', color: c }; name = '玩家'; sub = SIDE[c]; }
    var st = '';
    if (G.mode === 'review') { var d = G.rv && G.rv.data; st = d ? '準確度 ' + d.accuracy[c] + '%' : '分析中'; }
    else if (G.over) st = G.result && G.result.winner === c ? '勝利' : G.result && G.result.winner ? '' : '和棋';
    else if (g.turn() === c) st = G.thinking ? '思考中' : (g.inCheck() ? '被將軍！' : (isOpp ? '輪到對方' : '等待落子'));
    var turn = !G.over && G.mode !== 'review' && g.turn() === c;
    var clk = G.tc.base ? '<div class="cc-clock' + (turn && running() ? ' run' : '') + '" data-c="' + c + '">' + fmtClock(remaining(c)) + '</div>' : '';
    return '<div class="cc-pl-in' + (turn ? ' turn' : '') + (G.thinking && turn ? ' think' : '') + '">' + avatar(p, 'md') + '<div class="cc-pl-t"><b>' + esc(name) + ' <small>' + esc(sub) + '</small></b><span class="cc-pl-s">' + esc(st) + (G.thinking && turn ? '<i class="cc-dots"><i></i><i></i><i></i></i>' : '') + '</span><span class="cc-caps">' + capsHTML(caps[c], other(c)) + (diff > 0 ? '<em>+' + diff + '</em>' : '') + '</span></div>' + clk + '</div>';
  }
  function paint() {
    if (!G || S.screen !== 'game') return;
    var mc = G.board ? G.board.side : (G.cfg.mode === 'local' ? 'w' : G.me), oc = other(mc);
    var oe = $('#ccopp'), me = $('#ccme');
    if (oe) oe.innerHTML = plCard(oc);
    if (me) me.innerHTML = plCard(mc);
    var sub = $('#ccsub'); if (sub) sub.textContent = subTitle();
    paintMoves(); paintActs();
  }
  function paintClocks() {
    if (!G || !G.tc.base) return;
    $$('.cc-clock').forEach(function (el) {
      var c = el.getAttribute('data-c'), v = remaining(c);
      el.textContent = fmtClock(v);
      el.classList.toggle('low', v < 10000 && G.tc.base >= 60);
      el.classList.toggle('run', running() && G.g.turn() === c);
    });
  }
  function moveList() {
    if (G.mode === 'review' && G.rv) return G.rv.list;
    return G.g.history();
  }
  function paintMoves() {
    var list = moveList(), sp = G.startFen.split(' '), num = +sp[5] || 1, black = sp[1] === 'b', cur = G.mode === 'review' && G.rv ? G.rv.idx : list.length;
    var data = G.mode === 'review' && G.rv && G.rv.data ? G.rv.data.moves : null;
    var rows = '', strip = '';
    var row = null;
    list.forEach(function (m, k) {
      var cls = data && data[k] ? data[k].cls : '', badge = cls ? '<i class="cc-cls ' + cls + '">' + esc(A.CLS[cls].sym) + '</i>' : '';
      var cell = '<button class="cc-mv' + (k + 1 === cur ? ' cur' : '') + '" data-ply="' + (k + 1) + '">' + esc(m.san) + badge + '</button>';
      if (!black) { row = '<div class="cc-mvrow"><span>' + num + '.</span>' + cell; strip += '<span class="cc-sn">' + num + '.</span>'; }
      else { if (row == null) row = '<div class="cc-mvrow"><span>' + num + '…</span><i class="cc-mv nil"></i>'; row += cell + '</div>'; rows += row; row = null; num++; }
      strip += cell;
      black = !black;
    });
    if (row != null) rows += row + '</div>';
    var mv = $('#ccmoves'), st = $('#ccstrip');
    if (mv) { mv.innerHTML = rows || '<p class="cc-empty">還沒有任何一步</p>'; var c1 = mv.querySelector('.cur'); if (c1) c1.scrollIntoView({ block: 'nearest' }); else mv.scrollTop = mv.scrollHeight; }
    if (st) { st.innerHTML = strip || '<span class="cc-empty">開局</span>'; var c2 = st.querySelector('.cur'); st.scrollLeft = c2 ? c2.offsetLeft - st.clientWidth / 2 : st.scrollWidth; }
    var info = $('#ccsideinfo'); if (info) info.textContent = list.length ? Math.ceil(list.length / 2) + ' 回合' : '';
  }
  function act1(a, icn, label, dis, cls) { return '<button class="cc-act' + (cls ? ' ' + cls : '') + '" data-a="' + a + '"' + (dis ? ' disabled' : '') + '>' + ic(icn) + '<span>' + esc(label) + '</span></button>'; }
  function paintActs() {
    var el = $('#ccacts'); if (!el || !G) return;
    var h = '', ply = G.g.ply(), over = G.over;
    if (G.mode === 'review') {
      var rv = G.rv, n = rv ? rv.list.length : 0, i = rv ? rv.idx : 0;
      h = act1('rvfirst', 'first', '開頭', !i) + act1('rvprev', 'prev', '上一步', !i) + act1('rvnext', 'next', '下一步', i >= n) + act1('rvlast', 'last', '最後', i >= n) + act1('rvbest', 'star', '最佳著', !i || !rv.data) + act1('rvretry', 'refresh', '重試', !canRetry());
    } else if (G.mode === 'puzzle') {
      var P = G.pz;
      h = act1('pzhint', 'bulb', '提示', P.solved || P.auto) + act1('pzreset', 'refresh', '重來', P.auto) + act1('pzshow', 'eye', '看答案', P.solved || P.auto) + act1('pznext', 'next', '下一題', false, P.solved ? 'pri' : '');
    } else if (G.mode === 'lesson') {
      var Ls = G.ls;
      h = act1('lshint', 'bulb', '提示', Ls.done || Ls.auto) + act1('lsreset', 'refresh', '重來', Ls.auto) + act1('lsplay', 'knight', '從這裡下', !Ls.done) + act1('lsnext', 'next', '下一課', false, Ls.done ? 'pri' : '');
    } else if (over) {
      h = act1('result', 'trophy', '結果', false, 'pri') + act1('review', 'chart', '復盤', !G.g.ply()) + act1('again', 'refresh', '再來一盤') + act1('pgn', 'download', '棋譜', !G.g.ply()) + act1('lobby', 'back', '大廳');
    } else {
      var canUndo = G.mode === 'local' ? ply > 0 : ply >= (G.g.turn() === G.me ? 2 : 1) && ply > 0;
      if (G.mode === 'local') h = act1('undo', 'undo', '悔棋', !canUndo) + act1('hint', 'bulb', '提示') + act1('flip', 'flip', '翻轉') + act1('draw', 'draw', '求和', ply < 2) + act1('resign', 'flag', '認輸', ply < 1);
      else if (G.mode === 'drill') h = act1('undo', 'undo', '悔棋', !canUndo) + act1('hint', 'bulb', '提示', G.g.turn() !== G.me) + act1('drillreset', 'refresh', '重來') + act1('resign', 'flag', '放棄');
      else h = act1('undo', 'undo', '悔棋', !canUndo) + act1('hint', 'bulb', '提示', G.g.turn() !== G.me) + act1('chat', 'chat', '聊天', !SET.lines) + act1('draw', 'draw', '求和', ply < 2 || G.drawCool > ply) + act1('resign', 'flag', '認輸');
    }
    el.innerHTML = h;
  }

  // ── 台詞氣泡 ──
  var bubT = 0;
  function bubble(text, kind, ms) {
    var el = $('#ccbub'); if (!el || !text) return;
    el.hidden = false; el.className = 'cc-bub ' + (kind || 'opp');
    var p = el.querySelector('p'); p.textContent = text;
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    clearTimeout(bubT);
    var keep = kind === 'coach' || kind === 'sys' && G && (G.mode === 'puzzle' || G.mode === 'lesson');
    if (!keep) bubT = setTimeout(function () { el.classList.remove('on'); }, ms || clamp(3600 + text.length * 70, 4200, 9000));
  }
  function say(ev, vars, p, force) {
    if (!G || G.mode !== 'ai' || !SET.lines) return false;
    if (!force && (G.lineCool > 0 || !chance(p == null ? 1 : p))) return false;
    var t = LN.line(G.opp.persona, ev, vars); if (!t) return false;
    bubble(t, 'opp'); G.lineCool = 2;
    return true;
  }
  function evalText(cpAI) {
    var me = -cpAI;
    if (Math.abs(cpAI) >= 1400) return me > 0 ? '你已經有殺棋了' : '我這邊有殺棋了';
    if (Math.abs(me) < 40) return '局面差不多平衡';
    var pawns = (Math.abs(me) / 100).toFixed(1);
    return me > 0 ? '你大概領先 ' + pawns + ' 個兵' : '我這邊大概好 ' + pawns + ' 個兵';
  }

  // ── 棋鐘 ──
  function startTick() { stopTick(); TICK = setInterval(tick, 200); }
  function stopTick() { if (TICK) clearInterval(TICK); TICK = 0; }
  function tick() {
    if (!G || G.paused || G.over) return;
    if (!G.tc.base || !running()) return;
    var c = G.g.turn(), v = remaining(c);
    paintClocks();
    var mine = G.mode === 'local' || c === G.me;
    if (mine && G.tc.base >= 60) {
      if (v < 10000 && !G.warned[c]) { G.warned[c] = 1; sfx('low'); buzz(30); }
      var sec = Math.ceil(v / 1000);
      if (v < 5000 && v > 0 && sec !== G.tickSec) { G.tickSec = sec; sfx('tick'); }
    }
    if (v <= 0) flag(c);
  }
  function spendTime(mover, plyBefore) {
    if (!G.tc.base) { G.turnAt = clock(); return; }
    if (plyBefore >= 1) { G.clk[mover] -= clock() - G.turnAt; G.clk[mover] += G.tc.inc * 1000; }
    if (G.clk[mover] > 10000) G.warned[mover] = 0;
    G.turnAt = clock();
  }
  function canMate(c) { var m = G.g.material()[c]; return m.p + m.r + m.q > 0 || m.n + m.b >= 2; }
  function flag(c) {
    if (!G || G.over) return;
    G.clk[c] = 0; paintClocks();
    var o = other(c);
    if (!canMate(o)) endGame({ result: '1/2-1/2', reason: 'tdraw' });
    else endGame({ result: o === 'w' ? '1-0' : '0-1', reason: 'timeout' });
    if (G && G.mode === 'ai') say(c === G.me ? 'flag_me' : 'flag_ai', null, 1, true);
  }
  function armIdle() {
    if (!G || G.mode !== 'ai') return;
    cancel(G.idleId);
    G.idleId = after(G.tc.base ? 50000 : 75000, function () { if (G && !G.over && G.g.turn() === G.me && !G.thinking) say('idle', null, 0.8); });
  }

  // ═════════════════════════ 下棋 ═════════════════════════
  function targetsOf(sq) {
    var seen = {}, out = [];
    G.g.moves({ square: sq }).forEach(function (m) { if (seen[m.to]) return; seen[m.to] = 1; out.push({ sq: m.to, capture: !!m.captured }); });
    return out;
  }
  function selectSq(sq) {
    G.sel = sq; G.pendDesel = false;
    G.board.select(sq, sq && SET.legal ? targetsOf(sq) : []);
    if (sq) sfx('select');
  }
  // 3D：{ 單一個 sq 字串 }；平面：{ sq, phase:'down'|'up'|'drop' }
  function onTap(ev) {
    if (!G || !G.board) return;
    var sq = ev && typeof ev === 'object' ? ev.sq : ev, phase = ev && typeof ev === 'object' ? ev.phase : 'tap';
    if (G.mode === 'review') return;
    if (!humanTurn()) {
      if (phase !== 'up' && phase !== 'drop' && sq && !G.over && G.g.get(sq) && G.mode !== 'review') { if (G.thinking) toast('對手還在想，等一下喔', 1200); }
      return;
    }
    var turn = G.g.turn(), pc = sq ? G.g.get(sq) : null;
    if (phase === 'up') { if (G.pendDesel && sq === G.sel) { selectSq(null); } G.pendDesel = false; return; }
    if (phase === 'drop') { if (G.sel && sq) tryMove(G.sel, sq); return; }
    if (G.sel && sq && sq !== G.sel && targetsOf(G.sel).some(function (t) { return t.sq === sq; })) { tryMove(G.sel, sq); return; }
    if (pc && pc.color === turn) {
      if (sq === G.sel) { if (phase === 'tap') selectSq(null); else G.pendDesel = true; return; }
      selectSq(sq); return;
    }
    if (G.sel) { if (pc || sq) { selectSq(null); if (pc && sq) sfx('illegal'); } }
  }
  function tryMove(from, to) {
    var ms = G.g.moves({ square: from }).filter(function (m) { return m.to === to; });
    if (!ms.length) { sfx('illegal'); selectSq(null); return; }
    if (ms[0].promotion && ms.length > 1 && !SET.autoQueen) { promoSheet(from, to); return; }
    userMove({ from: from, to: to, promotion: ms[0].promotion ? 'q' : undefined });
  }
  function promoSheet(from, to) {
    var c = G.g.turn(), b = '<div class="cc-promo">';
    ['q', 'r', 'b', 'n'].forEach(function (t) { b += '<button data-promo="' + t + '">' + A.piece(t, c) + '<b>' + PZH[t] + '</b></button>'; });
    b += '</div>';
    openSheet(sheet('兵升變', b, 'cc-sheet-promo'), { promo: { from: from, to: to } });
  }
  function userMove(m) {
    if (!humanTurn()) return;
    cancel(G.idleId);
    play(m).then(function (mv) {
      if (!mv || !G) return;
      if (G.mode === 'puzzle') return puzzleAfter(mv);
      if (G.mode === 'lesson') return lessonAfter(mv);
      if (G.over) return;
      if (G.mode === 'local') { if (SET.flipLocal) flipTo(G.g.turn()); return; }
      if (aiToMove()) aiTurn();
    }).catch(swallow);
  }
  // 走一步（人或 AI 都走這裡）：規則引擎先判斷，再演動畫
  function play(m) {
    var g = G.g, tok = G.token, mover = g.turn(), plyBefore = g.ply();
    var mv = g.move(m);
    if (!mv) { sfx('illegal'); return Promise.resolve(null); }
    spendTime(mover, plyBefore);
    if (G.slot) save();  // Persist a legal move before waiting for the board animation.
    G.sel = null; G.busy = true;
    if (G.lineCool > 0) G.lineCool--;
    buzz(mv.captured ? 16 : 8);
    paint();
    return wait(G.board ? G.board.move(mv) : null, 3000).then(function () {
      if (!alive(tok)) throw STOP;
      G.busy = false;
      var st = g.status(), real = G.mode === 'ai' || G.mode === 'local' || G.mode === 'drill';
      if (G.board) G.board.mark({ check: st.check ? g.kingSquare(g.turn()) : null });
      if (st.check && !st.over) { checkFx(g.kingSquare(g.turn())); }
      if (st.over && real) endGame({ result: st.result, reason: st.reason });
      paint();
      return mv;
    });
  }
  function onLand(o) {
    if (o.promotion) sfx('promote');
    else if (o.castle) sfx('castle');
    else if (o.capture) sfx('capture');
    else sfx('move');
    if (o.check) setTimeout(function () { sfx('check'); }, 90);
  }
  function fxAt(sq, cls, html, ms) {
    var fx = $('#ccfx'), wrapEl = $('.cc-stagewrap'); if (!fx || !wrapEl || !G || !G.board) return;
    var p = G.board.toScreen(sq); if (!p || p.visible === false) return;
    var rc = wrapEl.getBoundingClientRect(), k = wrapEl.offsetWidth ? rc.width / wrapEl.offsetWidth : 1;
    var el = document.createElement('div'); el.className = 'cc-fxi ' + cls; el.innerHTML = html;
    el.style.left = ((p.x - rc.left) / k) + 'px'; el.style.top = ((p.y - rc.top) / k) + 'px';
    fx.appendChild(el); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, ms || 1500);
  }
  function checkFx(ksq) { fxAt(ksq, 'check', '<b>將軍</b>', 1300); }
  function starFx(sq, label) { fxAt(sq, 'star', ic('star') + '<b>' + esc(label || '好棋') + '</b>', 1700); if (G && G.board) G.board.sparkle(sq); sfx('sparkle'); }
  function flipTo(side) { if (!G || !G.board) return; if (G.board.side === side) return; G.board.flip(side); paint(); }

  // ── AI 的回合 ──
  function aiTurn() {
    if (!aiToMove()) return;
    var tok = G.token, ply = G.g.ply(), fen = G.g.fen(), lv = G.opp.lv, cfg = AI.LEVELS[lv].cfg, per = G.opp.persona;
    G.thinking = true; paint();
    var budget = cfg.timeMs;
    if (G.tc.base) budget = Math.round(clamp(Math.min(budget, G.clk[aiSide()] / 35 + G.tc.inc * 700), 60, budget));
    var fast = G.tc.base && G.tc.base <= 180;
    var minD = fast ? 160 + Math.random() * 260 : 520 + Math.random() * 760 + (per === 'lazy' ? 420 : per === 'puppy' ? -220 : 0) + (ply < 2 ? 380 : 0);
    if (SET.anim === 'off') minD *= 0.5;
    var t0 = clock(), thinkId = after(2100, function () { if (alive(tok) && G.thinking && G.g.ply() === ply) say('think', null, 0.45); });
    AIW.call('think', [fen, { level: lv, persona: per, history: ucis(), startFen: G.startFen, timeMs: budget }]).then(function (r) {
      if (!alive(tok) || G.g.ply() !== ply || G.over) return;
      return sleep(Math.max(0, minD - (clock() - t0))).then(function () {
        if (!alive(tok) || G.g.ply() !== ply || G.over) return;
        cancel(thinkId);
        if (!r || !r.uci) { G.thinking = false; paint(); return; }
        // 這麼差了就認輸（高等級、不是犬系）
        var cp = cpOf(r);
        G.resignN = cp <= -1400 ? G.resignN + 1 : 0;
        if (G.mode === 'ai' && G.resignN >= 3 && lv >= 4 && per !== 'puppy' && ply > 30) { G.thinking = false; say('resign', null, 1, true); endGame({ result: aiSide() === 'w' ? '0-1' : '1-0', reason: 'airesign' }); return; }
        var react = reactToUser(r);
        G.thinking = false;
        G.evalAI = cp; G.evalBook = !!r.book;
        return play(r.uci).then(function (mv) {
          if (!mv || !G || G.over) return;
          if (!react) afterAiLine(mv, r);
          armIdle();
        });
      });
    }).catch(function (e) {
      if (e === STOP || !alive(tok) || G.g.ply() !== ply) return;
      swallow(e);
      var ms = G.g.moves(); if (!ms.length) return;
      G.thinking = false; toast('AI 出了點狀況，這步先隨便走');
      play(ms[Math.floor(Math.random() * ms.length)].uci).catch(swallow);
    });
  }
  // AI 想完之後，先評論你剛剛那一步（分數都是 AI 自己的觀點）
  function reactToUser(r) {
    if (G.mode !== 'ai') return false;
    var last = G.g.lastMove(); if (!last || last.color !== G.me) return false;
    var s1 = cpOf(r), e0 = G.evalAI, delta = e0 == null || G.evalBook || r.book ? null : s1 - e0;
    if (delta != null && delta <= -220 && !(last.captured && VAL[last.captured] >= 3)) { starFx(last.to, delta <= -400 ? '精彩' : '好棋'); return say('good', null, 0.85, true); }
    if (last.captured && VAL[last.captured] >= 3 && (delta == null || delta < 150)) return say('lost', null, 0.6);
    if (delta != null && delta >= 260 && G.g.ply() > 6) return say('blunder', null, 0.75);
    if (delta != null && delta <= -120) return say('good', null, 0.5);
    if (last.check) return say('checked', null, 0.45);
    return false;
  }
  function afterAiLine(mv, r) {
    if (mv.check) { say('check', null, 0.6); return; }
    if (mv.captured && VAL[mv.captured] >= 3) { say('capture', null, 0.5); return; }
    if (mv.flags && /[kq]/.test(mv.flags)) { say('castle', null, 0.4); return; }
    if (mv.promotion) { say('promote', null, 0.9); return; }
    var cp = cpOf(r), ply = G.g.ply();
    if (ply - G.moodAt >= 12 && Math.abs(cp) >= 320) { if (say(cp > 0 ? 'ahead' : 'behind', null, 0.45)) G.moodAt = ply; }
  }

  // ── 悔棋、提示、聊天、求和、認輸 ──
  function undo() {
    if (!G || G.over || G.busy || G.mode === 'review') return;
    var g = G.g, n;
    if (G.mode === 'local') n = 1;
    else if (G.thinking) n = 1;
    else n = g.turn() === G.me ? 2 : 1;
    if (g.ply() < n) { if (g.ply() >= 1 && G.mode !== 'local' && g.turn() === G.me) { toast('對手先走的那一步不能悔'); } return; }
    if (G.thinking) { AIW.stop(); G.thinking = false; }
    for (var i = 0; i < n; i++) g.undo();
    G.undos++; G.sel = null; G.turnAt = clock(); G.evalAI = null; G.evalBook = true; G.resignN = 0;
    G.board.set(g.pieces(), { captured: capturedOf(g), last: lastPair(g), check: checkSq(g) });
    sfx('move'); save();
    if (G.mode === 'ai') say('undo', null, 0.7, true);
    if (G.mode === 'local' && SET.flipLocal) flipTo(g.turn());
    paint();
    if (aiToMove()) aiTurn(); else armIdle();
  }
  function hintMove() {
    if (!G || G.over || G.busy || G.thinking) return;
    if (G.mode !== 'local' && G.g.turn() !== G.me) return;
    var tok = G.token, ply = G.g.ply();
    toast('正在幫你看……', 1200);
    AIW.call('hint', [G.g.fen(), { history: ucis(), startFen: G.startFen, timeMs: 900 }]).then(function (r) {
      if (!alive(tok) || G.g.ply() !== ply || !r || !r.best) return;
      G.hints++; save(); sfx('hint');
      G.board.hint(r.best.slice(0, 2), r.best.slice(2, 4));
      toast('提示：' + r.bestSan, 2600);
      say('hint', { best: r.bestSan }, 0.5);
    }).catch(function (e) { if (e !== STOP) toast('提示暫時算不出來'); });
  }
  function chatSheet() {
    var b = '<div class="cc-chats">' + LN.CHAT.map(function (c) { return '<button class="cc-chatq" data-chat="' + c.id + '">' + ic('chat') + '<span>' + esc(c.zh) + '</span></button>'; }).join('') + '</div><p class="cc-note">聊天不會影響棋局；對手只用自己的評估回答你。</p>';
    openSheet(sheet('和 ' + (G.opp.kind === 'char' ? G.opp.name : 'AI 對手') + ' 聊天', b));
  }
  function chat(id) {
    closeSheet();
    if (!G || G.mode !== 'ai') return;
    var vars = {};
    if (id === 'eval') vars.eval = evalText(G.evalAI == null ? 0 : G.evalAI);
    var t = LN.line(G.opp.persona, 'chat_' + id, vars);
    if (t) { bubble(t, 'opp'); sfx('select'); }
  }
  function offerDraw() {
    if (!G || G.over || G.busy) return;
    if (G.mode === 'local') { openSheet(sheet('求和', '<p class="cc-p">' + SIDE[G.g.turn()] + '想要和棋。' + SIDE[other(G.g.turn())] + '同意嗎？</p><div class="cc-btns"><button class="cc-btn" data-a="close">不同意</button><button class="cc-btn pri" data-a="drawyes">同意和棋</button></div>')); return; }
    var ply = G.g.ply(); if (ply < 2 || G.drawCool > ply) return;
    var cp = G.evalAI == null ? 0 : G.evalAI, per = G.opp.persona, yes;
    if (ply < 16) yes = cp <= -300;
    else if (per === 'puppy' || per === 'tsundere') yes = cp <= -250;
    else if (per === 'lazy') yes = cp <= 60;
    else if (per === 'gentle') yes = cp <= 25 || (Math.abs(cp) < 60 && ply >= 50);
    else yes = cp <= -120 || (Math.abs(cp) <= 35 && ply >= 50);
    if (!canMate(aiSide())) yes = true;
    G.drawCool = ply + 10;
    if (yes) { say('draw_yes', null, 1, true); endGame({ result: '1/2-1/2', reason: 'agree' }); }
    else { if (!say('draw_no', null, 1, true)) toast('對手拒絕了和棋'); paint(); }
  }
  function resignSheet() {
    if (!G || G.over) return;
    var who = G.mode === 'local' ? SIDE[G.g.turn()] : '你';
    var t = G.mode === 'drill' ? '放棄這個殘局？' : who + '確定要認輸嗎？';
    openSheet(sheet(G.mode === 'drill' ? '放棄' : '認輸', '<p class="cc-p">' + esc(t) + '</p><div class="cc-btns"><button class="cc-btn" data-a="close">繼續下</button><button class="cc-btn danger" data-a="resignyes">' + (G.mode === 'drill' ? '放棄' : '認輸') + '</button></div>'));
  }
  function resign() {
    closeSheet();
    if (!G || G.over) return;
    var loser = G.mode === 'local' ? G.g.turn() : G.me;
    endGame({ result: loser === 'w' ? '0-1' : '1-0', reason: 'resign' });
  }

  // ═════════════════════════ 結束 ═════════════════════════
  function endGame(res) {
    if (!G || G.over) return;
    var tok = G.token;
    G.over = true; G.thinking = false; G.busy = false; AIW.stop(); cancel(G.idleId);
    var winner = res.result === '1-0' ? 'w' : res.result === '0-1' ? 'b' : null;
    G.result = { result: res.result, reason: res.reason, winner: winner, t: Date.now() };
    var outcome = G.mode === 'local' ? (winner ? 'win' : 'draw') : (winner ? (winner === G.me ? 'win' : 'lose') : 'draw');
    G.result.outcome = outcome;
    paint();
    if (G.mode === 'ai') {
      if (res.reason !== 'airesign' && res.reason !== 'timeout' && res.reason !== 'tdraw' && res.reason !== 'agree') say(outcome === 'win' ? 'lose' : outcome === 'lose' ? 'win' : 'draw', null, 1, true);
    }
    if (G.slot) { G.unsettled = true; settle(); }
    var mate = res.reason === 'checkmate';
    var p = mate ? wait(G.board.mate(G.g.kingSquare(G.g.turn())), 3200) : sleep(res.reason === 'resign' ? 200 : 650);
    after(mate ? 250 : 0, function () { if (alive(tok)) sfx(outcome === 'win' ? 'win' : outcome === 'lose' ? 'lose' : 'draw'); });
    startReview();
    p.then(function () { if (alive(tok) && S.screen === 'game') resultSheet(); });
  }
  // Store the outcome before starting the review. If storage fills up,
  // either a pending result or the same open board can complete the write.
  function settle() {
    if (!G || !G.unsettled) return true;
    if (!slots.current(G.slot)) return false;
    if (!G.recorded) {
      if (!G.pendingSaved) G.pendingSaved = save({result:G.result.result, reason:G.result.reason});
      if (!slots.current(G.slot) || record() === false) return false;
      G.recorded = true;
    }
    if (!slots.finish(G.slot)) return false;
    G.unsettled = false;
    return true;
  }
  function record() {
    if (G.mode !== 'ai' && G.mode !== 'local' && G.mode !== 'drill') return;
    var r = G.result;
    if (G.mode === 'drill') {
      var d = G.cfg.drill, ok = d.goal === 'mate' ? r.outcome === 'win' : r.result === '1/2-1/2';
      r.drillOk = ok; if (ok) { ST.ends[d.id] = Date.now(); return saveSt(); }
      return;
    }
    if (G.g.ply() < 1) return;
    if (ST.hist.some(function (item) { return item.gameId === G.slot.id; })) return saveSt();
    if (G.mode === 'ai') {
      ST.games++; var lv = G.opp.lv, b = ST.byLv[lv] || [0, 0, 0];
      if (r.outcome === 'win') { ST.w++; b[0]++; if (lv > (ST.best || 0)) ST.best = lv; } else if (r.outcome === 'lose') { ST.l++; b[1]++; } else { ST.d++; b[2]++; }
      ST.byLv[lv] = b;
    }
    ST.hist.unshift({ gameId: G.slot.id, t: Date.now(), mode: G.mode, me: G.me, opp: G.mode === 'ai' ? { kind: G.opp.kind, id: G.opp.id, name: G.opp.name, persona: G.opp.persona, lv: G.opp.lv } : null,
      result: r.result, reason: r.reason, ucis: ucis(), startFen: G.startFen, tc: G.tc.base ? tcLabel(G.tc) : '不限時', undos: G.undos, hints: G.hints, acc: null });
    if (ST.hist.length > 30) ST.hist.length = 30;
    G.histT = ST.hist[0].t;
    return saveSt();
  }
  // 結束後在背景算復盤（準確度、每一步的分類）
  function startReview() {
    if (!G || G.g.ply() < 1) return;
    var tok = G.token, list = ucis(), n = list.length, tm = n <= 60 ? 220 : n <= 120 ? 130 : 80;
    G.rv = { data: null, p: 0, list: G.g.history(), idx: n, err: null };
    AIW.call('review', [G.startFen, list, { timeMs: tm }], function (i, total) { if (alive(tok) && G.rv) { G.rv.p = i / total; var el = $('#ccrvp'); if (el) el.textContent = '分析中 ' + Math.round(G.rv.p * 100) + '%'; } }).then(function (d) {
      if (!alive(tok) || !G.rv) return;
      G.rv.data = d;
      var hx = G.histT && ST.hist.filter(function (x) { return x.t === G.histT; })[0]; if (hx) { hx.acc = d.accuracy; saveSt(); }
      var el = $('#ccrvp'); if (el) el.outerHTML = accHTML();
      if (G.mode === 'review') { paint(); reviewShow(); }
    }).catch(function (e) { if (e !== STOP && G && G.rv) { G.rv.err = true; var el = $('#ccrvp'); if (el) el.textContent = '分析失敗'; } });
  }
  function accHTML() {
    var d = G.rv && G.rv.data; if (!d) return '';
    var c = G.mode === 'local' ? null : G.me, cnt = d.counts[c || 'w'];
    if (!c) return '<div class="cc-acc2"><span>白方 <b>' + d.accuracy.w + '%</b></span><span>黑方 <b>' + d.accuracy.b + '%</b></span></div>';
    return '<div class="cc-acc"><b>' + d.accuracy[c] + '<small>%</small></b><span>準確度</span><div class="cc-cnts">' + ['brilliant', 'best', 'good', 'inaccuracy', 'mistake', 'blunder'].map(function (k) { return '<i style="--c:' + A.CLS[k].color + '"><em>' + A.CLS[k].sym + '</em>' + cnt[k] + '<small>' + A.CLS[k].zh + '</small></i>'; }).join('') + '</div></div>';
  }
  var MOOD = { win: ['不甘心', '下次再來'], lose: ['得意', '好開心'], draw: ['握手言和', '平分秋色'] };
  function resultSheet() {
    if (!G || !G.result) return;
    var r = G.result, o = r.outcome, b = '';
    var title = G.mode === 'local' ? (r.winner ? SIDE[r.winner] + '勝' : '和棋') : G.mode === 'drill' ? (r.drillOk ? '練習完成' : '再試一次') : (o === 'win' ? '勝利' : o === 'lose' ? '惜敗' : '和棋');
    var cls = G.mode === 'drill' ? (r.drillOk ? 'win' : 'lose') : o;
    b += '<div class="cc-res ' + cls + '"><div class="cc-res-ring"></div>';
    if (G.mode === 'ai') b += '<div class="cc-res-av">' + avatar(G.opp, 'lg') + '<span class="cc-mood">' + esc(G.opp.name + ' · ' + MOOD[o][hash(G.opp.id + r.t) % 2]) + '</span></div>';
    else b += '<div class="cc-res-av">' + A.piece('k', r.winner || 'w', 'res') + '</div>';
    b += '<h2>' + esc(title) + '</h2><p class="cc-res-why">' + esc(reasonZh(r.reason) + ' · ' + Math.ceil(G.g.ply() / 2) + ' 回合' + (G.mode === 'drill' ? ' · ' + G.cfg.drill.zh : '')) + '</p>';
    var bl = $('#ccbub p'); if (G.mode === 'ai' && bl && bl.textContent && $('#ccbub').classList.contains('on')) b += '<blockquote>' + esc(bl.textContent) + '</blockquote>';
    b += '<div class="cc-res-stats"><div><b>' + G.g.ply() + '</b><small>步數</small></div><div><b>' + durStr(r.t - G.t0) + '</b><small>用時</small></div><div><b>' + G.undos + '</b><small>悔棋</small></div><div><b>' + G.hints + '</b><small>提示</small></div></div>';
    if (G.g.ply()) b += G.rv && G.rv.data ? accHTML() : '<div class="cc-acc wait" id="ccrvp">' + (G.rv && G.rv.err ? '分析失敗' : '分析中 ' + Math.round(((G.rv && G.rv.p) || 0) * 100) + '%') + '</div>';
    b += '<div class="cc-btns"><button class="cc-btn" data-a="review"' + (G.g.ply() ? '' : ' disabled') + '>' + ic('chart') + '<span>復盤分析</span></button><button class="cc-btn pri" data-a="again">' + ic('refresh') + '<span>' + (G.mode === 'drill' ? '再練一次' : '再來一盤') + '</span></button></div>';
    b += '<div class="cc-btns sub"><button class="cc-btn ghost" data-a="pgn"' + (G.g.ply() ? '' : ' disabled') + '>' + ic('download') + '<span>匯出棋譜</span></button><button class="cc-btn ghost" data-a="lobby">' + ic('back') + '<span>回大廳</span></button><button class="cc-btn ghost" data-a="close">' + ic('eye') + '<span>看棋盤</span></button></div></div>';
    openSheet('<div class="cc-sheet cc-sheet-res">' + b + '</div>', { result: true });
  }
  function durStr(ms) { var s = Math.round(ms / 1000), m = Math.floor(s / 60); return m >= 60 ? Math.floor(m / 60) + ':' + pad2(m % 60) + ':' + pad2(s % 60) : m + ':' + pad2(s % 60); }
  function again() {
    closeSheet();
    if (!G) { lobby(); return; }
    var cfg = G.cfg;
    if (G.mode === 'drill' || G.mode === 'local') { startGame(cfg); return; }
    if (G.mode === 'ai') { var c2 = Object.assign({}, cfg); if (SETUP.color === 'r') c2.me = Math.random() < 0.5 ? 'w' : 'b'; c2.startFen = cfg.retry ? cfg.startFen : null; c2.retry = false; startGame(c2); return; }
    lobby();
  }

  // ═════════════════════════ 存檔 ═════════════════════════
  function save(pending) {
    if (!G || !G.slot || (G.over && !pending) || G.mode === 'review') return true;
    var mover = G.g.turn(), clk = { w: G.clk.w, b: G.clk.b };
    if (running()) clk[mover] = remaining(mover);
    clk.w = Math.max(0,clk.w); clk.b = Math.max(0,clk.b);
    var cfg = Object.assign({}, G.cfg);
    if (cfg.opp) cfg.opp = {kind:cfg.opp.kind, id:cfg.opp.id, name:cfg.opp.name, persona:cfg.opp.persona, lv:cfg.opp.lv};
    return slots.save(G.slot, {v:1, cfg:cfg, ucis:ucis(), clk:clk, undos:G.undos,
      hints:G.hints, t0:G.t0, t:Date.now(), pending:pending});
  }
  function resume(backup) {
    var selection = slots.select(backup);
    if (!selection) { lobby(); return; }
    var L = selection.data, id = ++requestId;
    // The board itself is local. Only a custom portrait needs the roster.
    var ready = L.cfg.opp && L.cfg.opp.kind === 'char' ? loadChars() : Promise.resolve();
    ready.then(function () {
      if (id !== requestId || S.screen !== 'lobby') return;
      var cfg = L.cfg;
      if (cfg.opp && cfg.opp.kind === 'char') {
        var c = charById(cfg.opp.id); if (c) cfg.opp.avatar = c.avatar;
      }
      startGame(cfg, L, selection);
    });
  }
  function saveAndLeave() {
    if (settle() && save()) { lobby(); return; }
    if (!G.paused) pause(true, false);
    openSheet(sheet('進度尚未儲存',
      '<p class="cc-p">棋盤會留在這個視窗。若其他視窗有新進度，這一盤不會蓋掉它。</p>' +
      '<button class="cc-row" data-a="quit">重試儲存並離開</button>' +
      (G.over ? '<button class="cc-row" data-a="result">返回結算</button>' :
        '<button class="cc-row" data-a="unpause">繼續下棋</button>') +
      '<button class="cc-row" data-a="leave-unsaved">放棄本視窗未儲存的進度</button>'), {pause:true});
  }

  // ═════════════════════════ 暫停 ═════════════════════════
  function pause(on, sheetToo) {
    if (!G) return;
    if (on) {
      if (!G.paused && G.mode !== 'review' && !G.over) { G.paused = true; clockPause(true); root.classList.add('cc-paused'); if (G.board) G.board.pause(true); save(); }
      if (sheetToo) pauseSheet();
    } else {
      if (G.paused) { G.paused = false; clockPause(false); root.classList.remove('cc-paused'); if (G.board) G.board.pause(false); }
    }
  }
  function pauseSheet() {
    if (!G) return;
    var timed = G.tc.base > 0 && (G.mode === 'ai' || G.mode === 'local' || G.mode === 'drill') && !G.over;
    var b = '<p class="cc-p">' + (timed ? '棋鐘已經停住。' : '') + (G.mode === 'ai' || G.mode === 'local' || G.mode === 'drill' ? '離開會自動存檔，回到大廳可以繼續。' : '') + '</p><div class="cc-list">';
    if (!G.over && G.mode !== 'review') b += '<button class="cc-row" data-a="unpause">' + ic('play') + '<span><b>繼續</b></span></button>';
    b += '<button class="cc-row" data-a="rulesmini">' + ic('help') + '<span><b>規則速覽</b></span></button><button class="cc-row" data-a="settings">' + ic('gear') + '<span><b>設定</b></span></button>';
    if (G.mode === 'ai' || G.mode === 'local' || G.mode === 'drill') b += '<button class="cc-row" data-a="restart">' + ic('refresh') + '<span><b>重新開始</b><small>這一盤不記錄</small></span></button>';
    b += '<button class="cc-row" data-a="quit">' + ic('back') + '<span><b>' + (G.mode === 'puzzle' || G.mode === 'lesson' || G.mode === 'review' ? '回到上一頁' : '離開棋局') + '</b></span></button></div>';
    openSheet(sheet(G.over || G.mode === 'review' ? '選單' : '暫停', b), { pause: true });
  }

  // ═════════════════════════ 復盤 ═════════════════════════
  function enterReview() {
    closeSheet();
    if (!G || !G.rv) return;
    if (!G.rv.data && !G.rv.err) { toast('還在分析，好了就會標上每一步的評價', 2400); }
    G.mode = 'review'; G.rv.idx = G.rv.list.length;
    G.rv.g = E.game(G.startFen); G.rv.list.forEach(function (m) { G.rv.g.move(m.uci); });
    root.querySelector('.cc-game').setAttribute('data-mode', 'review');
    var p = $('[data-a="pause"]'); if (p) p.innerHTML = ic('back');
    var tr = $('.cc-hud .cc-tr'); if (tr && !$('[data-a="rvsum"]')) tr.insertAdjacentHTML('afterbegin', '<button class="cc-ib" data-a="rvsum" aria-label="總覽">' + ic('chart') + '</button>');
    paint(); reviewShow();
  }
  function rvGo(i) {
    var rv = G.rv; if (!rv || G.busy) return;
    i = clamp(i, 0, rv.list.length);
    if (i === rv.idx) { reviewShow(); return; }
    if (i === rv.idx + 1) {
      var mv = rv.g.move(rv.list[rv.idx].uci); rv.idx = i; G.busy = true;
      var tok = G.token;
      wait(G.board.move(mv), 2500).then(function () { if (!alive(tok)) return; G.busy = false; G.board.mark({ check: checkSq(rv.g) }); paint(); reviewShow(); });
      paint(); return;
    }
    while (rv.idx > i) { rv.g.undo(); rv.idx--; }
    while (rv.idx < i) { rv.g.move(rv.list[rv.idx].uci); rv.idx++; }
    G.board.set(rv.g.pieces(), { captured: capturedOf(rv.g), last: lastPair(rv.g), check: checkSq(rv.g) });
    sfx('move'); paint(); reviewShow();
  }
  function evalStr(v) { if (v >= 1900) return '白方已形成殺局'; if (v <= -1900) return '黑方已形成殺局'; var x = (Math.abs(v) / 100).toFixed(1); return Math.abs(v) < 25 ? '雙方均勢' : (v > 0 ? '白方 +' : '黑方 +') + x; }
  function whoZh(c) { return G.cfg.mode === 'local' ? SIDE[c] : (c === G.me ? '你' : (G.opp && G.opp.kind === 'char' ? G.opp.name : 'AI')); }
  function reviewShow() {
    var rv = G.rv; if (!rv) return;
    var i = rv.idx, d = rv.data;
    if (!i) { bubble('開局局面。按「下一步」或點棋譜，一步一步看這盤棋。', 'coach'); return; }
    var m = rv.list[i - 1], x = d && d.moves[i - 1], t = '第 ' + Math.ceil(i / 2) + ' 回合 · ' + whoZh(m.color) + '下 ' + m.san;
    if (x) {
      var C = A.CLS[x.cls];
      t += ' —— ' + C.sym + ' ' + C.zh + '。';
      if (x.cls === 'brilliant') t += '棄子之後局面反而更好，漂亮！';
      else if (x.cls === 'best') t += '和引擎的首選一樣。';
      else if (x.bestSan) t += '引擎首選 ' + x.bestSan + '，這步大約少了 ' + (x.loss / 100).toFixed(1) + ' 兵的優勢。';
      t += '\n局面：' + evalStr(x.after);
    } else t += rv.err ? '（這盤的分析沒有算出來）' : '（分析中……）';
    bubble(t, 'coach');
  }
  function rvBest() {
    var rv = G.rv; if (!rv || !rv.data || !rv.idx) return;
    var x = rv.data.moves[rv.idx - 1]; if (!x || !x.best) return;
    rvGo(rv.idx - 1);
    var tok = G.token;
    after(80, function () { if (!alive(tok)) return; G.board.hint(x.best.slice(0, 2), x.best.slice(2, 4)); bubble('這個局面引擎首選 ' + x.bestSan + (x.uci !== x.best ? '（實際下的是 ' + x.san + '）' : '，實際也下了這步') + '。按「下一步」看實際的走法。', 'coach'); });
  }
  function canRetry() { var rv = G && G.rv; if (!rv || !rv.idx || G.cfg.mode !== 'ai') return false; return rv.list[rv.idx - 1].color === G.me; }
  function rvRetry() {
    if (!canRetry()) return;
    var rv = G.rv, g2 = E.game(G.startFen);
    for (var k = 0; k < rv.idx - 1; k++) g2.move(rv.list[k].uci);
    var cfg = { mode: 'ai', opp: G.opp, me: G.me, tc: { id: 'casual', base: 0, inc: 0 }, startFen: g2.fen(), retry: true };
    toast('從這一步重新下——換一步試試看', 2400);
    startGame(cfg);
  }
  function rvSummary() {
    var d = G.rv && G.rv.data; if (!d) { toast('還在分析'); return; }
    var b = '<div class="cc-sum"><div class="cc-sum-h"><span></span><b>白方</b><b>黑方</b></div><div class="cc-sum-r acc"><span>準確度</span><b>' + d.accuracy.w + '%</b><b>' + d.accuracy.b + '%</b></div>';
    ['brilliant', 'best', 'good', 'inaccuracy', 'mistake', 'blunder'].forEach(function (k) { b += '<div class="cc-sum-r" style="--c:' + A.CLS[k].color + '"><span><i>' + A.CLS[k].sym + '</i>' + A.CLS[k].zh + '</span><b>' + d.counts.w[k] + '</b><b>' + d.counts.b[k] + '</b></div>'; });
    b += '</div><p class="cc-note">分類依照每一步讓自己少了多少優勢；勝負已定時差一點分數不算失誤。評估來自餘溫自己的引擎，僅供參考。</p><div class="cc-btns"><button class="cc-btn" data-a="pgn">' + ic('download') + '<span>匯出棋譜</span></button></div>';
    openSheet(sheet('復盤總覽', b));
  }

  // ── 棋譜 PGN ──
  function pgnText(g, meta) {
    var d = new Date(meta.t || Date.now()), names = meta.names || { w: '白方', b: '黑方' };
    var hd = { Event: 'CHESS CLUB', Site: '餘溫', Date: d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()), White: names.w, Black: names.b };
    if (meta.result) hd.Result = meta.result;
    if (meta.reason) hd.Termination = reasonZh(meta.reason);
    if (meta.tc) hd.TimeControl = meta.tc;
    return g.pgn(hd);
  }
  function namesOf(mode, me, opp) {
    if (mode === 'local') return { w: '玩家一', b: '玩家二' };
    var on = opp ? (opp.kind === 'char' ? opp.name : 'AI') + ' Lv' + opp.lv : 'AI';
    return me === 'w' ? { w: '玩家', b: on } : { w: on, b: '玩家' };
  }
  function pgnSheet(text, name) {
    var b = '<pre class="cc-pgn">' + esc(text) + '</pre><div class="cc-btns"><button class="cc-btn" data-a="pgncopy">' + ic('copy') + '<span>複製</span></button><button class="cc-btn pri" data-a="pgndl">' + ic('download') + '<span>下載 .pgn</span></button></div>';
    openSheet(sheet('匯出棋譜（PGN）', b), { pgn: text, name: name || 'chess-club.pgn' });
  }
  function gamePgn() { var r = G.result || {}; return pgnText(G.cfg.mode === 'review' ? G.g : G.g, { t: r.t, result: r.result, reason: r.reason, tc: G.tc.base ? G.tc.base + (G.tc.inc ? '+' + G.tc.inc : '') : '-', names: namesOf(G.cfg.mode, G.me, G.opp) }); }
  function copyText(t, msg) {
    var done = function () { toast(msg || '已複製'); }, fb = function () { try { var ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta); done(); } catch (e) { toast('複製不了，請長按文字自己複製'); } };
    try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, fb); else fb(); } catch (e) { fb(); }
  }
  function download(text, name) {
    try { var u = URL.createObjectURL(new Blob([text], { type: 'application/x-chess-pgn' })), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 1500); toast('已下載 ' + name); }
    catch (e) { toast('這個環境不能下載，改用複製吧'); }
  }
  function histSheet(i) {
    var x = ST.hist[i]; if (!x) return;
    var b = '<p class="cc-p">' + esc((x.mode === 'local' ? '同裝置對戰' : '對 ' + x.opp.name + ' · ' + lvTag(x.opp.lv)) + ' · ' + dateStr(x.t) + ' · ' + reasonZh(x.reason)) + '</p><div class="cc-list"><button class="cc-row" data-a="histreview">' + ic('chart') + '<span><b>復盤分析</b><small>重新分析每一步</small></span>' + ic('next') + '</button><button class="cc-row" data-a="histpgn">' + ic('download') + '<span><b>匯出棋譜</b><small>PGN 格式</small></span>' + ic('next') + '</button></div>';
    openSheet(sheet('棋譜', b), { hist: i });
  }
  function histGame(x) { var g = E.game(x.startFen || undefined); for (var k = 0; k < x.ucis.length; k++) if (!g.move(x.ucis[k])) return null; return g; }
  function histReview(i) {
    var x = ST.hist[i]; if (!x) return;
    closeSheet();
    var g = histGame(x); if (!g) { toast('這份棋譜讀不了'); return; }
    var opp = x.opp ? Object.assign({ avatar: (charById(x.opp.id) || {}).avatar || '' }, x.opp) : null;
    startGame({ mode: x.mode, opp: opp, me: x.me, tc: { base: 0, inc: 0 }, startFen: x.startFen, fromHist: true }, { ucis: x.ucis, clk: null, undos: x.undos || 0, hints: x.hints || 0, t0: x.t });
    if (!G) return;
    var st = G.g.status(), win = x.result === '1-0' ? 'w' : x.result === '0-1' ? 'b' : null;
    G.over = true; G.result = { result: x.result, reason: x.reason, winner: win, t: x.t, outcome: x.mode === 'local' ? (win ? 'win' : 'draw') : (win ? (win === x.me ? 'win' : 'lose') : 'draw') };
    void st;
    var tok = G.token;
    G.rv = { data: null, p: 0, list: G.g.history(), idx: G.g.ply(), err: null };
    AIW.call('review', [G.startFen, x.ucis, { timeMs: x.ucis.length <= 60 ? 220 : 130 }], function (k, n) { if (alive(tok) && G.mode === 'review') bubble('分析中 ' + Math.round(k / n * 100) + '%', 'coach'); }).then(function (d) {
      if (!alive(tok)) return; G.rv.data = d; x.acc = d.accuracy; saveSt(); paint(); reviewShow();
    }).catch(function (e) { if (e !== STOP && G && G.rv) { G.rv.err = true; reviewShow(); } });
    var go = function () { if (alive(tok) && G.board) enterReview(); else if (alive(tok)) after(200, go); };
    after(50, go);
  }

  // ═════════════════════════ 訓練：謎題 ═════════════════════════
  function startPuzzle(id, daily) {
    var p = TR.puzzle(id); if (!p) return;
    var g = E.game(p.fen);
    startGame({ mode: 'puzzle', puzzle: p, me: g.turn(), opp: { kind: 'coach' }, startFen: p.fen, daily: daily });
  }
  function puzzleGoal(p) { var n = (p.line.length + 1) / 2; return p.cat === 'm1' ? '一步將死' : p.cat === 'm2' ? '兩步將死（' + n + ' 步內）' : '找出贏得子力的手段'; }
  function puzzleIntro() { var P = G.pz; bubble((G.me === 'w' ? '白方' : '黑方') + '先走 · ' + puzzleGoal(P.p) + '。', 'coach'); paint(); }
  function puzzleAfter(mv) {
    var P = G.pz, p = P.p, want = p.line[P.step], tok = G.token;
    var right = mv.uci === want || !!mv.mate;
    if (!right) {
      P.miss++; sfx('illegal'); buzz(40);
      bubble(mv.check ? '將軍是好想法，但不是這一步。再想想。' : '不是這一步。再看看對方的國王和弱點。', 'coach');
      P.auto = true; paint();
      after(700, function () { if (!alive(tok)) return; G.g.undo(); G.board.set(G.g.pieces(), { captured: capturedOf(G.g), last: lastPair(G.g), check: checkSq(G.g) }); P.auto = false; paint(); });
      return;
    }
    P.step++;
    if (mv.mate || P.step >= p.line.length) { puzzleSolved(mv); return; }
    P.auto = true; paint();
    bubble(P.step === 1 ? '很好！對方只能這樣應……' : '繼續。', 'coach');
    after(650, function () {
      if (!alive(tok)) return;
      play(p.line[P.step]).then(function () { if (!alive(tok)) return; P.step++; P.auto = false; bubble('輪到你，下一步。', 'coach'); paint(); }).catch(swallow);
    });
  }
  function puzzleSolved(mv) {
    var P = G.pz, p = P.p; P.solved = true; P.auto = false;
    if (!P.showed) {
      ST.pz[p.id] = ST.pz[p.id] || Date.now();
      if (P.daily) { var k = dayKey(); if (!ST.daily[k]) { var y = new Date(); y.setDate(y.getDate() - 1); ST.streak = ST.lastDaily === dayKey(y) ? (ST.streak || 0) + 1 : 1; ST.lastDaily = k; ST.daily[k] = p.id; } }
      saveSt();
    }
    starFx(mv.to, P.showed ? '答案' : (P.miss ? '解開了' : '完美'));
    sfx('win');
    bubble((P.showed ? '' : P.miss ? '解開了！' : '一次就答對！') + p.note, 'coach');
    paint();
  }
  function puzzleHint() {
    var P = G.pz; if (!P || P.solved) return;
    var u = P.p.line[P.step]; P.hint++;
    if (P.hint === 1) { bubble('提示：' + P.p.hint, 'coach'); G.board.hint(u.slice(0, 2), null); }
    else { G.board.hint(u.slice(0, 2), u.slice(2, 4)); bubble('答案的第一步：從 ' + u.slice(0, 2) + ' 走到 ' + u.slice(2, 4) + '。', 'coach'); }
    sfx('hint');
  }
  function puzzleShow() {
    var P = G.pz; if (!P || P.solved || P.auto) return;
    P.showed = true; P.auto = true; paint();
    var tok = G.token;
    var stepIt = function () {
      if (!alive(tok)) return;
      if (P.step >= P.p.line.length) { P.auto = false; var lm = G.g.lastMove(); puzzleSolved(lm || { to: P.p.line[0].slice(2, 4) }); return; }
      play(P.p.line[P.step]).then(function () { P.step++; after(520, stepIt); }).catch(swallow);
    };
    stepIt();
  }
  function puzzleNext() {
    var P = G && G.pz; var list = TR.PUZZLES, i = P ? list.indexOf(P.p) : -1, nx = null;
    for (var k = 1; k <= list.length; k++) { var q = list[(i + k) % list.length]; if (!ST.pz[q.id]) { nx = q; break; } }
    if (!nx) nx = list[(i + 1) % list.length];
    startPuzzle(nx.id, false);
  }

  // ═════════════════════════ 訓練：開局 ═════════════════════════
  function startLesson(id) {
    var o = TR.OPENINGS.filter(function (x) { return x.id === id; })[0]; if (!o) return;
    startGame({ mode: 'lesson', lesson: o, me: o.side, opp: { kind: 'coach' }, startFen: null });
  }
  function sanEq(a, b) { return String(a).replace(/[+#]/g, '') === String(b).replace(/[+#]/g, ''); }
  function lessonNext() {
    var Ls = G.ls, o = Ls.o, tok = G.token;
    if (Ls.step >= o.moves.length) { lessonDone(); return; }
    if (Ls.step === 0 && !Ls.introd) { Ls.introd = true; bubble(o.zh + '：' + o.idea + (o.side === 'b' ? '\n你執黑，先看白方怎麼走。' : '\n你執白，先走第一步。'), 'coach'); }
    if (G.g.turn() !== G.me) {
      Ls.auto = true; paint();
      after(Ls.step === 0 ? 1400 : 900, function () {
        if (!alive(tok)) return;
        var m = o.moves[Ls.step];
        play(m[0]).then(function (mv) { if (!alive(tok) || !mv) return; Ls.step++; Ls.auto = false; bubble('對方：' + mv.san + ' —— ' + m[1] + (Ls.step < o.moves.length ? '\n輪到你：' + o.moves[Ls.step][1] : ''), 'coach'); paint(); if (Ls.step >= o.moves.length) lessonDone(); }).catch(swallow);
      });
      return;
    }
    if (Ls.step === 0 && G.me === 'w') bubble(o.zh + '：' + o.idea + '\n輪到你：' + o.moves[0][1], 'coach');
    paint();
  }
  function lessonAfter(mv) {
    var Ls = G.ls, m = Ls.o.moves[Ls.step], tok = G.token;
    if (!m || !sanEq(mv.san, m[0])) {
      Ls.miss++; sfx('illegal');
      bubble('這一課練的是另一步。提示：' + (m ? m[1] : ''), 'coach');
      Ls.auto = true; paint();
      after(700, function () { if (!alive(tok)) return; G.g.undo(); G.board.set(G.g.pieces(), { captured: capturedOf(G.g), last: lastPair(G.g), check: checkSq(G.g) }); Ls.auto = false; paint(); });
      return;
    }
    Ls.step++;
    bubble('✓ ' + mv.san + ' —— ' + m[1], 'coach');
    if (Ls.step >= Ls.o.moves.length) { lessonDone(); return; }
    after(700, function () { if (alive(tok)) lessonNext(); });
  }
  function lessonDone() {
    var Ls = G.ls; if (Ls.done) return;
    Ls.done = true; Ls.auto = false;
    ST.lessons[Ls.o.id] = ST.lessons[Ls.o.id] || Date.now(); saveSt();
    sfx('win');
    var lm = G.g.lastMove(); if (lm) starFx(lm.to, '完成');
    bubble('完成！' + Ls.o.zh + '的基本架構就是這樣。' + (Ls.miss ? '（走錯 ' + Ls.miss + ' 次，再練一次會更熟）' : '一步都沒錯！') + '\n可以從這個局面直接和 AI 下下去。', 'coach');
    paint();
  }
  function lessonHint() { var Ls = G.ls, m = Ls.o.moves[Ls.step]; if (!m || Ls.done) return; var g2 = G.g.clone(), mv = g2.move(m[0]); if (!mv) return; G.board.hint(mv.from, mv.to); bubble('這一步是 ' + mv.san + '：' + m[1], 'coach'); sfx('hint'); }
  function lessonPlay() {
    if (!G || !G.ls || !G.ls.done) return;
    var fen = G.g.fen(), me = G.me;
    startGame({ mode: 'ai', opp: buildOpp(SETUP), me: me, tc: { id: 'casual', base: 0, inc: 0 }, startFen: fen, retry: true });
  }
  function lessonNextOne() { var i = TR.OPENINGS.indexOf(G.ls.o); startLesson(TR.OPENINGS[(i + 1) % TR.OPENINGS.length].id); }

  // ═════════════════════════ 訓練：殘局 ═════════════════════════
  function startDrill(id) {
    var e = TR.ENDGAMES.filter(function (x) { return x.id === id; })[0]; if (!e) return;
    startGame({ mode: 'drill', drill: e, me: e.side, opp: { kind: 'ai', id: 'coach', name: '殘局教練', persona: 'kuudere', lv: 10 }, tc: { base: 0, inc: 0 }, startFen: e.fen });
  }

  // ═════════════════════════ 版面（JS 判斷，鍵盤彈出時不跟著換） ═════════════════════════
  var LAY = { w: 0, h: 0 };
  function layoutMode() {
    var w = window.innerWidth || root.clientWidth, h = window.innerHeight || root.clientHeight;
    if (!w || !h) return;
    var ae = document.activeElement, typing = ae && /INPUT|TEXTAREA/.test(ae.tagName) && ae.type !== 'range';
    if (LAY.w && typing && Math.abs(w - LAY.w) < 2 && h < LAY.h) return;
    LAY.w = w; LAY.h = h;
    var wide = w >= 640 && w / h >= 1.12, xl = wide && w >= 1100;
    root.classList.toggle('lay-wide', wide); root.classList.toggle('lay-xl', xl); root.classList.toggle('lay-short', h < 560);
  }
  window.addEventListener('resize', function () { layoutMode(); if (G && G.board) G.board.resize(); });

  // ═════════════════════════ 事件 ═════════════════════════
  function goBack() {
    if (SHEET) { closeSheet(); if (G && G.paused) pause(false); return; }
    if (S.screen === 'lobby') { W.back(); return; }
    if (S.screen === 'game') {
      if (G && (G.mode === 'puzzle' || G.mode === 'lesson')) { trainScreen(); return; }
      if (G && G.mode === 'review') { if (G.cfg.fromHist) recordsOrLobby(); else lobby(); return; }
      if (G && G.over) { saveAndLeave(); return; }
      pause(true, true); return;
    }
    if (S.screen === 'setup' || S.screen === 'train' || S.screen === 'records' || S.screen === 'skins' || S.screen === 'rules') { lobby(); return; }
    lobby();
  }
  function recordsOrLobby() { if (S.back === 'records') recordsScreen(); else lobby(); }
  function act(a, el) {
    if (!slots.owned()) return;
    if (G && G.unsettled && ['lobby','again','review','restart','drillreset'].includes(a) && !settle()) {
      closeSheet(); saveAndLeave(); return;
    }
    switch (a) {
      case 'back': goBack(); return;
      case 'settings': settingsSheet(); return;
      case 'setup': S.back = null; loadChars().then(setupScreen); return;
      case 'quick': loadChars().then(startFromSetup); return;
      case 'train': trainScreen(); return;
      case 'friend': friendSheet(); return;
      case 'ranked': toast('段位競技還沒開放，先和角色們練練手'); return;
      case 'online': toast('線上對戰還沒開放'); return;
      case 'local': closeSheet(); startGame({ mode: 'local', me: 'w', tc: tcOf(SETUP), startFen: null }); return;
      case 'rules': rulesScreen(); return;
      case 'records': S.back = 'records'; recordsScreen(); return;
      case 'skins': skinsScreen(); return;
      case 'resume': resume(false); return;
      case 'recover': resume(true); return;
      case 'leave-unsaved': closeSheet(); lobby(); return;
      case 'start': startFromSetup(); return;
      case 'close': if (SHEET && SHEET.pause && G && G.paused) { closeSheet(); pause(false); } else closeSheet(); return;
      case 'pause': if (G && (G.mode === 'puzzle' || G.mode === 'lesson' || G.mode === 'review' || G.over)) pauseSheet(); else pause(true, true); return;
      case 'unpause': closeSheet(); pause(false); return;
      case 'rulesmini': openSheet(sheet('規則速覽', '<ul class="cc-ul"><li>將死對方的王就贏；逼和、三次重複、五十步、子力不足都是和棋。</li><li>王車易位、吃過路兵、兵升變都可以用：點王再點目標格就能易位。</li><li>選起棋子時，圓點是可以走的格子，圓環是可以吃的子。</li><li>棋鐘在白方走完第一步後開始；切到別的 App 會自動暫停。</li></ul>'), { pause: true }); return;
      case 'restart': { closeSheet(); if (!G) return; var cfg = G.cfg; startGame(cfg); return; }
      case 'quit': closeSheet(); if (G && (G.mode === 'puzzle' || G.mode === 'lesson')) { trainScreen(); return; } if (G && G.mode === 'review') { if (G.cfg.fromHist) recordsOrLobby(); else lobby(); return; } saveAndLeave(); return;
      case 'mute': SET.sfx = !SET.sfx; saveSet(); el.innerHTML = ic(SET.sfx ? 'sound' : 'mute'); return;
      case 'flip': if (G && G.board) { G.flipped = true; flipTo(other(G.board.side)); } return;
      case 'view': if (!G) return; SET.view = G.is3d ? '2d' : '3d'; saveSet(); toast(SET.view === '3d' ? '切換到立體棋盤' : '切換到平面棋盤', 1400); remountBoard(); return;
      case 'recenter': if (G && G.board) G.board.home(700); el.hidden = true; return;
      case 'undo': undo(); return;
      case 'hint': hintMove(); return;
      case 'chat': chatSheet(); return;
      case 'draw': offerDraw(); return;
      case 'drawyes': closeSheet(); if (G && !G.over) endGame({ result: '1/2-1/2', reason: 'agree' }); return;
      case 'resign': resignSheet(); return;
      case 'resignyes': resign(); return;
      case 'drillreset': if (G) startGame(G.cfg); return;
      case 'result': resultSheet(); return;
      case 'review': enterReview(); return;
      case 'again': again(); return;
      case 'lobby': closeSheet(); lobby(); return;
      case 'pgn': if (G) pgnSheet(gamePgn(), 'chess-club-' + dayKey() + '.pgn'); return;
      case 'pgncopy': if (SHEET && SHEET.pgn) copyText(SHEET.pgn, '棋譜已複製'); return;
      case 'pgndl': if (SHEET && SHEET.pgn) download(SHEET.pgn, SHEET.name); return;
      case 'histreview': if (SHEET && SHEET.hist != null) { var hi = SHEET.hist; S.back = 'records'; histReview(hi); } return;
      case 'histpgn': if (SHEET && SHEET.hist != null) { var x = ST.hist[SHEET.hist], g = x && histGame(x); if (g) pgnSheet(pgnText(g, { t: x.t, result: x.result, reason: x.reason, names: namesOf(x.mode, x.me, x.opp) }), 'chess-club-' + dayKey(new Date(x.t)) + '.pgn'); } return;
      case 'rvfirst': rvGo(0); return;
      case 'rvprev': rvGo(G.rv.idx - 1); return;
      case 'rvnext': rvGo(G.rv.idx + 1); return;
      case 'rvlast': rvGo(G.rv.list.length); return;
      case 'rvbest': rvBest(); return;
      case 'rvretry': rvRetry(); return;
      case 'rvsum': rvSummary(); return;
      case 'pzhint': puzzleHint(); return;
      case 'pzreset': if (G && G.pz) startPuzzle(G.pz.p.id, G.pz.daily); return;
      case 'pzshow': puzzleShow(); return;
      case 'pznext': puzzleNext(); return;
      case 'lshint': lessonHint(); return;
      case 'lsreset': if (G && G.ls) startLesson(G.ls.o.id); return;
      case 'lsplay': lessonPlay(); return;
      case 'lsnext': lessonNextOne(); return;
    }
  }
  function onClick(e) {
    var t = e.target.closest('button, [data-a]'); if (!t) return;
    if (t.disabled) return;
    var a = t.getAttribute('data-a');
    if (a) { if (!/^(rv|pz|ls)/.test(a) && a !== 'undo') sfx('select'); act(a, t); return; }
    if (t.hasAttribute('data-ply') && G) { var n = +t.getAttribute('data-ply'); if (G.mode === 'review') rvGo(n); else if (G.over && G.rv) { enterReview(); rvGo(n); } return; }
    if (t.hasAttribute('data-promo')) { var pr = SHEET && SHEET.promo; closeSheet(); if (pr && G) userMove({ from: pr.from, to: pr.to, promotion: t.getAttribute('data-promo') }); return; }
    if (t.hasAttribute('data-chat')) { chat(t.getAttribute('data-chat')); return; }
    if (t.hasAttribute('data-pz')) { startPuzzle(t.getAttribute('data-pz'), t.hasAttribute('data-daily')); return; }
    if (t.hasAttribute('data-lesson')) { startLesson(t.getAttribute('data-lesson')); return; }
    if (t.hasAttribute('data-end')) { startDrill(t.getAttribute('data-end')); return; }
    if (t.hasAttribute('data-hist')) { histSheet(+t.getAttribute('data-hist')); return; }
    if (t.hasAttribute('data-opp')) { SETUP.opp = t.getAttribute('data-opp'); saveSetup(); sfx('select'); setupScreen(); return; }
    if (t.hasAttribute('data-per')) { SETUP.persona = t.getAttribute('data-per'); saveSetup(); sfx('select'); setupScreen(); return; }
    if (t.hasAttribute('data-lv')) { SETUP.lv = +t.getAttribute('data-lv'); saveSetup(); sfx('select'); setupScreen(); return; }
    if (t.hasAttribute('data-step')) { var sp = t.getAttribute('data-step').split(':'), k = sp[0]; SETUP[k] = clamp((+SETUP[k] || 0) + (+sp[1]), k === 'cMin' ? 1 : 0, k === 'cMin' ? 90 : 30); saveSetup(); sfx('select'); setupScreen(); return; }
    if (t.hasAttribute('data-skin')) { SET.skin = t.getAttribute('data-skin'); saveSet(); sfx('select'); if (S.screen === 'skins') skinsScreen(); else if (S.screen === 'setup') setupScreen(); return; }
    if (t.hasAttribute('data-set')) {
      var name = t.getAttribute('data-set'), val = t.getAttribute('data-v');
      if (t.classList.contains('lock')) return;
      sfx('select');
      if (name === 'anim' || (name === 'view' && SHEET && SHEET.settings)) { SET[name] = val; saveSet(); $$('[data-set="' + name + '"]', sheetWrap).forEach(function (b) { b.classList.toggle('on', b === t); b.setAttribute('aria-checked', b === t); }); if (name === 'view' && G && S.screen === 'game' && (val === '2d') === G.is3d) remountBoard(); return; }
      if (name === 'view') { SET.view = val; saveSet(); setupScreen(); return; }
      SETUP[name] = val; saveSetup(); setupScreen(); return;
    }
    if (t.hasAttribute('data-tog')) {
      var gk = t.getAttribute('data-tog');
      if (gk.indexOf('s:') === 0) {
        var key = gk.slice(2); SET[key] = !SET[key]; saveSet(); sfx('select');
        t.classList.toggle('on', !!SET[key]); t.setAttribute('aria-checked', !!SET[key]);
        if (key === 'coords' && G && !G.is3d && S.screen === 'game') remountBoard();
        if (key === 'sfx') { var mb = $('[data-a="mute"]'); if (mb) mb.innerHTML = ic(SET.sfx ? 'sound' : 'mute'); }
        if (key === 'lines' && G) paint();
      }
    }
  }
  root.addEventListener('click', onClick);
  sheetWrap.addEventListener('click', function (e) {
    if (e.target === sheetWrap) { if (SHEET && SHEET.promo) { closeSheet(); if (G) selectSq(null); return; } if (SHEET && SHEET.pause && G && G.paused) { closeSheet(); pause(false); } else closeSheet(); return; }
    onClick(e);
  });
  sheetWrap.addEventListener('input', function (e) { var r = e.target.getAttribute && e.target.getAttribute('data-range'); if (r) { SET[r] = +e.target.value; saveSet(); } });
  document.addEventListener('keydown', function (e) {
    if (S.screen !== 'game' || !G || e.repeat) return;
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.code === 'Escape') { if (SHEET) { act('close'); } else if (G.mode === 'ai' || G.mode === 'local' || G.mode === 'drill') pause(true, true); else pauseSheet(); }
    else if (G.mode === 'review' && e.code === 'ArrowLeft') rvGo(G.rv.idx - 1);
    else if (G.mode === 'review' && e.code === 'ArrowRight') rvGo(G.rv.idx + 1);
    else if (G.mode === 'review' && e.code === 'Home') rvGo(0);
    else if (G.mode === 'review' && e.code === 'End') rvGo(G.rv.list.length);
  });

  // 切到背景、或在餘溫裡切到別的 App：暫停棋鐘（回來時要自己按繼續）
  function autoPause() { if (G && S.screen === 'game' && !G.over && G.mode !== 'review' && G.mode !== 'puzzle' && G.mode !== 'lesson') pause(true, true); }
  document.addEventListener('visibilitychange', function () { if (document.hidden) autoPause(); });
  window.addEventListener('wos:park', autoPause);
  window.addEventListener('pagehide', function () { requestId++; if (settle()) save(); });
  window.addEventListener('wos:discard', function () { requestId++; if (settle()) save(); leaveGame(); });
  W.onOwnerChange?.(function () {
    requestId++;
    leaveGame();
    closeSheet();
    DATA.chars = [];
    sheetWrap.hidden = true;
    sheetWrap.replaceChildren();
    toastEl.textContent = '';
    viewEl.innerHTML = '<p class="cc-note" role="status">帳號已變更，請重新開啟棋社。</p>';
  });

  // ───────── 啟動 ─────────
  applySet(); layoutMode();
  var hsh = (location.hash || '').slice(1);
  if (hsh === 'rules') rulesScreen(); else if (hsh === 'records') recordsScreen(); else if (hsh === 'train') trainScreen(); else lobby();
  loadChars();
  window.__cc = { get G() { return G; }, E: E, AI: AI, act: act, tap: function (sq) { onTap(sq); }, startGame: startGame, startPuzzle: startPuzzle, startLesson: startLesson, startDrill: startDrill, ST: ST, SET: SET, pause: pause };
})();
