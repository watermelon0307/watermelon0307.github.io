/* 聊天室：通話卡片與通話記錄（WARMTH OS · 私聊）
   - 視訊時拍的照片放在說那句話的下面：點開看大圖、可以刪（通話紀錄、相簿一起刪）。
   - 聊天裡的通話訊息（後端存 kind:'call'：「通話 mm:ss」「未接來電」「對方已拒接」）以前只是一行灰字，
     現在畫成一張卡片：語音通話 04:05 · 查看記錄。點開看這通電話兩邊說了什麼，可以複製、再打一次。
   - 通話記錄：這一位的每一通電話（撥出、來電、未接、拒接），點一通看內容；入口在「＋」面板和通話內容的下面。
     資料：GET /api/calls?characterId=…（清單）、GET /api/calls/:id（整通的逐字稿）、DELETE /api/calls/:id（從記錄拿掉）。
   - 還在通話中又按電話：不會撥第二通，直接回到那通電話（外殼的通話浮窗 window.top.WarmthCallPill 知道現在有沒有在講）。
   - 簡體由 yw-hans.js 自動轉，這裡只寫繁體。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt) return;

  var IC = {
    phone: 'M6.6 3.5h3l1.5 4-2 1.3a11 11 0 0 0 6.1 6.1l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A16 16 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z',
    video: 'M3.5 7.5h11v9h-11zM14.5 10.5l6-3v9l-6-3z',
    out: 'M7 17 17 7M9 7h8v8',
    inc: 'M17 7 7 17M15 17H7V9',
    miss: 'M6 6l12 12M18 6 6 18',
    bin: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13',
    log: 'M12 21a9 9 0 1 0-8.5-12M3.5 4.5V9H8M12 7.5V12l3 2'
  };
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function mmss(s) { s = Math.max(0, Math.round(+s || 0)); var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return (h ? h + ':' + pad(m) : pad(m)) + ':' + pad(s % 60); }
  function when(ts) {
    if (!ts) return '';
    var d = new Date(ts), n = new Date(), day = function (x) { return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); }, gap = Math.round((day(n) - day(d)) / 864e5);
    var hm = pad(d.getHours()) + ':' + pad(d.getMinutes());
    return gap === 0 ? '今天 ' + hm : gap === 1 ? '昨天 ' + hm : (d.getFullYear() === n.getFullYear() ? '' : d.getFullYear() + '年') + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm;
  }
  // 逐字稿裡的一句：拿掉控制用的 [[…]]；[[zh …]] 是另一種語言的字幕，另外放一行
  function split(t) {
    t = String(t || '');
    var subs = [];
    t.replace(/\[\[\s*(?:zh(?![a-z])|中文|字幕)\s*[:：]?\s*([^\]]*)\]\]/gi, function (_, z) { z = String(z || '').trim(); if (z) subs.push(z); return ''; });
    return { text: t.replace(/\[\[[^\]]*\]\]/g, '').replace(/\s{2,}/g, ' ').trim(), sub: subs.join(' ') };
  }
  // 這則通話訊息是哪一種：done（講過的）、missed（沒接到）、declined（按了拒接）
  function kindOf(c) { return c.missed ? 'missed' : c.declined ? 'declined' : 'done'; }
  function titleOf(c) { var k = kindOf(c); return k === 'missed' ? (c.video ? '未接視訊' : '未接來電') : k === 'declined' ? '已拒接' : c.video ? '視訊通話' : '語音通話'; }

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__kc) return;
    var root = W.root();
    if (!root || !W.live) return;
    inst.__kc = true;

    function X() { return inst.__xmApi || null; }
    function esc(s) { var x = X(); return x ? x.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function ico(d) { return '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>'; }
    function thread(who) { return (inst.state.threads && inst.state.threads[who]) || []; }
    function byId(who, id) { var l = thread(who); for (var i = 0; i < l.length; i++) if (String(l[i].id) === String(id)) return l[i]; return null; }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function chOf(who) { var L = inst.__live; return L && L.charOf ? L.charOf[who] || null : null; }
    function nameOf(who) { var ch = chOf(who); return (ch && ch.name) || 'TA'; }
    function pill() { try { return window.top.WarmthCallPill || null; } catch (e) { return null; } }
    function closeTools() { try { inst.setState({ sheet: '' }); } catch (e) { /* 略過 */ } }

    // ---------- 聊天裡的通話卡片 ----------
    var prev = inst.renderVals;
    inst.renderVals = function () {
      var v = prev.apply(this, arguments);
      try {
        var who = inst.state.who, list = thread(who), ch = chOf(who);
        if (v && Array.isArray(v.tools) && ch && !v.tools.some(function (o) { return o && o.__kc; })) {
          v.tools = v.tools.concat([{ __kc: true, n: '通話記錄', icon: IC.log, bg: 'rgba(120,214,170,.18)', ic: '#5FC79A', run: function () { closeTools(); openLog(who); }, btn: true, link: false, href: '' }]);
        }
        if (v && Array.isArray(v.msgs)) v.msgs.forEach(function (vm, i) {
          var m = list[i];
          if (!vm) return;
          vm.kcOn = false;
          if (!m || m.xk !== 'call' || !m.call) return;
          var c = m.call, k = kindOf(c), n = c.lines ? c.lines.length : 0;
          Object.assign(vm, {
            isSys: false, kcOn: true, xid: String(m.id),
            kcCls: (c.out ? 'kc-me' : 'kc-ta') + (k === 'done' ? '' : ' kc-miss'),
            kcIc: c.video ? IC.video : IC.phone, kcTitle: titleOf(c), kcMeta: k === 'done' ? mmss(c.dur) : '', kcMetaOn: k === 'done',
            kcSub: k === 'done' ? '查看記錄' : '回撥',
            kcAria: titleOf(c) + (k === 'done' ? '，' + mmss(c.dur) + (n ? '，' + n + ' 句' : '') + '。點一下看這通電話說了什麼' : '。點一下回撥')
          });
        });
      } catch (e) { console.warn('[chat-call]', e); }
      return v;
    };

    // ---------- 撥號：已經在講就回到那通，不撥第二通 ----------
    var origCall = inst.callOut;
    function callNow(who, video) {
      var P = pill(), cur = P && P.current ? P.current() : null, ch = chOf(who);
      if (cur && cur.status === 'active') {
        if (ch && String(cur.characterId) === String(ch.id)) { P.open(); return; }
        flash('還在跟 ' + (cur.name || '別人') + ' 通話中，先掛斷再打');
        return;
      }
      if (typeof origCall === 'function') origCall.call(inst, video);
    }
    if (typeof origCall === 'function') inst.callOut = function (video) { return callNow(inst.state.who, video); };

    // ---------- 一通電話的內容 ----------
    function linesHTML(who, lines) {
      var nm = esc(nameOf(who));
      return lines.map(function (l, i) {
        var s = split(l && l.text), me = l && l.who === 'user';
        if (!s.sub && typeof l?.sub === 'string') s.sub = l.sub;
        var pics = shotsOf(l);
        if (!s.text && !s.sub && !pics.length) return '';
        return '<div data-utterance="' + i + '" class="kc-l ' + (me ? 'kc-lme' : 'kc-lta') + '"><span>' + (me ? '你' : nm) + '</span><p>' + esc(s.text || s.sub) + '</p>' + (s.text && s.sub ? '<small>' + esc(s.sub) + '</small>' : '') +
          pics.map(function (p) {
            var cap = p.by === 'char' ? nm + '幫你拍的' : p.seen ? '你給 ' + nm + ' 看的' : p.sent ? '傳給 ' + nm + ' 了，但回應沒說完' : '只留給你自己';
            return '<figure class="kc-shot"><button type="button" data-xm="pic" data-v="' + esc(p.url) + '" aria-label="看大圖：' + cap + '"><img alt="" src="' + esc(p.url) + '"></button><figcaption>' + cap + '</figcaption>' +
              '<button type="button" class="kc-sdel" data-xm="shotdel" data-v="' + esc(p.url) + '" aria-label="刪掉這張照片">' + ico(IC.bin) + '<span>刪掉</span></button></figure>';
          }).join('') + '</div>';
      }).join('');
    }
    // 視訊時拍的照片（yw-call-extras.js）：[{ url, by: 'user'｜'char', seen（TA 看了也回了話）, sent（傳出去過） }]
    function shotsOf(l) { return l && Array.isArray(l.shots) ? l.shots.filter(function (p) { return p && /^\/uploads\/[\w.-]+$/.test(String(p.url || '')); }) : []; }
    function dropShot(rec, lines, b, redraw) {
      var url = b.getAttribute('data-v');
      if (b.getAttribute('data-sure') !== '1') { b.setAttribute('data-sure', '1'); b.classList.add('sure'); b.querySelector('span').textContent = '再按一次'; flash('再按一次就刪掉：通話紀錄和相簿裡的這張都會刪'); return; }
      b.disabled = true;
      W.api('/api/calls/' + encodeURIComponent(rec.id) + '/shot/delete', { body: { url: url } }).then(function () {
        lines.forEach(function (l) { if (Array.isArray(l.shots)) { l.shots = l.shots.filter(function (p) { return p.url !== url; }); if (!l.shots.length) delete l.shots; } });
        for (var i = lines.length - 1; i >= 0; i--) if (!lines[i].shots && /^（(拍了一張照片|幫你拍了一張)）$/.test(String(lines[i].text || ''))) lines.splice(i, 1);
        redraw(); flash('照片刪掉了');
        function missed(){flash('紀錄裡刪掉了，請到相簿確認留影是否仍在。');}
        try {
          var photo=window.top.WarmthCallPhoto || window.top.YWCallExtra;
          photo.forget(url).catch(missed);
        } catch(e){missed();}
      }, function () { b.disabled = false; flash('沒有刪掉，等一下再試'); });
    }
    function plain(who, lines) {
      var nm = nameOf(who);
      return lines.map(function (l) { var s = split(l && l.text); return s.text || s.sub ? (l.who === 'user' ? '你' : nm) + '：' + (s.text || s.sub) + (s.text && s.sub ? '（' + s.sub + '）' : '') : ''; }).filter(Boolean).join('\n');
    }
    /** rec：{ id, dur, lines（null＝還沒拿）, missed, declined, out, ts, active } */
    function openRecord(who, rec, fromLog) {
      var x = X();
      if (!x || !rec) return;
      var k = kindOf(rec), lines = rec.lines, loading = !lines && !!rec.id && k === 'done', gone = false;
      var profile = W.draftOwner?.();
      function available() {
        return inst.state.who === who && profile === W.draftOwner?.() && W.isCurrentProfile?.() !== false;
      }
      async function review(b) {
        if (b.disabled || !available() || !lines?.length) return;
        b.disabled = true;
        try {
          var api = await import('./call-review.mjs');
          if (!b.isConnected || !available()) return;
          api.openReview({
            parent: el, allowed: available, author: nameOf(who), when: when(rec.ts),
            lines: lines.map(function (line) {
              var s = split(line?.text);
              return { who: line?.who, text: s.text, sub: s.sub || (typeof line?.sub === 'string' ? line.sub : '') };
            }),
            copy: function (t) { x.copyText(t, '已複製通話摘錄'); },
            focusLine: function (i) {
              var line = el.querySelector('[data-utterance="' + i + '"]');
              if (!line) return;
              line.tabIndex = -1;
              line.focus({ preventScroll: true });
              line.scrollIntoView({ block: 'center' });
            }
          });
        } catch (e) { if (available()) flash('目前無法開啟通話回顧。'); }
        finally { b.disabled = false; }
      }
      function paint() {
        var meta = [nameOf(who), when(rec.ts), k === 'done' && rec.dur ? mmss(rec.dur) : ''].filter(Boolean).join(' · ');
        var body = loading ? '<p class="xm-note kc-wait">正在拿這通電話的內容…</p>'
          : k !== 'done' ? '<p class="xm-note">' + (k === 'missed' ? '這通沒有接到，所以沒有內容。' : '這通按了拒接，所以沒有內容。') + '</p>'
          : lines && lines.length ? '<div class="kc-log" role="log" aria-label="這通電話說了什麼" tabindex="0">' + linesHTML(who, lines) + '</div>'
          : '<p class="xm-note">' + (gone ? '這通電話的內容已經不在了（可能清過資料）。' : '這通電話沒有留下文字。') + '</p>';
        var recap = k === 'done' && !rec.active && lines?.some(function (l) { return !!l?.text; }) ?
          '<button type="button" class="kc-review" data-xm="review" aria-label="開啟通話回顧">' +
          ico('M4 4h11v16H4zM7 9h5M7 13h3M19 3v6M16 6h6') + '回顧</button>' : '';
        return '<div class="xm-peek kc-peek">' + recap + '<b>' + (rec.out ? '你打給 TA 的' : 'TA 打給你的') + titleOf(rec) + '</b><p>' + esc(meta) + '</p></div>' + body +
          '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close" data-first>關閉</button>' +
          (lines && lines.length ? '<button type="button" class="xm-btn" data-xm="copy">複製文字</button>' : '') +
          '<button type="button" class="xm-btn p" data-xm="again">' + (k === 'done' ? '再打一次' : '回撥') + '</button></div>' +
          (fromLog ? '' : '<button type="button" class="kc-more" data-xm="all">' + ico(IC.log) + '全部通話記錄</button>');
      }
      var el = x.openSheet(paint(), titleOf(rec), function (key, b) {
        if (key === 'again') { x.closeSheet(); setTimeout(function () { callNow(who, !!rec.video); }, 260); }
        else if (key === 'pic') { if (inst.__xpViewer) inst.__xpViewer({ src: b.getAttribute('data-v'), cap: '' }); }
        else if (key === 'review') review(b);
        else if (key === 'shotdel') dropShot(rec, lines || [], b, redraw);
        else if (key === 'copy') x.copyText(plain(who, lines || []), '這通電話的文字複製好了');
        else if (key === 'all') { x.closeSheet(); setTimeout(function () { openLog(who); }, 260); }
      });
      function redraw() { var card = el && el.querySelector('.xm-card'); if (card && el.isConnected) { var was = card.querySelector('.kc-log'), y = was ? was.scrollTop : 0; card.innerHTML = paint(); var lg = card.querySelector('.kc-log'); if (lg) lg.scrollTop = y; } }
      if (loading) W.api('/api/calls/' + encodeURIComponent(rec.id)).then(function (c) {
        lines = c && Array.isArray(c.transcript) ? c.transcript : [];
        if (c && c.startedAt && c.endedAt && !rec.dur) rec.dur = Math.max(1, Math.round((c.endedAt - c.startedAt) / 1000));
      }, function () { lines = []; gone = true; }).then(function () { loading = false; redraw(); });
    }
    inst.__callRecord = openRecord;

    // ---------- 通話記錄（這一位的每一通） ----------
    function rowKind(c) {
      if (c.status === 'active') return { t: '通話中', ic: IC.phone, cls: 'on' };
      if (c.status === 'ringing') return { t: '響鈴中', ic: IC.phone, cls: 'on' };
      if (c.status === 'missed') return { t: c.video ? '未接視訊' : '未接來電', ic: IC.miss, cls: 'miss' };
      if (c.status === 'declined') return { t: '已拒接', ic: IC.miss, cls: 'miss' };
      if (c.cancelledBeforeConnect) return { t: window.WarmthI18n?.t('core.cancelled','已取消撥號') || '已取消撥號', ic: IC.miss, cls: 'miss' };
      return c.kind === 'user' ? { t: c.video ? '你打視訊給 TA' : '你打給 TA', ic: IC.out, cls: 'out' } : { t: c.video ? 'TA 打視訊給你' : 'TA 打給你', ic: IC.inc, cls: 'inc' };
    }
    // A confirmed removal can still be writing when the same log is reopened.
    // Wait for that role's writes before reading a new list; never replay them.
    const removing = new Map();
    function openLog(who) {
      var x = X(), ch = chOf(who);
      if (!x) return;
      if (!ch) { flash('這位角色還沒有通話記錄'); return; }
      var L = null, bad = false;
      var armed = null;
      function resetConfirmation() {
        if (!armed) return;
        armed.removeAttribute('data-sure');
        armed.classList.remove('sure');
        armed.setAttribute('aria-label', '從記錄拿掉這一通');
        armed = null;
      }
      const active = () => el && el.isConnected && !el.classList.contains('out');
      function paint() {
        var n = L ? L.length : 0, total = L ? L.reduce(function (s, c) { return s + (c.durationSec || 0); }, 0) : 0;
        return '<div class="xm-peek kc-peek"><b>通話記錄</b><p>' + esc(nameOf(who)) + (L ? ' · ' + (n ? n + ' 通' + (total ? '，一共講了 ' + mmss(total) : '') : '還沒有通過電話') : '') + '</p></div>' +
          (bad ? '<p class="xm-note">通話記錄沒有拿到，等一下再打開看看。</p>'
            : !L ? '<p class="xm-note kc-wait">正在拿通話記錄…</p>'
            : n ? '<div class="kc-list" role="list">' + L.map(function (c) {
              var k = rowKind(c), sub = [when(c.startedAt || c.createdAt), c.durationSec ? mmss(c.durationSec) : '', c.lines && c.status === 'ended' ? c.lines + ' 句' : '', c.shots ? c.shots + ' 張照片' : ''].filter(Boolean).join(' · ');
              var live = c.status === 'active' || c.status === 'ringing';
              return '<div class="kc-row kc-r-' + k.cls + '" role="listitem"><button type="button" class="kc-open" data-xm="open" data-v="' + esc(c.id) + '" aria-label="' + esc(k.t + '，' + sub + (live ? '。點一下回到通話' : '。點一下看內容')) + '"><i aria-hidden="true">' + ico(k.ic) + '</i><span><b>' + k.t + '</b><small>' + esc(sub) + '</small>' +
                (c.last && c.last.text && !live ? '<em>' + esc((c.last.who === 'user' ? '你：' : '') + split(c.last.text).text) + '</em>' : '') + '</span></button>' +
                (live ? '' : '<button type="button" class="kc-del" data-xm="del" data-v="' + esc(c.id) + '" aria-label="從記錄拿掉這一通"' + (removing.has(c.id) ? ' disabled aria-busy="true"' : '') + '>' + ico(IC.miss) + '</button>') + '</div>';
            }).join('') + '</div>'
            : '<p class="xm-note">按上面的電話鍵打給 ' + esc(nameOf(who)) + '，講完之後每一通都會留在這裡，隨時可以回來看說了什麼。</p>') +
          '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close" data-first>關閉</button><button type="button" class="xm-btn p" data-xm="call">打給 ' + esc(nameOf(who)) + '</button></div>';
      }
      var el = x.openSheet(paint(), '通話記錄', function (key, b) {
        var id = b && b.getAttribute('data-v'), c = L && id ? L.filter(function (o) { return o.id === id; })[0] : null;
        if (key === 'call') { x.closeSheet(); setTimeout(function () { callNow(who, false); }, 260); }
        else if (key === 'open' && c) {
          if (c.status === 'active' || c.status === 'ringing') { x.closeSheet(); W.openApp('#/call/' + encodeURIComponent(c.id)); return; }
          x.closeSheet();
          setTimeout(function () { openRecord(who, { id: c.id, dur: c.durationSec || 0, lines: null, missed: c.status === 'missed', declined: c.status === 'declined', video: !!c.video, out: c.kind === 'user', ts: c.startedAt || c.createdAt }, true); }, 260);
        } else if (key === 'del' && c && active()) {
          if (removing.has(c.id) || c.status === 'active' || c.status === 'ringing') return;
          if (armed !== b) {
            resetConfirmation();
            armed = b;
            b.setAttribute('data-sure', '1');
            b.classList.add('sure');
            b.setAttribute('aria-label', '再按一次，從記錄拿掉這一通');
            flash('再按一次就從記錄拿掉（聊天裡的通話卡片還在）');
            return;
          }
          resetConfirmation();
          b.disabled = true;
          b.setAttribute('aria-busy', 'true');
          const result = W.api('/api/calls/' + encodeURIComponent(c.id), {method:'DELETE'})
            .then(reply => !!reply?.ok, () => false)
            .then(ok => {
              removing.delete(c.id);
              if (!active()) return;
              if (ok) L = L.filter(o => o.id !== c.id);
              redraw();
              flash(ok ? '從通話記錄拿掉了' : '沒有拿掉，等一下再試');
            });
          removing.set(c.id, {role:ch.id, result});
        }
      });
      function redraw() {
        if (!active()) return;
        const card = el.querySelector('.xm-card');
        if (!card) return;
        const y = card.querySelector('.kc-list')?.scrollTop || 0;
        resetConfirmation();
        card.innerHTML = paint();
        const list = card.querySelector('.kc-list');
        if (list) list.scrollTop = y;
      }
      function readLog() {
        if (!active()) return;
        W.api('/api/calls?characterId=' + encodeURIComponent(ch.id) + '&limit=80')
          .then(r => { L = Array.isArray(r) ? r : []; }, () => { bad = true; })
          .then(redraw);
      }
      const writes = Array.from(removing.values()).filter(job => job.role === ch.id);
      if (writes.length) Promise.allSettled(writes.map(job => job.result)).then(readLog);
      else readLog();
    }
    inst.__callLog = openLog;

    // 點卡片：講過的 → 看內容；沒接到、拒接的 → 也打開（裡面有「回撥」）
    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-kcall]');
      if (!b || !root.contains(b)) return;
      e.preventDefault(); e.stopPropagation();
      var who = inst.state.who, m = byId(who, b.getAttribute('data-kcall'));
      if (!m || !m.call) return;
      openRecord(who, { id: m.call.id, dur: m.call.dur, lines: m.call.lines, missed: m.call.missed, declined: m.call.declined, video: m.call.video, out: m.call.out, ts: m.ts || m.at || 0 }, false);
    });
    try { inst.setState({}); } catch (e) { /* 略過 */ }
  });
})();
