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
  var DB_NAME = 'warmth-voice-cache', STORE = 'clips', MAX_CLIPS = 300, MAX_BYTES = 4 * 1024 * 1024;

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
        var blocked = false;
        rq.onsuccess = function () {
          var handle = rq.result;
          if (blocked) { handle.close(); dbP = null; return; }
          handle.onversionchange = handle.onclose = function () {
            handle.onversionchange = handle.onclose = null;
            handle.close();
            dbP = null;
          };
          res(handle);
        };
        rq.onerror = function () { dbP = null; res(null); };
        rq.onblocked = function () { blocked = true; res(null); };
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
  // Some WebKit stores accept put(Blob), then abort on commit. Persist
  // bounded audio as bytes and keep older Blob entries readable.
  var writing = new Map();
  function cacheGet(k) {
    if (!k) return Promise.resolve(null);
    if (writing.has(k)) return Promise.resolve(writing.get(k));
    return db().then(function (d) {
      if (!d) return null;
      return new Promise(function (res) {
        try {
          var tx = d.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE), rq = st.get(k);
          rq.onsuccess = function () {
            var v = rq.result;
            if (!v) return res(null);
            try {
              var blob = v.blob || (v.bytes instanceof ArrayBuffer && new Blob([v.bytes], {type: v.mime || ''}));
              if (!blob || !blob.size) return res(null);
              if (Date.now() - v.at >= 300000) {
                v.at = Date.now();
                try { st.put(v); } catch (_) {}
              }
              res({ k: k, at: v.at, rev: v.rev, blob: blob });
            } catch (_) { res(null); }
          };
          rq.onerror = function () { res(null); };
        } catch (e) { res(null); }
      });
    });
  }
  async function cachePut(rec) {
    writing.set(rec.k, rec);
    try {
      var d = await db();
      if (!d) return;
      var bytes = await rec.blob.arrayBuffer();
      if (writing.get(rec.k) !== rec) return;
      var tx = d.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
      st.put({ k: rec.k, at: rec.at, rev: rec.rev, ch: rec.ch, bytes: bytes, mime: rec.blob.type });
      var cnt = st.count();
      cnt.onsuccess = function () {
        var extra = cnt.result - MAX_CLIPS; if (extra <= 0) return;
        // A value cursor would transfer up to 4 MiB per clip just to
        // discard it. Stay in this transaction and read only the keys.
        var cur = st.index('at').openKeyCursor();
        cur.onsuccess = function () {
          var c = cur.result;
          if (!c) return;
          st.delete(c.primaryKey);
          if (--extra > 0) c.continue();
        };
      };
    } catch (_) { /* 儲存失敗不會中斷播放 */ }
    finally { if (writing.get(rec.k) === rec) writing.delete(rec.k); }
  }
  // Only evict the unreadable copy. A second tab may already have repaired it.
  function discardClip(rec) {
    if (!rec) return;
    var pending = writing.get(rec.k);
    if (pending && (rec.rev ? pending.rev === rec.rev : pending.at === rec.at)) writing.delete(rec.k);
    db().then(function (d) {
      if (!d) return;
      try {
        var st = d.transaction(STORE, 'readwrite').objectStore(STORE), rq = st.get(rec.k);
        rq.onsuccess = function () {
          var item = rq.result;
          if (item && (rec.rev ? item.rev === rec.rev : !item.rev && item.at === rec.at)) st.delete(rec.k);
        };
      } catch (e) { /* cache is optional */ }
    });
  }
  /** 長度也記一份在 localStorage（畫面上顯示秒數用，不用每次開資料庫） */
  var DUR_KEY = 'warmth.voice.dur';
  var durs = (function () {
    try {
      const saved = JSON.parse(localStorage.getItem(DUR_KEY) || '{}');
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
        for (const key of Object.keys(saved))
          if (!Number.isSafeInteger(saved[key]) || saved[key] < 1) delete saved[key];
        return saved;
      }
    } catch (_) { /* Durations can be measured again. */ }
    return {};
  })();
  function saveDur(k, s) {
    if (durs[k] === s) return;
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
    function inProgress(m) {
      // A local typewriter reveal already has the full message. A model
      // stream only has an initial checkpoint and a changing preview.
      var live = m?.sid && inst.__textStreams?.get(m.sid);
      return !!live && !live.reveal;
    }
    function plain(m) {
      // mapMsg marks hidden, rejected, error and visit records. Recheck
      // on every playback boundary, including an in-place moderation update.
      return !!m && m.from === 'npc' && !m.branchBlocked && !m.rejected && !m.streamSpeech?.blocked &&
        !m.hidden && !m.error && !m.recalled && !m.type && !m.card &&
        !m.pic && !m.voice && !inProgress(m) && !!String(m.text || '').trim();
    }
    function voiceCfg(ch) { return (ch && ch.data && ch.data.voice) || { provider: 'browser' }; }
    function voiceKey(ch, config) { return String(ch && ch.id) + '|' + hash(config) + '|'; }
    // Never pin history or put speech text in storage. Invalidate if the app
    // loaded its cleaner late, or an existing message was edited in place.
    var marks = new WeakMap(), retired = false;
    function speechMark(m, cleaner) {
      var raw = String(m.text), mark = marks.get(m);
      if (mark && mark.raw === raw && mark.cleaner === cleaner) return mark;
      var text = speakText(raw);
      mark = { raw: raw, cleaner: cleaner, text: text, hash: hash(text), secs: guessSecs(text) };
      if (raw.length <= 8192) marks.set(m, mark);
      else marks.delete(m);
      return mark;
    }
    function currentOwner() {
      return !retired && W.isCurrentProfile?.() !== false && window.YWIdn?.isCurrent?.() !== false;
    }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }

    // ---------- 播放狀態：同一時間只有一則 ----------
    var cur = null;            // { id, st: 'load'|'play', tok, auto }
    var aud = null, url = '';
    var queue = [], pend = new Map();
    function release() {
      var old = cur;
      cur = null; inst.__readingText = false;
      if (old && old.ctl) old.ctl.abort();
      if (aud) {
        aud.onloadedmetadata = aud.onended = aud.onerror = aud.onplaying = null;
        try {
          if (url && aud.hasAttribute && window.YWVoiceStream?.release) window.YWVoiceStream.release(aud);
          else aud.pause();
        } catch (_) { /* An already detached decoder has no source. */ }
        aud = null;
      }
      if (url) { URL.revokeObjectURL(url); url = ''; }
    }
    function clearQueue() {
      queue = [];
      pend.forEach(function (p) { clearTimeout(p.timer); });
      pend.clear();
    }
    function stopAll(keepQueue, rendering) {
      if (!keepQueue) clearQueue();
      if (!cur) return;
      release();
      try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* 略過 */ }
      if (!rendering) refresh();
    }
    inst.__stopReadAloud = function () { stopAll(); };
    inst.__readChange = function (who,sid,row) {
      if (cur?.who===who && cur.sid===sid && (!plain(row) || String(row.text)!==cur.raw)) {
        stopAll();
        return;
      }
      if (who!==seenWho || (!pend.size && !queue.length)) return;
      // Prose may not be committed yet. Keep waiting markers for the
      // normal finalization path, but drop revoked or removed utterances.
      for (const [id,p] of pend) {
        if (p.sid!==sid) continue;
        if (p.waiting && row && !row.branchBlocked && !row.recalled && !row.error && !row.hidden) continue;
        if (plain(row) && String(row.text)===p.text) continue;
        clearTimeout(p.timer);
        pend.delete(id);
      }
      if (queue.length) queue=queue.filter(p=>p.sid!==sid || (plain(row) && String(row.text)===p.text));
    };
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
    function playBlob(blob, k, tok, active, saved, playable) {
      if (!active()) return;
      // Decoder errors are recoverable on the next explicit tap. A blocked
      // autoplay or an interruption says nothing about the stored bytes.
      function failed(err) {
        if (!active()) return;
        var code = aud?.error?.code;
        if (code === 3 || code === 4 || err?.name === 'NotSupportedError') {
          discardClip(saved || cur.clip);
          flash(T('cv.badclip', '語音無法解碼，點一下可重新合成'));
        } else if (err?.name === 'NotAllowedError' && cur.auto) {
          queue = [];
          flash(T('cv.tapfirst', '先點一下畫面，之後才能自動播放語音'));
        } else flash(T('cv.interrupted', '語音中斷了，點一下可以重新播放'));
        done(tok);
      }
      try {
        url = URL.createObjectURL(blob);
        aud = new Audio(url);
        aud.onplaying = function () {
          if (!active() || cur.st === 'play') return;
          cur.st = 'play';
          playable?.(blob);
          refresh();
        };
        aud.onloadedmetadata = function () {
          if (!active()) return;
          var d = aud.duration;
          if (d && isFinite(d)) {
            var s = Math.max(1, Math.round(d));
            if (durs[k] !== s) { saveDur(k, s); refresh(); }
          }
        };
        aud.onended = function () {
          if (!active()) return;
          playable?.(blob);
          done(tok);
        };
        aud.onerror = failed;
        var p = aud.play();
        if (p && p.catch) p.catch(failed);
      } catch (e) { failed(e); }
    }
    function play(id, auto) {
      if (inst.state.view !== 'chat' || !currentOwner()) return;
      var hit = findMsg(id); if (!hit || !plain(hit.m)) return;
      var ch = chOf(hit.who), text = speakText(hit.m.text);
      if (!text) return;
      stopAll(!!auto);
      if (inst.__stopChatAudio) inst.__stopChatAudio();
      inst.__readingText = true;
      var tok = {}, n = nlOf(ch), vo = voiceCfg(ch), voice = JSON.stringify(vo), k = voiceKey(ch, voice) + hash(text);
      var scope = cacheScope(), clip = '', characterId = ch?.id, who = hit.who, raw = String(hit.m.text);
      function valid(checkScope) {
        if (inst.state.view !== 'chat' || inst.state.who !== who || (auto && !mayRead()) || !currentOwner()) return false;
        var current = chOf(who), m = findMsg(id)?.m;
        return plain(m) && String(m.text) === raw && current?.id === characterId &&
          JSON.stringify(voiceCfg(current)) === voice && (!checkScope || scope === cacheScope());
      }
      function active() {
        if (!cur || cur.tok !== tok) return false;
        if (valid(true)) return true;
        stopAll();
        return false;
      }
      cur = { id: String(id), sid:hit.m.sid, who, raw, st: 'load', tok: tok, auto: !!auto, valid: valid };
      refresh();
      if (!active()) return;
      var lang = stillZh(n, hit.m, text) ? (vo.language && /^zh/i.test(vo.language) ? vo.language : 'zh-TW') : ((n && n.bcp) || vo.language || 'zh-TW');
      if (!ch || vo.provider === 'browser' || !host || !host.fetch) { browserSay(ch, text, lang, tok); return; }
      function cancelBody(response) {
        try { response?.body?.cancel().catch(function () {}); } catch (_) {}
      }
      clipKey(scope, characterId, voice, text).then(function (key) {
        clip = key;
        return active() ? cacheGet(key) : null;
      }).then(function (rec) {
        if (!active()) return;
        if (rec && rec.blob) { playBlob(rec.blob, k, tok, active, rec); return; }
        var ctl = cur.ctl = window.AbortController ? new AbortController() : null;
        var stream = !!(ctl && window.YWVoiceStream && window.YWVoiceStream.supported());
        function cache(b) {
          if (!clip || !b?.size || b.size > MAX_BYTES || !active() || cur.clip) return;
          cur.clip = { k: clip, at: Date.now(), rev: window.crypto?.randomUUID?.(), ch: String(characterId) };
          cachePut(Object.assign({ blob: b }, cur.clip));
        }
        function fallback(b) {
          if (!active()) return;
          if (!b || !b.size) { flash(T('cv.cloudfail', '雲端語音沒有成功，這一則先用瀏覽器朗讀')); browserSay(ch, text, lang, tok); return; }
          playBlob(b, k, tok, active, null, cache);
        }
        return host.fetch('/api/tts', { method: 'POST', signal: ctl ? ctl.signal : undefined, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text, characterId: ch.id, stream: stream }) })
          .then(function (r) {
            if (!active()) { cancelBody(r); return; }
            if (!r || r.status !== 200) { cancelBody(r); return fallback(null); }
            if (/\bno-store\b/i.test(r.headers.get('cache-control') || '')) clip = '';
            if (!stream || !window.YWVoiceStream.streamed(r)) {
              const api = window.YWVoiceStream;
              return (api?.readClip ? api.readClip(r,ctl?.signal) : r.blob()).then(fallback);
            }
            var complete;
            aud = new Audio();
            window.YWVoiceStream.play(aud, r, {
              signal: ctl.signal, rate: 1, fallback: fallback, maxCompleteBytes: MAX_BYTES,
              complete: !clip ? undefined : function (b) {
                if (!active()) return;
                if (cur.st === 'play') cache(b);
                else complete = b;
              },
              started: function () {
                if (!active() || cur.st === 'play') return;
                cur.st = 'play';
                cache(complete);
                complete = null;
                refresh();
              },
              ended: function (duration) {
                if (!active()) return;
                cache(complete);
                if (duration && isFinite(duration)) saveDur(k, Math.max(1, Math.round(duration)));
                done(tok);
              },
              failed: function (heardSome) {
                if (!active()) return;
                if (!heardSome) return fallback(null);
                discardClip(cur.clip);
                flash(T('cv.interrupted', '語音中斷了，點一下可以重新播放'));
                done(tok);
              }
            });
          });
      }).catch(function () { if (active()) browserSay(ch, text, lang, tok); });
    }
    function next() {
      if (cur || !queue.length) return;
      if (!mayRead() || inst.state.view !== 'chat' || inst.__chatAudioBusy?.()) { clearQueue(); return; }
      while (queue.length) {
        var item = queue.shift(), hit = findMsg(item.id);
        if (hit && plain(hit.m) && String(hit.m.text) === item.text && speakText(item.text)) {
          play(item.id, true);
          return;
        }
      }
    }

    // Only an append after a known live edge can start autoplay. History
    // prepends, a restored page, room changes and jumps consume no synthesis.
    var visible = !document.hidden, seenWho = null, seenRoom, edge, ready = false, recent = new Set();
    function mayRead() { return visible && !retired && !document.hidden && autoOn(); }
    function pauseQueue(rendering) {
      ready = false;
      if (cur && cur.auto) stopAll(false, rendering);
      else if (queue.length || pend.size) clearQueue();
    }
    function schedule(m) {
      var id = String(m.id), p = pend.get(id), text = String(m.text || '');
      if (inProgress(m)) {
        if (p && !p.waiting) clearTimeout(p.timer);
        // Keep just a marker for a *new* live bubble. It is reconsidered
        // on commit, or removed along with the queue on input / navigation.
        if (!p?.waiting) pend.set(id,{sid:m.sid,waiting:inst.__textStreams.get(m.sid).speech || {}});
        return;
      }
      if (p && !p.waiting && p.text === text && p.stored === m.srv) return;
      if (p) clearTimeout(p.timer);
      var speech = p?.waiting || m.streamSpeech;
      if ((speech && !speech.confirmed) || !plain(m) || recent.has(hash(text))) { pend.delete(id); return; }
      p = { sid:m.sid, text: text, stored: m.srv };
      pend.set(id, p);
      p.timer = setTimeout(function () {
        if (pend.get(id) !== p) return;
        pend.delete(id);
        if (!mayRead() || !currentOwner() || seenWho !== inst.state.who || inst.state.view !== 'chat') return;
        var hit = findMsg(id), tag = hash(text);
        if (!hit || !plain(hit.m) || String(hit.m.text) !== text || recent.has(tag)) return;
        // Temporary and stored IDs may refer to one utterance. Bound the
        // duplicate guard to this room's most recent arrivals.
        recent.add(tag);
        if (recent.size > 64) recent.delete(recent.values().next().value);
        queue.push({ id: id, sid:p.sid, text: text });
        next();
      }, m.srv ? 180 : 1200);
    }
    function watchNew(who, list) {
      var room = inst.__live?.convOf?.[who]?.id || who;
      if (who !== seenWho || room !== seenRoom) {
        stopAll(false, true);
        seenWho = who;
        seenRoom = room;
        recent.clear();
        ready = false;
      }
      var last = list[list.length - 1], previous = edge;
      edge = last ? { id: last.id, sid: last.sid } : null;
      if (!who || !visible || document.hidden || retired) { pauseQueue(true); return; }
      var loaded = inst.__threadLoaded?.(who);
      if (loaded === false) { pauseQueue(true); return; }
      var append = ready;
      if (!autoOn()) {
        pauseQueue(true);
        append = false;
      }
      ready = !!last || loaded === true;
      if (!append) return;
      var i = list.length - 1;
      if (previous) {
        while (i >= 0 && list[i].id !== previous.id && !(previous.sid && previous.sid === list[i].sid)) i--;
        if (i < 0) { clearQueue(); return; }
      } else i = -1;
      // A streaming message can be edited in place before it is read.
      for (var id of pend.keys()) {
        var hit = findMsg(id);
        if (hit) schedule(hit.m);
        else { clearTimeout(pend.get(id).timer); pend.delete(id); }
      }
      for (i++; i < list.length; i++) {
        var m = list[i];
        if (m && m.id != null && m.from === 'npc') schedule(m);
      }
    }

    // ---------- 畫面資料 ----------
    var prevVals = inst.renderVals;
    inst.renderVals = function () {
      var v = prevVals.apply(this, arguments);
      try {
        var who = inst.state.who, list = thread(who), ch = chOf(who), n = nlOf(ch);
        if (cur && !cur.valid(false)) stopAll(false, true);
        if (who && !retired && inst.state.view === 'chat') watchNew(who, list); else if (seenWho) watchNew(null, []);
        var prefix, cleaner;
        try { cleaner = top().YWVoiceOut?.clean; } catch (_) {}
        if (v && Array.isArray(v.msgs)) v.msgs.forEach(function (vm, i) {
          var m = list[i];
          if (!vm) return;
          vm.yvOn = false;
          if (!m || !plain(m) || !ch || retired) return;
          var mark = speechMark(m, cleaner); if (!mark.text) return;
          if (!prefix) prefix = voiceKey(ch, JSON.stringify(voiceCfg(ch)));
          var k = prefix + mark.hash, on = cur && cur.id === String(m.id), cn = stillZh(n, m, mark.text);
          var secs = durs[k] || mark.secs;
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
        if (cur && !cur.auto) clearQueue();
        else stopAll();
      }
    }
    root.addEventListener('input', userBusy, true);
    root.addEventListener('pointerdown', userBusy, true);
    // 換角色、離開聊天室：停
    // The settings pane may be another document. Do not wait for a chat
    // render to cancel playback. A newly enabled preference starts at the
    // current edge, never by speaking messages received while it was off.
    function onPreference(e) {
      if (retired || (e.key !== null && e.key !== AUTO_KEY)) return;
      if (!autoOn()) { pauseQueue(false); return; }
      if (e.key === AUTO_KEY && visible && inst.state.view === 'chat') {
        ready = false;
        watchNew(inst.state.who, thread(inst.state.who));
      }
    }
    window.addEventListener('storage', onPreference);
    W.onOwnerChange?.(function () {
      retired = true;
      window.removeEventListener('storage', onPreference);
      writing.clear();
      recent.clear();
      marks = new WeakMap();
      stopAll(false, true);
    });
    W.onVisibility?.(function (active) {
      visible = active;
      if (!active) pauseQueue(false);
      else if (inst.state.view === 'chat') watchNew(inst.state.who, thread(inst.state.who));
    });
    document.addEventListener('wos:hidden', function () { stopAll(); });
    window.addEventListener('pagehide', function () { stopAll(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden && (!cur || cur.auto)) stopAll(); });
  });
})();
