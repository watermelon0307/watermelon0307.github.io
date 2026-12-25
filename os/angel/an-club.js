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
      key: 'comm:' + c.id, who: { id: c.id, name: c.book ? c.book.title : c.name }, title: c.name,   // 讀書會的頭像用書名的第一個字（名稱常以「《」開頭）
      badge: tagsOf(c), tab: tab || '',
      sub: [c.topic ? '主題 · ' + c.topic : '', c.members.length + ' 位成員'].filter(Boolean),
      bio: c.about, note: note, after: after, actions: acts,
      tabs: [
        c.book ? { id: 'book', label: '讀書會', count: c.book.chapters.length, html: bookHTML(c) } : null,   // K3：讀書會的書、章節、排程、你的進度
        { id: 'posts', label: '討論', html: posts },
        { id: 'events', label: '活動', count: (c.events || []).filter(function (e) { return !e.started; }).length, html: eventsHTML(c) },
        { id: 'members', label: '成員', count: c.members.length, html: '<p class="an-hint an-ptip">除了你，成員都是 AI 角色帳號。</p><div class="an-rows">' + c.members.map(member).join('') + '</div>' }
      ]
    });
  }
  AN.openComm = function (raw, target) {
    var id = AN.cleanId(raw);
    if (!id) { if (raw) AN.panel({ title: '社群', aside: true, key: 'comm:bad', body: AN.gone('bad') }); return; }
    var box = AN.panel({ title: '社群', aside: true, key: 'comm:' + id, body: AN.skel(2) }), seq = 0;
    function load() {
      var my = ++seq, version=eventVersion;
      return Promise.all([AN.api('/api/an/community/' + encodeURIComponent(id)), clubBook(id)]).then(function (res) {
        var c = res[0]; c.book = res[1];   // K3：這個社團是讀書會的話，連著那本書（章節、排程、你的進度）
        if (!box.isConnected || my !== seq) return;
        var h = box.parentNode && box.parentNode.querySelector('.an-sh-h h2');
        if (h) h.textContent = c.mine ? '社團' : '社群';
        var on = box.querySelector('.an-ptabs [aria-selected="true"]'), st = box.scrollTop;
        var jump = !on && target && target.id === id && target.kind === 'community' ? target : null;
        target = null;
        var tab = jump && jump.event ? 'events' : jump && jump.book && jump.book === c.book?.id ? 'book' : '';
        box.innerHTML = pageHTML(c, on ? on.getAttribute('data-tab') : tab);
        if (tab) {
          var key = tab === 'book' ? 'data-no' : 'data-evid';
          var list = box.querySelectorAll(tab === 'book' ? '.an-bk-ch[data-no]' : 'article[data-evid]');
          var match = Array.from(list).find(function (el) { return el.getAttribute(key) === String(tab === 'book' ? jump.chapter : jump.event); });
          if (match) {
            match.tabIndex = -1; match.focus({ preventScroll: true });
            match.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          } else AN.toast('這個安排已不在社團目前的清單中');
        }
        if (on) box.scrollTop = st;
        watchEvents(box,c,load,version);
        bindEvents(box, c, function () { changed(); return box.isConnected ? load() : null; });
        if (c.book) bindBook(box, c, function () { changed(); return box.isConnected ? load() : null; });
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
  // 只在活動分頁顯示時排下一個開始或結束時間。抽屜換層、縮小或關閉時撤掉計時器。
  const eventPanels=new WeakMap();
  let eventTimer, eventVersion=0, eventVisible=true, retired=false, slotDraft;
  function refreshEvents() {
    clearTimeout(eventTimer);
    if(slotDraft && (!slotDraft.box.isConnected || !AN.sheetEl.classList.contains('on') || retired || !eventVisible || document.hidden))forgetSlots();
    if (retired || !eventVisible || document.hidden) return;
    const now=Date.now();
    let next=Infinity;
    for (const host of [AN.sheetEl,AN.aside]) {
      if (!host || host.hidden)continue;
      const box=host.querySelector('.an-sh-b'), job=eventPanels.get(box);
      if (!job || job.busy || !box.querySelector('[data-tab="events"][aria-selected="true"]')) continue;
      if (job.at>now && job.version===eventVersion) { next=Math.min(next,job.at); continue; }
      job.busy=true;
      const focus=document.activeElement, id=focus?.closest('[data-evid]')?.dataset.evid;
      job.reload().then(()=>{
        if (id && box.isConnected && document.activeElement===document.body) {
          const article=Array.from(box.querySelectorAll('[data-evid]')).find(x=>x.dataset.evid===id);
          article?.querySelector('button')?.focus({preventScroll:true});
        }
      });
    }
    if (Number.isFinite(next)) eventTimer=setTimeout(refreshEvents,Math.max(10,Math.min(2147483000,next-now+50)));
  }
  if (AN.W?.on)AN.W.on(ev=>{
    if(ev?.type==='refresh' && slotDraft?.personal && /^(?:life:calendar|todos?|plans?|reminders?)(?:$|:)/.test(ev.scope))forgetSlots();
    if(ev?.type==='refresh' && /^(?:all|an:events|an:contacts|an:cfg|privacy|relationship|schedule|characters?)(?:$|:)/.test(ev.scope))forgetSlots();
    if (ev?.type==='refresh' && (ev.scope==='an:events'||ev.scope==='all')) { ++eventVersion;refreshEvents(); }
  });
  if (AN.W?.onVisibility)AN.W.onVisibility(v=>{eventVisible=!!v;refreshEvents();});
  if (AN.W?.onOwnerChange)AN.W.onOwnerChange(()=>{retired=true;forgetSlots();clearTimeout(eventTimer);});
  document.addEventListener('visibilitychange',refreshEvents);
  window.addEventListener('pagehide',()=>{forgetSlots();clearTimeout(eventTimer);});
  window.addEventListener('pageshow',refreshEvents);
  const eventObserver=new MutationObserver(refreshEvents);
  for (const pane of [AN.sheetEl,AN.aside])if(pane)eventObserver.observe(pane,{childList:true,attributes:true,attributeFilter:['hidden','class']});
  document.addEventListener('click',e=>{if(e.target.closest?.('[data-tab]'))queueMicrotask(refreshEvents);});
  function watchEvents(box,c,reload,version) {
    const at=Math.min(...(c.events||[]).map(e=>e.phase==='upcoming'?e.startsAt:e.phase==='running'?e.endsAt:Infinity));
    eventPanels.set(box,{at:Number.isFinite(at)?Date.now()+Math.max(0,at-c.events[0].asOf):Infinity,reload,version});
    refreshEvents();
  }
  function genOff() {   // 成員為什麼現在不會回覆（照設定照實說）
    var cf = AN.S && AN.S.cfg;
    if (!cf) return '';
    if (cf.freq === 'off') return 'ANGEL.NET 的生成暫停中：成員現在不會回覆，恢復後才會。';
    if (cf.participate) return '已開啟社團參與。獲准角色會在活動前一天內按自己的日程表態，規則模擬不使用模型。';
    if (cf.ai === false) return '目前沒有開啟模型回覆和角色社團參與。';
    return '';
  }
  function countLine(e) {
    var k = e.counts || {}, out = [];
    [['yes', '會到'], ['maybe', '還不確定'], ['no', '不能來'], ['said', '留言沒說來不來'], ['stale', '改期前的表態'], ['waiting', '還沒回覆']].forEach(function (x) { if (k[x[0]]) out.push(x[1] + ' ' + k[x[0]]); });
    return out.join(' · ');
  }
  function rsvpRow(r,arrivals) {
    var me = r.who.id === 'me';
    return '<li class="an-ev-p' + (r.stale ? ' stale' : '') + '">' + AN.av(r.who, 32) + '<span class="an-rm"><b>' + esc(me ? '你' : r.who.name) + AN.badge(r.who) +
      '<span class="an-ev-st' + (r.state ? ' ' + r.state : '') + '">' + esc(r.stale ? '改期前：' + r.label : r.label) + '</span>' + (r.genLabel ? '<span class="an-gen an-cl-gen">' + esc(r.genLabel) + '</span>' : '') + '</b>' +
      (arrivals.has(r.who.id) ? '<small>' + (me ? '你已報到' : '已到場 · 規則模擬') + '</small>' : '') +
      (r.text ? '<small>「' + esc(r.text) + '」</small>' : me && r.state ? '<small>'+(r.organizerDefault ? '發起時預設' : '本人表態')+'</small>' : '') + '</span></li>';
  }
  function eventCard(c, e) {
    const attendance=e.attendance||{}, arrivals=new Set((attendance.people||[]).map(p=>p.id));
    var d = new Date(e.startsAt), mineCan = AN.LIVE && e.member && e.mine && !e.started && !c.archived, my = e.my && !e.my.stale ? e.my.state : '';
    var h = '<article class="an-card an-ev' + (e.started ? ' past' : '') + '" data-evid="' + esc(e.id) + '">' +
      '<div class="an-ev-h"><span class="an-ev-day" aria-hidden="true"><small>' + (d.getMonth() + 1) + ' 月</small><b>' + d.getDate() + '</b><small>週' + WD.charAt(d.getDay()) + '</small></span>' +
      '<span class="an-ev-t"><b>' + esc(e.title) + '</b><small>' + svg(CLOCK) + esc(e.when + ' 開始 · ' + e.durationMin + ' 分鐘 · ' + e.phaseLabel) + '</small>' +
      (e.ver > 1 ? '<small class="an-ev-v">改過時間（第 ' + e.ver + ' 版）' + (e.notice ? '：改期通知送到 ' + e.notice.told + '／' + e.notice.of + ' 位成員' : '') + '</small>' : '') + '</span></div>' +
      (e.body && e.body !== e.title ? '<p class="an-ev-body">' + esc(e.body) + '</p>' : '') +
      '<p class="an-ev-sum">' + esc(countLine(e) || '還沒有人回覆') + '</p>';
    if (AN.LIVE && !e.started && !c.archived && e.member) h += '<div class="an-field an-ev-my"><span id="an-evm-' + esc(e.id) + '">你的表態</span><div class="an-seg an-ev-seg" role="group" aria-labelledby="an-evm-' + esc(e.id) + '">' +
      RS.map(function (x) { return '<button type="button" data-ev="rsvp" data-v="' + x[0] + '" aria-pressed="' + (my === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      (e.my && e.my.stale ? '<p class="an-hint">活動改過時間：你之前的表態是改期前的，按一下新的。</p>' : '') + '</div>';
    if (e.started && !c.archived && e.member)
      h+='<p class="an-ev-sum" aria-live="polite">實際報到 ' + arrivals.size + ' 人 · 角色共同參與 ' + (attendance.pairs||0) + ' 組</p>';
    if (AN.LIVE && attendance.canCheckIn)
      h+='<button type="button" class="an-btn sm an-cl-b" data-ev="checkin">本人報到</button>';
    h += '<ul class="an-ev-ps" aria-label="成員的表態">' + e.rsvps.map(r=>rsvpRow(r,arrivals)).join('') + '</ul>';
    for(const [link,caption] of [[e.previous,'上一場'],[e.following,'下一場']])if(link?.post)
      h+='<button type="button" class="an-series" data-a="open" data-id="'+esc(link.post)+'" data-series>'+
        '<span>'+caption+' · '+esc(dueText(link.startsAt))+' · 看貼文</span><b>'+esc(link.title)+'</b></button>';
    const repeat=AN.LIVE && c.canEvent && e.mine && e.member && e.post && e.phase==='finished' && !e.following &&
      [...arrivals].filter(id=>id!=='me').length>=2;
    h += '<div class="an-btns an-ev-acts">' + (repeat?'<button type="button" class="an-btn sm an-cl-b" data-ev="again">'+svg(CAL)+'再約一場</button>':'') + (e.post ? '<button type="button" class="an-btn ghost sm an-cl-b" data-a="open" data-id="' + esc(e.post) + '">' + svg(IC.news) + '活動貼文和留言</button>' : '') +
      (mineCan ? '<button type="button" class="an-btn ghost sm an-cl-b" data-ev="time">' + svg(CLOCK) + '改時間</button><button type="button" class="an-btn danger sm an-cl-b" data-ev="cancel">取消活動</button>' : '') + '</div>';
    return h + '</article>';
  }
  function eventsHTML(c) {
    var list = c.events || [], up = list.filter(function (e) { return !e.started; }), past = list.filter(function (e) { return e.started; }), off = genOff();
    var add = AN.LIVE && c.canEvent ? '<button type="button" class="an-btn sm an-cl-b" data-ev="new">' + svg(CAL) + '發起活動</button>' : '';
    var how = '<p class="an-hint an-ptip">表態來源分為本人、AI 生成留言和規則模擬。「會到」是事前表態。活動開始後可本人報到，角色出席會標示為規則模擬。活動會同步到「待辦與行事曆」。</p>' +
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
        if (op === 'again') { openEventEditor(c,null,reload,e);return; }
        if (op === 'checkin') {
          if (b.disabled) return;
          b.disabled=true;
          AN.api('/api/an/event/'+encodeURIComponent(e.id)+'/checkin',{ver:e.ver}).then(function() {
            AN.toast('你已報到');reload();
          }).catch(function(er){AN.toast(AN.why(er));reload();});
          return;
        }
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
  // Only one editor is active. Revoke its temporary suggestions on hide,
  // owner change, panel close or settings change. Typed fields stay intact.
  function forgetSlots() {slotDraft?.invalidate();}
  function wireSlots(box,c,e,atIn,paint,showErr,isSending,prior) {
    const find=box.querySelector('[data-find-slots]'), list=box.querySelector('[data-slot-list]');
    const mine=box.querySelector('[data-slot-personal]');
    mine.checked=false;
    const info=box.querySelector('[data-slot-info]'),length=box.querySelector('#an-ev-length');
    const summary=box.querySelector('[data-slot-summary]'),accept=box.querySelector('[data-slot-accept]');
    const day=box.querySelector('[data-slot-day]'), now=new Date();
    for(let i=1;i<=7;i++){
      const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()+i,12);
      const date=localVal(+d).slice(0,10);
      const option=document.createElement('option');
      option.textContent=(i===1?'明天 · ':'')+(d.getMonth()+1)+'/'+d.getDate()+'（週'+WD.charAt(d.getDay())+'）';
      option.value=date;day.append(option);
    }
    const period=()=>day.options[day.selectedIndex].text;
    const normal=box.querySelector('[data-slot-normal]');
    let again=prior?{id:prior.id,ver:prior.ver}:null;
    if(again) {
      const same=new Date(prior.startsAt);
      same.setDate(same.getDate()+7);
      const next=localVal(+same).slice(0,10);
      if([...day.options].some(o=>o.value===next))day.value=next;
      atIn.readOnly=true;
      atIn.closest('.an-field').hidden=true;
      normal.addEventListener('click',()=>{
        if(isSending())return;
        again=null;atIn.readOnly=false;atIn.closest('.an-field').hidden=false;
        const title=box.parentNode?.querySelector('.an-sh-h h2');
        if(title)title.textContent='發起活動';
        normal.closest('[data-returning]').hidden=true;
        box.querySelector('[data-slot-audience]').hidden=false;
        review=false;clear();showErr('');
        info.textContent='已改成一般活動。可手動輸入時間或比對所有已授權成員的作息。';
        atIn.focus();
      });
    }
    const duration=()=>e?e.durationMin:Number(length.value);
    let choice,typed,request,calendarAccess,expiration,review=false;
    const clear=(preserve=false,message='')=>{
      if(slotDraft?.box===box)slotDraft=null;
      clearTimeout(expiration);
      request?.abort();request=null;
      // The in-page API can recheck this particular result at submit.
      // Revoke that access as soon as the user clears the suggestions.
      calendarAccess?.abort();calendarAccess=null;
      if(choice&&!preserve)atIn.value=typed;
      choice=null;
      info.textContent=message;
      list.replaceChildren();
      find.textContent='找共同空檔';
      find.removeAttribute('aria-busy');
      paint();
    };
    function invalidate(message='畫面或行程已更新，請重新找時間或手動輸入。'){
      if(choice && typed)review=true;
      clear(false,again?'請重新查詢上次到場角色的空檔，或改發一般活動。':message);
    }
    accept.addEventListener('click',()=>{review=false;showErr('');paint();});
    const active=()=>box.isConnected && !document.hidden && !retired && eventVisible && AN.sheetEl.classList.contains('on');
    function label(t,end) {
      const a=new Date(t),b=new Date(end),date=d=>(d.getMonth()+1)+'/'+d.getDate(),hh=d=>p2(d.getHours())+':'+p2(d.getMinutes());
      return date(a)+'（'+WD[a.getDay()]+'）'+hh(a)+' – '+(date(a)!==date(b)?date(b)+' ':'')+hh(b);
    }
    async function search(){
      if(!active() || request || isSending())return;
      if(choice && typed)review=true;
      clear();showErr('');
      const signal=(request=new AbortController()).signal,span=duration(),when=day.value;
      const personal=mine.checked;
      if(personal)calendarAccess=request;
      slotDraft={box,invalidate,personal};
      find.disabled=true;find.setAttribute('aria-busy','true');
      info.textContent=again?'正在比對上次到場角色的作息…':'正在比對社團成員的作息…';paint();
      try {
        const data=await AN.api('/api/an/community/'+encodeURIComponent(c.id)+'/slots',
          {durationMin:span,...(personal?{personal:true}:{}),...(when?{day:when}:{}),...(again?{again}:{}),...(e?{event:e.id,ver:e.ver}:{})},'POST',signal);
        if(signal.aborted)return;
        if(!active() || duration()!==span || day.value!==when || personal!==mine.checked){clear();return;}
        if(personal && data?.personal!==true)throw Error('未能確認個人行事曆，請更新後再試。');
        if(!Array.isArray(data?.slots) || !!again!==(data.returning===true) || (data.day??'')!==when || data.durationMin!==span || !Number.isFinite(data.ttlMs))throw Error('請重新開啟社團。');
        if(personal && !data.slots.length){clear(false,period()+' 沒有同時合適的時段。請換一天或縮短活動時間。');return;}
        if(!data.slots.length){clear(false,period()+' 找不到合適的時段，可以換一天、縮短活動或'+(again?'改發一般活動。':'手動選時間。'));return;}
        for(const s of data.slots){
          if(personal && typeof s.allDay!=='boolean')throw Error('無法確認個人行事曆。');
          if(!s.ticket || !Number.isSafeInteger(s.startsAt) || !Number.isInteger(s.available) || s.available<2 ||
              parseLocal(localVal(s.startsAt))!==s.startsAt)throw Error('時段格式已變更，請重新查詢。');
          const button=document.createElement('button'),title=document.createElement('b'),note=document.createElement('span');
          button.type='button';button.className='an-slot';button.setAttribute('aria-pressed','false');
          title.textContent=label(s.startsAt,s.startsAt+span*60000);
          note.textContent=(again?'上次到場的 ':'')+s.available+' 位角色有空 · '+(s.estimated?'含作息估算':'依已排行程');
          if(personal && s.allDay)note.textContent+=' · 我有全天事項';
          button.append(title,note);
          button.addEventListener('click',()=>{
            if(!active() || signal.aborted || !button.isConnected || isSending())return;
            const reset=choice===s;
            if(!choice)typed=atIn.value;
            review=false;
            choice=reset?null:s;
            atIn.value=reset?typed:localVal(s.startsAt);
            for(const b of list.children)b.setAttribute('aria-pressed',String(b===button&&!reset));
            info.textContent=reset?(again?'已取消選取。':'已還原你輸入的時間。'):(again?'已選定。':'已填入開始時間。')+'再點一次可取消，送出時會重新比對。';
            showErr('');paint();
          });
          list.append(button);
        }
        find.textContent='重新查詢';
        info.textContent=period()+(personal?' · 已避開餘溫行事曆中的定時項目。送出前會重新比對。':' · 選一個時段填入，僅供參考。出席以活動頁為準。');
        expiration=setTimeout(()=>invalidate('建議已過期，請重新查詢。'),Math.min(data.ttlMs,300000));
      } catch(err){
        if(!signal.aborted)clear(false,AN.why(err));
      } finally {
        if(request?.signal===signal){request=null;find.removeAttribute('aria-busy');paint();}
      }
    }
    for(const event of ['input','change']){
      atIn.addEventListener(event,()=>{if(!choice || atIn.value!==localVal(choice.startsAt)){review=false;clear(true);}});
      for(const target of [length,day])target?.addEventListener(event,()=>{if(choice&&typed)review=true;clear();});
    }
    mine.addEventListener('change',()=>{
      if(choice && typed)review=true;
      clear(false,mine.checked?'按「找共同空檔」後選一個時段。要手動輸入，請先取消勾選。':'已關閉個人比對。可重新查詢或手動輸入。');
      showErr('');
    });
    find.addEventListener('click',search);
    return {
      option:()=>choice?{slot:choice.ticket,...(again?{again}:{})}:{},
      busy:()=>!!request||review||!!((again||mine.checked)&&!choice),
      returning:()=>!!again,
      invalidate,
      paint(){
        const at=parseLocal(atIn.value),span=duration();
        const caption=at&&span?(again?'下一場 · ':review?'原先時間 · ':'')+label(at,at+span*60000):'';
        if(summary.textContent!==caption)summary.textContent=caption;
        accept.hidden=!review||mine.checked;
        accept.disabled=isSending();
        find.disabled=!!request||isSending();
        for(const el of [atIn,length,day,mine,normal,...list.children])if(el)el.disabled=isSending();
      }
    };
  }
  // 發起（e 是 null）或改時間（e 是那個活動）
  function openEventEditor(c, e, done, prior) {
    var box = AN.panel({ title: e ? '改時間' : prior?'再約一場':'發起活動', key: e ? 'club-ev-time' : 'club-ev-new', body: '' }), op = opId(), sending = false;
    var min = localVal(Date.now() + 6e4);
    box.innerHTML = (prior?'<div data-returning><p class="an-ev-sum">上一場 · '+esc(prior.title)+'</p>'+
      '<p class="an-hint">最多比對上次到場、目前仍授權的 12 位角色。新活動公開給所有人，會連到上一場。每位成員都要重新表態。</p>'+
      '<button type="button" data-slot-normal class="an-btn ghost sm an-cl-b">改發一般活動</button></div>':'')+
      (e ? '<p class="an-bio">「' + esc(e.title) + '」現在是 ' + esc(e.when) + '。</p>' :
      '<div class="an-field"><label for="an-ev-n">活動名稱</label><input id="an-ev-n" maxlength="40" autocomplete="off" data-focus placeholder="例如：週六晚上去河堤散步"><span class="an-count" data-nc aria-live="polite"></span></div>') +
      '<div class="an-field"><label for="an-ev-at">開始時間</label><input id="an-ev-at" type="datetime-local" class="an-ev-at" min="' + min + '"' + (e ? ' data-focus value="' + esc(localVal(e.startsAt)) + '"' : '') + '></div>' +
      (e ? '' : '<div class="an-field"><label for="an-ev-length">活動長度</label><select id="an-ev-length" class="an-ev-at">'+
        [30,60,90,120,180].map(n=>'<option value="'+n+'"'+(n===(prior?.durationMin||60)?' selected':'')+'>'+n+' 分鐘</option>').join('')+'</select></div>')+
      '<div class="an-ev-slots"><div class="an-field"><label for="an-slot-day">比對哪一天</label>'+
      '<select id="an-slot-day" data-slot-day class="an-ev-at"><option value="">接下來 24 小時</option></select></div>'+
      '<label class="an-slot-personal"><input type="checkbox" autocomplete="off" data-slot-personal aria-describedby="an-slot-note"><span>避開我的餘溫行程</span></label>'+
      '<small class="an-hint" id="an-slot-note">只在本機比對有時間的待辦和行程。全天事項只提示，個人內容不公開。</small>'+
      '<button class="an-btn ghost" type="button" data-find-slots>找共同空檔</button>'+
      '<small class="an-hint" data-slot-audience'+(prior?' hidden':'')+'>比對最多 12 位已授權的自有角色。只顯示人數，未排的日子用作息估算，不會自動報名。</small>'+
      '<p class="an-hint" data-slot-info role="status"></p><div data-slot-list></div></div>'+
      (e ? '' : '<div class="an-field"><label for="an-ev-d">說明（選填）</label><textarea id="an-ev-d" class="an-cl-about" maxlength="200" rows="3" placeholder="地點、要帶什麼、想找誰一起"></textarea><span class="an-count" data-dc aria-live="polite"></span></div>') +
      '<p class="an-hint">' + (e ? '改了之後，每位成員只會收到最新時間的一則通知；改期前的表態會標成「改期前」，成員會照新的時間重新回覆（AI 生成）。'
        : '活動貼文會發在「' + esc(c.name) + '」的討論裡，城市新聞也會報導（活動一律公開）。開啟模型回覆時，模型可能讀取名稱、時間和說明。規則模擬不產生留言。') + '</p>' +
      '<p class="an-slot-summary" data-slot-summary aria-live="polite"></p>'+
      '<button class="an-btn ghost" type="button" hidden data-slot-accept>確認沿用原先時間</button>'+
      '<p class="an-sp-err" data-err role="alert" hidden></p><div class="an-btns"><button type="button" class="an-btn wide an-cl-b" data-save>' + (e ? '儲存新的時間' : '發起活動') + '</button></div>';
    var nIn = box.querySelector('#an-ev-n'), atIn = box.querySelector('#an-ev-at'), dIn = box.querySelector('#an-ev-d'), save = box.querySelector('[data-save]'), err = box.querySelector('[data-err]');
    function showErr(m, el) { err.textContent = m || ''; err.hidden = !m; if (el) try { el.focus(); } catch (x) { /* 略過 */ } }
    function paint() {
      if (nIn) box.querySelector('[data-nc]').textContent = chars(nIn.value.trim()) + ' / 40';
      if (dIn) box.querySelector('[data-dc]').textContent = chars(dIn.value) + ' / 200';
      slots.paint();
      save.disabled = sending || slots.busy() || (nIn && !nIn.value.trim()) || !atIn.value;
      // WebKit can lose a tap if the previous input's blur/change
      // replaces the button's text node between pointerdown and click.
      const label = sending ? '送出中…' : e ? '儲存新的時間' : slots.returning()?'公開發起下一場':'發起活動';
      if (save.textContent !== label) save.textContent = label;
    }
    if(prior)nIn.value=prior.title;
    const slots=wireSlots(box,c,e,atIn,paint,showErr,()=>sending,prior);
    [nIn, atIn, dIn].forEach(function (el) { if (el) { el.addEventListener('input', function () { showErr(''); paint(); }); el.addEventListener('change', paint); } });
    save.addEventListener('click', function () {
      if (save.disabled) return;
      var at = parseLocal(atIn.value);
      if (at == null) { showErr('選一個開始時間', atIn); return; }
      if (at <= Date.now()) { showErr('開始時間要在現在之後', atIn); return; }
      if (e && at === e.startsAt) { showErr('時間沒有變', atIn); return; }
      sending = true; paint();
      var req = e ? AN.api('/api/an/event/' + encodeURIComponent(e.id) + '/time', { startsAt: at, ver: e.ver, ...slots.option() })
        : AN.api('/api/an/post', { event: true, community: c.id, title: nIn.value.trim(), text: (dIn.value.trim() || nIn.value.trim()), startsAt: at, durationMin:Number(box.querySelector('#an-ev-length').value), vis: 'public', operationId: op, ...slots.option() });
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
        if (er?.status===409 && slots.option().slot)slots.invalidate();
        if(er?.status===507)showErr(er.message || '請先別離開。確認儲存空間後用原內容再試一次。');
        else showErr('沒有' + (e ? '改成' : '發起') + '：' + AN.why(er), er && er.data && er.data.field === 'startsAt' ? atIn : null);
        if (er && er.status === 409 && done) done();   // 別處先改過：背後的社團頁先換成最新的
      });
    });
    paint();
  }
  AN.openClubEditor = openEditor;

  // ---------- 讀書會（K3） ----------
  // 書只來自你在「一起看書」（os/Read.html）書架上按「帶到讀書會」帶過來的那一本；沒有書就不能建立（表單只說怎麼帶，不放建立鍵；後端也擋）。
  // 讀書會＝你建立的社團＋一本書＋章節排程（第一章的時間、每幾天一章，排進行事曆）。社團頁多一個「讀書會」分頁：你的進度（一起看書回報的位置、
  // 你按的「我讀完這章」）、每一章的狀態（未開始／討論中／已討論）和 AI 心得則數、「去讀這章」（打開一起看書到那一章）、「討論室」。
  // 討論室（kind 'book' 的房間）：只有你按「請成員聊聊這章」或說了話才請成員寫（每一則標「AI 生成」並寫出根據：哪一章的哪段摘錄）；
  // 沒有計時器、不自己往下；關掉、疊上別的抽屜、切到背景時馬上取消進行中的請求（寫到一半的一句都不寫）。
  // 路由：GET/POST /api/an/books、GET /api/an/books/:id、POST /api/an/bookclub、/api/an/books/:id/plan|progress|room、GET/POST /api/an/rooms/:id/book
  var BOOKI = '<path d="M4.5 5.5c2.6-.9 5-.6 7.5 1v13c-2.5-1.6-4.9-1.9-7.5-1z"/><path d="M19.5 5.5c-2.6-.9-5-.6-7.5 1v13c2.5-1.6 4.9-1.9 7.5-1z"/>';
  var WG = AN.W || window.WOS || {}, EVERY = [1, 2, 3, 5, 7, 14], BK_ACT = {
    angel: ['settings', 'ANGEL.NET 設定'], pause: ['lv-pause', '到「誰可以主動找你」恢復', 1], ai: ['fix-ai', '去設定 AI', 1], retry: ['bk-retry', '再試一次'],
    quota: ['fix-quota', '查看額度', 1], ledger: ['fix-ledger', '核對明細', 1], topup: ['fix-topup', '去充值', 1], login: ['fix-login', '重新登入']
  };
  function clubBook(id) { return AN.api('/api/an/books?community=' + encodeURIComponent(id)).then(function (r) { return (r.books || [])[0] || null; }).catch(function () { return null; }); }
  function dueText(t) { if (!t) return '還沒排時間'; var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + '（週' + WD.charAt(d.getDay()) + '）' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function canGo() { return !!(WG && typeof WG.go === 'function'); }
  function goRead(b, ch) {   // 打開一起看書到那一章（Read.html 讀 sessionStorage 的 warmth.read.goto）
    try { sessionStorage.setItem('warmth.read.goto', JSON.stringify({ book: b.id, ref: b.ref || '', from: ch ? ch.from : 0, no: ch ? ch.no : 0, t: Date.now() })); } catch (e) { /* 寫不進去就只打開 */ }
    if (canGo()) WG.go('Read.html'); else AN.toast('到餘溫主畫面打開「一起看書」');
  }
  function progLine(b) {
    var p = b.progress || {}, n = b.chapters ? b.chapters.length : b.chapterCount;
    if (!p.at) return '還沒有進度：在「一起看書」打開這本書，讀到哪裡會自動記下來；也可以在每一章按「我讀完了」。';
    return '你的進度：讀到第 ' + Math.max(1, p.ch || 1) + '／' + n + ' 章（' + (p.pct || 0) + '%）' + (p.done && p.done.length ? ' · 標了讀完 ' + p.done.length + ' 章' : '') + ' · ' + AN.when(p.at) + ' 更新';
  }
  function bookHTML(c) {
    var b = c.book, pl = b.plan, own = AN.LIVE && c.mine && !c.archived, n = b.chapters.length, auto = b.chapters.length && b.chapters[0].auto;
    var h = '<article class="an-card an-bk">' +
      '<div class="an-ev-h"><span class="an-ev-day an-bk-ic" aria-hidden="true">' + svg(BOOKI) + '</span><span class="an-ev-t"><b>《' + esc(b.title) + '》</b>' +
      '<small>' + esc([b.author, b.chars + ' 字', n + (auto ? ' 段（沒有章節標題，照段落自動分段）' : ' 章')].filter(Boolean).join(' · ')) + '</small></span></div>' +
      '<p class="an-hint">書的文字是你在「一起看書」帶過來的那一份。成員在討論室只讀到那一章的一段摘錄（最多 ' + b.limits.excerpt + ' 字），心得都是 AI 生成，會寫出根據。</p>' +
      '<p class="an-ev-sum">' + esc(progLine(b)) + '</p>' +
      '<p class="an-ev-sum">' + esc(pl ? '排程：第一章 ' + dueText(pl.start) + '，之後每 ' + pl.every + ' 天一章（也排進「我的 › 聊天與 AI › 待辦與行事曆」）' : '還沒排時間') + '</p>' +
      '<div class="an-btns an-ev-acts"><button type="button" class="an-btn sm an-cl-b" data-bk="read" data-no="' + (b.progress && b.progress.ch || 1) + '">' + svg(BOOKI) + '接著讀</button>' +
      (own ? '<button type="button" class="an-btn ghost sm an-cl-b" data-bk="plan">' + svg(CAL) + '改排程</button>' : '') + '</div></article>';
    if (c.archived) h += '<p class="an-hint">讀書會已經封存：以前的討論都還在，可以閱讀；不會再開新的討論室。</p>';
    h += '<ol class="an-bk-chs" aria-label="章節">' + b.chapters.map(function (ch) {
      var st = ch.status === 'open' ? ' yes' : '', meta = [ch.due ? dueText(ch.due) : '', ch.chars + ' 字'].filter(Boolean).join(' · ');
      var talk = ch.lines ? 'AI 心得 ' + ch.lines + ' 則' : ch.rooms ? '討論室裡還沒有 AI 心得' : '還沒開討論室';
      return '<li class="an-card an-bk-ch' + (ch.status === 'done' ? ' past' : '') + '" data-no="' + ch.no + '"><div class="an-bk-ct"><b>' + esc(ch.title) + '<span class="an-ev-st' + st + '">' + esc(ch.statusLabel) + '</span></b>' +
        '<small>' + esc(meta) + '</small><small>' + esc(talk + (ch.read ? ' · 一起看書讀過了' : '')) + '</small></div>' +
        '<div class="an-btns"><button type="button" class="an-btn ghost sm an-cl-b" data-bk="read" data-no="' + ch.no + '">去讀這章</button>' +
        (ch.room || (own && AN.LIVE) ? '<button type="button" class="an-btn ghost sm an-cl-b" data-bk="room" data-no="' + ch.no + '">' + svg(IC.chat) + (ch.room ? '討論室' : '開討論室') + '</button>' : '') +
        (AN.LIVE ? '<button type="button" class="an-btn ghost sm an-cl-b an-bk-done" data-bk="done" data-no="' + ch.no + '" aria-pressed="' + !!ch.done + '">' + svg(CHECK) + (ch.done ? '讀完了' : '我讀完了') + '</button>' : '') + '</div></li>';
    }).join('') + '</ol>';
    return h;
  }
  function bindBook(box, c, reload) {
    box.querySelectorAll('[data-bk]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var op = btn.getAttribute('data-bk'), no = +btn.getAttribute('data-no') || 0, b = c.book, ch = b.chapters.filter(function (x) { return x.no === no; })[0];
        if (op === 'read') { goRead(b, ch); return; }
        if (op === 'plan') { openPlan(b, reload); return; }
        if (!ch) return;
        btn.disabled = true;
        if (op === 'done') {
          var on = btn.getAttribute('aria-pressed') !== 'true';
          AN.api('/api/an/books/' + encodeURIComponent(b.id) + '/progress', { done: no, on: on }).then(function () { AN.toast(on ? '記下了：' + ch.title + ' 讀完了' : '拿掉了「讀完了」'); reload(); })
            .catch(function (e) { btn.disabled = false; AN.toast('沒有成功：' + AN.why(e)); });
          return;
        }
        if (op === 'room') {
          var go = ch.room && c.archived ? Promise.resolve({ id: ch.room }) : AN.api('/api/an/books/' + encodeURIComponent(b.id) + '/room', { no: no });
          go.then(function (r) { btn.disabled = false; openBookRoom(r.id, b, ch, reload); }).catch(function (e) { btn.disabled = false; AN.toast('打不開討論室：' + AN.why(e)); });
        }
      });
    });
  }
  function seg(cur) { return EVERY.map(function (n) { return '<button type="button" data-every="' + n + '" aria-pressed="' + (n === cur) + '">' + n + ' 天</button>'; }).join(''); }
  function planFields(start, every) {
    return '<div class="an-field"><label for="an-bk-at">第一章的討論時間</label><input id="an-bk-at" type="datetime-local" class="an-ev-at" min="' + localVal(Date.now() + 6e4) + '" value="' + esc(localVal(start)) + '"></div>' +
      '<div class="an-field"><span id="an-bk-evl">每幾天一章</span><div class="an-seg an-ev-seg an-bk-every" role="group" aria-labelledby="an-bk-evl">' + seg(every) + '</div></div>';
  }
  function nextEvening() { var d = new Date(Date.now() + 864e5); d.setHours(20, 0, 0, 0); return d.getTime(); }
  function bindPlan(box, st) {
    box.querySelectorAll('[data-every]').forEach(function (x) {
      x.addEventListener('click', function () { st.every = +x.getAttribute('data-every'); box.querySelectorAll('[data-every]').forEach(function (y) { y.setAttribute('aria-pressed', String(y === x)); }); });
    });
  }
  function openPlan(b, done) {
    var pl = b.plan || { start: nextEvening(), every: 7 }, st = { every: pl.every }, box = AN.panel({ title: '改排程', key: 'bk-plan', body: '' });
    box.innerHTML = '<p class="an-bio">《' + esc(b.title) + '》' + b.chapters.length + ' 章；第 i 章在第一章之後 i × 天數討論。</p>' + planFields(pl.start > Date.now() ? pl.start : nextEvening(), pl.every) +
      '<p class="an-hint">改了之後，行事曆跟著換；已經寫好的討論都還在。</p><p class="an-sp-err" data-err role="alert" hidden></p><div class="an-btns"><button type="button" class="an-btn wide an-cl-b" data-save>儲存排程</button></div>';
    bindPlan(box, st);
    var save = box.querySelector('[data-save]'), err = box.querySelector('[data-err]'), at = box.querySelector('#an-bk-at');
    save.addEventListener('click', function () {
      var t = parseLocal(at.value);
      if (t == null || t <= Date.now()) { err.textContent = '第一章的討論時間要在現在之後'; err.hidden = false; try { at.focus(); } catch (e) { /* 略過 */ } return; }
      save.disabled = true; save.textContent = '儲存中…';
      AN.api('/api/an/books/' + encodeURIComponent(b.id) + '/plan', { start: t, every: st.every }).then(function () { if (box.isConnected) AN.closeSheet(); AN.toast('排程改好了'); if (done) done(); })
        .catch(function (e) { save.disabled = false; save.textContent = '儲存排程'; err.textContent = '沒有儲存：' + AN.why(e); err.hidden = false; });
    });
  }
  // 建立讀書會：選一本帶過來的書、名稱、介紹、排程、邀請角色
  function openBookEditor(pre) {
    var box = AN.panel({ title: '建立讀書會', key: 'bk-new', body: AN.skel(2) }), op = opId();
    Promise.all([AN.api('/api/an/books'), AN.api('/api/an/people')]).then(function (r) {
      if (!box.isConnected) return;
      var all = r[0].books || [], free = all.filter(function (b) { return !b.club || b.club.archived; }), ppl = (r[1].people || []).filter(function (a) { return a && a.id && !a.sys; });
      var readBtn = canGo() ? '<button type="button" class="an-btn sm an-cl-b" data-goread>' + svg(BOOKI) + '打開一起看書</button>' : '';
      if (!free.length) {
        box.innerHTML = AN.empty(all.length ? '帶過來的書都已經有讀書會了' : '還沒有可以讀的書',
          (all.length ? '每本書一次只開一個讀書會。' : '讀書會只讀你自己的書：') + '在「一起看書」貼上或匯入一本書，打開書架按「帶到讀書會」，再回來這裡建立。', readBtn);
        var g0 = box.querySelector('[data-goread]'); if (g0) g0.addEventListener('click', function () { WG.go('Read.html'); });
        return;
      }
      var sel = free.filter(function (b) { return b.id === pre; })[0] || free[0], picked = new Set(), st = { every: 7 }, sending = false, named = false;
      box.innerHTML =
        '<div class="an-field"><span id="an-bk-bl">書</span><div class="an-rows an-cl-pick" role="radiogroup" aria-labelledby="an-bk-bl">' + free.map(function (b) {
          return '<button type="button" class="an-row an-cl-o" role="radio" aria-checked="' + (b === sel) + '" data-book="' + esc(b.id) + '"><span class="an-rm"><b>《' + esc(b.title) + '》</b><small>' + esc(b.chars + ' 字 · ' + b.chapterCount + ' 章') + '</small></span><span class="an-cl-ck" aria-hidden="true">' + svg(CHECK) + '</span></button>';
        }).join('') + '</div><p class="an-hint">清單上是你從「一起看書」帶過來的書。要讀別本：到一起看書的書架按「帶到讀書會」。</p></div>' +
        '<div class="an-field"><label for="an-bk-n">名稱</label><input id="an-bk-n" maxlength="' + LIM.name + '" autocomplete="off"><span class="an-count" data-nc aria-live="polite"></span></div>' +
        '<div class="an-field"><label for="an-bk-a">介紹（選填）</label><textarea id="an-bk-a" class="an-cl-about" maxlength="' + LIM.about + '" rows="2" placeholder="例如：每週一章，慢慢讀"></textarea></div>' +
        planFields(nextEvening(), 7) +
        '<div class="an-field"><span id="an-bk-ml">邀請角色</span><p class="an-hint" data-mh aria-live="polite"></p>' +
        (ppl.length ? '<div class="an-rows an-cl-pick" role="group" aria-labelledby="an-bk-ml">' + ppl.map(function (a) {
          var blk = a.block === 'block';
          return '<button type="button" class="an-row an-cl-o" role="checkbox" aria-checked="false" data-acc="' + esc(a.id) + '"' + (blk ? ' disabled' : '') + '>' + AN.av(a, 36) +
            '<span class="an-rm"><b>' + esc(a.name) + AN.badge(a) + '</b><small>' + esc([a.tag, blk ? '已封鎖' : a.block === 'mute' ? '已靜音' : ''].filter(Boolean).join(' · ')) + '</small></span><span class="an-cl-ck" aria-hidden="true">' + svg(CHECK) + '</span></button>';
        }).join('') + '</div>' : '<p class="an-hint">ANGEL.NET 上還沒有角色帳號：沒有成員時討論室裡只有你說的話。</p>') + '</div>' +
        '<p class="an-hint">名稱和介紹會交給模型，讓成員在社團裡開話題；成員在討論室只讀到那一章的一段摘錄（AI 生成，附根據）。章節排程會排進「我的 › 聊天與 AI › 待辦與行事曆」。</p>' +
        '<p class="an-sp-err" data-err role="alert" hidden></p><div class="an-btns"><button type="button" class="an-btn wide an-cl-b" data-save>建立讀書會</button></div>';
      var nIn = box.querySelector('#an-bk-n'), aIn = box.querySelector('#an-bk-a'), at = box.querySelector('#an-bk-at'), save = box.querySelector('[data-save]'), err = box.querySelector('[data-err]'), mh = box.querySelector('[data-mh]');
      function defName() { return Array.from('《' + sel.title + '》讀書會').slice(0, LIM.name).join(''); }
      nIn.value = defName();
      function paint() {
        box.querySelector('[data-nc]').textContent = chars(nIn.value.trim()) + ' / ' + LIM.name;
        if (mh) mh.textContent = '最多 ' + LIM.members + ' 位，現在選了 ' + picked.size + ' 位。' + (picked.size ? '討論室裡，最多 3 位醒著的成員一起說話。' : '沒有成員時，討論室裡只有你說的話。');
        save.disabled = sending || !nIn.value.trim();
        save.textContent = sending ? '建立中…' : '建立讀書會';
      }
      function showErr(m, field) {
        err.textContent = m || ''; err.hidden = !m;
        var el = field === 'name' ? nIn : field === 'about' ? aIn : field === 'start' ? at : field === 'book' ? box.querySelector('[data-book]') : field === 'members' ? box.querySelector('[data-acc]:not([disabled])') : null;
        if (el) try { el.focus(); } catch (e) { /* 略過 */ }
      }
      box.querySelectorAll('[data-book]').forEach(function (x) {
        x.addEventListener('click', function () {
          sel = free.filter(function (b) { return b.id === x.getAttribute('data-book'); })[0] || sel;
          box.querySelectorAll('[data-book]').forEach(function (y) { y.setAttribute('aria-checked', String(y === x)); });
          if (!named) nIn.value = defName();
          showErr(''); paint();
        });
      });
      nIn.addEventListener('input', function () { named = true; showErr(''); paint(); });
      box.querySelectorAll('[data-acc]').forEach(function (x) {
        x.addEventListener('click', function () {
          var id = x.getAttribute('data-acc');
          if (picked.has(id)) picked.delete(id); else if (picked.size < LIM.members) picked.add(id); else { AN.toast('最多邀請 ' + LIM.members + ' 位'); return; }
          x.setAttribute('aria-checked', String(picked.has(id))); paint();
        });
      });
      bindPlan(box, st);
      save.addEventListener('click', function () {
        if (save.disabled) return;
        var t = parseLocal(at.value);
        if (t == null || t <= Date.now()) { showErr('第一章的討論時間要在現在之後', 'start'); return; }
        sending = true; paint();
        AN.api('/api/an/bookclub', { book: sel.id, name: nIn.value, about: aIn.value, members: Array.from(picked), start: t, every: st.every, operationId: op }).then(function (res) {
          sending = false;
          if (box.isConnected) AN.closeSheet();
          changed();
          AN.toast('已建立「' + res.name + '」：章節排程也排進行事曆了');
          AN.openComm(res.id);
        }).catch(function (e) { sending = false; if (!box.isConnected) return; paint(); showErr('沒有建立：' + AN.why(e), e && e.data && e.data.field); });
      });
      paint();
    }).catch(function (e) { if (box.isConnected) box.innerHTML = AN.fail(e); });
  }
  AN.on('newbookclub', function () { openBookEditor(''); });
  AN.on('goread', function () { if (canGo()) WG.go('Read.html'); });
  AN.openBookClub = openBookEditor;
  // 「社群」分頁：最上面多一段「讀書會」（讀書會的社團從「你建立的」移到這裡），沒有書時照實說怎麼帶
  var baseRender = AN.renderComms;
  AN.renderComms = function (el) {
    return Promise.all([baseRender(el), AN.api('/api/an/books').catch(function () { return null; })]).then(function (r) {
      var list = r[1] && r[1].books, head = el.querySelector('.an-cl-head');
      if (!list || !head) return;
      var clubs = list.filter(function (b) { return b.club && !b.club.archived; }), sec = document.createElement('div');
      clubs.forEach(function (b) {   // 不在「你建立的」重複列
        var row = el.querySelector('.an-cl-row[data-id="' + (window.CSS && CSS.escape ? CSS.escape(b.club.id) : b.club.id) + '"]'), rows = row && row.parentNode;
        if (!row) return;
        row.remove();
        if (rows && !rows.children.length) { var hd = rows.previousElementSibling; if (hd && hd.classList.contains('an-sec')) hd.remove(); rows.remove(); }
      });
      var add = AN.LIVE ? '<button type="button" class="an-link an-cl-new" data-a="newbookclub">' + svg(PLUS) + '建立讀書會</button>' : '';
      sec.className = 'an-bk-sec';
      sec.innerHTML = '<div class="an-sec"><h2>讀書會</h2>' + add + '</div>' + (clubs.length ? '<div class="an-rows">' + clubs.map(function (b) {
        var nx = b.next ? b.next.title + ' · ' + b.next.statusLabel + (b.next.due ? '（' + dueText(b.next.due) + '）' : '') : '章節都討論過了';
        return '<button type="button" class="an-row an-cl-row" data-a="comm" data-id="' + esc(b.club.id) + '"><span class="an-ev-day an-bk-ic" aria-hidden="true">' + svg(BOOKI) + '</span><span class="an-rm"><b><span class="an-cl-nm">' + esc(b.club.name) + '</span></b>' +
          '<small>《' + esc(b.title) + '》' + esc(' · ' + b.chapterCount + ' 章 · 你讀到 ' + (b.progress.pct || 0) + '%') + '</small><small class="an-cl-why">' + esc(nx) + '</small></span>' + svg(IC.chev) + '</button>';
      }).join('') + '</div>' : '<div class="an-card an-cl-intro"><b>和角色一起讀你自己的書</b><p>' + esc(list.length ? '你帶過來的 ' + list.length + ' 本書還沒有讀書會：選一本、排好每一章的時間、邀請角色。' : '先在「一起看書」貼上或匯入一本書，打開書架按「帶到讀書會」；再回來這裡選書、排好每一章的時間、邀請角色。') + '</p>' +
        '<p class="an-hint">成員只讀到每一章的一段摘錄，心得標「AI 生成」並寫出根據；章節排程會排進行事曆。</p>' +
        (list.length && AN.LIVE ? '<button type="button" class="an-btn sm an-cl-b" data-a="newbookclub">' + svg(PLUS) + '建立讀書會</button>' : !list.length && canGo() ? '<button type="button" class="an-btn sm an-cl-b" data-a="goread">' + svg(BOOKI) + '打開一起看書</button>' : '') + '</div>');
      head.parentNode.insertBefore(sec, head.nextSibling);
    });
  };
  // 一起看書按了「帶到讀書會」→「去建立讀書會」：sessionStorage 的 an:book = { book, t }（10 分鐘內有效），打開時讀一次就清掉
  function takeBook() {
    var raw = null, o = null;
    try { raw = sessionStorage.getItem('an:book'); if (raw != null) sessionStorage.removeItem('an:book'); } catch (e) { raw = null; }
    try { o = raw ? JSON.parse(raw) : null; } catch (e) { o = null; }
    if (!o || typeof o.book !== 'string' || !(Date.now() - (+o.t || 0) < 6e5) || !AN.LIVE) return;
    AN.closeSheet(true, true);
    openBookEditor(o.book);
  }
  document.addEventListener('wos:shown', takeBook);
  document.addEventListener('wos:uncovered', takeBook);
  setTimeout(takeBook, 400);

  // 討論室：成員只讀到那一章的一段摘錄；你按「請成員聊聊這章」或說了話才請成員寫；離開就停
  function opMsg() { return 'bk' + opId().slice(4); }
  function bkMsg(m) {
    var a = m.author || {}, me = a.id === 'me';
    return '<div class="an-lv-m' + (me ? ' mine' : '') + '" data-mid="' + esc(m.id) + '">' + AN.av(a, 32) + '<span class="an-lv-mb"><span class="an-lv-who"><b>' + esc(me ? '你' : a.name) + '</b>' + (me ? '' : AN.badge(a)) + '<time>' + esc(AN.when(m.at)) + '</time></span>' +
      (m.replyTo ? '<span class="an-lv-re">回覆 你</span>' : '') + '<span class="an-txt">' + esc(m.text) + '</span>' +
      (m.genLabel ? '<span class="an-lv-meta"><span class="an-gen">' + esc(m.genLabel) + '</span><span>' + esc(m.basis || '') + '</span></span>' : '') + '</span></div>';
  }
  function bkNote(n) {
    var acts = (n.acts || []).filter(function (a) { return BK_ACT[a] && (!BK_ACT[a][2] || canGo()); }).map(function (a) { return '<button type="button" data-a="' + BK_ACT[a][0] + '">' + esc(BK_ACT[a][1]) + '</button>'; });
    return svg(IC.info) + '<span class="an-bt"><b>' + esc(n.title) + '</b><br>' + esc(n.text) + (acts.length ? '<span class="an-bacts">' + acts.join('') + '</span>' : '') + '</span>';
  }
  function openBookRoom(rid, b, ch, after) {
    var box = AN.panel({ title: '讀書會討論室', key: 'bk-room:' + rid, body: AN.skel(2) });
    var st = { msgs: [], status: null, ctl: null, timer: 0, busy: false, left: false, room: null };
    var mo = typeof MutationObserver === 'function' ? new MutationObserver(function () { if (!box.isConnected) stop(true); }) : null;
    function stop(leave) {   // 離開：取消進行中的請求和等待；關掉時也離開在場名單
      if (st.ctl) { try { st.ctl.abort(); } catch (e) { /* 略過 */ } st.ctl = null; }
      clearTimeout(st.timer); st.timer = 0; st.busy = false;
      if (leave && !st.left) {
        st.left = true;
        if (mo) mo.disconnect();
        document.removeEventListener('visibilitychange', vis); document.removeEventListener('wos:hidden', hide); document.removeEventListener('wos:covered', hide);
        if (st.room && st.room.open) AN.api('/api/an/rooms/' + encodeURIComponent(rid) + '/leave', {}).catch(function () { /* 略過 */ });
        if (after) after();
      }
    }
    function hide() { stop(false); paint(); }
    function vis() { if (document.hidden) hide(); }
    document.addEventListener('visibilitychange', vis); document.addEventListener('wos:hidden', hide); document.addEventListener('wos:covered', hide);
    function paint() {
      if (!box.isConnected || !st.room) return;
      var s = st.status, n = s && s.notice, chat = box.querySelector('[data-chat]'), note = box.querySelector('[data-note]'), cost = box.querySelector('[data-cost]'), ask = box.querySelector('[data-bkr="ask"]'), wait = box.querySelector('[data-wait]');
      chat.innerHTML = st.msgs.length ? st.msgs.map(bkMsg).join('') : '<p class="an-hint an-lv-none">還沒有人說話。可以先寫下你的讀後感或問題，或按「請成員聊聊這章」。</p>';
      note.hidden = !n; note.innerHTML = n ? bkNote(n) : '';
      if (cost && s) cost.textContent = '這一章 ' + s.calls + '/' + s.cap + ' 次 · 今天 ' + s.day.used + '/' + s.day.cap + ' 次';
      if (ask) { ask.disabled = st.busy || !st.room.open; }
      if (wait) wait.hidden = !st.busy;
    }
    function step(body) {
      if (st.busy || !box.isConnected) return Promise.resolve();
      st.busy = true; st.ctl = typeof AbortController === 'function' ? new AbortController() : null; paint();
      return AN.api('/api/an/rooms/' + encodeURIComponent(rid) + '/book', body, 'POST', st.ctl ? st.ctl.signal : undefined).then(function (r) {
        st.busy = false; st.ctl = null;
        if (!box.isConnected) return;
        st.status = r;
        (r.msgs || []).forEach(function (m) { if (!st.msgs.some(function (x) { return x.id === m.id; })) st.msgs.push(m); });
        if ((r.why === 'gap' || r.why === 'busy') && r.wait && body.by === 'reply') st.timer = setTimeout(function () { step(body); }, Math.min(30e3, r.wait + 300));   // 上一次還在間隔裡：等到了再回你那一句（關掉就取消）
        paint(); toBottom();
      }).catch(function (e) { st.busy = false; st.ctl = null; if (!box.isConnected || (e && e.name === 'AbortError')) return; st.status = Object.assign({}, st.status, { notice: { title: '沒有連上', text: AN.why(e), acts: ['retry'] } }); paint(); });
    }
    function toBottom() { var ch0 = box.querySelector('[data-chat]'); if (ch0 && ch0.lastElementChild) try { ch0.lastElementChild.scrollIntoView({ block: 'nearest' }); } catch (e) { /* 略過 */ } }
    Promise.all([AN.api('/api/an/rooms/' + encodeURIComponent(rid) + '?limit=100'), AN.api('/api/an/rooms/' + encodeURIComponent(rid) + '/book')]).then(function (r) {
      if (!box.isConnected) return;
      st.room = r[0].room; st.msgs = r[0].msgs || []; st.status = r[1];
      var ex = r[1].book && r[1].book.excerpt;
      box.innerHTML = '<div class="an-lv an-bk-room">' +
        '<div class="an-card an-bk-ex"><b>《' + esc(b.title) + '》' + esc(ch.title) + '</b><p class="an-hint">' + esc(ex ? '成員這次只讀到：' + ex.label + '（在「一起看書」讀得越後面，摘錄就跟著往後）。不會劇透，也不會編書裡沒寫的事。' : '') + '</p>' +
        '<div class="an-btns"><button type="button" class="an-btn ghost sm an-cl-b" data-bkr="read">' + svg(BOOKI) + '去讀這章</button></div></div>' +
        '<div class="an-lv-note" data-note role="status" hidden></div>' +
        (st.room.open ? '<div class="an-lv-bar"><button type="button" class="an-lv-chipb" data-bkr="ask">' + svg(IC.chat) + '請成員聊聊這章</button><span class="an-lv-chipb an-bk-cost" data-cost></span></div>' : '<p class="an-lv-over">這間討論室關了。紀錄都留著。</p>') +
        '<div class="an-lv-chat" data-chat aria-live="polite"></div><p class="an-lv-wait" data-wait hidden><span class="an-lv-dots" aria-hidden="true"><i></i><i></i><i></i></span>成員正在讀這段、寫心得…</p>' +
        (st.room.open ? '<div class="an-reply an-lv-say"><textarea id="an-bk-say" rows="1" maxlength="300" placeholder="寫下你的讀後感或問題" aria-label="寫下你的讀後感或問題"></textarea><button type="button" class="an-ic an-lv-send" data-bkr="say" aria-label="送出">' + svg(IC.send) + '</button></div>' : '') + '</div>';
      box.querySelectorAll('[data-bkr]').forEach(function (x) {
        x.addEventListener('click', function () {
          var op = x.getAttribute('data-bkr');
          if (op === 'read') { goRead(b, ch); return; }
          if (op === 'ask') { step({ by: 'ask' }); return; }
          if (op === 'say') {
            var ta = box.querySelector('#an-bk-say'), text = ta.value.trim();
            if (!text || x.disabled) return;
            x.disabled = true;
            AN.api('/api/an/rooms/' + encodeURIComponent(rid) + '/msgs', { text: text, operationId: opMsg() }).then(function (r) {
              x.disabled = false; ta.value = '';
              if (r.msg) st.msgs.push(r.msg);
              paint(); toBottom();
              if (r.help) { AN.help(r.help); return; }   // 很難受的話：給專線，不交給 AI
              return step({ by: 'reply', msg: r.id });
            }).catch(function (e) { x.disabled = false; AN.toast('沒有送出：' + AN.why(e)); });
          }
        });
      });
      paint(); toBottom();
      if (mo) { var host = box.closest('.an-sheet, .an-aside') || document.body; mo.observe(host.parentNode || document.body, { childList: true, subtree: true }); }
    }).catch(function (e) { if (box.isConnected) box.innerHTML = AN.fail(e); });
    AN.on('bk-retry', function () { if (box.isConnected) step({ by: 'ask', force: true }); });
  }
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
