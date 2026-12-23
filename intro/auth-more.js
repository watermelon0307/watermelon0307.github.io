/* 開場登入頁（intro/index.html）的正式帳號補充：密碼登入、忘記密碼（郵箱驗證碼重設）、記住上次的郵箱、登入過期的提示、
   名字存進帳號、別的分頁登入後跟著進去。
   開場本身（index.html 裡壓縮過的那一大段）只管郵箱驗證碼；這裡的登入成功之後，交給它同一條「登入完成」的路（window.__warmthAuthUI.finish），
   一樣接名字與頭像或「歡迎回來」。登入介面與錯誤說法是 ../yowen-supabase.js（index.html 的正式模式腳本建好放在 window.WARMTH_INTRO）。
   ?demo 示範模式：只把名字卡的說明改成示範模式的說法，其他不動。不印出郵箱、驗證碼或密碼。 */
(function () {
  'use strict';
  var d = document, html = d.documentElement;
  function $(id) { return d.getElementById(id); }
  var ls = null; try { ls = window.localStorage; } catch (e) { ls = null; }

  if (!html.classList.contains('official')) {
    var sub0 = $('loginSub'); if (sub0) sub0.textContent = '示範模式：名字與頭像只存在這台裝置的瀏覽器裡。';
    return;
  }
  var I = window.WARMTH_INTRO || {}, app = $('app'), panes = $('panes'), seg = $('authMethod');
  if (!panes || !seg) return;
  function need() { if (typeof I.need === 'function') return I.need(); throw new Error('登入元件沒有載入完成，請檢查網路後重新整理。'); }

  // ---------- 登入過期（主程式轉過來時留的字條）、記住上次的郵箱 ----------
  try { if (sessionStorage.getItem('yowen_expired')) { $('expiredNote').hidden = false; sessionStorage.removeItem('yowen_expired'); } } catch (e) { /* 略過 */ }
  var last = ''; try { last = (ls && ls.getItem('yowen_last_email')) || ''; } catch (e) { last = ''; }
  ['emailInput', 'pwEmail', 'fgEmail'].forEach(function (id) { var el = $(id); if (el && !el.value && last) el.value = last; });
  function remember(email) { try { ls.setItem('yowen_last_email', email); } catch (e) { /* 略過 */ } }
  // 只輸入 QQ 號：寄到 QQ 號@qq.com（和郵箱驗證碼那一頁同一個規則）
  function emailOf(v) { var t = String(v || '').trim().replace(/\s+/g, ''); if (/^\d{5,12}$/.test(t)) t += '@qq.com'; return t.toLowerCase(); }
  function validEmail(t) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t) && t.length <= 254; }
  function mask(e) { var p = String(e).split('@'); if (!p[1]) return e; var n = p[0]; return (n.length <= 2 ? n[0] + '•' : n.slice(0, 2) + '•••' + n.slice(-1)) + '@' + p[1]; }
  function validPass(p) { return p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p); }

  // ---------- 手機號登入（yowen-auth-config.js 的 phoneEnabled）：只留開放的地區；沒開就寫「即將開放」 ----------
  var CFG = window.YOWEN_AUTH_CONFIG || {}, phoneOn = CFG.phoneEnabled === true;
  var cc = $('ccSel');
  if (phoneOn) {
    var allow = Array.isArray(CFG.phoneRegions) && CFG.phoneRegions.length ? CFG.phoneRegions.map(String) : null;
    if (cc && allow) Array.prototype.slice.call(cc.options).forEach(function (o) { if (allow.indexOf(o.value) < 0) o.remove(); });
  }
  function fixRegion() { if (cc && (!cc.value || !Array.prototype.some.call(cc.options, function (o) { return o.value === cc.value; })) && cc.options.length) cc.value = cc.options[0].value; }

  // ---------- 分頁：郵箱驗證碼｜密碼登入｜手機號（郵箱、手機號兩側是開場原本的頁面：輸入、輸入驗證碼） ----------
  function show(name, dir) {
    var target = panes.querySelector('[data-pane="' + name + '"]'), cur = panes.querySelector('.pane.on');
    if (!target || target === cur) return;
    hidePasswords();
    var h0 = panes.offsetHeight;
    if (cur) { cur.style.setProperty('--x', (-(dir || 1) * 30) + 'px'); cur.classList.remove('on'); cur.inert = true; }
    target.style.transition = 'none'; target.style.setProperty('--x', ((dir || 1) * 30) + 'px'); void target.offsetWidth; target.style.transition = '';
    target.classList.add('on'); target.inert = false;
    var h1 = target.offsetHeight; panes.style.height = h0 + 'px'; void panes.offsetWidth; panes.style.height = h1 + 'px';
    clearTimeout(show.t); show.t = setTimeout(function () { panes.style.height = ''; }, 700);
  }
  var codeSide = 'email';
  // 郵箱、手機號交給開場原本的分頁（隱藏的 #authSeg 按鈕），它會記得各自停在「輸入」還是「輸入驗證碼」
  function legacy(kind) { var b = d.querySelector('#authSeg [data-m="' + kind + '"]'); if (b) { b.click(); return true; } return false; }
  function method(m, focus) {
    if (m === 'phone' && !phoneOn) m = 'code';
    if (m !== seg.dataset.on) hidePasswords();
    seg.dataset.on = m;
    Array.prototype.forEach.call(seg.querySelectorAll('button'), function (b) { var on = b.dataset.am === m; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    var cur = panes.querySelector('.pane.on');
    if (m === 'pass') {
      if (cur && (cur.id === 'pane-email' || cur.id === 'pane-code')) codeSide = cur.dataset.pane;
      var pe = $('pwEmail'), ee = $('emailInput'); if (pe && !pe.value && ee && ee.value) pe.value = ee.value;
      show('pass', 1);
    } else if (m === 'phone') {
      fixRegion();
      if (!legacy('phone')) show('phone', 1);
    } else if (!legacy('email')) show(codeSide, -1);
    if (focus) setTimeout(function () { var f = m === 'pass' ? ($('pwEmail').value ? $('pwInput') : $('pwEmail')) : m === 'phone' ? $('phoneInput') : $('emailInput'); try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 380);
  }
  seg.addEventListener('click', function (e) { var b = e.target.closest('button[data-am]'); if (b) method(b.dataset.am, true); });
  seg.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    var list = ['code', 'pass'].concat(phoneOn ? ['phone'] : []), i = list.indexOf(seg.dataset.on);
    var m = list[(i + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length]; method(m, false);
    var b = seg.querySelector('[data-am="' + m + '"]'); if (b) b.focus(); e.preventDefault();
  });
  seg.dataset.on = 'code';
  Array.prototype.forEach.call(panes.querySelectorAll('.pw-only.pane'), function (p) { p.inert = true; });

  // ---------- 共用：同意條款、按鈕忙碌、顯示密碼 ----------
  function agreed(errEl) {
    var a = $('agree'); if (a && a.checked) return true;
    var row = $('agreeRow'); if (row) { row.classList.remove('nudge'); void row.offsetWidth; row.classList.add('nudge'); }
    errEl.textContent = '請先閱讀並勾選同意《用戶協議》與《隱私政策》。';
    return false;
  }
  function busy(btn, on) { btn.classList.toggle('busy', on); btn.disabled = on; }
  function shake(form) { form.classList.remove('bad'); void form.offsetWidth; form.classList.add('bad'); }
  function reveal(b, on) {
    var inp = $(b.dataset.eye); if (!inp) return;
    inp.type = on ? 'text' : 'password';
    b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? '隱藏密碼' : '顯示密碼');
  }
  function hidePasswords() {
    d.querySelectorAll('#auth .pw-eye[aria-pressed="true"]').forEach(function (b) { reveal(b, false); });
  }
  d.querySelectorAll('#auth .pw-eye').forEach(function (b) {
    b.addEventListener('click', function () { reveal(b, b.getAttribute('aria-pressed') !== 'true'); });
  });
  d.addEventListener('visibilitychange', function () { if (d.hidden) hidePasswords(); });
  window.addEventListener('pagehide', hidePasswords);

  // 訪客只能進入公開論壇。按下才載入，關閉即卸載，保留登入表單。
  var guest = $('guestForum'), guestButton = $('openGuestForum');
  if (guest && guestButton && guest.showModal) {
    var hold;
    var fitGuest = function () {
      var vv = window.visualViewport;
      if (!vv || vv.scale !== 1) return;
      guest.style.setProperty('--guest-height', Math.floor(vv.height) + 'px');
      guest.style.setProperty('--guest-top', Math.floor(vv.offsetTop) + 'px');
    };
    guestButton.addEventListener('click', function () {
      if (guest.open || guest.querySelector('iframe') || app.dataset.state !== 'auth') return;
      hidePasswords();
      var frame = d.createElement('iframe');
      frame.id = 'guestForumView';
      frame.title = '公開論壇';
      frame.src = '../os/Forum.dc.html';
      frame.referrerPolicy = 'no-referrer';
      guest.showModal();
      hold = window.__ywGLHold;
      window.__ywGLHold = true;
      fitGuest();
      window.visualViewport?.addEventListener('resize', fitGuest);
      window.visualViewport?.addEventListener('scroll', fitGuest);
      guest.appendChild(frame);
    });
    $('closeGuestForum').addEventListener('click', function () { guest.close(); });
    guest.addEventListener('close', function () {
      window.visualViewport?.removeEventListener('resize', fitGuest);
      window.visualViewport?.removeEventListener('scroll', fitGuest);
      guest.querySelector('iframe')?.remove();
      window.__ywGLHold = hold;
      guestButton.focus({preventScroll:true});
    });
    window.addEventListener('pagehide', function () { if (guest.open) guest.close(); });
  } else if (guestButton) guestButton.hidden = true;
  // 登入完成：交給開場原本的流程（名字與頭像，或歡迎回來）
  function finish(r, btn) {
    if (!I.bindLogin(r?.account?.id)) { I.restart(); return; }
    btn.classList.remove('busy'); btn.classList.add('done');
    var nick = r && r.profile && r.profile.nick;
    var z = { method: 'email', email: (r && r.account && r.account.login) || '', token: 'supabase', isNew: false, user: nick ? { name: nick } : null, at: Date.now() };
    setTimeout(function () {
      var UI = window.__warmthAuthUI;
      if (UI && typeof UI.finish === 'function') UI.finish(z);
      else location.replace(location.pathname + '?next=' + encodeURIComponent(I.next || '/'));
    }, 650);
  }

  // Gmail 是一般信箱。補上網域仍須按發送、勾選條款和驗證，不會替使用者傳送。
  var mail = $('emailInput'), suffix = $('gmailSuffix'), suggestions = $('emailSuggest');
  var mailHint = mail.placeholder;
  function showSuffix() { suffix.hidden = mail.value.includes('@'); }
  mail.addEventListener('input',function () { mail.placeholder = mailHint; showSuffix(); });
  mail.addEventListener('change',showSuffix);
  // 開場的建議按鈕會直接寫入 value，不會觸發 input。
  suggestions.addEventListener('click',function (e) {
    if (!e.target.closest('.sg') || !mail.value.includes('@')) return;
    suggestions.classList.remove('has');
    suggestions.replaceChildren();
    showSuffix();
  });
  suffix.addEventListener('click',function () {
    var prefix = mail.value.trim();
    if (prefix && !prefix.includes('@')) {
      mail.value = prefix + '@gmail.com';
      mail.dispatchEvent(new Event('input',{bubbles:true}));
    } else if (!prefix) {
      mail.placeholder = '先輸入 Gmail 名稱';
    }
    mail.focus();
  });
  showSuffix();

  var socials = $('socialLogin'), socialError = $('socialError');
  var options = Array.from(socials.querySelectorAll('[data-provider]'));
  function available() {
    if (!I.provider?.socialLogins) return;
    I.provider.socialLogins().then(function (enabled) {
      options.forEach(function (b) { b.hidden = !enabled[b.dataset.provider]; });
      socials.hidden = options.every(function (b) { return b.hidden; });
    });
  }
  available();
  window.addEventListener('online',available);
  options.forEach(function (button) {
    button.addEventListener('click',async function () {
      if (button.hidden || button.disabled) return;
      socialError.textContent = '';
      if (!agreed(socialError)) {
        $('agreeRow').scrollIntoView({block:'nearest'});
        return;
      }
      var label = button.textContent;
      options.forEach(function (b) { b.disabled = true; });
      button.textContent = '等候授權…';
      window.__warmthSelfAuth = Date.now();
      try {
        var r = await (button.dataset.provider === 'google' ? need().loginGoogle() : need().loginApple());
        if (r?.native && r.account) {
          if (!r.account.phone) remember(r.account.login);
          finish(r,button);
        }
      } catch (err) {
        window.__warmthSelfAuth = 0;
        socialError.textContent = err?.kind ? err.message : '未完成登入，請再試一次或使用郵箱驗證碼。';
        options.forEach(function (b) { b.disabled = false; });
        button.textContent = label;
      }
    });
  });
  window.addEventListener('pageshow',function (e) {
    if (e.persisted) {
      window.__warmthSelfAuth = 0;
      options.forEach(function (b) { b.disabled = false; b.textContent = b.dataset.label; });
    }
  });
  if (window.visualViewport) {
    var fit = function () {
      var vv = window.visualViewport;
      if (vv.scale !== 1) return;
      $('auth').style.setProperty('--auth-room',Math.floor(vv.height)+'px');
      $('auth').style.setProperty('--auth-top',Math.floor(vv.offsetTop)+'px');
      if (app.dataset.state === 'auth' && $('auth').contains(d.activeElement))
        d.activeElement.scrollIntoView({block:'nearest'});
    };
    window.visualViewport.addEventListener('resize',fit);
    fit();
  }

  // ---------- 密碼登入 ----------
  var pwForm = $('pane-pass'), pwErr = $('pwError'), pwGo = $('pwGo');
  [$('pwEmail'), $('pwInput')].forEach(function (el) { el.addEventListener('input', function () { pwErr.textContent = ''; }); });
  pwForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (pwGo.disabled) return;
    pwErr.textContent = '';
    if (!agreed(pwErr)) return;
    var email = emailOf($('pwEmail').value), pass = $('pwInput').value;
    if (!validEmail(email)) { pwErr.textContent = email ? '這個郵箱看起來不太對，再檢查一次？' : '請輸入郵箱。'; shake(pwForm); $('pwEmail').focus(); return; }
    if (!pass) { pwErr.textContent = '請輸入密碼。'; $('pwInput').focus(); return; }
    busy(pwGo, true);
    window.__warmthSelfAuth = Date.now();
    Promise.resolve().then(function () { return need().passwordLogin(email, pass); }).then(function (r) {
      remember(email); finish(r, pwGo);
    }, function (x) {
      busy(pwGo, false);
      pwErr.textContent = (x && x.message) || '登入沒有成功，請再試一次。';
      if (x && x.kind === 'credentials') { shake(pwForm); $('pwInput').select(); }
    });
  });

  // ---------- 忘記密碼：寄驗證碼 → 輸入驗證碼＋新密碼 → 登入 ----------
  var fgForm = $('pane-forgot'), fgErr = $('fgError'), fgGo = $('fgGo');
  var rsForm = $('pane-reset'), rsErr = $('rsError'), rsGo = $('rsGo'), rsCode = $('rsCode'), rsPass = $('rsPass');
  var rsOtp = $('rsOtp'), cells = rsOtp.querySelectorAll('.otp-cells i'), rsResend = $('rsResend'), rsCount = $('rsCount');
  var resetFor = '', verified = null, left = 0, tick = 0;
  Array.prototype.forEach.call(cells, function (c, i) { c.style.setProperty('--i', i); });
  $('forgotLink').addEventListener('click', function () {
    var pe = emailOf($('pwEmail').value); if (pe && !$('fgEmail').value) $('fgEmail').value = pe;
    fgErr.textContent = ''; show('forgot', 1);
    setTimeout(function () { try { $('fgEmail').focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 380);
  });
  Array.prototype.forEach.call(d.querySelectorAll('[data-back-pass]'), function (b) { b.addEventListener('click', function () { show('pass', -1); }); });
  $('rsChange').addEventListener('click', function () { show('forgot', -1); });
  $('fgEmail').addEventListener('input', function () { fgErr.textContent = ''; });
  function countdown(n) {
    left = Math.max(0, n | 0); clearInterval(tick);
    var paint = function () { rsResend.disabled = left > 0; rsCount.textContent = left > 0 ? left + ' 秒後可重新發送' : ''; };
    paint(); tick = setInterval(function () { left = Math.max(0, left - 1); paint(); if (!left) clearInterval(tick); }, 1000);
  }
  function sendRecovery(email, again) {
    return Promise.resolve().then(function () { return need().sendRecovery(email); }).then(function (r) {
      resetFor = email; verified = null; remember(email);
      $('rsTo').textContent = mask(email);
      countdown((r && r.cooldown) || 60);
      return r;
    }, function (x) { if (x && x.wait) countdown(x.wait); throw x; });
  }
  fgForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (fgGo.disabled) return;
    fgErr.textContent = '';
    if (!agreed(fgErr)) return;
    var email = emailOf($('fgEmail').value);
    if (!validEmail(email)) { fgErr.textContent = email ? '這個郵箱看起來不太對，再檢查一次？' : '請輸入帳號的郵箱。'; shake(fgForm); return; }
    if (email === resetFor && left > 0) { show('reset', 1); return; }   // 剛寄過：直接回到輸入驗證碼
    busy(fgGo, true);
    sendRecovery(email).then(function () {
      busy(fgGo, false); rsCode.value = ''; rsPass.value = ''; rsErr.textContent = ''; paintCells(); rules();
      show('reset', 1);
      setTimeout(function () { try { rsCode.focus({ preventScroll: true }); } catch (er) { /* 略過 */ } }, 420);
    }, function (x) { busy(fgGo, false); fgErr.textContent = (x && x.message) || '沒有寄出，請稍後再試。'; });
  });
  rsResend.addEventListener('click', function () {
    if (left > 0 || !resetFor) return;
    rsResend.classList.add('busy');
    sendRecovery(resetFor).then(function () { rsResend.classList.remove('busy'); rsErr.textContent = ''; rsCode.value = ''; paintCells(); }, function (x) { rsResend.classList.remove('busy'); rsErr.textContent = (x && x.message) || '沒有寄出，請稍後再試。'; });
  });
  function paintCells() {
    var v = rsCode.value, focused = d.activeElement === rsCode;
    Array.prototype.forEach.call(cells, function (c, i) { var ch = v[i] || ''; if (c.textContent !== ch) c.textContent = ch; c.classList.toggle('cur', focused && i === Math.min(v.length, 5) && v.length < 6); });
  }
  rsCode.addEventListener('input', function () {
    var v = rsCode.value.replace(/\D/g, '').slice(0, 6); if (v !== rsCode.value) rsCode.value = v;
    rsErr.textContent = ''; rsOtp.classList.remove('bad'); paintCells();
    if (v.length === 6 && !rsPass.value) setTimeout(function () { try { rsPass.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 120);
  });
  rsCode.addEventListener('focus', paintCells); rsCode.addEventListener('blur', paintCells);
  function rules() {
    var p = rsPass.value, ul = $('rsRules');
    ul.querySelector('[data-r="len"]').classList.toggle('ok', p.length >= 8);
    ul.querySelector('[data-r="mix"]').classList.toggle('ok', /[A-Za-z]/.test(p) && /\d/.test(p));
  }
  rsPass.addEventListener('input', function () { rsErr.textContent = ''; rules(); });
  rsForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (rsGo.disabled) return;
    rsErr.textContent = '';
    var code = rsCode.value, pass = rsPass.value;
    if (verified && verified.email !== resetFor) verified = null;
    if (!verified && !/^\d{6}$/.test(code)) { rsErr.textContent = '請輸入信裡的 6 位數驗證碼。'; rsOtp.classList.remove('bad'); void rsOtp.offsetWidth; rsOtp.classList.add('bad'); rsCode.focus(); return; }
    if (!validPass(pass)) { rsErr.textContent = '新密碼至少 8 個字，並同時有英文字母和數字。'; rsPass.focus(); return; }
    busy(rsGo, true);
    window.__warmthSelfAuth = Date.now();
    // 驗證碼對了就已經登入；設密碼失敗（例如太簡單）時不用再輸入一次驗證碼
    (verified ? Promise.resolve(verified.r) : Promise.resolve().then(function () { return need().verifyRecovery(resetFor, code); }).then(function (r) { verified = { email: resetFor, r: r }; return r; }))
      .then(function (r) {
        return need().setPassword(pass).then(function (profile) { return { account: r.account, profile: profile || r.profile }; });
      })
      .then(function (r) { finish(r, rsGo); }, function (x) {
        busy(rsGo, false);
        rsErr.textContent = (x && x.message) || '沒有設定成功，請再試一次。';
        if (!verified) { rsOtp.classList.remove('bad'); void rsOtp.offsetWidth; rsOtp.classList.add('bad'); rsCode.value = ''; paintCells(); }
        else rsPass.focus();
      });
  });

  // ---------- 名字存進帳號（換裝置也認得你）；頭像留在這台（開了雲端存檔會同步） ----------
  var card = $('loginCard');
  if (card) card.addEventListener('submit', function (event) {
    var ownerId = I.owner();
    if (!ownerId) {
      event.preventDefault();
      event.stopImmediatePropagation();
      I.restart();
      return;
    }
    var n = String(($('nameInput') || {}).value || '').trim();
    if (n && I.provider) I.provider.updateProfile({ nick: n, ownerId: ownerId }).catch(function () { /* 下次在「帳號與安全」補上 */ });
  }, true);
  window.addEventListener('storage', function () {
    if (app?.dataset.state === 'login' && !I.owner()) I.restart();
  });

  // ---------- 別的分頁登入了：這一頁跟著進去 ----------
  if (I.provider) {
    I.provider.subscribe(function (ev, acct) {
      if (ev !== 'SIGNED_IN' || !acct || !app || app.dataset.state !== 'auth') return;
      if (window.__warmthSelfAuth && Date.now() - window.__warmthSelfAuth < 120000) return;   // 這一頁自己登入的
      location.replace(location.pathname + '?next=' + encodeURIComponent(I.next || '/'));
    }).catch(function () { /* 沒有登入元件就算了 */ });
  }
})();
