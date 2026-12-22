/* 餘溫・桌遊俱樂部 — 大廳開機（os/bgc-app.js）
 * 一般 <script>，最後載入。掛在 window.BGClub（app.refresh()、app.detail(id)、app.tab(id)）。
 *
 * 四個分頁（ARCH g.4）：
 *   遊戲  首頁：陳列櫃（九大類）→ AI 狀態 → 推薦對局 → 最近存檔 → 角色邀請 → 桌遊工坊 → 遊戲庫（每一類、每一款、老實狀態）
 *   房間  草稿、進行中、暫停、已完成（可搜尋、過濾、刪除、繼續、看重播）；狼人殺與大富翁的存檔只顯示公開的進度
 *   工坊  桌遊工坊的入口與真實進度
 *   成就  只來自 BGStore.profiles（BGPlay 在對局結束、用種子重跑驗證過才寫）；沒有資料就是空狀態，不放假數字
 */
(function (root) {
  'use strict';
  var doc = root.document;
  var BG = root.BG, U = root.BGUI, CLUB = root.BGClub, ART = CLUB.art, LOOK = CLUB.CATEGORY_LOOK || {}, u = CLUB.u, room = CLUB.room;
  function A() { return root.BGAI || null; }
  function S() { return root.BGStore || null; }
  var esc = U.esc, icon = U.icon;
  var R = doc.getElementById('bgc');
  R.classList.add('bgc-root');
  var $ = function (s) { return R.querySelector(s); };
  var M = { games: $('#bgc-games'), rooms: $('#bgc-rooms'), workshop: $('#bgc-workshop'), trophy: $('#bgc-trophy') };
  var cast = [], current = 'games', firstHome = true;

  // ───────── 外部 App 的公開進度（只挑公開欄位，其餘立刻丟掉） ─────────
  var WW_BOARD = { b6: '初夜村莊', b9: '經典推理', b12: '預女獵白', b12g: '狼王守衛' };
  var WW_PHASE = { setup: '準備', night: '夜晚', sheriff: '競選警長', dawn: '天亮', discussion: '白天討論', vote: '投票', pk: 'PK', exile: '放逐' };
  var TY_WORLD = { rose: '薔薇夜宴', ocean: '深海夢遊', neon: '新霓市' };
  function externalSaves() {
    var out = [];
    try {
      var w = JSON.parse(localStorage.getItem('warmth.werewolf.live') || 'null');
      if (w && w.cfg) {
        var cfg = w.cfg, board = (cfg.engineCfg && cfg.engineCfg.boardId) || cfg.boardId || '', day = +w.day || 0, ph = String(w.phase || '');
        out.push({ ext: 'werewolf', id: 'ext:werewolf', title: '狼人殺', sub: (WW_BOARD[board] || '自訂板子') + (day ? '・第 ' + day + ' 天' : '') + (WW_PHASE[ph] ? '・' + WW_PHASE[ph] : ''), at: (w.ui && +w.ui.startedAt) || 0, href: 'Werewolf.html#lobby', category: 'deduction' });
      }
    } catch (e) { /* 讀不懂就當沒有 */ }
    try {
      var t = JSON.parse(localStorage.getItem('tycoon-v3') || 'null');
      if (!t || !t.S) t = JSON.parse(localStorage.getItem('tycoon-save') || 'null');
      var G = t && (t.S || t.G), world = G && (G.wk || (G.worlds && G.worlds[0]));
      if (G && !G.over) out.push({ ext: 'tycoon', id: 'ext:tycoon', title: '餘溫大富翁', sub: (G.mode === 'linked' ? '三界連動' : TY_WORLD[world] || '世界地圖') + (G.round ? '・第 ' + G.round + (G.maxRounds ? ' / ' + G.maxRounds : '') + ' 輪' : '') + (Array.isArray(G.players) ? '・' + G.players.length + ' 人' : ''), at: +t.t || +G.t0 || 0, href: 'Tycoon.html#board', category: 'economy' });
    } catch (e) { /* 讀不懂就當沒有 */ }
    return out;
  }

  // ───────── 資料 ─────────
  function playables() {
    var list = BG.catalog.list().filter(function (e) { return e.playable; });
    // 推薦順序：3D 微縮城市（規則圖模板）→ 五子棋 → 其他；工坊凍結的版本排在後面
    var rank = function (e) { return e.id === 'rose-nocturne' ? 0 : e.id === 'gomoku' ? 1 : isVersion(e.id) ? 3 : 2; };
    list.sort(function (a, b) { return rank(a) - rank(b); });
    return list;
  }
  function isVersion(id) { return /\.v\d+$/.test(String(id || '')); }
  function isProject(id) { var g = BG.games.get(id); return !!(g && g.source === 'project'); }
  /** 工坊凍結的版本 → 登錄成遊戲＋接上 3D 牌桌（BGWorkshop.lab.registerVersions；沒有工坊或牌桌的檔就什麼都不做） */
  function syncVersions() {
    var W = root.BGWorkshop, T = root.BGTable;
    if (!W || !W.lab || typeof W.lab.registerVersions !== 'function' || !root.BGRules || !S()) return Promise.resolve([]);
    return W.lab.registerVersions(S(), root.BGRules, BG).then(function (ids) {
      (ids || []).forEach(function (id) { if (T && T.attachProject) try { T.attachProject(id); } catch (e) { /* 略過 */ } });
      return ids || [];
    }, function () { return []; });
  }
  function matchRows(all) {
    if (!S()) return Promise.resolve([]);
    // 工坊的試玩局（gameId 含 .draft-）不算房間：試玩不留存檔，舊版本留下的也不列
    return S().matches.list(all ? {} : { status: ['RUNNING', 'PAUSED'] }).then(function (l) { return (l || []).filter(function (m) { return !/\.draft-/.test(m.gameId || ''); }).sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); }); });
  }
  function draftRow() {
    var d = room.draft(); if (!d) return null;
    var e = BG.catalog.get(d.gameId); if (!e) return null;
    return { draft: d, id: 'draft', title: e.name, gameId: d.gameId, category: e.category, at: d.updatedAt || 0, status: 'DRAFT' };
  }
  var ST_ZH = { RUNNING: '進行中', PAUSED: '暫停', COMPLETED: '已完成', CANCELLED: '已放棄', DRAFT: '草稿', EXTERNAL: '在自己的頁面' };
  function statusHTML(s) { return '<span class="bgc-status" data-s="' + esc(s) + '"><i aria-hidden="true"></i>' + esc(ST_ZH[s] || s) + '</span>'; }
  function seatFaces(seats) {
    if (!seats || !seats.length || !A()) return '';
    return '<span class="bgc-faces" aria-hidden="true">' + seats.slice(0, 4).map(function (s) {
      var p = s.controller === 'human' ? A().USER : (cast.filter(function (c) { return c.id === s.characterId; })[0] || { name: s.name });
      return A().face(p, 22);
    }).join('') + '</span>';
  }
  function rowHTML(r) {
    var cat = r.category || u.catOf(r.gameId), sub = '', act = '';
    if (r.ext) {
      sub = statusHTML('EXTERNAL') + '<span>' + esc(r.sub) + '</span>';
      act = '<button type="button" class="bgc-go" data-a="ext" data-href="' + esc(r.href) + '">打開' + icon('chevron') + '</button>';
    } else if (r.draft) {
      sub = statusHTML('DRAFT') + '<span>停在「' + esc(['規則', '席位', '設定', '預覽'][r.draft.step | 0] || '規則') + '」・' + esc(u.ago(r.at)) + '</span>';
      act = '<button type="button" class="bgc-go" data-a="draft">繼續設定</button><button type="button" class="bgc-x" data-a="del-draft" aria-label="刪除草稿">' + icon('trash') + '</button>';
    } else {
      var m = r.m, cur = (m.current || [])[0], curName = cur && (m.seats || []).filter(function (s) { return s.seatId === cur; })[0];
      var rs = m.result || {}, forced = rs.forced || rs.reason === 'RESIGNED' || rs.reason === 'ABANDONED';
      var info = m.status === 'COMPLETED' ? (forced ? (rs.reason === 'RESIGNED' ? '認輸・不計勝負' : '中途結束・不計勝負') : rs.winners && rs.winners.length ? nameOfSeat(m, rs.winners[0]) + ' 贏' : '和局') : (curName ? '輪到 ' + curName.name : '');
      sub = seatFaces(m.seats) + statusHTML(m.status) + '<span>' + esc([info, (m.accepted || 0) + ' 手', u.ago(m.updatedAt)].filter(Boolean).join('・')) + '</span>';
      var canPlay = BG.games.get(m.gameId) && root.BGPlay;
      if (m.status === 'RUNNING' || m.status === 'PAUSED') act = canPlay ? '<button type="button" class="bgc-go" data-a="resume" data-id="' + esc(m.id) + '" data-game="' + esc(m.gameId) + '">繼續' + icon('chevron') + '</button>' : U.tag('building', '暫時不能續玩');
      else if (m.status === 'COMPLETED') act = root.BGPlay && root.BGPlay.replay ? '<button type="button" class="bgc-go" data-a="replay" data-id="' + esc(m.id) + '">' + icon('replay') + '重播</button>' : '';
      act += '<button type="button" class="bgc-x" data-a="del-match" data-id="' + esc(m.id) + '" aria-label="刪除這局：' + esc(m.title || m.gameName || '') + '">' + icon('trash') + '</button>';
    }
    return '<li><span class="bgc-row-ic">' + ART.object(cat) + '</span><div class="bgc-row-main"><b>' + esc(r.title) + '</b><div class="bgc-row-sub">' + sub + '</div></div><div class="bgc-row-act">' + act + '</div></li>';
  }
  function nameOfSeat(m, id) { var s = (m.seats || []).filter(function (x) { return x.seatId === id; })[0]; return s ? s.name : id; }
  function toRow(m) { var e = BG.catalog.get(m.gameId); return { m: m, id: m.id, title: m.title || m.gameName || (e && e.name) || m.gameId, gameId: m.gameId, category: m.category || (e && e.category), at: m.updatedAt, status: m.status }; }

  // ═════════════ 遊戲（首頁） ═════════════
  function renderHome() {
    var cats = BG.catalog.summary(), total = BG.catalog.list().length, nPlay = playables().length;
    var nOwn = BG.catalog.list().filter(function (e) { return e.status === 'external' || e.status === 'prototype'; }).length;
    var shelves = [[], [], []];
    cats.forEach(function (c) { var L = LOOK[c.id] || { shelf: 2, w: 1 }; shelves[L.shelf].push(c); });
    var cab = shelves.map(function (row) {
      return '<div class="bgc-shelf">' + row.map(function (c) {
        var L = LOOK[c.id] || {};
        return '<button type="button" class="bgc-item" data-cat="' + c.id + '" data-a="cat" style="--w:' + (L.w || 1) + '" aria-label="' + esc(c.zh + '：' + c.total + ' 款，' + (c.playable ? c.playable + ' 款可以在這裡直接開桌' : '還沒有能在這裡直接開桌的') + (c.external + c.prototype ? '，另有 ' + (c.external + c.prototype) + ' 款在自己的頁面' : '') + '。' + (L.line || '')) + '">' +
          ART.object(c.id) +
          '<span class="bgc-plaque' + (c.playable ? ' is-lit' : '') + '">' + esc(c.zh) + '</span></button>';
      }).join('') + '</div>';
    }).join('');
    var h = '<div class="bgc-home' + (firstHome ? ' bg-enter' : '') + '">' +
      // 第一屏：一句招牌、陳列櫃、馬上可以開的一桌（解釋文字收掉：名牌亮暗本身就說明了；示範模式在頂列一個小標籤）
      '<div class="bgc-sign"><h1 class="bgc-title">今晚，開哪一桌？</h1></div>' +
      '<div class="bgc-cab" aria-label="陳列櫃：九大類，' + total + ' 款，' + nPlay + ' 款可以在這裡開桌' + (nOwn ? '，' + nOwn + ' 款在自己的頁面' : '') + '"><i class="bgc-rivet l" aria-hidden="true"></i><i class="bgc-rivet r" aria-hidden="true"></i><div class="bgc-cab-in">' + cab + '</div></div>' +
      '<div id="bgc-quick"></div>' +
      '<div class="bg-sect"><h2 class="bg-h2">推薦對局</h2></div><div id="bgc-feature"></div>' +
      '<div class="bg-sect"><h2 class="bg-h2">最近存檔</h2><button type="button" class="bg-link bgc-sect-link" data-a="tab" data-tab="rooms">全部房間</button></div><div id="bgc-recent">' + U.state({ kind: 'loading', title: '正在翻存檔' }) + '</div>' +
      '<div class="bg-sect"><h2 class="bg-h2">角色邀請</h2></div><div id="bgc-cast"></div>' +
      '<div class="bg-sect"><h2 class="bg-h2">桌遊工坊</h2></div>' + blueprint() +
      '<div class="bg-sect" style="margin-top:34px"><h2 class="bg-h2">遊戲庫</h2><span class="bg-small">九大類・' + total + ' 款</span></div>' +
      '<div id="bgc-lib">' + library() + '</div></div>';
    M.games.innerHTML = h;
    firstHome = false;
    renderNotice(); renderFeature(); renderRecent(); renderCast();
  }
  function blueprint() {
    return '<button type="button" class="bgc-blueprint" data-a="workshop"><span><b>設計你自己的桌遊</b><span>棋盤、卡牌與規則節點；凍結的版本會擺進這座櫃子，可以直接開桌。</span>' + U.tag('playable', '可以用') + '</span>' + ART.object('workshop') + '</button>';
  }
  function library() {
    var all = BG.catalog.list();
    return BG.catalog.categories().map(function (c) {
      var mine = all.filter(function (e) { return e.category === c.id; }), L = LOOK[c.id] || {};
      var np = mine.filter(function (e) { return e.playable; }).length;
      return '<section class="bgc-cat" id="bgc-cat-' + c.id + '" aria-labelledby="bgc-cath-' + c.id + '"><div class="bgc-cat-head"><span class="bgc-cat-emb">' + ART.object(c.id) + '</span><div><h2 id="bgc-cath-' + c.id + '">' + esc(c.zh) + '</h2></div>' +
        '<div class="bgc-cat-n"><b>' + np + '<span style="font-size:13px;color:var(--bg-dim)"> / ' + mine.length + '</span></b>可遊玩</div></div>' +
        (L.note ? '<p class="bgc-cat-line">' + esc(L.note) + '</p>' : '') +
        '<ul class="bg-list bgc-games">' + mine.map(function (e) {
          return '<li><button type="button" class="bgc-game' + (e.playable ? ' is-playable' : '') + '" data-a="detail" data-id="' + esc(e.id) + '"><span class="bgc-game-main"><b>' + esc(e.name) + '</b><span>' + esc(e.blurb || e.statusNote) + '</span></span>' + U.tag(e.status) + '<svg class="bg-i bgc-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6"/></svg></button></li>';
        }).join('') + '</ul></section>';
    }).join('');
  }
  // AI 狀態：頂列右邊一個小標籤（示範模式／AI）；點了才展開完整說明與「去設定」
  function renderNotice() {
    var el = $('#bgc-actions'); if (!el) return;
    var ai = A();
    if (!ai) { el.innerHTML = ''; return; }
    var n = ai.notice();
    if (n.state === 'unknown') { el.innerHTML = ''; return; }
    el.innerHTML = '<button type="button" class="bgc-aitag" data-a="ai-note" aria-label="' + esc((n.state === 'ai' ? 'AI 已接上' : '示範模式') + '：' + n.title) + '">' + (n.state === 'ai' ? U.tag('ai', 'AI') : U.tag('demo', '示範模式')) + '</button>';
  }
  function aiNote() {
    var ai = A(); if (!ai) return;
    var n = ai.notice();
    var d = U.drawer(R, { title: n.title || 'AI 狀態', body: '<div class="bgc-ainote">' + (n.state === 'ai' ? U.tag('ai', 'AI') : U.tag('demo', '示範模式')) + '<p class="bg-body">' + esc(n.text || '') + '</p></div>',
      foot: (n.canSetup && n.action ? '<button type="button" class="bg-btn is-primary is-wide" data-a="ai-setup">' + esc(n.action) + '</button>' : '<button type="button" class="bg-btn is-wide" data-close>知道了</button>') });
    d.layer.addEventListener('click', function (e) { if (e.target.closest('[data-a="ai-setup"]')) { d.close(); if (!(A() && A().setup())) U.toast(R, '請從 WARMTH 裡打開這一頁，才能設定 AI。'); } });
  }
  /** 「薔薇夜宴・城市夜話」：在「・」後面才換行（不要斷成「城市夜／話」只剩一個字） */
  function nameHTML(name) {
    var parts = String(name || '').split('・');
    return parts.map(function (x, i) { return '<span class="bgc-nb">' + esc(x) + (i < parts.length - 1 ? '・' : '') + '</span>'; }).join('');
  }
  function invitee() { return cast.length ? cast[Math.floor(Date.now() / 864e5) % cast.length] : null; }
  function renderFeature() {
    var el = $('#bgc-feature'); if (!el) return;
    var list = playables(), e = list[0];
    if (!e) {
      var ww = BG.catalog.get('werewolf');
      el.innerHTML = '<div class="bg-plate bgc-feature"><div class="bgc-board">' + ART.object('deduction') + '</div><div class="bgc-feature-main"><h3>狼人殺</h3>' +
        '<p>俱樂部自己的牌桌還在製作中。現在最完整的是狼人殺：它在自己的頁面裡，有 AI 角色陪你玩。</p><div class="bgc-meta">' + U.tag('external') + '</div></div>' +
        (ww && ww.href ? '<div class="bgc-feature-act"><button type="button" class="bg-btn is-primary" data-a="ext" data-href="' + esc(ww.href) + '">打開狼人殺</button></div>' : '') + '</div>';
      return;
    }
    var p = invitee(), pe = p ? u.persona(p) : null;
    var more = list.slice(1, 5);
    var qk = $('#bgc-quick');
    if (qk) qk.innerHTML = '<div class="bgc-quick"><span class="bgc-quick-t"><small>今晚推薦</small><b>' + nameHTML(e.name) + '</b></span>' +
      '<button type="button" class="bg-btn is-primary is-small" data-a="new-room" data-id="' + esc(e.id) + '"' + (p ? ' data-invite="' + esc(p.id) + '"' : '') + '>開一桌</button></div>';
    el.innerHTML = '<div class="bg-plate bgc-feature"><div class="bgc-board">' + ART.board(e.id, { category: e.category, ring: isProject(e.id) }) + '</div><div class="bgc-feature-main"><h3>' + nameHTML(e.name) + '</h3>' +
      '<p>' + esc(e.blurb) + '</p><div class="bgc-meta"><span>' + icon('seat') + esc(u.range(e.seats)) + ' 人</span><span>' + icon('clock') + esc(u.range(e.minutes)) + ' 分</span><span aria-label="難度 ' + (e.difficulty || 0) + ' / 5">難度 ' + u.pips(e.difficulty || 0) + '</span></div></div>' +
      (p ? '<div class="bgc-invite">' + A().face(p, 40) + '<p class="bgc-invite-txt"><b>' + esc(p.name) + '</b>今晚有空' + (pe ? '，<span class="bgc-best">' + esc(pe.zh) + '</span>：' + esc(pe.note) : '') + '。</p></div>' : '') +
      '<div class="bgc-feature-act"><button type="button" class="bg-btn" data-a="detail" data-id="' + esc(e.id) + '">看規則</button><button type="button" class="bg-btn is-primary" data-a="new-room" data-id="' + esc(e.id) + '"' + (p ? ' data-invite="' + esc(p.id) + '"' : '') + '>' + (p ? '邀 ' + esc(p.name) + ' 開一桌' : '開一桌') + '</button></div>' +
      '</div>' +
      (more.length ? '<div class="bgc-also"><span>也可以開桌</span>' + more.map(function (x) { return '<button type="button" class="bgc-also-b" data-a="detail" data-id="' + esc(x.id) + '">' + esc(x.name) + '</button>'; }).join('') + '</div>' : '');
    if (A()) A().hydrate(el);
  }
  function renderRecent() {
    var el = $('#bgc-recent'); if (!el) return;
    matchRows(false).then(function (ms) {
      var rows = ms.map(toRow), d = draftRow();
      if (d) rows.push(d);
      rows = rows.concat(externalSaves());
      rows.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
      if (!rows.length) { el.innerHTML = U.state({ kind: 'empty', title: '還沒有下到一半的對局', text: '開一桌之後，每一步都會自動存檔；離開再回來可以從這裡接著下。', art: 'empty' }); return; }
      el.innerHTML = '<ul class="bg-list bgc-rows">' + rows.slice(0, 3).map(rowHTML).join('') + '</ul>';
      if (A()) A().hydrate(el);
    });
  }
  function renderCast() {
    var el = $('#bgc-cast'); if (!el) return;
    if (!cast.length) { el.innerHTML = U.state({ kind: 'loading', title: '正在請角色們過來' }); return; }
    el.innerHTML = '<div class="bgc-cast" role="list">' + cast.map(function (p) {
      var pe = u.persona(p);
      return '<button type="button" class="bgc-person" role="listitem" data-a="person" data-id="' + esc(p.id) + '">' + A().face(p, 52) + '<b>' + esc(p.name) + '</b><span>' + esc(pe ? pe.zh : '') + '</span></button>';
    }).join('') + '</div>' + (A().castInfo.fallback ? '<p class="bgc-cast-note">沒有讀到你的角色庫（可能是單獨打開這一頁），先請六位內建角色。</p>' : '');
    A().hydrate(el);
  }

  // ───────── 遊戲詳情 ─────────
  function detail(id) {
    var e = BG.catalog.get(id); if (!e) return;
    var g = BG.games.get(id), L = LOOK[e.category] || {}, cat = BG.category(e.category) || { zh: '' };
    var na = '<span class="bgc-na">—</span>';
    var spec = [
      ['人數範圍', e.seats ? u.range(e.seats) + ' 人' : na],
      ['預計時長', e.minutes ? u.range(e.minutes) + ' 分鐘' : na],
      ['難度', e.difficulty ? e.difficulty + ' / 5' : na],
      ['規則版本', e.manifest ? esc(u.ver(e.manifest)) : (e.status === 'external' || e.status === 'prototype' ? '在自己的頁面裡' : na)],
      ['語音', e.manifest ? (e.voice ? '支援' : '尚未接入（文字）') : na],
      ['AI 接入', e.manifest ? esc(e.aiLabel) : (e.status === 'external' ? '在自己的頁面裡有 AI 角色' : '尚未支援 AI 操作')],
      ['公開資訊', e.publicInfo.length ? esc(e.publicInfo.join('、')) : na],
      ['私人資訊', e.manifest ? (e.privateInfo.length ? esc(e.privateInfo.join('、')) : '沒有') : na]
    ];
    var body = '<div class="bgc-det-head">' + ART.object(e.category) + '<div><small>' + esc(cat.zh) + '</small><h3>' + esc(e.name) + '</h3>' + U.tag(e.status) + '</div></div>' +
      '<p class="bg-body bgc-det-blurb">' + esc(e.blurb) + '</p>' +
      (isVersion(id) ? '<p class="bgc-det-hint">這是你在桌遊工坊凍結的第 ' + esc(id.replace(/^.*\.v/, '')) + ' 版。之後再改企劃，不會改到這一版，也不會改到用這一版開的對局與存檔。</p>' : '') + (e.hint ? '<p class="bgc-det-hint">' + esc(e.statusNote) + '。' + esc(e.hint) + '</p>' : '<p class="bgc-det-hint">' + esc(e.statusNote) + '。</p>') +
      // 有接上引擎（有 manifest）才畫「遊戲資料」紙卡；還沒接的不畫一整面「尚未接入」，改成一句老實的狀態＋預計的人數與時長
      (e.manifest ? '<div class="bg-paper bgc-spec"><div class="bgc-spec-title"><b>遊戲資料</b></div><dl>' + spec.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join('') + '</dl></div>'
        : ((e.seats || e.minutes) ? '<p class="bgc-det-facts">' + [e.seats ? '預計 ' + esc(u.range(e.seats)) + ' 人' : '', e.minutes ? esc(u.range(e.minutes)) + ' 分鐘' : ''].filter(Boolean).join('・') + '</p>' : '')) +
      (e.dice === 'weighted' ? '<p class="bgc-ref">這款遊戲用了非均等骰子。</p>' : '') +
      (g && g.rules && g.rules.length ? '<div class="bg-sect"><h2 class="bg-h2">規則</h2></div><ul class="bgc-rules">' + g.rules.map(function (r) { return '<li><b>' + esc(r.title) + '</b><p>' + esc(r.text) + '</p></li>'; }).join('') + '</ul>' : '') +
      (/類|style/i.test(e.name + e.en) && !e.manifest ? '<p class="bgc-ref">「' + esc(e.name) + '」是類型參考：只借用玩法的類型，名稱、牌面與美術都會是原創的。</p>' : '');
    var foot = '';
    if (e.playable) foot = '<button type="button" class="bg-btn is-primary" data-d="new">' + icon('play') + '開一桌</button>';
    else if (e.href) foot = '<button type="button" class="bg-btn is-primary" data-d="ext">' + (e.status === 'prototype' ? '打開原型' : e.id === 'workshop' ? '打開桌遊工坊' : '打開' + esc(e.name)) + '</button>';
    var dr = U.drawer(R, { title: '', label: e.name + '的詳細資料', body: body, foot: foot || null, felt: false });
    if (dr.foot) dr.foot.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-d]'); if (!b) return;
      dr.close('go');
      if (b.dataset.d === 'new') room.open(id);
      else u.go(e.href, b);
    });
  }

  // ───────── 角色 ─────────
  function person(id) {
    var p = cast.filter(function (c) { return c.id === id; })[0]; if (!p) return;
    var pe = u.persona(p), e = playables()[0];
    var body = '<div class="bgc-det-head">' + A().face(p, 72) + '<div><small>' + esc(p.occupation || '角色') + '</small><h3>' + esc(p.name) + '</h3>' + (pe ? '<span class="bg-tag" data-s="ai">' + esc(pe.zh) + '</span>' : '') + '</div></div>' +
      (pe ? '<p class="bg-body bgc-det-blurb">' + esc(pe.note) + '。</p>' : '') +
      '<p class="bgc-det-hint">遊戲人格是從角色的設定推導出來的，只影響在合法行動之間的偏好、想多深、反應快慢與說話；不影響骰子、發牌、起始資源，也看不到別人的私人資訊。</p><div id="bgc-prec"></div>';
    var dr = U.drawer(R, { title: '', label: p.name, body: body, foot: e ? '<button type="button" class="bg-btn is-primary" data-d="invite">邀 ' + esc(p.name) + ' 下' + esc(e.name) + '</button>' : null });
    A().hydrate(dr.body);
    if (!e) dr.body.insertAdjacentHTML('beforeend', '<p class="bgc-ref">' + U.tag('building') + ' 目前還沒有可以直接開桌的遊戲，牌桌接上之後就能邀請。</p>');
    if (S()) S().profiles.get(p.id).then(function (rec) {
      var box = dr.body.querySelector('#bgc-prec'); if (!box) return;
      box.innerHTML = rec && rec.total && rec.total.played ? '<ul class="bgc-summary"><li><span>對局</span><span>' + rec.total.played + ' 局・' + rec.total.wins + ' 勝 ' + rec.total.draws + ' 和 ' + rec.total.losses + ' 負</span></li>' + (bestGame(rec) ? '<li><span>擅長</span><span class="bgc-best">' + esc(bestGame(rec)) + '</span></li>' : '') + '</ul>' : '<p class="bgc-ref">還沒有和' + esc(p.name) + '下完的對局。</p>';
    });
    if (dr.foot) dr.foot.addEventListener('click', function (ev) { if (ev.target.closest('[data-d="invite"]')) { dr.close('go'); room.open(e.id, { invite: p.id }); } });
  }
  function bestGame(rec) {
    var best = null, bv = -1;
    Object.keys(rec.games || {}).forEach(function (gid) {
      var g = rec.games[gid]; if (!g.played) return;
      var v = g.wins * 10 + g.wins / g.played; if (v > bv) { bv = v; best = gid; }
    });
    if (!best || !rec.games[best].wins) return '';
    var e = BG.catalog.get(best);
    return (e ? e.name : best) + '（' + rec.games[best].wins + ' 勝 / ' + rec.games[best].played + ' 局）';
  }

  // ═════════════ 房間 ═════════════
  var roomFilter = 'all', roomQuery = '';
  function renderRooms() {
    var el = M.rooms;
    if (!el.querySelector('.bgc-page-head')) {
      el.innerHTML = '<div class="bgc-page-head"><h1>房間</h1><p>草稿、下到一半的、暫停的、已經下完的對局。每一步都會自動存檔。</p></div>' +
        '<div class="bgc-search">' + icon('search') + '<input class="bg-input" type="search" id="bgc-q" placeholder="找遊戲或角色" aria-label="搜尋房間" autocomplete="off"></div>' +
        '<div class="bg-seg bgc-filter wk-cap-soft" data-wk-capsule="bgc-filter" role="tablist" aria-label="篩選房間">' + [['all', '全部'], ['live', '進行中'], ['PAUSED', '暫停'], ['COMPLETED', '已完成'], ['DRAFT', '草稿']].map(function (f) {
          return '<button type="button" class="bg-seg-tab" role="tab" data-f="' + f[0] + '" aria-selected="' + (f[0] === roomFilter) + '">' + f[1] + '</button>';
        }).join('') + '</div><div id="bgc-room-list"></div><p class="bgc-store-note" id="bgc-store-note"></p>';
      el.querySelector('#bgc-q').addEventListener('input', function (e) { roomQuery = e.target.value.trim(); listRooms(); });
      el.querySelector('.bgc-filter').addEventListener('click', function (e) {
        var b = e.target.closest('[data-f]'); if (!b) return; roomFilter = b.dataset.f;
        Array.prototype.forEach.call(el.querySelectorAll('[data-f]'), function (x) { x.setAttribute('aria-selected', String(x === b)); });
        listRooms();
      });
    }
    listRooms();
  }
  function listRooms() {
    var box = $('#bgc-room-list'); if (!box) return;
    if (!box.firstChild) box.innerHTML = U.state({ kind: 'loading', title: '正在翻存檔' });
    matchRows(true).then(function (ms) {
      var rows = ms.filter(function (m) { return m.status !== 'CANCELLED' || roomFilter === 'all'; }).map(toRow), d = draftRow();
      if (d) rows.push(d);
      rows = rows.concat(externalSaves().map(function (x) { x.status = 'EXTERNAL'; return x; }));
      rows.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
      var all = rows.length;
      rows = rows.filter(function (r) {
        if (roomFilter === 'live' && !(r.status === 'RUNNING' || r.status === 'EXTERNAL')) return false;
        if (roomFilter !== 'all' && roomFilter !== 'live' && r.status !== roomFilter) return false;
        if (!roomQuery) return true;
        var hay = [r.title, r.sub || ''].concat(r.m ? (r.m.seats || []).map(function (s) { return s.name; }) : []).join(' ');
        return hay.toLowerCase().indexOf(roomQuery.toLowerCase()) >= 0;
      });
      if (!all) box.innerHTML = U.state({ kind: 'empty', title: '還沒有任何房間', text: '從遊戲庫挑一款可以玩的遊戲，邀角色入座，就會在這裡留下一間房。', action: playables().length ? '去開一桌' : '', actionId: 'tab-games' });
      else if (!rows.length) box.innerHTML = U.state({ kind: 'empty', title: '沒有符合的房間', text: roomQuery ? '換個關鍵字，或清除篩選。' : '這個分類現在是空的。', art: 'empty' });
      else box.innerHTML = '<ul class="bg-list bgc-rows">' + rows.map(rowHTML).join('') + '</ul>';
      if (A()) A().hydrate(box);
    }, function () { box.innerHTML = U.state({ kind: 'error', title: '存檔讀不出來', text: '這台裝置的儲存空間可能被擋住了。', action: '重試', actionId: 'retry-rooms' }); });
    var note = $('#bgc-store-note');
    if (note && S()) S().open().then(function (r) { note.textContent = r.mode === 'memory' ? '這台裝置不能長期存資料（可能是無痕模式）：這次的房間關掉就沒了。' : '房間存在這台裝置上。公開房間與真人聯機：籌備中。'; });
  }

  // ═════════════ 工坊分頁 ═════════════
  function renderWorkshop() {
    var tpl = BG.games.list().filter(function (g) { return g.source === 'project' && !(g.extra && g.extra.archived); });
    var tplOnly = tpl.filter(function (g) { return !isVersion(g.manifest.id); }), vers = tpl.filter(function (g) { return isVersion(g.manifest.id); });
    var ok = function () { return '<span class="bgc-ok">' + icon('check') + '可以用</span>'; };
    var items = [
      ['企劃與模板', tplOnly.length ? '從模板「' + tplOnly.map(function (g) { return g.manifest.name; }).join('、') + '」複製、新增空白企劃、匯出匯入' : '模板還沒載入', tplOnly.length ? ok() : U.tag('planned')],
      ['3D 棋盤', '環形道路、8 種地塊（其餘 7 種尚未接入）、建築成長、日夜與天氣預覽', ok()],
      ['卡牌編輯', '14 個欄位、三種材質（其餘研究中）、即時反光預覽', ok()],
      ['規則節點', '積木與節點圖兩種檢視，十二個家族，錯誤標在節點上', ok()],
      ['測試室', '固定種子、一步一步看、AI 批次對局報告、開 3D 牌桌試玩', ok()],
      ['凍結版本到俱樂部', vers.length ? '櫃子裡有 ' + vers.length + ' 款你凍結的版本：' + vers.map(function (g) { return g.manifest.name; }).join('、') : '在工坊按「凍結」之後，那個版本會出現在遊戲庫，可以直接開桌', ok()],
      ['新增地塊、其他棋盤形狀、上傳卡圖', '目前只能編輯環形棋盤的既有地塊', U.tag('research')],
      ['雲端與分享', '目前企劃只存在這台裝置，可以匯出檔案備份', U.tag('planned')]
    ];
    M.workshop.innerHTML = '<div class="bgc-page-head"><h1>桌遊工坊</h1><p>設計自己的棋盤、卡牌與規則。工坊就在俱樂部裡打開，返回鍵回到這裡。</p></div><div style="margin-top:18px">' + blueprint() + '</div>' +
      '<div class="bg-sect"><h2 class="bg-h2">目前的進度</h2><span class="bg-small" id="bgc-prj"></span></div><ul class="bg-list bgc-ws-list">' +
      items.map(function (x) { return '<li><div class="bg-row-main"><b>' + esc(x[0]) + '</b><span>' + esc(x[1]) + '</span></div>' + x[2] + '</li>'; }).join('') + '</ul>';
    if (S()) S().projects.list().then(function (l) { var el = $('#bgc-prj'); if (el) el.textContent = '這台裝置上有 ' + (l || []).length + ' 份企劃'; });
  }

  // ═════════════ 工坊（併進俱樂部：在這一頁裡打開，不換頁）═════════════
  // 畫面與腳本都從 BoardWorkshop.html 讀（同一份，不另外抄一份）；工坊的返回鍵送 bgw:exit 事件，關掉這一層回到「工坊」分頁。
  var wsLayer = null, wsLoading = null;
  function addCss(href) { if (document.querySelector('link[href="' + href + '"]')) return; var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l); }
  function addJs(src) { return new Promise(function (res, rej) { if (document.querySelector('script[src="' + src + '"]')) return res(); var s = document.createElement('script'); s.src = src; s.onload = function () { res(); }; s.onerror = function () { rej(new Error(src)); }; document.body.appendChild(s); }); }
  function closeWorkshop() { if (!wsLayer) return; wsLayer.hidden = true; doc.documentElement.classList.remove('bgc-ws-open'); R.removeAttribute('aria-hidden'); if (current === 'workshop') renderWorkshop(); }
  function openWorkshop() {
    if (wsLayer) { wsLayer.hidden = false; doc.documentElement.classList.add('bgc-ws-open'); R.setAttribute('aria-hidden', 'true'); return Promise.resolve(); }
    if (wsLoading) return wsLoading;
    var host = R.parentNode || doc.body;
    wsLoading = fetch('BoardWorkshop.html').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).then(function (t) {
      var doc = new DOMParser().parseFromString(t, 'text/html'), src = doc.getElementById('bgw');
      if (!src) throw new Error('no #bgw');
      addCss('bgw.css');
      if (document.documentElement.classList.contains('wk')) addCss('skin/BoardWorkshop.css');
      var el = document.createElement('div');
      el.id = 'bgw'; el.className = src.className + ' bgc-ws-layer'; el.setAttribute('data-embed', '1');
      el.innerHTML = src.innerHTML;
      var back = el.querySelector('[data-a="exit"]'); if (back) back.setAttribute('aria-label', '回到桌遊俱樂部');
      host.appendChild(el);
      el.addEventListener('bgw:exit', closeWorkshop);
      var list = [].slice.call(doc.querySelectorAll('script[src]')).map(function (s) { return s.getAttribute('src'); }).filter(function (s) { return /^bgw-/.test(s); });
      return list.reduce(function (p, s) { return p.then(function () { return addJs(s); }); }, Promise.resolve()).then(function () {
        root.BGWorkshop.boot(el);
        wsLayer = el; doc.documentElement.classList.add('bgc-ws-open'); R.setAttribute('aria-hidden', 'true');
      });
    }).catch(function (e) {
      wsLoading = null;
      console.warn('[bgc] workshop', e);
      U.toast(R, '工坊沒有在這裡打開，改用獨立頁面'); u.go('BoardWorkshop.html');
    });
    return wsLoading;
  }

  // ═════════════ 成就 ═════════════
  function renderTrophy() {
    var el = M.trophy;
    el.innerHTML = '<div class="bgc-page-head"><h1>成就</h1><p>只記真的下完、而且用種子重跑驗證過的對局；認輸、中途離開的不算。</p></div><div id="bgc-tro">' + U.state({ kind: 'loading', title: '正在算戰績' }) + '</div>';
    if (!S()) { $('#bgc-tro').innerHTML = U.state({ kind: 'error', title: '戰績讀不出來', text: '儲存層沒有載入。' }); return; }
    S().profiles.list().then(function (list) {
      list = list || [];
      var me = list.filter(function (p) { return p.id === 'user'; })[0], others = list.filter(function (p) { return p.id !== 'user' && p.total && p.total.played; });
      var box = $('#bgc-tro'); if (!box) return;
      if (!(me && me.total.played) && !others.length) {
        box.innerHTML = '<div class="bgc-trophy-empty"><div class="bgc-shelf-empty" aria-hidden="true"><i class="bgc-ghost"></i><i class="bgc-ghost"></i><i class="bgc-ghost"></i></div>' +
          U.state({ kind: 'empty', art: false, title: '獎盃櫃還是空的', text: '下完第一局，結果驗證過之後，戰績、每位角色的對局紀錄與擅長的遊戲會擺在這裡。', action: playables().length ? '去開一桌' : '', actionId: 'tab-games' }) + '</div>';
        return;
      }
      var h = '';
      if (me && me.total.played) {
        var t = me.total, pct = function (n) { return (n / t.played * 100).toFixed(1) + '%'; };
        h += '<div class="bg-plate bgc-record"><div class="bgc-record-big"><div><b>' + t.played + '</b><span>局</span></div><div class="is-win"><b>' + t.wins + '</b><span>勝</span></div><div><b>' + t.draws + '</b><span>和</span></div><div><b>' + t.losses + '</b><span>負</span></div></div>' +
          '<div class="bgc-record-bar" aria-hidden="true"><i class="w" style="width:' + pct(t.wins) + '"></i><i class="d" style="width:' + pct(t.draws) + '"></i><i class="l" style="width:' + pct(t.losses) + '"></i></div>' +
          '<div class="bgc-record-legend"><span class="w">勝</span><span class="d">和</span><span class="l">負</span></div>' +
          (bestGame(me) ? '<p class="bgc-ref">你最常贏的：<span class="bgc-best">' + esc(bestGame(me)) + '</span></p>' : '') + '</div>';
        var games = Object.keys(me.games || {});
        if (games.length) h += '<div class="bg-sect"><h2 class="bg-h2">每款遊戲</h2></div><ul class="bg-list">' + games.map(function (gid) {
          var g = me.games[gid], e = BG.catalog.get(gid);
          return '<li><span class="bgc-row-ic">' + ART.object(e ? e.category : 'workshop') + '</span><div class="bg-row-main"><b>' + esc(e ? e.name : gid) + '</b><span>' + g.played + ' 局・' + g.wins + ' 勝 ' + g.draws + ' 和 ' + g.losses + ' 負</span></div></li>';
        }).join('') + '</ul>';
      }
      if (!(me && me.total.played)) h += '<div class="bg-notice" style="margin-top:18px"><div class="bg-notice-main"><b>你還沒有親自下完的對局</b><span>下面是你在旁邊觀戰時，角色們自己下出來的戰績。</span></div></div>';
      if (others.length) {
        others.sort(function (a, b) { return b.total.played - a.total.played; });
        h += '<div class="bg-sect"><h2 class="bg-h2">角色們的戰績</h2></div><ul class="bg-list">' + others.map(function (p) {
          var person = cast.filter(function (c) { return c.id === p.id; })[0] || { name: p.name || p.id }, b = bestGame(p);
          return '<li>' + (A() ? A().face(person, 40) : '') + '<div class="bg-row-main"><b>' + esc(person.name) + '</b><span>' + p.total.played + ' 局・' + p.total.wins + ' 勝 ' + p.total.draws + ' 和 ' + p.total.losses + ' 負' + (b ? '・擅長 ' + esc(b) : '') + '</span></div></li>';
        }).join('') + '</ul>';
      }
      box.innerHTML = h;
      if (A()) A().hydrate(box);
    });
  }

  // ═════════════ 事件 ═════════════
  R.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-a]'); if (!b || !R.contains(b) || b.closest('.bgc-layer') || b.closest('.bg-layer')) return;
    var a = b.getAttribute('data-a');
    if (a === 'cat') return showCat(b.getAttribute('data-cat'));
    if (a === 'detail') return detail(b.getAttribute('data-id'));
    if (a === 'new-room') return room.open(b.getAttribute('data-id'), { invite: b.getAttribute('data-invite') || null });
    if (a === 'person') return person(b.getAttribute('data-id'));
    if (a === 'ext') { if (/BoardWorkshop\.html/.test(b.getAttribute('data-href') || '')) return openWorkshop(); return u.go(b.getAttribute('data-href'), b); }
    if (a === 'workshop' || a === 'open-workshop') return openWorkshop();
    if (a === 'ai-note') { aiNote(); return; }
    if (a === 'ai-setup') { if (!(A() && A().setup())) U.toast(R, '請從 WARMTH 裡打開這一頁，才能設定 AI。'); return; }
    if (a === 'tab') return page.tab(b.getAttribute('data-tab'));
    if (a === 'tab-games') return page.tab('games');
    if (a === 'resume') return room.resume(b.getAttribute('data-id'), b.getAttribute('data-game'));
    if (a === 'replay') return room.replay(b.getAttribute('data-id'));
    if (a === 'draft') { var d = room.draft(); if (d) room.open(d.gameId, { draft: d }); return; }
    if (a === 'retry-rooms') return listRooms();
    if (a === 'del-draft') { U.confirm(R, { title: '刪除這份草稿？', text: '還沒開始的房間設定會被清掉。', ok: '刪除', danger: true }).then(function (ok) { if (ok) { room.clearDraft(); U.toast(R, '草稿已刪除'); } }); return; }
    if (a === 'del-match') {
      var id = b.getAttribute('data-id');
      U.confirm(R, { title: '刪除這一局？', text: '存檔與重播都會一起刪掉；已經記進成就的戰績不會改。', ok: '刪除', danger: true }).then(function (ok) {
        if (!ok || !S()) return;
        S().matches.remove(id).then(function () { U.toast(R, '已刪除'); refresh(); });
      });
    }
  });
  function showCat(id) {
    var sec = $('#bgc-cat-' + id), sc = $('#bgc-scroll'); if (!sec || !sc) return;
    var item = R.querySelector('.bgc-item[data-cat="' + id + '"]'); if (item) { item.classList.add('is-hot'); setTimeout(function () { item.classList.remove('is-hot'); }, 500); }
    var s = (R.getBoundingClientRect().width / R.offsetWidth) || 1;
    var top = sc.scrollTop + (sec.getBoundingClientRect().top - sc.getBoundingClientRect().top) / s - 8;
    sc.scrollTo({ top: top, behavior: U.reduced() ? 'auto' : 'smooth' });
    sec.classList.remove('is-flash'); void sec.offsetWidth; sec.classList.add('is-flash');
    var first = sec.querySelector('.bgc-game'); if (first) setTimeout(function () { try { first.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, U.reduced() ? 0 : 420);
  }

  function refresh(why) {
    if (current === 'games') { if (why === 'catalog') renderHome(); else { renderRecent(); renderFeature(); } }
    if (current === 'rooms') listRooms();
    if (current === 'trophy') renderTrophy();
    if (current === 'workshop') renderWorkshop();
  }
  function onTab(id) {
    current = id;
    if (id === 'games') { if (!M.games.querySelector('.bgc-home')) renderHome(); else refresh(); }
    else if (id === 'rooms') renderRooms();
    else if (id === 'workshop') renderWorkshop();
    else if (id === 'trophy') renderTrophy();
  }

  // ═════════════ 開機 ═════════════
  Array.prototype.forEach.call(R.querySelectorAll('[data-icon]'), function (el) { el.insertAdjacentHTML('afterbegin', icon(el.getAttribute('data-icon'))); el.removeAttribute('data-icon'); });
  M.games.innerHTML = U.state({ kind: 'loading', title: '正在打開遊戲室' });
  var page = U.page(R, {
    storeKey: 'warmth.boardgame.club.tab', initial: (location.hash || '').replace('#', '') || undefined,
    onTab: function (id) { if (booted) onTab(id); else current = id; },
    onBack: function () { if (wsLayer && !wsLayer.hidden) { var bk = wsLayer.querySelector('[data-a="exit"]'); if (bk) bk.click(); else closeWorkshop(); return true; } return false; },
    onBack: function () { return room.back(); },
    onPark: function () { R.classList.add('is-parked'); room.park(); },
    onUnpark: function () {
      R.classList.remove('is-parked'); room.unpark();
      // 從工坊回來：可能多了凍結的版本、企劃數也變了
      syncVersions().then(function () { if (booted && !room.isPlaying()) refresh(); });
    }
  });
  var booted = false, rr = 0;
  function later() { clearTimeout(rr); rr = setTimeout(function () { if (booted) refresh('catalog'); }, 60); }
  BG.on('games:change', later); BG.on('catalog:change', later);
  // 工坊凍結了新版本：工坊頁用 BroadcastChannel 通知；外殼沒有停放俱樂部時（工坊疊在上面）也收得到。回到前景時再保險查一次。
  function resync() { syncVersions(); }   // 新登錄的版本會發 games:change → 上面的 later() 重畫
  try { if (root.BroadcastChannel) { var bc = new root.BroadcastChannel('warmth-boardgame'); bc.onmessage = function (e) { if (e && e.data && e.data.type === 'version:published') resync(); }; } } catch (e) { /* 略過 */ }
  doc.addEventListener('wos:shown', resync);
  doc.addEventListener('visibilitychange', function () { if (!doc.hidden) resync(); });
  room.onChange(function (why) { if (booted && !room.isPlaying()) refresh(why); });
  root.addEventListener('storage', function (e) { if (e && /^(warmth\.werewolf\.live|tycoon-save|tycoon-v3)$/.test(e.key || '')) refresh(); });

  var castP = A() && A().cast ? A().cast().catch(function () { return []; }) : Promise.resolve([]);
  var detP = A() && A().detect ? A().detect().catch(function () { return null; }) : Promise.resolve(null);
  Promise.all([BG.ready(), castP, BG.ready().then(syncVersions)]).then(function (r) {
    cast = r[1] || [];
    booted = true;
    onTab(page.current() || 'games');
  }, function (e) {
    M.games.innerHTML = U.state({ kind: 'error', title: '遊戲室打不開', text: (e && e.message) || '載入失敗', action: '重新整理', actionId: 'reload' });
  });
  detP.then(function () { renderNotice(); });
  if (A() && A().watch) A().watch(function () { renderNotice(); });
  R.addEventListener('click', function (e) { if (e.target.closest('[data-a="reload"]')) location.reload(); });

  CLUB.app = { refresh: function () { refresh('catalog'); }, detail: detail, tab: function (id) { return page.tab(id); }, showCat: showCat };
})(window);
