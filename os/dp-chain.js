/* 傳話遊戲・傳話回合（os/dp-chain.js）
 * DP.SCREENS.chain：一回合一回合的畫面（寫題目、畫畫、看圖猜、憑記憶重畫、動畫的一幀、故事、漫畫的一格），交了之後等大家。
 * 全部交完（或時間到）就換下一頁；最後一頁交完進畫冊回放（dp-album.js）。
 *
 * 畫面只跟「司機」（driver）講話，本機和聯機用同一套畫面：
 *   drv.me            我的座位
 *   drv.seats         座位 [{ id, name, avatar, ai, persona? }]
 *   drv.view()        → { phase:'play'|'reveal', mode, cfg, step, steps, deadline, task（我這一回合要做的，DPEngine.chain.task 的格式）, waiting:[座位] }
 *   drv.submit(payload) → Promise<bool>　drv.draft(payload) 時間到時拿去補交　drv.endNow()（無限接龍的房主）
 *   drv.books()       → 畫冊（reveal 之後）　drv.on(fn) 訂閱變化（回傳取消函式）　drv.stop()
 *   drv.host          我是不是房主　drv.online 是不是聯機
 * DP.chainLocal(o) 是本機的司機：規則跑 DPEngine，AI 角色用 DPAI，時間到用草稿補交；畫面切到背景時暫停計時。
 */
(function () {
  'use strict';
  var DP = window.DP; if (!DP) return;
  var E = DP.E, C = DP.C, AI = DP.AI, esc = DP.esc, $ = DP.$, $$ = DP.$$, ic = DP.ic, BG = DP.BG;

  // ───────── 本機司機 ─────────
  function chainLocal(o) {
    var seats = o.seats, me = 0, listeners = [], stopped = false;
    var g = E.chain.create({ cfg: o.cfg, seats: seats, words: DP.words(), minor: DP.SET.minor });
    var token = BG && BG.token ? BG.token() : { cancelled: false, cancel: function () {} };
    var budget = BG && BG.budget ? BG.budget(24 + seats.length * 8) : null;
    var jobs = {}, drafts = {}, stepAt = Date.now(), pausedAt = 0, timer = 0, lines = [];
    var pace = { slow: 1.35, normal: 1, fast: 0.6 }[DP.SET.aiPace] || 1;
    function emit(ev) { listeners.slice().forEach(function (f) { try { f(ev || {}); } catch (e) { /* 略過 */ } }); }
    function R() { return Math.random(); }
    function fallback(i, kind) { return kind === 'write' ? '（沒有寫）' : kind === 'story' ? '（故事在這裡斷了一下）' : '（想不出來）'; }
    function startStep() {
      stepAt = Date.now(); jobs = {}; drafts = {};
      var secs = (g.deadline - stepAt) / 1000;
      seats.forEach(function (s, i) {
        if (!s.ai) return;
        var t = E.chain.task(g, i); if (!t) return;
        var tempo = (s.persona && s.persona.tempo) || 1;
        var frac = DP.clamp((0.28 + R() * 0.4) * tempo * pace, 0.12, 0.9);
        var job = jobs[i] = { ready: false, payload: null, at: stepAt + frac * secs * 1000, t: t };
        var tmo = Math.max(8000, Math.min(45000, secs * 1000 - 4000));
        AI.chainStep(s, t, { mode: g.mode, minor: DP.SET.minor, cats: g.cfg.cats.length ? g.cfg.cats : null, token: token, budget: budget, timeoutMs: tmo }).then(function (p) {
          if (stopped || g.step !== t.step) return;
          job.payload = p; job.ready = true;
          if (p && p.meta && p.meta.source === 'llm') job.llm = true;
        }, function () {
          if (stopped || g.step !== t.step) return;
          job.payload = { text: fallback(i, t.kind) }; job.ready = true;
        });
      });
    }
    function payloadOf(p) { if (!p) return {}; var o2 = {}; if (p.text != null) o2.text = p.text; if (p.draw) o2.draw = p.draw; if (p.img) o2.img = p.img; return o2; }
    function tick() {
      if (stopped || pausedAt || g.phase !== 'play') return;
      var now = Date.now(), changed = false;
      Object.keys(jobs).forEach(function (k) {
        var i = Number(k), j = jobs[k];
        if (!g.subs[i] && j.ready && now >= j.at) { if (E.chain.submit(g, i, payloadOf(j.payload), now)) { changed = true; maybeLine(i, 'done'); } }
      });
      if (now >= g.deadline) {
        // 時間到：AI 沒畫完的用它目前的進度（沒有就空白），我用草稿
        Object.keys(jobs).forEach(function (k) { if (!g.subs[k] && jobs[k].ready) drafts[k] = payloadOf(jobs[k].payload); });
        E.chain.timeUp(g, drafts, now, fallback); changed = true;
        emit({ type: 'timeup' });
      }
      if (changed) emit({ type: 'sub' });
      if (E.chain.allIn(g)) next();
    }
    var advancing = false;
    function next() {
      if (advancing) return; advancing = true;
      setTimeout(function () {
        advancing = false;
        if (stopped || !E.chain.allIn(g)) return;
        E.chain.advance(g, Date.now());
        if (g.phase === 'reveal') { emit({ type: 'reveal' }); return; }
        startStep(); emit({ type: 'step' });
      }, 700);
    }
    // 角色偶爾說一句（不要太吵）：有接 AI 時第一回合用模型說，之後用固定台詞
    var spoke = 0;
    function maybeLine(i, ev) {
      var s = seats[i]; if (!s || !s.ai || s.mute || !DP.SET.lines) return;
      if (ev === 'done' && Math.random() > 0.28) return;
      var useLLM = spoke < 2 && DP.aiState() === 'ai';
      spoke++;
      AI.say(s, ev, { llm: useLLM, token: token, budget: budget, situation: '傳話遊戲第 ' + (g.step + 1) + ' 頁' }).then(function (r) {
        if (stopped || !r || !r.text) return;
        lines.push({ seat: i, text: r.text, demo: r.demo, at: Date.now() }); if (lines.length > 30) lines.shift();
        emit({ type: 'line', seat: i, text: r.text, demo: r.demo });
      });
    }
    // 暫停：畫面切到背景時自動停；玩家也可以按「暫停」（held），那就要按「繼續」才會走
    var held = false;
    function setPaused(on) {
      if (on) { if (!pausedAt) pausedAt = Date.now(); return; }
      if (!pausedAt) return;
      var d = Date.now() - pausedAt; pausedAt = 0;
      if (g.phase === 'play') { g.deadline += d; Object.keys(jobs).forEach(function (k) { jobs[k].at += d; }); }
      emit({ type: 'resume' });
    }
    function onVis() {
      if (stopped) return;
      if (document.hidden) setPaused(true);
      else if (!held) setPaused(false);
    }
    document.addEventListener('visibilitychange', onVis);
    startStep();
    timer = setInterval(tick, 250);
    setTimeout(function () { var ai = seats.map(function (s, i) { return s.ai ? i : -1; }).filter(function (i) { return i >= 0; }); if (ai.length) maybeLine(ai[Math.floor(Math.random() * ai.length)], 'start'); }, 900);
    return {
      me: me, seats: seats, host: true, online: false, g: g,
      view: function () {
        return { phase: g.phase, mode: g.mode, cfg: g.cfg, step: g.step, steps: g.S, deadline: g.deadline, paused: !!pausedAt, held: held,
          task: g.phase === 'play' ? E.chain.task(g, me) : null, waiting: g.phase === 'play' ? E.chain.waiting(g) : [], lines: lines.slice(-6) };
      },
      submit: function (p) {
        if (g.phase !== 'play') return Promise.resolve(false);
        var ok = E.chain.submit(g, me, p, Date.now());
        if (ok) {
          // 我交了：角色加快（已經想好的人在 0.6～2.4 秒內交）
          var now = Date.now();
          Object.keys(jobs).forEach(function (k) { var j = jobs[k]; j.at = Math.min(j.at, now + 600 + Math.random() * 1800); });
          emit({ type: 'sub' });
          if (E.chain.allIn(g)) next();
        }
        return Promise.resolve(ok);
      },
      draft: function (p) { drafts[me] = p; },
      /** 玩家按的暫停／繼續（只有本機的局有） */
      pause: function (on) { if (stopped || g.phase !== 'play') return false; held = !!on; if (held) setPaused(true); else if (!document.hidden) setPaused(false); emit({ type: 'pause', on: held }); return true; },
      endNow: function () { if (E.chain.endNow(g, Date.now())) { emit({ type: 'reveal' }); return true; } return false; },
      books: function () { return Promise.resolve(E.chain.books(g)); },
      on: function (f) { listeners.push(f); return function () { listeners = listeners.filter(function (x) { return x !== f; }); }; },
      stop: function () { stopped = true; clearInterval(timer); document.removeEventListener('visibilitychange', onVis); try { token.cancel(); } catch (e) { /* 略過 */ } listeners = []; }
    };
  }

  // ───────── 回合畫面 ─────────
  var KIND = {
    write: { t: '寫一個題目', s: '寫一句話，讓下一位畫出來' },
    draw: { t: '畫出來', s: '把上一位寫的畫出來（不能寫字喔）' },
    guess: { t: '看圖猜', s: '這張畫在畫什麼？寫下你的答案' },
    copy: { t: '憑記憶重畫', s: '仔細看幾秒，然後憑印象畫出來' },
    frame: { t: '畫下一幀', s: '照著上一幀描，動一點點' },
    story: { t: '接著寫故事', s: '看圖，寫出故事的下一句' },
    panel: { t: '畫下一格漫畫', s: '接著上一格畫下去，可以加一句對白' }
  };
  DP.SCREENS.chain = function (p) {
    var drv = p.drv || chainLocal({ cfg: p.cfg, seats: p.seats });
    var m = E.mode(drv.view().mode), scr = document.createElement('div'); scr.className = 'dp-scr dp-play'; DP.view().appendChild(scr);
    var pad = null, peekT = 0, clock = 0, lastStep = -1, lastTick = -1, done = false, unsub = null, bubbles = {}, painted = null;
    function seatName(i) { var s = drv.seats[i]; return s ? s.name : ''; }
    function paintTop(v) {
      var left = Math.max(0, Math.ceil((v.deadline - Date.now()) / 1000)), secs = v.task ? v.task.secs : 60, frac = DP.clamp(left / secs, 0, 1);
      return '<header class="dp-head dp-phead"><button type="button" class="dp-ib dp-back" data-a="back" aria-label="返回">' + ic('back') + '</button>' +
        '<div class="dp-ttl"><small>' + esc(m.zh) + (m.endless ? '' : ' ・ 第 ' + (v.step + 1) + ' / ' + v.steps + ' 頁') + (m.endless ? ' ・ 第 ' + (v.step + 1) + ' 頁' : '') + '</small><h1>' + esc((KIND[v.task && v.task.kind] || KIND.write).t) + '</h1>' +
          (!m.endless && v.steps > 1 && v.steps <= 24 ? '<span class="dp-steps" aria-hidden="true">' + Array.apply(null, Array(v.steps)).map(function (_, i) { return '<i class="' + (i < v.step ? 'ok' : i === v.step ? 'cur' : '') + '"></i>'; }).join('') + '</span>' : '') + '</div>' +
        '<div class="dp-timer' + (left <= 10 ? ' hurry' : '') + (v.paused ? ' paused' : '') + '" style="--f:' + frac.toFixed(3) + '" role="timer" aria-label="剩下 ' + left + ' 秒">' + ic('clock') + '<b>' + left + '</b></div>' +
        (drv.pause && !drv.online && v.phase === 'play' ? '<button type="button" class="dp-ib" data-a="pause" aria-label="暫停">' + ic('pause') + '</button>' : '') +
        (m.endless && drv.host ? '<button type="button" class="dp-btn sm" data-a="end">收尾</button>' : '') + '</header>' +
        (v.net >= 2 ? '<p class="dp-warn dp-netwarn">連線不太穩，正在重新連上…（畫的東西會先留在這台裝置）</p>' : '') +
        '<div class="dp-seatbar">' + drv.seats.map(function (s, i) {
          var wait = v.waiting.indexOf(i) >= 0;
          return '<span class="dp-sb' + (wait ? '' : ' done') + (i === drv.me ? ' me' : '') + (s.ai ? ' ai' : '') + '" data-i="' + i + '" style="' + DP.pcs(i) + '" title="' + esc(s.name + (s.ai ? '（AI 角色）' : '') + (wait ? ' ・ 還在' + (v.task && E.isDrawKind(v.task.kind) ? '畫' : '寫') : ' ・ 交了')) + '">' + DP.face(s, 34) + '<i>' + (wait ? ic('pen') : ic('check')) + '</i></span>';
        }).join('') +
        (v.phase === 'play' ? '<span class="dp-sbn" aria-label="' + (drv.seats.length - v.waiting.length) + ' 個人交了，共 ' + drv.seats.length + ' 人"><b>' + (drv.seats.length - v.waiting.length) + '</b>/' + drv.seats.length + ' 交了</span>' : '') +
        // 角色說的話：排在頭像後面（不會蓋住題目），一次只留最新的一句
        Object.keys(bubbles).slice(-1).map(function (i) { var s = drv.seats[i] || {}; return '<q class="dp-bub' + (Date.now() - bubbles[i].at < 450 ? ' new' : '') + '" data-i="' + i + '" style="' + DP.pcs(i) + '">' + DP.face(s, 24) + '<b>' + esc(s.name || '') + '</b>' + (s.ai ? '<em class="dp-tag ai">AI</em>' : '') + '<span>' + esc(bubbles[i].text) + '</span>' + (bubbles[i].demo ? '<small class="dp-demo">示範</small>' : '') + '</q>'; }).join('') + '</div>';
    }
    // 這本畫冊是誰的、上一頁是誰做的、接下來傳給誰（本機的局才知道傳遞順序；聯機的局不顯示，不猜）
    function seatAt(t, step) { var g = drv.g; if (!g || !E.chain.seatFor || step < 0) return -1; var i = E.chain.seatFor(g, t.book, step); return i == null || !drv.seats[i] ? -1 : i; }
    function who(i, verbTxt) {
      var s = drv.seats[i]; if (!s) return '';
      return '<span class="dp-who" style="' + DP.pcs(i) + '">' + DP.face(s, 26) + '<b>' + esc(i === drv.me ? '你' : s.name) + '</b>' + (s.ai ? '<em class="dp-tag ai">AI</em>' : '') + (verbTxt ? '<span>' + esc(verbTxt) + '</span>' : '') + '</span>';
    }
    /** 畫完交給誰（本機的局才知道）：完成鍵旁邊的一行 */
    function handoff(t, v) {
      if (m.endless || t.step + 1 >= (v.steps || 0)) return '';
      var i = seatAt(t, t.step + 1); if (i < 0) return '';
      return '<span class="dp-handoff">畫完交給 ' + DP.face(drv.seats[i], 22, i) + '<b>' + esc(i === drv.me ? '你' : drv.seats[i].name) + '</b>' + (drv.seats[i].ai ? '<em class="dp-tag ai">AI</em>' : '') + '</span>';
    }
    function verbOf(k) { return E.isDrawKind(k) ? '畫' : k === 'guess' ? '猜' : k === 'story' ? '接著寫' : '寫'; }
    function routeHTML(t, v) {
      if (!drv.g || m.endless) return '';
      var out = [], n = Math.min(3, (v.steps || 0) - t.step - 1);
      for (var k = 1; k <= n; k++) { var i = seatAt(t, t.step + k); if (i < 0) return ''; out.push('<li style="' + DP.pcs(i) + '">' + DP.face(drv.seats[i], 34) + (drv.seats[i].ai ? '<i class="dp-rai" title="AI 角色">AI</i>' : '') + '<b>' + esc(i === drv.me ? '你' : drv.seats[i].name) + '</b><span>' + verbOf(E.kindAt(v.mode, t.step + k)) + '</span></li>'); }
      if (!out.length) return '';
      var rest = (v.steps || 0) - t.step - 1 - n;
      return '<section class="dp-route" aria-label="這本畫冊接下來傳給誰"><small>接下來傳給</small><ol>' + out.join('') +
        (rest > 0 ? '<li class="more"><i>+' + rest + '</i><b>還有 ' + rest + ' 頁</b><span>…</span></li>' : '') +
        '<li class="end">' + DP.art('book', 'sm') + '<b>一起翻開</b><span>畫冊</span></li></ol></section>';
    }
    // 第一頁的「這一局怎麼傳」：四個步驟（只在文字、圖畫交替的玩法顯示）
    function howStrip() {
      var st = [['words', '你寫一句'], ['pencil', '下一位畫'], ['guess', '再下一位猜'], ['book', '一起翻開']];
      return '<ol class="dp-howstrip" aria-label="這一局怎麼傳">' + st.map(function (x, i) { return '<li style="--d:' + i + '">' + DP.art(x[0], 'sm') + '<span>' + x[1] + '</span></li>'; }).join('') + '</ol>';
    }
    function prevBlock(t) {
      var pv = t.prev; if (!pv) return '';
      if (pv.text != null && !pv.draw) return '<div class="dp-prevtext"><small>上一位寫的</small><q>' + esc(pv.text) + '</q></div>';
      return '';
    }
    function paintTask() {
      var v = drv.view();
      if (v.phase === 'reveal') { toAlbum(); return; }
      var t = v.task;
      painted = t || null;
      if (pad) { try { pad.destroy(); } catch (e) { /* 略過 */ } pad = null; }
      clearTimeout(peekT);
      if (!t && v.watch) { scr.innerHTML = paintTop(v) + watchHTML(v); DP.hydrate(scr); return; }
      if (!t) { scr.innerHTML = paintTop(v) + '<div class="dp-wait"><p>等一下…</p></div>'; return; }
      if (t.done) { scr.innerHTML = paintTop(v) + waitHTML(v); DP.hydrate(scr); return; }
      var k = t.kind, info = KIND[k] || KIND.write, html = paintTop(v) + '<div class="dp-task k-' + k + '">';
      var isDraw = E.isDrawKind(k);
      // 題目／上一頁
      if (k === 'write') {
        if (m.flow === 'alt' && v.step === 0) html += howStrip();
        html += '<div class="dp-taskcard dp-wcard" style="' + DP.pcs(drv.me) + '"><div class="dp-cardtop">' + DP.art(m.flow === 'story' ? 'story' : 'words', 'md') +
          '<div><small>這是你的畫冊 ・ 第 ' + (v.step + 1) + ' 頁</small><p class="dp-ask">' + esc(m.flow === 'story' ? '寫下故事的第一句' : info.s) + '</p></div></div>' +
          (v.cfg.custom ? '<textarea class="dp-in big" data-k="text" maxlength="' + E.LIMITS.text + '" rows="3" placeholder="' + esc(m.flow === 'story' ? '從前從前，有一隻…' : '例如：一隻貓在洗衣機裡打瞌睡') + '"></textarea>' :
            '<div class="dp-given"><q data-k="given"></q><button type="button" class="dp-btn sm" data-a="reroll">' + ic('dice') + '換一題</button></div>') +
          '<div class="dp-row">' + (v.cfg.custom ? '<button type="button" class="dp-btn" data-a="idea">' + ic('sparkle') + '給我靈感</button>' : '') + '<span class="dp-count" data-k="count"></span><button type="button" class="dp-btn pri" data-a="submit">' + ic('check') + '完成</button></div></div>' + routeHTML(t, v);
      } else if (k === 'guess' || k === 'story') {
        var ps = seatAt(t, t.step - 1);
        html += '<div class="dp-taskcard dp-gcard"' + (ps >= 0 ? ' style="' + DP.pcs(ps) + '"' : '') + '><div class="dp-gart">' + (ps >= 0 ? '<div class="dp-cardby">' + who(ps, '畫的') + '</div>' : '') +
          '<div class="dp-prevwrap"><div class="dp-prevdraw" data-k="prev"></div><button type="button" class="dp-btn sm dp-replaybtn" data-a="replay">' + ic('play') + '看上一位怎麼畫</button></div></div>' +
          '<div class="dp-gans"><p class="dp-ask">' + esc(info.s) + '</p><input class="dp-in big" data-k="text" maxlength="' + E.LIMITS.text + '" placeholder="' + (k === 'story' ? '然後…' : '我覺得這是…') + '" enterkeyhint="done">' +
          '<div class="dp-row"><span class="dp-count" data-k="count"></span><button type="button" class="dp-btn pri" data-a="submit">' + ic('check') + '完成</button></div>' + routeHTML(t, v) + '</div></div>';
      } else {
        var topic = '';
        if (k === 'draw') topic = t.prev && t.prev.text != null ? t.prev.text : (t.secret || '');
        if ((k === 'copy' || k === 'frame' || k === 'panel') && t.secret) topic = t.secret;
        var ws = k === 'draw' && t.prev ? seatAt(t, t.step - 1) : -1;
        html += '<div class="dp-drawtop">' + (topic ? '<div class="dp-topic"' + (ws >= 0 ? ' style="' + DP.pcs(ws) + '"' : '') + '><small>' + (k === 'draw' ? '請畫出' : k === 'copy' ? '秘密題目' : k === 'frame' ? '動畫主題' : '漫畫主題') + (ws >= 0 ? '<span class="dp-topicby">' + DP.face(drv.seats[ws], 20) + esc(ws === drv.me ? '你' : drv.seats[ws].name) + (drv.seats[ws].ai ? '<em class="dp-tag ai">AI</em>' : '') + ' 寫的</span>' : '') + '</small><q>' + esc(topic) + '</q></div>' : '') +
          (k === 'panel' && t.prev && t.prev.draw ? '<div class="dp-prevpanel"><div class="dp-prevdraw sm" data-k="prev"></div><q>' + esc(t.prev.text || '（沒有對白）') + '</q></div>' : '') +
          (k === 'frame' && t.prev ? '<label class="dp-mini"><input type="checkbox" data-k="onion" checked><span>描圖紙（看得到上一幀）</span></label>' : '') +
          rulesHTML(t.rules) + '</div>' +
          '<div class="dp-board play" data-k="board"></div>' +
          (k === 'panel' ? '<input class="dp-in" data-k="text" maxlength="' + E.LIMITS.caption + '" placeholder="這一格的對白（可以不寫）">' : '') +
          '<div class="dp-row dp-submitrow"><span class="dp-count">' + handoff(t, v) + '<span>' + esc(info.s) + '</span></span><button type="button" class="dp-btn pri" data-a="submit">' + ic('check') + '完成</button></div>' +
          (k === 'copy' && t.prev && t.prev.draw ? '<div class="dp-peek" data-k="peek"><div class="dp-peekcard"><div class="dp-peekh"><small>記住它！</small><b class="dp-peekn" data-k="peekn" role="timer" aria-label="記憶倒數">' + (t.rules.peek || 8) + '</b></div><div class="dp-prevdraw" data-k="peekdraw"></div><p class="dp-note">時間到畫面就收起來，憑印象畫出來</p><div class="dp-row center">' + (drv.pause && !drv.online ? '<button type="button" class="dp-btn sm ghost" data-a="pause">' + ic('pause') + '暫停</button>' : '') + '<button type="button" class="dp-btn sm" data-a="peekdone">記住了</button></div></div></div>' : '');
      }
      html += '</div>';
      scr.innerHTML = html; DP.hydrate(scr);
      // 上一頁的畫
      var pv = $('[data-k=prev]', scr); if (pv && t.prev && t.prev.draw) showDraw(pv, t.prev.draw, false);
      var dft = t.draft || null;
      if (isDraw) { mountPad(t, v); if (dft && dft.draw && pad && dft.draw.ops && dft.draw.ops.length) { try { pad.load(dft.draw); } catch (e) { /* 略過 */ } } }
      if (k === 'write' && !v.cfg.custom) { if (dft && dft.text) { var gq = $('[data-k=given]', scr); if (gq) { gq.textContent = dft.text; gq.dataset.v = dft.text; } } else reroll(); }
      var inp = $('[data-k=text]', scr);
      if (inp && dft && dft.text && !inp.value) inp.value = dft.text;
      if (inp) { inp.addEventListener('input', function () { count(); drv.draft({ text: inp.value }); }); count(); if (k !== 'panel') setTimeout(function () { try { inp.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 120); }
      if (k === 'copy' && t.prev && t.prev.draw) startPeek(t);
    }
    function paint() { paintTask(); syncPause(); }
    function rulesHTML(r) {
      var a = [];
      if (r.fade) a.push('<span class="dp-rule">' + ic('eye') + '筆跡畫完會慢慢消失</span>');
      if (r.oneStroke) a.push('<span class="dp-rule">' + ic('pen') + '只能畫一筆</span>');
      if (r.palette) a.push('<span class="dp-rule">' + r.palette.map(function (c) { return '<i style="background:' + c + '"></i>'; }).join('') + '只能用這三色</span>');
      return a.length ? '<div class="dp-rules">' + a.join('') + '</div>' : '';
    }
    function count() {
      var inp = $('[data-k=text]', scr), c = $('[data-k=count]', scr); if (!inp || !c) return;
      var n = DP.chars(inp.value).length, max = Number(inp.getAttribute('maxlength')) || 60; c.textContent = n + ' / ' + max;
    }
    function showDraw(el, d, replay) {
      el.innerHTML = '';
      var r = C.mount(el, { readonly: true, ui: false, draw: replay ? C.empty(d.bg) : d });
      el._pad = r;
      if (replay) setTimeout(function () { r.play(d, { speed: 2.2 }); }, 50);
      return r;
    }
    function mountPad(t, v) {
      var host = $('[data-k=board]', scr), lim = v.cfg.limit || {};
      var opts = DP.board({
        paper: DP.SET.paper, oneStroke: !!t.rules.oneStroke, fade: !!t.rules.fade, colors: t.rules.palette || null,
        brushes: lim.brushes || null, maxColors: t.rules.palette ? 0 : (lim.colors || 0), layers: lim.layers !== false,
        onChange: function () { drv.draft(drawPayload()); }
      });
      pad = C.mount(host, opts);
      if (t.kind === 'frame' && t.prev && t.prev.draw) pad.onion(t.prev.draw, 0.28);
      var on = $('[data-k=onion]', scr); if (on) on.onchange = function () { pad.onion(on.checked ? t.prev.draw : null, 0.28); };
    }
    function drawPayload() {
      if (!pad) return {};
      var d = pad.toJSON(), out = { draw: d };
      try { out.img = C.image(d, { max: 320, type: 'image/webp', quality: 0.8 }); } catch (e) { /* 略過 */ }
      var cap = $('[data-k=text]', scr); if (cap && drv.view().task && drv.view().task.kind === 'panel') out.text = cap.value;
      return out;
    }
    function startPeek(t) {
      var box = $('[data-k=peek]', scr), n = t.rules.peek || 8, nEl = $('[data-k=peekn]', scr);
      showDraw($('[data-k=peekdraw]', scr), t.prev.draw, false);
      if (pad) pad.lock(true);
      // 暫停（按了暫停或切到背景）時記憶倒數也停住；繼續後重新給滿這一秒
      var held = false;
      function stepPeek() {
        if (done) return;
        if (drv.view().paused) { held = true; peekT = setTimeout(stepPeek, 250); return; }
        if (held) { held = false; peekT = setTimeout(stepPeek, 1000); return; }
        n--; if (nEl) nEl.textContent = Math.max(0, n);
        if (n <= 0) { endPeek(); return; }
        peekT = setTimeout(stepPeek, 1000);
      }
      peekT = setTimeout(stepPeek, 1000);
      function endPeek() { clearTimeout(peekT); if (box) box.remove(); if (pad) { pad.lock(false); pad.fit(); } DP.sfx('page'); }
      scr._endPeek = endPeek;
    }
    function reroll() {
      var Wd = DP.words(), q = $('[data-k=given]', scr); if (!q) return;
      var list = Wd && Wd.suggest ? Wd.suggest(1, { minor: DP.SET.minor, cats: drv.view().cfg.cats.length ? drv.view().cfg.cats : null }) : [];
      var t = list[0] || '一隻貓在洗衣機裡打瞌睡';
      q.textContent = t; q.dataset.v = t; drv.draft({ text: t });
    }
    function idea() {
      var Wd = DP.words(), inp = $('[data-k=text]', scr); if (!inp) return;
      var custom = DP.customWords(), list = Wd && Wd.suggest ? Wd.suggest(3, { minor: DP.SET.minor, cats: drv.view().cfg.cats.length ? drv.view().cfg.cats : null }) : [];
      if (custom.length && Math.random() < 0.4) list.unshift(custom[Math.floor(Math.random() * custom.length)]);
      var s = DP.sheet('<div class="dp-ideas">' + list.slice(0, 4).map(function (x) { return '<button type="button" class="dp-idea" data-v="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div><button type="button" class="dp-btn wide" data-v="">' + ic('refresh') + '再給我幾個</button>', { title: '給我靈感' });
      s.el.onclick = function (e) {
        var b = e.target.closest('[data-v]'); if (!b) return;
        if (!b.dataset.v) { s.close(); idea(); return; }
        inp.value = b.dataset.v; count(); drv.draft({ text: inp.value }); s.close();
      };
    }
    function watchHTML(v) {
      var w = v.waiting || [];
      return '<div class="dp-wait">' + DP.art('book', 'lg') + '<h2>你在觀戰</h2><p>大家正在傳第 ' + (v.step + 1) + ' 頁。畫冊打開的時候，你也會跟著一起看。</p>' +
        '<div class="dp-waitlist">' + drv.seats.map(function (s, i) { var ok = w.indexOf(i) < 0; return '<span class="' + (ok ? 'ok' : '') + '">' + DP.face(s, 40) + '<small>' + esc(s.name) + '</small><i>' + (ok ? ic('check') : '<em class="dp-dots"><b></b><b></b><b></b></em>') + '</i></span>'; }).join('') + '</div></div>';
    }
    function waitHTML(v, still) {
      var w = v.waiting.filter(function (i) { return i !== drv.me; }), n = drv.seats.length, got = n - v.waiting.length, t = v.task;
      var nx = t && !m.endless && t.step + 1 < v.steps ? seatAt(t, t.step + 1) : -1;
      var mine = sent && t && sent.step === t.step ? sent : null, slip = '';
      if (mine && mine.img) slip = '<figure class="dp-slip is-draw"><img alt="你交出去的畫" src="' + esc(mine.img) + '"><figcaption>你交出去的這一頁</figcaption></figure>';
      else if (mine && mine.text) slip = '<figure class="dp-slip"><figcaption>你交出去的這一頁</figcaption><q>' + esc(mine.text) + '</q></figure>';
      return '<div class="dp-wait"><div class="dp-waitcard' + (still ? ' still' : '') + (slip ? ' has-slip' : '') + '">' + (slip ? '<div class="dp-slipwrap">' + slip + '<h2 class="dp-stamp' + (still ? ' still' : '') + '">交出去了！</h2></div>' : '<div class="dp-waitart">' + DP.art('pencil', 'lg') + '</div><h2 class="dp-stamp' + (still ? ' still' : '') + '">交出去了！</h2>') +
        '<p class="dp-waitmsg">' + (w.length ? '還在等 ' + w.map(seatName).map(esc).join('、') : '大家都交了，翻到下一頁…') + '</p>' +
        '<div class="dp-wprog" role="progressbar" aria-label="交了幾個人" aria-valuemin="0" aria-valuemax="' + n + '" aria-valuenow="' + got + '"><i style="width:' + Math.round(got / Math.max(1, n) * 100) + '%"></i></div><p class="dp-wcount"><b>' + got + '</b> / ' + n + ' 交了</p>' +
        '<div class="dp-waitlist">' + drv.seats.map(function (s, i) { var ok = v.waiting.indexOf(i) < 0; return '<span class="' + (ok ? 'ok' : '') + '" style="' + DP.pcs(i) + '">' + DP.face(s, 40) + '<small>' + esc(i === drv.me ? '你' : s.name) + '</small><i>' + (ok ? ic('check') : '<em class="dp-dots"><b></b><b></b><b></b></em>') + '</i></span>'; }).join('') + '</div>' +
        (nx >= 0 ? '<p class="dp-wnext">下一頁輪到 ' + who(nx, verbOf(E.kindAt(v.mode, t.step + 1))) + '</p>' : '') + (t ? routeHTML(t, v) : '') +
        (drv.online ? '' : '<p class="dp-note">你交了以後，角色會加快速度。</p>') + '</div></div>';
    }
    function submit() {
      var v = drv.view(), t = v.task; if (!t || t.done) return;
      var payload;
      if (E.isDrawKind(t.kind)) {
        if (!pad) return;
        if (scr._endPeek && $('[data-k=peek]', scr)) { DP.toast('先記住上一張圖，再開始畫'); return; }
        payload = drawPayload();
        if (pad.isEmpty() && !confirmEmpty) { confirmEmpty = true; DP.toast('畫布是空的，再按一次「完成」就交出空白'); return; }
      } else {
        var inp = $('[data-k=text]', scr), given = $('[data-k=given]', scr);
        var txt = inp ? inp.value : given ? given.dataset.v : '';
        txt = DP.clip(txt, E.LIMITS.text);
        if (!txt) { DP.toast(t.kind === 'guess' ? '寫下你猜的答案' : '先寫點什麼'); return; }
        payload = { text: txt };
      }
      confirmEmpty = false;
      sent = { step: t.step, text: payload.text || '', img: payload.img || '' };
      drv.submit(payload).then(function (ok) { if (ok) { DP.sfx('submit'); DP.buzz(12); paint(); } else DP.toast('交不出去，再試一次'); });
    }
    var confirmEmpty = false, sent = null;
    function toAlbum() {
      if (done) return; done = true;
      clearInterval(clock); if (unsub) unsub();
      drv.books().then(function (books) {
        var album = DP.albumFrom({ mode: drv.view().mode, cfg: drv.view().cfg, seats: drv.seats, books: books, online: drv.online });
        DP.sfx('reveal');
        p.keep = !!drv.online;   // 聯機：畫冊回放還要用司機同步翻頁，交給畫冊畫面收
        DP.show('album', { album: album, fresh: true, drv: drv }, { replace: true });
      }, function (e) { DP.toast((e && e.message) || '畫冊讀不出來'); });
    }
    function refreshTop() {
      var v = drv.view(), head = $('.dp-phead', scr), bar = $('.dp-seatbar', scr);
      if (!head || !bar) return;
      var tmp = document.createElement('div'); tmp.innerHTML = paintTop(v);
      head.replaceWith(tmp.firstChild); bar.replaceWith(tmp.lastChild);
      DP.hydrate(scr); syncPause();
    }
    // ── 暫停（本機的局）：蓋一張紙在畫面上，計時和角色都停住 ──
    function syncPause() {
      var v = drv.view(), on = !!(v.held && v.phase === 'play'), el = $('.dp-pause', scr);
      if (on && !el) {
        el = document.createElement('div'); el.className = 'dp-pause'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '暫停');
        el.innerHTML = '<div class="dp-pausecard"><i class="dp-tape"></i>' + DP.art('book', 'md') + '<small class="dp-pausek">' + esc(m.zh) + (m.endless ? '' : ' ・ 第 ' + (v.step + 1) + ' / ' + v.steps + ' 頁') + '</small><h2>暫停中</h2><p>計時停住了，角色也會等你。畫到一半的東西都還在。</p>' +
          '<div class="dp-row center"><button type="button" class="dp-btn pri big" data-a="resume">' + ic('play') + '繼續</button><button type="button" class="dp-btn ghost" data-a="back">離開這一局</button></div></div>';
        scr.appendChild(el); DP.hydrate(el);
        var rb = $('[data-a=resume]', el); if (rb) try { rb.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
      } else if (!on && el) el.remove();
    }
    unsub = drv.on(function (ev) {
      if (ev.type === 'reveal') { toAlbum(); return; }
      // 一次只留最新的一個泡泡，幾位角色同時說話也不會疊在一起
      if (ev.type === 'line') { bubbles = {}; bubbles[ev.seat] = { text: ev.text, demo: ev.demo, at: Date.now() }; refreshTop(); return; }
      if (ev.type === 'pause') { refreshTop(); return; }
      if (ev.type === 'timeup') { DP.sfx('timeup'); DP.buzz(30); }
      var v = drv.view();
      if (v.step !== lastStep) { lastStep = v.step; confirmEmpty = false; if (ev.type === 'step') DP.sfx('page'); paint(); return; }
      if (!painted && v.task) { paint(); return; }
      if (v.task && v.task.done) { var w = $('.dp-wait', scr); if (w) { var tmp = document.createElement('div'); tmp.innerHTML = waitHTML(v, true); w.replaceWith(tmp.firstChild); DP.hydrate(scr); } else paint(); }
      refreshTop();
    });
    lastStep = drv.view().step;
    paint();
    clock = setInterval(function () {
      var v = drv.view(); if (v.phase !== 'play' || v.paused) return;
      var left = Math.max(0, Math.ceil((v.deadline - Date.now()) / 1000));
      // 泡泡 5 秒後消失
      Object.keys(bubbles).forEach(function (k) { if (Date.now() - bubbles[k].at > 5000) delete bubbles[k]; });
      var tm = $('.dp-timer', scr);
      if (tm) { var secs = v.task ? v.task.secs : 60; tm.style.setProperty('--f', DP.clamp(left / secs, 0, 1).toFixed(3)); tm.classList.toggle('hurry', left <= 10); tm.classList.toggle('paused', !!v.paused); tm.setAttribute('aria-label', '剩下 ' + left + ' 秒'); var b = $('b', tm); if (b) b.textContent = left; }
      if (left <= 5 && left > 0 && left !== lastTick && v.task && !v.task.done) { lastTick = left; DP.sfx('tick'); if (left <= 3) DP.buzz(6); }
      $$('.dp-bub', scr).forEach(function (q) { if (!bubbles[q.dataset.i]) q.remove(); });
    }, 250);
    scr.onclick = function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return;
      var a = b.dataset.a;
      if (a === 'back') { leave(); return; }
      if (a === 'pause') { if (drv.pause && drv.pause(true)) { DP.sfx('tap'); syncPause(); } return; }
      if (a === 'resume') { if (drv.pause) drv.pause(false); DP.sfx('tap'); syncPause(); refreshTop(); return; }
      if (a === 'submit') submit();
      else if (a === 'idea') { DP.sfx('tap'); idea(); }
      else if (a === 'reroll') { DP.sfx('choose'); reroll(); }
      else if (a === 'replay') { var pv = $('[data-k=prev]', scr), t = drv.view().task; if (pv && t && t.prev && t.prev.draw) { DP.sfx('page'); showDraw(pv, t.prev.draw, true); } }
      else if (a === 'peekdone') { if (scr._endPeek) scr._endPeek(); }
      else if (a === 'end') DP.confirm('收尾', '這一頁大家都交了就算進去，沒交完的這一頁不算。然後一起看畫冊。', '收尾').then(function (ok) { if (ok && !drv.endNow()) DP.toast('至少要傳完一頁才能收尾'); });
    };
    scr.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.matches('input[data-k=text]') && !e.isComposing) { e.preventDefault(); submit(); } });
    function leave() {
      DP.confirm('離開這一局', drv.online ? '你的畫冊會由大家繼續傳下去；離開後可以從房間碼重新加入。' : '這一局會結束，畫到一半的畫冊不會保留。', '離開', true).then(function (ok) {
        if (!ok) return;
        done = true; DP.back();
      });
    }
    return {
      back: function () { if (done) return true; leave(); return false; },
      leave: function () { done = true; clearInterval(clock); clearTimeout(peekT); if (unsub) unsub(); if (pad) { try { pad.destroy(); } catch (e) { /* 略過 */ } } $$('.dp-prevdraw', scr).forEach(function (el) { if (el._pad) try { el._pad.destroy(); } catch (e) { /* 略過 */ } }); if (!p.keep) drv.stop(); }
    };
  };

  DP.chainLocal = chainLocal;
})();
