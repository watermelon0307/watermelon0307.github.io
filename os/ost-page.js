/* App 配樂設定頁：正在播放、播放方式、OST 曲庫（試聽）、每個 App 用哪一首
   資料和播放都在外殼的 window.WarmthOST（os/ost.js），這頁只負責畫畫面、改設定。 */
(function () {
  'use strict';
  var W = window.WOS;
  var O = null;
  try { O = window.parent !== window ? window.parent.WarmthOST : null; } catch (e) { O = null; }
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var main = $('#main'), sheet = $('#sheet'), toastEl = $('#toast');
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function back() { if (!sheet.hidden) { closeSheet(); return; } if (W && W.back) W.back(); else history.back(); }
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-act="back"]'); if (b) { e.preventDefault(); back(); } });
  if (!O) { main.innerHTML = '<p class="empty">要從 WARMTH OS 的「設定」打開，才能調整每個 App 的配樂。</p>'; return; }

  var SVG = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.4v14H7zM13.6 5H17v14h-3.4z"/></svg>',
    chev: '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    lo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/></svg>',
    hi: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>',
    mute: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5"/></svg>',
  };
  var EQ = '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>';
  function mmss(s) { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function tile(app) { return '<span class="atile" style="--a:' + app.a + ';--b:' + app.b + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + app.d + '"/></svg></span>'; }
  function art(t, on) { return '<span class="art' + (on ? ' on' : '') + '" style="--a:' + t.a + ';--b:' + t.b + '" aria-hidden="true"></span>'; }
  function usedBy(id) { return O.apps.filter(function (a) { return O.trackFor(a.page) === id; }); }
  function nameOf(id) { var t = O.track(id); return id === 'none' ? '無音樂' : t ? t.name : '無音樂'; }

  var toastT = 0;
  function toast(t) { toastEl.textContent = t; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 1800); }

  // ---------- 畫面 ----------
  function heroHtml() {
    return '<section class="hero" id="hero">' +
      '<div class="top"><div class="disc" id="disc" aria-hidden="true"></div>' +
      '<div class="hx"><small id="hLabel">正在播放</small><b class="nm" id="hName">—</b><span class="sb" id="hSub"></span>' +
      '<span class="for" id="hFor" hidden></span></div></div>' +
      '<div class="prog" aria-hidden="true"><div class="track"><i id="hBar"></i></div><div class="tm"><span id="hAt">0:00</span><span id="hDur">0:00</span></div></div>' +
      '<div class="ctl"><p class="st" id="hSt" role="status" aria-live="polite"></p><button type="button" class="pp" id="hPP" data-act="toggle" aria-label="暫停配樂">' + SVG.pause + '</button></div>' +
      '</section>';
  }
  function playHtml() {
    var c = O.config, v = Math.round(c.vol * 100);
    return '<div class="sec"><i></i>播放<b></b></div>' +
      '<div class="gc">' +
      '<label class="rowc"><span class="t"><b>App 配樂</b><span>打開 App 時換成它的 OST，切換時交叉淡入淡出</span></span><input type="checkbox" class="sw" role="switch" id="cOn"' + (c.on ? ' checked' : '') + ' aria-label="App 配樂"></label>' +
      '<div class="rowc col"><span class="t"><b>音量</b><span>只調配樂，不影響語音、音效和音樂 App</span></span>' +
      '<div class="vol">' + SVG.lo + '<input type="range" id="cVol" min="0" max="100" step="1" value="' + v + '" style="--p:' + v + '%" aria-label="配樂音量">' + SVG.hi + '<output id="cVolO" for="cVol">' + v + '</output></div></div>' +
      '<div class="rowc col"><span class="t"><b>播放方式</b></span>' +
      '<div class="seg" role="group" aria-label="播放方式" data-wk-capsule="ost-mode"><button type="button" data-act="mode" data-v="loop" aria-pressed="' + (c.mode === 'loop') + '">一直循環</button><button type="button" data-act="mode" data-v="once" aria-pressed="' + (c.mode === 'once') + '">播一次就安靜</button></div></div>' +
      '<div class="rowc col"><span class="t"><b>回到 App 時</b></span>' +
      '<div class="seg" role="group" aria-label="回到 App 時" data-wk-capsule="ost-resume"><button type="button" data-act="resume" data-v="1" aria-pressed="' + c.resume + '">接著上次的地方</button><button type="button" data-act="resume" data-v="0" aria-pressed="' + !c.resume + '">每次從頭播</button></div></div>' +
      '</div>' +
      '<p class="note">開場動畫、來電、<b>音樂 App 在放歌</b>、按住說話時，配樂會先停下來；TA 的語音訊息播放時會自動壓低。iPhone 要先碰一下畫面才會開始播。</p>';
  }
  function libHtml() {
    var st = O.state;
    return '<div class="sec"><i></i>OST 曲庫<b></b></div>' +
      '<div class="gc lib" id="lib">' + O.tracks.map(function (t) {
        var n = usedBy(t.id).length, on = st.id === t.id && st.playing, pv = st.preview === t.id;
        return '<div class="trow" data-act="pv" data-id="' + t.id + '">' + art(t, on) +
          '<span class="t"><b>' + (on ? EQ : '') + esc(t.name) + (t.local ? '<span class="tag">本機</span>' : '') + '</b><span>' + esc(t.sub) + '<i class="du">' + mmss(t.dur) + '</i><i>' + (n ? '用在 ' + n + ' 個 App' : '還沒用到') + '</i></span></span>' +
          (t.local ? '<button type="button" class="pv del" data-act="del" data-id="' + t.id + '" aria-label="刪掉 ' + esc(t.name) + '">' + SVG.trash + '</button>' : '') +
          '<button type="button" class="pv' + (pv ? ' on' : '') + '" data-act="pv" data-id="' + t.id + '" aria-label="' + (pv ? '停止試聽 ' : '試聽 ') + esc(t.name) + '">' + (pv ? SVG.pause : SVG.play) + '</button></div>';
      }).join('') +
      (O.addLocal ? '<label class="trow imp"><span class="art imp" aria-hidden="true">' + SVG.plus + '</span><span class="t"><b>匯入自己的音樂</b><span>mp3、m4a 都可以，一次可選好幾首。只存在這台裝置，不會上傳</span></span>' +
        '<input type="file" id="impF" accept="audio/*,.mp3,.m4a,.aac,.ogg,.wav,.flac" multiple hidden></label>' : '') +
      '</div>';
  }
  function appsHtml() {
    var h = '<div class="sec"><i></i>每個 App 的配樂<b></b></div>';
    O.groups.forEach(function (g) {
      var list = O.apps.filter(function (a) { return a.group === g[0]; });
      if (!list.length) return;
      h += '<div class="grp">' + esc(g[1]) + '</div><div class="gc list">' + list.map(function (a) {
        var id = O.trackFor(a.page), t = O.track(id), def = O.isDefault(a.page);
        return '<button type="button" class="arow" data-act="pick" data-page="' + a.page + '">' + tile(a) +
          '<span class="t"><b>' + esc(a.name) + (def ? '' : '<span class="tag">自訂</span>') + '</b><span>' + (t ? esc(t.name) + '<i>' + esc(t.sub) + '</i>' : '無音樂') + '</span></span>' +
          '<span class="dot' + (t ? '' : ' none') + '" style="' + (t ? '--a:' + t.a + ';--b:' + t.b : '') + '" aria-hidden="true"></span>' + SVG.chev + '</button>';
      }).join('') + '</div>';
    });
    return h + '<button type="button" class="btn warn block" data-act="resetAll" id="resetAll">全部恢復預設</button>';
  }
  function render() {
    var y = main.scrollTop;
    main.innerHTML = heroHtml() + playHtml() + libHtml() + '<div id="ostApps">' + appsHtml() + '</div>';
    main.scrollTop = y;
    lastId = trackKey(O.state);
    update(O.state);
  }
  function lightRender() {   // 只重畫清單（不動滑桿，拖曳音量時不會跳）
    var lib = $('#lib');
    if (lib) { var tmp = document.createElement('div'); tmp.innerHTML = libHtml(); lib.replaceWith(tmp.querySelector('#lib')); }
  }

  // ---------- 正在播放 ----------
  var STATUS = {
    away: '系統畫面開著，回到手機就會繼續',
    intro: '開場動畫播完就會開始',
    background: '畫面在背景，回來就會繼續',
    music: '音樂 App 正在放歌，配樂先停著',
    hold: '你按了暫停，按右邊的鍵繼續',
    mic: '正在用麥克風，配樂先停著',
    rec: '正在用麥克風，配樂先停著',
    dream: '開場音樂在播，配樂先停著',
  };
  var lastId = '', lastPlay = null;
  function trackKey(st) { return (st.id || '') + '|' + st.playing + '|' + (st.preview || ''); }
  function paint(st) {
    var hero = $('#hero');
    if (!hero) return;
    var t = st.track || (st.preview ? O.track(st.preview) : null) || O.track(O.trackFor('Home'));
    var app = O.app(st.page);
    if (t) { hero.style.setProperty('--a', t.a); hero.style.setProperty('--b', t.b); }
    var label = st.preview ? '試聽中' : st.playing ? '正在播放' : '配樂';
    $('#hLabel').innerHTML = esc(label) + (st.playing ? EQ : '');
    $('#hName').textContent = st.track ? st.track.name : st.on ? (st.finished ? O.track(st.finished).name : '這裡沒有配樂') : '配樂已關閉';
    $('#hSub').textContent = st.track ? st.track.sub : st.on ? '' : '打開下面的「App 配樂」就會播';   // 曲長在進度條右邊已經有了
    var fr = $('#hFor');
    if (st.track && !st.preview) {
      var who = st.page === 'OST' ? null : app;
      var src = who || O.apps.filter(function (a) { return O.trackFor(a.page) === st.track.id; })[0];
      fr.hidden = !src;
      if (src) fr.innerHTML = tile(src).replace('class="atile"', 'class="atile" style="width:20px;height:20px;border-radius:7px"').replace('<svg ', '<svg style="width:12px;height:12px" ') + esc(src.name) + (who ? '' : '的配樂');
    } else fr.hidden = true;
    var disc = $('#disc');
    disc.classList.toggle('on', !!st.playing);
    disc.classList.toggle('off', !st.track);
    var msg = '';
    if (!st.on && !st.preview) msg = 'App 配樂已關閉';
    else if (st.block && STATUS[st.block]) msg = STATUS[st.block];
    else if (st.waiting) msg = '碰一下畫面就會開始播（瀏覽器規定）';
    else if (st.preview) msg = '試聽「' + (O.track(st.preview) || {}).name + '」，離開這頁就停';
    else if (st.finished && !st.track) msg = '播完一次了，換個 App 再回來會重播';
    else if (st.soft) msg = '有語音在播，配樂先壓低';
    else if (st.track) msg = '設定好的歌會在打開那個 App 時換上';
    $('#hSt').textContent = msg;
    var pp = $('#hPP');
    pp.disabled = !st.track && !st.hold;
    pp.innerHTML = st.hold ? SVG.play : SVG.pause;
    pp.setAttribute('aria-label', st.hold ? '繼續播放配樂' : '暫停配樂');
    prog(st);
    var key = trackKey(st);
    if (key !== lastId) { lastId = key; lightRender(); if (!sheet.hidden) paintSheet(); }
  }
  function prog(st) {
    var bar = $('#hBar');
    if (!bar) return;
    var d = st.dur || (st.track && st.track.dur) || 0;
    bar.style.width = d ? Math.min(100, (st.at / d) * 100).toFixed(2) + '%' : '0%';
    $('#hAt').textContent = mmss(st.at);
    $('#hDur').textContent = mmss(d);
  }
  var off = null, progT = 0, active = false, version = 0;
  function update(st) {
    if (!active) return;
    paint(st);
    if (st.playing && !progT) progT = setInterval(function () { prog(O.state); }, 500);
    if (!st.playing && progT) { clearInterval(progT); progT = 0; }
  }
  function visible(show) {
    if (show === active) return;
    active = show;
    var mark = ++version;
    if (!show) {
      if (off) { off(); off = null; }
      clearInterval(progT); progT = 0;
      return;
    }
    off = O.on(update);
    render();
    var count = O.tracks.length;
    Promise.resolve(O.localReady).then(function () {
      if (mark !== version || count === O.tracks.length) return;
      // Do not remount a slider under the user's finger while the
      // on-device library is being read.
      lightRender();
      var list = $('#ostApps');
      if (list) list.innerHTML = appsHtml();
      if (!sheet.hidden) paintSheet();
      update(O.state);
    });
  }
  window.addEventListener('pagehide', function () {
    visible(false);
    try { O.stopPreview(); } catch (e) { /* 略過 */ }
  });

  // ---------- 選歌 ----------
  var picking = null;
  function openSheet(page) {
    picking = page;
    var a = O.app(page);
    sheet.innerHTML = '<div class="card"><div class="hd">' + tile(a) + '<h3 id="sh-title">「' + esc(a.name) + '」的配樂<small>點一首就會換上並試聽</small></h3></div><div class="opts" id="opts"></div>' +
      '<div class="foot"><button type="button" class="btn" data-act="def">恢復預設</button><button type="button" class="btn p" data-act="done">完成</button></div></div>';
    paintSheet();
    sheet.hidden = false;
    sheet.classList.add('in');
    requestAnimationFrame(function () { requestAnimationFrame(function () { sheet.classList.remove('in'); }); });
    var sel = $('.opt[aria-checked="true"]', sheet);
    if (sel) sel.scrollIntoView({ block: 'center' });
    setTimeout(function () { var f = $('.opt[aria-checked="true"]', sheet) || $('.opt', sheet); if (f) f.focus({ preventScroll: true }); }, 60);
  }
  function paintSheet() {
    var box = $('#opts', sheet);
    if (!box || !picking) return;
    var a = O.app(picking), cur = O.trackFor(picking), st = O.state, y = box.scrollTop;
    box.innerHTML = O.tracks.map(function (t) {
      var on = st.id === t.id && st.playing;
      return '<button type="button" class="opt" role="radio" aria-checked="' + (cur === t.id) + '" data-act="choose" data-id="' + t.id + '">' + art(t, on) +
        '<span class="t"><b>' + (on ? EQ : '') + esc(t.name) + (a.def === t.id ? '<span class="tag def">預設</span>' : '') + (t.local ? '<span class="tag">本機</span>' : '') + '</b><span>' + esc(t.sub) + '</span></span><span class="du">' + mmss(t.dur) + '</span><span class="radio" aria-hidden="true"></span></button>';
    }).join('') +
      '<button type="button" class="opt" role="radio" aria-checked="' + (cur === 'none') + '" data-act="choose" data-id="none"><span class="mute" aria-hidden="true">' + SVG.mute + '</span>' +
      '<span class="t"><b>無音樂' + (a.def === 'none' ? '<span class="tag def">預設</span>' : '') + '</b><span>打開這個 App 時安靜</span></span><span class="radio" aria-hidden="true"></span></button>';
    box.scrollTop = y;
  }
  function closeSheet() {
    if (sheet.hidden) return;
    O.stopPreview();
    sheet.classList.add('in');
    setTimeout(function () { sheet.hidden = true; sheet.innerHTML = ''; }, 260);
    var was = picking;
    picking = null;
    render();
    var b = was && $('.arow[data-page="' + was + '"]');
    if (b) b.focus({ preventScroll: true });
  }
  sheet.addEventListener('click', function (e) { if (e.target === sheet) closeSheet(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });

  // ---------- 互動 ----------
  var resetArm = 0;
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var act = b.getAttribute('data-act');
    if (act === 'toggle') { O.toggle(); return; }
    if (act === 'del') {
      e.stopPropagation();
      var did = b.getAttribute('data-id'), dt = O.track(did);
      if (!dt) return;
      if (b.getAttribute('data-arm') !== '1') { b.setAttribute('data-arm', '1'); b.classList.add('arm'); toast('再按一次就刪掉「' + dt.name + '」'); setTimeout(function () { b.removeAttribute('data-arm'); b.classList.remove('arm'); }, 2600); return; }
      O.removeLocal(did).then(function () { render(); toast('刪掉了「' + dt.name + '」，用到它的 App 換回預設'); });
      return;
    }
    if (act === 'pv') { O.preview(b.getAttribute('data-id')); return; }
    if (act === 'mode') { O.setConfig({ mode: b.getAttribute('data-v') }); render(); return; }
    if (act === 'resume') { O.setConfig({ resume: b.getAttribute('data-v') === '1' }); render(); return; }
    if (act === 'pick') { openSheet(b.getAttribute('data-page')); return; }
    if (act === 'choose') {
      var id = b.getAttribute('data-id');
      O.set(picking, id);
      if (id !== 'none') { if (O.previewing !== id) O.preview(id); } else O.stopPreview();
      paintSheet();
      return;
    }
    if (act === 'def') { var a = O.app(picking); O.set(picking, null); if (a.def !== 'none') { if (O.previewing !== a.def) O.preview(a.def); } else O.stopPreview(); paintSheet(); toast('換回預設：' + nameOf(a.def)); return; }
    if (act === 'done') { closeSheet(); return; }
    if (act === 'resetAll') {
      if (Date.now() - resetArm > 2600) { resetArm = Date.now(); b.textContent = '再按一次：全部換回預設'; setTimeout(function () { var r = $('#resetAll'); if (r && Date.now() - resetArm >= 2600) r.textContent = '全部恢復預設'; }, 2700); return; }
      resetArm = 0; O.resetAll(); render(); toast('已經全部換回預設');
    }
  });
  main.addEventListener('change', function (e) {
    if (e.target.id === 'impF') {
      var fs = Array.prototype.slice.call(e.target.files || []);
      e.target.value = '';
      if (!fs.length) return;
      toast('匯入中…');
      O.addLocal(fs).then(function (r) {
        render();
        var msg = r.added.length ? '加進曲庫了：' + r.added.map(function (t) { return t.name; }).join('、') : '';
        if (r.skipped.length) msg += (msg ? '；' : '') + r.skipped.map(function (x) { return x.name + '（' + x.why + '）'; }).join('、') + ' 沒有匯入';
        toast(msg || '沒有匯入任何歌');
      }, function (err) { toast('匯入失敗：' + ((err && err.message) || '再試一次')); });
      return;
    }
    if (e.target.id === 'cOn') { O.setConfig({ on: e.target.checked }); toast(e.target.checked ? 'App 配樂開了' : 'App 配樂關了'); }
  });
  main.addEventListener('input', function (e) {
    if (e.target.id !== 'cVol') return;
    var v = +e.target.value;
    e.target.style.setProperty('--p', v + '%');
    $('#cVolO').textContent = v;
    O.setConfig({ vol: v / 100 });
  });
  window.addEventListener('storage', function (e) { if (active && e.key === 'warmth.ost' && sheet.hidden) render(); });

  if (W && W.onVisibility) W.onVisibility(visible);
  else {
    var refresh = function () { visible(!document.hidden); };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    refresh();
  }
})();
