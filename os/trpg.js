/* 餘溫跑團大廳 WARMTH TRPG CLUB —— 畫面與遊玩（os/trpg.js）
 *
 * 五個分頁：大廳（冒險者公會）、探索（規則系統、擲骰、主題）、跑團（我的冒險、開新團）、書庫（模組書架）、我的（角色卡冊、履歷、日曆、設定）。
 * 遊玩：
 *   AI 主持：每一輪把「模組＋隊伍＋最近紀錄」交給 trpg-gm.js 組成提示詞，走 POST /api/ai/design（使用者自己的 AI 與額度）。
 *   書本模式：不用 AI，照模組的場景、調查點、出口與結局選項走（離線也能玩）。
 *   骰子一律由程式擲（trpg-rules.js），AI 只能要求檢定。
 * 線上戰役交給 Table.html。書本與原有 AI 單機團繼續使用當前裝置的存檔。
 * 劇透隔離：書庫、招募只用玩家版資料；主持人版要自己點開並確認；模組真相只進 AI 主持人的系統提示。
 * localStorage（每個身分各一份）：warmth.trpg.settings／cards／saves／mods／cal／stats
 */
(function () {
  'use strict';
  var W = window.WOS || { live: false, api: function () { return Promise.reject(new Error('offline')); }, back: function () { history.back(); } };
  var RU = window.TRPGRules, MO = window.TRPGModules, GM = window.TRPGGM, SCN = window.TRPGScenes || null;
  var root = document.getElementById('tr'); if (!root || !RU || !MO || !GM) return;
  var app = root.querySelector('.tr-app'), view = document.getElementById('trview'), nav = document.getElementById('trnav');
  var sheetWrap = document.getElementById('trsheet'), toastEl = document.getElementById('trtoast');

  // ═════════════════════ 小工具 ═════════════════════
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return v === undefined ? null : false; } }
  function $(sel, el) { return (el || root).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || root).querySelectorAll(sel)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function uid(p) { return (p || 'x') + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function hash(s) { s = String(s || ''); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  var tT = 0;
  function toast(msg, ms) { if (!msg) return; toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2200); }
  function ago(t) { var d = (Date.now() - t) / 1000; if (d < 60) return '剛剛'; if (d < 3600) return Math.floor(d / 60) + ' 分鐘前'; if (d < 86400) return Math.floor(d / 3600) + ' 小時前'; return Math.floor(d / 86400) + ' 天前'; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }

  // ═════════════════════ AI 連線狀態 ═════════════════════
  // AI 主持人要兩件事都成立才會真的用 AI 寫：從餘溫裡打開（W.live），而且「我的 → 連線與服務 → AI 設定」選了真的模型（不是示範模式）。
  // 和桌遊俱樂部、論壇一樣先問 /api/providers；沒連上就明白說出來，不偷偷改成書本模式。
  // state：unknown 確認中｜ai 已連上｜demo 還沒設定 AI｜offline 單獨打開的頁面｜err 確認不到
  var AIE = { state: W.live ? 'unknown' : 'offline', model: '', job: null };
  var AI_MSG = {
    offline: '現在是單獨打開的頁面，連不上 AI。要從餘溫主畫面打開跑團大廳，AI 主持人才能用。',
    demo: '還沒設定 AI（示範模式）。到「我的 → 連線與服務 → AI 設定」選一個模型，主持人才會用 AI 寫。',
    err: '確認不到你的 AI 設定，等一下再試一次。',
    unknown: '正在確認 AI 設定……'
  };
  function aiOk() { return AIE.state === 'ai'; }
  function aiCheck(force) {
    if (!W.live) { AIE.state = 'offline'; return Promise.resolve(AIE); }
    if (AIE.job) return AIE.job;
    if (!force && AIE.state !== 'unknown') return Promise.resolve(AIE);
    AIE.job = Promise.resolve().then(function () { return W.api('/api/providers'); }).then(function (r) {
      var a = r && r.active;
      AIE.model = String((a && a.model) || '').slice(0, 48);
      AIE.state = a && a.provider && a.provider !== 'mock' ? 'ai' : 'demo';
    }, function () { AIE.state = 'err'; }).then(function () { AIE.job = null; aiPaint(); return AIE; });
    return AIE.job;
  }
  function aiSetup() {
    if (W.live && typeof W.go === 'function') { W.go('AI.html'); return; }
    toast(AI_MSG.offline, 3600);
  }
  /** 後端或網路的錯誤 → 看得懂的一句話；set＝要到 AI 設定才修得好 */
  function aiErr(e) {
    var d = (e && e.data) || {}, raw = String((e && e.message) || '').trim(), st = +d.status || 0;
    if (raw === 'offline' || !W.live) return { msg: AI_MSG.offline, set: false };
    if (d.why === 'timeout' || /timeout|abort|逾時/i.test(raw)) return { msg: '主持人想太久了，這次沒有寫完。再試一次；一直這樣的話，到 AI 設定換一個快一點的模型。', set: false };
    if (d.why === 'net') return { msg: '連不上模型供應商。請檢查網路，再試一次。', set: false };
    if (st === 401 || st === 403) return { msg: '金鑰不對、過期，或沒有使用這個模型的權限。請到 AI 設定重新貼一次金鑰。', set: true };
    if (st === 402 || /quota|balance|credit|billing|insufficient|額度|餘額|余额|欠費|欠费/i.test(raw)) return { msg: '模型供應商說額度用完了。請到供應商後台確認餘額，或換一把金鑰。', set: true };
    if (st === 404) return { msg: '供應商找不到這個模型。請到 AI 設定確認模型名稱。', set: true };
    if (st === 429) return { msg: '供應商說請求太頻繁，等幾秒再試一次。', set: false };
    if (st >= 500) return { msg: '模型供應商現在不太穩定，等一下再試一次。', set: false };
    return { msg: raw ? '主持人沒有回應：' + raw.slice(0, 80) : '主持人沒有回應', set: false };
  }
  /** 設定頁或主持人狀態用的一行說明 */
  function aiLine() {
    var st = AIE.state;
    if (st === 'ai') return '<p class="tr-aist ok"><i></i><span>已連上 AI' + (AIE.model ? '<em>' + esc(AIE.model) + '</em>' : '') + '<small>主持人用你在「AI 設定」選的模型寫，會用到你自己的額度</small></span></p>';
    if (st === 'unknown') return '<p class="tr-aist wait"><i></i><span>' + AI_MSG.unknown + '</span></p>';
    var btn = st === 'demo' ? '<button class="tr-btn sm" data-a="aisetup">去 AI 設定</button>' : st === 'err' ? '<button class="tr-btn sm" data-a="airecheck">再確認一次</button>' : '';
    return '<p class="tr-aist warn"><i></i><span>' + (st === 'demo' ? '還沒設定 AI' : st === 'err' ? '確認不到 AI 設定' : '沒有連上 AI') + '<small>' + AI_MSG[st] + '</small></span>' + btn + '</p>';
  }
  /** 狀態變了：開團畫面、創作工坊、遊戲上方的主持人燈跟著更新 */
  function aiPaint() {
    if (S.screen === 'setup' && SU) {
      if (SU.gm === 'ai' && !aiOk() && AIE.state !== 'unknown' && !SU.gmPicked) SU.gm = 'book';
      else if (SU.gm === 'book' && aiOk() && !SU.gmPicked && SU.mode !== 'watch') SU.gm = 'ai';
      SCREENS.setup(); return;
    }
    $$('[data-ailine]').forEach(function (el) { el.innerHTML = aiLine(); });
    if (G) paintGM();
  }

  // ═════════════════════ 圖示（線條） ═════════════════════
  var IC = {
    hall: '<path d="M4 21V10l8-6 8 6v11"/><path d="M9 21v-6a3 3 0 0 1 6 0v6"/><path d="M2 21h20"/>',
    explore: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    dice: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
    shelf: '<path d="M4 4v16M8 4v16M4 4h4M4 20h4"/><path d="m12 5 3.5-1 4 15.5-3.5 1z"/><path d="M2 21h20"/>',
    me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.2-4.2 4.3-6 8-6s6.8 1.8 8 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
    users: '<circle cx="9" cy="8" r="3.4"/><path d="M2.5 20c.8-3.6 3.3-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.6a3.4 3.4 0 0 1 0 6.8M18 14.8c2 .7 3.3 2.4 3.6 5.2"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
    card: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="11" r="2.5"/><path d="M5.5 17c.6-1.8 1.9-2.7 3.5-2.7s2.9.9 3.5 2.7M15 9h3.5M15 13h3.5"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    cal: '<rect x="3.5" y="5" width="17" height="16" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    quill: '<path d="M20 4c-6 1-11 5-13 12l-2 4"/><path d="M20 4c0 6-4 11-10 12"/><path d="M9 12h5"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6"/>',
    back: '<path d="m15 5-7 7 7 7"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M21.5 12h-3M5.5 12h-3M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1M18.7 18.7l-2.1-2.1M7.4 7.4 5.3 5.3"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', scroll: '<path d="M7 4h11a2 2 0 0 1 2 2v1h-4"/><path d="M16 7v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1h10"/><path d="M7 4a2 2 0 0 0-2 2v11M9 9h4M9 13h4"/>',
    log: '<path d="M5 4h14v16H5z"/><path d="M8 8h8M8 12h8M8 16h5"/>', play: '<path d="M7 4.5v15l12-7.5z"/>', trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>', down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', up: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', check: '<path d="m5 12 5 5 9-10"/>', eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18c1.3 0 1.8-1 1.4-2-.5-1.2.3-2.5 1.6-2.5H17a4 4 0 0 0 4-4C21 7 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2" fill="currentColor"/><circle cx="10" cy="7" r="1.2" fill="currentColor"/><circle cx="15" cy="7.5" r="1.2" fill="currentColor"/>',
    map: '<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>', send: '<path d="M4 12 20 4l-6 16-3-7z"/>', star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    door: '<path d="M5 21V4h11v17"/><path d="M16 6h3v15"/><circle cx="13" cy="13" r=".9" fill="currentColor"/><path d="M3 21h18"/>', mag: '<circle cx="10" cy="10" r="5.5"/><path d="m14 14 6 6"/>',
    alert: '<path d="M12 3.5 2.8 19.5h18.4z"/><path d="M12 10v4.5"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>', globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>', refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    sound: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16 9a4 4 0 0 1 0 6"/>', mute: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="m17 10 4 4M21 10l-4 4"/>', wand: '<path d="m4 20 11-11M14 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM19 11l.6 1.4L21 13l-1.4.6L19 15l-.6-1.4L17 13l1.4-.6z"/>'
  };
  function ic(n) { var d = IC[n]; return d ? '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>' : ''; }
  // 封面與舞台用的圖案（64×64）
  var MOTIF = {
    clock: '<circle cx="32" cy="32" r="24"/><circle cx="32" cy="32" r="20" stroke-dasharray="1 9.2"/><path d="M32 18v14l9 6"/><circle cx="32" cy="32" r="2" fill="currentColor"/>',
    umbrella: '<path d="M8 30a24 22 0 0 1 48 0c-4-3-8-3-12 0-4-3-8-3-12 0-4-3-8-3-12 0-4-3-8-3-12 0z"/><path d="M32 30v20a5 5 0 0 1-10 0"/><path d="M32 8v-2"/>',
    book: '<path d="M32 16c-6-4-14-5-22-4v36c8-1 16 0 22 4 6-4 14-5 22-4V12c-8-1-16 0-22 4z"/><path d="M32 16v36M16 22c3 0 7 1 10 2M16 30c3 0 7 1 10 2M38 24c3-1 7-2 10-2M38 32c3-1 7-2 10-2"/>',
    gear: '<circle cx="32" cy="32" r="8"/><path d="M32 10v7M32 47v7M10 32h7M47 32h7M16.4 16.4l5 5M42.6 42.6l5 5M16.4 47.6l5-5M42.6 21.4l5-5"/><circle cx="32" cy="32" r="16"/>',
    watch: '<circle cx="32" cy="36" r="18"/><path d="M32 18v-6M28 12h8M32 26v10l6 4"/><path d="M46 22l4-4"/>',
    bell: '<path d="M18 44c2-4 2-10 2-16a12 12 0 0 1 24 0c0 6 0 12 2 16z"/><path d="M14 44h36M28 50a4 4 0 0 0 8 0M32 12v4"/>',
    rabbit: '<path d="M24 30c-4-10-5-20-1-22s7 10 8 20M40 30c4-10 5-20 1-22s-7 10-8 20"/><ellipse cx="32" cy="40" rx="13" ry="12"/><circle cx="27" cy="38" r="1.5" fill="currentColor"/><circle cx="37" cy="38" r="1.5" fill="currentColor"/><path d="M30 44q2 2 4 0"/>',
    teacup: '<path d="M12 26h34v6a17 17 0 0 1-34 0z"/><path d="M46 30h3a6 6 0 0 1 0 12h-5"/><path d="M8 52h42"/><path d="M24 20c0-3 3-3 3-6M32 20c0-3 3-3 3-6"/>',
    rose: '<path d="M32 30c-8 0-12-6-10-12 4 0 6 2 6 2 0-4 2-8 4-8s4 4 4 8c0 0 2-2 6-2 2 6-2 12-10 12z"/><path d="M32 30v24M32 42c-4-4-10-4-12-2 2 4 8 5 12 2zM32 46c4-4 10-4 12-2-2 4-8 5-12 2z"/>',
    chair: '<path d="M20 8h24v26H20zM18 34h28v6H18zM20 40v16M44 40v16M20 48h24"/><path d="M26 14h12M26 20h12M26 26h12"/>',
    key: '<circle cx="20" cy="32" r="9"/><path d="M29 32h26M47 32v8M53 32v6"/>',
    moon: '<path d="M42 12a20 20 0 1 0 10 30 16 16 0 0 1-10-30z"/><path d="M48 14l1.5 3 3 1.5-3 1.5L48 23l-1.5-3-3-1.5 3-1.5z"/>',
    candle: '<path d="M26 28h12v26H26z"/><path d="M32 28v-4"/><path d="M32 8c4 5 5 9 0 14-5-5-4-9 0-14z"/><path d="M20 54h24"/>',
    star: '<path d="m32 8 6.8 14 15.2 2.2-11 10.7 2.6 15.1L32 42.9 18.4 50l2.6-15.1-11-10.7L25.2 22z"/>',
    sword: '<path d="M44 8h12v12L30 46l-8-8z"/><path d="M18 38l8 8M14 50l8-8M10 54l4-4"/>',
    mask: '<path d="M10 22c8-6 36-6 44 0 0 16-8 28-22 28S10 38 10 22z"/><path d="M20 30c3-3 7-3 9 0M35 30c3-3 7-3 9 0M26 40q6 4 12 0"/>',
    door: '<path d="M16 56V12a16 16 0 0 1 32 0v44"/><path d="M10 56h44"/><circle cx="40" cy="36" r="2" fill="currentColor"/>',
    quill: '<path d="M52 8C34 10 22 22 16 44l-4 10"/><path d="M52 8c0 16-12 30-30 32"/><path d="M24 30h12"/>',
    ticket: '<path d="M8 20h48v8a4 4 0 0 0 0 8v8H8v-8a4 4 0 0 0 0-8z"/><path d="M22 20v24" stroke-dasharray="2 3"/><path d="M30 28h18M30 36h12"/>',
    train: '<rect x="14" y="8" width="36" height="40" rx="8"/><path d="M14 30h36M22 16h20v10H22z"/><circle cx="22" cy="40" r="2.5"/><circle cx="42" cy="40" r="2.5"/><path d="M20 48l-6 8M44 48l6 8M18 54h28"/>',
    letter: '<rect x="8" y="16" width="48" height="32" rx="3"/><path d="m8 18 24 18 24-18"/>'
  };
  function motif(n, cls) { var d = MOTIF[n] || MOTIF.book; return '<svg class="' + (cls || 'tr-motif') + '" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
  function crest() {
    return '<svg class="tr-crest" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M32 4 54 12v18c0 15-9 25-22 30C19 55 10 45 10 30V12z"/><path d="M32 22c-4-3-9-3-13-2v18c4-1 9 0 13 2 4-2 9-3 13-2V20c-4-1-9-1-13 2z"/><path d="M32 22v18"/><circle cx="32" cy="48" r="2.5"/><path d="M32 50.5v3"/></svg>';
  }
  function cover(m, cls, style) {
    var c = m.cover || {}, src = m.source === 'original' ? 'WARMTH' : m.source === 'ai' ? 'AI' : m.source === 'import' ? 'IMPORT' : 'CUSTOM';
    var sc0 = (Array.isArray(m.scenes) && m.scenes[0]) || {}, art = c.art || sc0.art, A = null;
    if (SCN && art) { var o = artOpts({ id: 'cover', art: art, mood: c.mood || sc0.mood, sign: sc0.sign, signSub: sc0.signSub, figure: sc0.figure, time: sc0.time, focus: true }, m); A = SCN.render(art, o); }
    return '<div class="tr-cover ' + (cls || '') + '" style="--h:' + (c.hue || 150) + (style ? ';' + style : '') + '"' + (A ? ' data-art' : '') + '>' + (A ? '<div class="tr-cover-art">' + uniq(A.back) + '</div>' : '') + motif(c.motif) + '<span class="tr-src">' + src + '</span><span class="tr-ct">' + esc(m.title) + '</span></div>';
  }
  function avatar(c, cls) {
    var nm = (c && c.name) || '?', src = c && c.avatar;
    if (src && /^(https?:|data:image\/|\/(?!\/)|\.\.?\/)/.test(src)) return '<span class="tr-av ' + (cls || '') + '"><img src="' + esc(src) + '" alt="" loading="lazy" decoding="async" draggable="false"></span>';
    return '<span class="tr-av ' + (cls || '') + '" style="--h:' + ((c && c.hue != null) ? c.hue : hash(nm) % 360) + '"><b>' + esc(nm.charAt(0)) + '</b></span>';
  }
  function sprite(n, on) {
    return '<div class="tr-sprite' + (on ? ' on' : '') + '" data-npc="' + esc(n.id) + '">' + (SCN ? SCN.bust(n) : '') + '<span>' + esc(n.name) + '</span></div>';
  }
  // 場景圖：每次放進畫面都換一組 id，免得同一張圖出現兩次時漸層互相搶
  var UQ = 0;
  function uniq(svg) { var p = 'u' + (++UQ).toString(36) + 'x'; return String(svg || '').replace(/\btsc/g, p); }
  var MOOD_DEF = { train: 'night', platform: 'fog', window: 'night' };
  function artOpts(sc, mod) { return { mood: sc.mood || MOOD_DEF[sc.art] || 'night', seed: (hash((mod ? mod.id : '') + '/' + (sc.id || '')) % 997) + 1, sign: sc.sign, signSub: sc.signSub, figure: sc.figure, time: sc.time, focus: sc.focus }; }

  // ═════════════════════ 設定與主題 ═════════════════════
  var THEMES = [
    { id: 'library', zh: '古典秘藏圖書館', note: '墨綠、胡桃木、黃銅、羊皮紙', sw: ['#202B25', '#49362C', '#B39A6D', '#E9DFC8'] },
    { id: 'tavern', zh: '冒險者酒館', note: '炭火、琥珀、麥酒色', sw: ['#241710', '#5A3A24', '#E0A75E', '#F3E3C3'] },
    { id: 'office', zh: '秘聞調查事務所', note: '黑白電影、雨夜、紅墨水', sw: ['#16181D', '#3A3029', '#C9B27C', '#8C2F39'] },
    { id: 'tower', zh: '星象觀測塔', note: '深藍星空、銀紫儀器', sw: ['#0E1330', '#2A2F66', '#C8B6FF', '#E6E9FF'] },
    { id: 'cyber', zh: '賽博跑團俱樂部', note: '霓虹青、桃紅、掃描線', sw: ['#0A0F14', '#13303A', '#29F0D0', '#FF3DAA'] },
    { id: 'rabbit', zh: '白兔秘密茶會', note: '蕾絲、玫瑰、白瓷', sw: ['#F6EEF0', '#E8D3D9', '#C79A6B', '#D77A97'] }
  ];
  var SET_DEF = { theme: 'library', sfx: true, amb: false, speed: 'mid', size: 'mid', still: false, fx: 'std', hots: true, style: 'gentle', lines: [], veils: [] };
  var SET = Object.assign({}, SET_DEF, ls('warmth.trpg.settings') || {});
  function saveSet() { ls('warmth.trpg.settings', SET); applySet(); }
  function applySet() {
    if (!THEMES.some(function (t) { return t.id === SET.theme; })) SET.theme = 'library';
    root.setAttribute('data-theme', SET.theme);
    root.classList.toggle('tr-small', SET.size === 'small'); root.classList.toggle('tr-big', SET.size === 'big');
    root.classList.toggle('tr-still', !!SET.still);
    if (['soft', 'std', 'strong'].indexOf(SET.fx) < 0) SET.fx = 'std';
    root.setAttribute('data-fx', SET.fx); root.classList.toggle('tr-nohots', SET.hots === false);
    if (G) { paintEro(); paintFlick(); }
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', THEMES.filter(function (t) { return t.id === SET.theme; })[0].sw[0]);
    SND.amb(!!SET.amb);
  }

  // ═════════════════════ 聲音（WebAudio 合成；沒有任何音檔） ═════════════════════
  var SND = (function () {
    var ctx = null, master = null, ambNode = null, ambOn = false, ambTimer = 0;
    function ac() {
      if (ctx) return ctx;
      try { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination); } catch (e) { ctx = null; }
      return ctx;
    }
    function unlock() { var c = ac(); if (c && c.state === 'suspended') c.resume(); if (ambOn && !ambNode) startAmb(); }
    function noise(dur, f, q, vol, t0) {
      var c = ac(); if (!c) return; t0 = t0 || c.currentTime;
      var n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      var s = c.createBufferSource(); s.buffer = b; var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q || 1;
      var g = c.createGain(); g.gain.value = vol; s.connect(bp); bp.connect(g); g.connect(master); s.start(t0);
    }
    function tone(freq, dur, type, vol, t0) {
      var c = ac(); if (!c) return; t0 = t0 || c.currentTime;
      var o = c.createOscillator(), g = c.createGain(); o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
    }
    function play(name) {
      if (!SET.sfx) return; var c = ac(); if (!c) return; var t = c.currentTime;
      if (name === 'dice') { for (var k = 0; k < 7; k++) noise(0.05, 1800 + Math.random() * 1600, 3, 0.35 * (1 - k / 8), t + k * (0.07 + Math.random() * 0.05)); }
      else if (name === 'page') noise(0.35, 2600, 0.6, 0.18, t);
      else if (name === 'clue') { tone(880, 0.5, 'triangle', 0.14, t); tone(1320, 0.6, 'sine', 0.1, t + 0.09); }
      else if (name === 'full') { tone(523, 0.4, 'triangle', 0.16, t); tone(659, 0.4, 'triangle', 0.14, t + 0.1); tone(784, 0.7, 'triangle', 0.14, t + 0.2); }
      else if (name === 'cost') { tone(523, 0.35, 'triangle', 0.14, t); tone(587, 0.5, 'triangle', 0.12, t + 0.12); }
      else if (name === 'miss') { tone(330, 0.5, 'sine', 0.16, t); tone(247, 0.7, 'sine', 0.14, t + 0.14); }
      else if (name === 'tap') tone(1200, 0.06, 'sine', 0.05, t);
      else if (name === 'scene') { tone(392, 1.2, 'sine', 0.08, t); tone(587, 1.4, 'sine', 0.06, t + 0.2); }
      else if (name === 'end') { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.9, 'triangle', 0.12, t + i * 0.16); }); }
    }
    // 環境音：依主題換（雨聲、爐火、雨夜、星空嗡鳴、機房低鳴、八音盒）
    function startAmb() {
      var c = ac(); if (!c || ambNode) return;
      var th = SET.theme, g = c.createGain(); g.gain.value = 0; g.connect(master); g.gain.linearRampToValueAtTime(0.5, c.currentTime + 2);
      ambNode = { g: g, src: [] };
      if (th === 'library' || th === 'office' || th === 'tavern') {
        var n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        var s = c.createBufferSource(); s.buffer = b; s.loop = true; var f = c.createBiquadFilter(); f.type = th === 'tavern' ? 'lowpass' : 'bandpass'; f.frequency.value = th === 'tavern' ? 500 : 1400; f.Q.value = 0.4;
        var gg = c.createGain(); gg.gain.value = th === 'tavern' ? 0.05 : 0.07; s.connect(f); f.connect(gg); gg.connect(g); s.start(); ambNode.src.push(s);
        if (th === 'tavern') ambTimer = setInterval(function () { if (Math.random() < 0.6) noise(0.03, 3000 + Math.random() * 2000, 4, 0.12); }, 380);
      } else if (th === 'tower' || th === 'cyber') {
        [th === 'cyber' ? 55 : 110, th === 'cyber' ? 55.4 : 164.8].forEach(function (fq) { var o = c.createOscillator(), og = c.createGain(); o.type = 'sine'; o.frequency.value = fq; og.gain.value = 0.04; o.connect(og); og.connect(g); o.start(); ambNode.src.push(o); });
      }
      if (th === 'rabbit' || th === 'tower') {
        var scale = [523, 587, 659, 784, 880, 1047];
        ambTimer = setInterval(function () { if (Math.random() < 0.55 && ctx) tone(pick(scale), 1.4, 'sine', th === 'rabbit' ? 0.05 : 0.03); }, 900);
      }
    }
    function stopAmb() { clearInterval(ambTimer); ambTimer = 0; if (!ambNode) return; var n = ambNode; ambNode = null; try { n.g.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6); setTimeout(function () { n.src.forEach(function (s) { try { s.stop(); } catch (e) { /* 略過 */ } }); n.g.disconnect(); }, 700); } catch (e) { /* 略過 */ } }
    function amb(on) { ambOn = on; stopAmb(); if (on && ctx) startAmb(); }
    function pause(p) { if (!ctx) return; try { if (p) ctx.suspend(); else ctx.resume(); } catch (e) { /* 略過 */ } }
    return { play: play, unlock: unlock, amb: amb, pause: pause };
  })();
  document.addEventListener('pointerdown', function () { SND.unlock(); }, true);

  // ═════════════════════ 資料 ═════════════════════
  var CARDS = (ls('warmth.trpg.cards') || []).map(function (c) { return RU.cleanCard(c); });
  var SAVES = ls('warmth.trpg.saves') || [];
  var MODS = [];
  // The paired TABLE workshop can be on top of this parked frame. Always
  // re-read before a change and never replace unreadable data with [].
  function moduleRows() {
    var raw = localStorage.getItem('warmth.trpg.mods'), rows = raw == null ? [] : JSON.parse(raw);
    if (!Array.isArray(rows)) throw new Error('模組書庫無法讀取');
    return rows;
  }
  function reloadModules() {
    try {
      MODS = moduleRows().map(function (m) { return m && MO.clean(m, m.source).mod; }).filter(Boolean);
    } catch (e) { /* 保留畫面原有項目 */ }
  }
  reloadModules();
  var CAL = ls('warmth.trpg.cal') || [];
  var ST = Object.assign({ sessions: 0, finished: 0, rolls: 0, crits: 0, fumbles: 0, clues: 0, aiTurns: 0, endings: {}, ach: {} }, ls('warmth.trpg.stats') || {});
  function saveCards() { ls('warmth.trpg.cards', CARDS); }
  function saveMods(add, drop) {
    try {
      if (W.isCurrentProfile && !W.isCurrentProfile()) throw new Error();
      var rows = moduleRows();
      if (add) {
        if (MO.get(add.id) || rows.some(function (x) { return x && x.id === add.id; })) add.id = uid('im');
        rows.unshift(add);
      } else if (drop) rows = rows.filter(function (x) { return !x || x.id !== drop; });
      if (!ls('warmth.trpg.mods', rows)) throw new Error();
      reloadModules();
      return true;
    } catch (e) { toast('模組書庫無法更新，請檢查儲存空間或重新開啟。'); return false; }
  }
  function saveCal() { ls('warmth.trpg.cal', CAL); }
  function saveSt() { ls('warmth.trpg.stats', ST); }
  function saveSaves() {
    SAVES.sort(function (a, b) { return b.updated - a.updated; });
    SAVES = SAVES.slice(0, 16);
    if (!ls('warmth.trpg.saves', SAVES)) { SAVES.forEach(function (s) { s.log = s.log.slice(-60); }); ls('warmth.trpg.saves', SAVES); }
  }
  function allMods() { return MO.LIST.concat(MODS); }
  function modById(id, sess) { if (sess && sess.mod) return sess.mod; return MO.get(id) || MODS.filter(function (m) { return m.id === id; })[0] || null; }

  // 預設角色（原創）：第一次來可以直接用
  var PREGENS = [
    { id: 'pg-yu', kind: 'pc', name: '林羽', title: '夜間圖書館志工', look: '圓框眼鏡、帆布書包，口袋裡永遠有一支鉛筆。', persona: '安靜、細心，遇到謎題會忍不住想解開。', background: '白天是大學生，晚上在圖書館打工整理舊書。', attrs: { body: 0, grace: 0, wit: 2, heart: 1 }, tags: ['圖書分類', '過目不忘'], items: ['手電筒', '筆記本'], hue: 150 },
    { id: 'pg-cheng', kind: 'pc', name: '阿澄', title: '流浪樂手', look: '背著舊吉他，圍巾是手織的。', persona: '樂天、愛說話，很會讀空氣。', background: '在每個城市的街角演奏，收集陌生人的故事。', attrs: { body: 0, grace: 1, wit: 0, heart: 2 }, tags: ['口琴', '讀空氣'], items: ['吉他', '一袋硬幣'], hue: 25 },
    { id: 'pg-han', kind: 'pc', name: '老韓', title: '退休郵差', look: '灰白鬍子，騎一台綠色腳踏車。', persona: '話少、可靠，什麼都能修。', background: '送了三十年的信，認得城裡每一條巷子。', attrs: { body: 2, grace: 0, wit: 1, heart: 0 }, tags: ['認路', '修東西'], items: ['工具包', '舊郵差包'], hue: 95 },
    { id: 'pg-lulu', kind: 'pc', name: '露露', title: '見習魔女', look: '尖帽子有點大，肩上停著一隻麻雀。', persona: '好奇心旺盛、有點冒失。', background: '還在學習的魔女，最拿手的是和小動物說話。', attrs: { body: 0, grace: 1, wit: 1, heart: 1 }, tags: ['小咒語', '和動物說話'], items: ['掃帚', '藥草袋'], hue: 280 },
    { id: 'pg-byakuya', kind: 'ai', name: '白夜', title: '偵探見習生', look: '黑色風衣、銀色懷錶鍊。', persona: '冷靜、毒舌但可靠，嘴上嫌麻煩手卻先動。', background: '偵探事務所的見習生，想證明自己。', goal: '想親手解開一個大案子。', secret: '其實很怕黑。', attrs: { body: 0, grace: 1, wit: 2, heart: 0 }, tags: ['推理', '撬鎖'], items: ['放大鏡'], hue: 230 },
    { id: 'pg-momo', kind: 'ai', name: '桃桃', title: '甜點師', look: '粉色圍裙、頭上別著草莓髮夾。', persona: '元氣、愛吃、對每個人都很溫柔。', background: '開了一間小甜點店，喜歡收集各地的食譜。', goal: '想找到一份失傳的食譜。', secret: '曾經和最重要的朋友失去聯絡。', attrs: { body: 1, grace: 0, wit: 0, heart: 2 }, tags: ['烘焙', '安撫人心'], items: ['手作餅乾'], hue: 345 }
  ].map(function (c) { return RU.cleanCard(c); });
  function cardById(id) { return CARDS.filter(function (c) { return c.id === id; })[0] || PREGENS.filter(function (c) { return c.id === id; })[0] || CHARS.filter(function (c) { return c.id === id; })[0] || null; }

  // 餘溫裡的角色（AI 隊友）
  var CHARS = [], charsLoaded = false;
  function loadChars() {
    if (charsLoaded) return Promise.resolve(CHARS);
    return W.api('/api/characters').then(function (r) {
      var list = Array.isArray(r) ? r : (r && (r.characters || r.items || r.list)) || [];
      CHARS = list.filter(function (c) { return c && c.id && c.name && c.kind !== 'npc'; }).slice(0, 60).map(charCard);
    }).catch(function () { CHARS = []; }).then(function () { charsLoaded = true; return CHARS; });
  }
  function charCard(c) {
    var d = c.data || {}, txt = [d.persona, d.personality, d.identity, c.desc].filter(Boolean).join(' ');
    var h = hash(c.id), ids = ['body', 'grace', 'wit', 'heart'], attrs = { body: 0, grace: 0, wit: 0, heart: 0 };
    // 從人設文字猜一個擅長的方向（只影響屬性分配）
    var main = /偵探|推理|學者|研究|醫生|理性|聰明|分析/.test(txt) ? 'wit' : /溫柔|治癒|體貼|開朗|元氣|善良/.test(txt) ? 'heart' : /騎士|戰士|運動|強壯|保鑣|格鬥/.test(txt) ? 'body' : /敏捷|忍者|小偷|貓|靈活/.test(txt) ? 'grace' : ids[h % 4];
    attrs[main] = 2; attrs[ids[(ids.indexOf(main) + 1 + (h >> 3) % 3) % 4]] = 1;
    return RU.cleanCard({ id: 'ch-' + c.id, kind: 'ai', name: String(c.name).slice(0, 16), title: '餘溫的角色', persona: txt.slice(0, 200), attrs: attrs, avatar: typeof c.avatar === 'string' ? c.avatar : '', hue: h % 360, charId: String(c.id), tags: [] });
  }

  // ═════════════════════ 成就 ═════════════════════
  var ACH = [
    { id: 'first', zh: '第一場冒險', note: '完成第一場跑團' },
    { id: 'best', zh: '最好的結局', note: '達成一個模組的真結局' },
    { id: 'crit', zh: '奇蹟', note: '擲出兩顆 6' },
    { id: 'fumble', zh: '險境', note: '擲出兩顆 1（也是一種紀念）' },
    { id: 'clues', zh: '一個都沒漏', note: '一場冒險找齊全部線索' },
    { id: 'collector', zh: '結局收藏家', note: '收集同一個模組的所有結局' },
    { id: 'watcher', zh: '觀眾席', note: '看完一場全 AI 演出' },
    { id: 'author', zh: '角色設計師', note: '建立第一張角色卡' },
    { id: 'improv', zh: '即興大師', note: '完成一場 AI 即興冒險' }
  ];
  function achieve(id) { if (ST.ach[id]) return; ST.ach[id] = Date.now(); saveSt(); var a = ACH.filter(function (x) { return x.id === id; })[0]; if (a) setTimeout(function () { toast('解鎖成就：' + a.zh); }, 600); }
  function rankOf(n) { return n >= 30 ? '傳說冒險者' : n >= 15 ? '金級冒險者' : n >= 6 ? '銀級冒險者' : n >= 2 ? '銅級冒險者' : '見習冒險者'; }

  // ═════════════════════ 導覽 ═════════════════════
  var S = { tab: 'hall', screen: 'hall', arg: null, pick: false, spoil: {} };
  var TABS = [['hall', '大廳', 'hall'], ['explore', '探索', 'explore'], ['runs', '跑團', 'dice'], ['shelf', '書庫', 'shelf'], ['me', '我的', 'me']];
  function renderNav() { nav.innerHTML = TABS.map(function (t) { return '<button data-tab="' + t[0] + '" class="' + (S.tab === t[0] ? 'on' : '') + '" aria-label="' + t[1] + '">' + ic(t[2]) + '<span>' + t[1] + '</span></button>'; }).join(''); }
  function page(html, full) {
    app.classList.toggle('full', !!full);
    view.innerHTML = full ? html : '<div class="tr-page in"><div class="tr-wrap">' + html + '</div></div>';
    renderNav();
  }
  function top(title, en, right, noBack) { return '<header class="tr-top">' + (noBack ? '' : '<button class="tr-ib" data-a="back" aria-label="返回">' + ic('back') + '</button>') + '<h2>' + (en ? '<small>' + esc(en) + '</small>' : '') + esc(title) + '</h2>' + (right || '') + '</header>'; }
  var SCREENS = {};
  var PARENT = { module: 'shelf', setup: 'runs', cards: 'me', card: 'cards', calendar: 'me', record: 'me', rules: 'explore', themes: 'explore', dice: 'explore', workshop: 'hall', online: 'explore', end: 'runs' };
  function go(screen, arg, keepTab) {
    if (screen === 'modules') { W.go('Modules.html'); return; }
    if (screen === 'online') { W.go('Table.html'); return; }
    if (G && screen !== 'game') leaveGame();
    S.screen = screen; S.arg = arg;
    if (!keepTab && TABS.some(function (t) { return t[0] === screen; })) S.tab = screen;
    (SCREENS[screen] || SCREENS.hall)(arg);
  }
  function back() {
    if (S.screen === 'game') { menuSheet(); return; }
    if (S.screen === 'card' && S.arg && S.arg.from === 'setup') { go('setup', S.setupMod, true); return; }
    var p = PARENT[S.screen];
    if (p) { go(p === 'cards' ? 'cards' : p, null, true); return; }
    if (S.screen !== 'hall') { go('hall'); return; }
    W.back();
  }

  // ═════════════════════ 大廳 ═════════════════════
  SCREENS.hall = function () {
    var h = '<div class="tr-hall"><div>';
    h += '<section class="tr-hero"><span class="tr-hero-glow" aria-hidden="true"></span>' + crest() + '<h1>WARMTH TRPG CLUB</h1><h2>冒險者公會</h2><p>' + esc(greet()) + '</p></section>';
    var Q = [['setup', '創建跑團', 'plus', ''], ['online', '好友戰役', 'users', 'TABLE'], ['shelf', '模組書庫', 'shelf', ''], ['cards', '角色卡冊', 'card', ''], ['ai', 'AI 專屬團', 'spark', '', 'hi'], ['calendar', '跑團日曆', 'cal', ''], ['workshop', '創作工坊', 'quill', ''], ['record', '冒險履歷', 'trophy', '']];
    h += '<nav class="tr-quick">' + Q.map(function (q) { return '<button class="tr-qb ' + (q[4] || '') + '" data-q="' + q[0] + '">' + ic(q[2]) + '<span>' + q[1] + '</span>' + (q[3] ? '<small>' + q[3] + '</small>' : '') + '</button>'; }).join('') + '</nav>';
    var live = SAVES.filter(function (s) { return !s.ended; });
    h += '<h3 class="tr-h3">我的冒險<small>Campaigns</small>' + (live.length ? '<button class="tr-more" data-tab="runs">全部</button>' : '') + '</h3>';
    h += live.length ? '<div class="tr-runs">' + live.slice(0, 8).map(runCard).join('') + '</div>' : '<div class="tr-empty">' + ic('map') + '還沒有進行中的冒險。<br><button class="tr-btn pri sm" data-a="quick" style="margin-top:10px">' + ic('play') + '快速開團</button></div>';
    h += '</div><div class="tr-hall-side">';
    h += '<h3 class="tr-h3">公會招募板<small>Quest board</small></h3><div class="tr-board"><div class="tr-board-h">' + ic('scroll') + '今晚的委託</div><div class="tr-notes">';
    allMods().slice(0, 4).forEach(function (m, i) { h += '<button class="tr-paper" style="--r:' + [-1.6, 1.2, -0.6, 1.8][i % 4] + 'deg" data-mod="' + esc(m.id) + '"><b>' + esc(m.title) + '</b><small>' + m.players[0] + '～' + m.players[1] + ' 人 · ' + m.minutes[0] + '～' + m.minutes[1] + ' 分鐘<br>' + esc((m.genre || []).join('・')) + '</small><span class="tr-stamp">QUEST</span></button>'; });
    h += '<button class="tr-paper" style="--r:-1deg" data-q="online"><b>WARMTH TABLE</b><small>邀好友一起跑團，或編寫自己的故事。<br>主持人台・地圖・線索板</small></button>';
    h += '</div></div>';
    var next = CAL.filter(function (e) { return e.at > Date.now() - 3600000; }).sort(function (a, b) { return a.at - b.at; })[0];
    h += '<h3 class="tr-h3">下一場<small>Next session</small><button class="tr-more" data-q="calendar">日曆</button></h3>';
    h += next ? evRow(next) : '<div class="tr-empty">' + ic('cal') + '日曆上還沒有預約。</div>';
    h += '</div></div>';
    page(h);
  };
  function greet() { var hr = new Date().getHours(); return (hr < 5 ? '夜深了' : hr < 11 ? '早安' : hr < 17 ? '午安' : hr < 22 ? '晚安' : '夜深了') + '，冒險者。今天想去哪裡冒險？'; }
  function runCard(s) {
    var m = modById(s.modId, s) || { title: s.title, cover: {} }, sc = m.scenes ? GM.sceneOf(m, s.scene) : null;
    return '<button class="tr-run" data-resume="' + esc(s.id) + '">' + cover(m, 'sm') + '<span><b>' + esc(m.title) + '</b><small>' + esc((sc ? sc.name : '') + ' · ' + (s.gm === 'ai' ? 'AI 主持' : '書本模式')) + '</small><small>線索 ' + s.clues.length + '／' + ((m.clues || []).length) + ' · ' + ago(s.updated) + '</small></span></button>';
  }

  // ═════════════════════ 探索 ═════════════════════
  SCREENS.explore = function () {
    var h = top('探索', 'Explore', '', true);
    h += '<div class="tr-cards">';
    [['rules', 'book', '規則系統', '餘溫規則、通用骰，以及各系統的擲骰工具'], ['dice', 'dice', '擲骰工具', '任何公式：2d6+1、d20、d%、4dF、3d6kh2'], ['workshop', 'wand', '即興冒險', '告訴 AI 想玩什麼，當場寫一份模組'], ['themes', 'palette', '大廳主題', '六種風格，連骰子和環境音一起換'], ['online', 'globe', 'WARMTH TABLE', '好友戰役・語音房・模組工坊']].forEach(function (x) {
      h += '<button class="tr-pc" data-go="' + x[0] + '"><span class="tr-av" style="--h:150">' + ic(x[1]) + '</span><span><b>' + x[2] + '</b><small>' + x[3] + '</small></span></button>';
    });
    h += '</div>';
    h += '<h3 class="tr-h3">推薦模組<small>Featured</small></h3><div class="tr-shelf-row"><div class="tr-shelf">' + allMods().slice(0, 6).map(book).join('') + '</div></div>';
    page(h);
  };
  SCREENS.rules = function () {
    var h = top('規則系統', 'Rule systems');
    h += '<div class="tr-card"><div class="tr-sys"><span class="tr-die-ic">2D6</span><div><b>餘溫規則（原創）</b><p class="tr-note">擲 2d6＋屬性：<b>10 以上如願</b>、<b>7～9 有代價的成功</b>、<b>6 以下波折</b>（壞事發生，但故事會繼續，不會卡關）。兩顆 6 是奇蹟，兩顆 1 是險境。</p></div></div>';
    h += '<ul class="tr-note" style="margin-top:10px">' + RU.ATTRS.map(function (a) { return '<li>・<b>' + a.zh + '</b>：' + a.note + '</li>'; }).join('') + '<li>・建立角色：四項從 0 開始，共 3 點可以加，單項最多 +2；可以把一項降到 −1 換 1 點。</li><li>・優勢擲 3 顆留最高 2 顆，劣勢留最低 2 顆；特長派得上用場 +1。</li><li>・餘溫點：每人 3 點，擲完以後花 1 點讓結果 +2（每次檢定一次）。</li><li>・體力＝6＋體魄×2，心神＝6＋共感×2；歸零時倒下或失控，之後的檢定變成劣勢。</li></ul></div>';
    RU.SYSTEMS.filter(function (x) { return x.id !== 'warmth'; }).forEach(function (x) {
      h += '<div class="tr-card"><div class="tr-sys"><span class="tr-die-ic">' + esc(x.dice.toUpperCase()) + '</span><div><b>' + esc(x.zh) + ' <span class="tr-tag ' + (x.status === 'play' ? 'ok' : '') + '">' + (x.status === 'play' ? '可以遊玩' : '擲骰工具') + '</span></b><p class="tr-note">' + esc(x.note) + '</p></div></div></div>';
    });
    h += '<p class="tr-note" style="margin-top:12px">第三方規則書（D&D、克蘇魯的呼喚、忍神、神椿市建設中。NARRATIVE 等）的內容沒有收錄，需要確認授權才會正式整合。你可以匯入自己合法取得的劇本，判定照你手上的規則書進行。</p>';
    page(h);
  };
  SCREENS.themes = function () {
    var h = top('大廳主題', 'Themes') + '<div class="tr-themes">';
    THEMES.forEach(function (t) { h += '<button class="tr-th' + (SET.theme === t.id ? ' on' : '') + '" data-theme="' + t.id + '"><i style="background:linear-gradient(135deg,' + t.sw[0] + ' 0 45%,' + t.sw[1] + ' 45% 62%,' + t.sw[2] + ' 62% 80%,' + t.sw[3] + ' 80%)"></i><b>' + t.zh + '</b><small>' + t.note + '</small></button>'; });
    h += '</div><p class="tr-note" style="margin-top:12px">主題會一起換掉骰子顏色、背景紋理和環境音（環境音在「我的 → 設定」打開）。</p>';
    page(h);
  };

  // 擲骰工具
  var DHIST = [];
  SCREENS.dice = function () {
    var h = top('擲骰工具', 'Dice roller');
    h += '<div class="tr-card"><div class="tr-diceout" id="trdout"><b>—</b><small>輸入公式或點下面的骰子</small></div>';
    h += '<div class="tr-input" style="margin-top:6px"><input id="trdexpr" placeholder="例如 2d6+1、d20、d%、3d6kh2" autocomplete="off" enterkeyhint="go"><button class="tr-btn pri" data-a="roll">' + ic('dice') + '擲</button></div>';
    h += '<div class="tr-choices" style="margin-top:10px">' + ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd%', '2d6', '3d6', '4dF', '2d20kh1', '2d20kl1'].map(function (x) { return '<button class="tr-ch" data-roll="' + x + '">' + x + '</button>'; }).join('') + '</div>';
    h += '<div class="tr-hist" id="trdhist">' + DHIST.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</div></div>';
    page(h);
  };
  function doRoll(expr) {
    var r = RU.roll(expr); var out = $('#trdout'); if (!out) return;
    if (!r.ok) { out.innerHTML = '<b>？</b><small>' + esc(r.text) + '</small>'; return; }
    SND.play('dice');
    var n = 0, steps = 8, b = out.querySelector('b');
    out.innerHTML = '<b>…</b><small>' + esc(r.expr) + '</small>'; b = out.querySelector('b');
    var iv = setInterval(function () { n++; b.textContent = n < steps ? String(Math.floor(Math.random() * Math.max(6, Math.abs(r.total) * 2 + 6))) : String(r.total); if (n >= steps) { clearInterval(iv); out.querySelector('small').textContent = r.expr + '：' + r.text; } }, 60);
    DHIST.unshift(r.expr + ' → ' + r.total); DHIST = DHIST.slice(0, 8);
    var hh = $('#trdhist'); if (hh) hh.innerHTML = DHIST.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('');
  }

  // ═════════════════════ 書庫 ═════════════════════
  function book(m) { return '<button class="tr-book" data-mod="' + esc(m.id) + '">' + cover(m) + '<b>' + esc(m.title) + '</b><small>' + m.players[0] + '～' + m.players[1] + ' 人 · ' + m.minutes[0] + '～' + m.minutes[1] + ' 分</small></button>'; }
  var SHELF_F = 'all';
  SCREENS.shelf = function () {
    var h = top(S.pick ? '選一個模組開團' : '模組書庫', 'Library', '<button class="tr-ib" data-go="workshop" aria-label="創作工坊">' + ic('quill') + '</button>', !S.pick);
    if (!S.pick) h += '<div class="tr-btns"><button type="button" class="tr-btn" data-go="modules">' + ic('shelf') + '模組商城</button></div>';
    var F = [['all', '全部'], ['original', '餘溫原創'], ['market', '商城'], ['ai', 'AI 即興'], ['import', '我匯入的'], ['short', '一小時內'], ['solo', '可以單人']];
    h += '<div class="tr-filters">' + F.map(function (f) { return '<button class="tr-chip' + (SHELF_F === f[0] ? ' on' : '') + '" data-shelf="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>';
    var list = allMods().filter(function (m) {
      if (SHELF_F === 'original') return m.source === 'original';
      if (SHELF_F === 'market') return m.source === 'market';
      if (SHELF_F === 'ai') return m.source === 'ai';
      if (SHELF_F === 'import') return m.source === 'import' || m.source === 'custom';
      if (SHELF_F === 'short') return m.minutes[0] <= 60;
      if (SHELF_F === 'solo') return m.players[0] <= 1;
      return true;
    });
    if (!list.length) h += '<div class="tr-empty">' + ic('shelf') + '這一層書架還是空的。<br><button class="tr-btn sm" data-go="workshop" style="margin-top:10px">' + ic('quill') + '去創作工坊</button></div>';
    for (var i = 0; i < list.length; i += 6) h += '<div class="tr-shelf-row"><div class="tr-shelf">' + list.slice(i, i + 6).map(book).join('') + '</div></div>';
    h += '<p class="tr-note">餘溫原創模組可以自由遊玩。別人寫的劇本（包括翻譯）請用「創作工坊 → 匯入」放在你自己的裝置上，不會上傳到網站。</p>';
    page(h);
  };
  SCREENS.module = function (id) {
    var m = modById(id); if (!m) { go('shelf'); return; }
    var spoil = !!S.spoil[id], h = top('模組', 'Module');
    h += '<div class="tr-mod">' + cover(m) + '<div><h3>' + esc(m.title) + '</h3>' + (m.en ? '<p class="en">' + esc(m.en) + '</p>' : '') + '<div class="tr-tags" style="margin-top:8px">' + (m.genre || []).map(function (g) { return '<span class="tr-tag">' + esc(g) + '</span>'; }).join('') + '<span class="tr-tag ok">' + esc(m.rating) + '</span></div>';
    h += '<div class="tr-facts"><div><small>人數</small>' + m.players[0] + '～' + m.players[1] + ' 人</div><div><small>時長</small>' + m.minutes[0] + '～' + m.minutes[1] + ' 分鐘</div><div><small>規則</small>' + (m.system === 'generic' ? '通用骰' : '餘溫規則') + '</div><div><small>氣氛</small>' + esc(m.tone || '—') + '</div>' + (m.author ? '<div><small>作者</small>' + esc(m.author) + '</div>' : '') + (m.translator ? '<div><small>翻譯</small>' + esc(m.translator) + '</div>' : '') + '</div></div></div>';
    if (m.license) h += '<p class="tr-note" style="margin-top:10px">' + esc(m.license) + '</p>';
    if (m.warn && m.warn.length) h += '<p class="tr-note" style="margin-top:6px">內容提醒：' + esc(m.warn.join('、')) + '</p>';
    h += '<h3 class="tr-h3">簡介<small>Synopsis</small></h3><p>' + esc(m.blurb) + '</p>';
    if (m.pcHint) h += '<p class="tr-note" style="margin-top:6px">角色建議：' + esc(m.pcHint) + '</p>';
    h += '<h3 class="tr-h3">開場<small>Prologue</small></h3><div class="tr-read">' + esc(m.hook) + '</div>';
    h += '<div class="tr-btns" style="margin-top:16px"><button class="tr-btn pri" data-setup="' + esc(m.id) + '">' + ic('play') + '用這個模組開團</button><button class="tr-btn" data-calmod="' + esc(m.id) + '">' + ic('cal') + '預約</button>' + (m.source !== 'original' ? '<button class="tr-btn" data-export="' + esc(m.id) + '">' + ic('down') + '匯出 JSON</button><button class="tr-btn" data-delmod="' + esc(m.id) + '">' + ic('trash') + '刪除</button>' : '') + '</div>';
    h += '<h3 class="tr-h3">主持人版<small>GM only · Spoilers</small></h3>';
    if (!spoil) h += '<div class="tr-card tr-spoil"><p>這裡有模組的真相、NPC 的祕密和所有結局。<b>如果你要當玩家，請不要打開。</b></p><div class="tr-btns" style="margin-top:10px"><button class="tr-btn wine sm" data-spoil="' + esc(m.id) + '">' + ic('eye') + '我是主持人，打開劇透</button></div></div>';
    else {
      h += '<div class="tr-card tr-spoil"><h4>真相</h4><p>' + esc(m.truth) + '</p>';
      h += '<h4>NPC</h4><ul>' + m.npcs.map(function (n) { return '<li>・<b>' + esc(n.name) + '</b>（' + esc(n.role) + '）' + esc(n.look) + ' 祕密：' + esc(n.secret) + '</li>'; }).join('') + '</ul>';
      h += '<h4>場景</h4><ul>' + m.scenes.map(function (s, i) { return '<li>' + (i + 1) + '. <b>' + esc(s.name) + '</b>　' + esc(s.gm) + '</li>'; }).join('') + '</ul>';
      h += '<h4>線索</h4><ul>' + m.clues.map(function (c) { return '<li>・<b>' + esc(c.name) + '</b>：' + esc(c.text) + '</li>'; }).join('') + '</ul>';
      h += '<h4>結局</h4><ul>' + m.endings.map(function (e) { return '<li>・<b>' + esc(e.name) + '</b>（' + ({ best: '真結局', normal: '普通', bad: '壞結局' })[e.kind] + '）' + esc(e.text) + '</li>'; }).join('') + '</ul>';
      h += '<div class="tr-btns" style="margin-top:10px"><button class="tr-btn sm" data-spoil="' + esc(m.id) + '">收起劇透</button></div></div>';
    }
    page(h);
  };

  // ═════════════════════ 跑團（我的冒險） ═════════════════════
  SCREENS.runs = function () {
    var h = top('跑團', 'Sessions', '', true);
    h += '<div class="tr-btns"><button class="tr-btn pri" data-q="setup">' + ic('plus') + '開新團</button><button class="tr-btn" data-a="quick">' + ic('play') + '快速開團</button><button class="tr-btn" data-q="ai">' + ic('spark') + 'AI 專屬團</button></div>';
    var live = SAVES.filter(function (s) { return !s.ended; }), done = SAVES.filter(function (s) { return s.ended; });
    h += '<h3 class="tr-h3">進行中<small>In progress</small></h3>';
    h += live.length ? live.map(function (s) { var m = modById(s.modId, s) || { title: s.title }; return '<div class="tr-ev">' + cover(m, 'sm', 'width:42px') + '<div><b>' + esc(m.title) + '</b><small>' + esc(modeZh(s.mode) + ' · ' + (s.gm === 'ai' ? 'AI 主持' : '書本模式') + ' · ' + ago(s.updated)) + '</small></div><button class="tr-btn sm pri" data-resume="' + esc(s.id) + '">繼續</button><button class="tr-ib" data-delsave="' + esc(s.id) + '" aria-label="刪除">' + ic('trash') + '</button></div>'; }).join('') : '<div class="tr-empty">' + ic('map') + '沒有進行中的冒險。</div>';
    if (done.length) h += '<h3 class="tr-h3">已完成<small>Finished</small></h3>' + done.slice(0, 10).map(function (s) { var m = modById(s.modId, s) || { title: s.title, endings: [] }, e = (m.endings || []).filter(function (x) { return x.id === s.ended.id; })[0]; return '<div class="tr-ev"><time>' + fmtTime(s.ended.at).split(' ')[0] + '</time><div><b>' + esc(m.title) + '</b><small>' + esc(e ? e.name : '') + ' · 線索 ' + s.clues.length + '／' + (m.clues || []).length + '</small></div><button class="tr-btn sm" data-viewend="' + esc(s.id) + '">結局</button><button class="tr-ib" data-delsave="' + esc(s.id) + '" aria-label="刪除">' + ic('trash') + '</button></div>'; }).join('');
    page(h);
  };
  var MODES = [
    { id: 'solo', zh: '1 對 1', note: 'AI 主持人＋你', ai: 0 },
    { id: 'kpc', zh: 'KPC 同行', note: '一位 AI 夥伴陪你冒險', ai: 1 },
    { id: 'party', zh: 'AI 組隊', note: '2～3 位 AI 隊友，各有目標和祕密', ai: 3 },
    { id: 'oc', zh: '自訂 OC 團', note: '用你在餘溫裡的角色當隊友', ai: 3 },
    { id: 'watch', zh: '全 AI 演出', note: 'AI 主持＋AI 隊伍，你在旁邊看', ai: 3 },
    { id: 'table', zh: '好友戰役 ↗', note: '到 WARMTH TABLE 開新團，可加入 AI 隊友' }
  ];
  function modeZh(id) { var m = MODES.filter(function (x) { return x.id === id; })[0]; return m ? m.zh : ''; }

  // ═════════════════════ 開團設定 ═════════════════════
  var SU = null;
  function newSetup(modId, ai) {
    var m = modById(modId) || MO.LIST[0];
    var pc = CARDS.filter(function (c) { return c.kind === 'pc'; })[0] || PREGENS[0];
    SU = { modId: m.id, mode: ai ? 'party' : 'kpc', gm: aiOk() || AIE.state === 'unknown' ? 'ai' : 'book', gmPicked: false, pc: pc.id, ai: [], style: SET.style, lines: SET.lines.slice(), veils: SET.veils.slice() };
    fillAI();
  }
  function fillAI() {
    var md = MODES.filter(function (x) { return x.id === SU.mode; })[0], want = md ? md.ai : 0;
    if (SU.mode === 'watch') want = 3;
    var pool = SU.mode === 'oc' ? CHARS.slice() : CHARS.concat(CARDS.filter(function (c) { return c.kind === 'ai'; }), PREGENS.filter(function (c) { return c.kind === 'ai'; }), SU.mode === 'watch' ? PREGENS.filter(function (c) { return c.kind === 'pc'; }) : []);
    SU.ai = SU.ai.filter(function (id) { return pool.some(function (c) { return c.id === id; }); }).slice(0, want);
    for (var i = 0; SU.ai.length < want && i < pool.length; i++) if (SU.ai.indexOf(pool[i].id) < 0 && pool[i].id !== SU.pc) SU.ai.push(pool[i].id);
  }
  SCREENS.setup = function (modId) {
    if (!SU || (modId && SU.modId !== modId)) newSetup(modId || (SU && SU.modId));
    S.setupMod = SU.modId;
    var m = modById(SU.modId), h = top('開團', 'New session');
    h += '<div class="tr-card"><div class="tr-ev" style="background:none;border:0;padding:0">' + cover(m, 'sm', 'width:46px') + '<div><b>' + esc(m.title) + '</b><small>' + m.players[0] + '～' + m.players[1] + ' 人 · ' + m.minutes[0] + '～' + m.minutes[1] + ' 分鐘</small></div><button class="tr-btn sm" data-a="pickmod">換模組</button></div></div>';
    h += '<h3 class="tr-h3">玩法<small>Mode</small></h3><div class="tr-seg">' + MODES.map(function (x) { return '<button class="' + (SU.mode === x.id ? 'on' : '') + '" data-mode="' + x.id + '"' + (x.off ? ' disabled' : '') + '>' + x.zh + '<small>' + x.note + '</small></button>'; }).join('') + '</div>';
    var aiLock = !aiOk() && AIE.state !== 'unknown';
    h += '<h3 class="tr-h3">主持<small>Game master</small></h3><div class="tr-seg"><button class="' + (SU.gm === 'ai' ? 'on' : '') + (aiLock ? ' lock' : '') + '" data-gm="ai">AI 主持人<small>' + (aiLock ? '要先連上 AI' : '自由行動、NPC 會回話') + '</small></button><button class="' + (SU.gm === 'book' ? 'on' : '') + '" data-gm="book">書本模式<small>不用 AI，照劇本分支走</small></button></div>';
    h += '<div data-ailine>' + aiLine() + '</div>';
    if (SU.gm === 'ai') h += '<div class="tr-field" style="margin-top:12px"><span>主持風格</span><div class="tr-seg">' + Object.keys(GM.STYLES).map(function (k) { return '<button class="' + (SU.style === k ? 'on' : '') + '" data-style="' + k + '">' + ({ gentle: '溫柔', strict: '嚴謹', drama: '戲劇', funny: '幽默' })[k] + '</button>'; }).join('') + '</div><small>' + esc(GM.STYLES[SU.style]) + '</small></div>';
    if (SU.mode !== 'watch') {
      var pcs = CARDS.filter(function (c) { return c.kind === 'pc'; }).concat(PREGENS.filter(function (c) { return c.kind === 'pc'; }));
      h += '<h3 class="tr-h3">你的角色<small>Your character</small><button class="tr-more" data-a="newcard">＋建立角色卡</button></h3><div class="tr-runs">' + pcs.map(function (c) { return pcMini(c, SU.pc === c.id, 'pc'); }).join('') + '</div>';
    }
    var md = MODES.filter(function (x) { return x.id === SU.mode; })[0];
    if (md && md.ai) {
      var pool = SU.mode === 'oc' ? CHARS : CHARS.concat(CARDS.filter(function (c) { return c.kind === 'ai'; }), PREGENS.filter(function (c) { return c.kind === 'ai' || SU.mode === 'watch'; }));
      h += '<h3 class="tr-h3">' + (SU.mode === 'watch' ? '上場的隊伍' : 'AI 隊友') + '<small>' + SU.ai.length + '／' + md.ai + '</small></h3>';
      if (!pool.length) h += '<div class="tr-empty">' + (SU.mode === 'oc' ? '沒有讀到你在餘溫裡的角色（要在餘溫裡打開才讀得到）。' : '還沒有可以當隊友的角色。') + '</div>';
      else h += '<div class="tr-runs">' + pool.map(function (c) { return pcMini(c, SU.ai.indexOf(c.id) >= 0, 'ai'); }).join('') + '</div>';
      h += '<p class="tr-note">AI 隊友由主持人扮演：有自己的個性、私人目標和祕密，會自己行動，但不會替你做決定。</p>';
    }
    h += '<h3 class="tr-h3">安全工具<small>Safety</small></h3><div class="tr-card"><div class="tr-field"><span>不要出現（Lines）</span><div class="tr-seg">' + safeChips('lines') + '</div></div><div class="tr-field"><span>淡化帶過（Veils）</span><div class="tr-seg">' + safeChips('veils') + '</div></div><p class="tr-note">遊玩中隨時可以按右上角的「X」：主持人會立刻跳過那段內容、換個方向，不用解釋原因。</p></div>';
    h += '<div class="tr-btns" style="margin-top:18px"><button class="tr-btn pri wide" data-a="start">' + ic('play') + '開始冒險</button></div>';
    page(h);
  };
  function safeChips(k) { return Object.keys(GM.SAFE).map(function (x) { return '<button class="' + (SU[k].indexOf(x) >= 0 ? 'on' : '') + '" data-safe="' + k + ':' + x + '">' + GM.SAFE[x] + '</button>'; }).join(''); }
  function pcMini(c, on, role) {
    var a = c.attrs || {};
    return '<button class="tr-pc' + (on ? ' on' : '') + '" style="flex:0 0 220px" data-' + role + 'pick="' + esc(c.id) + '">' + avatar(c) + '<span><b>' + esc(c.name) + '</b><small>' + esc(c.title || '') + '</small><span class="tr-stats">' + RU.ATTRS.map(function (x) { var v = a[x.id] || 0; return '<i>' + x.zh.charAt(0) + (v >= 0 ? '+' : '') + v + '</i>'; }).join('') + '</span></span>' + (on ? '<span class="tr-kind">' + ic('check') + '</span>' : '') + '</button>';
  }

  // ═════════════════════ 角色卡冊 ═════════════════════
  SCREENS.cards = function () {
    var h = top('角色卡冊', 'Character sheets', '<button class="tr-ib" data-a="newcard" aria-label="建立角色卡">' + ic('plus') + '</button>');
    h += '<div class="tr-btns"><button class="tr-btn" data-a="importcard">' + ic('up') + '匯入 JSON</button>' + (CARDS.length ? '<button class="tr-btn" data-a="exportcards">' + ic('down') + '全部匯出</button>' : '') + '</div>';
    h += '<h3 class="tr-h3">我的角色<small>' + CARDS.length + '</small></h3>';
    h += CARDS.length ? '<div class="tr-cards">' + CARDS.map(function (c) { return cardTile(c, true); }).join('') + '</div>' : '<div class="tr-empty">' + ic('card') + '還沒有自己的角色卡。可以先用下面的預設角色，或建立一張新的。</div>';
    h += '<h3 class="tr-h3">預設角色<small>Pregens</small></h3><div class="tr-cards">' + PREGENS.map(function (c) { return cardTile(c, false); }).join('') + '</div>';
    page(h);
  };
  function cardTile(c, mine) {
    var a = c.attrs || {};
    return '<div class="tr-pc">' + avatar(c) + '<span style="flex:1;min-width:0"><b>' + esc(c.name) + '</b><small>' + esc(c.title || '') + '</small><small>' + esc(c.persona || '') + '</small><span class="tr-stats">' + RU.ATTRS.map(function (x) { var v = a[x.id] || 0; return '<i>' + x.zh + (v >= 0 ? '+' : '') + v + '</i>'; }).join('') + '<i>體力 ' + c.hp + '</i><i>心神 ' + c.mind + '</i></span>' +
      '<span class="tr-btns" style="margin-top:8px">' + (mine ? '<button class="tr-btn sm" data-editcard="' + esc(c.id) + '">編輯</button><button class="tr-btn sm" data-copycard="' + esc(c.id) + '">' + ic('copy') + 'JSON</button>' : '<button class="tr-btn sm" data-clonecard="' + esc(c.id) + '">複製成我的</button>') + '</span></span><span class="tr-kind tr-tag' + (c.kind === 'ai' ? ' wine' : '') + '">' + (c.kind === 'ai' ? 'AI 隊友' : '玩家') + '</span></div>';
  }
  var ED = null;
  SCREENS.card = function (arg) {
    var src = arg && arg.id ? cardById(arg.id) : null;
    if (!ED || (arg && arg.fresh)) ED = src ? JSON.parse(JSON.stringify(src)) : RU.cleanCard({ kind: 'pc', name: '', hue: Math.floor(Math.random() * 360) }, Date.now());
    var c = ED, issue = RU.creationIssue(c.attrs), h = top(src ? '編輯角色卡' : '建立角色卡', 'Character');
    h += '<div class="tr-card"><div style="display:flex;gap:12px;align-items:center;margin-bottom:12px">' + avatar(c) + '<div class="tr-field" style="flex:1;margin:0"><span>名字</span><input data-f="name" value="' + esc(c.name) + '" maxlength="24" placeholder="角色的名字"></div></div>';
    h += '<div class="tr-field"><span>身分／職業</span><input data-f="title" value="' + esc(c.title) + '" maxlength="24" placeholder="例如：見習魔女、夜班護理師"></div>';
    h += '<div class="tr-field"><span>類型</span><div class="tr-seg"><button class="' + (c.kind === 'pc' ? 'on' : '') + '" data-kind="pc">玩家角色<small>你來扮演</small></button><button class="' + (c.kind === 'ai' ? 'on' : '') + '" data-kind="ai">AI 隊友<small>主持人替 TA 行動</small></button></div></div>';
    h += '<div class="tr-field"><span>屬性（共 3 點，單項最多 +2，可以降一項到 −1 換 1 點）</span><div class="tr-attrs">' + RU.ATTRS.map(function (a) { var v = c.attrs[a.id] || 0; return '<div class="tr-attr"><b>' + a.zh + '<small>' + a.note + '</small></b><button data-attr="' + a.id + ':-1" aria-label="減少">−</button><i>' + (v >= 0 ? '+' : '') + v + '</i><button data-attr="' + a.id + ':1" aria-label="增加">＋</button></div>'; }).join('') + '</div>' + (issue ? '<p class="tr-warn">' + esc(issue) + '</p>' : '<small>體力 ' + RU.derived(c).hp + '・心神 ' + RU.derived(c).mind + '・餘溫點 3</small>') + '</div>';
    h += '<div class="tr-field"><span>特長（最多 3 個，派得上用場時 +1）</span><input data-f="tags" value="' + esc((c.tags || []).join('、')) + '" placeholder="用頓號分開，例如：開鎖、料理、看星星"></div>';
    h += '<div class="tr-field"><span>外觀</span><textarea data-f="look" maxlength="400">' + esc(c.look) + '</textarea></div>';
    h += '<div class="tr-field"><span>個性</span><textarea data-f="persona" maxlength="400">' + esc(c.persona) + '</textarea></div>';
    h += '<div class="tr-field"><span>背景</span><textarea data-f="background" maxlength="400">' + esc(c.background) + '</textarea></div>';
    h += '<div class="tr-field"><span>隨身物品</span><input data-f="items" value="' + esc((c.items || []).join('、')) + '" placeholder="用頓號分開"></div>';
    if (c.kind === 'ai') h += '<div class="tr-field"><span>私人目標（只有主持人知道）</span><input data-f="goal" value="' + esc(c.goal) + '" maxlength="400"></div><div class="tr-field"><span>祕密（時機對了才會透露）</span><input data-f="secret" value="' + esc(c.secret) + '" maxlength="400"></div>';
    h += '<div class="tr-field"><span>顏色</span><input type="range" min="0" max="359" data-f="hue" value="' + (c.hue || 0) + '"></div></div>';
    h += '<div class="tr-btns" style="margin-top:14px"><button class="tr-btn pri" data-a="savecard"' + (issue ? ' disabled' : '') + '>' + ic('check') + '儲存</button>' + (src && CARDS.some(function (x) { return x.id === src.id; }) ? '<button class="tr-btn" data-delcard="' + esc(src.id) + '">' + ic('trash') + '刪除</button>' : '') + '</div>';
    page(h);
  };
  function readCardForm() {
    if (!ED) return;
    $$('[data-f]').forEach(function (el) {
      var k = el.getAttribute('data-f'), v = el.value;
      if (k === 'tags' || k === 'items') ED[k] = v.split(/[、,，\n]/).map(function (x) { return x.trim(); }).filter(Boolean);
      else if (k === 'hue') ED.hue = +v;
      else ED[k] = v;
    });
  }

  // ═════════════════════ 日曆 ═════════════════════
  var CALM = null, CALSEL = null;
  SCREENS.calendar = function () {
    var now = new Date(); if (!CALM) CALM = new Date(now.getFullYear(), now.getMonth(), 1); if (!CALSEL) CALSEL = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var h = top('跑團日曆', 'Calendar');
    h += '<div class="tr-card"><div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><button class="tr-ib" data-cal="-1" aria-label="上個月">' + ic('back') + '</button><b style="flex:1;text-align:center;font-family:var(--serif)">' + CALM.getFullYear() + ' 年 ' + (CALM.getMonth() + 1) + ' 月</b><button class="tr-ib" data-cal="1" aria-label="下個月" style="transform:scaleX(-1)">' + ic('back') + '</button></div>';
    h += '<div class="tr-cal">' + '日一二三四五六'.split('').map(function (d) { return '<span>' + d + '</span>'; }).join('');
    var first = new Date(CALM), start = new Date(first); start.setDate(1 - first.getDay());
    for (var i = 0; i < 42; i++) {
      var d = new Date(start); d.setDate(start.getDate() + i);
      var same = function (a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); };
      var has = CAL.some(function (e) { return same(new Date(e.at), d); });
      h += '<button class="' + (d.getMonth() !== CALM.getMonth() ? 'out ' : '') + (same(d, now) ? 'today ' : '') + (same(d, CALSEL) ? 'sel ' : '') + (has ? 'has' : '') + '" data-day="' + d.getTime() + '">' + d.getDate() + '</button>';
    }
    h += '</div></div>';
    var dayEv = CAL.filter(function (e) { var x = new Date(e.at); return x.toDateString() === CALSEL.toDateString(); }).sort(function (a, b) { return a.at - b.at; });
    h += '<h3 class="tr-h3">' + (CALSEL.getMonth() + 1) + '/' + CALSEL.getDate() + ' 的預約</h3>' + (dayEv.length ? dayEv.map(evRow).join('') : '<p class="tr-note">這天沒有預約。</p>');
    h += '<div class="tr-card" style="margin-top:12px"><div class="tr-field"><span>時間</span><input type="time" id="trcaltime" value="20:00"></div><div class="tr-field"><span>模組</span><select id="trcalmod">' + allMods().map(function (m) { return '<option value="' + esc(m.id) + '"' + (S.calMod === m.id ? ' selected' : '') + '>' + esc(m.title) + '</option>'; }).join('') + '</select></div><div class="tr-field"><span>備註</span><input id="trcalnote" maxlength="80" placeholder="例如：和白夜一起、記得準備角色卡"></div><button class="tr-btn pri" data-a="addcal">' + ic('plus') + '加入預約</button></div>';
    var up = CAL.filter(function (e) { return e.at > Date.now(); }).sort(function (a, b) { return a.at - b.at; });
    if (up.length) h += '<h3 class="tr-h3">接下來<small>Upcoming</small></h3>' + up.slice(0, 8).map(evRow).join('');
    h += '<p class="tr-note" style="margin-top:12px">預約只存在這台裝置上；到時間打開跑團大廳，大廳會提醒你。</p>';
    page(h);
  };
  function evRow(e) { var m = modById(e.modId) || { title: e.title }; return '<div class="tr-ev"><time>' + fmtTime(e.at).replace(' ', '<br>') + '</time><div><b>' + esc(m.title) + '</b><small>' + esc(e.note || '') + '</small></div><button class="tr-btn sm" data-setup="' + esc(e.modId) + '">開團</button><button class="tr-ib" data-delcal="' + esc(e.id) + '" aria-label="刪除">' + ic('trash') + '</button></div>'; }

  // ═════════════════════ 我的、履歷、設定 ═════════════════════
  SCREENS.me = function () {
    var h = top('我的', 'Profile', '<button class="tr-ib" data-a="settings" aria-label="設定">' + ic('gear') + '</button>', true);
    h += '<div class="tr-card" style="display:flex;gap:14px;align-items:center">' + crest().replace('tr-crest', 'tr-crest" style="width:54px;height:54px;margin:0') + '<div><b style="font-family:var(--serif);font-size:18px">' + rankOf(ST.finished) + '</b><p class="tr-note">完成 ' + ST.finished + ' 場冒險 · 擲骰 ' + ST.rolls + ' 次 · 線索 ' + ST.clues + ' 條</p></div></div>';
    h += '<div class="tr-menu" style="margin-top:12px">' + [['cards', 'card', '角色卡冊', CARDS.length + ' 張'], ['record', 'trophy', '冒險履歷與成就', Object.keys(ST.ach).length + '／' + ACH.length], ['calendar', 'cal', '跑團日曆', CAL.filter(function (e) { return e.at > Date.now(); }).length + ' 個預約'], ['themes', 'palette', '大廳主題', THEMES.filter(function (t) { return t.id === SET.theme; })[0].zh], ['workshop', 'quill', '創作工坊', MODS.length + ' 個模組']].map(function (x) { return '<button data-go="' + x[0] + '">' + ic(x[1]) + x[2] + '<small>' + x[3] + '</small></button>'; }).join('') + '<button data-a="settings">' + ic('gear') + '設定<small>字級、文字速度、音效</small></button></div>';
    page(h);
  };
  SCREENS.record = function () {
    var h = top('冒險履歷', 'Record');
    h += '<div class="tr-results"><div><b>' + ST.finished + '</b><small>完成的冒險</small></div><div><b>' + ST.rolls + '</b><small>擲骰</small></div><div><b>' + ST.crits + '</b><small>奇蹟</small></div></div>';
    h += '<h3 class="tr-h3">成就<small>Achievements</small></h3><div class="tr-achs">' + ACH.map(function (a) { return '<div class="tr-ach' + (ST.ach[a.id] ? ' got' : '') + '"><b>' + (ST.ach[a.id] ? '★ ' : '') + a.zh + '</b><small>' + a.note + '</small></div>'; }).join('') + '</div>';
    h += '<h3 class="tr-h3">結局收藏<small>Endings</small></h3>';
    allMods().forEach(function (m) { var got = ST.endings[m.id] || {}; h += '<div class="tr-ev"><div><b>' + esc(m.title) + '</b><small>' + m.endings.map(function (e) { return got[e.id] ? e.name : '？？？'; }).join('・') + '</small></div><span class="tr-tag">' + Object.keys(got).length + '／' + m.endings.length + '</span></div>'; });
    page(h);
  };
  function settingsSheet() {
    var seg = function (k, opts) { return '<div class="tr-seg">' + opts.map(function (o) { return '<button class="' + (String(SET[k]) === String(o[0]) ? 'on' : '') + '" data-set="' + k + ':' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>'; };
    var h = '<div class="tr-sheet"><header><b>設定</b><button class="tr-ib" data-a="closesheet">' + ic('close') + '</button></header>';
    h += '<div class="tr-field"><span>文字速度</span>' + seg('speed', [['slow', '慢'], ['mid', '中'], ['fast', '快'], ['now', '立即']]) + '</div>';
    h += '<div class="tr-field"><span>字級</span>' + seg('size', [['small', '小'], ['mid', '中'], ['big', '大']]) + '</div>';
    h += '<div class="tr-field"><span>音效</span>' + seg('sfx', [[true, '開'], [false, '關']]) + '</div>';
    h += '<div class="tr-field"><span>環境音（依主題：雨聲、爐火、星空、八音盒…）</span>' + seg('amb', [[true, '開'], [false, '關']]) + '</div>';
    h += '<div class="tr-field"><span>動態效果</span>' + seg('still', [[false, '開'], [true, '減少']]) + '</div>';
    h += '<div class="tr-field"><span>恐怖演出（燈光閃爍、黑暗蔓延、霧氣）</span>' + seg('fx', [['soft', '溫和'], ['std', '標準'], ['strong', '強烈']]) + '</div>';
    h += '<div class="tr-field"><span>畫面上的調查點</span>' + seg('hots', [[true, '標出來'], [false, '自己找']]) + '</div>';
    h += '</div>';
    openSheet(h);
  }

  // ═════════════════════ 創作工坊 ═════════════════════
  var IMP = { genre: '奇幻', tone: '', minutes: 45, idea: '', busy: false };
  SCREENS.workshop = function () {
    var h = top('創作工坊', 'Workshop');
    h += '<h3 class="tr-h3">即興冒險<small>AI improv</small></h3><div class="tr-card">';
    h += '<div class="tr-field"><span>類型</span><div class="tr-seg">' + GM.GENRES.map(function (g) { return '<button class="' + (IMP.genre === g ? 'on' : '') + '" data-genre="' + esc(g) + '">' + esc(g) + '</button>'; }).join('') + '</div></div>';
    h += '<div class="tr-field"><span>長度</span><div class="tr-seg">' + [[30, '30 分鐘'], [45, '45 分鐘'], [60, '1 小時']].map(function (x) { return '<button class="' + (IMP.minutes === x[0] ? 'on' : '') + '" data-imin="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div>';
    h += '<div class="tr-field"><span>氣氛</span><input id="trimptone" maxlength="40" value="' + esc(IMP.tone) + '" placeholder="例如：溫柔、有點寂寞、最後會哭"></div>';
    h += '<div class="tr-field"><span>你的點子（可以空白）</span><textarea id="trimpidea" maxlength="200" placeholder="例如：在一列只在雨天出現的電車上">' + esc(IMP.idea) + '</textarea></div>';
    h += '<button class="tr-btn pri" data-a="improv"' + (IMP.busy ? ' disabled' : '') + '>' + ic('wand') + (IMP.busy ? 'AI 正在寫……' : '請 AI 寫一份模組') + '</button>';
    if (!aiOk()) h += '<div data-ailine>' + aiLine() + '</div>';
    h += '<p class="tr-note" style="margin-top:6px">AI 寫的模組只存在這台裝置上，會先經過格式檢查才放上書架。</p></div>';
    h += '<h3 class="tr-h3">匯入<small>Import</small></h3><div class="tr-card"><div class="tr-btns"><button class="tr-btn" data-a="importmod">' + ic('up') + '匯入模組 JSON</button><button class="tr-btn" disabled>' + ic('book') + '匯入 .docx 劇本（下一版）</button></div>';
    h += '<p class="tr-note" style="margin-top:8px">外部劇本只會存在你自己的裝置上，不會上傳；請只匯入你合法取得、而且作者允許這樣使用的劇本，並保留原作者與譯者的標示。</p></div>';
    if (MODS.length) h += '<h3 class="tr-h3">我的模組<small>' + MODS.length + '</small></h3><div class="tr-shelf-row"><div class="tr-shelf">' + MODS.map(book).join('') + '</div></div>';
    page(h);
  };
  function runImprov() {
    if (IMP.busy) return;
    var t = $('#trimptone'), d = $('#trimpidea'); IMP.tone = t ? t.value.trim() : ''; IMP.idea = d ? d.value.trim() : '';
    var q = GM.improv({ genre: IMP.genre, tone: IMP.tone, minutes: IMP.minutes, scenes: IMP.minutes <= 30 ? 3 : IMP.minutes <= 45 ? 4 : 5, idea: IMP.idea });
    IMP.busy = true; if (S.screen === 'workshop') SCREENS.workshop();
    W.api('/api/ai/design', { body: { system: q.system, prompt: q.prompt, maxTokens: 5000, long: true, timeoutMs: 180000 } }).then(function (r) {
      var raw = GM.parseModule(r && r.text); if (!raw) throw new Error('AI 寫的格式看不懂，再試一次');
      raw.id = 'ai-' + Date.now().toString(36); raw.author = 'AI 即興（' + IMP.genre + '）'; raw.license = '由你的 AI 即興生成，只存在這台裝置上';
      var res = MO.clean(raw, 'ai'); if (!res.ok) throw new Error('模組不完整：' + res.issues.join('、'));
      IMP.busy = false;
      if (!saveMods(res.mod)) { if (S.screen === 'workshop') SCREENS.workshop(); return; } toast('新的模組放上書架了'); go('module', res.mod.id, true);
    }).catch(function (e) { IMP.busy = false; toast(/格式|模組/.test((e && e.message) || '') ? e.message : aiErr(e).msg, 3600); if (S.screen === 'workshop') SCREENS.workshop(); });
  }

  // ═════════════════════ 匯入匯出（JSON） ═════════════════════
  function download(name, text) {
    try { var b = new window.Blob([text], { type: 'application/json' }), u = window.URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { window.URL.revokeObjectURL(u); a.remove(); }, 500); toast('已下載 ' + name); }
    catch (e) { copyText(text); }
  }
  function copyText(t) {
    var ok = function () { toast('已複製到剪貼簿'); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).then(ok, function () { fallback(); }); return; } } catch (e) { /* 改用備用 */ }
    fallback();
    function fallback() { var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); ok(); } catch (e) { toast('複製失敗'); } ta.remove(); }
  }
  function importSheet(kind) {
    var h = '<div class="tr-sheet"><header><b>' + (kind === 'card' ? '匯入角色卡' : '匯入模組') + '</b><button class="tr-ib" data-a="closesheet">' + ic('close') + '</button></header>';
    h += '<div class="tr-field"><span>貼上 JSON</span><textarea id="trimp" style="min-height:160px" placeholder="{ ... }"></textarea></div>';
    h += '<div class="tr-btns"><button class="tr-btn pri" data-imp="' + kind + '">' + ic('check') + '匯入</button><label class="tr-btn">' + ic('up') + '選擇檔案<input type="file" accept=".json,application/json" data-impfile="' + kind + '" hidden></label></div>';
    h += '<p class="tr-note" style="margin-top:8px">' + (kind === 'card' ? '支援單張或一整組（陣列）。只會讀名字、屬性、特長等欄位，數值會自動限制在規則範圍內。' : '模組格式見書庫裡的「匯出 JSON」。不完整的場景、指向不存在線索的設定會被拿掉。') + '</p></div>';
    openSheet(h);
  }
  function doImport(kind, text) {
    var o = null; try { o = JSON.parse(text); } catch (e) { o = GM.extractJSON(text); }
    if (!o) { toast('看不懂這段 JSON'); return; }
    if (kind === 'card') {
      var arr = Array.isArray(o) ? o : [o], n = 0;
      arr.slice(0, 30).forEach(function (x) { var c = RU.cleanCard(x, Date.now() + n); if (CARDS.some(function (y) { return y.id === c.id; })) c.id = uid('c'); CARDS.push(c); n++; });
      saveCards(); closeSheet(); toast('匯入了 ' + n + ' 張角色卡'); if (n) achieve('author'); go('cards', null, true);
    } else {
      var r = MO.clean(o, 'import'); if (!r.ok) { toast('模組不完整：' + r.issues.join('、')); return; }
      if (MO.get(r.mod.id) || MODS.some(function (m) { return m.id === r.mod.id; })) r.mod.id = uid('im');
      if (!saveMods(r.mod)) return;
      closeSheet(); toast(r.issues.length ? '已匯入（有些地方需要注意：' + r.issues[0] + '）' : '已匯入模組'); go('module', r.mod.id, true);
    }
  }

  // ═════════════════════ 底部彈出 ═════════════════════
  var SHEET = null;
  function openSheet(html, ctx) { SHEET = ctx || {}; sheetWrap.innerHTML = html; sheetWrap.hidden = false; requestAnimationFrame(function () { sheetWrap.classList.add('on'); }); }
  function closeSheet() { SHEET = null; sheetWrap.classList.remove('on'); setTimeout(function () { if (!SHEET) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; } }, 260); }

  // ═════════════════════════════════════════════════════════════
  //  遊玩
  // ═════════════════════════════════════════════════════════════
  var G = null;  // { s: 存檔, m: 模組, q: 待顯示的段落, typing, busy, ... }
  function member(c, kind) {
    var x = RU.cleanCard(c); x.kind = kind || c.kind; x.hpNow = x.hp; x.mindNow = x.mind; x.warmth = 3; x.down = false; return x;
  }
  // fallback：快速開始時 AI 沒連上就直接用書本模式開（會說一聲）；從開團畫面按「開始」則停下來說明，不偷偷換模式
  function startSession(fallback, checked) {
    var m = modById(SU.modId); if (!m) return;
    if (SU.gm === 'ai' && !aiOk()) {
      if (!checked && W.live && (AIE.state === 'unknown' || AIE.state === 'err')) {
        toast(AI_MSG.unknown);
        aiCheck(true).then(function () { if (SU && SU.modId === m.id && S.screen !== 'game') startSession(fallback, true); });
        return;
      }
      if (!fallback || SU.mode === 'watch') { toast(AI_MSG[AIE.state], 4200); SU.gm = 'book'; SU.gmPicked = true; if (SU.mode === 'watch') { SU.mode = 'kpc'; fillAI(); } if (S.screen === 'setup') SCREENS.setup(); return; }
      SU.gm = 'book'; toast('這一團先用書本模式：' + AI_MSG[AIE.state], 4200);
    }
    var party = [];
    if (SU.mode !== 'watch') { var pc = cardById(SU.pc) || PREGENS[0]; party.push(member(pc, 'pc')); }
    SU.ai.forEach(function (id) { var c = cardById(id); if (c) party.push(member(c, 'ai')); });
    if (!party.length) { toast('隊伍裡至少要有一個人'); return; }
    var gm = SU.gm === 'ai' ? 'ai' : 'book';
    if (SU.mode === 'watch' && gm !== 'ai') { toast('全 AI 演出需要 AI 主持人'); return; }
    var s = {
      v: 1, id: uid('s'), modId: m.id, mod: MO.get(m.id) ? null : m, title: m.title, mode: SU.mode, gm: gm,
      opts: { style: SU.style, lines: SU.lines.slice(), veils: SU.veils.slice(), watch: SU.mode === 'watch' },
      party: party, scene: m.scenes[0].id, clues: [], done: {}, visited: [], lost: [], ero: 0, log: [], rolls: { n: 0, crit: 0, fumble: 0 }, aiCalls: 0,
      started: Date.now(), updated: Date.now(), ended: null, choices: [], wait: null
    };
    SET.style = SU.style; SET.lines = SU.lines.slice(); SET.veils = SU.veils.slice(); ls('warmth.trpg.settings', SET);
    SAVES.unshift(s); saveSaves(); ST.sessions++; saveSt();
    openGame(s, true);
  }
  function quickStart() {
    newSetup(pick(MO.LIST).id, false);
    if (!SU.ai.length) { var a = PREGENS.filter(function (c) { return c.kind === 'ai'; }); SU.ai = [pick(a).id]; }
    startSession(true);
  }
  function openGame(s, fresh) {
    var m = modById(s.modId, s); if (!m) { toast('找不到這個模組（可能已經刪除）'); return; }
    if (!Array.isArray(s.lost)) s.lost = [];
    s.ero = clamp(+s.ero || 0, 0, 100);
    G = { s: s, m: m, q: [], qi: 0, typing: 0, busy: false, check: null, auto: s.opts.watch, autoT: 0, hist: [] };
    S.screen = 'game';
    gameScreen();
    if (fresh) {
      push('sys', '', '冒險開始：《' + m.title + '》' + (s.gm === 'ai' ? '（AI 主持）' : '（書本模式）'));
      say('narr', '', m.hook);
      enterScene(s.scene, true);
      // AI 主持：朗讀完，主持人馬上接著開場（隊友打招呼、給選擇），一開始就看得出是 AI 在主持
      if (s.gm === 'ai' && !s.opts.watch) G.afterQ = function () { aiTurn(GM.OPENING || '【開場】請主持人接著開場。'); };
    } else {
      var last = s.log.filter(function (x) { return x.k !== 'sys' && x.k !== 'roll'; }).slice(-1)[0];
      setStage(s.scene);
      if (last) say(last.k, last.who, last.text, true); else say('narr', '', GM.sceneOf(m, s.scene).read);
      if (s.wait && s.wait.check) { var w = s.wait; G.afterQ = function () { askCheck(w.check, w.ctx); }; }
    }
    flush();
  }
  function leaveGame() {
    if (!G) return;
    clearTimeout(G.autoT); clearInterval(G.typing); if (G.ro) G.ro.disconnect(); G.s.updated = Date.now(); saveSaves(); G = null;
    app.classList.remove('full');
  }
  function persist() { if (!G) return; G.s.updated = Date.now(); if (G.s.log.length > 240) G.s.log = G.s.log.slice(-240); saveSaves(); }
  function push(k, who, text) { if (!G || !text) return; G.s.log.push({ k: k, who: who || '', text: String(text), t: Date.now() }); }
  // 段落佇列：一段一段顯示（打字機），全部顯示完才出現行動按鈕
  function say(k, who, text, quiet, npcId) { if (!text) return; G.q.push({ k: k, who: who || '', text: String(text), npc: npcId || '' }); if (!quiet) push(k, who, text); }

  function gameScreen() {
    var s = G.s, m = G.m;
    var h = '<div class="tr-game">';
    h += '<header class="tr-gtop"><button class="tr-ib" data-a="gmenu" aria-label="選單">' + ic('menu') + '</button><div class="tr-gt"><b>' + esc(m.title) + '</b><small id="trscn"></small></div>';
    h += '<button class="tr-ib" data-a="gdice" aria-label="擲骰">' + ic('dice') + '</button><button class="tr-ib" data-a="gclues" aria-label="線索">' + ic('scroll') + '<em id="trccount">0</em></button><button class="tr-xcard" data-a="xcard" aria-label="X 卡：跳過這段內容">X</button></header>';
    h += '<section class="tr-stage" id="trstage"><div class="tr-stage-bg" id="trbg"></div>' +
      '<div class="tr-cam"><div class="tr-scene" id="trscene"><div class="tr-lay back" id="trback"></div><div class="tr-ero" id="trero" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div></div>' +
      '<div class="tr-cast" id="trcast"></div><div class="tr-scene fr"><div class="tr-lay front" id="trfront"></div></div>' +
      '<div class="tr-hots" id="trhots"></div></div>' +
      '<div class="tr-fx" id="trfx"></div><div class="tr-ero-edge" id="treroe" aria-hidden="true"></div><div class="tr-flick" aria-hidden="true"></div><div class="tr-stage-vig"></div><div class="tr-map" id="trmap" hidden></div>' +
      '<div class="tr-scene-title" id="trstitle" aria-hidden="true"><i class="lb t"></i><i class="lb b"></i><div><small></small><b></b><em></em></div></div></section>';
    h += '<section class="tr-lower"><div class="tr-party" id="trparty"></div><div class="tr-box" id="trbox" role="log" aria-live="polite"></div><div class="tr-acts" id="tracts"></div></section>';
    h += '<div class="tr-check" id="trcheck" aria-live="polite"></div>';
    h += '</div>';
    page(h, true);
    $('#trbox').addEventListener('click', function () { advance(); });
    var st = $('#trstage');
    bindParallax(st);
    if (window.ResizeObserver) { G.ro = new window.ResizeObserver(function () { layoutHots(); }); G.ro.observe(st); }
    paintParty(); setStage(s.scene);
  }
  // 視差：滑鼠／觸控板移動時，遠景、人物、近景各動一點（手指觸控的裝置不做，改用緩慢的呼吸與車廂搖晃）
  function bindParallax(st) {
    if (!st || !window.matchMedia || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    var raf = 0, px = 0, py = 0;
    st.addEventListener('pointermove', function (e) {
      var r = st.getBoundingClientRect(); if (!r.width) return;
      px = clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1); py = clamp(((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1);
      if (!raf) raf = requestAnimationFrame(function () { raf = 0; st.style.setProperty('--px', px.toFixed(3)); st.style.setProperty('--py', py.toFixed(3)); });
    });
    st.addEventListener('pointerleave', function () { st.style.setProperty('--px', '0'); st.style.setProperty('--py', '0'); });
  }
  // 場景圖固定 1000×600，用 cover 方式放進舞台；熱點用同一套換算
  function stageFit() {
    var st = $('#trstage'); if (!st) return null;
    var w = st.clientWidth, h = st.clientHeight; if (!w || !h) return null;
    var sw = Math.max(w, h * 1000 / 600), sh = sw * 0.6, g = { w: w, h: h, sw: sw, sh: sh, x: (w - sw) / 2, y: (h - sh) / 2 };
    $$('.tr-scene', st).forEach(function (el) { el.style.width = sw.toFixed(1) + 'px'; el.style.height = sh.toFixed(1) + 'px'; el.style.left = g.x.toFixed(1) + 'px'; el.style.top = g.y.toFixed(1) + 'px'; });
    st.classList.toggle('wide', w >= 600);
    return g;
  }
  function layoutHots() {
    if (!G) return; var g = stageFit(), hw = $('#trhots'); if (!g || !hw) return;
    var st = $('#trstage'), lo = $('.tr-lower'), bot = g.h, M = 24;
    if (lo) { var r1 = st.getBoundingClientRect(), r2 = lo.getBoundingClientRect(); if (r2.top > r1.top + 40 && r2.top < r1.bottom - 4) bot = r2.top - r1.top; }
    $$('.tr-hot', hw).forEach(function (b) {
      var x = +b.getAttribute('data-x'), y = +b.getAttribute('data-y');
      var px = clamp(g.x + x / 1000 * g.sw, M, g.w - M), py = clamp(g.y + y / 600 * g.sh, M + 10, Math.max(M + 10, bot - M - 16));
      b.style.left = px.toFixed(1) + 'px'; b.style.top = py.toFixed(1) + 'px';
    });
  }
  function paintHots() {
    var hw = $('#trhots'); if (!hw || !G) return;
    var sc = GM.sceneOf(G.m, G.s.scene), done = G.s.done[sc.id] || {};
    hw.innerHTML = (sc.spots || []).filter(function (p) { return p.at; }).map(function (p) {
      var d = done[p.id] && done[p.id] !== 'miss';
      return '<button class="tr-hot' + (d ? ' done' : '') + (p.check ? ' chk' : '') + '" data-hot="' + esc(p.id) + '" data-x="' + p.at[0] + '" data-y="' + p.at[1] + '" aria-label="調查：' + esc(p.label) + '"><i></i><span>' + esc(p.label) + '</span></button>';
    }).join('');
    layoutHots();
  }
  function hotsOn(on) { var hw = $('#trhots'); if (hw && G) hw.classList.toggle('on', !!on && !G.s.ended && !G.s.opts.watch && !G.busy && !G.check); }
  // 黑暗從消失點長出來（transform 縮放，iPad 不卡）
  // 有縱深的場景（車廂、月台、小路）：黑暗從盡頭長過來；其他場景：從畫面四周往內收
  var DEEP = { train: 1, platform: 1, garden: 1, maze: 1, forest: 1, cave: 1 };
  function paintEro() {
    var el = $('#trero'), ed = $('#treroe'), st = $('#trstage'); if (!el || !G || !st) return;
    var f = SET.fx === 'soft' ? 0.55 : SET.fx === 'strong' ? 1.2 : 1, v = clamp((G.s.ero || 0) * f, 0, 110) / 100;
    var deep = !!DEEP[st.getAttribute('data-art')];
    el.style.setProperty('--e', (0.04 + Math.pow(v, 1.6) * 2.6).toFixed(3));
    el.style.opacity = deep && v > 0 ? Math.min(SET.fx === 'soft' ? 0.7 : 1, 0.35 + v * 2).toFixed(2) : '0';
    if (ed) { ed.style.setProperty('--e', (1.55 - v * (deep ? 0.55 : 0.85)).toFixed(3)); ed.style.opacity = v > 0 ? Math.min(1, 0.25 + v * 1.6).toFixed(2) : '0'; }
  }
  function paintFlick() {
    var st = $('#trstage'); if (!st || !G) return;
    var on = SET.fx !== 'soft' && (G.flick || (G.s.ero || 0) >= 45);
    if (on) st.setAttribute('data-flicker', SET.fx === 'strong' ? 'strong' : 'std'); else st.removeAttribute('data-flicker');
  }
  function paintMap() {
    var el = $('#trmap'); if (!el || !G) return;
    var m = G.m, s = G.s, ids = Array.isArray(m.map) && m.map.length > 1 ? m.map : null;
    if (!ids) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false; el.className = 'tr-map ' + (m.mapKind === 'train' ? 'train' : 'path');
    el.innerHTML = ids.map(function (id, i) {
      var sc = GM.sceneOf(m, id), cur = id === s.scene, seen = s.visited.indexOf(id) >= 0, lost = (s.lost || []).indexOf(id) >= 0, st = sc.art === 'platform';
      var lab = lost ? '✕' : (seen || cur) ? (sc.tag || sc.name.slice(0, 3)) : '？';
      return (i ? '<b class="' + (st || GM.sceneOf(m, ids[i - 1]).art === 'platform' ? 'gap' : '') + '"></b>' : '') + '<i class="' + (cur ? 'cur ' : '') + (seen ? 'seen ' : '') + (lost ? 'lost ' : '') + (st ? 'st' : '') + '" title="' + esc(lost ? '被黑暗吞沒了' : seen || cur ? sc.name : '還沒去過') + '">' + esc(lab) + '</i>';
    }).join('');
  }
  // 依場景決定粒子效果
  function fxKind(art, mood) {
    if (art === 'train') return mood === 'fog' ? 'mist' : mood === 'day' || mood === 'dark' ? '' : 'pass';
    if (art === 'window') return 'pass drip';
    if (art === 'platform') return mood === 'fog' ? 'mist' : 'dust';
    return { library: 'dust', archive: 'dust', study: 'dust', clocktower: 'rain', storm: 'rain', city: 'rain', garden: 'petal', tea: 'petal', maze: 'petal', clock: 'dust', forest: 'dust', night: 'dust', cave: 'dust', sea: 'mist' }[art] || 'dust';
  }
  function setStage(id, title) {
    if (!G) return;
    var sc = GM.sceneOf(G.m, id), art = sc.art || 'library', st = $('#trstage'), bg = $('#trbg'); if (!st || !bg) return;
    var opts = artOpts(sc, G.m), A = SCN ? SCN.render(art, opts) : null;
    bg.setAttribute('data-art', art);
    st.setAttribute('data-art', art); st.setAttribute('data-mood', opts.mood);
    st.toggleAttribute('data-light', A ? !!A.light : ['garden', 'tea', 'clock'].indexOf(art) >= 0);
    st.toggleAttribute('data-sway', art === 'train' || art === 'window');
    var key = art + '|' + JSON.stringify(opts);
    if (A && G.stageKey !== key) {
      G.stageKey = key; G.flick = !!A.flicker;
      swapLayer($('#trback'), A.back, !!title); swapLayer($('#trfront'), A.front, !!title);
      var ero = $('#trero'); ero.style.left = (A.vp[0] / 10).toFixed(2) + '%'; ero.style.top = (A.vp[1] / 6).toFixed(2) + '%';
    }
    $('#trscn').innerHTML = '<span>' + esc(sc.name) + '</span><button class="tr-gmb" id="trgmb" data-a="gmstat"></button>';
    paintGM();
    var fx = $('#trfx'), kind = fxKind(art, opts.mood), hh = '', n = 0;
    if (!SET.still && kind) n = /rain/.test(kind) ? 26 : /pass/.test(kind) ? 3 : /mist/.test(kind) ? 4 : 14;
    fx.className = 'tr-fx ' + kind;
    for (var i = 0; i < n; i++) hh += '<i style="left:' + Math.round(Math.random() * 100) + '%;animation-duration:' + (/rain/.test(kind) ? 0.6 + Math.random() * 0.5 : /pass/.test(kind) ? 4 + Math.random() * 5 : /mist/.test(kind) ? 26 + Math.random() * 18 : 6 + Math.random() * 6).toFixed(2) + 's;animation-delay:-' + (Math.random() * (/pass/.test(kind) ? 9 : 6)).toFixed(2) + 's"></i>';
    if (/drip/.test(kind) && !SET.still) for (var k = 0; k < 9; k++) hh += '<s style="left:' + (18 + Math.random() * 64).toFixed(1) + '%;top:' + (12 + Math.random() * 30).toFixed(1) + '%;animation-duration:' + (5 + Math.random() * 6).toFixed(2) + 's;animation-delay:-' + (Math.random() * 8).toFixed(2) + 's"></s>';
    fx.innerHTML = hh;
    var npcs = (sc.npcs || []).map(function (nid) { return G.m.npcs.filter(function (x) { return x.id === nid; })[0]; }).filter(Boolean);
    var cast = $('#trcast'); cast.setAttribute('data-n', npcs.length); cast.innerHTML = npcs.map(function (n) { return sprite(n, false); }).join('');
    $('#trccount').textContent = G.s.clues.length;
    paintEro(); paintFlick(); paintMap(); paintHots(); hotsOn(false);
    if (title) {
      var t = $('#trstitle'), idx = G.m.scenes.indexOf(sc);
      t.querySelector('small').textContent = 'SCENE ' + (idx >= 0 ? idx + 1 : '·');
      t.querySelector('b').textContent = sc.name; t.querySelector('em').textContent = G.m.title;
      t.classList.remove('on'); void t.offsetWidth; t.classList.add('on'); SND.play('scene');
    }
  }
  // 新的場景圖淡入，舊的淡出後移除
  function swapLayer(box, svg, fade) {
    if (!box) return;
    var olds = Array.prototype.slice.call(box.children);
    if (!svg) { olds.forEach(function (o) { o.remove(); }); return; }
    var nb = document.createElement('div'); nb.className = 'tr-art'; nb.innerHTML = uniq(svg);
    if (fade && olds.length && !SET.still) {
      nb.classList.add('in'); box.appendChild(nb); void nb.offsetWidth; nb.classList.remove('in');
      olds.forEach(function (o) { o.classList.add('out'); });
      setTimeout(function () { olds.forEach(function (o) { o.remove(); }); }, 950);
    } else { olds.forEach(function (o) { o.remove(); }); box.appendChild(nb); }
  }
  function paintParty() {
    if (!G) return; var el = $('#trparty'); if (!el) return;
    el.innerHTML = G.s.party.map(function (c) { return '<div class="tr-pm' + (c.down ? ' down' : '') + '">' + avatar(c, 'xs') + '<em>' + esc(c.name) + '</em><span class="tr-bars"><i style="--v:' + (c.hpNow / c.hp).toFixed(2) + '"></i><i class="m" style="--v:' + (c.mindNow / c.mind).toFixed(2) + '"></i></span><small>' + '♥'.repeat(Math.max(0, c.warmth)) + '</small></div>'; }).join('');
  }
  function enterScene(id, first) {
    var s = G.s, sc = GM.sceneOf(G.m, id); s.scene = sc.id;
    if (s.visited.indexOf(sc.id) < 0) s.visited.push(sc.id);
    if (sc.ero != null) s.ero = sc.ero;
    loseScenes(sc.lose);
    G.sceneChange = sc.id;
    if (s.gm === 'book' || first) say('narr', '', sc.read);
    persist();
  }

  function loseScenes(ids) {
    var s = G.s, gone = [];
    (ids || []).forEach(function (x) { var t = G.m.scenes.filter(function (y) { return y.id === x; })[0]; if (t && !t.end && x !== s.scene && s.lost.indexOf(x) < 0) { s.lost.push(x); gone.push(t.name); } });
    if (gone.length) say('sys', '', '「' + gone.join('」「') + '」被黑暗吞沒了，再也回不去。');
  }
  function lostTo(id) { return !!G && (G.s.lost || []).indexOf(id) >= 0; }
  // 一段一段播放
  function flush() {
    if (!G) return;
    if (G.sceneChange) { var id = G.sceneChange; G.sceneChange = null; setStage(id, true); }
    if (G.qi < G.q.length) { showSeg(G.q[G.qi]); return; }
    G.q = []; G.qi = 0;
    if (G.afterQ) { var f = G.afterQ; G.afterQ = null; f(); return; }
    renderActs();
  }
  function whoTag(seg) {
    if (!seg.who) return '';
    var face = '';
    if (seg.npc && SCN) { var n = G.m.npcs.filter(function (x) { return x.id === seg.npc; })[0]; if (n) face = '<span class="tr-who-face">' + SCN.bust(n) + '</span>'; }
    else if (seg.k === 'ai' || seg.k === 'pc') { var c = G.s.party.filter(function (x) { return x.name === seg.who; })[0]; if (c) face = avatar(c, 'xs'); }
    return '<div class="tr-who">' + face + '<span>' + esc(seg.who) + '</span></div>';
  }
  function showSeg(seg) {
    var box = $('#trbox'); if (!box) return;
    clearInterval(G.typing); G.typing = 0; hotsOn(false);
    var who = whoTag(seg), prev = (G.hist || []).slice(-2);
    box.innerHTML = prev.map(function (x) { return '<div class="tr-old">' + x + '</div>'; }).join('') + '<div class="tr-cur">' + who + '<p class="tr-say ' + (seg.k === 'narr' ? 'narr' : '') + '"></p></div>';
    G.hist = prev.concat([(seg.who ? '<div class="tr-who"><span>' + esc(seg.who) + '</span></div>' : '') + '<p class="tr-say">' + esc(seg.text) + '</p>']);
    $$('.tr-sprite').forEach(function (sp) { sp.classList.toggle('on', !!seg.npc && sp.getAttribute('data-npc') === seg.npc); });
    var p = box.querySelector('.tr-cur .tr-say'), text = seg.text, i = 0, sp = { slow: 45, mid: 22, fast: 9, now: 0 }[SET.speed] || 22;
    $('#tracts').innerHTML = '<div class="tr-choices"><button class="tr-ch" data-a="next">' + ic('play') + (G.qi < G.q.length - 1 ? '下一段' : '繼續') + '</button>' + (G.q.length - G.qi > 2 ? '<button class="tr-ch" data-a="skipall">全部顯示</button>' : '') + '</div>';
    box.scrollTop = box.scrollHeight;
    if (!sp || SET.still) { p.textContent = text; p.insertAdjacentHTML('beforeend', '<span class="tr-caret"></span>'); box.scrollTop = box.scrollHeight; return; }
    G.typing = setInterval(function () {
      i += 2; p.textContent = text.slice(0, i); box.scrollTop = box.scrollHeight;
      if (i >= text.length) { clearInterval(G.typing); G.typing = 0; p.insertAdjacentHTML('beforeend', '<span class="tr-caret"></span>'); }
    }, sp);
  }
  function advance() {
    if (!G || G.busy) return;
    if (G.typing) { clearInterval(G.typing); G.typing = 0; var p = $('#trbox .tr-cur .tr-say'), seg = G.q[G.qi]; if (p && seg) { p.textContent = seg.text; p.insertAdjacentHTML('beforeend', '<span class="tr-caret"></span>'); } return; }
    if (G.qi < G.q.length) { G.qi++; flush(); }
  }
  function skipAll() {
    if (!G) return; clearInterval(G.typing); G.typing = 0;
    var box = $('#trbox'), rest = G.q.slice(G.qi);
    box.innerHTML = rest.map(function (seg) { return (seg.who ? '<div class="tr-who">' + esc(seg.who) + '</div>' : '') + '<p class="tr-say">' + esc(seg.text) + '</p>'; }).join('<hr style="border:0;border-top:1px dashed rgba(0,0,0,.15);margin:10px 0">');
    G.qi = G.q.length; flush();
  }

  // 行動按鈕
  function renderActs() {
    if (!G) return; var s = G.s, sc = GM.sceneOf(G.m, s.scene), el = $('#tracts'); if (!el) return;
    if (s.ended) { el.innerHTML = '<div class="tr-choices"><button class="tr-ch fin" data-a="showend">' + ic('star') + '看結局</button></div>'; return; }
    var h = '';
    if (s.gm === 'book') {
      var done = s.done[sc.id] || {};
      if (sc.spots && sc.spots.length) h += '<div class="tr-choices">' + sc.spots.map(function (p) { var d = done[p.id]; return '<button class="tr-ch' + (d && d !== 'miss' ? ' done' : '') + '" data-spot="' + esc(p.id) + '">' + ic(p.check ? 'dice' : 'mag') + esc(p.label) + (p.check ? '<small style="opacity:.7">（' + RU.ATTR_ZH[p.check.attr] + '）</small>' : '') + (d && d !== 'miss' ? ic('check') : '') + '</button>'; }).join('') + '</div>';
      if (sc.finale) h += '<div class="tr-choices">' + finaleOpts(sc).map(function (f) { return '<button class="tr-ch fin' + (f.ok ? '' : ' lock') + '" data-fin="' + f.i + '">' + ic(f.ok ? 'star' : 'lock') + esc(f.label) + '</button>'; }).join('') + '</div>';
      else if (sc.exits && sc.exits.length) h += '<div class="tr-choices">' + sc.exits.map(function (x, i) { var gone = lostTo(x.to), ok = !gone && haveAll(x.need); return '<button class="tr-ch go' + (ok ? '' : ' lock') + (gone ? ' gone' : '') + '" data-exit="' + i + '">' + ic(ok ? 'door' : 'lock') + esc(x.label) + (gone ? '<small>（被黑暗吞沒了）</small>' : '') + '</button>'; }).join('') + '</div>';
    } else if (s.opts.watch) {
      if (G.err) { G.auto = false; clearTimeout(G.autoT); h += errActs(); }
      h += '<div class="tr-choices"><button class="tr-ch go" data-a="watchnext">' + ic('play') + '下一輪</button><button class="tr-ch" data-a="watchauto">' + (G.auto ? '暫停自動播放' : '自動播放') + '</button></div>';
      if (G.auto && !G.busy) { clearTimeout(G.autoT); G.autoT = setTimeout(function () { if (G && G.auto && !G.busy && !G.check && S.screen === 'game') aiTurn('（隊伍繼續行動：請讓 AI 隊員自己決定下一步，推進故事）'); }, 2600); }
    } else {
      if (G.err) h += errActs();
      if (s.choices && s.choices.length) h += '<div class="tr-choices">' + s.choices.map(function (c, i) { return '<button class="tr-ch go" data-choice="' + i + '">' + ic('chat') + esc(c) + '</button>'; }).join('') + '</div>';
      var chips = [];
      (sc.spots || []).forEach(function (p) { chips.push('<button class="tr-ch" data-aispot="' + esc(p.id) + '">' + ic('mag') + esc(p.label) + '</button>'); });
      if (sc.finale) finaleOpts(sc).forEach(function (f) { chips.push('<button class="tr-ch fin' + (f.ok ? '' : ' lock') + '" data-fin="' + f.i + '">' + ic(f.ok ? 'star' : 'lock') + esc(f.label) + '</button>'); });
      else (sc.exits || []).forEach(function (x, i) { if (!lostTo(x.to)) chips.push('<button class="tr-ch" data-aiexit="' + i + '">' + ic('door') + esc(x.label) + '</button>'); });
      if (chips.length) h += '<div class="tr-choices">' + chips.join('') + '</div>';
      h += '<div class="tr-input"><textarea id="trsay" rows="1" maxlength="400" placeholder="你想做什麼？說什麼？（例如：我翻開那本日誌）"></textarea><button class="tr-btn pri" data-a="send" aria-label="送出">' + ic('send') + '</button></div>';
    }
    el.innerHTML = h;
    paintHots(); hotsOn(true);
  }
  function errActs() {
    return '<div class="tr-choices"><button class="tr-ch fin" data-a="retry">' + ic('refresh') + '再試一次</button>' + (G.errSet || AIE.state === 'demo' ? '<button class="tr-ch" data-a="aisetup">' + ic('gear') + '去 AI 設定</button>' : '') + (G.s.opts.watch ? '' : '<button class="tr-ch" data-a="tobook">' + ic('book') + '改用書本模式繼續</button>') + '</div>';
  }
  function haveAll(need) { return !need || !need.length || need.every(function (c) { return G.s.clues.indexOf(c) >= 0; }); }
  // 同一個結局只顯示一個選項：有條件符合的就用那個，都不符合就顯示第一個（鎖住）
  function finaleOpts(sc) {
    var by = {}, out = [];
    sc.finale.forEach(function (f, i) { var ok = haveAll(f.need); var cur = by[f.ending]; if (!cur) { by[f.ending] = { i: i, label: f.label, ok: ok, hint: f.hint }; out.push(by[f.ending]); } else if (!cur.ok && ok) { cur.i = i; cur.label = f.label; cur.ok = true; } });
    return out;
  }

  // ───────── 書本模式 ─────────
  function bookSpot(id) {
    var s = G.s, sc = GM.sceneOf(G.m, s.scene), p = (sc.spots || []).filter(function (x) { return x.id === id; })[0]; if (!p) return;
    s.done[sc.id] = s.done[sc.id] || {};
    if (!p.check) {
      say('narr', '', p.text); if (p.clue) gainClue(p.clue);
      s.done[sc.id][p.id] = 'ok'; persist(); flush(); return;
    }
    var prev = s.done[sc.id][p.id];
    if (prev && prev !== 'miss') { var r0 = p.check[prev] || {}; say('narr', '', r0.text || p.text || ''); flush(); return; }
    askCheck({ who: bestFor(p.check.attr), attr: p.check.attr, why: p.check.why, mod: 0 }, { spot: p.id, scene: sc.id });
  }
  function bestFor(attr) {
    var pc = G.s.party.filter(function (c) { return c.kind === 'pc' && !c.down; })[0];
    return (pc || G.s.party.filter(function (c) { return !c.down; })[0] || G.s.party[0]).name;
  }
  function bookExit(i) {
    var sc = GM.sceneOf(G.m, G.s.scene), x = sc.exits[i]; if (!x) return;
    if (lostTo(x.to)) { toast('那裡已經被黑暗吞沒了'); return; }
    if (!haveAll(x.need)) { toast('好像還少了什麼線索……'); return; }
    push('pc', partyLead(), x.label);
    enterScene(x.to); flush();
  }
  function partyLead() { var pc = G.s.party.filter(function (c) { return c.kind === 'pc'; })[0]; return pc ? pc.name : '隊伍'; }
  function doFinale(i) {
    var sc = GM.sceneOf(G.m, G.s.scene), f = sc.finale && sc.finale[i]; if (!f) return;
    if (!haveAll(f.need)) { toast(f.hint || '你們還沒準備好做這個選擇'); return; }
    if (G.s.gm === 'ai') { aiTurn('【最終抉擇】' + f.label + '（結局 ' + f.ending + '）。請用 300 字以內描寫這一刻和隊友的反應，ending 填 "' + f.ending + '"。', f.ending); return; }
    push('pc', partyLead(), f.label);
    finish(f.ending);
  }

  // ───────── 檢定 ─────────
  function memberBy(name) { return G.s.party.filter(function (c) { return c.name === name; })[0] || G.s.party[0]; }
  function askCheck(req, ctx) {
    var c = memberBy(req.who), el = $('#trcheck'); if (!el || !c) return;
    G.check = { req: req, ctx: ctx || {}, c: c, res: null, tag: '' };
    hotsOn(false);
    G.s.wait = { check: req, ctx: ctx || {} }; persist();
    var auto = c.kind === 'ai' || G.s.opts.watch;
    var h = '<h4>' + esc(c.name) + '・' + RU.ATTR_ZH[req.attr] + '檢定<small>' + esc(req.why || '') + '</small></h4>';
    h += '<p class="tr-formula">2D6 ' + fmtMod(c.attrs[req.attr] || 0) + ' ' + RU.ATTR_ZH[req.attr] + (req.mod ? '　情境 ' + fmtMod(req.mod) : '') + (c.down ? '　倒下：劣勢' : '') + '</p>';
    h += '<div class="tr-dice" id="trdice">' + die6(1) + die6(1) + (c.down ? die6(1) : '') + '</div><div class="tr-band" id="trband"></div>';
    if (!auto && c.tags && c.tags.length) h += '<div class="tr-opts">' + c.tags.map(function (t) { return '<button class="tr-chip" data-tag="' + esc(t) + '">特長：' + esc(t) + '（+1）</button>'; }).join('') + '</div>';
    h += '<div class="tr-btns" id="trcbtn">' + (auto ? '' : '<button class="tr-btn pri wide" data-a="doroll">' + ic('dice') + '擲骰</button>') + '</div>';
    el.innerHTML = h; el.classList.add('on');
    renderActsBusy();
    if (auto) setTimeout(rollCheck, 700);
  }
  function renderActsBusy() { var a = $('#tracts'); if (a) a.innerHTML = ''; }
  function fmtMod(v) { return (v >= 0 ? '+' : '−') + Math.abs(v); }
  var PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  function face(n) { return '<div class="tr-face f' + n + '">' + PIPS[n].map(function (k) { return '<i style="grid-area:' + (Math.floor((k - 1) / 3) + 1) + '/' + ((k - 1) % 3 + 1) + '"></i>'; }).join('') + '</div>'; }
  function die6(v) { return '<div class="tr-die" data-v="' + v + '">' + [1, 2, 3, 4, 5, 6].map(face).join('') + '</div>'; }
  var ROT = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
  function spinTo(el, v, k) {
    var r = ROT[v], sx = 360 * (2 + (k % 2)), sy = 360 * (2 + ((k + 1) % 2));
    el.style.transform = 'rotateX(' + (r[0] + sx) + 'deg) rotateY(' + (r[1] + sy) + 'deg)';
  }
  function rollCheck() {
    if (!G || !G.check || G.check.res) return;
    var C = G.check, c = C.c, req = C.req;
    var res = RU.check({ attr: c.attrs[req.attr] || 0, mod: req.mod, adv: c.down ? -1 : 0, tag: !!C.tag });
    C.res = res; SND.play('dice');
    var dice = $$('#trdice .tr-die');
    dice.forEach(function (d, k) { d.style.transition = 'none'; d.style.transform = 'rotateX(0) rotateY(0)'; void d.offsetWidth; d.style.transition = ''; spinTo(d, res.dice[k] || 1, k); d.classList.toggle('drop', res.kept.indexOf(k) < 0); });
    $('#trcbtn').innerHTML = '';
    setTimeout(function () { showBand(); }, SET.still ? 50 : 1200);
  }
  function showBand() {
    if (!G || !G.check) return;
    var C = G.check, res = C.res, b = $('#trband'), c = C.c;
    b.className = 'tr-band ' + res.band + ' on';
    b.innerHTML = RU.BANDS[res.band].zh + (res.crit ? '・奇蹟' : res.fumble ? '・險境' : '') + '<small>' + esc(RU.resultText(res, C.req.attr)) + '</small>';
    SND.play(res.band);
    var auto = c.kind === 'ai' || G.s.opts.watch, h = '';
    if (!auto && res.band !== 'full' && !res.boosted && !res.fumble && c.warmth > 0) h += '<button class="tr-btn" data-a="boost">♥ 花 1 點餘溫 +2（剩 ' + c.warmth + '）</button>';
    h += '<button class="tr-btn pri" data-a="acceptroll">' + ic('check') + '繼續</button>';
    $('#trcbtn').innerHTML = h;
    if (auto) setTimeout(acceptRoll, 1300);
  }
  function boostRoll() {
    var C = G && G.check; if (!C || !C.res || C.res.boosted || C.c.warmth <= 0) return;
    C.c.warmth--; C.res = RU.boost(C.res); paintParty(); showBand();
  }
  function acceptRoll() {
    var C = G && G.check; if (!C || !C.res) return;
    G.check = null; G.s.wait = null; $('#trcheck').classList.remove('on');
    var res = C.res, s = G.s;
    s.rolls.n++; ST.rolls++; if (res.crit) { s.rolls.crit++; ST.crits++; achieve('crit'); } if (res.fumble) { s.rolls.fumble++; ST.fumbles++; achieve('fumble'); } saveSt();
    var line = C.c.name + ' 的' + RU.resultText(res, C.req.attr);
    push('roll', '', line);
    if (C.ctx.spot) {
      var sc = GM.sceneOf(G.m, C.ctx.scene), p = sc.spots.filter(function (x) { return x.id === C.ctx.spot; })[0], out = (p && p.check[res.band]) || {};
      say('narr', '', out.text || (res.band === 'miss' ? '事情沒有照計畫走。' : '你做到了。'));
      if (out.clue) gainClue(out.clue);
      effect(C.c, out.hp || 0, out.mind || 0);
      s.done[sc.id] = s.done[sc.id] || {}; s.done[sc.id][p.id] = res.band;
      if (res.crit && C.c.warmth < 3) { C.c.warmth++; say('sys', '', '奇蹟！' + C.c.name + ' 回復 1 點餘溫。'); }
      persist(); paintParty(); flush(); return;
    }
    // AI 主持：把結果交回主持人
    aiTurn('【檢定結果】' + line + '（' + RU.BANDS[res.band].note + '）。請描寫結果並繼續故事。');
  }
  function effect(c, hp, mind) {
    if (!hp && !mind) return;
    c.hpNow = clamp(c.hpNow + hp, 0, c.hp); c.mindNow = clamp(c.mindNow + mind, 0, c.mind);
    var was = c.down; c.down = c.hpNow <= 0 || c.mindNow <= 0;
    var t = c.name + (hp ? ' 體力 ' + (hp > 0 ? '+' : '') + hp : '') + (mind ? ' 心神 ' + (mind > 0 ? '+' : '') + mind : '');
    push('sys', '', t); toast(t);
    if (c.down && !was) say('sys', '', c.name + (c.hpNow <= 0 ? ' 撐不住倒下了' : ' 心神失控了') + '——之後的檢定會變成劣勢。');
    paintParty();
  }
  function gainClue(id) {
    var s = G.s; if (s.clues.indexOf(id) >= 0) return;
    var c = G.m.clues.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    s.clues.push(id); ST.clues++; saveSt(); push('sys', '', '找到線索：' + c.name);
    SND.play('clue');
    var game = $('.tr-game'); if (game && !SET.still) { var f = document.createElement('div'); f.className = 'tr-clue-fly'; f.innerHTML = '<div class="tr-clue"><b>' + ic('scroll') + ' ' + esc(c.name) + '</b><p>' + esc(c.text) + '</p></div>'; game.appendChild(f); setTimeout(function () { f.remove(); }, 2300); }
    var n = $('#trccount'); if (n) n.textContent = s.clues.length;
  }

  // ───────── AI 主持 ─────────
  /** 主持人寫字時：上一段留著看，底下是「正在寫」 */
  // top：放在最上面（錯誤訊息一定要看得到；按鈕出現後文字框會變矮）
  function boxNote(html, top) {
    var box = $('#trbox'); if (!box) return;
    var prev = (G.hist || []).slice(-2), last = prev.pop(), past = prev.map(function (x) { return '<div class="tr-old">' + x + '</div>'; }).join('') + (last ? '<div class="tr-cur tr-dim">' + last + '</div>' : '');
    box.innerHTML = top ? html + (last ? '<div class="tr-cur tr-dim">' + last + '</div>' : '') : past + html;
    box.scrollTop = top ? 0 : box.scrollHeight;
  }
  function aiTurn(act, forceEnd) {
    if (!G || G.busy) return;
    var s = G.s, m = G.m;
    G.lastAct = act; G.forceEnd = forceEnd || null;
    // 已經知道沒連上（單獨打開、示範模式）：不送出，直接說明
    if (!aiOk() && (AIE.state === 'offline' || AIE.state === 'demo')) { aiFail({ message: AIE.state === 'offline' ? 'offline' : '' }, AI_MSG[AIE.state], AIE.state === 'demo'); return; }
    G.busy = true; G.err = null; G.errSet = false; hotsOn(false);
    boxNote('<div class="tr-think">' + ic('quill') + '主持人正在寫<i></i><i></i><i></i></div>');
    renderActsBusy(); paintGM();
    var sys = GM.system(m, s), pr = GM.prompt(m, s, act);
    s.aiCalls++; ST.aiTurns++; saveSt();
    W.api('/api/ai/design', { body: { system: sys, prompt: pr, maxTokens: 1800, fast: true, timeoutMs: 90000 } }).then(function (r) {
      if (!G || G.s !== s) return;
      var o = GM.parse(r && r.text, m, s);
      if (!o.narration && !o.party.length && !o.npc.length) throw new Error('模型沒有寫出內容');
      G.busy = false; if (AIE.state !== 'ai') { AIE.state = 'ai'; } paintGM();
      applyGM(o);
    }).catch(function (e) {
      if (!G || G.s !== s) return;
      var x = aiErr(e); aiFail(e, x.msg, x.set);
    });
  }
  function aiFail(e, msg, set) {
    G.busy = false; G.err = msg || '主持人沒有回應'; G.errSet = !!set;
    if (e && e.message === 'offline') AIE.state = 'offline';
    boxNote('<p class="tr-say tr-errline">' + ic('alert') + esc(G.err) + '</p>', true);
    paintGM(); renderActs();
  }
  /** 遊戲上方的主持人燈：AI 主持（綠＝連上、琥珀＝正在寫、紅＝沒有回應）／書本模式 */
  function paintGM() {
    var b = G && $('#trgmb'); if (!b) return;
    var ai = G.s.gm === 'ai', st = !ai ? 'book' : G.busy ? 'busy' : G.err ? 'err' : aiOk() ? 'ok' : AIE.state === 'unknown' ? 'busy' : 'err';
    b.className = 'tr-gmb ' + st;
    b.innerHTML = '<i></i>' + (ai ? 'AI 主持' : '書本模式');
    b.setAttribute('aria-label', ai ? (st === 'ok' ? 'AI 主持人：已連上' : st === 'busy' ? 'AI 主持人：正在寫' : 'AI 主持人：沒有回應') : '書本模式');
  }
  function gmSheet() {
    if (!G) return;
    var s = G.s, ai = s.gm === 'ai';
    var h = '<div class="tr-sheet"><header><b>主持人</b><button class="tr-ib" data-a="closesheet">' + ic('close') + '</button></header>';
    if (ai) {
      if (G.err) h += '<p class="tr-aist warn"><i></i><span>上一次沒有回應<small>' + esc(G.err) + '</small></span></p>';
      else h += aiLine();
      h += '<p class="tr-note" style="margin:10px 0 0">這一團已經請主持人寫了 ' + s.aiCalls + ' 次（用你自己的 AI 額度）。</p>';
    } else {
      h += '<p class="tr-aist book"><i></i><span>書本模式<small>照模組寫好的分支走，不會用到 AI。</small></span></p>';
      h += '<div style="margin-top:10px">' + aiLine() + '</div>';
    }
    h += '<div class="tr-btns" style="margin-top:14px">';
    if (ai) h += '<button class="tr-btn" data-a="tobook">' + ic('book') + '改用書本模式繼續</button>';
    else if (aiOk()) h += '<button class="tr-btn pri" data-a="toai">' + ic('quill') + '改用 AI 主持人繼續</button>';
    // 書本模式那一行（aiLine）已經帶了「去 AI 設定／再確認一次」，這裡只在 AI 主持出錯時補上
    if (ai && (G.err || !aiOk()) && W.live) h += '<button class="tr-btn" data-a="aisetup">' + ic('gear') + '去 AI 設定</button><button class="tr-btn" data-a="airecheck">' + ic('refresh') + '再確認一次</button>';
    h += '</div></div>';
    openSheet(h);
  }
  function toAI() {
    if (!aiOk()) { toast(AI_MSG[AIE.state], 3600); return; }
    closeSheet();
    var s = G.s; s.gm = 'ai'; G.err = null; s.choices = []; persist();
    push('sys', '', '改成 AI 主持人。');
    setStage(s.scene);
    aiTurn('【換成 AI 主持】玩家剛從書本模式改成由你主持。請接著目前的場景，用 150 字以內描寫眼前的狀況，讓 AI 隊友（如果有）各說一句話，給 3 個選擇。不要重複前面說過的內容。');
  }
  function applyGM(o) {
    var s = G.s, m = G.m;
    if (o.scene) enterScene(o.scene);
    if (o.narration) say('narr', '', o.narration);
    o.npc.forEach(function (x) { var n = m.npcs.filter(function (y) { return y.id === x.id; })[0]; if (n) say('npc', n.name, x.say, false, n.id); });
    o.party.forEach(function (x) { say('ai', x.name, (x.act ? '（' + x.act + '）' : '') + (x.say || '')); });
    o.clues.forEach(gainClue);
    o.effects.forEach(function (e) { var c = memberBy(e.who); if (c) effect(c, e.hp, e.mind); });
    if (o.erosion) s.ero = clamp((s.ero || 0) + o.erosion, 0, 100);
    if (o.lose && o.lose.length) loseScenes(o.lose);
    if (!o.scene) { paintEro(); paintFlick(); paintMap(); }
    s.choices = o.choices;
    var end = G.forceEnd || o.ending; G.forceEnd = null;
    if (end) { persist(); G.afterQ = function () { finish(end); }; flush(); return; }
    if (o.check) { var req = o.check; G.afterQ = function () { askCheck(req, {}); }; }
    persist(); flush();
  }
  function sendText(t) {
    t = String(t || '').trim(); if (!t || !G || G.busy) return;
    var who = partyLead();
    push('pc', who, t);
    aiTurn(who + '：' + t);
  }

  // ───────── 結局 ─────────
  function finish(endId) {
    if (!G) return;
    var s = G.s, m = G.m, e = m.endings.filter(function (x) { return x.id === endId; })[0] || m.endings[m.endings.length - 1];
    s.ended = { id: e.id, at: Date.now() }; s.wait = null;
    ST.finished++; ST.endings[m.id] = ST.endings[m.id] || {}; ST.endings[m.id][e.id] = Date.now(); saveSt();
    achieve('first'); if (e.kind === 'best') achieve('best'); if (s.clues.length >= m.clues.length && m.clues.length) achieve('clues');
    if (Object.keys(ST.endings[m.id]).length >= m.endings.length) achieve('collector');
    if (s.opts.watch) achieve('watcher'); if (m.source === 'ai') achieve('improv');
    push('sys', '', '結局：' + e.name);
    persist(); SND.play('end');
    var id = s.id; leaveGame(); endScreen(id);
  }
  function endScreen(id) {
    var s = SAVES.filter(function (x) { return x.id === id; })[0]; if (!s || !s.ended) { go('runs'); return; }
    S.screen = 'end'; S.tab = 'runs';
    var m = modById(s.modId, s), e = m.endings.filter(function (x) { return x.id === s.ended.id; })[0];
    var h = '<div class="tr-end">' + crest() + '<p class="tr-kind">' + ({ best: 'TRUE END', normal: 'END', bad: 'BAD END' })[e.kind] + '</p><h2>' + esc(e.name) + '</h2></div>';
    h += '<div class="tr-read">' + esc(e.text) + '</div>';
    h += '<div class="tr-results"><div><b>' + s.clues.length + '／' + m.clues.length + '</b><small>線索</small></div><div><b>' + s.rolls.n + '</b><small>擲骰</small></div><div><b>' + s.rolls.crit + '</b><small>奇蹟</small></div></div>';
    var got = ST.endings[m.id] || {};
    h += '<h3 class="tr-h3">結局收藏<small>' + Object.keys(got).length + '／' + m.endings.length + '</small></h3><div class="tr-tags">' + m.endings.map(function (x) { return '<span class="tr-tag' + (got[x.id] ? ' ok' : '') + '">' + (got[x.id] ? esc(x.name) : '？？？') + '</span>'; }).join('') + '</div>';
    h += '<h3 class="tr-h3">隊伍<small>Party</small></h3><div class="tr-cards">' + s.party.map(function (c) { return '<div class="tr-pc">' + avatar(c) + '<span><b>' + esc(c.name) + '</b><small>體力 ' + c.hpNow + '／' + c.hp + '・心神 ' + c.mindNow + '／' + c.mind + '・餘溫 ' + c.warmth + '</small></span></div>'; }).join('') + '</div>';
    h += '<div class="tr-btns" style="margin-top:18px"><button class="tr-btn" data-a="endlog">' + ic('log') + '冒險紀錄</button><button class="tr-btn" data-spoilmod="' + esc(m.id) + '">' + ic('eye') + '真相（劇透解禁）</button><button class="tr-btn pri" data-setup="' + esc(m.id) + '">' + ic('refresh') + '再玩一次</button><button class="tr-btn" data-tab="hall">' + ic('hall') + '回大廳</button></div>';
    S.endId = id;
    page(top('冒險結束', 'The end') + h);
  }

  // ───────── 遊戲選單、線索、紀錄、X 卡 ─────────
  function menuSheet() {
    if (!G) return;
    var h = '<div class="tr-sheet"><header><b>' + esc(G.m.title) + '</b><button class="tr-ib" data-a="closesheet">' + ic('close') + '</button></header><div class="tr-menu">';
    h += '<button data-a="gclues">' + ic('scroll') + '線索筆記本<small>' + G.s.clues.length + '／' + G.m.clues.length + '</small></button>';
    h += '<button data-a="glog">' + ic('log') + '冒險紀錄<small>' + G.s.log.length + ' 則</small></button>';
    h += '<button data-a="gparty">' + ic('users') + '隊伍<small>' + G.s.party.length + ' 人</small></button>';
    h += '<button data-a="gdice">' + ic('dice') + '自由擲骰</button>';
    h += '<button data-a="gmstat">' + ic('quill') + '主持人<small>' + (G.s.gm === 'ai' ? (G.err ? 'AI・沒有回應' : aiOk() ? 'AI・已連上' : 'AI・' + ({ offline: '沒有連上', demo: '還沒設定', err: '確認不到', unknown: '確認中' })[AIE.state]) : '書本模式') + '</small></button>';
    h += '<button data-a="settings">' + ic('gear') + '設定<small>文字速度、音效</small></button>';
    h += '<button data-a="savequit">' + ic('hall') + '存檔並離開<small>下次從「我的冒險」繼續</small></button>';
    h += '</div><p class="tr-note" style="margin-top:10px">' + (G.s.gm === 'ai' ? '這一團已經請主持人寫了 ' + G.s.aiCalls + ' 次（用你自己的 AI 額度）。' : '書本模式不會用到 AI。') + '</p></div>';
    openSheet(h);
  }
  function cluesSheet(list, m) {
    var h = '<div class="tr-sheet"><header><b>線索筆記本</b><button class="tr-ib" data-a="closesheet">' + ic('close') + '</button></header>';
    h += list.length ? '<div class="tr-clues">' + list.map(function (id, i) { var c = m.clues.filter(function (x) { return x.id === id; })[0]; return c ? '<div class="tr-clue" style="--r:' + ((i % 3) - 1) * 0.8 + 'deg"><b>' + esc(c.name) + '</b><p>' + esc(c.text) + '</p></div>' : ''; }).join('') + '</div>' : '<div class="tr-empty">' + ic('scroll') + '還沒有找到線索。調查場景裡的東西看看。</div>';
    h += '</div>'; openSheet(h);
  }
  function logSheet(s) {
    var h = '<div class="tr-sheet"><header><b>冒險紀錄</b><button class="tr-ib" data-a="closesheet">' + ic('close') + '</button></header><div class="tr-log">';
    h += s.log.map(function (x) { return '<p class="' + (x.k === 'sys' ? 'sys' : x.k === 'roll' ? 'roll' : '') + '">' + (x.who ? '<b>' + esc(x.who) + '</b>' : '') + esc(x.text) + '</p>'; }).join('');
    h += '</div><div class="tr-btns" style="margin-top:12px"><button class="tr-btn sm" data-a="copylog">' + ic('copy') + '複製全文</button></div></div>';
    openSheet(h, { log: s.id });
  }
  function partySheet() {
    var h = '<div class="tr-sheet"><header><b>隊伍</b><button class="tr-ib" data-a="closesheet">' + ic('close') + '</button></header><div class="tr-cards">';
    h += G.s.party.map(function (c) { return '<div class="tr-pc">' + avatar(c) + '<span><b>' + esc(c.name) + '</b><small>' + esc(c.title || '') + (c.kind === 'ai' ? '（AI 隊友）' : '') + '</small><small>體力 ' + c.hpNow + '／' + c.hp + '・心神 ' + c.mindNow + '／' + c.mind + '・餘溫 ' + c.warmth + '</small><span class="tr-stats">' + RU.ATTRS.map(function (x) { var v = c.attrs[x.id] || 0; return '<i>' + x.zh + (v >= 0 ? '+' : '') + v + '</i>'; }).join('') + (c.tags || []).map(function (t) { return '<i>' + esc(t) + '</i>'; }).join('') + '</span></span></div>'; }).join('');
    h += '</div></div>'; openSheet(h);
  }
  function xcard() {
    if (!G) return;
    push('sys', '', '有人使用了 X 卡。');
    toast('已使用 X 卡：跳過這段內容');
    if (G.s.gm === 'ai') { G.q = []; G.qi = 0; clearInterval(G.typing); G.typing = 0; aiTurn('【X 卡】玩家按下了 X 卡：剛才的內容讓人不舒服。立刻跳過、不要再提那段內容，也不要追問原因；用一個自然的轉場把故事帶往別的方向。'); }
    else { G.q = []; G.qi = 0; clearInterval(G.typing); G.typing = 0; var b = $('#trbox'); if (b) b.innerHTML = '<p class="tr-say">（這段內容跳過了。深呼吸，故事繼續。）</p>'; renderActs(); }
  }
  function diceSheet() {
    var h = '<div class="tr-sheet"><header><b>自由擲骰</b><button class="tr-ib" data-a="closesheet">' + ic('close') + '</button></header><div class="tr-diceout" id="trdout"><b>—</b><small>擲骰結果會記進冒險紀錄</small></div>';
    h += '<div class="tr-input"><input id="trdexpr" placeholder="2d6+1、d20、d%" autocomplete="off"><button class="tr-btn pri" data-a="roll">' + ic('dice') + '擲</button></div><div class="tr-choices" style="margin-top:10px">' + ['d6', '2d6', 'd20', 'd%', '3d6kh2'].map(function (x) { return '<button class="tr-ch" data-roll="' + x + '">' + x + '</button>'; }).join('') + '</div><div class="tr-hist" id="trdhist"></div></div>';
    openSheet(h, { dice: true });
  }

  // ═════════════════════ 事件 ═════════════════════
  function act(a, el) {
    switch (a) {
      case 'back': back(); return;
      case 'quick': loadChars().then(quickStart); return;
      case 'settings': settingsSheet(); return;
      case 'closesheet': closeSheet(); return;
      case 'roll': { var e = $('#trdexpr'); var expr = e && e.value.trim(); if (!expr) { toast('先輸入骰子公式'); return; } rollAndLog(expr); return; }
      case 'pickmod': S.pick = true; go('shelf', null, true); return;
      case 'start': startSession(); return;
      case 'newcard': ED = null; go('card', { fresh: true, from: S.screen }, true); return;
      case 'savecard': {
        readCardForm(); var issue = RU.creationIssue(ED.attrs); if (issue) { toast(issue); return; }
        var c = RU.cleanCard(ED, Date.now()); var i = CARDS.findIndex(function (x) { return x.id === c.id; });
        if (i >= 0) CARDS[i] = c; else { if (PREGENS.some(function (p) { return p.id === c.id; })) c.id = uid('c'); CARDS.unshift(c); }
        saveCards(); achieve('author'); toast('已儲存「' + c.name + '」'); var from = S.arg && S.arg.from; ED = null;
        if (from === 'setup' && SU) { if (c.kind === 'pc') SU.pc = c.id; go('setup', SU.modId, true); } else go('cards', null, true);
        return;
      }
      case 'importcard': importSheet('card'); return;
      case 'importmod': importSheet('mod'); return;
      case 'exportcards': download('warmth-trpg-cards.json', JSON.stringify(CARDS, null, 2)); return;
      case 'addcal': {
        var tm = ($('#trcaltime') || {}).value || '20:00', mid = ($('#trcalmod') || {}).value, note = (($('#trcalnote') || {}).value || '').trim().slice(0, 80);
        var p = tm.split(':'), d = new Date(CALSEL); d.setHours(+p[0] || 20, +p[1] || 0, 0, 0);
        CAL.push({ id: uid('e'), at: d.getTime(), modId: mid, note: note }); saveCal(); toast('已加入預約'); SCREENS.calendar(); return;
      }
      case 'improv': if (!aiOk()) { if (AIE.state === 'unknown' || AIE.state === 'err') aiCheck(true).then(function () { if (aiOk()) runImprov(); else toast(AI_MSG[AIE.state], 3600); }); else toast(AI_MSG[AIE.state], 3600); return; } runImprov(); return;
      case 'aisetup': closeSheet(); aiSetup(); return;
      case 'airecheck': AIE.state = W.live ? 'unknown' : 'offline'; aiPaint(); aiCheck(true).then(function () { if (G) renderActs(); toast(aiOk() ? '已連上 AI' : AI_MSG[AIE.state], 3000); }); return;
      case 'gmstat': gmSheet(); return;
      case 'toai': if (G) toAI(); return;
      // 遊戲
      case 'next': advance(); return;
      case 'skipall': skipAll(); return;
      case 'gmenu': menuSheet(); return;
      case 'gclues': if (G) cluesSheet(G.s.clues, G.m); return;
      case 'glog': if (G) logSheet(G.s); return;
      case 'gparty': if (G) partySheet(); return;
      case 'gdice': diceSheet(); return;
      case 'xcard': xcard(); return;
      case 'savequit': closeSheet(); leaveGame(); toast('已存檔'); go('runs'); return;
      case 'doroll': rollCheck(); return;
      case 'boost': boostRoll(); return;
      case 'acceptroll': acceptRoll(); return;
      case 'send': { var t = $('#trsay'); if (t && t.value.trim()) { var v = t.value; t.value = ''; sendText(v); } return; }
      case 'retry': if (G && G.lastAct) { if (!aiOk() && W.live) { var la = G.lastAct, fe = G.forceEnd; aiCheck(true).then(function () { if (G) aiTurn(la, fe); }); } else aiTurn(G.lastAct, G.forceEnd); } return;
      case 'tobook': if (G) { closeSheet(); G.s.gm = 'book'; G.err = null; G.busy = false; push('sys', '', '改成書本模式。'); persist(); setStage(G.s.scene); say('narr', '', GM.sceneOf(G.m, G.s.scene).read, true); flush(); } return;
      case 'watchnext': if (G) { clearTimeout(G.autoT); aiTurn('（隊伍繼續行動：請讓 AI 隊員自己決定下一步，推進故事）'); } return;
      case 'watchauto': if (G) { G.auto = !G.auto; if (G.auto) G.err = null; clearTimeout(G.autoT); renderActs(); } return;
      case 'showend': if (G) { var id = G.s.id; leaveGame(); endScreen(id); } return;
      case 'endlog': { var s = SAVES.filter(function (x) { return x.id === S.endId; })[0]; if (s) logSheet(s); return; }
      case 'copylog': { var s2 = G ? G.s : SAVES.filter(function (x) { return x.id === (SHEET && SHEET.log); })[0]; if (s2) copyText(s2.log.map(function (x) { return (x.who ? x.who + '：' : '') + x.text; }).join('\n')); return; }
    }
  }
  function rollAndLog(expr) {
    doRoll(expr);
    if (G && SHEET && SHEET.dice) { var r = DHIST[0]; if (r) { push('roll', partyLead(), '自由擲骰 ' + r); persist(); } }
  }
  function onClick(e) {
    var t = e.target.closest('button, [data-a], label'); if (!t || t.disabled) return;
    var d = t.dataset;
    if (d.a) { if (d.a !== 'next') SND.play('tap'); act(d.a, t); return; }
    if (d.tab) { S.pick = false; go(d.tab); return; }
    if (d.go) { go(d.go, null, true); return; }
    if (d.q) {
      var q = d.q;
      if (q === 'setup') { SU = null; S.pick = true; go('shelf', null, true); return; }
      if (q === 'ai') { loadChars().then(function () { newSetup(SU ? SU.modId : MO.LIST[0].id, true); go('setup', SU.modId, true); }); return; }
      go(q, null, true); return;
    }
    if (d.mod) { if (S.pick) { S.pick = false; loadChars().then(function () { newSetup(d.mod); go('setup', d.mod, true); }); return; } go('module', d.mod, true); return; }
    if (d.setup) { S.pick = false; loadChars().then(function () { newSetup(d.setup); go('setup', d.setup, true); }); return; }
    if (d.spoil) { S.spoil[d.spoil] = !S.spoil[d.spoil]; SCREENS.module(d.spoil); return; }
    if (d.spoilmod) { S.spoil[d.spoilmod] = true; go('module', d.spoilmod, true); return; }
    if (d.calmod) { S.calMod = d.calmod; go('calendar', null, true); return; }
    if (d.export) { var m = modById(d.export); if (m) download((m.title || 'module') + '.json', JSON.stringify(m, null, 2)); return; }
    if (d.delmod) { if (!window.confirm('從書架上刪除這個模組？')) return; if (saveMods(null, d.delmod)) go('shelf'); return; }
    if (d.resume) { var s = SAVES.filter(function (x) { return x.id === d.resume; })[0]; if (s) loadChars().then(function () { openGame(s, false); }); return; }
    if (d.delsave) { if (!window.confirm('刪除這個冒險存檔？')) return; SAVES = SAVES.filter(function (x) { return x.id !== d.delsave; }); saveSaves(); SCREENS.runs(); return; }
    if (d.viewend) { endScreen(d.viewend); return; }
    if (d.shelf) { SHELF_F = d.shelf; SCREENS.shelf(); return; }
    if (d.theme) { SET.theme = d.theme; saveSet(); SCREENS.themes(); return; }
    if (d.roll) { rollAndLog(d.roll); return; }
    if (d.mode === 'table') { W.go('Table.html', t); return; }
    if (d.mode && SU) {
      if (d.mode === 'watch' && !aiOk() && AIE.state !== 'unknown') { toast('全 AI 演出需要 AI 主持人。' + AI_MSG[AIE.state], 3600); return; }
      SU.mode = d.mode; if (d.mode === 'watch') { SU.gm = 'ai'; SU.gmPicked = true; } fillAI(); SCREENS.setup(); return;
    }
    if (d.gm && SU) {
      if (d.gm === 'ai' && !aiOk() && AIE.state !== 'unknown') { toast(AI_MSG[AIE.state], 3600); if (AIE.state === 'err') aiCheck(true); return; }
      SU.gm = d.gm; SU.gmPicked = true; if (d.gm === 'book' && SU.mode === 'watch') SU.mode = 'kpc', fillAI(); SCREENS.setup(); return;
    }
    if (d.style && SU) { SU.style = d.style; SCREENS.setup(); return; }
    if (d.safe && SU) { var kv = d.safe.split(':'), arr = SU[kv[0]], i = arr.indexOf(kv[1]); if (i >= 0) arr.splice(i, 1); else arr.push(kv[1]); t.classList.toggle('on'); return; }
    if (d.pcpick && SU) { SU.pc = d.pcpick; SU.ai = SU.ai.filter(function (x) { return x !== d.pcpick; }); SCREENS.setup(); return; }
    if (d.aipick && SU) {
      var md = MODES.filter(function (x) { return x.id === SU.mode; })[0], j = SU.ai.indexOf(d.aipick);
      if (j >= 0) SU.ai.splice(j, 1); else { if (SU.ai.length >= md.ai) SU.ai.shift(); SU.ai.push(d.aipick); }
      SCREENS.setup(); return;
    }
    if (d.editcard) { ED = null; go('card', { id: d.editcard, fresh: true }, true); return; }
    if (d.clonecard) { var src = cardById(d.clonecard); if (src) { var c = RU.cleanCard(Object.assign({}, src, { id: '' }), Date.now()); CARDS.unshift(c); saveCards(); achieve('author'); toast('已複製成你的角色卡'); SCREENS.cards(); } return; }
    if (d.copycard) { var cc = cardById(d.copycard); if (cc) copyText(JSON.stringify(cc, null, 2)); return; }
    if (d.delcard) { if (!window.confirm('刪除這張角色卡？')) return; CARDS = CARDS.filter(function (x) { return x.id !== d.delcard; }); saveCards(); ED = null; go('cards', null, true); return; }
    if (d.kind && ED) { readCardForm(); ED.kind = d.kind; SCREENS.card(S.arg ? Object.assign({}, S.arg, { fresh: false }) : null); return; }
    if (d.attr && ED) { readCardForm(); var p = d.attr.split(':'); ED.attrs[p[0]] = RU.clampAttr((ED.attrs[p[0]] || 0) + (+p[1])); if (ED.attrs[p[0]] > 2) ED.attrs[p[0]] = 2; SCREENS.card(S.arg ? Object.assign({}, S.arg, { fresh: false }) : null); return; }
    if (d.cal) { CALM.setMonth(CALM.getMonth() + (+d.cal)); SCREENS.calendar(); return; }
    if (d.day) { CALSEL = new Date(+d.day); SCREENS.calendar(); return; }
    if (d.delcal) { CAL = CAL.filter(function (x) { return x.id !== d.delcal; }); saveCal(); if (S.screen === 'calendar') SCREENS.calendar(); else SCREENS.hall(); return; }
    if (d.genre) { IMP.genre = d.genre; keepImp(); SCREENS.workshop(); return; }
    if (d.imin) { IMP.minutes = +d.imin; keepImp(); SCREENS.workshop(); return; }
    if (d.imp) { var ta = $('#trimp', sheetWrap); doImport(d.imp, ta ? ta.value : ''); return; }
    if (d.set) { var kv2 = d.set.split(':'), v = kv2[1] === 'true' ? true : kv2[1] === 'false' ? false : kv2[1]; SET[kv2[0]] = v; saveSet(); settingsSheet(); return; }
    if (d.tag && G && G.check && !G.check.res) { G.check.tag = G.check.tag === d.tag ? '' : d.tag; $$('[data-tag]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tag') === G.check.tag); }); return; }
    // 遊戲中的選項
    if (d.spot && G) { bookSpot(d.spot); return; }
    if (d.hot && G) {
      var hw = $('#trhots'); if (!hw || !hw.classList.contains('on')) return;
      if (G.s.gm === 'book') { bookSpot(d.hot); return; }
      var sch = GM.sceneOf(G.m, G.s.scene), hp = (sch.spots || []).filter(function (x) { return x.id === d.hot; })[0]; if (hp) sendText('我想調查「' + hp.label + '」。');
      return;
    }
    if (d.exit && G) { bookExit(+d.exit); return; }
    if (d.fin && G) { doFinale(+d.fin); return; }
    if (d.choice && G) { var ch = G.s.choices[+d.choice]; if (ch) sendText(ch); return; }
    if (d.aispot && G) { var sc = GM.sceneOf(G.m, G.s.scene), sp = (sc.spots || []).filter(function (x) { return x.id === d.aispot; })[0]; if (sp) sendText('我想調查「' + sp.label + '」。'); return; }
    if (d.aiexit && G) { var sc2 = GM.sceneOf(G.m, G.s.scene), x = sc2.exits[+d.aiexit]; if (x) sendText('我們想「' + x.label + '」。'); return; }
  }
  function keepImp() { var t = $('#trimptone'), d = $('#trimpidea'); if (t) IMP.tone = t.value; if (d) IMP.idea = d.value; }
  root.addEventListener('click', onClick);
  sheetWrap.addEventListener('click', function (e) { if (e.target === sheetWrap) closeSheet(); });
  root.addEventListener('change', function (e) {
    var f = e.target.getAttribute && e.target.getAttribute('data-impfile'); if (!f || !e.target.files || !e.target.files[0]) return;
    var file = e.target.files[0]; if (file.size > 2000000) { toast('檔案太大了'); return; }
    var rd = new window.FileReader(); rd.onload = function () { doImport(f, String(rd.result || '')); }; rd.readAsText(file);
  });
  root.addEventListener('input', function (e) { if (e.target.getAttribute && e.target.getAttribute('data-f') === 'hue' && ED) { ED.hue = +e.target.value; var av = $('.tr-card .tr-av'); if (av) av.style.setProperty('--h', ED.hue); } });
  root.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.isComposing) return;
    if (e.target.id === 'trsay' && !e.shiftKey) { e.preventDefault(); act('send'); }
    else if (e.target.id === 'trdexpr') { e.preventDefault(); act('roll'); }
  });
  document.addEventListener('keydown', function (e) {
    if (S.screen !== 'game' || !G || e.isComposing) return;
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (G.check && !G.check.res) rollCheck(); else if (G.check && G.check.res) acceptRoll(); else advance(); }
    else if (e.code === 'Escape') menuSheet();
  });
  // 切到背景：存檔、停聲音
  document.addEventListener('visibilitychange', function () { if (document.hidden) { if (G) persist(); SND.pause(true); } else SND.pause(false); });
  window.addEventListener('wos:park', function () { if (G) persist(); SND.pause(true); });
  window.addEventListener('pagehide', function () { if (G) persist(); });

  // ═════════════════════ 啟動 ═════════════════════
  applySet();
  aiCheck();
  // 在「AI 設定」改了模型（ai.js 會寫 warmth.ai.rev）、或從別的 App 回來：重新確認一次
  window.addEventListener('storage', function (e) { if (e.key === 'warmth.ai.rev') aiCheck(true); });
  document.addEventListener('wos:shown', function () {
    reloadModules();
    if (S.screen === 'shelf' || S.screen === 'hall') SCREENS[S.screen]();
    if (!aiOk() && W.live) aiCheck(true);
  });
  var hsh = (location.hash || '').slice(1);
  if (hsh === 'shelf' || hsh === 'runs' || hsh === 'explore' || hsh === 'me') go(hsh); else go('hall');
  // 從「遊戲」接著玩（#run=<存檔 id>）：用過就拿掉，重新整理時不會又開同一團
  var run = /^run=(.+)$/.exec(hsh);
  if (run) {
    history.replaceState(history.state, '', location.pathname + location.search);
    var kept = SAVES.filter(function (x) { return x.id === decodeURIComponent(run[1]) && !x.ended; })[0];
    if (kept) openGame(kept);
  }
  // 一小時內有預約：提醒
  var soon = CAL.filter(function (e) { return e.at > Date.now() - 600000 && e.at < Date.now() + 3600000; })[0];
  if (soon) setTimeout(function () { var m = modById(soon.modId); toast('提醒：' + fmtTime(soon.at) + ' 預約了《' + (m ? m.title : '跑團') + '》', 4000); }, 900);
  window.__tr = { get G() { return G; }, AIE: AIE, aiCheck: aiCheck, S: S, go: go, SAVES: function () { return SAVES; }, act: act, paint: function () { paintEro(); paintFlick(); paintMap(); layoutHots(); }, finish: function (id) { finish(id); } };
})();
