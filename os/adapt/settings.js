// Only loaded by Settings.dc.html. Shared helpers live in ../adapters.js.
'use strict';
window.WOS?.bindPageAdapter?.('Settings', function ({
  W
}) {
  // ============================================================
  // 「我的」（Settings.dc.html）：這台裝置、帳號、服務那些列，以及把系統項目接到 App 本體
  // 列先放在 #stpool（藏著），擺到哪一類的哪一張卡片由 settings-hub.js 的 LAYOUT 決定
  // ============================================================
  var CHEV = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--wk-ink-3)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"></path></svg>';
  function row(id, title, sub, grad, d) {   // grad：舊版的圖示底色，Quiet Night 改成單色線條圖示後不用了（留著參數，呼叫的地方不用改）
    return '<button class="row" data-wos="' + id + '"><span class="tile"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"></path></svg></span><span style="flex:1;min-width:0"><span class="rt">' + title + '</span><span class="rs">' + sub + '</span></span>' + CHEV + '</button>';
  }
  W.adapt('Settings', function (inst) {
    var root = W.root(), sc = root && (root.querySelector('#stmain') || root.querySelector('.ns'));
    if (!sc) return;
    var host = W.host;
    var pool = document.createElement('div');
    pool.id = 'stpool'; pool.hidden = true;
    var inst0 = false; try { inst0 = !!(host && host.installed); } catch (er) { inst0 = false; }
    // App 版（或已經從主畫面打開）：不用再出現「加入主畫面」，這台的事都在「這台手機」
    var natApp = false; try { natApp = !!(window.top.YWDevice && window.top.YWDevice.info.native); } catch (er) { natApp = false; }
    var I18 = (function () { try { return window.WarmthI18n || null; } catch (e) { return null; } })();
    function stickySub() { var k = window.WarmthSticky ? window.WarmthSticky.label() : '跟著戀人'; return T('set.sticky.sub', 'TA 每天在主畫面留一張便利貼') + ' · ' + ({ '已關閉': T('set.sticky.off', '已關閉'), '跟著戀人': T('set.sticky.auto', '跟著戀人'), '指定的角色': T('set.sticky.pick', '指定的角色') }[k] || k); }
    function transMode() { try { var v = localStorage.getItem('warmth.fx.trans'); return !v ? 'auto' : v === 'classic' || v === 'off' ? v : 'veil'; } catch (er) { return 'veil'; } }
    function vautoOn() { try { return localStorage.getItem('warmth.voice.autoplay') === '1'; } catch (er) { return false; } }
    function vautoSub() { return vautoOn() ? T('set.vauto.on', '開 · TA 傳來的新訊息會用 TA 的聲音自動唸（點一下關閉）') : T('set.vauto.off', '關 · 點泡泡上方的播放鍵才唸（點一下打開）'); }
    function transSub() {
      var m = transMode();
      return m === 'auto' ? '自動 · 從圖示展開，忙碌時淡入' : m === 'veil' ? T('set.trans.veil', '光幕 · 換 App 時一道柔光掠過（點一下切換）') : m === 'classic' ? T('set.trans.classic', '經典 · 從圖示放大、左右滑動（點一下切換）') : T('set.trans.none', '關閉 · 直接換畫面，沒有動畫（點一下切換）');
    }
    function lockSub() { var on = false; try { on = !!window.top.WarmthOS.screenLock.on; } catch (er) { on = false; } return on ? T('set.lock.on', '開著 · 打開餘溫要先解鎖') : T('set.lock.off', '關著 · 可以用圖案或數字鎖住餘溫的畫面'); }
    pool.innerHTML =
      (natApp || inst0 ? '' : row('install', T('set.install', '加入主畫面'), T('set.install.off', '從主畫面打開是全螢幕、沒有網址列，TA 的通知也收得到'), ['#C9B8FF', '#6F8BFF'], 'M5 3.5h14v17H5zM12 8.5v7M8.5 12h7')) +
      row('percept', T('set.percept', '感知'), T('set.percept.sub', '到家、下雨、拍了照片……妳的生活有動靜，TA 才敲門'), ['#FFD9B8', '#E07A3F'], 'M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM7 12h2.5l1.2-2.5 2 5 1.3-2.5H17') +
      row('device', T('set.device', '這台手機'), T('set.device.sub', '這台能做什麼、關著也收得到 TA 的訊息、讓 TA 讀什麼都在這裡'), ['#B9D4FF', '#5E7FD6'], 'M8 3.5h8a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 19V5A1.5 1.5 0 0 1 8 3.5zM10.5 6h3M9.5 11.5h.01M12 11.5h.01M14.5 11.5h.01M9.5 14.5h.01M12 14.5h.01') +
      row('screenlock', T('set.lock', '鎖屏'), lockSub(), ['#C9D8FA', '#5B78D6'], 'M6.5 10.5h11v9.5h-11zM8.7 10.5V8a3.3 3.3 0 0 1 6.6 0v2.5M12 14.2v2') +
      row('frames', T('set.frames', '頭像框工坊'), T('set.frames.sub', '530 多款頭像框、貼紙、材質與動態特效，做好可以戴在聊天和朋友圈'), ['#F6E2B8', '#C99A5B'], 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 1.5v2M4.6 4.6l1.4 1.4M19.4 4.6L18 6') +
      row('pet', T('set.pet', '桌寵小屋'), T('set.pet.sub', '孵出棉花兔、夜影貓、水晶龍，用陪伴值養大、分支進化，牠們會跟著你在做的事換動作'), ['#FFD1E5', '#B49CFF'], 'M12 3.5c-3.6 0-6.5 5-6.5 9.2A6.5 6.5 0 0 0 12 19.5a6.5 6.5 0 0 0 6.5-6.8c0-4.2-2.9-9.2-6.5-9.2zM9.5 12.5h.01M14.5 12.5h.01M10.5 15.2c.8.6 2.2.6 3 0') +
      row('music', T('set.music', '網易雲播放器'), host && host.music && host.music.configured ? T('set.music.on', '已連接 · 一起聽') : T('set.music.off', '雲端一鍵部署、和 TA 一起聽'), ['#FF9AA8', '#E5474F'], 'M9 18.5V6l10-2v12.5M9 18.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z') +
      row('sticky', T('set.sticky', '桌面便利貼'), stickySub(), ['#FFF0B0', '#E0B84A'], 'M5 4.5h14v9.5l-5 5H5zM14 19v-5h5M8.5 9h7M8.5 12.5h4') +
      row('vautoplay', T('set.vauto', '自動播放語音'), vautoSub(), ['#FFD39A', '#E0805A'], 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11') +
      row('trans', T('set.trans', '轉場風格'), transSub(), ['#C9D8FA', '#5B78D6'], 'M4 19 10 5M11 19 17 5M18 19 21 12') +
      row('fx', T('set.fx', '動效、靈動島與開場'), T('set.fx.sub', '靈動島要顯示什麼、開場主題（手機桌布與圖示跟著換）、開場長度（只影響這台裝置）'), ['#8FE3FF', '#4F7BFF'], 'M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4zM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z') +
      row('fav', T('fav.title', '收藏夾'), T('set.fav.sub', '收藏喜歡的聊天記錄，之後慢慢回味'), ['#CDB58A', '#9A7B4A'], 'M6 3.5h12v17l-6-4-6 4z') +
      row('read', T('read.title', '一起看書'), T('set.read.sub', '選一位角色一起看，讀到哪都記得；想聊的那一段可以帶進你們的聊天'), ['#C7A86B', '#8A6B3A'], 'M5 4.5h6a2 2 0 0 1 2 2v12.5a2 2 0 0 0-2-1.8H5zM19 4.5h-6a2 2 0 0 0-2 2v10.7a2 2 0 0 1 2-1.8h6z');
    // i18n：有載到就用，沒有就退回中文
    function T(key, zh) { return I18 && I18.t ? I18.t(key, zh) : zh; }
    function pickLang() {
      if (!I18) { W.toast(T('lang.unloaded', '語言切換尚未載入')); return; }
      var ov = document.createElement('div');
      ov.setAttribute('style', 'position:fixed;inset:0;z-index:99999;display:flex;align-items:flex-end;justify-content:center;background:var(--wk-scrim)');
      var card = document.createElement('div');
      card.setAttribute('style', 'width:100%;max-width:420px;margin:0 10px calc(10px + env(safe-area-inset-bottom,0px));background:var(--wk-surface-solid);color:var(--wk-ink);border-radius:24px;overflow:hidden;box-shadow:var(--wk-edge),var(--wk-float-shadow)');
      var prefs = window.WarmthLanguages;
      var close = function () {
        document.removeEventListener('wos:hidden', close);
        ov.remove();
      };
      document.addEventListener('wos:hidden', close);
      card.style.maxHeight = '85dvh';
      card.style.overflowY = 'auto';
      card.style.padding = '18px';
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-label', T('lang.name', '語言'));
      var selects = {};
      ['interface','input','reply','voice','target'].forEach(function (role) {
        var label = document.createElement('label');
        label.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 0;border-bottom:1px solid var(--wk-line)';
        label.textContent = I18.t('lang.' + role) + (role === 'voice' ? ' · ' + I18.t('lang.voiceBrowser') : '');
        var select = selects[role] = document.createElement('select');
        select.name = role;
        select.style.cssText = 'font-size:16px;padding:8px;max-width:52%;border-radius:10px;background:var(--wk-surface-2);color:inherit';
        if (role !== 'interface') select.add(new Option(T('lang.auto', '自動'), ''));
        I18.langs().forEach(function (l) { select.add(new Option(l.label, l.code)); });
        select.value = role === 'interface' ? I18.lang() : prefs.get(role);
        label.appendChild(select);
        card.appendChild(label);
      });
      var error = document.createElement('div');
      error.setAttribute('role', 'alert');
      card.appendChild(error);
      function action(title, handler) {
        var button = document.createElement('button');
        button.style.cssText = 'width:50%;padding:15px 0;background:none;color:inherit;border:0;font-size:16px';
        button.textContent = title;
        button.onclick = handler;
        card.appendChild(button);
      }
      action(T('common.cancel', '取消'), close);
      action(T('common.save', '儲存'), function () {
        var values = {};
        Object.keys(selects).forEach(function (role) { values[role] = selects[role].value; });
        if (!prefs.save(values)) { error.textContent = T('lang.error', '無法儲存語言設定'); return; }
        var changed = values.interface !== I18.lang();
        I18.setLang(values.interface, {reloading:changed});
        close();
        if (changed) window.location.reload();
      });
      ov.onclick = function (event) { if (event.target === ov) close(); };
      ov.onkeydown = function (event) { if (event.key === 'Escape') close(); };
      ov.appendChild(card);
      document.body.appendChild(ov);
      selects.interface.focus();
    }
    // 美團外賣（os/meituan-agent.js，在外殼頁）：TA 在聊天裡幫你配清單；設定只在這台裝置
    function mtAgent() { try { return window.top.YWMeituan || null; } catch (er) { return null; } }
    function mtSub() {
      var M = mtAgent(), c = M ? M.cfg() : null;
      if (!c || !c.on) return T('set.meituan.sub', '讓 TA 在聊天裡幫你配外賣清單，你自己到美團挑店付款（預設關閉）');
      return T('set.meituan.on', '已開啟') + (c.budget ? ' · ' + T('set.meituan.budget', '預算') + ' ' + c.budget + ' ' + T('set.meituan.yuan', '元') : '') + ' · ' + T('set.meituan.on.sub', 'TA 會幫你配清單，下單付款都在美團');
    }
    // 帳號與身分（多重身分）：顯示目前的身分（暱稱＋@專屬 ID），點了打開身分中心的管理頁
    function idnApi() { try { if (window.top.YWIdn) return window.top.YWIdn; } catch (er) { /* 用自己的 */ } return window.YWIdn || null; }
    function idnSub() {
      var Y = idnApi(), a = null, on = false;
      try { on = !!(Y && Y.online && Y.online()); a = Y && Y.active ? Y.active() : null; } catch (er) { a = null; }
      if (!on) return T('set.identity.off', '登入雲端帳號後可以建立小號');
      if (!a) return T('set.identity.sub', '切換、建立與管理你的身分（小號）');
      return (a.nickname || '') + (a.handle ? ' · @' + a.handle : '');
    }
    pool.innerHTML +=
      row('security', T('set.security', '帳號與安全'), T('set.security.sub', '登入方式、密碼、登出所有裝置、匯出資料、刪除帳號'), ['#D6E4F5', '#5A7FA8'], 'M12 3.5 5 6.5v5c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9v-5zM9.2 12l2 2 3.6-3.8') +
      row('identity', T('set.identity', '帳號與身分'), '', ['#C9B8FF', '#7B8BFF'], 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.3M18.5 14.2a6.5 6.5 0 0 1 3 5.8') +
      row('agent', '智能代理', '餘溫 Link、日常巡檢、工具與任務', ['#70DAC7', '#135C60'], 'M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2') +
      row('phone', T('set.phone', 'TA 與裝置'), T('set.phone.sub', '電腦與手機配對、角色操作權限、虛擬手機與夜間門禁'), ['#A8E6D8', '#4C9BD8'], 'M7.5 3.5h9v17h-9zM11 17.5h2M10 7.5h4') +
      row('meituan', T('set.meituan', '美團外賣'), mtSub(), ['#FFE680', '#F5A800'], 'M4.5 9.5h15l-1.3 10.2a1.5 1.5 0 0 1-1.5 1.3H7.3a1.5 1.5 0 0 1-1.5-1.3zM8.5 9.5V7.2a3.5 3.5 0 0 1 7 0v2.3M9.5 13.5c.7 1.2 1.5 1.8 2.5 1.8s1.8-.6 2.5-1.8') +
      row('lang', T('lang.name', '語言'), (I18 ? I18.labelOf(I18.lang()) + ' · ' : '') + T('lang.sub', '介面語言（接進多語的畫面會跟著切換）'), ['#8FD3FF', '#6F8BFF'], 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM3.5 12h17M12 3.5c2.5 2.3 3.8 5.3 3.8 8.5S14.5 18.2 12 20.5M12 3.5C9.5 5.8 8.2 8.8 8.2 12s1.3 6.2 3.8 8.5') +
      row('perf', T('me.r.perf', '本機效能診斷'), T('me.r.perf.s', '量測畫面、資源與資料庫耗時'), ['#8FD3FF','#6F8BFF'], 'M3 12h4l3-8 4 16 3-8h4') +
      row('feedback', T('set.feedback', '錯誤回報與建議'), T('set.feedback.sub', '遇到問題或有想法，直接告訴我們；回覆會出現在「我的回報」'), ['#C9F2E6', '#4FA88C'], 'M4.5 6h15v10h-8l-4 3.5V16h-3zM9 10.5h6M9 13h4') +
      row('length', T('set.length', '聊天長度'), T('set.length.sub', '每句回覆的長度與虹幣價格；額度用完後怎麼扣'), ['#E5D6FA', '#9B7BC9'], 'M5 7h14M5 12h10M5 17h6') +
      row('tone', T('set.tone', '18+ 模式'), T('set.tone.sub', '成年戀愛向的角色照個性可以講粗話、完整描寫親密場景（預設關閉）'), ['#F7C6CF', '#B5485F'], 'M4.5 6h15v10h-8l-4 3.5V16h-3zM9 9.2l1.2 3.6M12 9.2l1.2 3.6M15 9.2l-.4 1.6') +
      row('notice', T('set.notice', '公告與更新'), T('set.notice.sub', '官方公告、活動與每一次的版本更新內容'), ['#FFE2CC', '#E08A5E'], 'M5 10.5 17 6v12L5 13.5zM5 10.5H3.5v3H5M8 14l1.2 4.5h2.3L10.5 15') +
      row('logout', T('settings.logout', '退出登入'), T('settings.logout.sub', '登出這個帳號，回到登入畫面'), ['#C0C7D6', '#7E8AA6'], 'M15 4.5H6.5v15H15M10 12h9M16 8.5 19.5 12 16 15.5');
    sc.appendChild(pool);
    function rowText(el, value) { if (el && el.textContent !== value) el.textContent = value; }
    function paintIdn() { rowText(sc.querySelector('[data-wos="identity"] .rs'), idnSub()); }
    paintIdn();
    try { var Yw = idnApi(); if (Yw && Yw.on) W.bindHost(()=>Yw.on(paintIdn)); } catch (er) { /* 略過 */ }
    window.addEventListener('storage', function (e) {
      if (e.key === 'yw.idn') paintIdn();
      if (e.key === null || e.key === 'warmth.voice.autoplay')
        rowText(sc.querySelector('[data-wos="vautoplay"] .rs'), vautoSub());
    });
    function refreshSettingsRows() {
      paintIdn();
      for (const [name, sub] of [['vautoplay', vautoSub], ['trans', transSub], ['sticky', stickySub], ['screenlock', lockSub]]) {
        const el = sc.querySelector('[data-wos="'+name+'"] .rs');
        if (el) rowText(el, sub());
      }
    }
    document.addEventListener('wos:shown', refreshSettingsRows);
    document.addEventListener('wos:uncovered', refreshSettingsRows);
    // 自稱未成年 → 戀愛線與 18+ 暫停；已滿 18 的人可以在這裡自己重新確認（不用證明、不問原因）
    function ageChk() {
      if (!W.live) return;
      W.api('/api/safety').then(function (sf) {
        var cur = sc.querySelector('[data-wos="agechk"]');
        if (sf && sf.minor) {
          if (cur) return;
          var tmp = document.createElement('div');
          tmp.innerHTML = row('agechk', T('set.agechk', '年齡需要重新確認'), T('set.agechk.sub', '你之前提過自己未滿 18 歲，戀愛與 18+ 先暫停了。如果你已經成年，點這裡重新確認'), ['#FFE3B8', '#D9894A'], 'M12 3.5 20.5 19H3.5zM12 9.5v4.5M12 16.6h.01');
          window.WarmthMe.place(tmp.firstChild);
        } else if (cur) window.WarmthMe.drop('agechk');   // 已經在別處解除：把這一列收掉
      }).catch(function () { /* 讀不到就不動 */ });
    }
    ageChk();
    document.addEventListener('wos:shown', ageChk);   // 設定頁會留在背景（或被別的畫面蓋住），回來時再看一次
    window.addEventListener('wos:uncover', ageChk);
    sc.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button.row');
      if (!b || !sc.contains(b)) return;
      var id = b.getAttribute('data-wos');
      if (id === 'frames') { W.go('Frames.html', b); return; }
      if (id === 'install') { if (host && host.installGuide) host.installGuide(); else W.go('Device.html#install', b); return; }
      if (id === 'device') { W.go('Device.html', b); return; }
      if (id === 'screenlock') { W.go('LockScreen.html', b); return; }
      if (id === 'percept') { W.go('Percept.html', b); return; }
      if (id === 'pet') { W.go('Pet.html', b); return; }
      if (id === 'sticky') { if (window.WarmthSticky) window.WarmthSticky.choose(function () { var sEl = b.querySelector('.rs'); if (sEl) sEl.textContent = stickySub(); }); return; }
      if (id === 'vautoplay') {   // 聊天室自動播放語音（os/chat-voice.js 讀 warmth.voice.autoplay）
        var von, saved = false;
        try {
          var key = 'warmth.voice.autoplay';
          von = localStorage.getItem(key) !== '1';
          if (von) localStorage.setItem(key, '1'); else localStorage.removeItem(key);
          saved = (localStorage.getItem(key) === '1') === von;
        } catch (er) { /* Keep the last known label if storage is unavailable. */ }
        if (!saved) {
          W.toast(T('looks.lookStorage', '本機儲存失敗，請檢查可用空間及權限。'));
          return;
        }
        try { var U = window.top.YWAudioUnlock; if (U) U(); } catch (er) { /* 略過 */ }
        var vEl = b.querySelector('.rs'); if (vEl) vEl.textContent = vautoSub();
        W.toast(von ? T('set.vauto.toast.on', '已開啟自動播放語音') : T('set.vauto.toast.off', '已關閉自動播放語音'));
        return;
      }
      if (id === 'trans') {   // 自動 → 光幕 → 經典 → 關閉 → 自動
        var nx = { auto:'veil', veil: 'classic', classic: 'off', off: 'auto' }[transMode()];
        try { if (nx==='auto') localStorage.removeItem('warmth.fx.trans'); else localStorage.setItem('warmth.fx.trans', nx); } catch (er) { /* 存不了就不換 */ }
        var subEl = b.querySelector('.rs');
        if (subEl) subEl.textContent = transSub();
        W.toast(nx === 'auto' ? '已換成自動轉場' : nx === 'veil' ? T('set.trans.on', '已換成光幕轉場') : nx === 'classic' ? T('set.trans.off', '已換成經典轉場') : T('set.trans.noned', '已關閉轉場動畫'));
        return;
      }
      if (id === 'agechk') {
        e.preventDefault(); e.stopPropagation();
        if (!window.confirm('確認你已經年滿 18 歲嗎？\n確認後，戀愛向角色和 18+ 模式會恢復可用（18+ 模式仍然要你自己再打開）。')) return;
        W.api('/api/safety/minor', { body: { clear: true } }).then(function (sf) {
          if (sf && sf.minor) { W.toast('沒有改成功，等一下再試一次'); return; }
          window.WarmthMe.drop('agechk'); W.toast('已重新確認，謝謝你');
        }, function () { W.toast('沒有改成功，等一下再試一次'); });
        return;
      }
      if (id === 'identity') { W.go('Identity.html#manage', b); return; }
      if (id === 'security') { W.go('Account', b); return; }
      if (id === 'perf') {
        Promise.resolve().then(()=>window.top.YWDiag.performance()).catch(()=>W.toast('暫時無法載入效能診斷'));
        return;
      }
      if (id === 'feedback') { W.go('Feedback.html', b); return; }
      if (id === 'tone') { try { var Tn = window.top.YWTone; if (Tn && Tn.sheet) { Tn.sheet(); return; } } catch (er2) { /* 略過 */ } if (W.toast) W.toast('18+ 模式暫時打不開'); return; }
      if (id === 'length') { try { var Ln = window.top.YWLen; if (Ln) { Ln.sheet(); return; } } catch (er) { /* 略過 */ } if (W.toast) W.toast('聊天長度暫時打不開'); return; }
      if (id === 'notice') { try { var N = window.top.YWNotice; if (N) { N.open(); return; } } catch (er) { /* 略過 */ } if (W.toast) W.toast('公告暫時打不開'); return; }
      if (id === 'agent') { W.go('Agent.html', b); return; }
      if (id === 'phone') { W.go('PhoneAgent.html', b); return; }
      if (id === 'meituan') {
        e.preventDefault(); e.stopPropagation();
        var Mt = mtAgent();
        if (!Mt) { W.toast('請從 WARMTH OS 主畫面打開完整 App'); return; }
        Mt.sheet({ onSave: function () { var rs = b.querySelector('.rs'); if (rs) rs.textContent = mtSub(); } });
        return;
      }
      if (id === 'fav') { W.go('Favorites.html', b); return; }
      if (id === 'read') { W.go('Read.html', b); return; }
      if (id === 'music') { if (host && host.music) { if (!host.music.configured && host.music.cloud) host.music.cloud(); else host.music.setup(); } else W.toast('請從 WARMTH OS 主畫面打開完整 App'); return; }
      if (id === 'fx') { var isl = null; try { isl = window.top.WarmthIsland; } catch (er) { isl = null; } if (isl) isl.settings(); else W.toast('請從 WARMTH OS 主畫面打開完整 App'); return; }
      if (id === 'lang') { e.preventDefault(); e.stopPropagation(); pickLang(); return; }
      if (id === 'logout') {
        e.preventDefault(); e.stopPropagation();
        if (!window.confirm(T('logout.confirm', '要退出登入嗎？\n下次要再用這個帳號登入，才看得到你的角色和聊天。'))) return;
        var Y = null; try { Y = window.top.YowenID; } catch (er) { Y = null; }
        var done = function () { try { window.top.location.reload(); } catch (er) { location.reload(); } };
        if (Y && typeof Y.logout === 'function') { Promise.resolve(Y.logout()).then(done, done); }
        else { try { localStorage.removeItem('yowen_session'); localStorage.removeItem('yowen_supabase_auth_v1'); } catch (er) {} done(); }
        return;
      }
      if (!W.live) return;
      // 設定頁自己的列：看 data-wos（列名會跟著語言換，不能再比中文字）；舊版沒有 data-wos 的才退回比列名
      var t = (b.querySelector('.rt') || {}).textContent || '';
      if (id === 'backup' || (!id && /^備份到檔案/.test(t))) { e.preventDefault(); e.stopPropagation(); backup(); return; }
      if (id === 'restore' || (!id && /^從備份還原/.test(t))) { e.preventDefault(); e.stopPropagation(); restore(); return; }
      if (id === 'ai' || (!id && /^AI (服務|與語音)/.test(t))) { e.preventDefault(); e.stopPropagation(); W.go('AI.html', b); return; }
      // MCP 一律在萬物互聯（Connect.html）：服務、工具權限、角色權限都在那裡；舊的 #/me/mcp 不再用
      if (id === 'mcp' || (!id && /^(外部服務|萬物互聯)/.test(t))) { e.preventDefault(); e.stopPropagation(); W.go('Connect.html#mcp', b); return; }
      var map = [['diag', /^連線診斷/, '#/me/diagnostics']];
      for (var i = 0; i < map.length; i++) {
        if (id === map[i][0] || (!id && map[i][1].test(t))) { e.preventDefault(); e.stopPropagation(); W.openApp(map[i][2]); return; }
      }
    }, true);

    // 「AI 服務」那一列的說明：換成真的預設服務（原型顯示的是本機假資料）。聲音的設定在「聲音與通話」（Voice.html）
    if (W.live && inst && typeof inst.renderVals === 'function') {
      var aiRow = null;
      var origVals = inst.renderVals;
      inst.renderVals = function () {
        var v = origVals.apply(this, arguments);
        v.prov = Object.assign({}, v.prov, { row: retired ? '' : (aiRow || T('core.loading', '讀取中…')) });
        return v;
      };
      var aiVersion = 0, aiVisible = false, retired = false;
      function refreshAi() {
        if (!aiVisible || retired) return;
        const version = ++aiVersion;
        const current = () => version === aiVersion && aiVisible && !retired && (!W.isCurrentProfile || W.isCurrentProfile());
        // 同一輪變更只查最後一次，舊的讀取也不能蓋過剛切換的設定。
        Promise.resolve().then(() => current() && W.api('/api/providers?view=label')).then((data) => {
          if (!current()) return;
          if (!data || (data.provider === undefined && !Array.isArray(data.providers))) throw Error();
          // 舊版服務忽略 view，仍可讀取原本的清單。
          const d = Array.isArray(data.providers) ? data.providers.find(p => p.id === data.defaultId) : data.provider;
          const row = d ? (d.name || 'AI') + ' · ' + (d.model || '') : T('set.ai.unset', '還沒有設定 AI');
          if (aiRow === row) return;
          aiRow = row;
          inst.setState({});
        }).catch(function () {
          if (!current() || aiRow) return;
          aiRow = T('set.ai.unavailable', '暫時無法讀取 AI 設定');
          inst.setState({});
        });
      }
      function showAi(show) {
        aiVisible = show;
        if (show) refreshAi();
        else ++aiVersion;
      }
      if (W.onOwnerChange) W.onOwnerChange(() => {
        retired = true; aiRow = null; ++aiVersion;
        inst.setState({});
      });
      if (W.onVisibility) W.onVisibility(showAi);
      else {
        showAi(!document.hidden);
        document.addEventListener('wos:shown', () => showAi(!document.hidden));
        document.addEventListener('wos:hidden', () => showAi(false));
        document.addEventListener('visibilitychange', () => showAi(!document.hidden));
      }
      window.addEventListener('storage', function (e) { if (e.key === 'warmth.ai.rev') refreshAi(); });
    }

    // 備份、還原、清除：原型是假的進度條，這裡改成真的資料
    function local() { try { return window.top.__yuwenLocal || null; } catch (er) { return null; } }
    function backup() {
      var L = local();
      if (L && L.backup) { try { L.backup(); } catch (er) { W.toast('備份沒有成功：' + (er && er.message || '請再試一次')); } return; }
      var win = null;
      try { win = window.top.open('/api/export', '_blank'); } catch (er) { win = null; }
      if (!win) W.toast('瀏覽器擋住了新分頁：請允許彈出視窗後再試一次');
    }
    function restore() {
      var L = local();
      // 先打開「存檔備份與還原」：自動備份、從檔案還原、雲端存檔都在裡面
      if (L && L.openBackups) { try { L.openBackups(); } catch (er) { W.toast('打不開備份：' + (er && er.message || '請再試一次')); } return; }
      if (L && L.restore) { try { L.restore(); } catch (er) { W.toast('還原沒有成功：' + (er && er.message || '請再試一次')); } return; }
      W.toast('伺服器版的資料存在伺服器上，不需要從檔案還原');
    }
    if (inst && typeof inst.clearAll === 'function' && W.live) {
      inst.clearAll = function () {
        inst.setState({ hold: false });
        W.toast('正在清除全部資料…');
        var L = local();
        var go = L && L.reset ? Promise.resolve().then(function () { return L.reset(); }) : W.api('/api/data?confirm=' + encodeURIComponent('清除'), { method: 'DELETE' });
        go.then(function () {
          var top = window.top;
          try {
            var ks = [];
            for (var i = 0; i < top.localStorage.length; i++) { var k = top.localStorage.key(i); if (k && /^(warmth\.|wos[._]|anima\.|yuwen\.onboarding)/.test(k)) ks.push(k); }
            ks.forEach(function (k) { top.localStorage.removeItem(k); });
          } catch (er) {}
          try { top.indexedDB.deleteDatabase('anima'); } catch (er) {}
          try { top.indexedDB.deleteDatabase('warmth-chat-video'); } catch (er) {}   // 聊天裡傳過的影片本體（chat-pics.js）
          try { top.indexedDB.deleteDatabase('warmth-travel'); } catch (er) {}   // 行跡的照片（os/travel/steps.mjs）
          try { top.WMCPVault.wipe(); } catch (er) {}   // 萬物互聯的金鑰與 GitHub Token（mcp-vault.js）
          try { top.indexedDB.deleteDatabase('warmth-look-slots'); } catch (er) {}   // 外觀方案裡的照片（look-slots.js）
          setTimeout(function () { top.location.reload(); }, 300);
        }).catch(function (er) { W.toast('沒有清除成功：' + (er && er.message || '請再試一次')); });
      };
    }

    // 待辦與行事曆（2026-12-17）：TA 在聊天裡用 add_todo／complete_todo 改了待辦（後端發 refresh todos）、
    // 別的視窗改了「讓 TA 知道你的行程」（refresh life:share）、角色或全部重新整理：設定頁看得到時馬上重讀，看不到時等回來再讀
    if (W.live && inst && typeof inst.lifeLoad === 'function') {
      var lifeShown = true, lifeDirty = false;
      if (W.onVisibility) W.onVisibility(function (show) {
        const resume = !lifeShown;
        inst.lifeShown = lifeShown = show;
        if (!show) {
          clearTimeout(inst.lifeT);
          if (inst.lv) ++inst.lv.cal;
        }
        else if (resume || lifeDirty) { lifeDirty = false; inst.lifeLoad(); }
      });
      W.on(function (ev) {
        if (!ev || ev.type !== 'refresh' || (ev.scope && !/^(all|todos|life:share|characters?)$/.test(ev.scope))) return;
        if (lifeShown) inst.lifeLoad(); else lifeDirty = true;
      });
      if (W.onOwnerChange) W.onOwnerChange(function () {
        // 換了身分：還沒回來的請求作廢、先清掉上一個身分的待辦，再照新身分讀
        if (inst.lv) Object.keys(inst.lv).forEach(function (k) { inst.lv[k]++; });
        inst.setState({ todoList: [], todoSt: 'idle', names: {}, delAsk: '', cal: { st: 'idle', err: '', key: '', items: [], notes: [], total: 0, more: 0 }, sumN: null, openCount: null, share: { todos: true, saved: false, st: 'idle' } });
        inst.lifeLoad();
      });
    }
  });
});
