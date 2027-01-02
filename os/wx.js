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
    var okImg = function (u) { if (W.portraitSource) return W.portraitSource(u); return typeof u === 'string' && /^(https?:|data:image\/|blob:|\/)/i.test(u.trim()) ? u.trim() : ''; };
    var svg = function (d, fill) { return '<svg class="' + (fill ? 'f' : 's') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; };
    var I = {
      back: 'M15 6l-6 6 6 6', addc: 'M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3.5 20c.6-3.4 3.2-5.5 6.5-5.5 1.3 0 2.5.3 3.5.9M18 14v6M15 17h6', chat: 'M4 12a8 7 0 1 1 3.5 5.8L4 19l1-3.6A6.8 6.8 0 0 1 4 12z', people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.5a3.3 3.3 0 0 1 0 6.4M18 14.6c2 .7 3.2 2.4 3.5 5.4',
      compass: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM15.5 8.5l-2 5-5 2 2-5z', hub: 'M10 11a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2zM3.5 20c.7-3.5 3.3-5.6 6.5-5.6 1 0 2 .2 2.8.6M17.2 18.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2zM19.1 18.4l2 2', me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6',
      plane: 'M21.5 3L2.5 10.8l7 2.7 2.7 7L21.5 3zM9.5 13.5L21.5 3', all: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', dot: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
      moments: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 3l4.5 7.8M21 12h-9M16.5 19.8L12 12M7.5 19.8L12 12M3 12h9M7.5 4.2L12 12',
      check: 'M4 12.5l5 5L20 6.5', brush: 'M4 20c3 0 4-1.5 4-3.5a2.5 2.5 0 0 0-2.5-2.5C3.5 14 4 17 4 20zM8.5 13.5L19 3l2 2-10.5 10.5', smile: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM9 10h.01M15 10h.01M8.5 14a4 4 0 0 0 7 0',
      wallet: 'M4 7h16v12H4zM4 7l2-3h12l2 3M16 13h.01', mail: 'M3 5.5h18v13H3zM3 6l9 7 9-7', photo: 'M4.5 5.5h15v13h-15zM8.5 10a1.5 1.5 0 1 0 0-.01M19.5 15l-4.5-4.5-7.5 8', gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12h2M3 12h2M12 3v2M12 19v2M17 7l1.4-1.4M5.6 18.4L7 17M17 17l1.4 1.4M5.6 5.6L7 7',
      bolt: 'M13 2.5L4.5 13.5H11L10 21.5l8.5-11H12z', studio: 'M12 3.5a8.5 8.5 0 0 0 0 17c1.4 0 2-1 1.5-2-.6-1.2.2-2.5 1.6-2.5H17a3.5 3.5 0 0 0 3.5-3.5c0-5-3.8-9-8.5-9z', music: 'M9 18.5V6l10-2v12.5M9 18.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
      city: 'M3 20h18M5 20V10h4v10M9 20V5h5v15M14 20v-8h5v8', star: 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z', sun: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5', home: 'M4 11.2 12 4.8l8 6.4V20H4z', moon: 'M15.5 4.5A8 8 0 1 0 19.5 16a6.5 6.5 0 0 1-4-11.5z', chev: 'M9 6l6 6-6 6'
    };
    var PLAY = 'M7 4.5v15a1 1 0 0 0 1.52.85l12-7.5a1 1 0 0 0 0-1.7l-12-7.5A1 1 0 0 0 7 4.5z', PAUSE = 'M6.5 4h3.5v16H6.5zM14 4h3.5v16H14z';
    var NEXT = 'M3 6.2v11.6a.8.8 0 0 0 1.24.66L12 13v4.8a.8.8 0 0 0 1.24.66l8.3-5.8a.8.8 0 0 0 0-1.32l-8.3-5.8A.8.8 0 0 0 12 6.2V11L4.24 5.54A.8.8 0 0 0 3 6.2z';
    var PREV = 'M21 6.2v11.6a.8.8 0 0 1-1.24.66L12 13v4.8a.8.8 0 0 1-1.24.66l-8.3-5.8a.8.8 0 0 1 0-1.32l8.3-5.8A.8.8 0 0 1 12 6.2V11l7.76-5.46A.8.8 0 0 1 21 6.2z';
    var faceOf = Object.create(null);   // 「小雪 · 旅行」這種頻道的名稱 → 角色本人的名字（頭像的字、頭像框都看本人）
    function avatar(name, src, cls) {
      var s = okImg(src);
      name = faceOf[name] || name;
      const local = W.portraitImage?.(s);
      const pic = local || (s ? '<img loading="lazy" decoding="async" alt="" src="' + esc(s) + '">' : esc(Array.from(name || '?').slice(-1)[0] || '?'));
      return '<span class="av ' + (cls || 'sm') + '" data-fwn="' + esc(name || '') + '"' + (s && !local ? ' data-fws="' + esc(s) + '"' : '') + '>' + pic + '</span>';
    }
    // 頭像框：有裝備才載入畫框的程式；角色用名字對回 id
    var wearIds = null, retired = false;
    // Resolve frames from the same authorized roster as the visible chat.
    // Loading an equipped frame must not fetch a second directory.
    function readWearIds() {
      if (retired) return;
      wearIds = Object.create(null);
      for (const c of Object.values(inst.__live?.charOf || {})) {
        if (c.name) wearIds[c.name] = c.id;
      }
      wearAll();
    }
    document.addEventListener('wos:chat-roster', () => { if (wearIds) readWearIds(); });
    function wearOne(a) {
      if (!window.FrameWear || !a) return;
      const image = a.querySelector('img[data-wos-portrait]');
      if (image && !image.hasAttribute('src')) return;
      var n = a.getAttribute('data-fwn'), who = n && n === me.name ? 'me' : (wearIds && wearIds[n]) || null;
      window.FrameWear.apply(a, who, { src: image?.src || a.getAttribute('data-fws') || '', live: a.classList.contains('md') && !!a.closest('.wx-prof') });
    }
    function wear(el) {
      if (!window.FrameWear || !el) return;
      el.querySelectorAll('.av[data-fwn]').forEach(wearOne);
    }
    layer.addEventListener('wos:photo', e => {
      if (e.target.hasAttribute?.('data-wos-portrait')) wearOne(e.target.closest('.av[data-fwn]'));
    });
    layer.addEventListener('wos:portrait-removed', e => {
      const av = e.target.closest?.('.av[data-fwn]');
      if (av?.__fw) window.FrameWear?.clear(av);
    });
    function wearAll() { Object.keys(panes).forEach(function (k) { wear(panes[k].firstChild); }); wear(sheet); }
    function initWear() {
      if (!W.loadFrames) return;
      W.loadFrames().then(function (ok) {
        if (!ok) return;
        if (retired) return;
        if (!W.live) { wearAll(); return; }
        readWearIds();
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
    var paintLists;
    function recentLine(thread) {
      if(thread)for(let i=thread.length-1;i>=0;i--) {
        if(thread[i].from!=='sys')return thread[i];
      }
      return null;
    }
    // The long-press and swipe handlers need one row, including any
    // local override. Do not map, sort and filter the entire roster.
    function conversationAt(k,L,s,Q,entries,manual,now) {
      var c = L.convOf[k], ch = L.charOf[k] || {}, th = (s.threads && s.threads[k]) || [], last = recentLine(th);
      var sig = inst.CH && inst.CH[k] && inst.CH[k].sigs ? inst.CH[k].sigs[0] : '';
      var room = !!(c.settings && c.settings.branchOf), full = ch.name && room ? ch.name + ' · ' + c.title : ch.name;
      // 備註、簽名、標為未讀（快捷中心 yw-quick-core.js）：只換列表上的字，頭像與頭像框照原名找
      var seen = (s.unread && s.unread[k]) || 0;
      if (Q && ch.id) {
        var qc=entries[ch.id]||{}, rn=Q.nameOf(ch.id,ch.name,qc);
        if (rn !== ch.name) full = room ? rn + ' · ' + c.title : rn;
        if (qc.emoji && !room) full += ' ' + qc.emoji;
        if (full !== ch.name) faceOf[full] = ch.name;
        sig = Q.sigLine(ch.id,sig,{conv:c.id,now:now},qc);
        if (!seen && manual && manual[c.id]) seen = 1;
      }
      if (ch.name && room) faceOf[full] = ch.name;
      return { isGroup: c.type === 'group', room: room, key: k, id: c.id, name: full ? full : (inst.CH && inst.CH[k] && inst.CH[k].name) || 'TA', avatar: ch.avatar, sig: sig, chId: ch.id || '', last: last, ts: last ? last.ts : (Number(c.lastMessageAt) || 0), unread: seen, typing: s.typing === k, count: th.length, threads: th, pinned: !!c.pinned };
    }
    function findConversation(k) {
      const L=inst.__live;
      if (!L?.convOf || !Object.prototype.hasOwnProperty.call(L.convOf,k)) return null;
      var Q=window.YWQuick, entries=Q && Q.chars(), manual=Q && Q.local().un, now=Date.now();
      return conversationAt(k,L,inst.state || {},Q,entries,manual,now);
    }
    function convs(all) {
      var scope=all?'all':'visible';
      if(paintLists && paintLists[scope])return paintLists[scope].slice();
      var L = inst.__live, s = inst.state || {};
      if (!L) return [];
      var Q=window.YWQuick, entries=Q && Q.chars(), manual=Q && Q.local().un, now=Date.now();
      var list = Object.keys(L.convOf).map(k=>conversationAt(k,L,s,Q,entries,manual,now))
        .sort(function (a, b) { return b.ts - a.ts; });
      if(window.WXM)list=window.WXM.arrange(list,!!all);
      if(paintLists)paintLists[scope]=list.slice();
      return list;
    }
    // 一則訊息的摘要文字（列表預覽、搜尋結果）：圖片、語音、貼圖、紅包、轉帳、卡片各有自己的寫法
    function brief(m) {
      if (!m) return '';
      if (m.screenText) return inst.__screenPreview?.() || '[畫面文字]';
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
    function setMe(p) {
      var name=p ? p.name || me.name : '我', av=p ? okImg(p.src) : '';
      if (p && name===me.name && av===me.av) return;
      if (!p) me.id=me.status='';
      me.name=name; me.av=av;
      paint(true);
    }
    if (W.live && inst.__watchSelf) inst.__watchSelf(setMe);
    else if (W.live) W.api('/api/home/summary?view=avatar').then(function (d) {
      var u = d && d.user;
      if (u && W.isCurrentProfile?.()!==false) setMe({name:u.nickname || u.name, src:u.avatar});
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
    var q = '', qRes = null, qT = 0;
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
    // One controller per committed query. Keep the input across navigation,
    // never an old result set or a pending read from a different profile.
    // This bundle is only needed while the message list is mounted.
    const labels={
      field:["搜尋角色、聊天記錄","搜索角色、聊天记录","キャラクター・メッセージを検索","캐릭터와 대화 검색","Search characters and messages"],
      clear:["清除搜尋","清除搜索","検索をクリア","검색 지우기","Clear search"],
      roles:["角色","角色","キャラクター","캐릭터","Characters"],
      history:["聊天記錄","聊天记录","メッセージ","대화 기록","Messages"],
      matches:["{n} 則相關","{n} 条相关","{n} 件","{n}개","Matches ({n})"],
      me:["我","我","自分","나","Me"],
      busy:["搜尋中…","搜索中…","検索中…","검색 중…","Searching…"],
      entire:["查看全部 {n} 則","查看全部 {n} 条","{n} 件すべてを表示","{n}개 모두 보기","Show all {n}"],
      latest:["查看最近 50 則","查看最近 50 条","最新の50件を表示","최근 50개 보기","Show the latest 50"],
      more:["顯示更多結果","显示更多结果","さらに表示","더 보기","Show more results"],
      retry:["無法讀取聊天記錄，點此重試","无法读取聊天记录，点此重试","読み込めませんでした。タップして再試行","대화를 불러올 수 없어요. 탭하여 다시 시도하세요","Couldn’t load messages. Tap to retry."],
      none:["找不到與「{q}」相關的角色或聊天記錄","找不到与“{q}”相关的角色或聊天记录","「{q}」に一致する結果はありません","‘{q}’에 대한 검색 결과가 없어요","No characters or messages matched “{q}”."],
      loading:["正在找更早的聊天記錄…","正在找更早的聊天记录…","以前のメッセージを検索中…","이전 대화 검색 중…","Searching earlier messages…"],
      missing:["暫時無法定位這則訊息，請稍後再試","暂时无法定位这条消息，请稍后再试","メッセージを開けません。もう一度お試しください","메시지를 열 수 없어요. 잠시 후 다시 시도하세요","Couldn’t open this message. Please try again."],
      interrupted:["讀取中斷，請重新載入對話","读取中断，请重新加载对话","読み込みが中断されました。チャットを開き直してください","읽기가 중단되었어요. 대화를 다시 여세요","Loading stopped. Reopen this chat."],
      close:["收起結果","收起结果","折りたたむ","접기","Show fewer results"]
    };
    function searchLabel(key,n) {
      const locale=window.WarmthI18n?.lang?.();
      const pos=['zh-Hant','zh-Hans','ja','ko','en'].indexOf(locale);
      return labels[key][Math.max(0,pos)].replace('{n}',()=>String(n));
    }
    let qRequest, qOwner, composing=false, opening=0;
    const liveSearch=()=>foreground!==false && !document.hidden && tab==='inbox' &&
      inst.state?.view!=='chat' && W.isCurrentProfile?.()!==false;
    // A covered or parked WebView may never dispatch compositionend.
    // Keep the last committed text and never search an unfinished candidate.
    function cancelComposition() {
      if(!composing)return;
      composing=false;
      const field=panes.inbox.querySelector('#wx-q');
      if(field)field.value=q;
    }
    let preparation;
    function stopPreparation(){
      if(!preparation)return;
      clearTimeout(preparation.timer);
      preparation.request.abort();
      preparation=undefined;
    }
    function prepareSearch(field){
      stopPreparation();
      const owner=W.draftOwner?.();
      if(!owner || !W.live || !liveSearch() || composing || q.trim() || field.value ||
         !top.WarmthFluid?.policy?.preload || !top.__yuwenLocal?.prepareInbox)return;
      const job=preparation={request:new AbortController()};
      job.timer=setTimeout(async()=>{
        try{
          if(!liveSearch() || owner!==W.draftOwner?.() || field!==document.activeElement ||
             field.value || composing || !top.WarmthFluid?.policy?.preload)return;
          // Only consult the active roster. Do not rebuild names, signatures,
          // message excerpts or read flags on focus.
          const live=inst.__live;
          if(!live?.convOf)return;
          let rooms=Object.keys(live.convOf).filter(k=>{
            const c=live.convOf[k];
            return c?.id && c.type==='direct' && c.members?.length===1 &&
              c.members[0] && c.members[0]===live.charOf?.[k]?.id;
          }).map(k=>{
            const c=live.convOf[k],last=recentLine(inst.state?.threads?.[k]);
            return {id:c.id,actor:c.members[0],pinned:c.pinned,ts:last?last.ts:Number(c.lastMessageAt)||0};
          });
          if(!rooms.length)return;
          // Match convs(true) without changing hidden flags or retaining
          // threads. Even a single pinned room can shift every hint key.
          rooms.sort((a,b)=>b.ts-a.ts);
          if(window.WXM?.pinFirst)rooms=window.WXM.pinFirst(rooms);
          const pairs=rooms.slice(0,256).map(c=>[c.id,c.actor]);
          await top.__yuwenLocal.prepareInbox(pairs.slice(0,32),job.request.signal,pairs.slice(32));
        }catch{ /* Searches work without prefetch. */ }
        finally{ if(preparation===job)preparation=undefined; }
      },240);
    }
    function stopSearch(reset) {
      stopPreparation();
      clearTimeout(qT); qT=0;
      qRequest?.abort(); qRequest=null;
      if(qRes||panes.inbox.firstChild?.children[2]?.querySelector(':scope > p.wx-snote')){
        const body=panes.inbox.firstChild?.children[2];
        if(body) body.replaceChildren();
        delete lastSig.inbox;
      }
      qRes=null;
      if(reset){
        q=''; qOwner=undefined; composing=false;
        const input=panes.inbox.querySelector('#wx-q');
        if(input){
          input.value='';
          panes.inbox.querySelector('.wx-search .x').hidden=true;
        }
      }
    }
    function scheduleSearch(delay=0) {
      if((qOwner!==undefined && qOwner!==W.draftOwner?.()) || W.isCurrentProfile?.()===false)
        return stopSearch(true);
      if(!liveSearch()||composing)return;
      clearTimeout(qT); qT=0;
      if(!q.trim()){paint(true);return;}
      if(qRes?.q===q.trim())return;
      const submit=()=>{
        qT=0;
        if(!liveSearch()||composing||!q.trim()||qOwner!==W.draftOwner?.())return;
        const request=qRequest=new AbortController();
        qRes=search(q.trim(),request);
        paint(true);
      };
      if(delay){
        // Leave the search field and keyboard in place during composition.
        const body=panes.inbox.firstChild?.children[2];
        if(body && !body.querySelector('[role=status]')){
          const pending=document.createElement('p');
          pending.className='wx-snote';
          pending.setAttribute('role','status');
          pending.textContent=searchLabel('busy');
          body.replaceChildren(pending);
          delete lastSig.inbox;
        }
        qT=setTimeout(submit,delay);
      }else submit();
    }
    function resumeSearch() {
      if(!qRes && q.trim())scheduleSearch();
    }
    function currentQuery(res) {
      return res===qRes && res.request===qRequest && !res.request.signal.aborted &&
        liveSearch() && qOwner===W.draftOwner?.() && q.trim()===res.q;
    }
    function sameRoom(c) {
      if(!c)return false;
      const room=inst.__live?.convOf?.[c.key];
      return room?.id===c.id && room.type==='direct' && room.members?.length===1 &&
        room.members[0]===c.chId;
    }
    function rowGroup(group) {
      return {
        total:group.total,capped:group.capped,
        rows:group.hits.map(x=>({sid:x.id,from:x.sender==='user'?'me':'npc',
          text:String(x.text||''),ts:+x.createdAt||0}))
      };
    }
    async function groupedSearch(res,list,expand=false) {
      const signal=res.request.signal;
      const result=await W.api('/api/chat/previews',{signal,body:{
        v:2,kind:'',q:Array.from(res.q.slice(0,120)).slice(0,60).join(''),
        rooms:list.map(c=>[c.id,c.chId]),...(expand?{expand:true}:{})
      }});
      if(!currentQuery(res))return;
      if(result?.v!==2 || !Array.isArray(result.groups) || result.groups.length>list.length ||
         !Number.isSafeInteger(result.revision) || res.revision!==undefined && res.revision!==result.revision ||
         list.some(c=>!sameRoom(c)))throw Error('Inbox changed');
      res.revision=result.revision;
      const batch=new Map();
      for(const group of result.groups){
        const c=list[group.slot];
        if(!Number.isInteger(group.slot)||!c||batch.has(c.key)||!Array.isArray(group.hits)||
           !Number.isInteger(group.total)||group.total<1||group.total>50||
           group.hits.length!==Math.min(group.total,expand?50:3))throw Error('Invalid previews');
        batch.set(c.key,rowGroup(group));
      }
      for(const c of list){
        if(batch.has(c.key))res.hits.set(c.key,batch.get(c.key));
        else res.hits.delete(c.key);
      }
    }
    // Older local shells only understand per-conversation reads. Bound the
    // queue and stop it on the first navigation, including an IME change.
    async function legacySearch(res,list) {
      let cursor=0;
      const signal=res.request.signal;
      async function next(){
        while(!signal.aborted && cursor<list.length){
          const c=list[cursor++];
          const path='/api/conversations/'+encodeURIComponent(c.id)+'/search?q='+
            encodeURIComponent(res.q)+'&visibleOnly=1&indexed=0&preview=1';
          const rows=await W.api(path,{signal});
          if(!currentQuery(res)||!sameRoom(c))return;
          if(!Array.isArray(rows))throw Error('Search unavailable');
          if(rows.length)res.hits.set(c.key,rowGroup({total:rows.length,hits:rows}));
        }
      }
      await Promise.all([next(),next()]);
    }
    const byNewest=(a,b)=>b[1].rows[0].ts-a[1].rows[0].ts;
    function matchCount(entries) {
      const count=entries.reduce((n,[,g])=>n+g.total,0);
      return count+(entries.some(([,g])=>g.capped)?'+':'');
    }
    // The first matches may already be under a finger or have keyboard
    // focus. If later batches did not change this page, settle in place.
    // Otherwise let the ordinary render reconcile the new order or size.
    function settlePreview(res) {
      if(!res.grouped || !res.hits.size)return false;
      const box=panes.inbox.querySelector('.wx-sres[aria-busy=true]');
      const total=box?.querySelector('[data-wx-matches]'),loading=box?.querySelector('.wx-snote');
      if(!total || !loading)return false;
      const entries=[...res.hits].sort(byNewest);
      const more=res.people.length>res.limit || entries.length>res.limit;
      if(more!==!!box.querySelector('[data-wx=q-next]'))return false;
      const groups=box.querySelectorAll('.wx-sgrp');
      if(groups.length!==Math.min(entries.length,res.limit))return false;
      for(let i=0;i<entries.length;i++){
        const [key,group]=entries[i];
        if(group.loading || !sameRoom(res.rooms.get(key)))return false;
        if(i>=groups.length)continue;
        const hits=groups[i].querySelectorAll('[data-wx=q-open]');
        if(hits.length!==(group.expanded?group.rows.length:Math.min(group.rows.length,3)))return false;
        for(let j=0;j<hits.length;j++){
          if(hits[j].dataset.k!==key || hits[j].dataset.sid!==group.rows[j].sid)return false;
        }
      }
      total.textContent=matchCount(entries);
      box.setAttribute('aria-busy','false');
      loading.remove();
      delete lastSig.inbox;
      return true;
    }
    async function findMessages(res,list) {
      try{
        let shown=false;
        if(res.grouped){
          for(let i=0;i<list.length;i+=32){
            await groupedSearch(res,list.slice(i,i+32));
            if(!currentQuery(res))return;
            if(!shown && res.hits.size && i+32<list.length) {
              paint(false);
              shown=true;
            }
          }
        }else await legacySearch(res,list);
        if(!currentQuery(res))return;
        res.busy=false;
        if(!shown || !settlePreview(res))paint(true);
        requestAnimationFrame(()=>{
          if(currentQuery(res))try { top.WarmthFluid?.note?.('search-inbox',performance.now()-res.started); } catch {}
        });
      }catch{
        if(!currentQuery(res))return;
        res.error=true;res.busy=false;res.hits.clear();
        res.request.abort();
        paint(true);
      }
    }
    function expandSearch(key) {
      const res=qRes, group=res?.hits.get(key), c=res?.rooms.get(key);
      if(!group || !c || !currentQuery(res) || group.loading || !sameRoom(c))return;
      if(!res.grouped || group.rows.length>=group.total){
        group.expanded=true;paint(true);return;
      }
      group.loading=true;
      paint(true);
      groupedSearch(res,[c],true).then(()=>{
        if(!currentQuery(res))return;
        const next=res.hits.get(key);
        if(next)next.expanded=true;
        paint(true);
      },()=>{
        if(currentQuery(res)){stopSearch();scheduleSearch();}
      });
    }
    function search(qq,request) {
      const notice=window.WarmthSearch?.limitNotice?.(qq);
      if(notice)return {q:qq,request,notice};
      const lq=lc(qq), list=convs(true), L=inst.__live || {};
      const res={q:qq,request,started:performance.now(),limit:24,people:[],hits:new Map(),rooms:new Map(),busy:!!W.live};
      try { res.grouped=top.__yuwenLocal?.inboxPreviews===1; } catch { /* standalone */ }
      const Q=window.YWQuick, entries=Q&&Q.chars();
      for(const c of list){
        const ch=L.charOf?.[c.key]||{},d=ch.data||{};
        const core=Array.isArray(d.tags?.core)?d.tags.core.join(' '):'';
        let why=[c.sig,d.occupation,d.tagline,core,d.district].find(x=>x && lc(x).includes(lq));
        if(!why && Q && c.chId){
          const fields=Q.haystack(c.chId,ch.name,entries[c.chId]||{});
          if(lc(fields).includes(lq))why=fields.split('\n').find(x=>lc(x).includes(lq)) || c.sig || ch.name;
        }
        if(lc(c.name).includes(lq)||why)res.people.push({key:c.key,why:lc(c.name).includes(lq)?'':why});
        // Do not merge rendered rows with a protected live query. A row
        // already on screen might have just been hidden or retracted.
        res.rooms.set(c.key,{key:c.key,id:c.id,chId:c.chId});
        if(!W.live){
          const rows=[];
          for(const m of c.threads){
            if(m.from==='sys'||m.recalled||m.hidden)continue;
            const text=msgText(m);
            if(lc(text).includes(lq))rows.push({sid:m.sid,from:m.from,text,ts:m.ts});
          }
          if(rows.length)res.hits.set(c.key,{total:rows.length,rows:rows.sort((a,b)=>b.ts-a.ts)});
        }
      }
      if(W.live){
        // Only a visible query needs invalidation. Changes to the roster
        // and completed message edits may revoke a previously shown hit.
        const changed=()=>{
          if(!currentQuery(res))return;
          stopSearch();
          scheduleSearch(120);
        };
        const off=W.on?.(event=>{
          if(event?.type==='messages_removed' ||
              event?.type==='message_update' && (!event.generation||event.message?.meta?.recalled||event.message?.meta?.edited) ||
              event?.type==='refresh' && ['conversations','characters','all'].includes(event.scope)){
            changed();
          }
        });
        if(off)request.signal.addEventListener('abort',off,{once:true});
        Promise.resolve().then(()=>{
          if(!currentQuery(res))return;
          if(res.grouped)top.__yuwenLocal?.watchInbox?.(request.signal,changed);
          findMessages(res,[...res.rooms.values()].filter(sameRoom));
        });
      }
      return res;
    }
    function resultGroup(res,key,group,c) {
      const preview=group.expanded?'':' data-preview="'+Math.min(4,group.total)+'"';
      const rows=group.expanded?group.rows:group.rows.slice(0,3);
      let h='<div class="wx-sgrp wx-glass"'+preview+'><div class="wx-sgh">'+avatar(c.name,c.avatar)+'<b>'+esc(c.name)+
        '</b><small>'+searchLabel('matches',group.total+(group.capped?'+':''))+'</small></div>';
      for(const row of rows){
        const marker=window.WarmthSearch?.mark;
        const match=marker?marker(row.text,res.q,esc):hl(snippet(row.text,res.q),res.q);
        h+='<button type="button" class="wx-shit" data-wx="q-open" data-k="'+esc(key)+'" data-sid="'+esc(row.sid||'')+'">'+
          '<span class="who">'+(row.from==='me'?searchLabel('me'):esc(c.name))+'</span><span class="tx">'+match+
          '</span><small>'+esc(ago(row.ts))+'</small></button>';
      }
      if(group.total>3 && !group.expanded){
        const label=group.capped?searchLabel('latest'):searchLabel('entire',group.total);
        h+='<button type="button" class="wx-smore" data-wx="q-more" data-k="'+esc(key)+'"'+
          (group.loading?' disabled aria-busy="true">'+searchLabel('busy'):('>'+label))+'</button>';
      }else if(group.expanded)h+='<button type="button" class="wx-smore" data-wx="q-less" data-k="'+esc(key)+'">'+searchLabel('close')+'</button>';
      return h+'</div>';
    }
    function moreResults(button,keyboard) {
      const res=qRes;
      if(!res || !currentQuery(res))return;
      const start=res.limit,end=start+24;
      const box=button.closest('.wx-sres[aria-busy=false]');
      // No inserts into a reordered list. People, in-flight queries, and
      // standalone transcripts use their regular reconciliation.
      if(!res.grouped || res.busy || !box || res.people.length>start ||
          box.querySelectorAll('.wx-sgrp').length!==start){
        res.limit=end;paint(true);return;
      }
      const entries=[...res.hits].sort(byNewest);
      const list=new Map(convs(true).map(c=>[c.key,c]));
      if(entries.some(([key])=>!sameRoom(res.rooms.get(key)) ||
          list.get(key)?.id!==res.rooms.get(key)?.id)){
        stopSearch();scheduleSearch();return;
      }
      const template=document.createElement('template');
      template.innerHTML=entries.slice(start,end).map(([key,group])=>
        resultGroup(res,key,group,list.get(key))).join('');
      const nodes=[...template.content.children],first=nodes[0]?.querySelector('[data-wx=q-open]');
      if(!first)return;
      const scroll=panes.inbox.firstChild,position=scroll.scrollTop;
      res.limit=end;
      button.before(template.content);
      if(entries.length<=end)button.remove();
      for(const node of nodes)wear(node);
      delete lastSig.inbox;
      scroll.scrollTop=position;
      if(keyboard)first.focus({preventScroll:true});
      if(LQ)LQ.after('inbox',scroll);
    }
    function resultsHtml() {
      const res=qRes,list=new Map(convs(true).map(c=>[c.key,c]));
      const people=res.people.filter(p=>list.get(p.key)?.id===res.rooms.get(p.key)?.id);
      let h='<div class="wx-sres" aria-busy="'+res.busy+'">';
      if(people.length)h+='<div class="wx-sh">'+searchLabel('roles')+'<em>'+people.length+'</em></div><div class="wx-cur wx-glass"><div class="wx-rows">'+people.slice(0,res.limit).map(p=>{
        const c=list.get(p.key);
        return '<button type="button" class="wx-row" data-wx="open" data-k="'+esc(c.key)+'">'+avatar(c.name,c.avatar)+
          '<span class="tx"><b><span>'+hl(c.name,res.q)+'</span></b><small>'+
          (p.why?hl(snippet(p.why,res.q),res.q):esc(c.sig||''))+'</small></span></button>';
      }).join('')+'</div></div>';
      const entries=[...res.hits].filter(([key])=>list.get(key)?.id===res.rooms.get(key)?.id);
      entries.sort(byNewest);
      if(entries.length){
        h+='<div class="wx-sh">'+searchLabel('history')+'<em data-wx-matches>'+matchCount(entries)+'</em></div>';
        for(const [key,group] of entries.slice(0,res.limit))h+=resultGroup(res,key,group,list.get(key));
      }
      if(people.length>res.limit || entries.length>res.limit)
        h+='<button type="button" class="wx-smore" data-wx="q-next">'+searchLabel('more')+'</button>';
      if(res.error)h+='<button type="button" class="wx-smore" data-wx="q-retry">'+searchLabel('retry')+'</button>';
      else if(!people.length && !entries.length)h+='<div class="wx-cur wx-glass"><div class="wx-empty">'+
        (res.busy?searchLabel('busy'):esc(searchLabel('none')).replace('{q}',()=>'<bdi data-no-hans>'+esc(res.q)+'</bdi>'))+'</div></div>';
      else if(res.busy)h+='<p class="wx-snote" role="status">'+searchLabel('loading')+'</p>';
      return h+'</div>';
    }
    function openResult(key,sid){
      const res=qRes,c=res?.rooms.get(key);
      if(!c || !currentQuery(res) || !sameRoom(c) ||
          !res.hits.get(key)?.rows.some(row=>(row.sid||'')===sid))return;
      const ticket=++opening, owner=qOwner;
      inst.openChat(key);
      if(!sid)return;
      // Wait for the actual controls and thread, including a cold launch.
      // A new visit, a different room or a covered app revokes the jump.
      const active=()=>ticket===opening && foreground!==false && !document.hidden &&
        W.isCurrentProfile?.()!==false && W.draftOwner?.()===owner && sameRoom(c) &&
        inst.state.view==='chat' && inst.state.who===key;
      Promise.all([inst.__inboxControls?.(),inst.__threadReady?.(key)]).then(()=>{
        requestAnimationFrame(()=>{
          if(!active())return;
          if(inst.__xops?.jump)inst.__xops.jump(sid,{who:key,fromSearch:active});
          else W.toast(searchLabel('missing'));
        });
      },()=>{if(active()) W.toast(searchLabel('interrupted'));});
    }

    // ---------- 畫面 ----------
    var friends = null;
    function inboxConvs() { return friends ? friends.merge(convs()) : convs(); }
    function label(c) { return friends ? friends.label(c) : ''; }
    var filter = 'all', tab = 'inbox', statusEdit = false;
    function heroHtml(c) {
      var p = preview(c), img = okImg(c.avatar), local = W.portraitFill?.(img);
      return '<button type="button" class="wx-hero" data-wx="open" data-k="' + esc(c.key) + '" aria-label="打開和 ' + esc(c.name) + ' 的聊天">' +
        '<span class="bg' + (img ? '' : ' none') + '"' + (local ? ' style="background:' + local + '"' : img ? ' style="background-image:url(\'' + esc(img).replace(/'/g, '%27') + '\')"' : '') + '></span>' +
        (c.unread ? '<span class="n">' + c.unread + '</span>' : '') +
        '<span class="in"><span class="chip">當前</span><span><h2>' + svg(I.plane, true) + esc(c.name) + '</h2><p>' + esc(p.t) + '</p></span></span></button>';
    }
    function rowHtml(c) {
      var p = preview(c);
      return '<button type="button" class="wx-row" data-wx="open" data-k="' + esc(c.key) + '">' + avatar(c.name, c.avatar) +
        '<span class="tx"><b><span>' + esc(c.name) + label(c) + '</span><small>' + esc(ago(c.ts)) + '</small></b><small' + (p.ty ? ' class="ty"' : '') + '>' + esc(p.t) + '</small></span>' +
        (c.unread ? '<span class="wx-badge">' + c.unread + '</span>' : '') + '</button>';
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
        return '<div class="wx-music wx-glass"><div class="r1"><span class="t"><b>還沒有播放的歌曲</b><small>' + (m.configured ? '網易雲播放器已連接' : '連上網易雲，和 TA 一起聽') + '</small></span><button type="button" class="open" data-wx="m-open">' + (m.configured ? '打開播放器' : '設定') + '</button></div>' + waveHtml('warmth', 0, false) + '</div>';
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
        '<button type="button" class="wx-me" data-wx="tab" data-t="me">' + avatar(me.name, me.av) + '<span style="min-width:0"><b>' + esc(me.name) + '</b>' + (me.status ? '<small>' + esc(me.status) + '</small>' : '') + '</span></button>' +
        '<button type="button" class="wx-ib wx-glass" data-wx="themes" aria-label="聊天主題（消息、聊天室、朋友圈）">' + svg(I.brush) + '</button></div>';
    }
    function quickHtml() {
      return '<div class="wx-quick wx-glass"><span>快捷</span>' +
        '<button type="button" data-wx="go" data-p="Moments" aria-label="朋友圈">' + svg(I.moments) + '</button>' +
        '<button type="button" data-wx="readall" aria-label="將列表中的角色私聊標為已讀">' + svg(I.check) + '</button>' +
        '<button type="button" data-wx="stickers" aria-label="表情">' + svg(I.smile) + '</button>' +
        '<button type="button" data-wx="quick" aria-label="快捷面板">' + svg(I.bolt) + '</button></div>';
    }
    function inboxHtml() {
      if(qRes?.notice)return '<div class="wx-sres"><div class="wx-empty" role="status">'+esc(qRes.notice)+'</div></div>';
      if (qRes) {
        const found = inboxConvs().filter(c=>(c.remote || c.isGroup) && (c.name+' '+c.sig).toLowerCase().includes(qRes.q.toLowerCase()));
        return (found.length ? '<div class="wx-cur wx-glass">'+found.map(rowHtml).join('')+'</div>' : '') + resultsHtml();
      }
      if (canon()) return CS.inbox();
      if (LQ && LQ.on()) return LQ.inbox();
      if (themeId()) return themedHtml();
      var list = inboxConvs(), unread = list.filter(function (c) { return c.unread; });
      var h = friends ? friends.controls(filter) : '';
      if (!list.length) return h + '<div class="wx-cur wx-glass"><div class="wx-empty">還沒有對話。到「角色」分頁認識一位，或自己建立一位，TA 的聊天就會出現在這裡。<br><button type="button" class="wx-empty-go" data-wx="lib">去找角色</button></div></div>';
      var shown = friends ? friends.select(list,filter) : filter === 'unread' ? unread : list;
      h += '<div class="wx-cur wx-glass">';
      if (filter === 'recent') {
        h += heroHtml(list[0]) + '<div class="wx-rows">' + list.slice(1, 4).map(rowHtml).join('') + '</div>';
      } else {
        h += '<div class="wx-rows">' + (shown.length ? (friends ? friends.rows(shown,rowHtml) : shown.map(rowHtml).join('')) : '<div class="wx-empty">' + (filter === 'unread' ? '都看過了' : '還沒有對話') + '</div>') + '</div>';
      }
      h += '</div>';
      var stack = list.slice(0, 3).map(function (c) { return avatar(c.name, c.avatar); }).join('');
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
      return '<button type="button" class="wxt-row wx-glass" data-wx="open" data-k="' + esc(c.key) + '">' + avatar(c.name, c.avatar) +
        '<span class="tx"><b><span>' + esc(c.name) + label(c) + '</span><small>' + esc(ago(c.ts)) + '</small></b><small' + (p.ty ? ' class="ty"' : '') + '>' + esc(p.t) + '</small></span>' +
        (c.unread ? '<span class="wx-badge">' + c.unread + '</span>' : '') + '</button>';
    }
    function themedHtml() {
      var t = X.get(themeId()), c0 = X.current(), list = inboxConvs(), unread = list.filter(function (c) { return c.unread; });
      var t0 = new Date(); t0.setHours(0, 0, 0, 0);
      var today = list.filter(function (c) { return c.ts >= t0.getTime(); });
      var art = c0.hdr ? "url('" + c0.hdr.replace(/'/g, '%27') + "')" : X.art(t.id);
      var h = '<button type="button" class="wxt-hero" data-wx="themes" aria-label="聊天主題：' + esc(t.n) + '，點一下換主題" style="background-image:' + esc(art) + '"><span class="ttl">' + esc(t.title) + '</span><span class="nm">' + esc(t.n) + '</span></button>';
      h += weekHtml(list) + (friends ? friends.controls(filter) : '');
      if (!list.length) return h + '<div class="wx-cur wx-glass"><div class="wx-empty">還沒有對話。到「角色」分頁認識一位，或自己建立一位，TA 的聊天就會出現在這裡。<br><button type="button" class="wx-empty-go" data-wx="lib">去找角色</button></div></div>' + musicHtml() + quickHtml();
      var top = list[0], p0 = preview(top);
      h += '<button type="button" class="wxt-pin wx-glass" data-wx="open" data-k="' + esc(top.key) + '" aria-label="最近：' + esc(top.name) + '">' + avatar(top.name, top.avatar) +
        '<span class="tx"><b>' + esc(top.name) + label(top) + '</b><small' + (p0.ty ? ' class="ty"' : '') + '>' + esc(p0.t) + '</small></span>' +
        (top.unread ? '<span class="wx-badge">' + top.unread + '</span>' : '<span class="more" aria-hidden="true">···</span>') + '</button>';
      var pills = list.slice(1, 8);
      if (pills.length) h += '<div class="wxt-pills ns" aria-label="最近聊過">' + pills.map(function (c) { return '<button type="button" class="wxt-pill wx-glass" data-wx="open" data-k="' + esc(c.key) + '">' + avatar(c.name, c.avatar) + '<b>' + esc(c.name) + '</b>' + (c.unread ? '<i class="dot" aria-label="有未讀"></i>' : '') + '</button>'; }).join('') + '</div>';
      var TABS = [['chat', 'Chat', '全部', list.length], ['unread', 'Unread', '未讀', unread.reduce(function (a, c) { return a + c.unread; }, 0)], ['today', 'Today', '今天', today.length]];
      h += '<div class="wxt-tabs" role="tablist" aria-label="篩選">' + TABS.map(function (x) { return '<button type="button" role="tab" data-wx="wt-tab" data-f="' + x[0] + '" aria-selected="' + (wtab === x[0]) + '">' + x[2] + (x[3] ? '<em>' + x[3] + '</em>' : '') + '</button>'; }).join('') + '</div>';
      var shown = wtab === 'unread' ? unread : wtab === 'today' ? today : list;
      if (friends) shown = friends.select(shown,filter);
      h += '<div class="wxt-grp"><button type="button" class="wxt-stack" data-wx="tab" data-t="contacts" aria-label="通訊錄：' + list.length + ' 位角色">' + list.slice(0, 4).map(function (c) { return avatar(c.name, c.avatar); }).join('') + '</button><button type="button" class="wxt-add wx-glass" data-wx="tab" data-t="contacts" aria-label="通訊錄">' + svg('M12 5v14M5 12h14') + '</button><span class="n">' + list.length + ' 位</span><button type="button" class="wxt-groups wx-glass" data-wx="groups" aria-label="群聊：多位角色一起聊">' + svg('M8.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19c.6-3 2.6-4.6 5-4.6s4.4 1.6 5 4.6M16 11.2a2.6 2.6 0 1 0-.9-5M17 14.6c2 .3 3.3 1.8 3.7 4.4') + '<b>群聊</b></button></div>';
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
      sheet.inert = false;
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
    var LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ#'.split('');
    function contactsHtml() {
      var list = convs(true), now = new Date(), start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime(), today = 0;
      list.forEach(function (c) { c.threads.forEach(function (m) { if (m.ts >= start && m.from !== 'sys') today++; }); });
      list = list.filter(function (c) { return !c.room; });   // 通訊錄是一位一格；同一位的話題頻道不另外算一個人
      var groups = {};
      list.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'zh-Hant'); }).forEach(function (c) { var L = initial(c.name); (groups[L] = groups[L] || []).push(c); });
      var h = '<div class="wx-top"><button type="button" class="wx-ib wx-glass" data-wx="home" aria-label="回主畫面">' + svg(I.back) + '</button><span class="wx-title">通訊錄</span><span class="wx-ib" aria-hidden="true"></span></div>';
      var d = (now.getMonth() + 1) + ' 月 ' + now.getDate() + ' 日 星期' + '日一二三四五六'.charAt(now.getDay());
      h += '<div class="wx-cur wx-glass wx-newc"><div class="wx-rows">' + linkRow() + '</div></div>';   // 聯機好友（真人朋友，os/Link.html）
      h += '<button type="button" class="wx-today" data-wx="tab" data-t="inbox"><span class="bg"></span><span class="in"><b>今天</b><span><small>' + esc(d) + '</small><br><small>和 TA 們聊了 ' + today + ' 則</small></span></span></button>';
      h += '<div class="wx-tiles">' +
        tile('角色', list.length, 'radial-gradient(80% 90% at 30% 20%,#d9d9d9,#555 60%,#1a1a1a)', 'tab', 'contacts') +
        tile('朋友圈', '', 'linear-gradient(160deg,#bbb,#333 70%)', 'go', 'Moments') +
        tile('信箱', '', 'radial-gradient(90% 90% at 70% 10%,#e6e6e6,#444 65%)', 'go', 'Letters') +
        tile('相簿', '', 'linear-gradient(200deg,#cfcfcf,#2b2b2b)', 'go', 'Photos') + '</div>';
      h += '<div class="wx-cur wx-glass wx-newc"><div class="wx-rows">' + drow('新增角色', '快速創建・詳細創建・匯入角色卡', 'go', 'Create.html', I.addc) + '</div></div>';
      LETTERS.forEach(function (L) {
        if (!groups[L]) return;
        h += '<div class="wx-cgrp" data-letter="' + L + '"><h3>' + L + '</h3><div class="list wx-glass">' + groups[L].map(function (c) {
          return '<button type="button" class="wx-row" data-wx="open" data-k="' + esc(c.key) + '">' + avatar(c.name, c.avatar) + '<span class="tx"><b><span>' + esc(c.name) + '</span></b><small data-sig>' + esc(c.sig || '在新霓市') + '</small></span></button>';
        }).join('') + '</div></div>';
      });
      if (!list.length) h += '<div class="wx-cur wx-glass"><div class="wx-empty">還沒有角色。</div></div>';
      return h;
    }
    function tile(label, n, g, act, p) { return '<button type="button" class="wx-tile" style="--g:' + g + '" data-wx="' + act + '" data-' + (act === 'go' ? 'p' : 't') + '="' + p + '"><b>' + label + '</b>' + (n !== '' ? '<i>' + n + '</i>' : '') + '</button>'; }
    function scrubHtml(groupsPresent) {
      return '<div class="wx-scrub" data-wx-scrub role="slider" aria-label="依首字跳到聯絡人" aria-valuetext="" tabindex="0">' + LETTERS.map(function (L) { return '<span' + (groupsPresent[L] ? ' class="has"' : '') + '>' + L + '</span>'; }).join('') + '</div><div class="wx-bubble" aria-hidden="true"></div>';
    }
    function discoverHtml() {
      var list = convs(), stack = list.slice(0, 3).map(function (c) { return avatar(c.name, c.avatar); }).join('');
      var h = '<div class="wx-top"><button type="button" class="wx-ib wx-glass" data-wx="home" aria-label="回主畫面">' + svg(I.back) + '</button><span class="wx-title">發現</span><span class="wx-ib" aria-hidden="true"></span></div>';
      h += '<div class="wx-cur wx-glass"><button type="button" class="wx-hero" data-wx="go" data-p="Moments" style="height:128px"><span class="bg none"></span><span class="in"><span></span><span><h2>' + svg(I.moments) + '朋友圈</h2><p>看看 TA 們今天在做什麼</p></span></span></button>' +
        '<div class="wx-rows">' +
        linkRow() + drow('ANGEL TALK', '論壇與匿名樹洞', 'go', 'Forum', I.star) + drow('心情日曆', '每天的心情與日常', 'go', 'Mood', I.sun) + drow('一起聽', '網易雲播放器', 'm-open', '', I.music) +
        drow('新霓市', '城市、工作與居民', 'go', 'NeonCity', I.city) + drow('次元小窩', '自介卡、谷子、同好、OC', 'go', 'Anima.html', I.home) + (function () { var v = false; try { v = (JSON.parse(localStorage.getItem('abyss.settings') || '{}') || {}).theme === 'vapor'; } catch (e) { v = false; } return v ? drow('蒸汽夢境', '薰衣草蒸汽波開場與動態桌面', 'go', 'Abyss.html', I.moon) : drow('深藍夢境', '月光湖面開場與動態桌面', 'go', 'Abyss.html', I.moon); })() +
        '</div></div>';
      if (stack) h += '<div class="wx-sec">' + svg(I.people) + '最近聊過<em></em></div><div class="wx-groups wx-glass"><button type="button" class="wx-grp" data-wx="tab" data-t="contacts"><span class="gi">' + svg(I.people) + '</span><b>通訊錄</b><span class="stack">' + stack + '</span></button></div>';
      return h;
    }
    // 「聯機好友」的入口（通訊錄最上面、發現）：沒讀的訊息＋新的好友申請的數字，是聯機那一頁上次存下來的（localStorage warmth.link.badge），這裡不另外連線
    function linkRow() {
      var n = 0;
      try { var lb = JSON.parse(localStorage.getItem('warmth.link.badge') || 'null'); if (lb && lb.u === me.id && Date.now() - lb.at < 6048e5) n = (Number(lb.unread) || 0) + (Number(lb.requests) || 0); } catch (e) { n = 0; }
      return drow('WARMTH SOCIAL', '好友中心、特別關注與分組', 'go', 'Social.html', I.star) +
        '<button type="button" class="wx-row" data-wx="go" data-p="Link.html" aria-label="聯機好友' + (n ? '，' + n + ' 則新的' : '') + '"><span class="av sm" style="border-radius:12px">' + svg(I.people) + '</span><span class="tx"><b><span>聯機好友</span></b><small>用好友碼加真人朋友，一起聊天</small></span>' + (n ? '<span class="wx-badge">' + (n > 99 ? '99+' : n) + '</span>' : '') + svg(I.chev) + '</button>';
    }
    function drow(n, s, act, p, d) {
      return '<button type="button" class="wx-row" data-wx="' + act + '"' + (p ? ' data-p="' + p + '"' : '') + '><span class="av sm" style="border-radius:12px">' + svg(d) + '</span><span class="tx"><b><span>' + n + '</span></b><small>' + s + '</small></span>' + svg(I.chev) + '</button>';
    }
    function meHtml() {
      var h = '<div class="wx-top"><button type="button" class="wx-ib wx-glass" data-wx="home" aria-label="回主畫面">' + svg(I.back) + '</button><span style="flex:1"></span><button type="button" class="wx-ib wx-glass" data-wx="quick" aria-label="快捷面板">' + svg(I.bolt) + '</button></div>';
      h += '<div class="wx-prof">' + avatar(me.name, me.av, 'md') + '<div class="nm">' + esc(me.name) + '</div><div class="id">' + esc(shortId()) + '</div>' +
        (statusEdit
          ? '<div class="wx-stin"><input id="wx-st" maxlength="24" value="' + esc(me.status) + '" placeholder="現在的狀態，例如：在讀書" aria-label="狀態"><button type="button" data-wx="st-save">' + (me.status ? '儲存' : '完成') + '</button></div>'
          : '<button type="button" class="wx-stat" data-wx="st-edit">' + (me.status ? esc(me.status) : '＋ 狀態') + '</button>') +
        '<div class="wx-seg"><button type="button" data-wx="go" data-p="Pay">錢包</button><button type="button" data-wx="go" data-p="Wallet" data-center="1">充值中心</button><button type="button" data-wx="go" data-p="Photos">相簿</button><button type="button" data-wx="go" data-p="Moments">朋友圈</button></div>' +
        '<div class="wx-more"><h3>更多</h3><div class="list">' +
          li('快捷中心', 'yq-hub', '') + li('新增角色', 'go', 'Create.html') + li('表情', 'stickers', '') + li('聊天室外觀', 'look', '') + li('個人資料', 'go', 'Settings.dc.html#profile') + li('介面工作室', 'go', 'Studio') + li('頭像框工坊', 'go', 'Frames.html') + li('我的', 'go', 'Settings') +
        '</div></div></div>';
      return h;
    }
    // 帳號 ID 很長（UUID），只顯示前 8 碼
    function shortId() { var id = String(me.id || '').replace(/^u_/, ''); return id ? 'ID ' + id.slice(0, 8).toUpperCase() : ''; }
    function li(n, act, p) { return '<button type="button" class="wx-li" data-wx="' + act + '"' + (p ? ' data-p="' + p + '"' : '') + '>' + n + '<small>' + svg(I.chev) + '</small></button>'; }
    function sheetHtml() {
      var g = function (act, p, d, label) { return '<button type="button" data-wx="' + act + '"' + (p ? ' data-p="' + p + '"' : '') + '>' + svg(d) + label + '</button>'; };
      return '<div class="card" role="dialog" aria-modal="true" aria-label="快捷面板"><div class="hd">' + avatar(me.name, me.av, 'md') + '<span><b>' + esc(me.name) + '</b>' + ((me.status || shortId()) ? '<small>' + esc(me.status || shortId()) + '</small>' : '') + '</span></div><div class="wx-grid">' +
        g('yq-hub', '', I.bolt, '快捷中心') + g('go', 'Create.html', I.addc, '新增角色') +
        g('angel-compose', '', 'M13.5 21H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h7M16.8 3.2a2.8 2.8 0 0 1 4 4L12 16l-5 1 1-5zM15 5l4 4', esc(window.WCS?.t('angelCompose') || '發動態')) +
        g('go', 'Moments', I.moments, '朋友圈') + g('readall', '', I.check, '一鍵已讀') + g('stickers', '', I.smile, '表情') + g('look', '', I.brush, '聊天室外觀') +
        g('go', 'Pay', I.wallet, '錢包') + g('go', 'Wallet', I.wallet, '充值中心') + g('go', 'Letters', I.mail, '信箱') + g('go', 'Settings', I.gear, '我的') + '</div></div>';
    }

    // ---------- 掛上去 ----------
    var css = document.createElement('style');
    css.textContent = '.wx-on > .wos-chatnav:not(.wx-nav), .wx-on > .wos-pane:not(.wx-pane){visibility:hidden!important;pointer-events:none!important}';
    document.head.appendChild(css);
    layer.classList.add('wx-on');
    // ---------- 動效（我的 → 外觀與主題 → 動效與靈動島 → 聊天動效與開場；系統「減少動態」時不播） ----------
    var MOVE = (!W.fxFlag || W.fxFlag('chatfx')) && !(function () { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || localStorage.getItem('warmth.lowpower') === '1'; } catch (e) { return false; } })();
    if (MOVE) layer.classList.add('wx-fx');
    // 一頁的內容由上往下依序浮現
    function enter(k) {
      if (k === 'hub') return;   // 角色分頁是 iframe，自己有進場動畫
      if (LQ && LQ.on()) { LQ.fold(panes[k]); return; }
      if (!MOVE) return;
      var sc = panes[k].firstChild, kids = sc.querySelector('.wx-ibody') ? [sc.children[0], sc.children[1]].concat(Array.prototype.slice.call(sc.children[2].children)) : sc.children, n = Math.min(kids.length, 12);
      for (var i = 0; i < n; i++) kids[i].style.setProperty('--i', i);
      // A fresh list has no animation to restart. Only a rapid return to
      // the same view needs a synchronous flush before replaying it.
      if (sc.classList.contains('wx-enter')) {
        sc.classList.remove('wx-enter');
        void sc.offsetWidth;
      }
      sc.classList.add('wx-enter');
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
    var panes = { inbox: mkPane('inbox', '消息'), hub: mkPane('hub', '角色'), contacts: mkPane('contacts', '通訊錄'), discover: mkPane('discover', '發現'), me: mkPane('me', '我') };
    var sheet = document.createElement('div');
    sheet.className = 'wx-sheet';
    layer.insertBefore(sheet, onav);
    var nav = document.createElement('nav');
    nav.className = 'gls wos-chatnav wx wx-nav';
    nav.setAttribute('aria-label', '聊天分頁');
    nav.style.cssText = 'position:absolute;left:16px;right:16px;bottom:20px;height:70px;padding:6px;box-sizing:border-box;border-radius:30px;display:grid;gap:4px;z-index:6';
    // 「角色」＝角色搜尋（adapters.js 的 W.hubTab）：放在消息右邊
    var TABS = [['inbox', '消息', I.chat], ['hub', '角色', I.hub], ['contacts', '通訊錄', I.people], ['discover', '發現', I.compass], ['me', '我', I.me]];
    nav.innerHTML = TABS.map(function (t) { return '<button type="button" data-wx-tab="' + t[0] + '" aria-label="' + t[1] + '">' + svg(t[2]) + '<span>' + t[1] + '</span></button>'; }).join('');
    layer.appendChild(nav);
    // 右下角的「＋」：直接新增角色（消息、通訊錄兩頁顯示；進聊天室時跟底欄一起收起）
    var fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'wx wx-fab';
    fab.setAttribute('data-wx', 'go');
    fab.setAttribute('data-p', 'Create.html');
    fab.setAttribute('aria-label', '新增角色');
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
        var qi0 = panes.inbox.querySelector('#wx-q'); if (qi0) qi0.placeholder = CS.t(CS.style().line || CS.style().menu ? 'find' : 'search');
        try { localStorage.setItem('warmth.wx.tone', document.documentElement.classList.contains('wk-night') ? 'dk' : 'lt'); } catch (e) { /* 略過 */ }
        return;
      }
      var qi1 = panes.inbox.querySelector('#wx-q'); if (qi1 && qi1.placeholder !== searchLabel('field')) qi1.placeholder = searchLabel('field');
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
      sc.innerHTML = '<div class="wx-ihead"></div><div class="wx-sbox"><label class="wx-search">' + svg('M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20') +
        '<span class="sr">'+searchLabel('field')+'</span><input id="wx-q" type="search" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder="'+searchLabel('field')+'"><button type="button" class="x" data-wx="q-clear" aria-label="'+searchLabel('clear')+'" hidden>' + svg('M6 6l12 12M18 6L6 18') + '</button></label><button type="button" class="cs-scan" data-wx="friends" data-f="code" aria-label="掃描好友碼">' + svg('M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16') + '</button></div><div class="wx-ibody"></div>';
      var inp = sc.querySelector('#wx-q');
      try { if (CS && canon()) inp.placeholder = CS.t(CS.style().line || CS.style().menu ? 'find' : 'search'); } catch (e) { /* 略過 */ }   // 第一次 tone() 跑的時候搜尋列還沒建好，這裡補上目前語言的提示字
      function onQ(immediate=false) {
        const next=inp.value;
        if(qOwner!==undefined && qOwner!==W.draftOwner?.())return stopSearch(true);
        sc.querySelector('.wx-search .x').hidden=!next;
        if(qRes && !qRes.error && qRes.q===next.trim()){q=next;return;}
        stopSearch();
        q=next; qOwner=W.draftOwner?.();
        if(!composing)scheduleSearch(immediate?0:120);
      }
      inp.addEventListener('focus',()=>{
        try{
          if(liveSearch() && top.__yuwenLocal?.inboxPreviews===1 && top.WarmthFluid?.policy?.preload)
            top.WarmthSearch?.catalog?.().catch(()=>{});
          prepareSearch(inp);
        }catch{ /* An ordinary submit still reports an unavailable catalog. */ }
      });
      inp.addEventListener('compositionstart',()=>{composing=true;stopSearch();});
      inp.addEventListener('compositionend',()=>{if(composing){composing=false;onQ();}});
      inp.addEventListener('blur',()=>{
        stopPreparation();
        if(!composing)return;
        cancelComposition();
        resumeSearch();
      });
      inp.addEventListener('input',e=>{if(!composing&&!e.isComposing)onQ();});
      inp.addEventListener('keydown',e=>{
        if(composing||e.isComposing||e.keyCode===229)return;
        if(e.key==='Escape'&&inp.value){e.stopPropagation();inp.value='';onQ(true);}
        else if(e.key==='Enter'){e.preventDefault();onQ(true);}
      });
      return sc;
    }
    function render(k, force) {
      if (k === 'hub') return;   // 角色分頁的內容是角色搜尋（iframe），不在這裡畫
      var el = panes[k].firstChild, html;
      if (k === 'inbox') {
        var sc = buildInbox(), head = sc.children[0], body = sc.children[2], hh = headHtml(), bh = inboxHtml();
        // Filter taps, IME commits and list updates often leave the header
        // identical. Keep its buttons, focus and listeners across these paints.
        if (lastSig.ih !== hh) {
          lastSig.ih = hh;
          head.innerHTML = hh;
          W.chatAngel?.(head);
          wear(head);
        }
        // A virtualized inbox can update its slots even when the shell
        // markup is identical. Check for capture before either draw path.
        if (window.WXM?.kit?.holdPaint?.(body, lastSig.inbox !== bh)) return;
        if (!force && lastSig.inbox === bh) { friends?.draw(true); return; }
        lastSig.inbox = bh;
        var fa0 = document.activeElement, fs0 = '';
        // Restore focus by exact attribute equality. IDs and names may
        // contain quotes, backslashes or emoji and are never CSS selectors.
        const focusAttrs=['data-wx','data-k','data-f','data-p','data-t','data-sid'];
        if (fa0 && body.contains(fa0) && fa0.hasAttribute('data-wx'))
          fs0=focusAttrs.map(key=>fa0.getAttribute(key));
        const parent=fa0?.parentElement, added=friends?.patch?.(body,bh,force);
        if (!added) body.innerHTML = bh;
        friends?.draw(true);
        if(fs0 && document.activeElement!==fa0){
          const area=parent && body.contains(parent) ? parent : body;
          const match=[...area.querySelectorAll('[data-wx]')].find(btn=>
            focusAttrs.every((key,i)=>btn.getAttribute(key)===fs0[i]));
          match?.focus({preventScroll:true});
        }
        if(added)added.forEach(wear);
        else wear(body);
        if (LQ) LQ.after(k, el);
        return;
      }
      if (k === 'contacts') {
        html = canon() ? CS.pane(k) : contactsHtml();
        var present = {}, cl = convs(true); cl.forEach(function (c) { present[initial(c.name)] = 1; });
        panes.contacts.classList.toggle('cs-many', cl.length > 10);
        html += '';
        if (!panes.contacts.querySelector('.wx-scrub')) panes.contacts.insertAdjacentHTML('beforeend', scrubHtml(present));
        else Array.prototype.forEach.call(panes.contacts.querySelectorAll('.wx-scrub span'), function (s) { s.classList.toggle('has', !!present[s.textContent]); });
      }
      else if (canon()) html = CS.pane(k);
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
      if (statusEdit) { var inp = el.querySelector('#wx-st'); if (inp && document.activeElement !== inp) inp.focus(); }
      wear(el);
      if (LQ) LQ.after(k, el);
    }
    function paint(force) {
      if(foreground===false || inst.state?.view==='chat'){
        forceList=forceList||force;
        staleList=true;
        return;
      }
      // Share a single projection only within this synchronous paint.
      // A caller may order its own copy of the rows. Release the arrays
      // immediately, including on error or a nested paint.
      var previous=paintLists;
      paintLists=Object.create(null);
      staleList=false;
      force=force||forceList;
      forceList=false;
      try{
        render(tab,force);
        if(tab==='inbox')window.WXM?.kit?.syncRows?.();
        badge();
        if(CS)CS.navBuild(tab);
      }finally{paintLists=previous;}
    }
    function badge() {
      var n = convs().reduce(function (a, c) { return a + c.unread; }, 0) + (friends?.count() || 0), b = nav.querySelector('[data-wx-tab="inbox"]'), bd = b.querySelector('.bd');
      if (n && !bd) { bd = document.createElement('span'); bd.className = 'bd'; b.appendChild(bd); }
      if (bd) { if (n) bd.textContent = n > 99 ? '99+' : String(n); else bd.remove(); }
    }
    var ORDER = ['inbox', 'hub', 'contacts', 'discover', 'me'], liq = null;
    function setTab(k) {
      var from = ORDER.indexOf(tab), to = ORDER.indexOf(k);
      if (MOVE && from >= 0 && to >= 0 && from !== to) {
        var dir = to > from ? 1 : -1;
        panes[k].style.setProperty('--wx-from', (dir * 28) + 'px');
        panes[tab].style.setProperty('--wx-from', (-dir * 28) + 'px');
      }
      var changed = k !== tab;
      if(changed && tab==='inbox'){window.WXM?.kit?.cancelSwipe?.();cancelComposition();stopSearch();}
      tab = k;
      if(changed && tab==='inbox')resumeSearch();
      if (liq) liq.set(to < 0 ? 0 : to);
      Array.prototype.forEach.call(nav.querySelectorAll('[data-wx-tab]'), function (b) { var on = b.getAttribute('data-wx-tab') === k; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
      if (k === 'hub' && W.hubTab) W.hubTab(panes.hub, { close: function () { setTab('inbox'); } });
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
    if (W.hubBack) W.hubBack(function () { return tab; }, function () { return panes.hub; }, function () { setTab('inbox'); });

    // 動作
    // Leave a closed panel alone. Re-parsing its contents for each inbox tap
    // also used to detach the element that should receive focus on return.
    let quickOrigin;
    function openSheet(on, trigger) {
      if (!on) {
        if (!sheet.classList.contains('on')) return;
        sheet.classList.remove('on');
        sheet.inert = true;
        if (quickOrigin) {
          const origin = quickOrigin.isConnected ? quickOrigin : panes[tab]?.querySelector('[data-wx="quick"]');
          quickOrigin = null;
          if (origin) {
            origin.setAttribute('aria-expanded', 'false');
            origin.focus({ preventScroll: true });
          }
        }
        return;
      }
      quickOrigin = trigger;
      trigger?.setAttribute('aria-expanded', 'true');
      sheet.inert = false;
      sheet.innerHTML = sheetHtml();
      sheet.classList.add('on');
      wear(sheet);
      sheet.querySelector('button')?.focus({ preventScroll: true });
    }
    sheet.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab' || !sheet.classList.contains('on')) return;
      const actions = sheet.querySelectorAll('.wx-grid button:not(:disabled), .wx-grid a[href]');
      if (!actions.length) return;
      const first = actions[0], last = actions[actions.length - 1];
      if (e.shiftKey ? e.target === first : e.target === last) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus({ preventScroll: true });
      }
    });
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
      if (a === 'friends') { if (friends) friends.open(null,b.dataset.f); else W.go('Link.html'); return; }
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
      else if (a === 'q-open') openResult(b.dataset.k,b.dataset.sid);
      else if (a === 'q-more') expandSearch(b.dataset.k);
      else if (a === 'q-less') {
        const group=qRes?.hits.get(b.dataset.k);
        if(group){group.expanded=false;paint(true);}
      }
      else if (a === 'q-next') moreResults(b,e.detail===0);
      else if (a === 'q-retry') { stopSearch(); scheduleSearch(); }
      else if (a === 'q-clear') { cancelComposition(); var qi = panes.inbox.querySelector('#wx-q'); if (qi) { qi.value = ''; qi.dispatchEvent(new Event('input')); qi.focus(); } }
      else if (a === 'wt-tab') { wtab = b.getAttribute('data-f'); paint(true); }
      else if (a === 'groups') { W.go('Group.html', b); }
      else if (a === 'lib') setTab('hub');   // 沒有對話時的「去找角色」：切到角色分頁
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
      else if (a === 'go') { var gp = b.getAttribute('data-p'); if (gp === 'Wallet') { try { sessionStorage.setItem('warmth.store.center', '1'); } catch (er) { /* 略過 */ } } if ((gp === 'Moments' || gp === 'Wallet' || gp === 'Pay') && W.openNested) W.openNested(gp); else W.go(gp, b); }   // 朋友圈、錢包：在聊天裡面滑進來，不跳出 App（錢包 2026-12 起不在主畫面）
      else if (a === 'look') inst.setState({ sheet: '', lkOn: true, lkScope: 'all' });
      else if (a === 'stickers') inst.setState({ sheet: '', stkMgr: true });
      else if (a === 'quick') openSheet(!sheet.classList.contains('on'), b);
      else if (a === 'angel-compose' && W.isCurrentProfile()) {
        W.openNested('Angel', '#compose');
      }
      else if (a === 'yq-hub') { try { window.top.YWQuickHub.open('hub'); } catch (e2) { W.toast('快捷中心還在載入'); } }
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
      var inp = panes[tab].querySelector('#wx-st');
      me.status = inp ? inp.value.trim().slice(0, 24) : me.status;
      try { if (me.status) localStorage.setItem('warmth.wx.status', me.status); else localStorage.removeItem('warmth.wx.status'); } catch (e) {}
      statusEdit = false; paint(true);
    }
    // Only clear acknowledged entries. A callback can outlive its screen,
    // a newly delivered message or a second local "mark unread" action.
    const reading=new Set();
    function readHint(key,fallback) {
      const label=window.WCS?.t?.(key);
      W.toast(label && label!==key ? label : fallback);
    }
    function readMarker(key,conv) {
      const rows=inst.state.threads?.[key] || [];
      for(let i=rows.length-1;i>=0;i--)if(rows[i].sid)return rows[i].sid;
      return conv.latest?.id || null;
    }
    async function markRoomsRead(list,quiet=false) {
      const live=inst.__live, Q=window.YWQuick;
      const active=()=>live && live===inst.__live && W.isCurrentProfile?.()!==false;
      if(!active())return;
      const manual=Q?.local()?.un, targets=[];
      for(const c of list){
        if(!c.unread || c.remote || c.isGroup || reading.has(c.id))continue;
        const conv=live.convOf[c.key];
        if(!conv || conv.id!==c.id || live.charOf[c.key]?.id!==c.chId)continue;
        const row={id:c.id,actor:c.chId,last:readMarker(c.key,conv),unread:Number(inst.state.unread[c.key])||0};
        targets.push({row,key:c.key,conv,mark:manual?.[c.id]});
        reading.add(c.id);
      }
      if(!targets.length)return;
      const busy=()=>layer.querySelectorAll('[data-wx="readall"]').forEach(b=>b.setAttribute('aria-busy',String(!!reading.size)));
      let changed=false,storageError=false,refreshCounts=false;
      try{
        busy();
        for(let n=0;n<targets.length;n+=512){
          if(!active())return;
          const page=targets.slice(n,n+512);
          const result=await W.api('/api/conversations/read-batch',{body:{rooms:page.map(t=>t.row)}});
          if(!active())return;
          if(!Array.isArray(result?.applied))throw new Error('Missing read receipt');
          const applied=new Set(result.applied), counts={...inst.state.unread};
          const local=Q?.local(true), marks={...local?.un};
          let dirty=false;
          for(const {row,key,conv,mark} of page){
            if(!applied.has(row.id) || live.convOf[key]!==conv || readMarker(key,conv)!==row.last ||
                (Number(counts[key])||0)!==row.unread){
              refreshCounts=changed=true;
              continue;
            }
            counts[key]=0;
            if(mark && !local)storageError=true;
            if(marks[row.id]!==mark){ changed=true;continue; }
            if(mark){delete marks[row.id];dirty=true;}
          }
          if(dirty && !Q.setLocal({un:marks}))storageError=true;
          inst.setState({unread:counts});
          paint(true);
        }
        if(refreshCounts && active())live.reload({passive:true}).catch(()=>{});
        if(storageError)readHint('readLocal','無法儲存本機標記，請檢查可用空間');
        else if(changed)readHint('readChanged','部分對話有變動，已保留未讀標記');
        else if(!quiet)readHint('readDone','已標為已讀');
      }catch{
        if(active())readHint('readRetry','有對話未能標為已讀，請稍後重試');
      }finally{
        for(const {row} of targets)reading.delete(row.id);
        busy();
      }
    }
    function readAll() {
      const list=convs().filter(c=>c.unread);
      if(!list.length)return readHint('readEmpty','沒有未讀的角色私聊');
      return markRoomsRead(list);
    }

    // A–Z 索引列
    var bubble = null;
    // 平常是下面一條橫的；微信那一款是右邊一條直的（比寬還高），照直的方向找
    function scrubAt(x, y) {
      var bar = panes.contacts.querySelector('.wx-scrub'); if (!bar) return;
      var spans = bar.querySelectorAll('span'), r = bar.getBoundingClientRect(), best = null, bd = 1e9, up = r.height > r.width;
      Array.prototype.forEach.call(spans, function (s) { var sr = s.getBoundingClientRect(), d = up ? Math.abs(sr.top + sr.height / 2 - y) : Math.abs(sr.left + sr.width / 2 - x); s.classList.remove('hot'); if (d < bd) { bd = d; best = s; } });
      if (!best) return;
      best.classList.add('hot');
      var L = best.textContent, sec = panes.contacts.querySelector('.wx-scroll [data-letter="' + L + '"]');
      bubble = bubble || panes.contacts.querySelector('.wx-bubble');
      var scale = r.width / bar.offsetWidth || 1, br = best.getBoundingClientRect();
      var pr = panes.contacts.getBoundingClientRect(); bubble.textContent = L; bubble.style.left = up ? '' : ((br.left + br.width / 2 - pr.left) / scale) + 'px'; bubble.style.top = up ? ((br.top + br.height / 2 - pr.top) / scale) + 'px' : ''; bubble.classList.add('on');
      bar.setAttribute('aria-valuetext', L);
      if (sec) { var sc = panes.contacts.firstChild; sc.scrollTop = sec.offsetTop - 10; }
    }
    function scrubEnd() { var bar = panes.contacts.querySelector('.wx-scrub'); if (bar) Array.prototype.forEach.call(bar.querySelectorAll('span'), function (s) { s.classList.remove('hot'); }); if (bubble) bubble.classList.remove('on'); }
    var scrubbing = false;
    panes.contacts.addEventListener('pointerdown', function (e) { var bar = e.target.closest && e.target.closest('.wx-scrub'); if (!bar) return; scrubbing = true; try { bar.setPointerCapture(e.pointerId); } catch (er) {} scrubAt(e.clientX, e.clientY); });
    panes.contacts.addEventListener('pointermove', function (e) { if (scrubbing) scrubAt(e.clientX, e.clientY); });
    ['pointerup', 'pointercancel'].forEach(function (t) { panes.contacts.addEventListener(t, function () { if (scrubbing) { scrubbing = false; setTimeout(scrubEnd, 350); } }); });
    panes.contacts.addEventListener('keydown', function (e) {
      var bar = e.target.closest && e.target.closest('.wx-scrub'); if (!bar || !/^Arrow/.test(e.key)) return;
      e.preventDefault();
      var have = Array.prototype.filter.call(bar.querySelectorAll('span'), function (s) { return s.classList.contains('has'); });
      if (!have.length) return;
      var cur = bar.getAttribute('aria-valuetext'), i = have.map(function (s) { return s.textContent; }).indexOf(cur);
      i = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? Math.min(have.length - 1, i + 1) : Math.max(0, i - 1);
      var sr = have[i].getBoundingClientRect(); scrubAt(sr.left + sr.width / 2, sr.top + sr.height / 2); setTimeout(scrubEnd, 500);
    });

    // Rebuild the visible list on committed changes only. Keep at most one
    // scheduled frame, and never run the roster projection in a covered app
    // or behind an open thread.
    var foreground, pendingList=0, staleList=false, forceList=false;
    var lastModel=null, lastTone=null, offMusic=null;
    function requestList(){
      staleList=true;
      if(!foreground || pendingList || inst.state?.view==='chat')return;
      pendingList=requestAnimationFrame(function(){
        pendingList=0;
        if(staleList)paint(false);
      });
    }
    function committed(){
      if(!foreground)return;
      var s=inst.state||{};
      syncChat();
      if(!lastTone || s.look!==lastTone.look || s.theme!==lastTone.theme || s.view!==lastTone.view){
        lastTone={look:s.look,theme:s.theme,view:s.view};
        tone();
      }
      if(s.view==='chat'){
        lastModel=null;
        return;
      }
      if(!lastModel || s.threads!==lastModel.threads || s.unread!==lastModel.unread ||
         s.typing!==lastModel.typing || s.view!==lastModel.view || inst.__inboxGroups!==lastModel.groups){
        lastModel={threads:s.threads,unread:s.unread,typing:s.typing,view:s.view,groups:inst.__inboxGroups};
        requestList();
      }
    }
    // 進出聊天室：狀態一變就同步（不等輪詢），回列表時微信風格的畫面立刻在，原本的列表不會閃出來
    var chatOn = false, chatT = 0;
    function syncChat() {
      var c = (inst.state || {}).view === 'chat';
      if (c === chatOn) return;
      chatOn = c; clearTimeout(chatT);
      if(c){window.WXM?.kit?.cancelSwipe?.();cancelComposition();stopSearch();}
      else { ++opening;resumeSearch(); }
      if (c) { layer.classList.add('wx-chatting'); chatT = setTimeout(function () { if (chatOn) layer.classList.add('wx-chat'); }, 560); }
      else { layer.classList.remove('wx-chat', 'wx-chatting'); if (MOVE) { panes[tab].firstChild.classList.add('wx-back'); setTimeout(function () { panes[tab].firstChild.classList.remove('wx-back'); }, 620); } }
    }
    var afterUpdate=inst.componentDidUpdate;
    inst.componentDidUpdate=function(){
      var out=afterUpdate && afterUpdate.apply(this,arguments);
      committed();
      return out;
    };
    W.onOwnerChange?.(()=>{
      window.WXM?.kit?.cancelSwipe?.();
      retired = true;
      foreground = false;
      wearIds = null;
      ++opening;
      stopSearch(true);
      // The next login constructs a new frame. Mask the former account while
      // its last write is settling, without clearing drafts or their backup.
      layer.inert = true;
      layer.setAttribute('aria-hidden','true');
      layer.style.setProperty('display','none','important');
    });
    W.onVisibility(function(show){
      foreground=show && !retired;
      if(!foreground){
        ++opening;
        cancelComposition();
        stopSearch(W.isCurrentProfile?.()===false);
        if(offMusic)offMusic();
        offMusic=null;
        lastModel=lastTone=null;
        cancelAnimationFrame(pendingList);
        pendingList=0;
        clearTimeout(chatT);
        if(chatOn)layer.classList.add('wx-chat');
        return;
      }
      if(!offMusic && host && host.music && host.music.on){
        offMusic=host.music.on(function(){
          if(tab==='inbox')requestList();
        });
      }
      resumeSearch();
      committed();
    });
    if (MOVE && W.loadFx) W.loadFx().then(function (FX) {
      if (!FX) return;
      if (FX.liquid && W.fxFlag('liquid')) { liq = FX.liquid(nav, { tabs: '[data-wx-tab]', pad: 3, inset: 3, onPick: function (i) { setTab(ORDER[i]); } }); nav.classList.add('wx-liq'); liq.set(Math.max(0, ORDER.indexOf(tab)), true); }
      if (FX.light && W.fxFlag('light')) FX.light(layer, '.wx-pane button, .wx-pane a, .wx-sheet button', {});
    });

    var css2 = document.createElement('style');
    css2.textContent = '.wx-chat > .wx-nav, .wx-chat > .wx-pane, .wx-chat > .wx-floor{visibility:hidden!important}';
    document.head.appendChild(css2);
    if (window.WarmthFriends && window.WarmthLink) friends = window.WarmthFriends(W, panes.inbox, paint, svg(I.addc), () => inst.__inboxGroups || []);
    if (window.WXL) LQ = window.WXL.attach({
      inst: inst, W: W, host: host, layer: layer, panes: panes, nav: nav, floor: floor, sheet: sheet, me: me, I: I,
      friends, inboxConvs, label, getFilter: () => filter, convs: convs, preview: preview, ago: ago, avatar: avatar, esc: esc, svg: svg, musicState: musicState, PLAY: PLAY, PAUSE: PAUSE, NEXT: NEXT, PREV: PREV,
      paint: paint, getTab: function () { return tab; },
      refresh: function () { lookKey = ''; tone(); paint(true); if (sheet.querySelector('.wxt-gal')) openGallery(); },
      chatTheme: function (onq) { if (onq) chatApply('lq', true); else { chatClear(); syncChatTheme(false); } },
      closeSheet: function () { openSheet(false); }
    });
    if (LQ && LQ.on() && window.WXL.get().chat) { var Lk0 = (inst.state || {}).look || {}; if (Lk0.pk !== 'wxt_lq') chatApply('lq', false); }
    // 管理對話（wx-manage.js）：長按或左滑一段聊天 → 置頂、標為已讀、不顯示、刪除聊天
    if (window.WXM) window.WXM.attach({ findConversation, markRoomsRead, inst: inst, W: W, layer: layer, panes: panes, convs: convs, paint: paint, esc: esc, avatar: avatar, LQ: function () { return LQ; } });
    var WCS = window.WCS || null;
    if (WCS) {
      CS = WCS.attach({
        inst: inst, W: W, host: host, layer: layer, panes: panes, sheet: sheet, me: me, I: I, esc: esc, svg: svg, avatar: avatar,
        friends, inboxConvs, label, getFilter: () => filter, convs: convs, preview: preview, musicState: musicState, musicHtml: musicHtml, initial: initial, LETTERS: LETTERS, shortId: shortId,
        statusEdit: function () { return statusEdit; }, setTab: function (k) { setTab(k); }, repaint: function () { paint(true); },
        birthday: function (k) { var L = inst.__live, ch = L && L.charOf[k]; return String(ch && ch.data && ch.data.birthday || ''); }
      });
      // 排版或語言換了（這一頁按的、別的分頁改的、系統切淺色／夜）：整個重畫，聊天室也重畫一次
      WCS.on(function () { lookKey = ''; lastSig = {}; syncChatTheme(false); tone(); paint(true); try { inst.setState({}); } catch (e) { /* 略過 */ } if (sheet.classList.contains('on') && sheet.querySelector('.cs-gal')) openGallery(); });   // 只有選擇器正開著才重畫它，關著的不要自己彈出來
      var csNight = document.documentElement.classList.contains('wk-night');   // 只在深淺色真的變了才重算（classList 每寫一次都會觸發，不比對會繞圈）
      try { new MutationObserver(function () { var n = document.documentElement.classList.contains('wk-night'); if (n === csNight) return; csNight = n; if (canon()) tone(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); } catch (e) { /* 略過 */ }
    }
    tone();
    syncChatTheme(false);
    window.addEventListener('storage', function (e) { if (e.key === 'warmth.wx.lq') { lookKey = ''; tone(); paint(true); return; } if (e.key === (X && X.KEY) || e.key === 'warmth.intro.settings') { lookKey = ''; syncChatTheme(false); setTimeout(function () { tone(); paint(true); }, 60); } else setTimeout(tone, 80); });
    W.chatTab = function (k) { if (panes[k]) setTab(k); };   // 朋友圈（疊在上面的那一頁）的分頁列要切回聊天的某個分頁
    var want = ''; try { want = sessionStorage.getItem('warmth.chat.tab') || ''; sessionStorage.removeItem('warmth.chat.tab'); } catch (e) { want = ''; }
    setTab(panes[want] ? want : 'inbox');
    // If the fallback was already visible, unmount its rows now.
    const wasClassic = !inst.__wxInbox;
    inst.__wxInbox = true;
    if (wasClassic) W.refresh();
    playIntro();
  });
})();
