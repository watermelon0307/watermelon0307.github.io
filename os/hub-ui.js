/* 餘溫 WARMTH OS · 角色搜尋（ANGEL.NET 角色中心）· 畫面骨架
 *
 * 取代舊的角色庫：官方／二創角色、你自己做的角色、社群角色（審核通過的）放在同一個搜尋裡。
 * 兩種打開方式：
 *   主畫面的「角色搜尋」→ Library.html（自己一整頁：手機有底部導覽、平板篩選從左邊滑出、電腦左邊固定篩選＋右邊推薦欄）
 *   聊天底部的「角色」分頁 → Library.html?in=chat（嵌在聊天裡：上面是分頁，底部導覽用聊天自己的）
 *
 * 這支檔案：狀態、資料載入、搜尋欄、首頁、搜尋結果、篩選、角色卡、彈窗與抽屜、舊角色庫留給 library-community.js 的掛勾（WarmthLibrary）。
 * 角色頁、試聊、比較、收藏、AI 找角色、雷達、盲盒、圖譜、組合、熱搜、個人中心、創作者中心在 hub-views.js。
 * 資料與比對：hub-data.js（索引卡）、hub-engine.js（解析、評分、推薦）。
 */
(function () {
  'use strict';
  var W = window.WOS || null, D = window.YWHubData, E = window.YWHubEngine;
  var root = document.getElementById('lbroot');
  if (!root || !D || !E) return;
  var IN = /[?&]in=chat\b/.test(location.search);
  if (IN) document.documentElement.classList.add('hb-in');
  var REDUCE = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var H = window.YWHub = {};

  // ---------- 小工具 ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var P = {
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M15 5l-7 7 7 7"/>',
    star: '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>', chat: '<path d="M4 12a8 8 0 1 1 14 5.3L19 21l-4.2-1A8 8 0 0 1 4 12z"/>',
    more: '<circle cx="5.5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18.5" cy="12" r="1.2"/>', filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>', detail: '<rect x="4" y="4.5" width="6" height="7" rx="1.2"/><path d="M13 6h7M13 9.5h5M4 15.5h16M4 19h11"/>',
    masonry: '<rect x="4" y="4" width="7" height="10" rx="1.5"/><rect x="13" y="4" width="7" height="6" rx="1.5"/><rect x="4" y="16" width="7" height="4" rx="1.5"/><rect x="13" y="12" width="7" height="8" rx="1.5"/>',
    spark: '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9zM18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>', home: '<path d="M4 11l8-6.5 8 6.5V20H4zM10 20v-5h4v5"/>',
    compass: '<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>', folder: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
    user: '<path d="M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20.5a7.5 7.5 0 0 1 15 0"/>', share: '<path d="M12 15V4M8 8l4-4 4 4M5 12v7h14v-7"/>',
    flag: '<path d="M6 21V4M6 4h11l-2 4 2 4H6"/>', plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', down: '<path d="M6 9l6 6 6-6"/>', right: '<path d="M9 6l6 6-6 6"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', shield: '<path d="M12 3l7 3v6c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6z"/><path d="M9 12l2 2 4-4"/>',
    radar: '<path d="M12 3l8.5 6.2-3.2 10H6.7l-3.2-10z"/><path d="M12 8l4 2.9-1.5 4.6h-5L8 10.9z"/>', gift: '<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18M12 9v11M12 9S10.5 4 8 4.5 7 8.5 12 9zM12 9s1.5-5 4-4.5S17 8.5 12 9z"/>',
    graph: '<circle cx="12" cy="12" r="2.5"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18.5" cy="18" r="2"/><path d="M10 10.5L6.5 7.3M14 10.5l3.5-3.2M10.2 13.8l-2.7 3.6M13.9 13.7l3.1 2.9"/>',
    combo: '<circle cx="8.5" cy="9" r="3.5"/><circle cx="15.5" cy="9" r="3.5"/><path d="M3 20a5.5 5.5 0 0 1 11 0M10 20a5.5 5.5 0 0 1 11 0"/>', fire: '<path d="M12 21c-4 0-6.5-2.6-6.5-6.3 0-3.4 2.5-5.4 3.7-8.7.4 2 1.6 3.3 2.6 3.8.3-2.6 1.6-5 3.7-6.3-.3 2.7 3 5.1 3 10.1C18.5 18.1 16 21 12 21z"/>',
    trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>', dl: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>', refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/>',
    verified: '<path d="M12 2.8l2.3 1.7 2.8-.2.9 2.7 2.4 1.5-.9 2.7.9 2.7-2.4 1.5-.9 2.7-2.8-.2L12 21.2l-2.3-1.7-2.8.2-.9-2.7-2.4-1.5.9-2.7-.9-2.7 2.4-1.5.9-2.7 2.8.2z"/><path d="M8.6 12.2l2.3 2.3 4.5-4.6"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>', tree: '<path d="M12 3v18M12 8H6v4M12 8h6v4M6 12v4M18 12v4M12 14h4"/>', cmp: '<path d="M8 4v16M16 4v16M4 8h4M16 16h4M4 14h4M16 10h4"/>',
    up: '<path d="M12 16V5M7 10l5-5 5 5M5 19h14"/>', pen: '<path d="M12 20h8M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', history: '<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6M3.5 4v4.5H8M12 8v4.5l3 2"/>', book: '<path d="M5 4.5h10a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10"/>'
  };
  function ic(k, cls) { return '<svg class="i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (P[k] || '') + '</svg>'; }
  function ls(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 略過 */ } }
  function fmtN(n) { n = +n || 0; return n >= 10000 ? (Math.round(n / 1000) / 10) + '萬' : n >= 1000 ? (Math.round(n / 100) / 10) + 'k' : String(n); }
  function chars(t) { return Array.from(String(t == null ? '' : t)); }
  function clip(t, n) { var a = chars(String(t == null ? '' : t).trim()); return a.length > n ? a.slice(0, n).join('') + '…' : a.join(''); }
  function mono(n) { return esc(chars(String(n || '✦').trim()).slice(-1)[0] || '✦'); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  // ---------- 存在這台裝置（每個身分各一份） ----------
  var K = { fav: 'warmth.hub.fav', log: 'warmth.hub.log', hist: 'warmth.hub.hist', saved: 'warmth.hub.saved', views: 'warmth.hub.views', prefs: 'warmth.hub.prefs', trial: 'warmth.hub.trial', blind: 'warmth.hub.blind', seen: 'warmth.hub.seen', cmp: 'warmth.hub.cmp' };
  var PREF0 = { personal: true, spoil: true, mode: 'card', sort: 'best' };
  var prefs = Object.assign({}, PREF0, ls(K.prefs, {}));
  function savePrefs() { lsSet(K.prefs, prefs); }

  // ---------- 狀態 ----------
  var S = H.S = {
    tab: 'home', view: '', cat: 'all', q: '', cond: E.blank(), ai: null, sort: prefs.sort, mode: prefs.mode, shown: 40,
    list: [], byId: {}, raw: {}, adult: false, gateOk: false, live: !!(W && W.live),
    st: { off: 'idle', mine: 'idle', cm: 'idle' }, cmMsg: '', cmp: ls(K.cmp, []) || [], draft: null, page: null, rankTab: 'today', favFolder: 'fav', favSort: 'at',
    unlockedToday: false, groups: []
  };
  H.esc = esc; H.ic = ic; H.ls = ls; H.lsSet = lsSet; H.fmtN = fmtN; H.clip = clip; H.mono = mono; H.chars = chars; H.uid = uid; H.K = K; H.prefs = prefs; H.savePrefs = savePrefs; H.IN = IN; H.W = W; H.D = D; H.E = E; H.REDUCE = REDUCE;

  // ---------- 骨架 ----------
  root.classList.add('hb');
  root.innerHTML =
    '<div class="hb-wall" aria-hidden="true"><i></i><i></i><i></i><i></i><b></b><b></b></div>' +   // 液態玻璃後面的夜色極光（hub-glass.css）
    '<div class="hb-app">' +
      '<header class="hb-top" id="hbtop"></header>' +
      '<div><nav class="hb-tabs" id="hbtabs" aria-label="角色搜尋分頁"></nav><nav class="hb-cats" id="hbcats" aria-label="分類"></nav></div>' +
      '<div class="hb-body"><aside class="hb-side hb-filter" id="hbside" aria-label="篩選"></aside><main class="hb-main" id="hbmain" tabindex="-1"></main><aside class="hb-rail" id="hbrail" aria-label="推薦"></aside></div>' +
      '<nav class="hb-bnav" id="hbbnav" aria-label="角色中心導覽"></nav>' +
    '</div>' +
    '<div id="hbpage"></div>' +
    '<div id="lbsheet" class="lb-sheetwrap" hidden></div>' +
    '<div class="hb-layer" id="hblayer" hidden></div>' +
    '<div id="hbcbar"></div>' +
    '<div class="hb-toast" id="hbtoast" role="status" aria-live="polite"></div>';
  var $ = function (id) { return document.getElementById(id); };
  var mainEl = $('hbmain'), sideEl = $('hbside'), railEl = $('hbrail'), layerEl = $('hblayer'), toastEl = $('hbtoast'), sheetWrap = $('lbsheet'), pageEl = $('hbpage');
  H.mainEl = mainEl; H.pageEl = pageEl; H.layerEl = layerEl;

  // ---------- 液態玻璃（樣式在 hub-glass.css） ----------
  // 內容捲上去時，上緣淡進標頭的玻璃裡
  mainEl.addEventListener('scroll', function () { root.classList.toggle('hb-scrolled', mainEl.scrollTop > 4); }, { passive: true });
  // 有滑鼠的裝置：玻璃邊緣的高光跟著游標轉（手機不動，省電）
  if (!REDUCE && window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    var lqF = 0, lqX = 0.3, lqY = 0;
    root.addEventListener('pointermove', function (e) {
      if (window.WarmthMotion?.gestures()===false || window.WarmthFluid?.policy.light) return;
      lqX = e.clientX / (window.innerWidth || 1); lqY = e.clientY / (window.innerHeight || 1);
      if (lqF) return;
      lqF = requestAnimationFrame(function () {
        lqF = 0;
        root.style.setProperty('--hb-lx', (lqX * 100).toFixed(1) + '%');
        root.style.setProperty('--hb-ly', (lqY * 100).toFixed(1) + '%');
        root.style.setProperty('--hb-ang', Math.round(Math.atan2(lqY - 0.5, lqX - 0.5) * 180 / Math.PI + 90) + 'deg');
      });
    }, { passive: true });
  }
  var desk = function () { return !IN && window.innerWidth >= 1024; };
  H.desk = desk;

  var tT = null;
  function toast(m, act) {
    toastEl.innerHTML = esc(m) + (act ? '<button data-a="toast-act">' + esc(act.n) + '</button>' : '');
    toastEl.classList.add('on'); toastEl.classList.toggle('act', !!act); H._toastAct = act || null;
    clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on', 'act'); }, act ? 4200 : 2400);
  }
  H.toast = toast;

  // ---------- 頭像：頁內後端的 /uploads/ 要請外殼讀 ----------
  var blobs = {};
  function hostFetch(u, o) { try { if (W && W.host && W.host.fetch) return W.host.fetch(u, o); } catch (e) { /* 略過 */ } return fetch(u, o); }
  function srcOf(c) {
    var a = c && (c.rawAvatar != null ? c.rawAvatar : c.avatar) || '';
    if (!a) return { u: '' };
    if (/^\/uploads\//.test(a)) return blobs[a] ? { u: blobs[a] } : { lazy: a };
    if (/^\.\.\/uploads\//.test(a)) { var k = a.slice(2); return blobs[k] ? { u: blobs[k] } : { lazy: k }; }
    return { u: a };
  }
  function img(c, cls) {
    var s = srcOf(c);
    if (s.u) return '<img' + (cls ? ' class="' + cls + '"' : '') + ' src="' + esc(s.u) + '" alt="" loading="lazy" decoding="async">';
    if (s.lazy) return '<img' + (cls ? ' class="' + cls + '"' : '') + ' data-up="' + esc(s.lazy) + '" alt="" hidden><span class="mono">' + mono(c.name) + '</span>';
    return '<span class="mono">' + mono(c && c.name) + '</span>';
  }
  function paintUp() {
    Array.prototype.forEach.call(root.querySelectorAll('img[data-up]'), function (im) {
      var u = im.getAttribute('data-up');
      if (blobs[u]) { im.src = blobs[u]; im.hidden = false; im.removeAttribute('data-up'); var m = im.nextElementSibling; if (m && m.classList.contains('mono')) m.hidden = true; return; }
      if (blobs[u] === '' || !(W && W.host && W.host.fetch)) return;
      blobs[u] = '';
      Promise.resolve(hostFetch(u)).then(function (r) { if (!r || !r.ok) throw new Error('x'); return r.blob(); }).then(function (b) { blobs[u] = URL.createObjectURL(b); paintUp(); }, function () { /* 沒有圖就顯示名字 */ });
    });
  }
  H.img = img; H.paintUp = paintUp; H.srcOf = srcOf; H.hostFetch = hostFetch;

  // ---------- 收藏（資料夾、狀態、備註、私人標籤） ----------
  var FOLDERS0 = [['fav', '我的最愛'], ['recent', '最近聊天'], ['explore', '待探索'], ['long', '長期陪伴'], ['story', '劇情角色'], ['group', '群聊角色'], ['study', '研究人設']];
  var FAV = ls(K.fav, null);
  if (!FAV || !FAV.items) {
    FAV = { folders: [], items: {} };
    var old = ls('warmth.library.fav', []);   // 舊角色庫的收藏（官方角色 id）搬過來
    if (Array.isArray(old)) old.forEach(function (id, i) { if (id) FAV.items['off:' + id] = { f: ['fav'], st: '', note: '', pt: [], at: Date.now() - i * 1000 }; });
    lsSet(K.fav, FAV);
  }
  window.addEventListener('storage',function(event){
    if(event.key!==K.fav)return;
    const latest=ls(K.fav,null);
    if(!latest?.items)return;
    FAV=H.FAV=latest;
    if(S.tab==='fav'&&!S.view)render();
    else root.querySelectorAll('.hb-star[data-id]').forEach(btn=>{
      const id=btn.dataset.id,on=isFav(id);
      btn.setAttribute('aria-pressed',String(on));
      btn.setAttribute('aria-label',(on?'取消收藏 ':'收藏 ')+(S.byId[id]?.name||''));
    });
  });
  function folders() { return FOLDERS0.map(function (f) { return { k: f[0], zh: f[1], sys: true }; }).concat((FAV.folders || []).map(function (f) { return { k: f.k, zh: f.zh, sys: false }; })); }
  function isFav(id) { var it = FAV.items[id]; return !!(it && it.f && it.f.length); }
  function favSet(id, patch) {
    var it = FAV.items[id] || { f: [], st: '', note: '', pt: [], at: Date.now() };
    Object.assign(it, patch || {});
    if (!it.f.length && !it.note && !(it.pt || []).length && !it.st) delete FAV.items[id]; else FAV.items[id] = it;
    lsSet(K.fav, FAV);
    // 舊角色庫的收藏也同步一份（官方角色），舊頁面或別的地方還讀得到
    try { lsSet('warmth.library.fav', Object.keys(FAV.items).filter(function (k) { return /^off:/.test(k) && isFav(k); }).map(function (k) { return k.slice(4); })); } catch (e) { /* 略過 */ }
  }
  function favToggle(id) {
    var it = FAV.items[id], on = !(it && it.f && it.f.length);
    if (on) { var c = S.byId[id]; favSet(id, { f: ['fav'], at: Date.now(), v: c && c.version || 1 }); }
    else favSet(id, { f: [] });
    return on;
  }
  function favCount() { return Object.keys(FAV.items).filter(isFav).length; }
  H.FAV = FAV; H.folders = folders; H.isFav = isFav; H.favSet = favSet; H.favToggle = favToggle; H.favCount = favCount;
  H.saveFavFolders = function () { lsSet(K.fav, FAV); };

  // 看過誰（最近、次數）：小眾寶藏、最常回訪
  var VIEWS = ls(K.views, { r: [], n: {} });
  function viewed(id) { VIEWS.r = [id].concat(VIEWS.r.filter(function (x) { return x !== id; })).slice(0, 60); VIEWS.n[id] = (VIEWS.n[id] || 0) + 1; lsSet(K.views, VIEWS); }
  H.VIEWS = VIEWS; H.viewed = viewed;

  // 搜尋紀錄（熱搜、分析用；只在這台）＋搜尋歷史（文字）
  function logSearch(cond, q, n) {
    var L = ls(K.log, []);
    L.push({ q: String(q || '').slice(0, 40), at: Date.now(), tags: cond.must.tags.concat(cond.should.tags).filter(function (t) { return t.charAt(0) !== '#'; }), rels: cond.must.rels.concat(cond.should.rels), worlds: cond.must.worlds.concat(cond.should.worlds), n: n });
    lsSet(K.log, L.slice(-400));
  }
  function addHist(q) { q = String(q || '').trim(); if (!q) return; var h = ls(K.hist, []).filter(function (x) { return x !== q; }); h.unshift(q); lsSet(K.hist, h.slice(0, 20)); }
  H.logSearch = logSearch; H.addHist = addHist;

  // ---------- 資料 ----------
  // 同部動畫可能收錄漫畫、遊戲或小說版角色。僅合併內建同作品，保留各自原本的出處。
  var anime = new Map(), games = new Map(), selectedWork = '', edition = '', workScroll = 0;
  function editionsForWork() {
    if (S.cat !== 'game' || !selectedWork) return [];
    return Array.from(new Set((games.get(selectedWork) || []).map(function (c) { return c.edition; }).filter(Boolean)));
  }
  function workGroups(cat) {
    return cat === 'game' ? games : cat === 'anime' ? anime : null;
  }
  function titleOf(c) { return (c.workName || '').trim() || '未標示作品'; }
  function rebuildWorks(list) {
    var titles = new Set();
    anime = new Map();
    games = new Map();
    function add(groups, title, c) {
      if (!groups.has(title)) groups.set(title, []);
      groups.get(title).push(c);
    }
    list.forEach(function (c) {
      if (c.src === 'fan' && c.workName && E.kindOf(c) === 'anime') titles.add(titleOf(c));
    });
    list.forEach(function (c) {
      var title = titleOf(c), kind = E.kindOf(c);
      if (kind === 'game') add(games, title, c);
      if (kind === 'anime' || (c.src === 'fan' && titles.has(title))) add(anime, title, c);
    });
    var current = workGroups(S.cat);
    if (S.st.off === 'ready' && (!current || !current.has(selectedWork))) selectedWork = '';
    if (S.st.off === 'ready' && edition && !editionsForWork().includes(edition)) edition = '';
  }
  function rebuild() {
    if (retired) return;
    var list = [];
    ['off', 'mine', 'cm'].forEach(function (k) { (S['_' + k] || []).forEach(function (c) { list.push(c); }); });
    S.list = list; S.byId = {}; list.forEach(function (c) { S.byId[c.id] = c; });
    rebuildWorks(list);
    if (S.st.off !== 'loading' && S.st.mine !== 'loading') S.groups = list.filter(function (c) { return c.added; }).map(function (c) { return c.rid; });
  }
  H.rebuild = rebuild;
  // The library belongs to the account that opened the frame. A response
  // may outlive an edit, a different request, or the frame's owner.
  var shelfOwner = W?.draftOwner?.(), retired = false, mineRead = 0, communityRead = 0, gateRead = 0;
  var inFront = true, waiters = new Set(), stopShelf;
  function shelfVisible(show) {
    inFront = show;
    if (show || retired) {
      waiters.forEach(function (resume) { resume(); });
      waiters.clear();
    }
  }
  function retireShelf() {
    if (retired) return;
    retired = true;
    stopShelf?.();
    shelfVisible(false);
    S.live = S.adult = S.gateOk = false;
    S._mine = []; S._off = []; S._cm = []; S.groups = []; S.list = [];
    S.raw = {}; S.byId = {}; S.cmp = []; S.page = S.draft = null;
    S.st = { off: 'offline', mine: 'offline', cm: 'offline' };
    H._want = null;
    H.pageClose?.(true);
    if (io) { io.disconnect(); io = null; }
    if (roleWindow) { roleWindow.destroy(); roleWindow = null; }
    nextRows = null;
    clearTimeout(inT);
    clearTimeout(tT);
    const changed = document.createElement('main');
    changed.className = 'hb-main';
    changed.setAttribute('role','alert');
    const label = {
      'zh-Hant':['帳號已切換，請重新開啟角色搜尋。','返回'],
      'zh-Hans':['账号已切换，请重新打开角色搜索。','返回'],
      en:['Account changed. Reopen character search.','Back'],
      ja:['アカウントが切り替わりました。キャラクター検索を開き直してください。','戻る'],
      ko:['계정이 변경되었습니다. 캐릭터 검색을 다시 열어 주세요.','뒤로']
    };
    const txt = label[window.WarmthI18n?.lang?.()] || label['zh-Hant'];
    const back = document.createElement('button');
    back.type = 'button'; back.className = 'hb-btn pri'; back.textContent = txt[1];
    back.onclick = function () { if (W?.back) W.back(); else location.reload(); };
    changed.append(txt[0], back);
    root.replaceChildren(changed);
  }
  function currentShelf() {
    if (!retired && (W?.isCurrentProfile?.() === false || W?.draftOwner?.() !== shelfOwner)) retireShelf();
    return !retired;
  }
  H.currentShelf = currentShelf;
  // Keep partially built cards private. Commit both the display index
  // and raw rows together, dropping removed cards from this source only.
  function replaceSource(key, cards, rows) {
    (S[key] || []).forEach(function (card) { delete S.raw[card.id]; });
    cards.forEach(function (card, i) { S.raw[card.id] = rows[i]; });
    S[key] = cards;
  }
  async function indexRows(key, rows, build, fresh) {
    var cards = [], turns = 0, deadline = performance.now() + 8, mark = 0;
    for (var i = 0; i < rows.length; i++) {
      if (!inFront && !retired) {
        await new Promise(function (resume) { waiters.add(resume); });
        if (!fresh()) return;
        deadline = performance.now() + 8;
      }
      var card = build(rows[i]);
      if (key !== '_off') card.rawAvatar = rows[i].avatar || '';
      cards.push(card);
      if (i + 1 < rows.length && (i - mark >= 47 || performance.now() >= deadline)) {
        // A microtask alone would prevent interaction. Boosted scheduler
        // continuations can starve timers, so include regular tasks too.
        if (turns++ % 4 && window.scheduler?.yield) await window.scheduler.yield();
        else await new Promise(function (resume) { setTimeout(resume, 0); });
        if (!fresh()) return;
        mark = i + 1;
        deadline = performance.now() + 8;
      }
    }
    if (fresh()) replaceSource(key, cards, rows);
  }
  function loadGate() {
    if (!S.live || !currentShelf()) return Promise.resolve();
    var seq = ++gateRead;
    function apply(allowed) {
      if (seq === gateRead && currentShelf()) { S.adult = allowed; S.gateOk = true; }
    }
    return W.api('/api/theater/gate').then(function (g) { apply(!!(g && g.adult === true)); }, function () { apply(false); });
  }
  // The public catalog cannot change within a single release. When
  // returning from chat, refresh membership without fetching biographies,
  // decoding hundreds of cards or replacing a card held by an open view.
  var officialLoad;
  function loadOfficial() {
    if (!S.live || !currentShelf()) { S.st.off = 'offline'; return Promise.resolve(); }
    if (officialLoad) return officialLoad;
    var known = S._off && S._off.length;
    S.st.off = 'loading';
    officialLoad = W.api('/api/officials' + (known ? '?view=joined' : '')).then(function (value) {
      if (!currentShelf()) return;
      if (known && value && value.total === known && Array.isArray(value.joined)) {
        var ids = new Set(value.joined);
        S._off.forEach(function (card) {
          var raw = S.raw[card.id];
          raw.added = card.added = ids.has(card.chId);
          card.opening = raw.opening || '';
        });
        return;
      }
      // Older local servers ignore the view parameter and send all cards.
      // A count mismatch after an update must be refetched in full.
      var all = known && value && Array.isArray(value.joined) ? W.api('/api/officials') : value;
      return Promise.resolve(all).then(function (list) {
        if (!Array.isArray(list) || !list.length) throw Error('missing catalog');
        if (currentShelf()) return indexRows('_off', list, D.fromOfficial, currentShelf);
      });
    }).then(function () {
      if (currentShelf()) S.st.off = 'ready';
    }).catch(function () {
      if (!currentShelf()) return;
      S.st.off = 'error';
      // Do not show stale membership if a refresh lost access.
      (S._off || []).forEach(function (c) { c.added = false; delete S.raw[c.id]; });
      S._off = [];
    }).finally(function () { officialLoad = null; });
    return officialLoad;
  }
  async function loadMine() {
    if (!S.live || !currentShelf()) { S.st.mine = 'offline'; return; }
    var seq = ++mineRead;
    function fresh() { return seq === mineRead && currentShelf(); }
    S.st.mine = 'loading';
    try {
      var list = await W.api('/api/characters');
      if (!fresh()) return;
      if (!Array.isArray(list)) throw Error('missing personal catalog');
      var rows = list.filter(function (c) { return c.kind === 'custom' || c.kind === 'memorial'; });
      await indexRows('_mine', rows, D.fromMine, fresh);
      if (fresh()) S.st.mine = 'ready';
    } catch (e) {
      if (fresh()) { S.st.mine = 'error'; S._mine = S._mine || []; }
    }
  }
  function CL() { return window.WarmthCharLib || null; }
  async function loadCommunity() {
    if (!currentShelf()) return;
    var seq = ++communityRead, lib = CL();
    function fresh() { return seq === communityRead && currentShelf(); }
    if (!lib) { S.st.cm = 'offline'; S.cmMsg = '社群角色沒有載入'; return; }
    S.st.cm = 'loading';
    try {
      var result = await lib.list({ sort: 'adds', limit: 60 });
      if (!fresh()) return;
      if (result.code !== 'ready') {
        S.st.cm = result.code || 'error'; S.cmMsg = result.msg || '';
        replaceSource('_cm', [], []);
        return;
      }
      if (!Array.isArray(result.items)) throw Error('missing community catalog');
      await indexRows('_cm', result.items, D.fromCommunity, fresh);
      if (fresh()) { S.st.cm = 'ready'; S.cmMsg = ''; }
    } catch (e) {
      if (fresh()) {
        S.st.cm = 'error'; S.cmMsg = e && e.message || '';
        replaceSource('_cm', [], []);
      }
    }
  }
  H.loadMine = loadMine; H.loadCommunity = loadCommunity; H.loadOfficial = loadOfficial;
  function loading() { return S.st.off === 'loading' || S.st.off === 'idle'; }
  H.loading = loading;
  function reloadAll(quiet) {
    if (!currentShelf()) return Promise.resolve();
    if (!quiet) { S.st.off = S.st.off === 'ready' ? 'ready' : 'loading'; render(); }
    return Promise.all([loadGate(), loadOfficial(), loadMine(), loadCommunity()]).then(function () { rebuild(); render(); onLoaded(); });
  }
  H.reloadAll = reloadAll;

  // ---------- 搜尋 ----------
  // 這次要搜的條件：分類導航（全部／原創／動漫…）也算一個條件
  function effCond() {
    var c = E.clone(S.cond);
    if (S.cat === 'mine') { c.must.src = c.must.src.concat(['mine']); }
    else if (S.cat === 'met' || workGroups(S.cat)) { /* 已認識在 hide 處理，動漫及遊戲先依作品選卡 */ }
    else if (S.cat !== 'all') c.must.kind = c.must.kind.concat([S.cat === 'fan' ? 'fanother' : S.cat]);
    return c;
  }
  function run() {
    var c = effCond();
    var hide = function (x) { return S.cat === 'met' ? !x.added : S.cat === 'fan' ? x.src !== 'fan' && x.kind !== 'fan' : false; };
    var catAny = S.cat === 'fan';   // 二創：不限出處類型
    if (catAny) c.must.kind = [];
    var groups = workGroups(S.cat);
    var candidates = !groups ? S.list : selectedWork ? groups.get(selectedWork) || [] : Array.from(groups.values()).flat();
    if (S.cat === 'game' && selectedWork && edition) candidates = candidates.filter(function (c) { return c.edition === edition; });
    var r = E.search(candidates, c, {
      sort: S.sort, hide: hide,
      favCount: function (x) { return isFav(x.id) ? 1 : 0; }, visits: function (x) { return VIEWS.n[x.id] || 0; },
      boost: prefs.personal ? null : null
    });
    return r;
  }
  H.run = run;
  function search(text, opt) {
    opt = opt || {};
    if (H.pageClose) H.pageClose(true);
    var q = String(text == null ? S.q : text).trim();
    if (q) selectedWork = edition = '';
    S.q = q;
    var c = opt.cond ? opt.cond : (q ? E.parse(q, { adult: S.adult, index: S.list }) : E.blank());
    if (opt.keep) c = E.merge(S.cond, c);
    S.cond = c; S.ai = opt.ai || null; S.shown = 40;
    if (q && !opt.noHist) addHist(q);
    var res = run();
    if (!opt.noLog && (q || !E.empty(c))) logSearch(c, q, res.length);
    hiddenCheck(c);
    setTab('search');
    syncSearchBox();
  }
  H.search = search;
  // 隱藏角色：同時搜了今天線索裡的兩個標籤就解鎖
  function hiddenCheck(c) {
    var b = E.blind(S.list, Date.now()), st = ls(K.blind, {}), day = E.dayKey();
    if (!b.hidden || (st.day === day && st.unlock)) return;
    if (E.unlocks(c, b.hidden)) { st = st.day === day ? st : { day: day, open: {} }; st.unlock = b.hidden.c.id; lsSet(K.blind, st); setTimeout(function () { toast('解鎖了今天的隱藏角色：' + b.hidden.c.name, { n: '去盲盒看看', go: function () { H.openView('blind'); } }); }, 400); }
  }

  // ---------- 搜尋欄（自動完成、紀錄、建議） ----------
  var sugIdx = -1;
  function searchBox() {
    return '<div class="hb-search" id="hbsearch" role="search">' +
      '<div class="hb-sbox">' + ic('search') + '<input id="lbq" type="search" enterkeyhint="search" autocomplete="off" placeholder="搜尋角色、性格、世界觀或關係……" aria-label="搜尋角色" aria-autocomplete="list" aria-controls="hbsug" value="' + esc(S.q) + '">' +
      '<button class="hb-sx" data-a="q-clear" aria-label="清除"' + (S.q ? '' : ' hidden') + '>' + ic('close') + '</button>' +
      '<button class="hb-ai" data-a="ai" aria-label="AI 找角色">' + ic('spark') + '<span>AI</span></button></div>' +
      '<div class="hb-sug" id="hbsug" role="listbox" hidden></div></div>';
  }
  function syncSearchBox() {
    var q = $('lbq'); if (q && q.value !== S.q && document.activeElement !== q) q.value = S.q;
    var x = root.querySelector('[data-a="q-clear"]'); if (x) x.hidden = !(q && q.value);
  }
  function hl(t, q) { var i = D.norm(t).indexOf(D.norm(q)); if (!q || i < 0) return esc(t); var a = chars(t); return esc(a.slice(0, i).join('')) + '<mark>' + esc(a.slice(i, i + chars(q).length).join('')) + '</mark>' + esc(a.slice(i + chars(q).length).join('')); }
  var KLAB = { hist: '紀錄', name: '角色', tags: '性格', worlds: '世界觀', rels: '關係', stories: '故事', styles: '聊天風格', species: '種族', jobs: '職業', traits: '互動', gender: '性別', ages: '年齡', zodiac: '星座' };
  function showSug() {
    var box = $('hbsug'), q = $('lbq'); if (!box || !q) return;
    var v = q.value, hist = ls(K.hist, []), items = E.suggest(S.list, v, hist);
    sugIdx = -1;
    if (!items.length && v) { box.hidden = true; return; }
    var h = '';
    if (!v) {
      if (!hist.length) {   // 沒有紀錄：給幾個例子
        var ex = ['溫柔但不要太黏人', '古風 仙俠', '會主動找我聊天的', '傲嬌', 'INTJ', '醫生'];
        h = '<div class="hd"><span>試試看</span></div>' + ex.map(function (t) { return '<button role="option" data-a="sug" data-v="' + esc(t) + '">' + ic('spark') + esc(t) + '</button>'; }).join('');
      } else h = '<div class="hd"><span>最近搜尋</span><button data-a="hist-clear">清除</button></div>' + items.map(function (s) { return '<button role="option" data-a="sug" data-v="' + esc(s.t) + '">' + ic('history') + esc(s.t) + '</button>'; }).join('');
    } else {
      h = items.map(function (s) { return '<button role="option" data-a="sug" data-v="' + esc(s.t) + '"' + (s.id ? ' data-id="' + esc(s.id) + '"' : '') + '>' + ic(s.k === 'hist' ? 'history' : s.k === 'name' ? 'user' : 'search') + '<span>' + hl(s.t, v) + '</span><span class="k">' + (KLAB[s.k] || '') + '</span></button>'; }).join('') +
        '<button role="option" data-a="sug-ai" data-v="' + esc(v) + '">' + ic('spark') + '<span>讓 AI 幫你理解「' + esc(clip(v, 14)) + '」</span></button>';
    }
    box.innerHTML = h; box.hidden = false;
  }
  function hideSug() { var b = $('hbsug'); if (b) b.hidden = true; }
  H.hideSug = hideSug;

  // ---------- 角色卡 ----------
  function heat(c) {
    if (c.src === 'community') return { n: (c.adds || 0), t: '人認識', l: c.likes || 0 };
    return null;
  }
  function creatorLine(c) {
    var cr = c.creator || {};
    return '<span class="hb-meta"><span class="av">' + (cr.kind === 'official' ? ic('verified') : mono(cr.name)) + '</span><span class="nm">' + esc(cr.name || '') + '</span>' + (cr.verified ? ic('verified', 'vf') : '') +
      (function () { var h = heat(c); return h ? '<span class="heat" title="' + h.n + ' ' + h.t + '・' + h.l + ' 個喜歡">' + ic('fire') + fmtN(h.n) + '</span>' : c.added ? '<span class="heat">已認識</span>' : ''; })() + '</span>';
  }
  function badges(c) {
    var b = [];
    if (c.src === 'official') b.push('<span class="hb-badge ok">官方</span>');
    else if (c.src === 'fan') b.push('<span class="hb-badge">二創</span>');
    else if (c.src === 'community') b.push('<span class="hb-badge ice">社群</span>');
    else if (c.src === 'mine') b.push('<span class="hb-badge">我的角色</span>');
    if (c.added && c.src !== 'mine') b.push('<span class="hb-badge">已認識</span>');
    return '<span class="hb-badges">' + b.join('') + '</span>';
  }
  function mbtiChip(c) { return c.mbti ? '<span class="mb' + (c.mbtiOwn ? '' : ' g') + '" title="' + (c.mbtiOwn ? '作者寫的' : '系統依設定推測') + '">' + esc(c.mbti) + '</span>' : ''; }
  function primaryLabel(c) { return c.added ? '進入角色' : c.src === 'community' ? '認識 TA' : '認識 TA'; }
  function card(r, i, opt) {
    opt = opt || {};
    var c = r.c || r, fv = isFav(c.id), sel = S.cmp.indexOf(c.id) >= 0;
    var labels = workGroups(S.cat) && c.workName ? D.uniq([c.workName].concat(c.allTags)) : c.allTags;
    var tags = labels.slice(0, 3).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('');
    var why = r.why && r.why.length ? '<p class="hb-why">符合：' + esc(r.why.slice(0, 4).join('、')) + '</p>' : '';
    var sc = r.S != null ? '<div class="hb-score" aria-label="推薦分數">' + [['K', '關鍵字'], ['P', '人格'], ['W', '世界'], ['I', '互動'], ['Q', '品質']].map(function (k) { var on = k[0] === 'Q' || (r.act && r.act[k[0]]); return '<span class="' + (on ? '' : 'off') + '"><b>' + (on ? r[k[0]] : '—') + '</b>' + k[1] + '</span>'; }).join('') + '</div>' : '';
    return '<article class="hb-card' + (sel ? ' sel' : '') + '" style="--n:' + Math.min(i || 0, 16) + '" data-id="' + esc(c.id) + '">' +
      '<button class="hb-cover" data-a="open" data-id="' + esc(c.id) + '" aria-label="查看 ' + esc(c.name) + ' 的資料">' + img(c) + badges(c) +
        '<span class="hb-cname"><b>' + esc(c.name) + '</b><small>' + esc(c.occupation || c.workName || '') + '</small></span></button>' +
      '<button class="hb-star' + '" data-a="fav" data-id="' + esc(c.id) + '" aria-pressed="' + fv + '" aria-label="' + (fv ? '取消收藏 ' : '收藏 ') + esc(c.name) + '">' + ic('star') + '</button>' +
      '<button class="hb-more" data-a="card-menu" data-id="' + esc(c.id) + '" aria-label="' + esc(c.name) + ' 的更多動作">' + ic('more') + '</button>' +
      '<div class="hb-cbody"><span class="hb-lname">' + esc(c.name) + '<small>' + esc(c.occupation || '') + '</small></span>' +
        '<p class="hb-intro">' + esc(c.tagline || clip(c.persona, 60) || '這位角色還沒有簡介') + '</p>' +
        '<div class="hb-ctags">' + mbtiChip(c) + tags + '</div>' + (opt.noWhy ? '' : why) + sc + creatorLine(c) +
        '<div class="hb-cbtns"><button class="hb-btn pri" data-a="enter" data-id="' + esc(c.id) + '">' + ic('chat') + primaryLabel(c) + '</button><button class="hb-btn" data-a="open" data-id="' + esc(c.id) + '">查看詳情</button></div>' +
      '</div></article>';
  }
  function mini(c, extra) {
    return window.WOS.ui.roleCard(c,'hb-mini','hb-cover','t',img(c) + badges(c),extra || c.tagline || c.occupation || '');
  }
  function railRow(c, sub) {
    return window.WOS.ui.roleCard(c,'hb-mrow','ph','',img(c),sub || c.tagline || c.occupation || '');
  }
  H.card = card; H.mini = mini; H.badges = badges; H.creatorLine = creatorLine; H.mbtiChip = mbtiChip;

  // ---------- 空狀態、載入中 ----------
  function emptyArt() { return '<svg class="art" viewBox="0 0 150 110" aria-hidden="true"><path class="l" d="M20 80 L52 40 L84 62 L118 22 L136 58"/><circle class="s" cx="20" cy="80" r="3"/><circle class="s" cx="52" cy="40" r="4"/><circle class="s" cx="84" cy="62" r="3"/><circle class="s" cx="118" cy="22" r="4.5"/><circle class="s" cx="136" cy="58" r="2.5"/><circle class="s" cx="70" cy="18" r="1.6"/><circle class="s" cx="104" cy="92" r="1.6"/></svg>'; }
  function empty(t, p, btns) { return '<div class="hb-empty">' + emptyArt() + '<h3>' + esc(t) + '</h3><p>' + p + '</p>' + (btns || '') + '</div>'; }
  function loader(t) { return window.WOS.ui.loading(t,'hb-load','<span class="hb-stars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>'); }
  function skel(n) { var h = ''; for (var i = 0; i < (n || 6); i++) h += '<div class="hb-skel" aria-hidden="true"><div class="c"></div><div class="l"></div><div class="l"></div></div>'; return '<div class="hb-grid">' + h + '</div>'; }
  H.empty = empty; H.loader = loader; H.skel = skel; H.emptyArt = emptyArt;

  // ---------- 頂部、分類、分頁、底部導覽 ----------
  var CATS = [['all', '全部'], ['original', '原創'], ['anime', '動漫'], ['game', '遊戲'], ['virtual', '虛擬角色'], ['fan', '二創'], ['met', '已認識'], ['mine', '我的角色']];
  function catCount(k) {
    var groups = workGroups(k);
    if (groups) return Array.from(groups.values()).reduce(function (n, cards) { return n + cards.length; }, 0);
    return S.list.filter(function (c) { return k === 'all' ? true : k === 'met' ? c.added : k === 'mine' ? c.src === 'mine' : k === 'fan' ? c.src === 'fan' || c.kind === 'fan' : E.kindOf(c) === k; }).length;
  }
  function noticeCount() { try { return H.notices ? H.notices().filter(function (n) { return n.fresh; }).length : 0; } catch (e) { return 0; } }
  function paintTop() {
    var ae = document.activeElement, keep = ae && ae.id === 'lbq' ? { v: ae.value, s: ae.selectionStart, e: ae.selectionEnd } : null;
    if (keep) { S.q = keep.v; }
    paintTop0();
    if (keep) { var q = $('lbq'); if (q) { q.value = keep.v; q.focus(); try { q.setSelectionRange(keep.s, keep.e); } catch (er) { /* 略過 */ } } }
  }
  function paintTop0() {
    var me = (function () { try { var se = JSON.parse(localStorage.getItem('yowen_session') || 'null'); return se && (se.nick || se.id) || '我'; } catch (e) { return '我'; } })();
    var nc = noticeCount();
    $('hbtop').innerHTML = (IN ? '' : '<button class="hb-back" data-a="exit" aria-label="返回">' + ic('back') + '</button>') +
      '<button class="hb-logo" data-a="tab" data-v="home" aria-label="角色中心首頁"><span class="mk">' + ic('spark') + '</span><span><b>ANGEL.NET</b><small>角色中心</small></span></button>' +
      '<span style="flex:1" class="hb-phsp"></span>' +
      searchBox() +
      '<nav class="hb-tnav" aria-label="角色中心">' +
        '<button class="hb-tbtn' + (S.tab === 'search' ? ' on' : '') + '" data-a="tab" data-v="search">' + ic('compass') + '探索</button>' +
        '<button class="hb-tbtn' + (S.tab === 'fav' ? ' on' : '') + '" data-a="tab" data-v="fav">' + ic('folder') + '收藏</button>' +
        '<button class="hb-tbtn' + (S.view === 'notice' ? ' on' : '') + '" data-a="view" data-v="notice" aria-label="通知' + (nc ? '，' + nc + ' 則新的' : '') + '">' + ic('bell') + '通知' + (nc ? '<span class="dot"></span>' : '') + '</button>' +
        '<button class="hb-me" data-a="tab" data-v="me" aria-label="個人中心">' + mono(me).slice(0, 2) + '</button></nav>' +
      '<button class="hb-tbtn hb-phbell" data-a="view" data-v="notice" aria-label="通知' + (nc ? '，' + nc + ' 則新的' : '') + '">' + ic('bell') + (nc ? '<span class="dot"></span>' : '') + '</button>';
  }
  function paintCats() {
    var el = $('hbcats');
    var showCats = (S.tab === 'home' || S.tab === 'search') && !S.view;
    el.hidden = !showCats;
    if (!showCats) return;
    el.innerHTML = CATS.map(function (c) { var n = S.list.length ? catCount(c[0]) : null; if (n === 0 && c[0] !== 'all' && c[0] !== S.cat) return ''; return '<button class="hb-cat' + (S.cat === c[0] ? ' on' : '') + '" data-a="cat" data-v="' + c[0] + '">' + c[1] + (n != null ? '<b>' + n + '</b>' : '') + '</button>'; }).join('');
  }
  function paintTabs() {
    var el = $('hbtabs'); if (!IN) { el.innerHTML = ''; return; }
    var T = [['home', '探索'], ['search', '搜尋'], ['fav', '收藏'], ['me', '我的']];
    el.innerHTML = T.map(function (t) { var on = S.tab === t[0] && !S.view; return '<button data-a="tab" data-v="' + t[0] + '" class="' + (on ? 'on' : '') + '"' + (on ? ' aria-current="page"' : '') + '>' + t[1] + '</button>'; }).join('');
  }
  function paintBnav() {
    var el = $('hbbnav'); if (IN) { el.innerHTML = ''; return; }
    var T = [['home', '首頁', 'home'], ['search', '探索', 'compass'], ['fav', '收藏', 'folder'], ['chat', '消息', 'chat'], ['me', '個人中心', 'user']];
    el.innerHTML = T.map(function (t) { var on = S.tab === t[0] && !S.view; return '<button data-a="' + (t[0] === 'chat' ? 'go-chat' : 'tab') + '" data-v="' + t[0] + '" class="' + (on ? 'on' : '') + '"' + (on ? ' aria-current="page"' : '') + '>' + ic(t[2]) + t[1] + '</button>'; }).join('');
  }

  // ---------- 首頁 ----------
  function rowSec(title, sub, cs, more) {
    if (!cs || !cs.length) return '';
    return '<section class="hb-sec"><div class="hb-sech"><h2>' + esc(title) + '</h2>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + (more ? '<button class="more" data-a="' + more[0] + '" data-v="' + esc(more[1] || '') + '">更多 ›</button>' : '') + '</div><div class="hb-row">' + cs.map(function (c) { return mini(c); }).join('') + '</div></section>';
  }
  H.rowSec = rowSec;
  function ctx() { return { favs: Object.keys(FAV.items).filter(isFav), views: prefs.personal ? VIEWS.r : [], log: prefs.personal ? ls(K.log, []) : [], viewCount: function (c) { return VIEWS.n[c.id] || 0; }, now: Date.now() }; }
  H.ctx = ctx;
  function homeHtml() {
    var h = '<section class="hb-hero"><div class="kick">ANGEL.NET // CHARACTER HUB</div><h1>遇見一個新的人。</h1>';
    var hot = E.boards(ls(K.log, []), S.list).tags.slice(0, 6).map(function (x) { return x[0]; });
    var quick = D.uniq(hot.concat(['溫柔', '傲嬌', '外冷內熱', '幽默', '黏人', '理性', '腹黑', '毒舌'])).slice(0, 10);
    h += '<div class="hb-quick">' + quick.map(function (t) { return '<button class="hb-tag" data-a="qtag" data-v="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div></section>';
    if (loading()) return h + '<section class="hb-sec">' + loader('正在把角色排進星圖…') + skel(4) + '</section>';
    if (!S.list.length) return h + (S.live ? empty('還沒有角色', '讀不到角色資料，等一下再試。', '<button class="hb-btn pri" data-a="retry">' + ic('refresh') + '重新整理</button>') : empty('角色搜尋要在 WARMTH OS 裡打開', '從主畫面或聊天的「角色」分頁打開，才讀得到角色。'));
    // 內建二創卡依作品批次追加，與下方的社群「最近上架」分列。
    var fan = (S._off || []).filter(function (c) { return c.src === 'fan' && c.workName; });
    if (fan.length) {
      var latest = fan[fan.length - 1].workName;
      var batch = fan.filter(function (c) { return c.workName === latest; });
      h += '<section class="hb-sec" id="hbnewfan"><div class="hb-sech"><h2>二創新上架</h2><small>' +
        esc(latest) + '</small><a class="more" href="../roles/" target="_blank" rel="noopener">公開圖鑑 ↗</a></div>' +
        '<div class="hb-row">' + batch.map(function (c) { return mini(c); }).join('') + '</div></section>';
    }
    var R = E.recs(S.list, prefs.personal ? ctx() : { favs: [], views: [], log: [], now: Date.now() });
    var sp = R.today[0];
    if (sp) h += '<section class="hb-sec"><button class="hb-spot" data-a="open" data-id="' + esc(sp.id) + '"><span class="ph">' + img(sp) + '</span><span><span class="k">TODAY // 今日推薦</span><b>' + esc(sp.name) + '</b><q>' + esc(sp.tagline || clip(sp.persona, 70)) + '</q><span class="hb-tags">' + sp.allTags.slice(0, 3).map(function (t) { return '<span class="hb-ptag">' + esc(t) + '</span>'; }).join('') + '</span></span></button></section>';
    h += '<section class="hb-sec"><div class="hb-tiles">' +
      tile('ai', 'spark', 'AI 找角色', '用一句話描述', '') + tile('radar', 'radar', '人格雷達', '拉數值找角色', 'm') + tile('blind', 'gift', '角色盲盒', '每天免費開', 'm') + tile('graph', 'graph', '關係圖譜', '誰認識誰', 'm') +
      tile('combo', 'combo', '角色組合', '同世界、對立性格、小隊', 'm') + tile('rank', 'fire', '熱搜榜', '大家都在找', 'm') + tile('compare', 'cmp', '角色比較', '最多四位並排', 'm') + tile('tax', 'tree', '分類探索', '十二大類性格', 'm') +
      '</div></section>';
    if (prefs.personal) { h += rowSec('你可能喜歡', '依你的收藏、看過的角色與搜尋', R.forYou); h += rowSec('和你收藏的很像', '', R.simFav); }
    h += rowSec('編輯精選', '人設完整的官方角色', R.editor);
    h += rowSec('小眾寶藏', '你還沒點開過的好角色', R.gems);
    h += rowSec('高人氣', '社群・真實的認識人數', R.popular);
    h += rowSec('新人創作者', '第一次上傳的作者', R.newbie);
    h += rowSec('最近上架', '社群', R.recent);
    h += rowSec('人設最完整', '', R.quality);
    if (S.st.cm !== 'ready' && S.st.cm !== 'loading') h += '<p class="hb-note">' + ic('shield') + (S.st.cm === 'not_ready' ? '社群角色庫還沒開通，現在只有官方、二創與你自己的角色。' : '社群角色暫時讀不到（' + esc(S.cmMsg || S.st.cm) + '）。官方角色照常可以用。') + '</p>';
    h += '<section class="hb-sec"><div class="hb-sech"><h2>分類探索</h2><small>點一個標籤就搜</small><button class="more" data-a="view" data-v="tax">全部分類 ›</button></div>' + taxHtml(true) + '</section>';
    h += '<section class="hb-sec"><div class="hb-tiles">' + tile('create', 'plus', '做一位自己的角色', '快速建立、詳細設定或讓 AI 寫', '') + tile('studio', 'up', '創作者中心', '上傳到社群、品質檢查', 'm') + '</div></section>';
    return h;
  }
  function tile(v, icon, t, s, cls) { return '<button class="hb-tile" data-a="' + (v === 'create' ? 'create' : 'view') + '" data-v="' + v + '"><span class="ic' + (cls ? ' ' + cls : '') + '">' + ic(icon) + '</span><span><b>' + esc(t) + '</b><small>' + esc(s) + '</small></span></button>'; }
  function taxHtml(short) {
    return '<div class="hb-tax">' + D.TAG_CATS.map(function (g, i) {
      var tags = D.TAGS.filter(function (t) { return t.cat === g[0]; });
      if (!tags.length) return '';
      return '<details' + (!short && i < 2 ? ' open' : '') + '><summary>' + esc(g[1]) + '<small>' + tags.length + '</small>' + ic('down') + '</summary><div class="hb-tags">' + tags.map(function (t) { var n = S.list.filter(function (c) { return c.allTags.indexOf(t.k) >= 0; }).length; return '<button class="hb-tag" data-a="qtag" data-v="' + esc(t.k) + '">' + esc(t.k) + (n ? ' <small style="opacity:.6">' + n + '</small>' : '') + '</button>'; }).join('') + '</div></details>';
    }).slice(0, short ? 6 : 12).join('') + '</div>';
  }
  H.taxHtml = taxHtml;

  // ---------- 搜尋結果 ----------
  var SORTS = [['best', '綜合推薦'], ['new', '最新'], ['chats', '最多人聊天'], ['favs', '最多收藏'], ['rating', '評價最高'], ['revisit', '最常回訪'], ['complete', '人設完整度'], ['updated', '最近更新']];
  var MODES = [['card', '卡片', 'grid'], ['list', '列表', 'list'], ['detail', '詳細', 'detail'], ['masonry', '瀑布流', 'masonry']];
  function condCount(c) { return E.describe(c).length; }
  H.condCount = condCount;
  function condChips(c, removable) {
    var B = { must: '必須', should: '最好', not: '排除', range: '範圍', kw: '關鍵字' };
    return E.describe(c).map(function (d, i) { return '<span class="hb-cond" data-b="' + d.b + '"><span class="b">' + B[d.b] + '</span>' + esc(d.t) + (removable ? '<button class="x" data-a="cond-x" data-i="' + i + '" aria-label="拿掉 ' + esc(d.t) + '">' + ic('close') + '</button>' : '') + '</span>'; }).join('');
  }
  H.condChips = condChips;
  function worksHtml(groups) {
    var tiles = Array.from(groups.entries()).reverse().map(function (entry) {
      var title = entry[0], cards = entry[1], cover = cards.find(function (c) { return c.avatar; }) || cards[0];
      return '<button type="button" class="hb-work" data-a="work" data-v="' + esc(title) + '">' +
        '<span class="hb-work-pic" aria-hidden="true">' + img(cover) + '</span>' +
        '<b>' + esc(title) + '</b><small>' + cards.length + ' 位角色</small></button>';
    });
    return '<div class="hb-sech"><h2>依作品瀏覽</h2><small>' + groups.size + ' 部作品</small>' +
      '<button class="more" data-a="filters">篩選</button></div><div class="hb-works">' + tiles.join('') + '</div>';
  }
  function leaveWork() {
    if (S.tab !== 'search' || S.view || !workGroups(S.cat) || (!selectedWork && E.empty(S.cond))) return false;
    var prev = selectedWork;
    selectedWork = edition = ''; S.q = ''; S.cond = E.blank(); S.ai = null; S.shown = 40;
    render(); mainEl.scrollTop = prev ? workScroll : 0;
    var tile = Array.from(mainEl.querySelectorAll('.hb-work')).find(function (b) { return b.dataset.v === prev; });
    if (tile) tile.focus({ preventScroll: true });
    return true;
  }
  // Keep one stable, named grid slot per result. Outside the overscan
  // area only its cover button remains, without images, SVGs or controls.
  // A keyboard user can still tab to every name and open the full card.
  let nextRows=null, roleWindow=null;
  const canWindow=n=>n>40 && S.mode!=='masonry' && 'IntersectionObserver' in window;
  function roleSlot(row) {
    const c=row.c || row;
    return '<button type="button" class="hb-slot" data-a="open" data-id="'+esc(c.id)+
      '" aria-label="查看 '+esc(c.name)+' 的資料">'+esc(c.name)+'</button>';
  }
  function windowRoles(grid,rows) {
    grid.setAttribute('data-windowed','');
    const indexes=new WeakMap();
    function anchorIndex() {
      // Ordered grid rows have a monotone bottom. Locate the first visible
      // row without walking hundreds of results or depending on hit testing.
      const top=mainEl.getBoundingClientRect().top;
      let lo=0,hi=grid.children.length;
      while (lo<hi) {
        const i=(lo+hi)>>1;
        if (grid.children[i].getBoundingClientRect().bottom<=top) lo=i+1;
        else hi=i;
      }
      return Math.min(lo,grid.children.length-1);
    }
    function watch(el,index) { indexes.set(el,index);observer.observe(el); }
    function replace(el,show,height) {
      if (!grid.isConnected || el.parentNode!==grid) return;
      const index=indexes.get(el),row=rows[index];
      if (!row || el.dataset.id!==String((row.c || row).id)) return;
      observer.unobserve(el);
      el.insertAdjacentHTML('beforebegin',show ? card(row,index) : roleSlot(row));
      const next=el.previousElementSibling;
      if (!show) next.style.blockSize=height;
      el.remove();
      watch(next,index);
      return next;
    }
    const observer=new IntersectionObserver(entries=>{
      if (!grid.isConnected) return;
      const writes=[];
      for (const {target,isIntersecting,boundingClientRect} of entries) {
        if (target.parentNode!==grid) continue;
        const stub=target.classList.contains('hb-slot');
        if (stub && isIntersecting) writes.push([target,true]);
        else if (!stub && !isIntersecting && boundingClientRect.height &&
                 !target.contains(document.activeElement) && !target.classList.contains('press')) {
          // Read layout height before mutating any of the cards. An OS zoom
          // changes the viewport rectangle, not the block size in this grid.
          writes.push([target,false,getComputedStyle(target).height]);
        }
      }
      if (!writes.length) return;
      const scroll=mainEl.scrollTop,index=anchorIndex();
      const before=grid.children[index].offsetTop;
      for (const op of writes) replace(...op);
      // A tall card above the viewport may replace a shorter estimate.
      // Keep the same first row at the same pixel, including on WebKit.
      const shift=grid.children[index].offsetTop-before;
      if (shift) mainEl.scrollTop=scroll+shift;
    },{root:mainEl,rootMargin:'980px 0px'});
    function focus(e) {
      const el=e.target;
      if (el.classList.contains('hb-slot')) {
        const prev=e.relatedTarget;
        const backwards=prev && (prev.compareDocumentPosition(el)&Node.DOCUMENT_POSITION_PRECEDING);
        const node=replace(el,true);
        const buttons=Array.from(node?.querySelectorAll('button') || []).filter(b=>b.offsetHeight>0);
        (backwards ? buttons.at(-1) : buttons[0])?.focus();
      }
    }
    // A focused card is pinned while it has focus. Recheck it on blur even
    // if it has already left the observed area and will not cross it again.
    function unpin(e) {
      const el=e.target.closest('.hb-card');
      if (!el || el.contains(e.relatedTarget) || !indexes.has(el)) return;
      observer.unobserve(el);observer.observe(el);
    }
    grid.addEventListener('focusin',focus);
    grid.addEventListener('focusout',unpin);
    Array.from(grid.children).forEach(watch);
    return {
      grid,
      append(items){
        const from=rows.length;
        rows.push(...items);
        grid.insertAdjacentHTML('beforeend',items.map(roleSlot).join(''));
        for(let i=from;i<rows.length;i++) watch(grid.children[i],i);
      },
      destroy(){
        observer.disconnect();
        grid.removeEventListener('focusin',focus);
        grid.removeEventListener('focusout',unpin);
      }
    };
  }
  function resultsHtml() {
    var h = '', c = S.cond, nC = condCount(c);
    if (nC) h += '<div class="hb-conds">' + condChips(c, true) + '<button class="hb-clear" data-a="cond-clear">全部清除</button><button class="hb-clear" data-a="save-search">' + ic('star') + ' 存成我的理想角色</button></div>';
    if (S.ai) h += '<div class="hb-aiexp">' + ic('spark') + ' <b>我理解成：</b>' + esc(S.ai.exp || '') + '<span class="src">' + (S.ai.src === 'ai' ? '由你設定的 AI 模型解析' : '本機解析（AI 沒有回應，改用關鍵字理解）') + '・可以在下面繼續說，例如「這些都太冷淡了」</span></div>';
    if (c.blocked && c.blocked.length) h += '<div class="hb-warn">「' + esc(c.blocked.join('、')) + '」是戀愛向的關係，要成年才能搜尋。' + (S.gateOk ? '在「我的 → 帳號與安全」確認年齡後就能用。' : '') + '</div>';
    if (loading()) return h + loader('正在找…') + skel(6);
    var groups = workGroups(S.cat);
    if (groups && groups.size) {
      if (!selectedWork && E.empty(c)) return h + worksHtml(groups);
      var codes = editionsForWork();
      var codeForWorld = codes.length === 1 ? codes[0] : edition;
      var member = codeForWorld && codes.includes(codeForWorld) && games.get(selectedWork).find(function (c) { return c.edition === codeForWorld; });
      h = '<div class="hb-workbar"><button data-a="works">‹ 全部作品</button><h2>' +
        esc(edition && member && member.editionTitle || selectedWork || '跨作品搜尋') + '</h2></div>' + h;
      if (codes.length > 1) h += '<div class="hb-tags hb-editions" role="group" aria-label="遊戲版本">' +
        [''].concat(codes).map(function (code) {
          return '<button type="button" class="hb-tag' + (edition === code ? ' on' : '') + '" data-a="edition" data-v="' +
            esc(code) + '" aria-pressed="' + (edition === code) + '">' + esc(code || '全部') + '</button>';
        }).join('') + '</div>';
      if (member) {
        var book = /^official_([a-z0-9-]+)_/.exec(member.rid);
        if (book) h += '<a class="hb-edition-world" href="../roles/?work=' + book[1] + '&amp;edition=' +
          encodeURIComponent(codeForWorld) + '&amp;world=1" target="_blank" rel="noopener">' +
          esc(codeForWorld) + ' 遊戲世界觀（含劇透）↗</a>';
      } else if (S.cat === 'anime' && selectedWork) {
        var show = (groups.get(selectedWork) || []).find(function (c) { return c.animeBook; });
        if (show) h += '<a class="hb-edition-world" href="../roles/?work=' + encodeURIComponent(show.animeBook) +
          '&amp;world=1" target="_blank" rel="noopener">作品世界觀（含劇透）↗</a>';
      }
    }
    var res = run();
    if (res.unmatched && res.unmatched.length) h += '<p class="hb-note">' + ic('search') + '沒有角色對得上「' + esc(res.unmatched.join('」「')) + '」' + (res.length ? '，下面是其他條件的結果。' : '。') + '</p>';
    var cmpN = S.cmp.length;
    h += '<div class="hb-bar"><span class="n"><b>' + res.length + '</b> 位角色</span><span class="sp"></span>' +
      '<label class="hb-sel"><span class="sr">排序</span><select data-a="sort" aria-label="排序">' + SORTS.map(function (s) { return '<option value="' + s[0] + '"' + (S.sort === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') + '</select>' + ic('down') + '</label>' +
      '<div class="hb-modes" role="radiogroup" aria-label="顯示方式">' + MODES.map(function (m) { return '<button role="radio" aria-checked="' + (S.mode === m[0]) + '" class="' + (S.mode === m[0] ? 'on' : '') + '" data-a="mode" data-v="' + m[0] + '" aria-label="' + m[1] + '" title="' + m[1] + '">' + ic(m[2]) + '</button>'; }).join('') + '</div>' +
      '<button class="hb-fbtn" data-a="filters">' + ic('filter') + '篩選' + (nC ? '<span class="n">' + nC + '</span>' : '') + '</button></div>';
    if (!res.length) {
      var sug = E.describe(c).slice(0, 4);
      return h + empty(S.list.length ? '沒有找到符合的角色' : '這裡還沒有角色', S.list.length ? (nC ? '條件可能太嚴格了。試著拿掉一兩個條件，或改用 AI 找角色，用一句話描述你想要的感覺。' : '換個關鍵字試試看。') : '角色讀進來之後就會出現在這裡。',
        (sug.length ? '<div class="hb-tags">' + sug.map(function (d, i) { return '<button class="hb-tag" data-s="not" data-a="cond-x" data-i="' + i + '">拿掉 ' + esc(d.t) + '</button>'; }).join('') + '</div>' : '') +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center"><button class="hb-btn" data-a="retry">' + ic('refresh') + '重新整理</button>' + (nC ? '<button class="hb-btn" data-a="cond-clear">清除條件</button>' : '') + '<button class="hb-btn pri" data-a="ai">' + ic('spark') + 'AI 找角色</button></div>');
    }
    var show = res.slice(0, S.shown);
    nextRows=canWindow(show.length) ? show : null;
    h += '<div class="hb-grid m-' + S.mode + '" id="hbgrid">' +
      show.map((r,i)=>nextRows && i>=12 ? roleSlot(r) : card(r,i)).join('') + '</div>';
    if (res.length > S.shown) h += '<div style="text-align:center;margin:16px 0"><button class="hb-btn" data-a="more-res" id="hbmore">再看 ' + Math.min(40, res.length - S.shown) + ' 位</button></div>';
    if (S.st.cm === 'loading') h += loader('社群角色還在讀…');
    else if (S.st.cm === 'not_ready') h += '<p class="hb-note">' + ic('shield') + '社群角色庫還沒開通，結果只有官方、二創與你自己的角色。</p>';
    else if (S.st.cm !== 'ready') h += '<p class="hb-note">' + ic('shield') + '社群角色暫時讀不到。<button class="hb-clear" data-a="retry">重試</button></p>';
    return h;
  }

  // ---------- 篩選面板（電腦：左邊固定、即時套用；手機、平板：抽屜，按「套用」才生效） ----------
  // 標籤點一下＝最好有（SHOULD），兩下＝一定要（MUST），三下＝排除（NOT），四下＝取消
  var GROUPS = [['src', '來源'], ['basic', '基本資料'], ['tags', '性格標籤'], ['rels', '與你的關係'], ['worlds', '世界觀'], ['stories', '故事類型'], ['styles', '聊天風格'], ['traits', '互動行為'], ['dims', '人格數值'], ['adv', '條件組合']];
  var openGrp = ls('warmth.hub.fgrp', { src: 1, tags: 1 });
  function stOf(c, f, v) { return c.must[f].indexOf(v) >= 0 ? 'must' : c.should[f].indexOf(v) >= 0 ? 'should' : c.not[f].indexOf(v) >= 0 ? 'not' : ''; }
  function chip(c, f, v, zh, lock) {
    var st = stOf(c, f, v);
    return '<button class="hb-tag" data-a="fchip" data-f="' + f + '" data-v="' + esc(v) + '"' + (st ? ' data-s="' + st + '"' : '') + (lock ? ' disabled title="戀愛向的關係要成年才能搜尋"' : '') + ' aria-pressed="' + (!!st) + '">' + (lock ? ic('lock', 'lk') : '') + esc(zh) + '</button>';
  }
  function grpCount(c, g) {
    var F = { src: ['src'], basic: ['gender', 'ages', 'zodiac', 'species', 'jobs', 'mbti'], tags: ['tags'], rels: ['rels'], worlds: ['worlds'], stories: ['stories'], styles: ['styles'] }[g];
    if (F) return F.reduce(function (s, f) { return s + c.must[f].length + c.should[f].length + c.not[f].length; }, 0) + (g === 'basic' && c.age ? 1 : 0);
    if (g === 'traits') return Object.keys(c.traits).length;
    if (g === 'dims') return Object.keys(c.dims).length;
    return 0;
  }
  function filterBody(c) {
    var h = '<p class="hb-legend"><span><i style="background:var(--ice)"></i>點一下：最好有</span><span><i style="background:var(--ice);box-shadow:0 0 0 2px var(--bg),0 0 0 3px var(--ice)"></i>兩下：一定要</span><span><i style="background:rgba(229,141,158,.5)"></i>三下：排除</span></p>';
    GROUPS.forEach(function (g) {
      var n = grpCount(c, g[0]), body = '';
      if (g[0] === 'src') body = '<div class="hb-tags">' + [['official', '官方'], ['fan', '二創'], ['community', '社群'], ['mine', '我的角色']].map(function (x) { return chip(c, 'src', x[0], x[1]); }).join('') + '</div>' + (S.st.cm === 'not_ready' ? '<p class="hb-note">社群角色庫還沒開通。</p>' : '');
      else if (g[0] === 'basic') {
        body = '<div class="hb-fsub">性別</div><div class="hb-tags">' + D.GENDERS.map(function (x) { var v = Array.isArray(x) ? x[0] : x, z = Array.isArray(x) ? x[1] : x; return chip(c, 'gender', v, z); }).join('') + '</div>' +
          '<div class="hb-fsub">年齡設定</div><div class="hb-tags">' + D.AGES.map(function (x) { return chip(c, 'ages', x[0], x[1]); }).join('') + '</div>' +
          '<div class="hb-range"><span>歲數</span><div class="hb-dual" data-k="age"><span class="fill"></span><input type="range" min="0" max="100" value="' + (c.age ? c.age[0] : 0) + '" data-a="age-lo" aria-label="最小歲數"><input type="range" min="0" max="100" value="' + (c.age ? Math.min(100, c.age[1]) : 100) + '" data-a="age-hi" aria-label="最大歲數"></div><output>' + (c.age ? c.age[0] + '–' + (c.age[1] >= 100 ? '∞' : c.age[1]) : '不限') + '</output></div>' +
          '<div class="hb-fsub">種族</div><div class="hb-tags">' + D.SPECIES.map(function (x) { return chip(c, 'species', x.k, x.zh); }).join('') + '</div>' +
          '<div class="hb-fsub">職業</div><div class="hb-tags">' + D.JOBS.map(function (x) { return chip(c, 'jobs', x.k, x.zh); }).join('') + '</div>' +
          '<div class="hb-fsub">MBTI <small style="font-weight:400">（沒寫的角色是系統推測）</small></div><div class="hb-tags">' + D.MBTIS.map(function (x) { return chip(c, 'mbti', x, x); }).join('') + '</div>' +
          '<div class="hb-fsub">星座</div><div class="hb-tags">' + D.ZODIAC.map(function (x) { return chip(c, 'zodiac', x, x + '座'); }).join('') + '</div>';
      } else if (g[0] === 'tags') body = D.TAG_CATS.map(function (tc) { var ts = D.TAGS.filter(function (t) { return t.cat === tc[0]; }); return ts.length ? '<div class="hb-fsub">' + esc(tc[1]) + '</div><div class="hb-tags">' + ts.map(function (t) { return chip(c, 'tags', t.k, t.k); }).join('') + '</div>' : ''; }).join('');
      else if (g[0] === 'rels') body = '<div class="hb-tags">' + D.RELS.map(function (r) { return chip(c, 'rels', r.k, r.zh, r.romance && !S.adult); }).join('') + '</div>' + (S.adult ? '' : '<p class="hb-note">' + ic('lock') + '戀人、婚姻、前任、暗戀要成年才能搜尋。</p>');
      else if (g[0] === 'worlds') body = '<div class="hb-tags">' + D.WORLDS.map(function (w) { return chip(c, 'worlds', w.k, w.zh); }).join('') + '</div>';
      else if (g[0] === 'stories') body = '<div class="hb-tags">' + D.STORIES.map(function (s) { return chip(c, 'stories', s.k, s.zh, s.k === 'romance' && !S.adult); }).join('') + '</div>';
      else if (g[0] === 'styles') body = '<div class="hb-tags">' + D.STYLES.map(function (s) { return chip(c, 'styles', s.k, s.zh); }).join('') + '</div>';
      else if (g[0] === 'traits') body = D.TRAITS.map(function (t) { var cur = c.traits[t.k] || ''; return '<div class="hb-trait"><span>' + esc(t.zh) + '</span><div class="hb-tags">' + '<button class="hb-tag' + (!cur ? ' on' : '') + '" data-a="ftrait" data-k="' + t.k + '" data-v="">不限</button>' + t.v.map(function (x) { var st = cur === x[0] ? 'should' : cur === '!' + x[0] ? 'not' : ''; return '<button class="hb-tag" data-a="ftrait" data-k="' + t.k + '" data-v="' + x[0] + '"' + (st ? ' data-s="' + st + '"' : '') + '>' + esc(x[1]) + '</button>'; }).join('') + '</div></div>'; }).join('');
      else if (g[0] === 'dims') body = '<p class="hb-note" style="margin:0 0 8px">角色設定裡的數值（0–100），不是心理測驗。拉出想要的範圍。</p>' + D.DIMS.map(function (d) { var r = c.dims[d.k] || [0, 100]; return '<div class="hb-range"><span>' + esc(d.zh) + '</span><div class="hb-dual" data-k="' + d.k + '"><span class="fill"></span><input type="range" min="0" max="100" step="5" value="' + r[0] + '" data-a="dim-lo" data-k="' + d.k + '" aria-label="' + esc(d.zh) + '最小"><input type="range" min="0" max="100" step="5" value="' + r[1] + '" data-a="dim-hi" data-k="' + d.k + '" aria-label="' + esc(d.zh) + '最大"></div><output>' + (c.dims[d.k] ? r[0] + '–' + r[1] : '不限') + '</output></div>'; }).join('');
      else if (g[0] === 'adv') body = '<div class="hb-fsub">「一定要」的條件</div><div class="hb-seg" role="radiogroup"><button role="radio" aria-checked="' + (c.mode !== 'any') + '" class="' + (c.mode !== 'any' ? 'on' : '') + '" data-a="fmode" data-v="all">全部符合（AND）</button><button role="radio" aria-checked="' + (c.mode === 'any') + '" class="' + (c.mode === 'any' ? 'on' : '') + '" data-a="fmode" data-v="any">任一符合（OR）</button></div>' +
        '<label class="hb-chk"><input type="checkbox" data-a="ffuzzy"' + (c.fuzzy !== false ? ' checked' : '') + '><span>模糊比對<small>允許相近的標籤（例如「溫柔」也接受「照顧型」）</small></span></label>' +
        '<label class="hb-chk"><input type="checkbox" data-a="fdimhard"' + (c.dimsHard ? ' checked' : '') + '><span>人格數值一定要在範圍內<small>關掉的話，接近範圍的也會列出來（分數較低）</small></span></label>' +
        '<div class="hb-fsub">關鍵字（例如外貌、物品）</div><input class="hb-input" data-a="fterms" placeholder="用空白分開，例如：銀髮 眼鏡" value="' + esc(c.terms.join(' ')) + '">';
      h += '<div class="hb-fgrp' + (openGrp[g[0]] ? ' open' : '') + '" data-g="' + g[0] + '"><button data-a="fgrp" data-v="' + g[0] + '" aria-expanded="' + !!openGrp[g[0]] + '">' + esc(g[1]) + (n ? '<small>' + n + '</small>' : '') + ic('down') + '</button><div>' + body + '</div></div>';
    });
    return h;
  }
  function paintDuals(scope) {
    Array.prototype.forEach.call((scope || root).querySelectorAll('.hb-dual'), function (d) {
      var ins = d.querySelectorAll('input'), lo = +ins[0].value, hi = +ins[1].value, f = d.querySelector('.fill'), mx = +ins[0].max || 100;
      f.style.left = (Math.min(lo, hi) / mx * 100) + '%'; f.style.width = (Math.abs(hi - lo) / mx * 100) + '%';
    });
  }
  function paintSide() {
    if (!desk()) { sideEl.innerHTML = ''; return; }
    var c = S.cond, top = sideEl.querySelector('.hb-fscroll'); var st = top ? top.scrollTop : 0;
    sideEl.innerHTML = '<div class="hb-fhead"><h3>篩選</h3><span class="sp"></span>' + (condCount(c) ? '<button class="hb-clear" data-a="cond-clear">清除</button>' : '') + '<button class="hb-clear" data-a="save-search">儲存</button></div><div class="hb-fscroll">' + filterBody(c) + '</div>';
    var ns = sideEl.querySelector('.hb-fscroll'); if (ns) ns.scrollTop = st;
    paintDuals(sideEl);
  }
  function openFilters() {
    S.draft = E.clone(S.cond);
    var tablet = window.innerWidth >= 600;
    layer('<div class="hb-dim" data-a="layer-x"></div><div class="' + (tablet ? 'hb-drawer' : 'hb-bs') + ' hb-filter" role="dialog" aria-modal="true" aria-label="篩選">' + filterSheetInner() + '</div>');
  }
  function filterSheetInner() {
    var n = condCount(S.draft);
    return '<div class="hb-fhead"><h3>篩選</h3><span class="sp"></span><button class="hb-clear" data-a="draft-clear">清除</button><button class="hb-back" data-a="layer-x" aria-label="關閉">' + ic('close') + '</button></div>' +
      '<div class="hb-fscroll">' + filterBody(S.draft) + '</div>' +
      '<div class="hb-ffoot"><button class="hb-btn" data-a="draft-save">' + ic('star') + '存成理想角色</button><button class="hb-btn pri" data-a="draft-apply">看結果' + (function () { var save = S.cond; S.cond = S.draft; var r = run().length; S.cond = save; return '（' + r + ' 位）'; })() + '</button></div>';
  }
  function repaintFilterSheet() {
    var box = layerEl.querySelector('.hb-filter'); if (!box) return;
    var sc = box.querySelector('.hb-fscroll'), st = sc ? sc.scrollTop : 0;
    box.innerHTML = filterSheetInner(); var ns = box.querySelector('.hb-fscroll'); if (ns) ns.scrollTop = st;
    paintDuals(box);
  }
  // 篩選面板上的點擊：改 target（電腦是 S.cond，抽屜是 S.draft）
  function filterAct(a, b, target) {
    var c = target;
    if (a === 'fchip') {
      var f = b.getAttribute('data-f'), v = b.getAttribute('data-v'), st = stOf(c, f, v);
      ['must', 'should', 'not'].forEach(function (k) { c[k][f] = c[k][f].filter(function (x) { return x !== v; }); });
      var nx = st === '' ? 'should' : st === 'should' ? 'must' : st === 'must' ? 'not' : '';
      if (nx) c[nx][f].push(v);
      return true;
    }
    if (a === 'ftrait') { var k = b.getAttribute('data-k'), val = b.getAttribute('data-v'), cur = c.traits[k] || ''; if (!val) delete c.traits[k]; else c.traits[k] = cur === val ? '!' + val : cur === '!' + val ? (delete c.traits[k], undefined) : val; if (c.traits[k] === undefined) delete c.traits[k]; return true; }
    if (a === 'fmode') { c.mode = b.getAttribute('data-v'); return true; }
    return false;
  }
  function filterInput(t, target) {
    var a = t.getAttribute('data-a'), c = target;
    if (a === 'age-lo' || a === 'age-hi') {
      var d = t.closest('.hb-dual'), ins = d.querySelectorAll('input'), lo = Math.min(+ins[0].value, +ins[1].value), hi = Math.max(+ins[0].value, +ins[1].value);
      c.age = lo <= 0 && hi >= 100 ? null : [lo, hi >= 100 ? 999 : hi];
      var o = d.parentElement.querySelector('output'); if (o) o.textContent = c.age ? lo + '–' + (hi >= 100 ? '∞' : hi) : '不限';
      paintDuals(d.parentElement); return 'soft';
    }
    if (a === 'dim-lo' || a === 'dim-hi') {
      var dd = t.closest('.hb-dual'), k = t.getAttribute('data-k'), xs = dd.querySelectorAll('input'), l = Math.min(+xs[0].value, +xs[1].value), h = Math.max(+xs[0].value, +xs[1].value);
      if (l <= 0 && h >= 100) delete c.dims[k]; else c.dims[k] = [l, h];
      var oo = dd.parentElement.querySelector('output'); if (oo) oo.textContent = c.dims[k] ? l + '–' + h : '不限';
      paintDuals(dd.parentElement); return 'soft';
    }
    if (a === 'ffuzzy') { c.fuzzy = t.checked; return 'hard'; }
    if (a === 'fdimhard') { c.dimsHard = t.checked; return 'hard'; }
    if (a === 'fterms') { c.terms = D.uniq(String(t.value || '').split(/[\s,，、]+/)); return 'soft'; }
    return '';
  }

  // ---------- 彈窗與抽屜 ----------
  let layerRun=0,closeTimer,releaseGrip;
  function layer(html, cls) {
    ++layerRun;
    clearTimeout(closeTimer);
    releaseGrip?.();
    layerEl.hidden = false; layerEl.classList.remove('out'); layerEl.className = 'hb-layer' + (cls ? ' ' + cls : '');
    layerEl.innerHTML = html; paintDuals(layerEl); paintUp();
    const panel=layerEl.querySelector('.hb-bs');
    releaseGrip=window.WarmthMotion?.dragSheet(panel?.querySelector('.hb-fhead'),panel,
      layerEl.querySelector('.hb-dim'),layerClose);
    var f = layerEl.querySelector('[autofocus], .hb-fhead button, .hb-modal button, .hb-menu button'); if (f) setTimeout(function () { if (!f.isConnected || layerEl.classList.contains('out')) return; try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 60);
  }
  function layerClose(flight) {
    if (layerEl.hidden) return false;
    if (layerEl.classList.contains('out')) return true;
    releaseGrip?.();releaseGrip=null;
    layerEl.classList.add('out');
    const run=layerRun;
    function finish(){
      if (run!==layerRun) return;
      layerEl.hidden=true;layerEl.innerHTML='';layerEl.classList.remove('out');
    }
    if (flight?.then) flight.then(finish);
    else closeTimer=setTimeout(finish, REDUCE || window.WarmthMotion?.still() ? 10 : (window.WarmthMotion?.ms(260) ?? 260));
    S.draft = null;
    return true;
  }
  function modal(title, body, foot) { layer('<div class="hb-dim" data-a="layer-x"></div><div class="hb-modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="hb-mb"><h3>' + esc(title) + '</h3>' + body + '</div>' + (foot ? '<div class="hb-ffoot">' + foot + '</div>' : '') + '</div>'); }
  function menu(anchor, items) {
    var rr = root.getBoundingClientRect(), ar = anchor.getBoundingClientRect();
    var left = Math.min(ar.right - rr.left - 190, rr.width - 200), top = ar.bottom - rr.top + 4;
    if (top + 46 * items.length > rr.height - 20) top = Math.max(10, ar.top - rr.top - 46 * items.length - 8);
    layer('<div class="hb-dim" data-a="layer-x" style="background:transparent"></div><div class="hb-menu" role="menu" style="left:' + Math.max(8, left) + 'px;top:' + top + 'px">' + items.map(function (it) { return '<button role="menuitem" class="' + (it.danger ? 'danger' : '') + '" data-a="' + it.a + '" data-id="' + esc(it.id || '') + '">' + ic(it.ic) + esc(it.t) + '</button>'; }).join('') + '</div>');
  }
  H.layer = layer; H.layerClose = layerClose; H.modal = modal; H.menu = menu;

  // ---------- 舊角色庫的抽屜（library-community.js、認識之前改開場白共用） ----------
  var drawer = window.WOS.ui.sheet(sheetWrap, {prefix:'lb', dismiss:'sheet-x', exitMs:300});
  var sheet = drawer.open, sheetClose = drawer.close;
  /** 返回：先收抽屜、彈窗、整頁；都沒有就回 false（聊天的「角色」分頁按返回時先問這裡） */
  H.back = function () { return !!(sheetClose() || layerClose() || (H.pageClose && H.pageClose()) || leaveWork()); };
  function blk(en, zh, body) { return '<section class="lb-blk"><h3>' + esc(zh) + '</h3>' + body + '</section>'; }
  var PRE = null;
  function avatarOptions(o) {
    if (!o.still || !o.avatar) return '';
    return '<fieldset class="lb-avatar-pick"><legend>聊天頭像</legend>' +
      [['still', o.still, o.stillNote ? o.stillNote + '劇照' : '動畫劇照'], ['original', o.avatar, '原本頭像']].map(function (opt) {
        return '<label><input type="radio" name="lb-avatar" value="' + opt[0] + '"' + (opt[0] === 'still' ? ' checked' : '') +
          '><span><img src="' + esc(opt[1]) + '" alt="">' + esc(opt[2]) + '</span></label>';
      }).join('') + '</fieldset>';
  }
  // 認識之前：可以照原樣，也可以改開場白、TA 怎麼叫你（官方、社群角色共用）
  function preAdd(o, done) {
    PRE = { o: o, done: done, orig: String(o.opening || '').trim() };
    var h = '<div class="lb-pre" style="--c:' + esc(o.color || '#A9D8F5') + '">' +
      '<button class="lb-ic x" data-a="pre-back" aria-label="回到檔案">' + ic('back') + '</button>' +
      '<small>BEFORE YOU MEET</small><h2>認識 ' + esc(o.name) + ' 之前</h2>' +
      avatarOptions(o) +
      '<p class="lb-pre-p">' + (PRE.orig ? 'TA 有自己的開場白。想換個方式開始，可以先改一改；不改就照 TA 原本的來。' : 'TA 沒有寫開場白。想讓 TA 先開口，可以在這裡寫。') + '</p>' +
      '<label class="lb-fld" for="lbpo"><span>TA 傳給你的第一句話</span><i id="lbpn"></i></label>' +
      '<textarea id="lbpo" class="lb-ta" rows="5" maxlength="300" placeholder="例如：在嗎。剛下班，想到你。">' + esc(PRE.orig) + '</textarea>' +
      '<p class="lb-pre-hint">換行就是分開傳的訊息。清空的話，TA 不會先傳訊息，由你先開口。</p>' +
      (PRE.orig ? '<button class="lb-pre-reset" data-a="pre-reset" hidden>換回 TA 原本的開場白</button>' : '') +
      '<label class="lb-fld" for="lbpc"><span>TA 怎麼叫你</span><i>選填</i></label>' +
      '<input id="lbpc" class="lb-in" maxlength="20" placeholder="不填就照你的暱稱" autocomplete="off">' +
      '<p class="lb-pre-hint">名字、人設、頭像這些，認識之後到「角色設定」隨時可以改。</p></div>';
    var foot = '<div class="lb-foot" style="--c:' + esc(o.color || '#A9D8F5') + '"><button class="lb-btn" data-a="pre-back">返回</button><button class="lb-btn pri" data-a="pre-go">' + ic('chat') + '<span>認識 ' + esc(o.name) + '</span></button></div>';
    sheet(h, foot, '認識 ' + o.name + ' 之前');
    preSync();
  }
  function preSync() {
    var ta = $('lbpo'), n = $('lbpn'), rs = sheetWrap.querySelector('[data-a="pre-reset"]');
    if (!ta || !PRE) return;
    if (n) n.textContent = chars(ta.value).length + ' / 300';
    if (rs) rs.hidden = ta.value.trim() === PRE.orig;
  }
  function preEdit() {
    var ta = $('lbpo'), cu = $('lbpc');
    var op = ta ? ta.value.replace(/\r/g, '').trim().slice(0, 300) : PRE.orig;
    return { opening: op, changed: op !== PRE.orig, callUser: cu ? cu.value.trim().slice(0, 20) : '',
      still: !!(PRE.o.still && sheetWrap.querySelector('input[name="lb-avatar"][value="still"]:checked')) };
  }
  H.preAdd = preAdd; H.sheet = sheet; H.sheetClose = sheetClose;

  // ---------- 去聊天 ----------
  function goChat(convId) {
    window.WOS.conversationIntent.send(convId);
    sheetClose(); layerClose();
    if (W && W.go) W.go('Main.dc.html'); else location.href = 'Main.dc.html';
  }
  function openCharSet(id) {
    try { sessionStorage.setItem('warmth.charset.open', JSON.stringify({ id: id, t: Date.now() })); } catch (e) { /* 略過 */ }
    if (W && W.go) W.go('Create.html');
  }
  H.goChat = goChat; H.openCharSet = openCharSet;
  // 開始聊天：認識過的直接去；官方先到「認識之前」；社群到角色頁（要先讀完整的公開版）；自己的角色找回聊天室
  function enter(id, btn) {
    var c = S.byId[id]; if (!c) return;
    if (!S.live) { toast('要在 WARMTH OS 裡打開才能聊天'); return; }
    if (c.src === 'mine') {
      if (btn) btn.disabled = true;
      W.api('/api/characters/' + encodeURIComponent(c.rid) + '/home?view=conversation').then(function (x) { if (btn) btn.disabled = false; if (x && x.conversationId) goChat(x.conversationId); else toast('找不到和 TA 的聊天室'); }, function () { if (btn) btn.disabled = false; toast('找不到和 TA 的聊天室'); });
      return;
    }
    if (c.src === 'community') { if (H.cmEnter) H.cmEnter(c, btn); return; }
    if (c.added) {
      if (btn) btn.disabled = true;
      W.api('/api/officials/' + encodeURIComponent(c.rid) + '/add', { body: {} }).then(function (r) { goChat(r.conversationId); }, function () { if (btn) btn.disabled = false; W.go('Main.dc.html'); });
      return;
    }
    var sc = (S.raw[id] || {}).showcase;
    var still = c.src === 'fan' && sc && sc.still;
    preAdd({ name: c.name, opening: c.opening, avatar: c.avatar, still: still && '..' + still, stillNote: sc && sc.stillNote,
      color: '#A9D8F5', back: function () { sheetClose(); } }, function (ed, b2) {
      var lab = b2.lastChild, body = {};
      if (ed.still) body.useStill = true;
      if (ed.changed) body.opening = ed.opening;
      if (ed.callUser) body.callUser = ed.callUser;
      b2.disabled = true; lab.textContent = '正在打招呼…';
      W.api('/api/officials/' + encodeURIComponent(c.rid) + '/add', { body: body }).then(function (r) {
        c.added = true; if (ed.changed) c.opening = ed.opening;
        toast('認識了 ' + c.name + (ed.opening ? '，TA 已經傳訊息給你了' : '，去跟 TA 說第一句話吧'));
        setTimeout(function () { goChat(r.conversationId); }, 700);
      }, function (er) { b2.disabled = false; lab.textContent = '再試一次'; toast(er && er.message ? er.message : '沒有加成功'); });
    });
  }
  H.enter = enter;

  // ---------- 畫面 ----------
  function setTab(t) {
    S.tab = t; S.view = '';
    render();
    mainEl.scrollTop = 0;
  }
  H.setTab = setTab;
  H.openView = function (v, opt) {
    if (H.pageClose) H.pageClose(true);
    if (v === 'compare' && !S.cmp.length) { toast('先在角色卡的「⋯」選「加入比較」，最多四位'); }
    S.view = v; S.viewOpt = opt || null; render(); mainEl.scrollTop = 0;
  };
  function render() {
    if (retired) return;
    paintTop(); paintTabs(); paintCats(); paintBnav();
    var h;
    if (S.view && H.views && H.views[S.view]) h = H.views[S.view]();
    else if (S.tab === 'home') h = homeHtml();
    else if (S.tab === 'search') h = resultsHtml();
    else if (H.views && H.views[S.tab]) h = H.views[S.tab]();
    else h = homeHtml();
    if (!S.view && S.st.off === 'error' && (S.tab === 'home' || S.tab === 'search')) {
      var again = '<button class="hb-btn" data-a="retry">' + ic('refresh') + '重新載入角色庫</button>';
      h = S.list.length ? '<p role="status" class="hb-note" data-catalog-error>內建角色庫暫時無法更新。' + again + '</p>' + h :
        '<section role="status" data-catalog-error>' + empty('角色庫暫時無法載入', '請確認網路連線後再試。', again) + '</section>';
    }
    if (!S.view && S.st.mine === 'error' && S.st.off !== 'error' && (S.tab === 'home' || S.tab === 'search')) {
      var messages = {
        'zh-Hant': ['暫時讀不到自建角色。','目前顯示上次載入的資料。','重試'],
        'zh-Hans': ['暂时读不到自建角色。','正在显示上次加载的资料。','重试'],
        en: ['Could not load your characters. ', 'Showing the last available list. ', 'Retry'],
        ja: ['自作キャラクターを読み込めません。','前回の一覧を表示しています。','再試行'],
        ko: ['내 캐릭터를 불러올 수 없습니다. ', '이전 목록을 표시합니다. ', '다시 시도']
      };
      var msg = messages[window.WarmthI18n?.lang?.()] || messages['zh-Hant'];
      h = '<p role="alert" class="hb-note">' + msg[0] + (S._mine?.length ? msg[1] : '') +
        '<button class="hb-btn" data-a="retry-mine">' + ic('refresh') + msg[2] + '</button></p>' + h;
    }
    mainEl.innerHTML = h;
    paintSide(); paintRail(); paintCbar(); paintDuals(mainEl); paintUp();
    if (H.afterRender) H.afterRender();
    watchMore();
  }
  H.render = render;
  function paintRail() {
    if (!desk()) { railEl.innerHTML = ''; return; }
    if (!S.list.length) { railEl.innerHTML = loading() ? loader('') : ''; return; }
    var R = E.recs(S.list, prefs.personal ? ctx() : { favs: [], views: [], log: [], now: Date.now() });
    var hot = R.popular.length ? R.popular : R.editor;
    var sec = function (t, sub, cs, f) { return cs.length ? '<section class="hb-sec"><div class="hb-sech"><h2>' + t + '</h2><small>' + sub + '</small></div>' + cs.slice(0, 5).map(function (c) { return railRow(c, f ? f(c) : ''); }).join('') + '</section>' : ''; };
    railEl.innerHTML = sec('熱門', R.popular.length ? '社群・認識人數' : '編輯精選', hot, function (c) { return c.src === 'community' ? fmtN(c.adds) + ' 人認識' : c.tagline; }) +
      sec('猜你喜歡', prefs.personal ? '依你的收藏與瀏覽' : '個人化推薦已關閉', prefs.personal ? (R.forYou.length ? R.forYou : R.gems) : R.gems) +
      sec('最近上架', '社群', R.recent) + (R.recent.length ? '' : sec('人設最完整', '', R.quality));
  }
  // 比較列：選了角色就浮在下面
  function paintCbar() {
    var el = $('hbcbar');
    if (!S.cmp.length || S.view === 'compare') { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="hb-cbar" role="region" aria-label="比較"><span class="avs">' + S.cmp.map(function (id) { var c = S.byId[id]; return '<span>' + (c ? img(c) : '?') + '</span>'; }).join('') + '</span><small>已選 ' + S.cmp.length + '/4</small><button class="hb-btn pri" data-a="view" data-v="compare">比較</button><button class="hb-back" data-a="cmp-clear" aria-label="清除比較">' + ic('close') + '</button></div>';
    paintUp();
  }
  H.paintCbar = paintCbar;
  function cmpToggle(id) {
    var i = S.cmp.indexOf(id);
    if (i >= 0) S.cmp.splice(i, 1);
    else { if (S.cmp.length >= 4) { toast('最多比較四位，先拿掉一位'); return false; } S.cmp.push(id); }
    lsSet(K.cmp, S.cmp);
    return i < 0;
  }
  H.cmpToggle = cmpToggle;
  // 結果往下捲到底：自動多載一些
  var io = null;
  function watchMore() {
    if (roleWindow && !roleWindow.grid.isConnected) {
      roleWindow.destroy();
      roleWindow=null;
    }
    if (nextRows) { roleWindow=windowRoles($('hbgrid'),nextRows); nextRows=null; }
    if (io) { io.disconnect(); io = null; }
    var m = $('hbmore'); if (!m || !('IntersectionObserver' in window)) return;
    io = new IntersectionObserver(function (es,owner) {
      if (owner===io && m.isConnected && es[0]?.isIntersecting) {
        io.disconnect(); io = null; moreRes();
      }
    }, { root: mainEl, rootMargin: '300px' });
    io.observe(m);
  }
  function moreRes() {
    var res = run(), from = S.shown; S.shown += 40;
    var g = $('hbgrid'), m = $('hbmore');
    if (!g) { render(); return; }
    const batch=res.slice(from,S.shown);
    if (!roleWindow && canWindow(from+batch.length)) roleWindow=windowRoles(g,res.slice(0,from));
    if (roleWindow) roleWindow.append(batch);
    else g.insertAdjacentHTML('beforeend',batch.map((r,i)=>card(r,i)).join(''));
    if (m) { if (res.length > S.shown) { m.textContent = '再看 ' + Math.min(40, res.length - S.shown) + ' 位'; watchMore(); } else m.parentElement.remove(); }
    paintUp();
  }

  // ---------- 點擊 ----------
  (window.WOS?.contextMenus?.() || import('./context-menu.js')).then(({registerMenu})=>{
    registerMenu('.hb-card .hb-cover[data-id]',node=>{
      const id=node.dataset.id,c=S.byId[id];
      if(!c||!root.contains(node))return [];
      const own=c.src==='mine';
      const editable=own||(c.added&&c.src!=='community');
      const star=node.closest('.hb-card').querySelector('.hb-star');
      return [
        {label:'查看資料',icon:'ⓘ',run:()=>node.click()},
        {label:own||c.added?'開始聊天':'認識並開始聊天',icon:'↗',
          disabled:S.live?'':'請在 WARMTH OS 開啟',run:()=>enter(id,null)},
        {label:isFav(id)?'取消收藏':'收藏角色',icon:'☆',disabled:star?'':'無法收藏',
          run:()=>star.click()},
        window.WarmthFavorites.archiveAction({kind:'character',resourceId:id,charName:'角色卡',text:c.name || '未命名角色'},
          msg=>toast(msg),()=>root.contains(node) && S.byId[id]===c),
        {label:'收藏到資料夾',run:()=>H.favEdit(id),disabled:H.favEdit?'':'載入中'},
        {label:'管理角色',icon:'✎',disabled:!S.live?'請在 WARMTH OS 開啟':
          editable?'':c.src==='community'?'社群角色請至創作者頁':'請先認識角色',
          run:()=>openCharSet(own?c.rid:c.chId||c.rid)}
      ];
    });
    root.dataset.avatarMenu='ready';
  }).catch(()=>{ /* 舊離線快取保留卡片更多動作 */ });
  function cardMenu(b) {
    var id = b.getAttribute('data-id'), c = S.byId[id]; if (!c) return;
    var items = [
      { a: 'enter', id: id, ic: 'chat', t: c.added ? '開始聊天' : '認識 TA，開始聊天' }, { a: 'open', id: id, ic: 'eye', t: '查看完整資料' },
      { a: 'fav-to', id: id, ic: 'folder', t: '收藏到…' }, { a: 'cmp', id: id, ic: 'cmp', t: S.cmp.indexOf(id) >= 0 ? '從比較拿掉' : '加入比較' },
      { a: 'share', id: id, ic: 'share', t: '分享' }, { a: 'creator', id: id, ic: 'user', t: '查看創作者' }
    ];
    if (c.src === 'community') items.push({ a: 'report', id: id, ic: 'flag', t: '舉報', danger: true });
    menu(b, items);
  }
  function share(id) {
    var c = S.byId[id]; if (!c) return;
    var text = '在餘溫的角色搜尋找到「' + c.name + '」' + (c.tagline ? '：' + c.tagline : '') + (c.allTags.length ? '（' + c.allTags.slice(0, 3).join('、') + '）' : '');
    var done = function () { toast('複製了，可以貼給朋友'); };
    try {
      if (navigator.share) { navigator.share({ title: c.name, text: text }).catch(function () { /* 取消 */ }); return; }
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done, function () { modal('分享 ' + c.name, '<p>複製下面這段：</p><textarea class="hb-input" readonly>' + esc(text) + '</textarea>', '<button class="hb-btn pri" data-a="layer-x">好</button>'); }); return; }
    } catch (e) { /* 略過 */ }
    modal('分享 ' + c.name, '<p>複製下面這段：</p><textarea class="hb-input" readonly>' + esc(text) + '</textarea>', '<button class="hb-btn pri" data-a="layer-x">好</button>');
  }
  H.share = share;
  function saveSearch(cond) {
    if (E.empty(cond)) { toast('先設幾個條件再存'); return; }
    var name = S.q || E.describe(cond).slice(0, 3).map(function (d) { return d.t; }).join('・');
    modal('存成「我的理想角色」', '<p>之後在個人中心一鍵重搜，新角色符合時也會在通知裡告訴你。</p><label class="hb-field"><span>名字</span><input class="hb-input" id="hbssn" maxlength="24" value="' + esc(clip(name, 24)) + '" autofocus></label><div class="hb-conds">' + condChips(cond) + '</div>',
      '<button class="hb-btn" data-a="layer-x">取消</button><button class="hb-btn pri" data-a="save-search-go">儲存</button>');
    H._saveCond = E.clone(cond);
  }
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]');
    // 點到搜尋欄以外：收起建議
    if (!e.target.closest('#hbsearch')) hideSug();
    if (!b || !root.contains(b) || b.disabled) return;
    var a = b.getAttribute('data-a'), id = b.getAttribute('data-id'), v = b.getAttribute('data-v');
    // 篩選
    if (/^(fchip|ftrait|fmode)$/.test(a)) {
      var inLayer = !!b.closest('#hblayer');
      if (inLayer && S.draft) { filterAct(a, b, S.draft); repaintFilterSheet(); }
      else { filterAct(a, b, S.cond); S.q = ''; S.ai = null; S.shown = 40; if (S.tab !== 'search' || S.view) { S.tab = 'search'; S.view = ''; } render(); }
      return;
    }
    if (a === 'fgrp') { openGrp[v] = !openGrp[v]; lsSet('warmth.hub.fgrp', openGrp); var g = b.parentElement; g.classList.toggle('open', !!openGrp[v]); b.setAttribute('aria-expanded', String(!!openGrp[v])); paintDuals(g); return; }
    if (a.indexOf('lc-') === 0) { var CMx = H.CM(); if (CMx) CMx.click(a, b, e); return; }
    switch (a) {
      case 'tab': if (H.pageClose) H.pageClose(true); S.tab = v; S.view = ''; if (v === 'search' && !S.q && E.empty(S.cond)) S.ai = null; render(); mainEl.scrollTop = 0; break;
      case 'view': if (v === 'studio' && H.openStudio) H.openStudio(); else H.openView(v); break;
      case 'cat':
        if (H.pageClose) H.pageClose(true);
        if (workGroups(v)) { S.cond = E.blank(); S.q = ''; S.ai = null; }
        selectedWork = edition = ''; S.cat = v; S.shown = 40; setTab('search'); break;
      case 'work':
        if (!workGroups(S.cat) || !workGroups(S.cat).has(v)) break;
        workScroll = mainEl.scrollTop; selectedWork = v; edition = ''; S.shown = 40; setTab('search');
        mainEl.querySelector('[data-a="works"]').focus({ preventScroll: true }); break;
      case 'edition':
        if (v && !editionsForWork().includes(v)) break;
        edition = v; S.shown = 40; render();
        mainEl.querySelector('.hb-editions [aria-pressed="true"]')?.focus({ preventScroll: true }); break;
      case 'works': leaveWork(); break;
      case 'exit': if (!H.back()) { if (W && W.back) W.back(); } break;
      case 'go-chat': if (W && W.go) W.go('Main.dc.html'); break;
      case 'create': if (W && W.go) W.go('Create.html'); break;
      case 'q-clear': { var q = $('lbq'); if (q) { q.value = ''; q.focus(); } S.q = ''; syncSearchBox(); showSug(); break; }
      case 'sug': { hideSug(); var sid = b.getAttribute('data-id'); if (sid && S.byId[sid]) { var q2 = $('lbq'); if (q2) q2.blur(); addHist(v); H.openDetail(sid); } else { var q3 = $('lbq'); if (q3) { q3.value = v; q3.blur(); } search(v); } break; }
      case 'sug-ai': hideSug(); H.aiAsk && H.aiAsk(v, true); break;
      case 'hist-clear': lsSet(K.hist, []); showSug(); break;
      case 'ai': hideSug(); { var qq = $('lbq'), t = qq ? qq.value.trim() : ''; if (t && H.aiAsk) H.aiAsk(t, true); else H.openView('ai'); } break;
      case 'qtag': search(v); break;
      case 'retry': reloadAll(); break;
      case 'retry-mine':
        if (S.st.mine !== 'error' || !currentShelf()) break;
        b.disabled = true;
        b.setAttribute('aria-busy', 'true');
        loadMine().then(function () { if (currentShelf()) { rebuild(); render(); } });
        break;
      case 'cond-x': { var d = E.describe(S.cond)[+b.getAttribute('data-i')]; if (d) { S.cond = E.remove(S.cond, d); S.ai = null; S.shown = 40; if (!S.view) S.tab = 'search'; render(); } break; }
      case 'cond-clear': S.cond = E.blank(); S.q = ''; S.ai = null; S.shown = 40; syncSearchBox(); render(); break;
      case 'save-search': saveSearch(S.cond); break;
      case 'save-search-go': { var nm = ($('hbssn') || {}).value || '我的理想角色'; var L = ls(K.saved, []); L.unshift({ id: uid(), name: clip(nm, 24), cond: H._saveCond, at: Date.now(), n: 0 }); lsSet(K.saved, L.slice(0, 30)); layerClose(); toast('存好了，在個人中心可以一鍵重搜'); break; }
      case 'filters': openFilters(); break;
      case 'draft-clear': S.draft = E.blank(); repaintFilterSheet(); break;
      case 'draft-apply': S.cond = S.draft; S.q = ''; S.ai = null; S.shown = 40; layerClose(); logSearch(S.cond, '', run().length); hiddenCheck(S.cond); S.tab = 'search'; S.view = ''; syncSearchBox(); render(); break;
      case 'draft-save': saveSearch(S.draft); break;
      case 'mode': S.mode = v; prefs.mode = v; savePrefs(); render(); break;
      case 'more-res': moreRes(); break;
      case 'open': layerClose(); H.openDetail(id); break;
      case 'enter': layerClose(); enter(id, b.tagName === 'BUTTON' && b.closest('.hb-card') ? b : null); break;
      case 'fav': { var on = favToggle(id); b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', (on ? '取消收藏 ' : '收藏 ') + ((S.byId[id] || {}).name || '')); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); toast(on ? '收藏了 ' + ((S.byId[id] || {}).name || '') : '取消收藏', on ? { n: '放到資料夾', go: function () { H.favEdit && H.favEdit(id); } } : null); if (S.tab === 'fav' && !S.view) render(); break; }
      case 'fav-to': layerClose(); setTimeout(function () { H.favEdit && H.favEdit(id); }, 280); break;
      case 'card-menu': cardMenu(b); break;
      case 'cmp': { layerClose(); var added = cmpToggle(id); if (added !== false) toast(added ? '加入比較（' + S.cmp.length + '/4）' : '從比較拿掉'); var cd = root.querySelector('.hb-card[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]'); if (cd) cd.classList.toggle('sel', S.cmp.indexOf(id) >= 0); paintCbar(); if (S.view === 'compare') render(); if (H.paintPage) H.paintPage(); break; }
      case 'cmp-clear': S.cmp = []; lsSet(K.cmp, S.cmp); paintCbar(); Array.prototype.forEach.call(root.querySelectorAll('.hb-card.sel'), function (x) { x.classList.remove('sel'); }); if (S.view === 'compare') render(); break;
      case 'share': layerClose(); share(id); break;
      case 'creator': layerClose(); { var cc = S.byId[id]; if (cc) { S.viewOpt = { id: cc.creator.id }; H.openView('creator', { id: cc.creator.id }); } } break;
      case 'report': layerClose(); H.report && H.report(id); break;
      case 'layer-x': layerClose(); break;
      case 'toast-act': { var ac = H._toastAct; toastEl.classList.remove('on', 'act'); if (ac && ac.go) ac.go(); break; }
      // 舊抽屜（認識之前）
      case 'sheet-x': sheetClose(); break;
      case 'close': sheetClose(); break;
      case 'pre-back': { var bk = PRE && PRE.o.back; PRE = null; if (bk) bk(); else sheetClose(); break; }
      case 'pre-reset': { var ta0 = $('lbpo'); if (ta0 && PRE) { ta0.value = PRE.orig; preSync(); ta0.focus(); } break; }
      case 'pre-go': if (PRE) PRE.done(preEdit(), b); break;
      default: if (H.click) H.click(a, b, e);
    }
  });
  // 卡片按下去：一圈淡藍光
  root.addEventListener('pointerdown', function (e) { var c = e.target.closest && e.target.closest('.hb-card'); if (c) { c.classList.add('press'); setTimeout(function () { c.classList.remove('press'); }, 380); } });
  root.addEventListener('change', function (e) {
    var t = e.target, a = t.getAttribute && t.getAttribute('data-a');
    if (a === 'sort') { S.sort = t.value; prefs.sort = t.value; savePrefs(); S.shown = 40; render(); return; }
    if (a === 'ffuzzy' || a === 'fdimhard' || a === 'fterms') {
      var inL = !!t.closest('#hblayer'), r = filterInput(t, inL && S.draft ? S.draft : S.cond);
      if (inL) repaintFilterSheet(); else if (r) { S.tab = 'search'; S.view = ''; render(); }
      return;
    }
    if (H.change) H.change(t, e);
  });
  var inT = 0;
  root.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'lbq') { S.q = t.value; syncSearchBox(); showSug(); var bx = t.closest('.hb-sbox'); if (bx) bx.classList.remove('err'); return; }
    if (t.id === 'lbpo') { preSync(); return; }
    var a = t.getAttribute && t.getAttribute('data-a');
    if (/^(age-lo|age-hi|dim-lo|dim-hi|fterms)$/.test(a || '')) {
      var inL = !!t.closest('#hblayer'), target = inL && S.draft ? S.draft : S.cond;
      filterInput(t, target);
      clearTimeout(inT);
      inT = setTimeout(function () {
        if (inL) { var btn = layerEl.querySelector('[data-a="draft-apply"]'); if (btn) { var save = S.cond; S.cond = S.draft; var n = run().length; S.cond = save; btn.textContent = '看結果（' + n + ' 位）'; } }
        else { S.tab = 'search'; S.view = ''; S.q = ''; var side = sideEl.querySelector('.hb-fscroll'); var st = side ? side.scrollTop : 0; mainEl.innerHTML = resultsHtml(); paintUp(); watchMore(); paintCats(); if (side) side.scrollTop = st; }
      }, 220);
      return;
    }
    if (H.input) H.input(t, e);
  });
  root.addEventListener('focusin', function (e) { if (e.target.id === 'lbq') showSug(); });
  root.addEventListener('keydown', function (e) {
    var t = e.target;
    if (t.id === 'lbq') {
      var box = $('hbsug'), opts = box && !box.hidden ? box.querySelectorAll('[role="option"]') : [];
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!opts.length) return; e.preventDefault(); sugIdx = (sugIdx + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length; Array.prototype.forEach.call(opts, function (o, i) { o.classList.toggle('on', i === sugIdx); }); return; }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (sugIdx >= 0 && opts[sugIdx]) { opts[sugIdx].click(); return; }
        hideSug(); var v = t.value.trim();
        if (!v) { var bx = t.closest('.hb-sbox'); if (bx && !E.empty(S.cond)) { search('', { cond: S.cond, noHist: true }); return; } setTab('search'); return; }
        t.blur(); search(v); return;
      }
      if (e.key === 'Escape') { hideSug(); t.blur(); return; }
    }
    if (e.key === 'Escape' && H.back()) return;
    if (H.keydown) H.keydown(e);
  });
  window.addEventListener('resize', function () { var d = desk(); if (d !== H._desk) { H._desk = d; render(); } });
  H._desk = desk();

  // ---------- 給 library-community.js（社群上傳、我的上傳、社群角色的認識／喜歡／檢舉）的掛勾 ----------
  var LBS = { cat: '', q: '' };
  window.WarmthLibrary = Object.assign(window.WarmthLibrary || {}, {
    S: LBS, render: function () { if (H.studioRender) H.studioRender(); }, toast: toast, esc: esc, ic: ic, blk: blk, sheet: sheet, close: sheetClose, goChat: goChat, sheetWrap: sheetWrap,
    openCharSet: openCharSet, preAdd: preAdd
  });
  // 創作者中心打開時才有 #lbview（社群上傳的畫面畫在那裡）
  Object.defineProperty(window.WarmthLibrary, 'view', { configurable: true, get: function () { return document.getElementById('lbview'); } });
  H.LBS = LBS;
  H.CM = function () { var L = window.WarmthLibrary; return L && L.community ? L.community : null; };

  // ---------- 開始 ----------
  function onLoaded() {
    if (retired) return;
    if (H._want) { var w = H._want; H._want = null; w(); }
    if (H.onLoaded) H.onLoaded();
  }
  function route() {
    var hs = location.hash ? decodeURIComponent(location.hash.slice(1)) : '';
    if (!hs) return;
    if (/^(upload|mine)$/.test(hs)) { H._want = function () { if (H.openStudio) H.openStudio(hs); }; return; }
    if (hs === 'community') { S.cond.must.src = ['community']; S.tab = 'search'; return; }
    if (hs === 'official' || hs === 'fan') { S.cond.must.src = [hs]; S.tab = 'search'; return; }
    if (hs === 'my') { S.cat = 'mine'; S.tab = 'search'; return; }
    if (hs === 'fav') { S.tab = 'fav'; return; }
    var m = /^q=(.*)$/.exec(hs); if (m) { S.q = m[1]; S.cond = E.parse(m[1], { adult: false }); S.tab = 'search'; H._want = function () { search(m[1], { noLog: true }); }; return; }
    var c = /^c=(.*)$/.exec(hs); var cid = c ? c[1] : 'off:' + hs;
    H._want = function () { if (S.byId[cid] && H.openDetail) H.openDetail(cid); };
  }
  W?.onOwnerChange?.(retireShelf);
  document.addEventListener('yw:owner-leaving', retireShelf, {once:true});
  if (!currentShelf()) return;
  stopShelf = W?.onVisibility?.(shelfVisible);
  window.addEventListener('wos:discard', function () {
    retired = true;
    stopShelf?.();
    shelfVisible(false);
  }, {once:true});
  route();
  render();
  if (!S.live) { S.st.off = 'offline'; S.st.mine = 'offline'; loadCommunity().then(function () { rebuild(); render(); onLoaded(); }); return; }
  reloadAll(true);
  // 從角色設定、聊天回來：重讀一次（可能改了名字、認識了新的人）
  var lastShown = Date.now();
  // 這一頁一直都有自己的返回：左上角的返回鍵、整頁的返回、抽屜與彈窗的關閉。抽屜蓋住左上角時，外殼不要再補「‹ 主畫面」（會疊在抽屜標題上）
  if (W) W.hasBack = function () { return true; };
  ['wos:shown', 'wos:uncovered'].forEach(function (ev) { document.addEventListener(ev, function () { if (!currentShelf() || Date.now() - lastShown < 1500) return; lastShown = Date.now(); Promise.all([loadMine(), loadOfficial(), loadGate()]).then(function () { rebuild(); if (!H.pageOpen || !H.pageOpen()) render(); }); }); });
  window.addEventListener('focus', function () { if (!IN || !currentShelf() || Date.now() - lastShown < 4000) return; lastShown = Date.now(); Promise.all([loadMine(), loadOfficial()]).then(function () { rebuild(); if (!H.pageOpen || !H.pageOpen()) render(); }); });
})();
