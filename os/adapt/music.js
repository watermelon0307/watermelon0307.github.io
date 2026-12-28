// Only loaded by Music.dc.html. Shared helpers live in ../adapters.js.
'use strict';
window.WOS?.bindPageAdapter?.('Music', function ({
  W, LIVE, slotKey, hashHue, lastChar, hsl, reloadOnFlag, fxFlag, loadFx
}) {
  // ============================================================
  // 音樂：網易雲雲端播放器（外層的全域面板，換畫面不會斷）
  // ============================================================
  W.adapt('Music', function (inst) {
    var host = W.host;
    if (!host || !host.music) return;
    var root = W.root(), scroller = root && root.querySelector(':scope > .ns');
    if (!scroller) return;
    var css = document.createElement('style');
    css.textContent =
      '.wos-ncm{position:relative;margin:10px 0 2px;padding:8px 8px 8px 10px;border-radius:18px;display:flex;flex-direction:column;gap:8px}' +
      '.wos-ncm .h{display:flex;align-items:center;gap:10px}' +
      '.wos-ncm .lg{width:30px;height:30px;flex:none;border-radius:15px;display:flex;align-items:center;justify-content:center;background:radial-gradient(120% 120% at 30% 20%,#FF9AA8,#E5474F 55%,#9E1F33);box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 8px 18px -8px rgba(229,71,79,.8)}' +
      '.wos-ncm .lg.pl{animation:wosspin 6s linear infinite}@keyframes wosspin{to{transform:rotate(360deg)}}' +
      '.wos-ncm b{display:block;font-size:13.5px;letter-spacing:.02em}.wos-ncm small{display:block;margin-top:1px;font-size:11.5px;color:#AEBCDC;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.wos-ncm .t{flex:1;min-width:0}.wos-ncm .r{display:flex;gap:6px;flex:none}' +
      '.wos-ncm button{height:32px;padding:0 13px;border-radius:16px;font-size:12.5px;font-weight:800;color:#EAF1FF;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(200,215,255,.18)}' +
      '.wos-ncm button.p{color:#0B0A24;background:linear-gradient(rgba(255,255,255,.3),rgba(255,255,255,0) 55%),linear-gradient(110deg,#8FB8FF,#B49CFF 55%,#FF9FCF)}';
    document.head.appendChild(css);
    var card = document.createElement('div');
    card.className = 'gls wos-ncm';
    var search = scroller.querySelector('input'), anchor = search;
    while (anchor && anchor.parentElement !== scroller) anchor = anchor.parentElement;
    scroller.insertBefore(card, anchor ? anchor.nextSibling : scroller.firstChild);
    function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    // 網易雲：卡片上直接掃碼登入（雲端各自登入；通行證只存在這個瀏覽器的 warmth.ncm.auth，與雲端播放器共用）
    // 跟網易雲說話的部分在共用的 os/ncm-client.js（window.YWNcmClient：音樂伺服器位址、X-NCM-Auth、逾時、錯誤分類），這裡只呼叫它
    var AUTH = 'warmth.ncm.auth', me = null, qrKey = '', qrS = '', qrT = 0, busy = false, msg = '';
    function NC() { return window.YWNcmClient || null; }
    function getAuth() { var C = NC(); if (C) return C.getAuth(); try { return localStorage.getItem(AUTH) || ''; } catch (e) { return ''; } }
    function setAuth(v) { var C = NC(); if (C) { C.setAuth(v); return; } try { if (v) localStorage.setItem(AUTH, v); else localStorage.removeItem(AUTH); } catch (e) { /* 略過 */ } }
    function load(src) { return new Promise(function (ok) { var s = document.createElement('script'); s.src = src; s.onload = s.onerror = function () { ok(); }; document.head.appendChild(s); }); }
    var ready = Promise.all([
      NC() ? 0 : load('ncm-client.js'),   // Music.dc.html 已經先載入；萬一沒有就在這裡補
      window.qrcode ? 0 : load('../vendor/qrcode-generator/qrcode.js'),
      window.WarmthMusicSrc ? 0 : load('music-src.js')
    ]).then(function () { var C = NC(); if (!C) return ''; hookAuth(); return C.ready(); });
    var hooked = false;
    function hookAuth() { var C = NC(); if (!C || hooked) return; hooked = true; C.onAuthInvalid(function () { me = null; }); }   // 伺服器說通行證失效：用戶端清掉，這裡當作沒登入
    hookAuth();
    ready.then(function () { if (SRC()) render(); });
    function client() { var C = NC(); return C ? Promise.resolve(C) : ready.then(function () { if (!NC()) throw new Error('音樂來源暫時連不上（音樂的程式沒有載入），重新打開「音樂」再試'); return NC(); }); }
    // 本機的歌（os/music-local.js）：編號落在它那一段就在這台裝置上回答，不送去音樂伺服器
    function LOC() { return window.WarmthLocalMusic || null; }
    function isLoc(id) { var L = LOC(); return !!(L && id && L.isLocal(id)); }
    function call(path, q) { if (q && isLoc(q.id)) return LOC().answer(path, q); return client().then(function (C) { return C.call(path, q); }); }
    function status() {
      if (!getAuth()) { me = null; render(); return; }
      ready.then(function () { return call('/api/status'); }).then(function (st) { me = st && st.loggedIn ? st : null; render(); if (inst && panel && view === 'disc') setView('disc'); loadHome(); }).catch(function () { render(); });
    }
    function stopQr() { clearTimeout(qrT); qrT = 0; qrKey = ''; qrS = ''; }
    function startQr() {
      stopQr(); busy = true; msg = '取得二維碼中…（雲端第一次要等它醒來）'; render();
      ready.then(function () { return call('/api/unikey'); }).then(function (d) {
        busy = false; qrKey = d.unikey; qrS = d.s || ''; msg = '用網易雲 App「掃一掃」掃描';
        var img = '';
        try { var q = window.qrcode(0, 'M'); q.addData(d.qrurl); q.make(); img = q.createDataURL(6, 4); } catch (e) { img = ''; }
        render(img); poll(qrKey);
      }).catch(function (e) { busy = false; msg = e.status === 404 ? '雲端音樂伺服器還是舊版，暫時不能掃碼：要到 Render 把音樂伺服器部署成最新版。現在可以先按「先不登入，直接聽」。' : e.message; render(); });
    }
    function poll(key) {
      qrT = setTimeout(function () {
        if (qrKey !== key) return;
        call('/api/check', { key: key, s: qrS }).then(function (r) {
          if (qrKey !== key) return;
          var el = card.querySelector('.qst');
          if (r.code === 800) { stopQr(); msg = '二維碼過期了，按「重新取得」'; render(); return; }
          if (r.code === 803) { if (r.auth) setAuth(r.auth); stopQr(); msg = ''; status(); return; }
          if (r.code === -462 || r.code === 8821) { stopQr(); msg = '網易雲擋下了這台音樂伺服器（要求驗證），暫時不能掃碼。可以先按「先不登入，直接聽」。'; render(); return; }
          if (el) el.textContent = r.code === 802 ? (r.nickname ? r.nickname + '，' : '') + '請在手機上按「確認登入」' : r.code === 801 ? '用網易雲 App「掃一掃」掃描' : (r.message || ('登入被拒絕（code ' + r.code + '）'));
          poll(key);
        }).catch(function (e) { var el = card.querySelector('.qst'); if (el) el.textContent = e.message; poll(key); });
      }, 2000);
    }
    var lastImg = '';
    // ---------- 平台切換：網易雲音樂｜Spotify｜QQ 音樂（清單在 music-src.js） ----------
    function SRC() { return window.WarmthMusicSrc || null; }
    var qqMsg = '', qqText = '';
    function srcTabs() {
      var R = SRC(); if (!R) return '';
      var cur = R.current();
      return '<div class="nsrc" role="tablist" aria-label="音樂平台">' + R.list().map(function (p) {
        var on = p.id === cur;
        return '<button type="button" role="tab" aria-selected="' + on + '" class="' + (on ? 'on' : '') + '" data-src="' + esc(p.id) + '">' + esc(p.name) + (p.ready ? '' : '<i>還不能直接播</i>') + '</button>';
      }).join('') + '</div>';
    }
    function otherHtml(p) {
      return srcTabs() + '<div class="h"><span class="lg lgq" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18.5V6l10-2v12.5"/><circle cx="6.5" cy="18.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/></svg></span>' +
        '<div class="t"><b>' + esc(p.name) + '</b><small>還沒有能直接播放的介面</small></div></div>' +
        '<p class="nwhy">' + esc(p.why || '這個平台還沒接上。') + '</p>' +
        '<form class="nqq"><textarea rows="3" maxlength="2000" aria-label="貼上' + esc(p.name) + '分享的文字，或「歌手 - 歌名」" placeholder="例：分享周杰倫的單曲《晴天》&#10;或：周杰倫 - 晴天">' + esc(qqText) + '</textarea>' +
        '<button class="p" type="submit">到網易雲找這首</button></form>' +
        (qqMsg ? '<p class="qst" role="status">' + esc(qqMsg) + '</p>' : '');
    }
    // Spotify 遙控已登入的裝置，與網易雲的音訊、搜尋、一起聽佇列分開。只有選到分頁才載入。
    var refreshSpotify = null;
    function spotifyMCP() { try { return window.top.WMCP || window.WMCP; } catch (e) { return window.WMCP; } }
    function showSpotify() {
      if (card.getAttribute('data-plat') === 'spotify') return; // 外層播放器的更新不重畫搜尋框
      card.setAttribute('data-plat', 'spotify');
      card.innerHTML = srcTabs() + '<section class="nspotify" aria-label="Spotify"><p class="qst">載入 Spotify…</p></section>';
      var box = card.querySelector('.nspotify');
      Promise.all([spotifyMCP() ? 0 : load('mcp.js'), window.WarmthSpotify ? 0 : load('music-spotify.js')]).then(function () {
        if (!card.contains(box)) return;
        if (!window.WarmthSpotify || !spotifyMCP()) {
          box.innerHTML = '<p class="qst">載入失敗，請切換分頁再試。</p>';
          return;
        }
        refreshSpotify = window.WarmthSpotify(box, spotifyMCP(), W, esc);
      });
    }
    window.addEventListener('wos:unpark', function () { if (refreshSpotify) refreshSpotify(); });
    window.addEventListener('storage', function (e) {
      if (refreshSpotify && (!e.key || /^warmth\.connect\.(servers|perms)$/.test(e.key))) refreshSpotify(e.key === 'warmth.connect.perms');
    });
    // 本機分頁要用到的播放與提示（畫面在 os/music-local.js）
    var locCtx = { card: card, esc: esc, toast: W.toast, go: function (p) { W.go(p); }, refresh: function () { render(); }, now: function () { return nowId(); },
      nameOf: function (id) { var A = null; try { A = window.top.WarmthTaMusic; } catch (e) { A = null; } return A && A.nameOf ? A.nameOf(id) : 'TA'; },
      current: function () { return shelfOf(inst && inst.song(nowId())); },
      play: function (list, s) { if (!inst) return; unlock(); var ids = list.map(addSong); inst.play(-Number(s.id), ids); render(); } };
    // 帳號名片、私人 FM、轉發評論（畫面在 os/music-net.js）
    var NET = window.WarmthMusicNet || null;
    var netCtx = { esc: esc, big: function (n) { return big(n); }, me: function () { return me; }, lists: function () { return lists; }, call: function (p, q) { return call(p, q); }, refresh: function () { render(); }, unlock: function () { unlock(); }, add: function (r) { return addSong(r); },
      now: function () { return nowId(); }, queue: function () { return inst.state.queue; }, play: function (id, ids) { inst.play(id, ids); }, append: function (ids) { inst.setState({ queue: inst.state.queue.concat(ids) }); }, api: function (p, o) { return W.api(p, o); }, toast: W.toast,
      chat: function (conv) { if (W.conversationIntent) W.conversationIntent.send(conv); W.go('Main.dc.html'); } };
    function shelfOf(so) { return so && so.ncm ? { id: so.ncm, t: so.t, a: (so.a || []).join(' / '), al: so.al, pic: so.pic, d: so.dm || so.d, local: isLoc(so.ncm) && LOC().trackOf(so.ncm) ? LOC().trackOf(so.ncm).id : '' } : null; }
    if (window.WarmthShelf) window.WarmthShelf.onChange(function () { likedFromShelf(); render(); });
    // 紅心：畫面上的「喜歡」跟餘溫自己的收藏同一份（以前只存在記憶體，重開就不見）
    function likedFromShelf() { if (!inst || !window.WarmthShelf) return; var m = {}; window.WarmthShelf.read().liked.forEach(function (x) { m[-x.id] = true; }); inst.setState({ liked: m }); }
    if (inst) inst.onLike = function (so, on) {
      var x = shelfOf(so); if (!x || !window.WarmthShelf) return '';
      var r = window.WarmthShelf.like(x, on, 'me'); return r.ok ? '' : r.why;
    };
    function render(img) {
      if (img !== undefined) lastImg = img;
      var R0 = SRC(), P0 = R0 && R0.get(R0.current());
      if (P0 && P0.id === 'spotify') { showSpotify(); return; }
      refreshSpotify = null;
      if (P0 && P0.id === 'local') { if (LOC()) LOC().render(card, locCtx, srcTabs()); else card.innerHTML = srcTabs() + '<p class="nwhy">本機的歌沒有載入，重新打開「音樂」再試。</p>'; return; }
      if (P0 && !P0.ready) {
        // 播放器狀態一變就會重畫：正在打字的時候不要把輸入框換掉（字和游標都會不見）
        var ta1 = card.querySelector('.nqq textarea');
        if (card.getAttribute('data-plat') === P0.id && ta1 && ta1 === document.activeElement && ta1.getAttribute('data-m') === qqMsg) return;
        card.innerHTML = otherHtml(P0); card.setAttribute('data-plat', P0.id);
        var ta2 = card.querySelector('.nqq textarea'); if (ta2) ta2.setAttribute('data-m', qqMsg);
        return;
      }
      card.setAttribute('data-plat', 'netease');
      var st = host.music.state, s = st.song, playing = st.playing;
      var sub = me ? '已登入：' + (me.nickname || '網易雲帳號') : qrKey || busy ? '掃碼登入你的網易雲' : '掃碼登入你的網易雲 · 搜歌、播放、歌詞';
      if (s && host.music.configured) sub = (playing ? '正在播放：' : '暫停中：') + s.name + (s.artist ? ' — ' + s.artist : '');
      var bMore = inst ? '<button data-n="more" aria-expanded="' + panel + '">' + (panel ? '收起' : '發現') + '</button>' : '';
      var btns = me ? bMore
        : qrKey ? '<button data-n="cancel">取消</button>'
        : bMore + '<button class="p" data-n="qr"' + (busy ? ' disabled' : '') + '>掃碼登入</button>';
      if (inst && inst.ncmErr && !qrKey) btns = '<button class="p" data-n="retry">重試</button>';   // 連不上音樂伺服器：只留「重試」
      if (!me) sub = qrKey || busy ? '用網易雲 App 掃下面的二維碼' : '登入後換成你的日推和收藏';
      if (inst && inst.ncmErr && !qrKey) sub = inst.ncmBusy ? '音樂伺服器忙' : '音樂來源暫時連不上';
      card.innerHTML = srcTabs() + '<div class="h"><span class="lg' + (playing ? ' pl' : '') + '" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18.5V6l10-2v12.5"/><circle cx="6.5" cy="18.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/></svg></span>' +
        '<div class="t"><b>網易雲音樂</b><small>' + esc(sub) + '</small></div><div class="r">' + btns + '</div></div>' +
        (qrKey ? '<div class="qr">' + (lastImg ? '<img alt="網易雲登入二維碼" src="' + lastImg + '">' : '') + '<p class="qst" role="status">' + esc(msg) + '</p>' +
          '<p class="qh">二維碼就在這支手機上？長按圖片「儲存到照片」或截圖，再到網易雲 App 的「掃一掃」→ 右上角「相簿」選它。</p><button data-n="qr">重新取得</button></div>'
          : msg || (inst && inst.ncmErr) ? '<p class="qst" role="status">' + esc(msg || inst.ncmErr) + '</p>' : '') +
        (inst && panel ? '<div class="ntab" role="tablist">' + (me ? [['disc', '發現'], ['daily', '每日推薦'], ['lists', '我的歌單'], ['search', '搜尋'], ['cmt', '評論']] : [['disc', '發現'], ['search', '搜尋'], ['cmt', '評論']]).map(function (t) { var on = view === t[0] || (t[0] === 'lists' && view === 'pl' && plBack === 'lists') || (t[0] === 'disc' && (view === 'heart' || (view === 'pl' && plBack === 'disc'))); return '<button type="button" role="tab" aria-selected="' + on + '" class="' + (on ? 'on' : '') + '" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
          (view === 'search' ? '<form class="ns2" role="search"><input type="search" enterkeyhint="search" placeholder="搜網易雲的歌，點了就播、也能一起聽" value="' + esc(nq) + '" aria-label="搜網易雲的歌"><button class="p" type="submit">搜尋</button></form>' : '') +
          (view === 'pl' ? '<div class="nph"><button type="button" data-v="' + plBack + '">‹ ' + (plBack === 'disc' ? '發現' : '歌單') + '</button><b>' + esc(plTitle) + '</b><small>' + (plTotal ? plTotal + ' 首' : '') + '</small></div>' : '') +
          (view === 'heart' ? '<div class="nph"><button type="button" data-v="disc">‹ 發現</button><b>♥ 心動模式</b><button type="button" data-n="heart">換一批</button></div>' : '') +
          (view === 'disc' ? discHtml() : '') +
          (view === 'cmt' ? cmtHtml() : '') +
          (view === 'lists' && lists.length ? '<div class="nl">' + lists.map(function (l, i) {
            return '<button type="button" class="ni npl" data-p="' + i + '">' + (l.cover ? '<img alt="" loading="lazy" src="' + esc(l.cover + '?param=96y96') + '">' : '<span class="nc0"></span>') + '<span><b>' + esc(l.liked ? '我喜歡的音樂' : l.name) + '</b><small>' + esc((l.count || 0) + ' 首' + (l.mine ? '' : ' · 收藏的歌單')) + '</small></span></button>';
          }).join('') + '</div>' : '') +
          (nmsg && view !== 'disc' ? '<p class="qst">' + esc(nmsg) + '</p>' : '') +
          (nres.length && view !== 'lists' && view !== 'disc' && view !== 'cmt' ? '<div class="nl">' + nres.map(function (r, i) {
            var on = nowId() === -r.id;
            return '<button type="button" class="ni' + (on ? ' on' : '') + (r.noCopyright ? ' nc' : '') + (r.cover ? ' nim' : '') + '" data-i="' + i + '">' + (r.cover ? '<img alt="" loading="lazy" referrerpolicy="no-referrer" src="' + esc(String(r.cover).replace(/^http:\/\//, 'https://').split('?')[0] + '?param=96y96') + '">' : '') + '<b>' + esc(r.name) + '</b><small>' + esc((r.artists || []).join(' / ')) + (r.album ? ' · ' + esc(r.album) : '') + (r.reason ? ' · ' + esc(r.reason) : '') + (r.noCopyright ? ' · 暫時無法播放' : '') + '</small></button>';
          }).join('') + '</div>' : '') +
          (me ? '<div class="r"><button data-n="logout">登出網易雲</button></div>' : '') : '');
    }
    // ---------- 發現：心動模式、雷達歌單、推薦給你的歌單、網友精選歌單（附建立者頭像）、精品歌單、排行榜 ----------
    var disc = null, discFor = null, radar = [], dlists = {}, cmts = null, cmtFor = 0, cmtSort = 'hot', hotAll = false;
    function big(n) { n = +n || 0; return n >= 1e8 ? (n / 1e8).toFixed(1).replace(/\.0$/, '') + ' 億' : n >= 1e4 ? Math.round(n / 1e4) + ' 萬' : String(n); }
    function img(u, px) { return u ? esc(u + (u.indexOf('?') < 0 ? '?param=' + px + 'y' + px : '')) : ''; }
    function who(c) { return c && c.nickname ? '<span class="nwho">' + (c.avatar ? '<img alt="" loading="lazy" referrerpolicy="no-referrer" src="' + img(c.avatar, 48) + '">' : '<i></i>') + esc(c.nickname) + '</span>' : ''; }
    function tile(key, l) {
      return '<button type="button" class="ntile" data-dl="' + key + '"><span class="nco">' + (l.cover ? '<img alt="" loading="lazy" referrerpolicy="no-referrer" src="' + img(l.cover, 240) + '">' : '<span class="nc0"></span>') +
        (l.plays ? '<em>▶ ' + big(l.plays) + '</em>' : '') + '</span><b>' + esc(l.name) + '</b>' + who(l.creator) + '</button>';
    }
    function sec(t, sub, inner) { return '<section class="nsec"><h4>' + esc(t) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</h4>' + inner + '</section>'; }
    function discHtml() {
      var so = inst.song(inst.state.cur), from = so && so.ncm && !isLoc(so.ncm) ? '從《' + so.t + '》出發' : '從「我喜歡的音樂」出發';
      var h = (NET ? NET.cardHtml(netCtx) : '') + '<button type="button" class="nheart" data-n="heart"><span class="hh" aria-hidden="true">♥</span><span><b>心動模式</b><small>' + esc(me ? from + '，推一串你會心動的歌' : '登入網易雲後，照你的紅心推歌') + '</small></span><span class="go" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 12 12"><path d="M3 1.6v8.8L10.4 6z" fill="currentColor"/></svg></span></button>';
      if (nmsg) h += '<p class="qst" role="status">' + esc(nmsg) + '</p>';
      if (!disc) return h;
      dlists = {};
      var row = function (k, arr) { return '<div class="nrow">' + arr.map(function (l, i) { dlists[k + i] = l; return tile(k + i, l); }).join('') + '</div>'; };
      if (radar.length) h += sec('雷達歌單', me ? '照你的口味每天更新' : '登入後換成你自己的', row('r', radar));
      if (disc.mine && disc.mine.length) h += sec('推薦給你的歌單', '網易雲每天幫你挑', row('m', disc.mine));
      if (disc.hot && disc.hot.length) {
        var hot = hotAll ? disc.hot : disc.hot.slice(0, 6);
        h += sec('網友精選歌單', '網友自己整理的', '<div class="nl nl2">' + hot.map(function (l, i) {
          dlists['h' + i] = l;
          return '<button type="button" class="ni npl" data-dl="h' + i + '"><span class="rk' + (i < 3 ? ' t' : '') + '">' + (i + 1) + '</span>' + (l.cover ? '<img alt="" loading="lazy" referrerpolicy="no-referrer" src="' + img(l.cover, 120) + '">' : '<span class="nc0"></span>') +
            '<span><b>' + esc(l.name) + '</b>' + who(l.creator) + '<small>' + esc((l.count || 0) + ' 首 · 播放 ' + big(l.plays)) + '</small></span></button>';
        }).join('') + (disc.hot.length > 6 ? '<button type="button" class="nmore" data-n="hotall">' + (hotAll ? '收起' : '看更多（' + disc.hot.length + '）') + '</button>' : '') + '</div>');
      }
      if (disc.quality && disc.quality.length) h += sec('精品歌單', '', row('q', disc.quality));
      if (disc.toplists && disc.toplists.length) h += sec('排行榜', '', '<div class="nl nl2">' + disc.toplists.map(function (l, i) {
        dlists['t' + i] = l;
        return '<button type="button" class="ni npl ntop" data-dl="t' + i + '">' + (l.cover ? '<img alt="" loading="lazy" referrerpolicy="no-referrer" src="' + img(l.cover, 120) + '">' : '<span class="nc0"></span>') +
          '<span><b>' + esc(l.name) + (l.note ? ' <small class="nu">' + esc(l.note) + '</small>' : '') + '</b>' + (l.top3 || []).map(function (t, k) { return '<small><i>' + (k + 1) + '</i>' + esc(t.name) + (t.artist ? ' - ' + esc(t.artist) : '') + '</small>'; }).join('') + '</span></button>';
      }).join('') + '</div>');
      return h;
    }
    function loadDisc() {
      var key = getAuth() + '|' + (me ? 1 : 0);
      if (discFor === key && disc) return;
      discFor = key; var my = viewSeq;
      if (!disc) nmsg = '載入發現頁…（雲端第一次要等它醒來）';
      ready.then(function () { return Promise.all([call('/api/discover'), call('/api/radar').catch(function () { return { lists: [] }; })]); }).then(function (r) {
        disc = r[0] || {}; radar = (r[1] && r[1].lists) || [];
        if (my === viewSeq || view === 'disc') { nmsg = ''; render(); }
      }).catch(function (er) { discFor = null; if (view === 'disc') { nmsg = er.message; render(); } });
    }
    function heart() {
      if (!me) { view = 'disc'; nmsg = '心動模式要先掃碼登入網易雲（照你的紅心推歌）'; render(); return; }
      unlock();
      var so = inst.song(inst.state.cur), my = ++viewSeq;
      if (so && isLoc(so.ncm)) so = null;   // 本機的歌網易雲不認得：改從「我喜歡的音樂」出發
      view = 'heart'; nres = []; nmsg = '心動中…找你會喜歡的歌'; render();
      call('/api/heart', so && so.ncm ? { id: so.ncm } : {}).then(function (d) {
        if (my !== viewSeq) return;
        nres = (d.songs || []).filter(function (x) { return !so || x.id !== so.ncm; });
        nmsg = nres.length ? '' : (d.message || '這次沒有推出歌，換一首再試');
        render();
        var first = -1; nres.some(function (x, i) { if (!x.noCopyright) { first = i; return true; } return false; });
        if (first >= 0) playNcm(first);
      }).catch(function (er) { if (my !== viewSeq) return; nmsg = er.message; render(); });
    }
    // ---------- 評論：正在播的這首，網友的頭像、暱稱、讚數 ----------
    function cmtHtml() {
      if (NET) NET.css();
      var so = inst.song(inst.state.cur);
      if (!so || !so.ncm) return '<p class="qst">先播一首網易雲的歌，這裡就會出現大家的評論</p>';
      if (isLoc(so.ncm)) return '<p class="qst">《' + esc(so.t) + '》是本機的歌，沒有網友評論</p>';
      if (cmtFor !== so.ncm + cmtSort) setTimeout(function () { if (view === 'cmt') loadCmts(false); }, 0);   // 換歌了：換成這首的評論
      var h = '<div class="nph"><b>《' + esc(so.t) + '》的評論</b>' + (cmts && cmts.total ? '<small>' + big(cmts.total) + ' 則</small>' : '') + '</div>' +
        '<div class="nsort">' + [['rec', '推薦'], ['hot', '熱門'], ['new', '最新']].map(function (t) { return '<button type="button" class="' + (cmtSort === t[0] ? 'on' : '') + '" data-cs="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
      if (!cmts || !cmts.comments) return h;
      return h + '<div class="ncm">' + cmts.comments.map(function (c, i) {
        return '<div class="nc1">' + (c.avatar ? '<img alt="" loading="lazy" referrerpolicy="no-referrer" src="' + img(c.avatar, 80) + '">' : '<i></i>') +
          '<div><p class="nn"><b>' + esc(c.nickname || '網友') + '</b><span>' + esc([c.timeStr, c.location].filter(Boolean).join(' · ')) + '</span><em>' + (c.liked ? big(c.liked) : '') + '<svg width="12" height="12" viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.5 8 3.6 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.7 1.2-1.6 2.8-2.7 4.8-2.7 3.6 0 5.7 3.5 4.5 6.8-1.8 4.6-9.3 9.2-9.3 9.2z" fill="currentColor"/></svg></em></p>' +
          '<p class="nt">' + esc(c.content) + '</p>' + (c.repliedTo ? '<p class="nr">' + esc((c.repliedName ? '@' + c.repliedName + '：' : '') + c.repliedTo) + '</p>' : '') + (NET ? '<button type="button" class="mfw" data-fw="' + i + '">轉發給 TA</button>' : '') + '</div></div>';
      }).join('') + (cmts.more ? '<button type="button" class="nmore" data-n="cmore">載入更多</button>' : '') + '</div>';
    }
    function loadCmts(more) {
      var so = inst.song(inst.state.cur);
      if (!so || !so.ncm || isLoc(so.ncm)) { nmsg = ''; render(); return; }
      if (!more && cmtFor === so.ncm + cmtSort && cmts) { render(); return; }
      var off = more && cmts ? cmts.comments.length : 0, key = so.ncm + cmtSort, my = viewSeq;
      if (!more) { cmts = null; nmsg = '載入評論…'; }
      cmtFor = key; render();
      call('/api/comments', { id: so.ncm, sort: cmtSort, offset: off }).then(function (d) {
        if (cmtFor !== key || my !== viewSeq) return;
        if (cmtSort === 'rec' && d.sort !== 'rec') { cmts = null; nmsg = '推薦評論：現在的音樂伺服器還沒有這個功能，要等它更新。可以先看熱門或最新'; render(); return; }   // 舊伺服器會回熱門：不拿來冒充推薦
        var list = (more && cmts ? cmts.comments : []).concat(d.comments || []);
        cmts = { total: d.total || 0, more: !!d.more, comments: list }; nmsg = list.length ? '' : '這首還沒有評論'; render();
      }).catch(function (er) { if (cmtFor === key) { cmtFor = 0; nmsg = er.message; render(); } });
    }
    card.addEventListener('click', function (e) {
      if (LOC() && LOC().click(e, locCtx)) return;
      var tv = e.target.closest('[data-v]');
      if (tv) { setView(tv.getAttribute('data-v')); return; }
      var pp = e.target.closest('.npl[data-p]');
      if (pp) { openList(lists[+pp.getAttribute('data-p')]); return; }
      var dl = e.target.closest('[data-dl]');
      if (dl) { var L = dlists[dl.getAttribute('data-dl')]; if (L) openList({ id: L.id, name: L.name, count: L.count }, 'disc'); return; }
      var cs = e.target.closest('[data-cs]');
      if (cs) { cmtSort = cs.getAttribute('data-cs'); loadCmts(false); return; }
      var fw = e.target.closest('[data-fw]');
      if (fw && NET && cmts) { NET.openForward(netCtx, shelfOf(inst.song(nowId())), cmts.comments[+fw.getAttribute('data-fw')]); return; }
      if (e.target.closest('[data-net="fm"]')) { NET.startFm(netCtx); return; }
      var it = e.target.closest('.ni[data-i]');
      if (it) { playNcm(+it.getAttribute('data-i')); return; }
      var sb = e.target.closest('.nsrc [data-src]');
      if (sb && SRC()) { var ta0 = card.querySelector('.nqq textarea'); if (ta0) qqText = ta0.value; SRC().set(sb.getAttribute('data-src')); qqMsg = ''; render(); return; }
      var b = e.target.closest('button[data-n]');
      if (!b) return;
      var n = b.getAttribute('data-n');
      if (n === 'qr') startQr();
      else if (n === 'cancel') { stopQr(); msg = ''; render(); }
      else if (n === 'more') { panel = !panel; if (panel && (view === 'daily' && !me || view === 'disc')) setView('disc'); else render(); }
      else if (n === 'retry') loadChart(true);
      else if (n === 'heart') heart();
      else if (n === 'hotall') { hotAll = !hotAll; render(); }
      else if (n === 'cmore') loadCmts(true);
      else if (n === 'logout') { setAuth(''); me = null; msg = '已登出'; lists = []; if (inst) { inst.ncmDaily = null; inst.ncmLiked = null; inst.ncmSimi = null; inst.setState({ ncmV: Date.now() }); } render(); }
      else if (n === 'cloud') { if (host.music.cloud) host.music.cloud(); }
    });
    var sCtl = null;
    function doSearch() {
      nmsg = '搜尋中…'; render();
      if (sCtl) sCtl.abort();   // 又搜了一次：上一次還沒回來的直接取消，不會晚到蓋掉這次的結果
      var ctl = sCtl = typeof AbortController === 'function' ? new AbortController() : null;
      ready.then(client).then(function (C) { return C.search(nq, { limit: 20, signal: ctl && ctl.signal }); }).then(function (d) { if (sCtl === ctl) sCtl = null; nres = (d && d.songs) || []; nmsg = nres.length ? '' : '找不到這首'; render(); })
        .catch(function (er) { if (er && er.kind === 'abort') return; if (sCtl === ctl) sCtl = null; nmsg = er.message; render(); });
    }
    card.addEventListener('input', function (e) { if (LOC() && LOC().input(e, locCtx)) return; if (e.target && e.target.closest && e.target.closest('.nqq')) qqText = e.target.value; });
    card.addEventListener('submit', function (e) {
      e.preventDefault();
      if (LOC() && LOC().submit(e, locCtx)) return;
      if (e.target.closest('.nqq')) {   // QQ 音樂的分享 → 到網易雲找同一首（讀不到歌名就說清楚）
        var ta = card.querySelector('.nqq textarea'), R = SRC(), P = R && R.get(R.current());
        qqText = ta ? ta.value : '';
        var got = P && P.parse ? P.parse(qqText) : [];
        if (!got.length) { qqMsg = '沒有讀到歌名。貼 QQ 音樂「分享」出來的那段文字，或直接打「歌手 - 歌名」。'; render(); return; }
        var g = got[0];
        R.set('netease'); qqMsg = ''; qqText = '';
        nq = (g.artist ? g.artist + ' ' : '') + g.title;
        if (inst) { panel = true; view = 'search'; ++viewSeq; }
        doSearch();
        if (got.length > 1) W.toast('貼了 ' + got.length + ' 首，先找第一首《' + g.title + '》');
        return;
      }
      var inp = card.querySelector('.ns2 input'); nq = inp ? inp.value.trim() : '';
      if (!nq) return;
      try { inp.blur(); } catch (er) { /* 略過 */ }
      doSearch();
    });

    // ---------- 網易雲的歌放進這個播放器：真的聲音、歌詞、封面，也能開「一起聽」 ----------
    // 網易雲的歌用負數 id 加進 inst.SONGS，播放、佇列、一起聽房間都照原本的流程；背後的 <audio> 讓進度跟真的聲音同步
    var panel = false, view = 'disc', lists = [], plTitle = '', plTotal = 0, viewSeq = 0, plBack = 'lists';
    function setView(v) {
      view = v; nmsg = ''; var my = ++viewSeq;
      if (v === 'disc') { nres = []; loadDisc(); render(); return; }
      if (v === 'cmt') { nres = []; loadCmts(false); return; }
      if (v === 'search') { nres = []; render(); return; }
      if (v === 'daily') { nres = []; nmsg = '載入每日推薦…'; render();
        call('/api/daily').then(function (d) { if (my !== viewSeq) return; nres = d.songs || []; nmsg = nres.length ? '' : '今天沒有推薦'; render(); }).catch(function (er) { if (my !== viewSeq) return; nmsg = er.message; render(); }); return; }
      if (v === 'lists') { nres = []; nmsg = lists.length ? '' : '載入歌單…'; render();
        call('/api/playlists').then(function (d) { if (my !== viewSeq) return; lists = d.lists || []; nmsg = lists.length ? '' : '還沒有歌單'; render(); }).catch(function (er) { if (my !== viewSeq) return; nmsg = er.message; render(); }); }
    }
    function openList(l, back) {
      if (!l) return;
      plBack = back || 'lists';
      view = 'pl'; plTitle = l.liked ? '我喜歡的音樂' : l.name; plTotal = l.count || 0; nres = []; nmsg = '載入歌單裡的歌…'; var my = ++viewSeq; render();
      call('/api/playlist', { id: l.id, limit: 200 }).then(function (d) { if (my !== viewSeq) return; nres = d.songs || []; plTotal = d.total || plTotal; nmsg = nres.length ? (d.total > nres.length ? '先列出前 ' + nres.length + ' 首' : '') : '這個歌單是空的'; render(); })
        .catch(function (er) { if (my !== viewSeq) return; nmsg = er.message; render(); });
    }
    // 登入後：「音樂」主畫面的歌換成網易雲的——CD 牆＝我喜歡的音樂，為你推薦／第一首＝每日推薦，上面的搜尋框也搜網易雲
    var homeFor = '';
    function loadHome() {
      if (!inst || !me || homeFor === getAuth()) return;
      homeFor = getAuth();
      var bump = function () { inst.setState({ ncmV: Date.now() }); };
      call('/api/daily').then(function (d) { var ok = (d.songs || []); ok.forEach(addSong); inst.ncmDaily = ok.map(function (r) { return -Number(r.id); }); bump(); }).catch(function () { homeFor = ''; });
      call('/api/playlists').then(function (d) {
        lists = d.lists || [];
        var lk = lists.filter(function (l) { return l.liked; })[0] || lists[0];
        if (!lk) return;
        return call('/api/playlist', { id: lk.id, limit: 100 }).then(function (p) { var ok = (p.songs || []); ok.forEach(addSong); inst.ncmLiked = ok.map(function (r) { return -Number(r.id); }); bump(); });
      }).catch(function () { /* 歌單拿不到：CD 牆維持原本的歌 */ });
    }
    // 遊戲內建的歌只是擺設、放不了：在餘溫裡一律拿掉，只放網易雲的歌（沒登入＝熱歌榜，登入＝自己的歌）
    if (inst && !inst.ncmOnly) {
      inst.ncmOnly = true;
      inst.SONGS = inst.SONGS.filter(function (x) { return x.id < 0; });
      inst.HOT = ['周杰倫', '陳奕迅', '告白氣球', 'YOASOBI', '鄧紫棋', '晴天'];
      inst.setState({ queue: [], recent: [], liked: {}, deck: 0 });
      likedFromShelf();
      loadChart();
    }
    // 熱歌榜＝沒登入時唯一的歌。伺服器連不上就明說（卡片上寫原因、留「重試」），不要一直顯示「載入中」、按播放沒反應
    function loadChart(again) {
      if (!inst) return;
      inst.ncmErr = ''; inst.ncmBusy = false; msg = again ? '重新連線中…（伺服器剛醒來要等半分鐘）' : '';
      if (again) render();
      ready.then(function () { return call('/api/chart', { limit: 100 }); }).then(function (d) {
        var ok = (d.songs || []).filter(function (r) { return !r.noCopyright; }).slice(0, 40);
        ok.forEach(addSong); inst.ncmChart = ok.map(function (r) { return -Number(r.id); }); inst.setState({ ncmV: Date.now() });
        if (again) { msg = ''; render(); }
      }).catch(function (er) {
        msg = '';
        // 照實說是哪一種：連不上／逾時、伺服器忙、伺服器回了錯誤。沒有歌就是沒有歌，不放別的歌充數
        inst.ncmBusy = !!(er && er.kind === 'busy');
        inst.ncmErr = inst.ncmBusy ? '音樂伺服器忙（' + (er.message || '太頻繁了') + '），所以現在還沒有歌。等 20 秒按「重試」。'
          : er && er.kind === 'http' ? '音樂來源出錯了（' + er.message + '），所以現在沒有歌、也放不出聲音（不是你的設定問題）。過幾分鐘按「重試」。'
          : '音樂來源暫時連不上：網易雲的音樂伺服器沒有回應，所以現在沒有歌、也放不出聲音（不是你的設定問題）。伺服器可能在休息或網路不通，過幾分鐘按「重試」。';
        inst.setState({ ncmV: Date.now() }); render();
      });
    }
    if (inst && inst.pushSearch && !inst._ncmSearch) {
      inst._ncmSearch = true;
      var ops = inst.pushSearch.bind(inst);
      inst.pushSearch = function (q) {
        var r0 = ops(q), kw = String(q || '').trim();
        if (me && kw) call('/api/search', { q: kw, limit: 30 }).then(function (d) { (d.songs || []).forEach(addSong); inst.setState({ ncmV: Date.now() }); }).catch(function () { /* 略過 */ });
        return r0;
      };
    }
    var nq = '', nres = [], nmsg = '', AU = new Audio(), auFor = 0, loadingFor = 0, expPos = null,
      urlAt = 0, seekTo = 0, stallSince = 0, fixes = 0, fixFor = 0;   // 卡住自救：播放地址約二十分鐘過期、網路斷一下都會讓 <audio> 停住不動
    // 給 music-3d.js（立體專輯、動態歌詞）：雲端呼叫、真正在播的 <audio>、它目前載的是哪一首
    if (inst) inst._ncm = { call: call, au: AU, src: function () { return auFor; } };
    AU.preload = 'auto';
    function nowId() { return inst && inst.state ? inst.state.cur : null; }
    function hue(n) { var h = (Math.abs(n) * 2654435761) % 360; return h; }
    function hsl(h, l) { var a = .55 * Math.min(l, 1 - l), f = function (k) { var x = (k + h / 30) % 12; var c = l - a * Math.max(-1, Math.min(x - 3, 9 - x, 1)); return Math.round(c * 255).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); }
    function addSong(r) {
      var id = -Number(r.id), so = inst.song(id);
      if (so) return id;
      var h = hue(r.id);
      inst.SONGS.push({ id: id, t: r.name || '（未命名）', a: (r.artists && r.artists.length) ? r.artists : ['網易雲'], al: r.album || '網易雲音樂',
        d: Math.round((r.duration || 0) / 1000) || 240, c: [hsl(h, .28), hsl((h + 40) % 360, .68)], py: '', alias: [],
        ncm: Number(r.id), pic: r.cover || '', nc: !!r.noCopyright, lr: [[0, '♪']], dm: Math.round((r.duration || 0) / 1000) });
      return id;
    }
    function silent() {   // 一小段無聲 WAV：在使用者點擊的當下先讓這個 <audio> 開始播放，iPhone 之後才允許自動換歌
      var n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer), w = function (o, t) { for (var i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
      w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
      for (var i = 44; i < b.length; i++) b[i] = 128;
      var s2 = ''; for (var j = 0; j < b.length; j++) s2 += String.fromCharCode(b[j]);
      return 'data:audio/wav;base64,' + btoa(s2);
    }
    var SILENT = silent();
    var blessed = false;
    function unlock() { try { if (!auFor) { AU.src = SILENT; var p = AU.play(); if (p && p.then) p.then(function () { blessed = true; }, function () {}); } } catch (e) { /* 略過 */ } }
    // iPhone／iPad：<audio> 要在使用者點擊的當下 play() 過一次，之後計時器裡的 play()（換歌、取到播放地址後）才放得出聲音。
    // 封面牆、主卡「播放」、迷你播放器、一起聽房間的播放鍵都是先改狀態、晚一點才 play()：以前只有點搜尋結果會先解鎖，
    // 其他入口在 iPhone 上會一直「按一下播放鍵開始」、按了還是沒聲音。現在頁面上任何一次點擊都先解鎖一次
    function bless() {
      if (blessed || !inst) return;
      if (!AU.paused) { blessed = true; return; }
      if (!auFor) { unlock(); return; }
      // 已經載好一首、但被擋下沒出聲：等這次點擊的處理跑完（例如按了播放鍵），還是「要播」就在點擊的當下補一次 play()
      setTimeout(function () {
        if (blessed || !AU.paused || AU.ended || !auFor || !inst.state.playing) return;
        try { var p = AU.play(); if (p && p.then) p.then(function () { blessed = true; }, function () {}); } catch (e) { /* 略過 */ }
      }, 0);
    }
    ['touchend', 'click', 'keydown'].forEach(function (t) { document.addEventListener(t, bless, true); });
    AU.addEventListener('playing', function () { blessed = true; });
    AU.addEventListener('timeupdate', function () { if (startCuts && AU.currentTime > 3) startCuts = 0; });   // 真的放出來了：剛剛那幾次「一開始就結束」不算
    // ---------- 放不了的歌：只給歌名、歌手、原因和「在網易雲打開」，不換成別首（直到你關掉、或這首後來放得出來） ----------
    var missEl = null, missFor = 0, missT = 0;
    function songLink(id) { var C = NC(); return C ? C.songUrl(id) : 'https://music.163.com/song?id=' + encodeURIComponent(String(id).replace(/^-/, '')); }
    function showMiss(so, why) {
      if (!so || !so.ncm || !document.body) return;
      var arts = Array.isArray(so.a) ? so.a : so.a ? [so.a] : [];
      if (!missEl) {
        missEl = document.createElement('div');
        missEl.className = 'wos-ncm-miss'; missEl.setAttribute('role', 'status'); missEl.setAttribute('aria-live', 'polite');
        missEl.addEventListener('click', function (e) { if (e.target.closest('[data-miss="x"]')) hideMiss(); });
        document.body.appendChild(missEl);
      }
      missFor = Number(so.ncm);
      missEl.setAttribute('data-ncm', String(missFor));
      missEl.innerHTML = '<div class="mt"><b>《' + esc(so.t || '這首歌') + '》' + (arts.length && arts[0] !== '網易雲' ? '<span> · ' + esc(arts.join(' / ')) + '</span>' : '') + '</b><small>' + esc(why || '這首暫時無法播放') + '</small></div>' +
        (isLoc(so.ncm) ? '' : '<a class="mo" href="' + esc(songLink(so.ncm)) + '" target="_blank" rel="noopener noreferrer">在網易雲打開</a>') +
        '<button type="button" class="mx" data-miss="x" aria-label="關閉這則提示">✕</button>';
      missEl.hidden = false;
      clearTimeout(missT); missT = setTimeout(function () { hideMiss(); }, 20000);
    }
    function hideMiss(ncm) {
      if (!missEl || missEl.hidden || (ncm != null && Number(ncm) !== missFor)) return;
      clearTimeout(missT); missEl.hidden = true; missFor = 0;
    }
    if (inst && !inst._ncmPlay) {
      // 點到已知放不了的網易雲歌（封面牆、清單、佇列）：同一個提示；連不上音樂伺服器時說「音樂來源暫時連不上」
      inst._ncmPlay = true;
      var oplay = inst.play.bind(inst);
      inst.play = function (id, list) {
        var so0 = inst.song(id);
        if (so0 && so0.ncm && so0.nc) { showMiss(so0, '這首在網易雲暫時無法播放（版權或地區限制）'); return; }
        if (!so0 && inst.ncmOnly && inst.ncmErr) { inst.flash(inst.ncmBusy ? '音樂伺服器忙，現在還沒有歌可以放：等 20 秒按上面網易雲卡片的「重試」' : '音樂來源暫時連不上，現在沒有歌可以放：按上面網易雲卡片的「重試」'); return; }
        return oplay(id, list);
      };
    }
    function playNcm(i) {
      var r = nres[i];
      if (!r || !inst) return;
      if (r.noCopyright) { showMiss({ ncm: r.id, t: r.name, a: r.artists }, '這首在網易雲暫時無法播放（版權或地區限制）'); return; }
      unlock();
      var ids = nres.filter(function (x) { return !x.noCopyright; }).map(addSong);
      inst.play(-Number(r.id), ids);
      render();
    }
    function parseLrc(t) {
      var out = [];
      String(t || '').split('\n').forEach(function (line) {
        var m, re = /\[(\d+):(\d+(?:\.\d+)?)\]/g, times = [], txt = line.replace(re, '').trim();
        while ((m = re.exec(line))) times.push(+m[1] * 60 + +m[2]);
        if (txt) times.forEach(function (tt) { out.push([Math.round(tt * 100) / 100, txt]); });
      });
      out.sort(function (a, b) { return a[0] - b[0]; });
      return out.length ? out : [[0, '♪ 純音樂或沒有歌詞']];
    }
    var simiFor = 0;
    if (inst) {
      inst.ncmLoadSimi = function () {   // 點歌「你可能喜歡」：和正在播（沒有就用日推第一首）相似的歌
        var so = inst.song(inst.state.cur), base = so && so.ncm ? so.ncm : 0;
        if (!base && inst.ncmDaily && inst.ncmDaily.length) { var d0 = inst.song(inst.ncmDaily[0]); base = d0 && d0.ncm; }
        if (!base || base === simiFor) return;
        simiFor = base;
        call('/api/simi', { id: base }).then(function (d) {
          if (simiFor !== base) return;
          inst.ncmSimi = (d.songs || []).filter(function (x) { return !x.noCopyright && x.id !== base; }).map(addSong);
          inst.setState({ ncmV: Date.now() });
        }).catch(function () { simiFor = 0; });
      };
      inst.ncmFind = function (q) {   // 點歌搜尋：直接問網易雲，結果加進曲庫讓本機搜尋找得到
        var kw = String(q || '').trim(); if (!kw) return;
        call('/api/search', { q: kw, limit: 30 }).then(function (d) { (d.songs || []).forEach(addSong); inst.setState({ ncmV: Date.now() }); }).catch(function () { /* 略過 */ });
      };
    }
    // 確認網易雲真的給得出播放地址（角色點歌只點確認過的歌；結果記起來，不重複問）
    var okUrl = {};
    function canPlay(so) {
      if (!so || !so.ncm || so.nc) return Promise.resolve(false);
      if (okUrl[so.ncm]) return Promise.resolve(true);
      return call('/api/playurl', { id: so.ncm }).then(function (d) { if (d && d.url) { okUrl[so.ncm] = true; return true; } so.nc = true; return false; }, function () { return false; });
    }
    if (inst && typeof inst.charRequest === 'function') {
      // 角色主動點歌：先在候選裡找一首確認拿得到音源的，再讓原本的流程點它；一首都沒有就這次不點
      var origReq = inst.charRequest.bind(inst), reqBusy = false;
      inst.charRequest = function () {
        var s = inst.state, k = s.together, Wk = k && inst.WHO[k];
        if (!Wk || reqBusy) return;
        reqBusy = true; inst.setRoom({ asked: true });
        var pool = (inst.ncmSimi || []).concat(inst.deckList().map(function (x) { return x.id; })).filter(function (x, i, a) { var so = inst.song(x); return so && !so.nc && x !== s.cur && a.indexOf(x) === i && !s.req[x]; }).slice(0, 6);
        // App 裡的角色（Wk.live）：先找出幾首（最多 3 首）確定放得出來的，交給 TA 自己的模型挑（Music.dc.html 的 charRequest）；示範角色照舊點第一首
        var okList = [], want = Wk.live ? 3 : 1;
        function done() {
          reqBusy = false;
          if (!okList.length || inst.state.together !== k) return;
          var keep = Wk.fav; Wk.fav = okList;
          inst.setRoom({ asked: false });
          try { origReq(); } finally { Wk.fav = keep; }
        }
        (function tryAt(i) {
          if (i >= pool.length || okList.length >= want) { done(); return; }
          canPlay(inst.song(pool[i])).then(function (ok) {
            if (ok) okList.push(pool[i]);
            tryAt(i + 1);
          });
        })(0);
      };
    }
    // 剛剛拿不到播放地址的那首（沒網址、連不上、伺服器忙）：停著的時候不要每 0.25 秒再問一次（以前會一直打伺服器、被擋成 429），等你再按播放才重試
    var failFor = 0;
    function loadSong(so, at, level) {
      loadingFor = so.ncm; stallSince = 0;
      if (inst.state.together || inst.state.sheet === 'pick') setTimeout(inst.ncmLoadSimi, 0);
      call('/api/playurl', level ? { id: so.ncm, level: level } : { id: so.ncm }).then(function (d) {
        if (loadingFor !== so.ncm) return;
        loadingFor = 0;
        if (!d || !d.url) {
          so.nc = true;
          var why = d && d.message ? d.message : '這首暫時無法播放';
          // 一起聽中拿不到播放地址：不要停在一首沒有聲音的歌上，照佇列放下一首（佇列裡本來就有的歌，不是另外找一首來代替）
          failFor = so.ncm;
          if (inst.state.cur === so.id && inst.state.together) { showMiss(so, why + '。一起聽照佇列放下一首'); inst.next(); return; }
          showMiss(so, why);   // 只給歌名和「在網易雲打開」，不換成別首
          if (inst.state.cur === so.id) inst.setState({ playing: false });
          return;
        }
        okUrl[so.ncm] = true; hideMiss(so.ncm); if (failFor === so.ncm) failFor = 0;
        so.trial = !!d.freeTrial;   // 只有試聽片段（沒登入網易雲或需要 VIP）：播完停下來，不自動換歌
        auFor = so.ncm; urlAt = Date.now(); seekTo = at || 0; expPos = at || 0; AU.src = d.url;
        if (!seekTo) { try { AU.currentTime = 0; } catch (e) { /* 略過 */ } }
        if (inst.state.cur === so.id && inst.state.playing) tryPlay();
        if (d.freeTrial && !at) W.toast('這首只有試聽片段（需要 VIP）');
      }).catch(function (e) { if (loadingFor === so.ncm) loadingFor = 0; if (e && e.kind === 'abort') return; failFor = so.ncm; W.toast(e && e.status === 429 ? '音樂伺服器忙，等 20 秒再按播放' : e.message); if (inst.state.cur === so.id) inst.setState({ playing: false }); });
      if (!so.lrLoaded) {
        so.lrLoaded = true;
        call('/api/lyric', { id: so.ncm }).then(function (d) { so.lr = parseLrc(d && d.lrc); so.lrRaw = d || null; inst.setState({}); }).catch(function () { so.lrLoaded = false; });
      }
    }
    function tryPlay() {
      if (host && host.music && host.music.stopRadio) host.music.stopRadio();
      var p = AU.play();
      if (p && p.catch) p.catch(function (e) {
        if (e && e.name === 'NotAllowedError') { inst.setState({ playing: false }); W.toast('按一下播放鍵開始'); }
      });
    }
    var fixT = 0;
    // 用 App 內建瀏覽器打開（Google App、LINE、IG、FB…）：iPhone／iPad 上這些瀏覽器對串流音樂的限制比 Safari 多
    var INAPP = (function () { var ua = navigator.userAgent || ''; var m = ua.match(/\bGSA\/|FBAN|FBAV|FB_IAB|Instagram|\bLine\/|Threads|Barcelona|MicroMessenger|DuckDuckGo/i); return m ? (/GSA/.test(m[0]) ? 'Google App' : /Line/i.test(m[0]) ? 'LINE' : /Instagram/i.test(m[0]) ? 'Instagram' : /FB/.test(m[0]) ? 'Facebook' : /MicroMessenger/i.test(m[0]) ? '微信' : 'App') : ''; })();
    var IOSD = /iP(hone|ad|od)/.test(navigator.platform || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var startCuts = 0;
    function diag(why) { var e = AU.error ? AU.error.code : 0, d = AU.duration; return why + ' e' + e + ' n' + AU.networkState + ' r' + AU.readyState + ' t' + Math.round(AU.currentTime || 0) + ' d' + (isFinite(d) ? Math.round(d) : d !== d ? 'x' : 'i') + (INAPP ? ' ' + INAPP : '') + (IOSD ? ' ios' : ''); }   // 給回報用的代碼
    function inAppHint() { return IOSD && INAPP ? '：' + INAPP + ' 內建的瀏覽器放不出網易雲的串流。點右上角「⋯」或分享 →「用 Safari 開啟」，就能正常播放' : ''; }
    function recover(so, why) {   // 重新拿一次播放地址，從剛剛的位置接著播（一次比一次等久一點，不要連續猛打伺服器）
      if (fixT) return;
      if (fixFor !== so.ncm) { fixFor = so.ncm; fixes = 0; }
      if (++fixes > 3) {
        // 重試幾次還是放不出來：停在這首、告訴使用者，不自動切歌（要換歌讓使用者自己按）
        fixes = 0; auFor = 0; failFor = so.ncm; try { AU.pause(); } catch (e) { /* 略過 */ }
        inst.setState({ playing: false });
        var hint = startCuts >= 2 ? inAppHint() : '';
        if (hint) W.toast('這首放不出來' + hint, 9000);
        else showMiss(so, '一直放不出來（網路或音樂伺服器有點慢）：可以再按一次播放，或按下一首換歌（' + diag(why) + '）');
        return;
      }
      var at = Math.max(0, inst.state.pos - 1);
      auFor = 0; try { AU.pause(); } catch (e) { /* 略過 */ }
      if (fixes > 1) W.toast('網路有點慢，重新接上中…（' + diag(why) + '）');
      loadingFor = so.ncm;   // 等待中也算「在取地址」：step 不會另外再要一次
      fixT = setTimeout(function () { fixT = 0; if (loadingFor === so.ncm) loadingFor = 0; if (inst.state.cur === so.id && inst.state.playing) loadSong(so, at, fixes >= 2 ? 'standard' : 'higher'); }, 1200 * fixes);   // 重接時換低一點的音質（另一個網址、檔案也比較小）
    }
    AU.addEventListener('error', function () {
      var so = inst && inst.song(inst.state.cur);
      if (so && so.ncm && so.ncm === auFor && AU.src && AU.src.indexOf('data:') !== 0) recover(so, 'error');
    });
    AU.addEventListener('loadedmetadata', function () {
      if (seekTo) { try { AU.currentTime = seekTo; } catch (e) { /* 略過 */ } seekTo = 0; }
      var so = inst && inst.song(-auFor);
      if (so && isFinite(AU.duration) && AU.duration > 1) { so.d = Math.round(AU.duration); }
    });
    AU.addEventListener('ended', function () {
      var so = inst && inst.song(inst.state.cur);
      if (!so || so.ncm !== auFor) return;
      if (so.trial) { inst.setState({ playing: false, pos: 0 }); W.toast('試聽片段結束：這首要網易雲 VIP 才能聽完整版（按下一首換歌）'); return; }
      // 平板／網路不穩時，串流會在歌中間被切斷、瀏覽器也會回報「播完了」：離歌曲長度還差很多，就當作斷線重接，不換歌
      var cutAt = AU.currentTime || 0;
      // 開頭幾秒就「播完」（iPad 上網址放不出來時會這樣）也算斷線：絕不當成真的播完，不然會一首接一首連跳
      if (((so.dm > 30 && cutAt < so.dm - 12) || (!(so.dm > 30) && cutAt < 3)) && !so.trial && !(cutAt >= 5 && so.cutAt != null && Math.abs(so.cutAt - cutAt) < 4)) { so.cutAt = cutAt; if (cutAt < 1) startCuts++; recover(so, 'cut'); return; }   // 同一個位置（5 秒之後）再斷一次＝這個版本就是這麼長，照常換歌
      if (fastNext(so)) return;
      inst.onEnd();
    });
    // 息屏／收到背景時計時器會被瀏覽器凍住或放慢，靠計時器換下一首就會停在播完的那首。
    // 所以：歌放了一陣子就先把「下一首」的播放地址拿好；播完（ended 事件，背景也會來）當下直接換上、接著播，不等計時器。
    var preNext = null, preBusy = 0, pendGo = null, preFail = { ncm: 0, at: 0 };
    function peekNext() {
      var s = inst.state;
      if (s.repeat === 1 || (s.together && s.room && s.room.vote)) return null;   // 單曲循環、一起聽的投票：照原本的流程
      var q = s.queue && s.queue.length ? s.queue : inst.SONGS.map(function (x) { return x.id; }), i = q.indexOf(s.cur);
      for (var n = 0; n < q.length; n++) {
        i += 1;
        if (i >= q.length) { if (!s.together) return null; i = 0; }
        var so = inst.song(q[i]);
        if (so && !so.nc) return so;
      }
      return null;
    }
    function prefetch() {
      var nx = peekNext();
      if (!nx || !nx.ncm || nx.nc || preBusy === nx.ncm) return;
      if (preNext && preNext.ncm === nx.ncm && Date.now() - preNext.at < 12 * 60 * 1000) return;
      if (preFail.ncm === nx.ncm && Date.now() - preFail.at < 60 * 1000) return;   // 剛剛沒拿到：一分鐘內不再問（以前每 0.25 秒問一次）
      preBusy = nx.ncm;
      call('/api/playurl', { id: nx.ncm }).then(function (d) {
        preBusy = 0;
        if (d && d.url) { okUrl[nx.ncm] = true; preNext = { ncm: nx.ncm, url: d.url, trial: !!d.freeTrial, at: Date.now() }; }
        else preFail = { ncm: nx.ncm, at: Date.now() };   // 輪到它時再照一般流程處理（給歌名和「在網易雲打開」）
      }, function () { preBusy = 0; preFail = { ncm: nx.ncm, at: Date.now() }; });
    }
    function fastNext(cur) {
      var nx = peekNext(), pre = preNext;
      if (!nx || !pre || nx.ncm !== pre.ncm || Date.now() - pre.at > 15 * 60 * 1000) return false;
      preNext = null;
      if (inst.state.together && inst.state.room && inst.state.room.vote) inst.resolveVote(true);
      pendGo = { id: nx.id, t: Date.now() };   // 畫面的狀態還沒更新前，step 不要把舊的那首又載回來
      inst.go(nx.id);
      nx.trial = pre.trial;
      auFor = nx.ncm; urlAt = pre.at; seekTo = 0; expPos = 0; stallSince = 0; loadingFor = 0;
      AU.src = pre.url;
      tryPlay();
      if (!nx.lrLoaded) { nx.lrLoaded = true; call('/api/lyric', { id: nx.ncm }).then(function (d) { nx.lr = parseLrc(d && d.lrc); nx.lrRaw = d || null; inst.setState({}); }).catch(function () { nx.lrLoaded = false; }); }
      return true;
    }
    if (inst && typeof inst.step === 'function') {
      var oc = inst.cover.bind(inst);
      inst.cover = function (so) { var b2 = oc(so); return so && so.pic ? 'center / cover no-repeat url("' + String(so.pic).replace(/["\\()]/g, '') + '?param=300y300"), ' + b2 : b2; };
      // 一起聽的投票用目前歌曲 id 當亂數種子；網易雲的歌是負數 id，負數取餘數會選到不存在的歌 → 種子改用正數、再濾掉無效的
      var onv = inst.newVote.bind(inst);
      inst.newVote = function (room, cur) {
        var v = onv(room, typeof cur === 'number' && cur < 0 ? (-cur) % 9973 : cur);
        v.cands = v.cands.filter(function (id, i, arr) { return id !== cur && inst.song(id) && arr.indexOf(id) === i; });
        if (!v.cands.length) { var alt = inst.SONGS.filter(function (x) { return !x.nc && x.id !== cur; }).slice(0, 3).map(function (x) { return x.id; }); v.cands = alt; }
        return v;
      };
      var origStep = inst.step.bind(inst);
      inst.step = function () {
        var st = inst.state, so = inst.song(st.cur);
        if (pendGo) { if (st.cur !== pendGo.id && Date.now() - pendGo.t < 4000) return; pendGo = null; }
        if (!so || !so.ncm) { if (!AU.paused && auFor) AU.pause(); expPos = null; return origStep(); }
        if (auFor !== so.ncm) {   // 還在取播放地址：進度先停著
          if (loadingFor !== so.ncm && (st.playing || (!so.nc && failFor !== so.ncm))) { AU.pause(); loadSong(so); }
          else if (loadingFor !== so.ncm && !AU.paused) AU.pause();
          return;
        }
        if (!st.playing || st.seeking) { if (!AU.paused) AU.pause(); expPos = st.pos; stallSince = 0; return origStep(); }
        if (AU.paused && Date.now() - urlAt > 15 * 60 * 1000) { recover(so, 'expired'); return; }   // 暫停太久，地址過期了：先換新的再播
        if (expPos !== null && Math.abs(st.pos - expPos) > 1.2) { try { AU.currentTime = st.pos; } catch (e) { /* 略過 */ } }   // 使用者拖了進度條
        if (AU.paused && !AU.ended) tryPlay();
        if (AU.readyState < 3 || AU.paused) {   // 緩衝中：不往前走；卡超過 15 秒就重新接
          expPos = st.pos;
          if (AU.ended) return;
          if (!stallSince) stallSince = Date.now(); else if (Date.now() - stallSince > 15000) recover(so, 'stall');
          return;
        }
        stallSince = 0;
        var cur = AU.currentTime;
        if (cur > 8 && !so.trial) prefetch();
        // 換歌只看聲音真的播完（ended）：iPhone 對串流音檔估的長度常常不準，照估的長度數秒會提早切歌
        if (so.d && cur + 0.5 >= so.d && !AU.ended) so.d = Math.ceil(cur + 2);
        st.pos = Math.max(0, cur - 0.25);   // 讓原本的 step 把進度設成真的播放位置（一起聽房間的計時、TA 說話照原本的邏輯）
        origStep();
        expPos = cur;
      };
      // 離開「音樂」時：正在播網易雲的歌就交給外殼接著播（換到別的畫面也不會停），回來時再拿回來。
      // 外殼收起畫面（wos:park，bridge.js 會把這頁的聲音全部暫停）或整頁關掉（pagehide）都算離開；
      // 回到留著的畫面（wos:unpark）或重新打開（載入時）就把歌與進度拿回來，從同一個位置接著播。
      var carried = false, remote = false;
      // 正在放網易雲的歌：這一頁收到背景時不要停（bridge.js 看這個不停聲音、外殼看這個先不收掉這個畫面），
      // 換歌、一起聽的房間、計時都照常在這一頁跑；外殼的靈動島只負責顯示與播放／暫停
      function bgPlaying() { try { var st = inst.state, so = inst.song(st.cur); return !!(st.playing && so && so.ncm && !(AU.ended && so.trial)); } catch (e) { return false; } }
      window.__wosKeep = bgPlaying;
      function songInfo() {
        var st = inst.state, so = inst.song(st.cur) || {}, who = st.together && inst.WHO && inst.WHO[st.together];
        return { at: AU.currentTime || st.pos || 0, duration: so.d || 0, playing: !!st.playing && !AU.paused, together: who ? who.name : '',
          song: { songId: so.ncm || null, name: so.t || '', artist: (so.a || []).join(' / '), album: so.al || '', cover: so.pic ? String(so.pic) + '?param=300y300' : '' } };
      }
      function goRemote() {
        var M = hostMusic(); if (!M || remote) return false;
        var info = songInfo(); info.page = 'Music.dc.html';
        info.remote = {
          toggle: function () { var on = !inst.state.playing; inst.setState({ playing: on }); if (on && auFor) tryPlay(); else { try { AU.pause(); } catch (e) { /* 略過 */ } } setTimeout(pushRemote, 50); },
          next: function () { inst.next(); setTimeout(pushRemote, 400); }, prev: function () { inst.prev(); setTimeout(pushRemote, 400); },
          stop: function () { remote = false; inst.setState({ playing: false }); try { AU.pause(); } catch (e) { /* 略過 */ } }
        };
        remote = !!M.carry(info);
        return remote;
      }
      var lastPush = 0;
      function pushRemote(force) {
        if (!remote) return;
        var now = Date.now(); if (!force && now - lastPush < 900) return; lastPush = now;
        var M = hostMusic(); if (!M || !M.carryUpdate) return;
        try { M.carryUpdate(songInfo()); } catch (e) { /* 略過 */ }
      }
      ['timeupdate', 'play', 'pause', 'loadedmetadata'].forEach(function (ev) { AU.addEventListener(ev, function () { pushRemote(ev !== 'timeupdate'); syncSession(); }); });
      // 系統的媒體控制（Android 通知欄／鎖屏、iPhone 控制中心）：有了它，息屏時瀏覽器也比較不會把聲音停掉
      var msFor = null;
      function syncSession() {
        var ms = navigator.mediaSession; if (!ms) return;
        try {
          var st = inst.state, so = inst.song(st.cur);
          if (!so || !so.ncm) return;
          if (msFor !== so.ncm && window.MediaMetadata) {
            msFor = so.ncm;
            ms.metadata = new window.MediaMetadata({ title: so.t || '', artist: (so.a || []).join(' / '), album: so.al || 'WARMTH · 一起聽', artwork: so.pic ? [{ src: String(so.pic) + '?param=512y512', sizes: '512x512', type: 'image/jpeg' }] : [] });
            var H = {
              play: function () { inst.setState({ playing: true }); tryPlay(); },
              pause: function () { inst.setState({ playing: false }); try { AU.pause(); } catch (e) { /* 略過 */ } },
              nexttrack: function () { inst.next(); },
              previoustrack: function () { inst.prev(); }
            };
            Object.keys(H).forEach(function (k) { try { ms.setActionHandler(k, H[k]); } catch (e) { /* 不支援 */ } });
          }
          ms.playbackState = AU.paused ? 'paused' : 'playing';
          if (ms.setPositionState && isFinite(AU.duration) && AU.duration > 0) ms.setPositionState({ duration: AU.duration, playbackRate: 1, position: Math.min(AU.duration, AU.currentTime || 0) });
        } catch (e) { /* 略過 */ }
      }
      function hostMusic() { try { var P = window.parent; return P && P !== window && P.WarmthOS && P.WarmthOS.music && P.WarmthOS.music.carry ? P.WarmthOS.music : null; } catch (e) { return null; } }
      function handOff(ev) {
        if (carried) return;
        if (ev && ev.type === 'wos:park' && bgPlaying()) { goRemote(); return; }   // 留在背景自己放
        if (remote) { var M0 = hostMusic(); remote = false; try { if (M0 && M0.carrying) M0.takeBack(); } catch (e) { /* 略過 */ } }   // 這一頁要被關掉了：改成把歌交給外殼
        try {
          var st = inst.state, so = inst.song(st.cur), M = hostMusic();
          if (!(M && so && so.ncm && auFor === so.ncm && st.playing && AU.src && /^(https?|blob):/.test(AU.src) && !AU.ended)) return;
          var who = st.together && inst.WHO && inst.WHO[st.together];
          carried = !!M.carry({ src: AU.src, at: AU.currentTime || st.pos || 0, duration: so.d || 0, ncm: so.ncm, trial: !!so.trial, page: 'Music.dc.html',
            together: who ? who.name : '',
            song: { songId: so.ncm, name: so.t, artist: (so.a || []).join(' / '), album: so.al || '', cover: so.pic ? String(so.pic) + '?param=300y300' : '' },
            meta: { id: so.ncm, name: so.t, artists: so.a || [], album: so.al || '', duration: (so.d || 0) * 1000, cover: so.pic || '', urlAt: urlAt },
            // 外殼播不起來（iPhone 還沒點過）：這一頁留在背景自己接著播
            fail: function () { if (!carried) return; carried = false; try { var p = AU.play(); if (p && p.catch) p.catch(function () {}); } catch (e) { /* 略過 */ } } });
        } catch (e) { /* 略過 */ }
        try { AU.pause(); } catch (e) { /* 略過 */ }
      }
      function takeBack() {
        var M = hostMusic();
        if (remote) { remote = false; try { if (M && M.carrying) M.takeBack(); } catch (e) { /* 略過 */ } return; }   // 一直在這一頁放：拿回顯示就好
        var back = M && M.carrying && M.takeBack ? M.takeBack() : null, was = carried;
        carried = false;
        if (back && back.remote) back = null;
        if (!back || !back.ncm) { if (was && inst.state.playing) inst.setState({ playing: false }); return; }   // 交出去的歌在外殼被按了「停止」：回來時不要自己又放起來
        var meta = back.meta || { id: back.ncm, name: '', artists: [], album: '', duration: 0, cover: '' };
        var id = addSong(meta), so = inst.song(id);
        if (!so) return;
        if (back.ended) { inst.play(id); return; }
        if (auFor !== so.ncm || AU.src !== back.src) { auFor = so.ncm; urlAt = meta.urlAt || Date.now(); seekTo = back.at || 0; AU.src = back.src; }
        else { try { AU.currentTime = back.at || 0; } catch (e) { /* 略過 */ } }
        expPos = back.at || 0; stallSince = 0;
        inst.play(id);
        inst.setState({ pos: back.at || 0, playing: !!back.playing });
        if (back.playing) tryPlay(); else { try { AU.pause(); } catch (e) { /* 略過 */ } }
      }
      // 交棒期間這一頁不要自己又把 <audio> 播起來（畫面收著時計時器可能還在跑）
      var stepIn = inst.step;
      inst.step = function () { if (carried) return; return stepIn.apply(inst, arguments); };
      window.addEventListener('wos:park', handOff);
      window.addEventListener('wos:unpark', function () { if (carried || remote) takeBack(); });
      window.addEventListener('pagehide', function () { handOff(); try { AU.pause(); } catch (e) { /* 略過 */ } });
      // TA 點歌、切歌（os/music-ta.js，要使用者先打開開關）：這一頁開著或在背景放，就用這裡的播放器
      try {
        var TM = window.top.WarmthTaMusic, gone = false;
        if (TM && TM.attach) {
          var off = TM.attach({
            alive: function () { return !gone; },
            active: function () { return remote || (!carried && !document.documentElement.matches('.wos-parked')); },
            now: function () { var st = inst.state, so = inst.song(st.cur); return so && so.ncm ? { id: so.ncm, t: so.t, a: (so.a || []).join(' / '), al: so.al || '', pic: so.pic || '', d: so.d || 0, playing: !!st.playing } : null; },
            play: function (r) { if (failFor === Number(r.id)) failFor = 0; var id = addSong(r), q = inst.state.queue.slice(), at = q.indexOf(inst.state.cur); if (q.indexOf(id) < 0) q.splice(at + 1, 0, id); if (!inst.state.cur) q = [id]; inst.play(id, q); setTimeout(pushRemote, 400); },
            // 點的那首真的出聲了嗎："ok"、放不出來的原因，或空字串（還在載）
            how: function (id) { id = Number(id); if (auFor === id && !AU.paused && AU.currentTime > 0.1) return 'ok'; var x = inst.song(-id); return x && x.nc ? '這首現在不能播' : failFor === id ? '音樂來源暫時放不出來' : ''; },
            next: function () { inst.next(); setTimeout(pushRemote, 400); }, prev: function () { inst.prev(); setTimeout(pushRemote, 400); },
            toggle: function (on) { inst.setState({ playing: !!on }); if (on && auFor) tryPlay(); else { try { AU.pause(); } catch (e) { /* 略過 */ } } setTimeout(pushRemote, 50); }
          });
          window.addEventListener('pagehide', function () { gone = true; off(); });
        }
      } catch (e) { /* 略過 */ }
      setTimeout(takeBack, 0);
    }
    css.textContent += '.wos-ncm .nsrc{display:flex;gap:4px;padding:3px;border-radius:14px;background:rgba(0,0,0,.22)}' +
      '.wos-ncm .nsrc button{flex:1;height:auto;min-height:38px;padding:4px 8px;border-radius:11px;font-size:12.5px;line-height:1.25;color:#C9D5F2;background:transparent;box-shadow:none}' +
      '.wos-ncm .nsrc button.on{color:#0B0A24;background:linear-gradient(110deg,#E8EEFF,#D9CCFF)}' +
      '.wos-ncm .nsrc button i{display:block;font-style:normal;font-size:10.5px;font-weight:600;opacity:.75}' +
      '.wos-ncm .nspotify{display:flex;flex-direction:column;gap:10px;min-width:0;overflow-wrap:anywhere}' +
      '.wos-ncm .sp-actions,.wos-ncm .sp-row{display:flex;align-items:center;gap:6px}' +
      '.wos-ncm .sp-actions button{flex:1;min-height:38px;padding:0 4px}' +
      '.wos-ncm .sp-row .ni{flex:1;min-width:0}.wos-ncm .sp-row .ni b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.wos-ncm .sp-row .ni b span{font-size:10px;margin-right:4px}.wos-ncm .sp-row button[data-sp=add]{height:38px;padding:0 10px}' +
      '.wos-ncm .lg.lgq{background:radial-gradient(120% 120% at 30% 20%,#9BF0B4,#2FB35B 55%,#13703A);box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 8px 18px -8px rgba(47,179,91,.8)}' +
      '.wos-ncm .nwhy{margin:0;font-size:12.5px;line-height:1.6;color:#C9D5F2}' +
      '.wos-ncm .nqq{display:flex;flex-direction:column;gap:8px}.wos-ncm .nqq textarea{width:100%;box-sizing:border-box;min-height:74px;padding:10px 12px;border:0;border-radius:14px;font:inherit;font-size:14px;line-height:1.5;color:#EAF1FF;background:rgba(0,0,0,.28);box-shadow:inset 0 0 0 1px rgba(200,215,255,.16);resize:vertical;font-size:16px}' +
      '.wos-ncm .nqq button{align-self:flex-end;height:38px}' +
      '.wos-ncm .ni.nim{display:grid;grid-template-columns:40px 1fr;column-gap:10px;align-items:center}.wos-ncm .ni.nim>img{grid-row:1 / span 2;width:40px;height:40px;border-radius:9px;object-fit:cover;background:linear-gradient(150deg,#3B4A86,#8C6FD8)}.wos-ncm .ni.nim>b,.wos-ncm .ni.nim>small{grid-column:2;min-width:0}' +
      '.wos-ncm .ntab{display:flex;gap:6px}.wos-ncm .ntab button{flex:1;height:34px;padding:0 8px;font-size:13px}.wos-ncm .ntab button.on{color:#0B0A24;background:linear-gradient(110deg,#8FB8FF,#B49CFF 55%,#FF9FCF)}' +
      '.wos-ncm .nph{display:flex;align-items:center;gap:10px}.wos-ncm .nph button{flex:none;height:30px;padding:0 12px;font-size:12.5px}.wos-ncm .nph b{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.wos-ncm .nph small{margin:0}' +
      '.wos-ncm .ni.npl{display:flex;align-items:center;gap:10px}.wos-ncm .npl>img,.wos-ncm .npl>.nc0{width:42px;height:42px;flex:none;border-radius:10px;object-fit:cover;background:linear-gradient(150deg,#3B4A86,#8C6FD8)}.wos-ncm .npl>span{min-width:0;flex:1}' +
      '.wos-ncm .ns2{display:flex;gap:8px}.wos-ncm .ns2 input{flex:1;min-width:0;height:38px;padding:0 14px;border:0;border-radius:19px;font:inherit;font-size:14px;color:#EAF1FF;background:rgba(0,0,0,.28);box-shadow:inset 0 0 0 1px rgba(200,215,255,.16)}' +
      '.wos-ncm .nl{display:flex;flex-direction:column;gap:6px;max-height:340px;overflow:auto;-webkit-overflow-scrolling:touch}.wos-ncm .nl>*{flex:none}' +
      '.wos-ncm .ni{display:block;width:100%;height:auto;min-height:48px;padding:8px 12px;text-align:left;border-radius:14px;background:rgba(255,255,255,.06)}' +
      '.wos-ncm .ni b{font-size:14px}.wos-ncm .ni small{margin-top:2px}.wos-ncm .ni.on{box-shadow:inset 0 0 0 1.5px #B49CFF;background:rgba(180,156,255,.14)}.wos-ncm .ni.nc{opacity:.5}';
    css.textContent += '.wos-ncm .ntab{overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}.wos-ncm .ntab::-webkit-scrollbar{display:none}.wos-ncm .ntab button{flex:1 0 auto}' +
      '.wos-ncm .nheart{display:flex;align-items:center;gap:12px;width:100%;height:auto;padding:12px 14px;text-align:left;border-radius:18px;background:linear-gradient(115deg,rgba(255,111,145,.28),rgba(180,156,255,.22));box-shadow:inset 0 0 0 1px rgba(255,170,200,.3)}' +
      '.wos-ncm .nheart .hh{width:38px;height:38px;flex:none;border-radius:19px;display:flex;align-items:center;justify-content:center;font-size:19px;color:#fff;background:radial-gradient(120% 120% at 30% 20%,#FF9AB5,#F0436E 60%,#A11F4A)}' +
      '.wos-ncm .nheart>span:nth-child(2){flex:1;min-width:0}.wos-ncm .nheart .go{font-size:12px;color:#FFD3E1}' +
      '.wos-ncm .nsec h4{display:flex;align-items:baseline;gap:8px;margin:6px 2px 8px;font-size:14px;letter-spacing:.04em;color:#EAF1FF}.wos-ncm .nsec h4 small{display:inline;margin:0;font-weight:500}' +
      '.wos-ncm .nrow{display:flex;gap:10px;overflow-x:auto;padding-bottom:4px;scroll-snap-type:x proximity;scrollbar-width:none;-webkit-overflow-scrolling:touch}.wos-ncm .nrow::-webkit-scrollbar{display:none}' +
      '.wos-ncm .ntile{flex:none;width:112px;height:auto;padding:0;display:flex;flex-direction:column;gap:4px;text-align:left;background:none;box-shadow:none;border-radius:0;scroll-snap-align:start}' +
      '.wos-ncm .nco{position:relative;display:block;width:112px;height:112px;border-radius:14px;overflow:hidden;background:linear-gradient(150deg,#3B4A86,#8C6FD8)}.wos-ncm .nco img,.wos-ncm .nco .nc0{width:100%;height:100%;object-fit:cover;display:block}' +
      '.wos-ncm .nco em{position:absolute;right:5px;top:5px;padding:1px 6px;border-radius:8px;font-style:normal;font-size:10.5px;font-weight:700;color:#fff;background:rgba(0,0,0,.38)}' +
      '.wos-ncm .ntile>b{font-size:12.5px;font-weight:700;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;white-space:normal}' +
      '.wos-ncm .nwho{display:flex;align-items:center;gap:5px;min-width:0;margin-top:2px;font-size:11.5px;color:#C9D5F2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.wos-ncm .nwho img,.wos-ncm .nwho i{width:16px;height:16px;flex:none;border-radius:8px;object-fit:cover;background:#5A6AA8}' +
      '.wos-ncm .nl2{max-height:none;overflow:visible}.wos-ncm .nl2 .npl>img,.wos-ncm .nl2 .npl>.nc0{width:52px;height:52px;border-radius:12px}.wos-ncm .npl b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.wos-ncm .ntop small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.wos-ncm .ntop .nu{display:inline;font-size:11px;font-weight:500}' +
      '.wos-ncm .nmore{width:100%;height:34px;font-size:12.5px}' +
      '.wos-ncm .nsort{display:flex;gap:6px}.wos-ncm .nsort button{height:28px;padding:0 12px;font-size:12px}.wos-ncm .nsort button.on{color:#0B0A24;background:#C9D8FF}' +
      '.wos-ncm .ncm{display:flex;flex-direction:column;gap:10px}.wos-ncm .nc1{display:flex;gap:10px;align-items:flex-start}' +
      '.wos-ncm .nc1>img,.wos-ncm .nc1>i{width:34px;height:34px;flex:none;border-radius:17px;object-fit:cover;background:#5A6AA8}.wos-ncm .nc1>div{flex:1;min-width:0}' +
      '.wos-ncm .nn{display:flex;align-items:baseline;gap:6px;margin:0;font-size:12px}.wos-ncm .nn b{display:inline;font-size:12.5px;color:#D9E4FF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:45%}' +
      '.wos-ncm .nn span{flex:1;min-width:0;color:#8F9DC2;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.wos-ncm .nn em{flex:none;font-style:normal;font-size:11px;color:#FFB3C8}' +
      '.wos-ncm .nt{margin:3px 0 0;font-size:13.5px;line-height:1.55;color:#EEF3FF;white-space:pre-wrap;word-break:break-word}' +
      '.wos-ncm .nr{margin:5px 0 0;padding:6px 9px;border-radius:10px;font-size:12px;line-height:1.5;color:#AEBCDC;background:rgba(255,255,255,.05)}';
    // 放不了的提示：跟這一頁的提示框（bridge.css 的 .wos-toast）同一套顏色和陰影（介面工作室換主題也跟著換），按鈕用主要按鈕的樣子
    css.textContent += '.wos-ncm-miss{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 96px);transform:translateX(-50%);z-index:2147482990;box-sizing:border-box;width:calc(100% - 24px);max-width:420px;display:flex;align-items:center;gap:8px;padding:8px 4px 8px 16px;border-radius:20px;color:var(--wk-ink,#EEF3FF);background:var(--wk-surface-solid,rgba(14,16,42,.94));font-family:var(--wk-sans,inherit);box-shadow:var(--wk-edge,inset 0 0 0 1px rgba(200,215,255,.18)),var(--wk-float-shadow,0 16px 36px -14px rgba(0,0,0,.6))}' +
      '.wos-ncm-miss[hidden]{display:none}.wos-ncm-miss .mt{flex:1;min-width:0}' +
      '.wos-ncm-miss b{display:block;font-size:14px;font-weight:700;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.wos-ncm-miss b span{font-weight:500;color:var(--wk-ink-3,#AEBCDC)}' +
      '.wos-ncm-miss small{display:block;margin-top:2px;font-size:12px;line-height:1.45;color:var(--wk-ink-2,#C9D5F2);overflow-wrap:anywhere}' +
      '.wos-ncm-miss .mo{flex:none;display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:22px;font-size:13px;font-weight:700;text-decoration:none;color:var(--wk-btn-ink,#0B0A24);background:var(--wk-btn,linear-gradient(110deg,#8FB8FF,#B49CFF 55%,#FF9FCF));box-shadow:var(--wk-btn-shadow,none)}' +
      '.wos-ncm-miss .mx{flex:none;width:44px;height:44px;padding:0;border:0;border-radius:22px;font-size:15px;color:var(--wk-ink-2,#C9D5F2);background:transparent;cursor:pointer}';
    css.textContent += '.wos-ncm .qr{display:flex;flex-direction:column;align-items:center;gap:8px;padding:6px 0 2px}' +
      '.wos-ncm .qr img{width:200px;height:200px;border-radius:16px;background:#fff;image-rendering:pixelated;-webkit-touch-callout:default}' +
      '.wos-ncm .qst{margin:0;font-size:13px;color:#EAF1FF;text-align:center}.wos-ncm .qh{margin:0;font-size:12px;line-height:1.5;color:#AEBCDC;text-align:center}' +
      '.wos-ncm button[disabled]{opacity:.55}';
    // ---------- 發現頁的美術：分段式分頁、發光的心動模式、有陰影的封面、分隔線列表、名次 ----------
    css.textContent += [
      '.wos-ncm{--ink:#F1F4FF;--sub:#9AA6CB;--line:rgba(255,255,255,.07);--acc1:#FF8DB4;--acc2:#B69CFF}',
      '.wos-ncm .ntab{gap:2px;padding:4px;border-radius:15px;background:rgba(6,8,30,.42);box-shadow:inset 0 0 0 1px rgba(255,255,255,.06)}',
      '.wos-ncm .ntab button{height:32px;padding:0 14px;border-radius:11px;font-size:13px;font-weight:700;letter-spacing:.04em;color:#A9B4D6;background:transparent;box-shadow:none;transition:background .25s,color .25s}',
      '.wos-ncm .ntab button.on{color:#fff;background:linear-gradient(180deg,rgba(255,255,255,.2),rgba(255,255,255,.1));box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 6px 16px rgba(0,0,0,.28)}',
      '.wos-ncm .nheart{position:relative;overflow:hidden;gap:14px;padding:14px 14px 14px 16px;border-radius:22px;background:radial-gradient(130% 160% at 0% 0%,rgba(255,118,166,.5),rgba(255,118,166,0) 58%),radial-gradient(120% 140% at 100% 100%,rgba(140,118,255,.42),rgba(140,118,255,0) 60%),rgba(20,16,48,.55);box-shadow:inset 0 0 0 1px rgba(255,196,220,.22),0 12px 28px rgba(8,4,30,.35)}',
      '.wos-ncm .nheart::after{content:"";position:absolute;inset:0;background:linear-gradient(115deg,rgba(255,255,255,0) 35%,rgba(255,255,255,.12) 50%,rgba(255,255,255,0) 65%);transform:translateX(-100%);animation:ywsheen 5.5s ease-in-out infinite;pointer-events:none}',
      '@keyframes ywsheen{0%,55%{transform:translateX(-100%)}85%,100%{transform:translateX(100%)}}',
      '.wos-ncm .nheart .hh{width:44px;height:44px;border-radius:22px;font-size:20px;box-shadow:0 8px 18px rgba(240,67,110,.45);animation:ywbeat 2.4s ease-in-out infinite}',
      '@keyframes ywbeat{0%,100%{transform:scale(1)}12%{transform:scale(1.1)}24%{transform:scale(1)}36%{transform:scale(1.07)}48%{transform:scale(1)}}',
      '@media (prefers-reduced-motion:reduce){.wos-ncm .nheart::after,.wos-ncm .nheart .hh{animation:none}}',
      '.wos-ncm .nheart b{font-size:15.5px;letter-spacing:.06em;color:#fff}.wos-ncm .nheart small{margin-top:3px;color:#F3D9E6}',
      '.wos-ncm .nheart .go{width:34px;height:34px;flex:none;border-radius:17px;display:flex;align-items:center;justify-content:center;color:#3A1430;background:linear-gradient(180deg,#fff,#FFE3EE);box-shadow:0 6px 14px rgba(0,0,0,.25)}',
      '.wos-ncm .nsec{margin-top:6px}.wos-ncm .nsec h4{margin:14px 2px 10px;font-size:16px;font-weight:800;letter-spacing:.03em;color:var(--ink)}',
      '.wos-ncm .nsec h4::before{content:"";width:4px;height:15px;margin-right:2px;align-self:center;border-radius:2px;background:linear-gradient(180deg,var(--acc1),var(--acc2))}',
      '.wos-ncm .nsec h4 small{font-size:11.5px;color:var(--sub);letter-spacing:.02em}',
      '.wos-ncm .nrow{gap:12px;margin:0 -8px 0 -2px;padding:0 8px 8px 2px}',
      '.wos-ncm .ntile{width:118px;gap:6px}.wos-ncm .ntile:active .nco{transform:scale(.97)}',
      '.wos-ncm .nco{width:118px;height:118px;border-radius:18px;box-shadow:0 12px 24px rgba(4,6,24,.42);transition:transform .2s}',
      '.wos-ncm .nco::after{content:"";position:absolute;inset:0;border-radius:inherit;background:linear-gradient(180deg,rgba(0,0,0,.18),rgba(0,0,0,0) 32%);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);pointer-events:none}',
      '.wos-ncm .nco em{z-index:1;right:6px;top:6px;padding:2px 7px;border-radius:9px;font-size:10px;letter-spacing:.02em;background:rgba(10,12,30,.42);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}',
      '.wos-ncm .ntile>b{font-size:12.5px;color:#E9EDFF}.wos-ncm .nwho{font-size:11px;color:var(--sub)}',
      '.wos-ncm .nwho img,.wos-ncm .nwho i{width:16px;height:16px;box-shadow:0 0 0 1.5px rgba(255,255,255,.18)}',
      '.wos-ncm .nl2{gap:0}.wos-ncm .nl2 .ni{min-height:0;padding:10px 4px;border-radius:0;background:transparent;box-shadow:none;border-bottom:1px solid var(--line)}',
      '.wos-ncm .nl2 .ni:last-of-type{border-bottom:0}.wos-ncm .nl2 .ni:active{background:rgba(255,255,255,.04)}',
      '.wos-ncm .nl2 .npl>img,.wos-ncm .nl2 .npl>.nc0{width:56px;height:56px;border-radius:13px;box-shadow:0 8px 16px rgba(4,6,24,.35)}',
      '.wos-ncm .npl>.rk{width:20px;flex:none;margin-right:-2px;text-align:center;font-size:14px;font-weight:800;font-style:italic;color:#6F7BA3}.wos-ncm .npl>.rk.t{background:linear-gradient(180deg,#FFD0E0,#C9B5FF);-webkit-background-clip:text;background-clip:text;color:transparent}',
      '.wos-ncm .npl b{font-size:14px;color:var(--ink)}.wos-ncm .nl2 .npl small{color:var(--sub);font-size:11.5px}',
      '.wos-ncm .nmore{margin-top:4px;height:36px;border-radius:12px;color:#C9D3F2;background:rgba(255,255,255,.04);box-shadow:none}',
      '.wos-ncm .nl2 .ntop{margin-bottom:8px;padding:10px;border-radius:18px;border-bottom:0;background:linear-gradient(110deg,rgba(255,255,255,.06),rgba(255,255,255,.02));box-shadow:inset 0 0 0 1px rgba(255,255,255,.06)}',
      '.wos-ncm .nl2 .ntop>img,.wos-ncm .nl2 .ntop>.nc0{width:72px;height:72px;border-radius:14px}',
      '.wos-ncm .ntop b{margin-bottom:3px}.wos-ncm .ntop small{display:flex;align-items:center;gap:6px;margin-top:2px;color:#C3CCEA}',
      '.wos-ncm .ntop small i{width:12px;flex:none;font-style:italic;font-weight:800;color:#7F8AB0}.wos-ncm .ntop span>small:nth-of-type(1) i{color:#FF9DBF}.wos-ncm .ntop span>small:nth-of-type(2) i{color:#C7B2FF}.wos-ncm .ntop span>small:nth-of-type(3) i{color:#9FC3FF}',
      '.wos-ncm .ntop b small.nu{display:inline;color:var(--sub)}',
      '.wos-ncm .nl .ni:not(.npl){background:rgba(255,255,255,.035);box-shadow:none;border-radius:13px}',
      '.wos-ncm .nl .ni.on:not(.npl){background:linear-gradient(90deg,rgba(255,141,180,.16),rgba(182,156,255,.1));box-shadow:inset 3px 0 0 var(--acc1)}',
      '.wos-ncm .nsort{padding:3px;gap:2px;border-radius:12px;background:rgba(6,8,30,.38);align-self:flex-start}.wos-ncm .nsort button{height:26px;padding:0 14px;border-radius:9px;box-shadow:none;background:transparent;color:#A9B4D6}',
      '.wos-ncm .nsort button.on{color:#fff;background:rgba(255,255,255,.16)}',
      '.wos-ncm .ncm{gap:0}.wos-ncm .nc1{padding:12px 0;border-bottom:1px solid var(--line)}.wos-ncm .nc1:last-of-type{border-bottom:0}',
      '.wos-ncm .nc1>img,.wos-ncm .nc1>i{width:36px;height:36px;border-radius:18px;box-shadow:0 0 0 2px rgba(255,255,255,.1)}',
      '.wos-ncm .nn b{color:#DCE4FF;font-weight:700}.wos-ncm .nn em{display:flex;align-items:center;gap:3px;color:#FF9DBF}',
      '.wos-ncm .nt{margin-top:5px;font-size:14px;line-height:1.6;color:var(--ink)}',
      '.wos-ncm .nr{margin-top:7px;padding:7px 10px;border-radius:0 10px 10px 0;background:rgba(255,255,255,.04);box-shadow:inset 2px 0 0 rgba(182,156,255,.55)}'
    ].join('');
    render();
    status();
    var off = host.music.on(function () { render(); });
    window.addEventListener('storage', function (e) { if (e.key === AUTH) status(); });   // 在播放器裡登入／登出也同步
    window.addEventListener('pagehide', function () { off && off(); });
  });

  // ============================================================
  // 音樂 · 一起聽的對象：App 裡真的角色（官方角色＋自己建立的），和聊天室的「一起聽」是同一份狀態
  // 設計稿只有沈硯、江逾白、顧聞舟三位；聊天室用的代號（slotKey）在這裡也用同一個，localStorage「warmth.listen」兩邊共用：
  // 聊天裡邀請 → 這裡也是「一起聽中」；這裡邀請或結束 → 聊天室同步（兩個畫面都開著時靠 storage 事件）
  // ============================================================
  W.adapt('Music', function (inst) {
    if (!LIVE || !inst || !inst.WHO || typeof inst.startSession !== 'function') return;
    var TPL = ['yan', 'bai', 'zhou'], tpl = {}, CID = {};
    TPL.forEach(function (k) { if (inst.WHO[k]) tpl[k] = inst.WHO[k]; });
    // App 裡的角色沒有寫好的台詞：房間裡 TA 說的每一句都來自 TA 自己的模型（下面的 aiSay），沒設定 AI 時不替 TA 說話（2026-12-17）
    function liveWho(w) { return Object.assign(w, { live: true, say: [], like: [], fav: [], status: '聊天室裡的角色', dot: 'var(--mk-ink3)' }); }
    function readListen() { var v = inst.lsJson('warmth.listen', null); return v && v.who && Date.now() - (v.at || 0) < 45 * 60000 ? v : null; }
    // 角色自己的頭像（角色資料裡的那張）帶進一起聽：WHO[key].pic。使用者在音樂頁替 TA 另外選的相簿照片優先（Music.dc.html 的 face()）。
    // 內建那批「一個大字」的 SVG 不算（照舊畫底色＋一個字）；/uploads/… 存在外殼那邊，跟外殼拿回來換成 blob 網址，拿到後補上再重畫一次。
    function picOf(ch, key) {
      var a = ch && typeof ch.avatar === 'string' ? ch.avatar.trim() : '';
      var up = /^(?:https?:\/\/[^/]+)?(\/uploads\/[\w.-]+)$/.exec(a);
      if (up) {
        var H = null; try { H = window.parent !== window && window.parent.WarmthOS; } catch (er) { H = null; }
        Promise.resolve(H && typeof H.fetch === 'function' ? H.fetch(up[1]) : fetch(up[1])).then(function (r) { if (!r || !r.ok) throw new Error('HTTP'); return r.blob(); })
          .then(function (b) { if (inst.WHO[key]) { inst.WHO[key].pic = URL.createObjectURL(b); inst.setState({ ncmV: Date.now() }); } }, function () { /* 拿不到：畫底色＋一個字 */ });
        return '';
      }
      if (!/^(https?:|data:image\/|blob:|\.?\/(?!uploads\/))/.test(a) || /\.svg(?:[?#]|$)/i.test(a)) return '';
      if (/^(data:image\/|blob:)/.test(a)) return a;
      try { return new URL(a, window.top.location.href).href; } catch (e) { return ''; }
    }
    function applyListen() {
      var inv = readListen(), s = inst.state;
      if (inv && inst.WHO[inv.who]) {
        if (s.together === inv.who) { if (inst.aiProbe) inst.aiProbe(); return; }   // 角色名單剛讀好：問一下 TA 有沒有設定 AI（沒有就在房間裡說）
        if (s.together) inst.endSession();
        inst.startSession(inv.who, false);
        inst.flash(inst.WHO[inv.who].name + ' 在一起聽 · 右下角可以打開房間');
      } else if (!inv && s.together && !s.inviting) inst.endSession();
    }
    Promise.all([W.api('/api/characters'), W.api('/api/conversations')]).then(function (r) {
      var chars = Array.isArray(r[0]) ? r[0] : [], convs = Array.isArray(r[1]) ? r[1] : [], byId = {}, keys = [], i = 0;
      chars.forEach(function (c) { if (c && c.id) byId[c.id] = c; });
      convs.forEach(function (c) {
        if (!c || c.type !== 'direct' || !c.members || c.members.length !== 1) return;
        var ch = byId[c.members[0]];
        if (!ch || !ch.name) return;
        var key = slotKey(ch);
        if (keys.indexOf(key) >= 0) return;
        keys.push(key);
        CID[key] = ch.id;
        // 名字剛好是設計稿的沈硯／江逾白／顧聞舟：一樣是你自己的角色，設計稿的台詞、最愛的歌、「在線」狀態全部拿掉
        if (inst.WHO[key]) { liveWho(inst.WHO[key]); inst.WHO[key].name = ch.name; inst.WHO[key].pic = picOf(ch, key); return; }
        var t = tpl[TPL[i++ % TPL.length]] || {}, h = hashHue(ch.name);
        inst.WHO[key] = liveWho(Object.assign({}, t, { name: ch.name, mark: lastChar(ch.name), color: hsl(h, 32, 58), ink: hsl(h, 40, 14), pic: picOf(ch, key) }));
      });
      // 只留真的有聊天室的角色（設計稿的三位如果不在這個帳號裡就拿掉；正在一起聽的那位先留著）。一位都還沒認識：名單是空的，不放示意角色
      Object.keys(inst.WHO).forEach(function (k) { if (keys.indexOf(k) < 0 && k !== inst.state.together) delete inst.WHO[k]; });
      // 一起聽的累計時間：剛加進來的角色把存著的秒數讀回來
      var lt = inst.lsJson('warmth.listentime', {}) || {};
      inst.LT = inst.LT || {};
      keys.forEach(function (k) { var v = +lt[k]; if (!(k in inst.LT) && isFinite(v) && v > 0) inst.LT[k] = Math.min(v, 1e8); });
      try { if (window.top.YWListenLog) window.top.YWListenLog.map(CID); } catch (er) { /* 略過 */ }
      applyListen();
      inst.setState({ ncmV: Date.now() });
    }).catch(function () { /* 讀不到角色：維持原本的名單 */ });
    window.addEventListener('storage', function (e) { if (e.key === 'warmth.listen') applyListen(); });

    // ---------- 一起聽的房間接上角色自己的 AI ----------
    // 房間裡 TA 說的每一句都由 TA 自己的模型、看著正在放的歌和這一句歌詞產生（/api/listen/say），畫面標「AI 生成」：
    //  - 你在房間說話（reply）、你點了一首歌（pick）、請 TA 推薦／TA 自己點歌／投票（pick＋候選）、換歌放了一會兒（comment，一首最多一次）
    //  - 換歌時告訴聊天室「正在一起聽什麼」；結束（或關掉這頁）時在聊天室留一行紀錄、寫進 TA 的記憶，回到聊天 TA 會記得
    //  - 沒設定 AI（後端回 mock）、呼叫失敗、拉黑：不放任何寫好的台詞，房間說真正的原因（Music.dc.html 的 taAsk／aiNote）
    var ctl = null;
    function sig() { if (!ctl && typeof AbortController === 'function') ctl = new AbortController(); return ctl ? ctl.signal : undefined; }
    function cidNow() { var k = inst.state.together; return k && CID[k] ? CID[k] : null; }
    function songCtx(id) {
      var st = inst.state, so = inst.song(id != null ? id : st.cur);
      if (!so) return {};
      if (id != null) return { title: so.t, artist: (so.a || []).join(' / ') };
      var lyric = '';
      try { var L = so.lr || [], p = st.pos || 0; for (var i = 0; i < L.length; i++) { if (L[i][0] <= p) lyric = L[i][1]; else break; } } catch (e) { lyric = ''; }
      return { title: so.t, artist: (so.a || []).join(' / '), lyric: /^♪/.test(lyric) ? '' : lyric, pos: Math.round(st.pos || 0), dur: so.d || 0, feel: feelOf(so, st.pos) };
    }
    // 本機的歌才量得到節奏與明暗（os/music-feel.js）；網易雲的歌讀不到音檔，就不給、也不編
    function feelOf(so, pos) {
      var L = window.WarmthLocalMusic, F = window.WarmthFeel, t = L && F && so && L.isLocal(so.ncm) ? L.trackOf(so.ncm) : null;
      if (!t || !F.on()) return '';
      if (!F.peek(t.id)) F.measure(t);
      return pos == null ? ((F.peek(t.id) || {}).text || '') : F.line(t.id, pos);
    }
    function hist() { return (inst.state.room.chat || []).slice(-10).map(function (m) { return { k: m.k, t: m.t }; }); }
    function fail(e) {
      if (e && (e.name === 'AbortError' || /abort/i.test(String(e.message || '')))) return { aborted: true };
      return { error: e && e.status === 403 ? (e.message || '') : (e && e.message ? String(e.message).slice(0, 100) : ''), blocked: !!(e && e.status === 403) };
    }
    // mode：comment／reply／pick。opt.text（你說的話）、opt.song（你點的那首）、opt.cands（給 TA 挑的候選歌）
    inst.aiSay = function (mode, opt) {
      opt = opt || {};
      var id = cidNow();
      if (!id) return Promise.resolve({ error: '這位角色已經不在你的聊天室裡' });
      var body = { characterId: id, mode: mode, text: opt.text || '', song: songCtx(), history: hist() };
      if (opt.song != null) body.pickSong = songCtx(opt.song);
      if (opt.cands) body.cands = opt.cands.map(function (x) { var so = inst.song(x); return so ? { id: String(x), title: so.t, artist: (so.a || []).join(' / ') } : null; }).filter(Boolean);
      return W.api('/api/listen/say', { body: body, signal: sig() }).then(function (r) {
        if (r && r.mock) return { mock: true };
        var pick = null;
        if (r && r.pick != null && opt.cands) opt.cands.forEach(function (x) { if (String(x) === String(r.pick)) pick = x; });
        if (r && (r.text || pick != null)) return { text: r.text || '', pick: pick };
        return { error: (r && r.error) || '' };
      }, fail);
    };
    inst.aiCheck = function () {
      var id = cidNow();
      if (!id) return Promise.resolve(null);
      return W.api('/api/listen/say', { body: { characterId: id, mode: 'check' }, signal: sig() }).then(function (r) { return r && r.mock ? { mock: true } : { ready: true }; }, fail);
    };
    // 結束一起聽、離開這頁：還在路上的請求一起取消（回來了也不會再放進下一個房間）
    inst.aiStop = function () { if (ctl) { try { ctl.abort(); } catch (e) { /* 略過 */ } } ctl = null; };
    window.addEventListener('pagehide', function () { inst.aiStop(); });
    // 一起聽的紀錄交給外殼的 YWListenLog（yw-listen-log.js）：這頁只回報「正在放哪首、房間裡聊了什麼」。
    // 開始、換歌告訴聊天室、結束寫進記憶都由外殼做——從聊天室開的一起聽、離開這頁後歌由外殼接著播，TA 一樣記得，也不會重複記兩次
    function LL() { try { return window.top.YWListenLog || null; } catch (e) { return null; } }
    setInterval(function () {
      var st = inst.state, k = st.together, L = LL();
      // 沒有一起聽、自己在聽：換了一首就告訴正在聊天的 TA（外殼的 YWListenLog.solo；放超過 5 秒才算）
      if (L && !k && L.solo && st.playing) { var so0 = st.cur ? inst.song(st.cur) : null; if (so0 && so0.t && (st.pos || 0) > 5) L.solo(so0.t, (so0.a || []).join(' / ')); }
      if (!L || !k || !CID[k]) return;
      var so = st.cur ? inst.song(st.cur) : null;
      if (so && so.t && (st.pos || 0) > 5) L.song(so.t, (so.a || []).join(' / '), feelOf(so));
      L.chat((st.room && st.room.chat || []).filter(function (m) { return m.k === 'me' || m.k === 'them'; }).slice(-8));
    }, 3000);
    // 從聊天室來挑歌（聊天室按一起聽時沒在放歌）：底部一條提示，挑好一首網易雲的歌按下播放，再按這裡回聊天室送出邀請
    var ask = null;
    try { ask = JSON.parse(sessionStorage.getItem('warmth.listen.ask') || 'null'); } catch (e) { ask = null; }
    if (ask && ask.who && Date.now() - (ask.at || 0) < 30 * 60000) {
      var bar = document.createElement('div');
      bar.id = 'wos-lsbar'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', '挑歌邀請');
      bar.style.cssText = 'position:fixed;left:10px;right:10px;bottom:calc(env(safe-area-inset-bottom,0px) + 84px);z-index:9998;display:flex;align-items:center;gap:8px;padding:10px 10px 10px 14px;border-radius:20px;background:rgba(21,26,60,.94);color:#EEF2FF;font-size:13px;line-height:19px;box-shadow:0 14px 34px -14px rgba(0,0,0,.8),inset 0 0 0 1px rgba(200,215,255,.16)';
      var nm = String(ask.name || 'TA').replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; });
      bar.innerHTML = '<span style="flex:1;min-width:0">挑一首歌（網易雲或本機都可以），按下播放後再邀請 ' + nm + '</span>' +
        '<button type="button" data-a="x" aria-label="不邀請了" style="width:34px;height:34px;flex:none;border-radius:17px;background:rgba(255,255,255,.08);color:#EEF2FF">✕</button>' +
        '<button type="button" data-a="go" style="height:36px;padding:0 12px;flex:none;border-radius:18px;background:linear-gradient(110deg,#8FB8FF,#B49CFF 55%,#FF9FCF);color:#0B0A24;font-weight:800">回聊天室邀請</button>';
      bar.addEventListener('click', function (e) {
        var a = e.target && e.target.closest ? e.target.closest('[data-a]') : null;
        if (!a) return;
        if (a.getAttribute('data-a') === 'x') { try { sessionStorage.removeItem('warmth.listen.ask'); } catch (er) { /* 略過 */ } bar.remove(); return; }
        var cur = inst.state.cur, so = cur && inst.song ? inst.song(cur) : null;
        // 只有真的有聲音的歌（網易雲或本機，負數 id）離開這頁後外殼能接著播；設計稿的示意歌沒有聲音，不能拿來邀請
        if (!so || !(cur < 0) || so.nc) { inst.flash('先挑一首能播的歌，按下播放'); return; }
        if (!inst.state.playing) inst.setState({ playing: true });
        try {
          sessionStorage.removeItem('warmth.listen.ask');
          if (ask.conv) sessionStorage.setItem('wos.openConv', ask.conv);
          sessionStorage.setItem('warmth.listen.go', JSON.stringify({ who: ask.who, at: Date.now() }));
        } catch (er) { /* 略過 */ }
        bar.remove(); W.go('Main.dc.html');
      });
      document.body.appendChild(bar);
    }
  });

  // 音樂：Cover Flow 封面牆、專輯取色背景、迷你播放器顯示當下歌詞、液態玻璃分頁、點擊光效
  W.adapt('Music', function (inst) {
    reloadOnFlag('musicfx');
    if (!fxFlag('musicfx') || !inst || typeof inst.song !== 'function') return;
    var root = document.getElementById('mroot'), main = document.getElementById('mmain');
    if (!root || !main) return;
    // 迷你播放器的第二行：播放中改成正在唱的那一句（一起聽時維持同步狀態）
    var origVals = inst.renderVals;
    inst.renderVals = function () {
      var v = origVals.apply(this, arguments);
      try {
        var s = inst.state, so = inst.song(s.cur);
        if (fxFlag('lyric') && v.mini && so && s.playing && !s.together && so.lr) {
          var i = inst.lyIdx(), line = i >= 0 ? String(so.lr[i][1] || '') : '';
          if (line && line !== '♪') v.mini = Object.assign({}, v.mini, { sub: '♪ ' + line, subC: '#DCE4FF' });
        }
      } catch (e) {}
      return v;
    };
    loadFx().then(function (FX) {
      if (!FX) return;
      // 專輯取色背景
      var tb = document.createElement('div');
      tb.className = 'fx-tintbg'; tb.setAttribute('aria-hidden', 'true');
      root.insertBefore(tb, root.firstChild);
      var lastCur = null;
      function tintNow() {
        var so = inst.song(inst.state.cur) || (inst.SONGS && inst.SONGS[0]);
        if (!so || !so.c || so.id === lastCur) return;
        lastCur = so.id;
        if (fxFlag('tint')) FX.tint(tb, so.c[0], so.c[1]);
      }
      tintNow();
      setInterval(tintNow, 600);
      // Cover Flow：搜尋框下面，搜尋時先收起來。登入網易雲後換成今天的每日推薦
      var cfList = function () { var d = inst.ncmList ? inst.ncmList(inst.ncmDaily, 30) : []; if (d.length < 3 && inst.ncmList) d = inst.ncmList(inst.ncmChart, 30); return d.length > 2 || inst.ncmOnly ? d : (inst.SONGS || []).filter(function (x) { return !x.nc && x.id > 0; }); };
      var songs = cfList();
      if (fxFlag('coverflow') && (songs.length > 2 || inst.ncmOnly)) {
        var anchor = main.querySelector(':scope > .wos-ncm') || main.children[1] || null;   // 網易雲那條在搜尋框正下方，封面牆接在它後面
        var box = document.createElement('section');
        box.setAttribute('aria-label', '封面牆');
        box.innerHTML = '<div style="display:flex;align-items:baseline;gap:8px;margin:20px 2px 4px"><b class="cft" style="font-size:15px">封面牆</b><span style="font-size:12px;color:#7889B0">左右滑，點中間那張就播放</span></div><div class="cfhost"></div>';
        main.insertBefore(box, anchor ? anchor.nextSibling : null);
        var cf = null, cfV = inst.state.ncmV;
        var buildCf = function () {
          var old = box.querySelector('.cfhost'), host2 = document.createElement('div');
          host2.className = 'cfhost'; old.parentNode.replaceChild(host2, old);
          box.querySelector('.cft').textContent = songs[0] && (inst.ncmDaily || []).indexOf(songs[0].id) >= 0 ? '今日推薦 · 網易雲' : songs[0] && songs[0].id < 0 ? '熱歌榜 · 網易雲' : '封面牆';
          box.__ci = -1;
          var idx0 = Math.max(0, songs.findIndex(function (x) { return x.id === inst.state.cur; }));
          cf = FX.coverflow(host2, songs.map(function (x) {
            return { title: x.t, sub: x.a.join(' / ') + ' · ' + x.al, style: 'background:' + inst.cover(x), html: '<span style="position:absolute;left:10px;bottom:9px;right:10px;font-size:11px;font-weight:800;letter-spacing:.06em;color:rgba(255,255,255,.88);text-shadow:0 1px 4px rgba(0,0,0,.5);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + FX.esc(x.al) + '</span>' };
          }), { index: idx0, size: 150, label: '專輯封面牆', onOpen: function (i, rect) {
            var x = songs[i], r = root.getBoundingClientRect(), k = r.width / 390;
            inst.play(x.id, songs.map(function (y) { return y.id; }));
            inst.setState({ open: true });
            FX.fly(rect, { left: r.left + 70 * k, top: r.top + 150 * k, width: 250 * k, height: 250 * k }, 'background:' + inst.cover(x), { radius: '16px' });
          } });
        };
        if (songs.length > 2) buildCf();
        setInterval(function () {
          var q = String(inst.state.q || '').trim();
          box.style.display = q || !cf ? 'none' : '';
          if (inst.state.ncmV !== cfV) { cfV = inst.state.ncmV; var nx = cfList(); if (nx.length > 2 && (!cf || nx.map(function (x) { return x.id; }).join() !== songs.map(function (x) { return x.id; }).join())) { songs = nx; buildCf(); } }
          if (!cf) return;
          var ci = songs.findIndex(function (x) { return x.id === inst.state.cur; });
          if (ci >= 0 && ci !== box.__ci) { box.__ci = ci; if (cf.index !== ci) cf.go(ci); }
        }, 700);
      }
      FX.light(root, null, {});
      FX.edge(main, { host: root, size: 56 });
      // 迷你播放器是 z-index 20：模糊帶放在它下面
      Array.prototype.forEach.call(root.querySelectorAll(':scope > .fx-edge'), function (e) { e.style.zIndex = '15'; });
      // 一起聽房間的四格分頁：液態玻璃泡，可以拖著換頁
      function initLiquid(bar) {
        var thumb = bar.querySelector(':scope > span[aria-hidden]');
        if (thumb) thumb.style.visibility = 'hidden';
        // 只有「音樂／互動」兩格是分頁；「點歌」「收起」是動作，泡泡不會停在那裡
        var TABS = ':scope > button[aria-pressed]';
        var L = FX.liquid(bar, { tabs: TABS, pad: 0 });
        var sync = function (instant) { var bs = bar.querySelectorAll(TABS), i = 0; for (var j = 0; j < bs.length; j++) if (bs[j].getAttribute('aria-pressed') === 'true') i = j; L.set(i, instant); };
        sync(true);
        new MutationObserver(function () { sync(false); }).observe(bar, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
      }
      var scan = function () { var bar = root.querySelector('div.gls[style*="var(--rbar)"]'); if (bar && !bar.__fxl && fxFlag('liquid')) { bar.__fxl = 1; initLiquid(bar); } };
      new MutationObserver(scan).observe(root, { childList: true, subtree: true });
      scan();
    });
  });
});
