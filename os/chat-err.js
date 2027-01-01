/* 聊天室：AI 回覆沒送出時的錯誤卡（WARMTH OS · 私聊與群聊共用）
   - 原因由後端分好類（index.app.js 的 ywErrOf，外殼的 window.YWErr），存在那則系統訊息的 meta：
     errKind／errTitle／errHint／errDetail／errActs、retry.turnId。舊的訊息沒有這些欄位：用外殼的 YWErr.classify 從內容（「…的訊息沒送出：…」）分類。
   - 卡片：一句原因、一行怎麼辦、「詳細」展開服務商的原話（像金鑰的字串已經遮掉），按鈕：
     重試（重新生成那一輪；之後你又說了話就不放，免得回覆插到後面）、去設定（AI 設定）、聊天設定、查看額度／去充值（餘溫商城）、登入。
   - 私聊（Main.dc.html）：包一層 renderVals，把錯誤的系統訊息換成卡片的欄位（模板的 m.xErr 區塊）。
     群聊（Group.html）：group.js 呼叫 YWChatErr.of(m) 與 YWChatErr.html(...)。
   - 長按卡片：複製、重試、刪除（chat-menu.js、group.js）。重試中按鈕會鎖住；後端換成新的一版時，舊的那張卡會跟著那一版一起消失。
   - 簡體由 yw-hans.js 自動轉，這裡只寫繁體。 */
(function () {
  'use strict';
  if (window.YWChatErr) return;

  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function topW() { try { return window.top || window; } catch (e) { return window; } }
  function billingText(key,fallback) {
    return window.WarmthI18n?.t('chat.billing.'+key, fallback) || fallback;
  }
  function localInfo(x) {
    if (x.kind !== 'billing_pending' && x.kind !== 'charge_conflict') return x;
    const pending = x.kind === 'billing_pending';
    x.title = billingText(pending ? 'pending' : 'conflict', x.title);
    x.hint = billingText(x.acts.includes('quota') ? 'usage' : pending ? 'review' : 'reuse', x.hint);
    return x;
  }
  var LEGACY = /^（[^）]{0,60}?訊息沒送出：/;
  var LABEL = { continue: '繼續生成', retry: '重試', settings: '去設定', chat: '聊天設定', get quota() { return billingText('quota','查看額度'); }, get ledger() { return billingText('ledger','核對明細'); }, topup: '去充值', login: '登入' };
  var ORDER = ['continue', 'retry', 'chat', 'quota', 'ledger', 'topup', 'login', 'settings'];
  var IC = {
    key: 'M10.8 12.2 20 3M17 6l2.5 2.5M14.5 8.5l2 2M8 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    coin: 'M4 7.5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 7.5l11-3v3M16 13.5h.01',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2',
    wifi: 'M3 3l18 18M8.5 16.5a5 5 0 0 1 6.2-.6M5 12.6a10 10 0 0 1 4.6-2.4M14.6 10.3a10 10 0 0 1 4.4 2.3M2 9a15 15 0 0 1 4-2.4M10.4 5.1A15 15 0 0 1 22 9M12 20h.01',
    cloud: 'M7 18.5a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.4 1.6 3.8 3.8 0 0 1-.3 7.4zM12 10.5v3M12 16v.01',
    shield: 'M12 3 5 6v5.5c0 4.4 3 8 7 9.5 4-1.5 7-5.1 7-9.5V6zM12 8.5v4M12 15.5v.01',
    lines: 'M4 6h16M4 10h16M4 14h10M4 18h6M17 15l3 3-3 3',
    cube: 'M12 3 4 7.5v9L12 21l8-4.5v-9zM4 7.5 12 12l8-4.5M12 12v9',
    alert: 'M12 4.5 2.8 19.5h18.4zM12 10v4M12 17v.01'
  };
  var KIND_IC = { auth: 'key', login: 'key', relogin: 'key', balance: 'coin', quota: 'coin', billing_pending: 'clock', charge_conflict: 'alert', coins: 'coin', timeout: 'clock', rate: 'clock', offline: 'wifi', network: 'wifi', cors: 'wifi',
    server: 'cloud', official_down: 'cloud', official_off: 'cloud', filter: 'shield', adult: 'shield', context: 'lines', model: 'cube', request: 'cube', empty: 'cube', url: 'cube', region: 'cube', cut: 'lines' };
  function icon(kind) { return IC[KIND_IC[kind]] || IC.alert; }

  // 這則系統訊息是不是「AI 回覆沒送出」；是的話回傳 { kind, title, hint, detail, acts }
  function infoOf(meta, text) {
    meta = meta || {};
    text = String(text || '');
    if (!meta.error && !LEGACY.test(text)) return null;
    if (meta.errKind) return localInfo({ cut: !!meta.cut || meta.errKind === 'cut', kind: String(meta.errKind), title: String(meta.errTitle || '這句沒有送出'), hint: String(meta.errHint || ''), detail: String(meta.errDetail || ''), acts: Array.isArray(meta.errActs) ? meta.errActs.slice() : ['retry', 'settings'] });
    var E = null;
    try { E = topW().YWErr || null; } catch (e) { E = null; }
    if (E && typeof E.classify === 'function') {
      try { var x = E.classify(text); return localInfo({ kind: x.kind, title: x.title, hint: x.hint || '', detail: x.detail || '', acts: (x.acts || []).slice() }); } catch (e) { /* 用下面的 */ }
    }
    return { kind: 'unknown', title: '這句沒有送出', hint: '', detail: text.replace(/^（|）$/g, '').replace(/^[^：]{0,48}?訊息沒送出：/, ''), acts: ['retry', 'settings'] };
  }
  // 後端的訊息（{ kind, sender, content, meta, turnId }）
  function of(m) {
    if (!m || (m.kind !== 'system' && m.sender !== 'system')) return null;
    return infoOf(m.meta, m.content);
  }
  // 複製用的文字：原因＋怎麼辦＋原話
  function plain(info) { return [info.title, info.hint, info.detail].filter(Boolean).join('\n'); }

  // 卡片的 HTML（群聊用；私聊走模板）。o：{ id, retry, busy, open }
  function html(info, o) {
    o = o || {};
    var ok = function (k) { return ((k !== 'retry' && k !== 'continue') || o.retry) && (k !== 'chat' || o.chat !== false); };
    var acts = ORDER.filter(function (k) { return info.acts.indexOf(k) >= 0 && ok(k); });
    var pri = info.acts.filter(ok)[0] || '';
    var id = esc(o.id || '');
    return '<div class="xe-card xe-' + esc(info.kind) + (o.busy ? ' xe-busy' : '') + '" data-mid="' + id + '" role="group" aria-label="' + esc((o.replyPending ? '角色未回覆：' : '沒送出：') + info.title + (info.hint ? '。' + info.hint : '')) + '">' +
      '<div class="xe-hd"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + icon(info.kind) + '"/></svg><b>' + esc(info.title) + '</b></div>' +
      (info.hint ? '<p class="xe-hint">' + esc(info.hint) + '</p>' : '') +
      (info.detail ? '<button type="button" class="xe-more" data-xe="more" data-xid="' + id + '" aria-expanded="' + (o.open ? 'true' : 'false') + '"><span>' + (o.open ? billingText('less','收起') : billingText('more','詳細')) + '</span><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>' +
        (o.open ? '<p class="xe-det">' + esc(info.detail) + '</p>' : '') : '') +
      (acts.length ? '<div class="xe-acts">' + acts.map(function (k) {
        var busy = (k === 'retry' || k === 'continue') && o.busy;
        return '<button type="button" class="xe-btn' + (k === pri ? ' xe-p' : '') + '" data-xe="' + k + '" data-xid="' + id + '"' + (busy ? ' disabled' : '') + '>' + (busy ? (k === 'continue' ? '生成中…' : '重試中…') : (k === 'retry' && info.cut ? '重新生成' : LABEL[k])) + '</button>';
      }).join('') + '</div>' : '') +
      '</div>';
  }

  function nav(p) {
    var W = window.WOS;
    try { if (W && W.go) { W.go(p); return; } } catch (e) { /* 改用一般換頁 */ }
    location.href = p;
  }
  // 卡片上除了「重試」「詳細」以外的按鈕。o：{ flash, chatSettings }
  function go(k, o) {
    o = o || {};
    if (k === 'settings') { nav('AI.html'); return; }
    if (k === 'quota' || k === 'ledger') {
      if (W?.isCurrentProfile?.() === false) return;
      if (W?.page === 'Main' && !W.nested && W.openNested) {
        try {
          sessionStorage.setItem('warmth.store.center', k === 'quota' ? 'usage' : 'ledger');
          W.openNested('Wallet');
          return;
        } catch { try { sessionStorage.removeItem('warmth.store.center'); } catch {} }
      }
      nav(k === 'quota' ? 'Store.html#usage' : 'Store.html#wallet-chat-bill');
      return;
    }
    if (k === 'topup') { nav('Store.html#topup'); return; }
    if (k === 'chat') { if (o.chatSettings) o.chatSettings(); else nav('AI.html'); return; }
    if (k === 'login') {
      // 登入在開場畫面（index.html 設定的 YOWEN_GATE_URL）；登入完會回到這裡
      var T = topW();
      try { T.location.assign(T.YOWEN_GATE_URL || new URL('intro/', T.location.href).href); } catch (e) { if (o.flash) o.flash('重新整理之後登入，再回來重試'); }
    }
  }

  window.YWChatErr = { of: of, infoOf: infoOf, html: html, go: go, plain: plain, icon: icon, LABEL: LABEL };

  // ============================================================
  // 私聊（Main.dc.html）：系統訊息 → 錯誤卡
  // adapters.js 的 mapMsg 在錯誤的系統訊息上放 m.err = { meta, text }
  // ============================================================
  var W = window.WOS;
  if (!W || !W.adapt) return;
  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__xe) return;
    var root = W.root();
    if (!root || !W.live) return;
    inst.__xe = true;
    var open = {}, busy = {};
    function thread(who) { return (inst.state.threads && inst.state.threads[who]) || []; }
    function byId(who, id) { var l = thread(who); for (var i = 0; i < l.length; i++) if (String(l[i].id) === String(id)) return l[i]; return null; }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }
    document.addEventListener('warmth:lang', refresh);
    function keyOf(m) { return String(m.sid || m.id); }
    function info(m) { return m && m.err ? infoOf(m.err.meta, m.err.text) : null; }
    // 只有最後一段（之後你沒有再說話）的錯誤卡放「重試」：重新生成的回覆會排在最後面
    function canRetry(m, later) { var x = info(m); return !!(x && (x.acts.indexOf('retry') >= 0 || x.acts.indexOf('continue') >= 0) && m.turn && m.sid && !later); }

    var prev = inst.renderVals;
    inst.renderVals = function () {
      var v = prev.apply(this, arguments);
      try {
        var s = inst.state, who = s.who, list = thread(who);
        if (v && Array.isArray(v.msgs)) {
          var later = new Array(list.length), me = false;
          for (var j = list.length - 1; j >= 0; j--) { later[j] = me; if (list[j] && list[j].from === 'me') me = true; }
          v.msgs.forEach(function (vm, i) {
            var m = list[i];
            if (!vm || !m || m.from !== 'sys' || !m.err) return;
            var x = info(m); if (!x) return;
            var k = keyOf(m), b = !!busy[k], op = !!open[k] && !!x.detail, has = function (a) { return x.acts.indexOf(a) >= 0; };
            var rt = canRetry(m, later[i]), ch = has('chat') && typeof inst.__chatSettings === 'function';
            var ct = rt && has('continue');   // 繼續生成：跟重試一樣，之後你又說了話就不放
            var acts = { xeCont: ct, xeRetry: rt, xeChat: ch, xeQuota: has('quota'), xeLedger: has('ledger'), xeTopup: has('topup'), xeLogin: has('login'), xeSet: has('settings') || (has('chat') && !ch) };
            // 實心的主要按鈕：這類錯誤最該做的那一個（金鑰錯是「去設定」、額度用完是「查看額度」…）
            var shown = x.acts.filter(function (a) { return a === 'retry' ? rt && has('retry') : a === 'continue' ? ct : a === 'chat' ? ch : true; }), pri = shown[0] || '';
            acts.xeRetry = rt && has('retry');
            ['Cont:continue', 'Retry:retry', 'Chat:chat', 'Quota:quota', 'Ledger:ledger', 'Topup:topup', 'Login:login', 'Set:settings'].forEach(function (s) { var q = s.split(':'); vm['xe' + q[0] + 'P'] = pri === q[1] ? 'xe-p' : ''; });
            Object.assign(vm, acts, {
              isSys: false, xErr: true, xid: String(m.id), xErrCls: 'xe-' + x.kind + (b ? ' xe-busy' : ''), xErrIc: icon(x.kind),
              xErrTitle: x.title, xErrHint: x.hint, xErrHintOn: !!x.hint, xErrDetOn: !!x.detail, xErrOpen: op, xErrOpenA: op ? 'true' : 'false', xErrMoreT: op ? billingText('less','收起') : billingText('more','詳細'), xErrDetail: x.detail,
              xeLedgerT: LABEL.ledger, xeQuotaT: LABEL.quota,
              xeBusy: b, xeRetryT: b ? (busy[k] === 'continue' ? '重新生成' : '重試中…') : (x.cut ? '重新生成' : '重試'), xeContT: b && busy[k] === 'continue' ? '生成中…' : '繼續生成', xErrActsOn: acts.xeCont || acts.xeRetry || acts.xeChat || acts.xeQuota || acts.xeLedger || acts.xeTopup || acts.xeLogin || acts.xeSet,
              xErrAria: '沒送出：' + x.title + (x.hint ? '。' + x.hint : '') + '。長按可以複製'
            });
          });
        }
      } catch (e) { console.warn('[chat-err]', e); }
      return v;
    };

    function retry(who, m) {
      var k = keyOf(m);
      if (busy[k] || !m.turn) return;
      busy[k] = Date.now(); refresh();
      W.api('/api/turns/' + encodeURIComponent(m.turn) + '/regenerate', { body: {} }).then(function () {
        // 後端換成新的一版：這張卡跟舊的那一版一起從畫面上拿掉（messages_removed → 重新載入）。萬一一直沒動靜，二十秒後按鈕回來
        setTimeout(function () { if (busy[k]) { delete busy[k]; refresh(); } }, 20000);
      }, function (e) { delete busy[k]; refresh(); flash('沒辦法重試：' + (e && e.message ? e.message : '連線失敗')); });
    }
    // 繼續生成：TA 從被切斷的地方接著說完（後端 /api/turns/:id/continue；同一句不會再扣虹幣）
    function cont(who, m) {
      var k = keyOf(m);
      if (busy[k] || !m.turn) return;
      busy[k] = 'continue'; refresh();
      W.api('/api/turns/' + encodeURIComponent(m.turn) + '/continue', { body: { noticeId: m.sid } }).then(function () {
        // 後端先把這張卡拿掉（messages_removed），接著說的話會照常一則一則進來；萬一一直沒動靜，二十秒後按鈕回來
        setTimeout(function () { if (busy[k]) { delete busy[k]; refresh(); } }, 20000);
      }, function (e) { delete busy[k]; refresh(); flash('沒辦法繼續：' + (e && e.message ? e.message : '連線失敗')); });
    }
    function act(a, who, m) {
      if (!m || !m.err) return;
      if (a === 'more') { var k = keyOf(m); open[k] = !open[k]; refresh(); return; }
      if (a === 'retry') { retry(who, m); return; }
      if (a === 'continue') { cont(who, m); return; }
      go(a, { flash: flash, chatSettings: typeof inst.__chatSettings === 'function' ? function () { inst.__chatSettings(who); } : null });
    }
    // 長按選單（chat-menu.js）用
    inst.__errInfo = function (m) { return info(m); };
    inst.__errCanRetry = function (who, m) {
      var l = thread(who), at = -1;
      for (var i = 0; i < l.length; i++) if (l[i] === m || String(l[i].id) === String(m.id)) at = i;
      var later = false;
      for (var j = at + 1; j < l.length && at >= 0; j++) if (l[j].from === 'me') later = true;
      return canRetry(m, later);
    };
    inst.__errAct = act;

    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-xe]');
      if (!b || !root.contains(b) || b.disabled) return;
      e.preventDefault(); e.stopPropagation();
      var who = inst.state.who;
      act(b.getAttribute('data-xe'), who, byId(who, b.getAttribute('data-xid')));
    });
    refresh();
  });
})();
