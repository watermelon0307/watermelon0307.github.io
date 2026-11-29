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
      back: 'M15 6l-6 6 6 6', chat: 'M4 12a8 7 0 1 1 3.5 5.8L4 19l1-3.6A6.8 6.8 0 0 1 4 12z', people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.5a3.3 3.3 0 0 1 0 6.4M18 14.6c2 .7 3.2 2.4 3.5 5.4',
      compass: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM15.5 8.5l-2 5-5 2 2-5z', me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6',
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
    function avatar(name, src, cls) {
      var s = okImg(src);
      return '<span class="av ' + (cls || 'sm') + '" data-fwn="' + esc(name || '') + '"' + (s ? ' data-fws="' + esc(s) + '"' : '') + '>' + (s ? '<img alt="" src="' + esc(s) + '">' : esc(Array.from(name || '?').slice(-1)[0] || '?')) + '</span>';
    }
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
    function convs() {
      var L = inst.__live, s = inst.state || {};
      if (!L) return [];
      return Object.keys(L.convOf).map(function (k) {
        var c = L.convOf[k], ch = L.charOf[k] || {}, th = (s.threads && s.threads[k]) || [], last = null;
        for (var i = th.length - 1; i >= 0; i--) if (th[i].from !== 'sys') { last = th[i]; break; }
        var sig = inst.CH && inst.CH[k] && inst.CH[k].sigs ? inst.CH[k].sigs[0] : '';
        return { key: k, id: c.id, name: ch.name || (inst.CH && inst.CH[k] && inst.CH[k].name) || 'TA', avatar: ch.avatar, sig: sig, last: last, ts: last ? last.ts : (Number(c.lastMessageAt) || 0), unread: (s.unread && s.unread[k]) || 0, typing: s.typing === k, count: th.length, threads: th };
      }).sort(function (a, b) { return b.ts - a.ts; });
    }
    function preview(c) {
      if (c.typing) return { t: '輸入中…', ty: true };
      if (!c.last) return { t: c.sig || '還沒有聊過' };
      return { t: (c.last.from === 'me' ? '我：' : '') + String(c.last.text || '').replace(/\s+/g, ' ') };
    }
    var me = { name: '我', id: '', av: '', status: '' };
    try { var se = JSON.parse(localStorage.getItem('yowen_session') || 'null'); if (se) { me.name = se.nick || me.name; me.id = se.id || se.login || ''; } } catch (e) {}
    try { me.status = localStorage.getItem('warmth.wx.status') || ''; } catch (e) {}
    if (W.live) W.api('/api/bootstrap').then(function (d) {
      var u = d && d.user; if (!u) return;
      if (u.nickname || u.name) me.name = u.nickname || u.name;
      if (okImg(u.avatar)) me.av = u.avatar;
      paint(true);
    }).catch(function () {});
    function musicState() { var M = host && host.music; return M ? { st: M.state, caps: M.caps || [], configured: M.configured } : null; }

    // ---------- 畫面 ----------
    var filter = 'recent', tab = 'inbox', statusEdit = false;
    function heroHtml(c) {
      var p = preview(c), img = okImg(c.avatar);
      return '<button type="button" class="wx-hero" data-wx="open" data-k="' + esc(c.key) + '" aria-label="打開和 ' + esc(c.name) + ' 的聊天">' +
        '<span class="bg' + (img ? '' : ' none') + '"' + (img ? ' style="background-image:url(\'' + esc(img).replace(/'/g, '%27') + '\')"' : '') + '></span>' +
        (c.unread ? '<span class="n">' + c.unread + '</span>' : '') +
        '<span class="in"><span class="chip">當前</span><span><h2>' + svg(I.plane, true) + esc(c.name) + '</h2><p>' + esc(p.t) + '</p></span></span></button>';
    }
    function rowHtml(c) {
      var p = preview(c);
      return '<button type="button" class="wx-row" data-wx="open" data-k="' + esc(c.key) + '">' + avatar(c.name, c.avatar) +
        '<span class="tx"><b><span>' + esc(c.name) + '</span><small>' + esc(ago(c.ts)) + '</small></b><small' + (p.ty ? ' class="ty"' : '') + '>' + esc(p.t) + '</small></span>' +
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
    function inboxHtml() {
      var list = convs(), unread = list.filter(function (c) { return c.unread; });
      var h = '<div class="wx-top"><button type="button" class="wx-ib wx-glass" data-wx="home" aria-label="回主畫面">' + svg(I.back) + '</button>' +
        '<button type="button" class="wx-me" data-wx="tab" data-t="me">' + avatar(me.name, me.av) + '<span style="min-width:0"><b>' + esc(me.name) + '</b><small>' + esc(me.status || shortId()) + '</small></span></button>' +
        '<button type="button" class="wx-ib wx-glass" data-wx="look" aria-label="聊天室外觀">' + svg(I.brush) + '</button></div>';
      if (!list.length) return h + '<div class="wx-cur wx-glass"><div class="wx-empty">還沒有對話。角色傳訊息來就會出現在這裡。</div></div>';
      var shown = filter === 'unread' ? unread : list;
      h += '<div class="wx-cur wx-glass">';
      if (filter === 'recent') {
        h += heroHtml(list[0]) + '<div class="wx-rows">' + list.slice(1, 4).map(rowHtml).join('') + '</div>';
      } else {
        h += '<div class="wx-rows">' + (shown.length ? shown.map(rowHtml).join('') : '<div class="wx-empty">' + (filter === 'unread' ? '都看過了' : '還沒有對話') + '</div>') + '</div>';
      }
      h += '</div>';
      var stack = list.slice(0, 3).map(function (c) { return avatar(c.name, c.avatar); }).join('');
      h += '<div class="wx-sec">' + svg('M11 6l-6 6 6 6M19 6l-6 6 6 6') + 'Conversation<em>' + list.length + '</em></div>' +
        '<div class="wx-groups wx-glass">' +
          grp('recent', I.plane, '當前', '') +
          grp('all', I.all, '全部', '<span class="stack">' + stack + '</span>') +
          grp('unread', I.dot, '未讀', unread.length ? '<span class="wx-badge">' + unread.reduce(function (a, c) { return a + c.unread; }, 0) + '</span>' : '') +
        '</div>';
      h += musicHtml();
      h += '<div class="wx-quick wx-glass"><span>Quick button</span>' +
        '<button type="button" data-wx="go" data-p="Moments" aria-label="朋友圈">' + svg(I.moments) + '</button>' +
        '<button type="button" data-wx="readall" aria-label="全部標成已讀">' + svg(I.check) + '</button>' +
        '<button type="button" data-wx="stickers" aria-label="表情">' + svg(I.smile) + '</button>' +
        '<button type="button" data-wx="quick" aria-label="快捷面板">' + svg(I.bolt) + '</button></div>';
      return h;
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
      var list = convs(), now = new Date(), start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime(), today = 0;
      list.forEach(function (c) { c.threads.forEach(function (m) { if (m.ts >= start && m.from !== 'sys') today++; }); });
      var groups = {};
      list.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'zh-Hant'); }).forEach(function (c) { var L = initial(c.name); (groups[L] = groups[L] || []).push(c); });
      var h = '<div class="wx-top"><button type="button" class="wx-ib wx-glass" data-wx="home" aria-label="回主畫面">' + svg(I.back) + '</button><span class="wx-title">CONTACTS</span><span class="wx-ib" aria-hidden="true"></span></div>';
      var d = now.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) + ' at ' + now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      h += '<button type="button" class="wx-today" data-wx="tab" data-t="inbox"><span class="bg"></span><span class="in"><b>Today</b><span><small>' + esc(d) + '</small><br><small>今天和 TA 們聊了 ' + today + ' 則</small></span></span></button>';
      h += '<div class="wx-tiles">' +
        tile('角色', list.length, 'radial-gradient(80% 90% at 30% 20%,#d9d9d9,#555 60%,#1a1a1a)', 'tab', 'contacts') +
        tile('朋友圈', '', 'linear-gradient(160deg,#bbb,#333 70%)', 'go', 'Moments') +
        tile('信箱', '', 'radial-gradient(90% 90% at 70% 10%,#e6e6e6,#444 65%)', 'go', 'Letters') +
        tile('相簿', '', 'linear-gradient(200deg,#cfcfcf,#2b2b2b)', 'go', 'Photos') + '</div>';
      LETTERS.forEach(function (L) {
        if (!groups[L]) return;
        h += '<div class="wx-cgrp" data-letter="' + L + '"><h3>' + L + '</h3><div class="list wx-glass">' + groups[L].map(function (c) {
          return '<button type="button" class="wx-row" data-wx="open" data-k="' + esc(c.key) + '">' + avatar(c.name, c.avatar) + '<span class="tx"><b><span>' + esc(c.name) + '</span></b><small>' + esc(c.sig || '在新霓市') + '</small></span></button>';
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
      var h = '<div class="wx-top"><button type="button" class="wx-ib wx-glass" data-wx="home" aria-label="回主畫面">' + svg(I.back) + '</button><span class="wx-title">DISCOVER</span><span class="wx-ib" aria-hidden="true"></span></div>';
      h += '<div class="wx-cur wx-glass"><button type="button" class="wx-hero" data-wx="go" data-p="Moments" style="height:128px"><span class="bg none"></span><span class="in"><span class="chip">朋友圈</span><span><h2>' + svg(I.moments) + 'Moments</h2><p>看看 TA 們今天在做什麼</p></span></span></button>' +
        '<div class="wx-rows">' +
        drow('ANGEL TALK', '論壇與匿名樹洞', 'go', 'Forum', I.star) + drow('心情日曆', '每天的心情與日常', 'go', 'Mood', I.sun) + drow('一起聽', '網易雲播放器', 'm-open', '', I.music) +
        drow('新霓市', '城市、工作與居民', 'go', 'NeonCity', I.city) + drow('次元小窩', '自介卡、谷子、同好、OC', 'go', 'Anima.html', I.home) + (function () { var v = false; try { v = (JSON.parse(localStorage.getItem('abyss.settings') || '{}') || {}).theme === 'vapor'; } catch (e) { v = false; } return v ? drow('蒸汽夢境', '薰衣草蒸汽波開場與動態桌面', 'go', 'Abyss.html', I.moon) : drow('深藍夢境', '月光湖面開場與動態桌面', 'go', 'Abyss.html', I.moon); })() +
        '</div></div>';
      if (stack) h += '<div class="wx-sec">' + svg(I.people) + '最近聊過<em></em></div><div class="wx-groups wx-glass"><button type="button" class="wx-grp" data-wx="tab" data-t="contacts"><span class="gi">' + svg(I.people) + '</span><b>通訊錄</b><span class="stack">' + stack + '</span></button></div>';
      return h;
    }
    function drow(n, s, act, p, d) {
      return '<button type="button" class="wx-row" data-wx="' + act + '"' + (p ? ' data-p="' + p + '"' : '') + '><span class="av sm" style="border-radius:12px">' + svg(d) + '</span><span class="tx"><b><span>' + n + '</span></b><small>' + s + '</small></span>' + svg(I.chev) + '</button>';
    }
    function meHtml() {
      var h = '<div class="wx-top"><button type="button" class="wx-ib wx-glass" data-wx="home" aria-label="回主畫面">' + svg(I.back) + '</button><span style="flex:1"></span><button type="button" class="wx-ib wx-glass" data-wx="quick" aria-label="快捷面板">' + svg(I.bolt) + '</button></div>';
      h += '<div class="wx-prof"><div class="pg">1/1</div><h2>MY PROFILE</h2>' + avatar(me.name, me.av, 'md') + '<div class="nm">' + esc(me.name) + '</div><div class="id">' + esc(shortId()) + '</div>' +
        (statusEdit
          ? '<div class="wx-stin"><input id="wx-st" maxlength="24" value="' + esc(me.status) + '" placeholder="現在的狀態，例如：在讀書" aria-label="狀態"><button type="button" data-wx="st-save">' + (me.status ? '儲存' : '完成') + '</button></div>'
          : '<button type="button" class="wx-stat" data-wx="st-edit">' + (me.status ? esc(me.status) : '＋ 狀態') + '</button>') +
        '<div class="wx-seg"><button type="button" data-wx="go" data-p="Wallet">錢包</button><button type="button" data-wx="go" data-p="Photos">相簿</button><button type="button" data-wx="go" data-p="Moments">朋友圈</button></div>' +
        '<div class="wx-more"><h3>MORE</h3><div class="list">' +
          li('表情', 'Stickers', 'stickers', '') + li('聊天室外觀', 'Theme', 'look', '') + li('個人資料', 'Profile', 'go', 'Me') + li('介面工作室', 'Studio', 'go', 'Studio') + li('頭像框工坊', 'Frames', 'go', 'Frames.html') + li('設定', 'Settings', 'go', 'Settings') +
        '</div></div></div>';
      return h;
    }
    // 帳號 ID 很長（UUID），只顯示前 8 碼
    function shortId() { var id = String(me.id || '').replace(/^u_/, ''); return id ? 'WARMTH ID · ' + id.slice(0, 8).toUpperCase() : 'WARMTH'; }
    function li(n, en, act, p) { return '<button type="button" class="wx-li" data-wx="' + act + '"' + (p ? ' data-p="' + p + '"' : '') + '>' + n + '<small>' + en + svg(I.chev) + '</small></button>'; }
    function sheetHtml() {
      var g = function (act, p, d, label) { return '<button type="button" data-wx="' + act + '"' + (p ? ' data-p="' + p + '"' : '') + '>' + svg(d) + label + '</button>'; };
      return '<div class="card" role="dialog" aria-modal="true" aria-label="快捷面板"><div class="hd">' + avatar(me.name, me.av, 'md') + '<span><b>' + esc(me.name) + '</b><small>' + esc(me.status || shortId()) + '</small></span></div><div class="wx-grid">' +
        g('go', 'Moments', I.moments, '朋友圈') + g('readall', '', I.check, '一鍵已讀') + g('stickers', '', I.smile, '表情') + g('look', '', I.brush, '聊天室外觀') +
        g('go', 'Wallet', I.wallet, '錢包') + g('go', 'Letters', I.mail, '信箱') + g('go', 'Photos', I.photo, '相簿') + g('go', 'Settings', I.gear, '設定') + '</div></div>';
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
      if (!MOVE) return;
      var sc = panes[k].firstChild, kids = sc.children, n = Math.min(kids.length, 12);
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
    // 開場：跟外殼打開時的畫面同一個圖示，打字的三個點跳一下，接著往前穿過去，列表依序浮現
    var intro = null;
    if (MOVE) {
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
    var panes = { inbox: mkPane('inbox', '消息'), contacts: mkPane('contacts', '通訊錄'), discover: mkPane('discover', '發現'), me: mkPane('me', '我') };
    var sheet = document.createElement('div');
    sheet.className = 'wx-sheet';
    layer.insertBefore(sheet, onav);
    var nav = document.createElement('nav');
    nav.className = 'gls wos-chatnav wx wx-nav';
    nav.setAttribute('aria-label', '聊天分頁');
    nav.style.cssText = 'position:absolute;left:16px;right:16px;bottom:20px;height:70px;padding:6px;box-sizing:border-box;border-radius:30px;display:grid;gap:4px;z-index:6';
    var TABS = [['inbox', '消息', I.chat], ['contacts', '通訊錄', I.people], ['discover', '發現', I.compass], ['me', '我', I.me]];
    nav.innerHTML = TABS.map(function (t) { return '<button type="button" data-wx-tab="' + t[0] + '" aria-label="' + t[1] + '">' + svg(t[2]) + '<span>' + t[1] + '</span></button>'; }).join('');
    layer.appendChild(nav);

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
    var lookKey = '';
    function tone() {
      var lk = chatLook(), lt = lk ? lk.lt : isLight(), key = JSON.stringify(lk) + lt;
      if (key === lookKey) return;
      lookKey = key;
      var els = Object.keys(panes).map(function (k) { return panes[k]; }).concat([nav, floor]);
      els.forEach(function (el) {
        el.classList.toggle('lt', lt);
        el.classList.toggle('wx-themed', !!lk);
        ['--wx-bg', '--wx-pill', '--wx-pill-ink', '--wx-ac'].forEach(function (v) { el.style.removeProperty(v); });
        if (lk) {
          if (lk.bg) el.style.setProperty('--wx-bg', lk.bg);
          el.style.setProperty('--wx-pill', lk.ac); el.style.setProperty('--wx-pill-ink', lk.ink); el.style.setProperty('--wx-ac', lk.sel);
        }
      });
      if (intro) intro.classList.toggle('lt', lt);
      try { localStorage.setItem('warmth.wx.tone', lt ? 'lt' : 'dk'); } catch (e) { /* 略過 */ }
    }
    var lastSig = {};
    function render(k, force) {
      var el = panes[k].firstChild, html;
      if (k === 'inbox') html = inboxHtml();
      else if (k === 'contacts') {
        html = contactsHtml();
        var present = {}; convs().forEach(function (c) { present[initial(c.name)] = 1; });
        html += '';
        if (!panes.contacts.querySelector('.wx-scrub')) panes.contacts.insertAdjacentHTML('beforeend', scrubHtml(present));
        else Array.prototype.forEach.call(panes.contacts.querySelectorAll('.wx-scrub span'), function (s) { s.classList.toggle('has', !!present[s.textContent]); });
      }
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
    }
    function paint(force) { render(tab, force); badge(); }
    function badge() {
      var n = convs().reduce(function (a, c) { return a + c.unread; }, 0), b = nav.querySelector('[data-wx-tab="inbox"]'), bd = b.querySelector('.bd');
      if (n && !bd) { bd = document.createElement('span'); bd.className = 'bd'; b.appendChild(bd); }
      if (bd) { if (n) bd.textContent = n > 99 ? '99+' : String(n); else bd.remove(); }
    }
    var ORDER = ['inbox', 'contacts', 'discover', 'me'], liq = null;
    function setTab(k) {
      var from = ORDER.indexOf(tab), to = ORDER.indexOf(k);
      if (MOVE && from >= 0 && to >= 0 && from !== to) {
        var dir = to > from ? 1 : -1;
        panes[k].style.setProperty('--wx-from', (dir * 28) + 'px');
        panes[tab].style.setProperty('--wx-from', (-dir * 28) + 'px');
      }
      var changed = k !== tab;
      tab = k;
      if (liq) liq.set(to < 0 ? 0 : to);
      Array.prototype.forEach.call(nav.querySelectorAll('[data-wx-tab]'), function (b) { var on = b.getAttribute('data-wx-tab') === k; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
      Object.keys(panes).forEach(function (p) { panes[p].classList.toggle('on', p === k); });
      paint(true);
      if (changed) enter(k);
    }
    nav.addEventListener('click', function (e) { var b = e.target.closest('[data-wx-tab]'); if (b) setTab(b.getAttribute('data-wx-tab')); });

    // 動作
    function openSheet(on) { sheet.innerHTML = on ? sheetHtml() : sheet.innerHTML; sheet.classList.toggle('on', on); if (on) { wear(sheet); var f = sheet.querySelector('button'); if (f) f.focus(); } }
    sheet.addEventListener('click', function (e) { if (e.target === sheet) openSheet(false); });
    layer.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-wx]');
      if (!b || !layer.contains(b)) return;
      var a = b.getAttribute('data-wx');
      if (a !== 'quick') openSheet(false);
      if (a === 'open') inst.openChat(b.getAttribute('data-k'));
      else if (a === 'filter') { var nf = b.getAttribute('data-f'); if (nf !== filter) { var cur0 = panes.inbox.querySelector('.wx-cur'), h0 = cur0 ? cur0.offsetHeight : 0; filter = nf; paint(true); morphCur(h0); } }
      else if (a === 'tab') setTab(b.getAttribute('data-t'));
      else if (a === 'home') W.home();
      else if (a === 'go') W.go(b.getAttribute('data-p'), b);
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

    // A–Z 索引列
    var bubble = null;
    function scrubAt(x) {
      var bar = panes.contacts.querySelector('.wx-scrub'); if (!bar) return;
      var spans = bar.querySelectorAll('span'), r = bar.getBoundingClientRect(), best = null, bd = 1e9;
      Array.prototype.forEach.call(spans, function (s) { var sr = s.getBoundingClientRect(), d = Math.abs(sr.left + sr.width / 2 - x); s.classList.remove('hot'); if (d < bd) { bd = d; best = s; } });
      if (!best) return;
      best.classList.add('hot');
      var L = best.textContent, sec = panes.contacts.querySelector('.wx-cgrp[data-letter="' + L + '"]');
      bubble = bubble || panes.contacts.querySelector('.wx-bubble');
      var scale = r.width / bar.offsetWidth || 1, br = best.getBoundingClientRect();
      bubble.textContent = L; bubble.style.left = ((br.left + br.width / 2 - panes.contacts.getBoundingClientRect().left) / scale) + 'px'; bubble.classList.add('on');
      bar.setAttribute('aria-valuetext', L);
      if (sec) { var sc = panes.contacts.firstChild; sc.scrollTop = sec.offsetTop - 10; }
    }
    function scrubEnd() { var bar = panes.contacts.querySelector('.wx-scrub'); if (bar) Array.prototype.forEach.call(bar.querySelectorAll('span'), function (s) { s.classList.remove('hot'); }); if (bubble) bubble.classList.remove('on'); }
    var scrubbing = false;
    panes.contacts.addEventListener('pointerdown', function (e) { var bar = e.target.closest && e.target.closest('.wx-scrub'); if (!bar) return; scrubbing = true; try { bar.setPointerCapture(e.pointerId); } catch (er) {} scrubAt(e.clientX); });
    panes.contacts.addEventListener('pointermove', function (e) { if (scrubbing) scrubAt(e.clientX); });
    ['pointerup', 'pointercancel'].forEach(function (t) { panes.contacts.addEventListener(t, function () { if (scrubbing) { scrubbing = false; setTimeout(scrubEnd, 350); } }); });
    panes.contacts.addEventListener('keydown', function (e) {
      var bar = e.target.closest && e.target.closest('.wx-scrub'); if (!bar || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
      e.preventDefault();
      var have = Array.prototype.filter.call(bar.querySelectorAll('span'), function (s) { return s.classList.contains('has'); });
      if (!have.length) return;
      var cur = bar.getAttribute('aria-valuetext'), i = have.map(function (s) { return s.textContent; }).indexOf(cur);
      i = e.key === 'ArrowRight' ? Math.min(have.length - 1, i + 1) : Math.max(0, i - 1);
      var sr = have[i].getBoundingClientRect(); scrubAt(sr.left + sr.width / 2); setTimeout(scrubEnd, 500);
    });

    // 資料變了就重畫（新訊息、未讀、正在輸入、播放進度）；聊天室打開時把分頁列藏起來
    var lastKey = '';
    function sigNow() {
      var s = inst.state || {}, m = musicState();
      var t = convs().map(function (c) { return c.key + ':' + c.count + ':' + c.unread + ':' + (c.typing ? 1 : 0); }).join(',');
      return [s.view, t, m && m.st.song ? (m.st.song.songId || m.st.song.name) + ':' + m.st.playing + ':' + Math.floor((m.st.at || 0) / 2) : '-', m ? m.caps.join('') : ''].join('|');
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
    if (host && host.music && host.music.on) host.music.on(function () { if (tab === 'inbox') paint(false); });
    var css2 = document.createElement('style');
    css2.textContent = '.wx-chat > .wx-nav, .wx-chat > .wx-pane, .wx-chat > .wx-floor{visibility:hidden!important}';
    document.head.appendChild(css2);
    tone();
    window.addEventListener('storage', function () { setTimeout(tone, 80); });
    setTab('inbox');
    playIntro();
  });
})();
