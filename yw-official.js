/* 餘溫官方對話服務（Supabase Edge Function「llm」）的前端接頭
   - 模型金鑰在後端（營運方的 Secrets），這裡只負責：打到官方端點的請求，換上「這個人的登入憑證」。
     App 後端把官方當成一個 OpenAI 相容的服務商（金鑰欄位只是佔位字），真正的身分由這裡補上。
   - 額度用完（402）時跳一次提示，帶到「餘溫商城」。
   - 新帳號還沒有任何對話模型時，自動加上「餘溫官方」並設為預設（後端有設定好才加；使用者自己接的模型不會被換掉）。
   - window.YWOfficial：is(url)、base、quota(force)、plans()、order(kind, sku)、orders()、status()、wallet(n)、tasks()、claimTask(id)、usageInfo()、buyQpack(sku, ref)、usage（最近一次回應帶回來的用量） */
(function () {
  'use strict';
  if (window.YWOfficial) return;
  var cfg = window.YOWEN_AUTH_CONFIG || {};
  var SB = String(cfg.supabaseUrl || '').replace(/\/+$/, '');
  var BASE = SB ? SB + '/functions/v1/llm' : '';
  var APIKEY = String(cfg.supabasePublishableKey || cfg.supabaseAnonKey || '');
  var nativeFetch = window.fetch.bind(window);
  var state = { quota: null, quotaAt: 0, plans: null, usage: null, ready: null, warnedAt: 0 };

  function is(u) { return !!BASE && typeof u === 'string' && (u === BASE || u.startsWith(BASE + '/') || u.startsWith(BASE + '?')); }
  function storedAuth() {
    try {
      var record = JSON.parse(localStorage.getItem('yowen_supabase_auth_v1'));
      var s = record?.currentSession || record;
      if (s?.access_token) return { token: String(s.access_token), userId: String(s.user?.id || '') };
    } catch { /* 儲存空間無法讀取 */ }
    return { token: '', userId: '' };
  }
  function storedToken() { return storedAuth().token; }
  function sameSession(before, after) {
    if (before.userId && after.userId) return before.userId === after.userId;
    return before.token === after.token;
  }
  function token() {
    try { var Y = window.YowenID; if (Y && typeof Y.accessToken === 'function') return Promise.resolve(Y.accessToken()).then(function (t) { return t || storedToken(); }, storedToken); } catch (e) { /* 略過 */ }
    return Promise.resolve(storedToken());
  }
  // 換不到新憑證：提醒重新登入（兩分鐘最多一次；虹幣存在帳號裡，重新登入就回來）
  var authWarnAt = 0;
  window.addEventListener('yw-official-auth', function () {
    if (Date.now() - authWarnAt < 120000) return; authWarnAt = Date.now();
    try { if (window.WarmthOS && window.WarmthOS.toast) window.WarmthOS.toast('這台裝置的登入過期了：到「我的 → 帳號與安全」重新登入一次就好，虹幣都還在'); } catch (e) { /* 略過 */ }
  });
  var pendingRefresh = new Map();
  function refreshToken(rejected) {
    if (!pendingRefresh.has(rejected)) {
      var job = Promise.resolve().then(async function () {
        var provider = await window.YowenID?.provider?.();
        if (provider?.refreshSessionResult) return provider.refreshSessionResult();
        var t = await provider?.refresh?.();
        return t ? { status: 'ready', token: t } : { status: 'unavailable' };
      }).catch(function () { return { status: 'unavailable' }; }).finally(function () { pendingRefresh.delete(rejected); });
      pendingRefresh.set(rejected, job);
    }
    return pendingRefresh.get(rejected);
  }
  function authProblem(status, code, message) {
    return Response.json({ error: { code: code, message: message } }, { status: status });
  }
  function sessionChanged() {
    return authProblem(409, 'session_changed', '帳號已變更，請確認目前帳號後重新送出。');
  }
  function waitForRefresh(token, signal) {
    signal.throwIfAborted();
    return new Promise(function (resolve, reject) {
      function abort() { reject(signal.reason); }
      signal.addEventListener('abort', abort, { once: true });
      refreshToken(token).then(resolve, reject).finally(function () { signal.removeEventListener('abort', abort); });
    });
  }
  function emit(name, detail) { try { window.dispatchEvent(new CustomEvent(name, { detail: detail })); } catch (e) { /* 略過 */ } }

  // 打到官方端點的請求：換上登入憑證
  // 一對一聊天的請求（body 裡有 warmth 標記）：補上「聊天長度」，以及這次要不要用虹幣（pay）
  // The official transport already supplies the charge key (turn + variant).
  // Conversation id stays in RequestInit only. It never belongs to the model payload.
  function receiptKey(meta, conv) {
    if (meta.k !== 'chat' || typeof conv !== 'string' || !conv || conv.length > 160 ||
        typeof meta.id !== 'string' || meta.id.length > 40 || !/^[\w-]+~(?:0|[1-9]\d*)$/.test(meta.id)) return null;
    return {id:meta.id, conv:conv};
  }
  function tune(init, pay, local) {
    if (!init || typeof init.body !== 'string' || init.body.indexOf('"warmth"') < 0) return init;
    try {
      var j = JSON.parse(init.body); if (!j.warmth || typeof j.warmth !== 'object') return init;
      if (local) local.key = receiptKey(j.warmth, init.ywLocalRoom);
      var L = window.YWLen; if (L && j.warmth.k === 'chat') { j.warmth.len = j.warmth.len || L.get();   // 夢境（/api/ai/design 帶 len）自己決定長度；一般聊天照聊天長度設定
      var m = pay || L.modeFor(); if (m) j.warmth.pay = m; else delete j.warmth.pay; }
      return Object.assign({}, init, { body: JSON.stringify(j) });
    } catch (e) { return init; }
  }
  // 只認網關最後一行 SSE 註解，模型輸出的字串不能當成結算。
  var quotaRevision = 0;
  function changedQuota() {
    quotaRevision++;
    state.quotaAt = 0;
  }
  function pendingSettlement() {
    changedQuota();
    emit('yw-official-settlement-pending', null);
    try { window.WarmthOS?.toast?.('費用待確認。請查看用量或交易紀錄。'); } catch {}
  }
  function reportCoins(rc, coins, revision, key) {
    // The amount can be attributed to this request, but the balance
    // becomes ambiguous if a different receipt arrived in the meantime.
    if (revision !== walletRevision) coins = null;
    if ((!rc && coins == null) || !window.YWLen?.paid) return recheckWallet();
    try {
      if (!key) window.YWLen.paid(rc, coins);
      else if (window.YWLen.paid(rc, coins, key) === false) recheckWallet();
    } catch { recheckWallet(); }
  }
  function watchSettlement(r, account, revision, key) {
    var mode = r.headers.get('x-warmth-settle');
    if (mode === 'pending') { pendingSettlement(); return r; }
    var coins = r.headers.get('x-warmth-rc') != null;
    if (!coins && !mode) return r;
    changedQuota();
    if (!/event-stream/i.test(r.headers.get('content-type') || '')) {
      if (coins) {
        var cost = r.headers.get('x-warmth-rc'), left = r.headers.get('x-warmth-coins');
        if (!/^\d+$/.test(cost) || !Number.isSafeInteger(+cost)) pendingSettlement();
        else reportCoins(+cost, /^\d+$/.test(left) && Number.isSafeInteger(+left) ? +left : null, revision, key);
      }
      return r;
    }
    if (!r.body || !window.TransformStream) { pendingSettlement(); return r; }
    var finished = false;
    function current() { return ownsPage() && owner === checkAccount() && sameSession(account, storedAuth()); }
    var usage = state.usage, owner = quotaOwner, dec = new TextDecoder(), tail = '';
    var held = r.headers.get(coins ? 'x-warmth-rc' : 'x-warmth-cost');
    var ts = new TransformStream({
      transform: function (chunk, ctl) {
        ctl.enqueue(chunk);
        tail = (tail + dec.decode(chunk, { stream: true })).slice(-200);
      },
      flush: function () {
        finished = true;
        if (!current()) return;
        changedQuota();
        var line = (tail + dec.decode()).trimEnd().split('\n').pop();
        if (line === ': warmth-pending') return pendingSettlement();
        var m = coins ? /^: warmth-rc (\d+)(?: (\d+))?$/.exec(line) : /^: warmth-pts (\d+) (\d+) (day|pack)$/.exec(line);
        // 沒有完整的尾段或總額對不上，不能拿預扣值推算餘額。
        if (!m || !/^\d+$/.test(held || '') || !Number.isSafeInteger(+held) ||
            !Number.isSafeInteger(+m[1]) || (m[2] != null && !Number.isSafeInteger(+m[2])) ||
            (coins ? +m[1] > +held : +m[1] + +m[2] !== +held)) return pendingSettlement();
        // 並行回覆可能逆序結束。舊串流不能把另一筆交易的預扣改成自己的實扣。
        if (usage !== state.usage) {
          if (coins) {
            // Keep the local per-request record, never apply an older balance.
            if (key) window.YWLen?.recordCharge?.(+m[1], key);
            recheckWallet();
          }
          return;
        }
        if (coins) {
          reportCoins(+m[1], m[2] == null ? null : +m[2], revision, key);
        } else if (usage) {
          usage.cost = +m[1]; usage.src = m[3];
          if (usage.src === 'day') usage.used = Math.max(0, usage.used - +m[2]);
          else if (usage.pack != null) usage.pack += +m[2];
          if (state.quota?.used && usage.src === 'day') state.quota.used[usage.cat] = usage.used;
          if (state.quota && usage.src === 'pack' && usage.pack != null) state.quota.pack = usage.pack;
          emit('yw-official-usage', usage);
        }
      }
    });
    // No flush on upstream failure or reader cancellation. Observe the
    // pipe itself without cloning or draining the caller's stream.
    r.body.pipeTo(ts.writable).catch(function () {
      if (!finished && current()) pendingSettlement();
    });
    return new Response(ts.readable, { status: r.status, statusText: r.statusText, headers: r.headers });
  }
  // 官方語音：App 用佔位金鑰 warmth-official 打 ElevenLabs 時，改送到官方後端（真正的金鑰在後端），身分照樣補上登入憑證
  var EL = 'https://api.elevenlabs.io/';
  // Create the receipt once per logical request, before the provider queue
  // can retry a rate limit or the gateway has to refresh authentication.
  function voiceHeaders(key) {
    if (key !== 'warmth-official' || !state.ready?.voiceReceipts || !window.crypto?.randomUUID) return {};
    return { 'x-warmth-voice-id': window.crypto.randomUUID() };
  }
  function elOfficial(input, init) {
    if (typeof input !== 'string' || input.indexOf(EL) !== 0 || !init || !init.headers) return null;
    var h = new Headers(init.headers);
    if (h.get('xi-api-key') !== 'warmth-official' || !BASE) return null;
    h['delete']('xi-api-key');
    if (!h.has('x-warmth-voice-id')) {
      const id = voiceHeaders('warmth-official')['x-warmth-voice-id'];
      if (id) h.set('x-warmth-voice-id', id);
    }
    return { url: BASE + '/el/' + input.slice(EL.length), init: Object.assign({}, init, { headers: h }) };
  }
  // 官方語音失敗（虹幣不夠、沒登入、後端暫時連不上）：不要讓角色的語音默默消失，提示一次，這句改用裝置的聲音
  var vfAt = 0, vfLast = '';
  function voiceFail(code, reason) {
    const kind = reason || String(code);
    if (vfLast === kind && Date.now() - vfAt < 60000) return;
    vfAt = Date.now(); vfLast = kind;
    const detail = {
      voice_duplicate:'這句語音已送出，沒有再次扣款。',
      voice_pending:'語音交易待確認，請先查看錢包明細。',
      voice_quota:'今天的官方語音字數已用完。',
      cap:'已達每日虹幣上限。',
      voice_timeout:'語音逾時，已依原交易退回。',
      voice_returned:'語音生成失敗，已依原交易退回。'
    };
    const msg = detail[reason] || (code === 402 ? '目前餘額無法支付這句官方語音。' :
      code === 401 || code === 403 ? '登入後才能用官方語音。' :
      code === 429 ? '語音請求過於頻繁。' : '官方語音暫時無法使用。');
    try { window.WarmthOS?.toast?.(msg + '先用裝置的聲音朗讀。'); } catch {}
  }
  function watchVoice(r, account, revision) {
    changedQuota();
    if (!r.ok || !r.body) return r;
    const coins = Number(r.headers.get('x-warmth-voice-coins') || NaN);
    const rc = Number(r.headers.get('x-warmth-voice-rc'));
    // F2：記下這次之後官方語音今天還剩幾個字和一句的價格（只在記憶體，換帳號、過了台北日就不算）：深夜故事播放前照實顯示
    const vLeft = r.headers.get('x-warmth-voice-left');
    if (vLeft != null && vLeft !== '' && Number.isSafeInteger(Number(vLeft)) && Number(vLeft) >= 0) state.voiceSeen = { left: Number(vLeft), rc: Number.isSafeInteger(rc) && rc > 0 ? rc : null, day: tpDay(), uid: storedAuth().userId || '' };
    const current = () => ownsPage() && sameSession(account,storedAuth());
    const reader = r.body.getReader();
    let stopped = false, bytes = 0;
    // Do not record a payment in the local history at HTTP 200. The server
    // closes the stream only after the terminal ledger transition succeeded.
    const output = new ReadableStream({
      async pull(controller) {
        try {
          const chunk = await reader.read();
          if (stopped) return;
          if (!current()) {
            stopped = true;
            reader.cancel().catch(()=>{});
            controller.error(new DOMException('帳號已變更', 'AbortError'));
            return;
          }
          if (!chunk.done) {
            bytes += chunk.value.byteLength;
            controller.enqueue(chunk.value);
            return;
          }
          stopped = true; changedQuota();
          if (bytes && Number.isSafeInteger(rc) && rc>0) {
            reportCoins(rc, Number.isSafeInteger(coins) && coins >= 0 ? coins : null, revision);
          }
          controller.close();
        } catch (e) {
          if (stopped) return;
          stopped = true;
          if (current()) {
            changedQuota();
            emit('yw-official-settlement-pending', {kind:'voice'});
            try { window.WarmthOS?.toast?.('語音已中斷，請在錢包明細確認是否退回。'); } catch {}
          }
          controller.error(e);
        }
      },
      cancel(reason) {
        stopped = true;
        if (current()) changedQuota();
        return reader.cancel(reason);
      }
    });
    return new Response(output,{status:r.status,statusText:r.statusText,headers:r.headers});
  }
  function tpDay() { return new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10); }   // 官方語音的每日字數按台北日算
  function voiceLeft() { const v = state.voiceSeen; return v && v.day === tpDay() && v.uid === (storedAuth().userId || '') ? { left: v.left, rc: v.rc } : null; }
  function voiceOn() { return !!(BASE && storedToken() && state.ready && state.ready.voice); }   // 官方語音：每句扣虹幣；自己填了金鑰的人優先用自己的
  // 第三方 AI 資料分享同意（Apple 5.1.2(i)、Google Play AI 政策）：第一次把聊天送到官方對話服務前問一次，同意存在本機；不同意就不送出去
  var CK = 'warmth.ai.consent.v1', askP = null;
  function consented() { if (!window.__YW_STORE_BUILD__) return true; try { return localStorage.getItem(CK) === '1'; } catch (e) { return false; } }
  function askConsent() {
    if (askP) return askP;
    askP = new Promise(function (res) {
      var d = document, w = d.createElement('div'), previousFocus = d.activeElement;
      w.setAttribute('aria-label', '官方對話服務資料使用');
      w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true');
      w.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:20px;font-family:-apple-system,system-ui,"PingFang TC","Noto Sans TC",sans-serif';
      w.innerHTML = '<div style="max-width:360px;width:100%;background:#fff;color:#222;border-radius:18px;padding:22px 20px;box-shadow:0 12px 40px rgba(0,0,0,.35);line-height:1.6;font-size:14px">'
        + '<div style="font-size:17px;font-weight:700;margin-bottom:8px">先跟你說一聲</div>'
        + '<div>角色的回覆是由 AI 產生的。你傳的訊息、角色的設定、最近的聊天內容（以及你傳的圖片），會送到<b>餘溫官方對話服務</b>，再交給第三方 AI 模型供應商處理後產生回覆。</div>'
        + '<div style="margin-top:8px;color:#555">餘溫不會拿你的聊天內容來訓練模型，也不會賣給別人；細節見「帳號與安全」最下面的隱私權政策。不要在聊天裡輸入身分證字號、銀行卡或密碼。</div>'
        + '<div style="display:flex;gap:10px;margin-top:16px"><button data-n style="flex:1;padding:11px;border-radius:12px;border:1px solid #ccc;background:#f4f4f4;font-size:15px">不同意</button><button data-y style="flex:1;padding:11px;border-radius:12px;border:0;background:#222;color:#fff;font-size:15px;font-weight:600">同意並繼續</button></div></div>';
      function done(v) { try { if (v) localStorage.setItem(CK, '1'); } catch (e) { /* 略過 */ } if (w.parentNode) w.parentNode.removeChild(w); if (previousFocus?.isConnected) previousFocus.focus(); askP = null; res(v); }
      w.querySelector('[data-y]').onclick = function () { done(true); };
      w.querySelector('[data-n]').onclick = function () { done(false); };
      w.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') { event.preventDefault(); done(false); }
        if (event.key === 'Tab') {
          var buttons = w.querySelectorAll('button'), first = buttons[0], last = buttons[buttons.length - 1];
          if (event.shiftKey && d.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && d.activeElement === last) { event.preventDefault(); first.focus(); }
        }
      });
      (d.body || d.documentElement).appendChild(w);
      w.querySelector('[data-n]').focus();
    });
    return askP;
  }
  window.fetch = function (input, init) {
    var elo = elOfficial(input, init);
    if (elo) { input = elo.url; init = elo.init; }
    var url;
    try { url = new URL(typeof input === 'string' ? input : input.url || input.href, location.href); }
    catch { return nativeFetch(input, init); }
    if (!is(url.href)) return nativeFetch(input, init);
    checkAccount();
    var account = storedAuth(), opened = requestEpoch;
    var method = String(init?.method || input?.method || 'GET').toUpperCase();
    if (method === 'POST' && /\/chat\/completions\/?$/.test(url.pathname) && !consented()) {
      return askConsent().then(function (ok) {
        if (ok) return officialFetch(input, init, url.href, account, opened);
        return new Response(JSON.stringify({ error: { code: 'consent', message: '已取消傳送這次聊天。' } }), { status: 403, headers: { 'content-type': 'application/json' } });
      });
    }
    return officialFetch(input, init, url.href, account, opened);
  };
  var requestEpoch = 0;
  function ownsPage() { return window.YWIdn?.isCurrent?.()!==false; }
  async function officialFetch(input, init, url, account, opened) {
    // Token lookup, 401 refresh and confirmation may all finish after
    // navigation. Do not start or replay a request from an earlier visit,
    // even if the same document has returned from the back-forward cache.
    function checkVisit(signal) {
      if (pageAway || opened !== requestEpoch) throw new DOMException('Page closed','AbortError');
      if (signal?.aborted) throw signal.reason || new DOMException('Request cancelled','AbortError');
    }
    checkVisit(init?.signal || input?.signal);
    if (!ownsPage()) return sessionChanged();
    return token().then(function (t) {
      var current = storedAuth();
      if (!sameSession(account, current) || (current.token && current.token !== t)) return sessionChanged();
      var local = {}, initial = tune(init, null, local), refreshed = false, sentRevision;
      async function send(ini) {
        checkVisit(ini?.signal || input?.signal);
        var latest = storedAuth();
        if (!ownsPage() || !sameSession(account, latest)) return sessionChanged();
        if (latest.token) t = latest.token;
        var request = new Request(input, ini);
        if (t) request.headers.set('authorization', 'Bearer ' + t); else request.headers.delete('authorization');
        if (APIKEY) request.headers.set('apikey', APIKEY);
        // 保留原始請求的一份可重送內容，同一句的長度、付款選擇及請求編號沿用原值。
        var replayable = !(typeof ReadableStream !== 'undefined' && ini?.body instanceof ReadableStream);
        try {
          sentRevision = walletRevision;
          var response = await nativeFetch(replayable && request.body ? request.clone() : request);
          if (response.status !== 401 || !t || !replayable) return response;
          checkVisit(request.signal);
          if (refreshed) return authProblem(503, 'gateway_auth', '官方服務未接受更新後的登入憑證，請稍後再試。');
          refreshed = true;
          var now = storedAuth();
          if (!sameSession(account, now)) return sessionChanged();
          var result = now.token && now.token !== t ? { status: 'ready', token: now.token, userId: now.userId } : await waitForRefresh(t, request.signal);
          checkVisit(request.signal);
          now = storedAuth();
          if (result.status === 'expired' && (!now.token || sameSession(account, now))) {
            emit('yw-official-auth', { path: url });
            return response;
          }
          if (!sameSession(account, now) || (account.userId && result.userId && account.userId !== result.userId)) return sessionChanged();
          if (result.status !== 'ready' || !result.token || result.token === t) {
            return authProblem(503, 'auth_unavailable', '登入服務暫時無法更新憑證，請稍後再試。');
          }
          // 舊版供應者可能只回傳字串，這時用已保存的帳號與新憑證核對身分。
          if (!account.userId || (!result.userId && now.token !== result.token)) return sessionChanged();
          t = result.token;
          request.headers.set('authorization', 'Bearer ' + t);
          var retry = await nativeFetch(request);
          return retry.status === 401 ? authProblem(503, 'gateway_auth', '官方服務未接受更新後的登入憑證，請稍後再試。') : retry;
        } finally {
          if (request.body && !request.bodyUsed) request.body.cancel().catch(function () {});
        }
      }
      function handle(r, again) {
        if (!ownsPage() || (!sameSession(account, storedAuth()) && r.status !== 401)) {
          r.body?.cancel().catch(()=>{});
          return sessionChanged();
        }
        if (r.headers.has('x-warmth-voice-error')) return r;
        var vc = r.headers.get('x-warmth-voice-coins');
        if (vc != null && vc !== '') return watchVoice(r, account, sentRevision);
        var used = r.headers.get('x-warmth-used');
        if (used != null) {
          changedQuota();
          var pk = r.headers.get('x-warmth-pack');
          state.usage = { cat: r.headers.get('x-warmth-cat'), used: +used, limit: +r.headers.get('x-warmth-limit'), cost: +r.headers.get('x-warmth-cost'), src: r.headers.get('x-warmth-src') || 'day', pack: pk == null ? null : +pk, at: Date.now() };
          var fallback = r.headers.get('x-warmth-fallback');
          if (fallback && (state.usage.cat === 'chat' || state.usage.cat === 'adv')) {
            state.usage.fallback = fallback;
            if (window.WarmthOS && window.WarmthOS.toast) window.WarmthOS.toast(fallback === 'basic' ? '這次進階模型無法使用，已切換為一般模型。' : '這次回覆使用備援模型。');
          }
          if (state.quota && state.usage.pack != null) state.quota.pack = state.usage.pack;
          if (state.quota && state.quota.used) state.quota.used[state.usage.cat] = state.usage.used;
          emit('yw-official-usage', state.usage);
        }
        // A paid workflow already has a single-node approval. Never prompt or replay it as chat.
        if (typeof initial?.body === 'string' && initial.body.includes('flow-paid')) {
          try { if (JSON.parse(initial.body)?.warmth?.k === 'flow-paid') return r; } catch {}
        }
        if (r.status !== 402) return watchSettlement(r, account, sentRevision, local.key);
        return r.clone().json().then(function (j) {
          var offer = j && j.warmth && j.warmth.pay;
          // 免費額度用完、但可以用虹幣：問使用者；同意就把同一句帶著 pay 重送一次，聊天不中斷
          if (offer && !again && window.YWLen && typeof init === 'object' && init && typeof init.body === 'string' && (j.error && (j.error.code === 'quota' || j.error.code === 'coins'))) {
            var signal = init.signal || input?.signal;
            checkVisit(signal);
            if (!ownsPage() || !sameSession(account, storedAuth())) return sessionChanged();
            var length;
            try {
              var intent = JSON.parse(initial.body)?.warmth;
              if (!intent || intent.k !== 'chat') return r;
              length = intent.len;
            } catch { return r; }
            emit('yw-official-quota', j.warmth);
            return window.YWLen.ask(offer, {signal:signal, len:length}).then(function (choice) {
              checkVisit(signal);
              if (!ownsPage() || !sameSession(account, storedAuth())) return sessionChanged();
              if (!choice) return r;
              return send(tune(initial, 'once')).then(function (r2) { return handle(r2, true); });
            });
          }
          outOfQuota(j);
          return r;
        }, function () { return r; });
      }
      return send(initial).then(function (r) { return handle(r, false); });
    });
  }
  function outOfQuota(j) {
    var msg = (j && j.error && j.error.message) || '今天的對話額度用完了';
    emit('yw-official-quota', j && j.warmth);
    var cat = j && j.warmth && j.warmth.cat;
    if (cat && cat !== 'chat' && cat !== 'adv') return;          // 背景工作（記憶整理、社交生成…）撞到上限：安靜跳過，不打擾
    if (Date.now() - state.warnedAt < 60000) return;            // 背景工作也可能一直撞上限：一分鐘只提醒一次
    state.warnedAt = Date.now();
    try { if (window.WarmthOS && window.WarmthOS.toast) window.WarmthOS.toast(msg); } catch (e) { /* 略過 */ }
  }

  async function api(path, opt) {
    if (!BASE) throw new Error('沒有設定後端');
    const account = checkAccount();
    opt = opt || {};
    const r = await window.fetch(BASE + path, {
      method: opt.body ? 'POST' : 'GET',
      headers: Object.assign({ 'content-type': 'application/json' }, opt.headers || {}),
      body: opt.body ? JSON.stringify(opt.body) : undefined,
      signal: opt.signal
    });
    const j = await r.json().catch(()=>null);
    // The response headers may have arrived before an account switch.
    if (!ownsPage() || account !== checkAccount()) throw new Error('帳號已變更，請重新查詢。');
    if (!r.ok) {
      const e = new Error((j && (j.error && j.error.message || j.error)) || ('後端回應錯誤（' + r.status + '）'));
      e.status = r.status;
      if (j?.code || j?.error?.code) e.code = j.code || j.error.code;
      if (j) e.data = j;
      throw e;
    }
    if (j == null && r.status!==204) throw new Error('後端未傳回完整資料，請稍後核對。');
    return j;
  }
  let walletReads = new Map();
  let walletRevision = 0;
  // A read started before a receipt must never service a new query.
  // Leave the original promise to its caller, which guards its own view.
  function newWalletRevision() {
    changedQuota();
    ++walletRevision;
    walletReads = new Map();
  }
  for (const event of ['yw-len-paid','yw-official-settlement-pending','yw-official-wallet-updated'])
    window.addEventListener(event, newWalletRevision);
  // The order list is not a balance snapshot. A confirmed order may
  // invalidate one, but its response must not supply a new total.
  function recheckWallet() {
    emit('yw-official-wallet-updated', null);
  }
  // A response can be lost *after* a commit. Keep only the random
  // confirmation ID in this tab, scoped by origin, account and product.
  // This is a lookup key, not a secret or a replacement for server auth.
  // A reload or reconnect never triggers a write.
  const pendingSpends = new Map();
  const confirmationID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  async function confirmationSlot(owner, key) {
    if (!owner.userId) return '';
    try {
      const bytes = new TextEncoder().encode(JSON.stringify([BASE, owner.userId, key]));
      const digest = await window.crypto.subtle.digest('SHA-256', bytes);
      return 'yw.wallet.pending.v1.' + Array.from(new Uint8Array(digest),
        n => n.toString(16).padStart(2, '0')).join('');
    } catch { return ''; } // Storage and Web Crypto can be restricted independently.
  }
  function newConfirmation() {
    try {
      if (window.crypto.randomUUID) return window.crypto.randomUUID();
      const bytes = window.crypto.getRandomValues(new Uint8Array(16));
      bytes[6] = (bytes[6] & 15) | 64;
      bytes[8] = (bytes[8] & 63) | 128;
      return Array.from(bytes, (n,i) => ([4,6,8,10].includes(i) ? '-' : '') + n.toString(16).padStart(2,'0')).join('');
    } catch { throw new Error('無法建立安全的確認編號，請更新瀏覽器。'); }
  }
  function spend(kind, sku, expected) {
    return confirmCoins('/spend', kind, sku, expected);
  }
  function buyQpack(sku, ref) {
    return confirmCoins('/qpack/buy', 'qpack', sku, undefined, ref);
  }
  function confirmCoins(path, kind, sku, expected, ref) {
    const owner = checkAccount();
    if (!ownsPage() || !storedToken()) return Promise.reject(new Error('請登入後重新核對。'));
    if (typeof kind !== 'string' || typeof sku !== 'string' || !kind || !sku ||
        (expected !== undefined && (!Number.isSafeInteger(expected) || expected < 1)))
      return Promise.reject(new Error('請重新核對費率。'));
    const isPack = path === '/qpack/buy';
    // Legacy callers supply a dialog ID. New dialogs use a secure UUID.
    const packID = /^[a-zA-Z0-9_-]{1,40}$/;
    if (ref !== undefined && (typeof ref !== 'string' || !packID.test(ref)))
      return Promise.reject(new Error('確認編號有誤，請重新核對。'));
    const key = JSON.stringify([path, kind, sku]);
    let entry = pendingSpends.get(key);
    if (entry?.owner !== owner) entry = null;
    if (entry?.task) {
      if (entry.expected !== expected) return Promise.reject(new Error('上一筆尚在確認中。'));
      return entry.task;
    }
    if (!entry) {
      entry = { owner };
      pendingSpends.set(key, entry);
    }
    entry.expected = expected;
    const clear = () => {
      if (pendingSpends.get(key) === entry) pendingSpends.delete(key);
      try {
        if (entry.slot && sessionStorage.getItem(entry.slot) === entry.ref) sessionStorage.removeItem(entry.slot);
      } catch { /* private browsing */ }
    };
    async function confirm() {
      if (!entry.ref) {
        entry.slot = await confirmationSlot(owner, key);
        if (!ownsPage() || owner !== checkAccount() || pendingSpends.get(key) !== entry)
          throw new Error('帳號已變更，請重新核對。');
        try {
          const saved = entry.slot && sessionStorage.getItem(entry.slot);
          if (saved && (isPack ? packID : confirmationID).test(saved)) {
            entry.ref = saved;
            entry.unknown = true;
          }
        } catch { /* keep this attempt in memory */ }
        if (!entry.ref) entry.ref = ref || newConfirmation();
      }
      try { if (entry.slot) sessionStorage.setItem(entry.slot, entry.ref); } catch { /* in-memory only */ }
      const body = isPack ? { sku, ref: entry.ref } : { kind, sku, ref: entry.ref, expected };
      return walletWrite(path, { body });
    }
    const task = confirm().then(r => { clear(); return r; }, error => {
      // A definite refusal ends a fresh attempt. A refusal after a
      // disconnect does not prove the first attempt never committed.
      if (!entry.ref || (error?.status >= 400 && error.status < 500 && error.status !== 408 && !entry.unknown)) clear();
      else entry.unknown = true;
      throw error;
    }).finally(() => { if (entry.task === task) entry.task = null; });
    entry.task = task;
    return task;
  }
  async function walletWrite(path, options) {
    const account = checkAccount(), revision = walletRevision;
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 30000);
    let result;
    try {
      result = await api(path, { ...options, signal: stop.signal });
      if (stop.signal.aborted || result?.ok !== true ||
          (path === '/spend' && (!result.code || !Number.isSafeInteger(result.coins) || result.coins < 0)) ||
          (path === '/qpack/buy' && (result.sku !== options.body.sku || typeof result.dup !== 'boolean' ||
            !Number.isSafeInteger(result.n) || result.n < 1 || !Number.isSafeInteger(result.pack) || result.pack < 0 ||
            !Number.isSafeInteger(result.coins) || result.coins < 0)))
        throw new Error('尚未確認交易結果，請先核對明細。');
    } catch (error) {
      // A transport failure is not a rejection by the ledger. Never retry
      // the write here, or imply that the previous balance still holds.
      if (ownsPage() && account === checkAccount() &&
          (!error?.status || error.status >= 500 || error.status === 408)) {
        changedQuota();
        emit('yw-official-settlement-pending', null);
        throw new Error('交易結果未確認，請先核對明細。');
      }
      throw error;
    } finally { clearTimeout(timer); }
    if (!ownsPage() || account !== checkAccount()) throw new Error('帳號已變更，請重新查詢。');
    changedQuota();
    // A concurrent receipt makes the order of the two balances unknown.
    // Ask visible views to read again. Never treat a reward as chat usage.
    const amount = result.coins;
    if (revision === walletRevision && Number.isSafeInteger(amount) && amount >= 0)
      emit('yw-official-wallet-updated', { coins: amount });
    else recheckWallet();
    return result;
  }
  // One batch per receipt. A balance-only view gets only its fields,
  // even if it joins a statement or the server predates the summary.
  function wallet(n,options) {
    const summary=options?.summary===true, today=options?.today===true;
    const limit=summary ? 0 : Math.min(200,Math.max(40,Math.floor(Number(n) || 40)));
    const owner=checkAccount();
    const old=walletReads.get(limit);
    if (old && old.owner===owner) {
      if (today) old.today=true;
      return old.request;
    }
    function project(w) {
      if (!summary) return w.tx.length>limit ? { ...w, tx:w.tx.slice(0,limit) } : w;
      return {coins:w.coins,paid:w.paid,bonus:w.bonus,daily:w.daily,dailyDay:w.dailyDay,
        ...('rcToday' in w ? {rcToday:w.rcToday} : {})};
    }
    const revision = walletRevision;
    // One microtask lets a statement requested by the same receipt
    // serve its smaller balance views even if they were requested first.
    // Each receipt owns a separate batch. Larger reads never depend on
    // smaller ones, and no view receives more rows than it requested.
    const batch = walletReads;
    const request = Promise.resolve().then(async () => {
      const verify = () => {
        if (!ownsPage() || owner!==checkAccount()) throw new Error('帳號已變更，請重新查詢。');
      };
      verify();
      let covering, size=limit;
      for (const [count,entry] of batch) if (count>size && entry.owner===owner) {
        covering=entry.request;
        size=count;
      }
      if (covering) {
        const w=await covering;
        verify();
        return summary ? project(w) : { ...w, tx:w.tx.slice(0,limit) };
      }
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),20000);
      try {
        const query=summary?'summary=1':'limit='+limit;
        const counter=Array.from(batch.values()).some(item=>item.owner===owner && item.today);
        const w=await api('/wallet?'+query+(counter?'&today=1':''),{signal:controller.signal});
        verify();
        if (controller.signal.aborted) throw new Error();
        const split=summary && Number.isSafeInteger(w?.paid) && w.paid>=0 &&
          Number.isSafeInteger(w.bonus) && w.bonus>=0 && w.bonus+w.paid===w.coins;
        if (!Number.isSafeInteger(w?.coins) || w.coins<0 || (!split && !Array.isArray(w.tx)))
          throw new Error('錢包資料不完整，請稍後重新核對。');
        if (!summary && revision===walletRevision) shareNeed(w.welcome);
        return project(w);
      } catch(error) {
        if (controller.signal.aborted) throw new Error('核對錢包逾時，請稍後重試。');
        throw error;
      } finally { clearTimeout(timer); }
    }).finally(()=>{
      if (batch.get(limit)?.request===request) batch.delete(limit);
    });
    batch.set(limit,{owner,request,today});
    return request;
  }
  wallet.supportsSummary=true;
  // 這台裝置的代碼（和雲端存檔共用 warmth.cloud.dev，所有身分、所有帳號共用）：新人禮、每日任務領取時帶上，
  // 後端用它（只存雜湊）限制同一台裝置開小帳號一直領。隨機產生，不含任何個人資料。
  function shareNeed(g) { try { if (g && g.shares != null && window.YWShare) window.YWShare.setNeed(g.shares); } catch (e) {} }
  function devHeader() {
    try {
      var d = null; try { d = JSON.parse(localStorage.getItem('warmth.cloud.dev') || 'null'); } catch (e) {}
      if (!d || !d.id) {
        var u = navigator.userAgent, ipad = /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1);
        var os = /iPhone/.test(u) ? 'iPhone' : ipad ? 'iPad' : /Android/.test(u) ? 'Android' : /Macintosh/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : /Linux/.test(u) ? 'Linux' : 'Web';
        var br = /Edg\//.test(u) ? 'Edge' : /CriOS|Chrome\//.test(u) ? 'Chrome' : /FxiOS|Firefox\//.test(u) ? 'Firefox' : /Safari\//.test(u) ? 'Safari' : '';
        var a = new Uint8Array(8); crypto.getRandomValues(a);
        d = { id: Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''), name: br ? os + ' · ' + br : os };
        localStorage.setItem('warmth.cloud.dev', JSON.stringify(d));
      }
      return /^[0-9a-f]{12,64}$/.test(String(d.id)) ? { 'x-warmth-device': String(d.id) } : {};
    } catch (e) { return {}; }
  }
  var statusPending = null, statusAt = 0, lastHealth = null;
  var pageAway = false, leavingBoot = false, probeOnReturn = false, serviceEpoch = 0;
  function reportStatus(result) {
    state.ready = result.ready ? result : null;
    statusAt = Date.now();
    lastHealth = {
      at: statusAt, ready: result.ready === true, problem: result.problem || '',
      status: Number.isInteger(result.status) ? result.status : null,
      voice: typeof result.voice === 'boolean' ? result.voice : null
    };
    if (state.ready && Array.isArray(result.cores)) emit('yw-official-models', null);
    return result;
  }
  function disconnected() { return { ready: false, problem: 'network', down: true }; }
  function invalidateStatus() {
    // Release every waiter, including a room joining the startup check.
    // A browser may ignore abort while decoding an old response body.
    ++serviceEpoch;
    if (!statusPending && !lastHealth) return;
    probeOnReturn = true;
    if (statusPending) statusPending.stop(disconnected());
    else reportStatus(disconnected());
  }
  function resumeStatus() {
    if (!probeOnReturn || pageAway || leavingBoot || document.hidden || navigator.onLine === false || localLesson()) return;
    // This is the public GET only. Never replay a generation or a write.
    status();
  }
  window.addEventListener('offline', invalidateStatus);
  window.addEventListener('online', resumeStatus);
  window.addEventListener('pagehide', function () { pageAway = true; requestEpoch++; invalidateStatus(); });
  window.addEventListener('pageshow', function () { pageAway = false; resumeStatus(); });
  document.addEventListener('visibilitychange', resumeStatus);

  function status(force) {
    if (!BASE) return Promise.resolve({ ready: false, missing: true, problem: 'config' });
    if (pageAway || (leavingBoot && !force)) return Promise.resolve(disconnected());
    if (statusPending) return statusPending.promise;
    // Connectivity is advisory. A manual recheck can still reach a local
    // service when the browser thinks it is offline.
    if (!force && navigator.onLine === false) {
      probeOnReturn = true;
      return Promise.resolve(reportStatus(disconnected()));
    }
    if (!force && state.ready && Date.now() - statusAt < 30000) return Promise.resolve(state.ready);
    probeOnReturn = false;
    var controller = new AbortController(), resolve;
    var probe = { promise: new Promise(function (done) { resolve = done; }), stop: stop };
    statusPending = probe;
    var timer = setTimeout(function () { stop({ ready: false, problem: 'timeout', down: true }); }, 12000);
    function finish(result) {
      if (statusPending !== probe) return;
      statusPending = null;
      clearTimeout(timer);
      resolve(reportStatus(result));
    }
    function stop(result) {
      if (statusPending !== probe) return;
      finish(result);
      controller.abort();
    }
    // Even starting a fetch can fail during document teardown. Attach a
    // rejection handler before exposing the request to any other caller.
    async function read() {
      var r = await nativeFetch(BASE, { headers: APIKEY ? { apikey: APIKEY } : {}, signal: controller.signal, cache: 'no-store' });
      if (!r.ok) {
        var code = r.status, problem = code === 404 ? 'missing' : code === 401 || code === 403 ? 'access' :
          code === 429 ? 'rate' : code === 408 || code === 504 ? 'timeout' : 'unavailable';
        return { ready: false, status: code, problem: problem, missing: code === 404, down: true };
      }
      var body = await r.json().catch(function () { return null; });
      if (!body || typeof body.ready !== 'boolean' || body.ok === false) return { ready: false, status: r.status, problem: 'invalid', down: true };
      return body;
    }
    read().then(finish, function () { finish(disconnected()); });
    return probe.promise;
  }
  function statusMessage(result) {
    if (!result || result.ready) return '';
    var messages = {
      config: '這個網站尚未設定官方對話服務。',
      missing: '找不到官方對話服務的端點。',
      access: 'Gateway 拒絕了服務狀態查詢，請檢查官方端點的存取設定。',
      rate: '服務狀態查詢過於頻繁，請稍後再試。',
      timeout: '官方對話服務查詢逾時。',
      unavailable: '官方對話服務暫時無法使用。',
      invalid: '官方對話服務傳回無法辨識的狀態。',
      network: '目前無法連到官方對話服務。'
    };
    var message = messages[result.problem] || '官方對話服務已連線，模型尚未就緒。';
    return result.status >= 400 ? message + '（HTTP ' + result.status + '）' : message;
  }
  var quotaOwner = storedAuth(), quotaRequest = null, verifiedAt = 0;
  function checkAccount() {
    var current = storedAuth();
    if (!sameSession(quotaOwner, current)) {
      quotaOwner = current;
      if (quotaRequest) quotaRequest.stop('帳號已變更，請重新查詢額度。');
      newWalletRevision();
      pendingSpends.clear();
      state.quota = state.usage = state.tip = null;
      state.quotaAt = state.warnedAt = 0;
      emit('yw-official-account', null);
    }
    return quotaOwner;
  }
  // A pass can end before the base membership. Refresh the effective plan
  // instead of guessing its permissions from the old pass or tier name.
  function validUntil(q, checked) {
    var expires = q.via === 'pass' ? q.passUntil : q.tierUntil;
    return Math.min(checked + 86400000, Number(q.reset ?? Infinity), Number(expires ?? Infinity));
  }
  function membership() {
    if (!ownsPage()) return {};
    var owner = checkAccount();
    if (state.quota && !(validUntil(state.quota, verifiedAt) > Date.now())) return {};
    if (state.quota) return { tier: state.quota.tier || '', ownApi: state.quota.limits.ownApi === true };
    if (owner.userId) {
      try {
        var saved = JSON.parse(localStorage.getItem('warmth.membership.v1'));
        if (saved?.userId === owner.userId && Number.isFinite(saved.validUntil) && saved.validUntil > Date.now()) return saved;
      } catch { /* 離線紀錄無法讀取 */ }
    }
    return {};
  }
  document.addEventListener('yowen:authenticated', checkAccount);
  document.addEventListener('yowen:logout', checkAccount);
  // A single foreground read owns both the response and the right to
  // publish a membership. Body parsing may outlive network cancellation.
  function interruptQuota() {
    if (quotaRequest) quotaRequest.stop('已中止本次額度查詢，請重新核對。');
  }
  window.addEventListener('pagehide', interruptQuota);
  window.addEventListener('offline', interruptQuota);
  document.addEventListener('yw:owner-leaving', interruptQuota);
  document.addEventListener('yw:writer-paused', interruptQuota);
  function quota(force) {
    var owner = checkAccount();
    if (pageAway || !ownsPage()) return Promise.reject(new Error('帳號已變更，請重新查詢額度。'));
    if (!force && state.quotaAt && state.quota && validUntil(state.quota, verifiedAt) > Date.now() && Date.now() - state.quotaAt < 30000)
      return Promise.resolve(state.quota);
    if (quotaRequest) return quotaRequest.promise;
    var controller = new AbortController(), resolve, reject;
    var read = quotaRequest = {
      promise: new Promise(function (yes, no) { resolve = yes; reject = no; }),
      stop: function (message) {
        if (!release()) return;
        reject(new Error(message));
        controller.abort();
      }
    };
    // Keep this listener for the pending read only. Do not ask to stay
    // or touch generations, purchases and their settlement receipts.
    window.addEventListener('beforeunload', interruptQuota, {once:true});
    var timer = setTimeout(function () { read.stop('額度查詢逾時，請重新核對。'); }, 15000);
    function release() {
      if (quotaRequest !== read) return false;
      quotaRequest = null;
      window.removeEventListener?.('beforeunload', interruptQuota);
      if (timer != null) clearTimeout(timer);
      return true;
    }
    // A newer reservation or receipt can arrive while JSON is being
    // parsed. All callers share at most one fresh GET and the original
    // timeout. Never retry the operation that changed the balance.
    async function verify(retried) {
      var revision = quotaRevision;
      var q = await api('/quota', {signal:controller.signal});
      if (quotaRequest !== read) return;
      if (!q || !Number.isFinite(q.limits?.chat) || !q.used || typeof q.used !== 'object' || Array.isArray(q.used)) throw new Error('官方服務傳回的額度不完整。');
      if (owner !== checkAccount() || !ownsPage()) throw new Error('帳號已變更，請重新查詢額度。');
      if (revision !== quotaRevision) {
        if (!retried) return verify(true);
        throw new Error('額度已更新，請重新核對。');
      }
      var now = Date.now(), until = validUntil(q, now);
      if (!(until > now)) throw new Error('額度週期已變更，請重新整理。');
      if (!release()) return;
      state.quota = q;
      verifiedAt = state.quotaAt = now;
      if (owner.userId) {
        try {
          localStorage.setItem('warmth.membership.v1', JSON.stringify({
            userId: owner.userId, tier: String(q.tier || ''), ownApi: q.limits.ownApi === true, validUntil: until
          }));
        } catch { /* 本次仍可使用已確認的額度 */ }
      }
      resolve(q);
    }
    verify(false).catch(function (error) { if (release()) reject(error); });
    return read.promise;
  }
  function plans() {
    if (state.plans) return Promise.resolve(state.plans);
    return nativeFetch(BASE + '/plans', { headers: APIKEY ? { apikey: APIKEY } : {} }).then(function (r) { if (!r.ok) throw new Error('讀不到方案'); return r.json(); }).then(function (j) { state.plans = j; shareNeed(j && j.welcomeGift); return j; });
  }

  // 初次登入補上「餘溫模型」。只有第一個服務會成為預設，保留使用者選好的模型。
  // 還沒登入就每 20 秒看一次，登入了馬上接上；後端還沒架好就下次再試。
  var PROV = { kind: 'openai', preset: 'warmth', name: '餘溫模型', baseUrl: BASE + '/v1', apiKey: 'warmth-official', model: 'warmth-binary', vision: true };   // 新帳號預設「餘溫・雙星」（看得懂圖）；舊的 warmth-basic 照樣能用
  var AUTO_KEY = 'warmth.official.auto2', autoBusy = null;
  function autoProvide(firstRoom) {
    if (!BASE || !window.WarmthOS?.fetch || !ownsPage()) return;
    if (autoBusy) return autoBusy;
    try { if (localStorage.getItem(AUTO_KEY) === 'done') return; } catch (e) { return; }
    const owner = storedAuth();
    if (!owner.token) return;
    // A list read may finish after a connection change or a cached page
    // returns. Never let the pre-disconnect setup select a new provider.
    const epoch = serviceEpoch;
    const current = () => !pageAway && !leavingBoot && epoch === serviceEpoch &&
      (firstRoom || foregroundAccount()) && ownsPage() && sameSession(owner, storedAuth()) && !!storedToken();
    // A room may join the regular first-run setup early, never select a
    // different service for a configured user. Check again inside the writer.
    const guard = () => current() && (!firstRoom || firstRoom());
    if (!guard()) return;
    autoBusy = status().then(function (s) {
      if (!s?.ready || !guard()) return;
      // Saving the first provider already assigns it as the default. The
      // ordinary five-second setup must not undo a choice made while it
      // was awaiting readiness or the provider list. An early room setup
      // may set the default only inside the atomic empty-list check.
      return addProvider(!!firstRoom, guard, !!firstRoom).then(function (id) {
        if (!id || !current()) return;
        try { localStorage.setItem(AUTO_KEY, 'done'); localStorage.setItem('warmth.official.auto', 'done'); } catch (e) { /* 略過 */ }
        emit('yw-official-added', null);
      });
    }).catch(function () { /* 下次再試 */ }).finally(function () { autoBusy = null; });
    return autoBusy;
  }
  function prepareLink(current) {
    if (typeof current === 'function' && current()) return autoProvide(current);
  }
  var providerWrites = Promise.resolve();
  async function providerRequest(path, init) {
    var response = await window.WarmthOS.fetch(path, init);
    if (!response.ok) throw new Error('讀寫本機模型設定失敗（HTTP ' + response.status + '），請重試。');
    return response.json();
  }
  function addProvider(makeDefault, guard, onlyIfEmpty) {
    var operation = providerWrites.then(async function () {
      if (guard && !guard()) return null;
      var list = await providerRequest('/api/providers');
      if (!Array.isArray(list?.providers)) throw new Error('無法讀取本機模型清單。');
      if ((guard && !guard()) || (onlyIfEmpty && list.providers.length)) return null;
      var hit = list.providers.find(function (p) { return p.baseUrl === PROV.baseUrl; });
      var id = hit?.id;
      if (!id) {
        var created = await providerRequest('/api/providers', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ makeDefault: !!makeDefault }, onlyIfEmpty ? { onlyIfEmpty: true } : {}, PROV))
        });
        id = created?.id;
        if (!id) throw new Error('本機尚未確認模型已加入，請重試。');
        if (makeDefault && created.defaultId !== id) throw new Error('模型已加入，本機尚未確認已設為預設。');
      } else if (makeDefault && list.defaultId !== id) {
        var updated = await providerRequest('/api/providers/' + encodeURIComponent(id) + '/default', { method: 'POST' });
        if (updated?.defaultId !== id) throw new Error('本機尚未確認預設模型已更新，請重試。');
      }
      try { localStorage.setItem('warmth.ai.rev', String(Date.now())); } catch (e) { /* 略過 */ }
      return id;
    });
    providerWrites = operation.catch(function () {});
    return operation;
  }
  // 自接 API 只給微光（含）以上：登入了、會員等級不夠（或還不知道）就鎖在官方；App 後端選模型時問 locked()（index.app.js 的 ywOfficialPick）
  function locked() { return !!(BASE && storedToken() && membership().ownApi !== true); }
  var enforceBusy = false;
  function enforce(tierOnly) {
    if (!foregroundAccount() || !window.WarmthOS?.fetch || enforceBusy) return;
    // A locked account already checks and selects its official provider
    // below. Do not race that read with a second first-run setup.
    if (!locked()) return tierOnly ? undefined : autoProvide();
    const owner = storedAuth();
    const current = () => foregroundAccount() && sameSession(owner, storedAuth()) && locked();
    if (!current()) return;
    enforceBusy = true;
    status().then(function (s) {
      if (!s || !s.ready || !current()) return null;
      return providerRequest('/api/providers').then(function (j) {
        if (!current()) return null;
        var list = (j && j.providers) || [], hit = list.filter(function (p) { return p.baseUrl === PROV.baseUrl; })[0];
        if (hit && j.defaultId === hit.id) return null;
        return addProvider(true, current).then(function (id) { if (id && current()) emit('yw-official-locked', null); });
      });
    }).catch(function () { /* 下次再試 */ }).then(function () { enforceBusy = false; });
  }
  // Only the foreground account needs speculative health, provider and
  // membership checks. Manual actions keep their own deadlines and guards.
  function localLesson() {
    var page=window.WarmthOS?.current;
    return page==='FirstChat' || page==='Onboarding';
  }
  function foregroundAccount() {
    if (!BASE || pageAway || leavingBoot || document.hidden || navigator.onLine === false || localLesson() || !ownsPage()) return false;
    const owner = storedAuth();
    if (!owner.token) return false;
    const id = window.YowenID;
    if (!id && document.querySelector?.('meta[name="yw-build"]')) return false;
    if (id?.mode !== 'supabase') return true;
    const current = id.session?.()?.id;
    return !!current && (!owner.userId || owner.userId === current);
  }
  var providerPoll = null, tierPoll = null, warmDue = false, setupDue = false;
  var checkTierOnReturn = false, nextTierAt = 0, storageSetup, storageTier;
  function refreshTier() {
    if (!foregroundAccount()) { checkTierOnReturn = true; return; }
    checkTierOnReturn = false;
    nextTierAt = Date.now() + 600000;
    quota(true).then(() => enforce(true), function () {
      // Resume only the scheduled read, never a generation or payment.
      if (!foregroundAccount()) checkTierOnReturn = true;
    });
  }
  function pauseChecks() {
    if (providerPoll != null) clearInterval(providerPoll);
    if (tierPoll != null) clearInterval(tierPoll);
    providerPoll = tierPoll = null;
  }
  function runChecks() {
    if (!foregroundAccount()) { pauseChecks(); return; }
    if (warmDue) { warmDue = false; status(); }
    if (checkTierOnReturn || nextTierAt && Date.now() >= nextTierAt) refreshTier();
    if (providerPoll == null) providerPoll = setInterval(enforce, 20000);
    if (tierPoll == null) tierPoll = setInterval(refreshTier, 600000);
    if (setupDue) { setupDue = false; return autoProvide(); }
  }
  function scheduleSetup() { setupDue = true; return runChecks(); }
  if (BASE) {
    // The offline guide never needs a provider, health probe or quota poll.
    // Preserve already due work and resume it once, after the guide exits.
    var lessonPaused=localLesson();
    window.addEventListener('wos:front',function () {
      var pause=localLesson();
      if (pause===lessonPaused) return;
      lessonPaused=pause;
      if (pause) { pauseChecks(); return; }
      resumeStatus();
      runChecks();
    });
    window.addEventListener('pagehide', pauseChecks);
    window.addEventListener('offline', pauseChecks);
    window.addEventListener('pageshow', runChecks);
    window.addEventListener('online', runChecks);
    document.addEventListener('visibilitychange', runChecks);
    document.addEventListener('yowen:authenticated', runChecks);
    document.addEventListener('yowen:logout', pauseChecks);
    document.addEventListener('yw:owner-leaving', pauseChecks);
    window.addEventListener('storage', function (e) {
      if (e.key !== null && e.key !== 'yowen_supabase_auth_v1') return;
      checkAccount();
      clearTimeout(storageSetup);
      clearTimeout(storageTier);
      storageSetup = setTimeout(scheduleSetup, 500);
      storageTier = setTimeout(refreshTier, 800);
    });
    // WebKit can run due timers after navigation starts but before
    // pagehide. Keep an early exit guard only while boot reads are queued.
    var startupLeft = 3;
    function pauseBoot() {
      leavingBoot = true;
      pauseChecks();
      invalidateStatus();
      window.addEventListener('pageshow', resumeBoot);
      window.addEventListener('focus', resumeBoot);
      document.addEventListener('visibilitychange', resumeBoot);
      document.addEventListener('pointerdown', resumeBoot, true);
      document.addEventListener('keydown', resumeBoot, true);
    }
    function resumeBoot() {
      if (!leavingBoot || pageAway || document.hidden) return;
      leavingBoot = false;
      window.removeEventListener?.('pageshow', resumeBoot);
      window.removeEventListener?.('focus', resumeBoot);
      document.removeEventListener?.('visibilitychange', resumeBoot);
      document.removeEventListener?.('pointerdown', resumeBoot, true);
      document.removeEventListener?.('keydown', resumeBoot, true);
      if (startupLeft) window.addEventListener('beforeunload', pauseBoot, {once:true});
      resumeStatus();
      runChecks();
    }
    function atBoot(task, delay) {
      setTimeout(function () {
        if (!--startupLeft) window.removeEventListener?.('beforeunload', pauseBoot);
        return task();
      }, delay);
    }
    window.addEventListener('beforeunload', pauseBoot, {once:true});
    atBoot(function () { warmDue = true; runChecks(); }, 1500);
    atBoot(refreshTier, 3000);
    atBoot(scheduleSetup, 5000);
    runChecks();
  }

  // 從 Stripe 付款頁回來（網址帶 ?paid=訂單代碼）：記下來，外殼開好之後打開商城等開通
  (function back() {
    var m = /[?&](paid|unpaid)=([A-Z0-9]{6,12})(?:&|$)/.exec(location.search || '');
    if (!m) return;
    try { sessionStorage.setItem('warmth.store.return', JSON.stringify({ code: m[2], ok: m[1] === 'paid', at: Date.now() })); } catch (e) { /* 略過 */ }
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* 略過 */ }
    var tries = 0;
    (function open() {
      if (window.WarmthOS && window.WarmthOS.nav && window.WarmthOS.visible !== false) { try { window.WarmthOS.nav(new URL('os/Store.html#topup', location.href).href); } catch (e) { /* 略過 */ } return; }
      if (++tries < 40) setTimeout(open, 500);
    })();
  })();

  window.YWOfficial = {
    base: BASE, v1: BASE ? BASE + '/v1' : '', provider: PROV, is: is, status: status, statusMessage: statusMessage, voiceOn: voiceOn, voiceLeft: voiceLeft, voiceHeaders:voiceHeaders, voiceFail: voiceFail, quota: quota, plans: plans,
    order: function (kind, sku, channel, mobile) { return api('/order', { body: { kind: kind, sku: sku, channel: channel || '', mobile: !!mobile } }); },
    claim: function (code, payer) { return api('/order/claim', { body: { code: code, payer: payer || '' } }); },
    check: function (code) { return api('/order/check', { body: { code: code } }); },
    tip: function () { if (!state.tip) state.tip = api('/pay/tip').catch(function (e) { state.tip = null; throw e; }); return state.tip; },
    feedback: function (o) { return api('/feedback', { body: o }); },
    myFeedback: function () { return api('/feedback'); },
    cancel: function (code) { return api('/order/cancel', { body: { code: code } }); },
    spend,
    wallet: wallet, recheckWallet,
    limits: function (b) { return b ? api('/limits', { body: b }) : api('/limits'); },
    // 新人禮：連同本機偵測到的「轉發到 QQ／微信」紀錄一起送（yw-share.js；伺服器要求 welcome.shares 次）
    welcome: function () { var S = window.YWShare; return walletWrite('/welcome', { body: { shares: S ? S.list() : [] }, headers: devHeader() }).catch(function (e) { if (e && e.code === 'need_share' && e.data) shareNeed({ shares: e.data.need }); throw e; }); },
    usageInfo: function (options) { return api('/usage',{signal:options?.signal}); },                                          // 用量查詢：{ today, month, pack, recent, packTx, callFree, dayRcCap, rcToday, ready }
    buyQpack,
    tasks: function () { return api('/tasks'); },                                              // 每日任務：{ day, left, tasks: [{ id, title, reward, progress, goal, state }] }
    claimTask: function (id) { return walletWrite('/tasks/claim', { body: { id: id }, headers: devHeader() }); },            // 領任務獎勵（贈送虹幣）：{ ok, reward, coins, paid, bonus, day, left, tasks }
    redeemCode: function (code) { return walletWrite('/code', { body: { code: String(code || '') } }); },   // 兌換碼 → 紅利（贈送虹幣）：{ ok, got（這次領到的）, note, coins, paid, bonus（領完的餘額） }
    redeem: function (sku) { return walletWrite('/redeem', { body: { sku: sku } }); },
    orders: function () { return api('/orders'); },
    content: function (sku) { return api('/content?sku=' + encodeURIComponent(sku)); },          // 付費劇本的內容（買了才給）：{ sku, version, pack }；沒買 → 錯誤的 status 是 403
    addProvider: addProvider, prepareLink: prepareLink,
    ownApi: function () { return membership().ownApi === true; },
    locked: locked,
    // 最近一次問到的會員等級（free／lite／plus／twilight／premium／pro／infinity；沒問過是空字串）：引擎同步要用（主動訊息高頻率限會員）
    tierCached: function () { return membership().tier || ''; },
    get health() { return lastHealth && { ...lastHealth }; },
    get readyCores() { return Array.isArray(state.ready?.cores) ? state.ready.cores.slice() : null; },
    get usage() { checkAccount(); return state.usage; },
    consent: { has: consented, ask: askConsent, reset: function () { try { localStorage.removeItem(CK); } catch (e) { /* 略過 */ } } },
    get accountId() { return storedAuth().userId; },
    get signedIn() { return !!storedToken(); }
  };
})();
