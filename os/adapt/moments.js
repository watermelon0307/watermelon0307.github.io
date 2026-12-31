// Only loaded by Moments.dc.html. Shared helpers live in ../adapters.js.
'use strict';
window.WOS?.bindPageAdapter?.('Moments', function ({
  W, LIVE, loadScript, reloadOnFlag, fxFlag, loadFx
}) {
  // 朋友圈：聊天主題也有朋友圈的版本，跟著消息列表的主題一起換
  W.adapt('Moments', function () {
    if (!LIVE) return;
    loadScript('wx-themes.js').then(function (ok) { if (ok && window.WXT) { window.WXT.moments(W); if (window.WXT.guard) window.WXT.guard(W); } });
  });

  // 朋友圈的頭像戴上頭像框：按鈕的 aria-label 是「查看 名字」，用名字對回角色
  function wearMoments(feed, inst) {
    if (!feed || feed.__fw) return; feed.__fw = 1;
    W.loadFrames().then(function (ok) {
      if (!ok) return;
      var me = '', active = false;
      try { me = ((JSON.parse(localStorage.getItem('yowen_session') || 'null') || {}).nick) || ''; } catch (e) { me = ''; }
      function whoOf(n) { return n === '我' || (me && n === me) ? 'me' : inst?.__momentFrameId?.(n) || null; }
      function each(sel, fn) { Array.prototype.forEach.call(root.querySelectorAll(sel), fn); }
      var root = feed.closest('[data-wos-root]') || document.body;
      function scan() {
        if (!active || !root.isConnected || !W.isCurrentProfile()) return;
        // 動態卡片上的頭像
        each('button.av[aria-label^="查看 "]', function (b) { window.FrameWear.apply(b, whoOf(b.getAttribute('aria-label').slice(3)), {}); });
        each('button.ch > span.av', function (a) { var c = a.parentNode.querySelector('.cn'); window.FrameWear.apply(a, c ? whoOf(c.textContent.trim()) : null, {}); });
        // 封面上的大頭像（自己的、點進朋友的朋友圈時朋友的）會動
        each('button.pav[aria-label="編輯頭像與名字"]', function (b) { window.FrameWear.apply(b, 'me', { live: true }); });
        each('section.pc[aria-label$=" 的朋友圈"] > .pav', function (d) { window.FrameWear.apply(d, whoOf(d.parentNode.getAttribute('aria-label').slice(0, -5)), { live: true }); });
      }
      // Frame decorations follow the visible feed. No extra roster fetch
      // and no subtree scans while this window is parked.
      var timer;
      function plan() {
        if (!active) return;
        clearTimeout(timer);
        timer = setTimeout(scan, 120);
      }
      function changed(e) { if (e.key === 'warmth.frames.equip') plan(); }
      var observer = new MutationObserver(plan);
      W.onVisibility(function (visible) {
        active = visible;
        if (!visible) {
          clearTimeout(timer);
          observer.disconnect();
          window.removeEventListener('storage', changed);
          if (inst?.__momentFramesChanged === plan) delete inst.__momentFramesChanged;
          return;
        }
        if (inst) inst.__momentFramesChanged = plan;
        window.addEventListener('storage', changed);
        observer.observe(root, { childList:true, subtree:true, attributes:true, attributeFilter:['aria-label'] });
        scan();
      });
    });
  }
  W.adapt('Moments', function (inst) { var f = document.getElementById('mfeed'); if (f) wearMoments(f, inst); });
  // 相機、相簿的「發朋友圈」：打開發文框，照片已經放好；兔兔跳跳的分享另外帶一段文字（text，可以只有文字）
  W.adapt('Moments', function (inst) {
    if (!inst || typeof inst.openComp !== 'function') return;
    function take() {
      var v = null;
      try { v = JSON.parse(sessionStorage.getItem('warmth.moments.compose') || 'null'); } catch (e) { v = null; }
      var imgs = v && Array.isArray(v.imgs) ? v.imgs.filter(function (d) { return typeof d === 'string' && d; }) : [];
      var text = v && typeof v.text === 'string' ? v.text.slice(0, 2000) : '';
      if (!v || (!imgs.length && !text.trim()) || Date.now() - (v.t || 0) > 120000) return;
      try { sessionStorage.removeItem('warmth.moments.compose'); } catch (e) { /* 略過 */ }
      setTimeout(function () { try { var p = { imgs: imgs.slice(0, 9).map(function (d) { return { d: d }; }) }; if (text.trim()) p.text = text; inst.openComp(p); } catch (e) { /* 略過 */ } }, 380);
    }
    take();
    document.addEventListener('wos:shown', function () { setTimeout(take, 80); });
    window.addEventListener('focus', take);
  });

  // 朋友圈：滑動時漸進模糊＋多層景深、上下緣漸進模糊、按住卡片立體傾斜、點擊光效
  W.adapt('Moments', function () {
    reloadOnFlag('moments');
    if (!fxFlag('moments')) return;
    loadFx().then(function (FX) {
      var feed = document.getElementById('mfeed');
      if (!FX || !feed) return;
      var host = feed.parentElement;
      host.style.setProperty('--fx-edge-tint', 'color-mix(in srgb, var(--base, #0B1030) 45%, transparent)');
      FX.depth(feed, 'article, .gbox', { blur: 5, focus: 0.4 });
      wearMoments(feed);
      FX.edge(feed, { host: host, size: 64 });
      // 模糊帶要壓在底部 Dock（z-index 30）下面，Dock 本身才不會被糊掉
      Array.prototype.forEach.call(host.querySelectorAll(':scope > .fx-edge'), function (e) { e.style.zIndex = '29'; });
      FX.tilt(feed, 'article', { max: 5 });
      FX.light(W.root() || document.body);
      // 換好友分組時：舊內容糊掉、新內容由遠而近一層層清晰（漸進虛化＋多層卡片透視）
      var gbar = document.getElementById('mgbar');
      if (gbar) gbar.addEventListener('click', function (e) {
        if (!e.target.closest('.chip') || !FX.on('depth') || !feed.animate) return;
        requestAnimationFrame(function () { requestAnimationFrame(function () {
          var top = feed.getBoundingClientRect().top, n = 0;
          Array.prototype.forEach.call(feed.querySelectorAll('article, .gbox, .fold'), function (a) {
            var r = a.getBoundingClientRect();
            if (r.bottom < top || r.top > top + feed.clientHeight || n > 6) return;
            a.animate([
              { filter: 'blur(10px)', transform: 'translateY(' + (16 + n * 6) + 'px) scale(' + (0.95 - n * 0.01).toFixed(3) + ')', opacity: 0.3 },
              { filter: 'blur(0px)', transform: 'none', opacity: 1 }
            ], { duration: 520, delay: n * 60, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
            n++;
          });
        }); });
      }, true);
    });
  });
});
