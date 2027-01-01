/* ANGEL.NET 2 · 動態（an-feed.js）：貼文卡片、按讚／收藏（先變再送，失敗退回）、貼文詳細（留言串、誰按讚與原因）、
 * 發文（動態／活動、可見範圍、社群、引用、草稿自動存）、限時動態。 */
(function () {
  'use strict';
  var AN = window.AN, W = AN.W, esc = AN.esc, svg = AN.svg, IC = AN.IC;
  var VIS = { public: '公開', friends: '熟人', private: '只有自己' };
  var drafts = W.draftStore ? W.draftStore('angel', 500) : { get: function () { return ''; }, set: function () {} };

  const composeDrafts=W.draftStore ? W.draftStore('angel-compose',4096) : drafts;
  const replyDrafts=W.draftStore ? W.draftStore('angel-reply',2048) : drafts;
  const operation = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
  // Reuse the existing per-profile draft. Only expose whether there is one,
  // never its text in the feed or the inbox. Quotes and club drafts stay separate.
  const baseKey = JSON.stringify(['post', '', '']);
  const fab = AN.root.querySelector('.an-fab');
  AN.updateComposerLabel = function (present) {
    if (!fab) return;
    if (present === undefined) {
      if (fab.hasAttribute('data-draft')) return;
      let draft;
      try { draft = JSON.parse(composeDrafts.get(baseKey) || 'null'); } catch (_) { /* legacy */ }
      present = !!(draft?.text || draft?.title || (!draft && drafts.get('compose')));
    }
    if (fab.dataset.draft === String(present)) return;
    fab.dataset.draft = String(present);
    fab.setAttribute('aria-label', present ? '繼續寫動態' : '發布動態');
    fab.setAttribute('aria-description', present ? '有未完成的草稿，點一下繼續編輯' : '在角色社群發布動態');
    const caption = fab.querySelector('span');
    if (caption) caption.textContent = present ? '繼續寫' : '發文';
  };
  function shortCount(n) {
    if (!n) return '';
    if (n < 10000) return n;
    if (n < 100000000) return Math.floor(n / 10000) + '萬';
    return '1億+';
  }
  function roleLink(a) {
    if (!AN.canMessageRole?.(a)) return '';
    return '<button type="button" class="an-direct" data-a="role-chat" aria-label="和' + esc(a.name) +
      '聊天">' + svg(IC.send) + '<span>聊天</span></button>';
  }
  // ---------- 貼文卡片 ----------
  function quoteHTML(q, ro) {   // ro：訪客預覽裡唯讀，不是按鈕
    if (!q) return '';
    if (q.gone) return '<div class="an-quote"><span class="an-hint">原貼文已經不在了</span></div>';
    var tag = ro ? 'div' : 'button';
    return '<' + tag + (ro ? '' : ' type="button"') + ' class="an-quote"' + (ro ? '' : ' data-a="open" data-id="' + esc(q.id) + '"') + ' style="display:block;width:100%">' +
      '<span class="an-who">' + AN.name(q.author) + AN.timeHTML(q.at,true) + '</span>' +
      '<span class="an-txt" style="display:block;margin-top:4px">' + esc(q.text) + '</span></' + tag + '>';
  }
  AN.VIS = VIS;
  var GLOBE = '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.6 3.5 5.4 3.5 8.5s-1.1 5.9-3.5 8.5c-2.4-2.6-3.5-5.4-3.5-8.5s1.1-5.9 3.5-8.5z"/>';
  function visIcon(v) { return v === 'public' ? GLOBE : IC.lock; }
  // 能不能改可見範圍：你自己的動態或引用（活動一律公開）。訪客預覽和「⋯」都用
  AN.canVis = function (p) { return !!(p && p.mine && (p.kind === 'post' || p.kind === 'quote') && !p.event); };
  // o.full：貼文詳細；o.preview：我的空間的訪客預覽（唯讀：沒有讚、留言、收藏、⋯，只留「誰看得到」讓你改自己的貼文）
  AN.postHTML = function (p, o) {
    o = o || {};
    var a = p.author || {}, sub = [], pv = !!o.preview;
    const timeline = !!o.timeline && !pv && !o.full;
    const time = AN.timeHTML(p.at);
    if (a.handle) sub.push(esc(a.handle));
    if (p.communityName) sub.push('社群 · ' + esc(p.communityName));
    if (p.mine && p.vis && p.vis !== 'public') sub.push(svg(IC.lock).replace('<svg', '<svg style="width:12px;height:12px;vertical-align:-1px"') + ' ' + VIS[p.vis]);
    if (p.event) sub.push('活動');
    if (timeline) sub.push(time);
    var meta = [];
    const label = p.genLabel ? '<span class="an-gen">' + esc(p.genLabel) + '</span>' : '';
    if (timeline && label && p.basis) {
      meta.push('<details class="an-source"><summary>' + label + svg(IC.chev) +
        '</summary><p>' + esc(p.basis) + '</p></details>');
    } else {
      if (label) meta.push(label);
      if (p.basis) {
        const basis = Array.from(p.basis);
        meta.push('<span>' + esc(o.full || basis.length <= 46 ? p.basis : basis.slice(0, 46).join('') + '…') + '</span>');
      }
    }
    return '<article class="an-post' + (timeline ? ' an-timeline-post' : '') + (a.sys ? ' news' : '') + (pv ? ' an-pv-post' : '') + '" data-post="' + esc(p.id) + '"' + (o.full ? ' data-full' : '') + (pv ? ' data-pv' : '') + '>' +
      '<div class="an-ph">' + (pv ? '<span class="an-pv-av">' + AN.av(a) + '</span>' : '<button type="button" data-a="profile" data-id="' + esc(a.id) + '" aria-label="' + esc(a.name) + ' 的個人頁"' + (a.id ? '' : ' disabled') + '>' + AN.av(a) + '</button>') +
      (timeline ? roleLink(a) : '') +
      '<div class="an-pm"><div class="an-who">' + AN.name(a) + (timeline ? '' : time) + '</div>' +
      (sub.length ? '<div class="an-sub">' + sub.join('<span aria-hidden="true">·</span>') + '</div>' : '') +
      '<div class="an-txt"' + (o.full || pv ? '' : ' data-a="open" data-id="' + esc(p.id) + '" role="link" tabindex="0"') + '>' + esc(p.text) + '</div>' +
      quoteHTML(p.quote, pv) +
      (meta.length ? '<div class="an-meta">' + meta.join('<span aria-hidden="true">·</span>') + '</div>' : '') +
      (pv ? previewActs(p) :
      '<div class="an-acts">' +
      '<button type="button" class="an-act' + (p.liked ? ' on' : '') + '" data-a="like" data-id="' + esc(p.id) + '" aria-pressed="' + !!p.liked + '" aria-label="讚" aria-description="' + (p.likes || 0) + ' 個讚">' + svg(IC.heart) + '<span>' + shortCount(p.likes) + '</span></button>' +
      '<button type="button" class="an-act" data-a="open" data-id="' + esc(p.id) + '" aria-label="留言（' + (p.comments || 0) + '）">' + svg(IC.chat) + '<span>' + shortCount(p.comments) + '</span></button>' +
      '<button type="button" class="an-act" data-a="quote" data-id="' + esc(p.id) + '" aria-label="引用">' + svg(IC.quote) + '</button>' +
      '<button type="button" class="an-act' + (p.faved ? ' on' : '') + '" data-a="fav" data-id="' + esc(p.id) + '" aria-pressed="' + !!p.faved + '" aria-label="收藏">' + svg(IC.star) + '</button>' +
      '<button type="button" class="an-act more" data-a="pmore" data-id="' + esc(p.id) + '" aria-label="更多">' + svg(IC.more) + '</button>' +
      '</div>') + '</div></div></article>';
  };
  // 訪客預覽的貼文底部：讚和留言只是數字（預覽是唯讀的），你的貼文多一顆「誰看得到」（改的是你自己的貼文）
  function previewActs(p) {
    return '<div class="an-acts an-pv-acts"><span class="an-pv-n">' + (p.likes || 0) + ' 個讚 · ' + (p.comments || 0) + ' 則留言</span>' +
      (AN.canVis(p) ? '<button type="button" class="an-pv-vis" data-a="pvis" data-id="' + esc(p.id) + '">' + svg(visIcon(p.vis)) + '<span>誰看得到：' + VIS[p.vis] + '</span></button>' : '') + '</div>';
  }
  // 頁面上所有出現過的貼文資料（主欄、側欄、詳細）都放這裡，按讚等動作直接拿
  var POSTS = AN.POSTS = new Map();
  var reactions = new Map();
  AN.remember = function (list) {
    (list || []).forEach(function (p) {
      if (!p || !p.id) return;
      const old = POSTS.get(p.id);
      // A refresh can finish between a tap and its response. Keep the optimistic
      // fields for that operation, never replace a full post with a quote preview.
      if (old) for (const kind of ['like','fav']) {
        if (!reactions.has(kind+':'+p.id)) continue;
        const flag=kind==='like'?'liked':'faved';
        p[flag]=old[flag];
        p[kind+'s']=old[kind+'s'];
      }
      POSTS.set(p.id,p);
      if (p.quote?.id && !POSTS.has(p.quote.id)) POSTS.set(p.quote.id,{...p.quote,partial:true});
    });
  };
  AN.listHTML = function (list, opts) {
    AN.remember(list);
    return '<div class="an-list">' + list.map(p => AN.postHTML(p, opts)).join('') + '</div>';
  };
  AN.root.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && !event.isComposing && event.target.matches?.('.an-txt[role="link"]')) {
      event.preventDefault();
      event.target.click();
    }
  });
  function paintCard(el,p) {
    if (!p || el.hasAttribute('data-paused')) return;
    var l = el.querySelector('[data-a="like"]'), f = el.querySelector('[data-a="fav"]'), c = el.querySelector('[data-a="open"].an-act');
    if (l) { l.classList.toggle('on', !!p.liked); l.setAttribute('aria-pressed', !!p.liked); l.querySelector('span').textContent = shortCount(p.likes); l.setAttribute('aria-description', (p.likes || 0) + ' 個讚'); }
    if (f) { f.classList.toggle('on', !!p.faved); f.setAttribute('aria-pressed', !!p.faved); }
    if (c) { c.querySelector('span').textContent = shortCount(p.comments); c.setAttribute('aria-label', '留言（' + (p.comments || 0) + '）'); }
  }
  function paint(id) {
    AN.root.querySelectorAll('[data-post="' + CSS.escape(id) + '"]').forEach(el=>paintCard(el,POSTS.get(id)));
  }
  AN.paint = paint;
  // All copies of a post share one queue per action. A slow like must not
  // overwrite a newer favourite, and rapid toggles settle on the last tap.
  function toggle(kind, el) {
    const id=el.dataset.id, p=POSTS.get(id);
    if(!p || p.partial) return;
    const k=kind+':'+id, flag=kind==='like'?'liked':'faved', count=kind+'s';
    let job=reactions.get(k);
    if (!job) {
      job={on:!!p[flag],n:p[count]||0,target:!!p[flag]};
      reactions.set(k,job);
    }
    job.target=!job.target;
    function show() {
      const row=POSTS.get(id);
      if(!row) return;
      row[flag]=job.target;
      row[count]=Math.max(0,job.n+Number(job.target)-Number(job.on));
      paint(id);
    }
    show();
    if(job.busy) return;
    job.busy=true;
    async function submit() {
      try {
        while (job.target!==job.on) {
          const on=job.target;
          const result=await AN.api('/api/an/post/'+encodeURIComponent(id)+'/react',{kind,on});
          if (!!result[flag]!==on) throw new Error('伺服器沒有確認這次操作');
          job.on=on;
          job.n=Number(result[count])||0;
          show();
        }
        if (kind==='fav') AN.toast(job.on?'已收藏':'已取消收藏');
      } catch(e) {
        job.target=job.on;
        show();
        AN.toast((kind==='like'?'按讚沒有成功：':'收藏沒有成功：')+AN.why(e));
      } finally { reactions.delete(k); }
    }
    submit();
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
    var pin = p.mine && AN.pinRow ? AN.pinRow(p) : null;   // 我的空間（an-space.js）：置頂到我的空間／取消置頂
    if (pin) rows.push(pin);
    if (AN.canVis(p)) rows.push(['vis', '誰看得到：' + VIS[p.vis], visIcon(p.vis)]);   // 改這則的可見範圍（AN.openVis）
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
        if (p.pinned && AN.pinGone) AN.pinGone(p);   // 刪掉的是置頂的：我的空間開著就重畫（會說有一則置頂已經刪除）
        AN.toast('已刪除');
      }).catch(function (er) { AN.toast('刪除尚未確認。' + AN.why(er)); });
    });
    else if (op === 'mute' || op === 'block') AN.setBlock(a, op);
    else if (op === 'pin' && AN.pinPost) AN.pinPost(p);
    else if (op === 'vis') AN.openVis(p);
  }
  AN.on('pvis', function (el) { var p = POSTS.get(el.getAttribute('data-id')); if (p) AN.openVis(p); });

  // ---------- 改一則貼文的可見範圍（POST /api/an/post/:id/vis；只能改你自己的動態或引用，活動一律公開） ----------
  // 規則和角色實際的行為同一套（yw-angel.js 的 allows）：改了之後角色按讚、留言、聊天時帶的近況、訪客預覽都照新的範圍。
  // 改得更不公開時先確認，照實說之前已經看到的 AI 帳號可能已經按讚或留言，那些會留著。
  var VIS_RANK = { public: 2, friends: 1, private: 0 };
  var VIS_DESC = {
    public: '所有角色帳號都看得到；追蹤你、和你熟的角色可能會按讚或留言，聊天時也可能提到。',
    friends: '只有和你互相追蹤的角色看得到，也只有那些角色會按讚、留言或在聊天時提到。',
    private: '只有你自己看得到。角色看不到，不會按讚、留言，聊天時也不會提到。'
  };
  AN.openVis = function (p) {
    if (!AN.canVis(p)) { AN.toast(p && p.event ? '活動一律公開：不想讓人看到，可以刪除這則活動' : '只能改你自己的動態'); return; }
    var orig = p.quote && !p.quote.gone && p.quote.vis ? p.quote.vis : '', sending = false;
    var allowed = function (k) { return !orig || VIS_RANK[k] <= VIS_RANK[orig]; };   // 引用不能比原文更公開（後端 restrict 一樣擋）
    var body = AN.panel({ title: '誰看得到這則貼文', key: 'post-vis', body:
      '<p class="an-hint an-vis-q">「' + esc(Array.from(p.text || '').slice(0, 40).join('') + (Array.from(p.text || '').length > 40 ? '…' : '')) + '」</p>' +
      '<div class="an-rows an-vis-opts" role="radiogroup" aria-label="誰看得到">' + ['public', 'friends', 'private'].map(function (k) {
        var on = p.vis === k, ok = allowed(k);
        return '<button type="button" role="radio" class="an-row an-vis-o" data-v="' + k + '" aria-checked="' + on + '"' + (ok ? '' : ' disabled') + '>' +
          '<span class="an-rm"><b>' + VIS[k] + (on ? '<span class="an-tag">現在</span>' : '') + '</b><small>' + esc(ok ? VIS_DESC[k] : '引用的範圍不能比原文更公開（原文是「' + VIS[orig] + '」）。') + '</small></span>' +
          '<i class="an-vis-dot" aria-hidden="true"></i></button>';
      }).join('') + '</div>' +
      '<p class="an-hint">改了之後，角色按讚、留言、聊天時提到你的貼文、我的空間的訪客預覽，都照新的範圍。' + (p.likes || p.comments ? '現在有 ' + (p.likes || 0) + ' 個讚、' + (p.comments || 0) + ' 則留言。' : '') + '</p>' +
      '<p class="an-sp-err" data-err role="alert" hidden></p>' });
    var err = body.querySelector('[data-err]');
    body.querySelector('.an-vis-opts').addEventListener('click', function (e) {
      var b = e.target.closest('[data-v]');
      if (!b || b.disabled || sending) return;
      var k = b.getAttribute('data-v');
      if (k === p.vis) { AN.closeSheet(); return; }
      var narrower = VIS_RANK[k] < VIS_RANK[p.vis];
      var ask = narrower ? AN.confirm('改成「' + VIS[k] + '」？',
        (k === 'private' ? '改了之後，角色不會再看到這則：不會再按讚、留言，聊天時也不會提到。' : '改了之後，只有和你互相追蹤的角色看得到這則；沒有互相追蹤的角色不會再按讚、留言，聊天時也不會提到。') +
        '之前已經看到的 AI 帳號可能已經回應了' + (p.likes || p.comments ? '：現在的 ' + (p.likes || 0) + ' 個讚、' + (p.comments || 0) + ' 則留言會留著' : '，那些回應會留著') + '（不想留，可以刪除這則貼文）。', '改成「' + VIS[k] + '」') : Promise.resolve(true);
      ask.then(function (ok) {
        if (!ok || !body.isConnected) return;
        sending = true; err.hidden = true;
        body.querySelectorAll('[data-v]').forEach(function (x) { x.setAttribute('aria-busy', x === b ? 'true' : 'false'); });
        AN.api('/api/an/post/' + encodeURIComponent(p.id) + '/vis', { vis: k }).then(function (r) {
          sending = false;
          var row = POSTS.get(p.id) || p;
          row.vis = p.vis = r.vis;
          AN.root.querySelectorAll('[data-post="' + CSS.escape(p.id) + '"]:not([data-pv])').forEach(function (el) { el.outerHTML = AN.postHTML(row, { full: el.hasAttribute('data-full'), timeline: el.classList.contains('an-timeline-post') }); });
          if (body.isConnected) AN.closeSheet();
          AN.toast('已改成「' + VIS[r.vis] + '」' + (r.vis === 'public' && r.was !== 'public' ? '：追蹤你、和你熟的角色可能會來按讚或留言' : '') + (r.quotedBy ? '；另外 ' + r.quotedBy + ' 則引用它的貼文會顯示看不到原文' : ''));
          if (AN.visChanged) AN.visChanged(row);   // 我的空間（訪客預覽）開著：重讀
        }).catch(function (e2) {
          sending = false;
          body.querySelectorAll('[data-v]').forEach(function (x) { x.removeAttribute('aria-busy'); });
          const status='變更尚未確認。'+AN.why(e2);
          if (!body.isConnected) { AN.toast(status); return; }
          err.textContent = status; err.hidden = false;
        });
      });
    });
  };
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
    (window.WOS?.contextMenus?.() || import(new URL('context-menu.js', document.baseURI).href)).then(function (m) {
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
      '<p class="an-hint">ANGEL.NET 的角色只會根據他們的作息、彼此的關係和你發的內容來寫；不會編造你們沒有一起做過的事。覺得太多，可以到設定把生成頻率調低或暫停。</p>';
  }

  // ---------- 封鎖／靜音（個人頁也用） ----------
  // 回傳 promise：成功＝true，取消或失敗＝false
  AN.setBlock = function (a, kind) {
    var go = function () {
      return AN.api('/api/an/block', { target: a.id, kind: kind }).then(function () {
        AN.toast(kind === 'none' ? '已解除' : kind === 'mute' ? '已靜音 ' + a.name : '已封鎖 ' + a.name);
        if (AN.reload) AN.reload(true);
        return true;
      }).catch(function (e) { AN.toast('變更尚未確認。' + AN.why(e)); return false; });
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
  AN.openPost = function (id, firstPost) {
    if (!id) return;
    var box = AN.panel({ title: '貼文', aside: true, key: 'post:' + id, body: AN.skel(2) });
    let initial={};
    try { initial=JSON.parse(replyDrafts.get(id)) || {}; } catch {}
    let replyTo=initial.replyTo || null, sending=false, request=initial.operationId || '', revision=0;
    const path='/api/an/post/'+encodeURIComponent(id);
    let busy=false, replyName='';
    const canRead=()=>W.isCurrentProfile?.()!==false;
    function turn(dir,cursor,label) {
      if (!cursor) return '';
      return '<button type="button" class="an-btn ghost sm an-more" data-thread="'+dir+
        '" data-cursor="'+esc(cursor)+'">'+label+'</button>';
    }
    function load(dir='recent',cursor,paging=false) {
      const current=++revision, requested=replyTo;
      const args=new URLSearchParams({thread:dir});
      if (cursor) args.set('cursor',cursor);
      if (requested) args.set('reply',requested);
      busy=true;
      box.setAttribute('aria-busy','true');
      box.querySelectorAll('[data-thread],[data-reply]').forEach(b=>{b.disabled=true;});
      // A one-use receipt supplies the authorized first read. Refreshes
      // after a reply or an explicit retry still ask for current content.
      const selected=current===1 && firstPost?.id===id && Array.isArray(firstPost.thread) ? firstPost : null;
      firstPost=null;
      return (selected ? Promise.resolve(selected) : AN.api(path+'?'+args)).then(function (p) {
        if (current!==revision || !box.isConnected) return;
        if (!canRead()) { box.replaceChildren(); return; }
        if (p?.id!==id || !Array.isArray(p.thread)) throw Error('留言尚未載入，請再試一次。');
        const {thread,threadPage:page,likers:people,...card}=p;
        // Keep only the post itself in the feed cache. Comment bodies
        // and the off-page reply author belong to the open panel.
        AN.remember([card]);
        var likers = (people || []).filter(function (l) { return l.who && l.who.id; });
        const byId=new Map(thread.map(c=>[c.id,c]));
        const editor=box.querySelector('.an-reply');
        const html=AN.postHTML(card, { full: true }) +
          (likers.length ? '<section><div class="an-sec" style="margin-top:4px"><h2>誰按了讚</h2><small>' + likers.length + '</small></div><div class="an-likers">' +
            likers.map(function (l) { return '<div class="an-liker">' + AN.av(l.who, 28) + '<span>' + AN.name(l.who) + '</span>' + (l.why ? '<small>' + esc(l.why) + '</small>' : '') + '</div>'; }).join('') + '</div></section>' : '') +
          '<section class="an-thread" aria-label="留言" tabindex="-1"><div class="an-sec" style="margin-top:4px"><h2>留言</h2><small>' +
          p.comments + '</small>' + (page?.newer ? '<button class="an-link" type="button" data-thread="recent">回到最新</button>' : '') + '</div>' +
          turn('older',page?.older,'查看較早留言') +
          (thread.length ? thread.map(function (c) {
            var rt = c.replyTo && (c.replyName || byId.get(c.replyTo)?.author.name);
            return '<div class="an-c" data-cid="' + esc(c.id) + '"><button type="button" data-a="profile" data-id="' + esc(c.author.id) + '" aria-label="' + esc(c.author.name) + ' 的個人頁">' + AN.av(c.author, 32) + '</button><div class="an-pm">' +
              '<div class="an-who">' + AN.name(c.author) + AN.timeHTML(c.at) + '</div>' +
              (rt ? '<div class="an-sub">回覆 ' + esc(rt) + '</div>' : '') +
              '<div class="an-txt">' + esc(c.text) + '</div>' +
              '<div class="an-meta">' + (c.genLabel ? '<span class="an-gen">' + esc(c.genLabel) + '</span>' : '') + (c.stance === 'disagree' ? '<span>不同意見</span>' : '') +
              (c.mine ? '' : '<button type="button" class="an-link" data-reply="' + esc(c.id) + '" data-name="' + esc(c.author.name) + '">回覆</button>') + '</div></div></div>';
          }).join('') : '<p class="an-hint" style="padding:8px 0 4px">還沒有留言。' + (p.mine && p.vis !== 'private' ? '和你熟的角色看到時可能會回。' : '') + '</p>') +
          turn('newer',page?.newer,'查看較新留言') + '</section>';
        // Keep the actual editor mounted across a refresh. Replacing an
        // active textarea loses its IME composition, selection and next draft.
        if (editor) {
          while (editor.previousSibling) editor.previousSibling.remove();
          editor.insertAdjacentHTML('beforebegin',html);
        } else box.innerHTML=html+
          '<form class="an-reply" novalidate><textarea rows="1" maxlength="600" placeholder="寫留言…" aria-label="留言"></textarea><button type="submit" class="an-btn sm" disabled>' + svg(IC.send) + '<span>送出</span></button>' +
          '<div class="an-reply-meta"><small aria-live="polite" hidden></small></div></form>';
        const form=box.querySelector('.an-reply'), ta=form.querySelector('textarea'), btn=form.querySelector('[type=submit]');
        const meta=form.querySelector('.an-reply-meta'), counter=meta.querySelector('small');
        if (!editor) ta.value=String(initial.text||'').slice(0,600);
        function updateReply() {
          const n=Array.from(ta.value).length;
          btn.disabled = n>300 || !ta.value.trim() || sending;
          ta.setAttribute('aria-invalid',String(n>300));
          counter.hidden=n<260;
          counter.classList.toggle('over', n>300);
          counter.textContent=n>300 ? '超過 '+(n-300)+' 字' : n>=260 ? n+' / 300' : '';
        }
        function target(name) {
          replyName=replyTo ? name : '';
          meta.querySelector('button')?.remove();
          ta.placeholder=replyTo ? '回覆 '+name+'…' : '寫留言…';
          if (!replyTo) return;
          const cancel=document.createElement('button');
          cancel.type='button';
          cancel.setAttribute('aria-label','取消回覆 '+name);
          cancel.innerHTML='<span>回覆 '+esc(name)+'</span>'+svg(IC.close);
          cancel.addEventListener('click',()=>{
            replyTo=null;
            target();
            saveReply(true);
            ta.focus();
          });
          meta.prepend(cancel);
        }
        updateReply();
        paint(id);
        function saveReply(edit) {
          if (edit) request='';
          initial=ta.value ? {text:ta.value,replyTo,operationId:request} : {};
          const snap=ta.value ? JSON.stringify(initial) : '';
          replyDrafts.set(id,snap);
          return snap;
        }
        if (replyTo && replyTo===requested) {
          const name=byId.get(replyTo)?.author.name || page?.target;
          if (name) replyName=name;
          else if (selected && page?.older) {
            // A one-use visit receipt knows nothing about the local
            // draft. Never request its source again for a display name.
            replyName='先前的留言';
          } else {
            replyTo=null;
            saveReply(true);
            AN.toast('原留言已不存在，請重新選擇回覆對象。');
          }
        }
        target(replyName);
        if (paging && document.activeElement!==ta) {
          const section=box.querySelector('.an-thread');
          section.focus({preventScroll:true});
          // Only scroll this panel. The sticky composer covers the
          // bottom of its scrollport and can span several lines.
          const region=section.getBoundingClientRect();
          box.scrollTop+=dir==='newer' ? region.top-box.getBoundingClientRect().top-4 :
            region.bottom-form.getBoundingClientRect().top+8;
        }
        if (!editor) ta.addEventListener('input', function () {
          saveReply(true);
          updateReply();
          ta.style.height = 'auto';
          ta.style.height = Math.min(120, ta.scrollHeight + 2) + 'px';
        });
        if (!editor) ta.addEventListener('keydown', function (e) { if (!e.isComposing && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } });
        if (!editor) box.querySelector('.an-reply').addEventListener('submit', function (e) { e.preventDefault(); send(); });
        box.querySelectorAll('[data-thread]').forEach(b=>{
          b.onclick=()=>{
            if (busy || sending || !canRead()) return;
            load(b.dataset.thread,b.dataset.cursor,true);
          };
        });
        box.querySelectorAll('[data-reply]').forEach(function (b) {
          b.addEventListener('click', function () { replyTo = b.getAttribute('data-reply'); saveReply(true); target(b.getAttribute('data-name')); ta.focus(); });
        });
        function send() {
          var text = ta.value.trim();
          if (!canRead() || !text || sending || Array.from(ta.value).length>300) return;
          const issued=revision;
          sending = true; btn.disabled = true;
          request ||= operation();
          const snapshot=saveReply(false);
          replyDrafts.flush?.();
          AN.api('/api/an/post/' + encodeURIComponent(id) + '/comment', { text, replyTo, operationId:request }).then(function (r) {
            if (!canRead()) return;
            const same=replyDrafts.get(id)===snapshot;
            if (same) {
              replyDrafts.set(id,''); replyDrafts.flush?.(); initial={};
              ta.value=''; request=''; replyTo=null;
              ta.style.height=''; target(); updateReply();
            }
            const q=POSTS.get(id);
            if (q && Number.isSafeInteger(r?.comments)) { q.comments=r.comments; paint(id); }
            if (r && r.help) AN.help(r.help);
            if (!box.isConnected || issued!==revision) return;
            return load().then(function () {
              if (!same || !box.isConnected || ta.value) return;
              if (box.querySelector('.an-c')) box.scrollTo({top:box.scrollHeight,behavior:AN.reduce()?'auto':'smooth'});
            });
          }).catch(function (e) { AN.toast('留言尚未確認。'+AN.why(e)); })
            .finally(function () { sending=false; if (ta.isConnected) updateReply(); });
        }
      }).catch(function (e) {
        if (!box.isConnected || current!==revision) return;
        if (!canRead()) { box.replaceChildren(); return; }
        const editor=box.querySelector('.an-reply');
        const denied=e.status===403 || e.status===404;
        const failed=AN.fail(e,'retry-post')+(e.kind==='offline' ?
          '<button type="button" class="an-btn ghost an-more" data-a="retry-post">重試</button>' : '');
        if (editor && !denied) {
          while (editor.previousSibling) editor.previousSibling.remove();
          editor.insertAdjacentHTML('beforebegin',failed);
        } else box.innerHTML=failed;
        const retry=box.querySelector('[data-a="retry-post"]');
        if (retry) retry.onclick=ev=>{
          ev.stopPropagation();
          if (busy || !canRead()) return;
          retry.disabled=true;
          if (denied || e.status===409 || e.status===400) load();
          else load(dir,cursor,paging);
        };
      }).finally(()=>{
        if (current!==revision) return;
        busy=false;
        box.removeAttribute('aria-busy');
        // A newer sheet can park this panel while the read is in flight.
        if (!box.isConnected) box.resumeProfile=()=>{box.resumeProfile=null; if(canRead())load();};
      });
    }
    load();
  };

  // ---------- 發文 ----------
  AN.on('compose', function () { AN.compose({}); });
  AN.on('quote', function (el) { AN.compose({ quote: el.getAttribute('data-id') }); });
  AN.compose = function (o) {
    o = o || {};
    if (!AN.LIVE) { AN.toast('請從餘溫的「聊天」打開 ANGEL.NET 再發文'); return; }
    // 別的 App 帶來的文字（o.text，2026-12-18 起兔兔跳跳的「分享」，經 an-main.js 的 an:compose）：先填好、用自己的草稿格，不蓋掉原本寫到一半的草稿
    const preset=typeof o.text==='string' ? Array.from(o.text).slice(0,500).join('') : '';
    const dkey=JSON.stringify([o.event?'event':'post',o.quote||'',o.community||''].concat(preset?['share']:[]));
    const legacy=!preset && !o.quote && !o.community && !o.event;
    let restored;
    try { restored=preset ? {} : JSON.parse(composeDrafts.get(dkey)) || {}; } catch { restored={}; }
    const cfg=AN.S.cfg || {}, q=o.quote ? POSTS.get(o.quote) : null;
    let postVis=Object.hasOwn(VIS,restored.vis) ? restored.vis : cfg.vis || 'public';
    const protectedQuote = k => q?.vis==='private' ? k!=='private' : q?.vis==='friends' && k==='public';
    if (protectedQuote(postVis)) postVis=q.vis;
    let isEv=!!o.event || (!o.quote && !o.community && restored.event===true);
    let vis=isEv?'public':postVis, sending=false;
    let community=o.community || String(restored.community||'');
    let operationId=restored.operationId||'', pendingCommunity=!!community;
    var body = AN.panel({ title: o.quote ? '引用貼文' : '發布', key: 'compose', body:
      '<div class="an-seg" role="group" aria-label="類型"' + (o.quote || o.community ? ' hidden' : '') + '><button type="button" data-kind="post" aria-pressed="' + !isEv + '">動態</button><button type="button" data-kind="event" aria-pressed="' + isEv + '">發起活動</button></div>' +
      '<div class="an-field" data-ev' + (isEv ? '' : ' hidden') + '><label for="an-ev-t">活動名稱</label><input id="an-ev-t" maxlength="40" placeholder="例如：週六晚上去天文台看星星" autocomplete="off"></div>' +
      '<div class="an-field"><div class="an-fields-top"><label for="an-c-t">' + (o.quote ? '你想說的話' : '內容') + '</label><small data-resume hidden>已恢復草稿</small><span class="an-count" id="an-c-count" aria-live="polite">0 / 500</span></div>' +
      '<textarea id="an-c-t" aria-describedby="an-c-count" maxlength="1000" rows="5" data-focus placeholder="' + (isEv ? '時間、地點、想找誰一起……' : '分享一點今天的事') + '"></textarea></div>' +
      (o.quote ? '<div data-q>' + (q ? quoteHTML(q.partial ? q : { id: q.id, text: Array.from(q.text || '').slice(0, 120).join(''), author: q.author, at: q.at }) : '<p class="an-hint">引用的貼文</p>') + '</div>' : '') +
      '<div class="an-field"' + (isEv ? ' hidden' : '') + ' data-comm><label for="an-c-c">發到社群</label><select id="an-c-c"><option value="">不發到社群</option></select></div>' +
      '<div class="an-field" data-vis><span>誰看得到</span><div class="an-seg" role="group" aria-label="誰看得到">' + ['public', 'friends', 'private'].map(function (k) { return '<button type="button" data-vis="' + k + '" aria-pressed="' + (vis === k) + '"' + ((isEv && k !== 'public') || protectedQuote(k) ? ' disabled' : '') + '>' + VIS[k] + '</button>'; }).join('') + '</div>' +
      '<p class="an-hint" data-vh></p></div>' +
      '<div class="an-btns"><button type="button" class="an-btn wide" data-send disabled>發布</button></div>' });
    var ta = body.querySelector('#an-c-t'), cnt = body.querySelector('.an-count'), send = body.querySelector('[data-send]'), evT = body.querySelector('#an-ev-t'), sel = body.querySelector('#an-c-c'), vh = body.querySelector('[data-vh]');
    // HTML maxlength counts UTF-16 units, while ANGEL counts code points.
    // Keep room for 500 astral symbols and let authors edit an overlong paste.
    ta.value=String(preset || (restored.text ?? (legacy?drafts.get('compose'):''))).slice(0,1000);
    evT.value=String(restored.title||'').slice(0,40);
    const resume=body.querySelector('[data-resume]');
    resume.hidden=!!preset || !(ta.value || evT.value);
    function saveDraft(edit) {
      if (edit) { operationId=''; resume.hidden=true; }
      const value=(ta.value || evT.value) ? JSON.stringify({text:ta.value,title:evT.value,
        community,event:isEv,vis:postVis,operationId}) : '';
      composeDrafts.set(dkey,value);
      if (legacy) AN.updateComposerLabel(!!value);
      if(legacy && !value) drafts.set('compose','');
      return value;
    }
    function hint() {
      vh.textContent = (q && q.vis && q.vis!=='public' ? '引用範圍不能超過原文。' : '') + (isEv ? '活動一律公開：城市新聞會報導，角色可能留言說要不要參加。' : vis === 'public' ? '角色都看得到，追蹤你、和你熟的角色可能會按讚或留言。' : vis === 'friends' ? '只有互相追蹤的角色能看到，熟悉的角色可能會回應。' : '只有你自己看得到，角色不會看到也不會回應。');
    }
    function upd() {
      var n = Array.from(ta.value).length;
      cnt.textContent = n > 500 ? '超過 ' + (n - 500) + ' 字' : n + ' / 500';
      cnt.classList.toggle('over', n > 500);
      ta.setAttribute('aria-invalid', String(n > 500));
      send.disabled = n > 500 || sending || (!isEv && pendingCommunity) || (!ta.value.trim() && !(isEv && evT.value.trim()));
      send.textContent = sending ? '發布中…' : isEv ? '發起活動' : '發布';
    }
    hint(); upd();
    for (const el of [ta,evT]) el.addEventListener('input',()=>{ upd(); saveDraft(true); });
    sel.addEventListener('change',()=>{community=sel.value;pendingCommunity=false;saveDraft(true);upd();});
    body.querySelectorAll('[data-kind]').forEach(function (b) {
      b.addEventListener('click', function () {
        isEv = b.getAttribute('data-kind') === 'event';
        body.querySelectorAll('[data-kind]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        body.querySelector('[data-ev]').hidden = !isEv; body.querySelector('[data-comm]').hidden = isEv;
        vis = isEv ? 'public' : postVis;
        saveDraft(true);
        body.querySelectorAll('[data-vis]').forEach(function (x) { if (x.tagName === 'BUTTON') { x.disabled = isEv && x.getAttribute('data-vis') !== 'public'; x.setAttribute('aria-pressed', x.getAttribute('data-vis') === vis); } });
        ta.placeholder = isEv ? '時間、地點、想找誰一起……' : '分享一點今天的事';
        hint(); upd();
      });
    });
    body.querySelectorAll('button[data-vis]').forEach(function (b) {
      b.addEventListener('click', function () { vis = postVis = b.getAttribute('data-vis'); saveDraft(true); body.querySelectorAll('button[data-vis]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); hint(); });
    });
    // 社群：只列你加入的
    // Never silently publish a restored community draft to the general feed.
    function missingGroup() {
      if (!community) { body.querySelector('[data-comm]').hidden=true; return; }
      sel.innerHTML='<option disabled selected>無法確認原社群，請重新選擇</option>'+
        (o.community?'':'<option value="">不發到社群</option>');
      pendingCommunity=true;
      upd();
    }
    AN.loadComms().then(function (list) {
      const mine=list.filter(c=>c.joined);
      if(!mine.length) return missingGroup();
      if(community && !mine.some(c=>c.id===community)) missingGroup();
      else { sel.innerHTML='<option value="">不發到社群</option>'; pendingCommunity=false; }
      for (const c of mine) sel.append(new Option(c.name,c.id,false,c.id===community));
      if(o.community) sel.disabled=true;
      upd();
    }).catch(missingGroup);
    if (q && q.partial) AN.api('/api/an/post/' + encodeURIComponent(q.id)+'?thread=summary').then(function (full) { AN.remember([full]); }).catch(function () { /* 只是預覽 */ });
    send.addEventListener('click', function () {
      var text = ta.value.trim(), title = evT.value.trim();
      if (isEv && !text) text = title;
      if (!text || sending || Array.from(ta.value).length > 500 || (!isEv && pendingCommunity)) return;
      sending = true; upd();
      const eventAtSend=isEv;
      operationId ||= operation();
      const snapshot=saveDraft(false);
      composeDrafts.flush?.();
      AN.api('/api/an/post', { text: text, vis: vis, quote: o.quote || null, community: isEv ? null : (community || null), event: isEv, title: title, operationId }).then(function (r) {
        sending=false;
        if(composeDrafts.get(dkey)===snapshot) {
          composeDrafts.set(dkey,'');
          composeDrafts.flush?.();
          if(legacy) { drafts.set('compose',''); drafts.flush?.(); AN.updateComposerLabel(false); }
          if(body.isConnected) AN.closeSheet();
        } else upd();
        if (o.done) o.done();
        AN.toast(eventAtSend ? '活動已發起，城市新聞會報導' : '已發布');
        if (AN.reload) AN.reload(true);
        if (r && r.help) setTimeout(function () { AN.help(r.help); }, 380);
      }).catch(function (e) {
        sending = false; upd();
        AN.toast('發布尚未確認。' + AN.why(e) + '（內容還在）');
      });
    });
  };

  // ---------- 限時動態 ----------
  AN.storiesHTML = function (list) {
    AN.S.stories = list || [];
    if (!list || !list.length) return '';
    return '<div class="an-stories" role="group" aria-label="限時動態">' + list.map(function (g, i) {
      return '<button type="button" class="an-story" data-a="story" data-i="' + i + '" aria-label="' + esc(g.who.name) + ' 的限時動態，' + g.items.length + ' 則">' + AN.av(g.who, 48) + '<span class="an-story-name">' + esc(g.who.id === 'me' ? '你' : g.who.name) + '</span>' +
        (list.length === 1 ? '<small>限時動態 · ' + g.items.length + ' 則</small>' + svg(IC.chev) : '') + '</button>';
    }).join('') + '</div>';
  };
  AN.on('story', function (el) {
    var list = AN.S.stories || [], gi = +el.getAttribute('data-i') || 0, ii = 0, timer = 0;
    var b = AN.panel({ title: '限時動態', key: 'story', body: '' });
    let start=0, remain=5000, current=null;
    const events=['visibilitychange','wos:shown','wos:hidden','wos:covered','wos:uncovered'];
    function pause() {
      if (timer) {
        clearTimeout(timer); timer=0;
        remain=Math.max(0,remain-(performance.now()-start));
      }
    }
    function exit() {
      pause(); obs.disconnect();
      events.forEach(type=>document.removeEventListener(type,schedule));
      window.removeEventListener('pagehide',exit);
    }
    function schedule(ev) {
      pause();
      if (!b.isConnected || !AN.sheetOpen()) return exit();
      if (document.hidden || document.documentElement.matches('.wos-parked,.wos-covered') || ['wos:hidden','wos:covered'].includes(ev?.type)) return;
      const expires=current?.expires ? current.expires-Date.now() : Infinity;
      if (expires<=0) return step(1);
      const delay=Math.min(AN.reduce()?Infinity:remain,expires);
      if (Number.isFinite(delay)) {
        start=performance.now();
        timer=setTimeout(()=>{timer=0; if (AN.sheetOpen() && b.isConnected) step(1);},Math.min(delay,2147483647));
      }
    }
    function show() {
      clearTimeout(timer);
      if (!b.isConnected || !AN.sheetOpen()) return exit();
      while (gi<list.length) {
        const it=list[gi].items[ii];
        if (it && (!it.expires || it.expires>Date.now())) break;
        if (++ii>=list[gi].items.length) {gi++; ii=0;}
      }
      const g=list[gi];
      if (!g) { exit(); AN.closeSheet(); return; }
      const it=current=g.items[ii];
      remain=5000; timer=0;
      b.innerHTML = '<div class="an-sv"><div class="an-sv-bars" aria-hidden="true">' + g.items.map(function (_, k) { return '<i class="' + (k < ii ? 'done' : k === ii ? 'on' : '') + '"><b></b></i>'; }).join('') + '</div>' +
        '<div class="an-who">' + AN.av(g.who, 32) + AN.name(g.who) + '<time>' + AN.when(it.at) + '</time></div>' +
        '<p class="an-sv-text">' + esc(it.text) + '</p>' +
        '<div class="an-meta">' + (it.genLabel ? '<span class="an-gen">' + esc(it.genLabel) + '</span>' : '') + (it.basis ? '<span>' + esc(it.basis) + '</span>' : '') + '<span>24 小時後消失</span></div>' +
        '<div class="an-sv-nav"><button type="button" class="an-btn ghost" data-sv="-1"' + (gi === 0 && ii === 0 ? ' disabled' : '') + '>上一則</button><button type="button" class="an-btn ghost" data-sv="1">' + (gi === list.length - 1 && ii === g.items.length - 1 ? '看完了' : '下一則') + '</button></div>' +
        (g.who.id && g.who.id !== 'me' ? '<button type="button" class="an-link" data-sv="p">看 ' + esc(g.who.name) + ' 的個人頁</button>' : '') + '</div>';
      schedule();
    }
    function step(d) {
      var g = list[gi];
      ii += d;
      if (ii >= g.items.length) { gi++; ii = 0; }
      else if (ii < 0) { gi = Math.max(0, gi - 1); ii = list[gi].items.length - 1; }
      if (gi >= list.length) { exit(); AN.closeSheet(); return; }
      show();
    }
    b.addEventListener('click', function (e) {
      var s = e.target.closest('[data-sv]'); if (!s) return;
      var v = s.getAttribute('data-sv');
      if (v === 'p') { exit(); var id = list[gi].who.id; AN.closeSheet(true); AN.openProfile(id); return; }
      step(+v);
    });
    const obs = new MutationObserver(function () { if (!b.isConnected) exit(); });
    events.forEach(type=>document.addEventListener(type,schedule));
    window.addEventListener('pagehide',exit);
    obs.observe(AN.sheetEl, { childList: true });
    show();
  });

  // Keep the row and its measured height. Remove the expensive contents of
  // off-screen cards only, and rehydrate from the same in-memory post on entry.
  let observer, activeList;
  const seenRows = new WeakSet(), openSources = new WeakSet();
  function wake(row) {
    if (!row.hasAttribute('data-paused')) return;
    const p=POSTS.get(row.dataset.post);
    if(!p) return;
    const template=document.createElement('template');
    template.innerHTML=AN.postHTML(p, { timeline: true });
    row.replaceChildren(...template.content.firstElementChild.childNodes);
    if(openSources.has(row)) {
      const source=row.querySelector('.an-source');
      if(source) source.open=true;
      openSources.delete(row);
    }
    row.style.removeProperty('height');
    row.removeAttribute('data-paused');
    row.removeAttribute('aria-label');
    row.removeAttribute('tabindex');
    row.classList.add('an-awake');
  }
  AN.main.addEventListener('focusin',e=>{
    const row=e.target.closest?.('[data-paused]');
    if(row) wake(row);
  });
  AN.stopFeed=function(){
    observer?.disconnect();
    observer=null;
    activeList=null;
  };
  AN.watchFeed=function(reset){
    if (reset) AN.stopFeed();
    const list=AN.main.querySelector(':scope > .an-list');
    if (!list || !['feed','follow'].includes(AN.S.tab)) return;
    if(reset) list.querySelectorAll('.an-post:not([data-paused])').forEach(row=>paintCard(row,POSTS.get(row.dataset.post)));
    if (!window.IntersectionObserver || list.childElementCount<25) return;
    if(!observer) {
      activeList=list;
      observer=new IntersectionObserver(entries=>{
        for(const entry of entries) {
          const row=entry.target;
          if(row.parentElement!==activeList || !row.isConnected || !entry.boundingClientRect.height) continue;
          if(entry.isIntersecting) { wake(row); continue; }
          if(row.hasAttribute('data-paused') || row.contains(document.activeElement) || !POSTS.has(row.dataset.post)) continue;
          if (row.querySelector('.an-source[open]')) openSources.add(row);
          row.style.height=entry.boundingClientRect.height+'px';
          row.tabIndex=0;
          row.setAttribute('aria-label','查看 '+(POSTS.get(row.dataset.post).author?.name||'')+' 的貼文');
          row.setAttribute('data-paused','');
          row.replaceChildren();
        }
      },{root:AN.main,rootMargin:'1000px 0px'});
    }
    for(const row of list.children) {
      if(!reset && seenRows.has(row)) continue;
      seenRows.add(row);
      observer.observe(row);
    }
  };
  AN.pruneFeed=function(fragments){
    if(POSTS.size<160) return;
    const live=new Set();
    for(const root of [AN.root,...fragments]) {
      root.querySelectorAll('[data-post]').forEach(row=>live.add(row.dataset.post));
    }
    for(const id of POSTS.keys()) {
      if (POSTS.size<=120) break;
      if(!live.has(id) && !reactions.has('like:'+id) && !reactions.has('fav:'+id)) POSTS.delete(id);
    }
  };

  // ---------- 動態分頁 ----------
  AN.renderFeed = function (el, d, tab) {
    var html = '';
    if (tab === 'feed') html += AN.storiesHTML(d.stories);
    if (!d.feed.length) {
      const people = '<button type="button" class="an-btn ghost sm" data-a="tab" data-tab="people">查看角色帳號</button>';
      if (tab === 'follow') html += AN.empty('暫時沒有新動態', '你追蹤的角色發文後，會出現在這裡。', people);
      else if (!d.accounts) html += AN.empty('還沒有角色', '建立或收藏角色後，就能在這裡看到他們的動態。');
      else html += AN.empty('還沒有動態', '你和角色的貼文都會出現在這裡。', people);
    } else html += AN.listHTML(d.feed, { timeline: true });
    if (d.more) html += '<button type="button" class="an-btn ghost sm an-more" data-a="more" data-before="' + d.more + '" data-cursor="' + esc(d.moreId||'') + '">載入更早的動態</button>';
    el.innerHTML = html;
  };
  AN.on('more', function (btn) {
    const before=btn.dataset.before, cursor=btn.dataset.cursor||'', tab=AN.S.tab;
    const list=AN.main.querySelector(':scope > .an-list');
    if(btn.disabled || !list || !AN.main.contains(btn)) return;
    const current=()=>AN.S.tab===tab && btn.isConnected && list.isConnected && btn.dataset.before===before;
    btn.disabled=true;
    btn.textContent='載入中…';
    AN.api('/api/an/feed?tab='+(tab==='follow'?'follow':'')+'&before='+encodeURIComponent(before)+'&beforeId='+encodeURIComponent(cursor)).then(function (r) {
      if (!current()) return;
      const ids=new Set(Array.from(list.children,row=>row.dataset.post));
      const fresh=r.posts.filter(p=>!ids.has(p.id));
      AN.remember(fresh);
      list.insertAdjacentHTML('beforeend',fresh.map(p=>AN.postHTML(p, { timeline: true })).join(''));
      AN.watchFeed(false);
      if (r.more && (String(r.more)!==before || (r.moreId||'')!==cursor)) {
        btn.dataset.before=r.more;
        btn.dataset.cursor=r.moreId||'';
      } else btn.outerHTML='<p class="an-hint" style="text-align:center;padding:14px 0">沒有更早的了</p>';
    }).catch(function (e) {
      if(current()) { btn.textContent='再試一次'; AN.toast('沒有載入：'+AN.why(e)); }
    }).finally(function(){
      btn.disabled=false;
      if(btn.textContent==='載入中…') btn.textContent='載入更早的動態';
    });
  });
})();
