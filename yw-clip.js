/* 餘溫・TA 拍的影片（window.YWClip）
 * TA 想拍一小段影片給你看時，先在聊天裡放一張確認卡；你按「開始拍」，才把描述送出去。
 *
 * 規則：
 *   - 沒按就什麼都不送。按了只送一次：先把「已送出」存妥，才真的送；送完不確定有沒有收到，也不會自己再送。
 *   - 只送卡片上寫的那一句，不送聊天內容、名字、照片。只拍風景和東西，不拍人。
 *   - 一次只拍一段。新的提議出來，舊的、還沒回的那張就收起來；你說過不用，一天內 TA 不再主動問（你自己開口就可以）。
 *   - 只在一對一聊天裡。金鑰只在這台裝置（設定鍵 clip_gen，跟其他服務金鑰一樣不進存檔）。
 *   - 拍好的影片本體放在這台裝置（IndexedDB「warmth-chat-video」，跟聊天裡傳的影片同一個地方），聊天裡只留一張封面。
 *
 * 服務：智譜開放平台的免費影片模型。沒有另外填金鑰時，用「AI 服務」裡智譜的那一把。
 * 請求格式照公開文件和開源專案寫，測試用的是假回應（tools/clip-test/），還沒有用真的金鑰拍過。
 *
 * 主程式（index.app.js）只在幾個地方呼叫這裡；這支沒載入時一律當作沒有這個功能，聊天照舊。
 */
(function (root) {
  'use strict';

  var KEY = 'clip_gen', RUN = 'clip_run', DAY = 864e5;
  var BASE = 'https://open.bigmodel.cn/api/paas/v4', FROM = /^https:\/\/open\.bigmodel\.cn(?:[/:]|$)/i, MODEL = 'cogvideox-flash';
  var MAX = { desc: 120, bytes: 80 * 1024 * 1024 };
  var T = { first: 15e3, step: 10e3, late: 20e3, slowAfter: 3 * 6e4, giveUp: 20 * 6e4, send: 3e4 };   // 測試會改小

  function str(v) { return typeof v === 'string' ? v : v == null ? '' : String(v); }
  function clean(v) { return Array.from(str(v).replace(/<{3,}|>{3,}|\[\[|\]\]/g, '').replace(/\s+/g, ' ').trim()).slice(0, MAX.desc).join(''); }
  function json(v) { try { return JSON.parse(v); } catch (e) { return null; } }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // ═════════ 設定 ═════════
  function saved(e) { var c = e.db.getSetting(KEY, {}); return c && typeof c === 'object' ? c : {}; }
  /** 用哪一把金鑰：自己填的 → 「AI 服務」裡智譜的 */
  function keyOf(e) {
    var own = ''; try { own = e.box.decrypt(saved(e).key) || ''; } catch (x) { own = ''; }
    if (own) return { key: own, own: true };
    var list = []; try { list = e.llm.configs() || []; } catch (x) { list = []; }
    var p = list.filter(function (x) { return x && x.apiKey && FROM.test(str(x.baseUrl)); })[0];
    return { key: p ? p.apiKey : '', own: false };
  }
  function status(e) { var k = keyOf(e); return { ready: !!k.key, own: k.own, on: saved(e).on !== false }; }

  // ═════════ 錯誤：只留原因代號，畫面用白話寫，不放對方的原文 ═════════
  function whyOf(http, code) {
    code = Number(code) || 0;
    if (http === 401 || code >= 1000 && code <= 1005) return 'key';
    if (code === 1301) return 'content';
    if (code === 1112 || code === 1113) return 'account';
    if (code === 1211 || code === 1220 || code === 1300) return 'closed';
    if (http === 429 || code >= 1302 && code <= 1305) return 'busy';
    return 'other';
  }

  // ═════════ TA 的說明 ═════════
  var ASKED = /(?:拍|錄|录|傳|传|發|发|看).{0,8}(?:影片|視頻|视频|短片)|video/i;
  function cards(e, room) {
    return e.db.all("SELECT id, meta, created_at FROM messages WHERE conversation_id=? AND kind='action' AND deleted_at IS NULL AND json_valid(meta) AND json_extract(meta,'$.action.type')='clip' ORDER BY created_at DESC LIMIT 20", room)
      .map(function (r) { var a = (json(r.meta) || {}).action || {}; return { id: r.id, at: r.created_at, a: a }; });
  }
  function filming(e) { return (e.db.getSetting(RUN, []) || []).length > 0; }
  function allowed(e, D, conv, ch, asked) {
    if (!conv || conv.type !== 'direct' || !D.stage(e, ch)) return false;
    var s = status(e); if (!s.ready || !s.on || filming(e)) return false;
    if (asked) return true;
    var now = e.now().getTime();
    return !cards(e, conv.id).some(function (c) { return c.a.st === 'no' && now - (c.a.at || c.at) < DAY; });
  }
  function note(e, D, ch, query, opt) {
    opt = opt || {};
    var conv = opt.room ? D.conv(e, opt.room) : null, asked = ASKED.test(str(query));
    if (opt.isolated || !conv || conv.type !== 'direct') return '';
    if (allowed(e, D, conv, ch, asked)) return '\n- 想拍一小段影片給對方看：[[clip desc=畫面裡有什麼、怎麼動，一句話]]（只拍風景、食物、天氣、桌上的東西，不拍人。這只是問對方要不要看：對方按了才開始拍，要等幾分鐘，所以不要說已經拍好或已經傳了。很少用。）';
    return asked && !filming(e) ? '\n- 你現在還不能拍影片：對方問起就老實說，不要說已經拍了或傳了。' : '';
  }

  // ═════════ 卡片 ═════════
  function words(a) {
    return { ask: '［問你要不要拍一段影片：', sent: '［正在拍影片：', done: '［影片拍好了：', no: '［想拍影片，對方說不用：', old: '［想拍影片，沒有拍：', fail: '［影片沒有拍成：', lost: '［影片沒有拍成：', slow: '［影片還在等：' }[a.st] + a.desc + '］';
  }
  function set(e, D, id, patch) {
    var m = D.find(e, id); if (!m || !m.meta || !m.meta.action || m.meta.action.type !== 'clip') return null;
    var a = Object.assign({}, m.meta.action, patch); Object.keys(a).forEach(function (k) { if (a[k] === undefined) delete a[k]; });
    return D.edit(e, id, words(a), Object.assign({}, m.meta, { action: a }));
  }
  /** TA 寫了 [[clip desc=…]]：放一張確認卡。回傳要寫進聊天的訊息；不能拍就 null */
  function propose(e, D, conv, ch, desc) {
    desc = clean(desc); var asked = ASKED.test(str(D.last(e, conv)));
    if (!desc || !allowed(e, D, conv, ch, asked) || D.unfit(desc)) return null;
    cards(e, conv.id).forEach(function (c) { if (c.a.st === 'ask') set(e, D, c.id, { st: 'old' }); });
    var a = { type: 'clip', desc: desc, st: 'ask' };
    return { kind: 'action', content: words(a), meta: { action: a } };
  }

  // ═════════ 拍 ═════════
  var going = {};   // 正在等的：id → true（同一段不會等兩次）
  function track(e, id, on) {
    var l = (e.db.getSetting(RUN, []) || []).filter(function (x) { return x !== id; }); if (on) l.push(id);
    e.db.setSetting(RUN, l);
  }
  function call(url, key, body, signal) {
    var ac = new AbortController(), t = setTimeout(function () { ac.abort(); }, T.send), off = function () { ac.abort(); };
    if (signal) signal.addEventListener('abort', off, { once: true });
    return fetch(url, { method: body ? 'POST' : 'GET', signal: ac.signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers: Object.assign({ authorization: 'Bearer ' + key }, body ? { 'content-type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.text().then(function (s) { return { http: r.status, ok: r.ok, b: json(s) || {} }; }); })
      .finally(function () { clearTimeout(t); if (signal) signal.removeEventListener('abort', off); });
  }
  function end(e, D, id, patch) { track(e, id, false); var m = set(e, D, id, patch); D.flush(e); return m; }

  async function go(e, D, id) {
    var m = D.find(e, id), k = keyOf(e).key;
    if (!k) return { status: 409, error: '還沒設定拍影片的服務', code: 'CLIP_SETUP' };
    if (filming(e)) return { status: 409, error: '上一段還在拍，等它好了再拍' };
    var was = m.meta.action;
    track(e, id, true); set(e, D, id, { st: 'sent', at: e.now().getTime(), task: undefined, why: undefined });
    // 先存妥「已送出」才真的送：送到一半關掉，重開也知道送過了，不會再送一次
    if (!await D.flush(e)) { track(e, id, false); set(e, D, id, { st: was.st, at: was.at, why: was.why }); return { status: 507, error: '這台裝置存不下來，沒有送出。清出空間再試' }; }
    send(e, D, id, k, was.desc);
    return { card: D.find(e, id) };
  }
  async function send(e, D, id, k, desc) {
    going[id] = true;
    var job = D.watch('clip', id), r = null;
    try {
      job.check();
      r = await call(BASE + '/videos/generations', k, { model: MODEL, prompt: '手機隨手拍的一小段生活影片，只拍風景或物品：' + desc + '。自然光、真實感，畫面裡沒有人、臉、手，沒有文字。' });
    } catch (x) {
      if (job.current()) end(e, D, id, { st: 'lost', why: 'net' });
      return;
    } finally { delete going[id]; job.done(); }
    if (!job.current()) return;
    var err = r.b.error || {}, task = str(r.b.id);
    if (!r.ok || !task) { end(e, D, id, { st: 'fail', why: whyOf(r.http, err.code) }); return; }
    set(e, D, id, { task: task }); await D.flush(e);
    wait(e, D, id);
  }

  /** 等它拍好。關掉再打開會接著等（resume）；訊息刪了、換了身分就停 */
  async function wait(e, D, id) {
    if (going[id]) return;
    going[id] = true;
    var job = null;
    try {
      job = D.watch('clip', id);
      for (var first = true; ; first = false) {
        var m = job.current() && D.find(e, id), a = m && m.meta.action;
        if (!job.current()) return;
        if (!a || a.st !== 'sent') { track(e, id, false); return; }
        var past = e.now().getTime() - a.at;
        if (past > T.giveUp) { end(e, D, id, { st: 'slow' }); return; }
        await sleep(first ? Math.max(0, T.first - past) : past > T.slowAfter ? T.late : T.step);
        if (!job.current()) return;
        var r; try { r = await call(BASE + '/async-result/' + encodeURIComponent(a.task), keyOf(e).key, null, job.signal); } catch (x) { continue; }   // 斷線：下次再問
        if (!job.current()) return;
        var st = str(r.b.task_status), url = str(((r.b.video_result || [])[0] || {}).url), err = r.b.error || {};
        if (st === 'SUCCESS' && /^https:\/\//i.test(url)) { await finish(e, D, id, url, job); return; }
        if (st === 'SUCCESS' || st === 'FAIL') { end(e, D, id, { st: 'fail', why: whyOf(0, err.code) }); return; }
        if (!r.ok && r.http !== 429 && r.http < 500) { end(e, D, id, { st: 'fail', why: whyOf(r.http, err.code) }); return; }
      }
    } catch (x) { console.error('[clip]', x && x.message); }
    finally { delete going[id]; if (job) job.done(); }
  }

  async function finish(e, D, id, url, job) {
    var m = D.find(e, id), a = m.meta.action, blob = null, g = null, key = '';
    try {
      var r = await fetch(url, { signal: job.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!r.ok) throw new Error('http');
      blob = await r.blob(); if (!blob.size || blob.size > MAX.bytes) throw new Error('size');
      g = await API.poster(blob);
      key = 'v_' + D.id('').replace(/[^\w]/g, '') + Date.now().toString(36);
      await API.keep(key, blob);
      job.check();
      var img = await D.commit(e, new Uint8Array(await g.jpg.arrayBuffer()), function () { return !!D.find(e, id); });
      if (!job.current() || !D.find(e, id)) return;
    } catch (x) {
      // 存不進這台裝置（對方不讓網頁下載、空間不夠、解不開）：照實說，給連結
      if (job.current() && D.find(e, id)) end(e, D, id, { st: 'done', url: url, task: undefined });
      return;
    }
    var out = D.post(e, { conversationId: m.conversationId, sender: m.sender, kind: 'action', content: '拍了一段影片：' + a.desc,
      meta: { action: { type: 'photo', caption: a.desc, gradient: D.tint(a.desc), image: img }, video: { dur: g.dur, w: g.w, h: g.h, frames: [img], key: key, name: '', size: blob.size, ai: true } } });
    end(e, D, id, { st: 'done', doneId: out && out.id, task: undefined });
  }

  /** 每次巡一遍：上次沒等完的接著等；送出後關掉、沒拿到編號的，照實說不確定 */
  function resume(e, D) {
    if (!D.live()) return;   // 另一個分頁在寫：由那邊等
    (e.db.getSetting(RUN, []) || []).slice().forEach(function (id) {
      if (going[id]) return;
      var m = D.find(e, id), a = m && m.meta.action;
      if (!a || a.st !== 'sent') { track(e, id, false); return; }
      if (a.task) wait(e, D, id);
      else if (e.now().getTime() - a.at > T.send + 3e4) end(e, D, id, { st: 'lost', why: 'net' });
    });
  }

  // ═════════ 影片本體與封面（跟 os/chat-pics.js 同一個資料庫） ═════════
  function keep(key, blob) {
    return new Promise(function (res, rej) {
      var q = indexedDB.open('warmth-chat-video', 1);
      q.onupgradeneeded = function () { if (!q.result.objectStoreNames.contains('v')) q.result.createObjectStore('v'); };
      q.onerror = q.onblocked = function () { rej(new Error('db')); };
      q.onsuccess = function () {
        var d = q.result, t = d.transaction('v', 'readwrite'); d.onversionchange = function () { d.close(); };
        t.objectStore('v').put({ blob: blob, name: '', at: Date.now() }, key);
        t.oncomplete = function () { d.close(); res(); }; t.onabort = t.onerror = function () { d.close(); rej(new Error('full')); };
      };
    });
  }
  function once(v, ev, ms) {
    return new Promise(function (res, rej) {
      var t = setTimeout(function () { off(); rej(new Error('timeout')); }, ms);
      function ok() { off(); res(); } function bad() { off(); rej(new Error('decode')); }
      function off() { clearTimeout(t); v.removeEventListener(ev, ok); v.removeEventListener('error', bad); }
      v.addEventListener(ev, ok); v.addEventListener('error', bad);
    });
  }
  async function poster(blob) {
    var url = URL.createObjectURL(blob), v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
    v.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0'; document.body.appendChild(v);
    try {
      var meta = once(v, 'loadedmetadata', 20000); v.src = url; v.load(); await meta;
      var dur = isFinite(v.duration) && v.duration > 0 ? v.duration : 5;
      if (!v.videoWidth || !v.videoHeight) throw new Error('decode');
      try { await Promise.race([v.play(), sleep(1200)]); v.pause(); } catch (x) { /* 不能自動播也沒關係 */ }   // iPhone 要先播過一下才畫得出來
      var s = once(v, 'seeked', 8000); v.currentTime = Math.min(dur * 0.4, 2) || 0.01; await s;
      for (var i = 0; v.readyState < 2 && i < 30; i++) await sleep(50);
      if (v.readyState < 2) throw new Error('decode');
      await sleep(40);
      var k = Math.min(1, 960 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(v.videoWidth * k)); c.height = Math.max(1, Math.round(v.videoHeight * k));
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      var jpg = await new Promise(function (r) { c.toBlob(r, 'image/jpeg', 0.82); });
      if (!jpg) throw new Error('decode');
      return { jpg: jpg, dur: Math.max(1, Math.round(dur)), w: v.videoWidth, h: v.videoHeight };
    } finally { v.removeAttribute('src'); try { v.load(); } catch (x) { /* 略過 */ } v.remove(); URL.revokeObjectURL(url); }
  }

  // ═════════ /api/clip/:訊息編號、/api/settings/clip ═════════
  async function handle(e, c, D) {
    var id = decodeURIComponent(new URL(c.req.url).pathname.split('/').pop()), b = await c.req.json().catch(function () { return null; }), act = b && b.act;
    var m = D.find(e, id), a = m && m.meta && m.meta.action, r;
    if (!a || a.type !== 'clip') return c.json({ error: '這張卡已經不在了' }, 404);
    if (act === 'no') {
      if (a.st === 'sent' || a.st === 'done') return c.json({ error: '已經送出了', card: m }, 409);
      r = { card: set(e, D, id, { st: 'no', at: e.now().getTime() }) }; await D.flush(e);
    } else if (act === 'go') {
      if (['ask', 'fail', 'lost'].indexOf(a.st) < 0) return c.json({ error: '已經送出了', card: m }, 409);
      r = await go(e, D, id);
    } else if (act === 'look') {   // 等太久停下來的：再看一次，不會重送
      if (a.st !== 'slow' || !a.task) return c.json({ card: m });
      track(e, id, true); r = { card: set(e, D, id, { st: 'sent', at: e.now().getTime() - T.first }) }; await D.flush(e); wait(e, D, id);
    } else return c.json({ error: '資料格式不對' }, 400);
    return r.error ? c.json({ error: r.error, code: r.code, card: D.find(e, id) }, r.status) : c.json({ card: r.card });
  }
  /** 先問一下金鑰能不能用：查一個不存在的編號，不花錢。true／false／null（連不上） */
  function check(key) {
    return call(BASE + '/async-result/warmth-check', key, null).then(function (r) { return whyOf(r.http, (r.b.error || {}).code) !== 'key'; }, function () { return null; });
  }
  /** b：{ key?, on? }；key 空字串＝移除 */
  function save(e, b) {
    var c = Object.assign({}, saved(e));
    if (typeof b.key === 'string') { if (b.key.trim()) c.key = e.box.encrypt(b.key.trim()); else delete c.key; }
    if (typeof b.on === 'boolean') c.on = b.on;
    e.db.setSetting(KEY, c); return status(e);
  }

  var API = { v: 1, T: T, clean: clean, whyOf: whyOf, asked: function (q) { return ASKED.test(str(q)); }, status: status, note: note, propose: propose, resume: resume, handle: handle, check: check, save: save, keep: keep, poster: poster, words: words };
  root.YWClip = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
