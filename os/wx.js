/* 聊天 · 微信風格（參考 LiquidUI 的單色玻璃）
   消息：當前大卡（最近一段對話）＋最近三段、分組（全部／未讀）、網易雲小卡、快捷鍵
   通訊錄：今天、分類磚、依首字分組的角色、A–Z 玻璃索引列
   發現：朋友圈與其他入口；我：MY PROFILE、狀態、分頁、更多、快捷面板
   全部是真資料：對話、角色、未讀、正在輸入、網易雲播放、暱稱與頭像；狀態只存在這台裝置。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W) return;

  W.adapt('Main', function (inst) {
    var root = W.root(), onav = root && root.querySelector('.wos-chatnav');
    if (!onav || root.querySelector('.wx-nav')) return;
    var layer = onav.parentElement, host = W.host;

    // ---------- 小工具 ----------
    var esc = function (x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var okImg = function (u) { return typeof u === 'string' && /^(https?:|data:image\/|blob:|\/)/i.test(u.trim()) ? u.trim() : ''; };
    var svg = function (d, fill) { return '<svg class="' + (fill ? 'f' : 's') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; };
    var I = {
      back: 'M15 6l-6 6 6 6', addc: 'M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3.5 20c.6-3.4 3.2-5.5 6.5-5.5 1.3 0 2.5.3 3.5.9M18 14v6M15 17h6', chat: 'M4 12a8 7 0 1 1 3.5 5.8L4 19l1-3.6A6.8 6.8 0 0 1 4 12z', people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.5a3.3 3.3 0 0 1 0 6.4M18 14.6c2 .7 3.2 2.4 3.5 5.4',
      compass: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM15.5 8.5l-2 5-5 2 2-5z', hub: 'M10 11a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2zM3.5 20c.7-3.5 3.3-5.6 6.5-5.6 1 0 2 .2 2.8.6M17.2 18.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2zM19.1 18.4l2 2', me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6',
      plane: 'M21.5 3L2.5 10.8l7 2.7 2.7 7L21.5 3zM9.5 13.5L21.5 3', all: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', dot: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
      moments: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 3l4.5 7.8M21 12h-9M16.5 19.8L12 12M7.5 19.8L12 12M3 12h9M7.5 4.2L12 12',
      check: 'M4 12.5l5 5L20 6.5', brush: 'M4 20c3 0 4-1.5 4-3.5a2.5 2.5 0 0 0-2.5-2.5C3.5 14 4 17 4 20zM8.5 13.5L19 3l2 2-10.5 10.5', smile: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM9 10h.01M15 10h.01M8.5 14a4 4 0 0 0 7 0',
      wallet: 'M4 7h16v12H4zM4 7l2-3h12l2 3M16 13h.01', mail: 'M3 5.5h18v13H3zM3 6l9 7 9-7', photo: 'M4.5 5.5h15v13h-15zM8.5 10a1.5 1.5 0 1 0 0-.01M19.5 15l-4.5-4.5-7.5 8', gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12h2M3 12h2M12 3v2M12 19v2M17 7l1.4-1.4M5.6 18.4L7 17M17 17l1.4 1.4M5.6 5.6L7 7',
      bolt: 'M13 2.5L4.5 13.5H11L10 21.5l8.5-11H12z', studio: 'M12 3.5a8.5 8.5 0 0 0 0 17c1.4 0 2-1 1.5-2-.6-1.2.2-2.5 1.6-2.5H17a3.5 3.5 0 0 0 3.5-3.5c0-5-3.8-9-8.5-9z', music: 'M9 18.5V6l10-2v12.5M9 18.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
      city: 'M3 20h18M5 20V10h4v10M9 20V5h5v15M14 20v-8h5v8', star: 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z', sun: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5', home: 'M4 11.2 12 4.8l8 6.4V20H4z', moon: 'M15.5 4.5A8 8 0 1 0 19.5 16a6.5 6.5 0 0 1-4-11.5z', chev: 'M9 6l6 6-6 6',
      // 好友、發現、我的入口：跟好友中心同一套線條（os/social/icons.mjs，Lucide）
      gift: 'M12 7v14M20 11v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8M7.5 7a1 1 0 0 1 0-5A4.8 8 0 0 1 12 7a4.8 8 0 0 1 4.5-5 1 1 0 0 1 0 5M4 7h16a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z', adduser: 'M2 21a8 8 0 0 1 13.292-6M5 8a5 5 0 1 0 10 0a5 5 0 1 0 -10 0ZM19 16v6M22 19h-6', dots3: 'M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2zM20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1', tag: 'M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42zM7 7.5a0.5 0.5 0 1 0 1 0a0.5 0.5 0 1 0 -1 0Z', star5: 'M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z', bot: 'M12 8V4H8M6 8h12a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-8a2 2 0 0 1 2 -2ZM2 14h2M20 14h2M15 13v2M9 13v2', game: 'M6 11L10 11M8 9L8 13M15 12L15.01 12M18 10L18.01 10M17.32 5H6.68a4 4 0 0 0-3.978 3.59l-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258q-.01-.075-.017-.151A4 4 0 0 0 17.32 5', mute: 'M10.268 21a2 2 0 0 0 3.464 0M17 17H4a1 1 0 0 1-.74-1.673C4.59 13.956 6 12.499 6 8a6 6 0 0 1 .258-1.742M2 2l20 20M8.668 3.01A6 6 0 0 1 18 8c0 2.687.77 4.653 1.707 6.05', meet: 'M19.07 4.93A10 10 0 0 0 6.99 3.34M4 6h.01M2.29 9.62a10 10 0 1 0 19.02-1.27M16.24 7.76a6 6 0 1 0-8.01 8.91M12 18h.01M17.99 11.66a6 6 0 0 1-2.22 5.01M10 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0ZM13.41 10.59l5.66-5.66', scan: 'M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2', qr: 'M4 3h3a1 1 0 0 1 1 1v3a1 1 0 0 1 -1 1h-3a1 1 0 0 1 -1 -1v-3a1 1 0 0 1 1 -1ZM17 3h3a1 1 0 0 1 1 1v3a1 1 0 0 1 -1 1h-3a1 1 0 0 1 -1 -1v-3a1 1 0 0 1 1 -1ZM4 16h3a1 1 0 0 1 1 1v3a1 1 0 0 1 -1 1h-3a1 1 0 0 1 -1 -1v-3a1 1 0 0 1 1 -1ZM21 16h-3a2 2 0 0 0-2 2v3M21 21v.01M12 7v3a2 2 0 0 1-2 2H7M3 12h.01M12 3h.01M12 16v.01M16 12h1M21 12v.01M12 21v-1', match: 'M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5', lib: 'M16 6l4 14M12 6v14M8 8v12M4 4v16', mark: 'M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z', shirt: 'M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23', shield: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z', card: 'M13 19a4 4 0 0 0-8 0M16 10h2M16 14h2M6 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0ZM4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-16a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2Z', sliders: 'M10 5H3M12 19H3M14 3v4M16 17v4M21 12h-9M21 19h-5M21 5h-7M8 10v4M8 12H3', lock: 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-7a2 2 0 0 1 2 -2ZM7 11V7a5 5 0 0 1 10 0v4', newchat: 'M18 21a8 8 0 0 0-16 0M5 8a5 5 0 1 0 10 0a5 5 0 1 0 -10 0ZM22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3'
    };
    var PLAY = 'M7 4.5v15a1 1 0 0 0 1.52.85l12-7.5a1 1 0 0 0 0-1.7l-12-7.5A1 1 0 0 0 7 4.5z', PAUSE = 'M6.5 4h3.5v16H6.5zM14 4h3.5v16H14z';
    var NEXT = 'M3 6.2v11.6a.8.8 0 0 0 1.24.66L12 13v4.8a.8.8 0 0 0 1.24.66l8.3-5.8a.8.8 0 0 0 0-1.32l-8.3-5.8A.8.8 0 0 0 12 6.2V11L4.24 5.54A.8.8 0 0 0 3 6.2z';
    var PREV = 'M21 6.2v11.6a.8.8 0 0 1-1.24.66L12 13v4.8a.8.8 0 0 1-1.24.66l-8.3-5.8a.8.8 0 0 1 0-1.32l8.3-5.8A.8.8 0 0 1 12 6.2V11l7.76-5.46A.8.8 0 0 1 21 6.2z';
    var faceOf = Object.create(null);   // 「小雪 · 旅行」這種頻道的名稱 → 角色本人的名字（頭像的字、頭像框都看本人）
    // first＝自己登入後的名片：跟好友系統一樣用名字的第一個字（角色照舊用最後一個字）
    function avatar(name, src, cls, first) {
      var s = okImg(src);
      name = faceOf[name] || name;
      return '<span class="av ' + (cls || 'sm') + '" data-fwn="' + esc(name || '') + '"' + (s ? ' data-fws="' + esc(s) + '"' : '') + '>' + (s ? '<img loading="lazy" alt="" src="' + esc(s) + '">' : esc((first && Array.from(name || '').find(function (c) { return /[^\p{Cc}\p{Cf}\p{M}\p{Z}]/u.test(c); })) || Array.from(name || '?').slice(-1)[0] || '?')) + '</span>';
    }
    /** 列表裡一個對話的頭像：真人走 friends.js 的（不比對名字），角色照舊 */
    function convFace(c, cls) { return c.remote && friends ? friends.face(c, cls) : avatar(c.name, c.avatar, cls); }
    // 頭像框：有裝備才載入畫框的程式；角色用名字對回 id
    var wearIds = null;
    function wear(el) {
      if (!window.FrameWear || !el) return;
      Array.prototype.forEach.call(el.querySelectorAll('.av[data-fwn]'), function (a) {
        var n = a.getAttribute('data-fwn'), who = n && n === me.name ? 'me' : (wearIds && wearIds[n]) || null;
        window.FrameWear.apply(a, who, { src: a.getAttribute('data-fws') || '', live: a.classList.contains('md') && !!a.closest('.wx-prof') });
      });
    }
    function wearAll() { Object.keys(panes).forEach(function (k) { wear(panes[k].firstChild); }); wear(sheet); }
    function initWear() {
      if (!W.loadFrames) return;
      W.loadFrames().then(function (ok) {
        if (!ok) return;
        if (wearIds || !W.live) { wearAll(); return; }
        W.api('/api/characters').then(function (l) { wearIds = {}; (Array.isArray(l) ? l : []).forEach(function (c) { if (c && c.name) wearIds[c.name] = c.id; }); wearAll(); }).catch(function () { wearAll(); });
      });
    }
    initWear();
    window.addEventListener('storage', function (e) { if (e.key === 'warmth.frames.equip') initWear(); });
    function ago(ts) {
      if (!ts) return '';
      var d = Date.now() - ts;
      if (d < 60000) return '剛剛';
      if (d < 3600000) return Math.floor(d / 60000) + ' 分鐘前';
      if (d < 86400000) return Math.floor(d / 3600000) + ' 小時前';
      if (d < 7 * 86400000) return Math.floor(d / 86400000) + ' 天前';
      var t = new Date(ts); return (t.getMonth() + 1) + '/' + t.getDate();
    }

    // ---------- 資料 ----------
    // all＝true：連「不顯示」的也要（通訊錄、搜尋）；管理對話（wx-manage.js）負責藏起來的與置頂排前面
    function convs(all) {
      var L = inst.__live, s = inst.state || {};
      if (!L) return [];
      var list = Object.keys(L.convOf).map(function (k) {
        var c = L.convOf[k], ch = L.charOf[k] || {}, th = (s.threads && s.threads[k]) || [], last = null;
        for (var i = th.length - 1; i >= 0; i--) if (th[i].from !== 'sys') { last = th[i]; break; }
        var sig = inst.CH && inst.CH[k] && inst.CH[k].sigs ? inst.CH[k].sigs[0] : '';
        var room = !!(c.settings && c.settings.branchOf), full = ch.name && room ? ch.name + ' · ' + c.title : ch.name;
        if (ch.name && room) faceOf[full] = ch.name;
        return { isGroup: c.type === 'group', room: room, key: k, id: c.id, name: full ? full : (inst.CH && inst.CH[k] && inst.CH[k].name) || 'TA', avatar: ch.avatar, sig: sig, last: last, ts: last ? last.ts : (Number(c.lastMessageAt) || 0), unread: (s.unread && s.unread[k]) || 0, typing: s.typing === k, count: th.length, threads: th, pinned: !!c.pinned };
      }).sort(function (a, b) { return b.ts - a.ts; });
      return window.WXM ? window.WXM.arrange(list, !!all) : list;
    }
    // 一則訊息的摘要文字（列表預覽、搜尋結果）：圖片、語音、貼圖、紅包、轉帳、卡片各有自己的寫法
    function brief(m) {
      if (!m) return '';
      if (m.type === 'rp') return '[紅包] ' + (m.note || '');
      if (m.type === 'tf') return '[轉帳] ' + (m.amt || 0) + ' 虹幣';
      if (m.type === 'stk') return '[貼圖] ' + (m.stkName || '');
      if (m.voice) return '[語音] ' + (m.voice.dur || 1) + '″' + (m.sub ? ' ' + m.sub : '');   // 只說原文的角色：預覽給中文字幕，一眼看得懂
      if (m.files) return '[文件] ' + m.files.map(function (f) { return f.name; }).join('、') + (m.text ? ' ' + m.text : '');
      if (m.pic || m.picGrad || m.picCap) return (m.vid ? '[影片]' : '[照片]') + (m.text || m.picCap ? ' ' + (m.text || m.picCap) : '');
      if (m.card) return ({ music: '[歌曲] ', location: '[位置] ', order: '[外賣] ', remind: '[提醒] ', poke: '' })[m.card.kind] + (m.card.title || m.card.place || (m.card.items || []).join('、') || m.card.note || m.card.content || '');
      return String(m.sub || m.text || '');
    }
    function preview(c) {
      if (c.typing) return { t: '輸入中…', ty: true };
      if (!c.last) return { t: c.sig || '還沒有聊過' };
      return { t: (c.last.from === 'me' ? '我：' : '') + brief(c.last).replace(/\s+/g, ' ') };
    }
    var me = { name: '我', id: '', av: '', status: '' };
    try { var se = JSON.parse(localStorage.getItem('yowen_session') || 'null'); if (se) { me.name = se.nick || me.name; me.id = se.id || se.login || ''; } } catch (e) {}
    try { me.status = localStorage.getItem('warmth.wx.status') || ''; } catch (e) {}
    if (W.live) W.api('/api/home/summary?view=avatar').then(function (d) {
      var u = d && d.user; if (!u) return;
      if (u.nickname || u.name) me.name = u.nickname || u.name;
      if (okImg(u.avatar)) me.av = u.avatar;
      paint(true);
    }).catch(function () {});
    function musicState() { var M = host && host.music; return M ? { st: M.state, caps: M.caps || [], configured: M.configured } : null; }

    // ---------- 主題（wx-themes.js）：消息、通訊錄、發現、我、聊天室、朋友圈一起換 ----------
    var X = window.WXT || null, LQ = null;   // LQ：Liquid UI（wx-liquid.js），在最後面接上
    var CS = null;                           // CS：聊天介面排版（chat-styles.js），在最後面接上
    function skinOn() { return document.documentElement.classList.contains('wos-skin'); }
    // 用新的版面（chat-styles.js）來畫：選了「餘溫」以外的排版；或「餘溫」排版＋預設的霧（沒選插畫主題、單色玻璃、跟著開場、Liquid，也沒套介面工作室的外觀）
    function canon() {
      if (!CS) return false;
      if (CS.id() !== 'warmth') return true;
      if (skinOn() || (LQ && LQ.on())) return false;
      if (!X) return true;
      var c = X.current();
      return !c.id && !c.mono && !c.follow;
    }
    // 聊天室外觀是預設的、或是這些主題之一：才會自動跟著開場主題換；自己改過就不動
    function lookPlain() {
      var L = (inst.state || {}).look || {};
      if (L.pk) return /^wxt_/.test(L.pk);
      var w = L.wall || {};
      return (!L.mine || L.mine === 'theme') && (!L.theirs || L.theirs === 'theme') && (!w.all || !w.all.k || w.all.k === 'theme') && Object.keys(w).every(function (k) { return k === 'all'; }) && (!L.shape || L.shape === 'soft');
    }
    function themeId() { if (CS && CS.id() !== 'warmth') return ''; return X ? X.effective(host, function () { return !skinOn() && lookPlain(); }) : ''; }
    // 聊天室外觀的主題表登記這些主題（聊天室的「外觀」裡也選得到）；重新整理後補回目前用的那一套
    if (X && Array.isArray(inst.CTH) && !inst.CTH.some(function (r) { return /^wxt_/.test(r[0]); })) {
      var CE = X.chatEntries();
      CE.wall.forEach(function (w) { if (Array.isArray(inst.CTWALL)) inst.CTWALL.push(w); if (Array.isArray(inst.WALLS)) inst.WALLS.push(w); });
      CE.cth.forEach(function (r) { inst.CTH.push(r); });
      // Liquid UI 的聊天室：同一張夜色桌布（CSS 變數 --lq-wall）、玻璃氣泡
      var LW = ['wxw_lq', '液態夜色', 'var(--lq-wall, none) center / cover no-repeat, linear-gradient(180deg, #05070C, #0B1322)', 'dark'];
      if (Array.isArray(inst.CTWALL)) inst.CTWALL.push(LW); if (Array.isArray(inst.WALLS)) inst.WALLS.push(LW);
      inst.CTH.push(['wxt_lq', 'Liquid', 'Night glass · 液態玻璃', 'night', 'pill', ['rgba(255,255,255,.2)', '#FFFFFF'], ['rgba(14,18,28,.42)', '#F3F5FA'], 'wxw_lq', 'circle', '液態']);
      try {
        var raw = JSON.parse(localStorage.getItem('warmth.chat.look') || 'null');
        if (raw && /^wxt_/.test(raw.pk || '') && inst.state.look && !inst.state.look.pk) inst.setState(function (st) { return { look: Object.assign({}, st.look, { pk: raw.pk }) }; });
      } catch (e) { /* 略過 */ }
    }
    // 自動跟著主題換時，氣泡實驗室套給所有聊天的那一套留著（使用者自己點主題才讓）
    function keepLab(from, to) { if (from.bub && from.bub.all) (to.bub = to.bub || {}).all = from.bub.all; return to; }
    function chatApply(id, loud) {
      var t = (inst.CTH || []).find(function (r) { return r[0] === 'wxt_' + id; });
      if (!t || (typeof inst.ctIsOn === 'function' && inst.ctIsOn(t))) return;
      if (loud && typeof inst.ctUse === 'function') { inst.ctUse(t[0]); return; }
      inst.setState({ theme: t[3], ctPv: null });
      if (typeof inst.lookSet === 'function') inst.lookSet(function (o) { return keepLab(o, inst.ctLook(o, t)); });
    }
    function chatClear() {
      var L = (inst.state || {}).look || {};
      if (!/^wxt_/.test(L.pk || '') || typeof inst.lookSet !== 'function' || typeof inst.lookDefault !== 'function') return;
      var d0 = inst.lookDefault();
      inst.setState({ theme: d0.theme, ctPv: null });
      inst.lookSet(function (o) { var d = inst.lookDefault(); d.fs = o.fs || d.fs; d.deco = o.deco || d.deco; d.meShow = o.meShow !== false; if (inst.keepOnes) inst.keepOnes(o, d); return keepLab(o, d); });
    }
    // 聊天室跟著主題：明確選了（force）就套；跟著開場主題時，只在外觀還是預設、或主題換了才套（自己微調過的保留）
    function syncChatTheme(force) {
      if (!X) return;
      if (LQ && LQ.on() && window.WXL.get().chat) return;   // Liquid UI 的聊天室外觀優先
      var c = X.current(), id = themeId(), L = (inst.state || {}).look || {};
      var cur = /^wxt_/.test(L.pk || '') ? L.pk.slice(4) : '';
      if (!id && cur && cur !== 'lq') { chatClear(); return; }   // 沒有主題了（預設的霧、或換了別的排版）：聊天室之前跟著主題套的那一套收掉
      if (!c.chat || !id) return;
      if (force || (cur !== id && (cur || lookPlain()))) chatApply(id, !!force);
    }

    // ---------- 搜尋：角色（名字、簽名、職業）＋全部角色的聊天記錄（這台裝置載入的＋後端完整記錄） ----------
    var q = '', qRes = null, qT = 0, qSeq = 0, qMore = {};
    function lc(x) { return String(x == null ? '' : x).toLowerCase(); }
    function msgText(m) {
      if (!m) return '';
      var cd = m.card || {};
      return [m.text, m.files && m.files.map(function (f) { return f.name; }).join(' '), m.voice && m.voice.tx, m.picCap, m.type === 'rp' || m.type === 'tf' ? m.note : '', m.stkName, cd.title, cd.artist, cd.place, (cd.items || []).join('、'), cd.note].filter(Boolean).join(' ');
    }
    function hl(text, query) {
      var t = String(text || ''), lq = lc(query).trim();
      if (!lq) return esc(t);
      var low = t.toLowerCase(), out = '', i = 0, k;
      while ((k = low.indexOf(lq, i)) >= 0) { out += esc(t.slice(i, k)) + '<mark>' + esc(t.slice(k, k + lq.length)) + '</mark>'; i = k + lq.length; }
      return out + esc(t.slice(i));
    }
    function snippet(text, query) {
      var t = String(text || '').replace(/\s+/g, ' '), k = t.toLowerCase().indexOf(lc(query).trim());
      if (k < 0 || t.length <= 44) return t;
      var a = Math.max(0, k - 14), b = Math.min(t.length, a + 44);
      return (a > 0 ? '…' : '') + t.slice(a, b) + (b < t.length ? '…' : '');
    }
    function search(query) {
      var qq = query.trim(), lq = lc(qq), list = convs(true), L = inst.__live || {}, res = { q: qq, people: [], hits: {}, busy: !!W.live };
      list.forEach(function (c) {
        var ch = L.charOf && L.charOf[c.key], d = (ch && ch.data) || {}, core = d.tags && d.tags.core ? d.tags.core.join(' ') : '';
        var why = [c.sig, d.occupation, d.tagline, core, d.district].find(function (x) { return x && lc(x).indexOf(lq) >= 0; });
        if (lc(c.name).indexOf(lq) >= 0 || why) res.people.push({ c: c, why: lc(c.name).indexOf(lq) >= 0 ? '' : why });
        c.threads.forEach(function (m) {
          if (m.from === 'sys') return;
          var tx = msgText(m); if (!tx || lc(tx).indexOf(lq) < 0) return;
          (res.hits[c.key] = res.hits[c.key] || {})[m.sid || 'L' + m.id] = { from: m.from, text: tx, ts: m.ts };
        });
      });
      var seq = ++qSeq;
      if (friends) {
        res.asking = true;
        friends.hits(qq).then(function (r) { if (seq !== qSeq) return; res.asking = false; res.pals = r; if (tab === 'inbox') paint(true); });
      }
      if (W.live) {
        Promise.all(list.map(function (c) {
          return W.api('/api/conversations/' + encodeURIComponent(c.id) + '/search?q=' + encodeURIComponent(qq)).then(function (rows) { return { c: c, rows: Array.isArray(rows) ? rows : [] }; }, function () { return { c: c, rows: [] }; });
        })).then(function (all) {
          if (seq !== qSeq) return;
          all.forEach(function (r) { r.rows.forEach(function (x) { var hs = res.hits[r.c.key] = res.hits[r.c.key] || {}; if (!hs[x.id]) hs[x.id] = { from: x.sender === 'user' ? 'me' : 'npc', text: String(x.text || ''), ts: +x.createdAt || 0 }; }); });
          res.busy = false;
          if (tab === 'inbox') paint(true);
        });
      }
      return res;
    }
    function hitBox(face, name, n, rows, more) {
      return '<div class="wx-sgrp wx-glass"><div class="wx-sgh">' + face + '<b data-no-hans>' + esc(name) + '</b><small>' + n + ' 則</small></div>' + rows + (more ? '<button type="button" class="wx-smore" data-wx="' + more + '">查看全部 ' + n + ' 則</button>' : '') + '</div>';
    }
    function hitRow(act, who, text, ts, query) {
      return '<button type="button" class="wx-shit" data-wx="' + act + '"><span class="who" data-no-hans>' + esc(who) + '</span><span class="tx">' + hl(snippet(text, query), query) + '</span><small>' + esc(ago(ts)) + '</small></button>';
    }
    function resultsHtml(also) {
      var r = qRes, h = '<div class="wx-sres">', list = convs(true);
      if (r.people.length) h += '<div class="wx-sh">角色<em>' + r.people.length + '</em></div><div class="wx-cur wx-glass"><div class="wx-rows">' + r.people.map(function (p) {
        return '<button type="button" class="wx-row" data-wx="open" data-k="' + esc(p.c.key) + '">' + avatar(p.c.name, p.c.avatar) + '<span class="tx"><b><span>' + hl(p.c.name, r.q) + '</span></b><small>' + (p.why ? hl(snippet(p.why, r.q), r.q) : esc(preview(p.c).t)) + '</small></span></button>';
      }).join('') + '</div></div>';
      var keys = Object.keys(r.hits).filter(function (k) { return Object.keys(r.hits[k]).length && list.some(function (c) { return c.key === k; }); });
      var arrs = {}, total = 0;
      keys.forEach(function (k) { arrs[k] = Object.keys(r.hits[k]).map(function (id) { return r.hits[k][id]; }).sort(function (a, b) { return b.ts - a.ts; }); total += arrs[k].length; });
      keys.sort(function (a, b) { return arrs[b][0].ts - arrs[a][0].ts; });
      var groups = keys.map(function (k) {
        var c = list.find(function (x) { return x.key === k; }), arr = arrs[k], show = qMore[k] ? arr : arr.slice(0, 3);
        return { ts: arr[0].ts, h: hitBox(convFace(c), c.name, arr.length, show.map(function (x) { return hitRow('q-open" data-k="' + esc(k) + '" data-t="' + esc(x.text.slice(0, 24)), x.from === 'me' ? '我' : c.name, x.text, x.ts, r.q); }).join(''), arr.length > 3 && !qMore[k] ? 'q-more" data-k="' + esc(k) : '') };
      }).concat((r.pals ? r.pals.rooms : []).map(function (g) {   // 真人好友和群聊：伺服器找的，按了直接跳到那一則
        var f = g.face || { name: g.title, isGroup: true }; total += g.n;
        return { ts: Date.parse(g.rows[0].at), h: hitBox(friends.face(f), f.name, g.n, g.rows.map(function (x) { return hitRow('q-msg" data-p="Link#room=' + g.id + '&amp;msg=' + x.id, x.mine ? '我' : x.who, x.text, Date.parse(x.at), r.q); }).join(''), g.n > 3 ? 'q-msg" data-p="Social#search=' + g.id + '/' + esc(encodeURIComponent(r.q)) : '') };
      }));
      if (groups.length) h += '<div class="wx-sh">聊天記錄<em>' + total + '</em></div>' + groups.sort(function (a, b) { return b.ts - a.ts; }).map(function (g) { return g.h; }).join('');
      keys = groups; r = Object.assign({}, r, { busy: r.busy || r.asking });
      if (!r.people.length && !keys.length && also) return r.busy ? h + '<p class="wx-snote">搜尋中…</p></div>' : '';
      if (!r.people.length && !keys.length) h += '<div class="wx-cur wx-glass"><div class="wx-empty">' + (r.busy ? '搜尋中…' : '找不到「' + esc(r.q) + '」') + '</div></div>';
      else if (r.busy) h += '<p class="wx-snote">正在找更早的聊天記錄…</p>';
      else if (r.pals && r.pals.more) h += '<p class="wx-snote">更早的訊息，到那個聊天室裡找</p>';
      return h + '</div>';
    }
    // 從搜尋結果打開聊天：捲到那則訊息、閃一下（太早的訊息聊天室沒有載入，就停在最新）
    function jumpTo(text) {
      var t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 14);
      if (!t) return;
      setTimeout(function () {
        var box = document.getElementById('msglist'); if (!box) return;
        var cand = Array.prototype.filter.call(box.querySelectorAll('button, span'), function (el) { return el.children.length < 4 && (el.textContent || '').replace(/\s+/g, ' ').indexOf(t) >= 0; });
        var el = cand[cand.length - 1];
        if (!el) { W.toast('這則訊息比較早，聊天室只載入了最近的對話'); return; }
        // 只捲聊天列表本身（scrollIntoView 會連外面的頁面一起捲）；先告訴自動捲動（chat-scroll.js）別把畫面拉回最新
        if (W.chatScroll) W.chatScroll.release();
        var br = box.getBoundingClientRect(), er = el.getBoundingClientRect(), to = box.scrollTop + (er.top - br.top) - (box.clientHeight - er.height) / 2;
        try { box.scrollTo({ top: Math.max(0, to), behavior: 'smooth' }); } catch (e) { box.scrollTop = Math.max(0, to); }
        el.classList.add('wx-hitflash'); setTimeout(function () { el.classList.remove('wx-hitflash'); }, 2200);
      }, 650);
    }

    // ---------- 畫面 ----------
    var friends = null;
    function inboxConvs() { return friends ? friends.merge(convs()) : convs(); }
    function label(c) { return friends ? friends.label(c) : ''; }
    function marks(c) { return friends ? friends.marks(c) : ''; }
    function hush(c) { return friends ? friends.hush(c) : ''; }
    var filter = 'all', tab = 'inbox', statusEdit = false;
    function heroHtml(c) {
      var p = preview(c), img = okImg(c.avatar);
      return '<button type="button" class="wx-hero" data-wx="open" data-k="' + esc(c.key) + '" aria-label="打開和 ' + esc(c.name) + ' 的聊天">' +
        '<span class="bg' + (img ? '' : ' none') + '"' + (img ? ' style="background-image:url(\'' + esc(img).replace(/'/g, '%27') + '\')"' : '') + '></span>' +
        (c.unread ? '<span class="n">' + c.unread + '</span>' : '') +
        '<span class="in"><span class="chip">當前</span><span><h2>' + svg(I.plane, true) + esc(c.name) + '</h2><p>' + esc(p.t) + '</p></span></span></button>';
    }
    function rowHtml(c) {
      var p = preview(c);
      return '<button type="button" class="wx-row" data-wx="open" data-k="' + esc(c.key) + '">' + convFace(c) +
        '<span class="tx"><b><span>' + esc(c.name) + label(c) + marks(c) + '</span><small>' + esc(ago(c.ts)) + '</small></b><small' + (p.ty ? ' class="ty"' : '') + '>' + esc(p.t) + '</small></span>' +
        (c.unread ? '<span class="wx-badge">' + (c.unread > 99 ? '99+' : c.unread) + '</span>' : hush(c)) + '</button>';
    }
    function waveHtml(seed, frac, live) {
      var n = 56, h = 0, out = '';
      for (var i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
      for (var j = 0; j < n; j++) {
        h = (h * 1103515245 + 12345) >>> 0;
        var r = (h >>> 8) / 16777216, env = Math.sin(Math.PI * (j + .5) / n);
        var v = Math.max(.12, Math.min(1, .25 + env * .55 + (r - .5) * .5));
        out += '<i class="' + (j / n <= frac ? 'on' : '') + '" style="height:' + Math.round(v * 100) + '%;animation-delay:' + (-(r * 1.2)).toFixed(2) + 's"></i>';
      }
      return '<div class="wx-wave' + (live ? ' live' : '') + '" aria-hidden="true">' + out + '</div>';
    }
    function mmss(t) { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }
    function musicHtml() {
      var m = musicState();
      if (!m) return '';
      var s = m.st.song;
      if (!s) {
        return '<div class="wx-music wx-glass"><div class="r1"><span class="t"><b>還沒有播放的歌曲</b><small>' + (m.configured ? '網易雲音樂已連接' : '連上網易雲，和 TA 一起聽') + '</small></span><button type="button" class="open" data-wx="m-open">' + (m.configured ? '打開播放器' : '設定') + '</button></div>' + waveHtml('warmth', 0, false) + '</div>';
      }
      var frac = m.st.duration ? m.st.at / m.st.duration : 0, caps = m.caps;
      var ctl = caps.length ? '<span class="wx-ctl">' +
        (caps.indexOf('prev') >= 0 ? '<button type="button" data-wx="m-prev" aria-label="上一首">' + svg(PREV, true) + '</button>' : '') +
        (caps.indexOf('toggle') >= 0 ? '<button type="button" class="pp" data-wx="m-toggle" aria-label="' + (m.st.playing ? '暫停' : '播放') + '">' + svg(m.st.playing ? PAUSE : PLAY, true) + '</button>' : '') +
        (caps.indexOf('next') >= 0 ? '<button type="button" data-wx="m-next" aria-label="下一首">' + svg(NEXT, true) + '</button>' : '') + '</span>'
        : '<button type="button" class="open" data-wx="m-open">打開播放器</button>';
      return '<div class="wx-music wx-glass"><div class="r1"><span class="t"><b>' + esc(s.name) + '</b><small>' + esc(s.artist || '') + '　' + mmss(m.st.at) + ' / ' + mmss(m.st.duration) + (m.st.together ? '　和 ' + esc(m.st.together) + ' 一起聽' : '') + '</small></span>' + ctl + '</div>' +
        '<button type="button" data-wx="m-open" style="display:block;width:100%" aria-label="打開播放器">' + waveHtml(String(s.songId || s.name), frac, m.st.playing) + '</button></div>';
    }
    function headHtml() {
      if (canon()) return CS.head('inbox');
      if (LQ && LQ.on()) return LQ.head();
      return '<div class="wx-top"><button type="button" class="wx-ib wx-glass" data-wx="home" aria-label="回主畫面">' + svg(I.back) + '</button>' +
        '<button type="button" class="wx-me" data-wx="tab" data-t="me">' + myFace() + '<span style="min-width:0"><b>' + esc(mine().name) + '</b>' + (me.status ? '<small>' + esc(me.status) + '</small>' : '') + '</span></button>' +
        '<button type="button" class="wx-ib wx-glass" data-wx="themes" aria-label="聊天主題（消息、聊天室、朋友圈）">' + svg(I.brush) + '</button></div>';
    }
    function quickHtml() {
      return '<div class="wx-quick wx-glass"><span>快捷</span>' +
        '<button type="button" data-wx="go" data-p="Moments" aria-label="朋友圈">' + svg(I.moments) + '</button>' +
        '<button type="button" data-wx="readall" aria-label="全部標成已讀">' + svg(I.check) + '</button>' +
        '<button type="button" data-wx="stickers" aria-label="表情">' + svg(I.smile) + '</button>' +
        '<button type="button" data-wx="quick" aria-label="快捷面板">' + svg(I.bolt) + '</button></div>';
    }
    function inboxHtml() {
      if (qRes) {
        const lq = qRes.q.toLowerCase(), has = v => String(v || '').toLowerCase().includes(lq);
        // 名字對得上的（隱藏的聊天也算）。說過的話由伺服器找（friends.hits）；離線、伺服器還沒更新時，至少看最後一則
        const shown = new Set(inboxConvs().map(c=>c.key)), last = c=>(!c.remote || (qRes.pals === null && !c.sys)) && shown.has(c.key) && has(c.sig), found = (friends ? friends.merge([], true) : []).filter(c=>has(c.name) || has(c.alt) || last(c));
        return (found.length ? '<div class="wx-sres"><div class="wx-sh">' + word('sFriends') + '<em>' + found.length + '</em></div><div class="wx-cur wx-glass"><div class="wx-rows">'+found.map(rowHtml).join('')+'</div></div></div>' : '') + resultsHtml(found.length);
      }
      if (canon()) return CS.inbox();
      if (LQ && LQ.on()) return LQ.inbox();
      if (themeId()) return themedHtml();
      var list = inboxConvs(), unread = list.filter(function (c) { return c.unread; });
      var h = friends ? friends.controls(filter) : '';
      if (!list.length && friends?.unsure()) return h + (friends.off() ? '' : '<p class="wf-wait" role="status">' + friends.t('wait') + '</p>');
      if (!list.length) return h + '<div class="wx-cur wx-glass"><div class="wx-empty">還沒有對話。去認識一位，或自己建立一位，TA 的聊天就會出現在這裡。<br><button type="button" class="wx-empty-go" data-wx="lib">去找角色</button></div></div>';
      var shown = friends ? friends.select(list,filter) : filter === 'unread' ? unread : list;
      h += '<div class="wx-cur wx-glass">';
      if (filter === 'recent') {
        h += heroHtml(list[0]) + '<div class="wx-rows">' + list.slice(1, 4).map(rowHtml).join('') + '</div>';
      } else {
        h += '<div class="wx-rows">' + (shown.length ? (friends ? friends.rows(shown,rowHtml) : shown.map(rowHtml).join('')) : '<div class="wx-empty">' + (filter === 'unread' ? '都看過了' : '還沒有對話') + '</div>') + '</div>';
      }
      h += '</div>';
      var stack = list.slice(0, 3).map(function (c) { return convFace(c); }).join('');
      h += '<div class="wx-sec">' + svg('M11 6l-6 6 6 6M19 6l-6 6 6 6') + '對話<em>' + list.length + '</em></div>' +
        '<div class="wx-groups wx-glass">' +
          grp('recent', I.plane, '當前', '') +
          grp('all', I.all, '全部', '<span class="stack">' + stack + '</span>') +
          grp('unread', I.dot, '未讀', unread.length ? '<span class="wx-badge">' + unread.reduce(function (a, c) { return a + c.unread; }, 0) + '</span>' : '') +
        '</div>';
      h += musicHtml();
      h += quickHtml();
      return h;
    }
    // 主題版的消息頁（照使用者錄影的樣子）：插畫頭圖、這一週、置頂、最近聊過的膠囊、Chat／Unread／Today、玻璃列表
    var wtab = 'chat';
    function weekHtml(list) {
      var now = new Date(), d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()), mon = new Date(d0.getTime() - ((d0.getDay() + 6) % 7) * 86400000), has = {}, W7 = '一二三四五六日';
      list.forEach(function (c) { c.threads.forEach(function (m) { if (m.from !== 'sys') has[new Date(m.ts).toDateString()] = 1; }); });
      var h = '<div class="wxt-week" role="list" aria-label="這一週">';
      for (var i = 0; i < 7; i++) {
        var d = new Date(mon.getTime() + i * 86400000), ds = d.toDateString(), td = ds === d0.toDateString();
        h += '<span role="listitem" class="' + (td ? 'on' : '') + (has[ds] ? ' has' : '') + '" aria-label="' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日' + (td ? '，今天' : '') + (has[ds] ? '，有聊天' : '') + '"><small>' + W7[i] + '</small><b>' + d.getDate() + '</b></span>';
      }
      return h + '</div>';
    }
    function rowT(c) {
      var p = preview(c);
      return '<button type="button" class="wxt-row wx-glass" data-wx="open" data-k="' + esc(c.key) + '">' + convFace(c) +
        '<span class="tx"><b><span>' + esc(c.name) + label(c) + marks(c) + '</span><small>' + esc(ago(c.ts)) + '</small></b><small' + (p.ty ? ' class="ty"' : '') + '>' + esc(p.t) + '</small></span>' +
        (c.unread ? '<span class="wx-badge">' + (c.unread > 99 ? '99+' : c.unread) + '</span>' : hush(c)) + '</button>';
    }
    function themedHtml() {
      var t = X.get(themeId()), c0 = X.current(), list = inboxConvs(), unread = list.filter(function (c) { return c.unread; });
      var t0 = new Date(); t0.setHours(0, 0, 0, 0);
      var today = list.filter(function (c) { return c.ts >= t0.getTime(); });
      var art = c0.hdr ? "url('" + c0.hdr.replace(/'/g, '%27') + "')" : X.art(t.id);
      var h = '<button type="button" class="wxt-hero" data-wx="themes" aria-label="聊天主題：' + esc(t.n) + '，點一下換主題" style="background-image:' + esc(art) + '"><span class="ttl">' + esc(t.title) + '</span><span class="nm">' + esc(t.n) + '</span></button>';
      h += weekHtml(list) + (friends ? friends.controls(filter) : '');
      if (!list.length && friends?.unsure()) return h + (friends.off() ? '' : '<p class="wf-wait" role="status">' + friends.t('wait') + '</p>');
      if (!list.length) return h + '<div class="wx-cur wx-glass"><div class="wx-empty">還沒有對話。去認識一位，或自己建立一位，TA 的聊天就會出現在這裡。<br><button type="button" class="wx-empty-go" data-wx="lib">去找角色</button></div></div>' + musicHtml() + quickHtml();
      var top = list[0], p0 = preview(top);
      h += '<button type="button" class="wxt-pin wx-glass" data-wx="open" data-k="' + esc(top.key) + '" aria-label="最近：' + esc(top.name) + '">' + convFace(top) +
        '<span class="tx"><b>' + esc(top.name) + label(top) + '</b><small' + (p0.ty ? ' class="ty"' : '') + '>' + esc(p0.t) + '</small></span>' +
        (top.unread ? '<span class="wx-badge">' + top.unread + '</span>' : '<span class="more" aria-hidden="true">···</span>') + '</button>';
      var pills = list.slice(1, 8);
      if (pills.length) h += '<div class="wxt-pills ns" aria-label="最近聊過">' + pills.map(function (c) { return '<button type="button" class="wxt-pill wx-glass" data-wx="open" data-k="' + esc(c.key) + '">' + convFace(c) + '<b>' + esc(c.name) + '</b>' + (c.unread ? '<i class="dot" aria-label="有未讀"></i>' : '') + '</button>'; }).join('') + '</div>';
      var TABS = [['chat', 'Chat', '全部', list.length], ['unread', 'Unread', '未讀', unread.reduce(function (a, c) { return a + c.unread; }, 0)], ['today', 'Today', '今天', today.length]];
      h += '<div class="wxt-tabs" role="tablist" aria-label="篩選">' + TABS.map(function (x) { return '<button type="button" role="tab" data-wx="wt-tab" data-f="' + x[0] + '" aria-selected="' + (wtab === x[0]) + '">' + x[2] + (x[3] ? '<em>' + x[3] + '</em>' : '') + '</button>'; }).join('') + '</div>';
      var shown = wtab === 'unread' ? unread : wtab === 'today' ? today : list;
      if (friends) shown = friends.select(shown,filter);
      h += '<div class="wxt-grp"><button type="button" class="wxt-stack" data-wx="tab" data-t="contacts" aria-label="通訊錄：' + list.length + ' 位角色">' + list.slice(0, 4).map(function (c) { return convFace(c); }).join('') + '</button><button type="button" class="wxt-add wx-glass" data-wx="tab" data-t="contacts" aria-label="通訊錄">' + svg('M12 5v14M5 12h14') + '</button><span class="n">' + list.length + ' 位</span><button type="button" class="wxt-groups wx-glass" data-wx="groups" aria-label="群聊：多位角色一起聊">' + svg('M8.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19c.6-3 2.6-4.6 5-4.6s4.4 1.6 5 4.6M16 11.2a2.6 2.6 0 1 0-.9-5M17 14.6c2 .3 3.3 1.8 3.7 4.4') + '<b>群聊</b></button></div>';
      h += '<div class="wxt-list">' + (shown.length ? (friends ? friends.rows(shown,rowT) : shown.map(rowT).join('')) : '<div class="wx-cur wx-glass"><div class="wx-empty">' + (wtab === 'unread' ? '都看過了' : '今天還沒有聊天') + '</div></div>') + '</div>';
      return h + musicHtml() + quickHtml();
    }
    // 主題選擇（消息列表、聊天室、朋友圈一起換）
    function toggleRow(act, title, sub, on) { return '<button type="button" class="wxt-sw" data-wx="' + act + '" role="switch" aria-checked="' + !!on + '"><span><b>' + title + '</b><small>' + sub + '</small></span><i aria-hidden="true"></i></button>'; }
    function galleryHtml() {
      var c = X.current(), follow = !c.id && !c.mono && c.follow, fid = X.dreamPick(host), ft = X.get(fid), styled = !!CS && CS.id() !== 'warmth', mist = !c.id && !c.mono && !c.follow && !(LQ && LQ.on());
      var tile = function (cls, act, p, on, bg, name, sub, t) {
        var sample = t ? '<i style="background:' + esc(t.chat.theirs[0]) + ';color:' + esc(t.chat.theirs[1]) + '">早安</i>' +
          '<i style="background:' + esc(t.chat.mine[0]) + ';color:' + esc(t.chat.mine[1]) + '">你好呀</i>' : '<i></i><i></i>';
        return '<button type="button" class="wxt-tile' + cls + (on ? ' on' : '') + '" data-wx="' + act + '"' + (p ? ' data-p="' + p + '"' : '') + ' aria-pressed="' + on + '"' + (t ? ' style="--a:' + t.p.ac + ';--b0:' + t.p.bg0 + ';--b1:' + t.p.bg1 + ';--gl:' + t.p.gl + ';--bd:' + t.p.bd + '"' : '') + '>' +
          '<span class="pv"' + (t ? ' data-shape="' + esc(t.chat.shape) + '"' : '') + (bg ? ' style="background-image:' + esc(bg) + ', linear-gradient(180deg, var(--b0), var(--b1))"' : '') + ' aria-hidden="true">' + sample + '</span><b>' + esc(name) + '</b><small>' + esc(sub) + '</small></button>';
      };
      var tiles = (CS ? tile(' mist', 'th-mist', '', mist && !styled, '', CS.t('mist'), CS.t('mistSub'), null) : '') +
        tile(' mono', 'th-mono', '', c.mono && !styled, '', '單色玻璃', '黑白玻璃', null) +
        tile(' follow', 'th-follow', '', follow && !styled, X.art(fid), '跟著開場主題', '現在是' + ft.n, ft) +
        X.list.map(function (t) { return tile('', 'th-pick', t.id, c.id === t.id && !styled, X.art(t.id), t.n, t.en + ' · ' + t.tag, t); }).join('');
      var inner = (LQ ? LQ.gallery() : '') + '<div class="wxt-grid' + (CS ? '' : ' ns') + '">' + tiles + '</div><div class="wxt-opts">' +
        toggleRow('th-chat', '聊天室也換', '氣泡、聊天背景跟著主題', c.chat) + toggleRow('th-mom', '朋友圈也換', '朋友圈的配色跟著主題', c.moments) +
        '<div class="wxt-hdr"><span><b>頭圖</b><small>' + (c.hdr ? '正在用自己的照片' : '主題插畫，也可以換成自己的照片') + '</small></span><button type="button" data-wx="th-hdr">' + (c.hdr ? '換一張' : '選照片') + '</button>' + (c.hdr ? '<button type="button" data-wx="th-hdr0">還原</button>' : '') + '</div>' +
        '<button type="button" class="wxt-link" data-wx="look">聊天室細節：氣泡形狀、字級、桌布' + svg(I.chev) + '</button></div>';
      if (CS) return CS.gallery(inner, !mist);
      return '<div class="card wxt-gal" role="dialog" aria-modal="true" aria-label="聊天主題"><div class="hd"><span style="flex:1;min-width:0"><b>聊天主題</b><small>消息列表、聊天室、朋友圈一起換 · ' + X.list.length + ' 套</small></span><button type="button" class="x" data-wx="th-close" aria-label="關閉">' + svg('M6 6l12 12M18 6L6 18') + '</button></div>' +
        (LQ ? LQ.gallery() : '') + '<div class="wxt-grid ns">' + tiles + '</div><div class="wxt-opts">' +
        toggleRow('th-chat', '聊天室也換', '氣泡、聊天背景跟著主題', c.chat) + toggleRow('th-mom', '朋友圈也換', '朋友圈的配色跟著主題', c.moments) +
        '<div class="wxt-hdr"><span><b>頭圖</b><small>' + (c.hdr ? '正在用自己的照片' : '主題插畫，也可以換成自己的照片') + '</small></span><button type="button" data-wx="th-hdr">' + (c.hdr ? '換一張' : '選照片') + '</button>' + (c.hdr ? '<button type="button" data-wx="th-hdr0">還原</button>' : '') + '</div>' +
        '<button type="button" class="wxt-link" data-wx="look">聊天室細節：氣泡形狀、字級、桌布' + svg(I.chev) + '</button></div></div>';
    }
    function openGallery() {
      if (!X) { inst.setState({ sheet: '', lkOn: true, lkScope: 'all' }); return; }
      var sc = sheet.querySelector('.cs-gbody') || sheet.querySelector('.wxt-grid'), top = sc ? sc.scrollTop : 0, seg0 = sc ? sc.getAttribute('data-seg') : '';
      sheet.innerHTML = galleryHtml();
      sheet.classList.add('on');
      var g = sheet.querySelector('.cs-gbody') || sheet.querySelector('.wxt-grid'); if (g && (g.getAttribute('data-seg') || '') === (seg0 || '')) g.scrollTop = top;
      if (!sc) { var f = sheet.querySelector('.wxt-tile.on') || sheet.querySelector('button'); if (f) f.focus({ preventScroll: true }); if (f && f.classList.contains('wxt-tile') && g) g.scrollTop = Math.max(0, f.offsetTop - 60); }
    }
    function afterTheme(applyChat) {
      lookKey = '';
      tone(); paint(true);
      if (sheet.querySelector('.wxt-gal')) openGallery();
      if (applyChat) syncChatTheme(true);
    }
    function pickHeader() {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
      inp.onchange = function () {
        var f = inp.files && inp.files[0]; if (!f) return;
        var url = URL.createObjectURL(f), im = new Image();
        im.onload = function () {
          var k = Math.min(1, 900 / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement('canvas');
          cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
          if (!X.set({ hdr: cv.toDataURL('image/jpeg', 0.84) })) { W.toast('照片太大了，存不下'); return; }
          afterTheme(false);
        };
        im.onerror = function () { URL.revokeObjectURL(url); W.toast('這張照片讀不出來'); };
        im.src = url;
      };
      inp.click();
    }
    function grp(f, d, label, right) {
      return '<button type="button" class="wx-grp" data-wx="filter" data-f="' + f + '" aria-pressed="' + (filter === f) + '"><span class="gi">' + svg(d) + '</span><b>' + label + '</b>' + right + '</button>';
    }

    // 通訊錄：首字分組（中文姓氏用常見字的拼音首字母）
    var PY = {
      A: '安艾敖阿', B: '白包鮑鲍貝贝畢毕卞邊边柏薄卜步北班', C: '陳陈蔡曹常程成崔楚褚車车柴池遲迟儲储岑淳春', D: '戴鄧邓丁杜段董竇窦狄刁党黨杜',
      F: '方范範樊房費费馮冯傅符付伏扶封鳳凤', G: '高郭顧顾關关葛耿龔龚谷管桂甘宮宫古', H: '黃黄胡何韓韩侯賀贺郝洪華华霍黑衡', J: '江金蔣蒋姜賈贾焦紀纪季簡简景靳鞠姬',
      K: '孔康柯匡闞阚寇', L: '李劉刘林梁羅罗呂吕盧卢陸陆廖龍龙雷黎藍蓝凌柳婁娄魯鲁連连', M: '馬马毛孟莫麥麦梅米苗穆繆缪慕牟', N: '倪寧宁聶聂牛農农南',
      O: '歐欧區区', P: '潘彭裴龐庞蒲皮平濮', Q: '錢钱秦邱丘齊齐祁喬乔覃戚瞿屈曲', R: '任阮饒饶榮荣容茹芮',
      S: '孫孙宋沈蘇苏石施史邵申舒司桑尚盛時时宿隋帥帅單单', T: '唐陶譚谭湯汤田童塗涂談谈滕鐵铁', W: '王吳吴汪魏萬万韋韦溫温武翁伍聞闻巫衛卫文',
      X: '徐許许謝谢肖蕭萧薛熊夏向辛邢席項项冼小', Y: '楊杨葉叶于余俞袁嚴严閻阎姚尹易殷應应游尤虞岳', Z: '張张趙赵周朱鄭郑曾鍾钟祝莊庄卓左詹章甄翟臧宗鄒邹'
    };
    function initial(name) {
      var ch = Array.from(String(name || '').trim())[0] || '';
      if (/[a-z]/i.test(ch)) return ch.toUpperCase();
      for (var k in PY) if (PY[k].indexOf(ch) >= 0) return k;
      return '#';
    }
    // 通訊錄：真人好友在 friends.js；聯機功能載不到（舊版快取、離線第一次）時，至少進得去自己的角色
    function contactsHtml() {
      if (friends) return friends.contacts();
      return '<div class="wx-cur wx-glass wx-newc"><div class="wx-rows">' + drow(word('hub'), '', 'hub', '', I.bot) + '</div></div>';
    }
    function topHtml(k, right) {
      return '<div class="wx-top"><button type="button" class="wx-ib wx-glass" data-wx="home" aria-label="回主畫面">' + svg(I.back) + '</button><span class="wx-title">' + word(k) + '</span>' + (right || '<span class="wx-ib" aria-hidden="true"></span>') + '</div>';
    }
    function word(k) { return window.WCS ? window.WCS.t(k) : k; }
    // 發現、我的、＋：有哪些入口寫在這裡，兩種畫法（餘溫的排版在 chat-styles.js、插畫主題在下面）共用。{ a 動作, p 頁面, f 參數, ic 圖示, t 字串鍵, n 直接給名字 }
    function vapor() { try { return (JSON.parse(localStorage.getItem('abyss.settings') || '{}') || {}).theme === 'vapor'; } catch (e) { return false; } }
    function menu(k) {
      var go = function (p, ic, t, o) { return Object.assign({ a: 'go', p: p, ic: ic, t: t }, o); }, act = function (a, ic, t, o) { return Object.assign({ a: a, ic: ic, t: t }, o); };
      if (k === 'discover') return [
        [go('Moments', I.moments, 'moments', { lead: true }), go('Profile#match', I.match, 'match'), go('Profile#library', I.lib, 'library'), go('Profile#arcade', I.game, 'arcade')],
        [go('Social#scan', I.scan, 'scan'), act('hub', I.bot, 'hubAll', { f: 'home' }), act('m-open', I.music, 'listen'), go('Forum', I.star, '', { n: 'ANGEL TALK' })],
        [go('Mood', I.sun, 'mood'), go('Letters', I.mail, 'letters'), go('NeonCity', I.city, 'city'), go('Abyss.html', I.moon, vapor() ? 'vapor' : 'dream')]
      ];
      if (k === 'me') return [
        [go('Profile', I.home, 'myHome'), go('Profile#cards', I.card, 'myCards'), go('Social#favorites', I.mark, 'favs'), go('Social#gifts', I.gift, 'giftsIn'), go('Moments', I.moments, 'moments'), go('Profile#outfit', I.shirt, 'outfit')],
        [go('Pay', I.wallet, 'pay'), go('Wallet', I.bolt, 'wallet', { center: true }), go('Photos', I.photo, 'photos')],
        [act('stickers', I.smile, 'stickers'), act('look', I.brush, 'roomLook'), act('themes', I.all, 'uiPick'), go('Studio', I.studio, 'studio'), go('Frames.html', I.star, 'frames')],
        [go('Me', I.me, 'profile'), go('Social#privacy', I.lock, 'privacy'), go('Social#safety', I.shield, 'safety'), go('Settings', I.gear, 'settings')]
      ];
      return [[go('Social#newgroup', I.newchat, 'newGroup'), go('Social#add', I.adduser, 'addPal'), go('Social#scan', I.scan, 'scan'), go('Social#meet', I.meet, 'meet'),
        go('Create.html', I.addc, 'newChar'), act('groups', I.dots3, 'aiGroup'), go('Moments', I.moments, 'moments'), act('readall', I.check, 'readall'),
        act('stickers', I.smile, 'stickers'), act('look', I.brush, 'roomLook'), go('Pay', I.wallet, 'pay'), go('Settings', I.gear, 'settings')]];
    }
    function menuLabel(o) { return o.n || word(o.t); }
    function menuAt(o) { return ' data-wx="' + o.a + '"' + (o.p ? ' data-p="' + o.p + '"' : '') + (o.f ? ' data-f="' + o.f + '"' : ''); }
    function menuHtml(k) { return menu(k).map(function (g) { return '<div class="wx-cur wx-glass wx-newc"><div class="wx-rows">' + g.map(function (o) { return drow(menuLabel(o), '', o.a, o.p, o.ic, o.f); }).join('') + '</div></div>'; }).join(''); }
    function discoverHtml() { return topHtml('discover') + menuHtml('discover'); }
    function drow(n, s, act, p, d, f) {
      return '<button type="button" class="wx-row' + (s ? '' : ' wf-one') + '" data-wx="' + act + '"' + (p ? ' data-p="' + p + '"' : '') + (f ? ' data-f="' + f + '"' : '') + '><span class="av sm wf-ic">' + svg(d) + '</span><span class="tx"><b><span>' + esc(n) + '</span></b>' + (s ? '<small>' + s + '</small>' : '') + '</span>' + svg(I.chev) + '</button>';
    }
    // 我的名片：有真人好友功能就用那邊的暱稱、虹信號與狀態，沒有就是這個帳號的
    function mine() {
      var m = friends && friends.me() || {}, on = !!(friends && friends.ready());
      return { on: on, name: m.nickname || me.name, av: okImg(m.avatar) || me.av, id: m.handle || shortId(), mood: on ? friends.moodText(m.mood) : me.status, own: !m.nickname || m.nickname === me.name };
    }
    /** 自己的頭像：導覽列、我的、限時動態都用這一張，換了大頭貼就一起換 */
    function myFace(cls) { var m = mine(); return avatar(m.own ? me.name : m.name, m.av, cls, m.on); }
    function statHtml(cls) {
      var m = mine();
      if (m.on) return '<button type="button" class="' + cls + '" data-wx="go" data-p="Social#mood" data-no-hans>' + esc(m.mood || word('status')) + '</button>';
      if (statusEdit) return '';
      return '<button type="button" class="' + cls + '" data-wx="st-edit">' + esc(m.mood || word('status')) + '</button>';
    }
    function meHtml() {
      var m = mine();
      return '<div class="wx-top"><button type="button" class="wx-ib wx-glass" data-wx="home" aria-label="回主畫面">' + svg(I.back) + '</button><span style="flex:1"></span><button type="button" class="wx-ib wx-glass" data-wx="go" data-p="Social#code" aria-label="' + word('myQr') + '">' + svg(I.qr) + '</button></div>' +
        '<div class="wx-prof"><button type="button" class="wx-pcard" data-wx="go" data-p="' + (m.on ? 'Social#me' : 'Profile') + '" aria-label="' + word(m.on ? 'myInfo' : 'myHome') + '">' + myFace('md') + '<div class="nm">' + esc(m.name) + '</div><div class="id" data-no-hans>' + esc(m.id) + '</div></button>' +
        (statusEdit && !m.on ? '<div class="wx-stin"><input id="wx-st" maxlength="24" value="' + esc(me.status) + '" placeholder="' + word('statusPh') + '" aria-label="' + word('yourNote') + '"><button type="button" data-wx="st-save">' + (me.status ? word('save') : word('done')) + '</button></div>' : statHtml('wx-stat')) + '</div>' + menuHtml('me');
    }
    // 帳號 ID 很長（UUID），只顯示前 8 碼
    function shortId() { var id = String(me.id || '').replace(/^u_/, ''); return id ? 'ID ' + id.slice(0, 8).toUpperCase() : ''; }
    function sheetHtml() {
      return '<div class="card" role="dialog" aria-modal="true" aria-label="' + word('quick') + '"><div class="wx-grid">' + menu('plus')[0].map(function (o) { return '<button type="button"' + menuAt(o) + '>' + svg(o.ic) + menuLabel(o) + '</button>'; }).join('') + '</div></div>';
    }

    // ---------- 掛上去 ----------
    var css = document.createElement('style');
    css.textContent = '.wx-on > .wos-chatnav:not(.wx-nav), .wx-on > .wos-pane:not(.wx-pane){visibility:hidden!important;pointer-events:none!important}';
    document.head.appendChild(css);
    layer.classList.add('wx-on');
    // ---------- 動效（設定 → 動效與靈動島 → 聊天動效與開場；系統「減少動態」時不播） ----------
    var MOVE = (!W.fxFlag || W.fxFlag('chatfx')) && !(function () { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || localStorage.getItem('warmth.lowpower') === '1'; } catch (e) { return false; } })();
    if (MOVE) layer.classList.add('wx-fx');
    // 一頁的內容由上往下依序浮現
    function enter(k) {
      if (k === 'hub') return;   // 角色分頁是 iframe，自己有進場動畫
      if (LQ && LQ.on()) { LQ.fold(panes[k]); return; }
      if (!MOVE) return;
      var sc = panes[k].firstChild, kids = sc.querySelector('.wx-ibody') ? [sc.children[0], sc.children[1]].concat(Array.prototype.slice.call(sc.children[2].children)) : sc.children, n = Math.min(kids.length, 12);
      for (var i = 0; i < n; i++) kids[i].style.setProperty('--i', i);
      sc.classList.remove('wx-enter'); void sc.offsetWidth; sc.classList.add('wx-enter');
      clearTimeout(sc.__et); sc.__et = setTimeout(function () { sc.classList.remove('wx-enter'); }, 1000);
    }
    // 當前／全部／未讀：卡片高度平滑變化，新內容淡入
    function morphCur(h0) {
      if (!MOVE || !h0) return;
      var cur = panes.inbox.querySelector('.wx-cur'); if (!cur) return;
      var h1 = cur.offsetHeight; if (Math.abs(h1 - h0) < 2) return;
      cur.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: 420, easing: 'cubic-bezier(.2,.9,.2,1)' });
      Array.prototype.forEach.call(cur.children, function (c, i) { c.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 360, delay: 40 + i * 40, easing: 'cubic-bezier(.2,.9,.2,1)', fill: 'backwards' }); });
    }
    // 開場圖示拿掉了（2026-12：打開 App 直接是畫面）：列表直接依序浮現
    var intro = null;
    if (false) {
      intro = document.createElement('div');
      intro.className = 'wx-intro';
      intro.setAttribute('aria-hidden', 'true');
      intro.innerHTML = '<div class="lg"><svg viewBox="0 0 96 96"><path class="b1" d="M14 22h40a12 12 0 0 1 12 12v16a12 12 0 0 1-12 12H36l-13 10v-10.6A12 12 0 0 1 14 50V34a12 12 0 0 1 12-12z"/><path class="b2" d="M46 42h30a10 10 0 0 1 10 10v13a10 10 0 0 1-10 10h-1v9l-11-9H46a10 10 0 0 1-10-10V52a10 10 0 0 1 10-10z"/><circle class="d d1" cx="50.5" cy="58.5" r="3.2"/><circle class="d d2" cx="61" cy="58.5" r="3.2"/><circle class="d d3" cx="71.5" cy="58.5" r="3.2"/></svg><i class="sw"></i></div><b>聊天</b><small>WARMTH CHAT</small>';
      layer.appendChild(intro);
    }
    function playIntro() {
      if (!intro) { enter(tab); return; }
      var done = false;
      function finish() { if (done) return; done = true; intro.classList.add('out'); enter(tab); setTimeout(function () { if (intro) { intro.remove(); intro = null; } }, 520); }
      setTimeout(function () { intro.classList.add('go'); }, 40);
      setTimeout(finish, 900);
    }
    function mkPane(k, label) {
      var el = document.createElement('div');
      el.className = 'wos-pane wx-pane';
      el.setAttribute('data-pane', 'wx-' + k);
      el.setAttribute('role', 'region');
      el.setAttribute('aria-label', label);
      el.innerHTML = '<div class="wx-scroll ns"></div>';
      layer.insertBefore(el, onav);
      return el;
    }
    // 不透明的底：切分頁時兩頁交叉淡入淡出，底下原本的列表不會透出來閃一下
    var floor = document.createElement('div');
    floor.className = 'wx-floor';
    floor.setAttribute('aria-hidden', 'true');
    layer.insertBefore(floor, onav);
    var panes = { inbox: mkPane('inbox', '訊息'), contacts: mkPane('contacts', '通訊錄'), discover: mkPane('discover', '發現'), me: mkPane('me', '我的'), hub: mkPane('hub', '角色中心') };
    var sheet = document.createElement('div');
    sheet.className = 'wx-sheet';
    layer.insertBefore(sheet, onav);
    var nav = document.createElement('nav');
    nav.className = 'gls wos-chatnav wx wx-nav';
    nav.setAttribute('aria-label', '聊天分頁');
    nav.style.cssText = 'position:absolute;left:16px;right:16px;bottom:20px;height:70px;padding:6px;box-sizing:border-box;border-radius:30px;display:grid;gap:4px;z-index:6';
    // 角色中心（adapters.js 的 W.hubTab）不在分頁列：從通訊錄「我的 AI 角色」、發現「AI 角色中心」進去，返回回到原來那一頁
    var TABS = [['inbox', '訊息', I.chat], ['contacts', '通訊錄', I.people], ['discover', '發現', I.compass], ['me', '我的', I.me]];
    nav.innerHTML = TABS.map(function (t) { return '<button type="button" data-wx-tab="' + t[0] + '" aria-label="' + t[1] + '">' + svg(t[2]) + '<span>' + t[1] + '</span></button>'; }).join('');
    layer.appendChild(nav);
    // 右下角的「＋」：直接新增角色（消息、通訊錄兩頁顯示；進聊天室時跟底欄一起收起）
    var fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'wx wx-fab';
    fab.setAttribute('data-wx', 'quick');
    fab.setAttribute('aria-label', word('quick'));
    fab.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
    layer.appendChild(fab);

    // 跟著聊天室主題：淺色主題用白色玻璃，深色（或預設星夜）用黑色玻璃
    function isLight() {
      try {
        var tx = getComputedStyle(document.documentElement).getPropertyValue('--sk-tx').trim();
        if (!document.documentElement.classList.contains('wos-skin') || !tx) return false;
        var c = document.createElement('i'); c.style.color = tx; document.body.appendChild(c);
        var m = getComputedStyle(c).color.match(/\d+(\.\d+)?/g); c.remove();
        if (!m) return false;
        var l = (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255;
        return l < 0.5;   // 字是深色＝淺色主題
      } catch (e) { return false; }
    }
    // 聊天室外觀選了主題、氣泡顏色或桌布：消息、通訊錄、發現、我也換成那個主題（背景、深淺、重點色）；預設「星夜」維持單色玻璃
    function hexOf(v) { var m = /#[0-9a-f]{6}/i.exec(String(v || '')); return m ? m[0] : ''; }
    function lum(hex) { var n = parseInt(hex.slice(1), 16); return (0.2126 * (n >> 16 & 255) + 0.7152 * (n >> 8 & 255) + 0.0722 * (n & 255)) / 255; }
    function chatLook() {
      try {
        var s = inst.state || {}, L = s.look || {}, TH = inst.THEMES || {}, base = TH[s.theme] || TH.night;
        if (!base || typeof inst.lookTheme !== 'function') return null;
        var T = inst.lookTheme(base), wv = typeof inst.wallVals === 'function' ? inst.wallVals() : { on: false };
        var skin = document.documentElement.classList.contains('wos-skin');
        if (s.theme === 'night' && !L.pk && !(wv && wv.on) && L.mine !== 'pk' && (!L.mine || L.mine === 'theme') && !skin) return null;
        var tx = hexOf(T.text) || '#F3F3F3', ac = hexOf(T.mine) || hexOf(T.sendBg) || '#8EA2FF', ink = hexOf(T.mineText) || '#FFFFFF';
        var bg = wv && wv.on ? wv.bg : (base.bg || '');
        if (wv && wv.on && wv.dim) { var dc = hexOf(wv.dimC) || '#050916', n = parseInt(dc.slice(1), 16); bg = 'linear-gradient(rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + wv.dim + '),rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + wv.dim + ')),' + bg; }
        var lt = lum(tx) < 0.5, sel = lt ? (lum(ac) > 0.55 ? (lum(ink) < 0.5 ? ink : tx) : ac) : (lum(ac) < 0.25 ? (lum(ink) > 0.5 ? ink : tx) : ac);   // 選中的分頁字色要看得清楚
        return { lt: lt, bg: bg, ac: ac, ink: ink, sel: sel };
      } catch (e) { return null; }
    }
    var lookKey = '', WXV = ['--wx-bg', '--wx-pill', '--wx-pill-ink', '--wx-ac', '--wx-tx', '--wx-sub', '--wx-dim', '--wx-line', '--wx-glass', '--wx-sh', '--wx-font', '--wx-sel', '--wx-scrub', '--wx-scrub-ink', '--wx-hot', '--wx-navbg', '--wx-blur'];
    function hexRGBA(hex, a) { var m = /^#([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return hex; var n = parseInt(m[1], 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }
    function wxtVars(t) {
      var P = t.p, v = X.vars(t.id);
      return { '--wx-bg': v['--x-bg'], '--wx-tx': P.ink, '--wx-sub': P.sub, '--wx-dim': P.sub, '--wx-line': P.bd, '--wx-glass': v['--x-row'],
        '--wx-sh': 'inset 0 0 0 1px ' + P.bd + ', ' + v['--x-sh'], '--wx-font': v['--x-font'], '--wx-pill': P.ac, '--wx-pill-ink': P.ai, '--wx-ac': P.ac,
        '--wx-sel': hexRGBA(P.ac, 0.16), '--wx-scrub': P.gl, '--wx-scrub-ink': P.ink, '--wx-hot': P.hot, '--wx-blur': v['--x-blur'],
        '--wx-navbg': t.dark ? hexRGBA(P.bg0, 0.66) : 'rgba(255,255,255,.66)' };
    }
    function tone() {
      var cz = canon();
      layer.classList.toggle('cs-on', cz);
      if (CS) CS.nav.hidden = !cz;
      if (cz) {
        var ck = 'cs:' + CS.id() + ':' + (document.documentElement.classList.contains('wk-night') ? 1 : 0);
        if (ck === lookKey) return;
        lookKey = ck;
        if (LQ) LQ.off();
        Object.keys(panes).map(function (k) { return panes[k]; }).concat([nav, floor, sheet]).forEach(function (el) { el.classList.remove('wx-themed', 'wx-wxt', 'lt'); WXV.forEach(function (v) { el.style.removeProperty(v); }); });
        var qi0 = panes.inbox.querySelector('#wx-q'); if (qi0) qi0.placeholder = CS.t('search');
        try { localStorage.setItem('warmth.wx.tone', document.documentElement.classList.contains('wk-night') ? 'dk' : 'lt'); } catch (e) { /* 略過 */ }
        return;
      }
      var qi1 = panes.inbox.querySelector('#wx-q'); if (qi1 && qi1.placeholder !== word('search')) qi1.placeholder = word('search');
      if (LQ && LQ.on()) {
        var lk2 = 'lq:' + LQ.key();
        LQ.tone();
        if (lk2 === lookKey) return;
        lookKey = lk2;
        Object.keys(panes).map(function (k) { return panes[k]; }).concat([nav, floor, sheet]).forEach(function (el) { el.classList.remove('wx-themed', 'wx-wxt'); WXV.forEach(function (v) { el.style.removeProperty(v); }); });
        if (intro) intro.classList.remove('lt');
        try { localStorage.setItem('warmth.wx.tone', 'dk'); } catch (e) { /* 略過 */ }
        return;
      }
      if (LQ) LQ.off();
      var tid = themeId(), tt = tid && X ? X.get(tid) : null;
      if (tt) {
        var tk = 'wxt:' + tid + ':' + (X.current().hdr ? 1 : 0);
        if (tk === lookKey) return;
        lookKey = tk;
        var tv = wxtVars(tt);
        Object.keys(panes).map(function (k) { return panes[k]; }).concat([nav, floor, sheet]).forEach(function (el) {
          el.classList.toggle('lt', !tt.dark); el.classList.add('wx-themed', 'wx-wxt');
          WXV.forEach(function (v) { el.style.removeProperty(v); });
          Object.keys(tv).forEach(function (k) { el.style.setProperty(k, tv[k]); });
        });
        if (intro) intro.classList.toggle('lt', !tt.dark);
        try { localStorage.setItem('warmth.wx.tone', tt.dark ? 'dk' : 'lt'); } catch (e) { /* 略過 */ }
        return;
      }
      var lk = chatLook(), lt = lk ? lk.lt : isLight(), key = JSON.stringify(lk) + lt;
      if (key === lookKey) return;
      lookKey = key;
      var els = Object.keys(panes).map(function (k) { return panes[k]; }).concat([nav, floor, sheet]);
      els.forEach(function (el) {
        el.classList.toggle('lt', lt);
        el.classList.toggle('wx-themed', !!lk);
        el.classList.remove('wx-wxt');
        WXV.forEach(function (v) { el.style.removeProperty(v); });
        if (lk) {
          if (lk.bg) el.style.setProperty('--wx-bg', lk.bg);
          el.style.setProperty('--wx-pill', lk.ac); el.style.setProperty('--wx-pill-ink', lk.ink); el.style.setProperty('--wx-ac', lk.sel);
        }
      });
      if (intro) intro.classList.toggle('lt', lt);
      try { localStorage.setItem('warmth.wx.tone', lt ? 'lt' : 'dk'); } catch (e) { /* 略過 */ }
    }
    var lastSig = {};
    function buildInbox() {
      var sc = panes.inbox.firstChild;
      if (sc.__built) return sc;
      sc.__built = true;
      sc.innerHTML = '<div class="wx-ihead"></div>' + searchBox('wx-q', word('search'), 'q-clear') + '<div class="wx-ibody"></div>';
      var inp = sc.querySelector('#wx-q'), comp = false;
      function onQ() {
        q = inp.value; sc.querySelector('.wx-search .x').hidden = !q;
        clearTimeout(qT);
        qT = setTimeout(function () { qMore = {}; qRes = q.trim() ? search(q) : null; paint(true); }, q.trim() ? 220 : 0);
      }
      inp.addEventListener('compositionstart', function () { comp = true; });
      inp.addEventListener('compositionend', function () { comp = false; onQ(); });
      inp.addEventListener('input', function (e) { if (!comp && !e.isComposing) onQ(); });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Escape' && inp.value) { e.stopPropagation(); inp.value = ''; onQ(); } });
      return sc;
    }
    // 搜尋框：打字時不重建，焦點和輸入到一半的字都留著（訊息、通訊錄共用一種寫法）
    function searchBox(id, ph, clear, tail) {
      return '<div class="wx-sbox"><label class="wx-search">' + svg('M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20') +
        '<span class="sr">' + ph + '</span><input id="' + id + '" type="search" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder="' + ph + '"><button type="button" class="x" data-wx="' + clear + '" aria-label="清除搜尋" hidden>' + svg('M6 6l12 12M18 6L6 18') + '</button>' + (tail || '') + '</label></div>';
    }
    // 通訊錄：標題／搜尋／篩選／內容 四塊分開畫
    var cT = 0;
    function buildBook() {
      var sc = panes.contacts.firstChild;
      if (sc.__built) return sc;
      sc.__built = true;
      sc.innerHTML = '<div class="wx-ihead"></div>' + searchBox('wx-cq', '', 'c-clear', '<button type="button" class="wf-flt" data-wx="bk-filter" aria-pressed="false">' + svg(I.sliders) + '</button>') + '<div class="wf-cflt"></div><div class="wx-cbody"></div>';
      if (!friends) sc.children[1].hidden = true;
      var inp = sc.querySelector('#wx-cq'), comp = false;
      function on() { friends.S.q = inp.value; sc.querySelector('.wx-search .x').hidden = !inp.value; clearTimeout(cT); cT = setTimeout(function () { sc.scrollTop = 0; paint(true); }, inp.value ? 120 : 0); }
      inp.addEventListener('compositionstart', function () { comp = true; });
      inp.addEventListener('compositionend', function () { comp = false; on(); });
      inp.addEventListener('input', function (e) { if (!comp && !e.isComposing) on(); });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Escape' && inp.value) { e.stopPropagation(); bookQ(''); } });
      return sc;
    }
    function bookQ(v) { var i = panes.contacts.querySelector('#wx-cq'); if (i && i.value !== v) { i.value = v; i.dispatchEvent(new Event('input')); } }
    function drawBook(force) {
      var sc = buildBook(), put = function (i, h, key) { if (!force && lastSig[key] === h) return false; if (lastSig[key] === h && sc.children[i].innerHTML) return false; lastSig[key] = h; sc.children[i].innerHTML = h; return true; };
      if (put(0, canon() ? CS.head('contacts') : topHtml('contacts', '<button type="button" class="wx-ib wx-glass" data-wx="go" data-p="Social#add" aria-label="' + word('addPal') + '">' + svg(I.adduser) + '</button>'), 'ch')) wear(sc.children[0]);
      if (friends) {
        var inp = sc.querySelector('#wx-cq'), ph = friends.t('find'), fb = sc.querySelector('.wf-flt'), on = friends.S.open || friends.S.on.size > 0;
        if (inp.placeholder !== ph) { inp.placeholder = ph; inp.setAttribute('aria-label', ph); fb.setAttribute('aria-label', friends.t('filter')); }
        fb.setAttribute('aria-pressed', String(on));
        put(2, friends.filters(), 'cf');
      }
      var fa = document.activeElement, key = fa && sc.children[3].contains(fa) ? ['data-wx', 'data-id', 'data-p', 'data-k'].map(function (a) { var v = fa.getAttribute(a); return v === null ? '' : '[' + a + '="' + String(v).replace(/"/g, '\\"') + '"]'; }).join('') : '', top = sc.scrollTop;
      if (put(3, contactsHtml(), 'contacts')) { sc.scrollTop = top; wear(sc.children[3]); if (key) { var again = sc.children[3].querySelector(key); if (again) again.focus({ preventScroll: true }); } }
      drawIndex();
      if (LQ) LQ.after('contacts', sc);
    }
    // 右邊的字母索引
    function drawIndex() {
      var list = friends ? friends.index() : null, bar = panes.contacts.querySelector('.wf-index');
      panes.contacts.classList.toggle('wf-many', !!list);
      if (!list) { if (bar) { bar.remove(); lastSig.idx = ''; } return; }
      var h = list.map(function (l) { return '<span' + (l[1] ? ' class="has"' : '') + '>' + l[0] + '</span>'; }).join('');
      if (bar && lastSig.idx === h) return;
      lastSig.idx = h;
      if (!bar) { panes.contacts.insertAdjacentHTML('beforeend', '<div class="wf-index" role="slider" tabindex="0" aria-orientation="vertical" aria-valuemin="0" aria-label="' + friends.t('jump') + '"></div><div class="wf-bubble" aria-hidden="true"></div>'); bar = panes.contacts.querySelector('.wf-index'); }
      bar.setAttribute('aria-valuemax', String(list.length - 1)); bar.setAttribute('aria-valuenow', '0');
      bar.innerHTML = h;
    }
    function render(k, force) {
      if (k === 'hub') return;   // 角色分頁的內容是角色搜尋（iframe），不在這裡畫
      var el = panes[k].firstChild, html;
      if (k === 'inbox') {
        var sc = buildInbox(), head = sc.children[0], body = sc.children[2], hh = headHtml(), bh = inboxHtml();
        if (force || lastSig.ih !== hh) { lastSig.ih = hh; head.innerHTML = hh; wear(head); }
        if (!force && lastSig.inbox === bh) { friends?.draw(true); return; }
        lastSig.inbox = bh;
        var fa0 = document.activeElement, fs0 = '';
        if (fa0 && body.contains(fa0) && fa0.getAttribute('data-wx')) fs0 = ['data-wx', 'data-k', 'data-f', 'data-p', 'data-t'].map(function (a) { var v = fa0.getAttribute(a); return v === null ? '' : '[' + a + '="' + String(v).replace(/"/g, '\\"') + '"]'; }).join('');
        body.innerHTML = bh;
        friends?.draw(true);
        if (fs0) { var ag = body.querySelector(fs0); if (ag) ag.focus({ preventScroll: true }); }
        wear(body);
        if (LQ) LQ.after(k, el);
        return;
      }
      if (k === 'contacts') { drawBook(force); return; }
      if (canon()) html = CS.pane(k);
      else if (k === 'discover') html = discoverHtml();
      else html = meHtml();
      if (!force && lastSig[k] === html) return;
      lastSig[k] = html;
      var top = el.scrollTop, fa = document.activeElement, fsel = '';
      if (fa && el.contains(fa) && fa.getAttribute('data-wx')) {
        fsel = ['data-wx', 'data-k', 'data-f', 'data-p', 'data-t'].map(function (a) { var v = fa.getAttribute(a); return v === null ? '' : '[' + a + '="' + String(v).replace(/"/g, '\\"') + '"]'; }).join('');
      }
      el.innerHTML = html;
      el.scrollTop = top;
      if (fsel) { var again = el.querySelector(fsel); if (again) again.focus({ preventScroll: true }); }
      if (k === 'me' && statusEdit) { var inp = el.querySelector('#wx-st'); if (inp && document.activeElement !== inp) inp.focus(); }
      wear(el);
      if (LQ) LQ.after(k, el);
    }
    function paint(force) { render(tab, force); badge(); if (CS) CS.navBuild(tab === 'hub' ? hubFrom : tab); }
    // 分頁上的數字：訊息＝沒讀的；通訊錄＝新的好友申請＋陌生訊息；發現＝朋友圈的讚與留言（好友有新動態只點一個點，見 moments/badge.mjs）
    function counts() { return { inbox: convs().reduce(function (a, c) { return a + c.unread; }, 0) + (friends?.count() || 0), contacts: friends?.asks() || 0, discover: +(document.documentElement.dataset.moN || 0) }; }
    function badge() {
      var C = counts();
      Object.keys(C).forEach(function (k) {
        var n = C[k], b = nav.querySelector('[data-wx-tab="' + k + '"]'), bd = b && b.querySelector('.bd'); if (!b) return;
        var dot = !n && k === 'discover' && document.documentElement.hasAttribute('data-mo-new');
        if ((n || dot) && !bd) { bd = document.createElement('span'); bd.className = 'bd'; b.appendChild(bd); }
        if (bd) { if (n || dot) { bd.textContent = dot ? '' : n > 99 ? '99+' : String(n); bd.classList.toggle('dot', dot); } else bd.remove(); }
      });
    }
    window.addEventListener('warmth:moments', badge);
    var ORDER = ['inbox', 'contacts', 'discover', 'me'], liq = null, hubFrom = 'contacts';
    function setTab(k) {
      var from = ORDER.indexOf(tab), to = ORDER.indexOf(k);
      if (MOVE && from >= 0 && to >= 0 && from !== to) {
        var dir = to > from ? 1 : -1;
        panes[k].style.setProperty('--wx-from', (dir * 28) + 'px');
        panes[tab].style.setProperty('--wx-from', (-dir * 28) + 'px');
      }
      var changed = k !== tab;
      if (k === 'hub' && tab !== 'hub') hubFrom = tab;
      var lit = k === 'hub' ? hubFrom : k;   // 角色中心開著時，亮的是進來的那個分頁
      tab = k;
      if (liq) liq.set(Math.max(0, ORDER.indexOf(lit)));
      Array.prototype.forEach.call(nav.querySelectorAll('[data-wx-tab]'), function (b) { var on = b.getAttribute('data-wx-tab') === lit; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
      if (k === 'hub' && W.hubTab) W.hubTab(panes.hub, { close: function () { setTab(hubFrom); } });
      if (panes.hub.__hub) panes.hub.__hub.show(k === 'hub');
      Object.keys(panes).forEach(function (p) {
        panes[p].classList.toggle('on', p === k);
        panes[p].inert = p !== k;
      });
      fab.classList.toggle('off', !(k === 'inbox' || k === 'contacts'));
      layer.setAttribute('data-cs-tab', k);
      paint(true);
      if (changed) enter(k);
    }
    nav.addEventListener('click', function (e) { var b = e.target.closest('[data-wx-tab]'); if (b) setTab(b.getAttribute('data-wx-tab')); });
    if (W.hubBack) W.hubBack(function () { return inst.state.view === 'chat' ? '' : tab; }, function () { return panes.hub; }, function () { setTab(hubFrom); });
    // 打開角色中心；view＝'me' 直接到「我的」（自己的角色們）
    function openHub(view) {
      setTab('hub');
      var t0 = Date.now(), want = '[data-a="tab"][data-v="' + (view || 'home') + '"]';
      (function go() {
        var h = panes.hub.__hub, b = null;
        try { b = h && h.frame.contentDocument && h.frame.contentDocument.querySelector('#hbtabs ' + want); } catch (e) { return; }
        if (b) { if (tab === 'hub' && !b.classList.contains('on')) b.click(); } else if (Date.now() - t0 < 8000 && tab === 'hub') setTimeout(go, 60);
      })();
    }

    // 動作
    function openSheet(on) { sheet.innerHTML = on ? sheetHtml() : sheet.innerHTML; sheet.classList.toggle('on', on); if (on) { wear(sheet); var f = sheet.querySelector('button'); if (f) f.focus(); } }
    sheet.addEventListener('click', function (e) { if (e.target === sheet) openSheet(false); });
    layer.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-wx]');
      if (!b || !layer.contains(b)) return;
      var a = b.getAttribute('data-wx');
      if (a !== 'quick' && !/^(th-|q-more|wt-tab)/.test(a) || a === 'th-close') openSheet(false);
      if (CS && /^th-cs-/.test(a)) {
        var cr = CS.act(a, b);
        if (cr === 'style') { lookKey = ''; syncChatTheme(false); tone(); lastSig = {}; paint(true); inst.setState({}); }
        if (cr) openGallery();
        return;
      }
      if (a === 'themes' && CS) CS.resetSeg();
      if (LQ && /^th-lq/.test(a)) { if (CS && CS.id() !== 'warmth') WCS.set('warmth'); if (LQ.act(a, b)) { lookKey = ''; tone(); paint(true); openGallery(); } return; }
      if (LQ && /^lq-/.test(a) && LQ.inAct(a, b)) return;
      if (friends && /^(bk-|ftag)/.test(a)) { if (friends.act(a, b) === 'q') bookQ(''); return; }
      if (a === 'friends') { if (friends) friends.open(null,b.dataset.f); else W.go('Social.html'); return; }
      if (a === 'open' && b.dataset.k?.startsWith('aigroup:')) {
        const group=inst.__inboxGroups?.find(g=>g.key===b.dataset.k);
        if (group) {
          try { sessionStorage.setItem('warmth.group.open',group.id); } catch {}
          W.go('Group.html',b);
        }
        return;
      }
      if (a === 'open' && b.dataset.k?.startsWith('friend:')) {
        if (!friends?.open(b.dataset.k)) W.toast('聊天已更新，請重新選擇');
        return;
      }
      if (a === 'open') inst.openChat(b.getAttribute('data-k'));
      else if (a === 'q-open') { inst.openChat(b.getAttribute('data-k')); jumpTo(b.getAttribute('data-t')); }
      else if (a === 'q-more') { qMore[b.getAttribute('data-k')] = true; paint(true); }
      else if (a === 'q-msg') { var qp = b.getAttribute('data-p').split('#'); W.openNested(qp[0], '#' + qp[1]); }
      else if (a === 'q-clear') { var qi = panes.inbox.querySelector('#wx-q'); if (qi) { qi.value = ''; qi.dispatchEvent(new Event('input')); qi.focus(); } }
      else if (a === 'c-clear') { bookQ(''); var ci = panes.contacts.querySelector('#wx-cq'); if (ci) ci.focus(); }
      else if (a === 'wt-tab') { wtab = b.getAttribute('data-f'); paint(true); }
      else if (a === 'groups') { W.go('Group.html', b); }
      else if (a === 'lib') openHub();   // 沒有對話時的「去找角色」
      else if (a === 'hub') openHub(b.getAttribute('data-f'));
      else if (a === 'themes') openGallery();
      else if (a === 'th-pick') { var pid = b.getAttribute('data-p'); if (CS) WCS.set('warmth'); X.set({ id: pid, mono: false, follow: false }); afterTheme(true); }
      else if (a === 'th-follow') { if (CS) WCS.set('warmth'); X.set({ id: '', mono: false, follow: true }); afterTheme(true); }
      else if (a === 'th-mono') { if (CS) WCS.set('warmth'); X.set({ id: '', mono: true, follow: false }); chatClear(); afterTheme(false); }
      else if (a === 'th-mist') { if (CS) WCS.set('warmth'); if (LQ && LQ.on() && window.WXL) window.WXL.set({ on: false }); X.set({ id: '', mono: false, follow: false }); chatClear(); afterTheme(false); }
      else if (a === 'th-chat') { var on1 = !X.current().chat; X.set({ chat: on1 }); if (on1) afterTheme(true); else { chatClear(); afterTheme(false); } }
      else if (a === 'th-mom') { X.set({ moments: !X.current().moments }); afterTheme(false); W.toast(X.current().moments ? '朋友圈會跟著主題換' : '朋友圈維持自己的主題'); }
      else if (a === 'th-hdr') pickHeader();
      else if (a === 'th-hdr0') { X.set({ hdr: '' }); afterTheme(false); }
      else if (a === 'filter') { var nf = b.getAttribute('data-f'); if (nf !== filter) { var cur0 = panes.inbox.querySelector('.wx-cur'), h0 = cur0 ? cur0.offsetHeight : 0; filter = nf; panes.inbox.firstChild.scrollTop = 0; paint(true); morphCur(h0); } }
      else if (a === 'tab') setTab(b.getAttribute('data-t'));
      else if (a === 'home') W.home();
      else if (a === 'go') { var gp = b.getAttribute('data-p'); if (gp === 'Wallet') { try { sessionStorage.setItem('warmth.store.center', '1'); } catch (er) { /* 略過 */ } } var gr = gp.split('#'), pg = gr[0].replace(/\.html$/, ''); if (/^(Moments|Wallet|Pay|Link|Social|Profile)$/.test(pg) && W.openNested) W.openNested(pg, gr[1] === undefined ? '' : '#' + gr[1]); else W.go(gp, b); }   // 朋友圈、錢包：在聊天裡面滑進來，不跳出 App（錢包 2026-12 起不在主畫面）
      else if (a === 'look') inst.setState({ sheet: '', lkOn: true, lkScope: 'all' });
      else if (a === 'stickers') inst.setState({ sheet: '', stkMgr: true });
      else if (a === 'quick') openSheet(!sheet.classList.contains('on'));
      else if (a === 'm-open') { var M = host && host.music; if (M) { if (M.configured) M.open(); else M.setup(); } else W.toast('從 WARMTH OS 打開才能使用播放器'); }
      else if (a === 'm-toggle' || a === 'm-next' || a === 'm-prev') { var M2 = host && host.music; if (M2) M2.control(a.slice(2)); }
      else if (a === 'readall') readAll();
      else if (a === 'st-edit') { statusEdit = true; paint(true); }
      else if (a === 'st-save') saveStatus();
    });
    layer.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target && e.target.id === 'wx-st') { e.preventDefault(); saveStatus(); }
      if (e.key === 'Escape' && sheet.classList.contains('on')) openSheet(false);
    });
    function saveStatus() {
      var inp = panes.me.querySelector('#wx-st');
      me.status = inp ? inp.value.trim().slice(0, 24) : me.status;
      try { if (me.status) localStorage.setItem('warmth.wx.status', me.status); else localStorage.removeItem('warmth.wx.status'); } catch (e) {}
      statusEdit = false; paint(true);
    }
    function readAll() {
      var L = inst.__live, list = convs().filter(function (c) { return c.unread; });
      if (!list.length) { W.toast('沒有未讀的訊息'); return; }
      list.forEach(function (c) { W.api('/api/conversations/' + encodeURIComponent(c.id) + '/read', { body: {} }).catch(function () {}); });
      var u = Object.assign({}, inst.state.unread); list.forEach(function (c) { u[c.key] = 0; });
      inst.setState({ unread: u });
      W.toast('已全部標成已讀');
      if (L) setTimeout(function () { paint(true); }, 60);
    }

    // A–Z 索引：按住或拖著走，中間跳出現在的字母；沒有人的字母就停在下一個有人的
    var idxOn = false, idxT = 0;
    function idxGo(i) {
      var bar = panes.contacts.querySelector('.wf-index'); if (!bar) return;
      var sp = bar.children, n = sp.length, at = Math.max(0, Math.min(n - 1, i)), k = at;
      while (k < n && !sp[k].classList.contains('has')) k++;
      if (k >= n) { k = at; while (k > 0 && !sp[k].classList.contains('has')) k--; }
      var L = sp[k].textContent, sec = panes.contacts.querySelector('.wx-cbody [data-letter="' + L + '"]'), bub = panes.contacts.querySelector('.wf-bubble'), sc = panes.contacts.firstChild;
      Array.prototype.forEach.call(sp, function (s, j) { s.classList.toggle('hot', j === k); });
      bub.textContent = L; bub.classList.add('on'); clearTimeout(idxT); idxT = setTimeout(idxEnd, 900);
      if (bar.getAttribute('aria-valuetext') !== L) { bar.setAttribute('aria-valuetext', L); bar.setAttribute('aria-valuenow', String(k)); try { if (idxOn && navigator.vibrate) navigator.vibrate(4); } catch (e) { /* 略過 */ } }
      if (!sec) return;
      var scale = sc.getBoundingClientRect().height / sc.offsetHeight || 1, head = sc.children[0], stick = getComputedStyle(head).position === 'sticky' ? head.offsetHeight : 0;
      sc.scrollTop += (sec.getBoundingClientRect().top - sc.getBoundingClientRect().top) / scale - stick - 6;
    }
    function idxAt(y) { var bar = panes.contacts.querySelector('.wf-index'), a = bar && bar.firstElementChild && bar.firstElementChild.getBoundingClientRect(), z = a && bar.lastElementChild.getBoundingClientRect(); if (a) idxGo(Math.floor((y - a.top) / (z.bottom - a.top) * bar.children.length)); }
    function idxEnd() { if (idxOn) return; var bub = panes.contacts.querySelector('.wf-bubble'); if (bub) bub.classList.remove('on'); Array.prototype.forEach.call(panes.contacts.querySelectorAll('.wf-index .hot'), function (s) { s.classList.remove('hot'); }); }
    panes.contacts.addEventListener('pointerdown', function (e) { var bar = e.target.closest && e.target.closest('.wf-index'); if (!bar || e.button > 0) return; e.preventDefault(); idxOn = true; try { bar.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ } idxAt(e.clientY); });
    panes.contacts.addEventListener('pointermove', function (e) { if (idxOn) idxAt(e.clientY); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { panes.contacts.addEventListener(t, function () { if (idxOn) { idxOn = false; clearTimeout(idxT); idxT = setTimeout(idxEnd, 350); } }); });
    panes.contacts.addEventListener('keydown', function (e) {
      var bar = e.target.closest && e.target.closest('.wf-index'), step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!bar) return;
      if (!step && e.key !== 'Home' && e.key !== 'End') return;
      e.preventDefault();
      var sp = bar.children, i = +bar.getAttribute('aria-valuenow') || 0;
      if (step) { i += step; while (sp[i] && !sp[i].classList.contains('has')) i += step; } else i = e.key === 'Home' ? 0 : sp.length - 1;
      if (sp[i] || !step) idxGo(i);
    });

    // 資料變了就重畫（新訊息、未讀、正在輸入、播放進度）；聊天室打開時把分頁列藏起來
    var lastKey = '';
    function sigNow() {
      var s = inst.state || {}, m = musicState();
      var t = convs().map(function (c) { return c.key + ':' + c.count + ':' + c.unread + ':' + (c.typing ? 1 : 0) + (c.pinned ? 'p' : ''); }).join(',');
      return [s.view, t, friends ? friends.sig() : '', m && m.st.song ? (m.st.song.songId || m.st.song.name) + ':' + m.st.playing + ':' + Math.floor((m.st.at || 0) / 2) : '-', m ? m.caps.join('') : ''].join('|');
    }
    setInterval(function () {
      syncChat();
      var k = sigNow();
      if (k === lastKey) return;
      lastKey = k; paint(false);
    }, 700);
    // 進出聊天室：狀態一變就同步（不等輪詢），回列表時微信風格的畫面立刻在，原本的列表不會閃出來
    var chatOn = false, chatT = 0;
    function syncChat() {
      var c = (inst.state || {}).view === 'chat';
      if (c === chatOn) return;
      chatOn = c; clearTimeout(chatT);
      if (c) { layer.classList.add('wx-chatting'); chatT = setTimeout(function () { if (chatOn) layer.classList.add('wx-chat'); }, 560); }
      else { layer.classList.remove('wx-chat', 'wx-chatting'); if (MOVE) { panes[tab].firstChild.classList.add('wx-back'); setTimeout(function () { panes[tab].firstChild.classList.remove('wx-back'); }, 620); } }
    }
    var origSet = inst.setState, toneT = 0;
    if (typeof origSet === 'function' && !inst.__wxSet) {
      inst.__wxSet = 1;
      inst.setState = function () { var r = origSet.apply(inst, arguments); Promise.resolve().then(syncChat); requestAnimationFrame(syncChat); clearTimeout(toneT); toneT = setTimeout(tone, 120); return r; };
    }
    if (MOVE && W.loadFx) W.loadFx().then(function (FX) {
      if (!FX) return;
      if (FX.liquid && W.fxFlag('liquid')) { liq = FX.liquid(nav, { tabs: '[data-wx-tab]', pad: 3, inset: 3, onPick: function (i) { setTab(ORDER[i]); } }); nav.classList.add('wx-liq'); liq.set(Math.max(0, ORDER.indexOf(tab)), true); }
      if (FX.light && W.fxFlag('light')) FX.light(layer, '.wx-pane button, .wx-pane a, .wx-sheet button', {});
    });
    if (host && host.music && host.music.on) {
      var offMusic = host.music.on(function () { if (tab === 'inbox') paint(false); });
      window.addEventListener('pagehide', function () { if (offMusic) { try { offMusic(); } catch (e) {} offMusic = null; } });   // 頁面關掉就退訂，外殼才不會一直抓著這一頁
    }
    var css2 = document.createElement('style');
    css2.textContent = '.wx-chat > .wx-nav, .wx-chat > .wx-pane, .wx-chat > .wx-floor{visibility:hidden!important}';
    document.head.appendChild(css2);
    if (window.WarmthFriends && window.WarmthLink) friends = window.WarmthFriends(W, panes.inbox, paint, svg(I.addc), () => inst.__inboxGroups || [], {
      esc: esc, svg: svg, avatar: avatar, I: I, initial: initial, tab: function () { return tab; }, canon: canon,
      people: function () { return convs(true).filter(function (c) { return !c.room && !c.isGroup; }).length; }
    });
    if (window.WXL) LQ = window.WXL.attach({
      inst: inst, W: W, host: host, layer: layer, panes: panes, nav: nav, floor: floor, sheet: sheet, me: me, I: I,
      friends, inboxConvs, label, marks, hush, face: convFace, getFilter: () => filter, convs: convs, preview: preview, ago: ago, avatar: avatar, esc: esc, svg: svg, musicState: musicState, PLAY: PLAY, PAUSE: PAUSE, NEXT: NEXT, PREV: PREV,
      paint: paint, getTab: function () { return tab; },
      refresh: function () { lookKey = ''; tone(); paint(true); if (sheet.querySelector('.wxt-gal')) openGallery(); },
      chatTheme: function (onq) { if (onq) chatApply('lq', true); else { chatClear(); syncChatTheme(false); } },
      closeSheet: function () { openSheet(false); }
    });
    if (LQ && LQ.on() && window.WXL.get().chat) { var Lk0 = (inst.state || {}).look || {}; if (Lk0.pk !== 'wxt_lq') chatApply('lq', false); }
    // 管理對話（wx-manage.js）：長按或左滑一段聊天 → 置頂、標為已讀、不顯示、刪除聊天
    if (window.WXM) window.WXM.attach({ inst: inst, W: W, layer: layer, panes: panes, friends, convs: convs, paint: paint, esc: esc, avatar: avatar, LQ: function () { return LQ; } });
    var WCS = window.WCS || null;
    if (WCS) {
      CS = WCS.attach({
        inst: inst, W: W, host: host, layer: layer, panes: panes, sheet: sheet, me: me, I: I, esc: esc, svg: svg, avatar: avatar,
        friends, inboxConvs, label, marks, hush, face: convFace, getFilter: () => filter, convs: convs, preview: preview, musicState: musicState, musicHtml: musicHtml, menu: menu, menuLabel: menuLabel, menuAt: menuAt, mine: mine, myFace: myFace, statHtml: statHtml, counts: counts,
        statusEdit: function () { return statusEdit; }, setTab: function (k) { setTab(k); }
      });
      // 排版或語言換了（這一頁按的、別的分頁改的、系統切淺色／夜）：整個重畫，聊天室也重畫一次
      WCS.on(function () { lookKey = ''; lastSig = {}; syncChatTheme(false); tone(); paint(true); try { inst.setState({}); } catch (e) { /* 略過 */ } if (sheet.classList.contains('on') && sheet.querySelector('.cs-gal')) openGallery(); });   // 只有選擇器正開著才重畫它，關著的不要自己彈出來
      var csNight = document.documentElement.classList.contains('wk-night');   // 只在深淺色真的變了才重算（classList 每寫一次都會觸發，不比對會繞圈）
      try { new MutationObserver(function () { var n = document.documentElement.classList.contains('wk-night'); if (n === csNight) return; csNight = n; if (canon()) tone(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); } catch (e) { /* 略過 */ }
    }
    tone();
    syncChatTheme(false);
    window.addEventListener('storage', function (e) { if (e.key === 'warmth.wx.lq') { lookKey = ''; tone(); paint(true); return; } if (e.key === (X && X.KEY) || e.key === 'warmth.intro.settings') { lookKey = ''; syncChatTheme(false); setTimeout(function () { tone(); paint(true); }, 60); } else setTimeout(tone, 80); });
    setTab('inbox');
    playIntro();
  });
})();
