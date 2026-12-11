/* 餘溫桌遊俱樂部 WARMTH GAME CLUB · 誰是臥底 UNDERCOVER —— 介面（os/undercover.js）
 *
 * 入口：os/Undercover.html（data-wos-root 的 #uc，bridge.js data-fit="flex"）。從桌遊俱樂部的遊戲目錄進來，返回回俱樂部（不是主畫面上的獨立 App）。
 *   網址 hash：#quick 快速開局、#watch AI 專屬房（觀戰）、#rules 玩法說明、#records 歷史戰績。
 * 檔案：undercover-engine.js（規則）、undercover-ai.js（AI）、undercover-words.js（詞庫）、undercover-lines.js（角色台詞）、
 *   undercover-art.js（卡面、卡背、桌布、圖示、六款主題）、undercover-fx.js（全螢幕動畫）、undercover-sfx.js（音效）、undercover.css。
 *   測試：node tools/undercover-test/run.js
 * 隱藏資訊：畫面只拿 UCEngine.view(自己) 與 redact 過的事件；每位 AI 只拿它自己的 view（自己的詞、公開發言、公開票型）。
 *   觀戰（AI 專屬房）時你沒有座位，可以打開「上帝視角」看所有人的詞——你不參與，所以不影響公平。
 * 後端：GET /api/characters（kind !== 'npc' 的角色可以入座）、GET /api/providers（有沒有可用的語言模型）、
 *   POST /api/ai/design（AI 描述與白板猜詞；一句一次，失敗或逾時改用詞庫提示）。不寫任何角色記憶。
 * localStorage（每個身分各一份）：warmth.undercover.settings／room／stats／history／custom／recent／live
 */
(function () {
  'use strict';
  var W = window.WOS || { live: false, api: function () { return Promise.reject(new Error('offline')); }, back: function () { history.back(); } };
  var E = window.UCEngine, AI = window.UCAI, WD = window.UCWords;
  var root = document.getElementById('uc'), view = document.getElementById('ucview');
  var sheetWrap = document.getElementById('ucsheet'), toastEl = document.getElementById('uctoast');
  if (!root || !E || !AI || !WD) return;
  function ART() { return window.UCArt || null; }
  function FX() { return window.UCFx || null; }
  function SFX() { return window.UCSfx || null; }
  function LN() { return window.UCLines || null; }
  var REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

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
  var GLY = { back: '‹', close: '×', gear: '⚙', send: '➤', check: '✓', eye: '◉', ballot: '✉', clock: '◷', mask: '◐', replay: '↺', share: '⇪', home: '⌂', again: '↻', note: '✎', book: '☰', chat: '❝', smile: '☺', lock: '🔒', users: '👥', robot: '◎', trophy: '♛', shop: '◇', star: '★', plus: '+', minus: '−', info: 'i', play: '▶', pause: 'Ⅱ', skip: '»', edit: '✎', trash: '⌫', calendar: '☼', palette: '◈', door: '⇥', crown: '♛', search: '⌕', mic: '♪', sound: '♪', 'sound-off': '×', hand: '✋', cards: '▦', spark: '✦', timer: '◷', flag: '⚑', heart: '♥', bolt: '⚡', ghost: '☁', wave: '≈', dots: '…', 'eye-off': '◌' };
  function ic(name) { var A = ART(); var s = A && A.icon ? A.icon(name) : ''; return s || '<span class="uc-gly" aria-hidden="true">' + (GLY[name] || '•') + '</span>'; }
  function hash(s) { s = String(s || ''); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ───────── 設定與存檔 ─────────
  var SET_DEF = { anim: 'full', sfx: true, vol: 0.8, amb: true, ambVol: 0.45, voice: true, haptics: true, noFlash: false, ai: 'auto', theme: 'midnight', god: true };
  var SET = Object.assign({}, SET_DEF, ls('warmth.undercover.settings') || {});
  function saveSet() { ls('warmth.undercover.settings', SET); applySet(); }
  function applySet() {
    var S2 = SFX();
    if (S2) { try { S2.setEnabled(!!SET.sfx); S2.setVolume(SET.vol); if (S2.setGroup) { S2.setGroup('sfx', 1); S2.setGroup('amb', SET.ambVol); } } catch (e) { /* 略過 */ } }
    applyTheme();
    root.classList.toggle('uc-reduce', REDUCE || SET.anim === 'off');
  }
  function applyTheme() {
    var A = ART(), th = A && A.theme ? A.theme(SET.theme) : null;
    if (th && th.vars) Object.keys(th.vars).forEach(function (k) { root.style.setProperty(k, th.vars[k]); });
    root.setAttribute('data-theme', th ? th.id : SET.theme || 'midnight');
  }
  function fxMode() { return REDUCE ? 'off' : SET.anim; }
  function fxOpts(o) { o = o || {}; o.mode = fxMode(); o.theme = SET.theme; o.noFlash = !!SET.noFlash; o.reduce = REDUCE; if (!o.host) o.host = $('.uc-fxhost') || root; return o; }
  function fx(name, o) { var F = FX(); if (!F || typeof F[name] !== 'function' || fxMode() === 'off') return Promise.resolve(true); try { return Promise.resolve(F[name](fxOpts(o))).catch(function () { return false; }); } catch (e) { return Promise.resolve(false); } }
  function stamp(text, tone) { var F = FX(); if (!F || !F.stamp || fxMode() === 'off') { toast(text, 1400); return; } try { F.stamp(text, fxOpts({ tone: tone || 'info' })); } catch (e) { /* 略過 */ } }
  function sfx(name, o) { var S2 = SFX(); if (!S2 || !SET.sfx) return; try { S2.play(name, o); } catch (e) { /* 略過 */ } }
  function amb(on) { var S2 = SFX(); if (!S2 || !S2.ambient) return; try { S2.ambient(!!(on && SET.sfx && SET.amb)); } catch (e) { /* 略過 */ } }
  var unlocked = false;
  // iOS 可能在來電、背景之後把音訊暫停，所以每次點擊都重新解鎖（重複呼叫無害）
  document.addEventListener('pointerdown', function () { var S2 = SFX(); try { if (S2) S2.unlock(); } catch (e) { /* 略過 */ } if (!unlocked) { unlocked = true; if (S.run && !S.run.ended && !S.run.paused) amb(true); } }, true);

  var ST_DEF = { games: 0, wins: 0, byRole: { civ: [0, 0], spy: [0, 0], blank: [0, 0] }, titles: {}, modes: {} };
  var ST = Object.assign({}, ST_DEF, ls('warmth.undercover.stats') || {});
  function saveSt() { ls('warmth.undercover.stats', ST); }
  var HIST = ls('warmth.undercover.history') || [];
  var CUSTOM = ls('warmth.undercover.custom') || [];
  var RECENT = ls('warmth.undercover.recent') || [];
  function saveCustom() { ls('warmth.undercover.custom', CUSTOM); WD.useCustom(CUSTOM); }
  WD.useCustom(CUSTOM);

  // ───────── 角色與來賓 ─────────
  var DATA = { chars: [], loaded: false, llm: false, provider: '' };
  var GUESTS = [['霧川', 'stoic', '安靜的旅人，話很少。'], ['白鷺', 'gentle', '溫和的花藝師，習慣先聽別人說完。'], ['夜航', 'detective', '冷靜的船長，喜歡推理。'], ['青棠', 'genki', '開朗的大學生，常常開玩笑。'],
    ['鹿鳴', 'airhead', '天然呆的圖書館員。'], ['燭影', 'dreamy', '神秘的占卜師，說話有點電波。'], ['南枝', 'sharp', '嘴上不饒人的樂手。'], ['寒星', 'ice', '高冷的天文學者。'],
    ['雲雀', 'imp', '愛惡作劇的少女。'], ['霜降', 'tsundere', '嘴硬心軟的守林人。'], ['墨染', 'schemer', '笑裡藏刀的評論家。'], ['小滿', 'shy', '很容易害羞的插畫家。'],
    ['星野', 'genki', '元氣滿滿的偶像練習生。'], ['秋芷', 'gentle', '溫柔的咖啡師。'], ['冬青', 'ice', '不太笑的鋼琴家。'], ['夏蟬', 'imp', '愛逗人的街頭藝人。']];
  function guest(i) { var g = GUESTS[i % GUESTS.length]; return { kind: 'guest', id: 'guest_' + (i % GUESTS.length), name: g[0], avatar: '', persona: g[1], text: g[2] }; }
  function personaText(c) { var d = c.data || {}; return [d.persona, d.personality, d.identity, Array.isArray(d.tags) ? d.tags.join(' ') : '', c.desc].filter(Boolean).join(' '); }
  function loadChars() {
    if (DATA.loaded) return Promise.resolve(DATA.chars);
    var p1 = W.api('/api/characters').then(function (r) {
      var list = Array.isArray(r) ? r : (r && (r.characters || r.items)) || [];
      DATA.chars = list.filter(function (c) { return c && c.id && c.name && c.kind !== 'npc'; }).map(function (c) {
        var d = c.data || {};
        return { kind: 'char', id: c.id, name: String(c.name).slice(0, 16), avatar: typeof c.avatar === 'string' ? c.avatar : '', persona: AI.guess(personaText(c), c.id), text: personaText(c).slice(0, 60), voice: d.voice || null };
      });
    }).catch(function () { DATA.chars = []; });
    var p2 = W.api('/api/providers').then(function (r) { var a = r && r.active; DATA.provider = (a && a.provider) || ''; DATA.llm = !!(a && a.provider && a.provider !== 'mock'); }).catch(function () { DATA.llm = false; });
    return Promise.all([p1, p2]).then(function () { DATA.loaded = true; return DATA.chars; });
  }
  function avatar(p, cls) {
    var nm = (p && p.name) || '?', src = p && p.avatar;
    var hue = 0; String(nm).split('').forEach(function (ch) { hue = (hue * 31 + ch.charCodeAt(0)) % 360; });
    if (src && /^(https?:|data:image\/|\/|\.\.?\/|blob:)/.test(src)) return '<span class="uc-av ' + (cls || '') + '"><img src="' + esc(src) + '" alt="" loading="lazy" decoding="async" draggable="false"></span>';
    return '<span class="uc-av ' + (cls || '') + '" style="--h:' + hue + '"><b>' + esc(p && p.kind === 'me' ? '你' : nm.charAt(0)) + '</b></span>';
  }
  function personaZh(id) { var p = AI.PERSONAS.filter(function (x) { return x.id === id; })[0]; return p ? p.zh : ''; }

  // 朗讀：角色有雲端聲音用 TA 自己的聲音，沒有用瀏覽器語音；回傳 Promise（說完或被打斷）
  var ttsTok = null;
  function stopSay() { if (ttsTok) { ttsTok.stop = true; if (ttsTok.cloud) try { ttsTok.cloud.stop(); } catch (e) { /* 略過 */ } if (ttsTok.done) ttsTok.done(); } ttsTok = null; try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* 略過 */ } }
  function say(text, seat) {
    if (!text || !seat || seat.kind === 'me' || !SET.voice || !(S.run && S.run.room.voice !== false)) return Promise.resolve();
    var VO = null;
    if (seat.kind === 'char' && seat.voice && seat.voice.provider && seat.voice.provider !== 'browser') { try { VO = window.top.YWVoiceOut; } catch (e) { VO = null; } }
    stopSay();
    return new Promise(function (res) {
      var tok = ttsTok = { stop: false, cloud: null, done: res };
      var cap = setTimeout(res, 9000);
      var fin = function () { clearTimeout(cap); res(); };
      tok.done = fin;
      if (VO && VO.speak) {
        try {
          tok.cloud = VO.speak({ text: text, characterId: seat.id, owner: window });
          tok.cloud.done.then(function (r) { tok.cloud = null; if (r === 'none' && !tok.stop && ttsTok === tok) browserSay(text, seat, tok, fin); else fin(); }, fin);
          return;
        } catch (e) { /* 改用瀏覽器 */ }
      }
      browserSay(text, seat, tok, fin);
    });
  }
  function browserSay(text, seat, tok, fin) {
    var S2 = window.speechSynthesis; if (!S2 || typeof SpeechSynthesisUtterance === 'undefined') { fin(); return; }
    try {
      var u = new SpeechSynthesisUtterance(text); u.lang = 'zh-TW'; u.rate = 1.08;
      var vs = S2.getVoices ? S2.getVoices() : [], N = null; try { N = window.top.YWSay || null; } catch (e) { N = null; }
      if (N && N.fit) N.fit(u, { who: seat.kind === 'char' ? DATA.chars.filter(function (x) { return x.id === seat.id; })[0] : null, voices: vs });
      else { var v = vs.filter(function (x) { return /^zh[-_](TW|HK|Hant)/i.test(x.lang); })[0] || vs.filter(function (x) { return /^zh/i.test(x.lang); })[0]; if (v) u.voice = v; }
      u.onend = fin; u.onerror = fin;
      if (!tok.stop) S2.speak(u); else fin();
    } catch (e) { fin(); }
  }

  // ───────── 房規 ─────────
  var ROOM_DEF = { mode: 'classic', n: 7, seats: [], auto: true, cat: 'random', lv: 'mix', ailv: 3, speak: 30, talk: true, talkSec: 60, reveal: true, open: true, blank: true, blankGuess: false, counts: null, voice: true, rounds: 3, code: '' };
  var ROOM = Object.assign({}, ROOM_DEF, ls('warmth.undercover.room') || {});
  function saveRoom() { ls('warmth.undercover.room', ROOM); }
  function presetRoom(mode, base) {
    var M = E.MODES[mode] || E.MODES.classic, r = Object.assign({}, ROOM_DEF, base || ROOM);
    r.mode = M.id; r.n = clamp(r.n || M.def, M.min, M.max);
    if (mode === 'flash') { r.speak = 10; r.talk = false; }
    else if (r.speak === 10) r.speak = 30;
    if (mode === 'blank') { r.blank = true; r.blankGuess = true; }
    if (mode === 'sync' || mode === 'allspy') { r.talk = mode === 'allspy' ? r.talk : false; }
    if (!r.code) r.code = String(1000 + Math.floor(Math.random() * 9000));
    return r;
  }
  function rulesOf(room) {
    return { blank: room.blank, blankGuess: room.blankGuess, reveal: room.reveal, open: room.open, talk: room.talk && room.mode !== 'flash', rounds: room.rounds, counts: room.counts };
  }
  /** 座位：0 號是你（觀戰時全部是 AI），其他照房間設定，空位自動補角色或來賓 */
  function seatsFor(room, spectate) {
    var out = [], used = {}, gi = 0, n = room.n;
    if (!spectate) out.push({ kind: 'me', id: 'me', name: '你', avatar: '', persona: '' });
    var picks = (room.seats || []).slice(0, n - out.length);
    picks.forEach(function (id) {
      if (!id) return;
      var c = DATA.chars.filter(function (x) { return x.id === id; })[0];
      if (c && !used[c.id]) { used[c.id] = 1; out.push(Object.assign({}, c)); }
      else if (/^guest_/.test(id) && !used[id]) { used[id] = 1; var g = guest(+id.replace('guest_', '')); out.push(g); }
    });
    if (room.auto || spectate) {
      var pool = DATA.chars.filter(function (c) { return !used[c.id]; }).sort(function () { return Math.random() - 0.5; });
      while (out.length < n && pool.length) { var c2 = pool.shift(); used[c2.id] = 1; out.push(Object.assign({}, c2)); }
    }
    while (out.length < n) { var g2 = guest(gi++); if (used[g2.id]) continue; used[g2.id] = 1; out.push(g2); }
    out.forEach(function (p, i) { if (p.kind !== 'me') { p.lv = room.ailv === 'mix' ? 2 + (i % 5) : +room.ailv || 3; p.prof = AI.profile(p.persona || 'gentle', p.lv, hash(p.id + '|' + Date.now() + '|' + i)); } });
    // 你不一定坐 0 號：隨機座位，順序比較自然
    return out;
  }

  // ═════════════════════════ 畫面 ═════════════════════════
  var S = { screen: 'lobby', run: null, tab: 'log' };
  function go(screen) { if (S.run && screen !== 'table') endRun(); S.screen = screen; closeSheet(); draw(); }
  function draw() {
    root.setAttribute('data-screen', S.screen);
    var h = S.screen === 'lobby' ? lobbyHtml() : S.screen === 'room' ? roomHtml() : S.screen === 'rules' ? rulesHtml() : S.screen === 'workshop' ? workshopHtml() :
      S.screen === 'records' ? recordsHtml() : S.screen === 'rank' ? rankHtml() : S.screen === 'shop' ? shopHtml() : '';
    if (S.screen !== 'table' && S.screen !== 'result') view.innerHTML = h;
    view.scrollTop = 0;
    if (S.screen === 'lobby') amb(false);
  }
  function topbar(title, sub, right) {
    return '<header class="uc-top"><button type="button" class="uc-ib" data-a="back" aria-label="返回">' + ic('back') + '</button><div class="uc-tt"><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>' + (right || '<span class="uc-ib ghost"></span>') + '</header>';
  }
  function face(kind, o) {
    var A = ART(); o = o || {};
    try {
      if (A) {
        if (kind === 'back' && A.back) return A.back(SET.theme);
        if (kind === 'front' && A.front) return A.front({ word: o.word, themeId: SET.theme, label: o.label });
        if (kind === 'role' && A.role) return A.role(o.role, SET.theme, { word: o.word });
      }
    } catch (e) { /* 改用備用卡面 */ }
    if (kind === 'back') return '<div class="uc-fb back"><i>' + ic('mask') + '</i></div>';
    if (kind === 'front') return '<div class="uc-fb front"><small>' + esc(o.label || '你的詞語') + '</small><b>' + esc(o.word || '') + '</b>' + (o.word ? '' : '<em>你沒有詞語</em>') + '</div>';
    return '<div class="uc-fb role r-' + esc(o.role) + '"><b>' + esc(E.ZH[o.role] || '') + '</b>' + (o.word ? '<small>' + esc(o.word) + '</small>' : '') + '</div>';
  }
  function hasLive() { var L = ls('warmth.undercover.live'); return L && L.s && L.s.phase !== 'over' && Date.now() - (L.at || 0) < 6 * 3600000 ? L : null; }

  function lobbyHtml() {
    var dd = WD.daily(), live = hasLive(), M = E.MODES;
    var modes = E.ORDER.map(function (id) { var m = M[id]; return '<button type="button" class="uc-mode" data-a="mode" data-v="' + id + '"><span class="uc-mcode">' + m.code + '</span><b>' + m.zh + '</b><small>' + m.min + '–' + m.max + ' 人</small><p>' + esc(m.note) + '</p></button>'; }).join('');
    var tile = function (a, icon, t, s, dis) { return '<button type="button" class="uc-tile' + (dis ? ' dis' : '') + '" data-a="' + a + '"' + (dis ? ' aria-disabled="true"' : '') + '>' + ic(icon) + '<b>' + t + '</b><small>' + s + '</small></button>'; };
    return '<div class="uc-lobby">' + topbar('誰是臥底', '餘溫桌遊俱樂部・WARMTH GAME CLUB', '<button type="button" class="uc-ib" data-a="settings" aria-label="設定">' + ic('gear') + '</button>') +
      '<section class="uc-hero"><div class="uc-fan" aria-hidden="true"><div class="uc-fc c1">' + face('back') + '</div><div class="uc-fc c2">' + face('back') + '</div><div class="uc-fc c3">' + face('front', { word: '？', label: '你的詞語' }) + '</div></div>' +
      '<div class="uc-herotxt"><span class="uc-kick">UNDERCOVER</span><h1>誰是臥底</h1><p>一個詞，一張臉，一句謊。<br>和你的角色們圍著圓桌，找出拿到不一樣詞語的人。</p></div></section>' +
      '<div class="uc-cta"><button type="button" class="uc-btn primary big" data-a="quick">' + ic('play') + '<span><b>快速開局</b><small>和 AI 角色開一局（推薦 6–8 人）</small></span></button>' +
      '<button type="button" class="uc-btn big" data-a="create">' + ic('door') + '<span><b>創建房間</b><small>自己選模式、人數、詞語主題</small></span></button>' +
      (live ? '<button type="button" class="uc-btn big gold" data-a="resume">' + ic('replay') + '<span><b>繼續上一局</b><small>' + esc((M[live.room.mode] || M.classic).zh) + '・第 ' + live.s.round + ' 輪</small></span></button>' : '') + '</div>' +
      '<button type="button" class="uc-daily" data-a="daily">' + ic('calendar') + '<span>今日主題<b>' + esc(dd.zh) + '</b><small>' + esc(WD.LV[dd.lv] || '') + '</small></span>' + ic('play') + '</button>' +
      '<h2 class="uc-h2">遊戲模式</h2><div class="uc-modes">' + modes + '</div>' +
      '<h2 class="uc-h2">俱樂部</h2><div class="uc-tiles">' +
      tile('friends', 'users', '好友房間', '線上連線還沒開放', true) + tile('watch', 'robot', 'AI 專屬房', '只有 AI 角色，你在旁邊看') + tile('rules', 'book', '玩法說明', '規則、身份、模式') +
      tile('workshop', 'edit', '詞庫工坊', '加入自己的詞組') + tile('rank', 'trophy', '排行榜', '本機戰績') + tile('records', 'replay', '歷史戰績', '最近 60 局') + tile('shop', 'palette', '主題商店', '六款牌桌主題') +
      '</div><p class="uc-fine">詞庫目前 ' + WD.total() + ' 組（正式目標 3,000 組）。' + (DATA.loaded ? (DATA.llm ? '已接上語言模型：AI 會用自己的話描述。' : '沒有可用的語言模型：AI 用詞庫裡的提示描述。') : '') + '主題只改變美術、音效與動畫，不提供任何情報或優勢。</p></div>';
  }

  // 房間（等待畫面）
  var EDIT = null;
  function chips(k, opts, cur) { return '<div class="uc-chips">' + opts.map(function (o) { return '<button type="button" class="uc-chip" data-a="set" data-k="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (String(cur) === String(o[0])) + '">' + o[1] + '</button>'; }).join('') + '</div>'; }
  function tgl(k, label, sub, on, dis) { return '<label class="uc-tgl' + (dis ? ' dis' : '') + '"><span><b>' + label + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><input type="checkbox" data-a="tgl" data-k="' + k + '"' + (on ? ' checked' : '') + (dis ? ' disabled' : '') + '><i></i></label>'; }
  function roomHtml() {
    var R = EDIT, M = E.MODES[R.mode], spectate = !!R.spectate;
    var c = E.counts(R.n, R.mode, rulesOf(R)) || { civ: 0, spy: 0, blank: 0 };
    var seats = [], n = R.n, picks = R.seats || [];
    for (var i = 0; i < n; i++) {
      if (i === 0 && !spectate) { seats.push('<div class="uc-rseat me">' + avatar({ kind: 'me', name: '你' }) + '<b>你</b><small>房主</small></div>'); continue; }
      var k = spectate ? i : i - 1, id = picks[k] || '', p = null;
      if (id) p = DATA.chars.filter(function (x) { return x.id === id; })[0] || (/^guest_/.test(id) ? guest(+id.replace('guest_', '')) : null);
      seats.push(p ? '<button type="button" class="uc-rseat" data-a="seat" data-i="' + k + '">' + avatar(p) + '<b>' + esc(p.name) + '</b><small>' + esc(personaZh(p.persona)) + '・就緒</small></button>'
        : '<button type="button" class="uc-rseat empty" data-a="seat" data-i="' + k + '">' + '<span class="uc-av add">' + ic('plus') + '</span><b>' + (R.auto ? '自動補位' : '空位') + '</b><small>邀請角色</small></button>');
    }
    var cats = [['random', '隨機'], ['daily', '今日主題']].concat(WD.CATS.filter(function (x) { return WD.count({ cat: x.key }); }).map(function (x) { return [x.key, x.zh]; }));
    if (CUSTOM.length) cats.push(['custom', '我的詞庫']);
    var counts = R.mode === 'sync' ? '<div class="uc-counts"><span class="civ"><b>' + n + '</b>全員同一個詞</span></div>' : R.mode === 'allspy' ? '<div class="uc-counts"><span class="spy"><b>' + n + '</b>每人不同的詞</span></div>' :
      '<div class="uc-counts"><span class="civ"><b>' + c.civ + '</b>平民</span><span class="spy"><b>' + c.spy + '</b>臥底' + (R.mode !== 'blank' ? '<i><button type="button" data-a="cnt" data-k="spy" data-v="-1" aria-label="少一個臥底">' + ic('minus') + '</button><button type="button" data-a="cnt" data-k="spy" data-v="1" aria-label="多一個臥底">' + ic('plus') + '</button></i>' : '') + '</span><span class="blank"><b>' + c.blank + '</b>白板</span></div>';
    return '<div class="uc-room">' + topbar('秘密集會', '房號 ' + esc(R.code) + '・' + M.code + ' ' + M.zh + (spectate ? '・AI 專屬房' : ''), '<button type="button" class="uc-ib" data-a="settings" aria-label="設定">' + ic('gear') + '</button>') +
      '<div class="uc-roomgrid"><section class="uc-card"><h3>模式</h3>' + chips('mode', E.ORDER.map(function (id) { return [id, E.MODES[id].zh]; }), R.mode) + '<p class="uc-note">' + esc(M.note) + '</p>' +
      '<h3>人數 <em>' + n + ' 人</em></h3><div class="uc-step"><button type="button" class="uc-ib" data-a="n" data-v="-1" aria-label="少一人">' + ic('minus') + '</button><input type="range" min="' + M.min + '" max="' + M.max + '" value="' + n + '" data-a="nr" aria-label="人數"><button type="button" class="uc-ib" data-a="n" data-v="1" aria-label="多一人">' + ic('plus') + '</button></div>' + counts +
      (R.mode !== 'sync' && R.mode !== 'allspy' && R.mode !== 'blank' ? tgl('blank', '白板', '沒有詞的人，獨立陣營；關掉時由平民補上', R.blank) : '') +
      '</section><section class="uc-card"><h3>座位 <em>' + (spectate ? '全部是 AI' : '你＋' + (n - 1) + ' 位') + '</em></h3><div class="uc-rseats">' + seats.join('') + '</div>' + tgl('auto', '自動補位', '空位自動請你的角色（不夠時請俱樂部的常客）', R.auto) + '</section>' +
      '<section class="uc-card"><h3>詞語主題</h3>' + chips('cat', cats, R.cat) + '<h3>難度</h3>' + chips('lv', [['mix', '混合'], ['1', '簡單'], ['2', '普通'], ['3', '困難'], ['4', '專家']], R.lv) +
      '<h3>發言時間</h3>' + chips('speak', [['10', '10 秒'], ['20', '20 秒'], ['30', '30 秒'], ['60', '60 秒'], ['0', '不限']], R.speak) +
      (R.mode !== 'flash' && R.mode !== 'sync' ? tgl('talk', '自由討論', '描述完可以自由發言，再投票', R.talk) + (R.talk ? chips('talkSec', [['30', '30 秒'], ['60', '60 秒'], ['90', '90 秒'], ['0', '不限']], R.talkSec) : '') : '') +
      (R.mode === 'allspy' || R.mode === 'sync' ? '<h3>回合數</h3>' + chips('rounds', [['2', '2 輪'], ['3', '3 輪'], ['4', '4 輪'], ['5', '5 輪']], R.rounds) : '') +
      '</section><section class="uc-card"><h3>AI 難度</h3>' + chips('ailv', [['1', 'LV1'], ['2', 'LV2'], ['3', 'LV3'], ['4', 'LV4'], ['5', 'LV5'], ['6', 'LV6 人格原生'], ['mix', '混合']], R.ailv) +
      '<p class="uc-note">難度只改變推理能力與失誤率；每位 AI 都只看得到自己的詞、公開發言與公開票型，最高難度也不會偷看。</p>' +
      (R.mode !== 'sync' ? tgl('reveal', '出局公開身份', '被投出去的人翻開身份牌', R.reveal, R.mode === 'allspy') + tgl('open', '公開票型', '開票時看得到誰投給誰（關掉只公開票數）', R.open) : '') +
      (R.mode !== 'sync' && R.mode !== 'allspy' ? tgl('blankGuess', '白板猜詞', '白板出局時可以猜平民的詞，猜中就翻盤', R.blankGuess || R.mode === 'blank', R.mode === 'blank') : '') +
      tgl('voice', '角色語音', '角色描述時用自己的聲音說出來', R.voice) + '</section></div>' +
      '<div class="uc-roomfoot"><button type="button" class="uc-btn primary big" data-a="start">' + ic(spectate ? 'eye' : 'play') + '<span><b>' + (spectate ? '開始觀戰' : '開始秘密集會') + '</b><small>' + n + ' 人・' + M.zh + '</small></span></button></div></div>';
  }
  function seatSheet(k) {
    var R = EDIT, picked = {}; (R.seats || []).forEach(function (id) { if (id) picked[id] = 1; });
    var cur = (R.seats || [])[k] || '';
    var rows = DATA.chars.map(function (c) { return '<button type="button" class="uc-pick' + (c.id === cur ? ' on' : '') + '" data-a="pick" data-v="' + esc(c.id) + '"' + (picked[c.id] && c.id !== cur ? ' disabled' : '') + '>' + avatar(c) + '<b>' + esc(c.name) + '</b><small>' + esc(personaZh(c.persona)) + '</small></button>'; }).join('');
    var gs = GUESTS.map(function (g, i) { var id = 'guest_' + i; return '<button type="button" class="uc-pick' + (id === cur ? ' on' : '') + '" data-a="pick" data-v="' + id + '"' + (picked[id] && id !== cur ? ' disabled' : '') + '>' + avatar({ name: g[0] }) + '<b>' + g[0] + '</b><small>' + personaZh(g[1]) + '・常客</small></button>'; }).join('');
    openSheet('<h3>邀請入座</h3>' + (rows ? '<h4>你的角色</h4><div class="uc-picks">' + rows + '</div>' : '<p class="uc-note">還沒有自己的角色，可以先請俱樂部的常客。</p>') + '<h4>俱樂部常客</h4><div class="uc-picks">' + gs + '</div><div class="uc-sheetfoot"><button type="button" class="uc-btn" data-a="pick" data-v="">' + ic('trash') + '<span>空出這個座位</span></button></div>', function (a, b) {
      if (a !== 'pick') return;
      R.seats = R.seats || []; R.seats[k] = b.getAttribute('data-v') || ''; closeSheet(); draw();
    });
  }

  function rulesHtml() {
    var M = E.MODES, T = E.TABLE;
    var rows = Object.keys(T).map(function (n) { return '<tr><td>' + n + '</td><td>' + T[n][0] + '</td><td>' + T[n][1] + '</td><td>' + T[n][2] + '</td></tr>'; }).join('');
    return '<div class="uc-doc">' + topbar('玩法說明', '誰是臥底 UNDERCOVER') + '<article>' +
      '<h2>一局怎麼玩</h2><ol><li><b>秘密發詞</b>：每人拿到一張詞語卡，只有自己看得到。平民拿到同一個詞，臥底拿到相近但不同的詞，白板什麼都沒有。經典模式不會告訴你是平民還是臥底。</li>' +
      '<li><b>輪流描述</b>：依座位順序，每人用一句話描述自己的詞。不能說出詞語、詞裡連續的兩個字、諧音、拼音或外語翻譯。</li>' +
      '<li><b>自由討論</b>：說說你懷疑誰、為什麼。</li><li><b>匿名投票</b>：大家同時投票，投完才一起開票；投票時別人只看得到誰已經投了。</li>' +
      '<li><b>出局</b>：最高票的人出局。平票時，平票的人各再說一句，其他人重投；再平票就這輪沒有人出局。</li><li><b>檢查勝負</b>，沒分出勝負就進入下一輪。</li></ol>' +
      '<h2>勝利條件</h2><ul><li><b class="t-civ">平民</b>：臥底與白板全部出局。</li><li><b class="t-spy">臥底</b>：存活的臥底人數 ≥ 其他存活者。</li><li><b class="t-blank">白板</b>：活到最後兩人；或開啟「白板猜詞」時，出局後猜中平民的詞。</li></ul>' +
      '<h2>人數配比</h2><table class="uc-tbl"><thead><tr><th>人數</th><th>平民</th><th>臥底</th><th>白板</th></tr></thead><tbody>' + rows + '</tbody></table><p class="uc-note">關掉白板時由平民補上。房間裡可以自訂臥底人數。</p>' +
      '<h2>模式</h2><ul>' + E.ORDER.map(function (id) { var m = M[id]; return '<li><b>' + m.code + ' ' + m.zh + '</b>（' + m.min + '–' + m.max + ' 人）：' + esc(m.note) + '</li>'; }).join('') + '</ul>' +
      '<h2>AI 角色</h2><p>十二種人格（傲嬌、三無、腹黑、元氣、天然呆、冰山、電波、毒舌、溫柔、小惡魔、偵探系、害羞系），難度 LV1–LV6。每位 AI 都用自己獨立的情境：只有自己的詞、公開的描述與投票、規則；從不讀別人的詞或身份，最高難度也一樣。</p>' +
      '<h2>稱號</h2><ul><li><b>人間測謊儀</b>：第一輪就投中臥底或白板。</li><li><b>完美偽裝</b>：當臥底贏了，整局最多只被投過一票。</li><li><b>空白奇蹟</b>：當白板贏了。</li><li><b>邏輯怪物</b>：投了兩次以上，每一票都投中。</li>' +
      '<li><b>一句封神</b>：平票加賽後活了下來。</li><li><b>全場焦點</b>：整局被投最多票（至少三票）卻活到最後。</li><li><b>千面幻影</b>：身份失序裡身份換過之後還贏了。</li><li><b>名偵探</b>：討論時第一個點名真正的臥底，而且平民贏了。</li></ul>' +
      '<p class="uc-note">付費項目（之後的主題商店）只改變外觀，不會讓你看到別人的身份，也不會影響投票。</p></article></div>';
  }

  function workshopHtml() {
    var rows = CUSTOM.map(function (p, i) { return '<div class="uc-wrow"><b>' + esc(p.a) + '</b><span>／</span><b>' + esc(p.b) + '</b><small>' + esc(WD.LV[p.lv] || '') + ((p.s && p.s.length) || (p.ca && p.ca.length) ? '・有提示' : '・沒有提示') + '</small><button type="button" class="uc-ib" data-a="wdel" data-i="' + i + '" aria-label="刪除">' + ic('trash') + '</button></div>'; }).join('');
    var stats = WD.CATS.map(function (c) { var n = WD.count({ cat: c.key }); return '<div class="uc-wstat"><b>' + esc(c.zh) + '</b><span class="bar"><i style="width:' + Math.min(100, Math.round(n / c.goal * 100)) + '%"></i></span><small>' + n + ' / ' + c.goal + '</small></div>'; }).join('');
    return '<div class="uc-doc">' + topbar('詞庫工坊', '自己的詞組，只存在這台裝置') + '<article>' +
      '<h2>新增詞組</h2><div class="uc-wform"><input id="wa" maxlength="12" placeholder="詞語 A（例：牛奶）"><input id="wb" maxlength="12" placeholder="詞語 B（例：豆漿）">' +
      '<select id="wl"><option value="1">簡單</option><option value="2" selected>普通</option><option value="3">困難</option><option value="4">專家</option></select>' +
      '<textarea id="ws" rows="2" placeholder="兩個詞都適用的提示（選填，用逗號分開）"></textarea><textarea id="wca" rows="2" placeholder="只適用 A 的提示（選填）"></textarea><textarea id="wcb" rows="2" placeholder="只適用 B 的提示（選填）"></textarea>' +
      '<button type="button" class="uc-btn primary" data-a="wadd">' + ic('plus') + '<span>加入我的詞庫</span></button></div>' +
      '<p class="uc-note">提示是 AI 在沒有語言模型時用來描述的句子；不填的話，AI 只能說得很籠統。開房時「詞語主題」選「我的詞庫」就會用這些詞。</p>' +
      '<h2>我的詞庫 <em>' + CUSTOM.length + ' 組</em></h2>' + (rows || '<p class="uc-note">還沒有自己的詞組。</p>') +
      '<h2>內建詞庫 <em>' + WD.total() + ' 組</em></h2><p class="uc-note">為了不劇透，這裡只顯示數量。正式目標是十四大類共 3,000 組。</p><div class="uc-wstats">' + stats + '</div></article></div>';
  }
  function recordsHtml() {
    var rows = HIST.map(function (h, i) { return '<button type="button" class="uc-hist ' + (h.win ? 'win' : h.win === false ? 'lose' : '') + '" data-a="hist" data-i="' + i + '"><b>' + (h.win ? '勝' : h.win === false ? '敗' : '觀') + '</b><span><em>' + esc((E.MODES[h.mode] || {}).zh || '') + '・' + h.n + ' 人・' + esc(h.civWord || '') + (h.spyWord ? '／' + esc(h.spyWord) : '') + '</em><small>' + fmtDate(h.at) + (h.role ? '・你是' + esc(E.ZH[h.role] || '') : '') + (h.titles && h.titles.length ? '・' + esc(h.titles.join('、')) : '') + '</small></span></button>'; }).join('');
    var t = Object.keys(ST.titles || {});
    return '<div class="uc-doc">' + topbar('歷史戰績', ST.games + ' 局・' + ST.wins + ' 勝') + '<article>' +
      '<div class="uc-kpis"><span><b>' + ST.games + '</b>總局數</span><span><b>' + (ST.games ? Math.round(ST.wins / ST.games * 100) : 0) + '%</b>勝率</span>' +
      ['civ', 'spy', 'blank'].map(function (r) { var x = ST.byRole[r] || [0, 0]; return '<span class="t-' + r + '"><b>' + x[1] + '/' + x[0] + '</b>' + E.ZH[r] + '勝場</span>'; }).join('') + '</div>' +
      '<h2>稱號</h2><div class="uc-titles">' + ['人間測謊儀', '完美偽裝', '空白奇蹟', '邏輯怪物', '一句封神', '全場焦點', '千面幻影', '名偵探'].map(function (x) { return '<span class="' + (ST.titles[x] ? 'on' : '') + '">' + ic('star') + x + (ST.titles[x] ? '<small>×' + ST.titles[x] + '</small>' : '') + '</span>'; }).join('') + '</div>' +
      '<h2>最近的對局</h2>' + (rows || '<p class="uc-note">還沒有對局紀錄。</p>') + (t.length ? '' : '') + '</article></div>';
  }
  function rankHtml() {
    var M = {};
    HIST.forEach(function (h) { (h.people || []).forEach(function (p) { var k = p.id; var o = M[k] || (M[k] = { name: p.name, avatar: p.avatar, kind: p.kind, g: 0, w: 0 }); o.g++; if (p.win) o.w++; o.name = p.name; }); });
    var list = Object.keys(M).map(function (k) { return M[k]; }).filter(function (o) { return o.g >= 1; }).sort(function (a, b) { return b.w - a.w || (b.w / b.g) - (a.w / a.g) || b.g - a.g; }).slice(0, 20);
    var rows = list.map(function (o, i) { return '<div class="uc-rank' + (o.kind === 'me' ? ' me' : '') + '"><em>' + (i + 1) + '</em>' + avatar(o) + '<b>' + esc(o.name) + '</b><small>' + o.w + ' 勝／' + o.g + ' 局・' + Math.round(o.w / o.g * 100) + '%</small></div>'; }).join('');
    return '<div class="uc-doc">' + topbar('排行榜', '本機戰績：你和你的角色們') + '<article>' + (rows || '<p class="uc-note">打完一局之後，這裡會出現你和角色們的勝場。</p>') + '<p class="uc-note">線上排行要等連線功能開放；現在只統計這台裝置上的對局。</p></article></div>';
  }
  function shopHtml() {
    var A = ART(), list = A && A.THEMES ? A.THEMES : [{ id: 'midnight', name: '午夜假面', en: 'MIDNIGHT MASQUERADE', tag: '', price: 0 }];
    var cards = list.map(function (t) {
      var on = SET.theme === t.id, back = '', front = '';
      try { back = A ? A.back(t.id) : face('back'); front = A ? A.front({ word: '月光', themeId: t.id }) : ''; } catch (e) { back = face('back'); }
      return '<div class="uc-theme' + (on ? ' on' : '') + '"><div class="uc-tprev"><div class="uc-tc">' + back + '</div><div class="uc-tc f">' + front + '</div></div><b>' + esc(t.name) + '</b><small>' + esc(t.en || '') + '</small><p>' + esc(t.tag || '') + '</p>' +
        '<button type="button" class="uc-btn' + (on ? '' : ' primary') + '" data-a="theme" data-v="' + esc(t.id) + '"' + (on ? ' disabled' : '') + '>' + (on ? '使用中' : t.price ? '試用' : '套用') + '</button></div>';
    }).join('');
    return '<div class="uc-doc">' + topbar('主題商店', '六款牌桌主題') + '<article><p class="uc-note">主題只改變卡背、桌布、配色與動畫，所有人的卡背永遠一模一樣，不提供任何情報或優勢。商店還沒開放購買，所有主題暫時免費試用。</p><div class="uc-themes">' + cards + '</div></article></div>';
  }
  function histSheet(i) {
    var h = HIST[i]; if (!h) return;
    var ppl = (h.people || []).map(function (p) { return '<div class="uc-hp">' + avatar(p) + '<b>' + esc(p.name) + '</b><small class="t-' + esc(p.role) + '">' + esc(E.ZH[p.role] || '') + (p.word ? '・' + esc(p.word) : '') + (p.out ? '・第 ' + p.out + ' 輪出局' : '・存活') + '</small></div>'; }).join('');
    openSheet('<h3>' + esc((E.MODES[h.mode] || {}).zh || '') + '・' + fmtDate(h.at) + '</h3><p class="uc-note">平民詞：' + esc(h.civWord || '—') + (h.spyWord ? '｜臥底詞：' + esc(h.spyWord) : '') + '｜' + h.rounds + ' 輪・' + fmtDur(h.dur || 0) + '</p><div class="uc-hps">' + ppl + '</div><div class="uc-sheetfoot"><button type="button" class="uc-btn" data-a="__close">關閉</button></div>', function () {});
  }
  function settingsSheet() {
    var A = ART();
    openSheet('<h3>設定</h3>' +
      '<h4>動畫</h4>' + chips('anim', [['full', '完整'], ['short', '精簡'], ['off', '關閉']], SET.anim) + tgl('noFlash', '不要閃光', '取消全螢幕的亮光效果', SET.noFlash) +
      '<h4>聲音</h4>' + tgl('sfx', '音效', '', SET.sfx) + '<label class="uc-range"><span>音效音量</span><input type="range" min="0" max="100" value="' + Math.round(SET.vol * 100) + '" data-a="vol" data-k="vol"></label>' +
      tgl('amb', '背景音', '午夜酒廊的環境音', SET.amb) + '<label class="uc-range"><span>背景音量</span><input type="range" min="0" max="100" value="' + Math.round(SET.ambVol * 100) + '" data-a="vol" data-k="ambVol"></label>' +
      tgl('voice', '角色語音', '角色描述時說出來（有設定聲音的角色用自己的聲音）', SET.voice) + tgl('haptics', '震動', '', SET.haptics) +
      '<h4>AI 描述</h4>' + chips('ai', [['auto', '有模型就用模型'], ['quick', '快速（詞庫提示）']], SET.ai) +
      '<p class="uc-note">' + (DATA.llm ? '現在有可用的語言模型。' : '現在沒有可用的語言模型，AI 會用詞庫提示描述。') + '</p>' +
      (A && A.THEMES ? '<h4>主題</h4>' + chips('theme', A.THEMES.map(function (t) { return [t.id, t.name]; }), SET.theme) : '') +
      '<div class="uc-sheetfoot"><button type="button" class="uc-btn primary" data-a="__close">完成</button></div>', function () {}, { cls: 'set' });
  }
  sheetWrap.addEventListener('change', function (e) {
    var t = e.target;
    if (t.getAttribute('data-a') === 'tgl' && sheetWrap.querySelector('.uc-sheet.set')) { SET[t.getAttribute('data-k')] = !!t.checked; saveSet(); if (S.run && !S.run.ended) amb(true); if (!SET.voice) stopSay(); }
  });
  sheetWrap.addEventListener('input', function (e) {
    var t = e.target;
    if (t.getAttribute('data-a') === 'vol') { SET[t.getAttribute('data-k')] = clamp(+t.value / 100, 0, 1); saveSet(); }
  });

  // ───────── 底部面板（sheet） ─────────
  var sheetCb = null, sheetLock = false;
  function openSheet(html, cb, o) {
    o = o || {};
    sheetLock = !!o.lock;
    sheetWrap.innerHTML = '<div class="uc-scrim"' + (o.lock ? '' : ' data-a="__close"') + '></div><div class="uc-sheet' + (o.cls ? ' ' + o.cls : '') + '" role="dialog" aria-modal="true">' + html + '</div>';
    sheetWrap.hidden = false; sheetCb = cb;
    requestAnimationFrame(function () { sheetWrap.classList.add('on'); });
    return sheetWrap.querySelector('.uc-sheet');
  }
  function closeSheet() {
    if (sheetWrap.hidden) return;
    sheetWrap.classList.remove('on'); sheetCb = null; sheetLock = false;
    setTimeout(function () { if (!sheetWrap.classList.contains('on')) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; } }, 260);
  }
  sheetWrap.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    var a = b.getAttribute('data-a');
    if (a === '__close') { var cb0 = sheetCb; closeSheet(); if (cb0) cb0('__close'); return; }
    if (a === 'set' && sheetWrap.querySelector('.uc-sheet.set')) {
      var k = b.getAttribute('data-k'), v = b.getAttribute('data-v');
      SET[k] = v; saveSet(); sfx('tap');
      $$('.uc-chip[data-k="' + k + '"]', sheetWrap).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      if (S.screen === 'shop' || S.screen === 'lobby') draw();
      if (S.run) { renderTableCards(); }
      return;
    }
    if (sheetCb) { sfx('tap'); sheetCb(a, b); }
  });

  // ═════════════════════════ 對局 ═════════════════════════
  function startRun(room, resume) {
    endRun();
    var spectate = !!room.spectate;
    var seats = resume ? resume.seats.map(function (p) { if (p.kind !== 'me') p.prof = p.prof || AI.profile(p.persona || 'gentle', p.lv || 3, hash(p.id)); return p; }) : seatsFor(room, spectate);
    // 你不一定坐在 0 號：把你放在隨機的座位，發言順序比較自然
    if (!resume && !spectate) { var k = Math.floor(Math.random() * seats.length); var me = seats.shift(); seats.splice(k, 0, me); }
    var human = spectate ? -1 : seats.map(function (p) { return p.kind; }).indexOf('me');
    var n = seats.length, s;
    if (resume) s = resume.s;
    else {
      var seed = (Math.random() * 4294967296) >>> 0, rnd = Math.random;
      var draw0, words = null, pool = [], cat = room.cat, lv = room.lv === 'mix' ? 0 : +room.lv;
      if (room.mode === 'allspy') { var g = WD.group(rnd, n, { cat: cat === 'custom' || cat === 'random' ? '' : cat }); draw0 = g.pair; words = g.words; }
      else draw0 = WD.draw(rnd, { cat: cat, lv: lv, avoid: RECENT, custom: CUSTOM });
      if (room.mode === 'chaos') for (var j = 0; j < 4; j++) pool.push(WD.draw(rnd, { cat: cat, lv: lv, avoid: RECENT.concat([draw0.key]), custom: CUSTOM }));
      s = E.create({ n: n, mode: room.mode, rules: rulesOf(room), seed: seed, pair: draw0, words: words, pool: pool });
      RECENT = [draw0.key].concat(RECENT.filter(function (x) { return x !== draw0.key; })).slice(0, 80); ls('warmth.undercover.recent', RECENT);
    }
    var run = { room: room, seats: seats, spectate: spectate, human: human, s: s, timers: [], queue: [], playing: false, t0: Date.now() - (resume ? resume.elapsed || 0 : 0), speed: 1, paused: false, ended: false,
      notes: resume ? resume.notes || { text: '', tags: {} } : { text: '', tags: {} }, fxUntil: 0, dealt: !!resume, seen: resume ? resume.seen || 0 : 0, sel: -1, key: '', voteKey: '', talkKey: '', firstAcc: resume ? resume.firstAcc || {} : {}, emote: {} };
    S.run = run; S.screen = 'table'; root.setAttribute('data-screen', 'table');
    closeSheet();
    if (resume && resume.lines) run.lines = resume.lines.slice(-160);
    tableShell(); layout(); renderAll(); renderPanel();
    amb(true);
    if (!resume) { ST.modes[room.mode] = (ST.modes[room.mode] || 0) + 1; saveSt(); dealIn(); }
    else { toast('接著上一局繼續'); later(schedule, 400); }
  }
  function endRun() {
    var r = S.run; if (!r) return;
    r.ended = true; clearAll(r); stopSay(); amb(false);
    var F = FX(); try { if (F && F.cancel) F.cancel(); } catch (e) { /* 略過 */ }
    if (r.s.phase !== 'over' && !r.spectate) saveLive(); else ls('warmth.undercover.live', null);
    S.run = null;
  }
  function saveLive() {
    var r = S.run; if (!r || r.spectate || r.s.phase === 'over') return;
    ls('warmth.undercover.live', { s: r.s, seats: r.seats.map(function (p) { var o = Object.assign({}, p); delete o._x; delete o._y; return o; }), room: r.room, notes: r.notes, elapsed: Date.now() - r.t0, seen: r.seen, firstAcc: r.firstAcc, lines: (r.lines || []).slice(-160), at: Date.now() });
  }
  function clearAll(r) { r.timers.forEach(clearTimeout); r.timers = []; clearInterval(r.tick); r.tick = 0; }
  function later(fn, ms) {
    var r = S.run; if (!r) return 0;
    var t = setTimeout(function () { var i = r.timers.indexOf(t); if (i >= 0) r.timers.splice(i, 1); if (S.run === r && !r.ended && !r.paused) fn(); }, Math.max(0, ms / (r.speed || 1)));
    r.timers.push(t); return t;
  }
  function wait(ms) { return new Promise(function (res) { var r = S.run; if (!r) return res(); var t = setTimeout(function () { var i = r.timers.indexOf(t); if (i >= 0) r.timers.splice(i, 1); res(); }, Math.max(0, ms / (r.speed || 1))); r.timers.push(t); }); }
  function nameOf(i) { var r = S.run; if (!r || i == null || i < 0 || !r.seats[i]) return ''; return i === r.human ? '你' : r.seats[i].name; }
  function tagOf(i) { return (i + 1) + '號'; }
  function who(i) { return tagOf(i) + ' ' + nameOf(i); }
  function myView() { var r = S.run; return E.view(r.s, r.human); }
  // 畫面用的局面：規則引擎一次可能往前跑好幾步（投完最後一票就直接開票、出局、進下一輪），
  // 畫面跟著事件動畫一步步更新這份副本，佇列播完再和引擎對齊——開票動畫還沒播完，不會先看到誰出局。
  function dv() { var r = S.run; if (!r) return null; if (!r.dv) r.dv = E.view(r.s, r.human); return r.dv; }
  function resync() { var r = S.run; if (r) r.dv = E.view(r.s, r.human); }
  function reduce(v, e) {
    switch (e.t) {
      case 'round': v.round = e.round; v.phase = 'speak'; v.vote = null; v.pk = null; v.guess = null; v.actor = -1; break;
      case 'turn': v.actor = e.seat; v.phase = e.ctx === 'pk' ? 'pk' : e.ctx === 'guess' ? 'guess' : 'speak'; if (e.ctx === 'guess') v.guess = { seat: e.seat }; break;
      case 'say': v.speeches.push({ seat: e.seat, text: e.text, kind: e.kind, round: e.round }); if (e.kind === 'talk') v.talkN[e.seat] = (v.talkN[e.seat] || 0) + 1; break;
      case 'phase':
        v.phase = e.phase; v.actor = -1;
        if (e.phase === 'vote') v.vote = { stage: e.stage, voters: (e.voters || []).slice(), cands: (e.cands || []).slice(), done: [] };
        if (e.phase === 'talk') v.talkN = {};
        break;
      case 'voted': if (v.vote && v.vote.done.indexOf(e.seat) < 0) v.vote.done.push(e.seat); break;
      case 'tie': v.vote = null; v.phase = 'pk'; v.pk = { seats: e.seats.slice(), turn: 0 }; break;
      case 'none': v.vote = null; break;
      case 'out': { var sv = v.seats[e.seat]; if (sv) { sv.alive = false; sv.outRound = e.round; if (e.role) sv.role = e.role; if (e.word) sv.word = e.word; } v.vote = null; break; }
      case 'sync': v.team = e.team; break;
      case 'over': return E.view(S.run.s, S.run.human);
    }
    return v;
  }
  function god() { var r = S.run; return r && r.spectate && SET.god; }

  // ───────── 牌桌骨架 ─────────
  function tableShell() {
    var r = S.run, M = E.MODES[r.s.mode];
    view.innerHTML = '<div class="uc-game' + (r.spectate ? ' spec' : '') + '">' +
      '<header class="uc-gbar"><button type="button" class="uc-ib" data-a="leave" aria-label="離開">' + ic('back') + '</button>' +
      '<div class="uc-gtt"><b class="uc-round">ROUND 1</b><small class="uc-phase">' + esc(M.zh) + '</small></div>' +
      '<div class="uc-timer" hidden><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.5"/><circle class="p" cx="18" cy="18" r="15.5"/></svg><b>30</b></div>' +
      '<button type="button" class="uc-ib" data-a="settings" aria-label="設定">' + ic('gear') + '</button></header>' +
      '<aside class="uc-plist" aria-label="玩家"></aside>' +
      '<section class="uc-stage" aria-label="圓桌"><div class="uc-glow" aria-hidden="true"></div>' +
      '<div class="uc-tablewrap" aria-hidden="true"><div class="uc-disc"><div class="uc-cloth"></div><div class="uc-deck"><i></i><i></i><i></i></div><div class="uc-tcards"></div></div><div class="uc-rim"></div></div>' +
      '<div class="uc-center"></div><div class="uc-seats"></div><div class="uc-fxhost"></div></section>' +
      '<section class="uc-panel"><nav class="uc-tabs" role="tablist">' +
      [['log', 'chat', '發言紀錄'], ['rules', 'book', '遊戲規則'], ['notes', 'note', '個人筆記'], ['emote', 'smile', '快捷表情']].map(function (t) { return '<button type="button" role="tab" data-a="tab" data-v="' + t[0] + '" aria-selected="' + (S.tab === t[0]) + '">' + ic(t[1]) + '<span>' + t[2] + '</span></button>'; }).join('') +
      '</nav><div class="uc-pbody"></div></section>' +
      '<footer class="uc-act"></footer>' +
      '<div class="uc-mycard" hidden></div></div>';
    var A = ART(); var cl = $('.uc-cloth');
    try { if (A && A.table) cl.innerHTML = A.table(SET.theme); } catch (e) { /* 略過 */ }
    renderTableCards();
  }
  /** 桌上的身份牌（背面朝上；出局公開身份時翻開）。hold：結算時先全部蓋著，再一張張翻 */
  function cardFront(i) {
    var r = S.run, v = dv(), sv = v.seats[i], role = sv.role || (god() ? r.s.seats[i].role : ''), word = sv.word || (god() ? r.s.seats[i].word : '');
    return role ? face('role', { role: r.s.mode === 'allspy' ? 'spy' : role, word: r.s.mode === 'allspy' || v.phase === 'over' ? word : '' }) : face('back');
  }
  function renderTableCards(hold) {
    var r = S.run; if (!r) return;
    var box = $('.uc-tcards'); if (!box) return;
    var A = ART(), cl = $('.uc-cloth'); try { if (A && A.table && cl) cl.innerHTML = A.table(SET.theme); } catch (e) { /* 略過 */ }
    var v = dv(), h = '', back = face('back');
    r.seats.forEach(function (p, i) {
      var sv = v.seats[i], flip = !!(sv.role && (!sv.alive || (v.phase === 'over' && !hold)));
      if (hold && sv.alive) flip = false;
      h += '<div class="uc-tcard' + (r.dealt ? ' on' : '') + (flip ? ' flip' : '') + '" data-i="' + i + '"><div class="uc-tc3"><div class="b">' + back + '</div><div class="f">' + cardFront(i) + '</div></div></div>';
    });
    box.innerHTML = h;
    var st = $('.uc-stage'); if (st) st.classList.toggle('dealt', !!r.dealt);
    layoutCards();
  }
  function flipCard(i, delay) {
    var el = $('.uc-tcard[data-i="' + i + '"]'); if (!el || el.classList.contains('flip')) return;
    var f = el.querySelector('.f'); if (f) f.innerHTML = cardFront(i);
    setTimeout(function () { el.classList.add('flip', 'hop'); }, delay || 0);
  }
  function seatOrder() { var r = S.run, n = r.seats.length, base = r.human >= 0 ? r.human : 0, out = []; for (var k = 0; k < n; k++) out.push((base + k) % n); return out; }
  // 桌面：.uc-tablewrap 的 transform 是 perspective(1500px) rotateX(56deg)（undercover.css），這裡用同樣的數字把桌邊的點投影到螢幕上放座位
  var TILT = 56 * Math.PI / 180, PD = 1500, SIN = Math.sin(TILT), COS = Math.cos(TILT);
  var GEO = null;
  function proj(x, y) { var k = PD / (PD - y * SIN); return { x: GEO.cx + x * k, y: GEO.cy + y * COS * k, k: k }; }
  function layout() {
    var r = S.run; if (!r) return;
    var st = $('.uc-stage'); if (!st) return;
    var Wd = st.clientWidth, Ht = st.clientHeight, n = r.seats.length;
    if (!Wd || !Ht) return;
    var sz = n > 12 ? 34 : n > 9 ? 38 : 44;
    if (Wd < 430 && n > 7) sz = Math.min(sz, n > 10 ? 32 : 38);
    if (Wd >= 560 && Ht >= 560) sz += n > 12 ? 4 : 8;   // 平板、桌機：座位大一點
    var lab = 44, padX = sz * 0.3, padY0 = (sz / 2 + 20) / COS, extraB = r.spectate && SET.god ? 16 : 0;
    var need = function (ry) { var kb = PD / (PD - ry * SIN), kt = PD / (PD + ry * SIN); return ry * COS * (kb + kt) + sz + 48 + extraB; };
    var fits = function (tw, ry) { return tw / 2 + padX + lab <= Wd / 2 && need(ry) <= Ht - 8; };
    var tw = 640;
    while (tw > 120 && !fits(tw, tw / 2 + padY0)) tw -= 8;
    var ry = tw / 2 + padY0;
    while (ry < tw / 2 + padY0 * 1.6 && fits(tw, ry + 6)) ry += 6;
    var rx = tw / 2 + padX;
    var kb = PD / (PD - ry * SIN), kt = PD / (PD + ry * SIN);
    var top = ry * COS * kt + sz / 2 + 22, bot = ry * COS * kb + sz / 2 + 26 + extraB;
    var cy = Math.round(top + Math.max(0, Ht - top - bot) / 2);
    GEO = { tw: tw, cx: Wd / 2, cy: cy, rx: rx, ry: ry, n: n, sz: sz, W: Wd, H: Ht };
    st.style.setProperty('--tw', tw + 'px'); st.style.setProperty('--cy', cy + 'px'); st.style.setProperty('--sz', sz + 'px');
    seatOrder().forEach(function (i, k) {
      var ang = 90 + k * 360 / n, rad = ang * Math.PI / 180;
      var p = proj(rx * Math.cos(rad), ry * Math.sin(rad)), o = r.seats[i];
      o._a = ang; o._x = p.x; o._y = p.y; o._k = Math.max(0.86, Math.min(1.08, p.k)); o._d = Math.sin(rad);
    });
    renderSeats();
    layoutCards();
  }
  function layoutCards() {
    var r = S.run; if (!r || !GEO) return;
    $$('.uc-tcard').forEach(function (el) {
      var i = +el.getAttribute('data-i'), p = r.seats[i]; if (!p || p._a == null) return;
      var rad = p._a * Math.PI / 180, c = Math.cos(rad), s2 = Math.sin(rad);
      el.style.left = (50 + 34 * c) + '%'; el.style.top = (50 + 34 * s2) + '%'; el.style.setProperty('--rz', (p._a - 90) + 'deg');
      el.style.setProperty('--dx', (-0.34 * GEO.tw * c).toFixed(1) + 'px'); el.style.setProperty('--dy', (-0.34 * GEO.tw * s2).toFixed(1) + 'px');
    });
  }
  function seatStatus(i, v) {
    var r = S.run, sv = v.seats[i];
    if (!sv.alive) return 'out';
    if (r.thinking === i) return 'think';
    if ((v.phase === 'speak' || v.phase === 'pk') && v.actor === i) return 'speak';
    if (v.phase === 'vote' && v.vote) { if (v.vote.done.indexOf(i) >= 0) return 'voted'; if (v.vote.voters.indexOf(i) >= 0) return 'voting'; }
    if (v.phase === 'speak' || v.phase === 'pk') { var said = v.speeches.some(function (x) { return x.round === v.round && x.seat === i && (x.kind === 'desc' || x.kind === 'pk'); }); if (said) return 'done'; }
    return 'wait';
  }
  var ST_LABEL = { speak: '正在發言', wait: '等待發言', done: '已發言', think: '正在思考', voting: '正在投票', voted: '已投票', out: '已淘汰' };
  // 座位就地更新（不整個重畫），呼吸光圈、聲波、氣泡的動畫才不會每次事件都重來
  var ST_ICON = { speak: '<span class="uc-wave"><i></i><i></i><i></i><i></i></span>', think: '<span class="uc-dots"><i></i><i></i><i></i></span>' };
  function seatSkeleton(i) {
    var r = S.run, p = r.seats[i], me = i === r.human;
    var el = document.createElement('div');
    el.setAttribute('data-i', i);
    el.innerHTML = '<div class="uc-ring"></div>' + avatar(me ? { kind: 'me', name: '你' } : p) + '<i class="uc-st"></i>' + (p.kind !== 'me' ? '<em class="uc-aib">AI</em>' : '') +
      '<em class="uc-tag" hidden></em><b class="uc-nm"><span>' + (i + 1) + '</span>' + esc(me ? '你' : p.name) + '</b><small class="uc-gw" hidden></small>';
    return el;
  }
  function renderSeats() {
    var r = S.run; if (!r) return;
    var box = $('.uc-seats'); if (!box) return;
    var v = dv(), s = r.s, W0 = GEO ? GEO.W : 400;
    if (box.children.length !== r.seats.length) { box.innerHTML = ''; r.seats.forEach(function (p, i) { box.appendChild(seatSkeleton(i)); }); }
    var canPick = v.phase === 'vote' && v.vote && r.human >= 0 && v.vote.voters.indexOf(r.human) >= 0 && v.vote.done.indexOf(r.human) < 0;
    r.seats.forEach(function (p, i) {
      var el = box.children[i], sv = v.seats[i], stt = seatStatus(i, v), me = i === r.human;
      var role = sv.role || (god() ? s.seats[i].role : '');
      var cand = canPick && v.vote.cands.indexOf(i) >= 0 && i !== r.human;
      var x = p._x || 0, y = p._y || 0;
      var cls = 'uc-seat st-' + stt + (me ? ' me' : '') + (cand ? ' cand' : '') + (r.sel === i ? ' sel' : '') + (p._d < -0.3 ? ' far' : '') +
        (x < W0 * 0.3 ? ' ax-l' : x > W0 * 0.7 ? ' ax-r' : '') + (role ? ' r-' + role : '');
      if (el.className !== cls) el.className = cls;
      el.style.left = x.toFixed(1) + 'px'; el.style.top = y.toFixed(1) + 'px'; el.style.setProperty('--k', (p._k || 1).toFixed(3));
      if (cand) { el.setAttribute('role', 'button'); el.setAttribute('tabindex', '0'); el.setAttribute('data-a', 'pickvote'); el.setAttribute('aria-label', '投給 ' + who(i)); }
      else if (el.hasAttribute('data-a')) { el.removeAttribute('role'); el.removeAttribute('tabindex'); el.removeAttribute('data-a'); el.removeAttribute('aria-label'); }
      var stEl = el.querySelector('.uc-st');
      if (stEl.getAttribute('data-s') !== stt) { stEl.setAttribute('data-s', stt); stEl.title = ST_LABEL[stt] || ''; stEl.innerHTML = ST_ICON[stt] || (stt === 'done' || stt === 'voted' ? ic('check') : stt === 'voting' ? ic('ballot') : ''); }
      var tag = r.notes.tags[i] || '', tg = el.querySelector('.uc-tag');
      if (tag) { tg.hidden = false; tg.className = 'uc-tag t-' + tag; tg.textContent = tag === 'sus' ? '疑' : tag === 'trust' ? '信' : '？'; } else tg.hidden = true;
      var gw = el.querySelector('.uc-gw');
      if (god()) { var w = s.seats[i].word, ro = s.seats[i].role; gw.hidden = false; gw.className = 'uc-gw r-' + ro; gw.textContent = w || '白板'; } else gw.hidden = true;
      var vc = el.querySelector('.uc-vc'), n = r.votes && r.votes[i] || 0;
      if (!n && vc) vc.remove();
      else if (n && (!vc || vc.textContent !== String(n))) { if (vc) vc.remove(); vc = document.createElement('span'); vc.className = 'uc-vc'; vc.textContent = n; el.appendChild(vc); }
      var bub = r.bub && r.bub[i], be = el.querySelector('.uc-bub');
      if (!bub && be) be.remove();
      else if (bub && (!be || be.getAttribute('data-t') !== bub.id)) {
        if (be) be.remove();
        be = document.createElement('div'); be.className = 'uc-bub' + (bub.kind === 'talk' ? ' talk' : ''); be.setAttribute('data-t', bub.id);
        var sp = document.createElement('span'); sp.textContent = bub.text; be.appendChild(sp); el.appendChild(be);
      }
    });
    renderList(v);
  }
  function renderList(v) {
    var r = S.run, box = $('.uc-plist'); if (!box || !r) return;
    v = v || dv();
    box.innerHTML = '<h4>玩家 <em>' + v.seats.filter(function (x) { return x.alive; }).length + '/' + r.seats.length + '</em></h4>' + r.seats.map(function (p, i) {
      var stt = seatStatus(i, v), sv = v.seats[i], role = sv.role || (god() ? r.s.seats[i].role : '');
      return '<div class="uc-pl st-' + stt + (i === r.human ? ' me' : '') + '">' + avatar(i === r.human ? { kind: 'me', name: '你' } : p) + '<span><b>' + (i + 1) + ' ' + esc(nameOf(i)) + (p.kind !== 'me' ? '<em>AI</em>' : '') + '</b><small>' + ST_LABEL[stt] + (role ? '・<i class="t-' + role + '">' + E.ZH[role] + '</i>' : '') + (p.kind !== 'me' && p.persona ? '・' + esc(personaZh(p.persona)) : '') + '</small></span></div>';
    }).join('');
  }
  function renderCenter() {
    var r = S.run, v = dv(), s = v, box = $('.uc-center'); if (!box) return;
    var M = E.MODES[s.mode], h = '';
    var ph = s.phase === 'speak' ? '輪流描述' : s.phase === 'talk' ? '自由討論' : s.phase === 'vote' ? (v.vote && v.vote.stage === 'revote' ? '平票重投' : '誰在說謊？') : s.phase === 'pk' ? '平票加賽' : s.phase === 'guess' ? '白板猜詞' : s.phase === 'over' ? '揭曉' : '';
    h += '<span class="uc-ck">' + M.code + ' ' + esc(M.zh) + '</span><b>' + ph + '</b>';
    if (s.phase === 'vote' && v.vote) h += '<small>' + ic('ballot') + ' 已投 ' + v.vote.done.length + ' / ' + v.vote.voters.length + '</small>';
    else if ((s.phase === 'speak' || s.phase === 'pk') && v.actor >= 0) { var a = v.actor; h += '<small>' + (a === r.human ? '輪到你了' : esc(who(a))) + '</small>'; }
    else if (s.mode === 'sync') h += '<small>默契 ' + s.team + ' 分</small>';
    else if (v.cat && WD.CAT[v.cat]) h += '<small>主題：' + esc(WD.CAT[v.cat].zh) + '</small>';
    box.innerHTML = h;
    var rd = $('.uc-round'); if (rd) rd.textContent = 'ROUND ' + s.round;
    var pz = $('.uc-phase'); if (pz) pz.textContent = M.zh + '・' + ph;
  }
  function renderAll() { if (!S.run) return; renderSeats(); renderCenter(); renderAct(); }

  // ───────── 面板：發言紀錄／規則／筆記／表情 ─────────
  function lineHtml(x, prev) {
    var r = S.run, h = '';
    if (x.round && x.round !== prev) h += '<div class="uc-lr">第 ' + x.round + ' 輪</div>';
    if (x.sys) return h + '<div class="uc-ls' + (x.tone ? ' ' + x.tone : '') + '">' + esc(x.text) + '</div>';
    return h + '<div class="uc-ll' + (x.seat === r.human ? ' me' : '') + (x.kind === 'talk' ? ' talk' : '') + '">' + avatar(x.seat === r.human ? { kind: 'me', name: '你' } : r.seats[x.seat]) + '<span><b>' + esc(who(x.seat)) + (x.kind === 'pk' ? '<em>加賽</em>' : x.kind === 'talk' ? '<em>討論</em>' : x.kind === 'emote' ? '<em>表情</em>' : '') + '</b><q>' + esc(x.text || '（沉默）') + '</q></span></div>';
  }
  function renderPanel() {
    var r = S.run, box = $('.uc-pbody'); if (!box || !r) return;
    $$('.uc-tabs [data-a="tab"]').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-v') === S.tab)); });
    if (S.tab === 'log') {
      var h = '', last = 0;
      (r.lines || []).forEach(function (x) { h += lineHtml(x, last); if (x.round) last = x.round; });
      box.innerHTML = '<div class="uc-log">' + (h || '<p class="uc-note">描述會依座位順序出現在這裡。</p>') + '</div>';
      box.scrollTop = box.scrollHeight;
    } else if (S.tab === 'rules') {
      var c = r.s.counts, M = E.MODES[r.s.mode];
      box.innerHTML = '<div class="uc-mini"><b>' + M.code + ' ' + esc(M.zh) + '</b><p>' + esc(M.note) + '</p><ul>' +
        (r.s.mode === 'sync' ? '<li>大家拿同一個詞；描述和別人撞在一起就得分，' + r.s.rules.rounds + ' 輪後結算。</li>' : r.s.mode === 'allspy' ? '<li>每人的詞都不一樣；每輪最高票出局，存活與投中出局者各得 1 分，' + r.s.rules.rounds + ' 輪後結算。</li>' :
          '<li>本局：平民 ' + c.civ + '、臥底 ' + c.spy + '、白板 ' + c.blank + '。</li><li>平民：臥底與白板全部出局就贏。</li><li>臥底：存活人數 ≥ 其他存活者就贏。</li>' + (c.blank ? '<li>白板：活到最後兩人' + (r.s.rules.blankGuess ? '，或出局時猜中平民的詞' : '') + '就贏。</li>' : '')) +
        '<li>描述不能說出詞語、詞裡連續兩個字、諧音、拼音或外語翻譯。</li><li>平票：平票的人各說一句再重投；再平票就這輪沒人出局。</li></ul></div>';
    } else if (S.tab === 'notes') {
      box.innerHTML = '<div class="uc-notes"><textarea data-a="note" rows="4" placeholder="只有你看得到的推理筆記…">' + esc(r.notes.text) + '</textarea><div class="uc-ntags">' +
        r.seats.map(function (p, i) { if (i === r.human) return ''; var t = r.notes.tags[i] || ''; return '<div class="uc-ntag"><span>' + (i + 1) + ' ' + esc(p.name) + '</span>' + [['sus', '懷疑'], ['trust', '信任'], ['unsure', '不確定']].map(function (o) { return '<button type="button" data-a="ntag" data-i="' + i + '" data-v="' + o[0] + '" aria-pressed="' + (t === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>'; }).join('') + '</div></div>';
    } else if (S.tab === 'emote') {
      var EM = ['可疑！', '+1', '我是好人', '再聽聽', '哈哈哈', '冷靜一下', '？？？', '我懂了', '好險', '加油'];
      box.innerHTML = '<div class="uc-emotes">' + EM.map(function (x) { return '<button type="button" data-a="emote" data-v="' + x + '">' + x + '</button>'; }).join('') + '</div><p class="uc-note">表情只是氣氛，不算發言，也不會影響 AI 的判斷。</p>';
    }
  }
  /** 發言紀錄只往後接一行；使用者往上翻的時候不強迫捲到底 */
  function logLine(o) {
    var r = S.run; if (!r) return;
    r.lines = r.lines || [];
    var prev = 0; for (var k = r.lines.length - 1; k >= 0; k--) if (r.lines[k].round) { prev = r.lines[k].round; break; }
    r.lines.push(o); if (r.lines.length > 400) r.lines.shift();
    if (S.tab !== 'log') return;
    var box = $('.uc-pbody'), list = box && box.querySelector('.uc-log'); if (!list) { renderPanel(); return; }
    var near = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
    var empty = list.querySelector('.uc-note'); if (empty) empty.remove();
    list.insertAdjacentHTML('beforeend', lineHtml(o, prev));
    if (near) box.scrollTop = box.scrollHeight;
  }

  // ───────── 行動列 ─────────
  function myWordChip() {
    var r = S.run; if (!r || r.human < 0) return '';
    var me = r.s.seats[r.human];
    return '<button type="button" class="uc-word" data-a="peek" aria-label="按住看我的詞語"><small>我的詞語</small><b>' + (r.peek ? esc(me.word || '（白板）') : '••••') + '</b></button>';
  }
  /** 行動列：同一個狀態不重畫（打字到一半、鍵盤開著的時候，AI 的發言不會把輸入框弄掉） */
  function renderAct() {
    var r = S.run, box = $('.uc-act'); if (!box || !r) return;
    var v = dv(), s = v, h = '', key = '', me = r.human, alive = me >= 0 && v.seats[me].alive;
    if (r.spectate) {
      key = 'spec|' + r.speed + '|' + !!SET.god;
      h = '<div class="uc-spec"><span>' + ic('eye') + 'AI 專屬房・觀戰中</span><div class="uc-chips">' + [1, 2, 4].map(function (x) { return '<button type="button" class="uc-chip" data-a="speed" data-v="' + x + '" aria-pressed="' + (r.speed === x) + '">' + x + '×</button>'; }).join('') +
        '<button type="button" class="uc-chip" data-a="god" aria-pressed="' + !!SET.god + '">上帝視角</button></div></div>';
    } else if (!r.dealt) {
      key = 'deal'; h = '<div class="uc-wait">' + ic('cards') + '<span>正在發牌…</span></div>';
    } else if (s.phase === 'over') {
      key = 'over'; h = '<div class="uc-wait">' + ic('spark') + '<span>揭曉中…</span></div>';
    } else if (!alive) {
      key = 'dead|' + r.speed;
      h = '<div class="uc-wait">' + ic('eye') + '<span>你已經出局，繼續看大家怎麼收場。</span>' + myWordChip() + '<button type="button" class="uc-chip" data-a="speed" data-v="' + (r.speed === 1 ? 3 : 1) + '" aria-pressed="' + (r.speed > 1) + '">快轉</button></div>';
    } else if ((s.phase === 'speak' || s.phase === 'pk') && v.actor === me) {
      key = 'say|' + s.phase + '|' + s.round;
      var ph = s.mode === 'sync' ? '用 2～6 個字描述，越多人跟你一樣越好' : s.phase === 'pk' ? '平票加賽：再說一句描述，說服大家' : '用一句話描述你的詞（不能說出詞語）';
      h = '<form class="uc-say" data-a="sayform">' + myWordChip() + '<input class="uc-in" maxlength="40" enterkeyhint="send" autocomplete="off" placeholder="' + ph + '"><button type="submit" class="uc-send" aria-label="送出">' + ic('send') + '</button><button type="button" class="uc-chip" data-a="pass">沉默</button></form>';
    } else if (s.phase === 'talk') {
      var left = s.rules.talkMax - (s.talkN[me] || 0);
      key = 'talk|' + s.round + '|' + left;
      h = '<form class="uc-say" data-a="talkform">' + myWordChip() + '<input class="uc-in" maxlength="40" enterkeyhint="send" autocomplete="off" placeholder="' + (left > 0 ? '說說你懷疑誰（還能說 ' + left + ' 句）' : '你的發言次數用完了') + '"' + (left > 0 ? '' : ' disabled') + '><button type="submit" class="uc-send" aria-label="送出"' + (left > 0 ? '' : ' disabled') + '>' + ic('send') + '</button><button type="button" class="uc-chip" data-a="endtalk">開始投票</button></form>';
    } else if (s.phase === 'vote' && v.vote && v.vote.voters.indexOf(me) >= 0 && v.vote.done.indexOf(me) < 0) {
      key = 'vote|' + r.sel;
      h = '<div class="uc-vbar">' + myWordChip() + '<span>' + (r.sel >= 0 ? '投給 <b>' + esc(who(r.sel)) + '</b>？' : '點一下座位，選出你懷疑的人') + '</span><button type="button" class="uc-btn primary" data-a="vote"' + (r.sel >= 0 ? '' : ' disabled') + '>' + ic('ballot') + '<span>投票</span></button><button type="button" class="uc-chip" data-a="abstain">棄票</button></div>';
    } else if (s.phase === 'vote') {
      var out = v.vote && v.vote.voters.indexOf(me) < 0;
      key = 'vwait|' + out;
      h = '<div class="uc-wait">' + myWordChip() + '<span>' + (out ? '平票的人這次不投票，等大家決定…' : '已投票，等待其他人…') + '</span></div>';
    } else if (s.phase === 'guess' && v.actor === me) {
      key = 'guess';
      h = '<form class="uc-say" data-a="guessform"><input class="uc-in" maxlength="12" autocomplete="off" placeholder="你出局了：猜猜平民的詞是什麼？"><button type="submit" class="uc-send" aria-label="送出">' + ic('send') + '</button><button type="button" class="uc-chip" data-a="gpass">放棄</button></form>';
    } else {
      var a = v.actor;
      key = 'wait|' + s.phase + '|' + a;
      h = '<div class="uc-wait">' + myWordChip() + '<span>' + (s.phase === 'guess' ? esc(who(a)) + ' 正在猜詞…' : a >= 0 ? '等待 ' + esc(who(a)) + ' ' + (s.phase === 'pk' ? '加賽發言' : '描述') + '…' : s.phase === 'talk' ? '自由討論中…' : '…') + '</span></div>';
    }
    if (box.getAttribute('data-k') === key) return;
    var keep = box.querySelector('input.uc-in'), keepVal = keep ? keep.value : '';
    box.setAttribute('data-k', key);
    box.innerHTML = h;
    var inp = box.querySelector('input.uc-in');
    if (inp && keepVal && !inp.disabled && key.indexOf('talk') === 0) inp.value = keepVal;
  }

  // ───────── 發牌 ─────────
  function dealIn() {
    var r = S.run;
    sfx('lights-out');
    fx('lightsOut', {}).then(function () {
      if (S.run !== r) return;
      sfx('shuffle');
      r.dealt = true;
      var st = $('.uc-stage'), gap = fxMode() === 'off' ? 0 : 70;
      $$('.uc-tcard').forEach(function (el, k) {
        el.style.animationDelay = (k * gap) + 'ms'; el.classList.add('on', 'in');
        setTimeout(function () { if (S.run === r) sfx('deal', { pitch: 0.9 + k * 0.03 }); }, 120 + k * gap);
      });
      setTimeout(function () { if (st) st.classList.add('dealt'); }, 300 + r.seats.length * gap);
      logLine({ sys: true, text: '新的一局：' + E.MODES[r.s.mode].zh + '・' + r.seats.length + ' 人' + (r.s.pair.cat && WD.CAT[r.s.pair.cat] ? '・主題「' + WD.CAT[r.s.pair.cat].zh + '」' : ''), round: 1 });
      greet();
      later(function () {
        $$('.uc-tcard').forEach(function (el) { el.style.animationDelay = ''; el.classList.remove('in'); });
        if (r.human >= 0) showMyCard(false); else { renderAll(); later(schedule, 600); }
      }, 500 + r.seats.length * gap);
    });
  }
  function greet() {
    var r = S.run, ais = []; r.seats.forEach(function (p, i) { if (i !== r.human) ais.push(i); });
    ais.sort(function () { return Math.random() - 0.5; }).slice(0, 2).forEach(function (i, k) { later(function () { var t = line(i, 'hello'); if (t) bubble(i, t, 'talk', 2200); }, 300 + k * 900); });
  }
  function line(i, key, vars) { var L = LN(), p = S.run && S.run.seats[i]; if (!L || !p || !L.line) return ''; try { return L.line(p.persona || 'gentle', key, vars || {}, Math.random) || ''; } catch (e) { return ''; } }
  function showMyCard(re) {
    var r = S.run, box = $('.uc-mycard'); if (!box || r.human < 0) return;
    var me = r.s.seats[r.human];
    r.cardOpen = true;
    box.innerHTML = '<div class="uc-mc-scrim"></div><div class="uc-mc"><p class="uc-mc-t">' + (re ? '身份失序！你拿到新的詞語' : r.s.mode === 'sync' ? '這一局大家的詞都一樣' : '這是你的秘密詞語，只有你看得到') + '</p>' +
      '<button type="button" class="uc-bigcard" data-a="flipmine" aria-label="翻開你的詞語"><div class="uc-bc3"><div class="b">' + face('back') + '</div><div class="f">' + face('front', { word: me.word, label: me.role === 'blank' ? '白板' : '你的詞語' }) + '</div></div></button>' +
      '<p class="uc-mc-h">點一下卡牌翻開</p><button type="button" class="uc-btn primary" data-a="gotit" hidden>' + ic('check') + '<span>記住了</span></button></div>';
    box.hidden = false;
    requestAnimationFrame(function () { box.classList.add('on'); });
    renderAct();
  }
  function flipMine() {
    var box = $('.uc-mycard'), c = box && box.querySelector('.uc-bigcard'); if (!c || c.classList.contains('flip')) return;
    c.classList.add('flip'); sfx('flip'); later(function () { sfx('glow'); }, 380); buzz(12);
    var hint = box.querySelector('.uc-mc-h'), btn = box.querySelector('[data-a="gotit"]');
    var me = S.run.s.seats[S.run.human];
    if (hint) hint.textContent = me.role === 'blank' ? '你是白板：沒有詞語。聽大家怎麼說，混進去別被發現。' : S.run.s.mode === 'allspy' ? '每個人的詞都不一樣——努力讓大家覺得你很「正常」。' : '描述時不能說出這個詞或詞裡連續的兩個字。';
    if (btn) btn.hidden = false;
  }
  function closeMyCard() {
    var r = S.run, box = $('.uc-mycard'); if (!box) return;
    box.classList.remove('on'); r.cardOpen = false;
    setTimeout(function () { if (!box.classList.contains('on')) { box.hidden = true; box.innerHTML = ''; } }, 300);
    renderAll();
    if (!r.started) { r.started = true; later(schedule, 350); }
    else later(schedule, 200);
  }

  // ───────── 氣泡 ─────────
  var bubN = 0;
  function bubble(i, text, kind, ms) {
    var r = S.run; if (!r || !text) return;
    var id = 'b' + (++bubN);
    r.bub = r.bub || {}; r.bub[i] = { text: text, kind: kind, id: id };
    renderSeats();
    // 用一般的 setTimeout：暫停時清掉的計時器不能讓氣泡永遠留在桌上
    setTimeout(function () { if (S.run === r && r.bub && r.bub[i] && r.bub[i].id === id) { delete r.bub[i]; renderSeats(); } }, (ms || 4200) / (r.speed || 1));
  }

  // ───────── 回合控制 ─────────
  function handle(events) {
    var r = S.run; if (!r || !events || !events.length) return;
    events.forEach(function (e) { r.queue.push(r.human >= 0 ? E.redact(e, r.human) : e); });
    if (!r.playing) playQueue();
  }
  function playQueue() {
    var r = S.run; if (!r) return;
    r.playing = true;
    var gen = r.qgen = (r.qgen || 0) + 1;   // 暫停後重新開始時，舊的那條鏈自己停下來
    var step = function () {
      if (S.run !== r || r.ended || r.qgen !== gen || r.paused) return;
      if (!r.queue.length) { r.playing = false; resync(); renderAll(); schedule(); return; }
      var e = r.queue.shift(), p;
      r.dv = reduce(dv(), e);
      try { p = animate(e); } catch (er) { p = null; }
      Promise.resolve(p).catch(function () { /* 略過 */ }).then(function () { step(); });
    };
    step();
  }
  function useLLM() { return SET.ai !== 'quick' && DATA.llm; }
  function llmCall(q) {
    return Promise.race([
      W.api('/api/ai/design', { body: { system: q.system, prompt: q.prompt, maxTokens: q.maxTokens || 120, fast: true, timeoutMs: 9000 } }).then(function (x) { return x && typeof x.text === 'string' ? x.text : ''; }),
      new Promise(function (res) { setTimeout(function () { res(''); }, 9500); })
    ]).catch(function () { return ''; });
  }
  function names() { var r = S.run; return r.seats.map(function (p, i) { return i === r.human ? '你' : p.name; }); }
  function schedule() {
    var r = S.run; if (!r || r.ended || r.paused || r.playing || r.cardOpen) return;
    var s = r.s, key = s.step + '|' + s.phase;
    if (s.phase === 'over') { if (!r.finKey) { r.finKey = 1; later(finish, 300); } return; }
    if (r.key === key) return;
    r.key = key;
    stopTimer();
    if (s.phase === 'speak' || s.phase === 'pk') {
      var a = E.actor(s);
      if (a === r.human) { sfx('turn'); buzz(15); startTimer(r.room.speak, function () { act(-1, { t: 'timeout' }); }); renderAll(); focusInput(); }
      else aiSpeak(a);
    } else if (s.phase === 'talk') startTalk();
    else if (s.phase === 'vote') startVoting();
    else if (s.phase === 'guess') {
      var g = E.actor(s);
      if (g === r.human) { renderAll(); startTimer(30, function () { act(-1, { t: 'timeout' }); }); focusInput(); }
      else aiGuess(g);
    }
  }
  function focusInput() { if (window.innerWidth >= 700) setTimeout(function () { var i = $('.uc-act input.uc-in'); if (i) try { i.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 60); }
  function act(seat, a) {
    var r = S.run; if (!r) return { ok: false };
    var res = E.apply(r.s, seat, a);
    if (res.ok) { stopTimer(); handle(res.events); saveLive(); }
    return res;
  }
  function aiSpeak(i) {
    var r = S.run, s = r.s, p = r.seats[i], key = s.step;
    r.thinking = i; renderSeats(); renderCenter();
    var t0 = Date.now(), minT = 700 + Math.random() * 900;
    var done = function (text) {
      if (S.run !== r || r.ended || r.s.step !== key) return;
      r.thinking = -1;
      var res = text ? E.apply(r.s, i, { t: 'say', text: text }) : { ok: false };
      if (!res.ok) { var d = AI.describe(E.view(r.s, i), p.prof); res = d.text ? E.apply(r.s, i, { t: 'say', text: d.text }) : { ok: false }; }
      if (!res.ok) res = E.apply(r.s, i, { t: 'pass' });
      handle(res.events); saveLive();
    };
    if (useLLM()) {
      var v = E.view(s, i);
      llmCall(AI.llm(v, p.prof, 'say', names())).then(function (txt) {
        var out = AI.parse('say', txt, E.view(r.s, i), p.prof);
        var lag = Math.max(0, minT - (Date.now() - t0));
        later(function () { done(out && out.text); }, lag);
      });
    } else later(function () { done(AI.describe(E.view(s, i), p.prof).text); }, minT);
  }
  function aiGuess(i) {
    var r = S.run, p = r.seats[i], key = r.s.step;
    r.thinking = i; renderSeats();
    var fin = function (w) { if (S.run !== r || r.s.step !== key) return; r.thinking = -1; var t = line(i, 'guess', { word: w }); if (t) bubble(i, t, 'talk', 2600); later(function () { act(i, w ? { t: 'guess', word: w } : { t: 'pass' }); }, 900); };
    if (useLLM()) llmCall(AI.llm(E.view(r.s, i), p.prof, 'guess', names())).then(function (txt) { var o = AI.parse('guess', txt, E.view(r.s, i), p.prof); later(function () { fin(o && o.text ? o.text : AI.guessWord(E.view(r.s, i), p.prof)); }, 600); });
    else later(function () { fin(AI.guessWord(E.view(r.s, i), p.prof)); }, 1400);
  }
  function startTalk() {
    var r = S.run, s = r.s, key = s.step + '|talk';
    var sec = r.human >= 0 && s.seats[r.human].alive ? +r.room.talkSec || 0 : 14;
    if (sec) startTimer(sec, function () { act(-1, { t: 'endTalk' }); }); else stopTimer();
    renderAll();
    // AI 在討論時間裡隨機開口（每人最多兩句）
    var ais = E.alive(s).filter(function (i) { return i !== r.human; }).sort(function () { return Math.random() - 0.5; });
    var span = Math.min(sec || 40, 40) * 1000 * 0.8, t = 900;
    ais.forEach(function (i, k) {
      t += 600 + Math.random() * Math.max(800, span / Math.max(1, ais.length));
      later(function () { if (S.run !== r || r.s.phase !== 'talk' || r.s.step + '|talk' !== key && false) return; aiTalk(i); }, t);
    });
    // 沒有人類可以說話時，AI 說完就進入投票
    if (r.human < 0 || !s.seats[r.human].alive) later(function () { if (S.run === r && r.s.phase === 'talk') act(-1, { t: 'endTalk' }); }, Math.min(t + 1800, (sec || 14) * 1000));
  }
  function aiTalk(i) {
    var r = S.run; if (!r || r.s.phase !== 'talk') return;
    var v = E.view(r.s, i), m = AI.remark(v, r.seats[i].prof);
    if (!m || !m.text) return;
    var res = E.apply(r.s, i, { t: 'talk', text: m.text, to: m.to });
    if (res.ok) { if (m.kind === 'suspect' && m.to != null && r.firstAcc.seat == null) r.firstAcc = { seat: i, target: m.to }; handle(res.events); }
  }
  function startVoting() {
    var r = S.run, s = r.s, v = myView();
    if (v.vote && v.vote.done.indexOf(r.human) < 0) r.sel = -1;
    r.votes = {};
    var vs = E.voters(s), done = v.vote ? v.vote.done : [];
    vs.forEach(function (i) {
      if (i === r.human || done.indexOf(i) >= 0) return;
      later(function () { if (S.run !== r || r.s.phase !== 'vote') return; var t = AI.vote(E.view(r.s, i), r.seats[i].prof); act(i, { t: 'vote', target: t }); }, 900 + Math.random() * 2600);
    });
    if (r.human >= 0 && vs.indexOf(r.human) >= 0 && done.indexOf(r.human) < 0) startTimer(40, function () { act(-1, { t: 'closeVote' }); });
    renderAll();
    return v;
  }

  // ───────── 事件動畫 ─────────
  function animate(e) {
    var r = S.run; if (!r) return null;
    switch (e.t) {
      case 'start': case 'deal': return null;
      case 'round':
        if (e.round > 1) { logLine({ sys: true, text: '第 ' + e.round + ' 輪開始', round: e.round }); stamp('第 ' + e.round + ' 輪', 'info'); sfx('page'); r.votes = {}; return wait(700); }
        return null;
      case 'turn': renderSeats(); renderCenter(); return null;
      case 'say': {
        var kind = e.kind, text = e.text;
        if (kind !== 'talk') sfx('bubble'); else sfx('bubble', { pitch: 1.15, gain: 0.6 });
        bubble(e.seat, text || '……（沉默）', kind, kind === 'talk' ? 3800 : 4600);
        logLine({ seat: e.seat, text: text, kind: kind, round: e.round });
        if (kind === 'talk' && r.firstAcc.seat == null && e.seat === r.human) { var mm = /(\d{1,2})\s*號/.exec(text || ''); if (mm) r.firstAcc = { seat: e.seat, target: +mm[1] - 1 }; }
        var p = r.seats[e.seat], hold = text ? Math.min(3200, 1100 + text.length * 90) : 700;
        if (kind === 'talk') hold = 500;
        if (e.seat !== r.human && text && kind !== 'talk' && SET.voice && r.room.voice !== false) return Promise.all([say(text, p), wait(900)]).then(function () { return wait(250); });
        if (e.seat !== r.human && text && kind === 'talk' && SET.voice && r.room.voice !== false) say(text, p);
        return wait(e.seat === r.human ? 400 : hold);
      }
      case 'phase':
        if (e.phase === 'talk') { logLine({ sys: true, text: '自由討論', round: e.round }); stamp('自由討論', 'info'); return wait(500); }
        if (e.phase === 'vote') {
          logLine({ sys: true, text: e.stage === 'revote' ? '平票重投：只能投 ' + e.cands.map(tagOf).join('、') : '開始投票', round: e.round });
          sfx('vote-start'); renderAll();
          return fx('voteStart', {}).then(function () { return wait(150); });
        }
        return null;
      case 'voted':
        if (!e.late) sfx('ballot', { gain: 0.5 });
        renderSeats(); renderCenter();
        if (e.seat === r.human) renderAct();
        return null;
      case 'tally': return tally(e);
      case 'tie':
        sfx('tie'); stamp('平票！', 'tie'); logLine({ sys: true, tone: 'tie', text: '平票：' + e.seats.map(who).join('、') + '，各再說一句', round: e.round });
        e.seats.forEach(function (i) { if (i !== r.human) later(function () { var t = line(i, 'react_tie'); if (t) bubble(i, t, 'talk', 2000); }, 300); });
        return wait(1100);
      case 'none':
        stamp('無人出局', 'info'); logLine({ sys: true, text: e.why === 'abstain' ? '大家都棄票：這輪沒有人出局' : '再次平票：這輪沒有人出局', round: e.round });
        r.votes = {}; return wait(1100);
      case 'out': return outAnim(e);
      case 'guess': {
        var ok = e.ok;
        logLine({ sys: true, tone: ok ? 'bad' : '', text: who(e.seat) + (e.word ? ' 猜「' + e.word + '」——' + (ok ? '猜中了！' : '沒猜中') : ' 放棄猜詞'), round: e.round });
        stamp(e.word ? (ok ? '猜中了！' : '沒猜中') : '放棄', ok ? 'bad' : 'info'); sfx(ok ? 'blank-win' : 'warn');
        return wait(1200);
      }
      case 'reshuffle':
        logLine({ sys: true, tone: 'tie', text: '身份失序！所有存活者的詞與身份重新洗牌', round: e.round });
        sfx('reshuffle');
        return fx('reshuffle', {}).then(function () {
          if (S.run !== r) return;
          E.alive(r.s).filter(function (i) { return i !== r.human; }).slice(0, 2).forEach(function (i, k) { later(function () { var t = line(i, 'reshuffle'); if (t) bubble(i, t, 'talk', 2200); }, 200 + k * 700); });
          if (r.human >= 0 && r.s.seats[r.human].alive) { r.peek = false; showMyCard(true); }
          return wait(400);
        });
      case 'sync': {
        var pairs = e.pairs || [];
        logLine({ sys: true, tone: pairs.length ? 'good' : '', text: pairs.length ? '默契 +' + pairs.length + '：' + pairs.map(function (x) { return tagOf(x[0]) + '×' + tagOf(x[1]); }).join('、') : '這輪沒有人撞在一起', round: e.round });
        stamp(pairs.length ? '默契 +' + pairs.length : '各說各的', pairs.length ? 'good' : 'info');
        pairs.forEach(function (x, k) { later(function () { x.forEach(function (i) { if (i !== r.human) { var t = line(i, 'match', { who: tagOf(x[0] === i ? x[1] : x[0]) }); if (t && k < 2) bubble(i, t, 'talk', 1800); } }); sfx('tally', { pitch: 1 + k * 0.1 }); }, 300 + k * 350); });
        return wait(1200 + pairs.length * 300);
      }
      case 'over': return null;
    }
    return null;
  }
  function seatRect(i) { var el = $('.uc-seat[data-i="' + i + '"] .uc-av'); return el ? el.getBoundingClientRect() : null; }
  function tally(e) {
    var r = S.run;
    r.votes = {};
    var list = e.ballots || (e.anon || []).map(function (to) { return { from: -1, to: to }; });
    list = list.filter(function (x) { return x.to >= 0; });
    var k = 0, stage = $('.uc-stage');
    var next = function () {
      if (S.run !== r) return Promise.resolve();
      if (k >= list.length) {
        // 一張張開完才寫進紀錄（不先劇透結果）
        logLine({ sys: true, text: '開票：' + (list.length ? Object.keys(e.counts).sort(function (a, b) { return e.counts[b] - e.counts[a]; }).map(function (k2) { return tagOf(+k2) + ' ' + e.counts[k2] + ' 票'; }).join('、') : '沒有人投票') + (e.abstain ? '（棄票 ' + e.abstain + '）' : ''), round: e.round });
        if (e.ballots) logLine({ sys: true, tone: 'dim', text: e.ballots.map(function (b) { return tagOf(b.from) + '→' + (b.to >= 0 ? tagOf(b.to) : '棄'); }).join('　'), round: e.round });
        return wait(650);
      }
      var b = list[k++], to = seatRect(b.to), from = b.from >= 0 ? seatRect(b.from) : (stage ? (function () { var R = stage.getBoundingClientRect(); return { left: R.left + R.width / 2 - 10, top: R.top + R.height / 2 - 10, width: 20, height: 20 }; })() : null);
      r.votes[b.to] = (r.votes[b.to] || 0) + 1;
      sfx('tally', { pitch: 0.9 + 0.12 * r.votes[b.to] });
      var F = FX(); if (F && F.ballot && from && to && fxMode() !== 'off') try { F.ballot(fxOpts({ from: from, to: to })); } catch (er) { /* 略過 */ }
      later(function () { renderSeats(); }, 380);
      return wait(fxMode() === 'off' ? 120 : 300).then(next);
    };
    return wait(250).then(next);
  }
  function outAnim(e) {
    var r = S.run, i = e.seat, role = e.role;
    sfx('out'); buzz(25);
    logLine({ sys: true, tone: role === 'spy' ? 'bad' : role === 'blank' ? 'blank' : '', text: who(i) + ' 出局' + (role ? '：是' + (r.s.mode === 'allspy' ? '「' + (e.word || '') + '」' : E.ZH[role]) : '') + '（' + e.votes + ' 票）', round: e.round });
    var rect = seatRect(i);
    renderSeats();
    if (role) { flipCard(i, 200); setTimeout(function () { if (S.run === r) sfx('flip'); }, 200); }
    var p = r.seats[i];
    var last = i !== r.human ? line(i, role === 'spy' ? 'out_spy' : role === 'blank' ? 'out_blank' : 'out_civ') : '';
    var fxp = role && r.s.mode !== 'allspy' ? (sfx(role === 'spy' ? 'mask-shatter' : role === 'blank' ? 'blank' : 'civ-reveal'), fx('reveal', { role: role, at: rect, name: who(i), word: '' })) : wait(900);
    return fxp.then(function () {
      if (S.run !== r) return;
      r.votes = {}; renderSeats();
      if (last) { bubble(i, last, 'talk', 2600); if (SET.voice && r.room.voice !== false) say(last, p); }
      var others = E.alive(r.s).filter(function (j) { return j !== r.human; });
      if (others.length && Math.random() < 0.7) { var j = others[Math.floor(Math.random() * others.length)]; later(function () { var t = line(j, 'react_out', { who: tagOf(i) }); if (t) bubble(j, t, 'talk', 2000); }, 1100); }
      return wait(last ? 1500 : 600);
    });
  }

  // ───────── 計時器 ─────────
  function startTimer(sec, onEnd) {
    var r = S.run; stopTimer();
    var el = $('.uc-timer'); if (!sec) { if (el) el.hidden = true; return; }
    r.turnEnd = Date.now() + sec * 1000; r.turnLen = sec * 1000; r.onTimer = onEnd; r.lastTick = -1;
    if (el) el.hidden = false;
    r.tick = setInterval(tickTimer, 250); tickTimer();
  }
  function stopTimer() { var r = S.run; if (!r) return; clearInterval(r.tick); r.tick = 0; r.turnEnd = 0; r.onTimer = null; var el = $('.uc-timer'); if (el) el.hidden = true; }
  function tickTimer() {
    var r = S.run; if (!r || !r.turnEnd || r.paused) return;
    var left = r.turnEnd - Date.now(), el = $('.uc-timer');
    if (el) { var b = el.querySelector('b'), p = el.querySelector('.p'); var sec = Math.max(0, Math.ceil(left / 1000)); if (b) b.textContent = sec; if (p) p.style.strokeDashoffset = String(97.4 * (1 - Math.max(0, left) / r.turnLen)); el.classList.toggle('hot', left < 5500); if (left < 5500 && sec !== r.lastTick && sec > 0) { r.lastTick = sec; sfx('tick'); } }
    if (left <= 0) { var fn = r.onTimer; stopTimer(); sfx('timeup'); if (fn) fn(); }
  }

  // ───────── 結束與結算 ─────────
  function finish() {
    var r = S.run; if (!r || r.done) return;
    r.done = true; stopTimer();
    var s = r.s, side = s.winner, words = { civ: s.civWord, spy: s.spyWord };
    renderTableCards(true); renderSeats();
    var k0 = 0; r.seats.forEach(function (p, i) { if (s.seats[i].alive) flipCard(i, 140 * (k0++)); });
    sfx(side === 'civ' ? 'civ-win' : side === 'spy' ? 'spy-win' : side === 'blank' ? 'blank-win' : 'team-win');
    var res = summarize();
    record(res);
    ls('warmth.undercover.live', null);
    fx('win', { side: side, words: s.mode === 'allspy' || s.mode === 'sync' ? null : words, title: side === 'solo' ? (res.top ? who(res.top[0]) + ' 奪冠' : '本局冠軍') : undefined }).then(function () { if (S.run === r) later(function () { showResult(res); }, 200); });
  }
  function votesBy(s) {
    var byVoter = {}, got = {};
    s.log.forEach(function (e) { if (e.t === 'tally' && e.ballots) e.ballots.forEach(function (b) { if (b.to < 0) return; (byVoter[b.from] = byVoter[b.from] || []).push({ to: b.to, round: e.round }); got[b.to] = (got[b.to] || 0) + 1; }); });
    return { byVoter: byVoter, got: got };
  }
  function summarize() {
    var r = S.run, s = r.s, side = s.winner, V = votesBy(s), n = s.n;
    var winners = [], titles = {}, scores = [];
    var roleAt = function (i) { return s.seats[i].role; };
    var winOf = function (i) { var ro = roleAt(i); if (side === 'team') return true; if (side === 'solo') return false; return ro === side; };
    if (side === 'solo') { var mx = -1; s.seats.forEach(function (p) { if (p.score > mx) mx = p.score; }); s.seats.forEach(function (p, i) { if (p.score === mx) winners.push(i); }); }
    else s.seats.forEach(function (p, i) { if (winOf(i)) winners.push(i); });
    var initial = {}; s.log.forEach(function (e) { if (e.t === 'deal' && !e.re && e.secret) initial[e.seat] = e.secret.blank ? 'blank' : null; });
    var outsRole = {}; s.outs.forEach(function (o) { outsRole[o.seat] = o.role; });
    function hitRole(to, round) { var o = s.outs.filter(function (x) { return x.seat === to; })[0]; var ro = o ? o.role : s.seats[to].role; return ro === 'spy' || ro === 'blank'; }
    var tieSurvivors = {}; s.log.forEach(function (e, k) { if (e.t === 'tie') e.seats.forEach(function (i) { tieSurvivors[i] = (tieSurvivors[i] || 0) + 1; }); });
    var changed = {}; if (s.shuffles.length) { var first = {}; s.log.forEach(function (e) { if (e.t === 'deal' && e.secret) { if (!first[e.seat]) first[e.seat] = []; first[e.seat].push(e.secret.word); } }); Object.keys(first).forEach(function (k) { var ws = first[k]; if (ws.length > 1 && ws[0] !== ws[ws.length - 1]) changed[k] = 1; }); }
    var maxGot = 0, focus = -1; Object.keys(V.got).forEach(function (k) { if (V.got[k] > maxGot) { maxGot = V.got[k]; focus = +k; } });
    for (var i = 0; i < n; i++) {
      var t = [], mine = V.byVoter[i] || [], ro = roleAt(i), win = winners.indexOf(i) >= 0;
      if (s.mode !== 'sync' && s.mode !== 'allspy') {
        if (ro === 'civ' && mine.some(function (x) { return x.round === 1 && hitRole(x.to); })) t.push('人間測謊儀');
        if (ro === 'spy' && side === 'spy' && (V.got[i] || 0) <= 1) t.push('完美偽裝');
        if (ro === 'blank' && side === 'blank') t.push('空白奇蹟');
        if (ro === 'civ' && mine.length >= 2 && mine.every(function (x) { return hitRole(x.to); })) t.push('邏輯怪物');
        if (r.firstAcc.seat === i && side === 'civ' && r.firstAcc.target != null && (roleAt(r.firstAcc.target) === 'spy')) t.push('名偵探');
        if (changed[i] && win) t.push('千面幻影');
      }
      if (tieSurvivors[i] && s.seats[i].alive) t.push('一句封神');
      if (i === focus && maxGot >= 3 && s.seats[i].alive) t.push('全場焦點');
      titles[i] = t;
      var sc = (win ? 3 : 0) + t.length * 2 + mine.filter(function (x) { return hitRole(x.to); }).length + (s.seats[i].alive ? 1 : 0) + s.seats[i].score;
      scores.push(sc);
    }
    var mvp = 0; scores.forEach(function (v2, k) { if (v2 > scores[mvp] || (v2 === scores[mvp] && winners.indexOf(k) >= 0 && winners.indexOf(mvp) < 0)) mvp = k; });
    return { side: side, winners: winners, titles: titles, mvp: mvp, top: side === 'solo' ? winners : null, dur: Date.now() - r.t0, rounds: s.round };
  }
  function record(res) {
    var r = S.run, s = r.s; if (r.recorded) return; r.recorded = true;
    var me = r.human, myRole = me >= 0 ? s.seats[me].role : '', win = me >= 0 ? res.winners.indexOf(me) >= 0 : null;
    if (me >= 0) {
      ST.games++; if (win) ST.wins++;
      if (ST.byRole[myRole]) { ST.byRole[myRole][0]++; if (win) ST.byRole[myRole][1]++; }
      (res.titles[me] || []).forEach(function (t) { ST.titles[t] = (ST.titles[t] || 0) + 1; });
      saveSt();
    }
    var outRound = {}; s.outs.forEach(function (o) { outRound[o.seat] = o.round; });
    HIST.unshift({ at: Date.now(), mode: s.mode, n: s.n, civWord: s.mode === 'allspy' ? '' : s.civWord, spyWord: s.spyWord, role: myRole, win: win, rounds: s.round, dur: res.dur, titles: me >= 0 ? res.titles[me] : [],
      people: r.seats.map(function (p, i) { return { id: p.kind === 'me' ? 'me' : p.id, name: p.kind === 'me' ? '你' : p.name, avatar: p.avatar || '', kind: p.kind, role: s.seats[i].role, word: s.seats[i].word, win: res.winners.indexOf(i) >= 0, out: outRound[i] || 0 }; }) });
    HIST = HIST.slice(0, 60); ls('warmth.undercover.history', HIST);
  }
  function showResult(res) {
    var r = S.run, s = r.s; if (!r) return;
    S.screen = 'result'; root.setAttribute('data-screen', 'result');
    stopSay();
    var side = res.side, M = E.MODES[s.mode];
    var head = side === 'civ' ? '平民勝利' : side === 'spy' ? '臥底勝利' : side === 'blank' ? '空白奇蹟' : side === 'team' ? '默契挑戰完成' : side === 'solo' ? '本局冠軍' : '平局';
    var me = r.human, mine = me >= 0 ? (res.winners.indexOf(me) >= 0 ? '你贏了' : side === 'team' ? '' : '你輸了') : '觀戰結束';
    var grade = s.mode === 'sync' ? E.syncGrade(s) : '';
    var outRound = {}; s.outs.forEach(function (o) { outRound[o.seat] = o.round; });
    var cards = r.seats.map(function (p, i) {
      var ro = s.seats[i].role, t = res.titles[i] || [];
      return '<div class="uc-rc' + (res.winners.indexOf(i) >= 0 ? ' win' : '') + (i === res.mvp ? ' mvp' : '') + '"><div class="uc-rcard">' + face('role', { role: s.mode === 'allspy' ? 'spy' : ro, word: s.seats[i].word }) + '</div>' + avatar(i === me ? { kind: 'me', name: '你' } : p, 'sm') +
        '<b>' + (i + 1) + ' ' + esc(nameOf(i)) + '</b><small>' + (s.mode === 'allspy' ? esc(s.seats[i].word) + '・' + s.seats[i].score + ' 分' : s.mode === 'sync' ? s.seats[i].score + ' 分' : esc(E.ZH[ro]) + (outRound[i] ? '・第 ' + outRound[i] + ' 輪出局' : '・存活')) + '</small>' +
        (i === res.mvp ? '<em class="uc-mvp">MVP</em>' : '') + (t.length ? '<span class="uc-rt">' + t.map(esc).join('・') + '</span>' : '') + '</div>';
    }).join('');
    var ws = s.mode === 'allspy' ? '<p class="uc-rw">每個人的詞都不一樣</p>' : s.mode === 'sync' ? '<p class="uc-rw">大家的詞：<b>' + esc(s.civWord) + '</b>・默契 ' + s.team + ' 分・評級 <b class="grade">' + grade + '</b></p>' :
      '<div class="uc-rws"><span class="civ"><small>平民的詞</small><b>' + esc(s.civWord) + '</b></span><span class="spy"><small>臥底的詞</small><b>' + esc(s.spyWord) + '</b></span></div>';
    view.innerHTML = '<div class="uc-result side-' + side + '">' + topbar('揭曉', M.code + ' ' + M.zh + '・' + s.round + ' 輪・' + fmtDur(res.dur)) +
      '<section class="uc-rhead"><span class="uc-kick">' + (side === 'spy' ? 'UNDERCOVER WINS' : side === 'civ' ? 'CIVILIANS WIN' : side === 'blank' ? 'BLANK MIRACLE' : 'RESULT') + '</span><h1>' + head + '</h1><p>' + mine + '</p>' + ws + '</section>' +
      '<section class="uc-rmvp">' + avatar(res.mvp === me ? { kind: 'me', name: '你' } : r.seats[res.mvp], 'lg') + '<span><small>MVP</small><b>' + esc(who(res.mvp)) + '</b><em>' + esc((res.titles[res.mvp] || []).join('・') || (res.winners.indexOf(res.mvp) >= 0 ? '勝利的關鍵' : '全場最佳')) + '</em></span></section>' +
      '<section class="uc-rcards">' + cards + '</section>' +
      '<section class="uc-rchat"><h3>賽後聊天室</h3><div class="uc-rlog"></div><form class="uc-say" data-a="postform"><input class="uc-in" maxlength="40" placeholder="跟大家說句話…"><button type="submit" class="uc-send" aria-label="送出">' + ic('send') + '</button></form></section>' +
      '<div class="uc-ract"><button type="button" class="uc-btn" data-a="replay">' + ic('replay') + '<span>回放</span></button><button type="button" class="uc-btn" data-a="share">' + ic('share') + '<span>分享</span></button>' +
      '<button type="button" class="uc-btn" data-a="lobby">' + ic('home') + '<span>返回大廳</span></button><button type="button" class="uc-btn primary" data-a="again">' + ic('again') + '<span>再來一局</span></button></div></div>';
    view.scrollTop = 0;
    // 賽後聊天：幾位角色先開口
    var ais = []; r.seats.forEach(function (p, i) { if (i !== me) ais.push(i); });
    ais.sort(function () { return Math.random() - 0.5; }).slice(0, 3).forEach(function (i, k) {
      setTimeout(function () { if (S.screen !== 'result' || S.run !== r) return; var key = i === res.mvp ? 'mvp' : res.winners.indexOf(i) >= 0 ? 'win' : 'lose'; postLine(i, line(i, key) || line(i, 'postgame')); }, 600 + k * 1100);
    });
    amb(false);
  }
  function postLine(i, text) {
    var r = S.run, box = $('.uc-rlog'); if (!box || !text) return;
    var p = i === r.human ? { kind: 'me', name: '你' } : r.seats[i];
    var d = document.createElement('div'); d.className = 'uc-ll' + (i === r.human ? ' me' : '');
    d.innerHTML = avatar(p) + '<span><b>' + esc(i === r.human ? '你' : p.name) + '</b><q>' + esc(text) + '</q></span>';
    box.appendChild(d); box.scrollTop = box.scrollHeight; sfx('bubble', { gain: 0.5 });
  }
  function replaySheet() {
    var r = S.run; if (!r) return;
    var s = r.s, rounds = {}, h = '';
    s.speeches.forEach(function (x) { (rounds[x.round] = rounds[x.round] || []).push('<div class="uc-ll' + (x.seat === r.human ? ' me' : '') + '">' + avatar(x.seat === r.human ? { kind: 'me', name: '你' } : r.seats[x.seat]) + '<span><b>' + esc(who(x.seat)) + ' <i class="t-' + s.seats[x.seat].role + '">' + E.ZH[s.seats[x.seat].role] + '</i>' + (x.kind !== 'desc' ? '<em>' + (x.kind === 'pk' ? '加賽' : '討論') + '</em>' : '') + '</b><q>' + esc(x.text || '（沉默）') + '</q></span></div>'); });
    s.log.forEach(function (e) {
      if (e.t === 'tally') (rounds[e.round] = rounds[e.round] || []).push('<div class="uc-ls">開票：' + Object.keys(e.counts).map(function (k) { return tagOf(+k) + ' ' + e.counts[k]; }).join('、') + (e.ballots ? '<br><small>' + e.ballots.map(function (b) { return tagOf(b.from) + '→' + (b.to >= 0 ? tagOf(b.to) : '棄'); }).join('　') + '</small>' : '') + '</div>');
      if (e.t === 'out') (rounds[e.round] = rounds[e.round] || []).push('<div class="uc-ls bad">' + esc(who(e.seat)) + ' 出局（' + E.ZH[s.seats[e.seat].role] + '）</div>');
      if (e.t === 'reshuffle') (rounds[e.round] = rounds[e.round] || []).push('<div class="uc-ls tie">身份失序</div>');
    });
    Object.keys(rounds).sort(function (a, b) { return a - b; }).forEach(function (k) { h += '<div class="uc-lr">第 ' + k + ' 輪</div>' + rounds[k].join(''); });
    openSheet('<h3>回放</h3><p class="uc-note">平民詞：' + esc(s.civWord || '—') + (s.spyWord ? '｜臥底詞：' + esc(s.spyWord) : '') + '</p><div class="uc-log replay">' + h + '</div><div class="uc-sheetfoot"><button type="button" class="uc-btn" data-a="__close">關閉</button></div>', function () {}, { cls: 'tall' });
  }
  function shareText() {
    var r = S.run, s = r.s, side = s.winner;
    var t = '【誰是臥底・' + E.MODES[s.mode].zh + '】' + (side === 'civ' ? '平民勝利' : side === 'spy' ? '臥底勝利' : side === 'blank' ? '空白奇蹟' : side === 'team' ? '默契 ' + s.team + ' 分' : '本局結束') +
      (s.mode === 'allspy' ? '' : '｜平民詞「' + s.civWord + '」' + (s.spyWord ? '、臥底詞「' + s.spyWord + '」' : '')) + '｜' + s.round + ' 輪・' + s.n + ' 人｜餘溫桌遊俱樂部';
    if (navigator.share) { navigator.share({ text: t }).catch(function () { /* 略過 */ }); return; }
    try { navigator.clipboard.writeText(t).then(function () { toast('已複製對局結果'); }, function () { toast(t, 4000); }); } catch (e) { toast(t, 4000); }
  }

  // ═════════════════════════ 互動 ═════════════════════════
  function startFrom(room) { EDIT = null; ROOM = Object.assign({}, room); delete ROOM.spectate; if (!room.spectate) saveRoom(); startRun(room); }
  function openRoom(mode, spectate) {
    loadChars().then(function () {
      EDIT = presetRoom(mode || ROOM.mode || 'classic', ROOM); EDIT.spectate = !!spectate; EDIT.code = String(1000 + Math.floor(Math.random() * 9000));
      if (spectate) EDIT.seats = [];
      S.screen = 'room'; draw();
    });
  }
  view.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]'); if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true' && b.getAttribute('data-a') !== 'friends') return;
    var a = b.getAttribute('data-a'), r = S.run;
    if (a !== 'peek') sfx('tap');
    switch (a) {
      case 'back':
        if (S.screen === 'lobby') { W.back(); return; }
        if (S.screen === 'result') { endRun(); go('lobby'); return; }
        go('lobby'); return;
      case 'settings': settingsSheet(); return;
      case 'quick': loadChars().then(function () { startFrom(presetRoom('classic', Object.assign({}, ROOM_DEF, { n: Math.max(6, Math.min(8, ROOM.n || 7)), ailv: ROOM.ailv, voice: ROOM.voice }))); }); return;
      case 'create': openRoom(ROOM.mode, false); return;
      case 'mode': openRoom(b.getAttribute('data-v'), false); return;
      case 'daily': loadChars().then(function () { var R0 = presetRoom('classic', ROOM); R0.cat = 'daily'; R0.lv = 'mix'; startFrom(R0); }); return;
      case 'resume': { var L = hasLive(); if (!L) { toast('沒有可以繼續的對局'); draw(); return; } loadChars().then(function () { startRun(L.room, L); }); return; }
      case 'friends': toast('好友連線房還沒開放：目前只能和 AI 角色一起玩。', 2600); return;
      case 'watch': openRoom('classic', true); return;
      case 'rules': go('rules'); return;
      case 'workshop': go('workshop'); return;
      case 'rank': go('rank'); return;
      case 'records': go('records'); return;
      case 'shop': go('shop'); return;
      case 'theme': SET.theme = b.getAttribute('data-v'); saveSet(); toast('已套用主題'); draw(); return;
      case 'hist': histSheet(+b.getAttribute('data-i')); return;
      case 'wadd': {
        var A1 = ($('#wa') || {}).value || '', B1 = ($('#wb') || {}).value || '';
        var item = { a: A1.trim(), b: B1.trim(), lv: +(($('#wl') || {}).value || 2), s: ($('#ws') || {}).value || '', ca: ($('#wca') || {}).value || '', cb: ($('#wcb') || {}).value || '' };
        var ok = WD.custom([item]);
        if (!ok.length) { toast('兩個詞都要填，而且不能一樣'); return; }
        var o = ok[0];
        var leak = o.s.concat(o.ca, o.cb).filter(function (c) { return c.indexOf(o.a) >= 0 || c.indexOf(o.b) >= 0; });
        if (leak.length) { toast('提示裡不能直接出現詞語：「' + leak[0] + '」'); return; }
        CUSTOM.unshift({ a: o.a, b: o.b, lv: o.lv, s: o.s, ca: o.ca, cb: o.cb }); CUSTOM = CUSTOM.slice(0, 300); saveCustom(); toast('已加入我的詞庫'); draw(); return;
      }
      case 'wdel': CUSTOM.splice(+b.getAttribute('data-i'), 1); saveCustom(); draw(); return;
      // 房間
      case 'set': {
        var k = b.getAttribute('data-k'), v = b.getAttribute('data-v');
        if (k === 'mode') { var keep = EDIT.spectate, seats = EDIT.seats, code = EDIT.code; EDIT = presetRoom(v, EDIT); EDIT.spectate = keep; EDIT.seats = seats; EDIT.code = code; EDIT.counts = null; }
        else if (k === 'speak' || k === 'talkSec' || k === 'rounds') EDIT[k] = +v;
        else if (k === 'ailv') EDIT.ailv = v === 'mix' ? 'mix' : +v;
        else EDIT[k] = v;
        draw(); return;
      }
      case 'n': { var M = E.MODES[EDIT.mode]; EDIT.n = clamp(EDIT.n + (+b.getAttribute('data-v')), M.min, M.max); EDIT.counts = null; draw(); return; }
      case 'cnt': {
        var c = E.counts(EDIT.n, EDIT.mode, rulesOf(EDIT)), lim = E.limits(EDIT.n);
        var sp = clamp(c.spy + (+b.getAttribute('data-v')), 1, lim.maxSpy);
        EDIT.counts = { spy: sp, blank: c.blank };
        var c2 = E.counts(EDIT.n, EDIT.mode, rulesOf(EDIT)); if (c2.spy !== sp) toast('這個人數最多 ' + c2.spy + ' 個臥底');
        draw(); return;
      }
      case 'seat': seatSheet(+b.getAttribute('data-i')); return;
      case 'start': if (!EDIT) return; startFrom(Object.assign({}, EDIT)); return;
      // 牌桌
      case 'leave':
        if (r && r.s.phase !== 'over' && !r.spectate) { openSheet('<h3>離開牌桌？</h3><p class="uc-note">這一局會先保存，回到大廳可以「繼續上一局」。</p><div class="uc-sheetfoot"><button type="button" class="uc-btn" data-a="__close">留下來</button><button type="button" class="uc-btn primary" data-a="go">離開</button></div>', function (x) { if (x === 'go') { closeSheet(); go('lobby'); } }); return; }
        go('lobby'); return;
      case 'tab': S.tab = b.getAttribute('data-v'); renderPanel(); return;
      case 'flipmine': flipMine(); return;
      case 'gotit': closeMyCard(); return;
      case 'pass': if (r) { var res0 = act(r.human, { t: 'pass' }); if (!res0.ok) toast('現在不能這樣做'); } return;
      case 'endtalk': if (r) act(r.human, { t: 'endTalk' }); return;
      case 'abstain': if (r) { act(r.human, { t: 'vote', target: -1 }); r.sel = -1; renderAct(); } return;
      case 'vote': if (r && r.sel >= 0) { var rv = act(r.human, { t: 'vote', target: r.sel }); if (rv.ok) { r.sel = -1; buzz(12); } else toast('這一票投不了'); renderAll(); } return;
      case 'pickvote': if (r) { var i = +b.getAttribute('data-i'); r.sel = r.sel === i ? -1 : i; buzz(8); renderSeats(); renderAct(); } return;
      case 'gpass': if (r) act(r.human, { t: 'pass' }); return;
      case 'speed': if (r) { r.speed = +b.getAttribute('data-v') || 1; renderAct(); } return;
      case 'god': SET.god = !SET.god; saveSet(); renderAll(); renderTableCards(); return;
      case 'ntag': if (r) { var ni = +b.getAttribute('data-i'), nv = b.getAttribute('data-v'); r.notes.tags[ni] = r.notes.tags[ni] === nv ? '' : nv; renderPanel(); renderSeats(); } return;
      case 'emote': if (r && r.human >= 0) { var em = b.getAttribute('data-v'); bubble(r.human, em, 'talk', 1800); logLine({ seat: r.human, text: em, kind: 'emote', round: r.s.round }); sfx('emote'); } return;
      // 結算
      case 'replay': replaySheet(); return;
      case 'share': shareText(); return;
      case 'lobby': endRun(); go('lobby'); return;
      case 'again': { var room = r ? r.room : ROOM; endRun(); loadChars().then(function () { startRun(Object.assign({}, room, { code: String(1000 + Math.floor(Math.random() * 9000)) })); }); return; }
    }
  });
  // 按住看自己的詞
  view.addEventListener('pointerdown', function (e) {
    var b = e.target.closest('[data-a="peek"]'); if (!b || !S.run) return;
    S.run.peek = true; var bb = b.querySelector('b'); if (bb) bb.textContent = S.run.s.seats[S.run.human].word || '（白板）'; b.classList.add('on');
    var off = function () { if (S.run) S.run.peek = false; if (bb) bb.textContent = '••••'; b.classList.remove('on'); window.removeEventListener('pointerup', off, true); window.removeEventListener('pointercancel', off, true); };
    window.addEventListener('pointerup', off, true); window.addEventListener('pointercancel', off, true);
  });
  view.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.closest('[data-a="pickvote"]')) e.target.click(); });
  view.addEventListener('submit', function (e) {
    var f = e.target, a = f.getAttribute('data-a'), r = S.run; e.preventDefault();
    var inp = f.querySelector('input'), text = inp ? inp.value.trim() : '';
    if (a === 'postform') { if (!text || !r) return; postLine(r.human >= 0 ? r.human : 0, text); inp.value = ''; var ais = []; r.seats.forEach(function (p, i) { if (i !== r.human) ais.push(i); }); var j = ais[Math.floor(Math.random() * ais.length)]; setTimeout(function () { postLine(j, line(j, 'postgame')); }, 900 + Math.random() * 800); return; }
    if (!r || !text) { if (a === 'sayform' && !text) toast('先寫一句描述，或按「沉默」'); return; }
    var res;
    if (a === 'sayform') res = act(r.human, { t: 'say', text: text });
    else if (a === 'talkform') res = act(r.human, { t: 'talk', text: text });
    else if (a === 'guessform') res = act(r.human, { t: 'guess', word: text });
    if (!res) return;
    if (!res.ok) {
      var msg = { word: '不能說出你的詞語喔', part: '不能包含詞語裡連續的兩個字', long: '太長了（最多 40 字）', empty: '先寫一句話', tooMany: '這輪討論你已經說兩句了', notYou: '還沒輪到你', phase: '現在不能這樣做' }[res.code] || '現在不能這樣做';
      toast(msg); sfx('warn'); buzz(30); return;
    }
    inp.value = ''; sfx('send');
  });
  view.addEventListener('input', function (e) {
    var t = e.target;
    if (t.getAttribute('data-a') === 'note' && S.run) { S.run.notes.text = t.value.slice(0, 2000); }
    if (t.getAttribute('data-a') === 'nr' && EDIT) { EDIT.n = +t.value; EDIT.counts = null; var em = $('.uc-room h3 em'); if (em) em.textContent = EDIT.n + ' 人'; clearTimeout(nrT); nrT = setTimeout(draw, 160); }
  });
  var nrT = 0;
  view.addEventListener('change', function (e) {
    var t = e.target;
    if (t.getAttribute('data-a') === 'tgl' && EDIT && S.screen === 'room') { EDIT[t.getAttribute('data-k')] = !!t.checked; if (t.getAttribute('data-k') === 'blank') EDIT.counts = null; draw(); }
  });

  // ───────── 暫停與續玩 ─────────
  function pause(on) {
    var r = S.run; if (!r || r.ended) return;
    if (on) {
      if (r.paused) return;
      r.paused = true; r.pauseLeft = r.turnEnd ? r.turnEnd - Date.now() : 0; r.pauseKey = r.s.step + '|' + r.s.phase;
      clearAll(r); stopSay(); amb(false); saveLive();
      var F = FX(); try { if (F && F.cancel) F.cancel(); } catch (e) { /* 略過 */ }
    } else if (r.paused && !document.hidden) {
      r.paused = false; amb(true);
      // 被打斷的動畫與 AI 動作重新排程；自己的發言時間接著剩下的算
      r.key = ''; r.thinking = -1;
      if (r.cardOpen) return;
      if (r.playing || r.queue.length) { r.playing = false; playQueue(); } else schedule();
      if (r.turnEnd && r.pauseLeft > 1000 && r.pauseKey === r.s.step + '|' + r.s.phase) r.turnEnd = Date.now() + r.pauseLeft;
      if (r.s.phase === 'over' && !r.done) finish();
    }
  }
  document.addEventListener('visibilitychange', function () { pause(document.hidden); });
  window.addEventListener('wos:park', function () { pause(true); var S2 = SFX(); if (!S.run || S.run.ended) try { if (S2) S2.stop(); } catch (e) { /* 略過 */ } });
  window.addEventListener('wos:unpark', function () { pause(false); });
  window.addEventListener('pagehide', function () { saveLive(); var S2 = SFX(); try { if (S2) S2.stop(); } catch (e) { /* 略過 */ } });
  var rsT = 0;
  window.addEventListener('resize', function () { layoutMode(); clearTimeout(rsT); rsT = setTimeout(function () { if (S.run && S.screen === 'table') layout(); }, 120); });
  // ───────── 版面模式：只看「沒開鍵盤時」的大小（undercover.css 的 #uc.lay-pw／lay-ls／lay-xl／lay-xxl） ─────────
  // iPad 打字描述時，外殼把 App 的高度縮成鍵盤上方那一塊；以前照當下寬高選版面，直放會變成橫放版、三欄變兩欄，整個畫面重排像重開。
  // 輸入框有焦點、寬度沒變、只是變矮時沿用原本的版面；轉向或真的換視窗大小才重選。
  var LAY = { w: 0, h: 0 }, LAY_CLS = ['lay-pw', 'lay-ls', 'lay-xl', 'lay-xxl'];
  function editing() { var a = document.activeElement; return !!(a && a !== document.body && root.contains(a) && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && /^(text|search|)$/i.test(a.getAttribute('type') || '')))); }
  function layoutMode() {
    var w = window.innerWidth || root.clientWidth, h = window.innerHeight || root.clientHeight;
    if (!w || !h) return;
    if (LAY.w && editing() && Math.abs(w - LAY.w) < 2 && h < LAY.h) return;   // 鍵盤彈出：不換版面
    LAY.w = w; LAY.h = h;
    var land = w > h, on = { 'lay-pw': w >= 700 && !land, 'lay-ls': land && h <= 560, 'lay-xl': land && w >= 980 && h >= 600, 'lay-xxl': land && w >= 1300 && h >= 700 };
    LAY_CLS.forEach(function (k) { if (root.classList.contains(k) !== on[k]) root.classList.toggle(k, on[k]); });
  }
  layoutMode();

  function entry() {
    applySet();
    var h = (location.hash || '').replace('#', '');
    if (h === 'quick') { loadChars().then(function () { startFrom(presetRoom('classic', ROOM)); }); return; }
    if (h === 'watch') { openRoom('classic', true); return; }
    if (h === 'rules' || h === 'records' || h === 'rank' || h === 'workshop' || h === 'shop') { S.screen = h; draw(); return; }
    S.screen = 'lobby'; draw();
    loadChars().then(function () { if (S.screen === 'lobby') draw(); });
  }
  window.addEventListener('hashchange', function () { if (!S.run) entry(); });
  // 測試與除錯用
  window.Undercover = { state: function () { return S; }, act: function (seat, a) { return act(seat, a); }, start: function (mode, o) { return loadChars().then(function () { startFrom(presetRoom(mode || 'classic', Object.assign({}, ROOM, o || {}))); }); }, watch: function (o) { return loadChars().then(function () { var R0 = presetRoom((o && o.mode) || 'classic', Object.assign({}, ROOM, o || {})); R0.spectate = true; startRun(R0); }); } };
  entry();
})();
