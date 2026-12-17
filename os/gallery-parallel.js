/* 心象美術館 INNER GALLERY — 多角色展廳 PARALLEL GALLERY＋情緒圖譜 EMOTION ATLAS＋沉浸空間 IMMERSION
 * 三個外掛模組，用 window.IGX.register 掛進「更多」選單。只改呈現，不改數值。
 *   多角色展廳：選 2–4 位角色，並列展出此刻的心象（企劃 PART 11）。
 *               和主畫面同一座展館時直接借用主畫面的場景，只用 IG3D.update 換狀態，不重新 mount；
 *               其他展館每座只 mount 一次。每位拍一圈角度做成轉台：同步旋轉、拖曳單件獨立轉動；
 *               展出形式有雙展台／藝術牆、對稱展廳、環形展廳；可以同館比較，也可以各自用不同展館的材質。
 *               不設排名、不做比較、不把任何狀態變成使用者的責任——角色照選擇的順序擺放。
 *   情緒圖譜：24 項模擬狀態的目錄、顏色、中英文、分類、溫和的說明、在四座展館的樣子（企劃 PART 05），
 *             以及目前角色的數值與近 7 天的小曲線（WarmthState.history），沒有資料就寫「暫無資料」。
 *   沉浸空間：收起所有介面，只留作品，鏡頭緩慢漂移；可選 WebAudio 即時合成的柔和環境聲（預設關閉），
 *             音色跟著愉悅度、喚醒度、穩定度與展館變化。輕觸畫面或按返回就回來。
 * 視角層：只在主相機渲染的那一下換上這裡的視角（scene.onBeforeRender，排在其他外掛之後；液態銀河的
 *   水面倒影在 mod.pre 先畫，所以也在那之前套用），渲染完立刻在 onAfterRender 還原。展館自己、美化工坊
 *   每一幀怎麼擺相機都不受影響，也不會兩邊互拉。沉浸時另設 IGX.S.immersive 與 ctx.state.immersive，
 *   讓其他外掛知道此刻畫面由沉浸空間接管。
 * 這些都是角色的模擬參數，不是心理診斷，也不代表 AI 有真實的情緒。
 */
(function () {
  'use strict';
  var IGX = window.IGX, WS = window.WarmthState;
  if (!IGX || !WS || !IGX.register) return;
  var root = document.getElementById('igroot');
  var sheetWrap = document.getElementById('igsheet');
  if (!root || !sheetWrap) return;
  var S = IGX.S, DEFS = IGX.DEFS, GROUPS = IGX.GROUPS, HALLS = IGX.HALLS, HBY = IGX.HBY;
  var esc = IGX.esc, fmt = IGX.fmt, toast = IGX.toast;
  var REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var TAU = Math.PI * 2, D2R = Math.PI / 180;

  (function css() {
    if (document.querySelector('link[data-igp-css]')) return;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'gallery-parallel.css'; l.setAttribute('data-igp-css', '');
    document.head.appendChild(l);
  })();

  // ---------- 共用 ----------
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  /** 依使用者在「設定」選的數值顯示方式 */
  function valText(v) {
    if (S.style === 'none') return '';
    if (S.style === 'percent') return v + '%';
    if (S.style === 'text') return WS.band(v);
    if (S.style === 'plaque') return 'No.' + pad(v);
    return (v / 100).toFixed(2);
  }
  function valHtml(v) { var t = valText(v); return t ? '<em class="' + (S.style === 'plaque' ? 'plq' : '') + '">' + esc(t) + '</em>' : ''; }
  function star(v, c) {
    var k = 0.4 + v / 100 * 0.6, a = 15 * k, b = 3.6 * k;
    return '<svg viewBox="-17 -17 34 34" aria-hidden="true"><circle r="' + (7 + v / 100 * 8) + '" fill="' + c + '" opacity=".16"/><path d="M0 ' + (-a) + 'L' + b + ' ' + (-b) + 'L' + a + ' 0L' + b + ' ' + b + 'L0 ' + a + 'L' + (-b) + ' ' + b + 'L' + (-a) + ' 0L' + (-b) + ' ' + (-b) + 'Z" fill="' + c + '"/><circle r="' + (1.3 + k) + '" fill="#fff" opacity=".85"/></svg>';
  }
  function hallVars(k) {
    var H = HBY[k] || HALLS[0], sw = H.sw || ['#080E1C', '#192D4E', '#42699D'];
    return S.day ? '--h0:' + sw[1] + ';--h1:' + sw[2] + ';--h2:' + (sw[3] || sw[2]) : '--h0:' + sw[0] + ';--h1:' + sw[1] + ';--h2:' + sw[2];
  }
  function charById(id) { return (IGX.chars() || []).filter(function (c) { return c.id === id; })[0] || null; }
  function sheetBody() { return sheetWrap.querySelector('.ig-sbody'); }
  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 略過 */ } }
  function G3() { return window.IG3D || null; }
  function ctx3() { var G = G3(); return G && G.ctx ? G.ctx() : null; }
  function stageEl() { return document.getElementById('igstage'); }
  function raf() { return new Promise(function (r) { requestAnimationFrame(function () { r(); }); }); }
  function frames(n) { var p = Promise.resolve(); for (var i = 0; i < n; i++) p = p.then(raf); return p; }
  function smooth(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  /** 打開全頁抽屜，把標題放進上方那一列（和關閉鍵同一排） */
  function openFull(label, en, zh, html, cls) {
    IGX.openSheet(html, label, true);
    var sh = sheetWrap.querySelector('.ig-sheet'); if (!sh) return null;
    sh.classList.add('igx-sheet'); if (cls) sh.classList.add(cls);
    var bar = sh.firstElementChild;
    if (bar && !bar.classList.contains('ig-sbody')) { bar.classList.add('igx-bar'); bar.insertAdjacentHTML('afterbegin', '<div class="igx-ttl"><small>' + esc(en) + '</small><b>' + esc(zh) + '</b></div>'); }
    return sh;
  }
  function sheetAlive(el) { return !!(el && el.isConnected && !sheetWrap.hidden && !sheetWrap.classList.contains('out')); }
  function openHalls() { return HALLS.filter(function (h) { return h.open; }); }
  function persistHall() { var o = lsGet('warmth.gallery', {}) || {}; o.hall = S.hall; o.style = S.style; o.day = !!S.day; o.hideName = !!S.hideName; lsSet('warmth.gallery', o); }
  function whenIG3D() {
    if (window.IG3D) return Promise.resolve(true);
    return new Promise(function (res) { var t = setTimeout(function () { res(!!window.IG3D); }, 4000); window.addEventListener('ig3d-ready', function () { clearTimeout(t); res(true); }, { once: true }); });
  }

  // =====================================================================
  //  視角層 VIEW：只在主相機渲染這一下套用，渲染完立刻還原
  // =====================================================================
  var V = { h: null, c: null, spec: null, saved: null };
  function ownFn(o, k) { return Object.prototype.hasOwnProperty.call(o, k) && typeof o[k] === 'function' ? o[k] : null; }
  function viewHook(c) {
    if (!c || !c.scene || !c.cam) return false;
    if (V.h && V.h.c === c) return true;
    viewUnhook();
    var sc = c.scene, cam = c.cam, pb = ownFn(sc, 'onBeforeRender'), pa = ownFn(sc, 'onAfterRender');
    var h = { c: c, sc: sc, pb: pb, pa: pa };
    // 其他外掛（例如美化工坊）先做完它們這一幀的事，最後才換上我們的視角
    h.hb = function (r, s, camera) { if (pb) pb.apply(this, arguments); if (V.h === h && camera === cam) viewApply(); };
    h.ha = function (r, s, camera) { if (V.h === h && camera === cam) viewRestore(); if (pa) pa.apply(this, arguments); };
    sc.onBeforeRender = h.hb; sc.onAfterRender = h.ha;
    var mod = c.mod;
    if (mod && typeof mod.pre === 'function') {
      h.mod = mod; h.op = mod.pre;
      h.hp = function () { if (V.h === h) viewApply(); return h.op.apply(this, arguments); };
      mod.pre = h.hp;
    }
    V.h = h; V.c = c; V.saved = null;
    return true;
  }
  function viewUnhook() {
    var h = V.h; if (!h) return;
    viewRestore();
    V.h = null; V.c = null; V.spec = null;
    if (h.sc.onBeforeRender === h.hb) { if (h.pb) h.sc.onBeforeRender = h.pb; else delete h.sc.onBeforeRender; }
    if (h.sc.onAfterRender === h.ha) { if (h.pa) h.sc.onAfterRender = h.pa; else delete h.sc.onAfterRender; }
    if (h.mod && h.mod.pre === h.hp) h.mod.pre = h.op;
  }
  function viewApply() {
    var c = V.c, sp = V.spec; if (!c || !sp) return;
    var cam = c.cam, s = V.saved;
    if (!s) s = V.saved = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov, view: cam.view && cam.view.enabled ? Object.assign({}, cam.view) : null };
    cam.position.copy(s.p); cam.quaternion.copy(s.q);
    if (sp.move) sp.move(cam, s, c);
    cam.fov = sp.fov || s.fov;
    if (sp.ox || sp.oy) cam.setViewOffset(2, 2, sp.ox || 0, -(sp.oy || 0), 2, 2);
    else { if (cam.view && cam.view.enabled) cam.view.enabled = false; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld(true);
  }
  function viewRestore() {
    var c = V.c, s = V.saved; if (!c || !s) return;
    V.saved = null;
    var cam = c.cam;
    cam.position.copy(s.p); cam.quaternion.copy(s.q); cam.fov = s.fov;
    if (s.view) cam.setViewOffset(s.view.fullWidth, s.view.fullHeight, s.view.offsetX, s.view.offsetY, s.view.width, s.view.height);
    else { if (cam.view && cam.view.enabled) cam.view.enabled = false; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld(true);
  }

  // ---------- 量作品：外接圓柱 ----------
  /** 走過作品裡每個看得見的網格頂點（世界座標）；地板、背景板、水池之類的大東西與全透明的不算 */
  function eachVertex(c, fn) {
    var T = G3().T, v = new T.Vector3(), n = 0;
    c.world.updateMatrixWorld(true);
    c.world.traverseVisible(function (o) {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      var g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
      if (g.boundingSphere && g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() > 4.6) return;
      var m = o.material; if (m && !Array.isArray(m) && (m.visible === false || (m.transparent && m.opacity < 0.05))) return;
      var pos = g.attributes.position, step = Math.max(1, Math.floor(pos.count / 500));
      for (var i = 0; i < pos.count; i += step) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); fn(v); n++; }
    });
    return n;
  }
  /** 作品繞自己直立軸的外接圓柱（量在 world 的本地座標：半徑與上下範圍），轉到哪個角度都包得住 */
  function hullOf(c, H) {
    var T = G3().T, p = new T.Vector3();
    H = H || { r: 0, y0: Infinity, y1: -Infinity, n: 0 };
    c.world.updateMatrixWorld(true);
    var inv = new T.Matrix4().copy(c.world.matrixWorld).invert();
    H.n += eachVertex(c, function (v) { p.copy(v).applyMatrix4(inv); H.r = Math.max(H.r, Math.hypot(p.x, p.z)); H.y0 = Math.min(H.y0, p.y); H.y1 = Math.max(H.y1, p.y); });
    return H;
  }
  /** 外接圓柱投影到目前的相機：回傳視線座標（tan）裡的外框 [左, 右, 下, 上] */
  function hullBox(c, H, cheap) {
    var T = G3().T, cam = c.cam, q = new T.Vector3(), b = [Infinity, -Infinity, Infinity, -Infinity];
    if (!cheap) { c.world.updateMatrixWorld(true); cam.updateMatrixWorld(true); }
    var m = new T.Matrix4().copy(cam.matrixWorld).invert().multiply(c.world.matrixWorld);
    for (var a = 0; a < 32; a++) {
      var th = a / 32 * TAU, x = Math.cos(th) * H.r, z = Math.sin(th) * H.r;
      for (var s = 0; s < 2; s++) {
        q.set(x, s ? H.y1 : H.y0, z).applyMatrix4(m);
        if (q.z > -0.05) continue;
        var tx = q.x / -q.z, ty = q.y / -q.z;
        b[0] = Math.min(b[0], tx); b[1] = Math.max(b[1], tx); b[2] = Math.min(b[2], ty); b[3] = Math.max(b[3], ty);
      }
    }
    return b[0] < b[1] ? b : null;
  }

  // =====================================================================
  //  多角色展廳 PARALLEL GALLERY
  // =====================================================================
  var F = 16, COLS = 4, FPS = 16 / 15;   // 一圈 16 格，約 15 秒轉一圈
  var ASPECT = 0.75, SAFE_W = 0.84, SAFE_H = 0.78;   // 每格 3:4；作品落在中間的安全區，任何格子比例都不會被切到
  var ACC = ['#E8D1A4', '#95B9E7', '#CDB9F4', '#B1D3CD', '#E0ADB9', '#A1BFDF', '#D4B677', '#9DBCA6'];
  var P = { ids: [], hall: null, form: 'stage', mat: 'same', play: !REDUCE, chall: {}, gen: 0, snaps: null, cells: [], job: null, ring: { th: 0, v: 0, hold: 0, front: -1, drag: null }, clock: 0, cache: {}, cacheKeys: [], dragEnd: 0, peek: false };
  (function load() {
    var ps = lsGet('warmth.gallery.parallel', {}) || {};
    if (Array.isArray(ps.ids)) P.ids = ps.ids.slice(0, 4);
    if (ps.form === 'sym' || ps.form === 'ring') P.form = ps.form;
    if (ps.mat === 'diff') P.mat = 'diff';
    if (typeof ps.play === 'boolean' && !REDUCE) P.play = ps.play;
    if (ps.chall && typeof ps.chall === 'object') P.chall = ps.chall;
  })();
  function pSave() { lsSet('warmth.gallery.parallel', { ids: P.ids, form: P.form, mat: P.mat, play: P.play, chall: P.chall }); }
  function accOf(id) { var h = 7; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return ACC[h % ACC.length]; }
  function nameOf(c, k) { return S.hideName ? 'Untitled · ' + 'ABCD'.charAt(k) : (c.name || ''); }
  function avHtml(c, k) {
    if (c.avatar) return '<span class="igp-av"><img src="' + esc(c.avatar) + '" alt=""></span>';
    return '<span class="igp-av"><i>' + esc(S.hideName ? 'ABCD'.charAt(k) : (c.name || '?').slice(0, 1)) + '</i></span>';
  }
  function hallOfCell(id, k) {
    if (P.mat !== 'diff') return P.hall;
    var h = P.chall[id]; if (h && HBY[h] && HBY[h].open) return h;
    var hs = openHalls(), at = Math.max(0, hs.map(function (x) { return x.k; }).indexOf(P.hall));
    return hs[(at + k) % hs.length].k;
  }

  function openParallel() {
    var chars = IGX.chars() || [];
    if (chars.length < 2) { toast('至少要有兩位角色，才能並列展出'); return; }
    P.ids = P.ids.filter(function (id) { return chars.some(function (c) { return c.id === id; }); });
    if (P.ids.length < 2) {
      P.ids = [];
      if (S.cid) P.ids.push(S.cid);
      chars.forEach(function (c) { if (P.ids.length < 2 && P.ids.indexOf(c.id) < 0) P.ids.push(c.id); });
    }
    P.hall = HBY[S.hall] && HBY[S.hall].open ? S.hall : openHalls()[0].k;
    P.snaps = null;
    openFull('多角色展廳', 'PARALLEL GALLERY', '多角色展廳', '<div class="igp' + (S.hideName ? ' anon' : '') + '" id="igp"></div>', 'igp-sheet');
    pauseMain(true);
    renderPick(false);
  }

  // ---------- 選角 ----------
  /** 展館：選一座＝相同材質比較；「各自展館」＝每位用不同展館的材質展示（每格可以再換） */
  function hallChips(gx) {
    return openHalls().map(function (h) { return '<button class="ig-chip' + (P.mat !== 'diff' && P.hall === h.k ? ' on' : '') + '" data-gx="' + gx + '" data-v="' + h.k + '">' + esc(h.zh) + '</button>'; }).join('') +
      (openHalls().length > 1 ? '<button class="ig-chip igp-mix' + (P.mat === 'diff' ? ' on' : '') + '" data-gx="' + gx + '" data-v="diff" aria-pressed="' + (P.mat === 'diff') + '">各自展館</button>' : '');
  }
  function pickHtml() {
    var chars = IGX.chars() || [], full = P.ids.length >= 4;
    return '<div class="igp-pickpage"><div class="igp-intro"><p class="ig-p">選 2 到 4 位角色，讓他們此刻的心象並排展出。</p>' +
      '<p class="ig-note">並列只是一起看：沒有排名、沒有誰比較好，每位角色的狀態都屬於他自己，也不需要由你負責。</p></div>' +
      '<div class="igp-sub"><span>選擇角色</span><small>依選擇的順序擺放 · ' + P.ids.length + ' / 4</small></div>' +
      (S.hideName ? '<p class="ig-note igp-hide">已開啟「隱藏角色名」：這一頁只有你看得到，用頭像辨認；按住頭像可以暫時看到名字。展出時會標成 A、B、C、D。</p>' : '') +
      '<div class="igp-pick' + (S.hideName ? ' hide' : '') + '" role="group" aria-label="選擇要並列展出的角色">' + chars.map(function (c) {
        var at = P.ids.indexOf(c.id), on = at >= 0;
        var badge = on ? (S.hideName ? 'ABCD'.charAt(at) : String(at + 1)) : '';
        return '<button class="igp-who' + (on ? ' on' : '') + (!on && full ? ' off' : '') + '" data-gx="p-tog" data-id="' + esc(c.id) + '" aria-pressed="' + on + '"' + (S.hideName ? ' aria-label="角色 ' + (badge || '') + '"' : '') + ' style="--pc:' + accOf(c.id) + '">' +
          '<span class="ck" aria-hidden="true">' + (on ? '<b>' + badge + '</b>' : '') + '</span>' +
          (c.avatar ? '<img src="' + esc(c.avatar) + '" alt="">' : '<i class="ini">' + (S.hideName ? '·' : esc((c.name || '?').slice(0, 1))) + '</i>') +
          (S.hideName ? '<b class="nm"><span class="mask">' + (on ? 'Untitled · ' + badge : '· · ·') + '</span><span class="real">' + esc(c.name || '') + '</span></b>' : '<b class="nm">' + esc(c.name || '') + '</b>') + '</button>';
      }).join('') + '</div>' +
      '<div class="igp-sub"><span>展館</span><small>同一份狀態，在不同展館會長成不同的作品</small></div>' +
      '<div class="ig-row igp-halls">' + hallChips('p-hall0') + '</div>' +
      '<div class="igp-act"><span>' + (P.ids.length < 2 ? '再選 ' + (2 - P.ids.length) + ' 位就能開展' : '已選 ' + P.ids.length + ' 位') + '</span>' +
      '<button class="ig-btn pri" data-gx="p-go"' + (P.ids.length < 2 ? ' disabled aria-disabled="true"' : '') + '>開始佈展</button></div></div>';
  }
  function swap(html) {
    var box = document.getElementById('igp'); if (!box) return null;
    box.innerHTML = html;
    var sb = sheetBody(); if (sb) sb.scrollTop = 0;
    box.classList.remove('igp-swap'); void box.offsetWidth; box.classList.add('igp-swap');
    return box;
  }
  function renderPick(keepScroll) {
    var sb = sheetBody(), y = sb ? sb.scrollTop : 0;
    if (keepScroll) { var box = document.getElementById('igp'); if (box) box.innerHTML = pickHtml(); if (sb) sb.scrollTop = y; return; }
    abortJob(); P.snaps = null; P.cells = [];
    swap(pickHtml());
  }

  // ---------- 展廳 ----------
  function topIdx(snap) { return snap.values.slice(0, 21).map(function (v, i) { return [v, i]; }).sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; }).slice(0, 3).map(function (x) { return x[1]; }); }
  function auraOf(snap) {
    if (!snap) return '';
    var t = topIdx(snap).map(function (i) { return DEFS[i].c; });
    return '--a0:' + t[0] + ';--a1:' + t[1] + ';--a2:' + t[2];
  }
  function moodOf(snap, long) {
    if (!snap) return '讀取狀態中…';
    var m = (snap.moodEmoji ? snap.moodEmoji + ' ' : '') + (snap.mood || '心情暫無資料');
    // 在做什麼：「行程：…・此刻：…（模擬）」，跟記憶館、主畫面同一種寫法（WarmthState.doingText，L3）
    var WS = window.WarmthState, d = long && snap.doing ? (WS && WS.doingText ? WS.doingText(snap.doing) : snap.doing.label ? '此刻：' + snap.doing.label + '（模擬）' : '') : '';
    if (d) m += ' · ' + d;
    return m;
  }
  function topsHtml(snap, mini) {
    return '<div class="igp-tops' + (S.style === 'none' ? ' nov' : '') + (mini ? ' mini' : '') + '">' + topIdx(snap).map(function (i) {
      var v = snap.values[i], d = DEFS[i];
      return '<div class="igp-top" style="--c:' + d.c + '"><i>' + star(v, d.c) + '</i><span>' + esc(d.zh) + '</span>' + valHtml(v) + '</div>';
    }).join('') + '</div>';
  }
  function hallTag(cell) {
    if (P.mat !== 'diff') return '';
    return '<button class="igp-htag" data-gx="p-chall" data-id="' + esc(cell.id) + '" aria-label="換一座展館：目前是' + esc(HBY[cell.hall].zh) + '"><i style="background:linear-gradient(90deg,' + HBY[cell.hall].sw[1] + ',' + HBY[cell.hall].sw[3] + ')"></i>' + esc(HBY[cell.hall].zh) + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4"/></svg></button>';
  }
  function infoHtml(cell, pair) {
    var c = cell.ch, snap = cell.snap;
    var h = '<div class="igp-id">' + avHtml(c, cell.k) + '<div class="t"><div class="igp-nm">' + esc(nameOf(c, cell.k)) + '</div><div class="igp-md">' + esc(moodOf(snap, pair)) + '</div></div></div>';
    if (!snap) return h;
    return h + topsHtml(snap) + '<div class="igp-meta"><time><span>更新</span> ' + esc(fmt(snap.at)) + '</time>' + hallTag(cell) + '</div>';
  }
  function artHtml(cell, cls) {
    return '<button class="igp-art' + (cls ? ' ' + cls : '') + '" data-gx="p-open" data-id="' + esc(cell.id) + '" data-k="' + cell.k + '" aria-label="回到展館看' + esc(nameOf(cell.ch, cell.k)) + '；左右拖曳可以單獨轉動">' +
      '<span class="igp-aura" aria-hidden="true"></span><span class="igp-dev" aria-hidden="true">佈展中</span><canvas class="igp-cv" data-k="' + cell.k + '" aria-hidden="true"></canvas></button>';
  }
  function cellStyle(cell) { return '--k:' + cell.k + ';--pc:' + accOf(cell.id) + ';' + auraOf(cell.snap) + ';' + hallVars(cell.hall); }
  function legendHtml() {
    return '<div class="igp-legend" role="list">' + P.cells.map(function (cell) {
      var snap = cell.snap;
      return '<div class="igp-lg' + (cell.done ? ' done' : '') + '" role="listitem" data-k="' + cell.k + '" style="' + cellStyle(cell) + '">' +
        '<button class="igp-lgm" data-gx="p-open" data-id="' + esc(cell.id) + '" aria-label="回到展館看' + esc(nameOf(cell.ch, cell.k)) + '">' + avHtml(cell.ch, cell.k) +
        '<span class="t"><b>' + esc(nameOf(cell.ch, cell.k)) + '</b><small>' + esc(moodOf(snap, false)) + (snap ? ' · 更新 ' + esc(fmt(snap.at)) : '') + '</small></span>' +
        '<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>' +
        (snap ? topsHtml(snap, true) : '') + (P.mat === 'diff' ? '<div class="igp-lgh">' + hallTag(cell) + '</div>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function formsFor(n) { return [['stage', n === 2 ? '雙展台' : '藝術牆'], ['sym', '對稱展廳'], ['ring', '環形展廳']]; }
  function playLabel() { var det = P.cells.some(function (c) { return Math.abs(c.off) > 0.02; }); return det ? '重新同步' : '同步旋轉'; }
  function wallHtml() {
    var n = P.cells.length, diff = P.mat === 'diff', H = HBY[P.hall];
    var h = '<div class="igp-head"><div class="igp-hd"><div class="ig-k">' + (diff ? '各自的展館' : esc(H.zh)) + '</div>' +
      '<div class="igp-status" id="igp-st" aria-live="polite">' + statusText() + '</div></div>' +
      '<button class="ig-chip igp-hit" data-gx="p-back">重新選擇</button></div>' +
      '<div class="igp-ctl"><div class="ig-row igp-halls igp-scroll" aria-label="展館">' + hallChips('p-hall') + '</div>' +
      '<div class="igp-ctl2"><div class="igp-seg" role="radiogroup" aria-label="展出形式">' + formsFor(n).map(function (f) { return '<button role="radio" aria-checked="' + (P.form === f[0]) + '" class="' + (P.form === f[0] ? 'on' : '') + '" data-gx="p-form" data-v="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      '<button class="igp-play' + (P.play ? ' on' : '') + '" data-gx="p-play" aria-pressed="' + P.play + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4"/></svg><span>' + playLabel() + '</span></button></div></div>';
    h += '<div id="igp-wall">' + formHtml() + '</div>';
    h += '<p class="ig-note igp-same" id="igp-same" hidden>這幾位此刻的模擬狀態很接近，作品也會很像，不是畫面出錯；每件從不同的角度開始轉。</p>';
    h += '<p class="ig-note igp-foot">點一件作品就回到展館看那位角色；左右拖曳可以單獨轉動。' + esc(WS.NOTICE) + '並列只是一起看，不排名、不比較，也不需要由你負責任何一位的狀態。</p>';
    return h;
  }
  function formHtml() {
    var n = P.cells.length, form = P.form;
    if (form === 'sym') {
      var h = '<div class="igp-sym n' + n + '" style="' + hallVars(P.mat === 'diff' ? (P.cells[0] || {}).hall || P.hall : P.hall) + '"><div class="igp-room" aria-hidden="true"></div><div class="igp-row3d">';
      // 地面倒影：同一個轉台影格畫進一張翻轉、淡出的畫布（box-reflect 在 3D 場景裡不可靠）
      P.cells.forEach(function (cell) { h += '<div class="igp-card" style="' + cellStyle(cell) + '" data-k="' + cell.k + '">' + artHtml(cell) + '<canvas class="igp-cv igp-rf" data-k="' + cell.k + '" aria-hidden="true"></canvas><span class="igp-cap">' + esc(nameOf(cell.ch, cell.k)) + '</span></div>'; });
      return h + '</div></div>' + legendHtml();
    }
    if (form === 'ring') {
      var r = '<div class="igp-ring n' + n + '" id="igp-ring" style="' + hallVars(P.hall) + '"><div class="igp-plat" aria-hidden="true"></div>';
      P.cells.forEach(function (cell) { r += '<div class="igp-card igp-rc" style="' + cellStyle(cell) + '" data-k="' + cell.k + '">' + artHtml(cell) + '</div>'; });
      r += '<div class="igp-rcap" id="igp-rcap" aria-live="polite"></div></div>';
      return r + legendHtml();
    }
    var pair = n === 2, w = '<div class="igp-wall ' + (pair ? 'pair' : 'grid') + '" style="' + hallVars(P.mat === 'diff' ? P.cells[0].hall : P.hall) + '">';
    P.cells.forEach(function (cell) {
      w += '<div class="igp-cell" data-k="' + cell.k + '" style="' + cellStyle(cell) + '">' + artHtml(cell) + '<div class="igp-info">' + infoHtml(cell, pair) + '</div></div>';
    });
    if (n === 3) {
      var H = HBY[P.hall];
      w += '<div class="igp-plaque" style="--k:3">' +
        '<div class="pt"><i>' + esc(P.mat === 'diff' ? 'Three Halls' : H.en) + '</i><b>三位角色<br>' + (P.mat === 'diff' ? '各自的展館' : '同一座展館') + '</b></div>' +
        '<p>同一個時刻，三份各自獨立的模擬狀態。<br>不排名，也不比較。</p><small>' + esc(fmt(Date.now())) + '</small></div>';
    }
    return w + '</div>';
  }
  function statusText() {
    var n = P.cells.length; if (!n) return '';
    var first = P.cells.filter(function (c) { return c.done; }).length, all = P.cells.every(function (c) { return c.ready || c.flat; });
    if (first < n) return '佈展中 · ' + first + ' / ' + n;
    if (!all) return '<span class="nw">轉台準備中…</span>';
    return '<span class="nw">' + esc(fmt(Date.now())) + '</span> · 角色模擬參數';
  }
  function setStatus() { var e = document.getElementById('igp-st'); if (e) e.innerHTML = statusText(); var b = document.querySelector('#igp .igp-play span'); if (b) b.textContent = playLabel(); }
  function wallAlive() { var b = document.getElementById('igp'); return !!(b && sheetAlive(b) && b.querySelector('#igp-wall')); }

  /** 建立（或沿用）每一格的執行期資料：快照、展館、轉台影格 */
  function buildCells() {
    var chars = P.ids.map(charById).filter(Boolean);
    var old = {}; P.cells.forEach(function (c) { old[c.id] = c; });
    P.cells = chars.map(function (ch, k) {
      var o = old[ch.id], hall = hallOfCell(ch.id, k), snap = P.snaps ? P.snaps[ch.id] || null : null;
      var key = snap ? [hall, S.day ? 1 : 0, snap.values.join(',')].join('|') : '';
      var cell = { id: ch.id, ch: ch, k: k, hall: hall, snap: snap, key: key, sprite: null, w: 0, h: 0, n: 0, done: false, ready: false, flat: false, phase: 0, off: o ? o.off : 0, drag: null, last: -1 };
      var hit = key && P.cache[key];
      if (hit) { cell.sprite = hit.sprite; cell.w = hit.w; cell.h = hit.h; cell.n = F; cell.done = cell.ready = true; }
      return cell;
    });
    // 狀態幾乎一樣時，每格從不同的角度開始轉，並排時才不會像同一張圖
    var same = sameStates();
    P.cells.forEach(function (c, k) { c.phase = same ? Math.round(k * F / (P.cells.length + 1)) : 0; });
    return same;
  }
  function sameStates() {
    var s = P.cells.map(function (c) { return c.snap; }).filter(Boolean);
    if (s.length < 2 || s.length < P.cells.length) return false;
    for (var a = 1; a < s.length; a++) for (var i = 0; i < 24; i++) if (Math.abs((s[a].values[i] || 0) - (s[0].values[i] || 0)) > 3) return false;
    return true;
  }
  function cacheSet(key, cell) {
    if (!key || !cell.sprite) return;
    if (!P.cache[key]) P.cacheKeys.push(key);
    P.cache[key] = { sprite: cell.sprite, w: cell.w, h: cell.h };
    while (P.cacheKeys.length > 8) delete P.cache[P.cacheKeys.shift()];
  }

  /** 開展（或換展館後重新佈展）。快照在展廳開著的期間固定不變：換展館比較的永遠是同一份狀態 */
  function startExhibit(soft) {
    var chars = P.ids.map(charById).filter(Boolean);
    if (chars.length < 2) { renderPick(false); return; }
    abortJob();
    var gen = ++P.gen;
    var need = !P.snaps || chars.some(function (c) { return !P.snaps[c.id]; });
    if (P.form !== 'stage' && P.form !== 'sym' && P.form !== 'ring') P.form = 'stage';
    if (need) P.cells = [];
    buildCells();
    var box;
    if (soft) { box = document.getElementById('igp'); var sb = sheetBody(), y = sb ? sb.scrollTop : 0; if (box) box.innerHTML = wallHtml(); if (sb) sb.scrollTop = y; P.cells.forEach(function (c) { c.last = -1; if (c.done) markDone(c); }); }
    else box = swap(wallHtml());
    if (!box) return;
    // 展館那一列放不下時會橫向捲動：把選中的那一顆捲進畫面
    var row = box.querySelector('.igp-scroll'), on = row && row.querySelector('.ig-chip.on');
    if (row && on) {
      var rr = row.getBoundingClientRect(), cr = on.getBoundingClientRect(), k = rr.width / (row.offsetWidth || 1) || 1, over = (cr.right - rr.right) / k + 34;
      if (over > 0) row.scrollLeft += over;
    }
    loopStart();
    var snapsP = need ? Promise.all(chars.map(function (c) { return WS.capture(c.id, '多角色展廳').catch(function () { return null; }); })) : Promise.resolve(null);
    snapsP.then(function (arr) {
      if (gen !== P.gen) return;
      if (arr) { P.snaps = {}; chars.forEach(function (c, k) { P.snaps[c.id] = arr[k]; }); }
      var same = buildCells();
      if (arr) paintWall(); else paintInfo();
      var sn = document.getElementById('igp-same'); if (sn) sn.hidden = !same;
      return runJob(gen);
    });
  }
  /** 重畫展出形式（不重拍作品；轉台影格留在記憶體裡） */
  function paintWall() {
    var w = document.getElementById('igp-wall'); if (!w) return;
    w.innerHTML = formHtml();
    P.cells.forEach(function (c) { c.last = -1; if (c.done) markDone(c); });
    P.ring.front = -1;
    setStatus();
  }
  function paintInfo() { P.cells.forEach(function (c) { c.last = -1; if (c.done) markDone(c); }); setStatus(); }
  function markDone(cell) {
    document.querySelectorAll('#igp [data-k="' + cell.k + '"]').forEach(function (e) { if (e.matches('.igp-cell, .igp-card, .igp-lg')) e.classList.add('done'); if (cell.flat) e.classList.add('flat'); });
  }

  // ---------- 佈展：借用或 mount 場景、拍轉台 ----------
  function settleNow(c) {
    var st = c.state; if (st && st.pulse && st.pulse.fill) st.pulse.fill(0);
    if (c.hall === 'midnight') {
      var v = (c.snap && c.snap.values) || [];
      c.items.forEach(function (it, i) {
        if (!it || !it.obj || !it.target) return;
        it.off = 0; it.obj.position.copy(it.target).multiplyScalar(0.32); it.obj.scale.setScalar(1);
        var x = v[i] || 0, t = x < 20 ? 0 : x < 40 ? 1 : x < 60 ? 2 : x < 80 ? 3 : 4;
        if (it.mats && it.mats[0]) it.mats[0].opacity = t === 0 ? 0.28 : 0.5 + t * 0.09;
        if (it.edges && it.edges.material) it.edges.material.opacity = 0;
      });
      return 0;
    }
    if (c.hall === 'sculpture') {
      c.items.forEach(function (it) {
        if (!it || !it.obj) return;
        if (it.home && it.home.isVector3) it.obj.position.copy(it.home);
        if (typeof it.homeRot === 'number') it.obj.rotation.y = it.homeRot;
        if (it.mats && it.mats[0]) { it.mats[0].opacity = 1; if (it.mats[0].emissive) it.mats[0].emissive.setRGB(0, 0, 0); }
      });
      return 0;
    }
    return c.hall === 'galaxy' ? 10 : 3;   // 液態銀河的液滴、玻璃花房的花窗貼圖要跑幾幀才到位
  }
  var RY0 = { midnight: 0.4, sculpture: 0.4, galaxy: 0.35, conservatory: 0 };   // 每座展館的起始角度：同館的每一格都從同一個角度開始
  function angOf(hall, j, base) { return hall === 'conservatory' ? base + 0.42 * Math.sin(j / F * TAU) : base + j / F * TAU; }
  // ---------- 主畫面的場景：被全頁抽屜蓋住時先不畫，關上才恢復 ----------
  var PM = null;
  function pauseMain(on) {
    if (on) { var c = ctx3(); if (c && c.scene && c.scene.visible && c.el === stageEl()) { c.scene.visible = false; PM = c; } return; }
    if (PM && ctx3() === PM) PM.scene.visible = true;
    PM = null;
  }
  /** 借用主畫面的場景（同一座展館），或把那座展館 mount 進主畫面的舞台（被全頁抽屜蓋住，看不到）。
   *  換過去的展館在展廳開著的期間留著（再換回來不必重 mount），抽屜關上時才把主畫面掛回去 */
  function acquire(hall, snap) {
    var G = G3(), c = ctx3(), el = stageEl(), J = P.job; if (!G || !el || !J) return null;
    // 換回主畫面的展館：直接把主畫面掛回去再借用，關抽屜時就不必再 mount 一次
    if (P.displaced && hall === S.hall && S.snap) {
      var mv = P.displaced.mainView; P.displaced = null;
      restoreMain(mv); J.fresh = hall; c = ctx3();
      if (c) { c.scene.visible = false; PM = c; }
    }
    if (c && c.hall === hall && c.el === el) {
      if (!P.displaced && !J.borrow) {
        var st = c.state;
        J.borrow = { c: c, snap: c.snap, xray: st.xray, light: st.light, iso: st.iso, mode: st.mode, auto: st.auto, ry: st.ry, rx: st.rx, dist: st.dist, shuffle: st.shuffle, vis: c.scene.visible };
        st.xray = false; st.iso = -1; st.auto = false;
        if (st.mode !== 'whole' && (c.hall === 'midnight' || c.hall === 'sculpture')) { st.mode = 'whole'; st.shuffle = null; }
      }
      return c;
    }
    // 換到別的展館：先記下主畫面的視角，抽屜關上時掛回去
    if (J.borrow) releaseBorrow();
    if (!P.displaced) P.displaced = { mainView: c && c.el === el ? { hall: c.hall, ry: c.state.ry, rx: c.state.rx, dist: c.state.dist } : null };
    viewUnhook(); restoreSize();
    var ok = false;
    try { ok = G.mount(el, hall, snap, { day: S.day, prefs: (lsGet('warmth.gallery.halls', {}) || {})[hall] || {} }, {}); } catch (e) { ok = false; }
    J.fresh = hall;
    c = ok ? ctx3() : null;
    if (!c) return null;
    G.set('auto', false); G.set('day', S.day);
    return c;
  }
  /** 拍照尺寸：同一輪只改一次渲染器大小（每拍一張就來回改，會一直重配畫布記憶體） */
  function sizeFor(c, w, h) {
    var J = P.job; if (!J) return;
    if (!J.pr0) J.pr0 = c.r.getPixelRatio();
    if (J.size && J.size.c === c && J.size.w === w && J.size.h === h) return;
    c.r.setPixelRatio(1); c.r.setSize(w, h, false); J.size = { c: c, w: w, h: h };
  }
  function restoreSize() {
    var J = P.job; if (!J || !J.size) return;
    var c = J.size.c, el = c.el; J.size = null;
    try {
      var W = el.clientWidth || 390, H = el.clientHeight || 470;
      c.r.setPixelRatio(J.pr0 || Math.min(2, window.devicePixelRatio || 1)); c.r.setSize(W, H, false);
      c.cam.aspect = W / H; c.cam.updateProjectionMatrix();
    } catch (e) { /* 略過 */ }
  }
  function releaseBorrow() {
    var J = P.job, B = J && J.borrow; if (!B) return;
    J.borrow = null;
    var c = B.c, st = c.state;
    viewUnhook();
    c.scene.visible = B.vis !== false;
    restoreSize();
    if (ctx3() !== c) return;
    st.xray = B.xray; st.light = B.light; st.iso = B.iso; st.auto = B.auto; st.mode = B.mode; st.shuffle = B.shuffle; st.ry = B.ry; st.rx = B.rx; st.dist = B.dist;
    // 佈展期間聊天可能更新了主畫面的狀態（S.snap），用最新的那一份
    try { var sn = S.snap || B.snap; if (sn) G3().update(sn); } catch (e) { /* 略過 */ }
  }
  /** 結束這一輪（展廳還開著）：借來的場景還原；換過去的展館留在舞台上，繼續不畫 */
  function release() {
    var J = P.job; if (!J) return;
    if (J.borrow) releaseBorrow();
    viewUnhook(); restoreSize();
    var c = ctx3(); if (c && P.displaced && c.el === stageEl()) c.scene.visible = false;
    P.job = null;
  }
  function abortJob() { P.gen++; release(); }
  /** 抽屜關上（或回到展館）：同步停下佈展、把舞台還給主畫面。opts.skipMount＝接下來會自己重新 mount；回傳是否需要 mount */
  function leaveStage(opts) {
    abortJob();
    var need = false;
    if (P.displaced) {
      var mv = P.displaced.mainView; P.displaced = null;
      var c = ctx3(); if (c && c.scene) c.scene.visible = true;
      if (opts && opts.skipMount) { try { G3().unmount(); } catch (e) { /* 略過 */ } need = true; }
      else restoreMain(mv);
    }
    pauseMain(false);
    return need;
  }
  /** 把主畫面的作品掛回去，工具列的狀態與使用者拖曳的角度也還原 */
  function restoreMain(view) {
    var G = G3(); if (!G) return;
    if (!S.snap) { G.unmount(); return; }
    IGX.mount();
    try {
      if (S.tools.xray) G.set('xray', true);
      if (S.tools.light) G.set('light', true);
      if (S.tools.matIdx) G.set('material', S.tools.matIdx);
    } catch (e) { /* 略過 */ }
    var c = ctx3();
    if (c && view && c.hall === view.hall) { c.state.ry = view.ry; c.state.rx = view.rx; if (view.dist) c.state.dist = view.dist; }
    IGX.paint();
  }
  /** 鏡頭構圖：同一座展館的所有角色共用一個外接圓柱，大小可以直接比較；作品置中，落在每格都看得到的安全區 */
  function shotSpec(c, H, n) {
    var hpx = Math.round((n === 2 ? 270 : 236) * Math.min(1.5, Math.max(1, window.devicePixelRatio || 1))), wpx = Math.round(hpx * ASPECT);
    var b = H && H.n >= 8 ? hullBox(c, H) : null;
    if (!b) return { w: wpx, h: hpx, view: { fov: c.cam.fov } };
    var m = 1.04, cx = (b[0] + b[1]) / 2, cy = (b[2] + b[3]) / 2, hw = (b[1] - b[0]) / 2 * m, hh = (b[3] - b[2]) / 2 * m;
    var FH = Math.max(hh / SAFE_H, hw / (SAFE_W * ASPECT)), FW = FH * ASPECT;
    return { w: wpx, h: hpx, view: { fov: 2 * Math.atan(FH) / D2R, ox: cx / FW, oy: cy / FH } };
  }
  /** 拍一格：轉到第 j 個角度、換上構圖、渲染、畫進這位角色的轉台影格 */
  function shoot(c, spec, cell, j) {
    var r = c.r, cam = c.cam, w = spec.w, h = spec.h, ok = true;
    var ang = angOf(c.hall, j, cell.ry0), dRy = ang - c.world.rotation.y, inst = [];
    c.state.ry = ang; c.world.rotation.y = ang;
    // 液態銀河的液滴、美化工坊的粒子放在場景裡（不在作品群組裡），跟著一起轉才不會脫位
    c.scene.children.forEach(function (o) { if (o.isInstancedMesh) { inst.push([o, o.rotation.y]); o.rotation.y += dRy; } });
    sizeFor(c, w, h);
    cam.aspect = w / h; cam.updateProjectionMatrix();
    viewHook(c); V.spec = spec.view;
    c.scene.visible = true;
    try {
      viewApply();
      if (c.mod && typeof c.mod.pre === 'function') c.mod.pre();
      r.render(c.scene, cam);
      if (!cell.sprite) { cell.sprite = document.createElement('canvas'); cell.sprite.width = w * COLS; cell.sprite.height = h * Math.ceil(F / COLS); cell.w = w; cell.h = h; }
      var g = cell.sprite.getContext('2d'), x = (j % COLS) * w, y = Math.floor(j / COLS) * h;
      g.clearRect(x, y, w, h); g.drawImage(r.domElement, 0, 0, w, h, x, y, w, h);
    } catch (e) { ok = false; }
    viewRestore(); V.spec = null;
    c.scene.visible = false;
    inst.forEach(function (x) { x[0].rotation.y = x[1]; });
    return ok;
  }
  async function runJob(gen) {
    var live = function () { return gen === P.gen && wallAlive(); };
    var todo = P.cells.filter(function (c) { return c.snap && !c.ready; });
    P.cells.forEach(function (c) { if (!c.snap) { c.flat = true; c.done = true; markDone(c); } });
    if (!todo.length) { setStatus(); return; }
    var has = await whenIG3D(); if (!live()) return;
    if (!has || !G3().mount) { todo.forEach(function (c) { c.flat = true; c.done = true; markDone(c); }); setStatus(); return; }
    var G = G3(), cur = ctx3(), groups = {}, order = [];
    todo.forEach(function (c) { if (!groups[c.hall]) { groups[c.hall] = []; order.push(c.hall); } groups[c.hall].push(c); });
    // 舞台上現在就是這座展館的先拍（借用場景，不用 mount）
    order.sort(function (a, b) { return (cur && b === cur.hall ? 1 : 0) - (cur && a === cur.hall ? 1 : 0); });
    P.job = { gen: gen, borrow: null, size: null, fresh: null };
    for (var gi = 0; gi < order.length; gi++) {
      var hall = order[gi], list = groups[hall];
      P.job.fresh = null;
      var c = acquire(hall, list[0].snap);
      if (!c) { list.forEach(function (x) { x.flat = true; x.done = true; markDone(x); }); setStatus(); continue; }
      var fresh = P.job.fresh === hall;
      c.scene.visible = false;   // 拍照以外的時間不畫，主畫面的每一幀幾乎不花力氣
      if (fresh) {
        // 新 mount 的場景：材質先在背景編譯好（支援的裝置不會卡住畫面），再開始拍
        c.scene.visible = true;
        var cp = null; try { cp = c.r.compileAsync ? c.r.compileAsync(c.scene, c.cam) : null; } catch (e) { cp = null; }
        c.scene.visible = false;
        if (cp) { try { await Promise.race([cp, new Promise(function (r) { setTimeout(r, 2500); })]); } catch (e) { /* 略過 */ } }
        await frames(2); if (!live()) return;
      }
      // 1) 量每位的作品，取聯集
      var H = { r: 0, y0: Infinity, y1: -Infinity, n: 0 };
      for (var a = 0; a < list.length; a++) {
        G.update(list[a].snap); var wt = settleNow(c);
        if (wt) { await frames(Math.min(3, wt)); if (!live()) return; }
        hullOf(c, H);
      }
      var spec = shotSpec(c, H, P.cells.length), ry0 = RY0[c.hall] != null ? RY0[c.hall] : 0.4;
      // 2) 每位先拍起始角度，讓牆面先完整
      for (var b = 0; b < list.length; b++) {
        var cell = list[b]; cell.ry0 = ry0;
        G.update(cell.snap); var wt2 = settleNow(c);
        if (wt2) { await frames(wt2); if (!live()) return; }
        cell.sprite = null;
        if (!shoot(c, spec, cell, cell.phase)) { cell.flat = true; cell.done = true; markDone(cell); continue; }
        cell.n = 1; cell.done = true; cell.last = -1; markDone(cell); setStatus();
        await raf(); if (!live()) return;
      }
      // 3) 再補齊其他角度（每一幀拍一兩格，畫面不會卡住）
      for (var d = 0; d < list.length; d++) {
        var cl = list[d]; if (cl.flat || !cl.sprite) continue;
        G.update(cl.snap); var wt3 = settleNow(c);
        if (wt3) { await frames(wt3); if (!live()) return; }
        var tY = performance.now();
        for (var j = 0; j < F; j++) {
          if (j === cl.phase) continue;
          shoot(c, spec, cl, j); cl.n++;
          if (performance.now() - tY > 10) { await raf(); if (!live()) return; tY = performance.now(); }   // 一幀只拍到 10ms 左右，其餘讓給畫面
        }
        cl.ready = true; cacheSet(cl.key, cl); setStatus();
      }
    }
    if (gen !== P.gen) return;
    release();
    setStatus();
  }

  // ---------- 轉台：同步旋轉、單獨拖曳、環形展廳 ----------
  var L = { raf: 0, last: 0 };
  function loopStart() { if (!L.raf) { L.last = performance.now(); L.raf = requestAnimationFrame(loop); } }
  function loop(now) {
    L.raf = 0;
    if (!wallAlive()) return;
    var dt = Math.min(0.1, Math.max(0, (now - L.last) / 1000)); L.last = now;
    if (!document.hidden) {
      var all = P.cells.length && P.cells.every(function (c) { return c.ready || c.flat; });
      var spin = P.play && all;
      if (spin) P.clock += dt * FPS * (REDUCE ? 0.4 : 1);
      P.cells.forEach(function (cell) {
        if (!cell.drag && cell.sync) { cell.off += (0 - cell.off) * Math.min(1, dt * 4); if (Math.abs(cell.off) < 0.01) { cell.off = 0; cell.sync = false; setStatus(); } }
        drawCell(cell);
      });
      if (P.form === 'ring') ringStep(dt, spin);
    }
    L.raf = requestAnimationFrame(loop);
  }
  function drawCell(cell) {
    var cvs = document.querySelectorAll('#igp canvas.igp-cv[data-k="' + cell.k + '"]');
    if (!cvs.length || !cell.sprite || !cell.n) return;
    var pos = cell.ready ? P.clock + cell.phase + cell.off : cell.phase;
    pos = ((pos % F) + F) % F;
    for (var q = 0; q < cvs.length; q++) {
      var cv = cvs[q], bw = cv.clientWidth, bh = cv.clientHeight; if (!bw || !bh) continue;
      var dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.round(bw * dpr), H = Math.round(bh * dpr);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; cell.last = -1; }
      if (Math.abs(pos - cell.last) < 0.004 && cv.__k === cell.key) continue;
      cv.__k = cell.key;
      var g = cv.getContext('2d'), i0 = Math.floor(pos) % F, i1 = (i0 + 1) % F, f = cell.ready ? smooth(0.3, 0.7, pos - Math.floor(pos)) : 0;
      // 每格 3:4，蓋滿格子（作品在安全區內，不會被切到）
      var s = Math.max(W / cell.w, H / cell.h), dw = cell.w * s, dh = cell.h * s, dx = (W - dw) / 2, dy = (H - dh) / 2;
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, W, H);
      var fr = function (i, a) { if (a <= 0.001) return; g.globalAlpha = a; g.drawImage(cell.sprite, (i % COLS) * cell.w, Math.floor(i / COLS) * cell.h, cell.w, cell.h, dx, dy, dw, dh); };
      fr(i0, 1 - f);
      if (f > 0.001) { g.globalCompositeOperation = 'lighter'; fr(i1, f); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    cell.last = pos;
  }
  /** 環形展廳：作品排在橢圓軌道上慢慢環繞；拖曳轉動，點後面的作品轉到前面，點最前面的回到展館 */
  function ringStep(dt, spin) {
    var box = document.getElementById('igp-ring'); if (!box) return;
    var n = P.cells.length, R = P.ring, W = box.clientWidth || 346;
    if (!R.drag) {
      if (R.target != null) { var d = R.target - R.th; R.th += d * Math.min(1, dt * 5); if (Math.abs(d) < 0.002) { R.th = R.target; R.target = null; } }
      else if (spin && performance.now() > R.hold) R.th -= dt * TAU / 60 * (REDUCE ? 0.4 : 1);
    }
    var rx = n === 2 ? W * 0.27 : W * 0.33, best = -2, front = 0;
    P.cells.forEach(function (cell, k) {
      var el = box.querySelector('.igp-rc[data-k="' + k + '"]'); if (!el) return;
      var a = R.th + k * TAU / n, z = Math.cos(a), x = Math.sin(a) * rx, u = (z + 1) / 2;
      var s = 0.58 + 0.42 * u, y = -(1 - u) * 64;
      el.style.transform = 'translate(-50%, 0) translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + s.toFixed(3) + ')';
      el.style.zIndex = String(Math.round(u * 100));
      el.style.opacity = (0.34 + 0.66 * Math.pow(u, 1.4)).toFixed(3);
      if (z > best) { best = z; front = k; }
    });
    if (front !== R.front) {
      R.front = front;
      var cell = P.cells[front], cap = document.getElementById('igp-rcap');
      if (cap && cell) cap.innerHTML = '<b>' + esc(nameOf(cell.ch, cell.k)) + '</b><small>' + esc(moodOf(cell.snap, true)) + '</small>';
      document.querySelectorAll('#igp .igp-lg').forEach(function (e) { e.classList.toggle('front', +e.getAttribute('data-k') === front); });
      box.querySelectorAll('.igp-rc').forEach(function (e) { e.classList.toggle('front', +e.getAttribute('data-k') === front); });
    }
  }
  /** 兩件作品時，停下來的位置錯開一點（一前一後、一左一右），後面那件才不會整個被擋住 */
  function ringBase() { return P.cells.length === 2 ? 0.62 : 0; }
  function ringTo(k) {
    var n = P.cells.length, R = P.ring, want = -k * TAU / n + ringBase();
    var d = ((want - R.th) % TAU + TAU * 1.5) % TAU - TAU / 2;
    R.target = R.th + d; R.hold = performance.now() + 5000;
  }
  // 拖曳：在作品上左右拖曳＝單獨轉動那一件；環形展廳裡拖曳＝轉動整個環
  root.addEventListener('pointerdown', function (e) {
    var art = e.target.closest && e.target.closest('#igp .igp-art'); if (!art) return;
    var k = +art.getAttribute('data-k'), cell = P.cells[k]; if (!cell) return;
    var ring = !!art.closest('.igp-rc');
    P.drag = { id: e.pointerId, k: k, x0: e.clientX, y0: e.clientY, x: e.clientX, moved: false, ring: ring, el: art, w: art.clientWidth || 160, off0: cell.off, th0: P.ring.th };
  });
  root.addEventListener('pointermove', function (e) {
    var d = P.drag; if (!d || d.id !== e.pointerId) return;
    var dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.moved) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { P.drag = null; return; }   // 直向是捲動
      if (Math.abs(dx) < 8) return;
      d.moved = true; try { d.el.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
    }
    var k = root.getBoundingClientRect().width / (root.offsetWidth || 390) || 1;
    if (d.ring) { P.ring.drag = true; P.ring.target = null; P.ring.th = d.th0 + dx / k / 150; P.ring.hold = performance.now() + 4000; }
    else { var cell = P.cells[d.k]; if (cell && cell.ready) { cell.drag = true; cell.sync = false; cell.off = d.off0 + dx / k / d.w * F * 0.55; } }
  });
  function dragEnd(e) {
    var d = P.drag; if (!d || d.id !== e.pointerId) return;
    P.drag = null;
    if (!d.moved) return;
    P.dragEnd = Date.now();
    if (d.ring) { P.ring.drag = false; var n = P.cells.length, k = Math.round((ringBase() - P.ring.th) / (TAU / n)); ringTo(((k % n) + n) % n); }
    else { var cell = P.cells[d.k]; if (cell) { cell.drag = false; setStatus(); } }
  }
  root.addEventListener('pointerup', dragEnd); root.addEventListener('pointercancel', dragEnd);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && wallAlive()) loopStart(); });

  function goChar(id) {
    var c = charById(id); if (!c) return;
    var k = P.ids.indexOf(id), hall = hallOfCell(id, Math.max(0, k));
    var chg = !!(hall && hall !== S.hall && HBY[hall] && HBY[hall].open), same = c.id === S.cid;
    var need = leaveStage(chg || !same ? { skipMount: true } : null);
    IGX.closeSheet();
    if (chg) { S.hall = hall; S.mode = 'whole'; S.tools = { auto: true }; if (S.subt) S.subt = {}; persistHall(); }
    if (!same) IGX.setChar(c);
    else if (chg || need) { IGX.paint(); IGX.mount(); }
    toast((S.hideName ? '回到展館' : '回到 ' + c.name + ' 的展館') + (chg ? '・' + HBY[S.hall].zh : ''));
  }
  // 抽屜一關（關閉鍵、點旁邊、Esc、返回），就同步停下佈展、把場景還給主畫面——之後立刻按收藏也拍得到正確的作品
  function mySheetAlive() { return sheetAlive(document.getElementById('igp')) || sheetAlive(document.getElementById('iga')); }
  new MutationObserver(function () { if ((P.job || P.displaced || PM) && !mySheetAlive()) leaveStage(); }).observe(sheetWrap, { attributes: true, attributeFilter: ['class', 'hidden'], childList: true });
  // 關閉鍵、點旁邊、Esc：在抽屜真的關上之前就先還原（同一個事件裡就完成，不等下一個微任務）
  sheetWrap.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-g="close"]') && mySheetAlive()) leaveStage(); }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && mySheetAlive()) leaveStage(); }, true);

  // =====================================================================
  //  情緒圖譜 EMOTION ATLAS
  // =====================================================================
  var GINFO = {
    basic: ['PRIMARY EMOTIONS', '最直接的情緒色彩，像天氣一樣會來，也會走。'],
    social: ['SOCIAL STATES', '角色和你之間的往來與距離感，隨著相處慢慢累積。'],
    mind: ['PSYCHOLOGICAL STATES', '角色內在的支撐與起伏。'],
    think: ['COGNITIVE STATES', '角色此刻的思考方式與注意力放在哪裡。'],
    life: ['VITAL STATES', '像身體一樣的節律：精力、休息與飽足。'],
    axis: ['EMOTIONAL AXES', '不對應單一形狀，而是決定整件作品的色溫、速度與秩序。']
  };
  // 這項模擬參數代表什麼（溫和、非診斷的說法）
  var DESC = [
    '角色此刻輕快、明亮的那一面。數值高不代表比較好，只是作品會更往外綻放。',
    '角色心裡偏低落、想安靜一下的程度。這是故事裡自然的起伏，不需要由你去修好它。',
    '角色覺得被冒犯或不平的程度，通常會隨時間慢慢回落。',
    '遇到新鮮事、出乎意料時的反應強度；最近新記下的事越多，越容易升高。',
    '內在安穩、不起波瀾的程度，和激動、緊繃的狀態此消彼長。',
    '想把身邊的小事說給你聽的程度。',
    '想聊天、想有來有往的程度，也會受到角色現在忙不忙影響。',
    '在這段關係裡放心、願意交付的程度，隨相處的階段慢慢累積。',
    '相識的天數與一起記得的事，慢慢沉積出來的熟悉感。',
    '覺得被接住、不必擔心的程度。',
    '角色對自己的把握與篤定。',
    '心裡有些懸著、放不下的程度。它是模擬的起伏，不是診斷，也不是你的責任。',
    '被事情推著走、需要喘口氣的程度，和精力、想放鬆的程度有關。',
    '想探索、想追問「為什麼」的程度。',
    '向內整理、回想與沉澱的程度。',
    '全神投入眼前這件事的程度；角色在工作或創作時會比較高。',
    '想動手做點什麼、腦中冒出新點子的程度。',
    '精力消耗之後的累，休息過後會慢慢回來。',
    '精神飽滿、想動起來的程度。',
    '想睡的程度：深夜或精力低時會升高，角色睡著時最高。',
    '覺得「這樣就很好」的飽足程度。',
    '整體情緒偏明亮還是偏低沉的總傾向。',
    '整體能量的高低：偏緩慢平靜，或偏活躍。',
    '最近情緒起伏的平穩程度。'
  ];
  // 藝術形態（企劃 PART 03；最後三項是控制項目）
  var FORM = ['向外綻放的暖金色光學花瓣', '藍紫色垂落玻璃', '深紅銳利切面', '瞬間展開的光學稜鏡', '舒展的半透明絲帶', '向外飄散的透明碎片', '相互交錯的光波', '相互嵌合的雙重結構', '層層沉積的年輪紋理', '圓潤的半透明包覆層', '向上生長的立體晶柱', '交疊而不規則的細緻曲面', '相互壓縮的金屬薄片', '分岔與延伸的探索性光帶', '向內迴旋的鏡面結構', '聚集於中心的光學環體', '不規則生成的虹彩碎晶', '逐漸沉降的霧面柔軟形體', '持續躍動的暖色液滴', '邊界柔化的半透明霧層', '飽滿圓潤的珍珠曲面', '整體色溫、色彩傾向', '動畫速度、粒子活動', '對稱性、形變幅度、運動規律'];
  // 跨展館情緒映射（企劃 PART 05）：午夜序曲／液態銀河／玻璃花房／黑色雕塑
  var MAP_HALLS = ['midnight', 'galaxy', 'conservatory', 'sculpture'];
  var MAP = [
    ['晶體外展', '流體擴張', '金色花瓣', '切片展開'], ['藍晶下垂', '液滴沉降', '藍紫垂花', '向下傾斜'], ['銳利切面', '局部波動', '深紅尖葉', '尖銳錯位'],
    ['碎晶分散', '液滴分離', '虹彩放射', '局部突出'], ['規律排列', '平滑流動', '對稱花瓣', '切層整齊'], ['晶枝伸展', '液滴散開', '小花延伸', '切層外移'],
    ['結晶共鳴', '流體交錯', '藤蔓交織', '層間共振'], ['晶簇相連', '流體融合', '葉片相嵌', '結構嵌合'], ['晶體沉積', '流體層次', '古典紋樣', '表面紋理'],
    ['透明包層', '外部液膜', '包覆花苞', '外層包覆'], ['晶柱生長', '螺旋升高', '金色枝葉', '垂直延伸'], ['切面交疊', '曲面扭轉', '不規則細紋', '方向偏移'],
    ['結晶密集', '流體壓縮', '密集鑲嵌', '間距縮短'], ['晶枝分岔', '流體延伸', '嫩芽生長', '幾何延展'], ['多重折射', '向內迴旋', '鏡像花紋', '內層折疊'],
    ['核心聚光', '中央聚合', '放射花心', '重心集中'], ['虹彩晶簇', '新生曲面', '多色花紋', '形態重組'], ['霧面結晶', '流速下降', '透光降低', '重心下移'],
    ['星芒擴散', '循環加速', '明亮碎片', '動態增強'], ['晶體霧化', '液面柔化', '玻璃水霧', '反光減弱'], ['圓潤晶面', '飽滿液滴', '珍珠花瓣', '平滑曲面'],
    ['折射色溫', '金屬色溫', '整體色彩', '燈光冷暖'], ['粒子活動', '流動頻率', '光影頻率', '旋轉速度'], ['結晶對稱', '流體規律', '紋樣對稱', '結構平衡']
  ];
  var HALL_FALLBACK = { midnight: ['午夜序曲', ['#080E1C', '#192D4E', '#42699D', '#95B9E7']], galaxy: ['液態銀河', ['#090F1D', '#365F9E', '#84A5DF', '#CBD5E5']], conservatory: ['玻璃花房', ['#192522', '#779A89', '#A7C7AC', '#B78DA7']], sculpture: ['黑色雕塑', ['#101012', '#292B31', '#484951', '#737781']] };
  var AT = { view: 'cards', hs: null, from: 0, to: 0 };

  function arrow(i) { var d = S.snap && S.snap.dir ? S.snap.dir[i] : 'flat'; return d === 'up' ? '↑' : d === 'down' ? '↓' : '→'; }
  function groupOf(i) { return GROUPS.filter(function (g) { return g.key === DEFS[i].g; })[0] || { zh: '', key: '' }; }
  function atlasHead() {
    var who = S.hideName ? '這位角色' : (S.ch ? S.ch.name : '角色');
    var h = '<p class="ig-p iga-lead">二十四種模擬狀態的圖譜：它們的顏色、在作品上的樣子，以及在四座展館裡各自長成什麼。</p>' +
      '<p class="ig-note">每一項都是角色的模擬參數，用來讓畫面有溫度；不是心理診斷，也不代表 AI 有真實的情緒。下方的數值與曲線屬於 <b>' + esc(who) + '</b><span class="nw">（' + esc(fmt(S.snap.at)) + (S.view ? '・收藏的快照' : '') + '）</span>。</p>';
    // 目錄：24 顆色球，點了跳到那一項
    h += '<section class="iga-idx" aria-label="二十四項目錄"><div class="iga-ih"><span>目錄<small>INDEX · 24</small></span><div class="igp-seg sm" role="radiogroup" aria-label="檢視方式">' +
      [['cards', '圖錄'], ['list', '清單']].map(function (x) { return '<button role="radio" aria-checked="' + (AT.view === x[0]) + '" class="' + (AT.view === x[0] ? 'on' : '') + '" data-gx="a-view" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div>';
    GROUPS.forEach(function (g) {
      h += '<div class="iga-ir"><small>' + esc(g.zh) + '</small><div>';
      DEFS.forEach(function (d, i) { if (d.g === g.key) h += '<button class="iga-io" data-gx="a-go" data-v="' + i + '" style="--c:' + d.c + '" aria-label="' + esc(d.zh) + '"><i aria-hidden="true"></i><span>' + esc(d.zh) + '</span></button>'; });
      h += '</div></div>';
    });
    return h + '</section>';
  }
  function cardsHtml() {
    var h = '<nav class="iga-nav" aria-label="分類">' + GROUPS.map(function (g, k) { return '<button class="ig-chip' + (k === 0 ? ' on' : '') + '" data-gx="a-jump" data-v="' + g.key + '">' + esc(g.zh) + '</button>'; }).join('') + '</nav>';
    var no = 0;
    GROUPS.forEach(function (g, gk) {
      var gi = GINFO[g.key] || ['', ''];
      h += '<section class="iga-sec" data-sec="' + g.key + '"><div class="iga-gh"><span class="n">' + pad(gk + 1) + '</span><div><b>' + esc(g.zh) + '</b><small>' + esc(gi[0]) + '</small></div></div><p class="iga-gp">' + esc(gi[1]) + '</p>';
      DEFS.forEach(function (d, i) {
        if (d.g !== g.key) return;
        no++;
        var v = S.snap.values[i], vt = valText(v);
        h += '<article class="iga-card" style="--c:' + d.c + '" id="iga-' + i + '">' +
          '<div class="iga-top"><span class="iga-orb" aria-hidden="true"><i></i></span><div class="iga-nm"><small>' + pad(no) + ' / 24 · ' + esc(g.zh) + '</small><b>' + esc(d.zh) + '</b><span class="en">' + esc(d.en.charAt(0) + d.en.slice(1).toLowerCase()) + '</span></div><span class="iga-hex">' + d.c.toUpperCase() + '</span></div>' +
          '<p class="iga-desc">' + esc(DESC[i] || '') + '</p>' +
          '<div class="iga-form"><span>' + (i >= 21 ? '控制' : '藝術形態') + '</span>' + esc(FORM[i] || '') + '</div>' +
          '<div class="iga-halls" aria-label="在四座展館的樣子">' + MAP_HALLS.map(function (hk, j) {
            var H = HBY[hk], fb = HALL_FALLBACK[hk], sw = H ? H.sw : fb[1], zh = H ? H.zh : fb[0];
            return '<div class="iga-hl' + (S.hall === hk ? ' cur' : '') + '"><i style="background:linear-gradient(90deg,' + sw[1] + ',' + sw[2] + ',' + (sw[3] || sw[2]) + ')"></i><small>' + esc(zh) + '</small><b>' + esc(MAP[i][j]) + '</b>' + (S.hall === hk ? '<em>目前展館</em>' : '') + '</div>';
          }).join('') + '</div>' +
          '<div class="iga-now"><div class="iga-v">' + (vt ? '<b class="' + (S.style === 'plaque' ? 'plq' : S.style === 'text' ? 'txt' : '') + '">' + esc(vt) + '</b>' : '<b class="txt">—</b>') +
          '<span>' + (vt ? esc(WS.band(v)) + ' · ' + arrow(i) : '數值已隱藏') + '</span></div>' +
          '<div class="iga-spark"><small>近 7 天</small><svg viewBox="0 0 160 40" preserveAspectRatio="none" data-sp="' + i + '"></svg></div></div>' +
          '<button class="iga-more" data-gx="a-open" data-v="' + i + '">在展館裡看<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>' +
          '</article>';
      });
      h += '</section>';
    });
    return h;
  }
  function listHtml() {
    var h = '<div class="iga-list">';
    GROUPS.forEach(function (g) {
      h += '<div class="iga-lh"><b>' + esc(g.zh) + '</b><small>' + esc((GINFO[g.key] || [''])[0]) + '</small></div>';
      DEFS.forEach(function (d, i) {
        if (d.g !== g.key) return;
        var v = S.snap.values[i], vt = valText(v);
        h += '<button class="iga-li" data-gx="a-card" data-v="' + i + '" style="--c:' + d.c + '"><span class="iga-orb sm" aria-hidden="true"></span>' +
          '<span class="t"><b>' + esc(d.zh) + '</b><small>' + esc(d.en.charAt(0) + d.en.slice(1).toLowerCase()) + ' · ' + esc(MAP[i][Math.max(0, MAP_HALLS.indexOf(S.hall))]) + '</small></span>' +
          '<span class="v' + (S.style === 'plaque' ? ' plq' : '') + '">' + esc(vt || '—') + '</span>' +
          '<svg class="sp" viewBox="0 0 160 40" preserveAspectRatio="none" data-sp="' + i + '"></svg><svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>';
      });
    });
    return h + '</div>';
  }
  function atlasBody() {
    return atlasHead() + '<div id="iga-body">' + (AT.view === 'list' ? listHtml() : cardsHtml()) + '</div>' +
      '<p class="ig-note iga-end">' + esc(WS.NOTICE) + '這裡不做排名，也不會把任何狀態變成你的責任。曲線只用真的存下來的快照；中間沒有資料的地方畫成虛線，只是視覺上的連接。</p>';
  }
  function openAtlas() {
    if (!S.snap) { toast('還在讀取角色狀態，稍等一下'); return; }
    AT.hs = null;
    openFull('情緒圖譜', 'EMOTION ATLAS', '情緒圖譜', '<div class="iga" id="iga">' + atlasBody() + '</div>', 'iga-sheet');
    pauseMain(true);
    var sb = sheetBody(); if (sb) sb.addEventListener('scroll', atlasScroll, { passive: true });
    var now = Date.now(), from = now - 7 * 864e5, cid = S.cid;
    AT.from = from; AT.to = now;
    WS.history(cid, from, now).then(function (hs) { if (!S.snap || cid !== S.cid) return; AT.hs = hs || []; drawSparks(); });
  }
  function drawSparks() {
    if (!AT.hs) return;
    var svgs = sheetWrap.querySelectorAll('#iga svg[data-sp]');
    for (var k = 0; k < svgs.length; k++) spark(svgs[k], AT.hs, +svgs[k].getAttribute('data-sp'), AT.from, AT.to);
  }
  function atlasView(v, focus) {
    if (v === AT.view && focus == null) return;
    AT.view = v;
    var body = document.getElementById('iga-body'); if (!body) return;
    body.innerHTML = v === 'list' ? listHtml() : cardsHtml();
    document.querySelectorAll('#iga [data-gx="a-view"]').forEach(function (b) { var on = b.getAttribute('data-v') === v; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
    drawSparks();
    if (focus != null) setTimeout(function () { atlasGo(focus); }, 30);
  }
  var scrT = 0;
  /** 元素在抽屜捲動內容裡的位置（設計稿像素；畫面被外殼縮放也算得準） */
  function relTop(el, sb) {
    var r = sb.getBoundingClientRect(), k = r.height / (sb.offsetHeight || 1) || 1;
    return (el.getBoundingClientRect().top - r.top) / k + sb.scrollTop;
  }
  function atlasScroll() {
    if (scrT) return;
    scrT = requestAnimationFrame(function () {
      scrT = 0;
      var sb = sheetBody(); if (!sb) return;
      var nav = sb.querySelector('.iga-nav'); if (!nav) return;
      var navH = nav.offsetHeight;
      var secs = sb.querySelectorAll('.iga-sec'), cur = null, y = sb.scrollTop + navH + 40;
      for (var k = 0; k < secs.length; k++) if (relTop(secs[k], sb) <= y) cur = secs[k].getAttribute('data-sec');
      if (sb.scrollTop + sb.clientHeight >= sb.scrollHeight - 4 && secs.length) cur = secs[secs.length - 1].getAttribute('data-sec');
      if (!cur) cur = GROUPS[0].key;
      var r0 = sb.getBoundingClientRect(), r1 = nav.getBoundingClientRect(); nav.classList.toggle('stuck', r1.top - r0.top < 1 && sb.scrollTop > 20);
      var chips = sb.querySelectorAll('.iga-nav .ig-chip');
      for (var j = 0; j < chips.length; j++) {
        var on = chips[j].getAttribute('data-v') === cur;
        if (on !== chips[j].classList.contains('on')) { chips[j].classList.toggle('on', on); if (on && nav.scrollTo) nav.scrollTo({ left: Math.max(0, chips[j].offsetLeft - 60), behavior: REDUCE ? 'auto' : 'smooth' }); }
      }
    });
  }
  /** 近 7 天小曲線：超過 12 小時沒有快照的地方畫虛線；實線底下用由上往下淡出的漸層 */
  function spark(svg, hs, i, from, to) {
    var pts = hs.filter(function (x) { return x && x.v && typeof x.v[i] === 'number'; });
    var card = svg.closest('.iga-spark');
    if (!pts.length) { if (card) { card.classList.add('empty'); svg.outerHTML = '<span class="iga-none">暫無資料</span>'; } else svg.outerHTML = '<span class="iga-none sm">暫無資料</span>'; return; }
    var X = function (t) { return 2 + (t - from) / (to - from) * 156; }, Y = function (v) { return 36 - v / 100 * 32; };
    var c = DEFS[i].c, gid = 'igsg' + i + (card ? 'c' : 'l'), out = '<defs><linearGradient id="' + gid + '" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="' + c + '" stop-opacity=".26"/><stop offset="1" stop-color="' + c + '" stop-opacity="0"/></linearGradient></defs>';
    out += '<line x1="2" x2="158" y1="' + Y(50) + '" y2="' + Y(50) + '" class="mid"/>';
    var seg = [], solid = [], dash = [];
    for (var k = 0; k < pts.length; k++) {
      var p = pts[k], q = pts[k - 1];
      if (q && p.at - q.at > 12 * 3600e3) { dash.push('M' + X(q.at).toFixed(1) + ' ' + Y(q.v[i]).toFixed(1) + 'L' + X(p.at).toFixed(1) + ' ' + Y(p.v[i]).toFixed(1)); if (seg.length) solid.push(seg); seg = []; }
      seg.push([X(p.at), Y(p.v[i])]);
    }
    if (seg.length) solid.push(seg);
    out += solid.map(function (s2) {
      if (s2.length < 2) return '';
      return '<path d="M' + s2[0][0].toFixed(1) + ' 40L' + s2.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('L') + 'L' + s2[s2.length - 1][0].toFixed(1) + ' 40Z" fill="url(#' + gid + ')"/>';
    }).join('');
    out += dash.map(function (d) { return '<path d="' + d + '" stroke="' + c + '" stroke-opacity=".45" stroke-dasharray="2 3" fill="none" stroke-width="1.2"/>'; }).join('');
    out += solid.map(function (s2) { return s2.length > 1 ? '<path d="M' + s2.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('L') + '" stroke="' + c + '" fill="none" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>' : ''; }).join('');
    var lp = pts[pts.length - 1];
    out += '<circle cx="' + X(lp.at).toFixed(1) + '" cy="' + Y(lp.v[i]).toFixed(1) + '" r="5" fill="' + c + '" opacity=".22"/><circle cx="' + X(lp.at).toFixed(1) + '" cy="' + Y(lp.v[i]).toFixed(1) + '" r="2.4" fill="' + c + '"/>';
    svg.innerHTML = out;
    if (pts.length === 1 && card) { var s = card.querySelector('small'); if (s) s.textContent = '近 7 天 · 只有 1 筆'; }
  }
  function atlasJump(key) {
    var sb = sheetBody(), sec = sb && sb.querySelector('.iga-sec[data-sec="' + key + '"]');
    if (!sec) return;
    var nav = sb.querySelector('.iga-nav');
    sb.scrollTo({ top: Math.max(0, relTop(sec, sb) - (nav ? nav.offsetHeight : 0) - 10), behavior: REDUCE ? 'auto' : 'smooth' });
  }
  function atlasGo(i) {
    if (AT.view !== 'cards') { atlasView('cards', i); return; }
    var sb = sheetBody(), el = document.getElementById('iga-' + i); if (!sb || !el) return;
    var nav = sb.querySelector('.iga-nav');
    sb.scrollTo({ top: Math.max(0, relTop(el, sb) - (nav ? nav.offsetHeight : 0) - 12), behavior: REDUCE ? 'auto' : 'smooth' });
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  }
  function atlasOpen(i) {
    var d = DEFS[i]; if (!d) return;
    IGX.closeSheet(); S.cat = d.g; IGX.paint();
    setTimeout(function () {
      var el = root.querySelector('.ig-vals [data-g="val"][data-v="' + i + '"]') || root.querySelector('[data-g="val"][data-v="' + i + '"]');
      if (el) { if (el.scrollIntoView) el.scrollIntoView({ inline: 'center', block: 'nearest' }); el.click(); }
    }, REDUCE ? 30 : 340);
  }

  // =====================================================================
  //  沉浸空間 IMMERSION
  // =====================================================================
  var I = { on: false, leaving: false, snd: false, audio: null, raf: 0, ctx: null, t: 0, last: 0, prevAuto: true, veil: null, drag: null, H: null, size: '', spec: null };
  function openImmersion() {
    if (!window.IG3D || !window.IG3D.ctx()) { toast('作品還沒準備好，稍等一下'); return; }
    var ok = !!(window.AudioContext || window.webkitAudioContext);
    I.snd = false;   // 每次都從「關」開始，要點了才出聲
    var h = '<div class="igi-pre"><div class="ig-k">沉浸空間</div><div class="ig-h">只留下作品</div>' +
      '<p class="ig-p">介面會全部收起，鏡頭在展廳裡緩慢漂移。<br>輕觸畫面或按返回，就會回來。</p>' +
      '<div class="igi-row"><div><b>環境聲</b><small>' + (ok ? '即時合成的柔和長音，隨角色狀態與展館變化' : '這台裝置不支援即時合成的聲音') + '</small></div>' +
      '<button class="igi-sw' + (I.snd && ok ? ' on' : '') + '" role="switch" aria-checked="' + (I.snd && ok) + '" aria-label="環境聲" data-gx="i-snd"' + (ok ? '' : ' disabled') + '><i></i></button></div>' +
      '<p class="ig-note">環境聲預設關閉，打開才會出聲。拖曳畫面可以輕輕轉動作品。</p>' +
      '<div class="ig-foot2"><button class="ig-btn" data-g="close">取消</button><button class="ig-btn pri" data-gx="i-go">進入沉浸</button></div></div>';
    IGX.openSheet(h, '沉浸空間');
  }
  function enterImmersion(ac) {
    if (I.on) return;
    var cx = window.IG3D && window.IG3D.ctx();
    if (!cx) { toast('作品還沒準備好'); if (ac) try { ac.close(); } catch (e) { /* 略過 */ } return; }
    I.on = true; I.leaving = false; I.ctx = null; I.t = 0; I.H = null; I.size = '';
    I.prevAuto = S.tools ? S.tools.auto !== false : true;
    S.immersive = true;
    root.classList.add('igi-anim', 'igi-hide', 'igi-fade');
    var veil = document.createElement('div');
    veil.className = 'igi-veil'; veil.setAttribute('role', 'button'); veil.setAttribute('aria-label', '輕觸離開沉浸模式'); veil.tabIndex = 0;
    veil.innerHTML = '<span class="igi-hint">輕觸畫面離開</span>';
    root.appendChild(veil); I.veil = veil;
    veilEvents(veil);
    setTimeout(function () {
      if (!I.on) return;
      root.classList.add('igi-on');
      requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.remove('igi-fade'); }); });
      drift();
      if (ac) I.audio = ambient(ac, S.snap ? S.snap.values : [], S.hall);
      try { veil.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
    }, REDUCE ? 40 : 440);
  }
  function exitImmersion() {
    if (!I.on || I.leaving) return;
    I.leaving = true;
    if (I.audio) { I.audio.stop(); I.audio = null; }
    root.classList.add('igi-fade');
    setTimeout(function () {
      cancelAnimationFrame(I.raf); I.raf = 0;
      if (V.spec === I.spec) viewUnhook();
      if (I.ctx && I.ctx.state) I.ctx.state.immersive = false;
      S.immersive = false;
      if (window.IG3D) window.IG3D.set('auto', I.prevAuto);
      root.classList.remove('igi-on');
      if (I.veil) { I.veil.remove(); I.veil = null; }
      requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.remove('igi-fade', 'igi-hide'); }); });
      setTimeout(function () { if (!I.on) root.classList.remove('igi-anim'); }, 900);
      I.on = false; I.leaving = false; I.ctx = null; I.spec = null;
    }, REDUCE ? 40 : 440);
  }
  /** 全螢幕直式畫面比較窄：依作品的外接圓柱算出放寬後的視角，轉到哪個角度都不會被切掉。
   *  用展館此刻自己的相機位置來算（有的展館會依畫面比例自己把相機拉遠），兩邊不會重複放寬 */
  function immersionFov(c, H, aspect, cheap) {
    var b = H && H.n >= 8 ? hullBox(c, H, cheap) : null; if (!b) return null;
    var t = Math.max(Math.abs(b[2]), Math.abs(b[3]), Math.abs(b[0]) / aspect, Math.abs(b[1]) / aspect) * 1.12;
    var f = 2 * Math.atan(t) / D2R;
    return Math.max(c.cam.fov * 0.85, Math.min(80, f));
  }
  /** 鏡頭緩慢漂移：在相機自己的座標裡左右、上下與遠近各走自己的慢週期，始終看著作品中心；頭幾秒慢慢加入 */
  function driftMove(cam, s, c) {
    var T = window.IG3D.T, t = I.t, amp = (REDUCE ? 0.2 : 1) * Math.min(1, t / 7);
    amp = amp * amp * (3 - 2 * amp);
    var fwd = new T.Vector3(0, 0, -1).applyQuaternion(s.q), right = new T.Vector3(1, 0, 0).applyQuaternion(s.q), up = new T.Vector3(0, 1, 0).applyQuaternion(s.q);
    var ctr = new T.Vector3().setFromMatrixPosition(c.world.matrixWorld), d = Math.max(1, ctr.clone().sub(s.p).dot(fwd));
    var aim = s.p.clone().addScaledVector(fwd, d);
    var ox = Math.sin(t * 0.083) * 0.08 * amp, oy = Math.sin(t * 0.059 + 1.1) * 0.045 * amp, oz = (0.5 - 0.5 * Math.cos(t * 0.043)) * 0.07 * amp;
    cam.position.copy(s.p).addScaledVector(right, ox * d).addScaledVector(up, oy * d).addScaledVector(fwd, -oz * d);
    cam.lookAt(aim);
  }
  function drift() {
    I.last = performance.now();
    I.spec = { fov: null, move: driftMove };
    var tick = function (now) {
      if (!I.on) return;
      var dt = Math.min(0.25, Math.max(0, (now - I.last) / 1000)); I.last = now; I.t += dt;
      var c = window.IG3D && window.IG3D.ctx();
      if (c && c !== I.ctx) {
        if (I.ctx && I.ctx.state) I.ctx.state.immersive = false;
        I.ctx = c; I.size = ''; c.state.immersive = true; window.IG3D.set('auto', true);
        try { I.H = hullOf(c); } catch (e) { I.H = null; }
        viewHook(c); V.spec = I.spec;
      }
      if (c && c.el && !I.leaving) {
        // 每一幀依展館此刻的相機重算需要的視角，再平滑地靠過去（畫面尺寸一變就直接到位）
        var w = c.el.clientWidth, h = c.el.clientHeight, key = w + 'x' + h, f = null;
        if (w && h) { try { f = immersionFov(c, I.H, w / h, key === I.size); } catch (e) { f = null; } }
        if (f) I.spec.fov = key !== I.size || !I.spec.fov ? f : I.spec.fov + (f - I.spec.fov) * Math.min(1, dt * 2.5);
        I.size = key;
      }
      I.raf = requestAnimationFrame(tick);
    };
    I.raf = requestAnimationFrame(tick);
  }
  function veilEvents(v) {
    v.addEventListener('pointerdown', function (e) {
      I.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: e.timeStamp, moved: false };
      try { v.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
    });
    v.addEventListener('pointermove', function (e) {
      var d = I.drag; if (!d || d.id !== e.pointerId) return;
      var dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY;
      if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 9) d.moved = true;
      var c = window.IG3D && window.IG3D.ctx();
      if (d.moved && c) { c.state.ry += dx * 0.006; c.state.rx = Math.max(-0.8, Math.min(0.9, c.state.rx + dy * 0.003)); }
    });
    var up = function (e) {
      var d = I.drag; if (!d || d.id !== e.pointerId) return; I.drag = null;
      if (!d.moved && e.type === 'pointerup' && e.timeStamp - d.t < 700) exitImmersion();
    };
    v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up);
    v.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); exitImmersion(); } });
  }
  document.addEventListener('keydown', function (e) { if (I.on && (e.key === 'Escape' || e.key === 'Backspace')) { e.preventDefault(); exitImmersion(); } });
  // 外殼的返回（邊緣右滑、返回鍵）會先問 WOS.handleBack：沉浸中就先退出沉浸
  (function hookBack() {
    var W = window.WOS; if (!W || typeof W.handleBack !== 'function') return;
    var orig = W.handleBack;
    try { W.handleBack = function () { if (I.on) { exitImmersion(); return true; } return orig.apply(this, arguments); }; } catch (e) { /* 略過 */ }
  })();
  document.addEventListener('visibilitychange', function () { if (I.audio) I.audio.pause(document.hidden); });

  // ---------- 環境聲：WebAudio 即時合成 ----------
  function makeAudio() {
    var A = window.AudioContext || window.webkitAudioContext; if (!A) return null;
    try { var ac = new A(); if (ac.state === 'suspended' && ac.resume) ac.resume(); return ac; } catch (e) { return null; }
  }
  function impulse(ac, sec, decay) {
    var len = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(2, len, ac.sampleRate);
    for (var ch = 0; ch < 2; ch++) { var d = b.getChannelData(ch); for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return b;
  }
  function noiseBuf(ac, sec, brown) {
    var b = ac.createBuffer(1, Math.floor(ac.sampleRate * sec), ac.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < d.length; i++) { var w = Math.random() * 2 - 1; if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; } else d[i] = w; }
    return b;
  }
  /** 柔和的持續長音：愉悅度決定和聲明暗與濾波亮度，喚醒度決定流動的快慢與空氣聲，穩定度決定音色的微微晃動；
   *  展館各加一層自己的聲音：午夜序曲的玻璃泛音、黑色雕塑的低沉共鳴、液態銀河的水波與液滴、玻璃花房的風鈴、微風與鋼琴 */
  function ambient(ac, vals, hall) {
    var val = (vals[21] == null ? 50 : vals[21]) / 100, aro = (vals[22] == null ? 50 : vals[22]) / 100, stab = (vals[23] == null ? 60 : vals[23]) / 100;
    var t0 = ac.currentTime + 0.05, oscs = [], timers = [], alive = true;
    var master = ac.createGain(); master.gain.setValueAtTime(0, t0); master.gain.linearRampToValueAtTime(0.85, t0 + 4.5);
    var comp = ac.createDynamicsCompressor(); comp.threshold.value = -20; comp.knee.value = 18; comp.ratio.value = 3.5; comp.attack.value = 0.05; comp.release.value = 0.6;
    comp.connect(master); master.connect(ac.destination);
    var verb = ac.createConvolver(); verb.buffer = impulse(ac, hall === 'sculpture' ? 4.2 : hall === 'galaxy' ? 3.8 : 3.4, 2.6);
    var wet = ac.createGain(); wet.gain.value = 0.55; verb.connect(wet); wet.connect(comp);
    // 長音
    var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5; lp.frequency.value = 360 + val * 1300 + aro * 380;
    var dry = ac.createGain(); dry.gain.value = hall === 'conservatory' ? 0.5 : 0.62; lp.connect(dry); dry.connect(comp); lp.connect(verb);
    var lfo = ac.createOscillator(), lfoG = ac.createGain(); lfo.frequency.value = 0.025 + aro * 0.14; lfoG.gain.value = 110 + aro * 360; lfo.connect(lfoG); lfoG.connect(lp.frequency); lfo.start(t0); oscs.push(lfo);
    var rootHz = { midnight: 110, sculpture: 87.31, galaxy: 98, conservatory: 130.81 }[hall] || 110;
    var iv = val >= 0.62 ? [0, 7, 12, 16, 23] : val >= 0.38 ? [0, 7, 12, 14, 19] : [0, 7, 12, 15, 22];
    var spread = 3 + (1 - stab) * 13;
    iv.forEach(function (s, k) {
      var f = rootHz * Math.pow(2, s / 12), vg = ac.createGain(), lvl = (k === 0 ? 0.05 : 0.034) / (1 + k * 0.18);
      vg.gain.value = lvl; vg.connect(lp);
      [-1, 1].forEach(function (sg, j) {
        var o = ac.createOscillator(); o.type = j ? 'triangle' : 'sine'; o.frequency.value = f; o.detune.value = sg * spread * (0.6 + k * 0.12);
        var og = ac.createGain(); og.gain.value = j ? 0.55 : 1; o.connect(og); og.connect(vg); o.start(t0); oscs.push(o);
      });
      var al = ac.createOscillator(), ag = ac.createGain(); al.frequency.value = (0.03 + k * 0.013) * (0.6 + aro); ag.gain.value = lvl * 0.45; al.connect(ag); ag.connect(vg.gain); al.start(t0 + k * 0.7); oscs.push(al);
    });
    // 空氣聲（濾過的噪音）
    var ns = ac.createBufferSource(); ns.buffer = noiseBuf(ac, 2, false); ns.loop = true;
    var bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900 + val * 1800; bp.Q.value = 0.6;
    var ng = ac.createGain(); ng.gain.value = 0.004 + aro * 0.013;
    ns.connect(bp); bp.connect(ng); ng.connect(comp); ng.connect(verb); ns.start(t0); oscs.push(ns);
    var bellBus = ac.createGain(); bellBus.gain.value = 0.9; bellBus.connect(verb); var bellDry = ac.createGain(); bellDry.gain.value = 0.22; bellBus.connect(bellDry); bellDry.connect(comp);
    var penta = val >= 0.5 ? [0, 2, 4, 7, 9, 12, 14] : [0, 3, 5, 7, 10, 12, 15];
    var pick = function (arr) { return arr[Math.floor(Math.random() * arr.length)]; };
    var every = function (fn, first, gap) { function run() { if (!alive) return; if (ac.state === 'running') fn(ac.currentTime); timers.push(setTimeout(run, gap() * 1000)); } timers.push(setTimeout(run, first)); };
    // 一聲柔和的泛音：partials＝[倍數, 音量]
    var tone = function (now, f, peak, decay, partials, bus) {
      var g = ac.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(peak, now + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, now + decay);
      g.connect(bus || bellBus);
      partials.forEach(function (p) { var o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f * p[0]; var og = ac.createGain(); og.gain.value = p[1]; o.connect(og); og.connect(g); o.start(now); o.stop(now + decay + 0.1); });
    };
    if (hall === 'galaxy') {
      // 水波：很低的棕色噪音，像水面一樣慢慢起伏
      var ws = ac.createBufferSource(); ws.buffer = noiseBuf(ac, 4, true); ws.loop = true;
      var wl = ac.createBiquadFilter(); wl.type = 'lowpass'; wl.frequency.value = 320 + val * 260; wl.Q.value = 0.3;
      var wg = ac.createGain(); wg.gain.value = 0.05 + aro * 0.03;
      var wlfo = ac.createOscillator(), wlg = ac.createGain(); wlfo.frequency.value = 0.06 + aro * 0.08; wlg.gain.value = 0.03; wlfo.connect(wlg); wlg.connect(wg.gain);
      ws.connect(wl); wl.connect(wg); wg.connect(comp); wg.connect(verb); ws.start(t0); wlfo.start(t0); oscs.push(ws, wlfo);
      // 液滴：偶爾一顆圓潤、往下滑的短音
      every(function (now) {
        var f0 = 820 + Math.random() * 640, o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(f0, now); o.frequency.exponentialRampToValueAtTime(f0 * 0.52, now + 0.11);
        g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.03 + Math.random() * 0.015, now + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
        o.connect(g); g.connect(bellBus); o.start(now); o.stop(now + 0.4);
      }, 1800, function () { return (6 - aro * 3.5) * (0.5 + Math.random()); });
      every(function (now) { tone(now, rootHz * 4 * Math.pow(2, pick(penta) / 12), 0.022, 3.2, [[1, 1], [2.76, 0.12]]); }, 4200, function () { return (11 - aro * 5) * (0.6 + Math.random() * 0.8); });
    } else if (hall === 'conservatory') {
      // 微風與葉聲：高一點的帶通噪音，緩慢起伏
      var bs = ac.createBufferSource(); bs.buffer = noiseBuf(ac, 3, false); bs.loop = true;
      var bf = ac.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 2200 + val * 1400; bf.Q.value = 0.45;
      var bg = ac.createGain(); bg.gain.value = 0.006 + aro * 0.006;
      var blfo = ac.createOscillator(), blg = ac.createGain(); blfo.frequency.value = 0.045 + aro * 0.05; blg.gain.value = 0.006; blfo.connect(blg); blg.connect(bg.gain);
      bs.connect(bf); bf.connect(bg); bg.connect(comp); bg.connect(verb); bs.start(t0); blfo.start(t0); oscs.push(bs, blfo);
      // 風鈴：幾個不和諧的高泛音，長長的尾音，偶爾連著響兩三聲
      every(function (now) {
        var n = 1 + Math.floor(Math.random() * 3);
        for (var q = 0; q < n; q++) tone(now + q * (0.12 + Math.random() * 0.2), rootHz * 8 * Math.pow(2, pick(penta) / 12), 0.014 + Math.random() * 0.008, 4.2, [[1, 1], [2.32, 0.28], [4.25, 0.12]]);
      }, 2400, function () { return (7 - aro * 3.5) * (0.6 + Math.random() * 0.8); });
      // 鋼琴：很少出現的一個柔和單音
      every(function (now) { tone(now, rootHz * 2 * Math.pow(2, pick(penta) / 12), 0.034, 5.2, [[1, 1], [2, 0.32], [3, 0.12], [4, 0.05]]); }, 6500, function () { return (16 - aro * 6) * (0.7 + Math.random() * 0.6); });
    } else {
      // 午夜序曲：玻璃泛音；黑色雕塑：低沉一點、短一點的石頭共鳴
      var bellOct = hall === 'sculpture' ? 2 : 4;
      every(function (now) {
        tone(now, rootHz * bellOct * Math.pow(2, pick(penta) / 12), 0.028 + Math.random() * 0.014, hall === 'sculpture' ? 2.2 : 3.6, [[1, 1], [hall === 'sculpture' ? 2.0 : 2.76, 0.18]]);
      }, 2600, function () { return (9 - aro * 6) * (0.6 + Math.random() * 0.8); });
    }
    return {
      stop: function () {
        alive = false; timers.forEach(clearTimeout);
        try { var n = ac.currentTime; master.gain.cancelScheduledValues(n); master.gain.setValueAtTime(master.gain.value, n); master.gain.linearRampToValueAtTime(0, n + 1.3); } catch (e) { /* 略過 */ }
        setTimeout(function () { oscs.forEach(function (o) { try { o.stop(); } catch (e) { /* 略過 */ } }); try { ac.close(); } catch (e) { /* 略過 */ } }, 1500);
      },
      pause: function (hidden) { try { if (hidden) ac.suspend(); else ac.resume(); } catch (e) { /* 略過 */ } }
    };
  }

  // =====================================================================
  //  事件
  // =====================================================================
  // 隱藏角色名時：按住頭像可以暫時看到名字（放開就收起來，也不會切換選取）
  var peekT = 0;
  root.addEventListener('pointerdown', function (e) {
    var w = e.target.closest && e.target.closest('#igp .igp-pick.hide .igp-who'); if (!w) return;
    clearTimeout(peekT); P.peek = false;
    peekT = setTimeout(function () { w.classList.add('peek'); P.peek = true; }, 380);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) {
    root.addEventListener(t, function () { clearTimeout(peekT); document.querySelectorAll('#igp .igp-who.peek').forEach(function (x) { x.classList.remove('peek'); }); }, true);
  });
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-gx]'); if (!b || !root.contains(b)) return;
    var a = b.getAttribute('data-gx'), v = b.getAttribute('data-v');
    switch (a) {
      case 'p-tog':
        if (P.peek) { P.peek = false; break; }
        var id = b.getAttribute('data-id'), at = P.ids.indexOf(id);
        if (at >= 0) P.ids.splice(at, 1);
        else if (P.ids.length >= 4) { toast('最多並列 4 位'); break; }
        else P.ids.push(id);
        P.snaps = null; pSave(); renderPick(true);
        break;
      case 'p-hall0':
        if (v === 'diff') P.mat = P.mat === 'diff' ? 'same' : 'diff'; else { P.hall = v; P.mat = 'same'; }
        pSave(); renderPick(true); break;
      case 'p-go': if (P.ids.length >= 2) startExhibit(); break;
      case 'p-back': renderPick(false); break;
      case 'p-hall':
        if (v === 'diff') { if (P.mat === 'diff') break; P.mat = 'diff'; }
        else { if (P.mat !== 'diff' && v === P.hall) break; P.hall = v; P.mat = 'same'; }
        pSave(); startExhibit(); break;
      case 'p-chall':
        e.stopPropagation();
        var cid = b.getAttribute('data-id'), ck = P.ids.indexOf(cid), hs = openHalls().map(function (x) { return x.k; });
        var curH = hallOfCell(cid, ck); P.chall[cid] = hs[(hs.indexOf(curH) + 1) % hs.length]; pSave(); startExhibit(true);
        break;
      case 'p-form':
        if (v === P.form) break;
        P.form = v; pSave();
        if (v === 'ring') { P.ring.th = ringBase(); P.ring.target = null; P.ring.hold = performance.now() + 2500; }
        b.parentNode.querySelectorAll('[data-gx="p-form"]').forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); });
        paintWall();
        break;
      case 'p-play':
        // 有單獨轉過的作品：先轉回同步的角度（走最短的那一邊），再一起轉
        if (P.cells.some(function (c) { return Math.abs(c.off) > 0.02; })) { P.cells.forEach(function (c) { c.off = ((c.off % F) + F * 1.5) % F - F / 2; c.sync = true; }); P.play = !REDUCE || P.play; }
        else P.play = !P.play;
        pSave(); b.classList.toggle('on', P.play); b.setAttribute('aria-pressed', String(P.play)); setStatus();
        break;
      case 'p-open':
        if (Date.now() - P.dragEnd < 400) break;
        if (b.closest('.igp-rc') && !b.closest('.igp-rc.front')) { ringTo(+b.closest('.igp-rc').getAttribute('data-k')); break; }
        goChar(b.getAttribute('data-id')); break;
      case 'a-jump': atlasJump(v); break;
      case 'a-go': atlasGo(+v); break;
      case 'a-card': atlasView('cards', +v); break;
      case 'a-view': atlasView(v); break;
      case 'a-open': atlasOpen(+v); break;
      case 'i-snd':
        if (IGX.A11Y && IGX.A11Y.soundOff) { toast('音效已在設定裡關閉'); break; }
        I.snd = !I.snd; b.classList.toggle('on', I.snd); b.setAttribute('aria-checked', String(I.snd));
        break;
      case 'i-go':
        var ac = I.snd ? makeAudio() : null;   // 要在點擊當下建立，瀏覽器才允許出聲
        if (ac && window.IGAudio && window.IGAudio.get().on) window.IGAudio.enable(false);   // 沉浸空間有自己的環境聲，避免和展館的環境音疊在一起
        if (I.snd && !ac) toast('這台裝置沒辦法播放環境聲');
        IGX.closeSheet();
        setTimeout(function () { enterImmersion(ac); }, REDUCE ? 20 : 300);
        break;
    }
  });

  IGX.register({ key: 'parallel', en: 'PARALLEL GALLERY', zh: '多角色展廳', desc: '2 到 4 位角色並列展出此刻的心象：雙展台、對稱展廳、環形展廳。不排名、不比較。', open: openParallel });
  IGX.register({ key: 'atlas', en: 'EMOTION ATLAS', zh: '情緒圖譜', desc: '24 項模擬狀態的顏色與意義，以及它們在四座展館裡各自的樣子。', open: openAtlas });
  IGX.register({ key: 'immersion', en: 'IMMERSION', zh: '沉浸空間', desc: '收起所有介面，只留下作品與緩慢漂移的鏡頭；可以打開柔和的環境聲。', open: openImmersion });
})();
