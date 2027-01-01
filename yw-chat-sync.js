/* 聊天紀錄存一份到餘溫後端（給營運後台的「聊天監控」）＋第一次聊天的告知
   為什麼：聊天原本只存在這台裝置（瀏覽器裡的資料庫），營運沒辦法處理檢舉、客服問題或危險的內容。
   做法：外殼的即時事件（WarmthOS.subscribe）每出現一則新訊息／改了一則訊息，就排進佇列；有待送資料且網路可用時，前景每 8 秒整批送到
     llm 函式 POST /chat/sync（帶登入憑證；沒登入就不送）。後端：supabase/migrations/20261226_warmth_ops_monitor_gifts.sql。
   送什麼：對話代碼、角色代碼與名字、訊息代碼、誰說的、種類、文字、時間。圖片、貼圖只送「[圖片]」「[貼圖]」，
     不送檔案；模型的思考過程與工具呼叫（thinking、tool）不送。佇列存在 localStorage 的 warmth.local.chatsync.v2（不跟著雲端存檔走）。
   告知：YOWEN_AUTH_CONFIG.chatMonitorNotice＝true 時，第一次自己傳訊息會跳一次說明（按「我知道了」後記在 warmth.chatnotice.v1），
     按之前先不送；「關於與安全」也會出現同一段（os/settings-hub.js 讀 YWChatSync.notice）。2026-12-09 起打開（內測期間曾經是 false）。
   window.YWChatSync：notice（告知文字）、noticeOn()、flush()、report(對話代碼, 原因)、pending() */
(function () {
  'use strict';
  var W = window;
  if (W.YWChatSync) return;
  try { if (W.top !== W) return; } catch (e) { return; }

  var Q_KEY = 'warmth.local.chatsync.v2', ACK = 'warmth.chatnotice.v1', MAX_Q = 400, EVERY = 8000;
  var NOTICE = {
    title: '聊天內容與安全',
    body: '登入之後，你的聊天訊息會另外存一份在餘溫的伺服器（保留 180 天）。為了安全與客服，營運人員可能查看對話內容，例如處理檢舉、回覆你的問題，或系統發現可能有危險的內容時。每一次查看都會留下紀錄（誰、什麼時候、看了哪一段）。營運人員查看對話時只看得到你的使用者代號，看不到完整的信箱或手機號碼。',
    more: '這段說明之後在「我的 → 幫助與關於 → 關於與安全」也看得到。',
    ok: '我知道了'
  };
  function cfg() { return W.YOWEN_AUTH_CONFIG || {}; }
  function base() { var u = String(cfg().supabaseUrl || '').replace(/\/+$/, ''); return u ? u + '/functions/v1/llm' : ''; }
  function noticeOn() { return cfg().chatMonitorNotice === true; }
  function acked() { try { return !!localStorage.getItem(ACK); } catch (e) { return false; } }
  // Pin queue, lookups and acknowledgements to the account that opened this page.
  // An older unowned queue stays on disk. It must never be sent as the next user.
  function readLogin() {
    try {
      var record=JSON.parse(localStorage.getItem('yowen_supabase_auth_v1') || 'null');
      var session=record && (record.currentSession || record);
      var mirror=JSON.parse(localStorage.getItem('yowen_session') || 'null');
      var id=session?.user?.id || mirror?.id;
      if (!id || !session?.access_token || (mirror?.id && mirror.id!==id)) return null;
      return {id:String(id),token:String(session.access_token)};
    } catch (e) { return null; }
  }
  var owner=readLogin()?.id || '', scope=W.YWIdn?.scope || '';
  var revoked=false, controller=typeof AbortController==='function'?new AbortController():null;
  var pending=new Map(), unsubscribe;
  function current() {
    return !!owner && !revoked && W.ywLock?.writable?.()!==false && owner===readLogin()?.id && W.YWIdn?.isCurrent?.()!==false &&
      (!W.YWIdn?.account || W.YWIdn.account===owner) && (W.YWIdn?.scope || '')===scope;
  }
  async function token() {
    if (!current()) return '';
    try {
      const t=typeof W.YowenID?.accessToken==='function'?await W.YowenID.accessToken():readLogin()?.token;
      return t && current() && readLogin()?.token===t?t:'';
    } catch { return ''; }
  }
  var Q = [], unsaved = false;
  function readQueue() {
    if (!current()) return;
    try {
      var old=JSON.parse(localStorage.getItem(Q_KEY) || 'null');
      if (old?.owner===owner && old.scope===scope && Array.isArray(old.items)) {
        Q=old.items.filter(x=>x && x.conv && x.msg).slice(-MAX_Q);
      } else Q=[];
    } catch { /* 資料損壞或儲存空間不可用，保留已經在這一頁的佇列 */ }
  }
  readQueue();
  document.addEventListener('yw:writer-ready',function(){
    if (!busy && !unsaved) readQueue();
    schedule();
  });
  document.addEventListener('yw:writer-paused',revoke);
  function keep() {
    if (!current()) return;
    unsaved=true;
    try { localStorage.setItem(Q_KEY,JSON.stringify({owner,scope,items:Q.slice(-MAX_Q)})); unsaved=false; }
    catch { /* Retain in memory and retry even on an unchanged event. */ }
    schedule();
  }
  function revoke() {
    if (revoked) return;
    revoked=true;
    controller?.abort();
    if (typeof unsubscribe==='function') unsubscribe();
    pending.clear();
    names=Object.create(null); convs=Object.create(null); Q=[];
    document.getElementById?.('ywcn')?.remove();
    clearTick();
    clearTimeout(hookTimer);
    clearTimeout(visibilityTimer);
  }
  function checkOwner() { if (!current()) revoke(); }
  // A navigation can hide the document before or after pagehide. A fetch
  // started while WebKit is detaching the old page can fail outside the
  // normal promise chain. Leave the persisted queue to the next writer.
  var suspended=false, pageVersion=0, visibilityTimer;
  function available(){
    return !suspended && W.navigator?.onLine!==false && current() && W.ywLock?.ready?.()!==false;
  }
  W.addEventListener?.('pagehide',function(){
    suspended=true;
    pageVersion++;
    clearTick();
    clearTimeout(visibilityTimer);
    // A page in the back/forward cache can lose its writer lock now.
    // Keep IDs locally even when the optional labels have not arrived.
    drainPending();
    if (unsaved) keep();
  },true);
  document.addEventListener('yw:owner-leaving',revoke);
  document.addEventListener('yowen:logout',revoke);
  document.addEventListener('yowen:authenticated',checkOwner);
  W.addEventListener?.('storage',function(e) {
    if (!e.key || e.key==='yowen_session' || e.key==='yowen_supabase_auth_v1') checkOwner();
    if (e.key===ACK) schedule();
  });
  W.addEventListener?.('pageshow',function(e) {
    if (!e.persisted) return;
    checkOwner();
    suspended=false;
    resume();
  });
  W.addEventListener?.('online',resume);
  W.addEventListener?.('offline',function(){
    clearTick();
    clearTimeout(visibilityTimer);
  });

  // A provider can ignore abort or never resolve. Settle our own wait
  // first and keep all queue and label mutations outside the raced work.
  function bounded(run,delay) {
    var ownerSignal=controller?.signal;
    return new Promise(function(resolve,reject) {
      var request=typeof AbortController==='function'?new AbortController():null;
      var timer,closed=false;
      function finish(callback,value) {
        if (closed) return;
        closed=true;
        clearTimeout(timer);
        ownerSignal?.removeEventListener('abort',stop);
        callback(value);
      }
      function stop() {
        finish(reject,new Error('chat sync interrupted'));
        request?.abort();
      }
      if (ownerSignal?.aborted) return stop();
      ownerSignal?.addEventListener('abort',stop,{once:true});
      timer=setTimeout(stop,delay);
      try {
        Promise.resolve(run(request?.signal)).then(function(data){ finish(resolve,data); },
          function(error){ finish(reject,error); });
      } catch(error) { finish(reject,error); }
    });
  }

  // Local labels only. Do not fetch full profiles and chat histories.
  // If an older page cannot provide labels we can still use the IDs.
  var names=Object.create(null), convs=Object.create(null), looking=null;
  function look() {
    if (looking) return looking;
    if (!current()) { pending.clear(); return Promise.resolve(); }
    looking=bounded(function(signal){
      return W.fetch('/api/conversations?view=message-labels', {cache:'no-store',signal})
        .then(function (r) { return r.ok ? r.json() : null; });
    },5000)
      .then(function (r) {
        if (!current() || !Array.isArray(r?.names) || !Array.isArray(r?.rooms)) return;
        names=Object.create(null);
        convs=Object.create(null);
        r.names.forEach(function(c){ if (c?.id) names[c.id]=String(c.name || ''); });
        r.rooms.forEach(function(c){ if (c?.id) convs[c.id]=c; });
      }).catch(function(){ /* Fall back to IDs, never to a larger query. */ })
      .finally(function(){ looking=null; drainPending(); });
    return looking;
  }
  var LABEL = { image: '[圖片]', sticker: '[貼圖]', video: '[影片]', file: '[檔案]' };
  function textOf(m) {
    var k = String(m.kind || 'text'), c = String(m.content == null ? '' : m.content);
    if (LABEL[k]) return LABEL[k];
    c = c.replace(/data:[a-z]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi, '[檔案]');
    return (k === 'voice' ? '[語音] ' : k === 'call' ? '[通話] ' : '') + c.slice(0, 4000);
  }
  // Called synchronously after the owner check, either for a known
  // contact or for one whole batch awaiting the same label lookup.
  function upsert(m) {
    var k=m.kind;
    var cv = convs[m.conversationId] || {}, who = m.sender === 'user' || m.sender === 'system' ? m.sender : String(m.sender || '');
    var ch = cv.type === 'direct' && cv.contact ? cv.contact : (who !== 'user' && who !== 'system' ? who : '');
    var item = { conv: m.conversationId, type: cv.type || 'direct', char: ch, charName: cv.type === 'group' ? (cv.title || '群組') : (names[ch] || ''), msg: m.id,
      sender: who, senderName: who === 'user' || who === 'system' ? '' : (names[who] || ''), kind: k, text: m.text, at: m.createdAt };
    for (var i = Q.length - 1; i >= 0; i--) if (Q[i].msg === item.msg && Q[i].conv === item.conv) {
      // A duplicate update must retain object identity while a batch is
      // in flight. A real edit must replace it so the earlier ack cannot
      // remove the newer text.
      var previous=Q[i], keys=Object.keys(item);
      if (Object.keys(previous).length===keys.length && keys.every(function(key){ return previous[key]===item[key]; })) {
        return false;
      }
      Q[i]=item;
      return true;
    }
    Q.push(item);
    if (Q.length>MAX_Q) Q=Q.slice(-MAX_Q);
    return true;
  }
  function drainPending() {
    if (!pending.size) return;
    if (!current()) { pending.clear(); return; }
    var dirty=false;
    pending.forEach(function(m){ if (upsert(m)) dirty=true; });
    pending.clear();
    if (dirty || unsaved) keep();
  }
  function messageKey(room,id) { return JSON.stringify([room,id]); }
  function onEvent(ev) {
    // The same event also hides an older variant, moves a conversation or
    // seals a chapter. Discard only rows explicitly deleted by the database.
    if (ev?.type==='messages_removed' && (ev.deleted===true || ev.purged===true)) {
      withdraw(ev.conversationId,ev.ids);
      return;
    }
    // Preview tokens, typing and UI events never need login storage.
    if (!ev || (ev.type !== 'message' && ev.type !== 'message_update') || !ev.message) return;
    var msg=ev.message, kind=String(msg.kind || 'text');
    if (!msg.id || !msg.conversationId || kind==='thinking' || kind==='tool' || !base() || !current()) return;
    // Do not retain the mutable event (or raw attachments) during lookup.
    var m={id:msg.id,conversationId:msg.conversationId,sender:msg.sender,kind,
      createdAt:Number(msg.createdAt) || Date.now(),text:textOf(msg)};
    var key=messageKey(m.conversationId,m.id);
    pending.delete(key);
    if (!convs[m.conversationId] || (m.sender !== 'user' && m.sender !== 'system' && !names[m.sender])) {
      pending.set(key,m);
      if (pending.size>MAX_Q) pending.delete(pending.keys().next().value);
      if (!looking) look();
    } else if (upsert(m) || unsaved) keep();
    if (m.sender === 'user' && noticeOn() && !acked()) showNotice();
  }

  // ---------- 送出 ----------
  var busy = false, backoff = 0;
  function flush() {
    if (busy || !Q.length || !base() || !available()) return Promise.resolve(false);
    var version=pageVersion;
    if (noticeOn() && !acked()) return Promise.resolve(false);              // 告知打開而且還沒按「我知道了」：先不送
    busy = true;
    clearTick();
    return bounded(token,15000).then(function (tk) {
      if (version!==pageVersion || !available()) return false;
      if (!tk || tk!==readLogin()?.token) {
        backoff=Math.min(backoff+1,6);
        return false;
      }
      // 等待憑證時可能已刪除對話或撤回告知確認。
      if (!Q.length || (noticeOn() && !acked())) return false;
      // A new edit may be waiting for a room or sender label. Never
      // post the older revision while that edit is waiting.
      var batch = Q.slice(0,60);
      if (pending.size) batch=batch.filter(function(x){ return !pending.has(messageKey(x.conv,x.msg)); });
      if (!batch.length) return false;
      return bounded(function(signal){
        return W.fetch(base() + '/chat/sync', { method:'POST', signal,
          headers:{ 'content-type':'application/json', authorization:'Bearer ' + tk },
          body:JSON.stringify({items:batch}) });
      },20000)
        .then(function (r) {
          if (!current()) return false;
          // 只移除這次實際送出的物件，避免等待時的刪除、編輯或新增使位置改變。
          if (r.ok || r.status === 400) {
            var sent = new Set(batch);
            Q = Q.filter(function (x) { return !sent.has(x); });
            keep();
            if (r.ok) { backoff = 0; return true; }
          } else backoff = Math.min(backoff + 1, 6);
          return false;
        });
    }).catch(function(){
      backoff=Math.min(backoff+1,6);
      return false;
    }).finally(function(){
      busy=false;
      schedule();
    });
  }
  var tickTimer;
  function clearTick(){
    if (tickTimer!=null) clearTimeout(tickTimer);
    tickTimer=null;
  }
  function schedule(){
    if (busy || revoked || suspended || (!Q.length && !unsaved) ||
        document.visibilityState==='hidden' || W.navigator?.onLine===false ||
        (!unsaved && noticeOn() && !acked()) || !base()) {
      clearTick();
      return;
    }
    if (tickTimer!=null || !available()) return;
    tickTimer=setTimeout(function(){
      tickTimer=null;
      if (document.visibilityState==='hidden') return;
      resume();
    },EVERY*(1<<backoff));
  }
  function resume(){
    if ((!Q.length && !unsaved) || !available()) return;
    if (unsaved) keep();
    flush();
  }

  // ---------- 第一次聊天的告知（chatMonitorNotice 打開時才會出現） ----------
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var CSS = '#ywcn{position:fixed;inset:0;z-index:2147483100;display:flex;align-items:center;justify-content:center;padding:18px;font:400 14px/1.75 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif;color:#E8EDF6}' +
    '#ywcn .dim{position:absolute;inset:0;background:rgba(4,7,14,.78)}' +
    '#ywcn .cd{position:relative;box-sizing:border-box;width:min(380px,100%);max-height:calc(100dvh - 36px);overflow:auto;padding:22px 20px 18px;border-radius:26px;background:#131A2B;box-shadow:inset 0 0 0 1px rgba(205,181,138,.28),0 30px 80px -20px rgba(0,0,0,.7)}' +
    '#ywcn h2{margin:0 0 10px;font:600 19px/1.4 "Noto Serif TC",serif;letter-spacing:.08em;color:#F6EBD0}#ywcn p{margin:0 0 10px;color:#C9D3E6;font-size:14px}#ywcn p.sm{font-size:12.5px;color:#93A0B8}' +
    '#ywcn button{display:block;width:100%;min-height:48px;margin-top:8px;border:0;border-radius:24px;font:700 15px inherit;font-family:inherit;letter-spacing:.12em;color:#14110A;background:linear-gradient(120deg,#F6EBD0,#CDB58A);cursor:pointer}' +
    '#ywcn button:focus-visible{outline:2px solid #F6EBD0;outline-offset:3px}';
  function showNotice() {
    if (!current() || document.getElementById('ywcn')) return;
    if (!document.getElementById('ywcn-css')) { var st = document.createElement('style'); st.id = 'ywcn-css'; st.textContent = CSS; document.head.appendChild(st); }
    var el = document.createElement('div'); el.id = 'ywcn'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'ywcn-t');
    el.innerHTML = '<div class="dim"></div><div class="cd"><h2 id="ywcn-t">' + esc(NOTICE.title) + '</h2><p>' + esc(NOTICE.body) + '</p><p class="sm">' + esc(NOTICE.more) + '</p><button type="button" data-cn="ok">' + esc(NOTICE.ok) + '</button></div>';
    el.addEventListener('click', function (e) {
      if (!e.target.closest || !e.target.closest('[data-cn="ok"]')) return;
      if (!current()) { revoke(); return; }
      try { localStorage.setItem(ACK, String(Date.now())); } catch (er) { /* 略過 */ }
      el.remove(); flush();
    });
    document.body.appendChild(el);
    var b = el.querySelector('button'); try { b.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }

  // 使用者檢舉自己的一段對話（營運後台「被檢舉」看得到）
  function report(conv, reason) {
    return flush().then(token).then(function (tk) {
      if (!current() || !tk || tk!==readLogin()?.token || !base()) throw new Error('請重新登入後再檢舉');
      return W.fetch(base() + '/chat/report', { method: 'POST', signal:controller?.signal, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tk }, body: JSON.stringify({ conv: conv, reason: reason || '' }) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error((j && j.error) || '沒有送出'); return j; }); });
    });
  }

  // 等外殼載好再接即時事件
  var tries = 0, hookTimer;
  (function hook() {
    if (!owner || revoked || !base()) return;
    var os = W.WarmthOS;
    if (os && typeof os.subscribe === 'function') {
      if (current()) unsubscribe=os.subscribe(onEvent);
      return;
    }
    if (++tries < 600) hookTimer=setTimeout(hook, 500);
  })();
  schedule();
  document.addEventListener('visibilitychange',function(){
    clearTimeout(visibilityTimer);
    schedule();
    if (document.visibilityState==='hidden' && !suspended && !revoked && W.navigator?.onLine!==false &&
        (unsaved || (Q.length && (!noticeOn() || acked())))) {
      // A backgrounded tab can still flush. A departing page must not.
      visibilityTimer=setTimeout(function(){
        if (document.visibilityState==='hidden') resume();
      },150);
    }
  });

  // 使用者刪除一段聊天：還在這台裝置排隊、沒送出的那段訊息一起丟掉（已經送到伺服器的營運備份不在這裡處理，照告知的天數保留）
  function withdraw(conv,ids) {
    return (Q.length || pending.size) && Array.isArray(ids) && ids.length ? discard(conv,ids) : 0;
  }
  function drop(conv) { return discard(conv,null); }
  function discard(conv,ids) {
    if (!conv || !current()) return 0;
    var n=Q.length, removed=0, selected;
    if (ids) {
      // Keep working memory proportional to the two bounded queues. Even
      // clearing a six-figure history does not build a six-figure Set here.
      var candidates=new Set();
      for (var row of Q) if (row.conv===conv) candidates.add(row.msg);
      for (var msg of pending.values()) if (msg.conversationId===conv) candidates.add(msg.id);
      if (!candidates.size) return 0;
      selected=new Set();
      for (var id of ids) if (candidates.has(id)) {
        selected.add(id);
        if (selected.size===candidates.size) break;
      }
      if (!selected.size) return 0;
    }
    for (var entry of pending) if (entry[1].conversationId===conv && (!selected || selected.has(entry[1].id))) {
      pending.delete(entry[0]);
      removed++;
    }
    Q=Q.filter(function (x) { return x.conv!==conv || (selected && !selected.has(x.msg)); });
    if (!Q.length && !pending.size) backoff=0;
    if (Q.length!==n) keep();
    return n-Q.length+removed;
  }
  // 這台現在會不會送備份：有設定後端、而且登入了（刪除確認框用來決定要不要寫那一句說明）
  function active() { return !!base() && current(); }
  W.YWChatSync = { notice: NOTICE, noticeOn: noticeOn, flush: flush, report: report, pending: function () { return current()?Q.length+pending.size:0; }, showNotice: showNotice, drop: drop, withdraw: withdraw, active: active };
})();
