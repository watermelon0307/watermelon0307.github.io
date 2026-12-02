/* 餘溫・桌遊工坊 — 測試室（os/bgw-test.js）
 * 用「現在的企劃」開一局：選種子、席位（真人／AI 與難度）、一步一步或連續播放、切換「以哪一席的視角看」（隱藏資訊照可見性）、
 * 事件紀錄（收據紙）、這一步觸發了哪些規則。批次 AI 對戰（例如 50 局）在 Worker 裡一局一局跑、可以取消 → 報告：
 * 平均回合數、各席勝率、最常觸發的規則、從沒觸發的規則、出錯的規則與位置（點了跳到那個節點）。報告存進 BGStore.reports。
 * 測試室是主持端（ARCH：god 視角只有重播與測試室看得到）；切到某一席時，畫面只用那一席的 port.observe() 與它看得到的事件。
 * 「開桌試玩」：有 window.BGTable.attachProject（3D 牌桌）就用；沒有就留在這裡用 2D 地圖，老實寫「3D 牌桌製作中」。
 */
(function (root) {
  'use strict';
  var W = root.BGWorkshop, U = root.BGUI, N = root.BGNodes;
  var esc = U.esc, icon = U.icon, col = U.color;

  var X = W.tabs.test = { keepScroll: true };
  var app, el, table = null, lab = null, labErr = null, viewer = 'god', playing = false, speed = 1, timer = 0, lastFired = [], lastSeat = null, cfg = null, batch = null, report = null, parked = false, worker = null;
  var COLORS = ['#C96A5A', '#C9AE7C', '#8FA487', '#6E7FA8'];
  try { speed = (root.BGStore && root.BGStore.prefs.get('workshop.speed', 1)) || 1; } catch (e) { /* 略過 */ }

  X.mount = function (m, a) {
    app = a; el = m;
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    app.on('open', function () { stop(); lab = null; labErr = null; cfg = null; report = null; cancelBatch(); });
    app.on('change', function () { if (lab) lab.stale = true; });
  };
  X.show = function () { render(); };
  X.hide = function () { stop(); };
  X.park = function () { parked = true; stop(); if (table) try { table.ses.park(); } catch (e) { /* 略過 */ } };
  X.unpark = function () { parked = false; if (table) try { table.ses.unpark(); } catch (e) { /* 略過 */ } };
  X.back = function () { if (table) { table.close(); return true; } return false; };
  X.reset = function () { stop(); lab = null; cfg = null; report = null; };
  X.update = function (reason) { if (reason === 'validate') { paintHead(); return; } paintHead(); };

  function project() { return app.project(); }
  function defaults() {
    var p = project(), n = Math.min(Math.max(2, p.seats.min), p.seats.max);
    return { seed: 20261201, seats: Array.apply(null, Array(n)).map(function (x, i) { return { controller: i === 0 ? 'human' : 'bot', difficulty: 'normal' }; }) };
  }
  function seatName(sid) { var i = +String(sid).slice(1) - 1, d = (project().seats.list || [])[i]; return d ? d.name : sid; }
  function seatColor(sid) { var i = +String(sid).slice(1) - 1, d = (project().seats.list || [])[i]; return (d && d.color) || COLORS[i % 4]; }

  // ═════════════════════════════ 畫面 ═════════════════════════════
  function render() {
    var p = project();
    if (!p) { el.innerHTML = U.state({ kind: 'empty', title: '先打開一份企劃', text: '測試室用你現在的企劃開一局。回到「企劃」從模板複製一份。', action: '去企劃', actionId: 'go-project' }); return; }
    cfg = cfg || defaults();
    el.innerHTML = '<div class="bgw-test"><header class="bgw-rhead"><div><h1 class="bgw-rtitle">測試室</h1><p class="bg-small" id="bgw-tver"></p></div></header>' +
      '<div id="bgw-thead"></div>' +
      '<section class="bgw-tsetup bg-plate" aria-label="這一局的設定">' + setupHtml() + '</section>' +
      '<div id="bgw-tplay"></div>' +
      '<section class="bgw-batch" aria-label="批次 AI 對戰"><div class="bg-sect"><h2 class="bg-h2">批次 AI 對戰</h2><span class="bg-small">看平衡、找出錯的規則</span></div><div id="bgw-batch"></div></section></div>';
    paintHead(); paintPlay(); paintBatch();
    if (!report && app.rec && root.BGStore) root.BGStore.reports.list(app.rec.id).then(function (l) { if (!report && l && l.length) { report = l.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); })[0]; report._saved = true; paintBatch(); } });
  }
  function paintHead() {
    var box = el && el.querySelector('#bgw-thead'), ver = el && el.querySelector('#bgw-tver'); if (!box) return;
    var v = app.validation;
    if (ver) ver.textContent = '用現在的企劃（還沒凍結的修改也算）。規則雜湊 ' + root.BGEngine.hashOf(project()).slice(0, 8);
    box.innerHTML = v && v.errors.length ? '<button type="button" class="bgw-rerr" data-a="fix">' + icon('warn') + '<span>還有 ' + v.errors.length + ' 個錯誤，修好才能開局。點這裡看第一個：' + esc(v.errors[0].msg) + '</span>' + icon('chevron') + '</button>' :
      (lab && lab.stale ? '<p class="bgw-stale">' + icon('info') + '企劃在開局之後改過了：這一局還是照舊的規則跑。要用新規則，按「重新開始」。</p>' : '');
  }
  function setupHtml() {
    var p = project();
    var counts = []; for (var n = p.seats.min; n <= p.seats.max; n++) counts.push({ id: String(n), zh: n + ' 人' });
    return '<div class="bgw-tseed"><label class="bg-field"><span>種子<small>同一個種子＋同樣的行動＝同一局</small></span><input class="bg-input" id="bgw-seed" inputmode="numeric" value="' + esc(cfg.seed) + '" autocomplete="off"></label>' +
      '<button type="button" class="bg-ic" data-a="reseed" aria-label="換一個隨機種子">' + icon('dice') + '</button></div>' +
      '<div class="bg-field bgw-field"><span>人數</span>' + W.ui.chips('n', counts, String(cfg.seats.length)) + '</div>' +
      '<ul class="bgw-seats">' + cfg.seats.map(function (s, i) {
        var sid = 's' + (i + 1);
        return '<li><i class="bgw-sdot" style="background:' + col(seatColor(sid), '#C9AE7C') + '" aria-hidden="true"></i><b>' + esc(seatName(sid)) + '</b>' +
          '<div class="bgw-seg3" role="radiogroup" aria-label="第 ' + (i + 1) + ' 位由誰下"><button type="button" role="radio" class="bgw-chip' + (s.controller === 'human' ? ' is-on' : '') + '" aria-checked="' + (s.controller === 'human') + '" data-seat="' + i + '" data-c="human">真人</button><button type="button" role="radio" class="bgw-chip' + (s.controller !== 'human' ? ' is-on' : '') + '" aria-checked="' + (s.controller !== 'human') + '" data-seat="' + i + '" data-c="bot">AI</button></div>' +
          (s.controller !== 'human' ? '<select class="bg-input bgw-select bgw-diff" data-diff="' + i + '" aria-label="第 ' + (i + 1) + ' 位 AI 的難度">' + Object.keys(W.lab.DIFF).map(function (k) { return '<option value="' + k + '"' + (k === s.difficulty ? ' selected' : '') + '>' + W.lab.DIFF[k].zh + '</option>'; }).join('') + '</select>' : '<span class="bgw-seat-note">你來按</span>') + '</li>';
      }).join('') + '</ul>' +
      '<div class="bgw-tgo"><button type="button" class="bg-btn is-primary" data-a="start">' + icon('play') + (lab ? '重新開始' : '開始一局') + '</button><button type="button" class="bg-btn is-ghost" data-a="table">' + icon('board') + '開桌試玩</button></div>' +
      '<p class="bgw-hint">AI 席位照規則下（在合法行動裡挑），不需要模型；骰子、發牌都由引擎決定。</p>';
  }

  // ───────── 對局畫面 ─────────
  function obsFor(v) { var m = lab.match; return v === 'god' ? m.host.observe() : m.port(v === 'spectator' ? null : v).observe(); }
  function eventsFor(v) { var m = lab.match; return v === 'god' ? m.host.events(0) : m.eventsFor(v === 'spectator' ? 'spectator' : v, 0); }
  function paintPlay() {
    var box = el && el.querySelector('#bgw-tplay'); if (!box) return;
    if (labErr) { box.innerHTML = U.state({ kind: 'error', title: '這份企劃開不了局', text: labErr, action: '看錯誤在哪裡', actionId: 'fix' }); return; }
    if (!lab) { box.innerHTML = '<div class="bgw-tidle">' + U.state({ kind: 'empty', art: 'loading', title: '桌上還沒有對局', text: '設定好種子與席位，按「開始一局」。可以一步一步看規則怎麼觸發，也可以讓 AI 連續下完。' }) + '</div>'; return; }
    var p = lab.project, m = lab.match, o = obsFor(viewer), pub = o.public, cur = W.lab.current(lab), over = m.isOver();
    var seatsAll = lab.seats.map(function (s) { return s.seatId; });
    // 環形圖：擁有者、等級、棋子（公開資訊，每個視角都一樣）
    var st = {}, owners = {}, pcs = {};
    Object.keys(pub.tiles || {}).forEach(function (id) { var t = pub.tiles[id]; st[id] = { owner: t.owner, level: t.level, built: t.built }; });
    seatsAll.forEach(function (sid) { owners[sid] = seatColor(sid); });
    Object.keys(pub.pieces || {}).forEach(function (pid) { var pc = pub.pieces[pid]; (pcs[pc.tile] = pcs[pc.tile] || []).push(seatColor(pc.owner)); });
    var env = pub.env || {}, res = over ? m.result() : null;
    var status = over ? '對局結束・' + (res.winners.length ? res.winners.map(seatName).join('、') + ' 獲勝' : '平局') + '（' + esc(res.reason || '') + '）' : '第 ' + pub.round + ' 輪・輪到 ' + esc(seatName(cur)) + '・' + esc(((p.phases || []).filter(function (x) { return x.id === pub.phase; })[0] || {}).name || pub.phase || '') + (pub.pending ? '・等 ' + esc(seatName(pub.pending.seat)) + ' 選擇' : '');
    var center = '<div class="bgw-tcenter"><small>第 ' + pub.round + ' / ' + pub.maxRounds + ' 輪</small><b>' + esc(W.text.ENV_ZH[env.time] || env.time || '') + '・' + esc(W.text.ENV_ZH[env.weather] || env.weather || '') + '</b>' +
      (pub.dice && pub.dice.values ? '<span class="bgw-dice">' + pub.dice.values.map(function (d) { return '<i>' + d + '</i>'; }).join('') + '</span>' : pub.dice && pub.dice.length ? '<span class="bgw-dice">' + pub.dice.map(function (d) { return '<i>' + (d.value || d) + '</i>'; }).join('') + '</span>' : '') +
      ((pub.mods || []).length ? '<span class="bgw-mods">' + pub.mods.slice(0, 2).map(function (md) { return esc(W.text.node({ type: 'mod.add', params: { scope: md.scope, of: md.of ? { lit: md.of } : undefined, stat: md.stat, op: md.op, value: { lit: md.value }, until: md.until, n: md.left } }, p)); }).join('<br>') + '</span>' : '') + '</div>';
    var views = [['god', '主持（全部）'], ['spectator', '觀戰']].concat(seatsAll.map(function (s, i) { return [s, '第 ' + (i + 1) + ' 位：' + seatName(s)]; }));
    var h = '<section class="bgw-tplay" aria-label="對局">' +
      '<div class="bgw-tbar"><button type="button" class="bg-btn is-small" data-a="step"' + (over ? ' disabled' : '') + '>' + icon('chevron') + '下一步</button>' +
      '<button type="button" class="bg-btn is-small' + (playing ? ' is-primary' : '') + '" data-a="play" aria-pressed="' + playing + '"' + (over ? ' disabled' : '') + '>' + icon(playing ? 'pause' : 'play') + (playing ? '暫停' : '連續播放') + '</button>' +
      '<div class="bgw-speed" role="radiogroup" aria-label="播放速度">' + [1, 2, 4].map(function (sp) { return '<button type="button" role="radio" class="bgw-env-b' + (speed === sp ? ' is-on' : '') + '" aria-checked="' + (speed === sp) + '" data-speed="' + sp + '">' + sp + '×</button>'; }).join('') + '</div></div>' +
      '<p class="bgw-tstatus' + (over ? ' is-over' : '') + '" role="status">' + status + '</p>' +
      '<label class="bg-field bgw-tview"><span>以誰的視角看<small>手牌與私人資訊照可見性</small></span><select class="bg-input bgw-select" id="bgw-viewer">' + views.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === viewer ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select></label>' +
      W.ui.ring(p, { state: st, owners: owners, pieces: pcs, center: center, ownerName: seatName, label: '對局的 2D 地圖' }) +
      '<ul class="bgw-tseats">' + seatsAll.map(function (sid) { return seatHtml(p, o, sid, cur); }).join('') + '</ul>' +
      humanHtml(cur, over) +
      firedHtml() +
      '<div class="bg-sect"><h2 class="bg-h2">事件紀錄</h2><span class="bg-small">' + esc(views.filter(function (x) { return x[0] === viewer; })[0][1]) + '看得到的</span></div>' + logHtml() + '</section>';
    box.innerHTML = h;
  }
  function seatHtml(p, o, sid, cur) {
    var s = o.public.seats[sid] || {}, prim = (p.manifest && p.manifest.currency) || ((p.resources || [])[0] || {}).id;
    var resTxt = Object.keys(s.res || {}).map(function (k) { var r = (p.resources || []).filter(function (x) { return x.id === k; })[0]; return (r ? r.name : k) + ' <b class="bg-num">' + s.res[k] + '</b>'; }).join('・');
    var hand = '';
    var mine = o.private && o.private.zones ? o.private.zones : null, godSeat = o.private && o.private.seats && o.private.seats[sid];
    var cards = viewer === sid && mine ? mine.hand || mine[Object.keys(mine)[0]] : viewer === 'god' && godSeat && godSeat.zones ? godSeat.zones[Object.keys(godSeat.zones)[0]] : null;
    if (cards) hand = '<div class="bgw-hand">' + (cards.length ? cards.map(function (c) { var d = W.model.card(p, c.id); return '<span>' + esc(d ? W.model.nameOf(d.name) : c.id) + '</span>'; }).join('') : '<em>手牌是空的</em>') + '</div>';
    else if (s.hand) hand = '<div class="bgw-hand is-hidden"><em>手牌 ' + s.hand + ' 張（這個視角看不到）</em></div>';
    return '<li class="' + (sid === cur ? 'is-turn' : '') + (s.out ? ' is-out' : '') + '"><i class="bgw-sdot" style="background:' + col(seatColor(sid), '#C9AE7C') + '" aria-hidden="true"></i><div class="bg-row-main"><b>' + esc(seatName(sid)) + (sid === cur ? '<small>行動中</small>' : '') + (s.out ? '<small>出局</small>' : '') + '</b><span>' + resTxt + '・總資產 <b class="bg-num">' + (s.worth | 0) + '</b></span>' + hand + '</div></li>';
  }
  function humanHtml(cur, over) {
    if (over || !cur) return '';
    var s = lab.seats.filter(function (x) { return x.seatId === cur; })[0];
    if (!s || s.controller !== 'human') return '<p class="bgw-twait">' + icon('ai') + seatName(cur) + '（AI）的回合：按「下一步」或「連續播放」。</p>';
    var acts = lab.match.port(cur).legal().actions;
    return '<div class="bgw-human"><p><b>輪到你（' + esc(seatName(cur)) + '）</b>可以做的事：</p><div class="bgw-acts">' + acts.map(function (a) {
      return '<button type="button" class="bg-btn is-small' + (a.isDefault ? '' : ' is-ghost') + '" data-act="' + esc(a.legalActionId) + '">' + esc(a.label || a.legalActionId) + '</button>';
    }).join('') + '</div></div>';
  }
  function firedHtml() {
    if (!lastFired.length) return '';
    var p = lab.project;
    return '<div class="bgw-fired"><span>上一步觸發的規則' + (lastSeat ? '（' + esc(seatName(lastSeat)) + '）' : '') + '</span><div>' + lastFired.map(function (f) { var r = W.model.rule(p, f.id); return '<button type="button" class="bgw-fchip" data-rule="' + esc(f.id) + '">' + esc(r ? r.name : f.id) + (f.n > 1 ? ' ×' + f.n : '') + '</button>'; }).join('') + '</div></div>';
  }
  var VIS_ZH = function (v) { return v === 'public' ? '' : v === 'god' ? '只有主持' : Array.isArray(v) ? '只有 ' + v.map(function (x) { return seatName(String(x).replace('seat:', '')); }).join('、') : String(v).indexOf('seat:') === 0 ? '只有 ' + seatName(v.slice(5)) : v; };
  function evText(e, p) {
    var P = e.payload || {}, nm = lab.names = lab.names || W.text.names(p), t = function (id) { return nm.tiles[id] || id; };
    switch (e.type) {
      case 'MATCH_STARTED': return '對局開始（種子 ' + esc(lab.seed) + '）';
      case 'ROUND_STARTED': return '── 第 ' + P.round + ' 輪 ──';
      case 'TURN_STARTED': return '輪到 ' + (P.seats || []).map(seatName).join('、');
      case 'DICE_ROLLED': return seatName(P.seatId) + ' 擲出 ' + (P.dice || []).map(function (d) { return d.value; }).join('＋') + '＝' + P.sum;
      case 'PIECE_MOVED': return seatName(P.seatId) + (P.via === 'teleport' ? ' 傳送到「' : ' 走到「') + t(P.to) + '」';
      case 'RES_CHANGED': return seatName(P.seatId) + ' ' + (P.delta > 0 ? '+' : '') + P.delta + ' ' + (nm.resources[P.res] || P.res) + '（剩 ' + P.value + '）';
      case 'TILE_OWNER_CHANGED': return '「' + t(P.tileId) + '」' + (P.owner ? '歸 ' + seatName(P.owner) : '收回');
      case 'TILE_BUILT': return '「' + t(P.tileId) + '」蓋起建築（' + P.level + ' 級）';
      case 'TILE_LEVEL_CHANGED': return '「' + t(P.tileId) + '」' + P.from + ' → ' + P.to + ' 級';
      case 'TILE_REVEALED': return '「' + t(P.tileId) + '」揭露了';
      case 'ENV_CHANGED': return '全場的' + (W.text.ENV_ZH[P.key] || P.key) + '變成' + (W.text.ENV_ZH[P.value] || P.value);
      case 'MOD_ADDED': return '修正值：' + ((N.STATS.filter(function (s) { return s.id === P.stat; })[0] || {}).zh || P.stat) + (P.op === 'mul' ? ' ×' + P.value / 1000 : ' +' + P.value);
      case 'MOD_REMOVED': return '修正值「' + P.id + '」結束';
      case 'CARD_DRAWN': return seatName(P.seatId) + ' 抽了 ' + (P.n || 1) + ' 張' + (P.card ? '：' + (nm.cards[P.card.id] || '') : '');
      case 'CARD_SEEN': return seatName(P.seatId) + ' 拿到「' + (nm.cards[P.card && P.card.id] || '?') + '」';
      case 'CARD_PLAYED': return seatName(P.seatId) + ' 打出「' + (P.name || '') + '」';
      case 'CHOICE_REQUESTED': return '等 ' + seatName(P.seatId) + ' 選：' + (P.prompt || '');
      case 'CHOICE_MADE': return seatName(P.seatId) + ' 做了選擇';
      case 'PHASE_CHANGED': return '進入「' + (nm.phases[P.phase] || P.phase) + '」';
      case 'TURN_ENDED': return seatName(P.seatId) + ' 結束回合';
      case 'SEAT_OUT': return seatName(P.seatId) + ' 出局';
      case 'LOG': return P.text;
      case 'BANNER': return '「' + P.text + '」';
      case 'TIMER_SET': return '計時器「' + P.id + '」開始數 ' + P.left;
      case 'TIMER_FIRED': return '計時器「' + P.id + '」到了';
      case 'MATCH_COMPLETED': return '對局結束：' + ((P.winners || []).length ? P.winners.map(seatName).join('、') + ' 獲勝' : '平局');
      case 'SCORE_TABLE': return '計分表';
      default: return null;
    }
  }
  function logHtml() {
    var p = lab.project, evs = eventsFor(viewer).filter(function (e) { return ['ACTION_ACCEPTED', 'FX', 'SOUND', 'CAMERA', 'PIECE_SPAWNED', 'VAR_CHANGED', 'CARDS_MOVED', 'DECK_SHUFFLED'].indexOf(e.type) < 0; });
    var rows = evs.slice(-120).reverse().map(function (e) {
      var txt = evText(e, p); if (txt == null) return '';
      var vis = VIS_ZH(e.vis);
      return '<li' + (e.type === 'ROUND_STARTED' ? ' class="is-round"' : '') + '><em class="bg-num">' + e.seq + '</em><span>' + esc(txt) + '</span>' + (vis ? '<i>' + esc(vis) + '</i>' : '') + '</li>';
    }).join('');
    return '<ol class="bgw-tape" aria-label="事件紀錄（新的在上面）">' + (rows || '<li><span>還沒有事件</span></li>') + '</ol>';
  }

  // ───────── 開局、走一步、播放 ─────────
  function start() {
    stop();
    var p = project(); labErr = null; lastFired = []; lastSeat = null;
    app.revalidate(true);
    if (app.validation && app.validation.errors.length) { labErr = '還有 ' + app.validation.errors.length + ' 個錯誤：' + app.validation.errors[0].msg; lab = null; paintPlay(); return; }
    try { lab = W.lab.start(p, { seed: cfg.seed, seats: cfg.seats }); lab.seed = cfg.seed; }
    catch (e) { lab = null; labErr = (e && e.errors && e.errors[0] ? e.errors[0].msg : String(e && e.message || e)).slice(0, 200); }
    viewer = viewer === 'god' || viewer === 'spectator' ? viewer : 'god';
    paintHead(); paintPlay();
    var sb = el.querySelector('[data-a="start"]'); if (sb) sb.innerHTML = icon('play') + '重新開始';
    if (lab) autoAdvance(false);
  }
  /** 一直替 AI 走，直到輪到真人或結束（連續播放時才會一直走；平常只走一步） */
  function stepOnce(choice) {
    if (!lab) return null;
    var r = W.lab.step(lab, choice);
    if (r && r.fired) { lastFired = r.fired; lastSeat = r.seat; }
    if (r && r.result && !r.result.accepted) app.toast('被引擎拒絕：' + r.result.code + (r.result.detail ? '（' + String(r.result.detail).slice(0, 60) + '）' : ''), 'error');
    if (r && r.stuck) app.toast('輪到的席位沒有任何合法行動（規則卡住了）', 'error');
    return r;
  }
  function autoAdvance(force) {
    // 開局後若第一位是 AI，不自動走：讓使用者自己按
    if (force) paintPlay();
  }
  function stop() { playing = false; clearTimeout(timer); timer = 0; }
  function tick() {
    if (!playing || !lab || parked || app.tab !== 'test') { stop(); if (el) paintPlay(); return; }
    var r = stepOnce();
    paintPlay();
    if (!r || r.over || r.human || r.stuck || (r.result && !r.result.accepted)) { stop(); paintPlay(); if (r && r.human) app.toast('輪到你了（' + seatName(r.seat) + '）'); return; }
    timer = setTimeout(tick, U.reduced() ? 260 : [0, 520, 260, 90][speed] || 520);
  }

  // ───────── 批次 ─────────
  function paintBatch() {
    var box = el && el.querySelector('#bgw-batch'); if (!box) return;
    var p = project(), seatsOpt = []; for (var n = p.seats.min; n <= p.seats.max; n++) seatsOpt.push(n);
    var h = '<div class="bgw-bset"><div class="bg-field bgw-field"><span>局數</span>' + W.ui.chips('games', [{ id: '10', zh: '10 局' }, { id: '50', zh: '50 局' }, { id: '100', zh: '100 局' }], String((batch && batch.games) || X.games || 50)) + '</div>' +
      '<p class="bgw-hint">從種子 ' + esc(cfg ? cfg.seed : '') + ' 開始，' + seatsOpt.join('、') + ' 人局輪流；全部是 AI（普通）。在背景一局一局跑，畫面不會卡，可以隨時取消。</p>' +
      (batch && batch.running ? '<div class="bgw-prog" role="progressbar" aria-valuemin="0" aria-valuemax="' + batch.games + '" aria-valuenow="' + batch.done + '" aria-label="批次進度"><i style="transform:scaleX(' + (batch.done / batch.games).toFixed(3) + ')"></i></div><div class="bgw-bgo"><span class="bg-small">' + batch.done + ' / ' + batch.games + ' 局</span><button type="button" class="bg-btn is-small is-danger" data-a="cancel">取消</button></div>'
        : '<div class="bgw-bgo"><button type="button" class="bg-btn is-primary" data-a="batch">' + icon('ai') + '開始批次對戰</button></div>') + '</div>';
    if (report) h += reportHtml(report);
    box.innerHTML = h;
  }
  function reportHtml(r) {
    var s = r.stats, p = project();
    var rate = Object.keys(s.winRateBySeat).sort();
    var maxF = s.topRules.length ? s.topRules[0].fires : 1;
    return '<article class="bgw-report bg-paper" aria-label="測試報告"><header><span class="bgw-eyebrow-ink">測試報告' + (r.cancelled ? '・取消前' : '') + (r._saved ? '・已存' : '') + '</span><h3>' + s.finished + ' 局跑完' + (s.games > s.finished ? '・' + (s.games - s.finished) + ' 局沒跑完' : '') + '</h3>' +
      '<p>規則版本 ' + esc(r.rulesHash || '') + '・種子 ' + esc(r.seeds[0]) + '…' + esc(r.seeds[r.seeds.length - 1]) + '</p></header>' +
      '<dl class="bgw-rstats"><div><dt>平均回合數</dt><dd>' + s.avgRounds + '<small>輪（' + s.minRounds + '–' + s.maxRounds + '）</small></dd></div><div><dt>平均行動數</dt><dd>' + s.avgActions + '</dd></div><div><dt>平局</dt><dd>' + s.draws + '</dd></div><div><dt>被拒絕的行動</dt><dd>' + s.rejected + '</dd></div></dl>' +
      '<h4>各席勝率</h4><ul class="bgw-bars">' + (rate.length ? rate.map(function (k) { var v = s.winRateBySeat[k], parts = k.slice(1).split('/'); return '<li><span>第 ' + parts[0] + ' 位（' + parts[1] + ' 人局）</span><i><b style="transform:scaleX(' + (v / 100).toFixed(3) + ')"></b></i><em class="bg-num">' + v + '%</em></li>'; }).join('') : '<li><span>沒有完成的對局</span></li>') + '</ul>' +
      '<h4>最常觸發的規則</h4><ul class="bgw-bars is-rules">' + s.topRules.map(function (t) { return '<li><button type="button" data-rule="' + esc(t.id) + '">' + esc(t.name) + '</button><i><b style="transform:scaleX(' + (t.fires / maxF).toFixed(3) + ')"></b></i><em class="bg-num">' + t.fires + '</em></li>'; }).join('') + '</ul>' +
      '<h4>從沒觸發的規則</h4><p class="bgw-rnever">' + (s.neverFired.length ? s.neverFired.map(function (id) { var rr = W.model.rule(p, id); return '<button type="button" data-rule="' + esc(id) + '">' + esc(rr ? rr.name : id) + '</button>'; }).join('') : '沒有：每一條都至少觸發過一次。') + '</p>' +
      '<h4>出錯的規則與位置</h4>' + (r.failures.length ? '<ul class="bgw-fails">' + r.failures.slice(0, 8).map(function (f) {
        var at = String(f.path || '').split('/'), rr = at[0] && W.model.rule(p, at[0]);
        return '<li><div><b>' + esc(f.limit || '') + '</b>' + esc(f.message) + '<small>種子 ' + esc(f.seed) + '・第 ' + esc(f.at) + ' 筆' + (rr ? '・規則「' + esc(rr.name) + '」' + (at[1] ? ' 節點 ' + esc(at[1]) : '') : '') + '</small></div>' +
          (rr ? '<button type="button" class="bg-btn is-small" data-jump="' + esc(f.path) + '">看節點</button>' : '') + '<button type="button" class="bg-btn is-small is-ghost" data-repro="' + esc(f.seed) + '">用這個種子重現</button></li>';
      }).join('') + '</ul>' : '<p class="bgw-rok">沒有：每一局都照規則跑完。</p>') + '</article>';
  }
  function runBatch() {
    var p = project();
    app.revalidate(true);
    if (app.validation && app.validation.errors.length) { app.toast('還有錯誤，修好才能批次對戰。', 'error'); return; }
    cancelBatch();
    var games = X.games || 50, seed = +cfg.seed || 1, seatsN = []; for (var n = p.seats.min; n <= p.seats.max; n++) seatsN.push(n);
    var snap = JSON.parse(JSON.stringify(p)), reps = [], my = batch = { games: games, done: 0, running: true };
    var finish = function (cancelled) {
      if (batch !== my) return;
      my.running = false;
      report = W.lab.merge(reps, { rules: snap.rules, projectId: app.rec && app.rec.id, cancelled: cancelled });
      report.createdAt = Date.now();
      paintBatch();
      if (reps.length && root.BGStore) root.BGStore.reports.add(report).then(function (sv) { if (sv && report && report.seeds[0] === sv.seeds[0]) { report._saved = true; report.id = sv.id; paintBatch(); } });
      app.toast(cancelled ? '取消了：報告只算已經跑完的 ' + reps.length + ' 局' : '批次對戰完成：' + reps.length + ' 局');
    };
    var progress = function (rep) { reps.push(rep); my.done = reps.length; if (reps.length % 5 === 0 || reps.length === games) { report = W.lab.merge(reps, { rules: snap.rules, projectId: app.rec && app.rec.id }); } paintBatch(); };
    my.cancel = function () { if (worker) { worker.terminate(); worker = null; } clearTimeout(my.t); finish(true); };
    var useWorker = typeof root.Worker === 'function';
    if (useWorker) {
      try {
        worker = new Worker('bgw-worker.js');
        worker.onmessage = function (e) {
          var m = e.data || {};
          if (m.type === 'one') progress(m.rep);
          else if (m.type === 'done') { worker.terminate(); worker = null; finish(false); }
          else if (m.type === 'error') { worker.terminate(); worker = null; app.toast('批次對戰出錯：' + m.message, 'error'); finish(true); }
        };
        worker.onerror = function (ev) { ev.preventDefault(); if (worker) { worker.terminate(); worker = null; } useWorker = false; reps = []; my.done = 0; chunk(0); };
        worker.postMessage({ project: snap, games: games, seed: seed, seats: seatsN });
      } catch (e) { worker = null; useWorker = false; }
    }
    // 沒有 Worker：主執行緒每次只跑一局，中間讓畫面喘口氣
    function chunk(i) {
      if (batch !== my || !my.running) return;
      if (i >= games) { finish(false); return; }
      try { progress(W.lab.batchOne(snap, seed + i, seatsN[i % seatsN.length])); } catch (e) { app.toast('批次對戰出錯：' + e.message, 'error'); finish(true); return; }
      my.t = setTimeout(function () { chunk(i + 1); }, 16);
    }
    if (!useWorker) chunk(0);
    paintBatch();
  }
  function cancelBatch() { if (batch && batch.running && batch.cancel) batch.cancel(); }

  // ───────── 開桌試玩 ─────────
  function openTable() {
    var p = project();
    app.revalidate(true);
    if (app.validation && app.validation.errors.length) { app.toast('還有錯誤，修好才能開桌。', 'error'); return; }
    var T = root.BGTable;
    if (T && typeof T.attachProject === 'function' && root.BGPlay && root.BGRules && root.BG) {
      try {
        // 每一個版本的企劃一個 id（改過規則就是新的一款），所以牌桌永遠照現在的規則跑
        var gid = W.model.gameIdFor(app.rec ? app.rec.id : 'draft', 0) + '-' + root.BGEngine.hashOf(p).slice(0, 8);
        if (!root.BG.games.get(gid)) root.BGRules.register(W.model.asGame(p, gid, p.manifest.name + '（試玩）'));
        if (!T.attachProject(gid) && !(root.BG.games.get(gid) || {}).mountTable) throw new Error('牌桌接不上這份企劃');
        var layer = document.createElement('div'); layer.className = 'bgw-tablelayer'; app.root.appendChild(layer);
        var n = cfg.seats.length, seats = cfg.seats.map(function (s, i) { return { seatId: 's' + (i + 1), name: i === 0 ? '你' : seatName('s' + (i + 1)), controller: i === 0 ? 'human' : 'bot', ownerId: 'user', difficulty: s.difficulty || 'normal' }; });
        // 種子用跟測試室同一個型別（數字）：同一個「種子 20261201」在兩邊是同一局；ephemeral＝試玩不寫進存檔
        var ses = root.BGPlay.start(layer, { gameId: gid, seats: seats.slice(0, n), humanSeat: 's1', mode: 'practice', seed: cfg.seed, ephemeral: true, title: p.manifest.name + '（試玩）' });
        // 試玩不留存檔：離開時把這一局從對局清單拿掉（不然俱樂部的房間會出現一局續不了的草稿遊戲）
        table = { ses: ses, layer: layer, close: function () { var mid = ses.matchId; try { ses.dispose(); } catch (e) { /* 略過 */ } layer.remove(); table = null; if (mid && root.BGStore) root.BGStore.matches.remove(mid); } };
        ses.on('exit', function () { if (table) table.close(); });
        return;
      } catch (e) { app.toast('3D 牌桌開不起來：' + String(e.message || e).slice(0, 80) + '。先用下面的 2D 地圖試玩。', 'error'); }
    }
    var d = U.drawer(app.root, { title: '開桌試玩', body: '<div class="bg-notice">' + icon('board') + '<div class="bg-notice-main"><b>3D 牌桌製作中</b><span>這份企劃專用的 3D 牌桌還在做。現在先在測試室用 2D 地圖試玩：第 1 位由你來按，其他席位是 AI；規則、骰子、勝負都和正式對局一樣由引擎決定。</span></div></div>',
      foot: '<button type="button" class="bg-btn is-ghost" data-close>先不要</button><button type="button" class="bg-btn is-primary" id="bgw-t2d">用 2D 地圖試玩</button>' });
    d.foot.querySelector('#bgw-t2d').addEventListener('click', function () {
      d.close();
      cfg.seats.forEach(function (s, i) { s.controller = i === 0 ? 'human' : 'bot'; });
      viewer = 's1';
      var su = el.querySelector('.bgw-tsetup'); if (su) su.innerHTML = setupHtml();
      start(); viewer = 's1'; paintPlay();
      var pl = el.querySelector('#bgw-tplay'); if (pl) pl.scrollIntoView({ block: 'start', behavior: U.reduced() ? 'auto' : 'smooth' });
    });
  }

  // ═════════════════════════════ 事件 ═════════════════════════════
  function onClick(e) {
    var b = e.target.closest('button'); if (!b || !el.contains(b)) return;
    var a = b.getAttribute('data-a');
    if (a === 'go-project') { app.page.tab('project'); return; }
    if (a === 'fix') { var v = app.validation; if (v && v.errors.length) { var at = W.locate(v.errors[0].path); app.go(at.tab, at); } return; }
    if (a === 'reseed') { var r = new Uint32Array(1); try { root.crypto.getRandomValues(r); } catch (x) { r[0] = (Date.now() % 100000) | 0; } cfg.seed = r[0] % 1000000; el.querySelector('#bgw-seed').value = cfg.seed; paintBatch(); return; }
    if (b.hasAttribute('data-seat')) { var i = +b.getAttribute('data-seat'); cfg.seats[i].controller = b.getAttribute('data-c'); el.querySelector('.bgw-tsetup').innerHTML = setupHtml(); return; }
    if (b.getAttribute('data-chip') === 'n') { var n = +b.getAttribute('data-v'); while (cfg.seats.length < n) cfg.seats.push({ controller: 'bot', difficulty: 'normal' }); cfg.seats.length = n; el.querySelector('.bgw-tsetup').innerHTML = setupHtml(); return; }
    if (b.getAttribute('data-chip') === 'games') { X.games = +b.getAttribute('data-v'); paintBatch(); return; }
    if (a === 'start') { start(); return; }
    if (a === 'table') { openTable(); return; }
    if (a === 'step') { stop(); var r1 = stepOnce(); paintPlay(); if (r1 && r1.human) app.toast('輪到你了：從下面選一個行動'); return; }
    if (a === 'play') { if (playing) { stop(); paintPlay(); } else { playing = true; paintPlay(); tick(); } return; }
    if (b.hasAttribute('data-speed')) { speed = +b.getAttribute('data-speed'); try { root.BGStore.prefs.set('workshop.speed', speed); } catch (x) { /* 略過 */ } paintPlay(); return; }
    if (b.hasAttribute('data-act')) { stop(); stepOnce(b.getAttribute('data-act')); paintPlay(); return; }
    if (b.hasAttribute('data-rule')) { app.go('rules', { ruleId: b.getAttribute('data-rule') }); return; }
    if (b.hasAttribute('data-tile') && lab) {
      var tid = b.getAttribute('data-tile'), tp = obsFor(viewer).public.tiles[tid] || {}, td = W.model.tile(lab.project, tid) || {};
      app.toast('「' + (td.name || tid) + '」' + (tp.owner ? seatName(tp.owner) + '的' : '沒人擁有') + (tp.level ? '・' + tp.level + ' 級' : '') + (tp.rent ? '・租金 ' + tp.rent : '') + (tp.income ? '・收入 ' + tp.income : ''));
      return;
    }
    if (b.hasAttribute('data-jump')) { var pa = b.getAttribute('data-jump').split('/'); app.go('rules', { ruleId: pa[0], nodeId: pa[1] || null }); return; }
    if (b.hasAttribute('data-repro')) { cfg.seed = +b.getAttribute('data-repro'); cfg.seats.forEach(function (s) { s.controller = 'bot'; }); el.querySelector('.bgw-tsetup').innerHTML = setupHtml(); start(); var pl = el.querySelector('#bgw-tplay'); if (pl) pl.scrollIntoView({ block: 'start' }); app.toast('用種子 ' + cfg.seed + ' 開了一局：按「連續播放」看它在哪裡出錯'); return; }
    if (a === 'batch') { runBatch(); return; }
    if (a === 'cancel') { cancelBatch(); return; }
  }
  function onChange(e) {
    var t = e.target;
    if (t.id === 'bgw-seed') { var v = String(t.value).trim(); cfg.seed = /^\d{1,9}$/.test(v) ? +v : v.slice(0, 40) || 1; paintBatch(); }
    else if (t.id === 'bgw-viewer') { viewer = t.value; paintPlay(); }
    else if (t.hasAttribute('data-diff')) cfg.seats[+t.getAttribute('data-diff')].difficulty = t.value;
  }
})(window);
