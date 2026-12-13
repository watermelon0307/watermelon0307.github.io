/* 聊天紀錄存一份到餘溫後端（給營運後台的「聊天監控」）＋第一次聊天的告知
   為什麼：聊天原本只存在這台裝置（瀏覽器裡的資料庫），營運沒辦法處理檢舉、客服問題或危險的內容。
   做法：外殼的即時事件（WarmthOS.subscribe）每出現一則新訊息／改了一則訊息，就排進佇列；每 8 秒整批送到
     llm 函式 POST /chat/sync（帶登入憑證；沒登入就不送）。後端：supabase/migrations/20261226_warmth_ops_monitor_gifts.sql。
   送什麼：對話代碼、角色代碼與名字、訊息代碼、誰說的、種類、文字、時間。圖片、貼圖只送「[圖片]」「[貼圖]」，
     不送檔案；模型的思考過程與工具呼叫（thinking、tool）不送。佇列存在 localStorage 的 warmth.local.chatsync（不跟著雲端存檔走）。
   告知：YOWEN_AUTH_CONFIG.chatMonitorNotice＝true 時，第一次自己傳訊息會跳一次說明（按「我知道了」後記在 warmth.chatnotice.v1），
     按之前先不送；「關於與安全」也會出現同一段（os/settings-hub.js 讀 YWChatSync.notice）。2026-12-09 起打開（內測期間曾經是 false）。
   window.YWChatSync：notice（告知文字）、noticeOn()、flush()、report(對話代碼, 原因)、pending() */
(function () {
  'use strict';
  var W = window;
  if (W.YWChatSync) return;
  try { if (W.top !== W) return; } catch (e) { return; }

  var Q_KEY = 'warmth.local.chatsync', ACK = 'warmth.chatnotice.v1', MAX_Q = 400, EVERY = 8000;
  var NOTICE = {
    title: '聊天內容與安全',
    body: '登入之後，你的聊天訊息會另外存一份在餘溫的伺服器（保留 180 天）。為了安全與客服，營運人員可能查看對話內容，例如處理檢舉、回覆你的問題，或系統發現可能有危險的內容時。每一次查看都會留下紀錄（誰、什麼時候、看了哪一段）。營運人員查看對話時只看得到你的使用者代號，看不到完整的信箱或手機號碼。',
    more: '這段說明之後在「設定 → 幫助與關於 → 關於與安全」也看得到。',
    ok: '我知道了'
  };
  function cfg() { return W.YOWEN_AUTH_CONFIG || {}; }
  function base() { var u = String(cfg().supabaseUrl || '').replace(/\/+$/, ''); return u ? u + '/functions/v1/llm' : ''; }
  function noticeOn() { return cfg().chatMonitorNotice === true; }
  function acked() { try { return !!localStorage.getItem(ACK); } catch (e) { return false; } }
  function storedToken() {
    try { var s = JSON.parse(localStorage.getItem('yowen_supabase_auth_v1') || 'null'); var t = s && (s.access_token || (s.currentSession && s.currentSession.access_token)); return t ? String(t) : ''; } catch (e) { return ''; }
  }
  function token() {
    try { var Y = W.YowenID; if (Y && typeof Y.accessToken === 'function') return Promise.resolve(Y.accessToken()).then(function (t) { return t || storedToken(); }, storedToken); } catch (e) { /* 略過 */ }
    return Promise.resolve(storedToken());
  }

  // ---------- 佇列 ----------
  var Q = [];
  try { var old = JSON.parse(localStorage.getItem(Q_KEY) || '[]'); if (Array.isArray(old)) Q = old.slice(-MAX_Q); } catch (e) { Q = []; }
  function keep() { try { localStorage.setItem(Q_KEY, JSON.stringify(Q.slice(-MAX_Q))); } catch (e) { /* 存不下就只留在記憶體 */ } }

  // 角色名字、對話種類：從頁內後端讀（/api/characters、/api/conversations），讀不到就只送代碼
  var names = {}, convs = {}, lookAt = 0;
  function look(force) {
    if (!force && Date.now() - lookAt < 30000) return Promise.resolve();
    lookAt = Date.now();
    var get = function (u) { return W.fetch(u, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };
    return Promise.all([get('/api/characters'), get('/api/conversations')]).then(function (r) {
      (Array.isArray(r[0]) ? r[0] : []).forEach(function (c) { if (c && c.id) names[c.id] = String(c.name || ''); });
      (Array.isArray(r[1]) ? r[1] : []).forEach(function (c) { if (c && c.id) convs[c.id] = { type: c.type, members: c.members || [], title: c.title || '' }; });
    });
  }
  var LABEL = { image: '[圖片]', sticker: '[貼圖]', video: '[影片]', file: '[檔案]' };
  function textOf(m) {
    var k = String(m.kind || 'text'), c = String(m.content == null ? '' : m.content);
    if (LABEL[k]) return LABEL[k];
    c = c.replace(/data:[a-z]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi, '[檔案]');
    return (k === 'voice' ? '[語音] ' : k === 'call' ? '[通話] ' : '') + c.slice(0, 4000);
  }
  function push(m) {
    if (!m || !m.id || !m.conversationId) return;
    var k = String(m.kind || 'text');
    if (k === 'thinking' || k === 'tool') return;
    var cv = convs[m.conversationId] || {}, who = m.sender === 'user' || m.sender === 'system' ? m.sender : String(m.sender || '');
    var ch = cv.type === 'direct' && cv.members && cv.members[0] ? cv.members[0] : (who !== 'user' && who !== 'system' ? who : '');
    var item = { conv: m.conversationId, type: cv.type || 'direct', char: ch, charName: cv.type === 'group' ? (cv.title || '群組') : (names[ch] || ''), msg: m.id,
      sender: who, senderName: who === 'user' || who === 'system' ? '' : (names[who] || ''), kind: k, text: textOf(m), at: Number(m.createdAt) || Date.now() };
    for (var i = Q.length - 1; i >= 0 && i >= Q.length - 30; i--) if (Q[i].msg === item.msg) { Q[i] = item; keep(); return; }   // 同一則改過內容（例如補字幕）：換成新的
    Q.push(item); if (Q.length > MAX_Q) Q = Q.slice(-MAX_Q); keep();
  }
  function onEvent(ev) {
    if (!ev || (ev.type !== 'message' && ev.type !== 'message_update') || !ev.message) return;
    var m = ev.message;
    if (!convs[m.conversationId] || (m.sender !== 'user' && m.sender !== 'system' && !names[m.sender])) {
      look(true).then(function () { push(m); });
    } else push(m);
    if (m.sender === 'user' && noticeOn() && !acked()) showNotice();
  }

  // ---------- 送出 ----------
  var busy = false, backoff = 0;
  function flush() {
    if (busy || !Q.length || !base()) return Promise.resolve(false);
    if (noticeOn() && !acked()) return Promise.resolve(false);              // 告知打開而且還沒按「我知道了」：先不送
    busy = true;
    return token().then(function (tk) {
      if (!tk) { if (Q.length) { Q = []; keep(); } return false; }            // 沒登入：不送，也不留著等登入後補送（告知寫的是「登入之後」）
      // 等待憑證時可能已刪除對話或撤回告知確認。
      if (!Q.length || (noticeOn() && !acked())) return false;
      var batch = Q.slice(0, 60);
      return W.fetch(base() + '/chat/sync', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tk }, body: JSON.stringify({ items: batch }) })
        .then(function (r) {
          // 只移除這次實際送出的物件，避免等待時的刪除、編輯或新增使位置改變。
          if (r.ok || r.status === 400) {
            var sent = new Set(batch);
            Q = Q.filter(function (x) { return !sent.has(x); });
            keep();
            if (r.ok) { backoff = 0; return true; }
          } else backoff = Math.min(backoff + 1, 6);
          return false;
        }, function () { backoff = Math.min(backoff + 1, 6); return false; });
    }).then(function (x) { busy = false; return x; }, function () { busy = false; return false; });
  }
  var tick = 0;
  function loop() { tick++; if (!backoff || tick % (1 << backoff) === 0) flush(); setTimeout(loop, EVERY); }

  // ---------- 第一次聊天的告知（chatMonitorNotice 打開時才會出現） ----------
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var CSS = '#ywcn{position:fixed;inset:0;z-index:2147483100;display:flex;align-items:center;justify-content:center;padding:18px;font:400 14px/1.75 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif;color:#E8EDF6}' +
    '#ywcn .dim{position:absolute;inset:0;background:rgba(4,7,14,.78)}' +
    '#ywcn .cd{position:relative;box-sizing:border-box;width:min(380px,100%);max-height:calc(100dvh - 36px);overflow:auto;padding:22px 20px 18px;border-radius:26px;background:#131A2B;box-shadow:inset 0 0 0 1px rgba(205,181,138,.28),0 30px 80px -20px rgba(0,0,0,.7)}' +
    '#ywcn h2{margin:0 0 10px;font:600 19px/1.4 "Noto Serif TC",serif;letter-spacing:.08em;color:#F6EBD0}#ywcn p{margin:0 0 10px;color:#C9D3E6;font-size:14px}#ywcn p.sm{font-size:12.5px;color:#93A0B8}' +
    '#ywcn button{display:block;width:100%;min-height:48px;margin-top:8px;border:0;border-radius:24px;font:700 15px inherit;font-family:inherit;letter-spacing:.12em;color:#14110A;background:linear-gradient(120deg,#F6EBD0,#CDB58A);cursor:pointer}' +
    '#ywcn button:focus-visible{outline:2px solid #F6EBD0;outline-offset:3px}';
  function showNotice() {
    if (document.getElementById('ywcn')) return;
    if (!document.getElementById('ywcn-css')) { var st = document.createElement('style'); st.id = 'ywcn-css'; st.textContent = CSS; document.head.appendChild(st); }
    var el = document.createElement('div'); el.id = 'ywcn'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'ywcn-t');
    el.innerHTML = '<div class="dim"></div><div class="cd"><h2 id="ywcn-t">' + esc(NOTICE.title) + '</h2><p>' + esc(NOTICE.body) + '</p><p class="sm">' + esc(NOTICE.more) + '</p><button type="button" data-cn="ok">' + esc(NOTICE.ok) + '</button></div>';
    el.addEventListener('click', function (e) {
      if (!e.target.closest || !e.target.closest('[data-cn="ok"]')) return;
      try { localStorage.setItem(ACK, String(Date.now())); } catch (er) { /* 略過 */ }
      el.remove(); flush();
    });
    document.body.appendChild(el);
    var b = el.querySelector('button'); try { b.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }

  // 使用者檢舉自己的一段對話（營運後台「被檢舉」看得到）
  function report(conv, reason) {
    return flush().then(token).then(function (tk) {
      if (!tk || !base()) throw new Error('要先登入');
      return W.fetch(base() + '/chat/report', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tk }, body: JSON.stringify({ conv: conv, reason: reason || '' }) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error((j && j.error) || '沒有送出'); return j; }); });
    });
  }

  // 等外殼載好再接即時事件
  var tries = 0;
  (function hook() {
    var os = W.WarmthOS;
    if (os && typeof os.subscribe === 'function') { os.subscribe(onEvent); look(true); return; }
    if (++tries < 600) setTimeout(hook, 500);
  })();
  setTimeout(loop, EVERY);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });

  // 使用者刪除一段聊天：還在這台裝置排隊、沒送出的那段訊息一起丟掉（已經送到伺服器的營運備份不在這裡處理，照告知的天數保留）
  function drop(conv) { if (!conv) return 0; var n = Q.length; Q = Q.filter(function (x) { return x.conv !== conv; }); if (Q.length !== n) keep(); return n - Q.length; }
  // 這台現在會不會送備份：有設定後端、而且登入了（刪除確認框用來決定要不要寫那一句說明）
  function active() { return !!base() && !!storedToken(); }
  W.YWChatSync = { notice: NOTICE, noticeOn: noticeOn, flush: flush, report: report, pending: function () { return Q.length; }, showNotice: showNotice, drop: drop, active: active };
})();
