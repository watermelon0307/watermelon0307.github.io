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
  // 剛登出：好友寫的內容不留在這台，外殼來不及刪完的這裡接著刪（os/social/left.mjs）
  try { if (Object.keys(ls || {}).some(function (k) { return /warmth\.acct\.left$/.test(k); })) import('../os/social/left.mjs').then(function (m) { return m.finish(); }).catch(function () { /* 下次打開再刪 */ }); } catch (e) { /* 略過 */ }
  // 從好友邀請連結進來（index.html 記下的）：說一聲登入之後會看到
  try { var inv = JSON.parse((ls && ls.getItem('yowen_invite')) || 'null'); if (inv && Date.now() - inv.t < 6048e5 && $('expiredNote').hidden) { $('expiredNote').textContent = inv.k === 'group' ? '登入後查看群聊邀請' : inv.k === 'card' ? '登入後查看名片' : '登入後查看好友邀請'; $('expiredNote').hidden = false; } } catch (e) { /* 略過 */ }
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
    var soon = $('soonLine'); if (soon) soon.textContent = '微信、QQ 登入即將開放';
    var allow = Array.isArray(CFG.phoneRegions) && CFG.phoneRegions.length ? CFG.phoneRegions.map(String) : null;
    if (cc && allow) Array.prototype.slice.call(cc.options).forEach(function (o) { if (allow.indexOf(o.value) < 0) o.remove(); });
  }
  function fixRegion() { if (cc && (!cc.value || !Array.prototype.some.call(cc.options, function (o) { return o.value === cc.value; })) && cc.options.length) cc.value = cc.options[0].value; }

  // ---------- 分頁：郵箱驗證碼｜密碼登入｜手機號（郵箱、手機號兩側是開場原本的頁面：輸入、輸入驗證碼） ----------
  function show(name, dir) {
    var target = panes.querySelector('[data-pane="' + name + '"]'), cur = panes.querySelector('.pane.on');
    if (!target || target === cur) return;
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
  Array.prototype.forEach.call(d.querySelectorAll('#auth .pw-eye'), function (b) {
    b.addEventListener('click', function () {
      var inp = $(b.dataset.eye); if (!inp) return;
      var on = inp.type === 'password'; inp.type = on ? 'text' : 'password';
      b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? '隱藏密碼' : '顯示密碼');
    });
  });
  // 登入完成：交給開場原本的流程（名字與頭像，或歡迎回來）
  function finish(r, btn) {
    btn.classList.remove('busy'); btn.classList.add('done');
    var nick = r && r.profile && r.profile.nick;
    var z = { method: 'email', email: (r && r.account && r.account.login) || '', token: 'supabase', isNew: false, user: nick ? { name: nick } : null, at: Date.now() };
    setTimeout(function () {
      var UI = window.__warmthAuthUI;
      if (UI && typeof UI.finish === 'function') UI.finish(z);
      else location.replace(location.pathname + '?next=' + encodeURIComponent(I.next || '/'));
    }, 650);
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

  // ---------- 通行密鑰：設定過的人用指紋或臉登入（App 裡、太舊的瀏覽器沒有這顆） ----------
  var PV = I.provider;
  if (PV && PV.passkey && PV.passkey.supported() && PV.passkeyLogin) {
    var pk = d.createElement('button'), row0 = $('agreeRow'), pkErr = d.createElement('p');
    pk.type = 'button'; pk.className = 'pk-go'; pk.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 10a2 2 0 0 0-2 2c0 1.500-.200 3.200-.700 4.800M14 13.500c0 2.500-.200 4.500-.900 6.500M17.500 20c.500-2.300.700-4.800.500-8a6 6 0 0 0-9.200-5M6.300 9.500A6 6 0 0 0 6 12c0 1.200 0 2.200-.300 3.300M2.800 13.500c.100-.500.200-1 .200-1.500a9 9 0 0 1 15-6.700M20.600 9c.500 1.500.500 4.500.200 6.500"/></svg><span>通行密鑰登入</span>';
    pkErr.className = 'error'; pkErr.setAttribute('role', 'alert');
    var st = d.createElement('style'); st.textContent = '#auth .pk-go{display:flex;align-items:center;justify-content:center;gap:7px;width:100%;min-height:44px;margin-top:2px;border:0;background:none;color:rgba(var(--c-silver),.82);font:500 13px/1 var(--sans);letter-spacing:.06em;cursor:pointer}#auth .pk-go svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.4;stroke-linecap:round}#auth .pk-go[disabled]{opacity:.5}';
    d.head.appendChild(st); panes.parentNode.insertBefore(pk, panes.nextSibling); panes.parentNode.insertBefore(pkErr, pk.nextSibling);
    pk.addEventListener('click', function () {
      pkErr.textContent = ''; if (!agreed(pkErr)) return;
      busy(pk, true); window.__warmthSelfAuth = Date.now();
      need().passkeyLogin().then(function (r) { if (r.account && !r.account.phone) remember(r.account.login); finish(r, pk); }, function (x) {
        busy(pk, false); if (x && x.kind === 'cancel') return;
        pkErr.textContent = x && x.kind === 'passkey' ? '找不到這把通行密鑰的帳號，請改用其他方式登入。' : (x && x.message) || '登入沒有成功，請再試一次。';
      });
    });
  }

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
  if (card) card.addEventListener('submit', function () {
    var n = String(($('nameInput') || {}).value || '').trim();
    if (n && I.provider) I.provider.updateProfile({ nick: n }).catch(function () { /* 下次在「帳號與安全」補上 */ });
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
