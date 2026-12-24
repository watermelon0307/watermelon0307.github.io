/* 餘溫・平行漫遊 WANDER — 介面與主迴圈（os/Wander.html）
   檔案：wander-data.js（城市資料）、wander-text.js（文字庫）、wander-city.js（城市產生器）、wander-sim.js（旅行模擬）、
        wander-3d.js（3D，ES module，動態載入）、wander.js（本檔）、wander.css。測試：node tools/wander-test/run.js
   後端：只用 GET /api/characters（kind !== 'npc' 的角色可以當旅伴）。不寫任何角色記憶，不改任何角色資料。
   localStorage：
     warmth.wander.v1      整趟旅行的存檔（模擬狀態＋介面設定＋at：模擬最後一次在走的時刻；回來時從那一刻補算，最多三天）
     warmth.wander.shots   你自己用相機拍的照片（最多 10 張，JPEG）
   離開畫面時模擬不佔用裝置：回來時才把這段時間一次算完（wander-sim.js 的 catchUp），不播動畫。 */
(function () {
  'use strict';
  var W = window.WOS || null, D = window.WanderData, City = window.WanderCity, Sim = window.WanderSim;
  /* 目前在哪座城市：記在 localStorage（warmth.wander.city）。每座城市是各自獨立的一趟旅行，存檔分開放；
     上海沿用原本的 key（舊存檔不用搬），其他城市是 warmth.wander.v1.<城市 id>。換城市＝存檔、改這個 key、重新載入這一頁 */
  var CKEY = 'warmth.wander.city', LSC = 'warmth.wander.crew', cityId = 'shanghai';
  try { var c0 = localStorage.getItem(CKEY); if (c0 && D.cities[c0]) cityId = c0; } catch (e) { /* 略過 */ }
  var CDEF = D.cities[cityId], TX = window.WanderText.forCity ? window.WanderText.forCity(cityId) : window.WanderText;
  var LS = cityId === 'shanghai' ? 'warmth.wander.v1' : 'warmth.wander.v1.' + cityId, LSS = 'warmth.wander.shots', root = document.getElementById('wd');
  var reading = false, readTimer = 0, readVisible = true;
  var city = null, cityDetail = 1, sim = null, S = null, V = null, lastReal = Date.now(), frameN = 0, hudT = 0, tickSig = '', marks = {}, labels = [], evDots = [], photoCache = {}, photoQ = [], shots = [];
  var ui = { sel: null, mode: 'follow', speed: 4, paused: false, tab: null, sub: 'album', day: 0, who: null, replay: null, wx: 'auto', season: 'auto', offline: 'real',
    layers: { buildings: true, avatars: true, trails: true, names: true, transit: false, shops: true, weather: true, history: false, crowd: true } };
  var SPEEDS = [1, 4, 10, 60, 360], QN = '零一二三四五六七八九十';
  var TYC = { rest: 'var(--c-rest)', eat: 'var(--c-eat)', move: 'var(--c-move)', explore: 'var(--c-explore)', shop: 'var(--c-shop)', photo: 'var(--c-photo)', talk: 'var(--c-talk)', sys: 'var(--c-sys)' };
  var TYH = { rest: '#8FA9C4', eat: '#D6A066', move: '#93B592', explore: '#B095CE', shop: '#D38DA4', photo: '#6FB3C8', talk: '#DDBB68', sys: '#A3A9AE' };
  var I = {
    back: 'M15 5l-7 7 7 7', layers: 'M12 4l8 4.5-8 4.5-8-4.5zM4 12.5l8 4.5 8-4.5M4 16.5l8 4.5 8-4.5', follow: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
    street: 'M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', city: 'M4 7l8-4 8 4-8 4zM4 7v10l8 4 8-4V7M12 11v10',
    cam: 'M4 8.5h3l1.5-2h7l1.5 2h3v10H4zM12 11a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', pin: 'M12 21s-6-5.6-6-10.2a6 6 0 0 1 12 0C18 15.4 12 21 12 21zM12 8.6a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z',
    pause: 'M8.5 6v12M15.5 6v12', play: 'M8 5.5l10 6.5-10 6.5z', x: 'M6 6l12 12M18 6L6 18', left: 'M14.5 6l-6 6 6 6', right: 'M9.5 6l6 6-6 6', more: 'M6 12h.01M12 12h.01M18 12h.01',
    walk: 'M8 16c0-2 1-4 2.2-4S12 14 12 16s-1 3-2 3-2-1-2-3zM13 9c0-2 1-4 2.2-4S17 7 17 9s-1 3-2 3-2-1-2-3z', eat: 'M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 1.5-2.5 4.5-2.5 7H16zM16 10v11',
    sleep: 'M5 6h6l-6 7h6M13 12h5l-5 6h5', think: 'M6 12h.01M12 12h.01M18 12h.01', shop: 'M5 8h14l-1 12H6zM9 8V6.5a3 3 0 0 1 6 0V8', wait: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
    metro: 'M7 4h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM5 11h14M8.5 14.5h.01M15.5 14.5h.01M8 20l1.5-3M16 20l-1.5-3', ferry: 'M3 17l2 3h14l2-3zM6 17v-5h12v5M9 12V8h6v4M12 8V5',
    rest: 'M5 9h11v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10h2a2 2 0 0 1 0 4h-2M8 5v2M12 5v2', talk: 'M5 6h14v9H10l-4 3.5V15H5z', umb: 'M12 4a8 8 0 0 1 8 8H4a8 8 0 0 1 8-8zM12 12v6a2 2 0 0 1-4 0'
  };
  I.photo = I.cam; I.view = I.street;
  function ico(n) { return '<svg class="wd-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="' + (I[n] || '') + '"/></svg>'; }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function face(c) { return '<span class="wd-face" style="--c:' + esc(c.color) + '"><i>' + esc((c.name || '?').replace(/^角色\s*|^旅人\s*/, '').slice(0, 1)) + '</i>' + (c.avatar ? '<img src="' + esc(c.avatar) + '" alt="" draggable="false" onerror="this.remove()">' : '') + '</span>'; }
  function toast(t) { var e = $('wd-toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { e.classList.remove('on'); }, 2400); }
  function poiName(id) { var p = city.poi[id]; return p ? (p.short || p.n) : ''; }
  function mins(m) { m = Math.max(0, Math.round(m)); return m < 60 ? m + ' 分鐘' : Math.floor(m / 60) + ' 小時' + (m % 60 ? ' ' + (m % 60) + ' 分' : ''); }
  function dayName(d) { return d < 0 ? '出發日' : '第 ' + (d + 1) + ' 天'; }
  function wkd(dt) { return '週' + '日一二三四五六'[dt.getDay()]; }

  // ---------- 畫面骨架 ----------
  root.insertAdjacentHTML('beforeend',
    '<div id="wd-top"><div><button class="wd-rb wd-glass" id="wd-back" aria-label="返回" title="返回">' + ico('back') + '</button><div id="wd-clock">--<i>:</i>--</div><div id="wd-day"></div><div id="wd-date"></div></div>' +
    '<div><div id="wd-cityname"><b></b><span></span></div><button class="wd-rb wd-glass" id="wd-menu" aria-label="地圖與設定">' + ico('layers') + '</button></div></div>' +
    '<div id="wd-replay" class="wd-glass"><span></span><button type="button">回到現在</button></div>' +
    '<div id="wd-crew"></div>' +
    '<div id="wd-cams" class="wd-glass"><button data-m="follow">' + ico('follow') + '跟拍</button><button data-m="street">' + ico('street') + '第一視角</button><button data-m="city">' + ico('city') + '全城</button><button data-m="cam">' + ico('cam') + '拍照</button></div>' +
    '<div id="wd-sheet" class="wd-glass"><button id="wd-card" type="button"><div class="wd-who"><span class="av"></span><div><b></b><span></span></div><i class="more">' + ico('more') + '</i></div><div id="wd-act"></div><div id="wd-quote"></div><div id="wd-amb"></div></button>' +
    '<div id="wd-next"></div><button id="wd-order" type="button"></button>' +
    '<div id="wd-scrub"><span>0:00</span><div id="wd-track"><canvas></canvas><i id="wd-knob"></i></div><span>24:00</span></div>' +
    '<div id="wd-ctl"><button id="wd-play" aria-label="暫停／繼續">' + ico('pause') + '</button><div id="wd-speed" data-wk-capsule="wd-speed">' + SPEEDS.map(function (s) { return '<button data-s="' + s + '">' + s + '×</button>'; }).join('') + '</div><div id="wd-count"></div></div>' +
    '<div id="wd-panel"></div><div id="wd-tabs" class="wk-cap-soft" data-wk-capsule="wd-tabs"><button data-t="line">時間線</button><button data-t="mem">回憶</button><button data-t="plan">行程</button><button data-t="bag">背包</button></div></div>' +
    '<div id="wd-cam"><div class="hd"><span>WANDER CAMERA</span><span>PRO</span></div><div class="frame"></div><div class="pan"><label><span>焦距</span><input type="range" id="wd-fl" min="24" max="85" value="35"><b id="wd-flv">35 mm</b></label><label><span>曝光補償</span><input type="range" id="wd-ev" min="-20" max="20" value="0"><b id="wd-evv">0.0 EV</b></label>' +
    '<div class="fl" id="wd-filt"><button data-f="natural" class="on">原色</button><button data-f="film">底片</button><button data-f="mono">黑白</button><button data-f="dream">夢境</button></div><div class="go"><button class="x" type="button">收起相機</button><button class="shut" type="button" aria-label="拍照"></button><span style="width:70px"></span></div></div></div>' +
    '<div id="wd-pop"></div><div id="wd-viewer"></div><div id="wd-toast" role="status"></div><div id="wd-flash"></div>');
  var FILT = { natural: 'none', film: 'sepia(.3) saturate(1.2) contrast(.93) brightness(1.05)', mono: 'grayscale(1) contrast(1.12)', dream: 'saturate(1.3) brightness(1.1) contrast(.9) hue-rotate(-8deg)' };

  // ---------- 存檔 ----------
  /* at＝模擬最後一次真的有在走的時刻（不是存檔當下）：畫面被外殼收到背景時計時器還會跑，但旅行沒有在走，回來要從那一刻補算 */
  /* 旅行頁的「世界存檔」換掉或清掉了這一趟（os/travel/worlds.mjs），或在那邊選了別座城市：這裡不再存，等下次看到時重新載入 */
  var stale = false, shown = true;
  window.addEventListener('storage', function (e) { if (e.key === LS || e.key === null) { stale = true; if (shown && !document.hidden) location.reload(); } });
  function renew(visible) { shown = visible; var c = cityId; if (!visible) return; try { c = localStorage.getItem(CKEY) || cityId; } catch (e) { /* 略過 */ } if (stale || (c !== cityId && D.cities[c])) { save(); location.reload(); } }
  if (W && W.onVisibility) W.onVisibility(renew);
  function save() { if (!sim || stale) return; try { localStorage.setItem(LSC, JSON.stringify(S.chars.map(function (c) { return c.id; }))); } catch (e0) { /* 略過 */ } try { localStorage.setItem(LS, JSON.stringify({ v: 1, at: lastReal, ui: { sel: ui.sel, mode: ui.mode, speed: ui.speed, paused: ui.paused, layers: ui.layers, wx: ui.wx, season: ui.season, offline: ui.offline }, S: S })); } catch (e) { /* 空間不夠就算了 */ } }
  function loadSave() { try { var o = JSON.parse(localStorage.getItem(LS) || 'null'); return o && o.v === 1 && o.S ? o : null; } catch (e) { return null; } }
  try { shots = JSON.parse(localStorage.getItem(LSS) || '[]') || []; } catch (e) { shots = []; }

  // ---------- 旅伴 ----------
  var DEMO = [{ id: 'demo_a', name: '旅人 A', partner: 'demo_b' }, { id: 'demo_b', name: '旅人 B', partner: 'demo_a' }, { id: 'demo_c', name: '旅人 C' }, { id: 'demo_d', name: '旅人 D' }];
  function fetchChars() {
    if (!W || !W.live) return Promise.resolve([]);
    return W.api('/api/characters').then(function (r) {
      var list = Array.isArray(r) ? r : (r && (r.characters || r.items)) || [];
      return list.filter(function (c) { return c && c.id && c.name && c.kind !== 'npc'; }).map(function (c) { var d = c.data || {}; return { id: String(c.id), name: String(c.name).slice(0, 12), avatar: typeof c.avatar === 'string' ? c.avatar : '', family: !!d.familyLock, phrases: ((d.speech && d.speech.catchphrases) || []).filter(function (x) { return typeof x === 'string' && x.length < 24; }) }; });
    }).catch(function () { return []; });
  }
  function pickCrew(list, done) {
    var sel = {}, ld = $('wd-load'), li = ld && ld.querySelector('i'); list.slice(0, 4).forEach(function (c) { sel[c.id] = 1; });
    if (li) li.textContent = '';   // 選旅伴時城市還沒搭，載入畫面先不說「正在搭」
    function draw() {
      pop('<h2>誰要一起去旅行<small>' + esc(CDEF.en) + '</small></h2><p>選一到四位。出發之後你只是看著：他們會自己醒來、吃早餐、分頭去逛、' + esc(CDEF.meet || '黃昏再會合') + '。</p><div class="wd-crewpick">' +
        list.slice(0, 24).map(function (c) { return '<button type="button" data-id="' + esc(c.id) + '" class="' + (sel[c.id] ? 'on' : '') + '"><span class="av">' + face({ name: c.name, avatar: c.avatar, color: sel[c.id] ? '#CDB58A' : '#9AA4B0' }) + '</span><span>' + esc(c.name) + '</span></button>'; }).join('') +
        '</div><div class="wd-btns"><button class="wd-btn pri" data-go type="button"' + (Object.keys(sel).length ? '' : ' disabled') + '>出發</button></div>', { mid: true, lock: true }, function (b) {
        if (b.dataset.id) { var id = b.dataset.id; if (sel[id]) delete sel[id]; else if (Object.keys(sel).length < 4) sel[id] = 1; else toast('最多四位'); draw(); }
        else if (b.hasAttribute('data-go')) { var picked = list.filter(function (c) { return sel[c.id]; }); closePop(); if (li) li.textContent = '正在把城市搭起來'; setTimeout(function () { done(picked); }, 60); }   // 先讓畫面換成載入中，再開始搭城市（搭的那一下會卡住畫面）
      });
    }
    draw();
  }

  // ---------- 浮層 ----------
  function pop(html, o, onTap) {
    var p = $('wd-pop'); o = o || {}; p.className = 'on' + (o.mid ? ' mid' : ''); p.innerHTML = '<div class="wd-popc">' + html + '</div>'; p.onclick = function (e) {
      if (e.target === p) { if (!o.lock) closePop(); return; }
      var b = e.target.closest('button'); if (b && onTap) onTap(b, e);
    };
  }
  function closePop() { var p = $('wd-pop'); p.className = ''; p.innerHTML = ''; p.onclick = null; if (ui.popPaused) { ui.popPaused = false; ui.paused = false; syncCtl(); } }

  // ---------- 啟動 ----------
  var boot = { saved: loadSave(), gap: 0 };
  /* 先把 3D 引擎載進來（要知道這台裝置的畫質等級，城市的細節量跟著它走），再搭城市、開始旅行 */
  function begin(chars) {
    var imp; try { imp = new Function('u', 'return import(u)')('./wander-3d.js'); } catch (e) { fail(); return; }
    imp.then(function () { if (!window.Wander3D || !window.Wander3D.supported) throw new Error('unsupported'); }).then(function () { return depart(chars); }).then(function (trip) { run(chars, trip); }, fail);
  }
  /* 新的旅行：先整理行李、登機、飛過去、領行李、到旅館放東西（os/wander-go.js），結果交給模擬。接著舊的旅行、或把 'warmth.wander.go' 設成 off 就直接進城市 */
  function depart(chars) {
    var off = false; try { off = localStorage.getItem('warmth.wander.go') === 'off'; } catch (e) { off = false; }
    if (boot.saved || off) return Promise.resolve(null);
    var ld = $('wd-load'), from = ''; try { var last = localStorage.getItem('warmth.wander.from'); if (last && last !== cityId && D.cities[last]) from = D.cities[last].name; localStorage.setItem('warmth.wander.from', cityId); } catch (e) { from = ''; }
    function back(trip) { if (ld) { ld.style.display = ''; var li = ld.querySelector('i'); if (li) li.textContent = '正在把城市搭起來'; } return new Promise(function (res) { setTimeout(function () { res(trip || null); }, 80); }); }
    return new Function('u', 'return import(u)')('./wander-go.js').then(function () { if (ld) ld.style.display = 'none'; return window.WanderGo.run($('wd'), { city: CDEF, season: D.seasonOf(new Date().getMonth(), CDEF.lat), chars: chars && chars.length ? chars : DEMO, from: from }); }).then(back, function () { return back(null); });
  }
  function detailOf() { var t = 'high'; try { t = window.Wander3D.W3D.Q.tier; } catch (e) { /* 略過 */ } return t === 'high' ? 1 : t === 'mid' ? 0.5 : 0; }
  function run(chars, trip) {
    var seasonOpt = boot.saved ? boot.saved.S.season : D.seasonOf(new Date().getMonth(), CDEF.lat);
    cityDetail = detailOf(); city = City.build(CDEF, { season: seasonOpt, detail: cityDetail });
    if (boot.saved) { sim = Sim.load(city, boot.saved.S); if (sim) { var u = boot.saved.ui || {}; ['sel', 'mode', 'speed', 'paused', 'wx', 'season', 'offline'].forEach(function (k) { if (u[k] != null) ui[k] = u[k]; }); if (u.layers) for (var k in u.layers) ui.layers[k] = u.layers[k]; boot.gap = Math.max(0, (Date.now() - boot.saved.at) / 1000); } }
    if (!sim) {
      /* 新的旅行：日期與時刻對上那座城市現實的時間（上海、北京都是 UTC+8）。白天打開，就把今天早上到現在這一段先算完，一進來看到的是「現在」的城市；
         深夜到清晨打開，就從第一個人醒來那一刻開始看 */
      var sh = new Date(Date.now() + (CDEF.tz == null ? 8 : CDEF.tz) * 3600000), nowMin = sh.getUTCHours() * 60 + sh.getUTCMinutes();
      sim = Sim.create(city, { chars: chars && chars.length ? chars : DEMO, start: new Date(sh.getUTCFullYear(), sh.getUTCMonth(), sh.getUTCDate()), trip: trip || null });
      if (nowMin > 430 && nowMin < 1400) sim.advance(nowMin - (sim.S.t % 1440));
      for (var g0 = 0; g0 < 240 && sim.S.chars.every(function (c) { return c.st === 'sleep'; }); g0++) sim.advance(1);
    }
    S = sim.S; lastReal = Date.now(); if (!ui.sel || !sim.char(ui.sel)) ui.sel = S.chars[0].id; if (ui.mode === 'cam') ui.mode = 'follow';
    $('wd-cityname').innerHTML = '<b>' + esc(city.def.name) + '</b><span>' + esc(city.def.en) + '</span>';
    if (boot.gap > 20 && ui.offline !== 'pause' && !ui.paused) boot.sum = sim.catchUp(Math.min(4320, ui.offline === 'speed' ? boot.gap * ui.speed / 60 : boot.gap / 60));
    ui.day = sim.dayOf(); buildCrew(); syncCtl(); hud(true);
    sim.on('menu', function (P, ord) { if (P.m.indexOf(ui.sel) >= 0 && ui.speed <= 60 && !ui.replay) showOrderChip(P); });
    sim.on('event', function (e) { if (ui.tab === 'line' && e.d === ui.day && !ui.replay) appendEv(e); if (e.who.indexOf(ui.sel) >= 0 && (e.key || e.photo != null)) hop(ui.sel); });
    try {
      V = window.Wander3D.mount($('wd-stage'), city, { onTap: onTap, onFree: function () { ui.mode = 'free'; syncCtl(); }, onFrame: frame });
      buildLabels(); pushEnv(true); var c = sim.char(ui.sel); V.focus(c.x, c.y, c.z); V.setMode(ui.mode === 'free' ? 'follow' : ui.mode, { ms: 0 }); if (ui.mode === 'free') ui.mode = 'follow';
      if (W && W.onVisibility) W.onVisibility(function (visible) { readVisible = visible; scheduleReading(); });
      for (var k in ui.layers) V.layer(k, ui.layers[k]); syncCtl();
      setTimeout(function () { var l = $('wd-load'); if (l) { l.classList.add('off'); setTimeout(function () { l.remove(); }, 900); } if (boot.sum && boot.sum.n > 4) showAway(boot.sum, boot.gap); }, 450);
    } catch (e) { try { console.error(e); } catch (e2) { /* 略過 */ } fail(); return; }
    setInterval(save, 20000); window.addEventListener('pagehide', save); document.addEventListener('visibilitychange', function () { if (document.hidden) save(); scheduleReading(); });
  }
  function fail() { var l = $('wd-load'); if (l) l.querySelector('i').textContent = '這台裝置開不了 3D 場景，旅行沒辦法顯示。'; }
  (function start() {
    if (boot.saved) { begin(null); return; }
    fetchChars().then(function (list) {
      /* 換到一座還沒去過的城市：同一群旅人一起去，不用再選一次 */
      var crew = []; try { crew = JSON.parse(localStorage.getItem(LSC) || '[]') || []; } catch (e) { crew = []; }
      var same = list.filter(function (c) { return crew.indexOf(c.id) >= 0; });
      if (same.length) begin(same.slice(0, 4)); else if (list.length > 4) pickCrew(list, begin); else begin(list.length ? list : null);
    });
  })();
  function showAway(sum, gap) {
    var rows = sum.keys.slice(-5).map(function (e) { return '<div class="wd-row"><i class="dot" style="--k:' + TYC[e.ty] + '"></i><div class="t">' + esc(e.text) + '<small>' + dayName(e.d) + ' ' + sim.fmt(e.t) + '</small></div></div>'; }).join('');
    pop('<h2>你不在的時候</h2><p>你離開了 ' + mins(gap / 60) + '。這段時間旅人們過了 ' + mins(sum.to - sum.from) + '，發生了 ' + sum.n + ' 件事' + (sum.photos ? '，拍了 ' + sum.photos + ' 張照片' : '') + (sum.places.length ? '，新去了' + sum.places.slice(0, 4).map(poiName).join('、') : '') + '。</p>' + rows + '<div class="wd-btns"><button class="wd-btn pri" data-x type="button">看看現在</button><button class="wd-btn" data-l type="button">打開時間線</button></div>', {}, function (b) { closePop(); if (b.hasAttribute('data-l')) openTab('line'); });
  }

  // ---------- 右側頭像列 ----------
  function buildCrew() {
    $('wd-crew').innerHTML = S.chars.map(function (c) { return '<button type="button" class="wd-crewb" data-id="' + esc(c.id) + '" aria-label="' + esc(c.name) + '">' + face(c) + '</button>'; }).join('');
    Object.keys(marks).forEach(function (id) { marks[id].el.remove(); }); marks = {};
    S.chars.forEach(function (c) { var el = document.createElement('div'); el.className = 'wd-mk'; el.style.setProperty('--c', c.color); el.innerHTML = '<div class="in"><div class="bub"></div><div class="av" style="position:relative">' + face(c) + '<i class="st"></i></div><div class="nm">' + esc(c.name) + '</div><i class="tip"></i></div>'; el.querySelector('.in').addEventListener('click', function () { select(c.id, true); }); $('wd-marks').appendChild(el); marks[c.id] = { el: el, bub: el.querySelector('.bub'), st: el.querySelector('.st'), nm: el.querySelector('.nm'), bt: '', sk: '', qt: c.qt || 0, until: 0, more: '' }; });
  }
  function select(id, fly) {
    if (!sim.char(id)) return; var same = ui.sel === id; ui.sel = id; ui.cardSig = ''; hud(true); syncCtl();
    if (V) { if (ui.mode === 'city' || ui.mode === 'free') { ui.mode = 'follow'; syncCtl(); } var c = sim.char(id); V.focus(c.x, c.y, c.z); V.setMode(ui.mode, { ms: same ? 600 : 1100 }); ui.hintAt = null; }
    if (ui.tab) renderTab();
  }
  function hop(id) { var m = marks[id]; if (!m) return; m.el.classList.remove('hop'); void m.el.offsetWidth; m.el.classList.add('hop'); }
  $('wd-crew').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) select(b.dataset.id, true); });
  $('wd-cams').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !V) return; var m = b.dataset.m;
    if (m === 'cam') { openCam(); return; }
    ui.mode = m; var c = sim.char(ui.sel); V.focus(c.x, c.y, c.z); V.setMode(m); syncCtl();
  });
  $('wd-back').addEventListener('click', function () { save(); if (W && W.live && W.back) W.back(); else if (history.length > 1) history.back(); });

  // ---------- 倍速、暫停 ----------
  function syncCtl() {
    [].forEach.call($('wd-speed').children, function (b) { b.classList.toggle('on', +b.dataset.s === ui.speed); });
    $('wd-play').innerHTML = ico(ui.paused ? 'play' : 'pause');
    [].forEach.call($('wd-cams').children, function (b) { b.classList.toggle('on', b.dataset.m === ui.mode); });
    [].forEach.call($('wd-crew').children, function (b) { b.classList.toggle('on', b.dataset.id === ui.sel); });
    [].forEach.call($('wd-tabs').children, function (b) { b.classList.toggle('on', b.dataset.t === ui.tab); });
    root.classList.toggle('tab', !!ui.tab);
    readingMode();
  }
  // 軟體繪圖和低畫質裝置上，背景城市的一幀可能比手帳翻頁慢很多。
  // 保留最後一幀。讀相簿和手帳時只推進旅程，仍尊重暫停、倍速與離線設定。
  function scheduleReading() {
    clearTimeout(readTimer);
    if (!photoTimer && photoQ.length && readVisible && !document.hidden) photoTimer = setTimeout(pumpPhotos, 80);
    if (reading && readVisible && !document.hidden) readTimer = setTimeout(function () {
      if (!reading || !readVisible || document.hidden) return;
      advanceClock(Date.now());
      scheduleReading();
    }, 500);
  }
  function readingMode() {
    if (!V || !V.stage) return;
    var engine = window.Wander3D.W3D;
    var rest = ui.tab === 'mem' && (engine.gpu.soft || engine.Q.tier === 'low');
    if (rest === reading) return;
    reading = rest;
    if (rest) V.stage.stop();
    else V.stage.start();
    scheduleReading();
  }
  $('wd-speed').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; ui.speed = +b.dataset.s; ui.paused = false; syncCtl(); });
  $('wd-play').addEventListener('click', function () { ui.paused = !ui.paused; syncCtl(); });

  // ---------- 主迴圈 ----------
  function wxNow(t) { return sim.weather(t); }
  function pushEnv(hard) {
    var t = ui.replay != null ? ui.replay : S.t, w = wxNow(t), d = sim.dayOf(t);
    V.env({ hour: sim.hod(t), doy: D.dayOfYear(sim.dateOf(Math.max(0, d))), cloud: w.cloud, rain: w.rain, snow: w.snow, fog: w.fog, wind: w.wind, wet: ui.replay != null ? (w.rain > 0.2 ? 0.8 : 0) : S.wet, snowCover: ui.replay != null ? (w.snow > 0.2 ? 0.6 : 0) : S.cover, pace: ui.paused || ui.replay != null ? 0 : ui.speed, minutes: t }, hard);
  }
  function advanceClock(now) {
    var gap = (now - lastReal) / 1000; lastReal = now;
    if (gap > 4) {   // 畫面被收到背景又回來（這段時間沒有畫面更新）：一次補算，離開得久就給一張摘要
      if (ui.offline !== 'pause' && !ui.paused && ui.replay == null) { var sum = sim.catchUp(Math.min(4320, ui.offline === 'speed' ? gap * ui.speed / 60 : gap / 60)); ui.cardSig = ''; if (ui.tab) renderTab(); if (gap > 90 && sum.n > 4 && !$('wd-pop').classList.contains('on')) showAway(sum, gap); }
    }
    else if (!ui.paused && ui.replay == null && !ui.hold) sim.advance(gap * ui.speed / 60);
  }
  function frame(dt, st) {
    if (exposing) return;
    var now = Date.now();
    advanceClock(now);
    frameN++;
    pushEnv(false);
    var ph = st.phase, late = st.night > 0.45; if (root.dataset.phase !== ph) root.dataset.phase = ph; root.classList.toggle('late', late);
    // 角色位置
    var list = [], rp = ui.replay, sel = null;
    S.chars.forEach(function (c) { var x = c.x, y = c.y || 0.15, z = c.z; if (rp != null) { var p = sim.posAt(c.id, rp); if (p) { x = p[0]; z = p[1]; y = p[3] == null ? 0.15 : p[3]; } } var sp = rp == null ? atDoor(c, x, z) : null; if (sp) { x = sp[0]; y = sp[1]; z = sp[2]; } var o = { id: c.id, color: c.color, x: x, y: y, z: z, sel: c.id === ui.sel, c: c, door: sp ? sp[3] : null }; list.push(o); if (o.sel) sel = o; });
    /* 同一個位置的人：告訴 3D 各自是第幾位，腳下的色點排成一小圈（不會疊成靶心） */
    list.forEach(function (o, i) { if (o.slots) return; var g = [o]; for (var j = i + 1; j < list.length; j++) if (!list[j].slots && Math.abs(list[j].x - o.x) < 0.6 && Math.abs(list[j].z - o.z) < 0.6) g.push(list[j]); g.forEach(function (m, k) { m.slot = k; m.slots = g.length; }); });
    /* 到了一個地方（或換了鏡頭）：跟拍繞到看得到門面／天際線的那一側；第一視角在店門口時轉成順著街看。使用者剛拖過鏡頭就不動 */
    if (sel && rp == null && (ui.mode === 'follow' || ui.mode === 'street')) { var sc = sel.c, hk = sc.at && sc.st !== 'walk' ? ui.mode + ':' + sc.at : ''; if (hk !== ui.hintAt) { ui.hintAt = hk; if (hk && V.idleMs() > 9000) { var hp = city.poi[sc.at], hn = camHint(hp); if (ui.mode === 'follow') V.orbitTo(hn.az, hn.polar, 3200); else if (sel.door && hn.st != null) V.orbitTo(hn.st, null, 1800); } } }
    if (sel && (ui.mode === 'follow' || ui.mode === 'street')) V.focus(sel.x, sel.y, sel.z);
    V.chars(ui.layers.avatars ? list : []);
    V.ferry(rp != null ? 0 : sim.ferry().u);
    var tour = null; S.parties.forEach(function (P) { if (P.mode === 'ride' && P.ride) tour = P; }); V.tour(tour ? tour.x : 0, tour ? tour.z : 0, tour && tour.ride ? tour.ride.h || 0 : 0, !!tour && rp == null);
    if (ui.layers.trails && frameN % 6 === 0) S.chars.forEach(function (c) { V.trail(c.id, c.color, sim.track(c.id), c.id === ui.sel); });
    layout(list);
    if (frameN % 4 === 0) placeLabels();
    if (now - hudT > 240) { hudT = now; hud(false); }
  }
  /* 頭像標記：投影到螢幕；擠在一起的排成一排（集合），走開了自然分開 */
  function layout(list) {
    var pts = [], i, j;
    list.forEach(function (o) { var m = marks[o.id]; if (!m) return; var s = V.project(o.x, o.y, o.z); o.sx = s.x; o.sy = s.y; o.vis = s.visible && ui.layers.avatars; o.dist = s.dist; if (o.vis) pts.push(o); else m.el.style.opacity = '0'; });
    pts.sort(function (a, b) { return a.sx - b.sx; });
    var used = [];
    for (i = 0; i < pts.length; i++) { if (used[i]) continue; var g = [pts[i]]; used[i] = 1; for (j = i + 1; j < pts.length; j++) if (!used[j] && Math.abs(pts[j].sx - g[g.length - 1].sx) < 38 && Math.abs(pts[j].sy - g[0].sy) < 40) { g.push(pts[j]); used[j] = 1; }
      var cx = 0, cy = 0; g.forEach(function (o) { cx += o.sx; cy += o.sy; }); cx /= g.length; cy /= g.length;
      g.sort(function (a, b) { return (a.sel ? -1 : 0) - (b.sel ? -1 : 0) || (a.id < b.id ? -1 : 1); });
      /* 站在一起的人收成一組：第一位（選中的優先）照常顯示名字並標上「＋幾位」，其餘只留小頭像排在右邊 */
      var lead = g[0], far0 = lead.dist > 1500 && !lead.sel, lw = far0 ? 34 : lead.sel ? 56 : 44, mw = 28, x0 = cx - lw / 2;   // 第一位的箭頭對準真正的位置，其他人排在右邊
      g.forEach(function (o, k) {
        var m = marks[o.id], far = o.dist > 1500 && !o.sel, grp = k > 0, x = g.length > 1 ? (grp ? x0 + lw + (k - 1) * mw + mw / 2 - 3 : x0 + lw / 2) : o.sx, y = g.length > 1 ? cy : o.sy, more = !grp && g.length > 1 ? '＋' + (g.length - 1) : '';
        m.el.style.opacity = '1'; m.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)'; m.el.style.zIndex = o.sel ? 60 : 40 - k;
        m.el.classList.toggle('sel', !!o.sel); m.el.classList.toggle('far', far); m.el.classList.toggle('grp', grp); m.el.classList.toggle('low', grp && far0); m.el.classList.toggle('ghost', ui.replay != null);
        if (m.more !== more) { m.more = more; if (more) m.nm.dataset.more = more; else delete m.nm.dataset.more; }
      });
    }
  }
  /* 到了一個地方，鏡頭該站在哪一側：店家站在門口那側看門面；戶外的景點站在空曠那側，讓最近的建築群當背景 */
  function camHint(p) {
    if (p._cam) return p._cam;
    var x = p.pos[0], z = p.pos[1], az = null, out = !!sim.KINDS.OUT[p.k], n = p.door != null ? city.nodes[p.door] : null;
    if (!out && n && Math.hypot(n.x - x, n.z - z) > 4) az = Math.atan2(n.x - x, n.z - z);
    if (az == null) { var m = [], i, r; for (i = 0; i < 16; i++) { var a = i / 16 * 6.2832, dx = Math.sin(a), dz = Math.cos(a), v = 0; for (r = 40; r <= 280; r += 30) v += Math.min(90, city.heightAt(x + dx * r, z + dz * r)) * (1 - r / 340); m.push(v); } var best = -1, bi = 0; for (i = 0; i < 16; i++) { var sm = m[(i + 15) % 16] + 2 * m[i] + m[(i + 1) % 16]; if (sm > best) { best = sm; bi = i; } } az = bi / 16 * 6.2832 + Math.PI; }
    /* 第一視角用：門口接到的那條街的方向（門口節點只有一條「門」邊，先走到街上的節點再找街的走向） */
    var st = null, sn = n; if (n) { (n.e || []).forEach(function (eid) { var e = city.edges[eid]; if (e && e.type === 'door') sn = city.nodes[e.a === n.id ? e.b : e.a] || n; }); (sn.e || []).forEach(function (eid) { var e = city.edges[eid]; if (!e || e.type === 'door' || e.type === 'board' || e.type === 'metro' || e.type === 'ferry' || e.dead || st != null) return; var o = city.nodes[e.a === sn.id ? e.b : e.a]; if (o && Math.hypot(o.x - sn.x, o.z - sn.z) > 4) st = Math.atan2(o.x - sn.x, o.z - sn.z); }); }
    return (p._cam = { az: az, polar: out ? 1.06 : 0.98, st: st });
  }
  /* 人在店裡（站在建築範圍內）時，頭像與鏡頭的落點改在那家店的門口 */
  function atDoor(c, x, z) {
    var m = marks[c.id]; if (!m) return null; if (c.at) m.lastAt = c.at;
    if (city.heightAt(x, z) <= 3) return null;
    var best = null, bd = 70; [c.at, c.dest, m.lastAt].forEach(function (id) { var p = id && city.poi[id]; if (!p || p.door == null || sim.KINDS.OUT[p.k]) return; var d = Math.hypot(p.pos[0] - x, p.pos[1] - z); if (d < bd) { bd = d; best = p; } });
    if (!best) return null; var n = city.nodes[best.door]; if (!n) return null;
    /* 第一視角站到門口接出去的那條街的中線上，鏡頭才不會貼著牆 */
    if (ui.mode === 'street') (n.e || []).forEach(function (eid) { var e = city.edges[eid]; if (e && e.type === 'door') n = city.nodes[e.a === n.id ? e.b : e.a] || n; });
    return [n.x, city.groundY(n.x, n.z), n.z, best.id];
  }
  function stIcon(c, w) { var s = c.st; if (ui.replay != null) return ''; if ((s === 'walk' || s === 'view') && w.rain > 0.28 && c.umb) return 'umb'; return { walk: 'walk', metro: 'metro', ferry: 'ferry', eat: 'eat', sleep: 'sleep', think: 'think', photo: 'photo', shop: 'shop', wait: 'wait', view: 'view', rest: 'rest' }[s] || ''; }
  // ---------- 文字與卡片 ----------
  function where(c) {
    if (ui.replay != null) return '回放 ' + sim.fmt(ui.replay);
    var P = sim.party(c.p), since = Math.max(0, S.t - (c.since || S.t));
    if (c.st === 'sleep') return '在' + poiName('inn') + ' · 睡著了';
    if (c.st === 'metro') return '在地鐵上' + (c.dest ? ' · 往' + poiName(c.dest) : '');
    if (c.st === 'ferry') return P && P.mode === 'ride' ? '在遊船上' : '在輪渡上';
    if (c.st === 'walk' && c.dest && c.dest !== c.at) return '往' + poiName(c.dest) + ' · 走了 ' + mins(since);
    if (c.at) return '在' + poiName(c.at) + ' · 待了 ' + mins(since);
    if (c.dest) return '往' + poiName(c.dest) + ' · 走了 ' + mins(since);
    return city.districtAt(c.x, c.z);
  }
  function hud(force) {
    if (!sim) return;
    var t = ui.replay != null ? ui.replay : S.t, ck = sim.clock(), w = wxNow(t), d = sim.dayOf(t), tm = sim.fmt(t), dt = sim.dateOf(Math.max(0, d));
    if (hud.tm !== tm) { hud.tm = tm; $('wd-clock').innerHTML = tm.slice(0, 2) + '<i>:</i>' + tm.slice(3); }
    var dl = '<b>DAY ' + (d + 1 < 10 ? '0' : '') + (d + 1) + '</b> · ' + (TX.WX[w.k] || '') + ' · ' + (TX.WIND[w.windLv] || '') + ' · ' + w.temp + '°';
    if (hud.dl !== dl) { hud.dl = dl; $('wd-day').innerHTML = dl; $('wd-date').textContent = (dt.getMonth() + 1) + ' 月 ' + dt.getDate() + ' 日 ' + wkd(dt) + ' · ' + city.districtAt(sim.char(ui.sel).x, sim.char(ui.sel).z); }
    var c = sim.char(ui.sel), sig = c.id + '|' + c.act + '|' + c.q + '|' + c.amb + '|' + where(c);
    if (force || sig !== ui.cardSig) {
      ui.cardSig = sig; var card = $('wd-card'); card.style.setProperty('--c', c.color);
      card.querySelector('.av').innerHTML = face(c); card.querySelector('b').textContent = c.name; card.querySelector('.wd-who > div > span').innerHTML = ico('pin') + esc(where(c));
      $('wd-act').textContent = c.act || (c.st === 'sleep' ? c.name + '還在睡。' : c.name + '正在想接下來要去哪。');
      var q = $('wd-quote'); q.textContent = c.q ? c.name + '「' + c.q + '」' : ''; q.style.setProperty('--qc', 'color-mix(in srgb, ' + c.color + ' 72%, var(--ink))');
      $('wd-amb').textContent = c.amb || '';
    }
    if (force || !hud.nx || Date.now() - hud.nx > 2500) { hud.nx = Date.now(); var mv = ui.replay != null ? [] : sim.nextMoves(c.id); $('wd-next').innerHTML = mv.length ? '<span>下一步可能</span>' + mv.map(function (m) { return '<span>' + esc(m) + '</span>'; }).join('') : ''; }
    var n = 0, td = sim.dayOf(); for (var i = S.events.length - 1; i >= 0 && S.events[i].d >= td; i--) if (S.events[i].d === td) n++;
    if (hud.n !== n) { hud.n = n; $('wd-count').innerHTML = '今日 <b>' + n + '</b> 則'; }
    // 標記上的氣泡與狀態
    var nowMs = Date.now(); S.chars.forEach(function (ch) { var m = marks[ch.id]; if (!m) return; if ((ch.qt || 0) !== m.qt) { m.qt = ch.qt || 0; m.until = nowMs + 6500; } var fresh = ch.q && nowMs < m.until && ui.replay == null, bt = fresh ? ch.q : (ch.id === ui.sel && ui.replay == null && ch.st === 'sleep' ? 'Zzz' : ''); if (m.bt !== bt) { m.bt = bt; m.bub.innerHTML = bt ? (fresh ? ico('pin') : '') + esc(bt) : ''; } var sk = stIcon(ch, w); if (m.sk !== sk) { m.sk = sk; m.st.innerHTML = sk ? ico(sk) : ''; m.el.dataset.st = ch.st || ''; } });
    drawTicks(d, t);
    var sh = root.classList.contains('cam') ? 0 : $('wd-sheet').offsetHeight, H = root.clientHeight || 844;
    var cp = H < 780; if (cp !== hud.cp) { hud.cp = cp; hud.sh = -1; root.classList.toggle('compact', cp); }
    if (sh !== hud.sh) { hud.sh = sh; var crew = $('wd-crew'), cams = $('wd-cams'); cams.style.bottom = Math.max(8, Math.min(sh + 12, H - cams.offsetHeight - crew.offsetTop - crew.offsetHeight - 8)) + 'px'; }
    if (V) V.inset(root.classList.contains('cam') ? 115 :   /* 觀景窗的中心比畫面中心高 115px（任何高度都一樣） */ Math.max(0, Math.min(210, H / 2 - (H - sh) * (ui.mode === 'city' || ui.mode === 'free' ? 0.5 : 0.62))));
    var rb = $('wd-replay'); rb.classList.toggle('on', ui.replay != null); if (ui.replay != null) rb.firstChild.textContent = '回放 ' + dayName(d) + ' ' + tm;
    if (ui.order && S.t > ui.order.until) hideOrderChip();
  }
  /* 全日時間軸：每個事件一根刻度（顏色＝類別），底色是當天的日夜 */
  function drawTicks(d, t) {
    var cv = $('wd-track').firstChild, wpx = cv.clientWidth, hpx = cv.clientHeight; if (!wpx) return;
    var ev = sim.eventsOf(d), sig = d + ':' + ev.length + ':' + wpx + ':' + root.dataset.phase + root.className, fr = ((t % 1440) + 1440) % 1440 / 1440;
    $('wd-knob').style.left = (fr * 100).toFixed(2) + '%'; $('wd-knob').classList.toggle('rp', ui.replay != null);
    if (sig === tickSig) return; tickSig = sig;
    var dpr = Math.min(3, window.devicePixelRatio || 1) * (window.WOS && W && W.fit ? 1 : 1); cv.width = wpx * dpr; cv.height = hpx * dpr; var g = cv.getContext('2d'); g.scale(dpr, dpr); g.clearRect(0, 0, wpx, hpx);
    var night = root.dataset.phase === 'night' || root.classList.contains('late'), sn = D.sun(city.def, D.dayOfYear(sim.dateOf(Math.max(0, d))), 12), y = hpx / 2;
    g.fillStyle = night ? 'rgba(174,200,245,.16)' : 'rgba(27,36,49,.10)'; g.fillRect(0, y - 1, wpx, 2);
    g.fillStyle = night ? 'rgba(205,181,138,.5)' : 'rgba(205,165,90,.55)'; g.fillRect(sn.rise / 24 * wpx, y - 1, (sn.set - sn.rise) / 24 * wpx, 2);
    ev.forEach(function (e) { var x = (((e.t % 1440) + 1440) % 1440) / 1440 * wpx; g.fillStyle = TYH[e.ty] || '#999'; var hh = e.key ? 13 : 7; g.fillRect(Math.round(x), y - hh / 2, e.key ? 1.6 : 1, hh); });
  }
  (function scrub() {
    var tr = $('wd-track'), on = false;
    function at(e) { var r = tr.getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), d = ui.replay != null ? sim.dayOf(ui.replay) : sim.dayOf(), t = d * 1440 + f * 1440; if (t >= S.t - 1) { exitReplay(); } else { var first = S.events.length ? S.events[0].t : 0; ui.replay = Math.max(t, Math.max(first, (sim.dayOf() - 1) * 1440)); ui.cardSig = ''; pushEnv(true); hud(true); } }
    tr.addEventListener('pointerdown', function (e) { on = true; try { tr.setPointerCapture(e.pointerId); } catch (x) {} at(e); });
    tr.addEventListener('pointermove', function (e) { if (on) at(e); });
    tr.addEventListener('pointerup', function () { on = false; }); tr.addEventListener('pointercancel', function () { on = false; });
  })();
  function exitReplay() { if (ui.replay == null) return; ui.replay = null; ui.cardSig = ''; if (V) pushEnv(true); hud(true); }
  $('wd-replay').querySelector('button').addEventListener('click', exitReplay);

  // ---------- 地圖上的地名、店舖、歷史事件 ----------
  var LBK = { stay: '#CDB58A', view: '#B095CE', park: '#93B592', street: '#B095CE', landmark: '#B095CE', museum: '#B095CE', gallery: '#B095CE', garden: '#93B592', deck: '#B095CE', aquarium: '#6FB3C8', themepark: '#D38DA4', cruise: '#6FB3C8', pier: '#6FB3C8', metro: '#93B592' };
  function buildLabels() {
    labels = city.labels.map(function (l) { var p = city.poi[l.id], k = p.k, big = !!LBK[k], el = document.createElement('div'); el.className = 'wd-lb' + (big ? '' : ' shop'); el.style.setProperty('--k', LBK[k] || (sim.KINDS.MEAL[k] || sim.KINDS.LIGHT[k] ? '#D6A066' : '#D38DA4')); el.innerHTML = '<i></i>' + esc(p.short || p.n); el.style.display = 'none'; el.addEventListener('click', function () { openPoi(p.id); }); $('wd-marks').appendChild(el); return { el: el, p: p, x: l.x, y: l.y, z: l.z, big: big, pri: k === 'stay' ? 0 : k === 'view' || k === 'deck' || k === 'landmark' ? 1 : big ? 2 : 3, metro: k === 'metro' || k === 'pier', on: false }; });
    labels.sort(function (a, b) { return a.pri - b.pri; });
  }
  function placeLabels() {
    var placed = [], n = 0, pose = V.pose(), dist = pose.dist, near = ui.mode === 'street' ? 300 : 1e9;
    for (var i = 0; i < labels.length; i++) {
      var l = labels[i], show = false, s = null;
      if (ui.layers.names && (!l.metro || ui.layers.transit) && (l.big ? dist < 4200 : (ui.layers.shops && dist < 620)) && n < (dist < 700 ? 16 : 12)) {
        s = V.project(l.x, Math.min(l.y, 60), l.z);
        if (s.visible && s.y > 96 && !(s.x < 222 && s.y < 172) && s.y < root.clientHeight - 300 && s.x > 30 && s.x < 318 && s.dist < Math.min(near, l.big ? 4200 : 760)) { show = true; for (var j = 0; j < placed.length; j++) if (Math.abs(placed[j][0] - s.x) < 74 && Math.abs(placed[j][1] - s.y) < 22) { show = false; break; } }
      }
      if (show) { placed.push([s.x, s.y]); n++; l.el.style.transform = 'translate3d(' + s.x.toFixed(1) + 'px,' + s.y.toFixed(1) + 'px,0) translate(-50%,-100%)'; }
      if (show !== l.on) { l.on = show; l.el.style.display = show ? '' : 'none'; }
    }
    // 歷史事件：今天發生過重點事件的位置
    var want = ui.layers.history ? sim.eventsOf(ui.replay != null ? sim.dayOf(ui.replay) : sim.dayOf()).filter(function (e) { return e.key && e.x != null; }).slice(-36) : [];
    while (evDots.length < want.length) { var d = document.createElement('i'); d.className = 'wd-evd'; d.addEventListener('click', function () { toast(this.dataset.t); }); $('wd-marks').appendChild(d); evDots.push(d); }
    evDots.forEach(function (d, k) { var e = want[k]; if (!e) { d.style.display = 'none'; return; } var s2 = V.project(e.x, 1.5, e.z); if (!s2.visible) { d.style.display = 'none'; return; } d.style.display = ''; d.style.setProperty('--k', TYH[e.ty]); d.style.transform = 'translate3d(' + s2.x.toFixed(1) + 'px,' + s2.y.toFixed(1) + 'px,0)'; d.dataset.t = sim.fmt(e.t) + ' ' + e.text; });
  }
  function onTap(p) { var best = city.nearestPoi(p.x, p.z, Math.max(46, V.pose().dist * 0.06)); if (best) openPoi(best.id); else toast(city.districtAt(p.x, p.z)); }

  // ---------- 地點卡 ----------
  function openPoi(id) {
    var p = city.poi[id]; if (!p) return; var open = sim.openAt(p, S.t, 1), cr = sim.crowd(p, S.t), c = sim.char(ui.sel), w = wxNow(), here = S.chars.filter(function (x) { return x.at === id; });
    var hrs = p.h ? sim.fmt(p.h[0] * 60) + '–' + sim.fmt((p.h[1] % 24) * 60) : '全天', acts = TX.ACTS[p.k] || TX.ACTS._shop, tv = sim.travel(sim.party(c.p) && sim.party(c.p).node != null ? sim.party(c.p).node : p.door, id);
    pop('<h2>' + esc(p.n) + '<small>' + esc(p.en || TX.KIND[p.k] || '') + '</small></h2><div class="sub"><i>' + esc(city.def.name + ' · ' + p.district) + '</i><i>' + esc(TX.KIND[p.k] || '') + '</i><i class="' + (open ? 'ok' : 'no') + '">' + (open ? '開放中' : '已打烊') + ' ' + hrs + '</i><i>' + esc((TX.WX[w.k] || '') + ' · ' + (TX.WIND[w.windLv] || '')) + '</i><i>模擬人流：' + (cr > 0.66 ? '多' : cr > 0.33 ? '適中' : '少') + '</i>' + (p.c ? '<i>約 ' + city.def.currency + p.c + '</i>' : '') + '</div>' +
      (p.desc ? '<p>' + esc(p.desc) + '</p>' : '') + '<div class="wd-h" style="margin-top:12px">可以做的事</div><div class="wd-chips">' + acts.map(function (a) { return '<span>' + esc(a) + '</span>'; }).join('') + '</div>' +
      (here.length ? '<div class="wd-here">目前停留：' + here.map(function (x) { return '<span class="av">' + face(x) + '</span>'; }).join('') + esc(here.map(function (x) { return x.name; }).join('、')) + '</div>' : '') + fwRow(id) +
      '<div class="wd-btns"><button class="wd-btn" data-fly type="button">' + ico('pin') + '看這裡</button>' + (p.k === 'metro' || p.k === 'pier' ? '' : '<button class="wd-btn pri" data-go type="button"' + (c.at === id ? ' disabled' : '') + '>讓' + esc(c.name) + '去' + (tv.min < 200 ? '（約 ' + Math.round(tv.min) + ' 分）' : '') + '</button>') + '</div>', {}, function (b) {
      if (b.hasAttribute('data-fw')) { closePop(); ui.mode = 'free'; syncCtl(); if (!V.fireworks().on) V.fireworks(45); var sh = city.show, tp = city.poi.themepark.pos; V.flyTo(sh.x, sh.z, 300, null, 66, 1.43, Math.atan2(tp[0] - sh.x, tp[1] - sh.z)); }   // 鏡頭飛到圓環廣場那一側、壓低抬頭看城堡上空；還沒到八點就先放 45 秒
      else if (b.hasAttribute('data-fly')) { closePop(); ui.mode = 'free'; syncCtl(); V.flyTo(p.pos[0], p.pos[1], Math.max(180, Math.min(1000, p.top * 2.7)), null, p.top > 60 ? Math.min(p.top * 0.45, 190) : 0); }
      else if (b.hasAttribute('data-go')) { closePop(); exitReplay(); sim.sendTo(c.id, id); toast('已經告訴' + c.name + '了，' + (sim.party(c.p).mode === 'act' ? '手上的事做完就會過去' : '馬上出發')); }
    });
  }

  /* 樂園的煙火：地點卡上寫今晚幾點放、還有多久；天黑之後可以先看一段（還沒到八點也能看） */
  function fwRow(id) {
    if (id !== 'themepark' || !city.show || !V.fireworks) return ''; var f = V.fireworks(), m = ((S.t % 1440) + 1440) % 1440, a = f.h0 * 60, b = f.h1 * 60, w = wxNow(), dark = V.state && V.state.night > 0.5;
    var st = f.on ? '正在施放' : w.rain > 0.5 ? '今晚下雨，停放' : m < a ? '還有 ' + (a - m >= 60 ? Math.floor((a - m) / 60) + ' 小時 ' : '') + Math.round((a - m) % 60) + ' 分' : m < b ? '正在施放' : '今晚放完了，明晚再來';
    return '<div class="wd-fw"><b>煙火</b><span>每晚 ' + sim.fmt(a) + '–' + sim.fmt(b) + '，從雲雀堡後面升空　·　' + st + '</span>' + (dark || f.on ? '<button class="wd-btn" data-fw type="button">' + (f.on ? '去看煙火' : '先看一段') + '</button>' : '<i>天黑以後可以先看一段</i>') + '</div>';
  }

  // ---------- 點餐（可以接手） ----------
  function showOrderChip(P) { ui.order = { pid: P.id, until: P.se, poi: P.ord.poi }; var e = $('wd-order'); e.innerHTML = ico('eat') + '<span>' + esc(sim.char(ui.sel).name) + '正在看' + esc(poiName(P.ord.poi)) + '的菜單</span><b>幫忙點餐</b>'; e.classList.add('on'); }
  function hideOrderChip() { ui.order = null; $('wd-order').classList.remove('on'); }
  $('wd-order').addEventListener('click', function () {
    var o = ui.order, P = o && sim.party(o.pid); if (!P || !P.ord) { hideOrderChip(); return; }
    var p = city.poi[o.poi], menu = sim.menuOf(p), c = sim.char(ui.sel), qty = menu.map(function () { return 0; }); (P.ord.picks[c.id] || []).forEach(function (i) { qty[i] = 1; });
    ui.hold = true;
    function draw() {
      var tot = 0; qty.forEach(function (q, i) { tot += q * menu[i][1]; });
      pop('<h2>' + esc(p.short || p.n) + '<small>' + esc(c.name) + ' 的點餐 · 虛擬貨幣</small></h2>' + menu.map(function (it, i) { return '<div class="wd-menu-row"><span class="t">' + esc(it[0]) + '</span><span class="p">' + city.def.currency + it[1] + '</span><button type="button" data-i="' + i + '" data-d="-1" aria-label="減少">−</button><b>' + qty[i] + '</b><button type="button" data-i="' + i + '" data-d="1" aria-label="增加">+</button></div>'; }).join('') +
        '<div class="wd-btns"><button class="wd-btn" data-x type="button">讓' + esc(c.name) + '自己點</button><button class="wd-btn pri" data-ok type="button"' + (tot ? '' : ' disabled') + '>送出 ' + city.def.currency + tot + '</button></div>', { lock: true }, function (b) {
        if (b.dataset.i != null) { var i = +b.dataset.i, n = qty.reduce(function (a, x) { return a + x; }, 0); if (+b.dataset.d > 0 && n >= 3) { toast('最多點三樣'); return; } qty[i] = Math.max(0, Math.min(2, qty[i] + +b.dataset.d)); draw(); return; }
        if (b.hasAttribute('data-ok')) { var pk = []; qty.forEach(function (q, i) { for (var k = 0; k < q; k++) pk.push(i); }); sim.setOrder(P.id, c.id, pk); toast('點好了'); }
        ui.hold = false; hideOrderChip(); closePop();
      });
    }
    draw();
  });

  // ---------- 區域地圖：換城市 ----------
  function readyNames() { var o = []; D.WORLD.forEach(function (r) { r.cities.forEach(function (c) { if (c.ready && D.cities[c.id]) o.push(c.name); }); }); return o; }
  /* 區域地圖（企劃的 LEVEL 02）：只畫海岸線和幾條大河當底圖，城市照經緯度落點。建好的城市可以點；還沒建的標「製作中」、點了沒有反應。
     底圖資料在 wander-data.js 的 WORLD[區域].map（view＝經緯度範圍、land／isles＝陸地輪廓、rivers＝河） */
  function openRegion(rid) {
    var R = D.WORLD.filter(function (r) { return r.id === rid; })[0]; if (!R || !R.map) return;
    var m = R.map, v = m.view, kx = Math.cos((v[2] + v[3]) / 2 * Math.PI / 180), Wd = (v[1] - v[0]) * kx * 10, Ht = (v[3] - v[2]) * 10;
    function X(lon) { return ((lon - v[0]) * kx * 10).toFixed(1); } function Y(lat) { return ((v[3] - lat) * 10).toFixed(1); }
    function path(pts, close) { return 'M' + pts.map(function (p) { return X(p[0]) + ' ' + Y(p[1]); }).join('L') + (close ? 'Z' : ''); }
    var svg = '<svg viewBox="0 0 ' + Wd.toFixed(0) + ' ' + Ht.toFixed(0) + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><path class="land" d="' + path(m.land, true) + (m.isles || []).map(function (q) { return path(q, true); }).join('') + '"/>' +
      (m.rivers || []).map(function (q) { return '<path class="river" d="' + path(q, false) + '"/>'; }).join('') + '</svg>';
    var pins = R.cities.filter(function (c) { return c.ll; }).map(function (c) {
      var ok = c.ready && D.cities[c.id], here = c.id === cityId;
      return '<button type="button" class="wd-pin' + (ok ? ' ok' : '') + (here ? ' here' : '') + ' l' + (c.lb || 'r') + '" style="left:' + (X(c.ll[0]) / Wd * 100).toFixed(2) + '%;top:' + (Y(c.ll[1]) / Ht * 100).toFixed(2) + '%"' + (ok && !here ? ' data-city="' + esc(c.id) + '"' : ' data-nocity="' + esc(c.name) + '"') + '><i></i><b>' + esc(c.name) + '</b></button>';
    }).join('');
    var rows = R.cities.map(function (c) {
      var ok = c.ready && D.cities[c.id], here = c.id === cityId, has = false; try { has = ok && !!localStorage.getItem(c.id === 'shanghai' ? 'warmth.wander.v1' : 'warmth.wander.v1.' + c.id); } catch (e) { /* 略過 */ }
      var inner = '<span class="t">' + esc(c.name) + (c.tag ? '<small>' + esc(c.tag) + '</small>' : '') + '</span><em' + (ok ? ' class="go"' : '') + '>' + (here ? '現在在這裡' : ok ? (has ? '接著上次 ›' : '出發 ›') : '製作中') + '</em>';
      return ok && !here ? '<button type="button" class="wd-opt" data-city="' + esc(c.id) + '">' + inner + '</button>' : '<div class="wd-opt' + (ok ? '' : ' wip') + '">' + inner + '</div>';
    }).join('');
    pop('<h2>' + esc(R.name) + '<small>選一座城市</small></h2><div class="wd-map">' + svg + pins + '</div><p class="wd-hint">底圖只有海岸線和幾條大河。亮著的點是已經建好的城市，其餘標「製作中」。</p>' + rows +
      '<p class="wd-hint" style="margin-top:8px">每座城市是各自獨立的一趟旅行。換城市的時候，現在這一趟會先存起來，之後回來可以接著看。</p><div class="wd-btns"><button class="wd-btn pri" data-x type="button">好</button></div>', {}, function (b) {
      if (b.dataset.city) { goCity(b.dataset.city); return; }
      if (b.dataset.nocity) { toast(b.classList.contains('here') ? '現在就在' + b.dataset.nocity : b.dataset.nocity + '還在製作中'); return; }
      closePop();
    });
  }
  function goCity(id) {
    var def = D.cities[id]; if (!def || id === cityId) return;
    var has = false; try { has = !!localStorage.getItem(id === 'shanghai' ? 'warmth.wander.v1' : 'warmth.wander.v1.' + id); } catch (e) { /* 略過 */ }
    pop('<h2>去' + esc(def.name) + '？<small>' + esc(CDEF.en) + ' → ' + esc(def.en) + '</small></h2><p>' + esc(CDEF.name) + '這一趟會先存起來。' + (has ? esc(def.name) + '上次的旅行還在，會從離開的地方接著看。' : '到' + esc(def.name) + '是一趟新的旅行：同一群旅人，從收行李、去機場開始。') + '</p><div class="wd-btns"><button class="wd-btn" data-no type="button">先不要</button><button class="wd-btn pri" data-yes type="button">出發</button></div>', { mid: true }, function (b) {
      if (!b.hasAttribute('data-yes')) { closePop(); return; }
      save(); try { localStorage.setItem(CKEY, id); } catch (e) { toast('這台裝置存不了設定，換不了城市'); return; }
      location.reload();   // 這一頁重新載入就會照新的城市搭起來（離開時再存一次也是存在原本那座城市的存檔裡，不影響）
    });
  }

  // ---------- 相機 ----------
  var camS = { fl: 35, ev: 0, f: 'natural', back: 'follow' };
  function fovOf(fl) { return 2 * Math.atan(12 / fl) * 180 / Math.PI * 1.25; }
  function openCam() { if (!V) return; camS.back = ui.mode === 'city' || ui.mode === 'free' ? ui.mode : ui.mode; if (ui.mode !== 'street') { ui.mode = 'street'; var c = sim.char(ui.sel); V.focus(c.x, c.y, c.z); V.setMode('street', { ms: 900 }); } syncCtl(); root.classList.add('cam'); $('wd-cam').classList.add('on'); $('wd-sheet').style.display = 'none'; $('wd-cams').style.display = 'none'; setTimeout(function () { V.lens(fovOf(camS.fl)); }, 950); V.ev(camS.ev); $('wd-stage').querySelector('canvas').style.filter = FILT[camS.f]; }
  function closeCam() { root.classList.remove('cam'); $('wd-cam').classList.remove('on'); $('wd-sheet').style.display = ''; $('wd-cams').style.display = ''; V.ev(0); $('wd-stage').querySelector('canvas').style.filter = ''; V.setMode(ui.mode, { ms: 700 }); }
  $('wd-fl').addEventListener('input', function () { camS.fl = +this.value; $('wd-flv').textContent = camS.fl + ' mm'; V.lens(fovOf(camS.fl)); });
  $('wd-ev').addEventListener('input', function () { camS.ev = +this.value / 10; $('wd-evv').textContent = (camS.ev > 0 ? '+' : '') + camS.ev.toFixed(1) + ' EV'; V.ev(camS.ev); });
  $('wd-filt').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; camS.f = b.dataset.f; [].forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); }); $('wd-stage').querySelector('canvas').style.filter = FILT[camS.f]; });
  $('wd-cam').querySelector('.x').addEventListener('click', closeCam);
  $('wd-cam').querySelector('.shut').addEventListener('click', function () {
    var fr = $('wd-cam').querySelector('.frame'), url = V.shoot({ x: fr.offsetLeft, y: fr.offsetTop, w: fr.offsetWidth, h: fr.offsetHeight }, 1.6), c = sim.char(ui.sel); if (!url) { toast('這張沒拍成，再試一次'); return; }
    var fl = $('wd-flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
    shots.unshift({ url: url, t: S.t, d: sim.dayOf(), f: camS.f, cap: (c.at ? poiName(c.at) : city.districtAt(c.x, c.z)) + ' · ' + camS.fl + 'mm' }); shots = shots.slice(0, 10);
    try { localStorage.setItem(LSS, JSON.stringify(shots)); } catch (e) { shots = shots.slice(0, 4); try { localStorage.setItem(LSS, JSON.stringify(shots)); } catch (e2) { /* 略過 */ } }
    toast('拍好了，收在「回憶」的相簿裡');
  });

  // ---------- 相簿裡的照片：照當時的位置與天光真的拍一張 ----------
  var exposing = false, cacheOrder = [], photoTimer = 0;
  function photoURL(ph) {
    if (photoCache[ph.id]) return photoCache[ph.id];
    if (!V || ph.kind === 'food' || exposing) return '';
    // A still uses the stored camera and daylight. Neither of its render
    // passes is a live clock tick or a reason to replace the journal DOM.
    exposing = true;
    try {
      var url = V.snap({ pos: ph.pos, look: ph.look, fov: ph.fov, w: 400, h: 300, q: 0.78 }, ph.env);
      if (url) {
        photoCache[ph.id] = url;
        cacheOrder.push(ph.id);
        if (cacheOrder.length > 72) delete photoCache[cacheOrder.shift()];
      }
      return url;
    } finally { exposing = false; }
  }
  function fillPhoto(el, url) {
    if (!el || !url) return;
    el.textContent = '';
    el.style.backgroundImage = 'url(' + url + ')';
  }
  function pumpPhotos() {
    photoTimer = 0;
    while (photoQ.length) {
      var it = photoQ.shift();
      if (!it.el.isConnected) continue;
      if (!readVisible || document.hidden) { photoQ.unshift(it); return; }
      try { fillPhoto(it.el, photoURL(it.ph)); } catch (_) { it.el.textContent = '點按重試'; }
      break;
    }
    if (photoQ.length) photoTimer = setTimeout(pumpPhotos, 80);
  }
  function queuePhoto(el, ph) {
    if (photoCache[ph.id]) return fillPhoto(el, photoCache[ph.id]);
    if (reading) {
      el.textContent = '點按看照片';
      el.style.cssText += ';display:grid;place-items:center;color:#425269;font:500 13px system-ui';
      return;
    }
    photoQ.push({ el: el, ph: ph });
    if (!photoTimer) photoTimer = setTimeout(pumpPhotos, 80);
  }
  function viewPhoto(url, f, cap, time) { var v = $('wd-viewer'); v.innerHTML = '<figure><img src="' + url + '" alt="" style="filter:' + (FILT[f] || 'none') + '"><figcaption><b>' + esc(time) + '</b>' + esc(cap) + '</figcaption></figure>'; v.classList.add('on'); v.onclick = function () { v.classList.remove('on'); v.innerHTML = ''; }; }

  // ---------- 分頁 ----------
  function openTab(t) { ui.tab = ui.tab === t ? null : t; if (ui.tab) { ui.day = ui.replay != null ? sim.dayOf(ui.replay) : sim.dayOf(); } syncCtl(); renderTab(); }
  // Reaching back to the exposed map resumes the camera before its controls run.
  function returnToMap() { if (reading) openTab('mem'); }
  $('wd-stage').addEventListener('pointerdown', returnToMap, true);
  $('wd-stage').addEventListener('wheel', returnToMap, {capture:true, passive:true});
  $('wd-tabs').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) openTab(b.dataset.t); });
  $('wd-card').addEventListener('click', function () { openTab('bag'); });
  function head(title, extra) { return '<div class="wd-ph"><h2>' + title + '</h2><span class="sp"></span>' + (extra || '') + '<button class="x" type="button" data-close aria-label="收起">' + ico('x') + '</button></div>'; }
  function pager() { var lo = S.events.length && S.events[0].d < 0 ? -1 : 0, hi = sim.dayOf(); return '<div class="wd-pg"><button type="button" data-day="-1"' + (ui.day <= lo ? ' disabled' : '') + ' aria-label="前一天">' + ico('left') + '</button><b>' + dayName(ui.day) + '</b><button type="button" data-day="1"' + (ui.day >= hi ? ' disabled' : '') + ' aria-label="後一天">' + ico('right') + '</button></div>'; }
  function whoSeg() { return '<div class="wd-seg wk-cap-soft" data-wk-capsule="wd-who"><button type="button" data-who=""' + (ui.who ? '' : ' class="on"') + '>全部</button>' + S.chars.map(function (c) { return '<button type="button" data-who="' + esc(c.id) + '"' + (ui.who === c.id ? ' class="on"' : '') + '><span class="av">' + face(c) + '</span>' + esc(c.name) + '</button>'; }).join('') + '</div>'; }
  function evHTML(e) {
    var by = e.q ? sim.char(e.q.by) : null, ph = e.photo != null ? S.photos.filter(function (p) { return p.id === e.photo; })[0] : null;
    return '<button type="button" class="wd-ev' + (e.key ? ' key' : '') + '" data-ev="' + e.id + '" style="--k:' + TYC[e.ty] + '"><time>' + sim.fmt(e.t) + '</time><p>' + esc(e.text) + '</p>' + (e.q && by ? '<q style="--qc:color-mix(in srgb,' + esc(by.color) + ' 72%,var(--ink))">' + esc(by.name) + '「' + esc(e.q.text) + '」</q>' : '') + (e.poi && city.poi[e.poi] ? '<small>' + esc(poiName(e.poi)) + ' · ' + TX.TYPE[e.ty] + '</small>' : '<small>' + TX.TYPE[e.ty] + '</small>') + (ph && ph.kind !== 'food' ? '<i class="ph" data-ph="' + ph.id + '" style="filter:' + FILT[ph.filter] + '"></i>' : '') + '</button>';
  }
  function appendEv(e) { var b = $('wd-panel').querySelector('.wd-body'); if (!b || (ui.who && e.who.indexOf(ui.who) < 0)) return; var em = b.querySelector('.wd-empty'); if (em) em.remove(); b.insertAdjacentHTML('afterbegin', evHTML(e)); hookPhotos(b.firstChild); }
  function hookPhotos(scope) { [].forEach.call(scope.querySelectorAll ? scope.querySelectorAll('[data-ph]') : [], function (el) { var ph = S.photos.filter(function (p) { return p.id === +el.dataset.ph; })[0]; if (ph) queuePhoto(el, ph); }); if (scope.dataset && scope.dataset.ph) { var p2 = S.photos.filter(function (p) { return p.id === +scope.dataset.ph; })[0]; if (p2) queuePhoto(scope, p2); } }
  function renderTab() {
    clearTimeout(photoTimer);
    photoTimer = 0;
    photoQ.length = 0;
    var P = $('wd-panel'); if (!ui.tab) { P.innerHTML = ''; return; }
    var c = sim.char(ui.sel), h = '';
    if (ui.tab === 'line') {
      var ev = sim.eventsOf(ui.day, ui.who || null).slice().reverse();
      h = head('時間線', pager()) + whoSeg() + '<div class="wd-body">' + (ev.length ? ev.slice(0, 260).map(evHTML).join('') : '<div class="wd-empty">這一天還沒有事件。</div>') + '</div>';
    } else if (ui.tab === 'mem') {
      h = head('回憶', '') + '<div class="wd-seg wk-cap-soft" data-wk-capsule="wd-mem">' + [['album', '相簿'], ['journal', '手帳'], ['fav', '收藏的地點'], ['card', '明信片']].map(function (s) { return '<button type="button" data-sub="' + s[0] + '"' + (ui.sub === s[0] ? ' class="on"' : '') + '>' + s[1] + '</button>'; }).join('') + '</div><div class="wd-body">' + memHTML() + '</div>';
    } else if (ui.tab === 'plan') h = head('行程', '') + '<div class="wd-body">' + planHTML() + '</div>';
    else h = head(esc(c.name) + '的背包', '') + '<div class="wd-body">' + bagHTML(c) + '</div>';
    P.innerHTML = h; hookPhotos(P);
  }
  $('wd-panel').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-close')) { ui.tab = null; syncCtl(); renderTab(); return; }
    if (b.dataset.day) { ui.day += +b.dataset.day; renderTab(); return; }
    if (b.dataset.who != null) { ui.who = b.dataset.who || null; renderTab(); return; }
    if (b.dataset.sub) { ui.sub = b.dataset.sub; renderTab(); return; }
    if (b.dataset.ev) { var ev = S.events.filter(function (x) { return x.id === +b.dataset.ev; })[0]; if (!ev) return; if (e.target.dataset.ph) { var ph = S.photos.filter(function (p) { return p.id === +e.target.dataset.ph; })[0]; if (ph) { var u = photoURL(ph); if (u) viewPhoto(u, ph.filter, ph.cap, dayName(ph.d) + ' ' + sim.fmt(ph.t)); } return; }
      if (ev.d < sim.dayOf() - 1 || ev.d < 0) { toast('這一天的路線已經收進手帳，沒辦法回放了'); return; } ui.tab = null; syncCtl(); renderTab(); if (ev.who.indexOf(ui.sel) < 0) ui.sel = ev.who[0]; ui.replay = Math.min(ev.t, S.t - 1.01); ui.cardSig = ''; ui.mode = 'follow'; syncCtl(); pushEnv(true); hud(true); var p = sim.posAt(ui.sel, ui.replay); if (p) { V.focus(p[0], p[3] || 0.15, p[1]); V.setMode('follow', { ms: 900 }); } toast(sim.fmt(ev.t) + ' ' + ev.text); return; }
    if (b.dataset.pid) { var ph2 = S.photos.filter(function (p) { return p.id === +b.dataset.pid; })[0]; if (ph2 && ph2.kind !== 'food') { var u2;
      try { u2 = photoURL(ph2); } catch (_) { u2 = ''; }
      if (!u2) { toast('照片沒有載入，請再試一次'); return; }
      fillPhoto(b.querySelector('[data-ph]'), u2);
      viewPhoto(u2, ph2.filter, ph2.cap + ' · ' + sim.char(ph2.by).name + '拍的', dayName(ph2.d) + ' ' + sim.fmt(ph2.t)); } return; }
    if (b.dataset.shot) { var s = shots[+b.dataset.shot]; if (s) viewPhoto(s.url, s.f, s.cap + ' · 你拍的', dayName(s.d) + ' ' + sim.fmt(s.t)); return; }
    if (b.dataset.poi) { openPoi(b.dataset.poi); return; }
    if (b.dataset.jd) { ui.jd = +b.dataset.jd; renderTab(); return; }
    if (b.dataset.keep != null) { keepDay(+b.dataset.keep); return; }
    if (b.hasAttribute('data-seetrip')) { save(); W.go('Travel'); return; }
  });
  function memHTML() {
    if (ui.sub === 'album') {
      var ph = S.photos.slice().reverse().slice(0, 60), h = '';
      if (!ph.length && !shots.length) return '<div class="wd-empty">還沒有照片。<br>旅人看到喜歡的風景會自己拍；你也可以按右邊的「拍照」。</div>';
      h += shots.map(function (s, i) { return '<button type="button" class="wd-pc" data-shot="' + i + '"><i class="im" style="background-image:url(' + s.url + ');filter:' + FILT[s.f] + ';aspect-ratio:5/6"></i><span><b>' + sim.fmt(s.t) + '</b>' + esc(s.cap) + ' · 你拍的</span></button>'; }).join('');
      h += ph.map(function (p) { var by = sim.char(p.by); return '<button type="button" class="wd-pc" data-pid="' + p.id + '">' + (p.kind === 'food' ? '<i class="im food">' + esc(p.cap.split('・')[0]) + '</i>' : '<i class="im" data-ph="' + p.id + '" style="filter:' + FILT[p.filter] + '"></i>') + '<span><b>' + sim.fmt(p.t) + '</b>' + esc(p.kind === 'food' ? (p.cap.split('・')[1] || '') + ' 的餐點照' : p.cap) + ' · ' + esc(by ? by.name : '') + '</span></button>'; }).join('');
      return '<p class="wd-hint">旅人的照片是照他們當時站的位置與天光，從 3D 城市裡拍出來的；餐點沒有模型，所以只留一張字卡。</p><div class="wd-grid">' + h + '</div>';
    }
    if (ui.sub === 'journal') return journalHTML();
    if (ui.sub === 'fav') {
      var seen = {}, rows = []; S.chars.forEach(function (c) { Object.keys(c.fav).forEach(function (id) { if (c.fav[id] >= 4.5) { (seen[id] = seen[id] || []).push(c); } }); });
      Object.keys(seen).forEach(function (id) { var p = city.poi[id]; rows.push('<button type="button" class="wd-row" data-poi="' + id + '"><i class="dot" style="--k:var(--c-eat)"></i><div class="t">' + esc(p.n) + '<small>' + esc(p.district + ' · ' + (TX.KIND[p.k] || '')) + '</small></div><div class="r">' + seen[id].map(function (c) { return esc(c.name); }).join('、') + '</div></button>'); });
      return rows.length ? rows.join('') : '<div class="wd-empty">還沒有收藏的地點。<br>吃到 4.5 顆星以上的店，旅人會自己記下來，下次可能再去。</div>';
    }
    return S.sent.length ? S.sent.slice().reverse().map(function (x) { var c = sim.char(x.by); return '<div class="wd-j" style="--tape:' + esc(c.color) + ';margin:12px 4px 18px"><div class="meta">' + dayName(x.d) + ' ' + sim.fmt(x.t) + ' · 已寄出</div><p>' + esc(x.text || '今天走了很多路。') + '</p><p style="text-align:right">—— ' + esc(c.name) + '</p></div>'; }).join('') : '<div class="wd-empty">還沒有寄出的明信片。<br>買了明信片的人，晚上回民宿會寫，隔天經過郵局時寄出。</div>';
  }
  function journalHTML() {
    var today = sim.dayOf(), d = ui.jd == null ? today : Math.min(today, ui.jd), j = S.journal[d], dt = sim.dateOf(d), live = d === today;
    var seg = '<div class="wd-seg wk-cap-soft" data-wk-capsule="wd-day">'; for (var k = today; k >= Math.max(0, today - 9); k--) seg += '<button type="button" data-jd="' + k + '"' + (k === d ? ' class="on"' : '') + '>' + dayName(k) + '</button>'; seg += '</div>';
    var dist = 0, spend = 0, places = [], n = 0, photos = 0;
    if (j) { dist = j.dist; spend = j.spend; places = j.places; n = j.n; photos = j.photos; }
    else { S.chars.forEach(function (c) { dist += c.dayDist; spend += c.daySpend; }); sim.eventsOf(d).forEach(function (e) { n++; if (e.photo != null) photos++; if (e.poi && e.key && e.ty === 'explore' && places.indexOf(e.poi) < 0) places.push(e.poi); }); }
    var meals = S.meals.filter(function (m) { return m.d === d; }).sort(function (a, b) { return b.r - a.r; }).slice(0, 4), buys = S.receipts.filter(function (r) { return r.d === d && r.k === 'buy'; });
    var map = routeSVG(d === today ? S.tracks : (d === today - 1 ? S.prevTracks : null));
    var diary = S.chars.map(function (c) { var txt = j && j.by[c.id] ? j.by[c.id].diary : sim.diary(c, d); return '<p><i class="who" style="background:' + esc(c.color) + '"></i><b>' + esc(c.name) + '</b>　' + esc(txt) + '</p>'; }).join('');
    return seg + '<div class="wd-j" style="margin:10px 2px 6px"><h3>' + dayName(d) + '　' + (dt.getMonth() + 1) + ' 月 ' + dt.getDate() + ' 日 ' + wkd(dt) + '</h3><div class="meta">' + esc(city.def.name) + ' · ' + (live ? '進行中' : (TX.WX[(j && j.wx[0]) || 'clear'] || '')) + '</div>' + map +
      '<div class="nums"><div><b>' + (dist / 1000).toFixed(1) + '</b>公里</div><div><b>' + places.length + '</b>個地方</div><div><b>' + photos + '</b>張照片</div><div><b>' + Math.round(spend) + '</b>花費 ' + city.def.currency + '</div></div>' +
      (places.length ? '<p><b>路線</b>　' + places.map(poiName).map(esc).join(' → ') + '</p>' : '') +
      (meals.length ? '<p><b>餐桌</b>　' + meals.map(function (m) { return esc(poiName(m.poi) + '的' + m.item + ' ' + m.r + '★'); }).join('、') + '</p>' : '') +
      (buys.length ? '<p><b>帶回來的</b>　' + buys.map(function (r) { return esc(r.n); }).join('、') + '</p>' : '') + diary + '</div>' + keepHTML(d, live) + '<p class="wd-hint" style="margin-top:10px">手帳是照當天真的發生過的事件整理的。封面、貼紙與排版還在製作中。</p>';
  }
  /* 收進遊記：複製到「旅行 → 遊記」（os/travel/from-wander.mjs）。只複製文字與照片，不寫角色記憶；重新開始也還在 */
  var keeper = null, keeping = false;
  function dayAt(d) { return S.journal[d] && S.journal[d].date || sim.dateOf(d).getTime(); }
  function keepHTML(d, live) {
    if (!W || !W.live) return '';
    if (live) return '<p class="wd-hint" style="margin-top:10px">這一天過完，就能把手帳收進「旅行」的遊記。</p>';
    if (!keeper) { import('./travel/from-wander.mjs').then(function (m) { keeper = m; if (ui.tab === 'mem' && ui.sub === 'journal') renderTab(); }).catch(function () { /* 沒載到就不顯示按鈕 */ }); return ''; }
    var on = keeper.kept(cityId, dayAt(d), S.chars.map(function (c) { return c.id; }));
    return '<div class="wd-btns" style="margin-top:10px"><button type="button" class="wd-btn' + (on ? '' : ' pri') + '" ' + (on ? 'data-seetrip' : 'data-keep="' + d + '"') + (keeping ? ' disabled' : '') + '>' + (keeping ? '收進去中…' : on ? '已收進遊記，去看看' : '收進遊記') + '</button></div>';
  }
  function keepDraw() { var b = $('wd-panel').querySelector('.wd-body'), y = b ? b.scrollTop : 0; renderTab(); b = $('wd-panel').querySelector('.wd-body'); if (b) b.scrollTop = y; }   // 重畫後留在原來的位置
  async function keepDay(d) {
    if (keeping || !keeper || !W.isCurrentProfile()) return;
    var owner = W.draftOwner(), date = dayAt(d), photos = [];
    var revoked = false;
    var off = W.onOwnerChange(function () { revoked = true; });
    function current() { return !revoked && W.isCurrentProfile() && W.draftOwner() === owner; }
    keeping = true;
    try {
      keepDraw();
      var j = S.journal[d], ev = sim.eventsOf(d), people = S.chars.map(function (c) {
        var mine = ev.filter(function (e) { return e.who.indexOf(c.id) >= 0 && e.poi && city.poi[e.poi]; }), shot = mine.filter(function (e) { var p = e.photo != null && S.photos.filter(function (x) { return x.id === e.photo; })[0]; return p && p.by === c.id && p.kind !== 'food'; }).slice(0, 4);
        return { who: { id: c.id, name: c.name }, diary: j && j.by[c.id] ? j.by[c.id].diary : sim.diary(c, d), events: (shot.length ? shot : mine.filter(function (e) { return e.key; })).slice(0, 5).map(function (e) {
          var p = e.photo != null ? S.photos.filter(function (x) { return x.id === e.photo; })[0] : null;
          var line = { h: Math.floor(((e.t % 1440) + 1440) % 1440 / 60), place: poiName(e.poi), text: e.text + (e.q && e.q.by === c.id ? '「' + e.q.text + '」' : ''), photo: '' };
          if (p && p.by === c.id && p.kind !== 'food') photos.push({ line: line, ph: p });
          return line;
        }) };
      });
      // Yield after painting the busy state and between captures. The day,
      // people and requested photos are fixed, even if another tab opens.
      for (var i = 0; i < photos.length; i++) {
        await new Promise(function (resolve) { setTimeout(resolve, 36); });
        if (!current() || !readVisible || document.hidden) throw Error('cancelled');
        var shot = photos[i];
        shot.line.photo = photoURL(shot.ph);
        if (!shot.line.photo) throw Error('no_photo');
      }
      if (!current()) return;
      var r = await keeper.keep({ id: cityId, name: CDEF.name, en: String(CDEF.en).toLowerCase().replace(/\b[a-z]/g, function (x) { return x.toUpperCase(); }), country: CDEF.country, lat: CDEF.lat, lng: CDEF.lng }, date, people, current);
      if (current()) toast(!r.added ? '這一天已收進遊記' : r.missed ? '已收進遊記，有 ' + r.missed + ' 張照片未附上' : '收進「旅行」的遊記了');
    } catch (e) {
      if (current()) toast(e && e.why === 'space' ? '遊記沒有存好，已存的照片會保留在相簿。請騰出空間後重試。' :
        e && e.why === 'unreadable' ? e.message : '沒有收進去，等一下再試');
    } finally {
      off();
      keeping = false;
      if (current() && ui.tab === 'mem' && ui.sub === 'journal') keepDraw();
    }
  }
  /* 手帳上的當日路線圖（簡化的平面圖：江、每個人的軌跡） */
  function routeSVG(tracks) {
    if (!tracks) return '';
    var b = city.def.bounds, w = 330, h = 150, sc = Math.min(w / 3600, h / 2000), ox = w / 2 - 100 * sc, oz = h / 2 - 0 * sc, pt = function (x, z) { return (ox + x * sc).toFixed(1) + ',' + (oz + z * sc).toFixed(1); };
    var s = '<svg class="map" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"><polyline points="' + city.river.map(function (p) { return pt(p[0], p[1]); }).join(' ') + '" fill="none" stroke="#B7CBD6" stroke-width="' + (280 * sc).toFixed(1) + '" stroke-linejoin="round"/>';
    S.chars.forEach(function (c) { var tk = tracks[c.id] || []; if (tk.length < 2) return; var step = Math.max(1, Math.floor(tk.length / 220)), pts = []; for (var i = 0; i < tk.length; i += step) pts.push(pt(tk[i][0], tk[i][1])); pts.push(pt(tk[tk.length - 1][0], tk[tk.length - 1][1])); s += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + esc(c.color) + '" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" opacity=".9"/>'; var l = tk[tk.length - 1]; s += '<circle cx="' + (ox + l[0] * sc).toFixed(1) + '" cy="' + (oz + l[1] * sc).toFixed(1) + '" r="3" fill="' + esc(c.color) + '" stroke="#fff" stroke-width="1"/>'; });
    var inn = city.poi.inn.pos; s += '<circle cx="' + (ox + inn[0] * sc).toFixed(1) + '" cy="' + (oz + inn[1] * sc).toFixed(1) + '" r="2.4" fill="#fff" stroke="#8A94A2" stroke-width="1"/></svg>';
    return s;
  }
  function planHTML() {
    var pl = S.plan, t = S.t, d = sim.dayOf(), h = '<div class="wd-h">今天的天氣</div><div class="wd-wx">', now = Math.floor((t % 1440) / 180);
    for (var i = 2; i < 8; i++) { var w = sim.weather(d * 1440 + i * 180 + 90); h += '<div class="' + (i === now ? 'now' : '') + '"><b>' + (i * 3 < 10 ? '0' : '') + i * 3 + ':00</b>' + (TX.WX[w.k] || '') + '<br>' + w.temp + '°</div>'; }
    h += '</div><div class="wd-h">集合點</div>';
    var nm = { lunch: '午餐', sunset: '看黃昏', dinner: '晚餐', night: '夜晚', home: '回民宿' };
    (pl ? pl.an : []).forEach(function (a) { h += '<button type="button" class="wd-an' + (a.done ? ' done' : '') + '" data-poi="' + a.poi + '"><time>' + sim.fmt(a.t) + '</time><b>' + esc(poiName(a.poi)) + '</b><small>' + nm[a.id] + ' · 大家會合' + (a.done ? ' · 已完成' : '') + '</small></button>'; });
    if (pl) h += '<p class="wd-hint" style="margin-top:8px">日出 ' + sim.fmt(pl.rise * 60) + '・日落 ' + sim.fmt(pl.sunset * 60) + '。集合點之間每個人照自己的心情行動；點地圖上的地點可以指定某個人過去。</p>';
    h += '<div class="wd-h">現在</div>';
    S.chars.forEach(function (c) { var mv = sim.nextMoves(c.id); h += '<div class="wd-row"><span class="av" style="width:30px;height:30px;flex:none">' + face(c) + '</span><div class="t">' + esc(where(c)) + '<small>' + (mv.length ? '接下來可能：' + esc(mv.slice(0, 2).join('、')) : esc(c.act || '')) + '</small></div></div>'; });
    var stops = []; sim.eventsOf(d).forEach(function (e) { if (e.key && e.ty === 'explore' && e.poi && e.who.indexOf(ui.sel) >= 0 && stops.indexOf(e.poi) < 0) stops.push(e.poi); });
    if (stops.length) h += '<div class="wd-h">' + esc(sim.char(ui.sel).name) + '今天去過</div><div class="wd-chips">' + stops.map(function (id) { return '<span>' + esc(poiName(id)) + '</span>'; }).join('') + '</div>';
    return h;
  }
  function bagHTML(c) {
    var NL = { energy: '體力', satiety: '飽足感', mood: '心情', explore: '探索慾', social: '社交精力', comfort: '舒適度' }, tone = (TX.TONES[c.tone] || {}).name || '', h = '';
    h += '<div class="wd-bars">' + sim.NEED.map(function (n) { return '<div class="wd-bar" style="--c:' + esc(c.color) + ';--v:' + Math.round(c.needs[n]) + '%"><span>' + NL[n] + '<b>' + Math.round(c.needs[n]) + '</b></span><i></i></div>'; }).join('') + '</div>';
    h += '<div class="wd-stat"><div><b>' + city.def.currency + Math.round(c.money) + '</b>旅費</div><div><b>' + (c.dist / 1000).toFixed(1) + '</b>公里</div><div><b>' + c.places + '</b>個地方</div><div><b>' + c.photos + '</b>張照片</div></div>';
    var grp = { carry: [], keep: [], stub: [] }; c.inv.forEach(function (it) { (it.k === 'ticket' ? grp.stub : it.k === 'souvenir' ? grp.keep : grp.carry).push(it); });
    var row = function (it) { return '<div class="wd-row"><div class="t">' + esc(it.n) + (it.from && city.poi[it.from] ? '<small>' + esc(poiName(it.from)) + '</small>' : '') + '</div><div class="r">' + esc(it.st || '') + '</div></div>'; };
    h += '<div class="wd-h">隨身</div>' + (grp.carry.length ? grp.carry.map(row).join('') : '<div class="wd-empty" style="padding:10px">空的</div>');
    if (grp.keep.length) h += '<div class="wd-h">紀念品</div>' + grp.keep.map(row).join('') + '<p class="wd-hint" style="margin-top:6px">把紀念品擺進餘溫的 3D 房間：製作中。</p>';
    if (grp.stub.length) h += '<div class="wd-h">票根</div>' + grp.stub.map(row).join('');
    var rel = S.chars.filter(function (o) { return o.id !== c.id; }).map(function (o) { var k = c.id < o.id ? c.id + '|' + o.id : o.id + '|' + c.id; return { o: o, v: S.rel[k] || 0 }; }).sort(function (a, b) { return b.v - a.v; });
    if (rel.length) h += '<div class="wd-h">同行</div>' + rel.map(function (r) { return '<div class="wd-row"><span class="av" style="width:28px;height:28px;flex:none">' + face(r.o) + '</span><div class="t">' + esc(r.o.name) + (c.family || r.o.family ? '<span class="wd-tag">家人</span>' : '') + '</div><div class="r">一起做了 ' + Math.round(r.v / 3) + ' 件事</div></div>'; }).join('');
    h += '<div class="wd-h">旅行的樣子</div><div class="wd-chips"><span>口吻：' + esc(tone) + '</span>' + sim.TRAITS.filter(function (t) { return c.traits[t] > 0.62; }).map(function (t) { return '<span>' + { curiosity: '好奇', social: '愛熱鬧', foodie: '愛吃', shopper: '愛買', artsy: '愛看展', stamina: '腳力好', early: '早起', photo: '愛拍照' }[t] + '</span>'; }).join('') + '</div>';
    return h;
  }

  // ---------- 地圖與設定 ----------
  $('wd-menu').addEventListener('click', function () { openMenu(); });
  function openMenu() {
    var LY = [['buildings', '3D 建築', '關掉只留地面與道路'], ['avatars', '角色頭像', ''], ['trails', '旅行軌跡', '今天走過的路'], ['names', '景點名稱', ''], ['shops', '店舖標記', '拉近才會出現'], ['transit', '公共交通', '地鐵線、車站、渡口'], ['weather', '天氣效果', '雨、雪'], ['history', '歷史事件', '今天吃飯、拍照、買東西的位置'], ['crowd', '城市人流', '行人與車']];
    var WIP = ['自然地形', '建築剖面', '未探索區域'], q = (window.Wander3D && window.Wander3D.W3D.quality) || 'auto', fx = V && V.fx ? V.fx : null, fxs = fx ? (fx.setting === 'lite' ? 'on' : fx.setting) : 'off';
    var fxNote = !fx ? '' : fx.state.failed ? '這台裝置開不了後製（' + (fx.state.why === 'no-hdr' ? '不支援 HDR 畫布' : '畫出來是黑的') + '），已經自動關掉。' : fx.setting === 'auto' ? (fx.level === 2 ? '目前：全開。' : fx.level === 1 ? '目前：精簡（沒有景深與銳化）。' : fx.cap < 2 && q !== 'low' ? '目前：關。開著的時候畫面太慢，自動關掉了；想再試可以選「開」。' : '目前：關（低畫質不開）。') : '';
    var h = '<h2>地圖與設定</h2><div class="wd-h" style="margin-top:14px">圖層</div>' + LY.map(function (l) { return '<button type="button" class="wd-opt' + (ui.layers[l[0]] ? ' on' : '') + '" data-ly="' + l[0] + '"><span class="t">' + l[1] + (l[2] ? '<small>' + l[2] + '</small>' : '') + '</span><i class="sw"></i></button>'; }).join('') +
      WIP.map(function (n) { return '<div class="wd-opt wip"><span class="t">' + n + '</span><em>製作中</em></div>'; }).join('') +
      '<div class="wd-h">天氣</div><div class="wd-pick wk-cap-soft" data-wk-capsule="wd-wx">' + [['auto', '交給模擬'], ['clear', '晴'], ['cloudy', '多雲'], ['drizzle', '小雨'], ['rain', '雨'], ['snow', '雪'], ['fog', '霧']].map(function (x) { return '<button type="button" data-wx="' + x[0] + '"' + (ui.wx === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div><p class="wd-hint">指定之後旅人也會照著反應（下雨會撐傘、躲雨）。和現實天氣同步需要接天氣服務，還沒做。</p>' +
      '<div class="wd-h">離開畫面的時候</div><div class="wd-pick wk-cap-soft" data-wk-capsule="wd-away">' + [['real', '跟現實時間一起走'], ['speed', '照目前倍速繼續'], ['pause', '暫停']].map(function (x) { return '<button type="button" data-off="' + x[0] + '"' + (ui.offline === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div><p class="wd-hint">離開時不會佔用裝置。回來才把這段時間一次算完，最多補三天。</p>' +
      '<div class="wd-h">畫質</div><div class="wd-pick wk-cap-soft" data-wk-capsule="wd-q">' + [['auto', '自動'], ['high', '高'], ['mid', '中'], ['low', '低']].map(function (x) { return '<button type="button" data-q="' + x[0] + '"' + (q === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="wd-h">畫面後製</div><div class="wd-pick wk-cap-soft" data-wk-capsule="wd-fx">' + [['auto', '自動'], ['on', '開'], ['off', '關']].map(function (x) { return '<button type="button" data-fx="' + x[0] + '"' + (fxs === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div><p class="wd-hint">環境光遮蔽（牆角、屋簷下、樓與樓之間的陰影）、邊緣受光、夜裡燈光的光暈、遠景的景深、調色。會多吃一些效能；覺得卡就關掉。' + fxNote + '</p>' +
      '<div class="wd-h">' + esc(CDEF.name) + ' ' + (CDEF.admin || []).length + ' 區</div>' + (city.def.admin || []).map(function (a) { return '<div class="wd-opt' + (a[3].length ? '' : ' wip') + '"><span class="t">' + esc(a[0]) + '<small>' + esc(a[1]) + (a[3].length ? '：' + esc(a[3].slice(0, 6).join('、')) + (a[3].length > 6 ? '…' : '') : '') + '</small></span><em>' + (a[3].length ? '已建 ' + a[3].length + ' 處' : '製作中') + '</em></div>'; }).join('') +
      '<p class="wd-hint" style="margin-top:8px">' + esc(CDEF.note || '') + '</p>' +
      '<div class="wd-h">世界</div>' + D.WORLD.map(function (r) {
        var ready = r.cities.filter(function (c) { return c.ready && D.cities[c.id]; }), nm = r.cities.map(function (c) { return c.name; }).join('、');
        if (ready.length && r.map) return '<button type="button" class="wd-opt" data-region="' + esc(r.id) + '"><span class="t">' + esc(r.name) + '<small>' + nm + '</small></span><em class="go">' + ready.map(function (c) { return c.name; }).join('、') + ' 可以去 ›</em></button>';
        return '<div class="wd-opt wip"><span class="t">' + esc(r.name) + '<small>' + nm + '</small></span><em>製作中</em></div>';
      }).join('') +
      '<p class="wd-hint" style="margin-top:8px">目前建好的城市：' + readyNames().join('、') + '。點有城市可以去的地區，可以在地圖上換城市。地球儀、其他城市、建築剖面、環境音、行李與機場的互動、平行世界存檔都還沒做，做好之前不會出現假的按鈕。</p>' +
      '<div class="wd-btns"><button class="wd-btn" data-new type="button">重新開始一趟旅行</button><button class="wd-btn pri" data-x type="button">好</button></div>';
    pop(h, {}, function (b) {
      if (b.dataset.region) { openRegion(b.dataset.region); return; }
      if (b.dataset.ly) { var k = b.dataset.ly; ui.layers[k] = !ui.layers[k]; b.classList.toggle('on', ui.layers[k]); if (V) V.layer(k, ui.layers[k]); if (k === 'trails' && V) S.chars.forEach(function (c) { V.trail(c.id, c.color, sim.track(c.id), c.id === ui.sel); }); return; }
      if (b.dataset.wx) { ui.wx = b.dataset.wx; sim.forceWeather(ui.wx === 'auto' ? null : ui.wx); [].forEach.call(b.parentNode.children, function (x) { x.classList.toggle('on', x === b); }); toast(ui.wx === 'auto' ? '天氣交還給模擬' : '接下來是' + b.textContent); return; }
      if (b.dataset.off) { ui.offline = b.dataset.off; [].forEach.call(b.parentNode.children, function (x) { x.classList.toggle('on', x === b); }); return; }
      if (b.dataset.fx) { if (V && V.fx) V.fx.set(b.dataset.fx); [].forEach.call(b.parentNode.children, function (x) { x.classList.toggle('on', x === b); }); toast(b.dataset.fx === 'off' ? '後製關掉了' : b.dataset.fx === 'on' ? '後製打開了' : '後製交給裝置決定'); return; }
      if (b.dataset.q) { try { window.Wander3D.W3D.quality = b.dataset.q; } catch (e) { /* 略過 */ } [].forEach.call(b.parentNode.children, function (x) { x.classList.toggle('on', x === b); });
        /* 城市的細節量（屋頂設備、路邊的車、燈頭…）是搭城市時決定的：等級換了就存檔、重新搭一次 */
        if (detailOf() !== cityDetail) { toast('畫質已調整，重新搭建場景…'); setTimeout(function () { save(); location.reload(); }, 650); } else toast('畫質已調整');
        return; }
      if (b.hasAttribute('data-new')) { pop('<h2>重新開始？</h2><p>現在這趟旅行的時間線、照片與手帳都會清掉，旅人回到出發前。</p><div class="wd-btns"><button class="wd-btn" data-no type="button">先不要</button><button class="wd-btn pri" data-yes type="button">重新開始</button></div>', { mid: true }, function (b2) { if (b2.hasAttribute('data-yes')) { try { localStorage.removeItem(LS); } catch (e) { /* 略過 */ } sim = null; location.reload(); } else closePop(); }); return; }
      closePop(); save();
    });
  }
  window.Wander = { get sim() { return sim; }, get V() { return V; }, ui: ui, select: select, openTab: openTab, openPoi: openPoi, openMenu: openMenu, save: save };
})();
