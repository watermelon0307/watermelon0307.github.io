/* 餘溫 WARMTH OS · 聊天裡的「角色庫」
 * 入口：聊天列表上方「＋新角色」旁邊的「角色庫」。可以瀏覽、搜尋其他玩家開放的角色，看資料卡，加入自己的聊天；
 * 「我放上的」可以收回成私人或刪掉。資料層是 char-lib.js（Supabase，沒登入／沒連上時清楚說明，不放假資料）。
 */
(function () {
  'use strict';
  if (window.__ywLibUI) return; window.__ywLibUI = true;
  var W = window.WOS || null, L = function () { return window.WarmthCharLib; };
  function T(k, zh) { try { return window.WarmthI18n && window.WarmthI18n.t ? window.WarmthI18n.t(k, zh) : zh; } catch (e) { return zh; } }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function chars(t) { return Array.from(String(t || '')); }
  function mono(n) { var c = chars(String(n || '').trim()); return c.length ? esc(c[c.length - 1]) : '✦'; }
  var IC = {
    lib: 'M4 5.5h4v13H4zM10 5.5h4v13h-4zM16.2 6.2l3.6-1 3 12.6-3.6 1z',
    back: 'M15 6l-6 6 6 6', search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20', plus: 'M12 5v14M5 12h14',
    chat: 'M4 12a8 7 0 1 1 3.5 5.8L4 19l1-3.6A6.8 6.8 0 0 1 4 12z', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0'
  };
  function svg(d, s) { return '<svg viewBox="0 0 24 24" width="' + (s || 18) + '" height="' + (s || 18) + '" aria-hidden="true"><path d="' + d + '"/></svg>'; }

  function css() {
    if (document.getElementById('ylb-css')) return;
    var s = document.createElement('style'); s.id = 'ylb-css';
    s.textContent = [
      '.ylb-entry{flex:none;width:64px;display:flex;flex-direction:column;align-items:center;gap:8px;font-size:12.5px;color:var(--c-ink-2,#AEBCDC);background:none;border:0;padding:0;cursor:pointer;font-family:inherit}',
      '.ylb-entry>span{width:60px;height:60px;border-radius:30px;display:flex;align-items:center;justify-content:center;color:var(--c-acc,#9FCAFF);background:linear-gradient(150deg,rgba(174,200,245,.22),rgba(205,181,138,.16));box-shadow:inset 0 0 0 1px rgba(232,237,246,.28),0 6px 18px rgba(9,14,25,.18)}',
      '.ylb-entry svg{fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}',
      '.ylb{position:fixed;inset:0;z-index:8000;display:flex;flex-direction:column;color:#E8EDF6;background:radial-gradient(120% 70% at 20% 0%,rgba(174,200,245,.16),transparent 60%),linear-gradient(180deg,#131B2B,#090E19);font:400 14px/1.5 "Noto Sans TC",system-ui,sans-serif;animation:ylbIn .32s cubic-bezier(.2,.8,.2,1)}',
      '@keyframes ylbIn{from{opacity:0;transform:translateY(18px)}}',
      '.ylb svg{fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}',
      '.ylb-top{flex:none;display:flex;align-items:center;gap:10px;padding:calc(env(safe-area-inset-top,0px) + 14px) 16px 10px}',
      '.ylb-top h2{flex:1;margin:0;font:600 19px/1.2 "Noto Serif TC",serif;letter-spacing:.06em}.ylb-top h2 small{display:block;margin-top:3px;font:500 10px "JetBrains Mono",monospace;letter-spacing:.24em;color:#9AAAC3}',
      '.ylb-ib{width:40px;height:40px;flex:none;border:0;border-radius:20px;display:flex;align-items:center;justify-content:center;color:#E8EDF6;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(232,237,246,.14);cursor:pointer}',
      '.ylb-sr{margin:0 16px;display:flex;align-items:center;gap:8px;height:42px;padding:0 14px;border-radius:21px;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(232,237,246,.12);color:#9AAAC3}',
      '.ylb-sr input{flex:1;min-width:0;border:0;outline:0;background:none;color:#E8EDF6;font:inherit;font-size:14.5px}',
      '.ylb-tabs{display:flex;gap:6px;margin:12px 16px 4px}.ylb-tabs button{flex:1;height:36px;border:0;border-radius:18px;font:inherit;font-weight:600;font-size:13px;color:#9AAAC3;background:transparent;box-shadow:inset 0 0 0 1px rgba(232,237,246,.1);cursor:pointer}',
      '.ylb-tabs button[aria-selected="true"]{color:#090E19;background:linear-gradient(110deg,#AEC8F5,#E8EDF6 60%,#CDB58A);box-shadow:none}',
      '.ylb-body{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:10px 16px calc(env(safe-area-inset-bottom,0px) + 24px)}',
      '.ylb-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
      '.ylb-card{position:relative;display:flex;flex-direction:column;gap:8px;padding:14px 12px 12px;border:0;border-radius:20px;text-align:left;color:inherit;font:inherit;background:linear-gradient(160deg,rgba(255,255,255,.09),rgba(255,255,255,.03));box-shadow:inset 0 0 0 1px rgba(232,237,246,.12),0 10px 26px rgba(0,0,0,.18);-webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px);cursor:pointer;min-width:0}',
      '.ylb-card:active{transform:scale(.98)}',
      '.ylb-av{width:52px;height:52px;flex:none;border-radius:26px;display:flex;align-items:center;justify-content:center;font:600 20px "Noto Serif TC",serif;color:#E8EDF6;background:linear-gradient(150deg,#3B4A86,#8C6FD8) center/cover no-repeat;box-shadow:inset 0 0 0 1px rgba(255,255,255,.22)}',
      '.ylb-card b{font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ylb-meta{font-size:11.5px;color:#9AAAC3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ylb-intro{font-size:12.5px;line-height:1.55;color:#C9D3EE;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;min-height:3.1em}',
      '.ylb-tags{display:flex;flex-wrap:wrap;gap:4px}.ylb-tags i{font-style:normal;font-size:10.5px;padding:1px 7px;border-radius:8px;color:#AEC8F5;background:rgba(174,200,245,.12)}',
      '.ylb-by{font-size:10.5px;color:#7F8DA8}',
      '.ylb-badge{position:absolute;right:10px;top:10px;font-size:10px;font-weight:700;padding:2px 7px;border-radius:8px;color:#090E19;background:#E3A3A8}',
      '.ylb-empty{margin:40px 10px;padding:26px 20px;border-radius:22px;text-align:center;color:#C9D3EE;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px rgba(232,237,246,.1)}',
      '.ylb-empty b{display:block;margin-bottom:6px;font:600 16px "Noto Serif TC",serif;color:#E8EDF6}',
      '.ylb-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:0 20px;border:0;border-radius:16px;font:inherit;font-weight:600;color:#E8EDF6;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(232,237,246,.16);cursor:pointer}',
      '.ylb-btn.p{color:#090E19;background:linear-gradient(110deg,#AEC8F5,#E8EDF6 60%,#CDB58A);box-shadow:none}.ylb-btn[disabled]{opacity:.5}',
      '.ylb-det{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;padding:8px 4px 0}',
      '.ylb-det .ylb-av{width:96px;height:96px;border-radius:48px;font-size:36px}',
      '.ylb-det h3{margin:8px 0 0;font:600 22px "Noto Serif TC",serif;letter-spacing:.04em}',
      '.ylb-sec{width:100%;margin-top:12px;padding:14px 16px;border-radius:18px;text-align:left;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px rgba(232,237,246,.1)}',
      '.ylb-sec h4{margin:0 0 6px;font:600 12px "JetBrains Mono",monospace;letter-spacing:.18em;color:#CDB58A}',
      '.ylb-sec p{margin:0;font-size:13.5px;line-height:1.7;color:#C9D3EE;white-space:pre-wrap;overflow-wrap:anywhere}',
      '.ylb-row{display:flex;gap:10px;width:100%;margin-top:16px}.ylb-row .ylb-btn{flex:1}',
      '.ylb-mine{display:flex;align-items:center;gap:12px;padding:12px;border-radius:18px;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px rgba(232,237,246,.1);margin-bottom:8px}',
      '.ylb-mine .ylb-av{width:44px;height:44px}.ylb-mine>span{flex:1;min-width:0;display:flex;flex-direction:column}',
      '.ylb-mine button{height:32px;padding:0 12px;border:0;border-radius:16px;font:inherit;font-size:12px;font-weight:600;color:#E8EDF6;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(232,237,246,.16);cursor:pointer}',
      '.ylb-note{margin:10px 2px 0;font-size:11.5px;line-height:1.6;color:#7F8DA8;text-align:center}',
      '.ylb-toast{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 40px);transform:translateX(-50%);z-index:8001;max-width:86vw;padding:10px 16px;border-radius:20px;background:rgba(20,26,40,.86);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);color:#E8EDF6;font:500 13px "Noto Sans TC",system-ui,sans-serif;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);text-align:center}',
      '.ylb-spin{width:22px;height:22px;margin:50px auto;border-radius:50%;border:2px solid rgba(232,237,246,.2);border-top-color:#AEC8F5;animation:ylbSp .8s linear infinite}@keyframes ylbSp{to{transform:rotate(360deg)}}'
    ].join('');
    document.head.appendChild(s);
  }
  function toast(t) {
    var el = document.createElement('div'); el.className = 'ylb-toast'; el.setAttribute('role', 'status'); el.textContent = t; document.body.appendChild(el);
    setTimeout(function () { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(function () { el.remove(); }, 320); }, 2400);
  }
  function avStyle(r) { var a = L() && L().okAvatar(r.avatar); return a ? ' style="background-image:url(&quot;' + esc(a).replace(/\(/g, '%28').replace(/\)/g, '%29') + '&quot;)"' : ''; }
  function avHtml(r) { var a = L() && L().okAvatar(r.avatar); return '<span class="ylb-av"' + avStyle(r) + '>' + (a ? '' : mono(r.name)) + '</span>'; }
  function metaLine(r) { return [r.age != null ? r.age + T('lib.age.unit', ' 歲') : '', r.gender, r.occupation].filter(Boolean).join(' · '); }

  // ---------- 畫面 ----------
  var S = { tab: 'all', q: '', items: [], mine: [], code: '', msg: '', loading: false, det: null, busy: false }, ov = null, qT = 0;
  function open() {
    css();
    if (ov) return;
    ov = document.createElement('section'); ov.className = 'ylb'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', T('lib.title', '角色庫'));
    document.body.appendChild(ov);
    S.det = null; render(); load();
  }
  function close() { if (ov) { ov.remove(); ov = null; } }
  function load() {
    var lib = L();
    if (!lib) { S.code = 'offline'; S.msg = T('lib.offline', '角色庫尚未連線：連不上伺服器，等一下再試'); render(); return; }
    S.loading = true; render();
    if (S.tab === 'mine') {
      lib.mine().then(function (rows) { S.mine = Array.isArray(rows) ? rows : []; S.code = 'ready'; S.msg = ''; }, function (e) { S.mine = []; S.code = e.code || 'error'; S.msg = e.message; })
        .then(function () { S.loading = false; render(); });
      return;
    }
    var q = S.q;
    lib.list({ q: q, limit: 40 }).then(function (r) { if (q !== S.q) return; S.items = r.items; S.code = r.code; S.msg = r.msg; S.loading = false; render(); });
  }
  function emptyHtml() {
    if (S.code === 'login') return '<div class="ylb-empty"><b>' + esc(T('lib.login.t', '角色庫需要登入')) + '</b>' + esc(T('lib.login.d', '登入之後才看得到其他玩家開放的角色，也才能把自己的角色放上來。')) + '</div>';
    if (S.code === 'offline') return '<div class="ylb-empty"><b>' + esc(T('lib.offline.t', '角色庫尚未連線')) + '</b>' + esc(S.msg || T('lib.offline.d', '連不上伺服器，等一下再試')) + '<div style="margin-top:14px"><button type="button" class="ylb-btn" data-y="retry">' + esc(T('lib.retry', '再試一次')) + '</button></div></div>';
    if (S.code === 'not_ready') return '<div class="ylb-empty"><b>' + esc(T('lib.notready.t', '角色庫尚未開通')) + '</b>' + esc(T('lib.notready.d', '伺服器還沒建好角色庫，開通之後這裡就會出現大家開放的角色。')) + '</div>';
    if (S.code && S.code !== 'ready') return '<div class="ylb-empty"><b>' + esc(T('lib.err.t', '讀不到角色庫')) + '</b>' + esc(S.msg) + '<div style="margin-top:14px"><button type="button" class="ylb-btn" data-y="retry">' + esc(T('lib.retry', '再試一次')) + '</button></div></div>';
    if (S.tab === 'mine') return '<div class="ylb-empty"><b>' + esc(T('lib.mine.none', '你還沒有開放的角色')) + '</b>' + esc(T('lib.mine.how', '建立角色時選「開放」，TA 就會出現在這裡。')) + '<div style="margin-top:14px"><button type="button" class="ylb-btn p" data-y="create">' + svg(IC.plus) + esc(T('lib.create', '建立角色')) + '</button></div></div>';
    return '<div class="ylb-empty"><b>' + esc(S.q ? T('lib.none.q', '找不到符合的角色') : T('lib.none', '角色庫還是空的')) + '</b>' + esc(S.q ? T('lib.none.q.d', '換個關鍵字試試。') : T('lib.none.d', '建立角色時選「開放」，就能當第一個放上來的人。')) + '</div>';
  }
  function render() {
    if (!ov) return;
    if (S.det) { renderDet(); return; }
    var keep = ov.querySelector('.ylb-sr input'), had = keep && document.activeElement === keep, pos = had ? keep.selectionStart : 0;
    var body;
    if (S.loading) body = '<div class="ylb-spin" role="status" aria-label="' + esc(T('lib.loading', '載入中')) + '"></div>';
    else if (S.tab === 'mine') body = S.mine.length && S.code === 'ready' ? S.mine.map(function (r, i) {
      return '<div class="ylb-mine">' + avHtml(r) + '<span><b>' + esc(r.name) + '</b><small class="ylb-meta">' + esc((r.visibility === 'public' ? T('lib.public', '開放中') : T('lib.private', '已收回（私人）')) + ' · ' + T('lib.adds', '加入 {n} 次').replace('{n}', r.adds || 0)) + '</small></span>' +
        '<button type="button" data-y="vis" data-i="' + i + '">' + esc(r.visibility === 'public' ? T('lib.unpub', '收回') : T('lib.repub', '重新開放')) + '</button><button type="button" data-y="del" data-i="' + i + '">' + esc(T('lib.del', '刪除')) + '</button></div>';
    }).join('') : emptyHtml();
    else body = S.items.length ? '<div class="ylb-grid">' + S.items.map(function (r, i) {
      return '<button type="button" class="ylb-card" data-y="det" data-i="' + i + '">' + (r.romance ? '<span class="ylb-badge">18+</span>' : '') + avHtml(r) +
        '<b>' + esc(r.name) + '</b><span class="ylb-meta">' + esc(metaLine(r)) + '</span>' +
        (r.tags && r.tags.length ? '<span class="ylb-tags">' + r.tags.slice(0, 3).map(function (t) { return '<i>' + esc(t) + '</i>'; }).join('') + '</span>' : '') +
        '<span class="ylb-intro">' + esc(r.intro || '') + '</span><span class="ylb-by">' + esc(T('lib.by', '來自 {a}').replace('{a}', r.author_name || T('lib.anon', '匿名玩家'))) + '</span></button>';
    }).join('') + '</div>' : emptyHtml();
    ov.innerHTML = '<div class="ylb-top"><button type="button" class="ylb-ib" data-y="close" aria-label="' + esc(T('lib.back', '返回')) + '">' + svg(IC.back) + '</button><h2>' + esc(T('lib.title', '角色庫')) + '<small>CHARACTER LIBRARY</small></h2>' +
      '<button type="button" class="ylb-ib" data-y="create" aria-label="' + esc(T('lib.create', '建立角色')) + '">' + svg(IC.plus) + '</button></div>' +
      (S.tab === 'all' ? '<label class="ylb-sr">' + svg(IC.search, 16) + '<input type="search" enterkeyhint="search" maxlength="40" placeholder="' + esc(T('lib.search', '搜尋名字、職業、簡介')) + '" value="' + esc(S.q) + '"></label>' : '') +
      '<div class="ylb-tabs" role="tablist"><button type="button" role="tab" data-y="tab" data-v="all" aria-selected="' + (S.tab === 'all') + '">' + esc(T('lib.tab.all', '探索')) + '</button><button type="button" role="tab" data-y="tab" data-v="mine" aria-selected="' + (S.tab === 'mine') + '">' + esc(T('lib.tab.mine', '我放上的')) + '</button></div>' +
      '<div class="ylb-body">' + body + '<p class="ylb-note">' + esc(T('lib.note', '角色庫裡是玩家自己建立、選擇開放的角色。戀愛向的角色都滿 18 歲。')) + '</p></div>';
    var inp = ov.querySelector('.ylb-sr input');
    if (inp) {
      inp.addEventListener('input', function () { S.q = inp.value; clearTimeout(qT); qT = setTimeout(load, 320); });
      if (had) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (e) { /* 略過 */ } }
    }
  }
  function sec(t, v) { return v ? '<div class="ylb-sec"><h4>' + esc(t) + '</h4><p>' + esc(v) + '</p></div>' : ''; }
  function renderDet() {
    var r = S.det, p = (r.persona && r.persona.data) || {};
    var sp = p.speech && typeof p.speech === 'object' ? p.speech : {};
    var look = typeof p.appearance === 'string' ? p.appearance : '';
    var talk = [typeof sp.notes === 'string' ? sp.notes : '', Array.isArray(sp.catchphrases) && sp.catchphrases.length ? '「' + sp.catchphrases.join('」「') + '」' : ''].filter(Boolean).join('\n');
    ov.innerHTML = '<div class="ylb-top"><button type="button" class="ylb-ib" data-y="undet" aria-label="' + esc(T('lib.back', '返回')) + '">' + svg(IC.back) + '</button><h2>' + esc(T('lib.card', '資料卡')) + '<small>PROFILE</small></h2><span style="width:40px"></span></div>' +
      '<div class="ylb-body"><div class="ylb-det">' + avHtml(r) + '<h3>' + esc(r.name) + '</h3><span class="ylb-meta">' + esc(metaLine(r)) + '</span>' +
      (r.tags && r.tags.length ? '<span class="ylb-tags" style="justify-content:center">' + r.tags.map(function (t) { return '<i>' + esc(t) + '</i>'; }).join('') + '</span>' : '') +
      sec(T('lib.intro', '簡介'), r.intro) + sec(T('lib.look', '外貌'), look) + sec(T('lib.talk', '說話方式'), talk) +
      sec(T('lib.background', '背景'), typeof p.background === 'string' ? p.background : '') +
      '<div class="ylb-sec"><h4>' + esc(T('lib.info', '資訊')) + '</h4><p>' + esc(T('lib.by', '來自 {a}').replace('{a}', r.author_name || T('lib.anon', '匿名玩家')) + ' · ' + T('lib.adds', '加入 {n} 次').replace('{n}', r.adds || 0) + (r.romance ? ' · ' + T('lib.romance', '戀愛向（18+）') : '')) + '</p></div>' +
      '<div class="ylb-row"><button type="button" class="ylb-btn p" data-y="add"' + (S.busy ? ' disabled' : '') + '>' + svg(IC.chat) + esc(S.busy ? T('lib.adding', '加入中…') : T('lib.add', '加入我的聊天')) + '</button></div>' +
      '<p class="ylb-note">' + esc(T('lib.add.note', '加入後會在你這邊建立一份 TA 的副本，你們的聊天和記憶只屬於你。')) + '</p></div></div>';
  }
  function addToChat(r) {
    if (!(W && W.live && W.api)) { toast(T('lib.need.backend', '要連上 WARMTH 的伺服器才能加入聊天（現在是示範模式）')); return; }
    var p = r.persona && typeof r.persona === 'object' ? JSON.parse(JSON.stringify(r.persona)) : {};
    var data = p.data && typeof p.data === 'object' ? p.data : {};
    data.libSource = { id: r.id, author: r.author_name || '' };
    var body = { name: r.name, kind: 'custom', avatar: (L() && L().okAvatar(r.avatar)) || null, data: data };
    S.busy = true; render();
    W.api('/api/characters', { body: body }).then(function (res) {
      var conv = res && res.conversationId;
      if (L()) L().added(r.id);
      S.busy = false;
      toast(T('lib.added', '已加入，去跟 {n} 打個招呼吧').replace('{n}', r.name));
      if (conv) { try { localStorage.setItem('warmth.openConv', JSON.stringify({ id: conv, t: Date.now() })); sessionStorage.setItem('wos.openConv', conv); } catch (e) { /* 略過 */ } setTimeout(function () { location.reload(); }, 700); }
      else { close(); }
    }, function (e) { S.busy = false; render(); toast((e && e.message) || T('lib.add.fail', '沒有加入成功')); });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.ylb [data-y], .ylb-entry');
    if (!b) return;
    if (b.classList.contains('ylb-entry')) { open(); return; }
    var y = b.getAttribute('data-y'), i = +b.getAttribute('data-i');
    if (y === 'close') close();
    else if (y === 'retry') load();
    else if (y === 'tab') { S.tab = b.getAttribute('data-v'); load(); }
    else if (y === 'det') { S.det = S.items[i]; render(); try { ov.querySelector('.ylb-body').scrollTop = 0; } catch (er) { /* 略過 */ } }
    else if (y === 'undet') { S.det = null; render(); }
    else if (y === 'add' && S.det && !S.busy) addToChat(S.det);
    else if (y === 'create') { close(); if (W && W.go) W.go('Create'); else location.href = 'Create.html'; }
    else if ((y === 'vis' || y === 'del') && S.mine[i]) {
      var r = S.mine[i], lib = L();
      if (y === 'del' && !confirm(T('lib.del.confirm', '從角色庫刪除「{n}」？已經加入別人聊天的副本不受影響。').replace('{n}', r.name))) return;
      (y === 'del' ? lib.remove(r.id) : lib.setVisibility(r.id, r.visibility === 'public' ? 'private' : 'public'))
        .then(function () { toast(y === 'del' ? T('lib.deleted', '已刪除') : T('lib.saved', '已更新')); load(); }, function (er) { toast(er.message); });
    }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ov) { if (S.det) { S.det = null; render(); } else close(); } });

  // ---------- 入口：聊天列表「＋新角色」旁邊 ----------
  function mount() {
    css();
    var rows = document.querySelectorAll('.ns');
    for (var k = 0; k < rows.length; k++) {
      var row = rows[k], first = row.firstElementChild;
      if (!first || !/新角色/.test(first.textContent || '')) continue;
      if (row.querySelector('.ylb-entry')) return true;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'ylb-entry';
      b.setAttribute('aria-label', T('lib.open', '打開角色庫'));
      b.innerHTML = '<span>' + svg(IC.lib, 24) + '</span>' + esc(T('lib.title', '角色庫'));
      first.insertAdjacentElement('afterend', b);
      return true;
    }
    return false;
  }
  var tries = 0;
  (function wait() { if (!mount() && ++tries < 40) setTimeout(wait, 250); })();
  try { new MutationObserver(function () { if (!document.querySelector('.ylb-entry')) mount(); }).observe(document.body, { childList: true, subtree: true }); } catch (e) { /* 略過 */ }
  window.WarmthCharLibUI = { open: open, close: close };
})();
