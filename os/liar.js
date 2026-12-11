/* 餘溫桌遊俱樂部 · 謊言公館 LIAR'S MANOR —— 介面（os/liar.js）
 *
 * 入口：os/LiarManor.html（data-wos-root 的 #lm）。從桌遊俱樂部的遊戲目錄進來，返回回俱樂部。
 * 檔案：liar-engine.js（規則）、liar-ai.js（AI）、liar-art.js（牌面、卡背、主題、圖示）、liar-sfx.js（音效）、
 *       liar-3d.js（3D 公館牌桌，需要時才載入；不能用時改用平面牌桌）、liar.css。測試：node tools/liar-test/run.js
 * 公平：AI 只拿 LMEngine.view() 的公開資訊；人設只影響策略傾向與表演。主題只換美術與音色，所有卡背完全一樣。
 *       揭曉之前，任何人的牌都不會送進 3D 場景或畫面（畫面上自己的手牌除外）。
 * 計時：所有遊戲計時器走自己的時鐘（暫停時時鐘停住）；3D 動畫也一起停。
 * 後端：GET /api/characters（kind !== 'npc' 的角色可以入座）。不寫任何角色記憶。線上連線還沒開放。
 * localStorage（每個身分各一份）：warmth.liar.settings／room／stats／live／look（你的形象）／lookimg（你的頭像）／portraits.v1（12 位的頭像截圖）
 * 形象：liar-avatars.js（3D 擬人動物，需要時才載入）。只換外觀、聲音與動畫，不影響規則、AI 與勝率。
 */
(function () {
  'use strict';
  var W = window.WOS || { live: false, api: function () { return Promise.reject(new Error('offline')); }, back: function () { history.back(); } };
  var E = window.LMEngine, AI = window.LMAI, A = window.LMArt;
  var root = document.getElementById('lm'), viewEl = document.getElementById('lmview');
  var sheetWrap = document.getElementById('lmsheet'), toastEl = document.getElementById('lmtoast');
  if (!root || !E || !AI || !A) return;
  function SFX() { return window.LMSfx || null; }
  var REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var STOP = { stop: true };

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
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  var tT = 0;
  function toast(msg, ms) { if (!msg) return; toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2200); }
  function buzz(ms) { if (!SET.haptics) return; try { if (navigator.vibrate) navigator.vibrate(ms || 12); } catch (e) { /* 略過 */ } }
  var TZH = { sun: '太陽', moon: '月亮', star: '星辰', ill: '幻象' };
  var TABLE = { sun: '太陽之桌', moon: '月亮之桌', star: '星辰之桌' };

  // ───────── 設定 ─────────
  var SET_DEF = { sfx: true, vol: 0.85, amb: true, lines: true, speak: false, haptics: true, anim: 'full', view: 'auto', pace: 'normal', theme: 'manor' };
  var SET = Object.assign({}, SET_DEF, ls('warmth.liar.settings') || {});
  function saveSet() { ls('warmth.liar.settings', SET); applySet(); }
  function applySet() {
    var S2 = SFX();
    if (S2) { try { S2.setEnabled(!!SET.sfx); S2.setVolume(+SET.vol); } catch (e) { /* 略過 */ } }
    var th = A.theme(SET.theme);
    Object.keys(th.vars).forEach(function (k) { root.style.setProperty(k, th.vars[k]); });
    root.setAttribute('data-theme', th.id);
    root.classList.toggle('lm-reduce', REDUCE || SET.anim === 'off');
    root.classList.toggle('lm-lite', SET.anim === 'lite');
    try { var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', th.vars['--lm-bg']); } catch (e) { /* 略過 */ }
  }
  function sfx(name) { var S2 = SFX(); if (!S2 || !SET.sfx) return; try { S2.play(name); } catch (e) { /* 略過 */ } }
  function amb(on, kind) { var S2 = SFX(); if (!S2) return; try { S2.amb(!!(on && SET.amb && SET.sfx), kind); } catch (e) { /* 略過 */ } }
  function hush(on) { var S2 = SFX(); if (!S2) return; try { S2.hush(on); } catch (e) { /* 略過 */ } }
  function paceK() { var k = SET.pace === 'slow' ? 1.35 : SET.pace === 'fast' ? 0.62 : 1; return (REDUCE || SET.anim === 'off') ? k * 0.7 : k; }
  document.addEventListener('pointerdown', function () { var S2 = SFX(); try { if (S2) S2.unlock(); } catch (e) { /* 略過 */ } }, true);

  // ───────── 戰績與成就 ─────────
  var ST_DEF = { games: 0, wins: 0, ch: 0, chOk: 0, lies: 0, caught: 0, hidden: 0, chRun: 0, bestRun: 0, tgtWin: {}, ach: {}, hist: [] };
  var ST = Object.assign({}, ST_DEF, ls('warmth.liar.stats') || {});
  ['tgtWin', 'ach'].forEach(function (k) { if (!ST[k] || typeof ST[k] !== 'object') ST[k] = {}; });
  if (!Array.isArray(ST.hist)) ST.hist = [];
  function saveSt() { ls('warmth.liar.stats', ST); }
  var ACH = [
    { id: 'first', zh: '初入公館', note: '完成第一場遊戲' },
    { id: 'liar', zh: '天生騙子', note: '單局三次虛假宣言未被識破' },
    { id: 'eye', zh: '真相之眼', note: '連續三次質疑成功' },
    { id: 'flawless', zh: '無瑕假面', note: '未失去任何信譽並獲勝' },
    { id: 'last', zh: '最後的燭火', note: '僅剩一枚信譽時逆轉獲勝' },
    { id: 'stars', zh: '群星之主', note: '在太陽、月亮、星辰三種指定牌的牌局中都拿下勝利' },
    { id: 'fool', zh: '命運愚者', note: '觸發愚者牌並獲勝', lock: '日月蝕模式開放後解鎖' },
    { id: 'master', zh: '公館主人', note: '累積獲勝 100 場' },
    { id: 'silent', zh: '沉默的智者', note: '在無語音模式中獲勝（關掉角色台詞與朗讀）' },
    { id: 'faces', zh: '千面幻象', note: '使用十種不同身分完成遊戲', lock: '假面謊言模式開放後解鎖' }
  ];
  function unlock(id, got) { if (ST.ach[id]) return; ST.ach[id] = Date.now(); if (got) got.push(id); }

  // ───────── 模式與房規 ─────────
  var MODES = [
    { id: 'M01', zh: '經典謊言', en: 'Classic Liar', meta: '2～6 人・5～15 分鐘・入門', note: '太陽、月亮、星辰、幻象。每輪指定目標牌，透過虛假宣言與質疑淘汰對手。', st: 'play', icon: 'eye' },
    { id: 'M02', zh: '日月蝕', en: 'Eclipse', meta: '3～6 人・10～20 分鐘・進階', note: '加入日蝕、月蝕特殊牌：改變本輪目標、反轉出牌方向。', st: 'soon', icon: 'moon' },
    { id: 'M03', zh: '謊言骰盅', en: "Liar's Dice", meta: '2～6 人・10～20 分鐘・策略', note: '每人 5 顆天體骰，猜全場符號的數量，提高宣言或質疑。', st: 'soon', icon: 'dice' },
    { id: 'M04', zh: '假面謊言', en: 'Masquerade', meta: '4～8 人・15～30 分鐘・身分推理', note: '秘密身分與獨立勝利條件，除了出牌還要藏住真正的目的。', st: 'later', icon: 'mask' },
    { id: 'M05', zh: '鏡像迷局', en: 'Mirror Game', meta: '2～6 人・10～20 分鐘・特殊規則', note: '鏡像牌、交換牌、封印牌，手牌不斷變化。', st: 'later', icon: 'refresh' },
    { id: 'M06', zh: '午夜倒數', en: 'Midnight', meta: '2～6 人・3～8 分鐘・快節奏', note: '每回合只有 5～10 秒，鐘聲響起後越來越短。', st: 'later', icon: 'timer' },
    { id: 'M07', zh: '日月對立', en: 'Celestial War', meta: '4／6 人・15～25 分鐘・團隊', note: '太陽與月亮兩個陣營，隊友配合累積陣營分數。', st: 'later', icon: 'sun' },
    { id: 'M08', zh: '午夜審判', en: 'Judgment', meta: '4～8 人・15～30 分鐘・辯論', note: '提交隱藏卡牌與證詞，討論後投票選出最可疑的人。', st: 'later', icon: 'flag' },
    { id: 'M09', zh: '混沌法則', en: 'Chaos', meta: '2～6 人・10～25 分鐘・隨機', note: '每輪一張全場事件卡，改變目標、手牌上限或出牌順序。', st: 'later', icon: 'star' },
    { id: 'M10', zh: '雙人騙局', en: 'Duel', meta: '2 人・5～15 分鐘・心理博弈', note: '和一位角色一對一，加入預測宣言、反質疑與有限的特殊能力。', st: 'soon', icon: 'duel' },
    { id: 'M11', zh: '無盡公館', en: 'Endless Manor', meta: '1 人＋AI・闖關', note: '逐層挑戰不同人格的 AI，每層牌組、規則、難度都不同。', st: 'later', icon: 'crown' },
    { id: 'M12', zh: '自訂謊言', en: 'Custom Rules', meta: '2～8 人・自由設定・創意工坊', note: '自己建立牌組、設計能力、設定勝利條件。', st: 'later', icon: 'sliders' }
  ];
  var ST_ZH = { play: '可以玩', soon: '製作中', later: '準備中' };
  var OUTFX = [['candle', '燭火熄滅', '燭火全部熄滅即淘汰'], ['mask', '假面破碎', '面具裂開、碎成兩半落在桌上'], ['crystal', '靈魂結晶', '整個人化成透明的結晶'],
    ['sand', '時間沙漏', '製作中'], ['seal', '契約印章', '製作中'], ['stars', '星光消散', '製作中']];
  var TIMES = [[5, '5 秒'], [10, '10 秒'], [15, '15 秒'], [30, '30 秒'], [60, '60 秒'], [0, '不限']];
  var ROOM_DEF = { mode: 'M01', n: 4, ailv: 2, badges: 3, time: 30, outFx: 'candle', seats: [] };
  var ROOM = Object.assign({}, ROOM_DEF, ls('warmth.liar.room') || {});
  function fixRoom(r) {
    r.n = clamp(+r.n || 4, 2, 6); r.ailv = clamp(+r.ailv || 2, 1, 4); r.badges = clamp(+r.badges || 3, 1, 5);
    if (!TIMES.some(function (t) { return t[0] === +r.time; })) r.time = 30; else r.time = +r.time;
    if (['candle', 'mask', 'crystal'].indexOf(r.outFx) < 0) r.outFx = 'candle';
    if (!Array.isArray(r.seats)) r.seats = [];
    r.mode = 'M01'; return r;
  }
  fixRoom(ROOM);
  function saveRoom() { ls('warmth.liar.room', ROOM); }
  function outName(id) { return (OUTFX.filter(function (x) { return x[0] === id; })[0] || OUTFX[0])[1]; }
  function roomJSON(room) {
    return JSON.stringify({ game: '謊言公館', mode: room.mode, modeName: '經典謊言', players: room.n, opponents: 'AI', ai: AI.LEVELS[room.ailv].zh, badges: room.badges, turnSeconds: room.time || '不限', elimination: outName(room.outFx), theme: SET.theme, specialCards: false, randomEvents: false, secretRoles: false, voice: !!(SET.lines || SET.speak) }, null, 2);
  }
  function roomLine(room) { return '經典謊言 · ' + room.n + ' 人 · ' + room.badges + ' 枚信譽｜AI：' + AI.LEVELS[room.ailv].zh + '｜回合：' + (room.time ? room.time + ' 秒' : '不限') + '｜' + outName(room.outFx); }
  function parseRoom(text) {
    try {
      var m = String(text || '').match(/\{[\s\S]*\}/); if (!m) return null;
      var o = JSON.parse(m[0]); if (!o || typeof o !== 'object') return null;
      var lv = AI.LEVELS.map(function (L) { return L && L.zh; }).indexOf(o.ai);
      var fx = OUTFX.filter(function (x) { return x[1] === o.elimination || x[0] === o.elimination; })[0];
      return fixRoom({ n: o.players, ailv: lv > 0 ? lv : +o.ai || 2, badges: o.badges, time: o.turnSeconds === '不限' ? 0 : o.turnSeconds, outFx: fx ? fx[0] : 'candle', seats: [], theme: o.theme });
    } catch (e) { return null; }
  }

  // ───────── 角色與來賓 ─────────
  var DATA = { chars: [], loaded: false };
  var GUESTS = [['夜鴉', 'schemer'], ['緋櫻', 'tsundere'], ['白鴿', 'gentle'], ['琥珀', 'puppy'], ['霧笛', 'kuudere'], ['銀弦', 'rational'], ['蒼月', 'drama'], ['星瑠', 'wave'],
    ['黑羽', 'schemer'], ['雪見', 'kuudere'], ['糖糖', 'puppy'], ['零', 'rational'], ['朱鷺', 'drama'], ['青嵐', 'gentle'], ['紅茶', 'wave'], ['墨', 'tsundere']];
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
    if (src && /^(https?:|data:image\/|\/|\.\.?\/|blob:)/.test(src)) return '<span class="lm-av ' + (cls || '') + '"><img src="' + esc(src) + '" alt="" loading="lazy" decoding="async" draggable="false"></span>';
    if (p && p.kind === 'guest') return '<span class="lm-av g ' + (cls || '') + '">' + A.guestMask(hueOf(p)) + '</span>';
    return '<span class="lm-av ' + (cls || '') + '" style="--h:' + hueOf(p) + '"><b>' + esc(p && p.kind === 'me' ? '你' : nm.charAt(0)) + '</b></span>';
  }
  function persona(id) { return AI.persona(id); }
  function seatsFor(room) {
    var out = [{ kind: 'me', id: 'me', name: '你', avatar: '', persona: '' }], used = {}, gi = 0, pool = shuffled(DATA.chars);
    for (var k = 0; k < room.n - 1; k++) {
      var c = room.seats[k] || { kind: 'auto' }, p = null;
      if (c.kind === 'char') { p = DATA.chars.filter(function (x) { return x.id === c.id; })[0] || null; if (p && used[p.id]) p = null; }
      else if (c.kind === 'guest') { var gx = guest(+String(c.id).slice(1) || 0); if (!used[gx.id]) p = gx; }
      if (!p) { while (pool.length && used[pool[0].id]) pool.shift(); p = pool.length ? pool.shift() : null; }
      if (!p) { do { p = guest(gi++); } while (used[p.id] && gi < 40); }
      used[p.id] = 1;
      var seat = Object.assign({}, p); seat.lv = clamp(+c.lv || +room.ailv || 2, 1, 4);
      out.push(seat);
    }
    return assignLooks(out.map(function (x, i) { x.hue = hueOf(x); x.seat = i; x.color = 'hsl(' + x.hue + ',45%,64%)'; x.pitch = x.kind === 'me' ? 1 : 0.8 + (hash(x.id) % 50) / 100; return x; }), room);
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
  // 等某個動畫做完，但最多等 ms（3D 掉幀、被釋放時遊戲也不會卡住）
  function wait(p, ms) {
    return new Promise(function (res) {
      var done = false, id = after(ms || 4000, function () { if (!done) { done = true; res(false); } });
      Promise.resolve(p).then(function () { if (!done) { done = true; cancel(id); res(true); } }, function () { if (!done) { done = true; cancel(id); res(false); } });
    });
  }

  // ═════════════════════════ 畫面：大廳、模式、房間、規則、戰績、主題 ═════════════════════════
  var S = { screen: 'lobby', last: null };
  function show(screen, html) {
    if (screen !== 'looks') disposePv();
    S.screen = screen; root.setAttribute('data-screen', screen);
    viewEl.innerHTML = html; viewEl.scrollTop = 0;
  }
  function topbar(title, sub, right) {
    return '<header class="lm-top"><button class="lm-ib" data-a="back" aria-label="返回">' + ic('back') + '</button><div class="lm-tt"><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div><div class="lm-tr">' + (right || '') + '</div></header>';
  }
  function eyeLogo() {
    return '<div class="lm-logo" aria-hidden="true"><span class="lm-logo-ring"></span><span class="lm-logo-ring r2"></span><span class="lm-logo-card l">' + A.back() + '</span><span class="lm-logo-card r">' + A.card('moon') + '</span><span class="lm-logo-card c">' + A.card('ill') + '</span></div>';
  }
  function lobby() {
    leaveTable(); amb(false);
    var live = liveSave();
    var h = '<div class="lm-lobby">' + topbar('謊言公館', '桌遊俱樂部', '<button class="lm-ib" data-a="settings" aria-label="設定">' + ic('gear') + '</button>');
    h += '<section class="lm-hero">' + eyeLogo() + '<h1>謊言公館<em>LIAR’S MANOR</em></h1><p>一座只在午夜開放的公館，每位客人都戴著面具。<br>沒有人知道對方手中握著什麼牌——唯一能相信的，只有自己的判斷。</p></section>';
    if (live) h += '<button class="lm-resume" data-a="resume">' + ic('play') + '<span><b>繼續上一局</b><small>' + esc(live.room.n + ' 人 · 第 ' + live.s.roundNo + ' 輪 · ' + (TABLE[live.s.round && live.s.round.target] || '')) + '</small></span></button>';
    h += '<div class="lm-main-acts"><button class="lm-big pri" data-a="quick">' + ic('eye') + '<span><b>快速開始</b><small>經典謊言 · 4 人 · 3 枚信譽</small></span></button>';
    h += '<button class="lm-big" data-a="room">' + ic('sliders') + '<span><b>建立公館房間</b><small>人數、信譽、回合時間、AI、淘汰演出</small></span></button>';
    h += '<button class="lm-big lm-big-look" data-a="looks">' + (MYLOOK ? portrait(MYLOOK) : '<span class="lm-pt auto"><b>' + ic('mask') + '</b></span>') + '<span><b>角色形象</b><small>' + esc(MYLOOK ? lookName(MYLOOK) : '12 位擬人動物 · 7 套服裝 · 360° 預覽') + '</small></span></button>';
    h += '<button class="lm-big" data-a="modes">' + ic('book') + '<span><b>十二種模式</b><small>經典謊言可以玩，其他陸續開放</small></span></button>';
    h += '<button class="lm-big off" data-a="online" aria-disabled="true">' + ic('globe') + '<span><b>和朋友連線</b><small>真人連線還沒開放</small></span></button></div>';
    h += '<nav class="lm-sub-acts"><button data-a="rules">' + ic('help') + '<span>規則</span></button><button data-a="records">' + ic('trophy') + '<span>戰績與成就</span></button><button data-a="themes">' + ic('palette') + '<span>主題</span></button></nav>';
    h += '<p class="lm-fine">AI 只看得到自己的手牌與桌上公開的資訊，跟你遵守一樣的規則；人設只影響說謊與質疑的傾向，不會讓 TA 偷看。</p></div>';
    show('lobby', h);
  }
  function modesScreen() {
    var h = '<div class="lm-doc">' + topbar('十二種模式', '每種模式有自己的規則') + '<div class="lm-scroll"><div class="lm-modes">';
    MODES.forEach(function (m) {
      h += '<button class="lm-mode ' + m.st + '" data-pmode="' + m.id + '"><span class="lm-mode-ic">' + ic(m.icon) + '</span><span class="lm-mode-t"><small>' + m.id + '</small><b>' + esc(m.zh) + ' <em>' + esc(m.en) + '</em></b><i>' + esc(m.meta) + '</i><span>' + esc(m.note) + '</span></span><span class="lm-chip ' + m.st + '">' + ST_ZH[m.st] + '</span></button>';
    });
    h += '</div><p class="lm-note pad">建議的開放順序：經典謊言 → 謊言骰盅、日月蝕、雙人騙局 → 其他模式。特殊牌效果與平衡還在實際對戰測試中。</p></div></div>';
    show('modes', h);
  }
  function seg(name, opts, cur, dis) {
    return '<div class="lm-seg" role="radiogroup">' + opts.map(function (o) { var v = o[0], on = String(v) === String(cur), off = dis && dis.indexOf(v) >= 0; return '<button role="radio" aria-checked="' + on + '" class="' + (on ? 'on' : '') + (off ? ' lock' : '') + '" data-set="' + name + '" data-v="' + esc(v) + '"' + (off ? ' aria-disabled="true"' : '') + '>' + esc(o[1]) + '</button>'; }).join('') + '</div>';
  }
  function tog(name, on, label, note, locked) {
    return '<button class="lm-tog' + (on ? ' on' : '') + (locked ? ' lock' : '') + '" role="switch" aria-checked="' + !!on + '" data-tog="' + name + '"' + (locked ? ' aria-disabled="true"' : '') + '><span class="lm-tog-t"><b>' + esc(label) + '</b>' + (note ? '<small>' + esc(note) + '</small>' : '') + '</span><i aria-hidden="true"></i></button>';
  }
  function roomScreen() {
    var d = E.deckFor(ROOM.n);
    var h = '<div class="lm-room">' + topbar('建立公館房間', '經典謊言 Classic Liar', '<button class="lm-ib" data-a="copy" aria-label="複製房間配置">' + ic('copy') + '</button>');
    h += '<div class="lm-scroll">';
    h += '<button class="lm-mylook" data-a="looks">' + portrait(MYLOOK || { id: 'rabbit' }) + '<span><small>你的形象</small><b>' + esc(MYLOOK ? lookName(MYLOOK) : '還沒選（預設：拉比 · 白兔）') + '</b></span><em>更換</em></button>';
    h += '<section class="lm-card"><h3>房間</h3>';
    h += '<div class="lm-row"><span>遊戲人數</span>' + seg('n', [[2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']], ROOM.n) + '</div>';
    h += '<div class="lm-sum"><div><b>' + d.total + '</b><small>張牌</small></div><div><b>' + d.sun + '／' + d.moon + '／' + d.star + '</b><small>太陽／月亮／星辰</small></div><div><b>' + d.ill + '</b><small>幻象（萬用）</small></div></div>';
    h += '<div class="lm-row col"><span>對手</span>' + seg('opp', [['ai', 'AI 角色'], ['human', '真人'], ['mix', '混合']], 'ai', ['human', 'mix']) + '</div>';
    h += '<div class="lm-row"><span>信譽</span>' + seg('badges', [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']], ROOM.badges) + '</div>';
    h += '<div class="lm-row col"><span>回合時間</span>' + seg('time', TIMES, ROOM.time) + '</div>';
    h += '</section>';
    h += '<section class="lm-card"><h3>AI 對手</h3><div class="lm-row col"><span>AI 難度</span>' + seg('ailv', AI.LEVELS.slice(1).map(function (L, i) { return [i + 1, L.zh]; }), ROOM.ailv) + '</div>';
    h += '<p class="lm-note">' + esc(['', '新手：很少算牌，判斷雜訊大。', '普通：會算自己手上的牌與桌上宣稱的張數。', '困難：算機率，記得大家以前說謊的比例。', '大師：精算機率與每個人的習慣，雜訊很小。'][ROOM.ailv]) + '</p>';
    h += '<div class="lm-seats">' + seatChips() + '</div></section>';
    h += '<section class="lm-card"><h3>演出</h3><div class="lm-row col"><span>淘汰演出</span>' + seg('outFx', OUTFX.map(function (x) { return [x[0], x[1]]; }), ROOM.outFx, ['sand', 'seal', 'stars']) + '</div>';
    h += '<p class="lm-note">' + esc((OUTFX.filter(function (x) { return x[0] === ROOM.outFx; })[0] || OUTFX[0])[2]) + '。淘汰一律是純卡牌淘汰，沒有任何懲罰。</p>';
    h += '<div class="lm-row col"><span>牌桌主題</span>' + seg('theme', A.THEMES.map(function (t) { return [t.id, t.zh]; }), SET.theme) + '</div>';
    h += '<div class="lm-row col"><span>牌桌</span>' + seg('view', [['auto', '自動'], ['3d', '3D 公館'], ['2d', '平面']], SET.view) + '</div>';
    h += tog('s:lines', SET.lines, '角色台詞', '出牌、揭穿、被抓時的一句話（不會透露手上的真假）');
    h += tog('s:speak', SET.speak, '朗讀台詞', '用系統語音念出角色台詞');
    h += '</section>';
    h += '<section class="lm-card"><h3>進階規則</h3>' + tog('x:special', false, '特殊功能牌', '日月蝕、混沌法則模式開放後可用', true) + tog('x:events', false, '隨機事件', '混沌法則模式開放後可用', true) + tog('x:roles', false, '秘密身分', '假面謊言模式開放後可用', true) + tog('x:watch', false, '觀戰', '真人連線開放後可用', true) + '</section>';
    h += '<section class="lm-card"><h3>目前房間配置</h3><p class="lm-note">' + esc(roomLine(ROOM)) + '</p><div class="lm-btns"><button class="lm-btn" data-a="copy">' + ic('copy') + '複製房間配置 JSON</button><button class="lm-btn" data-a="paste">貼上配置</button></div></section>';
    h += '</div><footer class="lm-foot"><button class="lm-btn pri wide" data-a="start">' + ic('play') + '進入公館（' + ROOM.n + ' 人）</button></footer></div>';
    show('room', h);
  }
  function seatChips() {
    var h = '<button class="lm-chipseat me">' + avatar({ kind: 'me', name: '你' }) + '<span>你<small>第 1 位</small></span></button>';
    for (var k = 0; k < ROOM.n - 1; k++) {
      var c = ROOM.seats[k] || { kind: 'auto' }, p = null;
      if (c.kind === 'char') p = DATA.chars.filter(function (x) { return x.id === c.id; })[0];
      else if (c.kind === 'guest') p = guest(+String(c.id).slice(1) || 0);
      var lv = clamp(+c.lv || ROOM.ailv, 1, 4);
      var lk = fixLook(c.look);
      h += '<button class="lm-chipseat" data-seat="' + k + '">' + (p ? avatar(p) : '<span class="lm-av auto"><b>?</b></span>') + '<span>' + esc(p ? p.name : '隨機') + '<small>' + (p ? persona(p.persona).zh + ' · ' : '') + AI.LEVELS[lv].zh + ' · ' + esc(lk ? A.look(lk.id).sp : '形象自動') + '</small></span>' + (lk ? portrait(lk, 'mini') : '') + '</button>';
    }
    return h;
  }
  function seatSheet(k) {
    var c = ROOM.seats[k] || { kind: 'auto' }, lv = clamp(+c.lv || ROOM.ailv, 1, 4);
    var h = '<div class="lm-sheet"><header><b>第 ' + (k + 2) + ' 位客人</b><button class="lm-ib" data-a="close">' + ic('close') + '</button></header><div class="lm-sheet-body">';
    h += '<div class="lm-row col"><span>難度</span>' + seg('seatlv', AI.LEVELS.slice(1).map(function (L, i) { return [i + 1, L.zh]; }), lv) + '</div>';
    var lk = fixLook(c.look);
    h += '<div class="lm-row lm-seatlook">' + portrait(lk) + '<span><small>形象</small><b>' + esc(lk ? lookName(lk) : '自動（每位角色有固定的一隻）') + '</b></span><div class="lm-btns">' + (lk ? '<button class="lm-btn" data-a="seatlookauto">自動</button>' : '') + '<button class="lm-btn pri" data-a="seatlook">選擇形象</button></div></div>';
    h += '<div class="lm-pick"><button class="lm-pk' + (c.kind === 'auto' ? ' on' : '') + '" data-pick="auto"><span class="lm-av auto"><b>?</b></span><span>隨機</span></button>';
    DATA.chars.forEach(function (p) { h += '<button class="lm-pk' + (c.kind === 'char' && c.id === p.id ? ' on' : '') + '" data-pick="char:' + esc(p.id) + '">' + avatar(p) + '<span>' + esc(p.name) + '<small>' + persona(p.persona).zh + '</small></span></button>'; });
    GUESTS.forEach(function (g, i) { var p = guest(i); h += '<button class="lm-pk' + (c.kind === 'guest' && c.id === p.id ? ' on' : '') + '" data-pick="guest:' + p.id + '">' + avatar(p) + '<span>' + esc(p.name) + '<small>假面客 · ' + persona(p.persona).zh + '</small></span></button>'; });
    h += '</div><p class="lm-note">人格只影響策略傾向（說謊、質疑的比例）與台詞，不提供任何情報。</p></div></div>';
    openSheet(h, { seat: k });
  }
  var SHEET = null;
  function openSheet(html, ctx) { SHEET = ctx || {}; sheetWrap.innerHTML = html; sheetWrap.hidden = false; requestAnimationFrame(function () { sheetWrap.classList.add('on'); }); }
  function closeSheet() { SHEET = null; sheetWrap.classList.remove('on'); setTimeout(function () { if (!SHEET) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; } }, 260); }
  function copyText(t, msg) {
    var done = function () { toast(msg || '已複製'); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).then(done, function () { fallbackCopy(t, msg); }); return; } } catch (e) { /* 改用備用方法 */ }
    fallbackCopy(t, msg);
  }
  function fallbackCopy(t, msg) {
    var ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta); toast(ok ? (msg || '已複製') : '複製失敗，請手動選取文字');
  }
  function rulesScreen() {
    var d4 = E.deckFor(4), d5 = E.deckFor(5), d6 = E.deckFor(6);
    var h = '<div class="lm-doc">' + topbar('規則', '經典謊言 Classic Liar') + '<div class="lm-scroll">';
    h += '<section class="lm-card"><h3>牌</h3><div class="lm-cardrow">' + ['sun', 'moon', 'star', 'ill'].map(function (k) { return '<div>' + A.card(k, 'sm') + '<small>' + (k === 'ill' ? '幻象 · 萬用' : TZH[k]) + '</small></div>'; }).join('') + '<div>' + A.back('sm') + '<small>卡背「謊言之眼」</small></div></div>';
    h += '<p class="lm-note">2～4 人：太陽、月亮、星辰各 ' + d4.sun + ' 張＋幻象 ' + d4.ill + ' 張＝' + d4.total + ' 張。5 人 ' + d5.total + ' 張、6 人 ' + d6.total + ' 張。卡面只有天體符號，沒有數字與花色；所有卡背完全一樣。</p></section>';
    h += '<section class="lm-card"><h3>怎麼玩</h3><ol class="lm-ol"><li>每一輪重新洗牌，每位還在場的人拿 5 張隱藏手牌；公館隨機指定本輪目標：太陽之桌、月亮之桌或星辰之桌。</li><li>輪到你時，選 1～3 張牌背面朝上打出，<b>一律宣稱是目標天體</b>——可以如實出牌，也可以用別的牌冒充。</li><li>下一位可以繼續出牌，或者<b>揭穿</b>上一位。揭穿時翻開上一手：只要有一張不是目標也不是幻象，就是說謊。</li><li>揭穿成功，說謊的人失去一枚信譽；揭穿失敗（全部屬實），揭穿的人失去一枚信譽。這一輪結束，重新發牌。</li><li>手上沒牌的人這一輪安全，直接跳過。如果輪了一圈只剩最後出牌的人還有牌，公館會親自開牌：說謊就扣出牌的人，屬實就平安結束。</li><li>信譽歸零就退場觀戰，最後留在桌上的人獲勝。下一輪由剛剛失去信譽的人先出。</li></ol></section>';
    h += '<section class="lm-card"><h3>小提醒</h3><ul class="lm-ul"><li><b>幻象</b>可以代替任何目標天體，揭曉時會扭轉成那個天體。</li><li>桌上一共只有固定數量的目標牌：大家宣稱的張數加上你手上的真牌超過總數，就一定有人說謊。</li><li>點一下座位上的客人，可以看 TA 以前被揭曉的出牌（大家都看過的資訊）。</li></ul></section>';
    h += '<section class="lm-card"><h3>AI 與公平</h3><p>AI 只讀得到自己的手牌、桌上公開的張數、以前揭曉過的結果與牌組組成，看不到別人的牌，也看不到還沒翻開的牌。八種人格（傲嬌、腹黑、理性、三無、犬系、電波、溫柔、戲精）只影響說謊與質疑的傾向、思考時間與表演；表情不會固定對應真假，只有犬系型比較容易露出破綻。主題只改變美術與音色，不提供額外情報。</p></section>';
    h += '</div></div>';
    show('rules', h);
  }
  function recordsScreen() {
    var h = '<div class="lm-doc">' + topbar('戰績與成就', '') + '<div class="lm-scroll">';
    h += '<section class="lm-card"><div class="lm-sum"><div><b>' + ST.games + '</b><small>對局</small></div><div><b>' + ST.wins + '</b><small>勝利</small></div><div><b>' + (ST.ch ? Math.round(ST.chOk / ST.ch * 100) + '%' : '—') + '</b><small>揭穿成功率</small></div><div><b>' + ST.hidden + '</b><small>騙過大家</small></div></div></section>';
    h += '<section class="lm-card"><h3>成就</h3><div class="lm-achs">' + ACH.map(function (a) { var got = ST.ach[a.id]; return '<div class="lm-ach' + (got ? ' got' : '') + (a.lock && !got ? ' locked' : '') + '"><i>' + (got ? ic('star') : ic('lock')) + '</i><b>' + a.zh + '</b><small>' + esc(a.lock && !got ? a.note + '（' + a.lock + '）' : a.note) + '</small></div>'; }).join('') + '</div><p class="lm-note">獎勵都是外觀（卡背、桌面、稱號），不會影響勝率。</p></section>';
    h += '<section class="lm-card"><h3>最近的對局</h3>' + (ST.hist.length ? '<ul class="lm-hist">' + ST.hist.slice(0, 12).map(function (x) { var d = new Date(x.at); return '<li><b>' + (x.rank === 1 ? '勝利' : '第 ' + x.rank + ' 名') + '</b><span>' + esc(x.n + ' 人 · ' + x.rounds + ' 輪 · ' + (x.lv ? AI.LEVELS[x.lv].zh : '')) + '</span><small>' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + '</small></li>'; }).join('') + '</ul>' : '<p class="lm-note">還沒有紀錄，去公館坐坐吧。</p>') + '</section>';
    h += '</div></div>';
    show('records', h);
  }
  function themesScreen() {
    var h = '<div class="lm-doc">' + topbar('主題', '') + '<div class="lm-scroll"><p class="lm-note pad">主題只改變美術與音色，不提供額外情報或競技優勢；同一個主題裡每張牌的卡背都一模一樣。全部免費。</p><div class="lm-themes">';
    A.THEMES.forEach(function (t) {
      var v = t.vars;
      h += '<button class="lm-th' + (SET.theme === t.id ? ' on' : '') + '" data-theme="' + t.id + '" style="--lm-gold:' + v['--lm-gold'] + ';--lm-back:' + v['--lm-back'] + ';--lm-back2:' + v['--lm-back2'] + ';--f:' + v['--lm-felt'] + ';--f2:' + v['--lm-felt2'] + ';--r:' + v['--lm-rim2'] + ';--lm-card-bg:' + v['--lm-card-bg'] + '"><span class="lm-th-prev"><span class="lm-th-c">' + A.back() + '</span><span class="lm-th-c f">' + A.card('star') + '</span></span><b>' + t.zh + '</b><small>' + t.en + ' · ' + t.note + '</small></button>';
    });
    h += '</div></div></div>';
    show('themes', h);
  }
  function settingsSheet() {
    var h = '<div class="lm-sheet"><header><b>設定</b><button class="lm-ib" data-a="close">' + ic('close') + '</button></header><div class="lm-sheet-body">';
    h += tog('s:sfx', SET.sfx, '音效', '發牌、落牌、鐘聲、揭穿');
    h += '<label class="lm-row col"><span>音效音量</span><input type="range" min="0" max="1" step="0.05" value="' + SET.vol + '" data-range="vol"></label>';
    h += tog('s:amb', SET.amb, '背景低鳴', '公館的低音弦，揭穿時會瞬間安靜');
    h += tog('s:lines', SET.lines, '角色台詞', '只在對話泡泡裡顯示');
    h += tog('s:speak', SET.speak, '朗讀台詞', '系統語音');
    h += tog('s:haptics', SET.haptics, '震動', '支援的裝置才有');
    h += '<div class="lm-row col"><span>節奏</span>' + seg('pace', [['slow', '從容'], ['normal', '標準'], ['fast', '快速']], SET.pace) + '</div>';
    h += '<div class="lm-row col"><span>動畫</span>' + seg('anim', [['full', '完整'], ['lite', '精簡'], ['off', '關閉']], SET.anim) + '</div>';
    h += '<div class="lm-row col"><span>牌桌</span>' + seg('view', [['auto', '自動'], ['3d', '3D 公館'], ['2d', '平面']], SET.view) + '</div>';
    h += '<p class="lm-note">牌桌的設定從下一局開始生效。</p></div></div>';
    openSheet(h, { settings: true });
  }

  // ═════════════════════════ 角色形象 CHARACTER SELECT ═════════════════════════
  // 形象只換外觀、聲音與動畫：不改 AI 人設、不影響規則與勝率。3D 模型在 liar-avatars.js（需要時才載入）。
  var LOOK_KEY = 'warmth.liar.look', PORT_KEY = 'warmth.liar.portraits.v1', MEIMG_KEY = 'warmth.liar.lookimg';
  var KIND = { animal: '擬人動物', doll: '玩偶', fantasy: '幻想生物', human: '人類' };
  var KIND_OF = { bear: 'doll', moth: 'fantasy' };
  function lookKind(id) { return KIND_OF[id] || 'animal'; }
  function skinOf(id) { return A.SKINS.filter(function (s) { return s.id === id; })[0] || A.SKINS[0]; }
  function fixLook(l) {
    if (!l || typeof l !== 'object' || !A.look(l.id)) return null;
    var hx = function (v) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : ''; }, acc = {};
    A.ACCS.forEach(function (a) { var v = l.acc && l.acc[a[0]]; if (v === true || v === false) acc[a[0]] = v; });
    return { id: l.id, skin: skinOf(l.skin).id, fur: hx(l.fur), eye: hx(l.eye), acc: acc };
  }
  function lookSig(l) { return JSON.stringify(fixLook(l)); }
  function lookName(l, skin) { var L = A.look(l && l.id); if (!L) return '自動'; return L.zh + ' · ' + L.sp + (skin === false ? '' : ' · ' + skinOf(l.skin).zh); }
  var MYLOOK = fixLook(ls(LOOK_KEY));
  var PORTS = ls(PORT_KEY) || {};
  if (typeof PORTS !== 'object') PORTS = {};
  // 頭像：經典造型的截圖（第一次打開形象畫面時在背景截好）；還沒有就用顏色＋首字
  function portrait(l, cls) {
    var L = A.look(l && l.id);
    if (!L) return '<span class="lm-pt auto ' + (cls || '') + '"><b>?</b></span>';
    var src = '', mi = ls(MEIMG_KEY);
    if (mi && mi.sig === lookSig(l) && mi.url) src = mi.url; else if (PORTS[L.id]) src = PORTS[L.id];
    return '<span class="lm-pt ' + (cls || '') + '" style="--t:' + L.tint + '" data-pt="' + L.id + '">' + (src ? '<img src="' + esc(src) + '" alt="" draggable="false">' : '<b>' + esc(L.zh.charAt(0)) + '</b>') + '</span>';
  }
  // 牌桌上每個座位的形象：房間裡指定的優先；其他照角色 id 配一隻固定的（彼此不重複、避開你的）
  function assignLooks(seats, room) {
    var used = {};
    if (MYLOOK) used[MYLOOK.id] = 1;
    seats.forEach(function (x, i) {
      if (i === 0) { x.look = MYLOOK; return; }
      var c = room.seats[i - 1], l = c && fixLook(c.look);
      if (l) { x.look = l; used[l.id] = 1; }
    });
    seats.forEach(function (x, i) {
      if (i === 0 || x.look) return;
      var n = A.LOOKS.length, st = hash(x.id || x.name) % n;
      for (var j = 0; j < n; j++) { var id = A.LOOKS[(st + j) % n].id; if (!used[id]) { x.look = { id: id, skin: 'classic', fur: '', eye: '', acc: {} }; used[id] = 1; return; } }
      x.look = { id: A.LOOKS[st].id, skin: 'classic', fur: '', eye: '', acc: {} };
    });
    return seats;
  }

  var LK = { pv: null, mod: null, cur: null, target: 'me', back: 'lobby', filter: 'all', capQ: [], capT: 0, tok: 0 };
  function loadAv() {
    if (!LK.mod) LK.mod = import('./liar-avatars.js').then(function (m) { return (m && m.default) || window.LMAv || null; }, function () { LK.mod = null; return null; });
    return LK.mod;
  }
  function disposePv() {
    clearTimeout(LK.capT); LK.capQ = []; LK.tok++;
    if (LK.pv) { try { LK.pv.dispose(); } catch (e) { /* 略過 */ } LK.pv = null; }
  }
  function accNow(l) {
    var M = window.LMAv, o = {};
    if (M && M.accOf) return M.accOf(l);
    A.ACCS.forEach(function (a) { o[a[0]] = !!(l.acc && l.acc[a[0]]); });
    return o;
  }
  function looksScreen(target) {
    disposePv();
    LK.target = target == null ? 'me' : target;
    LK.back = S.screen === 'room' ? 'room' : 'lobby';
    var base = LK.target === 'me' ? MYLOOK : (ROOM.seats[LK.target] && ROOM.seats[LK.target].look);
    LK.cur = fixLook(base) || fixLook({ id: LK.target === 'me' ? 'rabbit' : A.LOOKS[(+LK.target + 1) % A.LOOKS.length].id });
    var sub = LK.target === 'me' ? '你的形象' : '第 ' + (LK.target + 2) + ' 位客人的形象';
    var h = '<div class="lm-looks">' + topbar('角色形象', sub, '<button class="lm-ib" data-a="lookcopy" aria-label="複製形象配置">' + ic('copy') + '</button>');
    h += '<div class="lm-lk"><div class="lm-lk-stage"><div class="lm-lk-3d" id="lmlk3d"><div class="lm-lk-flat" id="lmlkflat"></div></div>';
    h += '<div class="lm-lk-plate" id="lmlkplate"></div>';
    h += '<div class="lm-lk-tools"><button class="lm-ib" data-a="lkface" aria-label="臉部特寫">' + ic('eye') + '</button><button class="lm-ib" data-a="lkhome" aria-label="全身">' + ic('refresh') + '</button></div>';
    h += '<div class="lm-lk-acts" id="lmlkacts"></div><span class="lm-lk-hint">拖曳旋轉 360° · 雙指縮放</span></div>';
    h += '<div class="lm-lk-panel" id="lmlkpanel"></div></div>';
    h += '<footer class="lm-foot"><button class="lm-btn" data-a="lookcopy">' + ic('copy') + '複製形象配置</button><button class="lm-btn pri" data-a="lookok">' + ic('check') + '確認形象</button></footer></div>';
    show('looks', h);
    paintLook();
    var tok = LK.tok, host = $('#lmlk3d');
    host.classList.add('loading');
    loadAv().then(function (M) {
      if (tok !== LK.tok || S.screen !== 'looks') return;
      if (!M || !M.supported || SET.view === '2d') { host.classList.remove('loading'); host.classList.add('flat'); return; }
      var pv = null;
      try { pv = M.preview(host, { look: LK.cur }); } catch (e) { pv = null; }
      if (!pv) { host.classList.remove('loading'); host.classList.add('flat'); return; }
      LK.pv = pv;
      paintLook();
      return pv.ready.then(function () {
        if (tok !== LK.tok) return;
        host.classList.remove('loading'); host.classList.add('on');
        queuePortraits(tok);
      });
    }).catch(function () { if (tok === LK.tok) { host.classList.remove('loading'); host.classList.add('flat'); } });
  }
  // 背景裡一隻一隻截頭像（每隻之間留空檔，不卡畫面）
  function queuePortraits(tok) {
    LK.capQ = A.LOOKS.map(function (L) { return L.id; }).filter(function (id) { return !PORTS[id]; });
    var step = function () {
      if (tok !== LK.tok || !LK.pv) return;
      var id = LK.capQ.shift();
      if (!id) { ls(PORT_KEY, PORTS); return; }
      LK.pv.capture({ id: id, skin: 'classic' }, 144, { bg: '#1B1017' }).then(function (url) {
        if (tok !== LK.tok) return;
        if (url && url.length > 200) { PORTS[id] = url; $$('[data-pt="' + id + '"]').forEach(function (el) { el.innerHTML = '<img src="' + url + '" alt="" draggable="false">'; }); }
        LK.capT = setTimeout(step, 160);
      });
    };
    LK.capT = setTimeout(step, 700);
  }
  function paintLook() {
    var l = LK.cur, L = A.look(l.id), sk = skinOf(l.skin), acc = accNow(l);
    var plate = $('#lmlkplate'), flat = $('#lmlkflat'), acts = $('#lmlkacts'), panel = $('#lmlkpanel');
    if (!panel) return;
    plate.innerHTML = '<small>LIAR’S MANOR · CHARACTER SELECT</small><b>' + esc(L.zh + ' · ' + L.sp) + '</b><span><em>' + L.no + ' ' + L.en + '</em>' + esc(sk.zh) + '</span>';
    if (flat) flat.innerHTML = portrait(l, 'xl') + '<p>這個裝置無法顯示 3D 預覽<br>形象仍會套用在牌桌上</p>';
    var A2 = [['idle2', '待機', L.idle], ['play', '出牌', L.play], ['challenge', '質疑', L.ch], ['win', '勝利', '舉手歡呼'], ['out', '淘汰', '垂頭退場']];
    var EX = [['smile', '微笑'], ['squint', '瞇眼'], ['surprise', '驚訝']];
    acts.innerHTML = A2.map(function (a) { return '<button data-lkact="' + a[0] + '"><b>' + a[1] + '</b><small>' + esc(a[2]) + '</small></button>'; }).join('') + '<i></i>' + EX.map(function (a) { return '<button class="ex" data-lkact="' + a[0] + '"><b>' + a[1] + '</b></button>'; }).join('');
    var st = panel.scrollTop, h = '';
    // 角色
    h += '<section class="lm-card"><h3>角色<small>12 位公館客人</small></h3><div class="lm-lk-kinds">' + [['all', '全部']].concat(Object.keys(KIND).map(function (k) { return [k, KIND[k]]; })).map(function (k) {
      var n = k[0] === 'all' ? A.LOOKS.length : A.LOOKS.filter(function (x) { return lookKind(x.id) === k[0]; }).length;
      return '<button class="' + (LK.filter === k[0] ? 'on' : '') + (n ? '' : ' lock') + '" data-lkf="' + k[0] + '">' + esc(k[1]) + (n ? '' : '<small>準備中</small>') + '</button>';
    }).join('') + '</div><div class="lm-lk-grid">';
    A.LOOKS.forEach(function (x) {
      if (LK.filter !== 'all' && lookKind(x.id) !== LK.filter) return;
      h += '<button class="lm-lt' + (x.id === l.id ? ' on' : '') + '" data-look="' + x.id + '" aria-pressed="' + (x.id === l.id) + '">' + portrait({ id: x.id, skin: 'classic' }) + '<small>' + x.no + '</small><b>' + esc(x.zh) + '</b><i>' + esc(x.sp) + '</i></button>';
    });
    h += '</div></section>';
    // 介紹與專屬動作
    h += '<section class="lm-card lm-lk-info"><h3>' + esc(L.zh) + '<small>' + esc(L.sp + ' · ' + KIND[lookKind(L.id)]) + '</small></h3><p>' + esc(L.note) + '</p><div class="lm-lk-moves">';
    [['idle2', '待機', L.idle], ['play', '出牌', L.play], ['challenge', '質疑', L.ch]].forEach(function (a) { h += '<button data-lkact="' + a[0] + '"><small>' + a[1] + '</small><b>' + esc(a[2]) + '</b>' + ic('play') + '</button>'; });
    h += '</div></section>';
    // 服裝
    h += '<section class="lm-card"><h3>選擇服裝<small>' + esc(sk.zh) + '</small></h3><div class="lm-lk-skins">';
    A.SKINS.forEach(function (s) { h += '<button class="' + (s.id === l.skin ? 'on' : '') + '" data-skin="' + s.id + '" aria-pressed="' + (s.id === l.skin) + '"><i class="sk-' + s.id + '"></i><b>' + esc(s.zh) + '</b></button>'; });
    h += '</div><p class="lm-note">' + esc(sk.note) + '</p></section>';
    // 外觀
    var M = window.LMAv, FURS = (M && M.FURS) || [['', '原色']], EYES = (M && M.EYES) || [['', '原色']];
    var sw = function (name, list, cur) { return '<div class="lm-lk-sw">' + list.map(function (c) { var on = (c[0] || '') === (cur || ''); return '<button class="' + (on ? 'on' : '') + (c[0] ? '' : ' def') + '" data-' + name + '="' + c[0] + '" style="--c:' + (c[0] || L.tint) + '" aria-label="' + esc(c[1]) + '" aria-pressed="' + on + '"><i></i><small>' + esc(c[1]) + '</small></button>'; }).join('') + '</div>'; };
    h += '<section class="lm-card"><h3>外觀</h3><div class="lm-row col"><span>毛色</span>' + sw('fur', FURS, l.fur) + '</div><div class="lm-row col"><span>眼睛顏色</span>' + sw('eye', EYES, l.eye) + '</div>';
    h += '<p class="lm-note">耳朵、尾巴、角與髮型跟著角色走；換毛色時花紋與縫線會一起換。</p></section>';
    // 配飾
    h += '<section class="lm-card"><h3>配飾</h3><div class="lm-lk-accs">';
    A.ACCS.forEach(function (a) { var on = !!acc[a[0]]; h += '<button class="' + (on ? 'on' : '') + '" data-acc="' + a[0] + '" role="switch" aria-checked="' + on + '"><i></i>' + esc(a[1]) + '</button>'; });
    h += '</div></section>';
    // 聲音、模型導入
    h += '<section class="lm-card"><h3>聲音</h3><div class="lm-lk-accs"><button class="on" aria-disabled="true"><i></i>跟著入座的角色</button><button class="lock" data-lklock="1"><i></i>專屬音色<small>準備中</small></button></div><p class="lm-note">台詞朗讀沿用入座角色自己的聲音設定；形象不會改變角色的人設與說話方式。</p></section>';
    h += '<section class="lm-card"><h3>模型導入</h3><div class="lm-lk-accs">' + ['VRM', 'GLB', 'Live2D', '立繪'].map(function (x) { return '<button class="lock" data-lklock="1"><i></i>' + x + '<small>準備中</small></button>'; }).join('') + '</div><p class="lm-note">之後可以匯入自己的模型；匯入的形象同樣只換外觀。</p></section>';
    h += '<p class="lm-fine">所有形象、服裝與配飾只影響視覺、聲音與動畫，不提供額外勝率或特殊能力。同一個 AI 角色可以在不同牌局用不同外觀，不需要修改原本的人設。</p>';
    panel.innerHTML = h; panel.scrollTop = st;
  }
  function setLook(patch) {
    var l = fixLook(Object.assign({}, LK.cur, patch)); if (!l) return;
    LK.cur = l;
    if (LK.pv) try { LK.pv.setLook(l); } catch (e) { /* 略過 */ }
    paintLook();
  }
  function lookJSON(l) {
    var L = A.look(l.id), acc = accNow(l);
    return JSON.stringify({ game: '謊言公館', avatar: { id: l.id, no: L.no, name: L.zh, species: L.sp, kind: KIND[lookKind(l.id)], skin: l.skin, skinName: skinOf(l.skin).zh, fur: l.fur || '原色', eye: l.eye || '原色', accessories: A.ACCS.filter(function (a) { return acc[a[0]]; }).map(function (a) { return a[1]; }), idle: L.idle, play: L.play, challenge: L.ch }, note: '只影響外觀、聲音與動畫，不影響勝率' }, null, 2);
  }
  function lookOk() {
    var l = LK.cur, done = function () { toast('已換上 ' + lookName(l)); if (LK.back === 'room') roomScreen(); else lobby(); };
    if (LK.target === 'me') {
      MYLOOK = l; ls(LOOK_KEY, l);
      if (LK.pv) { LK.pv.capture(l, 144, { bg: '#1B1017' }).then(function (url) { if (url && url.length > 200) ls(MEIMG_KEY, { sig: lookSig(l), url: url }); done(); }, done); return; }
    } else {
      var k = LK.target; ROOM.seats[k] = Object.assign({ kind: 'auto' }, ROOM.seats[k] || {}, { look: l }); saveRoom();
    }
    done();
  }
  function lookClick(t) {
    if (t.hasAttribute('data-look')) { sfx('tap'); var id = t.getAttribute('data-look'); if (id !== LK.cur.id) setLook({ id: id, fur: '', eye: '', acc: {} }); return true; }
    if (t.hasAttribute('data-skin')) { sfx('tap'); setLook({ skin: t.getAttribute('data-skin'), acc: {} }); return true; }
    if (t.hasAttribute('data-fur')) { sfx('tap'); setLook({ fur: t.getAttribute('data-fur') }); return true; }
    if (t.hasAttribute('data-eye')) { sfx('tap'); setLook({ eye: t.getAttribute('data-eye') }); return true; }
    if (t.hasAttribute('data-acc')) { sfx('tap'); var k = t.getAttribute('data-acc'), a = Object.assign({}, LK.cur.acc); a[k] = !accNow(LK.cur)[k]; setLook({ acc: a }); return true; }
    if (t.hasAttribute('data-lkf')) { if (t.classList.contains('lock')) { toast('人類形象還在製作中'); return true; } sfx('tap'); LK.filter = t.getAttribute('data-lkf'); paintLook(); return true; }
    if (t.hasAttribute('data-lklock')) { toast('這個功能還在製作中'); return true; }
    if (t.hasAttribute('data-lkact')) {
      var n = t.getAttribute('data-lkact'); sfx('tap');
      if (!LK.pv) { toast('這個裝置看不到 3D 動作預覽'); return true; }
      var tok = LK.tok;
      Promise.resolve(LK.pv.act(n)).then(function () { if (n === 'out' && tok === LK.tok && LK.pv) setTimeout(function () { if (tok === LK.tok && LK.pv) LK.pv.state('idle'); }, 900); });
      return true;
    }
    return false;
  }

  // ═════════════════════════ 牌桌 ═════════════════════════
  var R = null, TOKEN = 0;
  function alive(tok) { return !!R && R.token === tok && !R.ended; }
  function G(tok, fn) { return function (v) { if (!alive(tok)) throw STOP; return fn ? fn(v) : v; }; }
  function swallow(e) { if (e !== STOP && window.console) console.error(e); }
  function nameOf(p) { return p === 0 ? '你' : (R.seats[p] && R.seats[p].name) || ('P' + (p + 1)); }

  function startGame(room, saved) {
    leaveTable();
    room = fixRoom(Object.assign({}, room));
    var seats = saved ? saved.seats : seatsFor(room);
    var s;
    try { s = saved ? saved.s : E.setup({ players: seats.map(function (x) { return { name: x.name }; }), rules: { badges: room.badges }, first: Math.floor(Math.random() * room.n) }); }
    catch (e) { toast('開局失敗：' + (e.message || e)); lobby(); return; }
    R = { s: s, seats: seats, room: room, sel: [], token: ++TOKEN, ended: false, paused: false, busy: false, tbl: null, is3d: false,
      track: (saved && saved.track) || { chs: 0 }, log: (saved && saved.log) || [], timer: 0, timerEnd: 0, bubbles: {} };
    renderTable();
    var tok = R.token;
    mountTable().then(G(tok, function () {
      if (saved) resumeFlow(); else beginRound(true);
    })).catch(swallow);
  }
  function renderTable() {
    var h = '<div class="lm-table" data-n="' + R.s.n + '">';
    h += '<header class="lm-hud"><button class="lm-ib" data-a="pause" aria-label="暫停">' + ic('pause') + '</button><div class="lm-round" id="lmround"></div><div class="lm-tr"><button class="lm-ib" data-a="log" aria-label="紀錄">' + ic('book') + '</button><button class="lm-ib" data-a="mute" aria-label="音效">' + ic(SET.sfx ? 'sound' : 'mute') + '</button></div></header>';
    h += '<div class="lm-stagewrap"><div class="lm-stage" id="lmstage"></div><div class="lm-tags" id="lmtags"></div><div class="lm-claim" id="lmclaim"></div><div class="lm-strip" id="lmstrip"></div><div class="lm-fx" id="lmfx"></div>';
    h += '<button class="lm-recenter" data-a="recenter" hidden>' + ic('refresh') + '回到座位</button><div class="lm-veil" id="lmveil"><span class="lm-spin"></span><b>正在佈置公館……</b></div></div>';
    h += '<footer class="lm-dock" id="lmdock"><div class="lm-dock-top"><div class="lm-me"><span class="lm-cands" id="lmmycands"></span><b>你</b><span class="lm-stat" id="lmstat"></span></div><div class="lm-timer" id="lmtimer" hidden><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.5"/><circle class="t" cx="18" cy="18" r="15.5" pathLength="100"/></svg><b></b></div></div>';
    h += '<div class="lm-hand" id="lmhand"></div>';
    h += '<div class="lm-acts"><button class="lm-btn ghost" data-a="challenge" id="lmch" disabled>' + ic('eye') + '<span>揭穿謊言</span></button><button class="lm-btn pri" data-a="playsel" id="lmplay" disabled>' + ic('check') + '<span>確認出牌</span></button></div></footer>';
    h += A.DEFS + '</div>';
    show('table', h);
    renderTags();
  }
  // ── 3D 或平面牌桌 ──
  function mountTable() {
    var host = $('#lmstage'), info = R.seats.map(function (x) { return { name: x.name, avatar: x.avatar, color: x.color, look: x.look || null }; });
    var tok = R.token, veil = $('#lmveil');
    var use2D = function (why) {
      if (!alive(tok)) return;
      if (R.tbl && R.tbl.dispose) try { R.tbl.dispose(); } catch (e) { /* 略過 */ }
      host.innerHTML = '';
      R.tbl = table2D(host, R.s.n); R.is3d = false; root.classList.remove('lm-3d'); root.classList.add('lm-2d');
      bindTbl(); if (veil) veil.classList.add('off');
      if (why) toast(why, 2600);
    };
    if (SET.view === '2d') { use2D(); return Promise.resolve(); }
    var t = null;
    return import('./liar-3d.js').then(function (mod) {
      if (!alive(tok)) throw STOP;
      var L = (mod && mod.default) || window.LM3D;
      if (!L || !L.supported) throw new Error('nogl');
      t = L.mount(host, { theme: SET.theme, seats: info, badges: R.room.badges, onSlow: function () { toast('畫面有點吃力，已經降低畫質'); } });
      return wait(t.ready, 20000);
    }).then(function (ok) {
      if (!alive(tok)) { if (t) t.dispose(); throw STOP; }
      if (!ok) throw new Error('timeout');
      R.tbl = t; R.is3d = true; root.classList.add('lm-3d'); root.classList.remove('lm-2d');
      bindTbl(); if (veil) veil.classList.add('off');
    }).catch(function (e) {
      if (e === STOP) throw e;
      if (t) try { t.dispose(); } catch (er) { /* 略過 */ }
      use2D(SET.view === '3d' ? '這台裝置顯示不了 3D 公館，先用平面牌桌' : '');
    });
  }
  function bindTbl() {
    R.tbl.on('layout', placeTags);
    R.tbl.on('pick', function (p) { if (p > 0) seatInfo(p); });
    placeTags();
  }

  // ── 座位名牌（3D：浮在半身像上方；平面：圍著桌子） ──
  function candles(n, total, cls) { var h = '<span class="lm-cands ' + (cls || '') + '">'; for (var i = 0; i < total; i++) h += '<i class="' + (i < n ? 'on' : '') + '"></i>'; return h + '</span>'; }
  function renderTags() {
    var el = $('#lmtags'); if (!el) return;
    var h = '';
    for (var p = 1; p < R.s.n; p++) {
      var x = R.seats[p];
      h += '<div class="lm-tag" data-p="' + p + '" style="--sc:' + x.color + '"><div class="lm-tag-box"><div class="lm-bub" hidden></div><button class="lm-tag-in" data-info="' + p + '">' + avatar(x, 'sm') + '<span class="lm-tag-t"><b>' + esc(x.name) + '</b><small>' + esc(persona(x.persona).zh) + '</small></span></button><div class="lm-tag-s"></div></div></div>';
    }
    el.innerHTML = h;
    paintTags();
  }
  function paintTags() {
    if (!R) return;
    var s = R.s, tgt = s.round && s.round.turn;
    $$('.lm-tag').forEach(function (t) {
      var p = +t.getAttribute('data-p'), pl = s.players[p];
      t.classList.toggle('turn', s.phase === 'play' && tgt === p);
      t.classList.toggle('out', !!pl.out);
      var st = t.querySelector('.lm-tag-s');
      st.innerHTML = pl.out ? '<span class="lm-outtag">觀戰中</span>' : candles(pl.badges, R.room.badges) + '<span class="lm-cnt">' + ic('copy') + pl.hand.length + '</span>';
    });
    var me = s.players[0], mc = $('#lmmycands'); if (mc) mc.outerHTML = candles(me.badges, R.room.badges).replace('class="lm-cands ', 'id="lmmycands" class="lm-cands ');
    paintHud();
  }
  function placeTags() {
    if (!R || !R.tbl) return;
    var L = R.tbl.layout(); if (!L) return;
    // 先量完再寫（避免每一格畫面反覆排版）；名牌和對話泡泡都不能超出畫面
    var W = L.w || 0, H = L.h || 0, c2 = !R.is3d;
    var tags = $$('.lm-tag').map(function (t) { var b = t.firstChild, bu = c2 && b ? b.querySelector('.lm-bub:not([hidden])') : null; return { t: t, p: +t.getAttribute('data-p'), w: b ? b.offsetWidth : 0, h: b ? b.offsetHeight : 0, b: bu, bw: bu ? bu.offsetWidth : 0 }; });
    tags.forEach(function (o) {
      var q = L.seats[o.p]; if (!q) return;
      var x = q.x, y = q.y, m = 6;
      if (W > 0) x = clamp(x, o.w / 2 + m, Math.max(o.w / 2 + m, W - o.w / 2 - m));
      if (H > 0) y = c2 ? clamp(y, o.h / 2 + m, H - o.h / 2 - m) : clamp(y, o.h + m, H - m);
      o.t.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
      o.t.style.visibility = q.visible === false ? 'hidden' : '';
      if (c2 && o.b && W > 0) { var L0 = x - o.bw / 2, L1 = clamp(L0, m, Math.max(m, W - o.bw - m)); o.b.style.left = Math.round(L1 - (x - o.w / 2)) + 'px'; o.b.style.setProperty('--ax', Math.round(x - L1) + 'px'); }
    });
    var c = $('#lmclaim'); if (c && L.pile) c.style.transform = 'translate3d(' + Math.round(L.pile.x) + 'px,' + Math.round(L.pile.y) + 'px,0)';
    var rc = $('.lm-recenter'); if (rc && R.is3d) rc.hidden = !R.tbl.userMoved || R.busy;
  }
  function paintHud() {
    var el = $('#lmround'); if (!el || !R) return;
    var s = R.s, r = s.round; if (!r) return;
    var claimed = 0; r.plays.forEach(function (x) { claimed += x.n; });
    el.innerHTML = '<small>ROUND ' + pad2(s.roundNo) + ' · 本輪指定牌</small><b class="t-' + r.target + '">' + A.sym(r.target) + TABLE[r.target] + '</b><i>桌上已宣稱 ' + claimed + ' 張</i>';
  }
  function bubble(p, text, cls, ms) {
    if (!R || !text) return;
    var t = $('.lm-tag[data-p="' + p + '"] .lm-bub'); if (!t) return;
    t.className = 'lm-bub ' + (cls || ''); t.textContent = text; t.hidden = false;
    t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop'); placeTags();
    cancel(R.bubbles[p]); R.bubbles[p] = after(ms || 2600, function () { t.hidden = true; placeTags(); });
  }
  function say(p, kind, vars) {
    if (!R || p === 0 || !SET.lines) return;
    var line = AI.line(R.seats[p].persona, kind, Math.random, vars); if (!line) return;
    bubble(p, line, 'say', 3000);
    if (SET.speak) speak(line, R.seats[p]);
  }
  function speak(text, seat) {
    try {
      if (!window.speechSynthesis) return;
      var u = new SpeechSynthesisUtterance(text); u.lang = 'zh-TW'; u.rate = 1.06; u.pitch = seat.pitch || 1; u.volume = SET.vol;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) { /* 略過 */ }
  }
  var MOOD = { calm: '神色自若', think: '沉思', smile: '微微一笑', shrug: '聳聳肩', tap: '輕敲桌面', nervous: '眼神飄了一下', smirk: '嘴角上揚', point: '指向桌上的牌' };
  var THINK = ['托腮思考', '輕敲桌面', '整理手牌', '盯著牌堆', '轉了轉戒指'];

  // ── 我的手牌 ──
  function renderHand(dim) {
    var el = $('#lmhand'); if (!el || !R) return;
    var hand = R.s.players[0].hand;
    if (R.s.players[0].out) { el.innerHTML = '<p class="lm-handnote">你已經退場，正在觀戰。</p>'; return; }
    if (!hand.length) { el.innerHTML = '<p class="lm-handnote">這一輪的牌出完了，你這一輪安全。</p>'; return; }
    el.innerHTML = hand.map(function (c, i) { return '<button class="lm-hc' + (R.sel.indexOf(c.id) >= 0 ? ' sel' : '') + '" data-card="' + c.id + '" style="--i:' + i + ';--n:' + hand.length + '" aria-label="' + TZH[c.k] + '">' + A.card(c.k) + '</button>'; }).join('');
    if (dim) el.classList.add('dim'); else el.classList.remove('dim');
    paintActs();
  }
  function myTurnNow() { return R && !R.busy && R.s.phase === 'play' && R.s.round.turn === 0 && !R.paused; }
  function paintActs() {
    if (!R) return;
    var s = R.s, lg = E.legal(s, 0), my = myTurnNow(), t = s.round && s.round.plays.length ? s.round.plays[s.round.plays.length - 1] : null;
    var ch = $('#lmch'), pl = $('#lmplay'), st = $('#lmstat'), dock = $('#lmdock');
    if (dock) dock.classList.toggle('my', my);
    if (ch) { ch.disabled = !(my && lg.challenge); ch.querySelector('span').textContent = lg.challenge && t ? '揭穿' + nameOf(t.p) + '（' + t.n + ' 張）' : '揭穿謊言'; }
    if (pl) { var n = R.sel.length; pl.disabled = !(my && lg.play && n >= 1 && n <= 3); pl.querySelector('span').textContent = n ? '宣稱 ' + n + ' 張' + TZH[s.round.target] : '確認出牌'; }
    if (st) {
      var txt = '';
      if (s.players[0].out) txt = '觀戰中';
      else if (s.phase !== 'play') txt = '揭曉中……';
      else if (my) txt = lg.challenge ? '輪到你：出 1～3 張，或揭穿上一手' : '輪到你：選 1～3 張蓋著打出';
      else txt = '等待 ' + nameOf(s.round.turn) + '……';
      st.textContent = txt;
    }
  }
  function toggleCard(id) {
    if (!myTurnNow()) { toast(R && R.s.phase === 'play' ? '還沒輪到你' : '等一下'); return; }
    var i = R.sel.indexOf(id);
    if (i >= 0) R.sel.splice(i, 1); else { if (R.sel.length >= 3) { toast('一次最多打出 3 張'); return; } R.sel.push(id); }
    sfx('select'); buzz(6);
    $$('.lm-hc').forEach(function (b) { b.classList.toggle('sel', R.sel.indexOf(b.getAttribute('data-card')) >= 0); });
    paintActs();
  }

  // ── 流程 ──
  function logPush(x) { R.log.push(x); if (R.log.length > 120) R.log = R.log.slice(-120); }
  function beginRound(first) {
    var tok = R.token, s = R.s, r = s.round;
    R.busy = true; R.sel = [];
    logPush({ t: 'round', no: r.no, target: r.target });
    renderHand(true); paintTags(); paintActs();
    amb(true, r.target); hush(false); sfx('bell');
    intro(r);
    var counts = s.players.map(function (p) { return p.hand.length; });
    wait(R.tbl.setTarget(r.target, true), 4500)
      .then(G(tok, function () { return sleep(R.is3d ? 150 : 900); }))
      .then(G(tok, function () {
        hideIntro();
        for (var i = 0; i < 8; i++) after(i * 120, function () { sfx('deal'); });
        return wait(R.tbl.deal(counts, r.starter), 5000);
      }))
      .then(G(tok, function () {
        if (first) { var sp = r.starter; if (sp > 0) say(sp, 'start'); }
        R.busy = false; renderHand(); save(); nextTurn();
      })).catch(swallow);
  }
  function intro(r) {
    var fx = $('#lmfx'); if (!fx) return;
    fx.innerHTML = '<div class="lm-intro t-' + r.target + (R.is3d ? ' in3d' : '') + '"><div class="lm-intro-fx" aria-hidden="true"><i></i><i></i><i></i></div><small>ROUND ' + pad2(r.no) + '</small><span class="lm-intro-sym">' + A.sym(r.target) + '</span><b>' + TABLE[r.target] + '</b><em>本輪指定牌 · ' + TZH[r.target] + '（幻象可以代替）</em></div>';
  }
  function hideIntro() { var el = $('#lmfx .lm-intro'); if (el) { el.classList.add('bye'); after(500, function () { if (el.parentNode) el.parentNode.removeChild(el); }); } }
  function nextTurn() {
    if (!R || R.ended) return;
    var s = R.s; if (s.phase !== 'play') return;
    var p = s.round.turn;
    R.tbl.turn(p); paintTags(); paintActs();
    if (p === 0) myTurn(); else aiTurn(p);
  }
  function myTurn() {
    var tok = R.token;
    if (R.is3d && R.tbl.userMoved) R.tbl.home(700);
    buzz(14); sfx('tick');
    renderHand();
    stopTimer();
    var sec = R.room.time;
    if (sec > 0) {
      var tm = $('#lmtimer'); if (tm) tm.hidden = false;
      R.timerEnd = clock() + sec * 1000;
      var tickT = function () {
        if (!alive(tok) || !myTurnNow()) return;
        var left = Math.max(0, R.timerEnd - clock());
        var el = $('#lmtimer'); if (el) { el.querySelector('b').textContent = Math.ceil(left / 1000); el.querySelector('.t').style.strokeDashoffset = String(100 - left / (sec * 1000) * 100); el.classList.toggle('warn', left < 5000); }
        if (left <= 0) { timeUp(); return; }
        if (left < 5000 && Math.ceil(left / 1000) !== R.lastTick) { R.lastTick = Math.ceil(left / 1000); sfx('tick'); }
        R.timer = after(200, tickT);
      };
      tickT();
    }
  }
  function stopTimer() { if (!R) return; cancel(R.timer); R.timer = 0; var tm = $('#lmtimer'); if (tm) { tm.hidden = true; tm.classList.remove('warn'); } }
  function timeUp() {
    if (!myTurnNow()) return;
    var hand = R.s.players[0].hand, ids = R.sel.length ? R.sel.slice(0, 3) : [pick(hand).id];
    toast(R.sel.length ? '時間到，打出選好的牌' : '時間到，自動打出一張');
    doPlay(0, ids);
  }
  function aiTurn(p) {
    var tok = R.token, seat = R.seats[p], v = E.view(R.s, p);
    var d = AI.decide(v, { persona: seat.persona, lv: seat.lv }, Math.random);
    R.tbl.mood(p, 'think');
    bubble(p, pick(THINK), 'emo', d.think * paceK());
    after(d.think * paceK(), function () {
      if (!alive(tok) || R.paused) return;
      if (R.s.phase !== 'play' || R.s.round.turn !== p) return;
      R.tbl.mood(p, 'idle');
      if (d.act === 'challenge') doChallenge(p, d);
      else doPlay(p, d.ids, d);
    });
  }
  function doPlay(p, ids, d) {
    var tok = R.token, s = R.s, tgt = s.round.target, res = E.play(s, p, ids);
    if (!res.ok) {
      if (p === 0) { toast(res.err); return; }
      res = E.play(s, p, [s.players[p].hand[0].id]); if (!res.ok) return;
    }
    stopTimer(); R.sel = []; R.busy = true;
    var ev = res.ev, pe = ev[0];
    if (p === 0) renderHand(true);
    sfx('place'); buzz(8);
    claim(p, pe.n, tgt);
    logPush({ t: 'play', p: p, n: pe.n, target: tgt });
    if (p !== 0) {
      if (R.tbl.gesture) R.tbl.gesture(p, 'play');
      if (Math.random() < 0.6) say(p, 'play', { t: tgt, n: pe.n });
      else if (d && d.mood && MOOD[d.mood]) bubble(p, MOOD[d.mood], 'emo', 1800);
      if (d && d.tell) R.tbl.react(p, 'jolt');
      R.tbl.mood(p, 'speak'); after(1100, function () { if (alive(tok)) R.tbl.mood(p, 'idle'); });
    }
    paintTags(); paintActs();
    wait(R.tbl.play(p, pe.n), 2600)
      .then(G(tok, function () {
        save();
        var rv = ev.filter(function (x) { return x.t === 'reveal'; })[0];
        if (rv) { banner('沒有人能接了——公館親自開牌', 'house'); sfx('whoosh'); return sleep(1100 * paceK()).then(G(tok, function () { return revealFlow(rv, ev); })); }
        R.busy = false;
        return sleep((p === 0 ? 350 : 520) * paceK()).then(G(tok, nextTurn));
      })).catch(swallow);
  }
  function doChallenge(p) {
    var tok = R.token, s = R.s, res = E.challenge(s, p);
    if (!res.ok) { if (p === 0) toast(res.err); else doPlay(p, [s.players[p].hand[0].id]); return; }
    stopTimer(); R.busy = true; R.sel = [];
    var rv = res.ev.filter(function (x) { return x.t === 'reveal'; })[0];
    sfx('whoosh'); hush(true); buzz(20);
    banner(nameOf(p) + ' 揭穿 ' + nameOf(rv.p) + '！', 'ch');
    logPush({ t: 'challenge', by: p, p: rv.p });
    if (p !== 0) { say(p, 'challenge'); if (R.tbl.gesture) R.tbl.gesture(p, 'challenge'); }
    if (rv.p !== 0) { R.tbl.react(rv.p, 'jolt'); after(500, function () { if (alive(tok)) bubble(rv.p, pick(['挑眉', '皺眉', '微微一怔', '面不改色']), 'emo', 1600); }); }
    if (p === 0) renderHand(true);
    paintActs();
    sleep(900 * paceK()).then(G(tok, function () { return revealFlow(rv, res.ev); })).catch(swallow);
  }
  function revealFlow(rv, ev) {
    var tok = R.token;
    R.busy = true; paintActs();
    strip(rv.cards, rv.target);
    return wait(R.tbl.reveal({ p: rv.p, by: rv.by, cards: rv.cards.map(function (c) { return c.k; }), target: rv.target }, function (i, k, phase) {
      if (phase === 'start') { sfx('deal'); return; }
      sfx(k === 'ill' ? 'morph' : 'place'); stripShow(i);
    }), 12000)
      .then(G(tok, function () { stripShow(-1); return sleep(260); }))
      .then(G(tok, function () {
        stamp(rv.lie); R.tbl.verdict(rv.lie);
        sfx(rv.lie ? 'liar' : 'truth'); if (rv.lie) after(120, function () { sfx('shatter'); });
        buzz(rv.lie ? 40 : 15);
        logPush({ t: 'reveal', p: rv.p, by: rv.by, lie: rv.lie, cards: rv.cards.map(function (c) { return c.k; }), target: rv.target });
        if (rv.p !== 0) { say(rv.p, rv.lie ? 'caught' : 'cleared'); R.tbl.react(rv.p, rv.lie ? 'sink' : 'rise'); }
        if (rv.by > 0) after(900, function () { if (alive(tok)) { say(rv.by, rv.lie ? 'right' : 'wrong'); R.tbl.react(rv.by, rv.lie ? 'rise' : 'sink'); } });
        if (rv.by === 0) trackChallenge(rv.lie, rv.target);
        return sleep(1700 * paceK());
      }))
      .then(G(tok, function () { hideStamp(); stripHide(); return wait(R.tbl.settle(), 2200); }))
      .then(G(tok, function () {
        if (rv.loser < 0) { banner('全部屬實——這一輪平安結束', 'calm'); return sleep(1100 * paceK()); }
        return wait(R.tbl.focus(rv.loser), 1600).then(G(tok, function () {
          sfx('candle'); paintTags();
          banner(nameOf(rv.loser) + ' 失去一枚信譽' + (rv.out ? '' : '（剩 ' + rv.badges + ' 枚）'), 'lose');
          logPush({ t: 'lose', p: rv.loser, left: rv.badges });
          return wait(R.tbl.badge(rv.loser, rv.badges), 2600);
        })).then(G(tok, function () {
          if (!rv.out) return sleep(500);
          sfx(R.room.outFx === 'crystal' ? 'crystal' : R.room.outFx === 'mask' ? 'shatter' : 'out'); after(300, function () { sfx('out'); });
          banner(nameOf(rv.loser) + ' 退場，成為觀眾', 'out');
          logPush({ t: 'out', p: rv.loser });
          if (rv.loser !== 0) say(rv.loser, 'out');
          paintTags(); renderHand(true);
          return wait(R.tbl.out(rv.loser, R.room.outFx), 3200);
        }));
      }))
      .then(G(tok, function () { return sleep(500); }))
      .then(G(tok, function () {
        var over = ev.filter(function (x) { return x.t === 'over'; })[0];
        if (over || R.s.phase === 'over') return finish(R.s.winner);
        E.nextRound(R.s); save();
        R.tbl.turn(-1);
        return Promise.all([wait(R.tbl.home(900), 1400), wait(R.tbl.clear(), 2000)]).then(G(tok, function () { beginRound(false); }));
      })).catch(swallow);
  }
  function trackChallenge(ok, target) {
    var T = R.track; T.chs = (T.chs || 0) + 1;
    ST.ch++; if (ok) { ST.chOk++; ST.chRun = (ST.chRun || 0) + 1; ST.bestRun = Math.max(ST.bestRun || 0, ST.chRun); } else ST.chRun = 0;
    var got = []; if (ST.chRun >= 3) unlock('eye', got);
    saveSt(); if (got.length) achToast(got);
  }
  function achToast(ids) { ids.forEach(function (id, i) { var a = ACH.filter(function (x) { return x.id === id; })[0]; if (a) setTimeout(function () { toast('解鎖成就：' + a.zh, 2600); }, i * 2700); }); }

  // ── 疊在牌桌上的演出 ──
  function claim(p, n, tgt) {
    var el = $('#lmclaim'); if (!el) return;
    el.innerHTML = '<div class="lm-claimcard t-' + tgt + '"><span>' + esc(nameOf(p)) + '</span><b>' + n + ' 張' + A.sym(tgt) + TZH[tgt] + '</b></div>';
    var c = el.firstChild; void c.offsetWidth; c.classList.add('on');
    after(1700 * paceK(), function () { if (c.parentNode) { c.classList.remove('on'); c.classList.add('bye'); } });
  }
  var bannerT = 0;
  function banner(text, cls) {
    var fx = $('#lmfx'); if (!fx) return;
    var old = fx.querySelector('.lm-banner'); if (old) old.parentNode.removeChild(old);
    var b = document.createElement('div'); b.className = 'lm-banner ' + (cls || ''); b.innerHTML = '<span>' + esc(text) + '</span>'; fx.appendChild(b);
    void b.offsetWidth; b.classList.add('on');
    cancel(bannerT); bannerT = after(1900 * paceK(), function () { b.classList.remove('on'); setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 400); });
  }
  function stamp(lie) {
    var fx = $('#lmfx'); if (!fx) return;
    var h = '<div class="lm-stamp ' + (lie ? 'liar' : 'truth') + '">';
    if (lie) {
      h += '<svg class="lm-crack" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">';
      for (var i = 0; i < 11; i++) { var a = i / 11 * Math.PI * 2 + Math.random() * 0.3, r1 = 30 + Math.random() * 20, r2 = 170 + Math.random() * 90, mx = 200 + Math.cos(a + 0.12) * (r1 + r2) / 2, my = 200 + Math.sin(a + 0.12) * (r1 + r2) / 2; h += '<path d="M' + (200 + Math.cos(a) * r1).toFixed(1) + ' ' + (200 + Math.sin(a) * r1).toFixed(1) + 'L' + mx.toFixed(1) + ' ' + my.toFixed(1) + 'L' + (200 + Math.cos(a) * r2).toFixed(1) + ' ' + (200 + Math.sin(a) * r2).toFixed(1) + '"/>'; }
      h += '<circle cx="200" cy="200" r="34"/></svg>';
    }
    h += '<div class="lm-stamp-in"><b>' + (lie ? 'LIAR!' : 'TRUTH!') + '</b><small>' + (lie ? '謊言被揭穿' : '全部屬實') + '</small></div></div>';
    var old = fx.querySelector('.lm-stamp'); if (old) old.parentNode.removeChild(old);
    fx.insertAdjacentHTML('beforeend', h);
    var el = fx.querySelector('.lm-stamp'); void el.offsetWidth; el.classList.add('on');
  }
  function hideStamp() { var el = $('#lmfx .lm-stamp'); if (el) { el.classList.add('bye'); after(450, function () { if (el.parentNode) el.parentNode.removeChild(el); }); } }
  function strip(cards, tgt) {
    var el = $('#lmstrip'); if (!el) return;
    el.innerHTML = '<div class="lm-strip-in">' + cards.map(function (c, i) { var ok = c.k === tgt || c.k === 'ill'; return '<span class="lm-sc ' + (ok ? 'ok' : 'no') + '" data-i="' + i + '">' + (R.is3d ? '' : A.flip(c.k)) + '<i>' + A.sym(c.k) + '</i><em>' + TZH[c.k] + (c.k === 'ill' ? '→' + TZH[tgt] : '') + '</em></span>'; }).join('') + '</div>';
    el.classList.add('on'); el.classList.toggle('big', !R.is3d);
  }
  function stripShow(i) { $$('#lmstrip .lm-sc').forEach(function (s) { if (i < 0 || +s.getAttribute('data-i') === i) s.classList.add('shown'); }); }
  function stripHide() { var el = $('#lmstrip'); if (el) { el.classList.remove('on'); after(400, function () { if (el && !el.classList.contains('on')) el.innerHTML = ''; }); } }

  // ── 結束 ──
  function finish(winner) {
    var tok = R.token, s = R.s, me = s.players[0], iWon = winner === 0;
    R.busy = true; ls('warmth.liar.live', null);
    var got = [];
    ST.games++; ST.lies += me.stats.lies; ST.caught += me.stats.caught; ST.hidden += me.stats.hidden;
    if (iWon) ST.wins++;
    unlock('first', got);
    if (me.stats.hidden >= 3) unlock('liar', got);
    if (iWon) {
      if (me.stats.lost === 0) unlock('flawless', got);
      if (me.badges === 1 && R.room.badges > 1) unlock('last', got);
      if (s.round) ST.tgtWin[s.round.target] = 1;
      if (ST.tgtWin.sun && ST.tgtWin.moon && ST.tgtWin.star) unlock('stars', got);
      if (ST.wins >= 100) unlock('master', got);
      if (!SET.lines && !SET.speak) unlock('silent', got);
    }
    var order = rankOf(s);
    ST.hist.unshift({ at: Date.now(), rank: order.indexOf(0) + 1, n: s.n, rounds: s.roundNo, lv: R.room.ailv });
    ST.hist = ST.hist.slice(0, 30); saveSt();
    S.last = { room: R.room, s: s, seats: R.seats, order: order, got: got };
    sfx('win'); amb(false); stopTimer();
    banner(winner >= 0 ? nameOf(winner) + (iWon ? '贏下了這場公館之夜' : ' 是最後留在桌上的人') : '公館之夜結束', 'win');
    if (winner > 0) say(winner, 'win');
    return wait(R.tbl.win(winner), 2200).then(G(tok, function () { return sleep(2200); })).then(G(tok, function () { R.ended = true; resultScreen(); }));
  }
  function rankOf(s) {
    var ids = s.players.map(function (p) { return p.i; });
    return ids.sort(function (a, b) {
      var A1 = s.players[a], B1 = s.players[b];
      if (a === s.winner) return -1; if (b === s.winner) return 1;
      if (A1.out !== B1.out) return A1.out ? 1 : -1;
      if (A1.outRound !== B1.outRound) return B1.outRound - A1.outRound;
      return B1.badges - A1.badges;
    });
  }
  function resultScreen() {
    var L = S.last; if (!L) { lobby(); return; }
    var s = L.s, iWon = s.winner === 0;
    leaveTable(true);
    var h = '<div class="lm-result' + (iWon ? ' won' : '') + '">' + topbar('公館之夜', '經典謊言 · ' + s.roundNo + ' 輪');
    h += '<div class="lm-scroll"><section class="lm-res-hero"><span class="lm-res-ic">' + ic(iWon ? 'crown' : 'mask') + '</span><h2>' + (iWon ? '你是最後留在桌上的人' : esc((L.seats[s.winner] || {}).name || '') + ' 贏了') + '</h2><p>' + (iWon ? '金色的聚光燈只照著你。' : '燭火熄滅，你在觀眾席看完了這一夜。') + '</p></section>';
    h += '<section class="lm-card"><h3>名次</h3><ol class="lm-rank">' + L.order.map(function (p, i) {
      var pl = s.players[p], x = L.seats[p];
      return '<li class="' + (p === 0 ? 'me' : '') + '"><span class="lm-rk">' + (i + 1) + '</span>' + avatar(x, 'sm') + '<span class="lm-rn"><b>' + esc(x.name) + '</b><small>' + (p === 0 ? '你' : persona(x.persona).zh + ' · ' + AI.LEVELS[x.lv || 2].zh) + '</small></span><span class="lm-rs"><i>出牌 ' + pl.stats.plays + '</i><i>被抓 ' + pl.stats.caught + '</i><i>揭穿 ' + pl.stats.chOk + '/' + pl.stats.ch + '</i></span></li>';
    }).join('') + '</ol></section>';
    var me = s.players[0];
    h += '<section class="lm-card"><h3>你的這一夜</h3><div class="lm-sum"><div><b>' + me.stats.lies + '</b><small>說謊</small></div><div><b>' + me.stats.hidden + '</b><small>騙過大家</small></div><div><b>' + me.stats.caught + '</b><small>被抓到</small></div><div><b>' + me.stats.chOk + '/' + me.stats.ch + '</b><small>揭穿成功</small></div></div></section>';
    if (L.got && L.got.length) h += '<section class="lm-card"><h3>解鎖成就</h3><div class="lm-achs">' + L.got.map(function (id) { var a = ACH.filter(function (x) { return x.id === id; })[0]; return a ? '<div class="lm-ach got"><i>' + ic('star') + '</i><b>' + a.zh + '</b><small>' + esc(a.note) + '</small></div>' : ''; }).join('') + '</div></section>';
    h += '</div><footer class="lm-foot two"><button class="lm-btn" data-a="lobby">' + ic('back') + '大廳</button><button class="lm-btn pri" data-a="again">' + ic('refresh') + '再來一局</button></footer></div>';
    show('result', h);
    if (iWon) sfx('win');
  }

  // ── 存檔與接續 ──
  function save() {
    if (!R || R.ended || S.screen !== 'table') return;
    if (R.s.phase === 'over') { ls('warmth.liar.live', null); return; }
    ls('warmth.liar.live', { s: R.s, seats: R.seats, room: R.room, track: R.track, log: R.log.slice(-60), at: Date.now() });
  }
  function liveSave() { var L = ls('warmth.liar.live'); if (!L || !L.s || !L.seats || !L.room || Date.now() - (L.at || 0) > 24 * 3600 * 1000 || L.s.phase === 'over') return null; return L; }
  function resumeFlow() {
    var tok = R.token, s = R.s;
    R.tbl.badges(s.players.map(function (p) { return p.badges; }));
    s.players.forEach(function (p) { if (p.out) R.tbl.out(p.i, 'candle'); });
    if (s.phase === 'reveal') {
      E.nextRound(s); save(); beginRound(false); return;
    }
    // 牌盤上的牌：先把每個人的手牌補回「出牌之前」的張數，再照順序打出去（只有張數，沒有牌面）
    var plays = s.round.plays.filter(function (x) { return !x.open; }), extra = s.players.map(function () { return 0; });
    plays.forEach(function (x) { extra[x.p] += x.n; });
    R.tbl.hands(s.players.map(function (p, i) { return p.hand.length + extra[i]; }));
    var jobs = plays.map(function (x) { return R.tbl.play(x.p, x.n); });
    wait(Promise.all(jobs.concat([R.tbl.setTarget(s.round.target, false)])), 3000).then(G(tok, function () {
      amb(true, s.round.target); renderHand(); paintTags(); toast('接著上一局：第 ' + s.roundNo + ' 輪');
      return sleep(700);
    })).then(G(tok, function () { R.busy = false; nextTurn(); })).catch(swallow);
  }
  function leaveTable(keep) {
    if (R && !R.ended && !keep) save();
    clearTimers(); clockPause(false);
    try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* 略過 */ }
    if (R && R.tbl && R.tbl.dispose) try { R.tbl.dispose(); } catch (e) { /* 略過 */ }
    R = null; root.classList.remove('lm-paused', 'lm-3d', 'lm-2d');
  }
  function pause(on, sheet) {
    if (!R || R.ended || S.screen !== 'table') return;
    if (on && !R.paused) { R.paused = true; clockPause(true); if (R.tbl && R.tbl.pause) R.tbl.pause(true); root.classList.add('lm-paused'); hush(true); try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* 略過 */ } save(); if (sheet) pauseSheet(); }
    else if (!on && R.paused) { R.paused = false; clockPause(false); if (R.tbl && R.tbl.pause) R.tbl.pause(false); root.classList.remove('lm-paused'); hush(false); paintActs(); if (myTurnNow() && !R.timer && R.room.time) { /* 計時器的 after 也跟著時鐘暫停，回來會接著跑 */ } }
  }
  function pauseSheet() {
    var h = '<div class="lm-sheet"><header><b>暫停</b></header><div class="lm-sheet-body"><button class="lm-btn pri wide" data-a="unpause">' + ic('play') + '繼續</button><button class="lm-btn wide" data-a="rulesmini">' + ic('help') + '規則</button><button class="lm-btn wide" data-a="settings">' + ic('gear') + '設定</button><button class="lm-btn wide" data-a="restart">' + ic('refresh') + '重新開始</button><button class="lm-btn wide" data-a="quit">' + ic('back') + '離開這一局（之後可以接著玩）</button></div></div>';
    openSheet(h, { pause: true });
  }
  function logSheet() {
    if (!R) return;
    var rows = R.log.slice().reverse().map(function (x) {
      if (x.t === 'round') return '<li class="rd"><b>ROUND ' + pad2(x.no) + '</b><span>' + A.sym(x.target) + TABLE[x.target] + '</span></li>';
      if (x.t === 'play') return '<li><b>' + esc(nameOf(x.p)) + '</b><span>宣稱 ' + x.n + ' 張' + TZH[x.target] + '</span></li>';
      if (x.t === 'challenge') return '<li class="ch"><b>' + esc(nameOf(x.by)) + '</b><span>揭穿 ' + esc(nameOf(x.p)) + '</span></li>';
      if (x.t === 'reveal') return '<li class="' + (x.lie ? 'lie' : 'ok') + '"><b>' + (x.lie ? 'LIAR' : 'TRUTH') + '</b><span>' + esc(nameOf(x.p)) + '：' + x.cards.map(function (k) { return TZH[k]; }).join('、') + '</span></li>';
      if (x.t === 'lose') return '<li class="lose"><b>' + esc(nameOf(x.p)) + '</b><span>失去一枚信譽（剩 ' + x.left + '）</span></li>';
      if (x.t === 'out') return '<li class="lose"><b>' + esc(nameOf(x.p)) + '</b><span>退場觀戰</span></li>';
      return '';
    }).join('');
    openSheet('<div class="lm-sheet"><header><b>這一夜的紀錄</b><button class="lm-ib" data-a="close">' + ic('close') + '</button></header><div class="lm-sheet-body"><ul class="lm-log">' + (rows || '<li>還沒有紀錄</li>') + '</ul><p class="lm-note">只記錄大家都看得到的事：誰宣稱了幾張、誰揭穿誰、翻開的牌。</p></div></div>', { log: true });
  }
  function seatInfo(p) {
    if (!R) return;
    var x = R.seats[p], pl = R.s.players[p], P = persona(x.persona);
    var seen = R.s.hist.filter(function (h) { return h.p === p; }), lies = seen.filter(function (h) { return h.lie; }).length;
    var h = '<div class="lm-sheet"><header><b>' + esc(x.name) + '</b><button class="lm-ib" data-a="close">' + ic('close') + '</button></header><div class="lm-sheet-body">';
    h += '<div class="lm-who">' + avatar(x, 'lg') + '<div><b>' + esc(P.zh) + ' · ' + esc(P.style) + '</b><small>' + esc(P.note) + '</small><small>難度：' + AI.LEVELS[x.lv || 2].zh + (x.kind === 'guest' ? ' · 假面客' : '') + '</small></div></div>';
    h += '<div class="lm-sum"><div><b>' + (pl.out ? '—' : pl.badges) + '</b><small>信譽</small></div><div><b>' + pl.hand.length + '</b><small>手牌</small></div><div><b>' + seen.length + '</b><small>被翻開過</small></div><div><b>' + lies + '</b><small>其中說謊</small></div></div>';
    h += '<p class="lm-note">「被翻開過」只算大家都看過的揭曉；這一輪還沒翻開的牌，沒有人知道。</p></div></div>';
    openSheet(h, { info: p });
  }

  // ═════════════════════════ 平面牌桌（不能顯示 3D 時） ═════════════════════════
  function table2D(host, n) {
    host.innerHTML = '<div class="lm-t2d"><div class="lm-felt"><span class="lm-inlay"></span><span class="lm-emb" id="lm2emb"></span><span class="lm-pile2" id="lm2pile"></span></div><div class="lm-fly" id="lm2fly"></div></div>';
    var felt = host.querySelector('.lm-felt'), pileEl = host.querySelector('#lm2pile'), emb = host.querySelector('#lm2emb'), fly = host.querySelector('#lm2fly');
    var listeners = { layout: [], pick: [] }, pileN = 0, ro = null;
    var span = function () { var w = host.clientWidth || 1, hh = host.clientHeight || 1, asp = w / hh; return (asp < 0.95 ? 150 : 200) * Math.PI / 180; };
    function angle(p) { if (p === 0) return Math.PI / 2; var sp = span(), k = n - 1; return k === 1 ? Math.PI * 1.5 : Math.PI * 1.5 - sp / 2 + (p - 1) * sp / (k - 1); }
    // 桌面一律是橫向的橢圓（直式手機也不會變成直立的蛋形），座位圍在桌緣外面
    function dims() { var w = host.clientWidth || 1, hh = host.clientHeight || 1, fw = Math.min(w * 0.64, hh * 0.56 * 1.35); return { w: w, h: hh, fw: fw, fh: fw / 1.35 }; }
    function fitFelt() { var d = dims(); felt.style.width = Math.round(d.fw) + 'px'; felt.style.height = Math.round(d.fh) + 'px'; }
    function pos(p, k) {
      var d = dims(), cx = d.w / 2, cy = d.h * 0.5, a = angle(p);
      var rx = Math.min(d.w / 2 - 44, d.fw / 2 + 46) * (k || 1), ry = (d.fh / 2 + 46) * (k || 1);
      return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry };
    }
    fitFelt();
    function layout() {
      var seats = []; for (var p = 0; p < n; p++) { var q = pos(p, 1); q.y -= 22; q.visible = p > 0; seats.push(q); }
      return { seats: seats, pile: { x: (host.clientWidth || 0) / 2, y: (host.clientHeight || 0) / 2 - 8 }, w: host.clientWidth, h: host.clientHeight };
    }
    function emit(t, a) { (listeners[t] || []).forEach(function (f) { try { f(a); } catch (e) { /* 略過 */ } }); }
    try { ro = new ResizeObserver(function () { fitFelt(); emit('layout'); }); ro.observe(host); } catch (e) { window.addEventListener('resize', function () { fitFelt(); emit('layout'); }); }
    function flyCard(from, to, delay, cls) {
      return new Promise(function (res) {
        var c = document.createElement('span'); c.className = 'lm-flyc ' + (cls || ''); c.innerHTML = A.back();
        c.style.transform = 'translate3d(' + from.x + 'px,' + from.y + 'px,0) rotate(' + (Math.random() * 30 - 15) + 'deg) scale(.7)'; c.style.opacity = '0';
        fly.appendChild(c);
        setTimeout(function () { requestAnimationFrame(function () { c.style.opacity = '1'; c.style.transform = 'translate3d(' + to.x + 'px,' + to.y + 'px,0) rotate(' + (Math.random() * 40 - 20) + 'deg) scale(1)'; }); }, delay || 0);
        setTimeout(function () { res(c); }, (delay || 0) + 480);
      });
    }
    function center() { var L = layout(); return L.pile; }
    function addPile(k) {
      pileN++;
      var c = document.createElement('span'); c.className = 'lm-pc'; c.innerHTML = k ? A.card(k) : A.back();
      c.style.transform = 'translate(-50%,-50%) rotate(' + (Math.random() * 50 - 25) + 'deg) translate(' + (Math.random() * 10 - 5) + 'px,' + (Math.random() * 10 - 5 - Math.min(pileN, 14) * 1.2) + 'px)';
      pileEl.appendChild(c);
      while (pileEl.children.length > 16) pileEl.removeChild(pileEl.firstChild);
    }
    var api = {
      ready: Promise.resolve(true),
      setTarget: function (k) { emb.className = 'lm-emb t-' + k; emb.innerHTML = A.sym(k); felt.setAttribute('data-t', k); return new Promise(function (r) { setTimeout(r, 900); }); },
      deal: function (counts, from) {
        var jobs = [], c = center(), i = 0;
        for (var j = 0; j < 5; j++) for (var q = 0; q < n; q++) { var p = ((from | 0) + q) % n; if ((counts[p] | 0) > j) { (function (pp, d) { jobs.push(flyCard(c, pos(pp, pp ? 0.86 : 1.2), d).then(function (el) { el.style.opacity = '0'; setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 300); })); })(p, i * 40); i++; } }
        return Promise.all(jobs);
      },
      hands: function () {},
      play: function (p, k) {
        var jobs = [], c = center();
        for (var i = 0; i < k; i++) jobs.push(flyCard(pos(p, p ? 0.86 : 1.2), c, i * 80).then(function (el) { if (el.parentNode) el.parentNode.removeChild(el); addPile(); }));
        return Promise.all(jobs);
      },
      reveal: function (info, onFlip) {
        var row = document.getElementById('lmstrip'), cards = row ? row.querySelectorAll('.lm-flip') : [];
        var chain = new Promise(function (r) { setTimeout(r, 380); });
        Array.prototype.forEach.call(cards, function (el, i) {
          chain = chain.then(function () {
            if (onFlip) onFlip(i, info.cards[i], 'start');
            el.classList.add('on');
            return new Promise(function (r) { setTimeout(r, 460); });
          }).then(function () {
            if (onFlip) onFlip(i, info.cards[i], 'done');
            if (info.cards[i] === 'ill' && info.target) { var f = el.querySelector('.lm-sfront'); if (f) { el.classList.add('morph'); setTimeout(function () { f.innerHTML = A.card(info.target, 'as-ill'); }, 260); } return new Promise(function (r) { setTimeout(r, 700); }); }
            return new Promise(function (r) { setTimeout(r, 240); });
          });
        });
        return chain;
      },
      verdict: function (lie) { felt.classList.remove('v-lie', 'v-ok'); void felt.offsetWidth; felt.classList.add(lie ? 'v-lie' : 'v-ok'); },
      settle: function () { var row = document.getElementById('lmstrip'); if (row) Array.prototype.forEach.call(row.querySelectorAll('.lm-sc'), function (s) { var k = s.querySelector('.lm-flip'); addPile(k ? k.getAttribute('data-k') : ''); }); return Promise.resolve(); },
      badge: function () { return new Promise(function (r) { setTimeout(r, 700); }); },
      badges: function () {},
      out: function () { return new Promise(function (r) { setTimeout(r, 900); }); },
      clear: function () { pileEl.classList.add('bye'); return new Promise(function (r) { setTimeout(function () { pileEl.innerHTML = ''; pileEl.classList.remove('bye'); pileN = 0; r(); }, 420); }); },
      turn: function () {}, mood: function () {},
      react: function (p, kind) { var t = document.querySelector('.lm-tag[data-p="' + p + '"]'); if (!t) return; t.classList.remove('jolt', 'sink', 'rise'); void t.offsetWidth; t.classList.add(kind); },
      focus: function () { return Promise.resolve(); }, home: function () { return Promise.resolve(); },
      win: function (p) { var t = document.querySelector('.lm-tag[data-p="' + p + '"]'); if (t) t.classList.add('winner'); felt.classList.add('v-win'); return new Promise(function (r) { setTimeout(r, 900); }); },
      layout: layout,
      get userMoved() { return false; },
      on: function (t, cb) { (listeners[t] = listeners[t] || []).push(cb); return function () {}; },
      pause: function () {}, resize: function () { emit('layout'); },
      dispose: function () { try { if (ro) ro.disconnect(); } catch (e) { /* 略過 */ } listeners = { layout: [], pick: [] }; host.innerHTML = ''; }
    };
    return api;
  }

  // ═════════════════════════ 事件 ═════════════════════════
  function goBack() {
    if (S.screen === 'lobby') { leaveTable(); amb(false); W.back(); return; }
    if (S.screen === 'table') { pause(true, true); return; }
    if (S.screen === 'looks' && LK.back === 'room') { roomScreen(); return; }
    lobby();
  }
  function act(a, el) {
    switch (a) {
      case 'back': goBack(); return;
      case 'quick': loadChars().then(function () { startGame({ mode: 'M01', n: 4, ailv: ROOM.ailv || 2, badges: 3, time: ROOM.time || 30, outFx: ROOM.outFx, seats: [] }); }); return;
      case 'room': loadChars().then(roomScreen); return;
      case 'modes': modesScreen(); return;
      case 'online': toast('真人連線還沒開放，先和角色們在公館練練手'); return;
      case 'rules': rulesScreen(); return;
      case 'records': recordsScreen(); return;
      case 'themes': themesScreen(); return;
      case 'looks': looksScreen('me'); return;
      case 'lookok': lookOk(); return;
      case 'lookcopy': copyText(lookJSON(LK.cur), '已複製形象配置 JSON'); return;
      case 'lkface': if (LK.pv) LK.pv.face(); return;
      case 'lkhome': if (LK.pv) LK.pv.home(); return;
      case 'seatlook': { var sk = SHEET && SHEET.seat; if (sk == null) return; closeSheet(); looksScreen(sk); return; }
      case 'seatlookauto': { var sk2 = SHEET && SHEET.seat; if (sk2 == null) return; if (ROOM.seats[sk2]) delete ROOM.seats[sk2].look; saveRoom(); seatSheet(sk2); roomScreen(); return; }
      case 'settings': settingsSheet(); return;
      case 'close': if (R && R.paused && S.screen === 'table') pauseSheet(); else closeSheet(); return;
      case 'copy': copyText(roomJSON(ROOM), '已複製房間配置 JSON'); return;
      case 'paste': {
        var t = window.prompt('貼上房間配置 JSON'); if (!t) return;
        var o = parseRoom(t); if (!o) { toast('看不懂這段配置'); return; }
        ROOM.n = o.n; ROOM.ailv = o.ailv; ROOM.badges = o.badges; ROOM.time = o.time; ROOM.outFx = o.outFx; if (o.theme && A.THEMES.some(function (x) { return x.id === o.theme; })) { SET.theme = o.theme; saveSet(); }
        saveRoom(); roomScreen(); toast('已套用房間配置'); return;
      }
      case 'start': saveRoom(); startGame(ROOM); return;
      case 'resume': { var L = liveSave(); if (!L) { lobby(); return; } loadChars().then(function () { startGame(L.room, L); }); return; }
      case 'pause': pause(true, true); return;
      case 'unpause': closeSheet(); pause(false); return;
      case 'rulesmini': openSheet('<div class="lm-sheet"><header><b>規則速覽</b><button class="lm-ib" data-a="close">' + ic('close') + '</button></header><div class="lm-sheet-body"><ol class="lm-ol"><li>每輪指定一種天體；打出 1～3 張蓋著的牌，一律宣稱是它。</li><li>下一位可以接著出，或揭穿上一手。</li><li>有一張不是目標也不是幻象＝說謊：說謊的人失去信譽；全部屬實＝揭穿的人失去信譽。</li><li>信譽歸零退場，最後留下的人獲勝。</li></ol></div></div>', { pauseInfo: true }); return;
      case 'restart': { var room = R.room; closeSheet(); ls('warmth.liar.live', null); R.ended = true; leaveTable(true); startGame(room); return; }
      case 'quit': closeSheet(); leaveTable(); lobby(); return;
      case 'mute': SET.sfx = !SET.sfx; saveSet(); el.innerHTML = ic(SET.sfx ? 'sound' : 'mute'); if (R && R.s.round) amb(true, R.s.round.target); return;
      case 'log': logSheet(); return;
      case 'recenter': if (R && R.tbl) R.tbl.home(700); el.hidden = true; return;
      case 'playsel': if (myTurnNow() && R.sel.length) doPlay(0, R.sel.slice()); return;
      case 'challenge': if (myTurnNow() && E.legal(R.s, 0).challenge) doChallenge(0); return;
      case 'lobby': lobby(); return;
      case 'again': { var L2 = S.last; if (L2) loadChars().then(function () { startGame(L2.room); }); else lobby(); return; }
    }
  }
  function onClick(e) {
    var t = e.target.closest('button, [data-a]'); if (!t) return;
    if (t.disabled) return;
    var a = t.getAttribute('data-a');
    if (a) { if (a !== 'playsel' && a !== 'challenge') sfx('tap'); act(a, t); return; }
    if (S.screen === 'looks' && lookClick(t)) return;
    if (t.hasAttribute('data-card')) { toggleCard(t.getAttribute('data-card')); return; }
    if (t.hasAttribute('data-info')) { seatInfo(+t.getAttribute('data-info')); return; }
    if (t.hasAttribute('data-pmode')) { var m = MODES.filter(function (x) { return x.id === t.getAttribute('data-pmode'); })[0]; if (m && m.st === 'play') loadChars().then(roomScreen); else toast(m ? m.zh + '：' + ST_ZH[m.st] + '，先玩經典謊言吧' : ''); return; }
    if (t.hasAttribute('data-seat')) { seatSheet(+t.getAttribute('data-seat')); return; }
    if (t.hasAttribute('data-theme')) { SET.theme = t.getAttribute('data-theme'); saveSet(); sfx('tap'); themesScreen(); return; }
    if (t.hasAttribute('data-pick')) {
      var k = SHEET && SHEET.seat; if (k == null) return;
      var v = t.getAttribute('data-pick'), cur = ROOM.seats[k] || {};
      if (v === 'auto') ROOM.seats[k] = { kind: 'auto', lv: cur.lv, look: cur.look };
      else { var p = v.split(':'); ROOM.seats[k] = { kind: p[0], id: p.slice(1).join(':'), lv: cur.lv, look: cur.look }; }
      saveRoom(); closeSheet(); roomScreen(); return;
    }
    if (t.hasAttribute('data-set')) {
      var name = t.getAttribute('data-set'), val = t.getAttribute('data-v');
      if (t.classList.contains('lock')) { toast(name === 'opp' ? '真人連線還沒開放' : '這個演出還在製作中'); return; }
      sfx('tap');
      if (name === 'seatlv') { var kk = SHEET && SHEET.seat; if (kk == null) return; ROOM.seats[kk] = Object.assign({ kind: 'auto' }, ROOM.seats[kk] || {}, { lv: +val }); saveRoom(); $$('[data-set="seatlv"]', sheetWrap).forEach(function (b) { b.classList.toggle('on', b === t); b.setAttribute('aria-checked', b === t); }); return; }
      if (name === 'anim' || name === 'pace' || (name === 'view' && SHEET && SHEET.settings)) { SET[name] = val; saveSet(); $$('[data-set="' + name + '"]', sheetWrap).forEach(function (b) { b.classList.toggle('on', b === t); b.setAttribute('aria-checked', b === t); }); return; }
      if (name === 'theme' || name === 'view') { SET[name] = val; saveSet(); roomScreen(); return; }
      if (name === 'opp') return;
      ROOM[name] = /^\d+$/.test(val) ? +val : val; fixRoom(ROOM); saveRoom(); roomScreen(); return;
    }
    if (t.hasAttribute('data-tog')) {
      var g = t.getAttribute('data-tog');
      if (t.classList.contains('lock')) { toast('之後的模式開放後才能用'); return; }
      sfx('tap');
      if (g.indexOf('s:') === 0) { var key = g.slice(2); SET[key] = !SET[key]; saveSet(); t.classList.toggle('on', !!SET[key]); t.setAttribute('aria-checked', !!SET[key]); if (key === 'amb' && R && R.s.round) amb(true, R.s.round.target); return; }
    }
  }
  root.addEventListener('click', onClick);
  sheetWrap.addEventListener('click', function (e) {
    if (e.target === sheetWrap) { if (SHEET && SHEET.pause) { closeSheet(); pause(false); } else if (R && R.paused && S.screen === 'table') pauseSheet(); else closeSheet(); return; }
    onClick(e);
  });
  sheetWrap.addEventListener('input', function (e) { var r = e.target.getAttribute && e.target.getAttribute('data-range'); if (r) { SET[r] = +e.target.value; saveSet(); } });
  document.addEventListener('keydown', function (e) {
    if (S.screen !== 'table' || !R || e.repeat) return;
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.code === 'Escape') { if (R.paused) { closeSheet(); pause(false); } else pause(true, true); }
    else if (e.code === 'Enter') { e.preventDefault(); act('playsel'); }
    else if (e.key === 'x' || e.key === 'X') act('challenge');
    else if (/^[1-5]$/.test(e.key)) { var c = R.s.players[0].hand[+e.key - 1]; if (c) toggleCard(c.id); }
  });

  // 切到背景、或在餘溫裡切到別的 App：暫停（回來時要自己按繼續）
  document.addEventListener('visibilitychange', function () { if (document.hidden) pause(true, true); });
  window.addEventListener('wos:park', function () { pause(true, true); });
  window.addEventListener('pagehide', function () { save(); try { var S2 = SFX(); if (S2) S2.amb(false); } catch (e) { /* 略過 */ } });

  // ───────── 啟動 ─────────
  applySet();
  var hsh = (location.hash || '').slice(1);
  if (hsh === 'rules') rulesScreen(); else if (hsh === 'records') recordsScreen(); else if (hsh === 'modes') modesScreen(); else lobby();
  loadChars();
  window.__lm = { get R() { return R; }, E: E, AI: AI, act: act, pause: pause, startGame: startGame, ST: ST };
})();
