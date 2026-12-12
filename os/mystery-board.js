/* 迷霧劇場 —— 推理面板、電子線索卡、證物收藏室（os/mystery-board.js）
 *
 * 推理面板（遊戲中右上角）：關係網（可拖曳的人物／線索節點、連線、假設）、時間軸、嫌疑人、證詞比對、證據冊、謎題、備忘；新手難度多一個提示。
 *   全部存在這一局的 st.board／st.memo／st.notes，跟著存檔走。
 *   嫌疑人名單只顯示玩家看得到的東西：AI「說出口」的懷疑；觀劇模式才顯示 AI 心裡的懷疑值。
 * 電子線索卡：編號、標題、發現地點與輪次、內容；翻面寫筆記、放大、公開、加星號；
 *   錄音用這台裝置的語音（Web Speech）播放，沒有語音就顯示逐字稿；撕碎的照片或報紙要先拼回去（點兩塊交換）。
 * 證物收藏室（大廳的區域）：所有存檔裡解鎖過的線索。 */
(function () {
  'use strict';
  var M = window.MYS; if (!M) return;
  var E = M.E, AI = M.AI, esc = M.esc, ic = M.ic, $ = M.$;
  var B = { g: null, tab: 'web', mode: '', pickA: '', filter: 'all' };
  var TABS = [['web', '關係網', 'link'], ['tl', '時間軸', 'timeline'], ['sus', '嫌疑人', 'users'], ['say', '證詞', 'whisper'], ['album', '證據冊', 'note'], ['puz', '謎題', 'puzzle'], ['memo', '備忘', 'pen'], ['hint', '提示', 'bulb']];

  function known(g) {
    var st = g.st, sc = g.sc;
    if (g.watch || !g.me) return sc.clues.filter(function (c) { return st.found[c.id]; }).map(function (c) { return c.id; });
    return sc.clues.filter(function (c) { return E.knows(st, g.me, c.id) || E.isPublic(st, c.id); }).map(function (c) { return c.id; });
  }
  function readable(g, k) { var c = E.clueOf(g.sc, k); return c && (!c.puzzle || g.watch || E.solvedBy(g.st, k, g.me) || E.isPublic(g.st, k)); }
  function bd(g) { var b = g.st.board; b.nodes = b.nodes || []; b.links = b.links || []; b.tl = b.tl || []; b.sus = b.sus || {}; b.hyp = b.hyp || []; b.star = b.star || {}; b.marks = b.marks || {}; return b; }

  // ═════════════════════ 推理面板 ═════════════════════
  function open(g, tab) {
    B.g = g; B.tab = tab || B.tab || 'web'; B.mode = ''; B.pickA = '';
    if (B.tab === 'hint' && g.st.opts.diff !== 'easy') B.tab = 'web';
    M.sheet('<div class="bd-tabs" role="tablist" id="bdtabs"></div><div class="bd-body" id="bdbody"></div>', { title: '推理面板', en: 'DETECTIVE BOARD', cls: 'tall board' });
    draw();
  }
  function draw() {
    var g = B.g; if (!g || !g.st) return;
    var tabs = TABS.filter(function (t) { return t[0] !== 'hint' || (g.st.opts.diff === 'easy' && g.me); });
    var tb = $('#bdtabs'), body = $('#bdbody'); if (!tb || !body) return;
    tb.innerHTML = tabs.map(function (t) { return '<button role="tab" data-a="bd-tab" data-v="' + t[0] + '" aria-selected="' + (B.tab === t[0]) + '">' + ic(t[2]) + '<span>' + t[1] + '</span></button>'; }).join('');
    body.innerHTML = ({ web: web, tl: tl, sus: sus, say: says, album: album, puz: puz, memo: memo, hint: hint }[B.tab] || web)(g);
    if (B.tab === 'web') bindWeb(g);
  }
  M.on('click', 'bd-tab', function (b) { B.tab = b.getAttribute('data-v'); B.mode = ''; B.pickA = ''; draw(); });

  // ── 關係網 ──
  function initWeb(g) {
    var b = bd(g), st = g.st; if (b.nodes.length) return;
    var n = st.cast.length;
    st.cast.forEach(function (r, i) { var a = -Math.PI / 2 + i / n * Math.PI * 2; b.nodes.push({ id: 'n' + i, k: 'role', ref: r, x: Math.round(180 + Math.cos(a) * 118), y: Math.round(150 + Math.sin(a) * 100) }); });
  }
  function nodeLabel(g, n) { if (n.k === 'role') return g.nm(n.ref); if (n.k === 'clue') { var c = E.clueOf(g.sc, n.ref); return c ? c.id + ' ' + c.title : n.ref; } return n.t || ''; }
  function web(g) {
    initWeb(g);
    var b = bd(g), byId = {}; b.nodes.forEach(function (n) { byId[n.id] = n; });
    var links = b.links.filter(function (l) { return byId[l.a] && byId[l.b]; }).map(function (l, i) {
      var A = byId[l.a], C = byId[l.b], mx = (A.x + C.x) / 2, my = (A.y + C.y) / 2;
      return '<g class="bd-link' + (l.k === 'hyp' ? ' hyp' : '') + '" data-l="' + i + '"><line x1="' + A.x + '" y1="' + A.y + '" x2="' + C.x + '" y2="' + C.y + '"/><rect x="' + (mx - 30) + '" y="' + (my - 9) + '" width="60" height="18" rx="9"/><text x="' + mx + '" y="' + (my + 4) + '">' + esc((l.t || '').slice(0, 6)) + '</text></g>';
    }).join('');
    var nodes = b.nodes.map(function (n) {
      var lab = nodeLabel(g, n), col = n.k === 'role' ? (E.roleOf(g.sc, n.ref) || {}).color || '#C9A15A' : n.k === 'clue' ? '#D9B46A' : '#9AA7B8';
      var sel = B.pickA === n.id ? ' sel' : '';
      if (n.k === 'role') return '<g class="bd-node role' + sel + '" data-n="' + n.id + '" transform="translate(' + n.x + ',' + n.y + ')"><circle r="22" style="--c:' + col + '"/><text y="5" class="ini">' + esc(Array.from(lab)[0] || '?') + '</text><text y="38" class="lb">' + esc(lab) + (n.ref === g.me ? '（你）' : '') + '</text></g>';
      return '<g class="bd-node ' + n.k + sel + '" data-n="' + n.id + '" transform="translate(' + n.x + ',' + n.y + ')"><rect x="-46" y="-15" width="92" height="30" rx="' + (n.k === 'clue' ? 4 : 15) + '" style="--c:' + col + '"/><text y="5" class="lb in">' + esc(lab.slice(0, 8)) + '</text></g>';
    }).join('');
    var modes = [['', '拖曳', 'chev'], ['link', '連線', 'link'], ['del', '刪除', 'trash']];
    return '<div class="bd-tools">' + modes.map(function (m) { return '<button class="my-btn sm' + (B.mode === m[0] ? ' on' : '') + '" data-a="bd-mode" data-v="' + m[0] + '">' + ic(m[2]) + m[1] + '</button>'; }).join('') +
      '<button class="my-btn sm" data-a="bd-addclue">' + ic('note') + '加線索</button><button class="my-btn sm" data-a="bd-addnote">' + ic('plus') + '加便條</button></div>' +
      (B.mode === 'link' ? '<div class="bd-linkbar"><input id="bdlab" class="my-in" maxlength="8" placeholder="關係（例：說謊、看見、母女）" value="' + esc(B.lab || '') + '"><label class="my-chk"><input type="checkbox" id="bdhyp"' + (B.hyp ? ' checked' : '') + '>只是假設</label></div><p class="my-note">' + (B.pickA ? '再點另一個節點，就會連起來。' : '點第一個節點。') + '</p>' : B.mode === 'del' ? '<p class="my-note">點節點或連線上的字就會刪掉。</p>' : '<p class="my-note">拖曳節點整理位置；切到「連線」把兩個節點連起來，寫上關係。</p>') +
      '<div class="bd-web"><svg id="bdsvg" viewBox="0 0 360 300" role="img" aria-label="關係網">' + links + nodes + '</svg></div>' +
      '<h4 class="bd-h">假設<small>點一下切換：未定／成立／推翻</small></h4><ul class="bd-hyp">' + bd(g).hyp.map(function (h, i) { return '<li class="s' + (h.s || 0) + '"><button data-a="bd-hyp" data-i="' + i + '">' + ic(h.s === 1 ? 'check' : h.s === 2 ? 'close' : 'info') + '<span>' + esc(h.t) + '</span></button><button class="my-ib sm" data-a="bd-hyp-x" data-i="' + i + '" aria-label="刪除">' + ic('trash') + '</button></li>'; }).join('') + '</ul>' +
      '<div class="my-compose"><input id="bdhypin" class="my-in" maxlength="60" placeholder="寫下一個假設，例如：九點揮手的白兔不是園長"><button class="my-ib pri" data-a="bd-hyp-add" aria-label="加入">' + ic('plus') + '</button></div>';
  }
  function svgPt(svg, e) { var p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; var m = svg.getScreenCTM(); return m ? p.matrixTransform(m.inverse()) : { x: 0, y: 0 }; }
  function bindWeb(g) {
    var svg = $('#bdsvg'); if (!svg) return;
    var drag = null;
    svg.addEventListener('pointerdown', function (e) {
      var el = e.target.closest('.bd-node'), ln = e.target.closest('.bd-link');
      if (ln && B.mode === 'del') { bd(g).links.splice(+ln.getAttribute('data-l'), 1); g.save(); draw(); return; }
      if (!el) return;
      var n = bd(g).nodes.filter(function (x) { return x.id === el.getAttribute('data-n'); })[0]; if (!n) return;
      var p = svgPt(svg, e);
      drag = { n: n, el: el, dx: n.x - p.x, dy: n.y - p.y, moved: 0, x0: e.clientX, y0: e.clientY };
      try { svg.setPointerCapture(e.pointerId); } catch (x) { /* 略過 */ }
      e.preventDefault();
    });
    svg.addEventListener('pointermove', function (e) {
      if (!drag || B.mode) return;
      var p = svgPt(svg, e);
      drag.moved = Math.max(drag.moved, Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0));
      drag.n.x = Math.max(24, Math.min(336, Math.round(p.x + drag.dx))); drag.n.y = Math.max(20, Math.min(280, Math.round(p.y + drag.dy)));
      drag.el.setAttribute('transform', 'translate(' + drag.n.x + ',' + drag.n.y + ')');
      // 連線跟著動
      bd(g).links.forEach(function (l, i) {
        if (l.a !== drag.n.id && l.b !== drag.n.id) return;
        var gl = svg.querySelector('.bd-link[data-l="' + i + '"]'); if (!gl) return;
        var A = bd(g).nodes.filter(function (x) { return x.id === l.a; })[0], C = bd(g).nodes.filter(function (x) { return x.id === l.b; })[0];
        var line = gl.querySelector('line'), rc = gl.querySelector('rect'), tx = gl.querySelector('text'), mx = (A.x + C.x) / 2, my = (A.y + C.y) / 2;
        line.setAttribute('x1', A.x); line.setAttribute('y1', A.y); line.setAttribute('x2', C.x); line.setAttribute('y2', C.y);
        rc.setAttribute('x', mx - 30); rc.setAttribute('y', my - 9); tx.setAttribute('x', mx); tx.setAttribute('y', my + 4);
      });
    });
    function up() {
      if (!drag) return;
      var d = drag; drag = null;
      if (B.mode === 'del') { var b = bd(g); b.nodes = b.nodes.filter(function (x) { return x !== d.n; }); b.links = b.links.filter(function (l) { return l.a !== d.n.id && l.b !== d.n.id; }); g.save(); draw(); return; }
      if (B.mode === 'link') {
        var lab = $('#bdlab'), hy = $('#bdhyp'); B.lab = lab ? lab.value : ''; B.hyp = hy ? hy.checked : false;
        if (!B.pickA) { B.pickA = d.n.id; draw(); return; }
        if (B.pickA !== d.n.id) { bd(g).links.push({ a: B.pickA, b: d.n.id, t: (B.lab || '有關').trim().slice(0, 8), k: B.hyp ? 'hyp' : 'rel' }); g.save(); }
        B.pickA = ''; draw(); return;
      }
      if (d.moved < 6 && d.n.k === 'clue') { card(g, d.n.ref); return; }
      g.save();
    }
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  }
  M.on('click', 'bd-mode', function (b) { B.mode = b.getAttribute('data-v'); B.pickA = ''; draw(); });
  M.on('click', 'bd-addclue', function () {
    var g = B.g, have = bd(g).nodes.filter(function (n) { return n.k === 'clue'; }).map(function (n) { return n.ref; });
    var list = known(g).filter(function (k) { return have.indexOf(k) < 0 && readable(g, k); });
    var body = $('#bdbody'); if (!body) return;
    body.innerHTML = '<p class="my-note">選一張線索放進關係網。</p><div class="my-list">' + (list.length ? list.map(function (k) { var c = E.clueOf(g.sc, k); return '<button class="my-row pick" data-a="bd-addclue-ok" data-c="' + esc(k) + '"><span class="rw-tx"><b>' + esc(k + ' ' + c.title) + '</b><small>' + esc(g.areaName(c.area)) + '</small></span>' + ic('plus') + '</button>'; }).join('') : '<p class="my-note">沒有可以加的線索。</p>') + '</div><button class="my-btn wide" data-a="bd-tab" data-v="web">返回</button>';
  });
  M.on('click', 'bd-addclue-ok', function (b) { var g = B.g, nd = bd(g).nodes; nd.push({ id: 'n' + Date.now().toString(36), k: 'clue', ref: b.getAttribute('data-c'), x: 120 + Math.round(Math.random() * 120), y: 120 + Math.round(Math.random() * 60) }); g.save(); B.tab = 'web'; draw(); });
  M.on('click', 'bd-addnote', function () {
    var body = $('#bdbody'); if (!body) return;
    body.innerHTML = '<div class="my-compose"><input id="bdnote" class="my-in" maxlength="16" placeholder="便條（例：備用白兔裝）"><button class="my-ib pri" data-a="bd-addnote-ok" aria-label="加入">' + ic('plus') + '</button></div><button class="my-btn wide" data-a="bd-tab" data-v="web">返回</button>';
    var i = $('#bdnote'); if (i) i.focus();
  });
  M.on('click', 'bd-addnote-ok', function () { var g = B.g, v = (($('#bdnote') || {}).value || '').trim(); if (!v) return; bd(g).nodes.push({ id: 'n' + Date.now().toString(36), k: 'note', t: v, x: 180, y: 150 }); g.save(); B.tab = 'web'; draw(); });
  M.on('click', 'bd-hyp', function (b) { var h = bd(B.g).hyp[+b.getAttribute('data-i')]; if (h) h.s = ((h.s || 0) + 1) % 3; B.g.save(); draw(); });
  M.on('click', 'bd-hyp-x', function (b) { bd(B.g).hyp.splice(+b.getAttribute('data-i'), 1); B.g.save(); draw(); });
  M.on('click', 'bd-hyp-add', function () { var v = (($('#bdhypin') || {}).value || '').trim(); if (!v) return; bd(B.g).hyp.push({ t: v.slice(0, 60), s: 0 }); B.g.save(); draw(); });

  // ── 時間軸 ──
  function tl(g) {
    var list = E.timeline(g.st, g.sc, g.watch ? null : g.me);
    return '<p class="my-note">線索上有時間的事件會自動排進來；你也可以補上自己推測的事。</p><ol class="g-tl board">' + (list.length ? list.map(function (x, i) {
      return '<li class="' + (x.own ? 'own' : '') + '"><b>' + esc(x.t) + '</b><p>' + esc(x.e) + (x.clue ? ' <button class="my-link" data-a="bd-card" data-c="' + esc(x.clue) + '">' + esc(x.clue) + '</button>' : '') + (x.own ? ' <button class="my-link" data-a="bd-tl-x" data-t="' + esc(x.t) + '" data-e="' + esc(x.e) + '">刪除</button>' : '') + '</p></li>';
    }).join('') : '<li><p>還沒有任何有時間的線索。</p></li>') + '</ol>' +
      '<div class="bd-tladd"><input id="bdtlt" class="my-in" maxlength="12" placeholder="20:45" aria-label="時間"><input id="bdtle" class="my-in" maxlength="60" placeholder="發生了什麼（推測）"><button class="my-ib pri" data-a="bd-tl-add" aria-label="加入">' + ic('plus') + '</button></div>';
  }
  M.on('click', 'bd-tl-add', function () { var t = (($('#bdtlt') || {}).value || '').trim(), e = (($('#bdtle') || {}).value || '').trim(); if (!t || !e) return M.toast('時間和事件都要寫'); bd(B.g).tl.push({ t: t, e: e }); B.g.save(); draw(); });
  M.on('click', 'bd-tl-x', function (b) { var a = bd(B.g).tl, t = b.getAttribute('data-t'), e = b.getAttribute('data-e'); B.g.st.board.tl = a.filter(function (x) { return !(x.t === t && x.e === e); }); B.g.save(); draw(); });

  // ── 嫌疑人 ──
  function sus(g) {
    var st = g.st, b = bd(g), LV = ['相信', '在意', '懷疑', '非常懷疑'];
    var said = {}; st.log.forEach(function (e) { if (e.k === 'say' && e.stance) said[e.who] = e.stance; });
    return (g.watch ? '<p class="my-note">觀劇模式：看得到每位 AI 心裡的懷疑值（0–100）。</p>' : '<p class="my-note">這裡只有你看得到的：大家「說出口」的懷疑，加上你自己的判斷。</p>') +
      st.cast.filter(function (r) { return r !== g.me; }).map(function (r) {
        var Rr = E.roleOf(g.sc, r), by = Object.keys(said).filter(function (k) { return said[k] === r; });
        return '<div class="bd-sus">' + '<div class="bs-h">' + M.av(g.seatP(r)) + '<span><b>' + esc(Rr.name) + '<small>' + esc(Rr.title) + '</small></b><i>' + esc(Rr.public.slice(0, 60)) + (Rr.public.length > 60 ? '…' : '') + '</i></span></div>' +
          (g.watch ? g.susBars(r) : '<div class="my-seg sm">' + LV.map(function (l, i) { return '<button data-a="bd-sus" data-r="' + esc(r) + '" data-v="' + i + '" aria-pressed="' + ((b.sus[r] || 0) === i) + '">' + l + '</button>'; }).join('') + '</div>') +
          '<p class="bs-said">' + (said[r] ? '說過最懷疑：<b>' + esc(g.nm(said[r])) + '</b>' : '還沒有公開懷疑誰') + (by.length ? '　·　被 ' + by.map(function (k) { return esc(k === g.me ? '你' : g.nm(k)); }).join('、') + ' 懷疑' : '') + '</p></div>';
      }).join('');
  }
  M.on('click', 'bd-sus', function (b) { bd(B.g).sus[b.getAttribute('data-r')] = +b.getAttribute('data-v'); B.g.save(); draw(); });

  // ── 證詞比對 ──
  function says(g) {
    var st = g.st, b = bd(g), by = {};
    E.visibleLog(st, g.me, g.watch).forEach(function (e) { if (e.k === 'say' && !e.pass) (by[e.who] = by[e.who] || []).push(e); });
    var who = st.cast.filter(function (r) { return by[r]; });
    if (!who.length) return '<p class="my-note">還沒有人發言。自我介紹之後，大家說過的話會整理在這裡。</p>';
    return '<p class="my-note">點一句話標記成「可疑」，方便比對誰前後說法不一。</p>' + who.map(function (r) {
      return '<div class="bd-say"><h4>' + M.av(g.seatP(r)) + esc(r === g.me ? '你' : g.nm(r)) + '</h4><ul>' + by[r].map(function (e) { return '<li class="' + (b.marks[e.at] ? 'mk' : '') + '"><button data-a="bd-mark" data-t="' + e.at + '"><small>' + esc((E.PH[e.ph] || {}).zh || '') + '</small>' + esc(e.text) + '</button></li>'; }).join('') + '</ul></div>';
    }).join('');
  }
  M.on('click', 'bd-mark', function (b) { var m = bd(B.g).marks, t = b.getAttribute('data-t'); if (m[t]) delete m[t]; else m[t] = 1; B.g.save(); draw(); });

  // ── 證據冊 ──
  function album(g) {
    var st = g.st, ks = known(g), b = bd(g);
    var F = [['all', '全部'], ['pub', '公開'], ['mine', '我的'], ['star', '星號']];
    var list = ks.filter(function (k) { return B.filter === 'all' || (B.filter === 'pub' ? E.isPublic(st, k) : B.filter === 'mine' ? !E.isPublic(st, k) : b.star[k]); });
    return '<div class="my-chips">' + F.map(function (f) { return '<button data-a="bd-filter" data-v="' + f[0] + '" aria-pressed="' + (B.filter === f[0]) + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      '<p class="my-note">' + ks.length + ' / ' + g.sc.clues.length + ' 張線索' + (g.watch ? '（所有人找到的）' : '在你手上或已公開') + '</p>' +
      (list.length ? '<div class="cv-grid">' + list.map(function (k) { return mini(g, k); }).join('') + '</div>' : '<p class="my-note">這裡還是空的。</p>');
  }
  function mini(g, k) {
    var c = E.clueOf(g.sc, k), st = g.st, f = st.found[k] || {}, pub = E.isPublic(st, k), b = st.board || {};
    var lock = c.puzzle && !readable(g, k);
    return '<button class="cv-mini k-' + c.kind + (pub ? ' pub' : '') + (lock ? ' puz' : '') + '" data-a="bd-card" data-c="' + esc(k) + '"><em>' + esc(k) + '</em>' + ic(c.kind === 'audio' ? 'recorder' : c.kind === 'photo' ? 'photo' : c.kind === 'doc' ? 'script' : 'item') + '<b>' + esc(c.title) + '</b><small>' + esc(g.areaName(c.area)) + ' · ' + (f.act === 2 ? '第二幕' : '第一幕') + '</small>' + (pub ? '<i class="tag">公開</i>' : '<i class="tag own">私人</i>') + (lock ? '<i class="tag puz">待拼</i>' : '') + ((b.star || {})[k] ? '<i class="star">' + ic('star') + '</i>' : '') + '</button>';
  }
  M.on('click', 'bd-filter', function (b) { B.filter = b.getAttribute('data-v'); draw(); });
  M.on('click', 'bd-card', function (b) { card(B.g, b.getAttribute('data-c'), { back: 'board' }); });

  // ── 謎題 ──
  function puz(g) {
    var st = g.st, sc = g.sc, Q = E.unsolved(st, sc, g.me || st.cast[0]);
    var jig = known(g).filter(function (k) { var c = E.clueOf(sc, k); return c.puzzle && !readable(g, k); });
    return '<p class="my-note">這些問題解開，真相就差不多了。綠色的已經有線索回答了它。</p><ul class="bd-q">' + Q.map(function (q) { return '<li class="' + (q.done ? 'ok' : '') + '">' + ic(q.done ? 'check' : 'info') + '<span>' + esc(q.q) + '</span></li>'; }).join('') + '</ul>' +
      (jig.length ? '<h4 class="bd-h">還沒拼好的線索</h4><div class="cv-grid">' + jig.map(function (k) { return mini(g, k); }).join('') + '</div>' : '');
  }
  // ── 備忘 ──
  function memo(g) { return '<textarea class="my-ta memo" id="bdmemo" data-a="bd-memo" rows="12" maxlength="4000" placeholder="隨手記下想法、疑點、要問誰什麼…">' + esc(g.st.memo || '') + '</textarea><p class="my-note">備忘只有你看得到，跟著這一局存檔。</p>'; }
  var memoT = 0;
  M.on('input', 'bd-memo', function (t) { if (!B.g) return; B.g.st.memo = t.value.slice(0, 4000); clearTimeout(memoT); memoT = setTimeout(function () { B.g && B.g.save(); }, 600); });
  // ── 新手提示 ──
  function hint(g) { return '<div class="bd-hint">' + ic('bulb') + '<p id="bdhint">需要的時候按一下，主持人會給你一個方向（不會直接說答案）。</p></div><button class="my-btn wide" data-a="bd-hint">給我一個提示</button><p class="my-note">只有新手難度有提示；提示照規則產生，不花 AI。</p>'; }
  M.on('click', 'bd-hint', function () { var el = $('#bdhint'); if (el && B.g) el.textContent = AI.hint(B.g.st, B.g.sc, B.g.me); });

  // ═════════════════════ 電子線索卡 ═════════════════════
  var CV = { g: null, k: '', flip: false, zoom: false, jig: null, o: {} };
  function card(g, k, o) {
    var c = E.clueOf(g.sc, k); if (!c) return;
    CV.g = g; CV.k = k; CV.flip = false; CV.zoom = false; CV.o = o || {};
    if (!CV.jig || CV.jig.k !== k) CV.jig = null;
    M.sheet('<div id="cvbox"></div>', { title: '線索卡', en: 'CLUE CARD', cls: 'tall cardview', onClose: function () { M.TTS.stop(); } });
    cardDraw();
  }
  function cardDraw() {
    var g = CV.g, k = CV.k, st = g.st, sc = g.sc, c = E.clueOf(sc, k), f = st.found[k] || {}, el = $('#cvbox'); if (!el) return;
    var pub = E.isPublic(st, k), ok = readable(g, k), ro = !!g.readonly, b = st.board || {};
    var where = g.areaName(c.area) + ' · ' + (f.act === 2 || c.act === 2 ? '第二幕' : '第一幕') + (f.ph ? ' · ' + ((E.PH[f.ph] || {}).zh || '') : '');
    var who = f.by === 'dm' ? '開場公開' : f.by ? (f.by === g.me ? '你找到的' : g.nm(f.by) + '找到的') : '';
    var body = '';
    if (c.puzzle && !ok) body = jigsaw(c);
    else {
      if (c.puzzle) body += '<div class="cv-img"><img alt="' + esc(c.title) + '" src="' + art(c) + '"></div>';
      if (c.audio) body += audioBox(c);
      body += '<p class="cv-text">' + esc(c.text) + '</p>';
    }
    var op = !ro && g.openable ? g.openable(k) : null;
    el.innerHTML = '<div class="cv' + (CV.zoom ? ' zoom' : '') + (CV.o.fresh ? ' fresh' : '') + '"><div class="cv-card k-' + c.kind + (CV.flip ? ' flipped' : '') + (pub ? ' pub' : '') + '">' +
      '<div class="cv-face front"><header><em>' + esc(k) + '</em><small>' + esc(where) + '</small>' + (CV.o.fresh ? '<i class="cv-new">新線索</i>' : '') + '</header><h3>' + esc(c.title) + '</h3>' + body +
      '<footer><span class="tag' + (pub ? '' : ' own') + '">' + (pub ? '公開' : '只有你知道') + '</span><span>' + esc(who) + '</span></footer></div>' +
      '<div class="cv-face back"><header><em>' + esc(k) + '</em><small>筆記</small></header><textarea class="my-ta" id="cvnote" data-a="cv-note" rows="7" maxlength="400" placeholder="寫下這張線索讓你想到什麼…"' + (ro ? ' disabled' : '') + '>' + esc((st.notes || {})[k] || '') + '</textarea>' +
      '<dl class="cv-meta"><div><dt>發現地點</dt><dd>' + esc(g.areaName(c.area)) + '</dd></div><div><dt>輪次</dt><dd>' + esc(where.split(' · ').slice(1).join(' · ')) + '</dd></div><div><dt>種類</dt><dd>' + esc({ doc: '文件', item: '物品', photo: '照片', audio: '錄音' }[c.kind]) + '</dd></div>' + (c.time ? '<div><dt>時間</dt><dd>' + esc(c.time) + '</dd></div>' : '') + '</dl></div>' +
      '</div><div class="cv-tools"><button class="my-btn sm" data-a="cv-flip">' + ic('flip') + (CV.flip ? '正面' : '筆記') + '</button><button class="my-btn sm" data-a="cv-zoom">' + ic('zoom') + (CV.zoom ? '縮小' : '放大') + '</button>' +
      (ro ? '' : '<button class="my-btn sm' + ((b.star || {})[k] ? ' on' : '') + '" data-a="cv-star">' + ic('star') + '星號</button>') +
      (!ro && g.shareable && g.shareable(k) ? '<button class="my-btn sm pri" data-a="cv-share">' + ic('share') + '公開</button>' : '') +
      (op ? '<button class="my-btn sm pri" data-a="cv-open" data-c="' + esc(op.id) + '">' + ic('sparkle') + esc(op.open.label) + '</button>' : '') +
      (CV.o.back === 'board' ? '<button class="my-btn sm ghost" data-a="cv-back">' + ic('back') + '推理面板</button>' : '') + '</div></div>';
  }
  M.on('click', 'cv-flip', function () { CV.flip = !CV.flip; CV.o.fresh = false; cardDraw(); });
  M.on('click', 'cv-zoom', function () { CV.zoom = !CV.zoom; CV.o.fresh = false; cardDraw(); });
  M.on('click', 'cv-star', function () { var b = bd(CV.g); if (b.star[CV.k]) delete b.star[CV.k]; else b.star[CV.k] = 1; CV.g.save(); CV.o.fresh = false; cardDraw(); });
  M.on('click', 'cv-share', function () { if (CV.g.share(CV.k)) { CV.o.fresh = false; cardDraw(); } });
  M.on('click', 'cv-open', function (b) { CV.g.open(b.getAttribute('data-c')); });
  M.on('click', 'cv-back', function () { open(CV.g, B.tab); });
  var noteT = 0;
  M.on('input', 'cv-note', function (t) { var st = CV.g.st; st.notes = st.notes || {}; st.notes[CV.k] = t.value.slice(0, 400); clearTimeout(noteT); noteT = setTimeout(function () { CV.g.save(); }, 500); });

  // 錄音：Web Speech 念出來；沒有語音就看逐字稿
  function audioBox(c) {
    return '<div class="cv-audio"><div class="au-h">' + ic('recorder') + '<span><b>錄音</b><small>' + esc(c.audio.bg || '') + '</small></span><button class="my-btn sm" data-a="cv-play">' + ic('play') + (M.TTS.ok ? '播放' : '逐字稿') + '</button></div>' +
      '<ol class="au-lines" id="aulines">' + c.audio.lines.map(function (l, i) { return '<li data-i="' + i + '"><b>' + esc(l.who || '？') + '</b>' + esc(l.text) + '</li>'; }).join('') + '</ol>' + (M.TTS.ok ? '' : '<p class="my-note">這台裝置沒有語音合成，直接看逐字稿。</p>') + '</div>';
  }
  M.on('click', 'cv-play', function (b) {
    var c = E.clueOf(CV.g.sc, CV.k); if (!c || !c.audio) return;
    var box = $('#aulines'); if (box) box.classList.add('show');
    if (!M.TTS.ok) return;
    M.TTS.stop(); M.SND.sfx('page');
    var i = 0;
    function nx() {
      var lis = M.$$('#aulines li'); lis.forEach(function (x) { x.classList.toggle('cur', +x.getAttribute('data-i') === i); });
      if (i >= c.audio.lines.length || !$('#aulines')) return;
      var l = c.audio.lines[i++];
      M.TTS.say(l.text, { g: l.v, rate: 0.98, done: function () { setTimeout(nx, 250); } });
    }
    nx();
  });

  // 拼圖：把撕碎的照片或報紙拼回去（點兩塊交換）
  var ARTS = {};
  function wrap(ctx, text, x, y, w, lh, max) {
    var line = '', n = 0, ch = Array.from(text);
    for (var i = 0; i < ch.length; i++) {
      var t = line + ch[i];
      if (ctx.measureText(t).width > w && line) { ctx.fillText(line, x, y + n * lh); line = ch[i]; n++; if (n >= max) return; } else line = t;
    }
    if (line && n < max) ctx.fillText(line, x, y + n * lh);
  }
  function art(c) {
    if (ARTS[c.id]) return ARTS[c.id];
    var cv = document.createElement('canvas'), S = 600; cv.width = cv.height = S;
    var x = cv.getContext('2d');
    if (!x) return '';
    if (c.puzzle.art === 'news') {
      x.fillStyle = '#E9E0CC'; x.fillRect(0, 0, S, S);
      x.fillStyle = 'rgba(120,96,60,.18)'; for (var i = 0; i < 400; i++) x.fillRect(Math.random() * S, Math.random() * S, 2, 2);
      x.fillStyle = '#2B2118'; x.font = 'bold 30px "Noto Serif TC", "PingFang TC", serif'; x.fillText('山城晚報', 36, 62);
      x.fillRect(36, 78, S - 72, 3); x.font = 'bold 34px "Noto Serif TC", "PingFang TC", serif'; wrap(x, c.title, 36, 130, S - 72, 44, 2);
      x.font = '22px "Noto Serif TC", "PingFang TC", serif'; x.fillStyle = '#3B2F25'; wrap(x, c.text, 36, 230, S - 72, 34, 10);
    } else {
      var gr = x.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, '#6E5A45'); gr.addColorStop(1, '#2E241B'); x.fillStyle = gr; x.fillRect(0, 0, S, S);
      x.strokeStyle = 'rgba(240,220,180,.55)'; x.lineWidth = 3;
      x.beginPath(); x.ellipse(300, 330, 170, 60, 0, 0, Math.PI * 2); x.stroke();
      for (var j = 0; j < 7; j++) { var a = j / 7 * Math.PI * 2; x.beginPath(); x.moveTo(300 + Math.cos(a) * 150, 330 + Math.sin(a) * 50); x.lineTo(300 + Math.cos(a) * 150, 230 + Math.sin(a) * 50); x.stroke(); }
      x.beginPath(); x.moveTo(120, 240); x.lineTo(300, 140); x.lineTo(480, 240); x.stroke();
      x.fillStyle = 'rgba(245,235,215,.9)'; x.beginPath(); x.ellipse(160, 400, 22, 40, 0, 0, Math.PI * 2); x.fill(); x.beginPath(); x.ellipse(150, 340, 6, 22, -0.2, 0, Math.PI * 2); x.fill(); x.beginPath(); x.ellipse(170, 340, 6, 22, 0.2, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#F1E6CF'; x.fillRect(0, S - 120, S, 120); x.fillStyle = '#2B2118'; x.font = 'bold 26px "Noto Serif TC", "PingFang TC", serif'; x.fillText(c.title, 28, S - 78);
      x.font = '19px "Noto Serif TC", "PingFang TC", serif'; wrap(x, c.text, 28, S - 44, S - 56, 26, 2);
      x.fillStyle = 'rgba(255,240,200,.06)'; for (var k = 0; k < 900; k++) x.fillRect(Math.random() * S, Math.random() * S, 1, 1);
    }
    try { ARTS[c.id] = cv.toDataURL('image/jpeg', 0.85); } catch (e) { ARTS[c.id] = ''; }
    return ARTS[c.id];
  }
  function jigsaw(c) {
    var n = c.puzzle.n, N = n * n;
    if (!CV.jig) { var a = []; for (var i = 0; i < N; i++) a.push(i); do { for (var j = N - 1; j > 0; j--) { var r = Math.floor(Math.random() * (j + 1)), t = a[j]; a[j] = a[r]; a[r] = t; } } while (a.every(function (v, i2) { return v === i2; })); CV.jig = { k: c.id, a: a, sel: -1 }; }
    var src = art(c), J = CV.jig;
    return '<p class="my-note">' + ic('puzzle') + '這張被撕碎了。點兩塊交換位置，拼回原樣才看得到內容。</p><div class="cv-jig" style="--n:' + n + '">' + J.a.map(function (v, i) {
      var x = v % n, y = Math.floor(v / n);
      return '<button class="jg' + (J.sel === i ? ' sel' : '') + (v === i ? ' ok' : '') + '" data-a="cv-jig" data-i="' + i + '" style="background-image:url(' + src + ');background-position:' + (n > 1 ? x / (n - 1) * 100 : 0) + '% ' + (n > 1 ? y / (n - 1) * 100 : 0) + '%" aria-label="碎片 ' + (i + 1) + '"></button>';
    }).join('') + '</div>';
  }
  M.on('click', 'cv-jig', function (b) {
    var J = CV.jig, i = +b.getAttribute('data-i'); if (!J) return;
    if (J.sel < 0) { J.sel = i; M.SND.sfx('tick'); }
    else { var t = J.a[i]; J.a[i] = J.a[J.sel]; J.a[J.sel] = t; J.sel = -1; M.SND.sfx('page'); }
    if (J.a.every(function (v, k) { return v === k; })) { CV.jig = null; if (CV.g.solved) CV.g.solved(CV.k); M.SND.sfx('clue'); M.toast('拼好了'); }
    cardDraw();
  });

  // ═════════════════════ 證物收藏室 ═════════════════════
  function vault() {
    var groups = {};
    E.store().list().forEach(function (x) {
      var st = E.store().load(x.id), sc = st && M.normScript(st.sid); if (!st || !sc || st.book || sc.format === 'book') return;
      var who = st.me, w = st.opts.mode === 'watch';
      var gp = groups[sc.id] = groups[sc.id] || { sc: sc, ks: {}, st: st };
      sc.clues.forEach(function (c) { if (st.found[c.id] && (w || E.knows(st, who, c.id) || E.isPublic(st, c.id))) gp.ks[c.id] = x.id; });
    });
    var ids = Object.keys(groups);
    M.sheet(ids.length ? ids.map(function (sid) {
      var gp = groups[sid], ks = Object.keys(gp.ks);
      return '<h3 class="my-h3">' + esc(gp.sc.title) + '<small>' + ks.length + ' / ' + gp.sc.clues.length + '</small></h3><div class="cv-grid">' + gp.sc.clues.map(function (c) {
        return gp.ks[c.id] ? '<button class="cv-mini k-' + c.kind + '" data-a="vt-card" data-g="' + esc(gp.ks[c.id]) + '" data-c="' + esc(c.id) + '"><em>' + esc(c.id) + '</em>' + ic(c.kind === 'audio' ? 'recorder' : c.kind === 'photo' ? 'photo' : c.kind === 'doc' ? 'script' : 'item') + '<b>' + esc(c.title) + '</b></button>' : '<div class="cv-mini lock"><em>' + esc(c.id) + '</em>' + ic('lock') + '<b>？？？</b></div>';
      }).join('') + '</div>';
    }).join('') : '<p class="my-note">收藏室還是空的。玩過的每一局裡，你看過的線索都會收在這裡。</p>', { title: '證物收藏室', en: 'EVIDENCE VAULT', cls: 'tall' });
  }
  M.on('click', 'vt-card', function (b) {
    var st = E.store().load(b.getAttribute('data-g')), sc = st && M.normScript(st.sid); if (!sc) return;
    var g = { st: st, sc: sc, me: st.me, watch: st.opts.mode === 'watch', readonly: true, nm: function (r) { var R = E.roleOf(sc, r); return R ? R.name : ''; }, seatP: function (r) { var R = E.roleOf(sc, r) || {}; return { name: R.name, color: R.color }; }, areaName: function (id) { var a = E.areaOf(sc, id); return a ? a.name : ''; }, save: function () {}, solved: function (k) { E.solve(st, k, st.me); E.store().save(st); } };
    if (!g.me && !g.watch) g.watch = true;
    card(g, b.getAttribute('data-c'));
  });

  M.board = { open: open, card: card, vault: vault };
})();
