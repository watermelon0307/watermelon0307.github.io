/* 形象 STAGE
 * 把角色的 Live2D 形象放成一整頁：鏡頭（全身／半身／臉）、表情、小動作、換裝、存成圖片。
 *
 * 要看誰：sessionStorage `warmth.stage.char` 放角色 id（聊天室的快捷鈕會先寫好）；沒寫就挑第一位有形象的。
 * 形象資料：角色的 `data.stage` = { type:'live2d', model, profile, poster }。
 *   model   ＝ model3.json
 *   profile ＝ 這個模型的中文說明（表情分組、鏡頭、幾句台詞），沒有也能跑，只是只剩鏡頭和內建表情
 *   poster  ＝ 沒有 WebGL 時顯示的靜態圖
 * 畫圖的部分都在 live2d.js（window.WL2D）。
 */
(function () {
  'use strict';
  var W = window.WOS;
  var root = document.getElementById('sgroot');
  var box = document.getElementById('sgbox');
  var loadEl = document.getElementById('sgload');
  var posterEl = document.getElementById('sgposter');
  var nameEl = document.getElementById('sgname');
  var enEl = document.getElementById('sgen');
  var bodyEl = document.getElementById('sgbody');
  var lineEl = document.getElementById('sgline');
  var toastEl = document.getElementById('sgtoast');
  var S = { ch: null, stage: null, prof: null, view: null, exp: '', fit: '', egg: '', lineI: -1, lineT: 0, expCache: {} };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var tmr = 0;
  function toast(t) { toastEl.textContent = t; toastEl.classList.add('on'); clearTimeout(tmr); tmr = setTimeout(function () { toastEl.classList.remove('on'); }, 2000); }
  function base() { return (window.WL2D && window.WL2D.base) || '../'; }

  // ---------- 找角色 ----------
  function pick(list) {
    var want = '';
    try { want = sessionStorage.getItem('warmth.stage.char') || ''; } catch (e) { /* 讀不到就算了 */ }
    var withStage = list.filter(function (c) { return c && c.data && c.data.stage && c.data.stage.model; });
    if (want) {
      var hit = withStage.filter(function (c) { return String(c.id) === String(want); })[0];
      if (hit) return hit;
    }
    return withStage[0] || null;
  }

  function start() {
    if (!W || !W.live) { fail('請從完整的 App 打開這一頁。'); return; }
    W.api('/api/characters').then(function (r) {
      var list = (r && (r.characters || r.list)) || (Array.isArray(r) ? r : []);
      var ch = pick(list);
      if (!ch) { fail('還沒有角色帶著 Live2D 形象。'); return; }
      S.ch = ch; S.stage = ch.data.stage;
      nameEl.textContent = ch.name || '形象';
      document.title = (ch.name || '形象') + ' · 形象';
      return loadProfile().then(boot);
    }).catch(function (e) { fail('讀不到角色：' + (e && e.message ? e.message : '請稍後再試')); });
  }

  function loadProfile() {
    var p = S.stage.profile;
    if (!p) return Promise.resolve(null);
    return fetch(base() + p).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { S.prof = j; if (j && j.en) enEl.textContent = j.en; return j; })
      .catch(function () { return null; });
  }

  function fail(msg) {
    loadEl.innerHTML = '';
    var s = document.createElement('span'); s.textContent = msg; loadEl.appendChild(s);
    bodyEl.innerHTML = '<p class="sg-nope">' + esc(msg) + '</p>';
  }

  // ---------- 開始畫 ----------
  function boot() {
    var poster = S.stage.poster ? base() + S.stage.poster : '';
    if (poster) { posterEl.src = poster; }
    if (!window.WL2D || !window.WL2D.supported()) return fallback('這台裝置沒辦法畫 Live2D（缺 WebGL），先給你一張定裝照。');

    var slp = (S.prof && S.prof.sleep) || null;
    window.WL2D.ready().then(function () {
      S.view = window.WL2D.mount(box, {
        model: base() + S.stage.model,
        view: (S.prof && S.prof.view) || 'half',
        frame: (S.prof && S.prof.frame) || null,
        safe: { t: 0.08, b: 0.33 },     // 上面是標題列，下面是那塊玻璃面板
        idleMotion: (S.prof && S.prof.idle) || 'Idle',
        sleepAfter: slp ? (Number(slp.after) || 50) : 0,
        sleepMotion: (slp && slp.motion) || 'Sleep',
        onSleep: function () { root.classList.add('zzz'); if (slp && slp.line) show(slp.line, 9000); },
        onWake: function () { root.classList.remove('zzz'); if (slp && slp.wake) show(slp.wake, 4500); }
      });
      if (!S.view) return fallback('這台裝置沒辦法畫 Live2D，先給你一張定裝照。');
      return S.view.whenReady.then(function (v) {
        if (!v) return fallback('形象載入失敗，先給你一張定裝照。');
        loadEl.hidden = true;
        posterEl.hidden = true;
        buildPanel();
        markView((S.prof && S.prof.view) || 'half');
        bindStage();
        if (S.prof && S.prof.idle) S.view.motion(S.prof.idle, 0, 1);
        restoreFit();
        rollEggs();
        if (!S.egg) say(0);
      });
    }).catch(function (e) { fallback('形象載入失敗（' + (e && e.message ? e.message : '不明原因') + '），先給你一張定裝照。'); });
  }

  function fallback(msg) {
    loadEl.hidden = true;
    if (posterEl.getAttribute('src')) posterEl.hidden = false;
    buildPanel(true);
    bodyEl.insertAdjacentHTML('afterbegin', '<p class="sg-nope">' + esc(msg) + '</p>');
  }

  // ---------- 面板 ----------
  // ---------- 換衣 ----------
  // 衣服不走表情管理員（那邊一次只能有一個），改成每一幀蓋回去的參數，
  // 所以換表情、做動作都不會把衣服換回去。
  function expParams(key) {
    if (!key) return Promise.resolve([]);
    if (S.expCache[key]) return Promise.resolve(S.expCache[key]);
    var m = null;
    try {
      var defs = S.view.model.internalModel.motionManager.expressionManager.definitions;
      m = defs.filter(function (d) { return (d.Name || d.name) === key; })[0];
    } catch (e) { m = null; }
    var file = m && (m.File || m.file);
    if (!file) return Promise.resolve([]);
    var dir = (base() + S.stage.model).replace(/[^/]*$/, '');
    return fetch(dir + file).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { var ps = (j && j.Parameters) || []; S.expCache[key] = ps; return ps; })
      .catch(function () { return []; });
  }
  function wearKey() { return 'warmth.stage.fit.' + (S.ch ? S.ch.id : 'x'); }
  function wear(k, quiet) {
    var outs = (S.prof && S.prof.outfits) || [];
    var o = outs.filter(function (x) { return x.k === k; })[0];
    if (!o || !S.view) return;
    S.fit = k;
    try { localStorage.setItem(wearKey(), k); } catch (e) { /* 存不了也沒差 */ }
    var bs = root.querySelectorAll('[data-s="fit"]');
    for (var i = 0; i < bs.length; i++) bs[i].setAttribute('aria-pressed', String(bs[i].getAttribute('data-k') === k));
    expParams(o.exp).then(function (ps) {
      S.view.overlay('fit', ps.length ? ps : null);
      if (!quiet) { S.view.poke(); toast('換上' + o.n + '了'); }
    });
  }
  function restoreFit() {
    var outs = (S.prof && S.prof.outfits) || [];
    if (!outs.length) return;
    var k = '';
    try { k = localStorage.getItem(wearKey()) || ''; } catch (e) { k = ''; }
    if (!outs.some(function (x) { return x.k === k; })) k = outs[0].k;
    wear(k, true);
  }

  /* ---------- 彩蛋 ----------
     profile.json 的 hidden：平常把這些東西藏起來（hide 的參數每一幀蓋上去），
     每次打開形象頁擲一次骰子，中了（chance，預設 1%）才不藏，TA 會自己提一句。
     蓋參數用 lock: 開頭的名字，這樣換衣服也搶不走。 */
  function rollEggs() {
    var list = (S.prof && S.prof.hidden) || [];
    if (!list.length || !S.view) return;
    list.forEach(function (h) {
      var hit = Math.random() < (Number(h.chance) || 0.01);
      if (hit) { S.egg = h.k; setTimeout(function () { show(h.line, 9000); }, 1400); }
      else S.view.overlay('lock:' + h.k, h.hide || null);
    });
  }
  // 直接把某個彩蛋叫出來（測試和之後的「解鎖」用）
  function egg(k, on) {
    var h = ((S.prof && S.prof.hidden) || []).filter(function (x) { return x.k === k; })[0];
    if (!h || !S.view) return false;
    if (on === false) { S.view.overlay('lock:' + h.k, h.hide || null); S.egg = ''; return true; }
    S.view.overlay('lock:' + h.k, null); S.egg = h.k; show(h.line, 9000);
    return true;
  }

  function buildPanel(flat) {
    var P = S.prof, h = '';
    if (!flat && P && P.outfits && P.outfits.length > 1) {
      h += '<div class="sg-grp"><h3>換衣</h3><div class="sg-fits">';
      P.outfits.forEach(function (o) {
        h += '<button type="button" class="sg-fit" data-s="fit" data-k="' + esc(o.k) + '" aria-pressed="false">' +
          '<b>' + esc(o.n) + '</b><small>' + esc(o.sub || '') + '</small></button>';
      });
      h += '</div></div>';
    }
    if (!flat && P && P.groups) {
      P.groups.forEach(function (g) {
        var dark = g.k === 'dark';
        h += '<div class="sg-grp' + (dark ? ' dark' : '') + '" data-g="' + esc(g.k) + '">';
        h += '<h3>' + esc(g.n) + '</h3>';
        if (g.note) h += '<p>' + esc(g.note) + '</p>';
        if (g.fold) h += '<button type="button" class="sg-more" data-s="unfold" data-g="' + esc(g.k) + '">打開' + esc(g.n) + '（' + g.items.length + '）</button>';
        h += '<div class="sg-chips"' + (g.fold ? ' hidden' : '') + '>';
        g.items.forEach(function (it) {
          h += '<button type="button" data-s="exp" data-e="' + esc(it.e) + '" aria-pressed="false">' + esc(it.n) + '</button>';
        });
        h += '</div></div>';
      });
      if (P.toggles && P.toggles.length) {
        h += '<div class="sg-grp"><h3>換個樣子</h3><div class="sg-chips">';
        P.toggles.forEach(function (it) { h += '<button type="button" data-s="tog" data-e="' + esc(it.e) + '" aria-pressed="false">' + esc(it.n) + '</button>'; });
        h += '</div></div>';
      }
      if (P.motions && P.motions.length) {
        h += '<div class="sg-grp"><h3>小動作</h3><div class="sg-chips">';
        P.motions.forEach(function (m, i) { h += '<button type="button" data-s="mot" data-i="' + i + '">' + esc(m.n) + '</button>'; });
        h += '</div></div>';
      }
    } else if (!flat) {
      // 沒有 profile 時，把模型自己帶的表情列出來
      var names = [];
      try { names = S.view.model.internalModel.motionManager.expressionManager.definitions.map(function (d) { return d.Name || d.name; }); } catch (e) { names = []; }
      if (names.length) {
        h += '<div class="sg-grp"><h3>表情</h3><div class="sg-chips"><button type="button" data-s="exp" data-e="" aria-pressed="false">原本的樣子</button>';
        names.forEach(function (n) { h += '<button type="button" data-s="exp" data-e="' + esc(n) + '" aria-pressed="false">' + esc(n) + '</button>'; });
        h += '</div></div>';
      }
    }
    bodyEl.innerHTML = h;
  }

  function markView(v) {
    var bs = root.querySelectorAll('[data-s="view"]');
    for (var i = 0; i < bs.length; i++) bs[i].setAttribute('aria-selected', String(bs[i].getAttribute('data-v') === v));
  }

  // ---------- TA 說句話 ----------
  function show(text, ms) {
    if (!text) return;
    lineEl.textContent = text;
    lineEl.hidden = false;
    lineEl.style.animation = 'none'; void lineEl.offsetWidth; lineEl.style.animation = '';
    clearTimeout(S.lineT);
    S.lineT = setTimeout(function () { lineEl.hidden = true; }, ms || 6500);
  }
  function say(i) {
    var lines = (S.prof && S.prof.lines) || [];
    if (!lines.length) return;
    if (i == null) { do { i = Math.floor(Math.random() * lines.length); } while (lines.length > 1 && i === S.lineI); }
    S.lineI = i;
    show(lines[i]);
  }

  // ---------- 互動 ----------
  function bindStage() {
    // 看著手指
    box.addEventListener('pointermove', function (e) {
      if (!S.view) return;
      S.view.look(e.clientX, e.clientY);
      S.view.poke();                       // 手指在他身上掃過，他就醒了
    });
    box.addEventListener('pointerleave', function () { if (S.view) S.view.look(null, null); });
    // 點一下＝一個小動作＋換一句話；他在睡就先叫醒，不要直接壓一個揮手上去
    box.addEventListener('click', function () {
      if (!S.view) return;
      if (S.view.asleep()) { S.view.poke(); return; }
      S.view.poke();
      var g = (S.prof && S.prof.tapMotion) || 'TapBody';
      S.view.motion(g, undefined, 3);
      say(null);
    });
  }

  root.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-s]');
    if (!b || !root.contains(b)) return;
    var a = b.getAttribute('data-s');
    // 動到任何一個鈕都算「有人在」，TA 就會醒過來
    if (S.view && a !== 'back') S.view.poke();
    if (a === 'back') { if (W && W.back) W.back(); else history.back(); }
    else if (a === 'fold') { root.classList.toggle('fold'); }
    else if (a === 'view') { var v = b.getAttribute('data-v'); if (S.view && S.view.view(v)) markView(v); }
    else if (a === 'unfold') {
      var grp = b.closest('.sg-grp');
      if (grp) { var c = grp.querySelector('.sg-chips'); if (c) c.hidden = false; }
      b.remove();
    } else if (a === 'exp') {
      if (!S.view) return;
      var key = b.getAttribute('data-e') || '';
      var was = b.getAttribute('aria-pressed') === 'true';
      var all = root.querySelectorAll('[data-s="exp"]');
      for (var i = 0; i < all.length; i++) all[i].setAttribute('aria-pressed', 'false');
      if (was || !key) { S.view.reset(); S.exp = ''; }
      else { S.view.expression(key); S.exp = key; b.setAttribute('aria-pressed', 'true'); }
    } else if (a === 'fit') {
      wear(b.getAttribute('data-k'));
    } else if (a === 'tog') {
      if (!S.view) return;
      var tk = b.getAttribute('data-e') || '';
      var onNow = b.getAttribute('aria-pressed') === 'true';
      b.setAttribute('aria-pressed', String(!onNow));
      if (onNow) { S.view.overlay('tog:' + tk, null); }
      else expParams(tk).then(function (ps) { S.view.overlay('tog:' + tk, ps.length ? ps : null); });
    } else if (a === 'mot') {
      if (!S.view || !S.prof || !S.prof.motions) return;
      var m = S.prof.motions[Number(b.getAttribute('data-i')) || 0];
      if (m) S.view.motion(m.g, m.i, 3);
    } else if (a === 'say') { say(null); }
    else if (a === 'chat') { openChat(); }
    else if (a === 'shot') { shot(); }
  });

  function openChat() {
    if (!S.ch) return;
    if (W && W.openApp) W.openApp('#/chat/' + encodeURIComponent(S.ch.id));
    else if (W && W.go) W.go('Main');
  }

  function shot() {
    if (!S.view) { toast('這台裝置畫不出來，沒辦法存圖'); return; }
    var url = S.view.snapshot('image/png');
    if (!url) { toast('存圖失敗'); return; }
    var a = document.createElement('a');
    a.href = url;
    a.download = (S.ch && S.ch.name ? S.ch.name : 'stage') + '-' + new Date().toISOString().slice(0, 10) + '.png';
    document.body.appendChild(a); a.click(); a.remove();
    toast('存好了');
  }

  window.addEventListener('pagehide', function () { if (S.view) S.view.destroy(); });

  /* 給別的程式（和測試）用的小把手 */
  window.WarmthStage = {
    get char() { return S.ch; },
    get profile() { return S.prof; },
    get view() { return S.view; },
    get egg() { return S.egg; },
    wear: wear,
    say: say,
    showEgg: egg
  };
  start();
})();
