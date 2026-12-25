/* 聊天室：語音訊息的聲音效果與唱的段落（WARMTH OS · 聊天，os/chat-vfx.js；由 chat-plus.js 載入，window.__xpVfx）
   - 語音條上方的小標籤：TA 在這則語音裡笑、嘆氣、哼……的位置（標記與詞彙在外殼的 yw-vfx.js）
   - TA 這一句的情緒（〔撒嬌〕〔委屈〕……18 種）：同一排的第一個小標籤；裝置朗讀沒有情緒標籤，用語速與音高帶（moodCh）
   - 唱的段落〔唱〕…〔/唱〕：語音條下方寫「這段是唱的」，有「重唱」。唱的那段用 TA 自己的 ElevenLabs 聲音清唱
     （外殼後端 /api/sing/voice：eleven_v3＋[sings]，實驗功能、沒有伴奏，所以也沒有「彈唱」）；念的那段照常走 /api/tts。
     唱成的音檔存在這台裝置（IndexedDB warmth-sing-cache，最多 60 段），重播不會再花額度；按「重唱」才換一個版本重做。
   - 唱不出來就照實說：TA 的聲音不是 ElevenLabs 的、還沒有 ElevenLabs 金鑰、帳號不能用 v3、額度不夠……這時整則用念的。 */
(function () {
  'use strict';
  if (window.__xpVfx) return;
  function F() { try { return window.top.YWVfx || null; } catch (e) { return null; } }
  var LS = null;
  try { LS = window.localStorage; } catch (e) { LS = null; }
  var SEED_KEY = 'warmth.vfx.seed';
  function seeds() { try { var o = JSON.parse((LS && LS.getItem(SEED_KEY)) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function keyOf(m) { return String(m.sid || m.id); }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function seedOf(m) { var o = seeds(), k = keyOf(m); return Number.isInteger(o[k]) ? o[k] : hash(k) % 1000000; }
  function newSeed(m) {
    var o = seeds(), k = keyOf(m), ks = Object.keys(o);
    o[k] = Math.floor(Math.random() * 4294967295) >>> 0;
    if (ks.length > 200) ks.slice(0, ks.length - 200).forEach(function (x) { delete o[x]; });
    try { if (LS) LS.setItem(SEED_KEY, JSON.stringify(o)); } catch (e) { /* 存不了就只在這次有效 */ }
  }

  // ---------- 樣式 ----------
  (function css() {
    if (document.getElementById('xp-vfx-css')) return;
    var st = document.createElement('style'); st.id = 'xp-vfx-css';
    st.textContent =
      '.xp-voice.xp-hasfx{margin-top:21px;min-width:164px}' +
      '.xp-vfx{position:absolute;left:16px;right:16px;bottom:100%;height:17px;margin-bottom:4px;pointer-events:none}' +
      '.xp-vfx i{position:absolute;bottom:0;transform:translateX(-50%);padding:0 7px;border-radius:9px;font-style:normal;font-size:10.5px;font-weight:650;line-height:17px;letter-spacing:.04em;white-space:nowrap;' +
        'color:inherit;background:color-mix(in srgb,currentColor 13%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 16%,transparent)}' +
      '.xp-vfx i::after{content:"";position:absolute;left:50%;top:100%;width:1px;height:4px;background:currentColor;opacity:.35}' +
      '.xp-vsing{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;max-width:260px;margin:6px 2px 0;font-size:11.5px;line-height:16px}' +
      '.xp-vsing .xp-vsn{flex:1 1 150px;min-width:0}' +
      '.xp-vsing.xp-vs-off .xp-vsn{opacity:.9}' +
      '.xp-vredo{flex:none;min-height:30px;padding:0 12px;border:0;border-radius:15px;font:inherit;font-weight:700;color:inherit;cursor:pointer;background:color-mix(in srgb,currentColor 12%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 20%,transparent)}' +
      '.xp-vredo:active{transform:scale(.96)}';
    (document.head || document.documentElement).appendChild(st);
  })();

  // ---------- 唱得出來嗎 ----------
  var keyState = null, keyAt = 0;   // 這台裝置有沒有 ElevenLabs 金鑰（/api/sing/status 只回有沒有，不回金鑰）
  // 平常一分鐘內只問一次；按播放時一定重問（剛在設定裡接上或拿掉金鑰，馬上對得上）
  function askKey(host, force) {
    if (!host || !host.fetch) return Promise.resolve(keyState);
    var now = Date.now();
    if (!force && keyAt && now - keyAt < 60000) return Promise.resolve(keyState);
    keyAt = now;
    return host.fetch('/api/sing/status').then(function (r) { return r && r.ok ? r.json() : null; }).then(function (j) { var k = !!(j && j.key); if (k !== keyState) { keyState = k; bump(); } return keyState; }, function () { keyState = null; return null; });
  }
  var bumpT = 0, bumpFn = null;
  function bump() { if (bumpT || !bumpFn) return; bumpT = setTimeout(function () { bumpT = 0; try { bumpFn(); } catch (e) { /* 略過 */ } }, 50); }
  var WHY = {
    novoice: 'TA 的聲音不是 ElevenLabs 的聲音，唱不出來。到「我的 → 通知與聲音 → 聲音與通話」幫 TA 換一個 ElevenLabs 的聲音就能唱',
    nokey: '還沒有 ElevenLabs 金鑰，唱不出來。到「我的 → 通知與聲音 → 聲音與通話 → 聲音服務」連接 ElevenLabs 就能唱',
    model: '你的 ElevenLabs 帳號不能用 eleven_v3（清唱要用它）',
    quota: 'ElevenLabs 的額度不夠了',
    auth: 'ElevenLabs 金鑰不對或過期了',
    busy: 'ElevenLabs 現在太忙',
    timeout: '等太久了',
    cors: '這個瀏覽器擋下了 ElevenLabs 的連線',
    dropped: '連線斷掉了'
  };
  function canSing(ch) {
    var v = (ch && ch.data && ch.data.voice) || {};
    if (v.provider !== 'elevenlabs' || !v.voiceId) return { ok: false, code: 'novoice' };
    if (keyState === false) return { ok: false, code: 'nokey' };
    return { ok: true };
  }
  var notes = {};   // 這次播的時候唱失敗了：{ 訊息: 原因代號 }

  /** 語音條要加的欄位：小標籤、唱的段落說明、重唱 */
  function vm(m, ch, mine) {
    var Y = F(), raw = m && m.voice ? String(m.voice.raw || m.voice.tx || '') : '';
    if (!Y || !raw || !Y.has(raw)) return null;
    var P = Y.parse(raw), o = {}, last = -100;
    // 這一句的情緒（〔委屈〕……，外殼 yw-vfx.js 的 18 種）：放在最前面
    if (P.mood) { o.xVfxOn = true; o.xVfx = [{ t: P.mood, x: 7 }]; last = 7; }
    if (P.fx.length) {
      o.xVfxOn = true;
      // 位置照標記在整段字裡的位置；兩個標籤太近就往後推一點（擠不下的不畫）
      o.xVfx = (o.xVfx || []).concat(P.fx.slice(0, 4).map(function (f) { var x = Math.max(4, Math.round(f.x * 100)); if (x < last + 30) x = last + 30; last = x; return { t: f.t, x: x }; }).filter(function (f) { return f.x <= 100; }));
      if (!o.xVfx.length) delete o.xVfxOn;
    }
    if (P.segs.some(function (g) { return g.sing; })) {
      if (bumpFn) askKey(hostRef);
      var c = canSing(ch), k = keyOf(m), fail = notes[k];
      o.xSingOn = true;
      o.xSingRedo = !mine && c.ok;
      o.xSingRedoA = '重唱這段歌（用 TA 的聲音換一個版本再唱一次，會用掉 ElevenLabs 額度）';
      o.xSingCls = c.ok && !fail ? '' : 'xp-vs-off';
      o.xSingT = !c.ok ? '♪ 這段是歌。' + WHY[c.code] + '；現在先用念的。'
        : fail ? '♪ 這段是歌，這次沒唱成（' + (WHY[fail] || '沒有成功') + '），先用念的。'
        : '♪ 這段是唱的 · TA 的聲音清唱（實驗功能，沒有伴奏）';
    }
    return o;
  }

  /** 裝置朗讀聽不懂情緒標籤：回一份換過語速與音高的角色（原本的不動） */
  function moodCh(ch, raw) {
    var Y = F(), nm = Y && Y.mood ? Y.mood(raw) : '';
    if (!nm) return ch;
    var d = (ch && ch.data) || {}, v = Y.moodVoice(nm, d.voice || { provider: 'browser' }, 'shape').voice;
    return Object.assign({}, ch, { data: Object.assign({}, d, { voice: v }) });
  }

  // ---------- 唱好的音檔：存在這台裝置 ----------
  var DB_NAME = 'warmth-sing-cache', STORE = 'clips', MAX = 60, dbP = null, mem = {};
  function db() {
    if (dbP) return dbP;
    dbP = new Promise(function (ok, bad) {
      try {
        var rq = indexedDB.open(DB_NAME, 1);
        rq.onupgradeneeded = function () { rq.result.createObjectStore(STORE, { keyPath: 'k' }); };
        rq.onsuccess = function () { ok(rq.result); };
        rq.onerror = function () { bad(rq.error); };
      } catch (e) { bad(e); }
    }).catch(function () { return null; });
    return dbP;
  }
  function idbGet(k) {
    return db().then(function (d) {
      if (!d) return null;
      return new Promise(function (ok) { try { var r = d.transaction(STORE).objectStore(STORE).get(k); r.onsuccess = function () { ok(r.result ? r.result.b : null); }; r.onerror = function () { ok(null); }; } catch (e) { ok(null); } });
    });
  }
  function idbPut(k, b) {
    return db().then(function (d) {
      if (!d) return;
      try {
        var os = d.transaction(STORE, 'readwrite').objectStore(STORE);
        os.put({ k: k, b: b, at: Date.now() });
        var all = os.getAll();
        all.onsuccess = function () { var a = (all.result || []).sort(function (x, y) { return x.at - y.at; }); for (var i = 0; i < a.length - MAX; i++) os.delete(a[i].k); };
      } catch (e) { /* 存不了：這次照樣播 */ }
    });
  }
  var hostRef = null;
  function singBlob(m, ch, idx, seg, host) {
    var Y = F(), seed = seedOf(m), k = keyOf(m) + '|' + seed + '|' + idx;
    if (mem[k]) return Promise.resolve(mem[k]);
    return idbGet(k).then(function (b) {
      if (b) { mem[k] = b; return b; }
      return host.fetch('/api/sing/voice', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ characterId: ch.id, text: Y.singText(seg.text), seed: seed }) })
        .then(function (r) {
          if (r && r.status === 200) return r.blob().then(function (bl) { mem[k] = bl; idbPut(k, bl); return bl; });
          return (r ? r.json().catch(function () { return {}; }) : Promise.resolve({})).then(function (j) { var er = new Error((j && j.msg) || '唱不出來'); er.code = (j && j.code) || 'fail'; throw er; });
        });
    });
  }

  /** 有唱的段落：一段一段準備好（唱的清唱、念的走 /api/tts），照順序播。沒有唱的段落、或唱不出來，回 false 交回 chat-plus 照舊念 */
  function play(m, ch, h) {
    var Y = F(), raw = m && m.voice ? String(m.voice.raw || m.voice.tx || '') : '';
    if (!Y || !raw || !Y.hasSing(raw) || !h || !h.host || !h.host.fetch) return false;
    var v = (ch && ch.data && ch.data.voice) || {};
    if (v.provider !== 'elevenlabs' || !v.voiceId) return false;
    hostRef = h.host;
    // 先問一次後端有沒有金鑰（剛在設定裡接上或拿掉，馬上對得上）；沒有就整段用念的
    askKey(h.host, true).then(function () {
      if (!h.alive()) return;
      if (!canSing(ch).ok) { h.refresh(); h.speak(Y.toTts(raw, ''), h.started, h.done); return; }
      run();
    });
    return true;
    function run() {
      var segs = Y.parse(raw).segs, k = keyOf(m);
      delete notes[k];
      var jobs = segs.map(function (g, i) {
        if (g.sing) return singBlob(m, ch, i, g, h.host).then(function (b) { return { b: b, g: g }; }, function (er) {
          notes[k] = er && er.code || 'fail';
          if (er && er.code === 'nokey') keyState = false;
          return h.tts(Y.toTts(g.text, '')).then(function (b) { return { b: b, g: g }; });
        });
        return h.tts(g.text).then(function (b) { return { b: b, g: g }; });
      });
      Promise.all(jobs).then(function (parts) {
        if (!h.alive()) return;
        if (notes[k]) h.refresh();
        var a = h.audio, i = 0, began = false;
        var next = function () {
          if (!h.alive()) return;
          if (i >= parts.length) { h.done(); return; }
          var p = parts[i++];
          if (!p.b) { h.speak(Y.toTts(p.g.text, ''), function () { if (!began) { began = true; h.started(); } }, next); return; }
          var u = URL.createObjectURL(p.b);
          a.onplaying = function () { if (!began) { began = true; h.started(); } };
          a.onended = a.onerror = function () { URL.revokeObjectURL(u); next(); };
          a.src = u;
          var pr = a.play();
          if (pr && pr.catch) pr.catch(function () { URL.revokeObjectURL(u); h.speak(Y.toTts(p.g.text, ''), function () {}, next); });
        };
        next();
      }, function () { if (h.alive()) h.done(); });
    }
  }

  window.__xpVfx = {
    vm: function (m, ch, mine) { return vm(m, ch, mine); },
    play: play,
    /** 瀏覽器朗讀要念的字：標記拿掉、唱的段落照念 */
    plain: function (t) { var Y = F(); return Y && Y.has(t) ? Y.toTts(t, '') : t; },
    moodCh: moodCh,
    redo: function (m) { if (!m) return; newSeed(m); delete notes[keyOf(m)]; },
    hook: function (host, refresh) { hostRef = host || hostRef; bumpFn = refresh || bumpFn; }
  };
})();
