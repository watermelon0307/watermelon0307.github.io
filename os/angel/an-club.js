/* ANGEL.NET 2 · 社團（an-club.js，K1）：「社群」分頁和社團頁。Angel.html 排在 an-people.js 後面，接手它的 renderComms、openComm、loadComms
 * （an-people.js 原本的版本留著不動；data-a="comm" 照舊由那裡分派到 AN.openComm）。
 * - 列表：你建立的、你加入的、依資料整理的興趣小組（兩個以上角色有同一個興趣就成立，每組寫出依據：哪幾位、哪個興趣）、已封存的。
 * - 社團頁用 AN.page()：名稱、主題、介紹、依據或封存狀態、角色會不會在這裡開討論串（後端 threadNote 照實說），分頁「討論」（N2 的游標
 *   「載入更早的討論」）和「成員」（每位標 AI，寫出怎麼進來的：你邀請的、依資料整理、你加入的）。
 * - 你建立的社團：建立／編輯（名稱、主題、介紹、邀請或移出角色，最多 12 位）、封存（不刪任何東西，照樣可以閱讀）、恢復。
 *   後端：POST /api/an/community、/api/an/community/:id/edit、/api/an/community/:id/archive（index.app.js → yw-angel.js 的 createClub／editClub／archiveClub）。
 * 名稱、主題、介紹會交給模型讓成員照著開話題，表單上照實說。畫面對角色一律用「TA」。
 * 社團活動（K2）：社團頁的「活動」分頁。發起（名稱、開始時間、說明 → POST /api/an/post 帶 event＋community＋startsAt）、你的表態
 *   （會到／還不確定／不能來 → POST /api/an/event/:id/rsvp）、改時間（帶看到的版本 → POST /api/an/event/:id/time；別處先改過 409，不蓋掉）、
 *   取消（刪掉活動貼文，DELETE /api/an/post/:id）。成員的表態只列兩種：你按的、角色在活動貼文下真的寫的留言（標「AI 生成」）；
 *   改期前的表態另外標、不算進人數。改期通知、開始前提醒只在你打開 ANGEL.NET 時送出，畫面照實說。 */
(function () {
  'use strict';
  var AN = window.AN, esc = AN.esc, svg = AN.svg, IC = AN.IC;
  var PLUS = '<path d="M12 5v14M5 12h14"/>', EDIT = '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>';
  var BOX = '<path d="M4 6.5h16v3.5H4z"/><path d="M5.5 10v8.5h13V10"/><path d="M10 13.5h4"/>', UNDO = '<path d="M9 7L5 11l4 4"/><path d="M5 11h9a5 5 0 0 1 0 10h-3"/>';
  var CHECK = '<path d="M6 12.5l4 4 8-9"/>';
  var LIM = { name: 20, topic: 10, about: 80, members: 12 };
  var HOW = { owner: '建立這個社團', invite: '你邀請的', auto: '依資料整理：興趣相同', user: '你自己加入的' };
  function chars(s) { return Array.from(String(s || '')).length; }

  // ---------- 列表 ----------
  var all = null;
  function fetchAll() { return AN.api('/api/an/communities').then(function (r) { all = r.communities || []; return all; }); }
  // 發文時選社群（an-feed.js 的 compose 只列 joined）：封存的社團不能發文，所以不列
  AN.loadComms = function (fresh) {
    return (all && !fresh ? Promise.resolve(all) : fetchAll()).then(function (l) { return l.filter(function (c) { return !c.archived; }); });
  };
  function tagsOf(c) {
    return (c.v1 ? '<span class="an-tag an-cl-tag">從舊版帶入</span>' : c.mine ? '<span class="an-tag an-cl-tag">你建立的</span>' : c.genLabel ? '<span class="an-gen an-cl-gen">' + esc(c.genLabel) + '</span>' : '') +
      (c.joined && !c.mine ? '<span class="an-tag">已加入</span>' : '') + (c.archived ? '<span class="an-tag an-cl-arch">已封存</span>' : '');
  }
  function card(c) {
    var nums = c.members + ' 位成員 · ' + c.posts + ' 則貼文' + (c.last ? ' · ' + AN.when(c.last) : '');
    var why = c.archived ? '封存於 ' + AN.full(c.archivedAt) + '：可以閱讀，不會再有新的討論' : c.basis ? '依據：' + c.basis.text : c.topic ? '主題 · ' + c.topic : c.about || '';
    return '<button type="button" class="an-row an-cl-row" data-a="comm" data-id="' + esc(c.id) + '"><span class="an-rm"><b><span class="an-cl-nm">' + esc(c.name) + '</span>' + tagsOf(c) + '</b>' +
      '<small>' + esc(nums) + '</small>' + (why ? '<small class="an-cl-why">' + esc(why) + '</small>' : '') + '</span>' +
      (c.faces.length ? '<span class="an-faces" aria-hidden="true">' + c.faces.map(function (f) { return AN.av(f, 24); }).join('') + '</span>' : '') + svg(IC.chev) + '</button>';
  }
  function sec(title, note, list) {
    return list.length ? '<div class="an-sec"><h2>' + esc(title) + '</h2>' + (note ? '<small>' + esc(note) + '</small>' : '') + '</div><div class="an-rows">' + list.map(card).join('') + '</div>' : '';
  }
  AN.renderComms = function (el) {
    return fetchAll().then(function (list) {
      var live = list.filter(function (c) { return !c.archived; });
      var mine = live.filter(function (c) { return c.mine; }), joined = live.filter(function (c) { return !c.mine && c.joined; });
      var auto = live.filter(function (c) { return !c.mine && !c.joined; }), arch = list.filter(function (c) { return c.archived; });
      var head = '<div class="an-sec an-cl-head"><h2>社團與興趣小組</h2>' +
        (AN.LIVE ? '<button type="button" class="an-link an-cl-new" data-a="newclub">' + svg(PLUS) + '建立社團</button>' : '') + '</div>';
      if (!list.length) {
        el.innerHTML = head + AN.empty('還沒有社團', '兩位以上的角色有同一個興趣時，會自動整理出一個興趣小組（標「依資料整理」）。你也可以自己建立社團、邀請角色加入。',
          AN.LIVE ? '<button type="button" class="an-btn sm an-cl-b" data-a="newclub">' + svg(PLUS) + '建立社團</button>' : '');
        return;
      }
      var intro = !mine.length && !arch.length && AN.LIVE ? '<div class="an-card an-cl-intro"><b>建立你自己的社團</b><p>取個名字、寫一句社團在聊什麼，邀請兩位以上的角色。成員每天會在這裡開一串討論（AI 生成），你也可以在這裡發文。</p>' +
        (auto.length ? '<p class="an-hint">下面的興趣小組是依資料整理的：兩位以上的角色有同一個興趣就成立。</p>' : '') +
        '<button type="button" class="an-btn sm an-cl-b" data-a="newclub">' + svg(PLUS) + '建立社團</button></div>' : '';
      el.innerHTML = head + intro + sec('你建立的', '', mine) + sec('你加入的', '', joined) +
        sec(joined.length || mine.length ? '其他興趣小組' : '興趣小組', '依資料整理', auto) +
        sec('已封存', '你建立的，資料都還在', arch);
    });
  };
  AN.on('newclub', function () { openEditor(null); });

  // ---------- 社團頁 ----------
  function member(m) {
    return '<button type="button" class="an-row" data-a="profile" data-id="' + esc(m.id) + '">' + AN.av(m, 40) + '<span class="an-rm"><b>' + esc(m.id === 'me' ? '你' : m.name) + AN.badge(m) + '</b>' +
      '<small>' + esc((HOW[m.how] || '') + (m.tag && m.id !== 'me' ? (HOW[m.how] ? ' · ' : '') + m.tag : '')) + '</small></span>' + svg(IC.chev) + '</button>';
  }
  function pageHTML(c, tab) {   // tab：重新載入時留在原本的分頁（K2：在「活動」按了表態、改了時間不會跳回「討論」）
    var ais = c.members.filter(function (m) { return m.id !== 'me'; }).length, acts = '';
    if (AN.LIVE) {
      if (c.mine && c.archived) acts = '<button type="button" class="an-btn sm" data-op="restore">' + svg(UNDO) + '恢復</button>';
      else if (c.mine) acts = '<button type="button" class="an-btn ghost sm" data-op="edit">' + svg(EDIT) + '編輯</button><button type="button" class="an-btn sm" data-op="post">' + svg(PLUS) + '發文</button>';
      else if (!c.archived) acts = '<button type="button" class="an-btn sm' + (c.joined ? ' ghost' : '') + '" data-op="join">' + (c.joined ? '退出社群' : '加入社群') + '</button>' +
        (c.joined ? '<button type="button" class="an-btn sm" data-op="post">在這裡發文</button>' : '');
    }
    var note = c.archived ? '<span class="an-cl-arch">已封存</span>　' + esc((c.archivedAt ? AN.full(c.archivedAt) + ' 封存。' : '') + '社團、成員和討論都還在，可以照常閱讀；不能再發文，角色也不會再開新的討論串。' + (c.mine ? '按「恢復」就回到原本的樣子。' : ''))
      : c.basis ? '<span class="an-gen">依資料整理</span>　' + esc('依據：' + c.basis.text + '。角色的設定改了，成員和依據會跟著變。') : '';
    var after = c.archived ? '' : '<div class="an-cl-thread"><p class="an-hint">' + esc(c.threadNote || '') + '</p>' +
      (c.mine && ais < 2 && AN.LIVE ? '<button type="button" class="an-btn ghost sm an-cl-b" data-op="invite">' + svg(PLUS) + '邀請角色</button>' : '') + '</div>';
    if (c.v1 && AN.v1After) after = AN.v1After(c) + after;   // K4b：從舊版社團帶入的（下面 an-v1 那一段）
    var posts = c.posts.length ? AN.listHTML(c.posts) + AN.pageBtn('community', c.id, c, '載入更早的討論')
      : AN.empty('還沒有討論', c.archived ? '封存前沒有人在這裡發過文。' : c.joined ? '可以先開一串。' + (ais >= 2 ? '' : '邀請兩位以上的角色，TA 們也會在這裡開話題。') : '加入後就能在這裡發文。');
    return AN.page({
      key: 'comm:' + c.id, who: { id: c.id, name: c.name }, title: c.name, badge: tagsOf(c), tab: tab || '',
      sub: [c.topic ? '主題 · ' + c.topic : '', c.members.length + ' 位成員'].filter(Boolean),
      bio: c.about, note: note, after: after, actions: acts,
      tabs: [
        { id: 'posts', label: '討論', html: posts },
        { id: 'events', label: '活動', count: (c.events || []).filter(function (e) { return !e.started; }).length, html: eventsHTML(c) },
        { id: 'members', label: '成員', count: c.members.length, html: '<p class="an-hint an-ptip">除了你，成員都是 AI 角色帳號。</p><div class="an-rows">' + c.members.map(member).join('') + '</div>' }
      ]
    });
  }
  AN.openComm = function (raw) {
    var id = AN.cleanId(raw);
    if (!id) { if (raw) AN.panel({ title: '社群', aside: true, key: 'comm:bad', body: AN.gone('bad') }); return; }
    var box = AN.panel({ title: '社群', aside: true, key: 'comm:' + id, body: AN.skel(2) }), seq = 0;
    function load() {
      var my = ++seq;
      return AN.api('/api/an/community/' + encodeURIComponent(id)).then(function (c) {
        if (!box.isConnected || my !== seq) return;
        var h = box.parentNode && box.parentNode.querySelector('.an-sh-h h2');
        if (h) h.textContent = c.mine ? '社團' : '社群';
        var on = box.querySelector('.an-ptabs [aria-selected="true"]'), st = box.scrollTop;
        box.innerHTML = pageHTML(c, on ? on.getAttribute('data-tab') : '');
        if (on) box.scrollTop = st;
        bindEvents(box, c, function () { changed(); return box.isConnected ? load() : null; });
        box.querySelectorAll('[data-op]').forEach(function (b) {
          b.addEventListener('click', function () {
            var op = b.getAttribute('data-op');
            if (op === 'post') { AN.compose({ community: c.id, done: function () { if (box.isConnected) load(); } }); return; }
            if (op === 'edit' || op === 'invite') { openEditor(c, op === 'invite' ? 'members' : '', function () { if (box.isConnected) load(); }); return; }
            b.disabled = true;
            var req = op === 'restore' ? AN.api('/api/an/community/' + encodeURIComponent(c.id) + '/archive', { on: false }) : AN.api('/api/an/community/' + encodeURIComponent(c.id) + '/join', { on: !c.joined });
            req.then(function (r) {
              AN.toast(op === 'restore' ? '已恢復「' + c.name + '」' : r.joined ? '已加入 ' + c.name : '已退出 ' + c.name);
              changed();
              return load();
            }).catch(function (e) { b.disabled = false; AN.toast('沒有成功：' + AN.why(e)); });
          });
        });
      }).catch(function (e) {
        if (!box.isConnected || my !== seq) return;
        if (e && e.kind === 'missing') { box.innerHTML = AN.gone('community'); return; }
        box.innerHTML = AN.fail(e, 'retry-comm');
        var r = box.querySelector('[data-a="retry-comm"]');
        if (r) r.addEventListener('click', function (ev) { ev.stopPropagation(); box.innerHTML = AN.skel(2); load(); });
      });
    }
    load();
  };
  function changed() { all = null; if (AN.S.tab === 'comm' && AN.reload) AN.reload(true); }

  // ---------- 建立／編輯（名稱、主題、介紹、邀請角色）、封存 ----------
  function opId() { var s = ''; for (var i = 0; i < 24; i++) s += 'abcdefghijklmnopqrstuvwxyz0123456789'.charAt(Math.floor(Math.random() * 36)); return 'club' + s; }
  function openEditor(c, focus, done) {
    var lim = c && c.limits || LIM, box = AN.panel({ title: c ? '編輯社團' : '建立社團', key: c ? 'club-edit' : 'club-new', body: AN.skel(2) });
    var op = opId();
    AN.api('/api/an/people').then(function (r) {
      if (!box.isConnected) return;
      var ppl = (r.people || []).filter(function (a) { return a && a.id && !a.sys; });
      var picked = new Set(c ? (c.invited || []) : []), sending = false;
      box.innerHTML =
        '<div class="an-field"><label for="an-cl-n">名稱</label><input id="an-cl-n" maxlength="' + lim.name + '" autocomplete="off" data-focus placeholder="例如：週末散步社"><span class="an-count" data-nc aria-live="polite"></span></div>' +
        '<div class="an-field"><label for="an-cl-t">主題（選填）</label><input id="an-cl-t" maxlength="' + lim.topic + '" autocomplete="off" placeholder="例如：散步"></div>' +
        '<div class="an-field"><label for="an-cl-a">介紹（選填）</label><textarea id="an-cl-a" class="an-cl-about" maxlength="' + lim.about + '" rows="3" placeholder="一兩句話：大家在這裡聊什麼"></textarea><span class="an-count" data-ac aria-live="polite"></span>' +
        '<p class="an-hint">名稱、主題和介紹會交給模型，讓成員照著開話題（AI 生成）；你的其他資料不會。</p></div>' +
        '<div class="an-field" data-mem><span id="an-cl-ml">邀請角色</span><p class="an-hint" data-mh aria-live="polite"></p>' +
        (ppl.length ? '<div class="an-rows an-cl-pick" role="group" aria-labelledby="an-cl-ml">' + ppl.map(function (a) {
          var blk = a.block === 'block', sub = [a.tag, a.block === 'mute' ? '已靜音' : '', blk ? '已封鎖：先到 TA 的個人頁解除封鎖' : ''].filter(Boolean).join(' · ');
          return '<button type="button" class="an-row an-cl-o" role="checkbox" aria-checked="' + picked.has(a.id) + '" data-acc="' + esc(a.id) + '"' + (blk ? ' data-blk' : '') + '>' + AN.av(a, 36) +
            '<span class="an-rm"><b>' + esc(a.name) + AN.badge(a) + '</b><small>' + esc(sub) + '</small></span><span class="an-cl-ck" aria-hidden="true">' + svg(CHECK) + '</span></button>';
        }).join('') + '</div>' : '<p class="an-hint">ANGEL.NET 上還沒有角色帳號：在餘溫建立或加入角色後，TA 們會出現在這裡。沒有角色也可以先建立，之後再邀請。</p>') + '</div>' +
        '<p class="an-sp-err" data-err role="alert" hidden></p>' +
        '<div class="an-btns"><button type="button" class="an-btn wide an-cl-b" data-save>' + (c ? '儲存' : '建立社團') + '</button></div>' +
        (c ? '<div class="an-cl-archbox"><p class="an-hint">封存：社團、成員和討論都留著，照樣可以打開閱讀和匯出；只是不能再發文，角色也不會再開新的討論串。之後可以恢復。</p>' +
          '<button type="button" class="an-btn danger sm an-cl-b" data-arch>' + svg(BOX) + '封存這個社團</button></div>' : '');
      var nIn = box.querySelector('#an-cl-n'), tIn = box.querySelector('#an-cl-t'), aIn = box.querySelector('#an-cl-a');
      var save = box.querySelector('[data-save]'), err = box.querySelector('[data-err]'), mh = box.querySelector('[data-mh]');
      if (c) { nIn.value = c.name; tIn.value = c.topic || ''; aIn.value = c.about || ''; }
      function paint() {
        box.querySelector('[data-nc]').textContent = chars(nIn.value.trim()) + ' / ' + lim.name;
        box.querySelector('[data-ac]').textContent = chars(aIn.value) + ' / ' + lim.about;
        var n = picked.size;
        mh.textContent = '最多 ' + lim.members + ' 位，現在選了 ' + n + ' 位。' + (n < 2 ? '至少邀請兩位，角色才會在這裡開討論串（每個社團一天最多一串）。' : '被邀請的角色會直接成為成員，標「你邀請的」。');
        mh.classList.toggle('bad', n > lim.members);
        // 已封鎖的不能新邀請（已經是成員的可以移出）；滿 12 位時沒選的先停用
        box.querySelectorAll('.an-cl-o').forEach(function (b) { var on = picked.has(b.getAttribute('data-acc')); b.disabled = sending || (!on && (b.hasAttribute('data-blk') || n >= lim.members)); });
        save.disabled = sending || !nIn.value.trim() || n > lim.members;
        save.textContent = sending ? (c ? '儲存中…' : '建立中…') : c ? '儲存' : '建立社團';
      }
      function showErr(m, field) {
        err.textContent = m || ''; err.hidden = !m;
        var el = field === 'name' ? nIn : field === 'topic' ? tIn : field === 'about' ? aIn : field === 'members' ? box.querySelector('.an-cl-o:not([disabled])') : null;
        if (el) try { el.focus({ preventScroll: false }); } catch (e) { /* 略過 */ }
      }
      [nIn, tIn, aIn].forEach(function (el) { el.addEventListener('input', function () { showErr(''); paint(); }); });
      box.querySelectorAll('.an-cl-o').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = b.getAttribute('data-acc');
          if (picked.has(id)) picked.delete(id); else if (picked.size < lim.members) picked.add(id); else { AN.toast('最多邀請 ' + lim.members + ' 位'); return; }
          b.setAttribute('aria-checked', String(picked.has(id)));
          showErr(''); paint();
        });
      });
      save.addEventListener('click', function () {
        if (save.disabled) return;
        sending = true; paint();
        var body = { name: nIn.value, topic: tIn.value, about: aIn.value, members: Array.from(picked) };
        var req = c ? AN.api('/api/an/community/' + encodeURIComponent(c.id) + '/edit', Object.assign(body, { base: { name: c.name, topic: c.topic || '', about: c.about || '' } }))
          : AN.api('/api/an/community', Object.assign(body, { operationId: op }));
        req.then(function (res) {
          sending = false;
          if (!box.isConnected) return;
          AN.closeSheet();
          changed();
          if (c) {
            AN.toast('已儲存' + (res.added ? '，邀請了 ' + res.added + ' 位' : '') + (res.removed ? '，移出 ' + res.removed + ' 位' : ''));
            if (done) done();
          } else {
            AN.toast('已建立「' + res.name + '」');
            AN.openComm(res.id);
          }
        }).catch(function (e) {
          sending = false;
          if (!box.isConnected) return;
          paint();
          showErr('沒有' + (c ? '儲存' : '建立') + '：' + AN.why(e), e && e.data && e.data.field);
        });
      });
      var arch = box.querySelector('[data-arch]');
      if (arch) arch.addEventListener('click', function () {
        AN.confirm('封存「' + c.name + '」？', '社團、成員和討論都會留著，照樣可以打開閱讀；只是不能再發文，角色也不會再開新的討論串。之後可以恢復。', '封存', true).then(function (ok) {
          if (!ok || !box.isConnected) return;
          arch.disabled = true;
          AN.api('/api/an/community/' + encodeURIComponent(c.id) + '/archive', { on: true }).then(function () {
            if (box.isConnected) AN.closeSheet();
            AN.toast('已封存「' + c.name + '」：在「社群」分頁最下面的「已封存」可以找到');
            changed();
            if (done) done();
          }).catch(function (e) { arch.disabled = false; showErr(AN.why(e)); });
        });
      });
      paint();
      if (focus === 'members') {
        var m = box.querySelector('[data-mem]');
        setTimeout(function () { if (m && m.isConnected) { m.scrollIntoView({ block: 'start' }); var f = box.querySelector('.an-cl-o:not([disabled])'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } } }, 120);
      }
    }).catch(function (e) { if (box.isConnected) box.innerHTML = AN.fail(e); });
  }
  // ---------- 社團活動（K2） ----------
  var CAL = '<rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>', CLOCK = '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>';
  var RS = [['yes', '會到'], ['maybe', '還不確定'], ['no', '不能來']], WD = '日一二三四五六';
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function localVal(t) { var d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function parseLocal(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(v || ''));
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    return isNaN(d.getTime()) ? null : d.getTime();
  }
  function genOff() {   // 成員為什麼現在不會回覆（照設定照實說）
    var cf = AN.S && AN.S.cfg;
    if (!cf) return '';
    if (cf.freq === 'off') return 'ANGEL.NET 的生成暫停中：成員現在不會回覆，恢復後才會。';
    if (cf.ai === false) return '你關掉了模型：成員不會回覆，只會有你自己的表態。';
    return '';
  }
  function countLine(e) {
    var k = e.counts || {}, out = [];
    [['yes', '會到'], ['maybe', '還不確定'], ['no', '不能來'], ['said', '留言沒說來不來'], ['stale', '改期前的表態'], ['waiting', '還沒回覆']].forEach(function (x) { if (k[x[0]]) out.push(x[1] + ' ' + k[x[0]]); });
    return out.join(' · ');
  }
  function rsvpRow(r) {
    var me = r.who.id === 'me';
    return '<li class="an-ev-p' + (r.stale ? ' stale' : '') + '">' + AN.av(r.who, 32) + '<span class="an-rm"><b>' + esc(me ? '你' : r.who.name) + AN.badge(r.who) +
      '<span class="an-ev-st' + (r.state ? ' ' + r.state : '') + '">' + esc(r.stale ? '改期前：' + r.label : r.label) + '</span>' + (r.genLabel ? '<span class="an-gen an-cl-gen">' + esc(r.genLabel) + '</span>' : '') + '</b>' +
      (r.text ? '<small>「' + esc(r.text) + '」</small>' : me && r.state ? '<small>你自己按的</small>' : '') + '</span></li>';
  }
  function eventCard(c, e) {
    var d = new Date(e.startsAt), mineCan = AN.LIVE && e.mine && !e.started && !c.archived, my = e.my && !e.my.stale ? e.my.state : '';
    var h = '<article class="an-card an-ev' + (e.started ? ' past' : '') + '" data-evid="' + esc(e.id) + '">' +
      '<div class="an-ev-h"><span class="an-ev-day" aria-hidden="true"><small>' + (d.getMonth() + 1) + ' 月</small><b>' + d.getDate() + '</b><small>週' + WD.charAt(d.getDay()) + '</small></span>' +
      '<span class="an-ev-t"><b>' + esc(e.title) + '</b><small>' + svg(CLOCK) + esc(e.when + (e.started ? ' · 已經開始' : ' 開始')) + '</small>' +
      (e.ver > 1 ? '<small class="an-ev-v">改過時間（第 ' + e.ver + ' 版）' + (e.notice ? '：改期通知送到 ' + e.notice.told + '／' + e.notice.of + ' 位成員' : '') + '</small>' : '') + '</span></div>' +
      (e.body && e.body !== e.title ? '<p class="an-ev-body">' + esc(e.body) + '</p>' : '') +
      '<p class="an-ev-sum">' + esc(countLine(e) || '還沒有人回覆') + '</p>';
    if (AN.LIVE && !e.started && !c.archived && e.member) h += '<div class="an-field an-ev-my"><span id="an-evm-' + esc(e.id) + '">你的表態</span><div class="an-seg an-ev-seg" role="group" aria-labelledby="an-evm-' + esc(e.id) + '">' +
      RS.map(function (x) { return '<button type="button" data-ev="rsvp" data-v="' + x[0] + '" aria-pressed="' + (my === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      (e.my && e.my.stale ? '<p class="an-hint">活動改過時間：你之前的表態是改期前的，按一下新的。</p>' : '') + '</div>';
    h += '<ul class="an-ev-ps" aria-label="成員的表態">' + e.rsvps.map(rsvpRow).join('') + '</ul>';
    h += '<div class="an-btns an-ev-acts">' + (e.post ? '<button type="button" class="an-btn ghost sm an-cl-b" data-a="open" data-id="' + esc(e.post) + '">' + svg(IC.news) + '活動貼文和留言</button>' : '') +
      (mineCan ? '<button type="button" class="an-btn ghost sm an-cl-b" data-ev="time">' + svg(CLOCK) + '改時間</button><button type="button" class="an-btn danger sm an-cl-b" data-ev="cancel">取消活動</button>' : '') + '</div>';
    return h + '</article>';
  }
  function eventsHTML(c) {
    var list = c.events || [], up = list.filter(function (e) { return !e.started; }), past = list.filter(function (e) { return e.started; }), off = genOff();
    var add = AN.LIVE && c.canEvent ? '<button type="button" class="an-btn sm an-cl-b" data-ev="new">' + svg(CAL) + '發起活動</button>' : '';
    var how = '<p class="an-hint an-ptip">成員的表態只有兩種：你自己按的，和角色在活動貼文下真的寫的留言（AI 生成，開始前三天內才會回）。改期通知、開始前兩小時的提醒在你打開 ANGEL.NET 時送出；有開始時間的活動也會排進「設定 › 待辦與行事曆」。</p>' +
      (off ? '<p class="an-hint">' + esc(off) + '</p>' : '');
    if (!list.length) return AN.empty('還沒有活動', c.archived ? '封存前沒有人在這裡發起活動。' : c.canEvent ? '定一個時間，邀社團成員一起。成員會在活動貼文下回覆要不要來（AI 生成）。' : '加入後就能在這裡發起活動。', add) + (c.canEvent ? how : '');
    return (add ? '<div class="an-btns">' + add + '</div>' : '') + how +
      (up.length ? up.map(function (e) { return eventCard(c, e); }).join('') : '<p class="an-hint">接下來沒有活動。</p>') +
      (past.length ? '<div class="an-sec"><h2>已經開始的</h2></div>' + past.map(function (e) { return eventCard(c, e); }).join('') : '');
  }
  function bindEvents(box, c, reload) {
    box.querySelectorAll('[data-ev]').forEach(function (b) {
      b.addEventListener('click', function () {
        var op = b.getAttribute('data-ev'), card = b.closest('[data-evid]'), id = card && card.getAttribute('data-evid');
        var e = (c.events || []).filter(function (x) { return x.id === id; })[0];
        if (op === 'new') { openEventEditor(c, null, reload); return; }
        if (!e) return;
        if (op === 'time') { openEventEditor(c, e, reload); return; }
        if (op === 'rsvp') {
          var v = b.getAttribute('data-v');
          if (b.getAttribute('aria-pressed') === 'true') return;
          card.querySelectorAll('[data-ev="rsvp"]').forEach(function (x) { x.disabled = true; });
          AN.api('/api/an/event/' + encodeURIComponent(e.id) + '/rsvp', { state: v, ver: e.ver }).then(function () {
            AN.toast('你的表態：' + RS.filter(function (x) { return x[0] === v; })[0][1]);
            reload();
          }).catch(function (er) { AN.toast('沒有成功：' + AN.why(er)); reload(); });
          return;
        }
        if (op === 'cancel') {
          AN.confirm('取消「' + e.title + '」？', '會刪掉這則活動貼文，城市新聞的報導一起拿掉，行事曆也不再列出；底下的留言和大家的表態不會再顯示。', '取消活動', true).then(function (ok) {
            if (!ok || !e.post) return;
            AN.api('/api/an/post/' + encodeURIComponent(e.post), undefined, 'DELETE').then(function () { AN.toast('已取消「' + e.title + '」'); reload(); })
              .catch(function (er) { AN.toast('沒有成功：' + AN.why(er)); });
          });
        }
      });
    });
  }
  // 發起（e 是 null）或改時間（e 是那個活動）
  function openEventEditor(c, e, done) {
    var box = AN.panel({ title: e ? '改時間' : '發起活動', key: e ? 'club-ev-time' : 'club-ev-new', body: '' }), op = opId(), sending = false;
    var min = localVal(Date.now() + 6e4);
    box.innerHTML = (e ? '<p class="an-bio">「' + esc(e.title) + '」現在是 ' + esc(e.when) + '。</p>' :
      '<div class="an-field"><label for="an-ev-n">活動名稱</label><input id="an-ev-n" maxlength="40" autocomplete="off" data-focus placeholder="例如：週六晚上去河堤散步"><span class="an-count" data-nc aria-live="polite"></span></div>') +
      '<div class="an-field"><label for="an-ev-at">開始時間</label><input id="an-ev-at" type="datetime-local" class="an-ev-at" min="' + min + '"' + (e ? ' data-focus value="' + esc(localVal(e.startsAt)) + '"' : '') + '></div>' +
      (e ? '' : '<div class="an-field"><label for="an-ev-d">說明（選填）</label><textarea id="an-ev-d" class="an-cl-about" maxlength="200" rows="3" placeholder="地點、要帶什麼、想找誰一起"></textarea><span class="an-count" data-dc aria-live="polite"></span></div>') +
      '<p class="an-hint">' + (e ? '改了之後，每位成員只會收到最新時間的一則通知；改期前的表態會標成「改期前」，成員會照新的時間重新回覆（AI 生成）。'
        : '活動貼文會發在「' + esc(c.name) + '」的討論裡，城市新聞也會報導（活動一律公開）。名稱、時間和說明會交給模型，讓成員回覆要不要來（AI 生成）。') + '</p>' +
      '<p class="an-sp-err" data-err role="alert" hidden></p><div class="an-btns"><button type="button" class="an-btn wide an-cl-b" data-save>' + (e ? '儲存新的時間' : '發起活動') + '</button></div>';
    var nIn = box.querySelector('#an-ev-n'), atIn = box.querySelector('#an-ev-at'), dIn = box.querySelector('#an-ev-d'), save = box.querySelector('[data-save]'), err = box.querySelector('[data-err]');
    function showErr(m, el) { err.textContent = m || ''; err.hidden = !m; if (el) try { el.focus(); } catch (x) { /* 略過 */ } }
    function paint() {
      if (nIn) box.querySelector('[data-nc]').textContent = chars(nIn.value.trim()) + ' / 40';
      if (dIn) box.querySelector('[data-dc]').textContent = chars(dIn.value) + ' / 200';
      save.disabled = sending || (nIn && !nIn.value.trim()) || !atIn.value;
      save.textContent = sending ? '送出中…' : e ? '儲存新的時間' : '發起活動';
    }
    [nIn, atIn, dIn].forEach(function (el) { if (el) { el.addEventListener('input', function () { showErr(''); paint(); }); el.addEventListener('change', paint); } });
    save.addEventListener('click', function () {
      if (save.disabled) return;
      var at = parseLocal(atIn.value);
      if (at == null) { showErr('選一個開始時間', atIn); return; }
      if (at <= Date.now()) { showErr('開始時間要在現在之後', atIn); return; }
      if (e && at === e.startsAt) { showErr('時間沒有變', atIn); return; }
      sending = true; paint();
      var req = e ? AN.api('/api/an/event/' + encodeURIComponent(e.id) + '/time', { startsAt: at, ver: e.ver })
        : AN.api('/api/an/post', { event: true, community: c.id, title: nIn.value.trim(), text: (dIn.value.trim() || nIn.value.trim()), startsAt: at, vis: 'public', operationId: op });
      req.then(function (r) {
        sending = false;
        if (box.isConnected) AN.closeSheet();
        AN.toast(e ? (r && r.duplicate ? '已經是這個時間了' : '已改到新的時間：成員會收到一則通知') : '活動已發起，也排進了行事曆');
        if (r && r.help) setTimeout(function () { AN.help(r.help); }, 380);
        if (done) done();
      }).catch(function (er) {
        sending = false;
        if (!box.isConnected) return;
        paint();
        showErr('沒有' + (e ? '改成' : '發起') + '：' + AN.why(er), er && er.data && er.data.field === 'startsAt' ? atIn : null);
        if (er && er.status === 409 && done) done();   // 別處先改過：背後的社團頁先換成最新的
      });
    });
    paint();
  }
  AN.openClubEditor = openEditor;
})();

/* 舊版社團搬到新版（K4b）：「社群」分頁最下面列出你在舊版 ANGEL.NET 加入或建立的社團，按「搬到新版」才把名稱、介紹和群聊紀錄
 * 複製成你的社團（POST /api/an/v1clubs/:id/import；yw-angel.js 的 importV1）。舊版社團一個字都不改，朋友圈的「舊版社團」照樣打得開。
 * 搬過的寫「已搬到新版」＋「打開」；舊版之後又多了訊息就多一顆「補上新訊息」（只補新的，不重複）。
 * 搬過來的社團頁多一張說明卡：從哪個舊版社團、幾則紀錄、看紀錄、「移除帶入的紀錄」（POST /api/an/community/:id/v1undo，舊版不動，之後可以再搬）。
 * 舊版的成員是虛構居民：只帶入 TA 們說過的話（標「AI 生成」或「範例」），不會變成這裡的成員。 */
(function () {
  'use strict';
  var AN = window.AN, esc = AN.esc, svg = AN.svg, IC = AN.IC;
  var MOVE = '<path d="M5 12h12"/><path d="M13 7l5 5-5 5"/>', OLD = '<path d="M4 6.5h16v11H4z"/><path d="M4 10h16"/>';
  function day(t) { var d = new Date(t); return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(); }
  function refresh() { if (AN.loadComms) AN.loadComms(true).catch(function () { /* 發文框下次再讀 */ }); if (AN.S && AN.S.tab === 'comm' && AN.reload) AN.reload(true); }
  function row(r) {
    var mv = r.moved, sub = ['群聊 ' + r.msgs + ' 則', r.builtin ? '你加入的內建社團' : '你在舊版建立的'];
    var why = mv ? '在新版是「' + mv.name + '」' + (mv.archived ? '（已封存）' : '') + '，搬了 ' + mv.msgs + ' 則' + (r.more ? '；舊版之後又多了 ' + r.more + ' 則' : '') + '。' : r.about;
    var btns = mv ? (r.more ? '<button type="button" class="an-btn ghost sm an-cl-b" data-a="v1import" data-id="' + esc(r.id) + '">補上新訊息</button>' : '') +
        '<button type="button" class="an-btn ghost sm an-cl-b" data-a="comm" data-id="' + esc(mv.id) + '">打開</button>'
      : '<button type="button" class="an-btn sm an-cl-b" data-a="v1import" data-id="' + esc(r.id) + '">' + svg(MOVE) + '搬到新版</button>';
    return '<div class="an-row col wrap an-v1-row" data-v1="' + esc(r.id) + '"><div style="display:flex;align-items:center;gap:12px;min-width:0">' + AN.av({ id: r.id, name: r.emoji || r.name }, 40) +
      '<span class="an-rm"><b><span class="an-cl-nm">' + esc(r.name) + '</span>' + (mv ? '<span class="an-tag">已搬到新版</span>' : '') + '</b><small>' + esc(sub.join(' · ')) + '</small>' +
      (why ? '<small class="an-cl-why">' + esc(why) + '</small>' : '') + (r.posts ? '<small>舊版廣場上這個社團的 ' + r.posts + ' 則動態不會搬，留在舊版。</small>' : '') + '</span></div>' +
      (AN.LIVE ? '<div class="an-btns">' + btns + '</div>' : '') + '</div>';
  }
  function section(d) {
    var list = d && d.clubs || [];
    if (!list.length) return '';
    var left = list.filter(function (r) { return !r.moved; }).length;
    return '<div class="an-sec an-v1-head"><h2>舊版社團</h2><small>' + (left ? '還有 ' + left + ' 個沒搬' : '都搬過了') + '</small></div>' +
      '<div class="an-card an-cl-intro an-v1-card"><p>搬到新版會把名稱、介紹和群聊紀錄（照原本的時間）複製成你的社團。舊版社團和它的紀錄都不會被改動，朋友圈的「舊版社團」照樣打得開。</p>' +
      '<p class="an-hint">舊版的成員是虛構居民，不會變成新版的成員：只帶入 TA 們說過的話，標「AI 生成」或「範例」（以前沒有模型時補的範本句）。紀錄只有你看得到，不會交給模型。要有討論串，搬過來後再邀請你的角色。</p>' +
      (AN.W && AN.W.openApp ? '<button type="button" class="an-btn ghost sm an-cl-b" data-a="v1old">' + svg(OLD) + '打開舊版社團</button>' : '') + '</div>' +
      '<div class="an-rows an-v1-rows" style="margin-top:12px">' + list.map(row).join('') + '</div>';
  }
  var base = AN.renderComms;
  AN.renderComms = function (el) {
    var mine = AN.LIVE ? AN.api('/api/an/v1clubs').catch(function () { return null; }) : Promise.resolve(null);
    return Promise.all([base.apply(this, arguments), mine]).then(function (x) {
      var h = section(x[1]);
      if (h) el.insertAdjacentHTML('beforeend', '<div class="an-v1">' + h + '</div>');   // el 是還沒換上的暫存 div（an-main.js 的 render）
      return x[0];
    });
  };
  AN.on('v1old', function () { if (AN.W && AN.W.openApp) AN.W.openApp('#/feed/clubs'); });
  AN.on('v1import', function (el) {
    var id = el.getAttribute('data-id');
    if (!id || el.disabled) return;
    el.disabled = true;
    AN.api('/api/an/v1clubs/' + encodeURIComponent(id) + '/import', {}).then(function (r) {
      AN.toast(r.duplicate ? '已經搬過了，舊版沒有新的訊息' : r.created ? '已搬到新版「' + r.name + '」：群聊紀錄 ' + r.total + ' 則' : '已補上舊版後來的 ' + r.added + ' 則訊息' + (r.revived ? '，紀錄串也放回來了' : ''));
      if (r.left) setTimeout(function () { AN.toast('還有 ' + r.left + ' 則沒搬完：再按一次「補上新訊息」'); }, 2400);
      refresh();
      if (r.created) AN.openComm(r.id);
    }).catch(function (e) { el.disabled = false; AN.toast('沒有搬：' + AN.why(e)); });
  });
  // 社團頁的說明卡（an-club.js 的 pageHTML 放在討論串說明的上面）
  AN.v1After = function (c) {
    var v = c.v1 || {};
    if (v.gone) return '<div class="an-card an-cl-intro an-v1-card"><b>從舊版帶入</b><p class="an-hint">帶入的群聊紀錄已經移除了；社團留著，因為裡面有後來的貼文或活動。舊版社團還在，想要的話可以從「社群」分頁最下面再搬一次。</p></div>';
    return '<div class="an-card an-cl-intro an-v1-card"><b>從舊版帶入</b><p>' + esc('從舊版社團「' + v.name + '」帶入' + (v.at ? '（' + day(v.at) + '）' : '') + '：群聊紀錄 ' + v.msgs + ' 則照原本的時間放在「討論」裡，只有你看得到，不會交給模型。') + '</p>' +
      '<p class="an-hint">舊版的成員是虛構居民，只帶入了 TA 們說過的話，沒有成為這裡的成員。舊版社團沒有被改動，朋友圈的「舊版社團」照樣打得開。</p>' +
      '<div class="an-btns">' + (v.post && !v.deleted ? '<button type="button" class="an-btn ghost sm an-cl-b" data-a="open" data-id="' + esc(v.post) + '">' + svg(IC.chat) + '看群聊紀錄</button>' : '') +
      (AN.LIVE ? '<button type="button" class="an-btn ghost sm an-cl-b" data-a="v1undo" data-id="' + esc(c.id) + '" data-n="' + (v.msgs || 0) + '" data-later="' + (v.later || 0) + '">移除帶入的紀錄</button>' : '') + '</div></div>';
  };
  AN.on('v1undo', function (el) {
    var id = el.getAttribute('data-id'), n = +el.getAttribute('data-n') || 0, later = +el.getAttribute('data-later') || 0;
    if (!id || el.disabled) return;
    AN.confirm('移除從舊版帶入的紀錄？', '會刪掉新版這裡的群聊紀錄（' + n + ' 則）' + (later ? '，連同你後來在那串留的 ' + later + ' 則留言' : '') + '。社團裡沒有後來的貼文或活動時，這個社團也一起拿掉。舊版社團和它的紀錄不會被動，之後可以再搬一次。', '移除', true).then(function (ok) {
      if (!ok) return;
      el.disabled = true;
      AN.api('/api/an/community/' + encodeURIComponent(id) + '/v1undo', {}).then(function (r) {
        AN.toast(r.kept ? '已移除帶入的紀錄；社團留著（裡面有後來的貼文或活動）' : '已移除帶入的紀錄和這個社團；舊版社團還在');
        if (!r.kept && el.isConnected) { if (el.closest('#anaside')) AN.closeAside(); else AN.closeSheet(); }   // 社團不在了：關掉這一頁
        refresh();
        if (r.kept) AN.openComm(id);
      }).catch(function (e) { el.disabled = false; AN.toast('沒有移除：' + AN.why(e)); });
    });
  });
})();
