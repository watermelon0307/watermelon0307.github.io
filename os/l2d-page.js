/* 餘溫 WARMTH · 形象頁（os/L2D.html）
   進來就看得到她：點她、摸她、讓她說一句、換表情；可以調取景、大小、畫質，清掉已下載的模型。
   網址：L2D.html?c=<角色代號>。沒有帶代號就找第一位有 Live2D 形象的角色；一位都沒有就直接展示內建的模型（沒有她自己的聲音）。
   這一頁只是引擎（l2d.js，window.YWLive2D）的一個使用者：角色專屬的東西都在模型資料夾的 profile.json。 */
(function () {
  'use strict';
  var W = window.WOS || {}, L = window.YWLive2D, Q = new URLSearchParams(location.search);
  var $ = function (id) { return document.getElementById(id); };
  var root = $('lp'), stageEl = $('lp-stage');
  var BUILTIN = { type: 'live2d', model: 'assets/live2d/dafeiyu/dafeiyu.model3.json', profile: 'assets/live2d/dafeiyu/profile.json', poster: 'assets/live2d/dafeiyu/poster.webp' };
  var PREF = 'warmth.l2d.view', HINT = 'warmth.l2d.hinted';
  var ch = null, stage = BUILTIN, profile = null, h = null, prefs = {}, key = 'builtin';
  var speech = null, lines = null, sheetOpen = false, perfT = 0;
  // 開發資訊（每秒幾格、核心版本）只在 ?dev=1 或 localStorage warmth.dev=1 時顯示
  var DEV = Q.get('dev') === '1' || (function () { try { return localStorage.getItem('warmth.dev') === '1'; } catch (e) { return false; } })();
  // 單獨在平板／電腦上打開（不在外殼的手機框裡）：舞台鋪滿整個畫面，控制列維持手機寬、置中在下面
  function wideCheck() { var w = (window.innerWidth || 0) >= 600; document.documentElement.classList.toggle('lp-wide', w); return w; }
  wideCheck();
  window.addEventListener('resize', function () { var was = document.documentElement.classList.contains('lp-wide'); if (wideCheck() !== was && h) { h.resize(); placeFloor(); } });

  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* 私密模式 */ } return null; }
  function toast(m) { if (W.toast) W.toast(m); }
  function loadPrefs() { var all = {}; try { all = JSON.parse(ls(PREF) || '{}') || {}; } catch (e) { all = {}; } var p = all[key] || {}; return { framing: p.framing || 'full', zoom: p.zoom || 1, y: p.y || 0, quality: p.quality || 'auto', touch: p.touch !== false, bubbles: p.bubbles !== false }; }
  function savePrefs() { var all = {}; try { all = JSON.parse(ls(PREF) || '{}') || {}; } catch (e) { all = {}; } all[key] = prefs; ls(PREF, JSON.stringify(all)); }
  function Bag(a) { this.all = (a || []).slice(); this.left = []; }
  Bag.prototype.next = function () { if (!this.left.length) this.left = this.all.slice().reverse(); return this.left.pop() || ''; };

  // ───────── 找角色 ─────────
  function findCharacter() {
    var want = Q.get('c') || '';
    if (!W.live || !W.api) return Promise.resolve(null);
    return W.api('/api/characters').then(function (list) {
      list = Array.isArray(list) ? list : (list && list.characters) || [];
      var hasStage = function (c) { return c && c.data && L.isLive2D(c.data.stage); };
      var hit = null;
      if (want) hit = list.filter(function (c) { return c.id === want; })[0] || null;
      if (!hit || !hasStage(hit)) { var first = list.filter(hasStage)[0]; if (first && !hit) hit = first; }
      return hit || null;
    }).catch(function () { return null; });
  }

  // ───────── 開始 ─────────
  function start(c) {
    ch = c && c.data && L.isLive2D(c.data.stage) ? c : null;
    stage = ch ? ch.data.stage : BUILTIN;
    key = ch ? ch.id : 'builtin';
    prefs = loadPrefs();
    if (ch && ch.name) setName(ch.name);
    L.profile(stage).then(function (p) { profile = p; if (!ch) setName(p.name || '形象'); setup(); }).catch(function () { /* 設定檔讀不到：引擎自己會顯示原因 */ });
    mount();
  }
  function setName(n) { $('lp-name').textContent = n; document.title = n + ' · 形象'; }
  function mount() {
    if (h) h.destroy();
    h = L.mount(stageEl, {
      characterId: ch ? ch.id : 'builtin', stage: stage, name: ch ? ch.name : undefined,
      framing: prefs.framing, view: { y: prefs.y, zoom: prefs.zoom }, quality: prefs.quality,
      interactive: prefs.touch, bubbles: prefs.bubbles, inset: { top: 0.115, bottom: 0.185 },
      onState: onState
    });
    h.on('touch', onTouch);
    h.on('speak', onSpeak);
    h.on('quality', function (e) {
      if (e && e.failed) {
        // 換不成：分段控制回到原本的設定，說清楚為什麼
        prefs.quality = h.opts.quality = prefs._qPrev || 'auto'; savePrefs();
        toast(e.reason === 'offline' ? '現在沒有網路，「' + ((profile && profile.textures.tiers[e.failed] || {}).label || e.failed) + '」還沒下載過，先維持原本的畫質' : '換畫質沒有成功，先維持原本的畫質');
      }
      refreshSheet();
    });
    h.on('view', placeFloor);
    h.on('emotion', function (e) { var E = profile && profile.emotions && Object.prototype.hasOwnProperty.call(profile.emotions, e.emotion) ? profile.emotions[e.emotion] : null; if (E && E.label && !E.hidden) $('lp-sub').textContent = E.label; if (!$('lp-tray').hidden) markTray(e.emotion); });
  }
  function onState(d) {
    root.classList.toggle('ready', d.state === 'ready');
    if (d.state === 'ready') { placeFloor(); showHint(); refreshSheet(); var E0 = profile && profile.emotions && h ? profile.emotions[h.emotion()] : null; if (E0 && E0.label && !E0.hidden && !$('lp-sub').textContent) $('lp-sub').textContent = E0.label; if (profile && profile.lines && profile.lines.greet) setTimeout(function () { if (h && h.state === 'ready' && !speech) h.say(new Bag(profile.lines.greet.slice().sort(function () { return Math.random() - 0.5; })).next()); }, 900); }
    else { stopSpeech(); closeTray(); }
  }
  function placeFloor() {
    if (!h || !profile || !h.pointOf) return;
    var b = (profile.framing && profile.framing.full) || [0, 0, profile.canvas.w, profile.canvas.h], p = h.pointOf((b[0] + b[2]) / 2, b[3] - (b[3] - b[1]) * 0.012), w = h.pointOf(b[2], 0).x - h.pointOf(b[0], 0).x;
    if (!p) return;
    var f = $('lp-floor'); f.style.left = p.x.toFixed(1) + 'px'; f.style.top = p.y.toFixed(1) + 'px'; f.style.width = Math.max(120, w * 0.86).toFixed(0) + 'px'; f.style.marginLeft = (-Math.max(120, w * 0.86) / 2).toFixed(0) + 'px';
  }

  // ───────── 第一次的提示 ─────────
  function showHint() {
    if (ls(HINT) || !prefs.touch) return;
    var el = $('lp-hint'); el.hidden = false;
    setTimeout(function () { el.classList.add('on'); }, 1600);
  }
  function hideHint() { var el = $('lp-hint'); if (el.hidden) return; el.classList.remove('on'); ls(HINT, '1'); setTimeout(function () { el.hidden = true; }, 500); }
  function onTouch(e) { if (!e.quiet) hideHint(); }

  // ───────── 讓她說一句 ─────────
  function setup() {
    var s = (ch && ch.data && Array.isArray(ch.data.voiceSamples) && ch.data.voiceSamples.length ? ch.data.voiceSamples : (profile.lines && profile.lines.samples)) || ['你好，我在這裡。'];
    lines = new Bag(s);
    // 角色專屬的動作（例：餵白飯）
    var act = (profile.actions || [])[0], btn = $('lp-act');
    if (act) { btn.hidden = false; $('lp-act-t').textContent = act.label; btn._act = act; btn._bag = new Bag((profile.lines && profile.lines[act.lines]) || []); }
    buildTray();
    // 來源只寫來源與作者（「不是官方角色」這類說明留在 README，畫面上不再標：使用者 12/02「大家都知道」）
    $('lp-credit').textContent = [(profile.credit && profile.credit.source) || '', profile.credit && profile.credit.author ? '作者：' + profile.credit.author : ''].filter(Boolean).join('。') + '。';
    if (!DEV) $('lp-perf').hidden = true;
    refreshSheet();
  }
  function caption(text, note) {
    var c = $('lp-caption');
    $('lp-line').textContent = text || ''; $('lp-note').textContent = note || '';
    c.classList.toggle('on', !!text);
  }
  function cleanForVoice(text) {
    try { var VO = window.top.YWVoiceOut; if (VO && VO.clean) return VO.clean(text); } catch (e) { /* 略過 */ }
    return window.YWL2DEmotion ? window.YWL2DEmotion.spoken(text) : text;
  }
  function stopSpeech() {
    var s = speech; speech = null;
    if (!s) return;
    s.dead = true;
    try { if (s.ctl) s.ctl.stop(); } catch (e) { /* 略過 */ }
    try { if (s.sys && window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* 略過 */ }
    try { if (s.ac) s.ac.abort(); } catch (e) { /* 略過 */ }
    $('lp-say').classList.remove('speaking', 'busy'); $('lp-say-t').textContent = '讓她說一句';
    clearTimeout(s.capT); s.capT = setTimeout(function () { if (!speech) caption(''); }, 1400);
  }
  function sayLine() {
    if (!h || h.state !== 'ready') return;
    if (speech) { stopSpeech(); caption(''); return; }
    hideHint(); closeTray();
    var text = lines.next(), s = speech = { text: text }, btn = $('lp-say');
    btn.classList.add('busy'); $('lp-say-t').textContent = '準備中';
    caption(text);
    function begin(ctl, note) {
      if (s.dead) { try { ctl.stop(); } catch (e) { /* 略過 */ } return; }
      s.ctl = ctl; btn.classList.remove('busy'); btn.classList.add('speaking'); $('lp-say-t').textContent = '停下來';
      if (note) $('lp-note').textContent = note;
      ctl.done.then(function () { if (speech === s) stopSpeech(); });
    }
    function silent(note) { begin(h.speak({ text: text }), note); }
    function system() {
      var S = window.speechSynthesis, U = window.SpeechSynthesisUtterance, note = ch ? '現在是這台裝置的系統語音。到「設定」的聲音裡，可以換成' + (ch.name || '她') + '自己的聲音。' : '這是內建的展示，用的是這台裝置的系統語音。';
      if (!S || !U) { silent('這台裝置沒有可用的語音，先看她的嘴型。'); return; }
      var u = new U(cleanForVoice(text)), vo = (ch && ch.data && ch.data.voice) || {}, started = false;
      u.lang = vo.language || 'zh-TW'; u.rate = +vo.rate || 1; u.pitch = +vo.pitch || 1.15;
      u.onstart = function () { if (s.dead || started) return; started = true; begin(h.speak({ text: text, rate: u.rate }), note); };
      u.onend = function () { if (speech === s) stopSpeech(); };
      u.onerror = function () { if (!started && !s.dead) { started = true; silent('這台裝置的語音沒有出聲，先看她的嘴型。'); } };
      s.sys = true;
      try { S.cancel(); S.speak(u); } catch (e) { silent('這台裝置沒有可用的語音，先看她的嘴型。'); return; }
      setTimeout(function () { if (!started && !s.dead) { started = true; try { S.cancel(); } catch (e) { /* 略過 */ } silent('這台裝置的語音沒有出聲，先看她的嘴型。'); } }, 2500);
    }
    // 先試她自己的聲音（跟聊天朗讀同一條路：後端的 /api/tts）；沒有就退到系統語音
    var host = W.host;
    if (!ch || !W.live || !host || !host.fetch) { system(); return; }
    try { s.ac = typeof AbortController === 'function' ? new AbortController() : null; } catch (e) { s.ac = null; }
    host.fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: cleanForVoice(text).slice(0, 600), characterId: ch.id }), signal: s.ac ? s.ac.signal : undefined }).then(function (res) {
      if (s.dead) return null;
      if (!res || res.status !== 200) { system(); return null; }
      return res.blob();
    }).then(function (blob) {
      if (!blob || s.dead) return;
      begin(h.speak({ text: text, blob: blob }));
    }).catch(function () { if (!s.dead) system(); });
  }
  function onSpeak(e) { if (e.stage === 'muted' && speech) $('lp-note').textContent = '聲音被瀏覽器擋住了，先看她的嘴型。'; }

  // ───────── 表情列、角色專屬動作 ─────────
  function buildTray() {
    var tray = $('lp-tray'), emos = profile.emotions || {};
    tray.innerHTML = '';
    Object.keys(emos).forEach(function (name) {
      if (emos[name].hidden) return;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'lp-chip'; b.textContent = emos[name].label || name; b.setAttribute('aria-pressed', 'false'); b.setAttribute('data-e', name);
      tray.appendChild(b);
    });
  }
  function markTray(name) { Array.prototype.forEach.call($('lp-tray').children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-e') === name)); }); }
  function openTray() { var t = $('lp-tray'); t.hidden = false; root.classList.add('tray'); $('lp-emo').setAttribute('aria-expanded', 'true'); requestAnimationFrame(function () { t.classList.add('on'); }); markTray(h ? h.emotion() : ''); }
  function closeTray() { var t = $('lp-tray'); if (t.hidden) return; t.classList.remove('on'); root.classList.remove('tray'); $('lp-emo').setAttribute('aria-expanded', 'false'); setTimeout(function () { if (!t.classList.contains('on')) t.hidden = true; }, 260); }

  // ───────── 調整形象 ─────────
  function seg(id, v) { Array.prototype.forEach.call($(id).children, function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-v') === v)); }); }
  function mbText(n) { return (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + ' MB'; }
  function refreshSheet() {
    seg('lp-framing', prefs.framing); seg('lp-quality', prefs.quality);
    $('lp-zoom').value = prefs.zoom; $('lp-y').value = prefs.y;
    $('lp-touch').setAttribute('aria-checked', String(!!prefs.touch)); $('lp-bubbles').setAttribute('aria-checked', String(!!prefs.bubbles));
    if (profile && h) {
      var tiers = profile.textures.tiers, q = h.quality, t = q && tiers[q];
      $('lp-qnote').textContent = t ? (prefs.quality === 'auto' ? '照螢幕大小自動挑，現在是「' + t.label + '」' : '現在是「' + t.label + '」') + '，約佔 ' + Math.round(t.gpuBytes / 1048576) + ' MB 顯示記憶體。畫面會卡就選輕量。' : '';
    }
    L.cache.usage(stage).then(function (u) {
      $('lp-cache').textContent = u.backend === 'none' ? '這個瀏覽器沒辦法存，每次都要重新下載' : u.bytes ? '佔用 ' + mbText(u.bytes) + '，下次打開不用重新下載' : '還沒有下載';
      $('lp-clear').disabled = !u.bytes;
    });
    var ok = L.consent.given();
    $('lp-consent').textContent = ok ? '已同意從 Live2D 官方載入' : '還沒同意';
    $('lp-revoke').disabled = !ok;
  }
  function perfLine() {
    if (!h || !sheetOpen || !DEV) return;
    var s = h.stats();
    $('lp-perf').textContent = s.state === 'ready' ? '現在每秒 ' + s.fps + ' 格，每格花 ' + s.frameMs.toFixed(1) + ' 毫秒（其中 Live2D 核心 ' + s.updateMs.toFixed(1) + '）。Cubism Core ' + s.coreVersion : '';
  }
  function openSheet() {
    var sh = $('lp-sheet'), sc = $('lp-scrim');
    closeTray(); refreshSheet();
    sh.hidden = false; sc.hidden = false; sheetOpen = true;
    requestAnimationFrame(function () { sh.classList.add('on'); sc.classList.add('on'); });
    clearInterval(perfT); if (DEV) { perfT = setInterval(perfLine, 1000); perfLine(); }
    setTimeout(function () { try { $('lp-close').focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 60);
  }
  function closeSheet() {
    var sh = $('lp-sheet'), sc = $('lp-scrim');
    if (!sheetOpen) return;
    sheetOpen = false; clearInterval(perfT);
    sh.classList.remove('on'); sc.classList.remove('on');
    setTimeout(function () { if (!sheetOpen) { sh.hidden = true; sc.hidden = true; } }, 380);
    try { $('lp-open').focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  function applyView() { if (h) h.setFraming(prefs.framing, { x: 0, y: prefs.y, zoom: prefs.zoom }); savePrefs(); placeFloor(); }

  // ───────── 事件 ─────────
  $('lp-back').addEventListener('click', function () { if (W.back) W.back(); else history.back(); });
  $('lp-open').addEventListener('click', openSheet);
  $('lp-close').addEventListener('click', closeSheet);
  $('lp-scrim').addEventListener('click', closeSheet);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (sheetOpen) closeSheet(); else closeTray(); } });
  $('lp-say').addEventListener('click', sayLine);
  $('lp-emo').addEventListener('click', function () { if ($('lp-tray').hidden || !$('lp-tray').classList.contains('on')) openTray(); else closeTray(); });
  $('lp-tray').addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-e]') : null;
    if (!b || !h) return;
    var name = b.getAttribute('data-e');
    hideHint();
    h.setEmotion(name, { hold: name === 'neutral' ? 0 : 9000, source: 'user', replay: true }); markTray(name);
  });
  $('lp-act').addEventListener('click', function () {
    var btn = $('lp-act'), act = btn._act;
    if (!act || !h || h.state !== 'ready') return;
    hideHint(); closeTray();
    h.setEmotion(act.emotion, { hold: act.hold || 9000, source: 'user', replay: true });
    var line = btn._bag.next(); if (line) h.say(line);
    btn.classList.add('on'); clearTimeout(btn._t); btn._t = setTimeout(function () { btn.classList.remove('on'); }, act.hold || 9000);
  });
  $('lp-framing').addEventListener('click', function (e) { var b = e.target.closest ? e.target.closest('[data-v]') : null; if (!b) return; prefs.framing = b.getAttribute('data-v'); prefs.zoom = 1; prefs.y = 0; applyView(); refreshSheet(); });
  $('lp-zoom').addEventListener('input', function () { prefs.zoom = +this.value; applyView(); });
  $('lp-y').addEventListener('input', function () { prefs.y = +this.value; applyView(); });
  $('lp-reset').addEventListener('click', function () { prefs.zoom = 1; prefs.y = 0; applyView(); refreshSheet(); });
  $('lp-quality').addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-v]') : null; if (!b || !h) return;
    prefs._qPrev = prefs.quality; prefs.quality = b.getAttribute('data-v'); savePrefs(); seg('lp-quality', prefs.quality);
    $('lp-qnote').textContent = '正在換貼圖…';
    h.setQuality(prefs.quality).then(refreshSheet);
  });
  $('lp-touch').addEventListener('click', function () { prefs.touch = !prefs.touch; savePrefs(); if (h) h.setInteractive(prefs.touch); refreshSheet(); });
  $('lp-bubbles').addEventListener('click', function () { prefs.bubbles = !prefs.bubbles; savePrefs(); if (h) h.setBubbles(prefs.bubbles); refreshSheet(); });
  $('lp-clear').addEventListener('click', function () { L.cache.clear(stage).then(function () { toast('已清除。下次打開會重新下載'); refreshSheet(); }); });
  $('lp-revoke').addEventListener('click', function () { L.consent.revoke(); stopSpeech(); closeSheet(); toast('已撤回。要再看到她動，需要重新同意'); mount(); });
  document.addEventListener('wos:hidden', function () { root.classList.add('parked'); stopSpeech(); caption(''); });
  document.addEventListener('wos:shown', function () { root.classList.remove('parked'); });

  if (!L) { $('lp-sub').textContent = '引擎沒有載入'; return; }
  findCharacter().then(start);
})();
