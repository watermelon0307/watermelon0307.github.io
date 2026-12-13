/* 迷霧劇場 —— 遊戲本體（os/mystery-play.js）
 *
 * 一局的畫面：上方是包廂（3D：MYS3D.booth；2.5D：CSS 畫的圓桌與房間；純文字：不畫），下方是主持人與大家的發言、搜證、投票。
 * 流程照 mystery-engine.js 的狀態機：入場 → 角色分配 → 閱讀劇本 → 自我介紹 → 第一輪搜證 → 集中討論 → 第二幕 → 自由調查與私聊 → 投票 → 結局 → 復盤。
 *   每個階段的進度（誰發言到哪裡、主持詞念完沒）放在 st.talk；每一步都自動存檔，離開後可以從「房間」繼續。
 * AI 玩家：有 AI 時每位各自一次呼叫（mystery-ai.js 的 system＋prompt，只有自己的角色本）；失敗就用劇本預寫的台詞接著玩，不會卡住。
 * 主持人的台詞照劇本念，不花 AI；只有「問主持人」的自由提問才可能呼叫一次。 */
(function () {
  'use strict';
  var M = window.MYS; if (!M) return;
  var E = M.E, AI = M.AI, esc = M.esc, ic = M.ic, $ = M.$;
  var FAST = /[?&#]fast\b/.test(location.search + location.hash) || !!window.MYS_FAST;
  var root = M.root, host = document.getElementById('mygame');
  var G = null;   // 目前這一局：{ st, sc, stage, alive, running, skip, typing, scene }

  // ═════════════════════ 小工具 ═════════════════════
  function R(id) { return G && E.roleOf(G.sc, id); }
  function nm(id) { var r = R(id); return r ? r.name : id === 'dm' ? '主持人' : ''; }
  function me() { return G.st.me; }
  function watch() { return G.st.opts.mode === 'watch'; }
  function T() { if (!G.st.talk) G.st.talk = {}; return G.st.talk; }
  function seatP(id) { var r = R(id), b = (G.st.opts.seatsBy || {})[id]; return { name: r ? r.name : id, color: r ? r.color : '#C9A15A', avatar: id === me() ? M.profile().avatar : b && b.avatar ? b.avatar : '' }; }
  function wait(ms) {
    return new Promise(function (res) {
      if (!G || !G.alive) return res();
      var d = FAST ? Math.min(ms, 15) : G.skip ? Math.min(ms, 60) : ms;
      var t = setTimeout(function () { G && (G.waker = null); res(); }, d);
      G.waker = function () { clearTimeout(t); G.waker = null; res(); };
    });
  }
  function readMs(text) { return M.reduced() ? 700 : Math.min(3800, 900 + Array.from(String(text || '')).length * 38); }
  function save(force) { if (!G) return; if (G.st.opts.autosave || force) { E.store().save(G.st); G.dirty = false; } else G.dirty = true; }
  function useAI() { return AI.state.s === 'ai' && !G.st.demo; }
  function areaName(id) { var a = E.areaOf(G.sc, id); return a ? a.name : ''; }
  function phName(p) { return (E.PH[p] || { zh: p }).zh; }
  function nextPh() { var L = E.phases(G.sc), i = L.indexOf(G.st.phase); return L[i + 1] || ''; }
  function shareable(id) {
    var st = G.st, c = E.clueOf(G.sc, id);
    return c && me() && E.knows(st, me(), id) && st.found[id] && !st.found[id].pub && (!c.puzzle || E.solvedBy(st, id, me()));
  }
  // 玩家的發言裡點名了誰（用來更新 AI 的懷疑）
  function stanceOf(text) {
    var hit = G.st.cast.filter(function (r) { return r !== me() && String(text).indexOf(nm(r)) >= 0; });
    return hit.length === 1 && /懷疑|兇手|說謊|可疑|是你|就是|騙|不對勁|藏/.test(text) ? hit[0] : '';
  }

  // ═════════════════════ 舞台（3D／2.5D／純文字；介面一樣） ═════════════════════
  var SLOT = [[16, 70], [84, 70], [30, 88], [70, 88], [50, 94], [8, 88], [92, 88], [50, 58]];
  var SLOT2 = [[20, 52], [50, 46], [80, 52], [28, 76], [72, 76], [50, 88], [10, 70], [90, 70]];
  function Stage25(el) {
    var cur = G.st.area, talk = {}, hl = '', props = [];
    function draw() {
      if (!G) return;
      var sc = G.sc, st = G.st, main = cur === sc.areas[0].id, list = props.filter(function (p) { return p.area === cur; });
      var seats = main ? st.cast.map(function (r, i) {
        var n = st.cast.length, ang = Math.PI / 2 + (i / n) * Math.PI * 2, x = 50 + Math.cos(ang) * 34, y = 47 + Math.sin(ang) * 17;
        return '<button class="s25-seat' + (talk[r] ? ' talk' : '') + (r === st.me ? ' you' : '') + '" data-a="g-seat" data-r="' + esc(r) + '" style="left:' + x.toFixed(1) + '%;top:' + y.toFixed(1) + '%;z-index:' + Math.round(y) + '">' + M.av(seatP(r)) + '<b>' + esc(nm(r)) + (r === st.me ? '<em>你</em>' : '') + '</b></button>';
      }).join('') : '';
      var S = main ? SLOT : SLOT2;
      var pr = list.map(function (p, i) {
        var s = S[i % S.length];
        return '<button class="s25-prop' + (p.locked ? ' locked' : '') + (p.found ? ' done' : '') + (hl === p.id ? ' hl' : '') + '" data-a="g-prop" data-p="' + esc(p.id) + '" style="left:' + s[0] + '%;top:' + s[1] + '%" aria-label="' + esc(p.label) + '">' + ic(p.locked ? 'lock' : p.kind) + '<small>' + esc(p.label) + '</small></button>';
      }).join('');
      el.innerHTML = '<div class="s25 t-' + esc(sc.theme) + (main ? ' main' : ' side') + ' act' + st.act + '"><div class="s25-wall"><i></i><i></i><i></i></div><div class="s25-floor"></div><div class="s25-lamp"></div>' +
        (main ? '<div class="s25-table"><i></i></div>' : '<div class="s25-room"></div>') +
        '<div class="s25-name"><small>' + (main ? 'MAIN ROOM' : 'AREA') + '</small><b>' + esc(areaName(cur)) + '</b></div>' + seats + pr + '</div>';
    }
    return {
      kind: '25d',
      setProps: function (p) { props = p || []; draw(); },
      highlight: function (id) { hl = id || ''; draw(); },
      goArea: function (id) { cur = id; draw(); },
      speak: function (id, on) { talk[id] = !!on; var b = el.querySelector('.s25-seat[data-r="' + id + '"]'); if (b) b.classList.toggle('talk', !!on); },
      setPhase: function (p) { el.setAttribute('data-phase', p); },
      fx: function (n, o) { return M.fx(n, o); },
      setView: function () {}, setHorror: function () {}, dispose: function () { el.innerHTML = ''; }
    };
  }
  function StageText() {
    return { kind: 'text', setProps: function () {}, highlight: function () {}, goArea: function () {}, speak: function () {}, setPhase: function () {}, fx: function (n, o) { return M.fx(n, o); }, setView: function () {}, setHorror: function () {}, dispose: function () {} };
  }
  // 遊戲階段 → 3D 包廂的燈光氣氛（mystery-3d.js 的 setPhase 名稱）
  var PH3D = { intro: 'intro', cast: 'intro', read1: 'read', talk: 'discuss', search1: 'search', discuss1: 'discuss', act2: 'default', search2: 'search', vote: 'vote', ending: 'ending', review: 'read' };
  // 復盤時舞台收起來：3D 直接釋放（省電），讓長內容佔滿畫面
  function foldStage() {
    if (!G || !G.stage || G.stage.kind !== '3d') return;
    try { G.stage.dispose(); } catch (e) { /* 略過 */ }
    G.stage = StageText(); var el = $('#gstage'); if (el) el.innerHTML = '';
  }
  function propList() {
    var st = G.st, sc = G.sc, who = me() || st.cast[0];
    return E.propsView(st, sc, who).map(function (p) { return { id: p.id, kind: p.kind, label: p.label, area: p.area, locked: p.locked, found: p.found }; });
  }
  function mountStage() {
    var el = $('#gstage'), st = G.st;
    if (G.stage) { try { G.stage.dispose(); } catch (e) { /* 略過 */ } G.stage = null; }
    if (st.opts.scene === 'text') { el.hidden = true; G.scene = 'text'; G.stage = StageText(); host.classList.add('textmode'); return Promise.resolve(); }
    el.hidden = false; host.classList.remove('textmode');
    G.stage = Stage25(el); G.scene = '25d'; G.stage.setProps(propList()); G.stage.setPhase(st.phase);
    if (st.opts.scene !== '3d' || !M.want3d('3d') || st.phase === 'review') return Promise.resolve();
    el.classList.add('loading');
    var g0 = G;
    return Promise.all([M.load3d(), M.vrmUrl()]).then(function (a) {
      el.classList.remove('loading');
      var D = a[0], vrm = a[1];
      if (!G || G !== g0 || !G.alive) return;
      if (!D) { G.why3d = M.D3.why; M.toast('3D 場景用不了，改用 2.5D（' + M.D3.why + '）'); return; }
      var sc = G.sc, box = document.createElement('div'); box.className = 'g-3d';
      try {
        var seats = st.cast.map(function (r) { var p = seatP(r); return { id: r, name: p.name, color: p.color, url: r === st.me && vrm ? vrm : undefined, you: r === st.me }; });
        var s3 = D.booth(box, {
          theme: sc.theme, areas: sc.areas.map(function (x) { return { id: x.id, name: x.name }; }), seats: seats, props: propList(),
          horror: { level: st.opts.horror.level, jump: st.opts.horror.jump },
          onProp: function (id) { propTap(id); }, onSeat: function (id) { seatTap(id); }, onArea: function (id) { if (!G) return; G.st.area = id; paint(); }, onReady: function () { }
        });
        if (!s3 || typeof s3.setProps !== 'function') throw new Error('booth 沒有回傳舞台');
        G.stage.dispose(); el.innerHTML = ''; el.appendChild(box);
        G.stage = { kind: '3d', s: s3,
          setProps: function (p) { try { s3.setProps(p); } catch (e) { /* 略過 */ } }, highlight: function (id) { try { s3.highlight(id); } catch (e) { /* 略過 */ } },
          goArea: function (id) { try { s3.goArea(id); } catch (e) { /* 略過 */ } }, speak: function (id, on) { try { s3.speak(id, on); } catch (e) { /* 略過 */ } },
          setPhase: function (p) { try { s3.setPhase(PH3D[p] || 'default'); } catch (e) { /* 略過 */ } },
          fx: function (n, o) { try { o = Object.assign({}, o); if (n === 'jump') o.mood = 'blackout'; else if (n === 'shift' && !o.mood) o.mood = 'tense'; if (o.duration == null && (n === 'memory' || n === 'reveal')) o.duration = FAST ? 150 : n === 'memory' ? 2600 : 4000; var r = s3.fx(n === 'jump' ? 'shift' : n, o); if (n === 'meta' || n === 'jump') return M.fx(n, o); return Promise.resolve(r).then(function () { return wait(FAST ? 0 : n === 'shift' ? 1400 : 300); }); } catch (e) { return M.fx(n, o); } },
          setView: function (v) { try { s3.setView(v); } catch (e) { /* 略過 */ } }, setHorror: function (h) { try { s3.setHorror(h); } catch (e) { /* 略過 */ } },
          dispose: function () { try { s3.dispose(); } catch (e) { /* 略過 */ } if (vrm) try { URL.revokeObjectURL(vrm); } catch (x) { /* 略過 */ } }
        };
        G.scene = '3d'; G.stage.setPhase(st.phase); G.stage.goArea(st.area);
      } catch (e) {
        try { console.warn('[迷霧劇場] 3D 包廂沒有啟動，改用 2.5D：' + (e && e.message)); } catch (x) { /* 略過 */ }
        G.why3d = '3D 包廂沒有啟動'; G.stage = Stage25(el); G.stage.setProps(propList()); G.stage.setPhase(st.phase); G.scene = '25d';
      }
    });
  }
  function fxPlay(name, o) {
    o = o || {};
    if (name === 'jump' && !(G.st.opts.horror.jump && G.st.opts.horror.level >= 2)) return Promise.resolve();
    return Promise.resolve(G.stage ? G.stage.fx(name, o) : M.fx(name, o));
  }
  // 恐怖演出點：依這一局的強度與突發驚嚇開關；不播的就只留一句旁白（強度太高的連旁白都不留）
  function horror(at) {
    var st = G.st, H = st.opts.horror, list = G.sc.horror.filter(function (h) { return h.at === at; }), played = 0;
    return list.reduce(function (p, h) {
      return p.then(function () {
        var key = at + ':' + h.fx; if (st.horrorDone[key]) return; st.horrorDone[key] = 1;
        if (h.level > H.level) return;
        if (h.fx === 'jump' && !H.jump) { if (h.text) E.log(st, 'dm', '', h.text, { quiet: true }); paint(); return; }
        played++;
        E.log(st, 'fx', '', h.text, { fx: h.fx }); paint();
        return fxPlay(h.fx, { text: h.text, clock: '21:00', mood: h.mood });
      });
    }, Promise.resolve()).then(function () { return played; });
  }

  // ═════════════════════ 開局、繼續、離開 ═════════════════════
  function open(st, sc) {
    if (G) close(true);
    if (M.book && M.book.G) M.book.close(true);
    G = { st: st, sc: sc, stage: null, alive: true, running: false, skip: false, typing: '', scene: '', why3d: '' };
    G.api = api();
    M.S.screen = 'game';
    if (M.S.hall) { try { M.S.hall.dispose(); } catch (e) { /* 略過 */ } M.S.hall = null; }
    host.innerHTML = '<header class="g-top"><button class="my-ib" data-a="g-menu" aria-label="選單">' + ic('list') + '</button><div class="g-tt" id="gtt"></div>' +
      '<button class="my-ib" data-a="g-hand" aria-label="我的線索">' + ic('note') + '<em class="g-badge" id="gbadge"></em></button><button class="my-ib" data-a="g-board" aria-label="推理面板">' + ic('board') + '</button></header>' +
      '<ol class="g-prog" id="gprog"></ol><div class="g-main"><div class="g-stage" id="gstage"></div><div class="g-panel" id="gpanel" aria-live="polite"></div></div><footer class="g-foot" id="gfoot"></footer>';
    host.hidden = false; root.classList.add('ingame');
    requestAnimationFrame(function () { host.classList.add('on'); });
    M.tabs.hidden = true;
    if (st.opts.sfx !== false) M.SND.ambient(sc.theme);
    if (st.phase !== 'intro' && st.phase !== 'cast' && Object.keys(st.ai).length === 0 && (st.me || watch())) AI.init(st, sc);
    mountStage().then(function () { if (G && G.stage) { G.stage.setProps(propList()); G.stage.goArea(G.st.area); } });
    paint();
    AI.check().then(function () { if (!G) return; if (st.demo === true && st.calls === 0 && st.phase === 'intro' && AI.state.s === 'ai' && !st.forceDemo) st.demo = false; paint(); run(); });
  }
  function close(silent) {
    if (!G) return;
    G.alive = false; if (G.waker) G.waker();
    save(true);
    try { if (G.stage) G.stage.dispose(); } catch (e) { /* 略過 */ }
    M.TTS.stop(); M.SND.stop();
    G = null; host.classList.remove('on'); root.classList.remove('ingame');
    host.hidden = true; host.innerHTML = '';
    M.closeSheet();
    if (!silent) { M.S.screen = ''; M.S.tab = 'rooms'; M.render(); }
  }
  function start(d) {
    var sc = M.normScript(d.sid); if (!sc) return M.toast('找不到這本劇本');
    if (sc.format === 'book') return M.book ? M.book.start(d, sc) : M.toast('書本格式的模組沒有載入');
    if (sc.mine && !sc.confirmed) return M.toast('這本劇本還沒有逐項確認');
    var st = E.create(sc, { mode: d.mode === 'watch' ? 'watch' : 'solo', n: d.n, scene: d.scene, voice: d.voice, sfx: d.sfx, whisper: d.whisper, autosave: d.autosave, diff: d.diff, horror: { level: +d.horror || 0, jump: !!d.jump }, seatsBy: d.seatsBy || {} });
    st.demo = AI.state.s !== 'ai'; st.forceDemo = false;
    save(true); open(st, sc); E.store().save(st);
  }
  function resume(id) {
    var st = E.store().load(id); if (!st) return M.toast('找不到這一局的存檔');
    var sc = M.normScript(st.sid); if (!sc) return M.toast('這一局的劇本已經不在了');
    if (st.book || sc.format === 'book') return M.book ? M.book.resume(st, sc) : M.toast('書本格式的模組沒有載入');
    open(st, sc);
  }

  // ═════════════════════ 主迴圈：自動推進到需要玩家動作為止 ═════════════════════
  function run() {
    if (!G || G.running) return;
    G.running = true; var g0 = G;
    function loop() {
      if (!G || G !== g0 || !G.alive) { g0.running = false; return; }
      Promise.resolve().then(step).then(function (r) {
        if (!G || G !== g0) return;
        save(); paint();
        if (r === 'again') loop(); else { G.running = false; G.skip = false; paint(); }
      }, function (e) {
        try { console.error('[迷霧劇場]', e); } catch (x) { /* 略過 */ }
        if (G) { G.running = false; paint(); M.toast('出了一點狀況，可以按「繼續」再試一次'); }
      });
    }
    loop();
  }
  function step() {
    var st = G.st, sc = G.sc, t = T(), ph = st.phase;
    if (!t.dm) return dmLines(((sc.flow[ph] || {}).say) || []).then(function () { t.dm = true; return enterFx(ph); }).then(function () { return 'again'; });
    switch (ph) {
      case 'talk': return turns(st.cast.filter(function (r) { return E.isAI(st, r) || r === st.me; }), 'talk');
      case 'discuss1': return turns(discussSeq(), 'discuss1');
      case 'search1': case 'search2': if (watch() && !t.auto) return autoSearch().then(function () { t.auto = true; return 'again'; }); return 'wait';
      case 'act2':
        if (!t.mem) { t.mem = true; var Rm = R(st.me); if (Rm && Rm.memory2) { E.log(st, 'memory', st.me, Rm.memory2); return fxPlay('memory', { text: '你想起了一件事……' }).then(function () { return 'again'; }); } }
        return 'wait';
      case 'vote': return voteStep();
      case 'ending': if (!t.cine) { t.cine = true; save(true); return cinematic().then(function () { return 'again'; }); } return 'wait';
      default: return 'wait';
    }
  }
  function discussSeq() { var st = G.st, n = (G.sc.flow.discuss1 || {}).rounds || 2, seats = st.cast.filter(function (r) { return E.isAI(st, r) || r === st.me; }), a = []; for (var i = 0; i < n; i++) a = a.concat(seats); return a; }
  function turns(seq, ph) {
    var t = T(); t.i = t.i || 0;
    if (t.i >= seq.length) return 'wait';
    var r = seq[t.i];
    if (r === G.st.me) return 'wait';   // 輪到玩家
    return speak(r, ph).then(function () { t.i++; return 'again'; });
  }
  // 主持人照稿念
  function dmLines(lines) {
    return lines.reduce(function (p, line) {
      return p.then(function () {
        if (!G || !G.alive) return;
        E.log(G.st, 'dm', '', line); paint();
        if (G.st.opts.voice) M.TTS.say(line, { rate: 1.02, pitch: 0.85 });
        return wait(readMs(line));
      });
    }, Promise.resolve());
  }
  function enterFx(ph) {
    var st = G.st;
    if (ph === 'act2') {
      if (G.stage) { G.stage.setProps(propList()); }
      return horror('act2').then(function (n) { if (!n) return fxPlay((G.sc.flow.act2 || {}).fx || 'shift', { text: '第二幕', mood: (G.sc.flow.act2 || {}).mood }); });
    }
    if (ph === 'search2' || ph === 'search1') return horror(ph);
    if (ph === 'vote' || ph === 'discuss1' || ph === 'talk') return horror(ph);
    return Promise.resolve();
  }
  // AI 發言：有 AI 就請它說（一位一次呼叫）；失敗或沒有 AI 就用預寫台詞
  function speak(r, ph, extra) {
    var st = G.st, sc = G.sc, g0 = G;
    G.typing = r; paint(); if (G.stage) G.stage.speak(r, true);
    var p = useAI() ? AI.request(AI.system(st, sc, r), AI.prompt(st, sc, r, ph, extra), { maxTokens: 240, timeoutMs: 40000 }).then(function (txt) {
      st.calls++; var o = AI.parse(st, sc, r, txt); if (o) o.ai = true; return o;
    }, function (e) { aiFail(e); return null; }) : wait(FAST ? 10 : 650 + Math.random() * 500).then(function () { return null; });
    return p.then(function (out) {
      if (!G || G !== g0) return;
      if (ph === 'vote') {
        var demo = out || AI.demoSay(st, sc, r, 'vote');
        var v = AI.aiVote(st, sc, r);
        if (demo.stance && demo.stance !== r && st.cast.indexOf(demo.stance) >= 0) v.target = demo.stance;
        if (v.target === r) v.target = st.cast.filter(function (x) { return x !== r; })[0];
        if (!out) demo.text = demo.text.replace(/我投給?[^。]*。$/, '') + '我投給' + nm(v.target) + '。';
        demo.stance = v.target; E.vote(st, r, v); out = demo;
      }
      if (!out) out = AI.demoSay(st, sc, r, ph);
      AI.commitSay(st, sc, r, out);
      (out.share || []).forEach(function (k) { if (E.isPublic(st, k)) paint(); });
      G.typing = ''; paint();
      if (st.opts.voice) M.TTS.say(out.text, { pitch: 0.8 + (st.cast.indexOf(r) % 4) * 0.16 });
      return wait(readMs(out.text)).then(function () { if (G && G.stage) G.stage.speak(r, false); });
    });
  }
  function aiFail(e) {
    var st = G.st, m = AI.errMsg(e);
    st.aiErrs = (st.aiErrs || 0) + 1;
    if (m.set || m.quota || st.aiErrs >= 3) { st.demo = true; E.log(st, 'sys', '', 'AI 沒有回應（' + m.msg + '）。這一局接下來改用劇本預寫的台詞，照樣能玩完。'); }
    M.toast(m.msg, 3400);
  }

  // ═════════════════════ 搜證 ═════════════════════
  function propTap(pid) {
    if (!G) return;
    var st = G.st, sc = G.sc, p = E.propOf(sc, pid); if (!p) return;
    if (st.area !== p.area) { st.area = p.area; if (G.stage) G.stage.goArea(p.area); }
    if (!E.canSearch(st)) { M.toast(E.areaOpen(st, sc, p.area) ? '「' + p.label + '」：現在不是搜證時間。' : '這個區域還沒打開。'); paint(); return; }
    if (watch()) return M.toast('觀劇模式：由 AI 搜證');
    if (G.running) return M.toast('等一下，大家還在說話');
    var res = E.search(st, sc, st.me, pid);
    if (res.code) return codePad(res.clue, pid);
    if (!res.ok) { M.SND.sfx('tick'); M.toast(res.msg); return; }
    afterFind(res.clue, pid);
  }
  function afterFind(cid, pid) {
    var st = G.st, sc = G.sc, c = E.clueOf(sc, cid), p = E.propOf(sc, pid);
    M.SND.sfx('clue'); AI.learnAll(st, sc);
    if (G.stage) { G.stage.setProps(propList()); G.stage.highlight(pid); }
    save(); paint();
    var first = p && !T()['area:' + p.area]; if (p) T()['area:' + p.area] = 1;
    var chain = Promise.resolve();
    if (first) chain = chain.then(function () { return horror('search:' + p.area); });
    chain.then(function () { return horror('clue:' + cid); }).then(function () {
      if (!G) return;
      if (M.board) M.board.card(G.api, cid, { fresh: true });
      return aiRound();
    }).then(function () { if (G) { save(); paint(); } });
  }
  // 玩家每搜一次，AI 也各搜一次（各自決定去哪）；第二幕偶爾私下交換情報、或私訊玩家
  function aiRound() {
    var st = G.st, sc = G.sc, seats = E.aiSeats(st);
    return seats.reduce(function (p, r) {
      return p.then(function () {
        if (!G || !E.canSearch(st) || (st.points[r] || 0) <= 0) return;
        AI.act(st, sc, r);
        if (st.phase === 'search2' && st.opts.whisper) aiWhisper(r);
        if (G.stage) G.stage.setProps(propList());
        paint();
        return wait(FAST ? 5 : 260);
      });
    }, Promise.resolve());
  }
  function aiWhisper(r) {
    var st = G.st, sc = G.sc, t = T();
    if (Math.random() < 0.22) {
      var o = st.cast.filter(function (x) { return x !== r && E.isAI(st, x); });
      var o2 = o[Math.floor(Math.random() * o.length)];
      if (o2) { var ex = AI.exchange(st, sc, o2, r); if (ex.give) { E.give(st, sc, o2, r, ex.give); E.log(st, 'sys', '', nm(r) + '和' + nm(o2) + '私下說了幾句話。'); AI.learnAll(st, sc); } }
    }
    // AI 主動私訊玩家（每局第二幕最多兩次）
    if (!watch() && st.me && !t.closing && (t.pmIn || 0) < 2 && Math.random() < 0.3) {
      var tp = AI.top(st, r, r), q = tp.id && tp.id !== st.me ? '我想私下問你：你覺得' + nm(tp.id) + '可信嗎？我手上有東西，想先聽聽你的看法。' : '你今晚八點以後一直在原本的地方嗎？我想先跟你對一下時間。';
      t.pmIn = (t.pmIn || 0) + 1; t.unread = t.unread || {}; t.unread[r] = 1;
      E.log(st, 'pm', r, q, { to: st.me });
      M.toast(nm(r) + '私訊了你', 2400);
    }
  }
  function autoSearch() {
    var st = G.st, sc = G.sc;
    function more() { return E.aiSeats(st).some(function (r) { return (st.points[r] || 0) > 0 && AI.pickSearch(st, sc, r); }); }
    var guard = 0;
    function loop() { if (!G || !more() || guard++ > 40) return Promise.resolve(); return aiRound().then(function () { return wait(FAST ? 5 : 500); }).then(loop); }
    return loop();
  }
  function endSearch() {
    var st = G.st, left = st.me ? st.points[st.me] || 0 : 0, t = T();
    if (left > 0 && !t.sure) { t.sure = 1; M.toast('你還有 ' + left + ' 次搜證機會。再按一次就結束搜證。'); paint(); return; }
    G.running = true; t.closing = 1; paint();
    autoSearch().then(function () { if (!G) return; G.running = false; goNext(); });
  }
  // 密碼鎖
  function codePad(cid, pid) {
    var c = E.clueOf(G.sc, cid);
    var h = '<div class="my-lockpad"><div class="lp-ic">' + ic('lock') + '</div><p class="my-p">' + esc(c.lock || '密碼鎖') + '</p><div class="lp-digits" id="lpd">' + Array(c.code.length + 1).join('<i></i>') + '</div>' +
      '<div class="lp-keys">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 'x', 0, 'ok'].map(function (k) { return '<button data-a="g-key" data-v="' + k + '"' + (k === 'ok' ? ' class="ok"' : '') + '>' + (k === 'x' ? '⌫' : k === 'ok' ? '開鎖' : k) + '</button>'; }).join('') + '</div>' +
      '<p class="my-note">開鎖成功會用掉 1 次搜證機會；輸錯不扣次數。密碼通常藏在別的線索裡。</p></div>';
    M.sheet(h, { title: '上鎖了', en: 'LOCKED' });
    G.pad = { cid: cid, pid: pid, v: '' };
  }
  M.on('click', 'g-key', function (b) {
    if (!G || !G.pad) return;
    var k = b.getAttribute('data-v'), P = G.pad, c = E.clueOf(G.sc, P.cid);
    if (k === 'x') P.v = P.v.slice(0, -1);
    else if (k === 'ok') {
      var r = E.tryCode(G.st, G.sc, G.st.me, P.cid, P.v);
      if (r.ok) { M.SND.sfx('lock'); M.closeSheet(); G.pad = null; M.award('locksmith'); afterFind(r.clue, P.pid); return; }
      M.SND.sfx('tick'); var d = $('#lpd'); if (d) { d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake'); } P.v = ''; M.toast(r.msg);
    } else if (P.v.length < c.code.length) { P.v += k; M.SND.sfx('tick'); }
    var el = $('#lpd'); if (el) el.innerHTML = Array.from({ length: c.code.length }, function (_, i) { return '<i>' + (P.v[i] ? '•' : '') + '</i>'; }).join('');
  });

  // ═════════════════════ 玩家的回合（自我介紹／討論） ═════════════════════
  function mySay(text, o) {
    o = o || {};
    var st = G.st, sc = G.sc; text = String(text || '').trim().slice(0, 200); if (!text) return false;
    var stc = o.stance != null ? o.stance : stanceOf(text);
    E.log(st, 'say', st.me, text, { stance: stc, me: true });
    AI.hear(st, sc, st.me, text, { stance: stc });
    return true;
  }
  function endMyTurn() { var t = T(); t.i = (t.i || 0) + 1; t.draft = ''; save(); paint(); run(); }
  function myTurn() { if (!G || G.running) return false; var st = G.st, t = T(); var seq = st.phase === 'talk' ? st.cast.filter(function (r) { return E.isAI(st, r) || r === st.me; }) : st.phase === 'discuss1' ? discussSeq() : []; return seq[t.i || 0] === st.me && (t.i || 0) < seq.length; }
  M.on('click', 'g-say', function () {
    if (!myTurn()) return;
    var ta = $('#gsay'), v = ta ? ta.value.trim() : '';
    if (!v) { M.toast('先寫一句話，或按「跳過」'); return; }
    mySay(v); endMyTurn();
  });
  M.on('click', 'g-say-def', function () {
    if (!myTurn()) return;
    var r = R(G.st.me), t = T(), key = G.st.phase === 'talk' ? '' : G.st.act >= 2 ? 'd2' : 'd1';
    var line = key ? (r.lines[key][(t.myLine = (t.myLine || 0)) % Math.max(1, r.lines[key].length)] || '我再想想。') : r.lines.intro;
    if (key) t.myLine++;
    var ta = $('#gsay'); if (ta) { ta.value = line; ta.focus(); }
  });
  M.on('click', 'g-pass', function () { if (!myTurn()) return; E.log(G.st, 'say', G.st.me, '（先聽大家說）', { me: true, pass: true }); endMyTurn(); });
  M.on('input', 'g-say-in', function (t) { if (G) T().draft = t.value; });
  // 公開線索
  M.on('click', 'g-share-pick', function () {
    var st = G.st, list = (st.know[st.me] || []).filter(shareable);
    if (!list.length) return M.toast('你手上沒有可以公開的線索（拼圖要先拼好）');
    M.sheet('<p class="my-note">公開之後，所有人都看得到這張線索。</p><div class="my-list">' + list.map(function (k) { var c = E.clueOf(G.sc, k); return '<button class="my-row pick" data-a="g-share" data-c="' + esc(k) + '"><span class="rw-ic">' + ic(c.kind === 'audio' ? 'recorder' : c.kind === 'photo' ? 'photo' : 'script') + '</span><span class="rw-tx"><b>' + esc(k + ' ' + c.title) + '</b><small>' + esc(areaName(c.area)) + '</small></span>' + ic('share') + '</button>'; }).join('') + '</div>', { title: '公開線索', en: 'SHARE' });
  });
  function doShare(k) {
    var st = G.st, sc = G.sc;
    if (!E.share(st, sc, st.me, k)) { M.toast('這張線索現在不能公開'); return false; }
    AI.honest(st, sc, st.me, k); AI.learnAll(st, sc); M.SND.sfx('page'); save(); paint();
    M.toast('公開了「' + E.clueOf(sc, k).title + '」');
    return true;
  }
  M.on('click', 'g-share', function (b) { var k = b.getAttribute('data-c'); M.closeSheet(); doShare(k); });
  // 當眾質問
  M.on('click', 'g-ask-pick', function () {
    if (!myTurn()) return;
    var st = G.st, others = st.cast.filter(function (r) { return r !== st.me; });
    M.sheet('<div class="my-fld"><span>要問誰</span><div class="my-seg" id="gaskwho">' + others.map(function (r, i) { return '<button data-a="g-ask-who" data-v="' + esc(r) + '" aria-pressed="' + (i === 0) + '">' + esc(nm(r)) + '</button>'; }).join('') + '</div></div>' +
      '<div class="my-chips">' + G.sc.topics.map(function (q) { return '<button data-a="g-ask-topic" data-v="' + esc(q) + '">' + esc(q) + '</button>'; }).join('') + '</div>' +
      '<textarea id="gaskq" class="my-ta" rows="2" maxlength="120" placeholder="想當眾問他什麼？"></textarea>', { title: '當眾質問', en: 'QUESTION', foot: '<button class="my-btn pri wide" data-a="g-ask">' + ic('send') + '問他</button>' });
    G.askWho = others[0];
  });
  M.on('click', 'g-ask-who', function (b) { G.askWho = b.getAttribute('data-v'); M.$$('#gaskwho button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); });
  M.on('click', 'g-ask-topic', function (b) { var q = $('#gaskq'); if (q) q.value = b.getAttribute('data-v'); });
  M.on('click', 'g-ask', function () {
    var q = ($('#gaskq') || {}).value || '', r = G.askWho; q = q.trim();
    if (!q || !r) return M.toast('寫下要問的問題');
    M.closeSheet();
    var st = G.st, sc = G.sc;
    mySay(nm(r) + '，' + q, { stance: stanceOf(q) ? r : '' });
    var t = T(); t.i = (t.i || 0) + 1; G.running = true; paint();
    answer(r, q, false).then(function () { if (G) { G.running = false; save(); paint(); run(); } });
  });
  // AI 回答（當眾或私下）
  function answer(r, q, priv) {
    var st = G.st, sc = G.sc, g0 = G;
    G.typing = r; paint(); if (G.stage) G.stage.speak(r, true);
    var p;
    if (useAI()) {
      var pr = priv ? AI.whisperPrompt(st, sc, r, q, st.me) : { system: AI.system(st, sc, r), prompt: AI.prompt(st, sc, r, st.phase, '【當眾質問】' + nm(st.me) + '當著大家的面問你：「' + q + '」\n請簡短回答（1–2 句）。') };
      p = AI.request(pr.system, pr.prompt, { maxTokens: 220, timeoutMs: 40000 }).then(function (txt) { st.calls++; var o = AI.parse(st, sc, r, txt); return o ? { text: o.text, give: priv && o.share && o.share[0] && E.knows(st, r, o.share[0]) ? o.share[0] : '' } : null; }, function (e) { aiFail(e); return null; });
    } else p = wait(FAST ? 10 : 700).then(function () { return null; });
    return p.then(function (o) {
      if (!G || G !== g0) return null;
      if (!o) { var d = AI.whisperDemo(st, sc, r, q, st.me); o = { text: d.text, give: priv ? d.give : '' }; }
      G.typing = '';
      if (priv) { E.log(st, 'pm', r, o.text, { to: st.me }); if (o.give && E.give(st, sc, r, st.me, o.give)) { M.SND.sfx('clue'); } }
      else { E.log(st, 'say', r, o.text, { reply: true }); AI.hear(st, sc, r, o.text, {}); }
      if (st.opts.voice) M.TTS.say(o.text, { pitch: 0.8 + (st.cast.indexOf(r) % 4) * 0.16 });
      if (G.stage) G.stage.speak(r, false);
      save(); paint();
      return o;
    });
  }

  // ═════════════════════ 私聊與交換情報（第二幕的自由調查） ═════════════════════
  function seatTap(r) {
    if (!G) return;
    var st = G.st;
    if (r === st.me) { roleBook(); return; }
    if (st.phase === 'search2' && st.opts.whisper && !watch()) return whisper(r);
    var Rr = R(r), b = (st.opts.seatsBy || {})[r], M2 = st.ai[r];
    var said = st.log.filter(function (e) { return e.k === 'say' && e.who === r; }).slice(-4);
    M.sheet('<div class="my-role big">' + M.av(seatP(r)) + '<span><b>' + esc(Rr.name) + '<small>' + esc([Rr.title, Rr.age ? Rr.age + ' 歲' : ''].filter(Boolean).join(' · ')) + '</small></b>' + (b ? '<em class="my-badge">由「' + esc(b.name) + '」扮演</em>' : '') + '<i>' + esc(Rr.public) + '</i></span></div>' +
      (M2 && M2.stance ? '<p class="my-note">' + esc(Rr.name) + '說過：最懷疑「' + esc(nm(M2.stance.id)) + '」（' + esc(M2.stance.lv) + '）</p>' : '') +
      (watch() && M2 ? '<h3 class="my-h3">心裡的懷疑（觀劇模式才看得到）</h3>' + susBars(r) : '') +
      (said.length ? '<h3 class="my-h3">最近說過的話</h3><ul class="my-quotes">' + said.map(function (e) { return '<li>' + esc(e.text) + '</li>'; }).join('') + '</ul>' : '') +
      (st.phase !== 'search2' && st.opts.whisper && !watch() ? '<p class="my-note">第二幕的「自由調查與私聊」時，可以找' + esc(Rr.name) + '私下說話。</p>' : ''), { title: Rr.name, en: 'PLAYER' });
  }
  function susBars(r) {
    var S = (G.st.ai[r] || {}).sus || {};
    return '<div class="my-bars">' + Object.keys(S).map(function (k) { return '<div><span>' + esc(nm(k)) + '</span><i style="--v:' + Math.round(S[k]) + '%"></i><em>' + Math.round(S[k]) + '</em></div>'; }).join('') + '</div>';
  }
  function whisperHtml(r) {
    var st = G.st, me0 = st.me;
    var th = st.log.filter(function (e) { return (e.k === 'pm' && ((e.who === me0 && e.to === r) || (e.who === r && e.to === me0))) || (e.k === 'give' && ((e.who === me0 && e.to === r) || (e.who === r && e.to === me0))); });
    var mine = (st.know[me0] || []).filter(function (k) { var c = E.clueOf(G.sc, k); return c && !E.isPublic(st, k) && (!c.puzzle || E.solvedBy(st, k, me0)); }).slice(-4);
    return '<div class="my-thread" id="gth">' + (th.length ? th.map(function (e) {
      if (e.k === 'give') return '<p class="th-give">' + ic('note') + esc(nm(e.who)) + '給了' + esc(nm(e.to)) + '「' + esc(e.text) + '」' + (e.to === me0 ? '<button class="my-link" data-a="g-card" data-c="' + esc(e.clue) + '">看</button>' : '') + '</p>';
      return '<div class="th-m' + (e.who === me0 ? ' me' : '') + '"><b>' + esc(e.who === me0 ? '你' : nm(e.who)) + '</b><p>' + esc(e.text) + '</p></div>';
    }).join('') : '<p class="my-note">這裡說的話，其他人聽不到。</p>') + (G.typing === r ? '<div class="th-m typing"><b>' + esc(nm(r)) + '</b><p><i></i><i></i><i></i></p></div>' : '') + '</div>' +
      '<div class="my-chips">' + G.sc.topics.concat(mine.map(function (k) { return '關於「' + E.clueOf(G.sc, k).title + '」'; })).slice(0, 7).map(function (q) { return '<button data-a="g-pm-topic" data-v="' + esc(q) + '">' + esc(q) + '</button>'; }).join('') + '</div>' +
      '<div class="my-compose"><textarea id="gpmq" class="my-ta" rows="2" maxlength="120" placeholder="私下問' + esc(nm(r)) + '…"></textarea><button class="my-ib pri" data-a="g-pm-send" aria-label="送出">' + ic('send') + '</button></div>';
  }
  function whisper(r) {
    var t = T(); if (t.unread) delete t.unread[r];
    G.pmWith = r;
    M.sheet('<div id="gpm">' + whisperHtml(r) + '</div>', { title: '私密談話室 · ' + nm(r), en: 'WHISPER', cls: 'tall', foot: '<button class="my-btn" data-a="g-pm-ex">' + ic('flip') + '交換情報</button>', onClose: function () { if (G) { G.pmWith = ''; paint(); } } });
    scrollThread();
  }
  function scrollThread() { var th = $('#gth'); if (th) th.scrollTop = th.scrollHeight; }
  function refreshPm() {
    var el = $('#gpm'); if (!el || !G || !G.pmWith) return;
    var q = $('#gpmq'), v = q ? q.value : '', f = q && document.activeElement === q;
    el.innerHTML = whisperHtml(G.pmWith); scrollThread();
    var q2 = $('#gpmq'); if (q2 && v) { q2.value = v; if (f) q2.focus(); }
  }
  M.on('click', 'g-pm-topic', function (b) { var q = $('#gpmq'); if (q) q.value = b.getAttribute('data-v'); });
  M.on('click', 'g-pm-send', function () {
    if (!G || !G.pmWith || G.busyPm) return;
    var q = (($('#gpmq') || {}).value || '').trim(); if (!q) return M.toast('寫下要問的話');
    var st = G.st, r = G.pmWith; $('#gpmq').value = '';
    E.log(st, 'pm', st.me, q, { to: r }); AI.hear(st, G.sc, st.me, q, { to: r });
    G.busyPm = true; refreshPm();
    answer(r, q, true).then(function () { if (!G) return; G.busyPm = false; if (st.log.filter(function (e) { return e.k === 'pm' && e.who === st.me; }).length >= 3) M.award('whisper'); refreshPm(); });
  });
  M.on('click', 'g-pm-ex', function () {
    var st = G.st, r = G.pmWith, list = (st.know[st.me] || []).filter(function (k) { var c = E.clueOf(G.sc, k); return c && !E.isPublic(st, k) && !E.knows(st, r, k) && (!c.puzzle || E.solvedBy(st, k, st.me)); });
    var el = $('#gpm'); if (!el) return;
    if (!list.length) return M.toast('你沒有' + nm(r) + '還不知道的私人線索');
    el.innerHTML = '<p class="my-note">先給' + esc(nm(r)) + '看一張你的線索，他決定要不要回給你一張。只有你們兩個人知道。</p><div class="my-list">' + list.map(function (k) { var c = E.clueOf(G.sc, k); return '<button class="my-row pick" data-a="g-pm-give" data-c="' + esc(k) + '"><span class="rw-tx"><b>' + esc(k + ' ' + c.title) + '</b><small>' + esc(areaName(c.area)) + '</small></span>' + ic('send') + '</button>'; }).join('') + '</div><button class="my-btn wide" data-a="g-pm-back">返回</button>';
  });
  M.on('click', 'g-pm-back', function () { refreshPm(); });
  M.on('click', 'g-pm-give', function (b) {
    var st = G.st, sc = G.sc, r = G.pmWith, k = b.getAttribute('data-c');
    E.give(st, sc, st.me, r, k); AI.learnAll(st, sc);
    var ex = AI.exchange(st, sc, r, st.me);
    E.log(st, 'pm', r, ex.text, { to: st.me });
    if (ex.give && E.give(st, sc, r, st.me, ex.give)) { M.SND.sfx('clue'); M.toast('拿到「' + E.clueOf(sc, ex.give).title + '」'); }
    save(); refreshPm(); paint();
  });

  // ═════════════════════ 投票 ═════════════════════
  function voteStep() {
    var st = G.st, t = T(), seq = E.aiSeats(st);
    t.i = t.i || 0;
    if (t.i < seq.length) return speak(seq[t.i], 'vote').then(function () { t.i++; return 'again'; });
    if (!watch() && !st.votes[st.me]) return 'wait';
    if (!t.tallied) {
      t.tallied = true; M.SND.sfx('vote');
      var T2 = E.tally(st);
      E.log(st, 'tally', '', T2.tie ? '票數打平，沒有人被指認。' : '被指認的是：' + nm(T2.target), { target: T2.target, tie: T2.tie });
      return (T2.tie ? Promise.resolve() : fxPlay('reveal', { seatId: T2.target, name: nm(T2.target), text: '被指認的是' })).then(function () { return 'again'; });
    }
    return 'wait';
  }
  function voteForm() {
    var st = G.st, sc = G.sc, me0 = st.me, Rm = R(me0), v = G.vd || (G.vd = { target: '', evidence: [], answers: {} });
    var cands = st.cast.filter(function (r) { return r !== me0; });
    var ev = (st.know[me0] || []).filter(function (k) { var c = E.clueOf(sc, k); return c && (!c.puzzle || E.solvedBy(st, k, me0) || E.isPublic(st, k)); });
    var qs = Rm.missions.filter(function (m) { return m.check.type === 'answer'; });
    return '<section class="g-card vote"><h3>' + ic('ballot') + esc(sc.vote.ask) + '</h3><div class="g-cands">' + cands.map(function (r) { return '<button class="g-cand" data-a="g-v-who" data-v="' + esc(r) + '" aria-pressed="' + (v.target === r) + '">' + M.av(seatP(r)) + '<b>' + esc(nm(r)) + '</b><small>' + esc(R(r).title) + '</small></button>'; }).join('') + '</div>' +
      '<h4>關鍵證據<small>最多 3 項（' + v.evidence.length + '/3）</small></h4><div class="my-chips ev">' + (ev.length ? ev.map(function (k) { return '<button data-a="g-v-ev" data-v="' + esc(k) + '" aria-pressed="' + (v.evidence.indexOf(k) >= 0) + '">' + esc(k + ' ' + E.clueOf(sc, k).title) + '</button>'; }).join('') : '<p class="my-note">你手上沒有線索。</p>') + '</div>' +
      (qs.length ? '<h4>個人任務</h4>' + qs.map(function (m) { return '<div class="g-q"><p>' + esc(m.check.q || m.text) + '</p><div class="my-seg wrap">' + m.check.options.map(function (o, i) { return '<button data-a="g-v-ans" data-m="' + esc(m.id) + '" data-v="' + i + '" aria-pressed="' + (String(v.answers[m.id]) === String(i)) + '">' + esc(o) + '</button>'; }).join('') + '</div></div>'; }).join('') : '') +
      '</section>';
  }
  M.on('click', 'g-v-who', function (b) { G.vd.target = b.getAttribute('data-v'); paint(); });
  M.on('click', 'g-v-ev', function (b) { var k = b.getAttribute('data-v'), a = G.vd.evidence, i = a.indexOf(k); if (i >= 0) a.splice(i, 1); else if (a.length < 3) a.push(k); else M.toast('最多三項證據'); paint(); });
  M.on('click', 'g-v-ans', function (b) { G.vd.answers[b.getAttribute('data-m')] = +b.getAttribute('data-v'); paint(); });
  M.on('click', 'g-vote', function () {
    var st = G.st, v = G.vd;
    if (!v || !v.target) return M.toast('先選你認為的兇手');
    E.vote(st, st.me, v);
    E.log(st, 'say', st.me, '我投給' + nm(v.target) + '。' + (v.evidence.length ? '證據：' + v.evidence.map(function (k) { var t = E.clueOf(G.sc, k).title; return /「/.test(t) ? '『' + t + '』' : '「' + t + '」'; }).join('、') + '。' : ''), { me: true, stance: v.target });
    M.SND.sfx('vote'); save(); paint(); run();
  });

  // ═════════════════════ 結局與復盤 ═════════════════════
  function goNext() {
    if (!G || G.running) return;
    var st = G.st, sc = G.sc, from = st.phase;
    if (from === 'cast' && !watch() && !st.me) return M.toast('先選一個角色');
    var to = E.next(st, sc); if (!to) return;
    if (from === 'cast') AI.init(st, sc);
    if (to === 'ending') record();
    if (G.stage) { G.stage.setPhase(to); G.stage.setProps(propList()); }
    if (to === 'review') foldStage();
    if (to === 'act2') { var u = (sc.flow.act2 || {}).unlock || []; if (u[0]) { st.area = sc.areas[0].id; } }
    if (E.canSearch(st)) { var open0 = sc.areas.filter(function (a) { return E.areaOpen(st, sc, a.id); }); if (st.act === 2) { var n2 = open0.filter(function (a) { return a.act === 2; })[0]; if (n2) st.area = n2.id; } if (G.stage) G.stage.goArea(st.area); }
    G.vd = null; save(true); M.SND.sfx('page');
    var pn = $('#gpanel'); if (pn) pn.scrollTop = 0;
    paint(); run();
  }
  function record() {
    var st = G.st, sc = G.sc; if (!st.result || st.result.recorded) return;
    st.result.recorded = true;
    var e = E.endingOf(sc, st.result.ending) || {}, h = M.honor();
    if (!st.mine) h.endings[sc.id + ':' + e.id] = h.endings[sc.id + ':' + e.id] || { at: Date.now() };
    h.records.unshift({ id: st.id, sid: sc.id, title: sc.title, ending: e.id, endingName: e.name, grade: st.result.score ? st.result.score.grade : '', role: st.me ? nm(st.me) : '', mode: st.opts.mode, at: Date.now() });
    M.saveHonor(h);
    M.award('first');
    if (e.kind === 'true') M.award('truth');
    if (st.result.score && st.result.score.grade === 'S') M.award('sharp');
    if (st.me && st.me === st.result.culprit && st.result.target !== st.me) M.award('liar');
    if (sc.clues.filter(function (c) { return st.found[c.id]; }).length >= sc.clues.length * 0.8) M.award('collector');
    if (watch()) M.award('watcher');
    if (sc.id === 'beforesnow') M.award('snow');
    var h2 = M.honor(), rb = M.normScript('whiterabbit');
    if (rb && rb.endings.every(function (x) { return h2.endings['whiterabbit:' + x.id]; })) M.award('rabbitall');
  }
  // 結局放映：電影黑邊、一行一行的字幕、收藏卡
  function cine(sc, e, o) {
    o = o || {};
    return new Promise(function (res) {
      var el = document.createElement('div'); el.className = 'my-cine k-' + e.kind + (M.reduced() ? ' calm' : '');
      el.innerHTML = '<div class="cn-bar t"></div><div class="cn-bar b"></div><div class="cn-in"><small class="cn-k">ENDING</small><div class="cn-lines" id="cnl"></div><div class="cn-card" hidden><small>' + esc(sc.title) + '</small><b>' + esc(e.name) + '</b><i>「' + esc(e.quote) + '」</i>' + (e.after ? '<p>' + esc(e.after) + '</p>' : '') + '</div></div><button class="my-btn sm cn-skip" data-cn="skip">略過</button>';
      root.appendChild(el);
      requestAnimationFrame(function () { el.classList.add('on'); });
      M.SND.sfx('bell');
      var i = 0, done = false, tm = 0, box = el.querySelector('#cnl');
      function finish() {
        if (done) return; done = true; clearTimeout(tm);
        box.innerHTML = e.lines.map(function (l) { return '<p class="on">' + esc(l) + '</p>'; }).join('');
        el.querySelector('.cn-card').hidden = false; el.classList.add('card');
        var sk = el.querySelector('.cn-skip'); sk.textContent = o.closeLabel || '繼續'; sk.setAttribute('data-cn', 'close');
      }
      function nextLine() {
        if (done) return;
        if (i >= e.lines.length) { tm = setTimeout(finish, FAST ? 10 : 700); return; }
        var p = document.createElement('p'); p.textContent = e.lines[i]; box.appendChild(p);
        requestAnimationFrame(function () { p.classList.add('on'); });
        if (G && G.st && G.st.opts.voice) M.TTS.say(e.lines[i], { rate: 0.95, pitch: 0.9 });
        i++; tm = setTimeout(nextLine, FAST ? 10 : readMs(e.lines[i - 1]) + 400);
      }
      el.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-cn]');
        if (b && b.getAttribute('data-cn') === 'close') { el.classList.remove('on'); setTimeout(function () { el.remove(); }, M.reduced() ? 0 : 300); M.TTS.stop(); res(); return; }
        if (b || !done) { if (b) finish(); else { clearTimeout(tm); nextLine(); } }
      });
      setTimeout(nextLine, FAST ? 10 : 900);
    });
  }
  function cinematic() {
    var st = G.st, sc = G.sc, e = E.endingOf(sc, st.result.ending);
    if (G.stage && G.stage.kind === '3d') G.stage.fx('ending', { name: e.name, kind: e.kind });
    return cine(sc, e);
  }
  function reviewHtml() {
    var st = G.st, sc = G.sc, r = st.result || E.judge(st, sc), e = E.endingOf(sc, r.ending) || {}, me0 = st.me, cul = r.culprit;
    var sc0 = me0 ? (r.score || E.score(st, sc, me0)) : null, ms = r.missions || E.missions(st, sc);
    var h = '<section class="g-card end k-' + esc(e.kind) + '"><small>ENDING · ' + esc({ true: '真結局', good: '好結局', gray: '灰色結局', bad: '壞結局', draw: '未解' }[e.kind] || '') + '</small><b>' + esc(e.name) + '</b><i>「' + esc(e.quote) + '」</i>' + (e.after ? '<p>' + esc(e.after) + '</p>' : '') + '<button class="my-btn sm" data-a="g-replay">' + ic('film') + '重看結局</button></section>';
    if (sc0) h += '<section class="g-card"><h3>' + ic('medal') + '你的推理評分<em class="my-grade g-' + sc0.grade + '">' + sc0.grade + '</em><span class="g-total">' + sc0.total + ' 分</span></h3><div class="my-bars score">' + sc0.parts.map(function (p) { return '<div><span>' + esc(p[0]) + '</span><i style="--v:' + Math.round(p[1] / p[2] * 100) + '%"></i><em>' + p[1] + '/' + p[2] + '</em></div>'; }).join('') + '</div></section>';
    h += '<section class="g-card"><h3>' + ic('mask') + '真相</h3><div class="g-culprit">' + M.av(seatP(cul)) + '<span><small>真兇</small><b>' + esc(nm(cul)) + '</b>' + (st.cast.indexOf(cul) >= 0 && cul === me0 ? '<em class="my-badge">就是你</em>' : '') + '</span></div>' +
      '<p class="my-p">' + esc(sc.truth.summary) + '</p>' + (sc.truth.why ? '<h4>為什麼</h4><p class="my-p">' + esc(sc.truth.why) + '</p>' : '') + (sc.truth.irony ? '<h4>還有一件事</h4><p class="my-p">' + esc(sc.truth.irony) + '</p>' : '') + '</section>';
    h += '<section class="g-card"><h3>' + ic('ballot') + '投票</h3><ul class="g-votes">' + Object.keys(st.votes).map(function (k) { var v = st.votes[k]; return '<li><b>' + esc(nm(k)) + (k === me0 ? '（你）' : '') + '</b> → <b class="' + (v.target === cul ? 'ok' : 'no') + '">' + esc(nm(v.target)) + '</b><small>' + esc(v.evidence.map(function (x) { var c = E.clueOf(sc, x); return c ? c.title : x; }).join('、') || '沒有提出證據') + '</small></li>'; }).join('') + '</ul><p class="my-note">' + (r.tie ? '票數打平，沒有人被指認。' : '被指認：' + esc(nm(r.target)) + (r.vr === 'culprit' ? (r.evidence ? '，關鍵證據也成立。' : '，但關鍵證據不足。') : '。')) + '</p></section>';
    h += '<section class="g-card"><h3>' + ic('timeline') + '完整時間線</h3><ol class="g-tl">' + sc.timeline.map(function (x) { return '<li><b>' + esc(x.t) + '</b><p>' + esc(x.e) + '</p></li>'; }).join('') + '</ol></section>';
    h += '<section class="g-card"><h3>' + ic('user') + '每個人的秘密與任務</h3>' + st.cast.map(function (k) {
      var Rr = R(k), m = ms[k] || [], ep = Rr.epilogue, ok = m[0] && m[0].done;
      return '<details class="g-sec"><summary>' + M.av(seatP(k)) + '<b>' + esc(Rr.name) + (k === cul ? '<em class="my-badge red">真兇</em>' : '') + (k === me0 ? '<em class="my-badge">你</em>' : '') + '</b><small>任務 ' + m.filter(function (x) { return x.done; }).length + '/' + m.length + '</small></summary>' +
        '<p class="my-p pre">' + esc(Rr.secret) + '</p><ul class="g-mis">' + m.map(function (x) { return '<li class="' + (x.done ? 'ok' : '') + '">' + ic(x.done ? 'check' : 'close') + esc(x.text) + '</li>'; }).join('') + '</ul>' +
        ((ok ? ep.done : ep.fail) ? '<p class="g-epi"><small>後日談</small>' + esc(ok ? ep.done : ep.fail) + '</p>' : '') + '</details>';
    }).join('') + '</section>';
    var miss = E.missed(st, sc);
    h += '<section class="g-card"><h3>' + ic('search') + '漏掉的線索<small>' + (sc.clues.length - miss.length) + ' / ' + sc.clues.length + ' 找到</small></h3>' + (miss.length ? '<ul class="g-miss">' + miss.map(function (c) { return '<li><b>' + esc(c.id + ' ' + c.title) + '</b><small>' + esc(areaName(c.area) + (c.code ? ' · 密碼鎖' : c.open ? ' · 要從另一張卡打開' : '') + ' · 第 ' + c.act + ' 幕') + '</small><p>' + esc(c.text.slice(0, 90)) + (c.text.length > 90 ? '…' : '') + '</p></li>'; }).join('') + '</ul>' : '<p class="my-note">全部找到了。</p>') + '</section>';
    var ais = E.aiSeats(st);
    if (ais.length) h += '<section class="g-card"><h3>' + ic('users') + 'AI 玩家心裡怎麼想</h3>' + ais.map(function (k) { var tp = AI.top(st, k, k); return '<details class="g-sec"><summary>' + M.av(seatP(k)) + '<b>' + esc(nm(k)) + '</b><small>最懷疑 ' + esc(nm(tp.id)) + '</small></summary>' + susBars(k) + '</details>'; }).join('') + '</section>';
    h += '<p class="my-note">這一局' + (st.calls ? '請 AI 寫了 ' + st.calls + ' 次（用你自己的 AI 額度）。' : '沒有呼叫 AI（示範模式用劇本預寫的台詞）。') + '</p>';
    return h;
  }
  function endingMini() {
    var e = E.endingOf(G.sc, G.st.result.ending) || {};
    return '<section class="g-card end k-' + esc(e.kind) + '"><small>ENDING</small><b>' + esc(e.name) + '</b><i>「' + esc(e.quote) + '」</i><button class="my-btn sm" data-a="g-replay">' + ic('film') + '重看結局</button></section>';
  }
  M.on('click', 'g-replay', function () { if (!G) return; cine(G.sc, E.endingOf(G.sc, G.st.result.ending)); });

  // ═════════════════════ 角色本 ═════════════════════
  function roleBookHtml(full) {
    var st = G.st, Rm = R(st.me); if (!Rm) return '';
    var b = (st.opts.seatsBy || {})[st.me];
    return '<section class="g-card book"><div class="bk-h">' + M.av(seatP(st.me)) + '<span><small>你的角色本 · 只有你看得到</small><b>' + esc(Rm.name) + '</b><em>' + esc([Rm.title, Rm.age ? Rm.age + ' 歲' : ''].filter(Boolean).join(' · ')) + '</em></span></div>' +
      (b ? '<p class="my-note">原本邀請「' + esc(b.name) + '」演這個角色；現在由你親自扮演。</p>' : '') +
      '<h4>公開身分</h4><p class="my-p">' + esc(Rm.public) + '</p><h4>你對外的說法</h4><p class="my-p">' + esc(Rm.claims) + '</p>' +
      '<h4 class="sec">' + ic('lock') + '秘密</h4><p class="my-p pre secret">' + esc(Rm.secret) + '</p>' +
      '<h4>第一幕記憶</h4><p class="my-p">' + esc(Rm.memory1) + '</p>' + (st.act >= 2 && Rm.memory2 ? '<h4>第二幕記憶</h4><p class="my-p mem2">' + esc(Rm.memory2) + '</p>' : '') +
      '<h4>個人任務</h4><ul class="g-mis">' + Rm.missions.map(function (m) { return '<li>' + ic('star') + esc(m.text) + '</li>'; }).join('') + '</ul>' + (Rm.culprit ? '<p class="g-warn">' + ic('mask') + '你是這一局的真兇。可以說謊、隱瞞；目標是不被指認。</p>' : '') + '</section>';
  }
  function roleBook() { if (!G || !G.st.me) return; M.sheet(roleBookHtml(true), { title: '我的角色本', en: 'ROLE BOOK', cls: 'tall' }); }

  // ═════════════════════ 繪製 ═════════════════════
  function feedHtml() {
    var st = G.st, sc = G.sc, all = watch(), me0 = st.me;
    var list = E.visibleLog(st, me0, all).filter(function (e) { return e.ph === st.phase && e.k !== 'phase' && e.k !== 'give' && !(e.k === 'pm'); });
    var h = list.map(function (e) {
      if (e.k === 'dm') return '<div class="f-dm' + (e.quiet ? ' quiet' : '') + '"><span>DM</span><p>' + esc(e.text) + '</p></div>';
      if (e.k === 'fx') return '<div class="f-fx"><p>' + esc(e.text) + '</p></div>';
      if (e.k === 'memory') return '<div class="f-mem"><small>你想起來了 · 第二幕記憶</small><p>' + esc(e.text) + '</p></div>';
      if (e.k === 'sys') return '<p class="f-sys">' + esc(e.text) + '</p>';
      if (e.k === 'tally') return '<div class="f-tally"><small>投票結果</small><b>' + esc(e.text) + '</b></div>';
      if (e.k === 'clue') {
        var c = E.clueOf(sc, e.clue), you = e.who === me0;
        if (!you && e.priv && !all) return '<p class="f-sys">' + ic('search') + esc(nm(e.who)) + '在「' + esc(areaName(c ? c.area : '')) + '」找到了一張線索。</p>';
        return '<p class="f-sys clue">' + ic('note') + (you ? '你' : esc(nm(e.who))) + (e.opened ? '打開了' : '找到了') + '<button class="my-link" data-a="g-card" data-c="' + esc(e.clue) + '">' + esc((c ? c.id + ' ' : '') + e.text) + '</button>' + (e.pub ? '（公開）' : '') + '</p>';
      }
      if (e.k === 'share') return '<p class="f-sys share">' + ic('share') + (e.who === me0 ? '你' : esc(nm(e.who))) + '公開了<button class="my-link" data-a="g-card" data-c="' + esc(e.clue) + '">' + esc(e.clue + ' ' + e.text) + '</button></p>';
      if (e.k === 'say') {
        var mine = e.who === me0;
        return '<div class="f-say' + (mine ? ' me' : '') + (e.pass ? ' pass' : '') + '">' + M.av(seatP(e.who)) + '<div><b>' + esc(nm(e.who)) + (mine ? '<em>你</em>' : '') + (e.ai ? '<em class="ai">AI</em>' : '') + '</b><p>' + esc(e.text) + '</p></div></div>';
      }
      return '';
    }).join('');
    if (G.typing && !G.pmWith) h += '<div class="f-say typing">' + M.av(seatP(G.typing)) + '<div><b>' + esc(nm(G.typing)) + '</b><p><i></i><i></i><i></i></p></div></div>';
    return '<div class="g-feed" id="gfeed">' + h + '</div>';
  }
  function searchHtml() {
    var st = G.st, sc = G.sc, me0 = st.me, pts = me0 ? st.points[me0] || 0 : 0, mx = (sc.flow[st.phase] || {}).points || 3;
    var areas = sc.areas.map(function (a) { var op = E.areaOpen(st, sc, a.id); return '<button data-a="g-area" data-v="' + esc(a.id) + '" aria-pressed="' + (st.area === a.id) + '"' + (op ? '' : ' disabled') + '>' + (op ? '' : ic('lock')) + esc(a.name) + '</button>'; }).join('');
    var pv = E.propsView(st, sc, me0 || st.cast[0]).filter(function (p) { return p.area === st.area; });
    var a = E.areaOf(sc, st.area);
    var h = '<section class="g-card search"><div class="sr-h"><b>' + ic('search') + (watch() ? 'AI 正在搜證' : '搜證') + '</b>' + (watch() ? '' : '<span class="g-pts" aria-label="剩下 ' + pts + ' 次">' + Array.from({ length: mx }, function (_, i) { return '<i class="' + (i < pts ? 'on' : '') + '"></i>'; }).join('') + '<small>剩 ' + pts + ' 次</small></span>') + '</div>' +
      '<div class="my-chips areas">' + areas + '</div>' + (a && a.desc ? '<p class="my-note">' + esc(a.desc) + '</p>' : '') +
      '<div class="g-props">' + pv.map(function (p) { return '<button class="g-prop' + (p.found ? ' done' : '') + (p.mine ? ' mine' : '') + '" data-a="g-prop" data-p="' + esc(p.id) + '"' + (p.locked ? ' disabled' : '') + '>' + ic(p.kind) + '<b>' + esc(p.label) + '</b><small>' + (p.locked ? '還沒打開' : p.found ? '搜過了' : p.searched ? '搜過 ' + p.searched + ' 次' : '還沒搜') + '</small></button>'; }).join('') + '</div>';
    if (me0) {
      var op = E.openables(st, sc, me0);
      if (op.length) h += op.map(function (c) { return '<button class="g-open" data-a="g-open" data-c="' + esc(c.id) + '">' + ic('sparkle') + '你手上的「' + esc(E.clueOf(sc, c.open.from).title) + '」可以' + esc(c.open.label) + '</button>'; }).join('');
    }
    if (st.phase === 'search2' && st.opts.whisper && !watch()) {
      var un = T().unread || {};
      h += '<div class="g-pms"><b>' + ic('whisper') + '私聊</b>' + st.cast.filter(function (r) { return r !== me0; }).map(function (r) { return '<button class="g-pm" data-a="g-pm" data-r="' + esc(r) + '">' + M.av(seatP(r)) + '<span>' + esc(nm(r)) + '</span>' + (un[r] ? '<i class="dot"></i>' : '') + '</button>'; }).join('') + '</div>';
    }
    return h + '</section>';
  }
  function composeHtml() {
    var st = G.st, t = T(), talk = st.phase === 'talk';
    return '<section class="g-card compose"><h3>' + ic('whisper') + '輪到你了' + '<small>' + (talk ? '自我介紹：照你對外的說法，秘密可以不說' : '分享線索、提出疑點，或當眾質問某個人') + '</small></h3>' +
      '<textarea id="gsay" class="my-ta" rows="3" maxlength="200" data-a="g-say-in" placeholder="' + (talk ? '我是…，今晚八點以後…' : '說點什麼…') + '">' + esc(t.draft || '') + '</textarea>' +
      '<div class="my-btns sm"><button class="my-btn sm" data-a="g-say-def">' + ic('pen') + '用角色台詞</button>' + (talk ? '' : '<button class="my-btn sm" data-a="g-share-pick">' + ic('share') + '公開線索</button><button class="my-btn sm" data-a="g-ask-pick">' + ic('users') + '當眾質問</button>') + '<button class="my-btn sm ghost" data-a="g-pass">跳過</button><button class="my-btn sm pri" data-a="g-say">' + ic('send') + '發言</button></div></section>';
  }
  function castHtml() {
    var st = G.st, sc = G.sc;
    if (watch()) return '<section class="g-card"><h3>' + ic('eye') + '觀劇模式</h3><p class="my-p">你坐在觀眾席。四位 AI 玩家各自拿到角色本、各自推理；你看得到他們心裡的懷疑，也看得到所有人找到的線索。</p></section>';
    return '<section class="g-card"><h3>' + ic('mask') + '選擇你的角色</h3><div class="g-roles">' + st.cast.map(function (r) {
      var Rr = R(r), b = (st.opts.seatsBy || {})[r];
      return '<button class="g-role" data-a="g-pick" data-r="' + esc(r) + '" aria-pressed="' + (st.me === r) + '">' + M.av({ name: Rr.name, color: Rr.color }) + '<span><b>' + esc(Rr.name) + '<small>' + esc([Rr.title, Rr.age ? Rr.age + ' 歲' : ''].filter(Boolean).join(' · ')) + '</small></b><i>' + esc(Rr.public) + '</i>' + (b ? '<em class="my-badge">邀請了「' + esc(b.name) + '」</em>' : '') + '</span></button>';
    }).join('') + '</div><p class="my-note">沒選到的角色由 AI 扮演。其中一位是真兇——可能就是你。</p></section>';
  }
  function introHtml() {
    var sc = G.sc;
    return '<section class="g-card intro t-' + esc(sc.theme) + '"><div class="in-art">' + M.art(sc.theme) + '</div><small>' + esc((sc.code ? sc.code + ' · ' : '') + sc.room) + '</small><b>' + esc(sc.title) + '</b><em>' + esc(sc.en) + '</em>' +
      (sc.warnings.length ? '<ul class="g-warns">' + sc.warnings.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' : '') + '</section>';
  }
  function readHtml() {
    var sc = G.sc;
    return '<section class="g-card"><h3>' + ic('book') + '故事背景</h3>' + sc.bg.map(function (x) { return '<p class="my-p">' + esc(x) + '</p>'; }).join('') + '</section>' +
      (sc.rules.length ? '<section class="g-card"><h3>' + ic('info') + '規則</h3><ul class="g-rules">' + sc.rules.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></section>' : '') +
      (G.st.me ? roleBookHtml() : '<section class="g-card"><h3>' + ic('users') + '登場角色</h3>' + G.st.cast.map(function (r) { var Rr = R(r); return '<div class="my-role">' + M.av(seatP(r)) + '<span><b>' + esc(Rr.name) + '<small>' + esc(Rr.title) + '</small></b><i>' + esc(Rr.public) + '</i></span></div>'; }).join('') + '</section>');
  }
  function tallyHtml() {
    var st = G.st, T2 = E.tally(st);
    return '<section class="g-card tally"><h3>' + ic('ballot') + '票數</h3><div class="my-bars">' + st.cast.map(function (r) { var n = T2.counts[r] || 0; return '<div class="' + (T2.target === r ? 'hit' : '') + '"><span>' + esc(nm(r)) + '</span><i style="--v:' + Math.round(n / Math.max(1, st.cast.length) * 100) + '%"></i><em>' + n + ' 票</em></div>'; }).join('') + '</div></section>';
  }
  function footHtml() {
    var st = G.st, ph = st.phase, t = T(), nx = nextPh();
    if (G.running) return '<button class="my-btn wide ghost" data-a="g-skip">' + ic('chev') + (G.typing ? nm(G.typing) + '正在思考…' : '略過等待') + '</button>';
    if (!t.dm) return '<button class="my-btn pri wide" data-a="g-run">' + ic('play') + '繼續</button>';
    function nb(label) { return '<button class="my-btn pri wide" data-a="g-next">' + (label || '前往：' + phName(nx)) + ic('chev') + '</button>'; }
    switch (ph) {
      case 'intro': return nb(ic('door') + '入座');
      case 'cast': return watch() ? nb(ic('eye') + '開始觀劇') : '<button class="my-btn" data-a="g-rand">' + ic('sparkle') + '隨機分配</button>' + nb(st.me ? '扮演「' + nm(st.me) + '」' : '先選一個角色');
      case 'read1': return nb(st.me ? '我讀完了，開始自我介紹' : '開始自我介紹');
      case 'talk': case 'discuss1':
        if (myTurn()) return '';
        return nb();
      case 'search1': case 'search2': return watch() ? nb() : '<button class="my-btn pri wide" data-a="g-endsearch">' + (st.phase === 'search2' ? '結束調查，準備投票' : '結束搜證') + ic('chev') + '</button>';
      case 'act2': return nb('開始自由調查');
      case 'vote': if (!watch() && !st.votes[st.me]) return '<button class="my-btn pri wide" data-a="g-vote">' + ic('ballot') + '送出投票</button>'; return nb(ic('film') + '放映結局');
      case 'ending': return nb('進入復盤');
      case 'review': return '<button class="my-btn" data-a="g-again">' + ic('table') + '再玩一次</button><button class="my-btn pri" data-a="g-exit">' + ic('door') + '回到大廳</button>';
    }
    return nb();
  }
  function paint() {
    if (!G) return;
    var st = G.st, sc = G.sc, ph = st.phase, pn = $('#gpanel'), ft = $('#gfoot'); if (!pn) return;
    var L = E.phases(sc), i = L.indexOf(ph);
    $('#gtt').innerHTML = '<small>' + esc((sc.code ? sc.code + ' · ' : '') + sc.title + ' · 第' + (st.act === 2 ? '二' : '一') + '幕') + '</small><b>' + esc(phName(ph)) + '</b>';
    $('#gprog').innerHTML = L.map(function (p, j) { return '<li class="' + (j < i ? 'done' : j === i ? 'cur' : '') + '" title="' + esc(phName(p)) + '"></li>'; }).join('');
    var nHand = me() ? (st.know[me()] || []).length : Object.keys(st.found).length, bd = $('#gbadge'); if (bd) bd.textContent = nHand ? String(nHand) : '';
    host.setAttribute('data-phase', ph); host.classList.toggle('act2', st.act === 2);
    var stick = pn.scrollHeight - pn.scrollTop - pn.clientHeight < 80, top = pn.scrollTop;
    var h = '';
    if (st.demo && AI.state.s !== 'ai' && ph === 'intro') h += '<p class="my-aist warn sm"><i></i><span>示範模式：AI 玩家用劇本預寫的台詞，照規則搜證和投票。</span></p>';
    if (ph === 'intro') h += introHtml();
    if (ph === 'cast') h += castHtml();
    if (ph === 'read1') h += readHtml();
    if (ph === 'search1' || ph === 'search2') h += searchHtml();
    h += feedHtml();
    if (ph === 'ending' && T().cine && st.result) h += endingMini();
    if (ph === 'review') h += reviewHtml();
    if ((ph === 'talk' || ph === 'discuss1') && myTurn()) h += composeHtml();
    if (ph === 'vote' && !G.running && !watch() && !st.votes[st.me] && T().i >= E.aiSeats(st).length) h += voteForm();
    if (ph === 'vote' && T().tallied) h += tallyHtml();
    if (st.opts.diff === 'easy' && st.me && /^(search1|discuss1|search2|vote)$/.test(ph)) h += '<button class="g-hint" data-a="g-hint">' + ic('bulb') + '新手提示</button>';
    var focus = document.activeElement && document.activeElement.id === 'gsay';
    pn.innerHTML = h;
    ft.innerHTML = footHtml();
    if (ph === 'review' || ph === 'intro' || ph === 'cast' || ph === 'read1') pn.scrollTop = top; else if (stick || G.running) pn.scrollTop = pn.scrollHeight; else pn.scrollTop = top;
    if (focus) { var ta = $('#gsay'); if (ta) { ta.focus(); ta.selectionStart = ta.selectionEnd = ta.value.length; } }
    if (G.pmWith) refreshPm();
  }

  // ═════════════════════ 按鈕 ═════════════════════
  M.on('click', 'g-next', function () { goNext(); });
  M.on('click', 'g-run', function () { run(); });
  M.on('click', 'g-skip', function () { if (!G) return; G.skip = true; if (G.waker) G.waker(); M.TTS.stop(); });
  M.on('click', 'g-pick', function (b) { if (!G || G.st.phase !== 'cast') return; E.setMe(G.st, G.sc, b.getAttribute('data-r')); paint(); if (G.scene === '3d') mountStage(); else if (G.stage) G.stage.setProps(propList()); });
  M.on('click', 'g-rand', function () { var c = G.st.cast; E.setMe(G.st, G.sc, c[Math.floor(Math.random() * c.length)]); paint(); if (G.scene === '3d') mountStage(); else if (G.stage) G.stage.setProps(propList()); });
  M.on('click', 'g-prop', function (b) { propTap(b.getAttribute('data-p')); });
  M.on('click', 'g-seat', function (b) { seatTap(b.getAttribute('data-r')); });
  M.on('click', 'g-pm', function (b) { whisper(b.getAttribute('data-r')); });
  M.on('click', 'g-area', function (b) { G.st.area = b.getAttribute('data-v'); if (G.stage) G.stage.goArea(G.st.area); paint(); });
  M.on('click', 'g-endsearch', function () { endSearch(); });
  M.on('click', 'g-card', function (b) { if (M.board && G) M.board.card(G.api, b.getAttribute('data-c')); });
  M.on('click', 'g-hand', function () { if (M.board && G) M.board.open(G.api, 'album'); });
  M.on('click', 'g-board', function () { if (M.board && G) M.board.open(G.api); });
  M.on('click', 'g-open', function (b) { openClue(b.getAttribute('data-c')); });
  M.on('click', 'g-hint', function () { if (!G) return; M.sheet('<p class="my-lead">' + esc(AI.hint(G.st, G.sc, G.st.me)) + '</p><p class="my-note">新手難度才有提示；提示照規則產生，不花 AI。</p>', { title: '新手提示', en: 'HINT' }); });
  M.on('click', 'g-exit', function () { close(); });
  M.on('click', 'g-again', function () { var sid = G.st.sid, o = G.st.opts; close(true); var d = M.newDraft(sid); d.mode = o.mode; d.diff = o.diff; d.scene = o.scene; d.horror = o.horror.level; d.jump = o.horror.jump; M.S.draft = d; M.S.screen = 'create'; M.render(); });
  function openClue(cid) {
    var r = E.openClue(G.st, G.sc, G.st.me, cid);
    if (!r.ok) return M.toast(r.msg);
    M.SND.sfx('page'); AI.learnAll(G.st, G.sc); save(); paint();
    horror('clue:' + cid).then(function () { if (M.board && G) M.board.card(G.api, cid, { fresh: true }); });
  }
  // 選單：角色本、推理面板、問主持人、存檔、演出設定、AI、離開
  M.on('click', 'g-menu', function () {
    var st = G.st, o = st.opts;
    var scene = G.scene === '3d' ? '3D' : G.scene === 'text' ? '純文字' : '2.5D' + (o.scene === '3d' ? '（' + (G.why3d || M.D3.why || '3D 沒有載入') + '）' : '');
    M.sheet('<div class="my-list">' + (st.me ? '<button class="my-row pick" data-a="g-book"><span class="rw-ic">' + ic('book') + '</span><span class="rw-tx"><b>我的角色本</b><small>' + esc(nm(st.me)) + '</small></span>' + ic('chev') + '</button>' : '') +
      '<button class="my-row pick" data-a="g-board"><span class="rw-ic">' + ic('board') + '</span><span class="rw-tx"><b>推理面板</b><small>關係網、時間軸、嫌疑人、證詞、證據冊</small></span>' + ic('chev') + '</button>' +
      '<button class="my-row pick" data-a="g-dm"><span class="rw-ic">' + ic('info') + '</span><span class="rw-tx"><b>問主持人</b><small>規則、流程、線索的意思（不會劇透）</small></span>' + ic('chev') + '</button>' +
      '<button class="my-row pick" data-a="g-save"><span class="rw-ic">' + ic('dl') + '</span><span class="rw-tx"><b>存檔</b><small>' + (o.autosave ? '自動存檔已開啟' : '自動存檔關閉中') + '</small></span></button></div>' +
      '<h3 class="my-h3">演出</h3><div class="my-fld"><span>恐怖強度</span>' + M.seg('g-horror', o.horror.level, [[0, '0'], [1, '1'], [2, '2'], [3, '3']]) + '</div>' + M.sw('g-jump', o.horror.jump, '突發驚嚇', '強度 2 以上才會出現') + M.sw('g-voice', o.voice, '角色語音') + M.sw('g-sfx', o.sfx !== false, '環境音效') +
      '<label class="my-range"><span>音量</span><input type="range" min="0" max="100" value="' + Math.round(M.P.vol * 100) + '" data-a="p-vol"></label><p class="my-note">場景：' + esc(scene) + '</p>' +
      '<h3 class="my-h3">AI</h3><p class="my-note">' + (AI.state.s === 'ai' ? (st.demo ? '現在用劇本預寫的台詞（不花 AI）。' : '已連上 AI。') + '這一局已經請 AI 寫了 ' + st.calls + ' 次（用你自己的 AI 額度）。' : '示範模式：沒有連上 AI，AI 玩家用劇本預寫的台詞。') + '</p>' +
      (AI.state.s === 'ai' ? '<button class="my-btn wide" data-a="g-demo">' + (st.demo ? '改回用 AI 說話' : '改用預寫台詞（不花 AI）') + '</button>' : '') +
      '<div class="my-btns"><button class="my-btn wide warn" data-a="g-exit">' + ic('exit') + '離開包廂（進度會保存）</button></div>', { title: '包廂選單', en: 'MENU', cls: 'tall' });
  });
  M.on('click', 'g-book', function () { roleBook(); });
  M.on('click', 'g-save', function () { save(true); M.toast('存好了，可以隨時從「房間」繼續'); });
  M.on('click', 'g-demo', function () { G.st.demo = !G.st.demo; G.st.forceDemo = G.st.demo; G.st.aiErrs = 0; M.closeSheet(); M.toast(G.st.demo ? '接下來用預寫台詞' : '接下來請 AI 說話'); save(); });
  M.on('click', 'g-horror', function (b) { var o = G.st.opts; o.horror.level = +b.getAttribute('data-v'); M.$$('[data-a="g-horror"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); if (G.stage) G.stage.setHorror(o.horror); save(); });
  M.on('change', 'g-jump', function (t) { G.st.opts.horror.jump = t.checked; if (G.stage) G.stage.setHorror(G.st.opts.horror); save(); });
  M.on('change', 'g-voice', function (t) { G.st.opts.voice = t.checked; if (!t.checked) M.TTS.stop(); save(); });
  M.on('change', 'g-sfx', function (t) { G.st.opts.sfx = t.checked; M.P.sfx = t.checked; if (t.checked) M.SND.ambient(G.sc.theme); else M.SND.stop(); save(); });
  // 問主持人：先找劇本寫好的答案（不花 AI）；沒有才請 AI（不給它真相，所以不會劇透）
  M.on('click', 'g-dm', function () {
    M.sheet('<div class="my-thread" id="gdmth">' + (G.dmLog || []).map(function (x) { return '<div class="th-m' + (x.me ? ' me' : '') + '"><b>' + (x.me ? '你' : '主持人') + '</b><p>' + esc(x.t) + '</p></div>'; }).join('') + '</div>' +
      '<div class="my-chips">' + ['怎麼玩？', '搜證次數怎麼算？', '可以說謊嗎？', '結局怎麼決定？'].map(function (q) { return '<button data-a="g-dm-q" data-v="' + q + '">' + q + '</button>'; }).join('') + '</div>' +
      '<div class="my-compose"><textarea id="gdmq" class="my-ta" rows="2" maxlength="160" placeholder="想問主持人什麼？"></textarea><button class="my-ib pri" data-a="g-dm-send" aria-label="送出">' + ic('send') + '</button></div>' +
      '<p class="my-note">主持人照劇本回答常見問題，不花 AI；其他問題' + (AI.state.s === 'ai' && !G.st.demo ? '會請 AI 回答一次（它不知道真相，不會劇透）。' : '在示範模式只能回答規則與流程。') + '</p>', { title: '問主持人', en: 'ASK THE DM', cls: 'tall' });
  });
  M.on('click', 'g-dm-q', function (b) { var q = $('#gdmq'); if (q) q.value = b.getAttribute('data-v'); });
  M.on('click', 'g-dm-send', function () {
    var q = (($('#gdmq') || {}).value || '').trim(); if (!q || !G) return;
    G.dmLog = G.dmLog || []; G.dmLog.push({ me: true, t: q });
    var st = G.st, sc = G.sc, a = AI.dmFaq(sc, q);
    function show(t) { G.dmLog.push({ t: t }); var th = $('#gdmth'); if (th) { th.innerHTML = G.dmLog.map(function (x) { return '<div class="th-m' + (x.me ? ' me' : '') + '"><b>' + (x.me ? '你' : '主持人') + '</b><p>' + esc(x.t) + '</p></div>'; }).join(''); th.scrollTop = th.scrollHeight; } var qq = $('#gdmq'); if (qq) qq.value = ''; }
    if (a) return show(a);
    if (/兇手|是誰|真相|答案/.test(q)) return show('這要靠你們自己找。');
    if (AI.state.s === 'ai' && !st.demo) {
      var P = AI.dmPrompt(st, sc, q, st.me); show('……');
      AI.request(P.system, P.prompt, { maxTokens: 200, timeoutMs: 30000 }).then(function (t) { st.calls++; G.dmLog.pop(); var s = String(t || '').trim().slice(0, 200); show(/AI|模型/.test(s) || !s ? '這要靠你們自己找。' : s); save(); }, function (e) { G.dmLog.pop(); show(AI.errMsg(e).msg.replace('這次改用預寫台詞', '這題先跳過')); });
      return;
    }
    show('這一題主持人沒辦法回答。規則是：' + (sc.rules[0] || '照流程進行') + '（示範模式只能回答規則與流程）');
  });

  // 推理面板／線索卡會用到的介面（mystery-board.js）
  function api() {
    return {
      get st() { return G && G.st; }, get sc() { return G && G.sc; }, get me() { return G && G.st.me; }, get watch() { return G && watch(); },
      nm: nm, seatP: seatP, areaName: areaName, susBars: susBars,
      shareable: function (k) { return !!G && shareable(k) && E.ORDER.indexOf(G.st.phase) >= E.ORDER.indexOf('search1') && E.ORDER.indexOf(G.st.phase) <= E.ORDER.indexOf('vote'); },
      share: function (k) { return doShare(k); },
      openable: function (fromId) { if (!G || !G.st.me) return null; return E.openables(G.st, G.sc, G.st.me).filter(function (c) { return c.open.from === fromId; })[0] || null; },
      open: function (cid) { M.closeSheet(); openClue(cid); },
      solved: function (k) { E.solve(G.st, k, G.st.me); M.award('jigsaw'); AI.learnAll(G.st, G.sc); save(); paint(); },
      save: function () { save(); }, paint: function () { paint(); }
    };
  }
  Object.defineProperty(window, '__mysG', { get: function () { return G; }, configurable: true });

  M.play = {
    start: start, resume: resume, review: resume, cine: cine,
    cinema: function (sid, eid) { var sc = M.normScript(sid), e = sc && E.endingOf(sc, eid); if (e) cine(sc, e, { closeLabel: '關閉' }); },
    close: close, get G() { return G; }
  };
  window.addEventListener('pagehide', function () { if (G) save(true); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && G) save(true); });
})();
