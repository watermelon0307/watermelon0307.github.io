/* 角色手機 CHARACTER PHONE · 裝在手機裡的 App
 * 每個 App：CharPhone.app(id, { tabs?, quick?, views: { 名稱(ctx, p) → { title, html, right?, cls?, bar?, after?, tick? } }, act?, input? })
 * 畫面上的元素用 data-go（往下一層）、data-tab、data-open（跳到別的 App）、data-act（交給 act）。
 * 內容全部來自 charphone-engine.js 生成的虛構資料；只有標了「餘溫」的（你們的對話、ANGEL.NET 貼文、TA 傳過的照片）是餘溫裡的真資料。
 */
(function () {
  'use strict';
  var P = window.CharPhone, E = P.E, A = P.A, esc = P.esc, svg = A.svg, hm = P.hm, md = P.md, WD = P.WD, money = P.money, when = P.when, dayLabel = P.dayLabel, p2 = P.p2;
  var DAY = 864e5;

  // ---------- 共用零件 ----------
  function none(ic, t, s) { return '<div class="cp-none">' + svg(ic) + '<b>' + esc(t) + '</b>' + (s ? '<small>' + esc(s) + '</small>' : '') + '</div>'; }
  function priv(s) { return '<div class="cp-priv">' + svg('eyeoff') + '<b>TA 沒有分享這部分</b><small>' + esc(s || '這裡沒有任何方法可以打開。') + '</small></div>'; }
  function sec(t, r) { return '<h2 class="cp-sec"><span>' + esc(t) + '</span>' + (r ? '<small>' + r + '</small>' : '') + '</h2>'; }
  function real(t) { return '<em class="cp-real">' + esc(t || '餘溫') + '</em>'; }
  function who(st, id) { for (var i = 0; i < st.contacts.length; i++) if (st.contacts[i].id === id) return st.contacts[i]; return { id: id, name: '不明', rel: '', hue: 0 }; }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function groupDay(list) { var out = [], cur = null; list.forEach(function (x) { var k = E.dayKey(x.t); if (!cur || cur.k !== k) { cur = { k: k, t: x.t, items: [] }; out.push(cur); } cur.items.push(x); }); return out; }
  function full(t) { var d = new Date(t); return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日　週' + WD[d.getDay()] + '　' + hm(t); }
  /** 同一件事在別的 App 留下的紀錄（點了會跳過去） */
  function rel(ctx, ev, selfApp, selfId) {
    var st = ctx.st, ins = P.installed(), list = E.related(st, ev).filter(function (x) { return ins.indexOf(x.app) >= 0 && !(x.app === selfApp && (x.id === selfId || !x.id)); }), EV = st.ev[ev];
    if (!list.length) return '';
    var h = '<section class="cp-rel">' + sec('同一件事', EV ? esc(EV.title) : '');
    list.slice(0, 6).forEach(function (x) { h += '<button type="button" class="cp-relrow" data-open="' + x.app + '" data-view="' + x.view + '" data-id="' + esc(x.id) + '">' + A.icon(x.app, ctx.th, st.seed) + '<span><small>' + esc(P.appName(x.app)) + '・' + esc(x.label) + '</small><b>' + esc(x.text) + '</b></span>' + svg('chev') + '</button>'; });
    return h + '</section>';
  }
  function bubbles(msgs, st, linkApp) {
    var h = '', last = '';
    msgs.forEach(function (m) {
      var k = E.dayKey(m.t); if (k !== last) { h += '<div class="cp-bday">' + dayLabel(m.t) + '</div>'; last = k; }
      var lk = ''; if (m.ev && linkApp) { var r = E.related(st, m.ev).filter(function (x) { return x.app !== 'msg' && P.installed().indexOf(x.app) >= 0; })[0]; if (r) lk = '<button type="button" class="cp-blink" data-open="' + r.app + '" data-view="' + r.view + '" data-id="' + esc(r.id) + '">' + esc(r.label) + svg('chev') + '</button>'; }
      h += '<div class="cp-bub' + (m.me ? ' me' : '') + '"><p>' + esc(m.x) + '</p><time>' + hm(m.t) + '</time>' + lk + '</div>';
    });
    return h;
  }

  // ================= 訊息 =================
  var KIND = { voice: '語音訊息', image: '圖片', sticker: '貼圖', call: '通話', action: '動作', share: '分享' };
  function realText(m) { var c = String(m.content || '').replace(/\s+/g, ' ').trim(); return m.kind === 'text' || !KIND[m.kind] ? c : '〔' + KIND[m.kind] + '〕' + (c && c.length < 60 && !/^[\/{\[]/.test(c) ? c : ''); }
  P.app('msg', {
    quick: [['和你的對話', 'real'], ['全部對話', 'main']],
    views: {
      main: function (ctx) {
        var st = ctx.st, R = ctx.real, you = who(st, 'you'), h = '<div class="cp-list msg">';
        var sub = !ctx.live ? '你們的對話在餘溫裡。從餘溫打開這個 App 才看得到。' : R.state === 'loading' ? '正在讀取你們的對話…' : R.msgs && R.msgs.length ? realText(R.msgs[R.msgs.length - 1]) : '你們還沒有聊過天。';
        h += '<button type="button" class="cp-row pin" data-go="real">' + P.avatar(you) + '<span class="tx"><b>' + esc(you.name) + ' ' + real('餘溫・真實對話') + '</b><small>' + esc(sub) + '</small></span><span class="meta">' + (R.msgs && R.msgs.length ? when(R.msgs[R.msgs.length - 1].createdAt) : '') + '</span></button>';
        st.threads.slice().sort(function (a, b) { return b.msgs[b.msgs.length - 1].t - a.msgs[a.msgs.length - 1].t; }).forEach(function (th) {
          var c = who(st, th.c), m = th.msgs[th.msgs.length - 1];
          h += '<button type="button" class="cp-row" data-go="thread" data-id="' + th.id + '">' + P.avatar(c) + '<span class="tx"><b>' + esc(c.name) + '</b><small>' + (c.priv ? svg('lock') + 'TA 沒有分享這段對話' : esc((m.me ? 'TA：' : '') + m.x)) + '</small></span><span class="meta">' + when(m.t) + '</span></button>';
        });
        return { title: '訊息', html: h + '</div><p class="cp-foot">除了最上面那一則，這些對話都是依角色設定生成的。</p>' };
      },
      thread: function (ctx, p) {
        var st = ctx.st, th = byId(st.threads, p.id); if (!th) return { title: '訊息', html: none('msg', '找不到這段對話') };
        var c = who(st, th.c);
        if (c.priv) return { title: c.name, html: priv('這段對話 TA 沒有公開。') };
        return { title: c.name, cls: 'chat', right: c.grp === 'sys' ? '' : '<button type="button" data-open="contacts" data-view="person" data-id="' + c.id + '" aria-label="聯絡人資料">' + svg('contacts') + '</button>', html: bubbles(th.msgs, st, true) + '<p class="cp-foot">這是 TA 的手機：可以看，不能替 TA 傳訊息。</p>', after: function (b) { b.scrollTop = b.scrollHeight; } };
      },
      real: function (ctx) {
        var st = ctx.st, R = ctx.real, you = who(st, 'you'), h = '';
        if (!ctx.live) h = none('msg', '這裡只顯示真實對話', '現在沒有連上餘溫，所以是空的。請從餘溫主畫面打開這個 App。');
        else if (R.state === 'loading') h = none('msg', '正在讀取…');
        else if (!R.msgs || !R.msgs.length) h = none('msg', '你們還沒有聊過天', '在餘溫跟 TA 說第一句話，之後就會出現在這裡。') + '<div class="cp-cta"><button type="button" class="cp-btn2" data-act="chat">' + svg('out') + '去餘溫聊天</button></div>';
        else {
          h = '<p class="cp-realnote">' + real('餘溫') + '這是你們在餘溫裡的真實對話，最近 ' + R.msgs.length + ' 則。</p>' + bubbles(R.msgs.map(function (m) { return { t: m.createdAt, me: m.sender !== 'user', x: realText(m) }; }), st, false) + '<div class="cp-cta"><button type="button" class="cp-btn2" data-act="chat">' + svg('out') + '回到餘溫繼續聊</button></div>';
        }
        return { title: you.name, cls: 'chat', html: h, after: function (b) { b.scrollTop = b.scrollHeight; } };
      }
    },
    act: function (a, el, ctx) { if (a === 'chat') ctx.goChat(); }
  });

  // ================= 電話 =================
  function callRow(st, c0) { var c = who(st, c0.c); return '<button type="button" class="cp-row call ' + c0.dir + '" data-go="log" data-id="' + c0.id + '"><i class="dir">' + svg(c0.dir === 'in' ? 'arrin' : c0.dir === 'out' ? 'arrout' : 'miss') + '</i><span class="tx"><b>' + esc(c.name) + '</b><small>' + (c0.dir === 'miss' ? '未接' : (c0.dir === 'in' ? '來電' : '撥出') + '・' + P.dur(c0.dur)) + '</small></span><span class="meta">' + when(c0.t) + '</span></button>'; }
  P.app('call', {
    tabs: [['recent', '最近', 'clock'], ['missed', '未接', 'miss']], quick: [['未接來電', 'missed']],
    views: {
      recent: function (ctx) { var st = ctx.st, l = st.calls.slice().reverse(); return { title: '電話', html: l.length ? '<div class="cp-list">' + l.map(function (c) { return callRow(st, c); }).join('') + '</div>' : none('call', '沒有通話紀錄') }; },
      missed: function (ctx) { var st = ctx.st, l = st.calls.filter(function (c) { return c.dir === 'miss'; }).reverse(); return { title: '未接', html: l.length ? '<div class="cp-list">' + l.map(function (c) { return callRow(st, c); }).join('') + '</div>' : none('miss', '沒有未接來電') }; },
      log: function (ctx, p) {
        var st = ctx.st, c0 = byId(st.calls, p.id); if (!c0) return { title: '通話', html: none('call', '找不到這筆通話') };
        var c = who(st, c0.c), all = st.calls.filter(function (x) { return x.c === c0.c; }).reverse(), th = st.threads.filter(function (t) { return t.c === c.id; })[0];
        var h = '<div class="cp-hero">' + P.avatar(c, 'xl') + '<b>' + esc(c.name) + '</b><small>' + esc(c.rel) + '</small></div><div class="cp-kv"><div><small>這一通</small><b>' + (c0.dir === 'miss' ? '未接來電' : (c0.dir === 'in' ? '來電' : '撥出') + '　' + P.dur(c0.dur)) + '</b></div><div><small>時間</small><b>' + full(c0.t) + '</b></div></div>';
        h += '<div class="cp-acts">' + (th ? '<button type="button" class="cp-btn2" data-open="msg" data-view="thread" data-id="' + th.id + '">' + svg('msg') + '訊息</button>' : '') + '<button type="button" class="cp-btn2" data-open="contacts" data-view="person" data-id="' + c.id + '">' + svg('contacts') + '聯絡人</button></div>';
        h += sec('和 ' + c.name + ' 的通話', all.length + ' 通') + '<div class="cp-list">' + all.map(function (x) { return '<div class="cp-row static call ' + x.dir + '"><i class="dir">' + svg(x.dir === 'in' ? 'arrin' : x.dir === 'out' ? 'arrout' : 'miss') + '</i><span class="tx"><b>' + dayLabel(x.t) + '　' + hm(x.t) + '</b><small>' + (x.dir === 'miss' ? '未接' : P.dur(x.dur)) + '</small></span></div>'; }).join('') + '</div>';
        return { title: '通話紀錄', html: h + rel(ctx, c0.ev, 'call', c0.id) };
      }
    }
  });

  // ================= 聯絡人 =================
  var GRP = [['pin', '置頂'], ['family', '家人'], ['friend', '朋友'], ['work', '工作'], ['sys', '系統簡訊']];
  function contactList(st, q) {
    var h = '';
    GRP.forEach(function (g) {
      var l = st.contacts.filter(function (c) { return c.grp === g[0] && (!q || (c.name + c.rel).toLowerCase().indexOf(q) >= 0); }); if (!l.length) return;
      h += sec(g[1], l.length + '') + '<div class="cp-list">' + l.map(function (c) { return '<button type="button" class="cp-row" data-go="person" data-id="' + c.id + '">' + P.avatar(c) + '<span class="tx"><b>' + esc(c.name) + (c.you ? ' ' + real('你') : '') + '</b><small>' + esc(c.rel) + '</small></span>' + svg('chev') + '</button>'; }).join('') + '</div>';
    });
    return h || none('search', '找不到符合的聯絡人');
  }
  P.app('contacts', {
    quick: [['你在 TA 手機裡的名字', 'person']],
    views: {
      main: function (ctx) { var q = ctx.mem.q || ''; return { title: '聯絡人', html: '<label class="cp-search">' + svg('search') + '<input type="search" data-in="q" value="' + esc(q) + '" placeholder="搜尋 ' + (ctx.st.contacts.length) + ' 位聯絡人" aria-label="搜尋聯絡人" autocomplete="off"></label><div id="cpclist">' + contactList(ctx.st, q.toLowerCase()) + '</div>' }; },
      person: function (ctx, p) {
        var st = ctx.st, c = who(st, p.id || 'you'), calls = st.calls.filter(function (x) { return x.c === c.id; }), th = st.threads.filter(function (t) { return t.c === c.id; })[0], h = '<div class="cp-hero">' + P.avatar(c, 'xl') + '<b>' + esc(c.name) + '</b><small>' + esc(c.rel) + '</small></div>';
        if (c.you) {
          h += '<div class="cp-kv"><div><small>這是你</small><b>TA 在手機裡叫你「' + esc(c.name) + '」</b></div><div><small>對話</small><b>' + (ctx.real.msgs ? '餘溫裡最近 ' + ctx.real.msgs.length + ' 則' : ctx.live ? '還沒有聊過' : '沒有連上餘溫') + '</b></div></div><div class="cp-acts"><button type="button" class="cp-btn2" data-open="msg" data-view="real">' + svg('msg') + '看你們的對話</button></div>';
          return { title: '聯絡人', html: h };
        }
        h += '<div class="cp-kv"><div><small>號碼</small><b class="dim">' + svg('eyeoff') + 'TA 沒有分享</b></div><div><small>通話</small><b>' + calls.length + ' 通</b></div><div><small>訊息</small><b>' + (th ? (c.priv ? '有，但沒有分享內容' : th.msgs.length + ' 則') : '沒有') + '</b></div><div><small>來源</small><b>' + (c.src === 'persona' ? '角色設定裡的社交圈' : '依角色設定生成') + '</b></div></div>';
        h += '<div class="cp-acts">' + (th ? '<button type="button" class="cp-btn2" data-open="msg" data-view="thread" data-id="' + th.id + '">' + svg('msg') + '訊息</button>' : '') + (calls.length ? '<button type="button" class="cp-btn2" data-open="call" data-view="log" data-id="' + calls[calls.length - 1].id + '">' + svg('call') + '通話紀錄</button>' : '') + '</div>';
        return { title: '聯絡人', html: h };
      }
    },
    input: function (n, el, ctx) { if (n === 'q') { ctx.mem.q = el.value; var box = document.getElementById('cpclist'); if (box) box.innerHTML = contactList(ctx.st, el.value.trim().toLowerCase()); } }
  });

  // ================= 相冊 =================
  var KINDN = { cafe: '桌上的咖啡', dessert: '甜點', food: '一餐', place: '店裡', sky: '天空', sea: '海邊', street: '街景', rain: '雨天的街', plant: '窗邊的植物', game: '遊戲畫面', art: '作品', vanity: '梳妝台', desk: '桌面' };
  function thumb(ctx, p, cls) { return '<button type="button" class="ph ' + (cls || '') + '" data-go="photo" data-id="' + p.id + '" aria-label="' + esc(p.cap) + '"><img src="' + A.photo(p, ctx.arch, 150) + '" alt="" loading="lazy"></button>'; }
  P.app('photos', {
    tabs: [['lib', '圖庫', 'grid'], ['albums', '相簿', 'photos']], quick: [['最近的照片', 'lib'], ['TA 傳給你的', 'sent']],
    views: {
      lib: function (ctx) {
        var st = ctx.st, l = st.photos.slice().reverse(), h = '';
        if (!l.length) return { title: '圖庫', html: none('photos', '相冊是空的', 'TA 還沒有拍任何東西。') };
        var now = Date.now(), gs = [], cur = null;
        l.forEach(function (p) { var d = new Date(p.t), k = now - p.t < 7 * DAY ? '最近七天' : d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月'; if (!cur || cur.k !== k) { cur = { k: k, items: [] }; gs.push(cur); } cur.items.push(p); });
        gs.forEach(function (g) { h += '<h2 class="cp-phday">' + g.k + '<small>' + g.items.length + ' 張</small></h2><div class="cp-phgrid">' + g.items.map(function (p) { return thumb(ctx, p); }).join('') + '</div>'; });
        return { title: '圖庫', cls: 'photos', html: h + '<p class="cp-foot">' + l.length + ' 張。畫面是依拍攝內容用程式畫出來的，不是真的照片。</p>' };
      },
      albums: function (ctx) {
        var st = ctx.st, R = ctx.real, places = {}, h = '<div class="cp-albums">';
        st.photos.forEach(function (p) { if (p.place) (places[p.place] = places[p.place] || []).push(p); });
        function alb(view, id, title, n, cover, tag) { return '<button type="button" class="cp-alb" data-go="' + view + '"' + (id ? ' data-id="' + esc(id) + '"' : '') + '><span class="cv">' + cover + '</span><b>' + esc(title) + (tag || '') + '</b><small>' + n + '</small></button>'; }
        var last = st.photos[st.photos.length - 1];
        h += alb('lib', '', '最近項目', st.photos.length + ' 張', last ? '<img src="' + A.photo(last, ctx.arch, 150) + '" alt="">' : svg('photos'));
        h += alb('sent', '', '傳給你的', !ctx.live ? '沒有連上餘溫' : R.photos ? R.photos.length + ' 張' : '讀取中', R.photos && R.photos[0] ? '<img src="' + esc(P.asset(R.photos[0].url)) + '" alt="">' : svg('heart'), ' ' + real());
        Object.keys(places).sort(function (a, b) { return places[b].length - places[a].length; }).slice(0, 6).forEach(function (k) { var a = places[k]; h += alb('place', k, k, a.length + ' 張', '<img src="' + A.photo(a[a.length - 1], ctx.arch, 150) + '" alt="">'); });
        h += alb('hidden', '', '已隱藏', st.hid + ' 張', svg('eyeoff'));
        return { title: '相簿', html: h + '</div>' };
      },
      place: function (ctx, p) { var l = ctx.st.photos.filter(function (x) { return x.place === p.id; }).reverse(); return { title: p.id, cls: 'photos', html: '<div class="cp-phgrid">' + l.map(function (x) { return thumb(ctx, x); }).join('') + '</div>' }; },
      hidden: function (ctx) { return { title: '已隱藏', html: priv('有 ' + ctx.st.hid + ' 張照片 TA 收起來了。這裡不會顯示，也沒有解鎖的方法。') }; },
      sent: function (ctx) {
        var R = ctx.real;
        if (!ctx.live) return { title: '傳給你的', html: none('heart', '這裡只放真的照片', '現在沒有連上餘溫，所以是空的。') };
        if (!R.photos) return { title: '傳給你的', html: none('heart', R.state === 'loading' ? '正在讀取…' : '讀不到 TA 傳過的照片') };
        if (!R.photos.length) return { title: '傳給你的', html: none('heart', 'TA 還沒有傳過照片給你') };
        return { title: '傳給你的', cls: 'photos', html: '<p class="cp-realnote">' + real() + 'TA 在餘溫的聊天裡傳給你的照片。</p><div class="cp-phgrid">' + R.photos.map(function (x, i) { return '<button type="button" class="ph" data-go="sentp" data-i="' + i + '" aria-label="' + esc(x.caption || '照片') + '"><img src="' + esc(P.asset(x.url)) + '" alt="" loading="lazy"></button>'; }).join('') + '</div>' };
      },
      sentp: function (ctx, p) { var x = (ctx.real.photos || [])[+p.i]; if (!x) return { title: '照片', html: none('photos', '找不到這張照片') }; return { title: md(x.createdAt), cls: 'photo', html: '<figure class="cp-photo"><img src="' + esc(P.asset(x.url)) + '" alt=""><figcaption><b>' + esc(x.caption || '（沒有說明）') + '</b><small>' + real() + full(x.createdAt) + '</small></figcaption></figure><div class="cp-cta"><button type="button" class="cp-btn2" data-act="chat">' + svg('out') + '回到餘溫的聊天</button></div>' }; },
      photo: function (ctx, p) {
        var st = ctx.st, x = byId(st.photos, p.id); if (!x) return { title: '照片', html: none('photos', '找不到這張照片') };
        var i = st.photos.indexOf(x), prev = st.photos[i + 1], next = st.photos[i - 1];
        var h = '<figure class="cp-photo"><img src="' + A.photo(x, ctx.arch, 480) + '" alt=""><div class="cp-phnav">' + (prev ? '<button type="button" data-act="to" data-id="' + prev.id + '" aria-label="較新的一張">' + svg('back') + '</button>' : '<span></span>') + (next ? '<button type="button" data-act="to" data-id="' + next.id + '" aria-label="較舊的一張">' + svg('chev') + '</button>' : '<span></span>') + '</div><figcaption><b>' + esc(x.cap) + '</b><small>' + full(x.t) + (x.place ? '　' + svg('pin') + esc(x.place) : '') + '</small><small class="how">拍的是：' + (KINDN[x.kind] || '日常') + '（' + (x.night ? '晚上' : '白天') + '）。這張畫面是程式依內容畫出來的。</small></figcaption></figure>';
        return { title: dayLabel(x.t), cls: 'photo', html: h + rel(ctx, x.ev, 'photos', x.id) };
      }
    },
    act: function (a, el, ctx) { if (a === 'to') { var s = P.S.stacks.photos; s[s.length - 1].p = { id: el.getAttribute('data-id') }; ctx.refresh(); } else if (a === 'chat') ctx.goChat(); }
  });

  // ================= 備忘錄 =================
  function noteBody(n, live) {
    return String(n.body || '').split('\n').map(function (ln, i) {
      var m = /^([□☑])\s?(.*)$/.exec(ln);
      if (m) return live ? '<button type="button" class="ck' + (m[1] === '☑' ? ' on' : '') + '" data-act="tick" data-i="' + i + '" role="checkbox" aria-checked="' + (m[1] === '☑') + '"><i>' + svg('check') + '</i><span>' + esc(m[2]) + '</span></button>' : '<span class="ckl' + (m[1] === '☑' ? ' on' : '') + '">' + esc(m[2]) + '</span>';
      return '<p>' + (esc(ln) || '&nbsp;') + '</p>';
    }).join('');
  }
  P.app('notes', {
    quick: [['最新的一則', 'latest']],
    views: {
      main: function (ctx) {
        var st = ctx.st, l = st.notes.slice().sort(function (a, b) { return (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || b.t - a.t; }), h = '<div class="cp-notes">';
        l.forEach(function (n) {
          h += '<button type="button" class="cp-note c' + (n.color || 0) + (n.lock ? ' lock' : '') + '" style="--r:' + (n.rot || 0) + 'deg" data-go="note" data-id="' + n.id + '">' + (n.pin ? '<i class="pin"></i>' : '') + '<b>' + (n.lock ? svg('lock') + '已上鎖' : esc(n.title)) + '</b><span class="bd">' + (n.lock ? 'TA 沒有分享這部分' : noteBody(n, false)) + '</span><time>' + md(n.t) + '</time></button>';
        });
        return { title: '備忘錄', cls: 'notesv', right: '<span class="cnt">' + l.length + ' 則</span>', html: h + '</div>' };
      },
      latest: function (ctx) { var l = ctx.st.notes.filter(function (n) { return !n.lock; }).sort(function (a, b) { return b.t - a.t; }); return P.apps.notes.views.note(ctx, { id: l[0] && l[0].id }); },
      note: function (ctx, p) {
        var n = byId(ctx.st.notes, p.id); if (!n) return { title: '備忘錄', html: none('notes', '找不到這則備忘錄') };
        if (n.lock) return { title: '已上鎖', html: priv('這則備忘錄上了鎖，TA 沒有公開。這裡沒有解鎖的方法。') };
        return { title: '', cls: 'paper c' + (n.color || 0), html: '<article class="cp-paper"><time>' + full(n.t) + '</time><h2>' + esc(n.title) + '</h2><div class="bd">' + noteBody(n, true) + '</div></article>' + rel(ctx, n.ev, 'notes', n.id) };
      }
    },
    act: function (a, el, ctx) {
      if (a !== 'tick') return; var s = P.S.stacks.notes, id = s[s.length - 1].p.id || (ctx.st.notes.filter(function (n) { return !n.lock; }).sort(function (x, y) { return y.t - x.t; })[0] || {}).id, n = byId(ctx.st.notes, id); if (!n) return;
      var lines = n.body.split('\n'), i = +el.getAttribute('data-i'); lines[i] = (lines[i].charAt(0) === '□' ? '☑' : '□') + lines[i].slice(1); n.body = lines.join('\n'); ctx.save(); ctx.refresh();
    }
  });

  // ================= 日曆 =================
  var KC = { work: 'w', cafe: 'c', walk: 'k', create: 'r', bday: 'b' };
  P.app('cal', {
    quick: [['今天的行程', 'main']],
    views: {
      main: function (ctx) {
        var st = ctx.st, now = Date.now(), M = ctx.mem; if (!M.ym) { var d0 = new Date(now); M.ym = [d0.getFullYear(), d0.getMonth()]; M.sel = E.dayKey(now); }
        var first = new Date(M.ym[0], M.ym[1], 1), start = first.getDay(), days = new Date(M.ym[0], M.ym[1] + 1, 0).getDate(), today = E.dayKey(now), h = '<div class="cp-cal"><header><button type="button" data-act="mon" data-d="-1" aria-label="上個月">' + svg('back') + '</button><b>' + M.ym[0] + ' 年 ' + (M.ym[1] + 1) + ' 月</b><button type="button" data-act="mon" data-d="1" aria-label="下個月">' + svg('chev') + '</button></header><div class="wk">' + WD.map(function (w) { return '<span>' + w + '</span>'; }).join('') + '</div><div class="gd">';
        for (var i = 0; i < start; i++) h += '<span></span>';
        for (var d = 1; d <= days; d++) { var k = M.ym[0] + '-' + p2(M.ym[1] + 1) + '-' + p2(d), ag = E.agenda(st, k, now); h += '<button type="button" class="' + (k === today ? 'today ' : '') + (k === M.sel ? 'sel' : '') + '" data-act="day" data-k="' + k + '" aria-label="' + (M.ym[1] + 1) + ' 月 ' + d + ' 日，' + ag.length + ' 個行程"' + (k === M.sel ? ' aria-pressed="true"' : '') + '><b>' + d + '</b><i>' + ag.slice(0, 3).map(function (a) { return '<u class="' + (KC[a.kind] || 'o') + (a.past ? '' : ' f') + '"></u>'; }).join('') + '</i></button>'; }
        h += '</div></div>';
        var list = E.agenda(st, M.sel, now), ks = E.keyStart(M.sel), wx = E.weather(st.seed, M.sel);
        h += sec(dayLabel(ks + 12 * 36e5) + '　' + md(ks), wx.t + ' ' + wx.lo + '°–' + wx.hi + '°');
        if (!list.length) h += '<p class="cp-cal-none">這一天沒有行程。</p>';
        else h += '<div class="cp-agenda">' + list.map(function (a) { return '<button type="button" class="' + (KC[a.kind] || 'o') + (a.past ? '' : ' f') + '" data-go="event" data-id="' + esc(a.id) + '" data-k="' + M.sel + '"><time>' + (a.all ? '整天' : hm(a.t)) + '<small>' + (a.all || !a.dur ? '' : P.mins(a.dur)) + '</small></time><span><b>' + esc(a.title) + '</b><small>' + (a.past ? (a.place ? esc(a.place) : '已結束') : '已排好，還沒到') + '</small></span>' + svg('chev') + '</button>'; }).join('') + '</div>';
        return { title: '日曆', right: '<button type="button" data-act="today">今天</button>', html: h };
      },
      event: function (ctx, p) {
        var st = ctx.st, now = Date.now(), a = byId(st.cal, p.id), ag = null;
        if (a) ag = { t: a.t, dur: a.dur, title: a.title, place: a.place, ev: a.ev, past: true, kind: a.kind };
        else if (p.k) ag = E.agenda(st, p.k, now).filter(function (x) { return x.id === p.id; })[0];
        if (!ag) return { title: '行程', html: none('cal', '找不到這個行程') };
        var h = '<div class="cp-evhead ' + (KC[ag.kind] || 'o') + '"><small>' + (ag.past ? '已發生' : '還沒發生') + '</small><h2>' + esc(ag.title) + '</h2><p>' + (ag.all ? md(ag.t) + '　整天' : full(ag.t) + (ag.dur ? '　約 ' + P.mins(ag.dur) : '')) + '</p>' + (ag.place ? '<p>' + svg('pin') + esc(ag.place) + '</p>' : '') + '</div>';
        if (!ag.past) h += '<p class="cp-foot">這是 TA 排好的事。時間到了之後，相關的照片、消費才會出現在其他 App。</p>';
        return { title: '行程', html: h + rel(ctx, ag.ev, 'cal', p.id) };
      }
    },
    act: function (a, el, ctx) {
      var M = ctx.mem, now = Date.now();
      if (a === 'mon') { var m = M.ym[1] + (+el.getAttribute('data-d')), y = M.ym[0]; if (m < 0) { m = 11; y--; } else if (m > 11) { m = 0; y++; } M.ym = [y, m]; M.sel = y + '-' + p2(m + 1) + '-01'; if (E.dayKey(now).slice(0, 7) === M.sel.slice(0, 7)) M.sel = E.dayKey(now); }
      else if (a === 'day') M.sel = el.getAttribute('data-k');
      else if (a === 'today') { var d = new Date(now); M.ym = [d.getFullYear(), d.getMonth()]; M.sel = E.dayKey(now); }
      ctx.refresh();
    }
  });

  // ================= 音樂 =================
  function trackRow(st, tr, i, q, extra) { var cur = P.audio.state.cur && P.audio.state.cur.id === tr.id; return '<button type="button" class="cp-trk' + (cur ? ' cur' : '') + '" data-act="play" data-id="' + tr.id + '" data-q="' + q + '" data-i="' + i + '"><i class="n">' + (cur ? svg(P.audio.state.playing ? 'vol' : 'pause') : (i + 1)) + '</i><span class="tx"><b>' + esc(tr.title) + '</b><small>' + esc(tr.artist) + (extra ? '・' + extra : '') + '</small></span><time>' + P.dur(tr.dur) + '</time></button>'; }
  function mini() { var AU = P.audio.state; if (!AU.cur) return ''; return '<button type="button" class="cp-mini" data-tab="now"><span class="cv">' + A.cover(AU.cur.hue, AU.cur.id, P.S.st.arch) + '</span><span class="tx"><b>' + esc(AU.cur.title) + '</b><small>' + esc(AU.cur.artist) + '</small></span><i>' + svg(AU.playing ? 'vol' : 'pause') + '</i></button>'; }
  P.app('music', {
    tabs: [['now', '播放', 'play'], ['lists', '歌單', 'list'], ['recent', '最近', 'clock']], quick: [['歌單', 'lists'], ['最近播放', 'recent']],
    views: {
      now: function (ctx) {
        var st = ctx.st, AU = P.audio.state, last = st.music.recent[st.music.recent.length - 1], tr = AU.cur || (last && st.music.tracks[last.id]) || st.music.tracks[Object.keys(st.music.tracks)[0]], ok = P.audio.ok();
        var liked = st.music.liked.indexOf(tr.id) >= 0, pos = AU.cur ? P.audio.pos() : 0;
        var h = '<div class="cp-player"><div class="cv' + (AU.playing ? ' on' : '') + '" id="cpcv">' + A.cover(tr.hue, tr.id, st.arch) + '<i></i></div><div class="ti"><span><b>' + esc(tr.title) + '</b><small>' + esc(tr.artist) + '</small></span><button type="button" class="lk' + (liked ? ' on' : '') + '" data-act="like" data-id="' + tr.id + '" aria-label="喜歡" aria-pressed="' + liked + '">' + svg('heart') + '</button></div>' +
          '<button type="button" class="pg" data-act="seek" aria-label="播放進度" data-nog="1"><i id="cppg" style="width:' + (pos / tr.dur * 100) + '%"></i></button><div class="tm"><time id="cppos">' + P.dur(pos) + '</time><time>' + P.dur(tr.dur) + '</time></div>' +
          '<div class="ct"><button type="button" data-act="skip" data-d="-1" aria-label="上一首"' + (ok ? '' : ' disabled') + '>' + svg('prev') + '</button><button type="button" class="pp" data-act="toggle" data-id="' + tr.id + '" aria-label="' + (AU.playing ? '暫停' : '播放') + '"' + (ok ? '' : ' disabled') + '>' + svg(AU.playing ? 'pause' : 'play') + '</button><button type="button" data-act="skip" data-d="1" aria-label="下一首"' + (ok ? '' : ' disabled') + '>' + svg('next') + '</button></div>' +
          '<p class="nt">' + (ok ? (AU.cur ? '' : '上次聽到這首。') + '這些歌是虛構的，沒有真的錄音；按播放聽到的是依歌名即時合成的原創旋律。' : '這個瀏覽器不能合成聲音，這裡只顯示曲目資料，不會假裝在播放。') + '</p></div>';
        return { title: AU.playing ? '正在播放' : '播放器', cls: 'playerv', html: h, tick: function () { var a = P.audio, t = a.state.cur; if (!t) return; var e1 = document.getElementById('cppg'), e2 = document.getElementById('cppos'); if (e1) e1.style.width = (a.pos() / t.dur * 100) + '%'; if (e2) e2.textContent = P.dur(a.pos()); } };
      },
      lists: function (ctx) {
        var st = ctx.st, h = '<div class="cp-pls">';
        st.music.lists.forEach(function (L) { h += '<button type="button" class="cp-pl" data-go="list" data-id="' + L.id + '"><span class="cv">' + L.tracks.slice(0, 4).map(function (id) { var t = st.music.tracks[id]; return A.cover(t.hue, t.id, st.arch); }).join('') + '</span><b>' + esc(L.name) + '</b><small>' + esc(L.desc || '') + (L.desc ? '・' : '') + L.tracks.length + ' 首</small></button>'; });
        h += '<button type="button" class="cp-pl liked" data-go="list" data-id="liked"><span class="cv one">' + svg('heart') + '</span><b>喜歡的歌</b><small>' + st.music.liked.length + ' 首</small></button></div>';
        return { title: '歌單', html: h + mini() };
      },
      list: function (ctx, p) {
        var st = ctx.st, L = p.id === 'liked' ? { id: 'liked', name: '喜歡的歌', desc: '按過愛心的', tracks: st.music.liked } : byId(st.music.lists, p.id); if (!L) return { title: '歌單', html: none('music', '找不到這張歌單') };
        var tot = 0; L.tracks.forEach(function (id) { tot += st.music.tracks[id].dur; });
        return { title: '歌單', html: '<div class="cp-plhead"><span class="cv">' + L.tracks.slice(0, 4).map(function (id) { var t = st.music.tracks[id]; return A.cover(t.hue, t.id, st.arch); }).join('') + '</span><span><b>' + esc(L.name) + '</b><small>' + esc(L.desc || '') + '</small><small>' + L.tracks.length + ' 首・' + P.mins(tot / 60) + '</small></span></div><div class="cp-trks">' + L.tracks.map(function (id, i) { return trackRow(st, st.music.tracks[id], i, L.id); }).join('') + '</div>' + mini() };
      },
      recent: function (ctx) {
        var st = ctx.st, l = st.music.recent.slice().reverse().slice(0, 40), h = '';
        if (!l.length) return { title: '最近播放', html: none('music', '最近沒有聽歌') };
        groupDay(l).forEach(function (g) { h += sec(dayLabel(g.t), g.items.length + ' 首') + '<div class="cp-trks">' + g.items.map(function (x, i) { return trackRow(st, st.music.tracks[x.id], i, 'one', hm(x.t) + (x.you ? '・你剛剛在這裡播的' : '')); }).join('') + '</div>'; });
        return { title: '最近播放', html: h + mini() };
      }
    },
    act: function (a, el, ctx, e) {
      var st = ctx.st, AU = P.audio, id = el.getAttribute('data-id');
      if (a === 'play') { var q = el.getAttribute('data-q'), L = q === 'liked' ? st.music.liked : q === 'one' ? [id] : (byId(st.music.lists, q) || {}).tracks || [id], i = q === 'one' ? 0 : +el.getAttribute('data-i'); if (!AU.ok()) { ctx.toast('這個瀏覽器不能合成聲音'); } else AU.play(st.music.tracks[id], L, i); P.S.stacks.music = [{ view: 'now', p: {} }]; ctx.refresh(); }
      else if (a === 'toggle') { if (!AU.state.cur) AU.play(st.music.tracks[id], Object.keys(st.music.tracks), Math.max(0, Object.keys(st.music.tracks).indexOf(id))); else AU.toggle(); ctx.refresh(); }
      else if (a === 'skip') { if (!AU.state.cur) return; AU.skip(+el.getAttribute('data-d')); ctx.refresh(); }
      else if (a === 'seek') { var r = el.getBoundingClientRect(); if (AU.state.cur) { AU.seek((e.clientX - r.left) / r.width); ctx.refresh(); } }
      else if (a === 'like') { var k = st.music.liked.indexOf(id); if (k >= 0) st.music.liked.splice(k, 1); else st.music.liked.push(id); ctx.save(); ctx.refresh(); }
    }
  });

  // ================= 瀏覽器 =================
  function webList(ctx, q) {
    var st = ctx.st, tab = ctx.mem.tab || 'marks', h = '';
    if (tab === 'marks') {
      var m = st.web.marks.filter(function (x) { return !q || (x.title + x.site + x.desc).toLowerCase().indexOf(q) >= 0; });
      h = m.length ? '<div class="cp-marks">' + m.map(function (x) { return '<button type="button" class="cp-mark" data-go="page" data-id="' + x.id + '"><i style="--h:' + x.hue + '">' + esc(x.title.slice(0, 1)) + '</i><b>' + esc(x.title) + '</b><small>' + esc(x.site) + '</small></button>'; }).join('') + '</div>' : none('web', '沒有符合的書籤');
    } else {
      var l = st.web.hist.slice().reverse().filter(function (x) { return !q || x.q.toLowerCase().indexOf(q) >= 0; });
      if (!l.length) h = none('search', q ? '沒有符合的紀錄' : 'TA 沒有分享任何搜尋紀錄');
      else groupDay(l).forEach(function (g) { h += sec(dayLabel(g.t)) + '<div class="cp-list">' + g.items.map(function (x) { return '<button type="button" class="cp-row slim" data-go="q" data-id="' + x.id + '">' + svg('search') + '<span class="tx"><b>' + esc(x.q) + '</b></span><span class="meta">' + hm(x.t) + '</span></button>'; }).join('') + '</div>'; });
      h += '<div class="cp-priv slim">' + svg('eyeoff') + '<b>另有 ' + st.web.priv + ' 筆無痕紀錄</b><small>TA 沒有分享這部分。</small></div>';
    }
    return h;
  }
  P.app('web', {
    quick: [['搜尋紀錄', 'hist'], ['書籤', 'main']],
    views: {
      main: function (ctx) {
        var M = ctx.mem; M.tab = M.tab || 'marks';
        return { title: '瀏覽器', bar: false, cls: 'webv', html: '<div class="cp-url"><label>' + svg('search') + '<input type="search" data-in="q" value="' + esc(M.q || '') + '" placeholder="搜尋書籤與紀錄" aria-label="搜尋書籤與紀錄" autocomplete="off"></label></div><div class="cp-seg" role="tablist"><button type="button" role="tab" data-act="tab" data-t="marks" aria-selected="' + (M.tab === 'marks') + '">書籤</button><button type="button" role="tab" data-act="tab" data-t="hist" aria-selected="' + (M.tab === 'hist') + '">TA 願意分享的紀錄</button></div><div id="cpweb">' + webList(ctx, (M.q || '').toLowerCase()) + '</div><p class="cp-foot">這部虛擬手機沒有連上網路，只有 TA 留下的書籤與搜尋紀錄。</p>' };
      },
      hist: function (ctx) { ctx.mem.tab = 'hist'; return P.apps.web.views.main(ctx); },
      page: function (ctx, p) {
        var st = ctx.st, m = byId(st.web.marks, p.id); if (!m) return { title: '書籤', html: none('web', '找不到這個書籤') };
        var key = m.title.slice(0, 2), rl = st.web.hist.filter(function (x) { return x.q.indexOf(key) >= 0 || m.desc.split(/[、與的]/).some(function (w) { return w.length > 1 && x.q.indexOf(w) >= 0; }); }).reverse().filter(function (x, i, a) { for (var j = 0; j < i; j++) if (a[j].q === x.q) return false; return true; }).slice(0, 4);
        var h = '<div class="cp-page-top"><i style="--h:' + m.hue + '">' + esc(m.title.slice(0, 1)) + '</i><small>' + esc(m.site) + '</small></div><article class="cp-reader"><h2>' + esc(m.title) + '</h2><p>' + esc(m.desc) + '。</p><p class="dim">這是書籤的摘要卡：站名與網址都是虛構的（.example 不會連到任何真實網站）。</p></article>';
        if (rl.length) h += sec('TA 查過相關的事') + '<div class="cp-list">' + rl.map(function (x) { return '<button type="button" class="cp-row slim" data-go="q" data-id="' + x.id + '">' + svg('search') + '<span class="tx"><b>' + esc(x.q) + '</b></span><span class="meta">' + when(x.t) + '</span></button>'; }).join('') + '</div>';
        return { title: '書籤', html: h };
      },
      q: function (ctx, p) {
        var st = ctx.st, x = byId(st.web.hist, p.id); if (!x) return { title: '搜尋', html: none('search', '找不到這筆紀錄') };
        var same = st.web.hist.filter(function (y) { return y.ev === x.ev && y.id !== x.id; });
        return { title: '搜尋紀錄', html: '<div class="cp-qhead">' + svg('search') + '<h2>' + esc(x.q) + '</h2><small>' + full(x.t) + '</small></div>' + (same.length ? sec('同一次還查了') + '<div class="cp-list">' + same.map(function (y) { return '<button type="button" class="cp-row slim" data-act="toq" data-id="' + y.id + '">' + svg('search') + '<span class="tx"><b>' + esc(y.q) + '</b></span></button>'; }).join('') + '</div>' : '') + '<p class="cp-foot">只留下 TA 查了什麼；搜尋結果沒有保存。</p>' };
      }
    },
    act: function (a, el, ctx) { if (a === 'tab') { ctx.mem.tab = el.getAttribute('data-t'); ctx.refresh(); } else if (a === 'toq') { var s = P.S.stacks.web; s[s.length - 1].p = { id: el.getAttribute('data-id') }; ctx.refresh(); } },
    input: function (n, el, ctx) { if (n === 'q') { ctx.mem.q = el.value; var b = document.getElementById('cpweb'); if (b) b.innerHTML = webList(ctx, el.value.trim().toLowerCase()); } }
  });

  // ================= 錢包 =================
  var CATI = { '餐飲': 'flame', '購物': 'shop', '交通': 'pin', '收入': 'inc', '轉帳': 'arrin' };
  function monthSum(st, now) { var d = new Date(now), m0 = new Date(d.getFullYear(), d.getMonth(), 1).getTime(), out = 0, inc = 0, cat = {}; st.wallet.tx.forEach(function (x) { if (x.t < m0) return; if (x.amt < 0) { out -= x.amt; cat[x.cat] = (cat[x.cat] || 0) - x.amt; } else if (x.cat !== '轉帳') inc += x.amt; }); return { out: out, inc: inc, cat: cat }; }
  P.app('wallet', {
    tabs: [['main', '明細', 'list'], ['stats', '統計', 'usage'], ['cards', '卡片', 'wallet']], quick: [['這個月花了多少', 'stats']],
    views: {
      main: function (ctx) {
        var st = ctx.st, now = Date.now(), ms = monthSum(st, now), l = st.wallet.tx.slice().sort(function (a, b) { return b.t - a.t; }), h = '<div class="cp-ledger-top"><small>可用餘額</small><b>' + money(st.wallet.bal) + '</b><div><span><small>本月支出</small>' + money(ms.out) + '</span><span><small>本月收入</small>' + money(ms.inc) + '</span></div></div><div class="cp-ledger">';
        groupDay(l).slice(0, 30).forEach(function (g) {
          var sum = 0; g.items.forEach(function (x) { if (x.amt < 0) sum -= x.amt; });
          h += '<h2><span>' + md(g.t) + '　週' + WD[new Date(g.t).getDay()] + '</span><small>' + (sum ? '支出 ' + money(sum) : '') + '</small></h2>';
          g.items.forEach(function (x) { h += '<button type="button" class="tx' + (x.amt > 0 ? ' in' : '') + '" data-go="tx" data-id="' + x.id + '"><i>' + svg(CATI[x.cat] || 'tag') + '</i><span><b>' + esc(x.title) + '</b><small>' + esc(x.cat) + (x.place ? '・' + esc(x.place) : '') + '　' + hm(x.t) + '</small></span><em>' + (x.amt > 0 ? '+' : '−') + Math.abs(x.amt).toLocaleString('en-US') + '</em></button>'; });
        });
        return { title: '錢包', cls: 'ledgerv', html: h + '</div>' };
      },
      stats: function (ctx) {
        var st = ctx.st, now = Date.now(), ms = monthSum(st, now), cats = Object.keys(ms.cat).sort(function (a, b) { return ms.cat[b] - ms.cat[a]; }), max = Math.max.apply(null, cats.map(function (c) { return ms.cat[c]; }).concat([1])), h = '<div class="cp-statbig"><small>' + (new Date(now).getMonth() + 1) + ' 月支出</small><b>' + money(ms.out) + '</b></div>' + sec('分類');
        h += '<div class="cp-bars">' + (cats.length ? cats.map(function (c) { return '<div><span>' + svg(CATI[c] || 'tag') + esc(c) + '</span><i><u style="width:' + (ms.cat[c] / max * 100) + '%"></u></i><b>' + money(ms.cat[c]) + '</b></div>'; }).join('') : '<p class="cp-cal-none">這個月還沒有支出。</p>') + '</div>' + sec('最近七天');
        var days = [], mx = 1; for (var i = 6; i >= 0; i--) { var k = E.dayKey(E.addDays(now, -i)), s = 0; st.wallet.tx.forEach(function (x) { if (x.amt < 0 && E.dayKey(x.t) === k) s -= x.amt; }); days.push([k, s]); if (s > mx) mx = s; }
        h += '<div class="cp-cols">' + days.map(function (d) { return '<div><b>' + (d[1] ? d[1].toLocaleString('en-US') : '0') + '</b><i><u style="height:' + Math.max(2, d[1] / mx * 100) + '%"></u></i><span>' + md(E.keyStart(d[0])) + '</span></div>'; }).join('') + '</div>';
        return { title: '統計', html: h };
      },
      cards: function (ctx) {
        var st = ctx.st, n = E.hash(st.seed + 'card');
        return { title: '卡片', html: '<div class="cp-cardsv"><div class="cp-bank a"><small>金融卡</small><b>•••• •••• •••• ••••</b><span>' + esc(st.p.name) + '</span></div><div class="cp-bank b"><small>電子票證</small><b>•••• ••••</b><span>餘額 ' + money(120 + n % 800) + '</span></div></div>' + priv('卡號、有效期限、密碼都沒有顯示。這是虛構的卡片，也不能用來付款。') };
      },
      tx: function (ctx, p) {
        var x = byId(ctx.st.wallet.tx, p.id); if (!x) return { title: '明細', html: none('wallet', '找不到這筆紀錄') };
        return { title: '明細', cls: 'rcptv', html: '<article class="cp-rcpt"><small>' + (x.amt > 0 ? '入帳' : '支出') + '</small><b>' + (x.amt > 0 ? '+' : '−') + money(Math.abs(x.amt)) + '</b><dl><dt>項目</dt><dd>' + esc(x.title) + '</dd><dt>分類</dt><dd>' + esc(x.cat) + '</dd>' + (x.place ? '<dt>地點</dt><dd>' + esc(x.place) + '</dd>' : '') + '<dt>時間</dt><dd>' + full(x.t) + '</dd></dl></article>' + rel(ctx, x.ev, 'wallet', x.id) };
      }
    }
  });

  // ================= 購物 =================
  function orderState(o, now) { var steps = [o.t, o.t + 6 * 36e5, o.eta - DAY, o.eta], i = 0; for (var k = 0; k < 4; k++) if (now >= steps[k]) i = k; return { i: i, steps: steps, name: ['已下單', '已出貨', '配送中', '已送達'][i] }; }
  P.app('shop', {
    tabs: [['favs', '收藏', 'heart'], ['orders', '訂單', 'box']], quick: [['訂單', 'orders'], ['收藏', 'favs']],
    views: {
      favs: function (ctx) { var st = ctx.st; return { title: '收藏', html: st.shop.favs.length ? '<div class="cp-goods">' + st.shop.favs.map(function (f) { return '<button type="button" class="cp-good" data-go="item" data-id="' + f.id + '"><span class="im">' + A.product(f.kind, f.hue, st.arch) + '</span><b>' + esc(f.name) + '</b><small>' + money(f.price) + '</small></button>'; }).join('') + '</div><p class="cp-foot">商品與價格都是虛構的。</p>' : none('heart', '沒有收藏的商品') }; },
      orders: function (ctx) {
        var st = ctx.st, now = Date.now(), l = st.shop.orders.slice().reverse();
        return { title: '訂單', html: l.length ? '<div class="cp-orders">' + l.map(function (o) { var s = orderState(o, now); return '<button type="button" class="cp-order s' + s.i + '" data-go="order" data-id="' + o.id + '"><span class="im">' + A.product(o.kind, o.hue, st.arch) + '</span><span class="tx"><b>' + esc(o.name) + '</b><small>' + md(o.t) + ' 下單・' + money(o.price) + '</small><i class="pg"><u style="width:' + ((s.i + 1) * 25) + '%"></u></i></span><em>' + s.name + '</em></button>'; }).join('') + '</div>' : none('box', '沒有訂單', 'TA 最近沒有在網路上買東西。') };
      },
      item: function (ctx, p) {
        var st = ctx.st, f = byId(st.shop.favs, p.id); if (!f) return { title: '商品', html: none('shop', '找不到這個商品') };
        var bought = st.shop.orders.filter(function (o) { return o.name === f.name; }).pop();
        return { title: '商品', html: '<div class="cp-item"><span class="im">' + A.product(f.kind, f.hue, st.arch) + '</span><h2>' + esc(f.name) + '</h2><b>' + money(f.price) + '</b><p>' + (bought ? 'TA 後來買了。' : '放在收藏裡，還沒買。') + '</p>' + (bought ? '<button type="button" class="cp-btn2" data-go="order" data-id="' + bought.id + '">' + svg('box') + '看訂單</button>' : '') + '</div><p class="cp-foot">這是 TA 的購物車：可以看，不能替 TA 下單。</p>' };
      },
      order: function (ctx, p) {
        var st = ctx.st, now = Date.now(), o = byId(st.shop.orders, p.id); if (!o) return { title: '訂單', html: none('box', '找不到這筆訂單') };
        var s = orderState(o, now), names = ['已下單', '已出貨', '配送中', '已送達'];
        var h = '<div class="cp-item sm"><span class="im">' + A.product(o.kind, o.hue, st.arch) + '</span><h2>' + esc(o.name) + '</h2><b>' + money(o.price) + '</b></div><ol class="cp-track">' + names.map(function (n, i) { return '<li class="' + (i <= s.i ? 'on' : '') + (i === s.i ? ' cur' : '') + '"><i></i><b>' + n + '</b><small>' + (i <= s.i ? md(s.steps[i]) + ' ' + hm(s.steps[i]) : i === 3 ? '預計 ' + md(o.eta) : '') + '</small></li>'; }).join('') + '</ol><div class="cp-kv"><div><small>訂單編號</small><b>' + o.no + '</b></div><div><small>下單時間</small><b>' + full(o.t) + '</b></div></div>';
        return { title: '訂單', html: h + rel(ctx, o.ev, 'shop', o.id) };
      }
    }
  });

  // ================= 天氣 =================
  var WXI = { sun: 'sun', cloud: 'cloud', over: 'cloud', rain: 'rain', shower: 'rain', wind: 'wind' };
  function tempAt(w, h) { var x = Math.cos((h - 14) / 24 * Math.PI * 2) * 0.5 + 0.5; return Math.round(w.lo + (w.hi - w.lo) * x); }
  P.app('weather', {
    quick: [['一週預報', 'main']],
    views: {
      main: function (ctx) {
        var st = ctx.st, now = Date.now(), M = ctx.mem, k0 = E.dayKey(now), w = E.weather(st.seed, k0), hr = new Date(now).getHours(), night = hr >= 18 || hr < 6, h = '<div class="cp-wx ' + w.k + (night ? ' night' : '') + '"><div class="top"><small>' + svg('pin') + esc(P.city()) + '</small><b>' + tempAt(w, hr) + '°</b><span>' + w.t + '　最高 ' + w.hi + '°　最低 ' + w.lo + '°</span></div><div class="hrs">';
        for (var i = 0; i < 12; i++) { var t = now + i * 36e5, hh = new Date(t).getHours(), wk = E.weather(st.seed, E.dayKey(t)), nn = hh >= 18 || hh < 6; h += '<div><small>' + (i ? hh + ' 時' : '現在') + '</small>' + svg(nn && wk.k === 'sun' ? 'moon' : WXI[wk.k]) + '<b>' + tempAt(wk, hh) + '°</b></div>'; }
        h += '</div><div class="week">';
        var lo = 99, hi = -99, ds = []; for (i = 0; i < 7; i++) { var k = E.dayKey(E.addDays(now, i)), d = E.weather(st.seed, k); ds.push([k, d]); lo = Math.min(lo, d.lo); hi = Math.max(hi, d.hi); }
        ds.forEach(function (x, j) { var d = x[1], open = M.day === x[0]; h += '<button type="button" class="' + (open ? 'open' : '') + '" data-act="day" data-k="' + x[0] + '" aria-expanded="' + open + '"><span>' + (j ? '週' + WD[new Date(E.keyStart(x[0])).getDay()] : '今天') + '</span>' + svg(WXI[d.k]) + '<small>' + (d.pop >= 30 ? d.pop + '%' : '') + '</small><em>' + d.lo + '°</em><i><u style="left:' + ((d.lo - lo) / (hi - lo) * 100) + '%;right:' + ((hi - d.hi) / (hi - lo) * 100) + '%"></u></i><em>' + d.hi + '°</em></button>'; if (open) h += '<div class="more"><span><small>天氣</small>' + d.t + '</span><span><small>降雨機率</small>' + d.pop + '%</span><span><small>濕度</small>' + d.hum + '%</span><span><small>風</small>' + d.wind + ' 級</span><span><small>紫外線</small>' + d.uv + '</span></div>'; });
        h += '</div><div class="grid"><div><small>濕度</small><b>' + w.hum + '%</b></div><div><small>降雨機率</small><b>' + w.pop + '%</b></div><div><small>風</small><b>' + w.wind + ' 級</b></div><div><small>紫外線</small><b>' + w.uv + '</b></div></div><p class="cp-foot">「' + esc(P.city()) + '」的模擬天氣，跟著這部手機的日子走，不是真實的天氣預報。</p></div>';
        return { title: '天氣', bar: false, cls: 'wxv', html: h };
      }
    },
    act: function (a, el, ctx) { if (a === 'day') { var k = el.getAttribute('data-k'); ctx.mem.day = ctx.mem.day === k ? '' : k; ctx.refresh(); } }
  });

  // ================= 時鐘 =================
  var ZONES = [['Asia/Taipei', '台北'], ['Asia/Tokyo', '東京'], ['Europe/London', '倫敦'], ['Europe/Paris', '巴黎'], ['America/New_York', '紐約'], ['America/Los_Angeles', '洛杉磯']];
  function zt(z, now) { try { return new Intl.DateTimeFormat('en-GB', { timeZone: z, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(now); } catch (e) { return '--:--:--'; } }
  function zoff(z, now) { try { var a = new Date(new Date(now).toLocaleString('en-US', { timeZone: z })), b = new Date(new Date(now).toLocaleString('en-US')); var h = Math.round((a - b) / 36e5); return (a.getDate() !== b.getDate() ? (a > b ? '明天' : '昨天') : '今天') + '，' + (h === 0 ? '同一個時間' : (h > 0 ? '快 ' : '慢 ') + Math.abs(h) + ' 小時'); } catch (e) { return ''; } }
  function clk() { var m = P.S.mem, c = m.clock = m.clock || {}; if (c.tSet == null) { c.tSet = 300; c.tEnd = 0; c.tLeft = 0; c.tDone = 0; c.sw0 = 0; c.swAcc = 0; c.laps = []; } return c; }
  function swNow(C) { return C.swAcc + (C.sw0 ? Date.now() - C.sw0 : 0); }
  function swFmt(ms) { var s = Math.floor(ms / 1000); return p2(Math.floor(s / 60)) + ':' + p2(s % 60) + '.' + p2(Math.floor(ms % 1000 / 10)); }
  function tLeft(C) { return C.tEnd ? Math.max(0, Math.ceil((C.tEnd - Date.now()) / 1000)) : C.tLeft || C.tSet; }
  P.app('clock', {
    tabs: [['alarms', '鬧鐘', 'alarm'], ['world', '世界', 'globe'], ['timer', '計時', 'timer'], ['sw', '碼表', 'stop']], quick: [['計時器', 'timer'], ['碼表', 'sw'], ['鬧鐘', 'alarms']],
    views: {
      alarms: function (ctx) {
        var st = ctx.st;
        return { title: '鬧鐘', html: '<div class="cp-alarms">' + st.alarms.slice().sort(function (a, b) { return a.h * 60 + a.m - b.h * 60 - b.m; }).map(function (a) { return '<div class="cp-alarm' + (a.on ? ' on' : '') + '"><span><b>' + p2((a.h + 24) % 24) + ':' + p2(a.m) + '</b><small>' + esc(a.label) + '・' + (a.days.length === 7 ? '每天' : a.days.length === 5 && a.days[0] === 1 ? '平日' : a.days.length === 2 && a.days[0] === 0 ? '週末' : a.days.map(function (d) { return '週' + WD[d]; }).join(' ')) + '</small></span><button type="button" class="cp-sw' + (a.on ? ' on' : '') + '" role="switch" aria-checked="' + !!a.on + '" aria-label="' + esc(a.label) + ' 鬧鐘" data-act="alarm" data-id="' + a.id + '"><i></i></button></div>'; }).join('') + '</div><p class="cp-foot">開關會記在這部虛擬手機裡；它不會真的在你的手機上響。</p>' };
      },
      world: function (ctx) {
        var now = Date.now();
        return { title: '世界時鐘', html: '<div class="cp-world">' + ZONES.map(function (z) { return '<div><span><b>' + z[1] + '</b><small>' + zoff(z[0], now) + '</small></span><time data-z="' + z[0] + '">' + zt(z[0], now) + '</time></div>'; }).join('') + '</div>', tick: function (b) { var n = Date.now(); Array.prototype.forEach.call(b.querySelectorAll('time[data-z]'), function (e) { e.textContent = zt(e.getAttribute('data-z'), n); }); } };
      },
      timer: function (ctx) {
        var C = clk(), left = tLeft(C), run = !!C.tEnd, R = 96, per = 2 * Math.PI * R, frac = C.tSet ? left / C.tSet : 0;
        var h = '<div class="cp-timer"><div class="ring"><svg viewBox="0 0 220 220" aria-hidden="true"><circle cx="110" cy="110" r="' + R + '" class="bg"/><circle cx="110" cy="110" r="' + R + '" class="fg" id="cptring" stroke-dasharray="' + per.toFixed(1) + '" stroke-dashoffset="' + (per * (1 - frac)).toFixed(1) + '" transform="rotate(-90 110 110)"/></svg><b id="cptleft" aria-live="off">' + P.dur(left) + '</b><small id="cptst">' + (run ? '計時中' : C.tDone ? '時間到' : C.tLeft ? '已暫停' : '準備好了') + '</small></div>';
        h += '<div class="pre">' + [60, 180, 300, 600, 1500].map(function (s) { return '<button type="button" data-act="tset" data-s="' + s + '"' + (C.tSet === s && !run ? ' aria-pressed="true"' : '') + (run ? ' disabled' : '') + '>' + (s / 60) + ' 分</button>'; }).join('') + '</div><div class="adj"><button type="button" data-act="tadj" data-d="-60"' + (run ? ' disabled' : '') + ' aria-label="減一分鐘">−1 分</button><button type="button" data-act="tadj" data-d="-10"' + (run ? ' disabled' : '') + ' aria-label="減十秒">−10 秒</button><button type="button" data-act="tadj" data-d="10"' + (run ? ' disabled' : '') + ' aria-label="加十秒">+10 秒</button><button type="button" data-act="tadj" data-d="60"' + (run ? ' disabled' : '') + ' aria-label="加一分鐘">+1 分</button></div>';
        h += '<div class="go"><button type="button" class="sec" data-act="treset">重設</button><button type="button" class="pri" data-act="tgo">' + (run ? '暫停' : C.tLeft ? '繼續' : '開始') + '</button></div><p class="cp-foot">時間到會在這部虛擬手機裡響鈴（用設定裡選的鈴聲；靜音時只跳通知）。</p></div>';
        function paint() { var C2 = clk(), l = tLeft(C2), e1 = document.getElementById('cptleft'), e2 = document.getElementById('cptring'); if (!e1) return false; e1.textContent = P.dur(l); if (e2) e2.setAttribute('stroke-dashoffset', (per * (1 - (C2.tSet ? Math.max(0, C2.tEnd ? (C2.tEnd - Date.now()) / 1000 : l) / C2.tSet : 0))).toFixed(1)); return true; }
        var live = false;
        function spin() { if (live) return; live = true; (function loop() { if (!clk().tEnd || P.S.paused || !paint()) { live = false; return; } requestAnimationFrame(loop); })(); }
        return { title: '計時器', html: h, after: function () { spin(); }, tick: function () { paint(); spin(); } };
      },
      sw: function (ctx) {
        var C = clk(), run = !!C.sw0;
        var h = '<div class="cp-stopw"><b id="cpsw">' + swFmt(swNow(C)) + '</b><div class="go"><button type="button" class="sec" data-act="' + (run ? 'lap' : 'swreset') + '">' + (run ? '分圈' : '重設') + '</button><button type="button" class="pri' + (run ? ' stop' : '') + '" data-act="swgo">' + (run ? '停止' : swNow(C) ? '繼續' : '開始') + '</button></div><ol class="laps">' + C.laps.slice().reverse().map(function (l, i) { return '<li><span>第 ' + (C.laps.length - i) + ' 圈</span><b>' + swFmt(l) + '</b></li>'; }).join('') + '</ol></div>';
        return { title: '碼表', html: h, after: function () { (function loop() { var e = document.getElementById('cpsw'), c = clk(); if (!e || !c.sw0 || P.S.paused) return; e.textContent = swFmt(swNow(c)); requestAnimationFrame(loop); })(); }, tick: function () { var e = document.getElementById('cpsw'); if (e) e.textContent = swFmt(swNow(clk())); } };
      }
    },
    act: function (a, el, ctx) {
      var C = clk(), st = ctx.st;
      if (a === 'alarm') { var al = byId(st.alarms, el.getAttribute('data-id')); if (al) { al.on = !al.on; ctx.save(); } }
      else if (a === 'tset') { C.tSet = +el.getAttribute('data-s'); C.tLeft = 0; C.tDone = 0; }
      else if (a === 'tadj') { C.tSet = Math.max(10, Math.min(5 * 3600, (C.tLeft || C.tSet) + (+el.getAttribute('data-d')))); C.tLeft = 0; C.tDone = 0; }
      else if (a === 'tgo') { if (C.tEnd) { C.tLeft = tLeft(C); C.tEnd = 0; } else { C.tEnd = Date.now() + (C.tLeft || C.tSet) * 1000; C.tLeft = 0; C.tDone = 0; P.audio.vol(); } }
      else if (a === 'treset') { C.tEnd = 0; C.tLeft = 0; C.tDone = 0; }
      else if (a === 'swgo') { if (C.sw0) { C.swAcc = swNow(C); C.sw0 = 0; } else C.sw0 = Date.now(); }
      else if (a === 'lap') C.laps.push(swNow(C));
      else if (a === 'swreset') { C.sw0 = 0; C.swAcc = 0; C.laps = []; }
      ctx.refresh();
    }
  });

  // ================= 計算機 =================
  function calcEval(tok) {   // tok：[數字, 運算子, 數字, …]；先乘除後加減
    var a = tok.slice(), i;
    for (i = 1; i < a.length; i += 2) if (a[i] === '×' || a[i] === '÷') { if (a[i] === '÷' && a[i + 1] === 0) return NaN; var v = a[i] === '×' ? a[i - 1] * a[i + 1] : a[i - 1] / a[i + 1]; a.splice(i - 1, 3, v); i -= 2; }
    var r = a[0]; for (i = 1; i < a.length; i += 2) r = a[i] === '+' ? r + a[i + 1] : r - a[i + 1];
    return r;
  }
  function calcFmt(n) { if (!isFinite(n)) return '不能除以 0'; var s = String(+n.toPrecision(12)); if (/e/.test(s)) return s; var p = s.split('.'); p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','); return p.join('.'); }
  function calcKey(C, k) {
    if (C.err && k !== 'AC') { C.err = false; C.tok = []; C.cur = '0'; C.fresh = true; }
    if (/^\d$/.test(k)) { if (C.fresh || C.cur === '0') { C.cur = k; C.fresh = false; } else if (C.cur.replace(/[-.]/g, '').length < 12) C.cur += k; if (C.done) { C.tok = []; C.done = false; } }
    else if (k === '.') { if (C.fresh) { C.cur = '0.'; C.fresh = false; if (C.done) { C.tok = []; C.done = false; } } else if (C.cur.indexOf('.') < 0) C.cur += '.'; }
    else if (k === 'AC') { C.tok = []; C.cur = '0'; C.fresh = true; C.done = false; C.err = false; }
    else if (k === '⌫') { if (!C.fresh) { C.cur = C.cur.length > 1 && !(C.cur.length === 2 && C.cur.charAt(0) === '-') ? C.cur.slice(0, -1) : '0'; } }
    else if (k === '±') { if (C.cur !== '0') C.cur = C.cur.charAt(0) === '-' ? C.cur.slice(1) : '-' + C.cur; }
    else if (k === '%') { C.cur = String(+(parseFloat(C.cur) / 100).toPrecision(12)); C.fresh = true; }
    else if (k === '=') {
      if (C.done || !C.tok.length) return; var t = C.tok.concat([parseFloat(C.cur)]), r = calcEval(t); C.expr = t.map(function (x) { return typeof x === 'number' ? calcFmt(x) : x; }).join(' ') + ' =';
      if (!isFinite(r)) { C.err = true; C.cur = '0'; } else C.cur = String(+r.toPrecision(12)); C.tok = []; C.fresh = true; C.done = true; return;
    } else {   // + − × ÷
      if (C.done) { C.done = false; C.tok = []; }
      if (C.fresh && C.tok.length && typeof C.tok[C.tok.length - 1] === 'string') C.tok[C.tok.length - 1] = k; else { C.tok.push(parseFloat(C.cur), k); C.fresh = true; }
    }
    C.expr = C.tok.map(function (x) { return typeof x === 'number' ? calcFmt(x) : x; }).join(' ');
  }
  function calcShow(C) { return C.err ? '不能除以 0' : C.fresh || /\.$|\.\d*0$/.test(C.cur) ? (C.fresh ? calcFmt(parseFloat(C.cur)) : C.cur) : calcFmt(parseFloat(C.cur)); }
  P.calc = { key: calcKey, show: calcShow, create: function () { return { tok: [], cur: '0', fresh: true, done: false, err: false, expr: '' }; } };
  P.app('calc', {
    views: {
      main: function (ctx) {
        var C = ctx.mem.c || (ctx.mem.c = P.calc.create()), keys = ['AC', '±', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '⌫', '='], names = { 'AC': '全部清除', '±': '正負號', '%': '百分比', '÷': '除', '×': '乘', '−': '減', '+': '加', '⌫': '刪除一位', '=': '等於', '.': '小數點' };
        return { title: '計算機', bar: false, cls: 'calcv', html: '<div class="cp-calc"><div class="scr"><small id="cpcexpr">' + esc(C.expr || '') + '&nbsp;</small><output id="cpcout" aria-live="polite">' + esc(calcShow(C)) + '</output></div><div class="keys">' + keys.map(function (k) { return '<button type="button" data-act="k" data-k="' + k + '" class="' + (/[÷×−+=]/.test(k) ? 'op' : /AC|±|%/.test(k) ? 'fn' : 'n') + '" aria-label="' + (names[k] || k) + '">' + k + '</button>'; }).join('') + '</div></div>' };
      }
    },
    act: function (a, el, ctx) { if (a !== 'k') return; var C = ctx.mem.c, k = el.getAttribute('data-k'); calcKey(C, k === '−' ? '−' : k); var o = document.getElementById('cpcout'), x = document.getElementById('cpcexpr'); if (o) { var s = calcShow(C); o.textContent = s; o.className = s.length > 11 ? 'sm' : ''; } if (x) x.innerHTML = esc(C.expr || '') + '&nbsp;'; }
  });

  // ================= 閱讀 =================
  function bookCover(b, cls) { return '<span class="cp-bk ' + (cls || '') + '" style="--h:' + b.hue + '"><b>' + esc(b.title) + '</b><small>' + esc(b.author) + '</small></span>'; }
  P.app('read', {
    quick: [['繼續讀', 'cur']],
    views: {
      main: function (ctx) {
        var st = ctx.st, cur = st.books.filter(function (b) { return !b.done && b.p > 0; })[0] || st.books.filter(function (b) { return !b.done; })[0], h = '';
        if (cur) h += '<button type="button" class="cp-reading" data-go="book" data-id="' + cur.id + '">' + bookCover(cur) + '<span class="tx"><small>在讀</small><b>' + esc(cur.title) + '</b><i>' + esc(cur.author) + '</i><span class="bar"><u style="width:' + (cur.p / cur.pages * 100) + '%"></u></span><em>第 ' + cur.p + ' 頁／共 ' + cur.pages + ' 頁</em></span></button>';
        h += sec('書架', st.books.length + ' 本') + '<div class="cp-shelf">' + st.books.map(function (b) { return '<button type="button" data-go="book" data-id="' + b.id + '" aria-label="' + esc(b.title) + '">' + bookCover(b, 'sm') + '<small>' + (b.done ? '讀完了' : b.p ? Math.round(b.p / b.pages * 100) + '%' : '還沒翻開') + '</small></button>'; }).join('') + '</div>';
        var qs = []; st.books.forEach(function (b) { b.quotes.forEach(function (q) { qs.push({ b: b, q: q }); }); }); qs.sort(function (a, b) { return b.q.t - a.q.t; });
        if (qs.length) h += sec('最近畫的線') + '<div class="cp-quotes">' + qs.slice(0, 4).map(function (x) { return '<button type="button" data-go="book" data-id="' + x.b.id + '"><p>「' + esc(x.q.x) + '」</p><small>《' + esc(x.b.title) + '》第 ' + x.q.pg + ' 頁・' + when(x.q.t) + '</small></button>'; }).join('') + '</div>';
        return { title: '閱讀', cls: 'readv', html: h + '<p class="cp-foot">書名、作者與句子都是為這部手機寫的，不是真實出版品。</p>' };
      },
      cur: function (ctx) { var b = ctx.st.books.filter(function (x) { return !x.done; })[0] || ctx.st.books[0]; return P.apps.read.views.book(ctx, { id: b.id }); },
      book: function (ctx, p) {
        var st = ctx.st, b = byId(st.books, p.id); if (!b) return { title: '書', html: none('read', '找不到這本書') };
        var h = '<div class="cp-bookhead">' + bookCover(b, 'lg') + '<span><h2>' + esc(b.title) + '</h2><i>' + esc(b.author) + '</i><span class="bar"><u style="width:' + (b.p / b.pages * 100) + '%"></u></span><em>' + (b.done ? '讀完了・' + md(b.doneAt || 0) : '第 ' + b.p + ' 頁／共 ' + b.pages + ' 頁') + '</em></span></div>';
        h += sec('畫線', b.quotes.length + ' 句') + (b.quotes.length ? '<div class="cp-quotes">' + b.quotes.slice().reverse().map(function (q) { return '<div><p>「' + esc(q.x) + '」</p><small>第 ' + q.pg + ' 頁・' + dayLabel(q.t) + '</small></div>'; }).join('') + '</div>' : '<p class="cp-cal-none">還沒有畫線的句子。</p>');
        h += sec('閱讀紀錄', b.log.length + ' 次') + (b.log.length ? '<div class="cp-list">' + b.log.slice().reverse().slice(0, 12).map(function (l) { return '<div class="cp-row static slim">' + svg('book') + '<span class="tx"><b>第 ' + l.from + '–' + l.to + ' 頁</b><small>' + dayLabel(l.t) + '　' + hm(l.t) + '</small></span><span class="meta">' + (l.to - l.from) + ' 頁</span></div>'; }).join('') + '</div>' : '<p class="cp-cal-none">還沒有翻開過。</p>');
        return { title: '書', cls: 'readv', html: h };
      }
    }
  });

  // ================= 螢幕使用時間 =================
  function useDay(st, k, now) { var u = E.usage(st.seed, st.arch, k, now), ins = P.installed(), tot = 0, l = []; for (var a in u) if (ins.indexOf(a) >= 0) { tot += u[a]; l.push([a, u[a]]); } l.sort(function (x, y) { return y[1] - x[1]; }); return { tot: tot, list: l }; }
  P.app('usage', {
    quick: [['今天用了多久', 'main']],
    views: {
      main: function (ctx) {
        var st = ctx.st, now = Date.now(), M = ctx.mem, sel = M.day || E.dayKey(now), days = [], mx = 1;
        for (var i = 6; i >= 0; i--) { var k = E.dayKey(E.addDays(now, -i)), d = useDay(st, k, now); days.push([k, d.tot]); if (d.tot > mx) mx = d.tot; }
        var cur = useDay(st, sel, now), avg = Math.round(days.reduce(function (s, x) { return s + x[1]; }, 0) / 7);
        var h = '<div class="cp-use-top"><small>' + (sel === E.dayKey(now) ? '今天' : md(E.keyStart(sel))) + '</small><b>' + P.mins(cur.tot) + '</b><span>七天平均 ' + P.mins(avg) + '</span></div><div class="cp-cols use">' + days.map(function (x) { return '<button type="button" data-act="day" data-k="' + x[0] + '"' + (x[0] === sel ? ' aria-pressed="true"' : '') + ' aria-label="' + md(E.keyStart(x[0])) + ' ' + P.mins(x[1]) + '"><i><u style="height:' + Math.max(2, x[1] / mx * 100) + '%"></u></i><span>' + WD[new Date(E.keyStart(x[0])).getDay()] + '</span></button>'; }).join('') + '</div>' + sec('各 App');
        h += cur.list.length ? '<div class="cp-uselist">' + cur.list.map(function (x) { return '<button type="button" data-go="app" data-id="' + x[0] + '">' + A.icon(x[0], ctx.th, st.seed) + '<span><b>' + esc(P.appName(x[0])) + '</b><i><u style="width:' + (x[1] / cur.list[0][1] * 100) + '%"></u></i></span><em>' + P.mins(x[1]) + '</em></button>'; }).join('') + '</div>' : '<p class="cp-cal-none">這一天幾乎沒有用手機。</p>';
        return { title: '螢幕使用時間', html: h + '<p class="cp-foot">這是 TA 這部虛擬手機的模擬使用量，不是你的手機。</p>' };
      },
      app: function (ctx, p) {
        var st = ctx.st, now = Date.now(), days = [], mx = 1, tot = 0; for (var i = 6; i >= 0; i--) { var k = E.dayKey(E.addDays(now, -i)), v = E.usage(st.seed, st.arch, k, now)[p.id] || 0; days.push([k, v]); tot += v; if (v > mx) mx = v; }
        return { title: P.appName(p.id), html: '<div class="cp-hero">' + A.icon(p.id, ctx.th, st.seed) + '<b>' + esc(P.appName(p.id)) + '</b><small>七天共 ' + P.mins(tot) + '</small></div><div class="cp-cols">' + days.map(function (x) { return '<div><b>' + x[1] + '</b><i><u style="height:' + Math.max(2, x[1] / mx * 100) + '%"></u></i><span>' + WD[new Date(E.keyStart(x[0])).getDay()] + '</span></div>'; }).join('') + '</div><p class="cp-foot">單位：分鐘。</p><div class="cp-cta"><button type="button" class="cp-btn2" data-open="' + esc(p.id) + '">' + svg('out') + '打開' + esc(P.appName(p.id)) + '</button></div>' };
      }
    },
    act: function (a, el, ctx) { if (a === 'day') { ctx.mem.day = el.getAttribute('data-k'); ctx.refresh(); } }
  });

  // ================= 設定 =================
  var MODEL = { jirai: 'Lapin mini（黑粉）', bungei: 'Folio 紙感版', tech: 'NODE Pro', sunny: 'Sunny SE', cool: '基本款', art: 'Atelier 手作殼', gamer: 'PIXEL 8-bit', biz: 'Executive 商務版' };
  var FONTS = [['theme', '跟著手機風格'], ['sans', '黑體'], ['serif', '明體'], ['round', '圓體'], ['mono', '等寬'], ['hand', '手寫']];
  function setRow(view, ic, t, s) { return '<button type="button" class="cp-row" data-go="' + view + '"><i class="si">' + svg(ic) + '</i><span class="tx"><b>' + esc(t) + '</b>' + (s ? '<small>' + esc(s) + '</small>' : '') + '</span>' + svg('chev') + '</button>'; }
  P.app('settings', {
    quick: [['桌布', 'wall'], ['關於這部手機', 'about'], ['聲音與鈴聲', 'sound']],
    views: {
      main: function (ctx) {
        var st = ctx.st, s = st.set, th = A.TH[ctx.th];
        var h = '<div class="cp-setme">' + P.ownerAv('lg') + '<span><b>' + esc(st.p.name) + ' 的手機</b><small>' + MODEL[st.arch] + '・' + E.ARCH[st.arch].name + '</small></span></div><div class="cp-list">' +
          setRow('wall', 'photos', '桌布', th.walls[s.wall] || '其他風格的桌布') + setRow('theme', 'sun', '外觀與主題', (P.S.dark ? '深色' : '淺色') + '・' + E.ARCH[ctx.th].name) + setRow('font', 'notes', '字體', (FONTS.filter(function (f) { return f[0] === s.font; })[0] || FONTS[0])[1]) + setRow('sound', 'bell', '聲音與鈴聲', (s.silent ? '靜音・' : '') + P.audio.RINGS[s.ring][0]) +
          '</div><div class="cp-list">' + setRow('privacy', 'eyeoff', '隱私', 'TA 沒有分享的部分') + setRow('about', 'info', '關於這部手機', '虛構內容的說明、資料來源') + '</div>';
        return { title: '設定', html: h };
      },
      wall: function (ctx) {
        var st = ctx.st, th = ctx.th, cur = st.set.wall, h = sec(E.ARCH[th].name + '的桌布') + '<div class="cp-walls">';
        function one(i) { var w = P.wallOf(th, i); return '<button type="button" data-act="wall" data-i="' + i + '"' + (cur === i ? ' aria-pressed="true"' : '') + ' aria-label="' + esc(A.TH[w.th].walls[w.v]) + '"><img src="' + A.wall(w.th, w.v, 94, 190) + '" alt=""><small>' + esc(A.TH[w.th].walls[w.v]) + '</small></button>'; }
        for (var i = 0; i < 3; i++) h += one(i);
        h += '</div>' + sec('其他風格') + '<div class="cp-walls">';
        for (i = 3; i < 27; i++) if (P.wallOf(th, i).th !== th) h += one(i);
        return { title: '桌布', html: h + '</div><p class="cp-foot">點一張就會換上，桌面與鎖定畫面一起變。</p>' };
      },
      theme: function (ctx) {
        var st = ctx.st, s = st.set, h = sec('深淺') + '<div class="cp-seg" role="radiogroup">' + [['', '跟著風格'], ['0', '淺色'], ['1', '深色']].map(function (o) { var on = (s.dark == null ? '' : s.dark ? '1' : '0') === o[0]; return '<button type="button" role="radio" aria-checked="' + on + '" data-act="dark" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>' + sec('手機風格', 'TA 原本是' + E.ARCH[st.arch].name) + '<div class="cp-styles">';
        A.IDS.forEach(function (id) { var on = ctx.th === id; h += '<button type="button" data-act="style" data-v="' + id + '"' + (on ? ' aria-pressed="true"' : '') + '><span>' + ['msg', 'music', 'photos'].map(function (a) { return A.icon(a, id, st.seed); }).join('') + '</span><b>' + E.ARCH[id].name + (id === st.arch ? '（原本）' : '') + '</b></button>'; });
        return { title: '外觀與主題', html: h + '</div><p class="cp-foot">換風格會改變圖示外形、字體、桌布與桌面組件；手機裡的內容不會變。</p>' };
      },
      font: function (ctx) {
        var s = ctx.st.set, h = sec('字體') + '<div class="cp-fonts">' + FONTS.map(function (f) { return '<button type="button" data-act="font" data-v="' + f[0] + '"' + (s.font === f[0] ? ' aria-pressed="true"' : '') + ' style="font-family:' + (f[0] === 'theme' ? 'inherit' : A.F[f[0]].replace(/"/g, '&quot;')) + '"><b>' + f[1] + '</b><small>今天也是普通的一天 0123</small></button>'; }).join('') + '</div>' + sec('字級') + '<div class="cp-seg" role="radiogroup">' + [[0.9, '小'], [1, '標準'], [1.12, '大'], [1.25, '特大']].map(function (o) { return '<button type="button" role="radio" aria-checked="' + (s.fz === o[0]) + '" data-act="fz" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div><p class="cp-foot">沒有安裝對應字型的裝置會用最接近的系統字體。</p>';
        return { title: '字體', html: h };
      },
      sound: function (ctx) {
        var s = ctx.st.set, h = '<div class="cp-list"><div class="cp-row static"><i class="si">' + svg('belloff') + '</i><span class="tx"><b>靜音</b><small>鈴聲、計時器與試聽都不出聲</small></span><button type="button" class="cp-sw' + (s.silent ? ' on' : '') + '" role="switch" aria-checked="' + !!s.silent + '" aria-label="靜音" data-act="silent"><i></i></button></div><label class="cp-row static sld"><i class="si">' + svg('vol') + '</i><span class="tx"><b>音量</b></span><input type="range" min="0" max="100" value="' + Math.round(s.vol * 100) + '" data-in="vol" aria-label="音量"></label></div>' + sec('鈴聲', '點一下試聽') + '<div class="cp-list">' + P.audio.RINGS.map(function (r, i) { return '<button type="button" class="cp-row" data-act="ring" data-i="' + i + '"' + (s.ring === i ? ' aria-pressed="true"' : '') + '><i class="si">' + svg(s.ring === i ? 'check' : 'bell') + '</i><span class="tx"><b>' + r[0] + '</b></span></button>'; }).join('') + '</div><p class="cp-foot">鈴聲是即時合成的原創聲音。' + (P.audio.ok() ? '' : '這個瀏覽器不能合成聲音，所以聽不到試聽。') + '</p>';
        return { title: '聲音與鈴聲', html: h };
      },
      privacy: function (ctx) {
        var st = ctx.st, pv = st.contacts.filter(function (c) { return c.priv; }).length;
        var rows = [['msg', pv + ' 段對話', '只看得到是誰，看不到內容'], ['photos', st.hid + ' 張隱藏的照片', '相簿「已隱藏」'], ['web', st.web.priv + ' 筆無痕紀錄', '瀏覽器只列出願意分享的搜尋'], ['notes', '1 則上鎖的備忘錄', ''], ['contacts', '所有聯絡人的號碼', ''], ['wallet', '卡號、有效期限、密碼', '']];
        return { title: '隱私', html: '<div class="cp-privhead">' + svg('eyeoff') + '<h2>TA 沒有分享的部分</h2><p>這些地方會直接寫「沒有分享」。這部手機沒有密碼可以猜，也沒有任何繞過的方法——它們本來就不存在可以打開的內容。</p></div><div class="cp-list">' + rows.filter(function (r) { return P.installed().indexOf(r[0]) >= 0; }).map(function (r) { return '<div class="cp-row static">' + A.icon(r[0], ctx.th, st.seed) + '<span class="tx"><b>' + r[1] + '</b>' + (r[2] ? '<small>' + r[2] + '</small>' : '') + '</span></div>'; }).join('') + '</div><p class="cp-foot">這部虛擬手機也不會讀取任何真實的手機、通訊、密碼或定位。</p>' };
      },
      about: function (ctx) {
        var st = ctx.st, R = ctx.real, cl = E.classify(P.S.ch || { id: st.cid, data: {} }), f = st.fresh || {};
        function src(ok, yes, no) { return '<b class="' + (ok ? 'ok' : 'no') + '">' + (ok ? yes : no) + '</b>'; }
        var h = '<div class="cp-about"><h2>' + esc(P.T('cp.intro.t')) + '</h2><p>' + esc(P.T('cp.intro.b')) + '</p><p>' + esc(P.T('cp.intro.p')) + '</p></div>' + sec('這部手機') + '<div class="cp-kv"><div><small>名稱</small><b>' + esc(st.p.name) + ' 的手機</b></div><div><small>機型（虛構）</small><b>' + MODEL[st.arch] + '</b></div><div><small>風格</small><b>' + E.ARCH[st.arch].name + '<i>依職業、人格標籤與人設文字判定' + (cl.scores[st.arch] ? '' : '；人設太少，改用種子決定') + '</i></b></div><div><small>內容基調</small><b>' + (st.tone === 'kin' ? '家人（親情鎖）' : st.tone === 'romance' ? '戀愛向（角色年滿 18）' : '朋友／一般') + '</b></div><div><small>生成於</small><b>' + full(st.born) + '</b></div><div><small>上次更新</small><b>' + full(st.last) + (f.n ? '<i>補上 ' + f.n + ' 件事' + (f.capped ? '（距離太久，只補最近 ' + E.MAX_CATCH + ' 天）' : '') + '</i>' : '') + '</b></div><div><small>存放位置</small><b>只在這台裝置<i>依登入帳號與角色分開保存，不會上傳</i></b></div></div>';
        h += sec('資料量') + '<div class="cp-counts">' + [['聯絡人', st.contacts.length], ['相片', st.photos.length], ['備忘錄', st.notes.length], ['行程', st.cal.length], ['消費', st.wallet.tx.length], ['訂單', st.shop.orders.length], ['通話', st.calls.length], ['搜尋', st.web.hist.length]].map(function (x) { return '<div><b>' + x[1] + '</b><small>' + x[0] + '</small></div>'; }).join('') + '</div>';
        h += sec('來自餘溫的真資料') + '<div class="cp-kv src"><div><small>你們的對話</small>' + src(R.msgs && R.msgs.length, '最近 ' + (R.msgs ? R.msgs.length : 0) + ' 則', !ctx.live ? '沒有連上餘溫' : R.state === 'loading' ? '讀取中' : '還沒有') + '</div><div><small>ANGEL.NET 貼文</small>' + src(R.posts && R.posts.length, (R.posts ? R.posts.length : 0) + ' 則', !ctx.live ? '沒有連上餘溫' : R.posts ? '還沒有' : '讀不到') + '</div><div><small>TA 傳過的照片</small>' + src(R.photos && R.photos.length, (R.photos ? R.photos.length : 0) + ' 張', !ctx.live ? '沒有連上餘溫' : R.photos ? '還沒有' : '讀不到') + '</div></div>';
        h += '<div class="cp-cta col"><button type="button" class="cp-btn2" data-act="intro">' + svg('info') + '再看一次說明</button><button type="button" class="cp-btn2 warn" data-act="reset">重新生成這部手機</button></div><p class="cp-foot">重新生成會清掉這部手機在這台裝置上的紀錄（包含你改過的設定），再依角色設定重新長一次。</p>';
        return { title: '關於這部手機', html: h };
      }
    },
    act: function (a, el, ctx) {
      var st = ctx.st, s = st.set, v = el.getAttribute('data-v');
      if (a === 'wall') { s.wall = +el.getAttribute('data-i'); P.retheme(); ctx.toast('桌布換好了'); }
      else if (a === 'dark') { s.dark = v === '' ? null : v === '1'; P.retheme(); }
      else if (a === 'style') { s.style = v === st.arch ? '' : v; s.wall = 0; P.retheme(); ctx.toast('換成' + E.ARCH[v].name + '的樣子'); }
      else if (a === 'font') { s.font = v; P.retheme(); }
      else if (a === 'fz') { s.fz = +v; P.retheme(); }
      else if (a === 'silent') { s.silent = !s.silent; P.audio.vol(); P.statusbar(); }
      else if (a === 'ring') { s.ring = +el.getAttribute('data-i'); if (!P.audio.ring(s.ring, 1)) ctx.toast(s.silent ? '靜音中，沒有出聲' : '這個瀏覽器不能合成聲音'); }
      else if (a === 'intro') { P.intro(false); return; }
      else if (a === 'reset') { P.sheet('<h2>重新生成這部手機？</h2><p>這台裝置上「' + esc(st.p.name) + ' 的手機」的紀錄會清掉，然後依角色設定重新長一次。餘溫裡的對話與貼文不受影響。</p><button type="button" class="cp-btn warn" data-sh="resetok">重新生成</button><button type="button" class="cp-btn ghost" data-sh="close">先不要</button>', 'confirm'); return; }
      ctx.save(); ctx.refresh();
    },
    input: function (n, el, ctx) { if (n === 'vol') { ctx.st.set.vol = +el.value / 100; P.audio.vol(); ctx.save(); } }
  });

  // ================= ANGEL.NET（餘溫裡的真實貼文） =================
  function nameOf(type, id, st) { if (type === 'user') return '你'; if (String(id) === st.cid) return st.p.name; var c = (P.S.chars || []).filter(function (x) { return String(x.id) === String(id); })[0]; return c ? c.name : '網友'; }
  P.app('angel', {
    views: {
      main: function (ctx) {
        var st = ctx.st, R = ctx.real, h = '<div class="cp-an-head">' + P.ownerAv('lg') + '<span><b>' + esc(st.p.name) + '</b><small>ANGEL.NET ' + real('餘溫・真實貼文') + '</small></span></div>';
        if (!ctx.live) h += none('angel', '這裡只放真實的貼文', '現在沒有連上餘溫，所以是空的。這個 App 不會用生成的貼文頂替。');
        else if (R.state === 'loading' && !R.posts) h += none('angel', '正在讀取…');
        else if (!R.posts) h += none('angel', '讀不到 TA 的貼文', '等一下再打開試試。');
        else if (!R.posts.length) h += none('angel', 'TA 還沒有在 ANGEL.NET 發過貼文') + '<div class="cp-cta"><button type="button" class="cp-btn2" data-act="feed">' + svg('out') + '去餘溫的朋友圈</button></div>';
        else {
          h += '<div class="cp-posts">' + R.posts.map(function (p, i) { var imgs = (p.images || []).map(P.asset).filter(Boolean); return '<button type="button" class="cp-post" data-go="post" data-i="' + i + '"><p>' + esc(p.content) + '</p>' + (imgs.length ? '<span class="im n' + Math.min(3, imgs.length) + '">' + imgs.slice(0, 3).map(function (u) { return '<img src="' + esc(u) + '" alt="" loading="lazy">'; }).join('') + '</span>' : '') + '<small>' + when(p.createdAt) + (p.mood ? '・' + esc(p.mood) : '') + '<i>' + svg('heart') + (p.likes || []).length + '　' + svg('msg') + (p.comments || []).length + '</i></small></button>'; }).join('') + '</div><div class="cp-cta"><button type="button" class="cp-btn2" data-act="feed">' + svg('out') + '去餘溫的朋友圈</button></div>';
        }
        return { title: 'ANGEL.NET', cls: 'angelv', html: h };
      },
      post: function (ctx, p) {
        var st = ctx.st, x = (ctx.real.posts || [])[+p.i]; if (!x) return { title: '貼文', html: none('angel', '找不到這則貼文') };
        var imgs = (x.images || []).map(P.asset).filter(Boolean), h = '<article class="cp-post full"><header>' + P.ownerAv() + '<span><b>' + esc(st.p.name) + '</b><small>' + full(x.createdAt) + '</small></span></header><p>' + esc(x.content) + '</p>' + imgs.map(function (u) { return '<img src="' + esc(u) + '" alt="">'; }).join('') + '<small>' + real('餘溫') + (x.likes || []).length + ' 個喜歡</small></article>';
        var cs = x.comments || [];
        h += sec('留言', cs.length + '') + (cs.length ? '<div class="cp-cmts">' + cs.map(function (c) { return '<div><b>' + esc(nameOf(c.authorType, c.authorId, st)) + '</b><p>' + esc(c.content) + '</p><small>' + when(c.createdAt) + '</small></div>'; }).join('') + '</div>' : '<p class="cp-cal-none">還沒有留言。</p>');
        return { title: '貼文', cls: 'angelv', html: h };
      }
    },
    act: function (a, el, ctx) { if (a === 'feed') { if (ctx.live && window.WOS) { P.saveNow(); window.WOS.go('Moments.dc.html'); } else ctx.toast('請從餘溫打開'); } }
  });

  // ================= 郵件 =================
  P.app('mail', {
    quick: [['未讀', 'main']],
    views: {
      main: function (ctx) {
        var st = ctx.st, l = st.mail.slice().sort(function (a, b) { return b.t - a.t; }), un = l.filter(function (m) { return !m.read; }).length;
        return { title: '收件匣', right: '<span class="cnt">' + un + ' 封未讀</span>', html: l.length ? '<div class="cp-mails">' + l.map(function (m) { return '<button type="button" class="' + (m.read ? '' : 'un') + '" data-go="mail" data-id="' + m.id + '"><i></i><span><b>' + esc(m.from) + '</b><em>' + esc(m.subj) + '</em><small>' + esc(m.body.replace('{n}', '6').replace('{amt}', '499')) + '</small></span><time>' + when(m.t) + '</time></button>'; }).join('') + '</div>' : none('mail', '收件匣是空的') };
      },
      mail: function (ctx, p) {
        var st = ctx.st, m = byId(st.mail, p.id); if (!m) return { title: '郵件', html: none('mail', '找不到這封信') };
        if (!m.read) { m.read = true; ctx.save(); }
        return { title: '郵件', html: '<article class="cp-mail"><h2>' + esc(m.subj) + '</h2><header><i class="cp-av" style="--h:' + (E.hash(m.from) % 360) + '">' + esc(m.from.slice(0, 1)) + '</i><span><b>' + esc(m.from) + '</b><small>寄給 ' + esc(st.p.name) + '・' + full(m.t) + '</small></span></header><p>' + esc(m.body.replace('{n}', String(3 + E.hash(m.id) % 9)).replace('{amt}', String(399 + E.hash(m.id) % 600))) + '</p></article>' + rel(ctx, m.ev, 'mail', m.id) + '<p class="cp-foot">這是 TA 的信箱：可以看，不能替 TA 回信。</p>' };
      }
    }
  });

  // ================= 健康 =================
  P.app('health', {
    quick: [['今天的步數', 'main']],
    views: {
      main: function (ctx) {
        var st = ctx.st, now = Date.now(), M = ctx.mem, sel = M.day || E.dayKey(now), goal = st.arch === 'sunny' ? 10000 : st.arch === 'biz' ? 8000 : 6000, days = [], mx = goal;
        for (var i = 6; i >= 0; i--) { var k = E.dayKey(E.addDays(now, -i)), v = E.steps(st.seed, st.arch, k, now); days.push([k, v]); if (v > mx) mx = v; }
        var cur = E.steps(st.seed, st.arch, sel, now), fr = Math.min(1, cur / goal), R = 70, per = 2 * Math.PI * R, al = st.alarms[0], sl = 5.5 + (E.hash(st.seed + sel + 'sl') % 30) / 10;
        var acts = st.cal.filter(function (c) { return c.kind === 'walk' && E.dayKey(c.t) === sel; });
        var h = '<div class="cp-health"><div class="ring"><svg viewBox="0 0 170 170" aria-hidden="true"><circle cx="85" cy="85" r="' + R + '" class="bg"/><circle cx="85" cy="85" r="' + R + '" class="fg" stroke-dasharray="' + per.toFixed(1) + '" stroke-dashoffset="' + (per * (1 - fr)).toFixed(1) + '" transform="rotate(-90 85 85)"/></svg><span><small>' + (sel === E.dayKey(now) ? '今天' : md(E.keyStart(sel))) + '</small><b>' + cur.toLocaleString('en-US') + '</b><i>步／目標 ' + goal.toLocaleString('en-US') + '</i></span></div><div class="cp-kv two"><div><small>距離</small><b>' + (cur * 0.00068).toFixed(1) + ' 公里</b></div><div><small>睡眠</small><b>' + Math.floor(sl) + ' 小時 ' + Math.round(sl % 1 * 60) + ' 分<i>' + p2(al.h) + ':' + p2(al.m) + ' 起床</i></b></div></div></div>' + sec('這一週');
        h += '<div class="cp-cols use">' + days.map(function (x) { return '<button type="button" data-act="day" data-k="' + x[0] + '"' + (x[0] === sel ? ' aria-pressed="true"' : '') + ' aria-label="' + md(E.keyStart(x[0])) + ' ' + x[1] + ' 步"><i><u class="' + (x[1] >= goal ? 'hit' : '') + '" style="height:' + Math.max(2, x[1] / mx * 100) + '%"></u></i><span>' + WD[new Date(E.keyStart(x[0])).getDay()] + '</span></button>'; }).join('') + '</div>' + sec('這一天的活動');
        h += acts.length ? '<div class="cp-list">' + acts.map(function (c) { return '<button type="button" class="cp-row" data-open="cal" data-view="event" data-id="' + c.id + '"><i class="si">' + svg('foot') + '</i><span class="tx"><b>' + esc(c.title) + '</b><small>' + hm(c.t) + '・約 ' + P.mins(c.dur) + '</small></span>' + svg('chev') + '</button>'; }).join('') + '</div>' : '<p class="cp-cal-none">這一天沒有記到運動。</p>';
        return { title: '健康', html: h + '<p class="cp-foot">模擬的步數與睡眠，不是任何人的健康資料。</p>' };
      }
    },
    act: function (a, el, ctx) { if (a === 'day') { ctx.mem.day = el.getAttribute('data-k'); ctx.refresh(); } }
  });

  // ================= 成就（遊戲宅） =================
  P.app('ach', {
    quick: [['最新的成就', 'main']],
    views: {
      main: function (ctx) {
        var st = ctx.st, xp = 0, games = {}; st.ach.forEach(function (a) { xp += a.xp || 100; games[a.game] = (games[a.game] || 0) + 1; });
        var lv = 1 + Math.floor(xp / 500), h = '<div class="cp-ach-top"><span class="lv"><small>LV</small><b>' + lv + '</b></span><span class="t"><b>' + esc(st.p.name) + '</b><span class="bar"><u style="width:' + (xp % 500) / 5 + '%"></u></span><small>EXP ' + (xp % 500) + ' / 500　成就 ' + st.ach.length + ' 個</small></span></div>';
        h += sec('最近解鎖') + (st.ach.length ? '<div class="cp-achs">' + st.ach.slice().reverse().map(function (a) { return '<button type="button" data-go="ach" data-id="' + a.id + '"><i>' + svg('ach') + '</i><span><b>' + esc(a.title) + '</b><small>《' + esc(a.game) + '》・' + when(a.t) + '</small></span><em>+' + (a.xp || 100) + '</em></button>'; }).join('') + '</div>' : '<p class="cp-cal-none">還沒有解鎖成就。</p>');
        var gs = Object.keys(games); if (gs.length) h += sec('遊戲') + '<div class="cp-list">' + gs.map(function (g) { return '<div class="cp-row static"><i class="si">' + svg('star') + '</i><span class="tx"><b>《' + esc(g) + '》</b><small>' + games[g] + ' 個成就</small></span></div>'; }).join('') + '</div>';
        return { title: '成就', cls: 'achv', html: h + '<p class="cp-foot">遊戲名稱與成就都是虛構的。</p>' };
      },
      ach: function (ctx, p) { var a = byId(ctx.st.ach, p.id); if (!a) return { title: '成就', html: none('ach', '找不到這個成就') }; return { title: '成就', cls: 'achv', html: '<div class="cp-ach-one"><i>' + svg('ach') + '</i><h2>' + esc(a.title) + '</h2><p>' + esc(a.desc) + '</p><small>《' + esc(a.game) + '》・' + full(a.t) + '・+' + (a.xp || 100) + ' EXP</small></div>' + rel(ctx, a.ev, 'ach', a.id) }; }
    }
  });

  // ================= 應用商店 =================
  var ALL = ['msg', 'call', 'contacts', 'photos', 'notes', 'cal', 'music', 'web', 'wallet', 'shop', 'weather', 'clock', 'calc', 'read', 'usage', 'settings', 'angel', 'mail', 'health', 'ach', 'store'];
  var DESC = { msg: '簡訊與對話', call: '通話紀錄', contacts: '通訊錄', photos: '圖庫與相簿', notes: '便條與清單', cal: '行程', music: '歌單與播放器', web: '書籤與搜尋紀錄', wallet: '記帳與卡片', shop: '收藏與訂單', weather: '模擬天氣', clock: '鬧鐘、計時、碼表', calc: '四則運算', read: '書架與畫線', usage: '各 App 用了多久', settings: '桌布、主題、字體、鈴聲', angel: '餘溫裡的真實貼文', mail: '收件匣', health: '步數與睡眠', ach: '遊戲成就', store: '裝了哪些 App' };
  var SOON = [['地圖', '常去的地方與路線'], ['外賣', '外送訂單'], ['快遞', '包裹追蹤（目前在「購物 › 訂單」裡）'], ['短影片', '看過與按讚的影片'], ['檔案', '下載與文件'], ['收藏夾', '跨 App 的收藏']];
  P.app('store', {
    views: {
      main: function (ctx) {
        var st = ctx.st, ins = P.installed(), not = ALL.filter(function (a) { return ins.indexOf(a) < 0; });
        var h = sec('已安裝', ins.length + ' 個') + '<div class="cp-list">' + ins.map(function (a) { return '<button type="button" class="cp-row" data-go="app" data-id="' + a + '">' + A.icon(a, ctx.th, st.seed) + '<span class="tx"><b>' + esc(P.appName(a)) + '</b><small>' + DESC[a] + '</small></span><em class="cp-get">打開</em></button>'; }).join('') + '</div>';
        if (not.length) h += sec('TA 沒有裝', '這種人用不到') + '<div class="cp-list">' + not.map(function (a) { return '<div class="cp-row static off">' + A.icon(a, ctx.th, st.seed) + '<span class="tx"><b>' + esc(P.appName(a)) + '</b><small>' + DESC[a] + '</small></span><em class="cp-get no">未安裝</em></div>'; }).join('') + '</div>';
        h += sec('開發中', '還不能用') + '<div class="cp-list">' + SOON.map(function (s) { return '<div class="cp-row static off"><i class="si soon">' + svg('box') + '</i><span class="tx"><b>' + s[0] + '</b><small>' + s[1] + '</small></span><em class="cp-get no">開發中</em></div>'; }).join('') + '</div><p class="cp-foot">「開發中」的 App 還沒做好，所以不會出現在桌面上。</p>';
        return { title: '應用商店', html: h };
      },
      app: function (ctx, p) {
        var st = ctx.st, a = p.id, use = E.usage(st.seed, st.arch, E.dayKey(Date.now()), Date.now())[a] || 0;
        return { title: P.appName(a), html: '<div class="cp-hero">' + A.icon(a, ctx.th, st.seed) + '<b>' + esc(P.appName(a)) + '</b><small>' + DESC[a] + '</small></div><div class="cp-kv"><div><small>狀態</small><b>已安裝</b></div><div><small>今天</small><b>' + (use ? '用了 ' + P.mins(use) : '還沒用') + '</b></div></div><div class="cp-cta"><button type="button" class="cp-btn2" data-open="' + a + '">' + svg('out') + '打開</button></div>' };
      }
    }
  });
})();
