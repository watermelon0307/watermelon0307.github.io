/* 主畫面：讓「聊天」入口一眼找得到
   1. 聊天圖示（不管放在 Dock、主畫面哪一頁或資料夾）底下的名字變成主色小膠囊「聊天」，圖示外加一圈淡淡的主色光；
      設定裡把 App 名稱關掉時，聊天這一個照樣顯示名字。
   2. 第一次進主畫面：聊天圖示上方冒一個小提示泡泡（只出現一次，按 × 或「去聊天」或直接點聊天就不再出現；記在 warmth.hint.chat.v1，跟雲端存檔走）。
      外殼的歡迎卡（新手引導邀請）還沒處理、別的 App 蓋在上面、聊天圖示不在目前這一頁時都先不跳。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || window.__ywHomeChat) return;
  window.__ywHomeChat = 1;
  var KEY = 'warmth.hint.chat.v1', SEL = 'a.app[href="Main.dc.html"]';

  var css = document.createElement('style');
  css.id = 'yw-home-chat';
  css.textContent =
    // 名字：主色小膠囊（各桌布深淺都有 --hw-acc；沒有就用系統主色）
    SEL + '>span:last-child{visibility:visible!important;display:inline-block!important;width:auto!important;max-width:none!important;margin-left:auto;margin-right:auto;padding:1px 9px 2px!important;border-radius:999px;' +
      'background:var(--hw-acc,var(--wk-acc,#557DA6))!important;color:#13202F!important;font-weight:700!important;letter-spacing:.08em;text-shadow:none!important;-webkit-text-stroke:0!important;box-shadow:0 2px 8px rgba(30,50,80,.18)}' +
    '.hroot.lt ' + SEL + '>span:last-child{color:#fff!important}' +   // 淺桌布的主色是深藍：白字；深桌布的主色是淺藍：深字（兩邊對比都夠）
    SEL + '{text-align:center}' +
    // 圖示外圈：outline 跟著圓角走，不會被自訂圖示的 box-shadow:none 蓋掉
    SEL + '>.tile{outline:2px solid color-mix(in srgb,var(--hw-acc,var(--wk-acc,#557DA6)) 55%,transparent);outline-offset:3px}' +
    // 第一次的提示泡泡
    '.ywhc{position:fixed;z-index:2147483000;left:0;top:0;width:max-content;max-width:min(270px,calc(100vw - 24px));box-sizing:border-box;padding:11px 12px 11px 14px;border-radius:18px;' +
      'background:rgba(255,255,255,.94);color:#26313D;box-shadow:0 10px 30px rgba(20,32,52,.22),0 0 0 1px rgba(255,255,255,.9) inset;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);' +
      'font:500 13px/1.45 "Noto Sans TC",system-ui,sans-serif;opacity:0;transform:translateY(6px) scale(.97);transform-origin:var(--ax,50%) 100%;transition:opacity .28s ease,transform .38s cubic-bezier(.2,.9,.2,1)}' +
    '.ywhc.on{opacity:1;transform:none}' +
    '.ywhc:not(.on),.ywhc i.tip{pointer-events:none}' +
    '.ywhc b{display:block;font-size:14px;font-weight:800;margin-right:22px}' +
    '.ywhc p{overflow-wrap:anywhere;margin:2px 0 8px;color:#5B6878}' +
    '.ywhc .go{display:inline-flex;align-items:center;gap:4px;height:36px;padding:0 14px;border-radius:18px;background:var(--wk-btn,#AFC6DD);color:var(--wk-btn-ink,#1F3650);font-weight:700;font-size:13px}' +
    '.ywhc .x{position:absolute;right:1px;top:1px;width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#7A8796}' +
    '@media(max-height:480px){.ywhc:not([hidden]){display:flex;align-items:center;gap:10px;padding:6px 40px 6px 12px}.ywhc b{margin:0;font-size:13px}.ywhc p{display:none}.ywhc .x{top:5px}}' +
    '.ywhc .x svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round}' +
    '.ywhc i.tip{position:absolute;bottom:-7px;left:var(--ax,50%);width:14px;height:14px;margin-left:-7px;background:inherit;transform:rotate(45deg);border-radius:0 0 3px 0;box-shadow:3px 3px 6px rgba(20,32,52,.08)}' +
    // Animate one separate ring. Avoid repainting the icon's outline on
    // every frame, and keep a static label in the lightweight modes.
    SEL + '.ywhc-pulse>.tile::after{content:"";position:absolute;inset:-5px;border-radius:inherit;pointer-events:none;' +
      'border:2px solid var(--hw-acc,var(--wk-acc,#557DA6));opacity:0;animation:ywhcPulse 1.8s ease-out 3}' +
    '@keyframes ywhcPulse{0%{transform:scale(1);opacity:0}18%{opacity:.58}100%{transform:scale(1.13);opacity:0}}' +
    'html:is(.wk-lite,[data-fluid-still],[data-fluid-lite],[data-wos-home-rest]) ' + SEL + '.ywhc-pulse>.tile::after{display:none}' +
    'html.wk-night .ywhc{background:rgba(30,38,54,.94);color:#E6EBF2;box-shadow:0 10px 30px rgba(0,0,0,.4),0 0 0 1px rgba(255,255,255,.08) inset}html.wk-night .ywhc p,html.wk-night .ywhc .x{color:#B4C3D6}' +
    '@media (prefers-reduced-motion:reduce){.ywhc{transition:opacity .2s}' + SEL + '.ywhc-pulse>.tile::after{display:none}}';
  (document.head || document.documentElement).appendChild(css);

  var dismissedHere = false, pulsed = false, offered = false;
  // A first impression and an explicit dismissal are independent. Keep
  // existing account progress intact when a user only changes pages.
  const offerKey='warmth.hint.chat.offered.v1';
  function hasOffered() {
    if(offered)return true;
    try { if(localStorage.getItem(offerKey))return true; } catch {}
    try { return !!sessionStorage.getItem(offerKey); } catch { return false; }
  }
  function recordOffer() {
    offered=true;
    try { localStorage.setItem(offerKey,'1'); }
    catch { try { sessionStorage.setItem(offerKey,'1'); } catch {} }
  }
  function seen() { try { return dismissedHere || !!localStorage.getItem(KEY); } catch (e) { return true; } }
  function mark() { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) { dismissedHere = true; } }
  // 外殼的歡迎卡（warmth-os.js 的 betaSheet）處理完才輪到這裡，兩個不會疊在一起
  function welcomeDone() { try { return !!(localStorage.getItem('warmth.guide.offer.v1') || localStorage.getItem('warmth.guide.done.v1')); } catch (e) { return false; } }

  var bub = null, app = null, timer = 0, raf = 0;
  function chatApp() {
    var list = document.querySelectorAll(SEL), best = null;
    Array.prototype.forEach.call(list, function (a) {
      var r = a.getBoundingClientRect();
      if (r.width < 20 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return;   // 不在目前這一頁
      if (!best || r.top > best.getBoundingClientRect().top) best = a;   // 有兩個就指 Dock 那個（比較下面）
    });
    return best;
  }
  // 主畫面在最前面、上面沒有蓋著別的 App 或外殼的卡片：從外殼看聊天圖示那一點，點到的就是主畫面這個 iframe
  function front(a) {
    try {
      if (document.hidden || document.querySelector('.hl-pane.on, .dk-snack')) return false;   // 「復原」還在的時候不蓋上去
      var T = window.top, fe = window.frameElement;
      if (!T || T === window || !fe) return true;
      if (T.document.querySelector('.wos-beta, .wos-inst-wrap, #ywn, .yid-gate, #ywlock, .wos-opening.front')) return false;
      var r = a.getBoundingClientRect(), fr = fe.getBoundingClientRect(), sx = fr.width / (fe.clientWidth || fr.width || 1), sy = fr.height / (fe.clientHeight || fr.height || 1);
      var el = T.document.elementFromPoint(fr.left + (r.left + r.width / 2) * sx, fr.top + (r.top + r.height / 2) * sy);
      return el === fe;
    } catch (e) { return true; }
  }
  function covered(i) {
    var s = i && i.state;
    // 通信和來電也在 Home 裡。Dock 的聊天提示只在第一頁出現，保留其他頁的捷徑空間。
    return !!(s && (s.phone || s.call || s.fo != null || s.edit || (s.page && s.L?.dock?.includes('chat'))));
  }
  function editing() {
    try {
      var i = W.instance();
      return covered(i) || !!(i && i.state && (i.g || i.state.libOn || i.state.wpOn || i.state.wed)) ||
        !!window.YWLocatePanel?.open;
    } catch (e) { return false; }
  }

  function place() {
    if (!bub || !app) return;
    if (!app.isConnected) { app = chatApp(); if (!app) { hide(false); start(); return; } }
    var r = app.getBoundingClientRect(), bw = bub.offsetWidth, bh = bub.offsetHeight;
    // Dock 上方還有換頁圓點和「＋」。保留圓點向上延伸的 10px 觸控區和提示尖角。
    var dots = document.querySelector('.pgd'), pager = dots && dots.getBoundingClientRect();
    var bottom = pager && pager.height && r.top >= pager.top ? pager.top - 20 : r.top - 14;
    var cx = r.left + r.width / 2, x = Math.max(12, Math.min(innerWidth - bw - 12, cx - bw / 2)), y = Math.max(8, bottom - bh);
    bub.style.left = x + 'px'; bub.style.top = y + 'px';
    bub.style.setProperty('--ax', Math.max(18, Math.min(bw - 18, cx - x)) + 'px');
  }
  // The hint is anchored to a static icon. Measure once per gesture or resize
  // instead of forcing layout on every frame until the user dismisses it.
  function reposition() {
    if (!raf && bub && !document.hidden) raf=requestAnimationFrame(()=>{raf=0;place();});
  }
  // A stationary icon needs no polling while its hint is visible. Check
  // occlusion once when the host adds a sheet, or the icon changes page.
  var releaseHint = null;
  function recheck() {
    if (!bub || timer || document.hidden) return;
    timer = setTimeout(tick, 100);
  }
  function listenForLayers() {
    if (!window.MutationObserver) return null;
    const begin = function () {
      const layers = new MutationObserver(recheck);
      for (const target of [document.body, document.querySelector('.hroot')]) {
        if (target) layers.observe(target, {childList:true});
      }
      try {
        const host = window.top.document;
        for (const target of [host.body,host.documentElement,host.querySelector('.wos-layer')]) {
          if (target) layers.observe(target, {childList:true});
        }
      } catch { /* 外部頁面不能讀取外殼 */ }
      const screen = window.IntersectionObserver && new IntersectionObserver(recheck);
      if (screen && app) screen.observe(app);
      return () => { screen?.disconnect(); layers.disconnect(); };
    };
    return W.bindHost ? W.bindHost(begin) : begin();
  }
  const watch=window.ResizeObserver ? new ResizeObserver(reposition) : null;
  window.addEventListener('resize',reposition);
  document.addEventListener('scroll',reposition,{capture:true,passive:true});
  document.addEventListener('transitionend',reposition);
  document.addEventListener('wos:covered',stopHint);
  document.addEventListener('wos:home-rest',recheck);
  window.addEventListener('pagehide',stopHint);
  window.addEventListener('pageshow',start);
  // Opening the app library covers the dock within this same iframe.
  // Do not turn an interrupted hint into an explicit dismissal.
  function stopHint() {
    clearTimeout(timer);
    timer = 0;
    if (bub) { bub.hidden=true; hide(false); }
  }
  for (const event of ['wos:library','wos:folder','wos:lift']) {
    document.addEventListener(event,()=>{stopHint();start();});
  }
  function labelHint() {
    if (!bub) return;
    const desk=window.WarmthDesk;
    const labels=[
      ['聊天在這裡','想和 TA 說說話？','點下面的「','」，就能看到所有對話。','去聊天','關閉提示','聊天'],
      ['聊天在这里','想和 TA 说说话？','点下方的“','”，就能看到所有对话。','去聊天','关闭提示','聊天'],
      ['チャットの場所','話しかけてみませんか？','下の「','」をタップすると会話の一覧が開きます。','チャットを開く','ヒントを閉じる','チャット'],
      ['채팅 위치','대화를 시작해 볼까요?','아래 ‘','’ 아이콘을 누르면 모든 대화를 볼 수 있어요.','채팅 열기','도움말 닫기','채팅'],
      ['Find your chats','Ready to chat?','Tap “','” below to see your conversations.','Open chat','Dismiss tip','Chat']
    ];
    const [dialog,title,before,after,go,close,fallback]=labels[desk?.languageIndex?.()] || labels[0];
    // Launcher aliases are user text, including any HTML-looking characters.
    const name=desk?.item?.('chat')?.n || fallback;
    bub.setAttribute('aria-label',dialog);
    bub.querySelector('b').textContent=title;
    bub.querySelector('p').textContent=before+name+after;
    bub.querySelector('.go').textContent=go;
    bub.querySelector('.x').setAttribute('aria-label',close);
  }
  function refreshHint() {
    if (bub) { labelHint(); reposition(); }
  }
  document.addEventListener('warmth:lang',refreshHint);
  window.addEventListener('languagechange',refreshHint);
  function show(a) {
    if (bub) return;
    app = a;
    bub = document.createElement('div');
    bub.className = 'ywhc'; bub.setAttribute('role', 'dialog');
    bub.innerHTML = '<b></b><p></p>' +
      '<button type="button" class="go" data-h="go"></button>' +
      '<button type="button" class="x" data-h="x"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><i class="tip" aria-hidden="true"></i>';
    labelHint();
    document.body.appendChild(bub);
    a.classList.add('ywhc-on');
    // A sheet or an app temporarily covering Home must not restart the pulse.
    if (!pulsed) { a.classList.add('ywhc-pulse'); pulsed = true; }
    place();
    const first=bub;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(first!==bub || document.hidden)return;
      bub.classList.add('on');
      recordOffer();
    }));
    watch?.observe(a);
    watch?.observe(bub);
    releaseHint = listenForLayers();
    bub.addEventListener('click', function (e) {
      var b = e.target.closest('[data-h]'); if (!b) return;
      var go = b.getAttribute('data-h') === 'go', target = app;
      hide(true);
      if (go) W.go('Main.dc.html', target || undefined);
    });
  }
  function hide(done) {
    if (done) mark();
    watch?.disconnect();
    releaseHint?.(); releaseHint = null;
    clearTimeout(timer); timer = 0;
    cancelAnimationFrame(raf); raf = 0;
    Array.prototype.forEach.call(document.querySelectorAll('.ywhc-on'), function (a) { a.classList.remove('ywhc-on', 'ywhc-pulse'); });
    var b = bub; bub = null; app = null;
    if (b) { b.classList.remove('on'); setTimeout(function () { b.remove(); }, 300); }
  }
  // 使用者從桌面或應用庫點進聊天都算看過。只打開應用庫、搜尋、換頁時保留提示。
  document.addEventListener('click', function (e) {
    var target = e.target.closest?.(SEL + ', .hl-pane.on .hl-app[data-id="chat"]:not([hidden])');
    if (!target || target.closest('[inert]') || W.instance()?.state?.edit && target.matches(SEL)) return;
    if (bub) hide(true);
    else if (!seen()) { mark(); stopHint(); }
  }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && bub) hide(true); });

  function tick() {
    timer = 0;
    let enabled=true;
    try { enabled=window.top.YWTutorial?.hintsEnabled!==false; } catch {}
    if (seen() || !enabled) { if (bub) hide(false); return; }
    if (!bub && hasOffered())return;
    if(document.hidden || document.documentElement.matches('.wos-covered,.wos-parked')) {
      if (bub) hide(false);
      return;
    }
    var a = chatApp();
    var ok = a && welcomeDone() && !editing() && front(a);
    if(ok && bub && a!==app) hide(false);
    if (ok && !bub && !hasOffered()) show(a);
    else if (ok && bub) reposition();
    else if (!ok && bub) hide(false);
    if (!bub && hasOffered())return;
    if (!bub || !releaseHint) timer = setTimeout(tick, bub ? 1200 : 2000);
  }
  function start() {
    if (bub) { recheck(); return; }
    if (!timer && !document.hidden && !seen() && !hasOffered() && !document.documentElement.matches('.wos-covered,.wos-parked'))
      timer = setTimeout(tick, 2400);
  }
  document.addEventListener('wos:uncovered',start);
  document.addEventListener('wos:shown',start);
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) stopHint(); else start(); });
  W.adapt('Home', function (inst) {
    if (typeof inst?.watchHomeOverlays !== 'function') { start(); return; }
    inst.watchHomeOverlays(function () {
      if (!covered(inst)) { start(); return; }
      stopHint();
    });
  });
  window.addEventListener('storage', function (e) {
    if (e.key === KEY && seen() && bub) hide(false);
    else if (!e.key || /(^|:)warmth\.(?:lang|home\.labels\.v1)$/.test(e.key)) refreshHint();
  });
  window.YWHomeChat = {
    reset() {
      dismissedHere=pulsed=offered=false;
      try { sessionStorage.removeItem(offerKey); } catch {}
      try { localStorage.removeItem(offerKey); localStorage.removeItem(KEY); } catch {}
      if (!timer) start();
    },
    shown() { return !!bub; }
  };
})();
