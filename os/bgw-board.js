/* 餘溫・桌遊工坊 — 棋盤分頁（os/bgw-board.js）
 * 環形棋盤的地塊編輯器：上面是胡桃木框裡的 3D 微縮預覽（BGBoard3D，進到這一頁才延遲載入），下面是紙上的 2D 環形圖（每一格是一顆按鈕）。
 * 點一格 → 改類型（8 種可用、7 種「尚未接入」看得到但不能選）、名稱、分區、價格／租金等數字、建築資產（有縮圖）、等級預覽（拖動看 0→最高）。
 * 改完 3D 預覽馬上反映（同一份企劃資料）；環境預覽（日夜、下雪、節慶）只改預覽，對局中的天氣由規則決定。
 */
(function (root) {
  'use strict';
  var W = root.BGWorkshop, U = root.BGUI, N = root.BGNodes;
  var esc = U.esc, icon = U.icon;
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }

  var B = W.tabs.board = { keepScroll: true };
  var app, el, fig = null, sel = null, lv = null, board3d = null, bdef = null, loading = null, failed = null, envPrev = { time: 'day', weather: 'clear', festival: null }, mod3d = null, parked = false, pid = null;
  var TYPE_ASSET = W.model.TYPE_ASSET;

  B.mount = function (m, a) {
    app = a; el = m;
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    el.addEventListener('input', onInput);
    app.on('open', function () { dispose3d(); sel = null; lv = null; });
  };
  B.show = function () {
    var p = app.project();
    if (!p) { el.innerHTML = U.state({ kind: 'empty', title: '先打開一份企劃', text: '棋盤屬於一份企劃。回到「企劃」從模板複製一份。', action: '去企劃', actionId: 'go-project' }); return; }
    var b = W.model.board(p);
    if (!sel || !W.model.tile(p, sel)) sel = ((b.tiles || [])[1] || (b.tiles || [])[0] || {}).tileId || null;
    render();
    ensure3d();
    if (board3d && parked) { board3d.unpark(); parked = false; }
  };
  B.hide = function () { if (board3d && !parked) { board3d.park(); parked = true; } };
  B.park = function () { B.hide(); };
  B.unpark = function () { if (board3d && parked && app.tab === 'board') { board3d.unpark(); parked = false; } };
  B.reset = function () { dispose3d(); sel = null; lv = null; };
  B.update = function (reason) {
    if (!el || !app.project()) return;
    if (reason === 'validate') { paintRing(); return; }
    if (sel && !W.model.tile(app.project(), sel)) sel = null;
    sync3d(); paintRing(); paintInspector();
  };
  B.focus = function (at) { if (at && at.tileId) { sel = at.tileId; lv = null; render(); if (board3d) board3d.focusTile(sel, { ms: 700, dist: 7 }); } };

  function render() {
    if (!fig) {
      fig = document.createElement('figure'); fig.className = 'bgw-stage'; fig.id = 'bgw-stage';
      fig.innerHTML = '<div class="bgw-stage-in" id="bgw-stage-in" role="img" aria-label="3D 棋盤預覽：單指拖曳平移、雙指縮放、點一格選取"></div><div class="bgw-stage-state" id="bgw-stage-state"></div>' +
        '<figcaption class="bgw-stage-cap"><span>3D 預覽</span><span id="bgw-stage-stat"></span></figcaption>';
    }
    el.innerHTML = '<div class="bgw-board">' + '<div id="bgw-stage-slot"></div>' +
      '<div class="bgw-env" role="group" aria-label="環境預覽">' + envChips() + '</div>' +
      '<div id="bgw-ring"></div>' +
      '<div id="bgw-insp" class="bgw-insp"></div></div>';
    el.querySelector('#bgw-stage-slot').replaceWith(fig);
    paintStage(); paintRing(); paintInspector();
    if (board3d) setTimeout(function () { if (board3d) board3d.resize(); }, 30);
  }
  function envChips() {
    var T = W.text.ENV_ZH, mk = function (k, list) { return list.map(function (v) { var on = envPrev[k] === v; return '<button type="button" class="bgw-env-b' + (on ? ' is-on' : '') + '" data-env="' + k + '" data-v="' + (v == null ? '' : v) + '" aria-pressed="' + on + '">' + esc(v == null ? '無節慶' : T[v] || v) + '</button>'; }).join(''); };
    var fest = ((app.project().env || {}).options || {}).festival || [];
    return '<div class="bgw-env-g">' + mk('time', ['day', 'dusk', 'night']) + '</div><div class="bgw-env-g">' + mk('weather', ['clear', 'rain', 'snow', 'fog']) + '</div>' +
      (fest.length ? '<div class="bgw-env-g">' + mk('festival', [null, fest[0]]) + '</div>' : '') + '<p class="bgw-env-note">只是預覽：對局中的天氣與節慶由規則決定（例如天氣卡）。</p>';
  }
  function paintStage() {
    var st = fig && fig.querySelector('#bgw-stage-state'); if (!st) return;
    if (failed) st.innerHTML = U.state({ kind: 'error', title: '3D 預覽打不開', text: failed + '。下面的 2D 環形圖一樣可以編輯。', action: '再試一次', actionId: 'retry3d' });
    else if (!board3d) st.innerHTML = U.state({ kind: 'loading', title: '正在搭 3D 微縮模型', text: '第一次要幾秒鐘。' });
    else st.innerHTML = '';
    st.hidden = !!board3d && !failed;
  }
  function names() { return app.names(); }
  function ownerName(s) { return s; }
  function paintRing() {
    var box = el && el.querySelector('#bgw-ring'); if (!box) return;
    var p = app.project(), t = W.model.tile(p, sel), b = W.model.board(p), d = t && (b.districts || []).filter(function (x) { return x.id === t.districtId; })[0];
    var tt = t && N.TILE_TYPES.filter(function (x) { return x.id === t.type; })[0];
    var idx = (b.tiles || []).indexOf(t);
    var center = t ? '<div class="bgw-plaque"><small>' + esc((tt || {}).zh || t.type) + (d ? '・' + esc(d.name) : '') + '</small><b>' + esc(t.name) + '</b><span>第 ' + (idx + 1) + ' 格／共 ' + b.tiles.length + ' 格' + (t.props && t.props.price ? '・地價 ' + t.props.price : '') + '</span>' +
      '<div class="bgw-plaque-nav"><button type="button" class="bg-ic" data-a="prev" aria-label="上一格">' + icon('back') + '</button><button type="button" class="bg-ic" data-a="next" aria-label="下一格">' + icon('chevron') + '</button></div></div>' : '<p class="bg-small">點一格開始編輯</p>';
    var marks = {}; Object.keys(app.marks.tiles || {}).forEach(function (k) { marks[k] = 1; });
    box.innerHTML = W.ui.ring(p, { selected: sel, center: center, marks: marks, label: '2D 環形圖：點一格編輯' });
  }
  function select(id, from3d) {
    if (!id || id === sel) return;
    sel = id; lv = null;
    paintRing(); paintInspector();
    if (board3d && !from3d) board3d.focusTile(id, { ms: U.reduced() ? 0 : 700, dist: 7 });
    var r = el.querySelector('.bgw-cell[data-tile="' + id + '"]'); if (r && from3d) r.focus({ preventScroll: true });
  }

  // ───────── 右邊（下面）的檢查器 ─────────
  function paintInspector() {
    var box = el && el.querySelector('#bgw-insp'); if (!box) return;
    var p = app.project(), t = W.model.tile(p, sel);
    if (!t) { box.innerHTML = ''; return; }
    var b = W.model.board(p), mk = app.marks.tiles[t.tileId] || [];
    var types = N.TILE_TYPES.map(function (x) { return { id: x.id, zh: x.zh, off: !x.slice, tag: x.slice ? null : 'planned' }; });
    var props = t.props || {};
    var h = '<div class="bg-sect"><h2 class="bg-h2">這一格</h2><span class="bg-small">' + esc(t.tileId) + '</span></div>' +
      (mk.length ? '<ul class="bgw-mk' + (mk.some(function (x) { return x.kind === 'error'; }) ? ' is-err' : '') + '">' + mk.map(function (x) { return '<li><span class="bgw-mk-row">' + icon(x.kind === 'error' ? 'warn' : 'info') + '<span>' + esc(x.msg) + '</span></span></li>'; }).join('') + '</ul>' : '') +
      '<div class="bgw-form">' + W.ui.field('名稱', W.ui.input('name', t.name, { max: 80 })) +
      '<div class="bg-field bgw-field"><span>類型</span>' + W.ui.chips('type', types.filter(function (x) { return !x.off; }), t.type, { label: '地塊類型' }) +
        '<div class="bgw-planned" role="group" aria-label="尚未接入的地塊類型">' + U.tag('planned') + types.filter(function (x) { return x.off; }).map(function (x) { return '<button type="button" class="bgw-chip is-planned" data-chip="type" data-v="' + x.id + '" aria-disabled="true">' + esc(x.zh) + '</button>'; }).join('') + '</div></div>' +
      W.ui.field('分區', W.ui.select('districtId', [{ id: '', zh: '（不屬於任何分區）' }].concat((b.districts || []).map(function (d) { return { id: d.id, zh: d.name }; })), t.districtId || '')) +
      W.ui.field('說明（給玩家看）', '<textarea class="bg-input bgw-ta" data-f="blurb" maxlength="300" rows="2">' + esc(t.blurb || '') + '</textarea>') + '</div>';
    // 數字
    h += '<div class="bg-sect"><h2 class="bg-h2">數字</h2><span class="bg-small">全部是整數</span></div><div class="bgw-form">' + numbers(t, props) + '</div>';
    // 建築
    if (t.type === 'LAND' || t.building) {
      var maxL = t.maxLevel == null ? 10 : t.maxLevel, cur = lv == null ? 0 : lv;
      h += '<div class="bg-sect"><h2 class="bg-h2">建築</h2><span class="bg-small">買下並升級後長出來的樣子</span></div>' +
        '<div class="bgw-assets" id="bgw-assets" role="radiogroup" aria-label="建築資產">' + assetGrid(t) + '</div>' +
        '<div class="bgw-grow"><div class="bgw-grow-h"><span>等級預覽</span><b id="bgw-lvl">' + levelLabel(t, cur) + '</b></div>' +
        '<input type="range" class="bgw-range" id="bgw-range" min="0" max="' + maxL + '" step="1" value="' + cur + '" aria-label="等級預覽：拖動看 0 到 ' + maxL + ' 級的成長" aria-valuetext="' + esc(levelLabel(t, cur)) + '">' +
        '<div class="bgw-grow-a"><button type="button" class="bg-btn is-small is-ghost" data-a="play-up"' + (board3d ? '' : ' disabled') + '>' + icon('play') + '播放升級演出</button>' +
        W.ui.field('最高等級', W.ui.input('maxLevel', maxL, { type: 'number', min: 0 }), { cls: 'bgw-maxlv' }) + '</div>' +
        '<p class="bgw-hint">預覽不會改企劃：對局開始時每一格都是 0 級空地，等級由規則（買地、擴建、升級卡）決定。</p></div>';
    }
    box.innerHTML = h;
    if (t.type === 'LAND' || t.building) loadThumbs();
  }
  function numbers(t, props) {
    var row = function (key, label, hint) { return W.ui.field(label, '<input class="bg-input" type="number" inputmode="numeric" min="0" step="1" data-prop="' + key + '" value="' + esc(props[key] == null ? '' : props[key]) + '">', { hint: hint }); };
    var h = '';
    if (t.type === 'LAND') {
      h += '<div class="bgw-2col">' + row('price', '地價', '買下要付') + row('build', '建築費', '每升 1 級') + '</div>';
      var rent = props.rent, per = Array.isArray(rent) && rent.length > 1;
      h += '<div class="bg-field bgw-field"><span>租金<small>別人停下時付給擁有者</small></span>' +
        '<div class="bgw-seg2" role="radiogroup" aria-label="租金的算法"><button type="button" role="radio" class="bgw-chip' + (!per ? ' is-on' : '') + '" aria-checked="' + !per + '" data-a="rent-one">每一級都一樣</button><button type="button" role="radio" class="bgw-chip' + (per ? ' is-on' : '') + '" aria-checked="' + per + '" data-a="rent-per">依等級分開</button></div>' +
        (per ? '<div class="bgw-rentgrid">' + rent.map(function (v, i) { return '<label><small>' + i + ' 級</small><input class="bg-input" type="number" inputmode="numeric" min="0" data-rent="' + i + '" value="' + esc(v) + '"></label>'; }).join('') + '</div>' :
          '<input class="bg-input" type="number" inputmode="numeric" min="0" data-rent="all" value="' + esc(Array.isArray(rent) ? rent[0] : rent == null ? '' : rent) + '" aria-label="租金（每一級都一樣）">') + '</div>';
    } else if (t.type === 'SHOP') h += '<div class="bgw-2col">' + row('price', '價格', '買下這間店') + row('income', '收入', '有人停下時店主進帳') + '</div>';
    else if (t.type === 'START') h += row('salary', '薪水', '經過或停下時領');
    else if (t.type === 'REST') h += row('rest', '休息回饋', '停下時拿回');
    var known = { price: 1, build: 1, rent: 1, income: 1, salary: 1, rest: 1 };
    var extra = Object.keys(props).filter(function (k) { return !known[k]; });
    if (extra.length) h += extra.map(function (k) { return Array.isArray(props[k]) ? '' : row(k, '數值「' + k + '」', '規則用「這一格的 ' + k + '」讀得到'); }).join('');
    if (!h) h = '<p class="bg-small">這種地塊沒有數字。它會發生什麼事，寫在「規則」裡（' + esc(t.ruleRef || '') + '）。</p>';
    return h;
  }
  function levelLabel(t, l) {
    var ref = t.building || TYPE_ASSET[t.type];
    var st = root.BGBoard3D && root.BGBoard3D.STAGES ? root.BGBoard3D.STAGES(ref) : null, s = null;
    if (st) st.forEach(function (x) { if (l >= x.from && l <= x.to) s = x; });
    return l + ' 級' + (s ? '・' + s.label : '');
  }
  function assetList() {
    var A = root.BGBoard3D && root.BGBoard3D.ASSETS;
    return A ? A.filter(function (a) { return a.kind === 'bld'; }) : null;
  }
  function assetGrid(t) {
    var list = assetList();
    if (!list) return '<p class="bg-small">' + (failed ? '3D 模組沒有載入，建築清單也讀不到。' : '建築清單跟著 3D 模型一起載入中…') + '</p>';
    return list.map(function (a) { var on = t.building === a.key; return '<button type="button" class="bgw-asset' + (on ? ' is-on' : '') + '" role="radio" aria-checked="' + on + '" data-asset="' + esc(a.key) + '"><span class="bgw-asset-th" data-th="' + esc(a.key) + '"></span><b>' + esc(a.name) + '</b></button>'; }).join('');
  }
  var thumbQ = 0;
  function loadThumbs() {
    if (!root.BGBoard3D || !root.BGBoard3D.thumb) return;
    var my = ++thumbQ, spots = Array.prototype.slice.call(el.querySelectorAll('[data-th]'));
    (function next(i) {
      if (my !== thumbQ || i >= spots.length) return;
      var sp = spots[i], ref = sp.getAttribute('data-th');
      root.BGBoard3D.thumb(ref, 5, { size: 128 }).then(function (url) { if (sp.isConnected) sp.innerHTML = '<img src="' + url + '" alt="" width="64" height="64">'; next(i + 1); }, function () { next(i + 1); });
    })(0);
  }

  // ───────── 3D ─────────
  function ensure3d() {
    if (board3d || loading || failed) return;
    var host = fig && fig.querySelector('#bgw-stage-in'); if (!host) return;
    var p = app.project(); pid = app.rec && app.rec.id;
    bdef = clone(W.model.board(p));
    loading = import('./bg-board3d.js').then(function (mod) {
      mod3d = mod.default || root.BGBoard3D;
      return mod3d.mount(host, { board: bdef, camera: 'iso', owners: {}, env: { time: 'day', weather: 'clear', season: (p.env || {}).season || 'spring' } });
    }).then(function (b3) {
      loading = null;
      if (!fig || !app.project() || (app.rec && app.rec.id !== pid)) { try { b3.dispose(); } catch (e) { /* 略過 */ } return; }
      board3d = b3;
      b3.on('pick', function (e) { if (e && e.tileId) select(e.tileId, true); });
      if (envPrev.time !== 'day' || envPrev.weather !== 'clear' || envPrev.festival) b3.setEnv(envPrev, { ms: 0 });
      // 3D 一直跟著畫面：換到別的 stage（重新 render）時把 canvas 搬過去
      paintStage(); paintInspector(); stats();
      
      if (app.tab !== 'board') { b3.park(); parked = true; }
    }).catch(function (e) {
      loading = null; failed = (e && e.message && /WebGL|webgl|context/i.test(e.message)) ? '這台裝置的瀏覽器不支援 WebGL' : '3D 模組載入失敗';
      if (root.console) console.warn('BGBoard3D', e);
      paintStage(); paintInspector();
    });
  }
  function stats() { var s = fig && fig.querySelector('#bgw-stage-stat'); if (s && board3d && board3d.stats) { try { var x = board3d.stats(); s.textContent = x.tiles + ' 格'; } catch (e) { /* 略過 */ } } }
  function dispose3d() { if (board3d) { try { board3d.dispose(); } catch (e) { /* 略過 */ } } board3d = null; bdef = null; failed = null; parked = false; if (fig) { fig.remove(); fig = null; } }
  /** 把企劃的地塊同步到 3D（類型、建築、分區、名字；等級預覽另外處理） */
  function sync3d() {
    if (!board3d || !bdef) return;
    var p = app.project(), b = W.model.board(p), want = [];
    (b.tiles || []).forEach(function (t) {
      var d = bdef.tiles.filter(function (x) { return x.tileId === t.tileId; })[0]; if (!d) return;
      var changed = d.type !== t.type || d.building !== t.building || d.districtId !== t.districtId || d.name !== t.name;
      if (!changed) return;
      d.type = t.type; d.name = t.name; d.districtId = t.districtId; d.assetRef = t.assetRef; d.ruleRef = t.ruleRef;
      if (t.building) d.building = t.building; else delete d.building;
      if (t.building) want.push(t.building);
      want.push(t.assetRef || TYPE_ASSET[t.type]);
      var tid = t.tileId;
      var apply = function () { if (!board3d) return; var lvl = tid === sel && lv != null ? lv : 0; board3d.setTile(tid, { asset: lvl > 0 && t.building ? t.building : (t.assetRef || TYPE_ASSET[t.type]), level: lvl, built: lvl > 0 }, { animate: false }); };
      if (root.BGMini && root.BGMini.load) root.BGMini.load(want.slice()).then(apply, apply); else apply();
    });
  }
  function preview(level, play) {
    var t = W.model.tile(app.project(), sel); if (!t || !board3d) return;
    var ref = t.building || TYPE_ASSET[t.type];
    var go = function () {
      if (!board3d) return;
      if (play) { board3d.setTile(sel, { asset: ref, level: 0, built: true }, { animate: false }); board3d.playUpgrade(sel, level); }
      else board3d.setTile(sel, { asset: level > 0 ? ref : (t.assetRef || TYPE_ASSET[t.type]), level: level, built: level > 0 }, { animate: false });
    };
    if (root.BGMini && root.BGMini.load) root.BGMini.load([ref]).then(go, go); else go();
  }

  // ───────── 事件 ─────────
  // 企劃拒絕（數字超出範圍之類）：把檢查器重畫回真正的值，輸入框不要停在被拒絕的數字上
  function edit(label, fn) { var id = sel, r = app.edit(label, function (q) { fn(q, id); }); if (r === undefined) paintInspector(); return r; }
  function onClick(e) {
    var b = e.target.closest('button'); if (!b || !el.contains(b)) return;
    var a = b.getAttribute('data-a');
    if (b.hasAttribute('data-tile')) { select(b.getAttribute('data-tile')); return; }
    if (a === 'go-project') { app.page.tab('project'); return; }
    if (a === 'retry3d') { failed = null; paintStage(); ensure3d(); return; }
    if (a === 'prev' || a === 'next') {
      var tiles = W.model.board(app.project()).tiles, i = tiles.map(function (t) { return t.tileId; }).indexOf(sel), j = (i + (a === 'next' ? 1 : -1) + tiles.length) % tiles.length;
      select(tiles[j].tileId); var nb = el.querySelector('[data-a="' + a + '"]'); if (nb) nb.focus({ preventScroll: true }); return;
    }
    if (b.hasAttribute('data-env')) {
      var k = b.getAttribute('data-env'), v = b.getAttribute('data-v') || null;
      envPrev[k] = v;
      Array.prototype.forEach.call(el.querySelectorAll('[data-env="' + k + '"]'), function (x) { var on = (x.getAttribute('data-v') || null) === v; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', on); });
      if (board3d) board3d.setEnv({ time: envPrev.time, weather: envPrev.weather, festival: envPrev.festival }, { ms: U.reduced() ? 0 : 900 });
      return;
    }
    if (b.getAttribute('data-chip') === 'type') {
      if (b.getAttribute('aria-disabled') === 'true') { app.toast('「' + b.textContent.replace(/尚未接入/, '') + '」尚未接入，還不能用。'); return; }
      var ty = b.getAttribute('data-v'); edit('改地塊類型', function (q, id) { W.ops.tile(q, id, { type: ty }); }); return;
    }
    if (b.hasAttribute('data-asset')) { var ref = b.getAttribute('data-asset'); if (edit('換建築', function (q, id) { W.ops.tile(q, id, { building: ref }); })) { if (lv == null || lv === 0) { lv = 5; } preview(lv); paintInspector(); } return; }
    if (a === 'rent-one' || a === 'rent-per') {
      var t = W.model.tile(app.project(), sel), r = t.props && t.props.rent, base = Array.isArray(r) ? r[0] : (r | 0);
      if (a === 'rent-per' && !(Array.isArray(r) && r.length > 1)) { var arr = []; for (var x = 0; x <= 10; x++) arr.push(Math.round(base * (1 + x * 0.6))); edit('租金依等級分開', function (q, id) { W.ops.tileProp(q, id, 'rent', arr); }); }
      else if (a === 'rent-one' && Array.isArray(r) && r.length > 1) edit('租金每級一樣', function (q, id) { W.ops.tileProp(q, id, 'rent', [base]); });
      return;
    }
    if (a === 'play-up') { var tt = W.model.tile(app.project(), sel); preview(lv || tt.maxLevel || 10, true); }
  }
  function intOf(v) { v = String(v).trim(); if (v === '') return null; var n = Number(v); return Number.isFinite(n) ? Math.round(n) : NaN; }
  function onChange(e) {
    var t = e.target, f = t.getAttribute('data-f');
    if (f === 'name') edit('改地塊名字', function (q, id) { W.ops.tile(q, id, { name: t.value }); });
    else if (f === 'districtId') edit('改分區', function (q, id) { W.ops.tile(q, id, { districtId: t.value || null }); });
    else if (f === 'blurb') edit('改地塊說明', function (q, id) { W.ops.tile(q, id, { blurb: t.value }); });
    else if (f === 'maxLevel') { var m = intOf(t.value); edit('改最高等級', function (q, id) { W.ops.tile(q, id, { maxLevel: m }); }); }
    else if (t.hasAttribute('data-prop')) { var k = t.getAttribute('data-prop'), v = intOf(t.value); if (Number.isNaN(v)) { app.toast('要是整數', 'error'); paintInspector(); return; } edit('改' + (t.closest('label').querySelector('span').firstChild.textContent || k), function (q, id) { W.ops.tileProp(q, id, k, v); }); }
    else if (t.hasAttribute('data-rent')) {
      var i = t.getAttribute('data-rent'), n = intOf(t.value), tl = W.model.tile(app.project(), sel), cur = tl.props && tl.props.rent;
      if (n == null || Number.isNaN(n)) { app.toast('租金要是 0 以上的整數', 'error'); paintInspector(); return; }
      var arr = i === 'all' ? [n] : (Array.isArray(cur) ? cur.slice() : [cur | 0]); if (i !== 'all') arr[+i] = n;
      edit('改租金', function (q, id) { W.ops.tileProp(q, id, 'rent', arr); });
    }
  }
  function onInput(e) {
    if (e.target.id !== 'bgw-range') return;
    lv = +e.target.value;
    var t = W.model.tile(app.project(), sel), lab = el.querySelector('#bgw-lvl');
    if (lab) lab.textContent = levelLabel(t, lv);
    e.target.setAttribute('aria-valuetext', levelLabel(t, lv));
    clearTimeout(onInput.t); onInput.t = setTimeout(function () { preview(lv); }, 60);
    if (board3d && onInput.focused !== sel) { onInput.focused = sel; board3d.focusTile(sel, { ms: U.reduced() ? 0 : 600, dist: 4.6 }); }
  }
})(window);
