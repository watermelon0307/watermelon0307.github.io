/* 畫室 BRUSH STUDIO
 * 免費的圓頭筆、馬克筆、橡皮擦；商城的四支筆刷（鉛筆素描、奶油水彩、星塵光筆、厚塗油彩）買了就能用，
 * 還沒買的可以試用 24 小時（看一支自願的廣告；會員免廣告；還沒確認成年的人不放廣告、每天一次免廣告試用，見 brush-trial.js）。
 * 試用到期只會鎖回筆刷，已經畫好的作品不受影響（作品存的是筆畫，重畫時不檢查鎖）。
 *
 * 作品存在這台裝置：IndexedDB warmth-paint（works：筆畫、紙、縮圖）；localStorage warmth.paint.last（上次開的那張）、warmth.paint.look（筆、顏色、粗細、紙）。
 * 網址 #brush=butter：直接選那支筆（商城的「去畫室試畫」）。
 */
(function () {
  'use strict';
  var W = window.WOS, B = window.WarmthBrush, TR = window.WarmthTrial;
  var root = document.getElementById('ptroot'), stage = document.getElementById('ptstage');
  var cvPaper = document.getElementById('ptpaper'), cvInk = document.getElementById('ptink'), cvLive = document.getElementById('ptlive');
  var xPaper = cvPaper.getContext('2d'), xInk = cvInk.getContext('2d'), xLive = cvLive.getContext('2d');
  var sheetWrap = document.getElementById('ptsheet'), toastEl = document.getElementById('pttoast'), hintEl = document.getElementById('pthint');
  var DPR = Math.min(2, window.devicePixelRatio || 1);
  var COLORS = ['#2B2B33', '#F4F1EA', '#E8636B', '#F2A65A', '#F2D16B', '#7FC98F', '#5FB8C9', '#5B7FD6', '#9C7BEA', '#E88FB8', '#8A6B4A'];
  var PAPER_ORDER = ['cream', 'lilac', 'night'], PAPER_NAME = { cream: '奶油紙', lilac: '藕紫紙', night: '夜色紙' };
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; }
  var tT = 0;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 2800); }
  function hhmm(t) { var d = new Date(t); return (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes(); }
  var LOOK = (function () { try { return JSON.parse(lsGet('warmth.paint.look', '{}')) || {}; } catch (e) { return {}; } })();
  var S = { brush: 'round', color: LOOK.color || '#2B2B33', size: +LOOK.size || 10, paper: LOOK.paper || 'cream', strokes: [], redo: [], owned: {}, workId: null, dirty: false, cur: null };
  if (LOOK.brush && B.BY[LOOK.brush] && B.BY[LOOK.brush].free) S.brush = LOOK.brush;
  function saveLook() { lsSet('warmth.paint.look', JSON.stringify({ brush: B.BY[S.brush].free ? S.brush : 'round', color: S.color, size: S.size, paper: S.paper })); }

  // ---------- 鎖 ----------
  function state(id) {
    var b = B.BY[id];
    if (b.free) return { use: true, kind: 'free' };
    if (S.owned[b.sku]) return { use: true, kind: 'owned' };
    var u = TR.until(b.sku);
    if (u) return { use: true, kind: 'trial', until: u };
    return { use: false, kind: 'locked' };
  }

  // ---------- 畫布 ----------
  var tmp = document.createElement('canvas');
  function fit() {
    var w = Math.round(stage.clientWidth * DPR), h = Math.round(stage.clientHeight * DPR);
    if (!w || !h) return;
    [cvPaper, cvInk, cvLive].forEach(function (c) { c.width = w; c.height = h; });
    drawPaper(); redraw();
  }
  function drawPaper() {
    B.paper(xPaper, cvPaper.width, cvPaper.height, S.paper, DPR);
    stage.style.background = B.PAPERS[S.paper];
    document.getElementById('ptpdot').style.background = B.PAPERS[S.paper];
  }
  function redraw() {
    xInk.clearRect(0, 0, cvInk.width, cvInk.height);
    S.strokes.forEach(function (s) { B.replay(xInk, s, cvInk.width, cvInk.height, DPR, tmp); });
    tools();
  }
  function pt(e) {
    var r = cvLive.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * cvLive.width, y: (e.clientY - r.top) / r.height * cvLive.height, t: performance.now(), pr: e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0 };
  }
  var drawing = null;
  cvLive.addEventListener('pointerdown', function (e) {
    if (drawing || e.button > 0) return;
    var st0 = state(S.brush);
    if (!st0.use) { lockSheet(S.brush); return; }
    e.preventDefault();
    try { cvLive.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
    var seed = (Math.random() * 1e9) >>> 0, p = pt(e), layered = B.layered(S.brush);
    drawing = { id: e.pointerId, t0: p.t, prev: p, layered: layered, st: { color: S.color, size: S.size, dpr: DPR, rnd: B.rng(seed) }, s: { b: S.brush, c: S.color, s: S.size, seed: seed, pts: [] } };
    cvLive.classList.toggle('layered', layered);
    push(p);
    var tgt = layered ? xLive : xInk;
    B.stroke(tgt, S.brush, p, { x: p.x + 0.01, y: p.y + 0.01, t: p.t + 16, pr: p.pr }, drawing.st);
    hint('');
  });
  function push(p) { var d = drawing; d.s.pts.push([+(p.x / cvLive.width).toFixed(4), +(p.y / cvLive.height).toFixed(4), Math.round(p.t - d.t0), p.pr ? +p.pr.toFixed(2) : 0]); }
  cvLive.addEventListener('pointermove', function (e) {
    var d = drawing; if (!d || e.pointerId !== d.id) return;
    var list = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; if (!list.length) list = [e];
    var tgt = d.layered ? xLive : xInk;
    for (var i = 0; i < list.length; i++) {
      var p = pt(list[i]);
      if (Math.hypot(p.x - d.prev.x, p.y - d.prev.y) < 0.8 * DPR) continue;
      B.stroke(tgt, d.s.b, d.prev, p, d.st); push(p); d.prev = p;
    }
  });
  function end(e) {
    var d = drawing; if (!d || (e && e.pointerId !== d.id)) return;
    drawing = null;
    if (d.layered) { xInk.save(); xInk.globalAlpha = 0.48; xInk.drawImage(cvLive, 0, 0); xInk.restore(); xLive.clearRect(0, 0, cvLive.width, cvLive.height); cvLive.classList.remove('layered'); }
    S.strokes.push(d.s); S.redo = []; S.dirty = true;
    tools(); autosave();
  }
  cvLive.addEventListener('pointerup', end);
  cvLive.addEventListener('pointercancel', end);
  cvLive.addEventListener('lostpointercapture', end);

  // ---------- 工具列 ----------
  function tools() {
    var u = root.querySelector('[data-p="undo"]'), r = root.querySelector('[data-p="redo"]');
    if (u) u.disabled = !S.strokes.length; if (r) r.disabled = !S.redo.length;
    var dot = document.getElementById('ptsizedot');
    dot.style.setProperty('--d', Math.max(3, Math.min(24, S.size * 0.8)) + 'px'); dot.style.setProperty('--c', S.brush === 'eraser' ? '#C9CED8' : S.color);
  }
  function renderColors() {
    var el = document.getElementById('ptcolors');
    el.innerHTML = COLORS.map(function (c) { return '<button type="button" class="pt-col" data-p="color" data-c="' + c + '" style="--c:' + c + '" aria-label="顏色 ' + c + '" aria-pressed="' + (S.color.toLowerCase() === c.toLowerCase()) + '"></button>'; }).join('') +
      '<label class="pt-col pick" aria-label="自己調顏色">' + svg('<path d="M12 5v14M5 12h14"/>') + '<input type="color" id="ptpick" value="' + S.color + '"></label>';
    document.getElementById('ptpick').addEventListener('input', function (e) { setColor(e.target.value); });
  }
  function setColor(c) {
    S.color = c; saveLook(); tools();
    Array.prototype.forEach.call(document.querySelectorAll('.pt-col[data-c]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-c').toLowerCase() === c.toLowerCase())); });
    renderBrushes();
  }
  var LOCK = '<path d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z"/>';
  function renderBrushes() {
    var el = document.getElementById('ptbrushes'), x = el.scrollLeft;
    el.innerHTML = B.LIST.map(function (b) {
      var st = state(b.id);
      var tag = st.kind === 'free' ? '免費' : st.kind === 'owned' ? svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>') + '已擁有' : st.kind === 'trial' ? '試用到 ' + hhmm(st.until) : '¥' + b.price;
      return '<button type="button" class="pt-br ' + st.kind + '" data-p="brush" data-b="' + b.id + '" aria-pressed="' + (S.brush === b.id) + '" aria-label="' + esc(b.name) + (st.use ? '' : '（還沒解鎖）') + '">' +
        '<canvas data-sw="' + b.id + '"></canvas><b>' + esc(b.name) + '</b><small>' + tag + '</small>' + (st.use ? '' : '<span class="lk">' + svg(LOCK) + '</span>') + '</button>';
    }).join('');
    el.scrollLeft = x;
    Array.prototype.forEach.call(el.querySelectorAll('canvas[data-sw]'), function (c) { var id = c.getAttribute('data-sw'); B.swatch(c, id, previewColor(id), id === 'glow' ? 'night' : 'cream'); });
  }
  function previewColor(id) { var dark = /^#(1|2|3)/i.test(S.color); return id === 'glow' && dark ? '#FFE3A0' : S.color; }
  function pickBrush(id) {
    var st = state(id);
    if (!st.use) { lockSheet(id); return; }
    S.brush = id; saveLook(); tools();
    Array.prototype.forEach.call(document.querySelectorAll('.pt-br'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-b') === id)); });
    if (id === 'glow' && S.paper !== 'night') hint('星塵光筆在夜色紙上最好看', '換成夜色紙', function () { setPaper('night'); hint(''); });
    else hint('');
  }
  var hintT = 0;
  function hint(text, act, fn) {
    clearTimeout(hintT);
    if (!text) { hintEl.classList.remove('on'); return; }
    hintEl.innerHTML = esc(text) + (act ? '<button type="button" id="pthintgo">' + esc(act) + '</button>' : '');
    hintEl.classList.add('on');
    if (act) document.getElementById('pthintgo').onclick = fn;
    hintT = setTimeout(function () { hintEl.classList.remove('on'); }, 6000);
  }
  function setPaper(p) {
    if (S.paper === p) return;
    S.paper = p; S.dirty = true; saveLook(); drawPaper(); autosave();
    toast(PAPER_NAME[p]);
  }

  // ---------- 還沒解鎖的筆 ----------
  function lockSheet(id) {
    var b = B.BY[id];
    openSheet('<div class="pt-grab"></div><h2>' + esc(b.name) + '</h2><p class="sub">' + esc(b.en) + ' · ' + esc(b.desc) + '</p>' +
      '<canvas class="pt-big" id="ptbig"></canvas>' +
      '<div class="pt-price"><b>¥' + b.price + '</b><span>永久解鎖 · ' + (b.price * 500).toLocaleString('en-US') + ' 虹幣</span></div>' +
      '<div id="ptlockbtns"><div class="pt-wait"><i></i>看看你能怎麼試用…</div></div>' +
      '<button type="button" class="pt-btn pri" data-p="buy" data-sku="' + b.sku + '">' + svg('<path d="M5.5 8.5h13l-1 11.5h-11zM9 8.5V7a3 3 0 0 1 6 0v1.5"/>') + '購買 ¥' + b.price + ' · 永久解鎖</button>' +
      '<ol class="pt-rules"><li>試用 24 小時，期間可以正常畫、存檔、匯出。</li><li>到期後筆刷鎖回去，已經畫好的作品不受影響。</li><li>不會自動扣款，也不強制購買。</li></ol>', b.name);
    var big = document.getElementById('ptbig'); if (big) B.swatch(big, id, previewColor(id), id === 'glow' ? 'night' : 'cream');
    TR.how().then(function (h) {
      var box = document.getElementById('ptlockbtns'); if (!box) return;
      box.innerHTML = h === 'member' ? '<button type="button" class="pt-btn ad" data-p="trial" data-b="' + id + '">' + svg('<path d="M12 3.8l2.4 5.1 5.6.7-4.1 3.8 1 5.5-4.9-2.7-4.9 2.7 1-5.5L4 9.6l5.6-.7z"/>') + '會員免廣告 · 直接試用 24 小時</button>'
        : h === 'ad' ? '<button type="button" class="pt-btn ad" data-p="trial" data-b="' + id + '">' + svg('<path d="M4 6.5h16v11H4zM10 9.5v5l4.5-2.5z"/>') + '看一支廣告 · 免費試用 24 小時</button>'
        : h === 'free' ? '<button type="button" class="pt-btn ad" data-p="trial" data-b="' + id + '">' + svg('<path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2"/>') + '免廣告試用 24 小時（今天 1 次）</button>'
        : '<button type="button" class="pt-btn" disabled>今天的免費試用用完了，明天再來</button>';
    });
  }
  function startTrial(id, btn) {
    var b = B.BY[id];
    btn.disabled = true; btn.textContent = '準備中…';
    TR.start(b.sku, b.name).then(function (r) {
      if (!r.ok) { toast(r.msg || '沒有試用成功'); btn.disabled = false; btn.textContent = '再試一次'; return; }
      closeSheet(); renderBrushes(); pickBrush(id);
      toast((r.msg ? r.msg + '：' : '') + b.name + '可以用到明天 ' + hhmm(r.until));
    }, function () { btn.disabled = false; btn.textContent = '再試一次'; toast('沒有試用成功'); });
  }

  // ---------- 作品（IndexedDB） ----------
  var DB = (function () {
    var p = null;
    function open() {
      if (p) return p;
      p = new Promise(function (res, rej) {
        if (!window.indexedDB) { rej(new Error('no idb')); return; }
        var r = indexedDB.open('warmth-paint', 1);
        r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains('works')) r.result.createObjectStore('works', { keyPath: 'id' }); };
        r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
      });
      return p;
    }
    function tx(mode, fn) { return open().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction('works', mode), out = fn(t.objectStore('works')); t.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); }; t.onerror = function () { rej(t.error); }; }); }); }
    return {
      put: function (o) { return tx('readwrite', function (s) { s.put(o); }).catch(function () { return null; }); },
      get: function (id) { return tx('readonly', function (s) { return s.get(id); }).catch(function () { return null; }); },
      all: function () { return tx('readonly', function (s) { return s.getAll(); }).catch(function () { return []; }); },
      del: function (id) { return tx('readwrite', function (s) { s['delete'](id); }).catch(function () { return null; }); }
    };
  })();
  function composite(maxW) {
    var k = maxW ? Math.min(1, maxW / cvInk.width) : 1, c = document.createElement('canvas');
    c.width = Math.round(cvInk.width * k); c.height = Math.round(cvInk.height * k);
    var x = c.getContext('2d'); x.drawImage(cvPaper, 0, 0, c.width, c.height); x.drawImage(cvInk, 0, 0, c.width, c.height);
    return c;
  }
  var saveT = 0;
  function autosave() { clearTimeout(saveT); saveT = setTimeout(save, 2500); }
  function save() {
    clearTimeout(saveT);
    if (!S.dirty) return Promise.resolve();
    if (!S.strokes.length && !S.workId) return Promise.resolve();
    S.dirty = false;
    if (!S.workId) { S.workId = 'w' + Date.now().toString(36); lsSet('warmth.paint.last', S.workId); }
    var id = S.workId;
    return DB.get(id).then(function (old) {
      return DB.put({ id: id, paper: S.paper, strokes: S.strokes, thumb: composite(240).toDataURL('image/jpeg', 0.8), created: old ? old.created : Date.now(), updated: Date.now() });
    });
  }
  function openWork(id) {
    return save().then(function () { return DB.get(id); }).then(function (w) {
      if (!w) return;
      S.workId = w.id; S.paper = w.paper || 'cream'; S.strokes = w.strokes || []; S.redo = []; S.dirty = false;
      lsSet('warmth.paint.last', w.id); drawPaper(); redraw();
    });
  }
  function newWork() {
    return save().then(function () { S.workId = null; S.strokes = []; S.redo = []; S.dirty = false; lsSet('warmth.paint.last', ''); redraw(); });
  }
  function worksSheet() {
    save().then(function () { return DB.all(); }).then(function (list) {
      list = (list || []).sort(function (a, b) { return b.updated - a.updated; });
      openSheet('<div class="pt-grab"></div><h2>我的作品</h2><p class="sub">存在這台裝置上；換手機或清掉瀏覽器資料就不見了，喜歡的記得存成圖片。</p>' +
        '<div class="pt-works"><button type="button" class="pt-work new" data-p="new" aria-label="新的一張">' + svg('<path d="M12 5v14M5 12h14"/>') + '</button>' +
        list.map(function (w) {
          var d = new Date(w.updated);
          return '<button type="button" class="pt-work' + (w.id === S.workId ? ' cur' : '') + '" data-p="open" data-id="' + esc(w.id) + '" style="background-image:url(' + w.thumb + ')"><small>' + (d.getMonth() + 1) + '/' + d.getDate() + '</small><span class="x" data-p="delwork" data-id="' + esc(w.id) + '" role="button" aria-label="刪除">' + svg('<path d="M6 6l12 12M18 6L6 18"/>') + '</span></button>';
        }).join('') + '</div>' + (list.length ? '' : '<p class="pt-empty">還沒有作品。畫完會自動存在這裡。</p>'), '我的作品');
    });
  }
  function exportPng() {
    var c = composite(0);
    c.toBlob(function (b) {
      if (!b) { toast('存不下來'); return; }
      var d = new Date(), name = '餘溫畫室-' + d.getFullYear() + (d.getMonth() + 1) + d.getDate() + '-' + d.getHours() + d.getMinutes() + '.png';
      try {
        var f = window.File ? new File([b], name, { type: 'image/png' }) : null;
        if (f && navigator.canShare && navigator.canShare({ files: [f] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) { navigator.share({ files: [f], title: '餘溫畫室' }).catch(function () {}); return; }
      } catch (e) { /* 改用下載 */ }
      var a = document.createElement('a'), u = URL.createObjectURL(b);
      a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 3000);
      toast('存成圖片了');
    }, 'image/png');
  }

  // ---------- 面板 ----------
  var sheetT = 0;
  function openSheet(html, label) {
    clearTimeout(sheetT);
    sheetWrap.hidden = false; sheetWrap.classList.remove('out');
    sheetWrap.innerHTML = '<div class="pt-dim" data-p="close"></div><div class="pt-sheet" role="dialog" aria-modal="true" aria-label="' + esc(label) + '">' + html + '</div>';
  }
  function closeSheet() {
    if (sheetWrap.hidden) return;
    sheetWrap.classList.add('out');
    sheetT = setTimeout(function () { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; }, 230);
  }

  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-p]'); if (!b || !root.contains(b)) return;
    var a = b.getAttribute('data-p');
    if (a === 'back') { if (!sheetWrap.hidden) { closeSheet(); return; } save().then(function () { W.back(); }); }
    else if (a === 'brush') pickBrush(b.getAttribute('data-b'));
    else if (a === 'color') setColor(b.getAttribute('data-c'));
    else if (a === 'undo') { if (S.strokes.length) { S.redo.push(S.strokes.pop()); S.dirty = true; redraw(); autosave(); } }
    else if (a === 'redo') { if (S.redo.length) { S.strokes.push(S.redo.pop()); S.dirty = true; redraw(); autosave(); } }
    else if (a === 'paper') setPaper(PAPER_ORDER[(PAPER_ORDER.indexOf(S.paper) + 1) % PAPER_ORDER.length]);
    else if (a === 'clear') {
      if (!S.strokes.length) return;
      openSheet('<div class="pt-grab"></div><h2>清空這張？</h2><p class="sub">清空之後還可以按「上一步」一筆一筆找回來，直到你開始畫新的筆畫。</p><button type="button" class="pt-btn pri" data-p="clearok">清空</button><button type="button" class="pt-btn" data-p="close">先不要</button>', '清空');
    }
    else if (a === 'clearok') { S.redo = S.strokes.slice().reverse(); S.strokes = []; S.dirty = true; redraw(); autosave(); closeSheet(); }
    else if (a === 'trial') startTrial(b.getAttribute('data-b'), b);
    else if (a === 'buy') { save().then(function () { W.go('Store.html#item=' + b.getAttribute('data-sku')); }); }
    else if (a === 'works') worksSheet();
    else if (a === 'new') { newWork().then(closeSheet); }
    else if (a === 'open') { openWork(b.getAttribute('data-id')).then(closeSheet); }
    else if (a === 'delwork') {
      e.stopPropagation();
      var id = b.getAttribute('data-id');
      if (!window.confirm('刪掉這張作品？刪了就找不回來。')) return;
      DB.del(id).then(function () { if (id === S.workId) { S.workId = null; S.strokes = []; S.redo = []; S.dirty = false; redraw(); } worksSheet(); });
    }
    else if (a === 'export') exportPng();
    else if (a === 'close') closeSheet();
  });
  document.getElementById('ptsize').addEventListener('input', function (e) { S.size = +e.target.value; saveLook(); tools(); });

  // 試用到期：鎖回去（作品不受影響）
  setInterval(function () {
    renderBrushes();
    if (!state(S.brush).use) { var nm = B.BY[S.brush].name; S.brush = 'round'; saveLook(); renderBrushes(); toast(nm + '的試用到期了，已經畫好的不受影響'); }
  }, 30000);
  window.addEventListener('pagehide', function () { save(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) save(); });
  window.addEventListener('resize', function () { clearTimeout(fit.t); fit.t = setTimeout(fit, 150); });

  // ---------- 啟動 ----------
  document.getElementById('ptsize').value = String(S.size);
  renderColors(); renderBrushes(); tools();
  requestAnimationFrame(function () {
    fit();
    var last = lsGet('warmth.paint.last', '');
    if (last) openWork(last);
    var m = /brush=(\w+)/.exec(location.hash || '');
    if (m && B.BY[m[1]]) setTimeout(function () { pickBrush(m[1]); }, 300);
  });
  TR.owned().then(function (o) { S.owned = o || {}; renderBrushes(); });
  window.__pt = { S: S, pickBrush: pickBrush, state: state, redraw: redraw, save: save, DB: DB };
})();
