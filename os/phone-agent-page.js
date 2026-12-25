/* 「TA 與手機」設定頁（WARMTH OS）：每位角色的授權、執行方式、可以做的事、鎖機上限、真的手機螢幕、夜間門禁、示範、紀錄。
   資料與執行都在外殼的 phone-agent.js（top.YWPhoneAgent）；這一頁只負責顯示與修改。
   「真的手機螢幕」（top.YWPhoneAgent.realLock）只有 Android App 版能用；網站、iPhone 整塊照樣顯示但不能按，寫一行原因。 */
(function () {
  'use strict';
  var W = window.WOS;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var TOP = (function () { try { return window.top; } catch (e) { return window; } })();
  var A = function () { try { return TOP.YWPhoneAgent || null; } catch (e) { return null; } };
  var toastT = 0;
  document.addEventListener('keydown', function (e) { if (e.key === 'Tab') { var r = $('#airoot'); if (r) r.setAttribute('data-kbd', ''); } });
  document.addEventListener('pointerdown', function () { var r = $('#airoot'); if (r) r.removeAttribute('data-kbd'); });
  function toast(t) { var el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('on'); }, 2800); }
  function sec(t, en, id) { return '<h3 class="sec"' + (id ? ' id="' + id + '"' : '') + '>' + esc(t) + '<b></b></h3>'; }
  function avatar(c) { var n = Array.from(String(c.name || '?')).slice(-1)[0]; return '<span class="vav">' + (c.avatar ? '<img src="' + esc(c.avatar) + '" alt="">' : esc(n)) + '</span>'; }
  function sw(attr, label, sub, on, cls) { return '<label class="' + (cls || 'psw') + '"><span><b>' + esc(label) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span><input type="checkbox" class="sw" ' + attr + (on ? ' checked' : '') + '></label>'; }
  function seg(name, items, cur) {
    return '<div class="vseg" role="group" data-pseg="' + name + '" data-wk-capsule="pseg-' + name + '">' + items.map(function (it) { return '<button type="button" data-v="' + esc(it[0]) + '" aria-pressed="' + (String(it[0]) === String(cur)) + '">' + esc(it[1]) + (it[2] ? '<small>' + esc(it[2]) + '</small>' : '') + '</button>'; }).join('') + '</div>';
  }
  var p2 = function (n) { return ('0' + n).slice(-2); };
  // 24 小時制的時、分選單（不用瀏覽器的時間輸入框，避免顯示成 01:00 AM）
  function tsel(k, v) {
    var m = String(v || '01:00').match(/^(\d{1,2}):(\d{2})$/) || [0, '1', '00'], hh = +m[1], mm = +m[2], o = '', i;
    for (i = 0; i < 24; i++) o += '<option value="' + i + '"' + (i === hh ? ' selected' : '') + '>' + p2(i) + '</option>';
    var ms = '';
    var list = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]; if (list.indexOf(mm) < 0) { list.push(mm); list.sort(function (a, b) { return a - b; }); }
    list.forEach(function (x) { ms += '<option value="' + x + '"' + (x === mm ? ' selected' : '') + '>' + p2(x) + '</option>'; });
    return '<span class="tsel"><select data-cfh="' + k + '" aria-label="' + (k === 'from' ? '開始的時' : '結束的時') + '">' + o + '</select><i>:</i><select data-cfm="' + k + '" aria-label="' + (k === 'from' ? '開始的分' : '結束的分') + '">' + ms + '</select></span>';
  }
  function when(ts) { var d = new Date(ts), now = new Date(); var same = d.toDateString() === now.toDateString(); return (same ? '' : (d.getMonth() + 1) + '/' + d.getDate() + ' ') + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  var CK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>', XX = '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17"/></svg>';

  // 兩個分頁：WARMTH Remote（她真的這台裝置，os/remote-page.js）｜餘溫裡的手機（虛擬手機：授權、鎖機、門禁）
  var state = { chars: [], loading: true, demoBy: '', realBusy: false, realWant: null, tab: /#(curfew|virtual|reallock)/.test(location.hash) ? 'virtual' : 'remote' };
  function tabs() {
    return '<div class="vseg ptabs" role="group" aria-label="要看哪一支手機" data-ptab data-wk-capsule="ptab">' +
      [['remote', 'WARMTH Remote', '電腦與手機'], ['virtual', '餘溫裡的手機', '虛擬手機、鎖機、門禁']].map(function (it) { return '<button type="button" data-v="' + it[0] + '" aria-pressed="' + (it[0] === state.tab) + '">' + it[1] + '<small>' + it[2] + '</small></button>'; }).join('') + '</div>';
  }
  function nameOf(id) { var c = state.chars.filter(function (x) { return x.id === id; })[0]; return c ? c.name : (id ? 'TA' : '你'); }

  /* 真的手機螢幕：狀態存在外殼（realLock.state 是同步的快取），這裡只在打開、切回這一頁、從系統畫面回來時重新問一次原生 */
  function RL() { var ag = A(); return ag && ag.realLock ? ag.realLock : null; }
  function refreshReal() {
    var r = RL();
    if (!r) return;
    r.status().then(function () { if (state.tab === 'virtual' && !state.loading) render(); }, function () { /* 略過 */ });
  }
  function realSection() {
    var r = RL(), rs = r ? r.state : null, h = '';
    if (!rs) return '<div class="gc empty">這個版本的餘溫還沒有這項功能。</div>';
    var off = !rs.available, busy = state.realBusy, st, ok = false;
    if (off) st = rs.reason;
    else if (!rs.checked) st = '正在檢查這支手機…';
    else if (!rs.supported) { st = '這支手機沒有「裝置管理員」功能，關不了螢幕。'; off = true; }
    else if (rs.adminActive) { ok = rs.on; st = rs.on ? '已授權，開著：鎖機時會關掉這支手機的螢幕' : '已授權裝置管理員，開關還沒打開'; }
    else st = rs.on ? '開關是開的，但還沒授權：鎖機時不會關螢幕' : '還沒授權裝置管理員';
    var canSw = !off && rs.checked && !busy;
    h += '<div class="gc prl">' +
      '<div class="pgrp' + (canSw ? '' : ' is-off') + '">' + sw('data-rl="on"' + (canSw ? '' : ' disabled'), '鎖機時也鎖住真的手機螢幕', 'TA 鎖機、夜間門禁和 60 秒測試鎖機時，餘溫的鎖屏出現後，順便把這支手機的螢幕關掉', !off && (busy && state.realWant != null ? state.realWant : rs.on)) + '</div>' +
      '<div class="pfld prl-st"><i class="prl-dot' + (ok ? ' ok' : '') + '" aria-hidden="true"></i><span role="status">' + esc(st) + '</span></div>' +
      '<div class="pfld prl-acts"><button type="button" class="btn" data-rl="auth"' + (!off && rs.checked && !rs.adminActive && !busy ? '' : ' disabled') + '>' + (rs.adminActive ? '已授權' : '授權（裝置管理員）') + '</button>' +
      '<button type="button" class="btn bad" data-rl="remove"' + (!off && rs.adminActive && !busy ? '' : ' disabled') + '>解除授權</button></div></div>';
    if (!rs.available) return h;
    h += '<p class="note"><b>系統鎖只是把螢幕關掉、鎖上</b>：回來要用你自己的密碼（PIN、圖形或密碼），這一次指紋或臉部解鎖可能不能用。它擋不住你，你隨時都能解開手機；解開後會回到餘溫的鎖屏，是誰鎖的、條件、解鎖時間和緊急解鎖都還在。</p>';
    h += '<p class="note">「裝置管理員」只拿「鎖定螢幕」一項：不能清除資料、不能改密碼，也看不到手機裡的東西。<b>要解除安裝餘溫之前，先按「解除授權」</b>（或到系統設定的「裝置管理應用程式」停用餘溫），不然系統不讓你直接移除。按了「授權」卻一閃就回來、或系統說是「受限制的設定」：先到「設定 › 應用程式 › 餘溫 › ⋮ › 允許受限制的設定」再按一次。</p>';
    return h;
  }
  function realDo(p, done, want) {
    state.realBusy = true; state.realWant = want == null ? null : want; render();
    Promise.resolve(p).then(function (r) {
      state.realBusy = false; state.realWant = null; render();
      if (r && r.error) toast(r.error); else if (done) toast(done(r || {}));
    }, function () { state.realBusy = false; state.realWant = null; render(); toast('沒有做成'); });
  }

  function render() {
    var ag = A(), m = $('#main');
    if (state.tab === 'remote') {
      var R = window.YWRemotePage;
      if ($('#rm') && R) { R.render(); return; }
      m.innerHTML = tabs() + '<div id="rm"></div>';
      if (R) R.mount($('#rm'), { agent: A, chars: function () { return state.chars; }, toast: toast });
      return;
    }
    if (window.YWRemotePage) window.YWRemotePage.unmount();
    if (!ag) { m.innerHTML = tabs() +  '<div class="gc empty" style="margin-top:90px">請從 WARMTH OS 的設定打開這一頁。</div>'; return; }
    var S = ag.settings, h = '';
    var allowed = state.chars.filter(function (c) { var p = S.chars[c.id]; return ag.breakInfo?.(c.id).enabled || p && (p.operate || p.lock); }).length;
    var today = S.lockCount && S.lockCount.day === new Date().getFullYear() + '-' + p2(new Date().getMonth() + 1) + '-' + p2(new Date().getDate()) ? S.lockCount.n : 0;
    var names = state.chars.filter(function (c) { var p = S.chars[c.id]; return ag.breakInfo?.(c.id).enabled || p && (p.operate || p.lock); }).map(function (c) { return c.name; });
    h += tabs();
    h += '<section class="phero">' +
      '<h2>讓 TA 幫你照顧手機</h2>' +
      '<p>這裡控制的是<b>餘溫裡的手機</b>。例外只有兩個，都要你自己打開：「打開手機上的 App」（在「我的 › 帳號與安全 › 這台手機」，每次都要你按「打開」），和 Android App 版的「鎖機時也鎖住真的手機螢幕」（下面「真的手機螢幕」）。全部預設關閉，每位角色分開授權，隨時可以關掉。</p>' +
      '<svg class="pdraw" viewBox="0 0 342 74" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 62c28 0 36-34 62-34s30 22 54 22 26-30 52-30 22 24 50 24 30-20 56-20 22 10 38 10" opacity=".55"/><rect x="238" y="12" width="34" height="54" rx="8"/><path d="M249 18h12M255 56h.01"/><circle cx="62" cy="30" r="9"/><path d="M62 39v8M52 62c2-9 8-14 10-14s8 5 10 14" /></svg>' +
      '<p class="pnow">' + (names.length ? esc(names.join('、')) + ' 已經被你授權。' : '現在還沒有授權任何角色。') + (S.curfew.on ? '夜間門禁 ' + esc(S.curfew.from) + ' 起，' : '夜間門禁關閉，') + '今天鎖了 ' + today + '／' + S.lockPerDay + ' 次。</p>' +
      (S.lock ? '<div class="plocked"><span>手機正鎖著，' + esc(when(S.lock.until)) + ' 自動打開</span><button type="button" class="btn" data-pa="unlock">現在解鎖</button></div>' : '') +
      '</section>';

    // 角色授權
    h += sec('角色授權', 'PERMISSIONS');
    h += '<p class="note" style="margin:-2px 6px 10px">「操作」是開 App、寫備忘、設鬧鐘與計時、放歌、換主題、跳提醒；「鎖機」一次最多 ' + S.lockMax + ' 分鐘、一天 ' + S.lockPerDay + ' 次。</p>';
    if (!state.chars.length) h += '<div class="gc empty">還沒有角色。建立角色之後就能在這裡授權。</div>';
    else h += '<div class="gc list">' + state.chars.map(function (c) {
      var p = Object.assign({ operate: false, lock: false }, S.chars[c.id] || {}), rest = ag.breakInfo?.(c.id).enabled, on = rest || p.operate || p.lock;
      return '<div class="pchar">' + avatar(c) + '<span class="pn"><b>' + esc(c.name) + '</b><small class="' + (on ? 'on' : '') + '">' + (rest ? '餘溫內自動休息' : p.operate && p.lock ? '可以操作、可以鎖' : p.operate ? '可以操作手機' : p.lock ? '可以鎖手機' : '未授權') + '</small></span>' +
        '<label class="ptog"><em>操作</em><input type="checkbox" class="sw" data-pp="operate" data-id="' + esc(c.id) + '" aria-label="允許 ' + esc(c.name) + ' 操作手機"' + (p.operate ? ' checked' : '') + '></label>' +
        '<label class="ptog"><em>鎖機</em><input type="checkbox" class="sw" data-pp="lock" data-id="' + esc(c.id) + '" aria-label="允許 ' + esc(c.name) + ' 鎖手機"' + (rest || p.lock ? ' checked' : '') + '></label></div>';
    }).join('') + '</div>';
    h += '<p class="note">打開之後，TA 才會知道自己可以做這些事；關掉的角色，回覆裡就算寫了動作也不會執行。</p>';

    // 執行方式
    h += sec('執行方式', 'CONFIRM');
    h += '<div class="gc form">' + seg('confirm', [['ask', '每次問我', '先跳小卡，你按好才做'], ['auto', '直接執行', '做完告訴你結果']], S.confirm) + '</div>';

    // 可以做的事
    h += sec('TA 可以做的事', 'ACTIONS');
    h += '<div class="gc pgrp">' + ag.cats.map(function (c) { return sw('data-pc="' + c[0] + '"', c[1], c[2], S.cats[c[0]] !== false); }).join('') + '</div>';
    h += '<p class="note">只會執行這份清單裡的動作。清單以外的（例如刪照片、傳訊息給別人）一律擋下，並記在下面的紀錄裡。</p>';

    // 鎖機
    h += sec('鎖機', 'LOCK');
    h += '<div class="gc"><div class="pfld"><b>一次最長</b>' + seg('lockMax', [[10, '10 分'], [15, '15 分'], [30, '30 分'], [60, '1 小時']], S.lockMax) + '</div>' +
      '<div class="pfld"><b>一天最多</b>' + seg('lockPerDay', [[1, '1 次'], [2, '2 次'], [3, '3 次'], [5, '5 次']], S.lockPerDay) + '</div></div>';
    h += '<p class="note"><b>鎖屏上永遠有「緊急解鎖」</b>：長按 3 秒，或輸入「我要解鎖」，不論任何設定都能立刻打開。鎖住時來電、鬧鐘和通話照常。</p>';

    // 真的手機螢幕（Android App 版）
    h += sec('真的手機螢幕', 'REAL LOCK', 'reallock');
    h += realSection();

    // 夜間門禁
    h += sec('夜間門禁', 'CURFEW', 'curfew');
    var cf = S.curfew, by = cf.by || (state.chars[0] && state.chars[0].id) || '';
    h += '<div class="gc"><div class="pgrp">' + sw('data-cf="on"', '開啟夜間門禁', '到點由 TA 提醒，可以「再五分鐘」一次，之後鎖到時段結束', cf.on) + '</div>' +
      '<div class="pfld"><div class="ptimes"><div class="tl"><span>從</span>' + tsel('from', cf.from) + '</div><div class="tl"><span>到</span>' + tsel('to', cf.to) + '</div></div></div>' +
      '<div class="pfld"><b>由誰提醒你</b><div class="vsel"><select data-cfby aria-label="由誰提醒你">' + state.chars.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === by ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="pfld"><button type="button" class="btn block" data-pa="test">60 秒測試鎖機</button></div></div>';
    h += '<p class="note">門禁是你自己設的作息，不受上面「一次最長」的限制；中途緊急解鎖的話，這一晚就不會再鎖，並記一筆在紀錄裡。</p>';

    // 示範
    h += sec('試試看', 'DEMO');
    h += '<div class="gc"><div class="pfld"><b>模擬誰傳來動作</b><div class="vsel"><select data-demoby aria-label="模擬誰傳來動作">' + state.chars.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === (state.demoBy || by) ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="pfld"><div class="pchips">' +
      [['timer', '計時 1 分鐘'], ['note', '寫一條備忘'], ['alarm', '設明早鬧鐘'], ['open', '打開心情日曆'], ['lock', '鎖機 1 分鐘'], ['bad', '清單外的動作', 'warn']].map(function (x) { return '<button type="button" data-demo="' + x[0] + '"' + (x[2] ? ' class="' + x[2] + '"' : '') + '>' + x[1] + '</button>'; }).join('') +
      '</div></div></div>';
    h += '<p class="note">不需要 AI 金鑰：模擬 TA 傳來一則帶動作的訊息，走跟真的一模一樣的流程。先在上面打開這位角色的權限，才會執行。</p>';

    // 紀錄
    var vio = S.log.filter(function (x) { return x.kind === 'violation' && x.at > Date.now() - 7 * 86400000; }).length;
    h += sec('紀錄', 'LOG');
    h += '<div class="gc plog">' + (S.log.length ? '<ul>' + S.log.slice(0, 40).map(function (x) {
      return '<li><time datetime="' + new Date(x.at).toISOString() + '">' + esc(when(x.at)) + '</time><p><b>' + esc(nameOf(x.by)) + '</b> ' + esc(x.text) + '</p><span class="st ' + (x.ok ? 'ok' : 'no') + '" aria-label="' + (x.ok ? '完成' : '沒有執行') + '">' + (x.ok ? CK : XX) + '</span></li>';
    }).join('') + '</ul>' : '<p class="empty">還沒有紀錄。</p>') + '</div>';
    if (S.log.length) h += '<p class="note">' + (vio ? '這一週門禁時段緊急解鎖 ' + vio + ' 次。' : '') + '紀錄只存在這台裝置。</p><button type="button" class="pclear" data-pa="clear">清除紀錄</button>';

    // 原生
    h += sec('做成 App 之後', 'NATIVE');
    h += '<details class="gc pplat"><summary>真的手機能做到哪些</summary><div class="in">' +
      '<p>現在是網頁，只能操作餘溫裡的手機。之後做成 App，權限開關與「每次問我」照樣沿用；第一次要用系統權限時，會先在 App 裡說明用途再請你授權。</p>' +
      '<h5>Android</h5><ul><li>鎖螢幕：App 版已經做到，在上面的「真的手機螢幕」打開；要先把餘溫設成裝置管理員，而且只是關螢幕，你自己的密碼解得開</li><li>看 App 使用時間：要到系統設定打開「使用情況存取權」</li><li>打開別的 App、設系統鬧鐘：可以</li><li>藏起或限制別的 App：只有特殊權限（裝置擁有者或 Shizuku）做得到</li></ul>' +
      '<h5>iPhone</h5><ul><li>系統不允許一般 App 鎖手機，也不能操作其他 App</li><li>限制 App 只能透過「螢幕使用時間」的介面，需要 Apple 另外核准，而且只能擋、不能代你操作</li><li>鬧鐘、計時與提醒可以用通知做到</li></ul></div></details>';
    m.innerHTML = h;
  }

  function load() {
    return W.api('/api/characters').then(function (list) {
      state.chars = (Array.isArray(list) ? list : []).filter(function (c) { return c && c.id && c.kind !== 'npc'; });
      state.loading = false;
      render();
      var jump = (location.hash.match(/#(curfew|reallock)/) || [])[1];
      if (jump) setTimeout(function () { var r = $('#' + jump); if (r) $('#main').scrollTop = r.offsetTop - 70; }, 60);
      refreshReal();
    });
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-act],[data-pa],[data-demo],[data-rl],[data-pseg] button,[data-ptab] button');
    if (!t) return;
    var ag = A();
    if (t.getAttribute('data-act') === 'back') { W.back(); return; }
    if (t.closest('[data-ptab]')) { var tv = t.getAttribute('data-v'); if (tv && tv !== state.tab) { state.tab = tv; $('#main').scrollTop = 0; render(); if (tv === 'virtual') refreshReal(); } return; }
    if (!ag) return;
    var rl = t.getAttribute('data-rl'), R = RL();
    if (rl && R && !state.realBusy && !t.disabled) {
      if (rl === 'auth') realDo(R.authorize(), function () { return '已授權：現在可以打開「鎖機時也鎖住真的手機螢幕」'; });
      else if (rl === 'remove') realDo(R.remove(), function () { return '已解除授權，鎖機時不會再關掉真的手機螢幕'; });
      return;
    }
    var sg = t.closest('[data-pseg]');
    if (sg) {
      var nm = sg.getAttribute('data-pseg'), v = t.getAttribute('data-v'), o = {};
      o[nm] = nm === 'confirm' ? v : Number(v);
      ag.save(o); render();
      toast(nm === 'confirm' ? (v === 'ask' ? '每次都會先問你' : 'TA 的動作會直接執行') : '已更新上限');
      return;
    }
    var pa = t.getAttribute('data-pa');
    if (pa === 'unlock') { ag.unlock('emergency'); render(); toast('已解鎖'); return; }
    if (pa === 'test') { var r = ag.testLock($('[data-cfby]') ? $('[data-cfby]').value : ''); if (!r.ok) toast(r.text); return; }
    if (pa === 'clear') { if (window.confirm('要清除所有紀錄嗎？')) { ag.clearLog(); render(); toast('已清除紀錄'); } return; }
    var demo = t.getAttribute('data-demo');
    if (demo) {
      var by = ($('[data-demoby]') || {}).value || '';
      if (!by) { toast('還沒有角色'); return; }
      ag.simulate(by, demo);
    }
  });
  document.addEventListener('change', function (e) {
    var s = e.target, ag = A();
    if (!ag) return;
    if (s.matches('[data-rl="on"]')) {
      var R = RL(), want = s.checked;
      if (!R) { s.checked = false; return; }
      realDo(R.set(want), function (r) { return want ? (r.on ? '已打開：鎖機時會關掉這支手機的螢幕' : '沒有打開') : '已關閉：鎖機時只鎖住餘溫裡的手機'; }, want);
      return;
    }
    if (s.matches('[data-pp]')) { ag.setPerm(s.getAttribute('data-id'), s.getAttribute('data-pp'), s.checked); render(); toast((s.checked ? '已允許 ' : '已關閉 ') + nameOf(s.getAttribute('data-id')) + (s.getAttribute('data-pp') === 'lock' ? ' 鎖手機' : ' 操作手機')); return; }
    if (s.matches('[data-pc]')) { var c = {}; c[s.getAttribute('data-pc')] = s.checked; ag.save({ cats: c }); return; }
    if (s.matches('[data-cf]')) { ag.save({ curfew: { on: s.checked, by: ($('[data-cfby]') || {}).value || '' } }); render(); toast(s.checked ? '夜間門禁已開啟' : '夜間門禁已關閉'); return; }
    if (s.matches('[data-cfh],[data-cfm]')) { var kk = s.getAttribute('data-cfh') || s.getAttribute('data-cfm'), hs = $('[data-cfh="' + kk + '"]'), ms2 = $('[data-cfm="' + kk + '"]'), o = {}; o[kk] = p2(hs.value) + ':' + p2(ms2.value); if (o.from === ag.settings.curfew.to || o.to === ag.settings.curfew.from) { toast('開始和結束不能一樣'); render(); return; } ag.save({ curfew: o }); toast('門禁時段：' + ag.settings.curfew.from + '–' + ag.settings.curfew.to); return; }
    if (s.matches('[data-cfby]')) { ag.save({ curfew: { by: s.value } }); return; }
    if (s.matches('[data-demoby]')) { state.demoBy = s.value; return; }
  });
  try { var off = A() && A().on(function () { if (!state.loading) render(); }); window.addEventListener('pagehide', function () { if (off) off(); }); } catch (e) { /* 略過 */ }
  // 從系統的裝置管理員畫面、或系統設定回來：重新問一次有沒有授權
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && state.tab === 'virtual') refreshReal(); });

  // 不在外殼裡（單獨打開）：WARMTH Remote 還是可以照實顯示這個瀏覽器做得到什麼；虛擬手機那一頁要從外殼打開
  if (!W || !W.api) { state.loading = false; render(); return; }
  load().catch(function () { state.loading = false; render(); });
})();
