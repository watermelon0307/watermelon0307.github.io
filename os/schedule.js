/* TA 的一天（os/Schedule.html 的邏輯）
   資料：GET /api/characters/:id/schedule → { name, today:[{time, activity, place, mood, busy}], tomorrow（排好了才有）, now（現在那一段的 time）,
         clock（TA 那邊現在幾點）, locked（關係還沒到，看不到行程時的說明）, routine（固定作息）, ai（false＝沒設定 AI，用範本排） }
   重新安排：POST /api/characters/:id/schedule/regen { day:'today'|'tomorrow' }——後端清掉那天，再走原本的生成（QNA），不是另一套。
   固定作息：PUT /api/characters/:id { data:{ routine } }（關掉＝routine:null）；只有自己建立的角色能改。 */
(function () {
  'use strict';
  var W = window.WOS || null;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var toast = function (m) { if (W && W.toast) W.toast(m); };
  var api = function (p, o) { return W && W.live ? W.api(p, o) : Promise.reject(new Error('要從餘溫主畫面打開才看得到')); };
  var lsGet = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var lsSet = function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } };
  var safeImg = function (u) { return typeof u === 'string' && /^(https?:|data:image\/|blob:|\/|\.\/)/i.test(u.trim()) ? u.trim() : ''; };
  var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
  var LAST = 'warmth.schedule.last';
  var DEF_RT = { wake: '07:30', work: '09:00', lunch: '12:00', off: '18:30', sleep: '23:30' };
  var RT_KEYS = [['wake', '起床'], ['work', '上班／上課'], ['lunch', '午餐'], ['off', '收工'], ['sleep', '睡覺']];
  var IC = {
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-6-5.2-6-10a6 6 0 0 1 12 0c0 4.8-6 10-6 10zM12 12.2a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 10.5h11v9h-11zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>',
    moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z"/></svg>'
  };

  var chars = [], id = '', data = null, day = 'today', tok = 0, working = false, sheet = null;

  /* ───────── 角色列 ───────── */
  function initial(n) { var a = Array.from(String(n || 'T')); return a[a.length - 1] || 'T'; }
  function avatar(c, cls) {
    var u = safeImg(c.avatar);
    return '<span class="' + cls + '" aria-hidden="true">' + esc(initial(c.name)) + (u ? '<img alt="" src="' + esc(u) + '" onerror="this.remove()">' : '') + '</span>';
  }
  function renderChars() {
    var box = $('sd-chars');
    if (chars.length < 2) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = chars.map(function (c) {
      var on = c.id === id;
      return '<button type="button" role="tab" class="sd-char' + (on ? ' on' : '') + '" aria-selected="' + on + '" data-id="' + esc(c.id) + '">' + avatar(c, 'sd-av') + '<span>' + esc(c.name) + '</span></button>';
    }).join('');
    var cur = box.querySelector('.on');
    if (cur && cur.scrollIntoView) try { cur.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) { /* 略過 */ }
  }

  /* ───────── 讀資料 ───────── */
  function load(quiet) {
    if (!id) return Promise.resolve();
    var t = ++tok;
    if (!quiet) { data = null; renderLoading('TA 正在想今天要做什麼…'); }
    return api('/api/characters/' + encodeURIComponent(id) + '/schedule').then(function (d) {
      if (t !== tok) return;
      data = d; render();
    }, function (e) {
      if (t !== tok) return;
      if (!quiet) renderError(e && e.message ? e.message : '讀不到行程');
    });
  }
  function renderLoading(msg) {
    $('sd-now').innerHTML = '<div class="sd-wait"><i></i><span>' + esc(msg) + '</span></div>';
    $('sd-line').innerHTML = '';
    $('sd-empty').hidden = true;
    $('sd-acts').hidden = true;
    $('sd-foot').textContent = '';
  }
  function renderError(msg) {
    $('sd-now').innerHTML = '<div class="sd-msg"><b>現在看不到行程</b><span>' + esc(msg) + '</span></div>';
    $('sd-line').innerHTML = ''; $('sd-acts').hidden = true; $('sd-empty').hidden = true;
  }

  /* ───────── 畫面 ───────── */
  function curIndex(list) {
    if (!data || !data.now) return -1;
    for (var i = 0; i < list.length; i++) if (list[i].time === data.now) return i;
    return -1;
  }
  function localClock() { var d = new Date(); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function mins(s) { var p = String(s || '').split(':'); return (+p[0] || 0) * 60 + (+p[1] || 0); }
  function render() {
    var d = data;
    if (!d) return;
    var name = d.name || 'TA';
    document.title = name + ' 的一天';
    var seg = $('sd-day').querySelectorAll('[data-day]');
    for (var i = 0; i < seg.length; i++) { var on = seg[i].getAttribute('data-day') === day; seg[i].setAttribute('aria-selected', String(on)); seg[i].classList.toggle('on', on); }
    $('sd-day').parentNode.hidden = !!d.locked;

    // 上面那張「現在」
    var now = $('sd-now');
    if (d.locked) {
      now.innerHTML = '<div class="sd-msg sd-locked">' + IC.lock + '<b>還看不到 ' + esc(name) + ' 的行程</b><span>' + esc(d.locked) + '</span></div>';
    } else {
      var ci = curIndex(d.today), it = ci >= 0 ? d.today[ci] : null;
      var away = d.timezone && Math.abs(mins(d.clock) - mins(localClock())) > 30 ? '（' + name + ' 那邊）' : '';
      if (it) {
        now.innerHTML = '<div class="sd-now-k"><span>現在 ' + esc(d.clock) + esc(away) + '</span>' + (it.busy ? '<em class="sd-busy">忙，回覆會慢</em>' : '<em class="sd-free">有空，回得比較快</em>') + '</div>' +
          '<div class="sd-now-m">' + avatar({ name: name, avatar: d.avatar }, 'sd-av sd-av-l') + '<div><b>' + esc(it.activity) + '</b>' +
          '<span>' + (it.place ? IC.pin + esc(it.place) : '') + (it.mood ? '<i class="sd-mood">' + esc(it.mood) + '</i>' : '') + '</span></div></div>';
      } else {
        now.innerHTML = '<div class="sd-msg"><b>' + esc(name) + ' 今天還沒有行程</b><span>按下面的「重新安排今天」讓 TA 排一份。</span></div>';
      }
    }

    // 時間軸
    var list = d.locked ? [] : day === 'today' ? d.today : (d.tomorrow || []);
    var idx = day === 'today' ? curIndex(list) : -1;
    $('sd-line').innerHTML = list.map(function (x, i) {
      var cls = i === idx ? ' now' : idx >= 0 && i < idx ? ' past' : '';
      return '<li class="sd-slot' + cls + (x.busy ? ' busy' : '') + '"' + (i === idx ? ' aria-current="time"' : '') + '>' +
        '<time>' + esc(x.time) + '</time><i class="sd-dot" aria-hidden="true"></i>' +
        '<div class="sd-body"><b>' + esc(x.activity) + '</b>' +
        ((x.place || x.mood || x.busy || i === idx) ? '<span class="sd-meta">' +
          (i === idx ? '<em class="sd-tag-now">現在</em>' : '') +
          (x.place ? '<span class="sd-place">' + IC.pin + esc(x.place) + '</span>' : '') +
          (x.mood ? '<i class="sd-mood">' + esc(x.mood) + '</i>' : '') +
          (x.busy ? '<em class="sd-busy">忙，回覆會慢</em>' : '') + '</span>' : '') +
        '</div></li>';
    }).join('');
    var empty = $('sd-empty');
    if (!d.locked && day === 'tomorrow' && !d.tomorrow) {
      empty.hidden = false;
      empty.innerHTML = '<p>' + IC.moon + '明天的行程還沒排好。<br>通常到了明天，' + esc(name) + ' 才會決定要做什麼。</p>';
    } else if (!d.locked && !list.length) {
      empty.hidden = false; empty.innerHTML = '<p>這一天還沒有行程。</p>';
    } else empty.hidden = true;

    // 按鈕與說明
    var acts = $('sd-acts'), rb = $('sd-regen');
    acts.hidden = !!d.locked;
    rb.querySelector('span').textContent = working ? '正在重新安排…' : day === 'today' ? '重新安排今天' : d.tomorrow ? '重新安排明天' : '先幫 TA 排明天';
    rb.disabled = working;
    $('sd-foot').textContent = d.locked ? '' : !d.ai
      ? '現在沒有接上 AI：行程照職業的範本排。到「設定 → AI 服務」接上之後，' + name + ' 會照自己的性格排一天。'
      : '行程每天排一次，聊天時 ' + name + ' 會照著說自己在做什麼；忙的時段回覆會慢一點。' + (d.routine ? '有固定作息：' + d.routine.wake + ' 起床、' + d.routine.sleep + ' 睡覺。' : '');
  }

  /* ───────── 重新安排 ───────── */
  function regen(which) {
    if (working || !id) return;
    working = true; render();
    var name = (data && data.name) || 'TA';
    api('/api/characters/' + encodeURIComponent(id) + '/schedule/regen', { method: 'POST', body: { day: which } }).then(function (d) {
      data = d; working = false; day = which; render();
      toast(which === 'tomorrow' ? name + ' 把明天排好了' : name + ' 重新安排了今天');
    }, function (e) {
      working = false; render();
      toast(e && e.message ? e.message : '沒有排成功，等一下再試');
    });
  }
  function askRegen() {
    if (!data || working) return;
    var which = day, name = data.name || 'TA';
    if (which === 'tomorrow' && !data.tomorrow) { regen('tomorrow'); return; }
    openSheet('regen', which === 'today' ? '重新安排今天？' : '重新安排明天？',
      '<p class="sd-p">' + esc(name) + (which === 'today' ? ' 今天' : ' 明天') + '的行程會整份重排：在哪裡、心情、什麼時候忙都可能不一樣。已經聊過的內容不會改。' + (data.ai ? '' : '<br>（現在沒有接上 AI，重排還是照範本，結果會差不多。）') + '</p>' +
      '<div class="sd-btns"><button type="button" class="wk-btn-ghost" data-k="close">先不要</button><button type="button" class="wk-btn" data-k="regen" data-day="' + which + '">重新安排</button></div>');
  }

  /* ───────── 固定作息 ───────── */
  function editable() { var c = charById(id); return !!(c && (c.kind === 'custom' || c.kind === 'memorial')); }
  function charById(x) { for (var i = 0; i < chars.length; i++) if (chars[i].id === x) return chars[i]; return null; }
  function openRoutine() {
    if (!data) return;
    var rt = data.routine, on = !!rt, can = editable(), v = rt || DEF_RT, name = data.name || 'TA';
    var rows = RT_KEYS.map(function (k) {
      return '<label class="sd-rt"><span>' + esc(k[1]) + '</span><input class="wk-input" type="time" name="' + k[0] + '" value="' + esc(v[k[0]] || DEF_RT[k[0]]) + '"' + (can ? '' : ' disabled') + '></label>';
    }).join('');
    openSheet('routine', '固定作息',
      '<p class="sd-p">打開後，' + esc(name) + ' 每天的行程會照這五個時間排；關掉就依職業和性格自動安排。改了之後從下一次排行程開始算。</p>' +
      '<div class="sd-row"><div><b>固定作息</b><span>' + (on ? '開著' : '關著：自動安排') + '</span></div><button type="button" class="wk-switch" id="sd-rt-on" role="switch" aria-checked="' + on + '" aria-label="固定作息"' + (can ? '' : ' disabled') + '></button></div>' +
      '<div class="sd-rts" id="sd-rts"' + (on ? '' : ' hidden') + '>' + rows + '</div>' +
      (can ? '<div class="sd-btns"><button type="button" class="wk-btn-ghost" data-k="close">取消</button><button type="button" class="wk-btn" data-k="saveRt">儲存</button></div>'
        : '<p class="sd-p sd-dim">' + esc(name) + ' 不是你建立的角色，作息是設定好的，這裡只能看。想改的話，可以在角色設定把 TA 複製成自己的角色。</p>'));
  }
  function saveRoutine() {
    var b = $('sd-sheet-b'), on = $('sd-rt-on').getAttribute('aria-checked') === 'true', rt = null;
    if (on) {
      rt = {};
      RT_KEYS.forEach(function (k) { var el = b.querySelector('input[name="' + k[0] + '"]'); rt[k[0]] = el && /^\d{2}:\d{2}$/.test(el.value) ? el.value : DEF_RT[k[0]]; });
    }
    var btn = b.querySelector('[data-k="saveRt"]'); if (btn) btn.disabled = true;
    api('/api/characters/' + encodeURIComponent(id), { method: 'PUT', body: { data: { routine: rt } } }).then(function () {
      try { localStorage.setItem('warmth.char.rev', JSON.stringify({ id: id, t: Date.now() })); } catch (e) { /* 略過 */ }
      return load(true);
    }).then(function () {
      var name = (data && data.name) || 'TA';
      openSheet('afterRt', '作息存好了', '<p class="sd-p">從下一次排行程開始照' + (rt ? '新的作息' : '職業自動安排') + '。要現在就讓 ' + esc(name) + ' 照這樣重新安排今天嗎？</p>' +
        '<div class="sd-btns"><button type="button" class="wk-btn-ghost" data-k="close">先不用</button><button type="button" class="wk-btn" data-k="regen" data-day="today">重新安排今天</button></div>');
    }, function (e) {
      if (btn) btn.disabled = false;
      toast(e && e.message ? e.message : '沒有存成功');
    });
  }

  /* ───────── 抽屜 ───────── */
  function openSheet(kind, title, html) {
    sheet = kind; $('sd-sheet-t').textContent = title; $('sd-sheet-b').innerHTML = html;
    $('sd-scrim').hidden = false; $('sd-sheet').hidden = false;
    requestAnimationFrame(function () { $('sd-sheet').classList.add('on'); $('sd-scrim').classList.add('on'); });
  }
  function closeSheet() {
    if (!sheet) return false;
    sheet = null; $('sd-sheet').classList.remove('on'); $('sd-scrim').classList.remove('on');
    setTimeout(function () { if (!sheet) { $('sd-sheet').hidden = true; $('sd-scrim').hidden = true; $('sd-sheet-b').innerHTML = ''; } }, 260);
    return true;
  }

  /* ───────── 開始 ───────── */
  function pick(x) {
    if (!x || x === id) return;
    id = x; lsSet(LAST, id); day = 'today'; renderChars(); load();
  }
  function start() {
    var want = '';
    try { want = sessionStorage.getItem('warmth.schedule.char') || ''; sessionStorage.removeItem('warmth.schedule.char'); } catch (e) { want = ''; }
    want = want || lsGet(LAST) || '';
    renderLoading('正在找角色…');
    api('/api/characters').then(function (list) {
      chars = (Array.isArray(list) ? list : []).filter(function (c) { return c && c.id && c.kind !== 'npc'; })
        .sort(function (a, b) { return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0); });
      if (!chars.length) { renderError('還沒有角色。先到「聊天」認識一位角色吧。'); return; }
      id = charById(want) ? want : chars[0].id;
      lsSet(LAST, id);
      renderChars(); load();
    }, function (e) { renderError(e && e.message ? e.message : '讀不到角色'); });
  }

  $('sd-back').addEventListener('click', function () { if (!closeSheet()) { if (W && W.back) W.back(); else history.back(); } });
  $('sd-routine').addEventListener('click', openRoutine);
  $('sd-regen').addEventListener('click', askRegen);
  $('sd-scrim').addEventListener('click', closeSheet);
  $('sd-sheet-x').addEventListener('click', closeSheet);
  $('sd-chars').addEventListener('click', function (e) { var b = e.target.closest('[data-id]'); if (b) pick(b.getAttribute('data-id')); });
  $('sd-day').addEventListener('click', function (e) { var b = e.target.closest('[data-day]'); if (!b) return; day = b.getAttribute('data-day'); render(); });
  $('sd-sheet-b').addEventListener('click', function (e) {
    var b = e.target.closest('[data-k],#sd-rt-on');
    if (!b || b.disabled) return;
    if (b.id === 'sd-rt-on') {
      var on = b.getAttribute('aria-checked') !== 'true';
      b.setAttribute('aria-checked', String(on));
      $('sd-rts').hidden = !on;
      var lab = b.parentNode.querySelector('span'); if (lab) lab.textContent = on ? '開著' : '關著：自動安排';
      return;
    }
    var k = b.getAttribute('data-k');
    if (k === 'close') closeSheet();
    else if (k === 'regen') { var dd = b.getAttribute('data-day') || 'today'; closeSheet(); day = dd; regen(dd); }
    else if (k === 'saveRt') saveRoutine();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
  if (W) { var prev = W.handleBack; W.handleBack = function () { return closeSheet() || (prev ? prev.call(W) : false); }; }
  // 「現在」跟著時間走：每分鐘重讀一次（後端讀的是已排好的那份，不會重新生成）
  setInterval(function () { if (!document.hidden && data && !working && !sheet) load(true); }, 60000);
  document.addEventListener('wos:shown', function () {
    // 這一頁還開著、又從另一位角色的資料卡點進來：換成那一位
    var want = '';
    try { want = sessionStorage.getItem('warmth.schedule.char') || ''; sessionStorage.removeItem('warmth.schedule.char'); } catch (e) { want = ''; }
    if (want && charById(want) && want !== id) { pick(want); return; }
    if (data && !working) load(true);
  });
  start();
})();
