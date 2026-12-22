/* 餘溫卡牌俱樂部 WARMTH CARD CLUB · C01 虹色失序 CHROMATIC CHAOS —— 介面（os/cardclub.js）
 *
 * 入口：os/CardClub.html（data-wos-root 的 #cc，bridge.js data-fit="flex"：自己排版，手機直式、iPad 橫直都用滿畫面）。
 *   頁面名稱 'CardClub'，WOS.go('CardClub')。網址 hash：#quick 快速開始、#rules 規則、#ach 成就、#records 戰績。
 * 檔案：chroma-engine.js（規則，window.ChromaEngine）、chroma-ai.js（AI，window.ChromaAI）、chroma-cards.js（卡面）、
 *   chroma-lines.js（角色台詞）、chroma-call.js（虹色宣言動畫，八款皮膚）、chroma-sfx.js（音效）、cardclub.css。測試：node tools/chroma-test/run.js
 * 後端：只用 GET /api/characters（kind !== 'npc' 的角色可以入座）。出牌決策全部在本機，不呼叫語言模型；不寫任何角色記憶。
 * 宣言動畫和回合邏輯分開：動畫圖層 pointer-events:none，播放時 AI 照常出牌，宣言時間（3 秒）從牌落桌那一刻算，不等動畫。
 * localStorage（每個身分各一份，yw-idn.js）：
 *   warmth.cardclub.settings  動畫／語音／粒子／震動／宣言文字與皮膚／音效與音量／卡面卡背桌面
 *   warmth.cardclub.room      上次的房規
 *   warmth.cardclub.live      進行中的對局（離開再回來可以續玩）
 *   warmth.cardclub.stats     生涯統計、排位積分、成就
 *   warmth.cardclub.history   最近 20 局（含出牌紀錄）
 */
(function () {
  'use strict';
  var W = window.WOS || { live: false, api: function () { return Promise.reject(new Error('offline')); }, back: function () { history.back(); } };
  var E = window.ChromaEngine, AI = window.ChromaAI, CARDS = window.ChromaCards, LINES = window.ChromaLines;
  var NOOP = function () {};
  var SFX = window.ChromaSfx || { unlock: NOOP, play: NOOP, setVolume: NOOP, setEnabled: NOOP, sequence: NOOP, call: NOOP, callFail: NOOP };
  var root = document.getElementById('cc'), view = document.getElementById('ccview');
  var sheetWrap = document.getElementById('ccsheet'), toastEl = document.getElementById('cctoast');
  if (!root || !E || !AI || !CARDS) return;
  var REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var COLORS = E.COLORS, ZH = E.ZH, HEX = E.HEX;

  // ───────── 小工具 ─────────
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return v === undefined ? null : false; } }
  function $(sel, el) { return (el || root).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || root).querySelectorAll(sel)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDur(ms) { var s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + pad2(s % 60); }
  function fmtDate(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  var tT = 0;
  function toast(msg, ms) { toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2200); }
  function buzz(ms) { if (!SET.haptics) return; try { if (navigator.vibrate) navigator.vibrate(ms || 10); } catch (e) { /* 略過 */ } }
  function ic(name) {
    var P = {
      back: '<path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
      gear: '<circle cx="12" cy="12" r="3.2" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M12 2.8v2.6M12 18.6v2.6M21.2 12h-2.6M5.4 12H2.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8M18.5 18.5l-1.8-1.8M7.3 7.3 5.5 5.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
      log: '<path d="M5 6h14M5 12h14M5 18h9" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
      chat: '<path d="M4.5 5.5h15v10h-8l-4.5 3.5v-3.5h-2.5z" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round"/>',
      sort: '<path d="M7 4v16M3.5 16.5 7 20l3.5-3.5M17 20V4M13.5 7.5 17 4l3.5 3.5" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
      bulb: '<path d="M9 17.5h6M10 20.5h4M12 3.5a5.5 5.5 0 0 0-3.2 10c.7.5 1.2 1.3 1.2 2.2h4c0-.9.5-1.7 1.2-2.2A5.5 5.5 0 0 0 12 3.5z" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round"/>',
      close: '<path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
      plus: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      minus: '<path d="M5 12h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" stroke="currentColor" stroke-width="1.6" fill="none"/><circle cx="12" cy="12" r="2.8" stroke="currentColor" stroke-width="1.6" fill="none"/>',
      trophy: '<path d="M7.5 4h9v4.5a4.5 4.5 0 0 1-9 0zM7.5 6H4.5a3 3 0 0 0 3 4M16.5 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20.5h7M9.5 17h5v3.5h-5z" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round"/>',
      book: '<path d="M4.5 5.5c2.5-1 5-1 7.5.5 2.5-1.5 5-1.5 7.5-.5v13c-2.5-1-5-1-7.5.5-2.5-1.5-5-1.5-7.5-.5zM12 6v13" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round"/>',
      chart: '<path d="M4.5 19.5h15M7 16v-5M12 16V7M17 16v-8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
      copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" stroke="currentColor" stroke-width="1.5" fill="none"/>'
    };
    return '<svg class="cc-i" viewBox="0 0 24 24" aria-hidden="true">' + (P[name] || '') + '</svg>';
  }

  // ───────── 設定 ─────────
  var SET_DEF = { anim: 'full', voice: true, particles: true, haptics: true, callText: '虹色宣言', callSub: 'CHROMATIC CALL', skin: 's01', pack: '', vol: 0.7, sfx: true, cskin: 'holo', back: 'prism', table: 'nebula', sort: 'color', hints: true };
  var SET = Object.assign({}, SET_DEF, ls('warmth.cardclub.settings') || {});
  function saveSet() { ls('warmth.cardclub.settings', SET); applySet(); }
  function applySet() {
    root.setAttribute('data-cskin', SET.cskin); root.setAttribute('data-back', SET.back); root.setAttribute('data-table', SET.table);
    root.classList.toggle('reduce', REDUCE);
    SFX.setVolume(SET.vol); SFX.setEnabled(!!SET.sfx);
  }
  applySet();
  var unlocked = false;
  document.addEventListener('pointerdown', function () { if (!unlocked) { unlocked = true; try { SFX.unlock(); } catch (e) { /* 略過 */ } } }, true);

  var CSKINS = [['classic', '普通', '霧面深色'], ['holo', '全息', '虹彩雷射'], ['glass', '透明玻璃', '清透折射'], ['gothic', '暗黑哥德', '花窗與鍛金'], ['y2k', '千禧銀', '液態銀反光'], ['fairy', '童話插畫', '粉彩與星點']];
  var BACKS = [['prism', '稜鏡', '預設'], ['crimson', '緋紅陣營', '用緋紅牌收尾獲勝解鎖'], ['azure', '蒼藍陣營', '用蒼藍牌收尾獲勝解鎖'], ['verdant', '翠綠陣營', '用翠綠牌收尾獲勝解鎖'], ['amber', '琥珀陣營', '用琥珀牌收尾獲勝解鎖']];
  var TABLES = [['nebula', '虹界星雲'], ['rose', '薔薇絨布'], ['aurora', '極光湖面']];
  var SKINS = (window.ChromaCall && window.ChromaCall.SKINS) || [{ id: 's01', zh: '原初虹光', desc: '七彩水晶與環形光波', free: true }];

  // ───────── 統計、成就、排位 ─────────
  var ST = Object.assign({ games: 0, wins: 0, res: 0, rev: 0, mirror: 0, comeback: 0, calls: 0, caught: 0, catches: 0, rank: 0, best: 0, season: '', backs: {}, ach: {}, modes: {}, streak: 0 }, ls('warmth.cardclub.stats') || {});
  function saveSt() { ls('warmth.cardclub.stats', ST); }
  var TIERS = [[0, '微光', 'GLIMMER'], [200, '稜光', 'PRISM'], [500, '晶彩', 'CRYSTAL'], [900, '幻彩', 'IRIS'], [1400, '極光', 'AURORA'], [2000, '虹界傳說', 'LEGEND']];
  function tier(p) { var t = TIERS[0]; TIERS.forEach(function (x) { if (p >= x[0]) t = x; }); return t; }
  function season() { var d = new Date(); return d.getFullYear() + ' S' + (Math.floor(d.getMonth() / 3) + 1); }
  if (ST.season !== season()) { ST.season = season(); ST.rank = Math.round(ST.rank * 0.6); saveSt(); }
  var ACH = [
    ['first', '初見虹光', '完成第一場遊戲', function () { return ST.games >= 1; }],
    ['win10', '色彩操縱者', '累計獲勝 10 次', function () { return ST.wins >= 10; }, [ST.wins, 10]],
    ['win100', '混沌之主', '累計獲勝 100 次', function () { return ST.wins >= 100; }, [ST.wins, 100]],
    ['res50', '稜鏡之心', '累計觸發 50 次共鳴', function () { return ST.res >= 50; }, [ST.res, 50]],
    ['rev100', '時間旅人', '累計使用 100 次時序逆流', function () { return ST.rev >= 100; }, [ST.rev, 100]],
    ['mir30', '鏡中幻影', '成功複製 30 次功能牌', function () { return ST.mirror >= 30; }, [ST.mirror, 30]],
    ['comeback', '絕境逆轉', '手牌達 10 張後成功獲勝', function () { return ST.comeback >= 1; }],
    ['legend', '虹界傳說', '達到最高競技段位', function () { return ST.best >= 2000; }],
    ['backs', '全色收藏家', '解鎖四種陣營卡背', function () { return COLORS.every(function (c) { return ST.backs[c]; }); }]
  ];
  function achProgress(a) {
    var m = { win10: [ST.wins, 10], win100: [ST.wins, 100], res50: [ST.res, 50], rev100: [ST.rev, 100], mir30: [ST.mirror, 30], legend: [ST.best, 2000], backs: [COLORS.filter(function (c) { return ST.backs[c]; }).length, 4] }[a[0]];
    return m || null;
  }
  function checkAch() { var got = []; ACH.forEach(function (a) { if (!ST.ach[a[0]] && a[3]()) { ST.ach[a[0]] = Date.now(); got.push(a); } }); return got; }

  // ───────── 角色 ─────────
  var DATA = { chars: [], loaded: false };
  var GUESTS = [['霧川', '安靜的旅人，話不多，記性很好。', 'kuudere'], ['白鷺', '溫和的花藝師，習慣先聽別人說完。', 'gentle'], ['夜航', '冷靜的船長，喜歡分析局勢。', 'rational'], ['青棠', '開朗的大學生，常常開玩笑。', 'genki'],
    ['鹿鳴', '天然呆的圖書館員。', 'airhead'], ['燭影', '神秘的占卜師，憑直覺說話。', 'dreamy'], ['南枝', '反骨的樂手，嘴上不饒人。', 'sharp'], ['寒星', '高冷的天文學者。', 'ice'],
    ['雲雀', '愛惡作劇的少女。', 'imp'], ['松煙', '好勝的老棋手。', 'comp'], ['墨染', '笑裡藏刀的評論家。', 'schemer'], ['霜降', '嘴硬心軟的守林人。', 'tsundere']];
  function guest(i) { var g = GUESTS[i % GUESTS.length]; return { kind: 'guest', id: 'guest_' + (i % GUESTS.length), name: g[0], avatar: '', persona: g[2], text: g[1], cp: [] }; }
  function personaText(c) { var d = c.data || {}; return [d.persona, d.personality, d.identity, Array.isArray(d.tags) ? d.tags.join(' ') : '', c.desc].filter(Boolean).join(' '); }
  function loadChars() {
    if (DATA.loaded) return Promise.resolve(DATA.chars);
    return W.api('/api/characters').then(function (r) {
      var list = Array.isArray(r) ? r : (r && (r.characters || r.items)) || [];
      DATA.chars = list.filter(function (c) { return c && c.id && c.name && c.kind !== 'npc'; }).map(function (c) {
        var d = c.data || {}, sp = d.speech || {};
        return { kind: 'char', id: c.id, name: String(c.name).slice(0, 16), avatar: typeof c.avatar === 'string' ? c.avatar : '', persona: AI.guess(personaText(c), c.id), text: personaText(c).slice(0, 60), cp: Array.isArray(sp.catchphrases) ? sp.catchphrases.slice(0, 6) : [], voice: d.voice || null };
      });
    }).catch(function () { DATA.chars = []; }).then(function () { DATA.loaded = true; return DATA.chars; });
  }
  function avatar(p, cls) {
    var nm = (p && p.name) || '?', src = p && p.avatar;
    var hue = 0; String(nm).split('').forEach(function (ch) { hue = (hue * 31 + ch.charCodeAt(0)) % 360; });
    if (src && /^(https?:|data:image\/|\/|\.\.?\/|blob:)/.test(src)) return '<span class="cc-av ' + (cls || '') + '"><img src="' + esc(src) + '" alt="" loading="lazy" decoding="async" draggable="false"></span>';
    return '<span class="cc-av ' + (cls || '') + '" style="--h:' + hue + '"><b>' + esc(p && p.me ? '你' : nm.charAt(0)) + '</b></span>';
  }

  // ───────── 朗讀：角色有雲端聲音用 TA 自己的聲音，沒有用瀏覽器語音 ─────────
  var ttsTok = null;
  function stopSay() { if (ttsTok) { ttsTok.stop = true; if (ttsTok.cloud) try { ttsTok.cloud.stop(); } catch (e) { /* 略過 */ } } ttsTok = null; try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* 略過 */ } }
  function say(text, seat) {
    if (!text || !seat || seat.kind === 'me') return;
    var VO = null;
    if (seat.kind === 'char' && seat.voice && seat.voice.provider && seat.voice.provider !== 'browser') { try { VO = window.top.YWVoiceOut; } catch (e) { VO = null; } }
    stopSay();
    var tok = ttsTok = { stop: false, cloud: null };
    if (VO && VO.speak) {
      tok.cloud = VO.speak({ text: text, characterId: seat.id, owner: window });
      tok.cloud.done.then(function (r) { tok.cloud = null; if (r === 'none' && !tok.stop && ttsTok === tok) browserSay(text, seat, tok); });
      return;
    }
    browserSay(text, seat, tok);
  }
  function browserSay(text, seat, tok) {
    var S2 = window.speechSynthesis; if (!S2 || typeof SpeechSynthesisUtterance === 'undefined') return;
    try {
      var u = new SpeechSynthesisUtterance(text); u.lang = 'zh-TW'; u.rate = 1.05;
      var vs = S2.getVoices ? S2.getVoices() : [], N = null; try { N = window.top.YWSay || null; } catch (e) { N = null; }
      if (N && N.fit) N.fit(u, { who: seat.kind === 'char' ? DATA.chars.filter(function (x) { return x.id === seat.id; })[0] : null, voices: vs });
      else { var v = vs.filter(function (x) { return /^zh[-_](TW|HK|Hant)/i.test(x.lang); })[0] || vs.filter(function (x) { return /^zh/i.test(x.lang); })[0]; if (v) u.voice = v; }
      if (!tok.stop) S2.speak(u);
    } catch (e) { /* 略過 */ }
  }

  // ───────── 房規 ─────────
  var MODES = [
    ['classic', '經典模式', '標準 108 張卡牌'], ['speed', '極速模式', '初始五張、限時出牌'], ['chaos', '混沌模式', '功能牌加倍出現'], ['resonance', '共鳴模式', '兩張同色即可觸發共鳴'],
    ['team', '雙人合作', '2V2 組隊競技'], ['brawl', '大亂鬥', '6～10 人多人對戰'], ['ranked', '排位模式', '積分、段位及賽季'], ['custom', '自訂房間', '自由調整卡牌與規則'],
    ['party', '角色聚會', '邀請餘溫角色共同遊玩'], ['watch', '觀戰模式', '觀看 AI 對戰']
  ];
  var ROOM_DEF = { mode: 'classic', players: 4, hand: 7, timer: 20, resonance: true, resN: 3, call: true, voices: true, swap: true, chaos: false, diff: 1, seats: [] };
  var ROOM = Object.assign({}, ROOM_DEF, ls('warmth.cardclub.room') || {});
  function saveRoom() { ls('warmth.cardclub.room', ROOM); }
  function presetRoom(mode) {
    var M = E.MODES[mode] || E.MODES.classic, r = Object.assign({}, ROOM_DEF, { mode: mode, seats: ROOM.seats || [], diff: ROOM.diff, voices: ROOM.voices });
    if (mode === 'ranked' || mode === 'party' || mode === 'watch' || mode === 'custom') { r.players = mode === 'ranked' ? 4 : clamp(ROOM.players || 4, 2, 10); r.timer = 20; }
    else { r.players = mode === 'brawl' ? clamp(ROOM.brawl || M.def, 6, 10) : M.def; r.timer = M.timer; }
    if (mode === 'custom') Object.assign(r, { hand: ROOM.hand, timer: ROOM.timer, resonance: ROOM.resonance, resN: ROOM.resN, call: ROOM.call, swap: ROOM.swap, chaos: ROOM.chaos });
    if (M.rules.hand) r.hand = M.rules.hand;
    if (M.rules.chaos) r.chaos = true;
    if (M.rules.resN) r.resN = M.rules.resN;
    if (mode === 'ranked') r.diff = 3;
    return r;
  }
  function seatsFor(room) {
    var n = room.players, out = [], used = {}, i;
    var spectate = room.mode === 'watch';
    if (!spectate) out.push({ kind: 'me', id: 'me', name: '你', me: true });
    (room.seats || []).forEach(function (sd) {
      if (out.length >= n) return;
      var c = sd.kind === 'char' ? DATA.chars.filter(function (x) { return x.id === sd.id; })[0] : null;
      var base = c || (sd.kind === 'guest' ? guest(+String(sd.id).split('_')[1] || 0) : null);
      if (!base || used[base.id]) return;
      used[base.id] = 1;
      out.push(Object.assign({}, base, { persona: sd.persona || base.persona, diff: sd.diff == null ? room.diff : sd.diff }));
    });
    // 不夠就補：先用你的角色（洗一下順序），再用來賓
    var pool = DATA.chars.filter(function (c) { return !used[c.id]; }).slice();
    for (i = pool.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    var gi = Math.floor(Math.random() * GUESTS.length);
    while (out.length < n) {
      var b = pool.length ? pool.shift() : guest(gi++);
      if (used[b.id]) continue; used[b.id] = 1;
      var d = room.mode === 'ranked' ? 2 + Math.floor(Math.random() * 3) : room.diff;
      out.push(Object.assign({}, b, { diff: d }));
    }
    return out;
  }

  // ═════════════════════════ 畫面 ═════════════════════════
  var S = { screen: 'lobby', run: null, sub: null };
  function go(screen) { if (S.run && screen !== 'table') endRun(); S.screen = screen; closeSheet(); draw(); }
  function draw() {
    root.setAttribute('data-screen', S.screen);
    if (S.screen === 'lobby') view.innerHTML = lobbyHtml();
    else if (S.screen === 'setup') view.innerHTML = setupHtml();
    else if (S.screen === 'rules') view.innerHTML = rulesHtml();
    else if (S.screen === 'ach') view.innerHTML = achHtml();
    else if (S.screen === 'records') view.innerHTML = recordsHtml();
    view.scrollTop = 0;
  }
  function topbar(title, sub, right) {
    return '<header class="cc-top"><button type="button" class="cc-ib" data-a="back" aria-label="返回">' + ic('back') + '</button><div class="cc-tt"><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>' + (right || '<span class="cc-ib ghost"></span>') + '</header>';
  }

  // ───────── 大廳 ─────────
  function lobbyHtml() {
    var live = ls('warmth.cardclub.live'), t = tier(ST.rank);
    var demo = [{ c: 'crimson', k: 'num', n: 7 }, { c: 'azure', k: 'rev', n: -1 }, { c: null, k: 'rift', n: -1 }, { c: 'verdant', k: 'num', n: 3 }, { c: 'amber', k: 'double', n: -1 }];
    return '<div class="cc-scroll">' + topbar('卡牌俱樂部', 'WARMTH CARD CLUB', '<button type="button" class="cc-ib" data-a="settings" aria-label="設定">' + ic('gear') + '</button>') +
      '<nav class="cc-games" aria-label="選擇牌桌"><span class="cc-game on" aria-current="page"><b>C01</b>虹色失序</span><a class="cc-game" href="CatPanic.html"><b>C05</b>失控貓咪</a></nav>' +
      '<section class="cc-hero">' +
      '<div class="cc-fan" aria-hidden="true">' + demo.map(function (c, i) { return CARDS.html(c, { style: '--i:' + (i - 2) }); }).join('') + '</div>' +
      '<p class="cc-kicker">C01 ・ 色彩・策略・心理博弈</p><h1 class="cc-h1">虹色失序</h1><p class="cc-en">CHROMATIC CHAOS</p>' +
      '<p class="cc-quote">「當色彩失去秩序，唯有掌握混亂的人，才能成為最後的勝者。」</p>' +
      '<div class="cc-meta"><span>2～10 人</span><span>5～20 分鐘</span><span>108 張</span><span>率先清空手牌</span></div>' +
      '<div class="cc-cta">' + (live && live.s && live.s.winner < 0 ? '<button type="button" class="cc-btn pri" data-a="resume">' + ic('play') + '繼續上一局</button><button type="button" class="cc-btn" data-a="quick">新的一局</button>' : '<button type="button" class="cc-btn pri" data-a="quick">' + ic('play') + '快速開始</button><button type="button" class="cc-btn" data-a="mode" data-v="custom">自訂房間</button>') + '</div>' +
      '</section>' +
      '<h2 class="cc-h2">遊戲模式</h2><div class="cc-modes">' + MODES.map(function (m) {
        var extra = m[0] === 'ranked' ? '<em>' + t[1] + '・' + ST.rank + '</em>' : '';
        return '<button type="button" class="cc-mode" data-a="mode" data-v="' + m[0] + '"><b>' + m[1] + '</b><small>' + m[2] + '</small>' + extra + '</button>';
      }).join('') + '</div>' +
      '<nav class="cc-nav"><button type="button" data-a="rules">' + ic('book') + '<span>規則與卡牌</span></button><button type="button" data-a="ach">' + ic('trophy') + '<span>成就</span></button><button type="button" data-a="records">' + ic('chart') + '<span>戰績</span></button><button type="button" data-a="settings">' + ic('gear') + '<span>動畫與外觀</span></button></nav>' +
      '<p class="cc-foot">卡面、卡背與動畫皮膚不影響能力，競技公平。AI 不會讀取任何人的隱藏手牌。</p>' +
      '</div>';
  }

  // ───────── 開房設定 ─────────
  function setupHtml() {
    var r = S.sub, M = E.MODES[r.mode] || E.MODES.classic, mname = (MODES.filter(function (m) { return m[0] === r.mode; })[0] || MODES[0])[1];
    var seats = seatsFor(r), lockN = r.mode === 'team' || r.mode === 'ranked';
    var minP = r.mode === 'brawl' ? 6 : 2, maxP = r.mode === 'team' ? 4 : 10;
    var custom = r.mode === 'custom';
    function chip(k, v, label) { return '<button type="button" class="cc-chip" data-a="set" data-k="' + k + '" data-v="' + v + '" aria-pressed="' + (String(r[k]) === String(v)) + '">' + label + '</button>'; }
    function tgl(k, label, sub, dis) { return '<label class="cc-tgl' + (dis ? ' dis' : '') + '"><span><b>' + label + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><input type="checkbox" data-a="tgl" data-k="' + k + '"' + (r[k] ? ' checked' : '') + (dis ? ' disabled' : '') + '><i></i></label>'; }
    S.sub._seats = seats;
    return '<div class="cc-scroll">' + topbar(mname, r.mode === 'custom' ? '建立自訂房間' : (MODES.filter(function (m) { return m[0] === r.mode; })[0] || MODES[0])[2]) +
      '<section class="cc-panel"><div class="cc-row"><b>遊戲人數</b><div class="cc-step">' +
      (lockN ? '<span class="cc-stepv">' + r.players + ' 人</span>' : '<button type="button" class="cc-ib" data-a="pl" data-v="-1" aria-label="減少">' + ic('minus') + '</button><span class="cc-stepv">' + r.players + ' 人</span><button type="button" class="cc-ib" data-a="pl" data-v="1" aria-label="增加">' + ic('plus') + '</button>') + '</div></div>' +
      '<div class="cc-seatlist">' + seats.map(function (p, i) {
        var team = r.mode === 'team' ? '<em class="cc-team t' + (i % 2) + '">' + (i % 2 ? '藍隊' : '紅隊') + '</em>' : '';
        if (p.kind === 'me') return '<div class="cc-seatrow me">' + avatar({ name: '你', me: true }) + '<span><b>你</b><small>座位 1' + (r.mode === 'team' ? '・隊友在對面' : '') + '</small></span>' + team + '</div>';
        var P = AI.PERSONAS[p.persona] || AI.PERSONAS.gentle;
        return '<button type="button" class="cc-seatrow" data-a="seat" data-v="' + i + '">' + avatar(p) + '<span><b>' + esc(p.name) + '</b><small>' + P.zh + '・' + AI.DIFFS[p.diff == null ? r.diff : p.diff].zh + (p.kind === 'guest' ? '・來賓' : '') + '</small></span>' + team + '<i class="cc-chev"></i></button>';
      }).join('') + '</div>' +
      (r.mode === 'watch' ? '<p class="cc-note">觀戰模式：全部由 AI 出牌，你可以調整速度、隨時看每個人的出牌紀錄（看不到任何人的手牌）。</p>' : '') +
      (r.mode === 'ranked' ? '<p class="cc-note">排位：對手是進階到大師的 AI。第一名 +30、第二名 +10、第三名 −5、第四名 −15。賽季每季更新，換季保留六成積分。目前 ' + tier(ST.rank)[1] + '・' + ST.rank + ' 分。</p>' : '') +
      '</section>' +
      (r.mode === 'ranked' ? '' : '<section class="cc-panel"><div class="cc-row"><b>AI 難度</b></div><div class="cc-chips">' + AI.DIFFS.map(function (d, i) { return chip('diff', i, d.zh); }).join('') + '</div></section>') +
      '<section class="cc-panel"><div class="cc-row"><b>初始手牌</b></div><div class="cc-chips">' + (custom ? [5, 7, 9].map(function (n) { return chip('hand', n, n + ' 張'); }).join('') : '<span class="cc-chip on">' + r.hand + ' 張</span>') + '</div>' +
      '<div class="cc-row"><b>每回合時間限制</b></div><div class="cc-chips">' + (custom || r.mode === 'party' ? [[10, '10秒'], [20, '20秒'], [30, '30秒'], [0, '不限']].map(function (x) { return chip('timer', x[0], x[1]); }).join('') : '<span class="cc-chip on">' + (r.timer ? r.timer + '秒' : '不限') + '</span>') + '</div>' +
      '<div class="cc-tgls">' + tgl('resonance', '啟用色彩共鳴', '連續 ' + r.resN + ' 張同色，下一位拿到共鳴權', !custom) + tgl('call', '啟用虹色宣言', '剩一張要在 3 秒內宣言', !custom) + tgl('voices', '啟用 AI 角色語音', '宣言時角色用自己的聲音說台詞') + tgl('swap', '允許色彩交換', '關掉就從牌組拿掉交換牌', !custom) + (custom ? tgl('chaos', '混沌：功能牌加倍', '') : '') + '</div></section>' +
      (custom ? '<div class="cc-row2"><button type="button" class="cc-btn sm" data-a="copyroom">' + ic('copy') + '複製房間設定</button><button type="button" class="cc-btn sm" data-a="pasteroom">貼上房間設定</button></div>' : '') +
      '<div class="cc-startbar"><button type="button" class="cc-btn pri wide" data-a="start">' + (r.mode === 'watch' ? ic('eye') + '開始觀戰' : ic('play') + '開始遊戲') + '</button></div>' +
      '</div>';
  }
  function seatSheet(i) {
    var r = S.sub, seats = r._seats, p = seats[i]; if (!p) return;
    var opts = DATA.chars.map(function (c) { return c; }).concat(GUESTS.map(function (g, k) { return guest(k); }));
    var html = '<h3>座位 ' + (i + 1) + '</h3><p class="sub">選誰坐這裡、TA 用什麼風格出牌</p>' +
      '<div class="cc-pick">' + opts.map(function (c) { return '<button type="button" class="cc-pk' + (c.id === p.id ? ' on' : '') + '" data-a="who" data-v="' + esc(c.id) + '">' + avatar(c) + '<span>' + esc(c.name) + (c.kind === 'guest' ? '<small>來賓</small>' : '') + '</span></button>'; }).join('') + '</div>' +
      '<div class="cc-row"><b>出牌人格</b></div><div class="cc-chips wrap">' + AI.ORDER.map(function (k) { return '<button type="button" class="cc-chip" data-a="per" data-v="' + k + '" aria-pressed="' + (p.persona === k) + '">' + AI.PERSONAS[k].zh + '</button>'; }).join('') + '</div>' +
      '<p class="cc-note" data-per-note>' + esc((AI.PERSONAS[p.persona] || {}).strat || '') + '</p>' +
      '<div class="cc-row"><b>難度</b></div><div class="cc-chips">' + AI.DIFFS.map(function (d, k) { return '<button type="button" class="cc-chip" data-a="dif" data-v="' + k + '" aria-pressed="' + ((p.diff == null ? r.diff : p.diff) === k) + '">' + d.zh + '</button>'; }).join('') + '</div>' +
      '<div class="cc-sacts"><button type="button" class="cc-btn pri" data-a="ok">好</button></div>';
    var cur = { id: p.id, kind: p.kind, persona: p.persona, diff: p.diff == null ? r.diff : p.diff };
    var el = openSheet(html, function (a, b) {
      if (a === 'who') { var c = opts.filter(function (x) { return x.id === b.getAttribute('data-v'); })[0]; if (!c) return; cur.id = c.id; cur.kind = c.kind; cur.persona = c.persona; $$('.cc-pk', el).forEach(function (x) { x.classList.toggle('on', x === b); }); $$('[data-a="per"]', el).forEach(function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-v') === cur.persona)); }); $('[data-per-note]', el).textContent = AI.PERSONAS[cur.persona].strat; }
      else if (a === 'per') { cur.persona = b.getAttribute('data-v'); $$('[data-a="per"]', el).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); $('[data-per-note]', el).textContent = AI.PERSONAS[cur.persona].strat; }
      else if (a === 'dif') { cur.diff = +b.getAttribute('data-v'); $$('[data-a="dif"]', el).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); }
      else if (a === 'ok') {
        // 把整排座位固定下來（含這一格的新選擇），同一個角色不重複
        var list = seats.filter(function (x) { return x.kind !== 'me'; }).map(function (x) { return { id: x.id, kind: x.kind, persona: x.persona, diff: x.diff }; });
        var idx = r.mode === 'watch' ? i : i - 1;
        list = list.map(function (x, k) { return k === idx ? cur : (x.id === cur.id ? null : x); }).filter(Boolean);
        r.seats = list; ROOM.seats = list; saveRoom(); closeSheet(); draw();
      }
    });
  }

  // ───────── 規則 ─────────
  var EFFECTS = [
      ['rev', '時序逆流 TIME REVERSE', '立即反轉出牌方向。雙人對局改為自己再次行動。'],
      ['seal', '靜默結界 SILENT SEAL', '下一位玩家失去本輪出牌機會。'],
      ['mirror', '鏡面折射 MIRROR REFLECTION', '複製上一張可複製的功能牌效果；不能複製鏡面折射或萬象牌。'],
      ['swap', '色彩交換 COLOR EXCHANGE', '選一名對手，雙方隨機交換兩張手牌；手牌不足時按較少的一方交換。'],
      ['double', '雙重幻彩 DOUBLE PRISM', '本回合可以額外打出一張符合顏色或符號的牌；額外的那張不會再觸發雙重幻彩。'],
      ['rift', '虹色裂隙 CHROMATIC RIFT', '無色萬象牌：無視當前顏色，重新指定場上顏色。'],
      ['echo', '虹色共鳴 RAINBOW RESONANCE', '無色萬象牌：指定顏色後，所有人各選一張手牌，按目前方向同時傳給下一位。']
    ];
  function rulesHtml() {
    var fx = EFFECTS;
    var fac = [['crimson', '火焰・激情・進攻・混亂'], ['azure', '時間・理性・秩序・控制'], ['verdant', '自然・循環・生命・交換'], ['amber', '光芒・命運・變化・幸運']];
    return '<div class="cc-scroll">' + topbar('規則與卡牌', 'C01 虹色失序') +
      '<section class="cc-panel prose"><h3>世界觀</h3><p>在名為「虹界」的異次元世界中，所有事物皆由四種原初色彩構成。維持世界運轉的虹色稜鏡突然破碎，色彩、時間與空間陷入混亂。你是「色彩操縱者」，用手中的色彩碎片重新編織世界秩序，干擾對手，爭奪虹界的掌控權。</p></section>' +
      '<section class="cc-panel"><h3>四大色彩陣營</h3><div class="cc-facs">' + fac.map(function (f) { return '<div class="cc-fac" data-c="' + f[0] + '">' + CARDS.sym(f[0]) + '<b>' + ZH[f[0]] + ' <i>' + E.EN[f[0]] + '</i></b><small>' + f[1] + '</small><code>' + HEX[f[0]] + '</code></div>'; }).join('') + '</div></section>' +
      '<section class="cc-panel"><h3>卡牌配置（108 張）</h3><p class="cc-note">四色 0～9 數字牌各兩張（80）＋五種功能牌各四色一張（20）＋兩種無色萬象牌各四張（8）。</p><div class="cc-gal">' +
      fx.map(function (f) { var c = f[0] === 'rift' || f[0] === 'echo' ? { c: null, k: f[0], n: -1 } : { c: COLORS[fx.indexOf(f) % 4], k: f[0], n: -1 }; return '<div class="cc-gi">' + CARDS.html(c) + '<div><b>' + f[1] + '</b><p>' + f[2] + '</p></div></div>'; }).join('') + '</div></section>' +
      '<section class="cc-panel prose"><h3>色彩共鳴（原創核心機制）</h3><p>場上連續出現三張相同有效顏色的牌時，下一位行動的玩家獲得「共鳴權」，當回合二選一：<b>共鳴連擊</b>（額外打出一張牌）或<b>共鳴轉色</b>（重新指定場上顏色）。用了就歸零，不能累積或保留；萬象牌改色也會把計數歸零。共鳴模式只要兩張。</p></section>' +
      '<section class="cc-panel prose"><h3>基本規則</h3><ul><li>每人七張手牌，翻開一張數字牌當起始牌。</li><li>依序打出同色、同數字或同功能符號的牌；萬象牌隨時能出。</li><li>也可以抽一張；抽到能出的可以立刻打出。</li><li>特殊牌立即結算效果。</li><li>剩一張手牌時，三秒內按「虹色宣言」；沒宣言又被別人指出，罰抽兩張。</li><li>率先清空手牌、而且效果結算完的人獲勝（2V2 由隊伍獲勝）。</li><li>牌堆抽完時，保留場上最後一張，其餘棄牌重新洗牌。</li></ul></section>' +
      '<p class="cc-foot">「虹色失序」是餘溫原創的卡牌遊戲：名稱、卡牌、規則與美術都是自己設計的。</p></div>';
  }

  // ───────── 成就與戰績 ─────────
  function achHtml() {
    return '<div class="cc-scroll">' + topbar('成就', ACH.filter(function (a) { return ST.ach[a[0]]; }).length + ' / ' + ACH.length) +
      '<div class="cc-achs">' + ACH.map(function (a) {
        var got = ST.ach[a[0]], pg = achProgress(a);
        return '<div class="cc-ach' + (got ? ' got' : '') + '"><i class="cc-medal" aria-hidden="true"></i><span><b>' + a[1] + '</b><small>' + a[2] + '</small>' + (got ? '<em>' + fmtDate(got) + ' 解鎖</em>' : pg ? '<span class="cc-bar"><i style="width:' + clamp(pg[0] / pg[1] * 100, 0, 100).toFixed(1) + '%"></i></span><em>' + Math.min(pg[0], pg[1]) + ' / ' + pg[1] + '</em>' : '') + '</span></div>';
      }).join('') + '</div></div>';
  }
  function recordsHtml() {
    var H = ls('warmth.cardclub.history') || [], t = tier(ST.rank), rate = ST.games ? Math.round(ST.wins / ST.games * 100) : 0;
    return '<div class="cc-scroll">' + topbar('戰績', ST.season) +
      '<section class="cc-panel"><div class="cc-rank"><i class="cc-tier" data-t="' + TIERS.indexOf(t) + '"></i><div><b>' + t[1] + ' <small>' + t[2] + '</small></b><span>排位積分 ' + ST.rank + '・本季最高 ' + ST.best + '</span></div></div>' +
      '<div class="cc-stats"><div><b>' + ST.games + '</b><small>場次</small></div><div><b>' + ST.wins + '</b><small>勝場</small></div><div><b>' + rate + '%</b><small>勝率</small></div><div><b>' + ST.res + '</b><small>共鳴</small></div><div><b>' + ST.calls + '</b><small>宣言</small></div><div><b>' + ST.catches + '</b><small>指出</small></div></div></section>' +
      '<h2 class="cc-h2">最近對局</h2>' + (H.length ? '<div class="cc-hist">' + H.map(function (h, i) {
        return '<button type="button" class="cc-hi' + (h.win ? ' win' : '') + '" data-a="hist" data-v="' + i + '"><span><b>' + esc(h.mode) + '・' + h.n + ' 人</b><small>' + fmtDate(h.at) + '・' + fmtDur(h.dur) + '・' + h.turns + ' 回合</small></span><em>' + (h.spectate ? '觀戰' : h.win ? '勝利' : '第 ' + h.place + ' 名') + '</em></button>';
      }).join('') + '</div>' : '<p class="cc-empty">還沒有對局紀錄。打一局試試看。</p>') + '</div>';
  }
  function histSheet(i) {
    var h = (ls('warmth.cardclub.history') || [])[i]; if (!h) return;
    openSheet('<h3>' + esc(h.mode) + '・' + fmtDate(h.at) + '</h3><p class="sub">' + esc(h.winner) + ' 獲勝・' + h.turns + ' 回合・' + fmtDur(h.dur) + '</p><div class="cc-logl">' + (h.log || []).map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div><div class="cc-sacts"><button type="button" class="cc-btn" data-a="x">關閉</button></div>', function (a) { if (a === 'x') closeSheet(); });
  }

  // ───────── 設定（動畫與外觀） ─────────
  var prevCtl = null;
  function settingsSheet() {
    function chip(k, v, label) { return '<button type="button" class="cc-chip" data-a="s" data-k="' + k + '" data-v="' + v + '" aria-pressed="' + (String(SET[k]) === String(v)) + '">' + label + '</button>'; }
    function tgl(k, label, sub) { return '<label class="cc-tgl"><span><b>' + label + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><input type="checkbox" data-a="st" data-k="' + k + '"' + (SET[k] ? ' checked' : '') + '><i></i></label>'; }
    var html = '<h3>動畫與外觀</h3><p class="sub">只影響畫面與聲音，不影響規則</p>' +
      '<div class="cc-row"><b>宣言動畫</b></div><div class="cc-chips">' + chip('anim', 'full', '完整 2.6 秒') + chip('anim', 'short', '精簡 0.8 秒') + chip('anim', 'static', '靜態提示') + '</div>' +
      '<div class="cc-prev" data-prev><span class="cc-prevlbl">預覽</span></div>' +
      '<div class="cc-row"><b>宣言動畫皮膚</b></div><div class="cc-skins">' + SKINS.map(function (k, i) { return '<button type="button" class="cc-skin" data-a="s" data-k="skin" data-v="' + k.id + '" aria-pressed="' + (SET.skin === k.id) + '" data-sk="' + k.id + '"><i></i><b>S0' + (i + 1) + '｜' + esc(k.zh) + '</b><small>' + esc(k.desc || '') + '</small></button>'; }).join('') + '</div>' +
      '<label class="cc-fld"><span>宣言文字</span><input class="cc-in" data-in="callText" maxlength="8" value="' + esc(SET.callText) + '" placeholder="虹色宣言"></label>' +
      '<label class="cc-fld"><span>副標題</span><input class="cc-in" data-in="callSub" maxlength="24" value="' + esc(SET.callSub) + '" placeholder="CHROMATIC CALL"></label>' +
      '<div class="cc-row"><b>音效</b><span class="cc-vol"><input type="range" min="0" max="100" value="' + Math.round(SET.vol * 100) + '" data-in="vol" aria-label="音量"><button type="button" class="cc-btn sm" data-a="hear">試聽</button></span></div>' +
      '<div class="cc-row"><b>音效包</b></div><div class="cc-chips wrap">' + chip('pack', '', '跟著皮膚') + SKINS.map(function (k) { return chip('pack', k.id, k.zh); }).join('') + '</div>' +
      '<div class="cc-tgls">' + tgl('sfx', '音效', '') + tgl('voice', '角色宣言語音', '角色宣言、獲勝時說台詞') + tgl('particles', '粒子效果', '關掉更省電') + tgl('haptics', '震動回饋', '支援的裝置才會震') + tgl('hints', '可出的牌浮起', '') + '</div>' +
      '<div class="cc-row"><b>卡面</b></div><div class="cc-chips wrap">' + CSKINS.map(function (c) { return chip('cskin', c[0], c[1]); }).join('') + '</div>' +
      '<div class="cc-row"><b>卡背</b></div><div class="cc-chips wrap">' + BACKS.map(function (b) { var ok = b[0] === 'prism' || ST.backs[b[0]]; return '<button type="button" class="cc-chip' + (ok ? '' : ' lock') + '" data-a="s" data-k="back" data-v="' + b[0] + '" aria-pressed="' + (SET.back === b[0]) + '"' + (ok ? '' : ' data-lock="' + esc(b[2]) + '"') + '>' + b[1] + '</button>'; }).join('') + '</div>' +
      '<div class="cc-row"><b>桌面主題</b></div><div class="cc-chips">' + TABLES.map(function (t) { return chip('table', t[0], t[1]); }).join('') + '</div>' +
      '<div class="cc-mini">' + [{ c: 'crimson', k: 'num', n: 7 }, { c: 'azure', k: 'mirror', n: -1 }, { c: null, k: 'echo', n: -1 }].map(function (c) { return CARDS.html(c); }).join('') + CARDS.back() + '</div>' +
      '<div class="cc-sacts"><button type="button" class="cc-btn" data-a="reset">恢復預設</button><button type="button" class="cc-btn pri" data-a="x">完成</button></div>';
    var el = openSheet(html, function (a, b) {
      if (a === 's') {
        if (b.getAttribute('data-lock')) { toast(b.getAttribute('data-lock')); return; }
        var k = b.getAttribute('data-k'), v = b.getAttribute('data-v'); SET[k] = v; saveSet();
        $$('[data-a="s"][data-k="' + k + '"]', el).forEach(function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-v') === v)); });
        if (k === 'skin' || k === 'anim') startPreview(el);
        if (k === 'skin' || k === 'pack') SFX.sequence(SET.pack || SET.skin, 'short');
      } else if (a === 'hear') { SFX.unlock(); SFX.sequence(SET.pack || SET.skin, SET.anim === 'static' ? 'static' : SET.anim); }
      else if (a === 'reset') { SET = Object.assign({}, SET_DEF); saveSet(); closeSheet(); settingsSheet(); }
      else if (a === 'x') closeSheet();
    });
    $$('[data-a="st"]', el).forEach(function (x) { x.addEventListener('change', function () { SET[x.getAttribute('data-k')] = x.checked; saveSet(); }); });
    $$('[data-in]', el).forEach(function (x) {
      x.addEventListener(x.type === 'range' ? 'input' : 'change', function () {
        var k = x.getAttribute('data-in');
        if (k === 'vol') { SET.vol = (+x.value || 0) / 100; saveSet(); return; }
        SET[k] = x.value.trim() || SET_DEF[k]; saveSet(); startPreview(el);
      });
    });
    startPreview(el);
  }
  function startPreview(el) {
    if (prevCtl) { try { prevCtl.stop(); } catch (e) { /* 略過 */ } prevCtl = null; }
    var box = $('[data-prev]', el); if (!box || !window.ChromaCall || !window.ChromaCall.preview) return;
    try { prevCtl = window.ChromaCall.preview(box, SET.skin, REDUCE ? 'static' : SET.anim, { text: SET.callText, sub: SET.callSub }); } catch (e) { prevCtl = null; }
  }

  // ───────── 底部面板 ─────────
  var sheetCb = null;
  function openSheet(html, cb) {
    sheetWrap.innerHTML = '<div class="cc-scrim" data-a="__close"></div><div class="cc-sheet" role="dialog" aria-modal="true">' + html + '</div>';
    sheetWrap.hidden = false; sheetCb = cb;
    requestAnimationFrame(function () { sheetWrap.classList.add('on'); });
    return sheetWrap.querySelector('.cc-sheet');
  }
  function closeSheet() {
    if (prevCtl) { try { prevCtl.stop(); } catch (e) { /* 略過 */ } prevCtl = null; }
    if (sheetWrap.hidden) return;
    sheetWrap.classList.remove('on'); sheetCb = null;
    setTimeout(function () { if (!sheetWrap.classList.contains('on')) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; } }, 260);
  }
  sheetWrap.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]'); if (!b) return;
    var a = b.getAttribute('data-a');
    if (a === '__close') { var cb0 = sheetCb; closeSheet(); if (cb0) cb0('__close'); return; }
    if (sheetCb) { SFX.play('tap'); sheetCb(a, b); }
  });

  // ═════════════════════════ 對局 ═════════════════════════
  function startRun(room, resume) {
    var spectate = room.mode === 'watch';
    var run = { room: room, spectate: spectate, human: spectate ? -1 : 0, timers: [], log: [], sel: null, mode: null, picks: null, t0: Date.now(), speed: 1, paused: false, aiBusy: false, callT: {}, callEnd: {}, catchT: {}, turnT: 0, turnEnd: 0, chat: [], ended: false, hint: null, maxHand: 0 };
    if (S.run) endRun();
    if (resume) {
      run.s = resume.s; run.seats = resume.seats; run.log = resume.log || []; run.t0 = Date.now() - (resume.elapsed || 0);
      if (resume.remaining > 0 && room.timer) {
        run.turnFor = (run.s.phase === 'pass' ? 'p' : 't') + run.s.turnNo;
        run.turnEnd = Date.now() + Math.min(resume.remaining, room.timer * 1000);
      }
    }
    else {
      run.seats = seatsFor(room);
      var rules = { hand: room.hand, resonance: room.resonance, resN: room.resN, call: room.call, swap: room.swap, chaos: room.chaos, teams: room.mode === 'team' };
      run.s = E.create({ players: run.seats.map(function (p, i) { return { id: p.id + '_' + i, name: p.name }; }), rules: rules, seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0 });
    }
    S.run = run; S.screen = 'table'; closeSheet();
    root.setAttribute('data-screen', 'table');
    view.innerHTML = tableShell();
    layoutSeats();
    renderAll();
    if (!resume) {
      SFX.play('shuffle'); logLine('新的一局：' + modeName(room.mode) + '，' + run.seats.length + ' 人。起始牌 ' + E.label(E.view(run.s, -1).top) + '。');
      dealIn();
      run.seats.forEach(function (p, i) { if (p.kind !== 'me' && Math.random() < 0.4) later(function () { bubble(i, LINES.line(p.persona, 'start')); }, 600 + i * 260); });
      later(function () { logLine(whoName(run.s.turn) + '先出牌。'); schedule(); }, REDUCE ? 200 : 1100);
    } else { logLine('回到牌桌，繼續上一局。'); restoreCalls(run, resume.callLeft); schedule(); }
    if (!visible) pause(true);
    saveNow();
  }
  function modeName(m) { return (MODES.filter(function (x) { return x[0] === m; })[0] || MODES[0])[1]; }
  function whoName(i) { var r = S.run; if (!r || i == null || i < 0 || !r.seats[i]) return ''; return i === r.human ? '你' : r.seats[i].name; }
  function endRun() {
    var r = S.run; if (!r) return;
    r.ended = true; root.classList.remove('calldim'); clearAll(r); clearTimeout(saveT); endDrag(null, true); stopSay();
    if (window.ChromaCall && window.ChromaCall.cancel) try { window.ChromaCall.cancel(); } catch (e) { /* 略過 */ }
    S.run = null;
  }
  function clearAll(r) {
    r.timers.forEach(clearTimeout); r.timers = [];
    Object.keys(r.callT).forEach(function (k) { clearTimeout(r.callT[k]); }); r.callT = {};
    Object.keys(r.catchT).forEach(function (k) { clearTimeout(r.catchT[k]); }); r.catchT = {};
    clearInterval(r.turnT); r.turnT = 0;
  }
  function later(fn, ms) { var r = S.run; if (!r) return 0; var t = setTimeout(function () { var i = r.timers.indexOf(t); if (i >= 0) r.timers.splice(i, 1); if (S.run === r && !r.ended) fn(); }, ms); r.timers.push(t); return t; }
  var saveT = 0;
  function saveNow() {
    var r = S.run; if (!r || r.spectate || r.ended || r.s.winner >= 0) return;
    var at = Date.now(), left = r.paused ? r.pauseLeft : r.turnEnd ? r.turnEnd - at : 0;
    var saved = ls('warmth.cardclub.live', { s: r.s, seats: r.seats, room: r.room, log: r.log.slice(-120),
      elapsed: (r.pausedAt || at) - r.t0, remaining: Math.max(0, left), callLeft: remainingCalls(r), at: at });
    if (!saved && !r.saveError) toast('無法儲存進度，請確認裝置有可用空間', 4000);
    r.saveError = !saved;
  }
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(saveNow, 300);
  }

  function tableShell() {
    var r = S.run;
    return '<div class="cc-table' + (r.spectate ? ' spec' : '') + '">' +
      '<header class="cc-top tbl"><button type="button" class="cc-ib" data-a="leave" aria-label="離開">' + ic('back') + '</button><div class="cc-tt"><b>虹色失序</b><small>' + modeName(r.room.mode) + '・' + r.seats.length + ' 人</small></div>' +
      (r.spectate ? '<button type="button" class="cc-ib txt" data-a="speed">1×</button>' : '<button type="button" class="cc-ib txt cc-spread" data-a="spread" aria-controls="cchand">攤開</button>') +
      '<button type="button" class="cc-ib" data-a="log" aria-label="出牌紀錄與聊天">' + ic('log') + '</button><button type="button" class="cc-ib" data-a="settings" aria-label="設定">' + ic('gear') + '</button></header>' +
      '<div class="cc-arena"><div class="cc-felt" aria-hidden="true"><i class="cc-aura"></i><i class="cc-ring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" /><path d="M50 4l4 -3M50 4l4 3M96 50l3 4M96 50l-3 4M50 96l-4 3M50 96l-4 -3M4 50l-3 -4M4 50l3 -4" /></svg></i></div>' +
      '<div class="cc-seats" id="ccseats"></div>' +
      '<div class="cc-center" id="cccenter"></div></div>' +
      '<div class="cc-status" id="ccstatus" role="status" aria-live="polite"></div>' +
      '<div class="cc-acts" id="ccacts"></div>' +
      '<div class="cc-hand" id="cchand"></div>' +
      '<div class="cc-emotes" id="ccemo" hidden></div>' +
      '<div class="cc-fx" id="ccfx" aria-hidden="true"></div>' +
      '</div>';
  }

  // 對手座位：從你的左手邊開始，沿上半圈排到右手邊（順時針＝出牌方向 1）
  function seatOrder() { var r = S.run, n = r.seats.length, base = r.human >= 0 ? r.human : 0, out = []; for (var k = 1; k < n; k++) out.push((base + k) % n); if (r.human < 0) out.unshift(base); return out; }
  function layoutSeats() {
    var r = S.run, box = $('#ccseats'); if (!box) return;
    var order = seatOrder(), m = order.length;
    var wide = root.clientWidth >= 700, tall = wide && box.clientHeight > box.clientWidth * 0.95;
    var a0 = r.human < 0 ? 180 : (tall ? 200 : wide ? 186 : 194), a1 = r.human < 0 ? 360 : (tall ? 340 : wide ? 354 : 346);
    box.innerHTML = order.map(function (i, k) {
      var ang = m === 1 ? 270 : (r.human < 0 ? a0 + (a1 - a0) * (k + 0.5) / m : a0 + (a1 - a0) * k / (m - 1));
      var rad = ang * Math.PI / 180, x = clamp(50 + 44 * Math.cos(rad), wide ? 7 : 11, wide ? 93 : 89), y = tall ? 94 + 74 * Math.sin(rad) : 92 + 80 * Math.sin(rad);
      var p = r.seats[i];
      return '<div class="cc-seat' + (m > 6 ? ' sm' : '') + (x < 30 ? ' l' : x > 70 ? ' r' : '') + '" data-seat="' + i + '" style="left:' + x.toFixed(2) + '%;top:' + y.toFixed(2) + '%">' +
        '<button type="button" class="cc-seatb" data-a="seattap" data-v="' + i + '">' + avatar(p) + '<i class="cc-halo"></i><i class="cc-shield"></i><span class="cc-cnt"></span></button>' +
        '<span class="cc-nm">' + esc(p.name) + '</span><span class="cc-bub" hidden></span><span class="cc-flag"></span></div>';
    }).join('');
  }
  function renderAll() { renderSeats(); renderCenter(); renderStatus(); renderActs(); renderHand(); }
  function renderSeats() {
    var r = S.run, s = r.s;
    $$('.cc-seat', $('#ccseats')).forEach(function (el) {
      var i = +el.getAttribute('data-seat'), p = s.players[i], call = s.calls[i] ? s.calls[i].st : '';
      el.classList.toggle('turn', s.turn === i && s.winner < 0 && s.phase !== 'pass');
      el.classList.toggle('picking', s.phase === 'pass' && !!s.pass.need[i] && !(i in s.pass.picks));
      el.classList.toggle('one', p.hand.length === 1);
      el.classList.toggle('called', call === 'declared');
      el.classList.toggle('missed', call === 'missed');
      el.classList.toggle('target', r.mode === 'target' && i !== r.human);
      el.classList.toggle('right', s.resRight === i);
      el.classList.toggle('win', s.winner === i || (s.rules.teams && s.winTeam >= 0 && s.winTeam === i % 2));
      if (s.rules.teams) el.setAttribute('data-team', String(i % 2));
      $('.cc-cnt', el).textContent = p.hand.length;
      var flag = $('.cc-flag', el);
      flag.innerHTML = call === 'missed' && r.human >= 0 ? '<button type="button" class="cc-catch" data-a="catch" data-v="' + i + '">指出！</button>' : (s.resRight === i ? '<em>共鳴權</em>' : '');
    });
  }
  function recentHtml(v) {
    var rec = v.recent;
    return rec.map(function (c, k) {
      var j = rec.length - 1 - k, seed = S.run.s.discard.length - j, rot = ((seed * 37 + 11) % 17) - 8;
      return CARDS.html(c, { cls: 'pile' + (j === 0 ? ' top' : ''), style: '--r:' + (j === 0 ? rot * 0.5 : rot) + 'deg;--o:' + (j * 3) + 'px;z-index:' + (k + 1) });
    }).join('');
  }
  function renderCenter() {
    var r = S.run, s = r.s, v = E.view(s, r.human);
    root.style.setProperty('--cur', HEX[s.color] || '#9AA');
    root.setAttribute('data-dir', s.dir > 0 ? 'cw' : 'ccw');
    root.setAttribute('data-cur', s.color || '');
    var res = v.res, pips = '';
    for (var k = 0; k < res.need; k++) pips += '<i class="' + (k < res.n ? 'on' : '') + '"></i>';
    $('#cccenter').innerHTML =
      '<button type="button" class="cc-deck" data-a="draw" aria-label="抽牌，剩 ' + v.drawN + ' 張">' + CARDS.back({ cls: 'd3' }) + CARDS.back({ cls: 'd2' }) + CARDS.back({ cls: 'd1' }) + '<span class="cc-dn">' + v.drawN + '</span><small>抽牌</small></button>' +
      '<div class="cc-pile" aria-label="桌心 ' + E.label(v.top) + '">' + recentHtml(v) + '</div>' +
      '<div class="cc-info"><span class="cc-dirl">' + (s.dir > 0 ? '順時針 ↻' : '逆時針 ↺') + '</span>' +
      '<span class="cc-cur" data-c="' + s.color + '">' + CARDS.sym(s.color) + ZH[s.color] + '</span>' +
      (res.on ? '<span class="cc-res" data-c="' + (res.color || '') + '"><b>' + (res.color ? ZH[res.color] : '') + '共鳴 ' + res.n + '/' + res.need + '</b><span class="cc-pips">' + pips + '</span></span>' : '') + '</div>';
  }
  function renderStatus() {
    var r = S.run, s = r.s, el = $('#ccstatus'), txt = '', cls = '';
    if (s.winner >= 0) txt = (s.rules.teams ? (s.winTeam === (r.human >= 0 ? r.human % 2 : -1) ? '你們這隊獲勝！' : (s.winTeam ? '藍隊' : '紅隊') + '獲勝') : whoName(s.winner) + (s.winner === r.human ? '贏了！' : ' 獲勝'));
    else if (s.phase === 'pass') txt = (r.human >= 0 && s.pass.need[r.human] && !(r.human in s.pass.picks)) ? '虹色共鳴：選一張手牌傳給' + whoName(E.next(s, r.human, 1)) : '大家正在選要傳的牌…';
    else if (s.turn === r.human) {
      cls = 'me';
      txt = s.phase === 'extra' ? (s.extraSrc === 'res' ? '共鳴連擊：可以再出一張' : '雙重幻彩：可以再出一張符合的牌') : s.phase === 'drawn' ? '抽到能出的牌：要打出嗎？' : s.resRight === r.human && !s.comboArm ? '你拿到共鳴權：連擊或轉色' : s.comboArm ? '共鳴連擊：出完這張可以再出一張' : '輪到你了';
      if (s.phase === 'play' && SET.hints && !s.comboArm && s.resRight !== r.human) {
        var count = E.legal(s, r.human).filter(function (a) { return a.t === 'play'; }).length;
        txt = count ? '輪到你了・可出 ' + count + ' 張' : '沒有能接的牌，請抽一張';
      }
      if (r.turnEnd) txt += '・剩餘 <b data-tl>' + Math.max(0, Math.ceil((r.turnEnd - Date.now()) / 1000)) + '</b> 秒';
    } else txt = whoName(s.turn) + (r.aiBusy ? ' 思考中…' : '');
    el.className = 'cc-status ' + cls; el.innerHTML = txt;
  }
  function selectedCard(r) {
    return r.human >= 0 && r.s.players[r.human].hand.find(function (c) { return c.id === r.sel; });
  }
  function cardAction(r, card) {
    var s = r.s, me = r.human;
    var a = E.legal(s, me).find(function (a) { return (a.t === 'play' || a.t === 'pick') && a.id === card.id; });
    var tip;
    if (!a) {
      if (s.phase === 'pass') tip = '等待其他人傳牌';
      else if (s.turn !== me) tip = '等候你的回合';
      else if (s.phase === 'drawn') tip = '只能出剛抽到的牌';
      else tip = '需同色或相同符號';
    } else if (a.t === 'pick') tip = '傳給' + whoName(E.next(s, me, 1));
    else if (a.wild) tip = '下一步選顏色';
    else if (a.target) tip = '下一步選對手';
    else tip = card.k === 'num' ? '可以接牌' : '可出 · 點此看效果';
    return {title:E.label(card),tip:tip,action:a && (a.t === 'pick' ? 'give' : 'playsel'),
      cta:a && a.t === 'pick' ? '傳牌' : a && a.wild ? '選顏色' : a && a.target ? '選對手' : '打出'};
  }
  function inspectCard(card) {
    var r = S.run;
    if (!r || !card || r.mode === 'target') return;
    var fx = EFFECTS.find(function (item) { return item[0] === card.k; });
    var text = fx ? fx[2] : '打出和桌面相同顏色或相同數字的牌。';
    var choice = cardAction(r, card);
    window.WarmthCardHand.inspect(view, r, pause, function (done) {
      return openSheet('<div class="cc-inspection">' + CARDS.html(card) +
        '<div><h3>' + esc(choice.title) + '</h3><p>' + esc(text) + '</p><p class="sub">' + esc(choice.tip) +
        '</p></div></div><div class="cc-sacts"><button type="button" class="cc-btn pri" data-a="x">回到牌桌</button></div>',done);
    }, closeSheet);
  }
  function renderActs() {
    var r = S.run, s = r.s, me = r.human, el = $('#ccacts'), h = '';
    if (r.spectate || s.winner >= 0) { el.innerHTML = ''; return; }
    var my = s.turn === me && s.phase !== 'pass';
    var card = selectedCard(r);
    if (card && !r.mode && !(s.calls[me] && s.calls[me].st === 'open')) {
      window.WarmthCardHand.selection(el, cardAction(r, card));
      return;
    }
    if (r.mode === 'target') h += '<button type="button" class="cc-btn sm" data-a="cancel">取消</button><span class="cc-hintl">點一位對手交換手牌</span>';
    else if (s.phase === 'pass' && s.pass.need[me] && !(me in s.pass.picks)) h += '<button type="button" class="cc-btn pri sm" data-a="give"' + (r.sel ? '' : ' disabled') + '>傳出這張</button>';
    else if (my) {
      if (s.phase === 'play') h += '<button type="button" class="cc-btn sm" data-a="draw">抽一張</button>';
      if (s.phase === 'drawn') h += '<button type="button" class="cc-btn sm" data-a="pass">留著，結束回合</button>';
      if (s.phase === 'extra') h += '<button type="button" class="cc-btn sm" data-a="end">結束回合</button>';
      if (s.resRight === me && !s.comboArm && s.phase === 'play') h += '<button type="button" class="cc-btn res sm" data-a="combo">共鳴連擊</button><button type="button" class="cc-btn res sm" data-a="tint">共鳴轉色</button>';
      if (SET.hints) h += '<button type="button" class="cc-ib" data-a="hint" aria-label="提示">' + ic('bulb') + '</button>';
    }
    h += '<span class="cc-sp"></span><button type="button" class="cc-ib" data-a="sort" aria-label="排序：' + (SET.sort === 'color' ? '依顏色' : SET.sort === 'num' ? '依數字' : '不排序') + '">' + ic('sort') + '</button><button type="button" class="cc-ib" data-a="emo" aria-label="快捷表情">' + ic('chat') + '</button>';
    el.innerHTML = h;
  }
  var KORD = { num: 0, rev: 1, seal: 2, mirror: 3, swap: 4, double: 5, rift: 6, echo: 7 };
  function sorted(hand) {
    if (SET.sort === 'none') return hand.slice();
    return hand.slice().sort(function (a, b) {
      var ca = a.c ? COLORS.indexOf(a.c) : 9, cb = b.c ? COLORS.indexOf(b.c) : 9;
      if (SET.sort === 'num') return (a.n - b.n) || (KORD[a.k] - KORD[b.k]) || (ca - cb);
      return (ca - cb) || (KORD[a.k] - KORD[b.k]) || (a.n - b.n);
    });
  }
  function renderHand() {
    var r = S.run, el = $('#cchand'); if (!el) return;
    if (r.human < 0) { el.innerHTML = '<p class="cc-watchl">觀戰中・看不到任何人的手牌</p>'; return; }
    var s = r.s, me = r.human, hand = sorted(s.players[me].hand);
    var legal = E.legal(s, me), can = {};
    legal.forEach(function (a) { if (a.t === 'play' || a.t === 'pick') can[a.id] = 1; });
    var myTurn = (s.turn === me && s.phase !== 'pass' && s.phase !== 'over') || (s.phase === 'pass' && s.pass.need[me] && !(me in s.pass.picks));
    var callOpen = s.winner < 0 && s.calls[me] && s.calls[me].st === 'open';
    el.classList.toggle('call', !!callOpen);
    el.classList.toggle('mine', myTurn);
    var html = hand.map(function (c) { return CARDS.html(c, { cls: 'hc', sel: r.sel === c.id, lift: myTurn && can[c.id] && SET.hints, dim: myTurn && !can[c.id] }); }).join('') +
      (callOpen ? '<button type="button" class="cc-callbtn" data-a="call"><i class="cc-callring"></i><span>✧ ' + esc(SET.callText) + '</span><small>' + esc(SET.callSub) + '</small></button>' : '');
    window.WarmthCardHand.render(el, $('[data-a=spread]'), html, {
      spread: SET.spread, locked: callOpen, reveal: r.sel, layout: layoutHand,
      label: function (c) { return c.getAttribute('aria-label') + (myTurn ? (can[c.dataset.id] ? '，可以選擇' : '，不能出') : ''); }
    });
  }
  function layoutHand() {
    var el = $('#cchand'); if (!el) return;
    if (el.classList.contains('spread')) return;
    var cards = $$('.hc', el), n = cards.length; if (!n) return;
    var W0 = el.clientWidth || 360, cw = cards[0].offsetWidth || 62;
    var step = n > 1 ? Math.min(cw * (W0 >= 700 ? (n <= 8 ? 0.9 : 0.78) : 0.7), (W0 - cw - 16) / (n - 1)) : 0;
    var total = cw + step * (n - 1), x0 = (W0 - total) / 2;
    cards.forEach(function (c, i) {
      var mid = (n - 1) / 2, off = i - mid, rot = n > 1 ? off * Math.min(2.4, 22 / n) : 0, y = Math.abs(off) * Math.abs(off) * Math.min(1.4, 14 / (n * n / 4 + 1));
      c.style.left = (x0 + step * i).toFixed(1) + 'px';
      c.style.setProperty('--rot', rot.toFixed(2) + 'deg'); c.style.setProperty('--y', y.toFixed(1) + 'px'); c.style.zIndex = String(i + 1);
    });
  }

  // ───────── 回合排程 ─────────
  function seatOpts(i) { var p = S.run.seats[i]; return { persona: p.persona || 'gentle', diff: p.diff == null ? 1 : p.diff }; }
  function isAI(i) { var r = S.run; return i !== r.human; }
  function schedule() {
    var r = S.run; if (!r || r.ended) return;
    var s = r.s;
    var prevEnd = r.turnEnd, prevFor = r.turnFor;
    clearInterval(r.turnT); r.turnT = 0; r.turnEnd = 0;
    var key = (s.phase === 'pass' ? 'p' : 't') + s.turnNo;
    r.keepEnd = prevFor === key && prevEnd > Date.now() ? prevEnd : 0; r.turnFor = key;
    if (s.winner >= 0) { finish(); return; }
    if (r.paused) return;
    if (s.phase === 'pass') {
      Object.keys(s.pass.need).forEach(function (k) {
        k = +k; if (k in s.pass.picks || !isAI(k)) return;
        later(function () { if (r.s.phase !== 'pass' || (k in r.s.pass.picks)) return; var a = AI.pickPass(E.view(r.s, k), seatOpts(k)); var res = act(k, a); if (!res || !res.ok) { var h = r.s.players[k].hand; act(k, { t: 'pick', id: h[h.length - 1].id }); } }, (400 + Math.random() * 900) / r.speed);
      });
      if (r.human >= 0 && s.pass.need[r.human] && !(r.human in s.pass.picks)) startTurnTimer(true);
      renderStatus();
      return;
    }
    var i = s.turn;
    if (isAI(i)) {
      if (r.aiBusy) return;
      r.aiBusy = true; renderStatus(); renderSeats();
      var think = AI.think(seatOpts(i)) / r.speed;
      later(function () {
        r.aiBusy = false;
        if (r.s.turn !== i || r.s.winner >= 0 || r.s.phase === 'pass') { schedule(); return; }
        var a = AI.decide(E.view(r.s, i), seatOpts(i), E.legal(r.s, i));
        if (!a) a = { t: 'timeout' };
        var res = a.t === 'timeout' ? act(-1, a) : act(i, a, null);
        if (!res || !res.ok) act(-1, { t: 'timeout' });
      }, s.phase === 'extra' || s.phase === 'drawn' ? Math.min(think, 650) : think);
    } else startTurnTimer(false);
  }
  function startTurnTimer(pass) {
    var r = S.run, secs = r.room.timer | 0;
    if (!secs) { renderStatus(); return; }
    r.turnEnd = r.keepEnd || (Date.now() + secs * 1000);
    var lastTick = -1;
    renderStatus();
    r.turnT = setInterval(function () {
      if (S.run !== r || r.paused) return;
      var left = Math.ceil((r.turnEnd - Date.now()) / 1000), tl = $('[data-tl]');
      if (tl) tl.textContent = Math.max(0, left);
      if (left <= 5 && left > 0 && left !== lastTick) { lastTick = left; SFX.play('tick'); $('#ccstatus') && $('#ccstatus').classList.add('hurry'); }
      if (left <= 0) {
        clearInterval(r.turnT); r.turnT = 0; r.turnEnd = 0; r.sel = null; r.mode = null;
        if (pass) { var h = r.s.players[r.human].hand; act(r.human, { t: 'pick', id: h[h.length - 1].id }); }
        else { toast('時間到，自動抽一張'); act(-1, { t: 'timeout' }); }
      }
    }, 250);
  }

  // ───────── 執行一個動作＋動畫 ─────────
  function act(seat, a, fromRect) {
    var r = S.run; if (!r || r.ended) return { ok: false };
    var s = r.s;
    var beforeTurn = s.turn;
    // 出牌前先記下牌從哪裡飛出來
    var fromMap = {};
    if (a.t === 'play') fromMap[seat] = fromRect || seatRect(seat);
    var res = E.apply(s, seat, a);
    if (!res.ok) {
      if (seat === r.human) { SFX.play('error'); toast(reason(res.code)); buzz(20); }
      return res;
    }
    if (seat === r.human || seat < 0) { r.sel = null; if (r.mode !== 'target') r.mode = null; }
    if (s.turn !== beforeTurn || s.winner >= 0) { clearInterval(r.turnT); r.turnT = 0; r.turnEnd = 0; }
    renderAll();
    react(res.events, fromMap);
    save();
    if (s.winner >= 0) { schedule(); return res; }
    // 這個動作之後還輪到同一位 AI（雙重幻彩、抽到能出、共鳴權）：schedule 會接著排
    if (a.t !== 'call' && a.t !== 'catch' && a.t !== 'lapse') schedule();
    return res;
  }
  function reason(code) {
    return { ILLEGAL: '這張接不上：要同色、同數字或同符號', WRONG_TURN: '還沒輪到你', NEED_COLOR: '先選一個顏色', NEED_TARGET: '先選一位對手', ONLY_DRAWN: '只能打出剛抽到的那張', TOO_EARLY: 'TA 還在三秒的宣言時間內', ALREADY: 'TA 已經宣言了', NO_CALL: '現在不用宣言', TOO_LATE: '宣言時間已經過了', PASSING: '大家正在傳牌', NO_RIGHT: '你沒有共鳴權' }[code] || '這一步不行';
  }
  function rectOf(el) { return el ? el.getBoundingClientRect() : null; }
  function seatRect(i) {
    var r = S.run;
    if (i === r.human) { var h = $('#cchand'); var b = rectOf(h); return b ? { left: b.left + b.width / 2 - 30, top: b.top + 10, width: 60, height: 86 } : null; }
    return rectOf($('.cc-seat[data-seat="' + i + '"] .cc-seatb'));
  }
  function pileRect() { return rectOf($('.cc-pile')); }
  function fxLayer() { return $('#ccfx'); }
  function fly(html, from, to, o) {
    var lay = fxLayer(); if (!lay || !from || !to) return Promise.resolve();
    o = o || {};
    var base = lay.getBoundingClientRect();
    var w = o.w || to.width || 64, hgt = o.h || to.height || 90;
    var el = document.createElement('div'); el.className = 'cc-fly'; el.innerHTML = html;
    el.style.width = w + 'px'; el.style.height = hgt + 'px'; el.style.setProperty('--cw', w + 'px'); el.style.setProperty('--ch', hgt + 'px');
    lay.appendChild(el);
    var fx = from.left - base.left + (from.width - w) / 2, fy = from.top - base.top + (from.height - hgt) / 2;
    var tx = to.left - base.left + (to.width - w) / 2, ty = to.top - base.top + (to.height - hgt) / 2;
    var s0 = o.s0 || Math.max(0.35, Math.min(1, (from.width || w) / w)), rot = o.rot == null ? (Math.random() * 16 - 8) : o.rot;
    var dur = (REDUCE ? 1 : (o.dur || 420)) / (S.run ? S.run.speed : 1);
    return new Promise(function (res) {
      var done = false, fin = function () { if (done) return; done = true; el.remove(); res(); };
      if (!el.animate) { setTimeout(fin, 10); return; }
      var an = el.animate([
        { transform: 'translate(' + fx + 'px,' + fy + 'px) scale(' + s0 + ') rotate(' + (o.r0 || 0) + 'deg)', opacity: o.fade ? 0 : 1 },
        { transform: 'translate(' + ((fx + tx) / 2) + 'px,' + (Math.min(fy, ty) - (o.arc == null ? 40 : o.arc)) + 'px) scale(' + ((s0 + (o.s1 || 1)) / 2 + 0.08) + ') rotate(' + (rot / 2) + 'deg)', opacity: 1, offset: 0.55 },
        { transform: 'translate(' + tx + 'px,' + ty + 'px) scale(' + (o.s1 || 1) + ') rotate(' + rot + 'deg)', opacity: o.out ? 0 : 1 }
      ], { duration: dur, delay: o.delay || 0, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'both' });
      an.onfinish = fin; setTimeout(fin, dur + (o.delay || 0) + 400);
    });
  }
  function burst(cls, at, ms) {
    var lay = fxLayer(); if (!lay) return;
    var base = lay.getBoundingClientRect(), el = document.createElement('i');
    el.className = 'cc-burst ' + cls;
    if (at) { el.style.left = (at.left - base.left + at.width / 2) + 'px'; el.style.top = (at.top - base.top + at.height / 2) + 'px'; }
    lay.appendChild(el);
    setTimeout(function () { el.remove(); }, ms || 1400);
  }
  function bannerFx(text, sub, cls) {
    var lay = fxLayer(); if (!lay) return;
    var el = document.createElement('div'); el.className = 'cc-banner ' + (cls || ''); el.innerHTML = '<b>' + esc(text) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '');
    lay.appendChild(el); setTimeout(function () { el.remove(); }, 1500);
  }
  function seatEl(i) { return $('.cc-seat[data-seat="' + i + '"]'); }
  function flash(i, cls, ms) { var el = seatEl(i); if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(function () { el.classList.remove(cls); }, ms || 1300); }
  function bubble(i, text) {
    if (!text) return;
    var el = seatEl(i); if (!el) return;
    var b = $('.cc-bub', el); b.textContent = text; b.hidden = false; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
    clearTimeout(b._t); b._t = setTimeout(function () { b.classList.remove('on'); setTimeout(function () { b.hidden = true; }, 300); }, 2600);
    var r = S.run; if (r) r.chat.push({ who: r.seats[i].name, text: text, at: Date.now() });
  }
  function speak(i, ev, o) {
    var r = S.run, p = r.seats[i]; if (!p || p.kind === 'me') return '';
    o = o || {}; o.catchphrases = p.cp;
    var t = LINES.line(p.persona, ev, o);
    if (t) { bubble(i, t); if (o.voice && SET.voice && r.room.voices) say(t, p); }
    return t;
  }

  function dealIn() {
    var r = S.run, d = rectOf($('.cc-deck')); if (!d) return;
    var n = r.seats.length, per = Math.min(r.s.rules.hand, 5);
    for (var k = 0; k < per; k++) for (var i = 0; i < n; i++) (function (i, k) { fly(CARDS.back(), d, seatRect(i), { w: 40, h: 56, delay: (k * n + i) * 34, dur: 360, s1: 0.7, out: true, arc: 20 }); })(i, k);
    if (r.human >= 0) $$('.hc', $('#cchand')).forEach(function (c, i) { c.style.animationDelay = (i * 60 + 250) + 'ms'; c.classList.add('dealt'); });
  }

  function logLine(t) { var r = S.run; if (!r) return; r.log.push(t); if (r.log.length > 400) r.log.shift(); }
  function cardWord(c) { return E.label(c); }

  // 事件 → 紀錄、音效、動畫、台詞
  function react(evs, fromMap) {
    var r = S.run, s = r.s;
    var pr = pileRect();
    evs.forEach(function (e) {
      var who = whoName(e.p);
      switch (e.e) {
        case 'play': {
          var top = $('.cc-pile .top');
          if (top) { top.style.visibility = 'hidden'; }
          var html = CARDS.html(e.card);
          fly(html, fromMap[e.p] || seatRect(e.p), pr, { w: pr ? pr.width : 70, h: pr ? pr.height : 98, s0: e.p === r.human ? 0.9 : 0.5, rot: 0, dur: 400 }).then(function () { var t2 = $('.cc-pile .top'); if (t2) t2.style.visibility = ''; burst('land', pileRect(), 700); });
          SFX.play('play'); if (e.p === r.human) buzz(8);
          logLine(who + ' 打出 ' + cardWord(e.card) + (e.card.c ? '' : '，指定' + ZH[e.color]) + (e.extra ? '（額外）' : ''));
          if (e.card.k !== 'num' && isAI(e.p)) speak(e.p, 'special');
          break;
        }
        case 'draw':
          SFX.play('draw');
          if (e.n) for (var k = 0; k < e.n; k++) fly(CARDS.back(), rectOf($('.cc-deck')), seatRect(e.p), { w: 46, h: 64, delay: k * 90, dur: 360, s1: e.p === r.human ? 1.2 : 0.7, out: e.p !== r.human, arc: 18 });
          logLine(who + (e.auto ? ' 逾時，自動' : ' ') + (e.n ? '抽了一張' : '想抽牌，但已經沒有牌了'));
          if (e.p === r.human && e.n) later(function () { var id = e.cards[0], el = $('.hc[data-id="' + id + '"]'); if (el) { el.classList.add('new'); } }, 20);
          break;
        case 'shuffle': SFX.play('shuffle'); logLine('牌堆抽完了：棄牌重新洗牌（' + e.n + ' 張）'); bannerFx('重新洗牌', 'SHUFFLE'); break;
        case 'rev': SFX.play('rev'); root.classList.remove('revfx'); void root.offsetWidth; root.classList.add('revfx'); setTimeout(function () { root.classList.remove('revfx'); }, 1300);
          bannerFx('時序逆流', e.again ? '再行動一次' : 'TIME REVERSE', 'rev'); logLine('時序逆流：' + (e.again ? who + '再行動一次' : '方向改為' + (e.dir > 0 ? '順時針' : '逆時針'))); break;
        case 'seal': SFX.play('seal'); flash(e.target, 'sealed', 1600); logLine('靜默結界：' + whoName(e.target) + '失去本輪出牌機會'); if (isAI(e.target) && e.target !== e.p) later(function () { speak(e.target, 'sealed'); }, 500); if (e.target === r.human) buzz(30); break;
        case 'skip': break;
        case 'mirror': SFX.play('mirror'); burst('mirror', pr, 1200); logLine('鏡面折射：' + (e.copy ? '複製了「' + ZH[e.copy] + '」' : '沒有能複製的功能牌')); bannerFx('鏡面折射', e.copy ? '複製・' + ZH[e.copy] : 'MIRROR', 'mirror'); break;
        case 'swap': {
          SFX.play('swap');
          var a1 = seatRect(e.p), b1 = seatRect(e.target);
          for (var q = 0; q < e.n; q++) { fly(CARDS.back(), a1, b1, { w: 40, h: 56, delay: q * 120, dur: 560, arc: 70, s1: 0.8, out: true }); fly(CARDS.back(), b1, a1, { w: 40, h: 56, delay: q * 120 + 60, dur: 560, arc: -50, s1: 0.8, out: true }); }
          logLine('色彩交換：' + who + '和' + whoName(e.target) + '交換了 ' + e.n + ' 張牌'); if (isAI(e.target)) later(function () { speak(e.target, 'swapped'); }, 600);
          break;
        }
        case 'double': SFX.play('double'); if (!e.fizzle) { burst('double', pr, 1100); logLine('雙重幻彩：' + who + '可以再出一張'); } else logLine('（額外打出的雙重幻彩不再觸發）'); break;
        case 'rift': SFX.play('rift'); burst('rift', pr, 1300); break;
        case 'recolor': root.classList.remove('recolor'); void root.offsetWidth; root.classList.add('recolor'); setTimeout(function () { root.classList.remove('recolor'); }, 1200); break;
        case 'echo': SFX.play('echo'); burst('echo', pr, 1600); bannerFx('虹色共鳴', '所有人各傳一張牌', 'echo'); logLine('虹色共鳴：指定' + ZH[e.color] + '，所有人各選一張傳給下一位'); break;
        case 'passStart': break;
        case 'picked': if (e.p === r.human) toast('選好了，等其他人'); break;
        case 'passed': SFX.play('pass'); e.moves.forEach(function (m, k) { fly(CARDS.back(), seatRect(m.from), seatRect(m.to), { w: 40, h: 56, delay: k * 40, dur: 520, s1: 0.8, out: true, arc: 30 }); }); logLine('傳牌完成'); break;
        case 'resMeter': break;
        case 'resonance': SFX.play('resonance'); burst('res', pr, 1500); bannerFx(ZH[e.color] + '・色彩共鳴', whoName(e.p) + '獲得共鳴權', 'res'); flash(e.p, 'resglow', 1600); logLine('色彩共鳴：' + whoName(e.p) + '獲得共鳴權'); if (isAI(e.p)) later(function () { speak(e.p, 'resonance'); }, 700); break;
        case 'combo': SFX.play('resonance'); logLine(who + '使用共鳴連擊'); if (e.p === r.human) { ST.res++; } bannerFx('共鳴連擊', '這回合可以多出一張', 'res'); break;
        case 'tint': SFX.play('rift'); root.classList.remove('recolor'); void root.offsetWidth; root.classList.add('recolor'); logLine(who + '使用共鳴轉色，改成' + ZH[e.color]); if (e.p === r.human) { ST.res++; } bannerFx('共鳴轉色', ZH[e.color], 'res'); break;
        case 'extra': break;
        case 'endExtra': logLine(who + '結束回合'); break;
        case 'turn': if (e.p === r.human) { SFX.play('turn'); buzz(6); } break;
        case 'timeout': logLine(who + '時間到'); break;
        case 'dry': break;
        case 'callOpen': onCallOpen(e.p); break;
        case 'call': onCalled(e.p); break;
        case 'lapse': onLapse(e.p); break;
        case 'caught': onCaught(e.p, e.by); break;
        case 'win': logLine((s.rules.teams ? (e.team ? '藍隊' : '紅隊') + '（' + who + '清空手牌）' : who) + ' 獲勝！'); break;
        case 'stalemate': logLine('沒有牌能抽、大家都出不了：手牌最少的人獲勝'); break;
      }
    });
    // 有人只剩一張：其他角色偶爾提醒
    s.players.forEach(function (p, i) { if (p.hand.length === 1 && evs.some(function (e) { return e.e === 'callOpen' && e.p === i; })) { var o = s.players.map(function (_, k) { return k; }).filter(function (k) { return k !== i && isAI(k); }); if (o.length && Math.random() < 0.35) later(function () { speak(o[Math.floor(Math.random() * o.length)], 'low', { target: whoName(i) }); }, 1400); } });
    // 自己最多手牌（絕境逆轉）
    if (r.human >= 0) r.maxHand = Math.max(r.maxHand, s.players[r.human].hand.length);
  }

  // ───────── 虹色宣言 ─────────
  var CALL_MS = 3000;
  function remainingCalls(r) {
    var left = {}, at = r.pausedAt || Date.now();
    Object.keys(r.s.calls).forEach(function (k) {
      if (r.s.calls[k].st === 'open') left[k] = Math.max(1, (r.callEnd[k] || at + CALL_MS) - at);
    });
    return left;
  }
  function restoreCalls(r, left) {
    Object.keys(r.s.calls).forEach(function (k) {
      if (r.s.calls[k].st === 'open') onCallOpen(+k, left && left[k]);
      else if (r.s.calls[k].st === 'missed') planCatch(+k);
    });
  }
  function onCallOpen(i, left) {
    var r = S.run, ms = clamp(+left || CALL_MS, 1, CALL_MS);
    r.callEnd[i] = Date.now() + ms;
    clearTimeout(r.callT[i]);
    if (i === r.human) {
      buzz(18);
      root.classList.add('calldim');
      r.callT[i] = setTimeout(function () { if (S.run !== r) return; root.classList.remove('calldim'); if (r.s.calls[i] && r.s.calls[i].st === 'open') act(-1, { t: 'lapse', target: i }); }, ms);
      return;
    }
    var plan = AI.callPlan(seatOpts(i));
    r.callT[i] = setTimeout(function () {
      if (S.run !== r || !r.s.calls[i] || r.s.calls[i].st !== 'open') return;
      if (plan.will && plan.delay < CALL_MS) act(i, { t: 'call' });
      else act(-1, { t: 'lapse', target: i });
    }, plan.will ? Math.min(plan.delay, ms) : ms);
  }
  function callAnim(i, fail, by) {
    var r = S.run, CC = window.ChromaCall;
    var mode = REDUCE ? 'static' : SET.anim;
    var av = i === r.human ? null : $('.cc-seat[data-seat="' + i + '"] .cc-seatb');
    var from = i === r.human ? rectOf($('#cchand .hc') ) : rectOf(av);
    var o = { host: $('.cc-table'), mode: mode, skin: SET.skin, pack: SET.pack || SET.skin, text: SET.callText, sub: SET.callSub, from: from, avatar: av, particles: !!SET.particles, sound: !!SET.sfx && (!SET.pack || SET.pack === SET.skin), reduce: REDUCE, who: i === r.human ? '你' : r.seats[i].name };
    if (!CC) { bannerFx(fail ? '宣言失效' : SET.callText, fail ? 'CALL FAILED' : SET.callSub, fail ? 'fail' : 'call'); SFX.play(fail ? 'caught' : 'resonance'); return; }
    if (SET.sfx && SET.pack && SET.pack !== SET.skin) try { if (fail) SFX.callFail(SET.pack); else SFX.sequence(SET.pack, mode); } catch (e) { /* 略過 */ }
    try {
      if (fail) { o.toHand = i === r.human ? rectOf($('#cchand')) : rectOf(av); o.n = 2; CC.fail(o); }
      else CC.play(o);
    } catch (e) { /* 動畫失敗不影響牌局 */ }
  }
  function onCalled(i) {
    var r = S.run;
    clearTimeout(r.callT[i]); root.classList.remove('calldim');
    logLine(whoName(i) + '：' + SET.callText + '！');
    if (i === r.human) { ST.calls++; buzz(25); }
    callAnim(i, false);
    if (isAI(i)) speak(i, 'call', { force: true, voice: true });
  }
  function onLapse(i) {
    var r = S.run;
    root.classList.remove('calldim');
    logLine(whoName(i) + '沒有在時間內宣言');
    planCatch(i);
    if (i !== r.human && r.human >= 0) SFX.play('tick');
  }
  // 其他 AI 看到了會不會指出（各自的反應時間）
  function planCatch(i) {
    var r = S.run;
    r.s.players.forEach(function (_, k) {
      if (k === i || !isAI(k)) return;
      var plan = AI.catchPlan(seatOpts(k)); if (!plan.will) return;
      clearTimeout(r.catchT[k + ':' + i]);
      r.catchT[k + ':' + i] = setTimeout(function () { if (S.run !== r || r.paused || !r.s.calls[i] || r.s.calls[i].st !== 'missed') return; act(k, { t: 'catch', target: i }); }, plan.delay / r.speed);
    });
  }
  function onCaught(i, by) {
    var r = S.run;
    SFX.play('catch');
    logLine(whoName(by) + '指出' + whoName(i) + '沒有宣言：罰抽兩張');
    if (i === r.human) { ST.caught++; buzz(40); }
    if (by === r.human) ST.catches++;
    callAnim(i, true, by);
    if (isAI(by)) speak(by, 'catch', { target: whoName(i), force: true });
    if (isAI(i)) later(function () { speak(i, 'caught', { force: true }); }, 900);
    flash(i, 'failfx', 1500);
  }

  // ───────── 你的操作 ─────────
  function tryPlay(id, fromEl, fromR) {
    var r = S.run; if (!r || r.paused || r.human < 0 || r.mode === 'target') return;
    var s = r.s, me = r.human;
    var card = s.players[me].hand.filter(function (c) { return c.id === id; })[0]; if (!card) return;
    if (s.phase === 'pass') {
      if (!s.pass.need[me] || (me in s.pass.picks)) return;
      r.sel = id; renderHand(); renderActs(); return;
    }
    if (s.turn !== me) { toast('還沒輪到你'); return; }
    if (!E.playable(s, card) || (s.phase === 'drawn' && card.id !== s.drawn)) { SFX.play('error'); toast(s.phase === 'drawn' ? '只能打出剛抽到的那張' : reason('ILLEGAL')); shake(fromEl); return; }
    var from = fromR || rectOf(fromEl);
    var eff = card.k === 'mirror' ? s.lastFn : card.k;
    var wild = card.k === 'rift' || card.k === 'echo';
    var need = function (color) {
      if (eff === 'swap') { r.mode = 'target'; r.pending = { id: id, color: color, from: from }; renderSeats(); renderActs(); toast('點一位對手交換手牌'); return; }
      act(me, { t: 'play', id: id, color: color }, from);
    };
    if (wild) colorSheet(card.k === 'echo' ? '虹色共鳴：指定顏色' : '虹色裂隙：重新指定場上顏色', need);
    else need(undefined);
  }
  function shake(el) { if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  function colorSheet(title, cb) {
    var r = S.run, me = r.human, cnt = { crimson: 0, azure: 0, verdant: 0, amber: 0 };
    if (me >= 0) r.s.players[me].hand.forEach(function (c) { if (c.c) cnt[c.c]++; });
    openSheet('<h3>' + esc(title) + '</h3><p class="sub">括號是你手上這個顏色的張數</p><div class="cc-colors">' + COLORS.map(function (c) { return '<button type="button" class="cc-col" data-a="col" data-v="' + c + '" data-c="' + c + '">' + CARDS.sym(c) + '<b>' + ZH[c] + '</b><small>' + E.EN[c] + '（' + cnt[c] + '）</small></button>'; }).join('') + '</div><div class="cc-sacts"><button type="button" class="cc-btn" data-a="x">取消</button></div>',
      function (a, b) { if (a === 'col') { closeSheet(); cb(b.getAttribute('data-v')); } else if (a === 'x' || a === '__close') closeSheet(); });
  }

  // 拖曳出牌：往上拖過手牌區上緣放開就出牌；點一下抬起、再點一下出牌
  var drag = null, press = 0;
  view.addEventListener('pointerdown', function (e) {
    var c = e.target.closest('.hc'); if (!c || !S.run || S.run.human < 0) return;
    if (e.button !== 0 || drag || S.run.paused || S.run.mode === 'target') return;
    drag = { el: c, id: c.getAttribute('data-id'), x: e.clientX, y: e.clientY, dx: 0, dy: 0, on: false, pid: e.pointerId };
    var run = S.run;
    press = setTimeout(function () {
      if (!drag || drag.on || S.run !== run || !drag.el.isConnected) return;
      var held = drag; drag = null;
      inspectCard(run.s.players[run.human].hand.find(function (x) { return x.id === held.id; }));
    }, 500);
  });
  view.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.pid) return;
    drag.dx = e.clientX - drag.x; drag.dy = e.clientY - drag.y;
    if (!drag.on && Math.hypot(drag.dx, drag.dy) > 10) {
      clearTimeout(press);
      if (drag.el.closest('.spread')) { drag = null; return; }
      drag.on = true; drag.el.classList.add('drag'); try { drag.el.setPointerCapture(drag.pid); } catch (er) { /* 略過 */ } }
    if (drag.on) { drag.el.style.transform = 'translate(' + drag.dx + 'px,' + drag.dy + 'px) rotate(' + (drag.dx / 20) + 'deg) scale(1.08)'; $('#cchand').classList.toggle('aim', drag.dy < -70); }
  });
  function endDrag(e, cancel) {
    if (!drag || (e && e.pointerId !== drag.pid)) return;
    clearTimeout(press);
    var d = drag; drag = null; $('#cchand') && $('#cchand').classList.remove('aim');
    if (!d.on) return;   // 沒拖動：交給 click
    d.el.classList.remove('drag');
    d.el._noclick = true; setTimeout(function () { d.el._noclick = false; }, 60);
    if (!cancel && d.el.isConnected && d.dy < -70) { var from = d.el.getBoundingClientRect(); d.el.style.transform = ''; tryPlay(d.id, d.el, from); }
    else d.el.style.transform = '';
  }
  view.addEventListener('pointerup', function (e) { endDrag(e, false); });
  view.addEventListener('pointercancel', function (e) { endDrag(e, true); });

  view.addEventListener('lostpointercapture', function (e) { endDrag(e, true); });
  view.addEventListener('keydown', function (e) {
    if (S.run && !S.run.paused) window.WarmthCardHand.keydown(e);
  });

  // ───────── 點擊 ─────────
  view.addEventListener('click', function (e) {
    var c = e.target.closest('.hc');
    if (c && S.run) {
      if (c._noclick || S.run.paused || S.run.mode === 'target') return;
      var r = S.run, id = c.getAttribute('data-id');
      if (r.s.phase === 'pass') { tryPlay(id, c); return; }
      if (r.sel === id) tryPlay(id, c);
      else { r.sel = id; SFX.play('tap'); renderHand(); renderActs(); }
      return;
    }
    var b = e.target.closest('[data-a]'); if (!b) return;
    var a = b.getAttribute('data-a'), v = b.getAttribute('data-v');
    if (a !== 'set' && a !== 'tgl') SFX.play('tap');
    onAction(a, v, b);
  });
  view.addEventListener('change', function (e) {
    var t = e.target; if (t.getAttribute('data-a') !== 'tgl' || !S.sub) return;
    S.sub[t.getAttribute('data-k')] = t.checked;
    if (S.sub.mode === 'custom' || t.getAttribute('data-k') === 'voices') { ROOM[t.getAttribute('data-k')] = t.checked; saveRoom(); }
  });

  function onAction(a, v, b, confirmed) {
    if (!confirmed && (a === 'quick' || (a === 'start' && S.sub && S.sub.mode !== 'watch'))) {
      window.WarmthCardHand.confirmNew('cc', ls('warmth.cardclub.live'), openSheet, closeSheet, function () { onAction(a, v, b, true); });
      return;
    }
    var r = S.run;
    switch (a) {
      case 'back': if (S.screen === 'lobby') W.back(); else go('lobby'); return;
      case 'settings': settingsSheet(); return;
      case 'rules': go('rules'); return;
      case 'ach': go('ach'); return;
      case 'records': go('records'); return;
      case 'hist': histSheet(+v); return;
      case 'quick': loadChars().then(function () { startRun(presetRoom('classic')); }); return;
      case 'resume': { var L = ls('warmth.cardclub.live'); if (!L) { draw(); return; } loadChars().then(function () { startRun(L.room || presetRoom('classic'), L); }); return; }
      case 'mode': loadChars().then(function () { S.sub = presetRoom(v); S.screen = 'setup'; draw(); }); return;
      case 'set': if (!S.sub) return; S.sub[b.getAttribute('data-k')] = isNaN(+v) ? v : +v; if (S.sub.mode === 'custom' || b.getAttribute('data-k') === 'diff') { ROOM[b.getAttribute('data-k')] = S.sub[b.getAttribute('data-k')]; saveRoom(); } draw(); return;
      case 'pl': { var rr = S.sub, minP = rr.mode === 'brawl' ? 6 : 2, maxP = 10; rr.players = clamp(rr.players + (+v), minP, maxP); if (rr.mode === 'brawl') ROOM.brawl = rr.players; else if (rr.mode === 'custom' || rr.mode === 'party' || rr.mode === 'watch') ROOM.players = rr.players; saveRoom(); draw(); return; }
      case 'seat': seatSheet(+v); return;
      case 'copyroom': copyRoom(); return;
      case 'pasteroom': pasteRoom(); return;
      case 'start': { var room = Object.assign({}, S.sub); delete room._seats; startRun(room); return; }
      // 牌桌
      case 'leave': leaveSheet(); return;
      case 'log': logSheet(); return;
      case 'speed': if (r) { r.speed = r.speed >= 4 ? 1 : r.speed * 2; b.textContent = r.speed + '×'; } return;
      case 'draw': if (r && r.human >= 0 && r.s.turn === r.human && r.s.phase === 'play') act(r.human, { t: 'draw' }); return;
      case 'pass': if (r) act(r.human, { t: 'pass' }); return;
      case 'end': if (r) act(r.human, { t: 'end' }); return;
      case 'combo': if (r) act(r.human, { t: 'combo' }); return;
      case 'tint': if (r) colorSheet('共鳴轉色：重新指定場上顏色', function (c) { act(r.human, { t: 'tint', color: c }); }); return;
      case 'inspect': if (r) inspectCard(selectedCard(r)); return;
      case 'deselect': if (r) { r.sel = null; renderHand(); renderActs(); } return;
      case 'playsel':
        if (r && selectedCard(r) && !r.paused) tryPlay(r.sel, $('#cchand .sel'));
        return;
      case 'give': if (r && r.sel) act(r.human, { t: 'pick', id: r.sel }); return;
      case 'call': if (r) { SFX.unlock(); act(r.human, { t: 'call' }); } return;
      case 'catch': if (r) act(r.human, { t: 'catch', target: +v }); return;
      case 'cancel': if (r) { r.mode = null; r.pending = null; renderSeats(); renderActs(); } return;
      case 'seattap':
        if (r && r.mode === 'target' && +v !== r.human && r.pending) { var p = r.pending; r.mode = null; r.pending = null; act(r.human, { t: 'play', id: p.id, color: p.color, target: +v }, p.from); }
        else if (r) seatInfo(+v);
        return;
      case 'spread':
        if (!r || r.human < 0) return;
        SET.spread = !SET.spread; saveSet(); renderHand(); layoutSeats(); renderSeats();
        if (SET.spread) toast('點選手牌，長按看效果');
        return;
      case 'sort': SET.sort = SET.sort === 'color' ? 'num' : SET.sort === 'num' ? 'none' : 'color'; saveSet(); toast(SET.sort === 'color' ? '依顏色排序' : SET.sort === 'num' ? '依數字排序' : '不排序（照拿到的順序）'); renderHand(); renderActs(); return;
      case 'hint': showHint(); return;
      case 'emo': toggleEmotes(); return;
      case 'emote': sendEmote(v); return;
    }
  }
  function showHint() {
    var r = S.run; if (!r || r.human < 0 || r.s.turn !== r.human) return;
    var me = r.human;
    var a = AI.decide(E.view(r.s, me), { persona: 'rational', diff: 4 }, E.legal(r.s, me));
    if (!a) return;
    if (a.t === 'play') { r.sel = a.id; renderHand(); renderActs(); toast('建議出「' + E.label(r.s.players[me].hand.find(function (c) { return c.id === a.id; })) + '」' + (a.color ? '，指定' + ZH[a.color] : '')); }
    else toast({ draw: '建議抽一張', pass: '建議留著', end: '建議結束回合', combo: '建議用共鳴連擊', tint: '建議共鳴轉色成' + ZH[a.color] }[a.t] || '');
  }
  function seatInfo(i) {
    var r = S.run, p = r.seats[i], P = AI.PERSONAS[p.persona] || {}, pl = r.s.players[i];
    openSheet('<div class="cc-who">' + avatar(p) + '<div><b>' + esc(p.name) + '</b><small>' + (P.zh || '') + '・' + (AI.DIFFS[p.diff] || AI.DIFFS[1]).zh + (p.kind === 'guest' ? '・來賓' : '') + '</small></div></div><p class="cc-note">' + esc(P.strat || '') + '</p><p class="cc-note">手牌 ' + pl.hand.length + ' 張' + (r.s.rules.teams ? '・' + (i % 2 ? '藍隊' : '紅隊') : '') + '</p><div class="cc-sacts"><button type="button" class="cc-btn" data-a="x">關閉</button></div>', function (a) { if (a === 'x') closeSheet(); });
  }
  var EMOTES = ['好牌！', '手下留情～', '就這？', '哇——', '等等我', '謝啦', '來真的了', '嘿嘿'];
  function toggleEmotes() {
    var el = $('#ccemo'); if (!el) return;
    if (!el.hidden) { el.hidden = true; return; }
    el.innerHTML = EMOTES.map(function (t) { return '<button type="button" class="cc-chip" data-a="emote" data-v="' + esc(t) + '">' + esc(t) + '</button>'; }).join('');
    el.hidden = false;
  }
  function sendEmote(t) {
    var r = S.run; if (!r) return;
    $('#ccemo').hidden = true;
    logLine('你：' + t); r.chat.push({ who: '你', text: t, at: Date.now() });
    showMyBubble(t);
    var ais = r.seats.map(function (_, i) { return i; }).filter(isAI);
    if (ais.length) { var k = ais[Math.floor(Math.random() * ais.length)]; later(function () { speak(k, 'emote', { force: true }); }, 700 + Math.random() * 900); }
  }
  function showMyBubble(t) {
    var lay = fxLayer(); if (!lay) return;
    var el = document.createElement('div'); el.className = 'cc-mybub'; el.textContent = t; lay.appendChild(el);
    setTimeout(function () { el.remove(); }, 2400);
  }
  function logSheet() {
    var r = S.run; if (!r) return;
    var el = openSheet('<h3>出牌紀錄</h3><p class="sub">第 ' + r.s.turnNo + ' 回合・已進行 ' + fmtDur(Date.now() - r.t0) + '</p><div class="cc-logl">' + r.log.slice(-160).map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div>' +
      (r.human >= 0 ? '<div class="cc-chatrow"><input class="cc-in" data-in="msg" maxlength="40" placeholder="跟大家說句話…"><button type="button" class="cc-btn sm pri" data-a="send">送出</button></div>' : '') +
      '<div class="cc-sacts"><button type="button" class="cc-btn" data-a="x">回牌桌</button></div>', function (a) {
      if (a === 'x') closeSheet();
      else if (a === 'send') { var inp = $('[data-in="msg"]', el), t = (inp.value || '').trim().slice(0, 40); if (!t) return; inp.value = ''; closeSheet(); sendChat(t); }
    });
    var lg = $('.cc-logl', el); if (lg) lg.scrollTop = lg.scrollHeight;
  }
  function sendChat(t) {
    var r = S.run; logLine('你：' + t); showMyBubble(t);
    var ais = r.seats.map(function (_, i) { return i; }).filter(isAI);
    // 有人被點名就由 TA 回；沒有就隨機一位
    var named = ais.filter(function (i) { return t.indexOf(r.seats[i].name) >= 0; });
    var k = (named.length ? named : ais)[Math.floor(Math.random() * (named.length || ais.length))];
    if (k != null) later(function () { var said = speak(k, 'chat', { force: true }); if (said) logLine(r.seats[k].name + '：' + said); }, 800 + Math.random() * 800);
  }
  function leaveSheet() {
    var r = S.run;
    if (!r || r.s.winner >= 0) { go('lobby'); return; }
    r.holdPause = true; pause(true);
    openSheet('<h3>離開牌桌？</h3><p class="sub">' + (r.spectate ? '觀戰會直接結束。' : '這局會保存下來，回到大廳可以「繼續上一局」。') + '</p><div class="cc-sacts"><button type="button" class="cc-btn" data-a="stay">繼續玩</button><button type="button" class="cc-btn pri" data-a="go">離開</button></div>', function (a) {
      if (a === 'go') { saveNow(); endRun(); S.screen = 'lobby'; closeSheet(); draw(); }
      else { closeSheet(); r.holdPause = false; pause(false); }
    });
  }

  // ───────── 結算 ─────────
  function finish() {
    var r = S.run; if (!r || r.done) return;
    r.done = true; clearAll(r); root.classList.remove('calldim');
    var s = r.s, me = r.human, n = s.players.length;
    var order = s.players.map(function (p, i) { return { i: i, n: p.hand.length }; }).sort(function (a, b) { return (a.i === s.winner ? -1 : b.i === s.winner ? 1 : 0) || a.n - b.n; });
    var meWin = me >= 0 && (s.rules.teams ? s.winTeam === me % 2 : s.winner === me);
    var place = me >= 0 ? order.map(function (o) { return o.i; }).indexOf(me) + 1 : 0;
    var newAch = [], rankDelta = 0;
    if (me >= 0) {
      ST.games++; if (meWin) { ST.wins++; ST.streak++; } else ST.streak = 0;
      ST.rev += s.stats.rev[me] || 0; ST.mirror += s.stats.mirror[me] || 0;
      if (meWin && r.maxHand >= 10) ST.comeback++;
      var last = s.discard[s.discard.length - 1];
      if (s.winner === me && last && last.c && !ST.backs[last.c]) { ST.backs[last.c] = Date.now(); newAch.push([null, ZH[last.c] + '陣營卡背', '已解鎖']); }
      ST.modes[r.room.mode] = (ST.modes[r.room.mode] || 0) + 1;
      if (r.room.mode === 'ranked') { rankDelta = [30, 10, -5, -15][Math.min(3, place - 1)]; ST.rank = Math.max(0, ST.rank + rankDelta); ST.best = Math.max(ST.best, ST.rank); }
      newAch = newAch.concat(checkAch());
      saveSt();
    }
    var H = ls('warmth.cardclub.history') || [];
    H.unshift({ at: Date.now(), mode: modeName(r.room.mode), n: n, win: meWin, place: place, spectate: me < 0, winner: s.rules.teams ? (s.winTeam ? '藍隊' : '紅隊') : whoName(s.winner), turns: s.turnNo, dur: Date.now() - r.t0, log: r.log.slice(-200) });
    ls('warmth.cardclub.history', H.slice(0, 20));
    if (!r.spectate) ls('warmth.cardclub.live', null);
    SFX.play(meWin || me < 0 ? 'win' : 'lose');
    if (meWin) buzz(40);
    // 角色台詞
    s.players.forEach(function (_, i) { if (!isAI(i)) return; var won = s.rules.teams ? s.winTeam === i % 2 : s.winner === i; if (won && i === s.winner) later(function () { speak(i, 'win', { force: true, voice: true }); }, 900); else if (!won && Math.random() < 0.5) later(function () { speak(i, 'lose'); }, 1300 + i * 300); });
    later(function () { resultOverlay(order, meWin, place, rankDelta, newAch); }, REDUCE ? 300 : 1500);
  }
  function resultOverlay(order, meWin, place, rankDelta, newAch) {
    var r = S.run, s = r.s, me = r.human;
    var head = me < 0 ? '觀戰結束' : meWin ? (s.rules.teams ? '你們這隊獲勝' : '虹界由你掌控') : '第 ' + place + ' 名';
    var lay = document.createElement('div'); lay.className = 'cc-result' + (meWin ? ' win' : '');
    lay.innerHTML = '<div class="cc-rbox"><i class="cc-bloom" aria-hidden="true"></i><p class="cc-kicker">' + (meWin ? 'VICTORY' : me < 0 ? 'MATCH END' : 'RESULT') + '</p><h2>' + esc(head) + '</h2>' +
      '<ol class="cc-rlist">' + order.map(function (o, k) { var p = r.seats[o.i]; return '<li class="' + (o.i === me ? 'me' : '') + '"><em>' + (k + 1) + '</em>' + avatar(o.i === me ? { name: '你', me: true } : p) + '<b>' + esc(o.i === me ? '你' : p.name) + '</b><span>' + (o.n ? o.n + ' 張' : '清空') + '</span></li>'; }).join('') + '</ol>' +
      '<div class="cc-rstat"><span>' + s.turnNo + ' 回合</span><span>' + fmtDur(Date.now() - r.t0) + '</span>' + (me >= 0 ? '<span>宣言 ' + (s.stats.calls[me] || 0) + '</span><span>共鳴 ' + (s.stats.res[me] || 0) + '</span>' : '') + (r.room.mode === 'ranked' ? '<span class="rk">' + tier(ST.rank)[1] + ' ' + (rankDelta >= 0 ? '+' : '') + rankDelta + '</span>' : '') + '</div>' +
      (newAch.length ? '<div class="cc-newach">' + newAch.map(function (a) { return '<span>🏅 ' + esc(a[1]) + '</span>'; }).join('') + '</div>' : '') +
      '<div class="cc-sacts"><button type="button" class="cc-btn" data-r="log">出牌紀錄</button><button type="button" class="cc-btn" data-r="lobby">回大廳</button><button type="button" class="cc-btn pri" data-r="again">再來一局</button></div></div>';
    $('.cc-table').appendChild(lay);
    requestAnimationFrame(function () { lay.classList.add('on'); });
    lay.addEventListener('click', function (e) {
      var b = e.target.closest('[data-r]'); if (!b) return; SFX.play('tap');
      var k = b.getAttribute('data-r');
      if (k === 'log') logSheet();
      else if (k === 'lobby') { endRun(); S.screen = 'lobby'; draw(); }
      else { var room = r.room; endRun(); startRun(room); }
    });
  }

  // ───────── 房間設定分享 ─────────
  function roomCode(rm) { var o = { m: rm.mode, p: rm.players, h: rm.hand, t: rm.timer, r: rm.resonance ? 1 : 0, n: rm.resN, c: rm.call ? 1 : 0, s: rm.swap ? 1 : 0, x: rm.chaos ? 1 : 0, d: rm.diff }; try { return 'WARMTH-C01:' + btoa(JSON.stringify(o)); } catch (e) { return ''; } }
  function copyRoom() {
    var code = roomCode(S.sub);
    var done = function () { toast('房間設定已複製，傳給朋友貼上就能用同樣的規則'); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(code).then(done, function () { prompt('複製這段文字', code); }); return; } } catch (e) { /* 略過 */ }
    prompt('複製這段文字', code);
  }
  function pasteRoom() {
    var el = openSheet('<h3>貼上房間設定</h3><p class="sub">貼上以 WARMTH-C01: 開頭的文字</p><label class="cc-fld"><input class="cc-in" data-in="code" placeholder="WARMTH-C01:…"></label><div class="cc-sacts"><button type="button" class="cc-btn" data-a="x">取消</button><button type="button" class="cc-btn pri" data-a="ok">套用</button></div>', function (a) {
      if (a === 'x') { closeSheet(); return; }
      if (a !== 'ok') return;
      var t = ($('[data-in="code"]', el).value || '').trim().replace(/^WARMTH-C01:/, '');
      try {
        var o = JSON.parse(atob(t));
        Object.assign(S.sub, { players: clamp(o.p | 0, 2, 10), hand: [5, 7, 9].indexOf(o.h) >= 0 ? o.h : 7, timer: [0, 10, 20, 30].indexOf(o.t) >= 0 ? o.t : 20, resonance: !!o.r, resN: clamp(o.n | 0 || 3, 2, 5), call: !!o.c, swap: !!o.s, chaos: !!o.x, diff: clamp(o.d | 0, 0, 4) });
        closeSheet(); draw(); toast('套用了');
      } catch (e) { toast('看不懂這段設定'); }
    });
  }

  // ───────── 停放、背景、尺寸 ─────────
  var visible = true;
  function pause(on) {
    var r = S.run; if (!r || r.done) return;
    if (on) {
      if (r.paused) return;
      r.paused = true; r.pausedAt = Date.now(); endDrag(null, true);
      r.pauseLeft = r.turnEnd ? Math.max(1, r.turnEnd - r.pausedAt) : 0;
      saveNow(); clearAll(r); r.aiBusy = false; stopSay();
    }
    else if (r.paused && !r.holdPause && visible && !document.hidden) {
      var left = remainingCalls(r);
      r.t0 += Date.now() - r.pausedAt; r.pausedAt = 0; r.paused = false;
      restoreCalls(r, left);
      if (r.pauseLeft > 0) { r.turnFor = (r.s.phase === 'pass' ? 'p' : 't') + r.s.turnNo; r.turnEnd = Date.now() + r.pauseLeft; }
      schedule();
    }
  }
  if (W.onVisibility) W.onVisibility(function (on) { visible = on; pause(!on); });
  else document.addEventListener('visibilitychange', function () { pause(document.hidden); });
  window.addEventListener('pagehide', saveNow);
  var rsT = 0;
  window.addEventListener('resize', function () { clearTimeout(rsT); rsT = setTimeout(function () { if (S.run) { layoutSeats(); renderSeats(); layoutHand(); } }, 120); });

  // ───────── 開場 ─────────
  function entry() {
    var h = (location.hash || '').replace('#', '');
    try { var e2 = sessionStorage.getItem('warmth.cardclub.entry'); if (e2) { h = e2; sessionStorage.removeItem('warmth.cardclub.entry'); } } catch (e) { /* 略過 */ }
    if (h === 'quick') { S.screen = 'lobby'; draw(); onAction('quick'); return; }
    if (h === 'rules' || h === 'ach' || h === 'records') { S.screen = h; draw(); return; }
    S.screen = 'lobby'; draw();
    loadChars();
  }
  window.addEventListener('hashchange', function () { if (!S.run) entry(); });
  window.CardClub = { state: function () { return S; }, start: function (mode) { return loadChars().then(function () { startRun(presetRoom(mode || 'classic')); }); } };
  entry();
})();
