/* 餘溫・桌遊俱樂部 — 開房精靈與牌桌圖層（os/bgc-room.js）
 * 一般 <script>（碰 DOM），掛在 window.BGClub.room 與 window.BGClub.u（共用小工具）。要先載入 bg-ui、bg-registry、bg-store、bg-ai-core、bgc-art。
 *
 *   BGClub.room.open(gameId, { invite, draft })   開房精靈：規則版本與地圖 → 角色及席位 → 難度／時長／文字或語音 → 規則預覽 → 開始
 *   BGClub.room.resume(matchId, gameId)          從存檔接著玩（BGPlay.start(…, { resume })）
 *   BGClub.room.replay(matchId)                  看重播（BGPlay.replay）
 *   BGClub.room.back() → bool                    左上返回／外殼返回：精靈退一步；回傳 true 表示自己處理了
 *   BGClub.room.park()／unpark()                 停放時暫停牌桌
 *   BGClub.room.onChange(fn)                     對局結束、離開牌桌、草稿改變時通知大廳重畫
 *
 * 人數一律照 manifest 的 minSeats／maxSeats（不用通用上限）。AI 角色從 BGAI.cast() 的角色庫邀請，每位顯示推導出的遊戲人格。
 * 草稿存在 localStorage['warmth.boardgame.club.draft']（ARCH i 節）。開始之後交給 BGPlay（唯一拿著 match 的人）。
 */
(function (root) {
  'use strict';
  var doc = root.document;
  var BG = root.BG, U = root.BGUI;
  function A() { return root.BGAI || null; }
  function S() { return root.BGStore || null; }
  function P() { return root.BGPlay || null; }
  var ART = root.BGClub.art;
  var esc = U.esc, icon = U.icon;
  var DRAFT_KEY = 'warmth.boardgame.club.draft';

  // ───────── 共用小工具（大廳也用） ─────────
  var u = {
    /** 給人看的版本：「第 1 版規則」／「工坊第 3 版」（雜湊只放在牌桌「…」選單的詳細資訊裡） */
    ver: function (M) {
      if (!M) return '';
      var m = /\.v(\d+)$/.exec(String(M.id || ''));
      if (m) return '工坊凍結第 ' + m[1] + ' 版';
      var g = /^(\d+)/.exec(String(M.gameVersion || '1'));
      return '第 ' + (g ? g[1] : '1') + ' 版規則';
    },
    esc: esc,
    lsGet: function (k) { try { var v = localStorage.getItem(k); return v == null ? null : JSON.parse(v); } catch (e) { return null; } },
    lsSet: function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    range: function (a) { if (!a || a[0] == null) return '—'; return a[0] === a[1] || a[1] == null ? String(a[0]) : a[0] + '–' + a[1]; },
    pips: function (n) { var h = '<span class="bgc-pips" aria-hidden="true">'; for (var i = 1; i <= 5; i++) h += '<i' + (i <= n ? ' class="on"' : '') + '></i>'; return h + '</span>'; },
    ago: function (t) {
      if (!t) return '';
      var d = Date.now() - t, m = Math.round(d / 60000);
      if (m < 1) return '剛剛';
      if (m < 60) return m + ' 分鐘前';
      var h = Math.round(m / 60);
      if (h < 24) return h + ' 小時前';
      try { return new Intl.DateTimeFormat('zh-Hant-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(t)); } catch (e) { return new Date(t).toLocaleString(); }
    },
    go: function (href, el) { if (root.WOS && typeof root.WOS.go === 'function') { root.WOS.go(href, el); return true; } location.href = href; return true; },
    catOf: function (id) { var e = BG.catalog.get(id); return e ? e.category : 'workshop'; },
    /** 和牌桌（BGPlay）用同一個 salt 推人格：精靈上看到的＝牌桌上的 */
    salt: function () { return (root.BGPlay && root.BGPlay.SALT) || 'club'; },
    profile: function (person, diff) {
      var a = A();
      if (!a || !person || person.user) return null;
      try { return a.profile(person, diff || 'normal', u.salt()); } catch (e) { return null; }
    },
    persona: function (person, diff) {
      var a = A(), pr = u.profile(person, diff);
      return a && pr ? a.persona(pr) : null;
    }
  };
  var DIFF = [
    { id: 'easy', zh: '入門', note: '想得淺、偶爾看漏，適合剛學規則' },
    { id: 'normal', zh: '標準', note: '會算幾步，也會犯合理的錯' },
    { id: 'hard', zh: '困難', note: '算得深、很少失誤' },
    { id: 'expert', zh: '專家', note: '全力以赴，失誤極少' }
  ];
  var MODES = [
    { id: 'play', zh: '共同遊玩', note: '你和 AI 角色同桌' },
    { id: 'watch', zh: 'AI 對局', note: '全部由 AI 角色下，你在旁邊觀戰' },
    { id: 'practice', zh: '練習', note: '對手入門難度；可以看提示、悔棋，不記入戰績' },
    { id: 'host', zh: '主持人模式', note: '你主持、角色們玩', research: true }
  ];
  var SPEEDS = [{ v: 1, zh: '從容', note: 'AI 想一下再下' }, { v: 2, zh: '輕快', note: '兩倍速' }, { v: 4, zh: '飛快', note: '四倍速' }];
  var STEPS = ['規則', '席位', '設定', '預覽'];

  var listeners = [];
  function changed(why) { listeners.slice().forEach(function (fn) { try { fn(why); } catch (e) { if (root.console) console.error(e); } }); }

  function rootEl() { return doc.getElementById('bgc'); }

  // ═════════════ 開房精靈 ═════════════
  var wiz = null;   // { el, d:draft, entry, cast, step }

  function blankDraft(entry, o) {
    var M = entry.manifest;
    var d = { v: 1, gameId: entry.id, step: 0, options: entry.cleanOptions({}), mode: 'play', n: M.minSeats, you: 0, seats: [], diff: 'normal', speed: 1, talk: true, voice: false, updatedAt: Date.now() };
    if (o && o.invite) d.invite = o.invite;
    return d;
  }
  function saveDraft() { if (!wiz) return; wiz.d.updatedAt = Date.now(); u.lsSet(DRAFT_KEY, wiz.d); changed('draft'); }
  function draft() { var d = u.lsGet(DRAFT_KEY); return d && d.v === 1 && typeof d.gameId === 'string' ? d : null; }
  function clearDraft() { u.lsSet(DRAFT_KEY, null); changed('draft'); }

  /** 依人數與模式補齊席位（保留已經選好的角色） */
  function fitSeats() {
    var d = wiz.d, M = wiz.entry.manifest, cast = wiz.cast;
    d.n = Math.max(M.minSeats, Math.min(M.maxSeats, d.n | 0));
    if (d.mode === 'practice') d.diff = 'easy';
    var chars = (d.seats || []).filter(function (s) { return s && s.kind === 'char' && cast.some(function (p) { return p.id === s.id; }); }).map(function (s) { return s.id; });
    if (d.invite && chars.indexOf(d.invite) < 0 && cast.some(function (p) { return p.id === d.invite; })) chars.unshift(d.invite);
    var needChars = d.mode === 'watch' ? d.n : d.n - 1;
    cast.forEach(function (p) { if (chars.length < needChars && chars.indexOf(p.id) < 0) chars.push(p.id); });
    // 角色不夠時同一位可以重複入座（標示「分身」），不編造新角色
    var i = 0; while (chars.length < needChars && cast.length) chars.push(cast[i++ % cast.length].id);
    chars = chars.slice(0, needChars);
    var you = d.mode === 'watch' ? -1 : Math.max(0, Math.min(d.n - 1, d.you | 0));
    d.you = you < 0 ? 0 : you;
    var out = [], c = 0;
    for (var k = 0; k < d.n; k++) out.push(k === you ? { kind: 'user' } : { kind: 'char', id: chars[c++] });
    d.seats = out;
  }
  function personOf(s) {
    if (!s || s.kind === 'user') return A() ? A().USER : { id: 'user', name: '你', user: true };
    return wiz.cast.filter(function (p) { return p.id === s.id; })[0] || { id: s.id, name: '角色', guest: true };
  }

  function open(gameId, o) {
    o = o || {};
    var entry = BG.games.get(gameId);
    var R = rootEl();
    if (!entry) { U.toast(R, '這款遊戲還沒接上引擎，不能開桌。', { kind: 'error' }); return false; }
    close(true);
    var d = o.draft && o.draft.gameId === gameId ? o.draft : blankDraft(entry, o);
    if (o.invite) d.invite = o.invite;
    var el = doc.createElement('div');
    el.className = 'bgc-layer bgc-wiz';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '開一桌：' + entry.manifest.name);
    el.innerHTML = '<div class="bg-felt" aria-hidden="true"></div>' +
      '<header class="bg-top"><button type="button" class="bg-ic" data-w="back" aria-label="返回：上一步">' + icon('back') + '</button>' +
      '<div class="bg-top-title"><b>開一桌</b><small>' + esc(entry.manifest.nameEn || entry.manifest.name) + '</small></div><div class="bg-top-act"><button type="button" class="bg-ic" data-w="close" aria-label="關閉開房（保留草稿）">' + icon('close') + '</button></div></header>' +
      '<ol class="bgc-steps" aria-label="開房步驟"></ol><div class="bgc-wiz-body"></div><footer class="bgc-wiz-foot"></footer>';
    R.appendChild(el);
    wiz = { el: el, d: d, entry: entry, cast: [], step: d.step | 0 };
    el.querySelector('.bgc-wiz-body').innerHTML = U.state({ kind: 'loading', title: '正在請角色們過來' });
    var castP = A() && A().cast ? A().cast().catch(function () { return []; }) : Promise.resolve([]);
    castP.then(function (list) {
      if (!wiz || wiz.el !== el) return;
      wiz.cast = list || [];
      fitSeats(); saveDraft(); render();
    });
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    return true;
  }
  function close(quiet) {
    if (!wiz) return;
    var el = wiz.el; wiz = null;
    if (quiet || U.reduced()) { el.remove(); } else { el.classList.add('is-out'); setTimeout(function () { el.remove(); }, 300); }
    var t = rootEl().querySelector('[data-a="new-room"], .bgc-feature .is-primary'); if (t && !quiet) try { t.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }

  function render() {
    if (!wiz) return;
    var el = wiz.el, st = wiz.step, d = wiz.d, M = wiz.entry.manifest;
    el.querySelector('.bgc-steps').innerHTML = STEPS.map(function (s, i) { return '<li class="bgc-step' + (i < st ? ' is-done' : i === st ? ' is-on' : '') + '"' + (i === st ? ' aria-current="step"' : '') + '><i></i>' + esc(s) + '</li>'; }).join('');
    el.querySelector('[data-w="back"]').setAttribute('aria-label', st ? '返回：上一步' : '返回：離開開房（保留草稿）');
    var head = '<div class="bgc-wiz-game">' + ART.object(M.category) + '<div><b>' + esc(M.name) + '</b><span>' + esc(u.range([M.minSeats, M.maxSeats])) + ' 人・' + esc(u.range(M.estMinutes)) + ' 分鐘・' + esc(u.ver(M)) + '</span></div></div>';
    var body = [stepRules, stepSeats, stepSetup, stepPreview][st]();
    var bodyEl = el.querySelector('.bgc-wiz-body');
    bodyEl.innerHTML = head + body;
    bodyEl.scrollTop = 0;
    if (A()) A().hydrate(bodyEl);
    var canStart = !!P();
    el.querySelector('.bgc-wiz-foot').innerHTML =
      (st ? '<button type="button" class="bg-btn is-ghost" data-w="prev">上一步</button>' : '<button type="button" class="bg-btn is-ghost" data-w="close">稍後再開</button>') +
      (st < STEPS.length - 1 ? '<button type="button" class="bg-btn is-primary" data-w="next">下一步</button>'
        : (canStart ? '<button type="button" class="bg-btn is-primary" data-w="start">' + icon('play') + '開始</button>' : '<button type="button" class="bg-btn is-primary" disabled aria-disabled="true">牌桌製作中</button>'));
  }

  function choice(group, value, cur, title, note, extra) {
    var on = value === cur, dis = extra && extra.disabled;
    return '<button type="button" class="bgc-choice" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" data-g="' + esc(group) + '" data-v="' + esc(JSON.stringify(value)) + '"' + (dis ? ' aria-disabled="true"' : '') + '><b>' + esc(title) + '</b>' + (note ? '<span>' + esc(note) + '</span>' : '') + (extra && extra.tag ? U.tag(extra.tag) : '') + '</button>';
  }

  function stepRules() {
    var e = wiz.entry, M = e.manifest, d = wiz.d;
    // 沒有可選的變體時，這一步就是「先看一眼怎麼玩」：規則紙卡＋一句版本說明（不給人看雜湊與程式字串）
    var h = '';
    if (!e.options.length) {
      h += (e.rules && e.rules.length ? '<div class="bg-paper bgc-paper-rules bgc-spec"><div class="bgc-spec-title"><b>怎麼玩</b></div><ol>' +
        e.rules.slice(0, 4).map(function (r) { return '<li><b>' + esc(r.title) + '</b>' + esc(r.text) + '</li>'; }).join('') + '</ol></div>' : '') +
        '<div class="bgc-fixed" style="margin-top:14px">' + icon('rules') + '<span>這一桌照' + esc(u.ver(M)) + '。只有一種棋盤與規則，不用選；下一步請角色入座。</span></div>';
    } else h += '<section class="bgc-q"><h3>規則版本</h3><div class="bgc-fixed">' + icon('rules') + '<span>這一桌照' + esc(u.ver(M)) + '。規則一改版本就會換，舊存檔不會被算錯。</span></div></section>';
    e.options.forEach(function (o) {
      h += '<section class="bgc-q"><h3>' + esc(o.label) + '</h3>' + (o.note ? '<p>' + esc(o.note) + '</p>' : '') + '<div class="bgc-choices" role="radiogroup" aria-label="' + esc(o.label) + '">';
      if (o.kind === 'choice') o.choices.forEach(function (c) { h += choice('opt:' + o.key, c.value, d.options[o.key], c.label, c.note); });
      else if (o.kind === 'toggle') { h += choice('opt:' + o.key, true, d.options[o.key], '開', '') + choice('opt:' + o.key, false, d.options[o.key], '關', ''); }
      else {
        var vals = []; for (var v = o.min; v <= o.max && vals.length < 8; v += o.step) vals.push(v);
        vals.forEach(function (v2) { h += choice('opt:' + o.key, v2, d.options[o.key], String(v2), ''); });
      }
      h += '</div></section>';
    });
    if (M.dice === 'weighted') h += '<p class="bgc-ref">這款遊戲用了非均等骰子，牌桌上會標示。</p>';
    return h;
  }

  function stepSeats() {
    var d = wiz.d, M = wiz.entry.manifest, names = wiz.entry.seatNames || [];
    var h = '<section class="bgc-q"><h3>參與方式</h3><div class="bgc-choices is-2" role="radiogroup" aria-label="參與方式">' +
      MODES.map(function (m) { return choice('mode', m.id, d.mode, m.zh, m.note, m.research ? { disabled: true, tag: 'research' } : null); }).join('') + '</div></section>';
    if (M.minSeats !== M.maxSeats) {
      h += '<section class="bgc-q"><h3>人數 <small>這款遊戲 ' + M.minSeats + '–' + M.maxSeats + ' 人</small></h3><div class="bgc-count">' +
        '<button type="button" class="bg-ic" data-w="n-" aria-label="少一位"' + (d.n <= M.minSeats ? ' disabled' : '') + '>' + '<svg class="bg-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg></button>' +
        '<output aria-live="polite">' + d.n + '</output><button type="button" class="bg-ic" data-w="n+" aria-label="多一位"' + (d.n >= M.maxSeats ? ' disabled' : '') + '>' + icon('plus') + '</button><small>人入座</small></div></section>';
    } else h += '<section class="bgc-q"><h3>人數 <small>固定 ' + M.minSeats + ' 人（照遊戲的規定）</small></h3></section>';
    h += '<section class="bgc-q"><h3>席位' + (wiz.cast.length && A() && A().castInfo.fallback ? ' <small>角色庫讀不到，先請六位內建角色</small>' : '') + '</h3><div class="bgc-seats">';
    var seen = {};
    d.seats.forEach(function (s, i) {
      var p = personOf(s), pe = s.kind === 'char' ? u.persona(p, d.diff) : null, dup = s.kind === 'char' && seen[s.id]; if (s.kind === 'char') seen[s.id] = 1;
      h += '<div class="bgc-seat' + (s.kind === 'user' ? ' is-you' : '') + '"><div class="bgc-seat-no"><b>' + (i + 1) + '</b>' + esc(names[i] || '') + '</div>' + (A() ? A().face(p, 44) : '') +
        '<div class="bgc-seat-main"><b>' + esc(p.name) + (dup ? '（分身）' : '') + '</b>' +
        (s.kind === 'user' ? '<span>由你操作；可以隨時暫停、存檔</span>' : '<span>' + (pe ? '<span class="bgc-persona">' + esc(pe.zh) + '</span>・' + esc(pe.note) : 'AI 席位，照規則下') + '</span>') + '</div>' +
        '<div class="bgc-seat-act">' + (s.kind === 'char' ? '<button type="button" class="bg-link" data-w="swap" data-i="' + i + '">換角色</button>' + (d.mode !== 'watch' ? '<button type="button" class="bg-link" data-w="sit" data-i="' + i + '">我坐這</button>' : '') : '') + '</div></div>';
    });
    h += '</div><p class="bgc-ref">遊戲人格只影響角色在合法行動之間怎麼選、想多深、說什麼；不影響骰子、發牌、起始資源，也看不到別人的私人資訊。</p></section>';
    return h;
  }

  function stepSetup() {
    var d = wiz.d, M = wiz.entry.manifest, ai = A();
    var h = '<section class="bgc-q"><h3>難度</h3>' + (d.mode === 'practice' ? '<p>練習模式固定入門難度。</p>' : '') + '<div class="bgc-choices is-2" role="radiogroup" aria-label="難度">' +
      DIFF.map(function (x) { return choice('diff', x.id, d.diff, x.zh, x.note, d.mode === 'practice' && x.id !== 'easy' ? { disabled: true } : null); }).join('') + '</div></section>';
    h += '<section class="bgc-q"><h3>時長 <small>預計 ' + esc(u.range(M.estMinutes)) + ' 分鐘</small></h3><p>時長由規則決定；這裡調的是 AI 角色想多久。</p><div class="bgc-choices" role="radiogroup" aria-label="AI 節奏">' +
      SPEEDS.map(function (x) { return choice('speed', x.v, d.speed, x.zh, x.note); }).join('') + '</div></section>';
    h += '<section class="bgc-q"><h3>文字或語音</h3><div class="bgc-choices" role="radiogroup" aria-label="文字或語音">' +
      choice('voice', false, d.voice, '文字', '角色的話用字幕顯示') + choice('voice', true, d.voice, '語音', M.voice ? '角色開口說話' : '這款遊戲還沒有語音', M.voice ? null : { disabled: true, tag: 'planned' }) + '</div></section>';
    var st = ai ? ai.state() : 'offline';
    h += '<section class="bgc-q"><h3>角色說話</h3><div class="bgc-choices" role="radiogroup" aria-label="角色說話">' +
      choice('talk', true, d.talk, '開', st === 'ai' ? '偶爾用自己的口吻說一句' : '示範模式：固定句子，標示「示範回覆」') + choice('talk', false, d.talk, '關', '安靜下棋') + '</div></section>';
    return h;
  }

  function stepPreview() {
    var e = wiz.entry, M = e.manifest, d = wiz.d;
    var mode = MODES.filter(function (m) { return m.id === d.mode; })[0];
    var opt = e.options.map(function (o) {
      var v = d.options[o.key];
      var lab = o.kind === 'choice' ? (o.choices.filter(function (c) { return c.value === v; })[0] || {}).label : o.kind === 'toggle' ? (v ? '開' : '關') : String(v);
      return o.label + '：' + lab;
    }).join('、');
    var who = d.seats.map(function (s) { return personOf(s).name; }).join('、');
    var h = '<ul class="bgc-summary">' +
      '<li><span>規則</span><span>' + esc(u.ver(M)) + (opt ? '・' + esc(opt) : '') + '</span></li>' +
      '<li><span>參與方式</span><span>' + esc(mode ? mode.zh : d.mode) + '</span></li>' +
      '<li><span>入座</span><span>' + esc(who) + '</span></li>' +
      '<li><span>難度</span><span>' + esc((DIFF.filter(function (x) { return x.id === d.diff; })[0] || DIFF[1]).zh) + '・AI 節奏 ×' + d.speed + '</span></li>' +
      '<li><span>文字或語音</span><span>文字' + (d.talk ? '・角色會說話' : '・角色不說話') + '</span></li>' +
      '<li><span>公開資訊</span><span>' + esc(M.publicInfo.join('、') || '—') + '</span></li>' +
      '<li><span>私人資訊</span><span>' + esc(M.privateInfo.length ? M.privateInfo.join('、') + '（只有本人看得到）' : '沒有，所有東西都攤在桌上') + '</span></li></ul>';
    if (e.rules && e.rules.length) {
      h += '<div class="bg-paper bgc-paper-rules bgc-spec"><div class="bgc-spec-title"><b>規則預覽</b></div><ol>' +
        e.rules.map(function (r) { return '<li><b>' + esc(r.title) + '</b>' + esc(r.text) + '</li>'; }).join('') + '</ol></div>';
    } else h += '<div class="bgc-fixed" style="margin-top:14px">' + icon('info') + '<span>這款遊戲還沒有寫好規則說明，開始後牌桌上會標出每一步能做什麼。</span></div>';
    if (!P()) h += '<p class="bgc-ref">' + U.tag('building') + ' 牌桌執行器還在製作中，暫時只能預覽到這裡。</p>';
    return h;
  }

  function onChange() { /* 目前沒有輸入框；保留給之後的數字欄位 */ }
  function onClick(e) {
    if (!wiz) return;
    var b = e.target.closest('[data-w],[data-g]');
    if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
    var d = wiz.d, w = b.getAttribute('data-w'), g = b.getAttribute('data-g');
    if (g) {
      var v; try { v = JSON.parse(b.getAttribute('data-v')); } catch (x) { return; }
      if (g.indexOf('opt:') === 0) d.options[g.slice(4)] = v;
      else if (g === 'mode') { d.mode = v; fitSeats(); }
      else d[g] = v;
      if (g === 'diff' || g === 'mode') fitSeats();
      saveDraft(); render(); refocus(g, v); return;
    }
    if (w === 'back') { back(); return; }
    if (w === 'close') { close(); changed('draft'); return; }
    if (w === 'prev') { go(wiz.step - 1); return; }
    if (w === 'next') { go(wiz.step + 1); return; }
    if (w === 'n-' || w === 'n+') { d.n += w === 'n+' ? 1 : -1; fitSeats(); saveDraft(); render(); var nb = wiz.el.querySelector('[data-w="' + w + '"]'); if (nb && !nb.disabled) nb.focus({ preventScroll: true }); return; }
    if (w === 'sit') { var i = +b.getAttribute('data-i'), cur = d.seats[i]; d.seats[d.you] = cur; d.seats[i] = { kind: 'user' }; d.you = i; saveDraft(); render(); return; }
    if (w === 'swap') { pickChar(+b.getAttribute('data-i')); return; }
    if (w === 'start') { startFromDraft(); return; }
  }
  function refocus(g, v) { var el = wiz && wiz.el.querySelector('[data-g="' + g + '"][data-v=\'' + JSON.stringify(v).replace(/'/g, '') + '\']'); if (el) try { el.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }
  function go(st) { if (!wiz) return; wiz.step = wiz.d.step = Math.max(0, Math.min(STEPS.length - 1, st)); saveDraft(); render(); var f = wiz.el.querySelector('.bgc-wiz-foot .is-primary'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }
  function back() { if (!wiz) return false; if (wiz.step > 0) go(wiz.step - 1); else { close(); changed('draft'); } return true; }

  function pickChar(i) {
    var d = wiz.d, R = rootEl(), taken = {};
    d.seats.forEach(function (s, k) { if (s.kind === 'char' && k !== i) taken[s.id] = 1; });
    var body = '<div class="bgc-pick">' + wiz.cast.map(function (p) {
      var pe = u.persona(p, d.diff);
      return '<button type="button" data-id="' + esc(p.id) + '"' + (taken[p.id] ? ' aria-disabled="true"' : '') + '>' + (A() ? A().face(p, 44) : '') + '<span class="bgc-seat-main"><b>' + esc(p.name) + (taken[p.id] ? '（已入座）' : '') + '</b><span>' + (pe ? '<span class="bgc-persona">' + esc(pe.zh) + '</span>・' : '') + esc(p.occupation || (pe ? pe.note : '')) + '</span></span></button>';
    }).join('') + '</div>' + (A() && A().castInfo.fallback ? '<p class="bgc-ref">沒有讀到你的角色庫（可能是單獨打開這一頁），先列出六位內建角色。</p>' : '');
    var dr = U.drawer(R, { title: '請誰入座（第 ' + (i + 1) + ' 位）', body: body, felt: true });
    if (A()) A().hydrate(dr.body);
    dr.body.addEventListener('click', function (e) {
      var b = e.target.closest('[data-id]'); if (!b || b.getAttribute('aria-disabled') === 'true') return;
      if (!wiz) return dr.close();
      d.seats[i] = { kind: 'char', id: b.getAttribute('data-id') }; d.invite = null;
      saveDraft(); dr.close('pick'); render();
    });
  }

  // ═════════════ 牌桌圖層 ═════════════
  var play = null;   // { el, session }
  function layer(label) {
    endPlay(true);
    var el = doc.createElement('div');
    el.className = 'bgc-layer bgc-play'; el.setAttribute('aria-label', label || '牌桌');
    rootEl().appendChild(el);
    rootEl().classList.add('is-playing');
    return el;
  }
  function endPlay(quiet) {
    if (!play) return;
    var p = play; play = null;
    try { if (p.session && p.session.dispose) p.session.dispose(); } catch (e) { if (root.console) console.error(e); }
    p.el.remove();
    rootEl().classList.remove('is-playing');
    if (!quiet) changed('play');
  }
  function failUI(el, title, text) {
    el.innerHTML = '<div class="bg-felt" aria-hidden="true"></div><div class="bgc-play-state">' + U.state({ kind: 'error', title: title, text: text, action: '回到大廳', actionId: 'leave' }) + '</div>';
    el.querySelector('[data-a="leave"]').addEventListener('click', function () { endPlay(); });
  }
  function wire(el, session) {
    play = { el: el, session: session };
    session.on('exit', function () { if (play && play.session === session) endPlay(); });
    session.on('end', function () { changed('end'); });
    session.on('save', function () { changed('save'); });
    session.on('error', function (e) {
      if (!play || play.session !== session) return;
      // BGPlay 自己的外框還在的話（有返回鈕），讓它顯示；整個沒建起來才換成大廳的錯誤畫面
      if (!el.querySelector('.bgp-root')) failUI(el, '牌桌開不起來', (e && e.message) || '不明的原因');
    });
  }
  function startFromDraft() {
    if (!wiz || !P()) return;
    var d = wiz.d, e = wiz.entry, M = e.manifest;
    var seats = d.seats.map(function (s, i) {
      var p = personOf(s), you = s.kind === 'user';
      var o = { seatId: 's' + (i + 1), name: p.name, controller: you ? 'human' : 'bot', person: p, difficulty: d.mode === 'practice' ? 'easy' : d.diff };
      if (you) o.ownerId = 'user'; else { o.characterId = p.id; var pr = u.profile(p, o.difficulty); if (pr) o.profile = pr; }
      return o;
    });
    var opts = { gameId: e.id, options: e.cleanOptions(d.options), seats: seats, mode: d.mode, speed: d.speed, talk: d.talk, title: M.name };
    if (d.mode !== 'watch') opts.humanSeat = 's' + (d.you + 1);
    close(true); clearDraft();
    var el = layer('牌桌：' + M.name);
    try { wire(el, P().start(el, opts)); } catch (err) { failUI(el, '牌桌開不起來', err.message || String(err)); play = { el: el, session: null }; }
  }
  function resume(matchId, gameId) {
    if (!P()) { U.toast(rootEl(), '牌桌執行器還在製作中，暫時不能續玩。', { kind: 'error' }); return false; }
    if (!BG.games.get(gameId)) { U.toast(rootEl(), '這款遊戲現在沒有載入，不能續玩。', { kind: 'error' }); return false; }
    var el = layer('牌桌（續玩）');
    try { wire(el, P().start(el, { gameId: gameId, resume: matchId })); } catch (err) { failUI(el, '這局接不起來', err.message || String(err)); play = { el: el, session: null }; }
    return true;
  }
  function replay(matchId) {
    if (!P() || typeof P().replay !== 'function') { U.toast(rootEl(), '重播還在製作中。', { kind: 'error' }); return false; }
    var el = layer('重播');
    try { wire(el, P().replay(el, { matchId: matchId })); } catch (err) { failUI(el, '重播開不起來', err.message || String(err)); play = { el: el, session: null }; }
    return true;
  }

  root.BGClub.u = u;
  root.BGClub.room = {
    open: open, close: close, resume: resume, replay: replay, draft: draft, clearDraft: clearDraft,
    back: function () {
      if (play) { var s = play.session; var p = s && s.save ? Promise.resolve(s.save()).catch(function () {}) : Promise.resolve(); p.then(function () { endPlay(); }); return true; }
      return back();
    },
    isOpen: function () { return !!wiz; }, isPlaying: function () { return !!play; },
    /** 測試用：牌桌的公開除錯資訊（席位、人格；不含任何私人資訊） */
    _debug: function () { return play && play.session && play.session._debug ? play.session._debug() : null; },
    park: function () { if (play && play.session && play.session.park) play.session.park(); },
    unpark: function () { if (play && play.session && play.session.unpark) play.session.unpark(); },
    onChange: function (fn) { listeners.push(fn); },
    DIFF: DIFF, MODES: MODES
  };
})(window);
