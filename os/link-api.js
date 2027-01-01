/* 聯機好友 · 資料層（window.WarmthLink）
 *
 * 用好友碼加真人朋友、聯機聊天、聯機群、紅包轉帳、帶自己的角色進聊天室。畫面在 os/Link.html（link.js）。
 * 後端是 Supabase 的資料庫函式 warmth_link_*（supabase/migrations/20270104_warmth_link.sql），這裡只是把它們包成 Promise：
 *   POST <supabaseUrl>/rest/v1/rpc/warmth_link_<名字>，帶 apikey 與登入的 access token。
 * 伺服器的錯誤訊息開頭是代碼（LINK_XXX: 中文說明），這裡拆成 e.code 與 e.message。
 *
 * WarmthLink.ready() → { state, me?, msg }
 *   signedOut    沒有登入雲端帳號（示範帳號也算：沒有雲端身分就不能聯機）
 *   notDeployed  這個版本沒有設定後端，或資料庫還沒套用聯機的那一份（函式不存在）
 *   offline      連不上
 *   ok           可以用了；me＝{ id, code, nickname, avatar }
 *
 * Supabase Realtime 僅通知變更，內容走原本的 RPC；不支援時退回輪詢。
 * 圖片在這台裝置上先縮到最長邊 1280、400 KB 以內才送出；頭像縮成 256 見方。
 * 要登入 WARMTH 帳號；在主畫面（外殼）裡打開才拿得到登入狀態。登入的 token 不寫進 log。
 */
(function () {
  'use strict';
  if (window.WarmthLink) return;
  var TOP = (function () { try { return window.top && window.top.location.origin === location.origin ? window.top : window; } catch (e) { return window; } })();
  var IMG_RE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/;

  function cfg() { var c = (TOP && TOP.YOWEN_AUTH_CONFIG) || window.YOWEN_AUTH_CONFIG || {}; return { url: String(c.supabaseUrl || '').replace(/\/+$/, ''), key: String(c.supabasePublishableKey || c.supabaseAnonKey || '') }; }
  function yid() { return (TOP && TOP.YowenID) || null; }
  function token() { var Y = yid(); if (!Y || typeof Y.accessToken !== 'function') return Promise.resolve(''); return Promise.resolve().then(function () { return Y.accessToken(); }).then(function (x) { return x || ''; }, function () { return ''; }); }
  function session() { var Y = yid(); try { var s = Y && Y.session ? Y.session() : null; return s && s.id ? s : null; } catch (e) { return null; } }
  function err(code, msg) { var e = new Error(msg); e.code = code; return e; }

  // ---------- 呼叫函式 ----------
  const account = () => session()?.id || '';
  let bound = account(), generation = 0, welcome = 0;
  const subscriptions = new Set();
  function track(unsubscribe) {
    const stop = () => {
      if (subscriptions.delete(stop)) unsubscribe();
    };
    subscriptions.add(stop);
    return stop;
  }
  // Keep the sign-in generation as well as the account ID. Logging out
  // and returning to the same account must retire every old continuation.
  function bind(owner) {
    generation++;
    bound = owner;
    ME = null; readyP = null; readyAt = 0;
    received.clear();
    // Include pending provider calls, room cursors and list timers.
    for (const stop of [...subscriptions]) {
      try { stop(); } catch { /* A provider may already have shut down. */ }
    }
  }
  function stale() { return err('AUTH', '帳號已變更，請重新開啟聊天'); }
  function signedOut() { return { state: 'signedOut', msg: stale().message }; }
  function rpc(name, args, signal) {
    const owner = account();
    if (bound && bound !== owner) return Promise.reject(stale());
    if (!bound && owner) bind(owner);
    const revision = generation, current = () => generation === revision && account() === owner;
    var c = cfg();
    if (!c.url) return Promise.reject(err('MISSING', '這個版本沒有接上雲端，聯機功能用不了'));
    return token().then(function (tok) {
      if (!tok || !current()) throw err('AUTH', '要先登入 WARMTH 雲端帳號');
      if (signal?.aborted) throw err('NET', '已中止連線');
      var h = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }; if (c.key) h.apikey = c.key;
      return fetch(c.url + '/rest/v1/rpc/warmth_link_' + name, { method: 'POST', headers: h, body: JSON.stringify(args || {}), signal: signal || window.AbortSignal?.timeout?.(30000) }).then(function (r) {
        return r.text().then(function (s) {
          var j = null; try { j = s ? JSON.parse(s) : null; } catch (e) { j = null; }
          if (!current()) throw stale();
          if (r.ok) return j;
          var raw = String((j && (j.message || j.msg || j.error_description || j.error)) || ''), m = /^(LINK_[A-Z_]+)\s*:?\s*([\s\S]*)$/.exec(raw);
          if (m) throw err(m[1], m[2] || m[1]);
          var pg = String((j && j.code) || '');
          // Only an explicit PostgREST "function missing" permits using
          // the older send API. Never retry a network or permission failure.
          if (name === 'history_page' && r.status === 404 && pg === 'PGRST202') throw err('LOOKUP_MISSING','此版本尚未支援群內發言者標示');
          if (name === 'call_checks' && r.status === 404 && pg === 'PGRST202') throw err('CALL_CHECK_MISSING', '尚未提供群聊引用核對');
          if (name === 'direct_checks' && r.status === 404 && pg === 'PGRST202') throw err('DIRECT_CHECK_MISSING', '尚未提供點名訊息核對');
          if (name === 'send_turn' && r.status === 404 && pg === 'PGRST202') throw err('TURN_MISSING', '尚未提供回合確認');
          if (r.status === 404 || pg === 'PGRST202' || pg === '42883' || /could not find the function|does not exist/i.test(raw)) throw err('MISSING', '聯機功能還沒開通');
          if (r.status === 401 || r.status === 403 || pg === 'PGRST301' || /jwt/i.test(raw)) throw err('AUTH', '登入過期了，請重新登入');
          if (r.status === 413 || /too large|payload/i.test(raw)) throw err('LINK_TOO_BIG', '內容太大了，傳不上去');
          throw err('HTTP', r.status >= 500 ? '伺服器暫時有狀況，等一下再試' : '沒有成功（' + r.status + '）');
        }, function (e) {
          if (r.ok && name === 'messages') throw err('NET', '讀取訊息時連線中斷');
          throw e;
        });
      }, function () { throw err('NET', '連不上伺服器，請檢查網路後再試'); });
    });
  }

  // Same account and login generation as signalling. No caching a bearer
  // token or returning it to the call UI. POST only on explicit call setup.
  async function voiceRoute(grant,signal) {
    const owner=account(), c=cfg();
    if (!owner || (bound && bound!==owner)) throw stale();
    if (!bound) bind(owner);
    if (!c.url) throw err('MISSING','未連線到雲端');
    const revision=generation;
    const guard=()=>{
      if (revision!==generation || account()!==owner || signal?.aborted) throw stale();
      if (ctrl.signal.aborted) throw err('LINK_ROUTE','中繼連線已逾時');
      if (protectedMode()) throw err('LINK_CALL_PROTECTED','帳號保護已限制即時通話');
    };
    const ctrl=new AbortController(), abort=()=>ctrl.abort();
    guard();
    const stop=track(abort);
    const timer=setTimeout(abort,6500);
    signal?.addEventListener('abort',abort,{once:true});
    try {
      const headers=c.key?{apikey:c.key}:{};
      if (grant) {
        const tok=await token();
        guard();
        if (!tok) throw stale();
        headers.Authorization='Bearer '+tok;
        headers['Content-Type']='application/json';
      }
      const response=await fetch(c.url+'/functions/v1/voice-route',{
        method:grant?'POST':'GET',headers,cache:'no-store',credentials:'omit',redirect:'error',
        signal:ctrl.signal,body:grant?JSON.stringify(grant):undefined
      });
      const j=await response.json().catch(()=>null);
      guard();
      if (response.status===404 || (response.status===503 && j?.error==='unconfigured')) return null;
      if (response.status===401) throw stale();
      if (response.status===403) throw err('LINK_ROUTE_DENIED','通話已結束或授權已失效');
      if (response.status===429) throw err('LINK_RATE','中繼連線已達上限，請稍後再試');
      if (!response.ok || j?.ok!==true || j.v!==1) throw err('LINK_ROUTE','中繼服務暫時無法使用');
      return j;
    } catch(e) {
      guard();
      if (typeof e.code==='string') throw e;
      throw err('LINK_ROUTE','中繼服務暫時無法使用');
    } finally {
      signal?.removeEventListener('abort',abort);
      clearTimeout(timer);
      stop();
    }
  }

  // ---------- 我的名片 ----------
  var ME = null, readyP = null, readyAt = 0;
  function protectedMode() {
    try { return !!JSON.parse(localStorage.getItem('warmth.acct.minor') || 'null')?.at; } catch { return false; }
  }
  async function protect() {
    if (!protectedMode()) return;
    // Apply privacy choices without uploading an age or the user's original statement.
    await rpc('privacy',{p_options:{presence:'hidden',searchable:false}});
  }
  function host() { try { return window.WOS && window.WOS.live && window.WOS.api ? window.WOS : null; } catch (e) { return null; } }
  /** App 裡現有的暱稱與頭像（第一次建立聯機名片時帶過去；之後在聯機名片裡自己改） */
  function localProfile() {
    var s = session() || {}, W = host(), base = { nick: String(s.nick || '旅人').slice(0, 24), avatar: '' };
    if (!W) return Promise.resolve(base);
    return W.api('/api/user').then(function (u) {
      var nick = String((u && (u.nickname || u.name)) || base.nick || '').slice(0, 24);
      return avatarFrom(u && u.avatar).then(function (av) { return { nick: nick, avatar: av }; }, function () { return { nick: nick, avatar: '' }; });
    }, function () { return base; });
  }
  function ready(force) {
    const owner = account();
    if (bound && bound !== owner) return Promise.resolve(signedOut());
    if (!bound && owner) bind(owner);
    if (readyP && !force && Date.now() - readyAt < 4000) return readyP;
    const revision = generation, attempt = ++welcome;
    const current = () => attempt === welcome && generation === revision && owner === account();
    readyAt = Date.now();
    var c = cfg(), Y = yid();
    if (!c.url) { ME = null; return (readyP = Promise.resolve({ state: 'notDeployed', msg: '這個版本沒有接上雲端，聯機功能用不了。' })); }
    readyP = token().then(function (tok) {
      if (!current()) return signedOut();
      if (!tok || !owner) {
        ME = null;
        var demo = !!session() && Y && Y.mode && Y.mode !== 'supabase';
        return { state: 'signedOut', msg: demo ? '現在用的是只存在這台裝置的帳號，沒有雲端身分。用 WARMTH 雲端帳號登入後就能聯機。' : '登入 WARMTH 帳號之後，才能用好友碼加朋友、一起聊天。' };
      }
      var p = ME ? Promise.resolve({ nick: null, avatar: null }) : localProfile();
      return p.then(function (lp) {
        if (!current()) throw stale();
        return rpc('hello', { p_nick: lp.nick || null, p_avatar: lp.avatar || null });
      }).then(function (me) {
        if (!current()) return signedOut();
        ME = me; return { state: 'ok', me: me, msg: '' };
      }, function (e) {
        if (!current()) return signedOut();
        ME = null;
        if (e.code === 'MISSING') return { state: 'notDeployed', msg: '聯機功能還沒開通：伺服器那邊還沒準備好。等開通之後，這裡就能用好友碼加朋友。' };
        if (e.code === 'AUTH' || e.code === 'LINK_AUTH') return { state: 'signedOut', msg: '登入過期了，請重新登入 WARMTH 帳號。' };
        if (e.code === 'NET') return { state: 'offline', msg: '現在連不上伺服器。檢查一下網路，再試一次。' };
        return { state: 'offline', msg: e.message || '現在用不了，等一下再試。' };
      });
    });
    return readyP;
  }

  // ---------- 圖片 ----------
  function okImg(u) { return typeof u === 'string' && u.length < 600000 && IMG_RE.test(u) ? u : ''; }
  function loadImage(src) {
    return new Promise(function (res, rej) {
      var im = new Image();
      im.onload = function () { if (im.naturalWidth > 0) res(im); else rej(err('IMG', '這張圖讀不出來')); };
      im.onerror = function () { rej(err('IMG', '這張圖讀不出來')); };
      im.src = src;
    });
  }
  function blobURL(src) {
    // /uploads/…（頁內上傳的圖）要跟外殼拿；data: 與 blob: 直接用
    if (src instanceof Blob) return Promise.resolve({ url: URL.createObjectURL(src), revoke: true });
    src = String(src || '');
    if (/^(data:image\/|blob:)/.test(src)) return Promise.resolve({ url: src, revoke: false });
    var W = host();
    if (/^\/(uploads|api)\//.test(src) && W && W.host && W.host.fetch) {
      return Promise.resolve(W.host.fetch(src)).then(function (r) { if (!r || !r.ok) throw err('IMG', '這張圖讀不出來'); return r.blob(); }).then(function (b) { return { url: URL.createObjectURL(b), revoke: true }; });
    }
    if (/^(avatars|\.\.\/avatars|\/)[^:]*$/.test(src) || /^https?:/.test(src)) {
      return fetch(src).then(function (r) { if (!r.ok) throw err('IMG', '這張圖讀不出來'); return r.blob(); }).then(function (b) { return { url: URL.createObjectURL(b), revoke: true }; }, function () { throw err('IMG', '這張圖讀不出來'); });
    }
    return Promise.reject(err('IMG', '這張圖讀不出來'));
  }
  function draw(im, w, h, sx, sy, sw, sh) {
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    g.drawImage(im, sx || 0, sy || 0, sw || im.naturalWidth, sh || im.naturalHeight, 0, 0, w, h);
    return cv;
  }
  /** 把圖片縮到 max 位元組以內的 JPEG data URL：side＝最長邊。一路降品質、再縮尺寸，縮不進去就報錯 */
  function shrink(src, side, max, square) {
    return blobURL(src).then(function (b) {
      return loadImage(b.url).then(function (im) {
        var nw = im.naturalWidth, nh = im.naturalHeight, out = '', w = 0, h = 0, s = side;
        for (var round = 0; round < 6 && !out; round++) {
          var cv;
          if (square) { var m = Math.min(nw, nh); w = h = Math.min(s, m); cv = draw(im, w, h, (nw - m) / 2, (nh - m) / 2, m, m); }
          else { var k = Math.min(1, s / Math.max(nw, nh)); w = Math.max(1, Math.round(nw * k)); h = Math.max(1, Math.round(nh * k)); cv = draw(im, w, h); }
          for (var q = 0.86; q >= 0.5; q -= 0.12) { var d = cv.toDataURL('image/jpeg', q); if (d.length <= max) { out = d; break; } }
          s = Math.round(s * 0.75);
        }
        if (b.revoke) try { URL.revokeObjectURL(b.url); } catch (e) { /* 略過 */ }
        if (!out || !IMG_RE.test(out)) throw err('IMG', '這張圖太大了，縮不下來');
        return { img: out, w: w, h: h };
      }, function (e) { if (b.revoke) try { URL.revokeObjectURL(b.url); } catch (e2) { /* 略過 */ } throw e; });
    });
  }
  function compress(file) { return shrink(file, 1280, 400 * 1024 - 2048); }
  function avatarFrom(src, max) { if (!src) return Promise.resolve(''); return shrink(src, 256, (max || 190 * 1024), true).then(function (r) { return r.img; }); }
  /** 表情：縮到 200 以內、100 KB 以內（動圖只留第一格） */
  function stickerFrom(src) { return shrink(src, 200, 96 * 1024).then(function (r) { return r.img; }); }

  // Server signals never carry message content. Do not advance a cursor on a socket event.
  function listen(cb) {
    let stopped = false, off;
    const owner = account();
    if (!bound && owner) bind(owner);
    const revision = generation;
    const current = () => !stopped && revision === generation && !!owner && owner === bound && owner === account();
    const call = (topic, stage) => { if (current()) cb(topic, false, stage); };
    const stop = track(() => {
      stopped = true;
      window.removeEventListener('pagehide',stop);
      window.removeEventListener('online',sync);
      try { off?.(); } catch { /* native bridge closed */ }
    });
    Promise.resolve().then(() => current() && yid()?.provider?.()).then(p => {
      if (current()) return p?.watchFriends?.(call);
    }).then(fn => {
      if (!current()) { stop(); fn?.(); return; }
      off = fn;
      if (!fn) call('fallback');
    }).catch(() => call('fallback'));
    function sync() { if (current()) cb('sync', true); }
    window.addEventListener('online',sync);
    window.addEventListener('pagehide',stop);
    return stop;
  }
  // ---------- 即時喚醒與補抓 ----------
  function hidden() {
    try { if (document.hidden) return true; } catch (e) { /* 略過 */ }
    try { if (TOP !== window && TOP.document.hidden) return true; } catch (e) { /* 略過 */ }
    var H = document.documentElement;
    return H.classList.contains('wos-covered') || H.classList.contains('wos-parked');
  }
  var FAST = 3000, SLOW = 8000, IDLE_MS = 120000, LIST_MS = 20000;
  // A failed acknowledgement can be retried by the next refresh. Do not mark a preview as read.
  const received = new Set();
  function acknowledge(ids) {
    if (hidden()) return;
    const batch=ids.filter(id=>!received.has(id)).slice(0,100);
    if (!batch.length) return;
    for (const id of batch) received.add(id);
    if (received.size>1500) for (const id of [...received].slice(0,500)) received.delete(id);
    const revision = generation;
    rpc('delivered',{p_ids:batch}).catch(()=>{
      if (revision === generation) for (const id of batch) received.delete(id);
    });
  }
  // Previews and room history are read-only. Suspend these reads while the
  // view is covered, without touching transfers, sends or an ongoing call.
  // The active login owns the subscription, even across a bfcache round trip.
  function watchView(notify, pause, wake) {
    let cached = false;
    const inactive = () => cached || hidden() || navigator.onLine === false;
    let off = listen(notify);
    const events = ['visibilitychange','wos:hidden','wos:covered','wos:uncovered','wos:shown'];
    function refresh() { if (inactive()) pause(); else wake(); }
    function leave() {
      cached = true;
      pause();
      off();
    }
    function restore() {
      if (!cached) return;
      cached = false;
      off = listen(notify);
      refresh();
    }
    for (const e of events) document.addEventListener(e, refresh);
    window.addEventListener('offline', pause);
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', restore);
    return {inactive, stop() {
      for (const e of events) document.removeEventListener(e, refresh);
      window.removeEventListener('offline', pause);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', restore);
      leave();
    }};
  }
  /** 盯著一個聊天室：有新訊息叫 onMessages(list, info)；群資料變了叫 onRev(rev)；不在裡面了叫 onGone(e)。回傳 { stop, poke, now, after } */
  function watchRoom(room, opt) {
    opt = opt || {};
    var after = opt.after || 0, rev = opt.rev || 0, seen = -1, delivered = -1, cleared = opt.cleared||0, stopped = false, timer = 0, pending = null, last = Date.now(), fails = 0;
    let again = false, live = false, joinChecks = 0, due = Infinity;
    const view = watchView((topic, networkOnly, stage) => {
      if (topic === 'fallback') {
        if (!live && !joinChecks) return;
        joinChecks = 0;
        live = false;   // 接手已排到 16 秒後的保底檢查，立即回到輪詢。
      } else if (networkOnly || stage === 'joining') {
        // 連上網路或加入頻道時，資料庫通知可能尚未啟用。
        live = false;
        joinChecks = stage === 'joining' ? 2 : 0;
      } else {
        live = true;
        joinChecks = 0;
      }
      if (view.inactive()) return;
      if (topic === 'typing') { opt.onTyping?.(); return; }
      if (topic === 'plans') { opt.onPlans?.(); return; }
      if (topic === 'activity' || topic === 'isles' || topic === 'coast' || topic === 'play' || topic === 'casebook' || topic === 'studio' || topic === 'table' || topic === 'table_voice' || topic === 'air' || topic === 'air_voice') return;
      if (pending) signalRead(); else plan(40,true);
    }, pause, wake);
    function plan(ms, earlier) {
      const at = Date.now() + ms;
      if (stopped || view.inactive() || (earlier && due <= at)) return;
      clearTimeout(timer);
      due = at;
      timer = setTimeout(tick, ms);
    }
    function next() { return fails ? Math.min(30000, FAST * Math.pow(2, fails)) : (Date.now() - last > IDLE_MS ? SLOW : FAST); }
    // Realtime is a wake-up, never evidence that a particular message
    // arrived. Keep the server cursor, authenticate each read and ignore
    // late replies even if the browser didn't honour cancellation.
    function release(read) {
      if (pending !== read) return false;
      pending = null;
      clearTimeout(read.limit);
      clearTimeout(read.rescue);
      return true;
    }
    function failed(read, error) {
      if (!release(read) || stopped) return;
      if (error?.code === 'LINK_FORBIDDEN') { stop(); opt.onGone?.(error); return; }
      const retry = again && !fails && error?.code === 'NET' && !hidden() && navigator.onLine !== false;
      again = false;
      fails = Math.min(4, fails + 1);
      plan(retry ? 40 : next());
      opt.onError?.(error);
    }
    function expire(read) {
      if (read !== pending) return;
      read.controller.abort();
      failed(read, err('NET', '聊天室連線逾時，正在重新讀取'));
    }
    function signalRead() {
      again = true;
      const read = pending;
      if (!read || fails || read.rescue || hidden() || navigator.onLine === false) return;
      // Give an ordinary request one full foreground poll interval. A
      // newer notification must not keep pushing that deadline back.
      // The recovery read gets its normal timeout and error backoff.
      read.rescue = setTimeout(() => {
        read.rescue = 0;
        if (!hidden() && navigator.onLine !== false) expire(read);
      }, Math.max(40, FAST - Math.max(0, Date.now() - read.at)));
    }
    function tick() {
      due = Infinity;
      if (stopped || pending) return;
      if (view.inactive()) return;
      const read = pending = { controller: new AbortController(), at: Date.now() };
      // Include token lookup and the response body in the normal budget.
      read.limit = setTimeout(() => expire(read), 30000);
      rpc('messages', { p_room: room, p_after: after, p_limit: 100 }, read.controller.signal).then(function (r) {
        if (stopped || pending !== read) return;
        if (view.inactive()) return pause();
        // A partial or mixed page must not advance the cursor past a
        // missing message. Ignore an already delivered prefix.
        const rows = r?.messages;
        if (!Array.isArray(rows) || rows.some((m,i) => !Number.isSafeInteger(m?.id) || m.id <= 0 ||
            (m.room != null && m.room !== room) || (i > 0 && m.id <= rows[i-1].id)) ||
            (r.more && !(rows[rows.length-1]?.id > after)))
          return failed(read, err('HTTP', '聊天室回傳的訊息不完整'));
        fails = 0;
        const L = rows.length && rows[0].id <= after ? rows.filter(m => m.id > after) : rows;
        // 畫面那邊的處理出錯也不能讓輪詢停下來
        try {
          if (L.length) { after = Math.max(after, L[L.length - 1].id); last = Date.now(); if (opt.onMessages) opt.onMessages(L, r); }
          if (r.rev && r.rev !== rev) { var first = !rev; rev = r.rev; if (!first && opt.onRev) opt.onRev(r.rev); }
          if (r.cleared > cleared) { cleared=r.cleared; opt.onClear?.(cleared); }
          if (r.seen !== seen || r.delivered !== delivered) {
            seen=r.seen; delivered=r.delivered; opt.onSeen?.(seen,delivered);
          }
          if (stopped) return;
          acknowledge(L.filter(m=>m.sender!==ME?.id && !m.recalled && m.kind!=='system').map(m=>m.id));
        } catch (x) { try { console.warn('[link] 處理新訊息時出錯', x && x.message); } catch (y) { /* 略過 */ } }
        if (!release(read)) return;
        // 前兩次短檢查分別接住新話與快速回覆。舊服務若沒有就緒通知，
        // 維持正常輪詢直到收到真正的更新，避免長時間密集查詢。
        if (r.more || again) plan(40);
        else if (joinChecks) { plan(joinChecks === 2 ? 300 : 520); joinChecks--; }
        else plan(live ? 16000 : next());
        again = false;
      }, error => failed(read, error));
    }
    function wake() {
      if (stopped || view.inactive()) return;
      if (pending) signalRead();
      else { clearTimeout(timer); tick(); }
    }
    function pause() {
      clearTimeout(timer);
      due = Infinity;
      again = false;
      const read = pending;
      if (read && release(read)) read.controller.abort();
    }
    const stop = track(() => { stopped = true; view.stop(); });
    plan(opt.first == null ? FAST : opt.first);
    return {
      stop,
      poke: function () { last = Date.now(); },                       // 使用者有動作：回到 3 秒一次
      now: function () { last = Date.now(); wake(); },   // 馬上問一次（剛送出訊息之後）
      bump: function (id) { if (id > after) after = id; },            // 自己送出的那一則不用再拿
      after: function () { return after; }
    };
  }
  /** 盯著聊天列表與「新的好友」：每 20 秒一次（被蓋住就停）。cb({ rooms, requests }) */
  function watchList(cb, onError) {
    let stopped = false, timer, pending, again = false, due = Infinity;
    const view = watchView(topic => {
      if (view.inactive() || ['fallback','social','social-feed','star-meet','plans','activity','typing','isles','coast','play','casebook','studio','table','table_voice','air','air_voice'].includes(topic)) return;
      if (pending) { again=true; return; }
      schedule(100);
    }, pause, wake);
    function schedule(ms) {
      const at = Date.now() + ms;
      if (stopped || pending || view.inactive() || at >= due) return;
      // New activity can bring a refresh forward but cannot postpone it.
      clearTimeout(timer);
      due = at;
      timer = setTimeout(tick, ms);
    }
    function release(task) {
      if (!task || task !== pending) return false;
      pending = null;
      clearTimeout(task.limit);
      return true;
    }
    function pause() {
      due = Infinity;
      clearTimeout(timer);
      again = false;
      const task = pending;
      if (release(task)) task.controller.abort();
    }
    function failed(task, error) {
      if (!release(task)) return;
      task.controller.abort();
      again = false;
      if (stopped || view.inactive()) return;
      schedule(LIST_MS);
      onError?.(error);
    }
    function tick() {
      due = Infinity;
      if (stopped || pending || view.inactive()) return;
      const task = pending = {controller:new AbortController()};
      const signal = task.controller.signal;
      // Bound the entire pair, including token lookup and decoding. An error
      // on one side must never replace the existing list with partial data.
      task.limit = setTimeout(()=>failed(task, err('NET', '好友列表讀取逾時')), 30000);
      async function section(name,key) {
        const data = await rpc(name, {}, signal);
        if (!Array.isArray(data?.[key])) throw err('HTTP','好友列表資料不完整');
        return data;
      }
      Promise.all([section('rooms','rooms'), section('requests','incoming')]).then(([data, requests]) => {
        if (task !== pending) return;
        if (stopped || view.inactive()) return pause();
        const rooms = data.rooms;
        badgeSave(rooms, requests.incoming);
        acknowledge(rooms.filter(r=>r.kind==='direct' && r.unread && r.last && !r.last.mine && r.last.kind!=='system').map(r=>r.last.id));
        try { cb({ rooms, requests }); } catch (x) { console.warn('[link] 更新列表時出錯', x?.message); }
        if (release(task)) {
          schedule(again ? 100 : LIST_MS);
          again = false;
        }
      }).catch(error => failed(task, error));
    }
    function wake() {
      if (stopped || view.inactive()) return;
      if (pending) { again = true; return; }
      clearTimeout(timer);
      tick();
    }
    const stop = track(() => { stopped = true; view.stop(); });
    tick();
    return { stop, now: wake };
  }

  // ---------- 入口的小紅點（聊天首頁的「聯機好友」那一列用） ----------
  var BADGE_KEY = 'warmth.link.badge';
  function badgeSave(rooms, incoming) {
    var n = 0; (rooms || []).forEach(function (r) { if (!r.muted) n += r.unread || 0; });
    try { localStorage.setItem(BADGE_KEY, JSON.stringify({ u: (session() || {}).id || '', unread: n, requests: (incoming || []).length, at: Date.now() })); } catch (e) { /* 略過 */ }
  }
  /** 沒讀的訊息＋新的好友申請。沒登入、沒開通都回 0，不報錯 */
  function badge() {
    if (!cfg().url) return Promise.resolve({ unread: 0, requests: 0, total: 0 });
    return rpc('badge', {}).then(function (b) {
      var o = { unread: (b && b.unread) || 0, requests: (b && b.requests) || 0 }; o.total = o.unread + o.requests;
      try { localStorage.setItem(BADGE_KEY, JSON.stringify({ u: (session() || {}).id || '', unread: o.unread, requests: o.requests, at: Date.now() })); } catch (e) { /* 略過 */ }
      return o;
    }, function () { return { unread: 0, requests: 0, total: 0 }; });
  }

  function cid() { return window.crypto?.randomUUID?.() || 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  var A = function (name, map) { return function () { var a = arguments; return rpc(name, map ? map.apply(null, a) : {}); }; };

  // An embedded room uses the top-level identity. Retire its readers
  // when the host signs out, even if the frame is parked in the OS.
  const retire = () => bind(bound);
  const hostDocument = TOP.document;
  const checkOwner = () => { if (bound && bound !== account()) retire(); };
  const attach = () => {
    hostDocument?.addEventListener?.('yowen:logout', retire);
    hostDocument?.addEventListener?.('yowen:authenticated', checkOwner);
  };
  attach();
  if (TOP !== window) {
    window.addEventListener('pagehide', () => {
      hostDocument?.removeEventListener?.('yowen:logout', retire);
      hostDocument?.removeEventListener?.('yowen:authenticated', checkOwner);
    });
    window.addEventListener('pageshow', attach);
  }
  window.WarmthLink = {
    // Only the main inbox can be re-used across logins. A room frame stays bound to its original account.
    bindInbox() {
      const user = account();
      if (bound !== user) bind(user);
    },
    // A local review belongs to this login, even on sign-in with the same ID.
    loginGuard(){
      const user=account();
      if(!bound&&user)bind(user);
      const revision=generation;
      return ()=>!!user&&revision===generation&&user===bound&&user===account();
    },
    ready: ready,
    me: function () { return bound === account() ? ME : null; },
    session: session, protectedMode, protect, voiceRoute,
    rpc: rpc,
    okImg: okImg, compress: compress, avatarFrom: avatarFrom, stickerFrom: stickerFrom, clientId: cid,
    hidden, listen, watchRoom: watchRoom, watchList: watchList, badge: badge,
    // 名片
    setProfile: function (nick, avatar) { return rpc('profile_set', { p_nick: nick == null ? null : nick, p_avatar: avatar == null ? null : avatar }).then(function (m) { ME = m; return m; }); },
    resetCode: function () { return rpc('code_reset', {}).then(function (r) { if (ME) ME.code = r.code; return r; }); },
    // 好友
    find: function (code) { return rpc('find', { p_code: code }).then(function (r) { if (!r || !r.found) throw err('LINK_NOT_FOUND', '找不到這個好友碼，確認一下有沒有打錯'); return r; }); },
    request: function (code, note) { return rpc('request', { p_code: code, p_note: note || '' }).then(function (r) { if (r && r.state === 'not_found') throw err('LINK_NOT_FOUND', '找不到這個好友碼，確認一下有沒有打錯'); return r; }); },
    requests: A('requests'),
    respond: A('respond', function (id, yes) { return { p_id: id, p_accept: !!yes }; }),
    cancelRequest: A('request_cancel', function (id) { return { p_id: id }; }),
    friends: function (options) {
      return rpc('friends',{},options?.signal).then(r=>{
        if(!Array.isArray(r?.friends))throw err('HTTP','好友列表資料不完整');
        return r.friends;
      });
    },
    remark: A('remark', function (id, t) { return { p_friend: id, p_remark: t || '' }; }),
    unfriend: A('unfriend', function (id) { return { p_friend: id }; }),
    block: A('block', function (id) { return { p_user: id }; }),
    unblock: A('unblock', function (id) { return { p_user: id }; }),
    blocks: function () { return rpc('blocks', {}).then(function (r) { return (r && r.blocks) || []; }); },
    // 聊天室
    direct: function (id) { return rpc('direct', { p_friend: id }).then(function (r) { return r.room; }); },
    createGroup: function (name, ids) { return rpc('group_create', { p_name: name || '', p_ids: ids || [] }).then(function (r) { return r.room; }); },
    rooms: function () { return rpc('rooms', {}).then(function (r) { return (r && r.rooms) || []; }); },
    room: A('room', function (id) { return { p_room: id }; }),
    updateRoom: A('room_update', function (id, patch) { return { p_room: id, p_patch: patch || {} }; }),
    invite: A('invite', function (id, ids) { return { p_room: id, p_ids: ids || [] }; }),
    remove: A('remove', function (id, u) { return { p_room: id, p_user: u }; }),
    leave: A('leave', function (id) { return { p_room: id }; }),
    setOwner: A('owner_set', function (id, u) { return { p_room: id, p_user: u }; }),
    guestSet: A('guest_set', function (id, name, avatar, key) { return { p_room: id, p_name: name, p_avatar: avatar || null, p_key: key || '' }; }),
    guestRemove: A('guest_remove', function (id, owner) { return { p_room: id, p_owner: owner || null }; }),
    // 訊息
    sendChecked: A('send_checked', function (id, key, body, epoch, origin, trigger, seen, clientId, stamp) {
      return { p_room: id, p_key: key, p_body: body, p_epoch: epoch, p_origin: origin,
        p_trigger: trigger, p_seen: seen, p_client_id: clientId, p_stamp: stamp };
    }),
    sendTurn: A('send_turn', function (id, key, body, epoch, origin, trigger, seen, clientId) {
      return { p_room: id, p_key: key, p_body: body, p_epoch: epoch, p_origin: origin,
        p_trigger: trigger, p_seen: seen, p_client_id: clientId };
    }),
    send: A('send', function (id, kind, body, meta, clientId) { return { p_room: id, p_kind: kind, p_body: body || '', p_meta: meta || {}, p_client_id: clientId || cid() }; }),
    messages: A('messages', function (id, o) { o = o || {}; return { p_room: id, p_after: o.after == null ? null : o.after, p_before: o.before == null ? null : o.before, p_limit: o.limit || 50 }; }),
    read: A('read', function (id, upto) { return { p_room: id, p_upto: upto == null ? null : upto }; }),
    recall: A('recall', function (mid) { return { p_id: mid }; }),
    clear: A('clear', function (id) { return { p_room: id }; }),
    // 紅包、轉帳
    packet: A('packet', function (id) { return { p_id: id }; }),
    claim: A('packet_claim', function (id) { return { p_id: id }; }),
    refund: A('packet_refund')
  };
})();
