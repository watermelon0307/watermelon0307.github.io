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

   順便處理的幾件事
   ・系統朗讀也要先啟動：iPhone／iPad 上每個視窗（最上層與每個 iframe）有自己的 speechSynthesis，第一次要在手勢裡說過話，之後
     不在手勢裡的朗讀才出得了聲。使用者點畫面時，這裡替還沒啟動的視窗說一句無聲的（瀏覽器聲音的角色、主持人、雲端失敗時的退路
     才不會整場沒聲音）。那一句有沒有被平台收下會確認；沒收下（例如滑動後放開手指不算手勢）就留到下一次點擊再試。
   ・要唸的字先清乾淨（YWVoiceOut.clean）：（輕笑）、*嘆氣*、【小聲】、[chuckles]、[[sing:…]]、<break>、表情符號這些是寫給畫面看的，
     不是台詞。speak() 送去合成前會清；各畫面（iframe）交給系統朗讀的字也會先清（包在那個畫面的 speechSynthesis.speak 上）。
   ・系統朗讀再交給 yw-say.js（YWSay.fit）：數字、時間、電話、顏文字、～整理成念得出來的樣子；那個畫面沒指定聲音的話，
     替它挑這台裝置最自然的中文聲音（同一種中文、增強版優先；不會把國語台詞交給粵語聲音）。
   ・YWVoiceOut.speak({ text, characterId, owner })：給「本來只會用系統朗讀」的畫面（狼人殺）用角色的雲端聲音說話。
     回報 'played'／'stopped'／'none'；'none'＝這個角色沒有雲端聲音或沒成功，呼叫端照舊用系統朗讀。
     owner 傳呼叫的那個 window：那個畫面被收起來或關掉時會自己停，收著的時候也不會開口。

   聲音設定的前提（這個檔不會變出聲音）：角色的聲音要設成雲端供應商（ElevenLabs／Fish／OpenAI）而且填了金鑰，後端的 /api/tts 才會回音檔；
   設成「瀏覽器」或沒填金鑰時，各畫面本來就是用這台裝置的系統朗讀。

   驗證方式：這裡沒有實機，是用模擬 WebKit 規則的測試環境驗的（手勢只在事件處理的當下算數、只有在手勢裡出過聲的那一台播放器可以再播、
   系統朗讀每個視窗各自解鎖）。
   想在實機上看狀況（iPhone／iPad 的瀏覽器沒有主控台）：網址後面加 ?voicecheck 再開一次，畫面下方會出現一張小卡，寫著
   被擋／接手／接不住的次數，可以按「複製」把細節貼出來。一碰別的地方它就收成右邊的一顆小圓點（不擋畫面），點圓點再展開；
   按 × 就關掉，平常完全不會出現。有主控台的話是 YWVoiceOut.stats()
   （blocked＝被平台擋的次數、rescued＝接手成功、failed＝接不住而退回原本的拒絕、early＝還沒點過畫面就被擋的，不算接不住）。 */
(function () {
  'use strict';
  if (window.YWVoiceOut) return;
  try { if (window.top !== window) return; } catch (e) { return; }
  var TP = window.HTMLMediaElement && window.HTMLMediaElement.prototype;
  if (!TP || typeof TP.play !== 'function') return;

  var VERSION = '1.3.0';
  var MARK = '__ywVoHook';        // 這個原型／文件已經掛上了
  var KEY = '__ywVo';             // 元素上：正在代播的狀態
  var POOL = 4;                   // 預先啟動的播放器數量（同時代播的上限）
  var START_MS = 10000;           // 接手後這麼久還沒開始出聲：放棄，把原本的拒絕丟回去
  var HOLD_MS = 30000;            // 被系統暫停（來電、切到背景）後，播放器先留這麼久，等系統自己接著播
  var SPEAK_MS = 200000;          // speak() 的保險逾時
  var GEST = ['pointerup', 'touchend', 'mouseup', 'click', 'keydown'];
  // 啟動系統朗讀只在這幾種事件試。touchend 不一定算手勢（滑動後放開的不算）：所以每次都確認那一句有沒有被收下，沒有就下次再試
  var SPEECH_GEST = { touchend: 1, click: 1, keydown: 1 };
  var SPEECH_SURE = 2;            // click 一定是手勢：在 click 裡試過這麼多次就當作啟動了（有的平台不回報成功）
  var SPEECH_TRIES = 8;           // 一個視窗最多試這麼多次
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
  // Apple 的瀏覽器核心（含 Mac 上的 Safari）預設都會擋「不在手勢裡的有聲播放」
  var APPLE = IOS || /Apple/.test(navigator.vendor || '');

  // 最上層原本的方法：代播用的播放器直接用這些，不經過任何包裝
  var nPlay = TP.play, nPause = TP.pause, nLoad = TP.load;
  var pool = [];                  // { el, ok, priming, st, gen, heldAt, holdT }
  var ignored = typeof WeakSet === 'function' ? new WeakSet() : { add: function () {}, has: function () { return false; } };
  var live = [];                  // 正在代播（或等著開始）的狀態
  var speaks = [];                // speak() 進行中的
  var parked = typeof WeakSet === 'function' ? new WeakSet() : { add: function () {}, has: function () { return false; }, 'delete': function () {} };   // 被外殼收起來的畫面（wos:park）
  // 要不要在手勢裡預先啟動播放器：Apple 的瀏覽器一開始就要（等被擋過才啟動的話，自動輪流發言的會議開始後使用者不再點畫面，
  // 整場都接不住）；其他瀏覽器等真的被擋過一次才開始
  var armed = APPLE;
  var S = { blocked: 0, rescued: 0, failed: 0, early: 0, ended: 0, stopped: 0, primed: 0, warmed: 0, log: [] };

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
    var p = { el: a, ok: false, ever: false, priming: false, st: null, gen: 0, heldAt: 0, holdT: 0 };   // ever＝曾經真的播成功過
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
    pr.then(function () { p.priming = false; p.ever = true; S.primed++; }, function (e) {
      p.priming = false;
      if (p.gen === g && e && e.name === 'NotAllowedError') p.ok = false;   // 這個事件不算手勢：同一下點擊的下一個事件再試
    });
  }
  // 系統朗讀也一樣要先啟動：iPhone／iPad 上每個視窗（最上層與每個 iframe）有自己的 speechSynthesis，第一次要在手勢裡說過話，
  // 之後不在手勢裡的朗讀才出得了聲（瀏覽器聲音的角色、主持人、雲端聲音失敗時的退路）。
  // 最上層也算：音樂面板與通話各自會啟動一次，但它們把程式發的點擊也當成手勢（新帳號開機時外殼會自己按「跳過教學」），
  // 那一次其實被擋掉、之後不再試——所以這裡一起顧。重複說一句無聲的沒有壞處。
  var sweepTimer = 0, maintenance = false;
  var speechWins = [];            // { win, doc, tries, sure, done }
  function wantSpeech(win, doc) {
    if (!IOS) return;
    for (var i = speechWins.length - 1; i >= 0; i--) { if (speechWins[i].win === win) { if (speechWins[i].doc === doc) return; speechWins.splice(i, 1); } }   // 同一個視窗換了頁：重新來
    speechWins.push({ win: win, doc: doc, tries: 0, sure: 0, done: false });
    if (win !== window) scheduleSweep();
  }
  function warmOne(r, sure) {
    try {
      var w = r.win, SS = w.speechSynthesis, U = w.SpeechSynthesisUtterance;
      if (w.document !== r.doc || !SS || !U) { r.done = true; return; }   // 那一頁已經不在了、或這個瀏覽器沒有系統朗讀
      if (SS.speaking || SS.pending) { r.done = true; S.warmed++; return; }   // 已經有話排進去了：被擋的那種根本排不進去，所以這個視窗啟動過了
      var u = new U(' ');
      u.volume = 0;
      var ok = function () { if (!r.done) { r.done = true; S.warmed++; } };
      u.onstart = ok; u.onend = ok;
      u.onerror = function (ev) { if (!ev || ev.error !== 'not-allowed') ok(); };   // 被取消、被插話也算收下了；只有「不允許」才是沒啟動
      r.tries++; if (sure) r.sure++;
      SS.speak(u);
      if (SS.speaking || SS.pending) ok();   // 排進去了＝平台收下了（被擋的話這一句會被直接丟掉）
      else if (r.sure >= SPEECH_SURE || r.tries >= SPEECH_TRIES) r.done = true;
    } catch (e) { r.done = true; }   // 那個畫面已經關掉
  }
  function warmSpeech(sure) {
    for (var i = speechWins.length - 1; i >= 0; i--) {
      var r = speechWins[i];
      if (!r.done) warmOne(r, sure);
      if (r.done) speechWins.splice(i, 1);
    }
  }
  function onGesture(e) {
    if (retired) return;
    if (e && e.isTrusted === false) return;   // 程式自己發的點擊解不了限制
    if (checkEl && e && checkEl.getAttribute('data-open') === '1' && !(e.target && checkEl.contains(e.target))) checkFold(false);   // 聲音檢查的小卡：碰別的地方就收起來，不擋畫面
    if (IOS && speechWins.length && (!e || SPEECH_GEST[e.type])) warmSpeech(!!e && e.type === 'click');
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
    // 最後才試「曾經啟動成功、後來被平台拒絕過一次」的（例如頁面在背景時被拒絕，回到前景不用再點就能恢復）。
    // 從來沒啟動過的不試：一定被拒絕，只是白白多載入幾次音檔、多被擋幾次
    if (!pick) pick = free.filter(function (p) { return p.ever; })[0] || null;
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
    if (!pool.some(function (p) { return p.ok || p.ever; })) {
      // 還沒有任何一台被啟動過（使用者還沒點過畫面）：接不住，原本的拒絕原樣丟回去。這種另外計，不算「接不住」——
      // 例如開機時別的模組用程式發的點擊去解鎖自己的播放器，那不是哪一句台詞沒唸出來
      S.early++;
      S.log.push({ at: Date.now(), page: pageOf(win), src: srcOf(el, N).slice(0, 5), what: 'early', ms: 0 });
      if (S.log.length > 30) S.log.shift();
      return (win.Promise || Promise).reject(err);
    }
    var st = { el: el, win: win, N: N, err: err, mode: 'loading', p: null, tried: [], guard: 0, dur: NaN, pos: 0, t0: Date.now(), src: srcOf(el, N), attr: attrOf(el, N), onVol: null, onRate: null, res: null, rej: null, promise: null };
    try { st.pos = +N.currentTime.get.call(el) || 0; } catch (e) { st.pos = 0; }
    st.promise = new (win.Promise || Promise)(function (res, rej) { st.res = res; st.rej = rej; });
    try { Object.defineProperty(el, KEY, { value: st, configurable: true, writable: true }); } catch (e) { return Promise.reject(err); }
    shadow(st);
    live.push(st);
    scheduleSweep();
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
    if (st.p) { st.p.ok = true; st.p.ever = true; }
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
  function gone(win, doc) {
    // iOS keeps one pending speech registration for each document, even
    // before the first gesture. Do not retain that document after eviction.
    for (var i = speechWins.length - 1; i >= 0; i--) {
      if (speechWins[i].doc === doc) speechWins.splice(i, 1);
    }
    live.slice().forEach(function (st) { if (st.win === win) kill(st); });
    speaks.slice().forEach(function (h) { if (h.owner === win) h.stop(); });
  }

  // ---------- 要唸的字先清乾淨 ----------
  // 寫給畫面看的東西不是台詞：（輕笑）、*嘆氣*、【小聲】、[chuckles]、[[sing:…]]、<break time="1s"/>、表情符號。
  // 系統朗讀會把它們照唸；雲端聲音裡只有少數模型認得方括號的英文語氣標記（ElevenLabs v3 之後），其他的也會照唸。
  // （…）那一條跟後端送去合成前的規則一樣（40 個字以內才當成舞台指示）。
  var RX_EMOJI;
  try { RX_EMOJI = new RegExp('[\\p{Extended_Pictographic}\\u{FE0F}\\u{200D}\\u{1F3FB}-\\u{1F3FF}]', 'gu'); }
  catch (e) { RX_EMOJI = /[\u2600-\u27BF\uFE0F\u200D]|[\uD83C-\uD83E][\uDC00-\uDFFF]/g; }   // 很舊的瀏覽器不認 \p{…}
  /** clean(text, { tags? })：回傳只剩「要唸出來的字」。tags: true＝留著方括號的英文語氣標記（只給認得它的聲音模型用） */
  function clean(text, o) {
    var s = String(text == null ? '' : text), keep = !!(o && o.tags);
    s = s.replace(/\[\[[^\]]*\]\]/g, ' ')                            // [[sing:…]] 這類控制標記
      .replace(/<#[\d.]+#>/g, ' ').replace(/<\/?[A-Za-z][^<>\n]{0,60}>/g, ' ')   // 停頓標記
      .replace(/\*\*([^*\n]{1,80})\*\*/g, '$1')                      // **強調**：字留著
      .replace(/\*[^*\n]{1,40}\*/g, ' ')                              // *動作*
      .replace(/[（(][^（()）\n]{0,40}[）)]/g, ' ')                      // （舞台指示）
      .replace(/【[^【】\n]{0,20}】/g, ' ')                              // 【小聲】
      .replace(/\[[^\[\]\n]{1,30}\]/g, function (m) { return keep && /^\[[A-Za-z][A-Za-z ,.'’-]*\]$/.test(m) ? m : ' '; })   // [chuckles]、[笑]
      .replace(RX_EMOJI, '')
      .replace(/[*`]+/g, ' ').replace(/(^|\n)\s*#+\s*/g, '$1')         // 落單的星號、反引號、標題記號
      .replace(/[~～]+/g, '～').replace(/\s+/g, ' ')
      .replace(/^[\s，、。；：,.;:]+/, '');                               // 拿掉開頭的標記之後剩下的標點
    return s.trim();
  }
  // 各畫面交給系統朗讀的字：先清一次。整句清完什麼都不剩的（只有舞台指示）照原樣，不去動它——
  // 空的一句在有些平台不會回報「唸完了」，那個畫面會卡著等。無聲的那一句（啟動用）不碰。最上層的不包：通話與唱歌各自處理。
  function patchSpeechText(win) {
    try {
      var SS = win.speechSynthesis;
      if (!SS || own(SS, MARK) || typeof SS.speak !== 'function') return;
      var orig = SS.speak;
      SS.speak = function (u) {
        try {
          if (u && u.volume !== 0 && typeof u.text === 'string') {
            var c = clean(u.text); if (c && c !== u.text) u.text = c;
            var N = window.YWSay; if (N && N.fit) N.fit(u, { win: win });   // 整理數字與符號；畫面沒指定聲音就挑最自然的（用那個畫面自己的聲音清單）
          }
        } catch (e) { /* 略過 */ }
        return orig.apply(SS, arguments);
      };
      Object.defineProperty(SS, MARK, { value: true });
    } catch (e) { /* 略過 */ }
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
    if (retired) return;
    var doc = null, MP = null;
    try { if (!win) return; doc = win.document; MP = win.HTMLMediaElement && win.HTMLMediaElement.prototype; } catch (e) { return; }   // 跨網域的不管
    if (!doc) return;
    try { if (MP && !own(MP, MARK)) patch(win, MP); } catch (e) { /* 略過 */ }
    try {
      // 記在「文件」上：iframe 從一開始的空白頁換到真正的畫面時，視窗物件會沿用（原型上的包裝還在），但事件監聽會被清掉
      if (!own(doc, MARK)) {
        Object.defineProperty(doc, MARK, { value: true });
        GEST.forEach(function (t) { doc.addEventListener(t, onGesture, true); });
        doc.addEventListener('load', frameLoaded, true);
        if (win === window) wantSpeech(win, doc);
        if (win !== window) {
          patchSpeechText(win);
          parked['delete'](win);
          var leave = function () { gone(win, doc); };
          win.addEventListener('pagehide', leave);
          win.addEventListener('wos:discard', leave);
          win.addEventListener('pageshow', function (event) {
            if (event.persisted && win.document === doc) wantSpeech(win, doc);
          });
          // 被外殼收起來（還留著、沒關）：這個畫面用 speak() 說到一半的話要停，收著的時候也不再開口
          win.addEventListener('wos:park', function () { parked.add(win); speaks.slice().forEach(function (h) { if (h.owner === win) h.stop(); }); });
          win.addEventListener('wos:unpark', function () { parked['delete'](win); });
          var href = ''; try { href = win.location.href; } catch (e2) { href = ''; }
          if (href && href !== 'about:blank') wantSpeech(win, doc);
        }
      }
    } catch (e) { /* 略過 */ }
  }
  // Register new documents at load, including grandchildren of the shell.
  // Enumerate browsing contexts when a page was already loaded. Never walk
  // the whole DOM on a timer just to discover an iframe.
  function frameLoaded(event) {
    var target = event.target;
    if (target && target.tagName === 'IFRAME') {
      try { if (target.contentWindow) scan(target.contentWindow, 1); } catch (e) { /* 跨網域 */ }
    }
  }
  function scan(win, depth) {
    hook(win);
    if (depth > 3) return;
    var count = 0;
    try { if (!win.document) return; count = win.frames.length; } catch (e) { return; }
    for (var i = 0; i < count; i++) {
      try {
        var child = win.frames[i];
        if (child && child.document) scan(child, depth + 1);
      } catch (e) { /* 跨網域 */ }
    }
  }
  function scheduleSweep() {
    if (retired || suspended) return;
    var idle = !live.length && !speaks.length;
    if (idle && !speechWins.some(function (r) { return r.win !== window; })) return;
    if (sweepTimer && (idle || !maintenance)) return;
    clearTimeout(sweepTimer);
    maintenance = idle;
    sweepTimer = setTimeout(sweep, idle ? 5000 : 1000);
  }
  function sweep() {
    sweepTimer = 0;
    live.slice().forEach(function (st) { if (!aliveEl(st.el)) kill(st); });
    speaks.slice().forEach(function (h) { if (h.owner && !ownerAlive(h.owner)) h.stop(); });
    for (var i = speechWins.length - 1; i >= 0; i--) {
      var r = speechWins[i];
      if (!ownerAlive(r.win) || r.win.document !== r.doc) speechWins.splice(i, 1);
    }
    scheduleSweep();
  }
  function ownerAlive(win) { try { if (win === window) return true; var fe = win.frameElement; return !!(fe && fe.isConnected && win.document && win.document.defaultView === win); } catch (e) { return false; } }

  // ---------- 用角色的雲端聲音說一句（給本來只會系統朗讀的畫面用） ----------
  var ducking = 0;
  function duckOst(on) {
    ducking = Math.max(0, ducking + (on ? 1 : -1));
    try { var O = window.WarmthOST; if (O && O.duck) O.duck('voiceout', ducking > 0, 0.16); } catch (e) { /* 略過 */ }
  }
  // The owner can disappear before a response arrives or inside a callback.
  var retired = false, suspended = false;
  function blocked(owner, signal) {
    return retired || suspended || (signal && signal.aborted) ||
      (owner && (parked.has(owner) || !ownerAlive(owner)));
  }
  function stopSpeech() {
    speaks.slice().forEach(function (h) { h.stop(); });
  }
  // Keep a high surrogate with its following low surrogate when the
  // optional pronunciation helper hasn't loaded.
  function prefix(text, limit) {
    var p = text.slice(0, limit);
    return /[\uD800-\uDBFF]$/.test(p) ? p.slice(0, -1) : p;
  }
  /** speak({ text, characterId, voice?, volume?, owner?（呼叫的那個視窗：它關掉就停）, onstart?, onaudio?, tags?, signal?, prev? })
      onaudio(blob, el)：音檔拿到、開始播之前呼叫一次（唯讀：給 Live2D 對嘴型用，不要去動播放器）
      prev：上一段念的字（轉給 /api/tts 的 prev，讓這一段的語氣接得上；只送最後 240 字，後端也只用這麼多）
      → { done: Promise<'played'｜'none'｜'stopped'>, stop(), status() }；'none'＝這個角色沒有雲端聲音或沒成功，呼叫端照舊用系統朗讀；
        status()＝/api/tts 回的 HTTP 狀態（204／404＝沒有雲端聲音；0＝沒有送出或連不上）。
      超過 600 字的只念前 600 字（截在句子結束的地方）；長文請用 speakLong，分段送、每段帶上一段 prev。
      text 會先用 clean() 清過（tags: true＝留著方括號的英文語氣標記）；清完沒有字可唸（整句都是舞台指示）回報 'played' */
  function speak(o) { return lineHandle(o, false); }
  // Same cancellation, owner and usage limits as speak(). Start is one-shot.
  function prepare(o) { return lineHandle(o, true); }
  function lineHandle(o, prepareOnly) {
    var waiting = prepareOnly, advance = null;
    o = o || {};
    var raw = String(o.text == null ? '' : o.text).trim(), N = window.YWSay, text = clean(raw, { tags: !!o.tags }), id = o.characterId;
    text = N && N.cut ? N.cut(text, 600) : prefix(text, 600);   // 太長：截在句子結束的地方
    var h = { owner: o.owner || null, el: null, url: '', guard: 0, ducked: false, settle: null, stop: null, ac: null, status: 0 };
    var signal = o.signal && typeof o.signal.addEventListener === "function" && typeof o.signal.removeEventListener === "function" ? o.signal : null;
    h.stop = function () { h.settle("stopped"); };
    var done = new Promise(function (resolve) {
      var settled = false, startedAt = 0;
      h.settle = function (r) {
        if (settled) return; settled = true;
        advance = null;
        remove(speaks, h); clearTimeout(h.guard);
        if (signal) signal.removeEventListener("abort", h.stop);
        if (h.ac) { try { h.ac.abort(); } catch (e) { /* 略過 */ } h.ac = null; }   // 語音還在做就被停掉：請求一起取消，不用白做
        if (h.ducked) { h.ducked = false; duckOst(false); }
        if (h.el) { try { h.el.onplaying = h.el.onended = h.el.onerror = null; h.el.pause(); h.el.removeAttribute('src'); h.el.load(); } catch (e) { /* 略過 */ } }
        if (h.url) { try { URL.revokeObjectURL(h.url); } catch (e) { /* 略過 */ } }
        resolve(r);
      };
      if (!raw || !id) { h.settle('none'); return; }
      if (blocked(h.owner, signal)) { h.stop(); return; }
      if (!text) { h.settle('played'); return; }   // 整句都是舞台指示：沒有要唸的字（回報「唸完了」，呼叫端才不會拿原文去給系統朗讀）
      if (signal) signal.addEventListener("abort", h.stop, { once: true });
      speaks.push(h);
      scheduleSweep();
      var body = { text: text, characterId: id }, req = { method: 'POST', headers: { 'Content-Type': 'application/json' } };
      if (o.voice && typeof o.voice === 'object') body.voice = o.voice;
      var pv = typeof o.prev === 'string' ? clean(o.prev, { tags: !!o.tags }) : '';
      if (pv) body.prev = pv.slice(-240).replace(/^[\uDC00-\uDFFF]/, "");   // F2：上一段（後端 /api/tts 的 ywPrev），分段念的時候語氣接得上
      try { if (typeof AbortController === 'function') { h.ac = new AbortController(); req.signal = h.ac.signal; } } catch (e) { h.ac = null; }
      var driver = null;
      // Callers that analyse the original audio still get a full Blob.
      if (!waiting && o.stream === true && h.ac && !o.onaudio) try {
        var transport = window.YWVoiceStream || h.owner?.YWVoiceStream;
        if (transport?.supported?.()) { driver = transport; body.stream = true; }
      } catch (e) { /* 解碼器不可用，仍可播放完整音檔 */ }
      try { req.body = JSON.stringify(body); } catch (err) { h.settle("none"); return; }
      // Bound preparation separately from playback. A stalled request or
      // body read must not retain a speaker or start an automatic retry.
      h.guard = setTimeout(function () { h.settle("none"); }, SPEAK_MS);
      var request;
      try { request = window.fetch("/api/tts", req); }
      catch (err) { h.settle("none"); return; }
      function current() {
        if (!settled && blocked(h.owner, signal)) h.stop();
        return !settled;
      }
      function began() {
        if (!current() || startedAt) return;
        startedAt = Date.now(); h.ducked = true; duckOst(true);
        clearTimeout(h.guard);
        h.guard = setTimeout(function () { h.settle('played'); }, SPEAK_MS);
        if (typeof o.onstart === 'function') { try { o.onstart(); } catch (e) { /* 略過 */ } }
      }
      function element() {
        var a = document.createElement('audio');
        a.preload = 'auto'; a.volume = clamp01(o.volume == null ? 1 : o.volume);
        return a;
      }
      function attach(a) {
        if (typeof o.onplayer === 'function') { try { o.onplayer(a); } catch (e) { /* 略過 */ } }
        return current();
      }
      function playFile(blob) {
        if (!current()) return;
        try {
          var a = h.el = element();
          h.url = URL.createObjectURL(blob); a.src = h.url;
          a.onended = function () { h.settle('played'); };
          a.onerror = function () { h.settle(startedAt ? 'played' : 'none'); };
          clearTimeout(h.guard);
          h.guard = setTimeout(function () { h.settle(startedAt ? 'played' : 'none'); }, SPEAK_MS);
          if (typeof o.onaudio === 'function') { try { o.onaudio(blob, a); } catch (e) { /* 略過 */ } }
          if (!current() || !attach(a)) return;
          var pr = a.play();
          if (pr && pr.then) pr.then(began,function () { h.settle('none'); });
          else a.onplaying = began;
        } catch (e) { h.settle('none'); }
      }
      function ready(blob) {
        h.ac = null;
        if (!current()) return;
        if (!blob || !blob.size) { h.settle('none'); return; }
        // A prepared turn owns its file. Never depend on a second /api/tts
        // request finding it in cache (non-MP3, no space or lost response).
        if (waiting) advance = function () { playFile(blob); };
        else playFile(blob);
      }
      Promise.resolve(request).then(function (res) {
        if (!current()) {
          try { res?.body?.cancel?.()?.catch?.(function () {}); } catch (e) {}
          return;
        }
        h.status = res ? res.status : 0;
        if (!res || res.status !== 200) { h.settle('none'); return; }
        if (!driver || !driver.streamed(res)) return res.blob().then(ready);
        var audio = element();
        // The stream driver owns the decoder until it ends, aborts, or
        // hands the already received data back for complete-file playback.
        driver.play(audio,res,{
          signal:h.ac.signal, rate:1,
          started:function () { if (current() && attach(audio)) began(); },
          fallback:ready,
          ended:function () { h.settle('played'); },
          failed:function (heard) { h.settle(heard ? 'played' : 'none'); }
        });
      }).catch(function () { h.settle(startedAt ? 'played' : 'none'); });
    });
    var line = { done: done, stop: h.stop, status: function () { return h.status; } };
    if (prepareOnly) line.start = function () {
      if (!waiting) return;
      waiting = false;
      var play = advance;
      advance = null;
      if (play) play();
    };
    return line;
  }

  // ---------- 長文分段念（F2 深夜故事）：每段最多 600 字、切在句子結束的地方，逐段送 /api/tts、每段帶上一段 prev ----------
  /** parts(text, max?)：先 clean() 再切成每段最多 max 字（預設 600，上限依 /api/tts 每次 600 字）；回傳字串陣列 */
  function parts(text, max, o) {
    max = Math.max(50, Math.min(600, Math.floor(+max) || 600));
    var N = window.YWSay, rest = clean(text, o), out = [];
    while (rest && out.length < 400) {
      var p = N && N.cut ? N.cut(rest, max) : '';
      if (!p) p = prefix(rest, max);
      out.push(p.trim());
      rest = rest.slice(p.length).trim();
    }
    return out.filter(Boolean);
  }
  /** speakLong({ text, characterId, signal?, prev?（text 之前那一段）, from?（從第幾段開始）, max?, voice?, volume?, owner?, tags?, onpart?(i, n, 這一段), onaudio?(blob, el, i) })
      → { done: Promise<'played'｜'none'｜'stopped'>, stop(), parts, at()（念到第幾段）, status()（最後一段 /api/tts 的 HTTP 狀態） }
      一段一段來：前一段念完才送下一段（停了就不再送）；哪一段回 'none' 就停在那一段，呼叫端從 at() 那段改用系統朗讀。 */
  function speakLong(o) {
    o = o || {};
    var list = parts(o.text, o.max, { tags: !!o.tags }), i = Math.max(0, Math.floor(+o.from || 0)), cur = null, stopped = false, status = 0;
    var api = { parts: list, at: function () { return i; }, status: function () { return status; }, stop: function () { stopped = true; if (cur) cur.stop(); } };
    api.done = new Promise(function (resolve) {
      if (!String(o.text == null ? '' : o.text).trim() || !o.characterId) { resolve('none'); return; }
      (function next() {
        if (stopped || blocked(o.owner, o.signal)) { resolve('stopped'); return; }
        if (i >= list.length) { resolve('played'); return; }
        var k = i, prev = k > 0 ? list[k - 1] : String(o.prev || '');
        if (typeof o.onpart === 'function') { try { o.onpart(k, list.length, list[k]); } catch (e) { /* 略過 */ } }
        if (stopped || blocked(o.owner, o.signal)) { resolve("stopped"); return; }
        var h = cur = speak({ text: list[k], characterId: o.characterId, voice: o.voice, volume: o.volume, owner: o.owner, signal: o.signal, tags: o.tags, prev: prev, onstart: o.onstart,
          onaudio: typeof o.onaudio === 'function' ? function (blob, el) { o.onaudio(blob, el, k); } : null });
        h.done.then(function (r) {
          status = h.status(); cur = null;
          if (r !== 'played') { resolve(stopped ? 'stopped' : r); return; }
          i = k + 1; next();
        });
      })();
    });
    return api;
  }

  // ---------- 聲音檢查（網址帶 ?voicecheck 才出現；iPhone／iPad 的瀏覽器沒有主控台，用這個看狀況） ----------
  // 一張小卡在畫面下方；一碰別的地方就收成右邊緣的一顆小圓點（不擋住正在用的畫面），點圓點再展開。
  var CHECK_KEY = 'yw.voicecheck', checkEl = null, checkT = 0;
  function ready() { var n = 0; for (var i = 0; i < pool.length; i++) if (pool[i].ok || pool[i].ever) n++; return n; }
  function verdict() {
    if (S.failed > 0 && S.rescued > 0) return '接手了 ' + S.rescued + ' 句，有 ' + S.failed + ' 句沒接住';
    if (S.failed > 0) return '沒接住：' + S.failed + ' 句退回了系統語音';
    if (S.rescued > 0) return '正常：被擋的都改用角色的聲音播出了';
    if (!armed) return '這個瀏覽器沒有擋過角色的聲音';
    if (!ready()) return '先點一下畫面，再開一場有朗讀的會議';
    return '準備好了。開一場有朗讀的會議再回來看';
  }
  function report() {   // 給「複製」用的整段文字
    var waiting = speechWins.filter(function (r) { return !r.done; }).map(function (r) { return pageOf(r.win) || '?'; });
    var lines = ['餘溫 聲音檢查 ' + VERSION, verdict(),
      '被擋 ' + S.blocked + '｜接手 ' + S.rescued + '｜接不住 ' + S.failed + '｜還沒點畫面時 ' + S.early,
      '播放器 ' + ready() + '/' + POOL + ' 就緒（' + pool.map(function (p) { return (p.ok ? 'ok' : p.ever ? 'was-ok' : 'locked') + (p.st ? ':' + p.st.mode : ''); }).join(' ') + '）',
      '系統朗讀：已啟動 ' + S.warmed + ' 個畫面' + (waiting.length ? '，還沒啟動 ' + waiting.join('、') : ''),
      '播完 ' + S.ended + '｜被停 ' + S.stopped + '｜正在播 ' + live.length,
      '最近：' + (S.log.slice(-8).map(function (x) { return x.page + ' ' + x.what + ' ' + x.ms + 'ms'; }).join('；') || '（沒有）'),
      (IOS ? 'iOS/iPadOS' : APPLE ? 'Apple' : 'other') + '｜' + String(navigator.userAgent || '').slice(0, 160)];
    return lines.join('\n');
  }
  function copyText(t) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return oldCopy(t); }); } catch (e) { /* 換舊的做法 */ }
    return Promise.resolve(oldCopy(t));
  }
  function oldCopy(t) {
    var ta = document.createElement('textarea'), ok = false;
    ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-999px;top:0;opacity:0';
    document.body.appendChild(ta); ta.select();
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
  function checkPaint() {
    if (!checkEl) return;
    var q = function (k) { return checkEl.querySelector('[data-k="' + k + '"]'); };
    q('v').textContent = verdict();
    q('b').textContent = S.blocked - S.early; q('r').textContent = S.rescued; q('f').textContent = S.failed;   // 還沒點過畫面就被擋的不列在卡上（「複製」的細節裡有）
    q('p').textContent = ready() + '/' + POOL;
    q('d').textContent = S.rescued;
    checkEl.setAttribute('data-state', S.failed > 0 ? 'warn' : S.rescued > 0 ? 'ok' : 'idle');
  }
  function checkFold(open) {
    if (!checkEl) return;
    checkEl.setAttribute('data-open', open ? '1' : '0');
    var card = checkEl.querySelector('.c'), dot = checkEl.querySelector('.d');
    try { card.inert = !open; dot.inert = !!open; } catch (e) { /* 略過 */ }
  }
  function checkOpen() {
    if (checkEl) { checkFold(true); return; }
    if (!document.body) return;
    var E = 'cubic-bezier(.22,1,.36,1)';
    var css = '#ywVoCheck{position:fixed;inset:0;z-index:2147483000;pointer-events:none;color:#E8EDF6;' +
      'font:400 12.5px/1.5 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif;-webkit-font-smoothing:antialiased}' +
      '#ywVoCheck .c,#ywVoCheck .d{position:absolute;pointer-events:auto;background:rgba(19,27,43,.78);-webkit-backdrop-filter:blur(22px) saturate(130%);backdrop-filter:blur(22px) saturate(130%);' +
      'box-shadow:inset 0 0 0 1px rgba(174,200,245,.2),inset 0 1px 0 rgba(226,239,255,.08),0 20px 50px -20px rgba(0,0,0,.8);transition:opacity .28s ' + E + ',transform .42s ' + E + ',visibility 0s}' +
      '#ywVoCheck .c{left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 14px);box-sizing:border-box;width:min(calc(100vw - 24px),372px);display:flex;align-items:center;gap:4px;' +
      'padding:12px 6px 12px 18px;border-radius:20px;transform:translate(-50%,0)}' +
      '#ywVoCheck .c::before{content:"";position:absolute;left:0;top:14px;bottom:14px;width:2px;border-radius:2px;background:#9AAAC3;opacity:.7;transition:background .3s,box-shadow .3s}' +
      '#ywVoCheck[data-state="ok"] .c::before{background:#AEC8F5;box-shadow:0 0 12px #AEC8F5}#ywVoCheck[data-state="warn"] .c::before{background:#CDB58A;box-shadow:0 0 12px #CDB58A}' +
      '#ywVoCheck .t{flex:1;min-width:0;cursor:pointer;-webkit-tap-highlight-color:transparent}#ywVoCheck .e{font-size:10px;letter-spacing:.24em;color:#9AAAC3}#ywVoCheck .v{margin-top:1px;font-size:13px}' +
      '#ywVoCheck .n{margin-top:3px;font-size:11.5px;color:#9AAAC3;font-variant-numeric:tabular-nums}#ywVoCheck .n b{font-weight:500;color:#E8EDF6;margin:0 8px 0 3px}' +
      '#ywVoCheck button{all:unset;box-sizing:border-box;flex:none;min-width:44px;height:44px;padding:0 8px;display:grid;place-items:center;border-radius:14px;color:#9AAAC3;font:inherit;font-size:12px;letter-spacing:.08em;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
      '#ywVoCheck .c button{transition:color .2s,background .2s}#ywVoCheck .c button:active{background:rgba(174,200,245,.1);color:#E8EDF6}#ywVoCheck button:focus-visible{outline:1.5px solid #AEC8F5;outline-offset:-3px}' +
      '#ywVoCheck svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.4;stroke-linecap:round}' +
      // 收起來的樣子：右邊緣的一顆小圓點，裡面是「接手」的次數
      '#ywVoCheck button.d{right:calc(env(safe-area-inset-right,0px) + 6px);top:50%;width:44px;min-width:44px;margin-top:-22px;padding:0;border-radius:50%;' +
      'color:#E8EDF6;font-size:13px;letter-spacing:0;font-variant-numeric:tabular-nums;transform:none}' +
      '#ywVoCheck[data-state="ok"] .d{box-shadow:inset 0 0 0 1px rgba(174,200,245,.7),0 0 14px -2px rgba(174,200,245,.5),0 20px 50px -20px rgba(0,0,0,.8)}' +
      '#ywVoCheck[data-state="warn"] .d{box-shadow:inset 0 0 0 1px rgba(205,181,138,.8),0 0 14px -2px rgba(205,181,138,.5),0 20px 50px -20px rgba(0,0,0,.8)}' +
      '#ywVoCheck[data-open="1"] .d{opacity:0;visibility:hidden;transform:scale(.8);transition-delay:0s,0s,.28s}' +
      '#ywVoCheck[data-open="0"] .c{opacity:0;visibility:hidden;transform:translate(-50%,12px);transition-delay:0s,0s,.28s}' +
      '@media (prefers-reduced-motion:reduce){#ywVoCheck .c,#ywVoCheck .d,#ywVoCheck .c::before,#ywVoCheck .c button{transition:none}}';
    var st = document.createElement('style'); st.id = 'ywVoCheckCss'; st.textContent = css;
    var el = document.createElement('div'); el.id = 'ywVoCheck'; el.setAttribute('data-state', 'idle'); el.setAttribute('data-open', '1');
    el.innerHTML = '<div class="c" role="status"><div class="t" data-a="fold"><div class="e">聲音檢查</div><div class="v" data-k="v"></div>' +
      '<div class="n">被擋<b data-k="b">0</b>接手<b data-k="r">0</b>接不住<b data-k="f">0</b>播放器<b data-k="p">0/4</b></div></div>' +
      '<button type="button" data-a="copy" aria-label="複製檢查結果">複製</button>' +
      '<button type="button" data-a="close" aria-label="關掉聲音檢查"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button></div>' +
      '<button type="button" class="d" data-a="open" aria-label="打開聲音檢查"><span data-k="d">0</span></button>';
    el.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-a]') : null, a = b && b.getAttribute('data-a');
      if (a === 'close') checkClose();
      else if (a === 'open') checkFold(true);
      else if (a === 'fold') checkFold(false);
      else if (a === 'copy') Promise.resolve(copyText(report())).then(function (ok) { b.textContent = ok ? '已複製' : '複製不了'; setTimeout(function () { b.textContent = '複製'; }, 1600); });
    });
    (document.head || document.documentElement).appendChild(st); document.body.appendChild(el);
    checkEl = el; checkFold(true); checkPaint();
    checkT = setInterval(checkPaint, 1000);
    try { sessionStorage.setItem(CHECK_KEY, '1'); } catch (e) { /* 略過 */ }
  }
  function checkClose() {
    clearInterval(checkT); checkT = 0;
    if (checkEl) { try { checkEl.parentNode.removeChild(checkEl); } catch (e) { /* 略過 */ } checkEl = null; }
    var st = document.getElementById('ywVoCheckCss'); if (st && st.parentNode) st.parentNode.removeChild(st);
    try { sessionStorage.removeItem(CHECK_KEY); } catch (e) { /* 略過 */ }
  }
  function checkWanted() {
    try { if (/[?&]voicecheck(?:[=&]|$)/i.test(location.search)) return true; } catch (e) { /* 略過 */ }
    try { return sessionStorage.getItem(CHECK_KEY) === '1'; } catch (e2) { return false; }
  }

  // ---------- 接上外殼 ----------
  scan(window, 0);
  if (checkWanted()) { if (document.body) checkOpen(); else document.addEventListener('DOMContentLoaded', checkOpen); }
  document.addEventListener("yw:owner-leaving", function () {
    retired = true;
    stopSpeech();
    live.slice().forEach(kill);
    speechWins.length = 0;
    clearTimeout(sweepTimer);
    sweepTimer = 0;
  }, { once: true });
  window.addEventListener('pagehide', function () {
    suspended = true;
    stopSpeech();
    clearTimeout(sweepTimer);
    sweepTimer = 0;
  });
  window.addEventListener('pageshow', function (event) {
    suspended = false;
    if (event.persisted) { scan(window, 0); scheduleSweep(); }
  });

  window.YWVoiceOut = {
    version: VERSION,
    /** 畫面一載入就來登記（os/ost.js 的 hookFrame 會順便呼叫） */
    hook: function (win) { try { scan(win, 1); } catch (e) { /* 略過 */ } },
    /** 在手勢裡呼叫：把還沒啟動的播放器啟動好（平常不用自己叫，點畫面就會做） */
    unlock: function () { armed = true; onGesture(null); },
    /** 這個元素不要代播（例如自己用 Web Audio 控制音量的背景音樂） */
    ignore: function (el) { try { if (el) ignored.add(el); } catch (e) { /* 略過 */ } },
    speak: speak,
    prepare: prepare,
    /** 長文分段念（每段最多 600 字、帶上一段 prev）和分段的規則：speakLong(o)、parts(text, max) */
    speakLong: speakLong,
    parts: parts,
    /** 只留下要唸出來的字：拿掉（舞台指示）、*動作*、【標記】、[語氣標記]、[[控制標記]]、<break>、表情符號。
        各畫面要自己朗讀時可以先用它；clean(text, { tags: true }) 會留著方括號的英文語氣標記（給認得它的聲音模型） */
    clean: clean,
    /** 聲音檢查的小卡：check(true) 打開、check(false) 關掉（平常用網址 ?voicecheck 打開） */
    check: function (on) { if (on === false) checkClose(); else checkOpen(); },
    /** 檢查結果的文字版（小卡的「複製」就是這一段） */
    report: report,
    /** 現在有沒有已啟動、空著的播放器（被擋的時候接得住） */
    get ready() { return pool.some(function (p) { return (p.ok || p.ever) && !p.st; }); },
    get ios() { return IOS; },
    stats: function () {
      return { armed: armed, ios: IOS, pool: pool.map(function (p) { return (p.ok ? 'ok' : 'locked') + (p.st ? ':' + p.st.mode : '') + (p.priming ? ':priming' : ''); }),
        speech: speechWins.map(function (r) { return { page: pageOf(r.win), tries: r.tries, sure: r.sure, done: r.done }; }), warmed: S.warmed,
        players: pool.map(function (p) { return { ok: p.ok, mode: p.st ? p.st.mode : '', volume: p.el.volume, rate: p.el.playbackRate, ready: p.el.readyState, net: p.el.networkState, paused: p.el.paused, err: p.el.error ? p.el.error.code : 0 }; }),
        live: live.length, speaking: speaks.length, blocked: S.blocked, rescued: S.rescued, failed: S.failed, early: S.early, ended: S.ended, stopped: S.stopped, primed: S.primed, log: S.log.slice(-12) };
    }
  };
})();
