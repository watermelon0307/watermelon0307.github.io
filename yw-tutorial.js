/* 餘溫 · 新手教學引擎 TutorialEngine（window.YWTutorial）
 * 全域、獨立的一個模組：教學內容寫在 os/tutorial.json（營運改那個檔就能換教學），這裡只負責「跑」。
 *
 * 每一步（step）照規格的欄位：tutorial_id、step_id、target、trigger、action、completion_event、skippable、reward、reward_once、sandbox
 *   target            畫面上要亮的東西：[{ sel, when }]，從前面找，找到第一個看得到的就亮它（sel 後加 @last＝最後一個）
 *   trigger           要玩家做的手勢：tap、longpress、swipe、drag、doubletap、pinch、type（只影響提示的動畫和字）
 *   action            這一步開始時幫玩家打開的地方：{ go: "Main.dc.html" }、{ sandbox: "chat" }（教學用練習聊天室）、{ home: true }
 *   completion_event  做完的事件（可以多個）：各頁用 YWTutorial.emit(名稱) 送來；page:頁名＝打開那一頁；next＝按「下一步」
 *   reward            獎勵：welcome（新人見面禮）、checkin（每日簽到）由伺服器發、伺服器防重複；badge＝本機徽章
 *
 * 進度存在 localStorage「warmth.tutorial」：每一步做完／跳過、目前跑到哪（中斷後可以接著）、領過的獎勵。
 * 這個 key 會跟著雲端存檔（yw-cloud-save.js）一起同步，換裝置登入同一個帳號進度還在。
 * 跳過教學（單步、整章、全部）都不會擋任何功能；不做完也能正常使用。
 *
 * 聚光燈：外殼頁面上蓋一層（不擋點擊），把目標挖亮、其他變暗，旁邊一張毛玻璃提示卡。點錯地方只會輕輕提醒，不會重來。
 * 沙盒：教學用的練習角色（data.sandbox）由後端 index.app.js 的 ywSandboxFor 照這裡的劇本回覆，不叫 AI、不扣虹幣。
 *
 * API：ready、content、emit(ev, data)、start(章, { restart, at })、resume()、pause()、stop()、next()、skipStep()、skipChapter()、skipAll()、
 *      reset(章?)、progress(章?)、state()、chapters()、claim(reward)、search(q)、ask(q)、news()、markNewsSeen()、
 *      setHints(on)、on(fn)、sandbox()、removeSandbox()、sandboxReply({ lastUser })、running */
(function () {
  'use strict';
  if (window.YWTutorial) return;

  var KEY = 'warmth.tutorial', SRC = 'os/tutorial.json';
  var C = null, CH = {}, LIST = [], ready, failed = false;
  var subs = [];
  var st = load();
  var startToken = 0;
  var run = null;   // { ch, i } 正在跑的章與第幾步

  function blank() { return { v: 0, steps: {}, chapters: {}, cur: null, off: false, hints: true, seen: {}, newsSeen: 0, rewards: {}, log: [], sandbox: null, at: 0 }; }
  function load() {
    try { var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && typeof o === 'object' && o.steps) { var b = blank(); for (var k in b) if (!(k in o)) o[k] = b[k]; return o; } } catch (e) { /* 壞掉就重來 */ }
    return blank();
  }
  function save() { st.at = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* 存不了：這次記在記憶體 */ } fire({ type: 'change' }); }
  function fire(ev) { subs.slice().forEach(function (fn) { try { fn(ev); } catch (e) { /* 略過 */ } }); try { window.dispatchEvent(new CustomEvent('yw-tutorial', { detail: ev })); } catch (e) { /* 略過 */ } }
  function logIt(t, d) { st.log.push([Date.now(), t, d || '']); if (st.log.length > 200) st.log = st.log.slice(-200); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function arr(x) { return x == null ? [] : Array.isArray(x) ? x : [x]; }
  function OS() { return window.WarmthOS || null; }
  function curPage() { var O = OS(); try { return O ? O.current : ''; } catch (e) { return ''; } }

  // ---------- 內容 ----------
  function setContent(c) {
    C = c || { chapters: [] }; CH = {}; LIST = [];
    (C.chapters || []).forEach(function (ch) {
      ch.steps = (ch.steps || []).map(function (s, i) { s.tutorial_id = ch.id; s.step_id = s.step_id || 's' + (i + 1); s.id = ch.id + '.' + s.step_id; s.rev = s.rev || 1; s.skippable = s.skippable !== false; return s; });
      CH[ch.id] = ch; LIST.push(ch);
    });
    if (st.v !== C.version) { st.v = C.version || 0; save(); }
  }
  // The nine local chat turns do not depend on the advanced guide. Fetch
  // this file once on first use, at the same URL as the offline manifest.
  // A failed download must not change saved progress or the content version.
  var pendingEvents = new Set();
  function loadContent(retry) {
    if (C) return Promise.resolve(true);
    if (ready && !(retry && failed)) return ready;
    failed = false;
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 15000);
    var custom = window.__YW_TUT_V__;
    var url = custom ? SRC + '?v=' + encodeURIComponent(custom) : SRC;
    ready = fetch(url, { cache: custom ? 'no-cache' : 'default', signal: controller.signal })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) {
        if (!j || !Array.isArray(j.chapters) || !j.chapters.length ||
            j.chapters.some(function (ch) { return !ch || !ch.id || !Array.isArray(ch.steps) ||
              ch.steps.some(function (s) { return !s || typeof s !== 'object'; }); })) throw new Error('invalid guide');
        if (!C) applyContent(j);
        return true;
      })
      .catch(function () {
        if (C) return true;
        failed = true;
        console.warn('[tutorial] 進階練習暫時無法載入，進度已保留');
        return false;
      }).finally(function () { clearTimeout(timer); });
    return ready;
  }
  function applyContent(j) {
    setContent(j);
    pendingEvents.forEach(function (ev) { remember(ev); });
    pendingEvents.clear();
    fire({ type:'ready' });
    visit();
  }

  // ---------- 進度 ----------
  function stepState(s) { var r = st.steps[s.id]; return r && r.rev >= s.rev ? r.s : r ? 'old' : ''; }
  function isDone(s) { var x = stepState(s); return x === 'done' || x === 'skip'; }
  function progress(chId) {
    var chs = chId ? [CH[chId]].filter(Boolean) : LIST, done = 0, real = 0, total = 0;
    chs.forEach(function (ch) { ch.steps.forEach(function (s) { total++; var x = stepState(s); if (x === 'done') { done++; real++; } else if (x === 'skip') done++; }); });
    return { done: done, real: real, total: total, pct: total ? Math.round(done / total * 100) : 0 };
  }
  function chapterState(ch) {
    var c = st.chapters[ch.id], p = progress(ch.id);
    return { state: c ? c.s : p.done ? 'part' : '', done: p.done, real: p.real, total: p.total, pct: p.pct, at: c ? c.at : 0 };
  }
  function mark(s, how) {
    st.steps[s.id] = { s: how, at: Date.now(), rev: s.rev };
    logIt(how, s.id);
    var ch = CH[s.tutorial_id];
    if (ch && ch.steps.every(isDone) && !(st.chapters[ch.id] && st.chapters[ch.id].s === 'done')) {
      var real = ch.steps.some(function (x) { return stepState(x) === 'done'; });
      st.chapters[ch.id] = { s: real ? 'done' : 'skip', at: Date.now() };
      if (real && ch.reward) claim(ch.reward, ch.reward_once !== false);
      fire({ type: 'chapter', ch: ch.id, state: st.chapters[ch.id].s });
    }
  }

  // ---------- 事件 ----------
  function matches(s, ev) { return arr(s.completion_event).indexOf(ev) >= 0; }
  function emit(ev, data) {
    ev = String(ev || ''); if (!ev) return;
    // The name alone is enough. Never retain chat data or a frame while
    // waiting for the guide, and never advance a later step with an old event.
    if (!C) {
      if (ev !== 'next' && /^[a-z0-9_-]{1,80}$/i.test(ev) && pendingEvents.size < 64) {
        pendingEvents.add(ev);
        loadContent();
      }
      return;
    }
    var cur = run ? curStep() : null;
    // 正在跑的那一步先算：做完就往下一步
    if (cur && matches(cur, ev)) {
      // 這一步的台詞是在回應「剛做完的這件事」（例如「收到你的第一則訊息了」）。步驟 0.9 秒後才換，
      // 小溫的回覆晚於那時才產生的話，會拿到下一步的台詞；所以先記下欠的這一句。已經回過的不重記。
      if (cur.sandbox_reply && sbAnswered !== cur.id) sbOwed = { s: cur, at: Date.now() };
      mark(cur, 'done'); save(); celebrate(); fire({ type: 'step', id: cur.id, ev: ev }); return;
    }
    remember(ev);
  }
  function remember(ev) {
    var hit = false;
    // 沒在跑教學時，照樣記下來（例如自己摸索時就引用過了，清單會打勾）；next 只對正在跑的那步有效
    // next 和 page:頁名 只對正在跑的那一步有效，免得到處亂打勾
    if (ev !== 'next' && !/^page:/.test(ev)) {
      LIST.forEach(function (ch) { ch.steps.forEach(function (s) { if (!isDone(s) && matches(s, ev)) { mark(s, 'done'); hit = true; } }); });
    }
    if (hit) save();
  }

  // ---------- 跑教學 ----------
  function curStep() { if (!run) return null; var ch = CH[run.ch]; return ch ? ch.steps[run.i] || null : null; }
  // The nine prewritten turns use a separate room. No sandbox character,
  // chapter action, completion event or reward is created by opening it.
  var replayOnce = false;
  function takeChatReplay() {
    var yes = replayOnce;
    replayOnce = false;
    return yes;
  }
  function startChat(opts) {
    var O = OS();
    if (!O) return Promise.resolve(false);
    startToken++;
    if (curPage() === 'FirstChat') return Promise.resolve(true);
    if (run) pause();
    dismissResume();
    cancelHint();
    try {
      // Do not discard the previous cursor until the room actually mounts.
      // A failed or cancelled navigation leaves it intact.
      replayOnce = !!(opts && opts.restart);
      var url = new URL('os/FirstChat.dc.html', location.href);
      if (replayOnce) url.hash = 'replay';
      var opened = !!O.nav(url.href, {});
      if (!opened) replayOnce = false;
      return Promise.resolve(opened);
    } catch (e) { replayOnce = false; return Promise.resolve(false); }
  }
  function start(chId, o) {
    if ((!chId || chId === 'ch01') && !(o && (o.practice || typeof o.at === 'number'))) return startChat(o);
    o = o || {};
    var token = ++startToken;
    return loadContent(true).then(function (ok) {
      if (!ok || token !== startToken) return false;
      var ch = CH[chId]; if (!ch) return false;
      dismissResume();
      cancelHint();
      st.off = false;
      var i = typeof o.at === 'number' ? o.at : 0;
      if (o.restart) { ch.steps.forEach(function (s) { delete st.steps[s.id]; }); delete st.chapters[ch.id]; i = 0; }
      else if (typeof o.at !== 'number') { while (i < ch.steps.length && isDone(ch.steps[i])) i++; if (i >= ch.steps.length) i = 0; }
      run = { ch: chId, i: i };
      st.cur = { ch: chId, i: i };
      logIt('start', chId); save();
      showStep();
      fire({ type: 'start', ch: chId });
      return true;
    });
  }
  function showStep() {
    clearTimeout(celebrating);
    var s = curStep();
    if (!s) { finish(); return; }
    st.cur = { ch: run.ch, i: run.i }; save();
    doAction(s);
    ui.show(s);
  }
  function advance() {
    if (!run) return;
    run.i++;
    var ch = CH[run.ch];
    while (ch && run.i < ch.steps.length && stepState(ch.steps[run.i]) === 'done' && arr(ch.steps[run.i].completion_event).indexOf('next') < 0) run.i++;   // 早就自己做過的跳過去
    showStep();
  }
  function finish() {
    var ch = run && CH[run.ch];
    run = null; st.cur = null; save();
    ui.hide();
    if (ch) { ui.done(ch); fire({ type: 'finish', ch: ch.id }); }
  }
  var celebrating = 0;
  function celebrate() {
    if (!run) return;
    ui.ok();
    clearTimeout(celebrating);
    celebrating = setTimeout(advance, 900);
  }
  function next() { var s = curStep(); if (!s) return; mark(s, 'done'); save(); celebrate(); }
  function skipStep() { var s = curStep(); if (!s || !s.skippable) return; mark(s, 'skip'); save(); advance(); }
  function skipChapter() { if (!run) return; var ch = CH[run.ch]; ch.steps.forEach(function (s) { if (!isDone(s)) mark(s, 'skip'); }); save(); finish(); }
  function pause() { startToken++; if (!run) return; run = null; save(); ui.hide(); fire({ type: 'pause' }); }
  function stop() { startToken++; run = null; st.cur = null; save(); ui.hide(); fire({ type: 'stop' }); }
  function resume() { if (!st.cur) return Promise.resolve(false); return start(st.cur.ch, { at: st.cur.i }); }
  function skipAll() { startToken++; run = null; st.cur = null; st.off = true; logIt('skipAll'); save(); pendingEvents.clear(); ui.hide(); dismissResume(); cancelHint(); fire({ type: 'skipAll' }); }
  function reset(chId) {
    startToken++;
    pendingEvents.clear();
    if (chId && CH[chId]) { CH[chId].steps.forEach(function (s) { delete st.steps[s.id]; }); delete st.chapters[chId]; }
    else { var keep = { rewards: st.rewards, log: st.log, sandbox: st.sandbox, hints: st.hints, newsSeen: st.newsSeen }; st = blank(); for (var k in keep) st[k] = keep[k]; }
    logIt('reset', chId || 'all'); save();
  }

  // ---------- 動作：打開畫面、練習聊天室 ----------
  function goPage(file) {
    var O = OS(); if (!O || !file) return;
    var page = file.replace(/\.(dc\.)?html.*$/, '');
    if (curPage() === page) return;
    try { O.nav(new URL('os/' + file, location.href).href, {}); } catch (e) { /* 略過 */ }
  }
  function doAction(s) {
    var a = s.action || {};
    if (a.go) goPage(a.go);
    else if (a.home) { var O = OS(); if (O && curPage() !== (O.homePage || 'Home')) try { O.home(); } catch (e) { /* 略過 */ } }
    else if (a.sandbox === 'chat') openSandboxChat();
  }
  function api(path, body, method) {
    return fetch(path, body || method ? { method: method || 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined } : undefined)
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { if (!r.ok) { var e = new Error((j && j.error) || r.status); e.status = r.status; throw e; } return j; }); });
  }
  var sbBusy = null;
  function sandbox() {
    if (!C) return loadContent(true).then(function (ok) {
      if (!ok) throw new Error('進階練習暫時無法載入');
      return sandbox();
    });
    if (sbBusy) return sbBusy;
    var sb = st.sandbox;
    sbBusy = (sb && sb.char ? api('/api/characters/' + encodeURIComponent(sb.char)).then(function (c) { return c && c.id ? sb : null; }).catch(function () { return null; }) : Promise.resolve(null))
      .then(function (ok) {
        if (ok) return ok;
        var S = (C && C.sandbox) || {};
        return api('/api/characters', { name: S.name || '小溫', data: { sandbox: true, persona: S.intro || '', background: S.intro || '', opening: S.opening || '', proactiveOff: true, proactiveCallOff: true, relation: '朋友', voice: { provider: 'browser' } } })
          .then(function (r) { st.sandbox = { char: r.character.id, conv: r.conversationId, at: Date.now() }; save(); return st.sandbox; });
      })
      .then(function (x) { sbBusy = null; return x; }, function (e) { sbBusy = null; throw e; });
    return sbBusy;
  }
  function removeSandbox() {
    var sb = st.sandbox; if (!sb || !sb.char) return Promise.resolve(false);
    return api('/api/characters/' + encodeURIComponent(sb.char), null, 'DELETE').catch(function () { return null; }).then(function () { st.sandbox = null; save(); return true; });
  }
  function frameWin() { var f = document.querySelector('.wos-win.top iframe'); try { return f ? f.contentWindow : null; } catch (e) { return null; } }
  function openSandboxChat() {
    sandbox().then(function (sb) {
      if (!sb) return;
      if (curPage() === 'Main') {
        var w = frameWin(), inst = null; try { inst = w && w.WOS && w.WOS.instance(); } catch (e) { inst = null; }
        if (inst && inst.__openConv) {
          var vc = inst.__viewingConv ? inst.__viewingConv() : null;
          if (vc === sb.conv) return;
          if (inst.__openConv(sb.conv)) return;
          if (inst.__live && inst.__live.reload) { Promise.resolve(inst.__live.reload()).then(function () { inst.__openConv(sb.conv); }); return; }
        }
      }
      try { sessionStorage.setItem('wos.openConv', sb.conv); } catch (e) { /* 略過 */ }
      goPage('Main.dc.html');
    }).catch(function (e) { console.warn('[tutorial] 練習角色建立失敗', e); ui.say('練習聊天室打不開：' + (e && e.message || e)); });
  }
  var sbTurn = 0, sbOwed = null, sbAnswered = '';
  function sandboxReply(o) {
    var S = (C && C.sandbox) || {}, last = String((o && o.lastUser) || '').toLowerCase();
    var s = curStep(), lines = null;
    // 剛做完、還沒回應的那一步優先（30 秒內有效，用一次就清掉）
    if (sbOwed && Date.now() - sbOwed.at < 30000) s = sbOwed.s;
    sbOwed = null;
    if (s && s.sandbox_reply) sbAnswered = s.id;
    // 正在跑教學：用「現在這一步」的台詞（傳完訊息時已經進到下一步，所以這句會教下一個操作）
    if (s && s.sandbox_reply) lines = arr(s.sandbox_reply);
    if (!lines) {
      var hit = (S.replies || []).filter(function (r) { return arr(r.k).some(function (k) { return last.indexOf(String(k).toLowerCase()) >= 0; }); })[0];
      if (hit) lines = arr(hit.r);
    }
    if (!lines || !lines.length) lines = arr(S.fallback);
    if (!lines.length) return '';
    sbTurn++;
    return lines[sbTurn % lines.length];
  }

  // ---------- 獎勵（伺服器發的由伺服器防重複；這裡記一份領取紀錄，畫面顯示用） ----------
  function rKey(r) { return r.kind === 'badge' ? 'badge:' + r.id : r.kind === 'checkin' ? 'checkin:first' : r.kind; }
  function claim(r, once) {
    var list = arr(r);
    return Promise.all(list.map(function (x) {
      var k = rKey(x), had = st.rewards[k];
      if (had && had.ok && (once !== false)) return Promise.resolve({ key: k, ok: true, already: true });
      if (x.kind === 'badge') { st.rewards[k] = { ok: true, at: Date.now(), label: x.label || x.id, src: 'local' }; logIt('reward', k); save(); fire({ type: 'reward', key: k }); return Promise.resolve({ key: k, ok: true }); }
      var OF = window.YWOfficial, SH = window.YWShare;
      // 新人見面禮要先轉發到 QQ／微信（yw-share.js 偵測；對方不用註冊）
      if (x.share && SH && !SH.done()) return Promise.resolve({ key: k, ok: false, share: true, msg: '還要轉發 ' + (SH.need() - SH.count()) + ' 次到 QQ／微信才能領新人見面禮' });
      if (!OF || !OF.base) return Promise.resolve({ key: k, ok: false, msg: '這個版本沒有連上官方後端，登入後再領' });
      var p = x.kind === 'welcome' ? OF.welcome() : x.kind === 'checkin' ? OF.claimTask('checkin') : Promise.reject(new Error('不認得的獎勵'));
      return p.then(function (j) {
        st.rewards[k] = { ok: true, at: Date.now(), label: x.label || k, amount: (j && (j.amount || j.reward)) || x.amount || 0, src: 'server' }; logIt('reward', k); save(); fire({ type: 'reward', key: k });
        return { key: k, ok: true, amount: st.rewards[k].amount };
      }, function (e) {
        var msg = String(e && e.message || e);
        // 伺服器說已經領過：記成領過（不會重複發）
        if (e && e.status === 409 || /領過/.test(msg)) { st.rewards[k] = { ok: true, at: Date.now(), label: x.label || k, amount: 0, src: 'server', already: true }; save(); return { key: k, ok: true, already: true, msg: msg }; }
        return { key: k, ok: false, share: !!(e && e.code === 'need_share'), msg: e && e.status === 401 ? '要先登入才能領' : msg };
      });
    }));
  }

  // ---------- 搜尋、小幫手、新功能 ----------
  function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }
  function search(q) {
    q = norm(q); if (!q) return [];
    var out = [];
    LIST.forEach(function (ch) {
      var cs = norm(ch.title + ch.en + ch.sum);
      if (cs.indexOf(q) >= 0) out.push({ type: 'chapter', ch: ch.id, title: ch.title, text: ch.sum, score: 3 });
      ch.steps.forEach(function (s, i) { var t = norm(s.title + s.text); if (t.indexOf(q) >= 0) out.push({ type: 'step', ch: ch.id, at: i, title: ch.title + ' › ' + s.title, text: s.text, score: 2 }); });
    });
    (C && C.faq || []).forEach(function (f) { if (norm(f.q + f.a + arr(f.k).join('')).indexOf(q) >= 0) out.push({ type: 'faq', ch: f.ch, title: f.q, text: f.a, score: 2.5 }); });
    return out.sort(function (a, b) { return b.score - a.score; }).slice(0, 20);
  }
  // 小幫手：從教學內容和常見問題裡找最接近的回答（本機比對，不叫 AI、不花虹幣）
  function ask(q) {
    var raw = String(q || ''), n = norm(raw); if (!n) return null;
    var best = null, bs = 0;
    (C && C.faq || []).forEach(function (f) {
      var sc = 0; arr(f.k).forEach(function (k) { if (n.indexOf(norm(k)) >= 0) sc += 2; });
      for (var i = 0; i < n.length - 1; i++) if (norm(f.q).indexOf(n.substr(i, 2)) >= 0) sc += 0.5;
      if (sc > bs) { bs = sc; best = f; }
    });
    if (best && bs >= 1.5) return { q: best.q, a: best.a, ch: best.ch };
    var hits = search(raw.slice(0, 8));
    if (hits.length) return { q: hits[0].title, a: hits[0].text, ch: hits[0].ch };
    return null;
  }
  function news() { return ((C && C.news) || []).filter(function (n) { return n.version > (st.newsSeen || 0); }); }
  function changedSteps() { var out = []; LIST.forEach(function (ch) { ch.steps.forEach(function (s) { if (stepState(s) === 'old') out.push({ ch: ch.id, title: ch.title + ' › ' + s.title }); }); }); return out; }
  function markNewsSeen() { var v = 0; ((C && C.news) || []).forEach(function (n) { v = Math.max(v, n.version || 0); }); st.newsSeen = v; save(); }

  // =================================================================
  // 畫面：聚光燈、提示卡、繼續教學的小膠囊、第一次來的小提示
  // =================================================================
  var ui = (function () {
    var layer = null, hole = null, ring = null, tip = null, pill = null, hintEl = null, loop = 0, rect = null, nudgeT = 0, hookedDoc = null;
    var GEST = { tap: '點一下', longpress: '長按', swipe: '滑動', drag: '拖曳', doubletap: '點兩下', pinch: '兩指縮放', type: '輸入' };
    function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
    function mount() {
      if (layer) return;
      layer = el('div', 'ywt-layer'); layer.setAttribute('aria-live', 'polite');
      hole = el('div', 'ywt-hole'); ring = el('div', 'ywt-ring', '<i class="ywt-g"></i>');
      tip = el('section', 'ywt-tip'); tip.setAttribute('role', 'dialog'); tip.setAttribute('aria-label', '新手教學');
      layer.appendChild(hole); layer.appendChild(ring); layer.appendChild(tip);
      document.body.appendChild(layer);
      window.WarmthMotion?.magnet(tip,'.ywt-b');
      tip.addEventListener('click', function (e) {
        var b = e.target.closest('[data-t]'); if (!b) return;
        var k = b.getAttribute('data-t');
        if (k === 'skip') skipStep(); else if (k === 'pause') pause(); else if (k === 'next') next(); else if (k === 'quit') skipChapter(); else if (k === 'go') { var s = curStep(); if (s) doAction(s); }
        else if (k === 'share') {
          var SH = window.YWShare; if (!SH) return;
          var sys = SH.canSystem(), mg = tip.querySelector('[data-sh="msg"]');
          if (sys) b.disabled = true; else if (mg) mg.textContent = '連結已複製，打開 QQ 或微信貼給好友，再回到這裡';   // 沒有分享面板時要等玩家切回來，按鈕不鎖
          SH.share().then(function (r) { b.disabled = false; paintShare(r); }, function () { b.disabled = false; });
        }
        else if (k === 'claim') { var s2 = curStep(); if (s2 && s2.reward) { b.disabled = true; claim(s2.reward, s2.reward_once !== false).then(function (rs) { paintCoins(s2, rs); }); } }
      });
      window.addEventListener('ywshare', function () { paintShare(null); });
    }
    function frameOf(page) {
      if (page && curPage() !== page) return null;
      return document.querySelector('.wos-win.top iframe');
    }
    function vis(e, d) {
      if (!e) return null;
      var r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return null;
      var vw = (d.defaultView || window).innerWidth, vh = (d.defaultView || window).innerHeight;
      if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) return null;
      var cs = (d.defaultView || window).getComputedStyle(e); if (cs.visibility === 'hidden' || +cs.opacity === 0) return null;
      return r;
    }
    function q(d, sel) {
      var last = /@last$/.test(sel); sel = sel.replace(/@last$/, '');
      var all; try { all = d.querySelectorAll(sel); } catch (e) { return null; }
      if (!all.length) return null;
      if (!last) { for (var i = 0; i < all.length; i++) if (vis(all[i], d)) return all[i]; return null; }
      for (var j = all.length - 1; j >= 0; j--) if (vis(all[j], d)) return all[j];
      return null;
    }
    function locate(s) {
      var ts = arr(s.target); if (!ts.length) return { none: true };
      var f = frameOf(s.page); if (!f) return { away: true };
      var d; try { d = f.contentDocument; } catch (e) { d = null; }
      if (!d) return { away: true };
      var fr = f.getBoundingClientRect();
      for (var i = 0; i < ts.length; i++) {
        var t = typeof ts[i] === 'string' ? { sel: ts[i] } : ts[i];
        if (t.when) { try { if (!d.querySelector(t.when)) continue; } catch (e) { continue; } }
        var e = q(d, t.sel); if (!e) continue;
        var r = e.getBoundingClientRect();
        hook(d);
        return { x: fr.left + r.left, y: fr.top + r.top, w: r.width, h: r.height, i: i, target:e };
      }
      // 目標找不到、但開著選單或面板（例如長按選單）：亮整張面板，免得把玩家正在用的東西蓋暗
      if (s.sheetOk !== false) { var c = q(d, '.xm-sheet .xm-card'); if (c) { var r2 = c.getBoundingClientRect(); hook(d); return { x: fr.left + r2.left, y: fr.top + r2.top, w: r2.width, h: r2.height, sheet: true }; } }
      hook(d);
      return { miss: true };
    }
    // 點錯地方：提示卡輕輕晃一下，不擋、不重來
    function hook(d) {
      if (hookedDoc === d) return;
      if (hookedDoc) hookedDoc.removeEventListener('pointerdown', onDown, true);
      hookedDoc = d;
      if (!d) return;
      try { d.addEventListener('pointerdown', onDown, true); } catch (e) { /* 略過 */ }
    }
    function onDown(e) {
      if (!run || !rect || rect.sheet) return;
      var f = document.querySelector('.wos-win.top iframe'); if (!f) return;
      var fr = f.getBoundingClientRect(), x = fr.left + e.clientX, y = fr.top + e.clientY, pad = 12;
      if (x >= rect.x - pad && x <= rect.x + rect.w + pad && y >= rect.y - pad && y <= rect.y + rect.h + pad) return;
      if (e.target && e.target.closest && e.target.closest('.xm-sheet')) return;
      nudge();
    }
    function nudge() {
      if (!tip) return;
      tip.classList.remove('nudge'); void tip.offsetWidth; tip.classList.add('nudge');
      var s = curStep(), w = tip.querySelector('.ywt-wrong');
      if (w && s) { w.textContent = '照著亮起來的地方' + (GEST[s.trigger] || '試試') + '就好，不用重來'; w.hidden = false; }
      clearTimeout(nudgeT); nudgeT = setTimeout(function () { if (tip) tip.classList.remove('nudge'); }, 600);
    }
    function coinsHtml(s) {
      var rs = arr(s.reward), tot = 0;
      var WB = window.WarmthBadge;
      var rows = rs.map(function (r) { tot += +r.amount || 0; var had = st.rewards[rKey(r)]; return '<li><span>' + (r.kind === 'welcome' && WB ? WB.svg('badge-hello', 20) : '') + esc(r.label) + '</span><b>' + Number(r.amount || 0).toLocaleString('en-US') + '</b><em data-k="' + esc(rKey(r)) + '">' + (had && had.ok ? (had.already ? '之前領過' : '已領') : '') + '</em></li>'; }).join('');
      return '<div class="ywt-coins"><div class="ywt-ctot"><small>新手可取得</small><b>' + tot.toLocaleString('en-US') + '</b><span>虹幣</span></div><ul>' + rows + '</ul>' + shareHtml(rs) +
        '<button type="button" class="ywt-b p" data-t="claim">' + (rs.every(function (r) { var h = st.rewards[rKey(r)]; return h && h.ok; }) ? '都領好了' : '領取') + '</button><p class="ywt-cmsg" hidden></p></div>';
    }
    // 轉發給 QQ／微信好友：進度珠＋一顆「轉發」（只有見面禮還沒領、而且要轉發時才出現）
    var SHI = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 14.5V3.8M7.6 8 12 3.6 16.4 8"/><path d="M5 12.6v5A2.4 2.4 0 0 0 7.4 20h9.2a2.4 2.4 0 0 0 2.4-2.4v-5"/></svg>';
    function shareHtml(rs) {
      var SH = window.YWShare, w = rs.filter(function (r) { return r.share; })[0], had = w && st.rewards[rKey(w)];
      if (!SH || !w || (had && had.ok) || !SH.need()) return '';
      var need = SH.need(), n = Math.min(SH.count(), need), bs = '';
      for (var i = 0; i < Math.min(need, 10); i++) bs += '<i' + (i < Math.round(n / need * Math.min(need, 10)) ? ' class="on"' : '') + '></i>';
      return '<div class="ywt-share' + (n >= need ? ' ready' : '') + '"><p><span>轉發給 QQ／微信好友</span><b data-sh="n">' + n + '/' + need + '</b></p>' +
        '<div class="ywt-beads" data-sh="beads">' + bs + '</div>' +
        '<small data-sh="msg">' + (n >= need ? '轉發好了，可以按「領取」了' : '對方不用註冊，轉發完回到這裡就算一次') + '</small>' +
        '<button type="button" class="ywt-fwd" data-t="share">' + SHI + '<span>' + (n >= need ? '再轉發一次' : '轉發') + '</span></button></div>';
    }
    function paintShare(r) {
      var SH = window.YWShare; if (!tip || !SH || (r && r.why === 'replaced')) return;
      var need = SH.need() || 1, n = Math.min(SH.count(), need), q = function (k) { return tip.querySelector('[data-sh="' + k + '"]'); }, box = tip.querySelector('.ywt-share');
      if (!box) return;
      if (q('n')) q('n').textContent = n + '/' + need;
      var bs = q('beads'); if (bs) Array.prototype.forEach.call(bs.children, function (el, i) { el.classList.toggle('on', i < Math.round(n / need * bs.children.length)); });
      var done = n >= need; box.classList.toggle('ready', done);
      var fw = box.querySelector('.ywt-fwd span'); if (fw) fw.textContent = done ? '再轉發一次' : '轉發';
      var m = q('msg'), msg = r ? (r.ok ? (done ? '轉發好了，可以按「領取」了' : '偵測到轉發，還差 ' + (need - n) + ' 次') : r.why === 'cancel' ? '這次沒有轉發出去' : r.copied ? '連結已複製，貼給 QQ／微信好友後回到這裡' : '沒有偵測到轉發，轉發完記得回到這裡') : done ? '轉發好了，可以按「領取」了' : '';
      if (m && msg) m.textContent = msg;
      var b = tip.querySelector('[data-t="claim"]'); if (b && done && b.textContent === '再試一次') b.disabled = false;
    }
    function paintCoins(s, rs) {
      if (!tip) return;
      var m = tip.querySelector('.ywt-cmsg'), bad = (rs || []).filter(function (r) { return !r.ok; });
      (rs || []).forEach(function (r) { var e = tip.querySelector('em[data-k="' + r.key + '"]'); if (e) e.textContent = r.ok ? (r.already ? '之前領過' : '已領') : '沒領到'; });
      if (m) { m.hidden = false; m.textContent = bad.length ? bad[0].msg : '領好了，虹幣已經加進錢包。'; }
      var b = tip.querySelector('[data-t="claim"]'); if (b) { b.disabled = !bad.length; b.textContent = bad.length ? '再試一次' : '都領好了'; }
    }
    function show(s) {
      mount(); hideHint();
      var ch = CH[s.tutorial_id], n = ch.steps.indexOf(s) + 1, tot = ch.steps.length;
      layer.classList.add('on'); layer.classList.remove('done');
      tip.classList.remove('ok');
      var g = GEST[s.trigger] || '';
      tip.innerHTML =
        '<div class="ywt-hd"><span class="ywt-step">STEP ' + ('0' + n).slice(-2) + '/' + ('0' + tot).slice(-2) + '</span><span class="ywt-ch">' + esc(ch.title) + '</span>' +
        '<button type="button" class="ywt-x" data-t="pause" aria-label="先暫停教學"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
        '<div class="ywt-bar" aria-hidden="true"><i style="transform:scaleX(' + (n - 1) / tot + ')"></i></div>' +
        '<h3>' + esc(s.title) + '</h3><p>' + esc(s.text) + '</p>' +
        (s.kind === 'coins' ? coinsHtml(s) : '') +
        (g && arr(s.target).length ? '<p class="ywt-g2"><i class="ywt-gi g-' + esc(s.trigger) + '"></i>' + g + '亮起來的地方</p>' : '') +
        '<p class="ywt-away" hidden>這一步在別的畫面：<button type="button" class="ywt-lnk" data-t="go">帶我過去</button></p>' +
        '<p class="ywt-wrong" hidden></p>' +
        '<div class="ywt-acts">' + (s.skippable ? '<button type="button" class="ywt-b" data-t="skip">跳過此步驟</button>' : '') +
        (arr(s.completion_event).indexOf('next') >= 0 ? '<button type="button" class="ywt-b p" data-t="next">' + (n === tot ? '完成' : '下一步') + '</button>' : '') + '</div>' +
        '<button type="button" class="ywt-quit" data-t="quit">跳過這一章</button>' +
        '<p class="ywt-ok" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>完成</p>';
      ring.className = 'ywt-ring g-' + (s.trigger || 'tap');
      rect = null;
      track(false);
      track(active());
      if (active()) {
        window.WarmthMotion?.animate(tip,[{opacity:.35,translate:'0 14px'},{opacity:1,translate:'0 0'}],'page');
        if (rect) window.WarmthMotion?.animate(hole,[{scale:'.93'},{scale:'1'}],'folder');
        if (rect?.target && rect.w<180 && rect.h<96) window.WarmthMotion?.animate(rect.target,
          [{scale:'1'},{scale:'1.06',offset:.5},{scale:'1'}],'theme',{easing:'ease-in-out'});
      }
    }
    function track(on) {
      if (!on) {
        clearInterval(loop); loop = 0;
        clearTimeout(nudgeT);
        hook(null);
        rect = null;
        if (layer) layer.classList.remove('on');
        return;
      }
      if (!loop && run && layer) {
        place();
        loop = setInterval(place, 140);
      }
    }
    function place() {
      var s = curStep(); if (!s || !layer) return;
      var O = OS(); if (O && O.visible === false) { layer.classList.remove('on'); return; }
      layer.classList.add('on');
      var L = locate(s), away = tip.querySelector('.ywt-away');
      if (away) away.hidden = !L.away;
      if (L.none || L.away) hook(null);
      if (L.none || L.away || L.miss) {
        rect = null; layer.classList.add('free');
        hole.style.cssText = 'left:50%;top:50%;width:0;height:0';
        ring.style.display = 'none';
      } else {
        rect = L; layer.classList.remove('free');
        var pad = L.sheet ? 4 : 8;
        hole.style.cssText = 'left:' + (L.x - pad) + 'px;top:' + (L.y - pad) + 'px;width:' + (L.w + pad * 2) + 'px;height:' + (L.h + pad * 2) + 'px';
        ring.style.display = L.sheet ? 'none' : '';
        // 手勢圈放在目標的右下角（大目標）或正中間（小按鈕），不要蓋住目標上的字
        var big = L.w > 90 || L.h > 60;
        ring.style.left = (big ? L.x + L.w - Math.min(30, L.w * 0.2) : L.x + L.w / 2) + 'px'; ring.style.top = (big ? L.y + L.h - Math.min(18, L.h * 0.3) : L.y + L.h / 2) + 'px';
      }
      // 提示卡放在目標的上面或下面，哪邊空間大放哪邊；沒有目標就放下方
      var vh = window.innerHeight, th = tip.offsetHeight || 200, top;
      if (rect) { var below = vh - (rect.y + rect.h), above = rect.y; top = below > th + 28 ? rect.y + rect.h + 16 : above > th + 28 ? rect.y - th - 16 : Math.max(12, vh - th - 16); }
      else top = Math.max(12, vh - th - 24);
      tip.style.top = Math.round(top) + 'px';
    }
    function ok() {
      if (!tip) return;
      tip.classList.add('ok');
      var b = tip.querySelector('.ywt-bar i'), s = curStep();
      if (b && s) {
        var ch = CH[s.tutorial_id];
        b.style.transform='scaleX('+(ch.steps.indexOf(s)+1)/ch.steps.length+')';
      }
    }
    function hide() { clearTimeout(celebrating); track(false); }
    function done(ch) {
      mount();
      var p = progress(ch.id), all = progress();
      layer.classList.add('on', 'done', 'free'); hole.style.cssText = 'left:50%;top:50%;width:0;height:0'; ring.style.display = 'none';
      tip.classList.remove('ok');
      tip.innerHTML = '<div class="ywt-hd"><span class="ywt-step">CHAPTER ' + ('0' + ch.n).slice(-2) + '</span><span class="ywt-ch">' + esc(ch.title) + '</span></div>' +
        '<h3>這一章完成了</h3><p>這章做了 ' + p.real + '／' + p.total + ' 步' + (p.done > p.real ? '（跳過 ' + (p.done - p.real) + ' 步）' : '') + '。全部教學進度 ' + all.pct + '%。其他章節在「我的 › 幫助與關於 › 使用指南與幫助」，想學再點。</p>' +
        (ch.reward && st.rewards[rKey(ch.reward)] ? '<p class="ywt-badge">獲得：' + esc(ch.reward.label) + '</p>' : '') +
        '<div class="ywt-acts"><button type="button" class="ywt-b p" data-t2="close">好</button></div>';
      tip.style.top = Math.max(12, window.innerHeight - (tip.offsetHeight || 220) - 24) + 'px';
      var close = function (e) { if (e.target.closest('[data-t2="close"]')) { tip.removeEventListener('click', close); layer.classList.remove('on', 'done'); } };
      tip.addEventListener('click', close);
      window.WarmthMotion?.animate(tip,[{scale:'.84',opacity:0},{scale:'1',opacity:1}],'open');
    }
    var toastEl = null, toastT = 0;
    function say(m) {
      if (!toastEl) { toastEl = el('div', 'ywt-toast'); toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
      toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 2600);
    }
    // 繼續教學的小膠囊：開機時有中斷的教學，就在上方放一顆，點了接著跑；不打擾、可以關
    function pillShow(on) {
      if (!on) { if (pill) { pill.remove(); pill = null; } return; }
      if (curPage() === 'FirstChat' || pill || run || st.off || !st.cur || !CH[st.cur.ch]) return;
      var ch = CH[st.cur.ch], p = progress(ch.id);
      pill = el('div', 'ywt-pill', '<button type="button" data-p="go"><b>繼續教學</b><span>' + esc(ch.title) + ' · ' + p.done + '/' + p.total + '</span></button><button type="button" class="ywt-px" data-p="x" aria-label="先不要"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>');
      document.body.appendChild(pill);
      pill.addEventListener('click', function (e) { var b = e.target.closest('[data-p]'); if (!b) return; var k = b.getAttribute('data-p'); pillShow(false); if (k === 'go') resume(); });
      requestAnimationFrame(function () { if (pill) pill.classList.add('on'); });
    }
    // 第一次來到某個畫面的小提示（「使用指南與幫助」可以關）
    var hintObserver=null, hintTimer=0;
    function hint(page, h) {
      hideHint();
      // The first-run card belongs to the group list. It would otherwise
      // cover the setup controls or the send button in a short viewport.
      if(page==='Group'){
        var view=null;
        try {var win=frameWin();view=win&&win.document.getElementById('gview');} catch(e){}
        if(!view||view.getAttribute('data-view')!=='list')return;
        hintObserver=new MutationObserver(function(){
          if(view.getAttribute('data-view')!=='list')hideHint();
        });
        hintObserver.observe(view,{attributes:true,attributeFilter:['data-view']});
      }
      if(page==='Memory'){
        var doc=frameWin()?.document, sheet=doc?.getElementById('msheet'), hall=doc?.getElementById('mview');
        if(!sheet||!hall||!sheet.hidden||hall.getAttribute('aria-busy')==='true')return;
        hintObserver=new MutationObserver(function(){
          if(!sheet.hidden||hall.getAttribute('aria-busy')==='true')hideHint();
        });
        hintObserver.observe(sheet,{attributes:true,attributeFilter:['hidden']});
        hintObserver.observe(hall,{attributes:true,attributeFilter:['aria-busy']});
      }
      // 聲音頁：抽屜（連接、挑聲音）一打開就收起來，不要蓋住底下的按鈕
      if(page==='Voice'){
        var vd=frameWin()?.document, open=function(){return !!vd.querySelector('#sheet:not([hidden]),.vp-ov,dialog.wcp[open]');};
        if(!vd||!vd.body||open())return;
        hintObserver=new MutationObserver(function(){if(open())hideHint();});
        hintObserver.observe(vd.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','open']});
      }
      // 建立角色：講的是「三種方式」，選了其中一種（或直接打開編輯）就不用再講，也不要蓋住下面的按鈕
      if(page==='Create'){
        var cd=frameWin()?.document, entry=function(){return !!cd.querySelector('[data-act="quick"]');};
        if(!cd||!cd.body||!entry())return;
        hintObserver=new MutationObserver(function(){if(!entry())hideHint();});
        hintObserver.observe(cd.body,{childList:true,subtree:true});
      }
      hintEl = el('div', 'ywt-hint', '<p>' + esc(h.text) + '</p><div>' + (h.ch && CH[h.ch] ? '<button type="button" data-h="go">看教學</button>' : '') + '<button type="button" data-h="x">知道了</button></div>');
      document.body.appendChild(hintEl);
      hintEl.addEventListener('click', function (e) { var b = e.target.closest('[data-h]'); if (!b) return; var k = b.getAttribute('data-h'); hideHint(); if (k === 'go') start(h.ch); });
      requestAnimationFrame(function () { if (hintEl) hintEl.classList.add('on'); });
      hintTimer=setTimeout(hideHint, 9000);
      return true;
    }
    function hideHint() {
      clearTimeout(hintTimer);
      if(hintObserver){hintObserver.disconnect();hintObserver=null;}
      if(hintEl){
        var h=hintEl;hintEl=null;
        h.classList.remove('on');h.inert=true;
        setTimeout(function(){h.remove();},300);
      }
    }
    return { show: show, hide: hide, track: track, ok: ok, done: done, say: say, pill: pillShow, hint: hint, hideHint: hideHint };
  })();

  // ---------- 只有前景改變或內容到齊，才檢查首次提示 ----------
  var lastPage = '', hintWait = 0, pillWait = 0, suspended = false;
  var resumePending = !!st.cur;
  function active() {
    return !document.hidden && !suspended && OS()?.visible === true;
  }
  function cancelHint() {
    clearTimeout(hintWait);
    hintWait = 0;
    ui.hideHint();
  }
  function dismissResume() {
    clearTimeout(pillWait);
    pillWait = 0;
    resumePending = false;
    ui.pill(false);
  }
  function visit() {
    var p = active() ? curPage() : '';
    if (p !== lastPage) {
      cancelHint();
      clearTimeout(pillWait);
      pillWait = 0;
      lastPage = p;
      if (p && p !== 'FirstChat' && run) emit('page:' + p);
    }
    if (run) ui.track(!!p && p !== 'FirstChat');
    if (!p || p === 'Abyss' || p === 'FirstChat' || p === 'Onboarding' || run || st.off) return;
    // New guide owns passive tips only on devices which opted into it.
    // Explicit legacy chapters and the fixed nine-turn room remain available.
    try {
      if (localStorage.getItem('warmth.intro.guide.v1') || localStorage.getItem('warmth.local.guide.preferences')) {
        import('./os/onboarding/shell.mjs').then(m=>m.visit(p)).catch(()=>{});
        return;
      }
    } catch (_) {}
    if (resumePending && st.cur && !pillWait) {
      if (!C) { loadContent(); return; }
      pillWait = setTimeout(function () {
        pillWait = 0;
        if (!active() || p !== curPage()) return;
        resumePending = false;
        ui.pill(true);
      }, 1500);
    }
    if (st.hints === false || st.seen[p] || hintWait || p === OS()?.homePage || p === 'Home' || p === 'Help') return;
    if (!C) { loadContent(); return; }
    var h = C.hints && C.hints[p];
    if (!h) return;
    // Create can be focused before its script arrives. Its load event
    // re-runs visit. Never show the entry choices over an open editor.
    if (p === 'Create' && !frameWin()?.YWCreate) return;
    hintWait = setTimeout(function () {
      hintWait = 0;
      if (!active() || p !== curPage() || run || st.off || st.hints === false || st.seen[p]) return;
      if (ui.hint(p,h) || p !== 'Create') {
        st.seen[p] = Date.now();
        save();
      }
    }, 900);
  }
  window.addEventListener('wos:front',visit);
  window.addEventListener('wos:shell-visible',visit);
  document.addEventListener('wos:home-ready',visit);
  document.addEventListener('visibilitychange',visit);
  window.addEventListener('pagehide',function () { suspended = true; visit(); });
  window.addEventListener('pageshow',function () { suspended = false; visit(); });
  window.addEventListener('online',function () { if (failed && active()) loadContent(true); });

  // Independent of chapter completion and replay. Only record a tip after
  // its host confirms it is visible, even if the script arrived late.
  const offered = new Set();
  function hintsEnabled() {
    if (run || st.off || st.hints === false) return false;
    try { return JSON.parse(localStorage.getItem('warmth.local.guide.preferences') || '{}')?.hints !== false; }
    catch { return true; }
  }
  function desktopHint(kind, show) {
    if (!['edit','folder','pages','switcher'].includes(kind) || !active() || !hintsEnabled()) return;
    const key = 'warmth.local.desktopHint.v1.' + kind;
    if (offered.has(key)) return;
    try { if (localStorage.getItem(key)) return; } catch {}
    try { if (sessionStorage.getItem(key)) return; } catch {}
    if (!C) {
      loadContent().then(ok => { if (ok) desktopHint(kind,show); });
      return;
    }
    const lines = C.desktopHints?.[kind];
    if (!Array.isArray(lines)) return;
    const language = window.WarmthTone?.lang?.() || window.WarmthI18n?.lang?.();
    const line = lines[['zh-Hant','zh-Hans','ja','ko','en'].indexOf(language)] || lines[0];
    if (!line || !show(line)) return;
    offered.add(key);
    try { localStorage.setItem(key, '1'); }
    catch { try { sessionStorage.setItem(key,'1'); } catch {} }
  }

  // ---------- 對外 ----------
  window.YWTutorial = {
    desktopHint,
    get hintsEnabled() { return hintsEnabled(); },
    startDesktopGuide: function (resume) {
      if (run) pause();
      dismissResume();
      cancelHint();
      return import('./os/onboarding/shell.mjs').then(m=>m.launch(resume === true));
    },
    get ready() { return loadContent(); },
    retryGuide: function () { return loadContent(true); },
    get content() { if (!C) loadContent(); return C; },
    get running() { var s = curStep(); return s ? { ch: run.ch, i: run.i, step: s.id } : null; },
    emit: emit, startChat: startChat, takeChatReplay: takeChatReplay, start: start, resume: resume, pause: pause, stop: stop, next: next, skipStep: skipStep, skipChapter: skipChapter, skipAll: skipAll, reset: reset,
    progress: progress,
    chapters: function () { return LIST.map(function (ch) { var x = chapterState(ch); return { id: ch.id, n: ch.n, title: ch.title, en: ch.en, icon: ch.icon, sum: ch.sum, checklist: !!ch.checklist, sandbox: !!ch.sandbox, state: x.state, done: x.done, real: x.real, total: x.total, pct: x.pct, steps: ch.steps.map(function (s) { return { id: s.id, title: s.title, text: s.text, state: stepState(s), skippable: s.skippable }; }) }; }); },
    state: function () { return JSON.parse(JSON.stringify(st)); },
    claim: claim, search: search, ask: ask, news: news, changedSteps: changedSteps, markNewsSeen: markNewsSeen,
    setHints: function (on) {
      st.hints = !!on;
      if (on) visit(); else cancelHint();
      save();
    },
    on: function (fn) { subs.push(fn); return function () { subs = subs.filter(function (x) { return x !== fn; }); }; },
    sandbox: sandbox, removeSandbox: removeSandbox, openSandbox: openSandboxChat, sandboxReply: sandboxReply,
    inSandbox: function () { var s = curStep(); return !!(s && s.sandbox); },
    /** 測試、後台預覽用：直接換一份內容 */
    _setContent: applyContent
  };

  visit();
})();
