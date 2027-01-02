/* WARMTH OS bridge（每個 .dc.html 畫面最先載入）
   1. 把 390×844 的設計稿畫面等比縮放填滿任何手機（寬度對齊、高度延伸，底部列仍貼底）
   2. 提供 window.WOS：透過外層 App（同源 parent）呼叫真正的 /api 後端、事件、跳回舊介面
   3. 換畫面交給外殼（WarmthOS.nav／back／home）：新畫面載好才滑進來，主畫面常駐
   4. 按壓手感：可點的東西按下去微縮、放開彈回
   頁面自己的資料仍存在 localStorage 的 warmth.* 鍵；接上真資料的畫面由 adapters 負責
   單獨打開 os/Xxx.dc.html（沒有外層 App）時，WOS.live 為 false，畫面照原型模式運作，連結照常跳頁。 */
/* 保護 React 畫面：瀏覽器的「翻譯網頁」、外掛、或其他小工具如果把 React 管的文字或節點換掉，
   React 重畫時會出現「Failed to execute 'removeChild' on 'Node'」紅字、整頁停住。
   這裡讓 removeChild／insertBefore 遇到「那個節點已經不在這裡」時略過（只在主控台留一句），不讓整頁壞掉。 */
(function () {
  if (typeof Node !== 'function' || !Node.prototype || Node.prototype.__ywGuard) return;
  var P = Node.prototype, rm = P.removeChild, ins = P.insertBefore;
  P.__ywGuard = true;
  P.removeChild = function (child) {
    if (child && child.parentNode !== this) {
      try { console.warn('[畫面保護] 要移除的節點已經不在原處，略過'); } catch (e) { /* 略過 */ }
      return child;
    }
    return rm.apply(this, arguments);
  };
  P.insertBefore = function (node, ref) {
    if (ref && ref.parentNode !== this) {
      try { console.warn('[畫面保護] 插入位置的節點已經不在原處，改放到最後'); } catch (e) { /* 略過 */ }
      return P.appendChild.call(this, node);
    }
    return ins.apply(this, arguments);
  };
})();
/* 震動總開關（我的 → 通知與聲音）：關掉後所有畫面的震動都不送；vibrate(0) 是停止，照常放行 */
(function () {
  var N = typeof navigator !== 'undefined' && navigator, raw = N && N.vibrate;
  if (typeof raw !== 'function' || raw.__wos) return;
  function vibrate(p) {
    var off = false;
    try { off = (JSON.parse(localStorage.getItem('warmth.settings')) || {}).vibe === false; } catch (e) { off = false; }
    return off && p !== 0 ? false : raw.call(N, p);
  }
  vibrate.__wos = true;
  try { Object.defineProperty(N, 'vibrate', { value: vibrate, configurable: true }); } catch (e) { /* 這個瀏覽器不給改：照原本的 */ }
})();
(function () {
  'use strict';
  // 開著鎖屏、卻直接打開單一頁面（沒有外殼蓋著）：回到外殼，從鎖屏進來。只看「有沒有開」，讀不懂的設定當作沒開（同 os/lock-screen.js）
  try {
    if (window.top === window) {
      var LK = JSON.parse(localStorage.getItem('warmth.local.screenlock.v1') || 'null');
      if (LK && LK.on === true && ((LK.pat && LK.pat.s && LK.pat.h) || (LK.pin && LK.pin.s && LK.pin.h))) { document.documentElement.style.visibility = 'hidden'; location.replace('../index.html'); return; }
    }
  } catch (e) { /* 照常開 */ }
  // 外殼（index.html 的 warmth-os.js）還是舊版、這個畫面卻是剛從網路拿的新版：整個 App 重新整理一次。
  // iPhone 留著的舊分頁不會自己更新，只要主畫面或任何 App 重新載入，就會在這裡換成新版。每個分頁最多一次，不會一直重整。
  try {
    var TOP = window.top;
    if (TOP !== window && TOP.WarmthOS && !(TOP.WarmthOS.rev >= 2) && TOP.sessionStorage.getItem('warmth.shellRev') !== '2') {
      TOP.sessionStorage.setItem('warmth.shellRev', '2');
      TOP.location.reload();
      return;
    }
  } catch (e) { /* 不同網域、或存不了：略過 */ }
  // The parent outlives this iframe. Release every listener synchronously on
  // eviction and restore only for an actual back/forward cache resume.
  const external = new Set();
  let detached = false;
  function connectHost(rec) {
    // Some consumers report visibility immediately. Their first callback
    // can itself close the view before returning the cleanup function.
    if (rec.connecting) return;
    rec.connecting=true;
    try {
      const release=rec.connect();
      if (!detached && external.has(rec)) rec.release=release;
      else release?.();
    } finally { rec.connecting=false; }
  }
  function bindHost(connect) {
    const rec={connect,release:null};
    external.add(rec);
    if (!detached) {
      try { connectHost(rec); }
      catch (error) { external.delete(rec); throw error; }
    }
    return () => {
      if (!external.delete(rec)) return;
      try { rec.release?.(); } catch {}
      rec.release=null;
    };
  }
  function listenHost(type, listener) {
    return bindHost(()=>{
      TOP.addEventListener(type,listener);
      return ()=>TOP.removeEventListener(type,listener);
    });
  }
  // Each frame has one set of host listeners. An account observation only
  // lasts for this dispatch. Never reuse it on another event or a later
  // write, even within the same task.
  const ownerObservers=new Set();
  let stopOwnerEvents;
  function connectOwnerEvents() {
    const doc=TOP.document;
    doc.addEventListener('yowen:authenticated',checkOwners);
    doc.addEventListener('yowen:logout',checkOwners);
    TOP.addEventListener('storage',checkOwners);
    return ()=>{
      doc.removeEventListener('yowen:authenticated',checkOwners);
      doc.removeEventListener('yowen:logout',checkOwners);
      TOP.removeEventListener('storage',checkOwners);
    };
  }
  function dropOwnerObserver(entry) {
    if (!ownerObservers.delete(entry) || ownerObservers.size) return;
    stopOwnerEvents?.();
    stopOwnerEvents=null;
  }
  function checkOwners(event) {
    if (detached || !ownerObservers.size) return;
    if (event.type==='storage' && event.key && event.key!=='yowen_session' &&
        event.key!=='yowen_supabase_auth_v1') return;
    const claimed=event.type==='yowen:logout' ? '' : event.detail?.id || undefined;
    const current=checkedDraftOwner();
    for (const entry of [...ownerObservers]) {
      if (detached) return;
      if (current!==null && current===entry.owner && (claimed===undefined || claimed===entry.owner)) continue;
      if (!ownerObservers.has(entry)) continue;
      // Remove first. A callback can unsubscribe another listener, open a
      // new window or cause a nested auth event.
      dropOwnerObserver(entry);
      const listener=entry.listener;
      try { listener(); }
      catch (error) {
        if (typeof window.reportError==='function') window.reportError(error);
        else console.error(error);
      }
    }
  }
  function onOwnerChange(listener) {
    const owner=checkedDraftOwner();
    if (owner===null && !detached) { listener(); return ()=>{}; }
    if (!stopOwnerEvents) stopOwnerEvents=bindHost(connectOwnerEvents);
    const entry={owner,listener};
    ownerObservers.add(entry);
    return ()=>dropOwnerObserver(entry);
  }
  function detachHost() {
    if(detached) return;
    detached=true;
    try { window.WarmthFluid?.tasks?.cancelOwner(document); } catch {}
    for(const rec of external) {
      try { rec.release?.(); } catch {}
      rec.release=null;
    }
  }
  window.addEventListener('wos:discard',detachHost);
  window.addEventListener('pagehide',detachHost);
  window.addEventListener('pageshow',event=>{
    if(!detached) { checkOwners(event); return; }
    if(!event.persisted) return;
    // An owner or visibility callback can release another subscription
    // or create a new one, already connected. Resume only the frozen set.
    const frozen=[...external];
    detached=false;
    checkOwners(event);
    for(const rec of frozen) {
      if (detached) return;
      if (!external.has(rec)) continue;
      try { connectHost(rec); } catch {}
    }
  });
  // The outer window owns the policy. One listener per live frame, removed on unload.
  try {
    if (TOP.WarmthMotion) {
      const motion = window.WarmthMotion = TOP.WarmthMotion;
      const refresh = () => {
        motion.sync(document);
        window.dispatchEvent(new CustomEvent('wos:motion'));
      };
      refresh();
      if (TOP !== window) listenHost('warmth:motion',refresh);
      window.addEventListener('pageshow',refresh);
    }
    const engine = TOP.WarmthFluid;
    if (engine) {
      window.WarmthFluid = engine;
      if (TOP !== window && engine.observeInput) bindHost(()=>engine.observeInput(window));
      const sync = () => {
        const html = document.documentElement;
        html.toggleAttribute('data-fluid-still', !engine.policy.motion);
        // Keep small, visible text surfaces legible when only scene quality is reduced.
        html.toggleAttribute('data-fluid-clear', !engine.policy.glass && !(engine.policy.adaptive && engine.config.glass));
        html.toggleAttribute('data-fluid-lite', !engine.policy.glass && engine.policy.adaptive);
        window.dispatchEvent(new CustomEvent('wos:fluid'));
      };
      sync();
      listenHost('warmth:fluid',sync);
      window.addEventListener('pageshow',sync);
    }
  } catch {}
  var script = document.currentScript;
  // 簡體中文：這個 App 視窗也載入 yw-hans.js（畫面上的字轉成簡體）
  var hansLoading = false;
  function ensureHans() {
    if (window.YWHans || hansLoading) return;
    var use = window.WarmthI18n?.lang?.() === 'zh-Hans';
    if (!window.WarmthI18n) {
      try {
        var pref = localStorage.getItem('warmth.lang');
        use = pref ? pref === 'zh-Hans' : !!TOP.YWHans?.on;
      } catch (e) { /* i18n.js resolves the locale once the page loads */ }
    }
    if (!use) return;
    hansLoading = true;
    var hs = document.createElement('script');
    hs.src = new URL('../yw-hans.js', script && script.src ? script.src : location.href).href;
    hs.onerror = function () { hansLoading = false; };
    (document.head || document.documentElement).appendChild(hs);
  }
  ensureHans();
  // Main, Group and Settings load i18n.js after the bridge. A parked room
  // can also be re-opened after the interface language has changed.
  document.addEventListener('DOMContentLoaded', ensureHans, {once:true});
  document.addEventListener('warmth:lang', ensureHans);
  window.addEventListener('storage', function (e) { if (e.key === 'warmth.lang') ensureHans(); });
  document.addEventListener('wos:shown', ensureHans);
  var PAGE = (script && script.getAttribute('data-page')) || (location.pathname.split('/').pop() || '').replace(/\.dc\.html$|\.html$/, '');
  // 時光研究所的專注限制：專注中、而且選了黑名單或白名單時才載入 os/timelab-guard.js（要不要擋由它判斷，這裡只讀一個很小的摘要）
  try { var tlg = JSON.parse(localStorage.getItem('warmth.timelab.guard') || 'null'); if (tlg && tlg.on && PAGE !== 'TimeLab') { var tgs = document.createElement('script'), tbase = script && script.src ? script.src : location.href; tgs.src = new URL('timelab-guard.js' + (script && script.src ? new URL(script.src).search : ''), tbase).href; tgs.setAttribute('data-page', PAGE); (document.head || document.documentElement).appendChild(tgs); } } catch (e) { /* 略過 */ }
  // A standalone page or older shell still loads the local fallback.
  if (PAGE === 'Home' || PAGE === 'Main' || PAGE === 'LockScreen') {
    try { if (TOP !== window) TOP.WarmthTone?.mount?.(window); } catch {}
    if (!window.WarmthTone && document.head) {
      var tone = document.createElement('script');
      tone.src = new URL('tone-text.js', script && script.src || location.href).href;
      tone.onload = function () {
        var view = window.WOS?.instance?.();
        if (view && !view._homeRetired) view.setState?.({});
      };
      document.head.appendChild(tone);
    }
  }
  var DESIGN_W = 390, DESIGN_H = 844, MIN_H = 640;
  // data-fit="flex"：這一頁自己會排版（手機／平板／電腦各有版面），不要把 390 的設計稿等比放大
  var FLEX = !!(script && script.getAttribute('data-fit') === 'flex');
  // data-fit="tall"：重要的按鈕擺在 844 高附近（例如信件的「封緘寄出」）：手機畫面比 844 矮時（安卓瀏覽器的網址列＋導覽列），照高度縮小，不要把底部切掉
  var TALL = !!(script && script.getAttribute('data-fit') === 'tall');
  // 手機上太小、不好按的連結：用看不見的延伸範圍把可按區域放大（外觀不變）
  try {
    var hit = document.createElement('style');
    hit.textContent = 'a.os[aria-label],a[aria-label="回到主畫面"]:not(.gls),.yw-hit{position:relative}' +
      'a.os[aria-label]::after,a[aria-label="回到主畫面"]:not(.gls)::after,.yw-hit::after{content:"";position:absolute;inset:-12px -8px}';
    (document.head || document.documentElement).appendChild(hit);
  } catch (e) { /* 略過 */ }
  // 系統配色（我的 → 外觀與主題 → 系統配色，localStorage warmth.ui.tone）。warmth-os.css 的 :root[data-wos-tone] 與這裡要一致：
  //   沒設／mist（舊的 pearl 也當成這個）＝霧，淺色預設；night＝夜：<html> 加 wk-night，kit.css 換成深色的同一組變數；auto＝跟著裝置的淺色／深色；
  //   violet…ocean＝在霧的淺色上只換底色、主色、淡填色和細線這幾個變數（<html data-wos-tone>）。
  // 不用 filter：整頁或整個視窗套濾鏡在 iPhone 上每一格捲動都要重畫，會卡。照片、封面、3D 本來就不受影響。
  var PROFILE_MODES = {"animeglass":"light","y2ksilver":"light","darkroom":"dark","purewhite":"light","deardiary":"light","pixel":"light","magazine":"light","capsule":"light","snow":"light"};
  var TONE_CSS = 'html.wk[data-wos-tone="violet"] { --wk-bg0: #ECE8F5; --wk-bg1: #F6F4FA; --wk-bg: radial-gradient(90% 46% at 82% 0%, rgba(176, 160, 222, .4), transparent 72%), linear-gradient(180deg, #F6F4FA 0%, #ECE8F5 100%); --wk-acc: #7468A8; --wk-acc-2: #7468A8; --wk-acc-fill: #7468A8; --wk-acc-soft: rgba(116, 104, 168, .12); --wk-surface-2: rgba(116, 104, 168, .08); --wk-well: rgba(116, 104, 168, .1); --wk-line: rgba(116, 104, 168, .12); --wk-line-2: rgba(116, 104, 168, .2); --wk-btn: #C9C1E8; --wk-btn-ink: #352C60; --wk-acc-grad: linear-gradient(#C9C1E8, #C9C1E8); --wk-acc-ink: #352C60; --wk-btn-shadow: inset 0 -4px 8px rgba(116, 104, 168, .36), inset 0 1.5px 0 rgba(255, 255, 255, .78), 0 8px 16px -10px rgba(116, 104, 168, .5); } html.wk[data-wos-tone="sakura"] { --wk-bg0: #FFE4EC; --wk-bg1: #FFF6F9; --wk-bg2: #FFFFFF; --wk-bg: url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'240\' height=\'240\' viewBox=\'0 0 240 240\'%3E%3Cpath d=\'M35.5 35.2L36.6 39.7L41.0 41.3L37.0 43.8L36.8 48.4L33.3 45.4L28.8 46.7L30.5 42.4L27.9 38.5L32.6 38.8Z\' fill=\'%23FFB7CF\' stroke=\'%23FFB7CF\' stroke-width=\'2.4\' stroke-linejoin=\'round\' opacity=\'0.5\'/%3E%3Cpath d=\'M148.6 21.7L150.7 23.9L153.6 23.4L152.3 26.0L153.6 28.6L150.7 28.1L148.6 30.3L148.2 27.3L145.5 26.0L148.2 24.7Z\' fill=\'%23FFC6D9\' stroke=\'%23FFC6D9\' stroke-width=\'1.5\' stroke-linejoin=\'round\' opacity=\'0.55\'/%3E%3Cpath d=\'M209.3 88.7L209.5 94.0L214.0 96.8L209.0 98.7L207.7 103.8L204.4 99.7L199.1 100.0L202.0 95.6L200.1 90.6L205.2 92.1Z\' fill=\'%23FFB7CF\' stroke=\'%23FFB7CF\' stroke-width=\'2.7\' stroke-linejoin=\'round\' opacity=\'0.38\'/%3E%3Cpath d=\'M92.7 127.0L93.7 130.2L96.9 131.1L94.2 133.1L94.3 136.4L91.7 134.5L88.5 135.6L89.5 132.4L87.5 129.8L90.8 129.8Z\' fill=\'%23FFC6D9\' stroke=\'%23FFC6D9\' stroke-width=\'1.7\' stroke-linejoin=\'round\' opacity=\'0.5\'/%3E%3Cpath d=\'M27.3 186.1L28.9 188.2L31.5 188.1L30.0 190.3L30.9 192.8L28.3 192.0L26.2 193.6L26.2 190.9L24.0 189.4L26.6 188.6Z\' fill=\'%23FFB7CF\' stroke=\'%23FFB7CF\' stroke-width=\'1.4\' stroke-linejoin=\'round\' opacity=\'0.45\'/%3E%3Cpath d=\'M169.8 191.8L170.6 196.0L174.5 197.8L170.7 199.8L170.2 204.1L167.1 201.1L162.9 202.0L164.8 198.1L162.6 194.4L166.9 194.9Z\' fill=\'%23FFC6D9\' stroke=\'%23FFC6D9\' stroke-width=\'2.2\' stroke-linejoin=\'round\' opacity=\'0.42\'/%3E%3Ccircle cx=\'112\' cy=\'62\' r=\'2\' fill=\'%23FFB7CF\' opacity=\'0.45\'/%3E%3Ccircle cx=\'224\' cy=\'170\' r=\'1.8\' fill=\'%23FFB7CF\' opacity=\'0.4\'/%3E%3Ccircle cx=\'70\' cy=\'226\' r=\'2\' fill=\'%23FFC6D9\' opacity=\'0.45\'/%3E%3Ccircle cx=\'186\' cy=\'142\' r=\'1.5\' fill=\'%23FFB7CF\' opacity=\'0.4\'/%3E%3C/svg%3E"), radial-gradient(90% 46% at 82% 0%, rgba(255, 176, 203, .5), transparent 72%), linear-gradient(180deg, #FFF6F9 0%, #FFE4EC 100%); --wk-surface: rgba(255, 255, 255, .9); --wk-surface-2: rgba(232, 95, 146, .1); --wk-surface-solid: #FFFFFF; --wk-surface-solid-2: #FFEEF3; --wk-line: rgba(194, 51, 107, .14); --wk-line-2: rgba(194, 51, 107, .24); --wk-edge: inset 0 0 0 1px rgba(255, 255, 255, .92); --wk-shadow: 0 1px 2px -1px rgba(214, 90, 140, .2), 0 10px 26px -18px rgba(214, 90, 140, .5); --wk-float-shadow: 0 14px 34px -16px rgba(214, 90, 140, .5); --wk-glass: rgba(255, 246, 249, .8); --wk-ink: #5B3644; --wk-ink-2: #7F5263; --wk-ink-3: #AB768B; --wk-acc: #C2336B; --wk-acc-2: #C2336B; --wk-acc-fill: #E85F92; --wk-acc-soft: rgba(232, 95, 146, .15); --wk-acc-grad: linear-gradient(#FF9DBE, #FF9DBE); --wk-acc-ink: #7A1B45; --wk-btn: #FF9DBE; --wk-btn-ink: #7A1B45; --wk-bad: #B4472B; --wk-bad-soft: rgba(180, 71, 43, .1); --wk-scrim: rgba(110, 48, 74, .3); --wk-r: 26px; --wk-r-sm: 18px; --wk-btn-r: 999px; --wk-well: rgba(232, 95, 146, .13); --wk-cap: #FFFFFF; --wk-inset: inset 0 2px 5px rgba(190, 60, 110, .2), inset 0 -1.5px 0 rgba(255, 255, 255, .95); --wk-inset-deep: inset 0 4px 9px rgba(190, 60, 110, .3), inset 0 -2px 0 #FFFFFF; --wk-puff: inset 0 -3px 5px rgba(214, 90, 140, .2), inset 0 2px 0 #FFFFFF, 0 4px 10px -4px rgba(214, 90, 140, .45); --wk-btn-shadow: inset 0 -5px 9px rgba(226, 84, 138, .42), inset 0 2px 1px rgba(255, 255, 255, .75), 0 8px 16px -8px rgba(214, 90, 140, .6); --wk-press: 1; --wk-spring: var(--wk-spring-jelly); } html.wk[data-wos-tone="amber"] { --wk-bg0: #F2EADF; --wk-bg1: #FAF6F0; --wk-bg: radial-gradient(90% 46% at 82% 0%, rgba(224, 196, 156, .4), transparent 72%), linear-gradient(180deg, #FAF6F0 0%, #F2EADF 100%); --wk-acc: #9A7448; --wk-acc-2: #9A7448; --wk-acc-fill: #9A7448; --wk-acc-soft: rgba(154, 116, 72, .12); --wk-surface-2: rgba(154, 116, 72, .08); --wk-well: rgba(154, 116, 72, .1); --wk-line: rgba(154, 116, 72, .12); --wk-line-2: rgba(154, 116, 72, .2); --wk-btn: #E3C89F; --wk-btn-ink: #4A3112; --wk-acc-grad: linear-gradient(#E3C89F, #E3C89F); --wk-acc-ink: #4A3112; --wk-btn-shadow: inset 0 -4px 8px rgba(154, 116, 72, .36), inset 0 1.5px 0 rgba(255, 255, 255, .78), 0 8px 16px -10px rgba(154, 116, 72, .5); } html.wk[data-wos-tone="mint"] { --wk-bg0: #DDF3EA; --wk-bg1: #F4FBF8; --wk-bg2: #FFFFFF; --wk-bg: url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'240\' height=\'240\' viewBox=\'0 0 240 240\'%3E%3Cpath d=\'M40 38Q40 46 48 46Q40 46 40 54Q40 46 32 46Q40 46 40 38Z\' fill=\'%23A9E3CC\' opacity=\'0.5\'/%3E%3Cpath d=\'M160 25Q160 30 165 30Q160 30 160 35Q160 30 155 30Q160 30 160 25Z\' fill=\'%23B9EAD7\' opacity=\'0.55\'/%3E%3Cpath d=\'M206 95Q206 104 215 104Q206 104 206 113Q206 104 197 104Q206 104 206 95Z\' fill=\'%23A9E3CC\' opacity=\'0.36\'/%3E%3Cpath d=\'M94 132.5Q94 138 99.5 138Q94 138 94 143.5Q94 138 88.5 138Q94 138 94 132.5Z\' fill=\'%23B9EAD7\' opacity=\'0.5\'/%3E%3Cpath d=\'M30 191.5Q30 196 34.5 196Q30 196 30 200.5Q30 196 25.5 196Q30 196 30 191.5Z\' fill=\'%23A9E3CC\' opacity=\'0.45\'/%3E%3Cpath d=\'M170 193Q170 200 177 200Q170 200 170 207Q170 200 163 200Q170 200 170 193Z\' fill=\'%23B9EAD7\' opacity=\'0.42\'/%3E%3Ccircle cx=\'114\' cy=\'66\' r=\'2.2\' fill=\'%23A9E3CC\' opacity=\'0.5\'/%3E%3Ccircle cx=\'222\' cy=\'172\' r=\'1.8\' fill=\'%23A9E3CC\' opacity=\'0.42\'/%3E%3Ccircle cx=\'72\' cy=\'228\' r=\'2.2\' fill=\'%23B9EAD7\' opacity=\'0.5\'/%3E%3Ccircle cx=\'134\' cy=\'104\' r=\'1.6\' fill=\'%23A9E3CC\' opacity=\'0.42\'/%3E%3C/svg%3E"), radial-gradient(90% 46% at 82% 0%, rgba(150, 222, 196, .5), transparent 72%), linear-gradient(180deg, #F4FBF8 0%, #DDF3EA 100%); --wk-surface: rgba(255, 255, 255, .9); --wk-surface-2: rgba(46, 166, 133, .1); --wk-surface-solid: #FFFFFF; --wk-surface-solid-2: #ECF8F3; --wk-line: rgba(26, 122, 99, .14); --wk-line-2: rgba(26, 122, 99, .24); --wk-edge: inset 0 0 0 1px rgba(255, 255, 255, .92); --wk-shadow: 0 1px 2px -1px rgba(40, 140, 112, .2), 0 10px 26px -18px rgba(40, 140, 112, .5); --wk-float-shadow: 0 14px 34px -16px rgba(40, 140, 112, .5); --wk-glass: rgba(244, 251, 248, .8); --wk-ink: #28443C; --wk-ink-2: #486A60; --wk-ink-3: #6D8E83; --wk-acc: #1A7A63; --wk-acc-2: #1A7A63; --wk-acc-fill: #2EA685; --wk-acc-soft: rgba(46, 166, 133, .15); --wk-acc-grad: linear-gradient(#8FDCC0, #8FDCC0); --wk-acc-ink: #0F4F40; --wk-btn: #8FDCC0; --wk-btn-ink: #0F4F40; --wk-bad: #B14742; --wk-bad-soft: rgba(177, 71, 66, .1); --wk-scrim: rgba(30, 70, 58, .3); --wk-r: 26px; --wk-r-sm: 18px; --wk-btn-r: 999px; --wk-well: rgba(46, 166, 133, .13); --wk-cap: #FFFFFF; --wk-inset: inset 0 2px 5px rgba(24, 112, 90, .2), inset 0 -1.5px 0 rgba(255, 255, 255, .95); --wk-inset-deep: inset 0 4px 9px rgba(24, 112, 90, .3), inset 0 -2px 0 #FFFFFF; --wk-puff: inset 0 -3px 5px rgba(40, 140, 112, .2), inset 0 2px 0 #FFFFFF, 0 4px 10px -4px rgba(40, 140, 112, .45); --wk-btn-shadow: inset 0 -5px 9px rgba(38, 150, 118, .42), inset 0 2px 1px rgba(255, 255, 255, .75), 0 8px 16px -8px rgba(40, 140, 112, .6); --wk-press: 1; --wk-spring: var(--wk-spring-jelly); } html.wk[data-wos-tone="aero"] { --wk-bg0: #BDEAFF; --wk-bg1: #F3FCFF; --wk-bg: radial-gradient(90% 46% at 82% 0%, rgba(77, 199, 255, .4), transparent 72%), linear-gradient(180deg, #F3FCFF 0%, #BDEAFF 100%); --wk-acc: #055F97; --wk-acc-2: #055F97; --wk-acc-fill: #055F97; --wk-acc-soft: rgba(5, 95, 151, .12); --wk-surface-2: rgba(5, 95, 151, .08); --wk-well: rgba(5, 95, 151, .1); --wk-line: rgba(5, 95, 151, .12); --wk-line-2: rgba(5, 95, 151, .2); --wk-btn: #66D9FF; --wk-btn-ink: #07335A; --wk-acc-grad: linear-gradient(#66D9FF, #66D9FF); --wk-acc-ink: #07335A; --wk-btn-shadow: inset 0 -4px 8px rgba(5, 95, 151, .36), inset 0 1.5px 0 rgba(255, 255, 255, .78), 0 8px 16px -10px rgba(5, 95, 151, .5); } html.wk[data-wos-tone="lagoon"] { --wk-bg0: #DEDFFF; --wk-bg1: #FCF6FF; --wk-bg: radial-gradient(90% 46% at 82% 0%, rgba(194, 163, 255, .4), transparent 72%), linear-gradient(180deg, #FCF6FF 0%, #DEDFFF 100%); --wk-acc: #5944A0; --wk-acc-2: #5944A0; --wk-acc-fill: #5944A0; --wk-acc-soft: rgba(89, 68, 160, .12); --wk-surface-2: rgba(89, 68, 160, .08); --wk-well: rgba(89, 68, 160, .1); --wk-line: rgba(89, 68, 160, .12); --wk-line-2: rgba(89, 68, 160, .2); --wk-btn: #C3BCFF; --wk-btn-ink: #302062; --wk-acc-grad: linear-gradient(#C3BCFF, #C3BCFF); --wk-acc-ink: #302062; --wk-btn-shadow: inset 0 -4px 8px rgba(89, 68, 160, .36), inset 0 1.5px 0 rgba(255, 255, 255, .78), 0 8px 16px -10px rgba(89, 68, 160, .5); } html.wk[data-wos-tone="ocean"] { --wk-bg0: #E2EEF2; --wk-bg1: #F1F7F9; --wk-bg: radial-gradient(90% 46% at 82% 0%, rgba(150, 200, 220, .4), transparent 72%), linear-gradient(180deg, #F1F7F9 0%, #E2EEF2 100%); --wk-acc: #3D7A90; --wk-acc-2: #3D7A90; --wk-acc-fill: #3D7A90; --wk-acc-soft: rgba(61, 122, 144, .12); --wk-surface-2: rgba(61, 122, 144, .08); --wk-well: rgba(61, 122, 144, .1); --wk-line: rgba(61, 122, 144, .12); --wk-line-2: rgba(61, 122, 144, .2); --wk-btn: #A9D2DE; --wk-btn-ink: #143F4D; --wk-acc-grad: linear-gradient(#A9D2DE, #A9D2DE); --wk-acc-ink: #143F4D; --wk-btn-shadow: inset 0 -4px 8px rgba(61, 122, 144, .36), inset 0 1.5px 0 rgba(255, 255, 255, .78), 0 8px 16px -10px rgba(61, 122, 144, .5); }';
  (function () {
    var mq = null;
    try { mq = window.matchMedia('(prefers-color-scheme: dark)'); } catch (e) { mq = null; }
    try { var st = document.createElement('style'); st.id = 'wos-tone'; st.textContent = TONE_CSS; (document.head || document.documentElement).appendChild(st); } catch (e) { /* 略過 */ }
    var profileUrl = new URL('../design-system/desktop.css', script && script.src || location.href).href;
    function loadProfiles() {
      if (document.getElementById('wos-profile')) return;
      var link = document.createElement('link');
      link.id = 'wos-profile'; link.rel = 'stylesheet'; link.href = profileUrl;
      link.onerror = function () { link.remove(); };
      (document.head || document.documentElement).appendChild(link);
    }
    if (PAGE === 'Studio') {
      loadProfiles();
      document.addEventListener('wos:retry-profile', loadProfiles);
    }
    // 聊天用「餘溫」排版、底又是介面工作室的主題：整個聊天跟著主題的深淺（不然夜的主題配淺色系統，分類和輸入列的字會讀不到）
    function key() {
      var k = base(), d = null;
      if (PAGE !== 'Main') return k;
      try { var ls = localStorage.getItem('warmth.chat.look.style'), s = !ls || ls === 'warmth' ? JSON.parse(localStorage.getItem('warmth.os.skin') || 'null') : null; if (s && s.v === 1 && s.chat && s.chat.active) d = !!s.chat.dark; } catch (e) { d = null; }
      return d === null || d === (/^(night|deep|graphite)$/.test(k) || PROFILE_MODES[k] === 'dark') ? k : d ? 'night' : 'mist';
    }
    function base() {
      var k = ''; try { k = localStorage.getItem('warmth.ui.tone') || ''; } catch (e) { k = ''; }
      if (k === 'auto') return mq && mq.matches ? 'night' : 'mist';
      return k === 'night' || k === 'deep' || k === 'graphite' || Object.prototype.hasOwnProperty.call(PROFILE_MODES, k) || /^(violet|sakura|amber|mint|ocean|aero|lagoon)$/.test(k) ? k : 'mist';   // deep＝深夜（原本比較黑的夜）、graphite＝灰（黑白灰階）：一樣加 wk-night，kit.css 再把變數換成各自那組
    }
    // 面板透明度、背景模糊、全站強調色（介面工作室 › 配色；localStorage warmth.ui.surface，值由 os/surface.js 算好）。warmth-os.js 有同一段。
    // 只改 <html> 上的變數；簡化特效與系統的「減少透明」時，透明度與模糊不套用（kit.css 的實色才會生效）。不動 --wk-blur。
    var surfOn = [], mqT = null;
    try { mqT = window.matchMedia('(prefers-reduced-transparency: reduce)'); } catch (e) { mqT = null; }
    function surface() {
      var o = null, de = document.documentElement, out = {}, lite = false, low = false;
      try { o = JSON.parse(localStorage.getItem('warmth.ui.surface') || 'null'); lite = localStorage.getItem('yw_fx') === 'lite'; low = localStorage.getItem('warmth.lowpower') === '1'; } catch (e) { o = null; }
      if (o && o.v === 1) {
        var night = de.classList.contains('wk-night'), c = o.c && (night ? o.c.d : o.c.l), op = Number(o.op), bl = Number(o.blur), mixOk = window.CSS && CSS.supports && CSS.supports('color', 'color-mix(in srgb, red 50%, blue)');
        if (o.acc && c) Object.keys(c).forEach(function (k) { if (/^--wk-(acc(-2|-soft|-fill|-grad|-ink)?|btn(-ink|-shadow)?)$/.test(k) && /^[#a-z0-9(),.%\s-]{4,220}$/i.test(c[k]) && !/url|var|expression/i.test(c[k])) out[k] = c[k]; });
        if (low && (o.op != null || o.blur != null)) { out['--wk-surface'] = out['--wk-glass'] = 'var(--wk-surface-solid)'; out['--wk-glass-blur'] = 'none'; }   // 流暢優先：調過面板的人維持實色
        else if (!lite && !(mqT && mqT.matches)) {
          var pane = function (n) { return mixOk ? 'color-mix(in srgb, var(--wk-surface-solid) ' + n + '%, transparent)' : (night ? 'rgba(44,52,66,' : 'rgba(255,255,255,') + n / 100 + ')'; };
          // 浮在內容上面的那一層（選單、提示）疊著字，背景不夠模糊時不能太透
          if (o.op != null && op >= 50 && op <= 100) { out['--wk-surface'] = pane(op); out['--wk-glass'] = pane(Math.max(op, o.blur != null && bl < 12 ? 86 : 68)); }
          if (o.blur != null && bl >= 0 && bl <= 36) out['--wk-glass-blur'] = bl ? 'blur(' + bl + 'px) saturate(1.3)' : 'none';
        }
      }
      surfOn.forEach(function (k) { if (!(k in out)) de.style.removeProperty(k); });
      surfOn = Object.keys(out);
      if (de.toggleAttribute) de.toggleAttribute('data-wos-acc', '--wk-acc' in out);   // 主畫面自己的主色（os/skin/Home.css）也跟著換
      surfOn.forEach(function (k) { if (de.style.getPropertyValue(k) !== out[k]) de.style.setProperty(k, out[k]); });
    }
    function apply() {
      var k = key(), de = document.documentElement, was = de.classList.contains('wk-night');
      var profile = PROFILE_MODES[k];
      if (profile) loadProfiles();
      if (de.getAttribute('data-wos-tone') === k) return;
      if (toned && window.WarmthMotion && !WarmthMotion.still()) {
        de.classList.add('wm-toning');
        clearTimeout(apply.timer);
        apply.timer = setTimeout(function(){de.classList.remove('wm-toning');},WarmthMotion.ms('theme')+30);
      }
      if (profile) de.setAttribute('data-wos-profile',profile);
      else de.removeAttribute('data-wos-profile');
      de.setAttribute('data-wos-tone', k);
      if (de.classList) de.classList.toggle('wk-night', k === 'night' || k === 'deep' || k === 'graphite' || profile === 'dark');
      surface();
      // 明暗真的換了：照明暗換句子的地方（i18n.js 的 toneText）跟著更新
      if (toned && was !== de.classList.contains('wk-night')) try { document.dispatchEvent(new CustomEvent('wos:night', { detail: { night: !was } })); } catch (e) { /* 略過 */ }
    }
    var toned = false;
    apply(); surface(); toned = true;
    window.addEventListener('online', function () { if (PAGE === 'Studio' || PROFILE_MODES[key()]) loadProfiles(); });
    window.addEventListener('storage', function (e) { if (e.key === 'warmth.ui.tone' || e.key === null || (PAGE === 'Main' && (e.key === 'warmth.os.skin' || e.key === 'warmth.chat.look.style'))) apply(); if (e.key === 'warmth.ui.surface' || e.key === 'yw_fx' || e.key === 'warmth.lowpower' || e.key === null) surface(); });
    try { if (mqT) mqT.addEventListener('change', surface); } catch (e) { /* 舊瀏覽器 */ }
    try { if (mq) mq.addEventListener('change', apply); } catch (e) { /* 舊瀏覽器 */ }
  })();
  // 錯誤回報的診斷資訊：這一頁的程式錯誤也記到外殼（yw-diag.js），使用者回報時才會附上
  (function () {
    function diag() { try { return window.top !== window && window.top.YWDiag ? window.top.YWDiag : null; } catch (e) { return null; } }
    window.addEventListener('error', function (e) { var D = diag(); if (D) try { D.push({ m: e.message || '資源載入失敗', s: e.filename || (e.target && (e.target.src || e.target.href)) || '', l: e.lineno, p: PAGE }); } catch (er) { /* 略過 */ } }, true);
    window.addEventListener('unhandledrejection', function (e) { var D = diag(), r = e.reason; if (D) try { D.push({ m: 'Promise：' + (r && (r.message || r)), p: PAGE }); } catch (er) { /* 略過 */ } });
  })();

  // ---------- 外層 App ----------
  var host = null, NEST = null;
  try { if (window.parent !== window && window.parent.WarmthOS && window.parent.location.origin === location.origin) host = window.parent.WarmthOS; } catch (e) { host = null; }
  // 疊在別的畫面裡面打開（例：聊天裡的朋友圈）：用最外層的外殼；返回、回主畫面、回到原本那個畫面都只是收起這一層
  if (!host) try {
    var PW = window.parent, T = window.top;
    if (PW !== window && PW.WOS && PW.WOS.nestHost && T.WarmthOS && T.location.origin === location.origin) {
      NEST = PW.WOS.nestHost(window);
      if (NEST) {
        var nestNav = function (url, opts) {
          var u = null; try { u = new URL(url, location.href); } catch (e) { u = null; }
          var pg = u ? (u.pathname.split('/').pop() || '').replace(/\.dc\.html$|\.html$/, '') : '';
          if (pg === 'Home' && NEST.embedded) return T.WarmthOS.nav(url, opts);   // 嵌在分頁裡的（聊天的「角色」）：回主畫面就是真的回主畫面
          if (pg === 'Main' && isChatPanel(PAGE) && isChatPanel(NEST.parentPage) && PW.WOS.nestParent === 'Main') {
            // A role profile reached via the stars can open its conversation
            // in the *existing* chat. Uncover it instead of launching Main twice.
            NEST.close();
            PW.WOS.back();
            return true;
          }
          if (pg === NEST.parentPage || pg === 'Home' || pg === PAGE) { NEST.close(); return true; }
          return T.WarmthOS.nav(url, opts);
        };
        host = Object.create(T.WarmthOS, {
          nav: { value: nestNav }, back: { value: function () { NEST.close(); } }, home: { value: function () { if (NEST.embedded && T.WarmthOS.home) T.WarmthOS.home(); else NEST.close(); } },
          depth: { get: function () { return 1; } }, navStart: { value: function () {} }, nested: { value: true },
          screenReady: { value: function () { try { if (NEST.ready) NEST.ready(); } catch (e) {} } }
        });
      }
    }
  } catch (e) { host = host || null; }
  // App 配樂：一載入就請外殼聽這個畫面的點擊（不用等圖片、字型都載完），第一下點擊就能放音樂
  try { var OSTW = window.top.WarmthOST; if (OSTW && OSTW.hookFrame) OSTW.hookFrame(window); } catch (e) {}
  // 靈動島：這個畫面用到麥克風／相機時亮燈（只看「使用中」，不碰聲音與畫面內容）
  try { var IW = NEST ? window.top : window.parent; if (host && IW.WarmthIsland) IW.WarmthIsland.wrapMedia(window, PAGE); } catch (e) {}

  // ---------- 被外殼收起來（最近用過的 App 先留著，再打開直接接著用）：停掉還在播的聲音 ----------
  var playing = new Set();
  try {
    var MP = HTMLMediaElement.prototype, op = MP.play;
    if (!MP.__wosBridge) {
      // 音訊播放結束就釋放參照，避免逐則朗讀時累積 Audio 元素。重播會重新加入。
      function releaseMedia() {
        if (this.paused || this.ended || this.error) playing.delete(this);
      }
      MP.play = function () {
        var media = this, result = op.apply(media, arguments);
        playing.add(media);
        ['pause', 'ended', 'error', 'emptied'].forEach(function (name) {
          media.addEventListener(name, releaseMedia);
        });
        if (result && result.catch) result.catch(function () { releaseMedia.call(media); });
        return result;
      };
      Object.defineProperty(MP, '__wosBridge', { value: true });
    }
  } catch (e) { /* 略過 */ }
  // ---------- 看不見的時候不畫：被收到背景（park）或被別的 App 蓋住（cover）時，CSS 動畫暫停（bridge.css）、
  //            requestAnimationFrame 的回呼先排隊，露出來時一次放出（畫面停在原本那一格，接著動）。
  //            計時器（setTimeout／setInterval）不動：AI 請求、一起看搭話、桌遊輪流發言、提醒都靠它們 ----------
  var HTML = document.documentElement, parkedNow = false, coveredNow = false;
  var nativeRaf = window.requestAnimationFrame, nativeCaf = window.cancelAnimationFrame;
  var rafQ = new Map(), rafSeq = 0;   // 排隊中的回呼：假 id（負數）→ 回呼
  var gated = function () { return parkedNow || coveredNow; };
  var gateTick = function () {};   // 下面的根元素監看接上
  if (nativeRaf) {
    window.requestAnimationFrame = function (cb) {
      if (!gated()) return nativeRaf.call(window, cb);
      var id = --rafSeq; rafQ.set(id, cb); return id;
    };
    window.cancelAnimationFrame = function (id) { if (id < 0) { rafQ.delete(id); return; } return nativeCaf.call(window, id); };
  }
  function flushRaf() {
    if (!rafQ.size || gated()) return;
    nativeRaf.call(window, function (t) {
      if (gated()) return;   // 放出來之前又被蓋住：留在佇列
      var q = rafQ; rafQ = new Map();
      q.forEach(function (cb) { try { cb(t); } catch (e) { setTimeout(function () { throw e; }, 0); } });
    });
  }
  // 疊在這個畫面裡的那一層（聊天裡的朋友圈）：這個畫面看不見、或那一層收起來了，那一層也看不見
  function nestSync() {
    syncDocumentCover();
    embedSync();
    var n = nest; if (!n) return;
    var w = null; try { w = n.fr.contentWindow; } catch (e) { w = null; }
    if (!w) return;
    var cov = coveredNow || !n.open;
    if (n.cov !== cov) { n.cov = cov; try { w.dispatchEvent(new CustomEvent(cov ? 'wos:cover' : 'wos:uncover')); } catch (e) {} }
    if (n.park !== parkedNow) { n.park = parkedNow; try { w.dispatchEvent(new CustomEvent(parkedNow ? 'wos:park' : 'wos:unpark')); } catch (e) {} }
  }
  // Home and chat can each have thousands of descendants. Mark only CSS
  // animation owners, including pseudo-element hosts. No retained node list
  // or style reads when navigating. Other pages keep the full pause rule.
  var trackMotion = (PAGE === 'Home' || PAGE === 'Main') && !!document.getAnimations && !!window.CSSAnimation;
  function markMotion(el) {
    if (trackMotion && el && el.hasAttribute && !el.hasAttribute('data-wos-motion')) el.setAttribute('data-wos-motion','');
  }
  function pauseEffects() {
    if (!trackMotion) HTML.classList.toggle('wos-pause-all', gated());
  }
  // A nested page can receive wos:shown while it is still behind its parent.
  // Publish only real visibility changes. bindHost pairs eviction, pagehide
  // and a possible bfcache restore with the same owner.
  function onVisibility(change) {
    const owner=checkedDraftOwner();
    const events=['visibilitychange','wos:shown','wos:hidden','wos:covered','wos:uncovered'];
    let active;
    function emit(next) {
      if (active===next) return;
      active=next;
      change(next);
    }
    function update() {
      emit(!detached && !gated() && !documentCovered && !document.hidden && (!host || TOP.WarmthOS?.visible !== false) && owner!==null &&
        checkedDraftOwner()===owner && (!NEST?.visible || NEST.visible()));
    }
    const stop=bindHost(()=>{
      events.forEach(type=>document.addEventListener(type,update));
      if (host) TOP.addEventListener('wos:shell-visible',update);
      window.addEventListener('pageshow',update);
      update();
      return ()=>{
        events.forEach(type=>document.removeEventListener(type,update));
        if (host) TOP.removeEventListener('wos:shell-visible',update);
        window.removeEventListener('pageshow',update);
        emit(false);
      };
    });
    const off=onOwnerChange(stop);
    return ()=>{ off(); stop(); };
  }
  // Pause the inbox as well as the feed/planet panel beneath another
  // chat panel. The top frame keeps its own subscriptions and gestures.
  var documentCovered = false;
  function syncDocumentCover() {
    var hidden = coveredNow || !!((PAGE === 'Main' || isChatPanel(PAGE)) && nest?.open && isChatPanel(nest.page));
    if (documentCovered === hidden) return;
    documentCovered = hidden;
    HTML.classList.toggle('wos-covered', hidden);
    try { document.dispatchEvent(new CustomEvent(hidden ? 'wos:covered' : 'wos:uncovered')); } catch (e) {}
  }
  function setCovered(v) {
    if (v === coveredNow) return;
    coveredNow = v;
    pauseEffects();
    nestSync();
    gateTick();
    flushRaf();
  }
  function setParked(v, reopening) {
    if (v === parkedNow) return;
    parkedNow = v;
    // A park/unpark pair in one task never paints an intermediate frame.
    if (!reopening) {
      HTML.classList.toggle('wos-parked', v);
      pauseEffects();
    }
    nestSync();
    gateTick();
    flushRaf();
  }
  // 點擊當下順便解鎖外殼的接手播放器（iPhone：沒在點擊當下播過的 <audio> 之後不能自己開始播；手指點的是這一頁，外殼收不到）
  (function () {
    var done = false;
    function un(event) {
      // 程式點擊無法授予音訊播放權。等頁內真的收到第一個手勢再通知外殼。
      if (done || !event.isTrusted) return;
      try { var M = window.parent && window.parent !== window && window.parent.WarmthOS && window.parent.WarmthOS.music; if (M && M.unlock) M.unlock(); else done = true; } catch (e) { done = true; }
    }
    ['pointerdown', 'touchend', 'click', 'keydown'].forEach(function (ev) { document.addEventListener(ev, un, true); });
  })();
  window.addEventListener('wos:cover', function () { setCovered(true); });
  window.addEventListener('wos:uncover', function () { setCovered(false); });
  window.addEventListener('wos:park', function (event) {
    setParked(true, event.detail?.reopening);
    // 畫面說自己在背景還要放聲音（一起聽正在放歌：window.__wosKeep() 回 true）：不停它的聲音，外殼也會先留著這個畫面
    var keep = false; try { keep = typeof window.__wosKeep === 'function' && !!window.__wosKeep(); } catch (e) { keep = false; }
    if (!keep) {
      playing.forEach(function (m) { try { if (!m.paused) m.pause(); } catch (e) {} });
      playing.clear();
      try { Array.prototype.forEach.call(document.querySelectorAll('audio,video'), function (m) { if (!m.paused) m.pause(); }); } catch (e) {}
    }
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
    try { document.dispatchEvent(new CustomEvent('wos:hidden')); } catch (e) {}
  });
  window.addEventListener('wos:unpark', function () { setParked(false); try { document.dispatchEvent(new CustomEvent('wos:shown')); } catch (e) {} });

  // ---------- 看不見的動畫先歇著：藏起來的那一層（visibility:hidden、透明度 0、display:none 的來電卡、紅包、通話畫面…）
  //            裡面的循環動畫，瀏覽器照樣每一格都算（動到陰影、背景位置的還要每一格重畫）。找到就暫停，露出來接著動。
  //            只管「無限循環」的 CSS 動畫；一次性的進場動畫、頁面用 JS 開的動畫、頁面自己暫停的都不碰。
  //            自己或外層正在用動畫改透明度／visibility（閃爍、淡入淡出）的不算藏起來 ----------
  (function () {
    if (!document.getAnimations || !window.CSSAnimation) return;
    var held = new Set(), kfMemo = new Map(), queued = 0;
    // Home and Main install this listener in the parser, before any of
    // their content. No need to flush layout to discover a first effect.
    // Late or embedded scripts may already have missed animationstart.
    const early = trackMotion && document.readyState === 'loading' &&
      !document.body && script?.parentElement === document.head;
    let possible = !early;
    function fades(a) {   // 這個動畫會不會動到透明度／visibility → 1 透明度、2 visibility、3 都有
      var ef = a.effect, k = a.animationName || ('~' + (a.transitionProperty || ''));
      if (a.transitionProperty) return a.transitionProperty === 'opacity' ? 1 : a.transitionProperty === 'visibility' ? 2 : a.transitionProperty === 'all' ? 3 : 0;
      if (kfMemo.has(k)) return kfMemo.get(k);
      var v = 0; try { ef.getKeyframes().forEach(function (kf) { if ('opacity' in kf) v |= 1; if ('visibility' in kf) v |= 2; }); } catch (e) { v = 3; }
      if (kfMemo.size >= 160) kfMemo.delete(kfMemo.keys().next().value);
      kfMemo.set(k, v); return v;
    }
    // Only watch elements that can hide an infinite CSS effect, including
    // ancestors shared by several effects. Never observe the chat subtree.
    let observed = new Set();
    const changes = window.MutationObserver && new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'attributes') {
          if (record.oldValue !== record.target.getAttribute(record.attributeName)) { soon(); return; }
        } else {
          for (const node of record.removedNodes) if (observed.has(node)) { soon(); return; }
        }
      }
    });
    function watchLoops(nodes, running) {
      // Stylesheets can also change through CSSOM without a DOM event.
      // Keep a sparse fallback only while an effect needs monitoring.
      if (!running && periodic) { clearInterval(periodic); periodic = 0; }
      if (running && !periodic) periodic = setInterval(soon, changes ? 6000 : 1500);
      if (changes && (observed.size !== nodes.size || [...nodes].some(n => !observed.has(n)))) {
        changes.disconnect();
        const opts = {childList:true, attributes:true, attributeOldValue:true,
          attributeFilter:['class','style','hidden','open','aria-hidden','inert','data-state']};
        for (const n of nodes) changes.observe(n, opts);
      }
      observed = nodes;
    }
    function scan() {
      queued = 0;
      if (!visible()) return;   // 整頁看不見時 bridge.css 已經全部暫停
      var list; try { list = document.getAnimations(); } catch (e) { return; }
      if (!list.length) { possible=false; held.clear(); watchLoops(new Set(), false); return; }
      var fadeO = new Set(), fadeV = new Set(), cs = new Map(), i, a, t;
      for (i = 0; i < list.length; i++) {
        a = list[i]; t = a.effect && a.effect.target; if (!t || a.playState === 'finished' || a.playState === 'idle') continue;
        if (a instanceof window.CSSAnimation) markMotion(t);
        var fl = fades(a); if (fl & 1) fadeO.add(t); if (fl & 2) fadeV.add(t);
      }
      var style = function (n) { var c = cs.get(n); if (!c) { c = getComputedStyle(n); cs.set(n, c); } return c; };
      var seen = function (el) {
        if (!el.isConnected || !el.getClientRects().length) return false;   // display:none
        var animV = false;
        for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
          if (fadeV.has(n)) animV = true;
          if (!fadeO.has(n) && style(n).opacity === '0') return false;
        }
        return animV || style(el).visibility === 'visible';
      };
      var keep = new Set(), nodes = new Set(), running = false;
      for (i = 0; i < list.length; i++) {
        a = list[i]; if (!(a instanceof window.CSSAnimation)) continue;
        t = a.effect && a.effect.target; if (!t) continue;
        var mine = held.has(a);
        if (!mine && a.effect.getComputedTiming().iterations !== Infinity) continue;
        for (var node = t; node && node.nodeType === 1 && !nodes.has(node); node = node.parentElement)
          nodes.add(node);
        if (!mine && a.playState !== 'running') continue;
        running = true;
        var vis = seen(t);
        if (!vis) { if (a.playState === 'running') { try { a.pause(); } catch (e) { continue; } } keep.add(a); }
        else if (mine && a.playState === 'paused') {
          // 露出來了：頁面的 CSS 沒有要它暫停才接著動（唱片停著不轉那種，留給頁面自己管）
          var ps = ''; try { ps = getComputedStyle(t, a.effect.pseudoElement || null).animationPlayState; } catch (e) { ps = ''; }
          if (ps.indexOf('paused') < 0) { try { a.play(); } catch (e) {} }
        }
      }
      held = keep;
      possible = nodes.size > 0;
      watchLoops(nodes, running || (!changes && nodes.size > 0));
    }
    // getAnimations() can force a style flush. Coalesce a burst of changes and
    // run after a paint in idle time, away from the first frame of navigation.
    var last = 0, pending = 0, idle = 0, periodic = 0, frame = null;
    function cancelFrame() {
      if (frame !== null) nativeCaf.call(window,frame);
      frame = null;
    }
    function stopScan() {
      clearInterval(periodic);
      cancelFrame();
      changes?.disconnect();
      observed.clear();
      clearTimeout(pending);
      if (idle) window.cancelIdleCallback?.(idle);
      periodic = pending = idle = queued = 0;
    }
    function visible() { return !detached && !gated() && !document.hidden; }
    function runScan() {
      cancelFrame();
      idle = pending = queued = 0;
      if (!visible()) return;
      last = Date.now();
      scan();
    }
    function soon() {
      if ((early && !possible) || queued || !visible()) return;
      queued = 1;
      pending = setTimeout(function () {
        pending=0;
        if (!visible()) { queued=0; return; }
        if (window.requestIdleCallback && window.cancelIdleCallback)
          idle=window.requestIdleCallback(runScan,{timeout:360});
        else if (nativeRaf && nativeCaf) {
          // In WebKit, wait for the next paint instead of synchronously
          // flushing a just-updated desktop. Bound the wait in a slow frame.
          pending=setTimeout(runScan,360);
          frame=nativeRaf.call(window,()=>{
            frame=null;
            clearTimeout(pending);
            pending=setTimeout(runScan,0);
          });
        } else runScan();
      }, Math.max(50,180-(Date.now()-last)));
    }
    function watch(event) {
      if (!visible()) { stopScan(); return; }
      if (early && event?.type==='pageshow' && !event.persisted) return;
      soon();
    }
    function changed(e) {
      if (e.type==='animationstart') { possible=true; markMotion(e.target); }
      else if (!observed.size) return;
      // Typing into an editor doesn't change the visibility of ambient effects.
      // Newly created effects are picked up by animationstart.
      if (e.type==='keyup' && e.target?.matches?.('input,textarea,[contenteditable]')) return;
      if (e.type.startsWith('transition') && !/^(opacity|visibility|display|transform|translate|scale|content-visibility)$/.test(e.propertyName)) return;
      soon();
    }
    ['transitionrun','transitionend','animationstart','animationcancel','animationend','click','pointerup','keyup'].forEach(function (ev) {
      document.addEventListener(ev,changed,true);
    });
    ['wos:uncovered','wos:covered','visibilitychange'].forEach(ev=>document.addEventListener(ev,watch));
    ['wos:unpark','wos:park','pageshow'].forEach(ev=>window.addEventListener(ev,watch));
    window.addEventListener('pagehide',stopScan);
    window.addEventListener('resize', soon);
    window.addEventListener('wos:discard', stopScan);
    watch();
    window.__wosRest = { scan: scan, held: function () { return held.size; } };
  })();

  // ---------- 等比縮放 ----------
  var root = null;
  // 螢幕大小 → 畫面比例與設計稿寬度（外殼 warmth-os.js 的 geom() 用同一套算法，兩邊要一起改）
  //   手機直拿（寬 < 600）：寬度對齊，等比放大，高度往下延伸（原本的做法）
  //   平板、電腦、手機橫拿：照螢幕高度決定比例，設計稿往兩邊加寬填滿螢幕（最寬 DW_MAX），不再是置中的小手機
  var DW_MAX = 820, S_MAX = 1.5;
  // 主畫面是一頁一頁 390 寬的格子（圖示、小工具用 390 座標擺），不能拉寬：平板、電腦改成一次顯示兩頁（像 iPad）
  var PAGED = { Home: 1 }[PAGE] === 1;
  // 聊天換成通訊軟體那幾款（LINE、微信、Discord…）時，聊天和朋友圈照手機本來的寬度排，字和頭像不跟著放大：這樣才跟真的一樣大
  var REAL = { Main: 1, FirstChat: 1, Moments: 1 }[PAGE] === 1;
  function phoneW(W) { return REAL && W > DESIGN_W && HTML.getAttribute('data-chat-kit') === 'app' ? W : DESIGN_W; }
  function sizing(W, H) {
    if (W < 600) {
      var pw = phoneW(W), s0 = W / pw, h0 = H / s0, x0 = 0, kb = kbOpen(W, H);
      // 手機鍵盤跳出來時（寬度不變、高度突然少一大截）：照寬度縮放、畫面變矮就好，不要整頁縮小、右邊空一塊
      if (h0 < MIN_H && !kb) { s0 = H / MIN_H; h0 = MIN_H; x0 = (W - pw * s0) / 2; }
      // 主畫面的 Dock 和頁點擺在 844 高的位置：瀏覽器網址列／導覽列把畫面變矮時，整頁照高度縮小，Dock 才不會被切掉
      if ((PAGED || TALL) && h0 < DESIGN_H && !kb) { s0 = H / DESIGN_H; h0 = DESIGN_H; x0 = (W - pw * s0) / 2; }
      return { s: s0, h: h0, x: x0, dw: pw };
    }
    var sMin = Math.min(1, H / MIN_H);
    var s = Math.max(sMin, Math.min(H / DESIGN_H, S_MAX));
    if (PAGED) {                      // 主畫面的 Dock 擺在 844 高的位置：整頁高度要放得下，比例照高度算
      s = Math.min(H / DESIGN_H, S_MAX);
      var k = Math.max(1, Math.min(2, Math.floor(W / s / DESIGN_W)));
      return { s: s, h: H / s, x: Math.max(0, (W - k * DESIGN_W * s) / 2), dw: k * DESIGN_W };
    }
    var dw = Math.max(DESIGN_W, Math.min(W / s, DW_MAX));
    return { s: s, h: H / s, x: Math.max(0, (W - dw * s) / 2), dw: dw };
  }
  // 畫面置中時，兩邊對齊整數像素（比例最多小千分之五）：落在小數上的話，邊緣會混進底色，變成一條深色細線
  function snap(g, W, H) {
    if (!(g.x > 0)) return g;
    var x = Math.ceil(g.x), s = (W - 2 * x) / g.dw;
    return { s: s, h: H / s, x: x, dw: g.dw };
  }
  // 記住同一個寬度下見過最高的高度；寬度沒變、高度少了 120px 以上，就是鍵盤（或輸入法的工具列）蓋上來了
  var kbW = 0, kbMaxH = 0;
  function kbOpen(W, H) {
    if (W !== kbW) { kbW = W; kbMaxH = H; return false; }
    if (H > kbMaxH) kbMaxH = H;
    return kbMaxH - H >= 120;
  }
  function setVar(style, key, value) {
    if (style.getPropertyValue(key) !== value) style.setProperty(key, value);
  }
  // A full-width Home or inbox has no margins. Don't force a style read
  // during mount. Rotation or split view can expose the sides later.
  var trackMargins = PAGED || PAGE === 'Main', hasMargins = false;
  function fit() {
    var W = window.innerWidth || DESIGN_W, H = window.innerHeight || DESIGN_H, g;
    // 螢幕屬於哪一類：頁面可以用 html[data-wos-size="desk"] 這樣寫自己的版面
    var size = W >= 1024 ? 'desk' : W >= 600 ? 'tab' : 'phone';
    if (HTML.getAttribute('data-wos-size') !== size) HTML.setAttribute('data-wos-size', size);
    if (FLEX) {                       // 自己排版：不縮放，整個視窗就是畫布
      if (!HTML.classList.contains('wos-flex')) HTML.classList.add('wos-flex');
      g = { s: 1, h: H, x: 0, dw: W };
    } else g = snap(sizing(W, H), W, H);
    var st = document.documentElement.style;
    setVar(st, '--wos-s', String(g.s));
    setVar(st, '--wos-h', g.h.toFixed(2) + 'px');
    setVar(st, '--wos-x', g.x.toFixed(2) + 'px');
    setVar(st, '--wos-vh', g.h.toFixed(2));
    setVar(st, '--wos-dw', g.dw.toFixed(2) + 'px');
    document.documentElement.classList.toggle('wos-wide', !FLEX && g.dw > DESIGN_W + 1 && W >= 600);
    if (trackMargins) {
      var before = hasMargins;
      hasMargins = g.x > 0;
      if (root && hasMargins && !before) sideBg(true);
    }
  }
  // 平板兩旁露出來的底：跟畫面同一個顏色。開場主題的材質、換配色是後來才到的，到了要再量一次，不然兩邊會停在舊的顏色
  var sideWas = '';
  function sideBg(again) {
    if (!root || (trackMargins && !hasMargins)) return;
    try {
      var H = document.documentElement, bg = getComputedStyle(root).backgroundColor, m = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(bg);
      var none = !bg || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent';
      if (none && !H.hasAttribute('data-dmat')) { if (again && sideWas && H.style.getPropertyValue('--wos-bg').trim() === sideWas) { H.style.removeProperty('--wos-bg'); sideWas = ''; } return; }
      // 材質的底是由上到下的漸層：兩旁用同一條，中間那欄就沒有邊
      if ((m || none) && H.hasAttribute('data-dmat')) {
        var cs = getComputedStyle(H), b1 = cs.getPropertyValue('--wk-bg1').trim(), b0 = cs.getPropertyValue('--wk-bg0').trim();
        var hex = none ? b1.toLowerCase() : '#' + [m[1], m[2], m[3]].map(function (n) { return ('0' + (+n).toString(16)).slice(-2); }).join('');
        if (b0 && b1 && hex === b1.toLowerCase()) bg = 'linear-gradient(180deg, ' + b1 + ', ' + b0 + ')';
      }
      if (/^rgba\(0, 0, 0, 0\)$|^transparent$|^$/.test(bg)) return;
      // 頁面自己指定過兩旁的顏色（月汐、時空書信…）就照它的，只換自己量過的那一個
      var now = H.style.getPropertyValue('--wos-bg').trim();
      if (again && now !== sideWas) return;
      H.style.setProperty('--wos-bg', bg); sideWas = H.style.getPropertyValue('--wos-bg').trim();
    } catch (e) {}
  }
  function findRoot() {
    if (root && root.isConnected) return root;
    // Explicit DC roots can be fitted before measuring. Keep the original
    // size-based lookup for documents without a root marker.
    var explicit = document.querySelector('#dc-root > .sc-host > div[data-wos-root]');
    root = explicit && explicit.dataset.wosRoot === PAGE ? explicit : null;
    // Standalone pages with an explicit marker also have no need to
    // measure up to 400 siblings, including when using a fixed canvas.
    if (!root) root = document.querySelector('body > div[data-wos-root]');
    // The DC renderer replaces x-dc with an empty container before it
    // attaches the app. No canvas exists yet. Let the childList observer
    // wake us when it mounts instead of measuring every temporary node.
    if (!root && document.querySelector('script[data-dc-static],script[src$="lib/dc-runtime.js"]')) {
      var mount = document.getElementById('dc-root');
      if (!mount || !mount.firstElementChild) return null;
    }
    var all = !root && document.body ? document.body.querySelectorAll('div') : [];
    for (var i = 0; i < all.length && i < 400; i++) {
      var el = all[i];
      if (el.offsetWidth === DESIGN_W && el.offsetHeight === DESIGN_H) { root = el; break; }
    }
    // DC 執行環境外面還包了 #dc-root／.sc-host，往裡找到設計稿真正的根元素
    var guard = 0;
    while (root && guard++ < 6 && (root.id === 'dc-root' || root.classList.contains('sc-host'))) {
      var next = null;
      for (var c = root.firstElementChild; c; c = c.nextElementSibling) {
        if (c.tagName === 'DIV' && c.offsetWidth === DESIGN_W) { next = c; break; }
      }
      if (!next) break;
      root = next;
    }
    if (root && (root.id === 'dc-root' || root.classList.contains('sc-host'))) root = null; // 還沒畫好，等下一次
    if (root) {
      root.classList.add('wos-fit');
      sideBg();
      fit();
      // Use the real document's clock, even when the initial about:blank
      // frame has been replaced before the outer shell can bind a listener.
      if (PAGE === 'Home') try { performance.mark('warmth:home:mounted'); } catch {}
      document.dispatchEvent(new CustomEvent('wos:mounted', { detail: { root: root } }));
      // 轉接器（例如聊天的微信風格、開場動畫）先跑完、蓋好自己的畫面，才告訴外殼可以顯示，舊畫面就不會閃一下。
      // 轉接器還在載別的檔案時可以用 WOS.hold(promise) 請外殼多等一下（最多 1.5 秒）
      afterMounted(function () {
        var done = false, go = function () { if (done) return; done = true; if (host && host.screenReady) try { host.screenReady(PAGE, document.title, window); } catch (e) {} };
        if (!holds.length) { go(); return; }
        var expiry = setTimeout(go, 1500);
        var ready = function () { clearTimeout(expiry); go(); };
        Promise.all(holds.splice(0).map(function (p) {
          return Promise.resolve(p).catch(function () {});
        })).then(ready, ready);
      });
    }
    return root;
  }
  fit();
  window.addEventListener('resize', fit);
  if (REAL) window.addEventListener('wcs:change', fit);
  // React 會在更新牆紙、編輯模式時重寫 class。只看根元素的 class 與
  // 上層容器的直接子節點。趕在下一幀前補回比例，不輪詢，也不監看訊息列表。
  var fitStopped = false;
  var mo = new MutationObserver(watch);
  var fitChanges = new MutationObserver(function () {
    if (fitStopped) return;
    if (!root || !root.isConnected) { fitChanges.disconnect(); watch(); return; }
    if (!root.classList.contains('wos-fit')) root.classList.add('wos-fit');
  });
  function watch() {
    if (fitStopped || !document.body) return;
    if (!findRoot()) {
      mo.observe(document.body, { childList: true, subtree: true });
      return;
    }
    mo.disconnect();
    if (gated() || document.hidden) return;
    if (!root.classList.contains('wos-fit')) root.classList.add('wos-fit');
    fitChanges.observe(root, { attributes: true, attributeFilter: ['class'] });
    for (var p = root.parentElement; p && p !== HTML; p = p.parentElement)
      fitChanges.observe(p, { childList: true });
  }
  if (document.body) watch(); else document.addEventListener('DOMContentLoaded', watch, { once: true });
  // 根元素是 overflow:hidden 的固定畫布，本來不會捲；但 focus()／scrollIntoView（鍵盤彈出、點到靠邊的按鈕）
  // 會把它偷偷捲走，整個畫面就歪到一邊、拉不回來。捲到了就馬上歸零（畫布自己會捲的頁面不動）
  document.addEventListener('scroll', function (ev) {
    var t = ev.target;
    if (!root || t !== root || (!t.scrollTop && !t.scrollLeft)) return;
    var ov = getComputedStyle(t); if (!/hidden|clip/.test(ov.overflowX + ov.overflowY)) return;
    t.scrollTop = 0; t.scrollLeft = 0;
  }, true);
  gateTick = function () {
    fitChanges.disconnect();
    if (!gated() && !document.hidden) watch();
  };
  window.addEventListener('wos:discard', function () {
    fitStopped = true;
    mo.disconnect();
    fitChanges.disconnect();
    document.removeEventListener('visibilitychange', gateTick);
  }, { once: true });

  document.addEventListener('visibilitychange', gateTick);
  // ---------- 共用提示與底部抽屜。各頁沿用原來的節點、樣式、動作名稱與事件委派 ----------
  // 文字參數只進 textContent。舊版字串範本只接受明確標示的圖示片段。
  function uiButton(parent, label, action, cls) {
    var button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.className = cls || '';
    button.onclick = action;
    parent.append(button);
    return button;
  }
  function uiDialog(label, cls) {
    var dialog = document.createElement('dialog');
    dialog.className = cls || '';
    dialog.setAttribute('aria-label',label);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    return dialog;
  }
  function uiField(parent, label, value, limit) {
    var field = document.createElement('input');
    field.type = 'text';
    field.setAttribute('aria-label',label);
    field.placeholder = label;
    field.value = value || '';
    field.maxLength = limit;
    parent.append(field);
    return field;
  }
  function uiList(parent, values, render) {
    var list = document.createElement('div');
    list.setAttribute('role','list');
    for (var value of values) {
      var item = document.createElement('div');
      item.setAttribute('role','listitem');
      render(item,value);
      list.append(item);
    }
    parent.append(list);
    return list;
  }
  function uiEscape(x) {
    return String(x ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function uiVoiceBar(bars) {
    return '<i class="vk-btn" aria-hidden="true"><svg class="vk-ic-play" viewBox="0 0 24 24"><path d="M8.5 5.6v12.8a.8.8 0 0 0 1.2.7l10.4-6.4a.8.8 0 0 0 0-1.4L9.7 4.9a.8.8 0 0 0-1.2.7z"/></svg><svg class="vk-ic-stop" viewBox="0 0 24 24"><path d="M8 6.5h3v11H8zM13 6.5h3v11h-3z"/></svg></i>' +
        '<span class="vk-wave" aria-hidden="true">' + bars.map(function (b) { return '<i style="height:' + b.h + 'px;background-position:-' + b.x + 'px 0"></i>'; }).join('') + '</span>';
  }
  function uiLoading(text, cls, iconHTML) {
    return '<div class="'+uiEscape(cls)+'" role="status" aria-live="polite">'+(iconHTML || '')+uiEscape(text || '讀取中…')+'</div>';
  }
  function uiRoleCard(c, cls, portraitClass, textClass, portraitHTML, subtitle) {
    return '<button type="button" class="'+uiEscape(cls)+'" data-a="open" data-id="'+uiEscape(c.id)+'"><span class="'+
      uiEscape(portraitClass)+'">'+portraitHTML+'</span><span class="'+uiEscape(textClass)+'"><b>'+uiEscape(c.name)+
      '</b><small>'+uiEscape(subtitle)+'</small></span></button>';
  }
  function bindNotice(el, duration) {
    var timer;
    if (!el.hasAttribute('role')) el.setAttribute('role', 'status');
    if (!el.hasAttribute('aria-live')) el.setAttribute('aria-live', 'polite');
    function hide() {
      clearTimeout(timer);
      el.classList.remove('on');
    }
    function show(message, ms) {
      clearTimeout(timer);
      el.textContent = message;
      el.classList.add('on');
      timer = setTimeout(hide, ms > 0 ? ms : duration || 2600);
    }
    show.hide = hide;
    return show;
  }
  var defaultNotice;
  function toast(msg, ms) {
    if (!document.body) return;
    if (!defaultNotice) {
      var el = document.createElement('div');
      el.className = 'wos-toast';
      document.body.appendChild(el);
      defaultNotice = bindNotice(el);
    }
    defaultNotice(msg, ms);
  }

  // 僅 body、foot 接受頁面已轉義的 HTML 範本。標籤、遮罩動作和類別用 DOM 屬性設定。
  function bindSheet(wrap, options) {
    var prefix = options.prefix, timer = 0, opener = null, closing = null;
    const motion=window.WarmthMotion;
    function focus(el) {
      if (el && el.isConnected) el.focus({preventScroll:true});
    }
    function controls(panel) {
      var all = panel.querySelectorAll('a[href],button,input,textarea,select,[tabindex],[contenteditable="true"]');
      var visible = Array.from(all).filter(function (el) {
        return el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert]') &&
          el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
      });
      // 已選取的單選群組只有一個 Tab 停駐點。
      return visible.filter(function (el) {
        if (el.type !== 'radio' || !el.name || el.checked) return true;
        return !visible.some(function (other) {
          return other.type === 'radio' && other.name === el.name && other.form === el.form && other.checked;
        });
      });
    }
    function keepTab(e) {
      if (e.key !== 'Tab' || e.defaultPrevented) return;
      var panel = e.currentTarget, list = controls(panel);
      var index = list.indexOf(document.activeElement);
      if (index < 0 || (e.shiftKey ? index === 0 : index === list.length - 1)) {
        e.preventDefault();
        focus(list[e.shiftKey ? list.length - 1 : 0] || panel);
      }
    }
    function open(body, foot, label) {
      clearTimeout(timer); timer = 0;
      if (closing) {
        const old=closing;closing=null;
        for (const animation of old) animation?.cancel();
      }
      if (wrap.hidden || !wrap.contains(document.activeElement)) opener = document.activeElement;
      var shade = document.createElement('div'), panel = document.createElement('div');
      shade.className = prefix + '-dim';
      shade.dataset.a = options.dismiss || 'close';
      panel.className = prefix + '-sheet';
      if (motion) {
        // Keep the component's own keyframes, including centred tablet
        // dialogs. The host controls timing and accessibility preferences.
        panel.style.animationDuration='var(--wm-sheet,380ms)';
        panel.style.animationTimingFunction='var(--wm-bound,ease-out)';
        shade.style.animationDuration='var(--wm-notification,280ms)';
        shade.setAttribute('data-wm-sheet-shade','');
      }
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      panel.setAttribute('aria-label', label || '選項');
      panel.tabIndex = -1;
      var content = document.createElement('div');
      content.className = prefix + '-sbody';
      content.innerHTML = body;
      panel.appendChild(content);
      if (foot) panel.insertAdjacentHTML('beforeend', foot);
      panel.addEventListener('keydown', keepTab);
      wrap.replaceChildren(shade, panel);
      wrap.classList.remove('out');
      wrap.hidden = false;
      // 編輯開場白時先聚焦對話框，以免手機鍵盤蓋住預覽。
      focus((options.focusFirst && controls(panel)[0]) || panel);
    }
    function finish() {
      timer = 0;
      var restore = wrap.contains(document.activeElement) || document.activeElement === document.body;
      wrap.hidden = true;
      wrap.replaceChildren();
      wrap.classList.remove('out');
      var target = opener; opener = null;
      if (restore) focus(target);
    }
    function close() {
      if (wrap.hidden) return false;
      if (timer || closing) return true;
      var ms = options.exitMs;
      if (!ms || motion?.still()) { finish();return true; }
      const panel=wrap.lastElementChild, shade=wrap.firstElementChild;
      if (motion && panel?.animate && shade && panel!==shade) {
        // A close during entry starts at the currently composited pose.
        // Opening a new sheet in this wrapper supersedes both old finishes.
        const css=getComputedStyle(panel), start={transform:css.transform,opacity:css.opacity};
        const dim=getComputedStyle(shade).opacity, centred=getComputedStyle(wrap).alignItems==='center';
        panel.style.animation=shade.style.animation=panel.style.transition=shade.style.transition='none';
        wrap.classList.add('out');
        const end=centred ? {transform:'scale(.96)',opacity:0} : {transform:'translate3d(0,100%,0)',opacity:1};
        const opts={easing:motion.easing(0,true),fill:'both'};
        const run=closing=[motion.animate(panel,[start,end],ms,opts),
          motion.animate(shade,[{opacity:dim},{opacity:0}],ms,opts)];
        Promise.allSettled(run.map(a=>a?.finished)).then(()=>{
          if (closing!==run) return;
          closing=null;
          if (wrap.lastElementChild===panel) finish();
        });
      } else if (!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
        wrap.classList.add('out');
        timer = setTimeout(finish, ms);
      } else finish();
      return true;
    }
    return {open:open, close:close};
  }

  // ---------- 開場主題風格：手機跟著開場主題時（warmth.dream.ui 不是 off），在 <html> 標上 wos-dskin 與這個主題的顏色變數；
  //            提示訊息（toast）、主畫面的時間與文字等用這些變數（bridge.css、主畫面的轉接器） ----------
  var DREAM_PAL = {'abyss':{'silver':'214,230,250','sapphire':'40,121,223','azdeep':'8,27,82','abyss':'4,9,26','crystal':'240,246,255','azglow':'198,229,255','night':'1,2,8','azure':'115,184,255','glow':'142,175,229','silk':'66,92,150','sea':'11,23,56'},'vapor':{'silver':'243,226,240','sapphire':'196,128,190','azdeep':'66,44,100','abyss':'32,22,49','crystal':'255,244,250','azglow':'249,222,235','night':'24,14,38','azure':'240,184,218','glow':'183,162,225','silk':'137,114,181','sea':'48,33,74'},'christmas':{'silver':'241,234,222','sapphire':'168,138,82','azdeep':'64,52,34','abyss':'14,23,20','crystal':'252,248,240','azglow':'245,232,205','night':'5,7,11','azure':'214,190,140','glow':'196,178,136','silk':'114,44,61','sea':'19,36,30'},'valentine':{'silver':'246,237,224','sapphire':'128,43,64','azdeep':'98,40,56','abyss':'36,19,16','crystal':'255,250,244','azglow':'246,232,226','night':'18,9,8','azure':'233,200,197','glow':'197,139,152','silk':'150,96,92','sea':'46,26,22'},'gothic':{'silver':'231,223,218','sapphire':'128,28,53','azdeep':'72,16,31','abyss':'16,7,12','crystal':'246,240,236','azglow':'231,223,218','night':'6,4,7','azure':'180,76,99','glow':'185,179,186','silk':'128,28,53','sea':'26,10,18'},'amethyst':{'silver':'226,220,240','sapphire':'150,110,220','azdeep':'48,30,84','abyss':'18,13,30','crystal':'246,243,252','azglow':'222,206,250','night':'9,7,15','azure':'190,160,250','glow':'176,150,226','silk':'104,82,150','sea':'30,22,48'}};
  function dreamTheme() {
    var th = 'abyss';
    try { th = (JSON.parse(localStorage.getItem('warmth.intro.settings') || '{}') || {}).theme || 'abyss'; } catch (e) { th = 'abyss'; }
    if (th === 'auto') { var d = new Date(), m = d.getMonth() + 1, t = d.getDate(); th = (m === 11 && t >= 25) || m === 12 || (m === 1 && t <= 6) ? 'christmas' : m === 2 && t <= 15 ? 'valentine' : m === 10 && t >= 18 ? 'gothic' : 'vapor'; }
    return DREAM_PAL[th] ? th : 'abyss';
  }
  function dreamOn() { try { return localStorage.getItem('warmth.dream.ui') !== 'off'; } catch (e) { return true; } }
  function dreamSkin() {
    var H = document.documentElement, on = dreamOn();
    H.classList.toggle('wos-dskin', on);
    if (!on) return;
    var th = dreamTheme(), C = DREAM_PAL[th];
    if (H.getAttribute('data-dream') !== th) H.setAttribute('data-dream', th);
    Object.keys(C).forEach(function (k) { setVar(H.style, '--d-' + k, C[k]); });
  }
  // 開場主題的材質（os/skin/dream-<主題>.css，一次只載一個）：系統配色是霧或夜、沒有套用介面工作室的整套主題時才用；自己挑過顏色的人照他挑的
  function dreamMat() {
    var H = document.documentElement, tone = H.getAttribute('data-wos-tone'), tpl = '';
    try { tpl = (JSON.parse(localStorage.getItem('warmth.tokens') || 'null') || {}).tpl || ''; } catch (e) { tpl = ''; }
    var th = dreamOn() && (tone === 'mist' || tone === 'night') && (!tpl || tpl === 'warmth') && H.classList.contains('wk') ? dreamTheme() : '', link = document.getElementById('wos-dmat');
    if (!th) { if (H.hasAttribute('data-dmat')) { H.removeAttribute('data-dmat'); if (link) link.remove(); sideBg(true); } else if (link) link.remove(); return; }
    if (link && link.getAttribute('data-k') === th) return;
    var n = document.createElement('link'); n.id = 'wos-dmat'; n.rel = 'stylesheet'; n.setAttribute('data-k', th);
    n.href = new URL('skin/dream-' + th + '.css', script && script.src || location.href).href;
    n.onload = function () { H.setAttribute('data-dmat', th); sideBg(true); };
    if (link) link.remove();
    (document.head || H).appendChild(n);
  }
  dreamSkin(); dreamMat();
  document.addEventListener('DOMContentLoaded', dreamMat);
  document.addEventListener('wos:night', function () { sideBg(true); });
  try { new MutationObserver(dreamMat).observe(document.documentElement, { attributes: true, attributeFilter: ['data-wos-tone'] }); } catch (e) { /* 舊瀏覽器：下次打開再換 */ }
  window.addEventListener('storage', function (e) { if (e.key === 'warmth.intro.settings' || e.key === 'warmth.dream.ui') dreamSkin(); if (/^warmth\.(intro\.settings|dream\.ui|tokens)$/.test(e.key || '')) dreamMat(); });
  var DREAM = { theme: dreamTheme, on: dreamOn, pal: function () { return DREAM_PAL[dreamTheme()]; } };

  // ---------- 整套主題自己的桌布（os/art/themes/<代號>-<day|night>-<p|w>.webp）：存下來的是其中一張的網址，畫的時候照現在是白天還是夜裡、直的還是橫的換成對的那張 ----------
  //            網址後面有 #on＝主題指定了深色，不跟日夜換。主畫面、聊天室、鎖屏（lock-screen.js 自己有一份）都走這裡
  var TW = /art\/themes\/([a-z]+)-(day|night)-(?:p|w|pv)\.webp(#on)?/g, TW_DARK = /^(starglass|dream|ribbon|neon|ember|moon)$/;
  window.YWThemeWall = {
    id: function (bg) { var m = typeof bg === 'string' && bg.length < 600 ? /art\/themes\/([a-z]+)-(?:day|night)-/.exec(bg) : null; return m ? m[1] : ''; },
    // night 沒給＝日夜照原本存的
    turn: function (bg, night) { var w = innerWidth > innerHeight ? 'w' : 'p'; return String(bg).replace(TW, function (_, id, t, on) { return 'art/themes/' + id + '-' + (on || night === undefined ? t : night ? 'night' : 'day') + '-' + w + '.webp' + (on || ''); }); },
    // 日夜的另一張先放著：換到夜裡時沒網路也有圖。只跟主畫面走一次，省流量模式不做
    warm: function (bg) {
      const skip = () => navigator.connection?.saveData || window.WarmthFluid?.policy.dataSaver || window.WarmthFluid?.policy.lowMemory;
      const id = this.id(bg);
      if (!id || /#on/.test(bg) || skip() || this._w === id) return;
      this._w = id;
      const u = (/art\/themes\/[\w-]+\.webp/.exec(this.turn(bg, !/-night-/.test(bg))) || [])[0];
      if (u) setTimeout(() => {
        if (this._w !== id) return;
        if (document.hidden || skip()) { this._w = null; return; }
        new Image().src = u;
      }, 6000);
    },
    light: function (bg) { var m = /art\/themes\/([a-z]+)-(day|night)-/.exec(String(bg)); return !!m && m[2] === 'day' && !TW_DARK.test(m[1]); }
  };

  // ---------- 介面工作室「套用」的介面字體（聊天室、工作室、Icon 工坊與自帶主題的 ANIMA 自己處理） ----------
  var FONT_SKIP = { Main: 1, FirstChat: 1, Studio: 1, StudioPro: 1, IconStudio: 1, Anima: 1 };
  function uiFont() {
    if (FONT_SKIP[PAGE] || !document.head) return;
    var k = null;
    try { k = JSON.parse(localStorage.getItem('warmth.os.skin') || 'null'); } catch (e) { k = null; }
    var el = document.getElementById('wos-uifont'), f = k && k.ui && k.ui.font;
    if (!f) { if (el) el.textContent = ''; return; }
    if (k.ui.href && !document.querySelector('link[data-wos-font="' + k.ui.href + '"]')) {
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = k.ui.href; l.setAttribute('data-wos-font', k.ui.href); document.head.appendChild(l);
    }
    if (!el) { el = document.createElement('style'); el.id = 'wos-uifont'; document.head.appendChild(el); }
    el.textContent = '.wos-fit{font-family:' + f + ' !important}';
  }
  uiFont();
  window.addEventListener('storage', function (e) { if (e.key === 'warmth.os.skin') uiFont(); });

  // ---------- 統一介面（2026-12）：每個 App 都是同一種深夜藍玻璃 ----------
  // 先載 os/skin/kit.css（共用的顏色、圓角、按鈕），再載這一頁自己的 os/skin/<頁名>.css（只有列在 SKINS 裡的頁，免得 404）。
  // <html> 加上 wk：skin 的選擇器都以 html.wk 開頭，比頁面原本的樣式多一層。
  var SKINS = {AI: 1, Abyss: 1, Anima: 1, Arrival: 1, Beta: 1, BoardClub: 1, BoardWorkshop: 1, Buddy: 1, Camera: 1, Clock: 1, Closet: 1, Couple: 1, Create: 1, Cycle: 1, Debate: 1, Device: 1, Diary: 1, Favorites: 1, Feedback: 1, Forum: 1, Frames: 1, Gallery: 1, Group: 1, Home: 1, Identity: 1, IconStudio: 1, Keyboard: 1, Letters: 1, Library: 1, Main: 1, Me: 1, Memory: 1, Messages: 1, Moments: 1, Mood: 1, Music: 1, NeonCity: 1, Notes: 1, OST: 1, Paint: 1, Pet: 1, PhoneAgent: 1, Photos: 1, Read: 1, RoundTable: 1, Settings: 1, Shortcuts: 1, SingLab: 1, Space: 1, Store: 1, Studio: 1, StudioPro: 1, Voice: 1, Wallet: 1, Wander: 1, Watch: 1, Werewolf: 1, World: 1 };
  SKINS.Weather = 1; SKINS.Guide = 1;   // 天氣瓶（os/Weather.html）：另外一行登記，免得和上面那一長行的其他修改撞在一起
  SKINS.Schedule = 1;   // TA 的一天（os/Schedule.html）
  SKINS.TaPhone = 1;   // TA 的手機（os/TaPhone.html）
  SKINS.LifeFile = 1;   // 生命檔案（os/LifeFile.html）：角色的人生故事、成長、經歷、興趣與目標、夢
  SKINS.Alts = 1;   // TA 的小號（os/Alts.html）
  SKINS.MyApp = 1;   // 我的 App 執行頁（os/MyApp.html）
  SKINS.Dream = 1;   // 夢境（os/Dream.html）
  SKINS.Avatar = 1;   // 形象（os/Avatar.html）：視訊通話用的 Live2D／VRM
  SKINS.PetMaker = 1;   // 桌寵捏人（os/PetMaker.html）
  SKINS.Market = 1;   // 應用中心（os/Market.html）
  SKINS.Workspace = 1;   // 工作空間（os/Workspace.html）：生活管理中心
  /* Help（使用指南與幫助）直接用 kit.css 的變數，不另外登記 skin 檔 */
  (function () {
    if (!document.head || document.getElementById('wk-kit')) return;
    var base;
    try { base = new URL('skin/', script && script.src ? script.src : location.href).href; } catch (e) { return; }
    document.documentElement.classList.add('wk');
    try { if (localStorage.getItem('yw_fx') === 'lite') document.documentElement.classList.add('wk-lite'); } catch (e) { /* 略過 */ }
    ['kit'].concat(PAGE === 'FirstChat' ? ['Main'] : SKINS[PAGE] === 1 ? [PAGE] : []).concat('aero').forEach(function (n) {
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = base + n + '.css';
      if (n === 'kit') l.id = 'wk-kit'; else l.setAttribute('data-wk-skin', n);
      document.head.appendChild(l);
    });
    // 流體膠囊（分頁列、分段控制選中的底會流過去）：os/skin/motion.js
    try { var mo = document.createElement('script'); mo.src = base + 'motion.js'; mo.async = true; mo.id = 'wk-motion'; document.head.appendChild(mo); } catch (e) { /* 略過 */ }
  })();

  // ---------- 元件樣式（介面工作室 › 元件；localStorage warmth.ui.parts）：選過才載 os/ui-parts.js（它再載 ui-parts.css），沒選過什麼都不做 ----------
  // 遊戲、3D 場景和有自己整套美術的頁面不套
  var PARTS_OFF = /^(|Home|Abyss|Amethyst|Arrival|Atlas|Avatar|BoardClub|BoardWorkshop|CardClub|CatPanic|ChessClub|Closet|Debate|DrawParty|Dream|EternalNight|Farm|Gallery|GameCreator|HeartPanic|Hop|Letters|LiarManor|Library|Manor|Mood|Mystery|NeonCity|Nocturne|OST|Pet|PetMaker|Play|RoundTable|Shadow|Space|Stage|Table|TrpgClub|Tycoon|Undercover|Universe|Voyage|Wander|Weather|Werewolf|XiangqiClub|Studio|StudioPro|IconStudio|Keyboard|Components|.*[Dd]emo|bg-.*|Bg.*|BG.*)$/;
  (function () {
    if (PARTS_OFF.test(PAGE || '')) return;
    var asked = false;
    function look() {
      if (asked || window.YWParts) return;
      var v = null; try { v = localStorage.getItem('warmth.ui.parts'); } catch (e) { v = null; }
      if (!v || !document.head) return;
      asked = true;
      try { var el = document.createElement('script'); el.src = new URL('ui-parts.js', script && script.src ? script.src : location.href).href; el.async = false; el.id = 'ywp-js'; el.onerror = function () { asked = false; el.remove(); }; document.head.appendChild(el); } catch (e) { asked = false; }
    }
    look();
    window.addEventListener('storage', function (e) { if (e.key === 'warmth.ui.parts' || e.key === null) look(); });
    window.addEventListener('online', look);
  })();

  // ---------- 呼叫真後端 ----------
  function api(path, opts) {
    if (!host) return Promise.reject(new Error('offline'));
    opts = opts || {};
    var init = { method: opts.method || (opts.body !== undefined ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json' } };
    if (opts.signal) init.signal = opts.signal;
    if (opts.body !== undefined) init.body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
    return host.fetch(path, init).then(function (res) {
      return res.text().then(function (txt) {
        var data = null; try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
        if (!res.ok) { var err = new Error((data && data.error) || ('HTTP ' + res.status)); err.status = res.status; err.data = data; throw err; }
        return data;
      });
    });
  }

  // 畫面自己換頁時（少數沒經過外殼的情況）讓外殼先淡出，避免看到半畫好的畫面
  // 頁面要走了：退掉向外殼訂的即時事件（不退的話外殼一直抓著這一頁的回呼，關掉的 App 整頁留在記憶體裡）
  window.addEventListener('pagehide', function () {
    if (host && host.navStart) try { host.navStart(window); } catch (e) {}
  });

  // ---------- 換畫面：交給外殼做轉場 ----------
  var DIR = location.pathname.replace(/[^/]*$/, '');
  function topRect(el) {
    // Only measure actual launch tiles in automatic mode. Text links and
    // reduced transitions need no synchronous layout across both documents.
    if (host?.needsLaunchRect===false) return null;
    if (host?.automaticLaunch && !el.closest?.('[data-app],#fdwell,.app,.tile')) return null;
    var r = el.getBoundingClientRect(), f = { left: 0, top: 0 };
    if (!r.width || !r.height) return null;   // 從搜尋結果代點的列本身是藏著的：沒有位置可以放大，用一般轉場
    try { if (window.frameElement) f = window.frameElement.getBoundingClientRect(); } catch (e) {}
    return { x: f.left + r.left, y: f.top + r.top, w: r.width, h: r.height };
  }
  function pageURL(href) {
    var u; try { u = new URL(href, location.href); } catch (e) { return ''; }
    if (u.origin !== location.origin || u.pathname.replace(/[^/]*$/, '') !== DIR || !/\.html$/.test(u.pathname)) return '';
    return u.href;
  }
  function isTabbar(a) {   // 底部分頁列（同一排 3 個以上的畫面連結）：原地切換，不要一直疊上去
    var p = a.parentElement, r = findRoot();
    if (!p || !r) return false;
    var n = 0;
    for (var c = p.firstElementChild; c; c = c.nextElementSibling) if (c.tagName === 'A' && /\.dc\.html$/.test(c.getAttribute('href') || '')) n++;
    if (n < 3) return false;
    var rr = r.getBoundingClientRect(), b = a.getBoundingClientRect();
    return b.bottom > rr.bottom - (rr.height * 0.16);
  }
  // 桌面以外的舊入口（通知連結、搜尋結果）也要先到應用中心。只檢查點開的畫面，不攔截接收中的訊息與通話。
  function launchURL(url) {
    if (!url) return url;
    var u = new URL(url);
    if (!/\/(?:Couple|Letters|Messages)(?:\.dc)?\.html$/.test(u.pathname) &&
        !(/\/Home(?:\.dc)?\.html$/.test(u.pathname) && /^#phone(?:\/|$)/.test(u.hash))) return url;
    try {
      var owned = JSON.parse(localStorage.getItem('warmth.market.builtin') || '[]');
      if (Array.isArray(owned) && owned.indexOf('talkpack') >= 0) return url;
    } catch (e) { /* 讀不到解鎖紀錄時讓使用者查看應用中心 */ }
    return pageURL('Market.html#talkpack');
  }
  // The chat inbox owns these two panels. Only fixed, same-origin routes
  // may enter the overlay. Deep links with an author or post keep their URL.
  function chatPanel(href) {
    if (href === 'Angel.html' && canNest('Angel')) { openNested('Angel'); return true; }
    if ((href === 'Social.html#angel' || href === 'Social.html') && canNest('Social')) {
      openNested('Social', href === 'Social.html#angel' ? '#angel' : '');
      return true;
    }
    return false;
  }
  function go(target, from) {
    var href = pageFile(target);
    var url = pageURL(href);
    if (host && host.nav && url) {
      if (chatPanel(href)) return;
      host.nav(launchURL(url), { from: from ? topRect(from) : null, link:!!from });
      return;
    }
    location.href = href;
  }
  window.addEventListener('click', function (e) {
    if (!host || !host.nav || e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    var href = a.getAttribute('href') || '';
    if (!href || href.charAt(0) === '#' || /^(javascript|mailto|tel|sms):/i.test(href)) return;
    var url = pageURL(href);
    if (!url) return;
    e.preventDefault();
    var np = (href.split('/').pop() || '').replace(/\.dc\.html$|\.html$/, '');
    if (chatPanel(href)) return;
    if (canNest(np)) { openNested(np); return; }
    var tile = a.querySelector('.tile') || a;
    host.nav(launchURL(url), { from: topRect(tile), link:true, mode: isTabbar(a) ? 'tab' : '' });
  }, false);

  // ---------- 疊一層：在這個畫面裡面打開另一個畫面（聊天裡的朋友圈、錢包），不用跳出 App；返回就收起來 ----------
  // （錢包 2026-12 起不在主畫面，住在聊天的「我」分頁裡；預熱只載第一個，也就是朋友圈）
  var NESTABLE = { Main: ['Moments', 'Wallet', 'Pay', 'Link', 'Angel', 'Social'], Studio: ['IconStudio', 'Keyboard'] }, PREWARM = { Main: 1 }, nest = null;
  // 獨立開頁或舊版外殼沒有 pageFile 時，使用同一批檔名產生的相容清單。
  var PLAIN_PG = new Set(["AI","Abyss","Academy","Agent","Air","Album","Alts","Amethyst","Angel","Anima","AppLab","Atlas","Avatar","Beta","Blocklist","Bluu","BoardClub","BoardWorkshop","Buddy","Camera","CardClub","CatPanic","ChessClub","Chizu","Connect","Couple","Create","Creator","Debate","Developer","Device","DrawParty","Dream","Eats","EternalNight","Farm","Favorites","Feedback","Files","Flow","Frames","Gallery","GameCreator","Games","Gashapon","Gifts","GitHub","Group","GroupCall","Guide","HeartPanic","Help","Hop","IconStudio","Identity","LiarManor","Library","LifeFile","Link","LockScreen","MCP","Manor","Market","MemFile","Memory","Modules","Motion","MyApp","Mystery","NeonEntry","Nocturne","OST","Paint","Pay","Percept","Persona","Pet","PetMaker","PhoneAgent","Proactive","Read","RoundTable","Schedule","Shadow","Shortcuts","Sing","SingLab","Social","Space","Stage","Store","TaPhone","Table","TimeLab","Travel","TrpgClub","Tycoon","Undercover","Universe","Voice","Wander","Watch","Weather","Werewolf","Widgets","Workspace","WorldBook","XiangqiClub","avatar-stage","bg-cards-demo","bg-mini-demo","bg-play-demo","bg-style","mystery-3d-demo","w3d-demo","w3d-tabletop-demo"]);   // tools/check/architecture.mjs --write-routes
  function pageFile(target) {
    if (host && typeof host.pageFile === 'function') return host.pageFile(target);
    var text = String(target || ''), match = /^([a-zA-Z0-9_-]+)([?#].*)?$/.exec(text);
    if (!match) return text;
    return match[1] + (PLAIN_PG.has(match[1]) ? '.html' : '.dc.html') + (match[2] || '');
  }
  function canNest(pg) {
    if (!host) return false;
    // Allow one hop between the two parts of ANGEL.NET. The reverse
    // journey returns to the existing parent, never an unbounded frame stack.
    if (NEST) return NEST.parentPage === 'Main' &&
      ((PAGE === 'Angel' && pg === 'Social') || (PAGE === 'Social' && pg === 'Angel'));
    return !!NESTABLE[PAGE]?.includes(pg);
  }
  function isChatPanel(pg) { return pg === 'Angel' || pg === 'Social'; }
  function nestCSS() {
    if (document.getElementById('wos-nest-css')) return;
    var st = document.createElement('style');
    st.id = 'wos-nest-css';
    st.textContent = '.wos-nest{position:fixed;inset:0;z-index:2147483000;transform:translate3d(102%,0,0);will-change:transform;background:#0A0F1E;box-shadow:-22px 0 44px rgba(0,0,0,.38);contain:strict}' +
      '.wos-nest.on{transform:none}.wos-nest.off{transform:translate3d(102%,0,0)}.wos-nest:is(.on,.off){transition:transform var(--wm-page,.32s) var(--nest-ease,var(--wm-bound,cubic-bezier(.22,.78,.22,1)))}.wos-nest.drag{transition:none}' +
      '.wos-nest iframe{position:absolute;inset:0;width:100%;height:100%;border:0;display:block;background:transparent;opacity:0;transition:opacity var(--wm-notification,.28s)}.wos-nest.ready iframe{opacity:1}' +
      '.wos-nest.off iframe,.wos-nest.off .wos-nest-edge{pointer-events:none}' +
      '.wos-nest i.wos-nest-wait{position:absolute;left:50%;top:46%;width:26px;height:26px;margin:-13px;border-radius:50%;border:2.5px solid rgba(255,255,255,.16);border-top-color:rgba(255,255,255,.7);animation:wosNestSpin .8s linear infinite}.wos-nest.ready i.wos-nest-wait{display:none}' +
      '@keyframes wosNestSpin{to{transform:rotate(360deg)}}' +
      '.wos-nest-edge{position:absolute;left:0;top:0;bottom:0;width:20px;z-index:2;touch-action:pan-y pinch-zoom;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}' +
      '.wos-nest-shade{position:fixed;inset:0;z-index:2147482999;background:#000;opacity:0;pointer-events:none;transition:opacity var(--wm-page,.32s) var(--nest-ease,var(--wm-bound,ease))}.wos-nest-shade.on{opacity:.3}.wos-nest-shade.drag{transition:none}html[data-motion-static] .wos-nest-edge{pointer-events:none}' +
      '@media (prefers-reduced-motion:reduce){.wos-nest.on,.wos-nest.off,.wos-nest-shade,.wos-nest iframe{transition:none}.wos-nest-wait{animation:none!important}}';
    document.head.appendChild(st);
  }
  function nestFrame(pg, route) {
    if (nest && nest.page === pg && pg !== 'Link' && (!isChatPanel(pg) || nest.open)) return nest;
    if (nest) dropNest();
    nestCSS();
    var layer = document.createElement('div'), fr = document.createElement('iframe'), edge = document.createElement('div'), shade = document.createElement('div'), wait = document.createElement('i');
    layer.className = 'wos-nest'; layer.setAttribute('aria-hidden', 'true'); layer.style.visibility = 'hidden';
    shade.className = 'wos-nest-shade'; edge.className = 'wos-nest-edge'; wait.className = 'wos-nest-wait';
    if (isChatPanel(pg)) {
      layer.dataset.chatPanel = pg;
      edge.style.top = '64px';
      wait.setAttribute('role', 'status');
      wait.setAttribute('aria-label', pg === 'Angel' ? '正在開啟角色動態' : '正在開啟餘溫社交');
    }
    fr.title = pg === 'Angel' ? 'ANGEL.NET' : pg === 'Social' ? (route === '#angel' ? '興趣星球' : '好友中心') : pg;
    fr.setAttribute('allow', 'microphone; camera; display-capture; autoplay; clipboard-read; clipboard-write; fullscreen');
    layer.appendChild(fr); layer.appendChild(wait); layer.appendChild(edge);
    document.body.appendChild(shade); document.body.appendChild(layer);
    nest = { page: pg, layer: layer, fr: fr, shade: shade, open: false, ready: false, idleT: 0, hideT: 0, focusT: 0, cov: false, park: false };
    var me = nest;
    me.markReady = function () { if (nest === me && !me.ready) { me.ready = true; layer.classList.add('ready'); nestCrumb(); setTimeout(nestCrumb, 900); } };
    fr.addEventListener('load', function () { me.cov = false; me.park = false; if (nest === me) nestSync(); setTimeout(me.markReady, 1500); });   // 新載入的頁面從「看得見」開始算，再照現況補發   // 畫面沒回報也一定顯示
    // 內嵌虹幣錢包直接載入目的頁，略過 Wallet.dc.html 的二次導向和重複身分初始化。
    var suffix = pg === 'Link' ? route || '' : '';
    if (pg === 'Social' && route === '#angel') suffix = '#angel';
    if (PAGE === 'Main' && pg === 'Angel' && route === '#compose') suffix = '#compose';
    fr.src = pg === 'Wallet' ? 'Store.html#wallet' : pageFile(pg) + suffix;
    // 與主視窗共用手勢規則；舊外殼仍可從外層邊緣或返回鍵退出。
    if (host.bindBackEdge) me.cancelEdge = host.bindBackEdge(edge,
      function () { return me === nest && me.open && !gated(); }, nestDrag);
    return nest;
  }
  // ---------- 嵌在這個畫面某一個分頁裡的畫面（聊天的「角色」分頁＝角色搜尋 Library.html?in=chat） ----------
  // 跟疊開的一樣借最外層的外殼（W.api、打開別的 App）；返回、回到這個畫面＝收起（回原本的分頁）。
  // 分頁沒選中、或這個畫面被蓋住／收到背景時，照樣發 wos:cover／wos:park 給它，動畫與 requestAnimationFrame 就停下來。
  var embeds = [];
  function embedFrame(fr, o) {
    o = o || {};
    var e = { fr: fr, on: !!o.on, cov: null, park: null };
    e.close = function () { try { if (o.close) o.close(); } catch (er) { /* 略過 */ } return true; };
    e.ready = function () { try { if (o.ready) o.ready(); } catch (er) { /* 略過 */ } };
    embeds.push(e);
    fr.addEventListener('load', function () { e.cov = false; e.park = false; embedSync(); });   // 新載入的頁面從「看得見」開始算
    return {
      show: function (v) { e.on = !!v; embedSync(); },
      drop: function () { var i = embeds.indexOf(e); if (i >= 0) embeds.splice(i, 1); }
    };
  }
  function embedSync() {
    embeds.forEach(function (e) {
      var w = null; try { w = e.fr.contentWindow; } catch (er) { w = null; }
      if (!w || e.cov === null) return;
      var cov = coveredNow || !e.on;
      if (e.cov !== cov) { e.cov = cov; try { w.dispatchEvent(new CustomEvent(cov ? 'wos:cover' : 'wos:uncover')); } catch (er) { /* 略過 */ } }
      if (e.park !== parkedNow) { e.park = parkedNow; try { w.dispatchEvent(new CustomEvent(parkedNow ? 'wos:park' : 'wos:unpark')); } catch (er) { /* 略過 */ } }
    });
  }
  function dropNest() {
    if (!nest) return;
    nest.cancelEdge?.();
    nest.cancelDrag?.();
    if (nest.beneath) nest.beneath.inert = false;
    clearTimeout(nest.idleT);
    clearTimeout(nest.hideT); clearTimeout(nest.focusT);
    try { nest.fr.src = 'about:blank'; } catch (e) {}
    nest.layer.remove();
    nest.shade.remove();
    nest = null;
    nestCrumb();
  }
  // 疊開的那一層自己沒有返回鍵（例：鍵盤工作室）：請外殼在左上角補「‹ 介面工作室」，按了收起這一層
  function nestCrumb() {
    if (!host || NEST || !host.subCrumb) return;
    var on = false, n = nest;
    if (n && n.open && n.ready) {
      try { var CW = n.fr.contentWindow.WOS; on = !(CW && CW.hasBack ? CW.hasBack() : true); } catch (e) { on = false; }
    }
    try { host.subCrumb(window, on, !!(n && n.open)); } catch (e) {}
  }
  // The shell edge and the inner edge use the same drag. Start at the
  // current compositor position even while the page is still sliding in.
  function nestDrag(cancel) {
    const n=nest, motion=window.WarmthMotion;
    if (!n?.open || n.dragging || motion?.gestures()===false) return null;
    const rect=n.layer.getBoundingClientRect(), width=rect.width||1;
    const start=Math.max(0,Math.min(1,rect.left/width));
    n.cancelDrag=cancel;
    n.dragging=true;
    n.layer.classList.add('drag');
    n.shade.classList.add('drag');
    function move(p) {
      const at=Math.max(0,Math.min(1,start+p));
      n.layer.style.transform='translate3d('+(at*width).toFixed(1)+'px,0,0)';
      n.shade.style.opacity=String(.3*(1-at));
    }
    move(0);
    return {width,move,end(p,v) {
      if (!n.dragging || n.cancelDrag!==cancel) return;
      n.cancelDrag=null;
      n.dragging=false;
      const dismiss=motion ? motion.backIntent(p*width,v*width,width) : p>0 && (p>.33 || v*width>.55) && v*width>-.45;
      const distance=(dismiss ? 1 : 0)-Math.min(1,Math.max(0,start+p));
      const ease=motion?.easing(motion.release(v*width,distance*width,'page'),true);
      for (const node of [n.layer,n.shade]) {
        if (ease) node.style.setProperty('--nest-ease',ease);
        node.classList.remove('drag');
      }
      n.layer.style.transform='';n.shade.style.opacity='';
      if (dismiss && nest===n && n.open) backNested();
    }};
  }
  function openNested(pg, route, o) {
    if (!canNest(pg)) { go(pg + (route || '')); return; }
    if (isChatPanel(pg) && nest?.open) return;
    var n = nestFrame(pg, route);
    if (n.open) return;
    if (isChatPanel(pg)) {
      n.opener = document.activeElement;
      var beneath = findRoot();
      if (beneath && !beneath.inert && !beneath.contains(n.layer)) {
        n.beneath = beneath;
        beneath.inert = true;
      }
    }
    n.speculative=false;
    clearTimeout(n.idleT);
    clearTimeout(n.hideT); clearTimeout(n.focusT);
    n.open = true;
    var quiet = calmFx() || window.WarmthMotion?.still();
    try { quiet = quiet || localStorage.getItem('warmth.fx.trans') === 'off' || localStorage.getItem('warmth.lowpower') === '1'; } catch (e) {}
    quiet = quiet || !!(o && o.flat);   // 像換分頁那樣直接出現，不滑動
    n.quiet = quiet;
    n.layer.style.removeProperty('--nest-ease');n.shade.style.removeProperty('--nest-ease');
    n.layer.style.transition = n.shade.style.transition = quiet ? 'none' : '';
    n.layer.style.visibility = ''; n.layer.removeAttribute('aria-hidden');
    n.fr.inert = false;
    // Leave the outgoing rule in place until the new state is committed.
    // A layout read between removing .off and adding .on snaps a partially
    // closed card to its offscreen origin instead of reversing in place.
    if (!quiet && !n.layer.classList.contains('off')) void n.layer.offsetWidth;
    n.layer.classList.remove('off');
    n.layer.classList.add('on'); n.shade.classList.add('on');
    nestSync();
    nestCrumb();   // 載入中也先收起下層的返回鍵，等 markReady 再檢查子頁
    try { var O = window.top.WarmthOST; if (O && O.sub) O.sub(pg); } catch (e) {}
    n.focusT = setTimeout(function () { try { if (nest === n && n.open && n.fr.contentWindow) n.fr.contentWindow.focus(); } catch (e) {} }, n.quiet ? 0 : (window.WarmthMotion?.ms('page') ?? 350));
  }
  function backNested() {
    var n = nest;
    if (n && n.open && isChatPanel(n.page)) {
      // Respect an open composer, a post, or unsaved interest changes on
      // hardware Back and on a committed swipe, just like the visible back key.
      try { if (n.fr.contentWindow?.WOS?.handleBack?.()) return true; } catch (e) { /* Page not loaded yet. */ }
    }
    return closeNested();
  }
  function closeNested() {
    var n = nest;
    if (!n || !n.open) return false;
    n.open = false;
    n.cancelEdge?.();
    n.cancelDrag?.();
    if (n.dragging) {
      n.dragging=false;
      n.layer.classList.remove('drag');n.shade.classList.remove('drag');
      n.layer.style.transform='';n.shade.style.opacity='';
    }
    const closeTime=n.quiet || calmFx() ? 0 : (window.WarmthMotion?.ms('page') ?? 320);
    clearTimeout(n.focusT);
    n.fr.inert = true;
    n.layer.classList.remove('on'); n.layer.classList.add('off'); n.shade.classList.remove('on');
    nestCrumb();
    try { var O = window.top.WarmthOST; if (O && O.sub) O.sub(null); } catch (e) {}
    function hide() {
      if (nest !== n || n.open) return;
      n.layer.style.visibility = 'hidden';
      n.layer.setAttribute('aria-hidden', 'true');
    }
    if (closeTime) n.hideT = setTimeout(hide, closeTime);
    else hide();
    n.idleT = setTimeout(function () { if (nest === n && !n.open) dropNest(); }, n.page === 'Link' || isChatPanel(n.page) ? closeTime+20 : 180000);
    if (n.beneath) n.beneath.inert = false;
    try {
      window.focus();
      if (n.opener?.isConnected) n.opener.focus({ preventScroll:true });
    } catch (e) {}
    // Stop work on commit. A quick reopen still receives an uncover, even
    // when it beats the hide timer. The covering rectangle absorbs early taps.
    nestSync();
    document.dispatchEvent(new CustomEvent('wos:nest-closed',{detail:n.page}));
    return true;
  }
  // Creating the hidden Moments frame still commits a full React tree.
  // Only do this once the inbox is quiet. Explicit opens always bypass it.
  var planNested;
  if (host && !NEST && NESTABLE[PAGE] && PREWARM[PAGE]) {
    let visible=false, timer=0, idle=0, version=0, completed=false;
    function available() {
      return visible && !completed && !detached && !gated() && !document.hidden &&
        !nest && inst?.state?.view === 'inbox' && !inst.state.call &&
        !(navigator.deviceMemory && navigator.deviceMemory < 3) &&
        window.WarmthFluid?.policy.preload !== false;
    }
    function cancelWarm() {
      version++;
      if (timer) clearTimeout(timer);
      if (idle) window.cancelIdleCallback?.(idle);
      idle=timer=0;
    }
    planNested = function () {
      cancelWarm();
      if (!available() || document.readyState !== 'complete') return;
      const ticket=version;
      const current=()=>ticket===version && available() && currentDraftProfile();
      function prewarm() {
        if (!current()) return;
        completed=true;
        const n=nestFrame(NESTABLE[PAGE][0]);
        n.speculative=true;
        // Even a preloaded frame that is never opened needs an expiry.
        n.idleT=setTimeout(()=>{ if (nest===n && !n.open) dropNest(); },180000);
      }
      function enqueue() {
        idle=0;
        if (!current()) return;
        const tasks=window.WarmthFluid?.tasks;
        if (!tasks) { prewarm(); return; }
        tasks.run(prewarm,{owner:document,key:'nested',tag:'preload',priority:5,disposable:true,timeout:20000}).catch(()=>{});
      }
      timer=setTimeout(()=>{
        timer=0;
        if (!current()) return;
        if (window.requestIdleCallback) idle=requestIdleCallback(enqueue,{timeout:4000});
        else enqueue();
      },3500);
    };
    let allowed=window.WarmthFluid?.policy.preload !== false;
    window.addEventListener('wos:fluid',()=>{
      const policy=window.WarmthFluid?.policy;
      // Reclaim only an unopened prefetch. An opened Moments page can
      // contain unpublished edits, even when it was closed back to chat.
      if (policy?.lowMemory && nest?.speculative && !nest.open) {
        dropNest();
        completed=false;
      }
      if (allowed===(policy?.preload !== false)) return;
      allowed=!allowed;
      planNested();
    });
    onVisibility(show=>{ visible=show; planNested(); });
    window.addEventListener('load',planNested,{once:true});
    document.addEventListener('wos:mounted',planNested,{once:true});
  }

  /** 左上角有沒有看得見的返回鍵（沒有的話外殼會補「‹ 上一頁」） */
  function hasBack() {
    // 疊頁擋住下層按鈕時，返回由 nestCrumb 負責。舊版外殼延遲探測也不應多補一顆。
    if (nest && nest.open) return true;
    // Both inbox panels have their own upper-left control. It can be
    // temporarily inert or loading while a child is coming into view.
    if (NEST && isChatPanel(PAGE)) return true;
    // The quick sheet temporarily covers the inbox home control. The shell
    // should not put a second back button on top of this modal.
    if (PAGE === 'Main' && document.querySelector('.wx-on > .wx-sheet.on')) return true;
    if (PAGE === 'FirstChat' && document.querySelector('.cr-back')) return true;
    // 通訊軟體那幾款的列表頁跟原本的 App 一樣沒有返回鍵（標題就在左上角）；回主畫面用底下那條橫線
    if (document.documentElement.getAttribute('data-chat-kit') === 'app' && document.querySelector('.cs-on')) return true;
    // 從聊天底列切到朋友圈（Instagram、X）：同一條底列就是回去的路，左上角是頭像或＋
    if (NEST && PAGE === 'Moments' && window.YWMomSo && window.YWMomSo.on()) return true;
    var r = findRoot();
    if (!r) return true;
    // 芝芝內層有自己的導覽和「回餘溫」。外層看不到 iframe 裡的按鈕，不要再補浮動的主畫面鍵。
    if (PAGE === 'Chizu' && document.querySelector('#ch-app:not([hidden]) iframe')) return true;
    // 錢包有固定返回鍵。明細暫時擋住它時，外殼不應再疊一顆「回到聊天」。
    if (PAGE === 'Link') return true; // The RPC can finish after the shell checks for a back button.
    if (PAGE === 'Store' && r.querySelector('.st-top [data-s="back"]')) return true;
    if (PAGE === 'Settings' && r.querySelector('.me-exit')) return true;   // 橫向平板的內容置中，返回鍵離左緣比較遠
    var rr = r.getBoundingClientRect(), s = FLEX ? 1 : rr.width / DESIGN_W || 1;
    var els = r.querySelectorAll('a[href], button, [role="button"]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i], lb = (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('title') || '');
      var href = el.getAttribute('href') || '';
      // Prefer stable control metadata when localised labels are not Chinese.
      var back = el.id === 'back' || el.getAttribute('data-act') === 'back' || el.getAttribute('data-wx') === 'home';
      if (!back && !/返回|回主畫面|回主画面|回到|上一頁|上一页|戻る|뒤로|back/i.test(lb) && !/Home\.dc\.html$/.test(href)) continue;
      var b = el.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      var x = (b.left - rr.left) / s, y = (b.top - rr.top) / s, w = b.width / s;
      var tab = /Home\.dc\.html$/.test(href) && y > (rr.height / s) * 0.82;   // 底部分頁列上的「主畫面」也算
      if (!tab && (x > 110 || y > 150 || w < 22 || w > 130)) continue;
      var cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.2) continue;
      // 被開場畫面或彈窗蓋住的不算
      var hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      if (!hit || !(hit === el || el.contains(hit))) continue;
      return true;
    }
    return false;
  }

  // ---------- 按壓手感：按下去微縮、放開帶一點回彈（用 scale 屬性，不會蓋掉元素原本的 transform） ----------
  var CAN_PRESS = !!(Element.prototype.animate && window.CSS && CSS.supports && CSS.supports('scale', '1'));
  var PRESS = 'a[href],button,[role="button"],[role="tab"],[role="switch"],[role="checkbox"],label,summary,.tap,.app';
  if (CAN_PRESS) document.documentElement.classList.add('wos-press');
  function pressTarget(t) {
    if (!t || t.nodeType !== 1 || /^(INPUT|TEXTAREA|SELECT|OPTION)$/.test(t.tagName) || t.isContentEditable) return null;
    var r0 = findRoot();
    if (!r0) return null;
    var el = t.closest(PRESS);
    if (!el || !r0.contains(el) || el === r0) {
      el = null;
      for (var n = t, i = 0; n && n !== r0 && i < 6; n = n.parentElement, i++) {
        if (getComputedStyle(n).cursor === 'pointer') { el = n; break; }
      }
      if (!el) return null;
    }
    if (el.closest('[data-no-press]') || el.querySelector('input[type="range"]')) return null;
    // 停用的不回應按壓（按了會縮＝看起來能點）；包著文字輸入框的 label 也不縮（點它是要打字，不是按按鈕）
    try { if (el.matches(':disabled') || el.closest('[aria-disabled="true"]')) return null; } catch (e) { /* 略過 */ }
    if (el.tagName === 'LABEL') {
      var lc = el.control || el.querySelector('input, textarea, select');
      if (lc && !/^(checkbox|radio|file|color|button|submit|image)$/.test(lc.type || '')) return null;
    }
    var r = el.getBoundingClientRect(), rr = r0.getBoundingClientRect();
    if (r.width > rr.width * 0.94 && r.height > 150) return null;   // 整片容器不縮
    return el;
  }
  // 物理彈縮：小圓鈕整顆縮；膠囊形的按鈕「壓扁多、縮窄少」（像被按下去的果凍）；一整列只動一點點。停用的不縮。
  // 放開是阻尼彈簧：先彈過頭、再縮回一點、才停。簡化特效（wk-lite）或系統要求減少動態時只做很輕的縮放、不彈。
  function calmFx() { try { return document.documentElement.classList.contains('wk-lite') || window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  // 力道（規格 v2.2）：kit.css 的 --wk-press，0–1。霧、夜與淡色調是 .6——壓得淺、放開只過衝一點、收得快（安靜）；粉、薄荷是 1——完整的果凍。
  // 讀不到（沒有 kit）就當 1，和原本一樣。每次按下才讀一次，換色調不用另外通知。
  function pressAmt() {
    var v = NaN;
    try { v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--wk-press')); } catch (e) { /* 略過 */ }
    return v >= 0 && v <= 1 ? v : 1;
  }
  function squash(r) {
    var w = r.width, h = r.height, a = w * h, k, kk, d;
    if (calmFx()) return [0.975, 0.975];
    if (Math.abs(w - h) < 12 || a < 3200) { k = a < 3200 ? 0.88 : a < 12000 ? 0.93 : a < 40000 ? 0.96 : 0.978; kk = [k, k]; }
    else if (w > h && h <= 80 && w <= 320) kk = [1 - Math.min(7, w * 0.03) / w, 1 - Math.min(6, h * 0.11) / h];
    else if (w > h && h <= 150) kk = [1 - Math.min(6, w * 0.014) / w, 1 - Math.min(4, h * 0.04) / h];
    else { k = a < 12000 ? 0.93 : a < 40000 ? 0.96 : 0.978; kk = [k, k]; }
    d = pressAmt();
    kk = [1 - (1 - kk[0]) * d, 1 - (1 - kk[1]) * d];
    kk.b = Math.max(0, Math.min(1, (d - 0.2) / 0.8));   // 回彈的份量：力道 1 → 1（原本的過衝），.6 → .5，.2 以下不彈
    return kk;
  }
  function sc2(k) { return k[0].toFixed(4) + ' ' + k[1].toFixed(4); }
  function bounceOf(k) { return typeof k.b === 'number' ? k.b : 1; }
  function springBack(k) {
    if (calmFx()) return [{ scale: sc2(k) }, { scale: '1 1' }];
    var b = bounceOf(k);
    var o = [1 + (1 - k[0]) * 0.5 * b, 1 + (1 - k[1]) * 0.78 * b], u = [1 - (1 - k[0]) * 0.16 * b, 1 - (1 - k[1]) * 0.24 * b];
    return [{ scale: sc2(k), easing: 'cubic-bezier(.3,.6,.4,1)' }, { scale: sc2(o), offset: 0.34, easing: 'cubic-bezier(.45,0,.55,1)' },
      { scale: sc2(u), offset: 0.62, easing: 'cubic-bezier(.45,0,.55,1)' }, { scale: '1 1' }];
  }
  var pressed = null, pt = null, pressT = 0;
  // 快速放開或連點時從正在顯示的比例接續，避免先跳回原尺寸或瞬間壓到底。
  function takeScale(el) {
    var anim = el.__wosA, current = [1, 1];
    if (!anim) return current;
    try {
      var values = getComputedStyle(el).scale.split(/\s+/).map(Number);
      if (values[0] > 0) current = [values[0], values[1] || values[0]];
      anim.cancel();
    } catch (e) {}
    el.__wosA = null;
    return current;
  }
  function pressIn(el) {
    var k = squash(el.getBoundingClientRect()), initial = takeScale(el);
    el.__wosK = k;
    el.__wosA = el.animate([{ scale: sc2(initial) }, { scale: sc2(k) }], { duration: window.WarmthMotion?.ms('press') ?? 120, easing: 'cubic-bezier(.25,.8,.3,1)', fill: 'forwards' });
  }
  function pressOut(el, tap) {
    var k = takeScale(el);
    k.b = bounceOf(el.__wosK);
    if (!el.isConnected) return;
    if (k[0] === 1 && k[1] === 1) { if (tap) tapBounce(el); return; }
    if (window.WarmthMotion && !calmFx()) {
      el.__wosA = WarmthMotion.animate(el,[{scale:sc2(k)},{scale:'1 1'}],230);
      return;
    }
    el.__wosA = el.animate(springBack(k), { duration: calmFx() ? 110 : Math.round(230 + 100 * k.b) });
  }
  function tapBounce(el) {
    if (calmFx() || !el.isConnected) return;
    var k = squash(el.getBoundingClientRect()), f = springBack(k), initial = takeScale(el);
    if (window.WarmthMotion) {
      el.__wosA = WarmthMotion.animate(el,[{scale:sc2(initial),offset:0,easing:'ease-out'},
        {scale:sc2(k),offset:.28,easing:WarmthMotion.easing()},{scale:'1 1'}],260,{easing:'linear'});
      return;
    }
    el.__wosA = el.animate([{ scale: sc2(initial), easing: 'cubic-bezier(.3,.7,.4,1)' }, { scale: sc2(k), offset: 0.2, easing: f[0].easing },
      { scale: f[1].scale, offset: 0.48, easing: f[1].easing }, { scale: f[2].scale, offset: 0.72, easing: f[2].easing }, { scale: '1 1' }], { duration: Math.round(270 + 100 * bounceOf(k)) });
  }
  function release(e) {
    clearTimeout(pressT);
    if (pressed) { if (pressed.__wosK) pressOut(pressed, e && e.type === 'pointerup'); else if (e && e.type === 'pointerup') tapBounce(pressed); pressed = null; }
    pt = null;
  }
  if (CAN_PRESS) {
    document.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      release();
      if (window.WarmthMotion?.still() || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      var el = pressTarget(e.target);
      if (!el) return;
      pressed = el; pt = [e.clientX, e.clientY]; el.__wosK = 0;
      // 觸控先等一下：是要捲動就不縮
      clearTimeout(pressT);
      if (e.pointerType === 'touch') pressT = setTimeout(function () { if (pressed === el) pressIn(el); }, 45);
      else pressIn(el);
    }, true);
    document.addEventListener('pointermove', function (e) {
      if (pressed && pt && Math.abs(e.clientX - pt[0]) + Math.abs(e.clientY - pt[1]) > 10) release();
    }, true);
    document.addEventListener('pointerup', release, true);
    document.addEventListener('pointercancel', release, true);
    document.addEventListener('dragstart', release, true);
    window.addEventListener('blur', release);
  }

  // ---------- 畫面元件與資料轉接器 ----------
  // 每個 .dc.html 的 Component 建構時會呼叫 WOS.attach(this)；畫面第一次畫好後執行 adapters.js 裡登記的轉接器
  var inst = null, adapters = [], ranAdapters = false;
  var holds = [];
  function runAdapters() {
    if (ranAdapters || !inst) return;
    ranAdapters = true;
    adapters.forEach(function (fn) {
      try { fn(inst, window.WOS); } catch (e) { console.warn('[WOS] adapter failed', PAGE, e); }
    });
  }
  function immediateMount() { return (PAGE === 'Home' || PAGE === 'Main') && typeof queueMicrotask === 'function'; }
  document.addEventListener('wos:mounted', function () {
    if (immediateMount()) queueMicrotask(runAdapters);
    else setTimeout(runAdapters, 0);
  });
  function afterMounted(next) {
    // 桌面與聊天不必等待兩個計時器。先讓掛載事件與轉接器套好佈局，
    // 再等一輪微任務，讓轉接器第一個 Promise 回呼也有機會登記 WOS.hold。
    if (immediateMount()) queueMicrotask(function () { queueMicrotask(next); });
    else setTimeout(next, 0);
  }

  // 舊版會把所有聊天草稿寫進 yw-drafts。保留七天內的舊稿供原帳號取回，
  // 新草稿只走下方的分頁或經使用者開啟的本機保存。舊資料不再寫入。
  var draftDisk = (function () {
    var age = 7 * 864e5, entries = new Map(), discarded = new Set(), disabled = new Set();
    var db, channel, scanned = false;
    function owner(k) {
      if (typeof k !== 'string' || !k.startsWith('yw.tabDraft.')) return null;
      try {
        var id = JSON.parse(k.slice('yw.tabDraft.'.length));
        if (Array.isArray(id) && id.length === 3 && (id[1] === 'direct' || id[1] === 'group')) return id[0];
      } catch (_) { /* 保留未知格式 */ }
      return null;
    }
    function forget(k, uid) {
      if (k) { entries.delete(k); discarded.add(k); }
      else if (uid) {
        disabled.add(uid);
        for (var name of entries.keys()) if (owner(name) === uid) entries.delete(name);
      }
    }
    try {
      channel = new BroadcastChannel('yw.drafts.legacy.v1.' + (window.YWIdn?.scope || ''));
      channel.onmessage = function (e) { if (e.data) forget(e.data.key, e.data.uid); };
    } catch (_) { /* 仍可在目前頁面清除舊稿 */ }
    var ready = (async function () {
      if (indexedDB.databases && !(await indexedDB.databases()).some(x => x.name === 'yw-drafts')) return;
      db = await new Promise(function (resolve) {
        var req = indexedDB.open('yw-drafts', 1);
        req.onupgradeneeded = function () { req.transaction.abort(); };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = req.onblocked = function () { resolve(null); };
      });
      if (!db || !db.objectStoreNames.contains('d')) return;
      db.onversionchange = function () { db.close(); entries.clear(); };
      await new Promise(function (resolve) {
        var tx = db.transaction('d', 'readwrite'), cursor = tx.objectStore('d').openCursor();
        tx.oncomplete = tx.onabort = resolve;
        cursor.onsuccess = function () {
          var cur = cursor.result;
          if (!cur) return;
          var k = cur.key, uid = owner(k), x = cur.value;
          if (uid !== null && x && typeof x.v === 'string' && Number.isFinite(x.at)) {
            if (Date.now() - x.at >= age) cur.delete();
            else if (uid && uid === draftOwner() && !disabled.has(uid) && !discarded.has(k)) entries.set(k, x);
          }
          cur.continue();
        };
      });
    })().catch(function () { /* 無法開舊資料庫時仍可使用分頁草稿 */ }).finally(function () { scanned = true; });
    function discard(k, uid) {
      forget(k, uid);
      try { channel?.postMessage({key:k, uid:uid}); } catch (_) {}
      ready.then(function () {
        if (!db) return;
        try {
          var tx = db.transaction('d', 'readwrite'), st = tx.objectStore('d');
          tx.onabort = function () { toast('舊版草稿未能清除'); };
          if (k) st.delete(k);
          else {
            var keys = st.openKeyCursor();
            keys.onsuccess = function () {
              var c = keys.result;
              if (c) { if (owner(c.key) === uid) st.delete(c.key); c.continue(); }
            };
          }
        } catch (_) { toast('舊版草稿未能清除'); }
      });
    }
    return {
      ready:ready,
      get:function (k) {
        var x = entries.get(k);
        return x && owner(k) === draftOwner() && Date.now() - x.at < age ? x.v : '';
      },
      replaced:function (k) {
        if (owner(k) && !discarded.has(k) && (!scanned || entries.has(k))) discard(k, null);
      },
      clear:function (uid) { if (uid) discard(null, uid); }
    };
  })();
  // 分頁保存為預設。本機保存只供已登入帳號選用，不加入雲端備份。
  // Storage namespaces are pinned at page creation. Never derive a new
  // draft owner from a changed login while this page still uses the old DB.
  function currentDraftProfile() {
    try { return window.YWIdn?.isCurrent?.()!==false && TOP.YWIdn?.isCurrent?.()!==false; }
    catch { return false; }
  }
  function checkedDraftOwner() {
    if (!currentDraftProfile()) return null;
    try { return JSON.parse(localStorage.getItem('yowen_session') || '{}').id || ''; }
    catch (_) { return ''; }
  }
  function draftOwner() { return checkedDraftOwner() || ''; }
  // The inbox can be underneath the workspace or cold. Hand off one
  // opaque receipt in this tab's live shell only. A primitive on the top
  // window avoids retaining a parked/evicted frame or persisting a preview.
  const receiptKey=Symbol.for('warmth.core.receipt.v1');
  const receiptIntent=Object.freeze({
    send(token){
      const owner=draftOwner();
      if(!host || PAGE!=='Workspace' || !owner || typeof token!=='string' || !/^receipt_[0-9a-f]{40}$/.test(token))return false;
      try {window.top[receiptKey]=JSON.stringify({owner,token,at:Date.now()});return true;} catch {return false;}
    },
    take(){
      if(!host || PAGE!=='Universe')return null;
      try{
        const raw=window.top[receiptKey];
        delete window.top[receiptKey];
        if(typeof raw!=='string')return null;
        const {owner,token,at}=JSON.parse(raw),age=Date.now()-at;
        return owner && owner===draftOwner() && Number.isSafeInteger(age) && age>=0 && age<30000 &&
          typeof token==='string' && /^receipt_[0-9a-f]{40}$/.test(token) ? token : null;
      }catch{return null;}
    }
  });
  // No character id, search text or memory key in a URL or sessionStorage.
  // Only the active Memory window can consume this one-shot tab handoff.
  const memoryKey=Symbol.for('warmth.core.memory.v1');
  // A warm browser can lose the origin before navigator.onLine changes.
  // The worker only returns a recent connection hint, never a failed URL.
  // Both the source reader and the 3D view use this bounded check.
  function memoryLinkDown(wait=160) {
    let worker;
    try { worker=navigator.serviceWorker?.controller; } catch { return false; }
    if (!worker || typeof MessageChannel!=='function') return false;
    if (navigator.onLine===false) return true;
    return new Promise(resolve=>{
      const {port1,port2}=new MessageChannel();
      const finish=down=>{
        clearTimeout(timer);
        port1.close();
        resolve(down);
      };
      const timer=setTimeout(()=>finish(null),wait);
      port1.onmessage=e=>finish(typeof e.data==='boolean'?e.data:null);
      port1.onmessageerror=()=>finish(null);
      try { worker.postMessage({type:'yw-memory-link'},[port2]); }
      catch { port2.close(); finish(null); }
    });
  }
  const memoryIntent=Object.freeze({
    linkDown:memoryLinkDown,
    async available(){
      // The text is already visible. A busy worker can take longer than
      // the 3D frame budget to answer. Silence is not evidence of a link.
      const down=navigator.onLine===false ? true : await memoryLinkDown(1500);
      if(down===false)return true;
      try {
        const build=TOP.document.querySelector('meta[name="yw-build"]')?.content;
        if(!build || !navigator.serviceWorker?.controller)return false;
        const ready=await Promise.all(['Memory.html','memory.js','memory.css'].map(async file=>{
          const url=new URL(file,location.href).href;
          for(const cacheName of ['yw-shell-'+build,'yw-pages-'+build]){
            const response=await caches.match(url,{cacheName,ignoreVary:true});
            if(response?.ok&&response.type==='basic')return true;
          }
          return false;
        }));
        if(ready.every(Boolean))return true;
      }catch{ /* A private window may not offer Cache Storage. */ }
      if(down!==null || navigator.onLine===false)return false;
      // A previous worker might not know this request. Only on timeout or
      // message failure, check the public document without a referrer,
      // credentials, room data or a response body.
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),1500);
      try{
        const res=await fetch(new URL('Memory.html',location.href),{
          method:'HEAD',credentials:'omit',referrerPolicy:'no-referrer',
          redirect:'error',mode:'same-origin',cache:'no-store',signal:controller.signal
        });
        return res.ok;
      }catch{return false;}
      finally{ clearTimeout(timer); }
    },
    send(token,until){
      const owner=draftOwner(), now=Date.now();
      if(!host || PAGE!=='Universe' || !owner || typeof token!=='string' ||
         !/^[0-9a-f]{40}$/.test(token) || !Number.isSafeInteger(until) || now>=until || until-now>30000)return false;
      try {
        TOP[memoryKey]=JSON.stringify({owner,token,at:now,until});
        return true;
      }catch{return false;}
    },
    take(){
      if(!host || PAGE!=='Memory')return null;
      try {
        const raw=TOP[memoryKey];
        if(typeof raw!=='string')return null;
        delete TOP[memoryKey];
        const {owner,token,at,until}=JSON.parse(raw), now=Date.now();
        if(!owner || draftOwner()!==owner || !Number.isSafeInteger(at) || !Number.isSafeInteger(until) ||
           now<at || now>=until || until-at>30000 || typeof token!=='string' || !/^[0-9a-f]{40}$/.test(token))return '';
        return token;
      }catch{return '';}
    }
  });
  // 同一分頁內的快捷入口只放一份要求。舊網頁的 localStorage 交接仍可讀取。
  // Search hand-offs are receipts in this live tab. Do not copy queries,
  // names, result text or record ids into a URL, history or web storage.
  const findKey=Symbol.for('warmth.os.find.v1');
  const validVisit=v=>typeof v==='string'&&/^[0-9a-f]{40}$/.test(v);
  const findIntent=Object.freeze({
    send({page,token}={}){
      const owner=draftOwner();
      if(!host || PAGE!=='Home' || !owner || !validVisit(token) ||
          !['Files','LifeFile','Main','Group','Workspace'].includes(page))return false;
      try{
        TOP[findKey]=JSON.stringify({owner,page,token,at:Date.now()});
        return true;
      }catch{return false;}
    },
    take(){
      if(!host || !['Files','LifeFile','Main','Group','Workspace'].includes(PAGE))return null;
      try {
        const raw=TOP[findKey];
        if(typeof raw!=='string')return null;
        const {owner,page,token,at}=JSON.parse(raw),age=Date.now()-at;
        if(page!==PAGE)return null;
        delete TOP[findKey];
        return owner && owner===draftOwner() && validVisit(token) &&
          Number.isSafeInteger(age)&&age>=0&&age<30000 ? token : null;
      }catch{return null;}
    },
    async resolve(token,signal){
      const owner=draftOwner();
      if(!host||!owner||!validVisit(token))throw Error('find_changed');
      const found=await api('/api/core/find',{body:{op:'take',token,page:PAGE},signal});
      if(owner!==draftOwner()||!found?.id||detached)throw Error('find_changed');
      return found;
    }
  });
  const conversationKey = 'warmth.openConv';
  const conversationIntent = Object.freeze({
    key:conversationKey,
    send(id,options) {
      if (typeof id !== 'string' || !id) return false;
      try {
        const raw=JSON.stringify({id,t:Date.now(),owner:draftOwner(),set:!!options?.set});
        sessionStorage.setItem(conversationKey,raw);
        if (sessionStorage.getItem(conversationKey)===raw) return true;
      } catch (_) {}
      toast('無法記下要開啟的對話，請從聊天列表進入');
      return false;
    },
    take() {
      try {
        const target=sessionStorage.getItem(conversationKey)!==null ? sessionStorage : localStorage;
        const raw=target.getItem(conversationKey);
        if (!raw) return null;
        target.removeItem(conversationKey);
        const req=JSON.parse(raw), age=Date.now()-req?.t;
        if (!req?.id || typeof req.id!=='string' || !Number.isFinite(age) || age<0 || age>120000 ||
            (Object.hasOwn(req,'owner') && req.owner!==draftOwner())) return null;
        return req;
      } catch (_) { return null; }
    }
  });
  function draftPrefix(uid) { return 'yw.localDraft.' + JSON.stringify(uid) + '.'; }
  var draftLimits = { direct:4000, group:4000, outgoing:4000, 'vn-bookmark':16384, routine:512, 'card-import':2048, 'chat-import':2048 };
  var clashPrefix = 'yw.draftConflict.', tabPrefix = 'yw.tabDraft.';
  function tabStamp(k) { return 'yw.draftTime.' + k; }
  // 偵測意外截斷或放錯位置。既有 v1 草稿在下次寫入時補上校驗碼。
  function draftChecksum(k, time, value) {
    var input = JSON.stringify([k, time, value]), h = 2166136261;
    for (var i = 0; i < input.length; i++) h = Math.imul(h ^ input.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  function encodeDraft(k, text, previous) {
    var time = Date.now();
    return JSON.stringify({ v:1, time:time, text:text, check:draftChecksum(k, time, text),
      previous:previous ? { v:1, text:previous.text, time:previous.time, check:draftChecksum(k,previous.time,previous.text) } : undefined });
  }
  function decodeDraft(k, raw, max) {
    if (raw === null) return null;
    var r = JSON.parse(raw);
    if (!r || r.v !== 1 || typeof r.text !== 'string' || r.text.length > max ||
        !Number.isFinite(r.time) || ('check' in r && r.check !== draftChecksum(k, r.time, r.text))) {
      throw Error('草稿校驗失敗');
    }
    return r;
  }
  function localDraftKeys(prefix) {
    // Storage.key(i) may change order on removal. Keep a fixed list of this
    // account's keys and leave every other account and tab alone.
    var keys = [];
    for (var i = 0, n = localStorage.length; i < n; i++) {
      var k = localStorage.key(i);
      if (k && k.startsWith(prefix + tabPrefix)) keys.push(k);
    }
    return keys;
  }
  function dormantDrafts() {
    var uid = draftOwner();
    if (!uid || localDrafts() !== false) return null;
    var prefix = draftPrefix(uid), keys = new Set(localDraftKeys(prefix));
    if (!keys.size) return null;
    // Old releases could leave keys after opt-out. Return a count only,
    // without reading any stored text. Consent applies to the observed set.
    function resolve(keep) {
      if (uid !== draftOwner() || localDrafts() !== false) throw Error('儲存狀態已改變');
      var now = localDraftKeys(prefix);
      if (now.length !== keys.size || now.some(k => !keys.has(k))) throw Error('紀錄已改變');
      if (keep) localStorage.setItem(prefix + 'enabled', '1');
      else for (var k of keys) localStorage.removeItem(k);
      if (localDrafts() !== keep || (!keep && localDraftKeys(prefix).length)) throw Error('請重新核對');
    }
    return {count:keys.size, resume:() => resolve(true), clear:() => resolve(false)};
  }
  function maySaveDraft(uid,prefix) {
    return !!uid && localStorage.getItem(prefix+'enabled')==='1';
  }
  function localDrafts(enable) {
    var uid = draftOwner();
    if (!uid) return null;
    var prefix = draftPrefix(uid), flag = prefix + 'enabled';
    if (enable === true && localStorage.getItem(flag) !== '1') {
      if (localDraftKeys(prefix).length) return false;
      localStorage.setItem(flag, '1');
    }
    if (enable === false) {
      localStorage.removeItem(flag);
      draftDisk.clear(uid);
      for (var k of localDraftKeys(prefix)) localStorage.removeItem(k);
    }
    return maySaveDraft(uid,prefix);
  }
  // 只列出這個帳號的復原項目。訊息文字只能在檢查版本後按需讀取。
  function draftRecovery() {
    var uid = draftOwner(), enabled = localDrafts(), prefix = draftPrefix(uid);
    var items = [], keys = new Set(), logKey = 'yw.draftLog.' + JSON.stringify(uid);
    function scan(storage, start) {
      for (var i = 0; i < storage.length; i++) {
        var name = storage.key(i);
        if (name && name.startsWith(start + tabPrefix)) keys.add(name.slice(start.length));
      }
    }
    function history() {
      try {
        var rows = JSON.parse(sessionStorage.getItem(logKey) || '[]');
        return rows.filter(function (e) {
          return e && Object.hasOwn(draftLimits, e.kind) && Number.isFinite(e.time) && typeof e.usedTab === 'boolean';
        }).slice(0, 12).map(function (e) { return {kind:e.kind, time:e.time, usedTab:e.usedTab}; });
      } catch (_) { return []; }
    }
    if (!uid) return { signedIn:false, items:[], history:[] };
    scan(sessionStorage, '');
    scan(sessionStorage, clashPrefix);
    if (enabled) scan(localStorage, prefix);
    keys.forEach(function (k) {
      var parts;
      try { parts = JSON.parse(k.slice(tabPrefix.length)); } catch (_) { return; }
      if (!Array.isArray(parts) || parts.length !== 3 || parts[0] !== uid ||
          !Object.hasOwn(draftLimits, parts[1]) || typeof parts[2] !== 'string' || !parts[2]) return;
      var kind = parts[1], max = draftLimits[kind], chat = kind === 'direct' || kind === 'group';
      var sharedKey = prefix + k, clashKey = clashPrefix + k;
      var local = enabled ? localStorage.getItem(sharedKey) : null;
      var clash = sessionStorage.getItem(clashKey), tab = sessionStorage.getItem(k);
      var saved, own, previous, damaged = false;
      try {
        saved = decodeDraft(k, local, max);
        if (chat && saved?.previous) previous = decodeDraft(k, JSON.stringify(saved.previous), max);
        own = decodeDraft(k, clash, max);
        if (tab !== null && tab.length > max) throw Error();
      } catch (_) { damaged = true; }
      var time = Math.max(saved?.time || 0, own?.time || 0, Number(sessionStorage.getItem(tabStamp(k))) || 0);
      var copy = own ? own.text : tab;
      var conflict = !damaged && (clash !== null || (local !== null && tab !== null && saved.text !== tab));
      function check() {
        if (uid !== draftOwner() || localDrafts() !== enabled ||
            (enabled && localStorage.getItem(sharedKey) !== local) ||
            sessionStorage.getItem(clashKey) !== clash || sessionStorage.getItem(k) !== tab)
          throw Error('資料已變動，請重新核對');
      }
      items.push({
        kind:kind, time:time, conflict:conflict, damaged:damaged, shared:local !== null,
        canReplace:!!(conflict && enabled && chat && copy),
        preview:function () {
          check();
          if ((!chat && kind !== 'outgoing') || damaged) return null;
          return { local:saved?.text ?? null, tab:copy };
        },
        snapshot:previous && function () { check(); return previous.text; },
        restorePrevious:previous && function () {
          check();
          if (!chat || damaged || conflict || !enabled) throw Error('請先核對衝突');
          var next = encodeDraft(k,previous.text,saved);
          localStorage.setItem(sharedKey,next);
          if (localStorage.getItem(sharedKey) !== next) throw Error('本機版本已變動');
        },
        dismiss:kind === 'outgoing' && function () {
          check();
          if (damaged || conflict) throw Error('請先核對衝突');
          if (local !== null) localStorage.removeItem(sharedKey);
          if (tab !== null) sessionStorage.removeItem(k);
          sessionStorage.removeItem(tabStamp(k));
        },
        resolve:function (choice) {
          check();
          if (!conflict || (choice !== 'tab' && choice !== 'local')) throw Error('無法處理此項目');
          if (choice === 'tab') {
            if (!enabled || !chat || !copy) throw Error('請回到原頁面核對');
            var next = encodeDraft(k, copy, saved);
            localStorage.setItem(sharedKey, next);
            if (localStorage.getItem(sharedKey) !== next) throw Error('本機版本已變動');
          }
          // 先確認本機版本，再移除這一份分頁副本。不重播書籤、匯入或聊天操作。
          if (clash !== null) sessionStorage.removeItem(clashKey);
          else sessionStorage.removeItem(k);
          try {
            if (clash === null) sessionStorage.removeItem(tabStamp(k));
            var log = history();
            log.unshift({kind:kind, time:Date.now(), usedTab:choice === 'tab'});
            sessionStorage.setItem(logKey, JSON.stringify(log.slice(0, 12)));
          } catch (_) { /* 日誌不足不能推翻已落盤的選擇 */ }
        }
      });
    });
    return { signedIn:true, items:items.sort(function (a,b) {
      return Number(b.conflict) - Number(a.conflict) || b.time - a.time;
    }), history:history() };
  }
  // A fresh WebKit frame can retain a WebCrypto work queue even after the
  // document is discarded. Mint public record IDs in the long-lived shell.
  // Never pass a record or an input value, and leave standalone pages alone.
  function hostUUID() {
    if (host) try {
      if (TOP.WarmthOS && TOP.location.origin === location.origin)
        return TOP.crypto.randomUUID?.();
    } catch { /* an outer or closing frame may be inaccessible */ }
  }
  var outgoing;
  function beginMessage(text) {
    var id = hostUUID() || crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
    outgoing ||= draftStore('outgoing',draftLimits.outgoing);
    if (!outgoing.saveNow(id, text)) {
      toast('送出前無法保留文字，請先檢查儲存空間');
      return null;
    }
    return id;
  }
  function confirmMessage(id, owner) {
    if (outgoing && id && owner === draftOwner()) outgoing.saveNow(id, '');
  }
  function draftStore(kind, max, tabOnly = false) {
    var pending = new Map(), timer, fallback = new Map(), seen = new Map();
    var conflicts = new Map(), retryTab = new Map();
    var chat = kind === 'direct' || kind === 'group', warned = false;
    // Use one identity for both the tab key and the optional durable
    // prefix. Null means the frame belongs to a different profile.
    function locate(id) {
      if (!id) return null;
      var name=String(id), uid=checkedDraftOwner();
      return uid===null ? null : {uid:uid,k:tabPrefix+JSON.stringify([uid,kind,name])};
    }
    function remember(k, raw) {
      // Outgoing IDs are unique per message. Keeping a null entry for
      // each acknowledgement would grow for the lifetime of a chat.
      if (kind==='outgoing' && raw===null) seen.delete(k);
      else seen.set(k,raw);
    }
    function durable(slot, value) {
      if (tabOnly) return;
      var k=slot.k, prefix=draftPrefix(slot.uid), name=prefix+k;
      try {
        if (!maySaveDraft(slot.uid,prefix)) {
          // A composer opened in tab-only mode has not accepted any shared
          // version. If a peer opts in and edits now, do not overwrite it.
          if (chat) seen.set(k, null);
          else seen.delete(k);
          return;
        }
        var raw = localStorage.getItem(name);
        if (value === undefined) {
          remember(k,raw);
          if (raw === null) return;
          return decodeDraft(k, raw, max).text;
        }
        var previous = decodeDraft(k, raw, max);
        // A late second receipt cannot claim an unknown peer's draft.
        if (seen.has(k) ? seen.get(k)!==raw : kind==='outgoing' && raw!==null) {
          fallback.set(k, value);
          var first = !conflicts.has(k);
          if (value) {
            var copy = encodeDraft(k, value);
            sessionStorage.setItem(clashPrefix + k, copy);
            conflicts.set(k, copy);
          } else if (chat && !first && sessionStorage.getItem(clashPrefix + k) === conflicts.get(k)) {
            sessionStorage.removeItem(clashPrefix + k);
            conflicts.delete(k);
          }
          if (chat) {
            // The edit now lives in the conflict copy (or was cleared here).
            // An older tab-only copy must not return after explicit resolution.
            sessionStorage.removeItem(k);
            sessionStorage.removeItem(tabStamp(k));
          }
          if (first) toast(value ? '草稿有不同版本，請到「我的 → 資料與儲存 → 復原與草稿衝突」核對' : '其他分頁已有修改，保留本機版本');
          return;
        }
        // 訊息送出或清空時連同舊版一併移除。任務進度不能回退，以免重做。
        var next = value ? encodeDraft(k, value, chat ? previous : null) : null;
        if (next) localStorage.setItem(name, next);
        else localStorage.removeItem(name);
        remember(k,next);
        return true;
      } catch (_) {
        toast(value === undefined ? '無法讀取本機草稿' : '本機草稿更新失敗，請保留此分頁');
        if (value !== undefined) fallback.set(k, value);
      }
    }
    function flushPending() {
      clearTimeout(timer);
      pending.forEach(function (value, k) {
        try {
          if (value) sessionStorage.setItem(k, value);
          else sessionStorage.removeItem(k);
          fallback.delete(k);
          retryTab.delete(k);
          draftDisk.replaced(k);
          try {
            if (value) sessionStorage.setItem(tabStamp(k), String(Date.now()));
            else sessionStorage.removeItem(tabStamp(k));
          } catch (_) { /* 先保住草稿，時間可略 */ }
        } catch (e) {
          fallback.set(k, value);
          if (!chat && !tabOnly) return;
          if (!warned) toast('分頁草稿暫時無法寫入，關閉前請先複製文字', 5500);
          warned = true;
          // Only retry the default per-tab store. Never overwrite a newer
          // draft, a different profile or an explicitly resolved conflict.
          try {
            retryTab.set(k, sessionStorage.getItem(k));
            window.addEventListener('focus', flush);
          } catch (_) { /* Keep the edit even if the storage API is blocked. */ }
        }
      });
      pending.clear();
      if (warned && !retryTab.size) {
        window.removeEventListener('focus', flush);
        if (!fallback.size) warned = false;
      }
    }
    function flush() {
      if (retryTab.size && currentDraftProfile()) {
        try {
          var uid = draftOwner();
          if (tabOnly || !localDrafts()) retryTab.forEach(function (previous,k) {
            if (JSON.parse(k.slice(tabPrefix.length))[0] !== uid) return;
            if (sessionStorage.getItem(k) !== previous || conflicts.has(k)) {
              retryTab.delete(k);
              return;
            }
            if (fallback.has(k) && !pending.has(k)) pending.set(k, fallback.get(k));
          });
        } catch (_) { /* Storage is still unavailable. Keep the in-memory edit. */ }
      }
      flushPending();
    }
    document.addEventListener('wos:before-update', function (event) {
      try {
        flush();
        // Never assume the in-memory fallback survived. A confirmed
        // conflict copy is independent of a newer shared draft.
        for (const [k,value] of fallback) {
          if (conflicts.has(k) && sessionStorage.getItem(clashPrefix+k) === conflicts.get(k)) continue;
          if (value && sessionStorage.getItem(k) === value && (tabOnly || !localDrafts())) continue;
          event.preventDefault();
          break;
        }
      } catch (_) { event.preventDefault(); }
    });
    window.addEventListener('pagehide', flush);
    document.addEventListener('wos:hidden', flush);
    document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });
    function read(slot) {
      var k=slot.k;
      if (pending.has(k)) return pending.get(k);
      if (conflicts.has(k)) {
        try {
          if (sessionStorage.getItem(clashPrefix + k) !== conflicts.get(k)) {
            conflicts.delete(k);
            fallback.delete(k);
          }
        } catch (_) { /* 儲存暫不可讀時仍保留編輯文字 */ }
      }
      if (fallback.has(k)) return fallback.get(k);
      var saved = durable(slot);
      if (saved !== undefined) return saved;
      var v = '';
      try { v = sessionStorage.getItem(k); } catch (e) { v = null; }
      return (v != null ? v : draftDisk.get(k)).slice(0, max);
    }
    function write(slot,value) {
      var k=slot.k;
      fallback.delete(k);
      retryTab.delete(k);
      if (durable(slot, value)) {
        draftDisk.replaced(k);
        pending.delete(k);
        try { sessionStorage.removeItem(k); sessionStorage.removeItem(tabStamp(k)); } catch (_) {}
        return;
      }
      if (fallback.has(k)) {
        pending.delete(k);
        // 本機儲存空間不足時仍嘗試保留分頁副本，不將此情況算作持久化成功。
        if (value && !conflicts.has(k)) try {
          sessionStorage.setItem(k,value);
          sessionStorage.setItem(tabStamp(k),String(Date.now()));
        } catch (_) {}
        return;
      }
      pending.set(k, value);
      clearTimeout(timer);
      // 聊天與限長的分頁草稿在輸入時就保存，避免在卸載前來不及寫入。
      if (!value || chat || tabOnly) flushPending();
      else timer = setTimeout(flushPending, 250);
    }
    return {
      flush: flush,
      ready: draftDisk.ready,
      // A verified write uses two independent owner / consent snapshots.
      // Neither the owner nor the permission survives this operation.
      saveNow: function (id, text) {
        var value=String(text || '');
        var before=locate(id);
        if (!before || value.length>max) return false;
        write(before,value);
        flush();
        var k=before.k, after=!fallback.has(k) && locate(id);
        var ok=!!after && k===after.k && read(after)===value && !fallback.has(k);
        if (!ok && kind==='outgoing' && value) {
          // beginMessage will not hand out a rejected ID. The text is
          // still in the composer. Never delete a saved recovery copy.
          fallback.delete(k);
          seen.delete(k);
          conflicts.delete(k);
        }
        return ok;
      },
      get: function (id) {
        var slot=locate(id);
        return slot ? read(slot) : '';
      },
      set: function (id, text) {
        var value=String(text || '').slice(0,max);
        var slot=locate(id);
        if (slot) write(slot,value);
      }
    };
  }

  // 僅接受隨網站附上的字型。裝置黑體可直接排版，特殊字型等畫面要用才載入。
  // 字型表由 chizu/fonts 提供，unicode-range 讓瀏覽器自行挑選需要的分片。
  const typefaces = new Map();
  function failedTypeface(name) {
    // 一個字型只等一次重連或重開，避免失敗後在每次輸入時重試。
    const retry = () => {
      if (detached || gated() || document.hidden) return;
      window.removeEventListener('online',retry);
      for (const type of events) document.removeEventListener(type,retry);
      typefaces.delete(name);
      useTypeface(name);
    };
    const events = ['visibilitychange','wos:shown','wos:uncovered'];
    window.addEventListener('online',retry);
    for (const type of events) document.addEventListener(type,retry);
  }
  function useTypeface(name) {
    if (name !== 'hand' && name !== 'round' && name !== 'serif') return;
    if (typefaces.has(name)) return;
    if (name === 'serif') {
      if (!window.FontFace || !document.fonts) return;
      try {
        const url = new URL('fonts/warmth-serif-400.woff2', script?.src || location.href);
        const face = new FontFace('Noto Serif TC', 'local("Noto Serif TC"), local("Songti TC"), url("' + url.href + '")', { display:'swap' });
        document.fonts.add(face);
        typefaces.set(name,face);
        face.loaded.catch(() => {
          document.fonts.delete(face);
          failedTypeface(name);
        });
      } catch { /* 舊版瀏覽器仍可使用系統明體 */ }
      return;
    }
    const link = document.createElement('link');
    const file = name === 'hand' ? 'iansui' : 'huninn';
    link.rel = 'stylesheet';
    link.href = new URL('../chizu/fonts/' + file + '.css', script?.src || location.href).href;
    link.onerror = () => {
      link.remove();
      failedTypeface(name);
    };
    typefaces.set(name,link);
    document.head.appendChild(link);
  }

  // A failed dynamic import is cached by URL for the life of the page.
  // Share a single installer per document. The queue only contains menu
  // providers, never a user's tap or a reference to a selected conversation.
  let menuJob, retryMenus;
  function contextMenus(retry=false) {
    if (menuJob) {
      if (retry) retryMenus?.();
      return menuJob;
    }
    let ready, visible=false, loading=false, attempt=0, timer=0;
    menuJob=new Promise(done=>{ ready=done; });
    const owner=draftOwner();
    const current=()=>currentDraftProfile() && owner===draftOwner();
    function resume() {
      if (loading || !visible || detached || !current()) return;
      // Allow a first offline lookup in the service worker cache.
      if (attempt && navigator.onLine===false) return;
      clearTimeout(timer);
      loading=true;
      const task=attempt ? import('./context-menu.js#retry-'+attempt) : import('./context-menu.js');
      attempt++;
      task.then(api=>{
        stop();
        off();
        retryMenus=null;
        if (current()) ready(api);
      },()=>{
        loading=false;
        // One automatic retry, then only on reconnect, return to foreground
        // or a new explicit request. Fragments don't change the shell key.
        if (attempt===1 && visible && !detached && current() && navigator.onLine!==false)
          timer=setTimeout(resume,850);
      });
    }
    retryMenus=resume;
    const off=bindHost(()=>{
      window.addEventListener('online',resume);
      return ()=>window.removeEventListener('online',resume);
    });
    // A speculative Moments frame can mount before receiving wos:cover.
    const stop=onVisibility(show=>{
      visible=show;
      if (show) resume();
      else clearTimeout(timer);
    });
    return menuJob;
  }

  window.WOS = {
    contextMenus,
    useTypeface,
    pageFile:pageFile,
    listenHost:listenHost, bindHost:bindHost, onOwnerChange:onOwnerChange, onVisibility:onVisibility,
    // 送出前的寫入日誌。只保存可重新編輯的純文字，不記錄悄悄話、工具或付款參數。
    hostUUID,
    beginMessage: beginMessage,
    confirmMessage: confirmMessage,
    draftRecovery: draftRecovery,
    draftStore: draftStore,
    tabDraftStore: (kind, max) => draftStore(kind, max, true),
    isCurrentProfile: currentDraftProfile,
    draftOwner: draftOwner,
    conversationIntent: conversationIntent,
    receiptIntent: receiptIntent,
    memoryIntent: memoryIntent,
    findIntent: findIntent,
    draftChecksum: draftChecksum,
    localDrafts: localDrafts,
    dormantDrafts: dormantDrafts,
    /** 開場主題風格：theme()、on()、pal()（顏色是 'r,g,b' 字串） */
    dream: DREAM,
    /** 由各畫面的 Component 建構子呼叫 */
    attach: function (i) { if (!inst) inst = i; return true; },
    /** 轉接器還要載入其他檔案時：外殼等這個 promise 完成才顯示畫面（最多 1.5 秒） */
    hold: function (p) { if (p && typeof p.then === 'function') holds.push(p); },
    /** 登記轉接器：WOS.adapt('Home', function (inst, WOS) {...}) */
    adapt: function (page, fn) { if (page === PAGE && typeof fn === 'function') { adapters.push(fn); if (ranAdapters && inst) try { fn(inst, window.WOS); } catch (e) { console.warn(e); } } },
    instance: function () { return inst; },
    /** 重畫畫面（改了元件上的常數表之後用） */
    refresh: function () { if (inst && inst.setState) try { inst.setState({ __wosTick: Date.now() }); } catch (e) {} },
    page: PAGE,
    live: !!host,
    host: host,
    api: api,
    toast: toast,
    ui: { notice: bindNotice, sheet: bindSheet, button:uiButton, field:uiField, dialog:uiDialog,
      list:uiList, loading:uiLoading, roleCard:uiRoleCard, voiceBar:uiVoiceBar },
    fit: fit,
    root: function () { return findRoot(); },
    hasBack: hasBack,
    /** 訂閱後端即時事件（message／typing／refresh…），回傳取消函式 */
    on: function (fn) {
      if (!(host && host.subscribe)) return function () {};
      return bindHost(()=>host.subscribe(fn));
    },
    /** 跳到舊版 App 的某個路由（例：'#/chat/xxx'），外層會收起桌面 */
    openApp: function (route) { if (host && host.openApp) host.openApp(route); else toast('請從餘溫主畫面打開完整 App'); },
    /** 改用舊介面（之後開 App 直接是舊介面，右下角可再回來） */
    classic: function () { if (host && host.classic) host.classic(); else toast('請從餘溫主畫面打開完整 App'); },
    /** 打開另一個畫面：WOS.go('Settings')、WOS.go('IconStudio.html')；from＝點到的元素（從那裡放大） */
    go: go,
    /** 在這個畫面裡疊開另一個畫面（聊天裡的朋友圈）；不能疊的就照常打開 */
    openNested: openNested,
    planNested: planNested,
    closeNested: function () { return closeNested(); },
    /** 給疊在裡面的畫面用：拿到「收起這一層」的控制 */
    nestHost: function (child) {
      if (nest && nest.fr.contentWindow === child) return { parentPage: PAGE, close: closeNested, ready: nest.markReady,
        visible: function () { return !!(nest && nest.fr.contentWindow === child && nest.open && !gated() && !detached); } };
      for (var i = 0; i < embeds.length; i++) if (embeds[i].fr.contentWindow === child) return { parentPage: PAGE, close: embeds[i].close, ready: embeds[i].ready, embedded: true };
      return null;
    },
    /** 把一個 iframe 嵌在這個畫面的某個分頁裡（聊天的「角色」分頁）：WOS.embedFrame(iframe, { close, ready })，回傳 { show(看得見嗎), drop() } */
    embedFrame: embedFrame,
    /** 外殼按返回時先問這裡：有疊開的畫面就先收起來 */
    handleBack: backNested,
    /** 外殼的邊緣右滑：有疊開的畫面時拉的是那一層（p＝拉了畫面寬度的幾成，v＝每毫秒幾成） */
    nestDrag: nestDrag,
    nested: !!NEST,
    nestParent: NEST?.parentPage || '',
    /** 回上一個畫面 */
    back: function () { if (host && host.back && host.depth > 0) host.back(); else if (history.length > 1) history.back(); else location.href = 'Home.dc.html'; },
    /** 回主畫面 */
    home: function () { if (host && host.home) host.home(); else location.href = 'Home.dc.html'; }
  };
  // Loading errors must not turn a live app into the standalone demo.
  // The DC runtime can create its root before or after DOMContentLoaded.
  // Block access while recovering and exclude this frame from recents.
  // Several dependencies can fail during the same navigation. A late
  // success must never expose a demo underneath a different failed load.
  let waitingForCode = 0, codeFailed = false, codeGuard, blockedRoot;
  function blockCanvas() {
    const el = document.getElementById('dc-root');
    if (el && !el.inert) {
      blockedRoot = el;
      el.inert = true;
    }
  }
  function waitForPageCode(ready) {
    const W = window.WOS;
    if (!W.live) { W.hold(ready); return; }
    const html = document.documentElement;
    waitingForCode++;
    if (!codeGuard) {
      html.dataset.wosRetry = 'adapter';
      blockCanvas();
      document.addEventListener('wos:mounted', blockCanvas, {once:true});
      codeGuard = document.createElement('style');
      codeGuard.textContent = 'html[data-wos-retry="adapter"] #dc-root{visibility:hidden!important;pointer-events:none!important}';
      document.head.appendChild(codeGuard);
    }
    W.hold(ready.catch(() => false).then(ok => {
      waitingForCode--;
      if (ok) {
        if (waitingForCode || codeFailed) return;
        delete html.dataset.wosRetry;
        document.removeEventListener('wos:mounted', blockCanvas);
        if (blockedRoot) blockedRoot.inert = false;
        codeGuard.remove();
        blockedRoot = codeGuard = null;
        return;
      }
      if (codeFailed || detached) return;
      codeFailed = true;
      let lang;
      try { lang = window.WarmthI18n?.lang?.() || localStorage.getItem('warmth.lang'); } catch { /* use default */ }
      // May be reached before the dictionary, theme or controller is available.
      const copy = {
        'zh-Hans':['这个画面的文件尚未载入，请检查连接后再试。','重新载入','返回'],
        en:['This screen could not load. Check your connection and try again.','Reload','Back'],
        ja:['画面を読み込めませんでした。接続を確認してもう一度お試しください。','再読み込み','戻る'],
        ko:['화면을 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.','새로고침','뒤로']
      };
      const [message, retry, back] = Object.hasOwn(copy, lang) ? copy[lang] :
        ['這個畫面的檔案尚未載入，請檢查連線後再試。','重新載入','返回'];
      // The legacy canvas detector scans divs by width. This fallback
      // must never be mistaken for the DC component on a 390 px screen.
      const box = document.createElement('section');
      box.setAttribute('role', 'alert');
      box.style.cssText = 'position:fixed;inset:0;z-index:2147483600;display:grid;place-content:center;gap:16px;text-align:center;background:Canvas;color:CanvasText;padding:24px;overflow:auto;';
      box.textContent = message;
      const actions = [[retry, () => location.reload()]];
      if (W.page !== 'Home') actions.push([back, () => W.back()]);
      for (const [label, action] of actions) {
        const button = document.createElement('button');
        button.type = 'button'; button.textContent = label;
        button.style.cssText = 'font:inherit;color:inherit;min-height:44px;border-radius:14px;border:1px solid currentColor;background:none;';
        button.addEventListener('click', action);
        box.appendChild(button);
      }
      document.body.appendChild(box);
      // No app canvas exists if the renderer itself failed to arrive.
      // Reveal the recovery actions instead of waiting for a mount event.
      if (PAGE !== 'Home' && !root) {
        try { host?.screenReady?.(PAGE, document.title, window); } catch {}
      }
    }));
  }
  window.WOS.waitForPageCode = waitForPageCode;

  // The local parser registers its API before DOMContentLoaded. A missing
  // script (including an empty 200) leaves only the hidden template. The
  // same recovery path can supply one missing local React prerequisite.
  // Never run a second copy of an already installed parser or use a CDN.
  let repairingDisplay = false;
  async function repairDisplay(needParser) {
    if (repairingDisplay || detached || !host || PAGE === 'Home') return false;
    repairingDisplay = true;
    if (!document.body) await new Promise(done =>
      document.addEventListener('DOMContentLoaded', done, {once:true}));
    if (detached || !currentDraftProfile()) return false;
    let canRetry = false;
    try { canRetry = !navigator.serviceWorker?.controller && navigator.onLine !== false; } catch {}
    // Home has a boot watchdog. A service worker already retries public
    // assets and enforces release pins, so it must never be bypassed.
    if (!canRetry || (!window.WOS.loadScript && document.querySelector('script[src="adapters.js"]'))) {
      waitForPageCode(Promise.resolve(false));
      return false;
    }
    const status = document.createElement('div');
    status.className = 'wos-loading';
    status.setAttribute('role','status');
    status.textContent = '…';
    document.body.appendChild(status);
    let finish;
    waitForPageCode(new Promise(resolve => {
      const timeout = setTimeout(() => finish(false), 5500);
      function mounted() { finish(true); }
      finish = ok => {
        clearTimeout(timeout);
        status.remove();
        document.removeEventListener('wos:mounted',mounted);
        resolve(ok);
      };
      document.addEventListener('wos:mounted',mounted,{once:true});
    }));
    function retry(path) {
      return new Promise((resolve,reject) => {
        if (!status.isConnected || detached || !currentDraftProfile()) return reject();
        const tag = document.querySelector('script[src^="'+path+'"]');
        if (!tag || !/^lib\/[\w.-]+\.js(?:\?v=[a-f0-9]{20})?$/.test(tag.getAttribute('src'))) return reject();
        const url = new URL(tag.src);
        if (url.origin !== location.origin || url.pathname !== new URL(path,location.href).pathname) return reject();
        url.searchParams.set('recover','1');
        const script = document.createElement('script');
        script.src = url.href;
        if (tag.hasAttribute('data-dc-static')) script.setAttribute('data-dc-static','');
        if (tag.integrity) script.integrity = tag.integrity;
        script.onload = resolve;
        script.onerror = reject;
        document.head.appendChild(script);
      });
    }
    try {
      if (!window.React?.createElement) await retry('lib/react.production.min.js');
      if (!window.React?.createElement) throw Error();
      if (!window.ReactDOM?.createRoot) await retry('lib/react-dom.production.min.js');
      if (!window.ReactDOM?.createRoot || detached || !currentDraftProfile()) throw Error();
      if (needParser) await retry('lib/dc-runtime.js');
      if (needParser && !window.__dcBoot) throw Error();
      return true;
    } catch {
      finish(false);
      return false;
    }
  }
  window.WOS.recoverReact = () => repairDisplay(false);
  document.addEventListener('DOMContentLoaded', function () {
    if (!window.WOS.loadScript && document.querySelector('script[src="adapters.js"]')) {
      waitForPageCode(Promise.resolve(false));
    } else if (host && !window.__dcBoot && document.querySelector('script[src^="lib/dc-runtime.js"]') &&
               document.querySelector('x-dc')) {
      repairDisplay(true);
    }
  }, { once: true });
  document.dispatchEvent(new CustomEvent('wos:ready'));
})();

/* 頁內上傳的圖片（/uploads/…，例如自己建立的角色頭像）存在外殼的記憶體裡，
   iframe 裡直接當 <img src> 會變破圖。這裡統一接手：看到 /uploads/ 的圖片或背景，
   就跟外殼拿回來換成 blob 網址（合併重複請求並回收已離開畫面的圖片）。各頁不用自己處理。 */
(function () {
  'use strict';
  var host = null;
  try { if (window.top !== window && window.top.location.origin === location.origin) host = window.top.WarmthOS; } catch (e) { host = null; }
  // 舊外殼換版時，前段已要求重載，本文件沒有建立 WOS。
  if (!window.WOS || !host || typeof host.fetch !== 'function' || !window.MutationObserver) return;
  var RE = /^(?:\.\.)?(\/uploads\/[\w.-]+)$/, BG = /url\((["']?)(?:\.\.)?(\/uploads\/[\w.-]+)\1\)/g;
  // 圖片網址只在這個視窗、這個登入帳號使用。只回收已經沒有顯示的圖片。
  const cache = new Map();
  let observingOwner=false, uploadOwner, retired=false, observer;
  // Local uploads exist in the shell, never at a public URL. A CSS variable
  // is a placeholder, so preparing a hidden profile or a long contact list
  // cannot start a download. Only renderers that mount a node call get().
  const localFill=/var\(--wos-upload-(avatar|image)-([\w-]+),\s*none\)/g;
  const bindings=new Map();
  window.WOS.uploadFill=function(path,avatar,preview=false) {
    if (!/^\/uploads\/(?!\.)[\w.-]{1,180}$/.test(path)) return '';
    const id=btoa(path).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
    return 'var(--wos-upload-'+(preview?'preview':avatar?'avatar':'image')+'-'+id+',none) center / cover no-repeat';
  };
  // A local file path is meaningful only to the host. Never put it in src,
  // even briefly before the mutation observer runs. The variable contains
  // only the validated, encoded path produced by uploadFill.
  // Normalize older relative and absolute forms before building markup.
  // Invalid profile URLs must neither break the roster nor escape to the
  // network as a same-origin /uploads resource.
  function portraitSource(raw) {
    if (typeof raw!=='string') return '';
    const value=raw.trim();
    if (!value || /^(?:data:image\/|blob:)/i.test(value)) return value;
    if (/^(?:\.\.?\/|\/)?uploads\//.test(value)) {
      const path=value.replace(/^(?:\.\.?\/|\/)?uploads\//,'/uploads/').split(/[?#]/,1)[0];
      return /^\/uploads\/(?!\.)[\w.-]{1,180}$/.test(path) ? path : '';
    }
    if (!/^(?:https?:|\/|\.\.?\/|avatars\/)/i.test(value)) return '';
    try {
      const u=new URL(value,location.href);
      if (!/^https?:$/.test(u.protocol)) return '';
      if (u.origin===location.origin && u.pathname.startsWith('/uploads/'))
        return /^\/uploads\/(?!\.)[\w.-]{1,180}$/.test(u.pathname) ? u.pathname : '';
      return value;
    } catch { return ''; }
  }
  window.WOS.portraitSource = portraitSource;
  window.WOS.portraitFill = function(raw) {
    const source=portraitSource(raw);
    return source.startsWith('/uploads/') ? window.WOS.uploadFill(source,true,true) : '';
  };
  window.WOS.portraitImage = function(raw) {
    const fill=window.WOS.portraitFill(raw);
    return fill ? '<img data-wos-portrait alt="" decoding="async" style="--wos-portrait:'+fill+'">' : '';
  };
  function stopUploads() {
    retired=true;
    observer?.disconnect();
    stopPreviews();
    trim(true);
    bindings.clear();
  }
  let maxCount, maxBytes, bytes=0, timer=0;
  function mediaBudget() {
    const compact = navigator.deviceMemory<=4 || navigator.connection?.saveData ||
      window.WarmthFluid?.policy.lowMemory || window.WarmthFluid?.policy.dataSaver;
    maxCount = compact ? 40 : 96;
    maxBytes = (compact?12:32)*1048576;
    // The DOM pins currently displayed blobs. Never clear the upload store.
    if (overBudget()) trim(false);
  }
  mediaBudget();
  window.addEventListener('wos:fluid',mediaBudget);
  function overBudget() { return cache.size>maxCount || bytes>maxBytes; }
  function release(key,e) {
    cache.delete(key);
    e.controller?.abort();
    if (e.url) { URL.revokeObjectURL(e.url); bytes-=e.size; }
    e.wait?.forEach(apply=>apply.drop?.());
    e.wait=null;
  }
  function trim(all,reserve=false) {
    clearTimeout(timer); timer=0;
    if (!all && !reserve && !overBudget()) return;
    const visible=new Set();
    if (!all) for (const el of document.querySelectorAll('img[src^="blob:"],video[poster^="blob:"],a[download][href^="blob:"],[style*="blob:"]')) {
      if (el.tagName==='IMG') visible.add(el.src);
      if (el.tagName==='VIDEO') visible.add(el.poster);
      if (el.tagName==='A') visible.add(el.href);
      for (const match of (el.getAttribute('style')||'').matchAll(/blob:[^"')\s]+/g)) visible.add(match[0]);
    }
    for (const [key,e] of cache) {
      if (!all && (reserve ? cache.size<=maxCount*.75 && bytes<=maxBytes*.75 : !overBudget())) break;
      if (all || (e.url && !visible.has(e.url))) release(key,e);
    }
  }
  function later() {
    if (!timer && overBudget()) timer=setTimeout(()=>trim(false),800);
  }
  window.addEventListener('pagehide',ev=>ev.persisted ? trim(false) : stopUploads());
  window.addEventListener('wos:discard',stopUploads);
  window.addEventListener('storage', ev => {
    if (!observingOwner || (ev.key && ev.key !== 'yowen_session')) return;
    // A token refresh for this profile must not revoke displayed images.
    // A profile change must clear their CSS as well as their object URLs.
    if (!window.WOS.isCurrentProfile() || window.WOS.draftOwner() !== uploadOwner) stopUploads();
  });
  document.addEventListener('wos:hidden',()=>trim(false));
  function get(p) {
    if (!observingOwner) {
      observingOwner=true;
      uploadOwner=window.WOS.draftOwner();
      window.WOS.onOwnerChange(stopUploads);
    }
    if (retired || !window.WOS.isCurrentProfile()) return {};
    let e=cache.get(p);
    const owner=window.WOS.draftOwner();
    if (e && e.owner!==owner) { release(p,e); e=null; }
    if (e) { cache.delete(p); cache.set(p,e); return e; }
    e={url:'',wait:new Set(),owner,size:0,controller:new AbortController()};
    cache.set(p,e);
    Promise.resolve().then(()=>{
      if (retired || !window.WOS.isCurrentProfile() || owner!==window.WOS.draftOwner() || cache.get(p)!==e)
        throw Error('inactive');
      return host.fetch(p,{signal:e.controller.signal});
    }).then(r=>{
      if (!r?.ok) throw Error('HTTP');
      return r.blob();
    }).then(blob=>{
      if (cache.get(p)!==e) return;
      if (retired || !window.WOS.isCurrentProfile() || owner!==window.WOS.draftOwner()) return release(p,e);
      // During rapid scrolling the idle pass may be hundreds of images away.
      // Evict a small batch of inactive entries before creating the next URL.
      if (e.thumbnail && (cache.size>maxCount || bytes+blob.size>maxBytes)) trim(false,true);
      e.controller=null;
      e.url=URL.createObjectURL(blob);
      e.size=blob.size; bytes+=e.size;
      const waiting=e.wait;
      e.wait=null;
      for (const apply of waiting) {
        // A disposed consumer must not invalidate the URL for other rows.
        try { apply(e.url); } catch { /* other previews still need this blob */ }
      }
      // A retry in the full-screen viewer may have recovered a failed bubble.
      for (const job of failedPreviews) if (job.path===p) job.paint(e.url);
      later();
    }).catch(()=>{
      // 下次呈現可重試，避免短暫失敗永久污染快取。
      if (cache.get(p)===e) {
        const pending=e.wait;
        release(p,e);
        pending?.forEach(apply=>{try { apply.failed?.(); } catch { /* detached view */ }});
      }
    });
    return e;
  }
  // Visible thumbnails share uploaded bytes with avatars and chat images.
  // Dropping the last listener cancels work that hasn't produced a URL yet.
  window.WOS.watchUpload=function(path,paint) {
    if (!/^\/uploads\/(?!\.)[\w.-]{1,180}$/.test(path)) { paint(''); return null; }
    const e=get(path);
    if (e.url) { paint(e.url); return null; }
    if (!e.wait) { paint(''); return null; }
    e.thumbnail=true;
    const apply=url=>{if (!retired && cache.get(path)===e) paint(url);};
    apply.failed=()=>paint('');
    e.wait.add(apply);
    return ()=>unsubscribe(path,e,apply);
  };

  // At most one outstanding read per rendered slot. Entries exist only
  // while the shared blob is pending. A thumbnail may still need it after
  // its avatar was replaced, or vice versa.
  const mounted=el=>el.isConnected && el.ownerDocument===document;
  function unsubscribe(path,e,apply) {
    if (e.wait?.delete(apply) && !e.wait.size && cache.get(path)===e) release(path,e);
  }
  function bind(el,slot,path,paint) {
    const old=bindings.get(el)?.get(slot);
    if (old && old.path===path) return;
    old?.cancel();
    if (!path) return;
    const e=get(path);
    if (e.url) { paint(e.url); return; }
    if (!e.wait) return;
    let slots=bindings.get(el);
    if (!slots) bindings.set(el,slots=new Map());
    function drop() {
      slots.delete(slot);
      if (!slots.size) bindings.delete(el);
    }
    function apply(url) {
      drop();
      if (!retired && mounted(el)) paint(url);
    }
    apply.drop=drop;
    slots.set(slot,{path,cancel(){drop();unsubscribe(path,e,apply);}});
    e.wait.add(apply);
  }
  function fixImg(el) {
    // Keep the local source while a virtualized row is detached. A real
    // replacement src (including an empty one) wins over the earlier path.
    const raw=el.getAttribute('src');
    const path=RE.exec(raw??el.getAttribute('data-up-src')??'')?.[1];
    if (!path) {
      bind(el,'src',null);
      if (raw!==null) el.removeAttribute('data-up-src');
      return;
    }
    if (raw!==null) {
      el.setAttribute('data-up-src',path);
      el.removeAttribute('src');
    }
    bind(el,'src',path,url=>{
      if (el.getAttribute('data-up-src')!==path || el.hasAttribute('src')) return;
      el.removeAttribute('data-up-src');
      el.src=url;
    });
  }
  function decoded(key) {
    let path;
    try { path=atob(key.replaceAll('-','+').replaceAll('_','/')); } catch { return; }
    if (/^\/uploads\/(?!\.)[\w.-]{1,180}$/.test(path)) return path;
  }
  function paintBg(el,path,url) {
    const style=el.getAttribute('style')||'';
    let avatar=false;
    const image='url("'+url+'")';
    const next=style.replace(localFill,(all,kind,key)=>{
      if (decoded(key)!==path) return all;
      if (kind==='avatar') avatar=true;
      return image;
    }).replace(BG,(all,q,p)=>p===path?image:all);
    if (next!==style) el.setAttribute('style',next);
    if (avatar) el.style.color='transparent';
  }
  // A photo can have a mounted button long before it reaches the chat viewport.
  // Keep its source in the CSS variable so a recycled element can be observed
  // again without storing a second permanent set of object URLs in the chat.
  const previewFill = /var\((--wos-upload-preview-([\w-]+)),\s*none\)/;
  let view, active = false, stopVisibility;
  const previewJobs = new Map(), failedPreviews = new Set();
  function reconnectPreviews() {
    // Take a snapshot: an invalid path may fail immediately during sync.
    for (const job of [...failedPreviews]) job.retry();
  }
  function startPreviews() {
    if (stopVisibility) return;
    window.addEventListener('online', reconnectPreviews);
    if (window.IntersectionObserver) view = new IntersectionObserver(entries => {
      for (const item of entries) {
        const job = previewJobs.get(item.target);
        if (job) { job.near = item.isIntersecting; job.sync(); }
      }
    }, { rootMargin:'240px 0px', scrollMargin:'240px 0px' });
    stopVisibility = window.WOS.onVisibility(on => {
      active = on;
      for (const job of previewJobs.values()) job.sync();
      if (!on) trim(false);
    });
  }
  function stopPreviews() {
    window.removeEventListener('online', reconnectPreviews);
    view?.disconnect();
    view = null;
    stopVisibility?.();
    stopVisibility = null;
    for (const job of previewJobs.values()) job.cancel();
  }
  function preview(el, match) {
    const old = previewJobs.get(el);
    if (!match && !old) return;
    if (match && old?.field === match[1]) { old.restore(); return; }
    old?.cancel();
    if (!match || retired) return;
    const portrait=el.tagName==='IMG' && el.hasAttribute('data-wos-portrait');
    const [,field,id] = match, path = decoded(id);
    if (!path) return;
    startPreviews();
    let slots = bindings.get(el);
    if (!slots) bindings.set(el, slots = new Map());
    let url = '', stop, started = false;
    const current = () => !retired && mounted(el) && previewJobs.get(el) === job &&
      (el.getAttribute('style') || '').includes('var(' + field + ',');
    function clear() {
      failedPreviews.delete(job);
      stop?.();
      stop = null;
      started = false;
      if (url && portrait && el.getAttribute('src')===url) {
        el.removeAttribute('src');
        el.dispatchEvent(new CustomEvent('wos:portrait-removed', { bubbles:true }));
      } else if (url) el.style.removeProperty(field);
      url = '';
    }
    function restore() {
      // Resizing a bubble can rewrite style even though the image did not change.
      if (portrait) {
        if (url && el.getAttribute('src')!==url) el.src=url;
        return;
      }
      if (url && !el.style.getPropertyValue(field).includes(url))
        el.style.setProperty(field, 'url("' + url + '")');
    }
    const job = {
      // A replacement may arrive before the first intersection report.
      // In that interval it may join a read, but never start a new one.
      path, field, near:view ? null : true, restore,
      retry() { clear(); job.sync(); },
      paint(src) {
        if (!current() || !active) return;
        if (job.near===null) {
          // The blob stays in the bounded cache. Paint only once visible.
          started=false;
          stop=null;
          return;
        }
        if (!job.near) return;
        if (!src) {
          failedPreviews.add(job);
          if (portrait) el.dispatchEvent(new CustomEvent('wos:photo-failed', { bubbles:true }));
          return;
        }
        failedPreviews.delete(job);
        url = src;
        restore();
        el.dispatchEvent(new CustomEvent('wos:photo', { bubbles:true, detail:{ path, url } }));
      },
      cancel() {
        view?.unobserve(el);
        clear();
        previewJobs.delete(el);
        if (!previewJobs.size && stopVisibility) stopPreviews();
        slots.delete('preview');
        if (!slots.size) bindings.delete(el);
      },
      sync() {
        if (!active || job.near===false || !current()) { clear(); return; }
        if (started) return;
        if (job.near===null) {
          const pending=portrait && cache.get(path);
          if (!pending?.wait?.size || pending.owner!==window.WOS.draftOwner()) return;
        }
        started = true;
        stop = window.WOS.watchUpload(path, job.paint);
      }
    };
    slots.set('preview', job);
    previewJobs.set(el, job);
    if (view) view.observe(el);
    // The mutation observer binds replacements before detaching old rows.
    // Acquire an existing request now, while its last listener still exists.
    if (!view || portrait) job.sync();
  }
  function fixBg(el) {
    const style=el.getAttribute('style')||'';
    let paths;
    if (style.includes('--wos-upload-') || style.includes('/uploads/')) {
      paths=new Set();
      for (const [,,key] of style.matchAll(localFill)) {
        const p=decoded(key);
        if (p) paths.add(p);
      }
      for (const match of style.matchAll(BG)) paths.add(match[2]);
    }
    const slots=bindings.size && bindings.get(el);
    if (mounted(el) && (style.includes('--wos-upload-preview-') || previewJobs.has(el)))
      preview(el,previewFill.exec(style));
    if ((!paths && !slots) || !mounted(el)) return;
    if (slots) for (const [key,job] of slots) {
      if (key!=='src' && key!=='preview' && !paths?.has(key)) job.cancel();
    }
    if (paths) for (const p of paths) bind(el,p,p,url=>paintBg(el,p,url));
  }
  function scan(n) {
    if (n.tagName==='IMG') fixImg(n);
    if (n.hasAttribute('style') || bindings.has(n)) fixBg(n);
    if (!n.firstElementChild) return;
    const files=n.querySelectorAll('img[src*="/uploads/"],img[data-up-src],[style*="/uploads/"],[style*="--wos-upload-"]');
    for (const el of files) {
      if (el.tagName==='IMG') fixImg(el);
      if (el.hasAttribute('style')) fixBg(el);
    }
  }
  function mutations(list) {
    later();
    // The frequent case is an isolated style change while scrolling.
    if (list.length===1 && list[0].type==='attributes') {
      const r=list[0], el=r.target;
      if (r.attributeName==='style') fixBg(el);
      else if (el.tagName==='IMG' && mounted(el)) fixImg(el);
      return;
    }
    // Read only the final DOM. Track subtrees separately from leaves: a
    // batch of adjacent rows needs no ancestor walks or selector queries.
    let roots, styles, images, detached=false;
    for (let i=0;i<list.length;i++) {
      const r=list[i];
      if (r.type==='attributes') {
        if (r.attributeName==='style') (styles??=new Set()).add(r.target);
        else if (r.target.tagName==='IMG') (images??=new Set()).add(r.target);
        continue;
      }
      const added=r.addedNodes;
      for (let j=0;j<added.length;j++) {
        const el=added[j];
        if (el.nodeType!==1) continue;
        if (el.firstElementChild) {
          if (mounted(el)) (roots??=new Set()).add(el);
        } else {
          if (el.tagName==='IMG') (images??=new Set()).add(el);
          if (el.hasAttribute('style') || bindings.size && bindings.has(el)) (styles??=new Set()).add(el);
        }
      }
      if (!detached && bindings.size) {
        const removed=r.removedNodes;
        for (let j=0;j<removed.length;j++) if (removed[j].nodeType===1) {detached=true;break;}
      }
    }
    function covered(el) {
      for (;el;el=el.parentElement) if (roots.has(el)) return true;
      return false;
    }
    if (roots) for (const el of roots) if (roots.size===1 || !covered(el.parentElement)) scan(el);
    // A pending style or src may have been cleared during reparenting.
    if (images) for (const el of images)
      if (mounted(el) && (!roots || bindings.has(el) || !covered(el))) fixImg(el);
    if (styles) for (const el of styles)
      if (!roots || bindings.has(el) || !covered(el)) fixBg(el);
    if (detached) for (const [el,slots] of bindings)
      if (!mounted(el)) for (const job of slots.values()) job.cancel();
  }
  function start() {
    scan(document.documentElement);
    observer=new MutationObserver(mutations);
    observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'style'] });
  }
  if (document.documentElement) start(); else document.addEventListener('DOMContentLoaded', start);
})();
