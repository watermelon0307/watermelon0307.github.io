/* 餘溫 DEBATE CLUB · 辯論社（畫面外殼）
   路由、共用元件（上方列、抽屜、圖示）、大廳 Lobby、題庫 Motion Library、建立辯論 Session Creator（拖曳入座 Take Your Seat.）、設定。
   準備室／辯論場／評審／裁決在 debate-stage.js，檔案館與能力中心在 debate-books.js。
   進度、筆記、目前畫面都存在 localStorage（warmth.debate.*），切頁或重新打開都接得上。 */
(function () {
  'use strict';
  const DC = window.DC, R = DC.room;
  const { $, $$, esc, clamp, mmss } = DC;
  const KEY = DC.store.KEY;
  const V = (DC.views = DC.views || {});
  const A = (DC.act = DC.act || {});

  // ---------- 圖示 ----------
  const IC = {
    back: 'M15 5l-7 7 7 7', next: 'M5 12h14M13 6l6 6-6 6', close: 'M6 6l12 12M18 6 6 18', plus: 'M12 5v14M5 12h14',
    sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM20 20l-4.8-4.8',
    star: 'M12 3.8l2.5 5.2 5.6.8-4 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4-4 5.6-.8z',
    sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11', mute: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 10l4 4M20 10l-4 4',
    quill: 'M19.5 4.5C12 4.5 7.5 9 5.5 19M19.5 4.5c0 6-4 10.5-10.5 11.5M9 15.5l-3 4',
    hand: 'M8.5 12.5V6.8a1.4 1.4 0 0 1 2.8 0v4.7M11.3 11V5.4a1.4 1.4 0 0 1 2.8 0V11M14.1 11V6.6a1.4 1.4 0 0 1 2.8 0v6.9c0 4-2.4 6.8-5.9 6.8-2.3 0-3.8-1.1-5-3l-2.5-4a1.3 1.3 0 0 1 2.1-1.5l1.7 2.1',
    play: 'M8 5.5v13l10.5-6.5z', pause: 'M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z', skip: 'M6 5.5l9 6.5-9 6.5zM17.5 5.5v13',
    mark: 'M6.5 4h11v16l-5.5-4-5.5 4z', note: 'M6 3.5h11a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H6zM9 3.5v17M12 8h3.5M12 11.5h3.5',
    book: 'M4 5.5c3-1.4 5.8-1.4 8 .6 2.2-2 5-2 8-.6v13.4c-3-1.3-5.8-1.3-8 .7-2.2-2-5-2-8-.7zM12 6.1v13.5',
    check: 'M5 12.5l4.5 4.5L19 7.5', q: 'M9.5 9.2a2.6 2.6 0 1 1 3.8 2.3c-.9.5-1.3 1.1-1.3 2.2M12 17h.01', dots: 'M6 12h.01M12 12h.01M18 12h.01',
    wave: 'M7 9.5v5M10.5 7v10M14 9v6M17.5 10.5v3', ear: 'M8 15.5c0 2 1.2 3.5 3 3.5 2.5 0 2.5-3 4.5-4.5A5.5 5.5 0 1 0 6.5 9.5',
    lock: 'M7.5 11V8a4.5 4.5 0 0 1 9 0v3M6 11h12v9H6z', swap: 'M7 4 3.5 7.5 7 11M3.5 7.5H17M17 13l3.5 3.5L17 20M20.5 16.5H7',
    wand: 'M5 19 15.5 8.5M14 4.5v2M19.5 10h-2M18 6l1.4-1.4M12 6.5l5.5 5.5', trash: 'M5 7h14M10 11v6M14 11v6M6.5 7l.9 13h9.2l.9-13M9.5 7V4.5h5V7',
    export: 'M12 4v11M8 11.5l4 4 4-4M5 20h14', replay: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4', dice: 'M5 5h14v14H5zM9 9h.01M15 15h.01M12 12h.01',
    moon: 'M18.5 14.5A7 7 0 0 1 9.5 5.5a7 7 0 1 0 9 9z', flip: 'M12 3v18M8 7 4 12l4 5M16 7l4 5-4 5', edit: 'M4.5 19.5l1-4L15 6l3 3-9.5 9.5zM13 8l3 3',
    gavel: 'M13.5 5.5l5 5M11 8l5 5M12.2 6.8 9 10l5 5 3.2-3.2M10.5 13.5 4 20M4 20h7',
    bell: 'M6.5 16.5h11l-1.4-2.2V10.5a4.1 4.1 0 0 0-8.2 0v3.8zM10.4 19a1.7 1.7 0 0 0 3.2 0', copy: 'M8.5 8.5h10v11h-10zM5.5 15.5v-11h10',
    info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.6h.01', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.2 2',
    users: 'M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11zM3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M16 11.2a2.8 2.8 0 1 0-.6-5.5M17 14.2c2 .5 3.2 2.1 3.6 4.6',
    target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 12h.01',
    cam: 'M3.5 7.5h11a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zM15.5 11l5-3v8l-5-3',
    orbit: 'M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM20.5 12c0 2.5-3.8 4.5-8.5 4.5S3.5 14.5 3.5 12 7.3 7.5 12 7.5c2.6 0 4.9.6 6.5 1.6M16.8 7.6l1.9 1.6-2.2 1',
  };
  DC.I = (n, cls) => '<svg class="dc-i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + (IC[n] || '') + '"/></svg>';
  const I = DC.I;
  // 標題斷行：在「還是」前、逗號後留斷點，搭配 CSS 的 keep-all，不會把「調味料」拆成兩行
  DC.tw = (t) => esc(t).replace(/，/g, '，<wbr>').replace(/還是/g, '<wbr>還是').replace(/、/g, '、<wbr>');
  DC.mark = (side) => '<span class="dc-mk ' + side + '" aria-hidden="true"></span>';
  DC.sideTag = (side, short) => '<span class="dc-sidetag ' + side + '">' + DC.mark(side) + (side === 'aff' ? '正方' : '反方') + (short ? '<b>' + esc(short) + '</b>' : '') + '</span>';

  // 上方列：左邊一定是「返回」（外殼才不會再補一顆）
  DC.top = function (o) {
    return '<header class="dc-top">' +
      '<button type="button" class="dc-back" data-a="' + (o.act || 'home') + '" aria-label="返回' + esc(o.back || '大廳') + '">' + I('back') + '<span>' + esc(o.back || '大廳') + '</span></button>' +
      '<div class="dc-toptl">' + (o.kicker ? '<small>' + o.kicker + '</small>' : '') + (o.title ? '<b>' + o.title + '</b>' : '') + '</div>' +
      '<div class="dc-topr">' + (o.right || '') + '<button type="button" class="dc-ic" data-a="settings" aria-label="聲音與顯示設定">' + I('sliders') + '</button></div></header>';
  };

  // ---------- 狀態 ----------
  DC.ui = Object.assign({ view: 'lobby', libTab: 'cats', cat: null, q: '', vol: null, chTab: 'stage', page: 0 }, DC.store.read(KEY.ui, {}) || {});
  DC.S = DC.store.read(KEY.cur, null);
  let saveT = 0;
  DC.saveS = function () { if (!DC.S) return; DC.S.updatedAt = Date.now(); clearTimeout(saveT); saveT = setTimeout(DC.saveNow, 400); };
  DC.saveNow = function () { clearTimeout(saveT); if (DC.S) DC.store.write(KEY.cur, DC.S); DC.store.write(KEY.ui, DC.ui); };
  DC.dropS = function () { DC.S = null; DC.store.write(KEY.cur, null); };
  window.addEventListener('pagehide', () => DC.saveNow());
  document.addEventListener('wos:hidden', () => DC.saveNow());
  document.addEventListener('visibilitychange', () => { if (document.hidden) DC.saveNow(); });

  // ---------- 路由 ----------
  let curView = null;
  DC.go = function (view, params) {
    if (curView && V[curView] && V[curView].leave) try { V[curView].leave(view); } catch (e) { console.warn(e); }
    DC.closeSheet(true);
    DC.toast.clear();
    DC.atlFocus = null;
    if (params) Object.assign(DC.ui, params);
    DC.ui.view = V[view] ? view : 'lobby';
    DC.store.write(KEY.ui, DC.ui);
    render(true);
    DC.snd.tick();
  };
  function render(anim) {
    const root = $('#dc-view'), v = V[DC.ui.view] || V.lobby;
    curView = DC.ui.view;
    root.innerHTML = '<section class="dc-page' + (anim ? ' dc-enter' : '') + '" data-view="' + curView + '">' + v.html() + '</section>';
    if (v.mount) try { v.mount(); } catch (e) { console.warn(e); }
    DC.snd.setScene(v.scene ? v.scene() : 'lobby');
    $('#dc').setAttribute('data-view', curView);
    heroWatch();
  }
  // 上方列：頁面頂端只顯示 kicker；頁面裡的大標題捲出畫面後，中文標題才淡入（不要同一個標題講兩次）
  let heroIO = null;
  function heroWatch() {
    if (heroIO) { heroIO.disconnect(); heroIO = null; }
    const top = $('#dc-view .dc-page > .dc-top'), hero = $('#dc-view .dc-hero');
    if (!top) return;
    if (!hero) { top.classList.remove('t-hide'); return; }
    top.classList.add('t-hide');
    const root = hero.closest('.dc-scroll');
    if (!root || typeof IntersectionObserver !== 'function') return;
    heroIO = new IntersectionObserver((es) => es.forEach((e) => top.classList.toggle('t-hide', e.isIntersecting)), { root, threshold: 0, rootMargin: '-6px 0px 0px 0px' });
    heroIO.observe(hero);
  }
  DC.render = () => render(false);
  DC.keepScroll = function (fn) {
    const sc = $$('.dc-scroll').map((el) => el.scrollTop);
    fn();
    $$('.dc-scroll').forEach((el, i) => { if (sc[i] != null) el.scrollTop = sc[i]; });
  };

  // ---------- 抽屜 ----------
  DC.sheet = function (html, cls) {
    const sh = $('#dc-sheet');
    sh.innerHTML = '<div class="dc-dim" data-a="sheet-close"></div><div class="dc-scard ' + (cls || '') + '" role="dialog" aria-modal="true">' + html + '</div>';
    sh.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => sh.classList.add('in')));
    document.dispatchEvent(new CustomEvent('dc:sheetopen'));
  };
  DC.closeSheet = function (now) {
    const sh = $('#dc-sheet');
    if (!sh || sh.hidden) return;
    sh.classList.remove('in');
    const done = () => { sh.hidden = true; sh.innerHTML = ''; };
    if (now || DC.reduced()) done(); else setTimeout(done, 300);
    document.dispatchEvent(new CustomEvent('dc:sheetclose'));
  };
  A['sheet-close'] = () => DC.closeSheet();
  const sheetHead = (kicker, title) => '<div class="dc-shead"><div><small>' + kicker + '</small><b>' + title + '</b></div><button type="button" class="dc-x" data-a="sheet-close" aria-label="關閉">' + I('close') + '</button></div>';
  DC.sheetHead = sheetHead;

  // ---------- 設定 ----------
  function settingsHtml() {
    const P = DC.prefs, now = DC.snd.now();
    const tg = (k, label, sub) => '<button type="button" class="dc-switch" role="switch" aria-checked="' + !!P[k] + '" data-a="pref" data-k="' + k + '"><span><b>' + label + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><i aria-hidden="true"></i></button>';
    let h = sheetHead('SOUND & DISPLAY', '聲音與顯示') + '<div class="dc-sbody dc-scroll">';
    h += '<div class="dc-sec">配樂 SCORE</div>' + tg('music', '配樂', 'Web Audio 合成的鋼琴與弦樂；有人發言時自動降低') +
      '<label class="dc-range"><span>音量</span><span class="dc-range-in"><input type="range" min="0" max="100" value="' + Math.round(P.vol * 100) + '" data-in="vol" aria-label="配樂音量"></span><em class="mono">' + Math.round(P.vol * 100) + '</em></label>' +
      '<div class="dc-tracks" role="radiogroup" aria-label="曲目"><div class="trk"><button type="button" role="radio" aria-checked="' + (P.track === 'auto') + '" data-a="track" data-v="auto"><span class="mono">··</span><span class="trk-t"><b>跟隨場景</b><em>現在：' + esc(now.name) + '</em></span></button></div>' +
      DC.snd.TRACKS.map((t, i) => '<div class="trk"><button type="button" role="radio" aria-checked="' + (P.track === t.id) + '" data-a="track" data-v="' + t.id + '"><span class="mono">' + DC.pad(i + 1) + '</span><span class="trk-t"><b>' + esc(t.name) + '</b><em>' + esc(t.zh) + ' · ' + esc(t.style) + '</em></span></button><button type="button" class="trk-cp" data-a="track-copy" data-v="' + t.id + '" aria-label="複製「' + esc(t.name) + '」的生成提示詞">' + I('copy') + '</button></div>').join('') + '</div>' +
      '<p class="dc-hint">' + I('info') + '右邊的按鈕會複製這首曲子的英文生成提示詞，可以貼到音樂生成工具做出正式版配樂。</p>';
    h += tg('chime', '計時鐘聲', '剩 30 秒與時間到時，柔和的鐘聲') + tg('mute', '全部靜音', '配樂、鐘聲、朗讀都不出聲');
    h += '<div class="dc-sec">朗讀與字幕 VOICE</div>' + tg('tts', '朗讀發言', '角色有自己的聲音就用，沒有就用瀏覽器的聲音') + tg('subs', '舞台字幕', '在舞台下方顯示正在說的那一句');
    h += '<div class="dc-sec">畫面 DISPLAY</div><div class="dc-seg3" role="radiogroup" aria-label="減少動態">' + [['auto', '跟隨系統'], ['reduce', '減少動態'], ['full', '完整動態']].map((x) => '<button type="button" role="radio" aria-checked="' + (P.motion === x[0]) + '" data-a="pmotion" data-v="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
      tg('d3', '立體議事廳', '用 3D 呈現辯論場、評審席與裁決；跑不動的裝置會自動換回平面舞台') + tg('textOnly', '純文字模式', '關掉舞台與動畫，只留文字與計時');
    h += '<div class="dc-sec">速度 PACE</div><div class="dc-seg3" role="radiogroup" aria-label="播放速度">' + [[1, '1×'], [1.5, '1.5×'], [2, '2×']].map((x) => '<button type="button" role="radio" aria-checked="' + (R.E.speed === x[0]) + '" data-a="pace" data-v="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>';
    h += '<div class="dc-sec">AI</div><div class="dc-ailine">' + (DC.ai.mode === 'ai' ? '<span><b>已連上 AI</b><small>' + esc(DC.ai.model || DC.ai.provider) + '・每段發言、準備稿、評審都由 AI 生成</small></span>' : '<span><b>示範模式</b><small>' + (DC.ai.offline ? '沒有連上 WARMTH，' : '還沒設定 AI，') + '用示範辯論與規則評分走完整流程</small></span>') + '<button type="button" class="dc-btn sm" data-a="goai">' + (DC.ai.mode === 'ai' ? '管理' : '去設定') + '</button></div>';
    return h + '</div>';
  }
  A.settings = () => { DC.sheet(settingsHtml(), 'dc-settings'); };
  function repaintSettings() { const b = $('.dc-settings .dc-sbody'); const y = b ? b.scrollTop : 0; const c = $('.dc-settings'); if (!c) return; c.innerHTML = settingsHtml(); const b2 = $('.dc-settings .dc-sbody'); if (b2) b2.scrollTop = y; }
  A.pref = (el) => { const k = el.dataset.k; DC.setPref(k, !DC.prefs[k]); if (k === 'tts' && DC.S) { DC.S.rules.tts = DC.prefs.tts; DC.saveS(); } repaintSettings(); if (k === 'textOnly' || k === 'subs' || k === 'd3') DC.render(); };
  A.track = (el) => { DC.setPref('track', el.dataset.v); repaintSettings(); };
  A.pmotion = (el) => { DC.setPref('motion', el.dataset.v); repaintSettings(); DC.toast(el.dataset.v === 'reduce' ? '已減少動態：人物、字幕與轉場都不再動' : el.dataset.v === 'full' ? '已開啟完整動態' : '跟隨系統的「減少動態」設定'); };
  A.pace = (el) => { R.setSpeed(+el.dataset.v); repaintSettings(); };
  A['track-copy'] = (el) => {
    const t = DC.snd.TRACKS.filter((x) => x.id === el.dataset.v)[0];
    if (!t) return;
    DC.copyText(t.name + ' — ' + t.zh + '\n' + t.prompt, () => DC.toast('已複製「' + t.name + '」的生成提示詞'));
  };
  // 複製文字：先用剪貼簿 API，不行就用隱藏的 textarea
  DC.copyText = function (text, done) {
    const fb = () => { const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;top:0'; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } ta.remove(); if (ok) done(); else DC.toast('這個瀏覽器不能直接複製'); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done, fb); return; } } catch (e) { /* 改用備援 */ }
    fb();
  };
  A.goai = () => { DC.closeSheet(true); if (DC.live) DC.W.go('AI.html'); else DC.toast('請從 WARMTH 裡打開，才能設定 AI'); };
  A.home = () => DC.go('lobby');
  A.exit = () => { DC.saveNow(); if (DC.W && DC.W.back) DC.W.back(); };
  A.go = (el) => DC.go(el.dataset.v);

  // ---------- 示範模式提示 ----------
  DC.demoNote = function (compact) {
    if (DC.ai.mode === 'ai') return '';
    return '<div class="dc-demo' + (compact ? ' sm' : '') + '" role="note"><span class="dc-demo-dot" aria-hidden="true"></span><span><b>示範模式：還沒設定 AI</b>' + (compact ? '' : '<small>' + (DC.ai.offline ? '沒有連上 WARMTH。' : '') + '上面兩場示範辯題都可以完整走一遍：入座、準備、計時、質詢、評審與存檔都是真的；評審用規則評分。設定 AI 後，題庫 500 題都能開辯。</small>') + '</span><button type="button" data-a="goai">去設定</button></div>';
  };

  // ---------- 大廳 ----------
  const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
  V.lobby = {
    scene: () => 'lobby',
    html() {
      const d = new Date(), daily = DC.topics.daily(d), S = DC.S, idx = DC.store.index();
      let h = DC.top({ act: 'exit', back: '圓桌會議', right: '<button type="button" class="dc-ic" data-a="mute" aria-label="' + (DC.prefs.mute ? '取消靜音' : '靜音') + '">' + I(DC.prefs.mute ? 'mute' : 'sound') + '</button>' });
      h += '<main class="dc-scroll lob">';
      h += '<div class="lob-arch" aria-hidden="true"><svg viewBox="0 0 200 260"><path d="M20 260V100a80 80 0 0 1 160 0v160"/><path d="M44 260V104a56 56 0 0 1 112 0v156"/><path d="M100 48v212M44 150h112M44 200h112"/><circle cx="100" cy="100" r="9"/></svg></div>';
      h += '<div class="lob-mast"><small>THE WARMTH SOCIETY · EST. MMXXVI</small><h1><span>Debate</span><span>Club.</span></h1><p><b>辯論社</b>讓不同的觀點，在規則裡相遇。</p></div>';
      h += '<div class="dc-rule" aria-hidden="true"><i></i><em>◆</em><i></i></div>';
      // 示範模式：主卡直接放能完整辯一場的示範辯題，今日辯題縮成下方一行
      const demo = DC.ai.mode !== 'ai', main = demo ? DC.topics.get(DC.Demo.MOTION) : daily;
      if (main) {
        h += '<section class="lob-today"><div class="lob-tdh"><span class="mono">' + (demo ? 'DEMO MOTION · 示範辯題' : 'TODAY’S MOTION · No.' + DC.pad(main.no, 3)) + '</span><span class="mono">' + DC.pad(d.getMonth() + 1) + '.' + DC.pad(d.getDate()) + ' ' + DC.WEEK[d.getDay()] + '</span></div>' +
          '<article class="dc-paper slip"><small class="slip-k">MOTION No.' + DC.pad(main.no, 3) + ' · ' + esc(main.catZh) + '</small><h2>' + DC.tw(main.title) + '</h2>' +
          '<div class="slip-sides">' + DC.sideTag('aff', main.affShort) + DC.sideTag('neg', main.negShort) + '</div>' +
          '<div class="slip-foot"><span>' + DC.diffDots(main.difficulty) + '約 ' + main.mins + ' 分 · 建議 ' + main.players[0] + '–' + main.players[main.players.length - 1] + ' 人</span>' +
          '<button type="button" class="dc-star" data-a="fav" data-id="' + main.id + '" aria-pressed="' + DC.store.isFav(main.id) + '" aria-label="收藏這題">' + I('star') + '</button></div>' +
          '<button type="button" class="slip-go" data-a="start-motion" data-id="' + main.id + '">' + (demo ? '開始示範辯論' : '以此開辯') + I('next') + '</button></article>' +
          (demo ? DC.Demo.MOTIONS.filter((id) => id !== main.id).map((id) => { const m2 = DC.topics.get(id); return m2 ? '<button type="button" class="lob-daily alt" data-a="start-motion" data-id="' + id + '"><span class="mono">DEMO</span><span class="lob-daily-t"><b>另一場示範：' + esc(m2.title) + '</b><small>寫好的示範辯論，可以直接開辯</small></span>' + I('next') + '</button>' : ''; }).join('') : '') +
          (demo && daily && daily.id !== main.id ? '<button type="button" class="lob-daily" data-a="motion" data-id="' + daily.id + '"><span class="mono">TODAY</span><span class="lob-daily-t"><b>今日辯題：' + esc(daily.title) + '</b><small>設定 AI 後就能開辯</small></span>' + I('lock') + '</button>' : '') + '</section>';
      }
      if (S && S.stage !== 'archived') {
        const st = { setup: '建立中', prep: '準備室', chamber: '辯論進行中', judge: '評審合議中', verdict: '裁決已公布' }[S.stage] || '';
        const seg = S.stage === 'chamber' && S.plan[S.cursor] ? ' · ' + S.plan[S.cursor].label + ' ' + (S.cursor + 1) + '/' + S.plan.length : '';
        h += '<button type="button" class="lob-cont" data-a="continue"><span class="mono">CONTINUE · ' + (S.no ? 'VOL. ' + DC.pad(S.no, 3) : 'DRAFT') + '</span><b>' + esc(S.motion.title) + '</b><em>' + st + seg + '</em>' + I('next') + '</button>';
      }
      const items = [
        ['create', '開新辯論', 'NEW SESSION', '選題、入座、定規則'],
        ['library', '題庫', 'MOTION LIBRARY', DC.topics.count() + ' 題 · 20 類'],
        ['archives', '檔案館', 'THE ARCHIVES', idx.length ? idx.length + ' 冊' : '還沒有收藏'],
        ['profile', '能力中心', 'THE THINKER', '練習紀錄與方向'],
      ];
      h += '<nav class="lob-index" aria-label="目錄"><div class="lob-ih"><span>INDEX</span><span>目錄</span></div>' + items.map((x, i) =>
        '<button type="button" class="lob-row" data-a="' + (x[0] === 'create' ? 'new' : 'go') + '" data-v="' + x[0] + '"><span class="lob-n">' + ROMAN[i] + '</span><span class="lob-t"><b>' + x[1] + '</b><small>' + x[2] + '</small></span><em>' + esc(x[3]) + '</em>' + I('next') + '</button>').join('') + '</nav>';
      h += DC.demoNote();
      const t = DC.snd.now();
      h += '<footer class="lob-foot"><button type="button" class="lob-np" data-a="settings"><span class="lob-eq' + (DC.prefs.music && !DC.prefs.mute ? ' on' : '') + '" aria-hidden="true"><i></i><i></i><i></i></span><span><small>NOW PLAYING</small><b>' + esc(t.name) + '</b></span></button><span class="mono">DC · MMXXVI</span></footer>';
      return h + '</main>';
    },
  };
  A.mute = () => { DC.setPref('mute', !DC.prefs.mute); DC.render(); };
  A.fav = (el) => { const on = DC.store.toggleFav(el.dataset.id); el.setAttribute('aria-pressed', on); DC.toast(on ? '已收藏到題庫的「收藏」' : '已取消收藏'); };
  A.continue = () => {
    const S = DC.S;
    if (!S) return;
    DC.go({ setup: 'create', prep: 'prep', chamber: 'chamber', judge: 'judge', verdict: 'verdict' }[S.stage] || 'lobby');
  };

  // ---------- 開新辯論 ----------
  // 在畫面裡問「確定嗎」（不用瀏覽器的 confirm）
  let askFn = null;
  DC.ask = function (kicker, title, text, okLabel, fn, bad) {
    askFn = fn;
    DC.sheet(sheetHead(kicker, title) + '<div class="dc-sbody"><p class="dc-p">' + text + '</p><div class="dc-row2"><button type="button" class="dc-btn" data-a="sheet-close">先不要</button><button type="button" class="dc-btn ' + (bad ? 'bad' : 'p') + '" data-a="ask-ok">' + okLabel + '</button></div></div>');
  };
  A['ask-ok'] = () => { const f = askFn; askFn = null; DC.closeSheet(true); if (f) f(); };
  function beginWith(motion, after) {
    const go = () => { R.halt(); DC.S = R.newSession(motion); DC.S.cstep = 1; if (after) after(DC.S); DC.saveNow(); DC.go('create'); };
    if (DC.S && DC.S.stage !== 'archived' && DC.S.stage !== 'verdict' && DC.S.stage !== 'setup') {
      DC.ask('UNFINISHED SESSION', '放棄進行中的辯論？', '「' + esc(DC.S.motion.title) + '」還沒結束（' + ({ prep: '準備室', chamber: '辯論進行中', judge: '評審合議中' }[DC.S.stage] || '') + '）。開新的辯論會放棄那一場，筆記也會一起清掉。', '放棄並開新的', go, true);
      return;
    }
    go();
  }
  A.new = () => {
    if (DC.S && DC.S.stage === 'setup') { DC.go('create'); return; }
    const m = DC.ai.mode === 'ai' ? DC.topics.daily(new Date()) : DC.topics.get(DC.Demo.MOTION);
    beginWith(m);
  };
  A['start-motion'] = (el) => {
    const m = DC.topics.get(el.dataset.id);
    if (!m) return;
    if (DC.ai.mode !== 'ai' && !DC.Demo.has(m.id)) { demoSheet(m); return; }
    if (DC.S && DC.S.stage === 'setup') { DC.S.motion = m; DC.S.cstep = 1; DC.saveNow(); DC.go('create'); return; }
    beginWith(m);
  };
  function demoSheet(m) {
    const ds = DC.Demo.MOTIONS.map((id) => DC.topics.get(id)).filter(Boolean);
    DC.sheet(sheetHead('DEMO MODE', '這一題需要 AI') + '<div class="dc-sbody"><p class="dc-p">你選的是「' + esc(m.title) + '」。這一題的每段發言都要由角色即時生成，所以要先設定 AI。現在可以先用寫好的示範辯題，完整走一場：</p>' +
      ds.map((d) => '<div class="dc-paper slip mini"><small class="slip-k">DEMO MOTION · No.' + DC.pad(d.no, 3) + ' · ' + esc(DC.Demo.nick(d.id)) + '</small><h2>' + DC.tw(d.title) + '</h2><button type="button" class="slip-go" data-a="start-motion" data-id="' + d.id + '">用這題開始' + I('next') + '</button></div>').join('') +
      '<p class="dc-p">設定 AI 之後，題庫裡的 500 題（還有你自訂的辯題）都能開辯，每段發言都會由角色即時生成。</p>' +
      '<div class="dc-row2"><button type="button" class="dc-btn" data-a="goai">去設定 AI</button></div></div>');
  }
  DC.demoSheet = demoSheet;
  DC.beginWith = beginWith;

  // ---------- 題庫 ----------
  const LTABS = [['cats', '分類'], ['daily', '今日'], ['modes', '玩法'], ['favs', '收藏'], ['custom', '自訂']];
  function motionRow(m, noCat) {
    return '<li class="mrow"><button type="button" class="mrow-b" data-a="motion" data-id="' + m.id + '"><span class="mono mrow-n">' + (m.custom ? '自' : DC.pad(m.no, 3)) + '</span><span class="mrow-t"><b>' + esc(m.title) + '</b><small>' + (noCat === true ? '' : '<span>' + (m.custom ? '自訂' : esc(m.catZh)) + '</span>') + DC.diffDots(m.difficulty) + '<span>約 ' + m.mins + ' 分</span></small></span></button>' +
      '<button type="button" class="dc-star" data-a="fav" data-id="' + m.id + '" aria-pressed="' + DC.store.isFav(m.id) + '" aria-label="收藏「' + esc(m.title) + '」">' + I('star') + '</button></li>';
  }
  function slipHtml(m, opts) {
    opts = opts || {};
    return '<article class="dc-paper slip' + (opts.cls ? ' ' + opts.cls : '') + '"><small class="slip-k">' + (opts.k || (m.custom ? 'CUSTOM MOTION · 自訂辯題' : 'MOTION No.' + DC.pad(m.no, 3) + ' · ' + esc(m.catZh))) + '</small><h2>' + DC.tw(m.title) + '</h2>' +
      '<div class="slip-sides">' + DC.sideTag('aff', m.affShort) + DC.sideTag('neg', m.negShort) + '</div>' + (opts.foot || '') + '</article>';
  }
  DC.slipHtml = slipHtml;
  V.library = {
    scene: () => 'library',
    html() {
      const U = DC.ui, tab = U.libTab || 'cats';
      let h = DC.top({ back: '大廳', kicker: 'MOTION LIBRARY', title: '題庫' });
      h += '<div class="lib-head"><h1 class="dc-display dc-hero">Motion <i>Library</i></h1><p><span class="mono">' + DC.topics.count() + '</span> 道辯題 · 20 個分類 · 數位圖書館</p>' +
        '<label class="lib-search">' + I('search') + '<input type="search" data-in="q" value="' + esc(U.q || '') + '" placeholder="搜尋辯題、編號或劇本名" aria-label="搜尋辯題" enterkeyhint="search"></label>' +
        '<div class="dc-tabs" role="tablist">' + LTABS.map((t) => '<button type="button" role="tab" aria-selected="' + (tab === t[0] && !U.q) + '" data-a="libtab" data-v="' + t[0] + '">' + t[1] + '</button>').join('') + '</div></div>';
      h += '<main class="dc-scroll lib-body" id="lib-body">' + libBody() + '</main>';
      return h;
    },
  };
  function libBody() {
    const U = DC.ui;
    if (U.q) {
      const res = DC.topics.search(U.q);
      return '<p class="lib-count mono">' + res.length + ' RESULTS · 「' + esc(U.q) + '」</p>' + (res.length ? '<ul class="mlist">' + res.slice(0, 80).map(motionRow).join('') + '</ul>' + (res.length > 80 ? '<p class="dc-empty">只顯示前 80 筆，換個關鍵字縮小範圍。</p>' : '') : '<p class="dc-empty">找不到相關的辯題。可以到「自訂」寫一題自己的。</p>');
    }
    const tab = U.libTab || 'cats';
    if (tab === 'cats') {
      return '<div class="cab" role="list">' + DC.topics.cats().map((c) =>
        '<button type="button" class="drawer" role="listitem" data-a="cat" data-v="' + c.id + '" aria-label="' + esc(c.no + ' ' + c.zh + '，' + DC.topics.byCat(c.id).length + ' 題') + '"><span class="dr-no mono">No.' + c.no + '</span><span class="dr-label"><b>' + esc(c.zh) + '</b><small>' + esc(c.en) + '</small></span><span class="dr-pull" aria-hidden="true"></span><span class="dr-foot">' + DC.diffDots(c.diff) + '<span class="mono">' + DC.topics.byCat(c.id).length + '</span></span></button>').join('') + '</div>';
    }
    if (tab === 'daily') {
      const out = [];
      for (let i = 0; i < 7; i++) { const d = new Date(); d.setDate(d.getDate() - i); out.push([d, DC.topics.daily(d)]); }
      const t = out[0][1];
      return '<section class="lib-sec"><div class="lib-secT"><span class="mono">TODAY · ' + DC.dateStr(Date.now()) + '</span></div>' + slipHtml(t, { foot: '<div class="slip-foot"><span>' + DC.diffDots(t.difficulty) + '約 ' + t.mins + ' 分</span><button type="button" class="dc-star" data-a="fav" data-id="' + t.id + '" aria-pressed="' + DC.store.isFav(t.id) + '" aria-label="收藏">' + I('star') + '</button></div><button type="button" class="slip-go" data-a="start-motion" data-id="' + t.id + '">以此開辯' + I('next') + '</button>' }) + '</section>' +
        '<section class="lib-sec"><div class="lib-secT"><span>過去六天</span><span class="mono">PAST SIX DAYS</span></div><ul class="mlist dated">' + out.slice(1).map((x) => '<li class="mdate mono">' + DC.pad(x[0].getMonth() + 1) + '.' + DC.pad(x[0].getDate()) + ' ' + DC.WEEK[x[0].getDay()] + '</li>' + motionRow(x[1])).join('') + '</ul></section>';
    }
    if (tab === 'modes') {
      const r = U.absurd ? DC.topics.get(U.absurd) : null;
      const night = (U.night || []).map((id) => DC.topics.get(id)).filter(Boolean);
      let h = '<section class="mode"><div class="mode-h"><span class="mono">01</span><div><b>今日辯題</b><small>DAILY MOTION</small></div></div><p>每天固定一題，同一天打開都是同一題。</p><button type="button" class="dc-link" data-a="libtab" data-v="daily">看今日辯題' + I('next') + '</button></section>';
      h += '<section class="mode"><div class="mode-h"><span class="mono">02</span><div><b>無厘頭大會</b><small>THE ABSURD ASSEMBLY</small></div></div><p>從「荒謬日常」與「奇怪的生活習慣」裡隨機抽一題，越認真越好笑。</p>' +
        (r ? slipHtml(r, { cls: 'mini', foot: '<button type="button" class="slip-go" data-a="start-motion" data-id="' + r.id + '">以此開辯' + I('next') + '</button>' }) : '') +
        '<button type="button" class="dc-btn" data-a="absurd">' + I('dice') + (r ? '再抽一題' : '抽一題') + '</button></section>';
      h += '<section class="mode night"><div class="mode-h"><span class="mono">03</span><div><b>深夜哲學館</b><small>MIDNIGHT PHILOSOPHY HALL</small></div></div><p>只收「心理與人性」「哲學與人生」「道德困境」，適合安靜的夜晚慢慢想。</p>' +
        (night.length ? '<ul class="mlist">' + night.map(motionRow).join('') + '</ul>' : '') + '<button type="button" class="dc-btn" data-a="night">' + I('moon') + (night.length ? '換一批' : '打開哲學館') + '</button></section>';
      h += '<section class="mode"><div class="mode-h"><span class="mono">04</span><div><b>反轉辯論</b><small>THE REVERSAL</small></div></div><p>正式賽制進行到中場，主持人宣布雙方交換立場：剛剛還在攻擊的論點，現在要為它辯護。在建立辯論的第一步打開「反轉辯論」即可。</p>' +
        (DC.ai.mode !== 'ai' ? '<p class="dc-hint">' + I('lock') + '示範模式只有固定腳本，反轉辯論需要先設定 AI。</p>' : '<button type="button" class="dc-btn" data-a="reverse-new">' + I('flip') + '開一場反轉辯論</button>') + '</section>';
      return h;
    }
    if (tab === 'favs') {
      const f = DC.store.favs().map((id) => DC.topics.get(id)).filter(Boolean);
      return f.length ? '<ul class="mlist">' + f.map(motionRow).join('') + '</ul>' : '<div class="dc-empty"><p>還沒有收藏的辯題。</p><p>在辯題旁邊點 ☆ 就會收進這裡。</p></div>';
    }
    if (tab === 'custom') {
      const cu = DC.store.custom();
      let h = '<form class="cform" data-form="custom"><div class="lib-secT"><span>寫一題自己的</span><span class="mono">CUSTOM MOTION</span></div>' +
        '<label class="dc-fld"><span>辯題</span><input type="text" maxlength="60" name="title" placeholder="例如：雨天比晴天更適合散步嗎？" required></label>' +
        '<div class="cform-2"><label class="dc-fld aff"><span>' + DC.mark('aff') + '正方立場</span><input type="text" maxlength="24" name="aff" placeholder="支持"></label><label class="dc-fld neg"><span>' + DC.mark('neg') + '反方立場</span><input type="text" maxlength="24" name="neg" placeholder="反對"></label></div>' +
        '<button type="submit" class="dc-btn p">' + I('plus') + '加入題庫</button></form>';
      h += cu.length ? '<ul class="mlist">' + cu.map((c) => DC.topics.norm(c)).map((m) => motionRow(m).replace('</li>', '<button type="button" class="dc-ic sm" data-a="cdel" data-id="' + m.id + '" aria-label="刪除自訂辯題">' + I('trash') + '</button></li>')).join('') + '</ul>' : '<p class="dc-empty">還沒有自訂辯題。</p>';
      return h;
    }
    return '';
  }
  function paintLib() { const b = $('#lib-body'); if (b) b.innerHTML = libBody(); $$('[data-a="libtab"]').forEach((x) => x.setAttribute('aria-selected', x.dataset.v === DC.ui.libTab && !DC.ui.q)); }
  A.libtab = (el) => { DC.ui.libTab = el.dataset.v; DC.ui.q = ''; const q = $('[data-in="q"]'); if (q) q.value = ''; if (DC.ui.view !== 'library') DC.go('library'); else paintLib(); const b = $('#lib-body'); if (b) b.scrollTop = 0; DC.store.write(KEY.ui, DC.ui); };
  A.cat = (el) => DC.go('category', { cat: el.dataset.v });
  A.absurd = () => { DC.ui.absurd = DC.topics.random(['absurd', 'habits']).id; DC.keepScroll(paintLib); };
  A.night = () => {
    const pool = ['nature', 'philosophy', 'moral'].reduce((a, c) => a.concat(DC.topics.byCat(c)), []);
    const pick = []; while (pick.length < 6 && pool.length) pick.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0].id);
    DC.ui.night = pick; DC.keepScroll(paintLib);
  };
  A['reverse-new'] = () => beginWith(DC.topics.daily(new Date()), (s) => { s.reverse = true; setTimeout(() => DC.toast('已開啟反轉辯論：可以換一題，或直接下一步'), 350); });
  A.cdel = (el) => { DC.store.saveCustom(DC.store.custom().filter((x) => x.id !== el.dataset.id)); DC.keepScroll(paintLib); DC.toast('已刪除'); };
  A.motion = (el) => {
    const m = DC.topics.get(el.dataset.id);
    if (!m) return;
    DC.sheet('<div class="msheet">' + sheetHead(m.custom ? 'CUSTOM MOTION' : 'MOTION No.' + DC.pad(m.no, 3) + ' · ' + esc(m.catEn), esc(m.catZh)) +
      '<div class="dc-sbody"><h2 class="ms-title">' + DC.tw(m.title) + '</h2>' +
      '<dl class="ms-sides"><div class="aff"><dt>' + DC.mark('aff') + '正方 AFFIRMATIVE</dt><dd>' + esc(m.aff) + '</dd></div><div class="neg"><dt>' + DC.mark('neg') + '反方 NEGATIVE</dt><dd>' + esc(m.neg) + '</dd></div></dl>' +
      '<p class="ms-meta">' + DC.diffDots(m.difficulty) + '約 ' + m.mins + ' 分 · 建議 ' + m.players[0] + '–' + m.players[m.players.length - 1] + ' 人' + (m.scenario ? ' · 劇本《' + esc(m.scenario) + '》' : '') + '</p>' +
      (m.roles && m.roles.length ? '<p class="ms-meta">推薦身份：' + esc(m.roles.join('、')) + '</p>' : '') +
      '<div class="dc-row2"><button type="button" class="dc-btn" data-a="fav-s" data-id="' + m.id + '" aria-pressed="' + DC.store.isFav(m.id) + '">' + I('star') + (DC.store.isFav(m.id) ? '已收藏' : '收藏') + '</button><button type="button" class="dc-btn p" data-a="start-motion" data-id="' + m.id + '">' + (DC.ai.mode !== 'ai' && !DC.Demo.has(m.id) ? I('lock') + '以此開辯' : '以此開辯' + I('next')) + '</button></div>' + (DC.ai.mode !== 'ai' && !DC.Demo.has(m.id) ? '<p class="ms-lock">示範模式：這一題要設定 AI 後才能開辯</p>' : '') + '</div></div>', 'paper');
  };
  A['fav-s'] = (el) => { const on = DC.store.toggleFav(el.dataset.id); el.setAttribute('aria-pressed', on); el.innerHTML = I('star') + (on ? '已收藏' : '收藏'); const row = $('#lib-body [data-a="fav"][data-id="' + el.dataset.id + '"]'); if (row) row.setAttribute('aria-pressed', on); };

  V.category = {
    scene: () => 'library',
    html() {
      const c = DC.topics.cats().filter((x) => x.id === DC.ui.cat)[0] || DC.topics.cats()[0];
      const list = DC.topics.byCat(c.id);
      let h = DC.top({ back: '題庫', act: 'tolib', kicker: 'No.' + c.no + ' · ' + esc(c.en), title: esc(c.zh) });
      h += '<main class="dc-scroll"><header class="cat-head"><span class="cat-no mono">' + c.no + '</span><div><small>' + esc(c.en) + '</small><h1 class="dc-hero">' + esc(c.zh) + '</h1><p>' + esc(c.note) + '</p><p class="cat-meta">' + DC.diffDots(c.diff) + '<span>建議 ' + c.players[0] + '–' + c.players[c.players.length - 1] + ' 人 · 約 ' + c.mins + ' 分 · <span class="mono">' + list.length + '</span> 題</span></p></div></header>';
      h += '<ul class="mlist">' + list.map((m) => motionRow(m, true)).join('') + '</ul></main>';
      return h;
    },
  };
  A.tolib = () => DC.go('library');

  // ---------- 建立辯論 ----------
  const CSTEPS = [['01', '議題'], ['02', '賽制'], ['03', '入座'], ['04', '規則']];
  // 小節標題：同一套編號（02.1、02.2…）
  const crH = (no, title, en) => '<div class="cr-h"><span class="mono">' + no + '</span><div><b>' + title + '</b><small>' + en + '</small></div></div>';
  const ROLES = [
    ['audience', '觀眾', 'AUDIENCE', '旁聽、收藏論點、申請質詢'],
    ['host', '主持人', 'MODERATOR', '控制議程、提醒時間、延長發言'],
    ['judge', '評審', 'ADJUDICATOR', '每段打分、寫評語，賽後並列報告'],
    ['recorder', '記錄員', 'RECORDER', '標記重點、把一句話整理成論點'],
    ['coach_aff', '正方教練', 'AFF. COACH', '修改正方準備稿、模擬質詢'],
    ['coach_neg', '反方教練', 'NEG. COACH', '修改反方準備稿、模擬質詢'],
  ];
  V.create = {
    scene: () => 'create',
    html() {
      const s = DC.S;
      if (!s) return '<p class="dc-empty">沒有正在建立的辯論。</p>';
      let h = DC.top({ back: '大廳', kicker: 'NEW SESSION · VOL. ' + DC.pad(DC.store.peekNo(), 3), title: '建立辯論' });
      h += '<ol class="cr-steps">' + CSTEPS.map((x, i) => '<li><button type="button" data-a="cstep" data-v="' + (i + 1) + '" aria-current="' + (s.cstep === i + 1 ? 'step' : 'false') + '"' + (i + 1 > maxStep(s) ? ' disabled' : '') + '><span class="mono">' + x[0] + '</span>' + x[1] + '</button></li>').join('') + '</ol>';
      h += '<main class="dc-scroll cr-body" id="cr-body">' + crBody(s) + '</main>';
      h += '<footer class="cr-foot">' + (s.cstep > 1 ? '<button type="button" class="dc-btn" data-a="cstep" data-v="' + (s.cstep - 1) + '">上一步</button>' : '<span></span>') +
        (s.cstep < 4 ? '<button type="button" class="dc-btn p" data-a="cnext">下一步' + I('next') + '</button>' : '<button type="button" class="dc-btn p" data-a="to-prep">進入準備室' + I('next') + '</button>') + '</footer>';
      return h;
    },
  };
  function maxStep(s) { return s.cstep >= 3 && seatsFull(s) ? 4 : Math.max(s.cstep, s.cstepMax || 1); }
  function seatsFull(s) { return R.debaterKeys(s).every((k) => s.seats[k]); }
  function crBody(s) {
    if (s.cstep === 1) {
      const demo = DC.ai.mode !== 'ai';
      let h = '<section class="cr-sec">' + crH('01.1', '這一場要辯什麼？', 'THE MOTION') + slipHtml(s.motion, { k: s.motion.custom ? 'CUSTOM MOTION · 自訂辯題' : 'MOTION No.' + DC.pad(s.motion.no, 3) + ' · ' + esc(s.motion.catZh) });
      h += demo ? '<div class="dc-seg3 demo-pick" role="radiogroup" aria-label="示範辯題">' + DC.Demo.MOTIONS.map((id) => '<button type="button" role="radio" aria-checked="' + (s.motion.id === id) + '" data-a="demo-pick" data-id="' + id + '">' + esc(DC.Demo.nick(id)) + '</button>').join('') + '</div><p class="dc-hint">' + I('lock') + '示範模式有 ' + DC.Demo.MOTIONS.length + ' 場寫好的示範辯論；設定 AI 後，題庫 500 題與自訂辯題都能開辯。</p>' : '<div class="dc-row2"><button type="button" class="dc-btn" data-a="pick-lib">' + I('book') + '從題庫換一題</button><button type="button" class="dc-btn" data-a="pick-rand">' + I('dice') + '隨機一題</button></div>';
      h += '</section><section class="cr-sec"><button type="button" class="dc-switch" role="switch" aria-checked="' + !!s.reverse + '" data-a="reverse"' + (demo ? ' disabled' : '') + '><span><b>反轉辯論</b><small>' + (demo ? '需要 AI：示範腳本沒有反轉版本' : '中場後雙方交換立場，考驗臨場應變') + '</small></span><i aria-hidden="true"></i></button></section>';
      h += '<section class="cr-sec">' + crH('01.2', '開場前，你傾向哪一方？', 'PRE-DEBATE STANCE · 只給你自己看') + '<div class="dc-chips" role="radiogroup" aria-label="賽前立場">' +
        [['aff', '正方'], ['neg', '反方'], ['undecided', '還沒想好']].map((x) => '<button type="button" role="radio" class="dc-chip ' + x[0] + '" aria-checked="' + (s.preVote === x[0]) + '" data-a="prevote" data-v="' + x[0] + '">' + (x[0] !== 'undecided' ? DC.mark(x[0]) : '') + x[1] + '</button>').join('') + '</div><p class="dc-hint">賽後會再問一次，看看這場辯論有沒有改變你的想法。</p></section>';
      return h;
    }
    if (s.cstep === 2) {
      const F = [['1v1', '一對一', 'ONE ON ONE', [1]], ['2v2', '二對二', 'TWO A SIDE', [1, 2]], ['3v3', '三對三', 'THREE A SIDE', [1, 2, 3]]];
      let h = '<section class="cr-sec">' + crH('02.1', '人數', 'FORMAT') + '<div class="fmt" role="radiogroup" aria-label="人數">' + F.map((f) =>
        '<button type="button" role="radio" class="fmt-o" aria-checked="' + (s.format === f[0]) + '" data-a="format" data-v="' + f[0] + '"><svg viewBox="0 0 96 54" aria-hidden="true"><circle cx="48" cy="9" r="4" class="h"/>' + f[3].map((n, i) => '<rect x="10" y="' + (18 + i * 11) + '" width="16" height="7" rx="2" class="a"/><rect x="70" y="' + (18 + i * 11) + '" width="16" height="7" rx="2" class="n"/>').join('') + '<path d="M40 44h16l-3 8h-10z" class="p"/></svg><b class="mono">' + f[0] + '</b><span>' + f[1] + '</span></button>').join('') + '</div></section>';
      const plan = R.buildPlan(s);
      h += '<section class="cr-sec">' + crH('02.2', '賽制', 'ORDER OF PROCEEDINGS') + '<div class="dc-seg3" role="radiogroup" aria-label="賽制">' + [['formal', '正式賽制'], ['brief', '精簡賽制']].map((x) => '<button type="button" role="radio" aria-checked="' + (s.style === x[0]) + '" data-a="style" data-v="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
        '<ol class="order">' + plan.map((p, i) => '<li class="' + (p.side || 'host') + '"><span class="mono">' + DC.pad(i + 1) + '</span><b>' + p.label + '</b><em class="mono">' + mmss(p.t) + '</em></li>').join('') + '</ol></section>';
      const cv = DC.venueOf(s.venue);
      h += '<section class="cr-sec">' + crH('02.3', '場地', 'VENUE · ' + cv.en) + '<div class="venues" role="radiogroup" aria-label="場地">' + DC.VENUES.map((v) => '<button type="button" role="radio" class="venue v-' + v.id + '" aria-checked="' + (s.venue === v.id) + '" data-a="venue" data-v="' + v.id + '" aria-label="' + v.zh + '：' + v.note + '"><span class="venue-art" aria-hidden="true">' + DC.venueSvg(v.id, { h: 230, pod: true }) + '</span><span class="venue-t"><b>' + v.zh + '</b><small>' + v.note + '</small></span></button>').join('') + '</div></section>';
      return h;
    }
    if (s.cstep === 3) return seatHtml(s);
    // 規則
    const T = s.rules.t, us = R.userSeat(s);
    const row = (k, label, sub) => '<div class="rule"><span><b>' + label + '</b><small>' + sub + '</small></span><div class="stepper"><button type="button" data-a="tstep" data-k="' + k + '" data-d="-30" aria-label="' + label + '減少 30 秒">−</button><em class="mono">' + mmss(T[k]) + '</em><button type="button" data-a="tstep" data-k="' + k + '" data-d="30" aria-label="' + label + '增加 30 秒">+</button></div></div>';
    let h = '<section class="cr-sec">' + crH('04.1', '時間', 'TIMING') + row('prep', '準備', 'PREPARATION') + row('const', '立論', 'CONSTRUCTIVE') + (s.style === 'formal' ? row('cx', '質詢', 'CROSS-EXAMINATION') : '') + row('free', '自由辯論（雙方合計）', 'OPEN FLOOR') + row('close', '結辯', 'CLOSING') + '</section>';
    h += '<section class="cr-sec">' + crH('04.2', '進行方式', 'PROCEDURE') +
      '<button type="button" class="dc-switch" role="switch" aria-checked="' + !!s.rules.tts + '" data-a="rtts"><span><b>朗讀發言</b><small>用角色的聲音唸出來；朗讀時配樂自動降低</small></span><i aria-hidden="true"></i></button>' +
      '<button type="button" class="dc-switch" role="switch" aria-checked="' + (!!s.rules.auto && s.role !== 'host') + '" data-a="rauto"' + (s.role === 'host' && !us ? ' disabled' : '') + '><span><b>自動進入下一段</b><small>' + (s.role === 'host' && !us ? '你是主持人：每段結束由你決定何時進下一段' : '關掉的話，每段結束都等你按「下一段」') + '</small></span><i aria-hidden="true"></i></button>' +
      '<div class="rule"><span><b>評審人數</b><small>JUDGES</small></span><div class="dc-seg3 sm" role="radiogroup" aria-label="評審人數">' + [1, 3].map((n) => '<button type="button" role="radio" aria-checked="' + (s.rules.judges === n) + '" data-a="judges" data-v="' + n + '">' + n + ' 位</button>').join('') + '</div></div></section>';
    h += '<section class="cr-sec">' + crH('04.3', '你的身分', 'YOUR ROLE');
    if (us) h += '<p class="dc-p">你坐在' + DC.sideTag(us.slice(0, 3)) + R.roleOf(s, us).zh + '的席位：輪到你時會出現發言框與計時，你也可以編輯己方的準備稿。</p>';
    else h += '<div class="roles" role="radiogroup" aria-label="你的身分">' + ROLES.map((x) => '<button type="button" role="radio" class="role-o' + (x[0] === 'coach_aff' ? ' aff' : x[0] === 'coach_neg' ? ' neg' : '') + '" aria-checked="' + (s.role === x[0]) + '" data-a="role" data-v="' + x[0] + '"><b>' + (x[0] === 'coach_aff' ? DC.mark('aff') : x[0] === 'coach_neg' ? DC.mark('neg') : '') + x[1] + '</b><small class="mono">' + x[2] + '</small><span>' + x[3] + '</span></button>').join('') + '</div><p class="dc-hint">' + I('lock') + '教練只能改自己那一方的準備稿，看不到對方的稿；其他身分兩邊都能看，但不能改。</p>';
    h += '</section>';
    return h;
  }
  function paintCr() { const s = DC.S; DC.keepScroll(() => { $('#cr-body').innerHTML = crBody(s); }); $$('.cr-steps [data-a="cstep"]').forEach((b) => { b.setAttribute('aria-current', +b.dataset.v === s.cstep ? 'step' : 'false'); b.disabled = +b.dataset.v > maxStep(s); }); }
  A.cstep = (el) => { const s = DC.S; s.cstep = +el.dataset.v; DC.saveS(); DC.toast.clear(); DC.render(); };
  A.cnext = () => {
    const s = DC.S;
    if (s.cstep === 3 && !seatsFull(s)) { DC.toast('還有空的辯手席位：拖曳或點選角色入座，或按「自動入座」'); flashEmpty(); return; }
    s.cstep = Math.min(4, s.cstep + 1); s.cstepMax = Math.max(s.cstepMax || 1, s.cstep); DC.saveS(); DC.toast.clear(); DC.render();
  };
  A['pick-lib'] = () => { DC.go('library', { libTab: 'cats' }); setTimeout(() => DC.toast('選好辯題後按「以此開辯」就會回到這裡'), 60); };
  A['demo-pick'] = (el) => { const m = DC.topics.get(el.dataset.id); if (!m || !DC.S) return; DC.S.motion = m; DC.saveS(); paintCr(); };
  A['pick-rand'] = () => { DC.S.motion = DC.topics.random(); DC.saveS(); paintCr(); };
  A.reverse = () => { if (DC.ai.mode !== 'ai') return; DC.S.reverse = !DC.S.reverse; DC.saveS(); paintCr(); };
  A.prevote = (el) => { DC.S.preVote = el.dataset.v; DC.saveS(); paintCr(); };
  A.format = (el) => {
    const s = DC.S; s.format = el.dataset.v;
    const keep = R.debaterKeys(s);
    ['aff1', 'aff2', 'aff3', 'neg1', 'neg2', 'neg3'].forEach((k) => { if (keep.indexOf(k) < 0) s.seats[k] = null; });
    DC.saveS(); paintCr();
  };
  A.style = (el) => { DC.S.style = el.dataset.v; DC.saveS(); paintCr(); };
  A.venue = (el) => { DC.S.venue = el.dataset.v; DC.saveS(); paintCr(); };
  A.tstep = (el) => { const T = DC.S.rules.t, k = el.dataset.k; T[k] = clamp(T[k] + (+el.dataset.d), k === 'free' ? 60 : 30, k === 'prep' ? 600 : 480); DC.saveS(); paintCr(); };
  A.rtts = () => { DC.S.rules.tts = !DC.S.rules.tts; DC.setPref('tts', DC.S.rules.tts); DC.saveS(); paintCr(); };
  A.judges = (el) => { DC.S.rules.judges = +el.dataset.v; DC.saveS(); paintCr(); };
  A.role = (el) => { DC.S.role = el.dataset.v; DC.saveS(); paintCr(); };
  A.rauto = () => { if (DC.S.role === 'host' && !R.userSeat(DC.S)) return; DC.S.rules.auto = !DC.S.rules.auto; DC.saveS(); paintCr(); };
  A['to-prep'] = () => {
    const s = DC.S;
    if (!seatsFull(s)) { s.cstep = 3; DC.render(); DC.toast('還有空的辯手席位'); return; }
    if (R.userSeat(s)) s.role = 'debater';
    else if (s.role === 'debater') s.role = 'audience';
    if (s.role === 'host') s.rules.auto = false;
    if (s.role === 'judge') s.jrec = { segs: {}, pick: null, note: '' };
    if (!s.seats.host) s.seats.host = 'clerk';
    s.no = DC.store.nextNo();
    s.demo = DC.ai.mode !== 'ai';
    if (s.demo) s.reverse = false;
    R.snapshotCast(s);
    s.plan = R.buildPlan(s);
    s.stage = 'prep';
    s.prep = { aff: s.prep.aff.status === 'idle' ? s.prep.aff : s.prep.aff, neg: s.prep.neg, deadline: Date.now() + s.rules.t.prep * 1000 };
    DC.saveNow();
    DC.go('prep');
    ['aff', 'neg'].forEach((side) => { if (s.prep[side].status !== 'ready') R.genPrep(s, side); });
  };

  // ---------- Take Your Seat. ----------
  function seatName(k) { return k === 'host' ? '主持人' : (k.slice(0, 3) === 'aff' ? '正方' : '反方') + R.roleOf(DC.S, k).zh; }
  function seatCell(s, k) {
    const id = s.seats[k], p = id ? DC.person(id) : null, role = R.roleOf(s, k), side = k === 'host' ? 'host' : k.slice(0, 3);
    const sel = SEL && SEL.seat === k;
    if (!p) return '<div class="seat ' + side + ' empty' + (sel ? ' sel' : '') + '" data-seat="' + k + '" data-a="seat" role="button" tabindex="0" aria-label="' + seatName(k) + '：空位。點一位角色再點這裡，或把角色拖過來"><span class="seat-slot" aria-hidden="true">' + I('plus') + '</span><span class="seat-t"><b>' + role.short + '</b><small>' + (k === 'host' ? '主持' : role.zh.split(' · ')[1] || '') + '</small></span></div>';
    return '<div class="seat ' + side + (sel ? ' sel' : '') + '" data-seat="' + k + '" data-a="seat" role="button" tabindex="0" aria-label="' + seatName(k) + '：' + esc(p.name) + '"><span class="seat-face" data-drag="1" data-pid="' + esc(p.id) + '" data-from="' + k + '">' + DC.face(p, 36) + '</span><span class="seat-t"><b>' + esc(p.name) + '</b><small>' + role.short + (k === 'host' ? '' : ' · ' + (role.zh.split(' · ')[1] || '')) + '</small></span>' +
      (id === 'clerk' ? '' : '<button type="button" class="seat-x" data-a="seat-clear" data-seat="' + k + '" aria-label="請' + esc(p.name) + '離席">' + I('close') + '</button>') + '</div>';
  }
  let SEL = null;   // 點選入座：{pid} 或 {seat}
  function seatHtml(s) {
    const keys = R.debaterKeys(s), aff = keys.filter((k) => k[0] === 'a'), neg = keys.filter((k) => k[0] === 'n');
    const seatedOf = (pid) => Object.keys(s.seats).filter((k) => s.seats[k] === pid && (k === 'host' || keys.indexOf(k) >= 0))[0];
    const n = keys.filter((k) => s.seats[k]).length;
    let h = '<div class="tys-h"><h2 class="dc-display">Take Your <i>Seat.</i></h2><p>把角色往上拖進席位，或先點角色、再點席位。</p></div>';
    h += '<div class="hall v-' + s.venue + '" data-n="' + aff.length + '"><div class="hall-host">' + seatCell(s, 'host') + '</div>' +
      '<div class="hall-col aff"><div class="hall-ch">' + DC.mark('aff') + '<b>正方</b><small>' + esc(s.motion.affShort) + '</small></div>' + aff.map((k) => seatCell(s, k)).join('') + '</div>' +
      '<div class="hall-pod" aria-hidden="true"><svg viewBox="0 0 60 70"><path d="M8 18h44l-6 50H14z"/><path d="M4 12h52v6H4z"/><path d="M30 12V2"/></svg></div>' +
      '<div class="hall-col neg"><div class="hall-ch">' + DC.mark('neg') + '<b>反方</b><small>' + esc(s.motion.negShort) + '</small></div>' + neg.map((k) => seatCell(s, k)).join('') + '</div></div>';
    h += '<div class="tys-tools"><button type="button" class="dc-btn sm" data-a="seat-auto">' + I('wand') + '自動入座</button><button type="button" class="dc-btn sm" data-a="seat-swap">' + I('swap') + '交換正反</button><button type="button" class="dc-btn sm ghost" data-a="seat-reset">清空</button></div>';
    const pool = [DC.USER].concat(DC.cast.list).concat([DC.CLERK]);
    h += '<div class="roster"><div class="roster-h"><span>ROSTER · 角色庫</span><span class="mono">' + n + '/' + keys.length + ' 已入座</span></div><div class="roster-l" role="listbox" aria-label="角色庫：點一下選取，再點席位入座">' + pool.map((p) => {
      const at = seatedOf(p.id), on = SEL && SEL.pid === p.id;
      const st = at ? (at === 'host' ? '主持' : (at[0] === 'a' ? '正方' : '反方') + R.roleOf(s, at).short) : p.sys ? '只能主持' : p.user ? '親自上場' : '可邀請';
      return '<button type="button" class="ros' + (at ? ' seated ' + (at === 'host' ? 'host' : at.slice(0, 3)) : '') + '" role="option" aria-selected="' + !!on + '" data-a="ros" data-drag="1" data-pid="' + esc(p.id) + '">' + DC.face(p, 46) + '<b>' + esc(p.name) + '</b><small>' + st + '</small></button>';
    }).join('') + '</div>' + (SEL ? '<p class="roster-tip">' + (SEL.pid ? '已選「' + esc((DC.person(SEL.pid) || {}).name || '') + '」，點一個席位讓 TA 入座' : '已選「' + seatName(SEL.seat) + '」，點另一個席位交換') + '<span>' + (SEL.pid ? '<button type="button" data-a="ccard" data-pid="' + esc(SEL.pid) + '">' + I('info') + '介紹</button>' : '') + '<button type="button" data-a="sel-x">取消</button></span></p>' : '<p class="roster-tip dim">往上拖曳入座 · 長按角色看介紹 · 左右滑看更多</p>') + '</div>';
    h += '<p class="tys-rule">' + DC.I('lock', 'sm') + '同一位角色只能坐一個席位，不會同時代表正反兩方；把已入座的角色拖到別的席位就是交換，拖回角色庫就是離席。</p>';
    return h;
  }
  function seatAssign(seat, pid) {
    const s = DC.S;
    if (!seat || !pid) return false;
    if (seat === 'host' && pid === 'user') { DC.toast('主持人請交給角色或書記官；你可以坐辯手席'); return false; }
    if (seat !== 'host' && pid === 'clerk') { DC.toast('書記官只負責主持'); return false; }
    const keys = R.debaterKeys(s).concat(['host']);
    const from = keys.filter((k) => s.seats[k] === pid && k !== seat)[0] || null;
    const cur = s.seats[seat];
    if (from) {
      if (from === 'host' && cur === 'user') { DC.toast('你不能坐主持席'); return false; }
      s.seats[from] = cur === 'clerk' ? null : cur || null;
      if (from === 'host' && !s.seats.host) s.seats.host = 'clerk';
    }
    s.seats[seat] = pid;
    const p = DC.person(pid);
    if (from && from !== 'host' && seat !== 'host' && from[0] !== seat[0]) DC.toast((p ? p.name : '') + ' 從' + (from[0] === 'a' ? '正方' : '反方') + '移到' + (seat[0] === 'a' ? '正方' : '反方') + (cur ? '，和 ' + ((DC.person(cur) || {}).name || '') + ' 交換' : ''));
    else if (cur && from) DC.toast('已交換席位');
    DC.saveS();
    return true;
  }
  function paintSeats() { SEL = SEL || null; DC.keepScroll(() => { const b = $('#cr-body'); if (b) b.innerHTML = crBody(DC.S); }); $$('.cr-steps [data-a="cstep"]').forEach((b) => { b.disabled = +b.dataset.v > maxStep(DC.S); }); }
  function flashEmpty() { $$('.seat.empty').forEach((el) => { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }); }
  A.ros = (el) => {
    if (Date.now() - dragEnd < 350 || Date.now() - lpFired < 700) return;
    const pid = el.dataset.pid;
    if (SEL && SEL.seat) { seatAssign(SEL.seat, pid); SEL = null; }
    else SEL = SEL && SEL.pid === pid ? null : { pid };
    paintSeats();
  };
  A.seat = (el, ev) => {
    if (Date.now() - dragEnd < 350) return;
    if (ev && ev.target.closest('.seat-x')) return;
    const k = el.dataset.seat, s = DC.S;
    if (SEL && SEL.pid) { seatAssign(k, SEL.pid); SEL = null; }
    else if (SEL && SEL.seat) {
      if (SEL.seat !== k) { const pid = s.seats[SEL.seat]; if (pid) seatAssign(k, pid); }
      SEL = null;
    } else if (s.seats[k]) SEL = { seat: k };
    else { DC.toast('先點下方角色庫裡的一位角色，再點這個席位'); }
    paintSeats();
  };
  A['seat-clear'] = (el) => { const k = el.dataset.seat; DC.S.seats[k] = k === 'host' ? 'clerk' : null; SEL = null; DC.saveS(); paintSeats(); };
  A['sel-x'] = () => { SEL = null; paintSeats(); };
  A['seat-auto'] = () => {
    const s = DC.S, keys = R.debaterKeys(s);
    const used = Object.keys(s.seats).filter((k) => keys.indexOf(k) >= 0 || k === 'host').map((k) => s.seats[k]);
    const free = DC.cast.list.map((c) => c.id).filter((id) => used.indexOf(id) < 0).sort(() => Math.random() - 0.5);
    keys.forEach((k) => { if (!s.seats[k] && free.length) s.seats[k] = free.shift(); });
    if (!s.seats.host) s.seats.host = free.length ? free.shift() : 'clerk';
    if (!seatsFull(s)) DC.toast('角色不夠坐滿所有席位：可以把「你」拖進去，或改成人數較少的賽制');
    SEL = null; DC.saveS(); paintSeats();
  };
  A['seat-swap'] = () => { const s = DC.S; [1, 2, 3].forEach((n) => { const a = s.seats['aff' + n]; s.seats['aff' + n] = s.seats['neg' + n]; s.seats['neg' + n] = a; }); SEL = null; DC.saveS(); paintSeats(); DC.toast('正反方整隊交換'); };
  A['seat-reset'] = () => { const s = DC.S; ['aff1', 'aff2', 'aff3', 'neg1', 'neg2', 'neg3'].forEach((k) => { s.seats[k] = null; }); s.seats.host = 'clerk'; SEL = null; DC.saveS(); paintSeats(); };

  // ---------- 角色卡（長按角色庫裡的角色，或選取後按「介紹」） ----------
  const STY = [[/毒舌|機智|反應快|犀利/, '犀利反詰'], [/冷|精準|話少|句號/, '精準短句'], [/溫柔|沉穩|慢條斯理|完整/, '穩健說理'], [/陽光|直球|熱情|！！/, '熱情直球'], [/古風|威嚴|淡然|清冷/, '古典修辭'], [/禮貌|好奇|精準|冷靜/, '邏輯拆解'], [/幽默|冷幽默|生活化/, '幽默化解']];
  const FIELD = [[/建築|設計/, '空間與設計'], [/醫/, '醫療與生命倫理'], [/創意|廣告|行銷/, '傳播與說服'], [/學生|樂團|主唱|音樂/, '青春與流行文化'], [/神社|守護|神/, '傳統與哲思'], [/仿生|機器|維修|AI/, '科技與人性']];
  function charStats(pid) {
    let n = 0, w = 0;
    DC.store.index().forEach((x) => {
      const v = DC.store.volume(x.id);
      if (!v || !v.verdict) return;
      const k = R.debaterKeys(v).filter((key) => v.seats[key] === pid)[0];
      if (!k) return;
      n++; if (v.verdict.winner === k.slice(0, 3)) w++;
    });
    return { n, w };
  }
  let lpFired = 0;
  function charCard(pid) {
    const p = DC.person(pid), s = DC.S;
    if (!p || !s) return;
    const txt = [p.persona, p.notes, p.occupation].join(' ');
    const tags = STY.filter((x) => x[0].test(txt)).map((x) => x[1]).filter((x, i, a) => a.indexOf(x) === i).slice(0, 3);
    const field = (FIELD.filter((x) => x[0].test(p.occupation || ''))[0] || [0, p.occupation || '日常生活'])[1];
    const st = charStats(pid);
    const seats = p.sys ? ['host'] : p.user ? R.debaterKeys(s) : ['host'].concat(R.debaterKeys(s));
    let h = sheetHead(p.user ? 'YOU · 親自上場' : p.sys ? 'CLERK · 系統主持' : 'CHARACTER · 角色卡', esc(p.name)) + '<div class="dc-sbody cc">';
    h += '<div class="cc-top">' + DC.face(p, 76) + '<div><b>' + esc(p.name) + '</b><small>' + esc(p.user ? '你自己' : p.occupation || '') + '</small>' + (p.persona || p.user ? '<p>' + esc(p.user ? '坐進辯手席，輪到你時會出現發言框與計時；可以自己寫，也可以帶入代筆稿再修改。' : p.persona) + '</p>' : '') + '</div></div>';
    if (!p.user && !p.sys) {
      h += '<dl class="cc-dl"><div><dt>擅長領域</dt><dd>' + esc(field) + '</dd></div><div><dt>論證風格</dt><dd>' + (tags.length ? tags : ['見招拆招']).map((t) => '<span class="cc-tag">' + t + '</span>').join('') + '</dd></div>' +
        (p.notes ? '<div><dt>說話方式</dt><dd>' + esc(p.notes) + '</dd></div>' : '') + ((p.catch || []).length ? '<div><dt>口頭禪</dt><dd>' + p.catch.map((c) => '<span class="cc-q">「' + esc(c) + '」</span>').join('') + '</dd></div>' : '') +
        '<div><dt>語言</dt><dd>繁體中文' + (p.voice && Object.keys(p.voice).length ? '・有自己的聲音' : '・朗讀用瀏覽器的聲音') + '</dd></div>' +
        '<div><dt>辯論經驗</dt><dd>' + (st.n ? '<span class="mono">' + st.n + '</span> 場 · 勝 <span class="mono">' + st.w + '</span> 場（' + Math.round(st.w / st.n * 100) + '%）' : '還沒在檔案館留下紀錄') + '</dd></div></dl>';
    }
    h += '<div class="cc-seat"><small>入座到…</small><div class="dc-chips">' + seats.map((k) => '<button type="button" class="dc-chip ' + (k === 'host' ? '' : k.slice(0, 3)) + '" aria-checked="' + (s.seats[k] === pid) + '" data-a="cc-seat" data-pid="' + esc(pid) + '" data-seat="' + k + '">' + (k === 'host' ? '' : DC.mark(k.slice(0, 3))) + seatName(k) + '</button>').join('') + '</div></div></div>';
    DC.sheet(h, 'paper');
  }
  A.ccard = (el) => charCard(el.dataset.pid);
  A['cc-seat'] = (el) => { if (seatAssign(el.dataset.seat, el.dataset.pid)) { SEL = null; DC.closeSheet(); paintSeats(); } };
  let lpT = 0;
  document.addEventListener('pointerdown', (e) => {
    const r = e.target.closest && e.target.closest('.ros');
    if (!r || DC.ui.view !== 'create') return;
    clearTimeout(lpT);
    const x0 = e.clientX, y0 = e.clientY;
    const off = (ev) => { if (ev.type === 'pointermove' && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return; clearTimeout(lpT); document.removeEventListener('pointermove', off, true); document.removeEventListener('pointerup', off, true); document.removeEventListener('pointercancel', off, true); };
    document.addEventListener('pointermove', off, true); document.addEventListener('pointerup', off, true); document.addEventListener('pointercancel', off, true);
    lpT = setTimeout(() => { off({ type: 'x' }); if (drag && drag.on) return; drag = null; lpFired = Date.now(); charCard(r.dataset.pid); }, 520);
  }, true);
  document.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest('.ros')) e.preventDefault(); });

  // 拖曳（滑鼠與觸控都用 pointer 事件；角色庫裡左右滑是捲動，往上拖才是拖曳）
  let drag = null, dragEnd = 0;
  function rootXY(x, y) { const r = $('#dc').getBoundingClientRect(), sc = r.width / 390 || 1; return [(x - r.left) / sc, (y - r.top) / sc]; }
  document.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || DC.ui.view !== 'create' || !DC.S || DC.S.cstep !== 3) return;
    const src = e.target.closest && e.target.closest('[data-drag]');
    if (!src || e.target.closest('.seat-x')) return;
    drag = { src, pid: src.dataset.pid, from: src.dataset.from || null, x0: e.clientX, y0: e.clientY, on: false, id: e.pointerId, ghost: null, over: null };
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.on) {
      if (Math.hypot(dx, dy) < 7) return;
      if (!drag.from && Math.abs(dx) > Math.abs(dy)) { drag = null; return; }   // 左右滑＝捲動角色庫
      drag.on = true;
      const p = DC.person(drag.pid);
      const g = document.createElement('div');
      g.className = 'drag-ghost';
      g.innerHTML = DC.face(p, 52) + '<b>' + esc(p ? p.name : '') + '</b>';
      $('#dc').appendChild(g);
      drag.ghost = g;
      drag.src.classList.add('dragging');
      try { drag.src.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
    }
    e.preventDefault();
    const [x, y] = rootXY(e.clientX, e.clientY);
    drag.ghost.style.transform = 'translate(' + (x - 30) + 'px,' + (y - 34) + 'px)';
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const seat = hit && hit.closest ? hit.closest('[data-seat]') : null;
    if (drag.over !== seat) { if (drag.over) drag.over.classList.remove('over'); drag.over = seat; if (seat) seat.classList.add('over'); }
  }, { passive: false });
  function endDrag(e, cancel) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag;
    drag = null;
    if (!d.on) return;
    dragEnd = Date.now();
    if (d.ghost) d.ghost.remove();
    d.src.classList.remove('dragging');
    if (d.over) d.over.classList.remove('over');
    if (!cancel && d.over) { if (seatAssign(d.over.dataset.seat, d.pid)) { SEL = null; DC.snd.tick(); } }
    else if (!cancel && d.from && !d.over) {
      // 從席位拖到席位以外：離席
      const hit = e && document.elementFromPoint(e.clientX, e.clientY);
      if (hit && hit.closest && hit.closest('.roster')) { DC.S.seats[d.from] = d.from === 'host' ? 'clerk' : null; DC.saveS(); }
    }
    paintSeats();
  }
  document.addEventListener('pointerup', (e) => endDrag(e, false), true);
  document.addEventListener('pointercancel', (e) => endDrag(e, true), true);

  // ---------- 全域事件 ----------
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    const fn = A[b.getAttribute('data-a')];
    if (fn) { try { fn(b, e); } catch (er) { console.warn('[debate]', er); DC.toast('出了點問題：' + (er && er.message || '')); } }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { DC.closeSheet(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role="button"][data-a]')) { e.preventDefault(); e.target.click(); }
  });
  let qT = 0;
  document.addEventListener('input', (e) => {
    const t = e.target, k = t.getAttribute && t.getAttribute('data-in');
    if (!k) return;
    if (k === 'q') { clearTimeout(qT); qT = setTimeout(() => { DC.ui.q = t.value.trim(); paintLib(); DC.store.write(KEY.ui, DC.ui); }, 160); return; }
    if (k === 'vol') { DC.prefs.vol = (+t.value) / 100; DC.setPref('vol', DC.prefs.vol); const em = t.parentNode.querySelector('em'); if (em) em.textContent = t.value; return; }
    if (DC.onInput) DC.onInput(k, t, e);
  });
  document.addEventListener('submit', (e) => {
    const f = e.target;
    if (f.getAttribute('data-form') !== 'custom') return;
    e.preventDefault();
    const title = f.title.value.trim().replace(/\s+/g, ' ');
    if (!title) return;
    const aff = f.aff.value.trim() || '支持', neg = f.neg.value.trim() || '反對';
    const list = DC.store.custom();
    const q = DC.topics.statement(title);
    list.unshift({ id: 'CUSTOM_' + Date.now().toString(36).toUpperCase(), custom: true, title: /[？?]$/.test(title) ? title : title + '？', aff: aff === '支持' ? '支持「' + q + '」' : aff, neg: neg === '反對' ? '反對「' + q + '」' : neg, affShort: aff, negShort: neg, category: 'custom', difficulty: 2, estimatedMinutes: 15, recommendedPlayers: [2, 4, 6], at: Date.now() });
    DC.store.saveCustom(list.slice(0, 200));
    DC.toast('已加入自訂辯題');
    paintLib();
  });

  // ---------- 開始 ----------
  async function init() {
    DC.applyPrefs();
    if (!window.DebateTopics) { $('#dc-view').innerHTML = '<p class="dc-empty" style="margin-top:140px">讀不到辯題庫（collective/debate-topics.js）</p>'; return; }
    $('#dc-view').innerHTML = '<div class="dc-boot"><small>THE WARMTH SOCIETY</small><b>Debate Club.</b><i></i></div>';
    await Promise.all([DC.ai.detect(), DC.loadCast()]);
    // 重新打開：回到上次的畫面（辯論進行中的那一段會停在暫停）
    const v = DC.ui.view;
    if ((v === 'create' || v === 'prep' || v === 'chamber' || v === 'judge') && !DC.S) DC.ui.view = 'lobby';
    if (v === 'verdict' && !DC.S && !DC.ui.vol) DC.ui.view = 'lobby';
    if (v === 'volume' && !DC.store.volume(DC.ui.vol)) DC.ui.view = 'archives';
    if (DC.S && DC.S.stage === 'chamber') { R.resume(DC.S); if (DC.ui.view === 'chamber') R.E.paused = true; }
    if (DC.S && DC.S.stage === 'prep') ['aff', 'neg'].forEach((side) => { if (DC.S.prep[side].status === 'loading' || DC.S.prep[side].status === 'idle') R.genPrep(DC.S, side); });
    if (DC.S && DC.S.stage === 'judge') DC.S.judges.forEach((j, i) => { if (j.status === 'loading' || j.status === 'idle') R.runJudge(DC.S, i); });
    if (DC.ui.view === 'chamber' && !DC.S) DC.ui.view = 'lobby';
    render(true);
    if (DC.ui.view === 'chamber' && R.E.paused) DC.toast('已暫停在上次離開的地方，按 ▶ 繼續');
  }
  window.addEventListener('storage', (e) => { if (e.key === 'warmth.ai.rev') DC.ai.detect().then(() => { if (DC.ui.view === 'lobby') DC.render(); }); });
  document.addEventListener('wos:shown', () => { DC.ai.detect().then(() => { if (DC.ui.view === 'lobby') DC.render(); }); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
