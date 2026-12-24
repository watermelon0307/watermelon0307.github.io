/* 朋友圈跟著「微信」那一款排版時的樣子：滿版封面＋右下角名字頭像的時間軸、按日期排的個人相冊、整頁的「詳情」。
   畫面在 Moments.dc.html 的 wx.* 區塊與 os/skin/moments-wechat.css；這裡只把動態資料整理成那幾個畫面要的字，
   按讚、評論、發布、置頂、刪除都還是用朋友圈原本的功能。其他排版 on 是 false，什麼都不畫。 */
(function () {
  'use strict';
  var MON = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
  var two = function (n) { return String(n).padStart(2, '0'); };
  function green() { return document.documentElement.getAttribute('data-chat-style') === 'green'; }
  function clock(d) { var h = d.getHours(); return (h < 12 ? '上午 ' : '下午 ') + (h % 12 || 12) + ':' + two(d.getMinutes()); }
  function stamp(at, year) { var d = new Date(at); return (year ? d.getFullYear() + '年' : '') + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + clock(d); }
  function daysAgo(at) { var a = new Date(at), b = new Date(); a.setHours(0, 0, 0, 0); b.setHours(0, 0, 0, 0); return Math.round((b - a) / 864e5); }

  // 沒有照片的動態：小圖示＋一行說明
  var KIND = {
    music: ['音樂', 'M9 18V6l11-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z'],
    video: ['影片', 'M8 5l11 7-11 7z'], checkin: ['打卡', 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'],
    poll: ['投票', 'M5 20V10M12 20V4M19 20v-7'], qa: ['提問箱', 'M4 12a8 8 0 1 1 14 5.3L19 21l-4.2-1A8 8 0 0 1 4 12z'], ach: ['成就', 'M8 4h8v6a4 4 0 0 1-8 0zM12 14v4M8.5 20h7M8 6H5c0 3 1 4.5 3 5M16 6h3c0 3-1 4.5-3 5'],
    repost: ['轉發', 'M5 12a7 7 0 0 1 12-5l2 2M19 5v4h-4M19 12a7 7 0 0 1-12 5l-2-2M5 19v-4h4'], food: ['美食', 'M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10M17 3c-2 2-3 4-3 8h3zM17 11v10'], outfit: ['穿搭', 'M8 4l4 3 4-3 5 4-3 4-1-1v9H7v-9l-1 1-3-4z']
  };
  function extra(cmp, p) {
    var t = p.t;
    if (t === 'music') return cmp.SONGS[(p.music && p.music.i) || 0][0];
    if (t === 'checkin') return p.place ? p.place.n : '';
    if (t === 'poll') return (p.poll && p.poll.q) || '';
    if (t === 'qa') return (p.qa && p.qa.q) || '';
    if (t === 'ach') return (p.ach && p.ach.n) || '';
    if (t === 'food') return p.food ? p.food.p + ' ' + p.food.item : '';
    if (t === 'repost') { var r = p.ref != null ? cmp.post(p.ref) : null; return r ? cmp.face(r.by).who + '：' + (r.text || '圖片') : '原動態已失效'; }
    return '';
  }

  function album(cmp, who) {
    var s = cmp.state, d = s.data, mine = who === 'me', now = Date.now();
    var cur = d.posts.filter(function (p) { return p.by === who && !p.folded && p.t !== 'story' && window.WarmthMomentsStories.isCurrent(p, now); });
    cur.sort(function (a, b) { return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.at - a.at; });
    var rows = [], last = '', year = new Date().getFullYear(), lim = s.lim || 30;
    if (mine) {
      var pins = cur.filter(function (p) { return p.pinned; }); cur = cur.filter(function (p) { return !p.pinned; });
      pins.forEach(function (p, i) { rows.push(row(p, i ? '' : 'pin')); });
      rows.push({ today: true, post: false, big: '今天', small: '', yr: '', hasYr: false, first: true, cls: 'wxm-row first', pub: function () { cmp.openComp(); }, priv: function () { cmp.openComp({ vis: 'me' }); }, go: function () {} });
      last = new Date().toDateString();
    }
    cur.slice(0, lim).forEach(function (p) { var k = new Date(p.at).toDateString(); rows.push(row(p, k === last ? '' : 'day')); last = k; });
    function row(p, head) {
      var dt = new Date(p.at), ago = daysAgo(p.at), ims = p.imgs || [], k = KIND[p.t], ex = extra(cmp, p), big = '', small = '', yr = '';
      if (head === 'pin') big = '置頂';
      else if (head === 'day') { if (ago === 0) big = '今天'; else if (ago === 1) big = '昨天'; else { big = two(dt.getDate()); small = MON[dt.getMonth()]; } if (dt.getFullYear() !== year) { yr = dt.getFullYear() + '年'; year = dt.getFullYear(); } }
      var pic = ims.length > 0, vid = p.t === 'video', bg = pic ? '' : vid ? cmp.PH[(p.video && p.video.k) || 'studio'] : '', n = Math.min(4, ims.length);
      return { today: false, post: true, first: !!head, cls: 'wxm-row' + (head ? ' first' : '') + (head === 'pin' ? ' ontop' : ''), big: big, small: small, yr: yr, hasYr: !!yr, id: p.id, pic: pic || vid, n: 'n' + (n || 1), tiles: pic ? ims.slice(0, n).map(function (im) { return { bg: cmp.imgBg(im), f: cmp.filt(p.filter) }; }) : [{ bg: bg, f: 'none' }], vid: vid,
        cnt: ims.length > 1 ? '共 ' + ims.length + ' 張' : '', text: p.text || '', hasText: !!p.text, box: !pic && !vid && !!k, plain: !pic && !vid && !k, ic: k ? k[1] : '', kind: k ? k[0] : '', ex: ex, hasEx: !!ex, lock: mine && p.vis === 2 && p.visK !== 'grp',
        go: function () { cmp.setState({ sheet: 'post', arg: p.id }); }, pub: function () {}, priv: function () {} };
    }
    var f = cmp.face(who), pc = cmp.__wxPc;
    return { on: true, mine: mine, who: f.who, mark: f.mark, color: f.color, ink: f.ink, cover: mine ? pc.cover : pc.f.cover, sig: mine ? d.sig : pc.f.tag, hasSig: !!(mine ? d.sig : pc.f.tag), rows: rows, more: cur.length > lim, moreGo: function () { cmp.setState({ lim: lim + 20 }); }, none: !cur.length && !mine,
      close: mine ? function () { cmp.setState({ page: '' }); } : function () { cmp.setState({ filter: 'all' }); }, face: function () { cmp.setState(mine ? { sheet: 'prof' } : { wxAs: 'friend' }); },
      grid: function () { cmp.setState({ page: 'me', ptab: 'album' }); }, more2: function () { cmp.setState({ wxAs: 'friend' }); }, coverGo: function () { if (mine) cmp.setState({ sheet: 'cover' }); } };
  }

  function detail(cmp) {
    var s = cmp.state, p = cmp.post(s.arg), W = cmp.WHO; if (!p) return { on: false };
    var own = p.by === 'me', men = (p.men || []).map(function (k) { return cmp.face(k).who; });
    return { on: true, id: p.id, close: function () { cmp.setState({ sheet: '', arg: null }); }, menu: function () { cmp.setState({ sheet: 'menu', arg: p.id }); }, own: own, hasMen: men.length > 0, men: '提到了：' + men.join('、'), time: stamp(p.at, true),
      del: function () { cmp.setState({ cf: { text: '刪除這則動態？', danger: true, go: function () { cmp.delPost(p.id); } } }); },
      askPin: own && !p.pinned, pin: function () { cmp.patch(p.id, function () { return { pinned: true, autoPin: false }; }); cmp.flash('已置頂'); },
      soc: p.likes.length + p.comments.length > 0 || !!s.typing[p.id], hasL: p.likes.length > 0, hasC: p.comments.length > 0 || !!s.typing[p.id], likes: p.likes.map(function (k) { return Object.assign(cmp.face(k), { go: function () { cmp.setState(k === 'me' ? { page: 'me', ptab: 'posts', sheet: '' } : { filter: k, mode: 'time', grp: 'all', page: '', sheet: '' }); } }); }),
      cms: p.comments.map(function (c, ci) { return Object.assign(cmp.face(c.by), { text: c.text, to: c.to ? (W[c.to] || W.me).who : '', hasTo: !!c.to, at: c.at ? stamp(c.at) : '', tap: function () { if (c.by === 'me') cmp.setState({ sheet: 'delcm', arg: { id: p.id, ci: ci } }); else reply(cmp, p.id, c.by); } }); }),
      typing: !!s.typing[p.id], typingWho: s.typing[p.id] ? (W[s.typing[p.id]] || W.me).who : '', say: function () { reply(cmp, p.id, null); }, emo: function () { reply(cmp, p.id, null, true); } };
  }
  // 從「詳情」回覆：寫完還停在這一頁
  function reply(cmp, id, to, emo) { cmp.openReply(id, to); cmp.setState({ sheet: 'post', arg: id }); if (emo) cmp.setState({ emo: true, kb: Object.assign({}, cmp.state.kb, { on: false }) }); }

  function sheet(cmp, kind, out) {
    var s = cmp.state, L, go = function (st) { return function () { cmp.setState(Object.assign({ wxAs: '' }, st)); }; }, run = function (fn) { return function () { cmp.setState({ wxAs: '' }); fn(); }; };
    var pf = out.pc.f;
    if (kind === 'friend') L = [['設定分組', run(pf.assign)], [pf.muteT, run(pf.mute)], ['發短信', run(function () { if (window.WOS && window.WOS.go) window.WOS.go(pf.sms); else location.href = pf.sms; })]];
    else L = [['互動消息' + (out.t.hasUn ? '（' + out.t.unread + '）' : ''), run(out.t.notes)], ['我的朋友圈', go({ page: 'me', ptab: 'posts' })], ['限時動態', run(out.myStory)], ['好友分組', go({ sheet: 'groups' })], ['分組瀏覽', run(function () { cmp.setMode('group'); })], ['相冊瀏覽', run(function () { cmp.setMode('album'); })], ['沉浸瀏覽', run(function () { cmp.setMode('imm'); })],
      ['更換封面', go({ sheet: 'cover' })], ['角色動態設定', run(out.t.rules)], ['主題與樣式', run(out.t.theme)]].concat(out.t.live ? [['ANGEL.NET 動態廣場', run(function () { out.t.angel(); })], ['舊版社團', run(out.t.clubs)]] : []);
    return { on: true, rows: L.map(function (r) { return { n: r[0], go: r[1] }; }), close: function () { cmp.setState({ wxAs: '' }); } };
  }

  var OFF = { on: false, feed: false, bar: false, album: { on: false, rows: [] }, detail: { on: false, likes: [], cms: [] }, as: { on: false, rows: [] }, sts: [] };
  function vals(cmp, out) {
    if (window.YWMomSo) window.YWMomSo.draw(cmp, out);   // Instagram、X（os/moments-social.js）；其他排版只記沒看的數字
    if (!green()) return window.YWMomSo && window.YWMomSo.on() ? Object.assign({}, OFF, { detail: cmp.state.sheet === 'post' ? detail(cmp) : OFF.detail, as: cmp.state.wxAs ? sheet(cmp, cmp.state.wxAs, out) : OFF.as }) : OFF;
    var s = cmp.state, d = s.data, feed = s.mode === 'time' && s.filter === 'all';
    cmp.__wxPc = out.pc;
    var who = s.page === 'me' && s.ptab === 'posts' ? 'me' : s.filter !== 'all' && s.mode === 'time' && !s.page ? s.filter : '';
    var me = cmp.face('me');
    out.rootCls += ' wxm' + (s.mode === 'time' ? ' wxm-time' : '') + (s.sheet === 'post' ? ' wxm-dt' : '');
    if (who === 'me' && out.pg) out.pg = Object.assign({}, out.pg, { on: false });   // 自己的動態那一頁換成按日期排的相冊
    return { on: true, feed: feed, bar: s.mode === 'time' && !who, barCls: 'wxm-bar' + (s.scy > 262 ? ' solid' : ''), name: out.pc.name, sig: d.sig, hasSig: !!d.sig, cover: out.pc.cover, mark: me.mark, color: me.color, ink: me.ink,
      openMe: function () { cmp.setState({ page: 'me', ptab: 'posts' }); }, coverGo: function () { cmp.setState({ sheet: 'cover' }); }, pub: function () { cmp.openComp(); }, more: function () { cmp.setState({ wxAs: 'feed' }); },
      un: d.unread || 0, hasUn: (d.unread || 0) > 0, notes: out.t.notes, sts: out.stories, hasSts: out.stories.length > 0, back: function () { if (window.WOS && window.WOS.back) window.WOS.back(); else history.back(); },
      album: who ? album(cmp, who) : OFF.album, detail: s.sheet === 'post' ? detail(cmp) : OFF.detail, as: s.wxAs ? sheet(cmp, s.wxAs, out) : OFF.as };
  }

  // 兩個小點：打開「讚／評論」那條黑色的小列（原本是「更多選項」，收進小列的最後一顆）
  function shut(but) { Array.prototype.forEach.call(document.querySelectorAll('article[data-wxp]'), function (a) { if (a !== but) a.removeAttribute('data-wxp'); }); }
  document.addEventListener('click', function (e) {
    if (!green() || !e.target.closest) return;
    var dots = e.target.closest('.wxm article.card .ch > .ib');
    if (dots) {
      if (dots.__more) { dots.__more = false; return; }
      var a = dots.closest('article');
      e.preventDefault(); e.stopPropagation(); shut(a); a.toggleAttribute('data-wxp'); return;
    }
    var act = e.target.closest('.wxm article[data-wxp] .acts .act');
    if (act && !act.nextElementSibling) {   // 最後一顆＝更多
      e.preventDefault(); e.stopPropagation(); shut();
      var ib = act.closest('article').querySelector('.ch > .ib'); ib.__more = true; ib.click(); return;
    }
    setTimeout(shut, 0);
  }, true);
  window.addEventListener('wcs:change', function () { shut(); });
  window.YWMomWx = { vals: vals, on: green };
})();
