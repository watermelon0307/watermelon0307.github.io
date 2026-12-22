/* 傳話遊戲・你畫我猜（os/dp-guess.js）
 * DP.SCREENS.guess：選題 → 畫／猜 → 公布答案 → 下一位畫家 → 結算。本機和聯機共用畫面，畫面只跟司機講話：
 *   drv.me、drv.seats、drv.host、drv.online
 *   drv.view() → { phase:'choose'|'draw'|'reveal'|'done', mode, cfg, turn:{ n, round, drawers, active, choices?（我是畫家才有）, word?（我知道答案才有）,
 *                  cat, guessed:[{ seat, order, pts }], all, reported, by }, hint（給我的提示 { len, cat, mask, open }）, deadline, scores, T, chat:[…], lines:[…] }
 *   drv.choose(i)、drv.say(text) → Promise<{ kind }>、drv.op(op, kind)（我是畫家：畫板的 onOp）、drv.drawing()（現在這一輪的畫）、drv.report(reason)
 *   drv.turns() → 結算後每一輪的畫和答案　drv.on(fn)：{ type:'op', op }｜{ type:'partial', op }｜{ type:'undo' }｜{ type:'turn' }｜{ type:'phase' }｜{ type:'chat' }｜{ type:'line' }
 * DP.guessLocal(o)：本機司機。AI 畫家用 DPAI.drawWord 畫好圖形稿，再照時間一筆一筆放出來；AI 猜的人用 DPAI.guessTurn（只拿畫面和公開提示）。
 */
(function () {
  'use strict';
  var DP = window.DP; if (!DP) return;
  var E = DP.E, C = DP.C, AI = DP.AI, esc = DP.esc, $ = DP.$, $$ = DP.$$, ic = DP.ic, BG = DP.BG;

  function copyOp(o) { var c = {}; for (var k in o) c[k] = o[k]; if (Array.isArray(o.pts)) c.pts = o.pts.map(function (p) { return p.slice(); }); return c; }
  /** AI 的畫照回合時間重新排：筆畫本身最多慢 1.6 倍，剩下的時間分給筆畫之間的停頓 */
  function pace(d, ms) {
    var ops = (d.ops || []).map(copyOp), S = 0, gaps = [], last = 0;
    ops.forEach(function (o) { var dur = o.t === 's' && o.pts.length ? o.pts[o.pts.length - 1][2] : 150; o._dur = dur; S += dur; gaps.push(Math.max(0, (o.at || 0) - last)); last = (o.at || 0) + dur; });
    if (!ops.length) return d;
    var ks = DP.clamp(ms * 0.55 / Math.max(1, S), 0.5, 1.6), G = gaps.reduce(function (a, b) { return a + b; }, 0), room = Math.max(ops.length * 60, ms - S * ks), kg = G ? room / G : 0, t = 0;
    ops.forEach(function (o, i) {
      t += G ? gaps[i] * kg : room / ops.length;
      o.at = Math.round(t);
      if (o.t === 's') o.pts = o.pts.map(function (p) { return [p[0], p[1], Math.round(p[2] * ks), p[3]]; });
      t += o._dur * ks; delete o._dur;
    });
    return { v: 1, bg: d.bg, layers: d.layers || [{ id: 1, name: '圖層 1', vis: true, op: 1 }], ops: ops };
  }
  /** 雙人共畫：把 AI 的畫縮小、放到畫布的一邊（0～1 座標） */
  function place(d, k, dx, dy) {
    function f(x, y) { return [+(dx + x * k).toFixed(4), +(dy + y * k).toFixed(4)]; }
    return { v: 1, bg: d.bg, layers: d.layers, ops: (d.ops || []).map(function (o) {
      var c = copyOp(o);
      if (c.t === 's') { c.pts = c.pts.map(function (p) { var q = f(p[0], p[1]); return [q[0], q[1], p[2], p[3]]; }); c.s = (c.s || 6) * Math.max(0.6, k); }
      else if (c.t === 'sh') { if (c.k === 'poly') c.pts = (c.pts || []).map(function (p) { return f(p[0], p[1]); }); else { var a = f(c.x0, c.y0), b = f(c.x1, c.y1); c.x0 = a[0]; c.y0 = a[1]; c.x1 = b[0]; c.y1 = b[1]; } c.s = (c.s || 6) * Math.max(0.6, k); }
      else if (c.t === 'f') { var q2 = f(c.x, c.y); c.x = q2[0]; c.y = q2[1]; }
      return c;
    }) };
  }
  function inkSide(d) { var L = 0, Rr = 0; (d.ops || []).forEach(function (o) { if (o.t === 's') o.pts.forEach(function (p) { if (p[0] < 0.5) L++; else Rr++; }); }); return L > Rr ? 'left' : Rr > L ? 'right' : ''; }

  // ───────── 本機司機 ─────────
  function guessLocal(o) {
    var seats = o.seats, me = 0, listeners = [], stopped = false, lines = [], drawing = C.empty(DP.SET.paper), pausedAt = 0;
    var Wd = DP.words(), toSimp = DP.toSimp();
    var g = E.guess.create({ cfg: o.cfg, seats: seats, words: Wd, minor: DP.SET.minor });
    var token = BG && BG.token ? BG.token() : { cancelled: false, cancel: function () {} };
    var budget = BG && BG.budget ? BG.budget(20 + g.T * 6) : null;
    var feeds = [], ctl = null, chooseAt = 0, reportedTurns = {}, spoke = 0;
    var pace0 = { slow: 1.35, normal: 1, fast: 0.65 }[DP.SET.aiPace] || 1;
    function emit(ev) { listeners.slice().forEach(function (f) { try { f(ev || {}); } catch (e) { /* 略過 */ } }); }
    function t0() { return E.guess.cur(g); }
    function line(i, ev, situation) {
      var s = seats[i]; if (!s || !s.ai || s.mute || !DP.SET.lines) return;
      var useLLM = spoke < 3 && DP.aiState() === 'ai' && (ev === 'win' || ev === 'lose' || ev === 'gotit' || ev === 'nobody');
      if (useLLM) spoke++;
      AI.say(s, ev, { llm: useLLM, token: token, budget: budget, situation: situation }).then(function (r) {
        if (stopped || !r || !r.text) return;
        var x = { seat: i, text: r.text, demo: r.demo, at: Date.now() }; lines.push(x); if (lines.length > 40) lines.shift();
        emit({ type: 'line', line: x });
      });
    }
    function newTurn() {
      drawing = C.empty(DP.SET.paper); feeds = []; if (ctl) ctl.stop(); ctl = null;
      var t = t0(); if (!t) return;
      var d = seats[t.drawers[0]];
      chooseAt = d && d.ai ? Date.now() + (1200 + Math.random() * 2600) * ((d.persona && d.persona.tempo) || 1) : 0;
      emit({ type: 'turn' });
    }
    function startDraw() {
      var t = t0(), secs = g.cfg.secs.draw, m = E.mode(g.mode);
      // AI 畫家：先把圖形稿畫好，再一筆一筆放出來
      t.drawers.forEach(function (di, k) {
        var s = seats[di]; if (!s.ai) return;
        var relay = m.rule && m.rule.relay, pair = t.drawers.length > 1;
        var feed = { seat: di, draw: null, clock: 0, k: 0, partial: null, delay: pair && !relay ? 2500 + k * 1500 : 600 };
        feeds.push(feed);
        AI.drawWord(s, { w: t.word, cat: t.cat }, { token: token, budget: budget, salt: g.turn + ':' + di, rules: { oneStroke: m.rule && m.rule.oneStroke }, timeoutMs: DP.clamp(secs * 350, 8000, 30000) }).then(function (r) {
          if (stopped || t0() !== t || g.phase !== 'draw') return;
          var d = r.draw;
          if (pair && !relay) {
            // 和夥伴一起畫：縮小放在一邊（夥伴是真人時，放在他畫得比較少的那一邊）
            var other = t.drawers.filter(function (x) { return x !== di; })[0], side = seats[other] && !seats[other].ai ? (inkSide(drawing) === 'left' ? 'right' : 'left') : (k === 0 ? 'left' : 'right');
            d = place(d, 0.6, side === 'left' ? 0.02 : 0.38, 0.2);
          }
          var tempo = (s.persona && s.persona.tempo) || 1, active = relay ? secs * 500 : secs * 1000;
          feed.draw = pace(d, DP.clamp(active * (0.42 + Math.random() * 0.22) * Math.min(1.25, tempo) * pace0, 6000, active * 0.85));
          feed.source = r.source;
        }, function () { feed.draw = { v: 1, bg: 'cream', layers: [{ id: 1 }], ops: [] }; });
      });
      // AI 猜的人
      var aiG = E.guess.guessers(g).filter(function (i) { return seats[i].ai; });
      if (aiG.length) {
        ctl = AI.guessTurn({
          seats: aiG.map(function (i) { return { idx: i, seat: seats[i] }; }), start: t.drawAt, drawSecs: secs,
          drawing: function () { return drawing; },
          hint: function (i) { return E.guess.hint(g, i, Date.now()); },
          wrong: function () { var cur = t0(); return g.chat.filter(function (c) { return c.kind === 'guess' && c.at >= cur.drawAt; }).map(function (c) { return c.text; }); },
          submit: function (i, w) { return say(i, w).kind; },
          words: Wd, token: token, budget: budget, catZh: DP.catZh
        });
      }
      emit({ type: 'phase' });
    }
    function say(i, text) {
      var t = t0(), before = g.phase;
      var r = E.guess.say(g, i, text, Date.now(), toSimp);
      if (r.kind === 'correct') {
        emit({ type: 'chat', correct: i });
        line(i, 'correct');
        t.drawers.forEach(function (d) { if (Math.random() < 0.5) line(d, 'gotit'); });
        if (before === 'draw' && g.phase === 'reveal') onReveal();
      } else if (r.kind !== 'empty') emit({ type: 'chat' });
      return r;
    }
    function onReveal() {
      var t = t0(); if (!t) return;
      if (ctl) { ctl.stop(); ctl = null; }
      feeds.forEach(function (f) { if (f.draw) { while (f.k < f.draw.ops.length) { var op = f.draw.ops[f.k++]; drawing.ops.push(op); emit({ type: 'op', op: op }); } emit({ type: 'partial', op: null }); } });
      t.draw = JSON.parse(JSON.stringify(drawing));
      if (!t.guessed.length) t.drawers.forEach(function (d) { line(d, 'nobody'); });
      emit({ type: 'phase' });
    }
    function feedTick(dt) {
      var t = t0(), m = E.mode(g.mode), now = Date.now();
      feeds.forEach(function (f) {
        if (!f.draw) return;
        if (m.rule && m.rule.relay && E.guess.activeDrawer(g, now) !== f.seat) return;
        if (f.delay > 0) { f.delay -= dt; return; }
        f.clock += dt;
        var ops = f.draw.ops;
        while (f.k < ops.length) {
          var op = ops[f.k], dur = op.t === 's' && op.pts.length ? op.pts[op.pts.length - 1][2] : 0;
          if (op.at > f.clock) break;
          if (op.t === 's' && op.at + dur > f.clock) {
            // 正在畫的這一筆：放到目前時間
            var el = f.clock - op.at, n = 0; while (n < op.pts.length && op.pts[n][2] <= el) n++;
            var part = copyOp(op); part.pts = op.pts.slice(0, Math.max(1, n));
            emit({ type: 'partial', op: part, seat: f.seat }); f.partial = true;
            return;
          }
          f.k++; drawing.ops.push(op); emit({ type: 'op', op: op, seat: f.seat });
          if (f.partial) { emit({ type: 'partial', op: null, seat: f.seat }); f.partial = false; }
        }
      });
      void t;
    }
    var lastT = Date.now();
    function tick() {
      if (stopped) return;
      var now = Date.now(), dt = now - lastT; lastT = now;
      if (pausedAt) return;
      var t = t0();
      if (g.phase === 'choose') {
        if (chooseAt && now >= chooseAt) { var d = seats[t.drawers[0]]; E.guess.choose(g, t.drawers[0], AI.chooseWord(d, t.choices), now); chooseAt = 0; DP.sfx('choose'); startDraw(); return; }
        if (now >= g.deadline) { E.guess.choose(g, t.drawers[0], Math.floor(Math.random() * t.choices.length), now, true); startDraw(); return; }
      } else if (g.phase === 'draw') {
        feedTick(dt);
        if (ctl) ctl.tick(now);
        if (g.phase === 'draw' && now >= g.deadline) { E.guess.endTurn(g, now); onReveal(); }
      } else if (g.phase === 'reveal') {
        if (now >= g.deadline) {
          E.guess.afterReveal(g, Wd, now);
          if (g.phase === 'done') onDone(); else newTurn();
        }
      }
    }
    function onDone() {
      if (ctl) ctl.stop();
      var rk = E.guess.ranking(g);
      seats.forEach(function (s, i) { if (s.ai && Math.random() < 0.6) line(i, rk[0].seat === i ? 'win' : 'lose'); });
      emit({ type: 'phase' });
    }
    // 暫停：畫面切到背景時自動停；玩家按的暫停（held）要按「繼續」才會走
    var held = false;
    function setPaused(on) {
      if (on) { if (!pausedAt) pausedAt = Date.now(); return; }
      if (!pausedAt) return;
      var d = Date.now() - pausedAt; pausedAt = 0; lastT = Date.now();
      if (g.deadline) g.deadline += d;
      if (ctl && ctl.resumeAfter) ctl.resumeAfter(d);
      var t = t0();
      if (t) { if (t.drawAt) t.drawAt += d; if (t.endAt) t.endAt += d; if (chooseAt) chooseAt += d; }
      emit({ type: 'phase' });
    }
    var visible = true;
    function onVis() {
      if (stopped) return;
      if (!visible || document.hidden) setPaused(true);
      else if (!held) setPaused(false);
    }
    var unwatch = window.WOS && window.WOS.onVisibility && window.WOS.onVisibility(function (on) { visible = on; onVis(); });
    if (!unwatch) document.addEventListener('visibilitychange', onVis);
    var timer = setInterval(tick, 120);
    newTurn();
    setTimeout(function () { var ai = seats.map(function (s, i) { return s.ai ? i : -1; }).filter(function (i) { return i >= 0; }); if (ai.length) line(ai[Math.floor(Math.random() * ai.length)], 'join'); }, 700);
    function knows(i) { var t = t0(); return !!t && (t.drawers.indexOf(i) >= 0 || t.guessed.some(function (x) { return x.seat === i; }) || g.phase === 'reveal' || g.phase === 'done'); }
    return {
      me: me, seats: seats, host: true, online: false, g: g,
      view: function () {
        var t = t0(), now = Date.now(), mine = t && t.drawers.indexOf(me) >= 0;
        var turn = t ? { n: t.n, round: t.round, drawers: t.drawers.slice(), active: E.guess.activeDrawer(g, now), cat: t.cat, guessed: t.guessed.slice(), all: !!t.all, reported: t.reported || '', by: t.by, lv: t.lv } : null;
        if (turn && mine && g.phase === 'choose') turn.choices = t.choices.map(function (c) { return { w: c.w, cat: c.cat, lv: c.lv }; });
        if (turn && t.word && knows(me)) turn.word = t.word;
        var chat = g.chat.filter(function (c) { return c.kind !== 'known' || knows(me); });
        return { phase: g.phase, mode: g.mode, cfg: g.cfg, turn: turn, hint: t && t.word ? E.guess.hint(g, me, now) : null, deadline: g.deadline, scores: Object.assign({}, g.scores), T: g.T, paused: !!pausedAt, held: held,
          chat: chat.slice(-80), lines: lines.slice(-20), ranking: g.phase === 'done' ? E.guess.ranking(g) : null };
      },
      choose: function (i) { var t = t0(); if (!t || g.phase !== 'choose' || t.drawers[0] !== me) return false; var ok = E.guess.choose(g, me, i, Date.now()); if (ok) startDraw(); return ok; },
      say: function (text) { return Promise.resolve(say(me, text)); },
      op: function (op, kind) {
        if (g.phase !== 'draw') return;
        if (kind === 'undo') drawing.ops.pop(); else drawing.ops.push(copyOp(op));
      },
      drawing: function () { return drawing; },
      /** 玩家按的暫停／繼續（只有本機的局有） */
      pause: function (on) { if (stopped || g.phase === 'done') return false; held = !!on; if (held) { setPaused(true); emit({ type: 'phase' }); } else if (visible && !document.hidden) setPaused(false); else emit({ type: 'phase' }); return true; },
      report: function (reason) {
        var t = t0(); if (!t || g.phase !== 'draw' || reportedTurns[t.n]) return false;
        reportedTurns[t.n] = 1; t.reported = reason || '畫面上寫了答案';
        // 這一輪畫家不計分：把這輪拿到的畫家分扣回來
        var back = E.SCORE.drawerEach * t.guessed.length;
        t.drawers.forEach(function (d) { g.scores[d] = (g.scores[d] || 0) - back; });
        E.guess.endTurn(g, Date.now()); onReveal();
        return true;
      },
      turns: function () { return g.turns.filter(function (t) { return t.word; }).map(function (t) { return { n: t.n, word: t.word, drawers: t.drawers, guessed: t.guessed, draw: t.draw || null, reported: t.reported || '' }; }); },
      on: function (f) { listeners.push(f); return function () { listeners = listeners.filter(function (x) { return x !== f; }); }; },
      stop: function () { stopped = true; clearInterval(timer); if (ctl) ctl.stop(); if (unwatch) unwatch(); else document.removeEventListener('visibilitychange', onVis); try { token.cancel(); } catch (e) { /* 略過 */ } listeners = []; }
    };
  }

  // ───────── 畫面 ─────────
  var LVZ = { 1: '簡單', 2: '普通', 3: '困難' };
  DP.SCREENS.guess = function (p) {
    var drv = p.drv || guessLocal({ cfg: p.cfg, seats: p.seats });
    var scr = document.createElement('div'); scr.className = 'dp-scr dp-gplay'; DP.view().appendChild(scr);
    var m = E.mode(drv.view().mode), pad = null, padMode = '', clock = 0, chatOpen = false, okSeen = {}, unsub = null, lastPhase = '', lastTurn = -1, lastTick = -1, lastHint = '', recorded = false, myGuesses = 0;
    var focusBoard = false;
    function name(i) { var s = drv.seats[i]; return s ? s.name : (drv.nameOf ? drv.nameOf(i) : ''); }
    function isDrawer(v) { return v.turn && v.turn.drawers.indexOf(drv.me) >= 0; }
    function layout() {
      scr.innerHTML = '<header class="dp-head dp-ghead"><button type="button" class="dp-ib dp-back" data-a="back" aria-label="返回">' + ic('back') + '</button><div class="dp-ttl" data-k="ttl"></div><div class="dp-timer" data-k="timer" role="timer">' + ic('clock') + '<b></b></div>' +
        '<button type="button" class="dp-ib dp-focusboard" data-a="focusboard" aria-label="專注畫布" aria-pressed="false" hidden>' + ic('expand') + '</button>' +
        '<div class="dp-scale" role="group" aria-label="縮放畫布"><span>雙指縮放、移動</span>' +
        '<button type="button" data-a="shrink" aria-label="縮小畫布">−</button>' +
        '<button type="button" data-a="resetzoom" aria-label="恢復原尺寸">100%</button>' +
        '<button type="button" data-a="enlarge" aria-label="放大畫布">＋</button></div>' +
        '<button type="button" class="dp-ib dp-drawer-chat" data-a="chattog" aria-label="展開聊天">' + ic('chat') + '</button>' +
        (drv.pause && !drv.online ? '<button type="button" class="dp-ib" data-a="pause" aria-label="暫停">' + ic('pause') + '</button>' : '') + '</header>' +
        '<div class="dp-gmain"><div class="dp-gleft"><div class="dp-hintbar" data-k="hint"></div><div class="dp-gboard" data-k="stage"><div class="dp-board play" data-k="board"></div><div class="dp-gover" data-k="over" hidden></div></div></div>' +
        '<aside class="dp-gside" aria-label="本輪分數與聊天"><div class="dp-scores" data-k="scores"></div><div class="dp-chat" data-k="chat" aria-live="polite"></div>' +
        '<form class="dp-guessform" data-k="form"><input class="dp-in" data-k="msg" maxlength="' + E.LIMITS.chat + '" autocomplete="off" enterkeyhint="send" placeholder="猜猜看…"><button type="submit" class="dp-btn pri" aria-label="送出">' + ic('send') + '</button></form>' +
        '<div class="dp-gtools" data-k="tools"></div></aside></div>';
    }
    function hintHTML(v) {
      var t = v.turn; if (!t) return '';
      if (v.phase === 'choose') return '<span class="dp-hwait">' + (isDrawer(v) ? '挑一個你想畫的詞' : esc(name(t.drawers[0])) + ' 正在挑題目…') + '</span>';
      if (v.phase === 'done') return '<span class="dp-hwait">結算</span>';
      var h = v.hint; if (!h) return '';
      if (h.open && t.word) return '<span class="dp-hword"><small>' + (isDrawer(v) ? '你要畫' : v.phase === 'reveal' ? '答案' : t.helper === drv.me ? '角色在畫' : '你猜中了') + '</small><b>' + esc(t.word) + '</b></span><span class="dp-hcat">' + esc(DP.catZh(h.cat) || '') + '</span>';
      return '<span class="dp-hmask" aria-label="' + h.len + ' 個字">' + h.mask.map(function (c) { return '<i' + (c ? ' class="on"' : '') + '>' + (c ? esc(c) : '') + '</i>'; }).join('') + '</span><span class="dp-hcat">' + h.len + ' 個字' + (h.cat ? ' ・ ' + esc(DP.catZh(h.cat) || '') : '') + '</span>';
    }
    function scoresHTML(v) {
      var t = v.turn, order = drv.seats.map(function (s, i) { return i; }).sort(function (a, b) { return (v.scores[b] || 0) - (v.scores[a] || 0); });
      return order.map(function (i) {
        var s = drv.seats[i], dr = t && t.drawers.indexOf(i) >= 0, ok = t && t.guessed.some(function (x) { return x.seat === i; });
        var act = dr && t.drawers.length > 1 && t.active === i && v.phase === 'draw';
        return '<div class="dp-sc' + (dr ? ' dr' : '') + (ok ? ' ok' : '') + (i === drv.me ? ' me' : '') + (act ? ' act' : '') + (s.ai ? ' ai' : '') + '" data-i="' + i + '" style="' + DP.pcs(i) + '">' + DP.face(s, 30) + '<span><b>' + esc(s.name) + '</b><small>' + (dr ? (act ? '正在畫' : '畫家') : ok ? '猜中了' : (s.ai ? 'AI' + (s.persona ? ' ・ ' + esc(s.persona.zh) : '') : '')) + '</small></span><strong>' + (v.scores[i] || 0) + '</strong></div>';
      }).join('');
    }
    function chatHTML(v) {
      var items = v.chat.map(function (c) { return { at: c.at, c: c }; }).concat(v.lines.filter(function (l) { return !DP.SET.mute[(drv.seats[l.seat] && drv.seats[l.seat].person && drv.seats[l.seat].person.id) || '']; }).map(function (l) { return { at: l.at, l: l }; }));
      items.sort(function (a, b) { return a.at - b.at; });
      return items.slice(-60).map(function (x) {
        if (x.l) return '<p class="dp-cl line"><b>' + esc(name(x.l.seat)) + '</b>' + (drv.seats[x.l.seat] && drv.seats[x.l.seat].ai ? '<em class="dp-tag ai">AI</em>' : '') + '<span>' + esc(x.l.text) + '</span>' + (x.l.demo ? '<small class="dp-demo">示範</small>' : '') + '</p>';
        var c = x.c;
        if (c.kind === 'correct') return '<p class="dp-cl ok">' + ic('check') + '<b>' + esc(name(c.seat)) + '</b> 猜中了！<em>+' + c.pts + '</em></p>';
        if (c.kind === 'known') return '<p class="dp-cl known"><b>' + esc(name(c.seat)) + '</b><span>' + esc(c.text) + '</span><small>只有知道答案的人看得到</small></p>';
        if (c.kind === 'sys') return '<p class="dp-cl sys">' + esc(c.text) + '</p>';
        return '<p class="dp-cl"><b>' + esc(name(c.seat)) + '</b><span>' + esc(c.text) + '</span></p>';
      }).join('');
    }
    var lastScores = '', lastChat = '', sending = false, composing = false;
    function paintScores(v) {
      var sc = $('[data-k=scores]', scr), html = scoresHTML(v);
      if (!sc || lastScores === html) return;
      lastScores = html;
      sc.innerHTML = html; DP.hydrate(sc);
    }
    function paintInfo(v) {
      var ttl = $('[data-k=ttl]', scr); if (!ttl) return;
      var t = v.turn;
      ttl.innerHTML = v.phase === 'done' ? '<small>你畫我猜 ・ ' + v.T + ' 輪</small><h1>' + esc(m.zh) + '</h1>' : '<small>' + esc(m.zh) + (t ? ' ・ 第 ' + (t.n + 1) + ' / ' + v.T + ' 輪' : '') + '</small><h1>' + (t ? (isDrawer(v) ? '輪到你畫' : esc(t.drawers.map(name).join('、')) + ' 在畫') : '') + '</h1>';
      // 將題目放到畫家的標題。使用伺服器已公開的提示狀態，不推測隱藏題目。
      if (v.phase === 'draw' && isDrawer(v) && v.hint && v.hint.open && t.word) {
        ttl.innerHTML = '<small>第 ' + (t.n + 1) + ' / ' + v.T + ' 輪 · ' + esc(DP.catZh(v.hint.cat) || '你畫我猜') +
          '</small><h1><span>畫</span>' + esc(t.word) + '</h1>';
      }
      var pb = $('[data-a=pause]', scr); if (pb) pb.hidden = v.phase === 'done';
      $('[data-k=hint]', scr).innerHTML = hintHTML(v);
      paintScores(v);
      var chat = $('[data-k=chat]', scr), atEnd = chat.scrollTop + chat.clientHeight >= chat.scrollHeight - 30;
      var chatText = chatHTML(v) || '<p class="dp-cl sys">' + (v.phase === 'draw' && isDrawer(v) ? '這裡會顯示大家猜的答案。畫家和猜中的玩家可以互相聊天。' : '把答案打在下方。猜中後的訊息，只有知道答案的人看得到。') + '</p>';
      if (lastChat !== chatText) {
        chat.innerHTML = lastChat = chatText;
        if (atEnd) chat.scrollTop = chat.scrollHeight;
      }
      var form = $('[data-k=form]', scr), inp = $('[data-k=msg]', scr), mine = isDrawer(v), knowsIt = v.hint && v.hint.open;
      inp.placeholder = v.watch ? (v.phase === 'draw' ? '觀戰中：畫的時候不能猜，其他時候可以聊天' : '聊天') : v.phase === 'draw' ? (mine ? '畫家說話只有猜中的人看得到' : v.turn && v.turn.helper === drv.me ? '你替角色出題，這一輪不能猜' : knowsIt ? '猜中了！說的話只有知道答案的人看得到' : '猜猜看…') : '聊天';
      inp.disabled = !!(v.paused || (v.watch && v.phase === 'draw'));
      inp.setAttribute('aria-label', inp.placeholder);
      form.querySelector('button').disabled = sending || inp.disabled;
      form.classList.toggle('drawer', !!mine);
      var tools = $('[data-k=tools]', scr);
      tools.innerHTML = (v.phase === 'done' ? '<button type="button" class="dp-btn sm ghost dp-chattog" data-a="chattog" aria-expanded="' + chatOpen + '">' + ic('chat') + (chatOpen ? '收起聊天' : '打開聊天（' + v.chat.length + '）') + '</button>' : '') +
        (v.phase === 'draw' && !mine && !v.watch && !(v.turn && v.turn.helper === drv.me) ? '<button type="button" class="dp-btn sm ghost" data-a="report">' + ic('flag') + '檢舉這張畫</button>' : '') +
        (v.net >= 2 ? '<p class="dp-warn sm">連線不太穩，正在重新連上…</p>' : '');
    }
    function overlay(v) {
      var over = $('[data-k=over]', scr), t = v.turn; if (!over) return;
      if (v.phase === 'choose' && t) {
        over.hidden = false;
        if (isDrawer(v) && t.choices) over.innerHTML = '<div class="dp-choose"><h2>選一個詞來畫</h2><div class="dp-choices">' + t.choices.map(function (c, i) { return '<button type="button" class="dp-choice" data-a="choose" data-i="' + i + '"><b>' + esc(c.w) + '</b><small>' + esc(DP.catZh(c.cat) || '') + ' ・ ' + (LVZ[c.lv] || '') + '</small></button>'; }).join('') + '</div><p class="dp-note">時間到沒選，就幫你隨便挑一個。</p></div>';
        else over.innerHTML = '<div class="dp-choose wait">' + DP.face(drv.seats[t.drawers[0]], 64) + '<h2>' + esc(name(t.drawers[0])) + ' 正在挑題目</h2><p>' + (t.drawers.length > 1 ? '和 ' + esc(name(t.drawers[1])) + ' 一起畫' : '準備好猜了嗎？') + '</p></div>';
        DP.hydrate(over);
      } else if (v.phase === 'reveal' && t) {
        over.hidden = false;
        var dpts = t.reported ? 0 : t.guessed.length * E.SCORE.drawerEach + (t.all ? E.SCORE.allBonus : 0);
        over.innerHTML = '<div class="dp-reveal">' + (t.reported ? '<p class="dp-warn">這一輪因為檢舉（' + esc(t.reported) + '）提前結束，畫家不計分。</p>' : '') + '<small>答案是</small><h2>' + esc(t.word || '') + '</h2>' +
          (t.guessed.length ? '<ol class="dp-gotit">' + t.guessed.map(function (x) { return '<li>' + DP.face(drv.seats[x.seat], 28, x.seat) + '<b>' + esc(name(x.seat)) + '</b><em>+' + x.pts + '</em></li>'; }).join('') + '</ol>' : '<p>這一輪沒有人猜中</p>') +
          '<p class="dp-drpts">' + esc(t.drawers.map(name).join('、')) + ' ' + (dpts ? '+' + dpts : '+0') + (t.all ? '（全員猜中 +' + E.SCORE.allBonus + '）' : '') + '</p></div>';
        DP.hydrate(over);
      } else if (v.phase === 'done') {
        over.hidden = false; over.innerHTML = finalHTML(v); DP.hydrate(over);
      } else { over.hidden = true; over.innerHTML = ''; }
    }
    function finalHTML(v) {
      var rk = v.ranking || [];
      return '<div class="dp-final"><h2>結算</h2><ol class="dp-podium">' + rk.map(function (r) {
        return '<li class="r' + r.rank + (r.seat === drv.me ? ' me' : '') + '"><span class="dp-rk">' + r.rank + '</span>' + DP.face(drv.seats[r.seat], 40) + '<b>' + esc(name(r.seat)) + '</b><strong>' + r.score + '</strong></li>';
      }).join('') + '</ol>' + (rk.every(function (r) { return !r.score; }) ? '<p class="dp-note">這局沒有人得分。畫得再大膽一點，或換個簡單的題目再來一局吧。</p>' : '') + '<div class="dp-row center"><button type="button" class="dp-btn" data-a="gallery">' + ic('image') + '看這局的畫</button>' +
        (!drv.online ? '<button type="button" class="dp-btn pri" data-a="again">' + ic('refresh') + '再來一局</button><button type="button" class="dp-btn ghost" data-a="lobby">回大廳</button>'
          : (drv.host ? '<button type="button" class="dp-btn pri" data-a="again">' + ic('refresh') + '再來一局</button>' : '<button type="button" class="dp-btn pri" data-a="again">' + ic('users') + '回房間</button>') + '<button type="button" class="dp-btn ghost" data-a="lobby">離開房間</button>') +
        '</div>' + (drv.online && !drv.host ? '<p class="dp-note">房主按「再來一局」之後，大家會一起回到房間。</p>' : '') + '</div>';
    }
    function showScale(z) {
      var fit = $('[data-a=resetzoom]', scr);
      fit.textContent = Math.round(z * 100) + '%';
      fit.setAttribute('aria-label', '目前 ' + fit.textContent + '，恢復原尺寸');
      $('[data-a=shrink]', scr).disabled = z <= 1;
      $('[data-a=enlarge]', scr).disabled = z >= 6;
    }
    function mountBoard(v) {
      var t = v.turn, mine = isDrawer(v) && v.phase === 'draw', want = (mine ? 'draw' : 'view') + ':' + (t ? t.n : -1);
      if (padMode === want && pad) return;
      if (pad) { try { pad.destroy(); } catch (e) { /* 略過 */ } pad = null; }
      padMode = want;
      var host = $('[data-k=board]', scr); host.innerHTML = '';
      var lim = v.cfg.limit || {}, rule = m.rule || {};
      if (mine) {
        pad = C.mount(host, DP.board({
          paper: DP.SET.paper, blind: !!rule.blind, oneStroke: !!rule.oneStroke, brushes: lim.brushes || null, maxColors: lim.colors || 0, layers: lim.layers !== false,
          draw: drv.drawing(), onZoom: showScale,
          onOp: function (op, kind) { drv.op(op, kind); },
          onLive: drv.live ? function (part) { drv.live(part); } : null
        }));
        if (rule.blind) pad.flash('盲畫：你看不到自己畫了什麼，只看得到筆尖');
        if (rule.oneStroke) pad.flash('一筆畫：只能畫一筆');
      } else {
        pad = C.mount(host, { readonly: true, ui: false, draw: drv.drawing(), paper: DP.SET.paper, onZoom: showScale });
      }
      showScale(pad.zoom());
    }
    function relayLock(v) {
      if (!pad || !isDrawer(v) || v.phase !== 'draw' || !v.turn || v.turn.drawers.length < 2 || !(m.rule && m.rule.relay)) return;
      var mineNow = v.turn.active === drv.me;
      if (mineNow === pad.locked()) { pad.lock(!mineNow); pad.flash(mineNow ? '換你畫了！' : '換 ' + name(v.turn.active) + ' 畫了'); DP.sfx('tool'); }
    }
    function full() {
      var v = drv.view();
      if (v.turn && v.turn.n !== lastTurn) { lastTurn = v.turn.n; lastHint = ''; lastTick = -1; }
      // 猜題和公開聊天室的讀者不同，不讓沒送出的答案跨到下一階段。
      if (lastPhase === 'draw' && v.phase !== 'draw') $('[data-k=msg]', scr).value = '';
      if (v.phase !== lastPhase) {
        chatOpen = focusBoard = false;
        if (document.activeElement === $('[data-k=msg]', scr)) document.activeElement.blur();
        if (v.phase === 'draw') DP.sfx('start');
        if (v.phase === 'reveal') DP.sfx(v.turn && v.turn.guessed.length ? 'reveal' : 'timeup');
        if (v.phase === 'done') { DP.sfx('win'); finish(v); }
        lastPhase = v.phase;
      }
      scr.classList.toggle('is-drawer', !!(isDrawer(v) && v.phase === 'draw'));
      scr.classList.toggle('is-final', v.phase === 'done');
      scr.classList.toggle('is-drawing', v.phase === 'draw');
      scr.classList.toggle('has-prompt', !!(isDrawer(v) && v.phase === 'draw' && v.hint && v.hint.open && v.turn.word));
      scr.classList.toggle('focus-board', focusBoard);
      var fb = $('[data-a=focusboard]', scr);
      fb.hidden = v.phase !== 'draw';
      fb.setAttribute('aria-pressed', String(focusBoard));
      fb.title = focusBoard ? '回到完整畫面' : '專注畫布';
      fb.setAttribute('aria-label', fb.title);
      fb.innerHTML = ic(focusBoard ? 'collapse' : 'expand');
      scr.classList.toggle('chat-open', chatOpen);
      var toggle = $('.dp-drawer-chat', scr);
      toggle.setAttribute('aria-label', chatOpen ? '收起聊天' : '展開聊天');
      toggle.setAttribute('aria-expanded', String(chatOpen));
      toggle.innerHTML = ic(chatOpen ? 'close' : 'chat');
      paintInfo(v); overlay(v); mountBoard(v); relayLock(v); syncPause(v);
      // 剛猜中的人：分數牌跳一下
      var tk = v.turn ? v.turn.n : -1;
      (v.turn ? v.turn.guessed : []).forEach(function (x) { var k = tk + ':' + x.seat; if (okSeen[k]) return; okSeen[k] = 1; var el = $('.dp-sc[data-i="' + x.seat + '"]', scr); if (el && !DP.reduce) el.classList.add('pop'); });
    }
    function syncPause(v) {
      var on = !!(v.held && v.phase !== 'done'), el = $('.dp-pause', scr);
      $('.dp-ghead', scr).inert = on;
      $('.dp-gmain', scr).inert = on;
      if (on && !el) {
        el = document.createElement('div'); el.className = 'dp-pause'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '暫停');
        el.innerHTML = '<div class="dp-pausecard"><i class="dp-tape"></i>' + DP.art('guess', 'md') + '<h2>暫停中</h2><p>計時停住了，角色也會等你。</p>' +
          '<div class="dp-row center"><button type="button" class="dp-btn pri big" data-a="resume">' + ic('play') + '繼續</button><button type="button" class="dp-btn ghost" data-a="back">離開這一局</button></div></div>';
        scr.appendChild(el); DP.hydrate(el);
        var rb = $('[data-a=resume]', el); if (rb) try { rb.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
      } else if (!on && el) {
        el.remove();
        var pb = $('[data-a=pause]', scr); if (pb && !pb.hidden) pb.focus({ preventScroll: true });
      }
    }
    function finish(v) {
      if (recorded || drv.online && !drv.host && false) return; recorded = true;
      var rk = v.ranking || [], best = rk[0] ? rk[0].score : 0;
      var people = drv.seats.map(function (s, i) { return { id: s.me ? 'me' : (s.person && s.person.id) || s.id, name: s.name, avatar: s.avatar || (s.person && s.person.avatar) || '', ai: !!s.ai, points: v.scores[i] || 0, win: rk[0] && (v.scores[i] || 0) === best && best > 0 }; });
      var my = v.scores[drv.me] || 0;
      DP.record({ mode: v.mode, people: people, guess: { score: my, win: rk[0] && my === best && best > 0 }, text: '第 ' + ((rk.filter(function (r) { return r.seat === drv.me; })[0] || {}).rank || '-') + ' 名 ・ ' + my + ' 分' });
    }
    function gallery() {
      var turns = drv.turns ? drv.turns() : [];
      if (!turns.length) { DP.toast('這局還沒有畫'); return; }
      var s = DP.sheet('<div class="dp-gallery">' + turns.map(function (t, i) {
        return '<figure data-i="' + i + '"><div class="dp-gthumb">' + (t.draw ? '<img alt="" src="' + C.image(t.draw, { max: 360, type: 'image/webp', quality: 0.8 }) + '">' : '') + '</div><figcaption><b>' + esc(t.word) + '</b><small>' + esc(t.drawers.map(name).join('、')) + (t.drawers.some(function (d) { return drv.seats[d] && drv.seats[d].ai; }) ? ' <em class="dp-tag ai">AI</em>' : '') + (t.reported ? ' ・ 被檢舉' : '') + '</small></figcaption>' +
          '<button type="button" class="dp-btn sm" data-k="save" data-i="' + i + '">' + ic('star') + '存進作品集</button></figure>';
      }).join('') + '</div>', { title: '這局的畫', wide: true });
      s.el.onclick = function (e) {
        var b = e.target.closest('[data-k=save]'); if (!b) return;
        var t = turns[Number(b.dataset.i)]; if (!t || !t.draw) return;
        DP.Works.put({ id: 'w' + DP.uid(), kind: 'draw', title: t.word + '（' + t.drawers.map(name).join('、') + '）', draw: C.pack(t.draw), thumb: C.image(t.draw, { max: 360, type: 'image/webp', quality: 0.8 }), mode: m.id, t: Date.now(), pin: true })
          .then(function () { b.disabled = true; b.textContent = '存好了'; DP.sfx('submit'); }, function (er) { DP.toast(er.message || '存不進去'); });
      };
    }
    layout(); full();
    DP.hscroll($('[data-k=scores]', scr));
    unsub = drv.on(function (ev) {
      if (ev.type === 'op') { if (pad && padMode.indexOf('view') === 0) pad.addOp(ev.op); else if (pad && padMode.indexOf('draw') === 0 && ev.seat != null) pad.addOp(ev.op); if (ev.op && ev.op.t === 's') DP.sfx('draw', { v: 0.4, gain: 0.5 }); return; }
      if (ev.type === 'partial') { if (pad && (padMode.indexOf('view') === 0 || ev.seat != null)) pad.partial(ev.op); return; }
      if (ev.type === 'undo') { if (pad && (padMode.indexOf('view') === 0 || ev.seat != null)) { if (ev.u != null) pad.removeOp(ev.u); else pad.popOp(); } return; }
      if (ev.type === 'chat' && ev.correct != null) { if (ev.correct === drv.me) { DP.sfx('correct'); DP.buzz([10, 40, 10]); } else DP.sfx('hint', { gain: 0.6 }); }
      full();
    });
    clock = setInterval(function () {
      var v = drv.view(), tm = $('[data-k=timer]', scr); if (!tm || v.paused) return;
      var left = Math.max(0, Math.ceil((v.deadline - Date.now()) / 1000)), total = v.phase === 'choose' ? v.cfg.secs.choose : v.phase === 'draw' ? v.cfg.secs.draw : v.cfg.secs.reveal;
      tm.style.setProperty('--f', DP.clamp(left / (total || 1), 0, 1).toFixed(3)); tm.classList.toggle('hurry', left <= 10 && v.phase === 'draw'); tm.hidden = v.phase === 'done';
      var b = $('b', tm); if (b) b.textContent = left; tm.setAttribute('aria-label', '剩下 ' + left + ' 秒');
      if (v.phase === 'draw' && left <= 5 && left > 0 && left !== lastTick) { lastTick = left; DP.sfx('tick'); }
      // 提示多開一個字
      var hk = v.hint ? v.hint.mask.join('|') : '';
      if (v.phase === 'draw' && hk !== lastHint) { if (lastHint && !v.hint.open) DP.sfx('hint'); lastHint = hk; $('[data-k=hint]', scr).innerHTML = hintHTML(v); }
      relayLock(v);
      if (v.phase === 'draw' && v.turn && v.turn.drawers.length > 1) paintScores(v);
    }, 250);
    var answer = $('[data-k=msg]', scr), sendButton = $('[data-k=form] button', scr);
    // iOS 鍵盤會縮小 visual viewport，WebView 也可能已自行調整高度。
    function inputViewport() {
      var typing = document.activeElement === answer, vv = window.visualViewport;
      var covered = typing && vv && vv.scale === 1 ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0;
      scr.classList.toggle('is-typing', typing);
      scr.classList.toggle('has-keyboard', typing && (covered > 60 || innerHeight < 500));
      scr.classList.toggle('key-tight', typing && innerHeight - covered < 342);
      scr.style.setProperty('--dp-keyboard', Math.round(covered) + 'px');
    }
    answer.addEventListener('focus', inputViewport);
    answer.addEventListener('blur', inputViewport);
    if (window.visualViewport) {
      visualViewport.addEventListener('resize', inputViewport);
      visualViewport.addEventListener('scroll', inputViewport);
    }
    answer.addEventListener('compositionstart', function () { composing = true; });
    answer.addEventListener('compositionend', function () { composing = false; });
    answer.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (composing || e.isComposing || e.keyCode === 229 || e.repeat)) e.preventDefault();
    });
    scr.addEventListener('submit', function (e) {
      e.preventDefault();
      if (sending || composing || answer.disabled || drv.view().paused) return;
      var txt = DP.clip(answer.value, E.LIMITS.chat); if (!txt) return;
      var draft = answer.value, turn = lastTurn, phase = lastPhase;
      sending = true; sendButton.disabled = true; answer.value = '';
      function restore() {
        if (turn === lastTurn && phase === lastPhase && !answer.value) answer.value = draft;
      }
      Promise.resolve().then(function () { return drv.say(txt); }).then(function (r) {
        if (!scr.isConnected) return;
        if (!r) { restore(); return; }
        if (r.kind === 'correct') { DP.toast('猜中了！+' + r.pts + (r.typo ? '（有錯字也算）' : ''), { ms: 1800 }); }
        else if (r.kind === 'close') { DP.toast('很接近了！', { ms: 1500 }); DP.sfx('close'); }
        else if (r.kind === 'guess') { myGuesses++; DP.sfx('wrong', { gain: 0.5 }); }
        full();
      }, function () {
        if (!scr.isConnected) return;
        restore(); DP.toast('沒有送出去，請再試一次');
      }).finally(function () { sending = false; sendButton.disabled = answer.disabled; });
    });
    scr.onclick = function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return;
      var a = b.dataset.a;
      if (a === 'back') { leave(); return; }
      if (a === 'focusboard' && drv.view().phase === 'draw') {
        answer.blur(); chatOpen = false;
        focusBoard = !focusBoard; DP.sfx('tap'); full(); return;
      }
      if (focusBoard && pad && (a === 'enlarge' || a === 'shrink' || a === 'resetzoom')) {
        pad.zoom(a === 'enlarge' ? pad.zoom() * 1.5 : a === 'shrink' ? pad.zoom() / 1.5 : 1); return;
      }
      if (a === 'pause') { if (drv.pause && drv.pause(true)) { DP.sfx('tap'); full(); } return; }
      if (a === 'resume') { if (drv.pause) drv.pause(false); DP.sfx('tap'); full(); return; }
      if (a === 'chattog') { focusBoard = false; chatOpen = !chatOpen; if (!chatOpen) answer.blur(); DP.sfx('tap'); full(); if (chatOpen) { var ci = $('[data-k=msg]', scr); if (ci) try { ci.focus({ preventScroll: true }); } catch (x) { /* 略過 */ } } return; }
      if (a === 'choose') { if (drv.choose(Number(b.dataset.i))) { DP.sfx('choose'); full(); } }
      else if (a === 'report') {
        var s = DP.sheet('<p class="dp-p">檢舉之後這一輪會提前結束，畫家這一輪不計分。</p><div class="dp-acts">' + ['畫面上寫了答案', '不當的內容', '故意亂畫'].map(function (r) { return '<button type="button" class="dp-act" data-r="' + r + '">' + ic('flag') + '<b>' + r + '</b></button>'; }).join('') + '</div>', { title: '檢舉這張畫' });
        s.el.onclick = function (ev) {
          var r = ev.target.closest('[data-r]'); if (!r) return; s.close();
          var res = drv.report(r.dataset.r);
          if (res && typeof res.then === 'function') {
            res.then(function (st) {
              if (st === 'ended') DP.toast('過半的人檢舉了，這一輪先結束');
              else if (st === 'counted') DP.toast('收到你的檢舉；過半的猜題人檢舉，這一輪才會提前結束', { ms: 3200 });
              else if (st === 'already') DP.toast('你已經檢舉過這張畫了');
              else if (st === 'over') DP.toast('這一輪已經結束了');
            });
          } else if (res) DP.toast('收到檢舉，這一輪先結束'); else DP.toast('這一輪已經結束了');
        };
      }
      else if (a === 'gallery') gallery();
      else if (a === 'again') { if (drv.online) { drv.again(); return; } var v = drv.view(); drv.stop(); DP.show('guess', { cfg: v.cfg, seats: drv.seats }, { replace: true }); }
      else if (a === 'lobby') { DP.show('lobby', {}, { root: true }); }
    };
    var leaving = false;
    scr.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && (focusBoard || chatOpen) && !e.defaultPrevented && !e.isComposing && !drv.view().held) {
        e.preventDefault(); answer.blur(); chatOpen = focusBoard = false; full();
      }
    });
    function leave() {
      if (!drv.view().held && (focusBoard || (chatOpen && scr.classList.contains('is-drawer')))) {
        answer.blur(); focusBoard = chatOpen = false; full(); return;
      }
      var v = drv.view();
      if (v.phase === 'done') { leaving = true; DP.back(); return; }
      DP.confirm('離開這一局', drv.online ? '你可以用房間碼重新加入。' : '這一局會結束，分數不會記錄。', '離開', true).then(function (ok) { if (ok) { leaving = true; DP.back(); } });
    }
    return {
      back: function () { if (leaving) return true; leave(); return false; },
      leave: function () {
        if (window.visualViewport) {
          visualViewport.removeEventListener('resize', inputViewport);
          visualViewport.removeEventListener('scroll', inputViewport);
        }
        clearInterval(clock); if (unsub) unsub(); if (pad) { try { pad.destroy(); } catch (e) { /* 略過 */ } } drv.stop(); }
    };
  };

  DP.guessLocal = guessLocal;
  DP.guessPace = pace;
  DP.guessPlace = place;
})();
