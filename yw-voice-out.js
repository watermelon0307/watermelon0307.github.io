/* 餘溫 WARMTH · 角色聲音輸出（window.YWVoiceOut）——讓角色在每個畫面都用自己的聲音說話

   為什麼需要
   iPhone／iPad 的瀏覽器（WebKit）規定：有聲音的播放器要在「使用者的手勢裡」呼叫 play() 才會出聲；只有在手勢裡被啟動過的
   那一台播放器，之後才能自己播（換音檔也行）。角色的雲端聲音要先等語音做好（一兩秒到好幾秒），各個畫面是等做好之後才
   「新建一台播放器」去播——這時早就不在手勢裡，play() 會被拒絕（NotAllowedError）。被拒絕之後，圓桌會議、辯論社、聊天的
   「朗讀」這些畫面的退路都是改用系統朗讀，所以在 iPad 上聽到的不是角色自己的聲音（語音試聽則是跳出「瀏覽器擋住了播放」）。

   做法（在外殼這一層處理，不用改各個畫面）
   1. 準備幾台「已經啟動過」的播放器（放在最上層文件、不顯示）。使用者每次真的點畫面時，還沒啟動的那幾台就在那個手勢裡
      播一小段無聲音檔；之後它們隨時都能出聲。
   2. 把每個同源視窗（最上層與所有 iframe，新開的也算）的播放器 play() 包起來。原本的 play() 成功就完全不介入。
      只有「只有聲音的播放器、來源是 blob:／data:（生成的語音）、被平台以 NotAllowedError 拒絕」時，才由一台已啟動的播放器
      把同一個來源播出來，並且讓呼叫端看到的跟原本一樣：
        ・play() 回傳的承諾成功
        ・play／playing／timeupdate／pause／ended／error 事件發在「原本那個元素」上（onended 這類屬性也會被呼叫）
        ・paused／ended／currentTime／duration 讀到的是實際播放的狀態
        ・呼叫 pause() 會停、換 src 或 load() 會取消、改音量與速度會跟著變
        ・那個畫面被關掉（iframe 換頁或移除）就停
   3. 救不了的時候（沒有已啟動的播放器、來源讀不到）把原本的拒絕原樣丟回去，呼叫端自己的退路（系統朗讀）照常運作。

   為什麼用「已啟動的播放器」，不用 Web Audio（AudioContext 解碼後播放）
   ・跟通話已經在用的共用播放器（window.__ywCallAud）是同一個機制，播出來的就是一般的媒體播放：
     靜音模式下照樣出聲（Web Audio 在 iPhone／iPad 的靜音模式會被消音，除非去改頁面的音訊類型，而那又會跟麥克風衝突）
   ・不用把整段聲音下載、解碼成 PCM 放在記憶體；改速度不會變調；不用再多開一個 AudioContext
   ・完全不碰 navigator.audioSession（開麥克風之前要讓出來的那個），所以跟通話、語音輸入互不干擾

   不處理的：影片、靜音的播放、串流（srcObject）、循環播放的背景音、http(s) 來源（音樂、App 配樂）、音樂播放器、
   有顯示控制列的 <audio>、標了 data-yw-voice-out="off" 或用 YWVoiceOut.ignore(el) 排除的元素。
   App 配樂的壓低照舊：配樂（os/ost.js）看的是各畫面裡那個元素的 playing／pause／ended 事件與 paused 狀態，這些都有照發。

   順便處理的兩件事
   ・系統朗讀也要先啟動：iPhone／iPad 上每個畫面（iframe）有自己的 speechSynthesis，第一次要在手勢裡說過話，之後不在手勢裡的
     朗讀才出得了聲。使用者第一次點某個畫面時，這裡替它說一句無聲的（瀏覽器聲音的角色、主持人、雲端失敗時的退路才不會整場沒聲音）。
   ・YWVoiceOut.speak({ text, characterId, owner })：給「本來只會用系統朗讀」的畫面（狼人殺）用角色的雲端聲音說話。
     回報 'played'／'stopped'／'none'；'none'＝這個角色沒有雲端聲音或沒成功，呼叫端照舊用系統朗讀。
     owner 傳呼叫的那個 window：那個畫面被收起來或關掉時會自己停，收著的時候也不會開口。

   聲音設定的前提（這個檔不會變出聲音）：角色的聲音要設成雲端供應商（ElevenLabs／Fish／OpenAI）而且填了金鑰，後端的 /api/tts 才會回音檔；
   設成「瀏覽器」或沒填金鑰時，各畫面本來就是用這台裝置的系統朗讀。

   驗證方式：這裡沒有實機，是用模擬 WebKit 規則的測試環境驗的（手勢後 1 秒外的 play() 一律拒絕、只有在手勢裡出過聲的那一台播放器可以再播）。
   想在實機上看狀況：在主控台執行 YWVoiceOut.stats()（blocked＝被平台擋的次數、rescued＝接手成功、failed＝接不住而退回原本的拒絕）。 */
(function () {
  'use strict';
  if (window.YWVoiceOut) return;
  try { if (window.top !== window) return; } catch (e) { return; }
  var TP = window.HTMLMediaElement && window.HTMLMediaElement.prototype;
  if (!TP || typeof TP.play !== 'function') return;

  var MARK = '__ywVoHook';        // 這個原型／文件已經掛上了
  var KEY = '__ywVo';             // 元素上：正在代播的狀態
  var POOL = 4;                   // 預先啟動的播放器數量（同時代播的上限）
  var START_MS = 10000;           // 接手後這麼久還沒開始出聲：放棄，把原本的拒絕丟回去
  var HOLD_MS = 30000;            // 被系統暫停（來電、切到背景）後，播放器先留這麼久，等系統自己接著播
  var SPEAK_MS = 200000;          // speak() 的保險逾時
  var GEST = ['pointerup', 'touchend', 'mouseup', 'click', 'keydown'];
  // 啟動系統朗讀只挑每個瀏覽器都算「使用者操作」的事件：不算的話那一句會被默默丟掉，沒辦法知道要不要重試
  var SPEECH_GEST = { touchend: 1, click: 1, keydown: 1 };
  // 0.1 秒的無聲音檔（8000 Hz、8 位元單聲道，800 個 0x80；真的有聲音資料，播得起來）
  var SILENT = (function () {
    var n = 800, b = new Uint8Array(44 + n), dv = new DataView(b.buffer), i, s = '';
    function tag(o, t) { for (var k = 0; k < 4; k++) b[o + k] = t.charCodeAt(k); }
    tag(0, 'RIFF'); dv.setUint32(4, 36 + n, true); tag(8, 'WAVE'); tag(12, 'fmt '); dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true);
    dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); tag(36, 'data'); dv.setUint32(40, n, true);
    for (i = 0; i < n; i++) b[44 + i] = 128;
    for (i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return 'data:audio/wav;base64,' + btoa(s);
  })();
  var IOS = /iP(hone|ad|od)/.test(navigator.platform || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) || /iPhone|iPad|iPod/.test(navigator.userAgent || '');

  // 最上層原本的方法：代播用的播放器直接用這些，不經過任何包裝
  var nPlay = TP.play, nPause = TP.pause, nLoad = TP.load;
  var pool = [];                  // { el, ok, priming, st, gen, heldAt, holdT }
  var ignored = typeof WeakSet === 'function' ? new WeakSet() : { add: function () {}, has: function () { return false; } };
  var live = [];                  // 正在代播（或等著開始）的狀態
  var speaks = [];                // speak() 進行中的
  var parked = typeof WeakSet === 'function' ? new WeakSet() : { add: function () {}, has: function () { return false; }, 'delete': function () {} };   // 被外殼收起來的畫面（wos:park）
  var armed = IOS;                // 要不要在手勢裡預先啟動播放器：iPhone／iPad 一開始就要；其他瀏覽器等真的被擋過一次才開始
  var S = { blocked: 0, rescued: 0, failed: 0, ended: 0, stopped: 0, primed: 0, log: [] };

  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function desc(o, k) { try { return Object.getOwnPropertyDescriptor(o, k) || null; } catch (e) { return null; } }
  function clamp01(v) { v = +v; return v === v ? Math.min(1, Math.max(0, v)) : 1; }
  function remove(arr, x) { var i = arr.indexOf(x); if (i >= 0) arr.splice(i, 1); }
  function viewOf(el) { try { return (el.ownerDocument && el.ownerDocument.defaultView) || null; } catch (e) { return null; } }
  function aliveEl(el) {   // 這個元素所在的畫面還在不在
    var w = viewOf(el);
    if (!w) return false;
    if (w === window) return true;
    try { var fe = w.frameElement; return !!(fe && fe.isConnected); } catch (e) { return false; }
  }
  function pageOf(win) { try { return (win.location.pathname.split('/').pop() || 'index.html').replace(/\.dc\.html$|\.html$/, ''); } catch (e) { return ''; } }
  function note(st, what) {
    S.log.push({ at: Date.now(), page: pageOf(st.win), src: st.src.slice(0, 5), what: what, ms: Date.now() - st.t0 });
    if (S.log.length > 30) S.log.shift();
  }
  function later(fn) { setTimeout(fn, 0); }
  function abortErr(win, why) {
    var D = (win && win.DOMException) || window.DOMException;
    try { return new D('The play() request was interrupted by ' + why + '.', 'AbortError'); } catch (e) { var er = new Error('interrupted'); er.name = 'AbortError'; return er; }
  }

  // ---------- 預先啟動的播放器 ----------
  function mkPlayer() {
    var a = document.createElement('audio');   // 不用 new Audio()：最上層的 Audio 被音樂面板包過（會接上音波分析）
    a.preload = 'auto';
    try { a.setAttribute('playsinline', ''); } catch (e) { /* 略過 */ }
    var p = { el: a, ok: false, priming: false, st: null, gen: 0, heldAt: 0, holdT: 0 };
    a.addEventListener('playing', function () {
      var st = p.st; if (!st) return;
      if (st.mode === 'loading') started(st);
      else if (st.mode === 'held') { clearTimeout(p.holdT); st.mode = 'playing'; if (fire(st, 'play')) fire(st, 'playing'); }   // 系統自己接著播了
    });
    a.addEventListener('ended', function () { if (p.st) finished(p.st); });
    a.addEventListener('pause', function () {   // 不是我們叫它停的（我們停之前會先把 p.st 清掉）：系統暫停
      var st = p.st; if (!st || st.mode !== 'playing' || a.ended) return;
      hold(st);
    });
    a.addEventListener('error', function () { var st = p.st; if (!st) return; if (st.mode === 'loading') fail(st); else broke(st); });
    a.addEventListener('timeupdate', function () { var st = p.st; if (st && st.mode === 'playing' && check(st)) fire(st, 'timeupdate'); });
    ['durationchange', 'seeking', 'seeked', 'waiting'].forEach(function (t) {
      a.addEventListener(t, function () { var st = p.st; if (st && (st.mode === 'playing' || st.mode === 'held' || (st.mode === 'loading' && t === 'durationchange'))) fire(st, t); });
    });
    ignored.add(a);
    pool.push(p);
    return p;
  }
  function prime(p) {   // 在手勢裡呼叫：播一小段無聲，讓這台播放器「被使用者啟動過」
    if (p.ok || p.priming || p.st) return;
    var a = p.el, g = ++p.gen, pr;
    p.priming = true;
    try { a.muted = false; a.volume = 1; a.loop = false; a.src = SILENT; pr = nPlay.call(a); } catch (e) { pr = null; }
    if (!pr || typeof pr.then !== 'function') { p.priming = false; return; }
    p.ok = true;   // WebKit 在手勢裡呼叫 play() 的當下就解除限制；真的被拒絕再改回來
    pr.then(function () { p.priming = false; S.primed++; }, function (e) {
      p.priming = false;
      if (p.gen === g && e && e.name === 'NotAllowedError') p.ok = false;   // 這個事件不算手勢：同一下點擊的下一個事件再試
    });
  }
  // 系統朗讀也一樣要先啟動：iPhone／iPad 上每個畫面（iframe）有自己的 speechSynthesis，第一次要在手勢裡說過話，
  // 之後不在手勢裡的朗讀才出得了聲（瀏覽器聲音的角色、主持人、雲端聲音失敗時的退路）。最上層的由音樂面板（yw-audio.js）負責。
  var speechWins = [];
  function warmSpeech() {
    while (speechWins.length) {
      var w = speechWins.pop();
      try {
        var SS = w.speechSynthesis, U = w.SpeechSynthesisUtterance;
        if (!SS || !U || SS.speaking || SS.pending) continue;   // 已經在說話：那個畫面自己啟動過了
        var u = new U(' ');
        u.volume = 0;
        SS.speak(u);
      } catch (e) { /* 那個畫面已經關掉 */ }
    }
  }
  function onGesture(e) {
    if (e && e.isTrusted === false) return;   // 程式自己發的點擊解不了限制
    if (IOS && speechWins.length && (!e || SPEECH_GEST[e.type])) warmSpeech();
    if (!armed) return;
    while (pool.length < POOL) mkPlayer();
    for (var i = 0; i < pool.length; i++) prime(pool[i]);
  }
  function release(p) {   // 播放器歸還：停下來、把音檔放掉
    p.st = null; p.gen++; clearTimeout(p.holdT);
    try { nPause.call(p.el); } catch (e) { /* 略過 */ }
    try { p.el.removeAttribute('src'); nLoad.call(p.el); } catch (e) { /* 略過 */ }
  }
  function acquire(st) {
    while (pool.length < POOL) mkPlayer();
    var free = pool.filter(function (p) { return !p.st && st.tried.indexOf(p) < 0; });
    var pick = free.filter(function (p) { return p.ok; })[0] || null;
    if (!pick) {   // 都在用：被系統暫停、還留著的那台（最久的）讓出來
      var held = pool.filter(function (p) { return p.ok && p.st && p.st.mode === 'held' && st.tried.indexOf(p) < 0; }).sort(function (x, y) { return x.heldAt - y.heldAt; })[0];
      if (held) { park(held.st); pick = held; }
    }
    if (!pick) pick = free[0] || null;   // 最後才試還沒啟動過的（多半會被拒絕，那就把原本的拒絕丟回去）
    if (pick) st.tried.push(pick);
    return pick;
  }

  // ---------- 代播 ----------
  function attrOf(el, N) { try { return String((N.src && N.src.get ? N.src.get.call(el) : el.src) || ''); } catch (e) { return ''; } }
  // 要播的來源：以 src 屬性為準。currentSrc 是之後才非同步更新的——重複使用的播放器（例如通話的共用播放器）剛換 src 時，
  // currentSrc 還是「上一段」；只有沒設 src（用 <source> 子元素）的才看 currentSrc
  function srcOf(el, N) { var s = attrOf(el, N); if (!s) { try { s = String(el.currentSrc || ''); } catch (e) { s = ''; } } return s; }
  function candidate(el) { return el.tagName === 'AUDIO' && !ignored.has(el); }   // 便宜的檢查：不是這種的完全不碰
  function eligible(el, N) {
    try {
      if (el.muted || el.volume === 0 || el.loop || el.srcObject) return false;
      if (el.getAttribute('data-yw-voice-out') === 'off' || (el.controls && el.isConnected)) return false;
      var A = window.__ywAudio; if (A && A.audioEl === el) return false;   // 音樂播放器：照它自己的規矩
      var s = srcOf(el, N);
      if (/^blob:/i.test(s)) return true;
      if (/^data:audio\//i.test(s)) return !(/^data:audio\/(x-)?wav/i.test(s) && s.length < 8000);   // 各處拿來啟動播放器的無聲音檔：不用救
      return false;
    } catch (e) { return false; }
  }
  function def(el, k, get, set) { try { Object.defineProperty(el, k, { configurable: true, enumerable: true, get: get, set: set }); } catch (e) { /* 略過 */ } }
  function position(st) {
    if (st.mode === 'ended') return st.dur === st.dur ? st.dur : st.pos;
    if (!st.p) return st.pos;
    var t = st.pos;
    try { if (st.p && st.p.el.readyState > 0) t = st.p.el.currentTime; } catch (e) { /* 略過 */ }
    return t;
  }
  function shadow(st) {   // 代播期間，原本那個元素讀到的是實際播放的狀態
    var el = st.el, N = st.N;
    def(el, 'paused', function () { return !(st.mode === 'loading' || st.mode === 'playing'); });
    def(el, 'ended', function () { return st.mode === 'ended'; });
    def(el, 'duration', function () {
      var d = NaN;
      try { d = st.p ? st.p.el.duration : st.dur; } catch (e) { d = NaN; }
      if (d === d && d > 0) return d;
      try { return N.duration.get.call(el); } catch (e2) { return NaN; }
    });
    def(el, 'currentTime', function () { return position(st); }, function (v) {
      v = +v || 0;
      if (st.p) { st.pos = v; try { st.p.el.currentTime = v; } catch (e) { /* 還沒載好：開始播的時候會用 st.pos */ } return; }
      if (st.mode === 'parked') { st.pos = v; return; }   // 停著的時候拖動：記下來，再播的時候從這裡開始
      drop(el, false);   // 已經播完又被拖回去：交還給原本的元素
      try { N.currentTime.set.call(el, v); } catch (e2) { /* 略過 */ }
    });
    st.onVol = function () { var p = st.p; if (!p) return; try { p.el.volume = clamp01(el.volume); p.el.muted = !!el.muted; } catch (e) { /* 略過 */ } };
    st.onRate = function () { var p = st.p; if (!p) return; try { p.el.playbackRate = el.playbackRate; } catch (e) { /* 略過 */ } };
    try { el.addEventListener('volumechange', st.onVol); el.addEventListener('ratechange', st.onRate); } catch (e) { /* 略過 */ }
  }
  function unshadow(st) {
    var el = st.el;
    try { el.removeEventListener('volumechange', st.onVol); el.removeEventListener('ratechange', st.onRate); } catch (e) { /* 略過 */ }
    if (el[KEY] !== st) return;
    ['paused', 'ended', 'duration', 'currentTime', KEY].forEach(function (k) { try { delete el[k]; } catch (e) { /* 略過 */ } });
  }
  function fire(st, type) {   // 在原本的元素上發事件；回傳「之後還是不是同一次代播」（監聽的人可能在裡面又播了別的）
    var el = st.el, w = viewOf(el);
    if (!w) return false;
    try { el.dispatchEvent(new (w.Event || window.Event)(type)); } catch (e) { /* 監聽的人自己出錯不關我們的事 */ }
    return el[KEY] === st;
  }
  function detach(st) {
    var p = st.p;
    st.p = null; clearTimeout(st.guard);
    if (p && p.st === st) release(p);
  }
  function rescue(win, N, el, err) {
    S.blocked++;
    armed = true;   // 這個瀏覽器真的會擋：之後每次點畫面都把播放器啟動好
    var st = { el: el, win: win, N: N, err: err, mode: 'loading', p: null, tried: [], guard: 0, dur: NaN, pos: 0, t0: Date.now(), src: srcOf(el, N), attr: attrOf(el, N), onVol: null, onRate: null, res: null, rej: null, promise: null };
    try { st.pos = +N.currentTime.get.call(el) || 0; } catch (e) { st.pos = 0; }
    st.promise = new (win.Promise || Promise)(function (res, rej) { st.res = res; st.rej = rej; });
    try { Object.defineProperty(el, KEY, { value: st, configurable: true, writable: true }); } catch (e) { return Promise.reject(err); }
    shadow(st);
    live.push(st);
    attempt(st);
    return st.promise;
  }
  function attempt(st) {
    var p = acquire(st);
    if (!p) { fail(st); return; }
    var a = p.el, el = st.el, g = ++p.gen, pr;
    st.p = p; p.st = st;
    try {
      a.loop = false; a.muted = false; a.volume = clamp01(el.volume);
      a.src = st.src;
      try { a.defaultPlaybackRate = el.defaultPlaybackRate; a.playbackRate = el.playbackRate; } catch (e1) { /* 略過 */ }
      try { if ('preservesPitch' in el && 'preservesPitch' in a) a.preservesPitch = el.preservesPitch; } catch (e2) { /* 略過 */ }
      if (st.pos > 0) { try { a.currentTime = st.pos; } catch (e3) { /* 略過 */ } }
      pr = nPlay.call(a);
    } catch (e) { pr = Promise.reject(e); }
    clearTimeout(st.guard);
    st.guard = setTimeout(function () { if (st.mode === 'loading') fail(st); }, START_MS);
    Promise.resolve(pr).then(function () { if (p.gen === g && p.st === st && st.mode === 'loading') started(st); }, function (e) {
      if (p.gen !== g || p.st !== st || st.mode !== 'loading') return;   // 已經換人用、或被我們自己中斷
      if (e && e.name === 'NotAllowedError') { p.ok = false; st.p = null; release(p); attempt(st); return; }   // 這台其實沒被啟動過：換下一台
      fail(st);
    });
  }
  function started(st) {
    if (st.mode !== 'loading') return;
    st.mode = 'playing'; clearTimeout(st.guard);
    S.rescued++; note(st, 'rescued');
    if (!aliveEl(st.el)) { kill(st); return; }
    if (fire(st, 'play')) fire(st, 'playing');
    st.res();
  }
  function fail(st) {   // 沒辦法代播：原本的拒絕原樣丟回去，呼叫端自己的退路照常運作
    if (st.mode !== 'loading') return;
    st.mode = 'dead';
    detach(st); unshadow(st); remove(live, st);
    S.failed++; note(st, 'failed');
    st.rej(st.err);
  }
  function finished(st) {   // 播完了
    var p = st.p;
    try { if (p) st.dur = p.el.duration; } catch (e) { /* 略過 */ }
    st.mode = 'ended';
    detach(st); remove(live, st);
    S.ended++; note(st, 'ended');
    if (!aliveEl(st.el)) { unshadow(st); return; }
    // 跟瀏覽器一樣的順序：timeupdate → pause → ended。之後 paused／ended 維持「播完」的樣子，直到這個元素再被拿去播別的
    if (fire(st, 'timeupdate') && fire(st, 'pause')) fire(st, 'ended');
  }
  function broke(st) {   // 播到一半壞了
    st.mode = 'dead';
    detach(st); unshadow(st); remove(live, st);
    note(st, 'error');
    fire(st, 'error');
  }
  function hold(st) {   // 被系統暫停：播放器先留著，系統之後自己接著播的話就繼續
    var p = st.p;
    st.mode = 'held'; p.heldAt = Date.now();
    clearTimeout(p.holdT);
    p.holdT = setTimeout(function () { if (p.st === st && st.mode === 'held') park(st); }, HOLD_MS);
    fire(st, 'pause');
  }
  function park(st) {   // 停在這裡：播放器歸還，播放位置先記著（currentTime 讀得到；之後再 play() 會從這裡接著播）
    var pos = position(st);
    try { if (st.p) st.dur = st.p.el.duration; } catch (e) { /* 略過 */ }
    st.pos = pos; st.mode = 'parked';
    detach(st); remove(live, st);
  }
  function resume(st) {   // 被系統暫停之後，呼叫端又按了播放
    var p = st.p, P = st.win.Promise || Promise;
    return new P(function (res, rej) {
      var pr;
      try { pr = nPlay.call(p.el); } catch (e) { pr = Promise.reject(e); }
      Promise.resolve(pr).then(function () { res(); }, function () { rej(st.err); });
    });
  }
  function stopByCaller(st) {   // 呼叫端對原本的元素呼叫了 pause()
    var mode = st.mode;
    if (mode !== 'loading' && mode !== 'playing' && mode !== 'held') return;   // 已經停著或播完：沒有事要做
    park(st);
    S.stopped++; note(st, 'stopped');
    if (mode === 'loading') { unshadow(st); st.rej(abortErr(st.win, 'a call to pause()')); }   // 跟瀏覽器一樣：還沒開始就被暫停，play() 的承諾以 AbortError 結束
    else if (mode === 'playing') later(function () { if (st.el[KEY] === st && fire(st, 'timeupdate')) fire(st, 'pause'); });   // 跟瀏覽器一樣：pause() 回來之後才發
    // held：pause 事件在被系統暫停的時候已經發過了
  }
  function drop(el, abort) {   // 換了來源、重新載入：這次代播作廢（不發事件）
    var st = el[KEY];
    if (!st) return;
    var mode = st.mode;
    st.mode = 'dead';
    detach(st); unshadow(st); remove(live, st);
    if (mode === 'loading') { note(st, 'replaced'); st.rej(abort ? abortErr(st.win, 'a new load request') : st.err); }
    else if (mode === 'playing' || mode === 'held') note(st, 'replaced');
    // parked／ended：只是把記著的狀態清掉
  }
  function kill(st) {   // 那個畫面不在了
    var mode = st.mode;
    if (mode === 'dead') return;
    st.mode = 'dead';
    detach(st); remove(live, st);
    try { unshadow(st); } catch (e) { /* 略過 */ }
    note(st, 'gone');
    if (mode === 'loading') st.rej(abortErr(st.win, 'the page going away'));
  }
  function check(st) {   // 播放中順便看：畫面還在嗎、來源有沒有被換掉
    if (!aliveEl(st.el)) { kill(st); return false; }
    var cur = st.attr, so = null;
    try { cur = attrOf(st.el, st.N); so = st.el.srcObject; } catch (e) { /* 略過 */ }
    if (cur !== st.attr || so) { drop(st.el, false); return false; }
    return true;
  }
  function gone(win) {
    live.slice().forEach(function (st) { if (st.win === win) kill(st); });
    speaks.slice().forEach(function (h) { if (h.owner === win) h.stop(); });
  }

  // ---------- 掛到每個同源視窗 ----------
  function patch(win, MP) {
    var N = { play: MP.play, pause: MP.pause, load: MP.load, src: desc(MP, 'src'), currentTime: desc(MP, 'currentTime'), duration: desc(MP, 'duration') };
    if (typeof N.play !== 'function' || typeof N.pause !== 'function' || !N.currentTime || !N.currentTime.get) return;
    Object.defineProperty(MP, MARK, { value: N });
    MP.play = function () {
      var el = this, st = el[KEY];
      if (st) {
        if (st.mode === 'loading') return st.promise;                       // 還在接手：同一個結果
        if (st.mode === 'playing') return (win.Promise || Promise).resolve();   // 已經在播
        if (st.mode === 'held') return resume(st);
        var from = st.mode === 'parked' ? st.pos : 0;
        drop(el, false);                                                    // 停著的、播完的又要再播：照原本的路走
        if (from > 0) { try { N.currentTime.set.call(el, from); } catch (e) { /* 略過 */ } }   // 停著的：從停下來的位置接著播
      }
      var r = N.play.apply(el, arguments);
      if (!r || typeof r.then !== 'function' || !candidate(el)) return r;   // 影片等等：原封不動
      return r.then(undefined, function (err) {
        if (!err || err.name !== 'NotAllowedError') throw err;
        var cur = el[KEY];
        if (cur && cur.mode === 'loading') return cur.promise;
        if (cur && cur.mode === 'playing') return undefined;
        if (cur) drop(el, false);
        if (!eligible(el, N)) throw err;
        return rescue(win, N, el, err);
      });
    };
    MP.pause = function () {
      var st = this[KEY];
      if (st) stopByCaller(st);
      return N.pause.apply(this, arguments);
    };
    if (typeof N.load === 'function') MP.load = function () { if (this[KEY]) drop(this, true); return N.load.apply(this, arguments); };
    if (N.src && N.src.set && N.src.configurable) {
      Object.defineProperty(MP, 'src', { configurable: true, enumerable: N.src.enumerable, get: N.src.get, set: function (v) { if (this[KEY]) drop(this, true); return N.src.set.call(this, v); } });
    }
  }
  function hook(win) {
    var doc = null, MP = null;
    try { if (!win) return; doc = win.document; MP = win.HTMLMediaElement && win.HTMLMediaElement.prototype; } catch (e) { return; }   // 跨網域的不管
    if (!doc) return;
    try { if (MP && !own(MP, MARK)) patch(win, MP); } catch (e) { /* 略過 */ }
    try {
      // 記在「文件」上：iframe 從一開始的空白頁換到真正的畫面時，視窗物件會沿用（原型上的包裝還在），但事件監聽會被清掉
      if (!own(doc, MARK)) {
        Object.defineProperty(doc, MARK, { value: true });
        GEST.forEach(function (t) { doc.addEventListener(t, onGesture, true); });
        if (win !== window) {
          parked['delete'](win);
          win.addEventListener('pagehide', function () { gone(win); });
          // 被外殼收起來（還留著、沒關）：這個畫面用 speak() 說到一半的話要停，收著的時候也不再開口
          win.addEventListener('wos:park', function () { parked.add(win); speaks.slice().forEach(function (h) { if (h.owner === win) h.stop(); }); });
          win.addEventListener('wos:unpark', function () { parked['delete'](win); });
          if (IOS && speechWins.indexOf(win) < 0) { var href = ''; try { href = win.location.href; } catch (e2) { href = ''; } if (href && href !== 'about:blank') speechWins.push(win); }
        }
      }
    } catch (e) { /* 略過 */ }
  }
  function scan(win, depth) {
    hook(win);
    if (depth > 3) return;
    var frames = null;
    try { frames = win.document.querySelectorAll('iframe'); } catch (e) { return; }
    for (var i = 0; i < frames.length; i++) {
      var w = null;
      try { w = frames[i].contentWindow; if (!w || !w.document) w = null; } catch (e) { w = null; }
      if (w) scan(w, depth + 1);
    }
  }
  function sweep() { live.slice().forEach(function (st) { if (!aliveEl(st.el)) kill(st); }); speaks.slice().forEach(function (h) { if (h.owner && !ownerAlive(h.owner)) h.stop(); }); }
  function ownerAlive(win) { try { if (win === window) return true; var fe = win.frameElement; return !!(fe && fe.isConnected && win.document && win.document.defaultView === win); } catch (e) { return false; } }

  // ---------- 用角色的雲端聲音說一句（給本來只會系統朗讀的畫面用） ----------
  var ducking = 0;
  function duckOst(on) {
    ducking = Math.max(0, ducking + (on ? 1 : -1));
    try { var O = window.WarmthOST; if (O && O.duck) O.duck('voiceout', ducking > 0, 0.16); } catch (e) { /* 略過 */ }
  }
  /** speak({ text, characterId, voice?, volume?, owner?（呼叫的那個視窗：它關掉就停）, onstart? })
      → { done: Promise<'played'｜'none'｜'stopped'>, stop() }；'none'＝這個角色沒有雲端聲音或沒成功，呼叫端照舊用系統朗讀 */
  function speak(o) {
    o = o || {};
    var text = String(o.text == null ? '' : o.text).trim().slice(0, 600), id = o.characterId;
    var h = { owner: o.owner || null, stopped: false, el: null, url: '', guard: 0, ducked: false, settle: null, stop: null };
    var done = new Promise(function (resolve) {
      var settled = false, startedAt = 0;
      h.settle = function (r) {
        if (settled) return; settled = true;
        remove(speaks, h); clearTimeout(h.guard);
        if (h.ducked) { h.ducked = false; duckOst(false); }
        if (h.el) { try { h.el.onended = h.el.onerror = null; h.el.pause(); h.el.removeAttribute('src'); h.el.load(); } catch (e) { /* 略過 */ } }
        if (h.url) { try { URL.revokeObjectURL(h.url); } catch (e) { /* 略過 */ } }
        resolve(r);
      };
      if (!text || !id) { h.settle('none'); return; }
      if (h.owner && (parked.has(h.owner) || !ownerAlive(h.owner))) { h.settle('stopped'); return; }   // 那個畫面已經被收起來或關掉：不開口
      speaks.push(h);
      var body = { text: text, characterId: id };
      if (o.voice && typeof o.voice === 'object') body.voice = o.voice;
      window.fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (res) {
        if (settled) return null;
        if (!res || res.status !== 200) { h.settle('none'); return null; }
        return res.blob();
      }).then(function (blob) {
        if (!blob || settled) return;
        var a = document.createElement('audio');
        h.url = URL.createObjectURL(blob); h.el = a;
        a.preload = 'auto'; a.volume = clamp01(o.volume == null ? 1 : o.volume); a.src = h.url;
        a.onended = function () { h.settle('played'); };
        a.onerror = function () { h.settle(startedAt ? 'played' : 'none'); };
        h.guard = setTimeout(function () { h.settle(startedAt ? 'played' : 'none'); }, SPEAK_MS);
        var pr = a.play();   // 一般瀏覽器直接播；被擋的話上面的包裝會接手
        if (pr && pr.then) pr.then(function () {
          if (settled) return;
          startedAt = Date.now(); h.ducked = true; duckOst(true);
          if (typeof o.onstart === 'function') { try { o.onstart(); } catch (e) { /* 略過 */ } }
        }, function () { h.settle('none'); });
      }).catch(function () { h.settle('none'); });
    });
    h.stop = function () { h.stopped = true; h.settle('stopped'); };
    return { done: done, stop: h.stop };
  }

  // ---------- 接上外殼 ----------
  scan(window, 0);
  document.addEventListener('load', function (e) {
    var t = e.target;
    if (t && t.tagName === 'IFRAME') { try { scan(t.contentWindow, 1); } catch (er) { /* 跨網域 */ } }
  }, true);
  setInterval(function () { scan(window, 0); sweep(); }, 1000);

  window.YWVoiceOut = {
    version: '1.0.0',
    /** 畫面一載入就來登記（os/ost.js 的 hookFrame 會順便呼叫）：比每秒掃一次更早掛上 */
    hook: function (win) { try { scan(win, 1); } catch (e) { /* 略過 */ } },
    /** 在手勢裡呼叫：把還沒啟動的播放器啟動好（平常不用自己叫，點畫面就會做） */
    unlock: function () { armed = true; onGesture(null); },
    /** 這個元素不要代播（例如自己用 Web Audio 控制音量的背景音樂） */
    ignore: function (el) { try { if (el) ignored.add(el); } catch (e) { /* 略過 */ } },
    speak: speak,
    /** 現在有沒有已啟動、空著的播放器（被擋的時候接得住） */
    get ready() { return pool.some(function (p) { return p.ok && !p.st; }); },
    get ios() { return IOS; },
    stats: function () {
      return { armed: armed, ios: IOS, pool: pool.map(function (p) { return (p.ok ? 'ok' : 'locked') + (p.st ? ':' + p.st.mode : '') + (p.priming ? ':priming' : ''); }),
        players: pool.map(function (p) { return { ok: p.ok, mode: p.st ? p.st.mode : '', volume: p.el.volume, rate: p.el.playbackRate, ready: p.el.readyState, net: p.el.networkState, paused: p.el.paused, err: p.el.error ? p.el.error.code : 0 }; }),
        live: live.length, speaking: speaks.length, blocked: S.blocked, rescued: S.rescued, failed: S.failed, ended: S.ended, stopped: S.stopped, primed: S.primed, log: S.log.slice(-12) };
    }
  };
})();
