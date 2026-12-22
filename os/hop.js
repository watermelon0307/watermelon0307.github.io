/* 兔兔跳跳 HOP —— 介面（os/hop.js）
 *
 * 入口：os/Hop.html（data-wos-root 的 #hop）。原創的 3D 等距彈跳小遊戲：按住蓄力、放開就跳。
 * 檔案：hop-engine.js（規則、AI、挑戰碼）、hop-scene.js（three.js 畫面，動態載入）、hop-game.js（比賽控制器）、
 *       hop-sfx.js（合成音效與背景音樂）、hop-data.js（圖示、收藏、成就、夥伴台詞）、hop.css。測試：node tools/hop-test/engine.test.mjs
 * 模式：經典、限時 60 秒、夢境、休閒、關卡 300、雙人競速（AI／同一支手機分割畫面／挑戰碼的好友幽靈）、多人派對 2～8、接力、合作 30 關。
 * AI 夥伴：餘溫的角色（kind !== 'npc'）照人格有不同跳法和技能；畫面上的台詞是內建的、免費。設定「夥伴用 AI 模型聊天」開著時，
 *   一段遊玩只送兩次 POST /api/conversations/:id/action：開始送 game_start、離開或換夥伴時送 game_end（只帶遊戲記下來的事實 moments），
 *   聊天裡會記一筆「一起玩完了《兔兔跳跳》」。不送 text／focus／note：那些欄位會被當成玩家說過的話。
 * 線上好友：挑戰碼（HOP1-…）記下種子和每一跳，好友貼進來就能跟你的幽靈比賽，不用伺服器；即時連線之後再做。
 * localStorage（每個身分各一份）：warmth.hop.v1
 */
(function () {
  'use strict';
  var W = window.WOS || { live: false, api: function () { return Promise.reject(new Error('offline')); }, back: function () { history.back(); }, go: function () {} };
  var E = window.HopEngine, D = window.HopData, HG = window.HopGame;
  var root = document.getElementById('hop'), canvas = document.getElementById('hopc'), ui = document.getElementById('hopui'), hudEl = document.getElementById('hophud');
  var popsEl = document.getElementById('hoppops'), sheetWrap = document.getElementById('hopsheet'), toastEl = document.getElementById('hoptoast'), flashEl = document.getElementById('hopflash');
  if (!root || !canvas || !E || !D || !HG) return;
  function SFX() { return window.HopSfx || null; }
  var MQ_REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var GAME_NAME = '兔兔跳跳';

  // ───────── 小工具 ─────────
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return v === undefined ? null : false; } }
  function $(sel, el) { return (el || root).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || root).querySelectorAll(sel)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function ic(n, c) { return D.icon(n, c); }
  function hueOf(p) { return E.hashStr((p && (p.id || p.name)) || '?') % 360; }
  var tT = 0;
  function toast(msg, ms) { if (!msg) return; toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2200); }
  function buzz(ms) { if (!ST.set.haptics) return; try { if (navigator.vibrate) navigator.vibrate(ms || 10); } catch (e) { /* 略過 */ } }
  function reduced() { return MQ_REDUCE || !!ST.set.reduce; }
  function fmtT(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function hsl2hex(h, s, l) { s /= 100; l /= 100; var k = function (n) { return (n + h / 30) % 12; }, a = s * Math.min(l, 1 - l), f = function (n) { return Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))))); }; return '#' + [f(0), f(8), f(4)].map(function (x) { return x.toString(16).padStart(2, '0'); }).join(''); }
  function mix(rgb, w, k) { return rgb.map(function (c, i) { return Math.round(c + (w[i] - c) * k); }); }
  function hex(rgb) { return '#' + rgb.map(function (x) { return clamp(x, 0, 255).toString(16).padStart(2, '0'); }).join(''); }

  // ───────── 存檔 ─────────
  var KEY = 'warmth.hop.v1';
  var FREE_BGM = D.SHOP.bgm.filter(function (x) { return !x.price; }).map(function (x) { return x.id; });
  function DEF() {
    return {
      v: 1,
      set: { sfx: true, music: true, vSfx: 0.8, vMusic: 0.45, voice: false, haptics: true, quality: 'auto', reduce: false, guide: true, ai: true, name: '' },
      candy: 0, best: {}, lv: {}, co: {},
      own: { skin: [], trail: [], land: [], look: [], bgm: [] },
      eq: { skin: 'bunny', chibi: '', trail: 'none', land: 'none', look: 'soft', bgm: 'auto', theme: 'sweet' },
      comp: null, ach: {},
      stats: { games: 0, jumps: 0, perfects: 0, bestCombo: 0, chests: 0, musics: 0, portals: 0, springs: 0, maxLevel: 0, threeStars: 0, raceWins: 0, ghostWins: 0, party8: 0, relayBest: 0, coopMax: 0, palMax: 0, themes: {}, play: 0, owned: 0 },
      pals: {}, board: {}, codes: [], hist: [], seen: { hint: false, achN: 0, sp: {} },
      ui: { race: { type: 'ai', id: '', lv: 3 }, party: [], relay: [], per: 3, coop: { kind: 'ai', id: '', lv: 3, name: '' }, chapter: 0, board: 'classic', shop: 'skin', p2: '玩家 2' }
    };
  }
  function load() {
    var d = DEF(), s = ls(KEY);
    if (!s || typeof s !== 'object') return d;
    ['set', 'own', 'eq', 'stats', 'seen', 'ui'].forEach(function (k) { if (s[k] && typeof s[k] === 'object') d[k] = Object.assign(d[k], s[k]); });
    ['best', 'lv', 'co', 'ach', 'pals', 'board'].forEach(function (k) { if (s[k] && typeof s[k] === 'object' && !Array.isArray(s[k])) d[k] = s[k]; });
    ['codes', 'hist'].forEach(function (k) { if (Array.isArray(s[k])) d[k] = s[k].slice(0, 30); });
    d.candy = Math.max(0, +s.candy || 0); d.comp = s.comp && s.comp.id ? s.comp : null;
    Object.keys(d.own).forEach(function (k) { if (!Array.isArray(d.own[k])) d.own[k] = []; });
    if (!d.stats.themes || typeof d.stats.themes !== 'object') d.stats.themes = {};
    return d;
  }
  var ST = load();
  // 慣用手、這台裝置的繪圖能力和挑戰成績分開保存。
  var hand = 'auto';
  try { hand = localStorage.getItem('warmth.local.hop.hand') || 'auto'; } catch (ignore) {}
  if (!/^(auto|left|right|off)$/.test(hand)) hand = 'auto';
  function save() { ls(KEY, ST); }
  function owns(cat, id) { var it = (D.SHOP[cat] || []).filter(function (x) { return x.id === id; })[0]; return !!it && (!it.price || ST.own[cat].indexOf(id) >= 0); }
  function ownedCount() { var n = 0; Object.keys(D.SHOP).forEach(function (c) { D.SHOP[c].forEach(function (it) { if (it.price && owns(c, it.id)) n++; }); }); return n; }
  function myName() { return (ST.set.name || '').trim().slice(0, 12) || '你'; }

  // ───────── 角色、來賓、頭像 ─────────
  var CH = { list: [], loaded: false, mock: false };
  var GUESTS = D.GUESTS.map(function (g, i) { return { kind: 'guest', id: 'g' + i, name: g[0], persona: g[1], avatar: '' }; });
  function loadChars() {
    if (CH.loaded) return Promise.resolve(CH.list);
    if (!W.live) { CH.loaded = true; return Promise.resolve(CH.list); }
    return Promise.all([W.api('/api/characters'), W.api('/api/providers').catch(function () { return null; })]).then(function (r) {
      var list = Array.isArray(r[0]) ? r[0] : (r[0] && (r[0].characters || r[0].items)) || [];
      CH.list = list.filter(function (c) { return c && c.id && c.name && c.kind !== 'npc'; }).map(function (c) {
        var d = c.data || {}, txt = [d.persona, d.personality, d.identity, Array.isArray(d.tags) ? d.tags.join(' ') : '', c.desc].filter(Boolean).join(' ');
        return { kind: 'char', id: c.id, name: String(c.name).slice(0, 12), avatar: typeof c.avatar === 'string' ? c.avatar : '', persona: E.persona(txt, c.id), voice: d.voice || {}, raw: c };
      });
      CH.mock = !!(r[1] && r[1].active && r[1].active.provider === 'mock');
    }).catch(function () { CH.list = []; }).then(function () { CH.loaded = true; return CH.list; });
  }
  function charById(id) { return CH.list.filter(function (c) { return c.id === id; })[0] || GUESTS.filter(function (g) { return g.id === id; })[0] || null; }
  function pool() { return CH.list.concat(GUESTS); }
  function avHTML(p, cls) {
    var nm = (p && p.name) || '?', src = p && p.avatar;
    if (p && p.kind === 'me') return '<span class="hop-av me ' + (cls || '') + '">' + ic('bunny') + '</span>';
    if (src && /^(https?:|data:image\/|\/|\.\.?\/|blob:)/.test(src)) return '<span class="hop-av ' + (cls || '') + '"><img src="' + esc(src) + '" alt="" loading="lazy" decoding="async" draggable="false"></span>';
    return '<span class="hop-av ' + (cls || '') + '" style="--h:' + hueOf(p) + '"><b>' + esc(nm.charAt(0)) + '</b></span>';
  }
  function personaZh(id) { return (E.PERSONAS[id] || {}).zh || ''; }
  /** 內建的來賓（示範角色）一律標「來賓」，才不會被當成玩家自己的角色 */
  function guestTag(p) { var c = p && (p.kind === 'guest' ? p : charById(p.id)); return c && c.kind === 'guest' ? '<i class="hop-tag">來賓</i>' : ''; }
  var MODE_PLAYERS = { classic: '1 人', timed: '1 人', dream: '1 人', casual: '1 人', level: '1 人', race: '2 人', party: '2～8 人', relay: '2～8 人', coop: '2 人' };
  function skillOf(per) { var s = E.SKILLS[(E.PERSONAS[per] || E.PERSONAS.cool).skill]; return s || { zh: '', d: '' }; }
  // 頭像：/uploads/ 的圖片在外殼的記憶體裡，要跟外殼拿；Q 版角色的顏色從頭像取樣
  var AVU = {}, TINT = {};
  function avatarURL(p) {
    var src = p && p.avatar; if (!src) return Promise.resolve('');
    if (AVU[p.id] !== undefined) return Promise.resolve(AVU[p.id]);
    var m = /^(?:\.\.)?(\/uploads\/[\w.-]+)$/.exec(src), pr;
    if (m && W.host && typeof W.host.fetch === 'function') pr = W.host.fetch(m[1]).then(function (r) { return r && r.ok ? r.blob() : null; }).then(function (b) { return b ? URL.createObjectURL(b) : ''; });
    else pr = Promise.resolve(/^(https?:|data:image\/|blob:)/.test(src) ? src : '');
    return pr.catch(function () { return ''; }).then(function (u) { AVU[p.id] = u; return u; });
  }
  function sampleTint(url) {
    return new Promise(function (res) {
      if (!url) { res(null); return; }
      var img = new Image(); if (!/^data:|^blob:/.test(url)) img.crossOrigin = 'anonymous';
      img.onload = function () {
        try {
          var c = document.createElement('canvas'); c.width = c.height = 16; var g = c.getContext('2d'); g.drawImage(img, 0, 0, 16, 16);
          var d = g.getImageData(0, 0, 16, 16).data, top = [0, 0, 0], bot = [0, 0, 0], nt = 0, nb = 0;
          for (var y = 0; y < 16; y++) for (var x = 3; x < 13; x++) { var i = (y * 16 + x) * 4; if (d[i + 3] < 128) continue; if (y < 5) { top[0] += d[i]; top[1] += d[i + 1]; top[2] += d[i + 2]; nt++; } else if (y > 9) { bot[0] += d[i]; bot[1] += d[i + 1]; bot[2] += d[i + 2]; nb++; } }
          if (!nt || !nb) { res(null); return; }
          top = top.map(function (v) { return v / nt; }); bot = bot.map(function (v) { return v / nb; });
          res({ hair: hex(mix(top, [40, 30, 50], 0.12)), body: hex(mix(bot, [255, 255, 255], 0.5)), belly: hex(mix(bot, [255, 255, 255], 0.8)) });
        } catch (e) { res(null); }
      };
      img.onerror = function () { res(null); };
      img.src = url;
    });
  }
  function prepAv(p) {
    if (!p || p.kind !== 'char') return Promise.resolve('');
    return avatarURL(p).then(function (u) { if (TINT[p.id] !== undefined) return u; return sampleTint(u).then(function (t) { TINT[p.id] = t; return u; }); });
  }
  function pastel(p) { var h = hueOf(p); return { body: hsl2hex(h, 70, 90), belly: '#ffffff', hair: hsl2hex((h + 200) % 360, 35, 38) }; }
  /** 角色在遊戲裡的樣子：真的角色是 Q 版（頭像取色＋肚子上的頭像徽章），來賓照名字挑一種造型 */
  function look(p) {
    if (!p) return { skin: 'bunny' };
    if (p.kind === 'char') return { skin: 'chibi', tint: TINT[p.id] || pastel(p), avatar: AVU[p.id] || '' };
    return { skin: D.GUEST_SKIN[E.hashStr(p.id || p.name) % D.GUEST_SKIN.length] };
  }
  function mySkin() {
    if (ST.eq.skin === 'chibi') { var c = charById(ST.eq.chibi) || (ST.comp && charById(ST.comp.id)) || CH.list[0]; if (c && c.kind === 'char') return look(c); return { skin: 'bunny' }; }
    return { skin: ST.eq.skin || 'bunny' };
  }
  function meCfg(key) { var k = mySkin(); return { kind: 'me', id: 'me', name: myName(), skin: k.skin, tint: k.tint, avatar: k.avatar, trail: ST.eq.trail, land: ST.eq.land, key: key || 'p1' }; }
  function aiCfg(p, lv, key) { var k = look(p); return { kind: 'ai', id: p.id, name: p.name, avatar: k.avatar || p.avatar, persona: p.persona, level: clamp(+lv || 3, 1, 5), skin: k.skin, tint: k.tint, key: key || 'p2', src: p }; }
  function compNow() { return ST.comp ? charById(ST.comp.id) : null; }
  /** 對手、搭檔跟你同一種造型時換一種，才分得出誰是誰（Q 版角色本來就不一樣） */
  function distinct(o, me) {
    if (!o || o.skin === 'chibi' || o.skin !== me.skin) return o;
    var L = D.GUEST_SKIN, i = L.indexOf(o.skin);
    o.skin = L[(i + 1 + L.length) % L.length];
    return o;
  }

  // ───────── 設定 ─────────
  function applySet() {
    var S2 = SFX();
    if (S2) { try { S2.setVol(+ST.set.vSfx, +ST.set.vMusic); S2.setOn(!!ST.set.sfx, !!ST.set.music); } catch (e) { /* 略過 */ } }
    root.classList.toggle('hop-reduce', reduced());
    if (SC) { SC.setReduce(reduced()); }
  }
  function setThemeCss(th) {
    root.setAttribute('data-theme', th);
    var dark = !!(D.THEMES[th] && D.THEMES[th].dark);
    root.classList.toggle('hop-dark', dark);
    try { var m = document.querySelector('meta[name="theme-color"]'); if (m && SC) m.setAttribute('content', SC.THEME[th].fog); } catch (e) { /* 略過 */ }
  }

  // ───────── 聲音 ─────────
  var AUD = { unlocked: false, cur: '' };
  function unlockAudio() {
    var S2 = SFX(); if (!S2) return;
    try { S2.unlock(); } catch (e) { /* 略過 */ }
    if (!AUD.unlocked) { AUD.unlocked = true; applySet(); bgm(AUD.want || ST.eq.theme); }
  }
  function bgm(th) {
    AUD.want = th;
    var S2 = SFX(); if (!S2 || !AUD.unlocked) return;
    var id = ST.eq.bgm === 'auto' ? th : ST.eq.bgm;
    if (!ST.set.music || id === 'off') { S2.musicStop(); AUD.cur = ''; return; }
    if (S2.STYLES.indexOf(id) < 0) id = 'sweet';
    if (AUD.cur === id) return;
    AUD.cur = id; S2.music(id);
  }
  function sfx(name, o) { var S2 = SFX(); if (!S2 || !ST.set.sfx || !AUD.unlocked) return; try { S2.play(name, o); } catch (e) { /* 略過 */ } }
  document.addEventListener('pointerdown', unlockAudio, true);
  document.addEventListener('keydown', unlockAudio, true);

  // ───────── 3D 場景與比賽控制器 ─────────
  var SC = null, GM = null, BOOT = { err: '', detail: '', busy: false, loop: false, tries: 0 };
  var envG = {
    sfx: function (n, o) { sfx(n, o); },
    charge: function (k) { var S2 = SFX(); if (S2 && ST.set.sfx && AUD.unlocked) S2.charge(k); },
    chargeStop: function () { var S2 = SFX(); if (S2) S2.chargeStop(); },
    musicBox: function (th) { var S2 = SFX(); if (S2 && ST.set.sfx && AUD.unlocked) S2.musicBox(th); },
    haptic: function (ms) { buzz(ms); },
    hooks: {
      hud: function (st) { renderHud(st); },
      pop: function (p) { addPop(p); },
      turn: function (info) { onTurn(info); },
      turnEnd: function (info) { TURN.last = { name: info.who.kind === 'me' ? '你' : info.who.name, score: info.score, at: Date.now() }; toast(TURN.last.name + '：' + info.score + ' 分', 1300); },
      comp: function (ev, data) { onComp(ev, data); },
      theme: function (th, quiet) { setThemeCss(th); if (!quiet) flash(); bgm(th); },
      end: function (res) { onEnd(res); },
      record: function () { if (hudEl) { var s = $('.hop-score', hudEl); if (s) { s.classList.remove('rec'); void s.offsetWidth; s.classList.add('rec'); } } },
      timeUp: function () { banner('時間到！', '', 900); },
      finish: function (who) { banner(who.kind === 'me' ? '抵達終點！' : who.name + ' 先到了', '', 1100); },
      ghostDown: function (who, sc) { toast(who.name + ' 的幽靈停在 ' + sc + ' 分', 1800); },
      hearts: function () { buzz(40); },
      started: function () { },
      jump: function () { if (!ST.seen.hint) { ST.seen.hint = true; save(); var h = $('.hop-hint', hudEl); if (h) h.classList.add('out'); } },
      tapFrozen: function () { var b = $('.hop-banner [data-a="go"]'); if (b) b.click(); }
    }
  };
  var display = 'auto';
  try { display = localStorage.getItem('warmth.local.hop.display') || 'auto'; } catch (ignore) {}
  if (!/^(flat|3d|auto)$/.test(display)) display = 'auto';
  function preferFlat() {
    return display === 'flat' || (display === 'auto' && (navigator.connection && navigator.connection.saveData ||
      (navigator.deviceMemory && navigator.deviceMemory <= 2)));
  }
  function updateDisplay() {
    var label = sheetWrap.querySelector('[data-rendered]');
    if (label && SC) label.textContent = SC.flat ? '使用輕量畫面。兩種畫面的落點與分數相同。' : '使用 3D 畫面。裝置發熱時可改用輕量畫面。';
  }
  // Let the browser reject a very slow software context before downloading
  // three.js or compiling any shaders. The actual scene reuses this canvas.
  // An explicit 3D choice still tries all WebGL implementations.
  function acceleratedCanvas() {
    var candidate = canvas.cloneNode(false);
    try {
      var gl = candidate.getContext('webgl2', {
        alpha:true, antialias:ST.set.quality !== 'low', failIfMajorPerformanceCaveat:true
      });
      if (gl) return candidate;
    } catch (ignore) { /* WebGL may be unavailable in a WebView. */ }
    return null;
  }
  function releaseCanvas(c) {
    try { c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); } catch (ignore) {}
  }
  async function createScene(flat, prepared) {
    var mod = flat ? await import('./hop-flat.js') : await import('./hop-scene.js?v=20261222-mobile4');
    var fresh = prepared || canvas.cloneNode(false);
    fresh.removeAttribute('id');
    fresh.style.visibility = 'hidden';
    canvas.after(fresh);
    try {
      var next = await mod.create(fresh, { quality: ST.set.quality, reduce: reduced(), theme: themeFor(), look: ST.eq.look });
      if (GM) GM.replaceScene(next);
      var old = SC;
      SC = next;
      canvas.replaceWith(fresh);
      canvas = fresh; canvas.id = 'hopc'; canvas.style.visibility = '';
      if (old) { try { old.dispose(); } catch (ignore) {} }
    } catch (error) {
      fresh.remove(); if (next) next.dispose();
      throw error;
    }
    if (!flat) canvas.addEventListener('webglcontextlost', function (ev) {
      ev.preventDefault();
      if (ev.target !== canvas || BOOT.busy) return;
      if (GM && GM.busy && !GM.match.paused) openPause();
      boot(true);
    }, { once:true });
    root.dataset.renderer = flat ? 'flat' : '3d';
    SC.onQuality = function (lvl, auto) { if (auto) toast('畫面有點卡，畫質自動調成' + ({ mid: '中', low: '低' }[lvl] || lvl)); };
    if (!GM) { GM = HG.create(SC, envG); attract(); }
    window.__hop.S = SC; window.__hop.G = GM;
    pausedFrame = false;
    setThemeCss(SC.themeId); applySet(); frameShift(true); updateDisplay();
    if (!BOOT.loop) { BOOT.loop = true; requestAnimationFrame(loop); }
  }
  /** 在有空間尺寸的替代畫布建立場景，失敗不動舊畫面。 */
  async function boot(lost) {
    if (BOOT.busy) return;
    var flat = !!(lost || preferFlat()), retry = BOOT.tries > 0;
    var prepared = null;
    if (!flat && display === 'auto') {
      prepared = acceleratedCanvas();
      if (!prepared) flat = true;
    }
    if (SC && !!SC.flat === flat) {
      // Switching an existing 3D game back to Auto needs no replacement.
      if (prepared) releaseCanvas(prepared);
      updateDisplay(); return;
    }
    BOOT.busy = true; BOOT.tries++;
    var selector = sheetWrap.querySelector('[data-local=display]');
    if (selector) selector.disabled = true;
    try {
      var fallback = !!lost;
      try { await createScene(flat, prepared); }
      catch (err) {
        if (prepared) releaseCanvas(prepared);
        if (flat) throw err;
        fallback = true;
        if (!SC || !SC.flat) await createScene(true);
      }
      BOOT.err = ''; BOOT.detail = '';
      if (fallback) toast('3D 暫時無法使用，已切換為輕量畫面');
      else if (retry) toast(SC.flat ? '已切換為輕量畫面' : '已切換為 3D 畫面');
    } catch (error) {
      if (!SC) {
        BOOT.err = '這台裝置暫時打不開遊戲畫面';
        BOOT.detail = String((error && error.message) || '').slice(0, 180);
      }
      toast('無法切換畫面，請稍後再試');
    } finally {
      BOOT.busy = false;
      selector = sheetWrap.querySelector('[data-local=display]');
      if (selector) selector.disabled = false;
      if ((retry || BOOT.err) && VIEW.name === 'home') render();
    }
  }
  var lastTs = 0, pausedFrame = false;
  function loop(ts) {
    requestAnimationFrame(loop);
    if (document.hidden || !GM || AWAY.park || AWAY.cover) { lastTs = 0; return; }
    // Limit idle work on high-refresh displays. Every active input and
    // jump still uses the full animation cadence.
    if (SC.flat && GM.match && GM.match.attract && lastTs && ts - lastTs < 32) return;
    var dt = lastTs ? (ts - lastTs) / 1000 : 1 / 60; lastTs = ts;
    // 暫停後只補最後一幀，旋轉螢幕時再重畫。
    if (GM.match && GM.match.paused) {
      if (pausedFrame) return;
      pausedFrame = true;
    } else pausedFrame = false;
    GM.frame(dt);
    if (VIEW.name === 'play') playExtras();
  }
  /** 遊戲中每一幀的小東西：休閒模式的蓄力條、第一次遇到特殊平台的說明 */
  var XTRA = { k: -1, tipAt: 0 };
  // 固定平台用同一套落點判定找出可落地區間。移動、旋轉平台只顯示當下預測。
  function landingBand(bar, P, t) {
    var zone = bar.querySelector('em'), lo = 101, hi = -1;
    zone.hidden = true;
    var from = E.plat(P.tr, P.run.idx), to = E.plat(P.tr, P.run.idx + 1);
    if (!from || !to || [from.special, to.special].some(function (s) { return s === 'move' || s === 'spin'; })) return;
    for (var i = 1; i <= 100; i++) {
      if (E.predict(P.tr, P.run, i / 100, t).kind === 'land') { lo = Math.min(lo, i); hi = i; }
    }
    if (hi > lo) { zone.style.left = lo + '%'; zone.style.width = (hi - lo) + '%'; zone.hidden = false; }
  }
  function playExtras() {
    var M = GM.match; if (!M || M.attract || M.over) return;
    var P = M.me;
    if (XTRA.btn) {
      var charging = P && P.st === 'charge';
      pressUI(charging);
      if (charging) XTRA.btn.style.setProperty('--power', clamp((M.t - P.c0) / E.T_FULL, 0, 1).toFixed(3));
    }
    var bar = XTRA.meter;
    if (bar) {
      var k = P && P.st === 'charge' ? clamp((M.t - P.c0) / E.T_FULL, 0, 1) : 0;
      if (k > 0 && XTRA.k <= 0) landingBand(bar, P, M.t);
      if (k !== XTRA.k) {
        XTRA.k = k; bar.classList.toggle('on', k > 0); bar.style.setProperty('--k', k.toFixed(3));
        bar.querySelector('strong').textContent = Math.round(k * 100) + '%';
      }
      var pr = k > 0 && P.preview;
      if (pr) {
        var state = pr.perfect ? 'perfect' : pr.kind === 'land' ? 'land' : pr.kind === 'slip' || pr.slide ? 'slip' :
          pr.kind === 'edge' && pr.on !== P.run.idx ? 'edge' : pr.kind === 'fall' && !pr.short ? 'far' : 'short';
        if (bar.dataset.aim !== state) {
          bar.dataset.aim = state;
          bar.querySelector('span').textContent = { perfect: '正中心！', land: '放開跳', short: '再蓄力', far: '太遠了', slip: '會滑落', edge: '在邊緣' }[state];
        }
      }
    }
    var now = Date.now();
    if (now - XTRA.tipAt < 900 || M.frozen || M.paused || !P || P.kind === 'ai' || P.kind === 'ghost' || !P.tr || !P.run) return;
    XTRA.tipAt = now;
    var nx = E.plat(P.tr, P.run.idx + 1), sp = nx && nx.special;
    if (!sp || sp === 'goal' || !D.SPECIAL_ZH[sp]) return;
    var seen = ST.seen.sp = ST.seen.sp && typeof ST.seen.sp === 'object' ? ST.seen.sp : {};
    if (seen[sp]) return;
    seen[sp] = 1; save();
    toast('新平台・' + D.SPECIAL_ZH[sp], 3200);
  }
  function resizeScene() {
    pausedFrame = false;
    if (SC) { SC.resize(); frameShift(true); }
  }
  window.addEventListener('resize', resizeScene);
  // 外殼旋轉到新尺寸後才會調整 iframe 內的實際可用空間。
  if (window.ResizeObserver) new ResizeObserver(resizeScene).observe(root);
  document.addEventListener('visibilitychange', function () {
    var S2 = SFX();
    if (document.hidden) { if (GM && GM.busy && (!GM.match.paused || !SHEET.open)) openPause(); if (S2 && AUD.unlocked) S2.pause(true); lastTs = 0; }
    else if (S2 && AUD.unlocked && !AWAY.park && !AWAY.cover) S2.pause(false);
  });
  // 在餘溫裡被收到背景、被別的畫面蓋住（例如按了分享去朋友圈）：外殼發 wos:hidden／wos:covered，bridge.js 先把 requestAnimationFrame 停住，
  // 但合成的音樂不是 <audio>，外殼停不到，這裡自己停；正在玩的話開暫停選單。回到前景（wos:shown／wos:uncovered）再放音樂，要按「繼續」才接著玩。
  var AWAY = { park: false, cover: false };
  function away(k, v) {
    var was = AWAY.park || AWAY.cover; AWAY[k] = v;
    var now = AWAY.park || AWAY.cover, S2 = SFX();
    if (was === now) return;
    if (now) { if (GM && GM.busy && (!GM.match.paused || !SHEET.open)) openPause(); if (S2 && AUD.unlocked) S2.pause(true); }
    else if (S2 && AUD.unlocked && !document.hidden) S2.pause(false);
    lastTs = 0;
  }
  document.addEventListener('wos:hidden', function () { away('park', true); });
  document.addEventListener('wos:shown', function () { away('park', false); });
  document.addEventListener('wos:covered', function () { away('cover', true); });
  document.addEventListener('wos:uncovered', function () { away('cover', false); });
  function attract() {
    if (!GM) return;
    var c = compNow(), k = mySkin();
    var th = themeFor();
    GM.start({ attract: true, theme: th, skin: k.skin, tint: k.tint, avatar: k.avatar, trail: ST.eq.trail, persona: c ? c.persona : 'genki' });
    setThemeCss(th); bgm(th);
  }
  function flash() { if (reduced()) return; flashEl.classList.remove('on'); void flashEl.offsetWidth; flashEl.classList.add('on'); }

  // ═════════════════════════ 畫面 ═════════════════════════
  var VIEW = { name: 'home', data: null };
  var MENU = { home: 1, levels: 1, coopmap: 1, race: 1, party: 1, relay: 1, shop: 1, board: 1, ach: 1 };
  /** 選單畫面：相機往上（直的）或往左（橫的）平移，角色露在面板外面 */
  function frameShift(instant) {
    if (!SC) return;
    var wide = window.matchMedia && matchMedia('(min-width: 820px) and (min-aspect-ratio: 5/4)').matches;
    if (!MENU[VIEW.name]) SC.setShift(0, 0, instant);
    else if (wide) SC.setShift(-0.17, 0, instant);
    else SC.setShift(0, VIEW.name === 'shop' ? -0.2 : -0.24, instant);
  }
  function show(name, data) {
    VIEW = { name: name, data: data || null };
    root.setAttribute('data-screen', name);
    frameShift();
    hudEl.hidden = name !== 'play';
    if (name !== 'play') { popsEl.innerHTML = ''; }
    render();
  }
  function render() {
    var n = VIEW.name, html = '';
    if (n === 'home') html = homeHTML();
    else if (n === 'levels') html = levelsHTML();
    else if (n === 'coopmap') html = coopHTML();
    else if (n === 'race') html = raceHTML();
    else if (n === 'party' || n === 'relay') html = teamHTML(n);
    else if (n === 'shop') html = shopHTML();
    else if (n === 'board') html = boardHTML();
    else if (n === 'ach') html = achHTML();
    else if (n === 'result') html = resultHTML(VIEW.data);
    else if (n === 'play') html = '';
    ui.innerHTML = html;
    afterRender(n);
    // 換畫面後把焦點放回畫面裡（用鍵盤的人不會停在已經消失的按鈕上）；結算卡是對話框，焦點放在第一個按鈕
    var first = n === 'result' ? ui.querySelector('[data-focus]') : null;
    if (first) try { first.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
    else if (document.activeElement && document.activeElement !== document.body && !root.contains(document.activeElement)) try { document.activeElement.blur(); } catch (e) { /* 略過 */ }
  }
  /** 畫完之後：橫向捲動的列把選中的那個捲到看得到的地方；關卡圖捲到下一關；結算的分數從 0 數上去 */
  function afterRender(n) {
    $$('.hop-chips, .hop-tabs', ui).forEach(function (row) {
      var on = row.querySelector('.on'); if (!on || row.scrollWidth <= row.clientWidth + 1) return;
      var r = on.getBoundingClientRect(), pr = row.getBoundingClientRect();
      row.scrollLeft += (r.left - pr.left) - (pr.width - r.width) / 2;
    });
    if (n === 'levels' || n === 'coopmap') {
      var nx = $('.hop-lv.next', ui), pan = $('.hop-panel', ui);
      if (nx && pan) { var a = nx.getBoundingClientRect(), b = pan.getBoundingClientRect(); if (a.bottom > b.bottom - 24 || a.top < b.top) pan.scrollTop += (a.top - b.top) - b.height / 2 + a.height / 2; }
    }
    if (n === 'result') countUp();
  }
  function countUp() {
    var el = $('[data-count]', ui); if (!el) return;
    var to = +el.getAttribute('data-count') || 0; if (reduced() || to < 4) return;
    var t0 = performance.now(), dur = Math.min(900, 300 + to * 12);
    el.textContent = '0';
    (function step(now) {
      if (!el.isConnected) return;
      var k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = String(Math.round(to * e));
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }
  function topBar(title, backTo, sub) {
    return '<header class="hop-top">' +
      '<button type="button" class="hop-ib" data-a="' + (backTo || 'home') + '" aria-label="' + (backTo === 'exit' ? '離開遊戲' : '返回') + '">' + ic('back') + '</button>' +
      (title ? '<div class="hop-ttl"><h2>' + esc(title) + '</h2>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>' : '<span class="hop-sp"></span>') +
      '<button type="button" class="hop-candy" data-a="shop" aria-label="糖果 ' + ST.candy + '，打開收藏">' + ic('candy') + '<b>' + ST.candy + '</b></button>' +
      (backTo === 'exit' ? '<button type="button" class="hop-ib" data-a="settings" aria-label="設定">' + ic('gear') + '</button>' : '') +
      '</header>';
  }
  function themeChips(sel, wrap) {
    var h = '<div class="hop-chips' + (wrap ? ' wrap' : '') + '" role="radiogroup" aria-label="主題">';
    Object.keys(D.THEMES).forEach(function (id) { h += '<button type="button" role="radio" class="hop-chip t-' + id + (sel === id ? ' on' : '') + '" aria-checked="' + (sel === id) + '" data-a="theme" data-t="' + id + '"><i></i>' + esc(D.THEMES[id].zh) + '</button>'; });
    return h + '</div>';
  }

  // ───────── 主畫面 ─────────
  function homeHTML() {
    var c = compNow(), sk = c ? skillOf(c.persona) : null, achNew = Object.keys(ST.ach).length > (ST.seen.achN || 0);
    var off = !!BOOT.err && !SC, dis = off ? ' aria-disabled="true" data-why="畫面打不開，暫時不能開始遊戲"' : '';
    var pal = c ? '<button type="button" class="hop-pal" data-a="pal">' + avHTML(c) + '<span><small>夥伴</small><b>' + esc(c.name) + guestTag(c) + '</b><em>' + esc(personaZh(c.persona)) + '・' + esc(sk.zh) + '</em></span>' + ic('refresh', 'sm') + '</button>'
      : '<button type="button" class="hop-pal none" data-a="pal"><span class="hop-av empty">' + ic('plus') + '</span><span><small>夥伴</small><b>找一位角色陪你跳</b><em>每個人格有不同的技能</em></span></button>';
    var modes = D.MODES.filter(function (m) { return m.id !== 'classic'; }).map(function (m) {
      var zh = m.zh.replace(' 60 秒', '');
      return '<button type="button" class="hop-mode m-' + m.id + '" data-a="mode" data-m="' + m.id + '"' + dis + ' aria-label="' + esc(m.zh + '，' + MODE_PLAYERS[m.id] + '：' + m.d) + '">' +
        '<span class="hop-mode-i">' + ic(m.ic) + '</span><span class="hop-mode-t"><b>' + esc(zh) + '</b><em>' + MODE_PLAYERS[m.id] + '</em></span><small>' + esc(m.d) + '</small></button>';
    }).join('');
    var best = ST.best.classic;
    var err = '';
    if (off) {
      err = '<div class="hop-err" role="alert"><b>' + ic('cube') + esc(BOOT.err) + '</b>' +
        '<p>請先確認遊戲檔案已載入，然後按「重試」。收藏、排行、成就照常可以看。</p>' +
        '<div class="hop-row"><button type="button" class="hop-btn pri" data-a="retryBoot"' + (BOOT.busy ? ' disabled' : '') + '>' + ic('refresh') + (BOOT.busy ? '正在重試…' : '重試') + '</button><button type="button" class="hop-btn" data-a="settings">' + ic('gear') + '設定</button></div>' +
        (BOOT.detail ? '<details><summary>技術細節</summary><code>' + esc(BOOT.detail) + '</code></details>' : '') + '</div>';
    }
    return '<div class="hop-scr hop-home' + (off ? ' has-err' : '') + '">' + topBar(GAME_NAME, 'exit', '桌遊俱樂部') +
      '<div class="hop-logo"><h1 aria-label="' + GAME_NAME + '"><span>兔兔</span><span>跳跳</span></h1><p>按住蓄力・放開就跳</p></div>' +
      err +
      '<section class="hop-panel" aria-label="開始遊戲">' + pal + themeChips(ST.eq.theme) +
      '<button type="button" class="hop-go" data-a="mode" data-m="classic" data-focus' + dis + '><span class="hop-go-i">' + ic('play') + '</span><b>開始</b><small>' + (off ? '畫面載入失敗' : '經典・' + (best ? '最高 ' + best : '掉下去就結束')) + '</small></button>' +
      '<div class="hop-modes">' + modes + '</div>' +
      '<nav class="hop-dock" aria-label="更多">' +
      '<button type="button" data-a="rules">' + ic('help') + '<span>玩法</span></button>' +
      '<button type="button" data-a="shop">' + ic('shirt') + '<span>收藏</span></button>' +
      '<button type="button" data-a="board">' + ic('trophy') + '<span>排行</span></button>' +
      '<button type="button" data-a="ach">' + ic('medal') + '<span>成就</span>' + (achNew ? '<i class="dot" aria-label="有新成就"></i>' : '') + '</button>' +
      '<button type="button" data-a="code">' + ic('ghost') + '<span>挑戰碼</span></button>' +
      '</nav></section></div>';
  }

  // ───────── 關卡 ─────────
  function maxLevel() { var m = 0; Object.keys(ST.lv).forEach(function (k) { if (ST.lv[k] > 0) m = Math.max(m, +k); }); return m; }
  function levelsHTML() {
    var ch = clamp(ST.ui.chapter | 0, 0, 5), top = maxLevel(), tabs = '', grid = '', nextCh = Math.min(5, Math.floor(Math.min(E.LEVELS - 1, top) / 50)), chStars = 0;
    E.CHAPTERS.forEach(function (th, i) {
      var stars = 0; for (var n = i * 50 + 1; n <= i * 50 + 50; n++) stars += ST.lv[n] || 0;
      if (i === ch) chStars = stars;
      tabs += '<button type="button" role="tab" aria-selected="' + (i === ch) + '" class="hop-tab t-' + th + (i === ch ? ' on' : '') + '" data-a="chapter" data-i="' + i + '"><b>' + (i + 1) + '</b>' + esc(D.THEMES[th].zh) + '<small>' + ic('starF', 'xs') + stars + '/150</small></button>';
    });
    for (var n = ch * 50 + 1; n <= ch * 50 + 50; n++) {
      var s = ST.lv[n] || 0, lock = n > top + 1, boss = n % 10 === 0;
      grid += '<button type="button" class="hop-lv' + (s ? ' done' : '') + (lock ? ' lock' : '') + (boss ? ' boss' : '') + (n === top + 1 ? ' next' : '') + '" data-a="lv" data-n="' + n + '"' + (lock ? ' aria-disabled="true"' : '') + ' aria-label="第 ' + n + ' 關' + (boss ? '（魔王關）' : '') + (s ? '，' + s + ' 顆星' : lock ? '，還沒解鎖' : n === top + 1 ? '，下一關' : '') + '">' +
        (lock ? ic('lock') : '<b>' + n + '</b>') + '<span class="hop-stars">' + [1, 2, 3].map(function (k) { return k <= s ? ic('starF', 'xs on') : ic('star', 'xs'); }).join('') + '</span></button>';
    }
    var th = E.CHAPTERS[ch];
    var head = '<div class="hop-chap t-' + th + '"><i></i><div><b>第 ' + (ch + 1) + ' 章・' + esc(D.THEMES[th].zh) + '</b><small>' + esc(chapterNote(ch)) + '</small></div>' +
      (nextCh !== ch && top < E.LEVELS ? '<button type="button" class="hop-btn sm" data-a="chapter" data-i="' + nextCh + '">' + ic('flag') + '到第 ' + (top + 1) + ' 關</button>' : '<span class="hop-chap-s">' + ic('starF', 'xs on') + chStars + '/150</span>') + '</div>';
    return '<div class="hop-scr hop-sub">' + topBar('關卡') + '<div class="hop-panel tall solid"><div class="hop-tabs" role="tablist" aria-label="章節">' + tabs + '</div>' + head + legend(true) +
      '<div class="hop-lvgrid">' + grid + '</div></div></div>';
  }
  function legend(boss) {
    return '<p class="hop-legend" aria-hidden="true"><span><i class="lg next"></i>下一關</span><span><i class="lg done"></i>過關</span>' + (boss ? '<span><i class="lg boss"></i>魔王關（每 10 關）</span>' : '') + '<span><i class="lg lock">' + ic('lock') + '</i>還沒解鎖</span></p>';
  }
  function chapterNote(ch) { var t = [['spring', 'chest', 'rainbow'], ['music', 'move'], ['ice'], ['spin'], ['portal', 'hidden'], []][ch]; return t.length ? '新平台：' + t.map(function (s) { return D.SPECIAL_ZH[s].split('：')[0]; }).join('、') : '所有平台一起出現'; }
  function coopHTML() {
    var cp = ST.ui.coop, partner = cp.kind === 'local' ? { kind: 'local', name: cp.name || '玩家 2' } : (charById(cp.id) || pool()[0]);
    var top = 0; Object.keys(ST.co).forEach(function (k) { if (ST.co[k] > 0) top = Math.max(top, +k); });
    var grid = '';
    for (var n = 1; n <= E.COOP_LEVELS; n++) {
      var s = ST.co[n] || 0, lock = n > top + 1;
      grid += '<button type="button" class="hop-lv' + (s ? ' done' : '') + (lock ? ' lock' : '') + (n === top + 1 ? ' next' : '') + '" data-a="co" data-n="' + n + '"' + (lock ? ' aria-disabled="true"' : '') + ' aria-label="合作第 ' + n + ' 關' + (s ? '，' + s + ' 顆星' : lock ? '，還沒解鎖' : '') + '">' + (lock ? ic('lock') : '<b>' + n + '</b>') +
        '<span class="hop-stars">' + [1, 2, 3].map(function (k) { return k <= s ? ic('starF', 'xs on') : ic('star', 'xs'); }).join('') + '</span></button>';
    }
    var who = partner.kind === 'local' ? '<span class="hop-av" style="--h:200">' + ic('phone') + '</span><span class="hop-pal-n"><b>' + esc(partner.name) + '</b><em>同一支手機輪流</em></span>'
      : avHTML(partner) + '<span class="hop-pal-n"><b>' + esc(partner.name) + guestTag(partner) + '</b><em>AI・' + esc(E.AI_LEVELS[cp.lv || 3].zh) + '・' + esc(personaZh(partner.persona)) + '</em></span>';
    return '<div class="hop-scr hop-sub">' + topBar('合作') + '<div class="hop-panel tall solid">' +
      '<button type="button" class="hop-pal" data-a="coopPartner"><span class="hop-pal-l">搭檔</span>' + who + ic('refresh', 'sm') + '</button>' +
      '<p class="hop-note">兩個人輪流跳同一條路，共用三顆愛心；兩個人都到終點才算過關。</p>' + legend(false) +
      '<div class="hop-lvgrid">' + grid + '</div></div></div>';
  }

  // ───────── 雙人競速設定 ─────────
  function raceHTML() {
    var R = ST.ui.race, t = R.type || 'ai', body = '';
    if (t === 'ai') {
      var list = pool(), sel = R.id && charById(R.id) ? R.id : list[0].id;
      body = '<div class="hop-people" role="radiogroup" aria-label="對手">' + list.map(function (p) {
        return '<button type="button" role="radio" aria-checked="' + (p.id === sel) + '" class="hop-person' + (p.id === sel ? ' on' : '') + '" data-a="raceWho" data-id="' + esc(p.id) + '">' + avHTML(p) + '<b>' + esc(p.name) + '</b><small>' + esc(personaZh(p.persona)) + guestTag(p) + '</small></button>';
      }).join('') + '</div>' + '<h4 class="hop-h">AI 程度</h4>' + lvPicker(R.lv || 3, 'raceLv');
    } else if (t === 'local') {
      body = '<div class="hop-local"><div class="hop-splitdemo" aria-hidden="true"><span class="p2">' + ic('up', 'sm') + '玩家 2 按這半邊</span><span class="p1">' + ic('up', 'sm') + '玩家 1（你）按這半邊</span></div><p>同一支手機，上下分割畫面。<br><b>上半部</b>按住是 2P、<b>下半部</b>按住是 1P。<br>鍵盤：空白鍵＝1P、Enter＝2P。</p>' +
        '<label class="hop-field"><span>2P 的名字</span><input type="text" maxlength="12" data-k="p2" value="' + esc(ST.ui.p2 || '玩家 2') + '"></label></div>';
    } else {
      body = codeBox();
    }
    return '<div class="hop-scr hop-sub">' + topBar('雙人競速') + '<div class="hop-panel tall solid hop-setup">' +
      '<div class="hop-seg" role="tablist">' + [['ai', 'AI 對手', 'robot'], ['local', '同一支手機', 'phone'], ['code', '挑戰碼', 'ghost']].map(function (x) {
        return '<button type="button" role="tab" aria-selected="' + (t === x[0]) + '" class="' + (t === x[0] ? 'on' : '') + '" data-a="raceType" data-t="' + x[0] + '">' + ic(x[2]) + x[1] + '</button>';
      }).join('') + '</div>' + body +
      (t !== 'code' ? '<div class="hop-foot">' + themeChips(ST.eq.theme, true) + '<button type="button" class="hop-go" data-a="raceGo">' + ic('flag') + '<b>開始比賽</b><small>先跳到第 ' + E.MODES.race.goal + ' 格的贏・掉下去會回來</small></button></div>' : '') +
      '</div></div>';
  }
  function lvPicker(lv, act) {
    return '<div class="hop-lvpick" role="radiogroup" aria-label="AI 程度">' + [1, 2, 3, 4, 5].map(function (n) {
      return '<button type="button" role="radio" aria-checked="' + (n === lv) + '" class="' + (n === lv ? 'on' : '') + '" data-a="' + act + '" data-n="' + n + '">' + esc(E.AI_LEVELS[n].zh) + '</button>';
    }).join('') + '</div>';
  }
  function codeBox() {
    var mine = ST.codes.slice(0, 5);
    return '<div class="hop-codebox"><p class="hop-note">好友在結算畫面按「挑戰碼」複製一段 HOP1- 開頭的文字給你。貼在這裡，就能在同一條路上跟他的幽靈比分數。</p>' +
      '<textarea rows="3" maxlength="3000" placeholder="把挑戰碼貼在這裡（整段訊息也可以）" data-k="code" aria-label="挑戰碼"></textarea>' +
      '<div class="hop-row"><button type="button" class="hop-btn" data-a="paste">' + ic('paste') + '貼上</button><button type="button" class="hop-btn pri" data-a="codeGo">' + ic('ghost') + '開始挑戰</button></div>' +
      '<div class="hop-codeinfo" aria-live="polite"></div>' +
      (mine.length ? '<h4>我最近的挑戰碼</h4><ul class="hop-mycodes">' + mine.map(function (c, i) { return '<li><span>' + esc(modeZh(c.mode)) + '・' + esc((D.THEMES[c.theme] || {}).zh || '') + '・<b>' + c.score + '</b> 分</span><button type="button" class="hop-btn sm" data-a="copyCode" data-i="' + i + '">' + ic('copy') + '複製</button></li>'; }).join('') + '</ul>' : '') + '</div>';
  }
  function modeZh(id) { return (D.MODE[id] || {}).zh || id; }

  // ───────── 派對、接力設定 ─────────
  function teamList(kind) {
    var L = ST.ui[kind];
    if (!Array.isArray(L) || !L.length) {
      var ps = pool().slice(0, kind === 'party' ? 3 : 2);
      L = ST.ui[kind] = ps.map(function (p) { return { kind: 'ai', id: p.id, lv: 3 }; });
    }
    return L.filter(function (x) { return x.kind === 'local' || charById(x.id); }).slice(0, 7);
  }
  function teamHTML(kind) {
    var L = teamList(kind), n = L.length + 1, max = 8, named = !!(ST.set.name || '').trim();
    var meRow = '<li class="hop-pl me">' + avHTML({ kind: 'me' }) + (named ? '<b>' + esc(myName()) + '</b><small>你</small>' : '<b>你</b><button type="button" class="hop-link" data-a="nameEdit">' + ic('edit', 'sm') + '取名字</button>') + '</li>';
    var rows = meRow + L.map(function (x, i) {
      if (x.kind === 'local') return '<li class="hop-pl"><span class="hop-av" style="--h:' + (i * 57 % 360) + '">' + ic('phone') + '</span><input type="text" maxlength="12" value="' + esc(x.name || '玩家 ' + (i + 2)) + '" data-k="pname" data-i="' + i + '" aria-label="玩家名字"><small>本機</small><button type="button" class="hop-ib sm" data-a="pdel" data-i="' + i + '" aria-label="移除 ' + esc(x.name || '玩家 ' + (i + 2)) + '">' + ic('close') + '</button></li>';
      var p = charById(x.id);
      return '<li class="hop-pl">' + avHTML(p) + '<b>' + esc(p.name) + guestTag(p) + '</b><button type="button" class="hop-lvs" data-a="plv" data-i="' + i + '" aria-label="AI 程度：' + esc(E.AI_LEVELS[x.lv || 3].zh) + '，點一下換"><span>' + esc(E.AI_LEVELS[x.lv || 3].zh) + '</span></button><button type="button" class="hop-ib sm" data-a="pdel" data-i="' + i + '" aria-label="移除 ' + esc(p.name) + '">' + ic('close') + '</button></li>';
    }).join('');
    var title = kind === 'party' ? '多人派對' : '接力', note = kind === 'party' ? '大家輪流在同一條路上跳（一樣的平台），掉下去就換下一個人，最多 60 秒。AI 的回合可以快轉或略過。' : '整隊共用一隻，每個人跳幾下就交棒；誰掉下去，整隊就結束。同一支手機傳來傳去。';
    return '<div class="hop-scr hop-sub">' + topBar(title) + '<div class="hop-panel tall solid hop-setup">' +
      '<h4 class="hop-h">參加的人<span>' + n + ' / ' + max + '</span></h4>' +
      '<ul class="hop-plist">' + rows + '</ul>' +
      '<div class="hop-row">' + (n < max ? '<button type="button" class="hop-btn" data-a="addLocal">' + ic('phone') + '本機玩家</button><button type="button" class="hop-btn" data-a="addAI">' + ic('robot') + 'AI 角色</button>' : '<span class="hop-note">最多 8 個人</span>') + '</div>' +
      (kind === 'relay' ? '<h4 class="hop-h">每個人跳幾下</h4><div class="hop-lvpick" role="radiogroup" aria-label="每個人跳幾下">' + [1, 3, 5].map(function (k) { return '<button type="button" role="radio" aria-checked="' + (ST.ui.per === k) + '" class="' + (ST.ui.per === k ? 'on' : '') + '" data-a="per" data-n="' + k + '">每人 ' + k + ' 跳</button>'; }).join('') + '</div>' : '') +
      '<p class="hop-note">' + note + '</p>' +
      '<div class="hop-foot">' + themeChips(ST.eq.theme, true) +
      '<button type="button" class="hop-go" data-a="teamGo" data-k="' + kind + '"' + (n < 2 ? ' disabled' : '') + '>' + ic(kind === 'party' ? 'party' : 'relay') + '<b>開始' + title + '</b><small>' + n + ' 個人</small></button></div>' +
      '</div></div>';
  }

  // ───────── 收藏 ─────────
  var SW = { skin: { bunny: ['#FFF6F8', '#FFC4D6'], cat: ['#2E2A44', '#FF9EC7'], bear: ['#D9A574', '#C48A5A'], jelly: ['#FFB8E1', '#B9E4FF'], ghost: ['#F7F7FF', '#E6E6FA'], doll: ['#FFE3C4', '#FF8FA3'], chibi: ['#FFE6D5', '#5B4C7A'] },
    trail: { none: 'close', stardust: 'sparkle', bubbles: 'drop', petals: 'leaf', notes: 'music', hearts: 'heartF', neon: 'bolt', rainbow: 'palette' },
    land: { none: 'close', stars: 'starF', petals: 'leaf', ripple: 'drop', notes: 'music', hearts: 'heartF', confetti: 'party' } };
  function shopHTML() {
    var tab = ST.ui.shop || 'skin', tabs = D.SHOP_TABS.map(function (t) { return '<button type="button" role="tab" aria-selected="' + (t.id === tab) + '" class="hop-tab' + (t.id === tab ? ' on' : '') + '" data-a="shopTab" data-t="' + t.id + '">' + ic(t.ic) + esc(t.zh) + '</button>'; }).join(''), body = '';
    if (tab === 'badge') body = achGrid();
    else {
      body = '<div class="hop-items">' + D.SHOP[tab].map(function (it) {
        var own = owns(tab, it.id), on = ST.eq[tab] === it.id, sw = '';
        if (tab === 'skin') { var c = SW.skin[it.id]; sw = '<span class="hop-sw skin" style="--a:' + c[0] + ';--b:' + c[1] + '"><i></i></span>'; }
        else if (tab === 'look') sw = '<span class="hop-sw look l-' + it.id + '"></span>';
        else if (tab === 'bgm') sw = '<span class="hop-sw bgm">' + ic(it.id === 'off' ? 'mute' : 'music') + '</span>';
        else sw = '<span class="hop-sw fx">' + ic(SW[tab][it.id] || 'sparkle') + '</span>';
        var sub = on ? '使用中' : own ? '使用' : ic('candy', 'xs') + it.price;
        if (it.chibi) { var cc = charById(ST.eq.chibi); sub = on ? (cc ? 'Q 版・' + esc(cc.name) : '使用中') : (CH.list.length ? '選一位角色' : '需要角色'); }
        return '<button type="button" class="hop-item' + (own ? ' own' : '') + (on ? ' on' : '') + (!own && it.price > ST.candy ? ' poor' : '') + '" data-a="item" data-c="' + tab + '" data-id="' + it.id + '" aria-pressed="' + on + '">' + sw + '<b>' + esc(it.zh) + '</b><small>' + sub + '</small></button>';
      }).join('') + '</div>';
    }
    return '<div class="hop-scr hop-sub hop-shop">' + topBar('收藏') + '<div class="hop-panel"><div class="hop-tabs scroll" role="tablist">' + tabs + '</div>' + body +
      '<p class="hop-note">糖果從寶箱、分數、關卡星星、成就拿到。選了就會在背景試穿。</p></div></div>';
  }

  // ───────── 排行、成就 ─────────
  var BOARD_TABS = [['classic', '經典'], ['timed', '限時'], ['dream', '夢境'], ['party', '派對']];
  function boardHTML() {
    var tab = ST.ui.board || 'classic', list = (ST.board[tab] || []).slice().sort(function (a, b) { return b.score - a.score; }).slice(0, 20);
    var rows = list.map(function (e, i) {
      var p = e.kind === 'me' ? { kind: 'me' } : (charById(e.id) || e);
      return '<li class="' + (e.kind === 'me' ? 'me' : '') + '"><span class="n">' + (i < 3 ? ic('crown', 'r' + i) : i + 1) + '</span>' + avHTML(p) + '<b>' + esc(e.kind === 'me' ? myName() : e.name) + (e.kind === 'me' ? '' : guestTag({ id: e.id })) + '</b><small>' + esc(e.kind === 'me' ? '你' : e.kind === 'local' ? '本機玩家' : e.kind === 'char' ? '角色' : 'AI') + '</small><em>' + e.score + '</em></li>';
    }).join('');
    var tabZh = (BOARD_TABS.filter(function (t) { return t[0] === tab; })[0] || BOARD_TABS[0])[1];
    var empty = '<div class="hop-empty">' + ic('trophy') + '<p>「' + esc(tabZh) + '」還沒有紀錄，去跳一局吧！</p><button type="button" class="hop-btn pri" data-a="boardPlay" data-t="' + esc(tab) + '">' + ic('play') + (tab === 'party' ? '辦一場派對' : '玩一局' + esc(tabZh)) + '</button></div>';
    return '<div class="hop-scr hop-sub">' + topBar('排行') + '<div class="hop-panel tall solid"><div class="hop-tabs" role="tablist" aria-label="排行榜">' + BOARD_TABS.map(function (t) {
      return '<button type="button" role="tab" aria-selected="' + (t[0] === tab) + '" class="hop-tab' + (t[0] === tab ? ' on' : '') + '" data-a="boardTab" data-t="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</div>' + (rows ? '<ol class="hop-rank">' + rows + '</ol>' : empty) +
      '<p class="hop-note">角色參加派對、競速時的分數也會上榜。真人好友目前用「挑戰碼」比；即時連線排行之後開放。</p></div></div>';
  }
  function achGrid() {
    return '<div class="hop-achs">' + D.ACH.map(function (a) {
      var done = !!ST.ach[a.id];
      return '<div class="hop-ach' + (done ? ' done' : '') + '">' + ic(done ? 'medal' : 'lock') + '<b>' + esc(a.zh) + '</b><small>' + esc(a.d) + '</small><em>' + ic('candy', 'xs') + a.candy + '</em></div>';
    }).join('') + '</div>';
  }
  function achHTML() {
    var n = Object.keys(ST.ach).length; ST.seen.achN = n; save();
    return '<div class="hop-scr hop-sub">' + topBar('成就') + '<div class="hop-panel tall solid"><p class="hop-note">已達成 ' + n + ' / ' + D.ACH.length + '</p>' + achGrid() + '</div></div>';
  }

  // ═════════════════════════ 開始一局 ═════════════════════════
  var PLAY = null;   // { cfg, launch, res }
  function randTheme() { return pick(E.THEMES); }
  function themeFor() { return D.THEMES[ST.eq.theme] ? ST.eq.theme : 'sweet'; }
  function compCfg() {
    var c = compNow(); if (!c) return null;
    var k = look(c);
    return { id: c.id, name: c.name, avatar: k.avatar || '', persona: c.persona, skin: k.skin, tint: k.tint, src: c };
  }
  function launch(kind, opt) {
    if (!GM) { toast(BOOT.err || '畫面還在載入，等一下再試'); return; }
    opt = opt || {};
    var cfg = { mode: kind, theme: themeFor(), me: meCfg('p1'), guide: !!ST.set.guide, best: ST.best[kind] || 0 };
    if (kind === 'dream') cfg.theme = randTheme();
    if (kind === 'classic' || kind === 'timed' || kind === 'dream' || kind === 'casual' || kind === 'level') cfg.comp = compCfg();
    if (kind === 'level') { cfg.level = opt.level; cfg.theme = E.levelSpec(opt.level).theme; }
    if (kind === 'race') {
      var R = ST.ui.race;
      if (R.type === 'local') cfg.rival = { kind: 'local', id: 'p2', name: (ST.ui.p2 || '玩家 2').slice(0, 12), skin: 'cat' };
      else { var p = charById(R.id) || pool()[0]; cfg.rival = aiCfg(p, R.lv); cfg.rivalTalks = true; }
      distinct(cfg.rival, cfg.me);
    }
    if (kind === 'party' || kind === 'relay') {
      cfg.players = [meCfg('p1')].concat(teamList(kind).map(function (x, i) {
        if (x.kind === 'local') return { kind: 'local', id: 'l' + i, name: (x.name || '玩家 ' + (i + 2)).slice(0, 12), skin: D.GUEST_SKIN[(i + 1) % D.GUEST_SKIN.length] };
        return aiCfg(charById(x.id), x.lv);
      }));
      cfg.per = ST.ui.per || 3;
    }
    if (kind === 'coop') {
      cfg.coop = opt.coop; cfg.theme = E.coopSpec(opt.coop).theme;
      var cp = ST.ui.coop;
      cfg.partner = distinct(cp.kind === 'local' ? { kind: 'local', id: 'p2', name: (cp.name || '玩家 2').slice(0, 12), skin: 'bear' } : aiCfg(charById(cp.id) || pool()[0], cp.lv), cfg.me);
    }
    if (opt.ghost) { cfg.ghost = opt.ghost; cfg.mode = opt.ghost.mode === 'dream' ? 'dream' : 'classic'; cfg.theme = opt.ghost.theme; cfg.comp = null; }
    PLAY = { cfg: cfg, kind: kind, opt: opt, res: null, t0: Date.now() };
    closeSheet();
    show('play');
    buildHud(cfg);
    resetInput();
    GM.start(cfg);
    setThemeCss(GM.match.tracks[0].theme); bgm(GM.match.tracks[0].theme);
    var M = GM.match;
    if (M.kind === 'party' || M.kind === 'relay') { /* 由 turn 事件開始 */ }
    else if (kind === 'timed' || M.kind === 'race' || M.kind === 'ghost' || M.kind === 'coop') countdown(function () { GM.go(); });
    else GM.go();
    palBegin(cfg);
  }
  function talker(cfg) {
    // 會說話的那位：單人＝夥伴、競速＝AI 對手、合作＝AI 搭檔
    if (cfg.comp && cfg.comp.src) return cfg.comp.src;
    if (cfg.rival && cfg.rival.kind === 'ai' && cfg.rival.src) return cfg.rival.src;
    if (cfg.partner && cfg.partner.kind === 'ai' && cfg.partner.src) return cfg.partner.src;
    return null;
  }

  // ───────── 畫面上的資訊（HUD） ─────────
  function buildHud(cfg) {
    var split = cfg.mode === 'race' || !!cfg.ghost, local = cfg.mode === 'race' && cfg.rival && cfg.rival.kind === 'local';
    var meter = cfg.mode === 'casual' && !!ST.set.guide;
    var solo = !split && ['classic','casual','level','dream','timed'].indexOf(cfg.mode) !== -1;
    hudEl.className = 'hop-hud' + (split ? ' split' : '') + (local ? ' local' : '');
    hudEl.dataset.hand = hand;
    hudEl.innerHTML = '<div class="hop-hudtop">' +
      '<button type="button" class="hop-ib" data-a="pause" aria-label="暫停">' + ic('pause') + '</button>' +
      '<div class="hop-score" aria-live="off"><b>0</b><small></small><div class="hop-order" aria-hidden="true"></div></div>' +
      '<div class="hop-hudr"></div></div>' +
      (split ? '<div class="hop-lane top"></div><div class="hop-lane bot"></div><div class="hop-divider"></div>' : '') +
      (local ? '<div class="hop-zones" aria-hidden="true"><div class="z top"><span>' + ic('up', 'sm') + '按住這半邊＝<b>' + esc(cfg.rival.name === '玩家 2' ? '玩家 2' : '玩家 2・' + cfg.rival.name) + '</b></span></div><div class="z bot"><span>' + ic('up', 'sm') + '按住這半邊＝<b>' + esc('玩家 1・' + myName()) + '</b></span></div></div>' : '') +
      '<div class="hop-combo" aria-hidden="true"></div>' +
      '<div class="hop-bubble" aria-live="polite"></div>' +
      '<div class="hop-ctl"></div>' +
      (solo && hand !== 'off' ? '<button type="button" class="hop-press" aria-label="按住蓄力，放開起跳。向上滑取消" aria-pressed="false">' +
        '<i>' + ic('up') + '</i><span><b>按住蓄力</b><small>放開就跳</small></span></button>' : '') +
      (meter ? '<div class="hop-meter" aria-hidden="true"><span>再蓄力</span><i><b></b><em hidden></em></i><strong>0%</strong></div>' : '') +
      (!ST.seen.hint ? '<div class="hop-hint">' + ic('up', 'sm') + '按住螢幕蓄力，放開就跳</div>' : '');
    XTRA.k = -1; XTRA.meter = hudEl.querySelector('.hop-meter');
    XTRA.btn = hudEl.querySelector('.hop-press'); XTRA.pressed = false;
    HUDC.order = ''; HUDC.lanes = '';
    if (local) { var z = $('.hop-zones', hudEl); setTimeout(function () { if (z && z.isConnected) z.classList.add('out'); }, 4200); setTimeout(function () { if (z && z.isConnected) z.remove(); }, 4800); }
  }
  /** 派對、接力、合作：分數下面一排小頭像，看得到輪到誰、下一個是誰 */
  function orderHTML(list, cur, doneBefore) {
    return list.map(function (P, i) {
      var p = P.kind === 'me' ? { kind: 'me' } : P;
      return '<span class="' + (i === cur ? 'cur' : doneBefore && i < cur ? 'done' : '') + '" title="' + esc(P.kind === 'me' ? '你' : P.name) + '">' + avHTML(p, 'xs') + '</span>';
    }).join('');
  }
  var HUDC = { combo: 0, order: '', lanes: '' };
  var TURN = { last: null };
  function renderHud(st) {
    if (VIEW.name !== 'play' || !hudEl.firstChild) return;
    var sc = $('.hop-score', hudEl), b = sc && sc.querySelector(':scope > b'), sm = sc && sc.querySelector(':scope > small'), r = $('.hop-hudr', hudEl), ctl = $('.hop-ctl', hudEl);
    var noScore = st.mode === 'casual';
    if (b) b.textContent = noScore ? (st.who && st.who.kind === 'me' && GM.match ? GM.match.me.run.jumps : 0) : (st.score || 0);
    if (sm) {
      var t = '';
      if (noScore) t = '跳了幾下';
      else if (st.kind === 'party') t = esc(st.who.name) + '・第 ' + (st.party.i + 1) + '/' + st.party.n + ' 位';
      else if (st.kind === 'relay') t = '接力・' + esc(st.who.name) + '（' + (st.relay.done + 1) + '/' + st.relay.per + '）';
      else if (st.kind === 'coop') t = '合作・輪到 ' + esc(st.who.name);
      else if (st.level) t = '第 ' + st.level.n + ' 關・' + st.level.idx + '/' + st.level.count;
      else if (st.kind === 'ghost') t = '目標 ' + st.ghost.target;
      else if (PLAY && PLAY.cfg.best) t = '最高 ' + PLAY.cfg.best;
      sm.innerHTML = t;
    }
    if (r) {
      var h = '';
      if (st.left != null) h += '<span class="hop-timer' + (st.left <= 10 ? ' warn' : '') + '">' + ic('timer', 'sm') + Math.ceil(st.left) + '</span>';
      if (st.hearts != null) { h += '<span class="hop-hearts" aria-label="愛心 ' + st.hearts + '">'; for (var i = 0; i < st.max; i++) h += ic(i < st.hearts ? 'heartF' : 'heart', 'sm' + (i < st.hearts ? ' on' : '')); h += '</span>'; }
      if (st.kind === 'party') h += '<span class="hop-timer">' + ic('timer', 'sm') + st.party.left + '</span>';
      if (st.relay) h += '<span class="hop-tag">第 ' + st.relay.idx + ' 格</span>';
      if (r.__h !== h) { r.__h = h; r.innerHTML = h; }   // 跟上次產生的字串比（瀏覽器讀回來的 innerHTML 會改寫 SVG，直接比永遠不一樣）
    }
    var ord = $('.hop-order', hudEl), M0 = GM && GM.match;
    if (ord && M0) {
      var oh = '';
      if (st.kind === 'party' && M0.order) oh = orderHTML(M0.order, st.party.i, true);
      else if (st.kind === 'relay' && M0.team) oh = orderHTML(M0.team.map(function (P) { return { kind: P.kind, name: P.name, id: P.id, avatar: P.avatar }; }), st.relay.i, false);
      else if (st.kind === 'coop' && M0.players) oh = orderHTML(M0.players.map(function (P) { return { kind: P.kind, name: P.name, id: P.id, avatar: P.avatar }; }), st.cur, false);
      if (HUDC.order !== oh) { HUDC.order = oh; ord.innerHTML = oh; }
    }
    // 雙人：上下兩半的名牌（頭像、跟跑道同色）、進度
    if (st.race || st.ghost) {
      var top = $('.hop-lane.top', hudEl), bot = $('.hop-lane.bot', hudEl), rv = PLAY && PLAY.cfg.rival, lh = '';
      var loc = rv && rv.kind === 'local';
      if (st.race) {
        var me = st.race[0], op = st.race[1], g = me.goal;
        var opAv = loc ? '<span class="hop-av xs p2">2P</span>' : avHTML(rv || op, 'xs');
        lh = opAv + '<b>' + esc(op.name) + (rv ? guestTag(rv) : '') + '</b><span class="hop-prog"><i style="width:' + Math.round(op.idx / g * 100) + '%"></i></span><em>' + op.idx + '/' + g + '</em>' + '\u0001' +
          (loc ? '<span class="hop-av xs p1">1P</span>' : avHTML({ kind: 'me' }, 'xs')) + '<b>' + esc(me.name) + '</b><span class="hop-prog me"><i style="width:' + Math.round(me.idx / g * 100) + '%"></i></span><em>' + me.idx + '/' + g + '</em>';
      } else {
        lh = ic('ghost', 'sm') + '<b>' + esc(st.ghost.name) + '</b><em>' + st.ghost.score + (st.ghost.done ? '（停了）' : '') + '</em>\u0001' + avHTML({ kind: 'me' }, 'xs') + '<b>' + esc(myName()) + '</b><em>' + (st.score || 0) + '</em>';
      }
      if (HUDC.lanes !== lh) { HUDC.lanes = lh; var parts = lh.split('\u0001'); if (top) top.innerHTML = parts[0]; if (bot) bot.innerHTML = parts[1]; }
    }
    if (st.combo !== HUDC.combo) {
      HUDC.combo = st.combo;
      var cb = $('.hop-combo', hudEl);
      if (cb) { if (st.combo >= 2) { cb.textContent = st.combo + ' 連擊'; cb.classList.remove('on'); void cb.offsetWidth; cb.classList.add('on'); } else cb.classList.remove('on'); }
    }
    if (ctl) {
      var c = '';
      if (st.kind === 'party' && st.party.ai && !st.frozen && !st.over) c = '<button type="button" class="hop-btn sm" data-a="fast">' + ic('fast') + (st.party.speed > 1 ? '正常速度' : '快轉') + '</button><button type="button" class="hop-btn sm" data-a="skip">' + ic('skip') + '略過</button>';
      if (st.mode === 'casual' && !st.over) c = '<button type="button" class="hop-btn sm" data-a="finish">' + ic('check') + '結束</button>';
      if (ctl.__c !== c) { ctl.__c = c; ctl.innerHTML = c; }   // 只有內容真的變了才重畫：不然「快轉／略過」每次分數一變就被換掉，按下去到放開之間按鈕不見，點了沒反應
    }
  }
  function addPop(p) {
    if (VIEW.name !== 'play') return;
    while (popsEl.childNodes.length > 10) popsEl.removeChild(popsEl.firstChild);
    var el = document.createElement('div');
    el.className = 'hop-pop ' + p.cls + (p.mine ? '' : ' far');
    el.style.left = p.x.toFixed(1) + 'px'; el.style.top = p.y.toFixed(1) + 'px';
    el.innerHTML = esc(p.text) + (p.sub ? '<small>' + esc(p.sub) + '</small>' : '');
    popsEl.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1300);
  }
  function countdown(done) {
    var n = 3, el = document.createElement('div');
    el.className = 'hop-count'; el.setAttribute('aria-live', 'assertive'); ui.appendChild(el);
    var step = function () {
      if (VIEW.name !== 'play') { el.remove(); return; }
      if (n > 0) { el.textContent = n; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); sfx('beep'); n--; setTimeout(step, 700); }
      else { el.textContent = '跳！'; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on', 'go'); sfx('go'); setTimeout(function () { el.remove(); }, 600); done(); }
    };
    step();
  }
  function banner(title, sub, ms) {
    var el = document.createElement('div'); el.className = 'hop-flashmsg'; el.innerHTML = '<b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '');
    ui.appendChild(el); setTimeout(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 300); }, ms || 1000);
  }
  /** 派對、接力：輪到誰（上方三分之一的小卡：上一位的分數、這一位、接下來的順序） */
  function onTurn(info) {
    if (info.quick) { var b2 = $('.hop-score > small', hudEl); if (b2) b2.textContent = '合作・輪到 ' + info.who.name; if (info.human && GM.match && GM.match.players.every(function (P) { return P.kind !== 'ai'; })) toast('輪到 ' + info.who.name, 900); return; }
    $$('.hop-banner').forEach(function (x) { x.remove(); });
    var who = info.who, p = who.kind === 'me' ? { kind: 'me' } : who, human = info.human;
    var auto = !human || (info.kind === 'relay' && (info.humans || 1) <= 1 && !info.first);
    var lvTxt = who.kind === 'ai' ? 'AI・' + (E.AI_LEVELS[who.level] || {}).zh : who.kind === 'local' ? '本機玩家' : '';
    var head = info.kind === 'party' ? '第 ' + (info.i + 1) + ' / ' + info.n + ' 位' : info.first ? '接力開始' : '交棒';
    var prev = TURN.last && Date.now() - TURN.last.at < 6000 ? TURN.last : null; TURN.last = null;
    if (prev) { toastEl.classList.remove('on'); clearTimeout(tT); }
    var M0 = GM && GM.match, list = M0 ? (info.kind === 'party' ? M0.order : M0.team) : null;
    var strip = list && list.length > 1 ? '<div class="hop-order big" aria-hidden="true">' + orderHTML(list.map(function (P) { return { kind: P.kind, name: P.name, id: P.id, avatar: P.avatar }; }), info.i, info.kind === 'party') + '</div>' : '';
    var el = document.createElement('div'); el.className = 'hop-banner'; el.setAttribute('role', 'status');
    el.innerHTML = (prev ? '<p class="hop-banner-prev">' + esc(prev.name) + ' 拿到 <b>' + prev.score + '</b> 分</p>' : '') +
      '<div class="hop-banner-m">' + avHTML(p, 'lg') + '<div><small>' + esc(head) + '</small><b>' + esc(who.kind === 'me' ? '輪到你' : '輪到 ' + who.name) + guestTag(who) + '</b>' + (lvTxt ? '<em>' + esc(lvTxt) + '</em>' : '') + '</div></div>' + strip +
      (auto ? '' : '<button type="button" class="hop-btn pri" data-a="go">' + ic('play') + (human && info.kind !== 'relay' ? '準備好了' : '開始') + '</button>');
    ui.appendChild(el);
    sfx('pop');
    var go = function () { if (!el.parentNode) return; el.classList.add('out'); setTimeout(function () { el.remove(); }, 250); if (GM.match && GM.match.frozen) GM.go(); };
    el.addEventListener('click', function (e) { if (e.target.closest('[data-a="go"]')) { e.stopPropagation(); go(); } });
    if (auto) setTimeout(go, who.kind === 'me' ? 900 : (prev ? 1500 : 1100));
  }

  // ───────── 夥伴的話 ─────────
  var BUB = { at: 0, t: 0, model: 0 };
  var BIG = { skill: 1, record: 1, end: 1, rivalWin: 1, rivalLose: 1, teamWin: 1, teamLose: 1, goal: 1, start: 1 };
  function onComp(ev, data) {
    var who = data && data.who; if (!who) return;
    var now = Date.now();
    if (!BIG[ev] && now - BUB.at < 2600) return;
    if (now - BUB.model < 6000 && !BIG[ev]) return;   // 模型剛說完一句，先不插話
    var line = D.line(who.persona, ev, data.n);
    if (ev === 'skill' && data.skill) { var sk = E.SKILLS[data.skill]; line = (sk ? '「' + sk.zh + '」' : '') + D.line(who.persona, 'skill'); }
    if (!line) return;
    if (PLAY) PLAY.lastLine = line;
    bubble(who, line, D.REACT[ev] || 'chat');
    var c = charById(who.id); if (c) speak(line, c, false);
  }
  function bubble(who, text, react, model) {
    var el = $('.hop-bubble', hudEl); if (!el) return;
    BUB.at = Date.now(); if (model) BUB.model = BUB.at;
    var p = who.kind === 'me' ? { kind: 'me' } : (charById(who.id) || who);
    el.innerHTML = avHTML(p) + '<div><small>' + esc(who.name) + (model ? '<i class="hop-tag ai">AI 生成</i>' : '') + '</small><p>' + esc(text) + '</p></div>' + (react ? '<i class="hop-react">' + ic(react) + '</i>' : '');
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    clearTimeout(BUB.t); BUB.t = setTimeout(function () { el.classList.remove('on'); }, 3600 + text.length * 90);
  }

  // ───────── 結算 ─────────
  function onEnd(res) {
    if (!PLAY) return;
    PLAY.res = res;
    setTimeout(function () {
      if (!PLAY || PLAY.res !== res || VIEW.name !== 'play') return;
      reward(res);
      show('result', res);
      sfx(res.win || res.clear || res.record ? 'win' : res.fail ? 'lose' : 'bonus');
      palAfterGame(res);
    }, 650);
  }
  function addBoard(mode, e) {
    var L = ST.board[mode] = (ST.board[mode] || []).filter(function (x) { return x.id !== e.id || x.score > e.score; });
    if (!L.some(function (x) { return x.id === e.id; })) L.push(e);
    L.sort(function (a, b) { return b.score - a.score; }); if (L.length > 30) L.length = 30;
  }
  function reward(res) {
    var st = ST.stats, gain = 0, rec = false, prevBest = ST.best[res.mode] || 0;
    st.games++; st.jumps += res.jumps || 0; st.perfects += res.perfects || 0; st.bestCombo = Math.max(st.bestCombo, res.maxCombo || 0);
    st.chests += res.stats.chests || 0; st.musics += res.stats.musics || 0; st.portals += res.stats.portals || 0; st.springs += res.stats.springs || 0; st.play += res.dur || 0;
    (res.themes || []).forEach(function (t) { st.themes[t] = 1; });
    gain += res.candy || 0;
    var scoring = res.kind === 'solo' && (res.mode === 'classic' || res.mode === 'timed' || res.mode === 'dream');
    if (scoring) {
      gain += Math.min(60, Math.floor(res.score / 8));
      if (res.score > prevBest) { ST.best[res.mode] = res.score; rec = prevBest > 0; }
      addBoard(res.mode, { id: 'me', kind: 'me', name: myName(), score: res.score, at: Date.now() });
    }
    if (res.kind === 'solo' && res.level && res.clear) {
      var was = ST.lv[res.level] || 0; if (res.stars > was) { gain += (res.stars - was) * 5; ST.lv[res.level] = res.stars; }
      st.maxLevel = Math.max(st.maxLevel, res.level);
    }
    if (res.kind === 'coop' && res.clear) { var w2 = ST.co[res.coop] || 0; if (res.stars > w2) { gain += (res.stars - w2) * 5; ST.co[res.coop] = res.stars; } st.coopMax = Math.max(st.coopMax, res.coop); }
    if (res.kind === 'race' && res.win) { gain += 10; st.raceWins++; }
    if (res.kind === 'ghost' && res.win) { gain += 15; st.ghostWins++; }
    if (res.kind === 'party') {
      if (res.win) gain += 10; if (res.n >= 8) st.party8++;
      res.ranking.forEach(function (r) { var w = r.who; addBoard('party', { id: w.kind === 'me' ? 'me' : w.id, kind: w.kind === 'me' ? 'me' : w.kind === 'local' ? 'local' : (charById(w.id) || {}).kind === 'char' ? 'char' : 'ai', name: w.name, avatar: w.avatar || '', score: r.score, at: Date.now() }); });
    }
    if (res.kind === 'relay') { gain += Math.min(40, Math.floor(res.score / 10)); st.relayBest = Math.max(st.relayBest, res.idx || 0); }
    if (res.kind === 'race' && res.ranking) res.ranking.forEach(function (r) { if (r.who.kind === 'ai') addBoard('classic', { id: r.who.id, kind: (charById(r.who.id) || {}).kind === 'char' ? 'char' : 'ai', name: r.who.name, avatar: r.who.avatar || '', score: r.score, at: Date.now(), via: 'race' }); });
    // 夥伴的回憶
    var tk = PLAY && talker(PLAY.cfg);
    if (tk) {
      var pal = ST.pals[tk.id] = ST.pals[tk.id] || { name: tk.name, games: 0, best: 0, last: 0 };
      pal.name = tk.name; pal.games++; pal.best = Math.max(pal.best, res.score || 0); pal.last = Date.now();
      st.palMax = Math.max(st.palMax, pal.games);
      res.palGames = pal.games;
    }
    if (res.code) { ST.codes = [{ code: res.code, score: res.base, mode: res.mode, theme: res.theme, at: Date.now() }].concat(ST.codes.filter(function (c) { return c.code !== res.code; })).slice(0, 12); }
    ST.hist = [{ mode: res.mode, kind: res.kind, score: res.score, at: Date.now(), comp: tk ? tk.id : '' }].concat(ST.hist).slice(0, 30);
    st.owned = ownedCount();
    st.threeStars = Object.keys(ST.lv).filter(function (k) { return ST.lv[k] >= 3; }).length;
    var news = [];
    var ctx = Object.assign({}, st, { best: ST.best });
    D.ACH.forEach(function (a) { if (!ST.ach[a.id] && a.test(ctx)) { ST.ach[a.id] = Date.now(); news.push(a); gain += a.candy; } });
    ST.candy += gain;
    res.gain = gain; res.record = rec; res.prevBest = prevBest; res.newAch = news;
    save();
  }
  function starsHTML(n) { return '<span class="hop-stars big">' + [1, 2, 3].map(function (k) { return k <= n ? ic('starF', 'on') : ic('star'); }).join('') + '</span>'; }
  function resultHTML(res) {
    if (!res) return '';
    var title = '', big = '', sub = '', extra = '', btns = '';
    var th = (D.THEMES[res.theme] || {}).zh || '';
    var stats = '<div class="hop-res-stats"><span><b>' + (res.jumps || 0) + '</b>跳</span><span><b>' + (res.perfects || 0) + '</b>完美落地</span><span><b>' + (res.maxCombo || 0) + '</b>最長連擊</span>' + (res.chests ? '<span><b>' + res.chests + '</b>寶箱</span>' : '<span><b>' + fmtT(res.dur) + '</b>時間</span>') + '</div>';
    if (res.kind === 'solo') {
      if (res.level) {
        title = '第 ' + res.level + ' 關・' + th;
        big = res.clear ? '<div class="hop-res-big clear">過關！</div>' + starsHTML(res.stars) : '<div class="hop-res-big">差一點</div><p class="hop-res-sub">跳到第 ' + res.idx + ' / ' + res.count + ' 格</p>';
        btns = (res.clear && res.level < E.LEVELS ? '<button type="button" class="hop-btn pri" data-a="nextLv" data-focus>' + ic('play') + '下一關</button>' : '') + '<button type="button" class="hop-btn' + (res.clear ? '' : ' pri') + '" data-a="again"' + (res.clear ? '' : ' data-focus') + '>' + ic('refresh') + (res.clear ? '再挑戰三星' : '再試一次') + '</button><button type="button" class="hop-btn" data-a="levels">' + ic('flag') + '關卡列表</button>';
      } else if (res.mode === 'casual') {
        title = '休閒・' + th; big = '<div class="hop-res-big"><span data-count="' + res.jumps + '">' + res.jumps + '</span><small>跳</small></div>';
        btns = '<button type="button" class="hop-btn pri" data-a="again" data-focus>' + ic('refresh') + '再跳一會兒</button>';
      } else {
        title = modeZh(res.mode) + '・' + th;
        var first = !res.prevBest, gap = res.prevBest - res.score;
        var subTxt = res.record ? '之前最高 ' + res.prevBest + '，多了 ' + (res.score - res.prevBest) + ' 分' : first ? '第一局！' + (res.score ? '這就是你的最高分' : '再試一次看看') : gap > 0 ? '最高 ' + res.prevBest + '・距離最高還差 ' + gap + ' 分' : '追平最高 ' + res.prevBest;
        big = '<div class="hop-res-big' + (res.record ? ' rec' : '') + '"><span data-count="' + res.score + '">' + res.score + '</span>' + (res.record ? '<span class="hop-new">新紀錄</span>' : '') + '</div><p class="hop-res-sub">' + subTxt + (res.score !== res.base ? '・夥伴技能加了 ' + (res.score - res.base) + ' 分' : '') + '</p>';
        btns = '<button type="button" class="hop-btn pri" data-a="again" data-focus>' + ic('refresh') + '再玩一次</button>';
      }
    } else if (res.kind === 'ghost') {
      title = '挑戰碼・' + th;
      big = '<div class="hop-res-big ' + (res.win ? 'clear' : '') + '">' + (res.win ? '贏了！' : '再一次？') + '</div><p class="hop-res-sub">你 <b>' + res.score + '</b> 分　vs　' + esc(res.ghost.name) + ' <b>' + res.ghost.score + '</b> 分</p>';
      btns = '<button type="button" class="hop-btn pri" data-a="again" data-focus>' + ic('refresh') + '再挑戰一次</button>';
    } else if (res.kind === 'race') {
      var me = res.ranking[0], op = res.ranking[1];
      title = '雙人競速・' + th;
      big = '<div class="hop-res-big ' + (res.win ? 'clear' : '') + '">' + (res.win ? '你贏了！' : op.who.kind === 'local' ? esc(op.who.name) + ' 贏了！' : '輸了一點點') + '</div>';
      extra = '<ol class="hop-rank sm">' + res.ranking.slice().sort(function (a, b) { return (b.win ? 1 : 0) - (a.win ? 1 : 0) || b.idx - a.idx; }).map(function (r, i) {
        return '<li class="' + (r.who.kind === 'me' ? 'me' : '') + '"><span class="n">' + (i + 1) + '</span>' + avHTML(r.who.kind === 'me' ? { kind: 'me' } : r.who) + '<b>' + esc(r.who.name) + guestTag(r.who) + '</b><small>' + (r.time != null ? r.time.toFixed(1) + ' 秒' : '第 ' + r.idx + ' 格') + '・掉了 ' + r.falls + ' 次</small><em>' + r.perfects + '<small> 完美</small></em></li>';
      }).join('') + '</ol>';
      stats = ''; void me;
      btns = '<button type="button" class="hop-btn pri" data-a="again" data-focus>' + ic('refresh') + '再比一場</button>';
    } else if (res.kind === 'party') {
      title = '多人派對・' + th;
      var first = res.ranking[0];
      big = '<div class="hop-res-big clear">' + esc(first ? (first.who.kind === 'me' ? '你' : first.who.name) : '') + ' 第一名！</div>';
      extra = '<ol class="hop-rank sm">' + res.ranking.map(function (r, i) {
        return '<li class="' + (r.who.kind === 'me' ? 'me' : '') + '"><span class="n">' + (i < 3 ? ic('crown', 'r' + i) : i + 1) + '</span>' + avHTML(r.who.kind === 'me' ? { kind: 'me' } : r.who) + '<b>' + esc(r.who.name) + guestTag(r.who) + '</b><small>' + r.jumps + ' 跳・完美 ' + r.perfects + '</small><em>' + r.score + '</em></li>';
      }).join('') + '</ol>';
      stats = '';
      btns = '<button type="button" class="hop-btn pri" data-a="again" data-focus>' + ic('refresh') + '再辦一場</button>';
    } else if (res.kind === 'relay') {
      title = '接力・' + th;
      big = '<div class="hop-res-big"><span data-count="' + res.score + '">' + res.score + '</span></div><p class="hop-res-sub">整隊跳到第 ' + res.idx + ' 格</p>';
      extra = '<ol class="hop-rank sm">' + res.contrib.map(function (r, i) {
        return '<li class="' + (r.who.kind === 'me' ? 'me' : '') + '"><span class="n">' + (i + 1) + '</span>' + avHTML(r.who.kind === 'me' ? { kind: 'me' } : r.who) + '<b>' + esc(r.who.name) + guestTag(r.who) + '</b><small>' + r.jumps + ' 跳・完美 ' + r.perfects + '</small><em>+' + r.score + '</em></li>';
      }).join('') + '</ol>';
      stats = '';
      btns = '<button type="button" class="hop-btn pri" data-a="again" data-focus>' + ic('refresh') + '再接力一次</button>';
    } else if (res.kind === 'coop') {
      title = '合作第 ' + res.coop + ' 關・' + th;
      big = res.clear ? '<div class="hop-res-big clear">一起過關！</div>' + starsHTML(res.stars) : '<div class="hop-res-big">愛心用完了</div>';
      btns = (res.clear && res.coop < E.COOP_LEVELS ? '<button type="button" class="hop-btn pri" data-a="nextCo" data-focus>' + ic('play') + '下一關</button>' : '') + '<button type="button" class="hop-btn' + (res.clear ? '' : ' pri') + '" data-a="again"' + (res.clear ? '' : ' data-focus') + '>' + ic('refresh') + '再試一次</button><button type="button" class="hop-btn" data-a="coopmap">' + ic('coop') + '關卡列表</button>';
    }
    var line = '', tk = PLAY && talker(PLAY.cfg);
    if (tk) {
      var ev = res.kind === 'race' ? (res.win ? 'rivalLose' : 'rivalWin') : res.kind === 'coop' ? (res.clear ? 'teamWin' : 'teamLose') : res.record ? 'record' : res.clear ? 'goal' : 'end';
      line = (PLAY.endLine = PLAY.endLine || D.line(tk.persona, ev));
      var aiLine = !!PLAY.endLineAI;
      extra += '<div class="hop-res-pal">' + avHTML(tk) + '<div><small>' + esc(tk.name) + guestTag(tk) + (res.palGames ? '・一起玩了 ' + res.palGames + ' 局' : '') + '<i class="hop-tag ai" data-ai-tag' + (aiLine ? '' : ' hidden') + '>AI 生成</i></small><p data-pal-line' + (aiLine ? ' data-ai="1"' : '') + '>' + esc(line) + '</p></div></div>';
    }
    if (res.newAch && res.newAch.length) extra += '<div class="hop-res-ach">' + res.newAch.map(function (a) { return '<span>' + ic('medal', 'sm') + '新成就「' + esc(a.zh) + '」<b>+' + a.candy + '</b></span>'; }).join('') + '</div>';
    var share = '<button type="button" class="hop-btn" data-a="shareMenu">' + ic('share') + '分享</button>' + (res.code ? '<button type="button" class="hop-btn" data-a="codeOut">' + ic('ghost') + '挑戰碼</button>' : '');
    return '<div class="hop-scr hop-result"><div class="hop-res" role="dialog" aria-label="結算">' +
      '<div class="hop-res-h">' + esc(title) + '</div>' + big + stats +
      (res.gain ? '<div class="hop-res-candy">' + ic('candy') + '＋' + res.gain + ' 糖果</div>' : '') + extra +
      '<div class="hop-res-btns">' + btns + share + '<button type="button" class="hop-btn ghost" data-a="home">' + ic('home') + '主畫面</button></div>' +
      (res.kind === 'solo' && res.altered && (res.mode === 'classic' || res.mode === 'dream') ? '<p class="hop-note">這局用了夥伴技能救回來，不能做成挑戰碼。</p>' : '') +
      '</div></div>';
  }

  // ───────── 分享、挑戰碼 ─────────
  function resultCard(res) {
    var Wd = 1080, Hd = 1350, c = document.createElement('canvas'); c.width = Wd; c.height = Hd;
    var g = c.getContext('2d'), th = (SC && SC.THEME[res.theme]) || { bg: ['#FFE3EE', '#D9F2E8'] };
    var gr = g.createLinearGradient(0, 0, 0, Hd); gr.addColorStop(0, th.bg[0]); gr.addColorStop(1, th.bg[1]); g.fillStyle = gr; g.fillRect(0, 0, Wd, Hd);
    var rr = function (x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    try {
      // 裁切範圍以你的角色為中心（找不到角色就取畫面中間偏下）
      var snap = SC.snapshot(1000), sh = 700, k = 1000 / Math.max(1, SC.W), cy = snap.height * 0.55;
      var me = GM && GM.match && GM.match.me; if (me && me.R) { var pj = SC.project(me.R.pos.x, me.R.pos.y + 0.6, me.R.pos.z, me.view || 0); if (isFinite(pj.y)) cy = pj.y * k; }
      var sy = Math.round(clamp(cy - sh * 0.55, 0, Math.max(0, snap.height - sh)));
      g.save(); rr(40, 40, 1000, sh, 48); g.clip(); g.drawImage(snap, 0, sy, 1000, Math.min(sh, snap.height - sy), 40, 40, 1000, Math.min(sh, snap.height - sy)); g.restore();
    } catch (e) { /* 拍不到畫面就只放文字 */ }
    var dark = !!(D.THEMES[res.theme] && D.THEMES[res.theme].dark), ink = dark ? '#FFFFFF' : '#3B2F4A';
    g.fillStyle = 'rgba(255,255,255,' + (dark ? 0.14 : 0.72) + ')'; rr(40, 780, 1000, 520, 48); g.fill();
    g.fillStyle = ink; g.textAlign = 'center';
    g.font = '700 46px "Noto Sans TC", sans-serif'; g.fillText(GAME_NAME + '・' + (res.kind === 'solo' && res.level ? '第 ' + res.level + ' 關' : modeZh(res.mode)), Wd / 2, 860);
    g.font = '700 190px Fredoka, "Noto Sans TC", sans-serif'; g.fillText(res.kind === 'solo' && res.level ? (res.clear ? '★'.repeat(res.stars) + '☆'.repeat(3 - res.stars) : res.idx + '/' + res.count) : String(res.mode === 'casual' ? res.jumps : res.score), Wd / 2, 1050);
    g.font = '500 40px "Noto Sans TC", sans-serif';
    g.fillText('完美落地 ' + (res.perfects || 0) + ' 次・最長連擊 ' + (res.maxCombo || 0) + '・' + ((D.THEMES[res.theme] || {}).zh || ''), Wd / 2, 1130);
    var tk = PLAY && talker(PLAY.cfg);
    if (tk && PLAY.endLine) {
      g.font = '500 38px "Noto Sans TC", sans-serif'; g.fillText(tk.name + '：「' + PLAY.endLine.slice(0, 22) + '」', Wd / 2, PLAY.endLineAI ? 1188 : 1200);
      // 模型寫的台詞：圖上也標「AI 生成」，轉發出去也看得出來
      if (PLAY.endLineAI) { g.globalAlpha = 0.78; g.font = '700 28px "Noto Sans TC", sans-serif'; g.fillText('（這句台詞由 AI 生成）', Wd / 2, 1228); g.globalAlpha = 1; }
    }
    g.globalAlpha = 0.7; g.font = '500 30px "Noto Sans TC", sans-serif'; var d = new Date(); g.fillText('餘溫・遊戲中心　' + d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(), Wd / 2, 1262); g.globalAlpha = 1;
    return c.toDataURL('image/jpeg', 0.9);
  }
  function shareText(res) {
    var t = '在《' + GAME_NAME + '》' + (res.kind === 'solo' && res.level ? (res.clear ? '通過第 ' + res.level + ' 關，拿到 ' + res.stars + ' 顆星' : '挑戰第 ' + res.level + ' 關') : res.kind === 'race' ? (res.win ? '雙人競速贏了！' : '跑了一場雙人競速') : res.kind === 'party' ? '辦了一場 ' + res.n + ' 人派對' : res.kind === 'coop' ? '合作' + (res.clear ? '過關' : '挑戰') + '第 ' + res.coop + ' 關' : modeZh(res.mode) + '模式跳了 ' + res.score + ' 分');
    if (res.code) t += '\n來挑戰我：在遊戲的「挑戰碼」貼上 ' + res.code;
    return t;
  }
  function share(res) {
    try {
      var img = resultCard(res);
      sessionStorage.setItem('warmth.moments.compose', JSON.stringify({ imgs: [img], text: shareText(res), t: Date.now() }));
    } catch (e) { toast('結算圖太大，存不下來'); return; }
    if (W.live && W.go) { palEnd(); W.go('Moments'); } else toast('要在餘溫裡打開才能分享到朋友圈');
  }
  // 「分享」選單：朋友圈（結算圖＋文字，os/adapters.js 收 warmth.moments.compose）、ANGEL.NET（只帶文字，os/angel/an-main.js 收 an:compose）、複製文字。
  // 兩邊都只是打開發文框、把東西放好，要不要發、給誰看都由玩家自己按。
  function openShare(res) {
    var live = !!(W.live && W.go), off = live ? '' : ' disabled';
    var row = function (a, h, icon, title, sub, dis) { return '<button type="button" class="hop-row-pal" data-a="' + a + '"' + (dis || '') + '><span class="hop-av" style="--h:' + h + '">' + ic(icon) + '</span><span><b>' + title + '</b><small>' + sub + '</small></span></button>'; };
    openSheet('<h3>' + ic('share') + '分享這一局</h3>' + (live ? '' : '<p class="hop-note">要在餘溫裡打開，才能發到朋友圈和 ANGEL.NET；現在可以先複製文字。</p>') +
      '<div class="hop-col">' + row('share', 330, 'sparkle', '朋友圈', '附上結算圖，發布前可以改文字', off) + row('shareAn', 250, 'chat', 'ANGEL.NET', '只帶文字，發布前可以改、選誰看得到', off) +
      row('copyShare', 160, 'copy', '複製文字', res.code ? '連同挑戰碼，貼給朋友就能比' : '貼到想分享的地方') + '</div>');
  }
  function shareAn(res) {
    if (!(W.live && W.go)) { toast('要在餘溫裡打開才能發到 ANGEL.NET'); return; }
    var o = { text: shareText(res), t: Date.now() };
    try { if (typeof W.draftOwner === 'function') o.owner = W.draftOwner(); } catch (e) { /* 沒有 owner 就不帶 */ }
    try { sessionStorage.setItem('an:compose', JSON.stringify(o)); } catch (e) { toast('存不下分享文字'); return; }
    palEnd(); W.go('Angel');
  }
  function copyText(t, msg) {
    var ok = function () { toast(msg || '已複製，貼給好友就能挑戰'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, function () { fallbackCopy(t) ? ok() : toast('複製失敗，請長按選取'); });
    else if (fallbackCopy(t)) ok(); else toast('複製失敗，請長按選取');
  }
  function fallbackCopy(t) { try { var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); var r = document.execCommand('copy'); ta.remove(); return r; } catch (e) { return false; } }
  function codeOut(res) {
    var t = '來挑戰我在《' + GAME_NAME + '》' + modeZh(res.mode) + '模式的 ' + res.base + ' 分！打開遊戲的「挑戰碼」，貼上這段：' + res.code;
    openSheet('<h3>' + ic('ghost') + '挑戰碼</h3><p class="hop-note">好友貼上這段，就會在同一條路上跟你的幽靈比賽（記錄的是規則算出來的 ' + res.base + ' 分，不含夥伴技能加分）。</p>' +
      '<textarea readonly rows="4" class="hop-code" aria-label="挑戰碼">' + esc(t) + '</textarea>' +
      '<div class="hop-row"><button type="button" class="hop-btn pri" data-a="copyOut">' + ic('copy') + '複製</button>' + (navigator.share ? '<button type="button" class="hop-btn" data-a="shareOut">' + ic('share') + '傳給…</button>' : '') + '</div>');
    SHEET.text = t;
  }
  function readCode(text) {
    var g = E.decodeGhost(text), box = $('.hop-codeinfo');
    if (!g) { if (box) box.innerHTML = text.trim() ? '<span class="bad">看不懂這段挑戰碼，確認有沒有貼完整（HOP1- 開頭）。</span>' : ''; return null; }
    var rp = E.replay(g);
    if (!rp.ok) { if (box) box.innerHTML = '<span class="bad">這段挑戰碼的分數對不上，可能被改過或不完整。</span>'; return null; }
    if (box) box.innerHTML = ic('ghost', 'sm') + '<b>' + esc(g.name || '好友') + '</b>・' + esc(modeZh(g.mode === 'dream' ? 'dream' : 'classic')) + '・' + esc((D.THEMES[g.theme] || {}).zh || '') + '・<b>' + g.score + '</b> 分（' + g.jumps.length + ' 跳）';
    return g;
  }

  // ═════════════════════════ 底部面板（sheet） ═════════════════════════
  var SHEET = { open: false, text: '', version: 0, kind: '' };
  /** 換一張面板時，上一張的 onClose（例如暫停面板的「繼續遊戲」）不能留下來 */
  function openSheet(html, cls, back) {
    var version = ++SHEET.version;
    SHEET.onClose = null; SHEET.kind = cls || '';
    sheetWrap.inert = false;
    sheetWrap.innerHTML = '<div class="hop-shade" data-a="closeSheet"></div><div class="hop-sheet ' + (cls || '') + (back ? ' has-back' : '') + '" role="dialog" aria-modal="true">' +
      (back ? '<button type="button" class="hop-ib hop-back" data-a="' + back.a + '" aria-label="' + esc(back.label) + '">' + ic('back') + '</button>' : '') +
      '<button type="button" class="hop-ib hop-x" data-a="closeSheet" aria-label="關閉">' + ic('close') + '</button>' + html + '</div>';
    sheetWrap.hidden = false; SHEET.open = true;
    requestAnimationFrame(function () { if (version !== SHEET.version) return; sheetWrap.classList.add('on'); var f = sheetWrap.querySelector('[data-focus]') || sheetWrap.querySelector('.hop-sheet button:not(.hop-x), .hop-sheet input, .hop-sheet textarea'); if (f && !('ontouchstart' in window)) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } });
  }
  function closeSheet() {
    if (!SHEET.open) return;
    var version = ++SHEET.version, onClose = SHEET.onClose;
    SHEET.open = false; SHEET.onClose = null;
    sheetWrap.inert = true;
    sheetWrap.classList.remove('on');
    // Resume only after this overlay is out of the pointer path. A newer
    // panel or a different match supersedes the closing transition.
    setTimeout(function () {
      if (version !== SHEET.version || SHEET.open) return;
      sheetWrap.hidden = true;
      sheetWrap.innerHTML = '';
      if (onClose) onClose();
    }, reduced() ? 0 : 220);
  }
  function openPause() {
    if (!GM || !GM.busy) return;
    resetInput();
    GM.pause(true);
    openSheet('<h3>暫停</h3><div class="hop-col">' +
      '<button type="button" class="hop-btn pri big" data-a="resume" data-focus>' + ic('play') + '繼續</button>' +
      '<button type="button" class="hop-btn big" data-a="restart">' + ic('refresh') + '重新開始</button>' +
      '<div class="hop-row"><button type="button" class="hop-btn big" data-a="settings">' + ic('gear') + '設定</button><button type="button" class="hop-btn big" data-a="rules">' + ic('help') + '玩法</button></div>' +
      '<button type="button" class="hop-btn big ghost" data-a="quit">' + ic('home') + '回主畫面</button></div>', 'pause');
    var match = GM.match;
    SHEET.onClose = function () {
      if (!GM || GM.match !== match || !match || !match.paused || VIEW.name !== 'play') return;
      if (document.hidden || AWAY.park || AWAY.cover) { openPause(); return; }
      GM.pause(false);
    };
  }
  /** 從暫停面板打開的設定、玩法：關掉時回到暫停面板（不直接繼續遊戲） */
  function fromPause() { return SHEET.open && SHEET.kind === 'pause' && VIEW.name === 'play' && !!(GM && GM.busy && GM.match && GM.match.paused); }
  function backToPause() {
    SHEET.onClose = function () { if (GM && GM.busy && GM.match && GM.match.paused && VIEW.name === 'play') openPause(); };
  }
  function openSettings(opt) {
    opt = opt || {};
    var fp = fromPause(), s = ST.set, tg = function (k, label, desc, icn) { return '<label class="hop-tg">' + ic(icn) + '<span><b>' + esc(label) + '</b>' + (desc ? '<small>' + esc(desc) + '</small>' : '') + '</span><input type="checkbox" data-set="' + k + '"' + (s[k] ? ' checked' : '') + '><i></i></label>'; };
    var sl = function (k, label) { return '<label class="hop-sl"><span>' + esc(label) + '</span><input type="range" min="0" max="1" step="0.05" value="' + (+s[k]) + '" data-set="' + k + '"></label>'; };
    openSheet('<h3>' + ic('gear') + '設定</h3>' + (BOOT.err && !SC ? '<p class="hop-note warn">請選擇輕量畫面後再試一次。</p>' : '') + '<div class="hop-set">' +
      tg('sfx', '音效', '', 'volume') + sl('vSfx', '音效音量') + tg('music', '背景音樂', '', 'music') + sl('vMusic', '音樂音量') +
      tg('voice', '夥伴說話的聲音', '用裝置的語音唸夥伴的台詞', 'voice') +
      tg('ai', '夥伴用 AI 模型聊天', '開始和結束時讓角色自己說一句，會記在你們的聊天裡（會用到 AI 額度）', 'chat') +
      tg('haptics', '震動', '落地、Perfect 時輕輕震一下', 'vibrate') +
      tg('guide', '休閒模式顯示落點', '', 'eye') +
      '<label class="hop-field"><span>單人蓄力鍵</span><select data-local="hand">' +
      [['auto','自動（手機右側）'],['left','左手'],['right','右手'],['off','隱藏按鍵']].map(function (a) {
        return '<option value="' + a[0] + '"' + (a[0] === hand ? ' selected' : '') + '>' + a[1] + '</option>';
      }).join('') + '</select></label>' +
      '<p class="hop-note">按住蓄力鍵時，上滑可取消。也能直接按住遊戲畫面，放開就跳。</p>' +
      tg('reduce', '減少動態', '少一點粒子和閃光', 'leaf') +
      '<label class="hop-field"><span>這台裝置的畫面</span><select data-local="display"' + (BOOT.busy ? ' disabled' : '') + '>' +
      [['auto','自動'],['3d','3D'],['flat','輕量']].map(function (a) {
        return '<option value="' + a[0] + '"' + (a[0] === display ? ' selected' : '') + '>' + a[1] + '</option>';
      }).join('') + '</select></label><p class="hop-note" data-rendered></p>' +
      '<label class="hop-field"><span>畫質</span><select data-set="quality">' + [['auto', '自動'], ['high', '高'], ['mid', '中'], ['low', '低（省電）']].map(function (q) { return '<option value="' + q[0] + '"' + (s.quality === q[0] ? ' selected' : '') + '>' + q[1] + '</option>'; }).join('') + '</select></label>' +
      '<label class="hop-field"><span>你的名字（挑戰碼、派對裡顯示）</span><input type="text" maxlength="12" data-set="name" value="' + esc(s.name || '') + '" placeholder="你"></label>' +
      '</div>', 'settings', fp ? { a: 'pause', label: '返回暫停選單' } : null);
    if (fp) backToPause();
    updateDisplay();
    if (opt.focus === 'name') {
      requestAnimationFrame(function () { requestAnimationFrame(function () {
        var f = $('[data-set="name"]', sheetWrap); if (!f) return;
        try { f.scrollIntoView({ block: 'center' }); } catch (e) { /* 略過 */ }
        try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
      }); });
    }
  }
  /** 玩法：怎麼跳、怎麼算分、特殊平台、九種玩法（文字都從規則資料來） */
  function openRules() {
    var fp = fromPause();
    var spIc = { spring: 'spring', music: 'music', chest: 'gift', ice: 'ice', move: 'move', spin: 'refresh', portal: 'portal', rainbow: 'palette', hidden: 'eye' };
    var sps = E.SPECIALS.map(function (k) { var t = (D.SPECIAL_ZH[k] || '').split('：'); return '<li><span class="hop-ri">' + ic(spIc[k] || 'sparkle') + '</span><b>' + esc(t[0]) + '</b><small>' + esc(t[1] || '') + '</small></li>'; }).join('');
    var modes = D.MODES.map(function (m) { return '<li><span class="hop-ri m-' + m.id + '">' + ic(m.ic) + '</span><b>' + esc(m.zh) + '<em>' + MODE_PLAYERS[m.id] + '</em></b><small>' + esc(m.d) + '</small></li>'; }).join('');
    openSheet('<h3>' + ic('help') + '玩法</h3>' +
      '<section class="hop-rule"><h4>一、按住蓄力，放開就跳</h4>' +
      '<div class="hop-demo" aria-hidden="true"><span class="pf a"></span><span class="pf b"><i></i></span><span class="bun">' + ic('bunny') + '</span><span class="bar"><i></i></span></div>' +
      '<p>按住螢幕，兔兔會蹲下來蓄力：<b>按越久跳越遠</b>，大約 ' + E.T_FULL + ' 秒蓄滿。放開就往下一個平台跳。跳太近會停在原地，跳太遠或太短就掉下去。鍵盤可以用空白鍵。</p></section>' +
      '<section class="hop-rule"><h4>二、怎麼算分</h4><ul class="hop-score-list">' +
      '<li><b>+1</b><span>落在平台上</span></li>' +
      '<li><b>+2</b><span>落在正中央的小圈（完美落地，畫面會出現 Perfect）</span></li>' +
      '<li><b>+4・+6…</b><span>連續完美落地，每次多 2 分（最多 +32）；沒踩中心連擊就歸零</span></li>' +
      '<li><b>×2</b><span>彩虹平台：這一跳的分數加倍</span></li></ul></section>' +
      '<section class="hop-rule"><h4>三、特殊平台</h4><ul class="hop-rlist">' + sps + '</ul></section>' +
      '<section class="hop-rule"><h4>四、九種玩法</h4><ul class="hop-rlist modes">' + modes + '</ul></section>' +
      '<section class="hop-rule"><h4>五、夥伴</h4><p>可以帶一位角色當夥伴：TA 會跟在你後面跳、替你加油，不同人格有不同技能。標著「來賓」的是遊戲內建的示範角色。夥伴說的話大多是內建台詞；開著「夥伴用 AI 模型聊天」時，AI 寫的台詞會標「AI 生成」。</p></section>',
      'rules', fp ? { a: 'pause', label: '返回暫停選單' } : null);
    if (fp) backToPause();
  }
  function openPal(mode) {
    // mode：'comp'（夥伴）、'chibi'（Q 版造型）、'coop'（合作搭檔）、'addAI'（派對／接力加人）
    loadChars().then(function () {
      var list = mode === 'chibi' ? CH.list : pool(), cur = mode === 'comp' ? (ST.comp && ST.comp.id) : mode === 'chibi' ? ST.eq.chibi : mode === 'coop' ? ST.ui.coop.id : '';
      var rows = (mode === 'comp' ? '<button type="button" class="hop-row-pal' + (!cur ? ' on' : '') + '" data-a="palPick" data-id="">' + '<span class="hop-av empty">' + ic('close') + '</span><span><b>不帶夥伴</b><small>自己一個人跳</small></span></button>' : '') +
        (mode === 'coop' ? '<button type="button" class="hop-row-pal' + (ST.ui.coop.kind === 'local' ? ' on' : '') + '" data-a="palPick" data-id="@local"><span class="hop-av" style="--h:200">' + ic('phone') + '</span><span><b>同一支手機的朋友</b><small>兩個人輪流按</small></span></button>' : '') +
        list.map(function (p) {
          var sk = skillOf(p.persona);
          return '<button type="button" class="hop-row-pal' + (p.id === cur ? ' on' : '') + '" data-a="palPick" data-id="' + esc(p.id) + '">' + avHTML(p) + '<span><b>' + esc(p.name) + (p.kind === 'guest' ? '<i class="hop-tag">來賓</i>' : '') + '</b><small>' + esc(personaZh(p.persona)) + (mode === 'comp' ? '・技能「' + esc(sk.zh) + '」：' + esc(sk.d) : '') + '</small></span></button>';
        }).join('');
      var title = { comp: '選一位夥伴', chibi: 'Q 版造型：選一位角色', coop: '合作搭檔', addAI: '加入 AI 角色' }[mode];
      var note = mode === 'comp' ? (CH.list.length ? '夥伴會跟在你後面跳、替你加油，還會發動技能幫你。' : (W.live ? '還沒有角色，先到「角色搜尋」認識一位吧。也可以先找來賓陪你。' : '在餘溫裡打開，就能找你的角色一起玩。')) : '';
      if (mode !== 'chibi') note += '標著「來賓」的是遊戲內建的示範角色，不是你的角色。';
      openSheet('<h3>' + esc(title) + '</h3>' + (note ? '<p class="hop-note">' + esc(note) + '</p>' : '') + (mode === 'coop' || mode === 'addAI' ? lvPicker(mode === 'coop' ? (ST.ui.coop.lv || 3) : (SHEET.lv || 3), 'sheetLv') : '') + '<div class="hop-pals">' + rows + '</div>', 'pals');
      SHEET.palMode = mode; SHEET.lv = mode === 'coop' ? (ST.ui.coop.lv || 3) : (SHEET.lv || 3);
    });
  }
  function openCode() {
    openSheet('<h3>' + ic('ghost') + '挑戰碼</h3>' + codeBox(), 'code');
  }

  // ═════════════════════════ 點擊 ═════════════════════════
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]'); if (!b || !root.contains(b)) return;
    if (b.getAttribute('aria-disabled') === 'true' && b.getAttribute('data-a') !== 'lv' && b.getAttribute('data-a') !== 'co') { if (b.getAttribute('data-why')) toast(b.getAttribute('data-why')); return; }
    var a = b.getAttribute('data-a');
    if (a !== 'go') sfx('tap');
    act(a, b, e);
  });
  function act(a, b) {
    var d = function (k) { return b.getAttribute('data-' + k); };
    switch (a) {
      case 'exit': palEnd(); W.back(); break;
      case 'home': closeSheet(); if (GM && GM.busy) GM.stop(); PLAY = null; show('home'); attract(); break;
      case 'settings': openSettings(); break;
      case 'nameEdit': openSettings({ focus: 'name' }); break;
      case 'rules': openRules(); break;
      case 'retryBoot': boot(); break;
      case 'boardPlay': { var bt = d('t'); if (bt === 'party') loadChars().then(function () { show('party'); }); else if (bt === 'classic' || bt === 'timed' || bt === 'dream') launch(bt); break; }
      case 'closeSheet': closeSheet(); break;
      case 'shop': if (VIEW.name === 'play') return; show('shop'); break;
      case 'board': show('board'); break;
      case 'ach': show('ach'); break;
      case 'code': openCode(); break;
      case 'pal': openPal('comp'); break;
      case 'theme': if (!D.THEMES[d('t')]) return; ST.eq.theme = d('t'); save(); attract(); render(); break;
      case 'mode': {
        var m = d('m');
        if (m === 'level') show('levels'); else if (m === 'coop') show('coopmap'); else if (m === 'race') { loadChars().then(function () { show('race'); }); }
        else if (m === 'party' || m === 'relay') { loadChars().then(function () { show(m); }); }
        else launch(m);
        break;
      }
      case 'chapter': ST.ui.chapter = +d('i'); save(); render(); break;
      case 'lv': { var n = +d('n'); if (n > maxLevel() + 1) { toast('先通過第 ' + (n - 1) + ' 關'); return; } launch('level', { level: n }); break; }
      case 'co': { var n2 = +d('n'), top = 0; Object.keys(ST.co).forEach(function (k) { if (ST.co[k] > 0) top = Math.max(top, +k); }); if (n2 > top + 1) { toast('先通過合作第 ' + (n2 - 1) + ' 關'); return; } loadChars().then(function () { launch('coop', { coop: n2 }); }); break; }
      case 'coopPartner': openPal('coop'); break;
      case 'levels': if (GM) GM.stop(); show('levels'); attract(); break;
      case 'coopmap': if (GM) GM.stop(); show('coopmap'); attract(); break;
      case 'raceType': ST.ui.race.type = d('t'); save(); render(); break;
      case 'raceWho': ST.ui.race.id = d('id'); save(); render(); break;
      case 'raceLv': ST.ui.race.lv = +d('n'); save(); render(); break;
      case 'raceGo': launch('race'); break;
      case 'paste': if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(function (t) { var ta = $('[data-k="code"]', sheetWrap.hidden ? root : sheetWrap) || $('[data-k="code"]'); if (ta) { ta.value = t; readCode(t); } }, function () { toast('不能讀剪貼簿，請長按貼上'); }); else toast('請長按輸入框貼上'); break;
      case 'codeGo': { var ta2 = (!sheetWrap.hidden && $('[data-k="code"]', sheetWrap)) || $('[data-k="code"]'); var g = ta2 && readCode(ta2.value); if (!g) { if (ta2 && !ta2.value.trim()) toast('先貼上挑戰碼'); return; } launch(g.mode === 'dream' ? 'dream' : 'classic', { ghost: g }); break; }
      case 'copyCode': { var c = ST.codes[+d('i')]; if (c) copyText('來挑戰我在《' + GAME_NAME + '》的 ' + c.score + ' 分！打開遊戲的「挑戰碼」，貼上這段：' + c.code); break; }
      case 'addLocal': { var kind = VIEW.name, L = teamList(kind); if (L.length >= 7) return; L.push({ kind: 'local', name: '玩家 ' + (L.length + 2) }); ST.ui[kind] = L; save(); render(); break; }
      case 'addAI': SHEET.lv = 3; openPal('addAI'); break;
      case 'pdel': { var k2 = VIEW.name, L2 = teamList(k2); L2.splice(+d('i'), 1); ST.ui[k2] = L2; save(); render(); break; }
      case 'plv': { var k3 = VIEW.name, L3 = teamList(k3), it = L3[+d('i')]; if (it) it.lv = (it.lv || 3) % 5 + 1; ST.ui[k3] = L3; save(); render(); break; }
      case 'per': ST.ui.per = +d('n'); save(); render(); break;
      case 'teamGo': launch(d('k')); break;
      case 'shopTab': ST.ui.shop = d('t'); save(); render(); break;
      case 'item': item(d('c'), d('id')); break;
      case 'boardTab': ST.ui.board = d('t'); save(); render(); break;
      case 'sheetLv': SHEET.lv = +d('n'); $$('[data-a="sheetLv"]', sheetWrap).forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); }); if (SHEET.palMode === 'coop') { ST.ui.coop.lv = SHEET.lv; save(); } break;
      case 'palPick': palPick(d('id')); break;
      case 'pause': openPause(); break;
      case 'resume': closeSheet(); break;
      case 'restart': closeSheet(); if (PLAY) launch(PLAY.kind, PLAY.opt); break;
      case 'quit': closeSheet(); if (GM) GM.stop(); PLAY = null; show('home'); attract(); break;
      case 'again': if (PLAY) launch(PLAY.kind, PLAY.opt); break;
      case 'nextLv': if (PLAY && PLAY.res) launch('level', { level: Math.min(E.LEVELS, PLAY.res.level + 1) }); break;
      case 'nextCo': if (PLAY && PLAY.res) launch('coop', { coop: Math.min(E.COOP_LEVELS, PLAY.res.coop + 1) }); break;
      case 'shareMenu': if (PLAY && PLAY.res) openShare(PLAY.res); break;
      case 'share': closeSheet(); if (PLAY && PLAY.res) share(PLAY.res); break;
      case 'shareAn': closeSheet(); if (PLAY && PLAY.res) shareAn(PLAY.res); break;
      case 'copyShare': closeSheet(); if (PLAY && PLAY.res) copyText(shareText(PLAY.res), PLAY.res.code ? '' : '已複製'); break;
      case 'codeOut': if (PLAY && PLAY.res && PLAY.res.code) codeOut(PLAY.res); break;
      case 'copyOut': copyText(SHEET.text); break;
      case 'shareOut': if (navigator.share) navigator.share({ text: SHEET.text }).catch(function () { }); break;
      case 'fast': if (GM && GM.match) GM.setSpeed(GM.match.speed > 1 ? 1 : 3); break;
      case 'skip': if (GM) GM.skip(); break;
      case 'finish': if (GM) GM.finish(); break;
      case 'go': break;
    }
  }
  function palPick(id) {
    var mode = SHEET.palMode;
    if (mode === 'comp') {
      var prev = ST.comp && ST.comp.id;
      if (!id) ST.comp = null; else { var p = charById(id); if (p) ST.comp = { id: p.id, kind: p.kind, name: p.name, persona: p.persona }; }
      save(); closeSheet(); if (prev !== (ST.comp && ST.comp.id)) palEnd();
      var c = compNow(); (c ? prepAv(c) : Promise.resolve()).then(function () { render(); attract(); });
      if (c) toast(c.name + ' 會陪你跳：「' + skillOf(c.persona).zh + '」');
    } else if (mode === 'chibi') {
      var ch = charById(id); if (!ch) return;
      ST.eq.chibi = id; ST.eq.skin = 'chibi'; save(); closeSheet(); prepAv(ch).then(function () { render(); attract(); });
    } else if (mode === 'coop') {
      if (id === '@local') ST.ui.coop = { kind: 'local', name: ST.ui.coop.name || '玩家 2', lv: ST.ui.coop.lv || 3, id: '' };
      else ST.ui.coop = { kind: 'ai', id: id, lv: SHEET.lv || 3 };
      save(); closeSheet(); var pc = charById(id); (pc ? prepAv(pc) : Promise.resolve()).then(render);
    } else if (mode === 'addAI') {
      var kind = VIEW.name, L = teamList(kind); if (L.length >= 7) { closeSheet(); return; }
      L.push({ kind: 'ai', id: id, lv: SHEET.lv || 3 }); ST.ui[kind] = L; save(); closeSheet(); var pa = charById(id); (pa ? prepAv(pa) : Promise.resolve()).then(render);
    }
  }
  function item(cat, id) {
    var it = (D.SHOP[cat] || []).filter(function (x) { return x.id === id; })[0]; if (!it) return;
    if (it.chibi) { if (!CH.list.length) { loadChars().then(function () { if (CH.list.length) openPal('chibi'); else toast(W.live ? '還沒有角色，先認識一位吧' : '要在餘溫裡打開才有角色'); }); return; } openPal('chibi'); return; }
    if (!owns(cat, id)) {
      if (ST.candy < it.price) { toast('糖果不夠：還差 ' + (it.price - ST.candy) + ' 顆'); return; }
      ST.candy -= it.price; ST.own[cat].push(id); sfx('unlock'); toast('得到「' + it.zh + '」！');
      ST.stats.owned = ownedCount();
      var ctx = Object.assign({}, ST.stats, { best: ST.best });
      D.ACH.forEach(function (a) { if (!ST.ach[a.id] && a.test(ctx)) { ST.ach[a.id] = Date.now(); ST.candy += a.candy; toast('新成就「' + a.zh + '」＋' + a.candy + ' 糖果'); } });
    }
    ST.eq[cat] = id; save();
    if (cat === 'look' && SC) SC.setLook(id);
    if (cat === 'bgm') { AUD.cur = ''; bgm(SC ? SC.themeId : themeFor()); }
    if (cat === 'skin' || cat === 'trail') attract();
    if (cat === 'land' && SC && GM && GM.match && GM.match.me && GM.match.me.R) { var pz = GM.match.me.R.pos; SC.fx.effect(id, pz.x, pz.y, pz.z); }
    render();
  }

  // 設定的輸入
  root.addEventListener('input', function (e) {
    var el = e.target, k = el.getAttribute('data-set');
    if (el.tagName === 'SELECT') return;
    if (k) {
      if (el.type === 'checkbox') ST.set[k] = el.checked;
      else if (el.type === 'range') ST.set[k] = +el.value;
      else ST.set[k] = el.value;
      save(); applySet();
      if (k === 'music' || k === 'vMusic') { if (k === 'music') AUD.cur = ''; bgm(AUD.want || ST.eq.theme); }
      if (k === 'guide' && GM && GM.busy && GM.match.mode === 'casual') {
        GM.match.cfg.guide = ST.set.guide;
        buildHud(GM.match.cfg);
      }
      if (k === 'ai' && !el.checked) palEnd();
      if (k === 'voice' && !el.checked) try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (er) { /* 略過 */ }
      return;
    }
    var dk = el.getAttribute('data-k');
    if (dk === 'p2') { ST.ui.p2 = el.value.slice(0, 12); save(); }
    if (dk === 'pname') { var kind = VIEW.name, L = teamList(kind), it = L[+el.getAttribute('data-i')]; if (it) { it.name = el.value.slice(0, 12); ST.ui[kind] = L; save(); } }
    if (dk === 'code') readCode(el.value);
  });
  root.addEventListener('change', function (e) {
    var el = e.target;
    if (el.tagName !== 'SELECT') return;
    if (el.dataset.local === 'display') {
      display = el.value;
      try { localStorage.setItem('warmth.local.hop.display', display); } catch (ignore) {}
      boot();
    } else if (el.dataset.local === 'hand') {
      hand = el.value;
      try { localStorage.setItem('warmth.local.hop.hand', hand); } catch (ignore) {}
      if (GM && GM.busy) buildHud(GM.match.cfg);
    } else if (el.getAttribute('data-set') === 'quality') {
      ST.set.quality = el.value; save(); pausedFrame = false;
      if (SC) SC.setQuality(el.value);
      else if (BOOT.err) toast('畫質改好了，回主畫面按「重試」');
    }
  });

  // ═════════════════════════ 按住、放開 ═════════════════════════
  var PTR = {}, KEYS = {}, assistCharge = false;
  function pressUI(on) {
    var b = XTRA.btn;
    if (!b || on === XTRA.pressed) return;
    XTRA.pressed = on;
    b.setAttribute('aria-pressed', String(!!on));
    b.querySelector('b').textContent = on ? (assistCharge ? '再按起跳' : '放開起跳') : '按住蓄力';
    b.querySelector('small').textContent = on ? (assistCharge ? '暫停取消' : '上滑取消') : '放開就跳';
    if (!on) b.style.removeProperty('--power');
  }
  function resetInput() {
    KEYS = {}; PTR = {}; assistCharge = false; pressUI(false);
  }
  function slotFor(y) { var M = GM && GM.match; if (M && M.kind === 'race' && M.rival && M.rival.kind === 'local') return y < window.innerHeight / 2 ? 1 : 0; return 0; }
  function blocked(t) { return !!(t.closest && t.closest('button, a, input, textarea, select, label, .hop-sheetwrap, .hop-banner, [data-noplay]')); }
  root.addEventListener('pointerdown', function (e) {
    var pad = e.target.closest('.hop-press');
    if (VIEW.name !== 'play' || !GM || SHEET.open || (!pad && blocked(e.target))) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var slot = slotFor(e.clientY);
    if (GM.press(slot, true)) {
      PTR[e.pointerId] = { slot: slot, cancelY: pad ? e.clientY - clamp(innerHeight * 0.085, 42, 72) : null };
      if (slot === 0) pressUI(true);
      e.preventDefault();
      try { root.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
    }
  });
  function ptrCancel(e) {
    var active = PTR[e.pointerId]; if (!active) return;
    delete PTR[e.pointerId];
    if (GM) GM.cancelPress(active.slot);
    if (active.slot === 0) pressUI(false);
  }
  function swipeCancel(e) {
    var active = PTR[e.pointerId];
    if (!active || active.cancelY == null || e.clientY > active.cancelY) return false;
    ptrCancel(e); toast('已取消蓄力', 820); return true;
  }
  root.addEventListener('pointermove', swipeCancel);
  root.addEventListener('pointerup', function (e) {
    var active = PTR[e.pointerId];
    if (!active || swipeCancel(e)) return;
    delete PTR[e.pointerId];
    if (GM) GM.press(active.slot, false);
    if (active.slot === 0) pressUI(false);
  });
  // VoiceOver 的按鈕啟用沒有長按與放開事件，改用分次啟用。
  root.addEventListener('click', function (e) {
    if (e.detail || !e.target.closest('.hop-press') || VIEW.name !== 'play' || SHEET.open || !GM) return;
    if (assistCharge) { GM.press(0, false); assistCharge = false; }
    else assistCharge = GM.press(0, true);
    pressUI(assistCharge);
  });
  root.addEventListener('pointercancel', ptrCancel);
  root.addEventListener('lostpointercapture', ptrCancel);
  root.addEventListener('contextmenu', function (e) { if (VIEW.name === 'play') e.preventDefault(); });
  document.addEventListener('keydown', function (e) {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === 'Escape') { if (SHEET.open) closeSheet(); else if (VIEW.name === 'play' && GM && GM.busy) openPause(); else if (VIEW.name !== 'home') act('home', root); return; }
    if (VIEW.name !== 'play' || SHEET.open || !GM) return;
    if (e.target.closest && e.target.closest('button:not(.hop-press),a,[contenteditable="true"]')) return;
    var two = GM.match && GM.match.kind === 'race' && GM.match.rival && GM.match.rival.kind === 'local';
    var slot = e.code === 'Space' ? 0 : (e.code === 'Enter' || e.code === 'NumpadEnter') ? (two ? 1 : 0) : -1;
    if (slot < 0) return;
    e.preventDefault();
    if (e.repeat || KEYS[e.code] != null) return;
    var bn = $('.hop-banner [data-a="go"]'); if (bn) { bn.click(); return; }
    if (GM.press(slot, true)) KEYS[e.code] = slot;
  });
  document.addEventListener('keyup', function (e) { if (KEYS[e.code] == null) return; var slot = KEYS[e.code]; delete KEYS[e.code]; if (GM) GM.press(slot, false); });
  window.addEventListener('blur', function () {
    if (GM && GM.busy && (Object.keys(KEYS).length || Object.keys(PTR).length)) GM.cancel();
    if (assistCharge && GM) GM.cancelPress(0);
    resetInput();
  });

  // ═════════════════════════ 夥伴用模型說話（選用） ═════════════════════════
  var PAL = { sid: '', conv: null, cid: '', at: 0, games: 0, best: 0, notes: [], ended: true, ch: null, modes: {} };
  function findConv(cid) {
    var pk = function (r) { var l = (r && (r.conversations || r)) || []; return (Array.isArray(l) ? l : []).filter(function (x) { return x.type === 'direct' && (x.members || []).indexOf(cid) >= 0; })[0] || null; };
    return W.api('/api/conversations').then(function (r) {
      var c = pk(r); if (c) return c;
      return W.api('/api/characters/' + encodeURIComponent(cid) + '/memories').then(function () { return W.api('/api/conversations'); }).then(pk);
    }).catch(function () { return null; });
  }
  function palAct(type, body) {
    if (!PAL.conv) return Promise.resolve();
    var h = new Date().getHours();
    body.type = type; body.game = GAME_NAME; body.style = D.STYLE[PAL.ch.persona] || 'gentle'; body.fast = true; body.sid = PAL.sid;
    body.mins = Math.max(1, Math.round((Date.now() - PAL.at) / 60000)); body.night = h >= 23 || h < 5; body.voice = !!ST.set.voice;
    if (CH.mock) body.demo = D.line(PAL.ch.persona, type === 'game_end' ? 'end' : type === 'game_start' ? 'start' : 'perfect');
    return W.api('/api/conversations/' + encodeURIComponent(PAL.conv.id) + '/action', { body: body }).catch(function () { });
  }
  function palBegin(cfg) {
    var tk = talker(cfg);
    if (!ST.set.ai || !W.live || !tk || tk.kind !== 'char') return;
    PAL.games++;
    if (!PAL.ended && PAL.cid === tk.id) return;
    palEnd();
    PAL = { sid: 'hop' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), conv: null, cid: tk.id, at: Date.now(), games: 1, best: 0, notes: [], ended: false, ch: tk, modes: {} };
    var mine = PAL;
    findConv(tk.id).then(function (conv) { if (PAL !== mine || !conv) return; PAL.conv = conv; palAct('game_start', {}); });
  }
  function palAfterGame(res) {
    if (PAL.ended || !PAL.cid) return;
    PAL.best = Math.max(PAL.best, res.score || 0); PAL.modes[res.mode] = 1;
    PAL.notes.push(modeZh(res.mode) + ' ' + (res.kind === 'solo' && res.level ? (res.clear ? '過了第 ' + res.level + ' 關' : '第 ' + res.level + ' 關沒過') : res.score + ' 分'));
  }
  function palEnd() {
    if (PAL.ended) return;
    PAL.ended = true;
    if (!PAL.conv) return;
    // 只送遊戲記下來的事實（moments），不送 note／focus：那兩個欄位在聊天裡會被當成「對方說過的話」
    var m = '一起玩了 ' + PAL.games + ' 局（' + Object.keys(PAL.modes || {}).map(modeZh).join('、') + '）' + (PAL.notes.length ? '：' + PAL.notes.slice(-5).join('；') : '');
    palAct('game_end', { moments: m.slice(0, 300) });
  }
  window.addEventListener('pagehide', function () { palEnd(); });
  /** 外殼送來的即時事件：夥伴（模型）在聊天裡說的話，顯示在泡泡和結算卡上，都標「AI 生成」 */
  function onHostEvent(ev) {
    if (!ev || !PAL.conv || PAL.ended && !(ev.message && ev.message.meta && ev.message.meta.gameSid === PAL.sid)) return;
    if ((ev.type === 'message' || ev.type === 'message_update') && ev.message && ev.message.conversationId === PAL.conv.id) {
      var m = ev.message, meta = m.meta || {};
      if (meta.gameFrame || meta.gameMark || m.sender !== PAL.cid || meta.gameSid !== PAL.sid) return;
      if (m.kind !== 'text' && m.kind !== 'voice') return;
      var txt = String(m.content || '').replace(/\[\[[^\]]*\]\]/g, '').replace(/<\/?think>[\s\S]*?(<\/think>|$)/g, '').trim();
      if (!txt || PAL.seen === m.id + txt.length) return;
      PAL.seen = m.id + txt.length;
      if (ev.type === 'message_update' && PAL.shownId === m.id) { var bb = $('.hop-bubble', hudEl), p = bb && bb.querySelector('.hop-tag.ai') && bb.querySelector('p'); if (p) p.textContent = txt; var rp = $('[data-pal-line]'); if (rp && VIEW.name === 'result') markAI(rp, txt); return; }
      PAL.shownId = m.id;
      var who = { id: PAL.cid, name: PAL.ch.name, kind: 'char', persona: PAL.ch.persona };
      if (VIEW.name === 'play') bubble(who, txt, 'chat', true);
      var rl = $('[data-pal-line]'); if (rl && VIEW.name === 'result') { markAI(rl, txt); }
      speak(txt, PAL.ch, true);
    }
  }
  if (W.on) W.on(onHostEvent);

  /** 結算卡上的夥伴台詞換成模型寫的：一定要標「AI 生成」（卡片和分享圖都標） */
  function markAI(rl, txt) {
    rl.textContent = txt; rl.setAttribute('data-ai', '1');
    var tag = rl.parentNode && rl.parentNode.querySelector('[data-ai-tag]'); if (tag) tag.hidden = false;
    if (PLAY) { PLAY.endLine = txt; PLAY.endLineAI = true; }
  }

  // ───────── 語音 ─────────
  var VOX = { el: null };
  function sayText(t) { return String(t || '').replace(/https?:\/\/\S+/g, '').replace(/[（(][^）)]{0,40}[）)]/g, '').replace(/\*[^*]{0,40}\*/g, '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 200); }
  function speak(text, ch, model) {
    if (!ST.set.voice) return;
    var t = sayText(text); if (!t) return;
    var v = (ch && ch.voice) || {};
    if (model && v.provider && v.provider !== 'browser' && W.host && typeof W.host.fetch === 'function') {
      W.host.fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: t, characterId: ch.id }) })
        .then(function (r) { return r.status === 200 ? r.blob() : null; })
        .then(function (b) { if (b && b.size > 64) playBlob(b); else sysSay(t, v, ch); }, function () { sysSay(t, v, ch); });
      return;
    }
    sysSay(t, v, ch);
  }
  function playBlob(b) { try { var a = VOX.el || (VOX.el = new Audio()), u = URL.createObjectURL(b); a.pause(); a.src = u; a.onended = a.onerror = function () { setTimeout(function () { URL.revokeObjectURL(u); }, 500); }; var p = a.play(); if (p && p.catch) p.catch(function () { }); } catch (e) { /* 略過 */ } }
  function sysSay(text, v, ch) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    try {
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text), vs = speechSynthesis.getVoices() || [], pk = vs.filter(function (x) { return x.name === v.browserVoice; })[0], N = null;
      u.lang = v.language || 'zh-TW'; u.rate = (+v.rate || 1) * 1.05; u.pitch = +v.pitch || 1; if (pk) u.voice = pk;
      try { N = window.top.YWSay || null; } catch (e) { N = null; }
      if (N && N.fit && ch && ch.raw) N.fit(u, { who: ch.raw, voices: vs });
      speechSynthesis.speak(u);
    } catch (e) { /* 略過 */ }
  }

  // ═════════════════════════ 啟動 ═════════════════════════
  window.__hop = { ST: ST, D: D, E: E, show: show, launch: launch, act: act, save: save, reward: reward, get view() { return VIEW; }, get play() { return PLAY; }, CH: CH, PAL: function () { return PAL; }, hostEvent: onHostEvent };
  show('home');
  boot();
  loadChars().then(function () {
    var c = compNow(), chib = ST.eq.skin === 'chibi' ? charById(ST.eq.chibi) : null;
    if (ST.comp && !c && W.live) { ST.comp = null; save(); }
    return Promise.all([c ? prepAv(c) : 0, chib ? prepAv(chib) : 0]).then(function () {
      CH.list.slice(0, 12).forEach(function (p) { prepAv(p); });
      if (VIEW.name === 'home') { render(); if (c || chib) attract(); }
    });
  });
})();
