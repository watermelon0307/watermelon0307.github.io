/* 餘溫的獎勵廣告（外殼這一層；各 App 用 window.top.YWAds 呼叫）
 *
 * YWAds.reward({ name, reward }) → Promise<{ status: 'viewed'|'dismissed'|'unavailable', detail }>
 *   viewed      看完了，可以給獎勵
 *   dismissed   看到一半關掉了
 *   unavailable 現在沒有廣告（沒填到、被擋、太頻繁、這台裝置不支援）
 * YWAds.mode：'adsense'｜'gam'｜'demo'（沒有設定廣告帳號時用示範廣告，流程可以走，但不會賺錢）
 *
 * 只有使用者自己按「看一支廣告」才會播；聊天等地方不會出現廣告。
 * 廣告播放前後會發出 yw-ad-start／yw-ad-end 事件（音樂可以先停）。
 */
(function () {
  'use strict';
  if (window.YWAds) return;
  var C = window.YW_ADS_CONFIG || {};
  var mode = C.provider === 'adsense' && /^ca-pub-\d{10,20}$/.test(String(C.adsenseClient || '')) ? 'adsense'
    : C.provider === 'gam' && /^\/\d+\/.+/.test(String(C.gamAdUnit || '')) ? 'gam' : 'demo';
  var loaded = {}, busy = false;

  function emit(n) { try { window.dispatchEvent(new CustomEvent(n)); } catch (e) { /* 略過 */ } }
  function load(src, attrs) {
    if (loaded[src]) return loaded[src];
    loaded[src] = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.async = true; s.src = src; s.crossOrigin = 'anonymous';
      for (var k in attrs || {}) s.setAttribute(k, attrs[k]);
      s.onload = function () { res(); };
      s.onerror = function () { delete loaded[src]; rej(new Error('廣告程式載入失敗（可能被擋）')); };
      document.head.appendChild(s);
    });
    return loaded[src];
  }

  // ---------- Google AdSense：H5 遊戲廣告（Ad Placement API） ----------
  function adsenseReady() {
    var client = String(C.adsenseClient);
    var attrs = { 'data-ad-client': client };
    if (C.test) attrs['data-adbreak-test'] = 'on';
    window.adsbygoogle = window.adsbygoogle || [];
    if (C.nonPersonalized) window.adsbygoogle.requestNonPersonalizedAds = 1;
    if (!window.adBreak) { window.adBreak = window.adConfig = function (o) { window.adsbygoogle.push(o); }; }
    return load('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(client), attrs).then(function () {
      if (!adsenseReady.done) { adsenseReady.done = true; try { window.adConfig({ preloadAdBreaks: 'on', sound: 'on' }); } catch (e) { /* 略過 */ } }
    });
  }
  function adsenseReward(name) {
    return adsenseReady().then(function () {
      return new Promise(function (res) {
        var done = false, to = setTimeout(function () { fin('unavailable', 'timeout'); }, 12000);
        function fin(st, d) { if (done) return; done = true; clearTimeout(to); res({ status: st, detail: d || '' }); }
        try {
          window.adBreak({
            type: 'reward', name: name,
            beforeAd: function () { clearTimeout(to); emit('yw-ad-start'); },
            afterAd: function () { emit('yw-ad-end'); },
            beforeReward: function (showAdFn) { clearTimeout(to); showAdFn(); },   // 使用者已經在我們的畫面上按了「看廣告」
            adDismissed: function () { fin('dismissed'); },
            adViewed: function () { fin('viewed'); },
            adBreakDone: function (info) { var st = info && info.breakStatus; fin(st === 'viewed' ? 'viewed' : st === 'dismissed' ? 'dismissed' : 'unavailable', st); }
          });
        } catch (e) { fin('unavailable', 'error'); }
      });
    }, function () { return { status: 'unavailable', detail: 'blocked' }; });
  }

  // ---------- Google Ad Manager：網頁獎勵廣告 ----------
  function gamReward() {
    return load('https://securepubads.g.doubleclick.net/tag/js/gpt.js').then(function () {
      return new Promise(function (res) {
        var g = window.googletag = window.googletag || { cmd: [] };
        g.cmd.push(function () {
          var slot = g.defineOutOfPageSlot(String(C.gamAdUnit), g.enums.OutOfPageFormat.REWARDED);
          if (!slot) { res({ status: 'unavailable', detail: 'unsupported' }); return; }
          var pa = g.pubads(), granted = false, done = false, shown = false;
          function fin(st, d) {
            if (done) return; done = true; clearTimeout(to);
            ['rewardedSlotReady', 'rewardedSlotGranted', 'rewardedSlotClosed', 'slotRenderEnded'].forEach(function (n, i) { try { pa.removeEventListener(n, [onReady, onGranted, onClosed, onRender][i]); } catch (e) { /* 略過 */ } });
            try { g.destroySlots([slot]); } catch (e) { /* 略過 */ }
            res({ status: st, detail: d || '' });
          }
          function onReady(e) { if (e.slot !== slot) return; shown = true; clearTimeout(to); emit('yw-ad-start'); e.makeRewardedVisible(); }
          function onGranted(e) { if (e.slot === slot) granted = true; }
          function onClosed(e) { if (e.slot !== slot) return; emit('yw-ad-end'); fin(granted ? 'viewed' : 'dismissed'); }
          function onRender(e) { if (e.slot === slot && e.isEmpty) fin('unavailable', 'empty'); }
          var to = setTimeout(function () { if (!shown) fin('unavailable', 'timeout'); }, 15000);
          slot.addService(pa);
          pa.addEventListener('rewardedSlotReady', onReady);
          pa.addEventListener('rewardedSlotGranted', onGranted);
          pa.addEventListener('rewardedSlotClosed', onClosed);
          pa.addEventListener('slotRenderEnded', onRender);
          if (C.nonPersonalized && pa.setPrivacySettings) pa.setPrivacySettings({ nonPersonalizedAds: true });
          g.enableServices();
          g.display(slot);
        });
      });
    }, function () { return { status: 'unavailable', detail: 'blocked' }; });
  }

  // ---------- 示範廣告（還沒有接廣告帳號時） ----------
  var CSS = '.ywad{position:fixed;inset:0;z-index:2147483600;display:grid;place-items:center;background:rgba(4,7,14,.78);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);font:14px/1.6 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif;color:#E8EDF6;animation:ywadIn .35s ease both}' +
    '@keyframes ywadIn{from{opacity:0}}' +
    '.ywad-card{position:relative;width:min(340px,88vw);border-radius:28px;overflow:hidden;background:linear-gradient(170deg,#141C30,#0B1020);box-shadow:0 30px 80px rgba(0,0,0,.6),inset 0 0 0 1px rgba(205,181,138,.22);animation:ywadUp .5s cubic-bezier(.22,1,.36,1) both}' +
    '@keyframes ywadUp{from{transform:translateY(24px) scale(.97);opacity:0}}' +
    '.ywad-art{position:relative;height:200px;overflow:hidden;background:radial-gradient(90% 80% at 30% 20%,#3B4A8C,#121A33 70%)}' +
    '.ywad-art i{position:absolute;border-radius:50%;filter:blur(2px);animation:ywadF 6s ease-in-out infinite alternate}' +
    '.ywad-art i:nth-child(1){width:150px;height:150px;left:20px;top:30px;background:radial-gradient(circle at 35% 30%,#FFE9C8,#E9B7D4 45%,rgba(185,165,255,.2) 70%)}' +
    '.ywad-art i:nth-child(2){width:90px;height:90px;right:30px;top:70px;background:radial-gradient(circle at 35% 30%,#C9F2E6,#7FB8E8 55%,rgba(127,184,232,0) 72%);animation-delay:-2s}' +
    '.ywad-art i:nth-child(3){width:40px;height:40px;right:110px;top:24px;background:radial-gradient(circle,#fff,rgba(255,255,255,0) 70%);animation-delay:-4s}' +
    '@keyframes ywadF{to{transform:translate(14px,-10px) scale(1.06)}}' +
    '.ywad-tag{position:absolute;left:14px;top:14px;height:22px;padding:0 9px;border-radius:11px;font:600 10px/22px "JetBrains Mono",monospace;letter-spacing:.16em;color:#14110A;background:#E9D7AE}' +
    '.ywad-x{position:absolute;right:12px;top:12px;width:34px;height:34px;border:0;border-radius:17px;color:#fff;background:rgba(0,0,0,.35);font-size:18px;line-height:34px;cursor:pointer}' +
    '.ywad-ring{position:absolute;right:16px;bottom:14px;width:44px;height:44px}' +
    '.ywad-ring svg{width:44px;height:44px;transform:rotate(-90deg)}.ywad-ring circle{fill:none;stroke-width:3}' +
    '.ywad-ring b{position:absolute;inset:0;display:grid;place-items:center;font:600 14px "JetBrains Mono",monospace}' +
    '.ywad-body{padding:16px 18px 18px}.ywad-body h3{margin:0;font:600 17px "Noto Serif TC",serif;letter-spacing:.08em}' +
    '.ywad-body p{margin:6px 0 0;font-size:12.5px;color:#9AAAC3}' +
    '.ywad-go{display:block;width:100%;height:48px;margin-top:14px;border:0;border-radius:24px;font:700 14.5px inherit;font-family:inherit;letter-spacing:.08em;color:#14110A;background:linear-gradient(120deg,#F6EBD0,#CDB58A);cursor:pointer;transition:opacity .2s}' +
    '.ywad-go[disabled]{opacity:.35;cursor:default}';
  function demoReward(opts) {
    return new Promise(function (res) {
      if (!document.getElementById('ywad-css')) { var st = document.createElement('style'); st.id = 'ywad-css'; st.textContent = CSS; document.head.appendChild(st); }
      var sec = 5, left = sec, C2 = 2 * Math.PI * 19;
      var el = document.createElement('div'); el.className = 'ywad'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '示範廣告');
      el.innerHTML = '<div class="ywad-card"><div class="ywad-art"><i></i><i></i><i></i><span class="ywad-tag">廣告示範 · AD</span><button type="button" class="ywad-x" aria-label="關閉">×</button>' +
        '<div class="ywad-ring"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19" stroke="rgba(255,255,255,.18)"/><circle class="fg" cx="22" cy="22" r="19" stroke="#E9D7AE" stroke-linecap="round" stroke-dasharray="' + C2.toFixed(1) + '" stroke-dashoffset="0"/></svg><b>' + sec + '</b></div></div>' +
        '<div class="ywad-body"><h3>這裡會播一支廣告</h3><p>營運方還沒接上廣告帳號，現在是示範：不會賺到廣告費，但流程和正式的一樣。看完就能拿到獎勵：' + String((opts && opts.reward) || '獎勵').replace(/[<>&]/g, '') + '。</p>' +
        '<button type="button" class="ywad-go" disabled>還有 ' + sec + ' 秒</button></div></div>';
      document.body.appendChild(el);
      emit('yw-ad-start');
      var fg = el.querySelector('.fg'), num = el.querySelector('.ywad-ring b'), go = el.querySelector('.ywad-go');
      var t0 = Date.now(), tm = setInterval(function () {
        var e = (Date.now() - t0) / 1000; left = Math.max(0, Math.ceil(sec - e));
        fg.setAttribute('stroke-dashoffset', String(Math.min(C2, C2 * e / sec).toFixed(1)));
        num.textContent = String(left);
        if (left > 0) { go.textContent = '還有 ' + left + ' 秒'; return; }
        clearInterval(tm); go.disabled = false; go.textContent = '領取獎勵'; num.textContent = '✓';
      }, 120);
      function close(st) { clearInterval(tm); el.style.transition = 'opacity .2s'; el.style.opacity = '0'; setTimeout(function () { el.remove(); }, 220); emit('yw-ad-end'); res({ status: st, detail: 'demo' }); }
      go.addEventListener('click', function () { if (!go.disabled) close('viewed'); });
      el.querySelector('.ywad-x').addEventListener('click', function () {
        if (left > 0 && !window.confirm('現在關掉就拿不到獎勵，確定要關嗎？')) return;
        close(left > 0 ? 'dismissed' : 'viewed');
      });
    });
  }

  window.YWAds = {
    get mode() { return mode; },
    /** 播一支獎勵廣告；同時間只播一支 */
    reward: function (opts) {
      opts = opts || {};
      if (busy) return Promise.resolve({ status: 'unavailable', detail: 'busy' });
      busy = true;
      var p = mode === 'adsense' ? adsenseReward(String(opts.name || 'reward').replace(/[^\w-]/g, '').slice(0, 40) || 'reward')
        : mode === 'gam' ? gamReward() : demoReward(opts);
      return p.then(function (r) { busy = false; return r; }, function () { busy = false; return { status: 'unavailable', detail: 'error' }; });
    }
  };
  // AdSense 先預載，第一次按的時候比較快有廣告
  if (mode === 'adsense') setTimeout(function () { adsenseReady().catch(function () {}); }, 6000);
})();
