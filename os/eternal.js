/* 餘溫桌遊俱樂部 WARMTH GAME CLUB · C06 永夜圓桌 ETERNAL NIGHT —— 介面（os/eternal.js）
 *
 * 入口：os/EternalNight.html（data-wos-root 的 #en，bridge.js data-fit="flex"）。從桌遊俱樂部的遊戲目錄進來，返回回俱樂部（不是主畫面上的獨立 App）。
 *   網址 hash：#quick 快速開局、#watch 全 AI 觀戰、#story 星燈遠征（劇情）、#rank 排位、#rules 規則與圖鑑、#records 戰績與成就、#shop 主題。
 * 檔案：eternal-engine.js（規則）、eternal-ai.js（AI 推理）、eternal-lines.js（角色台詞）、eternal-art.js（塔羅卡面、卡背、星燈、圓桌、圖示、六款主題）、
 *   eternal-fx.js（全螢幕動畫）、eternal-sfx.js（音效）、eternal.css。測試：node tools/eternal-test/run.js
 * 隱藏資訊：畫面只拿 ENEngine.view(自己) 與 redact 過的事件；每位 AI 只拿它自己的 view（自己的身份與情報、公開發言、公開投票、公開任務結果）。
 *   全 AI 觀戰時你沒有座位，可以打開「上帝視角」看所有身份——你不參與，所以不影響公平。
 * 後端：GET /api/characters（kind !== 'npc' 的角色可以入座）、GET /api/providers（有沒有可用的語言模型）、
 *   POST /api/ai/design（AI 的圓桌發言；一句一次，失敗或逾時改用台詞庫）。不寫任何角色記憶。
 * localStorage（每個身分各一份）：warmth.eternal.settings／room／stats／history／rank／live
 * 主題只改變美術、音效及動畫，不提供額外情報或競技優勢；所有人的卡背永遠一模一樣。
 */
(function () {
  'use strict';
  var W = window.WOS || { live: false, api: function () { return Promise.reject(new Error('offline')); }, back: function () { history.back(); } };
  var E = window.ENEngine, AI = window.ENAI;
  var root = document.getElementById('en'), viewEl = document.getElementById('enview');
  var sheetWrap = document.getElementById('ensheet'), toastEl = document.getElementById('entoast');
  if (!root || !E || !AI) return;
  function ART() { return window.ENArt || null; }
  function FX() { return window.ENFx || null; }
  function SFX() { return window.ENSfx || null; }
  function LN() { return window.ENLines || null; }
  var REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var S = { screen: 'lobby', run: null, last: null, review: null };

  // ───────── 小工具 ─────────
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return v === undefined ? null : false; } }
  function $(sel, el) { return (el || root).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || root).querySelectorAll(sel)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDur(ms) { var s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + pad2(s % 60); }
  function fmtDate(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function hash(s) { s = String(s || ''); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function shuffled(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  var tT = 0;
  function toast(msg, ms) { if (!msg) return; toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2200); }
  function buzz(ms) { if (!SET.haptics) return; try { if (navigator.vibrate) navigator.vibrate(ms || 10); } catch (e) { /* 略過 */ } }
  var GLY = { back: '‹', close: '×', gear: '⚙', send: '➤', check: '✓', cross: '✕', eye: '◉', crown: '♛', shield: '⛨', candle: '♨', moon: '☾', sun: '☼', star: '★', scroll: '☰', quill: '✎', note: '✎',
    hourglass: '⧗', bell: '♪', book: '☰', lock: '🔒', users: '👥', robot: '◎', replay: '↺', home: '⌂', again: '↻', sound: '♪', 'sound-off': '×', spark: '✦', lamp: '✧', door: '⌂', fog: '≋', info: 'i',
    play: '▶', pause: '❚❚', skip: '⏭', trophy: '♛', flag: '⚑', chat: '❝', timer: '◷', mask: '◐', key: '⚿', plus: '+', minus: '−', share: '⇪', edit: '✎', trash: '⌫', calendar: '▦', palette: '◇', compass: '✣', sword: '†', 'eye-off': '◌' };
  function ic(name) { var A = ART(); var s = A && A.icon ? A.icon(name) : ''; return s || '<span class="en-gly" aria-hidden="true">' + (GLY[name] || '•') + '</span>'; }

  // ───────── 設定與存檔 ─────────
  var SET_DEF = { anim: 'full', pace: 1, sfx: true, vol: 0.8, amb: true, ambVol: 0.45, voice: true, haptics: true, noFlash: false, ai: 'auto', theme: 'night', god: true, takeover: true };
  var SET = Object.assign({}, SET_DEF, ls('warmth.eternal.settings') || {});
  function saveSet() { ls('warmth.eternal.settings', SET); applySet(); }
  function applySet() {
    var S2 = SFX();
    if (S2) { try { S2.setEnabled(!!SET.sfx); S2.setVolume(+SET.vol); if (S2.setGroup) { S2.setGroup('sfx', 1); S2.setGroup('amb', +SET.ambVol); } } catch (e) { /* 略過 */ } }
    applyTheme();
    root.classList.toggle('en-reduce', REDUCE || SET.anim === 'off');
    root.classList.toggle('en-noflash', !!SET.noFlash);
  }
  function applyTheme() {
    var A = ART(), th = A && A.theme ? A.theme(SET.theme) : null;
    if (th && th.vars) Object.keys(th.vars).forEach(function (k) { root.style.setProperty(k, th.vars[k]); });
    root.setAttribute('data-theme', th ? th.id : SET.theme || 'night');
    root.classList.toggle('en-light', !!(th && th.dark === false));
    try { var m = document.querySelector('meta[name="theme-color"]'); if (m && th && th.vars) m.setAttribute('content', th.vars['--en-bg']); } catch (e) { /* 略過 */ }
  }
  /** 動畫檔位：系統減少動態 → 關；加速到 4 倍 → 關；2 倍以上 → 精簡 */
  function fxMode() {
    if (REDUCE) return 'off';
    var sp = S.run ? S.run.speed || 1 : 1;
    if (sp >= 4) return 'off';
    if (sp >= 2 && SET.anim === 'full') return 'short';
    return SET.anim;
  }
  function fxOpts(o) { o = o || {}; o.mode = fxMode(); o.theme = SET.theme; o.noFlash = !!SET.noFlash; o.reduce = REDUCE; if (!o.host) o.host = $('.en-fxhost') || root; return o; }
  function fx(name, o) { var F = FX(); if (!F || typeof F[name] !== 'function' || fxMode() === 'off') return Promise.resolve(true); try { return Promise.resolve(F[name](fxOpts(o))).catch(function () { return false; }); } catch (e) { return Promise.resolve(false); } }
  function stamp(text, tone) { var F = FX(); if (!F || !F.stamp || fxMode() === 'off') { toast(text, 1500); return; } try { F.stamp(text, fxOpts({ tone: tone || 'info' })); } catch (e) { /* 略過 */ } }
  function sfx(name, o) { var S2 = SFX(); if (!S2 || !SET.sfx) return; try { S2.play(name, o); } catch (e) { /* 略過 */ } }
  function amb(on) { var S2 = SFX(); if (!S2 || !S2.ambient) return; try { S2.ambient(!!(on && SET.sfx && SET.amb)); } catch (e) { /* 略過 */ } }
  var unlocked = false;
  // iOS 可能在來電、背景之後把音訊暫停，所以每次點擊都重新解鎖（重複呼叫無害）
  document.addEventListener('pointerdown', function () { var S2 = SFX(); try { if (S2) S2.unlock(); } catch (e) { /* 略過 */ } if (!unlocked) { unlocked = true; if (S.run && !S.run.ended && !S.run.paused) amb(true); } }, true);

  var ST_DEF = { games: 0, wins: 0, dawnWins: 0, nightWins: 0, byRole: {}, modes: {}, ach: {}, ratings: {}, streak: 0, best: 0 };
  var ST = Object.assign({}, ST_DEF, ls('warmth.eternal.stats') || {});
  ['byRole', 'modes', 'ach', 'ratings'].forEach(function (k) { if (!ST[k] || typeof ST[k] !== 'object') ST[k] = {}; });
  function saveSt() { ls('warmth.eternal.stats', ST); }
  var HIST = ls('warmth.eternal.history') || [];
  var RANK = Object.assign({ pts: 1000, games: 0, wins: 0, peak: 1000, log: [] }, ls('warmth.eternal.rank') || {});
  function saveRank() { ls('warmth.eternal.rank', RANK); }

  // ───────── 角色與來賓 ─────────
  var DATA = { chars: [], loaded: false, llm: false, provider: '' };
  var GUESTS = [['銀弦', 'analyst', '習慣替每一票做記號的抄寫員。'], ['黑羽', 'schemer', '笑起來很好看的宮廷樂師。'], ['緋櫻', 'tsundere', '嘴上不饒人的見習騎士。'], ['霜語', 'stoic', '話很少的守墓人。'],
    ['小鈴', 'natural', '第一次進王城的旅人。'], ['蒼岳', 'leader', '帶過商隊的領隊。'], ['星瑠', 'dreamy', '說話像在念星圖的占星師。'], ['青嵐', 'steady', '溫和的修道院醫師。'],
    ['夜笛', 'schemer', '總是最後一個開口的吟遊詩人。'], ['白芷', 'steady', '冷靜的藥師。'], ['琥珀', 'natural', '好奇心旺盛的見習魔法師。'], ['鴉', 'stoic', '戴著面具的旅人。']];
  function guest(i) { var g = GUESTS[i % GUESTS.length]; return { kind: 'guest', id: 'guest_' + (i % GUESTS.length), name: g[0], avatar: '', persona: g[1], text: g[2] }; }
  function personaText(c) { var d = c.data || {}; return [d.persona, d.personality, d.identity, Array.isArray(d.tags) ? d.tags.join(' ') : '', c.desc].filter(Boolean).join(' '); }
  // 從角色設定的文字猜人格（只用來決定說話與推理的風格）
  var PERSONA_KEYS = [
    ['tsundere', /傲嬌|嘴硬|彆扭|口是心非|不坦率/], ['schemer', /腹黑|心機|算計|笑裡藏刀|狡猾|狐狸|城府|陰謀/], ['stoic', /三無|寡言|沉默|話少|無口|面癱|冰山|冷淡|淡漠/],
    ['dreamy', /電波|神秘|占卜|夢|星空|宇宙|詩人|奇幻|妖精/], ['leader', /領導|隊長|會長|帶頭|指揮|將軍|主持|大哥|大姐|社長|班長|王子|公主|國王|女王/],
    ['analyst', /理性|分析|邏輯|偵探|推理|學者|研究|數據|教授|醫生|律師/], ['natural', /天然|迷糊|單純|天真|元氣|活潑|開朗|呆萌|小動物/], ['steady', /沉穩|溫柔|溫和|穩重|成熟|耐心|體貼|治癒/]
  ];
  function enPersona(text, id) {
    var t = String(text || '');
    for (var i = 0; i < PERSONA_KEYS.length; i++) if (PERSONA_KEYS[i][1].test(t)) return PERSONA_KEYS[i][0];
    var ids = AI.PERSONAS.map(function (p) { return p.id; });
    return ids[hash(id || t) % ids.length];
  }
  function loadChars() {
    if (DATA.loaded) return Promise.resolve(DATA.chars);
    var p1 = W.api('/api/characters').then(function (r) {
      var list = Array.isArray(r) ? r : (r && (r.characters || r.items)) || [];
      DATA.chars = list.filter(function (c) { return c && c.id && c.name && c.kind !== 'npc'; }).map(function (c) {
        var d = c.data || {}, txt = personaText(c);
        return { kind: 'char', id: c.id, name: String(c.name).slice(0, 16), avatar: typeof c.avatar === 'string' ? c.avatar : '', persona: enPersona(txt, c.id), text: txt.slice(0, 60), voice: d.voice || null };
      });
    }).catch(function () { DATA.chars = []; });
    var p2 = W.api('/api/providers').then(function (r) { var a = r && r.active; DATA.provider = (a && a.provider) || ''; DATA.llm = !!(a && a.provider && a.provider !== 'mock'); }).catch(function () { DATA.llm = false; });
    return Promise.all([p1, p2]).then(function () { DATA.loaded = true; return DATA.chars; });
  }
  function avatar(p, cls) {
    var nm = (p && p.name) || '?', src = p && p.avatar;
    var hue = 0; String(nm).split('').forEach(function (ch) { hue = (hue * 31 + ch.charCodeAt(0)) % 360; });
    if (src && /^(https?:|data:image\/|\/|\.\.?\/|blob:)/.test(src)) return '<span class="en-av ' + (cls || '') + '"><img src="' + esc(src) + '" alt="" loading="lazy" decoding="async" draggable="false"></span>';
    return '<span class="en-av ' + (cls || '') + '" style="--h:' + hue + '"><b>' + esc(p && p.kind === 'me' ? '你' : nm.charAt(0)) + '</b></span>';
  }
  function personaZh(id) { var p = AI.PERSONAS.filter(function (x) { return x.id === id; })[0]; return p ? p.zh : ''; }
  function lvZh(lv) { var L = AI.LV[lv]; return L ? L.zh : ''; }

  // 朗讀：角色有雲端聲音用 TA 自己的聲音，沒有用瀏覽器語音；回傳 Promise（說完或被打斷）
  var ttsTok = null;
  function stopSay() { if (ttsTok) { ttsTok.stop = true; if (ttsTok.cloud) try { ttsTok.cloud.stop(); } catch (e) { /* 略過 */ } if (ttsTok.done) ttsTok.done(); } ttsTok = null; try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* 略過 */ } }
  function say(text, seat) {
    if (!text || !seat || seat.kind === 'me' || !SET.voice || seat.voiceOn === false || !(S.run && S.run.room.voice !== false)) return Promise.resolve();
    var VO = null;
    if (seat.kind === 'char' && seat.voice && seat.voice.provider && seat.voice.provider !== 'browser') { try { VO = window.top.YWVoiceOut; } catch (e) { VO = null; } }
    stopSay();
    return new Promise(function (res) {
      var tok = ttsTok = { stop: false, cloud: null, done: res };
      var cap = setTimeout(res, 12000);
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
      var u = new SpeechSynthesisUtterance(text); u.lang = 'zh-TW'; u.rate = 1.06;
      var vs = S2.getVoices ? S2.getVoices() : [], N = null; try { N = window.top.YWSay || null; } catch (e) { N = null; }
      if (N && N.fit) N.fit(u, { who: seat.kind === 'char' ? DATA.chars.filter(function (x) { return x.id === seat.id; })[0] : null, voices: vs });
      else { var v = vs.filter(function (x) { return /^zh[-_](TW|HK|Hant)/i.test(x.lang); })[0] || vs.filter(function (x) { return /^zh/i.test(x.lang); })[0]; if (v) u.voice = v; }
      u.onend = fin; u.onerror = fin;
      if (!tok.stop) S2.speak(u); else fin();
    } catch (e) { fin(); }
  }

  // ───────── 房規 ─────────
  // seats：AI 座位（不含你）{ kind:'auto'|'char'|'guest', id, lv, persona:'auto'|人格, voice }
  var ROOM_DEF = { mode: 'classic', n: 7, speak: 60, seats: [], ailv: 3, myRole: 'random', events: true, herald: false, anon: false, extra: true, fast: false, voice: true, roles: null };
  var ROOM = Object.assign({}, ROOM_DEF, ls('warmth.eternal.room') || {});
  if (!Array.isArray(ROOM.seats)) ROOM.seats = [];
  function saveRoom() { ls('warmth.eternal.room', ROOM); }
  function rulesOf(room) {
    var o = { extra: room.extra !== false, anon: !!room.anon, fast: !!room.fast, maxLen: 80 };
    if (room.mode === 'custom') { o.events = room.events ? 'random' : false; o.herald = !!room.herald; }
    if (room.mode === 'custom' && Array.isArray(room.roles) && room.roles.length === room.n && E.checkRoles(room.n, room.roles).ok) o.roles = room.roles.slice();
    return o;
  }
  function rolesFor(room) { var r = rulesOf(room); var m = E.mergeRules(room.mode, r); return r.roles || E.defaultRoles(room.n, m); }
  /** 座位：你（觀戰時沒有）＋AI；空位自動補你的角色或來賓 */
  function seatsFor(room, spectate) {
    var out = [], used = {}, gi = 0, n = room.n, want = n - (spectate ? 0 : 1);
    if (!spectate) out.push({ kind: 'me', id: 'me', name: '你', avatar: '', persona: '' });
    var pool = shuffled(DATA.chars);
    for (var k = 0; k < want; k++) {
      var c = room.seats[k] || { kind: 'auto' }, p = null;
      if (c.kind === 'char') { p = DATA.chars.filter(function (x) { return x.id === c.id; })[0] || null; if (p && used[p.id]) p = null; }
      else if (c.kind === 'guest') { var gx = GUESTS.map(function (g, i) { return guest(i); }).filter(function (g) { return g.id === c.id; })[0]; if (gx && !used[gx.id]) p = gx; }
      if (!p) { while (pool.length && used[pool[0].id]) pool.shift(); p = pool.length ? pool.shift() : null; }
      if (!p) { do { p = guest(gi++); } while (used[p.id] && gi < 40); }
      used[p.id] = 1;
      var seat = Object.assign({}, p);
      seat.lv = clamp(+c.lv || +room.ailv || 3, 1, 5);
      if (c.persona && c.persona !== 'auto') seat.persona = c.persona;
      seat.voiceOn = c.voice !== false;
      out.push(seat);
    }
    return out;
  }

  // ═════════════════════════ 畫面：大廳、開房、規則、戰績、排位、主題 ═════════════════════════
  var EDIT = null;   // 開房畫面正在編輯的房規
  var LORE = '千年前，王國依靠五座星燈維持晝夜的平衡。某一夜，星燈相繼熄滅，永恆的黑夜開始吞噬大地。十位受到邀請的旅人聚集於王城深處的圓桌……但並非所有人都希望黎明到來。';
  var FLOW = [['序幕・身份降臨', '每個人拿到一張秘密身份牌。'], ['永夜・秘密情報', '預言者、守燈人與永夜成員得知各自的情報。'], ['圓桌・隊長選任', '王冠在誰手上，誰就挑選這次遠征的隊員。'],
    ['辯論・自由發言', '依序發言，之後可以申請補充發言。'], ['契約・全員投票', '所有人同時投下贊成或反對，過半贊成才出發；連續否決五次，永夜獲勝。'], ['遠征・秘密任務', '隊員秘密交出任務牌：晨曦只能交成功，永夜可以交失敗。'],
    ['星燈・結果揭曉', '只公布成功與失敗的張數，不會知道是誰交的。'], ['終幕・最後裁決', '晨曦點亮三盞星燈後，終幕裁決者還有一次機會指認預言者。'], ['落幕・賽後復盤', '公開所有身份、投票紀錄與 AI 的推理摘要。']];
  var PRICE = { night: '免費', silver: '¥6／3,000 虹幣', rose: '¥12／6,000 虹幣', rabbit: '¥12／6,000 虹幣', abyss: '¥18／9,000 虹幣', neon: '¥18／9,000 虹幣' };
  var ACH = [
    { id: 'first', name: '初入永夜', note: '完成第一場永夜圓桌', icon: 'door', goal: 1, val: function () { return ST.games; } },
    { id: 'dawn10', name: '黎明守望者', note: '以晨曦陣營獲勝 10 次', icon: 'sun', goal: 10, val: function () { return ST.dawnWins; } },
    { id: 'night10', name: '黑月信徒', note: '以永夜陣營獲勝 10 次', icon: 'moon', goal: 10, val: function () { return ST.nightWins; } },
    { id: 'mask', name: '完美偽裝', note: '身為永夜，沒有被多數人懷疑，並且獲勝', icon: 'mask', goal: 1 },
    { id: 'eyes', name: '群星之眼', note: '在推理手帳裡正確標出所有人的陣營', icon: 'eye', goal: 1 },
    { id: 'silent', name: '無聲預言', note: '身為預言者獲勝，而且沒有被裁決者指認', icon: 'star', goal: 1 },
    { id: 'verdict', name: '終幕逆轉', note: '透過最後裁決，讓永夜逆轉獲勝', icon: 'hourglass', goal: 1 },
    { id: 'legend', name: '永夜傳說', note: '完成 100 場永夜圓桌', icon: 'trophy', goal: 100, val: function () { return ST.games; } }
  ];
  var TIERS = [[0, '燭火', 'candle'], [1100, '銀燈', 'lamp'], [1250, '金冠', 'crown'], [1400, '星辰', 'star'], [1600, '永夜傳說', 'moon']];
  function tierOf(p) { var t = TIERS[0]; TIERS.forEach(function (x) { if (p >= x[0]) t = x; }); return t; }
  function nextTier(p) { for (var i = 0; i < TIERS.length; i++) if (TIERS[i][0] > p) return TIERS[i]; return null; }

  function topbar(title, sub, back) {
    return '<header class="en-top"><button type="button" class="en-ib" data-a="' + (back || 'home') + '" aria-label="返回">' + ic('back') + '</button>' +
      '<div class="en-tt"><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>' +
      '<button type="button" class="en-ib" data-a="settings" aria-label="設定">' + ic('gear') + '</button></header>';
  }
  function chip(k, v, label, on, extra) { return '<button type="button" class="en-chip" data-a="' + (extra || 'room') + '" data-k="' + k + '" data-v="' + esc(v) + '" aria-pressed="' + (!!on) + '">' + label + '</button>'; }
  function sect(title, body, note, cls) { return '<section class="en-sec' + (cls ? ' ' + cls : '') + '"><h3>' + title + '</h3>' + body + (note ? '<p class="en-note">' + note + '</p>' : '') + '</section>'; }
  function tile(a, icon, title, sub, dis) { return '<button type="button" class="en-tile" data-a="' + a + '"' + (dis ? ' aria-disabled="true"' : '') + '><i>' + ic(icon) + '</i><b>' + title + '</b><small>' + sub + '</small></button>'; }

  function draw() {
    var h = '';
    root.setAttribute('data-screen', S.screen);
    if (S.screen === 'lobby') h = lobbyHtml();
    else if (S.screen === 'room') h = roomHtml();
    else if (S.screen === 'rules') h = rulesHtml();
    else if (S.screen === 'records') h = recordsHtml();
    else if (S.screen === 'rank') h = rankHtml();
    else if (S.screen === 'shop') h = shopHtml();
    else if (S.screen === 'result') h = resultHtml();
    else if (S.screen === 'review') h = reviewHtml();
    else return;
    viewEl.innerHTML = h;
    viewEl.scrollTop = 0;
    var sc = $('.en-scroll'); if (sc) sc.scrollTop = 0;
  }

  function lobbyHtml() {
    var live = ls('warmth.eternal.live'), A = ART();
    var resume = live && live.s && live.s.phase !== 'over' ? '<button type="button" class="en-resume" data-a="resume"><i>' + ic('hourglass') + '</i><span><b>上一局還沒結束</b><small>' + esc(E.MODES[live.s.mode].zh) + '・' + live.s.n + ' 人・第 ' + (live.s.q + 1) + ' 座星燈・' + fmtDate(live.at || Date.now()) + '</small></span><em>繼續</em></button>' : '';
    var lit = ST.games ? Math.round(ST.wins * 100 / ST.games) + '%' : '—';
    return '<div class="en-lobby en-scroll">' +
      '<header class="en-top"><button type="button" class="en-ib" data-a="exit" aria-label="回桌遊俱樂部">' + ic('back') + '</button><div class="en-tt"><small>WARMTH GAME CLUB・C06</small></div><button type="button" class="en-ib" data-a="settings" aria-label="設定">' + ic('gear') + '</button></header>' +
      '<section class="en-hero"><div class="en-hero-art" aria-hidden="true"><div class="en-hero-disc">' + (A ? A.table(SET.theme) : '') + '</div><i class="en-hero-moon"></i></div>' +
      '<p class="en-kicker">ETERNAL NIGHT</p><h1>永夜圓桌</h1><p class="en-lore">' + esc(LORE) + '</p>' +
      '<div class="en-cta"><button type="button" class="en-btn gold big" data-a="new">' + ic('crown') + '開設圓桌</button><button type="button" class="en-btn big" data-a="quick">' + ic('play') + '快速開局</button></div>' + resume +
      '<p class="en-meta"><span>5–10 人</span><span>20–45 分鐘</span><span>阿瓦隆式陣營推理</span><span>勝率 ' + lit + '</span></p></section>' +
      '<section class="en-tiles">' +
      tile('story', 'compass', '星燈遠征', '劇情模式・五個章節、多重結局') + tile('watch', 'eye', '全 AI 觀戰', '看 AI 角色們互相推理') +
      tile('rank', 'trophy', '排位模式', tierOf(RANK.pts)[1] + '・' + RANK.pts + ' 分') + tile('friends', 'users', '好友房', '線上連線還沒開放', true) +
      tile('rules', 'book', '規則與圖鑑', '身份、事件、星燈') + tile('records', 'scroll', '戰績與成就', ST.games + ' 場・' + Object.keys(ST.ach).length + '／8 成就') +
      tile('shop', 'palette', '主題', '六款圓桌主題') + '</section>' +
      '<p class="en-foot">以上原創身份與擴充玩法仍在平衡測試中。主題只改變美術、音效及動畫，不提供額外情報或競技優勢。</p></div>';
  }

  // ───────── 開房：秘密集會 ─────────
  function customRoles(room) {
    var sp = E.SPLIT[room.n], want = room.want || {}, d = [], k = [];
    var pair = want.pair !== false;
    if (pair) { d.push('prophet'); k.push('judge'); }
    if (want.keeper !== false) d.push('keeper');
    if (want.herald) d.push('herald');
    ['witch', 'sovereign', 'ghost'].forEach(function (r) { if (want[r]) k.push(r); });
    d = d.slice(0, sp[0]); k = k.slice(0, sp[1]);
    var kn = 0; while (d.length < sp[0] && kn < E.DECK.knight) { d.push('knight'); kn++; }
    ['keeper', 'herald'].forEach(function (r) { if (d.length < sp[0] && d.indexOf(r) < 0) d.push(r); });
    var ap = 0; while (k.length < sp[1] && ap < E.DECK.apostle) { k.push('apostle'); ap++; }
    ['witch', 'sovereign', 'ghost'].forEach(function (r) { if (k.length < sp[1] && k.indexOf(r) < 0) k.push(r); });
    var all = d.concat(k);
    return E.checkRoles(room.n, all).ok ? all : E.defaultRoles(room.n, E.mergeRules('custom', { herald: !!want.herald }));
  }
  function syncRoom(R) {
    R.n = clamp(+R.n || 7, 5, 10);
    if (R.mode === 'custom') R.roles = customRoles(R); else R.roles = null;
    var roles = rolesFor(R);
    if (R.myRole !== 'random' && roles.indexOf(R.myRole) < 0) R.myRole = 'random';
    return roles;
  }
  function roleChip(id, on) { var Ro = E.ROLES[id]; return '<button type="button" class="en-chip ' + Ro.side + '" data-a="room" data-k="myRole" data-v="' + id + '" aria-pressed="' + (!!on) + '">' + esc(Ro.zh) + '</button>'; }
  function roomHtml() {
    var R = EDIT || (EDIT = Object.assign({}, ROOM, { seats: (ROOM.seats || []).slice() }));
    var roles = syncRoom(R), sp = E.SPLIT[R.n], M = E.MODES[R.mode], A = ART();
    var modes = E.MODE_IDS.map(function (id) { var m = E.MODES[id]; return '<button type="button" class="en-mode" data-a="room" data-k="mode" data-v="' + id + '" aria-pressed="' + (R.mode === id) + '"><b>' + esc(m.zh) + '</b><small>' + esc(m.en) + '</small></button>'; }).join('');
    var nums = ''; for (var n = 5; n <= 10; n++) nums += chip('n', n, n + ' 人', R.n === n);
    var sizes = E.SIZES[R.n].map(function (z, q) { return '<span' + (q === (R.n >= 7 ? 3 : -1) ? ' class="two"' : '') + '>' + z + (q === 3 && R.n >= 7 ? '＊' : '') + '</span>'; }).join('');
    var speak = [[30, '30 秒'], [60, '60 秒'], [90, '90 秒'], [0, '不限']].map(function (x) { return chip('speak', x[0], x[1], +R.speak === x[0]); }).join('');
    var uniq = []; roles.forEach(function (r) { if (uniq.indexOf(r) < 0) uniq.push(r); });
    var mine = chip('myRole', 'random', '隨機分配', R.myRole === 'random') + uniq.map(function (r) { return roleChip(r, R.myRole === r); }).join('');
    var cnt = {}; roles.forEach(function (r) { cnt[r] = (cnt[r] || 0) + 1; });
    var deck = uniq.map(function (r) { var Ro = E.ROLES[r]; return '<div class="en-rcard ' + Ro.side + '"><div class="en-rart">' + (A ? A.identity(r, SET.theme) : '') + '</div><b>' + esc(Ro.zh) + (cnt[r] > 1 ? '<em>×' + cnt[r] + '</em>' : '') + '</b><small>' + esc(Ro.tag) + '</small></div>'; }).join('');
    var custom = '';
    if (R.mode === 'custom') {
      var w = R.want || {};
      var tg = function (k, label, on, note) { return '<button type="button" class="en-tog" data-a="room" data-k="' + k + '" data-v="' + (on ? 0 : 1) + '" aria-pressed="' + (!!on) + '"><span><b>' + label + '</b><small>' + note + '</small></span><i></i></button>'; };
      custom = sect('自訂規則', '<div class="en-togs">' +
        tg('events', '隨機事件', R.events, '每座星燈開始時抽一張事件卡') + tg('anon', '匿名投票', R.anon, '只公布贊成與反對的票數') + tg('extra', '補充發言', R.extra !== false, '依序發言後，每人可以再補充一次') +
        tg('fast', '快速發言', R.fast, '第一輪只有隊長與隊員發言') + '</div>') +
        sect('特殊身份', '<div class="en-togs">' +
        tg('w.pair', '星之預言者＋終幕裁決者', w.pair !== false, '一起出現；拿掉就沒有最後裁決') + tg('w.keeper', '守燈人', w.keeper !== false, '看見兩位可能的預言者') + tg('w.herald', '黎明信使', !!w.herald, '一局一次查看一位玩家的陣營') +
        tg('w.witch', '偽星魔女', !!w.witch, '在守燈人眼中偽裝成預言者') + tg('w.sovereign', '無影君主', !!w.sovereign, '預言者看不到他') + tg('w.ghost', '失序幽靈', !!w.ghost, '不認識其他永夜，也不被認出') + '</div>',
        '人數不夠放的身份會自動拿掉；空位補白銀騎士與黑月使徒。特殊角色仍需要平衡測試。');
    }
    var seatRows = '';
    for (var i = 0; i < R.n - 1; i++) {
      var c = R.seats[i] || { kind: 'auto' }, p = c.kind === 'char' ? DATA.chars.filter(function (x) { return x.id === c.id; })[0] : c.kind === 'guest' ? GUESTS.map(function (g, gi) { return guest(gi); }).filter(function (g) { return g.id === c.id; })[0] : null;
      var nm = p ? p.name : '自動入座', lv = clamp(+c.lv || +R.ailv || 3, 1, 5), per = c.persona && c.persona !== 'auto' ? c.persona : '';
      var lvs = ''; for (var L = 1; L <= 5; L++) lvs += '<button type="button" class="en-lv" data-a="seatlv" data-i="' + i + '" data-v="' + L + '" aria-pressed="' + (lv === L) + '" aria-label="Lv' + L + ' ' + lvZh(L) + '">' + L + '</button>';
      seatRows += '<div class="en-srow"><button type="button" class="en-spick" data-a="seatpick" data-i="' + i + '">' + avatar(p || { name: '?' }) + '<span><b>' + esc(nm) + '</b><small>' + esc(per ? personaZh(per) : p ? personaZh(p.persona) + '（自動）' : '從角色庫或來賓補上') + '</small></span></button>' +
        '<div class="en-lvs" role="group" aria-label="難度">' + lvs + '</div><button type="button" class="en-vo" data-a="seatvoice" data-i="' + i + '" aria-pressed="' + (c.voice !== false) + '" aria-label="語音">' + ic(c.voice !== false ? 'sound' : 'sound-off') + '</button></div>';
    }
    var allLv = ''; for (var L2 = 1; L2 <= 5; L2++) allLv += chip('ailv', L2, 'Lv' + L2 + ' ' + lvZh(L2), +R.ailv === L2);
    return '<div class="en-room">' + topbar('秘密集會', M.zh + '・' + R.n + ' 人') + '<div class="en-scroll"><div class="en-roomgrid">' +
      sect('模式', '<div class="en-modes">' + modes + '</div>', esc(M.note) + (R.mode === 'chaos' || R.mode === 'story' ? '　加入黎明信使。' : '')) +
      sect('人數', '<div class="en-chips">' + nums + '</div><div class="en-split"><span class="dawn">' + ic('sun') + '晨曦 <b>' + sp[0] + '</b></span><span class="night">' + ic('moon') + '永夜 <b>' + sp[1] + '</b></span><span class="sz">遠征人數 ' + sizes + '</span></div>',
        R.n >= 7 ? '＊第四座星燈需要兩張失敗牌才會熄滅。' : '') +
      sect('發言時間', '<div class="en-chips">' + speak + '</div>') +
      sect('身份配置', '<div class="en-deck">' + deck + '</div>', '同一種卡牌的背面完全相同；顏色、花紋、動畫與聲音都不會透露身份。') +
      sect('你的身份', '<div class="en-chips">' + mine + '</div>', '選擇身份方便練習；想要公平的對局請用隨機分配。') + custom +
      sect('AI 玩家', '<div class="en-chips">' + allLv + '</div><div class="en-seats">' + seatRows + '</div>', 'Lv1 新手主要看當下發言・Lv2 記得投票紀錄・Lv3 分析人際關聯・Lv4 多輪推理、辨識矛盾・Lv5 綜合機率與陣營策略。每位 AI 只知道自己的身份與公開資訊。') +
      sect('語音圓桌', '<div class="en-togs"><button type="button" class="en-tog" data-a="room" data-k="voice" data-v="' + (R.voice !== false ? 0 : 1) + '" aria-pressed="' + (R.voice !== false) + '"><span><b>AI 用自己的聲音發言</b><small>角色有設定聲音就用 TA 的聲音，否則用裝置語音</small></span><i></i></button></div>') +
      '</div></div><footer class="en-dock"><button type="button" class="en-btn gold big" data-a="start">' + ic('candle') + '入座開局</button></footer></div>';
  }
  function seatPickSheet(i) {
    var R = EDIT, c = R.seats[i] || { kind: 'auto' };
    var item = function (kind, id, p, sub) { var on = c.kind === kind && (kind === 'auto' || c.id === id); return '<button type="button" class="en-pitem" data-a="pick" data-v="' + kind + '|' + esc(id || '') + '" aria-pressed="' + on + '">' + avatar(p) + '<span><b>' + esc(p.name) + '</b><small>' + esc(sub) + '</small></span></button>'; };
    var h = item('auto', '', { name: '自' }, '自動：先用你的角色，再請來賓');
    if (DATA.chars.length) h += '<h4>我的角色</h4>' + DATA.chars.map(function (p) { return item('char', p.id, p, personaZh(p.persona) + (p.voice && p.voice.provider ? '・有聲音' : '')); }).join('');
    else h += '<p class="en-note">角色庫還沒有角色（或還沒登入），先由來賓入座。</p>';
    h += '<h4>來賓</h4>' + GUESTS.map(function (g, gi) { var p = guest(gi); return item('guest', p.id, p, personaZh(p.persona) + '・' + p.text); }).join('');
    var per = '<h4>說話與推理風格</h4><div class="en-chips">' + chip('persona', 'auto', '自動', !c.persona || c.persona === 'auto', 'seatper') + AI.PERSONAS.map(function (p) { return chip('persona', p.id, p.zh, c.persona === p.id, 'seatper'); }).join('') + '</div>';
    openSheet('<h3>第 ' + (i + 1) + ' 位 AI</h3><div class="en-plist">' + h + '</div>' + per + '<div class="en-sheetact"><button type="button" class="en-btn" data-a="__close">完成</button></div>', function (a, b) {
      if (a === 'pick') { var v = b.getAttribute('data-v').split('|'); R.seats[i] = Object.assign({}, R.seats[i] || {}, { kind: v[0], id: v[1] || '' }); seatPickSheet(i); draw(); }
      else if (a === 'seatper') { R.seats[i] = Object.assign({ kind: 'auto' }, R.seats[i] || {}, { persona: b.getAttribute('data-v') }); seatPickSheet(i); draw(); }
    }, { cls: 'tall' });
  }

  // ───────── 規則與圖鑑 ─────────
  function rulesHtml() {
    var A = ART(), tab = S.rulesTab || 'flow', body = '';
    if (tab === 'flow') {
      body = '<p class="en-lead">' + esc(LORE) + '</p><ol class="en-flow">' + FLOW.map(function (f) { return '<li><b>' + f[0] + '</b><span>' + f[1] + '</span></li>'; }).join('') + '</ol>' +
        '<h4>勝利條件</h4><ul class="en-ul"><li><b class="dawn">晨曦</b>：點亮三盞星燈，而且終幕裁決者沒有指認出星之預言者。</li><li><b class="night">永夜</b>：三盞星燈熄滅、同一座星燈連續否決五次，或在最後裁決中指認出預言者。</li></ul>' +
        '<h4>人數配置</h4><table class="en-tbl"><thead><tr><th>人數</th><th>晨曦</th><th>永夜</th><th>五座星燈的遠征人數</th></tr></thead><tbody>' +
        [5, 6, 7, 8, 9, 10].map(function (n) { return '<tr><td>' + n + '</td><td>' + E.SPLIT[n][0] + '</td><td>' + E.SPLIT[n][1] + '</td><td>' + E.SIZES[n].map(function (z, q) { return z + (q === 3 && n >= 7 ? '＊' : ''); }).join('・') + '</td></tr>'; }).join('') +
        '</tbody></table><p class="en-note">＊7 人以上，第四座星燈需要兩張失敗牌才會熄滅。卡牌共 95 張：晨曦身份 8、永夜身份 6、贊成 10、反對 10、成功 10、失敗 10、事件 24、星燈任務 5、圓桌契約 12。</p>';
    } else if (tab === 'roles') {
      body = '<div class="en-codex">' + E.ROLE_IDS.map(function (r) { var Ro = E.ROLES[r]; return '<article class="en-cx ' + Ro.side + '"><div class="en-cxart">' + (A ? A.identity(r, SET.theme) : '') + '</div><div><small>' + Ro.code + '・' + (Ro.side === 'dawn' ? '晨曦' : '永夜') + '・' + esc(Ro.tag) + '</small><b>' + esc(Ro.zh) + '</b><em>' + esc(Ro.en) + '</em><p>' + esc(Ro.brief) + '</p></div></article>'; }).join('') + '</div>';
    } else if (tab === 'events') {
      body = '<p class="en-note">「經典圓桌」不使用事件卡；「永夜失序」每座星燈抽一張；「星燈遠征」每一章有固定的王國事件。</p><div class="en-evlist">' + E.EVENTS.map(function (e) { return '<button type="button" class="en-ev" data-a="evcard" data-v="' + e.code + '"><em>' + e.code + '</em><b>' + esc(e.name) + '</b><span>' + esc(e.text) + '</span></button>'; }).join('') + '</div>';
    } else {
      body = '<div class="en-quests">' + E.QUESTS.map(function (q, i) { return '<article class="en-qx"><div class="en-qlamp">' + (A ? A.lamp('lit', i, SET.theme) : '') + '</div><div><small>第 ' + (i + 1) + ' 座星燈・' + esc(q.en) + '</small><b>' + esc(q.name) + '</b><p>' + esc(q.text) + '</p></div></article>'; }).join('') + '</div>';
    }
    var tabs = [['flow', '玩法'], ['roles', '身份'], ['events', '事件'], ['quests', '星燈']].map(function (t) { return '<button type="button" role="tab" data-a="rtab" data-v="' + t[0] + '" aria-selected="' + (tab === t[0]) + '">' + t[1] + '</button>'; }).join('');
    return '<div class="en-doc">' + topbar('規則與圖鑑', 'CODEX') + '<nav class="en-dtabs" role="tablist">' + tabs + '</nav><div class="en-scroll"><article class="en-docbody">' + body + '</article></div></div>';
  }

  // ───────── 戰績與成就 ─────────
  function recordsHtml() {
    var rate = function (w, g) { return g ? Math.round(w * 100 / g) + '%' : '—'; };
    var dawnG = 0, nightG = 0; Object.keys(ST.byRole).forEach(function (r) { var x = ST.byRole[r]; if (!E.ROLES[r]) return; if (E.ROLES[r].side === 'dawn') dawnG += x[0]; else nightG += x[0]; });
    var stats = '<div class="en-stats"><div><b>' + ST.games + '</b><small>場數</small></div><div><b>' + rate(ST.wins, ST.games) + '</b><small>勝率</small></div><div><b>' + rate(ST.dawnWins, dawnG) + '</b><small>晨曦勝率</small></div><div><b>' + rate(ST.nightWins, nightG) + '</b><small>永夜勝率</small></div></div>';
    var roles = '<div class="en-rstats">' + E.ROLE_IDS.map(function (r) { var x = ST.byRole[r] || [0, 0]; return '<div class="' + E.ROLES[r].side + '"><b>' + esc(E.ROLES[r].zh) + '</b><small>' + x[0] + ' 場・' + rate(x[1], x[0]) + '</small></div>'; }).join('') + '</div>';
    var ach = '<div class="en-achs">' + ACH.map(function (a) {
      var got = !!ST.ach[a.id], v = a.val ? Math.min(a.goal, a.val()) : got ? 1 : 0;
      return '<div class="en-ach' + (got ? ' got' : '') + '"><i>' + ic(a.icon) + '</i><span><b>' + a.name + '</b><small>' + a.note + '</small>' + (a.goal > 1 ? '<em class="en-bar"><i style="width:' + Math.round(v * 100 / a.goal) + '%"></i></em><small class="en-num">' + v + '／' + a.goal + '</small>' : '') + '</span>' + (got ? '<time>' + fmtDate(ST.ach[a.id]) + '</time>' : '') + '</div>';
    }).join('') + '</div>';
    var hist = HIST.length ? '<div class="en-hist">' + HIST.slice(0, 40).map(function (h) {
      return '<div class="en-hrow ' + (h.win ? 'win' : 'lose') + '"><b>' + (h.win ? '勝' : '敗') + '</b><span><em>' + esc(E.MODES[h.mode] ? E.MODES[h.mode].zh : h.mode) + '・' + h.n + ' 人・' + esc(h.role ? E.ROLES[h.role].zh : '觀戰') + '</em><small>' + fmtDate(h.t) + '・' + fmtDur(h.dur || 0) + '・星燈 ' + (h.lit || 0) + '／5' + (h.rating ? '・評級 ' + h.rating : '') + '</small></span></div>';
    }).join('') + '</div>' : '<p class="en-empty">還沒有對局紀錄。</p>';
    return '<div class="en-doc">' + topbar('戰績與成就', 'RECORDS') + '<div class="en-scroll"><article class="en-docbody">' + stats + '<h4>各身份</h4>' + roles + '<h4>成就</h4>' + ach + '<h4>最近對局</h4>' + hist + '</article></div></div>';
  }

  // ───────── 排位 ─────────
  function rankHtml() {
    var t = tierOf(RANK.pts), nx = nextTier(RANK.pts), lo = t[0], hi = nx ? nx[0] : lo + 200;
    var pct = nx ? Math.round((RANK.pts - lo) * 100 / (hi - lo)) : 100;
    var log = RANK.log.length ? '<div class="en-hist">' + RANK.log.slice(0, 30).map(function (x) { return '<div class="en-hrow ' + (x.d >= 0 ? 'win' : 'lose') + '"><b>' + (x.d >= 0 ? '+' : '') + x.d + '</b><span><em>' + (x.win ? '勝利' : '落敗') + '・' + esc(x.role ? E.ROLES[x.role].zh : '') + '・評級 ' + esc(x.rating || '—') + '</em><small>' + fmtDate(x.t) + '・' + x.pts + ' 分</small></span></div>'; }).join('') + '</div>' : '<p class="en-empty">還沒有排位紀錄。</p>';
    return '<div class="en-doc">' + topbar('排位模式', 'RANKED') + '<div class="en-scroll"><article class="en-docbody"><div class="en-rank"><i>' + ic(t[2]) + '</i><b>' + t[1] + '</b><strong>' + RANK.pts + '</strong><small>最高 ' + RANK.peak + ' 分・' + RANK.games + ' 場・勝率 ' + (RANK.games ? Math.round(RANK.wins * 100 / RANK.games) : 0) + '%</small>' +
      '<em class="en-bar"><i style="width:' + pct + '%"></i></em><small>' + (nx ? '距離「' + nx[1] + '」還差 ' + (nx[0] - RANK.pts) + ' 分' : '已經是最高段位') + '</small></div>' +
      '<ul class="en-ul"><li>經典圓桌・7 人，AI 為 Lv4 專家與 Lv5 大師，身份隨機。</li><li>勝利 +20、落敗 −12；推理評級 S +10、A +6、B +3、D −3。</li><li>分數只存在這台裝置，不會上傳。</li></ul>' +
      '<div class="en-cta"><button type="button" class="en-btn gold big" data-a="ranked">' + ic('sword') + '開始排位</button></div><h4>排位紀錄</h4>' + log + '</article></div></div>';
  }

  // ───────── 主題 ─────────
  function shopHtml() {
    var A = ART(), list = A ? A.THEMES : [];
    var cards = list.map(function (t) {
      var on = SET.theme === t.id, v = t.vars;
      return '<article class="en-theme' + (on ? ' on' : '') + '" style="--tb:' + v['--en-bg'] + ';--tp:' + v['--en-panel'] + ';--tg:' + v['--en-gold'] + ';--tt:' + v['--en-text'] + ';--tn:' + v['--en-night'] + ';--td:' + v['--en-dawn'] + '">' +
        '<div class="en-tprev"><div class="en-tback">' + A.back('identity', t.id) + '</div><div class="en-tlamp">' + A.lamp('lit', 0, t.id) + '</div><i class="sw"></i></div>' +
        '<div class="en-tinfo"><small>' + esc(t.tag) + '・' + esc(t.en) + '</small><b>' + esc(t.name) + '</b><em>' + esc(PRICE[t.id] || t.price || '') + '</em></div>' +
        '<button type="button" class="en-btn' + (on ? '' : ' gold') + '" data-a="theme" data-v="' + esc(t.id) + '"' + (on ? ' disabled' : '') + '>' + (on ? '使用中' : t.id === 'night' ? '套用' : '免費試用') + '</button></article>';
    }).join('');
    return '<div class="en-doc">' + topbar('主題', 'THEMES') + '<div class="en-scroll"><article class="en-docbody"><p class="en-note">主題只改變美術、音效及動畫，不提供額外情報或競技優勢；同一種卡牌的背面在任何主題下都一模一樣。商店還沒開放購買，現在所有主題都可以免費試用。</p><div class="en-themes">' + cards + '</div></article></div></div>';
  }

  // ───────── 設定 ─────────
  function settingsSheet() {
    var row = function (k, label, opts) { return '<div class="en-setrow"><b>' + label + '</b><div class="en-chips">' + opts.map(function (o) { return '<button type="button" class="en-chip" data-a="set" data-k="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (String(SET[k]) === String(o[0])) + '">' + o[1] + '</button>'; }).join('') + '</div></div>'; };
    var vol = function (k, label) { return '<label class="en-setrow"><b>' + label + '</b><input type="range" min="0" max="1" step="0.05" value="' + (+SET[k]) + '" data-set="' + k + '"></label>'; };
    openSheet('<h3>設定</h3>' +
      row('anim', '動畫', [['full', '完整'], ['short', '精簡'], ['off', '跳過動畫']]) + row('pace', '動畫速度', [[1, '1×'], [1.5, '1.5×'], [2, '2×']]) +
      row('noFlash', '關閉閃爍', [[false, '不用'], [true, '關閉閃光']]) +
      row('sfx', '音效', [[true, '開'], [false, '關']]) + vol('vol', '音效音量') + row('amb', '背景氛圍', [[true, '開'], [false, '關']]) + vol('ambVol', '氛圍音量') +
      row('voice', 'AI 語音', [[true, '開'], [false, '關']]) + row('ai', 'AI 發言', [['auto', '語言模型（有設定時）'], ['quick', '台詞庫（最快）']]) +
      row('takeover', '時間到時', [[true, 'AI 暫時託管'], [false, '自動略過']]) + row('haptics', '震動', [[true, '開'], [false, '關']]) +
      '<p class="en-note">' + (DATA.llm ? '已接上語言模型：AI 會用自己的話發言（每次一句，逾時改用台詞庫）。' : '目前沒有可用的語言模型：AI 用台詞庫發言，推理不受影響。') + '</p>' +
      '<div class="en-sheetact"><button type="button" class="en-btn" data-a="__close">完成</button></div>', null, { cls: 'set' });
  }

  // ───────── 底部面板（sheet） ─────────
  var sheetCb = null, sheetLock = false;
  function openSheet(html, cb, o) {
    o = o || {};
    sheetLock = !!o.lock;
    sheetWrap.innerHTML = '<div class="en-scrim"' + (o.lock ? '' : ' data-a="__close"') + '></div><div class="en-sheet' + (o.cls ? ' ' + o.cls : '') + '" role="dialog" aria-modal="true">' + html + '</div>';
    sheetWrap.hidden = false; sheetCb = cb;
    var sheet = sheetWrap.querySelector('.en-sheet');
    requestAnimationFrame(function () { if (sheet.isConnected && !sheetWrap.hidden && !sheet.inert) sheetWrap.classList.add('on'); });
    return sheet;
  }
  function closeSheet() {
    if (sheetWrap.hidden) return;
    var sheet = sheetWrap.querySelector('.en-sheet');
    if (sheet) sheet.inert = true;
    viewEl.inert = false;
    sheetWrap.classList.remove('on'); sheetCb = null; sheetLock = false;
    setTimeout(function () { if (sheet && sheet.isConnected && !sheetWrap.classList.contains('on')) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; } }, 260);
  }
  sheetWrap.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    var a = b.getAttribute('data-a');
    if (a === '__close') { var cb0 = sheetCb; closeSheet(); if (cb0) cb0('__close'); return; }
    if (a === 'set') {
      var k = b.getAttribute('data-k'), v = b.getAttribute('data-v');
      SET[k] = v === 'true' ? true : v === 'false' ? false : /^[\d.]+$/.test(v) ? +v : v; saveSet(); sfx('toggle');
      $$('.en-chip[data-k="' + k + '"]', sheetWrap).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      if (k === 'amb' || k === 'sfx') amb(!!(S.run && !S.run.ended));
      if (k === 'voice' && !SET.voice) stopSay();
      return;
    }
    if (sheetCb) { sfx('tap'); sheetCb(a, b); }
  });
  sheetWrap.addEventListener('input', function (e) {
    var t = e.target; if (!t || !t.getAttribute) return;
    var k = t.getAttribute('data-set'); if (k) { SET[k] = +t.value; saveSet(); }
    var nk = t.getAttribute('data-note'); if (nk && S.run) { S.run.notes.text = t.value.slice(0, 400); }
  });

  // ═════════════════════════ 對局 ═════════════════════════
  function startRun(room, resume) {
    endRun();
    var spectate = !!room.spectate, seats, s, human;
    if (resume) {
      seats = resume.seats; s = resume.s; human = resume.human;
      seats.forEach(function (p, i) { if (i !== human) p.prof = AI.profile(p.persona || 'steady', p.lv || 3, hash(p.id + '|' + s.seed)); });
    } else {
      seats = seatsFor(room, spectate);
      // 你不一定坐在第一個位子：隨機入座，發言順序比較自然
      if (!spectate) { var k = Math.floor(Math.random() * seats.length); var me = seats.shift(); seats.splice(k, 0, me); }
      human = spectate ? -1 : seats.map(function (p) { return p.kind; }).indexOf('me');
      var seed = (Math.random() * 4294967296) >>> 0, fixed = {};
      if (!spectate && room.myRole && room.myRole !== 'random') fixed[human] = room.myRole;
      s = E.create({ n: seats.length, mode: room.mode, rules: rulesOf(room), seed: seed, fixed: fixed });
      seats.forEach(function (p, i) { if (i !== human) p.prof = AI.profile(p.persona || 'steady', p.lv || 3, hash(p.id + '|' + seed)); });
    }
    var run = { room: room, seats: seats, spectate: spectate, human: human, s: s, timers: [], queue: [], playing: false, t0: Date.now() - (resume ? resume.elapsed || 0 : 0), speed: 1, paused: false, ended: false,
      notes: resume && resume.notes ? resume.notes : { sus: {}, tag: {}, text: '' }, lines: resume && resume.lines ? resume.lines.slice(-200) : [], sums: resume && resume.sums ? resume.sums : {}, turns: resume && resume.turns ? resume.turns : [],
      sel: [], key: '', restore: resume && resume.turn, epoch: 0, auto: false, tab: 'log', heraldTried: {}, hinted: false, freeSkip: false, thinking: -1, booted: !!resume, dealt: !!resume, ranked: !!room.ranked,
      lights: {}, bub: {}, vshow: null, mshow: null, draft: '', checking: false, crownAt: resume ? s.leader : null, susp: null, suspOf: 0 };
    run.meProf = AI.profile('steady', 4, hash('me|' + s.seed));
    S.run = run; S.screen = 'table'; root.setAttribute('data-screen', 'table');
    closeSheet();
    tableShell(); layout(); renderAll(); renderPanel();
    amb(true);
    if (!resume) { ST.modes[room.mode] = (ST.modes[room.mode] || 0) + 1; saveSt(); saveLive(); intro(); }
    else { toast('接著上一局繼續'); schedule(); }
    if (!visible) pause(true);
  }
  /** drop：放棄這一局（不留存檔） */
  function endRun(drop) {
    var r = S.run; if (!r) return;
    clearTimeout(svT);
    if (drop || r.s.phase === 'over') { if (!r.spectate && !r.ranked) ls('warmth.eternal.live', null); }
    else saveLive();
    r.ended = true; clearAll(r); stopSay(); amb(false); stopTimer();
    if (r.ro) try { r.ro.disconnect(); } catch (e) { /* 略過 */ }
    var F = FX(); try { if (F && F.cancel) F.cancel(); } catch (e) { /* 略過 */ }
    closeOverlay();
    S.run = null;
  }
  var svT = 0;
  function saveSoon() { clearTimeout(svT); svT = setTimeout(saveLive, 900); }
  // 局面和操作進度分開保存。未確認的牌不寫進引擎，私密獨白也不能帶進下一輪發言。
  function turnState(r) {
    var key = phaseKey(r.s);
    if (r.restore && r.restore.key === key) return r.restore;
    if (r.auto) {
      if (!r.manualTurn || r.manualTurn.key !== key) return null;
      var used = Math.max(0, (r.pausedAt || Date.now()) - r.t0 - r.autoSince);
      return Object.assign({}, r.manualTurn, { left: r.manualTurn.left ? Math.max(1, r.manualTurn.left - used) : 0 });
    }
    if (r.key !== key || r.spectate) return null;
    return { key: key, sel: r.sel.slice(), checking: r.checking, priorTeam: r.priorTeam, ballot: r.ballot, draft: r.draft,
      hinted: r.hinted, skipped: r.skipKey === key, left: r.turnEnd ? Math.max(1, r.turnEnd - Date.now()) : 0 };
  }
  function saveLive() {
    var r = S.run; if (!r || r.ended || r.spectate || r.s.phase === 'over' || r.ranked) return;
    var s = Object.assign({}, r.s, { log: [], boot: null });
    ls('warmth.eternal.live', { s: s, human: r.human, seats: r.seats.map(function (p) { var o = Object.assign({}, p); delete o.prof; delete o._x; delete o._y; delete o._k; delete o._a; delete o._d; return o; }), room: r.room, notes: r.notes,
      elapsed: (r.pausedAt || Date.now()) - r.t0, turn: turnState(r), lines: r.lines.slice(-200), sums: r.sums, turns: r.turns, at: Date.now() });
  }
  function clearAll(r) { r.timers.forEach(clearTimeout); r.timers = []; clearInterval(r.tick); r.tick = 0; }
  function pace() { var r = S.run; return (r ? r.speed || 1 : 1) * (+SET.pace || 1); }
  function later(fn, ms) {
    var r = S.run; if (!r) return 0;
    var t = setTimeout(function () { var i = r.timers.indexOf(t); if (i >= 0) r.timers.splice(i, 1); if (S.run === r && !r.ended && !r.paused) fn(); }, Math.max(0, ms / pace()));
    r.timers.push(t); return t;
  }
  function wait(ms) { return new Promise(function (res) { var r = S.run; if (!r) return res(); var t = setTimeout(function () { var i = r.timers.indexOf(t); if (i >= 0) r.timers.splice(i, 1); res(); }, Math.max(0, ms / pace())); r.timers.push(t); }); }
  function nameOf(i) { var r = S.run; if (!r || i == null || i < 0 || !r.seats[i]) return ''; return i === r.human ? '你' : r.seats[i].name; }
  function tagOf(i) { return (i + 1) + '號'; }
  function who(i) { return tagOf(i) + ' ' + nameOf(i); }
  function names() { var r = S.run; return r.seats.map(function (p, i) { return i === r.human ? '你' : p.name; }); }
  function teamStr(t) { return (t || []).map(who).join('、'); }
  function isBot(i) { var r = S.run; return i !== r.human || r.auto; }
  function profOf(i) { var r = S.run; return i === r.human ? r.meProf : r.seats[i].prof; }
  function vOf(i) { var v = E.view(S.run.s, i); v.questName = E.QUESTS[Math.min(4, v.q)].name; return v; }
  function myView() { var r = S.run; return E.view(r.s, r.human); }
  function phaseKey(s) { return [s.phase, s.q, s.attempt, s.pick ? s.pick.by + ':' + s.pick.fixed.length : '', s.pass ? s.pass.ctx + ':' + s.pass.idx : '', s.round && s.round.torn ? 't' : ''].join('|'); }
  function alive(r, key) { return S.run === r && !r.ended && !r.paused && r.key === key; }

  // 畫面用的局面：規則引擎一次可能往前跑好幾步（最後一票投下就直接開票、否決、王冠交出），
  // 畫面跟著事件動畫一步步更新這份副本，佇列播完再和引擎對齊——開票動畫還沒播完，不會先看到結果。
  function dv() { var r = S.run; if (!r) return null; if (!r.dv) r.dv = E.view(r.s, r.human); return r.dv; }
  function resync() {
    var r = S.run; if (!r) return;
    r.dv = E.view(r.s, r.human);
    if (r.tab === 'book') refreshRecords(r.dv);
  }
  function reduce(v, e) {
    var i;
    switch (e.t) {
      case 'rejected': v.rejN = e.attempt; break;
      case 'quest':
        v.q = e.q; v.attempt = 1; v.rejN = 0; v.team = []; v.torn = null; v.event = null; v.need = e.need; v.needFails = e.fails; v.leader = e.leader; v.co = -1;
        v.phase = 'quest-start'; v.pick = v.pass = v.vote = v.play = v.free = v.mark = v.note = null;
        if (v.lamps[e.q] === 'idle') v.lamps[e.q] = 'current';
        break;
      case 'event': v.event = { code: e.code, name: e.name, text: e.text, duel: e.duel || null, oracle: e.oracle || null }; break;
      case 'crown': v.leader = e.seat; break;
      case 'pick': v.phase = e.by === e.leader ? 'pick' : 'pick2'; v.attempt = e.attempt; v.rejN = e.attempt - 1; v.co = e.co; v.leader = e.leader; v.pick = { by: e.by, count: e.count, fixed: (e.fixed || []).slice(), need: e.need }; v.team = (e.fixed || []).slice(); v.pass = v.vote = v.free = null; v.actor = e.by; break;
      case 'half': v.team = e.fixed.slice(); break;
      case 'team': v.team = e.team.slice(); v.pick = null; break;
      case 'torn': v.torn = e.team.slice(); v.team = []; break;
      case 'phase':
        v.phase = e.phase; v.actor = -1;
        if (e.phase === 'speak') v.pass = { ctx: e.ctx, order: e.order.slice(), idx: 0, actor: e.order[0], limit: e.limit, bonus: e.bonus, maxLen: e.maxLen };
        if (e.phase === 'free') { v.free = { quota: e.quota, debate: e.debate, left: {} }; for (i = 0; i < v.n; i++) v.free.left[i] = e.quota; }
        if (e.phase === 'vote') { v.vote = { done: [], anon: e.anon, team: e.team.slice() }; v.team = e.team.slice(); v.free = null; v.pass = null; }
        if (e.phase === 'quest') { v.play = { team: e.team.slice(), done: [] }; v.pass = null; }
        if (e.phase === 'mark') v.mark = { kind: e.kind, done: [] };
        if (e.phase === 'note') v.note = { done: [] };
        if (e.phase === 'judge') v.judge = e.judge;
        break;
      case 'turn': if (v.pass) { v.pass.idx = e.idx; v.pass.actor = e.seat; v.pass.ctx = e.ctx; } v.actor = e.seat; v.phase = 'speak'; break;
      case 'say':
        if (e.text) v.speeches.push({ seat: e.seat, text: e.text, q: v.q, a: v.attempt, ctx: e.ctx, tags: e.tags || null });
        if (e.ctx === 'free' && v.free && v.free.left) v.free.left[e.seat] = Math.max(0, (v.free.left[e.seat] || 1) - 1);
        break;
      case 'freeEnd': v.free = null; break;
      case 'voted': if (v.vote && v.vote.done.indexOf(e.seat) < 0) v.vote.done.push(e.seat); break;
      case 'tally': v.history.push({ q: v.q, a: e.attempt, leader: v.leader, co: v.co, team: e.team.slice(), approve: e.approve, reject: e.reject, approved: e.approved, anon: e.anon, votes: e.votes ? Object.assign({}, e.votes) : null }); v.vote = null; break;
      case 'played': if (v.play && v.play.done.indexOf(e.seat) < 0) v.play.done.push(e.seat); break;
      case 'result':
        v.results.push({ q: e.q, team: e.team.slice(), fails: e.fails, ok: e.ok, need: e.need, cards: e.cards.slice() });
        v.lamps[e.q] = e.ok ? 'lit' : 'broken'; if (e.ok) v.lit++; else v.broken++; v.play = null; break;
      case 'unveil': e.list.forEach(function (u) { v.history.forEach(function (h) { if (h.q === e.q && h.a === u.attempt) { h.votes = u.votes; h.unveiled = true; } }); }); break;
      case 'marks': e.list.forEach(function (m) { v.marks.push({ q: v.q, kind: e.kind, seat: m.seat, target: m.target }); }); v.mark = null; break;
      case 'notesDone': v.note = null; break;
      case 'judge': v.judge = e.seat; v.phase = 'judge'; break;
      case 'verdict': v.verdict = { judge: e.judge, target: e.target, ok: e.ok, prophet: e.prophet }; break;
      case 'over': return E.view(S.run.s, S.run.human);
    }
    return v;
  }
  function god() { var r = S.run; return r && r.spectate && SET.god; }

  // ───────── 開場：城堡大門、燭台、發牌、身份 ─────────
  function intro() {
    var r = S.run; r.cardOpen = true; renderAll();
    sfx('door');
    // 城門 → 燭台依序點亮（鈴聲）→ 身份牌旋轉落在每個人面前（卡牌摩擦）→ 你自己的牌帶著金光落下 → 翻開身份
    fx('door', { host: root }).then(function () {
      if (S.run !== r) return null;
      var order = seatOrder(), pitches = [1, 1.122, 0.891, 1.335, 1];
      order.forEach(function (i, k) {
        later(function () { r.lights[i] = 1; var el = seatEl(i); if (el) el.classList.add('lit'); fx('seat', { at: avEl(i) }); sfx('bell', { pitch: pitches[k % 5], gain: 0.8 }); }, 170 * k);
      });
      return wait(170 * order.length + 450);
    }).then(function () {
      if (S.run !== r) return null;
      r.dealt = true; renderICards(true);
      var order = seatOrder();
      order.forEach(function (i, k) {
        if (i === r.human) return;
        later(function () { var el = $('.en-icard[data-i="' + i + '"]'); if (el) el.classList.add('on', 'drop'); if (k % 2) sfx('card-rub', { gain: 0.45, pitch: 0.9 + Math.random() * 0.25 }); }, 110 * k);
      });
      return wait(110 * order.length + 520);
    }).then(function () {
      if (S.run !== r || r.human < 0) return null;
      var el = $('.en-icard[data-i="' + r.human + '"]');
      sfx('card-rub');
      return fx('deal', { at: el }).then(function () { if (el) el.classList.add('on'); });
    }).then(function () {
      if (S.run !== r) return;
      seatOrder().forEach(function (i) { r.lights[i] = 1; });
      $$('.en-icard').forEach(function (el) { el.classList.add('on'); });
      renderSeats();
      if (r.human >= 0) showMyCard(false);
      else { r.cardOpen = false; boot(); }
    });
  }
  function boot() {
    var r = S.run; if (!r || r.booted) { schedule(); return; }
    r.booted = true;
    var sp = E.SPLIT[r.s.n];
    logLine({ k: 'sys', text: '圓桌開啟：' + E.MODES[r.s.mode].zh + '・' + r.s.n + ' 人，晨曦 ' + sp[0] + '、永夜 ' + sp[1] + '。' });
    handle(r.s.boot.filter(function (e) { return e.t !== 'start' && e.t !== 'deal'; }));
  }
  function intelLines(v) {
    var me = v.me, o = [], nm = function (i) { return who(i); };
    if (!me) return o;
    var night = me.intel.filter(function (x) { return x.as === 'night' && x.via !== 'herald'; }).map(function (x) { return x.seat; });
    var star = me.intel.filter(function (x) { return x.as === 'star'; }).map(function (x) { return x.seat; });
    if (me.role === 'prophet') o.push(night.length ? '你看見的永夜成員：' + night.map(nm).join('、') + (v.inGame.sovereign ? '（無影君主不在其中）' : '') : '你沒有看見任何永夜成員。');
    else if (me.role === 'keeper') o.push(star.length > 1 ? '可能的預言者：' + star.map(nm).join('、') + '。其中一位是偽星魔女。' : star.length ? '你看見的星光：' + nm(star[0]) + '。這一局沒有偽星魔女，祂就是星之預言者。' : '這一局沒有星之預言者。');
    else if (me.side === 'night' && me.role !== 'ghost') o.push(night.length ? '你的永夜同伴：' + night.map(nm).join('、') + '（只知道彼此是永夜，不知道對方是哪一張牌）。' : '這一局沒有其他認得出你的永夜同伴。');
    else if (me.role === 'ghost') o.push('你不認識其他永夜成員，他們也認不出你。');
    else if (me.role === 'knight') o.push('你只知道自己的身份；誰提名誰、誰投了什麼，就是你的線索。');
    if (me.role === 'herald') { var hd = me.intel.filter(function (x) { return x.via === 'herald'; })[0]; o.push(hd ? '你查驗過：' + nm(hd.seat) + ' 屬於' + (hd.as === 'night' ? '永夜' : '晨曦') + '。' : '一局一次，從第 ' + ((v.rules.heraldFrom || 0) + 1) + ' 座星燈開始，可以查看一位玩家的陣營。'); }
    if (me.role === 'judge') o.push('晨曦點亮三盞星燈後，你要指認誰是星之預言者；猜中，永夜逆轉獲勝。');
    if (me.role === 'prophet') o.push('別讓人看出你知道內情：晨曦點亮三盞星燈後，終幕裁決者會試著指認你。');
    return o;
  }
  function showMyCard(again) {
    var r = S.run, v = myView(), A = ART(); if (!v.me) return;
    var Ro = E.ROLES[v.me.role];
    // 只有開場那一次會擋住遊戲（cardOpen）；中途看一下自己的身份牌只是蓋一層，發言框、計時、AI 都照常
    if (!again) r.cardOpen = true;
    var host = openOverlay('<div class="en-mycard' + (again ? ' again' : '') + '"><p class="en-mk">' + (again ? '你的身份・只有你看得到' : '序幕・身份降臨') + '</p>' +
      '<button type="button" class="en-big" data-a="flipme" aria-label="翻開身份牌"><span class="en-big3"><span class="b">' + (A ? A.back('identity', SET.theme) : '') + '</span><span class="f">' + (A ? A.identity(v.me.role, SET.theme) : '') + '</span></span></button>' +
      '<div class="en-myinfo"><small class="' + Ro.side + '">' + Ro.code + '・' + (Ro.side === 'dawn' ? '晨曦陣營' : '永夜陣營') + '・' + esc(Ro.tag) + '</small><b>' + esc(Ro.zh) + '</b><p>' + esc(Ro.brief) + '</p>' +
      '<ul>' + intelLines(v).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' +
      '<button type="button" class="en-btn gold" data-a="gotit">' + ic('check') + (again ? '收起來' : '我記住了') + '</button><p class="en-tapnote">點卡片翻開</p></div>');
    if (again) { host.querySelector('.en-mycard').classList.add('flip'); return; }
    sfx('card-rub');
    later(function () { var c = $('.en-mycard'); if (c && !c.classList.contains('flip')) flipMine(); }, 2600);
    if (r.auto) later(function () { if (r.auto && r.cardOpen && !r.booted) closeMyCard(); }, 4200);
  }
  function flipMine() {
    var r = S.run, card = $('.en-mycard'); if (!card || card.classList.contains('flip')) return;
    var v = myView();
    card.classList.add('flip'); sfx('deep'); buzz(20);
    later(function () { var b = $('.en-big'); fx('identity', { faction: v.me.side, at: b, host: root }); }, 300);
  }
  function closeMyCard() {
    var r = S.run; closeOverlay(); if (!r || !r.cardOpen) return;   // 中途看身份牌：收起來就好，不要重排這一回合（以前會把發言的計時重新開始）
    r.cardOpen = false;
    if (!r.booted) later(boot, 250); else { r.key = ''; schedule(); renderAll(); }
  }
  function openOverlay(html) {
    var o = $('.en-over'); if (!o) return null;
    o.innerHTML = html; o.hidden = false; requestAnimationFrame(function () { o.classList.add('on'); });
    return o;
  }
  function closeOverlay() { var o = $('.en-over'); if (!o) return; o.classList.remove('on'); setTimeout(function () { if (!o.classList.contains('on')) { o.hidden = true; o.innerHTML = ''; } }, 280); }

  // ───────── 事件佇列 ─────────
  function handle(events) {
    var r = S.run; if (!r || !events || !events.length) return;
    events.forEach(function (e) { r.queue.push(god() ? E.redact(e, 'god') : E.redact(e, r.human)); });
    if (!r.playing) playQueue();
  }
  function playQueue() {
    var r = S.run; if (!r) return;
    r.playing = true; renderAct();
    var gen = r.qgen = (r.qgen || 0) + 1;   // 暫停後重新開始時，舊的那條鏈自己停下來
    var step = function () {
      if (S.run !== r || r.ended || r.qgen !== gen || r.paused) return;
      if (!r.queue.length) { r.playing = false; resync(); renderAll(); schedule(); return; }
      var e = r.queue.shift(), p;
      if (!e._re) r.dv = reduce(dv(), e);   // 重播被打斷的動畫：狀態已經更新過，不再算一次
      r.curE = e;
      try { p = animate(e); } catch (er) { p = null; if (window.console) console.error(er); }
      Promise.resolve(p).catch(function () { /* 略過 */ }).then(function () { if (r.curE === e && r.qgen === gen) r.curE = null; step(); });
    };
    step();
  }
  function act(seat, a) {
    var r = S.run; if (!r) return { ok: false };
    var s = r.s, ph0 = s.phase;
    // 這座星燈要揭曉了：先記下每位 AI 此刻的推理（賽後復盤用；結束後的局面會公開全部身份，所以要在出發前記）
    if (ph0 === 'quest' && ((a.t === 'quest' && E.pending(s).length === 1) || (seat === -1 && a.t === 'timeout'))) snapSums();
    var res = E.apply(s, seat, a);
    if (res.ok) {
      if (seat === r.human || s.phase !== ph0) r.manualTurn = null;
      if (s.phase !== ph0 && (s.phase === 'quest' || s.phase === 'judge')) snapSusp();
      handle(res.events); saveSoon();
    }
    return res;
  }
  function useLLM() { return SET.ai !== 'quick' && DATA.llm; }
  function llmCall(q) {
    return Promise.race([
      W.api('/api/ai/design', { body: { system: q.system, prompt: q.prompt, maxTokens: q.maxTokens || 140, fast: true, timeoutMs: 9000 } }).then(function (x) { return x && typeof x.text === 'string' ? x.text : ''; }),
      new Promise(function (res) { setTimeout(function () { res(''); }, 9500); })
    ]).catch(function () { return ''; });
  }

  // ───────── 排程：輪到誰、AI 什麼時候動 ─────────
  function schedule() {
    var r = S.run; if (!r || r.ended || r.paused || r.playing || r.cardOpen) return;
    var s = r.s;
    if (s.phase === 'over') { if (!r.finKey) { r.finKey = 1; later(finish, 300); } return; }
    var key = phaseKey(s);
    if (r.key === key) return;
    var turn = r.restore && r.restore.key === key && !r.auto ? r.restore : null;
    r.restore = null; r.key = key; stopTimer(); r.thinking = -1;
    r.checking = !!(turn && turn.checking && E.legal(s, r.human).indexOf('check') >= 0);
    r.priorTeam = r.checking && s.pick && Array.isArray(turn.priorTeam) ? turn.priorTeam.filter(function (i) {
      return Number.isInteger(i) && i >= 0 && i < s.n && s.pick.fixed.indexOf(i) < 0;
    }).slice(0, s.pick.count) : [];
    r.hinted = !!(turn && turn.hinted); r.skipKey = turn && turn.skipped ? key : '';
    r.composing = false; r.draft = turn && typeof turn.draft === 'string' ? turn.draft : '';
    r.ballot = turn && typeof turn.ballot === 'boolean' ? turn.ballot : null;
    r.sel = [];
    if (turn && Array.isArray(turn.sel)) {
      var options = candidates(actMode(), dv());
      r.sel = turn.sel.filter(function (i, k, a) { return options.indexOf(i) >= 0 && a.indexOf(i) === k; }).slice(0, !r.checking && s.pick ? s.pick.count : 1);
    }
    r.restoreLeft = turn && turn.left;
    heraldBots();
    var ph = s.phase;
    if (ph === 'pick' || ph === 'pick2') {
      var a = s.pick.by;
      if (isBot(a)) botPick(a);
      else { sfx('cue'); buzz(15); startTimer(Math.max(45, +r.room.speak || 0), humanTimeout); }
    } else if (ph === 'speak') {
      var b = E.actor(s);
      if (isBot(b)) botSpeak(b);
      else { sfx('cue'); buzz(15); var sec = speakSec(); if (sec) startTimer(sec, humanTimeout); focusInput(); }
    } else if (ph === 'free') startFree();
    else if (ph === 'vote') startVote();
    else if (ph === 'quest') startQuestPhase();
    else if (ph === 'mark') startMarkPhase();
    else if (ph === 'note') startNotePhase();
    else if (ph === 'judge') startJudgePhase();
    r.restoreLeft = 0;
    renderAll();
  }
  function speakSec() {
    var r = S.run, P = r.s.pass; if (!P) return 0;
    if (P.limit) return P.limit;
    if (P.ctx === 'echo') return 25;
    var base = +r.room.speak || 0; if (!base) return 0;
    return base + (P.bonus || 0);
  }
  function focusInput() { if (window.innerWidth >= 700) setTimeout(function () { var i = $('.en-act .en-in'); if (i) try { i.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 80); }
  function pendingOf(i) { var r = S.run; return E.pending(r.s).indexOf(i) >= 0; }
  // 時間到、但輸入框裡已經打了字：直接替你送出（以前會整段丟掉，再跳到下一個階段）
  function flushDraft() {
    var r = S.run; if (!r || r.human < 0 || r.auto) return false;
    var text = String(r.draft || inputVal() || '').trim(); if (!text) return false;
    var s = r.s, L = E.legal(s, r.human), say = s.phase === 'speak' && L.indexOf('say') >= 0, talk = s.phase === 'free' && L.indexOf('talk') >= 0;
    if (!say && !talk) return false;
    var max = say && s.pass && s.pass.maxLen ? s.pass.maxLen : 80; text = text.slice(0, max);
    var res = act(r.human, say ? { t: 'say', text: text, tags: AI.mentions(text, names(), s.n) } : { t: 'talk', text: text, tags: AI.mentions(text, names(), s.n) });
    if (!res.ok) return false;
    r.draft = ''; var inp = $('.en-act .en-in'); if (inp) { inp.value = ''; inp.blur(); }
    toast('時間到，已經替你送出打好的內容');
    return true;
  }
  function humanTimeout() {
    var r = S.run; if (!r || r.human < 0) return;
    var s = r.s, ph = s.phase, me = r.human;
    if (ph === 'free') { flushDraft(); act(-1, { t: 'endTalk' }); return; }
    if (ph === 'speak' && E.actor(s) === me && flushDraft()) { stopTimer(); return; }
    if (SET.takeover) {
      var v = vOf(me), L = E.legal(s, me), a = null, P = r.meProf, rnd = Math.random;
      if ((ph === 'pick' || ph === 'pick2') && L.indexOf('pick') >= 0) a = { t: 'pick', team: AI.pick(v, P, rnd, names()) };
      else if (ph === 'vote' && L.indexOf('vote') >= 0) a = { t: 'vote', approve: AI.vote(v, P, rnd, names()) };
      else if (ph === 'quest' && L.indexOf('quest') >= 0) a = { t: 'quest', success: v.me.side === 'dawn' ? true : AI.quest(v, P, rnd) };
      else if (ph === 'mark' && L.indexOf('mark') >= 0) a = { t: 'mark', target: AI.mark(v, P, rnd, names()) };
      else if (ph === 'note' && L.indexOf('note') >= 0) a = { t: 'note', text: '' };
      else if (ph === 'judge' && L.indexOf('guess') >= 0) a = { t: 'guess', target: AI.guess(v, P, rnd, names()) };
      if (a) { var res = act(me, a); if (res.ok) { stopTimer(); toast('時間到，AI 暫時替你決定了'); return; } }
    }
    stopTimer();
    if (E.pending(s).indexOf(me) >= 0 || E.actor(s) === me) act(-1, { t: 'timeout' });
  }
  // 切換託管時階段可能完全相同。用排程版本區分過期的 AI 決策，不打斷桌上的動畫。
  function botLater(fn, ms) {
    var r = S.run, epoch = r.epoch;
    return later(function () { if (r.epoch === epoch) fn(); }, ms);
  }
  function setAuto(on) {
    var r = S.run; if (!r || r.ended || r.spectate || r.paused || r.auto === on || r.s.phase === 'over') return;
    if (on) {
      r.manualTurn = turnState(r);
      r.autoSince = Date.now() - r.t0;
    } else {
      r.restore = turnState(r);
      r.manualTurn = null;
    }
    r.epoch++; r.auto = on; r.key = ''; r.talking = 0; r.thinking = -1;
    r.sel = []; r.checking = false; stopTimer();
    if (r.cardOpen && !r.booted && on && $('.en-mycard')) closeMyCard();
    else if (r.booted) schedule();
    renderAll();
  }
  function heraldBots() {
    var r = S.run, s = r.s, H = s.herald; if (!H || H.seat < 0 || H.used || !isBot(H.seat) || r.heraldTried[s.q]) return;
    if (E.legal(s, H.seat).indexOf('check') < 0) return;
    r.heraldTried[s.q] = 1;
    var c = AI.check(vOf(H.seat), profOf(H.seat), Math.random, names());
    if (c >= 0) botLater(function () { if (S.run === r && E.legal(r.s, H.seat).indexOf('check') >= 0) act(H.seat, { t: 'check', target: c }); }, 500 + Math.random() * 1200);
  }
  function botPick(i) {
    var r = S.run, key = r.key; r.thinking = i;
    botLater(function () {
      if (!alive(r, key)) return;
      r.thinking = -1;
      var v = vOf(i), P = profOf(i), a = AI.act(v, P, Math.random, names());
      if (a && a.t === 'check') { act(i, a); v = vOf(i); a = AI.act(v, P, Math.random, names()); }
      if (!a || (a.t !== 'pick' && a.t !== 'yield')) a = { t: 'pick', team: AI.pick(v, P, Math.random, names()) };
      var res = act(i, a);
      if (!res.ok) act(-1, { t: 'timeout' });
    }, 1100 + Math.random() * 1200);
  }
  function botText(i, it, cb) {
    var r = S.run, P = profOf(i), rnd = Math.random, fall = function () { return AI.line(it, P, rnd, names()); };
    if (useLLM() && it.keys[0] !== 'quiet' && i !== r.human) {
      var v = vOf(i);
      var epoch = r.epoch;
      llmCall(AI.prompt(v, P, it, names())).then(function (txt) {
        if (S.run === r && !r.paused && r.epoch === epoch) cb(AI.parse(txt, v) || fall());
      });
    } else cb(fall());
  }
  function botSpeak(i) {
    var r = S.run, key = r.key, P = profOf(i);
    r.thinking = i;
    var v = vOf(i), it = AI.speech(v, P, Math.random, null, names()), tags = AI.tags(it), t0 = Date.now(), minT = 650 + Math.random() * 900;
    botText(i, it, function (text) {
      botLater(function () {
        if (!alive(r, key)) return;
        r.thinking = -1;
        var res = text ? act(i, { t: 'say', text: text, tags: tags }) : { ok: false };
        if (!res.ok) res = act(i, { t: 'pass' });
        if (!res.ok) act(-1, { t: 'timeout' });
      }, Math.max(0, minT - (Date.now() - t0)));
    });
  }
  function startFree() {
    var r = S.run, s = r.s, key = r.key;
    var humanCan = r.human >= 0 && !r.auto && s.free.left[r.human] > 0;
    r.freeSkip = !humanCan || r.skipKey === key;   // 切走再回來：已經選「不補充了」就不再問
    if (!r.freeSkip) startTimer(Math.min(+r.room.speak || 60, 60), function () { if (S.run === r && r.s.phase === 'free') { flushDraft(); act(-1, { t: 'endTalk' }); } });
    var bots = []; for (var i = 0; i < s.n; i++) if (isBot(i) && s.free.left[i] > 0) bots.push(i);
    bots = shuffled(bots);
    var rounds = s.free.debate ? 2 : 1, t = 800;
    r.freeLeft = bots.length * rounds;
    for (var k = 0; k < rounds; k++) bots.forEach(function (j) { t += 600 + Math.random() * 1300; botLater(function () { botTalk(j, key, function () { r.freeLeft--; freeCheck(key); }); }, t); });
    if (!bots.length) botLater(function () { freeCheck(key); }, 500);
  }
  function botTalk(i, key, done) {
    var r = S.run; if (!r || r.s.phase !== 'free' || r.key !== key) { done(); return; }
    var v = vOf(i); if (!v.free || !(v.free.left[i] > 0)) { done(); return; }
    var it = AI.wantsTalk(v, profOf(i), Math.random, names()); if (!it) { done(); return; }
    r.talking = (r.talking || 0) + 1;
    botText(i, it, function (text) {
      r.talking--;
      if (S.run === r && r.s.phase === 'free' && r.key === key && text) act(i, { t: 'talk', text: text, tags: AI.tags(it) });
      done();
    });
  }
  function freeCheck(key) {
    var r = S.run; if (!r || r.s.phase !== 'free' || r.key !== key) return;
    if (r.freeLeft > 0 || r.talking > 0 || !r.freeSkip) return;
    botLater(function () { if (S.run === r && r.s.phase === 'free' && r.key === key && !r.talking) act(-1, { t: 'endTalk' }); }, 1400);
  }
  function startVote() {
    var r = S.run, s = r.s, key = r.key, pend = E.pending(s);
    pend.forEach(function (i) {
      if (!isBot(i)) return;
      botLater(function () { if (!alive(r, key) || E.pending(r.s).indexOf(i) < 0) return; act(i, { t: 'vote', approve: AI.vote(vOf(i), profOf(i), Math.random, names()) }); }, 700 + Math.random() * 2300);
    });
    if (r.human >= 0 && !r.auto && pend.indexOf(r.human) >= 0) { sfx('cue'); startTimer(40, humanTimeout); }
  }
  function startQuestPhase() {
    var r = S.run, s = r.s, key = r.key, pend = E.pending(s);
    pend.forEach(function (i) {
      if (!isBot(i)) return;
      botLater(function () { if (!alive(r, key) || E.pending(r.s).indexOf(i) < 0) return; act(i, { t: 'quest', success: AI.quest(vOf(i), profOf(i), Math.random) }); }, 900 + Math.random() * 1900);
    });
    if (r.human >= 0 && !r.auto && pend.indexOf(r.human) >= 0) { sfx('cue'); buzz(20); startTimer(30, humanTimeout); }
  }
  function startMarkPhase() {
    var r = S.run, s = r.s, key = r.key, pend = E.pending(s);
    pend.forEach(function (i) {
      if (!isBot(i)) return;
      botLater(function () { if (!alive(r, key) || E.pending(r.s).indexOf(i) < 0) return; act(i, { t: 'mark', target: AI.mark(vOf(i), profOf(i), Math.random, names()) }); }, 800 + Math.random() * 2200);
    });
    if (r.human >= 0 && !r.auto && pend.indexOf(r.human) >= 0) startTimer(35, humanTimeout);
  }
  function startNotePhase() {
    var r = S.run, s = r.s, key = r.key, pend = E.pending(s);
    pend.forEach(function (i) {
      if (!isBot(i)) return;
      botLater(function () { if (!alive(r, key) || E.pending(r.s).indexOf(i) < 0) return; act(i, { t: 'note', text: AI.note(vOf(i), profOf(i), Math.random, names()) }); }, 1000 + Math.random() * 2600);
    });
    if (r.human >= 0 && !r.auto && pend.indexOf(r.human) >= 0) startTimer(60, humanTimeout);
  }
  function startJudgePhase() {
    var r = S.run, s = r.s, key = r.key, J = s.judgeSeat;
    for (var i = 0; i < s.n; i++) {
      if (i === J || !isBot(i) || E.legal(s, i).indexOf('hint') < 0) continue;
      (function (h) { botLater(function () { if (!alive(r, key)) return; act(h, { t: 'hint', target: AI.hint(vOf(h), profOf(h), Math.random, names()) }); }, 900 + Math.random() * 1800); })(i);
    }
    var humanHint = r.human >= 0 && !r.auto && r.human !== J && E.legal(s, r.human).indexOf('hint') >= 0;
    if (isBot(J)) {
      var t0 = Date.now();
      var go = function () {
        if (!alive(r, key)) return;
        if (humanHint && !r.hinted && Date.now() - t0 < 15000) { botLater(go, 600); return; }
        var v = vOf(J), tg = AI.guess(v, profOf(J), Math.random, names());
        act(J, { t: 'guess', target: tg });
      };
      botLater(go, 4600);
    } else startTimer(60, humanTimeout);
    if (humanHint) sfx('cue');
  }

  // ───────── 計時 ─────────
  function startTimer(sec, onEnd) {
    var r = S.run; if (!r) return;
    var duration = r.restoreLeft > 0 ? Math.min(sec * 1000, r.restoreLeft) : sec * 1000;
    clearInterval(r.tick); r.turnEnd = Date.now() + duration; r.turnSec = sec; r.onEnd = onEnd;
    r.tick = setInterval(tickTimer, 250); tickTimer();
  }
  function stopTimer() { var r = S.run; if (!r) return; clearInterval(r.tick); r.tick = 0; r.turnEnd = 0; r.onEnd = null; var t = $('.en-timer'); if (t) t.hidden = true; }
  function tickTimer() {
    var r = S.run; if (!r || !r.turnEnd || r.paused) return;
    var left = Math.max(0, r.turnEnd - Date.now()), t = $('.en-timer');
    if (t) {
      t.hidden = false;
      var sec = Math.ceil(left / 1000); t.querySelector('b').textContent = sec;
      var timer = $('.en-picktime'); if (timer && timer.textContent !== sec + ' 秒') timer.textContent = sec + ' 秒';
      t.querySelector('circle.p').style.strokeDashoffset = String(97.4 * (1 - left / (r.turnSec * 1000)));
      t.classList.toggle('hot', sec <= 10);
      if (sec <= 5 && sec > 0 && sec !== r.lastTick) { r.lastTick = sec; sfx('tick', { gain: 0.5 }); }
    }
    if (left <= 0) { var f = r.onEnd; stopTimer(); if (f) f(); }
  }

  // ───────── 暫停 ─────────
  function pause(on) {
    var r = S.run; if (!r || r.ended) return;
    if (on) {
      if (r.paused) return;
      r.restore = turnState(r); r.paused = true; r.pausedAt = Date.now(); r.epoch++;
      clearAll(r); stopSay(); amb(false); saveLive();
      var F = FX(); try { if (F && F.cancel) F.cancel(); } catch (e) { /* 略過 */ }
    } else if (r.paused && !document.hidden) {
      r.t0 += Date.now() - r.pausedAt; r.pausedAt = 0; r.paused = false; amb(true);
      // 被打斷的動畫與 AI 動作重新排程；自己的時間接著剩下的算
      r.key = ''; r.thinking = -1; r.talking = 0;
      if (r.chapterOpen && r.chapterDone) r.chapterDone();
      if (r.cardOpen) {
        // 開場動畫被打斷：直接擺好牌、翻身份
        if (!$('.en-mycard')) {
          r.dealt = true; renderICards(); $$('.en-icard').forEach(function (el) { el.classList.add('on'); }); seatOrder().forEach(function (i) { r.lights[i] = 1; }); renderSeats();
          if (r.human >= 0) showMyCard(false); else { r.cardOpen = false; boot(); }
        }
        return;
      }
      if (!r.booted) { boot(); return; }
      // 開票／翻任務牌做到一半被切走：回來時整段重播（結果還沒寫進紀錄，桌上的牌也還沒收）
      var ce = r.curE; r.curE = null;
      if (ce && !ce._fin && (ce.t === 'tally' || ce.t === 'result')) { ce._re = 1; r.queue.unshift(ce); }
      if (r.playing || r.queue.length) { r.playing = false; playQueue(); } else schedule();
      if (r.s.phase === 'over' && !r.done) finish();
    }
  }
  var visible = !document.hidden;
  function setVisibility(on) {
    visible = on; pause(!on);
    if (!on && (!S.run || S.run.ended)) { var S2 = SFX(); try { if (S2) S2.stop(); } catch (e) { /* 略過 */ } }
  }
  if (W.onVisibility) W.onVisibility(setVisibility);
  else {
    document.addEventListener('visibilitychange', function () { setVisibility(!document.hidden); });
    window.addEventListener('wos:park', function () { setVisibility(false); });
    window.addEventListener('wos:unpark', function () { setVisibility(!document.hidden); });
  }
  window.addEventListener('pagehide', function () { saveLive(); var S2 = SFX(); try { if (S2) S2.stop(); } catch (e) { /* 略過 */ } });
  var rsT = 0;
  window.addEventListener('resize', function () { layoutMode(); clearTimeout(rsT); rsT = setTimeout(function () { if (S.run && S.screen === 'table') layout(); }, 120); });
  // ───────── 版面模式：只看「沒開鍵盤時」的大小（eternal.css 的 #en.lay-pw／lay-l／lay-ls／lay-xl／lay-xxl） ─────────
  // iPad 打字時，外殼把 App 的高度縮成鍵盤上方那一塊。以前照當下的寬高選版面：直放會突然變成橫放的兩欄、橫放會從三欄變兩欄，
  // 圓桌、玩家列表、紀錄全部換位置，看起來像整局重開；送出後鍵盤收起又換回來。
  // 現在輸入框有焦點、寬度沒變、只是變矮時，沿用原來的版面（圓桌只是跟著變小），轉向或真的換視窗大小才重選。
  var LAY = { w: 0, h: 0 }, LAY_CLS = ['lay-pw', 'lay-l', 'lay-ls', 'lay-xl', 'lay-xxl'];
  function editing() { var a = document.activeElement; return !!(a && a !== document.body && root.contains(a) && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && /^(text|search|)$/i.test(a.getAttribute('type') || '')))); }
  function layoutMode() {
    var w = window.innerWidth || root.clientWidth, h = window.innerHeight || root.clientHeight;
    if (!w || !h) return;
    if (LAY.w && editing() && Math.abs(w - LAY.w) < 2 && h < LAY.h) return;   // 鍵盤彈出：不換版面
    LAY.w = w; LAY.h = h;
    var land = w > h, on = {};
    on['lay-pw'] = w >= 700 && !land;
    on['lay-l'] = land && w >= 700;
    on['lay-ls'] = land && h <= 560;
    on['lay-xl'] = land && w >= 980 && h >= 600;
    on['lay-xxl'] = land && w >= 1300 && h >= 700;
    LAY_CLS.forEach(function (k) { if (root.classList.contains(k) !== on[k]) root.classList.toggle(k, on[k]); });
  }
  layoutMode();

  // ═════════════════════════ 牌桌畫面 ═════════════════════════
  var TABS = [['log', 'scroll', '紀錄'], ['book', 'quill', '推理手帳'], ['me', 'mask', '我的身份'], ['rule', 'book', '規則']];
  var CTX_ZH = { speak: '辯論・依序發言', echo: '星燈共鳴・追加一句', duel: '王城密會・公開辯論', reason: '無聲契約・說明理由', final: '最後曙光・最終陳述', free: '辯論・補充發言' };
  var PH_ZH = { start: '序幕・身份降臨', 'quest-start': '序幕', pick: '圓桌・隊長選任', pick2: '雙重王冠・副隊長選人', free: '辯論・補充發言', vote: '契約・全員投票', quest: '遠征・秘密任務', note: '月下獨白', judge: '終幕・最後裁決', over: '落幕' };
  function phaseZh(v) {
    if (v.phase === 'speak' && v.pass) return CTX_ZH[v.pass.ctx] || '辯論';
    if (v.phase === 'mark' && v.mark) return v.mark.kind === 'trust' ? '群星見證・指出信任' : '黑月審判・指出懷疑';
    return PH_ZH[v.phase] || '';
  }
  function roleSeen(i, v) { var r = S.run, sv = v.seats[i] || {}; return sv.role || (god() ? r.s.roles[i] : ''); }

  function tableShell() {
    var r = S.run, A = ART(), sk = A && A.SOCKETS && A.SOCKETS.length === 5 ? A.SOCKETS : null, lamps = '';
    for (var q = 0; q < 5; q++) {
      var ang = -Math.PI / 2 + q * Math.PI * 2 / 5, x = sk ? sk[q].x : 0.5 + 0.222 * Math.cos(ang), y = sk ? sk[q].y : 0.5 + 0.222 * Math.sin(ang);
      lamps += '<div class="en-lamp" data-q="' + q + '" style="left:' + (x * 100).toFixed(2) + '%;top:' + (y * 100).toFixed(2) + '%"><i class="en-lhalo"></i><div class="en-lart"></div><i class="en-beam"></i></div>';
    }
    var tabs = TABS.map(function (t) { return '<button type="button" role="tab" data-a="tab" data-v="' + t[0] + '" aria-selected="' + (r.tab === t[0]) + '">' + ic(t[1]) + '<span>' + t[2] + '</span></button>'; }).join('');
    viewEl.innerHTML = '<div class="en-game' + (r.spectate ? ' spec' : '') + '">' +
      '<header class="en-gbar"><button type="button" class="en-ib" data-a="leave" aria-label="離開圓桌">' + ic('back') + '</button>' +
      '<div class="en-gtt"><b class="en-qn"></b><small class="en-ph"></small></div>' +
      '<div class="en-timer" hidden><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.5"/><circle class="p" cx="18" cy="18" r="15.5"/></svg><b>30</b></div>' +
      (r.spectate ? '' : '<button type="button" class="en-ib en-autob" data-a="auto" aria-pressed="false" aria-label="AI 託管">' + ic('robot') + '</button>') +
      '<button type="button" class="en-ib" data-a="settings" aria-label="設定">' + ic('gear') + '</button></header>' +
      '<aside class="en-plist" aria-label="玩家"></aside>' +
      '<section class="en-stage" aria-label="圓桌"><div class="en-glow" aria-hidden="true"></div>' +
      '<div class="en-tablewrap" aria-hidden="true"><div class="en-disc"><div class="en-cloth"></div><div class="en-lamps">' + lamps + '</div><div class="en-cards"></div></div></div>' +
      '<div class="en-center"></div><div class="en-track" aria-hidden="true"></div><button type="button" class="en-evmini" data-a="evinfo" hidden></button>' +
      '<div class="en-seats"></div><div class="en-fxhost"></div></section>' +
      '<section class="en-panel"><nav class="en-tabs" role="tablist">' + tabs + '</nav><div class="en-pbody"></div></section>' +
      '<footer class="en-act"></footer><div class="en-over" hidden></div></div>';
    var cl = $('.en-cloth'); try { if (A && A.table) cl.innerHTML = A.table(SET.theme); } catch (e) { /* 略過 */ }
    r.lampSt = []; r.actMode = ''; r.actSig = '';
    renderLamps();
    if (r.dealt) renderICards();
    // 圓桌區的大小一變（字型載入、視窗高度、鍵盤）就重新排座位；只看寬高，避免無謂重排
    if (r.ro) try { r.ro.disconnect(); } catch (e) { /* 略過 */ }
    var st0 = $('.en-stage'), wh = '';
    if (st0 && window.ResizeObserver) {
      r.ro = new window.ResizeObserver(function () {
        var k = st0.clientWidth + 'x' + st0.clientHeight; if (k === wh) return; wh = k;
        clearTimeout(rsT); rsT = setTimeout(function () { if (S.run === r && S.screen === 'table') layout(); }, 60);
      });
      r.ro.observe(st0);
    }
  }

  // 桌面：.en-tablewrap 是 perspective(1500px) rotateX(56deg)（eternal.css），這裡用同樣的數字把桌邊的點投影到螢幕上放座位
  var TILT = 56 * Math.PI / 180, PD = 1500, SIN = Math.sin(TILT), COS = Math.cos(TILT);
  var GEO = null;
  function proj(x, y) { var k = PD / (PD - y * SIN); return { x: GEO.cx + x * k, y: GEO.cy + y * COS * k, k: k }; }
  function seatOrder() { var r = S.run, n = r.seats.length, base = r.human >= 0 ? r.human : 0, out = []; for (var k = 0; k < n; k++) out.push((base + k) % n); return out; }
  function seatEl(i) { var b = $('.en-seats'); return b ? b.children[i] || null : null; }
  function avEl(i) { var s = seatEl(i); return s ? s.querySelector('.en-av') || s : null; }
  function lampEl(q) { return $('.en-lamp[data-q="' + q + '"]'); }
  function layout() {
    var r = S.run; if (!r) return;
    var st = $('.en-stage'); if (!st) return;
    var Wd = st.clientWidth, Ht = st.clientHeight, n = r.seats.length;
    if (!Wd || !Ht) return;
    var sz = n > 8 ? 40 : 44;
    if (Wd < 430 && n > 7) sz = 38;
    if (Ht < 285 && n >= 9) sz = 34;
    if (Wd >= 560 && Ht >= 520) sz += 8;   // 平板、桌機：座位大一點
    // 玩家坐在最下方，名字下還有一列身份牌。橫放時縮小桌緣留白，保留可點的座位。
    var lab = 46, padX = sz * 0.3, padY0 = (sz / 2 + (Ht < 350 ? 10 : 22)) / COS;
    var extraB = god() || !r.spectate ? 22 : 0, topPad = Ht < 280 ? 18 : 30;
    var need = function (ry) { var kb = PD / (PD - ry * SIN), kt = PD / (PD + ry * SIN); return ry * COS * (kb + kt) + sz + 52 + extraB + topPad; };
    var fits = function (tw, ry) { return tw / 2 + padX + lab <= Wd / 2 && need(ry) <= Ht - 6; };
    var tw = 680;
    while (tw > 120 && !fits(tw, tw / 2 + padY0)) tw -= 8;
    var ry = tw / 2 + padY0;
    while (ry > 72 && need(ry) > Ht - 6) ry -= 4;
    while (ry < tw / 2 + padY0 * 1.6 && fits(tw, ry + 6)) ry += 6;
    var rx = Math.max(tw / 2 + padX, Math.min(Wd / 2 - lab, ry * .98));
    var kb = PD / (PD - ry * SIN), kt = PD / (PD + ry * SIN);
    var top = ry * COS * kt + sz / 2 + 24 + topPad, bot = ry * COS * kb + sz / 2 + 28 + extraB;
    var cy = Math.round(top + Math.max(0, Ht - top - bot) / 2);
    GEO = { tw: tw, cx: Wd / 2, cy: cy, rx: rx, ry: ry, n: n, sz: sz, W: Wd, H: Ht };
    st.classList.toggle('en-short', Ht < 295 || (n > 8 && Ht < 380));
    st.style.setProperty('--tw', tw + 'px'); st.style.setProperty('--cy', cy + 'px'); st.style.setProperty('--sz', sz + 'px');
    seatOrder().forEach(function (i, k) {
      var ang = 90 + k * 360 / n, rad = ang * Math.PI / 180;
      var p = proj(rx * Math.cos(rad), ry * Math.sin(rad)), o = r.seats[i];
      o._a = ang; o._x = p.x; o._y = p.y; o._k = Math.max(0.86, Math.min(1.08, p.k)); o._d = Math.sin(rad);
    });
    renderSeats();
    layoutCards();
  }

  // ───────── 桌上的牌：身份牌（桌緣）、契約牌（座位前）、任務牌（桌心） ─────────
  var R_ID = 41.5, R_VOTE = 31.5;
  function cardHtml(kind, front) {
    var A = ART(), back = '';
    try { back = A ? A.back(kind, SET.theme) : ''; } catch (e) { back = ''; }
    return '<div class="en-c3"><div class="b">' + back + '</div><div class="f">' + (front || '') + '</div></div>';
  }
  function placeAt(el, i, R0) {
    var p = S.run.seats[i]; if (!p || p._a == null || !GEO) return;
    var rad = p._a * Math.PI / 180, c = Math.cos(rad), s2 = Math.sin(rad);
    el.style.left = (50 + R0 * c).toFixed(2) + '%'; el.style.top = (50 + R0 * s2).toFixed(2) + '%';
    if (!el.classList.contains('up')) el.style.setProperty('--rz', (p._a - 90).toFixed(1) + 'deg');
    // 進場：從座位那一側滑進來
    el.style.setProperty('--dx', ((58 - R0) / 100 * GEO.tw * c).toFixed(1) + 'px'); el.style.setProperty('--dy', ((58 - R0) / 100 * GEO.tw * s2).toFixed(1) + 'px');
  }
  function slotXY(k, m) { var gap = m > 7 ? 6.9 : m > 5 ? 7.9 : 9.6; return { x: 50 + (k - (m - 1) / 2) * gap, y: 53.5 }; }
  function placeSlot(el, k, m, from) {
    var xy = slotXY(k, m); el.style.left = xy.x.toFixed(2) + '%'; el.style.top = xy.y.toFixed(2) + '%';
    var p = from != null ? S.run.seats[from] : null;
    if (p && p._a != null && GEO) {
      var rad = p._a * Math.PI / 180;
      el.style.setProperty('--dx', ((50 + 50 * Math.cos(rad) - xy.x) / 100 * GEO.tw).toFixed(1) + 'px');
      el.style.setProperty('--dy', ((50 + 50 * Math.sin(rad) - xy.y) / 100 * GEO.tw).toFixed(1) + 'px');
      el.style.setProperty('--rz0', (p._a - 90).toFixed(1) + 'deg');
    }
  }
  function layoutCards() {
    var r = S.run; if (!r || !GEO) return;
    $$('.en-icard').forEach(function (el) { placeAt(el, +el.getAttribute('data-i'), R_ID); });
    $$('.en-vcard').forEach(function (el) { if (el.hasAttribute('data-k')) placeSlot(el, +el.getAttribute('data-k'), +el.getAttribute('data-m')); else placeAt(el, +el.getAttribute('data-i'), R_VOTE); });
    $$('.en-qcard').forEach(function (el) { placeSlot(el, +el.getAttribute('data-k'), +el.getAttribute('data-m'), +el.getAttribute('data-i')); });
  }
  /** pre：先放好但看不見（開場發牌動畫一張張掉下來） */
  function renderICards(pre) {
    var r = S.run, box = $('.en-cards'); if (!box || !r) return;
    r.seats.forEach(function (p, i) {
      if (box.querySelector('.en-icard[data-i="' + i + '"]')) return;
      var el = document.createElement('div'); el.className = 'en-card en-icard' + (pre ? '' : ' on'); el.setAttribute('data-i', i); el.innerHTML = cardHtml('identity'); box.appendChild(el);
      placeAt(el, i, R_ID);
    });
    var st = $('.en-stage'); if (st) st.classList.add('dealt');
  }
  function revealICards(gap) {
    var v = dv(), A = ART(), k = 0;
    seatOrder().forEach(function (i) {
      var el = $('.en-icard[data-i="' + i + '"]'), role = v.seats[i] && v.seats[i].role;
      if (!el || !role || el.classList.contains('flip')) return;
      var f = el.querySelector('.f'); try { if (f) f.innerHTML = A ? A.identity(role, SET.theme) : ''; } catch (e) { /* 略過 */ }
      el.classList.add('s-' + E.ROLES[role].side);
      (function (d) { setTimeout(function () { el.classList.add('up'); el.style.setProperty('--rz', ((Math.random() - 0.5) * 10).toFixed(1) + 'deg'); el.classList.add('flip'); }, d); })(k++ * (gap || 0));
    });
  }
  function addVoteCard(i, approve) {
    var box = $('.en-cards'); if (!box || $('.en-vcard[data-i="' + i + '"]')) return;
    var A = ART(), el = document.createElement('div');
    el.className = 'en-card en-vcard in'; el.setAttribute('data-i', i);
    var front = ''; try { front = approve != null && A ? A.vote(!!approve, SET.theme) : ''; } catch (e) { front = ''; }
    el.innerHTML = cardHtml('vote', front);
    box.appendChild(el); placeAt(el, i, R_VOTE);
    requestAnimationFrame(function () { el.classList.add('on'); });
  }
  /** 公開投票：每張牌在原位同步翻開（同時轉正，面向大家） */
  function flipVoteCards(votes) {
    var A = ART();
    $$('.en-vcard:not(.out)').forEach(function (el) {
      var i = +el.getAttribute('data-i'), f = el.querySelector('.f');
      try { if (f) f.innerHTML = A ? A.vote(!!votes[i], SET.theme) : ''; } catch (e) { /* 略過 */ }
      el.classList.add(votes[i] ? 'yes' : 'no', 'up'); el.style.setProperty('--rz', ((Math.random() - 0.5) * 8).toFixed(1) + 'deg'); el.classList.add('flip');
    });
  }
  /** 匿名投票：牌先收成一疊、再隨機攤開（看不出誰投哪張），由呼叫的人一起翻開 */
  function gatherVoteCards(counts, spreadAfter) {
    var A = ART(), els = $$('.en-vcard:not(.out)'), m = els.length, c = slotXY((m - 1) / 2, m);
    var faces = []; for (var a = 0; a < counts[0]; a++) faces.push(true); for (var b = 0; b < counts[1]; b++) faces.push(false);
    faces = shuffled(faces);
    els.forEach(function (el) {
      el.classList.add('up', 'mid'); el.style.setProperty('--rz', '0deg');
      el.setAttribute('data-k', String((m - 1) / 2)); el.setAttribute('data-m', m);
      el.style.left = c.x.toFixed(2) + '%'; el.style.top = c.y.toFixed(2) + '%';
    });
    var spread = function () {
      if (!S.run) return;
      var order = shuffled(els.map(function (x, k) { return k; }));
      els.forEach(function (el, j) {
        var k = order[j], f = el.querySelector('.f');
        el.setAttribute('data-k', k); placeSlot(el, k, m);
        try { if (f) f.innerHTML = A && k < faces.length ? A.vote(!!faces[k], SET.theme) : ''; } catch (e) { /* 略過 */ }
        el.classList.remove('yes', 'no'); el.classList.add(faces[k] ? 'yes' : 'no');
      });
    };
    if (spreadAfter) later(spread, spreadAfter); else spread();
  }
  function clearCards(sel) { $$(sel).forEach(function (el) { el.classList.add('out'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 420); }); }
  function addQuestCard(i, m) {
    var box = $('.en-cards'); if (!box || $('.en-qcard[data-i="' + i + '"]')) return;
    var k = $$('.en-qcard').length, el = document.createElement('div');
    el.className = 'en-card en-qcard in'; el.setAttribute('data-i', i); el.setAttribute('data-k', k); el.setAttribute('data-m', m);
    el.innerHTML = cardHtml('quest');
    box.appendChild(el); placeSlot(el, k, m, i);
    requestAnimationFrame(function () { el.classList.add('on'); });
  }

  // ───────── 星燈 ─────────
  function renderLamps() {
    var r = S.run, v = dv(), A = ART(); if (!r || !v) return;
    $$('.en-lamp').forEach(function (el) {
      var q = +el.getAttribute('data-q'), st = v.lamps[q], key = st + '|' + SET.theme;
      if (r.lampSt[q] === key) return;
      r.lampSt[q] = key; el.setAttribute('data-s', st);
      var art = el.querySelector('.en-lart'); try { art.innerHTML = A ? A.lamp(st, q, SET.theme) : ''; } catch (e) { art.innerHTML = ''; }
    });
    renderTrack(v);
  }
  function renderTrack(v) {
    var el = $('.en-track'); if (!el) return;
    var rej = v.rejN != null ? v.rejN : v.phase === 'over' ? 0 : Math.max(0, (v.attempt || 1) - 1);
    el.innerHTML = '<div class="en-mlamps">' + v.lamps.map(function (st, q) { return '<i class="s-' + st + '"><b>' + v.sizes[q] + (q === v.twoFail ? '＊' : '') + '</b></i>'; }).join('') + '</div>' +
      '<div class="en-rej' + (rej >= 3 ? ' hot' : '') + '"><small>否決</small>' + [1, 2, 3, 4, 5].map(function (k) { return '<i class="' + (k <= rej ? 'on' : '') + (k === 5 ? ' last' : '') + '"></i>'; }).join('') + '</div>';
  }
  function renderEvMini(v) {
    var b = $('.en-evmini'); if (!b) return;
    if (!v.event || v.phase === 'over') { b.hidden = true; return; }
    b.hidden = false;
    var key = v.q + v.event.code; if (b.getAttribute('data-k') === key) return;
    b.setAttribute('data-k', key); b.setAttribute('aria-label', '本輪事件：' + v.event.name);
    b.innerHTML = '<em>' + v.event.code + '</em><b>' + esc(v.event.name) + '</b>';
  }

  // ───────── 座位 ─────────
  function seatStatus(i, v) {
    var r = S.run;
    if (r.thinking === i) return 'think';
    if (v.phase === 'speak' && v.pass && v.pass.actor === i) return 'speak';
    if ((v.phase === 'pick' || v.phase === 'pick2') && v.pick && v.pick.by === i) return 'pick';
    if (v.phase === 'vote' && v.vote) return v.vote.done.indexOf(i) >= 0 ? 'done' : 'act';
    if (v.phase === 'quest' && v.play) return v.play.team.indexOf(i) < 0 ? 'wait' : v.play.done.indexOf(i) >= 0 ? 'done' : 'act';
    if (v.phase === 'mark' && v.mark) return v.mark.done.indexOf(i) >= 0 ? 'done' : 'act';
    if (v.phase === 'note' && v.note) return v.note.done.indexOf(i) >= 0 ? 'done' : 'act';
    if (v.phase === 'judge' && v.judge === i) return 'judge';
    if (v.phase === 'speak' && v.pass) { var k = v.pass.order.indexOf(i); if (k >= 0 && k < v.pass.idx) return 'said'; }
    return 'wait';
  }
  var ST_LABEL = { speak: '正在發言', wait: '', said: '已發言', think: '正在思考', act: '還沒決定', done: '已決定', pick: '正在組隊', judge: '終幕裁決者' };
  var ST_ICON = { speak: '<span class="en-wave"><i></i><i></i><i></i><i></i></span>', think: '<span class="en-dots"><i></i><i></i><i></i></span>' };
  function actMode() {
    var r = S.run; if (!r) return 'none';
    var v = dv();
    if (v.phase === 'over') return 'over';
    if (r.spectate) return 'spec';
    if (r.auto) return 'auto';
    if (r.cardOpen || r.key !== phaseKey(r.s)) return 'wait';
    var L = v.me ? v.me.legal : [];
    // 別人出牌的動畫不打斷自己的選牌或輸入。已交出的牌則立即鎖定。
    if (r.playing) {
      var keep = r.actMode;
      if (keep === 'talk' && r.freeSkip) return 'wait';
      return L.indexOf(keep) >= 0 && E.legal(r.s, r.human).indexOf(keep) >= 0 ? keep : 'wait';
    }
    if (r.checking && L.indexOf('check') >= 0) return 'check';
    if (L.indexOf('pick') >= 0) return 'pick';
    if (L.indexOf('say') >= 0) return 'say';
    if (L.indexOf('talk') >= 0 && !r.freeSkip) return 'talk';
    if (L.indexOf('vote') >= 0) return 'vote';
    if (L.indexOf('quest') >= 0) return 'quest';
    if (L.indexOf('mark') >= 0) return 'mark';
    if (L.indexOf('note') >= 0) return 'note';
    if (L.indexOf('guess') >= 0) return 'guess';
    if (L.indexOf('hint') >= 0 && !r.hinted) return 'hint';
    return 'wait';
  }
  function candidates(mode, v) {
    var r = S.run, o = [], n = r.seats.length;
    for (var i = 0; i < n; i++) {
      if (mode === 'pick') { if (!v.pick || v.pick.fixed.indexOf(i) < 0) o.push(i); }
      else if (mode === 'hint') { if (i !== r.human && i !== v.judge) o.push(i); }
      else if (mode === 'say' || mode === 'talk' || mode === 'mark' || mode === 'guess' || mode === 'check') { if (i !== r.human) o.push(i); }
    }
    return o;
  }
  function seatSkeleton(i) {
    var r = S.run, p = r.seats[i], me = i === r.human, el = document.createElement('div');
    el.setAttribute('data-i', i);
    el.innerHTML = '<div class="en-ring"></div>' + avatar(me ? { kind: 'me', name: '你' } : p) + '<i class="en-st"></i>' +
      '<i class="en-crown" hidden>' + ic('crown') + '</i><i class="en-shield" hidden>' + ic('shield') + '</i><i class="en-vb" hidden></i><i class="en-ntag" hidden></i>' +
      (p.kind !== 'me' ? '<em class="en-aib">AI</em>' : '') + '<b class="en-nm"><span>' + (i + 1) + '</span>' + esc(me ? '你' : p.name) + '</b><small class="en-role" hidden></small>';
    return el;
  }
  function renderSeats() {
    var r = S.run; if (!r) return;
    var box = $('.en-seats'); if (!box) return;
    var v = dv(), W0 = GEO ? GEO.W : 400, n = r.seats.length, mode = actMode(), cands = candidates(mode, v);
    if (box.children.length !== n) { box.innerHTML = ''; for (var k = 0; k < n; k++) box.appendChild(seatSkeleton(k)); }
    var team = (v.team || []).concat(v.pick ? v.pick.fixed : []);
    for (var i = 0; i < n; i++) {
      var p = r.seats[i], el = box.children[i], stt = seatStatus(i, v), me = i === r.human, role = roleSeen(i, v);
      var cand = cands.indexOf(i) >= 0, sel = r.sel.indexOf(i) >= 0, x = p._x || 0, y = p._y || 0;
      var cls = 'en-seat st-' + stt + (me ? ' me' : '') + (cand ? ' cand' : '') + (sel ? ' sel' : '') + (team.indexOf(i) >= 0 ? ' team' : '') + (v.torn && v.torn.indexOf(i) >= 0 && v.tornActive ? ' torn' : '') +
        (p._d < -0.3 ? ' far' : '') + (x < W0 * 0.3 ? ' ax-l' : x > W0 * 0.7 ? ' ax-r' : '') + (role ? ' s-' + E.ROLES[role].side : '') + (r.lights[i] || r.booted ? ' lit' : '') + (mode === 'pick' && cand ? ' pk' : '');
      if (el.className !== cls) el.className = cls;
      el.style.left = x.toFixed(1) + 'px'; el.style.top = y.toFixed(1) + 'px'; el.style.setProperty('--k', (p._k || 1).toFixed(3));
      if (cand) { el.setAttribute('role', 'button'); el.setAttribute('tabindex', '0'); el.setAttribute('data-a', 'seat'); el.setAttribute('aria-pressed', String(sel)); el.setAttribute('aria-label', who(i)); }
      else if (el.hasAttribute('data-a')) { ['role', 'tabindex', 'data-a', 'aria-pressed', 'aria-label'].forEach(function (a) { el.removeAttribute(a); }); }
      var stEl = el.querySelector('.en-st');
      if (stEl.getAttribute('data-s') !== stt) { stEl.setAttribute('data-s', stt); stEl.title = ST_LABEL[stt] || ''; stEl.innerHTML = ST_ICON[stt] || (stt === 'done' || stt === 'said' ? ic('check') : stt === 'act' ? ic('hourglass') : stt === 'pick' ? ic('quill') : stt === 'judge' ? ic('hourglass') : ''); }
      var cr = el.querySelector('.en-crown'), isL = v.leader === i && v.phase !== 'over', isC = v.co === i && (v.phase === 'pick' || v.phase === 'pick2' || v.phase === 'speak' || v.phase === 'free' || v.phase === 'vote');
      cr.hidden = !(isL || isC); cr.className = 'en-crown' + (isC && !isL ? ' co' : '');
      el.querySelector('.en-shield').hidden = team.indexOf(i) < 0;
      var vb = el.querySelector('.en-vb'), vs = r.vshow ? r.vshow[i] : undefined;
      if (vs === undefined) vb.hidden = true;
      else { vb.hidden = false; vb.className = 'en-vb ' + (vs ? 'yes' : 'no'); vb.innerHTML = ic(vs ? 'check' : 'cross'); }
      var nt = el.querySelector('.en-ntag'), tg = r.notes.tag[i] || '';
      if (tg && !me && v.phase !== 'over') { nt.hidden = false; nt.className = 'en-ntag t-' + tg; nt.textContent = tg === 'dawn' ? '晨' : tg === 'night' ? '夜' : '？'; } else nt.hidden = true;
      var ro = el.querySelector('.en-role');
      if (role && (god() || v.phase === 'over' || me)) { ro.hidden = false; ro.className = 'en-role ' + E.ROLES[role].side; ro.textContent = E.ROLES[role].zh; } else ro.hidden = true;
      var cnt = r.mshow ? r.mshow[i] || 0 : 0, mc = el.querySelector('.en-mc');
      if (!cnt && mc) mc.remove();
      else if (cnt && (!mc || mc.textContent !== String(cnt))) { if (mc) mc.remove(); mc = document.createElement('span'); mc.className = 'en-mc ' + (r.mshow.kind === 'trust' ? 'trust' : 'accuse'); mc.textContent = cnt; el.appendChild(mc); }
      var bub = r.bub && r.bub[i], be = el.querySelector('.en-bub');
      if (!bub && be) be.remove();
      else if (bub && (!be || be.getAttribute('data-t') !== bub.id)) {
        if (be) be.remove();
        be = document.createElement('div'); be.className = 'en-bub' + (bub.kind ? ' ' + bub.kind : ''); be.setAttribute('data-t', bub.id);
        var sp = document.createElement('span'); sp.textContent = bub.text; be.appendChild(sp); el.appendChild(be);
      }
    }
    renderList(v);
  }
  function renderList(v) {
    var r = S.run, box = $('.en-plist'); if (!box || !r) return;
    if (getComputedStyle(box).display === 'none') return;
    v = v || dv();
    var team = (v.team || []).concat(v.pick ? v.pick.fixed : []);
    box.innerHTML = '<h4>旅人 <em>' + r.seats.length + ' 位</em></h4>' + r.seats.map(function (p, i) {
      var stt = seatStatus(i, v), role = roleSeen(i, v), lab = ST_LABEL[stt] || '';
      var badges = (v.leader === i && v.phase !== 'over' ? '<i class="cr">' + ic('crown') + '</i>' : '') + (team.indexOf(i) >= 0 ? '<i class="sh">' + ic('shield') + '</i>' : '');
      var sub = [lab, role && (god() || v.phase === 'over' || i === r.human) ? '<i class="' + E.ROLES[role].side + '">' + esc(E.ROLES[role].zh) + '</i>' : '', p.kind !== 'me' && p.persona ? esc(personaZh(p.persona)) + ' Lv' + (p.lv || 3) : ''].filter(Boolean).join('・');
      return '<div class="en-pl st-' + stt + (i === r.human ? ' me' : '') + '">' + avatar(i === r.human ? { kind: 'me', name: '你' } : p) + '<span><b><em class="no">' + (i + 1) + '</em>' + esc(nameOf(i)) + badges + '</b><small>' + (sub || '　') + '</small></span>' + (r.notes.sus[i] != null && i !== r.human ? '<u>' + r.notes.sus[i] + '%</u>' : '') + '</div>';
    }).join('');
  }
  function renderCenter() {
    var r = S.run, v = dv(), box = $('.en-center'); if (!box) return;
    var h = '', info = '';
    if (v.phase === 'vote' && v.vote) info = '契約 ' + v.vote.done.length + ' / ' + v.n;
    else if (v.phase === 'quest' && v.play) info = '任務牌 ' + v.play.done.length + ' / ' + v.play.team.length;
    else if ((v.phase === 'pick' || v.phase === 'pick2') && v.pick) info = (v.pick.by === r.human ? '輪到你挑選' : tagOf(v.pick.by) + ' 挑選') + ' ' + v.pick.count + ' 位';
    else if (v.phase === 'speak' && v.pass) info = v.pass.actor === r.human ? '輪到你發言' : tagOf(v.pass.actor) + ' ' + nameOf(v.pass.actor);
    else if (v.phase === 'mark' && v.mark) info = '已指出 ' + v.mark.done.length + ' / ' + v.n;
    else if (v.phase === 'judge') info = '裁決者 ' + tagOf(v.judge);
    else if (v.phase !== 'over') info = '遠征 ' + v.need + ' 人' + (v.needFails > 1 ? '・需兩張失敗' : '');
    h = '<b>' + esc(phaseZh(v).split('・').pop()) + '</b>' + (info ? '<small>' + esc(info) + '</small>' : '');
    if (box.innerHTML !== h) box.innerHTML = h;
    var qn = $('.en-qn'); if (qn) qn.textContent = v.phase === 'over' ? '落幕' : '第 ' + (Math.min(4, v.q) + 1) + ' 座星燈・' + E.QUESTS[Math.min(4, v.q)].name;
    var ph = $('.en-ph'); if (ph) ph.textContent = E.MODES[v.mode].zh + '・' + phaseZh(v) + (v.attempt > 1 && v.phase !== 'over' ? '・第 ' + v.attempt + ' 次提案' : '');
    var ab = $('.en-autob'); if (ab) ab.setAttribute('aria-pressed', String(!!r.auto));
    renderEvMini(v);
  }
  function renderAll() { if (!S.run || S.screen !== 'table') return; renderSeats(); renderCenter(); renderLamps(); renderAct(); }

  // ───────── 行動列 ─────────
  var QUICK = ['我先聽聽大家怎麼說。', '這支隊伍我可以接受。', '這支隊伍我不太放心。', '上一輪的投票很奇怪。', '請隊長說明一下理由。', '我站晨曦這邊，相信我。'];
  function renderAct() {
    var r = S.run, box = $('.en-act'); if (!r || !box) return;
    var v = dv(), mode = actMode(), sig = mode + '|' + [v.phase, v.q, v.attempt, v.pass ? v.pass.ctx + v.pass.idx : '', v.pick ? v.pick.by + ':' + v.pick.fixed.length : '', r.sel.join(','), r.hinted ? 1 : 0, r.speed, SET.god ? 1 : 0, v.vote ? v.vote.done.length : '', v.play ? v.play.done.length : '', r.thinking, v.me && v.me.legal.indexOf('check') >= 0 ? 1 : 0].join('|');
    if (mode !== 'pick' && viewEl.inert && $('.en-picker')) closeSheet();
    // 打字中不重畫輸入框（只換提示），免得游標跑掉
    if ((mode === 'say' || mode === 'talk' || mode === 'note') && r.actMode === mode && $('.en-act .en-in')) { r.actSig = sig; var hb = $('.en-act .en-ahint'); if (hb) hb.innerHTML = actHint(mode, v); return; }
    // 其他人投票的進度在桌面上更新，不替換玩家正按下的按鈕。
    if ((mode === 'vote' || mode === 'quest') && mode === r.actMode && r.ballotKey === r.key && $('.en-act .en-pair')) { paintBallot(mode); return; }
    if (sig === r.actSig) return;
    r.actSig = sig; r.actMode = mode;
    box.innerHTML = actHtml(mode, v);
    box.setAttribute('data-m', mode);
    if (mode === 'say' || mode === 'talk' || mode === 'note') {
      var inp = $('.en-act .en-in');
      if (inp && r.draft) inp.value = r.draft.slice(0, inp.maxLength);
    }
    if (mode === 'vote' || mode === 'quest') { r.ballotKey = r.key; paintBallot(mode); }
  }
  function actHint(mode, v) {
    var r = S.run, P = v.pass;
    if (mode === 'say') return '<b>' + (P && P.ctx === 'echo' ? '追加一句（' + P.maxLen + ' 字內）' : P && P.ctx === 'final' ? '最終陳述' : P && P.ctx === 'reason' ? '說明你的投票理由' : P && P.ctx === 'duel' ? '王城密會：和對方辯論' : '輪到你發言') + '</b><small>' + (P && P.oath === r.human ? '白銀誓言：隊長必須說明組隊理由' : '點座位可以插入「N號」・' + (P ? P.maxLen : 80) + ' 字內') + '</small>';
    if (mode === 'talk') return '<b>補充發言</b><small>還可以說 ' + ((v.free && v.free.left[r.human]) || 0) + ' 次・點座位插入「N號」</small>';
    if (mode === 'note') return '<b>月下獨白</b><small>寫一條私人推理筆記，賽後復盤時公開</small>';
    return '';
  }
  function waitText(v) {
    var r = S.run, a = v.actor, me = r.human >= 0 && !r.spectate;
    if (r.cardOpen) return '先看看你的身份牌';
    if ((v.phase === 'pick' || v.phase === 'pick2') && v.pick) return '等待 ' + who(v.pick.by) + ' 挑選 ' + v.pick.count + ' 位隊員';
    if (v.phase === 'speak' && v.pass) return who(v.pass.actor) + ' 正在發言';
    if (v.phase === 'free') return me && r.freeSkip ? '等其他人補充發言' : '補充發言中';
    if (v.phase === 'vote') {
      var vd = v.vote ? v.vote.done : [];
      if (vd.length >= v.n) return '開票中';
      return (me && vd.indexOf(r.human) >= 0 ? '你已投出契約牌，等其他人（' : '全員投票中（') + vd.length + '/' + v.n + '）';
    }
    if (v.phase === 'quest') {
      if (v.play && v.play.done.length >= v.play.team.length) return '翻開任務牌';
      return me && v.play && v.play.team.indexOf(r.human) >= 0 && v.play.done.indexOf(r.human) >= 0 ? '任務牌已交出，等其他隊員' : '遠征隊正在執行秘密任務';
    }
    if (v.phase === 'mark') return me ? '等其他人完成' : '大家正在標記信任與懷疑';
    if (v.phase === 'note') return me ? '等其他人完成' : '月下獨白';
    if (v.phase === 'judge') return me && r.hinted ? '已把建議交給裁決者，等待宣判' : who(v.judge) + ' 正在做最後裁決';
    return a >= 0 ? '等待 ' + who(a) : '圓桌進行中';
  }
  function actHtml(mode, v) {
    var r = S.run, A = ART(), h = '';
    var heraldBtn = v.me && v.me.legal.indexOf('check') >= 0 && mode !== 'check' ? '<button type="button" class="en-btn sm" data-a="check">' + ic('eye') + '查驗陣營</button>' : '';
    if (mode === 'spec') {
      return '<div class="en-abar spec"><span class="en-ahint"><b>' + ic('eye') + '全 AI 觀戰</b><small>' + esc(waitText(v)) + '</small></span><div class="en-chips nowrap">' +
        [1, 2, 4].map(function (x) { return '<button type="button" class="en-chip" data-a="speed" data-v="' + x + '" aria-pressed="' + (r.speed === x) + '">' + x + '×</button>'; }).join('') +
        '<button type="button" class="en-chip" data-a="godv" aria-pressed="' + (!!SET.god) + '">' + ic('eye') + '上帝視角</button></div></div>';
    }
    if (mode === 'auto') return '<div class="en-abar"><span class="en-ahint"><b>' + ic('robot') + 'AI 託管中</b><small>' + esc(waitText(v)) + '</small></span><button type="button" class="en-btn gold" data-a="auto">取消託管</button></div>';
    if (mode === 'over') return '<div class="en-abar"><span class="en-ahint"><b>' + ic('hourglass') + '落幕</b><small>正在揭曉所有身份</small></span></div>';
    if (mode === 'pick') {
      var P = v.pick, k = r.sel.length, full = k === P.count;
      var fixed = P.fixed.map(function (i) { return '<span title="已在隊上">' + esc(who(i)) + '</span>'; });
      var selected = r.sel.map(function (i) {
        return '<button type="button" data-a="unpick" data-v="' + i + '" aria-label="移除 ' + esc(who(i)) + '"><b>' + esc(who(i)) + '</b>×</button>';
      });
      var torn = full && v.tornActive && v.torn && v.torn.every(function (i) { return P.fixed.indexOf(i) >= 0 || r.sel.indexOf(i) >= 0; });
      return '<div class="en-proposal"><div class="en-abar"><span class="en-ahint"><b>' + (v.phase === 'pick2' ? '雙重王冠' : '挑選隊員') + ' ・ ' + k + ' / ' + P.count + '</b><small>' +
        (torn ? '與撕毀的名單重複，請換人' : full ? '確認前可移除隊員' : '點座位或＋選人') + '</small></span>' +
        heraldBtn + (P.canYield ? '<button type="button" class="en-btn sm" data-a="yield">放棄組隊權</button>' : '') +
        '<button type="button" class="en-btn gold" data-a="pickok"' + (full && !torn ? '' : ' disabled') + '>' + ic('check') + '確認組隊</button></div>' +
        '<div class="en-myteam" role="group" aria-label="遠征隊名單">' + fixed.concat(selected).join('') +
        Array.from({ length: P.count - k }, function (_, i) {
          return '<button type="button" data-a="picklist" aria-label="挑選第 ' + (P.fixed.length + k + i + 1) + ' 位隊員" aria-haspopup="dialog">＋</button>';
        }).join('') + '</div></div>';
    }
    if (mode === 'check') return '<div class="en-abar"><span class="en-ahint"><b>' + ic('eye') + '黎明信使・查驗</b><small>點一位玩家，只有你會知道他的陣營（一局一次）</small></span><button type="button" class="en-btn sm" data-a="checkx">取消</button><button type="button" class="en-btn gold" data-a="checkok"' + (r.sel.length === 1 ? '' : ' disabled') + '>確認查驗</button></div>';
    if (mode === 'say' || mode === 'talk') {
      var max = mode === 'say' && v.pass ? v.pass.maxLen : v.rules.maxLen, oath = mode === 'say' && v.pass && v.pass.oath === r.human;
      return '<div class="en-sayw"><div class="en-quick" role="group" aria-label="快速發言">' + QUICK.map(function (q, i) { return '<button type="button" class="en-qk" data-a="phrase" data-v="' + i + '">' + esc(q) + '</button>'; }).join('') + '</div>' +
        '<div class="en-abar"><span class="en-ahint">' + actHint(mode, v) + '</span>' + heraldBtn + '</div>' +
        '<div class="en-row"><input class="en-in" type="text" maxlength="' + max + '" placeholder="' + (mode === 'talk' ? '想補充什麼？' : '說說你的推理…') + '" enterkeyhint="send" autocomplete="off">' +
        (mode === 'say' ? '<button type="button" class="en-btn sm" data-a="pass"' + (oath ? ' disabled' : '') + '>沉默</button>' : '<button type="button" class="en-btn sm" data-a="freeskip">不補充了</button>') +
        '<button type="button" class="en-send" data-a="send" aria-label="送出">' + ic('send') + '</button></div></div>';
    }
    if (mode === 'vote' || mode === 'quest') {
      var vote = mode === 'vote', dawn = v.me.side === 'dawn', team = vote ? v.vote.team : v.play.team;
      var title = vote ? '隊長 ' + tagOf(v.leader) + ' ・ ' + (Math.floor(v.n / 2) + 1) + ' 票通過' : '任務牌 ・ ' + v.needFails + ' 張失敗熄燈';
      var detail = vote ? (v.vote.anon === 'delay' ? '延後公開' : v.vote.anon ? '匿名投票' : '公開投票') : (dawn ? '晨曦只能選成功' : '秘密出牌');
      if (vote && v.attempt >= 5) detail = '最後提案，否決則永夜獲勝';
      function card(yes, label) {
        return '<button type="button" class="en-cbtn ' + (yes ? 'yes' : 'no') + '" data-a="' + mode + '" data-v="' + (yes ? '1' : '0') + '"' +
          (!vote && !yes && dawn ? ' disabled aria-disabled="true"' : '') + '><span class="en-cart" aria-hidden="true">' + (A ? A[mode](yes, SET.theme) : '') + '</span><b>' + label + '</b></button>';
      }
      return '<div class="en-choose"><div class="en-abar"><span class="en-ahint"><b>' + title + '</b><small>隊伍 ' + team.map(tagOf).join('、') + ' ・ ' + detail + '</small></span>' +
        '<button type="button" class="en-btn gold" data-a="ballotok" data-v="' + mode + '" aria-live="polite" disabled>請選牌</button></div>' +
        '<div class="en-pair" role="group" aria-label="' + (vote ? '選擇是否贊成出發' : '選擇任務牌') + '">' + card(true, vote ? '贊成' : '成功') + card(false, vote ? '反對' : '失敗') + '</div></div>';
    }
    if (mode === 'mark') {
      var tr = v.mark && v.mark.kind === 'trust';
      return '<div class="en-abar"><span class="en-ahint"><b>' + (tr ? '群星見證：指出一位你信任的人' : '黑月審判：指出一位你懷疑的人') + '</b><small>點座位選人，選擇會公開</small></span><button type="button" class="en-btn gold" data-a="markok"' + (r.sel.length === 1 ? '' : ' disabled') + '>' + ic('check') + '確認</button></div>';
    }
    if (mode === 'note') return '<div class="en-sayw"><div class="en-abar"><span class="en-ahint">' + actHint(mode, v) + '</span></div><div class="en-row"><input class="en-in" type="text" maxlength="120" placeholder="例如：4號兩次都投反對，可能知道內情" autocomplete="off"><button type="button" class="en-btn sm" data-a="noteskip">留白</button><button type="button" class="en-send" data-a="noteok" aria-label="寫下">' + ic('check') + '</button></div></div>';
    if (mode === 'guess') {
      var hs = v.me.hints || [];
      return '<div class="en-abar"><span class="en-ahint"><b>' + ic('hourglass') + '最後裁決：誰是星之預言者？</b><small>' + (hs.length ? '同伴建議：' + esc(hs.map(function (x) { return tagOf(x.seat) + '→' + tagOf(x.target); }).join('、')) : '猜中，永夜逆轉獲勝') + '</small></span><button type="button" class="en-btn gold" data-a="guessok"' + (r.sel.length === 1 ? '' : ' disabled') + '>宣判</button></div>';
    }
    if (mode === 'hint') return '<div class="en-abar"><span class="en-ahint"><b>給裁決者建議</b><small>點一位你認為是預言者的人（只有永夜同伴看得到）</small></span><button type="button" class="en-btn gold" data-a="hintok"' + (r.sel.length === 1 ? '' : ' disabled') + '>送出建議</button></div>';
    var th = r.thinking >= 0 ? '<span class="en-dots"><i></i><i></i><i></i></span>' : ic('hourglass');
    h = '<div class="en-abar wait"><span class="en-ahint"><b>' + th + esc(waitText(v)) + '</b>' + (v.me && v.me.legal.indexOf('check') >= 0 ? '' : '<small>' + esc(v.me ? E.ROLES[v.me.role].zh + '・' + (v.me.side === 'dawn' ? '晨曦' : '永夜') : '') + '</small>') + '</span>' + heraldBtn +
      '<button type="button" class="en-btn sm" data-a="mycard">' + ic('mask') + '身份牌</button></div>';
    return h;
  }

  // ───────── 面板：紀錄／推理手帳／我的身份／規則 ─────────
  function lineHtml(x) {
    var r = S.run;
    if (x.k === 'round') return '<div class="en-lr"><em>第 ' + (x.q + 1) + ' 座星燈</em>' + esc(x.text) + '</div>';
    if (x.k === 'sys') return '<div class="en-ls' + (x.tone ? ' ' + x.tone : '') + '">' + esc(x.text) + '</div>';
    if (x.k === 'event') return '<div class="en-le"><em>' + esc(x.code) + '</em><b>' + esc(x.name) + '</b><span>' + esc(x.text) + '</span>' + (x.extra ? '<i>' + esc(x.extra) + '</i>' : '') + '</div>';
    if (x.k === 'tally') {
      var chips = x.votes ? r.seats.map(function (p, i) { return '<i class="' + (x.votes[i] ? 'y' : 'n') + '" title="' + esc(who(i)) + '">' + (i + 1) + '</i>'; }).join('') : '';
      return '<div class="en-lt ' + (x.approved ? 'ok' : 'bad') + '"><b>' + (x.approved ? '契約成立' : '契約否決') + '<em>' + x.approve + '：' + x.reject + '</em></b><small>第 ' + x.a + ' 次提案・隊長 ' + esc(tagOf(x.leader)) + '・隊伍 ' + esc(x.team.map(tagOf).join('、')) + (x.anon ? '・匿名' : '') + '</small>' + (chips ? '<span class="en-vchips">' + chips + '</span>' : '') + '</div>';
    }
    if (x.k === 'result') return '<div class="en-lq ' + (x.ok ? 'ok' : 'bad') + '"><b>' + ic(x.ok ? 'sun' : 'moon') + (x.ok ? '星燈點亮' : '星燈熄滅') + '</b><small>' + esc(x.team.map(tagOf).join('、')) + '・成功 ' + (x.team.length - x.fails) + '・失敗 ' + x.fails + '</small></div>';
    if (x.k === 'say') {
      var p = r.seats[x.seat], me = x.seat === r.human;
      return '<div class="en-ll' + (me ? ' me' : '') + (x.ctx === 'free' ? ' free' : '') + (x.silent ? ' silent' : '') + '">' + avatar(me ? { kind: 'me', name: '你' } : p) + '<span><b>' + (x.seat + 1) + ' ' + esc(nameOf(x.seat)) + (x.ctx && x.ctx !== 'speak' ? '<em>' + esc((CTX_ZH[x.ctx] || '').split('・')[0]) + '</em>' : '') + '</b><q>' + esc(x.silent ? '（沉默）' : x.text) + '</q></span></div>';
    }
    return '';
  }
  function renderPanel() {
    var r = S.run, box = $('.en-pbody'); if (!r || !box) return;
    $$('.en-tabs button').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-v') === r.tab)); });
    if (r.tab === 'log') { box.innerHTML = '<div class="en-log">' + r.lines.map(lineHtml).join('') + '</div>'; scrollLog(true); return; }
    if (r.tab === 'book') { box.innerHTML = bookHtml(); return; }
    if (r.tab === 'me') { box.innerHTML = meHtml(); return; }
    box.innerHTML = ruleHtml();
  }
  function scrollLog(force) { var b = $('.en-pbody'); if (!b) return; var near = b.scrollHeight - b.scrollTop - b.clientHeight < 120; if (force || near) b.scrollTop = b.scrollHeight; }
  function logLine(x) {
    var r = S.run; if (!r) return;
    if (x.q == null) x.q = dv() ? Math.min(4, dv().q) : 0;
    r.lines.push(x); if (r.lines.length > 400) r.lines.splice(0, r.lines.length - 400);
    if (r.tab === 'log' && S.screen === 'table') { var box = $('.en-log'); if (box) { box.insertAdjacentHTML('beforeend', lineHtml(x)); scrollLog(); } }
  }
  // 只加總已揭曉的公開資料，不從引擎讀取未公布的個別投票或任務牌。
  function playerRecord(v, seat) {
    var votes = v.history.filter(function (h) { return h.votes && typeof h.votes[seat] === 'boolean'; });
    var yes = votes.filter(function (h) { return h.votes[seat]; }).length;
    var missions = v.results.filter(function (q) { return q.team.indexOf(seat) >= 0; });
    var teamLosses = missions.filter(function (q) { return !q.ok; }).length;
    var parts = [];
    if (votes.length) parts.push('公開票 ' + yes + ' 贊成、' + (votes.length - yes) + ' 反對');
    if (missions.length) parts.push('出隊 ' + missions.length + ' 次，其中 ' + teamLosses + ' 次熄燈');
    return parts.join(' ・ ');
  }
  function recordKey(v) { return v.results.length + '|' + v.history.map(function (h) { return h.votes ? 'v' : '-'; }).join(''); }
  function refreshRecords(v) {
    var el = $('.en-records');
    if (!el || el.dataset.key === recordKey(v)) return;
    el.dataset.key = recordKey(v); el.innerHTML = publicRecordsHtml(v);
    $$('.en-player-record').forEach(function (row) { row.textContent = playerRecord(v, +row.dataset.i); });
  }
  function bookHtml() {
    var r = S.run, v = dv(), N = r.notes;
    var rows = r.seats.map(function (p, i) {
      if (i === r.human) return '';
      var s = N.sus[i] != null ? N.sus[i] : 50, tg = N.tag[i] || '';
      return '<div class="en-nb"><div class="en-nbh">' + avatar(p) + '<b>' + (i + 1) + ' ' + esc(nameOf(i)) + '</b><span class="en-nbt" role="group" aria-label="陣營標記">' +
        [['dawn', '晨曦'], ['night', '永夜'], ['', '未定']].map(function (t) { return '<button type="button" data-a="ntag" data-i="' + i + '" data-v="' + t[0] + '" aria-pressed="' + (tg === t[0]) + '" class="' + (t[0] || 'none') + '">' + t[1] + '</button>'; }).join('') + '</span></div>' +
        '<small class="en-player-record" data-i="' + i + '">' + playerRecord(v, i) + '</small>' +
        '<label class="en-sus"><small>懷疑度</small><input type="range" min="0" max="100" step="5" value="' + s + '" data-sus="' + i + '" aria-label="' + esc(who(i)) + ' 的懷疑度"><output>' + s + '%</output></label></div>';
    }).join('');
    return '<div class="en-book"><p class="en-disclaim">懷疑度是你自己標記的主觀懷疑程度，不代表系統提供的真實身份機率。</p>' + rows +
      '<div class="en-records" data-key="' + recordKey(v) + '">' + publicRecordsHtml(v) + '</div>' +
      '<h5>筆記</h5><textarea data-note="1" rows="3" maxlength="400" placeholder="寫下你的推理…">' + esc(N.text || '') + '</textarea></div>';
  }
  function publicRecordsHtml(v) {
    var r = S.run;
    // 投票紀錄表：誰當隊長、誰在隊上、誰投了什麼
    var H = v.history, mat = '';
    if (H.length) {
      mat = '<div class="en-mat"><table><thead><tr><th></th>' + H.map(function (h) { return '<th class="' + (h.approved ? 'ok' : 'bad') + '">' + (h.q + 1) + '-' + h.a + '</th>'; }).join('') + '</tr></thead><tbody>' +
        r.seats.map(function (p, i) {
          return '<tr><th>' + (i + 1) + '</th>' + H.map(function (h) {
            var on = h.team.indexOf(i) >= 0, ld = h.leader === i, vt = h.votes ? h.votes[i] : null;
            return '<td class="' + (on ? 'on ' : '') + (vt === true ? 'y' : vt === false ? 'n' : 'u') + '">' + (ld ? '♛' : '') + (vt === true ? '✓' : vt === false ? '✕' : '·') + '</td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody></table></div><p class="en-note">✓ 贊成　✕ 反對　· 匿名　♛ 隊長　底色＝在隊伍裡。欄位上方是「星燈-提案次數」，綠色通過、紅色否決。</p>';
    }
    var res = v.results.length ? '<div class="en-resl">' + v.results.map(function (x) { return '<span class="' + (x.ok ? 'ok' : 'bad') + '"><b>' + (x.q + 1) + '</b>' + x.team.map(function (t) { return t + 1; }).join('・') + '<em>' + (x.fails ? x.fails + ' 失敗' : '全成功') + '</em></span>'; }).join('') + '</div>' : '';
    return (res ? '<h5>星燈結果</h5>' + res : '') + (mat ? '<h5>投票紀錄</h5>' + mat : '');
  }
  function meHtml() {
    var r = S.run, v = dv(), A = ART();
    if (!v.me) {
      if (!r.spectate) return '';
      return '<div class="en-mini"><b>觀戰中</b><p>你沒有座位，看不到任何秘密情報。打開「上帝視角」會在座位下方顯示所有身份——你不參與這局，所以不影響公平。</p></div>';
    }
    var Ro = E.ROLES[v.me.role], H = v.me.herald;
    return '<div class="en-meinfo"><button type="button" class="en-mecard" data-a="mycard" aria-label="看大張的身份牌">' + (A ? A.identity(v.me.role, SET.theme) : '') + '</button><div><small class="' + Ro.side + '">' + Ro.code + '・' + (Ro.side === 'dawn' ? '晨曦陣營' : '永夜陣營') + '・' + esc(Ro.tag) + '</small><b>' + esc(Ro.zh) + '</b><p>' + esc(Ro.brief) + '</p>' +
      '<ul>' + intelLines(v).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
      (H && H.used ? '<p class="en-tagline">' + ic('eye') + '查驗結果：' + esc(who(H.target)) + ' 屬於' + (H.side === 'night' ? '永夜' : '晨曦') + '</p>' : '') +
      (v.me.hints && v.me.hints.length ? '<p class="en-tagline">' + ic('moon') + '同伴建議：' + esc(v.me.hints.map(function (x) { return tagOf(x.seat) + '→' + tagOf(x.target); }).join('、')) + '</p>' : '') +
      '<p class="en-note">' + (v.me.side === 'dawn' ? '晨曦勝利：點亮三盞星燈，而且裁決者沒有指認出預言者。' : '永夜勝利：三盞星燈熄滅、同一座星燈否決五次，或在最後裁決中指認出預言者。') + '</p></div></div>';
  }
  function ruleHtml() {
    var v = dv(), ev = v.event;
    return '<div class="en-mini">' + (ev ? '<div class="en-le"><em>' + ev.code + '</em><b>' + esc(ev.name) + '</b><span>' + esc(ev.text) + '</span>' + (ev.oracle ? '<i>神諭：「' + esc(ev.oracle) + '」</i>' : '') + (ev.duel ? '<i>密會：' + esc(ev.duel.map(who).join(' 與 ')) + '</i>' : '') + '</div>' : '') +
      '<b>本局</b><p>' + esc(E.MODES[v.mode].zh) + '・' + v.n + ' 人：晨曦 ' + v.split[0] + '、永夜 ' + v.split[1] + '。遠征人數 ' + v.sizes.map(function (z, q) { return z + (q === v.twoFail ? '＊' : ''); }).join('・') + (v.twoFail >= 0 ? '（＊需要兩張失敗才熄滅）' : '') + '。</p>' +
      '<b>流程</b><ol>' + FLOW.slice(2, 8).map(function (f) { return '<li><b>' + f[0] + '</b>：' + f[1] + '</li>'; }).join('') + '</ol>' +
      '<b>身份</b><ul>' + Object.keys(v.inGame).map(function (k) { var Ro = E.ROLES[k]; return '<li><i class="' + Ro.side + '">' + esc(Ro.zh) + (v.inGame[k] > 1 ? '×' + v.inGame[k] : '') + '</i>：' + esc(Ro.brief) + '</li>'; }).join('') + '</ul></div>';
  }

  // ═════════════════════════ 事件動畫 ═════════════════════════
  var STORY = [
    { t: '第一章・迷霧森林', x: '你們穿過結霜的林間小徑。樹根下埋著一盞沒有火的銀燈，霧裡有人輕聲唸著謎語。' },
    { t: '第二章・倒影宮殿', x: '宮殿裡的每一面鏡子都慢了半拍。你看見自己的倒影，比你先一步轉身。' },
    { t: '第三章・沉眠教堂', x: '湖水退去的那一刻，沉在湖底的鐘響了。祭壇上的燈芯還留著餘溫。' },
    { t: '第四章・失序鐘塔', x: '齒輪倒著轉，時間在塔裡打了結。每一次發言，好像都多出了幾秒。' },
    { t: '終章・永夜王座', x: '王座前只剩最後一盞燈。黎明或永夜，都在這張圓桌上決定。' }
  ];
  var ENDINGS = {
    perfect: ['晨光滿城', '五座星燈之中，沒有一座落入黑夜。王城迎來千年來最完整的黎明。'],
    dawn: ['黎明歸來', '星燈重新照亮王城。雖然付出了代價，黎明終究回來了。'],
    scarred: ['殘燈破曉', '兩座星燈永遠熄滅了。晨曦帶著傷痕，換來了天亮。'],
    verdict: ['黑月逆轉', '就在黎明前一刻，終幕裁決者指認出星之預言者。黑夜吞沒了最後的光。'],
    fails: ['永夜降臨', '三座星燈相繼熄滅，王國沉入永恆的黑夜。'],
    rejects: ['圓桌崩解', '契約一再被撕碎，旅人們彼此猜忌，圓桌在沉默中崩解。']
  };
  var WHY = { lamps: '三盞星燈點亮', fails: '三盞星燈熄滅', rejects: '同一座星燈連續否決五次', verdict: '最後裁決指認出星之預言者' };
  var CROWN_WHY = { event: '王冠易主', pass: '否決之後，王冠順延', yield: '圓桌裂痕，王冠順延', quest: '新的星燈' };

  function rawWait(ms) { return new Promise(function (res) { var r = S.run; if (!r || !ms) return res(); var t = setTimeout(function () { var i = r.timers.indexOf(t); if (i >= 0) r.timers.splice(i, 1); res(); }, ms); r.timers.push(t); }); }
  function banner(title, sub) {
    var host = $('.en-fxhost'); if (!host || fxMode() === 'off') return;
    var el = document.createElement('div'); el.className = 'en-banner';
    el.innerHTML = '<b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '');
    host.appendChild(el); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1800);
  }
  var bubN = 0;
  function bubble(i, text, kind, keep) {
    var r = S.run; if (!r) return;
    if (!keep) r.bub = {};
    r.bub[i] = { id: 'b' + (++bubN), n: bubN, text: text, kind: kind || '' };
    var ks = Object.keys(r.bub); if (ks.length > 2) { ks.sort(function (a, b) { return r.bub[a].n - r.bub[b].n; }); delete r.bub[ks[0]]; }
    renderSeats();
  }

  function animate(e) {
    var r = S.run; if (!r) return null;
    switch (e.t) {
      case 'quest': return aQuest(e);
      case 'event': return aEvent(e);
      case 'crown': return aCrown(e);
      case 'letter': logLine({ k: 'sys', text: '遺失的信件：「' + e.text + '」——' + who(e.seat) + '，第 ' + (e.from + 1) + ' 座星燈', tone: 'gold' }); sfx('page'); stamp('遺失的信件', 'info'); return wait(1000);
      case 'recall': logLine({ k: 'sys', text: '命運迴廊：第 ' + (e.from + 1) + ' 座星燈由 ' + teamStr(e.team) + ' 出發，' + (e.ok ? '點亮了星燈。' : '出現 ' + e.fails + ' 張失敗。'), tone: 'gold' }); sfx('page'); return wait(800);
      case 'replay':
        var yes = [], no = []; Object.keys(e.votes || {}).forEach(function (k) { (e.votes[k] ? yes : no).push(+k); });
        logLine({ k: 'sys', text: '星光指引：重播第 ' + (e.from + 1) + ' 座星燈第 ' + e.attempt + ' 次提案（隊長 ' + tagOf(e.leader) + '，隊伍 ' + e.team.map(tagOf).join('、') + '）——贊成 ' + (yes.map(tagOf).join('、') || '無') + '；反對 ' + (no.map(tagOf).join('、') || '無') + '。', tone: 'gold' });
        r.vshow = Object.assign({}, e.votes); renderSeats(); sfx('page'); return wait(1600).then(function () { if (S.run === r) { r.vshow = null; renderSeats(); } });
      case 'pick': return aPick(e);
      case 'half': logLine({ k: 'sys', text: who(e.by) + ' 選了 ' + teamStr(e.chosen) + '，換副隊長選剩下的人。' }); sfx('toggle'); renderAll(); return wait(700);
      case 'team': logLine({ k: 'sys', text: who(e.by) + ' 提出隊伍：' + teamStr(e.team) + '。' }); sfx('toggle', { gain: 0.8 }); renderAll(); return wait(850);
      case 'torn': logLine({ k: 'sys', text: '破碎契約：第一份名單被撕毀了，要重新挑選（不能和這份一樣）。', tone: 'bad' }); sfx('page'); stamp('契約撕毀', 'bad'); renderAll(); return wait(1100);
      case 'yield': logLine({ k: 'sys', text: who(e.seat) + ' 放棄了這次組隊權（不算否決）。' }); stamp('放棄組隊權', 'info'); return wait(800);
      case 'phase': return aPhase(e);
      case 'turn': if (e.seat !== r.human) sfx('cue', { gain: 0.3 }); renderAll(); return null;
      case 'say': return aSay(e);
      case 'freeEnd': logLine({ k: 'sys', text: e.why === 'used' ? '大家都說完了。' : '補充發言結束。', tone: 'dim' }); r.bub = {}; renderAll(); return wait(300);
      case 'voted': addVoteCard(e.seat, e.approve); sfx('card-drop', { gain: 0.5, pitch: 0.9 + Math.random() * 0.2 }); renderAll(); return wait(e.late ? 60 : 170);
      case 'tally': return aTally(e);
      case 'rejected': return aRejected(e);
      case 'played': addQuestCard(e.seat, dv().play ? dv().play.team.length : 1); sfx('quest-card', { gain: 0.7 }); renderAll(); return wait(e.late ? 80 : 280);
      case 'result': return aResult(e);
      case 'unveil':
        e.list.forEach(function (u) { var y = []; Object.keys(u.votes).forEach(function (k) { if (u.votes[k]) y.push(+k); }); logLine({ k: 'sys', text: '迷霧散去：第 ' + u.attempt + ' 次提案的贊成者是 ' + (y.map(tagOf).join('、') || '無') + '。', tone: 'gold' }); });
        return wait(500);
      case 'marked': case 'noted': renderAll(); return null;
      case 'marks': return aMarks(e);
      case 'notesDone': logLine({ k: 'sys', text: '每個人都寫下了月下獨白，賽後復盤時公開。', tone: 'dim' }); return wait(400);
      case 'checked': return aChecked(e);
      case 'judge': return aJudge(e);
      case 'hint': if (e.target != null) logLine({ k: 'sys', text: '（只有永夜同伴看得到）' + who(e.seat) + ' 建議指認 ' + who(e.target) + '。', tone: 'night' }); renderAll(); return null;
      case 'verdict': return aVerdict(e);
      case 'over': return aOver(e);
    }
    return null;
  }
  function aQuest(e) {
    var r = S.run;
    r.vshow = null; r.mshow = null; r.bub = {};
    clearCards('.en-vcard'); clearCards('.en-qcard');
    logLine({ k: 'round', q: e.q, text: e.name + '・遠征 ' + e.need + ' 人' + (e.fails > 1 ? '・需要兩張失敗' : '') });
    renderAll(); sfx('bell', { pitch: 0.75 });
    if (r.s.mode === 'story') return chapter(e.q);
    banner('第 ' + (e.q + 1) + ' 座星燈', e.name);
    return wait(1200);
  }
  function chapter(q) {
    var r = S.run, C = STORY[q] || STORY[0];
    openOverlay('<button type="button" class="en-chapter" data-a="chapterx"><p class="en-kicker">CHAPTER ' + (q + 1) + '</p><h2>' + esc(C.t) + '</h2><p class="en-ctext">' + esc(E.QUESTS[q].text) + '</p><p class="en-explore">' + esc(C.x) + '</p><small>點一下繼續</small></button>');
    sfx('page');
    r.chapterOpen = true;
    return new Promise(function (res) {
      var done = r.chapterDone = function () { if (!r.chapterOpen) return; r.chapterOpen = false; r.chapterDone = null; closeOverlay(); res(); };
      wait(4800).then(done);
    });
  }
  function aEvent(e) {
    var A = ART(), extra = e.oracle ? '神諭：「' + e.oracle + '」' : e.duel ? '密會：' + e.duel.map(who).join(' 與 ') : '';
    logLine({ k: 'event', code: e.code, name: e.name, text: e.text, extra: extra });
    sfx('event');
    var mini = $('.en-evmini'); renderEvMini(dv()); if (mini) mini.classList.add('pending');
    var html = ''; try { html = A ? A.event({ code: e.code, name: e.name, text: e.text }, SET.theme) : ''; } catch (x) { html = ''; }
    return fx('event', { html: html, to: mini && !mini.hidden ? mini : null }).then(function () {
      if (mini) mini.classList.remove('pending');
      if (e.oracle) toast('神諭：「' + e.oracle + '」', 3600);
    });
  }
  function aCrown(e) {
    var r = S.run, from = r.crownAt != null ? r.crownAt : e.seat, st = $('.en-stage');
    r.crownAt = e.seat;
    logLine({ k: 'sys', text: (CROWN_WHY[e.why] || '王冠移動') + '：王冠交給 ' + who(e.seat) + '。', tone: 'dim' });
    if (from === e.seat) { renderAll(); return null; }
    sfx('crown'); if (st) st.classList.add('crowning');
    return fx('crown', { from: avEl(from), to: avEl(e.seat) }).then(function () { if (st) st.classList.remove('crowning'); renderAll(); });
  }
  function aPick(e) {
    var r = S.run, first = r.crownAt == null, st = $('.en-stage'), p = null;
    r.sel = []; r.checking = false; r.vshow = null; r.mshow = null; r.bub = {};
    clearCards('.en-vcard');
    if (first) { r.crownAt = e.leader; sfx('crown'); if (st) st.classList.add('crowning'); p = fx('crown', { from: $('.en-center'), to: avEl(e.leader) }); }
    if (e.co >= 0 && e.by === e.leader) logLine({ k: 'sys', text: '雙重王冠：' + who(e.leader) + ' 與 ' + who(e.co) + ' 各選一半隊員。' });
    else if (e.attempt > 1 && e.by === e.leader) logLine({ k: 'sys', text: '第 ' + e.attempt + ' 次提案：' + who(e.leader) + ' 挑選 ' + e.need + ' 位隊員。', tone: 'dim' });
    else if (first) logLine({ k: 'sys', text: '王冠落在 ' + who(e.leader) + ' 手上：挑選 ' + e.need + ' 位隊員。', tone: 'dim' });
    return Promise.resolve(p).then(function () { if (st) st.classList.remove('crowning'); renderAll(); return wait(250); });
  }
  function aPhase(e) {
    var r = S.run;
    if (e.phase === 'speak') {
      var L = { echo: '星燈共鳴：每人追加一句簡短發言。', duel: '王城密會：' + (e.duel ? e.duel.map(who).join(' 與 ') : '兩位玩家') + ' 在投票前公開辯論。', reason: '無聲契約：開票之後，依序說明投票理由。', final: '最後曙光：出發前，每位隊員做最終陳述。' };
      if (L[e.ctx]) { var c = (CTX_ZH[e.ctx] || '').split('・'); logLine({ k: 'sys', text: L[e.ctx], tone: 'gold' }); banner(c[0], c[1] || ''); return wait(800); }
      renderAll(); return wait(150);
    }
    if (e.phase === 'free') { logLine({ k: 'sys', text: '補充發言：每人還可以說 ' + e.quota + ' 次' + (e.debate ? '（無眠之夜・自由辯論）' : '') + '，想說就說。', tone: 'dim' }); renderAll(); return wait(200); }
    if (e.phase === 'vote') { r.bub = {}; renderAll(); sfx('cue', { gain: 0.6 }); banner('契約・全員投票', '隊伍：' + teamStr(e.team)); return wait(950); }
    if (e.phase === 'quest') { clearCards('.en-vcard'); r.vshow = null; r.bub = {}; renderAll(); sfx('card-rub', { gain: 0.5 }); banner('遠征・秘密任務', teamStr(e.team)); return wait(1000); }
    if (e.phase === 'mark') { var tr = e.kind === 'trust'; logLine({ k: 'sys', text: (tr ? '群星見證' : '黑月審判') + '：每個人公開指出一位' + (tr ? '信任' : '懷疑') + '的對象。', tone: 'gold' }); banner(tr ? '群星見證' : '黑月審判', '每個人公開指出一位' + (tr ? '信任' : '懷疑') + '的對象'); renderAll(); return wait(950); }
    if (e.phase === 'note') { banner('月下獨白', '每個人寫下一條私人推理筆記'); renderAll(); return wait(900); }
    return null;
  }
  function aSay(e) {
    var r = S.run, p = r.seats[e.seat], me = e.seat === r.human;
    if (e.silent) { bubble(e.seat, e.timeout ? '（時間到，沒有發言）' : '（沉默）', 'silent'); logLine({ k: 'say', seat: e.seat, silent: true, ctx: e.ctx }); return wait(me ? 250 : 700); }
    var free = e.ctx === 'free';
    bubble(e.seat, e.text, free ? 'free' : '', free);
    logLine({ k: 'say', seat: e.seat, text: e.text, ctx: e.ctx });
    if (me) return wait(400);
    var read = clamp(700 + e.text.length * 60, 1100, 4200);
    return Promise.all([wait(read * 0.6), say(e.text, p)]).then(function () { return wait(read * 0.12); });
  }
  function aTally(e) {
    var r = S.run, sync = fxMode() === 'off' ? 0 : 850;
    if (e._re) $$('.en-vcard').forEach(function (el) { el.classList.remove('flip', 'yes', 'no'); });
    sfx('drum');
    if (!e.votes) gatherVoteCards([e.approve, e.reject], sync ? 400 : 0);
    return rawWait(sync).then(function () {
      if (S.run !== r) return null;
      if (e.votes) flipVoteCards(e.votes); else $$('.en-vcard').forEach(function (el) { el.classList.add('flip'); });
      sfx(e.approved ? 'approve' : 'reject', { gain: 0.8 });
      r.vshow = e.votes ? Object.assign({}, e.votes) : null;
      renderSeats();
      stamp((e.approved ? '契約成立' : '契約否決') + '　' + e.approve + '：' + e.reject, e.approved ? 'good' : 'bad');
      logLine({ k: 'tally', a: e.attempt, leader: dv().leader, team: e.team, approve: e.approve, reject: e.reject, approved: e.approved, anon: !!e.anon, votes: e.votes });
      e._fin = 1;
      return wait(1900);
    });
  }
  function aRejected(e) {
    var r = S.run;
    renderTrack(dv());
    stamp('第 ' + e.attempt + ' 次否決', 'bad');
    logLine({ k: 'sys', text: '第 ' + e.attempt + ' 次提案被否決。' + (e.last ? '' : e.attempt >= 4 ? '再否決一次，永夜就贏了。' : ''), tone: e.attempt >= 4 ? 'bad' : 'dim' });
    if (e.attempt >= 4 && !e.last) sfx('warn');
    clearCards('.en-vcard');
    return wait(900).then(function () { if (S.run === r) { r.vshow = null; renderSeats(); } });
  }
  function aResult(e) {
    var r = S.run, A = ART(), st = $('.en-stage'), els = $$('.en-qcard:not(.out)');
    if (els.length !== e.cards.length) { clearCards('.en-qcard'); e.team.forEach(function (i) { addQuestCard(i, e.team.length); }); els = $$('.en-qcard:not(.out)'); }
    if (e._re) els.forEach(function (el) { el.classList.remove('flip', 'yes', 'no'); });
    if (st) st.classList.add('reveal');
    var m = els.length, anim = fxMode() !== 'off', gap = anim ? 430 : 0;
    // 先收成一疊、再隨機攤開：翻開的順序和誰交的牌無關（只公布成功與失敗的張數）
    var p = wait(anim ? 250 : 0).then(function () {
      if (S.run !== r) return null;
      if (anim) { var c = slotXY((m - 1) / 2, m); els.forEach(function (el) { el.classList.add('mid'); el.setAttribute('data-k', String((m - 1) / 2)); el.style.left = c.x.toFixed(2) + '%'; el.style.top = c.y.toFixed(2) + '%'; }); sfx('card-rub', { gain: 0.5 }); }
      return wait(anim ? 430 : 0);
    }).then(function () {
      if (S.run !== r) return null;
      var order = shuffled(els.map(function (x, k) { return k; }));
      els.forEach(function (el, j) { el.setAttribute('data-k', order[j]); placeSlot(el, order[j], m); });
      els = els.slice().sort(function (a, b) { return +a.getAttribute('data-k') - +b.getAttribute('data-k'); });
      els.forEach(function (el, k) { var f = el.querySelector('.f'); try { if (f) f.innerHTML = A ? A.quest(!!e.cards[k], SET.theme) : ''; } catch (x) { /* 略過 */ } el.classList.add(e.cards[k] ? 'yes' : 'no'); });
      return wait(anim ? 560 : 0);
    }).then(function () {
      var q = Promise.resolve();
      els.forEach(function (el, k) { q = q.then(function () { if (S.run !== r) return null; el.classList.add('flip'); sfx(e.cards[k] ? 'reveal' : 'hammer', { gain: e.cards[k] ? 0.55 : 0.8 }); return wait(gap); }); });
      return q;
    });
    return p.then(function () {
      if (S.run !== r) return null;
      renderLamps();
      sfx(e.ok ? 'choir' : 'low-bell'); if (!e.ok) sfx('fog', { gain: 0.6 });
      stamp(e.ok ? '星燈點亮' : '星燈熄滅', e.ok ? 'good' : 'bad');
      logLine({ k: 'result', ok: e.ok, fails: e.fails, team: e.team, q: e.q });
      e._fin = 1;
      return fx('lamp', { at: lampEl(e.q), ok: e.ok });
    }).then(function () {
      if (S.run !== r) return null;
      if (st) st.classList.remove('reveal');
      clearCards('.en-qcard'); renderAll();
      return wait(350);
    });
  }
  function aMarks(e) {
    var r = S.run, cnt = { kind: e.kind }, tr = e.kind === 'trust';
    e.list.forEach(function (m) { cnt[m.target] = (cnt[m.target] || 0) + 1; });
    r.mshow = cnt; renderSeats();
    sfx('bell', { pitch: 0.8 }); stamp(tr ? '群星見證' : '黑月審判', tr ? 'good' : 'bad');
    logLine({ k: 'sys', text: (tr ? '群星見證・信任：' : '黑月審判・懷疑：') + (e.list.length ? e.list.map(function (m) { return tagOf(m.seat) + '→' + tagOf(m.target); }).join('　') : '沒有人指出任何人'), tone: tr ? 'good' : 'bad' });
    return wait(1700);
  }
  function aChecked(e) {
    var r = S.run;
    if (e.target == null) { logLine({ k: 'sys', text: '黎明信使在暗處查驗了一位旅人。', tone: 'dim' }); sfx('page', { gain: 0.5 }); return null; }
    var mine = e.seat === r.human, side = e.side === 'night' ? '永夜' : '晨曦';
    logLine({ k: 'sys', text: (mine ? '（只有你看得到）' : '（上帝視角）' + who(e.seat) + ' ') + '查驗：' + who(e.target) + ' 屬於' + side + '。', tone: e.side === 'night' ? 'night' : 'good' });
    sfx('reveal');
    if (!mine) return null;
    toast(who(e.target) + ' 屬於' + side, 3400);
    renderAll(); if (r.tab === 'me') renderPanel();
    return fx('identity', { faction: e.side, at: avEl(e.target) });
  }
  function aJudge(e) {
    banner('終幕・最後裁決', '裁決者 ' + who(e.seat));
    logLine({ k: 'sys', text: '晨曦點亮了三盞星燈。終幕裁決者現身：' + who(e.seat) + '。裁決者還有一次機會，指認誰是星之預言者。', tone: 'night' });
    sfx('pendulum'); renderAll();
    return fx('judgment', { at: avEl(e.seat) });
  }
  function aVerdict(e) {
    var r = S.run;
    sfx('hammer'); stamp('指認 ' + tagOf(e.target), 'info');
    logLine({ k: 'sys', text: who(e.judge) + ' 指認 ' + who(e.target) + ' 是星之預言者。', tone: 'night' });
    r.sel = [e.target]; renderSeats();
    return wait(1300).then(function () {
      if (S.run !== r) return null;
      r.sel = [];
      logLine({ k: 'sys', text: e.ok ? '猜中了。' + who(e.target) + ' 正是星之預言者——永夜逆轉。' : '猜錯了。真正的星之預言者是 ' + who(e.prophet) + '。', tone: e.ok ? 'bad' : 'good' });
      sfx('reveal');
      return fx('identity', { faction: 'dawn', at: avEl(e.prophet) });
    });
  }
  function aOver(e) {
    var r = S.run;
    r.vshow = null; r.bub = {}; r.mshow = null; r.sel = []; stopTimer();
    var vd = r.s.verdict;
    logLine({ k: 'sys', text: (e.winner === 'dawn' ? '晨曦勝利：' : '永夜勝利：') + (e.why === 'lamps' && vd ? '三盞星燈點亮，裁決者沒有猜中' : WHY[e.why] || ''), tone: e.winner === 'dawn' ? 'good' : 'bad' });
    renderAll(); renderLamps();
    sfx('card-rub');
    revealICards(fxMode() === 'off' ? 0 : 120);
    return wait(r.seats.length * 120 + 700).then(function () {
      if (S.run !== r) return null;
      sfx(e.winner === 'dawn' ? 'dawn' : 'night');
      return fx('win', { side: e.winner, host: root });
    });
  }

  // ═════════════════════════ 結算 ═════════════════════════
  function voteGood(h, i, side, sides) { var dirty = h.team.some(function (j) { return sides[j] === 'night'; }); return !!h.votes[i] === (side === 'dawn' ? !dirty : dirty); }
  function rate(r, rev) {
    var s = r.s, me = r.human, side = rev.sides[me], sc = s.winner === side ? 40 : 12, parts = [];
    var good = 0, tot = 0;
    s.history.forEach(function (h) { tot++; if (voteGood(h, me, side, rev.sides)) good++; });
    var va = tot ? good / tot : 0.5; sc += Math.round(va * 30); parts.push(['投票判斷', tot ? good + '／' + tot : '—']);
    var ok = 0, marked = 0;
    for (var i = 0; i < s.n; i++) if (i !== me && r.notes.tag[i]) { marked++; if (r.notes.tag[i] === rev.sides[i]) ok++; }
    sc += Math.round(ok / Math.max(1, s.n - 1) * 20); parts.push(['手帳命中', marked ? ok + '／' + (s.n - 1) : '沒有標記']);
    var role = rev.roles[me], bonus = 0, note = '';
    if (role === 'prophet' && s.winner === 'dawn') { bonus = 10; note = '藏好了星之預言者'; }
    if (role === 'judge' && s.why === 'verdict') { bonus = 10; note = '終幕逆轉'; }
    if (side === 'night') { var f = 0; s.results.forEach(function (x) { if (x.plays[me] === false) f++; }); if (f && !bonus) { bonus = 6; note = '交出 ' + f + ' 張失敗'; } }
    sc = clamp(sc + bonus, 0, 100); if (note) parts.push(['身份表現', note]);
    return { score: sc, grade: sc >= 85 ? 'S' : sc >= 72 ? 'A' : sc >= 58 ? 'B' : sc >= 42 ? 'C' : 'D', parts: parts };
  }
  function pickMvp(r, rev) {
    var s = r.s, W = s.winner, best = -1, bs = -1e9, why = '';
    for (var i = 0; i < s.n; i++) {
      if (rev.sides[i] !== W) continue;
      var sc = 0, w = '', good = 0, tot = 0, role = rev.roles[i];
      s.history.forEach(function (h) { tot++; if (voteGood(h, i, W, rev.sides)) good++; });
      sc += tot ? good / tot * 50 : 25;
      if (W === 'dawn' && role === 'prophet') { sc += 30; w = '藏住了星之預言者的身份，一路把晨曦帶到黎明'; }
      if (W === 'night' && role === 'judge' && s.why === 'verdict') { sc += 60; w = '在最後裁決中認出了星之預言者'; }
      if (W === 'night') { var f = 0; s.results.forEach(function (x) { if (x.plays[i] === false) f++; }); sc += f * 15; if (f && !w) w = '在遠征中交出 ' + f + ' 張失敗，卻沒有被揪出來'; }
      if (W === 'dawn') { var led = s.results.filter(function (x) { return x.ok && x.leader === i; }).length; sc += led * 10; if (led && !w) w = '帶領 ' + led + ' 支隊伍點亮星燈'; }
      if (!w) w = W === 'dawn' ? '投票判斷精準（' + good + '／' + tot + '）' : '每一票都投在關鍵的地方';
      sc += (i * 7 % 3) * 0.01;
      if (sc > bs) { bs = sc; best = i; why = w; }
    }
    return { seat: best, why: why };
  }
  function snapSusp() {
    var r = S.run; if (!r || r.human < 0 || r.s.phase === 'over' || r.s.sides[r.human] !== 'night') return;
    var c = 0, d = 0, nm = names();
    for (var i = 0; i < r.s.n; i++) {
      if (i === r.human || r.s.sides[i] !== 'dawn') continue;
      d++; try { if (AI.think(vOf(i), profOf(i), nm).p[r.human] > 0.5) c++; } catch (e) { /* 略過 */ }
    }
    r.susp = c; r.suspOf = d;
  }
  function snapSums() {
    var r = S.run; if (!r || r.s.phase === 'over') return;
    var q = r.s.q, nm = names(), out = [];
    for (var i = 0; i < r.s.n; i++) { if (i === r.human) continue; try { out.push({ seat: i, text: AI.summary(vOf(i), profOf(i), nm) }); } catch (e) { /* 略過 */ } }
    r.sums[q] = out;
  }
  function giveAch(r, rev, res) {
    var got = [], me = r.human, s = r.s;
    function give(id) { if (!ST.ach[id]) { ST.ach[id] = Date.now(); got.push(id); } }
    if (ST.games >= 1) give('first');
    if (ST.dawnWins >= 10) give('dawn10');
    if (ST.nightWins >= 10) give('night10');
    if (ST.games >= 100) give('legend');
    if (res.win && res.side === 'night' && r.suspOf && r.susp * 2 < r.suspOf) give('mask');
    var all = true; for (var i = 0; i < s.n; i++) if (i !== me && r.notes.tag[i] !== rev.sides[i]) { all = false; break; }
    if (all) give('eyes');
    if (res.win && res.role === 'prophet' && (!s.verdict || s.verdict.target !== me)) give('silent');
    if (res.win && res.side === 'night' && s.why === 'verdict') give('verdict');
    return got;
  }
  function finish() {
    var r = S.run; if (!r || r.done) return;
    r.done = true; stopTimer(); stopSay();
    var s = r.s, rev = E.reveal(s), me = r.human, nm = names(), v = E.view(s, me);
    var res = { t: Date.now(), mode: s.mode, n: s.n, winner: s.winner, why: s.why, ending: s.ending, lit: v.lit, broken: v.broken, dur: Date.now() - r.t0, spectate: r.spectate, ranked: !!r.ranked, ach: [] };
    if (me >= 0) {
      var role = s.roles[me], side = s.sides[me], win = side === s.winner, g = rate(r, rev);
      res.role = role; res.side = side; res.win = win; res.rating = g.grade; res.score = g.score; res.parts = g.parts;
      ST.games++;
      if (win) { ST.wins++; if (side === 'dawn') ST.dawnWins++; else ST.nightWins++; ST.streak = (ST.streak || 0) + 1; ST.best = Math.max(ST.best || 0, ST.streak); } else ST.streak = 0;
      var br = ST.byRole[role] || [0, 0]; br[0]++; if (win) br[1]++; ST.byRole[role] = br;
      ST.ratings[g.grade] = (ST.ratings[g.grade] || 0) + 1;
      res.ach = giveAch(r, rev, res);
      if (r.ranked) {
        var d = (win ? 20 : -12) + ({ S: 10, A: 6, B: 3, C: 0, D: -3 })[g.grade];
        RANK.pts = Math.max(0, RANK.pts + d); RANK.games++; if (win) RANK.wins++; RANK.peak = Math.max(RANK.peak, RANK.pts);
        RANK.log.unshift({ t: Date.now(), d: d, pts: RANK.pts, win: win, role: role, rating: g.grade }); RANK.log = RANK.log.slice(0, 40); saveRank();
        res.rankD = d; res.rankPts = RANK.pts;
      }
      saveSt();
      HIST.unshift({ t: res.t, mode: s.mode, n: s.n, role: role, win: win, lit: v.lit, dur: res.dur, rating: g.grade }); HIST = HIST.slice(0, 60); ls('warmth.eternal.history', HIST);
    }
    res.mvp = pickMvp(r, rev);
    S.last = { res: res, run: r, view: v, rev: rev, names: nm };
    endRun();
    S.screen = 'result'; draw();
    if (res.ach.length) setTimeout(function () { sfx('choir', { gain: 0.5 }); toast('解鎖成就：' + res.ach.map(function (id) { return ACH.filter(function (a) { return a.id === id; })[0].name; }).join('、'), 3600); }, 900);
  }
  function lastWho(L, i) { return (i + 1) + '號 ' + (i === L.run.human ? '你' : L.run.seats[i].name); }
  function resultHtml() {
    var L = S.last; if (!L) { S.screen = 'lobby'; return lobbyHtml(); }
    var res = L.res, r = L.run, rev = L.rev, A = ART(), dawn = res.winner === 'dawn', EN = ENDINGS[res.ending] || ENDINGS[dawn ? 'dawn' : 'fails'];
    var head = '<header class="en-rhead"><p class="en-kicker">' + (dawn ? 'DAWN VICTORY' : 'ETERNAL NIGHT') + '</p><h1>' + (dawn ? '晨曦降臨' : '永夜降臨') + '</h1>' +
      (res.spectate ? '<p>觀戰結束</p>' : '<p class="' + (res.win ? 'win' : 'lose') + '">' + (res.win ? '你的陣營獲勝' : '你的陣營落敗') + '・你是' + esc(E.ROLES[res.role].zh) + '</p>') +
      '<div class="en-ending"><b>' + EN[0] + '</b><span>' + EN[1] + '</span></div></header>';
    var kp = '<div class="en-kpis"><div><small>任務成功</small><b>' + res.lit + '/5</b></div><div><small>遊戲時間</small><b>' + fmtDur(res.dur) + '</b></div>' +
      (res.rating ? '<div><small>推理評級</small><b class="grade">' + res.rating + '</b></div>' : '<div><small>結局</small><b>' + EN[0] + '</b></div>') +
      (res.rankD != null ? '<div><small>排位 ' + res.rankPts + '</small><b>' + (res.rankD >= 0 ? '+' : '') + res.rankD + '</b></div>' : '') + '</div>';
    var parts = res.parts ? '<div class="en-parts">' + res.parts.map(function (p) { return '<span><small>' + p[0] + '</small><b>' + esc(p[1]) + '</b></span>'; }).join('') + '</div>' : '';
    var mv = res.mvp && res.mvp.seat >= 0 ? '<div class="en-rmvp">' + avatar(res.mvp.seat === r.human ? { kind: 'me', name: '你' } : r.seats[res.mvp.seat]) + '<span><small>本局最佳玩家</small><b>' + esc(lastWho(L, res.mvp.seat)) + '<em>' + esc(E.ROLES[rev.roles[res.mvp.seat]].zh) + '</em></b><i>' + esc(res.mvp.why) + '</i></span></div>' : '';
    var cards = '<div class="en-rcards">' + r.seats.map(function (p, i) {
      var role = rev.roles[i], Ro = E.ROLES[role], win = rev.sides[i] === res.winner;
      return '<div class="en-rc ' + Ro.side + (win ? ' win' : '') + (i === r.human ? ' me' : '') + '"><div class="en-rcard">' + (A ? A.identity(role, SET.theme) : '') + '</div>' + avatar(i === r.human ? { kind: 'me', name: '你' } : p) + '<b>' + esc(lastWho(L, i)) + '</b><small>' + esc(Ro.zh) + '</small>' + (res.mvp && res.mvp.seat === i ? '<i class="en-mvp">MVP</i>' : '') + '</div>';
    }).join('') + '</div>';
    var ach = res.ach.length ? '<div class="en-newach">' + res.ach.map(function (id) { var a = ACH.filter(function (x) { return x.id === id; })[0]; return '<span><i>' + ic(a.icon) + '</i><b>' + a.name + '</b><small>' + a.note + '</small></span>'; }).join('') + '</div>' : '';
    return '<div class="en-result en-scroll ' + (dawn ? 'side-dawn' : 'side-night') + '"><div class="en-rwrap">' + head + kp + parts + mv + ach + cards +
      '<div class="en-ract"><button type="button" class="en-btn gold" data-a="review">' + ic('scroll') + '賽後復盤</button><button type="button" class="en-btn" data-a="again">' + ic('again') + (res.ranked ? '再排一場' : '再來一局') + '</button>' +
      '<button type="button" class="en-btn" data-a="home">' + ic('home') + '回大廳</button><button type="button" class="en-btn" data-a="exit">' + ic('door') + '回俱樂部</button></div></div></div>';
  }
  function turning(L) {
    var r = L.run, s = r.s, rev = L.rev, o = [], nm = function (i) { return lastWho(L, i); };
    s.results.forEach(function (x) {
      var fails = Object.keys(x.plays).filter(function (k) { return x.plays[k] === false; }).map(Number);
      var hid = x.team.filter(function (j) { return rev.sides[j] === 'night'; });
      if (!x.ok) o.push({ q: x.q, tone: 'bad', text: '第 ' + (x.q + 1) + ' 座星燈熄滅：' + fails.map(nm).join('、') + ' 交出了失敗牌' + (x.attempt > 1 ? '（第 ' + x.attempt + ' 次提案才出發）' : '') + '。' });
      else if (hid.length) o.push({ q: x.q, tone: 'gold', text: '第 ' + (x.q + 1) + ' 座星燈點亮，但隊伍裡藏著永夜：' + hid.map(nm).join('、') + (fails.length ? '' : ' 選擇了隱忍') + '。' });
      else o.push({ q: x.q, tone: 'good', text: '第 ' + (x.q + 1) + ' 座星燈：' + nm(x.leader) + ' 組出一支乾淨的隊伍。' });
    });
    var rej = {}; s.history.forEach(function (h) { if (!h.approved) rej[h.q] = (rej[h.q] || 0) + 1; });
    Object.keys(rej).forEach(function (q) { if (rej[q] >= 3) o.push({ q: +q - 0.5, tone: 'bad', text: '第 ' + (+q + 1) + ' 座星燈連續否決 ' + rej[q] + ' 次，圓桌氣氛緊繃。' }); });
    if (s.herald && s.herald.used) o.push({ q: s.herald.q - 0.4, tone: 'gold', text: '黎明信使 ' + nm(s.herald.seat) + ' 在第 ' + (s.herald.q + 1) + ' 座星燈查驗了 ' + nm(s.herald.target) + '（' + (s.herald.side === 'night' ? '永夜' : '晨曦') + '）。' });
    if (s.verdict) o.push({ q: 98, tone: s.verdict.ok ? 'bad' : 'good', text: '最後裁決：' + nm(s.verdict.judge) + ' 指認 ' + nm(s.verdict.target) + (s.verdict.ok ? '，猜中了星之預言者。' : '，但真正的預言者是 ' + nm(s.verdict.prophet) + '。') });
    if (s.why === 'rejects') o.push({ q: 99, tone: 'bad', text: '同一座星燈連續否決五次，圓桌崩解。' });
    // 依星燈順序排（同一座的否決與查驗排在結果前面）
    return o.map(function (x, k) { x.k = k; return x; }).sort(function (a, b) { return a.q - b.q || a.k - b.k; });
  }
  function reviewHtml() {
    var L = S.last; if (!L) { S.screen = 'lobby'; return lobbyHtml(); }
    var r = L.run, s = r.s, rev = L.rev, A = ART(), nm = function (i) { return lastWho(L, i); };
    var ids = '<div class="en-rvids">' + r.seats.map(function (p, i) { var Ro = E.ROLES[rev.roles[i]]; return '<span class="' + Ro.side + '">' + avatar(i === r.human ? { kind: 'me', name: '你' } : p) + '<b>' + esc(nm(i)) + '</b><small>' + esc(Ro.zh) + '</small></span>'; }).join('') + '</div>';
    var tp = '<ul class="en-tp">' + turning(L).map(function (x) { return '<li class="' + x.tone + '">' + esc(x.text) + '</li>'; }).join('') + '</ul>';
    var tl = '';
    for (var q = 0; q <= Math.min(4, s.q); q++) {
      var hs = s.history.filter(function (h) { return h.q === q; }), res = s.results.filter(function (x) { return x.q === q; })[0], ev = s.events.filter(function (x) { return x.q === q; })[0];
      if (!hs.length && !res) continue;
      var rows = hs.map(function (h) {
        var y = [], n = []; for (var i = 0; i < s.n; i++) (h.votes[i] ? y : n).push(i);
        return '<div class="en-rvp ' + (h.approved ? 'ok' : 'bad') + '"><b>第 ' + h.a + ' 次提案・隊長 ' + esc(nm(h.leader)) + '</b><small>隊伍：' + h.team.map(function (i) { return '<i class="' + rev.sides[i] + '">' + (i + 1) + '</i>'; }).join('') + '</small><small>贊成：' + y.map(function (i) { return '<i class="' + rev.sides[i] + '">' + (i + 1) + '</i>'; }).join('') + '　反對：' + n.map(function (i) { return '<i class="' + rev.sides[i] + '">' + (i + 1) + '</i>'; }).join('') + '</small><em>' + (h.approved ? '通過' : '否決') + ' ' + h.approve + '：' + h.reject + (h.anon ? '・匿名' : '') + '</em></div>';
      }).join('');
      var rr = res ? '<div class="en-rvr ' + (res.ok ? 'ok' : 'bad') + '">' + ic(res.ok ? 'sun' : 'moon') + '<b>' + (res.ok ? '星燈點亮' : '星燈熄滅') + '</b><small>' + res.team.map(function (i) { return '<i class="' + rev.sides[i] + (res.plays[i] === false ? ' fail' : '') + '">' + (i + 1) + (res.plays[i] === false ? '✕' : '') + '</i>'; }).join('') + '</small></div>' : '';
      var sums = (r.sums[q] || []).map(function (x) { return '<li><b>' + esc(nm(x.seat)) + '<em class="' + rev.sides[x.seat] + '">' + esc(E.ROLES[rev.roles[x.seat]].zh) + '</em></b>' + esc(x.text) + '</li>'; }).join('');
      tl += '<section class="en-rvq"><h4><em>' + (q + 1) + '</em>' + esc(E.QUESTS[q].name) + (ev ? '<small>' + ev.code + ' ' + esc(E.EVENT_BY[ev.code].name) + '</small>' : '') + '</h4>' + rows + rr + (sums ? '<details><summary>AI 推理摘要</summary><ul class="en-sums">' + sums + '</ul></details>' : '') + '</section>';
    }
    var notes = (rev.notes || []).filter(function (x) { return x.text; });
    var nh = notes.length ? '<h4>月下獨白</h4><ul class="en-sums">' + notes.map(function (x) { return '<li><b>' + esc(nm(x.seat)) + '</b>' + esc(x.text) + '</li>'; }).join('') + '</ul>' : '';
    var mine = '';
    if (r.human >= 0) {
      var rows2 = r.seats.map(function (p, i) { if (i === r.human) return ''; var t = r.notes.tag[i] || '', ok = t && t === rev.sides[i]; return '<span class="' + (t ? ok ? 'ok' : 'bad' : '') + '"><b>' + (i + 1) + '</b>' + (t === 'dawn' ? '晨曦' : t === 'night' ? '永夜' : '未標') + (r.notes.sus[i] != null ? '・' + r.notes.sus[i] + '%' : '') + '<em>' + (rev.sides[i] === 'night' ? '永夜' : '晨曦') + '</em></span>'; }).join('');
      mine = '<h4>你的推理手帳 vs 真相</h4><div class="en-rvnb">' + rows2 + '</div>' + (r.notes.text ? '<p class="en-quote">' + esc(r.notes.text) + '</p>' : '');
    }
    return '<div class="en-doc">' + topbar('賽後復盤', 'REVIEW', 'result') + '<div class="en-scroll"><article class="en-docbody"><h4>所有身份</h4>' + ids + '<h4>關鍵轉折</h4>' + tp + '<h4>每座星燈</h4>' + tl + nh + mine +
      '<p class="en-note">AI 推理摘要是每座星燈出發時，各位 AI 依照自己看得到的資訊做出的判斷（永夜方的摘要是「誰最像預言者」）。</p></article></div></div>';
  }

  // ═════════════════════════ 操作 ═════════════════════════
  var ERR = { 'same-as-torn': '不能和被撕毀的名單一模一樣', size: '人數不對', 'bad-team': '名單不對', 'dawn-must-succeed': '晨曦只能交出成功', empty: '先說點什麼', oath: '白銀誓言：隊長必須說明理由', turn: '還沒輪到你', target: '這個人不能選', phase: '現在不能這樣做', over: '對局已經結束' };
  function humanAct(a) {
    var r = S.run; if (!r || r.human < 0) return { ok: false };
    var res = act(r.human, a);
    if (!res.ok) toast(ERR[res.code] || '現在不能這樣做');
    return res;
  }
  function inputVal() { var i = $('.en-act .en-in'); return i ? String(i.value || '').trim() : ''; }
  function insertMention(i) { insertText((i + 1) + '號'); }
  function insertText(text) {
    var inp = $('.en-act .en-in'); if (!inp || !S.run || S.run.composing) return;
    var v = inp.value, at = inp.selectionStart == null ? v.length : inp.selectionStart, end = inp.selectionEnd == null ? at : inp.selectionEnd;
    if (v.length + text.length - (end - at) > inp.maxLength) { toast('剩下的字數不夠，請先刪減一些文字'); return; }
    inp.setRangeText(text, at, end, 'end');
    S.run.draft = inp.value; saveSoon();
    try { inp.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  function paintBallot(mode) {
    var r = S.run, confirm = $('.en-act [data-a="ballotok"]');
    if (!confirm) return;
    if (mode === 'quest' && dv().me.side === 'dawn' && r.ballot === false) r.ballot = null;
    $$('.en-act .en-cbtn').forEach(function (button) {
      button.setAttribute('aria-pressed', String(r.ballot === (button.getAttribute('data-v') === '1')));
    });
    confirm.disabled = typeof r.ballot !== 'boolean';
    confirm.textContent = confirm.disabled ? '請先選牌' : '確認' + (mode === 'vote' ? (r.ballot ? '贊成' : '反對') : (r.ballot ? '成功' : '失敗'));
  }
  // 小螢幕下也能從全名與公開紀錄挑選。這裡只改暫選名單，最後仍要由隊長確認。
  function openTeamPicker() {
    var r = S.run; if (!r || r.paused || actMode() !== 'pick') return;
    var key = r.key, v = dv(), pick = v.pick;
    var rows = r.seats.map(function (seat, i) {
      var fixed = pick.fixed.indexOf(i) >= 0, record = playerRecord(v, i);
      return '<button type="button" data-a="member" data-i="' + i + '"' + (fixed ? ' disabled' : '') + '>' +
        avatar(seat) + '<span><b>' + esc(who(i)) + '</b>' + (record ? '<small>' + record + '</small>' : '') +
        '</span><em>' + (fixed ? '已指定' : '') + '</em></button>';
    }).join('');
    var sheet = openSheet('<div class="en-pickhead"><h3>挑選隊員</h3><span class="en-picktime"></span></div>' +
      '<div class="en-picklist">' + rows + '</div><div class="en-pickfoot"><span role="status"></span>' +
      '<button type="button" class="en-btn gold" data-a="__close">回到圓桌</button></div>', function (a, button) {
      if (S.run !== r || r.key !== key || actMode() !== 'pick') { closeSheet(); return; }
      if (a === '__close') {
        var next = $('.en-myteam [data-a=picklist]') || $('.en-proposal [data-a=pickok]:enabled') || $('.en-myteam [data-a=unpick]');
        if (next) next.focus({ preventScroll: true });
      } else if (a === 'member' && !r.paused) {
        seatTap(+button.dataset.i); paint();
      }
    }, { cls: 'en-picker' });
    sheet.setAttribute('aria-label', '挑選隊員');
    viewEl.inert = true;
    function paint() {
      $$('.en-picklist button', sheet).forEach(function (b) {
        var on = b.disabled || r.sel.indexOf(+b.dataset.i) >= 0;
        b.setAttribute('aria-pressed', String(on));
        if (!b.disabled) $('em', b).textContent = on ? '✓' : '＋';
      });
      $('.en-pickfoot span', sheet).textContent = '已選 ' + r.sel.length + ' / ' + pick.count + (r.sel.length === pick.count ? '，可再改選' : '');
    }
    paint();
    $('.en-picktime', sheet).textContent = r.turnEnd ? Math.max(0, Math.ceil((r.turnEnd - Date.now()) / 1000)) + ' 秒' : '';
    sheet.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); $('[data-a=__close]', sheet).click(); }
    });
    $('.en-picklist button:enabled', sheet).focus({ preventScroll: true });
  }
  function seatTap(i) {
    var r = S.run, v = dv(), mode = actMode();
    if (candidates(mode, v).indexOf(i) < 0) return;
    if (mode === 'say' || mode === 'talk') { insertMention(i); sfx('tap'); return; }
    if (mode === 'pick') {
      var k = r.sel.indexOf(i), max = v.pick.count;
      if (k >= 0) r.sel.splice(k, 1);
      else if (r.sel.length >= max) { if (max === 1) r.sel = [i]; else { toast('已經選滿 ' + max + ' 位，先點掉一位'); return; } }
      else r.sel.push(i);
    } else r.sel = r.sel[0] === i ? [] : [i];
    sfx('toggle'); buzz(8); renderSeats(); renderAct(); saveSoon();
  }
  function sendSpeech() {
    var r = S.run, mode = actMode(), text = inputVal();
    if (!r || r.composing || (mode !== 'say' && mode !== 'talk')) return;
    if (!text) { toast('先說點什麼，或選「' + (mode === 'say' ? '沉默' : '不補充了') + '」'); return; }
    var tags = AI.mentions(text, names(), r.s.n), res = humanAct(mode === 'talk' ? { t: 'talk', text: text, tags: tags } : { t: 'say', text: text, tags: tags });
    if (!res.ok) return;
    r.draft = ''; var inp = $('.en-act .en-in'); if (inp) { inp.value = ''; inp.blur(); }
    sfx('tap');
    if (mode === 'say') stopTimer();
    else if (!(r.s.free && r.s.free.left[r.human] > 0)) { r.freeSkip = true; r.skipKey = r.key; freeCheck(r.key); }
    r.actSig = ''; renderAct();
  }
  function leaveSheet() {
    var r = S.run; if (!r) return;
    if (r.spectate) { endRun(); S.screen = 'lobby'; draw(); return; }
    var over = r.s.phase === 'over';
    openSheet('<h3>離開圓桌？</h3><p class="en-note">' + (r.ranked ? '排位對局中途離開會算落敗。' : '可以先保留這一局，之後從大廳繼續。') + '</p><div class="en-sheetact col">' +
      (r.ranked || over ? '' : '<button type="button" class="en-btn gold" data-a="keep">' + ic('hourglass') + '保留這局，之後繼續</button>') +
      '<button type="button" class="en-btn" data-a="quit">' + ic('flag') + (r.ranked ? '認輸離開' : '放棄這一局') + '</button><button type="button" class="en-btn" data-a="__close">繼續玩</button></div>', function (a) {
      if (a === 'keep') { closeSheet(); endRun(); S.screen = 'lobby'; draw(); }
      else if (a === 'quit') {
        closeSheet();
        if (r.ranked && !r.done) { RANK.pts = Math.max(0, RANK.pts - 12); RANK.games++; RANK.log.unshift({ t: Date.now(), d: -12, pts: RANK.pts, win: false, role: r.s.roles[r.human], rating: '—' }); RANK.log = RANK.log.slice(0, 40); saveRank(); }
        endRun(true); S.screen = 'lobby'; draw();
      }
    });
  }
  function evSheet(code) {
    var A = ART(), ev = E.EVENT_BY[code]; if (!ev) return;
    var v = S.run ? dv() : null, cur = v && v.event && v.event.code === code ? v.event : null;
    openSheet('<div class="en-evsheet"><div class="en-evcard">' + (A ? A.event({ code: ev.code, name: ev.name, text: ev.text }, SET.theme) : '') + '</div><div><small>' + ev.code + '・事件卡</small><h3>' + esc(ev.name) + '</h3><p>' + esc(ev.text) + '</p>' +
      (cur && cur.oracle ? '<p class="en-quote">神諭：「' + esc(cur.oracle) + '」</p><p class="en-note">神諭只是謎語，不指向任何人的真實身份。</p>' : '') + (cur && cur.duel ? '<p class="en-quote">密會：' + esc(cur.duel.map(who).join(' 與 ')) + '</p>' : '') +
      '</div></div><div class="en-sheetact"><button type="button" class="en-btn" data-a="__close">知道了</button></div>', null, {});
  }
  function presetRoom(mode, base) { var R0 = Object.assign({}, ROOM, base || {}); R0.mode = mode || R0.mode; R0.seats = (R0.seats || []).slice(); R0.spectate = false; R0.ranked = false; if (R0.mode !== 'custom') R0.roles = null; return R0; }
  function rankedRoom() {
    var seats = []; for (var i = 0; i < 6; i++) seats.push({ kind: 'auto', lv: i % 2 ? 5 : 4 });
    return { mode: 'classic', n: 7, speak: 60, seats: seats, ailv: 4, myRole: 'random', events: false, herald: false, anon: false, extra: true, fast: false, voice: ROOM.voice !== false, roles: null, ranked: true };
  }
  function play(room) { return loadChars().then(function () { startRun(room); }); }

  root.addEventListener('click', function (e) {
    if (sheetWrap.contains(e.target)) return;
    var b = e.target.closest('[data-a]'); if (!b || !root.contains(b)) return;
    if (b.disabled || b.getAttribute('aria-disabled') === 'true') { if (b.getAttribute('data-a') === 'friends') toast('線上連線還沒開放，先和 AI 角色們圍桌吧'); else if (b.getAttribute('data-a') === 'quest') toast('晨曦只能交出成功'); return; }
    var a = b.getAttribute('data-a'), v = b.getAttribute('data-v'), r = S.run;
    switch (a) {
      // 大廳與各頁
      case 'exit': endRun(); W.back(); return;
      case 'settings': sfx('tap'); settingsSheet(); return;
      case 'home': sfx('tap'); S.screen = 'lobby'; draw(); return;
      case 'result': S.screen = 'result'; draw(); return;
      case 'new': sfx('tap'); EDIT = null; S.screen = 'room'; draw(); loadChars().then(function () { if (S.screen === 'room') draw(); }); return;
      case 'quick': sfx('tap'); play(presetRoom('classic')); return;
      case 'resume': var live = ls('warmth.eternal.live'); if (live && live.s && live.s.phase !== 'over') { sfx('tap'); loadChars().then(function () { startRun(live.room, live); }); } return;
      case 'story': sfx('tap'); EDIT = presetRoom('story'); S.screen = 'room'; draw(); return;
      case 'watch': sfx('tap'); var w0 = presetRoom(ROOM.mode); w0.spectate = true; play(w0); return;
      case 'rank': case 'rules': case 'records': case 'shop': sfx('tap'); S.screen = a; draw(); return;
      case 'friends': toast('線上連線還沒開放，先和 AI 角色們圍桌吧'); return;
      case 'ranked': sfx('tap'); play(rankedRoom()); return;
      case 'rtab': S.rulesTab = v; draw(); return;
      case 'evcard': evSheet(v); return;
      case 'evinfo': if (r) { var ev0 = dv().event; if (ev0) evSheet(ev0.code); } return;
      case 'theme': SET.theme = v; saveSet(); sfx('toggle'); draw(); var th = ART() && ART().theme(v); toast('已套用「' + (th ? th.name : v) + '」'); return;
      // 開房
      case 'room': {
        var R = EDIT, k = b.getAttribute('data-k'); if (!R) return;
        if (k.indexOf('w.') === 0) { R.want = Object.assign({}, R.want || {}); R.want[k.slice(2)] = v === '1'; }
        else if (k === 'n' || k === 'speak') R[k] = +v;
        else if (k === 'ailv') { R.ailv = +v; R.seats = (R.seats || []).map(function (c) { return Object.assign({}, c, { lv: +v }); }); }
        else if (k === 'events' || k === 'anon' || k === 'extra' || k === 'fast' || k === 'voice') R[k] = v === '1';
        else R[k] = v;
        sfx('toggle'); var sy = $('.en-scroll') ? $('.en-scroll').scrollTop : 0; draw(); var sc2 = $('.en-scroll'); if (sc2) sc2.scrollTop = sy; return;
      }
      case 'seatpick': seatPickSheet(+b.getAttribute('data-i')); return;
      case 'seatlv': { var i1 = +b.getAttribute('data-i'); EDIT.seats[i1] = Object.assign({ kind: 'auto' }, EDIT.seats[i1] || {}, { lv: +v }); sfx('toggle'); var y1 = $('.en-scroll').scrollTop; draw(); $('.en-scroll').scrollTop = y1; return; }
      case 'seatvoice': { var i2 = +b.getAttribute('data-i'), c2 = EDIT.seats[i2] || { kind: 'auto' }; EDIT.seats[i2] = Object.assign({}, c2, { voice: c2.voice === false }); sfx('toggle'); var y2 = $('.en-scroll').scrollTop; draw(); $('.en-scroll').scrollTop = y2; return; }
      case 'start': { var R2 = EDIT || ROOM; syncRoom(R2); ROOM = Object.assign({}, R2, { seats: R2.seats.slice() }); delete ROOM.spectate; delete ROOM.ranked; saveRoom(); sfx('tap'); play(Object.assign({}, ROOM, { seats: ROOM.seats.slice() })); return; }
      // 結算
      case 'review': sfx('page'); S.screen = 'review'; draw(); return;
      case 'again': { var L = S.last; if (!L) return; sfx('tap'); play(L.res.ranked ? rankedRoom() : Object.assign({}, L.run.room, { seats: (L.run.room.seats || []).slice() })); return; }
      // 牌桌
      case 'leave': sfx('tap'); leaveSheet(); return;
      case 'tab': if (r) { r.tab = v; sfx('tap'); renderPanel(); } return;
      case 'seat': seatTap(+b.getAttribute('data-i')); return;
      case 'flipme': flipMine(); return;
      case 'gotit': sfx('tap'); closeMyCard(); return;
      case 'mycard': if (r && r.cardOpen) return; sfx('card-rub', { gain: 0.5 }); showMyCard(true); return;
      case 'chapterx': if (r && r.chapterDone) r.chapterDone(); return;
      case 'auto':
        if (!r || r.spectate) return;
        setAuto(!r.auto); sfx('toggle');
        toast(r.auto ? 'AI 暫時替你行動（推理只用你看得到的資訊）' : '換你自己來');
        return;
      case 'speed': if (r) { r.speed = +v || 1; sfx('toggle'); renderAct(); } return;
      case 'godv': SET.god = !SET.god; saveSet(); sfx('toggle'); if (r) { layout(); renderAll(); renderPanel(); } return;
      case 'picklist': openTeamPicker(); return;
      case 'unpick': if (r && actMode() === 'pick' && r.sel.indexOf(+v) >= 0) seatTap(+v); return;
      case 'pickok': if (r && r.sel.length) { var t0 = r.sel.slice(); var ok0 = humanAct({ t: 'pick', team: t0 }); if (ok0.ok) { stopTimer(); r.sel = []; sfx('crown', { gain: 0.6 }); } renderAll(); } return;
      case 'yield': if (humanAct({ t: 'yield' }).ok) { stopTimer(); r.sel = []; } return;
      case 'check': if (r) { r.priorTeam = actMode() === 'pick' ? r.sel : []; r.checking = true; r.sel = []; sfx('tap'); renderAll(); saveSoon(); } return;
      case 'checkx': if (r) { r.checking = false; r.sel = r.priorTeam; renderAll(); saveSoon(); } return;
      case 'checkok': if (r && r.sel.length === 1) { if (humanAct({ t: 'check', target: r.sel[0] }).ok) { r.checking = false; r.sel = r.priorTeam; } renderAll(); } return;
      case 'phrase': if (r && QUICK[+v] && ['talk', 'say'].indexOf(actMode()) >= 0) { insertText(QUICK[+v]); sfx('tap'); } return;
      case 'send': sendSpeech(); return;
      case 'pass': if (humanAct({ t: 'pass' }).ok) { stopTimer(); r.draft = ''; } return;
      case 'freeskip': if (r) { r.freeSkip = true; r.skipKey = r.key; r.draft = ''; stopTimer(); sfx('tap'); freeCheck(r.key); r.actSig = ''; renderAll(); } return;
      case 'vote': case 'quest':
        if (r && !r.paused && actMode() === a) { r.ballot = v === '1'; paintBallot(a); saveSoon(); sfx('tap'); }
        return;
      case 'ballotok':
        if (!r || r.paused || r.ballotKey !== r.key || v !== actMode() || typeof r.ballot !== 'boolean') return;
        if (humanAct(v === 'vote' ? { t: 'vote', approve: r.ballot } : { t: 'quest', success: r.ballot }).ok) {
          stopTimer(); r.ballot = null; buzz(12); renderAct(); saveLive();
        }
        return;
      case 'markok': if (r && r.sel.length === 1 && humanAct({ t: 'mark', target: r.sel[0] }).ok) { stopTimer(); r.sel = []; renderAll(); } return;
      case 'noteok': case 'noteskip': if (humanAct({ t: 'note', text: a === 'noteok' ? inputVal() : '' }).ok) { stopTimer(); r.draft = ''; } return;
      case 'guessok': if (r && r.sel.length === 1 && humanAct({ t: 'guess', target: r.sel[0] }).ok) { stopTimer(); r.sel = []; } return;
      case 'hintok': if (r && r.sel.length === 1 && humanAct({ t: 'hint', target: r.sel[0] }).ok) { r.hinted = true; r.sel = []; renderAll(); } return;
      case 'ntag': if (r) { var ni = +b.getAttribute('data-i'); r.notes.tag[ni] = v || ''; if (!v) delete r.notes.tag[ni]; $$('.en-nbt button[data-i="' + ni + '"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-v') === (v || ''))); }); sfx('toggle'); renderSeats(); saveLive(); } return;
    }
  });
  function composition(e) { if (S.run && e.target.classList.contains('en-in')) S.run.composing = e.type === 'compositionstart'; }
  root.addEventListener('compositionstart', composition);
  root.addEventListener('compositionend', composition);
  root.addEventListener('keydown', function (e) {
    var t = e.target; if (!t || !t.classList || !t.classList.contains('en-in') || e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || !S.run || S.run.composing) return;
    e.preventDefault(); var m = actMode(); if (m === 'note') { if (humanAct({ t: 'note', text: inputVal() }).ok) { S.run.draft = ''; stopTimer(); } } else sendSpeech();
  });
  root.addEventListener('keydown', function (e) {
    var t = e.target; if (!t || !t.classList || !t.classList.contains('en-seat') || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault(); seatTap(+t.getAttribute('data-i'));
  });
  root.addEventListener('input', function (e) {
    var t = e.target, r = S.run; if (!t || !t.getAttribute || !r) return;
    if (t.classList.contains('en-in')) { r.draft = t.value; saveSoon(); return; }
    var si = t.getAttribute('data-sus'); if (si != null) { r.notes.sus[+si] = +t.value; var o = t.parentNode.querySelector('output'); if (o) o.textContent = t.value + '%'; renderList(); return; }
    if (t.getAttribute('data-note')) r.notes.text = String(t.value).slice(0, 400);
  });
  root.addEventListener('change', function (e) { if (e.target && e.target.getAttribute && (e.target.getAttribute('data-sus') != null || e.target.getAttribute('data-note'))) saveLive(); });

  // ═════════════════════════ 入口 ═════════════════════════
  function entry() {
    applySet();
    var h = (location.hash || '').replace('#', '');
    if (h === 'quick') { play(presetRoom('classic')); return; }
    if (h === 'watch') { var w = presetRoom(ROOM.mode); w.spectate = true; play(w); return; }
    if (h === 'story') { EDIT = presetRoom('story'); S.screen = 'room'; draw(); loadChars().then(function () { if (S.screen === 'room') draw(); }); return; }
    if (h === 'rank' || h === 'rules' || h === 'records' || h === 'shop') { S.screen = h; draw(); return; }
    S.screen = 'lobby'; draw();
    loadChars().then(function () { if (S.screen === 'lobby') draw(); });
  }
  window.addEventListener('hashchange', function () { if (!S.run) entry(); });
  // 測試與除錯用
  window.EternalNight = {
    state: function () { return S; },
    act: function (seat, a) { return act(seat, a); },
    start: function (o) { return play(Object.assign(presetRoom((o && o.mode) || 'classic'), o || {})); },
    watch: function (o) { var w = Object.assign(presetRoom((o && o.mode) || 'classic'), o || {}); w.spectate = true; return play(w); },
    auto: function (on) { setAuto(on !== false); },
    speed: function (x) { if (S.run) S.run.speed = +x || 1; }
  };
  entry();
})();
