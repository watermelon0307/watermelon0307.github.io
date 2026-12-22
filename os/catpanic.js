/* 餘溫卡牌俱樂部 WARMTH CARD CLUB · C05 失控貓咪 CAT PANIC! —— 介面（os/catpanic.js）
 *
 * 入口：os/CatPanic.html（data-wos-root 的 #cp，bridge.js data-fit="flex"）。從卡牌俱樂部大廳進來，返回回俱樂部。
 *   網址 hash：#quick 快速開始、#rules 規則、#ach 成就、#records 戰績。
 * 檔案：panic-engine.js（規則）、panic-ai.js（AI）、panic-cards.js／panic-cards.css（卡面、卡背、紙箱牌堆）、
 *   panic-fx.js（失控警報、安撫、淘汰、勝利等動畫）、panic-sfx.js（音效）、panic-lines.js（角色台詞）、catpanic.css。
 *   測試：node tools/panic-test/run.js
 * 隱藏資訊：畫面只拿 PanicEngine.view(自己) 與 redact 過的事件；別人的手牌只顯示張數，預言、透視、埋牌位置只給自己看。
 * 後端：只用 GET /api/characters（kind !== 'npc' 的角色可以入座）。出牌決策全部在本機，不呼叫語言模型；不寫任何角色記憶。
 * localStorage（每個身分各一份）：warmth.catpanic.settings／room／live（進行中的對局）／stats／history
 */
(function () {
  'use strict';
  var W = window.WOS || { live: false, api: function () { return Promise.reject(new Error('offline')); }, back: function () { history.back(); } };
  var E = window.PanicEngine, AI = window.PanicAI, LINES = window.PanicLines || { line: function () { return ''; } };
  var NOOP = function () {};
  var root = document.getElementById('cp'), view = document.getElementById('cpview');
  var sheetWrap = document.getElementById('cpsheet'), toastEl = document.getElementById('cptoast');
  if (!root || !E || !AI) return;
  var REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var ZH = E.ZH, EN = E.EN, CATS = E.CATS;
  var TEXT = {
    panic: '抽到時必須立刻使用救命罐罐，否則淘汰。安撫成功後，秘密把牠放回牌堆任意位置。',
    calm: '解除一次失控貓咪危機。不能被「才不要喵！」取消。',
    nope: '取消其他玩家剛打出的功能牌或組合技，也能取消另一張「才不要喵！」。不用等到自己的回合。',
    zoom: '立刻結束你的回合、不用抽牌；下一位玩家要連續進行兩個回合。',
    dayoff: '不抽牌，結束一個回合。身上有多個待執行回合時，只抵消其中一個。',
    vision: '偷看牌堆最上面三張，不能改變順序，也不會結束回合。',
    shuffle: '把抽牌堆重新洗勻，大家先前看過的順序全部失效。',
    favor: '指定一位玩家交給你一張手牌，由對方自己決定交哪張。',
    bottom: '改抽牌堆最底下那張，然後結束回合。',
    reverse: '反轉出牌方向，不抽牌，結束一個回合。',
    fate: '偷看牌堆最上面三張，照你想要的順序放回去。',
    target: '指定一位其他玩家連續進行兩個回合，你不用抽牌、回合結束。',
    xray: '隨機偷看指定玩家的一張手牌（只有你看得到）。',
    clone: '複製上一張成功結算的功能牌效果。',
    cat: '單張沒有效果。兩張相同：隨機抽走指定玩家一張手牌；三張相同：指定玩家和牌名，對方有就交出一張；五種不同：從棄牌堆取回一張牌。'
  };
  function textOf(k) { return CATS.indexOf(k) >= 0 ? TEXT.cat : TEXT[k] || ''; }

  // 美術／動畫／音效模組還沒載到時的備援（功能照常，只是樸素一點）
  var PC = window.PanicCards || {
    META: {}, THEMES: [{ id: 'paw', zh: '經典肉球' }],
    html: function (c, o) { o = o || {}; return '<div class="pc-card fb' + (o.sel ? ' sel' : '') + (o.dim ? ' dim' : '') + (o.can ? ' can' : '') + (o.cls ? ' ' + o.cls : '') + '" data-k="' + c.k + '" data-id="' + (c.id || '') + '"><b>' + ZH[c.k] + '</b><small>' + EN[c.k] + '</small></div>'; },
    back: function () { return '<div class="pc-back fb"></div>'; },
    box: function (o) { return '<div class="pc-box fb"><span>' + ((o && o.count) || 0) + '</span></div>'; },
    cat: function () { return ''; }, icon: function () { return ''; }
  };
  var RES = function () { return Promise.resolve(true); };
  var FX = window.PanicFx || { alarm: RES, calm: RES, out: RES, victory: RES, use: RES, combo: RES, stamp: RES, cancel: NOOP };
  var SFX = window.PanicSfx || { unlock: NOOP, play: NOOP, setVolume: NOOP, setEnabled: NOOP, stop: NOOP };
  var COAT = { orange: 'orange', black: 'black', snow: 'snow', calico: 'calico', gray: 'gray' };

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
  function toast(msg, ms) { if (!msg) return; toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2200); }
  function buzz(ms) { if (!SET.haptics) return; try { if (navigator.vibrate) navigator.vibrate(ms || 10); } catch (e) { /* 略過 */ } }
  function ic(name) {
    var P = {
      back: '<path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
      gear: '<circle cx="12" cy="12" r="3.2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M12 2.8v2.6M12 18.6v2.6M21.2 12h-2.6M5.4 12H2.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8M18.5 18.5l-1.8-1.8M7.3 7.3 5.5 5.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      log: '<path d="M5 6h14M5 12h14M5 18h9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
      chat: '<path d="M4.5 5.5h15v10h-8l-4.5 3.5v-3.5h-2.5z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/>',
      sort: '<path d="M7 4v16M3.5 16.5 7 20l3.5-3.5M17 20V4M13.5 7.5 17 4l3.5 3.5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
      close: '<path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
      play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
      plus: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
      minus: '<path d="M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
      eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" stroke="currentColor" stroke-width="1.8" fill="none"/><circle cx="12" cy="12" r="2.8" stroke="currentColor" stroke-width="1.8" fill="none"/>',
      trophy: '<path d="M7.5 4h9v4.5a4.5 4.5 0 0 1-9 0zM7.5 6H4.5a3 3 0 0 0 3 4M16.5 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20.5h7M9.5 17h5v3.5h-5z" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linejoin="round"/>',
      book: '<path d="M4.5 5.5c2.5-1 5-1 7.5.5 2.5-1.5 5-1.5 7.5-.5v13c-2.5-1-5-1-7.5.5-2.5-1.5-5-1.5-7.5-.5zM12 6v13" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linejoin="round"/>',
      chart: '<path d="M4.5 19.5h15M7 16v-5M12 16V7M17 16v-8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
      paw: '<circle cx="7" cy="9" r="1.9" fill="currentColor"/><circle cx="10.4" cy="6.2" r="1.9" fill="currentColor"/><circle cx="13.9" cy="6.2" r="1.9" fill="currentColor"/><circle cx="17.2" cy="9" r="1.9" fill="currentColor"/><path d="M12.1 10.6c2.9 0 5.2 2.9 5.2 5.2 0 2-1.7 2.8-3 2.4-1-.3-1.5-.6-2.2-.6s-1.2.3-2.2.6c-1.3.4-3-.4-3-2.4 0-2.3 2.3-5.2 5.2-5.2z" fill="currentColor"/>',
      cards: '<rect x="4" y="6" width="10" height="14" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M10 4.5h8a2 2 0 0 1 2 2V17" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/>'
    };
    return '<svg class="cp-i" viewBox="0 0 24 24" aria-hidden="true">' + (P[name] || '') + '</svg>';
  }

  // ───────── 設定 ─────────
  var SET_DEF = { anim: 'full', sfx: true, vol: 0.7, voice: true, haptics: true, react: 3, back: 'paw', danger: true, sort: true };
  var SET = Object.assign({}, SET_DEF, ls('warmth.catpanic.settings') || {});
  function saveSet() { ls('warmth.catpanic.settings', SET); applySet(); }
  function applySet() {
    root.setAttribute('data-back', SET.back);
    root.classList.toggle('reduce', REDUCE || SET.anim === 'off');
    try { SFX.setVolume(SET.vol); SFX.setEnabled(!!SET.sfx); } catch (e) { /* 略過 */ }
  }
  applySet();
  var unlocked = false;
  document.addEventListener('pointerdown', function () { if (!unlocked) { unlocked = true; try { SFX.unlock(); } catch (e) { /* 略過 */ } } }, true);
  function fxMode() { return REDUCE ? 'off' : SET.anim; }
  function fxMs(full) { var m = fxMode(); return m === 'off' ? 0 : m === 'short' ? Math.round(full * 0.4) : full; }
  function sfx(name, o) { try { SFX.play(name, o); } catch (e) { /* 略過 */ } }

  // ───────── 生涯統計與成就 ─────────
  var ST = Object.assign({ games: 0, wins: 0, calms: 0, nopes: 0, combos: 0, fn: 0, outs: 0, streak: 0, bestStreak: 0, catCombos: {}, modes: {}, ach: {} }, ls('warmth.catpanic.stats') || {});
  function saveSt() { ls('warmth.catpanic.stats', ST); }
  // [id, 名稱, 條件說明, 檢查（g＝這一局我的數據）, 進度]
  var ACH = [
    ['lucky', '天選之喵', '沒有用過任何救命罐罐並獲勝', function (g) { return g && g.win && g.calm === 0; }],
    ['rich', '罐罐富翁', '同時持有 3 張救命罐罐', function (g) { return g && g.maxCalm >= 3; }],
    ['fate', '命運操縱者', '單局成功安撫 3 次', function (g) { return g && g.calm >= 3; }],
    ['nope', '才不要喵', '單局成功反制 5 次', function (g) { return g && g.nope >= 5; }],
    ['collector', '貓咪收藏家', '用五種貓咪各發動過一次組合技', function () { return Object.keys(ST.catCombos).length >= 5; }, function () { return Object.keys(ST.catCombos).length + '／5'; }],
    ['chaos', '混亂製造者', '單局使用 10 張功能牌', function (g) { return g && g.fn >= 10; }],
    ['nine', '九命傳說', '累計解除 99 次危機', function () { return ST.calms >= 99; }, function () { return Math.min(99, ST.calms) + '／99'; }],
    ['king', '喵界霸主', '累計獲勝 100 場', function () { return ST.wins >= 100; }, function () { return Math.min(100, ST.wins) + '／100'; }]
  ];
  function checkAch(g) { var got = []; ACH.forEach(function (a) { if (!ST.ach[a[0]] && a[3](g)) { ST.ach[a[0]] = Date.now(); got.push(a); } }); return got; }
  function title() { var w = ST.wins; return w >= 100 ? '喵界霸主' : w >= 50 ? '研究所所長' : w >= 20 ? '首席喵研究員' : w >= 5 ? '貓咪研究員' : w >= 1 ? '見習研究員' : '新來的助手'; }

  // ───────── 角色與來賓 ─────────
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
    if (src && /^(https?:|data:image\/|\/|\.\.?\/|blob:)/.test(src)) return '<span class="cp-av ' + (cls || '') + '"><img src="' + esc(src) + '" alt="" loading="lazy" decoding="async" draggable="false"></span>';
    return '<span class="cp-av ' + (cls || '') + '" style="--h:' + hue + '"><b>' + esc(p && p.me ? '你' : nm.charAt(0)) + '</b></span>';
  }
  // 朗讀：角色有雲端聲音用 TA 自己的聲音，沒有用瀏覽器語音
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
    ['classic', '經典模式', '標準 72 張牌'], ['pure', '原味模式', '移除 12 張原創功能牌'], ['extreme', '極限模式', '開局不發救命罐罐'],
    ['nine', '九命模式', '每人多一次免淘汰'], ['blitz', '閃電模式', '四張手牌＋一張罐罐'], ['chaos', '混亂模式', '暴走疊加・原創牌加倍'],
    ['party', '好友派對', '邀你的角色一起玩'], ['watch', 'AI 觀戰', '全部由 AI 角色對戰'], ['custom', '自訂房間', '自訂卡牌、時間與規則']
  ];
  var FN_KINDS = ['nope', 'zoom', 'dayoff', 'vision', 'shuffle', 'favor', 'bottom', 'reverse', 'fate', 'target', 'xray', 'clone'];
  var ROOM_DEF = { mode: 'classic', players: 4, diff: 2, timer: 25, voices: true, seats: [], hand: 7, startCalm: 1, originals: true, lives: 0, stack: false, extra: 0, counts: null };
  var ROOM = Object.assign({}, ROOM_DEF, ls('warmth.catpanic.room') || {});
  function saveRoom() { ls('warmth.catpanic.room', ROOM); }
  function presetRoom(mode) {
    var r = Object.assign({}, ROOM_DEF, { mode: mode, seats: ROOM.seats || [], diff: ROOM.diff, voices: ROOM.voices, players: clamp(ROOM.players || 4, 2, 6), timer: ROOM.timer });
    var M = E.MODES[mode];
    if (M) Object.assign(r, M.rules, { timer: M.timer === 15 ? 15 : ROOM.timer });
    if (mode === 'custom') ['hand', 'startCalm', 'originals', 'lives', 'stack', 'extra', 'counts'].forEach(function (k) { if (ROOM[k] != null) r[k] = ROOM[k]; });
    return r;
  }
  function rulesOf(room) { return { hand: room.hand, startCalm: room.startCalm, originals: room.originals, lives: room.lives, stack: room.stack, extra: room.extra, counts: room.counts }; }
  function seatsFor(room) {
    var n = room.players, out = [], used = {}, i;
    if (room.mode !== 'watch') out.push({ kind: 'me', id: 'me', name: '你', me: true });
    (room.seats || []).forEach(function (sd) {
      if (out.length >= n) return;
      var c = sd.kind === 'char' ? DATA.chars.filter(function (x) { return x.id === sd.id; })[0] : null;
      var base = c || (sd.kind === 'guest' ? guest(+String(sd.id).split('_')[1] || 0) : null);
      if (!base || used[base.id]) return;
      used[base.id] = 1;
      out.push(Object.assign({}, base, { persona: sd.persona || base.persona, diff: sd.diff == null ? room.diff : sd.diff }));
    });
    var pool = DATA.chars.filter(function (c) { return !used[c.id]; }).slice();
    for (i = pool.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    var gi = Math.floor(Math.random() * GUESTS.length);
    while (out.length < n) {
      var b = pool.length ? pool.shift() : guest(gi++);
      if (used[b.id]) continue; used[b.id] = 1;
      out.push(Object.assign({}, b, { diff: room.diff }));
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
    return '<header class="cp-top"><button type="button" class="cp-ib" data-a="back" aria-label="返回">' + ic('back') + '</button><div class="cp-tt"><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>' + (right || '<span class="cp-ib ghost"></span>') + '</header>';
  }
  function card(c, o) { return PC.html(c, o || {}); }

  // ───────── 大廳 ─────────
  function lobbyHtml() {
    var live = ls('warmth.catpanic.live');
    var demo = ['calm', 'nope', 'panic', 'vision', 'orange'];
    return '<div class="cp-scroll">' + topbar('卡牌俱樂部', 'WARMTH CARD CLUB', '<button type="button" class="cp-ib" data-a="settings" aria-label="設定">' + ic('gear') + '</button>') +
      '<nav class="cp-games" aria-label="選擇牌桌"><a class="cp-game" href="CardClub.html"><b>C01</b>虹色失序</a><span class="cp-game on" aria-current="page"><b>C05</b>失控貓咪</span></nav>' +
      '<section class="cp-hero">' +
      '<div class="cp-fan" aria-hidden="true">' + demo.map(function (k, i) { return '<span class="cp-fanc" style="--i:' + (i - 2) + '">' + card({ id: 'demo' + i, k: k }, { size: 'm', idle: k === 'panic' }) + '</span>'; }).join('') + '</div>' +
      '<p class="cp-kicker">C05 ・ 派對競技 ・ 運氣與策略</p><h1 class="cp-h1">失控貓咪</h1><p class="cp-en">CAT PANIC!</p>' +
      '<p class="cp-quote">混亂的貓咪研究所裡，大家輪流抽牌、預測危機、陷害對手。<br>抽到失控貓咪又安撫不了，就直接出局——撐到最後的人，就是今日喵皇。</p>' +
      '<div class="cp-meta"><span>2～6 人</span><span>5～20 分鐘</span><span>72 張</span><span>最後存活者獲勝</span></div>' +
      '<div class="cp-cta">' + (live && live.s && live.s.winner < 0 ? '<button type="button" class="cp-btn pri" data-a="resume">' + ic('play') + '繼續上一局</button><button type="button" class="cp-btn" data-a="quick">新的一局</button>' : '<button type="button" class="cp-btn pri" data-a="quick">' + ic('play') + '快速開始</button><button type="button" class="cp-btn" data-a="mode" data-v="custom">自訂房間</button>') + '</div>' +
      '<p class="cp-title">' + ic('paw') + '目前稱號：<b>' + esc(title()) + '</b>・勝場 ' + ST.wins + '</p>' +
      '</section>' +
      '<h2 class="cp-h2">遊戲模式</h2><div class="cp-modes">' + MODES.map(function (m) {
        return '<button type="button" class="cp-mode" data-a="mode" data-v="' + m[0] + '" data-m="' + m[0] + '"><b>' + m[1] + '</b><small>' + m[2] + '</small></button>';
      }).join('') + '</div>' +
      '<nav class="cp-nav"><button type="button" data-a="rules">' + ic('book') + '<span>規則與卡牌</span></button><button type="button" data-a="ach">' + ic('trophy') + '<span>成就</span></button><button type="button" data-a="records">' + ic('chart') + '<span>戰績</span></button><button type="button" data-a="settings">' + ic('gear') + '<span>動畫與外觀</span></button></nav>' +
      '<p class="cp-foot">卡背主題不影響能力。別人的手牌只顯示張數；AI 不會讀取任何人的隱藏手牌、牌堆順序或埋牌位置。</p>' +
      '</div>';
  }

  // ───────── 開房設定 ─────────
  function modeName(m) { return (MODES.filter(function (x) { return x[0] === m; })[0] || MODES[0])[1]; }
  function chips(k, opts, cur) { return '<div class="cp-chips">' + opts.map(function (o) { return '<button type="button" class="cp-chip" data-a="set" data-k="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (String(cur) === String(o[0])) + '">' + o[1] + '</button>'; }).join('') + '</div>'; }
  function tgl(k, label, sub, on) { return '<label class="cp-tgl"><span><b>' + label + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><input type="checkbox" data-a="tgl" data-k="' + k + '"' + (on ? ' checked' : '') + '><i></i></label>'; }
  function setupHtml() {
    var r = S.sub, seats = r._seats || (r._seats = seatsFor(r)), st = E.setup(rulesOf(r), r.players), custom = r.mode === 'custom';
    var counts = E.deckCounts(rulesOf(r)), total = 0; Object.keys(counts).forEach(function (k) { total += counts[k]; });
    var h = '<div class="cp-scroll">' + topbar(modeName(r.mode), 'C05 失控貓咪') + '<div class="cp-setup">';
    h += '<section class="cp-card"><div class="cp-row"><b>人數</b><div class="cp-step"><button type="button" data-a="pl" data-v="-1">' + ic('minus') + '</button><span>' + r.players + ' 人</span><button type="button" data-a="pl" data-v="1">' + ic('plus') + '</button></div></div>' +
      '<div class="cp-calc"><span><b>' + st.panic + '</b>失控貓咪</span><span><b>' + st.hand + '</b>每人手牌</span><span><b>' + st.calmBack + '</b>放回罐罐</span><span><b>' + st.pile + '</b>初始牌堆</span></div>' +
      '<p class="cp-hintline">整副 ' + total + ' 張。' + (r.startCalm ? '每人 ' + r.startCalm + ' 張救命罐罐＋' + st.normal + ' 張普通牌' : '開局沒有救命罐罐，每人 ' + st.normal + ' 張普通牌') + '；用不到的失控貓咪與罐罐移出本局。</p></section>';
    h += '<section class="cp-card"><div class="cp-row"><b>AI 難度</b></div>' + chips('diff', AI.DIFFS.map(function (d, i) { return [i, d.zh]; }), r.diff) +
      '<div class="cp-row"><b>回合時間</b></div>' + chips('timer', [[0, '不限'], [15, '15 秒'], [25, '25 秒'], [40, '40 秒']], r.timer) +
      tgl('voices', '角色語音', '關鍵時刻用角色自己的聲音說話', r.voices) + '</section>';
    if (custom) {
      h += '<section class="cp-card"><div class="cp-row"><b>特殊規則</b></div>' +
        tgl('originals', '原創功能牌', '沙發底下、尾巴反轉、命運肉球、指定暴走、貓咪透視、貓咪分身', r.originals) +
        tgl('stack', '暴走疊加', '被暴走的人再暴走，下一位要「剩下回合＋2」', r.stack) +
        '<div class="cp-row"><b>開局救命罐罐</b></div>' + chips('startCalm', [[0, '不發'], [1, '1 張'], [2, '2 張']], r.startCalm) +
        '<div class="cp-row"><b>開局普通手牌</b></div>' + chips('hand', [[4, '4'], [5, '5'], [6, '6'], [7, '7'], [8, '8']], r.hand) +
        '<div class="cp-row"><b>免淘汰機會（九命）</b></div>' + chips('lives', [[0, '沒有'], [1, '1 次'], [2, '2 次']], r.lives) +
        '<div class="cp-row"><b>原創牌份數</b></div>' + chips('extra', [[0, '一份'], [1, '兩份']], r.extra) +
        '</section><section class="cp-card"><div class="cp-row"><b>功能牌張數</b><button type="button" class="cp-link" data-a="resetcounts">恢復預設</button></div><div class="cp-counts">' +
        FN_KINDS.map(function (k) { return '<div class="cp-cnt"><span>' + esc(ZH[k]) + '</span><div class="cp-step sm"><button type="button" data-a="cnt" data-k="' + k + '" data-v="-1">' + ic('minus') + '</button><b>' + counts[k] + '</b><button type="button" data-a="cnt" data-k="' + k + '" data-v="1">' + ic('plus') + '</button></div></div>'; }).join('') + '</div></section>';
    }
    h += '<section class="cp-card"><div class="cp-row"><b>' + (r.mode === 'watch' ? '對戰的角色' : '同桌的人') + '</b><small>點一下換人或調難度</small></div><div class="cp-seatlist">' +
      seats.map(function (p, i) { return '<button type="button" class="cp-seatrow" data-a="seat" data-v="' + i + '"' + (p.me ? ' disabled' : '') + '>' + avatar(p) + '<span><b>' + esc(p.name) + '</b><small>' + (p.me ? '你自己' : esc((AI.PERSONAS[p.persona] || {}).zh || '') + '・' + AI.DIFFS[p.diff == null ? r.diff : p.diff].zh + (p.kind === 'char' ? '・你的角色' : '')) + '</small></span></button>'; }).join('') + '</div></section>';
    h += '<div class="cp-startbar"><button type="button" class="cp-btn pri wide" data-a="start">' + (r.mode === 'watch' ? ic('eye') + '開始觀戰' : ic('play') + '開始遊戲') + '</button></div></div></div>';
    return h;
  }
  function seatSheet(i) {
    var r = S.sub, p = r._seats[i]; if (!p || p.me) return;
    var opts = DATA.chars.map(function (c) { return { kind: 'char', id: c.id, name: c.name, avatar: c.avatar, persona: c.persona }; }).concat(GUESTS.map(function (g, k) { return { kind: 'guest', id: 'guest_' + k, name: g[0], persona: g[2] }; }));
    var html = '<h3>換一位</h3><p class="sub">' + (DATA.chars.length ? '你的角色和來賓' : '來賓（建立角色後，你的角色也能入座）') + '</p><div class="cp-pick">' +
      opts.map(function (o, k) { var taken = r._seats.some(function (q, j) { return j !== i && q.id === o.id; }); return '<button type="button" data-a="pick" data-v="' + k + '"' + (taken ? ' disabled' : '') + (o.id === p.id ? ' aria-pressed="true"' : '') + '>' + avatar(o) + '<small>' + esc(o.name) + '</small></button>'; }).join('') + '</div>' +
      '<div class="cp-row"><b>難度</b></div><div class="cp-chips">' + AI.DIFFS.map(function (d, k) { return '<button type="button" class="cp-chip" data-a="diff" data-v="' + k + '" aria-pressed="' + ((p.diff == null ? r.diff : p.diff) === k) + '">' + d.zh + '</button>'; }).join('') + '</div>' +
      '<div class="cp-row"><b>個性</b><small>' + esc((AI.PERSONAS[p.persona] || {}).strat || '') + '</small></div><div class="cp-chips wrap">' + AI.ORDER.map(function (id) { return '<button type="button" class="cp-chip" data-a="per" data-v="' + id + '" aria-pressed="' + (p.persona === id) + '">' + AI.PERSONAS[id].zh + '</button>'; }).join('') + '</div>' +
      '<div class="cp-sacts"><button type="button" class="cp-btn pri" data-a="x">好了</button></div>';
    openSheet(html, function (a, b) {
      var v = b.getAttribute('data-v');
      if (a === 'pick') { var o = opts[+v], base = o.kind === 'char' ? DATA.chars.filter(function (c) { return c.id === o.id; })[0] : guest(+o.id.split('_')[1]); r._seats[i] = Object.assign({}, base, { diff: p.diff }); }
      else if (a === 'diff') r._seats[i].diff = +v;
      else if (a === 'per') r._seats[i].persona = v;
      else if (a === 'x') { closeSheet(); }
      r.seats = r._seats.filter(function (q) { return !q.me; }).map(function (q) { return { kind: q.kind, id: q.id, persona: q.persona, diff: q.diff }; });
      ROOM.seats = r.seats; saveRoom();
      if (a !== 'x') { closeSheet(); draw(); setTimeout(function () { seatSheet(i); }, 280); } else draw();
    });
  }

  // ───────── 規則與卡牌 ─────────
  function rulesHtml() {
    var kinds = E.KINDS, calcN = S.calcN || 4, st = E.setup({}, calcN);
    return '<div class="cp-scroll">' + topbar('規則與卡牌', 'C05 失控貓咪') + '<div class="cp-rules">' +
      '<section class="cp-card"><h3>目標</h3><p>輪流抽牌，避開失控貓咪。抽到失控貓咪又沒有救命罐罐，就直接淘汰。最後存活的人獲勝，成為「今日喵皇」。</p></section>' +
      '<section class="cp-card"><h3>開局配置計算器</h3><div class="cp-chips">' + [2, 3, 4, 5, 6].map(function (n) { return '<button type="button" class="cp-chip" data-a="calc" data-v="' + n + '" aria-pressed="' + (n === calcN) + '">' + n + ' 人</button>'; }).join('') + '</div>' +
      '<div class="cp-calc"><span><b>' + st.panic + '</b>失控貓咪放入</span><span><b>' + st.hand + '</b>每人起始手牌</span><span><b>' + st.calmBack + '</b>剩餘罐罐放回</span><span><b>' + st.pile + '</b>初始抽牌堆</span></div>' +
      '<p>每人拿 1 張救命罐罐＋7 張普通牌。失控貓咪放「人數 − 1」張，用不到的移出本局；其餘卡牌全部洗進抽牌堆。</p></section>' +
      '<section class="cp-card"><h3>回合流程</h3><ol class="cp-flow"><li>回合開始</li><li>自由使用功能牌、貓咪組合（幾張都可以）</li><li>從牌堆頂抽一張</li><li><b>普通卡牌</b>：收進手牌，回合結束</li><li><b>失控貓咪</b>：進入緊急安撫——有罐罐就解除危機，沒有就淘汰</li><li>換下一位，或判定勝利</li></ol></section>' +
      '<section class="cp-card"><h3>才不要喵！反制</h3><p>任何功能牌或貓咪組合打出後，都有幾秒鐘的反應時間。手上有「才不要喵！」的人都可以出，不用等到自己的回合；也可以反制別人的反制。反制張數是奇數就取消，偶數就照常生效。救命罐罐不能被反制。</p></section>' +
      '<section class="cp-card"><h3>秘密埋牌</h3><p>用救命罐罐安撫後，會跳出只有你看得到的埋牌介面：拖曳選位置、指定第幾張、放最上面、放最下面或隨機。其他人只知道你埋了牌，不知道埋在哪。</p></section>' +
      '<section class="cp-card"><h3>貓咪組合技</h3><ul class="cp-list"><li>單張貓咪：沒有效果</li><li>兩張相同：隨機抽走指定玩家一張手牌</li><li>三張相同：指定玩家與牌名，對方有就要交出一張</li><li>五種不同：從棄牌堆取回一張（失控貓咪除外）</li></ul></section>' +
      '<section class="cp-card"><h3>看得到什麼</h3><p>你只看得到自己的手牌。其他人只顯示頭像、剩餘張數與狀態。預言、透視的結果和埋牌位置只給使用的人看；棄牌堆、牌堆張數和失控機率是公開的。</p></section>' +
      '<section class="cp-card"><h3>全部卡牌</h3><p class="sub">點一下看大圖與效果</p><div class="cp-gal">' + kinds.map(function (k) {
        return '<button type="button" class="cp-galc" data-a="detail" data-v="' + k + '">' + card({ id: 'g_' + k, k: k }, { size: 's' }) + '<small>' + esc(ZH[k]) + '<em>×' + E.COUNT[k] + '</em></small></button>';
      }).join('') + '</div></section>' +
      '<section class="cp-card"><h3>模式</h3><ul class="cp-list">' + MODES.map(function (m) { return '<li><b>' + m[1] + '</b>：' + m[2] + '</li>'; }).join('') + '</ul></section>' +
      '</div></div>';
  }
  function achHtml() {
    return '<div class="cp-scroll">' + topbar('成就與稱號', '目前稱號：' + esc(title())) + '<div class="cp-achs">' + ACH.map(function (a) {
      var got = ST.ach[a[0]];
      return '<div class="cp-ach' + (got ? ' got' : '') + '"><i>' + ic(got ? 'trophy' : 'paw') + '</i><span><b>' + a[1] + '</b><small>' + a[2] + (a[4] && !got ? '（' + a[4]() + '）' : '') + (got ? '・' + fmtDate(got) : '') + '</small></span></div>';
    }).join('') + '</div></div>';
  }
  function recordsHtml() {
    var H = ls('warmth.catpanic.history') || [], rate = ST.games ? Math.round(ST.wins * 100 / ST.games) : 0;
    return '<div class="cp-scroll">' + topbar('戰績', 'C05 失控貓咪') + '<div class="cp-recs">' +
      '<div class="cp-stats"><span><b>' + ST.games + '</b>場次</span><span><b>' + ST.wins + '</b>今日喵皇</span><span><b>' + rate + '%</b>勝率</span><span><b>' + ST.calms + '</b>解除危機</span><span><b>' + ST.nopes + '</b>反制</span><span><b>' + ST.bestStreak + '</b>最高連勝</span></div>' +
      '<h3 class="cp-h3">最近的對局</h3>' + (H.length ? '<div class="cp-hist">' + H.map(function (g, i) {
        return '<button type="button" class="cp-histrow" data-a="hist" data-v="' + i + '"><b class="' + (g.win ? 'w' : '') + '">' + (g.win ? '喵皇' : g.spectate ? '觀戰' : '第 ' + g.place + ' 名') + '</b><span>' + esc(modeName(g.mode)) + '・' + g.n + ' 人・' + g.turns + ' 回合</span><small>' + fmtDate(g.t) + '</small></button>';
      }).join('') + '</div>' : '<p class="cp-empty">還沒有對局紀錄，去研究所抽第一張牌吧。</p>') +
      '</div></div>';
  }
  function histSheet(i) {
    var g = (ls('warmth.catpanic.history') || [])[i]; if (!g) return;
    openSheet('<h3>' + esc(modeName(g.mode)) + '・' + fmtDate(g.t) + '</h3><p class="sub">' + g.n + ' 人・' + g.turns + ' 回合・' + fmtDur(g.dur) + '</p><ol class="cp-rlist">' + (g.order || []).map(function (o) { return '<li>' + esc(o) + '</li>'; }).join('') + '</ol><div class="cp-loglist">' + (g.log || []).map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div><div class="cp-sacts"><button type="button" class="cp-btn" data-a="x">關閉</button></div>', function () { closeSheet(); });
  }
  function detailSheet(k, done) {
    var M = PC.META && PC.META[k] || {};
    return openSheet('<div class="cp-detail"><div class="cp-big">' + card({ id: 'd_' + k, k: k }, { size: 'l', idle: true }) + '</div><h3>' + esc(ZH[k]) + '<small>' + esc(EN[k]) + '</small></h3><p>' + esc(textOf(k)) + '</p>' + (M.quote ? '<p class="cp-q">' + esc(M.quote) + '</p>' : '') + '<p class="sub">標準牌組 ' + E.COUNT[k] + ' 張</p></div><div class="cp-sacts"><button type="button" class="cp-btn" data-a="x">關閉</button></div>', done || closeSheet);
  }

  function inspectCard(c) {
    if (!S.run || !c || S.run.mode === 'target' || sheetLock) return;
    window.WarmthCardHand.inspect(view, S.run, pause, function (done) { return detailSheet(c.k,done); }, closeSheet);
  }

  // ───────── 設定面板 ─────────
  function settingsSheet() {
    var themes = PC.THEMES || [{ id: 'paw', zh: '經典肉球' }];
    var html = '<h3>動畫與外觀</h3><p class="sub">只影響畫面與聲音，不影響規則</p>' +
      '<div class="cp-row"><b>特殊動畫</b></div><div class="cp-chips">' + [['full', '完整'], ['short', '精簡'], ['off', '關閉']].map(function (o) { return '<button type="button" class="cp-chip" data-a="s" data-k="anim" data-v="' + o[0] + '" aria-pressed="' + (SET.anim === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>' +
      '<div class="cp-row"><b>反應時間</b><small>可以出「才不要喵！」的秒數</small></div><div class="cp-chips">' + [2, 3, 4, 5].map(function (n) { return '<button type="button" class="cp-chip" data-a="s" data-k="react" data-v="' + n + '" aria-pressed="' + (SET.react === n) + '">' + n + ' 秒</button>'; }).join('') + '</div>' +
      '<div class="cp-row"><b>卡背主題</b><small>同一副牌堆用同一種卡背</small></div><div class="cp-backs">' + themes.map(function (t) { return '<button type="button" class="cp-backc" data-a="s" data-k="back" data-v="' + t.id + '" aria-pressed="' + (SET.back === t.id) + '"><span>' + PC.back(t.id) + '</span><small>' + esc(t.zh) + '</small></button>'; }).join('') + '</div>' +
      '<div class="cp-tgls">' +
      '<label class="cp-tgl"><span><b>音效</b></span><input type="checkbox" data-s="sfx"' + (SET.sfx ? ' checked' : '') + '><i></i></label>' +
      '<label class="cp-row cp-vol"><b>音量</b><input type="range" min="0" max="1" step="0.05" value="' + SET.vol + '" data-s="vol"></label>' +
      '<label class="cp-tgl"><span><b>角色語音</b><small>抽到失控貓咪、淘汰、獲勝時說話</small></span><input type="checkbox" data-s="voice"' + (SET.voice ? ' checked' : '') + '><i></i></label>' +
      '<label class="cp-tgl"><span><b>震動</b></span><input type="checkbox" data-s="haptics"' + (SET.haptics ? ' checked' : '') + '><i></i></label>' +
      '<label class="cp-tgl"><span><b>顯示失控機率</b><small>牌堆裡失控貓咪的比例（公開資訊）</small></span><input type="checkbox" data-s="danger"' + (SET.danger ? ' checked' : '') + '><i></i></label>' +
      '<label class="cp-tgl"><span><b>手牌自動排序</b></span><input type="checkbox" data-s="sort"' + (SET.sort ? ' checked' : '') + '><i></i></label>' +
      '</div><div class="cp-sacts"><button type="button" class="cp-btn pri" data-a="x">好了</button></div>';
    var el = openSheet(html, function (a, b) {
      if (a === 'x') { closeSheet(); return; }
      if (a === 's') { var k = b.getAttribute('data-k'), v = b.getAttribute('data-v'); SET[k] = isNaN(+v) ? v : +v; saveSet(); $$('[data-k="' + k + '"]', el).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); if (S.run) renderAll(); }
    });
    $$('[data-s]', el).forEach(function (inp) {
      inp.addEventListener('change', function () { var k = inp.getAttribute('data-s'); SET[k] = inp.type === 'checkbox' ? inp.checked : +inp.value; saveSet(); if (k === 'sfx' && SET.sfx) sfx('tap'); if (S.run) renderAll(); });
    });
  }
  var sheetCb = null, sheetLock = false;
  function openSheet(html, cb, o) {
    o = o || {};
    sheetLock = !!o.lock;
    sheetWrap.innerHTML = '<div class="cp-scrim"' + (o.lock ? '' : ' data-a="__close"') + '></div><div class="cp-sheet' + (o.cls ? ' ' + o.cls : '') + '" role="dialog" aria-modal="true">' + html + '</div>';
    sheetWrap.hidden = false; sheetCb = cb;
    requestAnimationFrame(function () { sheetWrap.classList.add('on'); });
    return sheetWrap.querySelector('.cp-sheet');
  }
  function closeSheet() {
    if (sheetWrap.hidden) return;
    sheetWrap.classList.remove('on'); sheetCb = null; sheetLock = false;
    clearInterval(sheetTick); sheetTick = 0;
    setTimeout(function () { if (!sheetWrap.classList.contains('on')) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; } }, 260);
  }
  var sheetTick = 0;
  sheetWrap.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    var a = b.getAttribute('data-a');
    if (a === '__close') { var cb0 = sheetCb; closeSheet(); if (cb0) cb0('__close'); return; }
    if (sheetCb) { sfx('tap'); sheetCb(a, b); }
  });

  // ═════════════════════════ 對局 ═════════════════════════
  function startRun(room, resume) {
    endRun();
    var seats = resume ? resume.seats : seatsFor(room), spectate = room.mode === 'watch';
    var run = { room: room, seats: seats, spectate: spectate, human: spectate ? -1 : 0, timers: [], log: resume ? (resume.log || []) : [], sel: [], mode: null, pending: null, t0: Date.now() - (resume ? resume.elapsed || 0 : 0), speed: 1, paused: false, ended: false, chat: [], fxUntil: 0, aiKey: '', humanKey: '', winKey: '', reactT: [], winT: 0, turnT: 0, turnEnd: 0, turnFor: '', my: { catKinds: {} } };
    run.s = resume ? resume.s : E.create({ players: seats.map(function (p) { return { id: p.id, name: p.name }; }), rules: rulesOf(room), seed: (Math.random() * 4294967296) >>> 0 });
    timerTxt = '';
    if (resume && resume.turnFor === 't' + run.s.turnNo && resume.turnEnd > 0) {
      run.turnFor = resume.turnFor; run.turnEnd = resume.turnEnd;
    }
    if (resume && run.s.phase === 'react' && resume.winEnd > 0) {
      run.restoreWindow = true; run.winEnd = resume.winEnd;
    }
    S.run = run; S.screen = 'table'; root.setAttribute('data-screen', 'table');
    closeSheet();
    tableShell(); layoutSeats(); renderAll();
    if (!resume) {
      dealIn(); sfx('shuffle');
      logLine('新的一局：' + modeName(room.mode) + '・' + seats.length + ' 人');
      seats.forEach(function (p, i) { if (i !== run.human) later(function () { speak(i, 'start'); }, 500 + i * 380); });
      ST.modes[room.mode] = (ST.modes[room.mode] || 0) + 1; saveSt();
    } else toast('接著上一局繼續');
    if (resume) schedule(); else later(schedule, 1100);
    if (!visible) pause(true);
    save();
  }
  function whoName(i) { var r = S.run; if (!r || i == null || i < 0 || !r.seats[i]) return ''; return i === r.human ? '你' : r.seats[i].name; }
  function endRun() {
    var r = S.run; if (!r) return;
    save(); endDrag(null, true); root.classList.remove('paused');
    clearAll(r); r.ended = true;
    try { FX.cancel(); } catch (e) { /* 略過 */ }
    try { SFX.stop(); } catch (e) { /* 略過 */ }
    stopSay();
    S.run = null;
  }
  function clearAll(r) {
    r.timers.forEach(clearTimeout); r.timers = [];
    r.reactT.forEach(clearTimeout); r.reactT = []; clearTimeout(r.winT); r.winT = 0;
    clearInterval(r.turnT); r.turnT = 0;
    r.aiKey = ''; r.humanKey = ''; r.winKey = '';
  }
  function later(fn, ms) { var r = S.run; if (!r) return 0; var t = setTimeout(function () { var i = r.timers.indexOf(t); if (i >= 0) r.timers.splice(i, 1); if (S.run === r && !r.ended) fn(); }, ms); r.timers.push(t); return t; }
  // 所有玩家倒數共用局內時間。切離畫面的時間不算進回合、反應窗或私人選牌。
  function elapsed(r) { return Math.max(0, (r.pausedAt || Date.now()) - r.t0); }
  function save() {
    var r = S.run; if (!r || r.spectate || r.ended) return;
    if (r.s.winner >= 0) { ls('warmth.catpanic.live', null); return; }
    var saved = ls('warmth.catpanic.live', { s: r.s, seats: r.seats, room: r.room, log: r.log.slice(-160),
      elapsed: elapsed(r), turnFor: r.turnFor, turnEnd: r.turnEnd, winEnd: r.winEnd, at: Date.now() });
    if (!saved && !r.saveError) toast('無法儲存進度，請確認裝置有可用空間', 4000);
    r.saveError = !saved;
  }

  // ───────── 牌桌骨架與繪製 ─────────
  function tableShell() {
    var r = S.run;
    view.innerHTML = '<div class="cp-table' + (r.spectate ? ' spec' : '') + '">' +
      '<header class="cp-top tb"><button type="button" class="cp-ib" data-a="leave" aria-label="離開">' + ic('back') + '</button><div class="cp-tt"><b>失控貓咪</b><small>' + esc(modeName(r.room.mode)) + '・' + r.seats.length + ' 人</small></div>' +
      (r.spectate ? '<button type="button" class="cp-ib txt" data-a="speed">1×</button>' : '<button type="button" class="cp-ib txt cp-spread" data-a="spread" aria-controls="cphand">攤開</button>') +
      '<button type="button" class="cp-ib" data-a="log" aria-label="出牌紀錄與聊天">' + ic('log') + '</button><button type="button" class="cp-ib" data-a="settings" aria-label="設定">' + ic('gear') + '</button></header>' +
      '<div class="cp-arena"><div class="cp-rug" aria-hidden="true"><i class="cp-dir"></i></div><div id="cpseats" class="cp-seats"></div><div id="cpcenter" class="cp-center"></div></div>' +
      '<div id="cpstatus" class="cp-status" aria-live="polite"></div>' +
      '<div id="cpacts" class="cp-acts"></div>' +
      '<div id="cphand" class="cp-hand"></div>' +
      '<div id="cpemo" class="cp-emo" hidden></div>' +
      '<div id="cpfx" class="cp-fx" aria-hidden="true"></div>' +
      '</div>';
  }
  function seatOrder() { var r = S.run, n = r.seats.length, base = r.human >= 0 ? r.human : 0, out = []; for (var k = 1; k < n; k++) out.push((base + k) % n); if (r.human < 0) out.unshift(base); return out; }
  function layoutSeats() {
    var r = S.run, box = $('#cpseats'); if (!box) return;
    var order = seatOrder(), m = order.length, wide = root.clientWidth >= 700, tall = box.clientHeight > box.clientWidth * 1.25;
    var a0 = wide ? 190 : 196, a1 = wide ? 350 : 344;
    box.innerHTML = order.map(function (i, k) {
      var ang = m === 1 ? 270 : a0 + (a1 - a0) * k / (m - 1);
      var rad = ang * Math.PI / 180, x = clamp(50 + 43 * Math.cos(rad), wide ? 8 : 12, wide ? 92 : 88), y = tall ? 94 + 80 * Math.sin(rad) : 86 + 72 * Math.sin(rad);
      var p = r.seats[i];
      return '<div class="cp-seat' + (x < 30 ? ' l' : x > 70 ? ' r' : '') + '" data-seat="' + i + '" style="left:' + x.toFixed(2) + '%;top:' + y.toFixed(2) + '%">' +
        '<button type="button" class="cp-seatb" data-a="seattap" data-v="' + i + '">' + avatar(p) + '<i class="cp-ring"></i><span class="cp-cnt"></span><span class="cp-boxed" aria-hidden="true"></span></button>' +
        '<span class="cp-nm">' + esc(p.name) + '</span><span class="cp-tags"></span><span class="cp-bub" hidden></span></div>';
    }).join('');
  }
  function renderAll() { if (!S.run) return; root.setAttribute('data-dir', String(S.run.s.dir)); renderSeats(); renderCenter(); renderStatus(); renderActs(); renderHand(); }
  function renderSeats() {
    var r = S.run, s = r.s, act = E.actor(s);
    $$('.cp-seat', $('#cpseats')).forEach(function (el) {
      var i = +el.getAttribute('data-seat'), p = s.players[i];
      el.classList.toggle('turn', s.turn === i && s.winner < 0);
      el.classList.toggle('acting', act === i && s.phase !== 'play' && s.phase !== 'over');
      el.classList.toggle('out', !p.alive);
      el.classList.toggle('win', s.winner === i);
      el.classList.toggle('target', r.mode === 'target' && validTarget(i));
      el.classList.toggle('think', r.thinking === i);
      $('.cp-cnt', el).textContent = p.alive ? p.hand.length : '';
      var tags = [];
      if (s.turn === i && s.turns > 1 && s.winner < 0) tags.push('<em class="t2">×' + s.turns + '</em>');
      if (s.rules.lives) for (var k = 0; k < p.lives; k++) tags.push('<em class="life">♥</em>');
      if (s.calmUsed[i]) tags.push('<em class="can" title="用過的罐罐">罐' + s.calmUsed[i] + '</em>');
      $('.cp-tags', el).innerHTML = tags.join('');
    });
  }
  function myView() { var r = S.run; return E.view(r.s, r.human); }
  function renderCenter() {
    var r = S.run, s = r.s, v = myView(), el = $('#cpcenter'); if (!el) return;
    var top = s.discard[s.discard.length - 1];
    var danger = v.drawCount ? Math.round(100 * v.panics / v.drawCount) : 0;
    var knowTop = v.know[0] && v.know[0].k === 'panic';
    var hot = danger >= 30 || knowTop;
    var h = '<div class="cp-piles">' +
      '<button type="button" class="cp-deck' + (hot ? ' hot' : '') + '" data-a="draw" aria-label="抽一張（牌堆 ' + v.drawCount + ' 張）">' + PC.box({ count: v.drawCount, hot: hot }) + '</button>' +
      '<div class="cp-pile">' + (top ? card(top, { size: 's' }) : '<span class="cp-slot">棄牌堆</span>') + (s.discard.length > 1 ? '<span class="cp-pilen">' + s.discard.length + '</span>' : '') + '</div>' +
      '</div>';
    // 你知道的牌堆頂（預言、命運肉球、自己埋的牌）：小圖示列，收在失控機率卡片裡
    var knowH = '';
    if (r.human >= 0 && v.know.length) {
      knowH = '<span class="cp-know"><small>牌堆頂</small>' + v.know.slice(0, 5).map(function (x, i) {
        var M = x && PC.META && PC.META[x.k] || {};
        return '<span class="cp-kn' + (x && x.k === 'panic' ? ' bad' : x ? '' : ' unk') + '" title="' + (i + 1) + '．' + (x ? esc(ZH[x.k]) : '不知道') + '"' + (M.color ? ' style="--kc:' + M.color + '"' : '') + '><em>' + (i + 1) + '</em>' + (x ? (PC.icon(x.k) || esc(ZH[x.k].charAt(0))) : '？') + '</span>';
      }).join('') + '</span>';
    }
    if (SET.danger) h += '<div class="cp-meter' + (hot ? ' hot' : '') + '" style="--d:' + Math.min(100, danger) + '%"><span>失控機率</span><b>' + danger + '%</b><i></i>' + (knowH || '<small>' + v.panics + ' 隻在牌堆裡</small>') + '</div>';
    else if (knowH) h += '<div class="cp-meter solo">' + knowH + '</div>';
    var chipsH = '<span class="cp-chipi">' + (s.dir > 0 ? '順時針 ↻' : '逆時針 ↺') + '</span>';
    if (s.turns > 1 && s.winner < 0) chipsH += '<span class="cp-chipi warn">' + esc(whoName(s.turn)) + '要連續 ' + s.turns + ' 回合</span>';
    if (s.lastFn) chipsH += '<span class="cp-chipi">分身可複製：' + esc(ZH[s.lastFn]) + '</span>';
    h += '<div class="cp-cchips">' + chipsH + '</div>';
    if (s.phase === 'react' && s.react) {
      var R = s.react, pk = R.combo ? comboWord(R) : ZH[R.kind] + (R.eff.copy ? '（複製' + ZH[R.eff.copy] + '）' : '');
      var tg = R.eff.target != null ? ' → ' + esc(whoName(R.eff.target)) : (R.kind === 'zoom' ? ' → ' + esc(whoName(E.nextAlive(s, R.by))) : '');
      var cancelled = R.chain.length % 2 === 1;
      h += '<div class="cp-pending' + (cancelled ? ' x' : '') + '"><b>' + esc(whoName(R.by)) + '：' + esc(pk) + tg + '</b>' +
        (R.chain.length ? '<span>' + R.chain.map(function (c) { return esc(whoName(c.by)) + '：才不要喵！'; }).join(' → ') + '</span>' : '') +
        '<i class="cp-wbar" style="--ms:' + Math.max(400, r.winEnd - elapsed(r)) + 'ms"></i></div>';
    }
    el.innerHTML = h;
  }
  function comboWord(R) { var e = R.eff; return e.k === 'pair' ? '兩張' + ZH[e.cat] + '（偷一張）' : e.k === 'triple' ? '三張' + ZH[e.cat] + '（要「' + ZH[e.name] + '」）' : '五貓集合（翻棄牌堆）'; }
  var timerTxt = '';
  function renderStatus() {
    var r = S.run, s = r.s, el = $('#cpstatus'); if (!el) return;
    var me = r.human, act = E.actor(s), t = '';
    if (s.winner >= 0) t = whoName(s.winner) + ' 成為今日喵皇！';
    else if (r.mode === 'target') t = r.pending && r.pending.need === 'favor' ? '選一位要向 TA 索取的人' : '選擇要指定的玩家';
    else if (s.phase === 'react') t = s.react.chain.length % 2 ? '已被反制・等待反應…' : '等待反應…';
    else if (s.phase === 'panic') t = act === me ? '失控警報！' : whoName(act) + ' 抽到了失控貓咪！';
    else if (s.phase === 'bury') t = act === me ? '秘密埋牌中' : whoName(act) + ' 正在秘密埋牌…';
    else if (s.phase === 'give') t = act === me ? whoName(s.give.to) + ' 向你索取一張牌' : whoName(act) + ' 正在挑一張牌給 ' + whoName(s.give.to);
    else if (s.phase === 'fate') t = act === me ? '重新排列命運' : whoName(act) + ' 正在重新排列命運…';
    else if (s.phase === 'dig') t = act === me ? '從棄牌堆挑一張' : whoName(act) + ' 正在翻棄牌堆…';
    else if (s.turn === me) t = s.turns > 1 ? '輪到你了・還要連續 ' + s.turns + ' 回合' : '輪到你了・可以先出牌，最後抽一張';
    else t = whoName(s.turn) + (s.turns > 1 ? '（×' + s.turns + '）' : '') + ' 思考中…';
    el.innerHTML = '<span>' + esc(t) + '</span>' + (timerTxt && s.turn === me && s.phase === 'play' ? '<b>' + timerTxt + '</b>' : '');
  }
  function selInfo() {
    var r = S.run, cards = selectedCards(r);
    if (!cards.length) return null;
    var ks = cards.map(function (c) { return c.k; });
    if (cards.length === 1 && E.ACTIVE[ks[0]]) return { t: 'play', card: cards[0] };
    var allCats = ks.every(function (k) { return CATS.indexOf(k) >= 0; });
    if (!allCats) return { t: 'none', card: cards[0] };
    var same = ks.every(function (k) { return k === ks[0]; });
    if (same && cards.length === 2) return { t: 'pair', ids: r.sel.slice() };
    if (same && cards.length === 3) return { t: 'triple', ids: r.sel.slice() };
    var uniq = ks.filter(function (k, i) { return ks.indexOf(k) === i; });
    if (cards.length === 5 && uniq.length === 5) return { t: 'five', ids: r.sel.slice() };
    return { t:'cats', n:cards.length, same:same, different:uniq.length, card:cards[0] };
  }
  function selectedCards(r) {
    var h = r.s.players[r.human].hand;
    return r.sel.map(function (id) { return h.find(function (c) { return c.id === id; }); }).filter(Boolean);
  }
  function catChoice(r, info, mine) {
    var s = r.s, card = selectedCards(r)[0], hand = s.players[r.human].hand;
    var title = r.sel.length > 1 ? '已選 ' + r.sel.length + ' 張' : ZH[card.k], tip, action, cta;
    var canTarget = s.players.some(function (p,i) { return i !== r.human && p.alive && p.hand.length; });
    if (!mine) tip = '等候你的回合';
    else if (info.t === 'play') {
      var k = card.k === 'clone' ? s.lastFn : card.k;
      if (!k) tip = '尚無可複製的效果';
      else if (k === 'favor' && !canTarget) tip = '對手都沒有手牌';
      else {
        action = 'playsel'; cta = E.NEEDS_TARGET[k] ? '選對手' : '打出';
        tip = card.k === 'clone' ? '複製' + ZH[k] : '點此看效果';
      }
    } else if (info.t === 'pair' || info.t === 'triple' || info.t === 'five') {
      title = {pair:'同貓一對',triple:'三貓組合',five:'五貓集合'}[info.t];
      if (info.t !== 'five' && !canTarget) tip = '對手都沒有手牌';
      else {
        action = 'combo'; cta = info.t === 'five' ? '翻牌' : '選對手';
        tip = {pair:'隨機拿一張',triple:'指定一種牌',five:'從棄牌堆取回一張'}[info.t];
      }
    } else if (info.t === 'cats') {
      if (r.sel.length === 1 && hand.some(function (c) { return c.k === card.k && c.id !== card.id; })) {
        tip = '手上有同款貓咪'; action = 'matchpair'; cta = '湊一對';
      } else if (info.different === info.n && info.n > 1) tip = '再選 ' + (5 - info.n) + ' 種不同的貓';
      else tip = info.n === 1 ? '湊兩張相同或五種貓' : '點掉重複的貓咪';
    } else tip = card.k === 'calm' ? '抽到失控貓咪時使用' : card.k === 'nope' ? '反制時使用' : '暫時不能使用';
    return {title:title,tip:tip,action:action,cta:cta};
  }
  function renderActs() {
    var r = S.run, s = r.s, me = r.human, el = $('#cpacts'); if (!el) return;
    if (me < 0) { el.innerHTML = '<span class="cp-watchl">觀戰中・' + (s.winner >= 0 ? '對局結束' : '第 ' + s.turnNo + ' 回合') + '</span>'; return; }
    var h = '', myTurn = s.turn === me && s.phase === 'play' && s.winner < 0 && s.players[me].alive;
    var canNope = s.phase === 'react' && E.reactors(s).indexOf(me) >= 0;
    var info = selInfo();
    if (info && !r.mode && s.phase === 'play' && s.players[me].alive) {
      window.WarmthCardHand.selection(el, catChoice(r,info,myTurn));
      return;
    }
    if (canNope) {
      var R = s.react, undo = R.chain.length % 2 === 1 && (R.chain.length ? R.chain[R.chain.length - 1].by : R.by) !== me;
      h += '<button type="button" class="cp-nopebtn" data-a="nope" style="--ms:' + Math.max(400, r.winEnd - elapsed(r)) + 'ms"><b>才不要喵！</b><small>' + (undo ? '反制回去' : '反制這張') + '</small><i></i></button>';
    }
    if (r.mode === 'target') h += '<button type="button" class="cp-btn sm" data-a="cancel">取消</button>';
    else if (myTurn) {
      h += '<button type="button" class="cp-btn pri draw" data-a="draw">' + ic('cards') + '抽一張</button>';
    } else if (!canNope && s.players[me] && !s.players[me].alive) h += '<span class="cp-tip">你已經在紙箱裡休息了・觀戰中</span>';
    h += '<span class="cp-sp"></span><button type="button" class="cp-ib sm" data-a="sorttog" aria-label="排序">' + ic('sort') + '</button><button type="button" class="cp-ib sm" data-a="emo" aria-label="表情">' + ic('chat') + '</button>';
    el.innerHTML = h;
  }
  var KORD = { calm: 0, nope: 1, zoom: 2, target: 3, dayoff: 4, reverse: 5, bottom: 6, vision: 7, fate: 8, shuffle: 9, favor: 10, xray: 11, clone: 12, orange: 13, black: 14, snow: 15, calico: 16, gray: 17 };
  function sorted(hand) { if (!SET.sort) return hand.slice(); return hand.slice().sort(function (a, b) { return (KORD[a.k] || 0) - (KORD[b.k] || 0); }); }
  function canUse(c) {
    var r = S.run, s = r.s, me = r.human;
    if (s.phase === 'react') return c.k === 'nope' && E.reactors(s).indexOf(me) >= 0;
    if (s.phase !== 'play' || s.turn !== me) return false;
    if (E.ACTIVE[c.k]) {
      var k = c.k === 'clone' ? s.lastFn : c.k;
      return !!k && (k !== 'favor' || s.players.some(function (p,i) { return i !== me && p.alive && p.hand.length; }));
    }
    if (CATS.indexOf(c.k) >= 0) { var h = s.players[me].hand, n = h.filter(function (x) { return x.k === c.k; }).length; if (n >= 2) return true; var m = {}; h.forEach(function (x) { if (CATS.indexOf(x.k) >= 0) m[x.k] = 1; }); return Object.keys(m).length >= 5; }
    return false;
  }
  function renderHand() {
    var r = S.run, el = $('#cphand'); if (!el) return;
    if (r.human < 0) { el.innerHTML = ''; return; }
    var s = r.s, h = sorted(s.players[r.human].hand);
    r.sel = r.sel.filter(function (id) { return h.some(function (c) { return c.id === id; }); });
    el.classList.toggle('out', !s.players[r.human].alive);
    var html = h.map(function (c) {
      var sel = r.sel.indexOf(c.id) >= 0, can = canUse(c);
      return '<div class="hc' + (sel ? ' sel' : '') + (can ? ' can' : '') + (r.fresh && r.fresh[c.id] ? ' new' : '') + '" data-id="' + c.id + '">' + card(c, { size: 's', sel: sel, can: can }) + '</div>';
    }).join('');
    r.fresh = null;
    window.WarmthCardHand.render(el, $('[data-a=spread]'), html, {
      spread: SET.spread, reveal: r.sel[r.sel.length-1], layout: layoutHand,
      label: function (c) { return ZH[c.firstElementChild.dataset.k] + (c.classList.contains('can') ? '，可以使用' : ''); }
    });
  }
  function layoutHand() {
    var el = $('#cphand'); if (!el || el.classList.contains('spread')) return;
    var cards = $$('.hc', el), n = cards.length; if (!n) return;
    var W0 = el.clientWidth || 360, cw = cards[0].offsetWidth || 62;
    var step = n > 1 ? Math.min(cw * (W0 >= 700 ? 0.88 : 0.72), (W0 - cw - 28) / (n - 1)) : 0;
    var total = cw + step * (n - 1), x0 = (W0 - total) / 2;
    cards.forEach(function (c, i) {
      var mid = (n - 1) / 2, off = i - mid, rot = n > 1 ? off * Math.min(2.4, 18 / n) : 0, y = Math.abs(off) * Math.abs(off) * Math.min(1.2, 12 / (n * n / 4 + 1));
      c.style.left = (x0 + step * i).toFixed(1) + 'px';
      c.style.setProperty('--rot', rot.toFixed(2) + 'deg'); c.style.setProperty('--y', y.toFixed(1) + 'px'); c.style.zIndex = String(i + 1);
    });
  }

  // ───────── 回合排程 ─────────
  function seatOpts(i) { var p = S.run.seats[i]; return { persona: p.persona || 'gentle', diff: p.diff == null ? 2 : p.diff }; }
  function isAI(i) { return i !== S.run.human; }
  function schedule() {
    var r = S.run; if (!r || r.ended) return;
    var s = r.s;
    if (s.winner >= 0) { if (!r.finKey) { r.finKey = 1; later(finish, Math.max(0, r.fxUntil - Date.now()) + 200); } return; }
    if (r.paused) return;
    if (s.phase === 'react') { openWindow(); return; }
    var who = E.actor(s), key = s.phase + ':' + s.turnNo + ':' + who + ':' + s.players[who].hand.length + ':' + s.discard.length;
    var wait = Math.max(0, r.fxUntil - Date.now());
    if (isAI(who)) {
      clearInterval(r.turnT); r.turnT = 0; timerTxt = '';
      if (r.aiKey === key) return;
      r.aiKey = key; r.thinking = who; renderSeats(); renderStatus();
      var think = AI.think(seatOpts(who));
      if (s.phase !== 'play') think = Math.min(think, 900);
      later(function () {
        if (r.aiKey !== key) return;
        r.thinking = -1;
        var v = E.view(r.s, who), L = E.legal(r.s, who), a = null;
        try { a = AI.decide(v, seatOpts(who), L); } catch (e) { a = null; }
        var res = a ? act(who, a) : null;
        if (!res || !res.ok) act(-1, { t: 'timeout' });
      }, (wait + think) / r.speed);
      return;
    }
    // 輪到你
    if (r.humanKey === key) return;
    r.humanKey = key;
    if (s.phase === 'play') { startTurnTimer(); renderAll(); return; }
    later(function () { if (r.humanKey === key) humanPrompt(s.phase); }, wait);
  }
  function startTurnTimer() {
    var r = S.run, s = r.s, key = 't' + s.turnNo;
    clearInterval(r.turnT); r.turnT = 0; timerTxt = '';
    if (!r.room.timer) { renderStatus(); return; }
    if (r.turnFor !== key || !r.turnEnd) { r.turnEnd = elapsed(r) + r.room.timer * 1000; r.turnFor = key; }
    var tick = function () {
      var left = Math.ceil((r.turnEnd - elapsed(r)) / 1000);
      if (S.run !== r || r.paused) { clearInterval(r.turnT); return; }
      if (r.s.phase !== 'play' || r.s.turn !== r.human) { clearInterval(r.turnT); r.turnT = 0; return; }
      timerTxt = left + ' 秒'; renderStatus();
      if (left <= 5 && left > 0) sfx('tick');
      if (left <= 0) { clearInterval(r.turnT); r.turnT = 0; timerTxt = ''; r.mode = null; r.pending = null; toast('時間到，自動抽一張'); act(-1, { t: 'timeout' }); }
    };
    r.turnT = setInterval(tick, 1000); tick();
  }
  /** 反應窗：誰都可以出才不要喵；時間到送 resolve */
  function openWindow() {
    var r = S.run, s = r.s, R = s.react;
    var key = 'w' + s.turnNo + ':' + R.ids.join(',') + ':' + R.chain.length;
    if (r.winKey === key) return;
    r.winKey = key;
    r.reactT.forEach(clearTimeout); r.reactT = []; clearTimeout(r.winT);
    var reactors = E.reactors(s), canMe = r.human >= 0 && reactors.indexOf(r.human) >= 0;
    var ms = (canMe ? SET.react * 1000 : 1200) / (canMe ? 1 : r.speed);
    if (r.restoreWindow) {
      ms = Math.max(1, r.winEnd - elapsed(r));
      r.restoreWindow = false;
    } else {
      r.winEnd = elapsed(r) + ms;
      if (r.turnEnd && s.turn === r.human) r.turnEnd += ms;   // 等反應的時間不算你的回合時間
    }
    reactors.forEach(function (i) {
      if (!isAI(i)) return;
      var plan = AI.nopePlan(E.view(s, i), seatOpts(i));
      if (!plan.will) return;
      r.reactT.push(setTimeout(function () {
        if (S.run !== r || r.paused || r.winKey !== key || E.reactors(r.s).indexOf(i) < 0) return;
        act(i, { t: 'nope' });
      }, Math.min(plan.delay / r.speed, Math.max(0, ms - 160))));
    });
    r.winT = setTimeout(function () { if (S.run !== r || r.paused || r.winKey !== key) return; act(-1, { t: 'resolve' }); }, ms);
    renderCenter(); renderActs(); renderStatus(); renderHand();
    if (canMe) buzz(12);
  }
  /** 你要回應的私人階段：緊急安撫、埋牌、交牌、命運肉球、翻棄牌堆 */
  function humanPrompt(phase) {
    var r = S.run, s = r.s, me = r.human, v = myView();
    var hand = s.players[me].hand;
    function timed(sec, el) {
      var end = elapsed(r) + sec * 1000, bar = $('.cp-sbar', el);
      if (bar) bar.style.setProperty('--ms', sec * 1000 + 'ms');
      clearInterval(sheetTick);
      sheetTick = setInterval(function () {
        if (S.run !== r || r.paused) return;
        if (elapsed(r) >= end) { clearInterval(sheetTick); sheetTick = 0; closeSheet(); act(-1, { t: 'timeout' }); }
      }, 250);
    }
    if (phase === 'panic') {
      var has = hand.some(function (c) { return c.k === 'calm'; }), lives = s.players[me].lives;
      var el = openSheet('<div class="cp-sos"><div class="cp-sosc">' + card({ id: 'sos', k: 'panic' }, { size: 'm', idle: true }) + '</div><h3>失控警報！</h3><p>' + (has ? '快用救命罐罐安撫牠！' : lives ? '沒有罐罐了……九命發動，可以免淘汰一次。' : '沒有救命罐罐了……') + '</p>' +
        (has ? '<button type="button" class="cp-btn pri big" data-a="calm">使用救命罐罐</button>' : '<button type="button" class="cp-btn big" data-a="accept">' + (lives ? '用掉一條命' : '接受命運') + '</button>') + '<i class="cp-sbar"></i></div>', function (a) {
        if (a === 'calm') { closeSheet(); act(me, { t: 'calm' }); }
        else if (a === 'accept') { closeSheet(); act(me, { t: 'accept' }); }
      }, { lock: true, cls: 'sos' });
      timed(has ? 10 : 5, el);
      return;
    }
    if (phase === 'bury') { burySheet(); return; }
    if (phase === 'give') {
      var to = s.give.to, pick = null;
      var el2 = openSheet('<h3>' + esc(whoName(to)) + ' 向你索取一張牌</h3><p class="sub">由你決定交出哪一張</p><div class="cp-grid">' + sorted(hand).map(function (c) { return '<button type="button" class="cp-gc" data-a="g" data-v="' + c.id + '">' + card(c, { size: 's' }) + '</button>'; }).join('') + '</div><div class="cp-sacts"><button type="button" class="cp-btn pri" data-a="ok" disabled>交出這張</button></div><i class="cp-sbar"></i>', function (a, b) {
        if (a === 'g') { pick = b.getAttribute('data-v'); $$('.cp-gc', el2).forEach(function (x) { x.classList.toggle('on', x === b); }); $('[data-a="ok"]', el2).disabled = false; }
        else if (a === 'ok' && pick) { closeSheet(); act(me, { t: 'give', id: pick }); }
      }, { lock: true });
      timed(20, el2);
      return;
    }
    if (phase === 'fate') { fateSheet(v); return; }
    if (phase === 'dig') {
      var pool = v.dig.pool || [], dp = null;
      var el3 = openSheet('<h3>五貓集合</h3><p class="sub">從棄牌堆挑一張收進手牌</p><div class="cp-grid">' + pool.map(function (c) { return '<button type="button" class="cp-gc" data-a="g" data-v="' + c.id + '">' + card(c, { size: 's' }) + '</button>'; }).join('') + '</div><div class="cp-sacts"><button type="button" class="cp-btn pri" data-a="ok" disabled>拿這張</button></div><i class="cp-sbar"></i>', function (a, b) {
        if (a === 'g') { dp = b.getAttribute('data-v'); $$('.cp-gc', el3).forEach(function (x) { x.classList.toggle('on', x === b); }); $('[data-a="ok"]', el3).disabled = false; }
        else if (a === 'ok' && dp) { closeSheet(); act(me, { t: 'dig', id: dp }); }
      }, { lock: true });
      timed(25, el3);
    }
  }
  function burySheet() {
    var r = S.run, s = r.s, me = r.human, n = s.draw.length, max = n + 1, rem = Math.max(0, s.turns - 1);
    var pos = 1;
    var html = '<div class="cp-bury"><h3>秘密埋牌<small>只有你看得到</small></h3><p class="sub">在左邊的牌堆上拖曳，或直接指定位置。牌堆現在 ' + n + ' 張，放進去後 ' + max + ' 張。' + (rem ? '<br><b>注意：你還有 ' + rem + ' 個回合要抽牌。</b>' : '') + '</p>' +
      '<div class="cp-bwrap"><div class="cp-bstack"><span class="top">最上面</span><i class="cp-bmark"></i><span class="bot">最底下</span></div>' +
      '<div class="cp-bctl"><div class="cp-bnum">第 <b data-o="pos">1</b> 張</div><input type="range" class="cp-brange" min="1" max="' + max + '" value="1" data-in="pos" aria-label="埋牌位置">' +
      '<div class="cp-step"><button type="button" data-a="m">' + ic('minus') + '</button><span data-o="pos2">1／' + max + '</span><button type="button" data-a="p">' + ic('plus') + '</button></div></div></div>' +
      '<div class="cp-chips wrap"><button type="button" class="cp-chip" data-a="q" data-v="1">放最上面</button><button type="button" class="cp-chip" data-a="q" data-v="2">第 2 張</button><button type="button" class="cp-chip" data-a="q" data-v="3">第 3 張</button><button type="button" class="cp-chip" data-a="q" data-v="' + max + '">放最底下</button><button type="button" class="cp-chip" data-a="rand">隨機埋入</button></div>' +
      '<div class="cp-sacts"><button type="button" class="cp-btn pri" data-a="ok">埋好了</button></div><i class="cp-sbar"></i></div>';
    var el = openSheet(html, function (a, b) {
      if (a === 'm') setPos(pos - 1);
      else if (a === 'p') setPos(pos + 1);
      else if (a === 'q') setPos(+b.getAttribute('data-v'));
      else if (a === 'rand') { closeSheet(); act(me, { t: 'bury', pos: -1 }); toast('隨機埋好了，連你自己都不知道在哪'); }
      else if (a === 'ok') { closeSheet(); act(me, { t: 'bury', pos: pos - 1 }); }
    }, { lock: true, cls: 'bury' });
    var rng = $('[data-in="pos"]', el);
    function setPos(p) {
      var np = clamp(p | 0, 1, max), ch = np !== pos; pos = np; rng.value = pos;
      $('[data-o="pos"]', el).textContent = pos; $('[data-o="pos2"]', el).textContent = pos + '／' + max;
      $('.cp-bmark', el).style.top = (max > 1 ? (pos - 1) / (max - 1) * 100 : 0) + '%';
      if (ch) sfx('tick');
    }
    rng.addEventListener('input', function () { setPos(+rng.value); });
    // 直接在牌堆上拖曳：手指放在哪一層，就埋在哪一層
    var stk = $('.cp-bstack', el), dragging = false;
    function fromY(y) { var b = stk.getBoundingClientRect(); setPos(1 + Math.round(clamp((y - b.top) / b.height, 0, 1) * (max - 1))); }
    stk.addEventListener('pointerdown', function (e) { dragging = true; try { stk.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ } fromY(e.clientY); });
    stk.addEventListener('pointermove', function (e) { if (dragging) fromY(e.clientY); });
    stk.addEventListener('pointerup', function () { dragging = false; });
    stk.addEventListener('pointercancel', function () { dragging = false; });
    setPos(rem ? Math.min(max, rem + 1) : 1);
    var end = elapsed(r) + 25000; clearInterval(sheetTick);
    $('.cp-sbar', el).style.setProperty('--ms', '25000ms');
    sheetTick = setInterval(function () { if (S.run !== r || r.paused) return; if (elapsed(r) >= end) { clearInterval(sheetTick); closeSheet(); act(me, { t: 'bury', pos: pos - 1 }); } }, 250);
  }
  function fateSheet(v) {
    var r = S.run, me = r.human, cards = (v.fate && v.fate.cards) || [], ord = cards.slice(), sel = -1;
    var el = openSheet('<h3>命運肉球<small>只有你看得到</small></h3><p class="sub">點兩張交換位置，左邊是最上面</p><div class="cp-fate" data-o="row"></div><div class="cp-sacts"><button type="button" class="cp-btn pri" data-a="ok">就這樣放回去</button></div><i class="cp-sbar"></i>', function (a, b) {
      if (a === 'f') {
        var i = +b.getAttribute('data-v');
        if (sel < 0) sel = i; else { var t = ord[sel]; ord[sel] = ord[i]; ord[i] = t; sel = -1; sfx('flip'); }
        paint();
      } else if (a === 'ok') { closeSheet(); act(me, { t: 'arrange', order: ord.map(function (c) { return c.id; }) }); }
    }, { lock: true });
    function paint() { $('[data-o="row"]', el).innerHTML = ord.map(function (c, i) { return '<button type="button" class="cp-fc' + (sel === i ? ' on' : '') + '" data-a="f" data-v="' + i + '"><em>' + (i === 0 ? '最上面' : '第 ' + (i + 1) + ' 張') + '</em>' + card({ id: c.id, k: c.k }, { size: 's' }) + '</button>'; }).join(''); }
    paint();
    var end = elapsed(r) + 30000; clearInterval(sheetTick);
    $('.cp-sbar', el).style.setProperty('--ms', '30000ms');
    sheetTick = setInterval(function () { if (S.run !== r || r.paused) return; if (elapsed(r) >= end) { clearInterval(sheetTick); closeSheet(); act(-1, { t: 'timeout' }); } }, 250);
  }

  // ───────── 套用動作 ─────────
  function act(seat, a) {
    var r = S.run; if (!r || r.ended || r.paused) return null;
    var res = E.apply(r.s, seat, a);
    if (!res.ok) { if (seat === r.human && seat >= 0) { toast(reason(res.code)); sfx('error'); } return res; }
    if (seat === r.human) { r.sel = []; r.mode = null; r.pending = null; }
    if (r.s.phase !== 'react') { r.reactT.forEach(clearTimeout); r.reactT = []; clearTimeout(r.winT); r.winKey = ''; }
    handle(res.events);
    renderAll();
    schedule();
    save();
    return res;
  }
  function reason(code) {
    return { notYourTurn: '還沒輪到你', noCopy: '還沒有可以複製的功能牌', badTarget: '要選一位還在場上的其他玩家', emptyTarget: '對方沒有手牌了', calmOnlyInPanic: '救命罐罐在抽到失控貓咪時才會用', nopeOnlyReact: '才不要喵在別人出牌時才能用', catNeedsCombo: '貓咪要湊組合才有效果', badCombo: '要兩張相同、三張相同或五種不同的貓咪', needName: '三張相同要指定牌名', ownCard: '不能反制自己的牌', noNope: '你沒有才不要喵', noWindow: '反應時間已經過了' }[code] || '現在不能這樣做';
  }

  // ───────── 事件 → 畫面效果 ─────────
  function rectOf(el) { return el ? el.getBoundingClientRect() : null; }
  function seatEl(i) { return $('.cp-seat[data-seat="' + i + '"]'); }
  function seatRect(i) { var r = S.run; if (i === r.human) return handRect(); var el = seatEl(i); return el ? rectOf($('.cp-seatb', el)) : null; }
  function handRect() { var h = $('#cphand'); if (!h) return null; var b = h.getBoundingClientRect(); return { left: b.left + b.width / 2 - 30, top: b.top + 10, width: 60, height: 84 }; }
  function boxRect() { return rectOf($('.cp-deck')); }
  function pileRect() { return rectOf($('.cp-pile')); }
  function fxHost() { return $('#cpfx'); }
  function fly(html, from, to, o) {
    var lay = fxHost(); if (!lay || !from || !to || fxMode() === 'off') return;
    o = o || {};
    var base = lay.getBoundingClientRect(), w = o.w || 60, hh = o.h || 84;
    var el = document.createElement('div'); el.className = 'cp-fly'; el.innerHTML = html;
    el.style.width = w + 'px'; el.style.height = hh + 'px'; el.style.setProperty('--cw', w + 'px'); el.style.setProperty('--ch', hh + 'px');
    lay.appendChild(el);
    var fx = from.left - base.left + (from.width - w) / 2, fy = from.top - base.top + (from.height - hh) / 2;
    var tx = to.left - base.left + (to.width - w) / 2, ty = to.top - base.top + (to.height - hh) / 2;
    var rot = o.rot == null ? (Math.random() * 14 - 7) : o.rot, dur = (o.dur || 420) / (S.run ? S.run.speed : 1);
    var fin = function () { if (el.parentNode) el.remove(); };
    if (!el.animate) { setTimeout(fin, 10); return; }
    var an = el.animate([
      { transform: 'translate(' + fx + 'px,' + fy + 'px) scale(' + (o.s0 || 0.6) + ')', opacity: o.fade ? 0 : 1 },
      { transform: 'translate(' + ((fx + tx) / 2) + 'px,' + (Math.min(fy, ty) - (o.arc == null ? 36 : o.arc)) + 'px) scale(1.05) rotate(' + (rot / 2) + 'deg)', opacity: 1, offset: 0.55 },
      { transform: 'translate(' + tx + 'px,' + ty + 'px) scale(' + (o.s1 || 1) + ') rotate(' + rot + 'deg)', opacity: o.out ? 0 : 1 }
    ], { duration: dur, delay: o.delay || 0, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'both' });
    an.onfinish = fin; setTimeout(fin, dur + (o.delay || 0) + 400);
  }
  function flash(i, cls, ms) { var el = seatEl(i); if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(function () { el.classList.remove(cls); }, ms || 1300); }
  function bubble(i, text) {
    if (!text) return;
    var r = S.run; if (!r) return;
    r.chat.push({ who: whoName(i), text: text, at: Date.now() });
    var el = seatEl(i); if (!el) return;
    var b = $('.cp-bub', el); b.textContent = text; b.hidden = false; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
    clearTimeout(b._t); b._t = setTimeout(function () { b.classList.remove('on'); setTimeout(function () { b.hidden = true; }, 300); }, 2600);
  }
  function speak(i, ev, o) {
    var r = S.run; if (!r) return '';
    var p = r.seats[i]; if (!p || i === r.human || !r.s.players[i]) return '';
    if (!r.s.players[i].alive && ev !== 'out' && ev !== 'lose') return '';
    o = o || {}; o.catchphrases = p.cp;
    var t = LINES.line(p.persona, ev, o);
    if (t) { bubble(i, t); if (o.voice && SET.voice && r.room.voices) say(t, p); }
    return t;
  }
  function dealIn() {
    var r = S.run, d = boxRect(); if (!d) return;
    var n = r.seats.length;
    for (var k = 0; k < 4; k++) for (var i = 0; i < n; i++) (function (i, k) { fly(PC.back(SET.back), d, seatRect(i), { w: 38, h: 53, delay: (k * n + i) * 40, dur: 360, s1: 0.7, out: true, arc: 20 }); })(i, k);
    if (r.human >= 0) $$('.hc', $('#cphand')).forEach(function (c, i) { c.style.animationDelay = (i * 60 + 260) + 'ms'; c.classList.add('dealt'); });
  }
  function logLine(t) { var r = S.run; if (!r) return; r.log.push(t); if (r.log.length > 400) r.log.shift(); }
  function hold(ms) { var r = S.run; if (!r || !ms) return; r.fxUntil = Math.max(r.fxUntil, Date.now() + ms); }
  function coatOf(i) { return ['orange', 'black', 'snow', 'calico', 'gray'][i % 5]; }

  function handle(evs) {
    var r = S.run, me = r.human, s = r.s;
    evs.forEach(function (e0) {
      var e = E.redact(e0, me), p = e.p, mine = p === me;
      switch (e.e) {
        case 'play': {
          var from = mine ? handRect() : seatRect(p);
          fly(card({ id: e.id, k: e.k }, { size: 's' }), from, pileRect(), { w: 60, h: 84 });
          sfx('play');
          var tw = e.target != null ? ' → ' + whoName(e.target) : '';
          logLine(whoName(p) + ' 打出「' + ZH[e.k] + '」' + (e.copy ? '（複製' + ZH[e.copy] + '）' : '') + tw);
          if (!mine && (e.copy || e.k) && (e.copy || e.k).match(/zoom|target/)) speak(p, 'attack', { target: whoName(e.target != null ? e.target : E.nextAlive(s, p)) });
          if (!mine && (e.copy || e.k) === 'favor') speak(p, 'ask');
          break;
        }
        case 'combo': {
          var fr = mine ? handRect() : seatRect(p);
          e.ids.forEach(function (id, k) { fly(card({ id: id, k: e.cat || 'orange' }, { size: 's' }), fr, pileRect(), { w: 56, h: 78, delay: k * 70 }); });
          if (e.cat) r.my.catKinds[e.cat] = r.my.catKinds[e.cat] || (mine ? 1 : 0);
          try { FX.combo({ host: fxHost(), kind: e.k === 'five' ? 'five' : e.cat, n: e.ids.length, to: e.target != null ? seatRect(e.target) : pileRect(), mode: fxMode() }); } catch (x) { /* 略過 */ }
          sfx(e.k === 'five' ? 'five' : 'combo');
          logLine(whoName(p) + ' 發動組合技：' + (e.k === 'pair' ? '兩張' + ZH[e.cat] + ' → ' + whoName(e.target) : e.k === 'triple' ? '三張' + ZH[e.cat] + ' → 向 ' + whoName(e.target) + ' 索取「' + ZH[e.name] + '」' : '五貓集合'));
          if (mine && e.cat) { ST.catCombos[e.cat] = 1; saveSt(); }
          break;
        }
        case 'nope':
          fly(card({ id: e.id, k: 'nope' }, { size: 's' }), mine ? handRect() : seatRect(p), pileRect(), { w: 60, h: 84, rot: -12 });
          try { FX.stamp('才不要喵！', { host: fxHost(), tone: 'nope', mode: fxMode() }); } catch (x) { /* 略過 */ }
          sfx('nope'); buzz(18);
          logLine(whoName(p) + '：才不要喵！');
          if (!mine) speak(p, 'nope');
          break;
        case 'resolve': {
          var R = e;
          if (R.cancelled) {
            try { FX.stamp('駁回！', { host: fxHost(), tone: 'bad', mode: fxMode() }); } catch (x) { /* 略過 */ }
            logLine('→ 被反制，沒有生效');
            if (R.p !== me) speak(R.p, 'noped');
          } else {
            var kk = R.k;
            if (['pair', 'triple', 'five'].indexOf(kk) < 0) {
              try { FX.use(kk, { host: fxHost(), from: seatRect(R.p), to: pileRect(), mode: fxMode() }); } catch (x) { /* 略過 */ }
              sfx(kk);
            }
            hold(fxMs(600));
          }
          break;
        }
        case 'attacked':
          flash(e.target, 'hit', 1200);
          logLine(whoName(e.target) + ' 要連續進行 ' + e.turns + ' 個回合');
          if (e.target === me) { toast('你要連續進行 ' + e.turns + ' 個回合！'); buzz(30); }
          else speak(e.target, 'attacked', { target: whoName(p) });
          break;
        case 'turn':
          if (p === me) { sfx('turn'); buzz(10); }
          break;
        case 'again':
          if (p === me) toast('還有 ' + e.turns + ' 個回合');
          break;
        case 'draw': {
          var bx = boxRect(), dc = $('.cp-deck');
          if (dc) { dc.classList.remove('pop'); void dc.offsetWidth; dc.classList.add('pop'); }
          sfx('draw');
          if (mine) { fly(card(e.card, { size: 's' }), bx, handRect(), { w: 60, h: 84, rot: 0 }); r.fresh = {}; r.fresh[e.card.id] = 1; logLine('你抽到「' + ZH[e.card.k] + '」' + (e.bottom ? '（從最底下）' : '')); }
          else { fly(PC.back(SET.back), bx, seatRect(p), { w: 40, h: 56, s1: 0.7, out: true }); logLine(whoName(p) + ' 抽了一張' + (e.bottom ? '（從最底下）' : '')); }
          break;
        }
        case 'panic': {
          var bx2 = boxRect();
          fly(card({ id: e.id, k: 'panic' }, { size: 's' }), bx2, mine ? handRect() : seatRect(p), { w: 60, h: 84, rot: 0, dur: 520 });
          try { FX.alarm({ host: fxHost(), who: whoName(p), mine: mine, coat: coatOf(p), mode: fxMode() }); } catch (x) { /* 略過 */ }
          sfx('alarm'); buzz(mine ? [60, 40, 60] : 20);
          hold(fxMs(2000));
          flash(p, 'panic', 2200);
          logLine(whoName(p) + ' 抽到了失控貓咪！');
          if (!mine) later(function () { speak(p, 'panic', { voice: true }); }, 300);
          break;
        }
        case 'calm':
          try { FX.calm({ host: fxHost(), who: whoName(p), coat: coatOf(p), mode: fxMode() }); } catch (x) { /* 略過 */ }
          sfx('calm'); hold(fxMs(1500));
          logLine(whoName(p) + ' 用救命罐罐安撫了失控貓咪');
          if (mine) { buzz(20); }
          else later(function () { speak(p, 'calmed'); }, 500);
          break;
        case 'buried':
          fly(PC.back(SET.back), mine ? handRect() : seatRect(p), boxRect(), { w: 40, h: 56, out: true, rot: 0 });
          sfx('bury');
          logLine(mine ? '你把失控貓咪秘密埋在第 ' + (e.pos + 1) + ' 張（共 ' + e.of + ' 張）' : whoName(p) + ' 把失控貓咪秘密埋回牌堆');
          if (!mine) speak(p, 'bury');
          break;
        case 'life':
          try { FX.stamp('九命發動！', { host: fxHost(), tone: 'good', mode: fxMode() }); } catch (x) { /* 略過 */ }
          sfx('calm'); hold(fxMs(900));
          logLine(whoName(p) + ' 用掉一條命，失控貓咪跑回牌堆了');
          break;
        case 'out':
          try { FX.out({ host: fxHost(), who: whoName(p), avatar: p === me ? null : $('.cp-seatb', seatEl(p)), coat: coatOf(p), mode: fxMode() }); } catch (x) { /* 略過 */ }
          sfx('out'); hold(fxMs(2000));
          logLine(whoName(p) + ' 淘汰了，躲進紙箱暫停營業');
          if (mine) { buzz([80, 60, 80]); toast('你淘汰了……留下來觀戰吧'); }
          else { later(function () { speak(p, 'out', { force: true, voice: true }); }, 400); s.players.forEach(function (q, j) { if (j !== p && q.alive && j !== me) later(function () { speak(j, 'outOther', { target: whoName(p) }); }, 1400 + j * 200); }); }
          break;
        case 'win':
          logLine(whoName(p) + ' 成為今日喵皇！');
          break;
        case 'vision':
          if (mine) visionSheet(e.cards, '貓咪預言');
          else logLine(whoName(p) + ' 偷看了牌堆最上面三張');
          if (!mine) speak(p, 'vision');
          break;
        case 'shuffled': {
          var dk = $('.cp-deck'); if (dk) { dk.classList.remove('shuf'); void dk.offsetWidth; dk.classList.add('shuf'); }
          logLine(whoName(p) + ' 把牌堆重新洗勻');
          if (!mine) speak(p, 'shuffle');
          break;
        }
        case 'favorAsk':
          logLine(whoName(p) + ' 向 ' + whoName(e.target) + ' 索取一張牌');
          if (e.target !== me) later(function () { speak(e.target, 'asked'); }, 600);
          break;
        case 'gave':
          fly(e.card && (e.p === me || e.target === me) ? card(e.card, { size: 's' }) : PC.back(SET.back), seatRect(e.p), seatRect(e.target), { w: 50, h: 70 });
          sfx('give');
          if (e.target === me && e.card) { r.fresh = {}; r.fresh[e.card.id] = 1; toast(whoName(e.p) + ' 交給你「' + ZH[e.card.k] + '」'); }
          logLine(whoName(e.p) + ' 交給 ' + whoName(e.target) + ' 一張牌' + (e.card && (e.p === me || e.target === me) ? '（' + ZH[e.card.k] + '）' : ''));
          break;
        case 'steal':
          fly(e.card ? card(e.card, { size: 's' }) : PC.back(SET.back), seatRect(e.target), seatRect(p), { w: 50, h: 70 });
          sfx('steal');
          if (mine && e.card) { r.fresh = {}; r.fresh[e.card.id] = 1; toast('偷到「' + ZH[e.card.k] + '」'); }
          if (e.target === me && e.card) toast(whoName(p) + ' 偷走了你的「' + ZH[e.card.k] + '」');
          logLine(whoName(p) + ' 從 ' + whoName(e.target) + ' 那裡偷走一張牌');
          if (!mine) speak(p, 'steal'); if (e.target !== me) later(function () { speak(e.target, 'stolen', { target: whoName(p) }); }, 800);
          break;
        case 'took':
          fly(card(e.card, { size: 's' }), seatRect(e.target), seatRect(p), { w: 50, h: 70 });
          sfx('steal');
          if (mine) { r.fresh = {}; r.fresh[e.card.id] = 1; }
          logLine(whoName(e.target) + ' 交出「' + ZH[e.name] + '」給 ' + whoName(p));
          break;
        case 'miss':
          try { FX.stamp('沒有這張！', { host: fxHost(), tone: 'info', mode: fxMode() }); } catch (x) { /* 略過 */ }
          logLine(whoName(e.target) + ' 沒有「' + ZH[e.name] + '」');
          break;
        case 'dug':
          fly(card(e.card, { size: 's' }), pileRect(), seatRect(p), { w: 50, h: 70 });
          if (mine) { r.fresh = {}; r.fresh[e.card.id] = 1; }
          logLine(whoName(p) + ' 從棄牌堆取回「' + ZH[e.card.k] + '」');
          break;
        case 'xray':
          if (mine) visionSheet([e.card], '貓咪透視：' + whoName(e.target) + ' 的一張牌');
          logLine(whoName(p) + ' 透視了 ' + whoName(e.target) + ' 的一張牌');
          break;
        case 'fateOpen':
          logLine(whoName(p) + ' 用命運肉球重新排列牌堆頂');
          break;
        case 'bottom': logLine(whoName(p) + ' 從沙發底下撈牌'); break;
        case 'reverse': { var rg = $('.cp-rug'); if (rg) { rg.classList.remove('flip'); void rg.offsetWidth; rg.classList.add('flip'); } logLine('方向反轉成' + (e.dir > 0 ? '順時針' : '逆時針')); break; }
        case 'dayoff': logLine(whoName(p) + ' 拒絕營業，跳過一個回合'); break;
        case 'fizzle': logLine('（沒有效果）'); break;
        case 'timeout': if (E.actor(s) === me || e.phase === 'play' && s.turn === me) { /* 提示已在別處顯示 */ } break;
        case 'stalemate': toast('回合數到上限，手牌最多的人獲勝'); break;
      }
    });
  }
  function visionSheet(cards, ttl) {
    if (!cards || !cards.length) return;
    openSheet('<h3>' + esc(ttl) + '<small>只有你看得到</small></h3><div class="cp-fate">' + cards.map(function (c, i) { return '<div class="cp-fc"><em>' + (cards.length > 1 ? (i === 0 ? '最上面' : '第 ' + (i + 1) + ' 張') : '') + '</em>' + card(c, { size: 's' }) + '</div>'; }).join('') + '</div><p class="sub">' + (cards.length > 1 ? '順序不能改，記在心裡就好。牌桌中央也會幫你記著。' : '') + '</p><div class="cp-sacts"><button type="button" class="cp-btn pri" data-a="x">記住了</button></div>', function () { closeSheet(); });
  }

  // ───────── 你的操作 ─────────
  function validTarget(i) {
    var r = S.run, s = r.s; if (i === r.human || !s.players[i] || !s.players[i].alive) return false;
    if (r.pending && r.pending.needCards && !s.players[i].hand.length) return false;
    return true;
  }
  function tryPlay(id) {
    var r = S.run, s = r.s, me = r.human, c = s.players[me].hand.filter(function (x) { return x.id === id; })[0];
    if (!c) return;
    if (s.phase !== 'play' || s.turn !== me) { toast(s.phase === 'react' && c.k === 'nope' ? '' : '還沒輪到你'); return; }
    if (!E.ACTIVE[c.k]) { toast(reason(c.k === 'calm' ? 'calmOnlyInPanic' : c.k === 'nope' ? 'nopeOnlyReact' : 'catNeedsCombo')); shake(id); return; }
    var k = c.k === 'clone' ? s.lastFn : c.k;
    if (!k) { toast(reason('noCopy')); shake(id); return; }
    if (E.NEEDS_TARGET[k]) { r.mode = 'target'; r.pending = { t: 'play', id: id, need: k, needCards: k === 'favor' }; sfx('tap'); renderAll(); return; }
    act(me, { t: 'play', id: id });
  }
  function tryCombo() {
    var r = S.run, info = selInfo(); if (!info) return;
    if (info.t === 'five') { act(r.human, { t: 'combo', ids: info.ids }); return; }
    if (info.t === 'pair' || info.t === 'triple') { r.mode = 'target'; r.pending = { t: 'combo', ids: info.ids, need: info.t, needCards: true }; renderAll(); }
  }
  function onTarget(i) {
    var r = S.run, P = r.pending; if (!P || !validTarget(i)) return;
    r.mode = null;
    if (P.t === 'play') { r.pending = null; act(r.human, { t: 'play', id: P.id, target: i }); return; }
    if (P.need === 'pair') { r.pending = null; act(r.human, { t: 'combo', ids: P.ids, target: i }); return; }
    // 三張：選牌名
    var names = E.KINDS.filter(function (k) { return k !== 'panic'; });
    renderAll();
    openSheet('<h3>向 ' + esc(whoName(i)) + ' 索取哪一張？</h3><p class="sub">對方有的話就要交出一張</p><div class="cp-names">' + names.map(function (k) { return '<button type="button" data-a="n" data-v="' + k + '">' + card({ id: 'n_' + k, k: k }, { size: 's' }) + '<small>' + esc(ZH[k]) + '</small></button>'; }).join('') + '</div><div class="cp-sacts"><button type="button" class="cp-btn" data-a="x">取消</button></div>', function (a, b) {
      if (a === 'n') { closeSheet(); r.pending = null; act(r.human, { t: 'combo', ids: P.ids, target: i, name: b.getAttribute('data-v') }); }
      else { closeSheet(); r.pending = null; renderAll(); }
    });
  }
  function shake(id) { var el = $('.hc[data-id="' + id + '"]'); if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  function tapCard(id) {
    var r = S.run, s = r.s, me = r.human; if (me < 0 || !s.players[me].alive) return;
    var c = s.players[me].hand.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    if (s.phase === 'react') { if (c.k === 'nope' && E.reactors(s).indexOf(me) >= 0) act(me, { t: 'nope' }); else toast('等待反應中…'); return; }
    if (r.mode === 'target') { r.mode = null; r.pending = null; }
    var isCat = CATS.indexOf(c.k) >= 0, at = r.sel.indexOf(id);
    if (isCat) {
      if (r.sel.length && !r.sel.every(function (x) { var cc = s.players[me].hand.filter(function (y) { return y.id === x; })[0]; return cc && CATS.indexOf(cc.k) >= 0; })) r.sel = [];
      if (at >= 0) r.sel.splice(at, 1); else r.sel.push(id);
      sfx('tap'); renderHand(); renderActs(); return;
    }
    if (r.sel.length === 1 && r.sel[0] === id) { tryPlay(id); return; }
    r.sel = [id]; sfx('tap'); renderHand(); renderActs();
  }

  // 拖曳：功能牌往上拖到牌桌放開就出牌；長按看大圖
  var drag = null, press = 0;
  view.addEventListener('pointerdown', function (e) {
    var c = e.target.closest('.hc'); if (!c || !S.run || S.run.human < 0) return;
    if (e.button !== 0 || drag || S.run.paused) return;
    drag = { el: c, id: c.getAttribute('data-id'), x: e.clientX, y: e.clientY, dx: 0, dy: 0, on: false, pid: e.pointerId };
    clearTimeout(press);
    press = setTimeout(function () { if (drag && !drag.on && S.run && drag.el.isConnected) { var d = drag; drag = null; d.el._noclick = true; setTimeout(function () { d.el._noclick = false; }, 400); var cc = S.run.s.players[S.run.human].hand.filter(function (x) { return x.id === d.id; })[0]; if (cc) { buzz(8); inspectCard(cc); } } }, 520);
  });
  view.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.pid) return;
    drag.dx = e.clientX - drag.x; drag.dy = e.clientY - drag.y;
    if (!drag.on && Math.hypot(drag.dx, drag.dy) > 10) {
      clearTimeout(press);
      if (drag.el.closest('.spread')) { drag = null; return; }
      drag.on = true; drag.el.classList.add('drag'); try { drag.el.setPointerCapture(drag.pid); } catch (er) { /* 略過 */ } }
    if (drag.on) { drag.el.style.transform = 'translate(' + drag.dx + 'px,' + drag.dy + 'px) rotate(' + (drag.dx / 20) + 'deg) scale(1.08)'; var hd = $('#cphand'); if (hd) hd.classList.toggle('aim', drag.dy < -70); }
  });
  function endDrag(e, cancel) {
    clearTimeout(press);
    if (!drag || (e && e.pointerId !== drag.pid)) return;
    var d = drag; drag = null; var hd = $('#cphand'); if (hd) hd.classList.remove('aim');
    if (!d.on) return;
    d.el.classList.remove('drag');
    d.el._noclick = true; setTimeout(function () { d.el._noclick = false; }, 60);
    d.el.style.transform = '';
    if (!cancel && d.el.isConnected && S.run && !S.run.paused && d.dy < -70) {
      var r = S.run, s = r.s, c = s.players[r.human].hand.filter(function (x) { return x.id === d.id; })[0];
      if (!c) return;
      if (s.phase === 'react' && c.k === 'nope') { act(r.human, { t: 'nope' }); return; }
      if (CATS.indexOf(c.k) >= 0) { if (r.sel.indexOf(d.id) < 0) r.sel.push(d.id); var info = selInfo(); if (info && /pair|triple|five/.test(info.t)) tryCombo(); else { renderHand(); renderActs(); } return; }
      tryPlay(d.id);
    }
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
    if (c && S.run) { if (!S.run.paused && !c._noclick) tapCard(c.getAttribute('data-id')); return; }
    var b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    var a = b.getAttribute('data-a'), v = b.getAttribute('data-v');
    if (a !== 'tgl') sfx('tap');
    onAction(a, v, b);
  });
  view.addEventListener('change', function (e) {
    var t = e.target; if (t.getAttribute('data-a') !== 'tgl' || !S.sub) return;
    var k = t.getAttribute('data-k');
    S.sub[k] = t.checked; ROOM[k] = t.checked; saveRoom();
    if (k !== 'voices') draw();
  });
  function onAction(a, v, b, confirmed) {
    if (!confirmed && (a === 'quick' || (a === 'start' && S.sub && S.sub.mode !== 'watch'))) {
      window.WarmthCardHand.confirmNew('cp', ls('warmth.catpanic.live'), openSheet, closeSheet, function () { onAction(a, v, b, true); });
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
      case 'detail': detailSheet(v); return;
      case 'calc': S.calcN = +v; draw(); return;
      case 'quick': loadChars().then(function () { startRun(presetRoom('classic')); }); return;
      case 'resume': { var L = ls('warmth.catpanic.live'); if (!L) { draw(); return; } loadChars().then(function () { startRun(L.room || presetRoom('classic'), L); }); return; }
      case 'mode': loadChars().then(function () { S.sub = presetRoom(v); S.screen = 'setup'; draw(); }); return;
      case 'set': {
        if (!S.sub) return; var k = b.getAttribute('data-k');
        S.sub[k] = isNaN(+v) ? v : +v;
        if (S.sub.mode === 'custom' || k === 'diff' || k === 'timer') { ROOM[k] = S.sub[k]; saveRoom(); }
        if (k === 'diff') { S.sub._seats = null; }
        draw(); return;
      }
      case 'pl': { var rr = S.sub; rr.players = clamp(rr.players + (+v), 2, 6); ROOM.players = rr.players; saveRoom(); rr._seats = null; draw(); return; }
      case 'cnt': {
        var cr = S.sub, kk = b.getAttribute('data-k'), cur = E.deckCounts(rulesOf(cr));
        cr.counts = Object.assign({}, cr.counts || {}); cr.counts[kk] = clamp(cur[kk] + (+v), 0, 10);
        ROOM.counts = cr.counts; saveRoom(); draw(); return;
      }
      case 'resetcounts': S.sub.counts = null; ROOM.counts = null; saveRoom(); draw(); return;
      case 'seat': seatSheet(+v); return;
      case 'start': { var room = Object.assign({}, S.sub), seats = room._seats; delete room._seats; if (seats) { room.seats = seats.filter(function (q) { return !q.me; }).map(function (q) { return { kind: q.kind, id: q.id, persona: q.persona, diff: q.diff }; }); } startRun(room); return; }
      // 牌桌
      case 'leave': leaveSheet(); return;
      case 'log': logSheet(); return;
      case 'speed': if (r) { r.speed = r.speed >= 4 ? 1 : r.speed * 2; b.textContent = r.speed + '×'; } return;
      case 'draw': if (r && r.human >= 0 && r.s.turn === r.human && r.s.phase === 'play') { r.sel = []; act(r.human, { t: 'draw' }); } else if (r && r.human >= 0 && r.s.phase === 'play' && r.s.turn !== r.human) toast('還沒輪到你'); return;
      case 'deselect': if (r) { r.sel = []; renderHand(); renderActs(); } return;
      case 'inspect': if (r) inspectCard(selectedCards(r)[0]); return;
      case 'matchpair':
        if (r && !r.paused && r.sel.length === 1) {
          var first = selectedCards(r)[0];
          var other = first && r.s.players[r.human].hand.find(function (c) { return c.k === first.k && c.id !== first.id; });
          if (other && CATS.indexOf(first.k) >= 0) tapCard(other.id);
        }
        return;
      case 'playsel': if (r && r.sel.length === 1) tryPlay(r.sel[0]); return;
      case 'combo': tryCombo(); return;
      case 'nope': if (r) act(r.human, { t: 'nope' }); return;
      case 'cancel': if (r) { r.mode = null; r.pending = null; renderAll(); } return;
      case 'seattap':
        if (r && r.mode === 'target') { onTarget(+v); return; }
        if (r) seatInfo(+v);
        return;
      case 'spread':
        if (!r || r.spectate || r.paused) return;
        SET.spread = !SET.spread; saveSet(); renderHand(); layoutSeats(); renderSeats();
        if (SET.spread) toast('點選手牌組合，長按看說明');
        return;
      case 'sorttog': SET.sort = !SET.sort; saveSet(); toast(SET.sort ? '手牌自動排序' : '照拿到的順序'); renderHand(); return;
      case 'emo': toggleEmotes(); return;
      case 'emote': sendEmote(v); return;
    }
  }
  function seatInfo(i) {
    var r = S.run, p = r.seats[i], sp = r.s.players[i]; if (!p) return;
    openSheet('<div class="cp-sinfo">' + avatar(p, 'lg') + '<div><h3>' + esc(p.name) + '</h3><p class="sub">' + esc((AI.PERSONAS[p.persona] || {}).zh || '') + '・' + AI.DIFFS[p.diff == null ? 2 : p.diff].zh + (p.kind === 'char' ? '・你的角色' : '・來賓') + '</p></div></div>' +
      '<p>' + esc((AI.PERSONAS[p.persona] || {}).strat || '') + '</p><div class="cp-stats sm"><span><b>' + (sp.alive ? sp.hand.length : '—') + '</b>手牌</span><span><b>' + r.s.calmUsed[i] + '</b>用過罐罐</span>' + (r.s.rules.lives ? '<span><b>' + sp.lives + '</b>剩餘的命</span>' : '') + '<span><b>' + (sp.alive ? '在場' : '淘汰') + '</b>狀態</span></div>' +
      '<p class="sub">只顯示公開資訊；手牌內容只有 TA 自己看得到。</p><div class="cp-sacts"><button type="button" class="cp-btn" data-a="x">關閉</button></div>', function () { closeSheet(); });
  }
  var EMOTES = ['喵！', '呼嚕～', '好險', '手下留情喵', '嘿嘿', '就是你了', '加油', '別看我'];
  function toggleEmotes() {
    var el = $('#cpemo'); if (!el) return;
    if (!el.hidden) { el.hidden = true; return; }
    el.innerHTML = EMOTES.map(function (t) { return '<button type="button" data-a="emote" data-v="' + esc(t) + '">' + esc(t) + '</button>'; }).join('');
    el.hidden = false;
  }
  function sendEmote(t) {
    var r = S.run; if (!r) return;
    $('#cpemo').hidden = true;
    myBubble(t); logLine('你：' + t);
    r.chat.push({ who: '你', text: t, at: Date.now() });
    var others = r.s.players.map(function (_, i) { return i; }).filter(function (i) { return i !== r.human && r.s.players[i].alive; });
    if (others.length && Math.random() < 0.6) { var j = others[Math.floor(Math.random() * others.length)]; later(function () { speak(j, 'emote', { force: true }); }, 700 + Math.random() * 900); }
  }
  function myBubble(t) {
    var fx = fxHost(); if (!fx) return;
    var b = document.createElement('div'); b.className = 'cp-mybub'; b.textContent = t; fx.appendChild(b);
    setTimeout(function () { b.remove(); }, 2400);
  }
  function logSheet() {
    var r = S.run; if (!r) return;
    var el = openSheet('<h3>出牌紀錄與聊天</h3><div class="cp-loglist">' + r.log.slice(-120).map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>' +
      '<form class="cp-chatf"><input class="cp-in" maxlength="40" placeholder="跟大家說點什麼…" data-in="chat"><button type="submit" class="cp-btn pri sm">送出</button></form>' +
      '<div class="cp-sacts"><button type="button" class="cp-btn" data-a="x">關閉</button></div>', function () { closeSheet(); });
    var list = $('.cp-loglist', el); list.scrollTop = list.scrollHeight;
    $('.cp-chatf', el).addEventListener('submit', function (e) {
      e.preventDefault(); var inp = $('[data-in="chat"]', el), t = inp.value.trim(); if (!t) return;
      inp.value = ''; logLine('你：' + t); myBubble(t);
      var p = document.createElement('p'); p.textContent = '你：' + t; list.appendChild(p); list.scrollTop = list.scrollHeight;
      var others = r.s.players.map(function (_, i) { return i; }).filter(function (i) { return i !== r.human && r.s.players[i].alive; });
      if (others.length) { var j = others[Math.floor(Math.random() * others.length)]; later(function () { var said = speak(j, 'chat', { force: true }); if (said) { logLine(whoName(j) + '：' + said); var q = document.createElement('p'); q.textContent = whoName(j) + '：' + said; list.appendChild(q); list.scrollTop = list.scrollHeight; } }, 900); }
    });
  }
  function leaveSheet() {
    var r = S.run; if (!r) return;
    if (r.s.winner >= 0 || r.spectate) { go('lobby'); return; }
    r.holdPause = true; pause(true);
    openSheet('<h3>離開牌桌？</h3><p class="sub">進度會保存，回到大廳可以「繼續上一局」。</p><div class="cp-sacts col"><button type="button" class="cp-btn pri" data-a="stay">繼續玩</button><button type="button" class="cp-btn" data-a="save">保存並離開</button><button type="button" class="cp-btn warn" data-a="quit">放棄這局</button></div>', function (a) {
      closeSheet();
      if (a === 'save') { r.holdPause = false; go('lobby'); }
      else if (a === 'quit') { r.holdPause = false; endRun(); ls('warmth.catpanic.live', null); S.screen = 'lobby'; draw(); }
      else { r.holdPause = false; pause(false); }
    });
  }

  // ───────── 結算 ─────────
  function finish() {
    var r = S.run; if (!r || r.finished) return;
    r.finished = true;
    clearInterval(r.turnT); timerTxt = '';
    var s = r.s, me = r.human, win = s.winner;
    var meWin = me >= 0 && win === me, place = me >= 0 ? s.place.indexOf(me) + 1 : 0;
    var g = me >= 0 ? { win: meWin, calm: s.stats.calm[me], nope: s.stats.nope[me], fn: s.stats.fn[me], maxCalm: s.stats.maxCalm[me] } : null;
    if (me >= 0) {
      ST.games++; ST.calms += g.calm; ST.nopes += g.nope; ST.fn += g.fn;
      if (meWin) { ST.wins++; ST.streak++; ST.bestStreak = Math.max(ST.bestStreak, ST.streak); } else { ST.streak = 0; ST.outs++; }
    }
    var got = me >= 0 ? checkAch(g) : [];
    saveSt();
    var H = ls('warmth.catpanic.history') || [];
    H.unshift({ t: Date.now(), mode: r.room.mode, n: s.players.length, place: place, win: meWin, spectate: me < 0, turns: s.turnNo, dur: Date.now() - r.t0, order: s.place.map(function (i, k) { return (k + 1) + '. ' + whoName(i); }), log: r.log.slice(-60) });
    ls('warmth.catpanic.history', H.slice(0, 20));
    if (!r.spectate) ls('warmth.catpanic.live', null);
    var lines = [s.turnNo + ' 回合・' + fmtDur(Date.now() - r.t0)];
    if (me >= 0) lines.push('安撫 ' + g.calm + ' 次・反制 ' + g.nope + ' 次・功能牌 ' + g.fn + ' 張');
    try { FX.victory({ host: fxHost(), who: whoName(win), coat: coatOf(win), lines: lines, mode: fxMode() }); } catch (x) { /* 略過 */ }
    sfx(meWin || me < 0 ? 'win' : 'lose');
    if (win !== me) speak(win, 'win', { force: true, voice: true });
    s.players.forEach(function (_, i) { if (i !== win && i !== me) later(function () { speak(i, 'lose'); }, 1600 + i * 250); });
    renderAll();
    later(function () { resultOverlay(meWin, place, got, lines); }, fxMs(3000) + 200);
  }
  function resultOverlay(meWin, place, got, lines) {
    var r = S.run, s = r.s, me = r.human;
    var head = me < 0 ? '觀戰結束' : meWin ? '你是今日喵皇！' : '第 ' + place + ' 名';
    var lay = document.createElement('div'); lay.className = 'cp-result' + (meWin ? ' win' : '');
    lay.innerHTML = '<div class="cp-rbox"><div class="cp-rcat">' + PC.cat(meWin ? 'crown' : me < 0 ? 'idle' : 'sad', meWin ? 'orange' : coatOf(s.winner)) + '</div><p class="cp-kicker">' + (meWin ? 'TODAY\'S CAT KING' : 'RESULT') + '</p><h2>' + esc(head) + '</h2>' +
      '<ol class="cp-rlist">' + s.place.map(function (i, k) { var p = r.seats[i]; return '<li class="' + (i === me ? 'me' : '') + '"><em>' + (k + 1) + '</em>' + avatar(i === me ? { name: '你', me: true } : p) + '<b>' + esc(whoName(i)) + '</b><span>' + (k === 0 ? '喵皇' : '淘汰') + '</span></li>'; }).join('') + '</ol>' +
      '<div class="cp-rstat">' + lines.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' +
      (got.length ? '<div class="cp-newach">' + got.map(function (a) { return '<span>🏅 ' + esc(a[1]) + '</span>'; }).join('') + '</div>' : '') +
      '<div class="cp-sacts"><button type="button" class="cp-btn" data-r="log">出牌紀錄</button><button type="button" class="cp-btn" data-r="lobby">回大廳</button><button type="button" class="cp-btn pri" data-r="again">再來一局</button></div></div>';
    $('.cp-table').appendChild(lay);
    requestAnimationFrame(function () { lay.classList.add('on'); });
    lay.addEventListener('click', function (e) {
      var b = e.target.closest('[data-r]'); if (!b) return; sfx('tap');
      var k = b.getAttribute('data-r');
      if (k === 'log') logSheet();
      else if (k === 'lobby') { endRun(); S.screen = 'lobby'; draw(); }
      else { var room = r.room; endRun(); startRun(room); }
    });
  }

  // ───────── 暫停與續玩 ─────────
  var visible = true;
  function pause(on) {
    var r = S.run; if (!r || r.s.winner >= 0) return;
    if (on) {
      if (r.paused) return;
      r.paused = true; r.pausedAt = Date.now();
      root.classList.add('paused'); endDrag(null, true);
      r.restoreWindow = r.s.phase === 'react' && !!r.winEnd;
      var prompt = sheetLock && !sheetWrap.hidden ? r.humanKey : '';
      save(); clearAll(r); stopSay();
      r.humanKey = prompt;
    } else if (r.paused && !r.holdPause && visible && !document.hidden) {
      r.t0 += Date.now() - r.pausedAt; r.pausedAt = 0; r.paused = false;
      root.classList.remove('paused');
      if (sheetWrap.hidden || !sheetLock) r.humanKey = '';
      schedule();
    }
  }
  if (W.onVisibility) W.onVisibility(function (on) { visible = on; pause(!on); });
  else document.addEventListener('visibilitychange', function () { pause(document.hidden); });
  window.addEventListener('pagehide', save);
  var rsT = 0;
  window.addEventListener('resize', function () { clearTimeout(rsT); rsT = setTimeout(function () { if (S.run) { layoutSeats(); renderSeats(); layoutHand(); } }, 120); });

  function entry() {
    var h = (location.hash || '').replace('#', '');
    if (h === 'quick') { S.screen = 'lobby'; draw(); onAction('quick'); return; }
    if (h === 'rules' || h === 'ach' || h === 'records') { S.screen = h; draw(); return; }
    S.screen = 'lobby'; draw();
    loadChars();
  }
  window.addEventListener('hashchange', function () { if (!S.run) entry(); });
  window.CatPanic = { state: function () { return S; }, start: function (mode) { return loadChars().then(function () { startRun(presetRoom(mode || 'classic')); }); }, act: function (seat, a) { return act(seat, a); } };
  entry();
})();
