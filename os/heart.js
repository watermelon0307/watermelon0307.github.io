/* 餘溫桌遊俱樂部 · 大心臟 HEART PANIC —— 介面（os/heart.js）
 *
 * 入口：os/HeartPanic.html（data-wos-root 的 #hp）。從桌遊俱樂部的遊戲目錄進來，返回回俱樂部。
 * 檔案：heart-engine.js（規則）、heart-ai.js（AI 反應）、heart-art.js（牌面、兔子小丑鬼牌、卡背、主題、圖示）、heart-sfx.js（音效）、heart.css。
 *   測試：node tools/heart-test/run.js
 * 公平：AI 只拿 HPEngine.view() 的公開資訊；好感度、人設都不會讓 AI 看到任何牌。主題只改變美術、音效及動畫，不提供額外情報或競技優勢。
 * 計時：所有遊戲計時器走自己的時鐘（暫停時時鐘停住），反應毫秒＝拍下的時刻 − 牌面翻開的時刻。
 *   牌在空中翻轉時（還沒翻開）就拍＝提前拍＝誤拍；規則引擎在牌面翻開那一刻才真的翻牌。
 * 後端：GET /api/characters（kind !== 'npc' 的角色可以入座）。不寫任何角色記憶。線上連線還沒開放（之後要由伺服器當裁判）。
 * localStorage（每個身分各一份）：warmth.heart.settings／room／stats／live
 */
(function () {
  'use strict';
  var W = window.WOS || { live: false, api: function () { return Promise.reject(new Error('offline')); }, back: function () { history.back(); } };
  var E = window.HPEngine, AI = window.HPAI, A = window.HPArt;
  var root = document.getElementById('hp'), viewEl = document.getElementById('hpview');
  var sheetWrap = document.getElementById('hpsheet'), toastEl = document.getElementById('hptoast');
  if (!root || !E || !AI || !A) return;
  function SFX() { return window.HPSfx || null; }
  var REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ───────── 小工具 ─────────
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return v === undefined ? null : false; } }
  function $(sel, el) { return (el || root).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || root).querySelectorAll(sel)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function hash(s) { s = String(s || ''); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function shuffled(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function ic(n) { return A.icon(n); }
  var tT = 0;
  function toast(msg, ms) { if (!msg) return; toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2000); }
  function buzz(ms) { if (!SET.haptics) return; try { if (navigator.vibrate) navigator.vibrate(ms || 12); } catch (e) { /* 略過 */ } }
  function msTxt(ms) { return ms ? ms + ' ms' : '—'; }

  // ───────── 設定 ─────────
  var SET_DEF = { sfx: true, vol: 0.85, voice: true, voiceVol: 1, beat: true, beatVol: 0.5, haptics: true, anim: 'full', autoFlip: true, noFlash: false, theme: 'pulse' };
  var SET = Object.assign({}, SET_DEF, ls('warmth.heart.settings') || {});
  function saveSet() { ls('warmth.heart.settings', SET); applySet(); }
  function applySet() {
    var S2 = SFX();
    if (S2) { try { S2.setEnabled(!!SET.sfx); S2.setGroup('sfx', +SET.vol); S2.setGroup('amb', SET.beat ? +SET.beatVol : 0); } catch (e) { /* 略過 */ } }
    var th = A.theme(SET.theme);
    Object.keys(th.vars).forEach(function (k) { root.style.setProperty(k, th.vars[k]); });
    root.setAttribute('data-theme', th.id);
    root.classList.toggle('hp-light', th.dark === false);
    root.classList.toggle('hp-reduce', REDUCE || SET.anim === 'off');
    root.classList.toggle('hp-lite', SET.anim === 'lite');
    root.classList.toggle('hp-noflash', !!SET.noFlash);
    try { var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', th.vars['--hp-bg']); } catch (e) { /* 略過 */ }
  }
  function anim() { return !(REDUCE || SET.anim === 'off'); }
  function sfx(name, o) { var S2 = SFX(); if (!S2 || !SET.sfx) return; try { S2.play(name, o); } catch (e) { /* 略過 */ } }
  document.addEventListener('pointerdown', function () { var S2 = SFX(); try { if (S2) S2.unlock(); } catch (e) { /* 略過 */ } }, true);

  // ───────── 戰績與成就 ─────────
  var ST_DEF = { games: 0, wins: 0, best: 0, correct: 0, miss: 0, modes: {}, ach: {}, hist: [] };
  var ST = Object.assign({}, ST_DEF, ls('warmth.heart.stats') || {});
  ['modes', 'ach'].forEach(function (k) { if (!ST[k] || typeof ST[k] !== 'object') ST[k] = {}; });
  if (!Array.isArray(ST.hist)) ST.hist = [];
  function saveSt() { ls('warmth.heart.stats', ST); }
  var ACH = [
    { id: 'first', zh: '大心臟', note: '第一次拿到冠軍' },
    { id: 'god', zh: '神之反射', note: '正確拍牌反應低於 200 ms' },
    { id: 'calm', zh: '心如止水', note: '一整局都沒有誤拍' },
    { id: 'combo', zh: '心跳共鳴', note: '連續正確拍牌 10 次' },
    { id: 'comeback', zh: '逆風翻盤', note: '曾經手上牌最多，最後還是拿到冠軍' },
    { id: 'slow', zh: '慢半拍', note: '一局裡最後一個拍 5 次' },
    { id: 'all', zh: '心臟收藏家', note: '經典、心跳失序、極速、記憶、雙人對決都玩過' },
    { id: 'team', zh: '默契搭檔', note: '團隊戰和隊友一起拿下第一' }
  ];

  // ───────── 模式與房規 ─────────
  var MODES = [
    { id: 'classic', zh: '經典', icon: 'heart', note: '標準撲克牌拍牌：喊數一致或翻出鬼牌就拍。', rules: {} },
    { id: 'chaos', zh: '心跳失序', icon: 'chaos', note: '加入 12 張原創特殊牌：反轉、跳號、假心跳……', rules: { special: true } },
    { id: 'speed', zh: '極速', icon: 'bolt', note: '翻牌更快、拍牌時限更短。', rules: { pace: 'fast' } },
    { id: 'memory', zh: '記憶', icon: 'brain', note: '不顯示喊數，只能用耳朵記。', rules: { call: 'memory' } },
    { id: 'duel', zh: '雙人對決', icon: 'duel', note: '一對一，誰先撐不住。', rules: {}, n: 2 },
    { id: 'team', zh: '團隊戰', icon: 'team', note: '2v2／3v3：收牌由隊友一起分攤，全隊過關才算贏。', rules: { teams: 2 }, n: 4 },
    { id: 'custom', zh: '自訂', icon: 'sliders', note: '每一條規則自己決定。', rules: {} }
  ];
  function modeOf(id) { return MODES.filter(function (m) { return m.id === id; })[0] || MODES[0]; }
  var ROOM_DEF = { mode: 'classic', n: 4, ailv: 3, seats: [], rules: Object.assign({}, E.RULES_DEF) };
  var ROOM = Object.assign({}, ROOM_DEF, ls('warmth.heart.room') || {});
  ROOM.rules = E.mergeRules(ROOM.rules); if (!Array.isArray(ROOM.seats)) ROOM.seats = [];
  var NS = [2, 4, 6, 8, 10, 12, 16];
  if (NS.indexOf(ROOM.n) < 0) ROOM.n = 4;
  if (!E.teamsOk(ROOM.n, ROOM.rules.teams)) ROOM.rules.teams = 0;
  function saveRoom() { ls('warmth.heart.room', ROOM); }
  function presetRoom(id) {
    var m = modeOf(id), r = E.mergeRules(Object.assign({}, E.RULES_DEF, m.rules));
    ROOM.mode = id; if (id !== 'custom') ROOM.rules = r; if (m.n) ROOM.n = m.n; else if (ROOM.n === 2 && id !== 'custom') ROOM.n = 4;
    if (!E.teamsOk(ROOM.n, ROOM.rules.teams)) ROOM.rules.teams = 0;
  }
  // 團隊：座位輪流分隊（甲乙甲乙…），所以隊友不會坐在一起
  var TEAMS = [['紅隊', '#FF5C8A'], ['藍隊', '#4CB8FF'], ['金隊', '#FFC44D'], ['綠隊', '#5FD68A'], ['紫隊', '#B48CFF'], ['橘隊', '#FF9A4D'], ['青隊', '#4FE0D0'], ['銀隊', '#D8DCE6']];
  function teamOf(n, t, i) { return t && E.teamsOk(n, t) ? i % (n / t) : -1; }
  function teamName(k) { return (TEAMS[k] || ['第' + (k + 1) + '隊'])[0]; }
  function teamColor(k) { return (TEAMS[k] || [0, '#ccc'])[1]; }
  function teamLabel(n, t) { var T = n / t; return T <= 4 ? Array(T + 1).join(t + 'v').slice(0, -1) : t + ' 人一隊 · ' + T + ' 隊'; }
  function teamTag(k, short) { return k < 0 ? '' : '<span class="hp-tm" style="--tc:' + teamColor(k) + '">' + (short ? teamName(k).charAt(0) : teamName(k)) + '</span>'; }
  var MIS_ZH = { first: '最先誤拍者收牌', last: '最後誤拍者收牌', split: '所有誤拍者平分' };
  var PACE_ZH = { casual: '休閒', standard: '標準', fast: '快速' };
  var CALL_ZH = { both: '文字＋語音', silent: '無聲（只看文字）', memory: '記憶挑戰（只聽語音）', full: '完全記憶（都沒有）' };
  var HOUSE = [
    ['double', '雙重心跳', '連續兩張同點數也要拍'], ['suit', '花色共鳴', '連續三張同花色也要拍'], ['sandwich', '三明治', '第一張和第三張同點數也要拍'],
    ['jokerReset', '鬼牌重置', '鬼牌事件後，由翻出鬼牌的人從 1 重新喊'], ['reverse', '逆向循環', '從 13 倒數到 1'],
    ['strict', '嚴格過關', '空手後要連續 5 次正確拍牌，期間誤拍或受罰就歸零'], ['share', '多人分罰', '好幾個人都沒拍時，大家一起平分中央牌堆'],
    ['special', '心跳失序特殊牌', '加入 12 張原創特殊牌（每種 2 張）']
  ];
  var CODE_KEYS = ['decks', 'joker', 'clear', 'mis', 'pace', 'double', 'suit', 'sandwich', 'jokerReset', 'reverse', 'call', 'strict', 'special', 'share', 'teams', 'tshare'];
  function roomCode(room) {
    var r = room.rules, keys = CODE_KEYS;
    var o = { m: room.mode, n: room.n, l: room.ailv, r: keys.map(function (k) { return r[k]; }) };
    try { return 'HP1-' + window.btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/=+$/, ''); } catch (e) { return ''; }
  }
  function parseCode(code) {
    try {
      var m = String(code || '').match(/HP1-([A-Za-z0-9+/]+)/); if (!m) return null;
      var o = JSON.parse(decodeURIComponent(escape(window.atob(m[1])))), keys = CODE_KEYS, r = {};
      keys.forEach(function (k, i) { r[k] = o.r[i]; });
      var n = NS.indexOf(+o.n) >= 0 ? +o.n : 4, rr = E.mergeRules(r); if (!E.teamsOk(n, rr.teams)) rr.teams = 0;
      return { mode: modeOf(o.m).id, n: n, ailv: clamp(+o.l || 3, 1, 5), rules: rr };
    } catch (e) { return null; }
  }
  function roomText(room) {
    var r = room.rules, h = HOUSE.filter(function (x) { return r[x[0]] && !(x[0] === 'jokerReset'); }).map(function (x) { return x[1]; });
    if (!r.jokerReset) h.push('不重置喊數');
    return '大心臟 HEART PANIC 房間｜' + modeOf(room.mode).zh + '｜' + room.n + ' 人｜' + r.decks + ' 副撲克牌' + (r.joker ? '＋鬼牌' : '') + '｜空手 ' + r.clear + ' 次過關｜' + MIS_ZH[r.mis] + '｜' + PACE_ZH[r.pace] + '｜喊數：' + CALL_ZH[r.call] + (r.teams ? '｜團隊戰 ' + teamLabel(room.n, r.teams) + (r.tshare ? '（隊友分攤收牌）' : '') : '') + (h.length ? '｜房規：' + h.join('、') : '') + '｜代碼 ' + roomCode(room);
  }

  // ───────── 角色與來賓 ─────────
  var DATA = { chars: [], loaded: false };
  var GUESTS = [['小鈴', 'genki'], ['緋櫻', 'tsundere'], ['霜語', 'kuudere'], ['棉花', 'tennen'], ['銀弦', 'cool'], ['青嵐', 'gentle'], ['琥珀', 'genki'], ['夜笛', 'cool'],
    ['白芷', 'gentle'], ['星瑠', 'tennen'], ['黑羽', 'tsundere'], ['雪見', 'kuudere'], ['糖糖', 'genki'], ['蒼岳', 'cool'], ['若葉', 'gentle'], ['零', 'kuudere']];
  function guest(i) { var g = GUESTS[i % GUESTS.length]; return { kind: 'guest', id: 'g' + (i % GUESTS.length), name: g[0], avatar: '', persona: g[1] }; }
  function loadChars() {
    if (DATA.loaded) return Promise.resolve(DATA.chars);
    return W.api('/api/characters').then(function (r) {
      var list = Array.isArray(r) ? r : (r && (r.characters || r.items)) || [];
      DATA.chars = list.filter(function (c) { return c && c.id && c.name && c.kind !== 'npc'; }).map(function (c) {
        var d = c.data || {}, txt = [d.persona, d.personality, d.identity, Array.isArray(d.tags) ? d.tags.join(' ') : '', c.desc].filter(Boolean).join(' ');
        return { kind: 'char', id: c.id, name: String(c.name).slice(0, 12), avatar: typeof c.avatar === 'string' ? c.avatar : '', persona: AI.guess(txt, c.id) };
      });
    }).catch(function () { DATA.chars = []; }).then(function () { DATA.loaded = true; return DATA.chars; });
  }
  function hueOf(p) { return hash((p && (p.id || p.name)) || '?') % 360; }
  function avatar(p, cls) {
    var nm = (p && p.name) || '?', src = p && p.avatar;
    if (src && /^(https?:|data:image\/|\/|\.\.?\/|blob:)/.test(src)) return '<span class="hp-av ' + (cls || '') + '"><img src="' + esc(src) + '" alt="" loading="lazy" decoding="async" draggable="false"></span>';
    return '<span class="hp-av ' + (cls || '') + '" style="--h:' + hueOf(p) + '"><b>' + esc(p && p.kind === 'me' ? '你' : nm.charAt(0)) + '</b></span>';
  }
  function personaZh(id) { var p = AI.PERSONAS.filter(function (x) { return x.id === id; })[0]; return p ? p.zh : ''; }
  function seatsFor(room) {
    var out = [{ kind: 'me', id: 'me', name: '你', avatar: '', persona: '' }], used = {}, gi = 0;
    var pool = shuffled(DATA.chars);
    for (var k = 0; k < room.n - 1; k++) {
      var c = room.seats[k] || { kind: 'auto' }, p = null;
      if (c.kind === 'char') { p = DATA.chars.filter(function (x) { return x.id === c.id; })[0] || null; if (p && used[p.id]) p = null; }
      else if (c.kind === 'guest') { var gx = guest(+String(c.id).slice(1) || 0); if (!used[gx.id]) p = gx; }
      if (!p) { while (pool.length && used[pool[0].id]) pool.shift(); p = pool.length ? pool.shift() : null; }
      if (!p) { do { p = guest(gi++); } while (used[p.id] && gi < 40); }
      used[p.id] = 1;
      var seat = Object.assign({}, p);
      seat.lv = clamp(+c.lv || +room.ailv || 3, 1, 5);
      out.push(seat);
    }
    return out.map(function (x, i) { x.hue = hueOf(x); x.pitch = x.kind === 'me' ? 1 : 0.8 + (hash(x.id) % 60) / 100; x.seat = i; return x; });
  }

  // ═════════════════════════ 暫停得住的時鐘與計時器 ═════════════════════════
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

  // ═════════════════════════ 畫面：大廳 ═════════════════════════
  var S = { screen: 'lobby', run: null, last: null };
  function show(screen, html) {
    S.screen = screen; root.setAttribute('data-screen', screen);
    viewEl.innerHTML = html; viewEl.scrollTop = 0;
  }
  function topbar(title, sub, right) {
    return '<header class="hp-top"><button class="hp-ib" data-a="back" aria-label="返回">' + ic('back') + '</button><div class="hp-tt"><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div><div class="hp-tr">' + (right || '') + '</div></header>';
  }
  function lobby() {
    var live = liveSave();
    var h = '<div class="hp-lobby">' + topbar('大心臟', '桌遊俱樂部', '<button class="hp-ib" data-a="settings" aria-label="設定">' + ic('gear') + '</button>');
    h += '<section class="hp-hero"><div class="hp-logo" aria-hidden="true"><span class="hp-logo-heart">' + A.suit('H', 'currentColor') + '</span><span class="hp-logo-ring"></span><span class="hp-logo-ring r2"></span></div>';
    h += '<h1>大心臟 <em>HEART PANIC</em></h1><p>翻牌、喊數，喊到的數字一翻出來——或是兔子小丑跳出來——就拍！<br>最後一個拍的人，把中央的牌全部收走。</p>';
    h += '<div class="hp-fan" aria-hidden="true">' + [{ r: 1, s: 'H' }, { r: 0, joker: 'B' }, { r: 7, s: 'S' }].map(function (c, i) { return '<span class="hp-fc f' + i + '">' + A.face(c) + '</span>'; }).join('') + '</div></section>';
    if (live) h += '<button class="hp-resume" data-a="resume">' + ic('play') + '<span><b>繼續上一局</b><small>' + esc(live.room.n + ' 人 · ' + modeOf(live.room.mode).zh + ' · 中央 ' + live.s.center.length + ' 張') + '</small></span></button>';
    h += '<div class="hp-main-acts"><button class="hp-big pri" data-a="quick">' + ic('heart') + '<span><b>快速開始</b><small>經典 · 4 人 · 1 副含鬼牌</small></span></button>';
    h += '<button class="hp-big" data-a="room">' + ic('sliders') + '<span><b>建立房間</b><small>人數、副數、房規、AI 對手</small></span></button>';
    h += '<button class="hp-big" data-a="duel">' + ic('duel') + '<span><b>雙人對決</b><small>你和一位角色一對一</small></span></button>';
    h += '<button class="hp-big" data-a="team">' + ic('team') + '<span><b>團隊戰</b><small>2v2／3v3，和角色組隊</small></span></button>';
    h += '<button class="hp-big off" data-a="online" aria-disabled="true">' + ic('globe') + '<span><b>和朋友連線</b><small>線上連線還沒開放</small></span></button></div>';
    h += '<nav class="hp-sub-acts"><button data-a="rules">' + ic('book') + '<span>規則</span></button><button data-a="records">' + ic('trophy') + '<span>戰績與成就</span></button><button data-a="themes">' + ic('palette') + '<span>主題</span></button></nav>';
    h += '<p class="hp-fine">AI 只看得到桌上公開的牌，跟你遵守一樣的規則；好感度與人設都不會讓 TA 偷看。</p></div>';
    show('lobby', h);
  }

  // ═════════════════════════ 開房 ═════════════════════════
  function seg(name, opts, cur, dis) {
    return '<div class="hp-seg" role="radiogroup">' + opts.map(function (o) { var v = o[0], on = String(v) === String(cur); return '<button role="radio" aria-checked="' + on + '" class="' + (on ? 'on' : '') + '" data-set="' + name + '" data-v="' + esc(v) + '"' + (dis ? ' disabled' : '') + '>' + esc(o[1]) + '</button>'; }).join('') + '</div>';
  }
  function tog(name, on, label, note) {
    return '<button class="hp-tog' + (on ? ' on' : '') + '" role="switch" aria-checked="' + !!on + '" data-tog="' + name + '"><span class="hp-tog-t"><b>' + esc(label) + '</b>' + (note ? '<small>' + esc(note) + '</small>' : '') + '</span><i aria-hidden="true"></i></button>';
  }
  function roomScreen() {
    var r = ROOM.rules, total = E.deckSize(r), per = Math.floor(total / ROOM.n), extra = total % ROOM.n;
    var h = '<div class="hp-room">' + topbar('建立房間', modeOf(ROOM.mode).zh, '<button class="hp-ib" data-a="copy" aria-label="複製房間配置">' + ic('copy') + '</button>');
    h += '<div class="hp-scroll">';
    h += '<section class="hp-card"><h3>模式</h3><div class="hp-modes">' + MODES.map(function (m) { return '<button class="hp-mode' + (ROOM.mode === m.id ? ' on' : '') + '" data-mode="' + m.id + '">' + ic(m.icon) + '<b>' + m.zh + '</b><small>' + esc(m.note) + '</small></button>'; }).join('') + '</div></section>';
    h += '<section class="hp-card"><h3>01 房間</h3>';
    h += '<label class="hp-row"><span>人數</span>' + seg('n', NS.map(function (x) { return [x, String(x)]; }), ROOM.n) + '</label>';
    h += '<label class="hp-row col"><span>隊伍</span><div class="hp-seg" role="radiogroup">' + [[0, '個人戰'], [2, '2 人一隊'], [3, '3 人一隊']].map(function (o) {
      var on = (r.teams || 0) === o[0], can = E.teamsOk(ROOM.n, o[0]) || o[0] === 2 || o[0] === 3;
      return '<button role="radio" aria-checked="' + on + '" class="' + (on ? 'on' : '') + '" data-set="teams" data-v="' + o[0] + '"' + (can ? '' : ' disabled') + '>' + o[1] + '</button>';
    }).join('') + '</div></label>';
    if (r.teams) {
      h += '<p class="hp-note">' + esc(teamLabel(ROOM.n, r.teams) + '：座位輪流分隊，隊友不會坐在一起。全隊都過關，這一隊才算過關；只剩一隊時結束。') + '</p>';
      h += tog('tshare', r.tshare, '隊友分攤收牌', '誰要收牌，就由他和還沒過關的隊友輪流平分');
    }
    h += '<label class="hp-row"><span>撲克牌</span>' + seg('decks', [[1, '1 副'], [2, '2 副'], [3, '3 副']], r.decks) + '</label>';
    h += tog('joker', r.joker, '加入鬼牌', '每副 2 張（紅、黑兔子小丑，效果完全相同）');
    h += '<div class="hp-sum"><div><b>' + total + '</b><small>總牌數</small></div><div><b>' + per + '</b><small>每人至少</small></div><div><b>' + (extra ? extra + ' 人 +1' : '剛好分完') + '</b><small>額外分配（依座位順序）</small></div></div>';
    h += '<label class="hp-row"><span>空手後過關</span>' + seg('clear', [[1, '1 次'], [3, '3 次'], [5, '5 次']], r.clear, r.strict) + '</label>';
    h += '<label class="hp-row col"><span>多人誤拍處罰</span>' + seg('mis', [['first', '最先誤拍者收牌'], ['last', '最後誤拍者收牌'], ['split', '所有誤拍者平分']], r.mis) + '</label>';
    h += '<label class="hp-row"><span>節奏</span>' + seg('pace', [['casual', '休閒'], ['standard', '標準'], ['fast', '快速']], r.pace) + '</label>';
    h += '<label class="hp-row col"><span>喊數方式</span>' + seg('call', [['both', '文字＋語音'], ['silent', '無聲'], ['memory', '記憶挑戰'], ['full', '完全記憶']], r.call) + '</label>';
    h += '</section>';
    h += '<section class="hp-card"><h3>06 加碼房規 <small>（預設全關；鬼牌重置預設開）</small></h3>' + HOUSE.map(function (x) { return tog(x[0], r[x[0]], x[1], x[2]); }).join('') + '</section>';
    h += '<section class="hp-card"><h3>AI 對手</h3><label class="hp-row"><span>預設難度</span>' + seg('ailv', AI.LEVELS.slice(1).map(function (L, i) { return [i + 1, L.zh]; }), ROOM.ailv) + '</label>';
    h += '<p class="hp-note">' + esc(AI.LEVELS[ROOM.ailv].zh + '：反應 ' + AI.LEVELS[ROOM.ailv].lo + '～' + AI.LEVELS[ROOM.ailv].hi + ' ms，失誤率約 ' + Math.round(AI.LEVELS[ROOM.ailv].err * 100) + '%') + '</p>';
    h += '<div class="hp-seats">' + seatChips() + '</div></section>';
    h += '<section class="hp-card"><h3>房間配置</h3><p class="hp-note">' + esc(roomText(ROOM)) + '</p><div class="hp-btns"><button class="hp-btn" data-a="copy">' + ic('copy') + '複製房間配置</button><button class="hp-btn" data-a="paste">貼上配置代碼</button></div></section>';
    h += '</div><footer class="hp-foot"><button class="hp-btn pri wide" data-a="start">' + ic('play') + '開始（' + ROOM.n + ' 人）</button></footer></div>';
    show('room', h);
  }
  function seatChips() {
    var t = ROOM.rules.teams, tm = function (i) { var k = teamOf(ROOM.n, t, i); return k < 0 ? '' : ' style="--tc:' + teamColor(k) + '" data-team="' + k + '"'; };
    var h = '<button class="hp-chip me"' + tm(0) + '>' + avatar({ kind: 'me', name: '你' }) + '<span>你' + (t ? '<small>' + teamName(teamOf(ROOM.n, t, 0)) + '</small>' : '') + '</span></button>';
    for (var k = 0; k < ROOM.n - 1; k++) {
      var c = ROOM.seats[k] || { kind: 'auto' }, p = null;
      if (c.kind === 'char') p = DATA.chars.filter(function (x) { return x.id === c.id; })[0];
      else if (c.kind === 'guest') p = guest(+String(c.id).slice(1) || 0);
      var lv = clamp(+c.lv || ROOM.ailv, 1, 5);
      var tk = teamOf(ROOM.n, t, k + 1), mate = t && tk === teamOf(ROOM.n, t, 0);
      h += '<button class="hp-chip" data-seat="' + k + '"' + tm(k + 1) + '>' + (p ? avatar(p) : '<span class="hp-av auto"><b>?</b></span>') + '<span>' + esc(p ? p.name : '隨機') + '<small>' + (t ? (mate ? '隊友 · ' : teamName(tk) + ' · ') : '') + AI.LEVELS[lv].zh + '</small></span></button>';
    }
    return h;
  }
  function seatSheet(k) {
    var c = ROOM.seats[k] || { kind: 'auto' }, lv = clamp(+c.lv || ROOM.ailv, 1, 5);
    var h = '<div class="hp-sheet"><header><b>第 ' + (k + 2) + ' 位</b><button class="hp-ib" data-a="close">' + ic('close') + '</button></header>';
    h += '<label class="hp-row col"><span>難度</span>' + seg('seatlv', AI.LEVELS.slice(1).map(function (L, i) { return [i + 1, L.zh]; }), lv) + '</label>';
    h += '<div class="hp-pick"><button class="hp-pk' + (c.kind === 'auto' ? ' on' : '') + '" data-pick="auto"><span class="hp-av auto"><b>?</b></span><span>隨機</span></button>';
    DATA.chars.forEach(function (p) { h += '<button class="hp-pk' + (c.kind === 'char' && c.id === p.id ? ' on' : '') + '" data-pick="char:' + esc(p.id) + '">' + avatar(p) + '<span>' + esc(p.name) + '<small>' + personaZh(p.persona) + '</small></span></button>'; });
    GUESTS.forEach(function (g, i) { var p = guest(i); h += '<button class="hp-pk' + (c.kind === 'guest' && c.id === p.id ? ' on' : '') + '" data-pick="guest:' + p.id + '">' + avatar(p) + '<span>' + esc(p.name) + '<small>來賓 · ' + personaZh(p.persona) + '</small></span></button>'; });
    h += '</div></div>';
    openSheet(h, { seat: k });
  }
  var SHEET = null;
  function openSheet(html, ctx) { SHEET = ctx || {}; sheetWrap.innerHTML = html; sheetWrap.hidden = false; requestAnimationFrame(function () { sheetWrap.classList.add('on'); }); }
  function closeSheet() { SHEET = null; sheetWrap.classList.remove('on'); setTimeout(function () { if (!SHEET) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; } }, 260); }
  function copyText(t) {
    var done = function () { toast('已複製房間配置'); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).then(done, function () { fallbackCopy(t); }); return; } } catch (e) { /* 改用備用方法 */ }
    fallbackCopy(t);
  }
  function fallbackCopy(t) {
    var ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta); toast(ok ? '已複製房間配置' : '複製失敗，請手動選取文字');
  }

  // ═════════════════════════ 規則、戰績、主題、設定 ═════════════════════════
  function rulesScreen() {
    var h = '<div class="hp-doc">' + topbar('規則', '大心臟 HEART PANIC') + '<div class="hp-scroll">';
    h += '<section class="hp-card"><h3>怎麼玩</h3><ol class="hp-ol"><li>洗牌後依座位順序一張一張發完，除不盡的牌由前面的座位各多一張。牌全部面朝下，誰都不能偷看自己的牌。</li><li>隨機選一位先開始，順時針輪流；輪到你就點自己的牌堆，翻開最上面一張放到中央，同時喊出目前的數字（從 1 開始，喊到 13 再回到 1）。</li><li>翻出來的牌<b>剛好等於喊的數字</b>，或是翻出<b>鬼牌</b>——全員搶拍！</li><li>最後一個拍的人，或時限內沒拍的人，把中央整疊牌收到自己牌堆底部。</li><li>沒事卻拍下去＝誤拍，也要收牌。</li><li>牌出完的人不用再翻牌，但還是要一起拍；空手後正確拍滿指定次數就過關。最先過關的是第一名，一直玩到只剩最後一個人。</li></ol></section>';
    h += '<section class="hp-card"><h3>判定表</h3><div class="hp-judge">' + [[1, 1, 'A'], [7, 7, '7'], [11, 11, 'J'], [12, 12, 'Q'], [13, 13, 'K']].map(function (x) { return '<div><span class="hp-mini">' + A.face({ r: x[1], s: 'H' }) + '</span><b>喊 ' + x[0] + '</b><small>翻到 ' + x[2] + ' → 拍</small></div>'; }).join('') + '<div><span class="hp-mini">' + A.face({ r: 0, joker: 'R' }) + '</span><b>任何數字</b><small>鬼牌 → 拍</small></div></div><p class="hp-note">花色不影響判定；紅、黑鬼牌效果完全一樣。鬼牌事件結束後，由翻出鬼牌的人從 1 重新喊（房規「鬼牌重置」，預設開）；如果他已經沒牌，就由下一位有牌的人從 1 開始。</p></section>';
    h += '<section class="hp-card"><h3>誤拍與處罰</h3><p>好幾個人同時誤拍時，依房間設定：最先誤拍者收牌、最後誤拍者收牌，或所有誤拍者平分。牌還在空中翻轉、還沒翻開就拍，也算誤拍。重複連點只算第一下。</p></section>';
    h += '<section class="hp-card"><h3>加碼房規（預設關）</h3><ul class="hp-ul">' + HOUSE.map(function (x) { return '<li><b>' + x[1] + '</b>：' + x[2] + '</li>'; }).join('') + '<li><b>無聲／記憶挑戰／完全記憶</b>：只看文字、只聽語音，或兩者都沒有，全靠自己記喊到幾。</li></ul></section>';
    h += '<section class="hp-card"><h3>團隊戰 2v2／3v3</h3><ul class="hp-ul"><li><b>分隊</b>：座位輪流分隊（紅藍紅藍…），隊友不會坐在一起。4～16 人可以兩人一隊；6 或 12 人可以三人一隊。</li><li><b>隊友分攤</b>（預設開）：誰要收牌，就由他和還沒過關的隊友輪流平分；已經過關的隊友不受影響。</li><li><b>勝負</b>：全隊都過關，這一隊才算過關；只剩一隊還沒過關時結束。個人名次照樣記錄。</li></ul></section>';
    h += '<section class="hp-card"><h3>心跳失序特殊牌（選用）</h3><div class="hp-sp">' + E.SPECIALS.map(function (x) { return '<div><span class="hp-mini">' + A.face({ r: -1, sp: x.code }) + '</span><b>' + x.zh + '</b><small>' + x.note + '</small></div>'; }).join('') + '</div><p class="hp-note">特殊牌不參與數字配對，也不會被「雙重心跳、三明治、花色共鳴」算進去。</p></section>';
    h += '<section class="hp-card"><h3>AI 與公平</h3><p>AI 的拍牌判斷和聊天模型分開，只看得到中央公開的牌、目前喊數與房規，模擬反應時間、注意力與手滑；好感度、人設都不會給 TA 任何隱藏資訊。主題只改變美術、音效及動畫，不提供額外情報或競技優勢。</p><p class="hp-note">線上連線還沒開放：之後會由伺服器負責計時、延遲補償、防作弊與斷線處理。</p></section>';
    h += '</div></div>';
    show('rules', h);
  }
  function recordsScreen() {
    var h = '<div class="hp-doc">' + topbar('戰績與成就', '') + '<div class="hp-scroll">';
    h += '<section class="hp-card"><div class="hp-sum"><div><b>' + ST.games + '</b><small>對局</small></div><div><b>' + ST.wins + '</b><small>冠軍</small></div><div><b>' + msTxt(ST.best) + '</b><small>最快反應</small></div><div><b>' + ST.correct + '</b><small>正確拍牌</small></div></div></section>';
    h += '<section class="hp-card"><h3>成就</h3><div class="hp-achs">' + ACH.map(function (a) { var got = ST.ach[a.id]; return '<div class="hp-ach' + (got ? ' got' : '') + '"><i>' + (got ? ic('star') : ic('lock')) + '</i><b>' + a.zh + '</b><small>' + esc(a.note) + '</small></div>'; }).join('') + '</div></section>';
    h += '<section class="hp-card"><h3>最近的對局</h3>' + (ST.hist.length ? '<ul class="hp-hist">' + ST.hist.slice(0, 12).map(function (x) { var d = new Date(x.at); return '<li><b>' + (x.team ? '隊伍' : '') + '第 ' + x.rank + ' 名</b><span>' + esc(modeOf(x.mode).zh + ' · ' + x.n + ' 人') + '</span><small>' + (d.getMonth() + 1) + '/' + d.getDate() + ' · 平均 ' + msTxt(x.avg) + '</small></li>'; }).join('') + '</ul>' : '<p class="hp-note">還沒有對局紀錄。</p>') + '</section>';
    h += '</div></div>';
    show('records', h);
  }
  function themesScreen() {
    var h = '<div class="hp-doc">' + topbar('主題', '') + '<div class="hp-scroll"><p class="hp-note pad">主題只改變美術、音效及動畫，不提供額外情報或競技優勢；同一個主題裡每張牌的卡背都一模一樣。全部可以免費試用。</p><div class="hp-themes">';
    A.THEMES.forEach(function (t) {
      h += '<button class="hp-th' + (SET.theme === t.id ? ' on' : '') + '" data-theme="' + t.id + '" style="--a:' + t.vars['--hp-acc'] + ';--f:' + t.vars['--hp-felt'] + ';--f2:' + t.vars['--hp-felt2'] + '"><span class="hp-th-prev"><span class="hp-th-c">' + A.back(t.id) + '</span><span class="hp-th-c c2">' + A.face({ r: 0, joker: 'R' }) + '</span></span><b>' + t.name + '</b><small>' + t.en + ' · ' + t.tag + '</small></button>';
    });
    h += '</div></div></div>';
    show('themes', h);
  }
  function settingsSheet() {
    var h = '<div class="hp-sheet"><header><b>設定</b><button class="hp-ib" data-a="close">' + ic('close') + '</button></header><div class="hp-sheet-body">';
    h += tog('s:sfx', SET.sfx, '音效', '洗牌、翻牌、拍牌、鈴鐺');
    h += '<label class="hp-row col"><span>音效音量</span><input type="range" min="0" max="1" step="0.05" value="' + SET.vol + '" data-range="vol"></label>';
    h += tog('s:voice', SET.voice, '喊數語音', '角色用自己的音高喊 1～13');
    h += '<label class="hp-row col"><span>語音音量</span><input type="range" min="0" max="1" step="0.05" value="' + SET.voiceVol + '" data-range="voiceVol"></label>';
    h += tog('s:beat', SET.beat, '背景心跳', '只隨時間與中央牌數加快，不會透露下一張牌');
    h += '<label class="hp-row col"><span>心跳音量</span><input type="range" min="0" max="1" step="0.05" value="' + SET.beatVol + '" data-range="beatVol"></label>';
    h += tog('s:haptics', SET.haptics, '震動', '拍牌、誤拍時輕震（支援的裝置）');
    h += tog('s:autoFlip', SET.autoFlip, '自動翻牌', '輪到你太久沒翻，會自動幫你翻');
    h += tog('s:noFlash', SET.noFlash, '減少閃光', '');
    h += '<label class="hp-row col"><span>動畫</span>' + seg('anim', [['full', '完整'], ['lite', '精簡'], ['off', '減少動態']], SET.anim) + '</label>';
    h += '</div></div>';
    openSheet(h, { settings: true });
  }

  // ═════════════════════════ 牌桌 ═════════════════════════
  var R = null;   // 目前這一局
  function startGame(room, resume) {
    clearTimers(); clockPause(false);
    var seats = resume ? resume.seats : seatsFor(room);
    seats.forEach(function (x) { if (x.kind !== 'me') x.pr = AI.prof(x.lv, x.persona); });
    var s = resume ? resume.s : E.setup({ players: seats.map(function (x) { return { name: x.name }; }), rules: room.rules, seed: Math.floor(Math.random() * 4294967295) });
    R = { s: s, seats: seats, room: JSON.parse(JSON.stringify(room)), mode: room.mode, T0: 0, tok: 0, busy: false, armed: false, paused: false, ended: false, flipT: 0, autoT: 0, winT: 0, missT: 0, flying: null, my: [], quipAt: 0, started: Date.now(), resumed: !!resume };
    S.run = R;
    tableScreen();
    if (resume) {
      if (s.phase === 'slap' || s.phase === 'miss') { var res = E.close(s); handle(res.events, true); }
      paint(); after(700, nextTurn);
    } else {
      dealIntro();
    }
    heartbeat();
  }
  function seatPos(k, m) {
    // 對手沿著上半圈排；人多時往兩側延伸
    var span = Math.min(m > 9 ? 280 : 230, 110 + (m - 1) * 12), a0 = 270 - span / 2, th = m === 1 ? 270 : a0 + span * k / (m - 1);
    var rad = th * Math.PI / 180;
    return { x: 50 + Math.cos(rad) * 41, y: 52 + Math.sin(rad) * 41 };
  }
  function tableScreen() {
    var s = R.s, m = s.n - 1, size = m <= 3 ? 'l' : m <= 7 ? 'm' : 's';
    var h = '<div class="hp-table" data-size="' + size + '">';
    h += '<header class="hp-top in"><button class="hp-ib" data-a="pause" aria-label="暫停">' + ic('pause') + '</button><div class="hp-tt"><b>大心臟</b><small id="hpinfo"></small>' + (s.T ? '<span class="hp-tpills" id="hptp"></span>' : '') + '</div><div class="hp-tr"><button class="hp-ib" data-a="mute" aria-label="音效">' + ic(SET.sfx ? 'sound' : 'mute') + '</button></div></header>';
    h += '<div class="hp-arena" id="hparena"><div class="hp-felt" aria-hidden="true"><span class="hp-pulse"></span><span class="hp-felt-heart">' + A.suit('H', 'currentColor') + '</span></div>';
    for (var i = 1; i < s.n; i++) {
      var p = seatPos(i - 1, m), x = R.seats[i];
      var tk = s.T ? s.team[i] : -1;
      h += '<div class="hp-seat' + (tk >= 0 ? ' tm' + (tk === s.team[0] ? ' mate' : '') : '') + '" data-i="' + i + '" style="left:' + p.x + '%;top:' + p.y + '%' + (tk >= 0 ? ';--tc:' + teamColor(tk) : '') + '">' + avatar(x) + teamTag(tk, true) + '<span class="hp-nm">' + esc(x.name) + '</span><span class="hp-cnt"><i class="hp-stk" aria-hidden="true"></i><b>0</b></span><span class="hp-dots"></span><span class="hp-bub" hidden></span></div>';
    }
    h += '<div class="hp-center" id="hpcenter"><div class="hp-call" id="hpcall" aria-live="polite"></div><div class="hp-pile" id="hppile"></div><div class="hp-ccount" id="hpccount"></div><div class="hp-slaps" id="hpslaps"></div></div>';
    h += '<div class="hp-fx" id="hpfx"></div></div>';
    var t0 = s.T ? s.team[0] : -1;
    h += '<footer class="hp-me"><div class="hp-meinfo' + (t0 >= 0 ? ' tm' : '') + '"' + (t0 >= 0 ? ' style="--tc:' + teamColor(t0) + '"' : '') + '>' + avatar(R.seats[0]) + teamTag(t0, true) + '<span class="hp-nm">你</span><span class="hp-dots" id="hpmydots"></span><span class="hp-bub" id="hpmybub" hidden></span></div>';
    h += '<button class="hp-mypile" id="hpmypile" aria-label="翻牌"><span class="hp-mystack">' + ('<span class="hp-bk">' + A.back(SET.theme) + '</span>').repeat(3) + '</span><b id="hpmycnt">0</b><small id="hpmyhint">等待</small><svg class="hp-ring" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18"/></svg></button>';
    h += '<button class="hp-slap" id="hpslap" aria-label="拍牌（空白鍵）"><span class="hp-slap-h">' + A.suit('H', 'currentColor') + '</span><b>拍！</b></button>';
    h += '<button class="hp-emo" data-a="emote" aria-label="表情">' + ic('smile') + '</button></footer>';
    h += '<div class="hp-ffbar" id="hpff" hidden></div>';
    h += '</div>';
    show('table', h);
    bindTable();
    paint();
  }
  function seatEl(i) { return i === 0 ? $('#hpmypile') : $('.hp-seat[data-i="' + i + '"]'); }
  function relCenter(el) {
    var ar = $('#hparena'); if (!ar || !el) return { x: 0, y: 0 };
    var a = ar.getBoundingClientRect(), b = el.getBoundingClientRect(), c = $('#hppile').getBoundingClientRect();
    return { x: (b.left + b.width / 2) - (c.left + c.width / 2), y: (b.top + b.height / 2) - (c.top + c.height / 2), ax: a.width, ay: a.height };
  }
  function paint() {
    if (!R || S.screen !== 'table') return;
    var s = R.s, v = E.view(s, 0);
    for (var i = 1; i < s.n; i++) {
      var el = seatEl(i); if (!el) continue;
      el.classList.toggle('turn', s.phase !== 'over' && s.turn === i && !R.busy);
      el.classList.toggle('passed', !!s.passed[i]);
      el.classList.toggle('empty', !s.passed[i] && !v.counts[i]);
      $('.hp-cnt b', el).textContent = s.passed[i] ? '第 ' + s.passed[i] + ' 名' : v.counts[i];
      $('.hp-stk', el).style.setProperty('--k', Math.min(6, Math.ceil(v.counts[i] / 6)));
      $('.hp-dots', el).innerHTML = dots(i);
    }
    var mine = v.counts[0];
    $('#hpmycnt').textContent = s.passed[0] ? '第 ' + s.passed[0] + ' 名' : mine;
    $('#hpmypile').classList.toggle('empty', !mine);
    $('#hpmypile').classList.toggle('turn', myTurn());
    $('#hpmyhint').textContent = s.passed[0] ? '已過關' : myTurn() ? '點我翻牌' : !mine ? '空手：拍對 ' + s.rules.clear + ' 次過關' : s.phase === 'over' ? '結束' : '等待';
    $('#hpmydots').innerHTML = dots(0);
    $('#hpccount').textContent = s.center.length ? '中央 ' + s.center.length + ' 張' : '';
    $('#hpinfo').textContent = (s.T ? '團隊戰 ' + teamLabel(s.n, s.rules.teams) : modeOf(R.mode).zh) + ' · ' + PACE_ZH[s.rules.pace] + ' · 空手 ' + s.rules.clear + ' 次過關' + (s.dir < 0 ? ' · 逆向' : '');
    var tp = $('#hptp');
    if (tp) {
      // 四隊以內：每隊一顆膠囊；更多隊：只放自己的隊伍，其他隊用小圓點（過關的填滿）
      var ph = '', dotsH = '', many = s.T > 4;
      for (var t = 0; t < s.T; t++) {
        var mem = [], done = 0, cards = 0; for (var j = 0; j < s.n; j++) if (s.team[j] === t) { mem.push(j); if (s.passed[j]) done++; else cards += s.piles[j].length; }
        if (many && t !== s.team[0]) { dotsH += '<em class="' + (s.tpassed[t] ? 'done' : '') + '" style="--tc:' + teamColor(t) + '" title="' + teamName(t) + '"></em>'; continue; }
        ph += '<i class="' + (s.tpassed[t] ? 'done' : '') + (t === s.team[0] ? ' my' : '') + '" style="--tc:' + teamColor(t) + '"><em></em>' + teamName(t).charAt(0) + (s.tpassed[t] ? ' 第' + s.tpassed[t] : ' ' + done + '/' + mem.length + ' · ' + cards + '張') + '</i>';
      }
      tp.innerHTML = ph + (dotsH ? '<span class="hp-tdots" aria-label="其他隊伍">' + dotsH + '</span>' : '');
    }
    $('#hpslap').classList.toggle('out', !!s.passed[0]);
  }
  function dots(i) {
    var s = R.s; if (s.passed[i] || (s.piles[i].length && !s.clears[i])) return '';
    var h = ''; for (var k = 0; k < s.rules.clear; k++) h += '<i class="' + (k < s.clears[i] ? 'on' : '') + '"></i>';
    return h;
  }
  function myTurn() { return R && R.s.phase === 'flip' && R.s.turn === 0 && !R.busy && !R.flying && !R.paused && !R.s.passed[0]; }

  // ───────── 發牌開場 ─────────
  function dealIntro() {
    R.busy = true; paint();
    sfx('shuffle');
    var fx = $('#hpfx'), n = R.s.n, cnt = anim() ? Math.min(18, n * 3) : 0;
    if (fx && cnt) {
      var deck = document.createElement('div'); deck.className = 'hp-deck'; deck.innerHTML = '<span class="hp-bk a">' + A.back(SET.theme) + '</span><span class="hp-bk b">' + A.back(SET.theme) + '</span>'; fx.appendChild(deck);
      after(820, function () {
        deck.remove();
        for (var k = 0; k < cnt; k++) (function (k) {
          after(k * 55, function () {
            var seat = k % n, el = seatEl(seat), d = relCenter(el), c = document.createElement('span');
            c.className = 'hp-fly'; c.innerHTML = '<span class="hp-bk">' + A.back(SET.theme) + '</span>';
            $('#hpcenter').appendChild(c);
            requestAnimationFrame(function () { c.style.transform = 'translate(' + d.x + 'px,' + d.y + 'px) scale(.42) rotate(' + (seat * 37 % 40 - 20) + 'deg)'; c.style.opacity = '0'; });
            if (k % 3 === 0) sfx('deal', { pitch: 0.9 + Math.random() * 0.2 });
            setTimeout(function () { c.remove(); }, 600);
          });
        })(k);
      });
    }
    after(cnt ? 900 + cnt * 55 + 400 : 300, function () {
      R.busy = false; paint();
      var f = R.s.turn;
      banner(f === 0 ? '你先開始！' : R.seats[f].name + ' 先開始', '順時針輪流 · 從 1 開始喊');
      after(1300, nextTurn);
    });
  }

  // ───────── 輪流翻牌 ─────────
  function flipWait() { return E.PACE[R.s.rules.pace].flip; }
  function nextTurn() {
    if (!R || R.ended || R.paused || R.busy) return;
    var s = R.s;
    if (s.phase === 'over') { gameOver(); return; }
    if (s.phase !== 'flip') return;
    paint();
    var t = s.turn;
    cancel(R.autoT); R.autoT = 0;
    if (t === 0) {
      var mp = $('#hpmypile'); if (mp) { mp.classList.remove('auto'); void mp.offsetWidth; }
      if (SET.autoFlip) {
        var wait = { casual: 6000, standard: 4200, fast: 3000 }[s.rules.pace];
        if (mp) { mp.style.setProperty('--auto', wait + 'ms'); mp.classList.add('auto'); }
        R.autoT = after(wait, function () { R.autoT = 0; if (myTurn()) startFlip(0); });
      }
    } else {
      R.flipT = after(AI.flipDelay(R.seats[t].pr, s.rules.pace), function () { R.flipT = 0; if (R && R.s.phase === 'flip' && R.s.turn === t && !R.busy && !R.flying) startFlip(t); });
    }
  }
  function callShown() { var c = R.s.rules.call; return c === 'both' || c === 'silent'; }
  function callVoiced() { var c = R.s.rules.call; return (c === 'both' || c === 'memory') && R.s.hush <= 0; }
  function startFlip(seat) {
    var s = R.s; if (s.phase !== 'flip' || s.turn !== seat || R.flying || R.busy) return;
    cancel(R.autoT); R.autoT = 0; cancel(R.flipT); R.flipT = 0;
    var mp = $('#hpmypile'); if (mp) mp.classList.remove('auto', 'turn');
    var call = s.count, card = s.piles[seat][0], tok = ++R.tok;
    R.armed = true;
    // 喊數：文字彈出＋語音（依房規）
    if (callShown()) popCall(call); else $('#hpcall').innerHTML = '';
    if (callVoiced()) speakCall(call, R.seats[seat]); else sfx('count', { pitch: 0.9 });
    // 牌從翻牌的人那裡飛到中央，邊飛邊翻開
    var el = document.createElement('div'), from = relCenter(seatEl(seat)), rot = (Math.random() * 16 - 8).toFixed(1);
    el.className = 'hp-pc fly'; el.innerHTML = '<div class="hp-cf">' + A.face(card) + '</div><div class="hp-cb">' + A.back(SET.theme) + '</div>';
    el.style.setProperty('--r', rot + 'deg');
    $('#hppile').appendChild(el);
    var dur = anim() ? (SET.anim === 'lite' ? 260 : 380) : 0;
    el.style.transform = 'translate(' + from.x + 'px,' + from.y + 'px) scale(.5) rotateY(180deg)';
    R.flying = { el: el, seat: seat, tok: tok };
    if (dur) { void el.offsetWidth; el.style.transition = 'transform ' + dur + 'ms cubic-bezier(.2,.75,.25,1)'; el.style.transform = 'translate(0,0) scale(1) rotate(' + rot + 'deg) rotateY(0deg)'; }
    else el.style.transform = 'rotate(' + rot + 'deg)';
    sfx('flip', { pitch: 0.95 + Math.random() * 0.1 });
    paint();
    // 牌面在翻轉過半時才看得到：那一刻規則引擎才真的翻牌，反應時間從這裡起算
    R.revealT = after(Math.round(dur * 0.55), function () { reveal(tok); });
  }
  function reveal(tok) {
    var F = R.flying; if (!F || F.tok !== tok) return;
    var s = R.s;
    if (s.phase !== 'flip' || s.turn !== F.seat) { abortFlip(); return; }   // 牌還沒翻開就有人誤拍
    var res = E.flip(s, F.seat); if (!res.ok) { abortFlip(); return; }
    R.flying = null; R.T0 = clock();
    F.el.classList.remove('fly'); F.el.classList.add('down');
    trimPile();
    var ev = res.events[0];
    if (F.seat === 0) R.myFlips = (R.myFlips || 0) + 1;
    heartbeat();
    handle(res.events.slice(1));
    // 每位還沒過關的 AI 自己判斷要不要拍
    var v = null;
    for (var i = 1; i < s.n; i++) {
      if (s.passed[i]) continue;
      v = E.view(s, i);
      var a = AI.react(v, R.seats[i].pr);
      if (a.slap) (function (i, ms, t) { after(ms, function () { if (R && R.tok === t && !R.ended) doSlap(i, ms); }); })(i, a.ms, tok);
    }
    if (s.phase === 'slap') {
      R.winT = after(E.PACE[s.rules.pace].slap, function () { R.winT = 0; if (R.s.phase === 'slap' && R.tok === tok) resolve(E.close(R.s).events); });
    } else if (s.phase === 'flip') {
      // 沒事：特殊牌效果提示，再換下一位
      if (ev.card && ev.card.sp) spEffect(ev.card.sp);
      R.flipT = after(Math.max(120, flipWait() * 0.35), function () { R.flipT = 0; nextTurn(); });
    }
    paint();
  }
  function abortFlip() {
    var F = R.flying; R.flying = null; if (!F) return;
    F.el.style.transition = 'transform .25s ease, opacity .25s ease'; F.el.style.opacity = '0';
    setTimeout(function () { F.el.remove(); }, 260);
  }
  function trimPile() { var p = $('#hppile'); if (!p) return; var cs = $$('.hp-pc', p); for (var k = 0; k < cs.length - 6; k++) cs[k].remove(); }
  function popCall(n) {
    var el = $('#hpcall'); if (!el) return;
    var lab = n === 1 ? 'A' : n === 11 ? 'J' : n === 12 ? 'Q' : n === 13 ? 'K' : '';
    el.innerHTML = '<span class="hp-num" style="--k:' + (n % 2 ? 1 : -1) + '"><b>' + n + '</b>' + (lab ? '<small>' + lab + '</small>' : '') + '</span>';
  }
  var VOICES = null;
  function speakCall(n, seat) {
    sfx('count', { pitch: 1 });
    if (!SET.voice) return;
    var SS = window.speechSynthesis; if (!SS || typeof SpeechSynthesisUtterance === 'undefined') return;
    try {
      if (!VOICES || !VOICES.length) VOICES = SS.getVoices ? SS.getVoices() : [];
      var u = new SpeechSynthesisUtterance(E.callZh(n)); u.lang = 'zh-TW'; u.rate = 1.35; u.pitch = clamp(seat.pitch || 1, 0.6, 1.6); u.volume = clamp(+SET.voiceVol, 0, 1);
      var v = VOICES.filter(function (x) { return /^zh[-_](TW|HK|Hant)/i.test(x.lang); })[0] || VOICES.filter(function (x) { return /^zh/i.test(x.lang); })[0]; if (v) u.voice = v;
      SS.cancel(); SS.speak(u);
    } catch (e) { /* 略過 */ }
  }
  function spEffect(sp) {
    var d = A.SP[sp]; if (!d) return;
    stamp(d.zh, 'sp', d.c);
  }

  // ───────── 拍牌 ─────────
  function mySlap() {
    if (!R || R.ended || R.paused || R.busy || !R.armed || R.s.passed[0]) return;
    if (R.s.phase === 'over') return;
    // 牌還在空中（還沒翻開）就拍＝提前拍：規則引擎此時還在「翻牌」階段，會判成誤拍
    var ms = R.flying ? 0 : Math.round(clock() - R.T0);
    buzz(14);
    doSlap(0, ms);
  }
  function doSlap(seat, ms) {
    var s = R.s; if (s.phase === 'over' || R.busy) return;
    var before = s.phase, res = E.slap(s, seat, ms);
    if (!res.ok) return;
    var e = res.events[0];
    handSlap(seat, e.ms, e.order, e.ok);
    if (seat === 0 && e.ok) R.my.push(e.ms);
    if (before !== 'slap' && s.phase === 'miss') {
      // 誤拍：先收集同一段時間裡的其他誤拍，再判定
      cancel(R.flipT); R.flipT = 0; cancel(R.autoT); R.autoT = 0;
      if (R.flying) { cancel(R.revealT); abortFlip(); }
      if (!R.missT) R.missT = after(450, function () { R.missT = 0; if (R.s.phase === 'miss') resolve(E.close(R.s).events); });
    }
    if (res.events.length > 1) { cancel(R.winT); R.winT = 0; resolve(res.events.slice(1)); }
  }
  function handSlap(seat, ms, order, ok) {
    var lay = $('#hpslaps'); if (!lay) return;
    var from = relCenter(seatEl(seat)), ang = Math.atan2(from.y, from.x) * 180 / Math.PI + 90;
    var h = document.createElement('div'); h.className = 'hp-hand'; h.style.setProperty('--z', order);
    h.style.setProperty('--ang', ang.toFixed(0) + 'deg');
    h.style.setProperty('--dx', (from.x * 0.12).toFixed(0) + 'px'); h.style.setProperty('--dy', (from.y * 0.12 + order * -3).toFixed(0) + 'px');
    h.innerHTML = A.hand(R.seats[seat].hue);
    lay.appendChild(h);
    sfx(order === 1 ? 'slap' : 'multi', { pitch: 0.95 + Math.random() * 0.1 });
    if (order === 1 && anim()) { var w = document.createElement('span'); w.className = 'hp-wave'; lay.appendChild(w); setTimeout(function () { w.remove(); }, 700); }
    if (ok && order === 1) floatAt(seat, ms + ' ms', 'fast');
    else if (ok) floatAt(seat, ms + ' ms', '');
    if (seat === 0) { var sb = $('#hpslap'); if (sb) { sb.classList.remove('hit'); void sb.offsetWidth; sb.classList.add('hit'); } }
  }
  function clearHands() { var lay = $('#hpslaps'); if (!lay) return; $$('.hp-hand', lay).forEach(function (h) { h.classList.add('out'); setTimeout(function () { h.remove(); }, 300); }); }
  function floatAt(seat, text, cls) {
    var fx = $('#hpfx'), el = seatEl(seat); if (!fx || !el) return;
    var a = $('#hparena').getBoundingClientRect(), b = el.getBoundingClientRect();
    var f = document.createElement('span'); f.className = 'hp-float ' + (cls || ''); f.textContent = text;
    f.style.left = (b.left + b.width / 2 - a.left) + 'px'; f.style.top = (b.top - a.top) + 'px';
    fx.appendChild(f); setTimeout(function () { f.remove(); }, 1300);
  }
  function stamp(text, cls, color) {
    var fx = $('#hpfx'); if (!fx) return;
    var f = document.createElement('div'); f.className = 'hp-stamp ' + (cls || ''); f.textContent = text; if (color) f.style.color = color;
    fx.appendChild(f); setTimeout(function () { f.remove(); }, 1300);
  }
  function banner(title, sub) {
    var fx = $('#hpfx'); if (!fx) return;
    var f = document.createElement('div'); f.className = 'hp-banner'; f.innerHTML = '<b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '');
    fx.appendChild(f); setTimeout(function () { f.remove(); }, 1800);
  }

  // ───────── 判定之後 ─────────
  function resolve(events) {
    if (!R) return;
    cancel(R.winT); R.winT = 0; cancel(R.missT); R.missT = 0; cancel(R.flipT); R.flipT = 0;
    R.busy = true; R.armed = false; R.tok++;
    var wait = handle(events);
    paint();
    after(wait, function () { if (!R) return; R.busy = false; clearHands(); paint(); nextTurn(); });
  }
  /** 依序處理事件（畫面與聲音）；回傳要等多久再繼續 */
  function handle(events, silent) {
    var wait = 0, s = R.s;
    events.forEach(function (e) {
      if (silent) return;
      if (e.t === 'result') {
        if (e.kind === 'hit') {
          var first = e.order[0];
          if (first && e.losers.indexOf(first.seat) < 0) { after(120, function () { floatAt(first.seat, 'PERFECT', 'perfect'); sfx('perfect'); }); quip(first.seat, 'fast'); }
          e.losers.forEach(function (i) { var missed = e.missing.indexOf(i) >= 0; floatAt(i, missed ? '來不及！' : '最後一個', 'late'); shake(i); quip(i, 'last'); });
          if (e.why === 'joker') { jokerPop(); quip(e.order.length ? e.order[Math.floor(Math.random() * e.order.length)].seat : 1, 'joker'); }
          else if (e.why !== 'match') stamp(({ double: '雙重心跳', sandwich: '三明治', suit: '花色共鳴', beat: '心跳共鳴' })[e.why] || '', 'hit');
          wait = Math.max(wait, e.why === 'joker' ? 1500 : 1050);
        } else {
          stamp('MISS', 'miss'); sfx('miss'); buzz(40);
          e.order.forEach(function (x) { shake(x.seat); });
          e.losers.forEach(function (i) { quip(i, 'miss'); });
          wait = Math.max(wait, 1000);
        }
      } else if (e.t === 'collect') {
        var dest = e.to && e.to.length ? e.to.map(function (x) { return x.seat; }) : e.seats;
        after(520, function () { collectAnim(dest); });
        if (e.to && e.to.length > e.seats.length) after(700, function () { e.to.forEach(function (x) { if (e.seats.indexOf(x.seat) < 0) floatAt(x.seat, '分攤 +' + x.n, 'share'); }); });
        wait = Math.max(wait, 1100);
      } else if (e.t === 'pass') {
        if (e.auto && s.T) return;
        after(900, function () { passAnim(e.seat, e.rank); });
        wait = Math.max(wait, 1900);
      } else if (e.t === 'teampass') {
        if (s.phase === 'over' && e.rank === s.T) return;
        var mine = e.team === s.team[0];
        after(2000, function () { teamPassAnim(e); });
        if (mine) after(2100, function () { var m = e.seats.filter(function (j) { return j; }); if (m.length) quip(pick(m), 'win'); });
        wait = Math.max(wait, 3200);
      } else if (e.t === 'reset') {
        after(1000, function () { var who = R && R.s.turn; banner('鬼牌！從 1 重新開始', who === 0 ? '輪到你翻' : R ? R.seats[who].name + ' 先翻' : ''); });
      } else if (e.t === 'reshuffle') {
        after(600, function () { sfx('shuffle'); banner('大家都沒牌了', '中央牌堆重洗再發'); });
        wait = Math.max(wait, 1600);
      } else if (e.t === 'over') {
        wait = Math.max(wait, 1400);
      }
    });
    if (s.phase === 'over' && !silent) after(wait + 200, gameOver);
    if (!silent) ffBar();
    return wait;
  }
  function shake(i) { var el = i === 0 ? $('.hp-meinfo') : seatEl(i); if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  function collectAnim(seats) {
    var pile = $('#hppile'); if (!pile) return;
    var cards = $$('.hp-pc', pile); sfx('collect');
    cards.forEach(function (c, k) {
      var to = seats[k % seats.length], d = relCenter(seatEl(to));
      c.style.transition = 'transform .5s cubic-bezier(.5,0,.3,1) ' + (k * 25) + 'ms, opacity .5s ease ' + (k * 25 + 150) + 'ms';
      c.style.transform = 'translate(' + d.x + 'px,' + d.y + 'px) scale(.35) rotateY(180deg)'; c.style.opacity = '0';
      setTimeout(function () { c.remove(); }, 700 + k * 25);
    });
    $('#hpcall').innerHTML = '';
  }
  function jokerPop() {
    var fx = $('#hpfx'); if (!fx) return; sfx('bell');
    var j = document.createElement('div'); j.className = 'hp-joker'; j.innerHTML = A.rabbit(Math.random() < 0.5 ? 'R' : 'B') + '<b>JOKER!</b>';
    fx.appendChild(j); setTimeout(function () { j.remove(); }, 1700);
  }
  function passAnim(seat, rank) {
    sfx('pass'); quip(seat, 'pass');
    var s = R.s, sub = '第 ' + rank + ' 名';
    if (s.T) {
      var left = 0; for (var j = 0; j < s.n; j++) if (s.team[j] === s.team[seat] && !s.passed[j]) left++;
      sub = teamName(s.team[seat]) + (left ? ' · 隊上還有 ' + left + ' 人' : ' · 全員過關');
    }
    banner(seat === 0 ? '你過關了！' : R.seats[seat].name + ' 過關', sub);
    confetti(seat);
    if (seat === 0) ffBar();
  }
  function teamPassAnim(e) {
    sfx('win');
    banner(teamName(e.team) + ' 全員過關！', (e.team === R.s.team[0] ? '你的隊伍 · ' : '') + '隊伍第 ' + e.rank + ' 名');
    e.seats.forEach(function (j, k) { setTimeout(function () { confetti(j); }, k * 160); });
    ffBar();
  }
  function confetti(seat) {
    if (!anim()) return;
    var fx = $('#hpfx'), el = seatEl(seat); if (!fx || !el) return;
    var a = $('#hparena').getBoundingClientRect(), b = el.getBoundingClientRect(), x = b.left + b.width / 2 - a.left, y = b.top + b.height / 2 - a.top;
    for (var k = 0; k < (SET.anim === 'lite' ? 10 : 22); k++) {
      var c = document.createElement('i'); c.className = 'hp-conf ' + (k % 3 === 0 ? 'h' : k % 3 === 1 ? 's' : 'p');
      c.style.left = x + 'px'; c.style.top = y + 'px';
      var ang = Math.random() * Math.PI * 2, dist = 60 + Math.random() * 110;
      c.style.setProperty('--tx', Math.cos(ang) * dist + 'px'); c.style.setProperty('--ty', Math.sin(ang) * dist - 40 + 'px'); c.style.setProperty('--rt', (Math.random() * 720 - 360) + 'deg');
      c.style.setProperty('--hue', Math.floor(Math.random() * 360));
      fx.appendChild(c); (function (c) { setTimeout(function () { c.remove(); }, 1400); })(c);
    }
  }
  // AI 的吐槽與歡呼（不會透露任何牌）
  function quip(seat, kind) {
    if (!R || seat === 0 || !R.seats[seat] || Math.random() > 0.45) return;
    var now = clock(); if (now - R.quipAt < 900) return; R.quipAt = now;
    bubble(seat, AI.line(R.seats[seat].persona, kind));
  }
  function bubble(seat, text) {
    if (!text) return;
    var el = seat === 0 ? $('#hpmybub') : $('.hp-seat[data-i="' + seat + '"] .hp-bub'); if (!el) return;
    el.textContent = text; el.hidden = false; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    clearTimeout(el._t); el._t = setTimeout(function () { el.hidden = true; }, 2200);
  }
  var EMOS = ['❤️', '😤', '😂', '👏', '😱', '💤'];
  function emoteMenu() {
    var h = '<div class="hp-sheet mini"><div class="hp-emos">' + EMOS.map(function (x) { return '<button data-emo="' + x + '">' + x + '</button>'; }).join('') + '</div></div>';
    openSheet(h, { emote: true });
  }
  function sendEmote(x) {
    closeSheet(); bubble(0, x); sfx('emote');
    if (!R) return;
    var others = []; for (var i = 1; i < R.s.n; i++) if (!R.s.passed[i]) others.push(i);
    if (others.length && Math.random() < 0.6) { var j = pick(others); setTimeout(function () { bubble(j, Math.random() < 0.5 ? pick(EMOS) : AI.line(R.seats[j].persona, 'cheer')); }, 700 + Math.random() * 600); }
  }

  // ───────── 背景心跳：只看時間和中央牌數 ─────────
  function heartbeat() {
    if (!R) return;
    var s = R.s, bpm = s.phase === 'over' ? 0 : Math.round(clamp(68 + s.center.length * 2.2 + Math.min(30, (Date.now() - R.started) / 20000), 64, 150));
    var S2 = SFX(); if (S2) try { S2.heart(!!(bpm && SET.sfx && SET.beat && !R.paused && S.screen === 'table'), bpm); } catch (e) { /* 略過 */ }
    var b = Math.round(bpm / 8) * 8; if (b && b !== R.bpmShown) { R.bpmShown = b; var p = $('.hp-pulse'); if (p) p.style.setProperty('--beat', (60 / b).toFixed(2) + 's'); }
  }

  // ───────── 自己過關之後：觀看或快轉 ─────────
  function ffBar() {
    var bar = $('#hpff'); if (!bar || !R) return;
    if (R.s.passed[0] && R.s.phase !== 'over') {
      var s = R.s, t0 = s.T ? s.team[0] : -1, msg = '你是第 ' + s.passed[0] + ' 名！剩下的人還在比。';
      if (t0 >= 0) msg = s.tpassed[t0] ? '你的隊伍是第 ' + s.tpassed[t0] + ' 名！剩下的隊伍還在比。' : '你過關了！隊友還在努力，幫 TA 們加油。';
      bar.hidden = false; bar.innerHTML = '<span>' + esc(msg) + '</span><button class="hp-btn sm" data-a="ff">' + ic('ff') + '快轉到結算</button>';
    } else bar.hidden = true;
  }
  function fastForward() {
    if (!R || R.ended) return;
    clearTimers(); R.flying = null; R.busy = true;
    var s = R.s, guard = 0;
    if (s.phase === 'slap' || s.phase === 'miss') E.close(s);
    while (s.phase !== 'over' && guard++ < 30000) {
      if (s.phase === 'flip') {
        E.flip(s, s.turn);
        var acts = [];
        for (var i = 1; i < s.n; i++) if (!s.passed[i]) { var a = AI.react(E.view(s, i), R.seats[i].pr); if (a.slap) acts.push([i, a.ms]); }
        acts.sort(function (x, y) { return x[1] - y[1]; });
        var lim = E.PACE[s.rules.pace].slap;
        acts.forEach(function (x) { if (x[1] <= lim && s.phase !== 'over') E.slap(s, x[0], x[1]); });
        if (s.phase === 'slap' || s.phase === 'miss') E.close(s);
      } else E.close(s);
    }
    if (s.phase !== 'over') E.finish(s);
    gameOver();
  }

  // ───────── 暫停 ─────────
  function pause(on, menu) {
    if (!R || R.ended || S.screen !== 'table') return;
    if (on === R.paused) { if (on && menu) pauseSheet(); return; }
    R.paused = on;
    if (on) {
      // 牌還在空中、還沒翻開：收回來，繼續時重新翻（避免暫停時先看到牌面）
      if (R.flying) { cancel(R.revealT); var F = R.flying; R.flying = null; F.el.remove(); R.resumeFlip = F.seat; R.armed = false; }
      clockPause(true); root.classList.add('hp-paused');
      try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* 略過 */ }
      if (menu) pauseSheet();
    } else {
      root.classList.remove('hp-paused'); clockPause(false);
      if (R.resumeFlip != null) { var seat = R.resumeFlip; R.resumeFlip = null; after(600, function () { if (R.s.phase === 'flip' && R.s.turn === seat) { if (seat === 0) nextTurn(); else startFlip(seat); } }); }
      else if (R.s.phase === 'flip' && !R.busy && !R.flipT && !R.autoT) after(400, nextTurn);
    }
    heartbeat();
  }
  function pauseSheet() {
    var h = '<div class="hp-sheet"><header><b>暫停</b></header><div class="hp-sheet-body"><button class="hp-btn pri wide" data-a="unpause">' + ic('play') + '繼續</button><button class="hp-btn wide" data-a="restart">' + ic('replay') + '重新開始</button><button class="hp-btn wide" data-a="settings">' + ic('gear') + '設定</button><button class="hp-btn wide" data-a="quit">' + ic('home') + '離開這一局</button></div></div>';
    openSheet(h, { pause: true });
  }

  // ───────── 結算 ─────────
  function gameOver() {
    if (!R || R.ended) return;
    R.ended = true; clearTimers(); ls('warmth.heart.live', null);
    var S2 = SFX(); if (S2) try { S2.heart(false); } catch (e) { /* 略過 */ }
    var s = R.s, res = E.results(s), me = res.filter(function (x) { return x.seat === 0; })[0];
    var teams = s.T ? E.teamResults(s) : [], myTeam = s.T ? teams.filter(function (x) { return x.team === s.team[0]; })[0] : null;
    var newAch = record(res, me, myTeam);
    if (myTeam ? myTeam.rank === 1 : me && me.rank === 1) sfx('win'); else sfx('pass', { pitch: 0.8 });
    S.last = { res: res, teams: teams, myTeam: myTeam, newAch: newAch, seats: R.seats, room: R.room, mode: R.mode };
    resultScreen();
  }
  function record(res, me, myTeam) {
    if (!me) return [];
    var win = myTeam ? myTeam.rank === 1 : me.rank === 1;
    ST.games++; if (win) ST.wins++;
    if (me.fast && (!ST.best || me.fast < ST.best)) ST.best = me.fast;
    ST.correct += me.correct; ST.miss += me.miss;
    if (R.mode !== 'custom') ST.modes[R.mode] = (ST.modes[R.mode] || 0) + 1;
    ST.hist.unshift({ at: Date.now(), rank: myTeam ? myTeam.rank : me.rank, team: !!myTeam, n: R.s.n, mode: R.mode, avg: me.avg, fast: me.fast });
    ST.hist = ST.hist.slice(0, 30);
    var got = [], add = function (id) { if (!ST.ach[id]) { ST.ach[id] = Date.now(); got.push(id); } };
    if (win) add('first');
    if (myTeam && win) add('team');
    if (R.my.some(function (ms) { return ms > 0 && ms < 200; })) add('god');
    if (!me.miss && (R.myFlips || 0) > 3) add('calm');
    if (me.maxCombo >= 10) add('combo');
    if (win && me.mostAt) add('comeback');
    if (me.last >= 5) add('slow');
    if (['classic', 'chaos', 'speed', 'memory', 'duel'].every(function (m) { return ST.modes[m]; })) add('all');
    saveSt();
    return got;
  }
  function resultScreen() {
    var L = S.last, res = L.res, champ = res[0], seats = L.seats, TR = L.teams || [];
    var nm = function (x) { return x.seat === 0 ? '你' : x.name; };
    var h = '<div class="hp-result">' + topbar('結算', (TR.length ? '團隊戰 ' + teamLabel(res.length, res.length / TR.length) : modeOf(L.mode).zh) + ' · ' + res.length + ' 人');
    if (TR.length) {
      var top = TR[0], bySeat = {}; res.forEach(function (x) { bySeat[x.seat] = x; });
      h += '<div class="hp-scroll"><section class="hp-champ team" style="--tc:' + teamColor(top.team) + '"><div class="hp-champ-avs">' + top.seats.map(function (j) { return avatar(seats[j], 'xl'); }).join('') + '</div><small>冠軍隊伍</small><h2>' + esc(teamName(top.team)) + (L.myTeam && L.myTeam.team === top.team ? '（你的隊伍）' : '') + '</h2><p>' + esc(top.seats.map(function (j) { return nm(bySeat[j]); }).join('、')) + ' · 平均 ' + msTxt(top.avg) + ' · 正確 ' + top.correct + '</p></section>';
      h += '<section class="hp-card"><h3>隊伍名次</h3><div class="hp-ranks">' + TR.map(function (t) {
        return '<div class="hp-trk' + (L.myTeam && L.myTeam.team === t.team ? ' me' : '') + '" style="--tc:' + teamColor(t.team) + '"><span class="hp-rk-n">' + t.rank + '</span><span class="hp-trk-nm"><b>' + esc(teamName(t.team)) + '</b><small>' + esc(t.seats.map(function (j) { return nm(bySeat[j]); }).join('、')) + '</small></span><span class="hp-trk-avs">' + t.seats.map(function (j) { return avatar(seats[j]); }).join('') + '</span><span class="hp-trk-st">平均 ' + msTxt(t.avg) + ' · 正確 ' + t.correct + ' · 誤拍 ' + t.miss + '</span></div>';
      }).join('') + '</div></section>';
    } else h += '<div class="hp-scroll"><section class="hp-champ">' + avatar(seats[champ.seat], 'xl') + '<small>心跳冠軍</small><h2>' + esc(nm(champ)) + '</h2><p>最快 ' + msTxt(champ.fast) + ' · 平均 ' + msTxt(champ.avg) + ' · 最高連擊 ' + champ.maxCombo + '</p></section>';
    if (L.newAch.length) h += '<section class="hp-card ach-new"><h3>解鎖成就</h3><div class="hp-achs">' + L.newAch.map(function (id) { var a = ACH.filter(function (x) { return x.id === id; })[0]; return '<div class="hp-ach got"><i>' + ic('star') + '</i><b>' + a.zh + '</b><small>' + esc(a.note) + '</small></div>'; }).join('') + '</div></section>';
    h += '<section class="hp-card"><h3>' + (TR.length ? '個人表現（過關順序）' : '名次') + '</h3><div class="hp-ranks">';
    res.forEach(function (x) {
      var p = seats[x.seat];
      h += '<div class="hp-rk' + (x.seat === 0 ? ' me' : '') + '"><span class="hp-rk-n">' + x.rank + '</span>' + avatar(p) + '<span class="hp-rk-nm"><b>' + esc(nm(x)) + (x.team >= 0 ? ' ' + teamTag(x.team) : '') + '</b><small>剩 ' + x.cards + ' 張</small></span>';
      h += '<span class="hp-rk-st"><i><b>' + msTxt(x.fast) + '</b>最快</i><i><b>' + msTxt(x.avg) + '</b>平均</i><i><b>' + x.correct + '</b>正確</i><i><b>' + x.miss + '</b>誤拍</i><i><b>' + x.jokers + '</b>鬼牌</i><i><b>' + x.maxCombo + '</b>連擊</i></span></div>';
    });
    h += '</div></section>';
    var by = res.filter(function (x) { return x.avg; }).sort(function (a, b) { return a.avg - b.avg; }), mx = by.length ? by[by.length - 1].avg : 1;
    h += '<section class="hp-card"><h3>反應排行（平均）</h3><div class="hp-bars">' + by.map(function (x) { return '<div class="hp-bar' + (x.seat === 0 ? ' me' : '') + '"><span>' + esc(x.seat === 0 ? '你' : x.name) + '</span><i style="--w:' + Math.max(8, Math.round(x.avg / mx * 100)) + '%"></i><b>' + x.avg + ' ms</b></div>'; }).join('') + '</div></section>';
    // 賽後聊天：角色依名次說一句
    var tRank = {}; TR.forEach(function (t) { tRank[t.team] = t.rank; });
    var talk = res.filter(function (x) { return x.seat !== 0; });
    // 團隊戰：先讓隊友說話
    if (TR.length) { var myT = L.myTeam ? L.myTeam.team : -1; talk.sort(function (a, b) { return (b.team === myT) - (a.team === myT) || a.rank - b.rank; }); }
    talk = talk.slice(0, 3);
    if (talk.length) h += '<section class="hp-card"><h3>賽後</h3><div class="hp-chat">' + talk.map(function (x) { var p = seats[x.seat], won = TR.length ? tRank[x.team] === 1 : x.rank === 1; return '<div class="hp-say">' + avatar(p) + '<p><b>' + esc(p.name) + '</b>' + esc(AI.line(p.persona, won ? 'win' : 'lose')) + '</p></div>'; }).join('') + '</div></section>';
    h += '</div><footer class="hp-foot"><button class="hp-btn" data-a="lobby">' + ic('home') + '大廳</button><button class="hp-btn pri" data-a="again">' + ic('replay') + '再來一局</button></footer></div>';
    show('result', h);
    if ((TR.length ? L.myTeam && L.myTeam.rank === 1 : champ.seat === 0) && anim()) setTimeout(function () { var c = $('.hp-champ'); if (c) c.classList.add('win'); }, 50);
  }

  // ───────── 存檔（離開 App 時）─────────
  function saveLive() {
    if (!R || R.ended || S.screen !== 'table') return;
    var s = JSON.parse(JSON.stringify(R.s)); s.log = s.log.slice(-20);
    ls('warmth.heart.live', { s: s, seats: R.seats.map(function (x) { var o = Object.assign({}, x); delete o.pr; return o; }), room: R.room, at: Date.now() });
  }
  function liveSave() { var L = ls('warmth.heart.live'); if (!L || !L.s || !L.seats || Date.now() - (L.at || 0) > 12 * 3600 * 1000 || L.s.phase === 'over') return null; return L; }
  function leaveTable() {
    if (R && !R.ended) saveLive();
    clearTimers(); clockPause(false);
    var S2 = SFX(); if (S2) try { S2.heart(false); } catch (e) { /* 略過 */ }
    try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* 略過 */ }
    R = null; S.run = null; root.classList.remove('hp-paused');
  }

  // ═════════════════════════ 事件繫結 ═════════════════════════
  function bindTable() {
    var sb = $('#hpslap'), mp = $('#hpmypile'), center = $('#hpcenter');
    var down = function (e) { if (e.button > 0) return; e.preventDefault(); mySlap(); };
    sb.addEventListener('pointerdown', down);
    center.addEventListener('pointerdown', down);
    mp.addEventListener('pointerdown', function (e) { e.preventDefault(); if (myTurn()) startFlip(0); });
  }
  document.addEventListener('keydown', function (e) {
    if (S.screen !== 'table' || !R || e.repeat) return;
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); mySlap(); }
    else if (e.code === 'Enter' || e.key === 'f' || e.key === 'F') { e.preventDefault(); if (myTurn()) startFlip(0); }
    else if (e.code === 'Escape') { if (R.paused) { closeSheet(); pause(false); } else pause(true, true); }
  });
  function goBack() {
    if (S.screen === 'lobby') { leaveTable(); W.back(); return; }
    if (S.screen === 'table') { pause(true, true); return; }
    lobby();
  }
  function act(a, el) {
    switch (a) {
      case 'back': goBack(); return;
      case 'quick': loadChars().then(function () { var room = { mode: 'classic', n: 4, ailv: ROOM.ailv || 3, seats: [], rules: E.mergeRules({}) }; startGame(room); }); return;
      case 'duel': loadChars().then(function () { presetRoom('duel'); saveRoom(); roomScreen(); }); return;
      case 'team': loadChars().then(function () { presetRoom('team'); saveRoom(); roomScreen(); }); return;
      case 'room': loadChars().then(function () { roomScreen(); }); return;
      case 'online': toast('線上連線還沒開放，先和角色們練練手吧'); return;
      case 'rules': rulesScreen(); return;
      case 'records': recordsScreen(); return;
      case 'themes': themesScreen(); return;
      case 'settings': settingsSheet(); return;
      case 'close': if (R && R.paused && S.screen === 'table') pauseSheet(); else closeSheet(); return;
      case 'copy': copyText(roomText(ROOM)); return;
      case 'paste': {
        var t = window.prompt('貼上房間配置（含 HP1- 開頭的代碼）'); if (!t) return;
        var o = parseCode(t); if (!o) { toast('看不懂這個代碼'); return; }
        ROOM.mode = o.mode; ROOM.n = o.n; ROOM.ailv = o.ailv; ROOM.rules = o.rules; saveRoom(); roomScreen(); toast('已套用房間配置'); return;
      }
      case 'start': saveRoom(); startGame(ROOM); return;
      case 'resume': { var L = liveSave(); if (!L) { lobby(); return; } loadChars().then(function () { startGame(L.room, L); }); return; }
      case 'pause': pause(true, true); return;
      case 'unpause': closeSheet(); pause(false); return;
      case 'restart': { var room = R.room; closeSheet(); leaveTable(); ls('warmth.heart.live', null); startGame(room); return; }
      case 'quit': closeSheet(); leaveTable(); ls('warmth.heart.live', null); lobby(); return;
      case 'mute': SET.sfx = !SET.sfx; saveSet(); el.innerHTML = ic(SET.sfx ? 'sound' : 'mute'); heartbeat(); return;
      case 'emote': emoteMenu(); return;
      case 'ff': fastForward(); return;
      case 'lobby': lobby(); return;
      case 'again': { var L2 = S.last; if (L2) startGame(L2.room); else lobby(); return; }
    }
  }
  function onClick(e) {
    var t = e.target.closest('button, [data-a]'); if (!t) return;
    if (t.disabled) return;
    var a = t.getAttribute('data-a');
    if (a) { sfx('tap'); act(a, t); return; }
    if (t.hasAttribute('data-mode')) { presetRoom(t.getAttribute('data-mode')); saveRoom(); sfx('tap'); roomScreen(); return; }
    if (t.hasAttribute('data-seat')) { seatSheet(+t.getAttribute('data-seat')); return; }
    if (t.hasAttribute('data-theme')) { SET.theme = t.getAttribute('data-theme'); saveSet(); sfx('tap'); themesScreen(); return; }
    if (t.hasAttribute('data-emo')) { sendEmote(t.getAttribute('data-emo')); return; }
    if (t.hasAttribute('data-pick')) {
      var k = SHEET && SHEET.seat; if (k == null) return;
      var v = t.getAttribute('data-pick'), cur = ROOM.seats[k] || {};
      if (v === 'auto') ROOM.seats[k] = { kind: 'auto', lv: cur.lv };
      else { var p = v.split(':'); ROOM.seats[k] = { kind: p[0], id: p.slice(1).join(':'), lv: cur.lv }; }
      saveRoom(); closeSheet(); roomScreen(); return;
    }
    if (t.hasAttribute('data-set')) {
      var name = t.getAttribute('data-set'), val = t.getAttribute('data-v');
      sfx('tap');
      if (name === 'seatlv') { var kk = SHEET && SHEET.seat; if (kk == null) return; ROOM.seats[kk] = Object.assign({ kind: 'auto' }, ROOM.seats[kk] || {}, { lv: +val }); saveRoom(); $$('[data-set="seatlv"]', sheetWrap).forEach(function (b) { b.classList.toggle('on', b === t); }); $('.hp-seats') && ($('.hp-seats').innerHTML = seatChips()); return; }
      if (name === 'anim') { SET.anim = val; saveSet(); $$('[data-set="anim"]', sheetWrap).forEach(function (b) { b.classList.toggle('on', b === t); }); return; }
      if (name === 'n') {
        ROOM.n = +val; if (ROOM.mode === 'duel' && ROOM.n !== 2) ROOM.mode = 'custom';
        if (!E.teamsOk(ROOM.n, ROOM.rules.teams)) { ROOM.rules.teams = E.teamsOk(ROOM.n, 2) ? 2 : 0; if (!ROOM.rules.teams && ROOM.mode === 'team') ROOM.mode = 'classic'; }
        if (ROOM.n === 2 && ROOM.mode === 'classic') ROOM.mode = 'duel';
      }
      else if (name === 'teams') {
        var tv = +val; ROOM.rules.teams = tv;
        if (!E.teamsOk(ROOM.n, tv)) ROOM.n = tv === 3 ? (ROOM.n <= 6 ? 6 : 12) : 4;
        ROOM.rules = E.mergeRules(ROOM.rules);
        if (ROOM.mode === 'classic' || ROOM.mode === 'team' || ROOM.mode === 'duel') ROOM.mode = tv ? 'team' : 'classic'; else ROOM.mode = 'custom';
      }
      else if (name === 'ailv') ROOM.ailv = +val;
      else { ROOM.rules[name] = /^\d+$/.test(val) ? +val : val; ROOM.rules = E.mergeRules(ROOM.rules); ROOM.mode = 'custom'; }
      saveRoom(); roomScreen(); return;
    }
    if (t.hasAttribute('data-tog')) {
      var g = t.getAttribute('data-tog'); sfx('tap');
      if (g.indexOf('s:') === 0) { var key = g.slice(2); SET[key] = !SET[key]; saveSet(); t.classList.toggle('on', !!SET[key]); t.setAttribute('aria-checked', !!SET[key]); if (R) heartbeat(); return; }
      ROOM.rules[g] = !ROOM.rules[g]; ROOM.rules = E.mergeRules(ROOM.rules); ROOM.mode = 'custom'; saveRoom(); roomScreen(); return;
    }
  }
  root.addEventListener('click', onClick);
  sheetWrap.addEventListener('click', function (e) {
    if (e.target !== sheetWrap) return;
    if (SHEET && SHEET.pause) { closeSheet(); pause(false); } else if (R && R.paused && S.screen === 'table') pauseSheet(); else closeSheet();
  });
  sheetWrap.addEventListener('input', function (e) { var r = e.target.getAttribute && e.target.getAttribute('data-range'); if (r) { SET[r] = +e.target.value; saveSet(); } });

  // 切到背景、或在餘溫裡切到別的 App：暫停（回來時要自己按繼續）
  document.addEventListener('visibilitychange', function () { if (document.hidden) pause(true, true); });
  window.addEventListener('wos:park', function () { pause(true, true); });
  window.addEventListener('pagehide', function () { saveLive(); var S2 = SFX(); try { if (S2) S2.stop(); } catch (e) { /* 略過 */ } });

  // ───────── 啟動 ─────────
  applySet();
  var hsh = (location.hash || '').slice(1);
  if (hsh === 'rules') rulesScreen(); else if (hsh === 'records') recordsScreen(); else lobby();
  loadChars();
  window.__hp = { get R() { return R; }, E: E, fastForward: fastForward, pause: pause };
})();
