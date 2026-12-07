/* TA 的手機（os/TaPhone.html）
   從聊天室的資料卡「看 TA 的手機」進來（網址 ?c=角色 id，或 sessionStorage「warmth.taphone.char」）。
   把角色手機畫成一支小手機：鎖定畫面 → 桌面（時間、TA 現在在做什麼、App）→ 各個 App。
   資料全部來自頁內的後端（index.app.js）：
     GET  /api/characters/:id/phone          時間、電量、桌布、隱私上鎖、App 清單（開／鎖＋解鎖提示）、日程、備忘錄、搜尋紀錄、歌單
     GET  /api/characters/:id/phone/extras   聊天記錄、相冊、軌跡、錢包、互相開放手機（開放的才有內容）
     POST /api/characters/:id/phone/open     打開某個 App（後端記一筆「你看了」）
     POST /api/characters/:id/phone/mutual   互相開放手機（關係到了才能開）
     POST /api/characters/:id/privacy/request  手機（或日記）上鎖時向 TA 申請查看；TA 答不答應看關係與心情，回覆也會出現在聊天裡
     GET  /api/characters/:id/diary(?date=)、POST …/diary/answer  日記（沒解鎖的那天要答一題）
   上鎖、親密度解鎖都照後端；養成模式關掉（資料卡的開關）＝後端直接全開。這裡不自己放寬任何規則。 */
(function () {
  'use strict';
  var W = window.WOS || null;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var view = $('#tpview'), toastEl = $('#tptoast'), titleEl = $('#tptitle'), subEl = $('#tpsub');
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function api(path, opts) { return W && W.api ? W.api(path, opts) : Promise.reject(new Error('請從 WARMTH OS 主畫面打開')); }
  function safeImg(u) { return typeof u === 'string' && /^(https?:|data:image\/|blob:|\/|\.\/)/i.test(u.trim()) ? u.trim() : ''; }
  var toastT = 0;
  function toast(t) { toastEl.textContent = t; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 2600); }

  // ---------- 圖示（App 的 SVG） ----------
  var IC = {
    schedule: 'M5 5.5h14v14H5zM5 9.5h14M9 3.5v4M15 3.5v4M8.5 13h3M8.5 16h6',
    memo: 'M6 3.5h9l3 3v14H6zM15 3.5v3h3M9 10h6M9 13.5h6M9 17h4',
    search: 'M10.5 4.5a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM15 15l4.5 4.5',
    music: 'M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM20 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM9 18V6.5l11-2V16',
    diary: 'M6 3.5h11a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6zM9 3.5v17M12 8h3.5M12 11h3.5',
    chatlog: 'M4.5 5.5h15v10h-8l-4 3.5v-3.5h-3z',
    photos: 'M4.5 5.5h15v13h-15zM8.5 10a1.5 1.5 0 1 0 0-.01M19.5 15l-4.5-4.5-7.5 8',
    track: 'M12 20.5s-6-5.4-6-10a6 6 0 0 1 12 0c0 4.6-6 10-6 10zM12 8a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
    wallet: 'M4 7.5h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4zM4 7.5l11-3v3M16 13.5h.01',
    pet: 'M12 12c3 0 5 3.4 5 5.4S15 20 12 20s-5-.6-5-2.6S9 12 12 12zM7 9.5a1.6 1.6 0 1 1 0-.01M17 9.5a1.6 1.6 0 1 1 0-.01',
    lock: 'M6.5 10.5h11v9h-11zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5',
    back: 'M15 5l-7 7 7 7',
    play: 'M8 5.5v13l10.5-6.5z',
    pause: 'M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z',
    batt: 'M3.5 8h15v8h-15zM20.5 10.5v3',
    sig: 'M5 17v-2M9 17v-5M13 17V9M17 17V6'
  };
  function svg(k, cls) { return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + IC[k] + '"/></svg>'; }

  // ---------- 狀態 ----------
  var cid = '', ch = null, P = null, X = null, xBusy = false, err = '', app = '', sub = null;
  var ask = { busy: false, reply: '', target: '' }, hint = '', mBusy = false;
  var D = null;   // 日記：{ list, err, date, res, busy, ans }
  var song = { id: '', audio: null, note: {} };
  var tick = 0;

  function readId() {
    var q = '';
    try { q = new URLSearchParams(location.search).get('c') || ''; } catch (e) { q = ''; }
    if (!q) { try { q = sessionStorage.getItem('warmth.taphone.char') || ''; } catch (e) { q = ''; } }
    return q;
  }
  function name() { return (P && P.character && P.character.name) || (ch && ch.name) || 'TA'; }
  function growOn() { return !(ch && ch.data && ch.data.growth && ch.data.growth.enabled === false); }

  function load() {
    err = ''; P = null; X = null; app = ''; sub = null; D = null; ask.reply = ''; hint = '';
    stopSong();
    paint();
    if (!cid) { pick(); return; }
    try { sessionStorage.setItem('warmth.taphone.char', cid); } catch (e) { /* 略過 */ }
    api('/api/characters/' + encodeURIComponent(cid)).then(function (c) { ch = c; paint(); }, function () { /* 只用來看養成模式，拿不到就算了 */ });
    api('/api/characters/' + encodeURIComponent(cid) + '/phone').then(function (r) {
      P = r; paint();
      if (r && r.privacy && !r.privacy.locked) loadExtras();
    }, function (e) { err = (e && e.status === 404) ? '找不到這位角色' : ((e && e.message) || '打不開'); paint(); });
  }
  function loadExtras() {
    if (xBusy) return;
    xBusy = true;
    api('/api/characters/' + encodeURIComponent(cid) + '/phone/extras').then(function (r) { X = r; }, function () { X = X || { failed: true }; }).then(function () { xBusy = false; paint(); });
  }

  // ---------- 換角色 ----------
  function pick() {
    view.innerHTML = '<p class="tp-loading" role="status">讀取角色…</p>';
    titleEl.textContent = 'TA 的手機'; subEl.textContent = '';
    api('/api/characters').then(function (list) {
      list = (Array.isArray(list) ? list : []).filter(function (c) { return c && c.id && c.kind !== 'npc'; });
      if (!list.length) { view.innerHTML = '<div class="tp-empty"><b>還沒有角色</b><p>先在聊天裡認識一位角色，才看得到 TA 的手機。</p></div>'; return; }
      view.innerHTML = '<div class="tp-pick"><h2>要看誰的手機？</h2><ul>' + list.map(function (c) {
        var a = safeImg(c.avatar);
        return '<li><button type="button" data-a="choose" data-id="' + esc(c.id) + '"><span class="tp-av">' + (a ? '<img alt="" src="' + esc(a) + '">' : esc(Array.from(c.name || 'T').slice(-1)[0])) + '</span><b>' + esc(c.name) + '</b>' + svg('back', 'chev') + '</button></li>';
      }).join('') + '</ul></div>';
    }, function (e) { view.innerHTML = '<div class="tp-empty"><b>讀不到角色</b><p>' + esc((e && e.message) || '') + '</p></div>'; });
  }

  // ---------- 畫面 ----------
  function paint() {
    titleEl.textContent = P ? name() + ' 的手機' : 'TA 的手機';
    subEl.textContent = P ? (P.privacy && P.privacy.locked ? '上鎖中' : app ? appLabel(app) : '桌面') : '';
    var wp = wall(P && P.wallpaper);
    var html = '<div class="tp-dev"><div class="tp-scr wp-' + wp + '">' +
      '<div class="tp-sb"><span>' + esc(P ? P.clock : '--:--') + '</span><i class="tp-isl" aria-hidden="true"></i><span class="tp-bt">' + svg('sig') + (P ? '<em>' + esc(P.battery) + '%</em>' + battery(P.battery) : '') + '</span></div>' +
      '<div class="tp-body" id="tpbody">' + body() + '</div>' +
      (P && !P.privacy.locked ? '<button type="button" class="tp-homebar" data-a="home" aria-label="回到桌面"><i></i></button>' : '<div class="tp-homebar" aria-hidden="true"><i></i></div>') +
      '</div></div>' + below();
    var sc = $('#tpbody'), top = sc && sc.getAttribute('data-k') === key() ? sc.scrollTop : 0;
    view.innerHTML = html;
    var nb = $('#tpbody');
    if (nb) { nb.setAttribute('data-k', key()); if (top) nb.scrollTop = top; }
  }
  // 桌布：後端依角色挑一個名字；認得的有自己的顏色，不認得的照名字分到六組備用色
  var WP = { dawn: 1, dusk: 1, ocean: 1, sunset: 1, sea: 1, mint: 1, peach: 1, night: 1, lilac: 1, sand: 1, rose: 1, forest: 1, ink: 1 };
  function wall(n) {
    n = String(n || '').replace(/[^\w-]/g, '');
    if (!n) return 'ink';
    if (WP[n]) return n;
    var h = 0; for (var i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0;
    return 'h' + (h % 6);
  }
  function pg(n) { n = String(n || ''); return WP[n] && n !== 'forest' && n !== 'ink' ? n : 'default'; }   // 相冊照片的底色（後端的名字跟桌布同一組）
  function key() { return app + ':' + (sub == null ? '' : sub); }
  function battery(v) {
    var w = Math.max(1, Math.min(13, Math.round((Number(v) || 0) / 100 * 13)));
    return '<svg class="batt' + (v <= 20 ? ' low' : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + IC.batt + '"/><rect x="5" y="9.5" width="' + w + '" height="5" rx="1"/></svg>';
  }
  function appLabel(id) { var a = P && P.apps ? P.apps.filter(function (x) { return x.id === id; })[0] : null; return a ? a.label : ''; }

  function body() {
    if (err) return '<div class="tp-center"><p>打不開 ' + esc(name()) + ' 的手機。</p><p class="tp-sub">' + esc(err) + '</p><button type="button" class="tp-pbtn" data-a="retry">再試一次</button></div>';
    if (!P) return '<div class="tp-center tp-sub">開機中…</div>';
    if (P.privacy && P.privacy.locked) return lockScreen('phone');
    if (!app) return desk();
    return '<div class="tp-app app-' + esc(app) + '"><div class="tp-ah"><button type="button" class="tp-aback" data-a="' + (sub != null ? 'up' : 'home') + '">' + svg('back') + (sub != null ? '返回' : '桌面') + '</button><h2>' + svg(app in IC ? app : 'memo', 'ai') + esc(appLabel(app)) + '</h2></div>' + appBody() + '</div>';
  }
  function cool() { var s = P && P.privacy; var u = ask.coolUntil || (s && s.cooldownUntil) || 0; return u ? Math.max(0, Math.ceil((u - Date.now()) / 1000)) : 0; }
  function lockScreen(target) {
    var c = cool(), d = String(P.date || '').replace(/-/g, '/');
    return '<div class="tp-lock">' + svg('lock', 'lk') + '<div class="tp-day">' + esc(d) + '</div><div class="tp-big">' + esc(P.clock) + '</div>' +
      '<p>這是 ' + esc(name()) + ' 的' + (target === 'diary' ? '日記' : '手機') + '，要先問過 TA。</p>' +
      (ask.reply && ask.target === target ? '<p class="tp-reply">「' + esc(ask.reply) + '」</p>' : '') +
      '<button type="button" class="tp-pbtn" data-a="ask" data-t="' + target + '"' + (ask.busy || c > 0 ? ' disabled' : '') + '>' + (ask.busy ? esc(name()) + ' 在想…' : c > 0 ? c + ' 秒後可以再問' : '向 TA 申請查看') + '</button>' +
      '<p class="tp-sub">TA 答不答應，看你們的關係和 TA 現在的心情。回覆也會出現在聊天裡。</p></div>';
  }
  function desk() {
    var now = (P.schedule || []).filter(function (s) { return s.now; })[0];
    var apps = (P.apps || []).filter(function (a) { return a.state !== 'soon'; });
    return '<div class="tp-desk"><div class="tp-wid"><div><b class="tp-big">' + esc(P.clock) + '</b><span class="tp-day">' + esc(String(P.date || '').replace(/-/g, '/')) + '</span></div>' +
      (now ? '<p class="tp-now"><small>現在</small>' + esc(now.activity) + (now.place ? '<em>＠' + esc(now.place) + '</em>' : '') + '</p>' : '') + '</div>' +
      (ask.reply && ask.target === 'phone' ? '<p class="tp-reply">「' + esc(ask.reply) + '」</p>' : '') +
      '<div class="tp-grid">' + apps.map(function (a) {
        var lk = a.state === 'locked';
        return '<button type="button" class="tp-appic ic-' + esc(a.id) + (lk ? ' locked' : '') + '" data-a="app" data-id="' + esc(a.id) + '" aria-label="' + esc(a.label + (lk ? '（還沒解鎖）' : '')) + '"><span class="ico">' + svg(a.id in IC ? a.id : 'memo') + (lk ? '<i class="badge">' + svg('lock') + '</i>' : '') + '</span><span class="lb">' + esc(a.label) + '</span></button>';
      }).join('') + '</div>' +
      (hint ? '<p class="tp-hint" role="status">' + svg('lock') + esc(hint) + '</p>' : '') +
      (P.privacy && P.privacy.enabled && P.privacy.until ? '<p class="tp-until">' + esc(name()) + ' 答應讓你看到 ' + hm(P.privacy.until) + '</p>' : '') + '</div>';
  }
  function hm(ts) { var d = new Date(ts); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function md(ts) { var d = new Date(ts); return (d.getMonth() + 1) + '/' + d.getDate(); }
  function nl(t) { return esc(t).replace(/\n/g, '<br>'); }
  function empty(t) { return '<p class="tp-sub tp-pad">' + esc(t) + '</p>'; }

  function appBody() {
    var day = P.day || { memos: [], searches: [], playlist: [] };
    if (app === 'schedule') {
      var s = P.schedule || [];
      if (!s.length) return empty('今天沒有排行程。');
      return '<ol class="tp-tl">' + s.map(function (x) {
        return '<li class="' + (x.now ? 'now' : '') + '"><span class="t">' + esc(x.time) + '</span><div><b>' + esc(x.activity) + (x.place ? '<em>＠' + esc(x.place) + '</em>' : '') + (x.now ? '<i class="tag">現在</i>' : '') + (x.busy ? '<i class="tag busy">在忙</i>' : '') + '</b>' +
          (x.mood ? '<small>心情：' + esc(x.mood) + '</small>' : '') + (x.inner ? '<small class="inner">「' + esc(x.inner) + '」</small>' : '') + '</div></li>';
      }).join('') + '</ol>';
    }
    if (app === 'memo') {
      if (!day.memos.length) return empty('備忘錄是空的。');
      return '<div class="tp-memos">' + day.memos.map(function (m) { return '<article><b>' + esc(m.title) + '</b><p>' + nl(m.body) + '</p></article>'; }).join('') + '</div>';
    }
    if (app === 'search') {
      return '<div class="tp-sbar">' + svg('search') + '搜尋</div>' + (day.searches.length ? '<ul class="tp-list">' + day.searches.map(function (q) { return '<li>' + svg('search', 'li') + esc(q) + '</li>'; }).join('') + '</ul>' : empty('最近沒有搜尋什麼。'));
    }
    if (app === 'music') {
      if (!day.playlist.length) return empty('最近沒在聽歌。');
      return '<ul class="tp-songs">' + day.playlist.map(function (x, i) {
        var on = song.id === 's' + i;
        return '<li class="' + (on ? 'on' : '') + '"><span class="art a' + (i % 6) + '">' + svg('music') + '</span><button type="button" class="pl" data-a="song" data-i="' + i + '" aria-label="' + (on ? '暫停 ' : '試聽 ') + esc(x.title) + '">' + svg(on ? 'pause' : 'play') + '</button>' +
          '<div><b>' + esc(x.title) + '</b><small>' + esc(x.artist || '未知歌手') + '</small>' + (x.why ? '<p>' + esc(x.why) + '</p>' : '') + (song.note['s' + i] ? '<p class="n">' + esc(song.note['s' + i]) + '</p>' : '') + '</div></li>';
      }).join('') + '</ul>';
    }
    if (app === 'diary') return diaryBody();
    if (!X) return empty('讀取中…');
    if (X.failed) return empty('現在還看不到。');
    if (app === 'chatlog') {
      var cs = X.chats;
      if (!cs) return empty('現在還看不到。');
      if (sub != null && cs[sub]) {
        var t = cs[sub];
        return '<div class="tp-thread"><p class="tp-with">' + esc(t.with) + (t.role ? '<i class="tag">' + esc(t.role) + '</i>' : '') + '</p><ol>' + (t.lines || []).map(function (l) {
          var me = l.who === 'ta' || l.who === name();
          return '<li class="' + (me ? 'me' : 'them') + '"><span class="sr">' + esc(me ? name() : l.who) + '：</span>' + esc(l.text) + '</li>';
        }).join('') + '</ol><p class="tp-sub tp-pad">唯讀：這是 ' + esc(name()) + ' 自己的對話，你只能看。</p></div>';
      }
      if (!cs.length) return empty('今天還沒和別人聊天。');
      return '<ul class="tp-chats">' + cs.map(function (c, i) {
        var last = c.lines && c.lines.length ? c.lines[c.lines.length - 1] : null;
        return '<li><button type="button" data-a="sub" data-i="' + i + '"><span class="tp-av">' + esc(Array.from(c.with || '?')[0]) + '</span><span class="mid"><b>' + esc(c.with) + (c.kind === 'ai' ? '<i class="tag">你的角色</i>' : c.role ? '<i class="tag">' + esc(c.role) + '</i>' : '') + '</b><small>' + esc(last ? last.text : '') + '</small></span><time>' + (c.at ? hm(c.at) : '') + '</time></button></li>';
      }).join('') + '</ul>';
    }
    if (app === 'photos') {
      var ph = X.photos;
      if (!ph) return empty('現在還看不到。');
      if (!ph.length) return empty('今天還沒拍照。');
      if (sub != null && ph[sub]) {
        var p = ph[sub];
        return '<div class="tp-viewer"><div class="tp-pol big"><span class="pic pg-' + pg(p.gradient) + '"><i class="tag">' + esc(p.kindLabel) + '</i></span><span class="cap">' + esc(p.caption) + '</span></div>' +
          '<div class="tp-vnav"><button type="button" data-a="sub" data-i="' + ((sub - 1 + ph.length) % ph.length) + '" aria-label="上一張">' + svg('back') + '</button><span>' + (sub + 1) + ' / ' + ph.length + '</span><button type="button" class="nx" data-a="sub" data-i="' + ((sub + 1) % ph.length) + '" aria-label="下一張">' + svg('back') + '</button></div></div>';
      }
      return '<ul class="tp-album">' + ph.map(function (p, i) {
        return '<li><button type="button" class="tp-pol" data-a="sub" data-i="' + i + '" aria-label="看照片：' + esc(p.kindLabel + '，' + p.caption) + '"><span class="pic pg-' + pg(p.gradient) + '"><i class="tag">' + esc(p.kindLabel) + '</i></span><span class="cap">' + esc(p.caption) + '</span></button></li>';
      }).join('') + '</ul>';
    }
    if (app === 'track') {
      var tr = X.track;
      if (!tr) return empty('現在還看不到。');
      var pt = function (i) { var n = tr.nodes[i]; return n ? { x: 24 + n.x * 252, y: 24 + n.y * 150 } : null; };
      var pts = (tr.path || []).map(pt).filter(Boolean), d = pts.map(function (q, i) { return (i ? 'L' : 'M') + q.x.toFixed(1) + ' ' + q.y.toFixed(1); }).join(' ');
      var last = tr.path && tr.path.length ? tr.path[tr.path.length - 1] : -1;
      var lbl = tr.stops && tr.stops.length ? name() + '今天去過：' + tr.stops.map(function (s) { return s.place; }).join('、') : name() + '今天還沒出門';
      return '<div class="tp-track"><svg viewBox="0 0 300 210" role="img" aria-label="' + esc(lbl) + '"><g class="deco"><rect x="14" y="16" width="86" height="54" rx="10"/><rect x="118" y="26" width="64" height="76" rx="10"/><rect x="200" y="14" width="86" height="60" rx="10"/><rect x="22" y="100" width="72" height="62" rx="10"/><rect x="196" y="98" width="84" height="66" rx="10"/><path d="M0 86H300M108 0V210M190 0V210M0 176H300"/></g>' +
        (pts.length > 1 ? '<path class="route" d="' + d + '"/>' : '') +
        (tr.nodes || []).map(function (n, i) { var q = pt(i); return '<g class="node' + (i === last ? ' cur' : '') + '"><circle cx="' + q.x + '" cy="' + q.y + '" r="' + (i === last ? 7 : 5) + '"/><text x="' + q.x + '" y="' + (q.y + 19) + '" text-anchor="middle">' + esc(Array.from(n.place || '').slice(0, 6).join('')) + '</text></g>'; }).join('') + '</svg>' +
        (tr.stops && tr.stops.length ? '<ol class="tp-stops">' + tr.stops.map(function (s, i) { return '<li class="' + (i === tr.stops.length - 1 ? 'cur' : '') + '"><span class="t">' + esc(s.from) + '–' + esc(s.to) + '</span><div><b>' + esc(s.place) + '<em>' + esc(s.minutes) + ' 分鐘</em></b><small>' + esc(s.activity) + '</small></div></li>'; }).join('') + '</ol>' : empty('今天還沒有去哪裡。')) + '</div>';
    }
    if (app === 'wallet') {
      var w = X.wallet;
      if (!w) return empty('現在還看不到。');
      var yuan = function (v) { return Math.round(Number(v) || 0) + ' 元'; };
      return '<div class="tp-wallet"><section><header><h3>今天的花費</h3><b>' + yuan(w.total) + '</b></header><ul>' + ((w.entries || []).length ? w.entries.map(function (e) { return '<li><span class="t">' + esc(e.time) + '</span><span class="w">' + esc(e.purpose) + '<small>' + esc(e.place) + '</small></span><span class="m">' + yuan(e.amount) + '</span></li>'; }).join('') : '<li class="tp-sub">今天還沒花錢。</li>') + '</ul></section>' +
        '<section class="fy"><header><h3>為你花的</h3><b>' + yuan(w.forYou && w.forYou.total) + '</b></header><ul>' + (w.forYou && w.forYou.recent && w.forYou.recent.length ? w.forYou.recent.map(function (e) { return '<li><span class="t">' + md(e.at) + '</span><span class="w">' + esc(e.label) + '</span><span class="m">' + yuan(e.amount) + '</span></li>'; }).join('') : '<li class="tp-sub">' + esc(name()) + ' 還沒有為你花過錢。</li>') + '</ul></section></div>';
    }
    return empty('這個 App 還沒做好。');
  }

  // ---------- 日記 ----------
  function openDiary() {
    D = { list: null, err: '', date: '', res: null, busy: false, ans: '' };
    api('/api/characters/' + encodeURIComponent(cid) + '/diary').then(function (r) { D.list = r; paint(); }, function (e) { D.err = (e && e.message) || '打不開'; paint(); });
  }
  function diaryBody() {
    if (!D) return empty('讀取中…');
    if (D.err) return empty(D.err);
    if (!D.list) return empty('讀取中…');
    if (D.list.privacy && D.list.privacy.locked) return lockScreen('diary');
    if (D.date) {
      if (!D.res) return empty('翻到那一頁…');
      var e = D.res.entry, lk = D.res.lock || {};
      if (e) return '<article class="tp-entry"><header><b>' + esc(String(e.date || D.date).replace(/-/g, '/')) + '</b>' + (e.mood ? '<i class="tag">' + esc(e.mood) + '</i>' : '') + '</header><p>' + nl(e.text) + '</p></article>';
      if (lk.locked && lk.reason === 'quiz') {
        return '<div class="tp-quiz">' + svg('lock', 'lk') + '<p>這一頁鎖著。答對這一題才翻得開：</p><b>' + esc(lk.question || '') + '</b>' +
          (lk.answerable ? (Number(lk.attemptsLeft) > 0 ? '<form data-f="ans"><input class="tp-in" name="a" maxlength="60" autocomplete="off" placeholder="你的答案" aria-label="答案" value="' + esc(D.ans) + '"><button class="tp-pbtn" type="submit"' + (D.busy ? ' disabled' : '') + '>' + (D.busy ? '對答案中…' : '回答') + '</button></form><p class="tp-sub">今天還可以答 ' + esc(lk.attemptsLeft) + ' 次</p>' : '<p class="tp-sub">今天的機會用完了，明天再試。</p>') : '') + (D.wrong ? '<p class="tp-bad">不對喔。</p>' : '') + '</div>';
      }
      if (lk.locked) return empty('這一頁現在看不到。');
      return empty('這天的日記還沒寫好（TA 晚上才會寫）。');
    }
    var ds = D.list.dates || [];
    if (!ds.length) return empty(name() + ' 還沒寫日記。');
    var opened = D.list.full ? null : (D.list.opened || []);
    return '<ul class="tp-list tp-dates">' + ds.map(function (d) {
      var open = !opened || opened.indexOf(d) >= 0;
      return '<li><button type="button" data-a="dday" data-d="' + esc(d) + '">' + svg(open ? 'diary' : 'lock', 'li') + esc(d.replace(/-/g, '/')) + (open ? '' : '<small>要答一題</small>') + '</button></li>';
    }).join('') + '</ul>';
  }
  function openDay(d) {
    D.date = d; D.res = null; D.ans = ''; D.wrong = false; sub = d; paint();
    api('/api/characters/' + encodeURIComponent(cid) + '/diary?date=' + encodeURIComponent(d)).then(function (r) { if (D && D.date === d) { D.res = r; paint(); } }, function (e) { if (D && D.date === d) { D.res = { entry: null, lock: { locked: true } }; toast((e && e.message) || '翻不開'); paint(); } });
  }
  function answer(a) {
    if (!D || D.busy || !a.trim()) return;
    D.busy = true; D.ans = a; paint();
    var d = D.date;
    api('/api/characters/' + encodeURIComponent(cid) + '/diary/answer', { body: { date: d, answer: a } }).then(function (r) {
      if (!D || D.date !== d) return;
      D.busy = false;
      if (r && r.correct) { D.res = { entry: r.entry, lock: r.lock }; if (D.list && D.list.opened) D.list.opened.push(d); toast('答對了'); }
      else { D.wrong = true; if (r && r.lock) D.res = { entry: null, lock: r.lock }; }
      paint();
    }, function (e) { if (D) D.busy = false; toast((e && e.message) || '沒有送出去'); paint(); });
  }

  // ---------- 手機下面：互相開放、說明 ----------
  function below() {
    if (!P) return '';
    var out = '';
    if (!P.privacy.locked && X && X.mutual && X.mutual.available) {
      var on = !!X.mutual.on;
      out += '<button type="button" class="tp-row" data-a="mutual" role="switch" aria-checked="' + on + '"' + (mBusy ? ' disabled' : '') + '><span><b>互相開放手機</b><small>' + esc(name()) + ' 知道你會看，也不會介意。</small></span><i class="tp-sw' + (on ? ' on' : '') + '" aria-hidden="true"></i></button>';
    }
    var locked = (P.apps || []).some(function (a) { return a.state === 'locked'; });
    var notes = [];
    if (P.privacy.enabled) notes.push(esc(name()) + ' 把手機設成要先問過才能看。');
    if (locked && growOn()) notes.push('有些 App 要你們更親近才打得開（點一下看還差什麼）。不想等，可以在聊天室的資料卡關掉「養成模式」，看手機就直接全開。');
    notes.push('這是 ' + esc(name()) + ' 在餘溫裡的手機：內容依 TA 的設定和今天的行程生成，不是任何人真實的手機。');
    return '<div class="tp-below">' + out + notes.map(function (t) { return '<p>' + t + '</p>'; }).join('') + '</div>';
  }

  // ---------- 動作 ----------
  function openApp(id) {
    var a = (P.apps || []).filter(function (x) { return x.id === id; })[0];
    if (!a) return;
    hint = '';
    if (a.state === 'locked') { hint = a.hint || '還不能看'; paint(); return; }
    if (a.state !== 'open') return;
    api('/api/characters/' + encodeURIComponent(cid) + '/phone/open', { body: { app: id } }).catch(function () { /* 只是記一筆 */ });
    app = id; sub = null;
    if (id === 'diary') openDiary();
    if (/^(chatlog|photos|track|wallet)$/.test(id) && !X) loadExtras();
    paint();
    var b = $('#tpbody'); if (b) b.scrollTop = 0;
  }
  function home() { stopSong(); app = ''; sub = null; D = null; paint(); }
  function up() { if (app === 'diary' && D) { D.date = ''; D.res = null; } sub = null; paint(); }
  function askTA(target) {
    if (ask.busy) return;
    ask.busy = true; ask.target = target; paint();
    api('/api/characters/' + encodeURIComponent(cid) + '/privacy/request', { body: { target: target } }).then(function (r) {
      ask.busy = false;
      ask.reply = (r && r.reply) || (r && r.granted ? '好吧，給你看。' : '現在不太方便。');
      if (r && r.state) { if (target === 'phone') P.privacy = r.state; else if (D && D.list) D.list.privacy = r.state; ask.coolUntil = r.state.cooldownUntil || 0; }
      if (r && r.granted) { if (target === 'phone') { P.privacy.locked = false; reloadPhone(); } else openDiary(); }
      paint(); coolTick();
    }, function (e) {
      ask.busy = false;
      var st = e && e.data && e.data.state;
      if (st) { ask.coolUntil = st.cooldownUntil || 0; if (target === 'phone') P.privacy = st; }
      toast((e && e.message) || '沒問成');
      paint(); coolTick();
    });
  }
  function reloadPhone() {
    api('/api/characters/' + encodeURIComponent(cid) + '/phone').then(function (r) { P = r; paint(); if (!r.privacy.locked) loadExtras(); }, function () { /* 留著原本的 */ });
  }
  function coolTick() {
    clearInterval(tick);
    if (cool() <= 0) return;
    tick = setInterval(function () { if (document.hidden) return; var c = cool(); var b = view.querySelector('[data-a="ask"]'); if (b) { b.textContent = c > 0 ? c + ' 秒後可以再問' : '向 TA 申請查看'; b.disabled = c > 0; } if (c <= 0) clearInterval(tick); }, 1000);
  }
  function setMutual() {
    if (mBusy || !X || !X.mutual) return;
    var next = !X.mutual.on;
    mBusy = true; paint();
    api('/api/characters/' + encodeURIComponent(cid) + '/phone/mutual', { body: { on: next } }).then(function (r) {
      X.mutual = { available: !!r.available, on: !!r.on };
      toast(r.on ? '互相開放了：' + name() + ' 知道你會看' : '關掉了互相開放');
    }, function (e) { toast((e && e.message) || '沒有改成功'); }).then(function () { mBusy = false; paint(); });
  }
  function stopSong() { if (song.audio) { try { song.audio.pause(); } catch (e) { /* 略過 */ } } song.audio = null; song.id = ''; }
  function playSong(i) {
    var x = P.day && P.day.playlist ? P.day.playlist[i] : null, id = 's' + i;
    if (!x) return;
    if (song.id === id) { stopSong(); paint(); return; }
    stopSong();
    song.note[id] = '找試聽中…'; paint();
    api('/api/music/search?q=' + encodeURIComponent((x.title + ' ' + (x.artist || '')).trim())).then(function (list) {
      var u = (Array.isArray(list) ? list : []).filter(function (s) { return s && s.previewUrl; })[0];
      if (!u) { song.note[id] = '找不到試聽'; paint(); return; }
      var au = new Audio(u.previewUrl);
      song.audio = au; song.id = id; song.note[id] = '';
      au.onended = function () { if (song.audio === au) { song.id = ''; song.audio = null; paint(); } };
      return au.play().then(function () { paint(); });
    }).catch(function () { song.note[id] = '找不到試聽'; song.id = ''; paint(); });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]');
    if (!b) return;
    var a = b.getAttribute('data-a');
    if (a === 'back') { stopSong(); if (W) W.back(); else history.back(); }
    else if (a === 'pick') { stopSong(); cid = ''; P = null; pick(); }
    else if (a === 'choose') { cid = b.getAttribute('data-id') || ''; ch = null; load(); }
    else if (a === 'retry') load();
    else if (a === 'home') home();
    else if (a === 'up') up();
    else if (a === 'app') openApp(b.getAttribute('data-id'));
    else if (a === 'sub') { sub = Number(b.getAttribute('data-i')); paint(); var bd = $('#tpbody'); if (bd) bd.scrollTop = 0; }
    else if (a === 'ask') askTA(b.getAttribute('data-t') || 'phone');
    else if (a === 'mutual') setMutual();
    else if (a === 'song') playSong(Number(b.getAttribute('data-i')));
    else if (a === 'dday') openDay(b.getAttribute('data-d'));
  });
  document.addEventListener('submit', function (e) {
    var f = e.target.closest('form[data-f="ans"]');
    if (!f) return;
    e.preventDefault();
    answer(String((f.elements.a && f.elements.a.value) || ''));
  });
  // 看不見的時候（外殼蓋住、收到背景）試聽停掉
  document.addEventListener('visibilitychange', function () { if (document.hidden && song.audio) { stopSong(); paint(); } });
  document.addEventListener('wos:covered', function () { if (song.audio) { stopSong(); paint(); } });
  // 從聊天室再點一次（換了一位角色）：重新讀
  // 關掉後很快又打開（外殼把這一頁留著）：換了角色就重新讀；同一位就把資料更新一次（隱私、時間、今天的內容可能變了）
  document.addEventListener('wos:shown', function () {
    var q = ''; try { q = sessionStorage.getItem('warmth.taphone.char') || ''; } catch (e) { q = ''; }
    if (q && q !== cid) { cid = q; ch = null; load(); return; }
    if (!cid || !P) return;
    ask.reply = ''; hint = '';
    api('/api/characters/' + encodeURIComponent(cid)).then(function (c) { ch = c; paint(); }, function () { /* 略過 */ });
    api('/api/characters/' + encodeURIComponent(cid) + '/phone').then(function (r) {
      var was = P.privacy && P.privacy.locked;
      P = r;
      if (r.privacy.locked || (app && !(r.apps || []).some(function (x) { return x.id === app && x.state === 'open'; }))) { stopSong(); app = ''; sub = null; D = null; }
      paint();
      if (!r.privacy.locked) { X = was ? null : X; xBusy = false; loadExtras(); }
    }, function () { /* 留著原本的 */ });
  });
  window.addEventListener('wos:park', function () { if (song.audio) { stopSong(); paint(); } });

  cid = readId();
  load();
})();
