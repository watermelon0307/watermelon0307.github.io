/* 餘溫・狼人殺 WEREWOLF V1.0 · 長夜之宴 —— 介面
 *
 * ── 整合說明（給外殼／主畫面）──────────────────────────────────────────────
 *  入口：os/Werewolf.html（data-wos-root 的 #ww，390×844）。頁面名稱 'Werewolf'，可用 WOS.go('Werewolf') 打開。
 *  網址 hash 直接開到某一頁：#quick 快速開始、#create 建立房間、#watch AI 觀戰（建立房間、預設純 AI）、#roles 身份圖鑑、
 *    #academy 新手學院、#history 歷史對局；sessionStorage 'warmth.werewolf.entry' 也可以放同樣的字（讀過就刪）。
 *  檔案：werewolf-engine.js（規則引擎，window.WWEngine）、werewolf-ai.js（AI 玩家，window.WWAI）、werewolf-sfx.js（音效，window.WWSfx）、
 *    werewolf.js（本檔，介面）、werewolf.css。測試：node tools/werewolf-test/run.js。
 *  後端：只用 GET /api/characters（kind !== 'npc' 的角色入座）、GET /api/providers（active.provider === 'mock' 時不呼叫模型）、
 *    POST /api/ai/design（每段 AI 發言一次；失敗或 8 秒逾時改用模板）。不寫任何角色記憶，不改任何角色資料。
 *  localStorage：
 *    warmth.werewolf.settings  房間設定與偏好（板子、難度、規則、主持人、音量、語音）
 *    warmth.werewolf.history   最近 20 局的完整紀錄（復盤用；空間不夠時自動丟掉最舊的）
 *    warmth.werewolf.career    推理生涯統計（場次、各陣營勝場、標記準確率）
 *    warmth.werewolf.live      進行中的對局（設定＋回覆紀錄，離開後回來可以續玩）
 * ────────────────────────────────────────────────────────────────────────────
 */
(function () {
  'use strict';
  var W = window.WOS || { live: false, api: function () { return Promise.reject(new Error('offline')); }, back: function () { history.back(); } };
  var E = window.WWEngine, AI = window.WWAI, SFX = window.WWSfx || { play: function () {}, volume: function () {}, mute: function () {} };
  var R = E.ROLES;
  var root = document.getElementById('ww'), view = document.getElementById('wwview'), over = document.getElementById('wwover');
  var sheetWrap = document.getElementById('wwsheet'), toastEl = document.getElementById('wwtoast');
  var REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ---------- 小工具 ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return v === undefined ? null : false; } }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDur(ms) { var s = Math.max(0, Math.round(ms / 1000)); return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60); }
  function fmtDate(t) { var d = new Date(t); return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function zhNum(n) { return ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十'][n] || String(n); }
  var tT = 0;
  function toast(msg, ms) { toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2400); }
  function $(sel, el) { return (el || root).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || root).querySelectorAll(sel)); }
  function rand(a) { return a[Math.floor(Math.random() * a.length)]; }

  // ---------- 圖示（細線） ----------
  function svg(d, vb) { return '<svg viewBox="' + (vb || '0 0 24 24') + '" aria-hidden="true">' + d + '</svg>'; }
  var IC = {
    back: '<path d="M15 5l-7 7 7 7"/>',
    moon: '<path d="M19.5 14.5A7.5 7.5 0 1 1 9.5 4.5a6 6 0 0 0 10 10z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M8 7.5h8M8 11h6"/>',
    dots: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
    sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
    mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
    eyeClosed: '<path d="M3 11c2.5 3.5 5.5 5 9 5s6.5-1.5 9-5"/><path d="M6 14.5l-1.6 2M12 16v2.6M18 14.5l1.6 2M9 15.6l-.8 2.4M15 15.6l.8 2.4"/>',
    eye: '<path d="M2.5 12c2.6-4.6 5.8-7 9.5-7s6.9 2.4 9.5 7c-2.6 4.6-5.8 7-9.5 7s-6.9-2.4-9.5-7z"/><circle cx="12" cy="12" r="3"/>',
    badge: '<path d="M12 2.8l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16l-5.2 2.8 1-5.8-4.2-4.1 5.8-.8z"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
    play: '<path d="M7 5l12 7-12 7z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    ff: '<path d="M4 6l8 6-8 6zM12 6l8 6-8 6z"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>',
    chev: '<path d="M9 5l7 7-7 7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    hourglass: '<path d="M6.5 3h11M6.5 21h11M7.5 3c0 5 4.5 6 4.5 9s-4.5 4-4.5 9M16.5 3c0 5-4.5 6-4.5 9s4.5 4 4.5 9"/>',
    mask: '<path d="M4 6c3 1.5 13 1.5 16 0v6c0 4.5-3.5 8-8 8s-8-3.5-8-8z"/><path d="M8 11.5c.8-.8 2.2-.8 3 0M13 11.5c.8-.8 2.2-.8 3 0M9.5 16c1.5 1 3.5 1 5 0"/>',
    cap: '<path d="M2.5 9L12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11v5c3 2.2 8 2.2 11 0v-5M21.5 9v5"/>',
    cards: '<rect x="3.5" y="5" width="10" height="15" rx="1.6" transform="rotate(-10 8.5 12.5)"/><rect x="10" y="4" width="10" height="15" rx="1.6" transform="rotate(8 15 11.5)"/>',
    chair: '<path d="M7 3.5h10v8H7zM5.5 11.5h13M7 11.5V21M17 11.5V21M7 16h10"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17.5" cy="9" r="2.5"/><path d="M16 14.5a5 5 0 0 1 6 5"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
    gem: '<path d="M6 3.5h12l3.5 5L12 21 2.5 8.5z"/><path d="M2.5 8.5h19M9 3.5L7.5 8.5 12 21l4.5-12.5L15 3.5"/>',
    flame: '<path d="M12 3c3 4 6 6.5 6 11a6 6 0 0 1-12 0c0-2.5 1.2-4 2.5-5.5.3 2 1.3 3 2.3 3.2C10 9 10.5 6 12 3z"/>',
    gun: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/>',
    scroll: '<path d="M7 4h11a2 2 0 0 1 2 2v1h-4M7 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V7M7 4a2 2 0 0 1 2 2v0"/><path d="M9 10h6M9 13.5h6M9 17h4"/>',
    crown: '<path d="M3.5 18.5h17l1-11-5.5 4-4-7-4 7-5.5-4z"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18"/>',
    quill: '<path d="M20 4c-7 1-11 5-13 12l-2.5 4.5M7 16c3 0 6-1 8-3M9.5 11.5c2.5 0 4.5-.5 6.5-2"/>'
  };
  var SIG = {
    seer: '<path d="M2.8 12c2.6-4.4 5.7-6.6 9.2-6.6s6.6 2.2 9.2 6.6c-2.6 4.4-5.7 6.6-9.2 6.6S5.4 16.4 2.8 12z"/><circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r=".9"/><path d="M12 1.8v1.8M5.4 3.9l1 1.4M18.6 3.9l-1 1.4"/>',
    witch: '<path d="M9.5 2.8h5M10.4 2.8v5.1L5.6 16.4a3.6 3.6 0 0 0 3.1 5.3h6.6a3.6 3.6 0 0 0 3.1-5.3l-4.8-8.5V2.8"/><path d="M7.2 14.2c2.2-1 4.4 1 6.6 0s3-.4 3 0"/><circle cx="10.6" cy="17.6" r=".7"/><circle cx="13.6" cy="18.8" r=".5"/>',
    hunter: '<circle cx="12" cy="12" r="7.2"/><circle cx="12" cy="12" r="2.6"/><path d="M12 1.8v5M12 17.2v5M1.8 12h5M17.2 12h5"/>',
    guard: '<path d="M12 2.6l7.6 3v6.2c0 4.7-3.2 8-7.6 9.6-4.4-1.6-7.6-4.9-7.6-9.6V5.6z"/><path d="M12 6.6v11M7.8 10.8h8.4"/>',
    idiot: '<path d="M3.4 10.2c3.4-.4 5.4 2 8.6 2s5.2-2.4 8.6-2l-2.2 8.6H5.6z"/><circle cx="3.4" cy="8.2" r="1.4"/><circle cx="20.6" cy="8.2" r="1.4"/><circle cx="12" cy="5.4" r="1.4"/><path d="M6.4 9.2L12 6.8l5.6 2.4M5 21.2h14"/>',
    villager: '<path d="M12 2.6c1.8 2.3 1.8 3.7 0 5.3-1.8-1.6-1.8-3-0-5.3z"/><path d="M8.6 9.6h6.8l.8 9.6H7.8z"/><path d="M8.2 14.2h7.6M6 21.4h12"/>',
    wolf: '<path d="M4.4 3.2l3.6 5.4h8l3.6-5.4 1.2 8.4-3.2 5.6L12 21.2l-5.6-4-3.2-5.6z"/><path d="M9 12.2l1.4.9M15 12.2l-1.4.9M10.8 16.4h2.4L12 17.8z"/>',
    wolfking: '<path d="M4.4 6.2l3.6 4.6h8l3.6-4.6 1.2 7.6-3.2 4.8L12 22l-5.6-3.4-3.2-4.8z"/><path d="M8.2 5.2l1.6 1.6L12 3.2l2.2 3.6 1.6-1.6-.8 3.6H9z"/><path d="M9.2 14l1.3.8M14.8 14l-1.3.8M10.8 17.6h2.4L12 18.8z"/>'
  };
  function sig(role) { return svg(SIG[role] || SIG.villager); }
  function ic(name) { return svg(IC[name]); }
  function frame(cls, inner, attrs) { return '<div class="ww-frame ' + (cls || '') + '"' + (attrs || '') + '><i class="ww-corner tl"></i><i class="ww-corner tr"></i><i class="ww-corner bl"></i><i class="ww-corner br"></i>' + inner + '</div>'; }
  function bframe(cls, inner, attrs) { return '<button class="ww-frame ' + (cls || '') + '"' + (attrs || '') + '><i class="ww-corner tl"></i><i class="ww-corner tr"></i><i class="ww-corner bl"></i><i class="ww-corner br"></i>' + inner + '</button>'; }
  var ORN = '<div class="ww-orn" aria-hidden="true"><i></i><b></b><b class="f"></b><b></b><i></i></div>';
  function hue(s) { return E.hash(String(s || '')) % 360; }
  function avatar(p, size, me) {
    var nm = (p && p.name) || '?', src = p && p.avatar;
    var img = src ? '<img src="' + esc(src) + '" alt="" draggable="false" onerror="this.remove()">' : '';
    return '<span class="ww-av' + (me ? ' me' : '') + '" style="--s:' + (size || 40) + 'px;--h:' + hue(nm) + '"><i>' + esc(nm === '你' ? '你' : nm.slice(0, 1)) + '</i>' + img + '</span>';
  }
  function tarot(role, w, extra) {
    var r = R[role];
    return '<div class="ww-tarot' + (r.faction === 'wolf' ? ' wolf' : '') + (extra ? ' ' + extra : '') + '" style="--w:' + (w || 150) + 'px"><i class="rays"></i><div class="num">' + r.num + '</div><div class="arch">' + sig(role) + '</div><div class="zh">' + r.zh + '</div><div class="en">' + r.en + '</div><div class="fac">' + E.FACTIONS[r.faction].zh + '</div></div>';
  }
  function cardBack(w) { return '<div class="ww-tarot back" style="--w:' + (w || 150) + 'px"><div class="bk">' + svg('<circle cx="12" cy="12" r="9"/><path d="M15.5 6.5A6.5 6.5 0 1 0 15.5 17.5 5.2 5.2 0 1 1 15.5 6.5z"/><path d="M12 1.5v2M12 20.5v2M1.5 12h2M20.5 12h2"/>') + '</div></div>'; }
  function moonArt() {
    return '<svg viewBox="0 0 92 92" aria-hidden="true"><defs><radialGradient id="wwmg" cx="40%" cy="38%"><stop offset="0" stop-color="#F6E6C4"/><stop offset=".7" stop-color="#C9A974"/><stop offset="1" stop-color="#8E7148"/></radialGradient></defs>' +
      '<circle cx="46" cy="46" r="44" fill="none" stroke="rgba(213,189,148,.35)" stroke-width=".6"/><circle cx="46" cy="46" r="38" fill="none" stroke="rgba(213,189,148,.18)" stroke-width=".5" stroke-dasharray="1 4"/>' +
      '<path d="M57 22a26 26 0 1 0 13 34 21 21 0 1 1-13-34z" fill="url(#wwmg)" opacity=".95"/>' +
      '<g stroke="rgba(240,221,182,.7)" stroke-width=".7"><path d="M46 1v6M46 85v6M1 46h6M85 46h6"/></g><circle cx="24" cy="30" r="1" fill="#F0DDB6"/><circle cx="70" cy="70" r=".8" fill="#F0DDB6"/><circle cx="20" cy="62" r=".6" fill="#F0DDB6"/></svg>';
  }

  // ---------- 儲存 ----------
  var K = { settings: 'warmth.werewolf.settings', history: 'warmth.werewolf.history', career: 'warmth.werewolf.career', live: 'warmth.werewolf.live' };
  var DEF = { boardId: 'b9', mode: 'play', diff: 'normal', len: 'normal', host: 'butler', anim: 'full', seat: 0, rules: Object.assign({}, E.DEFAULT_RULES), tts: false, voices: false, sfx: true, vol: 0.7, cast: [], quick: false, view: 'public', speed: 1 };
  var SET = Object.assign({}, DEF, ls(K.settings) || {});
  SET.rules = Object.assign({}, E.DEFAULT_RULES, SET.rules || {});
  function saveSet() { ls(K.settings, SET); }
  SFX.volume(SET.vol); SFX.mute(!SET.sfx);

  // ---------- 主持人（企劃 7.1：三位） ----------
  var HOSTS = {
    butler: { zh: '莊園管家', en: 'THE BUTLER', note: '優雅、冷靜，古典英倫風', icon: 'crown', voice: { rate: 0.92, pitch: 0.78 }, L: {
      night: ['夜幕已經落下。各位賓客，請閉上眼睛。', '燭火漸暗，長夜開始。請閉眼。'],
      wake_guard: ['守衛，請睜眼。今夜你想守護哪一位？'], wake_wolf: ['狼人，請睜眼。請在低語中選定今晚的目標。'], wake_witch: ['女巫，請睜眼。'], wake_seer: ['預言家，請睜眼。你想看清誰的真面目？'],
      sleep: ['請閉眼。'],
      sheriff_start: ['天亮了。在公布昨夜之前，先請有意競選警長的賓客舉手。'],
      sheriff_run: ['上警的賓客是：{list}。'], sheriff_run_none: ['無人上警，本局沒有警長。'],
      sheriff_order: ['警上發言從 {x} 開始。'], sheriff_withdraw: ['{list} 選擇退水。'], sheriff_vote: ['請警下的賓客投票。'],
      sheriff_elected: ['{x} 將佩戴警徽。'], sheriff_none: ['警徽流失，本局沒有警長。'], sheriff_pk: ['{list} 平票，請進行 PK 發言。'],
      dawn_dead: ['天亮了。很遺憾，昨夜 {list} 離開了宴席。'], dawn_peace: ['天亮了。昨夜無人離席，是個平安夜。'],
      last: ['請 {x} 留下遺言。'], direction: ['警長決定從 {dir} 開始發言。'], discussion: ['請從 {x} 開始，依序發言。'],
      vote: ['發言結束。請各位投下手中的一票。'], vote_res: ['{x} 以 {n} 票得票最高。'], tie: ['{list} 平票。請兩位再陳述一次。'], no_exile: ['票數未能決定，今天無人離開。'],
      exile: ['{x} 被請離了宴席。'], idiot: ['{x} 翻開了底牌，是白痴。他將留下，但失去投票的權利。'], shoot: ['槍聲響起。{x} 帶走了 {y}。'],
      badge_pass: ['{x} 將警徽交給了 {y}。'], badge_torn: ['{x} 撕下了警徽。'], reveal: ['{x} 的身份是 {role}。'],
      win_good: ['黎明驅散了長夜。好人陣營獲勝。'], win_wolf: ['燭火熄滅，狼嚎響徹莊園。狼人陣營獲勝。'], draw: ['長夜沒有贏家。平局。'],
      speak: ['請 {x} 發言。'], your_turn: ['輪到您了。']
    } },
    maiden: { zh: '神秘少女', en: 'THE MAIDEN', note: '空靈、輕柔，童話旁白', icon: 'spark', voice: { rate: 0.98, pitch: 1.35 }, L: {
      night: ['月亮爬上來了，大家要乖乖閉上眼睛喔。', '噓，夜晚來了。閉上眼睛吧。'],
      wake_guard: ['守衛，醒一醒，今晚要保護誰呢？'], wake_wolf: ['狼人們，悄悄睜開眼睛，選一位今晚的客人吧。'], wake_witch: ['女巫，妳的瓶子在發光喔。'], wake_seer: ['預言家，看看水晶球，想知道誰的秘密？'],
      sleep: ['好了，閉上眼睛。'],
      sheriff_start: ['早安。說出結果之前，想當警長的人請舉手。'],
      sheriff_run: ['想當警長的是 {list}。'], sheriff_run_none: ['沒有人想當警長呢。'],
      sheriff_order: ['從 {x} 開始說吧。'], sheriff_withdraw: ['{list} 悄悄退下了。'], sheriff_vote: ['沒有上警的人，請投票。'],
      sheriff_elected: ['{x} 戴上了閃亮的警徽。'], sheriff_none: ['警徽掉進了霧裡，這局沒有警長。'], sheriff_pk: ['{list} 一樣多票，再說一次吧。'],
      dawn_dead: ['天亮了……昨晚，{list} 沒有醒來。'], dawn_peace: ['天亮了，大家都平安醒來了。'],
      last: ['{x}，有什麼想留下的話嗎？'], direction: ['警長說，從 {dir} 開始。'], discussion: ['從 {x} 開始，一個一個說。'],
      vote: ['要選出一個人離開了。請投票。'], vote_res: ['{x} 得到最多票，{n} 票。'], tie: ['{list} 票數一樣，請再說一次。'], no_exile: ['今天沒有人離開。'],
      exile: ['{x} 要離開圓桌了。'], idiot: ['{x} 翻開卡片，原來是白痴！他可以留下來，但不能投票了。'], shoot: ['砰。{x} 帶走了 {y}。'],
      badge_pass: ['{x} 把警徽交給了 {y}。'], badge_torn: ['{x} 把警徽撕碎了。'], reveal: ['{x} 是{role}。'],
      win_good: ['太陽出來了，好人們贏了。'], win_wolf: ['月亮變紅了……狼人們贏了。'], draw: ['夢還沒醒，誰也沒有贏。'],
      speak: ['{x}，輪到你了。'], your_turn: ['輪到你了喔。']
    } },
    ringmaster: { zh: '午夜司儀', en: 'THE RINGMASTER', note: '華麗、戲劇化，馬戲團風', icon: 'mask', voice: { rate: 1.05, pitch: 0.95 }, L: {
      night: ['女士們、先生們！燈光熄滅，午夜的表演正式開始！', '布幕落下，請閉上眼睛，好戲在黑暗中上演！'],
      wake_guard: ['守衛登場！今晚，你的盾牌要擋在誰的面前？'], wake_wolf: ['狼群登台！挑選今晚的祭品吧！'], wake_witch: ['女巫，魔藥已經就位！'], wake_seer: ['預言家，揭開水晶球的布幕！'],
      sleep: ['謝幕，閉眼！'],
      sheriff_start: ['晨光燈亮起！公布結果之前，先來一場警長選拔秀！'],
      sheriff_run: ['今晚的候選人：{list}！'], sheriff_run_none: ['沒有人敢上台？那警徽就封存吧！'],
      sheriff_order: ['聚光燈先照向 {x}！'], sheriff_withdraw: ['{list} 鞠躬退場！'], sheriff_vote: ['台下的觀眾，請投出你的一票！'],
      sheriff_elected: ['掌聲送給新任警長 {x}！'], sheriff_none: ['警徽落空，本局沒有警長！'], sheriff_pk: ['{list} 平分秋色，加演一場 PK！'],
      dawn_dead: ['天亮了！但是，{list} 再也不會登台了。'], dawn_peace: ['天亮了！昨夜，所有演員安然無恙！'],
      last: ['{x}，最後的獨白時間！'], direction: ['警長指揮：從 {dir} 開場！'], discussion: ['好戲從 {x} 開始！'],
      vote: ['表決時刻！投下你的票！'], vote_res: ['{x} 拿下 {n} 票！'], tie: ['{list} 平手！加時賽開始！'], no_exile: ['觀眾意見分歧，今天沒有人下台！'],
      exile: ['{x}，請下台！'], idiot: ['驚喜反轉！{x} 是白痴，他留在台上，但交出了選票！'], shoot: ['一聲槍響！{x} 帶走了 {y}！'],
      badge_pass: ['{x} 把警徽拋給了 {y}！'], badge_torn: ['{x} 當眾撕毀了警徽！'], reveal: ['揭曉：{x} 是{role}！'],
      win_good: ['終幕！好人陣營贏得滿堂喝采！'], win_wolf: ['終幕！狼群統治了這座馬戲團！'], draw: ['終幕！這是一場沒有贏家的表演！'],
      speak: ['有請 {x}！'], your_turn: ['聚光燈給你！']
    } }
  };
  function H(key, args) {
    var h = HOSTS[(S.run && S.run.cfg.host) || SET.host] || HOSTS.butler;
    var arr = h.L[key] || HOSTS.butler.L[key] || [''];
    var t = arr[Math.floor(Math.random() * arr.length)];
    args = args || {};
    return t.replace(/\{(\w+)\}/g, function (m, k) { return args[k] != null ? args[k] : ''; });
  }

  // ---------- 朗讀（瀏覽器語音，可關） ----------
  var ttsTok = null;
  function stopSay() { if (ttsTok) ttsTok.stop = true; ttsTok = null; try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* 略過 */ } }
  function say(text, voice) {
    var S2 = window.speechSynthesis;
    if (!S2 || typeof SpeechSynthesisUtterance === 'undefined' || !text) return Promise.resolve();
    stopSay();
    var tok = ttsTok = { stop: false };
    return new Promise(function (res) {
      var est = 1500 + text.length * 260 / ((voice && voice.rate) || 1), done = false;
      var fin = function () { if (done) return; done = true; clearTimeout(g); res(); };
      var g = setTimeout(fin, Math.min(30000, est + 2500));
      try {
        var u = new SpeechSynthesisUtterance(text);
        u.lang = 'zh-TW'; u.rate = (voice && voice.rate) || 1; u.pitch = (voice && voice.pitch) || 1;
        var vs = S2.getVoices ? S2.getVoices() : [];
        var v = vs.filter(function (x) { return /^zh[-_](TW|HK|Hant)/i.test(x.lang); })[0] || vs.filter(function (x) { return /^zh/i.test(x.lang); })[0];
        if (v) u.voice = v;
        u.onend = fin; u.onerror = fin;
        if (tok.stop) { fin(); return; }
        S2.speak(u);
      } catch (e) { fin(); }
    });
  }

  // ---------- 資料 ----------
  var DATA = { chars: [], mock: true, loaded: false, me: '你' };
  var GUESTS = [
    ['霧川', '安靜的旅人，話不多，記性很好。'], ['白鷺', '溫和的花藝師，習慣先聽別人說完。'], ['夜航', '冷靜的船長，喜歡分析局勢、下判斷。'], ['青棠', '開朗的大學生，常常開玩笑。'],
    ['鹿鳴', '謹慎保守的圖書館員。'], ['燭影', '神秘的占卜師，憑直覺說話。'], ['南枝', '反骨的樂手，喜歡唱反調。'], ['寒星', '精準的天文學者，邏輯嚴謹。'],
    ['雲雀', '活潑的新手，容易跟著大家走。'], ['霜降', '沉默的守林人，觀察入微。'], ['墨染', '毒舌又機智的評論家。'], ['松煙', '老練的棋手，經驗豐富。']
  ];
  function guest(i) { var g = GUESTS[i % GUESTS.length]; return { id: 'guest_' + i, name: g[0], avatar: '', guest: true, data: { persona: g[1], speech: { catchphrases: [] } } }; }
  function loadData() {
    if (DATA.loaded) return Promise.resolve(DATA);
    var p1 = W.api('/api/characters').then(function (r) {
      var list = Array.isArray(r) ? r : (r && (r.characters || r.items)) || [];
      DATA.chars = list.filter(function (c) { return c && c.id && c.name && c.kind !== 'npc'; }).map(function (c) {
        return { id: c.id, name: String(c.name).slice(0, 16), avatar: typeof c.avatar === 'string' ? c.avatar : '', data: c.data || {}, kind: c.kind };
      });
    }).catch(function () { DATA.chars = []; });
    var p2 = W.api('/api/providers').then(function (r) { var a = r && r.active; DATA.mock = !(a && a.provider && a.provider !== 'mock'); DATA.provider = a && a.provider; }).catch(function () { DATA.mock = true; });
    return Promise.all([p1, p2]).then(function () { DATA.loaded = true; return DATA; });
  }
  function llmCall(system, prompt, maxTokens) {
    return W.api('/api/ai/design', { body: { system: system, prompt: prompt, maxTokens: maxTokens } }).then(function (r) { return (r && typeof r.text === 'string') ? r.text : ''; });
  }

  // ---------- 路由 ----------
  var S = { screen: 'lobby', run: null, create: null, replay: null };
  function setScene(s) { root.setAttribute('data-scene', s); }
  function show(html, cls) {
    view.innerHTML = '<div class="' + (cls || '') + '">' + html + '</div>';
    view.scrollTop = 0;
  }
  function go(screen, arg) {
    closeSheet(true);
    S.createLive = false;
    S.screen = screen;
    setScene(screen === 'game' ? 'night' : 'lobby');
    if (screen === 'lobby') renderLobby();
    else if (screen === 'create') renderCreate(arg);
    else if (screen === 'roles') renderRoles();
    else if (screen === 'academy') renderAcademy();
    else if (screen === 'history') renderHistory();
    else if (screen === 'result') renderResult(arg);
    else if (screen === 'replay') renderReplay(arg);
  }
  function topbar(title, en, backLabel, right) {
    return '<header class="ww-top"><button class="ww-ic" data-a="back" aria-label="' + esc(backLabel || '返回大廳') + '">' + ic('back') + '</button>' +
      '<div class="ww-ttl"><small>' + esc(en) + '</small><b>' + esc(title) + '</b></div>' + (right || '<span></span>') + '</header>';
  }

  // ======================================================================
  //  大廳
  // ======================================================================
  function career() { return Object.assign({ games: 0, wins: 0, watched: 0, good: { g: 0, w: 0 }, wolf: { g: 0, w: 0 }, markOk: 0, markN: 0 }, ls(K.career) || {}); }
  function renderLobby() {
    var hist = ls(K.history) || [], c = career(), live = ls(K.live);
    var winRate = c.games ? Math.round(c.wins / c.games * 100) + '%' : '—';
    var mark = c.markN ? Math.round(c.markOk / c.markN * 100) + '%' : '—';
    var h = '<div class="ww-scroll ww-lobby ww-in">' +
      '<header class="ww-top"><button class="ww-ic" data-a="exit" aria-label="返回主畫面">' + ic('back') + '</button><span></span>' +
      '<button class="ww-ic" data-a="sound" aria-label="' + (SET.sfx ? '關閉音效' : '開啟音效') + '">' + ic(SET.sfx ? 'sound' : 'mute') + '</button></header>' +
      '<section class="ww-hero"><div class="fan" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div class="ww-moon">' + moonArt() + '</div>' +
      '<div class="ww-club">WARMTH BOARD GAME CLUB</div><div class="ww-wordmark">WEREWOLF</div><h1 class="ww-title">長夜之宴</h1>' +
      '<div class="ww-tagline">真相藏在每一次發言之中。</div>' + ORN + '</section>' +
      bframe('ww-quick', '<span class="sig">' + ic('moon') + '</span><span><b>快速開始</b><small>QUICK MATCH</small><em>自動挑選板子與 AI 角色，直接入座</em></span>' + ic('chev'), ' data-a="quick" aria-label="快速開始"') +
      (live && live.cfg && live.cfg.engineCfg && E.board(live.cfg.engineCfg.boardId) ? '<button class="ww-resume" data-a="resume"><span><b>繼續未完成的長夜</b><span>' + esc(E.board(live.cfg.engineCfg.boardId).zh +' · 第 ' + (live.day || 1) + ' 天 · ' + (live.mode === 'watch' ? 'AI 觀戰' : '單人＋AI')) + '</span></span>' + ic('chev') + '</button>' : '') +
      '<div class="ww-grid">' +
      bframe('ww-tile', '<span class="ic">' + ic('chair') + '</span><b>建立房間</b><small>CREATE ROOM</small>', ' data-a="create"') +
      bframe('ww-tile', '<span class="ic">' + ic('mask') + '</span><b>AI 觀戰</b><small>AI THEATRE</small>', ' data-a="watch"') +
      bframe('ww-tile', '<span class="ic">' + ic('cards') + '</span><b>身份圖鑑</b><small>ROLE ARCHIVE</small>', ' data-a="roles"') +
      bframe('ww-tile', '<span class="ic">' + ic('cap') + '</span><b>新手學院</b><small>ACADEMY</small>', ' data-a="academy"') +
      '</div>' +
      '<div class="ww-grid" style="grid-template-columns:1fr">' + bframe('ww-tile', '<span class="ic">' + ic('hourglass') + '</span><span class="meta">' + hist.length + ' 局</span><b>歷史對局</b><small>REPLAYS · 完整復盤</small>', ' data-a="history" style="min-height:88px"') + '</div>' +
      '<div class="ww-h2"><b>推理生涯</b><small>CAREER</small></div>' +
      frame('ww-stats', '<div><b>' + c.games + '</b><span>對局</span></div><div><b>' + winRate + '</b><span>勝率</span></div><div><b>' + (c.good.w + '/' + c.good.g) + '</b><span>好人勝場</span></div><div><b>' + mark + '</b><span>標記準確</span></div>') +
      '<div class="ww-h2"><b>籌備中</b><small>COMING SOON</small></div>' +
      '<div class="ww-soon">' + ['板子工坊', '身份工坊', '公開房間', '真人聯機', '主題劇場', '收藏館'].map(function (t) { return '<span class="ww-chip">' + ic('lock') + t + '<i>籌備中</i></span>'; }).join('') + '</div>' +
      '<div class="ww-foot">WEREWOLF V1.0 · 6／9／12 人經典板子<br>所有身份與發言只屬於本局遊戲</div></div>';
    show(h);
  }

  // ======================================================================
  //  建立房間
  // ======================================================================
  function renderCreate(preset) {
    var C = S.create = S.create || {
      boardId: SET.boardId, mode: SET.mode, diff: SET.diff, len: SET.len, host: SET.host, anim: SET.anim, seat: SET.seat || 0,
      rules: Object.assign({}, SET.rules), tts: SET.tts, voices: SET.voices, cast: (SET.cast || []).slice(), quick: SET.quick, view: SET.view || 'public'
    };
    if (preset && preset.mode) C.mode = preset.mode;
    var b = E.board(C.boardId), n = b.n;
    if (C.seat > n) C.seat = 0;
    var castList = buildCast(C, n);
    var seg = function (key, opts, val) { return '<div class="ww-seg" role="radiogroup">' + opts.map(function (o) { return '<button role="radio" aria-checked="' + (val === o[0]) + '" class="' + (val === o[0] ? 'on' : '') + '" data-a="set" data-k="' + key + '" data-v="' + o[0] + '">' + o[1] + (o[2] ? '<small>' + o[2] + '</small>' : '') + '</button>'; }).join('') + '</div>'; };
    var tgl = function (key, label, sub) { var on = key.indexOf('rules.') === 0 ? C.rules[key.slice(6)] : C[key]; return '<div class="ww-row"><div class="t"><b>' + label + '</b>' + (sub ? '<span>' + sub + '</span>' : '') + '</div><button class="ww-tg' + (on ? ' on' : '') + '" role="switch" aria-checked="' + !!on + '" aria-label="' + esc(label) + '" data-a="tgl" data-k="' + key + '"></button></div>'; };
    var segRow = function (key, label, sub, opts) { var val = key.indexOf('rules.') === 0 ? C.rules[key.slice(6)] : C[key]; return '<div class="ww-row"><div class="t"><b>' + label + '</b>' + (sub ? '<span>' + sub + '</span>' : '') + '</div>' + seg(key, opts, val) + '</div>'; };
    var compIcons = function (bd) {
      var out = '';
      E.ROLE_ORDER.forEach(function (r) { for (var i = 0; i < (bd.roles[r] || 0); i++) out += '<i class="' + (R[r].faction === 'wolf' ? 'w' : '') + '" title="' + R[r].zh + '">' + sig(r) + '</i>'; });
      return out;
    };
    var D = AI.DIFFICULTY[C.diff];
    var enabled = ['sheriff', 'lastWords', 'revealOnDeath', 'allowAbstain'].filter(function (k) { return C.rules[k]; }).length + (C.tts ? 1 : 0);
    var h = '<div class="ww-scroll ww-in" style="padding-bottom:110px">' + topbar('建立房間', 'CREATE ROOM', '返回大廳') +
      '<div class="ww-field"><div class="lb">遊玩模式<small>MODE</small></div>' + seg('mode', [['play', '單人＋AI', 'SOLO'], ['watch', '純 AI 觀戰', 'THEATRE']], C.mode) + '</div>' +
      '<div class="ww-h2"><b>板子</b><small>BOARD</small><span>' + n + ' 人 · ' + b.zh + '</span></div>' +
      '<div class="ww-boards">' + E.BOARDS.map(function (bd) {
        return bframe('ww-board' + (bd.id === C.boardId ? ' on' : ''), '<div class="n">' + bd.n + '<small>人</small></div><b>' + bd.zh + '</b><span class="en">' + bd.en + '</span><div class="comp">' + compIcons(bd) + '</div>', ' data-a="set" data-k="boardId" data-v="' + bd.id + '" aria-pressed="' + (bd.id === C.boardId) + '"');
      }).join('') + '</div>' +
      '<p class="ww-note ww-pad" style="margin:10px 0 0">' + esc(b.note) + '</p>' +
      (C.mode === 'play' ? '<div class="ww-h2"><b>我的座位</b><small>YOUR SEAT</small></div><div class="ww-field"><div style="display:flex;flex-wrap:wrap;gap:6px"><button class="ww-chip' + (!C.seat ? ' on' : '') + '" data-a="set" data-k="seat" data-v="0">隨機入座</button>' +
        Array.from({ length: n }, function (_, i) { return '<button class="ww-chip' + (C.seat === i + 1 ? ' on' : '') + '" data-a="set" data-k="seat" data-v="' + (i + 1) + '" style="min-width:40px;justify-content:center">' + (i + 1) + '</button>'; }).join('') + '</div></div>' : '') +
      '<div class="ww-h2"><b>入座角色</b><small>CAST</small><span>' + castList.filter(function (c) { return !c.guest && !c.me; }).length + ' 位角色 · ' + castList.filter(function (c) { return c.guest; }).length + ' 位客座</span></div>' +
      frame('ww-cast', '<div class="ww-castgrid">' + castList.map(function (c) { return '<div class="c' + (c.me ? ' me' : '') + '">' + avatar(c, 44, c.me) + '<span>' + esc(c.me ? '你' : c.name) + '</span>' + (c.guest ? '<em>客座</em>' : '') + '</div>'; }).join('') + '</div>' +
        '<div style="display:flex;gap:8px;margin-top:14px"><button class="ww-btn ghost sm" style="flex:1" data-a="pickcast">' + ic('users') + '選擇角色</button><button class="ww-btn ghost sm" style="flex:1" data-a="shufflecast">' + ic('cards') + '隨機陣容</button></div>' +
        (DATA.chars.length ? '' : '<p class="ww-note" style="margin:10px 0 0">角色庫裡還沒有可以邀請的角色，座位會由客座玩家補滿。</p>')) +
      '<div class="ww-h2"><b>AI 推理難度</b><small>DIFFICULTY</small></div>' +
      '<div class="ww-field">' + seg('diff', [['easy', '入門'], ['normal', '標準'], ['hard', '困難'], ['expert', '專家']], C.diff) + '<p class="ww-note">' + esc(D.note) + ' 難度只影響推理能力與失誤率，不會讓 AI 看到更多資訊。</p></div>' +
      '<div class="ww-h2"><b>主持人</b><small>HOST</small></div>' +
      '<div class="ww-hosts">' + Object.keys(HOSTS).map(function (k) { var hh = HOSTS[k]; return bframe('ww-host' + (C.host === k ? ' on' : ''), '<span class="em">' + ic(hh.icon) + '</span><b>' + hh.zh + '</b><span>' + hh.note + '</span>', ' data-a="set" data-k="host" data-v="' + k + '"'); }).join('') + '</div>' +
      '<div class="ww-h2"><b>對局設定</b><small>OPTIONS</small></div>' +
      frame('ww-rows', segRow('len', '發言長度', 'AI 每段發言的篇幅', [['short', '簡短'], ['normal', '標準']]) +
        segRow('anim', '開場動畫', '發牌與翻牌', [['full', '完整'], ['fast', '快速'], ['skip', '跳過']]) +
        (C.mode === 'watch' ? tgl('quick', '快速模擬', '不播放過程、不呼叫模型，直接看結果與復盤') + segRow('view', '觀戰視角', '開局時的視角，之後可切換', [['public', '觀眾'], ['god', '上帝']]) : '') +
        tgl('tts', '語音主持', '用瀏覽器語音朗讀主持人台詞') + tgl('voices', '角色朗讀', '用瀏覽器語音朗讀 AI 發言')) +
      '<div class="ww-h2"><b>附加規則</b><small>HOUSE RULES</small></div>' +
      frame('ww-rows', tgl('rules.sheriff', '警長競選', '第一天競選警長，警長 1.5 票並決定發言方向') + tgl('rules.lastWords', '遺言', '首夜死者與白天出局者可以留遺言') +
        tgl('rules.revealOnDeath', '淘汰後公開身份', '出局時翻開身份牌') + tgl('rules.allowAbstain', '允許棄票', '投票時可以選擇不投')) +
      '<div class="ww-h2"><b>進階規則</b><small>ADVANCED</small></div>' +
      frame('ww-rows', segRow('rules.witchSelfSave', '女巫自救', '', [['first', '僅首夜'], ['never', '不可'], ['always', '可以']]) +
        segRow('rules.guardWitchClash', '同守同救', '同一人被守又被救', [['die', '出局'], ['live', '存活']]) +
        segRow('rules.winMode', '勝利條件', '屠邊：神或民全滅；屠城：好人全滅', [['side', '屠邊'], ['all', '屠城']])) +
      frame('ww-summary', '<b>' + n + ' 人 · ' + (C.mode === 'play' ? '單人＋AI' : '純 AI 觀戰') + ' · ' + D.zh + '難度</b><span>' + b.zh + '／' + HOSTS[C.host].zh + '主持／已啟用 ' + enabled + ' 項附加規則' + (DATA.mock ? '／模板發言（未設定 AI 模型）' : '／AI 即時發言') + '</span>') +
      '</div><div class="ww-dock"><button class="ww-btn block" data-a="start">' + ic(C.mode === 'play' ? 'moon' : 'play') + (C.mode === 'play' ? '入座・開始長夜' : (C.quick ? '開始快速模擬' : '開始觀戰')) + '</button></div>';
    var st = S.createLive && view.querySelector('.ww-scroll') ? view.querySelector('.ww-scroll').scrollTop : 0;
    show(h);
    S.createLive = true;
    if (st) { var sc = view.querySelector('.ww-scroll'); sc.classList.remove('ww-in'); sc.scrollTop = st; }
  }
  // 陣容：使用者挑選的角色優先，其餘從角色庫隨機補，再不夠由客座補滿
  function buildCast(C, n) {
    var need = C.mode === 'play' ? n - 1 : n;
    var byId = {}; DATA.chars.forEach(function (c) { byId[c.id] = c; });
    var pick = (C.cast || []).filter(function (id) { return byId[id]; }).slice(0, need).map(function (id) { return byId[id]; });
    if (!C.castFixed) {
      var rest = DATA.chars.filter(function (c) { return pick.indexOf(c) < 0; });
      var seed = E.rng(E.hash('cast' + (C.castSalt || 0)));
      rest = E.shuffle(rest, seed);
      while (pick.length < need && rest.length) pick.push(rest.shift());
    }
    var out = pick.slice();
    var gi = 0;
    while (out.length < need) out.push(guest(gi++));
    if (C.mode === 'play') out.unshift({ id: 'me', name: DATA.me, me: true });
    return out;
  }

  // ======================================================================
  //  身份圖鑑、新手學院、歷史對局
  // ======================================================================
  function rulesList(rules) {
    rules = rules || SET.rules;
    var ws = { first: '只有第一晚可以自救', never: '不能自救', always: '任何一晚都可以自救' }[rules.witchSelfSave];
    return '<ul>' +
      '<li><b>女巫</b>解藥、毒藥各一瓶；同一晚只能用一瓶；' + ws + '；解藥用掉後看不到刀口。</li>' +
      '<li><b>守衛</b>每晚守一人，可以自守、可以空守，不能連續兩晚守同一人；守不住毒藥。</li>' +
      '<li><b>同守同救</b>同一晚被守又被救的人' + (rules.guardWitchClash === 'die' ? '仍然出局' : '存活') + '。</li>' +
      '<li><b>獵人／狼王</b>出局時可以開槍帶走一人；被女巫毒死不能開槍。</li>' +
      '<li><b>白痴</b>被放逐時翻牌留場、失去投票權；若是警長，警徽流失。被狼人襲擊或毒死仍會出局。</li>' +
      '<li><b>警長</b>第一天天亮、公布死訊之前競選，昨夜的死者也能上警；退水的人不能投票；平票 PK 一次，再平票警徽流失；警長 1.5 票、決定發言方向並最後發言；出局時可以移交或撕掉警徽。</li>' +
      '<li><b>遺言</b>第一晚死亡的人與白天出局（放逐、被槍帶走）的人有遺言。</li>' +
      '<li><b>放逐</b>平票時 PK 發言，由其他人重投（PK 台上的人不投）；再平票就沒有人出局。</li>' +
      '<li><b>勝負</b>' + (rules.winMode === 'all' ? '屠城：好人全部出局時狼人獲勝' : '屠邊：平民全部出局或神職全部出局時狼人獲勝') + '；狼人全部出局時好人獲勝；雙方同時達成為平局；最多 20 輪。</li>' +
      '</ul>';
  }
  function renderRoles() {
    var h = '<div class="ww-scroll ww-in">' + topbar('身份圖鑑', 'ROLE ARCHIVE', '返回大廳') +
      '<p class="ww-note ww-pad" style="margin:0 0 16px;text-align:center">V1.0 收錄八張經典身份。點一下卡牌查看技能、限制與攻略。</p>' +
      '<div class="ww-archive">' + E.ROLE_ORDER.map(function (r) { return '<button data-a="role" data-v="' + r + '" aria-label="' + R[r].zh + '">' + tarot(r, 104) + '<span class="lim">' + esc(R[r].limit) + '</span></button>'; }).join('') + '</div>' +
      '<div class="ww-h2"><b>規則說明</b><small>HOUSE RULES</small><span>目前的房間設定</span></div>' + frame('ww-ruleset', rulesList()) +
      '<div class="ww-h2"><b>擴充身份</b><small>EXPANSIONS</small></div><div class="ww-soon">' + ['騎士', '守墓人', '狼美人', '白狼王', '石像鬼', '丘比特', '原創擴充包'].map(function (t) { return '<span class="ww-chip">' + ic('lock') + t + '<i>籌備中</i></span>'; }).join('') + '</div>' +
      '</div>';
    show(h);
  }
  function roleSheet(r) {
    var x = R[r];
    openSheet('<div class="ww-roledetail">' + tarot(r, 168) + '<div class="lore">' + esc(x.lore) + '</div><dl>' +
      '<dt>技能</dt><dd>' + esc(x.skill) + '</dd><dt>使用限制</dt><dd>' + esc(x.limit) + '</dd><dt>陣營</dt><dd>' + E.FACTIONS[x.faction].zh + (x.kind === 'god' ? '・神職' : x.kind === 'villager' ? '・平民' : '') + '</dd><dt>小提示</dt><dd>' + esc(x.tip) + '</dd></dl></div>', x.zh, x.en);
  }
  function renderAcademy() {
    var steps = [
      ['入座與身份', '每位玩家抽一張身份牌，只有自己看得到。<em>好人陣營</em>要找出所有狼人；<em>狼人陣營</em>要在白天隱藏身份。'],
      ['夜晚', '天黑後依序喚醒：守衛守人、狼人在私密頻道商量並襲擊一人、女巫決定用藥、預言家查驗一人。沒被喚醒的人什麼都看不到。'],
      ['警長競選', '第一天天亮後、公布死訊前，想當警長的人上警發言，警下的人投票。警長有 1.5 票，並在最後發言時「歸票」。'],
      ['白天發言', '依序發言，說出你的判斷。預言家通常會報出「金水」（查到好人）或「查殺」（查到狼人）。狼人可能「悍跳」假冒預言家。'],
      ['投票放逐', '每人投一票（警長 1.5 票），最高票出局。平票的人 PK 發言後重投；再平票就沒人出局。'],
      ['推理技巧', '注意<em>身份聲稱</em>是否矛盾、<em>票型</em>是否跟狼人走在一起、誰在保被查殺的人。語氣和沉默只能當參考。打開<em>偵探工作台</em>可以標記身份、查逐字稿與投票矩陣。'],
      ['勝負', '狼人全部出局，好人獲勝；預設「屠邊」：平民全滅或神職全滅，狼人獲勝。']
    ];
    var h = '<div class="ww-scroll ww-in">' + topbar('新手學院', 'ACADEMY', '返回大廳') +
      '<div class="ww-steps">' + steps.map(function (s, i) { return frame('ww-step', '<span class="no">' + (i + 1) + '</span><b>' + s[0] + '</b><p>' + s[1] + '</p>'); }).join('') + '</div>' +
      '<div class="ww-h2"><b>常用術語</b><small>GLOSSARY</small></div>' +
      frame('ww-ruleset', '<ul><li><b>金水</b>預言家查驗為好人的玩家。</li><li><b>查殺</b>預言家查驗為狼人的玩家。</li><li><b>悍跳</b>狼人假冒預言家。</li><li><b>對跳</b>兩人聲稱同一個身份。</li><li><b>退水</b>上警後放棄競選。</li><li><b>歸票</b>警長建議大家集中投給某人。</li><li><b>警徽流</b>預言家預告接下來要查驗的人，方便死後由警徽傳遞資訊。</li><li><b>倒鉤</b>狼人投票給自己的隊友，換取好人的信任。</li><li><b>銀水</b>被女巫救過的人。</li></ul>') +
      '<div class="ww-pad" style="margin-top:18px"><button class="ww-btn block" data-a="practice">' + ic('moon') + '來一局 6 人入門局</button></div></div>';
    show(h);
  }
  function renderHistory() {
    var hist = ls(K.history) || [], c = career();
    var h = '<div class="ww-scroll ww-in">' + topbar('歷史對局', 'REPLAYS', '返回大廳') +
      frame('ww-stats', '<div><b>' + c.games + '</b><span>參與</span></div><div><b>' + c.watched + '</b><span>觀戰</span></div><div><b>' + c.good.w + '/' + c.good.g + '</b><span>好人勝場</span></div><div><b>' + c.wolf.w + '/' + c.wolf.g + '</b><span>狼人勝場</span></div>', ' style="margin-top:0"') +
      '<div class="ww-h2"><b>最近的長夜</b><small>LAST ' + hist.length + '</small></div>' +
      (hist.length ? '<div class="ww-hist">' + hist.map(function (r, i) {
        var w = r.winner;
        var res = r.mode === 'watch' ? '<i>觀戰</i>' : r.won ? '<i class="win">勝利</i>' : w === 'draw' ? '<i>平局</i>' : '<i class="lose">落敗</i>';
        return bframe('ww-hitem', '<span class="em ' + w + '">' + (w === 'wolf' ? sig('wolf') : w === 'good' ? ic('sun') : ic('hourglass')) + '</span><span><b>' + (w === 'good' ? '好人勝利' : w === 'wolf' ? '狼人勝利' : '平局') + ' · ' + esc(E.board(r.boardId).zh) + '</b><span>' + fmtDate(r.at) + ' · ' + r.days + ' 天 · ' + (r.humanRole ? '你是' + R[r.humanRole].zh : 'AI 觀戰') + '</span></span><span class="r">' + res + (r.quick ? '快速模擬' : fmtDur(r.dur)) + '</span>', ' data-a="openrec" data-v="' + i + '"');
      }).join('') + '</div>' : '<div class="ww-empty">' + ic('hourglass') + '還沒有完成的對局。<br>完成一局之後，這裡會保存完整的復盤。</div>') + '</div>';
    show(h);
  }

  // ======================================================================
  //  開始對局
  // ======================================================================
  function newRun(C, opts) {
    opts = opts || {};
    var b = E.board(C.boardId), n = b.n;
    var cast = buildCast(C, n);
    var seed = opts.seed || ((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
    if (S.testRole && C.mode === 'play' && C.seat) { for (var tries = 0; tries < 4000; tries++, seed = (seed + 1) >>> 0) { if (E.create({ seed: seed, boardId: C.boardId }).state.players[C.seat - 1].role === S.testRole) break; } }
    var seats = cast.slice();
    // 自己的座位：指定或隨機；其餘依序
    var meIdx = seats.findIndex(function (c) { return c.me; });
    if (meIdx >= 0) {
      var me = seats.splice(meIdx, 1)[0];
      var others = E.shuffle(seats, E.rng(seed ^ 0x9e37));
      var at = C.seat ? C.seat - 1 : Math.floor(E.rng(seed ^ 0x51)() * n);
      others.splice(at, 0, me);
      seats = others;
    } else seats = E.shuffle(seats, E.rng(seed ^ 0x9e37));
    var engineCfg = {
      seed: seed, boardId: C.boardId, rules: Object.assign({}, C.rules),
      players: seats.map(function (c) { return { name: c.me ? DATA.me : c.name, avatar: c.avatar || '', charId: c.me ? null : c.id, guest: !!c.guest, human: !!c.me }; })
    };
    var castSnap = seats.map(function (c) { return c.me ? { me: true, name: DATA.me } : { id: c.id, name: c.name, avatar: c.avatar || '', guest: !!c.guest, data: { persona: (c.data && (c.data.persona || (typeof c.data.personality === 'string' ? c.data.personality : ''))) || '', occupation: (c.data && c.data.occupation) || '', speech: (c.data && c.data.speech) || {} } }; });
    return {
      engineCfg: engineCfg, cast: castSnap, mode: C.mode, diff: C.diff, len: C.len, host: C.host, anim: C.anim, tts: C.tts, voices: C.voices,
      quick: C.mode === 'watch' && !!C.quick, view: C.mode === 'watch' ? (C.view || 'public') : 'me'
    };
  }
  function makeRun(cfg, log, ui) {
    var game = log ? E.restore(cfg.engineCfg, log) : E.create(cfg.engineCfg);
    if (!log) game.start();
    var run = {
      cfg: cfg, game: game, mode: cfg.mode, dead: false, paused: false, speed: (ui && ui.speed) || 1, quick: cfg.quick,
      viewMode: (ui && ui.viewMode) || cfg.view, viewSeat: (ui && ui.viewSeat) || null, godAfterDeath: !!(ui && ui.godAfterDeath),
      humanId: null, profs: {}, marks: (ui && ui.marks) || {}, cred: (ui && ui.cred) || {}, notes: (ui && ui.notes) || '',
      startedAt: (ui && ui.startedAt) || Date.now(), llm: { use: !DATA.mock && !cfg.quick && W.live, calls: (ui && ui.llmCalls) || 0, budget: 90 },
      ui: { speaking: null, thinking: null, sel: null, picked: null, cand: [], pk: [], votes: null, wolfMsgs: [], feed: [], target: null, awake: [] }
    };
    game.state.players.forEach(function (p, i) {
      if (p.human && cfg.mode === 'play') { run.humanId = p.id; return; }
      run.profs[p.id] = AI.profile(cfg.cast[i] || { id: p.id, name: p.name }, cfg.diff, String(cfg.engineCfg.seed));
    });
    return run;
  }
  function startFromCreate() {
    var C = S.create;
    SET.boardId = C.boardId; SET.mode = C.mode; SET.diff = C.diff; SET.len = C.len; SET.host = C.host; SET.anim = C.anim; SET.seat = C.seat;
    SET.rules = Object.assign({}, C.rules); SET.tts = C.tts; SET.voices = C.voices; SET.cast = (C.cast || []).slice(); SET.quick = C.quick; SET.view = C.view;
    saveSet();
    launch(newRun(C));
  }
  function quickStart(boardId) {
    loadData().then(function () {
      var nC = DATA.chars.length;
      var bid = boardId || (nC >= 9 ? rand(['b9', 'b12', 'b12g']) : 'b9');
      var C = { boardId: bid, mode: 'play', diff: SET.diff, len: SET.len, host: SET.host, anim: SET.anim === 'skip' ? 'skip' : 'fast', seat: 0, rules: Object.assign({}, SET.rules), tts: SET.tts, voices: SET.voices, cast: [], castSalt: Math.random() };
      if (boardId === 'b6') C.diff = 'easy';
      launch(newRun(C));
    });
  }
  function launch(cfg, log, ui) {
    stopRun();
    var run = S.run = makeRun(cfg, log, ui);
    S.screen = 'game';
    if (run.quick) { quickSim(run); return; }
    renderGame(run);
    if (!log) persist(run);
    var go2 = log ? Promise.resolve() : opening(run);
    go2.then(function () {
      if (run.dead) return;
      if (!log) return present(run, run.game.state.events.slice());
      refreshAll(run); showFeed(run);
      hostSay(run, '長夜繼續。第' + zhNum(Math.max(1, run.game.state.day)) + (run.game.state.phase === 'night' ? '夜' : '天') + '，回到圓桌。', { small: 'RESUMED', silent: true });
    }).then(function () { if (!run.dead) return loop(run); }).catch(function (e) { console.error(e); toast('對局發生錯誤：' + (e && e.message || e)); });
  }
  function stopRun() {
    var run = S.run;
    if (!run) return;
    run.dead = true;
    if (run.tok) run.tok.cancelled = true;
    if (run.input) { try { run.input(null); } catch (e) { /* 略過 */ } }
    stopSay();
    clearInterval(run.cdT);
    S.run = null;
  }
  function persist(run) {
    if (run.quick || run.game.over) return;
    ls(K.live, { v: 1, cfg: run.cfg, log: run.game.exportLog(), mode: run.mode, day: run.game.state.day,
      ui: { marks: run.marks, cred: run.cred, notes: run.notes, viewMode: run.viewMode, viewSeat: run.viewSeat, speed: run.speed, startedAt: run.startedAt, llmCalls: run.llm.calls, godAfterDeath: run.godAfterDeath } });
  }

  // ---------- 快速模擬 ----------
  function quickSim(run) {
    show('<div class="ww-burst"><div class="card"><b>快速模擬中</b><small>SIMULATING</small></div></div>');
    setTimeout(function () {
      var g = run.game, guard = 0;
      while (g.pending && guard++ < 5000) {
        var req = g.pending, res = collectSync(run, req);
        g.submit(res.resp, { notes: res.notes });
      }
      finish(run);
    }, 60);
  }
  function collectSync(run, req) {
    var g = run.game, resp = {}, notes = {};
    if (req.type === 'wolf') req.actors.forEach(function (a) { var c = AI.wolfChat(g.viewFor(a), run.profs[a]); if (c.text) g.chat(a, c.text); });
    req.actors.forEach(function (a) {
      var v = g.viewFor(a), pf = run.profs[a];
      if (req.type === 'speech') {
        var plan = AI.planSpeech(v, req, pf), text = AI.templateSpeech(plan, v, pf, run.cfg.len);
        resp[a] = { text: text, claim: plan.claim, stance: AI.finalizeStance(plan.stance, text, v), src: 'template' };
      } else { var d = AI.decide(v, req, pf); resp[a] = d.action; if (d.note) notes[a] = d.note; }
    });
    return { resp: resp, notes: notes };
  }

  // ======================================================================
  //  圓桌畫面
  // ======================================================================
  function dispView(run) {
    var g = run.game;
    if (run.mode === 'play') {
      var me = g.player(run.humanId);
      if ((g.over) || (run.godAfterDeath && me && !me.alive)) return g.godView();
      return g.viewFor(run.humanId);
    }
    if (run.viewMode === 'god' || g.over) return g.godView();
    if (run.viewMode === 'seat' && run.viewSeat) return g.viewFor(run.viewSeat);
    return g.publicView();
  }
  function canSee(run, e) {
    if (e.vis === 'public') return true;
    if (run.mode === 'play') {
      var me = run.game.player(run.humanId);
      if (run.godAfterDeath && me && !me.alive) return true;
      return e.vis === 'p:' + run.humanId || (e.vis === 'wolves' && me && me.faction === 'wolf');
    }
    if (run.viewMode === 'god') return true;
    if (run.viewMode === 'seat' && run.viewSeat) { var p = run.game.player(run.viewSeat); return e.vis === 'p:' + run.viewSeat || (e.vis === 'wolves' && p.faction === 'wolf'); }
    return false;
  }
  function renderGame(run) {
    var g = run.game, n = g.state.players.length;
    var specBar = run.mode === 'watch' ? '<div class="ww-spec" id="wwspec"></div>' : '';
    view.innerHTML = '<div class="ww-game">' +
      '<header class="ww-top"><button class="ww-ic" data-a="leave" aria-label="返回大廳">' + ic('back') + '</button>' +
      '<div class="ww-ttl ww-phase"><small id="wwph1">NIGHT 01</small><b id="wwph2">第一夜</b></div>' +
      '<button class="ww-ic" data-a="bench" aria-label="偵探工作台">' + ic('book') + '</button>' +
      '<button class="ww-ic" data-a="menu" aria-label="選單">' + ic('dots') + '</button></header>' +
      '<div class="ww-tablewrap" id="wwtw"><div class="ww-table"><div class="plane"></div></div>' +
      '<div class="ww-center" id="wwcenter"><svg class="clock" id="wwclock" viewBox="0 0 62 62"><circle class="bgc" cx="31" cy="31" r="29"/><circle class="fg" cx="31" cy="31" r="29" stroke-dasharray="182.2" stroke-dashoffset="182.2"/></svg>' +
      '<div class="ww-candle"><i class="halo"></i><i class="flame"></i><i class="wax"></i></div><div class="day" id="wwday">NIGHT 01</div><div class="sub" id="wwsub"></div><div id="wwme"></div></div>' +
      '<svg class="ww-arrows" id="wwarrows"></svg><div class="ww-seats" id="wwseats"></div></div>' +
      '<section class="ww-stage" id="wwstage"><div class="ww-host-line" id="wwhost"><span class="hi">' + ic(HOSTS[run.cfg.host].icon) + '</span><p></p></div><div id="wwslot" style="display:flex;flex-direction:column;gap:10px;flex:1;min-height:0"></div>' + specBar + '</section></div>';
    layoutSeats(run);
    refreshAll(run);
  }
  function seatGeom(run) {
    root.classList.toggle('ww-short', root.offsetHeight < 760);
    var tw = document.getElementById('wwtw');
    var w = tw ? tw.offsetWidth : 390, h = tw ? tw.offsetHeight : 432;
    var n = run.game.state.players.length, short = root.classList.contains('ww-short');
    var sz = (n <= 6 ? 56 : n <= 9 ? 50 : 44) - (short ? 6 : 0);
    var rx = Math.min(w / 2 - (short ? 34 : 38), n <= 6 ? 132 : n <= 9 ? 148 : 156);
    var ry = Math.min(h / 2 - sz / 2 - (short ? 14 : 24), n <= 6 ? 150 : 168);
    var cx = w / 2, cy = h / 2 + (short ? -2 : 2);
    var out = [];
    for (var i = 0; i < n; i++) {
      var th = -Math.PI / 2 + (i + (n % 2 ? 0 : 0.5)) * 2 * Math.PI / n;
      out.push({ x: cx + rx * Math.cos(th), y: cy + ry * Math.sin(th), sz: sz });
    }
    return out;
  }
  function layoutSeats(run) {
    var box = document.getElementById('wwseats');
    if (!box) return;
    var geo = seatGeom(run);
    box.innerHTML = run.game.state.players.map(function (p, i) {
      var G = geo[i];
      return '<button class="ww-seat" id="seat-' + p.id + '" data-a="seat" data-v="' + p.id + '" style="--sz:' + G.sz + 'px;left:' + G.x.toFixed(1) + 'px;top:' + (G.y - (G.sz + 8) / 2).toFixed(1) + 'px">' +
        '<span class="ring">' + avatar(p, G.sz, p.id === run.humanId) + '<span class="no">' + p.seat + '</span><span class="x">' + ic('x') + '</span><span class="tag"></span><span class="wave"><i></i><i></i><i></i></span></span>' +
        '<span class="nm' + (p.id === run.humanId ? ' me' : '') + '">' + esc(p.id === run.humanId ? '你' : p.name) + '</span></button>';
    }).join('');
  }
  function seatCenter(run, id) {
    var geo = seatGeom(run), i = run.game.state.players.findIndex(function (p) { return p.id === id; });
    return geo[i];
  }
  var MARK_ZH = { good: '好', wolf: '狼', god: '神', third: '三' };
  function refreshSeats(run) {
    var v = dispView(run), U = run.ui;
    v.players.forEach(function (p) {
      var el = document.getElementById('seat-' + p.id);
      if (!el) return;
      var cls = 'ww-seat';
      if (!p.alive) cls += ' dead';
      if (U.speaking === p.id) cls += ' speaking';
      if (U.thinking === p.id) cls += ' thinking';
      if (U.sel && U.sel.indexOf(p.id) >= 0) cls += ' sel';
      if (U.picked === p.id) cls += ' picked' + (U.pickTone === 'wolf' ? ' wolfpick' : '');
      if (U.target === p.id) cls += ' target';
      if (U.sel && U.sel.indexOf(p.id) < 0 && U.dimOthers) cls += ' dim';
      if (U.awake && U.awake.indexOf(p.id) >= 0) cls += ' awake';
      if (U.dying === p.id) cls += ' dying';
      el.className = cls;
      var tags = '';
      if (p.sheriff) tags += '<i class="badge" title="警長">' + ic('badge') + '</i>';
      if (p.role && p.id !== (v.me && v.me.id)) tags += '<i class="r-' + (R[p.role].faction === 'wolf' ? 'wolf' : 'good') + '" title="' + R[p.role].zh + '">' + sig(p.role) + '</i>';
      else if (p.role && v.me && p.id === v.me.id && run.mode === 'watch') tags += '<i class="r-' + (R[p.role].faction === 'wolf' ? 'wolf' : 'good') + '">' + sig(p.role) + '</i>';
      if (run.mode === 'play' && run.marks[p.id] && run.marks[p.id] !== 'unknown' && p.id !== run.humanId && !p.role) tags += '<i class="mk ' + run.marks[p.id] + '">' + MARK_ZH[run.marks[p.id]] + '</i>';
      var tg = el.querySelector('.tag'); if (tg.innerHTML !== tags) tg.innerHTML = tags;
      var old = el.querySelector('.cand'); if (old) old.remove();
      var vo = el.querySelector('.votes'); if (vo && !(U.votes && U.votes[p.id])) vo.remove();
      if (U.pk.indexOf(p.id) >= 0) el.insertAdjacentHTML('beforeend', '<span class="cand pk">PK</span>');
      else if (U.cand.indexOf(p.id) >= 0) el.insertAdjacentHTML('beforeend', '<span class="cand">警上</span>');
      if (U.votes && U.votes[p.id] && !el.querySelector('.votes')) el.insertAdjacentHTML('beforeend', '<span class="votes">' + (Math.round(U.votes[p.id] * 10) / 10) + '</span>');
      el.setAttribute('aria-label', p.seat + ' 號 ' + (p.id === run.humanId ? '你' : p.name) + '，' + (p.alive ? '存活' : '已出局') + (p.sheriff ? '，警長' : '') + (p.role ? '，' + R[p.role].zh : ''));
    });
  }
  function phaseTitle(run) {
    var g = run.game.state, d = g.day, ph = g.phase;
    var a = '', b = '';
    if (g.over) { a = 'MATCH COMPLETE'; b = '對局結束'; }
    else if (ph === 'night') { a = 'NIGHT ' + pad2(d); b = '第' + zhNum(d) + '夜'; }
    else if (ph === 'sheriff') { a = 'DAY ' + pad2(d) + ' · SHERIFF'; b = '警長競選'; }
    else if (ph === 'vote' || ph === 'pk') { a = 'DAY ' + pad2(d) + ' · VOTING'; b = ph === 'pk' ? '平票 PK' : '放逐投票'; }
    else if (ph === 'exile') { a = 'DAY ' + pad2(d) + ' · EXILE'; b = '放逐結算'; }
    else if (ph === 'setup') { a = 'PROLOGUE'; b = '入座'; }
    else { a = 'DAY ' + pad2(d); b = '第' + zhNum(d) + '天 · 發言'; }
    var e1 = document.getElementById('wwph1'), e2 = document.getElementById('wwph2'), e3 = document.getElementById('wwday');
    if (e1) e1.textContent = a; if (e2) e2.textContent = b;
    if (e3) e3.textContent = ph === 'night' ? 'NIGHT ' + pad2(d) : g.over ? 'FIN' : 'DAY ' + pad2(Math.max(1, d));
  }
  function refreshMe(run) {
    var el = document.getElementById('wwme');
    if (!el) return;
    if (run.mode !== 'play') {
      var lab = run.viewMode === 'god' ? '上帝視角' : run.viewMode === 'seat' && run.viewSeat ? run.game.player(run.viewSeat).seat + ' 號視角' : '觀眾視角';
      el.innerHTML = '<div class="sub" style="margin-top:4px;color:var(--gold-lo)">' + lab + '</div>';
      return;
    }
    var me = run.game.player(run.humanId), r = R[me.role];
    el.innerHTML = '<button class="ww-mychip" data-a="myrole" style="position:relative;left:auto;bottom:auto;margin:8px auto 0;pointer-events:auto" aria-label="查看我的身份：' + r.zh + '"><span class="s' + (r.faction === 'wolf' ? ' wolf' : '') + '">' + sig(me.role) + '</span><span style="text-align:left"><b>' + r.zh + '</b><span>' + (me.alive ? 'YOUR ROLE' : 'ELIMINATED') + '</span></span></button>';
  }
  function refreshAll(run) { phaseTitle(run); refreshSeats(run); refreshMe(run); refreshSpec(run); var g = run.game.state; setScene(g.phase === 'night' ? 'night' : g.phase === 'setup' ? 'night' : 'day'); }
  function hostSay(run, text, opt) {
    var p = $('#wwhost p');
    if (p) { p.outerHTML = '<p>' + (opt && opt.small ? '<small>' + esc(opt.small) + '</small>' : '') + esc(text) + '</p>'; }
    if (run.cfg.tts && !run.quick && text && !(opt && opt.silent)) return say(text, HOSTS[run.cfg.host].voice);
    return Promise.resolve();
  }
  function slot(html) { var s = document.getElementById('wwslot'); if (s) s.innerHTML = html; return s; }
  function feedPush(run, text, cls) {
    run.ui.feed.push({ t: text, c: cls || '' });
    if (run.ui.feed.length > 30) run.ui.feed.shift();
  }
  function feedHTML(run, k) {
    var f = run.ui.feed.slice(-(k || 5));
    return '<div class="ww-feed">' + f.map(function (x) { return '<p class="' + x.c + '">' + x.t + '</p>'; }).join('') + '</div>';
  }
  function showFeed(run) {
    if (run.ui.mode === 'input') return;
    var g = run.game.state;
    if (g.phase === 'night' && run.mode === 'play' && !(run.godAfterDeath && !run.game.player(run.humanId).alive)) {
      slot('<div class="ww-night-veil">' + ic('eyeClosed') + '<b>天黑請閉眼</b><span>' + (run.game.player(run.humanId).alive ? '輪到你的身份時，這裡會亮起來' : '你已出局，靜靜看著長夜') + '</span></div>' + (run.ui.wolfMsgs.length && isWolfViewer(run) ? wolfPanel(run, false) : ''));
    } else slot(feedHTML(run));
  }
  function isWolfViewer(run) {
    if (run.mode === 'play') { var me = run.game.player(run.humanId); return me.faction === 'wolf' || (run.godAfterDeath && !me.alive); }
    if (run.viewMode === 'god') return true;
    return run.viewMode === 'seat' && run.viewSeat && run.game.player(run.viewSeat).faction === 'wolf';
  }
  function refreshSpec(run) {
    var el = document.getElementById('wwspec');
    if (!el) return;
    var vm = run.viewMode;
    el.innerHTML = '<div class="ww-seg" role="radiogroup" aria-label="觀戰視角">' + [['public', '觀眾'], ['god', '上帝'], ['seat', run.viewSeat ? run.game.player(run.viewSeat).seat + ' 號' : '角色']].map(function (o) { return '<button class="' + (vm === o[0] ? 'on' : '') + '" data-a="vmode" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>' +
      '<div class="ww-seg" style="flex:none;width:118px" role="radiogroup" aria-label="速度">' + [1, 2, 4].map(function (s) { return '<button class="' + (run.speed === s ? 'on' : '') + '" data-a="speed" data-v="' + s + '">' + s + '×</button>'; }).join('') + '</div>' +
      '<button class="ww-ic" data-a="pause" aria-label="' + (run.paused ? '繼續' : '暫停') + '">' + ic(run.paused ? 'play' : 'pause') + '</button>';
  }

  // ---------- 節奏 ----------
  var PACE = 1;   // 只有自動化測試會調整
  function wait(run, ms) {
    if (!run || run.quick || run.dead) return Promise.resolve();
    if (REDUCE) ms = ms * 0.8;
    ms *= PACE;
    return new Promise(function (res) {
      var left = ms / (run.mode === 'watch' ? run.speed : 1), last = performance.now();
      run.skipWait = false;
      (function tick() {
        if (run.dead) return res();
        if (run.skipWait) { run.skipWait = false; return res(); }
        var now = performance.now();
        if (!run.paused) left -= now - last;
        last = now;
        if (left <= 0) return res();
        setTimeout(tick, Math.min(80, left));
      })();
    });
  }
  function gate(run) {
    if (!run.paused) return Promise.resolve();
    return new Promise(function (res) { (function t() { if (!run.paused || run.dead) res(); else setTimeout(t, 120); })(); });
  }

  // ======================================================================
  //  主迴圈：收集回覆 → 引擎驗證 → 播放事件
  // ======================================================================
  function loop(run) {
    var g = run.game;
    function step() {
      if (run.dead) return Promise.resolve();
      if (!g.pending) return finish(run);
      var req = g.pending;
      return gate(run).then(function () { return collect(run, req); }).then(function (res) {
        if (run.dead || !res) return;
        var evs = g.submit(res.resp, { notes: res.notes });
        persist(run);
        return present(run, evs);
      }).then(step);
    }
    return step();
  }
  function isHuman(run, id) { return run.mode === 'play' && id === run.humanId; }

  function collect(run, req) {
    var g = run.game, U = run.ui;
    phaseTitle(run);
    if (req.type === 'speech') return collectSpeech(run, req);
    if (req.type === 'wolf') return collectWolf(run, req);
    var resp = {}, notes = {}, human = req.actors.filter(function (a) { return isHuman(run, a); })[0];
    req.actors.forEach(function (a) {
      if (isHuman(run, a)) return;
      var d = AI.decide(g.viewFor(a), req, run.profs[a]);
      resp[a] = d.action; if (d.note) notes[a] = d.note;
    });
    var night = req.phase === 'night';
    if (req.type === 'vote' || req.type === 'sheriff_vote') hostSay(run, req.type === 'vote' ? H('vote') : H('sheriff_vote'), human ? { silent: true } : null);
    if (req.type === 'sheriff_withdraw') hostSay(run, '警上發言結束。要退水的候選人請示意。', { silent: true });
    var p = human ? humanAction(run, req) : wait(run, night ? 700 + Math.random() * 700 : (req.actors.length > 1 ? 900 : 1100));
    return p.then(function (h) {
      if (run.dead) return null;
      if (human) resp[human] = h;
      return { resp: resp, notes: notes };
    });
  }

  // ---------- AI 與真人的發言 ----------
  function collectSpeech(run, req) {
    var g = run.game, a = req.actors[0], v = g.viewFor(a);
    var who = g.player(a);
    if (isHuman(run, a)) {
      return compose(run, req).then(function (text) {
        if (run.dead) return null;
        text = String(text || '').trim();
        var parsed = AI.parseHuman(text, v);
        return { resp: (function () { var o = {}; o[a] = { text: text, claim: parsed.claim, stance: parsed.stance, src: 'human' }; return o; })() };
      });
    }
    run.ui.thinking = a; refreshSeats(run);
    var label = req.ctx === 'last' ? '遺言' : req.ctx === 'pk' || req.ctx === 'sheriff_pk' ? 'PK 發言' : req.ctx === 'sheriff' ? '警上發言' : '發言';
    if (req.ctx === 'last') hostSay(run, H('last', { x: who.seat + ' 號' }));
    else hostSay(run, H('speak', { x: who.seat + ' 號' }), { silent: true });
    slot(subCard(run, who, '', label, true));
    var useLLM = run.llm.use && run.llm.calls < run.llm.budget;
    var tok = run.tok = { cancelled: false };
    var t0 = performance.now();
    return AI.speak(v, req, run.profs[a], { llm: llmCall, useLLM: useLLM, len: run.cfg.len, timeout: 8000, token: tok }).then(function (out) {
      if (useLLM) run.llm.calls++;
      run.ui.thinking = null;
      if (run.dead || !out) return null;
      var minThink = useLLM ? 0 : 500 + Math.random() * 500;
      var left = minThink - (performance.now() - t0);
      return wait(run, Math.max(0, left)).then(function () {
        var o = {}; o[a] = { text: out.text, claim: out.claim, stance: out.stance, src: out.src };
        var n = {}; n[a] = { text: '發言意圖：' + describePlan(out.plan), plan: out.plan, src: out.src, why: out.why || null };
        return { resp: o, notes: n };
      });
    });
  }
  function describePlan(p) {
    if (!p) return '';
    var parts = [];
    if (p.claim) parts.push((p.bluff ? '假' : '') + '報' + R[p.claim].zh);
    if (p.suspect && p.suspect.length) parts.push('懷疑 ' + p.suspect.join('、') + ' 號');
    if (p.trust && p.trust.length) parts.push('相信 ' + p.trust.join('、') + ' 號');
    if (p.vote) parts.push('投 ' + p.vote + ' 號');
    return parts.join('；') || '保留判斷';
  }
  function subCard(run, p, text, label, thinking, src) {
    var nm = p.id === run.humanId ? '你' : p.name;
    return frame('ww-sub', '<div class="who">' + avatar(p, 30, p.id === run.humanId) + '<div><b>' + esc(nm) + '</b> <span>' + pad2(p.seat) + ' · ' + esc(label || '') + (src === 'llm' ? ' · <i class="llm">AI 即時</i>' : '') + '</span></div></div>' +
      (thinking ? '<div class="think" aria-label="思考中"><i></i><i></i><i></i></div>' : '<div class="txt" id="wwtxt">' + text + '</div>') +
      '<div class="bar"><i id="wwbar"></i></div>' + (thinking ? '' : '<button class="skip" data-a="skip">' + (run.mode === 'watch' ? '下一段' : '跳過') + ' ›</button>'));
  }
  function clock(frac) {
    var c = document.getElementById('wwclock');
    if (!c) return;
    if (frac == null) { c.classList.remove('on'); return; }
    c.classList.add('on');
    c.querySelector('.fg').setAttribute('stroke-dashoffset', String(182.2 * (1 - clamp(frac, 0, 1))));
  }
  function highlightClaims(text) {
    return esc(text).replace(/(我是(?:真)?(?:預言家|女巫|獵人|守衛|白痴|平民)|查殺|金水|悍跳|警徽流)/g, '<span class="claim">$1</span>');
  }
  function playSpeech(run, e) {
    var p = run.game.player(e.actor);
    var label = e.ctx === 'last' ? '遺言' : e.ctx === 'pk' || e.ctx === 'sheriff_pk' ? 'PK 發言' : e.ctx === 'sheriff' ? '警上發言' : '發言';
    run.ui.speaking = e.actor; refreshSeats(run);
    var text = e.pass ? '（過）' : e.text;
    slot(subCard(run, p, '', label, false, e.src) + feedHTML(run, 3));
    SFX.play('speak');
    var dur = clamp(1400 + text.length * 95, 2400, 11000);
    if (e.actor === run.humanId) dur = 1400;
    var start = performance.now(), el = document.getElementById('wwtxt'), bar = document.getElementById('wwbar');
    var typeMs = Math.min(dur * 0.7, text.length * 42) / (run.mode === 'watch' ? run.speed : 1);
    var tts = run.cfg.voices && e.actor !== run.humanId && !e.pass ? say(text, (run.profs[e.actor] && run.profs[e.actor].voice) || { rate: 1.05, pitch: 1 }) : null;
    var stop = false;
    (function anim() {
      if (stop || run.dead) return;
      var k = (performance.now() - start) / Math.max(1, typeMs);
      if (el) el.innerHTML = k >= 1 ? highlightClaims(text) : esc(text.slice(0, Math.floor(text.length * k)));
      if (k < 1) requestAnimationFrame(anim);
    })();
    var t0 = performance.now();
    var ticker = setInterval(function () {
      var f = (performance.now() - t0) / (dur / (run.mode === 'watch' ? run.speed : 1));
      if (bar) bar.style.width = clamp(f * 100, 0, 100) + '%';
      clock(f);
    }, 120);
    var waits = [wait(run, dur)];
    if (tts) waits.push(Promise.race([tts, new Promise(function (r) { setTimeout(r, 25000); })]));
    return Promise.all(waits).then(function () {
      stop = true; clearInterval(ticker); clock(null);
      if (el) el.innerHTML = highlightClaims(text);
      if (run.skipped) { stopSay(); run.skipped = false; }
      run.ui.speaking = null; refreshSeats(run);
      feedPush(run, '<b>' + p.seat + ' 號' + (e.ctx === 'last' ? '（遺言）' : '') + '</b>：' + esc(text.length > 46 ? text.slice(0, 44) + '…' : text));
      return wait(run, 350);
    });
  }

  // ---------- 狼人行動 ----------
  function wolfPanel(run, input) {
    var msgs = run.ui.wolfMsgs.slice(-6).map(function (m) { return '<p><b>' + m.seat + ' 號</b>' + esc(m.text) + '</p>'; }).join('') || '<p style="opacity:.6">頻道裡還沒有人說話。</p>';
    return '<div class="ww-wolfch' + (input ? ' tight' : '') + '"><div class="hd">' + sig('wolf').replace('<svg', '<svg style="width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.5"') + '狼人頻道 <small>WOLF CHANNEL · ' + (input && run.ui.mates ? '隊友 ' + run.ui.mates : '只有狼隊看得到') + '</small></div><div class="msgs" id="wwwmsgs">' + msgs + '</div>' +
      (input ? '<div class="in"><input id="wwwin" maxlength="80" placeholder="對隊友說一句話（例：刀 5 號，我明天悍跳）" aria-label="狼人頻道訊息"><button data-a="wolfsend" aria-label="送出">' + ic('send') + '</button></div>' : '') + '</div>';
  }
  function collectWolf(run, req) {
    var g = run.game, human = req.actors.filter(function (a) { return isHuman(run, a); })[0];
    var visible = isWolfViewer(run);
    var ais = req.actors.filter(function (a) { return !isHuman(run, a); });
    var chain = Promise.resolve();
    if (visible) { run.ui.awake = req.actors.slice(); refreshSeats(run); }
    ais.forEach(function (a) {
      chain = chain.then(function () {
        if (run.dead) return;
        var c = AI.wolfChat(g.viewFor(a), run.profs[a]);
        if (c.text && g.chat(a, c.text)) {
          run.ui.wolfMsgs.push({ seat: g.player(a).seat, text: c.text, day: g.state.day });
          if (visible) { if (!human) slot(wolfPanel(run, false)); else updateWolfMsgs(run); return wait(run, 1100); }
        }
      });
    });
    return chain.then(function () {
      if (run.dead) return null;
      if (human) return humanWolf(run, req);
      if (!visible) return wait(run, 1000);
    }).then(function (hv) {
      if (run.dead) return null;
      var resp = {}, notes = {};
      if (human) resp[human] = hv;
      ais.forEach(function (a) { var d = AI.decide(g.viewFor(a), req, run.profs[a]); resp[a] = d.action; if (d.note) notes[a] = d.note; });
      run.ui.awake = [];
      return { resp: resp, notes: notes };
    });
  }
  function updateWolfMsgs(run) {
    var el = document.getElementById('wwwmsgs');
    if (el) { el.innerHTML = run.ui.wolfMsgs.slice(-6).map(function (m) { return '<p><b>' + m.seat + ' 號</b>' + esc(m.text) + '</p>'; }).join(''); el.scrollTop = el.scrollHeight; }
  }

  // ---------- 真人操作 ----------
  function inputPromise(run) { return new Promise(function (res) { run.input = function (v) { run.input = null; run.ui.mode = null; res(v); }; }); }
  function actUI(run, o) {
    run.ui.mode = 'input';
    var btns = (o.buttons || []).map(function (b) { return '<button class="ww-btn ' + (b.cls || '') + '" data-a="choose" data-v="' + esc(b.v) + '"' + (b.dis ? ' disabled' : '') + (b.id ? ' id="' + b.id + '"' : '') + '>' + b.label + '</button>'; }).join('');
    var nb = (o.buttons || []).length;
    slot((o.top || '') + '<div class="ww-act' + (o.tight ? ' tight' : '') + '"><div class="prompt">' + (o.tight ? '' : '<small>' + esc(o.en || 'YOUR MOVE') + '</small>') + esc(o.prompt) + '</div>' + (o.hint ? '<div class="hint">' + o.hint + '</div>' : '') + '<div class="btns' + (nb >= 3 ? ' n3' : '') + '">' + btns + '</div></div>');
  }
  function pickSeat(run, o) {
    var U = run.ui;
    U.sel = o.options.slice(); U.picked = null; U.pickTone = o.tone || ''; U.dimOthers = true;
    refreshSeats(run);
    var p = inputPromise(run);
    U.onPick = function (id) {
      U.picked = id; refreshSeats(run); SFX.play('select');
      var b = document.getElementById('wwconfirm');
      if (b) { b.disabled = false; b.innerHTML = o.confirm + ' · ' + run.game.player(id).seat + ' 號'; }
      var pr = $('.ww-act .prompt'); if (pr && o.prompt) pr.innerHTML = (o.tight ? '' : '<small>' + esc(o.en || 'YOUR MOVE') + '</small>') + esc(o.prompt) + '　→ ' + run.game.player(id).seat + ' 號';
    };
    actUI(run, { prompt: o.prompt, en: o.en, tight: o.tight, hint: o.tight ? '' : (o.hint || '點選圓桌上的座位'), top: o.top, buttons: [{ label: o.confirm, v: '__ok', id: 'wwconfirm', cls: o.tone === 'wolf' ? 'wolf' : '', dis: true }].concat(o.none ? [{ label: o.none, v: '__none', cls: 'ghost' }] : []) });
    U.onChoose = function (v) { if (v === '__ok' && U.picked) run.input(U.picked); else if (v === '__none') run.input(null); };
    return p.then(function (v) { U.sel = null; U.picked = null; U.dimOthers = false; U.onPick = null; refreshSeats(run); return v; });
  }
  function choose(run, o) {
    var p = inputPromise(run);
    actUI(run, o);
    run.ui.onChoose = function (v) { run.input(v); };
    return p;
  }
  function humanAction(run, req) {
    var g = run.game, me = g.player(run.humanId), S2 = function (id) { return g.player(id).seat + ' 號'; };
    switch (req.type) {
      case 'guard':
        hostSay(run, H('wake_guard'));
        run.ui.awake = [me.id];
        return pickSeat(run, { prompt: '選擇今晚要守護的玩家', en: 'GUARD · NIGHT ' + pad2(g.state.day), options: req.options, confirm: '守護', none: '空守', hint: req.last ? '昨晚守過 ' + S2(req.last) + '，今晚不能連守' : '可以守護自己' });
      case 'witch': {
        hostSay(run, H('wake_witch'));
        var vic = req.victim;
        run.ui.target = vic; refreshSeats(run);
        var st = g.state.witch;
        var info = vic ? '今晚倒在血泊中的是 ' + S2(vic) + (vic === me.id ? '（你自己）' : '') : (st.antidote ? '今晚沒有人被襲擊' : '解藥已用，看不到今晚的刀口');
        var top = '<div class="ww-act"><div class="hint" style="margin:0">解藥 ' + (st.antidote ? '◆ 尚在' : '◇ 已用') + '　·　毒藥 ' + (st.poison ? '◆ 尚在' : '◇ 已用') + (vic === me.id && !req.canSave ? '　·　今晚不能自救' : '') + '</div></div>';
        return choose(run, { prompt: info, en: 'WITCH · NIGHT ' + pad2(g.state.day), top: top, buttons: [
          { label: vic ? '救 ' + g.player(vic).seat + ' 號' : '解藥', v: 'save', cls: 'good', dis: !req.canSave }, { label: '下毒', v: 'poison', cls: 'wolf', dis: !req.canPoison }, { label: '不用藥', v: 'none', cls: 'ghost' }] }).then(function (v) {
          run.ui.target = null; refreshSeats(run);
          if (v === 'save') return { save: true };
          if (v === 'poison') return pickSeat(run, { prompt: '選擇要毒的玩家', en: 'POISON', options: req.options, confirm: '下毒', none: '取消', tone: 'wolf' }).then(function (t) { return t ? { poison: t } : humanAction(run, req); });
          return {};
        });
      }
      case 'seer':
        hostSay(run, H('wake_seer'));
        return pickSeat(run, { prompt: '選擇今晚要查驗的玩家', en: 'SEER · NIGHT ' + pad2(g.state.day), options: req.options, confirm: '查驗' });
      case 'sheriff_run':
        return choose(run, { prompt: '要上警競選警長嗎？', en: 'SHERIFF ELECTION', hint: '警長有 1.5 票，並決定發言方向', buttons: [{ label: '上警', v: 'y' }, { label: '不上警', v: 'n', cls: 'ghost' }] }).then(function (v) { return v === 'y'; });
      case 'sheriff_withdraw':
        return choose(run, { prompt: '要退水（放棄競選）嗎？', en: 'WITHDRAW', hint: '退水後不能投票', buttons: [{ label: '留在警上', v: 'n' }, { label: '退水', v: 'y', cls: 'ghost' }] }).then(function (v) { return v === 'y'; });
      case 'sheriff_vote':
        return pickSeat(run, { prompt: '把警徽投給誰？', en: 'SHERIFF VOTE', options: req.options, confirm: '投票', none: req.allowNone ? '棄票' : null });
      case 'direction':
        return choose(run, { prompt: '你是警長，決定發言方向', en: 'DIRECTION', hint: '你會最後一個發言（歸票）', buttons: [{ label: '警左 · 座號遞增', v: 'cw' }, { label: '警右 · 座號遞減', v: 'ccw' }] });
      case 'badge':
        return pickSeat(run, { prompt: '你出局了，把警徽交給誰？', en: 'BADGE', options: req.options, confirm: '移交警徽', none: '撕掉警徽' });
      case 'shoot':
        return pickSeat(run, { prompt: (me.role === 'wolfking' ? '狼王' : '獵人') + '，要開槍帶走誰？', en: 'LAST SHOT', options: req.options, confirm: '開槍', none: '不開槍', tone: 'wolf' });
      case 'vote':
        return pickSeat(run, { prompt: req.pk ? 'PK 重投：放逐誰？' : '選擇你要放逐的玩家', en: 'DAY ' + pad2(g.state.day) + ' · VOTING', options: req.options.filter(function (id) { return id !== me.id; }), confirm: '投票', none: req.allowNone ? '棄票' : null, hint: '每位玩家只能投一票' + (me.sheriff ? '（你是警長，1.5 票）' : '') });
    }
    return Promise.resolve(null);
  }
  function humanWolf(run, req) {
    var g = run.game;
    hostSay(run, H('wake_wolf'));
    var mates = req.actors.filter(function (a) { return a !== run.humanId; }).map(function (a) { return g.player(a).seat; });
    run.ui.mates = mates.length ? mates.join('、') + ' 號' : '';
    return pickSeat(run, { prompt: '選擇今晚要襲擊的玩家', en: 'WEREWOLVES · NIGHT ' + pad2(g.state.day), options: req.options, confirm: '襲擊', tone: 'wolf', tight: true, top: wolfPanel(run, true) }).then(function (t) {
      if (t && !run.dead) { var txt = '我刀 ' + g.player(t).seat + ' 號。'; if (g.chat(run.humanId, txt)) run.ui.wolfMsgs.push({ seat: g.player(run.humanId).seat, text: txt, day: g.state.day }); }
      return t;
    });
  }
  // 發言輸入（含快速片語、點座位插入座號、語音輸入、倒數）
  function compose(run, req) {
    var g = run.game, me = g.player(run.humanId), U = run.ui;
    var label = req.ctx === 'last' ? '你的遺言' : req.ctx === 'pk' || req.ctx === 'sheriff_pk' ? '你的 PK 發言' : req.ctx === 'sheriff' ? '你的警上發言' : '輪到你發言';
    hostSay(run, req.ctx === 'last' ? H('last', { x: '你' }) : H('your_turn'));
    run.ui.speaking = me.id; refreshSeats(run);
    var chips = [];
    if (me.role === 'seer') {
      var cks = g.viewFor(me.id).know.checks || [];
      if (cks.length) chips.push(['報查驗', '我是預言家。' + cks.map(function (c) { return (c.night === g.state.day ? '昨晚' : '第' + zhNum(c.night) + '晚') + '驗了 ' + g.player(c.target).seat + ' 號，是' + (c.wolf ? '狼人（查殺）' : '好人（金水）'); }).join('；') + '。']);
    }
    if (me.role === 'witch') chips.push(['報女巫', '我是女巫。']);
    if (me.role === 'hunter') chips.push(['報獵人', '我是獵人，投我我會開槍。']);
    if (me.role === 'guard') chips.push(['報守衛', '我是守衛。']);
    chips.push(['我是好人', '我是好人。'], ['懷疑…', '我懷疑 '], ['相信…', '我相信 '], ['我投…', '今天我投 '], ['金水', '是金水'], ['查殺', '是查殺']);
    if (me.faction === 'wolf') chips.unshift(['悍跳預言家', '我是預言家，昨晚驗了 ']);
    var secs = run.cfg.len === 'short' ? 60 : 90;
    U.mode = 'input'; U.composing = true; U.sel = g.state.players.filter(function (p) { return p.id !== me.id; }).map(function (p) { return p.id; }); U.dimOthers = false;
    refreshSeats(run);
    slot(frame('ww-compose', '<div class="chips">' + chips.map(function (c, i) { return '<button class="ww-chip" data-a="chip" data-v="' + i + '">' + esc(c[0]) + '</button>'; }).join('') + '</div>' +
      '<textarea id="wwta" maxlength="300" placeholder="' + esc(label) + '：說出你的判斷。點座位可插入座號。" aria-label="' + esc(label) + '"></textarea>' +
      '<div class="row"><span class="cd" id="wwcd">' + secs + 's</span>' + (SR ? '<button class="mic" data-a="mic" aria-label="語音輸入">' + ic('mic') + '</button>' : '') + '<button class="ww-btn ghost sm" data-a="choose" data-v="__pass" style="flex:1">過</button><button class="ww-btn sm" data-a="choose" data-v="__say" style="flex:1.6">' + ic('send') + '發言</button></div>'));
    U.chips = chips;
    var p = inputPromise(run);
    var left = secs;
    clearInterval(run.cdT);
    run.cdT = setInterval(function () {
      if (run.paused) return;
      left--;
      var cd = document.getElementById('wwcd');
      if (cd) { cd.textContent = left + 's'; cd.classList.toggle('low', left <= 10); }
      clock(1 - left / secs);
      if (left <= 5 && left > 0) SFX.play('tick');
      if (left <= 0) { var ta = document.getElementById('wwta'); run.input(ta ? ta.value : ''); }
    }, 1000);
    U.onChoose = function (v) { var ta = document.getElementById('wwta'); if (v === '__pass') run.input(''); else if (v === '__say') { if (!ta.value.trim()) { toast('寫點什麼，或按「過」'); return; } run.input(ta.value); } };
    U.onPick = function (id) { insertText(' ' + g.player(id).seat + ' 號'); };
    setTimeout(function () { var ta = document.getElementById('wwta'); if (ta) try { ta.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 100);
    return p.then(function (v) {
      clearInterval(run.cdT); clock(null); stopMic();
      U.composing = false; U.sel = null; U.onPick = null; run.ui.speaking = null; refreshSeats(run);
      return v;
    });
  }
  function insertText(t) {
    var ta = document.getElementById('wwta'); if (!ta) return;
    var s = ta.selectionStart != null ? ta.selectionStart : ta.value.length;
    ta.value = (ta.value.slice(0, s) + t + ta.value.slice(ta.selectionEnd != null ? ta.selectionEnd : s)).slice(0, 300);
    var np = s + t.length; try { ta.setSelectionRange(np, np); ta.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition || null, rec = null;
  function stopMic() { if (rec) { try { rec.stop(); } catch (e) { /* 略過 */ } rec = null; } var m = $('.ww-compose .mic'); if (m) m.classList.remove('on'); }
  function toggleMic() {
    if (!SR) return;
    if (rec) { stopMic(); return; }
    try {
      rec = new SR(); rec.lang = 'zh-TW'; rec.interimResults = false; rec.continuous = false;
      rec.onresult = function (ev) { var t = ''; for (var i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript; insertText(t); };
      rec.onend = function () { stopMic(); };
      rec.onerror = function () { stopMic(); toast('語音輸入無法使用'); };
      rec.start();
      var m = $('.ww-compose .mic'); if (m) m.classList.add('on');
    } catch (e) { rec = null; toast('語音輸入無法使用'); }
  }

  // ======================================================================
  //  播放事件
  // ======================================================================
  function seatList(run, ids) { return ids.map(function (id) { return run.game.player(id).seat + ' 號'; }).join('、'); }
  function present(run, evs) {
    var chain = Promise.resolve();
    evs.forEach(function (e) { chain = chain.then(function () { if (!run.dead) return presentOne(run, e); }); });
    return chain.then(function () { if (!run.dead) { refreshAll(run); showFeed(run); } });
  }
  function burst(big, small, ms) {
    over.hidden = false; over.className = 'ww-over';
    over.innerHTML = '<div class="ww-burst"><div class="card"><b>' + esc(big) + '</b><small>' + esc(small) + '</small></div></div>';
    return new Promise(function (r) { setTimeout(function () { over.classList.add('out'); setTimeout(function () { over.hidden = true; over.innerHTML = ''; r(); }, 420); }, ms || 1300); });
  }
  function presentOne(run, e) {
    var g = run.game;
    if (!canSee(run, e)) return Promise.resolve();
    var P = function (id) { return g.player(id); }, X = function (id) { return P(id).seat + ' 號'; };
    var god = e.vis === 'god', priv = e.vis !== 'public';
    switch (e.type) {
      case 'night':
        setScene('night'); phaseTitle(run); refreshSeats(run); SFX.play('night');
        run.ui.cand = []; run.ui.pk = []; run.ui.votes = null; clearArrows();
        showFeed(run);
        hostSay(run, H('night'), { small: 'NIGHT ' + pad2(e.day) });
        return (REDUCE || run.mode === 'watch' && run.speed > 2 ? Promise.resolve() : burst('第' + zhNum(e.day) + '夜', 'NIGHT ' + pad2(e.day), 1300)).then(function () { return wait(run, 1400); });
      case 'wake': {
        var key = 'wake_' + e.role;
        var mine = run.mode === 'play' && g.player(run.humanId).alive && (g.player(run.humanId).role === e.role || (e.role === 'wolf' && g.player(run.humanId).faction === 'wolf'));
        if (mine) return Promise.resolve();   // 自己的回合由操作介面主持
        hostSay(run, H(key));
        return wait(run, 1500);
      }
      case 'wolf_kill':
        if (run.mode === 'play' && !god) hostSay(run, '狼隊決定今晚襲擊 ' + X(e.target) + '。', { silent: true });
        feedPush(run, '狼隊決定襲擊 <b>' + X(e.target) + '</b>', 'wolfc');
        return wait(run, run.mode === 'play' ? 1200 : 600);
      case 'guard_act': feedPush(run, '守衛 ' + X(e.actor) + (e.target ? ' 守護 <b>' + X(e.target) + '</b>' : ' 空守'), 'god'); return wait(run, 300);
      case 'witch_info': if (run.mode !== 'play') feedPush(run, '女巫看到刀口：<b>' + X(e.target) + '</b>', 'god'); return Promise.resolve();
      case 'witch_act':
        feedPush(run, '女巫 ' + X(e.actor) + (e.save ? ' 救了 <b>' + X(e.save) + '</b>' : e.poison ? ' 毒了 <b>' + X(e.poison) + '</b>' : ' 沒有用藥'), 'god');
        if (run.mode === 'play' && e.actor === run.humanId) hostSay(run, e.save ? '你用解藥救了 ' + X(e.save) + '。' : e.poison ? '你把毒藥給了 ' + X(e.poison) + '。' : '你今晚沒有用藥。', { silent: true });
        return wait(run, 400);
      case 'seer_result':
        feedPush(run, '預言家 ' + X(e.actor) + ' 查驗 <b>' + X(e.target) + '</b>：' + (e.wolf ? '狼人' : '好人'), 'god');
        if (run.mode === 'play' && e.actor === run.humanId) return seerReveal(run, e);
        return wait(run, 300);
      case 'night_result':
        feedPush(run, '夜間結算：' + (e.deaths.length ? e.deaths.map(function (d) { return X(d.id) + '（' + ({ wolf: '狼刀', poison: '毒藥', clash: '同守同救' }[d.cause]) + '）'; }).join('、') : '無人出局'), 'god');
        return Promise.resolve();
      case 'sheriff_start':
        setScene('day'); phaseTitle(run); SFX.play('dawn');
        return (REDUCE || run.mode === 'watch' && run.speed > 2 ? Promise.resolve() : burst('第' + zhNum(e.day) + '天', 'DAY ' + pad2(e.day) + ' · SHERIFF', 1200)).then(function () { return hostSay(run, H('sheriff_start'), { small: 'SHERIFF ELECTION' }); }).then(function () { return wait(run, 1600); });
      case 'sheriff_run':
        run.ui.cand = e.ids.slice(); refreshSeats(run);
        hostSay(run, e.ids.length ? H('sheriff_run', { list: seatList(run, e.ids) }) : H('sheriff_run_none'));
        feedPush(run, '上警：' + (e.ids.length ? seatList(run, e.ids) : '無'));
        return wait(run, 1800);
      case 'sheriff_order': hostSay(run, H('sheriff_order', { x: X(e.ids[0]) })); return wait(run, 900);
      case 'speech': return playSpeech(run, e);
      case 'sheriff_withdraw':
        run.ui.cand = run.ui.cand.filter(function (id) { return e.ids.indexOf(id) < 0; }); refreshSeats(run);
        hostSay(run, H('sheriff_withdraw', { list: seatList(run, e.ids) })); feedPush(run, '退水：' + seatList(run, e.ids));
        return wait(run, 1500);
      case 'sheriff_vote': return showVotes(run, e, true);
      case 'sheriff_pk': run.ui.pk = e.ids.slice(); refreshSeats(run); SFX.play('tie'); hostSay(run, H('sheriff_pk', { list: seatList(run, e.ids) })); return wait(run, 1500);
      case 'sheriff_elected':
        run.ui.cand = []; run.ui.pk = []; run.ui.votes = null; clearArrows(); refreshSeats(run); SFX.play('badge');
        flourish(ic('badge'), X(e.actor) + ' · 警長');
        hostSay(run, H('sheriff_elected', { x: X(e.actor) })); feedPush(run, '<b>' + X(e.actor) + '</b> 當選警長');
        return wait(run, 1800);
      case 'sheriff_none': run.ui.cand = []; run.ui.pk = []; run.ui.votes = null; clearArrows(); refreshSeats(run); hostSay(run, H('sheriff_none')); feedPush(run, '警徽流失'); return wait(run, 1500);
      case 'dawn': {
        var wasNight = root.getAttribute('data-scene') === 'night';
        setScene('day'); phaseTitle(run); run.ui.cand = []; run.ui.pk = []; run.ui.votes = null; clearArrows();
        var pre = wasNight ? (SFX.play('dawn'), (REDUCE || run.mode === 'watch' && run.speed > 2 ? Promise.resolve() : burst('第' + zhNum(e.day) + '天', 'DAY ' + pad2(e.day), 1200))) : Promise.resolve();
        return pre.then(function () {
          var line = e.deaths.length ? H('dawn_dead', { list: seatList(run, e.deaths) }) : H('dawn_peace');
          feedPush(run, e.deaths.length ? '昨夜出局：<b>' + seatList(run, e.deaths) + '</b>' : '平安夜');
          var c = Promise.resolve();
          e.deaths.forEach(function (id, i) { c = c.then(function () { return dieAnim(run, id); }); });
          return Promise.all([hostSay(run, line, { small: 'DAY ' + pad2(e.day) }), c]).then(function () { return wait(run, 1700); });
        });
      }
      case 'reveal': refreshSeats(run); hostSay(run, H('reveal', { x: X(e.actor), role: R[e.role].zh })); feedPush(run, X(e.actor) + ' 的身份是 <b>' + R[e.role].zh + '</b>'); return wait(run, 1400);
      case 'badge_pass': refreshSeats(run); SFX.play('badge'); flourish(ic('badge'), X(e.target) + ' · 警長'); hostSay(run, H('badge_pass', { x: X(e.actor), y: X(e.target) })); feedPush(run, '警徽：' + X(e.actor) + ' → <b>' + X(e.target) + '</b>'); return wait(run, 1600);
      case 'badge_torn': refreshSeats(run); hostSay(run, e.why === 'idiot' ? '白痴翻牌，警徽流失。' : H('badge_torn', { x: X(e.actor) })); feedPush(run, '警徽流失'); return wait(run, 1400);
      case 'direction': hostSay(run, H('direction', { dir: e.dir === 'cw' ? '警左（座號遞增）' : '警右（座號遞減）' })); return wait(run, 1100);
      case 'discussion': phaseTitle(run); hostSay(run, H('discussion', { x: X(e.order[0]) })); return wait(run, 1000);
      case 'vote': return showVotes(run, e, false);
      case 'pk': run.ui.pk = e.ids.slice(); refreshSeats(run); SFX.play('tie'); hostSay(run, H('tie', { list: seatList(run, e.ids) })); feedPush(run, '平票 PK：' + seatList(run, e.ids)); return wait(run, 1600);
      case 'no_exile': run.ui.votes = null; run.ui.pk = []; clearArrows(); refreshSeats(run); hostSay(run, H('no_exile')); feedPush(run, '無人出局'); return wait(run, 1600);
      case 'exile':
        run.ui.votes = null; run.ui.pk = []; clearArrows();
        hostSay(run, H('exile', { x: X(e.actor) })); feedPush(run, '<b>' + X(e.actor) + '</b> 被放逐');
        return dieAnim(run, e.actor).then(function () { return wait(run, 1400); });
      case 'idiot_flip':
        run.ui.votes = null; run.ui.pk = []; clearArrows(); SFX.play('flip'); refreshSeats(run);
        flourish(sig('idiot'), X(e.actor) + ' · 白痴');
        hostSay(run, H('idiot', { x: X(e.actor) })); feedPush(run, X(e.actor) + ' 翻牌：<b>白痴</b>');
        return wait(run, 2200);
      case 'shoot':
        SFX.play('shot'); flourish(sig(e.role === 'wolfking' ? 'wolfking' : 'hunter'), X(e.actor) + ' → ' + X(e.target), e.role === 'wolfking' ? 'wolf' : ''); hostSay(run, H('shoot', { x: X(e.actor) + '（' + R[e.role].zh + '）', y: X(e.target) })); feedPush(run, X(e.actor) + '（' + R[e.role].zh + '）開槍帶走 <b>' + X(e.target) + '</b>');
        return dieAnim(run, e.target).then(function () { return wait(run, 1600); });
      case 'game_over': {
        setScene('day'); refreshAll(run);
        SFX.play(e.winner === 'good' ? 'win_good' : e.winner === 'wolf' ? 'win_wolf' : 'draw');
        var line2 = H(e.winner === 'good' ? 'win_good' : e.winner === 'wolf' ? 'win_wolf' : 'draw');
        return hostSay(run, line2, { small: 'MATCH COMPLETE' }).then(function () { return burst(e.winner === 'good' ? '好人陣營勝利' : e.winner === 'wolf' ? '狼人陣營勝利' : '平局', 'MATCH COMPLETE', 1800); });
      }
      case 'ai_note':
        if (run.mode === 'watch' && run.viewMode === 'god' && e.note && e.note.text && e.req !== 'speech') feedPush(run, X(e.actor) + ' · ' + esc(e.note.text), 'god');
        return Promise.resolve();
    }
    return Promise.resolve();
  }
  // 桌面中央的徽記：警徽、白痴翻牌、槍聲
  function flourish(svgHTML, label, tone) {
    var tw = document.getElementById('wwtw');
    if (!tw || REDUCE) return;
    var el = document.createElement('div');
    el.className = 'ww-flour' + (tone ? ' ' + tone : '');
    el.innerHTML = '<span>' + svgHTML + '</span><b>' + esc(label) + '</b>';
    tw.appendChild(el); tw.classList.add('flour');
    clearTimeout(tw.__fl); tw.__fl = setTimeout(function () { tw.classList.remove('flour'); }, 1700);
    setTimeout(function () { el.remove(); }, 1900);
  }
  function dieAnim(run, id) {
    run.ui.dying = id; refreshSeats(run); SFX.play('death');
    return wait(run, 900).then(function () { run.ui.dying = null; refreshSeats(run); });
  }
  function seerReveal(run, e) {
    var p = run.game.player(e.target);
    SFX.play('flip');
    over.hidden = false; over.className = 'ww-over';
    over.innerHTML = '<div style="text-align:center"><div class="ww-flip" id="wwsflip" style="margin:0 auto">' + cardBack(180) + '<div class="front">' + '<div class="ww-tarot' + (e.wolf ? ' wolf' : '') + '" style="--w:180px"><i class="rays"></i><div class="num">' + pad2(p.seat) + '</div><div class="arch">' + sig(e.wolf ? 'wolf' : 'villager') + '</div><div class="zh">' + (e.wolf ? '狼人' : '好人') + '</div><div class="en">' + (e.wolf ? 'WEREWOLF' : 'VILLAGE') + '</div><div class="fac">' + esc(p.name) + '</div></div></div></div>' +
      '<p style="margin:22px 0 0;font:600 15px/1.5 var(--serif);letter-spacing:.14em">' + p.seat + ' 號 ' + esc(p.name) + ' 是 <span style="color:' + (e.wolf ? 'var(--wolf-hi)' : 'var(--good-hi)') + '">' + (e.wolf ? '狼人' : '好人') + '</span></p><p class="ww-note" style="margin-top:6px">只有你知道這個結果</p></div>';
    setTimeout(function () { var f = document.getElementById('wwsflip'); if (f) { f.classList.add('on'); SFX.play('reveal'); } }, 350);
    return new Promise(function (r) { setTimeout(function () { over.classList.add('out'); setTimeout(function () { over.hidden = true; over.innerHTML = ''; r(); }, 420); }, 2900); });
  }
  function clearArrows() { var s = document.getElementById('wwarrows'); if (s) s.innerHTML = ''; }
  function showVotes(run, e, sheriff) {
    var g = run.game, s = document.getElementById('wwarrows');
    var ids = Object.keys(e.votes), paths = '';
    var cx = (document.getElementById('wwtw') || { offsetWidth: 390 }).offsetWidth / 2, cy = (document.getElementById('wwtw') || { offsetHeight: 432 }).offsetHeight / 2;
    ids.forEach(function (v, i) {
      var t = e.votes[v]; if (!t) return;
      var A = seatCenter(run, v), B = seatCenter(run, t);
      var mx = (A.x + B.x) / 2 * 0.6 + cx * 0.4, my = (A.y + B.y) / 2 * 0.6 + cy * 0.4;
      var dx = B.x - mx, dy = B.y - my, d = Math.sqrt(dx * dx + dy * dy) || 1, r = B.sz / 2 + 6;
      var ex = B.x - dx / d * r, ey = B.y - dy / d * r;
      var ang = Math.atan2(ey - my, ex - mx), hx1 = ex - 7 * Math.cos(ang - 0.45), hy1 = ey - 7 * Math.sin(ang - 0.45), hx2 = ex - 7 * Math.cos(ang + 0.45), hy2 = ey - 7 * Math.sin(ang + 0.45);
      var cls = g.player(v).sheriff && !sheriff ? 'sh' : '';
      paths += '<path class="' + cls + '" style="animation-delay:' + (i * 0.06) + 's" d="M' + A.x.toFixed(1) + ' ' + A.y.toFixed(1) + ' Q' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' ' + ex.toFixed(1) + ' ' + ey.toFixed(1) + ' M' + hx1.toFixed(1) + ' ' + hy1.toFixed(1) + ' L' + ex.toFixed(1) + ' ' + ey.toFixed(1) + ' L' + hx2.toFixed(1) + ' ' + hy2.toFixed(1) + '"/>';
    });
    if (s) s.innerHTML = paths;
    var n = ids.filter(function (v) { return e.votes[v]; }).length;
    for (var k = 0; k < Math.min(n, 8); k++) setTimeout(function () { SFX.play('vote'); }, k * 90);
    run.ui.votes = e.counts; refreshSeats(run);
    var top = e.top || [];
    var abst = ids.filter(function (v) { return !e.votes[v]; });
    var detail = Object.keys(e.counts).sort(function (a, b) { return e.counts[b] - e.counts[a]; }).map(function (t) { return X2(g, t) + ' ' + (Math.round(e.counts[t] * 10) / 10) + ' 票'; }).join('、');
    feedPush(run, (sheriff ? '警長投票' : e.pk ? 'PK 投票' : '放逐投票') + '：' + (detail || '全員棄票') + (abst.length ? '；棄票 ' + abst.length + ' 人' : ''));
    var line = top.length === 1 ? H('vote_res', { x: X2(g, top[0]), n: Math.round(e.counts[top[0]] * 10) / 10 }) : top.length > 1 ? H('tie', { list: seatList(run, top) }) : H('no_exile');
    if (top.length > 1) setTimeout(function () { SFX.play('tie'); }, 700);
    slot(voteTable(run, e) );
    hostSay(run, line);
    return wait(run, 2600 + Math.min(n, 12) * 60);
  }
  function X2(g, id) { return g.player(id).seat + ' 號'; }
  function voteTable(run, e) {
    var g = run.game, by = {};
    Object.keys(e.votes).forEach(function (v) { var t = e.votes[v] || '_'; (by[t] = by[t] || []).push(v); });
    var rows = Object.keys(by).sort(function (a, b) { return (a === '_') - (b === '_') || (e.counts[b] || 0) - (e.counts[a] || 0); }).map(function (t) {
      return '<p><b>' + (t === '_' ? '棄票' : X2(g, t) + ' · ' + (Math.round((e.counts[t] || 0) * 10) / 10) + ' 票') + '</b>　' + by[t].map(function (v) { return g.player(v).seat + (g.player(v).sheriff && !e.pk ? '★' : ''); }).sort(function (a, b) { return parseInt(a, 10) - parseInt(b, 10); }).join('、') + '</p>';
    }).join('');
    return '<div class="ww-feed" style="-webkit-mask:none;mask:none;max-height:none">' + rows + '</div>';
  }

  // ---------- 開場：發牌、洗牌、翻牌 ----------
  function opening(run) {
    var mode = run.cfg.anim, g = run.game;
    if (mode === 'skip' || REDUCE && mode !== 'full') {
      if (run.mode === 'play') { var r0 = R[g.player(run.humanId).role]; toast('你的身份：' + r0.zh, 3000); }
      return Promise.resolve();
    }
    var n = g.state.players.length, b = g.state.board;
    over.hidden = false; over.className = 'ww-over';
    var cards = ''; for (var i = 0; i < n; i++) cards += cardBack(72).replace('class="ww-tarot back"', 'class="ww-tarot back" data-i="' + i + '"');
    over.innerHTML = '<div class="ww-deal"><div class="modes"><button class="ww-chip" data-a="opskip">跳過 ›</button></div>' +
      '<div class="ttl"><small>' + esc(b.en) + '</small><b>' + esc(b.zh) + '</b><span>' + n + ' 人 · ' + AI.DIFFICULTY[run.cfg.diff].zh + '難度 · ' + HOSTS[run.cfg.host].zh + '主持</span></div>' +
      '<div class="cards" id="wwcards">' + cards + '</div><div class="mine" id="wwmine"></div><div class="reveal" id="wwrev"></div></div>';
    var els = $$('#wwcards .ww-tarot', over);
    var skip = false;
    run.opSkip = function () { skip = true; };
    var T = function (ms) { return new Promise(function (r) { if (skip || run.dead) return r(); setTimeout(r, mode === 'fast' ? ms * 0.45 : ms); }); };
    els.forEach(function (el, i) { el.style.transform = 'translateY(' + (i * -0.6) + 'px)'; el.style.opacity = '0'; });
    return T(250).then(function () {
      els.forEach(function (el, i) { el.style.opacity = '1'; el.style.transform = 'translateY(' + (i * -0.6) + 'px)'; });
      return T(500);
    }).then(function () {
      SFX.play('deal');
      els.forEach(function (el, i) { var a = (i - (n - 1) / 2) * (Math.min(62, n * 7) / Math.max(1, n - 1)); el.style.transform = 'rotate(' + a + 'deg) translateY(-56px)'; el.style.transformOrigin = '50% 200%'; });
      return T(1100);
    }).then(function () {
      SFX.play('shuffle');
      els.forEach(function (el, i) { el.style.transform = 'translate(' + ((i % 2 ? 1 : -1) * (20 + (i % 3) * 14)) + 'px,' + ((i % 4) * 4 - 6) + 'px) rotate(' + ((i % 2 ? 6 : -6)) + 'deg)'; });
      return T(450);
    }).then(function () {
      els.forEach(function (el, i) { el.style.transform = 'translate(' + ((i % 2 ? -1 : 1) * (16 + (i % 3) * 10)) + 'px,' + ((i % 3) * 3) + 'px) rotate(' + ((i % 2 ? -4 : 4)) + 'deg)'; });
      SFX.play('shuffle');
      return T(450);
    }).then(function () {
      els.forEach(function (el, i) { el.style.transform = 'translateY(' + (i * -0.6) + 'px)'; });
      return T(400);
    }).then(function () {
      // 發牌：飛向四周
      els.forEach(function (el, i) { var th = -Math.PI / 2 + i * 2 * Math.PI / n; el.style.transform = 'translate(' + (Math.cos(th) * 230).toFixed(0) + 'px,' + (Math.sin(th) * 330).toFixed(0) + 'px) rotate(' + (i * 30) + 'deg) scale(.6)'; el.style.opacity = '0'; setTimeout(function () { SFX.play('deal'); }, i * 40); });
      return T(700);
    }).then(function () {
      if (run.mode !== 'play') {
        $('#wwrev', over).innerHTML = '<b>AI 觀戰 · 長夜開始</b><p>' + n + ' 位角色已經入座，身份已經發下。</p>';
        $('#wwrev', over).classList.add('on');
        return T(1400).then(closeOver);
      }
      var me = g.player(run.humanId), r = R[me.role];
      var mates = g.viewFor(me.id).know.teammates || [];
      $('#wwmine', over).innerHTML = '<div class="ww-flip" id="wwflip">' + cardBack(180) + '<div class="front">' + tarot(me.role, 180) + '</div></div>';
      $('.ttl', over).style.opacity = '0';
      return T(skip ? 0 : 300).then(function () {
        var f = document.getElementById('wwflip'); if (f) f.classList.add('on');
        SFX.play('flip');
        var rev = $('#wwrev', over);
        rev.innerHTML = '<b>你的身份 · ' + r.zh + '</b><p>' + esc(r.skill) + '</p>' + (mates.length ? '<div class="mates">狼隊友：' + mates.map(function (id) { return g.player(id).seat + ' 號 ' + esc(g.player(id).name); }).join('、') + '</div>' : '') +
          '<button class="ww-btn" data-a="opgo">' + ic('moon') + '進入長夜</button>';
        rev.classList.add('on');
        $('.modes', over).style.display = 'none';
        return new Promise(function (res) { run.opGo = function () { run.opGo = null; res(); }; if (run.dead) res(); });
      }).then(closeOver);
    });
    function closeOver() {
      run.opSkip = null;
      return new Promise(function (r) { over.classList.add('out'); setTimeout(function () { over.hidden = true; over.innerHTML = ''; r(); }, 420); });
    }
  }

  // ======================================================================
  //  結算與存檔
  // ======================================================================
  function finish(run) {
    if (run.finished) return Promise.resolve();
    run.finished = true;
    var g = run.game, st = g.state;
    var an = E.analyze(g, run.mode === 'play' ? run.marks : null);
    var me = run.humanId ? g.player(run.humanId) : null;
    var rec = {
      id: st.id + '_' + Date.now().toString(36), at: Date.now(), dur: Date.now() - run.startedAt, boardId: st.boardId, n: st.players.length, diff: run.cfg.diff, mode: run.mode, host: run.cfg.host,
      winner: st.winner, reason: st.endReason, days: st.day, quick: !!run.quick, humanId: run.humanId, humanRole: me ? me.role : null, won: !!(me && st.winner === me.faction),
      markAcc: an.markAcc, markN: an.markN, markOk: an.markOk, rules: st.rules, llmCalls: run.llm.calls,
      players: st.players.map(function (p, i) { var cs = run.cfg.cast[i] || {}; return { id: p.id, seat: p.seat, name: p.name, avatar: p.avatar, role: p.role, alive: p.alive, guest: p.guest, human: p.human, charId: p.charId, style: run.profs[p.id] ? run.profs[p.id].top : null }; }),
      mvp: an.mvp ? { id: an.mvp.id, score: an.mvp.score, notes: an.mvp.notes } : null,
      stats: an.players.map(function (s) { return { id: s.id, score: s.score, voteAcc: s.voteAcc, speakRate: s.speakRate, survived: s.survived }; }),
      marks: run.mode === 'play' ? run.marks : null,
      events: compactEvents(st.events)
    };
    saveHistory(rec);
    var c = career();
    if (run.mode === 'play' && me) {
      c.games++; if (rec.won) c.wins++;
      var f = c[me.faction]; f.g++; if (rec.won) f.w++;
      c.markOk += an.markOk || 0; c.markN += an.markN || 0;
    } else c.watched++;
    ls(K.career, c);
    ls(K.live, null);
    if (S.run === run) S.run = null;
    run.dead = true;
    go('result', rec);
    return Promise.resolve();
  }
  function compactEvents(evs) {
    return evs.filter(function (e) { return e.type !== 'wake' && e.type !== 'rejected' && e.type !== 'assign'; }).map(function (e) {
      var o = Object.assign({}, e);
      if (o.type === 'ai_note' && o.note) o.note = { text: String(o.note.text || '').slice(0, 160), top: o.note.top || null, pub: !!o.note.pub, src: o.note.src || null, why: o.note.why || null };
      return o;
    });
  }
  function saveHistory(rec) {
    var hist = ls(K.history) || [];
    hist.unshift(rec);
    hist = hist.slice(0, 20);
    while (hist.length && !ls(K.history, hist)) hist.pop();   // 空間不夠就丟掉最舊的
  }

  function renderResult(rec) {
    S.replay = rec;
    var w = rec.winner, fc = w === 'good' ? 'var(--good)' : w === 'wolf' ? 'var(--wolf-hi)' : 'var(--gold)';
    var me = rec.humanId ? rec.players.filter(function (p) { return p.id === rec.humanId; })[0] : null;
    var mvp = rec.mvp && rec.players.filter(function (p) { return p.id === rec.mvp.id; })[0];
    var myStat = me && rec.stats.filter(function (s) { return s.id === me.id; })[0];
    setScene(w === 'wolf' ? 'night' : 'day');
    var h = '<div class="ww-scroll ww-result ww-in">' + topbar('對局結算', 'MATCH COMPLETE', '返回大廳') +
      frame('ww-banner', '<div class="em">' + (w === 'wolf' ? sig('wolf') : w === 'good' ? ic('sun') : ic('hourglass')) + '</div><small>MATCH COMPLETE</small><b>' + (w === 'good' ? '好人陣營勝利' : w === 'wolf' ? '狼人陣營勝利' : '平局') + '</b>' +
        '<span>' + esc(E.board(rec.boardId).zh) + ' · ' + rec.n + ' 人 · ' + AI.DIFFICULTY[rec.diff].zh + '難度' + (rec.reason === 'max_rounds' ? ' · 達到回合上限' : '') + '</span>' +
        (me ? '<div class="you">你是 ' + R[me.role].zh + ' · ' + (rec.won ? '勝利' : w === 'draw' ? '平局' : '落敗') + '</div>' : '<div class="you">AI 觀戰</div>'), ' style="--fc:' + fc + '"') +
      frame('ww-kpi', '<div><b>' + pad2(rec.days) + '</b><span>遊戲回合</span></div><div><b>' + (rec.quick ? '⚡' : fmtDur(rec.dur)) + '</b><span>' + (rec.quick ? '快速模擬' : '對局時間') + '</span></div><div><b>' + (rec.markAcc == null ? '—' : Math.round(rec.markAcc * 100) + '%') + '</b><span>' + (me ? '身份標記準確率' : '觀戰') + '</span></div>') +
      (mvp ? frame('ww-mvp', avatar(mvp, 56, mvp.id === rec.humanId) + '<div><small>MOST VALUABLE PLAYER</small><b>' + pad2(mvp.seat) + ' 號 · ' + esc(mvp.human ? '你' : mvp.name) + '</b><span>' + R[mvp.role].zh + (rec.mvp.notes && rec.mvp.notes.length ? ' · ' + esc(rec.mvp.notes.slice(0, 2).join('、')) : ' · 關鍵發言、有效投票與陣營貢獻') + '</span></div><div class="sc">' + rec.mvp.score + '<i>SCORE</i></div>') : '') +
      (myStat ? frame('ww-kpi', '<div><b>' + (myStat.voteAcc == null ? '—' : Math.round(myStat.voteAcc * 100) + '%') + '</b><span>投票準確率</span></div><div><b>' + Math.round(myStat.speakRate * 100) + '%</b><span>發言參與率</span></div><div><b>' + myStat.survived + '</b><span>生存回合</span></div>') : '') +
      '<div class="ww-h2"><b>身份揭曉</b><small>IDENTITY</small>' + (rec.marks && rec.markN ? '<span>你的標記 ✓／✗</span>' : '') + '</div>' +
      '<div class="ww-reveal">' + rec.players.map(function (p) {
        var r = R[p.role], mk = rec.marks && rec.marks[p.id], ok = null;
        if (mk && mk !== 'unknown' && !p.human) ok = (mk === 'wolf' && r.faction === 'wolf') || (mk === 'good' && r.faction === 'good') || (mk === 'god' && r.kind === 'god');
        return '<div class="c' + (r.faction === 'wolf' ? ' wolf' : '') + (p.alive ? '' : ' dead') + '">' + avatar(p, 46, p.human) + '<span class="rs">' + sig(p.role) + '</span><b>' + r.zh + '</b><span>' + p.seat + ' · ' + esc(p.human ? '你' : p.name) + '</span>' + (ok != null ? '<span class="mk ' + (ok ? 'ok' : 'no') + '">' + (ok ? '✓ 標記正確' : '✗ 標記錯誤') + '</span>' : '') + '</div>';
      }).join('') + '</div>' +
      '<div class="ww-acts"><button class="ww-btn ghost" data-a="replay">' + ic('scroll') + '完整復盤</button><button class="ww-btn" data-a="again">' + ic('moon') + '再來一局</button></div>' +
      '<div class="ww-pad" style="margin-top:10px"><button class="ww-btn ghost block" data-a="tolobby">返回大廳</button></div></div>';
    show(h);
  }

  // ---------- 復盤 ----------
  var RF = { all: '全部', night: '夜間行動', wolf: '狼人頻道', speech: '發言', vote: '投票', sheriff: '警徽', ai: 'AI 決策' };
  function renderReplay(rec, filter) {
    S.replay = rec; filter = filter || 'all';
    var pl = {}; rec.players.forEach(function (p) { pl[p.id] = p; });
    var vw = { players: rec.players };
    var X = function (id) { return pl[id] ? pl[id].seat + ' 號' : '?'; };
    var NIGHT = { guard_act: 1, wolf_kill: 1, witch_info: 1, witch_act: 1, seer_result: 1, night_result: 1 };
    var groups = [], cur = null;
    rec.events.forEach(function (e) {
      var isNight = e.phase === 'night';
      var key = (isNight ? 'n' : 'd') + e.day;
      if (e.type === 'game_start') return;
      if (!cur || cur.key !== key) { cur = { key: key, title: isNight ? '第' + zhNum(e.day) + '夜 · NIGHT ' + pad2(e.day) : e.phase === 'setup' ? '開局' : '第' + zhNum(e.day) + '天 · DAY ' + pad2(e.day), items: [] }; groups.push(cur); }
      var t = e.type, cls = '', txt = '';
      var pass = function (k) { return filter === 'all' || filter === k; };
      if (t === 'speech') { if (!pass('speech')) return; cls = 'sp'; txt = '<b>' + X(e.actor) + ' ' + esc(pl[e.actor].human ? '你' : pl[e.actor].name) + '（' + R[pl[e.actor].role].zh + '）' + (e.ctx === 'last' ? '・遺言' : e.ctx === 'sheriff' ? '・警上' : e.ctx === 'pk' || e.ctx === 'sheriff_pk' ? '・PK' : '') + (e.src === 'llm' ? '・AI' : '') + '</b>：' + esc(e.pass ? '（過）' : e.text); }
      else if (t === 'wolf_chat') { if (!pass('wolf')) return; cls = 'wolfc'; txt = '狼人頻道 · ' + X(e.actor) + '：' + esc(e.text); }
      else if (t === 'wolf_kill') { if (!pass('wolf') && !pass('night')) return; cls = 'wolfc'; txt = '狼隊襲擊 ' + X(e.target); }
      else if (NIGHT[t]) { if (!pass('night')) return; cls = 'god'; txt = E.eventText(e, vw); if (t === 'seer_result' || t === 'guard_act' || t === 'witch_act' || t === 'witch_info') txt = ({ seer_result: '預言家 ', guard_act: '守衛 ', witch_act: '女巫 ', witch_info: '女巫 ' }[t]) + X(e.actor) + '：' + txt; }
      else if (t === 'vote' || t === 'sheriff_vote') { if (!pass('vote') && !(t === 'sheriff_vote' && pass('sheriff'))) return; txt = E.eventText(e, vw); }
      else if (/^sheriff|^badge/.test(t)) { if (!pass('sheriff')) return; txt = E.eventText(e, vw); }
      else if (t === 'ai_note') {
        if (!pass('ai')) return; cls = 'ai';
        var nt = e.note || {};
        txt = 'AI 決策 · ' + X(e.actor) + ' ' + esc(pl[e.actor].name) + '：' + esc(nt.text || '') + (nt.top && nt.top.length ? '　〔' + (nt.pub ? '好人眼中最可疑' : '懷疑') + '：' + nt.top.map(function (t3) { return t3[0] + ' 號 ' + t3[1] + '%' + (t3[2] && AI.REASON_ZH[t3[2]] ? '・' + AI.REASON_ZH[t3[2]] : ''); }).join('；') + '〕' : '') + (nt.src === 'template' && nt.why ? '（模型未通過：' + esc(nt.why) + '，改用模板）' : '');
      } else if (t === 'wolf_team') { if (!pass('wolf')) return; cls = 'wolfc'; txt = '狼隊：' + e.ids.map(function (id, i) { return X(id) + (e.roles[i] === 'wolfking' ? '（狼王）' : ''); }).join('、'); }
      else { if (filter !== 'all') return; txt = E.eventText(e, vw); }
      if (txt) cur.items.push('<p class="' + cls + '">' + txt + '</p>');
    });
    var h = '<div class="ww-scroll ww-in">' + topbar('對局復盤', 'REPLAY · 上帝視角', '返回結算') +
      '<div class="ww-tabs" style="padding-top:0">' + Object.keys(RF).map(function (k) { return '<button class="ww-chip' + (k === filter ? ' on' : '') + '" data-a="rf" data-v="' + k + '">' + RF[k] + '</button>'; }).join('') + '</div>' +
      '<div class="ww-pad"><div class="ww-tl">' + groups.filter(function (gr) { return gr.items.length; }).map(function (gr) { return '<div class="d">' + gr.title + '</div>' + gr.items.join(''); }).join('') + '</div></div></div>';
    show(h);
    S.screen = 'replay';
  }

  // ======================================================================
  //  偵探工作台
  // ======================================================================
  var BENCH = { tab: 'mark', q: '' };
  function openBench() {
    var run = S.run; if (!run) return;
    var tabs = { mark: '身份標記', tx: '發言逐字稿', vote: '投票矩陣', tl: '時間軸', note: '筆記' };
    if (run.mode === 'watch' || (run.godAfterDeath && run.humanId && !run.game.player(run.humanId).alive)) tabs.ai = 'AI 懷疑表';
    openSheet('<div class="ww-tabs" role="tablist">' + Object.keys(tabs).map(function (k) { return '<button class="ww-chip' + (BENCH.tab === k ? ' on' : '') + '" role="tab" data-a="btab" data-v="' + k + '">' + tabs[k] + '</button>'; }).join('') + '</div><div class="ww-sbody" id="wwbench">' + benchBody(run) + '</div>', '偵探工作台', 'CASE FILE', { tall: true, rawBody: true });
  }
  function benchBody(run) {
    var v = dispView(run), g = run.game, P = function (id) { return g.player(id); };
    var pubs = v.events.filter(function (e) { return e.vis === 'public'; });
    switch (BENCH.tab) {
      case 'mark':
        return '<p class="ww-note" style="margin:0 0 6px">標記會顯示在座位上，結算時計算你的身份標記準確率。</p>' + v.players.filter(function (p) { return p.id !== run.humanId; }).map(function (p) {
          var m = run.marks[p.id] || 'unknown', c = run.cred[p.id] != null ? run.cred[p.id] : 50;
          return '<div class="ww-mark">' + avatar(p, 40) + '<div><div class="nm"><i>' + pad2(p.seat) + '</i>' + esc(p.name) + (p.alive ? '' : '<span>· 出局</span>') + (p.role ? '<span>· ' + R[p.role].zh + '</span>' : '') + '</div>' +
            '<div class="opts">' + [['unknown', '未知'], ['good', '好人'], ['wolf', '狼人'], ['god', '神職'], ['third', '第三方']].map(function (o) { return '<button class="' + o[0] + (m === o[0] ? ' on' : '') + '" data-a="mark" data-id="' + p.id + '" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>' +
            '<input type="range" min="0" max="100" value="' + c + '" data-a="cred" data-id="' + p.id + '" aria-label="' + p.seat + ' 號可信度"><div class="cr"><span>可疑</span><span>可信度 ' + c + '</span><span>可信</span></div></div></div>';
        }).join('');
      case 'tx': {
        var q = BENCH.q.trim();
        var sp = pubs.filter(function (e) { return e.type === 'speech' && !e.pass && (!q || e.text.indexOf(q) >= 0 || (P(e.actor).seat + ' 號').indexOf(q) >= 0 || P(e.actor).name.indexOf(q) >= 0); });
        return '<input class="ww-search" id="wwq" type="search" placeholder="搜尋發言、座號或名字" value="' + esc(BENCH.q) + '" aria-label="搜尋發言">' +
          (sp.length ? sp.map(function (e) {
            var t = esc(e.text); if (q) t = t.split(esc(q)).join('<mark>' + esc(q) + '</mark>');
            return '<div class="ww-tx"><div class="h"><b>' + P(e.actor).seat + ' 號 ' + esc(e.actor === run.humanId ? '你' : P(e.actor).name) + '</b>第 ' + e.day + ' 天 · ' + ({ sheriff: '警上', sheriff_pk: '警長 PK', day: '發言', pk: 'PK', last: '遺言' }[e.ctx] || '') + '</div><p>' + t + '</p></div>';
          }).join('') : '<p class="ww-note">還沒有符合的發言。</p>');
      }
      case 'vote': {
        var cols = pubs.filter(function (e) { return e.type === 'vote' || e.type === 'sheriff_vote'; });
        if (!cols.length) return '<p class="ww-note">還沒有投票紀錄。</p>';
        return '<div style="overflow-x:auto"><table class="ww-matrix"><thead><tr><th>玩家</th>' + cols.map(function (e) { return '<th>' + (e.type === 'sheriff_vote' ? '警' + (e.pk ? 'PK' : '') : 'D' + e.day + (e.pk ? 'PK' : '')) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          v.players.map(function (p) {
            return '<tr><td>' + pad2(p.seat) + ' ' + esc(p.id === run.humanId ? '你' : p.name.slice(0, 4)) + '</td>' + cols.map(function (e) {
              if (!Object.prototype.hasOwnProperty.call(e.votes, p.id)) return '<td class="v n">·</td>';
              var t = e.votes[p.id]; return '<td class="v' + (t ? '' : ' n') + '">' + (t ? P(t).seat : '棄') + '</td>';
            }).join('') + '</tr>';
          }).join('') + '</tbody></table></div><p class="ww-note" style="margin-top:10px">「·」沒有投票權，「棄」棄票。相同投票目標不代表一定是同一陣營。</p>';
      }
      case 'tl':
        return '<div class="ww-tl">' + timelineHTML(run, v) + '</div>';
      case 'note':
        return '<textarea class="ww-notes" id="wwnotes" placeholder="自由書寫你的推理……">' + esc(run.notes) + '</textarea><p class="ww-note" style="margin-top:8px">筆記只存在這一局，不會寫進任何角色的記憶。</p>';
      case 'ai': {
        var ids = g.state.players.filter(function (p) { return run.profs[p.id]; }).map(function (p) { return p.id; });
        return ids.map(function (id) {
          var p = P(id), tb = AI.suspicionTable(g.viewFor(id), run.profs[id]).filter(function (r) { return g.player(r.id).alive; }).sort(function (a, b) { return b.wolf - a.wolf; }).slice(0, 4);
          return '<div class="ww-tx"><div class="h"><b>' + p.seat + ' 號 ' + esc(p.name) + '</b>' + R[p.role].zh + (p.faction === 'wolf' ? '（揣摩好人眼中的局勢）' : '') + ' · ' + run.profs[id].top.map(function (s) { return AI.STYLES.filter(function (x) { return x.id === s; })[0].zh; }).join('、') + '</div><div class="ww-susp">' +
            tb.map(function (r) { return '<p><span>' + r.seat + ' 號</span><i style="width:' + Math.max(4, r.wolf) + '%"></i><span>' + r.wolf + '%</span></p>'; }).join('') + '</div></div>';
        }).join('') + '<p class="ww-note">這些百分比是 AI 根據自己能取得的資訊做的主觀估計，不是真實身份。</p>';
      }
    }
    return '';
  }
  function timelineHTML(run, v) {
    var g = run.game, out = '', curKey = null;
    v.events.forEach(function (e) {
      if (/^(wake|assign|rejected|game_start|ai_note|sheriff_order)$/.test(e.type)) return;
      if (e.vis !== 'public' && !(run.mode === 'watch' || canSee(run, e))) return;
      var key = (e.phase === 'night' ? 'n' : 'd') + e.day;
      if (key !== curKey) { curKey = key; out += '<div class="d">' + (!e.day ? '開局' : e.phase === 'night' ? '第' + zhNum(e.day) + '夜' : '第' + zhNum(e.day) + '天') + '</div>'; }
      var t = E.eventText(e, v);
      if (!t) return;
      var cls = e.vis === 'god' ? 'god' : e.vis === 'wolves' ? 'wolfc' : e.type === 'speech' ? 'sp' : '';
      if (e.type === 'speech') t = '<b>' + g.player(e.actor).seat + ' 號</b>' + esc(t.slice(t.indexOf('：'))); else t = esc(t);
      out += '<p class="' + cls + '">' + t + '</p>';
    });
    return out || '<p>還沒有公開事件。</p>';
  }

  // ---------- 選單 ----------
  function openMenu() {
    var run = S.run;
    var me = run && run.humanId ? run.game.player(run.humanId) : null;
    var row = function (k, label, sub, on) { return '<div class="ww-row"><div class="t"><b>' + label + '</b>' + (sub ? '<span>' + sub + '</span>' : '') + '</div><button class="ww-tg' + (on ? ' on' : '') + '" role="switch" aria-checked="' + !!on + '" aria-label="' + esc(label) + '" data-a="mtgl" data-k="' + k + '"></button></div>'; };
    openSheet(frame('ww-rows', row('sfx', '音效', 'Web Audio 合成的翻牌、投票、鐘聲', SET.sfx) +
      '<div class="ww-row"><div class="t"><b>音量</b></div><input type="range" min="0" max="100" value="' + Math.round(SET.vol * 100) + '" data-a="vol" aria-label="音量" style="width:150px;accent-color:#D5BD94"></div>' +
      row('tts', '語音主持', '用瀏覽器語音朗讀主持人', run ? run.cfg.tts : SET.tts) + row('voices', '角色朗讀', '用瀏覽器語音朗讀 AI 發言', run ? run.cfg.voices : SET.voices) +
      (me && !me.alive ? row('god', '出局後開啟上帝視角', '看見所有身份與夜間行動', run.godAfterDeath) : ''), ' style="margin:0"') +
      (run && run.mode === 'watch' ? '<div class="ww-h2" style="margin:18px 0 10px"><b>角色視角</b><small>SEAT VIEW</small></div><div style="display:flex;flex-wrap:wrap;gap:6px">' + run.game.state.players.map(function (p) { return '<button class="ww-chip' + (run.viewMode === 'seat' && run.viewSeat === p.id ? ' on' : '') + '" data-a="seatview" data-v="' + p.id + '">' + p.seat + ' ' + esc(p.name.slice(0, 3)) + '</button>'; }).join('') + '</div>' : '') +
      '<div class="ww-h2" style="margin:18px 0 10px"><b>規則說明</b><small>RULES</small></div>' + frame('ww-ruleset', rulesList(run ? run.game.state.rules : SET.rules), ' style="margin:0"') +
      (run ? '<div style="margin-top:16px"><button class="ww-btn ghost block" data-a="abandon">' + ic('x') + '放棄這局，回到大廳</button></div>' : ''), '設定', 'SETTINGS');
  }

  // ---------- 抽屜 ----------
  function openSheet(html, title, en, opt) {
    opt = opt || {};
    sheetWrap.hidden = false; sheetWrap.classList.remove('out');
    sheetWrap.innerHTML = '<div class="ww-dim" data-a="sclose"></div><div class="ww-sheet' + (opt.tall ? ' tall' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(title || '') + '"><div class="ww-grab"></div>' +
      '<div class="ww-shead"><div><small>' + esc(en || '') + '</small><b>' + esc(title || '') + '</b></div><button class="ww-ic x" data-a="sclose" aria-label="關閉">' + ic('x') + '</button></div>' +
      (opt.rawBody ? html : '<div class="ww-sbody">' + html + '</div>') + '</div>';
  }
  function closeSheet(now) {
    if (sheetWrap.hidden) return;
    if (now || REDUCE) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; return; }
    sheetWrap.classList.add('out');
    setTimeout(function () { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; sheetWrap.classList.remove('out'); }, 300);
  }
  (function () {
    var y0 = null, el = null;
    sheetWrap.addEventListener('pointerdown', function (e) { var g = e.target.closest('.ww-grab'); if (!g) return; el = sheetWrap.querySelector('.ww-sheet'); y0 = e.clientY; try { g.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ } });
    sheetWrap.addEventListener('pointermove', function (e) { if (y0 == null || !el) return; el.style.transform = 'translateY(' + Math.max(0, e.clientY - y0) + 'px)'; });
    sheetWrap.addEventListener('pointerup', function (e) { if (y0 == null || !el) return; var dy = e.clientY - y0; y0 = null; el.style.transform = ''; if (dy > 90) closeSheet(); });
  })();

  function pickCastSheet() {
    var C = S.create, n = E.board(C.boardId).n, max = C.mode === 'play' ? n - 1 : n;
    if (!DATA.chars.length) { toast('角色庫裡還沒有可以邀請的角色'); return; }
    var sel = (C.cast || []).slice();
    openSheet('<p class="ww-note" style="margin:0 0 6px">最多 ' + max + ' 位，沒選滿的座位會隨機補上角色或客座。已選 <b id="wwcc">' + sel.length + '</b> 位。</p><div class="ww-list">' + DATA.chars.map(function (c) {
      var d = c.data || {};
      return '<button class="' + (sel.indexOf(c.id) >= 0 ? 'on' : '') + '" data-a="castsel" data-v="' + esc(c.id) + '">' + avatar(c, 40) + '<span><b>' + esc(c.name) + '</b><span>' + esc(String(d.occupation || d.persona || '').slice(0, 26)) + '</span></span><span class="ck">' + ic('check') + '</span></button>';
    }).join('') + '</div><div style="margin-top:14px"><button class="ww-btn block" data-a="castdone">完成</button></div>', '邀請角色入座', 'INVITE');
  }

  // ======================================================================
  //  事件委派
  // ======================================================================
  root.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-a]');
    if (!b || !root.contains(b)) return;
    var a = b.getAttribute('data-a'), v = b.getAttribute('data-v'), run = S.run;
    switch (a) {
      case 'exit': W.back(); break;
      case 'back':
        if (S.screen === 'replay' && S.replay) { go('result', S.replay); break; }
        go('lobby'); break;
      case 'tolobby': go('lobby'); break;
      case 'sound': SET.sfx = !SET.sfx; SFX.mute(!SET.sfx); saveSet(); renderLobby(); break;
      case 'quick': quickStart(); break;
      case 'practice': quickStart('b6'); break;
      case 'resume': resume(); break;
      case 'create': S.create = null; loadData().then(function () { go('create'); }); break;
      case 'watch': S.create = null; loadData().then(function () { go('create', { mode: 'watch' }); }); break;
      case 'roles': go('roles'); break;
      case 'academy': go('academy'); break;
      case 'history': go('history'); break;
      case 'role': roleSheet(v); break;
      case 'openrec': { var hist = ls(K.history) || []; if (hist[+v]) go('result', hist[+v]); break; }
      case 'replay': go('replay', S.replay); break;
      case 'rf': renderReplay(S.replay, v); break;
      case 'again': { var last = S.replay; S.create = S.create || null; if (last && last.mode === 'watch') { S.create = null; loadData().then(function () { go('create', { mode: 'watch' }); }); } else quickStartSame(last); break; }
      case 'set': {
        var C = S.create, k = b.getAttribute('data-k');
        if (k.indexOf('rules.') === 0) C.rules[k.slice(6)] = v;
        else C[k] = (k === 'seat') ? +v : v;
        if (k === 'boardId') C.seat = 0;
        SFX.play('select'); renderCreate(); break;
      }
      case 'tgl': {
        var C2 = S.create, k2 = b.getAttribute('data-k');
        if (k2.indexOf('rules.') === 0) C2.rules[k2.slice(6)] = !C2.rules[k2.slice(6)]; else C2[k2] = !C2[k2];
        renderCreate(); break;
      }
      case 'pickcast': pickCastSheet(); break;
      case 'shufflecast': S.create.cast = []; S.create.castSalt = Math.random(); renderCreate(); break;
      case 'castsel': {
        var C3 = S.create, max = C3.mode === 'play' ? E.board(C3.boardId).n - 1 : E.board(C3.boardId).n, i = C3.cast.indexOf(v);
        if (i >= 0) C3.cast.splice(i, 1); else if (C3.cast.length < max) C3.cast.push(v); else { toast('最多 ' + max + ' 位'); break; }
        b.classList.toggle('on', C3.cast.indexOf(v) >= 0); var cc = document.getElementById('wwcc'); if (cc) cc.textContent = C3.cast.length; break;
      }
      case 'castdone': closeSheet(); renderCreate(); break;
      case 'start': startFromCreate(); break;
      case 'sclose': closeSheet(); break;
      // 對局中
      case 'seat': if (run && run.ui.onPick && run.ui.sel && run.ui.sel.indexOf(v) >= 0) run.ui.onPick(v); else if (run) seatInfo(run, v); break;
      case 'choose': if (run && run.ui.onChoose) run.ui.onChoose(v); break;
      case 'skip': if (run) { run.skipWait = true; run.skipped = true; stopSay(); } break;
      case 'chip': if (run && run.ui.chips && run.ui.chips[+v]) insertText(run.ui.chips[+v][1]); break;
      case 'mic': toggleMic(); break;
      case 'wolfsend': {
        var inp = document.getElementById('wwwin');
        if (run && inp && inp.value.trim()) { var txt = inp.value.trim(); if (run.game.chat(run.humanId, txt)) { run.ui.wolfMsgs.push({ seat: run.game.player(run.humanId).seat, text: txt, day: run.game.state.day }); updateWolfMsgs(run); } inp.value = ''; }
        break;
      }
      case 'bench': openBench(); break;
      case 'btab': BENCH.tab = v; if (run) { openBench(); } break;
      case 'mark': if (run) { run.marks[b.getAttribute('data-id')] = v; persist(run); var box = document.getElementById('wwbench'); var st = box ? box.scrollTop : 0; if (box) { box.innerHTML = benchBody(run); box.scrollTop = st; } refreshSeats(run); } break;
      case 'menu': openMenu(); break;
      case 'mtgl': {
        var k3 = b.getAttribute('data-k');
        if (k3 === 'sfx') { SET.sfx = !SET.sfx; SFX.mute(!SET.sfx); saveSet(); }
        else if (k3 === 'god' && run) { run.godAfterDeath = !run.godAfterDeath; refreshAll(run); showFeed(run); persist(run); }
        else if (run) { run.cfg[k3] = !run.cfg[k3]; SET[k3] = run.cfg[k3]; saveSet(); if (!run.cfg[k3]) stopSay(); }
        else { SET[k3] = !SET[k3]; saveSet(); }
        b.classList.toggle('on'); b.setAttribute('aria-checked', b.classList.contains('on'));
        break;
      }
      case 'abandon': if (run) { stopRun(); ls(K.live, null); closeSheet(true); go('lobby'); toast('已放棄這局'); } break;
      case 'leave': if (run) { leaveGame(); } else go('lobby'); break;
      case 'myrole': if (run && run.humanId) roleSheet(run.game.player(run.humanId).role); break;
      case 'vmode': if (run) { if (v === 'seat' && !run.viewSeat) { openMenu(); toast('選一位角色，只看他知道的資訊'); break; } switchView(run, v, run.viewSeat); } break;
      case 'seatview': if (run) { closeSheet(); switchView(run, 'seat', v); } break;
      case 'speed': if (run) { run.speed = +v; refreshSpec(run); } break;
      case 'pause': if (run) { run.paused = !run.paused; refreshSpec(run); toast(run.paused ? '已暫停' : '繼續'); } break;
      case 'opskip': if (run && run.opSkip) run.opSkip(); break;
      case 'opgo': if (run && run.opGo) run.opGo(); break;
    }
  });
  root.addEventListener('input', function (ev) {
    var t = ev.target, run = S.run;
    if (t.getAttribute('data-a') === 'cred' && run) { run.cred[t.getAttribute('data-id')] = +t.value; var lab = t.parentNode.querySelector('.cr span:nth-child(2)'); if (lab) lab.textContent = '可信度 ' + t.value; persist(run); }
    else if (t.id === 'wwq') { BENCH.q = t.value; var box = document.getElementById('wwbench'); if (box && run) { box.innerHTML = benchBody(run); var q = document.getElementById('wwq'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } } }
    else if (t.id === 'wwnotes' && run) { run.notes = t.value; clearTimeout(run.noteT); run.noteT = setTimeout(function () { persist(run); }, 500); }
    else if (t.getAttribute('data-a') === 'vol') { SET.vol = t.value / 100; SFX.volume(SET.vol); saveSet(); }
  });
  root.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' && ev.target.id === 'wwwin') { ev.preventDefault(); var b = $('[data-a="wolfsend"]'); if (b) b.click(); }
    if (ev.key === 'Escape' && !sheetWrap.hidden) closeSheet();
  });
  function seatInfo(run, id) {
    var v = dispView(run), p = v.players.filter(function (x) { return x.id === id; })[0], real = run.game.player(id);
    var pf = run.profs[id];
    var body = '<div style="display:flex;gap:14px;align-items:center">' + avatar(real, 64, id === run.humanId) + '<div><b style="font:600 17px/1.3 var(--serif);letter-spacing:.1em">' + pad2(p.seat) + ' 號 · ' + esc(id === run.humanId ? '你' : p.name) + '</b><p class="ww-note" style="margin:4px 0 0">' + (p.alive ? '存活' : '已出局') + (p.sheriff ? ' · 警長' : '') + (p.role ? ' · ' + R[p.role].zh : ' · 身份未知') + (real.guest ? ' · 客座' : '') + '</p></div></div>';
    if (pf) {
      body += '<div class="ww-h2" style="margin:18px 0 8px"><b>公開遊戲風格</b><small>PLAY STYLE</small></div><div style="display:flex;flex-wrap:wrap;gap:6px">' + pf.top.map(function (s) { var st = AI.STYLES.filter(function (x) { return x.id === s; })[0]; return '<span class="ww-chip" title="' + esc(st.note) + '">' + st.zh + '</span>'; }).join('') + '</div>';
      body += '<div class="ww-h2" style="margin:18px 0 6px"><b>狼人殺能力值</b><small>' + AI.DIFFICULTY[pf.diff].zh + '難度</small></div><div class="ww-abil">' + AI.ABILITIES.map(function (a) { return '<p><span>' + a.zh + '</span><i><b style="width:' + pf.ab[a.id] + '%"></b></i><em>' + pf.ab[a.id] + '</em></p>'; }).join('') + '</div><p class="ww-note" style="margin-top:8px">能力值影響推理、發言與失誤率，不影響角色原本的人格，也不會讓 AI 看到更多資訊。</p>';
    }
    var sp = v.events.filter(function (e) { return e.type === 'speech' && e.actor === id && !e.pass; }).slice(-3);
    if (sp.length) body += '<div class="ww-h2" style="margin:18px 0 4px"><b>最近發言</b><small>RECENT</small></div>' + sp.map(function (e) { return '<div class="ww-tx"><div class="h">第 ' + e.day + ' 天</div><p>' + esc(e.text) + '</p></div>'; }).join('');
    openSheet(body, p.seat + ' 號', 'PLAYER');
  }
  function switchView(run, mode, seat) {
    run.viewMode = mode; run.viewSeat = seat || run.viewSeat;
    run.ui.feed = [];
    feedPush(run, '切換為' + (mode === 'god' ? '上帝視角：看見所有身份與夜間行動' : mode === 'seat' ? ' ' + run.game.player(run.viewSeat).seat + ' 號的視角：只看他知道的資訊' : '觀眾視角：只看公開資訊'), 'god');
    refreshAll(run); showFeed(run); persist(run);
  }
  function leaveGame() {
    var run = S.run;
    if (!run) { go('lobby'); return; }
    persist(run);
    stopRun();
    go('lobby');
    toast('對局已保存，可以從大廳繼續');
  }
  function resume() {
    var live = ls(K.live);
    if (!live || !live.cfg) { renderLobby(); return; }
    loadData().then(function () {
      try { launch(live.cfg, live.log || [], live.ui || {}); } catch (e) { console.error(e); ls(K.live, null); toast('無法續玩這局，已清除'); go('lobby'); }
    });
  }
  function quickStartSame(rec) {
    if (!rec) { quickStart(); return; }
    loadData().then(function () {
      var C = { boardId: rec.boardId, mode: 'play', diff: rec.diff, len: SET.len, host: rec.host || SET.host, anim: 'fast', seat: 0, rules: Object.assign({}, E.DEFAULT_RULES, rec.rules || SET.rules), tts: SET.tts, voices: SET.voices, cast: rec.players.filter(function (p) { return !p.human && !p.guest && p.charId; }).map(function (p) { return p.charId; }), castSalt: Math.random() };
      launch(newRun(C));
    });
  }
  // 根元素 overflow 隱藏但仍可能被程式捲動（focus、scrollIntoView）；永遠保持在原點
  [root, view].forEach(function (el) { el.addEventListener('scroll', function () { if (el.scrollLeft || el.scrollTop) { el.scrollLeft = 0; el.scrollTop = 0; } }); });
  window.addEventListener('resize', function () { if (S.run && S.screen === 'game') { layoutSeats(S.run); refreshSeats(S.run); } });
  document.addEventListener('visibilitychange', function () { if (document.hidden) stopSay(); });
  // 外殼把這個畫面收到背景時暫停對局，回來再繼續
  window.addEventListener('wos:park', function () { var r = S.run; stopSay(); if (r && !r.paused) { r.paused = true; r.autoPaused = true; } });
  window.addEventListener('wos:unpark', function () { var r = S.run; if (r && r.autoPaused) { r.paused = false; r.autoPaused = false; refreshSpec(r); } });

  // ---------- 開始 ----------
  function init() {
    var entry = '';
    try { entry = sessionStorage.getItem('warmth.werewolf.entry') || ''; sessionStorage.removeItem('warmth.werewolf.entry'); } catch (e) { /* 略過 */ }
    if (!entry && location.hash) entry = location.hash.slice(1);
    renderLobby();
    loadData().then(function () {
      if (entry === 'quick') quickStart();
      else if (entry === 'create') go('create');
      else if (entry === 'watch') go('create', { mode: 'watch' });
      else if (/^(roles|academy|history)$/.test(entry)) go(entry);
    });
  }
  // 自動化測試用的小介面（state 可以讀到整局資料，只給測試腳本使用；介面本身從不讀它）
  window.WWApp = { state: function () { return S; }, data: DATA, go: go, quickStart: quickStart, pace: function (k) { PACE = clamp(+k || 1, 0.05, 1); }, testRole: function (r) { S.testRole = r || null; } };
  init();
})();
