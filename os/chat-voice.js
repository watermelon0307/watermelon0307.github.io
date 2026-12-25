/* 聊天室：每一則 TA 的訊息都有自己的語音（WARMTH OS · 聊天，os/chat-voice.js）
   - 泡泡上方一顆小播放鍵，寫著秒數：點一下用 TA 的聲音唸這一則，再點一下停；同一時間只會唸一則。
   - 唸的是泡泡裡的原文：只說原文的角色（yw-nl.js，包括「聲音設成日文／韓文…但沒設說話語言」的角色）唸日文、韓文，
     畫面照舊顯示中文字幕。舊訊息還是中文的（改設定之前說的），就照中文唸，播放鍵上標「中」讓你知道。
   - 雲端聲音（後端 /api/tts）做好的音檔存在這台裝置的 IndexedDB：同一句、同一個聲音設定，第二次直接播，不再重做。
     存太多（超過 300 則）時，先丟最久沒聽的。瀏覽器朗讀的聲音不用存（本來就是當下念）。
   - 自動播放（我的 → 通知與聲音 →「自動播放語音」，存在 localStorage warmth.voice.autoplay，預設關）：
     打開聊天室之後 TA 新傳來的訊息依序自動唸；你開始打字、按住說話、或自己點了別的播放鍵，就停下來並清掉排隊。
     iPhone／iPad 要先在畫面上點過一次才能自己出聲（外殼的 YWVoiceOut 會接手被擋下的播放；還沒點過就照實不出聲）。
   不會假造聲音：沒有雲端聲音、雲端做失敗時，用這台裝置的系統朗讀；連系統朗讀都沒有就提示，不播任何東西。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || window.__ywChatVoice) return;
  window.__ywChatVoice = true;

  var AUTO_KEY = 'warmth.voice.autoplay';
  var CSS_URL = (function () { try { return new URL('chat-voice.css', (document.currentScript && document.currentScript.src) || location.href).href; } catch (e) { return 'chat-voice.css'; } })();
  var DB_NAME = 'warmth-voice-cache', STORE = 'clips', MAX_CLIPS = 300;

  function T(k, zh) { try { return window.WarmthI18n && window.WarmthI18n.t ? window.WarmthI18n.t(k, zh) : zh; } catch (e) { return zh; } }
  function top() { try { return window.top; } catch (e) { return window; } }
  function autoOn() { try { return localStorage.getItem(AUTO_KEY) === '1'; } catch (e) { return false; } }

  // ---------- 小工具 ----------
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  /** 角色說外語、但這則還是中文（改設定之前說的）：有中文字幕的一定是原文；沒有字幕的看有沒有那個語言的字 */
  function stillZh(n, m, text) { return !!(n && n.test && !(m && m.sub) && !n.test.test(text)); }
  function nlOf(ch) { try { var N = top().ywNL; return N && N.of ? N.of(ch) : null; } catch (e) { return null; } }
  /** 要唸的字：拿掉字幕標記、（動作）、*動作*、表情符號（外殼有 YWVoiceOut.clean 就用那一套） */
  function speakText(t) {
    var s = String(t || '').replace(/\[\[[^\]]*\]\]/g, ' ');
    try { var V = top().YWVoiceOut; if (V && V.clean) return String(V.clean(s) || '').trim(); } catch (e) { /* 略過 */ }
    return s.replace(/[（(][^）)]{0,40}[）)]/g, ' ').replace(/\*[^*]{0,80}\*/g, ' ').replace(/\s+/g, ' ').trim();
  }
  /** 還不知道實際長度時的估計：中日韓字一秒約 4.5 個、拼音文字一秒約 14 個字母 */
  function guessSecs(t) {
    var s = String(t || ''), cjk = (s.match(/[぀-ヿ㐀-鿿가-힯]/g) || []).length, other = s.replace(/[぀-ヿ㐀-鿿가-힯\s]/g, '').length;
    return Math.max(1, Math.round(cjk / 4.5 + other / 14));
  }

  // ---------- IndexedDB：做好的語音 ----------
  var dbP = null;
  function db() {
    if (dbP) return dbP;
    dbP = new Promise(function (res) {
      try {
        if (!window.indexedDB) { res(null); return; }
        var rq = indexedDB.open(DB_NAME, 1);
        rq.onupgradeneeded = function () { var d = rq.result; if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: 'k' }).createIndex('at', 'at'); };
        rq.onsuccess = function () { res(rq.result); };
        rq.onerror = rq.onblocked = function () { res(null); };
      } catch (e) { res(null); }
    });
    return dbP;
  }
  function cacheScope() {
    try {
      var session = JSON.parse(localStorage.getItem('yowen_session') || 'null');
      var auth = JSON.parse(localStorage.getItem('yowen_supabase_auth_v1') || 'null');
      var account = auth?.user?.id || session?.id;
      if (!account) return '';
      return JSON.stringify([account, session?.id, window.YWIdn?.scope || session?.identity || '']);
    } catch { return ''; }
  }
  async function clipKey(scope, id, voice, text) {
    if (!scope || !id) return '';
    try {
      var bytes = new TextEncoder().encode(JSON.stringify([scope,id,voice,text]));
      var digest = await crypto.subtle.digest('SHA-256', bytes);
      return 'v2:' + Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('');
    } catch { return ''; } // 無法區隔身分時仍可朗讀，但不重用音檔
  }
  function cacheGet(k) {
    if (!k) return Promise.resolve(null);
    return db().then(function (d) {
      if (!d) return null;
      return new Promise(function (res) {
        try {
          var tx = d.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE), rq = st.get(k);
          rq.onsuccess = function () { var v = rq.result || null; if (v && Date.now() - v.at >= 300000) { v.at = Date.now(); try { st.put(v); } catch (e) { /* 略過 */ } } res(v); };
          rq.onerror = function () { res(null); };
        } catch (e) { res(null); }
      });
    });
  }
  function cachePut(rec) {
    return db().then(function (d) {
      if (!d) return;
      try {
        var tx = d.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
        st.put(rec);
        var cnt = st.count();
        cnt.onsuccess = function () {
          var extra = cnt.result - MAX_CLIPS; if (extra <= 0) return;
          var cur = st.index('at').openCursor();
          cur.onsuccess = function () { var c = cur.result; if (!c || extra-- <= 0) return; c.delete(); c.continue(); };
        };
      } catch (e) { /* 存不了就下次再做 */ }
    });
  }
  /** 長度也記一份在 localStorage（畫面上顯示秒數用，不用每次開資料庫） */
  var DUR_KEY = 'warmth.voice.dur';
  var durs = (function () { try { return JSON.parse(localStorage.getItem(DUR_KEY) || '{}') || {}; } catch (e) { return {}; } })();
  function saveDur(k, s) {
    durs[k] = s;
    var ks = Object.keys(durs); if (ks.length > 600) ks.slice(0, ks.length - 600).forEach(function (x) { delete durs[x]; });
    try { localStorage.setItem(DUR_KEY, JSON.stringify(durs)); } catch (e) { /* 略過 */ }
  }

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__ywcv) return;
    var root = W.root();
    if (!root) return;
    inst.__ywcv = true;
    var host = W.host;
    (function () {   // 樣式
      if (document.getElementById('ywcv-css')) return;
      var l = document.createElement('link'); l.id = 'ywcv-css'; l.rel = 'stylesheet';
      l.href = CSS_URL;
      document.head.appendChild(l);
    })();

    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function thread(who) { return (inst.state.threads && inst.state.threads[who]) || []; }
    function chOf(who) { var L = inst.__live; return L && L.charOf ? L.charOf[who] || null : null; }
    function plain(m) { return !!m && m.from === 'npc' && !m.type && !m.card && !m.pic && !m.voice && !!String(m.text || '').trim(); }
    function voiceCfg(ch) { return (ch && ch.data && ch.data.voice) || { provider: 'browser' }; }
    function keyOf(ch, text) { return String(ch && ch.id) + '|' + hash(JSON.stringify(voiceCfg(ch))) + '|' + hash(text); }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }

    // ---------- 播放狀態：同一時間只有一則 ----------
    var cur = null;            // { id, st: 'load'|'play', tok, auto }
    var aud = null, url = '';
    var queue = [];            // 自動播放排隊的訊息 id
    function release() {
      var old = cur;
      cur = null; inst.__readingText = false;
      if (old && old.ctl) old.ctl.abort();
      if (aud) {
        aud.onloadedmetadata = aud.onended = aud.onerror = aud.onplaying = null;
        aud.pause(); aud = null;
      }
      if (url) { URL.revokeObjectURL(url); url = ''; }
    }
    function stopAll(keepQueue, rendering) {
      if (!keepQueue) {
        queue = [];
        Object.keys(pend).forEach(function (id) { clearTimeout(pend[id].timer); seen[id] = 1; });
        pend = {};
      }
      if (!cur) return;
      release();
      try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* 略過 */ }
      if (!rendering) refresh();
    }
    inst.__stopReadAloud = function () { stopAll(); };
    function done(tok) { if (!cur || cur.tok !== tok) return; release(); refresh(); setTimeout(next, 250); }

    function findMsg(id) {
      var who = inst.state.who, list = thread(who);
      for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return { m: list[i], who: who };
      return null;
    }
    function browserSay(ch, text, lang, tok) {
      var S = window.speechSynthesis;
      if (!S || !window.SpeechSynthesisUtterance) { flash(T('cv.nobrowser', '這個瀏覽器不能朗讀，先看文字吧')); done(tok); return; }
      var vo = voiceCfg(ch), u = new SpeechSynthesisUtterance(text), pre = lang.slice(0, 2).toLowerCase();
      u.lang = lang; u.rate = Math.max(0.5, Math.min(2, +vo.rate || 1)); u.pitch = Math.max(0, Math.min(2, +vo.pitch || 1));
      var vs = []; try { vs = S.getVoices() || []; } catch (e) { vs = []; }
      var pick = vs.filter(function (v) { return vo.browserVoice && v.name === vo.browserVoice && String(v.lang).toLowerCase().indexOf(pre) === 0; })[0], N = null;
      try { N = window.top.YWSay || null; } catch (e) { N = null; }
      if (pick) u.voice = pick;
      // 沒選裝置聲音（或選的不是這個語言的）：挑最自然、同一種語言、同性別的聲音；拿不到外殼的 YWSay 就照舊挑第一個
      if (N && N.fit) N.fit(u, { who: ch, voices: vs }); else if (!pick) { pick = vs.filter(function (v) { return String(v.lang).toLowerCase().indexOf(pre) === 0; })[0]; if (pick) u.voice = pick; }
      u.onstart = function () { if (cur && cur.tok === tok) { cur.st = 'play'; refresh(); } };
      u.onend = u.onerror = function () { done(tok); };
      try { S.cancel(); S.speak(u); } catch (e) { done(tok); }
    }
    function playBlob(blob, k, tok) {
      if (!cur || cur.tok !== tok) return;
      url = URL.createObjectURL(blob);
      aud = new Audio(url);
      aud.onplaying = function () { if (cur && cur.tok === tok) { cur.st = 'play'; refresh(); } };
      aud.onloadedmetadata = function () { var d = aud && aud.duration; if (d && isFinite(d)) { var s = Math.max(1, Math.round(d)); if (durs[k] !== s) { saveDur(k, s); refresh(); } } };
      aud.onended = function () { done(tok); };
      aud.onerror = function () { done(tok); };
      var p = aud.play();
      if (p && p.catch) p.catch(function (e) {
        // 還沒在畫面上點過（自動播放被擋）：照實停下來，不改用別的聲音硬播
        if (cur && cur.tok === tok && cur.auto) { queue = []; flash(T('cv.tapfirst', '先點一下畫面，之後才能自動播放語音')); }
        done(tok);
      });
    }
    function play(id, auto) {
      var hit = findMsg(id); if (!hit || !plain(hit.m)) return;
      var ch = chOf(hit.who), text = speakText(hit.m.text);
      if (!text) return;
      stopAll(!!auto);
      if (inst.__stopChatAudio) inst.__stopChatAudio();
      inst.__readingText = true;
      var tok = {}, n = nlOf(ch), vo = voiceCfg(ch), k = keyOf(ch, text);
      cur = { id: String(id), st: 'load', tok: tok, auto: !!auto };
      refresh();
      var lang = stillZh(n, hit.m, text) ? (vo.language && /^zh/i.test(vo.language) ? vo.language : 'zh-TW') : ((n && n.bcp) || vo.language || 'zh-TW');
      if (!ch || vo.provider === 'browser' || !host || !host.fetch) { browserSay(ch, text, lang, tok); return; }
      var scope = cacheScope(), clip = '', voice = JSON.stringify(vo), characterId = ch.id;
      function active() {
        if (!cur || cur.tok !== tok) return false;
        var current = chOf(hit.who);
        if (scope === cacheScope() && inst.state.who === hit.who && current?.id === characterId &&
            JSON.stringify(voiceCfg(current)) === voice) return true;
        done(tok);
        return false;
      }
      clipKey(scope, characterId, voice, text).then(function (key) {
        clip = key;
        return active() ? cacheGet(key) : null;
      }).then(function (rec) {
        if (!active()) return;
        if (rec && rec.blob) { playBlob(rec.blob, k, tok); return; }
        var ctl = cur.ctl = window.AbortController ? new AbortController() : null;
        var stream = !!(ctl && window.YWVoiceStream && window.YWVoiceStream.supported());
        var cached = false;
        function cache(b) {
          if (cached || !clip || !active() || !b?.size || b.size > 4 * 1024 * 1024) return;
          cached = true;
          cachePut({ k: clip, blob: b, at: Date.now(), ch: String(ch.id) });
        }
        function fallback(b) {
          if (!active()) return;
          if (!b || !b.size) { flash(T('cv.cloudfail', '雲端語音沒有成功，這一則先用瀏覽器朗讀')); browserSay(ch, text, lang, tok); return; }
          cache(b); playBlob(b, k, tok);
        }
        return host.fetch('/api/tts', { method: 'POST', signal: ctl ? ctl.signal : undefined, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text, characterId: ch.id, stream: stream }) })
          .then(function (r) {
            if (!active()) return;
            if (!r || r.status !== 200) return fallback(null);
            if (/\bno-store\b/i.test(r.headers.get('cache-control') || '')) clip = '';
            if (!stream || !window.YWVoiceStream.streamed(r)) return r.blob().then(fallback);
            aud = new Audio();
            window.YWVoiceStream.play(aud, r, {
              signal: ctl.signal, rate: 1, complete: cache, fallback: fallback,
              started: function () { if (cur && cur.tok === tok && cur.st !== 'play') { cur.st = 'play'; refresh(); } },
              ended: function (duration) {
                if (duration && isFinite(duration)) saveDur(k, Math.max(1, Math.round(duration)));
                done(tok);
              },
              failed: function (heardSome) {
                if (!heardSome) return fallback(null);
                flash('語音中斷了，點一下可以重新播放');
                done(tok);
              }
            });
          });
      }).catch(function () { if (active()) browserSay(ch, text, lang, tok); });
    }
    function next() {
      if (cur || !queue.length) return;
      if (!autoOn() || document.hidden || inst.state.view !== 'chat' || (inst.__chatAudioBusy && inst.__chatAudioBusy())) { queue = []; return; }
      var id = queue.shift(), hit = findMsg(id);
      if (!hit || !plain(hit.m)) { next(); return; }
      play(id, true);
    }

    // ---------- 自動播放：記下打開聊天室時已經有的訊息，之後新來的才排隊 ----------
    // 同一句話存檔後換了 id（暫時的 id → 伺服器的 id）也不會唸兩次：另外用文字記一份
    var seen = {}, seenTxt = {}, seenWho = null, pend = {};   // pend：等文字停止變動（串流中）再排隊
    function mark(m) { seen[m.id] = 1; seenTxt[hash(m.text)] = 1; }
    function watchNew(who, list) {
      if (who !== seenWho) { stopAll(false, true); seenWho = who; seen = {}; seenTxt = {}; pend = {}; queue = []; list.forEach(mark); return; }
      if (!autoOn() || document.hidden) {
        if (cur && cur.auto) stopAll(false, true);
        list.forEach(function (m) { if (!seen[m.id]) mark(m); });
        return;
      }
      list.forEach(function (m) {
        if (seen[m.id]) return;
        if (!plain(m) || seenTxt[hash(m.text)]) { seen[m.id] = 1; return; }
        var p = pend[m.id], t = String(m.text);
        if (!p || p.t !== t) {
          if (p) clearTimeout(p.timer);
          // 已入庫的氣泡可先唸，下一個氣泡仍能繼續生成；暫存文字等它穩定。
          pend[m.id] = { t: t, timer: setTimeout(function () {
            delete pend[m.id];
            if (seen[m.id] || seenWho !== who || seenTxt[hash(t)]) return;
            var hit = findMsg(m.id);
            if (!hit || !plain(hit.m) || String(hit.m.text) !== t) return;
            mark(hit.m); queue.push(m.id); next();
          }, m.srv ? 180 : 1200) };
        }
      });
    }

    // ---------- 畫面資料 ----------
    var prevVals = inst.renderVals;
    inst.renderVals = function () {
      var v = prevVals.apply(this, arguments);
      try {
        var who = inst.state.who, list = thread(who), ch = chOf(who), n = nlOf(ch);
        if (who && inst.state.view === 'chat') watchNew(who, list); else if (seenWho) watchNew(null, []);
        if (v && Array.isArray(v.msgs)) v.msgs.forEach(function (vm, i) {
          var m = list[i];
          if (!vm) return;
          vm.yvOn = false;
          if (!m || !plain(m) || !ch) return;
          var text = speakText(m.text); if (!text) return;
          var k = keyOf(ch, text), on = cur && cur.id === String(m.id), cn = stillZh(n, m, text);
          var secs = durs[k] || guessSecs(text);
          vm.yvOn = true;
          vm.yvDur = (durs[k] ? '' : '≈') + secs + '″';
          vm.yvCls = (on ? (cur.st === 'load' ? 'yvp-load' : 'yvp-on') : '') + (cn ? ' yvp-cn' : '');
          vm.yvCn = cn ? T('cv.cn', '中') : '';
          vm.yvAria = on ? T('cv.stop', '停止播放這則語音') : (cn ? T('cv.playcn', '播放這則語音（還是中文，照中文唸）') : T('cv.play', '播放這則語音'));
        });
      } catch (e) { console.warn('[chat-voice]', e); }
      return v;
    };

    // ---------- 點播放鍵 ----------
    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-yvp]');
      if (!b || !root.contains(b)) return;
      e.preventDefault(); e.stopPropagation();
      try { var U = top().YWAudioUnlock; if (U) U(); } catch (er) { /* 略過 */ }
      var id = b.getAttribute('data-yvp');
      if (cur && cur.id === id) { stopAll(); return; }
      queue = [];
      play(id, false);
    }, true);

    // 開始打字、按住說話：停下自動播放（自己點的那一則不打斷）
    function userBusy(e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('textarea,input[type="text"],[contenteditable="true"],.xp-mic,[data-mic]')) {
        if (!cur || cur.auto) stopAll();
      }
    }
    root.addEventListener('input', userBusy, true);
    root.addEventListener('pointerdown', userBusy, true);
    // 換角色、離開聊天室：停
    document.addEventListener('wos:hidden', function () { stopAll(); });
    window.addEventListener('pagehide', function () { stopAll(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden && (!cur || cur.auto)) stopAll(); });
  });
})();
