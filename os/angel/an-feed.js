/* ANGEL.NET 2 · 動態（an-feed.js）：貼文卡片、按讚／收藏（先變再送，失敗退回）、貼文詳細（留言串、誰按讚與原因）、
 * 發文（動態／活動、可見範圍、社群、引用、草稿自動存）、限時動態。 */
(function () {
  'use strict';
  var AN = window.AN, W = AN.W, esc = AN.esc, svg = AN.svg, IC = AN.IC;
  var VIS = { public: '公開', friends: '熟人', private: '只有自己' };
  var drafts = W.draftStore ? W.draftStore('angel', 500) : { get: function () { return ''; }, set: function () {} };

  // ---------- 貼文卡片 ----------
  function quoteHTML(q) {
    if (!q) return '';
    if (q.gone) return '<div class="an-quote"><span class="an-hint">原貼文已經不在了</span></div>';
    return '<button type="button" class="an-quote" data-a="open" data-id="' + esc(q.id) + '" style="display:block;width:100%">' +
      '<span class="an-who">' + AN.name(q.author) + '<time datetime="' + new Date(q.at).toISOString() + '">' + AN.when(q.at) + '</time></span>' +
      '<span class="an-txt" style="display:block;margin-top:4px">' + esc(q.text) + '</span></button>';
  }
  AN.postHTML = function (p, o) {
    o = o || {};
    var a = p.author || {}, sub = [];
    if (a.handle) sub.push(esc(a.handle));
    if (p.communityName) sub.push('社群 · ' + esc(p.communityName));
    if (p.mine && p.vis && p.vis !== 'public') sub.push(svg(IC.lock).replace('<svg', '<svg style="width:12px;height:12px;vertical-align:-1px"') + ' ' + VIS[p.vis]);
    if (p.event) sub.push('活動');
    var meta = [];
    if (p.genLabel) meta.push('<span class="an-gen">' + esc(p.genLabel) + '</span>');
    if (p.basis) meta.push('<span>' + esc(o.full ? p.basis : Array.from(p.basis).slice(0, 46).join('') + (Array.from(p.basis).length > 46 ? '…' : '')) + '</span>');
    return '<article class="an-post' + (a.sys ? ' news' : '') + '" data-post="' + esc(p.id) + '">' +
      '<div class="an-ph"><button type="button" data-a="profile" data-id="' + esc(a.id) + '" aria-label="' + esc(a.name) + ' 的個人頁"' + (a.id ? '' : ' disabled') + '>' + AN.av(a) + '</button>' +
      '<div class="an-pm"><div class="an-who">' + AN.name(a) + '<time datetime="' + new Date(p.at).toISOString() + '" title="' + AN.full(p.at) + '">' + AN.when(p.at) + '</time></div>' +
      (sub.length ? '<div class="an-sub">' + sub.join('<span aria-hidden="true">·</span>') + '</div>' : '') +
      '<div class="an-txt"' + (o.full ? '' : ' data-a="open" data-id="' + esc(p.id) + '" role="link" tabindex="-1"') + '>' + esc(p.text) + '</div>' +
      quoteHTML(p.quote) +
      (meta.length ? '<div class="an-meta">' + meta.join('<span aria-hidden="true">·</span>') + '</div>' : '') +
      '<div class="an-acts">' +
      '<button type="button" class="an-act' + (p.liked ? ' on' : '') + '" data-a="like" data-id="' + esc(p.id) + '" aria-pressed="' + !!p.liked + '" aria-label="讚">' + svg(IC.heart) + '<span>' + (p.likes || '') + '</span></button>' +
      '<button type="button" class="an-act" data-a="open" data-id="' + esc(p.id) + '" aria-label="留言（' + (p.comments || 0) + '）">' + svg(IC.chat) + '<span>' + (p.comments || '') + '</span></button>' +
      '<button type="button" class="an-act" data-a="quote" data-id="' + esc(p.id) + '" aria-label="引用">' + svg(IC.quote) + '</button>' +
      '<button type="button" class="an-act' + (p.faved ? ' on' : '') + '" data-a="fav" data-id="' + esc(p.id) + '" aria-pressed="' + !!p.faved + '" aria-label="收藏">' + svg(IC.star) + '</button>' +
      '<button type="button" class="an-act more" data-a="pmore" data-id="' + esc(p.id) + '" aria-label="更多">' + svg(IC.more) + '</button>' +
      '</div></div></div></article>';
  };
  // 頁面上所有出現過的貼文資料（主欄、側欄、詳細）都放這裡，按讚等動作直接拿
  var POSTS = AN.POSTS = new Map();
  AN.remember = function (list) { (list || []).forEach(function (p) { if (p && p.id) { POSTS.set(p.id, p); if (p.quote && p.quote.id) POSTS.set(p.quote.id, Object.assign(POSTS.get(p.quote.id) || {}, p.quote, { partial: !POSTS.has(p.quote.id) })); } }); };
  AN.listHTML = function (list) { AN.remember(list); return '<div class="an-list">' + list.map(function (p) { return AN.postHTML(p); }).join('') + '</div>'; };

  // 同一則貼文在畫面上的每一份都更新
  function paint(id) {
    var p = POSTS.get(id);
    if (!p) return;
    AN.root.querySelectorAll('[data-post="' + CSS.escape(id) + '"]').forEach(function (el) {
      var l = el.querySelector('[data-a="like"]'), f = el.querySelector('[data-a="fav"]'), c = el.querySelector('[data-a="open"].an-act');
      if (l) { l.classList.toggle('on', !!p.liked); l.setAttribute('aria-pressed', !!p.liked); l.querySelector('span').textContent = p.likes || ''; }
      if (f) { f.classList.toggle('on', !!p.faved); f.setAttribute('aria-pressed', !!p.faved); }
      if (c) { c.querySelector('span').textContent = p.comments || ''; c.setAttribute('aria-label', '留言（' + (p.comments || 0) + '）'); }
    });
  }
  AN.paint = paint;

  function toggle(kind, el) {
    var id = el.getAttribute('data-id'), p = POSTS.get(id);
    if (!p || el.__busy) return;
    var on = kind === 'like' ? !p.liked : !p.faved, prev = { liked: p.liked, faved: p.faved, likes: p.likes, favs: p.favs };
    if (kind === 'like') { p.liked = on; p.likes = Math.max(0, (p.likes || 0) + (on ? 1 : -1)); } else { p.faved = on; p.favs = Math.max(0, (p.favs || 0) + (on ? 1 : -1)); }
    paint(id);
    el.__busy = true;
    AN.api('/api/an/post/' + encodeURIComponent(id) + '/react', { kind: kind, on: on }).then(function (r) {
      Object.assign(p, r); paint(id);
      if (kind === 'fav') AN.toast(on ? '已收藏' : '已取消收藏');
    }).catch(function (e) {
      Object.assign(p, prev); paint(id);
      AN.toast((kind === 'like' ? '按讚沒有成功：' : '收藏沒有成功：') + AN.why(e));
    }).then(function () { el.__busy = false; });
  }
  AN.on('like', function (el) { toggle('like', el); });
  AN.on('fav', function (el) { toggle('fav', el); });

  // ---------- 貼文的「更多」 ----------
  // 同一份動作清單給兩個入口：⋯ 按鈕（抽屜）與右鍵／長按（共用選單 os/context-menu.js）
  function postRows(p) {
    var a = p.author || {}, rows = [];
    if (a.id) rows.push(['profile', '看 ' + a.name + ' 的個人頁', IC.people]);
    if (p.basis || p.genLabel) rows.push(['why', '這則內容怎麼來的', IC.info]);
    if (p.text) rows.push(['copy', '複製文字', IC.quote]);
    if (p.mine) rows.push(['del', '刪除這則貼文', IC.trash, 1]);
    else if (a.id && !a.sys) { rows.push(['mute', '靜音 ' + a.name + '（不再出現在動態）', IC.moon]); rows.push(['block', '封鎖 ' + a.name, IC.lock, 1]); }
    else if (a.sys) rows.push(['mute', '靜音城市新聞', IC.moon]);
    return rows;
  }
  function postOp(op, p) {
    var a = p.author || {};
    if (op === 'profile') AN.openProfile(a.id);
    else if (op === 'why') AN.panel({ title: '這則內容怎麼來的', body: whyHTML(p) });
    else if (op === 'copy') {
      var done = function () { AN.toast('已複製'); }, fail = function () { AN.toast('這個瀏覽器不讓網頁寫入剪貼簿，請長按文字自己選取'); };
      try { navigator.clipboard.writeText(p.text).then(done, fail); } catch (e) { fail(); }
    }
    else if (op === 'del') AN.confirm('刪除這則貼文？', '刪除後別人就看不到了，留言和讚也會一起消失。', '刪除', true).then(function (ok) {
      if (!ok) return;
      AN.api('/api/an/post/' + encodeURIComponent(p.id), undefined, 'DELETE').then(function () {
        POSTS.delete(p.id);
        AN.root.querySelectorAll('[data-post="' + CSS.escape(p.id) + '"]').forEach(function (x) { x.remove(); });
        if (AN.aside.__key === 'post:' + p.id) AN.closeAside();
        AN.toast('已刪除');
      }).catch(function (er) { AN.toast('刪除沒有成功：' + AN.why(er)); });
    });
    else if (op === 'mute' || op === 'block') AN.setBlock(a, op);
  }
  AN.on('pmore', function (el) {
    var p = POSTS.get(el.getAttribute('data-id'));
    if (!p) return;
    var rows = postRows(p);
    var b = AN.panel({ title: '貼文', flush: true, body: '<div class="an-rows">' + rows.map(function (r) { return '<button type="button" class="an-row" data-op="' + r[0] + '"' + (r[3] ? ' style="color:var(--bad)"' : '') + '>' + svg(r[2]) + '<span class="an-rm"><b>' + esc(r[1]) + '</b></span></button>'; }).join('') + '</div>' });
    b.addEventListener('click', function (e) {
      var op = e.target.closest('[data-op]'); if (!op) return;
      AN.closeSheet(true);   // 選單是一次性的：先收起來，再做下一步（不然確認完會回到選單）
      postOp(op.getAttribute('data-op'), p);
    });
  });
  // 右鍵（電腦）與長按（手機、平板）：同一份動作。刪除、封鎖本身會再跳 ANGEL.NET 的確認框，這裡只標紅。
  try {
    import(new URL('context-menu.js', document.baseURI).href).then(function (m) {
      m.registerMenu('.an-post[data-post]', function (node) {
        var p = POSTS.get(node.getAttribute('data-post'));
        if (!p || AN.sheetOpen()) return [];
        return postRows(p).map(function (r) { return { label: r[1], danger: !!r[3], run: function () { postOp(r[0], p); } }; });
      });
      AN.root.setAttribute('data-post-menu', 'ready');
    }).catch(function () { /* 載不到共用選單時，⋯ 按鈕照常可用 */ });
  } catch (e) { /* 同上 */ }
  function whyHTML(p) {
    var a = p.author || {};
    var who = a.id === 'me' ? '這是你自己寫的。' : a.sys ? '這是系統帳號「' + esc(a.name) + '」依照真的發生過的事整理的，沒有用模型自由發揮。' : '這是 AI 角色帳號「' + esc(a.name) + '」的內容，不是真人。';
    return '<p class="an-bio">' + who + '</p>' +
      (p.genLabel ? '<div class="an-card"><b>' + esc(p.genLabel) + '</b>' + (p.basis ? '<p class="an-bio" style="margin-top:6px">' + esc(p.basis) + '</p>' : '') + '</div>' : '') +
      '<p class="an-hint">ANGEL.NET 的角色只會根據他們的作息、彼此的關係、世界頻道和你發的內容來寫；不會編造你們沒有一起做過的事。覺得太多，可以到設定把生成頻率調低或暫停。</p>';
  }

  // ---------- 封鎖／靜音（個人頁也用） ----------
  // 回傳 promise：成功＝true，取消或失敗＝false
  AN.setBlock = function (a, kind) {
    var go = function () {
      return AN.api('/api/an/block', { target: a.id, kind: kind }).then(function () {
        AN.toast(kind === 'none' ? '已解除' : kind === 'mute' ? '已靜音 ' + a.name : '已封鎖 ' + a.name);
        if (AN.reload) AN.reload(true);
        return true;
      }).catch(function (e) { AN.toast('沒有成功：' + AN.why(e)); return false; });
    };
    if (kind === 'block') return AN.confirm('封鎖 ' + a.name + '？', '封鎖後你不會再看到這個帳號的貼文、留言和讚，對方也不會再回應你的貼文，同時會取消追蹤。之後可以在設定裡解除。', '封鎖', true).then(function (ok) { return ok ? go() : false; });
    return go();
  };

  // ---------- 貼文詳細 ----------
  AN.on('open', function (el) {
    var id = el.getAttribute('data-id'), host = el.closest('#anaside, #ansheet'), ta = host && host.querySelector('.an-reply textarea');
    // 已經在這則貼文的詳細裡：按留言就是去寫留言
    if (ta && el.classList.contains('an-act') && host.querySelector('.an-post[data-post="' + CSS.escape(id) + '"]')) { ta.focus(); return; }
    AN.openPost(id);
  });
  AN.openPost = function (id) {
    if (!id) return;
    var box = AN.panel({ title: '貼文', aside: true, key: 'post:' + id, body: AN.skel(2) });
    var replyTo = null, sending = false;
    function load(keep) {
      return AN.api('/api/an/post/' + encodeURIComponent(id)).then(function (p) {
        if (!box.isConnected) return;
        AN.remember([p]);
        var likers = (p.likers || []).filter(function (l) { return l.who && l.who.id; });
        var draft = keep && box.querySelector('textarea') ? box.querySelector('textarea').value : '';
        box.innerHTML = AN.postHTML(p, { full: true }) +
          (likers.length ? '<section><div class="an-sec" style="margin-top:4px"><h2>誰按了讚</h2><small>' + likers.length + '</small></div><div class="an-likers">' +
            likers.map(function (l) { return '<div class="an-liker">' + AN.av(l.who, 28) + '<span>' + AN.name(l.who) + '</span>' + (l.why ? '<small>' + esc(l.why) + '</small>' : '') + '</div>'; }).join('') + '</div></section>' : '') +
          '<section class="an-thread" aria-label="留言"><div class="an-sec" style="margin-top:4px"><h2>留言</h2><small>' + p.thread.length + '</small></div>' +
          (p.thread.length ? p.thread.map(function (c) {
            var rt = c.replyTo && p.thread.find(function (x) { return x.id === c.replyTo; });
            return '<div class="an-c" data-cid="' + esc(c.id) + '"><button type="button" data-a="profile" data-id="' + esc(c.author.id) + '" aria-label="' + esc(c.author.name) + ' 的個人頁">' + AN.av(c.author, 32) + '</button><div class="an-pm">' +
              '<div class="an-who">' + AN.name(c.author) + '<time datetime="' + new Date(c.at).toISOString() + '" title="' + AN.full(c.at) + '">' + AN.when(c.at) + '</time></div>' +
              (rt ? '<div class="an-sub">回覆 ' + esc(rt.author.name) + '</div>' : '') +
              '<div class="an-txt">' + esc(c.text) + '</div>' +
              '<div class="an-meta">' + (c.genLabel ? '<span class="an-gen">' + esc(c.genLabel) + '</span>' : '') + (c.stance === 'disagree' ? '<span>不同意見</span>' : '') +
              (c.mine ? '' : '<button type="button" class="an-link" data-reply="' + esc(c.id) + '" data-name="' + esc(c.author.name) + '">回覆</button>') + '</div></div></div>';
          }).join('') : '<p class="an-hint" style="padding:8px 0 4px">還沒有留言。' + (p.mine && p.vis !== 'private' ? '和你熟的角色看到時可能會回。' : '') + '</p>') + '</section>' +
          '<form class="an-reply" novalidate><textarea rows="1" maxlength="300" placeholder="寫留言…" aria-label="留言"></textarea><button type="submit" class="an-btn sm" disabled>' + svg(IC.send) + '<span>送出</span></button></form>';
        var ta = box.querySelector('textarea'), btn = box.querySelector('.an-reply button');
        ta.value = draft; btn.disabled = !draft.trim();
        ta.addEventListener('input', function () { btn.disabled = !ta.value.trim() || sending; ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; });
        ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } });
        box.querySelector('.an-reply').addEventListener('submit', function (e) { e.preventDefault(); send(); });
        box.querySelectorAll('[data-reply]').forEach(function (b) {
          b.addEventListener('click', function () { replyTo = b.getAttribute('data-reply'); ta.placeholder = '回覆 ' + b.getAttribute('data-name') + '…'; ta.focus(); });
        });
        function send() {
          var text = ta.value.trim();
          if (!text || sending) return;
          sending = true; btn.disabled = true;
          AN.api('/api/an/post/' + encodeURIComponent(id) + '/comment', { text: text, replyTo: replyTo }).then(function (r) {
            ta.value = ''; replyTo = null;
            var q = POSTS.get(id); if (q) { q.comments = (q.comments || 0) + 1; paint(id); }
            if (r && r.help) AN.help(r.help);
            return load(false).then(function () { var last = box.querySelector('.an-c:last-of-type'); if (last) last.scrollIntoView({ block: 'nearest', behavior: AN.reduce() ? 'auto' : 'smooth' }); });
          }).catch(function (e) { AN.toast('留言沒有送出：' + AN.why(e)); btn.disabled = false; }).then(function () { sending = false; });
        }
      }).catch(function (e) {
        if (!box.isConnected) return;
        box.innerHTML = AN.fail(e, 'retry-post');
        var r = box.querySelector('[data-a="retry-post"]');
        if (r) r.addEventListener('click', function (ev) { ev.stopPropagation(); box.innerHTML = AN.skel(2); load(); });
      });
    }
    load();
  };

  // ---------- 發文 ----------
  AN.on('compose', function () { AN.compose({}); });
  AN.on('quote', function (el) { AN.compose({ quote: el.getAttribute('data-id') }); });
  AN.compose = function (o) {
    o = o || {};
    if (!AN.LIVE) { AN.toast('請從餘溫主畫面打開 ANGEL.NET 再發文'); return; }
    var cfg = AN.S.cfg || {}, vis = o.event ? 'public' : cfg.vis || 'public', isEv = !!o.event, q = o.quote ? POSTS.get(o.quote) : null, sending = false;
    var body = AN.panel({ title: o.quote ? '引用貼文' : '發布', key: 'compose', body:
      '<div class="an-seg" role="group" aria-label="類型"' + (o.quote || o.community ? ' hidden' : '') + '><button type="button" data-kind="post" aria-pressed="' + !isEv + '">動態</button><button type="button" data-kind="event" aria-pressed="' + isEv + '">發起活動</button></div>' +
      '<div class="an-field" data-ev' + (isEv ? '' : ' hidden') + '><label for="an-ev-t">活動名稱</label><input id="an-ev-t" maxlength="40" placeholder="例如：週六晚上去天文台看星星" autocomplete="off"></div>' +
      '<div class="an-field"><label for="an-c-t">' + (o.quote ? '你想說的話' : '內容') + '</label><textarea id="an-c-t" maxlength="500" rows="5" data-focus placeholder="' + (isEv ? '時間、地點、想找誰一起……' : '分享一點今天的事') + '"></textarea><span class="an-count" aria-live="polite">0 / 500</span></div>' +
      (o.quote ? '<div data-q>' + (q ? quoteHTML(q.partial ? q : { id: q.id, text: Array.from(q.text || '').slice(0, 120).join(''), author: q.author, at: q.at }) : '<p class="an-hint">引用的貼文</p>') + '</div>' : '') +
      '<div class="an-field"' + (isEv ? ' hidden' : '') + ' data-comm><label for="an-c-c">發到社群</label><select id="an-c-c"><option value="">不發到社群</option></select></div>' +
      '<div class="an-field" data-vis><span>誰看得到</span><div class="an-seg" role="group" aria-label="誰看得到">' + ['public', 'friends', 'private'].map(function (k) { return '<button type="button" data-vis="' + k + '" aria-pressed="' + (vis === k) + '"' + (isEv && k !== 'public' ? ' disabled' : '') + '>' + VIS[k] + '</button>'; }).join('') + '</div>' +
      '<p class="an-hint" data-vh></p></div>' +
      '<div class="an-btns"><button type="button" class="an-btn wide" data-send disabled>發布</button></div>' });
    var ta = body.querySelector('#an-c-t'), cnt = body.querySelector('.an-count'), send = body.querySelector('[data-send]'), evT = body.querySelector('#an-ev-t'), sel = body.querySelector('#an-c-c'), vh = body.querySelector('[data-vh]');
    var dkey = o.quote || o.community ? '' : 'compose';
    if (dkey) ta.value = drafts.get(dkey) || '';
    function hint() {
      vh.textContent = isEv ? '活動一律公開：城市新聞會報導，角色可能留言說要不要參加。' : vis === 'public' ? '角色都看得到，追蹤你、和你熟的角色可能會按讚或留言。' : vis === 'friends' ? '只有和你熟的角色看得到，也只有他們會回應。' : '只有你自己看得到，角色不會看到也不會回應。';
    }
    function upd() {
      var n = Array.from(ta.value).length;
      cnt.textContent = n + ' / 500';
      send.disabled = sending || (!ta.value.trim() && !(isEv && evT.value.trim()));
      send.textContent = sending ? '發布中…' : isEv ? '發起活動' : '發布';
    }
    hint(); upd();
    ta.addEventListener('input', function () { upd(); if (dkey) drafts.set(dkey, ta.value); });
    evT.addEventListener('input', upd);
    body.querySelectorAll('[data-kind]').forEach(function (b) {
      b.addEventListener('click', function () {
        isEv = b.getAttribute('data-kind') === 'event';
        body.querySelectorAll('[data-kind]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        body.querySelector('[data-ev]').hidden = !isEv; body.querySelector('[data-comm]').hidden = isEv;
        if (isEv) vis = 'public';
        body.querySelectorAll('[data-vis]').forEach(function (x) { if (x.tagName === 'BUTTON') { x.disabled = isEv && x.getAttribute('data-vis') !== 'public'; x.setAttribute('aria-pressed', x.getAttribute('data-vis') === vis); } });
        ta.placeholder = isEv ? '時間、地點、想找誰一起……' : '分享一點今天的事';
        hint(); upd();
      });
    });
    body.querySelectorAll('button[data-vis]').forEach(function (b) {
      b.addEventListener('click', function () { vis = b.getAttribute('data-vis'); body.querySelectorAll('button[data-vis]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); hint(); });
    });
    // 社群：只列你加入的
    AN.loadComms().then(function (list) {
      var mine = list.filter(function (c) { return c.joined || c.id === o.community; });
      if (!mine.length) { body.querySelector('[data-comm]').hidden = true; return; }
      sel.innerHTML = '<option value="">不發到社群</option>' + mine.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === o.community ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('');
      if (o.community) sel.disabled = true;
    }).catch(function () { body.querySelector('[data-comm]').hidden = true; });
    if (q && q.partial) AN.api('/api/an/post/' + encodeURIComponent(q.id)).then(function (full) { AN.remember([full]); }).catch(function () { /* 只是預覽 */ });
    send.addEventListener('click', function () {
      var text = ta.value.trim(), title = evT.value.trim();
      if (isEv && !text) text = title;
      if (!text || sending) return;
      sending = true; upd();
      AN.api('/api/an/post', { text: text, vis: vis, quote: o.quote || null, community: isEv ? null : (sel.value || o.community || null), event: isEv, title: title }).then(function (r) {
        if (dkey) drafts.set(dkey, '');
        AN.closeSheet();
        if (o.done) o.done();
        AN.toast(isEv ? '活動已發起，城市新聞會報導' : '已發布');
        if (AN.reload) AN.reload(true);
        if (r && r.help) setTimeout(function () { AN.help(r.help); }, 380);
      }).catch(function (e) {
        sending = false; upd();
        AN.toast('沒有發布成功：' + AN.why(e) + '（內容還在）');
      });
    });
  };

  // ---------- 限時動態 ----------
  AN.storiesHTML = function (list) {
    if (!list || !list.length) return '';
    AN.S.stories = list;
    return '<div class="an-stories" role="list" aria-label="限時動態">' + list.map(function (g, i) {
      return '<button type="button" class="an-story" role="listitem" data-a="story" data-i="' + i + '" aria-label="' + esc(g.who.name) + ' 的限時動態，' + g.items.length + ' 則">' + AN.av(g.who, 56) + '<span>' + esc(g.who.id === 'me' ? '你' : g.who.name) + '</span></button>';
    }).join('') + '</div>';
  };
  AN.on('story', function (el) {
    var list = AN.S.stories || [], gi = +el.getAttribute('data-i') || 0, ii = 0, timer = 0;
    var b = AN.panel({ title: '限時動態', key: 'story', body: '' });
    function show() {
      clearTimeout(timer);
      var g = list[gi]; if (!g || !b.isConnected) { AN.closeSheet(); return; }
      var it = g.items[ii];
      b.innerHTML = '<div class="an-sv"><div class="an-sv-bars" aria-hidden="true">' + g.items.map(function (_, k) { return '<i class="' + (k < ii ? 'done' : k === ii ? 'on' : '') + '"><b></b></i>'; }).join('') + '</div>' +
        '<div class="an-who">' + AN.av(g.who, 32) + AN.name(g.who) + '<time>' + AN.when(it.at) + '</time></div>' +
        '<p class="an-sv-text">' + esc(it.text) + '</p>' +
        '<div class="an-meta">' + (it.genLabel ? '<span class="an-gen">' + esc(it.genLabel) + '</span>' : '') + (it.basis ? '<span>' + esc(it.basis) + '</span>' : '') + '<span>24 小時後消失</span></div>' +
        '<div class="an-sv-nav"><button type="button" class="an-btn ghost" data-sv="-1"' + (gi === 0 && ii === 0 ? ' disabled' : '') + '>上一則</button><button type="button" class="an-btn ghost" data-sv="1">' + (gi === list.length - 1 && ii === g.items.length - 1 ? '看完了' : '下一則') + '</button></div>' +
        (g.who.id && g.who.id !== 'me' ? '<button type="button" class="an-link" data-sv="p">看 ' + esc(g.who.name) + ' 的個人頁</button>' : '') + '</div>';
      if (!AN.reduce()) timer = setTimeout(function () { step(1); }, 5000);
    }
    function step(d) {
      var g = list[gi];
      ii += d;
      if (ii >= g.items.length) { gi++; ii = 0; }
      else if (ii < 0) { gi = Math.max(0, gi - 1); ii = list[gi].items.length - 1; }
      if (gi >= list.length) { AN.closeSheet(); return; }
      show();
    }
    b.addEventListener('click', function (e) {
      var s = e.target.closest('[data-sv]'); if (!s) return;
      var v = s.getAttribute('data-sv');
      if (v === 'p') { clearTimeout(timer); var id = list[gi].who.id; AN.closeSheet(true); AN.openProfile(id); return; }
      step(+v);
    });
    var obs = new MutationObserver(function () { if (!b.isConnected) { clearTimeout(timer); obs.disconnect(); } });
    obs.observe(AN.sheetEl, { childList: true });
    show();
  });

  // ---------- 動態分頁 ----------
  AN.renderFeed = function (el, d, tab) {
    var html = '';
    if (tab === 'feed') html += AN.storiesHTML(d.stories);
    if (!d.feed.length) {
      if (tab === 'follow') html += AN.empty('你還沒有追蹤誰', '追蹤的角色發文會出現在這裡。到「帳號」看看有哪些角色。', '<button type="button" class="an-btn ghost sm" data-a="tab" data-tab="people">看帳號</button>');
      else if (!d.accounts) html += AN.empty('還沒有角色', '在餘溫建立或收藏角色後，他們會在這裡有自己的帳號。', '<button type="button" class="an-btn sm" data-a="compose">先寫第一則</button>');
      else html += AN.empty('還沒有動態', '角色會依照自己的作息、彼此的關係和發生的事發文。也可以先寫第一則，熟的角色會來留言。', '<button type="button" class="an-btn sm" data-a="compose">寫第一則</button>');
    } else html += AN.listHTML(d.feed);
    if (d.more) html += '<button type="button" class="an-btn ghost sm an-more" data-a="more" data-before="' + d.more + '">載入更早的動態</button>';
    el.innerHTML = html;
  };
  AN.on('more', function (btn) {
    var before = btn.getAttribute('data-before'), tab = AN.S.tab;
    btn.disabled = true; btn.textContent = '載入中…';
    AN.api('/api/an/feed?tab=' + (tab === 'follow' ? 'follow' : '') + '&before=' + encodeURIComponent(before)).then(function (r) {
      var list = AN.main.querySelector('.an-list');
      AN.remember(r.posts);
      if (list) list.insertAdjacentHTML('beforeend', r.posts.map(function (p) { return AN.postHTML(p); }).join(''));
      if (r.more) { btn.setAttribute('data-before', r.more); btn.disabled = false; btn.textContent = '載入更早的動態'; }
      else btn.outerHTML = '<p class="an-hint" style="text-align:center;padding:14px 0">沒有更早的了</p>';
    }).catch(function (e) { btn.disabled = false; btn.textContent = '再試一次'; AN.toast('沒有載入：' + AN.why(e)); });
  });
})();
