/* 黑名單管理（os/Blocklist.html，我的 → 好友與關係 → 黑名單）
 * - 你拉黑的角色（data.blocked）：解除拉黑時選一種方式（恢復原本關係／保留距離／重新成為朋友／全新開始），POST /api/characters/:id/block { on:false, mode }
 * - 把你拉黑的角色（data.blockedMe）：還剩多久、送朋友驗證（POST /api/characters/:id/verify）
 * 拉黑與解除都由你決定：免費、不限次數、不用 AI；角色不能替你改這份名單。拉黑期間沒收到的訊息不會補發。 */
(function () {
  'use strict';
  var W = window.WOS;
  var view = document.getElementById('blview'), wrap = document.getElementById('blsheet'), toastEl = document.getElementById('bltoast');
  if (!W || !view) return;
  var S = { chars: [], err: '' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var tT = 0;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 2600); }
  function pic(c) {
    var a = c && typeof c.avatar === 'string' ? c.avatar.trim() : '';
    if (!/^(https?:|data:image\/|blob:|\.?\/(?!uploads\/))/.test(a)) return '';
    try { return new URL(a, window.top.location.href).href; } catch (e) { return ''; }
  }
  function av(c) { var u = pic(c); return '<span class="bl-av">' + (u ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : esc(Array.from(String(c.name || '?'))[0] || '?')) + '</span>'; }
  function day(t) { var d = new Date(t); return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; }
  function left(t) {
    var m = Math.max(1, Math.round((t - Date.now()) / 60000));
    return m < 60 ? m + ' 分鐘' : m < 1440 ? Math.round(m / 60) + ' 小時' : Math.round(m / 1440) + ' 天';
  }
  function relOf(c) { return (c.data && c.data.rel) || {}; }
  function pauseOn(c) { var p = relOf(c).pause; return p && (p.autoResume === false || !p.until || p.until > Date.now()) ? p : null; }
  function meOn(c) { var m = c.data && c.data.blockedMe; return m && (!m.until || m.until > Date.now()) ? m : null; }
  function chOf(id) { return S.chars.filter(function (c) { return c.id === id; })[0]; }

  function render() {
    if (S.err) { view.innerHTML = '<p class="bl-load">' + esc(S.err) + '</p>'; return; }
    var mine = S.chars.filter(function (c) { return c.data && c.data.blocked; });
    var them = S.chars.filter(meOn);
    var h = '<section class="bl-sec"><div class="bl-h"><b>你拉黑的角色</b><span>' + mine.length + ' 位</span></div><div class="bl-card">';
    h += mine.length ? mine.map(function (c) {
      var b = c.data.blocked;
      return '<div class="bl-row">' + av(c) + '<span class="bl-tx"><b>' + esc(c.name) + '</b><small>' + day(b.at) + ' 拉黑' + (b.reason ? '・' + esc(b.reason) : '') + '</small></span><button type="button" class="bl-btn" data-b="wb" data-id="' + esc(c.id) + '">另一面</button><button type="button" class="bl-btn" data-b="un" data-id="' + esc(c.id) + '">解除</button></div>';
    }).join('') : '<p class="bl-empty">沒有拉黑任何角色</p>';
    h += '</div><p class="bl-note">拉黑後，TA 的訊息、主動來找你、來電、朋友圈和群組裡的發言你都看不到，你也傳不出去。拉黑免費、不限次數，也不會用到 AI 額度。</p></section>';
    h += '<section class="bl-sec"><div class="bl-h"><b>把你拉黑的角色</b><span>' + them.length + ' 位</span></div><div class="bl-card">';
    h += them.length ? them.map(function (c) {
      var m = meOn(c);
      return '<div class="bl-row">' + av(c) + '<span class="bl-tx"><b>' + esc(c.name) + '<span class="bl-tag">朋友驗證</span></b><small>' + (m.until ? '大約 ' + left(m.until) + '後自動解除' : '要等 TA 通過朋友驗證') + '</small></span><button type="button" class="bl-btn pri" data-b="vf" data-id="' + esc(c.id) + '">朋友驗證</button></div>';
    }).join('') : '<p class="bl-empty">目前沒有角色把你拉黑</p>';
    h += '</div><p class="bl-note">角色被你吵到、被騷擾時可能會把你拉黑。這段時間你傳的訊息會被拒收，也看不到 TA 的朋友圈。送一段自我介紹或道歉，TA 會照自己的個性決定要不要通過。</p></section>';
    // 其他關係設定：暫停互動、限制、隱藏、已刪好友、免打擾、取消關注（隱藏和刪除好友後聊天列表看不到 TA，這裡是找回的地方）
    var other = S.chars.filter(function (c) { var r = relOf(c); return !(c.data && c.data.blocked) && (pauseOn(c) || r.hidden || r.unfriend || r.mute || r.unfollow || (r.restrict && Object.keys(r.restrict).length)); });
    h += '<section class="bl-sec"><div class="bl-h"><b>其他關係設定</b><span>' + other.length + ' 位</span></div><div class="bl-card">';
    h += other.length ? other.map(function (c) {
      var r = relOf(c), tags = [], p = pauseOn(c), rs = r.restrict || {};
      if (p) tags.push(p.until ? '暫停中・剩 ' + left(p.until) : '暫停中');
      if (r.unfriend) tags.push('已刪除好友'); if (r.hidden) tags.push('已隱藏'); if (r.mute) tags.push('免打擾'); if (r.unfollow) tags.push('已取消關注');
      [['dm', '私聊'], ['voice', '通話'], ['group', '群組'], ['proactive', '主動訊息']].forEach(function (x) { if (rs[x[0]] === false) tags.push('限制' + x[1]); });
      var btn = r.unfriend ? ['readd', '加回好友'] : p ? ['resume', '恢復互動'] : r.hidden ? ['unhide', '取消隱藏'] : ['clear', '全部還原'];
      return '<div class="bl-row">' + av(c) + '<span class="bl-tx"><b>' + esc(c.name) + '</b><small>' + esc(tags.join('・')) + '</small></span><button type="button" class="bl-btn" data-b="' + btn[0] + '" data-id="' + esc(c.id) + '">' + btn[1] + '</button></div>';
    }).join('') : '<p class="bl-empty">沒有暫停、隱藏或被限制的角色</p>';
    h += '</div><p class="bl-note">這些在聊天室的「聊天設定 → 關係管理」設定。暫停互動時間到了會自動恢復（除非你選了直到手動恢復）。</p></section>';
    h += '<p class="bl-note" style="margin-top:22px;text-align:center;color:var(--dim)">拉黑、解除拉黑都只能由你決定，角色不能改你的黑名單。<br>解除後，拉黑期間的訊息不會補發。</p>';
    view.innerHTML = h;
  }

  function load() {
    return W.api('/api/characters').then(function (r) { S.chars = Array.isArray(r) ? r : []; S.err = ''; render(); })
      .catch(function (e) { S.err = e && e.message === 'offline' ? '請從 WARMTH OS 裡打開這一頁' : '讀不到角色：' + (e && e.message || ''); render(); });
  }

  function close() { wrap.hidden = true; wrap.innerHTML = ''; }
  function sheet(html) { wrap.innerHTML = '<div class="bl-sheet" role="dialog" aria-modal="true">' + html + '</div>'; wrap.hidden = false; var f = wrap.querySelector('[aria-checked="true"], textarea, button'); if (f) try { f.focus(); } catch (e) { /* 略過 */ } }

  var MODES = [
    ['restore', '恢復原本關係', '回到拉黑前的樣子，聊天紀錄和 TA 記得的事都還在。'],
    ['distance', '保留距離', '可以聊天，但 TA 不會主動來找你（之後可以在聊天設定打開）。'],
    ['friend', '重新成為朋友', '聊天紀錄保留，TA 會重新主動來找你。'],
    ['fresh', '全新開始', '清掉和 TA 的聊天紀錄，以及從這段聊天記下的事，像剛認識一樣。不能復原。']
  ];
  function unSheet(id) {
    var c = chOf(id); if (!c) return;
    var pick = 'restore';
    function draw() {
      sheet('<h3>解除對 ' + esc(c.name) + ' 的拉黑</h3><p class="bl-sub">選一種方式。拉黑期間的訊息不會補發。</p><div role="radiogroup" aria-label="解除方式">' +
        MODES.map(function (m) { return '<button type="button" role="radio" class="bl-opt' + (m[0] === 'fresh' ? ' warn' : '') + '" data-b="mode" data-m="' + m[0] + '" aria-checked="' + (pick === m[0]) + '"><i aria-hidden="true"></i><span><b>' + m[1] + '</b><small>' + m[2] + '</small></span></button>'; }).join('') +
        '</div><div class="bl-acts"><button type="button" data-b="x">取消</button><button type="button" class="go" data-b="unok" data-id="' + esc(id) + '">解除拉黑</button></div>');
    }
    wrap.__pick = function (m) { pick = m; draw(); };
    wrap.__mode = function () { return pick; };
    draw();
  }
  function doUn(id, btn) {
    var mode = wrap.__mode ? wrap.__mode() : 'restore', c = chOf(id);
    if (mode === 'fresh' && !confirm('確定要全新開始？和 ' + (c ? c.name : 'TA') + ' 的聊天紀錄會清掉，不能復原。')) return;
    btn.disabled = true;
    W.api('/api/characters/' + encodeURIComponent(id) + '/block', { body: { on: false, mode: mode } })
      .then(function () { close(); toast('已解除拉黑'); return load(); })
      .catch(function (e) { btn.disabled = false; toast('沒有成功：' + (e && e.message || '')); });
  }
  function vfSheet(id) {
    var c = chOf(id); if (!c) return;
    var nick = ''; try { var se = JSON.parse(localStorage.getItem('yowen_session') || 'null'); nick = (se && se.nick) || ''; } catch (e) { /* 略過 */ }
    sheet('<h3>朋友驗證</h3><p class="bl-sub">寫一段話給 ' + esc(c.name) + '，TA 接受後才能聊天。</p><textarea class="bl-ta" maxlength="120" aria-label="朋友驗證訊息">' + esc(nick ? '我是' + nick : '') + '</textarea>' +
      '<div class="bl-acts"><button type="button" data-b="x">取消</button><button type="button" class="go" data-b="vfok" data-id="' + esc(id) + '">傳送</button></div>');
  }
  function doVf(id, btn) {
    var ta = wrap.querySelector('textarea'), c = chOf(id);
    btn.disabled = true; btn.textContent = '等 TA 回覆…';
    W.api('/api/characters/' + encodeURIComponent(id) + '/verify', { body: { text: ta ? ta.value : '' } })
      .then(function (r) { close(); toast(r && r.accepted ? (c ? c.name : 'TA') + ' 通過了你的朋友驗證' : (c ? c.name : 'TA') + ' 還沒有通過'); return load(); })
      .catch(function (e) { btn.disabled = false; btn.textContent = '傳送'; toast(e && e.message || '沒有送到'); });
  }

  document.getElementById('blroot').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-b]');
    if (!b) { if (ev.target === wrap) close(); return; }
    var k = b.getAttribute('data-b'), id = b.getAttribute('data-id');
    if (k === 'back') W.back();
    else if (k === 'un') unSheet(id);
    else if (k === 'wb') { var wc = chOf(id); if (wc && window.WBArchive) window.WBArchive.open(wc, { toast: toast, changed: function (c2) { for (var q = 0; q < S.chars.length; q++) if (S.chars[q].id === c2.id) S.chars[q] = c2; }, closed: render }); }
    else if (k === 'mode') wrap.__pick(b.getAttribute('data-m'));
    else if (k === 'unok') doUn(id, b);
    else if (k === 'vf') vfSheet(id);
    else if (k === 'vfok') doVf(id, b);
    else if (k === 'x') close();
    else if (k === 'readd' || k === 'resume' || k === 'unhide' || k === 'clear') {
      var body = k === 'readd' ? { unfriend: false } : k === 'resume' ? { resume: true } : k === 'unhide' ? { hidden: false } : { mute: false, hidden: false, unfollow: false, unfriend: false, resume: true, restrict: { dm: true, voice: true, group: true, proactive: true } };
      b.disabled = true;
      W.api('/api/characters/' + encodeURIComponent(id) + '/rel', { body: body }).then(function () { toast('已還原'); return load(); }).catch(function (e) { b.disabled = false; toast('沒有成功：' + (e && e.message || '')); });
    }
  });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !wrap.hidden) close(); });
  load();
})();
