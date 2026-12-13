/* 迷霧劇場 —— 書本格式劇本的遊戲畫面（os/mystery-book-play.js）
 *
 * 給「已授權改編」的實體推理遊戲（mystery-book-engine.js）：照原作的閱讀順序一步一步發紙本——
 *   劇本頁、記憶折頁（點開展開）、階段信封（拆封）、圖片線索（點開看原圖）、口供（詢問 NPC）、拼圖、抉擇、答題、結局、真相解析。
 * 版面沿用推理包廂（#mygame）：上方包廂舞台（3D booth／2.5D／純文字），下方主持詞、你的紙本、和搭檔的討論。
 * 模式：雙人（你＋AI 搭檔：AI 只拿到自己那份）、單人（原作單人規則：兩份都由你讀、可任意順序）、觀劇（兩位都是 AI）。
 * 沒有 AI：搭檔用劇本寫好的轉述台詞與「從自己紙本摘句」回答；NPC 直接說出口供全文。一切都自動存檔，可從「房間」繼續。 */
(function () {
  'use strict';
  var M = window.MYS; if (!M) return;
  var B = window.MysBook; if (!B) return;
  var AI = M.AI, esc = M.esc, ic = M.ic, $ = M.$;
  var FAST = /[?&#]fast\b/.test(location.search + location.hash) || !!window.MYS_FAST;
  var root = M.root, host = document.getElementById('mygame');
  var ASSET = './mystery/assets/';
  var G = null;   // { st, sc, stage, alive, busy, typing, jig }
  var KIND = { page: '劇本頁', fold: '記憶折頁', memory: '記憶碎片', clue: '線索', testimony: '口供', letter: '書信', photo: '照片', record: '文件', envelope: '信封', review: '真相解析', puzzle: '拼圖' };
  var KIC = { page: 'script', fold: 'book', memory: 'sparkle', clue: 'photo', testimony: 'recorder', letter: 'note', photo: 'photo', record: 'drawer', envelope: 'box', review: 'book', puzzle: 'puzzle' };
  var PH3D = { intro: 'intro', cast: 'intro', read1: 'read', talk: 'discuss', search1: 'search', search2: 'search', discuss1: 'discuss', act2: 'discuss', quiz: 'vote', choice: 'vote', vote: 'vote', ending: 'ending', review: 'ending' };

  // ═════════════════════ 小工具 ═════════════════════
  function st() { return G.st; }
  function sc() { return G.sc; }
  function R(id) { return B.roleOf(G.sc, id); }
  function nm(id) { var r = R(id); return r ? r.name : id === 'me' ? '你' : ''; }
  function mode() { return G.st.opts.mode; }
  function cur() { return B.step(G.st, G.sc) || {}; }
  function img(k) { return ASSET + G.sc.id + '/' + k + '.webp'; }
  function seatP(id) { var r = R(id) || {}, b = (G.st.opts.seatsBy || {})[id]; return { name: r.name || id, color: r.color, avatar: id === G.st.me ? (M.profile().avatar || (r.img ? img(r.img) : '')) : b && b.avatar ? b.avatar : r.img ? img(r.img) : '' }; }
  function hostName() { return G.sc.hostName || '主持'; }
  function save(force) { if (!G) return; if (G.st.opts.autosave || force) M.E.store().save(G.st); }
  function useAI() { return AI.state.s === 'ai' && !G.st.demo; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, FAST ? 10 : ms); }); }
  function txt(t) { return esc(String(t || '')).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').split(/\n/).map(function (l) { return l.trim() ? '<p>' + l + '</p>' : '<p class="sp"></p>'; }).join(''); }
  function taskOf(x, r) { var t = x.task; if (!t) return ''; return typeof t === 'string' ? t : t[r] || ''; }
  function phName(p) { return (M.E.PH[p] || { zh: p }).zh; }
  function chooser() { return G.sc.choice ? G.sc.choice.by : ''; }
  function iChoose() { return mode() === 'one' || (mode() === 'duo' && G.st.me === chooser()); }
  function say(who, text, extra) { var e = Object.assign({ who: who, text: String(text || ''), step: cur().id, at: Date.now() }, extra || {}); G.st.chat.push(e); if (G.st.chat.length > 400) G.st.chat.splice(0, G.st.chat.length - 400); return e; }

  // ═════════════════════ AI（只用自己那份；失敗就用示範台詞） ═════════════════════
  function ask(sys, pr, n) {
    if (!useAI()) return Promise.resolve('');
    G.st.calls++;
    return AI.request(sys, pr, { maxTokens: 320, timeoutMs: 30000 }).then(function (t) { return B.clean(t, n || 200); }, function (e) {
      if (!G) return '';
      G.st.aiErrs = (G.st.aiErrs || 0) + 1;
      var m = AI.errMsg(e); M.toast(m.msg);
      if (G.st.aiErrs >= 2 || m.set) G.st.demo = true;
      return '';
    });
  }
  function persona(r) { var b = (G.st.opts.seatsBy || {})[r]; return b && b.persona ? b.name + '：' + b.persona : ''; }
  function partnerLines(r, kind, q) {
    var s0 = G.st, sc0 = G.sc;
    if (!useAI()) return Promise.resolve(B.demoPartner(s0, sc0, r, kind, q));
    return ask(B.partnerSystem(s0, sc0, r, persona(r)), B.partnerPrompt(s0, sc0, r, kind, q)).then(function (t) { return t ? [t] : B.demoPartner(s0, sc0, r, kind, q); });
  }

  // ═════════════════════ 舞台：3D booth（主題不支援就用 manor）／2.5D／純文字 ═════════════════════
  function propsNow() {
    var s0 = G.st, x = cur();
    return B.stepDocs(s0, G.sc, x).filter(function (k) { var d = G.sc.docs[k]; return d && d.kind !== 'review' && (!d.env || s0.opened['env:' + d.env]); }).slice(0, 8).map(function (k) {
      var d = G.sc.docs[k]; return { id: k, kind: d.kind === 'testimony' ? 'recorder' : B.PROP[d.kind] || 'item', label: Array.from(d.npc ? G.sc.npcs[d.npc].name : d.title).slice(0, 10).join(''), area: s0.area, found: !!s0.opened[k] };
    });
  }
  function Stage25(el) {
    var SL = [[16, 78], [84, 78], [36, 90], [64, 90]];
    function draw() {
      if (!G) return;
      var s0 = G.st, sc0 = G.sc, a = sc0.areas.filter(function (x) { return x.id === s0.area; })[0] || sc0.areas[0];
      var seats = s0.cast.map(function (r, i) { var x = i === 0 ? 30 : 70; return '<button class="s25-seat' + (r === s0.me ? ' you' : '') + (G.typing === r ? ' talk' : '') + '" data-a="bk-seat" data-r="' + esc(r) + '" style="left:' + x + '%;top:52%;z-index:52">' + M.av(seatP(r)) + '<b>' + esc(nm(r)) + (r === s0.me ? '<em>你</em>' : '') + '</b></button>'; }).join('');
      var PL = propsNow(), cnt = PL.length;
      var pr = PL.map(function (p, i) { var s = cnt <= 4 ? SL[i] : [((i % 4) + 0.5) / 4 * 100, i < 4 ? 76 : 92]; return '<button class="s25-prop' + (p.found ? ' done' : '') + '" data-a="bk-doc" data-d="' + esc(p.id) + '" style="left:' + s[0] + '%;top:' + s[1] + '%" aria-label="' + esc(p.label) + '">' + ic(p.kind) + '<small>' + esc(p.label) + '</small></button>'; }).join('');
      el.innerHTML = '<div class="s25 t-' + esc(sc0.theme) + ' main bk-s25 a-' + esc(s0.area) + '"><div class="s25-wall"><i></i><i></i><i></i></div><div class="s25-floor"></div><div class="s25-lamp"></div><div class="s25-table"><i></i></div>' +
        '<div class="s25-name"><small>' + esc(sc0.room) + '</small><b>' + esc(a.name) + '</b></div>' + seats + pr + '</div>';
    }
    return { kind: '25d', update: draw, speak: function () { draw(); }, setPhase: function (p) { el.setAttribute('data-phase', p); }, fx: function (n, o) { return M.fx(n, o); }, dispose: function () { el.innerHTML = ''; } };
  }
  function StageText() { return { kind: 'text', update: function () {}, speak: function () {}, setPhase: function () {}, fx: function (n, o) { return M.fx(n, o); }, dispose: function () {} }; }
  function theme3d(D) { var t = G.sc.theme; return D && Array.isArray(D.themes) && D.themes.some(function (x) { return x && x.id === t; }) ? t : 'manor'; }
  function mountStage() {
    var el = $('#gstage'), s0 = G.st;
    if (G.stage) { try { G.stage.dispose(); } catch (e) { /* 略過 */ } G.stage = null; }
    if (s0.opts.scene === 'text') { el.hidden = true; host.classList.add('textmode'); G.stage = StageText(); return; }
    el.hidden = false; host.classList.remove('textmode');
    G.stage = Stage25(el); G.stage.update(); G.stage.setPhase(s0.phase);
    if (s0.opts.scene !== '3d' || !M.want3d('3d') || s0.phase === 'review') return;
    el.classList.add('loading');
    var g0 = G;
    M.load3d().then(function (D) {
      el.classList.remove('loading');
      if (!G || G !== g0 || !G.alive) return;
      if (!D) { M.toast('3D 場景用不了，改用 2.5D（' + M.D3.why + '）'); return; }
      var sc0 = G.sc, box = document.createElement('div'); box.className = 'g-3d';
      try {
        var s3 = D.booth(box, {
          theme: theme3d(D), areas: sc0.areas.map(function (a) { return { id: a.id, name: a.name }; }),
          seats: s0.cast.map(function (r) { var p = seatP(r); return { id: r, name: p.name, color: p.color, you: r === s0.me }; }),
          props: propsNow(), horror: { level: 0, jump: false },
          onProp: function (id) { openDoc(id); }, onSeat: function (id) { seatTap(id); }, onArea: function () { }
        });
        if (!s3 || typeof s3.setProps !== 'function') throw new Error('booth 沒有回傳舞台');
        G.stage.dispose(); el.innerHTML = ''; el.appendChild(box);
        G.stage = { kind: '3d',
          update: function () { try { s3.setProps(propsNow()); if (s3.area !== G.st.area) s3.goArea(G.st.area); } catch (e) { /* 略過 */ } },
          speak: function (id, on) { try { s3.speak(id, on); } catch (e) { /* 略過 */ } },
          setPhase: function (p) { try { s3.setPhase(PH3D[p] || 'default'); } catch (e) { /* 略過 */ } },
          fx: function (n, o) { try { return Promise.resolve(s3.fx(n, o)); } catch (e) { return M.fx(n, o); } },
          dispose: function () { try { s3.dispose(); } catch (e) { /* 略過 */ } }
        };
        G.stage.setPhase(s0.phase); try { s3.goArea(s0.area); } catch (e) { /* 略過 */ }
      } catch (e) {
        try { console.warn('[迷霧劇場] 3D 包廂沒有啟動，改用 2.5D：' + (e && e.message)); } catch (x) { /* 略過 */ }
        G.stage = Stage25(el); G.stage.update(); G.stage.setPhase(s0.phase);
      }
    });
  }
  function seatTap(r) { if (!G) return; if (r === G.st.me || mode() !== 'duo') return M.toast(nm(r)); var t = $('#bksay'); if (t) { t.focus(); t.scrollIntoView({ block: 'center' }); } }

  // ═════════════════════ 開局、繼續、離開 ═════════════════════
  function start(d, sc0) {
    var md = d.mode === 'watch' ? 'watch' : d.mode === 'one' ? 'one' : 'duo';
    var s0 = B.create(sc0, { mode: md, scene: d.scene, voice: d.voice, sfx: d.sfx, autosave: d.autosave, diff: d.diff, seatsBy: d.seatsBy || {}, seed: Date.now() % 997 });
    s0.demo = AI.state.s !== 'ai';
    if (md === 'one') sc0.steps.forEach(function (x) { Object.keys(x.give || {}).forEach(function (r) { (x.give[r] || []).forEach(function (k) { var dd = sc0.docs[k]; if (dd && dd.kind !== 'review' && !(x.ph === 'ending' || x.ph === 'review')) s0.cast.forEach(function (c) { if (r === 'all' || r === c) B.learn(s0, c, k); }); }); }); });
    open(s0, sc0); save(true);
  }
  function resume(s0, sc0) { open(s0, sc0); }
  function open(s0, sc0) {
    if (G) close(true);
    if (M.play && M.play.G) M.play.close(true);
    G = { st: s0, sc: sc0, stage: null, alive: true, busy: false, typing: '', jig: null };
    M.S.screen = 'game';
    if (M.S.hall) { try { M.S.hall.dispose(); } catch (e) { /* 略過 */ } M.S.hall = null; }
    host.innerHTML = '<header class="g-top"><button class="my-ib" data-a="bk-menu" aria-label="選單">' + ic('list') + '</button><div class="g-tt" id="gtt"></div>' +
      '<button class="my-ib" data-a="bk-docs" aria-label="我的紙本">' + ic('note') + '<em class="g-badge" id="gbadge"></em></button></header>' +
      '<ol class="g-prog" id="gprog"></ol><div class="g-main"><div class="g-stage" id="gstage"></div><div class="g-panel bk-panel" id="gpanel" aria-live="polite"></div></div><footer class="g-foot" id="gfoot"></footer>';
    host.hidden = false; host.classList.add('bk'); root.classList.add('ingame');
    requestAnimationFrame(function () { host.classList.add('on'); });
    M.tabs.hidden = true;
    if (s0.opts.sfx !== false) M.SND.ambient(sc0.theme);
    mountStage();
    paint();
    AI.check().then(function () { if (!G) return; if (s0.demo === true && s0.calls === 0 && s0.phase === 'intro' && AI.state.s === 'ai') s0.demo = false; paint(); auto(); });
  }
  function close(silent) {
    if (!G) return;
    G.alive = false; save(true);
    try { if (G.stage) G.stage.dispose(); } catch (e) { /* 略過 */ }
    M.TTS.stop(); M.SND.stop();
    G = null; host.classList.remove('on', 'bk'); root.classList.remove('ingame');
    host.hidden = true; host.innerHTML = '';
    M.closeSheet();
    if (!silent) { M.S.screen = ''; M.S.tab = 'rooms'; M.render(); }
  }

  // ═════════════════════ 自動：搭檔轉述、AI 抉擇、AI 答題 ═════════════════════
  function auto() {
    if (!G || G.busy) return;
    var s0 = G.st, sc0 = G.sc, x = cur(), g0 = G, seats = B.aiSeats(s0);
    var todo = seats.filter(function (r) { return x.partner && x.partner[r] && !s0.said['p:' + x.id + ':' + r]; });
    var needChoice = x.choice && !s0.choice && !iChoose() && seats.indexOf(chooser()) >= 0;
    var needPiece = x.form === 'pieces' && seats.filter(function (r) { return !s0.said['piece:' + r]; });
    var needQ = x.form === 'question' && seats.filter(function (r) { return !s0.said['q:' + r] && (mode() === 'watch' || s0.forms.q); });
    if (!todo.length && !needChoice && !(needPiece && needPiece.length) && !(needQ && needQ.length)) {
      if (x.ph === 'ending' && !s0.said['cine:' + x.id]) return cinematic();
      return;
    }
    G.busy = true; paint();
    var p = Promise.resolve();
    todo.forEach(function (r) {
      p = p.then(function () { if (!G || G !== g0) return; G.typing = r; paint(); return partnerLines(r, 'step'); }).then(function (L) {
        if (!G || G !== g0) return;
        s0.said['p:' + x.id + ':' + r] = true;
        return (L || []).reduce(function (q, line) { return q.then(function () { if (!G || G !== g0) return; say(r, line, { ai: useAI() }); if (G.stage) G.stage.speak(r, true); speakTTS(line); paint(); return wait(700); }); }, Promise.resolve());
      });
    });
    if (needPiece && needPiece.length) needPiece.forEach(function (r) { p = p.then(function () { if (!G || G !== g0) return; B.setPiece(s0, r, B.demoPiece(s0, sc0, r)); s0.said['piece:' + r] = true; say(r, '我把我那一块填好了。'); paint(); return wait(400); }); });
    if (needQ && needQ.length) needQ.forEach(function (r) {
      p = p.then(function () { if (!G || G !== g0) return; G.typing = r; paint(); return useAI() ? ask(B.partnerSystem(s0, sc0, r, persona(r)), B.partnerPrompt(s0, sc0, r, 'answer', sc0.question.q)) : ''; }).then(function (t) {
        if (!G || G !== g0) return; s0.forms['q:' + r] = t || sc0.question.demo; s0.said['q:' + r] = true; say(r, s0.forms['q:' + r], { answer: true }); paint();
      });
    });
    if (needChoice) p = p.then(function () {
      if (!G || G !== g0) return; G.typing = chooser(); paint();
      return wait(900).then(function () { return useAI() ? ask(B.partnerSystem(s0, sc0, chooser(), persona(chooser())), B.partnerPrompt(s0, sc0, chooser(), 'choice'), 40) : ''; });
    }).then(function (t) {
      if (!G || G !== g0 || s0.choice) return;
      var c = (t && B.parseChoice(sc0, t)) || B.demoChoice(s0, sc0); B.choose(s0, sc0, c);
      var o = sc0.choice.options.filter(function (z) { return z.id === c; })[0];
      say(chooser(), mode() === 'watch' ? '（' + nm(chooser()) + '做出了选择：' + o.label + '）' : o.tell, { tell: true });
      M.SND.sfx('bell');
    });
    p.then(function () { if (!G || G !== g0) return; G.busy = false; G.typing = ''; save(); paint(); auto(); }, function (e) { if (G) { G.busy = false; G.typing = ''; paint(); } try { console.warn('[迷霧劇場] ' + (e && e.message)); } catch (x2) { /* 略過 */ } });
  }
  function speakTTS(line) { if (G && G.st.opts.voice) M.TTS.say(line, { rate: 1 }); }
  function goNext() {
    if (!G || G.busy) return;
    var s0 = G.st, why = B.blocked(s0, G.sc);
    if (why) return M.toast(why);
    var r = B.next(s0, G.sc); if (!r) return;
    M.closeSheet(); M.SND.sfx('page');
    if (G.stage) { G.stage.update(); G.stage.setPhase(s0.phase); }
    if (s0.phase === 'review' && G.stage && G.stage.kind === '3d') { try { G.stage.dispose(); } catch (e) { /* 略過 */ } G.stage = StageText(); var el = $('#gstage'); if (el) el.innerHTML = ''; }
    save(); var pn = $('#gpanel'); if (pn) pn.scrollTop = 0;
    paint(); auto();
  }

  // ═════════════════════ 結局 ═════════════════════
  function record() {
    var s0 = G.st, sc0 = G.sc; if (!s0.result || s0.result.recorded) return;
    s0.result.recorded = true;
    var e = B.endingOf(sc0, s0.result.ending) || {}, h = M.honor();
    h.endings[sc0.id + ':' + e.id] = h.endings[sc0.id + ':' + e.id] || { at: Date.now() };
    h.records.unshift({ id: s0.id, sid: sc0.id, title: sc0.title, ending: e.id, endingName: e.name, grade: '', role: s0.me ? nm(s0.me) : mode() === 'one' ? '單人' : '', mode: mode() === 'watch' ? 'watch' : 'solo', at: Date.now() });
    M.saveHonor(h); M.award('first');
    if (e.kind === 'true') M.award('truth');
    if (mode() === 'watch') M.award('watcher');
  }
  function cinematic() {
    var s0 = G.st, x = cur(), e = B.endingOf(G.sc, s0.result && s0.result.ending); if (!e) return;
    s0.said['cine:' + x.id] = true; record(); save(true);
    if (G.stage && G.stage.kind === '3d') G.stage.fx('ending', { name: e.name, kind: e.kind });
    if (M.play && M.play.cine) M.play.cine(G.sc, e).then(function () { if (G) paint(); }); else paint();
  }

  // ═════════════════════ 紙本 ═════════════════════
  function docBtn(k) {
    var s0 = G.st, d = G.sc.docs[k]; if (!d) return '';
    if (d.kind === 'testimony') {
      var N = G.sc.npcs[d.npc] || {};
      return '<button class="bk-doc npc' + (s0.said['npc:' + k] ? ' read' : '') + '" data-a="bk-npc" data-n="' + esc(d.npc) + '"><span class="bk-por"><img src="' + esc(img(N.img)) + '" alt="" loading="lazy"></span><span><small>口供 · 詢問</small><b>' + esc(d.title) + '</b></span>' + (s0.said['npc:' + k] ? ic('check') : ic('chev')) + '</button>';
    }
    var who = d.role && mode() !== 'duo' ? '<em class="bk-who" style="--c:' + esc((R(d.role) || {}).color || '#C9A15A') + '">' + esc(nm(d.role)) + '</em>' : '';
    var lock = d.puzzle && !s0.solved[k];
    return '<button class="bk-doc k-' + d.kind + (s0.opened[k] ? ' read' : '') + (d.missing ? ' missing' : '') + '" data-a="bk-doc" data-d="' + esc(k) + '">' +
      (d.img && !lock ? '<span class="bk-th"><img src="' + esc(img(d.img)) + '" alt="" loading="lazy" decoding="async"></span>' : '<span class="bk-ic">' + ic(lock ? 'puzzle' : KIC[d.kind] || 'note') + '</span>') +
      '<span><small>' + esc(lock ? '拼圖 · 先拼好' : d.missing ? '素材缺件' : KIND[d.kind] || '紙本') + (d.pub ? ' · 可公開展示' : '') + '</small><b>' + esc(d.title) + '</b>' + who + '</span>' + (s0.opened[k] ? ic('check') : ic('chev')) + '</button>';
  }
  function docsHtml(x) {
    var s0 = G.st, L = B.stepDocs(s0, G.sc, x); if (!L.length) return '';
    var env = x.env, inEnv = L.filter(function (k) { return env && G.sc.docs[k].env === env.id; }), out = L.filter(function (k) { return inEnv.indexOf(k) < 0; });
    var h = '<section class="g-card bk-docs"><h3>' + ic('note') + (mode() === 'duo' ? '你這一步拿到的紙本' : '這一步的紙本') + '<small>' + (mode() === 'duo' ? '劇本頁、記憶只有你看得到；標「可公開展示」的線索才能直接給對方看，其他只能轉述。' : mode() === 'one' ? esc(G.sc.oneRule || '兩份都由你閱讀。') : '觀劇模式：兩位 AI 的紙本你都看得到。') + '</small></h3>';
    h += '<div class="bk-list">' + out.map(docBtn).join('') + '</div>';
    if (inEnv.length) {
      if (!s0.opened['env:' + env.id]) h += '<button class="bk-env" data-a="bk-env" data-v="' + esc(env.id) + '"><span class="bk-seal">' + ic('box') + '</span><span><small>階段信封</small><b>「' + esc(env.name) + '」</b><i>點一下拆開</i></span></button>';
      else h += '<div class="bk-envin"><small>信封「' + esc(env.name) + '」</small><div class="bk-list">' + inEnv.map(docBtn).join('') + '</div></div>';
    }
    return h + '</section>';
  }
  function paper(k) {
    var s0 = G.st, sc0 = G.sc, d = sc0.docs[k];
    var h = '<article class="bk-paper k-' + d.kind + '"' + (d.role ? ' style="--c:' + esc((R(d.role) || {}).color || '#C9A15A') + '"' : '') + '>';
    h += '<header><small>' + esc(KIND[d.kind] || '紙本') + (d.role ? ' · ' + esc(nm(d.role)) : '') + '</small><b>' + esc(d.title) + '</b></header>';
    if (d.missing) return h + '<p class="my-note">原作配件「' + esc(d.title) + '」不在授權素材裡，這一版暫缺。可以先依其他人的口供了解現場。</p></article>';
    if (d.puzzle && !s0.solved[k]) return h + jigHtml(k) + '</article>';
    if (d.img) h += '<button class="bk-img" data-a="bk-zoom" data-d="' + esc(k) + '" aria-label="放大圖片"><img src="' + esc(img(d.img)) + '" alt="' + esc(d.title) + '" decoding="async"><i>' + ic('zoom') + '</i></button>';
    if (d.kind === 'fold') h += '<div class="bk-fold' + (s0.opened['fold:' + k] ? ' open' : '') + '"><div class="bk-tx">' + txt(d.text) + '</div><button class="my-btn sm bk-unfold" data-a="bk-unfold" data-d="' + esc(k) + '">' + ic('flip') + (s0.opened['fold:' + k] ? '收起折頁' : '展開折頁') + '</button></div>';
    else if (d.text) h += d.img ? '<details class="bk-alt"><summary>文字版（抄錄）</summary><div class="bk-tx">' + txt(d.text) + '</div></details>' : '<div class="bk-tx">' + txt(d.text) + '</div>';
    if (d.role && mode() === 'duo' && d.kind !== 'clue') h += '<p class="my-note bk-rule">' + ic('lock') + '只有你看得到。' + (sc0.shareRule ? esc(sc0.shareRule) : '') + '</p>';
    return h + '</article>';
  }
  function openDoc(k) {
    if (!G) return; var d = G.sc.docs[k]; if (!d) return;
    if (d.kind === 'testimony') return npcSheet(d.npc);
    if (!B.sees(G.st, G.sc, k)) return M.toast('這份紙本不在你手上');
    B.open(G.st, k); if (d.kind === 'fold' && !G.st.opened['fold:' + k]) { /* 折頁先折著 */ }
    M.sheet(paper(k), { title: d.title, en: (KIND[d.kind] || 'DOC'), cls: 'tall bk-sheet', onClose: function () { G && (G.jig = null); } });
    save(); paint(); if (G.stage) G.stage.update();
  }
  function refreshDoc(k) { var sh = document.querySelector('.bk-sheet .my-sh-b'); if (sh) sh.innerHTML = paper(k); }

  // 拼圖：點兩塊交換
  function jigHtml(k) {
    var d = G.sc.docs[k], P = d.puzzle, n = P.cols * P.rows;
    if (!G.jig || G.jig.k !== k) {
      var a = []; for (var i = 0; i < n; i++) a.push(i);
      var seed = B.plain(G.st.id).length + 7; for (var j = n - 1; j > 0; j--) { seed = (seed * 9301 + 49297) % 233280; var r = Math.floor(seed / 233280 * (j + 1)); var t = a[j]; a[j] = a[r]; a[r] = t; }
      if (a.every(function (v, q) { return v === q; })) { var t2 = a[0]; a[0] = a[1]; a[1] = t2; }
      G.jig = { k: k, a: a, sel: -1 };
    }
    var J = G.jig, ok = J.a.filter(function (v, q) { return v === q; }).length;
    return '<p class="my-note">這份公告板被撕成了 ' + n + ' 塊。點兩塊交換位置，拼回原樣。<b class="bk-jn">' + ok + ' / ' + n + '</b></p>' +
      '<div class="bk-jig" style="--c:' + P.cols + ';--r:' + P.rows + ';aspect-ratio:' + (P.ratio || '783 / 1100') + '">' + J.a.map(function (v, q) {
        var cx = v % P.cols, cy = Math.floor(v / P.cols);
        return '<button data-a="bk-jig" data-i="' + q + '" class="' + (J.sel === q ? 'sel' : '') + (v === q ? ' ok' : '') + '" style="background-image:url(' + esc(img(d.img)) + ');background-position:' + (cx / (P.cols - 1) * 100).toFixed(2) + '% ' + (cy / (P.rows - 1) * 100).toFixed(2) + '%" aria-label="第 ' + (q + 1) + ' 塊"></button>';
      }).join('') + '</div><div class="my-btns sm"><button class="my-btn sm ghost" data-a="bk-jig-skip" data-d="' + esc(k) + '">跳過拼圖，直接拼好</button></div>';
  }

  // ═════════════════════ NPC 詢問 ═════════════════════
  function npcAsker() { return mode() === 'duo' ? G.st.me : null; }
  function npcSheet(n) {
    var s0 = G.st, sc0 = G.sc, N = sc0.npcs[n]; if (!N) return;
    var ds = B.npcDocs(s0, sc0, n, npcAsker()); if (!ds.length) return M.toast('還沒有問到這個人');
    var H = s0.npc[n] = s0.npc[n] || [];
    ds.forEach(function (k) { if (!s0.said['npc:' + k]) { s0.said['npc:' + k] = true; B.open(s0, k); H.push({ q: '', a: B.plain(sc0.docs[k].text), doc: k }); } });
    save(); paint();
    M.sheet(npcHtml(n), { title: '詢問' + N.name, en: 'TESTIMONY', cls: 'tall bk-sheet bk-npcs' });
  }
  function npcHtml(n) {
    var s0 = G.st, sc0 = G.sc, N = sc0.npcs[n], H = s0.npc[n] || [], ai = useAI();
    var h = '<div class="bk-npch"><span class="bk-por xl"><img src="' + esc(img(N.img)) + '" alt=""></span><span><b>' + esc(N.name) + '</b><small>' + (ai ? 'AI 扮演，只依口供原文回答' : '示範模式：直接說出口供全文') + '</small></span></div><div class="bk-qa" id="bkqa">';
    h += H.map(function (x) { return (x.q ? '<div class="f-say me"><div><b>你</b><p>' + esc(x.q) + '</p></div></div>' : '<p class="f-sys">' + esc(sc0.docs[x.doc] ? sc0.docs[x.doc].title : '') + '</p>') + '<div class="f-say npc"><span class="bk-por sm"><img src="' + esc(img(N.img)) + '" alt=""></span><div><b>' + esc(N.name) + (x.ai ? '<em class="ai">AI</em>' : '') + '</b><p class="pre">' + txt(x.a) + '</p></div></div>'; }).join('');
    if (G.npcBusy === n) h += '<div class="f-say typing"><div><b>' + esc(N.name) + '</b><p><i></i><i></i><i></i></p></div></div>';
    h += '</div><div class="bk-ask"><input class="my-in" id="bknq" maxlength="80" placeholder="' + (ai ? '再問一句（只會依口供回答）' : '追問（示範模式：從口供裡找出相關的話）') + '"><button class="my-btn sm pri" data-a="bk-npc-ask" data-n="' + esc(n) + '">' + ic('send') + '問</button></div>';
    return h;
  }
  function npcAsk(n, q) {
    var s0 = G.st, sc0 = G.sc, H = s0.npc[n] = s0.npc[n] || [], g0 = G;
    if (!q) return;
    var r = npcAsker();
    G.npcBusy = n; refreshNpc(n);
    var p = useAI() ? ask(B.npcSystem(s0, sc0, n), B.npcPrompt(s0, sc0, n, r, q, H.filter(function (x) { return x.q; })), 220) : Promise.resolve('');
    p.then(function (t) { if (!G || G !== g0) return; G.npcBusy = ''; H.push({ q: q, a: t || B.demoNpc(s0, sc0, n, r, q), ai: !!t }); save(); refreshNpc(n); });
  }
  function refreshNpc(n) { var sh = document.querySelector('.bk-npcs .my-sh-b'); if (sh) { sh.innerHTML = npcHtml(n); var qa = $('#bkqa'); if (qa) qa.scrollTop = qa.scrollHeight; } }

  // ═════════════════════ 各步驟的面板 ═════════════════════
  function introHtml() {
    var sc0 = G.sc;
    return '<section class="g-card intro t-' + esc(sc0.theme) + '"><div class="in-art">' + M.art(sc0.theme) + '</div><small>' + esc(sc0.code + ' · ' + sc0.room) + '</small><b>' + esc(sc0.title) + '</b><em>' + esc(sc0.en) + '</em>' +
      '<p class="bk-lic"><em class="my-badge gold">已授權改編</em>' + esc(sc0.license) + (sc0.author ? ' · 作者 ' + esc(sc0.author) : '') + '</p>' +
      (sc0.warnings.length ? '<ul class="g-warns">' + sc0.warnings.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' : '') + '</section>' +
      '<section class="g-card"><h3>' + ic('info') + (mode() === 'duo' ? '雙人：你＋AI 搭檔' : mode() === 'one' ? '單人模式' : '觀劇模式') + '</h3><p class="my-p">' + esc(mode() === 'duo' ? '你和 AI 搭檔各拿一份劇本，照原作順序一步一步讀。搭檔只看得到自己那一份；你們要互相轉述、討論，才拼得出真相。' : mode() === 'one' ? (sc0.oneRule || '兩份都由你一人閱讀。') : '兩位 AI 各自拿著自己的劇本，你看得到他們所有的紙本與對話。') + '</p>' + (sc0.shareRule ? '<p class="my-note">' + esc(sc0.shareRule) + '</p>' : '') + '</section>';
  }
  function castHtml() {
    var s0 = G.st, sc0 = G.sc;
    if (mode() !== 'duo') return '<section class="g-card"><h3>' + ic('users') + '登場角色</h3>' + sc0.roles.map(function (r) { return '<div class="my-role">' + M.av(seatP(r.id)) + '<span><b>' + esc(r.name) + '<small>' + esc(r.title) + '</small></b><i>' + esc(r.public) + '</i></span></div>'; }).join('') + '<p class="my-note">' + (mode() === 'one' ? '兩份都由你閱讀。' : '兩位都由 AI 扮演。') + '</p></section>';
    return '<section class="g-card"><h3>' + ic('mask') + '選擇你的角色<small>另一位由 AI 搭檔扮演' + '</small></h3><div class="g-roles">' + sc0.roles.map(function (r) {
      var b = (s0.opts.seatsBy || {})[r.id];
      return '<button class="g-role" data-a="bk-pick" data-r="' + esc(r.id) + '" aria-pressed="' + (s0.me === r.id) + '">' + M.av({ name: r.name, color: r.color, avatar: r.img ? img(r.img) : '' }) + '<span><b>' + esc(r.name) + '<small>' + esc(r.title) + '</small></b><i>' + esc(r.public) + '</i>' + (b ? '<em class="my-badge">邀請了「' + esc(b.name) + '」</em>' : '') + '</span></button>';
    }).join('') + '</div></section>';
  }
  function taskHtml(x) {
    if (!x.task) return '';
    var s0 = G.st, rs = mode() === 'duo' ? [s0.me] : s0.cast, L = [];
    rs.forEach(function (r) { var t = taskOf(x, r); if (t && L.indexOf(t) < 0) L.push(t); });
    if (!L.length) return '';
    return '<section class="g-card bk-task"><h3>' + ic('star') + '這一步要做的事</h3>' + L.map(function (t) { return '<p class="my-p">' + esc(t) + '</p>'; }).join('') + '</section>';
  }
  function feedHtml(x) {
    var s0 = G.st, h = (x.say || []).map(function (l) { return '<div class="f-dm"><span>' + esc(hostName()) + '</span><p>' + esc(l) + '</p></div>'; }).join('');
    h += s0.chat.filter(function (c) { return c.step === x.id; }).map(function (c) {
      if (c.who === 'dm') return '<div class="f-dm"><span>' + esc(hostName()) + '</span><p>' + esc(c.text) + '</p></div>';
      var mine = c.who === 'me';
      return '<div class="f-say' + (mine ? ' me' : '') + (c.tell ? ' tell' : '') + '">' + (mine ? M.av(seatP(s0.me || s0.cast[0])) : M.av(seatP(c.who))) + '<div><b>' + esc(mine ? '你' : nm(c.who)) + (c.ai ? '<em class="ai">AI</em>' : '') + (c.answer ? '<em>答案</em>' : '') + '</b><p>' + esc(c.text) + '</p></div></div>';
    }).join('');
    if (G.typing) h += '<div class="f-say typing">' + M.av(seatP(G.typing)) + '<div><b>' + esc(nm(G.typing)) + '</b><p><i></i><i></i><i></i></p></div></div>';
    return '<div class="g-feed" id="gfeed">' + h + '</div>';
  }
  function composeHtml(x) {
    if (mode() !== 'duo' || !x.partner || G.busy) return '';
    var p = B.partnerOf(G.st);
    return '<section class="g-card compose bk-compose"><h3>' + ic('whisper') + '和' + esc(nm(p)) + '討論<small>用自己的話轉述你讀到的；也可以問' + esc(nm(p)) + '他那邊的事。' + (G.sc.hans ? '（劇本是簡體原文，用繁體或簡體發言都可以）' : '') + '</small></h3>' +
      '<textarea id="bksay" class="my-ta" rows="2" maxlength="200" placeholder="我這邊讀到…"></textarea><div class="my-btns sm">' +
      ['你那邊讀到了什麼？', '你怎麼看這件事？'].map(function (q) { return '<button class="my-btn sm ghost" data-a="bk-q" data-v="' + esc(q) + '">' + esc(q) + '</button>'; }).join('') +
      '<button class="my-btn sm pri" data-a="bk-say">' + ic('send') + '發言</button></div></section>';
  }
  function choiceHtml(x) {
    var s0 = G.st, C = G.sc.choice; if (!x.choice || !C) return '';
    if (s0.choice) { var o = C.options.filter(function (z) { return z.id === s0.choice; })[0]; return '<section class="g-card bk-choice done"><h3>' + ic('mask') + '抉擇</h3><p class="my-p">' + (iChoose() || mode() === 'watch' ? esc(nm(C.by)) + '選擇了：<b>' + esc(o.label) + '</b>' : esc(nm(C.by)) + '告訴你：<b>' + esc(o.tell) + '</b>') + '</p></section>'; }
    if (!iChoose()) return '<section class="g-card bk-choice"><h3>' + ic('mask') + '抉擇<small>' + esc(nm(C.by)) + '正在做選擇……他會告訴你接下來要讀第幾頁。</small></h3></section>';
    return '<section class="g-card bk-choice"><h3>' + ic('mask') + esc(C.q) + '<small>' + esc(C.warn || '') + '</small></h3><div class="bk-opts">' + C.options.map(function (o) { return '<button class="my-btn" data-a="bk-choose" data-v="' + esc(o.id) + '">' + esc(o.label) + '</button>'; }).join('') + '</div></section>';
  }
  function mengpoHtml(x) {
    if (x.form !== 'mengpo') return '';
    var F = G.st.forms, ro = false;
    if (mode() === 'watch') return '<section class="g-card bk-form"><h3>' + ic('board') + '孟婆考驗<small>觀劇模式：兩位 AI 只填「再续前缘」拼圖；關係圖與事故原因原作不判定對錯，請點開上面的「孟婆考验」看題目。</small></h3></section>';
    function fld(k, label, ph) { return '<label class="my-fld"><span>' + esc(label) + '</span><textarea class="my-ta" rows="3" maxlength="400" data-bk-f="' + k + '" placeholder="' + esc(ph) + '"' + (ro ? ' readonly' : '') + '>' + esc(F[k] || '') + '</textarea></label>'; }
    return '<section class="g-card bk-form"><h3>' + ic('board') + '孟婆考驗<small>原作不判定這幾題的對錯（不影響結局）；寫下來，復盤時可以對照。關係圖請點開上面的「孟婆考验」看原圖。</small></h3>' +
      fld('rel', '1. 所有人的名字與人物關係（好友／情侶／同事…）', '例如：A —好友— B …') + fld('couple', '情侶們之間的關係（戀愛中／分手／求婚）', '') + fld('cause', '3. 事故發生的原因，以及火災的始作俑者', '') +
      (ro ? '' : '<div class="my-btns sm"><button class="my-btn sm" data-a="bk-form-save">' + ic('check') + '記下來</button></div>') + '</section>';
  }
  function piecesHtml(x) {
    if (x.form !== 'pieces') return '';
    var s0 = G.st, Q = G.sc.quiz, done = !!s0.result;
    var h = '<section class="g-card bk-pieces' + (done ? ' joined' : '') + '"><h3>' + ic('puzzle') + '「再续前缘」拼图<small>' + (done ? '兩塊拼在一起了。' : mode() === 'duo' ? '你填自己那一塊；搭檔填好的那一塊如果你有不同意見，可以直接改，搭檔會同意。' : mode() === 'one' ? '兩塊都由你填。' : '兩位 AI 各填一塊。') + '</small></h3><div class="bk-pz">';
    h += Object.keys(Q.pieces).map(function (r) {
      var q = Q.pieces[r], v = s0.pieces[r] || {}, ro = done || mode() === 'watch';
      return '<div class="bk-pc p-' + esc(r) + '"><small>' + esc(q.label) + ' · ' + esc(nm(r)) + (r === s0.me ? '（你）' : '') + '</small>' + q.fields.map(function (f) {
        return '<label><span>' + esc(f[1]) + '</span><input class="my-in" data-bk-p="' + esc(r) + '" data-f="' + esc(f[0]) + '" value="' + esc(v[f[0]] || '') + '" maxlength="24" placeholder="' + (f[2] === 'date' ? '____ 年 __ 月 __ 日' : '____') + '"' + (ro ? ' readonly' : '') + '></label>';
      }).join('') + (q.after ? '<p>' + esc(q.after) + '</p>' : '') + '</div>';
    }).join('') + '</div>';
    if (!done && mode() !== 'watch') h += '<div class="my-btns sm"><button class="my-btn pri" data-a="bk-join">' + ic('puzzle') + '把兩塊拼在一起</button></div>';
    if (!done && mode() === 'watch') h += '<div class="my-btns sm"><button class="my-btn pri" data-a="bk-join">' + ic('puzzle') + '拼在一起</button></div>';
    return h + '</section>';
  }
  function questionHtml(x) {
    if (x.form !== 'question' || !G.sc.question) return '';
    var s0 = G.st, Q = G.sc.question, mine = s0.forms.q;
    if (mode() === 'watch') return '<section class="g-card bk-form"><h3>' + ic('bulb') + esc(Q.q) + '<small>原作不判定對錯；復盤時可以對照真相解析。</small></h3></section>';
    return '<section class="g-card bk-form"><h3>' + ic('bulb') + esc(Q.q) + '<small>雙方共同回答。原作不判定對錯；復盤時可以對照真相解析。</small></h3>' +
      (mine ? '<p class="my-p">你的回答：' + esc(mine) + '</p>' : '<textarea class="my-ta" id="bkqa-in" rows="3" maxlength="300" placeholder="我覺得……"></textarea><div class="my-btns sm"><button class="my-btn sm pri" data-a="bk-answer">' + ic('send') + '說出我的答案</button></div>') + '</section>';
  }
  function endingHtml() {
    var s0 = G.st, e = s0.result && B.endingOf(G.sc, s0.result.ending); if (!e) return '';
    return '<section class="g-card end k-' + esc(e.kind) + '"><small>ENDING</small><b>' + esc(e.name) + '</b><i>「' + esc(e.quote) + '」</i><div class="my-btns sm"><button class="my-btn sm" data-a="bk-replay">' + ic('film') + '重看結局</button>' + (e.doc ? '<button class="my-btn sm" data-a="bk-read" data-d="' + esc(e.doc) + '">' + ic('book') + '結局原文</button>' : '') + '</div></section>';
  }
  function reviewHtml() {
    var s0 = G.st, sc0 = G.sc, Q = sc0.quiz, h = endingHtml();
    if (Q) {
      h += '<section class="g-card"><h3>' + ic('puzzle') + '「再续前缘」<small>' + (s0.result && s0.result.correct ? '姓名與生辰都對了。' : '有寫錯的地方。') + '玩家填寫對兩人姓名與生日即視為回答正確。</small></h3><div class="bk-pz">' + Object.keys(Q.pieces).map(function (r) {
        var q = Q.pieces[r], v = s0.pieces[r] || {};
        return '<div class="bk-pc p-' + esc(r) + '"><small>' + esc(q.label) + '</small>' + q.fields.map(function (f) { var ok = B.fieldOk(q, f[0], v[f[0]]); return '<p><span>' + esc(f[1]) + '</span><b class="' + (ok ? 'ok' : 'no') + '">' + esc(v[f[0]] || '—') + '</b>' + (ok ? '' : '<small>答案：' + esc(q.answer[f[0]]) + '</small>') + '</p>'; }).join('') + '</div>';
      }).join('') + '</div></section>';
    }
    var F = s0.forms;
    if (F.rel || F.couple || F.cause) h += '<section class="g-card"><h3>' + ic('board') + '你在孟婆考驗寫下的</h3>' + [['rel', '人物關係'], ['couple', '情侶之間'], ['cause', '事故原因與始作俑者']].map(function (k) { return F[k[0]] ? '<h4>' + k[1] + '</h4><p class="my-p">' + esc(F[k[0]]) + '</p>' : ''; }).join('') + '</section>';
    if (sc0.question) h += '<section class="g-card"><h3>' + ic('bulb') + esc(sc0.question.q) + '</h3>' + (F.q ? '<h4>你</h4><p class="my-p">' + esc(F.q) + '</p>' : '') + s0.cast.map(function (r) { return F['q:' + r] ? '<h4>' + esc(nm(r)) + '</h4><p class="my-p">' + esc(F['q:' + r]) + '</p>' : ''; }).join('') + '</section>';
    if (sc0.choice && s0.choice) { var o = sc0.choice.options.filter(function (z) { return z.id === s0.choice; })[0]; h += '<section class="g-card"><h3>' + ic('mask') + '抉擇</h3><p class="my-p">' + esc(nm(sc0.choice.by)) + '：' + esc(o.label) + '</p><p class="my-note">另一個選擇會走到另一個結局；再玩一次可以看到。</p></section>'; }
    var rv = sc0.review || {};
    if ((rv.docs || []).length) h += '<section class="g-card bk-review"><h3>' + ic('book') + (sc0.docs[rv.docs[0]] && sc0.docs[rv.docs[0]].kind === 'review' && sc0.id !== 'wangchuan' ? '真相解析 & 游戏番外' : '游戏结局（答案）') + '<small>原作的復盤內容，照原文。</small></h3>' + rv.docs.map(function (k, i) {
      var d = sc0.docs[k]; if (!d) return '';
      return '<details class="g-sec"' + (i === 0 ? ' open' : '') + '><summary><b>' + esc(d.title) + '</b></summary>' + (d.img ? '<button class="bk-img" data-a="bk-zoom" data-d="' + esc(k) + '"><img src="' + esc(img(d.img)) + '" alt="' + esc(d.title) + '" loading="lazy"><i>' + ic('zoom') + '</i></button>' : '') + (d.img ? '' : '<div class="bk-tx">' + txt(d.text) + '</div>') + '</details>';
    }).join('') + '</section>';
    if (rv.note) h += '<p class="my-note">' + esc(rv.note) + '</p>';
    h += '<section class="g-card"><h3>' + ic('note') + '所有紙本<small>這一局' + (mode() === 'duo' ? '你' : '') + '讀過的，和搭檔那一份</small></h3><button class="my-btn sm" data-a="bk-docs-all">' + ic('box') + '打開資料夾</button></section>';
    h += '<p class="my-note">來源：' + esc(sc0.license) + (sc0.origin ? '（' + esc(sc0.origin) + '）' : '') + (sc0.credits.length ? '。' + esc(sc0.credits.join('；')) : '') + '。這一局' + (s0.calls ? '請 AI 寫了 ' + s0.calls + ' 次。' : '沒有呼叫 AI（示範模式）。') + '</p>';
    return h;
  }
  function footHtml() {
    var s0 = G.st, x = cur(), L = B.stepsOf(s0, G.sc), nx = L[s0.step + 1];
    if (G.busy) return '<button class="my-btn wide ghost" disabled>' + ic('clock') + (G.typing ? esc(nm(G.typing)) + '正在說…' : '請稍等…') + '</button>';
    if (x.ph === 'review') return '<button class="my-btn" data-a="bk-again">' + ic('table') + '再玩一次</button><button class="my-btn pri" data-a="bk-exit">' + ic('door') + '回到大廳</button>';
    var why = B.blocked(s0, G.sc), label = x.choice && !s0.choice ? (iChoose() ? '先做出抉擇' : '等' + esc(nm(chooser())) + '做出抉擇') : x.ph === 'intro' ? ic('door') + '入座' : x.ph === 'cast' ? (mode() === 'duo' ? (s0.me ? '扮演「' + esc(nm(s0.me)) + '」' : '先選一個角色') : '開始') : nx ? (nx.ph === 'ending' ? ic('film') + '打開結局' : nx.ph === 'review' ? '進入復盤' : '下一步：' + esc(nx.title)) : '繼續';
    var jump = mode() === 'one' && x.stage && L.some(function (z, i) { return i > s0.step && z.form; }) ? '<button class="my-btn" data-a="bk-jump">' + ic('chev') + '直接去答題</button>' : '';
    return jump + '<button class="my-btn pri wide" data-a="bk-next"' + (why ? ' aria-disabled="true"' : '') + '>' + label + ic('chev') + '</button>';
  }
  function paint() {
    if (!G) return;
    var s0 = G.st, sc0 = G.sc, x = cur(), pn = $('#gpanel'), ft = $('#gfoot'); if (!pn) return;
    var L = B.stepsOf(s0, sc0);
    $('#gtt').innerHTML = '<small>' + esc(sc0.title + ' · ' + phName(s0.phase)) + '</small><b>' + esc(x.title || '') + '</b>';
    $('#gprog').innerHTML = L.map(function (z, j) { return '<li class="' + (j < s0.step ? 'done' : j === s0.step ? 'cur' : '') + '" title="' + esc(z.title) + '"></li>'; }).join('');
    var n = B.visibleDocs(s0, sc0).filter(function (k) { return sc0.docs[k].kind !== 'review'; }).length, bd = $('#gbadge'); if (bd) bd.textContent = n ? String(n) : '';
    host.setAttribute('data-phase', s0.phase); host.classList.toggle('act2', (s0.act || 1) >= 2);
    var top = pn.scrollTop, stick = pn.scrollHeight - pn.scrollTop - pn.clientHeight < 80;
    var focus = document.activeElement && document.activeElement.id === 'bksay', draft = focus ? document.activeElement.value : ($('#bksay') || {}).value;
    var h = '';
    if (s0.demo && AI.state.s !== 'ai' && x.ph === 'intro') h += '<p class="my-aist warn sm"><i></i><span>示範模式：AI 搭檔用劇本寫好的轉述台詞；詢問 NPC 時直接顯示口供全文。</span></p>';
    if (x.ph === 'intro') h += introHtml();
    if (x.ph === 'cast') h += castHtml();
    if (x.ph === 'review') h += reviewHtml();
    else {
      h += feedHtml(x);
      if (x.ph === 'ending') h += endingHtml();
      h += taskHtml(x) + docsHtml(x) + choiceHtml(x) + mengpoHtml(x) + piecesHtml(x) + questionHtml(x) + composeHtml(x);
    }
    pn.innerHTML = h; ft.innerHTML = footHtml();
    var ta = $('#bksay'); if (ta && draft) ta.value = draft; if (focus && ta) { ta.focus(); ta.selectionStart = ta.selectionEnd = ta.value.length; }
    if (G.busy && stick) { var fd = $('#gfeed'); if (fd) fd.scrollIntoView({ block: 'end' }); } else pn.scrollTop = top;
  }

  // ═════════════════════ 資料夾（所有看得到的紙本） ═════════════════════
  function folder(all) {
    var s0 = G.st, sc0 = G.sc, seen = {}, h = '';
    var L = all ? sc0.steps : B.stepsOf(s0, sc0).slice(0, s0.step + 1);
    if (mode() === 'one' && !all) L = sc0.steps.filter(function (x) { return x.ph !== 'ending' && x.ph !== 'review'; });
    L.forEach(function (x) {
      if (x.if && x.if.choice !== s0.choice) return;
      var ks = []; s0.cast.forEach(function (r) { (x.give && x.give[r] || []).forEach(function (k) { ks.push(k); }); }); (x.give && x.give.all || []).forEach(function (k) { ks.push(k); });
      ks = ks.filter(function (k) { if (seen[k] || !sc0.docs[k] || sc0.docs[k].kind === 'review') return false; seen[k] = 1; return all ? true : B.sees(s0, sc0, k); });
      if (ks.length) h += '<h3 class="my-h3">' + esc(x.title) + '</h3><div class="bk-list">' + ks.map(function (k) { return docBtn(k); }).join('') + '</div>';
    });
    M.sheet(h || '<p class="my-note">還沒有拿到紙本。</p>', { title: all ? '所有紙本' : '我的紙本', en: 'FOLDER', cls: 'tall' });
  }

  // ═════════════════════ 按鈕 ═════════════════════
  function isBk() { return !!G; }
  M.on('click', 'bk-next', function () { goNext(); });
  M.on('click', 'bk-jump', function () { if (!G) return; var L = B.stepsOf(G.st, G.sc); while (G.st.step < L.length - 1 && !cur().form) { if (!B.next(G.st, G.sc)) break; } if (G.stage) { G.stage.update(); G.stage.setPhase(G.st.phase); } save(); paint(); auto(); });
  M.on('click', 'bk-pick', function (b) { if (!G || G.st.phase !== 'cast') return; B.setMe(G.st, G.sc, b.getAttribute('data-r')); save(); paint(); if (G.stage) G.stage.update(); });
  M.on('click', 'bk-doc', function (b) { openDoc(b.getAttribute('data-d')); });
  M.on('click', 'bk-read', function (b) { if (!G) return; var k = b.getAttribute('data-d'), d = G.sc.docs[k]; if (d) M.sheet(paper(k), { title: d.title, en: 'ENDING', cls: 'tall bk-sheet' }); });
  M.on('click', 'bk-seat', function (b) { seatTap(b.getAttribute('data-r')); });
  M.on('click', 'bk-env', function (b) { if (!G) return; var k = b.getAttribute('data-v'); B.open(G.st, 'env:' + k); M.SND.sfx('clue'); b.classList.add('opening'); save(); setTimeout(function () { if (G) { paint(); if (G.stage) G.stage.update(); } }, FAST || M.reduced() ? 0 : 380); });
  M.on('click', 'bk-unfold', function (b) { if (!G) return; var k = b.getAttribute('data-d'), key = 'fold:' + k; G.st.opened[key] = !G.st.opened[key]; M.SND.sfx('page'); save(); var f = b.closest('.bk-fold'); if (f) { f.classList.toggle('open', !!G.st.opened[key]); b.innerHTML = ic('flip') + (G.st.opened[key] ? '收起折頁' : '展開折頁'); } });
  M.on('click', 'bk-zoom', function (b) { if (!G) return; var d = G.sc.docs[b.getAttribute('data-d')]; if (!d || !d.img) return; var el = document.createElement('div'); el.className = 'bk-zoomv'; el.innerHTML = '<img src="' + esc(img(d.img)) + '" alt="' + esc(d.title) + '"><button class="my-ib" aria-label="關閉">' + ic('close') + '</button>'; el.addEventListener('click', function () { el.remove(); }); root.appendChild(el); });
  M.on('click', 'bk-jig', function (b) {
    if (!G || !G.jig) return; var J = G.jig, i = +b.getAttribute('data-i');
    if (J.sel < 0) J.sel = i; else if (J.sel === i) J.sel = -1; else { var t = J.a[i]; J.a[i] = J.a[J.sel]; J.a[J.sel] = t; J.sel = -1; M.SND.sfx('page'); }
    if (J.a.every(function (v, q) { return v === q; })) { B.solve(G.st, J.k); M.SND.sfx('clue'); if (!M.award('jigsaw')) M.toast('拼好了'); var k = J.k; G.jig = null; save(); paint(); return refreshDoc(k); }
    refreshDoc(J.k);
  });
  M.on('click', 'bk-jig-skip', function (b) { if (!G) return; var k = b.getAttribute('data-d'); B.solve(G.st, k); G.jig = null; save(); paint(); refreshDoc(k); });
  M.on('click', 'bk-npc', function (b) { if (G) npcSheet(b.getAttribute('data-n')); });
  M.on('click', 'bk-npc-ask', function (b) { if (!G) return; var q = $('#bknq'), v = q ? q.value.trim() : ''; if (!v) return M.toast('先寫下想問的話'); npcAsk(b.getAttribute('data-n'), v); });
  M.on('click', 'bk-q', function (b) { var t = $('#bksay'); if (t) { t.value = b.getAttribute('data-v'); t.focus(); } });
  M.on('click', 'bk-say', function () {
    if (!G || G.busy) return; var t = $('#bksay'), v = t ? t.value.trim() : ''; if (!v) return M.toast('先寫下想說的話');
    var s0 = G.st, p = B.partnerOf(s0), g0 = G; say('me', v); t.value = ''; G.busy = true; G.typing = p; paint();
    partnerLines(p, 'reply', v).then(function (L) { if (!G || G !== g0) return; (L || []).forEach(function (l) { say(p, l, { ai: useAI() }); speakTTS(l); }); G.busy = false; G.typing = ''; save(); paint(); });
  });
  M.on('click', 'bk-choose', function (b) { if (!G || !iChoose()) return; if (B.choose(G.st, G.sc, b.getAttribute('data-v'))) { var o = G.sc.choice.options.filter(function (z) { return z.id === G.st.choice; })[0]; say('me', '（我做出了选择：' + o.label + '）'); M.SND.sfx('bell'); save(true); paint(); } });
  M.on('click', 'bk-form-save', function () { if (!G) return; M.$$('[data-bk-f]').forEach(function (el) { G.st.forms[el.getAttribute('data-bk-f')] = el.value.trim(); }); save(); M.toast('記下來了'); });
  M.on('click', 'bk-join', function () {
    if (!G || G.st.result) return; var s0 = G.st;
    M.$$('[data-bk-p]').forEach(function (el) { var o = {}; o[el.getAttribute('data-f')] = el.value.trim(); B.setPiece(s0, el.getAttribute('data-bk-p'), o); });
    var miss = Object.keys(G.sc.quiz.pieces).some(function (r) { var v = s0.pieces[r] || {}; return !v.name || !v.birth; });
    if (miss) return M.toast('兩塊都要填上姓名和生辰');
    B.judge(s0, G.sc); M.SND.sfx('clue'); save(true); paint();
  });
  M.on('click', 'bk-answer', function () { if (!G) return; var t = $('#bkqa-in'), v = t ? t.value.trim() : ''; if (!v) return M.toast('先寫下你的答案'); G.st.forms.q = v; say('me', v, { answer: true }); save(); paint(); auto(); });
  M.on('click', 'bk-replay', function () { if (!G || !G.st.result || !M.play || !M.play.cine) return; M.play.cine(G.sc, B.endingOf(G.sc, G.st.result.ending)); });
  M.on('click', 'bk-docs', function () { if (G) folder(false); });
  M.on('click', 'bk-docs-all', function () { if (G) folder(true); });
  M.on('click', 'bk-exit', function () { close(); });
  M.on('click', 'bk-again', function () { if (!G) return; var sid = G.st.sid, o = G.st.opts; close(true); var d = M.newDraft(sid); d.mode = o.mode === 'duo' ? 'solo' : o.mode; d.diff = o.diff; d.scene = o.scene; M.S.draft = d; M.S.screen = 'create'; M.render(); });
  M.on('click', 'bk-menu', function () {
    if (!G) return; var s0 = G.st;
    M.sheet('<div class="my-list">' +
      '<button class="my-row pick" data-a="bk-docs"><span class="rw-ic">' + ic('note') + '</span><span class="rw-tx"><b>我的紙本</b><small>拿到過的劇本頁、記憶、線索、口供</small></span>' + ic('chev') + '</button>' +
      '<button class="my-row pick" data-a="bk-rules"><span class="rw-ic">' + ic('info') + '</span><span class="rw-tx"><b>規則</b><small>' + esc(G.sc.license) + '</small></span>' + ic('chev') + '</button>' +
      '<button class="my-row pick" data-a="bk-save"><span class="rw-ic">' + ic('dl') + '</span><span class="rw-tx"><b>存檔</b><small>' + (s0.opts.autosave ? '已開啟自動存檔' : '自動存檔關閉中') + '</small></span></button>' +
      (AI.state.s === 'ai' ? '<button class="my-row pick" data-a="bk-demo"><span class="rw-ic">' + ic('sparkle') + '</span><span class="rw-tx"><b>' + (s0.demo ? '改回請 AI 說話' : '改用預寫台詞（不花 AI）') + '</b><small>這一局已請 AI 寫了 ' + s0.calls + ' 次</small></span></button>' : '') +
      '<button class="my-row pick" data-a="bk-exit"><span class="rw-ic">' + ic('exit') + '</span><span class="rw-tx"><b>離開包廂</b><small>進度會保存，可從「房間」繼續</small></span></button></div>', { title: '選單', en: 'MENU' });
  });
  M.on('click', 'bk-rules', function () { if (!G) return; var sc0 = G.sc; M.sheet('<p class="my-p">' + esc(sc0.intro) + '</p>' + (sc0.shareRule ? '<p class="my-p">' + esc(sc0.shareRule) + '</p>' : '') + (sc0.oneRule ? '<p class="my-p">' + esc(sc0.oneRule) + '</p>' : '') + '<p class="my-note">來源：' + esc(sc0.license) + (sc0.author ? '　作者：' + esc(sc0.author) : '') + (sc0.origin ? '　' + esc(sc0.origin) : '') + '</p>', { title: '規則', en: 'RULES' }); });
  M.on('click', 'bk-save', function () { if (!G) return; save(true); M.closeSheet(); M.toast('存好了，可以隨時從「房間」繼續'); });
  M.on('click', 'bk-demo', function () { if (!G) return; G.st.demo = !G.st.demo; G.st.aiErrs = 0; M.closeSheet(); M.toast(G.st.demo ? '接下來用預寫台詞' : '接下來請 AI 說話'); save(); });
  root.addEventListener('keydown', function (e) { if (!isBk()) return; if (e.key === 'Enter' && e.target && e.target.id === 'bknq') { var b = document.querySelector('[data-a="bk-npc-ask"]'); if (b) b.click(); } });

  Object.defineProperty(window, '__mysBook', { get: function () { return G; }, configurable: true });
  M.book = { start: start, resume: resume, close: close, get G() { return G; } };
  window.addEventListener('pagehide', function () { if (G) save(true); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && G) save(true); });
})();
