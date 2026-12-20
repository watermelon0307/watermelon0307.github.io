/* 迷霧劇場 WARMTH MYSTERY THEATRE —— 介面核心（os/mystery.js）
 *
 * 一座可以進去玩的 AI 劇本殺館。底部分頁：大廳／劇本庫／房間／成就／我的；館內十個區域（接待大廳、劇本陳列室、放映廳、更衣室、
 * 推理包廂、私密談話室、證物收藏室、復盤劇院、榮譽展覽館、創作者工作室）。
 * 這個檔案：共用工具（window.MYS）、大廳與各分頁、劇本詳情、建立推理包廂、設定與形象、3D 模組載入、聲音。
 *   遊戲本體 mystery-play.js；推理面板與線索卡 mystery-board.js；創作者工作室 mystery-studio.js；
 *   流程 mystery-engine.js；DM 與 AI 玩家 mystery-ai.js；內建劇本 mystery-scripts.js。
 * 3D：os/mystery-3d.js（另一位同事做的 ES module，載入後設 window.MYS3D、觸發 mys3d:ready）。
 *   404、丟錯、3 秒沒 ready、MYS3D.supported 是 false → 自動改用 2.5D（CSS 畫的桌面與房間）或純文字，照樣能玩完。
 * 本機資料（localStorage）：warmth.mystery.prefs（設定）、.me（形象）、.honor（結局收藏、成就、紀錄）、.mine（工作室的劇本）、
 *   .games／.game.<id>（存檔，見 mystery-engine.js）。不寫後端、不碰 Supabase。 */
(function () {
  'use strict';
  var W = window.WOS || null, E = window.MysEngine, AI = window.MysAI, LIB = window.MysteryScripts;
  var root = document.getElementById('my'), view = document.getElementById('myview'), tabs = document.getElementById('mytabs');
  var sheetWrap = document.getElementById('mysheet'), toastEl = document.getElementById('mytoast'), fxEl = document.getElementById('myfx');
  if (!root || !E || !AI || !LIB) return;

  // ═════════════════════ 小工具 ═════════════════════
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast('這台裝置的空間不夠，沒有存下來'); return false; } }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(t) { var d = new Date(t || Date.now()); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function hash(s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  var tT = 0;
  function toast(m, ms) { if (!m) return; toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2600); }
  var MQ = (function () { try { return matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) { return { matches: false }; } })();

  // 細線圖示（24×24、1.5 線寬）
  var IC = {
    back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>', close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>', play: '<path d="M8.5 6.2v11.6L18 12z"/>', plus: '<path d="M12 5.5v13M5.5 12h13"/>',
    chev: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>', check: '<path d="M5.5 12.5 10 17l8.5-9.5"/>', lock: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
    eye: '<path d="M2.8 12s3.4-6 9.2-6 9.2 6 9.2 6-3.4 6-9.2 6-9.2-6-9.2-6z"/><circle cx="12" cy="12" r="2.6"/>', share: '<path d="M12 4.5v10M7.5 9 12 4.5 16.5 9M5.5 13.5v5.5h13v-5.5"/>',
    note: '<path d="M6.5 3.5h8l3.5 3.5v13.5h-11.5z"/><path d="M14 3.5V7.5h4M9.5 12h6M9.5 15.5h4.5"/>', flip: '<path d="M4.5 9.5h12l-3-3M19.5 14.5h-12l3 3"/>', zoom: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5M8.5 11h5M11 8.5v5"/>',
    audio: '<path d="M4.5 9.5h3.2L12 6v12l-4.3-3.5H4.5z"/><path d="M15.5 9.2a3.6 3.6 0 0 1 0 5.6M18 6.8a7 7 0 0 1 0 10.4"/>', mute: '<path d="M4.5 9.5h3.2L12 6v12l-4.3-3.5H4.5z"/><path d="m16 9.5 5 5m0-5-5 5"/>',
    puzzle: '<path d="M5 5h5a2 2 0 1 1 4 0h5v5a2 2 0 1 0 0 4v5h-5a2 2 0 1 0-4 0H5v-5a2 2 0 1 1 0-4z"/>', key: '<circle cx="8" cy="12" r="3.5"/><path d="M11.5 12H20M17 12v3M20 12v2"/>',
    mask: '<path d="M4 6.5c3-1.3 13-1.3 16 0 0 6-3.2 11-8 11s-8-5-8-11z"/><path d="M8 11c.7-.8 1.9-.8 2.6 0M13.4 11c.7-.8 1.9-.8 2.6 0M10 14.6c1.2.8 2.8.8 4 0"/>',
    door: '<path d="M6 20.5V4.5h12v16M4 20.5h16"/><circle cx="14.6" cy="12.5" r=".9" fill="currentColor"/>', book: '<path d="M4.5 5.5c2.5-1 5.3-1 7.5.8 2.2-1.8 5-1.8 7.5-.8v13c-2.5-1-5.3-1-7.5.8-2.2-1.8-5-1.8-7.5-.8z"/><path d="M12 6.3v13"/>',
    film: '<rect x="3.5" y="5.5" width="17" height="13" rx="1.5"/><path d="M7 5.5v13M17 5.5v13M3.5 9h3.5M3.5 15h3.5M17 9h3.5M17 15h3.5"/>', hanger: '<path d="M12 7.5a1.8 1.8 0 1 1 1.8-1.8c0 1-1.8 1.5-1.8 2.8M12 8.5 3.5 15c-.8.6-.4 1.5.5 1.5h16c.9 0 1.3-.9.5-1.5z"/>',
    table: '<ellipse cx="12" cy="10" rx="8.5" ry="3.5"/><path d="M12 13.5v6M8.5 19.5h7"/>', whisper: '<path d="M4.5 6.5h10v7h-5l-3 2.5v-2.5h-2z"/><path d="M14.5 9.5h5v7h-2v2.5l-3-2.5h-3.5v-1"/>',
    box: '<path d="M3.5 8.5 12 4.5l8.5 4v9L12 21.5l-8.5-4z"/><path d="M3.5 8.5 12 12.5l8.5-4M12 12.5v9"/>', theater: '<path d="M3.5 4.5h17M5 4.5c0 5.4 1.6 9.2 4.6 11.2M19 4.5c0 5.4-1.6 9.2-4.6 11.2M3.5 19.5h17"/><path d="M10 10.5h4"/>',
    medal: '<circle cx="12" cy="14.5" r="5"/><path d="M8.5 3.5h7l-2 7.3M8.5 3.5l2 7.3M12 12.5l.8 1.6 1.7.3-1.2 1.2.3 1.7-1.6-.8-1.6.8.3-1.7-1.2-1.2 1.7-.3z"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.3M12 18.2v2.3M3.5 12h2.3M18.2 12h2.3M6 6l1.6 1.6M16.4 16.4 18 18M6 18l1.6-1.6M16.4 7.6 18 6"/>',
    user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>', users: '<circle cx="9" cy="9" r="3.3"/><path d="M2.8 19.5a6.2 6.2 0 0 1 12.4 0M15.5 5.8a3.3 3.3 0 0 1 0 6.4M17.5 13.6a6.2 6.2 0 0 1 3.7 5.9"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', map: '<path d="M3.5 6.5 9 4.5l6 2 5.5-2v13L15 19.5l-6-2-5.5 2z"/><path d="M9 4.5v13M15 6.5v13"/>',
    star: '<path d="m12 4 2.4 5 5.4.7-4 3.7 1 5.4L12 16.2l-4.8 2.6 1-5.4-4-3.7 5.4-.7z"/>', info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.1"/>',
    bulb: '<path d="M9 17.5h6M10 20.5h4M8.2 14.5A5.8 5.8 0 1 1 15.8 14.5c-.8.7-1 1.4-1 3h-5.6c0-1.6-.2-2.3-1-3z"/>', board: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><circle cx="8" cy="9" r="1.5"/><circle cx="16" cy="9.5" r="1.5"/><circle cx="11" cy="15" r="1.5"/><path d="m9.3 9.4 5.2.1M8.7 10.4l1.6 3.3M15.2 10.8l-3 3.2"/>',
    ballot: '<path d="M4.5 11.5h15v8h-15z"/><path d="M8 11.5 9.5 4.5h7L18 11.5M10 8h5"/>', exit: '<path d="M14.5 4.5h-8v15h8M11 12h9.5M17.5 9l3 3-3 3"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    list: '<path d="M8.5 6.5h11M8.5 12h11M8.5 17.5h11M4.5 6.5h.1M4.5 12h.1M4.5 17.5h.1"/>', ghost: '<path d="M6 20V10a6 6 0 0 1 12 0v10l-2-1.6-2 1.6-2-1.6-2 1.6-2-1.6z"/><path d="M9.8 10.5h.1M14.2 10.5h.1"/>',
    trash: '<path d="M5 7h14M10 7V5h4v2M7 7l.9 12.5h8.2L17 7"/>', send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>', dl: '<path d="M12 4.5v10.5M7.5 10.5 12 15l4.5-4.5M5.5 19.5h13"/>', up: '<path d="M12 19.5V9M7.5 13.5 12 9l4.5 4.5M5.5 4.5h13"/>',
    chair: '<path d="M7 20.5v-6h10v6M7 14.5V5.5a5 5 0 0 1 10 0v9M5.5 14.5h13"/>', script: '<path d="M6.5 3.5h9l3 3v14h-12z"/><path d="M9.5 9h6M9.5 12.5h6M9.5 16h4"/>', photo: '<rect x="3.5" y="5.5" width="17" height="13" rx="1.5"/><circle cx="9" cy="10.5" r="1.8"/><path d="m20.5 15.5-5-4.5-8.5 7.5"/>',
    phone: '<rect x="7" y="3" width="10" height="18" rx="2.2"/><path d="M10.5 18h3"/>', drawer: '<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M4 12h16M10 8.5h4M10 15.5h4"/>', computer: '<rect x="3.5" y="4.5" width="17" height="11.5" rx="1.5"/><path d="M8.5 20h7M12 16v4"/>',
    recorder: '<rect x="3.5" y="6.5" width="17" height="11" rx="2"/><circle cx="8.5" cy="12" r="2.2"/><circle cx="15.5" cy="12" r="2.2"/><path d="M8.5 14.2h7"/>', whiteboard: '<rect x="3.5" y="4.5" width="17" height="11.5" rx="1"/><path d="M8 20l2-4M16 20l-2-4M7 8.5h6M7 11.5h9"/>',
    item: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m14.5 14.5 5 5M8.5 10.5h4"/>', sparkle: '<path d="M12 4.5c.6 3.8 2.7 5.9 6.5 6.5-3.8.6-5.9 2.7-6.5 6.5-.6-3.8-2.7-5.9-6.5-6.5 3.8-.6 5.9-2.7 6.5-6.5z"/>',
    timeline: '<path d="M4.5 12h15M7.5 8.5v7M12 6.5v11M16.5 9v6"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'
  };
  function ic(k, cls) { return '<svg class="my-i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (IC[k] || IC.item) + '</svg>'; }

  // ═════════════════════ 設定、形象、榮譽 ═════════════════════
  var K = { P: 'warmth.mystery.prefs', ME: 'warmth.mystery.me', H: 'warmth.mystery.honor', MINE: 'warmth.mystery.mine' };
  var PREF_DEF = { vol: 0.7, sfx: true, voice: false, horror: 1, jump: false, motion: 'auto', scene: '3d', diff: 'normal' };
  var P = Object.assign({}, PREF_DEF, lsGet(K.P, {}));
  function savePrefs() { lsSet(K.P, P); applyMotion(); }
  function reduced() { return P.motion === 'reduce' || (P.motion === 'auto' && MQ.matches); }
  function applyMotion() { root.classList.toggle('my-calm', reduced()); root.classList.toggle('my-motion', P.motion === 'full'); }
  try { MQ.addEventListener('change', applyMotion); } catch (e) { /* 舊瀏覽器 */ }
  function profile() {
    var me = lsGet(K.ME, null) || {};
    if (!me.name) { var wp = lsGet('warmth.profile', {}) || {}; me.name = String(wp.name || '').slice(0, 12); if (!me.avatar && /^(data:image\/|https?:)/.test(wp.avatar || '')) me.avatar = wp.avatar; }
    return { name: me.name || '你', color: /^#[0-9a-f]{6}$/i.test(me.color || '') ? me.color : '#C9A15A', avatar: me.avatar || '', vrm: me.vrm || '', vrmName: me.vrmName || '' };
  }
  function saveProfile(p) { lsSet(K.ME, p); }
  function honor() { var h = lsGet(K.H, null) || {}; h.endings = h.endings || {}; h.ach = h.ach || {}; h.records = Array.isArray(h.records) ? h.records : []; return h; }
  function saveHonor(h) { h.records = h.records.slice(0, 80); lsSet(K.H, h); }
  var ACH = [
    ['first', '第一次開庭', '完成任何一局'], ['truth', '說出實話', '達成一個真結局'], ['rabbitall', '白兔全收藏', '收集《白兔不曾說過實話》的全部結局'],
    ['sharp', '明察秋毫', '推理評分拿到 S'], ['liar', '完美的謊言', '扮演真兇而且沒有被指認'], ['collector', '證物狂', '一局裡全隊找到八成以上的線索'],
    ['whisper', '悄悄話', '一局裡私聊三次以上'], ['watcher', '觀眾席', '看完一場觀劇模式'], ['snow', '雪停了', '完成新手體驗本'],
    ['creator', '劇作家', '在創作者工作室存下一本劇本'], ['jigsaw', '拼圖師', '還原一張撕碎的線索'], ['locksmith', '開鎖匠', '打開一個密碼鎖']
  ];
  function award(id) { var h = honor(); if (h.ach[id]) return false; h.ach[id] = Date.now(); saveHonor(h); var a = ACH.filter(function (x) { return x[0] === id; })[0]; if (a) toast('達成成就：' + a[1]); return true; }

  // 我的劇本（創作者工作室存的；確認過才可以玩）
  function mine() { var a = lsGet(K.MINE, []); return Array.isArray(a) ? a.filter(function (x) { return x && x.id && x.script; }) : []; }
  function saveMine(a) { return lsSet(K.MINE, a.slice(0, 30)); }
  function scriptById(id) {
    var b = LIB.get(id); if (b) return b;
    var m = mine().filter(function (x) { return x.id === id; })[0];
    return m ? Object.assign({}, m.script, { id: m.id, mine: true, confirmed: !!m.confirmed, status: 'play' }) : null;
  }
  var NORM = {};
  function normScript(id) { if (NORM[id]) return NORM[id]; var s = scriptById(id); if (!s || s.status === 'soon') return null; return (NORM[id] = E.norm(s)); }
  function dropNorm(id) { delete NORM[id]; }

  // ═════════════════════ 聲音（Web Audio 合成，沒有外部檔案） ═════════════════════
  var SND = (function () {
    var ctx = null, master = null, amb = null;
    function ac() {
      if (ctx) return ctx;
      try { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); master = ctx.createGain(); master.gain.value = P.vol; master.connect(ctx.destination); } catch (e) { ctx = null; }
      return ctx;
    }
    function vol(v) { if (master) master.gain.value = Math.max(0, Math.min(1, v)); }
    function tone(f, t0, dur, type, g, dest) {
      var o = ctx.createOscillator(), gn = ctx.createGain(); o.type = type || 'sine'; o.frequency.value = f;
      gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(g, t0 + 0.02); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(gn); gn.connect(dest || master); o.start(t0); o.stop(t0 + dur + 0.05);
    }
    function noise(t0, dur, g, fq) {
      var n = Math.floor(ctx.sampleRate * dur), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gn = ctx.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = fq || 1800; gn.gain.value = g;
      s.connect(f); f.connect(gn); gn.connect(master); s.start(t0);
    }
    function sfx(k) {
      if (!P.sfx || !ac()) return;
      try { if (ctx.state === 'suspended') ctx.resume(); } catch (e) { /* 略過 */ }
      var t = ctx.currentTime;
      if (k === 'page') noise(t, 0.18, 0.12, 2600);
      else if (k === 'clue') { tone(1318, t, 0.5, 'sine', 0.08); tone(1976, t + 0.08, 0.6, 'sine', 0.05); }
      else if (k === 'lock') { noise(t, 0.05, 0.2, 4000); tone(220, t + 0.04, 0.15, 'square', 0.03); }
      else if (k === 'bell') { tone(660, t, 1.4, 'sine', 0.06); tone(990, t, 1.1, 'sine', 0.03); }
      else if (k === 'vote') { tone(110, t, 0.35, 'triangle', 0.12); noise(t, 0.12, 0.08, 600); }
      else if (k === 'jump') { tone(92, t, 0.9, 'sawtooth', 0.12); tone(97, t, 0.9, 'sawtooth', 0.1); noise(t, 0.6, 0.25, 900); }
      else if (k === 'tick') tone(1500, t, 0.05, 'square', 0.02);
    }
    // 環境音：低低的持續音＋（白兔）偶爾幾個音樂盒的音／（雪）風聲
    function ambient(theme) {
      stopAmb();
      if (!P.sfx || !ac()) return;
      try { if (ctx.state === 'suspended') ctx.resume(); } catch (e) { /* 略過 */ }
      var g = ctx.createGain(); g.gain.value = 0.0001; g.connect(master); g.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime + 2);
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320; lp.connect(g);
      var o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.frequency.value = theme === 'snow' ? 82 : 73.4; o2.frequency.value = o1.frequency.value * 1.498; o1.type = 'sine'; o2.type = 'triangle';
      o1.connect(lp); o2.connect(lp); o1.start(); o2.start();
      var notes = theme === 'snow' ? [659, 784, 880, 988] : [1047, 1175, 1319, 1568, 1760, 1319, 1175];
      var i = 0, iv = setInterval(function () {
        if (!ctx || document.hidden) return;
        if (theme === 'snow') noise(ctx.currentTime, 2.4, 0.015, 500);
        else if (Math.random() < 0.55) { tone(notes[i % notes.length], ctx.currentTime, 1.6, 'sine', 0.018, g); i++; }
      }, 2600);
      amb = { g: g, o: [o1, o2], iv: iv };
    }
    function stopAmb() {
      if (!amb) return;
      var a = amb; amb = null; clearInterval(a.iv);
      try { a.g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6); setTimeout(function () { a.o.forEach(function (o) { try { o.stop(); } catch (e) { /* 略過 */ } }); }, 700); } catch (e) { /* 略過 */ }
    }
    document.addEventListener('visibilitychange', function () { if (!ctx) return; try { if (document.hidden) ctx.suspend(); else ctx.resume(); } catch (e) { /* 略過 */ } });
    window.addEventListener('wos:park', function () { stopAmb(); });
    return { sfx: sfx, ambient: ambient, stop: stopAmb, vol: vol, unlock: function () { if (ac() && ctx.state === 'suspended') try { ctx.resume(); } catch (e) { /* 略過 */ } } };
  })();
  // 角色語音：這台裝置的 Web Speech（沒有就只顯示文字）
  var TTS = (function () {
    var ok = (function () { try { return 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function'; } catch (e) { return false; } })();
    function voice(g) {
      try { var vs = speechSynthesis.getVoices().filter(function (v) { return /zh[-_](TW|HK|Hant)|zh/i.test(v.lang); }); if (!vs.length) return null; var f = vs.filter(function (v) { return g === 'f' ? /female|女|Mei|Ting|Yating|Hanhan/i.test(v.name) : /male|男|Zhiwei|Yunyang|Kangkang/i.test(v.name); })[0]; return f || vs[0]; } catch (e) { return null; }
    }
    function say(text, o) {
      o = o || {};
      if (!ok) { if (o.done) setTimeout(o.done, 50); return false; }
      try {
        if (!o.queue) speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(String(text).slice(0, 300)), v = voice(o.g); if (v) u.voice = v;
        u.lang = (v && v.lang) || 'zh-TW'; u.rate = o.rate || 1; u.pitch = o.pitch || (o.g === 'f' ? 1.1 : 0.9); u.volume = Math.max(0, Math.min(1, P.vol));
        if (o.done) { u.onend = o.done; u.onerror = o.done; }
        speechSynthesis.speak(u); return true;
      } catch (e) { if (o.done) setTimeout(o.done, 50); return false; }
    }
    function stop() { try { if (ok) speechSynthesis.cancel(); } catch (e) { /* 略過 */ } }
    return { ok: ok, say: say, stop: stop };
  })();

  // ═════════════════════ 3D 模組（另一位同事做的 mystery-3d.js；沒有、壞掉、不支援就用 2.5D） ═════════════════════
  var D3 = { p: null, st: 'idle', why: '' };
  function load3d() {
    if (D3.p) return D3.p;
    D3.st = 'loading';
    D3.p = new Promise(function (res) {
      var done = false;
      function fin(M, why) {
        if (done) return; done = true;
        var ok = !!(M && M.supported && typeof M.booth === 'function');
        D3.st = ok ? 'ready' : 'fail'; D3.why = ok ? '' : (why || (M && !M.supported ? '這台裝置不支援 WebGL' : '3D 場景沒有載入'));
        if (!ok) try { console.info('[迷霧劇場] 改用 2.5D：' + D3.why); } catch (e) { /* 略過 */ }
        res(ok ? M : null);
      }
      if (window.MYS3D) { fin(window.MYS3D); return; }
      window.addEventListener('mys3d:ready', function () { fin(window.MYS3D); }, { once: true });
      try {
        var s = document.createElement('script'); s.type = 'module'; s.src = 'mystery-3d.js';
        s.onerror = function () { fin(null, '3D 場景檔案沒有載入'); };
        document.head.appendChild(s);
      } catch (e) { fin(null, '3D 場景沒有載入'); }
      setTimeout(function () { fin(window.MYS3D || null, '3D 場景 3 秒內沒有準備好'); }, 3000);
      // 等待顯示卡時大廳仍可操作。若模組較晚載好，只升級仍在使用的大廳。
      window.addEventListener('mys3d:ready', function () {
        var M = window.MYS3D;
        if (D3.st !== 'fail' || !M || !M.supported || typeof M.booth !== 'function') return;
        D3.st = 'ready'; D3.why = ''; D3.p = Promise.resolve(M);
        if (S.tab === 'hall' && !S.screen && !S.hall) mountHall();
      }, { once: true });
    });
    return D3.p;
  }
  function want3d(scene) { return (scene || P.scene) === '3d' && !(window.MYS_NO3D); }

  // ═════════════════════ 半頁表單（sheet） ═════════════════════
  var sheetBack = null;
  function sheet(html, o) {
    o = o || {};
    var prev = sheetBack; sheetBack = null; if (prev && !sheetWrap.hidden) try { prev(); } catch (e) { /* 略過 */ }
    sheetWrap.innerHTML = '<div class="my-scrim" data-a="sheet-x"></div><div class="my-sheet' + (o.cls ? ' ' + o.cls : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(o.title || '') + '">' +
      (o.title ? '<header class="my-sh-h"><div><small>' + esc(o.en || '') + '</small><b>' + esc(o.title) + '</b></div><button class="my-ib sm" data-a="sheet-x" aria-label="關閉">' + ic('close') + '</button></header>' : '') +
      '<div class="my-sh-b">' + html + '</div>' + (o.foot ? '<footer class="my-sh-f">' + o.foot + '</footer>' : '') + '</div>';
    sheetWrap.hidden = false; sheetBack = o.onClose || null;
    requestAnimationFrame(function () { sheetWrap.classList.add('on'); });
    SND.sfx('page');
    return sheetWrap.querySelector('.my-sheet');
  }
  function closeSheet() {
    if (sheetWrap.hidden) return;
    sheetWrap.classList.remove('on'); var cb = sheetBack; sheetBack = null;
    setTimeout(function () { if (!sheetWrap.classList.contains('on')) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; } }, reduced() ? 0 : 220);
    if (cb) try { cb(); } catch (e) { /* 略過 */ }
  }

  // ═════════════════════ 頭像 ═════════════════════
  function av(p, cls) {
    p = p || {}; var nm = p.name || '?', c = p.color || '#C9A15A';
    if (p.avatar && /^(https?:|data:image\/|blob:|\/|\.\.?\/)/.test(p.avatar)) return '<span class="my-av ' + (cls || '') + '" style="--c:' + esc(c) + '"><img src="' + esc(p.avatar) + '" alt="" loading="lazy" decoding="async" draggable="false"></span>';
    return '<span class="my-av ' + (cls || '') + '" style="--c:' + esc(c) + '"><b>' + esc(Array.from(nm)[0] || '?') + '</b></span>';
  }

  // ═════════════════════ 餘溫角色（邀請坐進 AI 席位） ═════════════════════
  var CH = { list: [], loaded: false, live: !!(W && W.live), p: null };
  function loadChars() {
    if (CH.p) return CH.p;
    if (!(W && W.live && W.api)) { CH.loaded = true; CH.p = Promise.resolve([]); return CH.p; }
    CH.p = W.api('/api/characters').then(function (r) {
      var list = Array.isArray(r) ? r : (r && (r.characters || r.items)) || [];
      CH.list = list.filter(function (c) { return c && c.id && c.name && c.kind !== 'npc'; }).slice(0, 60).map(function (c) {
        var d = c.data || {}, sp = d.speech || {};
        var persona = [d.persona, d.personality, sp.notes, Array.isArray(sp.catchphrases) && sp.catchphrases.length ? '常說：' + sp.catchphrases.slice(0, 3).join('、') : ''].filter(Boolean).join('；');
        var a = typeof c.avatar === 'string' ? c.avatar : '';
        return { id: c.id, name: String(c.name).slice(0, 12), avatar: /^data:/.test(a) && a.length > 60000 ? '' : a, persona: String(persona).slice(0, 300) };
      });
    }).catch(function () { CH.list = []; }).then(function () { CH.loaded = true; return CH.list; });
    return CH.p;
  }

  // ═════════════════════ 畫面狀態 ═════════════════════
  var S = { tab: 'hall', cat: 'all', screen: '', draft: null, hall: null, ai: AI.state };
  var ZONES = [
    ['reception', '接待大廳', 'RECEPTION', 'door', '館內導覽、內容提醒、AI 狀態'],
    ['shelf', '劇本陳列室', 'SCRIPT GALLERY', 'book', '所有劇本與主題包廂'],
    ['cinema', '放映廳', 'CINEMA', 'film', '重看收藏的結局'],
    ['dressing', '更衣室', 'DRESSING ROOM', 'hanger', '你的形象與名字'],
    ['booth', '推理包廂', 'PRIVATE BOOTH', 'table', '開一間包廂、繼續上次的局'],
    ['whisper', '私密談話室', 'WHISPER ROOM', 'whisper', '一對一私聊與交換情報'],
    ['evidence', '證物收藏室', 'EVIDENCE VAULT', 'box', '看所有解鎖過的線索'],
    ['review', '復盤劇院', 'REVIEW THEATRE', 'theater', '看完整時間線與評分'],
    ['honor', '榮譽展覽館', 'HALL OF HONOR', 'medal', '結局收藏卡與成就'],
    ['studio', '創作者工作室', 'CREATOR STUDIO', 'pen', '導入或從空白寫劇本']
  ];
  var TABS = [['hall', '大廳', 'door'], ['shelf', '劇本庫', 'book'], ['rooms', '房間', 'table'], ['honor', '成就', 'medal'], ['me', '我的', 'user']];
  function tierOf(s) { return LIB.TIERS[s.tier] || LIB.TIERS.starter; }
  function catName(c) { return (LIB.CATS.filter(function (x) { return x[0] === c; })[0] || [c, c])[1]; }
  function aiLine() {
    var st = AI.state.s;
    if (st === 'ai') return '<p class="my-aist ok"><i></i><span>已連上 AI' + (AI.state.model ? '<em>' + esc(AI.state.model) + '</em>' : '') + '<small>AI 玩家用你在「AI 設定」選的模型說話，會用到你自己的額度</small></span></p>';
    if (st === 'unknown') return '<p class="my-aist"><i></i><span>正在確認 AI 設定…</span></p>';
    var why = st === 'demo' ? '還沒設定 AI' : st === 'err' ? '確認不到 AI 設定' : '沒有連上 AI';
    return '<p class="my-aist warn"><i></i><span>示範模式：' + why + '<small>沒有 AI 也能完整玩完：AI 玩家會用劇本裡預寫的台詞、照規則搜證和投票。</small></span>' + (st === 'demo' && W && W.live ? '<button class="my-btn sm" data-a="ai-setup">去 AI 設定</button>' : '') + '</p>';
  }

  // ═════════════════════ 封面插畫（CSS＋細線 SVG） ═════════════════════
  var ART = {
    rabbit: '<svg viewBox="0 0 200 120" class="my-art-svg" aria-hidden="true"><circle cx="160" cy="26" r="12" class="moon"/><path d="M60 92h80M64 92V58M136 92V58M56 58h88l-44-26z" class="ln"/><path d="M100 32v-8M76 58v22M90 58v26M110 58v26M124 58v22" class="ln th"/><path d="M73 80c0-4 3-6 6-6s5 3 5 6M107 84c0-4 3-6 6-6s5 3 5 6" class="ln th"/><path d="M28 92V70c0-6 4-10 9-10s9 4 9 10v22M33 60c-2-10 0-18 2-20M41 60c2-10 0-18-2-20" class="ln"/><path d="M10 104h180" class="ln th"/><g class="dots"><circle cx="60" cy="58" r="1.4"/><circle cx="80" cy="47" r="1.4"/><circle cx="100" cy="36" r="1.4"/><circle cx="120" cy="47" r="1.4"/><circle cx="140" cy="58" r="1.4"/></g></svg>',
    snow: '<svg viewBox="0 0 200 120" class="my-art-svg" aria-hidden="true"><path d="M40 96V60l40-28 40 28v36z" class="ln"/><path d="M70 96V74h20v22M54 66h12M94 66h12" class="ln th"/><path d="M128 96l22-40 22 40M140 96l10-18 10 18" class="ln th"/><path d="M10 100c40-6 140-6 180 0" class="ln"/><g class="dots"><circle cx="30" cy="20" r="1.4"/><circle cx="60" cy="14" r="1.2"/><circle cx="150" cy="22" r="1.4"/><circle cx="176" cy="40" r="1.2"/><circle cx="120" cy="12" r="1.2"/><circle cx="16" cy="48" r="1.2"/></g></svg>',
    hospital: '<svg viewBox="0 0 200 120" class="my-art-svg" aria-hidden="true"><path d="M50 100V36h100v64M86 100V76h28v24M100 46v14M93 53h14" class="ln"/><path d="M62 70h14M124 70h14M62 86h14M124 86h14" class="ln th"/></svg>',
    manor: '<svg viewBox="0 0 200 120" class="my-art-svg" aria-hidden="true"><path d="M30 100V56l70-30 70 30v44M90 100V74h20v26" class="ln"/><path d="M50 66h14v14H50zM136 66h14v14h-14zM100 26V14" class="ln th"/><circle cx="100" cy="50" r="7" class="ln th"/></svg>',
    train: '<svg viewBox="0 0 200 120" class="my-art-svg" aria-hidden="true"><path d="M20 86h160M30 86V52h140v34M44 62h18v12H44zM74 62h18v12H74zM104 62h18v12h-18zM134 62h18v12h-18z" class="ln"/><circle cx="56" cy="92" r="5" class="ln th"/><circle cx="144" cy="92" r="5" class="ln th"/><path d="M10 104h180" class="ln th"/></svg>',
    neon: '<svg viewBox="0 0 200 120" class="my-art-svg" aria-hidden="true"><path d="M30 100V40h26v60M64 100V20h30v80M102 100V50h24v50M134 100V32h36v68" class="ln"/><path d="M40 52h6M40 64h6M74 34h10M74 48h10M144 46h16M144 60h16" class="ln th"/></svg>',
    river: '<svg viewBox="0 0 200 120" class="my-art-svg" aria-hidden="true"><circle cx="152" cy="24" r="10" class="moon"/><path d="M10 84c30-6 60 6 90 0s60-6 90 0M10 98c30-6 60 6 90 0s60-6 90 0" class="ln th"/><path d="M62 78h56l-8 8H70z" class="ln"/><path d="M110 78V52M110 52l-8 6" class="ln th"/><circle cx="110" cy="48" r="3" class="ln"/><path d="M128 66c10-14 34-14 44 0M134 66v14M166 66v14" class="ln th"/><g class="dots"><circle cx="40" cy="60" r="1.4"/><circle cx="56" cy="50" r="1.2"/><circle cx="86" cy="58" r="1.4"/><circle cx="24" cy="44" r="1.2"/></g></svg>',
    school: '<svg viewBox="0 0 200 120" class="my-art-svg" aria-hidden="true"><path d="M30 100V50h140v50M30 50l70-24 70 24M92 100V78h16v22" class="ln"/><circle cx="100" cy="42" r="6" class="ln th"/><path d="M100 38v4l2 2M48 62h16v12H48zM136 62h16v12h-16z" class="ln th"/></svg>'
  };
  function art(theme) { return ART[theme] || ART.manor; }

  // ═════════════════════ 大廳 ═════════════════════
  function topBar(title, en, right) {
    return '<header class="my-top"><button class="my-ib" data-a="back" aria-label="返回">' + ic('back') + '</button><div class="my-tt"><small>' + esc(en) + '</small><b>' + esc(title) + '</b></div>' + (right || '<span class="my-ib ghost"></span>') + '</header>';
  }
  function hallStage() {
    return '<section class="my-hall" id="myhall"><div class="my-hall3d" id="myhall3d" hidden></div><div class="my-hall25" id="myhall25">' +
      '<div class="hl-curtain l"></div><div class="hl-curtain r"></div><div class="hl-lamp"></div>' +
      '<div class="hl-marquee"><i></i><span><small>WARMTH MYSTERY THEATRE</small><b>迷霧劇場</b></span><i></i></div>' +
      '<div class="hl-floor"></div>' +
      '<div class="hl-doors">' + [['shelf', '劇本陳列室', 'book'], ['booth', '推理包廂', 'table'], ['cinema', '放映廳', 'film']].map(function (d) { return '<button class="hl-door" data-a="zone" data-z="' + d[0] + '"><span>' + ic(d[2]) + '</span><b>' + d[1] + '</b></button>'; }).join('') + '</div>' +
      '</div><p class="my-hall-hint" id="myhallhint">點館內的門，或下面的區域，就能走過去。</p></section>';
  }
  function featured() {
    var s = LIB.list.filter(function (x) { return x.featured; })[0]; if (!s) return '';
    var n = normScript(s.id), acts = n ? n.acts : 1, ends = n ? n.endings.length : 0;
    return '<button class="my-feat t-' + esc(s.theme) + '" data-a="open" data-s="' + esc(s.id) + '"><span class="ft-art">' + art(s.theme) + '</span>' +
      '<span class="ft-tx"><em class="my-badge gold">本週主打</em><small>' + esc(s.code + ' · ' + s.room) + '</small><b>' + esc(s.title) + '</b>' +
      '<span class="ft-tags">心理懸疑・沉浸式・多結局</span>' +
      '<span class="ft-meta">' + s.players.max + ' 人 · ' + acts + ' 幕 · ' + ends + ' 種結局 · ' + esc(s.minutes) + ' 分鐘</span>' +
      '<span class="ft-go">查看劇本' + ic('chev') + '</span></span></button>';
  }
  function scriptCard(s) {
    var soon = s.status === 'soon', n = soon ? null : normScript(s.id), t = tierOf(s);
    return '<button class="my-card t-' + esc(s.theme) + (soon ? ' soon' : '') + '" data-a="open" data-s="' + esc(s.id) + '">' +
      '<span class="cd-art">' + art(s.theme) + '<em>' + esc(s.code || '') + '</em></span>' +
      '<span class="cd-tx"><small>' + esc(s.room || '我的劇本') + '</small><b>' + esc(s.title) + '</b><span class="cd-line">' + esc(s.tagline || '') + '</span>' +
      '<span class="cd-meta">' + (s.cats || []).map(function (c) { return '<i>' + esc(catName(c)) + '</i>'; }).join('') +
      (soon ? '<i class="soon">籌備中</i>' : '<i>' + (n ? n.players.min === n.players.max ? n.players.max : n.players.min + '–' + n.players.max : '?') + ' 人</i>' + (s.tutorial ? '<i class="ok">新手</i>' : '') + (s.license ? '<i class="lic">已授權改編</i>' : '') + (s.mine ? '<i>我的</i>' : '<i class="ok">' + (t.price ? '第一版免費' : '免費') + '</i>')) +
      '</span></span></button>';
  }
  function zoneGrid() {
    return '<section class="my-sec"><h2 class="my-h"><span>館內區域</span><small>FLOOR GUIDE</small></h2><div class="my-zones">' + ZONES.map(function (z) {
      return '<button class="my-zone" data-a="zone" data-z="' + z[0] + '"><span class="zn-ic">' + ic(z[3]) + '</span><span class="zn-tx"><b>' + z[1] + '</b><small>' + z[2] + '</small></span></button>';
    }).join('') + '</div></section>';
  }
  function catChips() {
    return '<div class="my-chips" role="group" aria-label="分類">' + LIB.CATS.map(function (c) { return '<button data-a="cat" data-v="' + c[0] + '" aria-pressed="' + (S.cat === c[0]) + '">' + c[1] + '</button>'; }).join('') + '</div>';
  }
  function filtered() { return LIB.list.filter(function (s) { return S.cat === 'all' || (s.cats || []).indexOf(S.cat) >= 0; }); }
  function onlineCase(){
    return W && W.go ? '<section class="my-sec"><button class="my-cta" data-a="casebook">' + ic('table') + '<span><b>霧港調查社</b><small>2–6 人真人合作 · 好友、群組與結案卷宗</small></span>' + ic('chev') + '</button></section>' : '';
  }
  function hallView() {
    return topBar('迷霧劇場', 'WARMTH MYSTERY THEATRE', '<button class="my-ib" data-a="zone" data-z="reception" aria-label="接待大廳">' + ic('info') + '</button>') +
      '<div class="my-scroll">' + hallStage() + onlineCase() + '<section class="my-sec">' + featured() + '</section>' +
      '<section class="my-sec"><h2 class="my-h"><span>劇本</span><small>NOW SHOWING</small></h2>' + catChips() + '<div class="my-cards">' + filtered().map(scriptCard).join('') + '</div></section>' +
      zoneGrid() + '<p class="my-foot-note">迷霧劇場的劇本除了標示「已授權改編」的作品外，都是餘溫原創。AI 玩家只讀得到自己那份角色本。</p></div>';
  }
  function shelfView() {
    var M = mine();
    return topBar('劇本陳列室', 'SCRIPT GALLERY') + '<div class="my-scroll"><section class="my-sec">' + catChips() + '<div class="my-cards">' + filtered().map(scriptCard).join('') + '</div></section>' +
      '<section class="my-sec"><h2 class="my-h"><span>我的劇本</span><small>只在這台裝置</small></h2>' +
      (M.length ? '<div class="my-cards">' + M.map(function (m) { return scriptCard(Object.assign({}, m.script, { id: m.id, mine: true, status: 'play', theme: m.script.theme || 'manor', cats: m.script.cats || [] })); }).join('') + '</div>' : '<p class="my-note">還沒有自己的劇本。到創作者工作室導入或從空白開始寫。</p>') +
      '<button class="my-btn wide" data-a="zone" data-z="studio">' + ic('pen') + '創作者工作室</button></section></div>';
  }
  function roomsView() {
    var G = E.store().list(), live = G.filter(function (g) { return !g.ended; }), done = G.filter(function (g) { return g.ended; });
    function row(g) {
      var s = scriptById(g.sid), ph = E.PH[g.phase] || { zh: g.phase };
      var role = s && g.me ? ((s.roles || []).filter(function (r) { return r.id === g.me; })[0] || {}).name : '';
      return '<div class="my-row"><span class="rw-ic t-' + esc((s && s.theme) || 'manor') + '">' + ic(g.ended ? 'theater' : 'table') + '</span><span class="rw-tx"><b>' + esc(g.title) + '</b><small>' + (g.mode === 'watch' ? '觀劇' : role ? '你是「' + esc(role) + '」' : '') + ' · ' + esc(g.ended ? '已結束' : ph.zh) + ' · ' + fmt(g.updated) + '</small></span>' +
        '<span class="rw-act">' + (g.ended ? '<button class="my-btn sm" data-a="review" data-g="' + esc(g.id) + '">復盤</button>' : '<button class="my-btn sm pri" data-a="resume" data-g="' + esc(g.id) + '">繼續</button>') +
        '<button class="my-ib sm" data-a="del-game" data-g="' + esc(g.id) + '" aria-label="刪除">' + ic('trash') + '</button></span></div>';
    }
    return topBar('推理包廂', 'PRIVATE BOOTH') + '<div class="my-scroll"><section class="my-sec"><button class="my-cta" data-a="create">' + ic('plus') + '<span><b>建立推理包廂</b><small>選劇本、模式、人數、難度與恐怖強度</small></span>' + ic('chev') + '</button></section>' +
      '<section class="my-sec"><h2 class="my-h"><span>進行中</span><small>自動存檔</small></h2>' + (live.length ? '<div class="my-rows">' + live.map(row).join('') + '</div>' : '<p class="my-note">沒有進行中的局。每個階段都會自動存檔，中途離開之後可以在這裡繼續。</p>') + '</section>' +
      '<section class="my-sec"><h2 class="my-h"><span>已結束</span><small>可以復盤</small></h2>' + (done.length ? '<div class="my-rows">' + done.map(row).join('') + '</div>' : '<p class="my-note">還沒有完成的局。</p>') + '</section>' +
      onlineCase() + '<section class="my-sec"><p class="my-note">公開房間與本機劇本聯機仍在開發中。霧港調查社有獨立案件，既有存檔不會上傳。</p></section></div>';
  }
  function honorView() {
    var h = honor();
    var cards = LIB.playable.map(function (s0) {
      var s = normScript(s0.id); if (!s) return '';
      return '<div class="my-hon"><h3>' + esc(s.title) + '<small>' + Object.keys(h.endings).filter(function (k) { return k.indexOf(s.id + ':') === 0; }).length + ' / ' + s.endings.length + '</small></h3><div class="my-ecards">' + s.endings.map(function (e) {
        var got = h.endings[s.id + ':' + e.id];
        return got ? '<button class="my-ecard k-' + e.kind + '" data-a="cinema-play" data-s="' + esc(s.id) + '" data-e="' + esc(e.id) + '"><small>ENDING</small><b>' + esc(e.name) + '</b><i>' + esc(e.quote) + '</i><em>' + fmt(got.at) + '</em></button>' :
          '<div class="my-ecard lock"><small>ENDING</small><b>？？？</b><i>' + ic('lock') + '</i></div>';
      }).join('') + '</div></div>';
    }).join('');
    var ach = '<div class="my-achs">' + ACH.map(function (a) { var got = h.ach[a[0]]; return '<div class="my-ach' + (got ? ' on' : '') + '"><span>' + ic(got ? 'medal' : 'lock') + '</span><b>' + esc(a[1]) + '</b><small>' + esc(a[2]) + '</small></div>'; }).join('') + '</div>';
    var rec = h.records.length ? '<div class="my-rows">' + h.records.slice(0, 20).map(function (r) { return '<div class="my-row"><span class="rw-tx"><b>' + esc(r.title) + '　<em class="my-grade g-' + esc(r.grade || 'C') + '">' + esc(r.grade || '—') + '</em></b><small>' + esc(r.endingName || '') + ' · ' + (r.mode === 'watch' ? '觀劇' : esc(r.role || '')) + ' · ' + fmt(r.at) + '</small></span></div>'; }).join('') + '</div>' : '<p class="my-note">還沒有遊玩紀錄。</p>';
    return topBar('榮譽展覽館', 'HALL OF HONOR') + '<div class="my-scroll"><section class="my-sec"><h2 class="my-h"><span>結局收藏卡</span><small>ENDINGS</small></h2>' + cards + '</section>' +
      '<section class="my-sec"><h2 class="my-h"><span>成就</span><small>' + Object.keys(h.ach).length + ' / ' + ACH.length + '</small></h2>' + ach + '</section>' +
      '<section class="my-sec"><h2 class="my-h"><span>遊玩紀錄</span><small>RECORDS</small></h2>' + rec + '</section></div>';
  }
  function seg(a, cur, opts) { return '<div class="my-seg" role="group">' + opts.map(function (o) { return '<button data-a="' + a + '" data-v="' + o[0] + '" aria-pressed="' + (String(cur) === String(o[0])) + '"' + (o[2] ? ' disabled' : '') + '>' + o[1] + '</button>'; }).join('') + '</div>'; }
  function sw(a, on, label, note) { return '<label class="my-sw"><span><b>' + label + '</b>' + (note ? '<small>' + note + '</small>' : '') + '</span><input type="checkbox" data-a="' + a + '"' + (on ? ' checked' : '') + '><i></i></label>'; }
  function q3d() { try { return (window.W3D && window.W3D.quality) || localStorage.getItem('warmth.3d.quality') || 'auto'; } catch (e) { return 'auto'; } }
  function meView() {
    var me = profile(), cols = ['#C9A15A', '#B5485A', '#7E9C8F', '#8C7BB8', '#5D86A8', '#C77E5A', '#D8C3A0', '#6B6B78'];
    return topBar('更衣室與設定', 'DRESSING ROOM') + '<div class="my-scroll">' +
      '<section class="my-sec"><h2 class="my-h"><span>我的形象</span><small>坐在包廂裡的你</small></h2><div class="my-look">' + av(me, 'xl') +
      '<div class="lk-f"><label class="my-fld"><span>名字</span><input class="my-in" id="myname" maxlength="12" value="' + esc(me.name === '你' ? '' : me.name) + '" placeholder="在館內怎麼稱呼你"></label>' +
      '<div class="my-swatch" role="group" aria-label="代表色">' + cols.map(function (c) { return '<button data-a="me-color" data-v="' + c + '" style="--c:' + c + '" aria-pressed="' + (me.color === c) + '" aria-label="代表色 ' + c + '"></button>'; }).join('') + '</div></div></div>' +
      '<div class="my-btns"><button class="my-btn" data-a="me-pick">' + ic('photo') + '選一張頭像</button><button class="my-btn" data-a="me-profile">' + ic('user') + '帶入餘溫個人資料</button><button class="my-btn" data-a="me-vrm">' + ic('hanger') + '從「形象」帶入 VRM</button></div>' +
      (me.vrm ? '<p class="my-note">3D 包廂裡會用你的 VRM：' + esc(me.vrmName || '我的 VRM') + '（只在 3D 模式、這台裝置）<button class="my-link" data-a="me-vrm-x">不用了</button></p>' : '<p class="my-note">名字和頭像只存在這台裝置。3D 模式下，你也可以用自己在「形象」導入的 VRM 入座。</p>') + '</section>' +
      '<section class="my-sec"><h2 class="my-h"><span>聲音</span><small>AUDIO</small></h2><label class="my-range"><span>音量</span><input type="range" min="0" max="100" value="' + Math.round(P.vol * 100) + '" data-a="p-vol"></label>' +
      sw('p-sfx', P.sfx, '環境音效', '低低的持續音、音樂盒、風聲（這台裝置合成，不下載檔案）') + sw('p-voice', P.voice, '角色語音', '用這台裝置的語音念出台詞') + '</section>' +
      '<section class="my-sec"><h2 class="my-h"><span>恐怖演出</span><small>可以隨時調整</small></h2><div class="my-fld"><span>強度</span>' + seg('p-horror', P.horror, [[0, '0 關閉'], [1, '1 氣氛'], [2, '2 緊張'], [3, '3 強烈']]) + '</div>' +
      sw('p-jump', P.jump, '突發驚嚇', '強度 2 以上才會出現；關掉就只保留氣氛') + '</section>' +
      '<section class="my-sec"><h2 class="my-h"><span>畫面</span><small>DISPLAY</small></h2><div class="my-fld"><span>動態效果</span>' + seg('p-motion', P.motion, [['auto', '跟隨系統'], ['reduce', '減少'], ['full', '完整']]) + '</div>' +
      '<div class="my-fld"><span>預設場景</span>' + seg('p-scene', P.scene, [['3d', '3D'], ['25d', '2.5D'], ['text', '純文字']]) + '</div>' +
      '<div class="my-fld"><span>3D 畫質</span>' + seg('p-q', q3d(), [['auto', '自動'], ['high', '高'], ['mid', '中'], ['low', '低']]) + '</div>' +
      '<p class="my-note">3D 場景' + (D3.st === 'ready' ? '可以使用。' : D3.st === 'fail' ? '這台裝置用不了（' + esc(D3.why) + '），會自動改用 2.5D。' : '會在需要時載入；不支援的裝置自動改用 2.5D。') + '</p></section>' +
      '<section class="my-sec"><h2 class="my-h"><span>AI</span><small>AI PLAYERS</small></h2>' + aiLine() + '</section>' +
      '<section class="my-sec"><button class="my-cta" data-a="zone" data-z="studio">' + ic('pen') + '<span><b>創作者工作室</b><small>導入 PDF／TXT／DOCX／Markdown／JSON，或從空白開始寫</small></span>' + ic('chev') + '</button></section></div>';
  }

  // ═════════════════════ 劇本詳情 ═════════════════════
  function openScript(id) {
    var s0 = scriptById(id); if (!s0) return;
    var soon = s0.status === 'soon', s = soon ? null : normScript(id), t = tierOf(s0);
    var meta = soon ? [['狀態', '籌備中'], ['分類', (s0.cats || []).map(catName).join('、')]] :
      s.format === 'book' ? [['人數', s.players.min === s.players.max ? s.players.max + ' 人' : s.players.min + '–' + s.players.max + ' 人'], ['階段', s.acts + ' 個'], ['結局', s.endings.length + ' 種']].concat(s.minutes ? [['時長', s.minutes + ' 分鐘']] : []).concat([['紙本', s.clues.length + ' 份'], ['分級', s.rating], ['來源', s.license]]).concat(s.author ? [['作者', s.author]] : []) :
      [['人數', s.players.min === s.players.max ? s.players.max + ' 人' : s.players.min + '–' + s.players.max + ' 人'], ['幕數', s.acts + ' 幕' + (s.flow.act2 && s.flow.act2.short ? '（短反轉）' : '')], ['結局', s.endings.length + ' 種'], ['時長', (s.minutes || '?') + ' 分鐘'], ['線索', s.clues.length + ' 張'], ['分級', s.rating]];
    var h = '<div class="my-dcv t-' + esc(s0.theme) + '">' + art(s0.theme) + '<span><small>' + esc((s0.code ? s0.code + ' · ' : '') + (s0.room || '我的劇本')) + '</small><b>' + esc(s0.title) + '</b><em>' + esc(s0.en || '') + '</em></span></div>' +
      '<p class="my-lead">' + esc(s0.tagline || '') + '</p>' + (s0.intro ? '<p class="my-p">' + esc(s0.intro) + '</p>' : '') +
      '<dl class="my-meta">' + meta.map(function (m) { return '<div><dt>' + m[0] + '</dt><dd>' + esc(m[1]) + '</dd></div>'; }).join('') + '</dl>';
    if (soon) h += '<div class="my-soon"><b>籌備中的主題包廂</b><p>「' + esc(s0.room) + '」還在籌備，劇本內容沒有公開。上架時會在這裡通知。</p></div>';
    else {
      if (s.warnings.length) h += '<div class="my-warn"><b>' + ic('info') + '內容提醒</b><ul>' + s.warnings.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul></div>';
      h += '<h3 class="my-h3">登場角色</h3><div class="my-roles">' + s.roles.map(function (r) { return '<div class="my-role">' + av({ name: r.name, color: r.color }) + '<span><b>' + esc(r.name) + '<small>' + esc([r.title, r.age ? r.age + ' 歲' : ''].filter(Boolean).join(' · ')) + '</small></b><i>' + esc(r.public) + '</i></span></div>'; }).join('') + '</div>';
    }
    if (s0.license) h += (s0.origin ? '<p class="my-note">原作：' + esc(s0.origin) + '</p>' : '') + '<div class="my-price"><span><small>授權</small><b>' + esc(s0.license) + '</b></span><em class="ok">第一版免費遊玩</em></div>';
    else if (!s0.mine) h += '<div class="my-price"><span><small>價格層級</small><b>' + esc(t.name) + (t.price ? ' · ' + t.price.toLocaleString('en-US') + ' 虹幣' : ' · 免費') + '</b></span>' +
      (soon ? '<em>籌備中</em>' : t.price ? '<em class="ok">第一版免費遊玩</em>' : '<em class="ok">免費</em>') + '<button class="my-btn sm" disabled>上架後開放購買</button></div>' +
      '<p class="my-note">價格層級：新手免費、微型 1,500、短篇 3,000、標準 6,000、精品 9,000、大型多結局 14,000、特別製作 3D 24,000 虹幣。第一版所有可以玩的內建劇本都免費。</p>';
    else h += '<p class="my-note">' + (s0.confirmed ? '你已經逐項確認過這本劇本，可以遊玩。只能自己玩，不會上架。' : '這本劇本還沒有經過逐項確認，確認之後才能遊玩。') + '</p>';
    var foot = soon ? '<button class="my-btn wide" disabled>籌備中</button>' :
      s0.mine ? '<button class="my-btn" data-a="studio-edit" data-s="' + esc(id) + '">' + ic('pen') + '編輯</button><button class="my-btn pri" data-a="create" data-s="' + esc(id) + '"' + (s0.confirmed ? '' : ' disabled') + '>' + ic('table') + '建立推理包廂</button>' :
        '<button class="my-btn pri wide" data-a="create" data-s="' + esc(id) + '">' + ic('table') + '建立推理包廂</button>';
    sheet(h, { title: '劇本詳情', en: 'SCRIPT', cls: 'tall', foot: foot });
  }

  // ═════════════════════ 建立推理包廂 ═════════════════════
  function newDraft(sid) {
    var s = normScript(sid || 'whiterabbit') || normScript('whiterabbit');
    return { sid: s.id, mode: 'solo', n: s.players.max, host: 'ai', scene: P.scene === '3d' && D3.st === 'fail' ? '25d' : P.scene, voice: P.voice, sfx: P.sfx, whisper: true, autosave: true, diff: P.diff || 'normal', horror: P.horror, jump: P.jump, seatsBy: {} };
  }
  function createView() {
    var d = S.draft, s = normScript(d.sid), bk = s.format === 'book', est = bk && window.MysBook ? window.MysBook.estimate(s, d) : AI.estimate(s, d);
    var playable = LIB.playable.concat(mine().filter(function (m) { return m.confirmed; }).map(function (m) { return Object.assign({}, m.script, { id: m.id }); }));
    var h = topBar('建立推理包廂', 'NEW BOOTH') + '<div class="my-scroll create">';
    h += '<section class="my-sec"><h2 class="my-h"><span>劇本</span></h2><div class="my-pick">' + playable.map(function (x) { return '<button class="my-pk t-' + esc(x.theme || 'manor') + '" data-a="c-sid" data-v="' + esc(x.id) + '" aria-pressed="' + (x.id === d.sid) + '"><b>' + esc(x.title) + '</b><small>' + esc(x.room || '我的劇本') + '</small></button>'; }).join('') + '</div></section>';
    h += '<section class="my-sec"><h2 class="my-h"><span>遊玩模式</span></h2><div class="my-modes">' + (bk ? (s.players.min <= 1 ? [['one', '單人', '照原作單人規則：兩份都由你讀，可以任意順序閱讀', false]] : []).concat([
      ['solo', '雙人：你＋AI 搭檔', 'AI 搭檔只拿到自己那一份，要互相轉述才拼得出真相', false], ['watch', '觀劇模式', '兩位 AI 各自讀自己的劇本、互相討論給你看', false],
      ['friends', '好友組隊', '本劇本聯機開發中。可從大廳前往霧港調查社。', true]]) : [
      ['solo', '單人沉浸', 'AI 補足所有席位，你扮演其中一位', false], ['watch', '觀劇模式', 'AI 自己推理給你看，你坐在觀眾席', false],
      ['friends', '好友組隊', '本劇本聯機開發中。可從大廳前往霧港調查社。', true], ['public', '公開房間', '開發中', true]
    ]).map(function (m) { return '<button class="my-mode" data-a="c-mode" data-v="' + m[0] + '" aria-pressed="' + (d.mode === m[0]) + '"' + (m[3] ? ' disabled' : '') + '><b>' + m[1] + (m[3] ? '<em>即將開放</em>' : '') + '</b><small>' + m[2] + '</small></button>'; }).join('') + '</div></section>';
    var ns = []; for (var n = s.players.min; n <= Math.min(s.players.max, s.roles.length); n++) ns.push([n, n + ' 人']);
    if (bk) h += '<section class="my-sec"><div class="my-fld"><span>人數</span><small class="my-note">' + (s.players.min === s.players.max ? '這本固定 ' + s.players.max + ' 人。' : '這本 ' + s.players.min + '–' + s.players.max + ' 人：依上面選的模式。') + '原作是實體推理遊戲，照原作的閱讀順序一步一步拿紙本；主持詞照稿，不花 AI。</small></div>' +
      '<div class="my-fld"><span>場景模式</span>' + seg('c-scene', d.scene, [['3d', '3D'], ['25d', '2.5D'], ['text', '純文字']]) + '<small class="my-note">' + (d.scene === '3d' ? '3D 場景載入失敗或裝置不支援時，會自動改用 2.5D。' : d.scene === 'text' ? '只有文字與按鈕，最省電。' : 'CSS 畫的包廂，所有裝置都能用。') + '</small></div>' +
      '<div class="my-fld"><span>AI 難度</span>' + seg('c-diff', d.diff, [['easy', '新手'], ['normal', '普通'], ['hard', '進階'], ['expert', '專家']]) + '<small class="my-note">影響觀劇時 AI 答題會不會出錯；雙人時搭檔照自己那份資料回答。</small></div>' +
      sw('c-voice', d.voice, '角色語音', '用這台裝置的語音念台詞') + sw('c-sfx', d.sfx, '環境音效') + sw('c-autosave', d.autosave, '自動存檔', '每一步自動存；關掉就要自己按存檔') + '</section>';
    else h += '<section class="my-sec"><div class="my-fld"><span>人數</span>' + seg('c-n', d.n, ns) + (ns.length === 1 ? '<small class="my-note">這本固定 ' + ns[0][0] + ' 人。</small>' : '') + '</div>' +
      '<div class="my-fld"><span>主持人</span>' + seg('c-host', d.host, [['ai', 'AI 主持人'], ['human', '真人主持人（即將開放）', true]]) + '<small class="my-note">AI 主持人照劇本寫好的主持詞進行，不花點數；只有你自由提問時才會呼叫 AI。</small></div>' +
      '<div class="my-fld"><span>場景模式</span>' + seg('c-scene', d.scene, [['3d', '3D'], ['25d', '2.5D'], ['text', '純文字']]) + '<small class="my-note">' + (d.scene === '3d' ? (D3.st === 'fail' ? '這台裝置用不了 3D（' + esc(D3.why) + '），進包廂時會自動改用 2.5D。' : '3D 場景載入失敗或裝置不支援時，會自動改用 2.5D。') : d.scene === 'text' ? '只有文字與按鈕，最省電。' : 'CSS 畫的包廂與房間，所有裝置都能用。') + '</small></div>' +
      '<div class="my-fld"><span>AI 難度</span>' + seg('c-diff', d.diff, [['easy', '新手'], ['normal', '普通'], ['hard', '進階'], ['expert', '專家']]) + '<small class="my-note">' + esc({ easy: '新手：AI 比較粗心，推理面板會給提示。', normal: '普通：AI 照證據推理，偶爾漏掉線索之間的關係。', hard: '進階：AI 會比對時間線與證詞；真兇也更會藏。', expert: '專家：AI 推理嚴謹，真兇幾乎不留破綻。' }[d.diff]) + '</small></div>' +
      '<div class="my-fld"><span>恐怖強度</span>' + seg('c-horror', d.horror, [[0, '0'], [1, '1'], [2, '2'], [3, '3']]) + '</div>' + sw('c-jump', d.jump, '突發驚嚇', '強度 2 以上才會出現') +
      sw('c-voice', d.voice, '角色語音', '用這台裝置的語音念台詞') + sw('c-sfx', d.sfx, '環境音效') + sw('c-whisper', d.whisper, '允許私聊與秘密交換', '自由調查時可以一對一問 AI、交換線索') + sw('c-autosave', d.autosave, '自動存檔', '每個階段自動存；關掉就要自己按存檔') + '</section>';
    // 席位：哪些劇本角色由你的餘溫角色來演
    if (bk && d.mode === 'one') h += '';
    else h += '<section class="my-sec"><h2 class="my-h"><span>席位</span><small>邀請餘溫角色</small></h2><p class="my-note">AI 席位可以由你的餘溫角色來演：用那位角色的性格說話，但知道的事只限劇本的角色本。你在角色分配時選到的那一位，由你自己扮演。</p><div class="my-seats">' +
      s.roles.slice(0, Math.max(d.n, s.roles.filter(function (r) { return r.core; }).length)).map(function (r) {
        var b = d.seatsBy[r.id];
        return '<button class="my-seatpk" data-a="c-seat" data-r="' + esc(r.id) + '">' + av(b ? { name: b.name, avatar: b.avatar, color: r.color } : { name: r.name, color: r.color }) + '<span><b>' + esc(r.name) + '<small>' + esc(r.title) + '</small></b><i>' + (b ? '由「' + esc(b.name) + '」扮演' : 'AI 演員') + '</i></span>' + ic('chev') + '</button>';
      }).join('') + '</div></section>';
    if (bk) h += '<section class="my-sec"><div class="my-est"><b>' + ic('sparkle') + '預估 AI 呼叫次數：約 ' + est.base + ' 次</b><p>' + (d.mode === 'one' ? '單人模式不需要 AI 搭檔；只有詢問 NPC 的追問才會呼叫 AI（每問一次 1 次）。' : '每一步搭檔轉述一次；你和搭檔討論、詢問 NPC 每次另加 1 次，整局通常 ' + est.base + '–' + est.max + ' 次。') + '沒有 AI 也能玩完：搭檔用寫好的轉述台詞，NPC 直接說出口供全文。</p>' + aiLine() + '</div></section>';
    else h += '<section class="my-sec"><div class="my-est"><b>' + ic('sparkle') + '預估 AI 呼叫次數：約 ' + est.base + ' 次</b><p>照流程：' + est.ai + ' 位 AI 玩家各自自我介紹、討論 ' + ((s.flow.discuss1 || {}).rounds || 2) + ' 輪、最後陳述，每次一句話、一次呼叫。' + (d.mode === 'watch' ? '' : '私聊、公開質問、問主持人每次另加 1 次，整局通常 ' + est.base + '–' + est.max + ' 次。') + '搜證、投票、主持詞都不花 AI。</p>' + aiLine() + '</div></section>';
    h += '</div><footer class="my-foot"><button class="my-btn pri wide" data-a="c-go">' + ic('door') + '開啟包廂</button></footer>';
    return h;
  }
  function seatSheet(rid) {
    var d = S.draft, s = normScript(d.sid), r = E.roleOf(s, rid);
    sheet('<p class="my-note">選一位餘溫角色來演「' + esc(r.name) + '」。他會用自己的語氣說話，但只知道「' + esc(r.name) + '」的角色本。</p><div class="my-list" id="mychars">' + (CH.loaded ? charList(rid) : '<p class="my-note">讀取你的角色…</p>') + '</div>',
      { title: '誰來演' + r.name, en: 'CASTING' });
    if (!CH.loaded) loadChars().then(function () { var el = $('#mychars'); if (el) el.innerHTML = charList(rid); });
  }
  function charList(rid) {
    var d = S.draft, cur = d.seatsBy[rid];
    var h = '<button class="my-row pick" data-a="c-seat-set" data-r="' + esc(rid) + '" data-c=""><span class="rw-tx"><b>AI 演員</b><small>用劇本的預設人格</small></span>' + (!cur ? ic('check') : '') + '</button>';
    if (!CH.list.length) return h + '<p class="my-note">' + (W && W.live ? '還沒有可以邀請的角色。' : '要從餘溫主畫面打開迷霧劇場，才能邀請你的角色。') + '</p>';
    return h + CH.list.map(function (c) {
      var used = Object.keys(d.seatsBy).some(function (k) { return k !== rid && d.seatsBy[k] && d.seatsBy[k].id === c.id; });
      return '<button class="my-row pick" data-a="c-seat-set" data-r="' + esc(rid) + '" data-c="' + esc(c.id) + '"' + (used ? ' disabled' : '') + '>' + av(c) + '<span class="rw-tx"><b>' + esc(c.name) + '</b><small>' + esc(used ? '已經在別的席位' : (c.persona || '').slice(0, 40)) + '</small></span>' + (cur && cur.id === c.id ? ic('check') : '') + '</button>';
    }).join('');
  }

  // ═════════════════════ 區域 ═════════════════════
  function zone(z) {
    // 讓 3D 大廳裡的自己走過去；走路途中經過別的區域不要再打開別的頁面
    if (S.hall && S.hall.go) try { S.hallBusy = Date.now() + 8000; Promise.resolve(S.hall.go(z)).then(function () { S.hallBusy = Date.now() + 400; }, function () { S.hallBusy = 0; }); } catch (e) { S.hallBusy = 0; }
    if (z === 'shelf') return setTab('shelf');
    if (z === 'booth') return setTab('rooms');
    if (z === 'honor') return setTab('honor');
    if (z === 'dressing') return setTab('me');
    if (z === 'studio') { if (window.MYS.studio) window.MYS.studio.open(); return; }
    if (z === 'evidence') { if (window.MYS.board) window.MYS.board.vault(); return; }
    if (z === 'review') return reviewList();
    if (z === 'cinema') return cinema();
    if (z === 'whisper') return whisperZone();
    if (z === 'reception') return reception();
  }
  function reception() {
    sheet('<p class="my-lead">歡迎光臨迷霧劇場。</p><p class="my-p">這是一座可以走進去玩的 AI 劇本殺館。你帶著自己的形象進館、開一間包廂，和各自獨立思考的 AI 玩家一起搜證、討論、投票，最後看結局、聽主持人復盤。</p>' +
      '<h3 class="my-h3">館內導覽</h3><div class="my-list">' + ZONES.map(function (z) { return '<button class="my-row pick" data-a="zone" data-z="' + z[0] + '"><span class="rw-ic">' + ic(z[3]) + '</span><span class="rw-tx"><b>' + z[1] + '</b><small>' + z[4] + '</small></span>' + ic('chev') + '</button>'; }).join('') + '</div>' +
      '<h3 class="my-h3">內容提醒</h3><p class="my-p">劇本裡可能有死亡事件與怪談氣氛，但不描寫血腥。恐怖演出有 0–3 的強度、可以關掉突發驚嚇、降低音量，遊戲中隨時可以退出，進度會保存。所有特殊演出只發生在遊戲畫面裡，不會動到你的裝置。</p>' +
      '<h3 class="my-h3">AI 狀態</h3>' + aiLine(), { title: '接待大廳', en: 'RECEPTION', cls: 'tall' });
  }
  function reviewList() {
    var G = E.store().list().filter(function (g) { return g.ended; });
    sheet(G.length ? '<div class="my-list">' + G.map(function (g) { return '<button class="my-row pick" data-a="review" data-g="' + esc(g.id) + '"><span class="rw-ic">' + ic('theater') + '</span><span class="rw-tx"><b>' + esc(g.title) + '</b><small>' + fmt(g.updated) + '</small></span>' + ic('chev') + '</button>'; }).join('') + '</div>' : '<p class="my-note">還沒有完成的局。玩完一局，就能在這裡聽主持人復盤：完整時間線、漏掉的線索、推理評分。</p>', { title: '復盤劇院', en: 'REVIEW THEATRE' });
  }
  function cinema() {
    var h = honor(), keys = Object.keys(h.endings);
    sheet(keys.length ? '<p class="my-note">點一張結局收藏卡，重新放映那個結局。</p><div class="my-ecards">' + keys.map(function (k) {
      var p = k.split(':'), s = normScript(p[0]), e = s && E.endingOf(s, p[1]); if (!e) return '';
      return '<button class="my-ecard k-' + e.kind + '" data-a="cinema-play" data-s="' + esc(s.id) + '" data-e="' + esc(e.id) + '"><small>' + esc(s.title) + '</small><b>' + esc(e.name) + '</b><i>' + esc(e.quote) + '</i></button>';
    }).join('') + '</div>' : '<p class="my-note">放映廳還是空的。玩到結局之後，結局收藏卡會出現在這裡，可以重看。</p>', { title: '放映廳', en: 'CINEMA' });
  }
  function whisperZone() {
    var G = E.store().list().filter(function (g) { return !g.ended && g.mode !== 'watch'; });
    sheet('<p class="my-p">在遊戲的「自由調查與私聊」階段，你可以把任何一位 AI 角色請到這裡一對一說話：問他的行蹤、拿出線索質問、或交換情報。AI 會記得你們私下說過的話，但其他人聽不到。</p>' +
      (G.length ? '<h3 class="my-h3">繼續進行中的局</h3><div class="my-list">' + G.map(function (g) { return '<button class="my-row pick" data-a="resume" data-g="' + esc(g.id) + '"><span class="rw-ic">' + ic('whisper') + '</span><span class="rw-tx"><b>' + esc(g.title) + '</b><small>' + esc((E.PH[g.phase] || {}).zh || '') + '</small></span>' + ic('chev') + '</button>'; }).join('') + '</div>' : '<p class="my-note">現在沒有進行中的局。</p>'), { title: '私密談話室', en: 'WHISPER ROOM' });
  }

  // ═════════════════════ 繪製 ═════════════════════
  function setTab(t) { S.tab = t; S.screen = ''; closeSheet(); render(); try { view.querySelector('.my-scroll').scrollTop = 0; } catch (e) { /* 略過 */ } }
  function render() {
    disposeHall();
    root.setAttribute('data-screen', S.screen || S.tab);
    if (S.screen === 'create') { view.innerHTML = createView(); tabs.hidden = true; return; }
    if (S.screen === 'studio') { tabs.hidden = true; if (window.MYS.studio) window.MYS.studio.render(view); return; }
    tabs.hidden = false;
    view.innerHTML = S.tab === 'shelf' ? shelfView() : S.tab === 'rooms' ? roomsView() : S.tab === 'honor' ? honorView() : S.tab === 'me' ? meView() : hallView();
    tabs.innerHTML = TABS.map(function (t) { return '<button data-a="tab" data-v="' + t[0] + '" aria-current="' + (S.tab === t[0] ? 'page' : 'false') + '">' + ic(t[2]) + '<span>' + t[1] + '</span></button>'; }).join('');
    if (S.tab === 'hall') mountHall();
  }
  // 大廳的 3D：可以用就把 MYS3D.hall 嵌在上方，點區域或走到區域都打開對應頁面
  function mountHall() {
    var host = $('#myhall3d');
    if (!host || !want3d()) return;
    function active() { return host.isConnected && want3d() && !S.hall && S.tab === 'hall' && !S.screen; }
    load3d().then(async function (M) {
      if (!M || !active()) return;
      await window.W3D?.env?.prepareRoom?.();
      if (!active()) return;
      var me = profile(), fallback = $('#myhall25');
      function failed(e) {
        if (!host.isConnected) return;
        console.warn('[迷霧劇場] 3D 大廳沒有啟動，改用 2.5D', e);
        disposeHall();
        host.hidden = true;
        fallback.classList.remove('under3d');
      }
      try {
        // 保留可以點選的門，等第一幀準備好再切換。hidden 會讓場景量不到尺寸。
        host.style.visibility = 'hidden';
        host.hidden = false;
        // 自己的 VRM 形象交給 3D 模組用 'vrm:<id>' 載入；沒有就用頭像圖當胸前徽章
        var url = me.vrm ? 'vrm:' + me.vrm : (/^(data:image|https?:|blob:)/.test(me.avatar || '') ? me.avatar : '');
        S.hall = M.hall(host, { avatar: { name: me.name, color: me.color, url: url || undefined }, onZone: function (z) { if (Date.now() < (S.hallBusy || 0) || !sheetWrap.hidden) return; zone(z); }, onReady: function () { var t = $('#myhallhint'); if (t) t.textContent = '拖曳轉動視角，走到區域門口或點它就能進去。'; } });
        var hall = S.hall;
        hall.ready.then(function (ok) {
          if (!ok || hall !== S.hall || !host.isConnected) return;
          host.style.visibility = '';
          fallback.classList.add('under3d');
        }, failed);
      } catch (e) { failed(e); }
    });
  }
  function disposeHall() { if (S.hall) { try { S.hall.dispose(); } catch (e) { /* 略過 */ } S.hall = null; } }

  // ═════════════════════ 事件 ═════════════════════
  function act(a, b, e) {
    var d = S.draft;
    switch (a) {
      case 'back':
        if (!sheetWrap.hidden) return closeSheet();
        if (S.screen) { S.screen = ''; return render(); }
        if (S.tab !== 'hall') return setTab('hall');
        if (W && W.back) W.back(); else history.back(); return;
      case 'tab': return setTab(b.getAttribute('data-v'));
      case 'sheet-x': return closeSheet();
      case 'cat': S.cat = b.getAttribute('data-v'); var sc = view.querySelector('.my-scroll'), top = sc ? sc.scrollTop : 0; render(); var sc2 = view.querySelector('.my-scroll'); if (sc2) sc2.scrollTop = top; return;
      case 'open': return openScript(b.getAttribute('data-s'));
      case 'casebook': if (W && W.go) W.go('Casebook.html', b); return;
      case 'zone': closeSheet(); return zone(b.getAttribute('data-z'));
      case 'ai-setup': if (W && W.go) W.go('AI.html'); return;
      case 'create': closeSheet(); S.draft = newDraft(b.getAttribute('data-s') || 'whiterabbit'); S.screen = 'create'; render(); AI.check().then(function () { if (S.screen === 'create') render(); }); return;
      case 'c-sid': d.sid = b.getAttribute('data-v'); var s1 = normScript(d.sid); d.n = s1.players.max; d.seatsBy = {}; if (d.mode === 'one' && (s1.format !== 'book' || s1.players.min > 1)) d.mode = 'solo'; return render();
      case 'c-mode': if (b.disabled) return; d.mode = b.getAttribute('data-v'); return render();
      case 'c-n': d.n = +b.getAttribute('data-v'); return render();
      case 'c-host': return;
      case 'c-scene': d.scene = b.getAttribute('data-v'); if (d.scene === '3d') load3d().then(function () { if (S.screen === 'create') render(); }); return render();
      case 'c-diff': d.diff = b.getAttribute('data-v'); return render();
      case 'c-horror': d.horror = +b.getAttribute('data-v'); return render();
      case 'c-seat': return seatSheet(b.getAttribute('data-r'));
      case 'c-seat-set':
        var cid = b.getAttribute('data-c'), rid = b.getAttribute('data-r');
        if (!cid) delete d.seatsBy[rid]; else { var c = CH.list.filter(function (x) { return x.id === cid; })[0]; if (c) d.seatsBy[rid] = { id: c.id, name: c.name, avatar: c.avatar, persona: c.persona }; }
        closeSheet(); return render();
      case 'c-go':
        P.diff = d.diff; savePrefs();
        if (!window.MYS.play) return toast('遊戲模組沒有載入');
        S.screen = ''; window.MYS.play.start(d); return;
      case 'resume': closeSheet(); if (window.MYS.play) window.MYS.play.resume(b.getAttribute('data-g')); return;
      case 'review': closeSheet(); if (window.MYS.play) window.MYS.play.review(b.getAttribute('data-g')); return;
      case 'del-game':
        if (b.getAttribute('data-ok') !== '1') { b.setAttribute('data-ok', '1'); b.classList.add('warn'); toast('再按一次刪除這一局'); return; }
        E.store().remove(b.getAttribute('data-g')); return render();
      case 'cinema-play': closeSheet(); if (window.MYS.play) window.MYS.play.cinema(b.getAttribute('data-s'), b.getAttribute('data-e')); return;
      case 'studio-edit': closeSheet(); if (window.MYS.studio) window.MYS.studio.open(b.getAttribute('data-s')); return;
      case 'me-color': var me = profile(); me.color = b.getAttribute('data-v'); saveProfile(me); return render();
      case 'me-pick': return pickAvatar();
      case 'me-profile': return fromProfile();
      case 'me-vrm': return pickVrm();
      case 'me-vrm-x': var m2 = profile(); m2.vrm = ''; m2.vrmName = ''; saveProfile(m2); return render();
      case 'me-vrm-set': var m3 = profile(); m3.vrm = b.getAttribute('data-v'); m3.vrmName = b.getAttribute('data-n') || ''; saveProfile(m3); closeSheet(); toast('3D 包廂會用這個 VRM 入座'); return render();
      case 'p-horror': P.horror = +b.getAttribute('data-v'); savePrefs(); return render();
      case 'p-motion': P.motion = b.getAttribute('data-v'); savePrefs(); return render();
      case 'p-scene': P.scene = b.getAttribute('data-v'); savePrefs(); if (P.scene === '3d') load3d().then(function () { if (S.tab === 'me') render(); }); return render();
      case 'p-q': var q = b.getAttribute('data-v'); try { if (window.W3D) window.W3D.quality = q; else localStorage.setItem('warmth.3d.quality', q); } catch (x) { /* 略過 */ } return render();
    }
    var h = HANDLERS.click[a]; if (h) h(b, e);
  }
  // 其他模組（遊戲、推理面板、工作室）登記自己的按鈕：MYS.on('click'|'change'|'input', 'data-a 的值', fn)
  var HANDLERS = { click: {}, change: {}, input: {} };
  function on(type, a, fn) { HANDLERS[type][a] = fn; }
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]'); if (!b || !root.contains(b)) return;
    if (b.tagName === 'INPUT') return;
    if (b.disabled) return;
    SND.unlock();
    act(b.getAttribute('data-a'), b, e);
  });
  root.addEventListener('change', function (e) {
    var t = e.target, a = t.getAttribute && t.getAttribute('data-a'); if (!a) return;
    var d = S.draft;
    if (a === 'p-sfx') { P.sfx = t.checked; savePrefs(); if (!P.sfx) SND.stop(); }
    else if (a === 'p-voice') { P.voice = t.checked; savePrefs(); if (!P.voice) TTS.stop(); }
    else if (a === 'p-jump') { P.jump = t.checked; savePrefs(); }
    else if (a === 'p-vol') { P.vol = (+t.value || 0) / 100; savePrefs(); SND.vol(P.vol); }
    else if (/^c-(jump|voice|sfx|whisper|autosave)$/.test(a) && d) { d[a.slice(2)] = t.checked; }
    else if (HANDLERS.change[a]) HANDLERS.change[a](t, e);
  });
  root.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'myname') { var me = profile(); me.name = t.value.trim().slice(0, 12); saveProfile(me); }
    else if (t.getAttribute && t.getAttribute('data-a') === 'p-vol') { P.vol = (+t.value || 0) / 100; SND.vol(P.vol); }
    else if (t.getAttribute && HANDLERS.input[t.getAttribute('data-a')]) HANDLERS.input[t.getAttribute('data-a')](t, e);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheetWrap.hidden) closeSheet(); });

  // 形象：選頭像（裁成正方形，存在這台裝置）
  function pickAvatar() {
    var WA = window.WarmthAvatar;
    var p = WA && WA.pick ? WA.pick(256) : new Promise(function (res) {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.style.cssText = 'position:fixed;left:-9999px';
      document.body.appendChild(inp);
      inp.onchange = function () {
        var f = inp.files && inp.files[0]; inp.remove(); if (!f) return res('');
        var u = URL.createObjectURL(f), im = new Image();
        im.onload = function () { var s = Math.min(im.width, im.height), c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 256, 256); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', 0.86)); };
        im.onerror = function () { URL.revokeObjectURL(u); res(''); };
        im.src = u;
      };
      inp.click();
    });
    Promise.resolve(p).then(function (url) { if (!url) return; var me = profile(); me.avatar = url; saveProfile(me); render(); toast('換好頭像了'); }, function (e) { toast((e && e.message) || '沒有選到圖片'); });
  }
  function fromProfile() {
    var wp = lsGet('warmth.profile', {}) || {}, me = profile();
    var WA = window.WarmthAvatar;
    var p = W && W.live && WA && WA.profile ? WA.profile() : Promise.resolve({ src: '', name: '' });
    p.then(function (r) {
      me.name = String(r.name || wp.name || me.name || '').slice(0, 12) || me.name;
      var a = r.src || (/^(data:image\/|https?:)/.test(wp.avatar || '') ? wp.avatar : '');
      if (a && !/^blob:/.test(a)) me.avatar = a; else if (a && /^blob:/.test(a)) me.avatar = a;
      saveProfile(me); render(); toast(a || r.name || wp.name ? '帶入了你的餘溫個人資料' : '找不到個人資料，名字和頭像可以在這裡自己設定');
    });
  }
  function pickVrm() {
    var A = window.YWAvatars;
    if (!A || !A.list) return toast('這個版本沒有載入「形象」');
    A.list('vrm').then(function (l) {
      l = (l || []).filter(function (m) { return m && m.kind === 'vrm'; });
      sheet(l.length ? '<div class="my-list">' + l.map(function (m) { return '<button class="my-row pick" data-a="me-vrm-set" data-v="' + esc(m.id) + '" data-n="' + esc(m.name) + '">' + (m.thumb ? '<span class="my-av"><img src="' + esc(m.thumb) + '" alt=""></span>' : '<span class="rw-ic">' + ic('user') + '</span>') + '<span class="rw-tx"><b>' + esc(m.name) + '</b><small>VRM · 這台裝置</small></span></button>'; }).join('') + '</div><p class="my-note">只有 3D 模式會用到。3D 用不了時，包廂裡會顯示你的頭像。</p>' :
        '<p class="my-note">還沒有導入 VRM。到「形象」App 導入之後，就能在這裡帶進包廂。</p>' + (W && W.go ? '<button class="my-btn wide" data-a="go-avatar">打開「形象」</button>' : ''), { title: '從形象帶入', en: 'VRM' });
    }, function (e) { toast((e && e.message) || '讀不到形象'); });
  }
  // 3D 用：把 VRM 變成這一頁的 blob 網址
  function vrmUrl() {
    var me = profile(), A = window.YWAvatars;
    if (!me.vrm || !A || !A.data) return Promise.resolve('');
    return A.data(me.vrm).then(function (d) { return d && d.buf ? URL.createObjectURL(new Blob([d.buf], { type: 'model/gltf-binary' })) : ''; }, function () { return ''; });
  }

  // ═════════════════════ 特效（2.5D／文字模式用 CSS；3D 模式另外交給 stage.fx） ═════════════════════
  // name：memory 記憶重現｜loop 時間循環｜reveal 身分揭露｜shift 環境異變｜meta 畫面裡的 Meta 劇情｜jump 突發驚嚇｜ending 結局
  function fx(name, o) {
    o = o || {};
    var calm = reduced(), text = o.text || '';
    return new Promise(function (res) {
      var dur = o.ms || { memory: 3400, loop: 2800, reveal: 2600, shift: 1800, meta: 0, jump: 900, ending: 1600 }[name] || 2000;
      fxEl.className = 'my-fx on fx-' + name + (calm ? ' calm' : '');
      var inner = '';
      if (name === 'loop') inner = '<div class="fx-clock"><i class="h"></i><i class="m"></i></div><b>' + esc(o.clock || '21:00') + '</b>';
      else if (name === 'reveal') inner = '<div class="fx-spot"></div><b>' + esc(o.name || '') + '</b>';
      else if (name === 'jump') inner = '<div class="fx-rabbit">' + ic('ghost') + '</div>';
      else if (name === 'meta') inner = '<div class="fx-win" role="alertdialog"><header><i></i><i></i><i></i><span>WARMTH OS · 系統訊息</span></header><p>' + esc(text) + '</p><small>（這是劇情演出，不是真的系統訊息）</small><button class="my-btn sm" data-fx-ok>我知道了</button></div>';
      fxEl.innerHTML = '<div class="fx-l">' + inner + (text && name !== 'meta' ? '<p class="fx-t">' + esc(text) + '</p>' : '') + '</div>';
      fxEl.setAttribute('aria-hidden', 'false');
      if (name === 'jump') SND.sfx('jump'); else if (name !== 'meta') SND.sfx('bell');
      function end() { fxEl.className = 'my-fx'; fxEl.innerHTML = ''; fxEl.setAttribute('aria-hidden', 'true'); res(); }
      if (name === 'meta') { var b = fxEl.querySelector('[data-fx-ok]'); if (b) b.addEventListener('click', end, { once: true }); return; }
      fxEl.onclick = function () { fxEl.onclick = null; end(); };
      setTimeout(function () { if (fxEl.classList.contains('fx-' + name)) end(); }, calm ? Math.min(dur, 1400) : dur);
    });
  }

  // ═════════════════════ 啟動 ═════════════════════
  window.MYS = {
    W: W, E: E, AI: AI, LIB: LIB, S: S, P: P, ZONES: ZONES,
    esc: esc, $: $, $$: $$, ic: ic, av: av, art: art, toast: toast, sheet: sheet, closeSheet: closeSheet, lsGet: lsGet, lsSet: lsSet, fmt: fmt, hash: hash,
    savePrefs: savePrefs, reduced: reduced, profile: profile, saveProfile: saveProfile, honor: honor, saveHonor: saveHonor, award: award, ACH: ACH,
    mine: mine, saveMine: saveMine, scriptById: scriptById, normScript: normScript, dropNorm: dropNorm,
    SND: SND, TTS: TTS, load3d: load3d, want3d: want3d, D3: D3, vrmUrl: vrmUrl, fx: fx, aiLine: aiLine, seg: seg, sw: sw,
    render: render, setTab: setTab, loadChars: loadChars, CH: CH, view: view, tabs: tabs, root: root, on: on, topBar: topBar, newDraft: newDraft, openScript: openScript
  };
  function boot() {
    applyMotion();
    render();
    AI.check().then(function () { if (S.tab === 'me' || S.screen === 'create') render(); });
    // 從網址直接開：#play=<劇本 id>、#resume=<局 id>、#studio
    var m = /#(open|play|resume|studio)(?:=([\w-]+))?/.exec(location.hash || '');
    if (m) {
      if (m[1] === 'open' && m[2]) openScript(m[2]);
      else if (m[1] === 'play' && m[2]) { S.draft = newDraft(m[2]); S.screen = 'create'; render(); }
      else if (m[1] === 'resume' && m[2] && window.MYS.play) window.MYS.play.resume(m[2]);
      else if (m[1] === 'studio' && window.MYS.studio) window.MYS.studio.open();
    }
    root.addEventListener('click', function (e) { var b = e.target.closest('[data-a="go-avatar"]'); if (b && W && W.go) W.go('Avatar.html'); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 0); }); else setTimeout(boot, 0);
})();
