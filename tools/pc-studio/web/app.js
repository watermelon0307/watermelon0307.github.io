/* 餘溫錄音室：這台電腦上的頁面（http://127.0.0.1:9011/）。
   直接在電腦上選歌做翻唱；用餘溫的帳號登入雲端信箱一次，iPhone 放進信箱的歌開機時就自己拿來做。
   配對碼：啟動程式打開這一頁時帶在網址的 #t= 裡（讀完就從網址列拿掉，存在這個瀏覽器的 localStorage）。
   做好的歌只在這台電腦的暫存資料夾，沒有下載鈕；勾了「放進雲端信箱」的，iPhone 也拿得到。 */
(function () {
  'use strict';
  var LS = 'warmth.studio.token';
  var TOKEN = '';
  var REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var STAGE = { prepare: '準備', separate: '分離人聲和伴奏', convert: '換成 TA 的聲音', mix: '混音' };
  var STATE = { queued: '排隊中', running: '正在做', done: '做好了', failed: '沒做成', cancelled: '取消了' };
  var S = {
    health: null, jobs: [], refs: [], song: null, songSec: null, refSel: '', ownRef: null, semi: 0, auto: false, engine: 'seedvc',
    current: '', result: null, part: 'mix', tab: 'password', codeSent: false, email: '', busy: false, loginMsg: '', loginOk: false,
  };
  var $ = function (s) { return document.querySelector(s); };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mmss(s) { s = Math.max(0, Math.round(+s || 0)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function mb(n) { return (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB'; }
  function ago(t) {
    if (!t) return '還沒有';
    var s = Math.max(0, Math.round(Date.now() / 1000 - t));
    return s < 5 ? '剛剛' : s < 60 ? s + ' 秒前' : s < 3600 ? Math.floor(s / 60) + ' 分鐘前' : Math.floor(s / 3600) + ' 小時前';
  }
  function say(t) { var l = $('#live'); l.textContent = ''; setTimeout(function () { l.textContent = t; }, 30); }
  function semiLabel(v) { if (!v) return '原調'; var a = Math.abs(v); return a === 12 ? (v < 0 ? '降八度' : '升八度') : (v < 0 ? '降 ' : '升 ') + a; }
  var IC = {
    play: '<svg viewBox="0 0 16 16"><path d="M4 2.5v11l9.5-5.5z"/></svg>',
    pause: '<svg viewBox="0 0 16 16"><path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z"/></svg>',
    x: '<svg viewBox="0 0 16 16"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg>',
  };

  // ------------------------------------------------------------ 配對碼
  function readToken() {
    var m = /[#&]t=([A-Za-z0-9-]{12,16})/.exec(location.hash);
    if (m) { TOKEN = m[1].toUpperCase(); try { localStorage.setItem(LS, TOKEN); } catch (e) { /* 這次用就好 */ } history.replaceState(null, '', location.pathname); return; }
    try { TOKEN = localStorage.getItem(LS) || ''; } catch (e) { TOKEN = ''; }
  }
  function showGate(msg) {
    $('#desk').hidden = true; $('#gate').hidden = false;
    $('#gateMsg').textContent = msg || '';
    setTimeout(function () { $('#gateIn').focus(); }, 30);
  }
  $('#gateForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var t = $('#gateIn').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (t.length !== 12) { $('#gateMsg').textContent = '配對碼是 12 個字，像 K7QM-2XPR-9HDT。'; return; }
    TOKEN = t.slice(0, 4) + '-' + t.slice(4, 8) + '-' + t.slice(8);
    try { localStorage.setItem(LS, TOKEN); } catch (er) { /* 略過 */ }
    boot();
  });

  // ------------------------------------------------------------ 本機 API
  function api(path, o) {
    o = o || {};
    var h = { Authorization: 'Bearer ' + TOKEN }, body = o.body;
    if (o.json !== undefined) { h['Content-Type'] = 'application/json'; body = JSON.stringify(o.json); }
    return fetch(path, { method: o.method || 'GET', headers: h, body: body, cache: 'no-store' }).then(function (r) {
      if (r.status === 401) { showGate('配對碼不對（可能重設過）：看一下黑色的錄音室視窗。'); var e = new Error('token'); e.kind = 'token'; throw e; }
      return r;
    }, function () { var e = new Error('offline'); e.kind = 'offline'; throw e; });
  }
  function j(r) { return r.json().catch(function () { return {}; }); }

  // ------------------------------------------------------------ 輪詢（頁面看不到時放慢）
  var pollT = 0;
  function tick() {
    clearTimeout(pollT);
    Promise.all([api('/health').then(j), api('/jobs').then(j)]).then(function (a) {
      S.health = a[0]; S.jobs = (a[1].jobs || []).slice().reverse();
      $('#sub').textContent = '在這台電腦上，把歌換成 TA 的聲音';
      paintMachine(); paintBox(); paintPc(); paintJobs(); paintNow(); paintMake();
      var active = S.jobs.some(function (x) { return x.state === 'queued' || x.state === 'running' || (x.cloud && x.cloud.state !== 'sent'); });
      $('#room').classList.toggle('busy', S.jobs.some(function (x) { return x.state === 'running'; }));
      pollT = setTimeout(tick, document.hidden ? 15000 : active ? 1200 : 4000);
    }, function (e) {
      if (e.kind === 'token') return;
      $('#sub').textContent = '錄音室沒有回應：黑色的錄音室視窗是不是關掉了？';
      pollT = setTimeout(tick, 4000);
    });
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });

  function loadRefs() {
    return api('/refs').then(j).then(function (d) {
      S.refs = d.refs || [];
      if (!S.refSel && !S.ownRef && S.refs.length) S.refSel = S.refs[0].charId;
      paintRefs(); paintMake();
    }, function () { /* 下一輪 */ });
  }

  // ------------------------------------------------------------ 這台電腦
  function paintMachine() {
    var h = S.health || {}, g = h.gpu;
    $('#machine').innerHTML = (g ? '<b>' + esc(g.name) + '</b>（' + Math.round(g.vramMB / 1024) + ' GB）' : h.engine === 'fake' ? '<b>測試模式</b>' : '<b>沒有偵測到 NVIDIA 顯示卡</b>') +
      '<br>' + esc(h.computer || '') + '　版本 ' + esc(h.version || '');
  }
  function paintPc() {
    var h = S.health || {}, e = h.engines || {}, g = h.gpu;
    var rows = [
      [!!g || h.engine === 'fake', '顯示卡', g ? g.name + (h.lowVram ? '（記憶體小，用省記憶體的方式）' : '') : h.engine === 'fake' ? '測試模式' : '沒有偵測到'],
      [e.separator && e.separator.ready, '分離人聲', e.separator && e.separator.ready ? '已就緒' : (e.separator && e.separator.reason) || ''],
      [e.seedvc && e.seedvc.ready, 'Seed-VC', e.seedvc && e.seedvc.ready ? '已就緒' : (e.seedvc && e.seedvc.reason) || ''],
      [e.rvc && e.rvc.ready, 'RVC 模型', e.rvc && e.rvc.installed ? (e.rvc.models.join('、') || '沒有模型檔') : '沒有安裝（選用）'],
    ];
    $('#pc').innerHTML = rows.map(function (r) { return '<li><i class="' + (r[0] ? 'on' : '') + '"></i><b>' + esc(r[1]) + '</b><span>' + esc(r[2]) + '</span></li>'; }).join('');
  }

  // ------------------------------------------------------------ 雲端信箱（登入）
  function paintBox() {
    var h = S.health || {}, a = h.account || {}, c = h.cloud || {}, out = '';
    if (!c.enabled) {
      out = '<p class="state"><i></i><span>雲端信箱關著<small>設定檔 studio.json 裡的 cloud 是 false。</small></span></p>';
    } else if (!a.loggedIn) {
      out = '<p class="state"><i class="' + (a.expired ? 'warn' : '') + '"></i><span>' + (a.expired ? '登入過期了' : '還沒登入') +
        '<small>' + (a.expired ? '重新登入一次，錄音室才會再去信箱拿 iPhone 送來的歌。' : '用餘溫的帳號登入一次（只存在這台電腦）。之後電腦一開機，就會自己去雲端信箱拿 iPhone 放進來的歌。') + '</small></span></p>' + loginForm();
    } else {
      var fresh = c.lastOk && Date.now() / 1000 - c.lastOk < Math.max(60, (c.pollSeconds || 15) * 3);
      var setup = c.setup && c.setup !== 'ok';
      out = '<p class="state"><i class="' + (c.error ? 'warn' : fresh ? 'on' : '') + '"></i><span>已登入 ' + esc(a.email) +
        '<small>' + (c.error ? esc(c.error) : '上次看信箱：' + ago(c.lastOk) + '。每 ' + (c.pollSeconds || 15) + ' 秒看一次。') + '</small>' +
        (setup ? '<small>到 Supabase 照 supabase/functions/studio/README.md 架好雲端信箱（貼 setup.sql、部署 studio 函式）。</small>' : '') +
        (c.taken || c.sent ? '<small>這次開機：拿了 ' + c.taken + ' 首、放回 ' + c.sent + ' 首。</small>' : '') + '</span></p>' +
        '<div class="tools"><button type="button" class="ghost small" data-a="check">現在去信箱看看</button><button type="button" class="ghost small" data-a="logout">登出</button></div>';
    }
    var box = $('#boxBody');
    var focus = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id : '';
    var keep = { email: box.querySelector('#lgEmail') && box.querySelector('#lgEmail').value, pass: box.querySelector('#lgPass') && box.querySelector('#lgPass').value, code: box.querySelector('#lgCode') && box.querySelector('#lgCode').value };
    if (box.getAttribute('data-sig') === out + S.loginMsg) return;   // 沒變就不重畫（不打斷她輸入）
    box.setAttribute('data-sig', out + S.loginMsg);
    box.innerHTML = out + (S.loginMsg ? '<p class="msg' + (S.loginOk ? ' ok' : '') + '" role="alert">' + esc(S.loginMsg) + '</p>' : '');
    if (keep.email && box.querySelector('#lgEmail')) box.querySelector('#lgEmail').value = keep.email;
    if (keep.pass && box.querySelector('#lgPass')) box.querySelector('#lgPass').value = keep.pass;
    if (keep.code && box.querySelector('#lgCode')) box.querySelector('#lgCode').value = keep.code;
    if (focus && box.querySelector('#' + focus)) box.querySelector('#' + focus).focus();
  }
  function loginForm() {
    var pw = S.tab === 'password';
    return '<div class="tabs" role="tablist"><button type="button" role="tab" aria-selected="' + pw + '" data-a="tab" data-v="password">用密碼</button>' +
      '<button type="button" role="tab" aria-selected="' + !pw + '" data-a="tab" data-v="code">寄驗證碼</button></div>' +
      '<form class="login" id="login" autocomplete="on">' +
      '<label class="field"><span>餘溫帳號的 email</span><input id="lgEmail" type="email" autocomplete="username" inputmode="email" required value="' + esc(S.email) + '"></label>' +
      (pw ? '<label class="field"><span>密碼</span><input id="lgPass" type="password" autocomplete="current-password" required></label>'
        : S.codeSent ? '<label class="field"><span>信裡的 6 位數驗證碼</span><input id="lgCode" inputmode="numeric" autocomplete="one-time-code" maxlength="8" required></label>' : '') +
      '<button type="submit" class="go"' + (S.busy ? ' disabled' : '') + '>' + (pw ? '登入' : S.codeSent ? '登入' : '寄驗證碼到信箱') + '</button>' +
      (!pw && S.codeSent ? '<button type="button" class="ghost small" data-a="resend">再寄一次</button>' : '') + '</form>';
  }
  function login(e) {
    e.preventDefault();
    var email = ($('#lgEmail') || {}).value || '';
    S.email = email.trim();
    var path, body;
    if (S.tab === 'password') { path = '/account/login'; body = { email: S.email, password: ($('#lgPass') || {}).value || '' }; }
    else if (!S.codeSent) { path = '/account/code'; body = { email: S.email }; }
    else { path = '/account/verify'; body = { email: S.email, code: ($('#lgCode') || {}).value || '' }; }
    S.busy = true; S.loginMsg = ''; paintBox();
    api(path, { method: 'POST', json: body }).then(function (r) {
      return j(r).then(function (d) {
        S.busy = false;
        if (!r.ok) { S.loginMsg = d.msg || '沒有登入成功。'; S.loginOk = false; }
        else if (path === '/account/code') { S.codeSent = true; S.loginMsg = '寄出去了：到信箱找 6 位數的驗證碼。'; S.loginOk = true; }
        else { S.loginMsg = ''; S.codeSent = false; say('登入了，錄音室會自己去雲端信箱拿工作'); }
        tick();
      });
    }, function () { S.busy = false; S.loginMsg = '錄音室沒有回應。'; paintBox(); });
  }

  // ------------------------------------------------------------ 參考音
  function paintRefs() {
    var el = $('#refs'), out = '';
    S.refs.forEach(function (r) {
      out += '<div class="ref" role="radio" tabindex="0" aria-checked="' + (S.refSel === r.charId && !S.ownRef) + '" data-a="ref" data-v="' + esc(r.charId) + '">' +
        '<span><b>' + esc(r.name || '沒有名字的角色') + '</b><small>iPhone 傳來的參考音</small></span>' +
        '<button type="button" class="play" data-a="playref" data-v="' + esc(r.charId) + '" aria-label="聽 ' + esc(r.name) + ' 的參考音">' + (playing('ref:' + r.charId) ? IC.pause : IC.play) + '</button></div>';
    });
    if (S.ownRef) {
      out += '<div class="ref" role="radio" tabindex="0" aria-checked="true" data-a="ref" data-v="own"><span><b>' + esc(S.ownRef.name) + '</b><small>你選的檔案（' + mb(S.ownRef.size) + '）</small></span>' +
        '<button type="button" class="play" data-a="playown" aria-label="聽這段參考音">' + (playing('own') ? IC.pause : IC.play) + '</button></div>';
    }
    el.innerHTML = out || '<p class="empty">還沒有 TA 的參考音。</p>';
    $('#refHint').textContent = S.refs.length || S.ownRef ? '' : '在 iPhone 上送過一次翻唱，TA 的參考音就會留在這裡；也可以用自己的檔案（10–30 秒、只有一個人在說話或清唱）。';
  }

  // ------------------------------------------------------------ 做一首
  function rvcModels() { var e = S.health && S.health.engines; return e && e.rvc && e.rvc.ready ? e.rvc.models : []; }
  function paintMake() {
    var h = S.health || {}, a = h.account || {}, models = rvcModels();
    var eng = $('#engine'), sel = $('#engineSel');
    eng.hidden = !models.length;
    var opts = '<option value="seedvc">Seed-VC：照參考音換（不用訓練）</option>' + models.map(function (m) { return '<option value="rvc:' + esc(m) + '">RVC：' + esc(m) + '</option>'; }).join('');
    if (sel.getAttribute('data-sig') !== opts) { sel.innerHTML = opts; sel.setAttribute('data-sig', opts); sel.value = S.engine === 'seedvc' ? 'seedvc' : 'rvc:' + S.engine.slice(4); }
    var share = $('#share'), row = $('#shareRow');
    share.disabled = !a.loggedIn;
    row.classList.toggle('off', !a.loggedIn);
    if (!a.loggedIn) share.checked = false;
    row.querySelector('span').textContent = a.loggedIn ? '做好放進雲端信箱，iPhone 上的餘溫也拿得到' : '做好放進雲端信箱（要先登入，右邊的「雲端信箱」）';
    $('#semiOut').textContent = S.auto ? '電腦決定' : semiLabel(S.semi);
    document.querySelector('.semi').classList.toggle('auto', S.auto);
    var needRef = S.engine === 'seedvc';
    var ok = !!S.song && $('#private').checked && !!h.ready && (!needRef || S.ownRef || S.refSel);
    $('#goPreview').disabled = $('#goFull').disabled = !ok || S.sending;
    var why = !h.ready ? '模型還沒裝好（看右下角「這台電腦」）。' : !S.song ? '' : needRef && !S.ownRef && !S.refSel ? '先選 TA 的參考音。' : !$('#private').checked ? '勾「只供個人聆聽」才能開始。' : '';
    if (!S.makeErr) $('#makeMsg').textContent = why;
  }
  function pickSong(f) {
    if (!f) return;
    S.song = f; S.songSec = null; S.makeErr = '';
    $('#drop').classList.add('has');
    $('#songName').textContent = f.name.replace(/\.[^.]+$/, '');
    $('#songInfo').textContent = mb(f.size);
    var a = new Audio(), u = URL.createObjectURL(f);
    a.preload = 'metadata';
    a.onloadedmetadata = function () { if (S.song === f && isFinite(a.duration)) { S.songSec = a.duration; $('#songInfo').textContent = mmss(a.duration) + '・' + mb(f.size); } URL.revokeObjectURL(u); };
    a.onerror = function () { URL.revokeObjectURL(u); };
    a.src = u;
    paintMake();
  }
  function submit(mode) {
    if (S.sending) return;
    var fd = new FormData();
    fd.append('song', S.song, S.song.name);
    fd.append('mode', mode);
    fd.append('semitones', S.auto ? 'auto' : String(S.semi));
    fd.append('engine', S.engine === 'seedvc' ? 'seedvc' : 'rvc');
    if (S.engine !== 'seedvc') fd.append('rvcModel', S.engine.slice(4));
    if (S.engine === 'seedvc') {
      if (S.ownRef) fd.append('reference', S.ownRef, S.ownRef.name);
      else { fd.append('refChar', S.refSel); var r = S.refs.filter(function (x) { return x.charId === S.refSel; })[0]; if (r) fd.append('charName', r.name); }
    }
    fd.append('title', S.song.name.replace(/\.[^.]+$/, '').slice(0, 80));
    fd.append('private', '1');
    if ($('#share').checked) fd.append('share', '1');
    S.sending = true; S.makeErr = ''; paintMake();
    api('/jobs', { method: 'POST', body: fd }).then(function (r) {
      return j(r).then(function (d) {
        S.sending = false;
        if (r.status !== 202) { S.makeErr = d.msg || '錄音室沒有接受這首（' + r.status + '）。'; $('#makeMsg').textContent = S.makeErr; paintMake(); return; }
        S.current = d.id; S.result = null; stopAudio();
        say(mode === 'preview' ? '開始做 30 秒試聽' : '開始做整首');
        tick();
      });
    }, function () { S.sending = false; paintMake(); });
  }

  // ------------------------------------------------------------ 正在做／做好的
  function curJob() {
    var l = S.jobs;
    return l.filter(function (x) { return x.id === S.current; })[0] || l.filter(function (x) { return x.state === 'running'; })[0] || null;
  }
  function paintNow() {
    var jb = curJob(), sec = $('#now');
    if (!jb) { sec.hidden = true; return; }
    if (sec.hidden) { sec.hidden = false; if (!REDUCED) { sec.classList.remove('enter'); void sec.offsetWidth; sec.classList.add('enter'); } }
    $('#nowH').textContent = jb.state === 'done' ? '做好了' : jb.state === 'failed' ? '沒做成' : jb.state === 'queued' ? '排隊中' : '正在做';
    var head = '<div class="nowline"><b>' + esc(jb.title || '沒有名字的歌') + '</b><span>' + (jb.origin === 'phone' ? 'iPhone 送來的・' : '') + (jb.mode === 'preview' ? '試聽 30 秒' : '整首') +
      (jb.charName ? '・' + esc(jb.charName) : '') + (jb.semitonesUsed != null ? '・' + semiLabel(jb.semitonesUsed) : '') + '</span></div>';
    var body = '';
    if (jb.state === 'done') {
      if (!S.result || S.result.id !== jb.id) fetchResult(jb);
      body = '<div class="player"><button type="button" class="pl" data-a="play" aria-label="' + (playing(resKey()) ? '暫停' : '播放') + '">' + (playing(resKey()) ? IC.pause : IC.play) + '</button>' +
        '<div class="track"><input type="range" id="seek" min="0" max="1000" value="0" aria-label="播放位置"><div class="t"><span id="tNow">0:00</span><span id="tAll">' + mmss(jb.seconds) + '</span></div></div></div>' +
        '<div class="parts" role="group" aria-label="聽哪一軌">' + [['mix', '混好的'], ['vocals', '只有人聲'], ['inst', '只有伴奏']].map(function (p) {
          return '<button type="button" class="ghost small" data-a="part" data-v="' + p[0] + '" aria-pressed="' + (S.part === p[0]) + '">' + p[1] + '</button>'; }).join('') + '</div>' +
        '<p class="note">' + (jb.cloud ? jb.cloud.state === 'sent' ? '已經放進雲端信箱，iPhone 打開餘溫就拿得到。' : jb.cloud.state === 'retry' ? '放回信箱時出了問題：' + esc(jb.cloud.error) + '（會再試）' : '正在放進雲端信箱…' : '') +
        '只在這台電腦的暫存資料夾，幾小時後自動刪；只供你自己聆聽，不提供下載。' + (jb.note ? '<br>' + esc(jb.note) : '') + '</p>' +
        '<div class="acts">' + (jb.mode === 'preview' && S.song ? '<button type="button" class="go" data-a="full">做整首</button>' : '') + '<button type="button" class="ghost" data-a="del" data-v="' + esc(jb.id) + '">刪掉這首</button></div>';
    } else if (jb.state === 'failed') {
      body = '<p class="note warn">' + esc((jb.error && jb.error.msg) || '這次沒有做出來。') + '</p><div class="acts"><button type="button" class="ghost" data-a="del" data-v="' + esc(jb.id) + '">清掉</button></div>';
    } else {
      body = '<ol class="stages">' + jb.stages.map(function (s) {
        var p = s.state === 'run' && jb.stageProgress != null ? ' style="--p:' + Math.round(jb.stageProgress * 100) + '%"' : '';
        return '<li class="' + s.state + '"' + p + '>' + esc(STAGE[s.key] || s.label) + '<span>' + (s.state === 'skip' ? '用暫存' : s.sec != null ? Math.round(s.sec) + ' 秒' : '') + '</span></li>';
      }).join('') + '</ol>' +
        '<p class="note">' + (jb.state === 'queued' ? '前面還有 ' + Math.max(0, jb.queuePos - 1) + ' 首。' : jb.eta != null ? '大約還要 ' + mmss(jb.eta) + '。' : '第一次做這種長度，還算不出要多久。') + (jb.note ? '　' + esc(jb.note) : '') + '</p>' +
        '<div class="acts"><button type="button" class="ghost" data-a="del" data-v="' + esc(jb.id) + '">停止</button></div>';
    }
    var html = head + body;
    if ($('#nowBody').getAttribute('data-sig') !== html) { $('#nowBody').innerHTML = html; $('#nowBody').setAttribute('data-sig', html); paintTime(); }
  }
  function paintJobs() {
    var l = S.jobs;
    $('#jobs').innerHTML = l.length ? l.map(function (x) {
      var cl = x.cloud ? x.cloud.state === 'sent' ? '・已放進信箱' : x.cloud.state === 'retry' ? '・放回信箱失敗，會再試' : x.state === 'done' ? '・放進信箱中' : '' : '';
      return '<li><button type="button" class="ghost small" style="all:unset;cursor:pointer;min-width:0;display:block" data-a="pick" data-v="' + esc(x.id) + '"><b>' + (x.origin === 'phone' ? '<span class="tag">iPhone</span>' : '') + esc(x.title || '沒有名字的歌') + '</b>' +
        '<small>' + (STATE[x.state] || x.state) + (x.state === 'running' && STAGE[x.stage] ? '：' + STAGE[x.stage] : '') + (x.mode === 'preview' ? '・試聽' : '・整首') + cl + '</small></button>' +
        '<button type="button" class="x" data-a="del" data-v="' + esc(x.id) + '" aria-label="' + (x.state === 'running' || x.state === 'queued' ? '停止' : '刪掉') + '「' + esc(x.title) + '」">' + IC.x + '</button></li>';
    }).join('') : '<li><small>還沒有工作。iPhone 放進雲端信箱的歌，電腦拿到後也會出現在這裡。</small></li>';
  }

  // ------------------------------------------------------------ 播放（不給下載）
  var A = new Audio(), aUrl = '', aKey = '';
  A.preload = 'auto';
  A.setAttribute('controlsList', 'nodownload');
  ['play', 'pause', 'ended'].forEach(function (ev) { A.addEventListener(ev, function () { repaintPlay(); }); });
  A.addEventListener('timeupdate', paintTime);
  function playing(k) { return aKey === k && !A.paused; }
  function resKey() { return S.result ? 'res:' + S.result.id + ':' + S.part : ''; }
  function repaintPlay() { $('#nowBody').removeAttribute('data-sig'); paintNow(); paintRefs(); }
  function playBlob(key, blob) {
    if (aKey !== key) { A.pause(); if (aUrl) URL.revokeObjectURL(aUrl); aUrl = URL.createObjectURL(blob); aKey = key; A.src = aUrl; }
    if (!A.paused) { A.pause(); return; }
    A.play().catch(function () { say('沒有播成功，再按一次。'); });
  }
  function stopAudio() { A.pause(); }
  function paintTime() {
    var s = $('#seek'); if (!s || !aKey.startsWith('res:')) return;
    if (isFinite(A.duration) && A.duration > 0) { s.value = Math.round(A.currentTime / A.duration * 1000); $('#tNow').textContent = mmss(A.currentTime); $('#tAll').textContent = mmss(A.duration); }
  }
  function blobOf(path) { return api(path).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); }); }
  function fetchResult(jb) {
    S.result = { id: jb.id, blobs: {} };
    blobOf('/jobs/' + jb.id + '/result?part=mix').then(function (b) { if (S.result && S.result.id === jb.id) S.result.blobs.mix = b; }, function () { /* 下一次再拿 */ });
  }
  function playPart() {
    var r = S.result; if (!r) return;
    var k = resKey(), b = r.blobs[S.part];
    if (b) { playBlob(k, b); return; }
    blobOf('/jobs/' + r.id + '/result?part=' + S.part).then(function (bl) { r.blobs[S.part] = bl; if (resKey() === k) playBlob(k, bl); }, function () { say('這一軌拿不到（可能已經刪了）。'); });
  }

  // ------------------------------------------------------------ 事件
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    var a = b.getAttribute('data-a'), v = b.getAttribute('data-v');
    if (a === 'tab') { S.tab = v; S.codeSent = false; S.loginMsg = ''; paintBox(); }
    else if (a === 'resend') { S.codeSent = false; paintBox(); login({ preventDefault: function () {} }); }
    else if (a === 'check') { api('/cloud/check', { method: 'POST' }).then(function () { say('去信箱看了'); setTimeout(tick, 1500); }); }
    else if (a === 'logout') { if (confirm('登出之後，錄音室就不會再去雲端信箱拿 iPhone 送來的歌。確定登出？')) api('/account/logout', { method: 'POST' }).then(tick); }
    else if (a === 'ref') { if (v === 'own') return; S.refSel = v; S.ownRef = null; paintRefs(); paintMake(); }
    else if (a === 'playref') { e.stopPropagation(); blobOf('/refs/' + encodeURIComponent(v) + '/audio').then(function (bl) { playBlob('ref:' + v, bl); }); }
    else if (a === 'playown') { e.stopPropagation(); if (S.ownRef) playBlob('own', S.ownRef); }
    else if (a === 'play') { playPart(); }
    else if (a === 'part') { var t = A.currentTime, was = !A.paused; S.part = v; stopAudio(); repaintPlay(); if (was) { playPart(); A.addEventListener('loadedmetadata', function () { A.currentTime = Math.min(t, A.duration || t); }, { once: true }); } }
    else if (a === 'full') { submit('full'); }
    else if (a === 'pick') { S.current = v; S.result = null; repaintPlay(); }
    else if (a === 'del') {
      var jb = S.jobs.filter(function (x) { return x.id === v; })[0];
      if (!jb) return;
      var live = jb.state === 'queued' || jb.state === 'running';
      if (!confirm(live ? (jb.origin === 'phone' ? '停止這首？iPhone 上會看到「在電腦上取消了」。' : '停止這首？') : '刪掉「' + (jb.title || '這首') + '」？電腦上的檔案也會刪掉。')) return;
      if (aKey.indexOf(v) >= 0) stopAudio();
      api('/jobs/' + v, { method: 'DELETE' }).then(function () { if (S.current === v) { S.current = ''; S.result = null; } tick(); });
    }
  });
  document.addEventListener('keydown', function (e) {
    var r = e.target.closest && e.target.closest('.ref[role=radio]');
    if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); r.click(); }
  });
  document.addEventListener('submit', function (e) { if (e.target.id === 'login') login(e); });
  $('#song').addEventListener('change', function (e) { pickSong(e.target.files[0]); e.target.value = ''; });
  $('#ownRef').addEventListener('change', function (e) {
    var f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (f.size > 20 * 1048576) { $('#makeMsg').textContent = '參考音太大了（超過 20 MB）：選一段 10–30 秒的。'; return; }
    S.ownRef = f; paintRefs(); paintMake();
  });
  var drop = $('#drop');
  ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.remove('over'); }); });
  drop.addEventListener('drop', function (e) { e.preventDefault(); pickSong(e.dataTransfer.files[0]); });
  document.querySelector('.semi').addEventListener('click', function (e) {
    var b = e.target.closest('[data-semi]'); if (!b || S.auto) return;
    S.semi = Math.max(-12, Math.min(12, S.semi + (+b.getAttribute('data-semi')))); paintMake();
  });
  $('#semiAuto').addEventListener('change', function (e) { S.auto = e.target.checked; paintMake(); });
  $('#private').addEventListener('change', paintMake);
  $('#engineSel').addEventListener('change', function (e) { S.engine = e.target.value; paintMake(); });
  $('#goPreview').addEventListener('click', function () { submit('preview'); });
  $('#goFull').addEventListener('click', function () { submit('full'); });
  document.addEventListener('input', function (e) { if (e.target.id === 'seek' && isFinite(A.duration)) A.currentTime = e.target.value / 1000 * A.duration; });
  $('#reset').addEventListener('click', function () {
    if (!confirm('重設配對碼？這個頁面要重新輸入新的配對碼（在黑色的錄音室視窗裡）。')) return;
    api('/token/reset', { method: 'POST' }).then(j).then(function (d) { TOKEN = d.token; try { localStorage.setItem(LS, TOKEN); } catch (e) { /* 略過 */ } $('#pcMsg').textContent = '新的配對碼：' + d.token; });
  });
  $('#clear').addEventListener('click', function () {
    api('/clear', { method: 'POST' }).then(j).then(function (d) { $('#pcMsg').textContent = '清掉了 ' + d.jobs + ' 首' + (d.cache ? '和分離暫存。' : '（正在做的工作，暫存先留著）。'); tick(); });
  });

  // ------------------------------------------------------------ 開始
  function boot() {
    $('#gate').hidden = true;
    api('/health').then(function (r) {
      if (!r.ok) return;
      $('#desk').hidden = false;
      if (!REDUCED) $('#desk').classList.add('enter');
      loadRefs(); tick();
      setInterval(function () { if (!document.hidden) loadRefs(); }, 20000);
    }, function (e) { if (e.kind !== 'token') { $('#sub').textContent = '錄音室沒有回應：黑色的錄音室視窗是不是關掉了？'; setTimeout(boot, 4000); } });
  }
  readToken();
  if (!TOKEN) showGate(''); else boot();
})();
