/* 錯誤回報與建議（設定 → 錯誤回報與建議；商城「付款或會員有問題」會帶 #pay）
 * 網址的 # 後面可以帶（用 & 隔開）：bug｜idea｜pay｜other＝先選好類型；mine＝直接開「我的回報」；from=頁名＝是在哪個畫面遇到的
 * （設定最上面的「回報問題」、內測說明會帶，例如 Feedback.html#bug&from=Main；送出時當作「畫面」，診斷資訊裡也記一份）。
 * 送到官方後端（/llm/feedback，存在 Supabase 的 warmth_feedback），營運方在營運後台看、回覆；回覆會出現在「我的回報」。
 * 可以附截圖（壓縮過）、經同意附上診斷資訊（版本、裝置、最近的程式錯誤、模型連線類型；不含金鑰與聊天內容，見 yw-diag.js）。
 * 沒登入或連不到後端：先存在這台裝置（warmth.feedback.queue），下次打開會自動補送。
 */
(function () {
  'use strict';
  var W = window.WOS;
  var TOP = window; try { if (window.top && window.top.document) TOP = window.top; } catch (e) { TOP = window; }
  var OF = (function () { try { return TOP.YWOfficial || null; } catch (e) { return null; } })();
  var DIAG = (function () { try { return TOP.YWDiag || null; } catch (e) { return null; } })();
  var root = document.getElementById('fbroot'), view = document.getElementById('fbview'), toastEl = document.getElementById('fbtoast');
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } }
  var tT = 0;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 3000); }
  function when(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }

  var KINDS = [
    ['bug', '錯誤回報', '<path d="M8 9a4 4 0 0 1 8 0v5a4 4 0 0 1-8 0zM12 9v9M4 12h4M16 12h4M5 7l3 2M19 7l-3 2M5 18l3-2M19 18l-3-2"/>'],
    ['idea', '功能建議', '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>'],
    ['pay', '付款問題', '<path d="M3.5 7h17v11h-17zM3.5 11h17M7 15h3"/>'],
    ['other', '其他', '<path d="M4.5 6h15v10h-8l-4 3.5V16h-3z"/>']
  ];
  var PH = {
    bug: '發生了什麼事？在哪個畫面、做了什麼、原本以為會怎樣、結果變成怎樣。能重複發生的話，寫下步驟最有幫助。',
    idea: '想要什麼功能，或哪裡可以更好？說說你會怎麼用它。',
    pay: '哪一筆（訂單代碼在「餘溫商城 → 我的」）、用什麼方式付、付了多少、現在是什麼狀況。',
    other: '想對我們說的話都可以寫在這裡。'
  };
  var STATUS = { new: '已收到', seen: '已讀', doing: '處理中', done: '已解決', wontfix: '先不處理' };
  var H = (function () {
    var o = {};
    String(location.hash || '').replace(/^#/, '').split('&').forEach(function (p) { var i = p.indexOf('='); if (!p) return; if (i < 0) o[p] = true; else { try { o[p.slice(0, i)] = decodeURIComponent(p.slice(i + 1)); } catch (e) { /* 略過 */ } } });
    return o;
  })();
  var FROM = DIAG?.pageName?.(H.from) || '';
  function pageName(p) { try { var O = TOP.WarmthOS; return (O && O.pageName && O.pageName(p)) || p; } catch (e) { return p; } }
  var S = { tab: 'write', kind: KINDS.filter(function (k) { return H[k[0]] === true; }).map(function (k) { return k[0]; })[0] || (/pay/.test(location.hash) ? 'pay' : 'bug'), title: '', body: '', contact: '', shot: null, diagOn: false, diag: null, list: null, sending: false };
  if (H.moment === true && H.from === 'Moments' && H.other === true) S.title = '朋友圈動態回報';
  var owner = OF?.accountId || '';
  var legacyKey = 'warmth.feedback.queue';
  var queueKey = owner ? legacyKey + '.' + owner : legacyKey;
  function sameOwner() { return owner === (OF?.accountId || ''); }
  function unassigned() {
    try { return JSON.parse(localStorage.getItem(legacyKey) || '[]').length || 0; }
    catch { return 0; }
  }
  function readQueue() {
    var rows = JSON.parse(localStorage.getItem(queueKey) || '[]');
    if (!Array.isArray(rows)) throw new Error('回報紀錄格式錯誤');
    return rows;
  }
  function queue() {
    try { return readQueue(); } catch { return []; }
  }
  function requestId() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
  }
  function storePending(payload) {
    var rows = readQueue();
    if (rows.length >= 10) throw new Error('待送回報已滿');
    rows.push(Object.assign({}, payload, { at: Date.now(), shot: null, diagConsent: !!payload.diag }));
    localStorage.setItem(queueKey, JSON.stringify(rows));
  }
  function seen() { try { return JSON.parse(lsGet('warmth.feedback.seen', '{}')) || {}; } catch (e) { return {}; } }
  function canSend() { return !!(owner && sameOwner() && OF && OF.base && OF.signedIn && OF.feedback); }
  // 從哪個畫面來的（診斷資訊裡最近開過的畫面，跳過這一頁）
  function lastPage(d) { if (FROM) return FROM; var ps = (d && d.pages) || []; for (var i = ps.length - 1; i >= 0; i--) if (ps[i] !== 'Feedback') return ps[i]; return ''; }

  function setTab(t) {
    S.tab = t;
    Array.prototype.forEach.call(root.querySelectorAll('.fb-tabs button'), function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-t') === t)); });
    root.querySelector('.fb-ink').style.transform = t === 'mine' ? 'translateX(100%)' : 'none';
    view.scrollTop = 0;
    if (t === 'write') renderWrite(); else renderMine();
  }

  // ---------- 寫 ----------
  function renderWrite() {
    view.innerHTML = '<div>' +
      '<div class="fb-hero"><h1>什麼都可以告訴我們</h1><p>遇到問題、有想法、付款卡住了，都可以寫給我們。每一則都會有人看；回覆會出現在「我的回報」。</p></div>' +
      '<div class="fb-lab">類型</div><div class="fb-kinds wk-cap-soft" data-wk-capsule="fb-kinds" role="group" aria-label="類型">' + KINDS.map(function (k) { return '<button type="button" class="fb-kind" data-f="kind" data-k="' + k[0] + '" aria-pressed="' + (S.kind === k[0]) + '">' + svg(k[2]) + k[1] + '</button>'; }).join('') + '</div>' +
      '<div class="fb-lab">標題<em>可以不填</em></div><input class="fb-in" id="fbtitle" maxlength="120" placeholder="一句話說重點" value="' + esc(S.title) + '">' +
      '<div class="fb-lab">內容</div><textarea class="fb-ta" id="fbbody" maxlength="4000" placeholder="' + esc(PH[S.kind]) + '">' + esc(S.body) + '</textarea><div class="fb-count" id="fbcount">' + S.body.length + ' / 4000</div>' +
      '<div class="fb-lab">截圖<em>可以不附</em></div><div class="fb-shot">' + (S.shot ? '<span class="fb-thumb" style="background-image:url(' + S.shot + ')"><button type="button" data-f="noshot" aria-label="拿掉截圖">' + svg('<path d="M6 6l12 12M18 6L6 18"/>') + '</button></span>' : '') +
        '<label class="fb-pick">' + svg('<path d="M4 7.5h3l1.5-2h7l1.5 2h3v11H4z"/><path d="M12 15.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/>') + (S.shot ? '換一張' : '選一張截圖') + '<input type="file" id="fbfile" accept="image/*"></label></div>' +
      '<div class="fb-lab">聯絡方式<em>可以不填</em></div><input class="fb-in" id="fbcontact" maxlength="120" placeholder="郵箱或微信，需要時方便找你" value="' + esc(S.contact) + '">' +
      '<div class="fb-diag"><button type="button" class="fb-row" role="switch" data-f="diag" aria-checked="' + S.diagOn + '"><span><b>附上診斷資訊</b><small>版本、裝置、最近的程式錯誤、模型連線類型' + (FROM ? '，和你剛剛在的畫面（' + esc(pageName(FROM)) + '）' : '') + '。不含金鑰和聊天內容。</small></span><i class="fb-sw" aria-hidden="true"></i></button>' +
        '<details id="fbdet"><summary>看看會附上什麼</summary><pre id="fbpre">讀取中…</pre></details></div>' +
      '<button type="button" class="fb-go" data-f="send">' + svg('<path d="M4 12l16-7-6 16-2.5-6.5z"/>') + '送出</button>' +
      '<p class="fb-note">' + (canSend() ? '送出後可以在「我的回報」看到處理進度和回覆。' : '<b>現在連不到官方後端</b>（還沒登入，或後端還沒部署）：會先存在這台裝置。未登入時建立的回報需登入後到「我的回報」確認補送。') + '</p></div>';
    var ti = document.getElementById('fbtitle'), bd = document.getElementById('fbbody'), ct = document.getElementById('fbcontact');
    ti.addEventListener('input', function () { S.title = ti.value; });
    ct.addEventListener('input', function () { S.contact = ct.value; });
    bd.addEventListener('input', function () { S.body = bd.value; document.getElementById('fbcount').textContent = bd.value.length + ' / 4000'; });
    document.getElementById('fbfile').addEventListener('change', function (e) { var f = e.target.files && e.target.files[0]; if (f) shrink(f); });
    document.getElementById('fbdet').addEventListener('toggle', function (e) { if (e.target.open) showDiag(); });
  }
  function getDiag() {
    if (S.diag) return Promise.resolve(S.diag);
    if (!DIAG) return Promise.resolve({ note: '診斷資訊模組沒有載入' });
    return Promise.resolve().then(function () { return DIAG.snapshot(); }).then(function (d) { if (FROM) d.from = FROM; S.diag = d; return d; });
  }
  function showDiag() { getDiag().then(function (d) { var p = document.getElementById('fbpre'); if (p) p.textContent = JSON.stringify(d, null, 2); }, function () { toast('無法讀取診斷資訊'); }); }
  // 截圖：縮到長邊 1280、轉 JPEG（太大就再縮）
  function shrink(file) {
    var img = new Image(), u = URL.createObjectURL(file);
    img.onload = function () {
      var out = '', sizes = [[1280, 0.82], [1024, 0.72], [800, 0.62]];
      for (var i = 0; i < sizes.length; i++) {
        var k = Math.min(1, sizes[i][0] / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        out = c.toDataURL('image/jpeg', sizes[i][1]);
        if (out.length < 850000) break;
      }
      URL.revokeObjectURL(u);
      if (out.length >= 850000) { toast('這張圖太大了，換一張小一點的'); return; }
      S.shot = out; renderWrite();
    };
    img.onerror = function () { URL.revokeObjectURL(u); toast('這張圖讀不出來（HEIC 請先轉成 JPG）'); };
    img.src = u;
  }
  function send(btn) {
    var body = S.body.trim();
    if (body.length < 4) { toast('內容寫多一點點，我們才看得懂'); document.getElementById('fbbody').focus(); return; }
    if (!sameOwner()) { toast('帳號已變更，請重新開啟回報頁。'); return; }
    if (S.sending) return;
    S.sending = true; btn.disabled = true; btn.textContent = '送出中…';
    var consent = view.querySelector('[data-f="diag"]');
    consent.disabled = true;
    function failed(message) {
      S.sending = false;
      consent.disabled = false;
      btn.disabled = false;
      btn.textContent = '送出';
      toast(message);
    }
    (S.diagOn ? getDiag() : Promise.resolve(null)).then(function (d) {
      var payload = { requestId: requestId(), kind: S.kind, title: S.title.trim(), body: body, contact: S.contact.trim(), page: d ? lastPage(d) : '', diag: d, shot: S.shot };
      function keep() {
        try { storePending(payload); }
        catch { failed('無法儲存待送回報，請檢查空間或先補送舊回報。'); return; }
        done(true);
      }
      if (!canSend()) { keep(); return; }
      OF.feedback(payload).then(function () { done(false); }, function (e) {
        if (!e || !e.status || e.status >= 500) { keep(); return; }        // 連不到或後端壞了：先存起來
        failed(e.message || '沒有送出');
      });
    }, function () { failed('無法讀取診斷資訊，請重試或關閉附加診斷。'); });
  }
  function done(queued) {
    S.sending = false; S.title = ''; S.body = ''; S.shot = null; S.diagOn = false; S.diag = null; S.list = null;
    view.innerHTML = '<div class="fb-done"><span class="fb-seal">' + svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>') + '</span><b>' + (queued ? '先存在這台裝置了' : '收到了，謝謝你') + '</b>' +
      '<p>' + (queued ? (owner ? '下次用同一帳號開啟回報頁會自動補送。' : '請登入後到「我的回報」確認補送。') : '我們會一則一則看。處理的進度和回覆，<br>都會出現在「我的回報」。') + '</p>' +
      '<div><button type="button" class="fb-btn" data-f="tab" data-t="mine">看我的回報</button> <button type="button" class="fb-btn" data-f="again">再寫一則</button></div></div>';
  }
  // 存在這台裝置、還沒送出的
  var flushing = null;
  async function sendPending() {
    var sent = 0;
    var pending = queue();
    if (!canSend()) return 0;
    var updated = false;
    for (var entry of pending) {
      if (entry && typeof entry.body === 'string' && !entry.requestId) {
        entry.requestId = requestId();
        updated = true;
      }
    }
    if (updated) {
      try { localStorage.setItem(queueKey, JSON.stringify(pending)); }
      catch { toast('無法保存回報編號，請稍後再試。'); return 0; }
    }
    for (var item of pending) {
      if (!canSend()) break;
      if (!item || typeof item.body !== 'string') continue;
      var payload = Object.assign({}, item);
      // 舊資料無法判斷是否主動同意附加診斷。
      if (item.diagConsent !== true) {
        payload.diag = null;
        if (item.kind !== 'report') payload.page = '';
      }
      delete payload.diagConsent;
      try { await OF.feedback(payload); } catch { continue; }
      sent++;
      try {
        var rows = readQueue();
        var saved = JSON.stringify(item);
        var index = rows.findIndex(function (row) { return JSON.stringify(row) === saved; });
        if (index < 0) continue;
        rows.splice(index, 1);
        localStorage.setItem(queueKey, JSON.stringify(rows));
      } catch {
        toast('已送出，但無法更新本機待送紀錄。');
        return sent;
      }
    }
    if (sent) toast('補送了 ' + sent + ' 則回報');
    return sent;
  }
  function flush() {
    if (flushing) return flushing;
    var task = navigator.locks ? navigator.locks.request(queueKey, sendPending) : sendPending();
    flushing = task.finally(function () { flushing = null; });
    return flushing;
  }

  // ---------- 我的回報 ----------
  function renderMine() {
    var q = queue();
    var legacy = canSend() && unassigned() ? '<div class="fb-queue">這台裝置有未綁定帳號的待送回報。<button type="button" class="fb-btn" data-f="adopt">確認歸屬並補送</button></div>' : '';
    view.innerHTML = '<div>' + legacy + (q.length && canSend() ? '<div class="fb-queue">還有 ' + q.length + ' 則存在這台裝置、還沒送出。<button type="button" class="fb-btn" data-f="flush" style="height:32px;margin:6px 0 0">現在送出</button></div>' : '') + '<div id="fblist"><p class="fb-empty">讀取中…</p></div></div>';
    if (!canSend()) { document.getElementById('fblist').innerHTML = '<p class="fb-empty"><b>Not yet.</b>登入餘溫、連上官方後端之後，送出的回報和回覆會顯示在這裡。</p>'; return; }
    OF.myFeedback().then(function (r) {
      var list = (r && r.list) || [], sn = seen(), el = document.getElementById('fblist'); if (!el) return;
      S.list = list;
      el.innerHTML = list.length ? list.map(function (f, i) {
        var k = KINDS.filter(function (x) { return x[0] === f.kind; })[0] || KINDS[3];
        return '<article class="fb-item" style="animation-delay:' + Math.min(i, 6) * 40 + 'ms"><header><span class="fb-tag ' + esc(f.kind) + '">' + k[1] + '</span><span class="fb-st ' + esc(f.status) + '">' + (STATUS[f.status] || f.status) + '</span><small>' + when(f.created_at) + '</small></header>' +
          (f.title ? '<h3>' + esc(f.title) + '</h3>' : '') + '<p>' + esc(f.body) + '</p>' +
          (f.reply ? '<div class="fb-reply"><small>營運方的回覆 · ' + when(f.replied_at) + '</small>' + esc(f.reply) + '</div>' : '') + '</article>';
      }).join('') : '<p class="fb-empty"><b>Nothing yet.</b>還沒有送出過回報。</p>';
      list.forEach(function (f) { if (f.reply) sn[f.id] = 1; }); lsSet('warmth.feedback.seen', JSON.stringify(sn));
      badge(false);
    }, function (e) { var el = document.getElementById('fblist'); if (el) el.innerHTML = '<p class="fb-empty">' + esc(e && e.message ? e.message : '讀不到') + '</p>'; });
  }
  function badge(on) { var b = document.getElementById('fbbadge'); if (b) b.hidden = !on; }
  function checkReplies() {
    if (!canSend()) return;
    OF.myFeedback().then(function (r) { var sn = seen(); badge(((r && r.list) || []).some(function (f) { return f.reply && !sn[f.id]; })); }, function () {});
  }

  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-f]'); if (!b || !root.contains(b)) return;
    if (S.sending) return;
    var a = b.getAttribute('data-f');
    if (a === 'back') W.back();
    else if (a === 'tab') setTab(b.getAttribute('data-t'));
    else if (a === 'kind') { S.kind = b.getAttribute('data-k'); Array.prototype.forEach.call(root.querySelectorAll('.fb-kind'), function (x) { x.setAttribute('aria-pressed', String(x === b)); }); var bd = document.getElementById('fbbody'); if (bd) bd.placeholder = PH[S.kind]; }
    else if (a === 'noshot') { S.shot = null; renderWrite(); }
    else if (a === 'diag') { S.diagOn = !S.diagOn; b.setAttribute('aria-checked', String(S.diagOn)); }
    else if (a === 'send') send(b);
    else if (a === 'again') setTab('write');
    else if (a === 'adopt' && canSend()) {
      if (!window.confirm('舊版或未登入時的回報可能含有私人內容。確定這些回報都屬於你，並要用目前帳號補送嗎？')) return;
      try {
        var items = JSON.parse(localStorage.getItem(legacyKey) || '[]');
        var current = readQueue();
        if (!Array.isArray(items) || !sameOwner() || current.length + items.length > 10) {
          toast('請先補送目前帳號的回報，再試一次。'); return;
        }
        localStorage.setItem(queueKey, JSON.stringify(current.concat(items)));
        localStorage.removeItem(legacyKey);
      } catch { toast('無法更新待送回報。'); return; }
      flush().then(renderMine);
    }
    else if (a === 'flush') flush().then(function () { renderMine(); });
  });

  setTab(H.mine ? 'mine' : 'write');
  flush().then(checkReplies);
  window.__fb = { S: S, setTab: setTab, flush: flush };
})();
