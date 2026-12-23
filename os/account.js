/* 帳號與安全（os/Account.dc.html；設定 › 帳號與錢包 › 帳號與安全）
   * 帳號名片：名字、遮住的郵箱或手機號（可以按「顯示」）、帳號 ID 前 8 碼、建立日期。
   * 登入方式：郵箱（更換，等待確認的狀態）、手機號（加上、更換、移除；移除前要還有郵箱可以登入）、密碼（設定或更改，規則當場打勾；
     太久沒登入時 Supabase 會要求先收一組驗證碼）、Google（yowen-auth-config.js 有開才出現）。
   * 名字跟著帳號（Supabase 的 user_metadata，換裝置也認得）；頭像存在這台裝置，開了雲端存檔才會同步——畫面上照實說。
   * 登出這台、登出所有裝置（signOut scope:global）。
   * 匯出資料（這台的備份檔）、刪除帳號：先說清楚刪掉什麼、匿名保留什麼（已付款的訂單）、這台裝置怎麼辦，
     再用驗證碼（郵箱；沒有郵箱就用簡訊）確認是本人，送到後端 account 函式（supabase/functions/account）。
   登入介面是外殼的 YowenID.provider()（yowen-supabase.js 的 create()）；錯誤說法也在那裡，這裡直接顯示 error.message。
   不印出郵箱、號碼、驗證碼或憑證。 */
(function () {
  'use strict';
  var d = document, W = window.WOS || null;
  function $(id) { return d.getElementById(id); }
  var view = $('acview'), sheetWrap = $('acsheet'), toastEl = $('actoast');
  var TOP = (function () { try { return window.top && window.top.document ? window.top : window; } catch (e) { return window; } })();
  var CFG = TOP.YOWEN_AUTH_CONFIG || window.YOWEN_AUTH_CONFIG || {};
  var PH = (TOP.YowenSupabaseAuth && TOP.YowenSupabaseAuth.phone) || (window.YowenSupabaseAuth && window.YowenSupabaseAuth.phone) || null;
  var ID = TOP.YowenID || null;
  var P = null, U = null, reveal = false, offline = false;

  // ---------- 小工具 ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function maskEmail(e) { var p = String(e || '').split('@'); if (!p[1]) return e || ''; var n = p[0]; return (n.length <= 2 ? n[0] + '•' : n.slice(0, 2) + '•••' + n.slice(-1)) + '@' + p[1]; }
  function maskPhone(v) { return PH ? PH.mask(v) : String(v || '').replace(/^(\+\d{1,3})\d+(\d{3})$/, '$1 ••• $2'); }
  function day(iso) { var t = Date.parse(iso || ''); if (!t) return ''; var x = new Date(t); return x.getFullYear() + '/' + String(x.getMonth() + 1).padStart(2, '0') + '/' + String(x.getDate()).padStart(2, '0'); }
  var toastT = 0;
  function toast(msg) { if (!msg) return; toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 2600); }
  function busy(btn, on) { if (!btn) return; btn.classList.toggle('busy', on); btn.disabled = on; }
  function validEmail(t) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t) && t.length <= 254; }
  function validPass(p) { return p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p); }
  function msgOf(x, fallback) { return (x && x.message) || fallback || '沒有成功，請再試一次。'; }
  var ICON = {
    mail: 'M4 6.5h16v11H4zM4.5 7l7.5 6 7.5-6',
    phone: 'M7.5 3.5h9v17h-9zM11 17.5h2',
    key: 'M14.5 4a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM10.6 13.4 4 20M6.5 17.5 9 20M14.5 7.5h.01',
    g: 'M12 4a8 8 0 1 0 7.8 9.8H12v-3.3h7.8',
    user: 'M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20a7 7 0 0 1 14 0',
    img: 'M4 5.5h16v13H4zM4 15l4.5-4 4 3.5 3-2.5L20 15.5M15.5 9h.01',
    out: 'M15 4.5H6.5v15H15M10 12h9M16 8.5 19.5 12 16 15.5',
    all: 'M3.5 6.5h11v8h-11zM9.5 17.5h11v-8M7 14.5v3M12 20h6',
    down: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14',
    trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5'
  };
  function svg(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICON[k] + '"/></svg>'; }
  function row(a, icon, title, sub, go, cls, subCls) {
    return '<button type="button" class="ac-row ' + (cls || '') + '" data-a="' + a + '"><span class="ac-ic">' + svg(icon) + '</span><span class="ac-rt"><b>' + title + '</b>' +
      (sub ? '<small class="' + (subCls || '') + '">' + sub + '</small>' : '') + '</span>' + (go ? '<span class="ac-go' + (go.dim ? ' dim' : '') + '">' + esc(go.t || go) + '</span>' : '') + '</button>';
  }
  function localProfile() { try { return JSON.parse(localStorage.getItem('warmth.profile') || 'null') || {}; } catch (e) { return {}; } }
  var phoneOn = CFG.phoneEnabled === true;

  // ---------- 後端（刪除帳號、移除手機號）：Supabase Edge Function「account」 ----------
  function fnUrl(path) { return String(CFG.supabaseUrl || '').replace(/\/+$/, '') + '/functions/v1/account' + path; }
  function callFn(method, path, body) {
    return Promise.resolve(P.accessToken()).then(function (tok) {
      if (!tok) throw Object.assign(new Error('登入已過期，請重新登入。'), { kind: 'session' });
      return fetch(fnUrl(path), { method: method, headers: { Authorization: 'Bearer ' + tok, apikey: String(CFG.supabasePublishableKey || ''), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok || j.ok === false) {
          var code = j.error || (r.status === 404 ? 'not_ready' : 'server');
          var m = code === 'not_ready' ? '這個功能的後端還沒設定好，請到「錯誤回報與建議」告訴我們。' : (j.message || '沒有成功，請稍後再試。');
          throw Object.assign(new Error(m), { code: code, status: r.status, data: j });
        }
        return j;
      });
    }, function (e) { if (e && (e.kind || e.code)) throw e; throw Object.assign(new Error('連不上網路，請檢查後再試。'), { code: 'network' }); });
  }

  // ---------- 畫面：主頁 ----------
  function loginLine() {
    if (U.email) return reveal ? U.email : maskEmail(U.email);
    if (U.phone) return reveal ? U.phone : maskPhone(U.phone);
    return '';
  }
  // 密鑰、裝置授權與本機備份都留在原機。只交給最上層的雲端控制器核對版本與執行還原。
  var moving = false, googleReady = false;
  function migrationCard() {
    if (!TOP.YWCloud?.transfer) return '';
    return '<section class="ac-move" aria-labelledby="acMoveTitle">' +
      '<div class="ac-move-head"><h2 id="acMoveTitle">' + svg('all') + '跨裝置接續</h2>' +
      '<button type="button" data-a="cloud">管理存檔</button></div>' +
      '<p id="acMoveState" role="status"></p><p id="acMoveSource"></p>' +
      '<div class="ac-move-actions"><button class="ac-btn" type="button" data-a="send"></button>' +
      '<button class="ac-btn ghost" type="button" data-a="receive">從雲端取回</button></div>' +
      '<details><summary>換機步驟與同步範圍</summary>' +
      '<ol><li>先在舊裝置儲存遊戲，開啟雲端存檔並同步，確認雲端版本的裝置與時間。</li>' +
      '<li>在新手機、平板或電腦登入同一帳號，切到相同身分，按「從雲端取回」。</li>' +
      '<li>核對兩邊的版本再選「用雲端的存檔」。確認資料齊全後，再清除舊機資料。</li></ol>' +
      '<p>角色、聊天、記憶、已儲存的遊戲進度和多數偏好會同步。相簿需另行同步。裝置權限、連線密鑰和本機備份不會移轉。雲端存檔沒有端對端加密。</p>' +
      '<button type="button" data-a="cloud-history">查看歷史版本</button></details></section>';
  }
  function paintTransfer() {
    var card = view.querySelector('.ac-move');
    if (!card || !U || !TOP.YWCloud) return;
    var st = TOP.YWCloud.status(), meta = st.cloud;
    var blocked = moving || st.state === 'syncing';
    var send = card.querySelector('[data-a="send"]');
    send.textContent = st.state === 'wait' ? '選擇存檔' : st.on ? '立即同步' : '開啟雲端存檔';
    card.querySelectorAll('button').forEach(function (btn) { btn.disabled = blocked; });
    card.dataset.state = !navigator.onLine ? 'error' : st.current ? 'saved' : st.state;
    $('acMoveState').textContent = !navigator.onLine ? '目前離線，連上網路後再同步。' :
      st.state === 'signedout' && !offline ? '可檢查這個帳號的雲端存檔' : st.label;
    var date = meta && new Date(meta.at);
    var when = date && !isNaN(date.getTime()) ? date.toLocaleString('zh-TW', {
      month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false
    }) : '';
    $('acMoveSource').textContent = meta ? ['雲端版本 ' + meta.rev, meta.device, when].filter(Boolean).join(' · ') :
      '舊裝置先同步，新裝置登入同一帳號後取回。';
  }
  async function transfer(direction) {
    var c = TOP.YWCloud;
    if (moving || !c || !U) return;
    if (!navigator.onLine) return toast('請連上網路後再試');
    if (TOP.YWIdn?.isCurrent?.() === false || (TOP.YWIdn?.account && TOP.YWIdn.account !== U.id))
      return toast('帳號已變更，請重新開啟這一頁');
    if (direction === 'cloud') return c.open();
    if (direction === 'cloud-history') return c.history();
    moving = true;
    paintTransfer();
    var user = U.id;
    try {
      var result = await c.transfer(direction);
      if (U?.id !== user || TOP.YWIdn?.isCurrent?.() === false) return;
      var messages = {saved:'同步完成，可在其他裝置取回',pending:'仍有新變更，請等同步完成',
        busy:'請等目前的操作完成',signedout:'登入已過期，請重新登入',unavailable:'雲端服務尚未就緒，請稍後再試',
        empty:'尚無雲端存檔。請先在舊裝置開啟雲端存檔。',error:'無法確認雲端版本，請稍後重試'};
      if (messages[result]) toast(messages[result]);
    } catch (_) { toast('同步未完成，請稍後重試'); }
    finally { moving = false; paintTransfer(); }
  }
  function render() {
    if (!U) return;
    var lp = localProfile();
    var name = U.nick || lp.name || (U.email ? U.email.split('@')[0] : '餘溫旅人');
    var av = lp.avatar && /^data:image\/|^https?:/.test(lp.avatar) ? '<img alt="" src="' + esc(lp.avatar) + '">' : esc(String(name).slice(0, 1));
    var h = '';
    h += '<section class="ac-id"><span class="ac-av">' + av + '</span><div class="ac-id-tx"><b>' + esc(name) + '</b>' +
      '<div class="ac-login"><span id="aclogin">' + esc(loginLine()) + '</span><button type="button" class="ac-eye" data-a="reveal" aria-pressed="' + reveal + '">' + (reveal ? '隱藏' : '顯示') + '</button></div>' +
      '<div class="ac-meta"><span>帳號 ID <code>' + esc(String(U.id || '').slice(0, 8)) + '</code></span>' + (U.createdAt ? '<span>建立於 ' + day(U.createdAt) + '</span>' : '') + '</div></div></section>';
    if (offline) h += '<p class="ac-note warn">目前連不上登入服務，下面顯示的是這台裝置記得的資料；改密碼、換郵箱這些要連上網路才能做。</p>';
    if (!U.email && U.phone) h += '<div class="ac-note"><b>加上郵箱比較安心。</b>換了手機號或收不到簡訊時，還能用郵箱找回帳號，也能設定密碼。<div><button type="button" class="ac-link" data-a="email">加上郵箱</button></div></div>';

    h += migrationCard();
    // 登入方式
    h += '<h2 class="ac-sec">登入方式</h2><div class="ac-list">';
    if (U.email) {
      var esub = esc(reveal ? U.email : maskEmail(U.email)) + (U.confirmed ? '<span class="ac-tag">已驗證</span>' : '<span class="ac-tag off">還沒驗證</span>');
      if (U.newEmail) h += row('email-pending', 'mail', '郵箱', '等待確認新郵箱：' + esc(maskEmail(U.newEmail)) + '（輸入信裡的驗證碼才會換過去）', '輸入驗證碼', '', 'pend');
      else h += row('email', 'mail', '郵箱', esub, '更換');
    } else h += row('email', 'mail', '郵箱', '還沒有郵箱', '加上');
    if (U.phone || phoneOn) {
      if (U.newPhone) h += row('phone-pending', 'phone', '手機號', '等待確認新號碼：' + esc(maskPhone(U.newPhone)), '輸入驗證碼', '', 'pend');
      else if (U.phone) h += row('phone', 'phone', '手機號', esc(reveal ? U.phone : maskPhone(U.phone)) + (U.phoneConfirmed ? '<span class="ac-tag">已驗證</span>' : ''), phoneOn ? '更換' : { t: '已連結', dim: true });
      else h += row('phone', 'phone', '手機號', '加上之後，也可以用簡訊驗證碼登入', '加上');
    }
    if (U.email) {
      var psub = U.password === true ? '已設定。可以用郵箱＋密碼登入' : U.password === false ? '還沒設定：現在用驗證碼登入' : '如果還沒設定過，可以在這裡設定';
      h += row('password', 'key', '密碼', psub, U.password === true ? '更改' : '設定');
    } else h += row('password-need-email', 'key', '密碼', '密碼登入用郵箱：先加上郵箱才能設定', { t: '—', dim: true });
    if (googleReady) h += row('google', 'g', 'Google', U.google ? '已連結，可以用 Google 登入' : '連結後可以用 Google 登入', U.google ? { t: '已連結', dim: true } : '連結');
    h += '</div>';

    // 個人資料
    h += '<h2 class="ac-sec">個人資料</h2><div class="ac-list">';
    h += row('nick', 'user', '名字', U.nick ? esc(U.nick) + ' · 跟著帳號，換裝置也認得你' : (lp.name ? esc(lp.name) + ' · 只在這台裝置，點一下存進帳號' : '還沒取名字'), U.nick ? '修改' : (lp.name ? '存進帳號' : '設定'));
    h += row('avatar', 'img', '頭像', '存在這台裝置；開了雲端存檔，會跟著存檔一起同步', { t: '說明', dim: true });
    h += '</div>';

    // 裝置與登入
    h += '<h2 class="ac-sec">裝置與登入</h2><div class="ac-list">';
    h += row('logout', 'out', '退出登入', '登出這台裝置；這台的聊天和角色會留在這台', '');
    h += row('logout-all', 'all', '登出所有裝置', '手機、電腦、平板全部要重新登入；覺得帳號被別人用了時用這個', '');
    h += '</div>';

    // 資料
    h += '<h2 class="ac-sec">資料</h2><div class="ac-list">';
    h += row('backups', 'down', '存檔備份與還原', '這台每天自動備份一份；角色不見時可以從這裡換回來', '');
    h += row('export', 'down', '匯出資料', '含私人聊天、角色和一般設定。AI 服務金鑰只留在這台裝置。', '');
    h += row('delete', 'trash', '刪除帳號', '永久刪除帳號與雲端資料；刪除前會再跟你確認一次', '', 'bad');
    h += '</div>';
    h += '<p class="ac-foot">帳號 ID 是你的帳號在餘溫裡的編號，回報問題時可以附上前 8 碼；不要把驗證碼、密碼告訴任何人，餘溫不會跟你要。</p>';
    // 隱私權政策與使用條款（商店規定 App 內要找得到）：開在瀏覽器，不離開餘溫
    h += '<p class="ac-foot"><a href="https://watermelon0307.github.io/legal/privacy.html" target="_blank" rel="noopener">隱私權政策</a> · <a href="https://watermelon0307.github.io/legal/terms.html" target="_blank" rel="noopener">使用條款</a></p>';
    view.innerHTML = h;
    paintTransfer();
  }

  function stateOnly(title, body, actions) {
    view.innerHTML = '<div class="ac-note" style="margin-top:24px"><b>' + title + '</b><br>' + body + '</div>' + (actions || '');
  }

  // ---------- 面板 ----------
  var sheetOrigin = null;
  function openSheet(html, onMount) {
    clearTimeout(toastT);
    toastEl.classList.remove('on');
    toastEl.textContent = '';
    if (sheetWrap.hidden) sheetOrigin = d.activeElement;
    view.inert = d.querySelector('.ac-top').inert = true;
    sheetWrap.innerHTML = '<div class="ac-sheet" role="dialog" aria-modal="true" tabindex="-1" aria-labelledby="acSheetTitle">' + html + '</div>';
    sheetWrap.hidden = false;
    var sh = sheetWrap.firstChild;
    sh.querySelector('h2').id = 'acSheetTitle';
    sh.focus({ preventScroll: true });
    if (onMount) onMount(sh);
    var f = sh.querySelector('input');
    if (f) setTimeout(function () {
      if (f.isConnected && d.activeElement === sh) f.focus({ preventScroll: true });
    }, 280);
    return sh;
  }
  function closeSheet() {
    sheetWrap.hidden = true; sheetWrap.innerHTML = '';
    view.inert = d.querySelector('.ac-top').inert = false;
    if (sheetOrigin?.isConnected) sheetOrigin.focus({ preventScroll: true });
    sheetOrigin = null;
  }
  sheetWrap.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || e.isComposing || e.defaultPrevented) return;
    e.preventDefault(); e.stopPropagation(); closeSheet();
  });
  sheetWrap.addEventListener('click', function (e) { if (e.target === sheetWrap) closeSheet(); var c = e.target.closest && e.target.closest('[data-x]'); if (c) closeSheet(); });
  var CANCEL = '<button type="button" class="ac-btn ghost" data-x>取消</button>';
  function codeField(id) { return '<label class="ac-field"><span>6 位數驗證碼</span><input class="ac-in code" id="' + id + '" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*"></label>'; }
  function pwField(id, label, ac) { return '<label class="ac-field"><span>' + label + '</span><span class="ac-pw"><input class="ac-in" id="' + id + '" type="password" autocomplete="' + (ac || 'new-password') + '" maxlength="72"><button type="button" data-eye="' + id + '" aria-label="顯示密碼" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></svg></button></span></label>'; }
  sheetWrap.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-eye]'); if (!b) return;
    var inp = $(b.getAttribute('data-eye')); if (!inp) return;
    var on = inp.type === 'password'; inp.type = on ? 'text' : 'password'; b.setAttribute('aria-pressed', String(on));
  });
  function onlyDigits(inp) { inp.addEventListener('input', function () { var v = inp.value.replace(/\D/g, '').slice(0, 6); if (v !== inp.value) inp.value = v; }); }
  // 重新發送倒數
  function countdown(btn, label, n) {
    var left = n | 0, t = 0;
    function paint() { btn.disabled = left > 0; label.textContent = left > 0 ? left + ' 秒後可重新發送' : ''; }
    paint(); t = setInterval(function () { left = Math.max(0, left - 1); paint(); if (!left) clearInterval(t); }, 1000);
    return { stop: function () { clearInterval(t); } };
  }
  function refresh() {
    var owner = U?.id;
    return Promise.resolve(P.user()).then(function (u) {
      if (!U || U.id !== owner) return;
      if (!u || u.id !== owner) return clearAccount();
      U = u; offline = !!u.offline; render();
    }, function (e) { if (e?.kind === 'session') clearAccount(); else render(); });
  }
  function clearAccount() {
    U = null; reveal = false;
    closeSheet();
    stateOnly('請重新登入', '帳號已變更或登入已結束。');
  }

  // 密碼：新密碼 → 儲存；要先驗證時改問驗證碼（Secure password change）
  function sheetPassword() {
    var sh = openSheet('<h2>' + (U.password === true ? '更改密碼' : '設定密碼') + '</h2><p class="sub">設定後可以用「郵箱＋密碼」登入；驗證碼登入照樣能用。</p>' +
      pwField('pw1', '新密碼') + '<ul class="ac-rules" id="pwrules"><li data-r="len">至少 8 個字</li><li data-r="mix">英文字母和數字都要有</li></ul>' + pwField('pw2', '再輸入一次') +
      '<div id="pwnonce" hidden>' + codeField('pwcode') + '<p class="ac-hint" id="pwnoncehint"></p></div>' +
      '<p class="ac-err" id="pwerr" role="alert"></p><button type="button" class="ac-btn" id="pwgo"><i class="spin"></i><span>儲存</span></button>' + CANCEL);
    var p1 = $('pw1'), p2 = $('pw2'), err = $('pwerr'), go = $('pwgo'), needNonce = false;
    onlyDigits($('pwcode'));
    function rules() { var v = p1.value; $('pwrules').querySelector('[data-r=len]').classList.toggle('ok', v.length >= 8); $('pwrules').querySelector('[data-r=mix]').classList.toggle('ok', /[A-Za-z]/.test(v) && /\d/.test(v)); }
    p1.addEventListener('input', function () { err.textContent = ''; rules(); }); p2.addEventListener('input', function () { err.textContent = ''; });
    go.addEventListener('click', function () {
      err.textContent = '';
      if (!validPass(p1.value)) { err.textContent = '新密碼至少 8 個字，並同時有英文字母和數字。'; p1.focus(); return; }
      if (p1.value !== p2.value) { err.textContent = '兩次輸入的密碼不一樣。'; p2.focus(); return; }
      var nonce = needNonce ? $('pwcode').value : '';
      if (needNonce && !/^\d{6}$/.test(nonce)) { err.textContent = '請輸入 6 位數驗證碼。'; $('pwcode').focus(); return; }
      busy(go, true);
      Promise.resolve(P.setPassword(p1.value, nonce)).then(function (u) {
        if (u) U = u; closeSheet(); render(); toast('密碼已儲存');
      }, function (x) {
        busy(go, false);
        if (x && x.kind === 'reauth' && !needNonce) {
          return Promise.resolve(P.reauthenticate()).then(function () {
            needNonce = true; $('pwnonce').hidden = false;
            $('pwnoncehint').textContent = '為了安全，驗證碼已寄到 ' + (U.email ? maskEmail(U.email) : maskPhone(U.phone)) + '，輸入後再按一次儲存。';
            $('pwcode').focus();
          }, function (y) { err.textContent = msgOf(y); });
        }
        err.textContent = msgOf(x);
      });
    });
  }

  // 換郵箱／加上郵箱：寄驗證碼到新郵箱 → 輸入 → 換好
  function sheetEmail(pendingTo) {
    var add = !U.email;
    var sh = openSheet('<h2>' + (add ? '加上郵箱' : '更換郵箱') + '</h2><p class="sub">' + (add ? '加上郵箱後，可以用郵箱驗證碼登入、設定密碼，換手機號時也找得回帳號。' : '確認新郵箱之前，帳號還是用原本的郵箱登入。') + '</p>' +
      '<div id="em1"><label class="ac-field"><span>新郵箱</span><input class="ac-in" id="emin" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="name@example.com"></label></div>' +
      '<div id="em2" hidden><p class="ac-hint" id="emto"></p>' + codeField('emcode') + '<div class="ac-resend"><span id="emcount"></span><button type="button" id="emre" disabled>重新發送</button></div>' +
      '<p class="ac-hint">如果原本的郵箱也收到一封確認信，兩邊都要確認才會換好。</p></div>' +
      '<p class="ac-err" id="emerr" role="alert"></p><button type="button" class="ac-btn" id="emgo"><i class="spin"></i><span>寄驗證碼</span></button>' + CANCEL);
    var inp = $('emin'), err = $('emerr'), go = $('emgo'), target = pendingTo || '', cd = null;
    onlyDigits($('emcode'));
    function toCode(cool) {
      $('em1').hidden = true; $('em2').hidden = false; go.querySelector('span').textContent = '確認';
      $('emto').textContent = '驗證碼已寄到 ' + maskEmail(target) + '。';
      if (cd) cd.stop(); cd = countdown($('emre'), $('emcount'), cool || 0);
      setTimeout(function () { try { $('emcode').focus(); } catch (e) { /* 略過 */ } }, 50);
    }
    if (pendingTo) toCode(0);
    function send() {
      return Promise.resolve(P.changeEmail(target)).then(function (u) { if (u) U = u; toCode(60); }, function (x) { if (x && x.wait && cd == null) { /* 略過 */ } throw x; });
    }
    $('emre').addEventListener('click', function () { busy($('emre'), true); send().then(function () { busy($('emre'), false); toast('新的驗證碼已寄出'); }, function (x) { busy($('emre'), false); err.textContent = msgOf(x); }); });
    go.addEventListener('click', function () {
      err.textContent = '';
      if (!$('em2').hidden) {
        var code = $('emcode').value;
        if (!/^\d{6}$/.test(code)) { err.textContent = '請輸入信裡的 6 位數驗證碼。'; return; }
        busy(go, true);
        return Promise.resolve(P.verifyEmailChange(target, code)).then(function () { closeSheet(); toast('郵箱已確認'); return refresh(); }, function (x) { busy(go, false); err.textContent = msgOf(x); });
      }
      var v = String(inp.value || '').trim().toLowerCase();
      if (!validEmail(v)) { err.textContent = '這個郵箱看起來不太對，再檢查一次？'; inp.focus(); return; }
      if (v === U.email) { err.textContent = '這就是現在的郵箱。'; return; }
      target = v; busy(go, true);
      send().then(function () { busy(go, false); render(); }, function (x) { busy(go, false); err.textContent = msgOf(x); });
    });
  }

  // 加上／更換手機號：簡訊寄到新號碼 → 輸入 → 換好；可以移除（要還有郵箱能登入）
  function regionOptions(sel) {
    var allow = Array.isArray(CFG.phoneRegions) && CFG.phoneRegions.length ? CFG.phoneRegions : (PH ? Object.keys(PH.regions) : ['+886']);
    var last = ''; try { last = localStorage.getItem('warmth.cc') || ''; } catch (e) { last = ''; }
    return allow.map(function (cc) { var r = PH && PH.regions[cc]; return '<option value="' + esc(cc) + '"' + ((sel || last) === cc ? ' selected' : '') + '>' + esc(cc + ' ' + (r ? r.name : '')) + '</option>'; }).join('');
  }
  function sheetPhone(pendingTo) {
    var add = !U.phone, canRemove = !!U.phone && !!U.email && U.confirmed;
    openSheet('<h2>' + (add ? '加上手機號' : '更換手機號') + '</h2><p class="sub">' + (add ? '加上之後，可以用簡訊驗證碼登入。' : '確認新號碼之前，帳號還是原本的號碼。') + '</p>' +
      '<div id="ph1"><div class="ac-field"><span>手機號碼</span><div class="ac-phone"><select id="phcc" aria-label="國家或地區代碼">' + regionOptions(PH && pendingTo ? PH.regionOf(pendingTo) : '') + '</select><input class="ac-in" id="phin" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="手機號碼"></div></div></div>' +
      '<div id="ph2" hidden><p class="ac-hint" id="phto"></p>' + codeField('phcode') + '<div class="ac-resend"><span id="phcount"></span><button type="button" id="phre" disabled>重新發送</button></div></div>' +
      '<p class="ac-err" id="pherr" role="alert"></p><button type="button" class="ac-btn" id="phgo"><i class="spin"></i><span>傳送簡訊驗證碼</span></button>' +
      (canRemove && !pendingTo ? '<button type="button" class="ac-btn ghost" id="phrm">移除手機號</button>' : '') + CANCEL);
    var err = $('pherr'), go = $('phgo'), target = pendingTo || '', cd = null;
    onlyDigits($('phcode'));
    $('phin').addEventListener('input', function () { err.textContent = ''; });
    function toCode(cool) {
      $('ph1').hidden = true; $('ph2').hidden = false; go.querySelector('span').textContent = '確認';
      $('phto').textContent = '簡訊驗證碼已傳到 ' + maskPhone(target) + '。';
      if (cd) cd.stop(); cd = countdown($('phre'), $('phcount'), cool || 0);
      var rm = $('phrm'); if (rm) rm.hidden = true;
      setTimeout(function () { try { $('phcode').focus(); } catch (e) { /* 略過 */ } }, 50);
    }
    if (pendingTo) toCode(0);
    function send() { return Promise.resolve(P.changePhone(target)).then(function (r) { if (r && r.profile) U = r.profile; toCode((r && r.cooldown) || 60); }); }
    $('phre').addEventListener('click', function () { busy($('phre'), true); send().then(function () { busy($('phre'), false); toast('新的驗證碼已傳出'); }, function (x) { busy($('phre'), false); err.textContent = msgOf(x); }); });
    go.addEventListener('click', function () {
      err.textContent = '';
      if (!$('ph2').hidden) {
        var code = $('phcode').value;
        if (!/^\d{6}$/.test(code)) { err.textContent = '請輸入簡訊裡的 6 位數驗證碼。'; return; }
        busy(go, true);
        return Promise.resolve(P.verifyPhoneChange(target, code)).then(function () { closeSheet(); toast('手機號已確認'); return refresh(); }, function (x) { busy(go, false); err.textContent = msgOf(x); });
      }
      var cc = $('phcc').value, n = PH ? PH.normalize(cc, $('phin').value) : { ok: false, hint: '' };
      if (!n.ok) { err.textContent = n.empty ? '請輸入手機號碼。' : '號碼格式不太對：' + n.hint + '。'; $('phin').focus(); return; }
      if (n.e164 === U.phone) { err.textContent = '這就是現在的手機號。'; return; }
      try { localStorage.setItem('warmth.cc', cc); } catch (e) { /* 略過 */ }
      target = n.e164; busy(go, true);
      send().then(function () { busy(go, false); render(); }, function (x) { busy(go, false); err.textContent = msgOf(x); });
    });
    var rm = $('phrm');
    if (rm) rm.addEventListener('click', function () {
      if (!window.confirm('要移除手機號嗎？之後只能用郵箱登入。')) return;
      busy(rm, true);
      callFn('POST', '/phone/remove', {}).then(function () { closeSheet(); toast('手機號已移除'); return refresh(); }, function (x) { busy(rm, false); err.textContent = msgOf(x); });
    });
  }

  var savingNick = false;
  function sheetNick() {
    var lp = localProfile(), ownerId = U.id;
    openSheet('<h2>名字</h2><p class="sub">名字跟著帳號：換手機、換電腦登入，餘溫也記得怎麼叫你。</p>' +
      '<label class="ac-field"><span>你的名字</span><input class="ac-in" id="nkin" maxlength="24" autocomplete="nickname" value="' + esc(U.nick || lp.name || '') + '"></label>' +
      '<p class="ac-err" id="nkerr" role="alert"></p><button type="button" class="ac-btn" id="nkgo"><i class="spin"></i><span>儲存</span></button>' + CANCEL);
    var go = $('nkgo'), input = $('nkin');
    busy(go, savingNick);
    go.addEventListener('click', async function () {
      if (savingNick || !go.isConnected || U?.id !== ownerId) return;
      var v = input.value.trim().slice(0, 24);
      if (!v) { $('nkerr').textContent = '名字不能是空的。'; return; }
      savingNick = true;
      busy(go, true);
      try {
        var u = await P.updateProfile({ nick: v, ownerId: ownerId });
        if (!U || U.id !== ownerId || (u && u.id !== ownerId)) return;
        if (u) U = u;
        try { var p = localProfile(); p.name = v; localStorage.setItem('warmth.profile', JSON.stringify(p)); } catch (e) { /* 略過 */ }
        // 回應較慢時，可能已重新開啟表單或開始編輯下一個名字。
        if (go.isConnected && input.value.trim() === v) {
          closeSheet(); render(); toast('名字已儲存');
        } else if (view.querySelector('.ac-id')) render();
      } catch (x) {
        if (go.isConnected && U?.id === ownerId) $('nkerr').textContent = msgOf(x);
      } finally {
        savingNick = false;
        if (U?.id === ownerId) busy($('nkgo'), false);
      }
    });
  }

  function logoutHere() {
    if (!window.confirm('要退出登入嗎？\n\n這台裝置上的聊天、角色和設定會留在這台；下次用同一個帳號登入就接得上。\n如果這是別人的裝置或共用裝置，建議先到「設定 › 這台裝置與資料 › 清除全部資料」清掉這台的資料。')) return;
    var done = function () { try { TOP.location.reload(); } catch (e) { /* 略過 */ } };
    if (ID && ID.logout) Promise.resolve(ID.logout()).then(done, done); else done();
  }
  function logoutAll() {
    if (!window.confirm('要登出所有裝置嗎？\n\n你的手機、電腦、平板都要重新登入（包括這台）。每台裝置上的資料會留在那台。')) return;
    Promise.resolve(ID && ID.logoutAll ? ID.logoutAll() : P.logoutAll()).then(function () { toast('所有裝置都登出了'); setTimeout(function () { try { TOP.location.reload(); } catch (e) { /* 略過 */ } }, 700); }, function (x) { toast(msgOf(x)); });
  }
  function openBackups() {
    var L = null; try { L = TOP.__yuwenLocal || null; } catch (e) { L = null; }
    if (L && L.openBackups) { try { L.openBackups(); } catch (er) { toast('打不開備份：' + msgOf(er)); } return; }
    toast('請從餘溫主畫面打開這一頁（設定 › 這台裝置與資料）');
  }
  function exportData() {
    var L = null; try { L = TOP.__yuwenLocal || null; } catch (e) { L = null; }
    if (L && L.backup) { try { Promise.resolve(L.backup()).catch(function (er) { toast('備份沒有成功：' + msgOf(er)); }); } catch (er) { toast('備份沒有成功：' + msgOf(er)); } return; }
    toast('請從餘溫主畫面打開這一頁再匯出（設定 › 這台裝置與資料 › 備份到檔案）');
  }

  // ---------- 刪除帳號 ----------
  var DEL = { summary: null, wipe: true };
  function renderDelete() {
    var s = DEL.summary;
    var n = function (v, unit) { return v ? '（<span class="num">' + esc(v) + '</span>' + unit + '）' : ''; };
    var mb = s && s.saveBytes ? Math.max(1, Math.round(s.saveBytes / 1048576)) : 0;
    var h = '<div class="ac-del"><h1>刪除帳號</h1><p>刪除之後無法復原。以下是會發生的事，請看完再決定。</p>';
    h += '<div class="ac-dl"><h3><i></i>會永久刪除</h3><ul>' +
      '<li>登入帳號本身（郵箱' + (U.phone ? '、手機號' : '') + '、密碼都不能再登入）</li>' +
      '<li>雲端存檔' + n(mb, ' MB') + '與錄音室的檔案</li>' +
      '<li>會員、今天的額度、虹幣餘額' + n(s && s.coins, ' 枚') + '與紀錄、已解鎖的素材</li>' +
      '<li>身分（小號）' + n(s && s.identities, ' 個') + '、在角色庫發布的角色' + n(s && s.sharedCharacters, ' 個') + '</li>' +
      '<li>推播與捷徑收件匣的裝置、你送出的錯誤回報</li></ul></div>';
    h += '<div class="ac-dl keep"><h3><i></i>改成匿名保留</h3><ul><li>已付款的訂單' + n(s && s.paidOrders, ' 筆') + '：只留金額、品項、時間與付款編號，和你的帳號不再有關聯（會計與法律需要）</li>' +
      '<li>沒用完的會員天數與虹幣會跟著帳號一起失效</li></ul></div>';
    h += '<div class="ac-dl dev"><h3><i></i>這台裝置</h3><ul><li>這台的聊天、角色、照片存在這台裝置上，不在雲端。想留著的話，先匯出一份。</li></ul>' +
      '<label class="ac-check"><input type="checkbox" id="delwipe"' + (DEL.wipe ? ' checked' : '') + '><span>刪除帳號時，也清掉這台裝置上的餘溫資料</span></label></div>';
    if (s && s.blocked === 'creator_balance') h += '<p class="ac-note warn">你在創作者商城還有可提現的收入或提現處理中，要先處理完款項才能刪除帳號（設定 › 創作者收益）。</p>';
    h += '<button type="button" class="ac-btn ghost" data-a="export">先匯出資料</button>';
    h += '<label class="ac-check"><input type="checkbox" id="delok"><span>我了解刪除後無法復原，已付款的訂單會匿名保留</span></label>';
    h += '<button type="button" class="ac-btn bad" id="delnext" disabled>下一步：確認是我本人</button>';
    h += '<button type="button" class="ac-btn ghost" data-a="del-cancel">先不要</button></div>';
    view.innerHTML = h; view.scrollTop = 0;
    $('delok').addEventListener('change', function () { $('delnext').disabled = !this.checked || !!(s && s.blocked); });
    $('delwipe').addEventListener('change', function () { DEL.wipe = this.checked; });
    $('delnext').addEventListener('click', sheetDeleteVerify);
  }
  function openDelete() {
    if (offline) { toast('要連上網路才能刪除帳號'); return; }
    DEL.summary = null; renderDelete();
    callFn('GET', '/summary').then(function (j) { if (j && j.summary && view.querySelector('.ac-del')) { DEL.summary = j.summary; var ok = $('delok') && $('delok').checked; renderDelete(); if (ok) { $('delok').checked = true; $('delnext').disabled = !!DEL.summary.blocked; } } }, function () { /* 摘要拿不到也可以刪 */ });
  }
  // 用驗證碼確認是本人（有郵箱寄郵箱；只有手機號就傳簡訊）→ 拿到「剛驗證過」的登入 → 送出刪除
  function sheetDeleteVerify() {
    var byPhone = !U.email && !!U.phone, to = byPhone ? U.phone : U.email;
    openSheet('<h2>確認是你本人</h2><p class="sub">我們會' + (byPhone ? '傳一則簡訊驗證碼到 ' + esc(maskPhone(to)) : '寄一組驗證碼到 ' + esc(maskEmail(to))) + '，輸入後就會刪除帳號。</p>' +
      '<div id="dv2" hidden>' + codeField('dvcode') + '<div class="ac-resend"><span id="dvcount"></span><button type="button" id="dvre" disabled>重新發送</button></div></div>' +
      '<p class="ac-err" id="dverr" role="alert"></p><button type="button" class="ac-btn bad" id="dvgo"><i class="spin"></i><span>' + (byPhone ? '傳送簡訊驗證碼' : '寄驗證碼') + '</span></button>' + CANCEL);
    var err = $('dverr'), go = $('dvgo'), sent = false, cd = null;
    onlyDigits($('dvcode'));
    function send() {
      var p = byPhone ? P.sendPhoneCode(to, { create: false }) : P.sendEmailCode(to, { create: false });
      return Promise.resolve(p).then(function (r) {
        sent = true; $('dv2').hidden = false; go.querySelector('span').textContent = '確認並刪除帳號';
        if (cd) cd.stop(); cd = countdown($('dvre'), $('dvcount'), (r && r.cooldown) || 60);
        setTimeout(function () { try { $('dvcode').focus(); } catch (e) { /* 略過 */ } }, 50);
      });
    }
    $('dvre').addEventListener('click', function () { busy($('dvre'), true); send().then(function () { busy($('dvre'), false); toast('新的驗證碼已送出'); }, function (x) { busy($('dvre'), false); err.textContent = msgOf(x); }); });
    go.addEventListener('click', function () {
      err.textContent = '';
      if (!sent) { busy(go, true); send().then(function () { busy(go, false); }, function (x) { busy(go, false); err.textContent = msgOf(x); }); return; }
      var code = $('dvcode').value;
      if (!/^\d{6}$/.test(code)) { err.textContent = '請輸入 6 位數驗證碼。'; return; }
      busy(go, true);
      try { TOP.__warmthSelfAuth = Date.now(); } catch (e) { /* 略過 */ }
      Promise.resolve(byPhone ? P.verifyPhoneCode(to, code) : P.verifyEmailCode(to, code))
        .then(function () { return callFn('POST', '/delete', { confirm: 'DELETE' }); })
        .then(function (j) { closeSheet(); deleted(j); }, function (x) {
          busy(go, false);
          if (x && x.code === 'reauth') { err.textContent = '驗證碼確認過了，但太久沒送出：請重新取得一組驗證碼。'; sent = false; $('dv2').hidden = true; go.querySelector('span').textContent = byPhone ? '傳送簡訊驗證碼' : '寄驗證碼'; return; }
          err.textContent = msgOf(x);
        });
    });
  }
  function wipeDevice() {
    var L = null; try { L = TOP.__yuwenLocal || null; } catch (e) { L = null; }
    var p = Promise.resolve();
    if (L) { try { if (L.halt) L.halt(); } catch (e) { /* 略過 */ } if (L.wipe) p = Promise.resolve().then(function () { return L.wipe(); }).catch(function () { /* 略過 */ }); }
    return p.then(function () {
      try {
        var ls = TOP.localStorage, ks = [];
        for (var i = 0; i < ls.length; i++) { var k = ls.key(i); if (k && /^(warmth\.|wos[._]|anima\.|yuwen\.|yw\.|idn:)/.test(k)) ks.push(k); }
        ks.forEach(function (k) { ls.removeItem(k); });
      } catch (e) { /* 略過 */ }
      try { TOP.indexedDB.deleteDatabase('anima'); } catch (e) { /* 略過 */ }
      try { TOP.indexedDB.deleteDatabase('warmth-chat-video'); } catch (e) { /* 略過 */ }   // 聊天裡傳過的影片本體（chat-pics.js）
      try { TOP.WMCPVault.wipe(); } catch (e) { /* 略過 */ }   // 萬物互聯的金鑰與 GitHub Token（mcp-vault.js）
      try { TOP.indexedDB.deleteDatabase('warmth-look-slots'); } catch (e) { /* 略過 */ }   // 外觀方案裡的照片（look-slots.js）
    });
  }
  function deleted(j) {
    view.innerHTML = '<div class="ac-done"><b>帳號已刪除</b><p>謝謝你陪餘溫走過這段時間。' + (j && j.keptOrders ? '已付款的訂單已改成匿名保留。' : '') + '</p><p>正在回到開場…</p></div>';
    var wipe = DEL.wipe;
    try { if (ID && ID.forgetAccount) ID.forgetAccount(); } catch (e) { /* 略過 */ }
    (wipe ? wipeDevice() : Promise.resolve()).then(function () {
      setTimeout(function () {
        try { TOP.location.replace(TOP.YOWEN_GATE_URL || new URL('../intro/index.html', location.href).href); }
        catch (e) { location.href = '../intro/index.html'; }
      }, 1600);
    });
  }

  // ---------- 點擊 ----------
  d.getElementById('ac').addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-a]'); if (!b) return;
    var a = b.getAttribute('data-a');
    if (a === 'back') { if (view.querySelector('.ac-del')) { render(); return; } if (W && W.back) W.back(); else history.back(); return; }
    if (!U) { if (a === 'relogin' && ID && ID.logout) ID.logout(); return; }
    if (a === 'reveal') { reveal = !reveal; render(); return; }
    if (/^(send|receive|cloud|cloud-history)$/.test(a)) return transfer(a);
    if (offline && /^(email|phone|password|google|nick|logout-all|email-pending|phone-pending)$/.test(a)) { toast('要連上網路才能改'); return; }
    if (a === 'email') return sheetEmail('');
    if (a === 'email-pending') return sheetEmail(U.newEmail);
    if (a === 'phone') { if (!phoneOn) { toast('手機號登入還沒開放'); return; } return sheetPhone(''); }
    if (a === 'phone-pending') return sheetPhone(U.newPhone);
    if (a === 'password') return sheetPassword();
    if (a === 'password-need-email') return sheetEmail('');
    if (a === 'google') {
      if (U.google || !googleReady || b.disabled) return;
      busy(b,true);
      Promise.resolve(P.linkGoogle()).then(function (r) {
        if (r?.native) return refresh();
      }).catch(function (x) { toast(x?.kind ? x.message : '無法連結，請稍後再試'); }).finally(function () { busy(b,false); });
      return;
    }
    if (a === 'nick') return sheetNick();
    if (a === 'avatar') { toast('頭像在「我」頁換；開了雲端存檔就會同步到別台'); return; }
    if (a === 'logout') return logoutHere();
    if (a === 'logout-all') return logoutAll();
    if (a === 'backups') return openBackups();
    if (a === 'export') return exportData();
    if (a === 'delete') return openDelete();
    if (a === 'del-cancel') { render(); return; }
  });

  // ---------- 開始 ----------
  function start() {
    var mode = ID && ID.mode;
    if (!ID || typeof ID.provider !== 'function') {
      stateOnly('請從餘溫裡打開', '帳號與安全要在登入後，從「設定 › 帳號與錢包」打開。');
      return;
    }
    if (mode && mode !== 'supabase') {
      stateOnly('這是本機帳號', '目前的帳號只存在這台裝置上（示範或自架模式），沒有雲端帳號可以管理。', '<button type="button" class="ac-btn ghost" data-a="back">返回</button>');
      return;
    }
    Promise.resolve(ID.provider()).then(function (p) {
      P = p;
      if (!P) { stateOnly('這是本機帳號', '目前沒有雲端帳號可以管理。'); return; }
      var st = ID.status ? ID.status() : {};
      if (!st.signedIn) { stateOnly('還沒登入', '登入之後，這裡可以改密碼、換郵箱、刪除帳號。'); return; }
      return Promise.resolve(P.user()).then(function (u) {
        U = u; offline = !!(u && u.offline);
        if (P.socialLogins) P.socialLogins().then(function (options) {
          if (!U || U.id !== u?.id) return;
          googleReady = !!options.google;
          if (googleReady && view.querySelector('.ac-id')) render();
        });
        if (!U) { stateOnly('還沒登入', '登入之後，這裡可以改密碼、換郵箱、刪除帳號。'); return; }
        render();
      }, function (x) {
        if (x && x.kind === 'session') stateOnly('登入已過期', '請重新登入；這台裝置上的資料都還在。', '<button type="button" class="ac-btn" data-a="relogin">重新登入</button>');
        else stateOnly('讀不到帳號資料', msgOf(x));
      });
    }, function (x) { stateOnly('登入元件沒有載入', msgOf(x)); });
  }
  // 別的分頁或外殼登出／換帳號：重新讀一次
  try {
    var listen = W?.listenHost || TOP.addEventListener.bind(TOP);
    listen('yowen:status', function () { if (P && U) refresh(); });
    listen('yw-cloud-change', paintTransfer);
    listen('online', paintTransfer);
    listen('offline', paintTransfer);
    var clear = function () { if (U && !view.querySelector('.ac-done')) clearAccount(); };
    if (W?.onOwnerChange) W.onOwnerChange(clear);
    else TOP.document.addEventListener('yowen:logout',clear,{once:true});
  } catch (e) { /* 略過 */ }
  start();
})();
